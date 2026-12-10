import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { QuoteService, CreateQuoteDto, UpdateQuoteDto } from './quote.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('quotes')
@UseGuards(JwtAuthGuard)
export class QuoteController {
  constructor(private readonly quoteService: QuoteService) {}

  @Post()
  async create(@Body() dto: CreateQuoteDto, @Req() req: any) {
    return this.quoteService.create(dto, req.user.userId);
  }

  @Get()
  async findAll(@Query('status') status?: string) {
    return this.quoteService.findAll(status);
  }

  /** 静态路径需在 :id 之前，避免被动态参数捕获 */
  @Get('quote-no/:quoteNo')
  async findByQuoteNo(@Param('quoteNo') quoteNo: string) {
    return this.quoteService.findByQuoteNo(quoteNo);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.quoteService.findOne(id);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateQuoteDto, @Req() req: any) {
    return this.quoteService.update(id, dto, req.user.userId);
  }

  @Post(':id/submit')
  async submitQuote(@Param('id') id: string, @Req() req: any) {
    return this.quoteService.submitQuote(id, req.user.userId);
  }

  @Post(':id/approve')
  async approveQuote(@Param('id') id: string, @Req() req: any) {
    return this.quoteService.approveQuote(id, req.user.userId);
  }

  @Post(':id/convert-to-sales-order')
  async convertToSalesOrder(
    @Param('id') id: string,
    @Req() req: any,
    @Body() body?: {
      customerPoNo?: string;
      requiredDate?: string;
      paymentTerms?: string;
      deliveryAddress?: string;
    },
  ) {
    return this.quoteService.convertToSalesOrder(id, req.user.userId, body);
  }
}