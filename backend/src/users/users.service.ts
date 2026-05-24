import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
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
  department?: string;
  position?: string;
  status?: string;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateUserDto, userId: string) {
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
    return this.prisma.user.findMany({
      include: { roles: { include: { role: true } } },
      orderBy: { createdAt: 'desc' },
    });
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
    };

    const updatedUser = await this.prisma.user.update({
      where: { id },
      data: {
        email: dto.email,
        displayName: dto.displayName,
        phone: dto.phone,
      },
    });

    await this.auditService.log(
      userId,
      'UPDATE_USER',
      'User',
      id,
      oldValue,
      dto,
    );

    const { passwordHash: _, ...result } = updatedUser;
    return result;
  }

  async updatePassword(id: string, newPassword: string, userId: string) {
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
