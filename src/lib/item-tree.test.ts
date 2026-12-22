import { describe, it, expect } from "vitest";
import {
  MAX_ITEM_DEPTH,
  MAX_CHILDREN_PER_ITEM,
  canAcceptChild,
  canAddChild,
  expandSubtreeIds,
  sumFileBytesByUser,
  buildPromoteEvents,
} from "./item-tree";

describe("MAX_ITEM_DEPTH", () => {
  it("allows three levels: root, child, grandchild", () => {
    expect(MAX_ITEM_DEPTH).toBe(3);
  });
});

describe("canAcceptChild", () => {
  it("accepts a root as parent", () => {
    expect(canAcceptChild({ parentId: null })).toBe(true);
  });

  it("accepts a child of a root as parent", () => {
    expect(canAcceptChild({ parentId: "root-1", parent: { parentId: null } })).toBe(true);
  });

  it("rejects a grandchild as parent", () => {
    expect(canAcceptChild({ parentId: "child-1", parent: { parentId: "root-1" } })).toBe(false);
  });

  it("fails closed when the grandparent was not selected", () => {
    // Denying is the safe default: a missing `parent` means we cannot prove the depth.
    expect(canAcceptChild({ parentId: "child-1" })).toBe(false);
    expect(canAcceptChild({ parentId: "child-1", parent: null })).toBe(false);
  });
});

describe("canAddChild", () => {
  it("allows children below the limit", () => {
    expect(canAddChild(0)).toBe(true);
    expect(canAddChild(MAX_CHILDREN_PER_ITEM - 1)).toBe(true);
  });

  it("rejects at and above the limit", () => {
    expect(canAddChild(MAX_CHILDREN_PER_ITEM)).toBe(false);
    expect(canAddChild(MAX_CHILDREN_PER_ITEM + 1)).toBe(false);
  });
});

describe("expandSubtreeIds", () => {
  const rows = [
    { id: "root", parentId: null },
    { id: "kid-a", parentId: "root" },
    { id: "kid-b", parentId: "root" },
    { id: "grand", parentId: "kid-a" },
    { id: "other", parentId: null },
  ];

  it("collects the root plus children and grandchildren", () => {
    expect(expandSubtreeIds(rows, ["root"]).sort()).toEqual(
      ["grand", "kid-a", "kid-b", "root"].sort()
    );
  });

  it("collects only the subtree below a child", () => {
    expect(expandSubtreeIds(rows, ["kid-a"]).sort()).toEqual(["grand", "kid-a"].sort());
  });

  it("returns just the id for a leaf", () => {
    expect(expandSubtreeIds(rows, ["grand"])).toEqual(["grand"]);
  });

  it("deduplicates overlapping input", () => {
    const ids = expandSubtreeIds(rows, ["root", "kid-a", "grand"]);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
  });

  it("returns the id even when it is not present in rows", () => {
    expect(expandSubtreeIds(rows, ["ghost"])).toEqual(["ghost"]);
  });

  it("returns an empty array for empty input", () => {
    expect(expandSubtreeIds(rows, [])).toEqual([]);
    expect(expandSubtreeIds([], ["root"])).toEqual(["root"]);
  });

  it("terminates on a self-referencing row", () => {
    const cyclic = [{ id: "loop", parentId: "loop" }];
    expect(expandSubtreeIds(cyclic, ["loop"])).toEqual(["loop"]);
  });

  it("terminates on a two-row cycle", () => {
    const cyclic = [
      { id: "a", parentId: "b" },
      { id: "b", parentId: "a" },
    ];
    expect(expandSubtreeIds(cyclic, ["a"]).sort()).toEqual(["a", "b"]);
  });
});

describe("sumFileBytesByUser", () => {
  it("sums file sizes per user", () => {
    const totals = sumFileBytesByUser([
      { userId: "u1", type: "FILE", fileSize: 100 },
      { userId: "u1", type: "FILE", fileSize: 250 },
      { userId: "u2", type: "FILE", fileSize: 70 },
    ]);

    expect(totals.get("u1")).toBe(350);
    expect(totals.get("u2")).toBe(70);
  });

  it("ignores TEXT rows", () => {
    const totals = sumFileBytesByUser([
      { userId: "u1", type: "TEXT", fileSize: null },
      { userId: "u1", type: "FILE", fileSize: 40 },
    ]);

    expect(totals.get("u1")).toBe(40);
  });

  it("ignores FILE rows without a size", () => {
    const totals = sumFileBytesByUser([{ userId: "u1", type: "FILE", fileSize: null }]);

    expect(totals.has("u1")).toBe(false);
  });

  it("returns an empty map for no rows", () => {
    expect(sumFileBytesByUser([]).size).toBe(0);
  });
});

describe("buildPromoteEvents", () => {
  it("emits one item_updated per promoted child with the new parent", () => {
    const events = buildPromoteEvents(["kid-a", "kid-b"], "root-1");

    expect(events).toEqual([
      { type: "item_updated", data: { itemId: "kid-a", item: { id: "kid-a", parentId: "root-1" } } },
      { type: "item_updated", data: { itemId: "kid-b", item: { id: "kid-b", parentId: "root-1" } } },
    ]);
  });

  it("uses null when children are promoted to root level", () => {
    const events = buildPromoteEvents(["kid-a"], null);

    expect(events[0].data).toEqual({ itemId: "kid-a", item: { id: "kid-a", parentId: null } });
  });

  it("emits nothing for no children", () => {
    expect(buildPromoteEvents([], null)).toEqual([]);
  });
});
