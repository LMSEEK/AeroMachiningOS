-- 对齐业务状态契约：数据库默认值与服务层状态机保持一致
-- 参考 backend/src/common/constants/status.constants.ts

ALTER TABLE "SalesOrder" ALTER COLUMN "status" SET DEFAULT 'CREATED';
ALTER TABLE "WorkOrder" ALTER COLUMN "status" SET DEFAULT 'CREATED';
ALTER TABLE "Shipment" ALTER COLUMN "status" SET DEFAULT 'READY';

-- 历史数据归一：旧默认值 PENDING 不在工单/销售订单状态机内，归一到 CREATED
UPDATE "SalesOrder" SET "status" = 'CREATED' WHERE "status" = 'PENDING';
UPDATE "WorkOrder" SET "status" = 'CREATED' WHERE "status" = 'PENDING';
