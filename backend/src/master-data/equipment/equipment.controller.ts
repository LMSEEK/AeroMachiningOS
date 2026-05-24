import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { EquipmentService, CreateEquipmentDto, UpdateEquipmentDto } from './equipment.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@Controller('equipment')
@UseGuards(JwtAuthGuard)
export class EquipmentController {
  constructor(private readonly equipmentService: EquipmentService) {}

  @Post()
  async create(@Body() dto: CreateEquipmentDto, @Req() req: any) {
    return this.equipmentService.create(dto, req.user.userId);
  }

  @Get()
  async findAll(@Query('status') status?: string) {
    return this.equipmentService.findAll(status);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.equipmentService.findOne(id);
  }

  @Get('no/:no')
  async findByNo(@Param('no') no: string) {
    return this.equipmentService.findByNo(no);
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