import { PrismaClient } from "@prisma/client";
import { backfillTitles } from "../src/lib/title-backfill";

const db = new PrismaClient();

backfillTitles(db)
  .then(({ encrypted, skipped }) => {
    console.log(`Encrypted ${encrypted} titles.`);
    if (skipped > 0) {
      console.error(`${skipped} items were edited meanwhile. Please run the script again.`);
      process.exitCode = 1;
    }
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
