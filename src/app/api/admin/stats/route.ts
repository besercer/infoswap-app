import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin, errorResponse } from "@/lib/auth-utils";

export async function GET() {
  try {
    await requireAdmin();

    const [userCount, itemCount, totalStorage, recentUsers] = await Promise.all([
      db.user.count(),
      db.clipboardItem.count(),
      db.user.aggregate({ _sum: { storageUsed: true } }),
      db.user.count({
        where: {
          lastActiveAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
      }),
    ]);

    return NextResponse.json({
      data: {
        userCount,
        itemCount,
        totalStorageUsed: totalStorage._sum.storageUsed ?? 0,
        activeUsersLast7Days: recentUsers,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
