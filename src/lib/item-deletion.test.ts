import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Prisma } from "@prisma/client";

vi.mock("fs/promises", () => ({ unlink: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: {} }));

import { unlink } from "fs/promises";
import { promoteChildrenInTx, unlinkItemFiles, type DeletableRow } from "./item-deletion";

/**
 * Records the order of calls against a transaction client. This is a unit test of
 * the orchestration, not a stand-in for an integration test — the point is to pin
 * down the one sequence whose reversal would silently destroy sub-entries.
 */
function makeTx(children: { id: string }[] = []) {
  const calls: string[] = [];
  const args: Record<string, unknown> = {};

  const tx = {
    clipboardItem: {
      findMany: vi.fn(async (a: unknown) => {
        calls.push("findMany");
        args.findMany = a;
        return children;
      }),
      updateMany: vi.fn(async (a: unknown) => {
        calls.push("updateMany");
        args.updateMany = a;
        return { count: children.length };
      }),
      deleteMany: vi.fn(async (a: unknown) => {
        calls.push("deleteMany");
        args.deleteMany = a;
        return { count: 1 };
      }),
    },
    user: {
      update: vi.fn(async (a: unknown) => {
        calls.push("user.update");
        args.userUpdate = a;
        return {};
      }),
    },
    // Storage is given back with a clamped raw UPDATE, not Prisma's decrement —
    // see decrementStorageUsed. Captured as the tagged-template parts so the
    // test can assert both the SQL shape and the bound values.
    $executeRaw: vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      calls.push("$executeRaw");
      args.rawSql = strings.join("?");
      args.rawValues = values;
      return 1;
    }),
  };

  return { tx: tx as unknown as Prisma.TransactionClient, calls, args };
}

describe("promoteChildrenInTx", () => {
  it("re-parents the children BEFORE deleting the item", async () => {
    // If this order ever flips, the foreign key cascade eats the sub-entries
    // before they are moved — unrecoverable data loss.
    const { tx, calls } = makeTx([{ id: "kid-a" }, { id: "kid-b" }]);

    await promoteChildrenInTx(tx, "user-1", {
      id: "root-1",
      parentId: null,
      type: "TEXT",
      fileSize: null,
    });

    expect(calls.indexOf("updateMany")).toBeLessThan(calls.indexOf("deleteMany"));
  });

  it("promotes children of a root to root level", async () => {
    const { tx, args } = makeTx([{ id: "kid-a" }]);

    await promoteChildrenInTx(tx, "user-1", {
      id: "root-1",
      parentId: null,
      type: "TEXT",
      fileSize: null,
    });

    expect(args.updateMany).toMatchObject({
      where: { parentId: "root-1", userId: "user-1" },
      data: { parentId: null },
    });
  });

  it("promotes grandchildren to the root, not to root level", async () => {
    const { tx, args } = makeTx([{ id: "grand-a" }]);

    await promoteChildrenInTx(tx, "user-1", {
      id: "kid-1",
      parentId: "root-1",
      type: "TEXT",
      fileSize: null,
    });

    expect(args.updateMany).toMatchObject({ data: { parentId: "root-1" } });
  });

  it("returns the promoted child ids", async () => {
    const { tx } = makeTx([{ id: "kid-a" }, { id: "kid-b" }]);

    const ids = await promoteChildrenInTx(tx, "user-1", {
      id: "root-1",
      parentId: null,
      type: "TEXT",
      fileSize: null,
    });

    expect(ids).toEqual(["kid-a", "kid-b"]);
  });

  it("scopes the delete by userId so it cannot touch another user's row", async () => {
    const { tx, args } = makeTx();

    await promoteChildrenInTx(tx, "user-1", {
      id: "root-1",
      parentId: null,
      type: "TEXT",
      fileSize: null,
    });

    expect(args.deleteMany).toMatchObject({ where: { id: "root-1", userId: "user-1" } });
  });

  it("decrements storage for a FILE item", async () => {
    const { tx, args, calls } = makeTx();

    await promoteChildrenInTx(tx, "user-1", {
      id: "file-1",
      parentId: null,
      type: "FILE",
      fileSize: 2048,
    });

    expect(calls.filter((c) => c === "$executeRaw")).toHaveLength(1);
    expect(args.rawValues).toEqual([2048, "user-1"]);
  });

  it("clamps the storage decrement at zero", async () => {
    // Without the floor, drift between storageUsed and the rows it summarises
    // turns into a negative number, which reads as free space and lets the
    // account upload past its quota.
    const { tx, args } = makeTx();

    await promoteChildrenInTx(tx, "user-1", {
      id: "file-1",
      parentId: null,
      type: "FILE",
      fileSize: 2048,
    });

    expect(args.rawSql).toMatch(/GREATEST\(0,/);
  });

  it("does not touch storage for a TEXT item", async () => {
    const { tx, calls } = makeTx();

    await promoteChildrenInTx(tx, "user-1", {
      id: "text-1",
      parentId: null,
      type: "TEXT",
      fileSize: null,
    });

    // Checks $executeRaw, not user.update: storage is reclaimed with a clamped
    // raw statement now, so asserting on user.update would pass vacuously.
    expect(calls).not.toContain("$executeRaw");
  });
});

describe("unlinkItemFiles", () => {
  beforeEach(() => {
    vi.mocked(unlink).mockReset();
    vi.mocked(unlink).mockResolvedValue(undefined);
  });

  const fileRow = (id: string, filePath: string | null): DeletableRow => ({
    id,
    userId: "user-1",
    type: "FILE",
    filePath,
    fileSize: 100,
  });

  it("unlinks one file per FILE row", async () => {
    await unlinkItemFiles([fileRow("a", "/data/a"), fileRow("b", "/data/b")]);

    expect(unlink).toHaveBeenCalledTimes(2);
    expect(unlink).toHaveBeenCalledWith("/data/a");
    expect(unlink).toHaveBeenCalledWith("/data/b");
  });

  it("skips TEXT rows and FILE rows without a path", async () => {
    await unlinkItemFiles([
      { id: "t", userId: "user-1", type: "TEXT", filePath: null, fileSize: null },
      fileRow("f", null),
    ]);

    expect(unlink).not.toHaveBeenCalled();
  });

  it("does not reject when a file is already gone, but logs it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(unlink).mockRejectedValueOnce(new Error("ENOENT"));

    await expect(
      unlinkItemFiles([fileRow("a", "/data/a"), fileRow("b", "/data/b")])
    ).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledOnce();
    // The surviving file is still removed — one failure must not abort the rest.
    expect(unlink).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});
