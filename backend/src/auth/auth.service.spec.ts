import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import * as bcrypt from 'bcryptjs';

jest.mock('bcryptjs', () => ({
  compare: jest.fn(),
  hash: jest.fn(),
}));

function makeService(prisma: any) {
  const jwtService = {
    sign: jest.fn().mockReturnValue('access-token'),
    verify: jest.fn().mockReturnValue({ sub: 'u1' }),
  };
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const loginRateLimitService = {
    checkBlocked: jest.fn().mockResolvedValue({ blocked: false }),
    recordFailure: jest.fn().mockResolvedValue(undefined),
    recordSuccess: jest.fn().mockResolvedValue(undefined),
  };
  const svc = new AuthService(
    prisma as any,
    jwtService as any,
    auditService as any,
    loginRateLimitService as any,
  );
  return { svc, jwtService, auditService, loginRateLimitService };
}

function makeUser(overrides: any = {}) {
  return {
    id: 'u1',
    username: 'u',
    displayName: '用户',
    status: 'ACTIVE',
    passwordHash: 'h',
    failedLoginCount: 0,
    lockedUntil: null,
    roles: [],
    ...overrides,
  };
}

describe('AuthService', () => {
  beforeEach(() => {
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
  });

  describe('validateUser', () => {
    it('用户不存在返回 null', async () => {
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      expect(await svc.validateUser('u', 'p')).toBeNull();
    });

    it('密码校验通过返回用户（不含密码哈希）', async () => {
      const user = makeUser({ roles: [{ role: { code: 'ADMIN', name: '管理员', permissions: [] } }] });
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(user) } };
      const { svc } = makeService(prisma);
      const result = await svc.validateUser('u', 'p');
      expect(result).not.toHaveProperty('passwordHash');
      expect(result.username).toBe('u');
    });

    it('密码错误返回 null', async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      const user = makeUser();
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(user) } };
      const { svc } = makeService(prisma);
      expect(await svc.validateUser('u', 'bad')).toBeNull();
    });
  });

  describe('login', () => {
    it('限流阻断返回 429', async () => {
      const prisma: any = {};
      const { svc, loginRateLimitService } = makeService(prisma);
      (loginRateLimitService.checkBlocked as jest.Mock).mockResolvedValue({ blocked: true, retryAfterSec: 30 });
      await expect(svc.login('u', 'p')).rejects.toThrow('过于频繁');
    });

    it('用户不存在返回通用错误', async () => {
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.login('u', 'p')).rejects.toThrow('用户名或密码错误');
    });

    it('账户锁定中抛 UnauthorizedException', async () => {
      const user = makeUser({ lockedUntil: new Date(Date.now() + 60000) });
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(user) } };
      const { svc } = makeService(prisma);
      await expect(svc.login('u', 'p')).rejects.toThrow('锁定');
    });

    it('非活跃用户返回通用错误', async () => {
      const user = makeUser({ status: 'INACTIVE' });
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(user) } };
      const { svc, loginRateLimitService } = makeService(prisma);
      await expect(svc.login('u', 'p')).rejects.toThrow('用户名或密码错误');
      expect(loginRateLimitService.recordFailure).toHaveBeenCalled();
    });

    it('密码错误累计失败次数', async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      const user = makeUser({ failedLoginCount: 0 });
      const prisma: any = {
        user: { findUnique: jest.fn().mockResolvedValue(user), update: jest.fn().mockResolvedValue({}) },
      };
      const { svc, loginRateLimitService } = makeService(prisma);
      await expect(svc.login('u', 'p')).rejects.toThrow(UnauthorizedException);
      expect(loginRateLimitService.recordFailure).toHaveBeenCalled();
      expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ failedLoginCount: 1, lockedUntil: null }),
      }));
    });

    it('连续失败达到阈值时锁定账户', async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      const user = makeUser({ failedLoginCount: 4 });
      const prisma: any = {
        user: { findUnique: jest.fn().mockResolvedValue(user), update: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.login('u', 'p')).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ lockedUntil: expect.any(Date) }),
      }));
    });

    it('登录成功签发 token 并清除失败计数', async () => {
      const user = makeUser({
        failedLoginCount: 2,
        roles: [{ role: { code: 'ADMIN', name: '管理员', permissions: [{ permission: { name: 'user:read' } }] } }],
      });
      const prisma: any = {
        user: { findUnique: jest.fn().mockResolvedValue(user), update: jest.fn().mockResolvedValue({}) },
        refreshToken: { create: jest.fn().mockResolvedValue({}) },
      };
      const { svc, jwtService, loginRateLimitService } = makeService(prisma);
      const result = await svc.login('u', 'p', '1.2.3.4');
      expect(result.access_token).toBe('access-token');
      expect(result.refresh_token).toBeTruthy();
      expect(result.user.roleCode).toBe('ADMIN');
      expect(jwtService.sign).toHaveBeenCalled();
      expect(loginRateLimitService.recordSuccess).toHaveBeenCalledWith('1.2.3.4', 'u');
      expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { failedLoginCount: 0, lockedUntil: null },
      }));
    });

    it('登录清除 lockedUntil 但 failedLoginCount 已为 0 时走 lockedUntil 分支', async () => {
      const user = makeUser({
        failedLoginCount: 0,
        lockedUntil: new Date(Date.now() - 1000),
        roles: [{ role: { code: 'ADMIN', name: '管理员', permissions: [] } }],
      });
      const prisma: any = {
        user: { findUnique: jest.fn().mockResolvedValue(user), update: jest.fn().mockResolvedValue({}) },
        refreshToken: { create: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      await svc.login('u', 'p', '1.1.1.1');
      expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { failedLoginCount: 0, lockedUntil: null },
      }));
    });

    it('登录时 role.permissions 为 null 时 permissions 返回空数组', async () => {
      const user = makeUser({
        failedLoginCount: 0,
        lockedUntil: null,
        roles: [{ role: { code: 'VIEWER', name: '观察者', permissions: null } }],
      });
      const prisma: any = {
        user: { findUnique: jest.fn().mockResolvedValue(user), update: jest.fn().mockResolvedValue({}) },
        refreshToken: { create: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.login('u', 'p', '1.1.1.1');
      expect(result.user.permissions).toEqual([]);
    });
  });

  describe('refresh', () => {
    it('刷新令牌无效或过期抛 UnauthorizedException', async () => {
      const prisma: any = { refreshToken: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.refresh('tok')).rejects.toThrow('刷新令牌无效或已过期');
    });

    it('刷新成功并轮换令牌', async () => {
      const stored = { id: 'rt1', tokenHash: 'h', userId: 'u1', revokedAt: null, expiresAt: new Date(Date.now() + 60000) };
      const user = makeUser();
      const prisma: any = {
        refreshToken: {
          findUnique: jest.fn().mockResolvedValue(stored),
          update: jest.fn().mockResolvedValue({}),
          create: jest.fn().mockResolvedValue({}),
        },
        user: { findUnique: jest.fn().mockResolvedValue(user) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.refresh('tok');
      expect(result.access_token).toBe('access-token');
      expect(result.refresh_token).toBeTruthy();
      expect(prisma.refreshToken.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { revokedAt: expect.any(Date) },
      }));
    });

    it('刷新令牌时用户已禁用抛 UnauthorizedException', async () => {
      const stored = { id: 'rt1', tokenHash: 'h', userId: 'u1', revokedAt: null, expiresAt: new Date(Date.now() + 60000) };
      const prisma: any = {
        refreshToken: {
          findUnique: jest.fn().mockResolvedValue(stored),
          update: jest.fn().mockResolvedValue({}),
        },
        user: { findUnique: jest.fn().mockResolvedValue(makeUser({ status: 'INACTIVE' })) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.refresh('tok')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('登出撤销刷新令牌', async () => {
      const prisma: any = { refreshToken: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) } };
      const { svc } = makeService(prisma);
      const result = await svc.logout('tok');
      expect(result.success).toBe(true);
    });
  });

  describe('getProfile', () => {
    it('用户不存在抛 UnauthorizedException', async () => {
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.getProfile('x')).rejects.toThrow(UnauthorizedException);
    });

    it('返回用户信息', async () => {
      const user = makeUser({ roles: [{ role: { code: 'ADMIN', name: '管理员', permissions: [] } }] });
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(user) } };
      const { svc } = makeService(prisma);
      const result = await svc.getProfile('u1');
      expect(result.username).toBe('u');
    });

    it('返回包含权限列表', async () => {
      const user = makeUser({
        roles: [{
          role: {
            code: 'ADMIN', name: '管理员',
            permissions: [
              { permission: { name: 'user:read' } },
              { permission: { name: 'user:write' } },
              { permission: null },
            ],
          },
        }],
      });
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(user) } };
      const { svc } = makeService(prisma);
      const result = await svc.getProfile('u1');
      expect(result.permissions).toEqual(['user:read', 'user:write']);
    });
  });

  describe('verifyToken', () => {
    it('token 校验异常抛 UnauthorizedException', async () => {
      const prisma: any = {};
      const { svc, jwtService } = makeService(prisma);
      (jwtService.verify as jest.Mock).mockImplementation(() => { throw new Error('bad'); });
      await expect(svc.verifyToken('bad')).rejects.toThrow('无效的 token');
    });

    it('校验成功返回用户信息', async () => {
      const user = makeUser();
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(user) } };
      const { svc } = makeService(prisma);
      const result = await svc.verifyToken('tok');
      expect(result.userId).toBe('u1');
    });

    it('校验成功但用户已禁用抛 UnauthorizedException', async () => {
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(makeUser({ status: 'INACTIVE' })) } };
      const { svc } = makeService(prisma);
      await expect(svc.verifyToken('tok')).rejects.toThrow(UnauthorizedException);
    });

    it('校验成功但 role.permissions 为 null 时 permissions 返回空数组', async () => {
      const user = makeUser({
        roles: [{ role: { code: 'V', name: 'v', permissions: null } }],
      });
      const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue(user) } };
      const { svc } = makeService(prisma);
      const result = await svc.verifyToken('tok');
      expect(result.permissions).toEqual([]);
    });
  });
});
