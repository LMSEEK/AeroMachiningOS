import { ConflictException, NotFoundException } from '@nestjs/common';
import { ProductsService } from './products.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const svc = new ProductsService(prisma as any, auditService as any);
  return { svc, auditService };
}

function makeProduct(overrides: any = {}) {
  return {
    id: 'p1',
    code: 'P1',
    name: '产品',
    description: null,
    status: 'ACTIVE',
    faiRequired: false,
    isSerialized: false,
    ...overrides,
  };
}

describe('ProductsService', () => {
  describe('create', () => {
    it('产品编码已存在抛 ConflictException', async () => {
      const prisma: any = { product: { findUnique: jest.fn().mockResolvedValue({ id: 'x' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ code: 'P1', name: '产品' }, 'u1')).rejects.toThrow(ConflictException);
    });

    it('创建成功', async () => {
      const prisma: any = {
        product: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'p1' }),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.create({ code: 'P1', name: '产品' }, 'u1');
      expect(result.id).toBe('p1');
    });
  });

  describe('findAll / findOne / findByCode', () => {
    it('产品不存在抛 NotFoundException', async () => {
      const prisma: any = { product: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('x')).rejects.toThrow(NotFoundException);
      await expect(svc.findByCode('x')).rejects.toThrow(NotFoundException);
    });

    it('带状态过滤查询', async () => {
      const prisma: any = { product: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findAll('ACTIVE');
      expect(prisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'ACTIVE' } }));
    });
  });

  describe('update', () => {
    it('产品不存在抛 NotFoundException', async () => {
      const prisma: any = { product: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('x', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('更新成功', async () => {
      const prisma: any = {
        product: {
          findUnique: jest.fn().mockResolvedValue(makeProduct()),
          update: jest.fn().mockResolvedValue(makeProduct()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('p1', { name: '新名称' }, 'u1');
      expect(prisma.product.update).toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('产品不存在抛 NotFoundException', async () => {
      const prisma: any = { product: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.delete('x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('禁用成功', async () => {
      const prisma: any = {
        product: {
          findUnique: jest.fn().mockResolvedValue(makeProduct()),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      await svc.delete('p1', 'u1');
      expect(prisma.product.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'INACTIVE' },
      }));
    });
  });

  describe('createRevision', () => {
    it('产品不存在抛 NotFoundException', async () => {
      const prisma: any = { product: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createRevision({ productId: 'x', revisionNo: 'A' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('创建版本成功', async () => {
      const prisma: any = {
        product: { findUnique: jest.fn().mockResolvedValue({ id: 'p1' }) },
        productRevision: { create: jest.fn().mockResolvedValue({ id: 'pr1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createRevision({ productId: 'p1', revisionNo: 'A' }, 'u1');
      expect(result.id).toBe('pr1');
    });
  });

  describe('findRevisions / updateRevision', () => {
    it('返回版本列表', async () => {
      const prisma: any = { productRevision: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findRevisions('p1');
      expect(prisma.productRevision.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { productId: 'p1' } }));
    });

    it('版本不存在抛 NotFoundException', async () => {
      const prisma: any = { productRevision: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.updateRevision('x', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('更新版本成功', async () => {
      const revision = { id: 'pr1', revisionNo: 'A', description: null, effectiveAt: null };
      const prisma: any = {
        productRevision: {
          findUnique: jest.fn().mockResolvedValue(revision),
          update: jest.fn().mockResolvedValue(revision),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updateRevision('pr1', { description: 'd' }, 'u1');
      expect(prisma.productRevision.update).toHaveBeenCalled();
    });
  });
});
