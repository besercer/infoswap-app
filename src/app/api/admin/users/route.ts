import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin, errorResponse } from "@/lib/auth-utils";

export async function GET() {
  try {
    await requireAdmin();

    const users = await db.user.findMany({
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        storageQuota: true,
        storageUsed: true,
        createdAt: true,
        lastActiveAt: true,
        _count: { select: { clipboardItems: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      data: users.map((u) => ({
        ...u,
        itemCount: u._count.clipboardItems,
        _count: undefined,
      })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
