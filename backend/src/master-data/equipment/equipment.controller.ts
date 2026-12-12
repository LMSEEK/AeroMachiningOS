import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import {
  EquipmentService,
  CreateEquipmentDto,
  UpdateEquipmentDto,
  CreateMaintenancePlanDto,
  ExecuteMaintenanceDto,
} from './equipment.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('主数据-设备')
@ApiBearerAuth('Authorization')
@Controller('equipment')
@UseGuards(JwtAuthGuard)
export class EquipmentController {
  constructor(private readonly equipmentService: EquipmentService) {}

  @ApiOperation({ summary: '创建设备' })
  @Post()
  async create(@Body() dto: CreateEquipmentDto, @Req() req: any) {
    return this.equipmentService.create(dto, req.user.userId);
  }

  // ==== 设备保养（静态路由必须置于 :id 之前）====

  @ApiOperation({ summary: '创建保养计划' })
  @Post('maintenance-plans')
  async createMaintenancePlan(
    @Body() dto: CreateMaintenancePlanDto,
    @Req() req: any,
  ) {
    return this.equipmentService.createMaintenancePlan(dto, req.user.userId);
  }

  @ApiOperation({ summary: '保养计划列表' })
  @Get('maintenance-plans')
  async findMaintenancePlans(
    @Query('equipmentId') equipmentId?: string,
    @Query('status') status?: string,
  ) {
    return this.equipmentService.findMaintenancePlans(equipmentId, status);
  }

  @ApiOperation({ summary: '逾期保养清单' })
  @Get('maintenance/overdue')
  async findOverduePlans() {
    return this.equipmentService.findOverduePlans();
  }

  @ApiOperation({ summary: '设备列表' })
  @Get()
  async findAll(@Query('status') status?: string) {
    return this.equipmentService.findAll(status);
  }

  @ApiOperation({ summary: '按 ID 查询设备' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.equipmentService.findOne(id);
  }

  @ApiOperation({ summary: '设备保养记录' })
  @Get(':id/maintenance-records')
  async findMaintenanceRecords(@Param('id') id: string) {
    return this.equipmentService.findMaintenanceRecords(id);
  }

  @ApiOperation({ summary: '执行设备保养' })
  @Post(':id/maintenance')
  async executeMaintenance(
    @Param('id') id: string,
    @Body() dto: ExecuteMaintenanceDto,
    @Req() req: any,
  ) {
    return this.equipmentService.executeMaintenance(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '按编码查询设备' })
  @Get('code/:code')
  async findByCode(@Param('code') code: string) {
    return this.equipmentService.findByCode(code);
  }

  @ApiOperation({ summary: '更新设备' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateEquipmentDto, @Req() req: any) {
    return this.equipmentService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '删除设备' })
  @Delete(':id')
  async delete(@Param('id') id: string, @Req() req: any) {
    return this.equipmentService.delete(id, req.user.userId);
  }
}