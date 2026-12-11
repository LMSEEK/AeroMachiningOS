import { ConflictException, NotFoundException } from '@nestjs/common';
import { EmployeesService } from './employees.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const svc = new EmployeesService(prisma as any, auditService as any);
  return { svc, auditService };
}

function makeEmployee(overrides: any = {}) {
  return {
    id: 'emp1',
    employeeNo: 'E001',
    name: '张三',
    department: '生产',
    position: '车工',
    status: 'ACTIVE',
    ...overrides,
  };
}

describe('EmployeesService', () => {
  describe('create', () => {
    it('工号已存在抛 ConflictException', async () => {
      const prisma: any = { employee: { findUnique: jest.fn().mockResolvedValue({ id: 'x' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ employeeNo: 'E001', name: '张三', department: '生产', position: '车工' }, 'u1')).rejects.toThrow(ConflictException);
    });

    it('创建成功', async () => {
      const prisma: any = {
        employee: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'emp1' }),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.create({ employeeNo: 'E001', name: '张三', department: '生产', position: '车工' }, 'u1');
      expect(result.id).toBe('emp1');
    });
  });

  describe('findAll', () => {
    it('按部门与状态过滤', async () => {
      const prisma: any = { employee: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findAll('生产', 'ACTIVE');
      expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { department: '生产', status: 'ACTIVE' },
      }));
    });

    it('不传过滤参数返回全部', async () => {
      const prisma: any = { employee: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findAll();
      expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
    });
  });

  describe('findOne', () => {
    it('员工不存在抛 NotFoundException', async () => {
      const prisma: any = { employee: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('x')).rejects.toThrow(NotFoundException);
    });

    it('返回员工', async () => {
      const prisma: any = { employee: { findUnique: jest.fn().mockResolvedValue(makeEmployee()) } };
      const { svc } = makeService(prisma);
      const result = await svc.findOne('emp1');
      expect(result.id).toBe('emp1');
    });
  });

  describe('update', () => {
    it('员工不存在抛 NotFoundException', async () => {
      const prisma: any = { employee: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('x', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('更新成功', async () => {
      const prisma: any = {
        employee: {
          findUnique: jest.fn().mockResolvedValue(makeEmployee()),
          update: jest.fn().mockResolvedValue(makeEmployee()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('emp1', { name: '李四' }, 'u1');
      expect(prisma.employee.update).toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('员工不存在抛 NotFoundException', async () => {
      const prisma: any = { employee: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.delete('x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('停用成功', async () => {
      const prisma: any = {
        employee: {
          findUnique: jest.fn().mockResolvedValue(makeEmployee()),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      await svc.delete('emp1', 'u1');
      expect(prisma.employee.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'INACTIVE' },
      }));
    });
  });
});
