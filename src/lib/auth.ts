import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { db } from "@/lib/db";
import { loginSchema } from "@/lib/validations";
import { DUMMY_PASSWORD_HASH } from "@/lib/password-hash";

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * (parseInt(process.env.SESSION_MAX_AGE_DAYS ?? "7", 10)),
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      credentials: {
        email: {},
        password: {},
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const user = await db.user.findUnique({
          where: { email: parsed.data.email.toLowerCase() },
        });

        // Always run a bcrypt comparison, even when the address is unknown.
        // Returning early made an unknown address answer in ~67 ms and a known one
        // in ~455 ms — a 6.8x gap, enough to read valid addresses straight off the
        // login form. Comparing against a dummy hash of the same cost factor puts
        // both paths on the same clock.
        const valid = await compare(
          parsed.data.password,
          user?.passwordHash ?? DUMMY_PASSWORD_HASH
        );
        if (!user || !valid) return null;

        await db.user.update({
          where: { id: user.id },
          data: { lastActiveAt: new Date() },
        });

        return {
          id: user.id,
          email: user.email,
          name: user.displayName,
          role: user.role,
          sessionsValidFrom: user.sessionsValidFrom.getTime(),
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role: string }).role;
        token.sessionsValidFrom = (user as { sessionsValidFrom: number }).sessionsValidFrom;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
        // Carried through so `getAuthUser()` can compare it against the row. The
        // check itself cannot live in this callback: it also runs inside the Edge
        // middleware, where Prisma is unavailable. See ADR-007.
        session.user.sessionsValidFrom = token.sessionsValidFrom as number;
      }
      return session;
    },
  },
});
