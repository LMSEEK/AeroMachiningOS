import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  FaiService,
  CreateFaiDto,
  UpdateFaiDto,
  FaiCharacteristicDto,
  UpdateFaiCharacteristicDto,
  FaiProcessDto,
} from './fai.service';
import { FaiPdfService } from './fai-pdf.service';

@ApiTags('质量-首件检验 FAI')
@ApiBearerAuth('Authorization')
@Controller('quality/fai')
@UseGuards(JwtAuthGuard)
export class FaiController {
  constructor(
    private readonly faiService: FaiService,
    private readonly faiPdfService: FaiPdfService,
  ) {}

  @ApiOperation({ summary: 'FAI 记录列表' })
  @Get()
  async findAll(
    @Query('status') status?: string,
    @Query('productId') productId?: string,
    @Query('workOrderId') workOrderId?: string,
  ) {
    return this.faiService.findAll(status, productId, workOrderId);
  }

  /** 查询产品版本 FAI 要求与批准状态（静态路由需在 :id 前） */
  @ApiOperation({ summary: '查询产品版本 FAI 要求与批准状态' })
  @Get('check')
  async checkRequirement(@Query('productRevisionId') productRevisionId: string) {
    return this.faiService.checkRequirement(productRevisionId);
  }

  @ApiOperation({ summary: '按 ID 查询 FAI' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.faiService.findOne(id);
  }

  @ApiOperation({ summary: '创建 FAI 首件报告' })
  @Post()
  async create(@Body() dto: CreateFaiDto, @Req() req: any) {
    return this.faiService.create(dto, req.user.userId);
  }

  @ApiOperation({ summary: '更新 FAI' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateFaiDto, @Req() req: any) {
    return this.faiService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '添加 FAI 特性' })
  @Post(':id/characteristics')
  async addCharacteristic(
    @Param('id') id: string,
    @Body() dto: FaiCharacteristicDto,
    @Req() req: any,
  ) {
    return this.faiService.addCharacteristic(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '更新 FAI 特性' })
  @Patch(':id/characteristics/:characteristicId')
  async updateCharacteristic(
    @Param('id') id: string,
    @Param('characteristicId') characteristicId: string,
    @Body() dto: UpdateFaiCharacteristicDto,
    @Req() req: any,
  ) {
    return this.faiService.updateCharacteristic(id, characteristicId, dto, req.user.userId);
  }

  @ApiOperation({ summary: '删除 FAI 特性' })
  @Delete(':id/characteristics/:characteristicId')
  async deleteCharacteristic(
    @Param('id') id: string,
    @Param('characteristicId') characteristicId: string,
    @Req() req: any,
  ) {
    return this.faiService.deleteCharacteristic(id, characteristicId, req.user.userId);
  }

  @ApiOperation({ summary: '添加 FAI 工序记录' })
  @Post(':id/processes')
  async addProcess(@Param('id') id: string, @Body() dto: FaiProcessDto, @Req() req: any) {
    return this.faiService.addProcess(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '更新 FAI 工序记录' })
  @Patch(':id/processes/:processId')
  async updateProcess(
    @Param('id') id: string,
    @Param('processId') processId: string,
    @Body() dto: Partial<FaiProcessDto>,
    @Req() req: any,
  ) {
    return this.faiService.updateProcess(id, processId, dto, req.user.userId);
  }

  @ApiOperation({ summary: '删除 FAI 工序记录' })
  @Delete(':id/processes/:processId')
  async deleteProcess(
    @Param('id') id: string,
    @Param('processId') processId: string,
    @Req() req: any,
  ) {
    return this.faiService.deleteProcess(id, processId, req.user.userId);
  }

  @ApiOperation({ summary: '提交 FAI 审批' })
  @Post(':id/submit')
  async submit(@Param('id') id: string, @Req() req: any) {
    return this.faiService.submit(id, req.user.userId);
  }

  @ApiOperation({ summary: '批准 FAI' })
  @Post(':id/approve')
  async approve(@Param('id') id: string, @Body() body: { password?: string }, @Req() req: any) {
    return this.faiService.approve(id, req.user.userId, body.password);
  }

  @ApiOperation({ summary: '驳回 FAI' })
  @Post(':id/reject')
  async reject(@Param('id') id: string, @Body() body: { reason?: string }, @Req() req: any) {
    return this.faiService.reject(id, body.reason || '', req.user.userId);
  }

  @ApiOperation({ summary: '导出 AS9102 FAIR PDF (Form 1/2/3)' })
  @Get(':id/pdf')
  async exportPdf(@Param('id') id: string, @Res({ passthrough: true }) res: any) {
    const { buffer, fileName } = await this.faiPdfService.generatePdf(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  }
}
