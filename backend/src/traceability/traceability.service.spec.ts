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
  });

  describe('traceBySerial', () => {
    it('空序列号抛 BadRequestException', async () => {
      const svc = new TraceabilityService({} as any);
      await expect(svc.traceBySerial(' ')).rejects.toThrow(BadRequestException);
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
  });
});
