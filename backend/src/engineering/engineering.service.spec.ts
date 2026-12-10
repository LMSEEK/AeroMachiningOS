import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EngineeringService } from './engineering.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = { generateRoutingNo: jest.fn().mockResolvedValue('RT-202601-0001') };
  const supplierApprovalService = { assertApprovalUsable: jest.fn().mockResolvedValue(undefined) };
  const svc = new EngineeringService(
    prisma as any,
    auditService as any,
    numberingService as any,
    supplierApprovalService as any,
  );
  return { svc, auditService, numberingService, supplierApprovalService };
}

/** 标准可发布的工序 */
function makeOp(overrides: any = {}) {
  return {
    id: 'op1',
    operationNo: 'OP10',
    name: '车',
    sequenceNo: 1,
    workCenter: 'WC1',
    standardHours: 1,
    isKeyOperation: false,
    inspectionRequired: false,
    isSpecialProcess: false,
    specialProcessType: null,
    processApprovalNo: null,
    specialProcessApprovalId: null,
    outsourcingSupplierId: null,
    ...overrides,
  };
}

describe('EngineeringService', () => {
  describe('文档管理', () => {
    it('创建文档成功', async () => {
      const prisma: any = {
        engineeringDocument: { create: jest.fn().mockResolvedValue({ id: 'd1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createDocument({ documentNo: 'D-1', name: '图纸', type: 'DRAWING', filePath: '/f', version: 'A' }, 'u1');
      expect(result.id).toBe('d1');
    });

    it('findDocument 不存在抛 NotFoundException', async () => {
      const prisma: any = { engineeringDocument: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findDocument('missing')).rejects.toThrow(NotFoundException);
    });

    it('更新文档成功', async () => {
      const prisma: any = {
        engineeringDocument: {
          findUnique: jest.fn().mockResolvedValue({ id: 'd1' }),
          update: jest.fn().mockResolvedValue({ id: 'd1' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updateDocument('d1', { name: '新名' }, 'u1');
      expect(prisma.engineeringDocument.update).toHaveBeenCalled();
    });

    it('发布文档成功', async () => {
      const prisma: any = {
        engineeringDocument: {
          findUnique: jest.fn().mockResolvedValue({ id: 'd1', status: 'DRAFT' }),
          update: jest.fn().mockResolvedValue({ id: 'd1', status: 'RELEASED' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.releaseDocument('d1', 'u1');
      expect(prisma.engineeringDocument.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'RELEASED' },
      }));
    });
  });

  describe('BOM 管理', () => {
    it('子装配件缺 childProductId 抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createProductBom('p1', { componentType: 'SUB_ASSEMBLY', quantity: 1, unit: 'pcs' }, 'u1')).rejects.toThrow('childProductId');
    });

    it('原材料缺 materialId 抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createProductBom('p1', { componentType: 'MATERIAL', quantity: 1, unit: 'kg' }, 'u1')).rejects.toThrow('materialId');
    });

    it('创建 BOM 成功', async () => {
      const prisma: any = {
        productBOM: { create: jest.fn().mockResolvedValue({ id: 'bom1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createProductBom('p1', { materialId: 'm1', quantity: 2, unit: 'kg' }, 'u1');
      expect(result.id).toBe('bom1');
    });

    it('更新 BOM 不存在抛 NotFoundException', async () => {
      const prisma: any = { productBOM: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.updateProductBom('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('删除 BOM 成功', async () => {
      const prisma: any = {
        productBOM: {
          findUnique: jest.fn().mockResolvedValue({ id: 'bom1' }),
          delete: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.deleteProductBom('bom1', 'u1');
      expect(result.success).toBe(true);
    });
  });

  describe('工艺路线管理', () => {
    it('createRouting 产品版本不存在抛 NotFoundException', async () => {
      const prisma: any = { productRevision: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createRouting({ productRevisionId: 'rev1' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('createRouting 成功', async () => {
      const prisma: any = {
        productRevision: { findUnique: jest.fn().mockResolvedValue({ id: 'rev1' }) },
        routing: { create: jest.fn().mockResolvedValue({ id: 'rt1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createRouting({ productRevisionId: 'rev1' }, 'u1');
      expect(result.id).toBe('rt1');
    });

    it('getRouting 不存在抛 NotFoundException', async () => {
      const prisma: any = { routing: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.getRouting('missing')).rejects.toThrow(NotFoundException);
    });

    it('releaseRouting 非草稿状态抛 BadRequestException', async () => {
      const prisma: any = {
        routing: { findUnique: jest.fn().mockResolvedValue({ id: 'rt1', status: 'RELEASED', operations: [] }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseRouting('rt1', 'u1')).rejects.toThrow('仅草稿');
    });

    it('releaseRouting 无工序抛 BadRequestException', async () => {
      const prisma: any = {
        routing: { findUnique: jest.fn().mockResolvedValue({ id: 'rt1', status: 'DRAFT', operations: [] }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseRouting('rt1', 'u1')).rejects.toThrow('至少需要一道工序');
    });

    it('releaseRouting 工序未设工作中心抛 BadRequestException', async () => {
      const prisma: any = {
        routing: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rt1', status: 'DRAFT', productRevisionId: 'rev1',
            operations: [makeOp({ workCenter: '' })],
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseRouting('rt1', 'u1')).rejects.toThrow('未设置工作中心');
    });

    it('releaseRouting 标准工时不合法抛 BadRequestException', async () => {
      const prisma: any = {
        routing: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rt1', status: 'DRAFT', productRevisionId: 'rev1',
            operations: [makeOp({ standardHours: 0 })],
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseRouting('rt1', 'u1')).rejects.toThrow('标准工时');
    });

    it('releaseRouting 特殊过程缺类型抛 BadRequestException', async () => {
      const prisma: any = {
        routing: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rt1', status: 'DRAFT', productRevisionId: 'rev1',
            operations: [makeOp({ isSpecialProcess: true, specialProcessType: null })],
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseRouting('rt1', 'u1')).rejects.toThrow('特殊过程类型');
    });

    it('releaseRouting 关键特性未关联工序抛 BadRequestException', async () => {
      const prisma: any = {
        routing: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rt1', status: 'DRAFT', productRevisionId: 'rev1', operations: [makeOp()],
          }),
        },
        productCharacteristic: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'c1', characteristicNo: 'KC-01', category: 'CRITICAL', operationNo: null },
          ]),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseRouting('rt1', 'u1')).rejects.toThrow('未关联工序');
    });

    it('releaseRouting 成功并作废旧路线', async () => {
      const tx = {
        routing: {
          findMany: jest.fn().mockResolvedValue([{ id: 'old', routingNo: 'RT-OLD' }]),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const routing = {
        id: 'rt1', status: 'DRAFT', productRevisionId: 'rev1',
        operations: [makeOp({ isSpecialProcess: true, specialProcessType: 'HT', processApprovalNo: 'P-1', specialProcessApprovalId: 'spa1' })],
      };
      const prisma: any = {
        routing: {
          findUnique: jest.fn().mockResolvedValue(routing),
        },
        productCharacteristic: { findMany: jest.fn().mockResolvedValue([]) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc, supplierApprovalService } = makeService(prisma);

      await svc.releaseRouting('rt1', 'u1');
      expect(supplierApprovalService.assertApprovalUsable).toHaveBeenCalled();
      expect(tx.routing.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'RELEASED' }),
      }));
    });
  });

  describe('工序管理', () => {
    it('createOperation 重复工序号抛 BadRequestException', async () => {
      const prisma: any = {
        routing: { findUnique: jest.fn().mockResolvedValue({ id: 'rt1', status: 'DRAFT' }) },
        operation: { findFirst: jest.fn().mockResolvedValue({ id: 'op1' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.createOperation({ routingId: 'rt1', operationNo: 'OP10', name: '车', sequenceNo: 1 }, 'u1')).rejects.toThrow('已存在');
    });

    it('createOperation 成功', async () => {
      const prisma: any = {
        routing: { findUnique: jest.fn().mockResolvedValue({ id: 'rt1', status: 'DRAFT' }) },
        operation: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'op1' }),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createOperation({ routingId: 'rt1', operationNo: 'OP10', name: '车', sequenceNo: 1 }, 'u1');
      expect(result.id).toBe('op1');
    });

    it('getOperation 不存在抛 NotFoundException', async () => {
      const prisma: any = { operation: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.getOperation('missing')).rejects.toThrow(NotFoundException);
    });

    it('updateOperation 成功', async () => {
      const prisma: any = {
        operation: {
          findUnique: jest.fn().mockResolvedValue({ id: 'op1', routingId: 'rt1', operationNo: 'OP10' }),
          update: jest.fn().mockResolvedValue({ id: 'op1' }),
        },
        routing: { findUnique: jest.fn().mockResolvedValue({ id: 'rt1', status: 'DRAFT' }) },
      };
      const { svc } = makeService(prisma);
      await svc.updateOperation('op1', { name: '铣' }, 'u1');
      expect(prisma.operation.update).toHaveBeenCalled();
    });

    it('deleteOperation 成功', async () => {
      const prisma: any = {
        operation: {
          findUnique: jest.fn().mockResolvedValue({ id: 'op1', routingId: 'rt1', operationNo: 'OP10' }),
          delete: jest.fn().mockResolvedValue({}),
        },
        routing: { findUnique: jest.fn().mockResolvedValue({ id: 'rt1', status: 'DRAFT' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.deleteOperation('op1', 'u1');
      expect(result.success).toBe(true);
    });
  });

  describe('特性管理', () => {
    it('createCharacteristic 缺必填字段抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createCharacteristic({ productRevisionId: '', characteristicNo: '', name: '', requirement: 'r' }, 'u1')).rejects.toThrow('必填');
    });

    it('createCharacteristic 缺规范抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createCharacteristic({ productRevisionId: 'rev1', characteristicNo: 'KC-01', name: '孔径', requirement: ' ' }, 'u1')).rejects.toThrow('必填');
    });

    it('createCharacteristic 非法数据类型抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createCharacteristic({
        productRevisionId: 'rev1', characteristicNo: 'KC-01', name: '孔径', requirement: '10±1', dataType: 'BAD',
      }, 'u1')).rejects.toThrow('数据类型');
    });

    it('createCharacteristic 公差下限不小于上限抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createCharacteristic({
        productRevisionId: 'rev1', characteristicNo: 'KC-01', name: '孔径', requirement: '10±1', lowerLimit: 10, upperLimit: 10,
      }, 'u1')).rejects.toThrow('公差下限');
    });

    it('createCharacteristic 名义值越界抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createCharacteristic({
        productRevisionId: 'rev1', characteristicNo: 'KC-01', name: '孔径', requirement: '10±1', nominalValue: 20, lowerLimit: 9, upperLimit: 11,
      }, 'u1')).rejects.toThrow('名义值');
    });

    it('createCharacteristic 成功', async () => {
      const prisma: any = {
        productRevision: { findUnique: jest.fn().mockResolvedValue({ id: 'rev1' }) },
        productCharacteristic: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'c1' }),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createCharacteristic({
        productRevisionId: 'rev1', characteristicNo: 'KC-01', name: '孔径', requirement: '10±1',
      }, 'u1');
      expect(result.id).toBe('c1');
    });

    it('updateCharacteristic 不存在抛 NotFoundException', async () => {
      const prisma: any = { productCharacteristic: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.updateCharacteristic('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('deleteCharacteristic 成功', async () => {
      const prisma: any = {
        productCharacteristic: {
          findUnique: jest.fn().mockResolvedValue({ id: 'c1' }),
          delete: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.deleteCharacteristic('c1', 'u1');
      expect(result.success).toBe(true);
    });
  });

  describe('getCharacteristicsByWorkOrder', () => {
    it('工单不存在抛 NotFoundException', async () => {
      const prisma: any = { workOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.getCharacteristicsByWorkOrder('missing')).rejects.toThrow(NotFoundException);
    });

    it('无产品版本时返回空数组', async () => {
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'wo1', productionOrderId: null }) },
      };
      const { svc } = makeService(prisma);
      expect(await svc.getCharacteristicsByWorkOrder('wo1')).toEqual([]);
    });

    it('按工单工序返回特性', async () => {
      const prisma: any = {
        workOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'wo1', productionOrderId: 'po1', operationNo: 'OP20' }),
        },
        productionOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'po1', productRevisionId: 'rev1' }) },
        productCharacteristic: {
          findMany: jest.fn().mockResolvedValue([{ id: 'c1', gaugeId: null }]),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.getCharacteristicsByWorkOrder('wo1');
      expect(result[0].id).toBe('c1');
    });
  });

  describe('补充分支覆盖', () => {
    it('releaseRouting 关键工序未设检验抛 BadRequestException', async () => {
      const prisma: any = {
        routing: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rt1', status: 'DRAFT', productRevisionId: 'rev1',
            operations: [makeOp({ isKeyOperation: true, inspectionRequired: false })],
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseRouting('rt1', 'u1')).rejects.toThrow('必须设置为需检验');
    });

    it('releaseRouting 特殊过程缺批准号抛 BadRequestException', async () => {
      const prisma: any = {
        routing: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rt1', status: 'DRAFT', productRevisionId: 'rev1',
            operations: [makeOp({ isSpecialProcess: true, specialProcessType: 'HT', processApprovalNo: null })],
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseRouting('rt1', 'u1')).rejects.toThrow('过程批准号');
    });

    it('releaseRouting 指定外协供应商但无结构化批准抛 BadRequestException', async () => {
      const prisma: any = {
        routing: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rt1', status: 'DRAFT', productRevisionId: 'rev1',
            operations: [makeOp({
              isSpecialProcess: true, specialProcessType: 'HT', processApprovalNo: 'P-1',
              specialProcessApprovalId: null, outsourcingSupplierId: 'sup1',
            })],
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseRouting('rt1', 'u1')).rejects.toThrow('必须关联有效的结构化过程批准记录');
    });

    it('releaseRouting 工序号重复抛 BadRequestException', async () => {
      const prisma: any = {
        routing: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rt1', status: 'DRAFT', productRevisionId: 'rev1',
            operations: [makeOp(), makeOp({ id: 'op2', sequenceNo: 2 })],
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseRouting('rt1', 'u1')).rejects.toThrow('工序号 OP10 重复');
    });

    it('releaseRouting 关键特性所在工序不存在抛 BadRequestException', async () => {
      const prisma: any = {
        routing: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rt1', status: 'DRAFT', productRevisionId: 'rev1', operations: [makeOp()],
          }),
        },
        productCharacteristic: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'c1', characteristicNo: 'KC-01', category: 'KEY', operationNo: 'OP99' },
          ]),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseRouting('rt1', 'u1')).rejects.toThrow('不存在');
    });

    it('releaseRouting 关键特性所在工序未设检验抛 BadRequestException', async () => {
      const prisma: any = {
        routing: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rt1', status: 'DRAFT', productRevisionId: 'rev1',
            operations: [makeOp({ inspectionRequired: false })],
          }),
        },
        productCharacteristic: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'c1', characteristicNo: 'KC-01', category: 'KEY', operationNo: 'OP10' },
          ]),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseRouting('rt1', 'u1')).rejects.toThrow('必须设置为需检验');
    });

    it('createCharacteristic 样本量非正整数抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createCharacteristic({
        productRevisionId: 'rev1', characteristicNo: 'KC-01', name: '孔径', requirement: '10±1', sampleSize: 0,
      }, 'u1')).rejects.toThrow('样本量');
    });

    it('createCharacteristic 名义值低于下限抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createCharacteristic({
        productRevisionId: 'rev1', characteristicNo: 'KC-01', name: '孔径', requirement: '10±1',
        nominalValue: 8, lowerLimit: 9, upperLimit: 11,
      }, 'u1')).rejects.toThrow('名义值');
    });

    it('getCharacteristics 附带量具信息', async () => {
      const prisma: any = {
        productCharacteristic: {
          findMany: jest.fn().mockResolvedValue([{ id: 'c1', gaugeId: 'g1' }]),
        },
        gauge: { findMany: jest.fn().mockResolvedValue([{ id: 'g1', gaugeNo: 'G-1' }]) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.getCharacteristics('rev1');
      expect(result[0].gauge.id).toBe('g1');
    });

    it('updateCharacteristic 切换编号时重复抛 BadRequestException', async () => {
      const prisma: any = {
        productCharacteristic: {
          findUnique: jest.fn().mockResolvedValue({ id: 'c1', productRevisionId: 'rev1', characteristicNo: 'KC-01' }),
          findFirst: jest.fn().mockResolvedValue({ id: 'c2' }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateCharacteristic('c1', { characteristicNo: 'KC-02' }, 'u1')).rejects.toThrow('已存在');
    });

    it('updateOperation 切换工序号时重复抛 BadRequestException', async () => {
      const prisma: any = {
        operation: {
          findUnique: jest.fn().mockResolvedValue({ id: 'op1', routingId: 'rt1', operationNo: 'OP10' }),
          findFirst: jest.fn().mockResolvedValue({ id: 'op2' }),
        },
        routing: { findUnique: jest.fn().mockResolvedValue({ id: 'rt1', status: 'DRAFT' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateOperation('op1', { operationNo: 'OP20' }, 'u1')).rejects.toThrow('已存在');
    });
  });
});
