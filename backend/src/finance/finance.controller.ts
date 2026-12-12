import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { FinanceService, CreateInvoiceDto, UpdateInvoiceDto, PayPayableDto } from './finance.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('财务（发票/应付/付款）')
@ApiBearerAuth('Authorization')
@Controller('finance')
@UseGuards(JwtAuthGuard)
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @ApiOperation({ summary: '创建发票' })
  @Post('invoices')
  async createInvoice(@Body() dto: CreateInvoiceDto, @Req() req: any) {
    return this.financeService.createInvoice(dto, req.user.userId);
  }

  @ApiOperation({ summary: '发票列表' })
  @Get('invoices')
  async findInvoices(
    @Query('salesOrderId') salesOrderId?: string,
    @Query('status') status?: string,
  ) {
    return this.financeService.findInvoices(salesOrderId, status);
  }

  @ApiOperation({ summary: '按 ID 查询发票' })
  @Get('invoices/:id')
  async findInvoice(@Param('id') id: string) {
    return this.financeService.findInvoice(id);
  }

  @ApiOperation({ summary: '更新发票' })
  @Patch('invoices/:id')
  async updateInvoice(@Param('id') id: string, @Body() dto: UpdateInvoiceDto, @Req() req: any) {
    return this.financeService.updateInvoice(id, dto, req.user.userId);
  }

  /** 登记开票 */
  @ApiOperation({ summary: '登记开票' })
  @Post('invoices/:id/issue')
  async issueInvoice(@Param('id') id: string, @Req() req: any) {
    return this.financeService.updateInvoice(id, { status: 'ISSUED' }, req.user.userId);
  }

  /** 登记收款 */
  @ApiOperation({ summary: '登记收款' })
  @Post('invoices/:id/pay')
  async payInvoice(@Param('id') id: string, @Req() req: any) {
    return this.financeService.updateInvoice(id, { status: 'PAID' }, req.user.userId);
  }

  // ── 应付账款 ──

  @ApiOperation({ summary: '应付账款列表' })
  @Get('payables')
  async findPayables(
    @Query('status') status?: string,
    @Query('supplierId') supplierId?: string,
  ) {
    return this.financeService.findPayables(status, supplierId);
  }

  /** 静态路径需在 :id 之前 */
  @ApiOperation({ summary: '应付账款统计' })
  @Get('payables/statistics')
  async getPayableStatistics() {
    return this.financeService.getPayableStatistics();
  }

  @ApiOperation({ summary: '按 ID 查询应付账款' })
  @Get('payables/:id')
  async findPayable(@Param('id') id: string) {
    return this.financeService.findPayable(id);
  }

  /** 登记付款（支持部分付款） */
  @ApiOperation({ summary: '登记付款（支持部分付款）' })
  @Post('payables/:id/pay')
  async payPayable(@Param('id') id: string, @Body() dto: PayPayableDto, @Req() req: any) {
    return this.financeService.payPayable(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '财务报表' })
  @Get('report')
  async getFinancialReport(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.financeService.getFinancialReport(startDate, endDate);
  }
}
