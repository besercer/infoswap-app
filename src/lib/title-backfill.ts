import type { PrismaClient } from "@prisma/client";
import { decrypt } from "./encryption";
import { decryptTitle, encryptTitle, isEncryptedTitle } from "./title-encryption";
import { DECRYPTION_FAILED } from "./decryption-failed";

/**
 * Encrypts titles that were stored in plain text before title encryption existed.
 * Safe to run repeatedly. `skipped` counts items edited meanwhile; run again for those.
 */
export async function backfillTitles(
  db: Pick<PrismaClient, "clipboardItem">
): Promise<{ encrypted: number; skipped: number }> {
  await assertMasterKeyMatches(db);

  const items = await db.clipboardItem.findMany({
    where: { title: { not: null } },
    select: { id: true, title: true, updatedAt: true, user: { select: { encryptionSalt: true } } },
  });

  let encrypted = 0;
  let skipped = 0;
  for (const { id, title, updatedAt, user } of items) {
    if (!title) continue;
    // A plain title may happen to start with the prefix; only one that decrypts is done.
    const isDone =
      isEncryptedTitle(title) && decryptTitle(title, user.encryptionSalt) !== DECRYPTION_FAILED;
    if (isDone) continue;

    const { count } = await db.clipboardItem.updateMany({
      where: { id, title, updatedAt },
      data: { title: encryptTitle(title, user.encryptionSalt), updatedAt },
    });
    if (count === 1) encrypted++;
    else skipped++;
  }
  return { encrypted, skipped };
}

/** A wrong key would overwrite every plain title with something nobody can read. */
async function assertMasterKeyMatches(db: Pick<PrismaClient, "clipboardItem">): Promise<void> {
  const sample = await db.clipboardItem.findFirst({
    where: { contentIv: { not: null } },
    orderBy: { createdAt: "desc" },
    select: {
      encryptedContent: true,
      fileName: true,
      contentIv: true,
      user: { select: { encryptionSalt: true } },
    },
  });
  const value = sample?.encryptedContent ?? sample?.fileName;
  if (!sample?.contentIv || !value) return;
  try {
    decrypt(value, sample.contentIv, sample.user.encryptionSalt);
  } catch {
    throw new Error("ENCRYPTION_MASTER_KEY does not decrypt existing content. Nothing was changed.");
  }
}
