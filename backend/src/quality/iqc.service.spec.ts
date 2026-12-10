import { BadRequestException, NotFoundException } from '@nestjs/common';
import { IqcService } from './iqc.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = { generateNcrNo: jest.fn().mockResolvedValue('NCR-20260101-001') };
  const svc = new IqcService(prisma as any, auditService as any, numberingService as any);
  return { svc, auditService, numberingService };
}

/** 标准待检 IQC 记录 */
const PENDING_RECORD = {
  id: 'iqc1',
  inspectionType: 'IQC',
  result: 'PENDING',
  materialLotId: 'lot1',
  purchaseOrderId: null,
  supplierId: null,
  inspectorId: null,
  iqcItems: [{ id: 'it1', result: 'PASSED', itemName: '尺寸' }],
};

function makeTx() {
  return {
    inspectionRecord: { update: jest.fn().mockResolvedValue({}) },
    inspectionItemResult: { updateMany: jest.fn().mockResolvedValue({}) },
    materialLot: { update: jest.fn().mockResolvedValue({}) },
    nonconformance: { create: jest.fn().mockResolvedValue({}) },
  };
}

describe('IqcService', () => {
  describe('resolvePlan', () => {
    it('优先供应商专属方案', async () => {
      const plans = [
        { id: 'p1', supplierId: null },
        { id: 'p2', supplierId: 'sup1' },
      ];
      const prisma: any = { materialInspectionPlan: { findMany: jest.fn().mockResolvedValue(plans) } };
      const { svc } = makeService(prisma);
      const result = await svc.resolvePlan('m1', 'sup1');
      expect(result.id).toBe('p2');
    });

    it('无供应商方案时回退通用方案', async () => {
      const plans = [{ id: 'p1', supplierId: null }];
      const prisma: any = { materialInspectionPlan: { findMany: jest.fn().mockResolvedValue(plans) } };
      const { svc } = makeService(prisma);
      const result = await svc.resolvePlan('m1', 'sup1');
      expect(result.id).toBe('p1');
    });

    it('无方案返回 null', async () => {
      const prisma: any = { materialInspectionPlan: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      expect(await svc.resolvePlan('m1')).toBeNull();
    });
  });

  describe('createPlan', () => {
    it('物料不存在时抛 NotFoundException', async () => {
      const prisma: any = { material: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createPlan({ materialId: 'm1' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('供应商不存在时抛 NotFoundException', async () => {
      const prisma: any = {
        material: { findUnique: jest.fn().mockResolvedValue({ id: 'm1' }) },
        supplier: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.createPlan({ materialId: 'm1', supplierId: 'sup1' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('创建方案成功', async () => {
      const prisma: any = {
        material: { findUnique: jest.fn().mockResolvedValue({ id: 'm1' }) },
        materialInspectionPlan: { create: jest.fn().mockResolvedValue({ id: 'p1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createPlan({ materialId: 'm1' }, 'u1');
      expect(result.id).toBe('p1');
    });
  });

  describe('updatePlan / removePlan', () => {
    it('方案不存在时抛 NotFoundException', async () => {
      const prisma: any = { materialInspectionPlan: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.updatePlan('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
      await expect(svc.removePlan('missing', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('更新方案成功', async () => {
      const prisma: any = {
        materialInspectionPlan: {
          findUnique: jest.fn().mockResolvedValue({ id: 'p1' }),
          update: jest.fn().mockResolvedValue({ id: 'p1' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updatePlan('p1', { status: 'ACTIVE' }, 'u1');
      expect(prisma.materialInspectionPlan.update).toHaveBeenCalled();
    });

    it('移除方案（置为 INACTIVE）成功', async () => {
      const prisma: any = {
        materialInspectionPlan: {
          findUnique: jest.fn().mockResolvedValue({ id: 'p1' }),
          update: jest.fn().mockResolvedValue({ id: 'p1', status: 'INACTIVE' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.removePlan('p1', 'u1');
      expect(prisma.materialInspectionPlan.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'INACTIVE' },
      }));
    });
  });

  describe('findIqcRecords / findIqc', () => {
    it('findIqc 记录不存在时抛 NotFoundException', async () => {
      const prisma: any = { inspectionRecord: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findIqc('missing')).rejects.toThrow(NotFoundException);
    });

    it('非 IQC 记录抛 NotFoundException', async () => {
      const prisma: any = { inspectionRecord: { findUnique: jest.fn().mockResolvedValue({ id: 'x', inspectionType: 'PROCESS' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.findIqc('x')).rejects.toThrow(NotFoundException);
    });

    it('findIqcRecords 富化关联对象', async () => {
      const prisma: any = {
        inspectionRecord: { findMany: jest.fn().mockResolvedValue([{ ...PENDING_RECORD, materialLotId: 'lot1' }]) },
        materialLot: { findMany: jest.fn().mockResolvedValue([{ id: 'lot1' }]) },
        purchaseOrder: { findMany: jest.fn().mockResolvedValue([]) },
        supplier: { findMany: jest.fn().mockResolvedValue([]) },
        user: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);
      const list = await svc.findIqcRecords('PENDING');
      expect(list[0].lot.id).toBe('lot1');
    });
  });

  describe('addItem / updateItem / deleteItem', () => {
    it('记录不存在时抛 NotFoundException', async () => {
      const prisma: any = { inspectionRecord: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.addItem('x', { itemName: '尺寸' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('已处理记录不能添加检查项', async () => {
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue({ ...PENDING_RECORD, result: 'PASSED' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addItem('iqc1', { itemName: '尺寸' }, 'u1')).rejects.toThrow('不能继续修改');
    });

    it('检查项名称为空抛 BadRequestException', async () => {
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue(PENDING_RECORD) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addItem('iqc1', { itemName: '' }, 'u1')).rejects.toThrow('不能为空');
    });

    it('新增检查项成功', async () => {
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue(PENDING_RECORD) },
        inspectionItemResult: { create: jest.fn().mockResolvedValue({ id: 'it2' }) },
      };
      const { svc } = makeService(prisma);
      await svc.addItem('iqc1', { itemName: '外观' }, 'u1');
      expect(prisma.inspectionItemResult.create).toHaveBeenCalled();
    });

    it('检查项不存在时抛 NotFoundException', async () => {
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue(PENDING_RECORD) },
        inspectionItemResult: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateItem('iqc1', 'missing', {}, 'u1')).rejects.toThrow(NotFoundException);
      await expect(svc.deleteItem('iqc1', 'missing', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('更新检查项成功', async () => {
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue(PENDING_RECORD) },
        inspectionItemResult: {
          findUnique: jest.fn().mockResolvedValue({ id: 'it1', inspectionRecordId: 'iqc1' }),
          update: jest.fn().mockResolvedValue({ id: 'it1' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updateItem('iqc1', 'it1', { result: 'PASSED' }, 'u1');
      expect(prisma.inspectionItemResult.update).toHaveBeenCalled();
    });

    it('删除检查项成功', async () => {
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue(PENDING_RECORD) },
        inspectionItemResult: {
          findUnique: jest.fn().mockResolvedValue({ id: 'it1', inspectionRecordId: 'iqc1' }),
          delete: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.deleteItem('iqc1', 'it1', 'u1');
      expect(result.success).toBe(true);
    });
  });

  describe('complete', () => {
    it('无效结论抛 BadRequestException', async () => {
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue(PENDING_RECORD) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.complete('iqc1', { result: 'BAD' }, 'u1')).rejects.toThrow('检验结论');
    });

    it('未关联材料批次抛 BadRequestException', async () => {
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue({ ...PENDING_RECORD, materialLotId: null }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.complete('iqc1', { result: 'PASSED' }, 'u1')).rejects.toThrow('未关联材料批次');
    });

    it('批次不在待检状态抛 BadRequestException', async () => {
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue(PENDING_RECORD) },
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'lot1', lotNo: 'L1', status: 'INSTOCK', quantity: 10,
            material: { code: 'M1', name: '材料', cocRequired: false },
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.complete('iqc1', { result: 'PASSED' }, 'u1')).rejects.toThrow('不在待检状态');
    });

    it('要求 CoC 但未校验时抛 BadRequestException', async () => {
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue(PENDING_RECORD) },
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'lot1', lotNo: 'L1', status: 'PENDING', quantity: 10,
            material: { code: 'M1', name: '材料', cocRequired: true },
          }),
        },
        materialCertificate: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.complete('iqc1', { result: 'PASSED' }, 'u1')).rejects.toThrow('CoC');
    });

    it('WAIVED 未填理由抛 BadRequestException', async () => {
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue(PENDING_RECORD) },
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'lot1', lotNo: 'L1', status: 'PENDING', quantity: 10,
            material: { code: 'M1', name: '材料', cocRequired: false },
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.complete('iqc1', { result: 'WAIVED' }, 'u1')).rejects.toThrow('必须填写理由');
    });

    it('PASSED 放行入库', async () => {
      const tx = makeTx();
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue(PENDING_RECORD) },
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'lot1', lotNo: 'L1', status: 'PENDING', quantity: 10,
            material: { code: 'M1', name: '材料', cocRequired: false },
          }),
          findMany: jest.fn().mockResolvedValue([]),
        },
        purchaseOrder: { findMany: jest.fn().mockResolvedValue([]) },
        supplier: { findMany: jest.fn().mockResolvedValue([]) },
        user: { findMany: jest.fn().mockResolvedValue([]) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);

      await svc.complete('iqc1', { result: 'PASSED' }, 'u1');
      expect(tx.materialLot.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'INSTOCK' }),
      }));
      expect(tx.nonconformance.create).not.toHaveBeenCalled();
    });

    it('FAILED 拒收并生成 NCR', async () => {
      const tx = makeTx();
      const record = {
        ...PENDING_RECORD,
        iqcItems: [{ id: 'it1', result: 'FAILED', itemName: '尺寸' }],
      };
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue(record) },
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'lot1', lotNo: 'L1', status: 'PENDING', quantity: 10,
            material: { code: 'M1', name: '材料', cocRequired: false },
          }),
          findMany: jest.fn().mockResolvedValue([]),
        },
        purchaseOrder: { findMany: jest.fn().mockResolvedValue([]) },
        supplier: { findMany: jest.fn().mockResolvedValue([]) },
        user: { findMany: jest.fn().mockResolvedValue([]) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc, numberingService } = makeService(prisma);

      await svc.complete('iqc1', { result: 'FAILED' }, 'u1');
      expect(numberingService.generateNcrNo).toHaveBeenCalled();
      expect(tx.materialLot.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'REJECTED' }),
      }));
      expect(tx.nonconformance.create).toHaveBeenCalled();
    });

    it('WAIVED 紧急放行并回填让步理由', async () => {
      const tx = makeTx();
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue(PENDING_RECORD) },
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'lot1', lotNo: 'L1', status: 'PENDING', quantity: 10,
            material: { code: 'M1', name: '材料', cocRequired: false },
          }),
          findMany: jest.fn().mockResolvedValue([]),
        },
        purchaseOrder: { findMany: jest.fn().mockResolvedValue([]) },
        supplier: { findMany: jest.fn().mockResolvedValue([]) },
        user: { findMany: jest.fn().mockResolvedValue([]) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);

      await svc.complete('iqc1', { result: 'WAIVED', waiveReason: '紧急订单' }, 'u1');
      expect(tx.inspectionRecord.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ iqcWaiveReason: '紧急订单' }),
      }));
      expect(tx.materialLot.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ urgentReleased: true }),
      }));
    });
  });
});
