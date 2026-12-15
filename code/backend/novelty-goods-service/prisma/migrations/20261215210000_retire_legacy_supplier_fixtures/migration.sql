-- Retire only the nine reserved, standalone seed IDs. Never delete Warehouse orders.
-- Remove dependent exceptions before lines because the line relation is restrictive.
BEGIN TRANSACTION;
DELETE FROM "SupplierException" WHERE "supplierOrderId" IN ('SUP-0101', 'SUP-0102', 'SUP-0103', 'SUP-0104', 'SUP-0105', 'SUP-0106', 'SUP-0107', 'SUP-0108', 'SUP-0109');
DELETE FROM "SupplierShipment" WHERE "supplierOrderId" IN ('SUP-0101', 'SUP-0102', 'SUP-0103', 'SUP-0104', 'SUP-0105', 'SUP-0106', 'SUP-0107', 'SUP-0108', 'SUP-0109');
DELETE FROM "SupplierOrderLine" WHERE "supplierOrderId" IN ('SUP-0101', 'SUP-0102', 'SUP-0103', 'SUP-0104', 'SUP-0105', 'SUP-0106', 'SUP-0107', 'SUP-0108', 'SUP-0109');
DELETE FROM "SupplierOrder" WHERE "id" IN ('SUP-0101', 'SUP-0102', 'SUP-0103', 'SUP-0104', 'SUP-0105', 'SUP-0106', 'SUP-0107', 'SUP-0108', 'SUP-0109');
COMMIT;
