import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { db } from "@/lib/db";
import { requireAuth, errorResponse } from "@/lib/auth-utils";
import { decrypt, decryptFile } from "@/lib/encryption";

const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif"];
const TEXT_MIME_TYPES = ["text/plain", "text/csv", "text/markdown", "application/json"];

/** Reads an encrypted blob off disk and returns its plaintext. */
async function readDecrypted(filePath: string, encryptionSalt: string): Promise<Buffer<ArrayBuffer>> {
  return decryptFile(await readFile(filePath), encryptionSalt);
}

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
    if (!item || !item.filePath || !item.mimeType) {
      return NextResponse.json({ error: "Datei nicht gefunden" }, { status: 404 });
    }

    const dbUser = await db.user.findUnique({
      where: { id: user.id },
      select: { encryptionSalt: true },
    });
    if (!dbUser) {
      return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
    }

    const cacheHeaders = {
      "Cache-Control": "private, max-age=3600",
    };

    // Image thumbnails
    if (IMAGE_MIME_TYPES.includes(item.mimeType)) {
      const decrypted = await readDecrypted(item.filePath, dbUser.encryptionSalt);
      const sharp = (await import("sharp")).default;
      const thumbnail = await sharp(decrypted)
        .resize({ width: 400, withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();

      return new NextResponse(new Uint8Array(thumbnail), {
        headers: {
          "Content-Type": "image/webp",
          "Content-Length": thumbnail.length.toString(),
          ...cacheHeaders,
        },
      });
    }

    // SVG passthrough (decrypt and return with sandbox CSP to prevent script execution)
    if (item.mimeType === "image/svg+xml") {
      const decrypted = await readDecrypted(item.filePath, dbUser.encryptionSalt);
      return new NextResponse(new Uint8Array(decrypted), {
        headers: {
          "Content-Type": "image/svg+xml",
          "Content-Length": decrypted.length.toString(),
          // SVG is the one upload we hand back as a renderable document, and its
          // contents are entirely user-supplied — an <svg><script> navigated to
          // directly would run as this origin. `sandbox` drops it into an opaque
          // origin so it cannot reach cookies or same-origin data even if a
          // future change loosens the rest; `default-src 'none'` blocks the
          // script itself. The middleware no longer overwrites this header.
          "Content-Security-Policy":
            "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          "Content-Disposition": "inline",
          ...cacheHeaders,
        },
      });
    }

    // Text preview (first 3 lines)
    if (TEXT_MIME_TYPES.includes(item.mimeType)) {
      const decrypted = await readDecrypted(item.filePath, dbUser.encryptionSalt);
      const text = decrypted.toString("utf-8");
      const lines = text.split("\n").slice(0, 3).join("\n");
      const fileName = item.fileName && item.contentIv
        ? decrypt(item.fileName, item.contentIv, dbUser.encryptionSalt)
        : "file.txt";

      return NextResponse.json(
        { preview: lines, mimeType: item.mimeType, fileName },
        { headers: cacheHeaders }
      );
    }

    // Unsupported type
    return NextResponse.json(
      { error: "Vorschau für diesen Dateityp nicht verfügbar" },
      { status: 404 }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
