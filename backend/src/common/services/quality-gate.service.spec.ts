import { QualityGateService } from './quality-gate.service';

const decimal = (value: number) => ({ toNumber: () => value });

describe('QualityGateService', () => {
  it('工单无关键特性时不阻断', async () => {
    const prismaMock: any = {
      workOrder: {
        findUnique: jest.fn().mockResolvedValue({ id: 'wo1', keyCharacteristicCount: 0 }),
      },
    };
    const service = new QualityGateService(prismaMock);

    await expect(service.getMissingKeyCharacteristics('wo1')).resolves.toEqual([]);
  });

  it('报工数量达到计划数量时判定为满足', async () => {
    const prismaMock: any = {
      workOrder: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'wo1',
          keyCharacteristicCount: 0,
          goodQty: decimal(8),
          defectQty: decimal(2),
          plannedQty: decimal(10),
        }),
      },
    };
    const service = new QualityGateService(prismaMock);

    const blockers = await service.getReleaseBlockers('wo1');
    expect(blockers.reportedQty).toBe(10);
    expect(blockers.quantityMet).toBe(true);
    expect(blockers.missingKeyCharacteristics).toEqual([]);
  });

  it('报工数量不足时判定为未满足', async () => {
    const prismaMock: any = {
      workOrder: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'wo1',
          keyCharacteristicCount: 0,
          goodQty: decimal(3),
          defectQty: decimal(1),
          plannedQty: decimal(10),
        }),
      },
    };
    const service = new QualityGateService(prismaMock);

    const blockers = await service.getReleaseBlockers('wo1');
    expect(blockers.quantityMet).toBe(false);
  });

  it('存在关键特性但无检验通过记录时返回缺失项', async () => {
    const prismaMock: any = {
      workOrder: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'wo1',
          keyCharacteristicCount: 2,
          productionOrderId: 'po1',
          operationNo: 'OP20',
        }),
      },
      productionOrder: {
        findUnique: jest.fn().mockResolvedValue({ id: 'po1', productRevisionId: 'rev1' }),
      },
      productCharacteristic: {
        findMany: jest.fn().mockResolvedValue([
          { characteristicNo: 'C1', category: 'CRITICAL' },
          { characteristicNo: 'C2', category: 'KEY' },
        ]),
      },
      inspectionRecord: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      inspectionCharacteristicResult: {
        findMany: jest.fn().mockResolvedValue([{ characteristicNo: 'C1' }]),
      },
    };
    const service = new QualityGateService(prismaMock);

    await expect(service.getMissingKeyCharacteristics('wo1')).resolves.toEqual(['C2']);
  });

  it('计划数量为 0 时视为数量满足', async () => {
    const prismaMock: any = {
      workOrder: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'wo1',
          keyCharacteristicCount: 0,
          goodQty: decimal(0),
          defectQty: decimal(0),
          plannedQty: decimal(0),
        }),
      },
    };
    const service = new QualityGateService(prismaMock);

    const blockers = await service.getReleaseBlockers('wo1');
    expect(blockers.quantityMet).toBe(true);
  });

  it('存在 WAIVED 检验记录时不再阻断关键特性', async () => {
    const prismaMock: any = {
      workOrder: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'wo1',
          keyCharacteristicCount: 2,
          productionOrderId: 'po1',
          operationNo: 'OP20',
        }),
      },
      productionOrder: {
        findUnique: jest.fn().mockResolvedValue({ id: 'po1', productRevisionId: 'rev1' }),
      },
      productCharacteristic: {
        findMany: jest.fn().mockResolvedValue([{ characteristicNo: 'C1', category: 'CRITICAL' }]),
      },
      inspectionRecord: {
        findFirst: jest.fn().mockResolvedValue({ id: 'ins1', result: 'WAIVED' }),
      },
      inspectionCharacteristicResult: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new QualityGateService(prismaMock);

    await expect(service.getMissingKeyCharacteristics('wo1')).resolves.toEqual([]);
  });

  it('发货放行：未完工工单产生阻断', async () => {
    const prismaMock: any = {
      workOrder: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'wo1',
            workOrderNo: 'W001',
            salesOrderId: 'so1',
            status: 'RUNNING',
            sequenceNo: 1,
            inspectionRequired: false,
            product: null,
            productionOrder: null,
          },
        ]),
      },
      nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
      workOrderLotConsumption: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new QualityGateService(prismaMock);

    const blockers = await service.getShipmentBlockers('so1');
    expect(blockers.some((item) => item.includes('尚未完工'))).toBe(true);
  });

  it('发货放行：已取消/报废工单被跳过', async () => {
    const prismaMock: any = {
      workOrder: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'wo1',
            workOrderNo: 'W001',
            salesOrderId: 'so1',
            status: 'CANCELLED',
            sequenceNo: 1,
            inspectionRequired: false,
            product: null,
            productionOrder: null,
          },
        ]),
      },
      nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
      workOrderLotConsumption: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new QualityGateService(prismaMock);

    await expect(service.getShipmentBlockers('so1')).resolves.toEqual([]);
  });
});
