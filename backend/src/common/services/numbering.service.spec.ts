import { NumberingService } from './numbering.service';

describe('NumberingService.generateInspectionNo', () => {
  const buildService = (counterValues: number[], existingSet: Set<string> = new Set()) => {
    let index = 0;
    const prismaMock: any = {
      sequenceCounter: {
        upsert: jest.fn().mockImplementation(async () => ({
          value: counterValues[Math.min(index++, counterValues.length - 1)],
        })),
      },
      inspectionRecord: {
        findUnique: jest.fn().mockImplementation(async ({ where }: any) => {
          return existingSet.has(where.inspectionNo) ? { inspectionNo: where.inspectionNo } : null;
        }),
      },
    };
    return { service: new NumberingService(prismaMock), prismaMock };
  };

  it('按原子计数器生成检验单号', async () => {
    const { service, prismaMock } = buildService([1]);
    const result = await service.generateInspectionNo();

    expect(result).toMatch(/^INS-\d{8}-0001$/);
    expect(prismaMock.sequenceCounter.upsert).toHaveBeenCalledTimes(1);
  });

  it('历史单号已被占用时自动顺延到下一个序号', async () => {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const taken = `INS-${y}${m}${d}-0001`;

    const { service } = buildService([1, 2], new Set([taken]));
    const result = await service.generateInspectionNo();

    expect(result).toBe(`INS-${y}${m}${d}-0002`);
  });
});

describe('NumberingService 其他单号', () => {
  it('生成工单号格式', async () => {
    const service = new NumberingService({} as any);
    await expect(service.generateWorkOrderNo('SO-PR-01', 3)).resolves.toBe('SO-PR-01-OP03');
  });

  it('生成不合格单号', async () => {
    const prisma: any = { nonconformance: { count: jest.fn().mockResolvedValue(0) } };
    const service = new NumberingService(prisma);
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    await expect(service.generateNcrNo()).resolves.toBe(`NCR-${y}${m}${d}-001`);
  });

  it('批量生成序列号并跳过已占用', async () => {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const prefix = `SN-P1-${y}${m}${d}-`;

    const prisma: any = {
      productUnit: { findMany: jest.fn().mockResolvedValue([{ serialNo: `${prefix}0001` }]) },
    };
    const service = new NumberingService(prisma);

    await expect(service.generateSerialNos('P1', 2)).resolves.toEqual([
      `${prefix}0002`,
      `${prefix}0003`,
    ]);
  });

  it('生成序列号时遇到中间已占用的也自动跳过', async () => {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const prefix = `SN-P2-${y}${m}${d}-`;

    const prisma: any = {
      productUnit: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { serialNo: `${prefix}0001` },
            { serialNo: `${prefix}0002` },
          ]),
      },
    };
    const service = new NumberingService(prisma);

    await expect(service.generateSerialNos('P2', 3)).resolves.toEqual([
      `${prefix}0003`,
      `${prefix}0004`,
      `${prefix}0005`,
    ]);
  });

  it('生成批次号 LotNo', async () => {
    const prisma: any = { materialLot: { count: jest.fn().mockResolvedValue(5) } };
    const service = new NumberingService(prisma);
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    await expect(service.generateLotNo('MAT-A', 'SUP001')).resolves.toBe(
      `MAT-A-SUP001-${y}${m}${d}-006`,
    );
    await expect(service.generateLotNo('MAT-A', 'SUP001', 10)).resolves.toBe(
      `MAT-A-SUP001-${y}${m}${d}-016`,
    );
  });

  it('生成库存流水号 TransactionNo', async () => {
    const prisma: any = { inventoryTransaction: { count: jest.fn().mockResolvedValue(3) } };
    const service = new NumberingService(prisma);
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    await expect(service.generateTransactionNo('IN')).resolves.toBe(
      `TXN-IN-${y}${m}${d}-004`,
    );
  });

  it('生成销售订单号格式', async () => {
    const prisma: any = { salesOrder: { count: jest.fn().mockResolvedValue(0) } };
    const service = new NumberingService(prisma);
    const y = String(new Date().getFullYear()).slice(-2);

    await expect(service.generateOrderNo('CUST')).resolves.toBe(`CUST-${y}-0001`);
  });
});
