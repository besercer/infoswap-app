import { NextResponse } from "next/server";
import { requireAdmin, errorResponse } from "@/lib/auth-utils";
import { cleanupExpiredItems } from "@/lib/cleanup-expired";

// Manual cleanup trigger (admin only) or called by external cron
export async function POST() {
  try {
    await requireAdmin();
    const deleted = await cleanupExpiredItems();
    return NextResponse.json({ data: { deleted } });
  } catch (error) {
    return errorResponse(error);
  }
}
