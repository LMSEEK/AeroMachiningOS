import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import {
  InventoryService,
  CreateMaterialLotDto,
  UpdateMaterialLotDto,
  StocktakeItemDto,
} from './inventory.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('库存管理')
@ApiBearerAuth('Authorization')
@Controller('inventory')
@UseGuards(JwtAuthGuard)
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @ApiOperation({ summary: '手工创建物料批次（一般由采购收货自动触发）' })
  @Post('lots')
  async createLot(@Body() dto: CreateMaterialLotDto, @Req() req: any) {
    return this.inventoryService.createLot(dto, req.user.userId);
  }

  @ApiOperation({ summary: '查询批次列表 — 支持按物料 / 状态 / 假冒件嫌疑 / DFARS 筛选' })
  @Get('lots')
  async findLots(
    @Query('materialId') materialId?: string,
    @Query('status') status?: string,
    @Query('suspicious') suspicious?: string,
    @Query('dfarsApplicable') dfarsApplicable?: string,
  ) {
    return this.inventoryService.findLots(materialId, status, suspicious, dfarsApplicable);
  }

  @ApiOperation({ summary: '批次详情（含合格证明 + 假冒件嫌疑报告）' })
  @Get('lots/:id')
  async findLot(@Param('id') id: string) {
    return this.inventoryService.findLot(id);
  }

  @ApiOperation({ summary: '更新批次基本信息（数量/状态/库位）' })
  @Patch('lots/:id')
  async updateLot(@Param('id') id: string, @Body() dto: UpdateMaterialLotDto, @Req() req: any) {
    return this.inventoryService.updateLot(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '批次状态变更 — 冻结 HOLD / 隔离 QUARANTINE / 放行 INSTOCK' })
  @Patch('lots/:id/status')
  async changeLotStatus(
    @Param('id') id: string,
    @Body() body: { status: string; reason?: string },
    @Req() req: any,
  ) {
    return this.inventoryService.changeLotStatus(id, body.status, body.reason, req.user.userId);
  }

  @ApiOperation({ summary: '生产领料出库 — 扣减数量 + OUT 流水 + 数量归零时置 CONSUMED' })
  @Post('lots/:id/issue')
  async issueLot(
    @Param('id') id: string,
    @Body() body: { quantity: number; notes?: string },
    @Req() req: any,
  ) {
    return this.inventoryService.issueLot(id, body.quantity, body.notes, req.user.userId);
  }

  @ApiOperation({ summary: '生产退料入库 — 数量回增 + RETURN 流水 + 恢复 INSTOCK' })
  @Post('lots/:id/return')
  async returnLot(
    @Param('id') id: string,
    @Body() body: { quantity: number; notes?: string },
    @Req() req: any,
  ) {
    return this.inventoryService.returnLot(id, body.quantity, body.notes, req.user.userId);
  }

  @ApiOperation({ summary: '库存汇总 — 在库总数量 + 按物料分组统计' })
  @Get('summary')
  async getInventorySummary() {
    return this.inventoryService.getInventorySummary();
  }

  @ApiOperation({ summary: '发起库存盘点 — 按实盘数量生成调整流水' })
  @Post('stocktakes')
  async createStocktake(
    @Body() body: { items: StocktakeItemDto[]; remarks?: string },
    @Req() req: any,
  ) {
    return this.inventoryService.createStocktake(body.items, body.remarks, req.user.userId);
  }

  @ApiOperation({ summary: '盘点记录列表' })
  @Get('stocktakes')
  async findStocktakes() {
    return this.inventoryService.findStocktakes();
  }

  @ApiOperation({ summary: '盘点详情' })
  @Get('stocktakes/:id')
  async findStocktake(@Param('id') id: string) {
    return this.inventoryService.findStocktake(id);
  }

  @ApiOperation({ summary: '库存流水 — 按批次或类型过滤' })
  @Get('transactions')
  async getInventoryTransactions(@Query('lotId') lotId?: string, @Query('type') type?: string) {
    return this.inventoryService.getInventoryTransactions(lotId, type);
  }
}