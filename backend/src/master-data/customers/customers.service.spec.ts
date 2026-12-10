import { ConflictException, NotFoundException } from '@nestjs/common';
import { CustomersService } from './customers.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const svc = new CustomersService(prisma as any, auditService as any);
  return { svc, auditService };
}

function makeCustomer(overrides: any = {}) {
  return {
    id: 'c1',
    code: 'C1',
    name: '客户',
    contactName: null,
    phone: null,
    email: null,
    address: null,
    status: 'ACTIVE',
    ...overrides,
  };
}

describe('CustomersService', () => {
  describe('create', () => {
    it('客户编码已存在抛 ConflictException', async () => {
      const prisma: any = { customer: { findUnique: jest.fn().mockResolvedValue({ id: 'x' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ code: 'C1', name: '客户' }, 'u1')).rejects.toThrow(ConflictException);
    });

    it('创建成功', async () => {
      const prisma: any = {
        customer: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'c1' }),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.create({ code: 'C1', name: '客户' }, 'u1');
      expect(result.id).toBe('c1');
    });
  });

  describe('findAll / findOne / findByCode', () => {
    it('客户不存在抛 NotFoundException', async () => {
      const prisma: any = { customer: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('x')).rejects.toThrow(NotFoundException);
      await expect(svc.findByCode('x')).rejects.toThrow(NotFoundException);
    });

    it('带状态过滤查询', async () => {
      const prisma: any = { customer: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findAll('ACTIVE');
      expect(prisma.customer.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'ACTIVE' } }));
    });
  });

  describe('update', () => {
    it('客户不存在抛 NotFoundException', async () => {
      const prisma: any = { customer: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('x', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('更新成功', async () => {
      const prisma: any = {
        customer: {
          findUnique: jest.fn().mockResolvedValue(makeCustomer()),
          update: jest.fn().mockResolvedValue(makeCustomer()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('c1', { name: '新客户' }, 'u1');
      expect(prisma.customer.update).toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('客户不存在抛 NotFoundException', async () => {
      const prisma: any = { customer: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.delete('x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('禁用成功', async () => {
      const prisma: any = {
        customer: {
          findUnique: jest.fn().mockResolvedValue(makeCustomer()),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      await svc.delete('c1', 'u1');
      expect(prisma.customer.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'INACTIVE' },
      }));
    });
  });
});
