import type { ClipboardItemType } from "@prisma/client";
import { decrypt } from "@/lib/encryption";
import { DECRYPTION_FAILED } from "@/lib/decryption-failed";
import { decryptTitle } from "@/lib/title-encryption";

export { DECRYPTION_FAILED };

/** The subset of a clipboard_items row that the DTO mappers read. */
export interface ItemRow {
  id: string;
  parentId: string | null;
  type: ClipboardItemType;
  title: string | null;
  encryptedContent: string | null;
  contentIv: string | null;
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
  isPinned: boolean;
  isMegaprompt: boolean;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  /** Present when the query selected `_count: { children: true }`. */
  _count?: { children: number };
}

interface BaseItemDto {
  id: string;
  parentId: string | null;
  type: ClipboardItemType;
  title: string | null;
  /**
   * Number of direct sub-entries. Server truth, so the collapsed counter never
   * depends on how much of the tree the client happens to have loaded.
   */
  childCount: number;
  isPinned: boolean;
  /** A generated Megaprompt sub-entry; it gets no Megaprompt button of its own. */
  isMegaprompt: boolean;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TextItemDto extends BaseItemDto {
  content: string;
}

export interface FileItemDto extends BaseItemDto {
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
}

export type ItemDto = TextItemDto | FileItemDto;

/**
 * Decrypts a value, falling back to a placeholder instead of throwing.
 * Both the content and the file name of a single broken row would otherwise
 * bubble up as a 500 for the entire request.
 */
function decryptOrPlaceholder(
  value: string | null,
  iv: string | null,
  salt: string,
  fallback: string
): string {
  if (!value || !iv) return fallback;
  try {
    return decrypt(value, iv, salt);
  } catch {
    return fallback;
  }
}

/**
 * Maps a clipboard_items row to its API representation.
 *
 * Single source of truth for the item response shape, so a POST/upload response
 * is guaranteed to match the same item as returned by a later GET.
 */
export function toItemDto(row: ItemRow, encryptionSalt: string): ItemDto {
  const base: BaseItemDto = {
    id: row.id,
    parentId: row.parentId,
    type: row.type,
    title: decryptTitle(row.title, encryptionSalt),
    childCount: row._count?.children ?? 0,
    isPinned: row.isPinned,
    isMegaprompt: row.isMegaprompt,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };

  if (row.type === "TEXT") {
    return {
      ...base,
      content: decryptOrPlaceholder(
        row.encryptedContent,
        row.contentIv,
        encryptionSalt,
        DECRYPTION_FAILED
      ),
    };
  }

  return {
    ...base,
    fileName: row.fileName
      ? decryptOrPlaceholder(row.fileName, row.contentIv, encryptionSalt, DECRYPTION_FAILED)
      : null,
    fileSize: row.fileSize,
    mimeType: row.mimeType,
  };
}

const FILE_EXPORT_NOTE =
  "Datei-Inhalte sind im Export nicht enthalten. Bitte einzeln herunterladen.";

/**
 * `id` and `parentId` are both required for the export to be portable: without the
 * id, the parentId references nothing and the sub-entry hierarchy is lost (GDPR
 * Art. 20 asks for data in a structured, machine-readable form).
 */
interface BaseExportItem {
  id: string;
  parentId: string | null;
  type: ClipboardItemType;
  title: string | null;
  createdAt: Date;
}

export interface TextExportItem extends BaseExportItem {
  content: string;
}

export interface FileExportItem extends BaseExportItem {
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
  note: string;
}

export type ExportItem = TextExportItem | FileExportItem;

/** Maps a clipboard_items row to its shape in the GDPR data export. */
export function toExportItem(row: ItemRow, encryptionSalt: string): ExportItem {
  const base: BaseExportItem = {
    id: row.id,
    parentId: row.parentId,
    type: row.type,
    title: decryptTitle(row.title, encryptionSalt),
    createdAt: row.createdAt,
  };

  if (row.type === "TEXT") {
    return {
      ...base,
      content: decryptOrPlaceholder(
        row.encryptedContent,
        row.contentIv,
        encryptionSalt,
        DECRYPTION_FAILED
      ),
    };
  }

  return {
    ...base,
    fileName: row.fileName
      ? decryptOrPlaceholder(row.fileName, row.contentIv, encryptionSalt, DECRYPTION_FAILED)
      : null,
    fileSize: row.fileSize,
    mimeType: row.mimeType,
    note: FILE_EXPORT_NOTE,
  };
}
