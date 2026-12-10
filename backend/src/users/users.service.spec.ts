import { ConflictException, NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service';
import * as bcrypt from 'bcryptjs';

jest.mock('bcryptjs', () => ({
  compare: jest.fn(),
  hash: jest.fn(),
}));

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const svc = new UsersService(prisma as any, auditService as any);
  return { svc, auditService };
}

function makeUser(overrides: any = {}) {
  return {
    id: 'u1',
    username: 'u',
    email: null,
    displayName: '用户',
    phone: null,
    status: 'ACTIVE',
    passwordHash: 'h',
    ...overrides,
  };
}

const VALID_PASSWORD = 'Passw0rd1';

describe('UsersService', () => {
  beforeEach(() => {
    (bcrypt.hash as jest.Mock).mockResolvedValue('hashed');
  });

  describe('create', () => {
    it('用户名已存在抛 ConflictException', async () => {
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue({ id: 'x' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ username: 'u', displayName: '用户', password: VALID_PASSWORD }, 'admin')).rejects.toThrow(ConflictException);
    });

    it('创建用户成功（不含密码哈希）', async () => {
      const prisma: any = {
        user: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue(makeUser()),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.create({ username: 'u', displayName: '用户', password: VALID_PASSWORD }, 'admin');
      expect(result).not.toHaveProperty('passwordHash');
    });

    it('创建用户并分配角色', async () => {
      const prisma: any = {
        user: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue(makeUser()),
        },
        userRole: { create: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      await svc.create({ username: 'u', displayName: '用户', password: VALID_PASSWORD, roleIds: ['r1', 'r2'] }, 'admin');
      expect(prisma.userRole.create).toHaveBeenCalledTimes(2);
    });
  });

  describe('findAll / listRoles', () => {
    it('返回用户列表（不含密码哈希）', async () => {
      const prisma: any = { user: { findMany: jest.fn().mockResolvedValue([makeUser()]) } };
      const { svc } = makeService(prisma);
      const result = await svc.findAll();
      expect(result[0]).not.toHaveProperty('passwordHash');
    });

    it('返回角色列表', async () => {
      const prisma: any = { role: { findMany: jest.fn().mockResolvedValue([{ id: 'r1' }]) } };
      const { svc } = makeService(prisma);
      const result = await svc.listRoles();
      expect(result.length).toBe(1);
    });
  });

  describe('findOne / findByUsername', () => {
    it('用户不存在抛 NotFoundException', async () => {
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('x')).rejects.toThrow(NotFoundException);
      await expect(svc.findByUsername('x')).rejects.toThrow(NotFoundException);
    });

    it('返回用户', async () => {
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(makeUser()) } };
      const { svc } = makeService(prisma);
      const result = await svc.findOne('u1');
      expect(result.id).toBe('u1');
    });
  });

  describe('update', () => {
    it('用户不存在抛 NotFoundException', async () => {
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('x', {}, 'admin')).rejects.toThrow(NotFoundException);
    });

    it('更新成功（无角色变更）', async () => {
      const user = makeUser();
      const prisma: any = {
        user: {
          findUnique: jest.fn().mockResolvedValue(user),
          update: jest.fn().mockResolvedValue(user),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('u1', { displayName: '新名字' }, 'admin');
      expect(prisma.user.update).toHaveBeenCalled();
    });

    it('更新角色时先清空再重建', async () => {
      const user = makeUser();
      const prisma: any = {
        user: {
          findUnique: jest.fn().mockResolvedValue(user),
          update: jest.fn().mockResolvedValue(user),
        },
        userRole: {
          deleteMany: jest.fn().mockResolvedValue({}),
          create: jest.fn().mockResolvedValue({}),
        },
        $transaction: jest.fn((ops: any[]) => Promise.all(ops)),
      };
      const { svc } = makeService(prisma);
      await svc.update('u1', { roleIds: ['r1'] }, 'admin');
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });

  describe('updatePassword', () => {
    it('用户不存在抛 NotFoundException', async () => {
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.updatePassword('x', VALID_PASSWORD, 'admin')).rejects.toThrow(NotFoundException);
    });

    it('更新密码成功', async () => {
      const prisma: any = {
        user: {
          findUnique: jest.fn().mockResolvedValue(makeUser()),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.updatePassword('u1', VALID_PASSWORD, 'admin');
      expect(result.message).toBe('密码更新成功');
    });
  });

  describe('delete', () => {
    it('用户不存在抛 NotFoundException', async () => {
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.delete('x', 'admin')).rejects.toThrow(NotFoundException);
    });

    it('禁用成功', async () => {
      const prisma: any = {
        user: {
          findUnique: jest.fn().mockResolvedValue(makeUser()),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.delete('u1', 'admin');
      expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'INACTIVE' },
      }));
      expect(result.message).toBe('用户已禁用');
    });
  });
});
