-- 补齐交付 PDF 可选对象存储归档字段；下载接口实时生成，不依赖这两列。
ALTER TABLE "ShipmentDocument" ADD COLUMN IF NOT EXISTS "storageKey" TEXT;
ALTER TABLE "ShipmentDocument" ADD COLUMN IF NOT EXISTS "fileName" TEXT;
