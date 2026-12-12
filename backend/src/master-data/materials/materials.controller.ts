import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { MaterialsService, CreateMaterialDto, UpdateMaterialDto } from './materials.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('主数据-物料')
@ApiBearerAuth('Authorization')
@Controller('materials')
@UseGuards(JwtAuthGuard)
export class MaterialsController {
  constructor(private readonly materialsService: MaterialsService) {}

  @ApiOperation({ summary: '创建物料' })
  @Post()
  async create(@Body() dto: CreateMaterialDto, @Req() req: any) {
    return this.materialsService.create(dto, req.user.userId);
  }

  @ApiOperation({ summary: '物料列表（按状态筛选）' })
  @Get()
  async findAll(@Query('status') status?: string) {
    return this.materialsService.findAll(status);
  }

  @ApiOperation({ summary: '按 ID 查询物料' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.materialsService.findOne(id);
  }

  @ApiOperation({ summary: '按编码查询物料' })
  @Get('code/:code')
  async findByCode(@Param('code') code: string) {
    return this.materialsService.findByCode(code);
  }

  @ApiOperation({ summary: '更新物料' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateMaterialDto, @Req() req: any) {
    return this.materialsService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '删除物料' })
  @Delete(':id')
  async delete(@Param('id') id: string, @Req() req: any) {
    return this.materialsService.delete(id, req.user.userId);
  }
}