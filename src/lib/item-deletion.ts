import { unlink } from "fs/promises";
import type { ClipboardItemType, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { MAX_DESCENDANTS_PER_QUERY, sumFileBytesByUser } from "@/lib/item-tree";
import { releaseStorage } from "@/lib/storage-accounting";

/** The columns needed to delete an item and reclaim its storage. */
export interface DeletableRow {
  id: string;
  userId: string;
  type: ClipboardItemType;
  filePath: string | null;
  fileSize: number | null;
}

const ROW_SELECT = {
  id: true,
  userId: true,
  type: true,
  filePath: true,
  fileSize: true,
} as const;

/**
 * Loads the given items plus every descendant, two levels deep.
 *
 * Reading the subtree first is what makes cascade deletion safe: once the rows are
 * gone we can no longer find out which files on disk belonged to them.
 */
export async function collectSubtree(userId: string, rootIds: string[]): Promise<DeletableRow[]> {
  if (rootIds.length === 0) return [];

  const roots = await db.clipboardItem.findMany({
    where: { id: { in: rootIds }, userId },
    select: ROW_SELECT,
  });
  if (roots.length === 0) return [];

  const children = await db.clipboardItem.findMany({
    where: { userId, parentId: { in: roots.map((row) => row.id) } },
    select: ROW_SELECT,
    take: MAX_DESCENDANTS_PER_QUERY,
  });
  if (children.length === 0) return roots;

  const grandchildren = await db.clipboardItem.findMany({
    where: { userId, parentId: { in: children.map((row) => row.id) } },
    select: ROW_SELECT,
    take: MAX_DESCENDANTS_PER_QUERY,
  });

  // Deduplicate: the caller may have passed both a parent and one of its children.
  const byId = new Map<string, DeletableRow>();
  for (const row of [...roots, ...children, ...grandchildren]) byId.set(row.id, row);
  return [...byId.values()];
}

/**
 * Removes the encrypted blobs of the given rows from disk, best effort.
 *
 * Runs AFTER the database transaction has committed. The reverse order would leave
 * rows pointing at files that no longer exist, which surfaces as a 500 on every
 * download and thumbnail request — visible corruption. An orphaned file is instead
 * invisible garbage that a reconcile pass can clean up later.
 */
export async function unlinkItemFiles(rows: readonly DeletableRow[]): Promise<void> {
  const paths = rows
    .filter((row) => row.type === "FILE" && row.filePath)
    .map((row) => row.filePath as string);

  const results = await Promise.allSettled(paths.map((path) => unlink(path)));
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      // Never swallow this silently — filePath holds only a userId and a random
      // hex name, so it is safe to log.
      console.warn(`[items] could not remove file ${paths[index]}`, result.reason);
    }
  });
}

/**
 * Deletes the given rows and reclaims their storage.
 *
 * The rows must already be scoped to what the caller is allowed to delete — they
 * come from our own queries, so the ids are trusted here.
 *
 * The row deletion and the quota decrements share one transaction, so a crash can
 * never leave `storageUsed` counting bytes whose rows are gone.
 */
export async function purgeItems(rows: readonly DeletableRow[]): Promise<number> {
  if (rows.length === 0) return 0;

  const ids = rows.map((row) => row.id);
  const bytesByUser = sumFileBytesByUser(rows);

  await db.$transaction(async (tx) => {
    await tx.clipboardItem.deleteMany({ where: { id: { in: ids } } });
    for (const [userId, bytes] of bytesByUser) {
      await releaseStorage(userId, bytes, tx);
    }
  });

  await unlinkItemFiles(rows);

  return ids.length;
}

/** The item being deleted with the promote strategy. */
export interface PromotableItem {
  id: string;
  parentId: string | null;
  type: ClipboardItemType;
  fileSize: number | null;
}

/**
 * Re-parents the direct children of `item` one level up, then deletes `item`.
 *
 * ORDER IS DATA-LOSS CRITICAL. The foreign key cascades, so deleting first would
 * take the children with it before they are moved — unrecoverable. Hence:
 * updateMany, then deleteMany, in one transaction.
 *
 * Grandchildren need no work: they stay attached to their own parents and move up
 * with them, so every subtree loses exactly one level and the depth limit holds.
 *
 * Returns the ids of the promoted children (updateMany reports no rows, and the
 * ids are needed for the SSE events).
 */
export async function promoteChildrenInTx(
  tx: Prisma.TransactionClient,
  userId: string,
  item: PromotableItem
): Promise<string[]> {
  const children = await tx.clipboardItem.findMany({
    where: { parentId: item.id, userId },
    select: { id: true },
  });

  await tx.clipboardItem.updateMany({
    where: { parentId: item.id, userId },
    data: { parentId: item.parentId },
  });

  await tx.clipboardItem.deleteMany({ where: { id: item.id, userId } });

  if (item.type === "FILE" && item.fileSize) {
    await releaseStorage(userId, item.fileSize, tx);
  }

  return children.map((child) => child.id);
}

/**
 * Deletes one item but keeps its subtree, lifting the direct children one level up.
 * Returns the promoted child ids.
 */
export async function promoteChildrenAndDelete(
  userId: string,
  item: PromotableItem & { filePath: string | null }
): Promise<string[]> {
  const childIds = await db.$transaction((tx) => promoteChildrenInTx(tx, userId, item));

  await unlinkItemFiles([
    { id: item.id, userId, type: item.type, filePath: item.filePath, fileSize: item.fileSize },
  ]);

  return childIds;
}
