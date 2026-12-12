import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { MrpService } from './mrp.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('MRP 物料需求计划')
@ApiBearerAuth('Authorization')
@Controller('mrp')
@UseGuards(JwtAuthGuard)
export class MrpController {
  constructor(private readonly mrpService: MrpService) {}

  /** 完整 MRP：多级 BOM 展开 + 提前期倒排 + 采购/生产净需求 */
  @ApiOperation({ summary: '运行完整 MRP（多级 BOM 展开 + 提前期倒排）' })
  @Post('run-full')
  async runFullMrp(@Req() req: any) {
    return this.mrpService.runFullMrp(req.user.userId);
  }

  /** 单层聚合 MRP（兼容旧版，原材料汇总） */
  @ApiOperation({ summary: '运行单层聚合 MRP' })
  @Post('run')
  async runMrp(@Req() req: any) {
    return this.mrpService.runMrp(req.user.userId);
  }

  /** 按供应商分组的采购建议（含建议下单日期、紧急度） */
  @ApiOperation({ summary: '生成采购建议（按供应商分组）' })
  @Post('purchase-suggestions')
  async generatePurchaseSuggestions(@Req() req: any) {
    return this.mrpService.generatePurchaseSuggestions(req.user.userId);
  }

  /** 单产品 BOM 多级展开模拟（报价/接单前试算） */
  @ApiOperation({ summary: '单产品 BOM 多级展开预览' })
  @Post('explode')
  async explodePreview(
    @Body() body: { productId: string; quantity: number; requiredDate?: string },
    @Req() req: any,
  ) {
    return this.mrpService.explodePreview(
      body.productId,
      Number(body.quantity),
      body.requiredDate ? new Date(body.requiredDate) : undefined,
      req.user.userId,
    );
  }

  @ApiOperation({ summary: '物料需求展开明细' })
  @Get('materials/:materialId')
  async getMaterialDemandBreakdown(@Param('materialId') materialId: string, @Req() req: any) {
    return this.mrpService.getMaterialDemandBreakdown(materialId, req.user.userId);
  }
}
