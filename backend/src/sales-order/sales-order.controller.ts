import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { SalesOrderService, CreateSalesOrderDto, UpdateSalesOrderDto } from './sales-order.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('sales-orders')
@UseGuards(JwtAuthGuard)
export class SalesOrderController {
  constructor(private readonly salesOrderService: SalesOrderService) {}

  @Post()
  async create(@Body() dto: CreateSalesOrderDto, @Req() req: any) {
    return this.salesOrderService.create(dto, req.user.userId);
  }

  @Get()
  async findAll(@Query('status') status?: string) {
    return this.salesOrderService.findAll(status);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.salesOrderService.findOne(id);
  }

  @Get('order-no/:orderNo')
  async findByOrderNo(@Param('orderNo') orderNo: string) {
    return this.salesOrderService.findByOrderNo(orderNo);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateSalesOrderDto, @Req() req: any) {
    return this.salesOrderService.update(id, dto, req.user.userId);
  }

  @Post(':id/submit-review')
  async submitReview(@Param('id') id: string, @Req() req: any) {
    return this.salesOrderService.submitReview(id, req.user.userId);
  }

  @Post(':id/release')
  async releaseOrder(@Param('id') id: string, @Req() req: any) {
    return this.salesOrderService.releaseOrder(id, req.user.userId);
  }

  @Post(':id/close')
  async closeOrder(@Param('id') id: string, @Req() req: any) {
    return this.salesOrderService.closeOrder(id, req.user.userId);
  }

  @Post(':id/generate-production')
  async generateProduction(@Param('id') id: string, @Req() req: any) {
    return this.salesOrderService.generateProductionFromRouting(id, req.user.userId);
  }
}