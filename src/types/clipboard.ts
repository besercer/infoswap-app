import type { ClipboardItemType } from "@prisma/client";

/** TEXT | FILE — reused from the Prisma enum so there is one definition. */
export type ItemType = ClipboardItemType;

/**
 * A clipboard item as the API returns it.
 *
 * Items form a hierarchy of at most three levels via `parentId`. Sub-entries are
 * ordinary items — same types, file formats, encryption, expiry and pinning.
 */
export interface Item {
  id: string;
  /** ID of the parent item, or null for a root item. */
  parentId: string | null;
  type: ItemType;
  title: string | null;
  content?: string;
  fileName?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
  /** Number of direct sub-entries, as reported by the server. */
  childCount: number;
  isPinned: boolean;
  /** A generated Megaprompt sub-entry. Optional: SSE frames from older servers lack it. */
  isMegaprompt?: boolean;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}
