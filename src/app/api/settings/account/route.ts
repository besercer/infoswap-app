import { NextRequest, NextResponse } from "next/server";
import { rm } from "fs/promises";
import { join } from "path";
import { compare } from "bcryptjs";
import { db } from "@/lib/db";
import { getClientIp } from "@/lib/client-ip";
import { requireAuth, errorResponse } from "@/lib/auth-utils";
import { deleteAccountSchema } from "@/lib/validations";

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? "./data/uploads";

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireAuth();

    // Re-authenticate. A session cookie alone is not enough to destroy every
    // item the account owns: an unattended logged-in tab would otherwise be one
    // request away from irreversible data loss. The UI already asks twice; the
    // API used to accept a bare DELETE.
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      body = null;
    }

    const parsed = deleteAccountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Bestätige die Löschung mit deinem Passwort.",
          errorCode: "PASSWORD_REQUIRED",
        },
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

    const valid = await compare(parsed.data.password, dbUser.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Passwort ist falsch.", errorCode: "INVALID_PASSWORD" },
        { status: 403 }
      );
    }

    // Log before deletion — the row is about to disappear, and `userId` is
    // ON DELETE SET NULL, so the id alone would leave an anonymous entry behind.
    // The address goes into metadata so the trail still identifies who left.
    await db.auditLog.create({
      data: {
        userId: user.id,
        action: "user.account.deleted",
        ipAddress: getClientIp(request.headers),
        metadata: { email: user.email, displayName: user.name },
      },
    });

    // Database first, disk second — the same order as src/lib/item-deletion.ts
    // and for the same reason (ADR-006). Unlinking first and then failing to
    // delete the row would leave a live account whose every file reference is
    // broken: 500s on every download. A leftover file is invisible garbage a
    // reconcile pass can sweep; a leftover row is visible corruption.
    await db.user.delete({ where: { id: user.id } });

    const userDir = join(UPLOAD_DIR, user.id);
    await rm(userDir, { recursive: true, force: true }).catch((error) => {
      // Never silent: the row is already gone, so nothing else will ever point
      // at these bytes. `userDir` holds only a user id, so it is safe to log.
      console.warn(`[account] could not remove upload directory ${userDir}`, error);
    });

    return NextResponse.json({ data: { deleted: true } });
  } catch (error) {
    return errorResponse(error);
  }
}
