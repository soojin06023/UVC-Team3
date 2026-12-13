-- CreateTable
CREATE TABLE "customers" (
    "customer_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "account_type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "company_name" TEXT,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "addresses" (
    "address_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "customer_id" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "street" TEXT NOT NULL,
    "postcode" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    CONSTRAINT "addresses_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers" ("customer_id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "products" (
    "sku" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "product_type" TEXT NOT NULL,
    "size" TEXT,
    "colour" TEXT NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "image_url" TEXT,
    "available_qty" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "baskets" (
    "basket_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "customer_id" INTEGER NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "baskets_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers" ("customer_id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "basket_items" (
    "item_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "basket_id" INTEGER NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "custom_text" TEXT,
    "image_url" TEXT,
    CONSTRAINT "basket_items_basket_id_fkey" FOREIGN KEY ("basket_id") REFERENCES "baskets" ("basket_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "basket_items_sku_fkey" FOREIGN KEY ("sku") REFERENCES "products" ("sku") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "customer_orders" (
    "web_order_no" TEXT NOT NULL PRIMARY KEY,
    "customer_id" INTEGER NOT NULL,
    "address_id" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "total_cents" INTEGER NOT NULL,
    "ordered_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "promised_at" DATETIME NOT NULL,
    "completed_at" DATETIME,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "customer_orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers" ("customer_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "customer_orders_address_id_fkey" FOREIGN KEY ("address_id") REFERENCES "addresses" ("address_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "order_lines" (
    "line_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "web_order_no" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price_cents" INTEGER NOT NULL,
    CONSTRAINT "order_lines_web_order_no_fkey" FOREIGN KEY ("web_order_no") REFERENCES "customer_orders" ("web_order_no") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "order_lines_sku_fkey" FOREIGN KEY ("sku") REFERENCES "products" ("sku") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "personalisations" (
    "personalisation_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "line_id" INTEGER NOT NULL,
    "custom_text" TEXT,
    "image_url" TEXT,
    "check_status" TEXT NOT NULL DEFAULT 'pending',
    "checked_at" DATETIME,
    CONSTRAINT "personalisations_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "order_lines" ("line_id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payments" (
    "payment_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "web_order_no" TEXT,
    "method" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "paid_at" DATETIME,
    CONSTRAINT "payments_web_order_no_fkey" FOREIGN KEY ("web_order_no") REFERENCES "customer_orders" ("web_order_no") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "invoices" (
    "invoice_no" TEXT NOT NULL PRIMARY KEY,
    "web_order_no" TEXT NOT NULL,
    "total_cents" INTEGER NOT NULL,
    "issued_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "invoices_web_order_no_fkey" FOREIGN KEY ("web_order_no") REFERENCES "customer_orders" ("web_order_no") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "complaints" (
    "complaint_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "customer_id" INTEGER NOT NULL,
    "web_order_no" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "complaints_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers" ("customer_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "complaints_web_order_no_fkey" FOREIGN KEY ("web_order_no") REFERENCES "customer_orders" ("web_order_no") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "customers_email_key" ON "customers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "baskets_customer_id_key" ON "baskets"("customer_id");

-- CreateIndex
CREATE INDEX "customer_orders_updated_at_idx" ON "customer_orders"("updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "personalisations_line_id_key" ON "personalisations"("line_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_web_order_no_key" ON "invoices"("web_order_no");

-- CreateIndex
CREATE INDEX "complaints_created_at_idx" ON "complaints"("created_at");
