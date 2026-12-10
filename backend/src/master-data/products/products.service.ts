import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/services/audit.service';

export interface CreateProductDto {
  code: string;
  name: string;
  description?: string;
  faiRequired?: boolean;
  isSerialized?: boolean;
}

export interface UpdateProductDto {
  name?: string;
  description?: string;
  status?: string;
  faiRequired?: boolean;
  isSerialized?: boolean;
}

export interface CreateProductRevisionDto {
  productId: string;
  revisionNo: string;
  description?: string;
}

export interface UpdateProductRevisionDto {
  description?: string;
  effectiveAt?: Date | null;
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
      description: product.description,
      status: product.status,
      faiRequired: product.faiRequired,
      isSerialized: product.isSerialized,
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

    const revision = await this.prisma.productRevision.create({
      data: {
        productId: dto.productId,
        revisionNo: dto.revisionNo,
        description: dto.description,
        status: 'ACTIVE',
      },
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
      revisionNo: revision.revisionNo,
      description: revision.description,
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