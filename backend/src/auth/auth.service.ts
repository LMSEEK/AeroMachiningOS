import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../common/services/audit.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
  ) {}

  async validateUser(username: string, password: string): Promise<any> {
    const user = await this.prisma.user.findUnique({
      where: { username },
      include: { 
        roles: { 
          include: { 
            role: { 
              include: { permissions: true } 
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
    const user = await this.validateUser(username, password);
    if (!user) {
      throw new UnauthorizedException('用户名或密码错误');
    }

    const userRole = user.roles?.[0]?.role;
    const permissions = userRole?.permissions?.map(p => p.name) || [];

    const payload = {
      sub: user.id,
      username: user.username,
      role: userRole?.name,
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

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: userRole?.name,
        permissions,
      },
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
                include: { permissions: true } 
              } 
            } 
          } 
        },
      });

      if (!user || user.status !== 'ACTIVE') {
        throw new UnauthorizedException('用户不存在或已禁用');
      }

      const userRole = user.roles?.[0]?.role;
      const rolePermissions = (userRole as any)?.permissions as Array<{ permission?: { name?: string } }> | undefined;
      const permissions = rolePermissions?.map(p => p.permission?.name).filter(Boolean) || [];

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