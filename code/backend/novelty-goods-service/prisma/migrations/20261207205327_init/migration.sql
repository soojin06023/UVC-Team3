-- CreateTable
CREATE TABLE "SupplierOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL DEFAULT 'RECEIVED',
    "receivedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expectedReadyAt" DATETIME,
    "updatedAt" DATETIME NOT NULL,
    "processingStartedAt" DATETIME,
    "processingCompletedAt" DATETIME
);

-- CreateTable
CREATE TABLE "SupplierOrderLine" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "supplierOrderId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "orderedQuantity" INTEGER NOT NULL,
    "preparedQuantity" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "SupplierOrderLine_supplierOrderId_fkey" FOREIGN KEY ("supplierOrderId") REFERENCES "SupplierOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SupplierException" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "supplierOrderId" TEXT NOT NULL,
    "orderLineId" INTEGER,
    "type" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" DATETIME,
    CONSTRAINT "SupplierException_supplierOrderId_fkey" FOREIGN KEY ("supplierOrderId") REFERENCES "SupplierOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SupplierException_supplierOrderId_orderLineId_fkey" FOREIGN KEY ("supplierOrderId", "orderLineId") REFERENCES "SupplierOrderLine" ("supplierOrderId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

-- CreateTable
CREATE TABLE "SupplierShipment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "supplierOrderId" TEXT NOT NULL,
    "deliveryReference" TEXT NOT NULL,
    "trackingNumber" TEXT,
    "pickupStatus" TEXT NOT NULL DEFAULT 'REQUESTED',
    "collectedAt" DATETIME,
    CONSTRAINT "SupplierShipment_supplierOrderId_fkey" FOREIGN KEY ("supplierOrderId") REFERENCES "SupplierOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "SupplierOrder_status_updatedAt_idx" ON "SupplierOrder"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierOrderLine_supplierOrderId_sku_key" ON "SupplierOrderLine"("supplierOrderId", "sku");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierOrderLine_supplierOrderId_id_key" ON "SupplierOrderLine"("supplierOrderId", "id");

-- CreateIndex
CREATE INDEX "SupplierException_supplierOrderId_resolvedAt_idx" ON "SupplierException"("supplierOrderId", "resolvedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierShipment_supplierOrderId_key" ON "SupplierShipment"("supplierOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierShipment_deliveryReference_key" ON "SupplierShipment"("deliveryReference");
