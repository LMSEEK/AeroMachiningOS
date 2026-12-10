import { ConflictException, NotFoundException } from '@nestjs/common';
import { MaterialsService } from './materials.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const svc = new MaterialsService(prisma as any, auditService as any);
  return { svc, auditService };
}

function makeMaterial(overrides: any = {}) {
  return {
    id: 'm1',
    code: 'M1',
    name: '材料',
    materialType: 'RAW',
    specification: null,
    unit: 'kg',
    status: 'ACTIVE',
    cocRequired: false,
    ...overrides,
  };
}

describe('MaterialsService', () => {
  describe('create', () => {
    it('物料编码已存在抛 ConflictException', async () => {
      const prisma: any = { material: { findUnique: jest.fn().mockResolvedValue({ id: 'x' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ code: 'M1', name: '材料', materialType: 'RAW', unit: 'kg' }, 'u1')).rejects.toThrow(ConflictException);
    });

    it('创建成功', async () => {
      const prisma: any = {
        material: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'm1' }),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.create({ code: 'M1', name: '材料', materialType: 'RAW', unit: 'kg' }, 'u1');
      expect(result.id).toBe('m1');
    });
  });

  describe('findAll / findOne / findByCode', () => {
    it('物料不存在抛 NotFoundException', async () => {
      const prisma: any = { material: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('x')).rejects.toThrow(NotFoundException);
      await expect(svc.findByCode('x')).rejects.toThrow(NotFoundException);
    });

    it('带状态过滤查询', async () => {
      const prisma: any = { material: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findAll('ACTIVE');
      expect(prisma.material.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'ACTIVE' } }));
    });
  });

  describe('update', () => {
    it('物料不存在抛 NotFoundException', async () => {
      const prisma: any = { material: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('x', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('更新成功', async () => {
      const prisma: any = {
        material: {
          findUnique: jest.fn().mockResolvedValue(makeMaterial()),
          update: jest.fn().mockResolvedValue(makeMaterial()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('m1', { name: '新名称' }, 'u1');
      expect(prisma.material.update).toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('物料不存在抛 NotFoundException', async () => {
      const prisma: any = { material: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.delete('x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('禁用成功', async () => {
      const prisma: any = {
        material: {
          findUnique: jest.fn().mockResolvedValue(makeMaterial()),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      await svc.delete('m1', 'u1');
      expect(prisma.material.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'INACTIVE' },
      }));
    });
  });
});
