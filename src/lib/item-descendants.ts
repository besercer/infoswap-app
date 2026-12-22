import { db } from "@/lib/db";
import { MAX_DESCENDANTS_PER_QUERY } from "@/lib/item-tree";

/**
 * Loads the sub-entries of the given items, two levels deep.
 *
 * Two flat `parentId IN (…)` queries instead of a recursive CTE — the hierarchy is
 * capped at three levels, so this is always enough. Both are scoped by userId
 * because parent/child co-ownership is enforced in the application, not the schema.
 */
export async function fetchDescendants(userId: string, rootIds: string[]) {
  if (rootIds.length === 0) return [];

  const children = await db.clipboardItem.findMany({
    where: { userId, parentId: { in: rootIds } },
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    take: MAX_DESCENDANTS_PER_QUERY,
    include: { _count: { select: { children: true } } },
  });
  if (children.length === MAX_DESCENDANTS_PER_QUERY) {
    console.warn(`[items] descendant cap hit at level 1 for user ${userId}`);
  }
  if (children.length === 0) return [];

  const grandchildren = await db.clipboardItem.findMany({
    where: { userId, parentId: { in: children.map((child) => child.id) } },
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    take: MAX_DESCENDANTS_PER_QUERY,
    include: { _count: { select: { children: true } } },
  });
  if (grandchildren.length === MAX_DESCENDANTS_PER_QUERY) {
    console.warn(`[items] descendant cap hit at level 2 for user ${userId}`);
  }

  return [...children, ...grandchildren];
}
