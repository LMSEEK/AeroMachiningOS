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
import {
  InventoryService,
  CreateMaterialLotDto,
  UpdateMaterialLotDto,
  StocktakeItemDto,
} from './inventory.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('inventory')
@UseGuards(JwtAuthGuard)
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Post('lots')
  async createLot(@Body() dto: CreateMaterialLotDto, @Req() req: any) {
    return this.inventoryService.createLot(dto, req.user.userId);
  }

  @Get('lots')
  async findLots(@Query('materialId') materialId?: string, @Query('status') status?: string) {
    return this.inventoryService.findLots(materialId, status);
  }

  @Get('lots/:id')
  async findLot(@Param('id') id: string) {
    return this.inventoryService.findLot(id);
  }

  @Patch('lots/:id')
  async updateLot(@Param('id') id: string, @Body() dto: UpdateMaterialLotDto, @Req() req: any) {
    return this.inventoryService.updateLot(id, dto, req.user.userId);
  }

  /** 批次状态变更：在库 / 冻结 / 隔离 */
  @Patch('lots/:id/status')
  async changeLotStatus(
    @Param('id') id: string,
    @Body() body: { status: string; reason?: string },
    @Req() req: any,
  ) {
    return this.inventoryService.changeLotStatus(id, body.status, body.reason, req.user.userId);
  }

  /** 生产领料出库 */
  @Post('lots/:id/issue')
  async issueLot(
    @Param('id') id: string,
    @Body() body: { quantity: number; notes?: string },
    @Req() req: any,
  ) {
    return this.inventoryService.issueLot(id, body.quantity, body.notes, req.user.userId);
  }

  /** 生产退料入库 */
  @Post('lots/:id/return')
  async returnLot(
    @Param('id') id: string,
    @Body() body: { quantity: number; notes?: string },
    @Req() req: any,
  ) {
    return this.inventoryService.returnLot(id, body.quantity, body.notes, req.user.userId);
  }

  @Get('summary')
  async getInventorySummary() {
    return this.inventoryService.getInventorySummary();
  }

  /** 库存盘点：按实盘数量调整库存 */
  @Post('stocktakes')
  async createStocktake(
    @Body() body: { items: StocktakeItemDto[]; remarks?: string },
    @Req() req: any,
  ) {
    return this.inventoryService.createStocktake(body.items, body.remarks, req.user.userId);
  }

  @Get('stocktakes')
  async findStocktakes() {
    return this.inventoryService.findStocktakes();
  }

  @Get('stocktakes/:id')
  async findStocktake(@Param('id') id: string) {
    return this.inventoryService.findStocktake(id);
  }

  @Get('transactions')
  async getInventoryTransactions(@Query('lotId') lotId?: string, @Query('type') type?: string) {
    return this.inventoryService.getInventoryTransactions(lotId, type);
  }
}