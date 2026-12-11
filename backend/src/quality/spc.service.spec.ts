import { NotFoundException } from '@nestjs/common';
import { SpcService } from './spc.service';

/** 构造一条 InspectionCharacteristicResult 模拟行 */
function makeRow(
  values: number[],
  opts: { upperLimit?: number | null; lowerLimit?: number | null } = {},
) {
  return {
    characteristicId: 'c1',
    measuredValues: JSON.stringify(values),
    meanValue: null,
    measuredValue: null,
    upperLimit: opts.upperLimit ?? null,
    lowerLimit: opts.lowerLimit ?? null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    inspectionRecord: {
      inspectionNo: 'INS-0001',
      inspectedAt: new Date('2026-01-01T00:00:00.000Z'),
    },
    characteristic: {
      id: 'c1',
      characteristicNo: 'KC-01',
      name: '孔径',
      category: 'CRITICAL',
      dataType: 'VARIABLE',
      operationNo: 'OP20',
      productRevisionId: 'rev1',
      nominalValue: 10,
      upperLimit: opts.upperLimit ?? null,
      lowerLimit: opts.lowerLimit ?? null,
      unit: 'mm',
      sampleSize: 5,
      productRevision: { revisionNo: 'A', product: { code: 'P1', name: '零件' } },
    },
  };
}

describe('SpcService', () => {
  const subgroup = [9.9, 10.0, 10.0, 10.0, 10.1];

  it('过程数据集中且规格较宽时判定为 EXCELLENT', async () => {
    const rows = Array.from({ length: 30 }, () =>
      makeRow(subgroup, { upperLimit: 12, lowerLimit: 8 }),
    );
    const prisma: any = {
      inspectionCharacteristicResult: { findMany: jest.fn().mockResolvedValue(rows) },
    };
    const svc = new SpcService(prisma);

    const result = await svc.getCapability({});
    expect(result.summary.characteristicCount).toBe(1);
    expect(result.items[0].judgement).toBe('EXCELLENT');
    expect(result.items[0].stats.cpk).toBeGreaterThan(1.67);
  });

  it('规格过窄时判定为 INCAPABLE 并产生能力不足告警', async () => {
    const rows = Array.from({ length: 30 }, () =>
      makeRow(subgroup, { upperLimit: 10.1, lowerLimit: 9.9 }),
    );
    const prisma: any = {
      inspectionCharacteristicResult: { findMany: jest.fn().mockResolvedValue(rows) },
    };
    const svc = new SpcService(prisma);

    const result = await svc.getCapability({});
    expect(result.items[0].judgement).toBe('INCAPABLE');
    expect(result.items[0].alerts.map((a: any) => a.code)).toContain('CAPABILITY_LOW');
  });

  it('读数超出规格上限时产生 OUT_OF_SPEC 告警', async () => {
    const rows = Array.from({ length: 30 }, () =>
      makeRow(subgroup, { upperLimit: 12, lowerLimit: 8 }),
    );
    rows[0] = makeRow([12.5, 12.5, 12.5, 12.5, 12.5], { upperLimit: 12, lowerLimit: 8 });
    const prisma: any = {
      inspectionCharacteristicResult: { findMany: jest.fn().mockResolvedValue(rows) },
    };
    const svc = new SpcService(prisma);

    const result = await svc.getCapability({});
    expect(result.items[0].stats.outOfSpecCount).toBe(1);
    expect(result.items[0].alerts.map((a: any) => a.code)).toContain('OUT_OF_SPEC');
  });

  it('未配置公差时判定为 NO_LIMIT', async () => {
    const rows = [makeRow([10.0, 10.0, 10.0, 10.0, 10.0], { upperLimit: null, lowerLimit: null })];
    const prisma: any = {
      inspectionCharacteristicResult: { findMany: jest.fn().mockResolvedValue(rows) },
    };
    const svc = new SpcService(prisma);

    const result = await svc.getCapability({});
    expect(result.items[0].judgement).toBe('NO_LIMIT');
  });

  it('样本不足两个读数时判定为 INSUFFICIENT', async () => {
    const rows = [makeRow([10.0], { upperLimit: 12, lowerLimit: 8 })];
    const prisma: any = {
      inspectionCharacteristicResult: { findMany: jest.fn().mockResolvedValue(rows) },
    };
    const svc = new SpcService(prisma);

    const result = await svc.getCapability({});
    expect(result.items[0].judgement).toBe('INSUFFICIENT');
    expect(result.items[0].alerts.map((a: any) => a.code)).toContain('SAMPLE_SMALL');
  });

  it('趋势查询时特性不存在则抛 NotFoundException', async () => {
    const prisma: any = {
      inspectionCharacteristicResult: { findMany: jest.fn().mockResolvedValue([]) },
      productCharacteristic: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const svc = new SpcService(prisma);

    await expect(svc.getTrend('missing', {})).rejects.toThrow(NotFoundException);
  });

  it('getCapability 带 from/to/operationNo/productRevisionId 查询参数', async () => {
    const rows = Array.from({ length: 10 }, () =>
      makeRow(subgroup, { upperLimit: 12, lowerLimit: 8 }),
    );
    const findMany = jest.fn().mockResolvedValue(rows);
    const prisma: any = {
      inspectionCharacteristicResult: { findMany },
    };
    const svc = new SpcService(prisma);
    await svc.getCapability({
      from: '2026-01-01',
      to: '2026-12-31',
      operationNo: 'OP20',
      productRevisionId: 'rev1',
    });
    const where = findMany.mock.calls[0][0].where;
    expect(where.inspectionRecord.inspectedAt.gte).toBeInstanceOf(Date);
    expect(where.inspectionRecord.inspectedAt.lte).toBeInstanceOf(Date);
    expect(where.characteristic.operationNo).toBe('OP20');
    expect(where.characteristic.productRevisionId).toBe('rev1');
  });

  it('parseReadings 回退到 meanValue 再到 measuredValue', async () => {
    const svc = new SpcService({} as any);
    // meanValue fallback
    const rows = [makeRow(subgroup, { upperLimit: 12, lowerLimit: 8 })];
    rows[0].measuredValues = null;
    rows[0].meanValue = 10.0;
    const prisma: any = {
      inspectionCharacteristicResult: { findMany: jest.fn().mockResolvedValue(rows) },
    };
    const svc2 = new SpcService(prisma);
    const result = await svc2.getCapability({});
    expect(result.items[0].sampleSize).toBe(1);
  });

  it('parseReadings JSON 解析失败时回退到 meanValue', async () => {
    const rows = [makeRow(subgroup, { upperLimit: 12, lowerLimit: 8 })];
    rows[0].measuredValues = 'NOT-JSON';
    rows[0].meanValue = 10.0;
    const prisma: any = {
      inspectionCharacteristicResult: { findMany: jest.fn().mockResolvedValue(rows) },
    };
    const svc = new SpcService(prisma);
    const result = await svc.getCapability({});
    expect(result.items[0].sampleSize).toBe(1);
  });

  it('所有读数来源都不可用时样本数为 0', async () => {
    const rows = [makeRow(subgroup, { upperLimit: 12, lowerLimit: 8 })];
    rows[0].measuredValues = null;
    rows[0].meanValue = null;
    rows[0].measuredValue = null;
    const prisma: any = {
      inspectionCharacteristicResult: { findMany: jest.fn().mockResolvedValue(rows) },
    };
    const svc = new SpcService(prisma);
    const result = await svc.getCapability({});
    expect(result.items[0].sampleSize).toBe(0);
  });
});
