import { db } from "@/lib/db";
import { purgeItems, type DeletableRow } from "@/lib/item-deletion";
import { MAX_DESCENDANTS_PER_QUERY } from "@/lib/item-tree";
import { clipboardEvents } from "@/lib/sse-events";

const ROW_SELECT = {
  id: true,
  userId: true,
  type: true,
  filePath: true,
  fileSize: true,
} as const;

/**
 * Deletes clipboard items that have passed their expiresAt date, together with
 * their sub-entries.
 *
 * The descendants must be collected explicitly: the foreign key cascade removes
 * their ROWS, but nothing would then remove their files from disk or give the
 * storage quota back. Expanding the subtree here is what keeps both correct.
 *
 * A sub-entry may legitimately outlive its parent's expiry date — when the parent
 * goes, the child goes with it. Expiry dates are deliberately not clamped to the
 * parent's; see docs/adr/ADR-006-item-hierarchy.md.
 */
export async function cleanupExpiredItems(): Promise<number> {
  const expired = await db.clipboardItem.findMany({
    where: { expiresAt: { not: null, lte: new Date() } },
    select: ROW_SELECT,
  });

  if (expired.length === 0) return 0;

  const byId = new Map<string, DeletableRow>(expired.map((row) => [row.id, row]));

  // Two levels of descendants — the hierarchy is capped at three levels total.
  let frontier = expired.map((row) => row.id);
  for (let level = 0; level < 2 && frontier.length > 0; level += 1) {
    const children = await db.clipboardItem.findMany({
      where: { parentId: { in: frontier } },
      select: ROW_SELECT,
      take: MAX_DESCENDANTS_PER_QUERY,
    });

    frontier = [];
    for (const child of children) {
      if (byId.has(child.id)) continue;
      byId.set(child.id, child);
      frontier.push(child.id);
    }
  }

  const rows = [...byId.values()];
  const deleted = await purgeItems(rows);

  // Tell open tabs, otherwise expired items linger on screen until a reload.
  const idsByUser = new Map<string, string[]>();
  for (const row of rows) {
    const ids = idsByUser.get(row.userId);
    if (ids) ids.push(row.id);
    else idsByUser.set(row.userId, [row.id]);
  }
  for (const [userId, itemIds] of idsByUser) {
    clipboardEvents.emit(userId, { type: "item_deleted", data: { itemIds } });
  }

  // console.info, not console.log — general.md bans console.log from production
  // code, and this is a scheduled job whose output is the only record that it ran.
  console.info(
    JSON.stringify({
      event: "items.cleanup.completed",
      deleted,
      expired: expired.length,
      descendants: deleted - expired.length,
      users: idsByUser.size,
    })
  );

  return deleted;
}
