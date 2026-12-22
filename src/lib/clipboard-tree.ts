import type { Item } from "@/types/clipboard";

/** root (0) -> child (1) -> grandchild (2). Grandchildren take no further levels. */
export const MAX_ITEM_DEPTH = 3;

export type ChildrenMap = ReadonlyMap<string, Item[]>;

export interface ItemTree {
  roots: Item[];
  childrenOf: ChildrenMap;
}

/**
 * Root ordering: pinned first, then newest first — the inbox behaviour the flat
 * list always had.
 */
export function compareRoots(a: Item, b: Item): number {
  if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

/**
 * Sub-entry ordering: pinned first, then OLDEST first, so new thoughts append at
 * the bottom of the thread — which is where the composer sits.
 */
export function compareChildren(a: Item, b: Item): number {
  if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
}

/**
 * Groups a flat item array into roots and a parent -> children map.
 *
 * Keeping `items` flat is what lets every existing mutation path (optimistic
 * insert, SSE create/update/delete, pin rollback) stay untouched — the tree is
 * derived at render time.
 *
 * An item whose parent is not in the array is rendered as a root rather than
 * dropped. That happens for real: a sub-entry can arrive via SSE while its parent
 * sits beyond the loaded page of roots.
 */
export function buildTree(items: readonly Item[]): ItemTree {
  const known = new Set(items.map((item) => item.id));
  const roots: Item[] = [];
  const childrenOf = new Map<string, Item[]>();

  for (const item of items) {
    const parentId =
      item.parentId !== null && item.parentId !== item.id && known.has(item.parentId)
        ? item.parentId
        : null;

    if (parentId === null) {
      roots.push(item);
      continue;
    }

    const siblings = childrenOf.get(parentId);
    if (siblings) siblings.push(item);
    else childrenOf.set(parentId, [item]);
  }

  roots.sort(compareRoots);
  for (const siblings of childrenOf.values()) siblings.sort(compareChildren);

  return { roots, childrenOf };
}

/** All descendant ids below `id`, depth-first. */
export function descendantIds(childrenOf: ChildrenMap, id: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (parentId: string) => {
    for (const child of childrenOf.get(parentId) ?? []) {
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      out.push(child.id);
      walk(child.id);
    }
  };
  walk(id);
  return out;
}

/** Number of items below `id`, at any depth. Used for "delete all N entries". */
export function countDescendants(childrenOf: ChildrenMap, id: string): number {
  return descendantIds(childrenOf, id).length;
}

const LABEL_MAX_LENGTH = 40;

/**
 * A short human label for an item, for dialogs and screen-reader text.
 * Title wins, then the file name, then the first line of the content.
 */
export function itemLabel(item: Item): string {
  if (item.title) return item.title;
  if (item.fileName) return item.fileName;

  const [firstLine = ""] = (item.content ?? "").trim().split("\n", 1);
  if (firstLine.length === 0) return "Eintrag";

  return firstLine.length > LABEL_MAX_LENGTH
    ? `${firstLine.slice(0, LABEL_MAX_LENGTH)}…`
    : firstLine;
}

/** DOM id of the region holding an item's sub-entries, for aria-controls. */
export function subitemsRegionId(id: string): string {
  return `subitems-${id}`;
}
