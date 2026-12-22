import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, errorResponse } from "@/lib/auth-utils";
import { toExportItem } from "@/lib/item-dto";

export async function GET() {
  try {
    const user = await requireAuth();

    const dbUser = await db.user.findUnique({
      where: { id: user.id },
      select: { encryptionSalt: true, email: true, displayName: true, createdAt: true },
    });
    if (!dbUser) {
      return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
    }

    const items = await db.clipboardItem.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    });

    const exportData = {
      exportedAt: new Date().toISOString(),
      user: {
        email: dbUser.email,
        displayName: dbUser.displayName,
        createdAt: dbUser.createdAt,
      },
      items: items.map((item) => toExportItem(item, dbUser.encryptionSalt)),
    };

    return new NextResponse(JSON.stringify(exportData, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="infoswap-export-${new Date().toISOString().split("T")[0]}.json"`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
