import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NadcapService {
  constructor(
    private prisma: PrismaService,
  ) {}

  // ── 炉温均匀性 TUS ──
  async listTus(params: any) {
    const furnaceId = params.furnaceId;
    const result = params.result;
    const page = parseInt(params.page) || 1;
    const pageSize = parseInt(params.pageSize) || 20;
    const where: any = {};
    if (furnaceId) where.furnaceId = furnaceId;
    if (result) where.result = result;
    const [items, total] = await Promise.all([
      this.prisma.furnaceTusRecord.findMany({
        where,
        orderBy: { testDate: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.furnaceTusRecord.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async createTus(data: any) {
    // 手动生成 TUS 编号（TUS-YYYYMMDD-XXX）
    const y = new Date().getFullYear();
    const m = String(new Date().getMonth() + 1).padStart(2, '0');
    const count = await this.prisma.furnaceTusRecord.count();
    const no = `TUS-${y}${m}${String(new Date().getDate()).padStart(2, '0')}-${String(count + 1).padStart(3, '0')}`;

    // 自动判定结果：偏差点数 > 0 且超差即 FAILED
    let result = data.result || 'PASSED';
    const deviationCount = data.deviationCount || 0;
    if (deviationCount > 0) result = 'FAILED';

    return this.prisma.furnaceTusRecord.create({
      data: {
        recordNo: no,
        furnaceId: data.furnaceId,
        profileName: data.profileName,
        setTemp: data.setTemp,
        toleranceBand: data.toleranceBand || 10,
        thermocouples: data.thermocouples,
        temperatureLog: data.temperatureLog,
        result,
        deviationCount,
        testDate: new Date(data.testDate),
        nextDueDate: data.nextDueDate ? new Date(data.nextDueDate) : null,
        performedBy: data.performedBy,
        certificateNo: data.certificateNo,
        remarks: data.remarks,
      },
    });
  }

  // ── 槽液分析 ──
  async listTank(params: any) {
    const tankId = params.tankId;
    const result = params.result;
    const page = parseInt(params.page) || 1;
    const pageSize = parseInt(params.pageSize) || 20;
    const where: any = {};
    if (tankId) where.tankId = tankId;
    if (result) where.result = result;
    const [items, total] = await Promise.all([
      this.prisma.tankSolutionRecord.findMany({
        where,
        orderBy: { analysisDate: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.tankSolutionRecord.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async createTank(data: any) {
    const count = await this.prisma.tankSolutionRecord.count();
    const y = new Date().getFullYear();
    const m = String(new Date().getMonth() + 1).padStart(2, '0');
    const d = String(new Date().getDate()).padStart(2, '0');
    const no = `TANK-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;

    // 自动判定：analysisItems 中有任何 result=FAIL 则整体 FAILED
    let result = data.result || 'PASSED';
    if (data.analysisItems && Array.isArray(data.analysisItems)) {
      const hasFail = data.analysisItems.some((i: any) => i.result === 'FAIL' || i.result === 'FAILED');
      if (hasFail) result = 'FAILED';
    }

    return this.prisma.tankSolutionRecord.create({
      data: {
        recordNo: no,
        tankId: data.tankId,
        solutionType: data.solutionType,
        analysisItems: data.analysisItems,
        additions: data.additions,
        analysisDate: new Date(data.analysisDate),
        nextDueDate: data.nextDueDate ? new Date(data.nextDueDate) : null,
        result,
        analyst: data.analyst,
        remarks: data.remarks,
      },
    });
  }

  // ── NDT 人员资格 ──
  async listNdt(params: any) {
    const method = params.method;
    const result = params.result;
    const page = parseInt(params.page) || 1;
    const pageSize = parseInt(params.pageSize) || 20;
    const where: any = {};
    if (method) where.method = method;
    if (result) where.result = result;
    const [items, total] = await Promise.all([
      this.prisma.ndtPersonnelRecord.findMany({
        where,
        orderBy: { expiryDate: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.ndtPersonnelRecord.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async createNdt(data: any) {
    const count = await this.prisma.ndtPersonnelRecord.count();
    const y = new Date().getFullYear();
    const m = String(new Date().getMonth() + 1).padStart(2, '0');
    const d = String(new Date().getDate()).padStart(2, '0');
    const no = `NDT-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;

    return this.prisma.ndtPersonnelRecord.create({
      data: {
        recordNo: no,
        personName: data.personName,
        employeeNo: data.employeeNo,
        method: data.method,
        level: data.level,
        certificationNo: data.certificationNo,
        qualifiedDate: new Date(data.qualifiedDate),
        expiryDate: new Date(data.expiryDate),
        visionTestDate: data.visionTestDate ? new Date(data.visionTestDate) : null,
        standard: data.standard,
        result: data.result || 'ACTIVE',
        remarks: data.remarks,
      },
    });
  }

  // ── 到期预警 ──
  async getExpiring(daysAhead = 30) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + daysAhead);

    const [tus, tanks, ndt] = await Promise.all([
      this.prisma.furnaceTusRecord.findMany({
        where: { nextDueDate: { lte: cutoff, gte: new Date() } },
        select: { recordNo: true, furnaceId: true, nextDueDate: true, result: true },
      }),
      this.prisma.tankSolutionRecord.findMany({
        where: { nextDueDate: { lte: cutoff, gte: new Date() } },
        select: { recordNo: true, tankId: true, nextDueDate: true, result: true },
      }),
      this.prisma.ndtPersonnelRecord.findMany({
        where: { expiryDate: { lte: cutoff, gte: new Date() }, result: 'ACTIVE' },
        select: { recordNo: true, personName: true, method: true, expiryDate: true },
      }),
    ]);

    return { tus, tanks, ndt, daysAhead };
  }
}
