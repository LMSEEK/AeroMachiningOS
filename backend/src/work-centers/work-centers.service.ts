import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';

export interface CreateWorkCenterDto {
  code: string;
  name: string;
  department?: string;
  dailyCapacityHours?: number;
  description?: string;
  status?: string;
}

export interface UpdateWorkCenterDto {
  code?: string;
  name?: string;
  department?: string;
  dailyCapacityHours?: number;
  description?: string;
  status?: string;
}

@Injectable()
export class WorkCentersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateWorkCenterDto, userId: string) {
    if (!dto.code?.trim() || !dto.name?.trim()) {
      throw new BadRequestException('工作中心编码和名称必填');
    }
    if (dto.dailyCapacityHours !== undefined && dto.dailyCapacityHours <= 0) {
      throw new BadRequestException('日产能工时必须大于 0');
    }

    const existing = await this.prisma.workCenter.findUnique({ where: { code: dto.code.trim() } });
    if (existing) {
      throw new ConflictException('工作中心编码已存在');
    }

    const workCenter = await this.prisma.workCenter.create({
      data: {
        code: dto.code.trim(),
        name: dto.name.trim(),
        department: dto.department,
        dailyCapacityHours: dto.dailyCapacityHours ?? 8,
        description: dto.description,
        status: dto.status || 'ACTIVE',
      },
    });

    await this.auditService.log(userId, 'CREATE_WORK_CENTER', 'WorkCenter', workCenter.id, null, dto);
    return workCenter;
  }

  async findAll(status?: string) {
    const where: any = {};
    if (status) where.status = status;
    return this.prisma.workCenter.findMany({ where, orderBy: { code: 'asc' } });
  }

  async findOne(id: string) {
    const workCenter = await this.prisma.workCenter.findUnique({ where: { id } });
    if (!workCenter) {
      throw new NotFoundException('工作中心不存在');
    }
    return workCenter;
  }

  async update(id: string, dto: UpdateWorkCenterDto, userId: string) {
    const existing = await this.prisma.workCenter.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('工作中心不存在');
    }
    if (dto.dailyCapacityHours !== undefined && dto.dailyCapacityHours <= 0) {
      throw new BadRequestException('日产能工时必须大于 0');
    }
    if (dto.code && dto.code !== existing.code) {
      const duplicated = await this.prisma.workCenter.findUnique({ where: { code: dto.code } });
      if (duplicated) {
        throw new ConflictException('工作中心编码已存在');
      }
    }

    const updated = await this.prisma.workCenter.update({
      where: { id },
      data: dto,
    });

    await this.auditService.log(userId, 'UPDATE_WORK_CENTER', 'WorkCenter', id, existing as any, dto);
    return updated;
  }

  async deactivate(id: string, userId: string) {
    const existing = await this.prisma.workCenter.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('工作中心不存在');
    }

    const updated = await this.prisma.workCenter.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });

    await this.auditService.log(
      userId,
      'DEACTIVATE_WORK_CENTER',
      'WorkCenter',
      id,
      { status: existing.status },
      { status: 'INACTIVE' },
    );
    return updated;
  }

  /** 按工作中心统计在制工单剩余工时与负荷天数 */
  async getCapacityLoad() {
    const centers = await this.prisma.workCenter.findMany({ orderBy: { code: 'asc' } });
    const workOrders = await this.prisma.workOrder.findMany({
      where: {
        status: { notIn: ['COMPLETED', 'CANCELLED', 'SCRAPPED'] },
        workCenter: { not: null },
      },
    });

    const itemMap = new Map<string, any>();
    for (const center of centers) {
      itemMap.set(center.code, {
        id: center.id,
        code: center.code,
        name: center.name,
        department: center.department,
        dailyCapacityHours: center.dailyCapacityHours.toNumber(),
        status: center.status,
        workOrderCount: 0,
        openQty: 0,
        remainingHours: 0,
      });
    }

    for (const workOrder of workOrders) {
      const code = (workOrder.workCenter || '').trim() || '未指定';
      let item = itemMap.get(code);
      if (!item) {
        item = {
          id: null,
          code,
          name: '未建档',
          department: null,
          dailyCapacityHours: null,
          status: 'UNREGISTERED',
          workOrderCount: 0,
          openQty: 0,
          remainingHours: 0,
        };
        itemMap.set(code, item);
      }
      const openQty = Math.max(
        workOrder.plannedQty.toNumber() - workOrder.completedQty.toNumber(),
        0,
      );
      item.workOrderCount += 1;
      item.openQty += openQty;
      item.remainingHours += (workOrder.standardHours?.toNumber() ?? 0) * openQty;
    }

    const items = Array.from(itemMap.values())
      .map((item) => {
        const remainingHours = Number(item.remainingHours.toFixed(2));
        return {
          ...item,
          openQty: Number(item.openQty.toFixed(2)),
          remainingHours,
          loadDays:
            item.dailyCapacityHours && item.dailyCapacityHours > 0
              ? Number((remainingHours / item.dailyCapacityHours).toFixed(1))
              : null,
        };
      })
      .sort((a, b) => b.remainingHours - a.remainingHours);

    return {
      summary: {
        workCenterCount: centers.length,
        activeCount: centers.filter((center) => center.status === 'ACTIVE').length,
        openWorkOrderCount: workOrders.length,
        totalRemainingHours: Number(
          items.reduce((total, item) => total + item.remainingHours, 0).toFixed(2),
        ),
      },
      items,
    };
  }
}
