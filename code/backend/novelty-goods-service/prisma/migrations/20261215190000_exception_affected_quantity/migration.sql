-- A known affected-unit count is optional for existing and partner-reported exceptions.
-- NULL means unknown/not applicable, never zero units.
ALTER TABLE "SupplierException" ADD COLUMN "affectedQuantity" INTEGER;
