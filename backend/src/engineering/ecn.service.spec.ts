import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EcnService } from './ecn.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = {
    generateEcnNo: jest.fn().mockResolvedValue('ECN-20260101-001'),
    generateRoutingNo: jest.fn().mockResolvedValue('RT-202601-0001'),
  };
  const svc = new EcnService(prisma as any, auditService as any, numberingService as any);
  return { svc, auditService, numberingService };
}

/** enrich 所需的空查询 mock */
function enrichMocks() {
  return {
    product: { findMany: jest.fn().mockResolvedValue([]) },
    productRevision: { findMany: jest.fn().mockResolvedValue([]) },
    routing: { findMany: jest.fn().mockResolvedValue([]) },
    engineeringDocument: { findMany: jest.fn().mockResolvedValue([]) },
    user: { findMany: jest.fn().mockResolvedValue([]) },
  };
}

const CHANGE = { id: 'ecn1', status: 'DRAFT', changeType: 'DESIGN', items: [] };

describe('EcnService', () => {
  describe('findAll', () => {
    it('按 status 和 productId 过滤', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const prisma: any = { engineeringChange: { findMany }, ...enrichMocks() };
      const { svc } = makeService(prisma);
      await svc.findAll('DRAFT', 'p1');
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { status: 'DRAFT', productId: 'p1' },
      }));
    });

    it('只传 status 过滤', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const prisma: any = { engineeringChange: { findMany }, ...enrichMocks() };
      const { svc } = makeService(prisma);
      await svc.findAll('APPROVED');
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { status: 'APPROVED' },
      }));
    });
  });

  describe('create', () => {
    it('无效变更类型抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.create({ title: 't', changeType: 'BAD', description: 'd' }, 'u1')).rejects.toThrow('变更类型');
    });

    it('产品版本不存在时抛 NotFoundException', async () => {
      const prisma: any = {
        productRevision: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.create({ title: 't', description: 'd', productRevisionId: 'rev1' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('创建 ECN 成功', async () => {
      const change = { id: 'ecn1', status: 'DRAFT', items: [] };
      const prisma: any = {
        engineeringChange: {
          create: jest.fn().mockResolvedValue(change),
          findUnique: jest.fn().mockResolvedValue(change),
        },
        ...enrichMocks(),
      };
      const { svc } = makeService(prisma);
      const result = await svc.create({ title: 't', description: 'd' }, 'u1');
      expect(result.id).toBe('ecn1');
    });
  });

  describe('findOne / update', () => {
    it('findOne 记录不存在时抛 NotFoundException', async () => {
      const prisma: any = { engineeringChange: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('missing')).rejects.toThrow(NotFoundException);
    });

    it('非草稿状态抛 BadRequestException', async () => {
      const prisma: any = {
        engineeringChange: { findUnique: jest.fn().mockResolvedValue({ id: 'ecn1', status: 'APPROVED' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.update('ecn1', {}, 'u1')).rejects.toThrow('仅草稿或驳回');
    });

    it('更新成功', async () => {
      const change = { id: 'ecn1', status: 'DRAFT', productId: null, productRevisionId: null, items: [] };
      const prisma: any = {
        engineeringChange: {
          findUnique: jest.fn().mockResolvedValue(change),
          update: jest.fn().mockResolvedValue(change),
        },
        ...enrichMocks(),
      };
      const { svc } = makeService(prisma);
      await svc.update('ecn1', { title: 'new' }, 'u1');
      expect(prisma.engineeringChange.update).toHaveBeenCalled();
    });
  });

  describe('addItem / updateItem / deleteItem', () => {
    it('变更对象为空抛 BadRequestException', async () => {
      const prisma: any = {
        engineeringChange: { findUnique: jest.fn().mockResolvedValue(CHANGE) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addItem('ecn1', { targetName: '' }, 'u1')).rejects.toThrow('不能为空');
    });

    it('新增明细成功', async () => {
      const prisma: any = {
        engineeringChange: { findUnique: jest.fn().mockResolvedValue(CHANGE) },
        engineeringChangeItem: { create: jest.fn().mockResolvedValue({ id: 'it1' }) },
      };
      const { svc } = makeService(prisma);
      await svc.addItem('ecn1', { targetName: '图纸' }, 'u1');
      expect(prisma.engineeringChangeItem.create).toHaveBeenCalled();
    });

    it('明细不存在时抛 NotFoundException', async () => {
      const prisma: any = {
        engineeringChange: { findUnique: jest.fn().mockResolvedValue(CHANGE) },
        engineeringChangeItem: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateItem('ecn1', 'missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('删除明细成功', async () => {
      const prisma: any = {
        engineeringChange: { findUnique: jest.fn().mockResolvedValue(CHANGE) },
        engineeringChangeItem: {
          findUnique: jest.fn().mockResolvedValue({ id: 'it1', changeId: 'ecn1' }),
          delete: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.deleteItem('ecn1', 'it1', 'u1');
      expect(result.success).toBe(true);
    });
  });

  describe('submit', () => {
    it('无变更明细抛 BadRequestException', async () => {
      const prisma: any = {
        engineeringChange: { findUnique: jest.fn().mockResolvedValue({ id: 'ecn1', status: 'DRAFT', items: [] }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.submit('ecn1', 'u1')).rejects.toThrow('至少需要一条变更明细');
    });

    it('未填变更原因抛 BadRequestException', async () => {
      const prisma: any = {
        engineeringChange: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'ecn1', status: 'DRAFT', items: [{ id: 'it1' }], reason: null, impactAssessment: 'a', changeType: 'MATERIAL',
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.submit('ecn1', 'u1')).rejects.toThrow('必须填写变更原因');
    });

    it('未填影响分析抛 BadRequestException', async () => {
      const prisma: any = {
        engineeringChange: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'ecn1', status: 'DRAFT', items: [{ id: 'it1' }], reason: 'r', impactAssessment: null, changeType: 'MATERIAL',
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.submit('ecn1', 'u1')).rejects.toThrow('影响分析');
    });

    it('设计变更未关联产品版本抛 BadRequestException', async () => {
      const prisma: any = {
        engineeringChange: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'ecn1', status: 'DRAFT', items: [{ id: 'it1' }], reason: 'r', impactAssessment: 'a',
            changeType: 'DESIGN', productRevisionId: null,
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.submit('ecn1', 'u1')).rejects.toThrow('必须关联产品版本');
    });

    it('工艺变更未关联路线抛 BadRequestException', async () => {
      const prisma: any = {
        engineeringChange: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'ecn1', status: 'DRAFT', items: [{ id: 'it1' }], reason: 'r', impactAssessment: 'a',
            changeType: 'PROCESS', routingId: null,
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.submit('ecn1', 'u1')).rejects.toThrow('必须关联工艺路线');
    });

    it('文档变更未关联文档抛 BadRequestException', async () => {
      const prisma: any = {
        engineeringChange: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'ecn1', status: 'DRAFT', items: [{ id: 'it1' }], reason: 'r', impactAssessment: 'a',
            changeType: 'DOCUMENT', documentId: null,
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.submit('ecn1', 'u1')).rejects.toThrow('必须关联工程文档');
    });

    it('提交成功', async () => {
      const change = {
        id: 'ecn1', status: 'DRAFT', items: [{ id: 'it1' }], reason: 'r', impactAssessment: 'a',
        changeType: 'MATERIAL', productRevisionId: null, routingId: null, documentId: null,
      };
      const prisma: any = {
        engineeringChange: {
          findUnique: jest.fn().mockResolvedValue(change),
          update: jest.fn().mockResolvedValue(change),
        },
        ...enrichMocks(),
      };
      const { svc } = makeService(prisma);
      await svc.submit('ecn1', 'u1');
      expect(prisma.engineeringChange.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'SUBMITTED' }),
      }));
    });
  });

  describe('update 产品版本变更', () => {
    it('切换产品版本时产品版本不存在抛 NotFoundException', async () => {
      const change = { id: 'ecn1', status: 'DRAFT', productId: null, productRevisionId: 'rev1', items: [] };
      const prisma: any = {
        engineeringChange: { findUnique: jest.fn().mockResolvedValue(change) },
        productRevision: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.update('ecn1', { productRevisionId: 'rev2' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('切换产品版本成功', async () => {
      const change = { id: 'ecn1', status: 'DRAFT', productId: 'p1', productRevisionId: 'rev1', items: [] };
      const prisma2: any = {
        engineeringChange: {
          findUnique: jest.fn().mockResolvedValue(change),
          update: jest.fn().mockResolvedValue(change),
        },
        productRevision: {
          findUnique: jest.fn().mockResolvedValue({ id: 'rev2', productId: 'p2' }),
          findMany: jest.fn().mockResolvedValue([]),
        },
        product: { findMany: jest.fn().mockResolvedValue([]) },
        routing: { findMany: jest.fn().mockResolvedValue([]) },
        engineeringDocument: { findMany: jest.fn().mockResolvedValue([]) },
        user: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma2);
      await svc.update('ecn1', { productRevisionId: 'rev2' }, 'u1');
      expect(prisma2.engineeringChange.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ productId: 'p2' }),
      }));
    });
  });

  describe('approve / reject', () => {
    it('非已提交状态抛 BadRequestException', async () => {
      const prisma: any = {
        engineeringChange: { findUnique: jest.fn().mockResolvedValue({ id: 'ecn1', status: 'DRAFT' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.approve('ecn1', 'u1')).rejects.toThrow('仅已提交');
      await expect(svc.reject('ecn1', 'r', 'u1')).rejects.toThrow('仅已提交');
    });

    it('驳回未填原因抛 BadRequestException', async () => {
      const prisma: any = {
        engineeringChange: { findUnique: jest.fn().mockResolvedValue({ id: 'ecn1', status: 'SUBMITTED' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.reject('ecn1', ' ', 'u1')).rejects.toThrow('必须填写原因');
    });

    it('批准成功', async () => {
      const change = { id: 'ecn1', status: 'SUBMITTED', items: [] };
      const prisma: any = {
        engineeringChange: {
          findUnique: jest.fn().mockResolvedValue(change),
          update: jest.fn().mockResolvedValue(change),
        },
        ...enrichMocks(),
      };
      const { svc } = makeService(prisma);
      await svc.approve('ecn1', 'u1');
      expect(prisma.engineeringChange.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'APPROVED' }),
      }));
    });

    it('驳回成功', async () => {
      const change = { id: 'ecn1', status: 'SUBMITTED', items: [] };
      const prisma: any = {
        engineeringChange: {
          findUnique: jest.fn().mockResolvedValue(change),
          update: jest.fn().mockResolvedValue(change),
        },
        ...enrichMocks(),
      };
      const { svc } = makeService(prisma);
      await svc.reject('ecn1', '资料不全', 'u1');
      expect(prisma.engineeringChange.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'REJECTED' }),
      }));
    });
  });

  describe('implement', () => {
    it('非已批准状态抛 BadRequestException', async () => {
      const prisma: any = {
        engineeringChange: { findUnique: jest.fn().mockResolvedValue({ id: 'ecn1', status: 'SUBMITTED' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.implement('ecn1', {}, 'u1')).rejects.toThrow('仅已批准');
    });

    it('设计变更实施时克隆版本与路线', async () => {
      const change = {
        id: 'ecn1', status: 'APPROVED', changeType: 'DESIGN', productRevisionId: 'rev1', ecnNo: 'ECN-001',
      };
      const revision = {
        id: 'rev1', productId: 'p1', revisionNo: 'A',
        routings: [{ id: 'rt1', revision: 'A', status: 'ACTIVE', operations: [] }],
        characteristics: [
          { id: 'c1', characteristicNo: 'KC-01', name: '孔径', type: null, category: 'CRITICAL', requirement: null, inspectionMethod: null, samplePlan: null, source: null, operationNo: 'OP20' },
        ],
      };
      const prisma: any = {
        engineeringChange: {
          findUnique: jest.fn().mockResolvedValue(change),
          update: jest.fn().mockResolvedValue({ ...change, status: 'IMPLEMENTED' }),
        },
        productRevision: {
          findUnique: jest.fn().mockResolvedValue(revision),
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'rev2' }),
          update: jest.fn().mockResolvedValue({}),
          findMany: jest.fn().mockResolvedValue([]),
        },
        productCharacteristic: { createMany: jest.fn().mockResolvedValue({}) },
        routing: {
          create: jest.fn().mockResolvedValue({ id: 'rt2' }),
          findMany: jest.fn().mockResolvedValue([]),
        },
        operation: { createMany: jest.fn().mockResolvedValue({}) },
        product: { findMany: jest.fn().mockResolvedValue([]) },
        engineeringDocument: { findMany: jest.fn().mockResolvedValue([]) },
        user: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);

      await svc.implement('ecn1', {}, 'u1');
      expect(prisma.productRevision.create).toHaveBeenCalled();
      expect(prisma.productCharacteristic.createMany).toHaveBeenCalled();
      expect(prisma.routing.create).toHaveBeenCalled();
      expect(prisma.productRevision.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'SUPERSEDED' },
      }));
    });

    it('工艺变更实施时克隆路线', async () => {
      const change = { id: 'ecn1', status: 'APPROVED', changeType: 'PROCESS', routingId: 'rt1', ecnNo: 'ECN-001' };
      const routing = { id: 'rt1', productRevisionId: 'rev1', revision: 'A', operations: [] };
      const prisma: any = {
        engineeringChange: {
          findUnique: jest.fn().mockResolvedValue(change),
          update: jest.fn().mockResolvedValue({ ...change, status: 'IMPLEMENTED' }),
        },
        routing: {
          findUnique: jest.fn().mockResolvedValue(routing),
          create: jest.fn().mockResolvedValue({ id: 'rt2' }),
          update: jest.fn().mockResolvedValue({}),
          findMany: jest.fn().mockResolvedValue([]),
        },
        operation: { createMany: jest.fn().mockResolvedValue({}) },
        product: { findMany: jest.fn().mockResolvedValue([]) },
        productRevision: { findMany: jest.fn().mockResolvedValue([]) },
        engineeringDocument: { findMany: jest.fn().mockResolvedValue([]) },
        user: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);

      await svc.implement('ecn1', {}, 'u1');
      expect(prisma.routing.create).toHaveBeenCalled();
      expect(prisma.routing.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'SUPERSEDED' },
      }));
    });
  });

  describe('close', () => {
    it('非已实施状态抛 BadRequestException', async () => {
      const prisma: any = {
        engineeringChange: { findUnique: jest.fn().mockResolvedValue({ id: 'ecn1', status: 'APPROVED' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.close('ecn1', undefined, 'u1')).rejects.toThrow('仅已实施');
    });

    it('关闭成功', async () => {
      const change = { id: 'ecn1', status: 'IMPLEMENTED', items: [], remarks: null };
      const prisma: any = {
        engineeringChange: {
          findUnique: jest.fn().mockResolvedValue(change),
          update: jest.fn().mockResolvedValue({ ...change, status: 'CLOSED' }),
        },
        ...enrichMocks(),
      };
      const { svc } = makeService(prisma);
      await svc.close('ecn1', '完成', 'u1');
      expect(prisma.engineeringChange.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'CLOSED' }),
      }));
    });
  });
});
