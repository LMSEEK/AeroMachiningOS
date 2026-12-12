import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { QualityService, CreateInspectionDto, CreateDefectDto, CreateNonconformanceDto, UpdateNonconformanceDto, MrbDispositionDto } from './quality.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('质量-综合')
@ApiBearerAuth('Authorization')
@Controller('quality')
@UseGuards(JwtAuthGuard)
export class QualityController {
  constructor(private readonly qualityService: QualityService) {}

  // 静态路由置于 :id 之前
  @ApiOperation({ summary: '查询质量特性 SPC 数据' })
  @Get('spc/characteristic/:characteristicId')
  async getSpcForCharacteristic(@Param('characteristicId') characteristicId: string) {
    return this.qualityService.getSpcForCharacteristic(characteristicId);
  }

  @ApiOperation({ summary: '创建通用检验记录' })
  @Post('inspections')
  async createInspection(@Body() dto: CreateInspectionDto, @Req() req: any) {
    return this.qualityService.createInspection(dto, req.user.userId);
  }

  @ApiOperation({ summary: '检验记录列表' })
  @Get('inspections')
  async findInspections(
    @Query('sourceType') sourceType?: string,
    @Query('sourceId') sourceId?: string,
    @Query('inspectionType') inspectionType?: string,
  ) {
    return this.qualityService.findInspections(sourceType, sourceId, inspectionType);
  }

  @ApiOperation({ summary: '按 ID 查询检验记录' })
  @Get('inspections/:id')
  async findInspection(@Param('id') id: string) {
    return this.qualityService.findInspection(id);
  }

  @ApiOperation({ summary: '批准检验（记录缺陷）' })
  @Post('inspections/:id/approve')
  async approveInspection(
    @Param('id') id: string,
    @Body() body: { defects?: CreateDefectDto[]; password?: string },
    @Req() req: any,
  ) {
    return this.qualityService.approveInspection(id, body.defects || [], req.user.userId, body.password);
  }

  @ApiOperation({ summary: '让步放行检验' })
  @Post('inspections/:id/waive')
  async waiveInspection(@Param('id') id: string, @Body() body: { remarks?: string; password?: string }, @Req() req: any) {
    return this.qualityService.waiveInspection(id, body.remarks || '', req.user.userId, body.password);
  }

  @ApiOperation({ summary: '判定不合格' })
  @Post('inspections/:id/reject')
  async rejectInspection(@Param('id') id: string, @Body() body: { remarks?: string }, @Req() req: any) {
    return this.qualityService.rejectInspection(id, body.remarks || '', req.user.userId);
  }

  @ApiOperation({ summary: '创建不合格品 NCR' })
  @Post('nonconformances')
  async createNonconformance(@Body() dto: CreateNonconformanceDto, @Req() req: any) {
    return this.qualityService.createNonconformance(dto, req.user.userId);
  }

  @ApiOperation({ summary: '不合格品列表' })
  @Get('nonconformances')
  async findNonconformances(@Query('status') status?: string) {
    return this.qualityService.findNonconformances(status);
  }

  @ApiOperation({ summary: '按 ID 查询 NCR' })
  @Get('nonconformances/:id')
  async findNonconformance(@Param('id') id: string) {
    return this.qualityService.findNonconformance(id);
  }

  @ApiOperation({ summary: '更新 NCR' })
  @Patch('nonconformances/:id')
  async updateNonconformance(@Param('id') id: string, @Body() dto: UpdateNonconformanceDto, @Req() req: any) {
    return this.qualityService.updateNonconformance(id, dto, req.user.userId);
  }

  /** MRB 处置：返工/返修自动创建返工工单 */
  @ApiOperation({ summary: 'MRB 处置（返工/返修自动创建工单）' })
  @Post('nonconformances/:id/mrb')
  async disposeNonconformance(
    @Param('id') id: string,
    @Body() dto: MrbDispositionDto,
    @Req() req: any,
  ) {
    return this.qualityService.disposeNonconformance(id, dto, req.user.userId);
  }

  /** 关闭 NCR：返工/返修需复检合格或让步放行 */
  @ApiOperation({ summary: '关闭 NCR（返工需复检合格或让步放行）' })
  @Post('nonconformances/:id/close')
  async closeNonconformance(
    @Param('id') id: string,
    @Body() body: { remarks?: string; password?: string },
    @Req() req: any,
  ) {
    return this.qualityService.closeNonconformance(id, body.remarks, req.user.userId, body.password);
  }
}