-- CreateTable
CREATE TABLE "parties" (
    "party_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "contact_phone" TEXT
);

-- CreateTable
CREATE TABLE "shipments" (
    "shipment_no" TEXT NOT NULL PRIMARY KEY,
    "scope" TEXT NOT NULL,
    "sender_id" INTEGER NOT NULL,
    "receiver_id" INTEGER NOT NULL,
    "source_order_no" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "length_cm" REAL NOT NULL,
    "width_cm" REAL NOT NULL,
    "height_cm" REAL NOT NULL,
    "weight_kg" REAL NOT NULL,
    "planned_pickup_at" DATETIME,
    "eta" DATETIME,
    "delivered_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "shipments_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "parties" ("party_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "shipments_receiver_id_fkey" FOREIGN KEY ("receiver_id") REFERENCES "parties" ("party_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "shipment_lines" (
    "line_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shipment_no" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    CONSTRAINT "shipment_lines_shipment_no_fkey" FOREIGN KEY ("shipment_no") REFERENCES "shipments" ("shipment_no") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tracking_events" (
    "event_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shipment_no" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "occurred_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    CONSTRAINT "tracking_events_shipment_no_fkey" FOREIGN KEY ("shipment_no") REFERENCES "shipments" ("shipment_no") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "incidents" (
    "incident_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shipment_no" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "effect" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "reported_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" DATETIME,
    CONSTRAINT "incidents_shipment_no_fkey" FOREIGN KEY ("shipment_no") REFERENCES "shipments" ("shipment_no") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "shipments_source_order_no_key" ON "shipments"("source_order_no");

-- CreateIndex
CREATE INDEX "tracking_events_occurred_at_idx" ON "tracking_events"("occurred_at");
