import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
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

@Controller('outsourcing')
@UseGuards(JwtAuthGuard)
export class OutsourcingController {
  constructor(private readonly outsourcingService: OutsourcingService) {}

  @Post()
  async createOutsourcingOrder(@Body() dto: CreateOutsourcingOrderDto, @Req() req: any) {
    return this.outsourcingService.createOutsourcingOrder(dto, req.user.userId);
  }

  @Get()
  async findOutsourcingOrders(
    @Query('status') status?: string,
    @Query('supplierId') supplierId?: string,
  ) {
    return this.outsourcingService.findOutsourcingOrders(status, supplierId);
  }

  /** 统计需在 :id 之前注册，避免被动态参数路由捕获 */
  @Get('statistics')
  async getOutsourcingStatistics() {
    return this.outsourcingService.getOutsourcingStatistics();
  }

  @Get('documents/check/:id')
  async checkDocumentsComplete(@Param('id') id: string) {
    return this.outsourcingService.checkDocumentsComplete(id);
  }

  @Get(':id')
  async findOutsourcingOrder(@Param('id') id: string) {
    return this.outsourcingService.findOutsourcingOrder(id);
  }

  @Patch(':id')
  async updateOutsourcingOrder(@Param('id') id: string, @Body() dto: UpdateOutsourcingOrderDto, @Req() req: any) {
    return this.outsourcingService.updateOutsourcingOrder(id, dto, req.user.userId);
  }

  /** 发外协（登记发出数量与批次） */
  @Post(':id/send')
  async sendOutsourcingOrder(
    @Param('id') id: string,
    @Body() dto: SendOutsourcingOrderDto,
    @Req() req: any,
  ) {
    return this.outsourcingService.sendOutsourcingOrder(id, dto, req.user.userId);
  }

  /** 外协回厂（强制文件齐套检查，自动创建回厂检验） */
  @Post(':id/return')
  async returnOutsourcingOrder(
    @Param('id') id: string,
    @Body() dto: ReturnOutsourcingOrderDto,
    @Req() req: any,
  ) {
    return this.outsourcingService.returnOutsourcingOrder(id, dto, req.user.userId);
  }

  /** 登记外协回厂检验结论 */
  @Post(':id/inspection')
  async completeReturnInspection(
    @Param('id') id: string,
    @Body() dto: CompleteOutsourcingInspectionDto,
    @Req() req: any,
  ) {
    return this.outsourcingService.completeReturnInspection(id, dto, req.user.userId);
  }

  @Post(':id/documents')
  async uploadDocument(@Param('id') id: string, @Body() dto: UploadDocumentDto, @Req() req: any) {
    return this.outsourcingService.uploadDocument({ ...dto, outsourcingOrderId: id }, req.user.userId);
  }
}
