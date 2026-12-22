-- AlterTable
ALTER TABLE "clipboard_items" ADD COLUMN     "parentId" TEXT;

-- CreateIndex
CREATE INDEX "clipboard_items_userId_parentId_createdAt_idx" ON "clipboard_items"("userId", "parentId", "createdAt");

-- CreateIndex
CREATE INDEX "clipboard_items_parentId_idx" ON "clipboard_items"("parentId");

-- AddForeignKey
ALTER TABLE "clipboard_items" ADD CONSTRAINT "clipboard_items_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "clipboard_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
