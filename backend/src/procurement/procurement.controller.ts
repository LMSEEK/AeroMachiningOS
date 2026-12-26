import { Body, Controller, Get, Header, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ProcurementService, CreatePurchaseOrderDto, CreatePurchaseOrderItemDto, UpdatePurchaseOrderDto, ReceivePurchaseOrderItemDto } from './procurement.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('采购订单')
@ApiBearerAuth('Authorization')
@Controller('procurement')
@UseGuards(JwtAuthGuard)
export class ProcurementController {
  constructor(private readonly procurementService: ProcurementService) {}

  @ApiOperation({ summary: '创建采购订单' })
  @Post('purchase-orders')
  async createPurchaseOrder(@Body() dto: CreatePurchaseOrderDto, @Req() req: any) {
    return this.procurementService.createPurchaseOrder(dto, req.user.userId);
  }

  @ApiOperation({ summary: 'MRP一键生成采购单（按供应商分组）' })
  @Post('purchase-orders/generate-from-mrp')
  async generateFromMrp(@Body() body: { items: any[] }, @Req() req: any) {
    return this.procurementService.generateFromMrp(body.items, req.user.userId);
  }

  @ApiOperation({ summary: '采购订单列表' })
  @Get('purchase-orders')
  async findPurchaseOrders(@Query('status') status?: string) {
    return this.procurementService.findPurchaseOrders(status);
  }

  @ApiOperation({ summary: '按 ID 查询采购订单' })
  @Get('purchase-orders/:id')
  async findPurchaseOrder(@Param('id') id: string) {
    return this.procurementService.findPurchaseOrder(id);
  }

  @ApiOperation({ summary: '按采购单号查询' })
  @Get('purchase-orders/po-no/:poNo')
  async findByPoNo(@Param('poNo') poNo: string) {
    return this.procurementService.findByPoNo(poNo);
  }

  @ApiOperation({ summary: '添加采购订单明细' })
  @Post('purchase-order-items')
  async addPurchaseOrderItem(@Body() dto: CreatePurchaseOrderItemDto, @Req() req: any) {
    return this.procurementService.addPurchaseOrderItem(dto, req.user.userId);
  }

  @ApiOperation({ summary: '更新采购订单' })
  @Patch('purchase-orders/:id')
  async updatePurchaseOrder(@Param('id') id: string, @Body() dto: UpdatePurchaseOrderDto, @Req() req: any) {
    return this.procurementService.updatePurchaseOrder(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '提交采购订单评审' })
  @Post('purchase-orders/:id/submit')
  async submitPurchaseOrder(@Param('id') id: string, @Req() req: any) {
    return this.procurementService.submitPurchaseOrder(id, req.user.userId);
  }

  @ApiOperation({ summary: '审批采购订单' })
  @Post('purchase-orders/:id/approve')
  async approvePurchaseOrder(@Param('id') id: string, @Req() req: any) {
    return this.procurementService.approvePurchaseOrder(id, req.user.userId);
  }

  @ApiOperation({ summary: '驳回采购订单（可修改后重新提交）' })
  @Post('purchase-orders/:id/reject')
  async rejectPurchaseOrder(@Param('id') id: string, @Body() body: { reason?: string }, @Req() req: any) {
    return this.procurementService.rejectPurchaseOrder(id, req.user.userId, body?.reason);
  }

  @ApiOperation({ summary: '采购订单收货' })
  @Post('purchase-orders/:id/receive')
  async receivePurchaseOrder(@Param('id') id: string, @Body() body: { items: ReceivePurchaseOrderItemDto[] }, @Req() req: any) {
    return this.procurementService.receivePurchaseOrder(id, body.items, req.user.userId);
  }

  /** 采购订单明细 CSV 导出 */
  @ApiOperation({ summary: '采购订单明细 CSV 导出' })
  @Get('export/purchase-orders')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="purchase-orders.csv"')
  async exportPurchaseOrders() {
    const orders = await this.procurementService.findPurchaseOrders();
    const rows: (string | number)[][] = [
      ['采购单号', '供应商', '状态', '要求到货日期', '物料编码', '物料名称', '数量', '单价', '已收数量'],
    ];
    for (const po of orders) {
      if (!po.items || po.items.length === 0) {
        rows.push([
          po.poNo,
          po.supplier?.name || '',
          po.status,
          po.requiredDate ? new Date(po.requiredDate).toISOString().slice(0, 10) : '',
          '',
          '',
          '',
          '',
          '',
        ]);
        continue;
      }
      for (const item of po.items) {
        rows.push([
          po.poNo,
          po.supplier?.name || '',
          po.status,
          po.requiredDate ? new Date(po.requiredDate).toISOString().slice(0, 10) : '',
          item.material?.code || '',
          item.material?.name || '',
          Number(item.quantity),
          Number(item.unitPrice),
          Number(item.receivedQty),
        ]);
      }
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