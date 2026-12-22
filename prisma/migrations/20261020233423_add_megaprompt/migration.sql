-- AlterTable
ALTER TABLE "clipboard_items" ADD COLUMN     "isMegaprompt" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "megapromptReasoning" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "megapromptTarget" TEXT NOT NULL DEFAULT 'claude';
