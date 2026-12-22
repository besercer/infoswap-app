import type { SSEEvent } from "@/lib/sse-events";

/**
 * Number of hierarchy levels for clipboard items: root (0) -> child (1) -> grandchild (2).
 * The depth is never stored — it is derived from the parentId chain. See
 * docs/adr/ADR-006-item-hierarchy.md for why there is no `depth` column.
 */
export const MAX_ITEM_DEPTH = 3;

/** Soft limit on direct sub-entries per item, enforced at create time. */
export const MAX_CHILDREN_PER_ITEM = 20;

/** Upper bound per descendant query, so one pathological tree cannot unbound a response. */
export const MAX_DESCENDANTS_PER_QUERY = 1000;

/**
 * The parent row shape needed to decide whether it may take another level.
 * `parent` must be selected explicitly — when it is missing we deny (fail closed).
 */
export interface ParentDepthInfo {
  parentId: string | null;
  parent?: { parentId: string | null } | null;
}

/**
 * True when a child may be attached to this item.
 *
 * Depth 0 (root, parentId null) and depth 1 (its own parent is a root) may take
 * children; depth 2 may not. Because parentId is write-once and promotion only
 * ever moves nodes closer to the root, a parent validated here can never become
 * too deep before the insert lands — no locking or revalidation is required.
 */
export function canAcceptChild(parent: ParentDepthInfo): boolean {
  if (parent.parentId === null) return true;
  return parent.parent?.parentId === null;
}

/** True when the item is still below the per-item sub-entry limit. */
export function canAddChild(childCount: number): boolean {
  return childCount < MAX_CHILDREN_PER_ITEM;
}

/** Minimal row shape for subtree arithmetic. */
export interface SubtreeRow {
  id: string;
  parentId: string | null;
}

/**
 * Collects the given ids plus every descendant of them that appears in `rows`.
 *
 * Deduplicates overlapping input (passing both a parent and its child is fine)
 * and terminates on malformed data, including a row that points at itself.
 */
export function expandSubtreeIds(rows: readonly SubtreeRow[], rootIds: readonly string[]): string[] {
  const childrenOf = new Map<string, string[]>();
  for (const row of rows) {
    if (row.parentId === null || row.parentId === row.id) continue;
    const siblings = childrenOf.get(row.parentId);
    if (siblings) siblings.push(row.id);
    else childrenOf.set(row.parentId, [row.id]);
  }

  const collected = new Set<string>();
  const queue = [...rootIds];
  while (queue.length > 0) {
    const id = queue.pop() as string;
    if (collected.has(id)) continue;
    collected.add(id);
    for (const childId of childrenOf.get(id) ?? []) {
      if (!collected.has(childId)) queue.push(childId);
    }
  }

  return [...collected];
}

/** Row shape for storage accounting. */
export interface StorageRow {
  userId: string;
  type: "TEXT" | "FILE";
  fileSize: number | null;
}

/**
 * Sums the on-disk bytes per user for a set of rows, so a subtree deletion can
 * decrement `storageUsed` in one update per affected user.
 */
export function sumFileBytesByUser(rows: readonly StorageRow[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (row.type !== "FILE" || !row.fileSize) continue;
    totals.set(row.userId, (totals.get(row.userId) ?? 0) + row.fileSize);
  }
  return totals;
}

/**
 * Builds one `item_updated` event per promoted child.
 *
 * Clients merge the payload with a spread, so shipping only the changed field is
 * enough — but without these events other tabs would keep showing the children
 * under a parent that no longer exists.
 */
export function buildPromoteEvents(
  childIds: readonly string[],
  newParentId: string | null
): SSEEvent[] {
  return childIds.map((id) => ({
    type: "item_updated" as const,
    data: { itemId: id, item: { id, parentId: newParentId } },
  }));
}
