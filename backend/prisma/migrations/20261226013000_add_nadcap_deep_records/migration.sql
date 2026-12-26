-- CreateTable: 炉温均匀性测试记录
CREATE TABLE "FurnaceTusRecord" (
    "id" TEXT NOT NULL,
    "recordNo" TEXT NOT NULL,
    "furnaceId" TEXT NOT NULL,
    "profileName" TEXT NOT NULL,
    "setTemp" DECIMAL NOT NULL,
    "toleranceBand" DECIMAL NOT NULL DEFAULT 10,
    "thermocouples" JSONB,
    "temperatureLog" JSONB,
    "result" TEXT NOT NULL DEFAULT 'PASSED',
    "deviationCount" INTEGER NOT NULL DEFAULT 0,
    "testDate" TIMESTAMP(3) NOT NULL,
    "nextDueDate" TIMESTAMP(3),
    "performedBy" TEXT,
    "certificateNo" TEXT,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FurnaceTusRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FurnaceTusRecord_recordNo_key" ON "FurnaceTusRecord"("recordNo");
CREATE INDEX "FurnaceTusRecord_furnaceId_testDate_idx" ON "FurnaceTusRecord"("furnaceId", "testDate");
CREATE INDEX "FurnaceTusRecord_result_nextDueDate_idx" ON "FurnaceTusRecord"("result", "nextDueDate");

-- CreateTable: 槽液分析记录
CREATE TABLE "TankSolutionRecord" (
    "id" TEXT NOT NULL,
    "recordNo" TEXT NOT NULL,
    "tankId" TEXT NOT NULL,
    "solutionType" TEXT NOT NULL,
    "analysisItems" JSONB NOT NULL,
    "additions" JSONB,
    "analysisDate" TIMESTAMP(3) NOT NULL,
    "nextDueDate" TIMESTAMP(3),
    "result" TEXT NOT NULL DEFAULT 'PASSED',
    "analyst" TEXT,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TankSolutionRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TankSolutionRecord_recordNo_key" ON "TankSolutionRecord"("recordNo");
CREATE INDEX "TankSolutionRecord_tankId_analysisDate_idx" ON "TankSolutionRecord"("tankId", "analysisDate");
CREATE INDEX "TankSolutionRecord_result_nextDueDate_idx" ON "TankSolutionRecord"("result", "nextDueDate");

-- CreateTable: NDT 人员资格记录
CREATE TABLE "NdtPersonnelRecord" (
    "id" TEXT NOT NULL,
    "recordNo" TEXT NOT NULL,
    "personName" TEXT NOT NULL,
    "employeeNo" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "certificationNo" TEXT NOT NULL,
    "qualifiedDate" TIMESTAMP(3) NOT NULL,
    "expiryDate" TIMESTAMP(3) NOT NULL,
    "visionTestDate" TIMESTAMP(3),
    "standard" TEXT,
    "result" TEXT NOT NULL DEFAULT 'ACTIVE',
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NdtPersonnelRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "NdtPersonnelRecord_recordNo_key" ON "NdtPersonnelRecord"("recordNo");
CREATE INDEX "NdtPersonnelRecord_personName_method_idx" ON "NdtPersonnelRecord"("personName", "method");
CREATE INDEX "NdtPersonnelRecord_expiryDate_idx" ON "NdtPersonnelRecord"("expiryDate");
