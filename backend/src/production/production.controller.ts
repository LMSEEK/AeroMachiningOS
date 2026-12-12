import { Body, Controller, Get, Header, Param, Post, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ProductionService, CreateProductionOrderDto, CreateWorkOrderDto, ProductionReportDto } from './production.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { FileKitGuard } from '../common/guards/file-kit.guard';

@ApiTags('生产工单')
@ApiBearerAuth('Authorization')
@Controller('production')
@UseGuards(JwtAuthGuard)
export class ProductionController {
  constructor(private readonly productionService: ProductionService) {}

  @ApiOperation({ summary: '创建生产订单' })
  @Post('production-orders')
  async createProductionOrder(@Body() dto: CreateProductionOrderDto, @Req() req: any) {
    return this.productionService.createProductionOrder(dto, req.user.userId);
  }

  @ApiOperation({ summary: '生产订单列表' })
  @Get('production-orders')
  async findProductionOrders(@Query('status') status?: string) {
    return this.productionService.findProductionOrders(status);
  }

  @ApiOperation({ summary: '按 ID 查询生产订单' })
  @Get('production-orders/:id')
  async findProductionOrder(@Param('id') id: string) {
    return this.productionService.findProductionOrder(id);
  }

  @ApiOperation({ summary: '下达生产订单' })
  @Post('production-orders/:id/release')
  async releaseProductionOrder(@Param('id') id: string, @Req() req: any) {
    return this.productionService.releaseProductionOrder(id, req.user.userId);
  }

  @ApiOperation({ summary: '创建工单' })
  @Post('work-orders')
  async createWorkOrder(@Body() dto: CreateWorkOrderDto, @Req() req: any) {
    return this.productionService.createWorkOrder(dto, req.user.userId);
  }

  @ApiOperation({ summary: '工单列表' })
  @Get('work-orders')
  async findWorkOrders(
    @Query('productionOrderId') productionOrderId?: string,
    @Query('status') status?: string,
    @Query('salesOrderId') salesOrderId?: string,
  ) {
    return this.productionService.findWorkOrders(productionOrderId, status, salesOrderId);
  }

  @ApiOperation({ summary: '按 ID 查询工单' })
  @Get('work-orders/:id')
  async findWorkOrder(@Param('id') id: string) {
    return this.productionService.findWorkOrder(id);
  }

  @ApiOperation({ summary: '派工（分配操作员）' })
  @Post('work-orders/:id/dispatch')
  async dispatchWorkOrder(@Param('id') id: string, @Body() body: { operatorId: string }, @Req() req: any) {
    return this.productionService.dispatchWorkOrder(id, body.operatorId, req.user.userId);
  }

  @ApiOperation({ summary: '开工' })
  @Post('work-orders/:id/start')
  @UseGuards(FileKitGuard)
  async startWorkOrder(@Param('id') id: string, @Req() req: any) {
    return this.productionService.startWorkOrder(id, req.user.userId);
  }

  @ApiOperation({ summary: '暂停工单' })
  @Post('work-orders/:id/pause')
  async pauseWorkOrder(@Param('id') id: string, @Req() req: any) {
    return this.productionService.pauseWorkOrder(id, req.user.userId);
  }

  @ApiOperation({ summary: '恢复工单' })
  @Post('work-orders/:id/resume')
  async resumeWorkOrder(@Param('id') id: string, @Req() req: any) {
    return this.productionService.resumeWorkOrder(id, req.user.userId);
  }

  @ApiOperation({ summary: '挂起工单' })
  @Post('work-orders/:id/hold')
  async holdWorkOrder(@Param('id') id: string, @Body() body: { reason: string }, @Req() req: any) {
    return this.productionService.holdWorkOrder(id, body.reason, req.user.userId);
  }

  @ApiOperation({ summary: '解挂' })
  @Post('work-orders/:id/release-from-hold')
  async releaseWorkOrderFromHold(@Param('id') id: string, @Req() req: any) {
    return this.productionService.releaseWorkOrderFromHold(id, req.user.userId);
  }

