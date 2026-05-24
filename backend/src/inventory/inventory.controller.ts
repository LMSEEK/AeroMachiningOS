import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { InventoryService, CreateMaterialLotDto, UpdateMaterialLotDto } from './inventory.service';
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

  @Post('lots/:id/approve')
  async approveLot(@Param('id') id: string, @Req() req: any) {
    return this.inventoryService.approveLot(id, req.user.userId);
  }

  @Post('lots/:id/issue')
  async issueMaterial(@Param('id') id: string, @Body() body: { quantity: number }, @Req() req: any) {
    return this.inventoryService.issueMaterial(id, body.quantity, req.user.userId);
  }

  @Post('lots/:id/return')
  async returnMaterial(@Param('id') id: string, @Body() body: { quantity: number }, @Req() req: any) {
    return this.inventoryService.returnMaterial(id, body.quantity, req.user.userId);
  }

  @Get('summary')
  async getInventorySummary() {
    return this.inventoryService.getInventorySummary();
  }
}