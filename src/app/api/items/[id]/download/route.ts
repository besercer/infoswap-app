import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { db } from "@/lib/db";
import { requireAuth, errorResponse } from "@/lib/auth-utils";
import { decrypt, decryptFile } from "@/lib/encryption";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;

    const item = await db.clipboardItem.findFirst({
      where: { id, userId: user.id, type: "FILE" },
    });
    if (!item || !item.filePath) {
      return NextResponse.json({ error: "Datei nicht gefunden" }, { status: 404 });
    }

    const dbUser = await db.user.findUnique({
      where: { id: user.id },
      select: { encryptionSalt: true },
    });
    if (!dbUser) {
      return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
    }

    const decrypted = decryptFile(await readFile(item.filePath), dbUser.encryptionSalt);

    // Decrypt filename
    const fileName = item.fileName && item.contentIv
      ? decrypt(item.fileName, item.contentIv, dbUser.encryptionSalt)
      : "download";

    return new NextResponse(decrypted, {
      headers: {
        "Content-Type": item.mimeType ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(fileName)}"`,
        "Content-Length": decrypted.length.toString(),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
