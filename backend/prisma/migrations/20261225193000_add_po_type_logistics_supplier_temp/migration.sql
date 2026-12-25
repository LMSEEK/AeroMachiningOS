-- PurchaseOrder: 采购类型 + 交期物流
ALTER TABLE "PurchaseOrder" ADD COLUMN "procurementType" TEXT NOT NULL DEFAULT 'PRODUCTION';
ALTER TABLE "PurchaseOrder" ADD COLUMN "orderDate" TIMESTAMP;
ALTER TABLE "PurchaseOrder" ADD COLUMN "promisedDate" TIMESTAMP;
ALTER TABLE "PurchaseOrder" ADD COLUMN "shipMethod" TEXT;
ALTER TABLE "PurchaseOrder" ADD COLUMN "shippingAddress" TEXT;
ALTER TABLE "PurchaseOrder" ADD COLUMN "remarks" TEXT;
CREATE INDEX "PurchaseOrder_procurementType_idx" ON "PurchaseOrder"("procurementType");

-- Supplier: 临时供应商
ALTER TABLE "Supplier" ADD COLUMN "isTemporary" BOOLEAN NOT NULL DEFAULT false;