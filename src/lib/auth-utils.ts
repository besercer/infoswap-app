import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { isSessionCurrent } from "@/lib/session-validity";
import { NextResponse } from "next/server";

interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

/**
 * Resolves the caller from the session cookie and re-checks it against the database.
 *
 * The database round-trip is the point. Without it a JWT keeps asserting whatever
 * was true when it was minted — for up to seven days — so a password change would
 * not lock out a thief and a revoked admin would stay an admin. `role` is
 * deliberately taken from the row, never from the token.
 *
 * This lives here rather than in the NextAuth `jwt` callback because that callback
 * also runs inside the Edge middleware, where Prisma cannot run. Every route
 * handler and server component goes through this function, so it is the effective
 * choke point. See ADR-007.
 */
export async function getAuthUser(): Promise<AuthUser | null> {
  const session = await auth();
  if (!session?.user?.id) return null;

  const dbUser = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      displayName: true,
      role: true,
      sessionsValidFrom: true,
    },
  });

  // Deleted account, or a token from before the last invalidation.
  if (!dbUser) return null;
  if (!isSessionCurrent(session.user.sessionsValidFrom, dbUser.sessionsValidFrom)) {
    return null;
  }

  return {
    id: dbUser.id,
    email: dbUser.email,
    name: dbUser.displayName,
    role: dbUser.role,
  };
}

export async function requireAuth(): Promise<AuthUser> {
  const user = await getAuthUser();
  if (!user) {
    throw new AuthError("Nicht authentifiziert", 401);
  }
  return user;
}

export async function requireAdmin(): Promise<AuthUser> {
  const user = await requireAuth();
  if (user.role !== "admin") {
    throw new AuthError("Keine Berechtigung", 403);
  }
  return user;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[API Error]", error);
  return NextResponse.json({ error: "Interner Serverfehler" }, { status: 500 });
}
