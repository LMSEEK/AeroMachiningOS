import {
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../common/services/audit.service';
import { LoginRateLimitService } from './login-rate-limit.service';
import { getRefreshTokenExpiresDays } from '../config/jwt.config';
import { createHash, randomBytes } from 'crypto';

/** 连续登录失败阈值，达到后临时锁定账户 */
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
/** 账户锁定时长（毫秒） */
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

/** 刷新令牌以明文返回给客户端，数据库只存哈希 */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** 生成刷新令牌及其过期时间 */
function newRefreshToken(): { token: string; expiresAt: Date } {
  const token = randomBytes(48).toString('hex');
  const days = getRefreshTokenExpiresDays();
  return {
    token,
    expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
    private readonly loginRateLimitService: LoginRateLimitService,
  ) {}

  async validateUser(username: string, password: string): Promise<any> {
    const user = await this.prisma.user.findUnique({
      where: { username },
      include: { 
        roles: { 
          include: { 
            role: { 
              include: { 
                permissions: {
                  include: { permission: true }
                }
              } 
            } 
          } 
        } 
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      return null;
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return null;
    }

    const { passwordHash, ...result } = user;
    return result;
  }

  async login(username: string, password: string, ipAddress?: string) {
    // 登录限流：IP 与用户名双维度检查（防撞库 / 枚举用户名）
    const { blocked, retryAfterSec } =
      await this.loginRateLimitService.checkBlocked(ipAddress, username);
    if (blocked) {
      throw new HttpException(
        `登录尝试过于频繁，请 ${retryAfterSec} 秒后再试`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    try {
      const user = await this.prisma.user.findUnique({
        where: { username },
        include: {
          roles: {
            include: {
              role: {
                include: {
                  permissions: {
                    include: { permission: true },
                  },
                },
              },
            },
          },
        },
      });

      const genericError = new UnauthorizedException('用户名或密码错误');

      if (!user) {
        throw genericError;
      }

      // 账户锁定校验：防止暴力破解
      if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
        const remainingMinutes = Math.ceil(
          (user.lockedUntil.getTime() - Date.now()) / 60000,
        );
        throw new UnauthorizedException(
          `账户已锁定，请 ${remainingMinutes} 分钟后再试`,
        );
      }

      if (user.status !== 'ACTIVE') {
        throw genericError;
      }

      const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
      if (!isPasswordValid) {
        const failedCount = (user.failedLoginCount || 0) + 1;
        const shouldLock = failedCount >= MAX_FAILED_LOGIN_ATTEMPTS;
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            failedLoginCount: failedCount,
            lockedUntil: shouldLock
              ? new Date(Date.now() + LOCKOUT_DURATION_MS)
              : null,
          },
        });
        throw genericError;
      }

      // 登录成功：清除失败计数与锁定状态
      if (
        (user.failedLoginCount && user.failedLoginCount > 0) ||
        user.lockedUntil
      ) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { failedLoginCount: 0, lockedUntil: null },
        });
      }

      const userRole = user.roles?.[0]?.role;
      const permissions = userRole?.permissions?.map((rp: any) => rp.permission?.name).filter(Boolean) || [];

      const payload = {
        sub: user.id,
        username: user.username,
        role: userRole?.code,
        permissions,
      };

      await this.auditService.log(
        user.id,
        'USER_LOGIN',
        'User',
        user.id,
        null,
        { username: user.username, loginTime: new Date().toISOString() },
        ipAddress,
      );

      const { token: refreshToken, expiresAt } = newRefreshToken();
      await this.prisma.refreshToken.create({
        data: {
          tokenHash: hashToken(refreshToken),
          userId: user.id,
          expiresAt,
        },
      });

      await this.loginRateLimitService.recordSuccess(ipAddress, username);

      return {
        access_token: this.jwtService.sign(payload),
        refresh_token: refreshToken,
        user: {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          role: userRole?.name,
          roleCode: userRole?.code,
          permissions,
        },
      };
    } catch (error) {
      // 仅对认证失败（用户名/密码错误、锁定、禁用）累计限流计数，系统异常不计数
      if (error instanceof UnauthorizedException) {
        await this.loginRateLimitService.recordFailure(ipAddress, username);
      }
      throw error;
    }
  }

  /** 用刷新令牌换取新的访问令牌（刷新令牌轮换，旧令牌立即撤销） */
  async refresh(refreshToken: string) {
    const tokenHash = hashToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });
    if (!stored || stored.revokedAt || stored.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('刷新令牌无效或已过期');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: stored.userId },
      include: {
        roles: {
          include: {
            role: {
              include: { permissions: { include: { permission: true } } },
            },
          },
        },
      },
    });
    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('用户不存在或已禁用');
    }

    // 轮换：撤销旧令牌，签发新令牌
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const userRole = user.roles?.[0]?.role;
    const permissions =
      userRole?.permissions?.map((rp: any) => rp.permission?.name).filter(Boolean) ||
      [];
    const payload = {
      sub: user.id,
      username: user.username,
      role: userRole?.code,
      permissions,
    };

    const fresh = newRefreshToken();
    await this.prisma.refreshToken.create({
      data: {
        tokenHash: hashToken(fresh.token),
        userId: user.id,
        expiresAt: fresh.expiresAt,
      },
    });

    return {
      access_token: this.jwtService.sign(payload),
      refresh_token: fresh.token,
    };
  }

  /** 登出：撤销刷新令牌（幂等） */
  async logout(refreshToken: string) {
    const tokenHash = hashToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { success: true };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('用户不存在或已禁用');
    }

    const userRole = user.roles?.[0]?.role;
    const permissions = userRole?.permissions?.map((rp: any) => rp.permission?.name).filter(Boolean) || [];

    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      role: userRole?.name,
      roleCode: userRole?.code,
      permissions,
    };
  }

  async verifyToken(token: string) {
    try {
      const decoded = this.jwtService.verify(token);
      const user = await this.prisma.user.findUnique({
        where: { id: decoded.sub },
        include: { 
          roles: { 
            include: { 
              role: { 
                include: { 
                  permissions: {
                    include: { permission: true }
                  }
                }
              } 
            } 
          } 
        },
      });

      if (!user || user.status !== 'ACTIVE') {
        throw new UnauthorizedException('用户不存在或已禁用');
      }

      const userRole = user.roles?.[0]?.role;
      const permissions = userRole?.permissions?.map((rp: any) => rp.permission?.name).filter(Boolean) || [];

      return {
        userId: user.id,
        username: user.username,
        role: userRole?.name,
        permissions,
      };
    } catch (error) {
      throw new UnauthorizedException('无效的 token');
    }
  }
}