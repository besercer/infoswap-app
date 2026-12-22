/**
 * Encrypts titles that were stored in plain text before title encryption existed.
 * Safe to run repeatedly: already encrypted titles are skipped.
 */
import { PrismaClient } from "@prisma/client";
import { encryptTitle, isEncryptedTitle } from "../src/lib/title-encryption";

const db = new PrismaClient();

async function main() {
  const items = await db.clipboardItem.findMany({
    where: { title: { not: null } },
    select: { id: true, title: true, updatedAt: true, user: { select: { encryptionSalt: true } } },
  });

  let count = 0;
  for (const { id, title, updatedAt, user } of items) {
    if (!title || isEncryptedTitle(title)) continue;
    // Matching on the old title keeps a rename that happens meanwhile.
    const result = await db.clipboardItem.updateMany({
      where: { id, title },
      data: { title: encryptTitle(title, user.encryptionSalt), updatedAt },
    });
    count += result.count;
  }
  console.log(`Encrypted ${count} titles.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
