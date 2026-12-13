-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_customer_orders" (
    "web_order_no" TEXT NOT NULL PRIMARY KEY,
    "customer_id" INTEGER NOT NULL,
    "address_id" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "total_cents" INTEGER NOT NULL,
    "delivery_cents" INTEGER NOT NULL DEFAULT 0,
    "discount_cents" INTEGER NOT NULL DEFAULT 0,
    "discount_code" TEXT,
    "ordered_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "promised_at" DATETIME NOT NULL,
    "completed_at" DATETIME,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "customer_orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers" ("customer_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "customer_orders_address_id_fkey" FOREIGN KEY ("address_id") REFERENCES "addresses" ("address_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_customer_orders" ("address_id", "completed_at", "customer_id", "ordered_at", "priority", "promised_at", "status", "total_cents", "updated_at", "web_order_no") SELECT "address_id", "completed_at", "customer_id", "ordered_at", "priority", "promised_at", "status", "total_cents", "updated_at", "web_order_no" FROM "customer_orders";
DROP TABLE "customer_orders";
ALTER TABLE "new_customer_orders" RENAME TO "customer_orders";
CREATE INDEX "customer_orders_updated_at_idx" ON "customer_orders"("updated_at");
CREATE TABLE "new_products" (
    "sku" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "product_type" TEXT NOT NULL,
    "size" TEXT,
    "colour" TEXT NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "original_price_cents" INTEGER,
    "collection" TEXT,
    "personalisable" BOOLEAN NOT NULL DEFAULT true,
    "image_url" TEXT,
    "available_qty" INTEGER NOT NULL
);
INSERT INTO "new_products" ("available_qty", "colour", "description", "image_url", "name", "price_cents", "product_type", "size", "sku") SELECT "available_qty", "colour", "description", "image_url", "name", "price_cents", "product_type", "size", "sku" FROM "products";
DROP TABLE "products";
ALTER TABLE "new_products" RENAME TO "products";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
