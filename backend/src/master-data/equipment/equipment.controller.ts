import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import {
  EquipmentService,
  CreateEquipmentDto,
  UpdateEquipmentDto,
  CreateMaintenancePlanDto,
  ExecuteMaintenanceDto,
} from './equipment.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@Controller('equipment')
@UseGuards(JwtAuthGuard)
export class EquipmentController {
  constructor(private readonly equipmentService: EquipmentService) {}

  @Post()
  async create(@Body() dto: CreateEquipmentDto, @Req() req: any) {
    return this.equipmentService.create(dto, req.user.userId);
  }

  // ==== 设备保养（静态路由必须置于 :id 之前）====

  @Post('maintenance-plans')
  async createMaintenancePlan(
    @Body() dto: CreateMaintenancePlanDto,
    @Req() req: any,
  ) {
    return this.equipmentService.createMaintenancePlan(dto, req.user.userId);
  }

  @Get('maintenance-plans')
  async findMaintenancePlans(
    @Query('equipmentId') equipmentId?: string,
    @Query('status') status?: string,
  ) {
    return this.equipmentService.findMaintenancePlans(equipmentId, status);
  }

  @Get('maintenance/overdue')
  async findOverduePlans() {
    return this.equipmentService.findOverduePlans();
  }

  @Get()
  async findAll(@Query('status') status?: string) {
    return this.equipmentService.findAll(status);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.equipmentService.findOne(id);
  }

  @Get(':id/maintenance-records')
  async findMaintenanceRecords(@Param('id') id: string) {
    return this.equipmentService.findMaintenanceRecords(id);
  }

  @Post(':id/maintenance')
  async executeMaintenance(
    @Param('id') id: string,
    @Body() dto: ExecuteMaintenanceDto,
    @Req() req: any,
  ) {
    return this.equipmentService.executeMaintenance(id, dto, req.user.userId);
  }

  @Get('code/:code')
  async findByCode(@Param('code') code: string) {
    return this.equipmentService.findByCode(code);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateEquipmentDto, @Req() req: any) {
    return this.equipmentService.update(id, dto, req.user.userId);
  }

  @Delete(':id')
  async delete(@Param('id') id: string, @Req() req: any) {
    return this.equipmentService.delete(id, req.user.userId);
  }
}