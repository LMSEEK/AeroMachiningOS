import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { OutsourcingService, CreateOutsourcingOrderDto, UpdateOutsourcingOrderDto, UploadDocumentDto } from './outsourcing.service';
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

  @Get(':id')
  async findOutsourcingOrder(@Param('id') id: string) {
    return this.outsourcingService.findOutsourcingOrder(id);
  }

  @Patch(':id')
  async updateOutsourcingOrder(@Param('id') id: string, @Body() dto: UpdateOutsourcingOrderDto, @Req() req: any) {
    return this.outsourcingService.updateOutsourcingOrder(id, dto, req.user.userId);
  }

  @Post(':id/documents')
  async uploadDocument(@Param('id') id: string, @Body() dto: UploadDocumentDto, @Req() req: any) {
    return this.outsourcingService.uploadDocument({ ...dto, outsourcingOrderId: id }, req.user.userId);
  }

  @Get('documents/check/:id')
  async checkDocumentsComplete(@Param('id') id: string) {
    return this.outsourcingService.checkDocumentsComplete(id);
  }

  @Get('statistics')
  async getOutsourcingStatistics() {
    return this.outsourcingService.getOutsourcingStatistics();
  }
}
