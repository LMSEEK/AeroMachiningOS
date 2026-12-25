import { BadRequestException, NotFoundException } from '@nestjs/common';
import { TraceabilityService } from './traceability.service';

/** compose 所需的全部 findMany 空 mock */
function composeMocks() {
  return {
    salesOrder: { findMany: jest.fn().mockResolvedValue([]) },
    productionOrder: { findMany: jest.fn().mockResolvedValue([]) },
    inspectionRecord: { findMany: jest.fn().mockResolvedValue([]) },
    shipment: { findMany: jest.fn().mockResolvedValue([]) },
    invoice: { findMany: jest.fn().mockResolvedValue([]) },
    outsourcingOrder: { findMany: jest.fn().mockResolvedValue([]) },
    workOrderLotConsumption: { findMany: jest.fn().mockResolvedValue([]) },
    shipmentItem: { findMany: jest.fn().mockResolvedValue([]) },
    nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
  };
}

describe('TraceabilityService', () => {
  describe('search', () => {
    it('空关键字抛 BadRequestException', async () => {
      const svc = new TraceabilityService({} as any);
      await expect(svc.search('  ')).rejects.toThrow(BadRequestException);
      await expect(svc.search(null as any)).rejects.toThrow(BadRequestException);
    });

    it('未匹配到任何实体抛 NotFoundException', async () => {
      const prisma: any = {
        productUnit: { findUnique: jest.fn().mockResolvedValue(null) },
        materialLot: {
          findUnique: jest.fn().mockResolvedValue(null),
          findMany: jest.fn().mockResolvedValue([]),
        },
        workOrder: { findUnique: jest.fn().mockResolvedValue(null) },
        salesOrder: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const svc = new TraceabilityService(prisma);
      await expect(svc.search('NOPE')).rejects.toThrow(NotFoundException);
    });

    it('按炉批号检索成功', async () => {
      const prisma: any = {
        productUnit: { findUnique: jest.fn().mockResolvedValue(null) },
        materialLot: {
          findUnique: jest.fn().mockResolvedValue(null),
          findMany: jest.fn().mockResolvedValue([{ id: 'lot1' }]),
        },
        workOrder: { findMany: jest.fn().mockResolvedValue([]) },
        ...composeMocks(),
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.search('HEAT-1');
      expect(result.query.matchedBy).toBe('HEAT_NO');
    });

    it('按销售订单号检索成功', async () => {
      const prisma: any = {
        ...composeMocks(),
        productUnit: { findUnique: jest.fn().mockResolvedValue(null) },
        materialLot: {
          findUnique: jest.fn().mockResolvedValue(null),
          findMany: jest.fn().mockResolvedValue([]),
        },
        workOrder: {
          findUnique: jest.fn().mockResolvedValue(null),
          findMany: jest.fn().mockResolvedValue([]),
        },
        salesOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'so1' }),
          findMany: jest.fn().mockResolvedValue([]),
        },
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.search('SO-1');
      expect(result.query.matchedBy).toBe('SALES_ORDER');
    });

    it('按产品序列号检索成功', async () => {
      const productUnit = {
        id: 'u1', serialNo: 'SN-1', workOrderId: 'wo1', productId: 'p1', shipmentItemId: null,
      };
      const prisma: any = {
        ...composeMocks(),
        productUnit: { findUnique: jest.fn().mockResolvedValue(productUnit) },
        materialLot: {
          findUnique: jest.fn().mockResolvedValue(null),
          findMany: jest.fn().mockResolvedValue([]),
        },
        workOrder: {
          findMany: jest.fn().mockResolvedValue([]),
        },
        product: { findUnique: jest.fn().mockResolvedValue({ id: 'p1', code: 'P1' }) },
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.search('SN-1');
      expect(result.query.matchedBy).toBe('SERIAL_NO');
    });

    it('按批次号检索成功', async () => {
      const prisma: any = {
        ...composeMocks(),
        productUnit: { findUnique: jest.fn().mockResolvedValue(null) },
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({ id: 'lot1' }),
          findMany: jest.fn().mockResolvedValue([]),
        },
        workOrder: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.search('LOT-001');
      expect(result.query.matchedBy).toBe('LOT_NO');
    });

    it('按工单号检索成功', async () => {
      const prisma: any = {
        ...composeMocks(),
        productUnit: { findUnique: jest.fn().mockResolvedValue(null) },
        materialLot: {
          findUnique: jest.fn().mockResolvedValue(null),
          findMany: jest.fn().mockResolvedValue([]),
        },
        workOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'wo1' }),
          findMany: jest.fn().mockResolvedValue([]),
        },
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.search('WO-1');
      expect(result.query.matchedBy).toBe('WORK_ORDER');
    });
  });

  describe('traceByLot', () => {
    it('批次不存在抛 NotFoundException', async () => {
      const prisma: any = { materialLot: { findUnique: jest.fn().mockResolvedValue(null) } };
      const svc = new TraceabilityService(prisma);
      await expect(svc.traceByLot('L1')).rejects.toThrow(NotFoundException);
    });

    it('按批次追溯成功', async () => {
      const prisma: any = {
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({ id: 'lot1' }),
          findMany: jest.fn().mockResolvedValue([{ id: 'lot1' }]),
        },
        workOrder: { findMany: jest.fn().mockResolvedValue([]) },
        ...composeMocks(),
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.traceByLot('L1');
      expect(result.query.matchedBy).toBe('LOT_NO');
    });
  });

  describe('traceByHeat', () => {
    it('空炉批号抛 BadRequestException', async () => {
      const svc = new TraceabilityService({} as any);
      await expect(svc.traceByHeat(' ')).rejects.toThrow(BadRequestException);
      await expect(svc.traceByHeat(null as any)).rejects.toThrow(BadRequestException);
    });

    it('未找到批次抛 NotFoundException', async () => {
      const prisma: any = { materialLot: { findMany: jest.fn().mockResolvedValue([]) } };
      const svc = new TraceabilityService(prisma);
      await expect(svc.traceByHeat('H1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('traceByWorkOrder', () => {
    it('工单不存在抛 NotFoundException', async () => {
      const prisma: any = { workOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const svc = new TraceabilityService(prisma);
      await expect(svc.traceByWorkOrder('WO-1')).rejects.toThrow(NotFoundException);
    });

    it('按工单追溯成功并汇总关联实体', async () => {
      const workOrder = {
        id: 'wo1', materialLotId: 'lot1', lotConsumptions: [],
        salesOrderId: 'so1', productionOrderId: 'po1',
      };
      const prisma: any = {
        workOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'wo1' }),
          findMany: jest.fn().mockResolvedValue([workOrder]),
        },
        materialLot: { findMany: jest.fn().mockResolvedValue([{ id: 'lot1' }]) },
        ...composeMocks(),
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.traceByWorkOrder('WO-1');
      expect(result.query.matchedBy).toBe('WORK_ORDER');
      expect(result.summary.workOrderCount).toBe(1);
    });
  });

  describe('traceBySalesOrder', () => {
    it('销售订单不存在抛 NotFoundException', async () => {
      const prisma: any = { salesOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const svc = new TraceabilityService(prisma);
      await expect(svc.traceBySalesOrder('SO-1')).rejects.toThrow(NotFoundException);
    });

    it('按销售订单追溯成功 lotConsumptions 非空时展开批次', async () => {
      const workOrder = {
        id: 'wo1', materialLotId: 'lotA',
        lotConsumptions: [{ materialLotId: 'lotB' }],
        salesOrderId: 'so1', productionOrderId: null,
      };
      const prisma: any = {
        ...composeMocks(),
        salesOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'so1' }),
          findMany: jest.fn().mockResolvedValue([]),
        },
        workOrder: { findMany: jest.fn().mockResolvedValue([workOrder]) },
        materialLot: { findMany: jest.fn().mockResolvedValue([{ id: 'lotA' }, { id: 'lotB' }]) },
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.traceBySalesOrder('SO-1');
      expect(result.query.matchedBy).toBe('SALES_ORDER');
      expect(prisma.materialLot.findMany).toHaveBeenCalled();
    });

    it('按销售订单追溯 workOrder lotConsumptions=null 且 materialLotId=null 时 uniqueLotIds 为空', async () => {
      const workOrder = {
        id: 'wo1', materialLotId: null, lotConsumptions: null,
        salesOrderId: 'so1', productionOrderId: null,
      };
      const prisma: any = {
        ...composeMocks(),
        salesOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'so1' }),
          findMany: jest.fn().mockResolvedValue([]),
        },
        workOrder: { findMany: jest.fn().mockResolvedValue([workOrder]) },
        materialLot: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.traceBySalesOrder('SO-1');
      expect(result.lots).toEqual([]);
      // materialLot.findMany 不应被调用（因为 uniqueLotIds 为空）
      expect(prisma.materialLot.findMany).not.toHaveBeenCalled();
    });
  });

  describe('traceBySerial', () => {
    it('空序列号抛 BadRequestException', async () => {
      const svc = new TraceabilityService({} as any);
      await expect(svc.traceBySerial(' ')).rejects.toThrow(BadRequestException);
      await expect(svc.traceBySerial(null as any)).rejects.toThrow(BadRequestException);
    });

    it('未找到序列号抛 NotFoundException', async () => {
      const prisma: any = { productUnit: { findUnique: jest.fn().mockResolvedValue(null) } };
      const svc = new TraceabilityService(prisma);
      await expect(svc.traceBySerial('SN-1')).rejects.toThrow(NotFoundException);
    });

    it('无关联工单的序列号返回空追溯', async () => {
      const prisma: any = {
        productUnit: {
          findUnique: jest.fn().mockResolvedValue({ id: 'u1', serialNo: 'SN-1', workOrderId: null, productId: 'p1', shipmentItemId: null }),
        },
        product: { findUnique: jest.fn().mockResolvedValue({ id: 'p1', code: 'P1' }) },
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.traceBySerial('SN-1');
      expect(result.summary.workOrderCount).toBe(0);
    });

    it('有工单且有关联发货项的序列号返回完整追溯', async () => {
      const workOrder = { id: 'wo1', materialLotId: null, lotConsumptions: [], salesOrderId: null, productionOrderId: null };
      const shipmentItem = {
        id: 'si1', shipment: { cocNo: 'COC-1', documents: [{ id: 'd1' }], salesOrder: { customer: {} } },
      };
      const prisma: any = {
        ...composeMocks(),
        productUnit: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'u1', serialNo: 'SN-1', workOrderId: 'wo1', productId: 'p1', shipmentItemId: 'si1',
          }),
        },
        workOrder: { findMany: jest.fn().mockResolvedValue([workOrder]) },
        materialLot: { findMany: jest.fn().mockResolvedValue([]) },
        product: { findUnique: jest.fn().mockResolvedValue({ id: 'p1', code: 'P1' }) },
        shipmentItem: {
          findUnique: jest.fn().mockResolvedValue(shipmentItem),
          findMany: jest.fn().mockResolvedValue([]),
        },
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.traceBySerial('SN-1');
      expect(result.cocNo).toBe('COC-1');
      expect(result.unit.product.id).toBe('p1');
    });

    it('工单 lotConsumptions 为 null / 无批次时 lotIds 为空数组', async () => {
      const workOrder = {
        id: 'wo1', materialLotId: null, lotConsumptions: null,
        salesOrderId: null, productionOrderId: null,
      };
      const prisma: any = {
        ...composeMocks(),
        workOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'wo1' }),
          findMany: jest.fn().mockResolvedValue([workOrder]),
        },
        materialLot: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.traceByWorkOrder('WO-NOLOT');
      expect(result.lots).toEqual([]);
    });

    it('追溯结果中 inspection 有数据时触发 nonconformance 查询', async () => {
      const workOrder = { id: 'wo1', materialLotId: null, lotConsumptions: [], salesOrderId: null, productionOrderId: null };
      const prisma: any = {
        ...composeMocks(),
        workOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'wo1' }),
          findMany: jest.fn().mockResolvedValue([workOrder]),
        },
        materialLot: { findMany: jest.fn().mockResolvedValue([]) },
        inspectionRecord: { findMany: jest.fn().mockResolvedValue([{ id: 'ins1' }, { id: 'ins2' }]) },
        nonconformance: { findMany: jest.fn().mockResolvedValue([{ id: 'nc1' }]) },
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.traceByWorkOrder('WO-INS');
      expect(result.inspections.length).toBe(2);
      expect(result.nonconformances.length).toBe(1);
      expect(prisma.nonconformance.findMany).toHaveBeenCalled();
    });

    it('追溯结果中 inspection 为空时 nonconformance 查询跳过', async () => {
      const workOrder = { id: 'wo1', materialLotId: null, lotConsumptions: [], salesOrderId: null, productionOrderId: null };
      const prisma: any = {
        ...composeMocks(),
        workOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'wo1' }),
          findMany: jest.fn().mockResolvedValue([workOrder]),
        },
        materialLot: { findMany: jest.fn().mockResolvedValue([]) },
        inspectionRecord: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.traceByWorkOrder('WO-NO-INSPECTION');
      expect(result.inspections).toEqual([]);
      expect(result.nonconformances).toEqual([]);
    });
  });

  describe('getTimeline', () => {
    it('空序列号抛 BadRequestException', async () => {
      const svc = new TraceabilityService({} as any);
      await expect(svc.getTimeline('  ')).rejects.toThrow(BadRequestException);
    });

    it('未找到序列号抛 NotFoundException', async () => {
      const prisma: any = { productUnit: { findUnique: jest.fn().mockResolvedValue(null) } };
      const svc = new TraceabilityService(prisma);
      await expect(svc.getTimeline('SN-X')).rejects.toThrow(NotFoundException);
    });

    it('完整事件链：原材料→IQC→工单→检验→完工→发货→当前状态', async () => {
      const unit = {
        id: 'u1', serialNo: 'SN-1', productId: 'p1', product: { name: '叶片' },
        workOrderId: 'wo1', completedAt: new Date('2026-12-01'), status: 'SHIPPED',
        updatedAt: new Date('2026-12-02'),
        workOrder: {
          id: 'wo1', workOrderNo: 'WO-1', status: 'COMPLETED', createdAt: new Date('2026-11-20'),
          materialLot: {
            lotNo: 'LOT-1', heatNo: 'H-1', quantity: 10, unit: 'PCS',
            createdAt: new Date('2026-11-10'), releasedAt: new Date('2026-11-12'),
            urgentReleased: false, material: { name: '钛合金' }, materialId: 'm1',
          },
        },
        shipmentItem: {
          shipment: {
            id: 'sh1', shippedAt: new Date('2026-12-03'), createdAt: new Date('2026-12-03'),
            salesOrder: { customer: { name: '客户A' } },
          },
        },
      };
      const prisma: any = {
        productUnit: { findUnique: jest.fn().mockResolvedValue(unit) },
        inspectionRecord: {
          findMany: jest.fn().mockResolvedValue([
            { inspectedAt: new Date('2026-11-25'), inspectionType: 'FINAL', result: 'PASS', createdAt: new Date('2026-11-25') },
          ]),
        },
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.getTimeline('SN-1');
      expect(result.serialNo).toBe('SN-1');
      expect(result.product).toBe('叶片');
      expect(result.status).toBe('SHIPPED');
      // 7 个事件：原材料 + IQC + 工单 + 检验 + 完工 + 发货 + 当前状态
      expect(result.events.length).toBe(7);
      const types = result.events.map(e => e.type);
      expect(types).toContain('MATERIAL_INBOUND');
      expect(types).toContain('IQC_RELEASED');
      expect(types).toContain('WORK_ORDER_CREATED');
      expect(types).toContain('INSPECTION');
      expect(types).toContain('COMPLETED');
      expect(types).toContain('SHIPPED');
      expect(types).toContain('CURRENT_STATUS');
    });

    it('无工单无发货的简化场景只返回当前状态', async () => {
      const unit = {
        id: 'u2', serialNo: 'SN-2', productId: 'p2', product: null,
        workOrderId: null, completedAt: null, status: 'IN_PROCESS',
        updatedAt: new Date('2026-12-01'),
        workOrder: null, shipmentItem: null,
      };
      const prisma: any = {
        productUnit: { findUnique: jest.fn().mockResolvedValue(unit) },
        inspectionRecord: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const svc = new TraceabilityService(prisma);
      const result = await svc.getTimeline('SN-2');
      expect(result.events.length).toBe(1);
      expect(result.events[0].type).toBe('CURRENT_STATUS');
      expect(result.product).toBe('p2');
    });
  });
});
