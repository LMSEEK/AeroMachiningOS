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

// ── 批量覆盖所有 count-based 单号生成方法 ──
describe('NumberingService 批量单号生成', () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');

  // [方法名, prisma模型, 期望格式函数]
  const cases: [string, string, (count: number) => string][] = [
    ['generateRfqNo', 'rfq', (c) => `RFQ-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generateQuoteNo', 'quote', (c) => `QUO-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generatePoNo', 'purchaseOrder', (c) => `PO-${y}${m}-${String(c + 1).padStart(4, '0')}`],
    ['generateSprNo', 'suspiciousPartReport', (c) => `SPR-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generateShipmentNo', 'shipment', (c) => `SHP-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generateShipmentCocNo', 'shipmentDocument', (c) => `COC-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generateInvoiceNo', 'invoice', (c) => `INV-${y}${m}-${String(c + 1).padStart(4, '0')}`],
    ['generatePayableNo', 'payable', (c) => `AP-${y}${m}-${String(c + 1).padStart(4, '0')}`],
    ['generatePaymentNo', 'payment', (c) => `PAY-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generateStocktakeNo', 'stocktake', (c) => `ST-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generateMaintenancePlanNo', 'maintenancePlan', (c) => `MP-${y}${m}-${String(c + 1).padStart(4, '0')}`],
    ['generateMaintenanceRecordNo', 'maintenanceRecord', (c) => `MNT-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generateCalibrationRecordNo', 'calibrationRecord', (c) => `CAL-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generateOutsourcingNo', 'outsourcingOrder', (c) => `OUT-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generateFaiNo', 'faiReport', (c) => `FAI-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generateEcnNo', 'engineeringChange', (c) => `ECN-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generateRequalificationNo', 'processRequalification', (c) => `RQ-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generateScarNo', 'scar', (c) => `SCAR-${y}${m}${d}-${String(c + 1).padStart(3, '0')}`],
    ['generateRoutingNo', 'routing', (c) => `RT-${y}${m}-${String(c + 1).padStart(4, '0')}`],
  ];

  it.each(cases)('%s 生成正确格式（count=0）', async (method, model, expected) => {
    const prisma: any = { [model]: { count: jest.fn().mockResolvedValue(0) } };
    const service = new NumberingService(prisma);
    await expect((service as any)[method]()).resolves.toBe(expected(0));
  });

  it.each(cases)('%s 生成正确格式（count=5）', async (method, model, expected) => {
    const prisma: any = { [model]: { count: jest.fn().mockResolvedValue(5) } };
    const service = new NumberingService(prisma);
    await expect((service as any)[method]()).resolves.toBe(expected(5));
  });

  it('generateProductionNo 按销售订单计数', async () => {
    const prisma: any = {
      productionOrder: { count: jest.fn().mockResolvedValue(2) },
    };
    const service = new NumberingService(prisma);
    await expect(service.generateProductionNo('SO-001')).resolves.toBe('SO-001-PR-03');
  });

  it('generateInspectionNo 10次重试全被占用时抛异常', async () => {
    const prisma: any = {
      sequenceCounter: { upsert: jest.fn().mockResolvedValue({ value: 1 }) },
      inspectionRecord: { findUnique: jest.fn().mockResolvedValue({ inspectionNo: 'taken' }) },
    };
    const service = new NumberingService(prisma);
    await expect(service.generateInspectionNo()).rejects.toThrow('无法生成唯一的检验单号');
  });
});
