import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import {
  CreateWorkCenterDto,
  UpdateWorkCenterDto,
  WorkCentersService,
} from './work-centers.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('work-centers')
@UseGuards(JwtAuthGuard)
export class WorkCentersController {
  constructor(private readonly workCentersService: WorkCentersService) {}

  @Post()
  async create(@Body() dto: CreateWorkCenterDto, @Req() req: any) {
    return this.workCentersService.create(dto, req.user.userId);
  }

  @Get()
  async findAll(@Query('status') status?: string) {
    return this.workCentersService.findAll(status);
  }

  /** 静态路由需在 :id 之前 */
  @Get('capacity-load')
  async getCapacityLoad() {
    return this.workCentersService.getCapacityLoad();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.workCentersService.findOne(id);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateWorkCenterDto, @Req() req: any) {
    return this.workCentersService.update(id, dto, req.user.userId);
  }

  @Delete(':id')
  async deactivate(@Param('id') id: string, @Req() req: any) {
    return this.workCentersService.deactivate(id, req.user.userId);
  }
}
