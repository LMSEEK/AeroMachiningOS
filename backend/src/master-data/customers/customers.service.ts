import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/services/audit.service';

export interface CreateCustomerDto {
  code: string;
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
}

export interface UpdateCustomerDto {
  name?: string;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  status?: string;
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateCustomerDto, userId: string) {
    const existing = await this.prisma.customer.findUnique({
      where: { code: dto.code },
    });
    if (existing) {
      throw new ConflictException('客户编码已存在');
    }

    const customer = await this.prisma.customer.create({
      data: dto,
    });

    await this.auditService.log(
      userId,
      'CREATE_CUSTOMER',
      'Customer',
      customer.id,
      null,
      dto,
    );

    return customer;
  }

  async findAll(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.customer.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: { salesOrders: true, rfqs: true },
    });
    if (!customer) {
      throw new NotFoundException('客户不存在');
    }
    return customer;
  }

  async findByCode(code: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { code },
    });
    if (!customer) {
      throw new NotFoundException('客户不存在');
    }
    return customer;
  }

  async update(id: string, dto: UpdateCustomerDto, userId: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id } });
    if (!customer) {
      throw new NotFoundException('客户不存在');
    }

    const oldValue = {
      name: customer.name,
      contactName: customer.contactName,
      phone: customer.phone,
      email: customer.email,
      address: customer.address,
      status: customer.status,
    };

    const updated = await this.prisma.customer.update({
      where: { id },
      data: dto,
    });

    await this.auditService.log(
      userId,
      'UPDATE_CUSTOMER',
      'Customer',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async delete(id: string, userId: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id } });
    if (!customer) {
      throw new NotFoundException('客户不存在');
    }

    await this.prisma.customer.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });

    await this.auditService.log(
      userId,
      'DELETE_CUSTOMER',
      'Customer',
      id,
      { code: customer.code, name: customer.name },
      null,
    );

    return { message: '客户已禁用' };
  }
}