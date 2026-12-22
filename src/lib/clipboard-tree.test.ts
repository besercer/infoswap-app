import { describe, it, expect } from "vitest";
import {
  MAX_ITEM_DEPTH,
  buildTree,
  compareRoots,
  compareChildren,
  descendantIds,
  countDescendants,
  itemLabel,
  subitemsRegionId,
} from "./clipboard-tree";
import type { Item } from "@/types/clipboard";

function item(overrides: Partial<Item> & { id: string }): Item {
  return {
    parentId: null,
    type: "TEXT",
    title: null,
    content: "text",
    childCount: 0,
    isPinned: false,
    expiresAt: null,
    createdAt: "2026-03-16T12:00:00.000Z",
    updatedAt: "2026-03-16T12:00:00.000Z",
    ...overrides,
  };
}

describe("MAX_ITEM_DEPTH", () => {
  it("allows three levels", () => {
    expect(MAX_ITEM_DEPTH).toBe(3);
  });
});

describe("buildTree", () => {
  it("splits a three-level fixture into roots and children", () => {
    const { roots, childrenOf } = buildTree([
      item({ id: "root" }),
      item({ id: "kid", parentId: "root" }),
      item({ id: "grand", parentId: "kid" }),
    ]);

    expect(roots.map((r) => r.id)).toEqual(["root"]);
    expect(childrenOf.get("root")?.map((c) => c.id)).toEqual(["kid"]);
    expect(childrenOf.get("kid")?.map((c) => c.id)).toEqual(["grand"]);
  });

  it("treats an item with parentId null as a root", () => {
    const { roots } = buildTree([item({ id: "a" }), item({ id: "b" })]);
    expect(roots).toHaveLength(2);
  });

  it("renders an orphan as a root instead of dropping it", () => {
    // Happens when a sub-entry arrives via SSE while its parent is beyond the
    // loaded page of roots. Losing it silently would be worse than misplacing it.
    const { roots, childrenOf } = buildTree([item({ id: "kid", parentId: "not-loaded" })]);

    expect(roots.map((r) => r.id)).toEqual(["kid"]);
    expect(childrenOf.size).toBe(0);
  });

  it("does not loop on a self-referencing item", () => {
    const { roots } = buildTree([item({ id: "loop", parentId: "loop" })]);
    expect(roots.map((r) => r.id)).toEqual(["loop"]);
  });

  it("sorts roots newest first", () => {
    const { roots } = buildTree([
      item({ id: "old", createdAt: "2026-03-16T10:00:00.000Z" }),
      item({ id: "new", createdAt: "2026-03-16T12:00:00.000Z" }),
    ]);

    expect(roots.map((r) => r.id)).toEqual(["new", "old"]);
  });

  it("sorts children OLDEST first so new sub-entries append at the bottom", () => {
    const { childrenOf } = buildTree([
      item({ id: "root" }),
      item({ id: "late", parentId: "root", createdAt: "2026-03-16T12:00:00.000Z" }),
      item({ id: "early", parentId: "root", createdAt: "2026-03-16T10:00:00.000Z" }),
    ]);

    expect(childrenOf.get("root")?.map((c) => c.id)).toEqual(["early", "late"]);
  });

  it("puts pinned items first at both levels", () => {
    const { roots, childrenOf } = buildTree([
      item({ id: "root" }),
      item({ id: "plain-root", createdAt: "2026-03-16T13:00:00.000Z" }),
      item({ id: "pinned-root", isPinned: true, createdAt: "2026-03-16T09:00:00.000Z" }),
      item({ id: "kid-early", parentId: "root", createdAt: "2026-03-16T10:00:00.000Z" }),
      item({
        id: "kid-pinned",
        parentId: "root",
        isPinned: true,
        createdAt: "2026-03-16T14:00:00.000Z",
      }),
    ]);

    expect(roots[0].id).toBe("pinned-root");
    expect(childrenOf.get("root")?.[0].id).toBe("kid-pinned");
  });

  it("returns empty structures for no items", () => {
    const { roots, childrenOf } = buildTree([]);
    expect(roots).toEqual([]);
    expect(childrenOf.size).toBe(0);
  });
});

describe("compareRoots / compareChildren", () => {
  const older = item({ id: "a", createdAt: "2026-03-16T10:00:00.000Z" });
  const newer = item({ id: "b", createdAt: "2026-03-16T12:00:00.000Z" });

  it("orders roots newest first and children oldest first", () => {
    expect(compareRoots(newer, older)).toBeLessThan(0);
    expect(compareChildren(older, newer)).toBeLessThan(0);
  });

  it("prefers pinned regardless of direction", () => {
    const pinned = item({ id: "p", isPinned: true, createdAt: "2026-03-16T09:00:00.000Z" });
    expect(compareRoots(pinned, newer)).toBeLessThan(0);
    expect(compareChildren(pinned, older)).toBeLessThan(0);
  });
});

describe("descendantIds / countDescendants", () => {
  const { childrenOf } = buildTree([
    item({ id: "root" }),
    item({ id: "kid-a", parentId: "root", createdAt: "2026-03-16T10:00:00.000Z" }),
    item({ id: "kid-b", parentId: "root", createdAt: "2026-03-16T11:00:00.000Z" }),
    item({ id: "grand", parentId: "kid-a" }),
    item({ id: "other" }),
  ]);

  it("collects children and grandchildren", () => {
    expect(descendantIds(childrenOf, "root").sort()).toEqual(["grand", "kid-a", "kid-b"]);
    expect(countDescendants(childrenOf, "root")).toBe(3);
  });

  it("collects only the subtree below a child", () => {
    expect(descendantIds(childrenOf, "kid-a")).toEqual(["grand"]);
  });

  it("returns nothing for a leaf", () => {
    expect(descendantIds(childrenOf, "grand")).toEqual([]);
    expect(countDescendants(childrenOf, "other")).toBe(0);
  });
});

describe("itemLabel", () => {
  it("prefers the title", () => {
    expect(itemLabel(item({ id: "a", title: "Projekt LocSpi", fileName: "x.zip" }))).toBe(
      "Projekt LocSpi"
    );
  });

  it("falls back to the file name", () => {
    expect(itemLabel(item({ id: "a", type: "FILE", fileName: "LocSpi.zip", content: undefined }))).toBe(
      "LocSpi.zip"
    );
  });

  it("falls back to the first line of the content", () => {
    expect(itemLabel(item({ id: "a", content: "Erste Zeile\nZweite Zeile" }))).toBe("Erste Zeile");
  });

  it("truncates a long first line", () => {
    const label = itemLabel(item({ id: "a", content: "x".repeat(80) }));
    expect(label).toHaveLength(41);
    expect(label.endsWith("…")).toBe(true);
  });

  it("falls back to a generic word for empty content", () => {
    expect(itemLabel(item({ id: "a", content: "   " }))).toBe("Eintrag");
    expect(itemLabel(item({ id: "a", content: undefined }))).toBe("Eintrag");
  });
});

describe("subitemsRegionId", () => {
  it("is stable for the same id", () => {
    expect(subitemsRegionId("abc")).toBe("subitems-abc");
    expect(subitemsRegionId("abc")).toBe(subitemsRegionId("abc"));
  });
});
