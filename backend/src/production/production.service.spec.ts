import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ProductionService } from './production.service';

/** Prisma Decimal 字段模拟 */
const dec = (n: number) => ({ toNumber: () => n });

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = {
    generateProductionNo: jest.fn().mockResolvedValue('SO-001-PR-01'),
    generateWorkOrderNo: jest.fn().mockResolvedValue('PR-01-OP02'),
    generateTransactionNo: jest.fn().mockResolvedValue('TXN-OUT-0001'),
    generateSerialNos: jest.fn().mockResolvedValue(['SN-1', 'SN-2']),
  };
  const qualityGate = {
    getReleaseBlockers: jest.fn().mockResolvedValue({
      quantityMet: true, missingKeyCharacteristics: [], reportedQty: 10, plannedQty: 10,
    }),
    getMissingKeyCharacteristics: jest.fn().mockResolvedValue([]),
  };
  const outsourcingService = {
    ensureOutsourcingOrderForWorkOrder: jest.fn().mockResolvedValue(undefined),
  };
  const svc = new ProductionService(
    prisma as any,
    auditService as any,
    numberingService as any,
    qualityGate as any,
    outsourcingService as any,
  );
  return { svc, auditService, numberingService, qualityGate, outsourcingService };
}

/** 标准工单 mock */
function makeWorkOrder(overrides: any = {}) {
  return {
    id: 'wo1',
    workOrderNo: 'WO-001',
    status: 'RUNNING',
    operationNo: 'OP20',
    productionOrderId: 'po1',
    productId: 'p1',
    materialLotId: null,
    inspectionRequired: false,
    isOutsourcing: false,
    goodQty: dec(0),
    defectQty: dec(0),
    plannedQty: dec(10),
    completedQty: dec(0),
    actualHours: dec(0),
    standardHours: dec(1),
    sequenceNo: dec(1),
    workCenter: 'WC1',
    productionOrder: { status: 'RELEASED' },
    ...overrides,
  };
}

