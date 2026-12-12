import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SalesOrderService, CreateSalesOrderDto, UpdateSalesOrderDto } from './sales-order.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('销售订单')
@ApiBearerAuth('Authorization')
@Controller('sales-orders')
@UseGuards(JwtAuthGuard)
export class SalesOrderController {
  constructor(private readonly salesOrderService: SalesOrderService) {}

  @ApiOperation({ summary: '创建销售订单' })
  @Post()
  async create(@Body() dto: CreateSalesOrderDto, @Req() req: any) {
    return this.salesOrderService.create(dto, req.user.userId);
  }

  @ApiOperation({ summary: '销售订单列表' })
  @Get()
  async findAll(@Query('status') status?: string) {
    return this.salesOrderService.findAll(status);
  }

  @ApiOperation({ summary: '按 ID 查询销售订单' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.salesOrderService.findOne(id);
  }

  @ApiOperation({ summary: '按订单号查询' })
  @Get('order-no/:orderNo')
  async findByOrderNo(@Param('orderNo') orderNo: string) {
    return this.salesOrderService.findByOrderNo(orderNo);
  }

  @ApiOperation({ summary: '更新销售订单' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateSalesOrderDto, @Req() req: any) {
    return this.salesOrderService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '提交销售订单评审' })
  @Post(':id/submit-review')
  async submitReview(@Param('id') id: string, @Req() req: any) {
    return this.salesOrderService.submitReview(id, req.user.userId);
  }

  @ApiOperation({ summary: '下达销售订单' })
  @Post(':id/release')
  async releaseOrder(@Param('id') id: string, @Req() req: any) {
    return this.salesOrderService.releaseOrder(id, req.user.userId);
  }

  @ApiOperation({ summary: '关闭销售订单' })
  @Post(':id/close')
  async closeOrder(@Param('id') id: string, @Req() req: any) {
    return this.salesOrderService.closeOrder(id, req.user.userId);
  }

  @ApiOperation({ summary: '按工艺路线生成生产工单' })
  @Post(':id/generate-production')
  async generateProduction(@Param('id') id: string, @Req() req: any) {
    return this.salesOrderService.generateProductionFromRouting(id, req.user.userId);
  }
}