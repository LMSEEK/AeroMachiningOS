import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  IqcService,
  IqcItemDto,
  CompleteIqcDto,
  CreateInspectionPlanDto,
  UpdateInspectionPlanDto,
} from './iqc.service';

@ApiTags('质量-来料检验 IQC')
@ApiBearerAuth('Authorization')
@Controller('quality/iqc')
@UseGuards(JwtAuthGuard)
export class IqcController {
  constructor(private readonly iqcService: IqcService) {}

  // ── 检验方案（静态路由必须放在 :id 之前）──
  @ApiOperation({ summary: 'IQC 检验方案列表' })
  @Get('plans')
  async findPlans(@Query('materialId') materialId?: string) {
    return this.iqcService.findPlans(materialId);
  }

  @ApiOperation({ summary: '创建 IQC 检验方案' })
  @Post('plans')
  async createPlan(@Body() dto: CreateInspectionPlanDto, @Req() req: any) {
    return this.iqcService.createPlan(dto, req.user.userId);
  }

  @ApiOperation({ summary: '更新 IQC 检验方案' })
  @Patch('plans/:id')
  async updatePlan(@Param('id') id: string, @Body() dto: UpdateInspectionPlanDto, @Req() req: any) {
    return this.iqcService.updatePlan(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '删除 IQC 检验方案' })
  @Delete('plans/:id')
  async removePlan(@Param('id') id: string, @Req() req: any) {
    return this.iqcService.removePlan(id, req.user.userId);
  }

  // ── 来料检验记录 ──
  @ApiOperation({ summary: '来料检验记录列表' })
  @Get()
  async findAll(@Query('status') status?: string, @Query('purchaseOrderId') purchaseOrderId?: string) {
    return this.iqcService.findIqcRecords(status, purchaseOrderId);
  }

  @ApiOperation({ summary: '按 ID 查询来料检验' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.iqcService.findIqc(id);
  }

  @ApiOperation({ summary: '添加 IQC 检验项' })
  @Post(':id/items')
  async addItem(@Param('id') id: string, @Body() dto: IqcItemDto, @Req() req: any) {
    return this.iqcService.addItem(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '更新 IQC 检验项' })
  @Patch(':id/items/:itemId')
  async updateItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: Partial<IqcItemDto>,
    @Req() req: any,
  ) {
    return this.iqcService.updateItem(id, itemId, dto, req.user.userId);
  }

  @ApiOperation({ summary: '删除 IQC 检验项' })
  @Delete(':id/items/:itemId')
  async deleteItem(@Param('id') id: string, @Param('itemId') itemId: string, @Req() req: any) {
    return this.iqcService.deleteItem(id, itemId, req.user.userId);
  }

  @ApiOperation({ summary: '完成 IQC 检验（判定合格/不合格）' })
  @Post(':id/complete')
  async complete(@Param('id') id: string, @Body() dto: CompleteIqcDto, @Req() req: any) {
    return this.iqcService.complete(id, dto, req.user.userId);
  }
}
