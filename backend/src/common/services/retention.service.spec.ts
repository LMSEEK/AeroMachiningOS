import { RetentionService } from './retention.service';

const daysAgo = (n: number) => new Date(Date.now() - n * 86400000);

function buildPrisma(overrides: Record<string, any> = {}) {
  return {
    inspectionRecord: { findMany: jest.fn().mockResolvedValue([]) },
    faiReport: { findMany: jest.fn().mockResolvedValue([]) },
    nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
    materialCertificate: { findMany: jest.fn().mockResolvedValue([]) },
    calibrationRecord: { findMany: jest.fn().mockResolvedValue([]) },
    maintenanceRecord: { findMany: jest.fn().mockResolvedValue([]) },
    processRequalification: { findMany: jest.fn().mockResolvedValue([]) },
    ...overrides,
  };
}

describe('RetentionService', () => {
  it('返回 7 类质量记录的保留配置', () => {
    const svc = new RetentionService(buildPrisma() as any);
    const config = svc.getConfig();
    expect(config.types).toHaveLength(7);
    expect(config.types.find((t) => t.type === 'INSPECTION')?.retentionYears).toBe(10);
    expect(config.types.find((t) => t.type === 'CALIBRATION')?.retentionYears).toBe(5);
  });

  it('按基准日与保留年限计算到期状态', async () => {
    const prisma = buildPrisma({
      calibrationRecord: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'c1', recordNo: 'CAL-1', calibratedAt: daysAgo(5 * 365 + 10) },
        ]),
      },
      inspectionRecord: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'i1', inspectionNo: 'INS-1', inspectedAt: daysAgo(30), createdAt: daysAgo(30) },
        ]),
      },
    });
    const svc = new RetentionService(prisma as any);

    const result = await svc.getRecords({});
    const cal = result.items.find((i) => i.no === 'CAL-1');
    const ins = result.items.find((i) => i.no === 'INS-1');
    expect(cal?.status).toBe('EXPIRED');
    expect(ins?.status).toBe('SAFE');
  });

  it('临近到期（90 天内）标记为 EXPIRING', async () => {
    const prisma = buildPrisma({
      maintenanceRecord: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'm1', recordNo: 'MNT-1', performedAt: daysAgo(5 * 365 - 60) },
        ]),
      },
    });
    const svc = new RetentionService(prisma as any);

    const result = await svc.getRecords({});
    expect(result.items[0].status).toBe('EXPIRING');
  });

  it('按类型过滤只查询对应模型', async () => {
    const inspectionFindMany = jest.fn().mockResolvedValue([
      { id: 'i1', inspectionNo: 'INS-1', inspectedAt: daysAgo(10), createdAt: daysAgo(10) },
    ]);
    const prisma = buildPrisma({ inspectionRecord: { findMany: inspectionFindMany } });
    const svc = new RetentionService(prisma as any);

    const result = await svc.getRecords({ type: 'INSPECTION' });
    expect(result.total).toBe(1);
    expect(result.items[0].type).toBe('INSPECTION');
  });

  it('统计 summary 各状态数量', async () => {
    const prisma = buildPrisma({
      calibrationRecord: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'c1', recordNo: 'CAL-1', calibratedAt: daysAgo(5 * 365 + 1) },
          { id: 'c2', recordNo: 'CAL-2', calibratedAt: daysAgo(10) },
        ]),
      },
    });
    const svc = new RetentionService(prisma as any);

    const result = await svc.getRecords({});
    expect(result.summary.expired).toBe(1);
    expect(result.summary.safe).toBe(1);
  });
});
