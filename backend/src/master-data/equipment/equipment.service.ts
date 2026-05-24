import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/services/audit.service';

export interface CreateEquipmentDto {
  equipmentNo: string;
  name: string;
  model?: string;
  type?: string;
  workCenter?: string;
  brand?: string;
  hourlyRate?: number;
  installDate?: string;
}

export interface UpdateEquipmentDto {
  name?: string;
  model?: string;
  type?: string;
  workCenter?: string;
  brand?: string;
  hourlyRate?: number;
  status?: string;
}

@Injectable()
export class EquipmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateEquipmentDto, userId: string) {
    const existing = await this.prisma.equipment.findUnique({
      where: { equipmentNo: dto.equipmentNo },
    });
    if (existing) {
      throw new ConflictException('设备编号已存在');
    }

    const equipment = await this.prisma.equipment.create({
      data: dto,
    });

    await this.auditService.log(
      userId,
      'CREATE_EQUIPMENT',
      'Equipment',
      equipment.id,
      null,
      dto,
    );

    return equipment;
  }

  async findAll(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.equipment.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const equipment = await this.prisma.equipment.findUnique({
      where: { id },
    });
    if (!equipment) {
      throw new NotFoundException('设备不存在');
    }
    return equipment;
  }

  async findByNo(equipmentNo: string) {
    const equipment = await this.prisma.equipment.findUnique({
      where: { equipmentNo },
    });
    if (!equipment) {
      throw new NotFoundException('设备不存在');
    }
    return equipment;
  }

  async update(id: string, dto: UpdateEquipmentDto, userId: string) {
    const equipment = await this.prisma.equipment.findUnique({ where: { id } });
    if (!equipment) {
      throw new NotFoundException('设备不存在');
    }

    const oldValue = {
      name: equipment.name,
      model: equipment.model,
      type: equipment.type,
      workCenter: equipment.workCenter,
      status: equipment.status,
    };

    const updated = await this.prisma.equipment.update({
      where: { id },
      data: dto,
    });

    await this.auditService.log(
      userId,
      'UPDATE_EQUIPMENT',
      'Equipment',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async delete(id: string, userId: string) {
    const equipment = await this.prisma.equipment.findUnique({ where: { id } });
    if (!equipment) {
      throw new NotFoundException('设备不存在');
    }

    await this.prisma.equipment.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });

    await this.auditService.log(
      userId,
      'DELETE_EQUIPMENT',
      'Equipment',
      id,
      { equipmentNo: equipment.equipmentNo, name: equipment.name },
      null,
    );

    return { message: '设备已禁用' };
  }
}
