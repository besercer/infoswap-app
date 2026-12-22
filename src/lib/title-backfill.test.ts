import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { encrypt } from "./encryption";
import { backfillTitles } from "./title-backfill";
import { decryptTitle, encryptTitle } from "./title-encryption";

const SALT = "salt";
const UPDATED = new Date("2026-01-01");

function fakeDb(titles: string[], writeCount = 1) {
  const content = encrypt("content", SALT);
  const updateMany = vi.fn().mockResolvedValue({ count: writeCount });
  const db = {
    clipboardItem: {
      findFirst: vi.fn().mockResolvedValue({
        encryptedContent: content.encrypted,
        contentIv: content.iv,
        fileName: null,
        user: { encryptionSalt: SALT },
      }),
      findMany: vi.fn().mockResolvedValue(
        titles.map((title, i) => ({
          id: String(i),
          title,
          updatedAt: UPDATED,
          user: { encryptionSalt: SALT },
        }))
      ),
      updateMany,
    },
  } as unknown as PrismaClient;
  return { db, updateMany };
}

describe("backfillTitles", () => {
  beforeEach(() => {
    vi.stubEnv("ENCRYPTION_MASTER_KEY", "ab".repeat(32));
  });

  it("encrypts plain titles, including one that looks encrypted, and skips finished ones", async () => {
    const done = encryptTitle("done", SALT);
    const { db, updateMany } = fakeDb(["plain", "enc:v1:abc", done]);

    expect(await backfillTitles(db)).toEqual({ encrypted: 2, skipped: 0 });
    const written = updateMany.mock.calls.map(([args]) => decryptTitle(args.data.title, SALT));
    expect(written).toEqual(["plain", "enc:v1:abc"]);
  });

  it("changes nothing when the master key is wrong", async () => {
    const { db, updateMany } = fakeDb(["plain"]);
    vi.stubEnv("ENCRYPTION_MASTER_KEY", "cd".repeat(32));

    await expect(backfillTitles(db)).rejects.toThrow("ENCRYPTION_MASTER_KEY");
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("does not overwrite items edited in the meantime", async () => {
    const { db, updateMany } = fakeDb(["plain"], 0);

    expect(await backfillTitles(db)).toEqual({ encrypted: 0, skipped: 1 });
    expect(updateMany.mock.calls[0][0].where).toMatchObject({ title: "plain", updatedAt: UPDATED });
  });
});
