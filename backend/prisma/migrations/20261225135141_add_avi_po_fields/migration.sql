-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'CNY',
ADD COLUMN     "heatNoRequired" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "packingReq" TEXT,
ADD COLUMN     "paymentTerms" TEXT,
ADD COLUMN     "qualityReq" TEXT,
ADD COLUMN     "sourceRef" TEXT,
ADD COLUMN     "sourceType" TEXT;
