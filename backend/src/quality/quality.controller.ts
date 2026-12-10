import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { QualityService, CreateInspectionDto, CreateDefectDto, CreateNonconformanceDto, UpdateNonconformanceDto, MrbDispositionDto } from './quality.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('quality')
@UseGuards(JwtAuthGuard)
export class QualityController {
  constructor(private readonly qualityService: QualityService) {}

  // 静态路由置于 :id 之前
  @Get('spc/characteristic/:characteristicId')
  async getSpcForCharacteristic(@Param('characteristicId') characteristicId: string) {
    return this.qualityService.getSpcForCharacteristic(characteristicId);
  }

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
  async approveInspection(
    @Param('id') id: string,
    @Body() body: { defects?: CreateDefectDto[]; password?: string },
    @Req() req: any,
  ) {
    return this.qualityService.approveInspection(id, body.defects || [], req.user.userId, body.password);
  }

  @Post('inspections/:id/waive')
  async waiveInspection(@Param('id') id: string, @Body() body: { remarks?: string; password?: string }, @Req() req: any) {
    return this.qualityService.waiveInspection(id, body.remarks || '', req.user.userId, body.password);
  }

  @Post('inspections/:id/reject')
  async rejectInspection(@Param('id') id: string, @Body() body: { remarks?: string }, @Req() req: any) {
    return this.qualityService.rejectInspection(id, body.remarks || '', req.user.userId);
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

  /** MRB 处置：返工/返修自动创建返工工单 */
  @Post('nonconformances/:id/mrb')
  async disposeNonconformance(
    @Param('id') id: string,
    @Body() dto: MrbDispositionDto,
    @Req() req: any,
  ) {
    return this.qualityService.disposeNonconformance(id, dto, req.user.userId);
  }

  /** 关闭 NCR：返工/返修需复检合格或让步放行 */
  @Post('nonconformances/:id/close')
  async closeNonconformance(
    @Param('id') id: string,
    @Body() body: { remarks?: string; password?: string },
    @Req() req: any,
  ) {
    return this.qualityService.closeNonconformance(id, body.remarks, req.user.userId, body.password);
  }
}