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

  it('工单不存在时 getMissingKeyCharacteristics 返回空', async () => {
    const prismaMock: any = {
      workOrder: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const service = new QualityGateService(prismaMock);
    await expect(service.getMissingKeyCharacteristics('wo1')).resolves.toEqual([]);
  });

  it('getReleaseBlockers 工单不存在时返回零值', async () => {
    const prismaMock: any = {
      workOrder: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const service = new QualityGateService(prismaMock);
    const r = await service.getReleaseBlockers('wo1');
    expect(r).toEqual({ reportedQty: 0, plannedQty: 0, quantityMet: true, missingKeyCharacteristics: [] });
  });

  it('工单没有 productionOrderId 时关键特性检查直接返回空', async () => {
    const prismaMock: any = {
      workOrder: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'wo1', keyCharacteristicCount: 3, productionOrderId: null, operationNo: 'OP10',
        }),
      },
    };
    const service = new QualityGateService(prismaMock);
    await expect(service.getMissingKeyCharacteristics('wo1')).resolves.toEqual([]);
  });

  it('productionOrder 没有 productRevisionId 时返回空', async () => {
    const prismaMock: any = {
      workOrder: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'wo1', keyCharacteristicCount: 3, productionOrderId: 'po1', operationNo: 'OP10',
        }),
      },
      productionOrder: {
        findUnique: jest.fn().mockResolvedValue({ id: 'po1', productRevisionId: null }),
      },
    };
    const service = new QualityGateService(prismaMock);
    await expect(service.getMissingKeyCharacteristics('wo1')).resolves.toEqual([]);
  });

  it('查到的关键特性列表为空时返回空', async () => {
    const prismaMock: any = {
      workOrder: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'wo1', keyCharacteristicCount: 3, productionOrderId: 'po1', operationNo: 'OP10',
        }),
      },
      productionOrder: {
        findUnique: jest.fn().mockResolvedValue({ id: 'po1', productRevisionId: 'rev1' }),
      },
      productCharacteristic: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new QualityGateService(prismaMock);
    await expect(service.getMissingKeyCharacteristics('wo1')).resolves.toEqual([]);
  });

  it('发货放行：无工单时返回空阻断列表', async () => {
    const prismaMock: any = {
      workOrder: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new QualityGateService(prismaMock);
    await expect(service.getShipmentBlockers('so1')).resolves.toEqual([]);
  });

  it('发货放行：SCRAPPED 工单同样被跳过', async () => {
    const prismaMock: any = {
      workOrder: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'wo1', workOrderNo: 'W001', salesOrderId: 'so1',
            status: 'SCRAPPED', sequenceNo: 1,
            inspectionRequired: false, product: null, productionOrder: null,
          },
        ]),
      },
      nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
      workOrderLotConsumption: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new QualityGateService(prismaMock);
    await expect(service.getShipmentBlockers('so1')).resolves.toEqual([]);
  });

  it('发货放行：需检验但无合格记录时产生阻断', async () => {
    const gmk = jest.fn().mockResolvedValue([]);
    const prismaMock: any = {
      workOrder: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'wo1', workOrderNo: 'W001', salesOrderId: 'so1',
            status: 'COMPLETED', sequenceNo: 1,
            inspectionRequired: true, product: null, productionOrder: null,
          },
        ]),
      },
      inspectionRecord: { findFirst: jest.fn().mockResolvedValue(null) },
      nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
      workOrderLotConsumption: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new QualityGateService(prismaMock);
    service.getMissingKeyCharacteristics = gmk;
    const blockers = await service.getShipmentBlockers('so1');
    expect(blockers.some((b) => b.includes('缺少合格或让步放行的检验记录'))).toBe(true);
  });

  it('发货放行：已完工但有关键特性缺失时产生阻断', async () => {
    const gmk = jest.fn().mockResolvedValue(['C1']);
    const prismaMock: any = {
      workOrder: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'wo1', workOrderNo: 'W001', salesOrderId: 'so1',
            status: 'COMPLETED', sequenceNo: 1,
            inspectionRequired: false, product: null, productionOrder: null,
          },
        ]),
      },
      nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
      workOrderLotConsumption: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new QualityGateService(prismaMock);
    service.getMissingKeyCharacteristics = gmk;
    const blockers = await service.getShipmentBlockers('so1');
    expect(blockers.some((b) => b.includes('关键特性 C1 未检验合格'))).toBe(true);
  });

  it('发货放行：需 FAI 但未批准时阻断', async () => {
    const gmk = jest.fn().mockResolvedValue([]);
    const prismaMock: any = {
      workOrder: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'wo1', workOrderNo: 'W001', salesOrderId: 'so1',
            status: 'COMPLETED', sequenceNo: 1,
            inspectionRequired: false,
            product: { faiRequired: true, code: 'P001' },
            productionOrder: { productRevisionId: 'rev1' },
          },
        ]),
      },
      faiReport: { findFirst: jest.fn().mockResolvedValue(null) },
      nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
      workOrderLotConsumption: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new QualityGateService(prismaMock);
    service.getMissingKeyCharacteristics = gmk;
    const blockers = await service.getShipmentBlockers('so1');
    expect(blockers.some((b) => b.includes('未完成 AS9102 首件检验'))).toBe(true);
  });

  it('发货放行：存在未关闭 NCR 时阻断', async () => {
    const gmk = jest.fn().mockResolvedValue([]);
    const prismaMock: any = {
      workOrder: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'wo1', workOrderNo: 'W001', salesOrderId: 'so1',
            status: 'COMPLETED', sequenceNo: 1,
            inspectionRequired: false, product: null, productionOrder: null,
          },
        ]),
      },
      nonconformance: {
        findMany: jest.fn().mockResolvedValue([{ ncrNo: 'NCR-001', status: 'OPEN' }]),
      },
      workOrderLotConsumption: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new QualityGateService(prismaMock);
    service.getMissingKeyCharacteristics = gmk;
    const blockers = await service.getShipmentBlockers('so1');
    expect(blockers.some((b) => b.includes('不合格单 NCR-001'))).toBe(true);
  });

  it('发货放行：假冒件嫌疑批次阻断', async () => {
    const gmk = jest.fn().mockResolvedValue([]);
    const prismaMock: any = {
      workOrder: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'wo1', workOrderNo: 'W001', salesOrderId: 'so1',
            status: 'COMPLETED', sequenceNo: 1,
            inspectionRequired: false, product: null, productionOrder: null,
          },
        ]),
      },
      nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
      workOrderLotConsumption: {
        findMany: jest.fn().mockResolvedValue([
          {
            materialLot: {
              id: 'lot1', lotNo: 'LOT-001', suspicious: true, status: 'ACTIVE',
              material: { code: 'MAT-A' },
            },
          },
        ]),
      },
    };
    const service = new QualityGateService(prismaMock);
    service.getMissingKeyCharacteristics = gmk;
    const blockers = await service.getShipmentBlockers('so1');
    expect(blockers.some((b) => b.includes('假冒件嫌疑'))).toBe(true);
  });

  it('发货放行：隔离状态批次阻断', async () => {
    const gmk = jest.fn().mockResolvedValue([]);
    const prismaMock: any = {
      workOrder: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'wo1', workOrderNo: 'W001', salesOrderId: 'so1',
            status: 'COMPLETED', sequenceNo: 1,
            inspectionRequired: false, product: null, productionOrder: null,
          },
        ]),
      },
      nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
      workOrderLotConsumption: {
        findMany: jest.fn().mockResolvedValue([
          {
            materialLot: {
              id: 'lot1', lotNo: 'LOT-002', suspicious: false, status: 'QUARANTINE',
              material: null,
            },
          },
        ]),
      },
    };
    const service = new QualityGateService(prismaMock);
    service.getMissingKeyCharacteristics = gmk;
    const blockers = await service.getShipmentBlockers('so1');
    expect(blockers.some((b) => b.includes('处于隔离状态'))).toBe(true);
  });
});