  @ApiOperation({ summary: '完工' })
  @Post('work-orders/:id/complete')
  async completeWorkOrder(@Param('id') id: string, @Req() req: any) {
    return this.productionService.completeWorkOrder(id, req.user.userId);
  }

  @ApiOperation({ summary: '报废工单' })
  @Post('work-orders/:id/scrap')
  async scrapWorkOrder(@Param('id') id: string, @Body() body: { reason: string }, @Req() req: any) {
    return this.productionService.scrapWorkOrder(id, body.reason, req.user.userId);
  }

  @ApiOperation({ summary: '取消工单' })
  @Post('work-orders/:id/cancel')
  async cancelWorkOrder(@Param('id') id: string, @Req() req: any) {
    return this.productionService.cancelWorkOrder(id, req.user.userId);
  }

  @ApiOperation({ summary: '绑定物料批次到工单' })
  @Post('work-orders/:id/bind-material-lot')
  async bindMaterialLot(@Param('id') id: string, @Body() body: { materialLotId: string }, @Req() req: any) {
    return this.productionService.bindMaterialLot(id, body.materialLotId, req.user.userId);
  }

  /** 工单批次消耗：支持一个工单消耗多个批次 */
  @ApiOperation({ summary: '工单消耗物料批次' })
  @Post('work-orders/:id/consume-lot')
  async consumeMaterialLot(
    @Param('id') id: string,
    @Body() body: { materialLotId: string; quantity: number; remarks?: string },
    @Req() req: any,
  ) {
    return this.productionService.consumeMaterialLot(
      id,
      body.materialLotId,
      body.quantity,
      body.remarks,
      req.user.userId,
    );
  }

  @ApiOperation({ summary: '更新工单设备' })
  @Patch('work-orders/:id/equipment')
  async updateWorkOrderEquipment(@Param('id') id: string, @Body() body: { equipmentId: string }, @Req() req: any) {
    return this.productionService.updateWorkOrderEquipment(id, body.equipmentId, req.user.userId);
  }

  @ApiOperation({ summary: '报工录入' })
  @Post('reports')
  async reportProduction(@Body() dto: ProductionReportDto, @Req() req: any) {
    return this.productionService.reportProduction(dto, req.user.userId);
  }

  /** 工时差异汇总（按工作中心） */
  @ApiOperation({ summary: '工时差异汇总（按工作中心）' })
  @Get('work-hours/summary')
  async getWorkHoursSummary(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.productionService.getWorkHoursSummary(startDate, endDate);
  }

  /** 工单列表 CSV 导出 */
  @ApiOperation({ summary: '工单列表 CSV 导出' })
  @Get('export/work-orders')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="work-orders.csv"')
  async exportWorkOrders(@Query('status') status?: string) {
    const workOrders = await this.productionService.findWorkOrders(undefined, status);
    const rows: (string | number)[][] = [
      ['工单号', '销售订单', '客户', '工序号', '工序名称', '状态', '计划数量', '完工数量', '合格数', '不良数', '设备', '批次号', '炉批号', '开工时间', '完工时间'],
    ];
    for (const wo of workOrders) {
      rows.push([
        wo.workOrderNo,
        wo.productionOrder?.salesOrder?.orderNo || '',
        wo.productionOrder?.salesOrder?.customer?.name || '',
        wo.operationNo,
        wo.operationName,
        wo.status,
        Number(wo.plannedQty),
        Number(wo.completedQty),
        Number(wo.goodQty),
        Number(wo.defectQty),
        wo.equipment?.name || '',
        wo.materialLot?.lotNo || '',
        wo.materialLot?.heatNo || '',
        wo.startedAt ? new Date(wo.startedAt).toISOString().slice(0, 19).replace('T', ' ') : '',
        wo.completedAt ? new Date(wo.completedAt).toISOString().slice(0, 19).replace('T', ' ') : '',
      ]);
    }
    return '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  }
}

/** CSV 单元格转义 */
function csvCell(value: string | number): string {
  const text = String(value ?? '');
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}
