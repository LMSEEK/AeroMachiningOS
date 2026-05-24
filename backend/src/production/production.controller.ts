import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ProductionService, CreateProductionOrderDto, CreateWorkOrderDto, ProductionReportDto } from './production.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('production')
@UseGuards(JwtAuthGuard)
export class ProductionController {
  constructor(private readonly productionService: ProductionService) {}

  @Post('production-orders')
  async createProductionOrder(@Body() dto: CreateProductionOrderDto, @Req() req: any) {
    return this.productionService.createProductionOrder(dto, req.user.userId);
  }

  @Get('production-orders')
  async findProductionOrders(@Query('status') status?: string) {
    return this.productionService.findProductionOrders(status);
  }

  @Get('production-orders/:id')
  async findProductionOrder(@Param('id') id: string) {
    return this.productionService.findProductionOrder(id);
  }

  @Post('production-orders/:id/release')
  async releaseProductionOrder(@Param('id') id: string, @Req() req: any) {
    return this.productionService.releaseProductionOrder(id, req.user.userId);
  }

  @Post('work-orders')
  async createWorkOrder(@Body() dto: CreateWorkOrderDto, @Req() req: any) {
    return this.productionService.createWorkOrder(dto, req.user.userId);
  }

  @Get('work-orders')
  async findWorkOrders(@Query('productionOrderId') productionOrderId?: string, @Query('status') status?: string) {
    return this.productionService.findWorkOrders(productionOrderId, status);
  }

  @Get('work-orders/:id')
  async findWorkOrder(@Param('id') id: string) {
    return this.productionService.findWorkOrder(id);
  }

  @Post('work-orders/:id/dispatch')
  async dispatchWorkOrder(@Param('id') id: string, @Body() body: { operatorId: string }, @Req() req: any) {
    return this.productionService.dispatchWorkOrder(id, body.operatorId, req.user.userId);
  }

  @Post('work-orders/:id/start')
  async startWorkOrder(@Param('id') id: string, @Req() req: any) {
    return this.productionService.startWorkOrder(id, req.user.userId);
  }

  @Post('work-orders/:id/complete')
  async completeWorkOrder(@Param('id') id: string, @Req() req: any) {
    return this.productionService.completeWorkOrder(id, req.user.userId);
  }

  @Post('reports')
  async reportProduction(@Body() dto: ProductionReportDto, @Req() req: any) {
    return this.productionService.reportProduction(dto, req.user.userId);
  }
}