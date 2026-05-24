import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/services/audit.service';

export interface CreateProductDto {
  code: string;
  name: string;
  customerId?: string;
}

export interface UpdateProductDto {
  name?: string;
  customerId?: string;
  status?: string;
}

export interface CreateProductRevisionDto {
  productId: string;
  revision: string;
  drawingNo?: string;
}

export interface UpdateProductRevisionDto {
  drawingNo?: string;
  status?: string;
  effectiveAt?: string;
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateProductDto, userId: string) {
    const existing = await this.prisma.product.findUnique({
      where: { code: dto.code },
    });
    if (existing) {
      throw new ConflictException('产品编码已存在');
    }

    const product = await this.prisma.product.create({
      data: dto,
    });

    await this.auditService.log(
      userId,
      'CREATE_PRODUCT',
      'Product',
      product.id,
      null,
      dto,
    );

    return product;
  }

  async findAll(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.product.findMany({
      where,
      include: { revisions: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { revisions: true },
    });
    if (!product) {
      throw new NotFoundException('产品不存在');
    }
    return product;
  }

  async findByCode(code: string) {
    const product = await this.prisma.product.findUnique({
      where: { code },
      include: { revisions: true },
    });
    if (!product) {
      throw new NotFoundException('产品不存在');
    }
    return product;
  }

  async update(id: string, dto: UpdateProductDto, userId: string) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) {
      throw new NotFoundException('产品不存在');
    }

    const oldValue = {
      name: product.name,
      customerId: product.customerId,
      status: product.status,
    };

    const updated = await this.prisma.product.update({
      where: { id },
      data: dto,
    });

    await this.auditService.log(
      userId,
      'UPDATE_PRODUCT',
      'Product',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async delete(id: string, userId: string) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) {
      throw new NotFoundException('产品不存在');
    }

    await this.prisma.product.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });

    await this.auditService.log(
      userId,
      'DELETE_PRODUCT',
      'Product',
      id,
      { code: product.code, name: product.name },
      null,
    );

    return { message: '产品已禁用' };
  }

  async createRevision(dto: CreateProductRevisionDto, userId: string) {
    const product = await this.prisma.product.findUnique({ where: { id: dto.productId } });
    if (!product) {
      throw new NotFoundException('产品不存在');
    }

    const existingRevision = await this.prisma.productRevision.findUnique({
      where: { productId_revision: { productId: dto.productId, revision: dto.revision } },
    });
    if (existingRevision) {
      throw new ConflictException('该版本已存在');
    }

    const revision = await this.prisma.productRevision.create({
      data: dto,
    });

    await this.auditService.log(
      userId,
      'CREATE_PRODUCT_REVISION',
      'ProductRevision',
      revision.id,
      null,
      dto,
    );

    return revision;
  }

  async findRevisions(productId: string) {
    return this.prisma.productRevision.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateRevision(id: string, dto: UpdateProductRevisionDto, userId: string) {
    const revision = await this.prisma.productRevision.findUnique({ where: { id } });
    if (!revision) {
      throw new NotFoundException('版本不存在');
    }

    const oldValue = {
      drawingNo: revision.drawingNo,
      status: revision.status,
      effectiveAt: revision.effectiveAt,
    };

    const updated = await this.prisma.productRevision.update({
      where: { id },
      data: dto,
    });

    await this.auditService.log(
      userId,
      'UPDATE_PRODUCT_REVISION',
      'ProductRevision',
      id,
      oldValue,
      dto,
    );

    return updated;
  }
}