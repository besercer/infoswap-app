import { describe, it, expect, vi, beforeEach } from "vitest";

const findMany = vi.fn();
vi.mock("@/lib/db", () => ({ db: { clipboardItem: { findMany: (a: unknown) => findMany(a) } } }));

import { fetchDescendants } from "./item-descendants";

describe("fetchDescendants", () => {
  beforeEach(() => findMany.mockReset());

  it("does not query for an empty root list", async () => {
    expect(await fetchDescendants("u1", [])).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("stops after the first level when there are no children", async () => {
    findMany.mockResolvedValueOnce([]);
    expect(await fetchDescendants("u1", ["r1"])).toEqual([]);
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it("returns children followed by grandchildren, scoped to the user", async () => {
    findMany
      .mockResolvedValueOnce([{ id: "c1" }, { id: "c2" }])
      .mockResolvedValueOnce([{ id: "g1" }]);

    const rows = await fetchDescendants("u1", ["r1"]);

    expect(rows.map((row) => row.id)).toEqual(["c1", "c2", "g1"]);
    expect(findMany.mock.calls[0][0].where).toEqual({ userId: "u1", parentId: { in: ["r1"] } });
    expect(findMany.mock.calls[1][0].where).toEqual({ userId: "u1", parentId: { in: ["c1", "c2"] } });
  });
});
