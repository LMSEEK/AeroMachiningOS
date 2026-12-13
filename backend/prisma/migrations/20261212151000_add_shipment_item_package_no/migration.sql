-- 装箱明细的箱号分配；仅新增可空列，已有发货明细保持不变。
ALTER TABLE "ShipmentItem" ADD COLUMN "packageNo" TEXT;
