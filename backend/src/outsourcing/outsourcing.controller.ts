import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import {
  OutsourcingService,
  CreateOutsourcingOrderDto,
  UpdateOutsourcingOrderDto,
  UploadDocumentDto,
  SendOutsourcingOrderDto,
  ReturnOutsourcingOrderDto,
  CompleteOutsourcingInspectionDto,
} from './outsourcing.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('外协管理')
@ApiBearerAuth('Authorization')
@Controller('outsourcing')
@UseGuards(JwtAuthGuard)
export class OutsourcingController {
  constructor(private readonly outsourcingService: OutsourcingService) {}

  @ApiOperation({ summary: '创建外协订单' })
  @Post()
  async createOutsourcingOrder(@Body() dto: CreateOutsourcingOrderDto, @Req() req: any) {
    return this.outsourcingService.createOutsourcingOrder(dto, req.user.userId);
  }

  @ApiOperation({ summary: '外协订单列表' })
  @Get()
  async findOutsourcingOrders(
    @Query('status') status?: string,
    @Query('supplierId') supplierId?: string,
  ) {
    return this.outsourcingService.findOutsourcingOrders(status, supplierId);
  }

  /** 统计需在 :id 之前注册，避免被动态参数路由捕获 */
  @ApiOperation({ summary: '外协统计概览' })
  @Get('statistics')
  async getOutsourcingStatistics() {
    return this.outsourcingService.getOutsourcingStatistics();
  }

  @ApiOperation({ summary: '检查外协文件齐套' })
  @Get('documents/check/:id')
  async checkDocumentsComplete(@Param('id') id: string) {
    return this.outsourcingService.checkDocumentsComplete(id);
  }

  @ApiOperation({ summary: '按 ID 查询外协订单' })
  @Get(':id')
  async findOutsourcingOrder(@Param('id') id: string) {
    return this.outsourcingService.findOutsourcingOrder(id);
  }

  @ApiOperation({ summary: '更新外协订单' })
  @Patch(':id')
  async updateOutsourcingOrder(@Param('id') id: string, @Body() dto: UpdateOutsourcingOrderDto, @Req() req: any) {
    return this.outsourcingService.updateOutsourcingOrder(id, dto, req.user.userId);
  }

  /** 发外协（登记发出数量与批次） */
  @ApiOperation({ summary: '发外协（登记发出数量与批次）' })
  @Post(':id/send')
  async sendOutsourcingOrder(
    @Param('id') id: string,
    @Body() dto: SendOutsourcingOrderDto,
    @Req() req: any,
  ) {
    return this.outsourcingService.sendOutsourcingOrder(id, dto, req.user.userId);
  }

  /** 外协回厂（强制文件齐套检查，自动创建回厂检验） */
  @ApiOperation({ summary: '外协回厂（文件齐套检查 + 自动创建回厂检验）' })
  @Post(':id/return')
  async returnOutsourcingOrder(
    @Param('id') id: string,
    @Body() dto: ReturnOutsourcingOrderDto,
    @Req() req: any,
  ) {
    return this.outsourcingService.returnOutsourcingOrder(id, dto, req.user.userId);
  }

  /** 登记外协回厂检验结论 */
  @ApiOperation({ summary: '登记外协回厂检验结论' })
  @Post(':id/inspection')
  async completeReturnInspection(
    @Param('id') id: string,
    @Body() dto: CompleteOutsourcingInspectionDto,
    @Req() req: any,
  ) {
    return this.outsourcingService.completeReturnInspection(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '上传外协文件' })
  @Post(':id/documents')
  async uploadDocument(@Param('id') id: string, @Body() dto: UploadDocumentDto, @Req() req: any) {
    return this.outsourcingService.uploadDocument({ ...dto, outsourcingOrderId: id }, req.user.userId);
  }
}
