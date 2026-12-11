import { NotFoundException } from '@nestjs/common';
import { SalesOrderService } from './sales-order.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = {
    generateOrderNo: jest.fn().mockResolvedValue('SO-202601-0001'),
    generateProductionNo: jest.fn().mockResolvedValue('PO-202601-0001'),
    generateWorkOrderNo: jest.fn().mockResolvedValue('WO-202601-0001'),
  };
  const svc = new SalesOrderService(prisma as any, auditService as any, numberingService as any);
  return { svc, auditService, numberingService };
}

function dec(n: number) {
  return { toNumber: () => n };
}

function makeSalesOrder(overrides: any = {}) {
  return {
    id: 'so1',
    orderNo: 'SO-1',
    customerPoNo: null,
    productId: 'p1',
    productRevisionId: null,
    quantity: dec(5),
    unitPrice: dec(10),
    totalAmount: dec(50),
    requiredDate: null,
    paymentTerms: null,
    deliveryAddress: null,
    status: 'CREATED',
    ...overrides,
  };
}

describe('SalesOrderService', () => {
  describe('create', () => {
    it('客户不存在抛 NotFoundException', async () => {
      const prisma: any = { customer: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ customerId: 'c1', quantity: 1, unitPrice: 10 }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('创建成功', async () => {
      const prisma: any = {
        customer: { findUnique: jest.fn().mockResolvedValue({ id: 'c1', code: 'C1' }) },
        salesOrder: { create: jest.fn().mockResolvedValue({ id: 'so1' }) },
      };
      const { svc, numberingService } = makeService(prisma);
      const result = await svc.create({ customerId: 'c1', quantity: 2, unitPrice: 10 }, 'u1');
      expect(numberingService.generateOrderNo).toHaveBeenCalledWith('C1');
      expect(result.id).toBe('so1');
    });

    it('带 requiredDate 创建时转为 Date', async () => {
      const create = jest.fn().mockResolvedValue({ id: 'so1' });
      const prisma: any = {
        customer: { findUnique: jest.fn().mockResolvedValue({ id: 'c1', code: 'C1' }) },
        salesOrder: { create },
      };
      const { svc } = makeService(prisma);
      await svc.create({
        customerId: 'c1', quantity: 2, unitPrice: 10,
        requiredDate: '2027-06-01',
      }, 'u1');
      expect(create.mock.calls[0][0].data.requiredDate).toBeInstanceOf(Date);
    });
  });

  describe('findAll', () => {
    it('无状态过滤', async () => {
      const prisma: any = { salesOrder: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findAll();
      expect(prisma.salesOrder.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
    });

    it('带状态过滤', async () => {
      const prisma: any = { salesOrder: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findAll('CREATED');
      expect(prisma.salesOrder.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'CREATED' } }));
    });
  });

  describe('findOne / findByOrderNo', () => {
    it('订单不存在抛 NotFoundException', async () => {
      const prisma: any = { salesOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('x')).rejects.toThrow(NotFoundException);
      await expect(svc.findByOrderNo('x')).rejects.toThrow(NotFoundException);
    });

    it('返回订单', async () => {
      const prisma: any = { salesOrder: { findUnique: jest.fn().mockResolvedValue(makeSalesOrder()) } };
      const { svc } = makeService(prisma);
      const result = await svc.findOne('so1');
      expect(result.id).toBe('so1');
    });
  });

  describe('update', () => {
    it('订单不存在抛 NotFoundException', async () => {
      const prisma: any = { salesOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('x', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('更新成功并重算总额', async () => {
      const prisma: any = {
        salesOrder: {
          findUnique: jest.fn().mockResolvedValue(makeSalesOrder()),
          update: jest.fn().mockResolvedValue(makeSalesOrder()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('so1', { quantity: 6 }, 'u1');
      expect(prisma.salesOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ totalAmount: 60 }),
      }));
    });

    it('更新时 requiredDate 有值转为 Date', async () => {
      const update = jest.fn().mockResolvedValue(makeSalesOrder());
      const prisma: any = {
        salesOrder: {
          findUnique: jest.fn().mockResolvedValue(makeSalesOrder()),
          update,
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('so1', { requiredDate: '2027-06-01' }, 'u1');
      expect(update.mock.calls[0][0].data.requiredDate).toBeInstanceOf(Date);
    });
  });

  describe('submitReview', () => {
    it('订单不存在抛 NotFoundException', async () => {
      const prisma: any = { salesOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.submitReview('x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('提交成功', async () => {
      const prisma: any = {
        salesOrder: {
          findUnique: jest.fn().mockResolvedValue(makeSalesOrder()),
          update: jest.fn().mockResolvedValue(makeSalesOrder()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.submitReview('so1', 'u1');
      expect(prisma.salesOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'REVIEWING' },
      }));
    });
  });

  describe('releaseOrder', () => {
    it('订单不存在抛 NotFoundException', async () => {
      const prisma: any = { salesOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.releaseOrder('x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('放行并自动生成生产订单', async () => {
      const so = makeSalesOrder({ productionOrders: [] });
      const routing = {
        id: 'r1',
        routingNo: 'R-1',
        status: 'RELEASED',
        operations: [{
          id: 'op1', operationNo: '10', name: '车', sequenceNo: dec(10),
          workCenter: 'WC1', standardHours: 1,
        }],
      };
      const tx = {
        productionOrder: { create: jest.fn().mockResolvedValue({ id: 'po1' }) },
        workOrder: { create: jest.fn().mockResolvedValue({ id: 'wo1', operationNo: '10', workOrderNo: 'WO-1' }) },
      };
      const prisma: any = {
        salesOrder: {
          findUnique: jest.fn().mockResolvedValue({ ...so, productRevision: { routings: [routing] } }),
          update: jest.fn().mockResolvedValue({}),
        },
        productCharacteristic: { findMany: jest.fn().mockResolvedValue([]) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      const result = await svc.releaseOrder('so1', 'u1');
      expect(result.productionGeneration.success).toBe(true);
      expect(result.productionGeneration.workOrders.length).toBe(1);
    });

    it('放行时 productId 为 null 时回退空字符串', async () => {
      const so = makeSalesOrder({ productId: null, productionOrders: [] });
      const routing = {
        id: 'r1', routingNo: 'R-1', status: 'RELEASED',
        operations: [{
          id: 'op1', operationNo: '10', name: '车', sequenceNo: dec(10),
          workCenter: 'WC1', standardHours: 1,
        }],
      };
      const tx = {
        productionOrder: { create: jest.fn().mockResolvedValue({ id: 'po1' }) },
        workOrder: { create: jest.fn().mockResolvedValue({ id: 'wo1', operationNo: '10', workOrderNo: 'WO-1' }) },
      };
      const prisma: any = {
        salesOrder: {
          findUnique: jest.fn().mockResolvedValue({ ...so, productRevision: { routings: [routing] } }),
          update: jest.fn().mockResolvedValue({}),
        },
        productCharacteristic: { findMany: jest.fn().mockResolvedValue([]) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      await svc.releaseOrder('so1', 'u1');
      expect(tx.workOrder.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ productId: '' }),
      }));
    });
  });

  describe('generateProductionFromRouting', () => {
    it('订单不存在抛 NotFoundException', async () => {
      const prisma: any = { salesOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.generateProductionFromRouting('x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('已存在生产订单时跳过', async () => {
      const so = makeSalesOrder({ productionOrders: [{ id: 'po1' }] });
      const prisma: any = { salesOrder: { findUnique: jest.fn().mockResolvedValue(so) } };
      const { svc } = makeService(prisma);
      const result = await svc.generateProductionFromRouting('so1', 'u1');
      expect(result.skipped).toBe(true);
    });

    it('无工艺路线且未关联产品时返回失败', async () => {
      const so = makeSalesOrder({ productId: null, productionOrders: [], productRevision: null });
      const prisma: any = { salesOrder: { findUnique: jest.fn().mockResolvedValue(so) } };
      const { svc } = makeService(prisma);
      const result = await svc.generateProductionFromRouting('so1', 'u1');
      expect(result.success).toBe(false);
      expect(result.skipped).toBe(true);
    });

    it('无工艺路线但有产品时创建生产订单', async () => {
      const so = makeSalesOrder({ productionOrders: [], productRevision: null });
      const prisma: any = {
        salesOrder: { findUnique: jest.fn().mockResolvedValue(so) },
        productionOrder: { create: jest.fn().mockResolvedValue({ id: 'po1' }) },
      };
      const { svc, numberingService } = makeService(prisma);
      const result = await svc.generateProductionFromRouting('so1', 'u1');
      expect(result.success).toBe(true);
      expect(numberingService.generateProductionNo).toHaveBeenCalled();
    });
  });

  describe('closeOrder', () => {
    it('订单不存在抛 NotFoundException', async () => {
      const prisma: any = { salesOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.closeOrder('x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('关闭成功', async () => {
      const prisma: any = {
        salesOrder: {
          findUnique: jest.fn().mockResolvedValue(makeSalesOrder()),
          update: jest.fn().mockResolvedValue(makeSalesOrder()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.closeOrder('so1', 'u1');
      expect(prisma.salesOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'CLOSED' },
      }));
    });
  });
});
