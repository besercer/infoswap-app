import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir, unlink } from "fs/promises";
import { join } from "path";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { requireAuth, errorResponse } from "@/lib/auth-utils";
import { encrypt, encryptFile } from "@/lib/encryption";
import { encryptTitle } from "@/lib/title-encryption";
import { reserveStorage, releaseStorage } from "@/lib/storage-accounting";
import { toItemDto } from "@/lib/item-dto";
import { resolveParent, isMissingParentError, parentNotFound } from "@/lib/item-parent";
import { uploadFieldsSchema } from "@/lib/validations";
import { clipboardEvents } from "@/lib/sse-events";
import { resolveMimeType, getAllowedMimeTypes } from "@/lib/file-types";

const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE_MB ?? "50", 10) * 1024 * 1024;
const UPLOAD_DIR = process.env.UPLOAD_DIR ?? "./data/uploads";
const ALLOWED_MIME_TYPES = getAllowedMimeTypes();

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();

    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "Keine Datei hochgeladen" }, { status: 400 });
    }

    const rawParentId = formData.get("parentId");
    const rawTitle = formData.get("title");
    const fields = uploadFieldsSchema.safeParse({
      parentId: typeof rawParentId === "string" && rawParentId !== "" ? rawParentId : undefined,
      title: typeof rawTitle === "string" && rawTitle !== "" ? rawTitle : undefined,
    });

    if (!fields.success) {
      return NextResponse.json(
        { error: "Ungültige Eingaben", details: fields.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `Datei zu groß. Maximal ${process.env.MAX_FILE_SIZE_MB ?? 50} MB erlaubt.` },
        { status: 400 }
      );
    }

    // Resolve MIME type (normalize browser quirks + extension fallback)
    const resolvedMime = resolveMimeType(file.name, file.type);

    if (!ALLOWED_MIME_TYPES.includes(resolvedMime)) {
      console.warn(
        `[upload] Rejected: type="${file.type}" resolved="${resolvedMime}" file="${file.name}"`
      );
      return NextResponse.json(
        { error: "Dateityp nicht erlaubt. Erlaubt: Bilder, PDF, Office-Dokumente, ZIP, Videos." },
        { status: 400 }
      );
    }

    const dbUser = await db.user.findUnique({
      where: { id: user.id },
      select: { encryptionSalt: true, storageUsed: true, storageQuota: true },
    });
    if (!dbUser) {
      return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
    }

    // Cheap pre-check so an obviously over-quota upload is refused before we read
    // the body. Not authoritative — reserveStorage below is.
    if (dbUser.storageUsed + file.size > dbUser.storageQuota) {
      return NextResponse.json(
        { error: "Speicherlimit erreicht. Lösche Dateien oder kontaktiere den Administrator." },
        { status: 413 }
      );
    }

    // Validate the parent BEFORE writing anything to disk — otherwise a rejected
    // sub-entry would leave orphaned encrypted bytes with no row pointing at them.
    const parent = await resolveParent(user.id, fields.data.parentId);
    if (!parent.ok) {
      return NextResponse.json(
        { error: parent.error, errorCode: parent.errorCode },
        { status: parent.status }
      );
    }

    // Claim the quota BEFORE writing anything. The read-check-write above is a
    // race on its own: uploads that arrive together all read the same
    // storageUsed, all decide there is room, and all proceed. Measured with 5 MB
    // of headroom and twelve concurrent 2 MB uploads — ten were accepted and the
    // account ended 50% over its quota. reserveStorage decides inside a single
    // statement, so only as many as fit can win.
    const reserved = await reserveStorage(user.id, file.size);
    if (!reserved) {
      return NextResponse.json(
        { error: "Speicherlimit erreicht. Lösche Dateien oder kontaktiere den Administrator." },
        { status: 413 }
      );
    }

    // From here on the bytes are charged to the account, so every failure path
    // has to give them back or the quota leaks.
    let filePath: string | undefined;
    try {
      // Encrypt file name
      const { encrypted: encryptedFileName, iv } = encrypt(file.name, dbUser.encryptionSalt);

      // Create upload directory for user
      const userDir = join(UPLOAD_DIR, user.id);
      await mkdir(userDir, { recursive: true });

      // Encrypt file content and write to disk
      const fileBuffer = Buffer.from(await file.arrayBuffer());
      const fileId = randomBytes(16).toString("hex");
      filePath = join(userDir, fileId);

      await writeFile(filePath, encryptFile(fileBuffer, dbUser.encryptionSalt));

      const item = await db.clipboardItem.create({
        data: {
          userId: user.id,
          parentId: parent.parentId,
          type: "FILE",
          title: encryptTitle(fields.data.title, dbUser.encryptionSalt),
          fileName: encryptedFileName,
          contentIv: iv,
          filePath,
          fileSize: file.size,
          mimeType: resolvedMime,
        },
      });

      const responseItem = toItemDto(item, dbUser.encryptionSalt);

      clipboardEvents.emit(user.id, {
        type: "item_created",
        data: { itemId: item.id, item: responseItem },
      });

      return NextResponse.json({ data: responseItem }, { status: 201 });
    } catch (error) {
      await releaseStorage(user.id, file.size);
      if (filePath) {
        await unlink(filePath).catch((unlinkError) => {
          console.warn(`[upload] could not remove orphaned file ${filePath}`, unlinkError);
        });
      }

      // The parent vanished between validation and insert.
      if (isMissingParentError(error)) {
        return NextResponse.json(
          { error: parentNotFound.error, errorCode: parentNotFound.errorCode },
          { status: parentNotFound.status }
        );
      }
      throw error;
    }
  } catch (error) {
    return errorResponse(error);
  }
}
