import { Controller, Get, Put, Post, Param, Body, Query, HttpException, HttpStatus } from '@nestjs/common';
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

    // 查询所有设备（作为甘特图行，含 FAULT 以便前端显示"修复"入口）
    const equipments = await this.prisma.equipment.findMany({
      select: { id: true, code: true, name: true, status: true },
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
      equipments: equipments.map(e => ({ id: e.id, code: e.code, name: e.name, status: e.status })),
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

  @Post('work-orders/:id/shift')
  @ApiOperation({ summary: '工单延期：本工单推迟 N 天，同设备后续工单自动顺延' })
  async shiftWorkOrder(
    @Param('id') id: string,
    @Body() body: { delayDays: number },
  ) {
    const delayDays = body.delayDays || 1
    const wo = await this.prisma.workOrder.findUnique({
      where: { id },
      select: { id: true, workOrderNo: true, scheduledStart: true, scheduledEnd: true, equipmentId: true },
    })
    if (!wo?.scheduledStart || !wo?.scheduledEnd) {
      throw new HttpException('该工单无排程时间', HttpStatus.BAD_REQUEST)
    }

    // 1. 推迟本工单
    const newStart = new Date(wo.scheduledStart)
    newStart.setDate(newStart.getDate() + delayDays)
    const newEnd = new Date(wo.scheduledEnd)
    newEnd.setDate(newEnd.getDate() + delayDays)
    await this.prisma.workOrder.update({
      where: { id },
      data: { scheduledStart: newStart, scheduledEnd: newEnd },
    })

    // 2. 找同设备、排在该工单之后的所有工单（按 scheduledStart 排序）
    const followers = await this.prisma.workOrder.findMany({
      where: {
        id: { not: id },
        equipmentId: wo.equipmentId || undefined,
        scheduledStart: { not: null, gte: wo.scheduledStart },
        scheduledEnd: { not: null },
      },
      orderBy: { scheduledStart: 'asc' },
      select: { id: true, workOrderNo: true, scheduledStart: true, scheduledEnd: true },
    })

    // 3. 后续工单全部顺延 delayDays
    const shifted: any[] = []
    for (const f of followers) {
      const fs = new Date(f.scheduledStart!)
      fs.setDate(fs.getDate() + delayDays)
      const fe = new Date(f.scheduledEnd!)
      fe.setDate(fe.getDate() + delayDays)
      await this.prisma.workOrder.update({
        where: { id: f.id },
        data: { scheduledStart: fs, scheduledEnd: fe },
      })
      shifted.push({ workOrderNo: f.workOrderNo, newStart: fs, newEnd: fe })
    }

    return {
      success: true,
      shifted: { workOrderNo: wo.workOrderNo, newStart, newEnd },
      followers: shifted,
      followerCount: shifted.length,
    }
  }

  @Post('equipment/:id/fault')
  @ApiOperation({ summary: '设备故障停机：该设备上所有未开始工单自动取消' })
  async equipmentFault(
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    const eq = await this.prisma.equipment.findUnique({
      where: { id },
      select: { id: true, code: true, name: true, status: true },
    })
    if (!eq) throw new HttpException('设备不存在', HttpStatus.NOT_FOUND)

    // 设备状态改为 FAULT
    await this.prisma.equipment.update({
      where: { id },
      data: { status: 'FAULT' },
    })

    // 取消该设备上未开始的工单（CREATED / DISPATCHED，未 RUNNING/COMPLETED）
    const cancelable = await this.prisma.workOrder.findMany({
      where: {
        equipmentId: id,
        status: { in: ['CREATED', 'DISPATCHED'] },
        scheduledStart: { not: null },
      },
      select: { id: true, workOrderNo: true, status: true },
    })

    const cancelled: any[] = []
    for (const w of cancelable) {
      await this.prisma.workOrder.update({
        where: { id: w.id },
        data: { status: 'CANCELLED', scheduledStart: null, scheduledEnd: null },
      })
      cancelled.push({ workOrderNo: w.workOrderNo, reason: body.reason || '设备故障停机' })
    }

    // RUNNING 工单改为 PAUSED
    const running = await this.prisma.workOrder.findMany({
      where: { equipmentId: id, status: 'RUNNING' },
      select: { id: true, workOrderNo: true },
    })
    const paused: any[] = []
    for (const w of running) {
      await this.prisma.workOrder.update({
        where: { id: w.id },
        data: { status: 'PAUSED' },
      })
      paused.push({ workOrderNo: w.workOrderNo })
    }

    return {
      success: true,
      equipment: { code: eq.code, name: eq.name, oldStatus: eq.status, newStatus: 'FAULT' },
      cancelledCount: cancelled.length,
      cancelled,
      pausedCount: paused.length,
      paused,
    }
  }

  @Post('equipment/:id/repair')
  @ApiOperation({ summary: '设备修复复产：FAULT 设备恢复为 ACTIVE' })
  async equipmentRepair(@Param('id') id: string) {
    const eq = await this.prisma.equipment.findUnique({
      where: { id },
      select: { id: true, code: true, name: true, status: true },
    })
    if (!eq) throw new HttpException('设备不存在', HttpStatus.NOT_FOUND)
    if (eq.status !== 'FAULT') {
      throw new HttpException(`设备当前状态为 ${eq.status}，无需修复`, HttpStatus.BAD_REQUEST)
    }

    await this.prisma.equipment.update({
      where: { id },
      data: { status: 'ACTIVE' },
    })

    return {
      success: true,
      equipment: { code: eq.code, name: eq.name, oldStatus: 'FAULT', newStatus: 'ACTIVE' },
    }
  }
}
