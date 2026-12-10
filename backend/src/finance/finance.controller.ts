import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { FinanceService, CreateInvoiceDto, UpdateInvoiceDto, PayPayableDto } from './finance.service';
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

  /** 登记开票 */
  @Post('invoices/:id/issue')
  async issueInvoice(@Param('id') id: string, @Req() req: any) {
    return this.financeService.updateInvoice(id, { status: 'ISSUED' }, req.user.userId);
  }

  /** 登记收款 */
  @Post('invoices/:id/pay')
  async payInvoice(@Param('id') id: string, @Req() req: any) {
    return this.financeService.updateInvoice(id, { status: 'PAID' }, req.user.userId);
  }

  // ── 应付账款 ──

  @Get('payables')
  async findPayables(
    @Query('status') status?: string,
    @Query('supplierId') supplierId?: string,
  ) {
    return this.financeService.findPayables(status, supplierId);
  }

  /** 静态路径需在 :id 之前 */
  @Get('payables/statistics')
  async getPayableStatistics() {
    return this.financeService.getPayableStatistics();
  }

  @Get('payables/:id')
  async findPayable(@Param('id') id: string) {
    return this.financeService.findPayable(id);
  }

  /** 登记付款（支持部分付款） */
  @Post('payables/:id/pay')
  async payPayable(@Param('id') id: string, @Body() dto: PayPayableDto, @Req() req: any) {
    return this.financeService.payPayable(id, dto, req.user.userId);
  }

  @Get('report')
  async getFinancialReport(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.financeService.getFinancialReport(startDate, endDate);
  }
}
