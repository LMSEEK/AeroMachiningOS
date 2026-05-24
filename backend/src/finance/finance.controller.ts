import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { FinanceService, CreateInvoiceDto, UpdateInvoiceDto } from './finance.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('finance')
@UseGuards(JwtAuthGuard)
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Post('invoices')
  async createInvoice(@Body() dto: CreateInvoiceDto, @Req() req: any) {
    return this.financeService.createInvoice(dto, req.user.userId);
  }

  @Get('invoices')
  async findInvoices(
    @Query('salesOrderId') salesOrderId?: string,
    @Query('status') status?: string,
  ) {
    return this.financeService.findInvoices(salesOrderId, status);
  }

  @Get('invoices/:id')
  async findInvoice(@Param('id') id: string) {
    return this.financeService.findInvoice(id);
  }

  @Patch('invoices/:id')
  async updateInvoice(@Param('id') id: string, @Body() dto: UpdateInvoiceDto, @Req() req: any) {
    return this.financeService.updateInvoice(id, dto, req.user.userId);
  }

  @Post('sales-orders/:salesOrderId/cost')
  async calculateSalesOrderCost(@Param('salesOrderId') salesOrderId: string, @Req() req: any) {
    return this.financeService.calculateSalesOrderCost(salesOrderId, req.user.userId);
  }

  @Get('report')
  async getFinancialReport(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.financeService.getFinancialReport(startDate, endDate);
  }
}
