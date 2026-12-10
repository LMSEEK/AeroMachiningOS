import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { assertPasswordComplexity } from '../common/utils/password.util';
import * as bcrypt from 'bcryptjs';

export interface CreateUserDto {
  username: string;
  email?: string;
  password: string;
  displayName: string;
  phone?: string;
  department?: string;
  position?: string;
  roleIds?: string[];
}

export interface UpdateUserDto {
  email?: string;
  displayName?: string;
  phone?: string;
  status?: string;
  roleIds?: string[];
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateUserDto, userId: string) {
    assertPasswordComplexity(dto.password);

    const existingUser = await this.prisma.user.findUnique({
      where: { username: dto.username },
    });
    if (existingUser) {
      throw new ConflictException('用户名已存在');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        username: dto.username,
        email: dto.email,
        passwordHash,
        displayName: dto.displayName,
        phone: dto.phone,
      },
    });

    if (dto.roleIds && dto.roleIds.length > 0) {
      for (const roleId of dto.roleIds) {
        await this.prisma.userRole.create({
          data: {
            userId: user.id,
            roleId,
          },
        });
      }
    }

    await this.auditService.log(
      userId,
      'CREATE_USER',
      'User',
      user.id,
      null,
      { username: user.username, displayName: user.displayName },
    );

    const { passwordHash: _, ...result } = user;
    return result;
  }

  async findAll() {
    const users = await this.prisma.user.findMany({
      include: { roles: { include: { role: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return users.map(({ passwordHash: _, ...user }) => user);
  }

  async listRoles() {
    return this.prisma.role.findMany({ orderBy: { code: 'asc' } });
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { roles: { include: { role: true } } },
    });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }
    const { passwordHash: _, ...result } = user;
    return result;
  }

  async findByUsername(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username },
      include: { roles: { include: { role: true } } },
    });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }
    const { passwordHash: _, ...result } = user;
    return result;
  }

  async update(id: string, dto: UpdateUserDto, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    const oldValue = {
      email: user.email,
      displayName: user.displayName,
      phone: user.phone,
      status: user.status,
    };

    const updatedUser = await this.prisma.user.update({
      where: { id },
      data: {
        email: dto.email,
        displayName: dto.displayName,
        phone: dto.phone,
        status: dto.status,
      },
    });

    // 角色变更：先清空再按最新选择重建
    if (dto.roleIds) {
      await this.prisma.$transaction([
        this.prisma.userRole.deleteMany({ where: { userId: id } }),
        ...dto.roleIds.map((roleId) =>
          this.prisma.userRole.create({ data: { userId: id, roleId } }),
        ),
      ]);
    }

    await this.auditService.log(
      userId,
      'UPDATE_USER',
      'User',
      id,
      oldValue,
      dto,
    );

    // 返回最新角色关联，避免返回角色变更前的快照
    return this.findOne(updatedUser.id);
  }

  async updatePassword(id: string, newPassword: string, userId: string) {
    assertPasswordComplexity(newPassword);

    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await this.prisma.user.update({
      where: { id },
      data: { passwordHash },
    });

    await this.auditService.log(
      userId,
      'UPDATE_USER_PASSWORD',
      'User',
      id,
      null,
      { action: 'password_updated' },
    );

    return { message: '密码更新成功' };
  }

  async delete(id: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    await this.prisma.user.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });

    await this.auditService.log(
      userId,
      'DELETE_USER',
      'User',
      id,
      { username: user.username, displayName: user.displayName },
      null,
    );

    return { message: '用户已禁用' };
  }
}
