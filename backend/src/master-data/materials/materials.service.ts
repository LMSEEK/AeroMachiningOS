import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/services/audit.service';

export interface CreateMaterialDto {
  code: string;
  name: string;
  materialType: string;
  specification?: string;
  unit: string;
  cocRequired?: boolean;
}

export interface UpdateMaterialDto {
  name?: string;
  materialType?: string;
  specification?: string;
  unit?: string;
  status?: string;
  cocRequired?: boolean;
}

@Injectable()
export class MaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateMaterialDto, userId: string) {
    const existing = await this.prisma.material.findUnique({
      where: { code: dto.code },
    });
    if (existing) {
      throw new ConflictException('物料编码已存在');
    }

    const material = await this.prisma.material.create({
      data: {
        code: dto.code,
        name: dto.name,
        materialType: dto.materialType,
        specification: dto.specification,
        unit: dto.unit,
        cocRequired: dto.cocRequired ?? false,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_MATERIAL',
      'Material',
      material.id,
      null,
      dto,
    );

    return material;
  }

  async findAll(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.material.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const material = await this.prisma.material.findUnique({
      where: { id },
    });
    if (!material) {
      throw new NotFoundException('物料不存在');
    }
    return material;
  }

  async findByCode(code: string) {
    const material = await this.prisma.material.findUnique({
      where: { code },
    });
    if (!material) {
      throw new NotFoundException('物料不存在');
    }
    return material;
  }

  async update(id: string, dto: UpdateMaterialDto, userId: string) {
    const material = await this.prisma.material.findUnique({ where: { id } });
    if (!material) {
      throw new NotFoundException('物料不存在');
    }

    const oldValue = {
      name: material.name,
      materialType: material.materialType,
      specification: material.specification,
      unit: material.unit,
      status: material.status,
      cocRequired: material.cocRequired,
    };

    const updated = await this.prisma.material.update({
      where: { id },
      data: dto,
    });

    await this.auditService.log(
      userId,
      'UPDATE_MATERIAL',
      'Material',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async delete(id: string, userId: string) {
    const material = await this.prisma.material.findUnique({ where: { id } });
    if (!material) {
      throw new NotFoundException('物料不存在');
    }

    await this.prisma.material.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });

    await this.auditService.log(
      userId,
      'DELETE_MATERIAL',
      'Material',
      id,
      { code: material.code, name: material.name },
      null,
    );

    return { message: '物料已禁用' };
  }
}