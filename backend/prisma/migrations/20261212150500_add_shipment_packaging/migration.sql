-- 发货与包装追溯：仅新增可空字段，不修改或清空既有业务数据。
ALTER TABLE "Shipment" ADD COLUMN "carrier" TEXT;
ALTER TABLE "Shipment" ADD COLUMN "packageCount" INTEGER;
ALTER TABLE "Shipment" ADD COLUMN "netWeight" DECIMAL(10,3);
ALTER TABLE "Shipment" ADD COLUMN "grossWeight" DECIMAL(10,3);
ALTER TABLE "Shipment" ADD COLUMN "packageDimensions" TEXT;
ALTER TABLE "Shipment" ADD COLUMN "shippingMarks" TEXT;
