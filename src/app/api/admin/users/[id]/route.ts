import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin, errorResponse } from "@/lib/auth-utils";
import { adminUpdateUserSchema } from "@/lib/validations";

/** Thrown inside the transaction to roll it back when the last admin would go. */
class LastAdminError extends Error {}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    const body = await request.json();
    const parsed = adminUpdateUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Ungültige Eingaben", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const targetUser = await db.user.findUnique({ where: { id } });
    if (!targetUser) {
      return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
    }

    // A role change has to reach the target's existing tokens, which carry the old
    // role and live for up to seven days. Bumping the cut-off forces them to be
    // re-checked against the row on the next request. A pure quota change does not
    // need this, so it does not log anyone out.
    const roleChanged = parsed.data.role !== undefined && parsed.data.role !== targetUser.role;
    const isDemotion = roleChanged && targetUser.role === "admin";

    // Demoting yourself worked, and took effect immediately — the next request
    // from the same session came back 401 (sessions are re-checked against the
    // row now, ADR-007). Ask another admin instead; that keeps the action
    // reviewable and cannot strand you halfway through it.
    if (isDemotion && id === admin.id) {
      return NextResponse.json(
        {
          error: "Du kannst dir die Admin-Rolle nicht selbst entziehen. Bitte einen anderen Administrator darum.",
          errorCode: "CANNOT_DEMOTE_SELF",
        },
        { status: 409 }
      );
    }

    const updated = await db.$transaction(async (tx) => {
      // Counted inside the transaction: two admins demoting each other at the
      // same moment would otherwise both see a count of 2 and both succeed,
      // leaving the instance with no administrator and no way back in except
      // editing the database by hand.
      if (isDemotion) {
        const adminCount = await tx.user.count({ where: { role: "admin" } });
        if (adminCount <= 1) throw new LastAdminError();
      }

      return tx.user.update({
        where: { id },
        data: roleChanged ? { ...parsed.data, sessionsValidFrom: new Date() } : parsed.data,
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          storageQuota: true,
          storageUsed: true,
        },
      });
    });

    await db.auditLog.create({
      data: {
        userId: admin.id,
        action: "admin.user.updated",
        metadata: { targetUserId: id, changes: parsed.data },
      },
    });

    return NextResponse.json({ data: updated });
  } catch (error) {
    if (error instanceof LastAdminError) {
      return NextResponse.json(
        {
          error: "Das ist der letzte Administrator. Ernenne zuerst einen weiteren, sonst kann niemand mehr verwalten.",
          errorCode: "LAST_ADMIN",
        },
        { status: 409 }
      );
    }
    return errorResponse(error);
  }
}
