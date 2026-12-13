-- 单公司品牌、LOGO 与印章配置
CREATE TABLE "CompanyProfile" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "nameCn" TEXT,
    "nameEn" TEXT,
    "addressCn" TEXT,
    "addressEn" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "website" TEXT,
    "verifyBaseUrl" TEXT,
    "logoData" BYTEA,
    "logoMimeType" TEXT,
    "stampData" BYTEA,
    "stampMimeType" TEXT,
    "stampEnabled" BOOLEAN NOT NULL DEFAULT false,
    "stampLabel" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyProfile_pkey" PRIMARY KEY ("id")
);

-- 每次下载的独立 PDF 副本验真与吊销记录（不依赖业务单据外键）
CREATE TABLE "DocumentVerification" (
    "id" TEXT NOT NULL,
    "verificationNo" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "shipmentNo" TEXT NOT NULL,
    "docType" TEXT NOT NULL,
    "docNo" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "pdfSha256" TEXT NOT NULL,
    "stampApplied" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'VALID',
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "issuedBy" TEXT,
    "queryCount" INTEGER NOT NULL DEFAULT 0,
    "lastQueriedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revokedBy" TEXT,
    "revokeReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentVerification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DocumentVerification_verificationNo_key" ON "DocumentVerification"("verificationNo");
CREATE INDEX "DocumentVerification_shipmentId_docType_docNo_idx" ON "DocumentVerification"("shipmentId", "docType", "docNo");
CREATE INDEX "DocumentVerification_shipmentNo_idx" ON "DocumentVerification"("shipmentNo");
CREATE INDEX "DocumentVerification_pdfSha256_idx" ON "DocumentVerification"("pdfSha256");
CREATE INDEX "DocumentVerification_status_issuedAt_idx" ON "DocumentVerification"("status", "issuedAt");
