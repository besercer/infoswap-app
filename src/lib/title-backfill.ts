import type { PrismaClient } from "@prisma/client";
import { decrypt } from "./encryption";
import { encryptTitle, isEncryptedTitle } from "./title-encryption";

export interface BackfillResult {
  encrypted: number;
  /** Edited while the script ran; run it again for those. */
  changedMeanwhile: number;
  /** Content does not decrypt with this master key, so the title was left alone. */
  keyMismatch: number;
}

/**
 * Encrypts titles that were stored in plain text before title encryption existed.
 * Safe to run repeatedly.
 */
export async function backfillTitles(
  db: Pick<PrismaClient, "clipboardItem">
): Promise<BackfillResult> {
  const items = await db.clipboardItem.findMany({
    where: { title: { not: null } },
    select: {
      id: true,
      title: true,
      encryptedContent: true,
      fileName: true,
      contentIv: true,
      updatedAt: true,
      user: { select: { encryptionSalt: true } },
    },
  });

  const result: BackfillResult = { encrypted: 0, changedMeanwhile: 0, keyMismatch: 0 };
  for (const item of items) {
    const { id, title, updatedAt } = item;
    if (!title || isEncryptedTitle(title)) continue;

    const salt = item.user.encryptionSalt;
    // A wrong key would replace the readable title with something nobody can read.
    if (!canDecrypt(item.encryptedContent ?? item.fileName, item.contentIv, salt)) {
      result.keyMismatch++;
      continue;
    }

    const { count } = await db.clipboardItem.updateMany({
      where: { id, title, updatedAt },
      data: { title: encryptTitle(title, salt), updatedAt },
    });
    if (count === 1) result.encrypted++;
    else result.changedMeanwhile++;
  }
  return result;
}

function canDecrypt(value: string | null, iv: string | null, salt: string): boolean {
  if (!value || !iv) return false;
  try {
    decrypt(value, iv, salt);
    return true;
  } catch {
    return false;
  }
}
