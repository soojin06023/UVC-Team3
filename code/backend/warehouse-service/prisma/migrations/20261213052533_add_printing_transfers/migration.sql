-- CreateTable
CREATE TABLE "printing_transfers" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "reference" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PREPARING',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" DATETIME,
    "returned_at" DATETIME
);

-- CreateTable
CREATE TABLE "printing_transfer_lines" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "transfer_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "location_id" INTEGER NOT NULL,
    "sent_qty" INTEGER NOT NULL,
    "returned_qty" INTEGER NOT NULL DEFAULT 0,
    "damaged_qty" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "printing_transfer_lines_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "printing_transfers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "printing_transfer_lines_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "printing_transfer_lines_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "warehouse_locations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "printing_transfers_reference_key" ON "printing_transfers"("reference");
