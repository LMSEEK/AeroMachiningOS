import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  IqcService,
  IqcItemDto,
  CompleteIqcDto,
  CreateInspectionPlanDto,
  UpdateInspectionPlanDto,
} from './iqc.service';

@Controller('quality/iqc')
@UseGuards(JwtAuthGuard)
export class IqcController {
  constructor(private readonly iqcService: IqcService) {}

  // ── 检验方案（静态路由必须放在 :id 之前）──
  @Get('plans')
  async findPlans(@Query('materialId') materialId?: string) {
    return this.iqcService.findPlans(materialId);
  }

  @Post('plans')
  async createPlan(@Body() dto: CreateInspectionPlanDto, @Req() req: any) {
    return this.iqcService.createPlan(dto, req.user.userId);
  }

  @Patch('plans/:id')
  async updatePlan(@Param('id') id: string, @Body() dto: UpdateInspectionPlanDto, @Req() req: any) {
    return this.iqcService.updatePlan(id, dto, req.user.userId);
  }

  @Delete('plans/:id')
  async removePlan(@Param('id') id: string, @Req() req: any) {
    return this.iqcService.removePlan(id, req.user.userId);
  }

  // ── 来料检验记录 ──
  @Get()
  async findAll(@Query('status') status?: string, @Query('purchaseOrderId') purchaseOrderId?: string) {
    return this.iqcService.findIqcRecords(status, purchaseOrderId);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.iqcService.findIqc(id);
  }

  @Post(':id/items')
  async addItem(@Param('id') id: string, @Body() dto: IqcItemDto, @Req() req: any) {
    return this.iqcService.addItem(id, dto, req.user.userId);
  }

  @Patch(':id/items/:itemId')
  async updateItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: Partial<IqcItemDto>,
    @Req() req: any,
  ) {
    return this.iqcService.updateItem(id, itemId, dto, req.user.userId);
  }

  @Delete(':id/items/:itemId')
  async deleteItem(@Param('id') id: string, @Param('itemId') itemId: string, @Req() req: any) {
    return this.iqcService.deleteItem(id, itemId, req.user.userId);
  }

  @Post(':id/complete')
  async complete(@Param('id') id: string, @Body() dto: CompleteIqcDto, @Req() req: any) {
    return this.iqcService.complete(id, dto, req.user.userId);
  }
}
