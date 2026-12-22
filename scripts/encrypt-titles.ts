import { PrismaClient } from "@prisma/client";
import { backfillTitles } from "../src/lib/title-backfill";

const db = new PrismaClient();

backfillTitles(db)
  .then(({ encrypted, changedMeanwhile, keyMismatch }) => {
    console.log(`Encrypted ${encrypted} titles.`);
    if (changedMeanwhile > 0) {
      console.error(`${changedMeanwhile} items were edited meanwhile. Please run the script again.`);
    }
    if (keyMismatch > 0) {
      console.error(`${keyMismatch} titles left unchanged: ENCRYPTION_MASTER_KEY does not decrypt their content.`);
    }
    if (changedMeanwhile + keyMismatch > 0) process.exitCode = 1;
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
