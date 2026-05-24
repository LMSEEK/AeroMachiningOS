import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/services/audit.service';

export interface CreateSupplierDto {
  code: string;
  name: string;
  type?: string;
}

export interface UpdateSupplierDto {
  name?: string;
  type?: string;
  status?: string;
}

@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateSupplierDto, userId: string) {
    const existing = await this.prisma.supplier.findUnique({
      where: { code: dto.code },
    });
    if (existing) {
      throw new ConflictException('供应商编码已存在');
    }

    const supplier = await this.prisma.supplier.create({
      data: dto,
    });

    await this.auditService.log(
      userId,
      'CREATE_SUPPLIER',
      'Supplier',
      supplier.id,
      null,
      dto,
    );

    return supplier;
  }

  async findAll(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.supplier.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const supplier = await this.prisma.supplier.findUnique({
      where: { id },
      include: { purchaseOrders: true, outsourcingOrders: true },
    });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }
    return supplier;
  }

  async findByCode(code: string) {
    const supplier = await this.prisma.supplier.findUnique({
      where: { code },
    });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }
    return supplier;
  }

  async update(id: string, dto: UpdateSupplierDto, userId: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id } });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }

    const oldValue = {
      name: supplier.name,
      type: supplier.type,
      status: supplier.status,
    };

    const updated = await this.prisma.supplier.update({
      where: { id },
      data: dto,
    });

    await this.auditService.log(
      userId,
      'UPDATE_SUPPLIER',
      'Supplier',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async delete(id: string, userId: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id } });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }

    await this.prisma.supplier.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });

    await this.auditService.log(
      userId,
      'DELETE_SUPPLIER',
      'Supplier',
      id,
      { code: supplier.code, name: supplier.name },
      null,
    );

    return { message: '供应商已禁用' };
  }
}