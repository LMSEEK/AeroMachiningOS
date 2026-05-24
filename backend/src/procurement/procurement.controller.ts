import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ProcurementService, CreatePurchaseOrderDto, CreatePurchaseOrderItemDto, UpdatePurchaseOrderDto } from './procurement.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('procurement')
@UseGuards(JwtAuthGuard)
export class ProcurementController {
  constructor(private readonly procurementService: ProcurementService) {}

  @Post('purchase-orders')
  async createPurchaseOrder(@Body() dto: CreatePurchaseOrderDto, @Req() req: any) {
    return this.procurementService.createPurchaseOrder(dto, req.user.userId);
  }

  @Get('purchase-orders')
  async findPurchaseOrders(@Query('status') status?: string) {
    return this.procurementService.findPurchaseOrders(status);
  }

  @Get('purchase-orders/:id')
  async findPurchaseOrder(@Param('id') id: string) {
    return this.procurementService.findPurchaseOrder(id);
  }

  @Get('purchase-orders/po-no/:poNo')
  async findByPoNo(@Param('poNo') poNo: string) {
    return this.procurementService.findByPoNo(poNo);
  }

  @Post('purchase-order-items')
  async addPurchaseOrderItem(@Body() dto: CreatePurchaseOrderItemDto, @Req() req: any) {
    return this.procurementService.addPurchaseOrderItem(dto, req.user.userId);
  }

  @Patch('purchase-orders/:id')
  async updatePurchaseOrder(@Param('id') id: string, @Body() dto: UpdatePurchaseOrderDto, @Req() req: any) {
    return this.procurementService.updatePurchaseOrder(id, dto, req.user.userId);
  }

  @Post('purchase-orders/:id/submit')
  async submitPurchaseOrder(@Param('id') id: string, @Req() req: any) {
    return this.procurementService.submitPurchaseOrder(id, req.user.userId);
  }

  @Post('purchase-orders/:id/receive')
  async receivePurchaseOrder(@Param('id') id: string, @Body() body: { items: { itemId: string; receivedQty: number }[] }, @Req() req: any) {
    return this.procurementService.receivePurchaseOrder(id, body.items, req.user.userId);
  }
}