describe('ProductionService', () => {
  describe('createProductionOrder', () => {
    it('销售订单不存在时抛 NotFoundException', async () => {
      const prisma: any = { salesOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createProductionOrder({ salesOrderId: 'x', plannedQty: 10 }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('创建生产订单成功', async () => {
      const prisma: any = {
        salesOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'so1', orderNo: 'SO-001' }) },
        productionOrder: { create: jest.fn().mockResolvedValue({ id: 'po1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createProductionOrder({ salesOrderId: 'so1', plannedQty: 10 }, 'u1');
      expect(result.id).toBe('po1');
    });
  });

  describe('findProductionOrder / releaseProductionOrder', () => {
    it('生产订单不存在时抛 NotFoundException', async () => {
      const prisma: any = { productionOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findProductionOrder('missing')).rejects.toThrow(NotFoundException);
      await expect(svc.releaseProductionOrder('missing', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('发布生产订单成功', async () => {
      const po = { id: 'po1', status: 'CREATED' };
      const prisma: any = {
        productionOrder: {
          findUnique: jest.fn().mockResolvedValue(po),
          update: jest.fn().mockResolvedValue({ ...po, status: 'RELEASED' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.releaseProductionOrder('po1', 'u1');
      expect(prisma.productionOrder.update).toHaveBeenCalled();
    });
  });

  describe('createWorkOrder', () => {
    it('工序号为空时抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createWorkOrder({ productionOrderId: 'po1', operationNo: '  ', plannedQty: 10 }, 'u1')).rejects.toThrow('工序号不能为空');
    });

    it('计划数量非正时抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createWorkOrder({ productionOrderId: 'po1', operationNo: 'OP20', plannedQty: 0 }, 'u1')).rejects.toThrow('计划数量必须大于 0');
    });

    it('生产订单不存在时抛 NotFoundException', async () => {
      const prisma: any = { productionOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createWorkOrder({ productionOrderId: 'po1', operationNo: 'OP20', plannedQty: 10 }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('工艺路线不存在时抛 NotFoundException', async () => {
      const prisma: any = {
        productionOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'po1', productionNo: 'PR-01' }) },
        routing: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.createWorkOrder({ productionOrderId: 'po1', operationNo: 'OP20', plannedQty: 10, routingId: 'rt1' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('工艺路线未发布时抛 BadRequestException', async () => {
      const prisma: any = {
        productionOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'po1', productionNo: 'PR-01', productRevisionId: 'rev1' }) },
        routing: { findUnique: jest.fn().mockResolvedValue({ id: 'rt1', routingNo: 'RT-1', status: 'DRAFT', productRevisionId: 'rev1' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.createWorkOrder({ productionOrderId: 'po1', operationNo: 'OP20', plannedQty: 10, routingId: 'rt1' }, 'u1')).rejects.toThrow('未发布');
    });

    it('工艺路线与产品版本不匹配时抛 BadRequestException', async () => {
      const prisma: any = {
        productionOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'po1', productionNo: 'PR-01', productRevisionId: 'rev1' }) },
        routing: { findUnique: jest.fn().mockResolvedValue({ id: 'rt1', routingNo: 'RT-1', status: 'RELEASED', productRevisionId: 'rev2' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.createWorkOrder({ productionOrderId: 'po1', operationNo: 'OP20', plannedQty: 10, routingId: 'rt1' }, 'u1')).rejects.toThrow('不匹配');
    });

    it('工序不在路线中时抛 BadRequestException', async () => {
      const prisma: any = {
        productionOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'po1', productionNo: 'PR-01', productRevisionId: 'rev1' }) },
        routing: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rt1', routingNo: 'RT-1', status: 'RELEASED', productRevisionId: 'rev1',
            operations: [{ id: 'op1', operationNo: 'OP10', name: '车' }],
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.createWorkOrder({ productionOrderId: 'po1', operationNo: 'OP20', plannedQty: 10, routingId: 'rt1' }, 'u1')).rejects.toThrow('不在工艺路线');
    });

    it('重复工单时抛 ConflictException', async () => {
      const prisma: any = {
        productionOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'po1', productionNo: 'PR-01', productRevisionId: 'rev1' }) },
        routing: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rt1', routingNo: 'RT-1', status: 'RELEASED', productRevisionId: 'rev1',
            operations: [{ id: 'op1', operationNo: 'OP20', name: '铣', sequenceNo: dec(2) }],
          }),
        },
        workOrder: { findFirst: jest.fn().mockResolvedValue({ workOrderNo: 'WO-EXIST' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.createWorkOrder({ productionOrderId: 'po1', operationNo: 'OP20', plannedQty: 10, routingId: 'rt1' }, 'u1')).rejects.toThrow(ConflictException);
    });

    it('无 routingId 且无产品版本时抛 BadRequestException', async () => {
      const prisma: any = {
        productionOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'po1', productionNo: 'PR-01', productRevisionId: null }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.createWorkOrder({ productionOrderId: 'po1', operationNo: 'OP20', plannedQty: 10 }, 'u1')).rejects.toThrow('未关联产品版本');
    });

    it('无 routingId 且无已发布路线时抛 BadRequestException', async () => {
      const prisma: any = {
        productionOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'po1', productionNo: 'PR-01', productRevisionId: 'rev1' }) },
        routing: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.createWorkOrder({ productionOrderId: 'po1', operationNo: 'OP20', plannedQty: 10 }, 'u1')).rejects.toThrow('无已发布工艺路线');
    });

    it('创建工单成功', async () => {
      const operation = {
        id: 'op1', operationNo: 'OP20', name: '铣', sequenceNo: dec(2),
        workCenter: 'WC1', standardHours: dec(1), inspectionRequired: true,
        isKeyOperation: false, isSpecialProcess: false, isOutsourcing: false,
      };
      const prisma: any = {
        productionOrder: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'po1', productionNo: 'PR-01', salesOrderId: 'so1', productId: 'p1', productRevisionId: 'rev1',
          }),
        },
        routing: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rt1', routingNo: 'RT-1', status: 'RELEASED', productRevisionId: 'rev1', operations: [operation],
          }),
        },
        workOrder: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'wo1', workOrderNo: 'PR-01-OP02' }),
        },
        productCharacteristic: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createWorkOrder({ productionOrderId: 'po1', operationNo: 'OP20', plannedQty: 10, routingId: 'rt1' }, 'u1');
      expect(result.id).toBe('wo1');
    });
  });

  describe('工单状态流转', () => {
    it('工单不存在时各方法抛 NotFoundException', async () => {
      const prisma: any = { workOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findWorkOrder('missing')).rejects.toThrow(NotFoundException);
      await expect(svc.dispatchWorkOrder('missing', 'op1', 'u1')).rejects.toThrow(NotFoundException);
      await expect(svc.startWorkOrder('missing', 'u1')).rejects.toThrow(NotFoundException);
      await expect(svc.completeWorkOrder('missing', 'u1')).rejects.toThrow(NotFoundException);
      await expect(svc.scrapWorkOrder('missing', 'r', 'u1')).rejects.toThrow(NotFoundException);
      await expect(svc.cancelWorkOrder('missing', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('派工成功（非外协）', async () => {
      const wo = makeWorkOrder({ status: 'CREATED' });
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(wo), update: jest.fn().mockResolvedValue(wo) },
      };
      const { svc } = makeService(prisma);
      await svc.dispatchWorkOrder('wo1', 'op1', 'u1');
      expect(prisma.workOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'DISPATCHED' }),
      }));
    });

    it('外协工单派工时触发外协订单创建', async () => {
      const wo = makeWorkOrder({ status: 'CREATED', isOutsourcing: true });
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(wo), update: jest.fn().mockResolvedValue(wo) },
      };
      const { svc, outsourcingService } = makeService(prisma);
      await svc.dispatchWorkOrder('wo1', 'op1', 'u1');
      expect(outsourcingService.ensureOutsourcingOrderForWorkOrder).toHaveBeenCalledWith('wo1', 'u1');
    });

    it('非法状态流转抛 BadRequestException', async () => {
      const wo = makeWorkOrder({ status: 'COMPLETED' });
      const prisma: any = { workOrder: { findUnique: jest.fn().mockResolvedValue(wo) } };
      const { svc } = makeService(prisma);
      await expect(svc.startWorkOrder('wo1', 'u1')).rejects.toThrow('不允许开工');
    });

    it('开工成功', async () => {
      const wo = makeWorkOrder({ status: 'DISPATCHED' });
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(wo), update: jest.fn().mockResolvedValue(wo) },
      };
      const { svc } = makeService(prisma);
      await svc.startWorkOrder('wo1', 'u1');
      expect(prisma.workOrder.update).toHaveBeenCalled();
    });

    it('暂停/恢复/冻结/解冻成功', async () => {
      const running = makeWorkOrder({ status: 'RUNNING' });
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(running), update: jest.fn().mockResolvedValue(running) },
      };
      const { svc } = makeService(prisma);
      await svc.pauseWorkOrder('wo1', 'u1');
      await svc.holdWorkOrder('wo1', 'r', 'u1');
      expect(prisma.workOrder.update).toHaveBeenCalled();

      const paused = makeWorkOrder({ status: 'PAUSED' });
      prisma.workOrder.findUnique.mockResolvedValue(paused);
      await svc.resumeWorkOrder('wo1', 'u1');

      const hold = makeWorkOrder({ status: 'QC_HOLD' });
      prisma.workOrder.findUnique.mockResolvedValue(hold);
      await svc.releaseWorkOrderFromHold('wo1', 'u1');
      expect(prisma.workOrder.update).toHaveBeenCalled();
    });

    it('报废成功', async () => {
      const wo = makeWorkOrder({ status: 'RUNNING' });
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(wo), update: jest.fn().mockResolvedValue(wo) },
      };
      const { svc } = makeService(prisma);
      await svc.scrapWorkOrder('wo1', '报废', 'u1');
      expect(prisma.workOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'SCRAPPED' }),
      }));
    });

    it('取消成功', async () => {
      const wo = makeWorkOrder({ status: 'DISPATCHED' });
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(wo), update: jest.fn().mockResolvedValue(wo) },
      };
      const { svc } = makeService(prisma);
      await svc.cancelWorkOrder('wo1', 'u1');
      expect(prisma.workOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'CANCELLED' }),
      }));
    });
  });

  describe('completeWorkOrder', () => {
    it('必需检验工序无合格记录时抛 BadRequestException', async () => {
      const wo = makeWorkOrder({ inspectionRequired: true });
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(wo) },
        inspectionRecord: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.completeWorkOrder('wo1', 'u1')).rejects.toThrow('必需检验工序');
    });

    it('报工数量未达标时抛 BadRequestException', async () => {
      const wo = makeWorkOrder();
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(wo) },
      };
      const { svc, qualityGate } = makeService(prisma);
      qualityGate.getReleaseBlockers.mockResolvedValue({
        quantityMet: false, missingKeyCharacteristics: [], reportedQty: 5, plannedQty: 10,
      });
      await expect(svc.completeWorkOrder('wo1', 'u1')).rejects.toThrow('未达到计划数量');
    });

    it('关键特性未检验时抛 BadRequestException', async () => {
      const wo = makeWorkOrder();
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(wo) },
      };
      const { svc, qualityGate } = makeService(prisma);
      qualityGate.getReleaseBlockers.mockResolvedValue({
        quantityMet: true, missingKeyCharacteristics: ['KC-01'], reportedQty: 10, plannedQty: 10,
      });
      await expect(svc.completeWorkOrder('wo1', 'u1')).rejects.toThrow('尚未检验合格');
    });

    it('外协工单未回厂时抛 BadRequestException', async () => {
      const wo = makeWorkOrder({ isOutsourcing: true });
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(wo) },
        outsourcingOrder: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.completeWorkOrder('wo1', 'u1')).rejects.toThrow('尚未创建外协订单');
    });

    it('完工成功', async () => {
      const wo = makeWorkOrder();
      const prisma: any = {
        workOrder: {
          findUnique: jest.fn().mockResolvedValue(wo),
          findMany: jest.fn().mockResolvedValue([wo]),
          update: jest.fn().mockResolvedValue(wo),
        },
        productionOrder: { update: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      await svc.completeWorkOrder('wo1', 'u1');
      expect(prisma.workOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'COMPLETED' }),
      }));
    });
  });

  describe('reportProduction', () => {
    it('工单不存在时抛 NotFoundException', async () => {
      const prisma: any = { workOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.reportProduction({ workOrderId: 'x', goodQty: 1, defectQty: 0 }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('非 RUNNING 状态抛 BadRequestException', async () => {
      const wo = makeWorkOrder({ status: 'DISPATCHED' });
      const prisma: any = { workOrder: { findUnique: jest.fn().mockResolvedValue(wo) } };
      const { svc } = makeService(prisma);
      await expect(svc.reportProduction({ workOrderId: 'wo1', goodQty: 1, defectQty: 0 }, 'u1')).rejects.toThrow('只允许在 RUNNING 状态下报工');
    });

    it('报工数量为负数抛 BadRequestException', async () => {
      const wo = makeWorkOrder();
      const prisma: any = { workOrder: { findUnique: jest.fn().mockResolvedValue(wo) } };
      const { svc } = makeService(prisma);
      await expect(svc.reportProduction({ workOrderId: 'wo1', goodQty: -1, defectQty: 0 }, 'u1')).rejects.toThrow('不能为负数');
    });

    it('报工数量达标自动完工', async () => {
      const wo = makeWorkOrder();
      const prisma: any = {
        workOrder: {
          findUnique: jest.fn().mockResolvedValue(wo),
          findMany: jest.fn().mockResolvedValue([wo]),
          update: jest.fn().mockResolvedValue(wo),
        },
        productionReport: { create: jest.fn().mockResolvedValue({ id: 'r1' }) },
        productionOrder: { update: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.reportProduction({ workOrderId: 'wo1', goodQty: 10, defectQty: 0 }, 'u1');
      expect(result.autoCompleted).toBe(true);
      expect(result.cumulativeGoodQty).toBe(10);
    });

    it('必需检验工序未合格时阻断自动完工', async () => {
      const wo = makeWorkOrder({ inspectionRequired: true });
      const prisma: any = {
        workOrder: {
          findUnique: jest.fn().mockResolvedValue(wo),
          update: jest.fn().mockResolvedValue(wo),
        },
        productionReport: { create: jest.fn().mockResolvedValue({ id: 'r1' }) },
        inspectionRecord: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.reportProduction({ workOrderId: 'wo1', goodQty: 10, defectQty: 0 }, 'u1');
      expect(result.blockedByInspection).toBe(true);
      expect(result.autoCompleted).toBe(false);
    });
  });

  describe('getWorkHoursSummary', () => {
    it('按工作中心汇总工时并排序', async () => {
      const wo = makeWorkOrder({ workCenter: 'WC1', goodQty: dec(10), completedQty: dec(10), actualHours: dec(8), standardHours: dec(2) });
      const prisma: any = { workOrder: { findMany: jest.fn().mockResolvedValue([wo]) } };
      const { svc } = makeService(prisma);

      const result = await svc.getWorkHoursSummary();
      expect(result[0].workCenter).toBe('WC1');
      expect(result[0].workOrderCount).toBe(1);
      expect(result[0].efficiencyRate).not.toBeNull();
    });
  });

  describe('bindMaterialLot', () => {
    it('工单不存在时抛 NotFoundException', async () => {
      const prisma: any = { workOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.bindMaterialLot('x', 'lot1', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('材料批次不存在时抛 NotFoundException', async () => {
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(makeWorkOrder()) },
        materialLot: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.bindMaterialLot('wo1', 'lot1', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('批次非在库状态抛 BadRequestException', async () => {
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(makeWorkOrder()) },
        materialLot: { findUnique: jest.fn().mockResolvedValue({ id: 'lot1', lotNo: 'L1', status: 'CONSUMED' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.bindMaterialLot('wo1', 'lot1', 'u1')).rejects.toThrow('仅本库中在库批次');
    });

    it('绑定批次成功', async () => {
      const prisma: any = {
        workOrder: {
          findUnique: jest.fn().mockResolvedValue(makeWorkOrder({ workOrderNo: 'WO-001' })),
          update: jest.fn().mockResolvedValue({ id: 'wo1' }),
        },
        materialLot: { findUnique: jest.fn().mockResolvedValue({ id: 'lot1', lotNo: 'L1', status: 'INSTOCK' }) },
        inventoryTransaction: { create: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      await svc.bindMaterialLot('wo1', 'lot1', 'u1');
      expect(prisma.inventoryTransaction.create).toHaveBeenCalled();
    });
  });

  describe('consumeMaterialLot', () => {
    it('工单不存在时抛 NotFoundException', async () => {
      const prisma: any = { workOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.consumeMaterialLot('x', 'lot1', 1, undefined, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('已完工工单抛 BadRequestException', async () => {
      const prisma: any = { workOrder: { findUnique: jest.fn().mockResolvedValue(makeWorkOrder({ status: 'COMPLETED' })) } };
      const { svc } = makeService(prisma);
      await expect(svc.consumeMaterialLot('wo1', 'lot1', 1, undefined, 'u1')).rejects.toThrow('不能继续消耗材料');
    });

    it('消耗数量超库存抛 BadRequestException', async () => {
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(makeWorkOrder()) },
        materialLot: { findUnique: jest.fn().mockResolvedValue({ id: 'lot1', lotNo: 'L1', status: 'INSTOCK', quantity: 5 }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.consumeMaterialLot('wo1', 'lot1', 10, undefined, 'u1')).rejects.toThrow('超出批次库存');
    });

    it('消耗材料成功并扣减库存', async () => {
      const prisma: any = {
        workOrder: {
          findUnique: jest.fn().mockResolvedValue(makeWorkOrder({ workOrderNo: 'WO-001' })),
          update: jest.fn().mockResolvedValue({ id: 'wo1' }),
        },
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({ id: 'lot1', lotNo: 'L1', status: 'INSTOCK', quantity: 10, location: 'A1' }),
          update: jest.fn().mockResolvedValue({ id: 'lot1', quantity: 5 }),
        },
        inventoryTransaction: { create: jest.fn().mockResolvedValue({ id: 't1' }) },
        workOrderLotConsumption: { create: jest.fn().mockResolvedValue({ id: 'c1' }) },
        $transaction: jest.fn((ops: any[]) => Promise.all(ops)),
      };
      const { svc } = makeService(prisma);
      const result = await svc.consumeMaterialLot('wo1', 'lot1', 5, '备注', 'u1');
      expect(result.transaction.id).toBe('t1');
      expect(result.consumption.id).toBe('c1');
    });
  });

  describe('updateWorkOrderEquipment', () => {
    it('工单不存在时抛 NotFoundException', async () => {
      const prisma: any = { workOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.updateWorkOrderEquipment('x', 'e1', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('更新设备成功', async () => {
      const prisma: any = {
        workOrder: {
          findUnique: jest.fn().mockResolvedValue(makeWorkOrder()),
          update: jest.fn().mockResolvedValue({ id: 'wo1' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updateWorkOrderEquipment('wo1', 'e1', 'u1');
      expect(prisma.workOrder.update).toHaveBeenCalled();
    });
  });

  describe('完工联动与序列化', () => {
    it('完工后自动派工下一道工序', async () => {
      const wo = makeWorkOrder({ status: 'RUNNING', sequenceNo: dec(1) });
      const nextWo = makeWorkOrder({ id: 'wo2', status: 'CREATED', sequenceNo: dec(2) });
      const prisma: any = {
        workOrder: {
          findUnique: jest.fn().mockResolvedValue(wo),
          findMany: jest.fn().mockResolvedValue([wo, nextWo]),
          update: jest.fn().mockResolvedValue(wo),
        },
        productionReport: { create: jest.fn().mockResolvedValue({ id: 'r1' }) },
        productionOrder: { update: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);

      const result = await svc.reportProduction({ workOrderId: 'wo1', goodQty: 10, defectQty: 0 }, 'u1');
      expect(result.autoCompleted).toBe(true);
      expect(prisma.workOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'DISPATCHED' }),
      }));
    });

    it('全部工单完成后自动完结生产订单并生成序列号', async () => {
      const wo = makeWorkOrder({
        status: 'RUNNING', goodQty: dec(10), productionOrderId: 'po1', materialLotId: 'lot1',
      });
      const prisma: any = {
        workOrder: {
          findUnique: jest.fn().mockResolvedValue(wo),
          findMany: jest.fn().mockResolvedValue([{ ...wo, status: 'COMPLETED' }]),
          update: jest.fn().mockResolvedValue(wo),
        },
        productionReport: { create: jest.fn().mockResolvedValue({ id: 'r1' }) },
        productionOrder: {
          update: jest.fn().mockResolvedValue({ id: 'po1', status: 'COMPLETED' }),
          findUnique: jest.fn().mockResolvedValue({
            id: 'po1', salesOrderId: 'so1', actualQty: 10,
            workOrders: [{ ...wo, product: { id: 'p1', code: 'P1', isSerialized: true } }],
          }),
        },
        productUnit: {
          count: jest.fn().mockResolvedValue(0),
          createMany: jest.fn().mockResolvedValue({ count: 10 }),
        },
      };
      const { svc } = makeService(prisma);

      const result = await svc.reportProduction({ workOrderId: 'wo1', goodQty: 10, defectQty: 0 }, 'u1');
      expect(result.autoCompleted).toBe(true);
      expect(prisma.productUnit.createMany).toHaveBeenCalled();
      expect(prisma.productionOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'COMPLETED' }),
      }));
    });

    it('外协回厂检验不合格时抛 BadRequestException', async () => {
      const wo = makeWorkOrder({ isOutsourcing: true });
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(wo) },
        outsourcingOrder: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'o1', orderNo: 'OUT-1', status: 'RETURNED', inspectionResult: 'FAILED', returnedQty: 5, sentQty: 10, scrapQty: 0 },
          ]),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.completeWorkOrder('wo1', 'u1')).rejects.toThrow('回厂检验不合格');
    });

    it('外协回厂检验合格可完工', async () => {
      const wo = makeWorkOrder({ isOutsourcing: true });
      const prisma: any = {
        workOrder: {
          findUnique: jest.fn().mockResolvedValue(wo),
          findMany: jest.fn().mockResolvedValue([wo]),
          update: jest.fn().mockResolvedValue(wo),
        },
        outsourcingOrder: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'o1', orderNo: 'OUT-1', status: 'RETURNED', inspectionResult: 'PASSED', returnedQty: 10, sentQty: 10, scrapQty: 0 },
          ]),
        },
        productionOrder: { update: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      await svc.completeWorkOrder('wo1', 'u1');
      expect(prisma.workOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'COMPLETED' }),
      }));
    });
  });
});
