import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import {
  CreateWorkCenterDto,
  UpdateWorkCenterDto,
  WorkCentersService,
} from './work-centers.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('工作中心')
@ApiBearerAuth('Authorization')
@Controller('work-centers')
@UseGuards(JwtAuthGuard)
export class WorkCentersController {
  constructor(private readonly workCentersService: WorkCentersService) {}

  @ApiOperation({ summary: '创建工作中心' })
  @Post()
  async create(@Body() dto: CreateWorkCenterDto, @Req() req: any) {
    return this.workCentersService.create(dto, req.user.userId);
  }

  @ApiOperation({ summary: '工作中心列表' })
  @Get()
  async findAll(@Query('status') status?: string) {
    return this.workCentersService.findAll(status);
  }

  /** 静态路由需在 :id 之前 */
  @ApiOperation({ summary: '工作中心产能负荷' })
  @Get('capacity-load')
  async getCapacityLoad() {
    return this.workCentersService.getCapacityLoad();
  }

  @ApiOperation({ summary: '按 ID 查询工作中心' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.workCentersService.findOne(id);
  }

  @ApiOperation({ summary: '更新工作中心' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateWorkCenterDto, @Req() req: any) {
    return this.workCentersService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '停用工作中心' })
  @Delete(':id')
  async deactivate(@Param('id') id: string, @Req() req: any) {
    return this.workCentersService.deactivate(id, req.user.userId);
  }
}
