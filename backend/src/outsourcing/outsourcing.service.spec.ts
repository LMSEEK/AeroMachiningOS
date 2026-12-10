import { BadRequestException, NotFoundException } from '@nestjs/common';
import { OutsourcingService } from './outsourcing.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = {
    generateOutsourcingNo: jest.fn().mockResolvedValue('OUT-202601-0001'),
    generateInspectionNo: jest.fn().mockResolvedValue('INS-0001'),
  };
  const supplierApprovalService = { assertProcessApproved: jest.fn().mockResolvedValue(undefined) };
  const svc = new OutsourcingService(
    prisma as any,
    auditService as any,
    numberingService as any,
    supplierApprovalService as any,
  );
  return { svc, auditService, numberingService, supplierApprovalService };
}

describe('OutsourcingService', () => {
  describe('ensureOutsourcingOrderForWorkOrder', () => {
    it('工单不存在抛 NotFoundException', async () => {
      const prisma: any = { workOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.ensureOutsourcingOrderForWorkOrder('x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('已存在外协订单时幂等返回', async () => {
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'wo1' }) },
        outsourcingOrder: { findFirst: jest.fn().mockResolvedValue({ id: 'o1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.ensureOutsourcingOrderForWorkOrder('wo1', 'u1');
      expect(result.id).toBe('o1');
    });

    it('自动匹配批准供应商并创建订单与必需文件', async () => {
      const workOrder = {
        id: 'wo1', workOrderNo: 'WO-1', operationNo: 'OP20', operationName: '热处理',
        operationId: 'op1', plannedQty: 10, quantity: 10, salesOrderId: null, productionOrderId: null,
      };
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(workOrder) },
        outsourcingOrder: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'o1', orderNo: 'OUT-1' }),
        },
        operation: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'op1', specialProcessType: 'HT', outsourcingSupplierId: null, outsourcingPrice: 100, name: '热处理',
          }),
        },
        supplierApproval: {
          findFirst: jest.fn().mockResolvedValue({ supplier: { id: 'sup1' } }),
        },
        outsourcingDocument: { create: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.ensureOutsourcingOrderForWorkOrder('wo1', 'u1');
      expect(result.id).toBe('o1');
      expect(prisma.outsourcingOrder.create).toHaveBeenCalled();
      expect(prisma.outsourcingDocument.create).toHaveBeenCalled();
    });

    it('无批准供应商抛 BadRequestException', async () => {
      const workOrder = {
        id: 'wo1', workOrderNo: 'WO-1', operationNo: 'OP20', operationName: '热处理',
        operationId: 'op1', plannedQty: 10, quantity: 10, salesOrderId: null, productionOrderId: null,
      };
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(workOrder) },
        outsourcingOrder: { findFirst: jest.fn().mockResolvedValue(null) },
        operation: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'op1', specialProcessType: 'HT', outsourcingSupplierId: null, outsourcingPrice: 100, name: '热处理',
          }),
        },
        supplierApproval: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.ensureOutsourcingOrderForWorkOrder('wo1', 'u1')).rejects.toThrow('批准供应商');
    });
  });

  describe('createOutsourcingOrder', () => {
    it('供应商不存在抛 NotFoundException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createOutsourcingOrder({ supplierId: 'x', description: 'd', estimatedCost: 1 }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('按描述关键字识别过程类型并创建成功', async () => {
      const prisma: any = {
        supplier: { findUnique: jest.fn().mockResolvedValue({ id: 'sup1' }) },
        outsourcingOrder: { create: jest.fn().mockResolvedValue({ id: 'o1' }) },
        outsourcingDocument: { create: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      await svc.createOutsourcingOrder({ supplierId: 'sup1', description: '热处理外协', estimatedCost: 1000 }, 'u1');
      const createData = prisma.outsourcingOrder.create.mock.calls[0][0].data;
      expect(createData.processType).toBe('热处理');
    });
  });

  describe('findOutsourcingOrder', () => {
    it('订单不存在抛 NotFoundException', async () => {
      const prisma: any = { outsourcingOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOutsourcingOrder('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateOutsourcingOrder', () => {
    it('订单不存在抛 NotFoundException', async () => {
      const prisma: any = { outsourcingOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.updateOutsourcingOrder('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('置为 SENT 时校验供应商批准', async () => {
      const order = { id: 'o1', status: 'CREATED', description: 'd', workOrderId: null, supplierId: 'sup1' };
      const prisma: any = {
        outsourcingOrder: {
          findUnique: jest.fn().mockResolvedValue(order),
          update: jest.fn().mockResolvedValue(order),
        },
      };
      const { svc, supplierApprovalService } = makeService(prisma);
      await svc.updateOutsourcingOrder('o1', { status: 'SENT' }, 'u1');
      expect(supplierApprovalService.assertProcessApproved).toHaveBeenCalled();
    });

    it('置为 RETURNED 时校验文件齐套', async () => {
      const order = { id: 'o1', status: 'SENT', description: 'd', workOrderId: null, supplierId: 'sup1' };
      const prisma: any = {
        outsourcingOrder: {
          findUnique: jest.fn().mockResolvedValue(order),
          update: jest.fn().mockResolvedValue(order),
        },
        outsourcingDocument: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);
      await svc.updateOutsourcingOrder('o1', { status: 'RETURNED' }, 'u1');
      expect(prisma.outsourcingOrder.update).toHaveBeenCalled();
    });
  });

  describe('sendOutsourcingOrder', () => {
    it('订单不存在抛 NotFoundException', async () => {
      const prisma: any = { outsourcingOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.sendOutsourcingOrder('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('非待发状态抛 BadRequestException', async () => {
      const prisma: any = {
        outsourcingOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'o1', status: 'SENT', workOrder: null }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.sendOutsourcingOrder('o1', {}, 'u1')).rejects.toThrow('待发外协');
    });

    it('发出数量非正抛 BadRequestException', async () => {
      const prisma: any = {
        outsourcingOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'o1', status: 'CREATED', plannedQty: 0, workOrder: null }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.sendOutsourcingOrder('o1', { sentQty: 0 }, 'u1')).rejects.toThrow('发出数量');
    });

    it('发出成功', async () => {
      const order = { id: 'o1', status: 'CREATED', plannedQty: 10, workOrder: null, workOrderId: null, description: 'd', supplierId: 'sup1' };
      const prisma: any = {
        outsourcingOrder: {
          findUnique: jest.fn().mockResolvedValue(order),
          update: jest.fn().mockResolvedValue({ ...order, status: 'SENT' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.sendOutsourcingOrder('o1', { sentQty: 10 }, 'u1');
      expect(prisma.outsourcingOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'SENT', sentQty: 10 }),
      }));
    });
  });

  describe('returnOutsourcingOrder', () => {
    it('非已发出状态抛 BadRequestException', async () => {
      const prisma: any = {
        outsourcingOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'o1', status: 'CREATED' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.returnOutsourcingOrder('o1', { returnedQty: 1 }, 'u1')).rejects.toThrow('已发出');
    });

    it('文件未齐套抛 BadRequestException', async () => {
      const order = { id: 'o1', status: 'SENT', sentQty: 10 };
      const prisma: any = {
        outsourcingOrder: { findUnique: jest.fn().mockResolvedValue(order) },
        outsourcingDocument: {
          findMany: jest.fn().mockResolvedValue([{ id: 'd1', isRequired: true, isUploaded: false }]),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.returnOutsourcingOrder('o1', { returnedQty: 1 }, 'u1')).rejects.toThrow('文件未齐套');
    });

    it('回厂成功并创建检验记录', async () => {
      const order = {
        id: 'o1', orderNo: 'OUT-1', status: 'SENT', sentQty: 10, workOrderId: null, operationNo: null,
      };
      const prisma: any = {
        outsourcingOrder: {
          findUnique: jest.fn().mockResolvedValue(order),
          update: jest.fn().mockResolvedValue({ ...order, status: 'RETURNED' }),
        },
        outsourcingDocument: { findMany: jest.fn().mockResolvedValue([]) },
        inspectionRecord: { create: jest.fn().mockResolvedValue({ id: 'ir1' }) },
      };
      const { svc } = makeService(prisma);
      await svc.returnOutsourcingOrder('o1', { returnedQty: 10 }, 'u1');
      expect(prisma.inspectionRecord.create).toHaveBeenCalled();
      expect(prisma.outsourcingOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'RETURNED' }),
      }));
    });
  });

  describe('completeReturnInspection', () => {
    it('非回厂状态抛 BadRequestException', async () => {
      const prisma: any = {
        outsourcingOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'o1', status: 'SENT' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.completeReturnInspection('o1', { result: 'PASSED' }, 'u1')).rejects.toThrow('已回厂');
    });

    it('缺回厂检验记录抛 BadRequestException', async () => {
      const prisma: any = {
        outsourcingOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'o1', status: 'RETURNED', inspectionRecordId: null }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.completeReturnInspection('o1', { result: 'PASSED' }, 'u1')).rejects.toThrow('回厂检验记录');
    });

    it('检验已完成不可重复登记', async () => {
      const prisma: any = {
        outsourcingOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'o1', status: 'RETURNED', inspectionRecordId: 'ir1', inspectionResult: 'PASSED' }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.completeReturnInspection('o1', { result: 'PASSED' }, 'u1')).rejects.toThrow('不可重复');
    });

    it('检验合格成功', async () => {
      const order = { id: 'o1', status: 'RETURNED', inspectionRecordId: 'ir1', inspectionResult: 'PENDING' };
      const prisma: any = {
        outsourcingOrder: {
          findUnique: jest.fn().mockResolvedValue(order),
          update: jest.fn().mockResolvedValue({ ...order, inspectionResult: 'PASSED' }),
        },
        inspectionRecord: { update: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      await svc.completeReturnInspection('o1', { result: 'PASSED' }, 'u1');
      expect(prisma.outsourcingOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ inspectionResult: 'PASSED', status: 'RETURNED' }),
      }));
    });

    it('检验不合格转拒收', async () => {
      const order = { id: 'o1', status: 'RETURNED', inspectionRecordId: 'ir1', inspectionResult: 'PENDING' };
      const prisma: any = {
        outsourcingOrder: {
          findUnique: jest.fn().mockResolvedValue(order),
          update: jest.fn().mockResolvedValue({ ...order, inspectionResult: 'FAILED', status: 'REJECTED' }),
        },
        inspectionRecord: { update: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      await svc.completeReturnInspection('o1', { result: 'FAILED' }, 'u1');
      expect(prisma.outsourcingOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'REJECTED' }),
      }));
    });
  });

  describe('uploadDocument', () => {
    it('更新已有文档', async () => {
      const prisma: any = {
        outsourcingDocument: {
          findFirst: jest.fn().mockResolvedValue({ id: 'd1', fileName: '', filePath: '', documentNo: 'D-1' }),
          update: jest.fn().mockResolvedValue({}),
          findMany: jest.fn().mockResolvedValue([]),
        },
      };
      const { svc } = makeService(prisma);
      await svc.uploadDocument({ outsourcingOrderId: 'o1', documentType: '报告' }, 'u1');
      expect(prisma.outsourcingDocument.update).toHaveBeenCalled();
    });

    it('新建文档', async () => {
      const prisma: any = {
        outsourcingDocument: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({}),
          findMany: jest.fn().mockResolvedValue([]),
        },
      };
      const { svc } = makeService(prisma);
      await svc.uploadDocument({ outsourcingOrderId: 'o1', documentType: '报告' }, 'u1');
      expect(prisma.outsourcingDocument.create).toHaveBeenCalled();
    });
  });

  describe('checkDocumentsComplete / getOutsourcingStatistics', () => {
    it('文件齐套检查', async () => {
      const prisma: any = {
        outsourcingDocument: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'd1', isRequired: true, isUploaded: true },
            { id: 'd2', isRequired: false, isUploaded: false },
          ]),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.checkDocumentsComplete('o1');
      expect(result.allRequiredUploaded).toBe(true);
      expect(result.totalRequired).toBe(1);
    });

    it('统计外协订单数量', async () => {
      const prisma: any = {
        outsourcingOrder: { count: jest.fn().mockResolvedValue(5) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.getOutsourcingStatistics();
      expect(result.totalOrders).toBe(5);
    });
  });
});
