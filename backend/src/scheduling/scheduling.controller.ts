import { Controller, Get, Put, Param, Body, Query, HttpException, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('scheduling')
@Controller('scheduling')
export class SchedulingController {
  constructor(private prisma: PrismaService) {}

  @Get('gantt')
  @ApiOperation({ summary: '生产排程甘特图数据' })
  async getGantt(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const start = startDate ? new Date(startDate) : new Date();
    const end = endDate ? new Date(endDate) : new Date(Date.now() + 14 * 24 * 3600 * 1000);

    // 查询有排程时间的工单
    const workOrders = await this.prisma.workOrder.findMany({
      where: {
        scheduledStart: { not: null, gte: start, lte: end },
        scheduledEnd: { not: null },
      },
      include: {
        product: { select: { code: true, name: true } },
        equipment: { select: { code: true, name: true } },
      },
      orderBy: { scheduledStart: 'asc' },
    });

    // 查询所有设备（作为甘特图行）
    const equipments = await this.prisma.equipment.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, code: true, name: true },
      orderBy: { code: 'asc' },
    });

    // 组装甘特图数据：按设备分组工单
    const bars = workOrders.map(wo => ({
      id: wo.id,
      workOrderNo: wo.workOrderNo,
      productCode: wo.product?.code,
      productName: wo.product?.name,
      equipmentId: wo.equipmentId,
      equipmentCode: wo.equipment?.code,
      start: wo.scheduledStart,
      end: wo.scheduledEnd,
      status: wo.status,
      quantity: Number(wo.quantity),
    }));

    return {
      equipments: equipments.map(e => ({ id: e.id, code: e.code, name: e.name })),
      bars,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
    };
  }

  @Put('work-orders/:id/schedule')
  @ApiOperation({ summary: '更新工单排程时间（甘特图拖拽）' })
  async updateSchedule(
    @Param('id') id: string,
    @Body() body: { scheduledStart: string; scheduledEnd: string; equipmentId?: string },
  ) {
    const start = new Date(body.scheduledStart)
    const end = new Date(body.scheduledEnd)

    // 确定目标设备
    let equipmentId = body.equipmentId
    if (!equipmentId) {
      const current = await this.prisma.workOrder.findUnique({ where: { id }, select: { equipmentId: true } })
      equipmentId = current?.equipmentId || undefined
    }

    // 冲突检测：同设备 + 时间重叠 + 非自身 + 有排程时间
    if (equipmentId) {
      const conflicts = await this.prisma.workOrder.findMany({
        where: {
          id: { not: id },
          equipmentId,
          scheduledStart: { not: null },
          scheduledEnd: { not: null },
          AND: [
            { scheduledStart: { lt: end } },
            { scheduledEnd: { gt: start } },
          ],
        },
        select: { id: true, workOrderNo: true, scheduledStart: true, scheduledEnd: true, status: true },
      })
      if (conflicts.length > 0) {
        throw new HttpException(
          {
            message: `排程冲突：该设备此时间段已被 ${conflicts.length} 个工单占用`,
            conflicts: conflicts.map(c => ({
              workOrderNo: c.workOrderNo,
              start: c.scheduledStart,
              end: c.scheduledEnd,
              status: c.status,
            })),
          },
          HttpStatus.CONFLICT,
        )
      }
    }

    const updated = await this.prisma.workOrder.update({
      where: { id },
      data: { scheduledStart: start, scheduledEnd: end, equipmentId: equipmentId || undefined },
      select: { id: true, workOrderNo: true, scheduledStart: true, scheduledEnd: true, equipmentId: true },
    })
    return { success: true, data: updated }
  }
}
