-- AlterTable
ALTER TABLE "orders" ADD COLUMN "external_ref" TEXT;
ALTER TABLE "orders" ADD COLUMN "tracking_no" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "orders_external_ref_key" ON "orders"("external_ref");

