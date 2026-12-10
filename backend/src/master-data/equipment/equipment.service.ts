import { Injectable, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/services/audit.service';
import { NumberingService } from '../../common/services/numbering.service';

export interface CreateEquipmentDto {
  code: string;
  name: string;
  type: string;
  model?: string;
  manufacturer?: string;
}

export interface UpdateEquipmentDto {
  name?: string;
  type?: string;
  model?: string;
  manufacturer?: string;
  status?: string;
}

export interface CreateMaintenancePlanDto {
  equipmentId: string;
  name: string;
  periodDays: number;
  nextDueAt?: string;
  remarks?: string;
}

export interface ExecuteMaintenanceDto {
  planId?: string;
  type?: string;
  performedById?: string;
  performedAt?: string;
  hours?: number;
  result?: string;
  remarks?: string;
}

const MAINTENANCE_TYPES = ['ROUTINE', 'REPAIR', 'INSPECTION'];
const MAINTENANCE_RESULTS = ['PASSED', 'ABNORMAL'];

@Injectable()
export class EquipmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async create(dto: CreateEquipmentDto, userId: string) {
    const existing = await this.prisma.equipment.findUnique({
      where: { code: dto.code },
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

  async findByCode(code: string) {
    const equipment = await this.prisma.equipment.findUnique({
      where: { code },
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
      manufacturer: equipment.manufacturer,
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
      { code: equipment.code, name: equipment.name },
      null,
    );

    return { message: '设备已禁用' };
  }

  /** 创建保养计划 */
  async createMaintenancePlan(dto: CreateMaintenancePlanDto, userId: string) {
    const periodDays = Number(dto.periodDays);
    if (!Number.isInteger(periodDays) || periodDays <= 0) {
      throw new BadRequestException('保养周期必须为正整数天');
    }
    if (!dto.name || !dto.name.trim()) {
      throw new BadRequestException('保养计划名称不能为空');
    }

    const equipment = await this.prisma.equipment.findUnique({
      where: { id: dto.equipmentId },
    });
    if (!equipment) {
      throw new NotFoundException('设备不存在');
    }

    const now = new Date();
    let nextDueAt = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);
    if (dto.nextDueAt) {
      const parsed = new Date(dto.nextDueAt);
      if (Number.isNaN(parsed.getTime())) {
        throw new BadRequestException('下次保养日期格式不正确');
      }
      nextDueAt = parsed;
    }

    const planNo = await this.numberingService.generateMaintenancePlanNo();

    const plan = await this.prisma.maintenancePlan.create({
      data: {
        planNo,
        equipmentId: dto.equipmentId,
        name: dto.name.trim(),
        periodDays,
        nextDueAt,
        status: 'ACTIVE',
        remarks: dto.remarks,
      },
      include: { equipment: true },
    });

    await this.auditService.log(
      userId,
      'CREATE_MAINTENANCE_PLAN',
      'MaintenancePlan',
      plan.id,
      null,
      { planNo, equipmentId: dto.equipmentId, periodDays, nextDueAt },
    );

    return plan;
  }

  /** 保养计划列表 */
  async findMaintenancePlans(equipmentId?: string, status?: string) {
    const where: any = {};
    if (equipmentId) where.equipmentId = equipmentId;
    if (status) where.status = status;

    return this.prisma.maintenancePlan.findMany({
      where,
      include: { equipment: true },
      orderBy: { nextDueAt: 'asc' },
    });
  }

  /** 逾期保养计划（到期时间已过） */
  async findOverduePlans() {
    return this.prisma.maintenancePlan.findMany({
      where: {
        status: 'ACTIVE',
        nextDueAt: { lte: new Date() },
      },
      include: { equipment: true },
      orderBy: { nextDueAt: 'asc' },
    });
  }

  /** 执行保养：生成记录并顺延计划下次保养时间 */
  async executeMaintenance(
    equipmentId: string,
    dto: ExecuteMaintenanceDto,
    userId: string,
  ) {
    const equipment = await this.prisma.equipment.findUnique({
      where: { id: equipmentId },
    });
    if (!equipment) {
      throw new NotFoundException('设备不存在');
    }

    const type = dto.type || 'ROUTINE';
    if (!MAINTENANCE_TYPES.includes(type)) {
      throw new BadRequestException(`保养类型不合法：${type}`);
    }

    const result = dto.result || 'PASSED';
    if (!MAINTENANCE_RESULTS.includes(result)) {
      throw new BadRequestException(`保养结果不合法：${result}`);
    }

    if (dto.hours !== undefined && dto.hours !== null && Number(dto.hours) < 0) {
      throw new BadRequestException('保养工时不能为负数');
    }

    let plan: any = null;
    if (dto.planId) {
      plan = await this.prisma.maintenancePlan.findUnique({
        where: { id: dto.planId },
      });
      if (!plan) {
        throw new NotFoundException('保养计划不存在');
      }
      if (plan.equipmentId !== equipmentId) {
        throw new BadRequestException('保养计划与设备不匹配');
      }
    }

    const performedAt = dto.performedAt ? new Date(dto.performedAt) : new Date();
    if (Number.isNaN(performedAt.getTime())) {
      throw new BadRequestException('保养日期格式不正确');
    }

    const recordNo = await this.numberingService.generateMaintenanceRecordNo();

    const record = await this.prisma.$transaction(async (tx) => {
      const created = await tx.maintenanceRecord.create({
        data: {
          recordNo,
          equipmentId,
          planId: plan?.id,
          type,
          performedById: dto.performedById || null,
          performedAt,
          hours: dto.hours !== undefined && dto.hours !== null ? dto.hours : null,
          result,
          remarks: dto.remarks,
        },
        include: { plan: true },
      });

      if (plan) {
        await tx.maintenancePlan.update({
          where: { id: plan.id },
          data: {
            lastMaintenanceAt: performedAt,
            nextDueAt: new Date(
              performedAt.getTime() + plan.periodDays * 24 * 60 * 60 * 1000,
            ),
          },
        });
      }

      await tx.equipment.update({
        where: { id: equipmentId },
        data: { status: 'ACTIVE' },
      });

      return created;
    });

    await this.auditService.log(
      userId,
      'EXECUTE_MAINTENANCE',
      'MaintenanceRecord',
      record.id,
      null,
      { recordNo, equipmentId, planId: plan?.id, type, result },
    );

    return record;
  }

  /** 设备保养记录 */
  async findMaintenanceRecords(equipmentId: string) {
    return this.prisma.maintenanceRecord.findMany({
      where: { equipmentId },
      include: { plan: true },
      orderBy: { performedAt: 'desc' },
    });
  }
}