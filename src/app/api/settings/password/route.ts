import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, errorResponse } from "@/lib/auth-utils";
import { changePasswordSchema } from "@/lib/validations";
import { compare } from "bcryptjs";
import { hashPassword } from "@/lib/password-hash";

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = changePasswordSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Ungültige Eingaben", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const dbUser = await db.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    });

    if (!dbUser) {
      return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
    }

    const valid = await compare(parsed.data.currentPassword, dbUser.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Aktuelles Passwort ist falsch." }, { status: 400 });
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    // Bumping the cut-off invalidates every existing token, including the one that
    // made this request. That is the point: a password is usually changed because
    // someone else had access, and leaving their session alive would defeat it.
    await db.user.update({
      where: { id: user.id },
      data: { passwordHash, sessionsValidFrom: new Date() },
    });

    await db.auditLog.create({
      data: {
        userId: user.id,
        action: "user.password.changed",
      },
    });

    // `signOutRequired` tells the client its cookie is now worthless, so it can
    // send the user to the login screen instead of letting the next request 401.
    return NextResponse.json({ data: { success: true, signOutRequired: true } });
  } catch (error) {
    return errorResponse(error);
  }
}
