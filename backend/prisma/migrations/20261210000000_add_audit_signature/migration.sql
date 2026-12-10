-- 电子签名：关键审批（FAI 批准 / 产品放行 / MRB 处置 / 让步放行 /
-- 检验审批 / NCR 关闭）二次身份确认后的签名快照，用于防篡改审计。

ALTER TABLE "AuditLog" ADD COLUMN "signedBy" TEXT;
ALTER TABLE "AuditLog" ADD COLUMN "signedAt" TIMESTAMP(3);
