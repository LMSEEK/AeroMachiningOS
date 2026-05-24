import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { QualityService, CreateInspectionDto, CreateDefectDto, CreateNonconformanceDto, UpdateNonconformanceDto } from './quality.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('quality')
@UseGuards(JwtAuthGuard)
export class QualityController {
  constructor(private readonly qualityService: QualityService) {}

  @Post('inspections')
  async createInspection(@Body() dto: CreateInspectionDto, @Req() req: any) {
    return this.qualityService.createInspection(dto, req.user.userId);
  }

  @Get('inspections')
  async findInspections(
    @Query('sourceType') sourceType?: string,
    @Query('sourceId') sourceId?: string,
    @Query('inspectionType') inspectionType?: string,
  ) {
    return this.qualityService.findInspections(sourceType, sourceId, inspectionType);
  }

  @Get('inspections/:id')
  async findInspection(@Param('id') id: string) {
    return this.qualityService.findInspection(id);
  }

  @Post('inspections/:id/approve')
  async approveInspection(@Param('id') id: string, @Body() body: { defects?: CreateDefectDto[] }, @Req() req: any) {
    return this.qualityService.approveInspection(id, body.defects || [], req.user.userId);
  }

  @Post('nonconformances')
  async createNonconformance(@Body() dto: CreateNonconformanceDto, @Req() req: any) {
    return this.qualityService.createNonconformance(dto, req.user.userId);
  }

  @Get('nonconformances')
  async findNonconformances(@Query('status') status?: string) {
    return this.qualityService.findNonconformances(status);
  }

  @Get('nonconformances/:id')
  async findNonconformance(@Param('id') id: string) {
    return this.qualityService.findNonconformance(id);
  }

  @Patch('nonconformances/:id')
  async updateNonconformance(@Param('id') id: string, @Body() dto: UpdateNonconformanceDto, @Req() req: any) {
    return this.qualityService.updateNonconformance(id, dto, req.user.userId);
  }
}