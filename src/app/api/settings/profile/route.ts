import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, errorResponse } from "@/lib/auth-utils";
import { updateProfileSchema } from "@/lib/validations";
import { isMegapromptEnabled } from "@/lib/megaprompt/openai";

export async function GET() {
  try {
    const user = await requireAuth();

    const dbUser = await db.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        storageQuota: true,
        storageUsed: true,
        createdAt: true,
        megapromptTarget: true,
        megapromptReasoning: true,
        _count: { select: { clipboardItems: true } },
      },
    });

    if (!dbUser) {
      return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
    }

    return NextResponse.json({
      data: {
        ...dbUser,
        itemCount: dbUser._count.clipboardItems,
        megapromptEnabled: isMegapromptEnabled(),
        _count: undefined,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = updateProfileSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Ungültige Eingaben", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const updated = await db.user.update({
      where: { id: user.id },
      data: parsed.data,
      select: { id: true, displayName: true, megapromptTarget: true, megapromptReasoning: true },
    });

    return NextResponse.json({ data: updated });
  } catch (error) {
    return errorResponse(error);
  }
}
