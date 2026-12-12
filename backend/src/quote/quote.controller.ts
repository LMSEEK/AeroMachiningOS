import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { QuoteService, CreateQuoteDto, UpdateQuoteDto } from './quote.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('报价单')
@ApiBearerAuth('Authorization')
@Controller('quotes')
@UseGuards(JwtAuthGuard)
export class QuoteController {
  constructor(private readonly quoteService: QuoteService) {}

  @ApiOperation({ summary: '创建报价单' })
  @Post()
  async create(@Body() dto: CreateQuoteDto, @Req() req: any) {
    return this.quoteService.create(dto, req.user.userId);
  }

  @ApiOperation({ summary: '报价单列表' })
  @Get()
  async findAll(@Query('status') status?: string) {
    return this.quoteService.findAll(status);
  }

  /** 静态路径需在 :id 之前，避免被动态参数捕获 */
  @ApiOperation({ summary: '按报价单号查询' })
  @Get('quote-no/:quoteNo')
  async findByQuoteNo(@Param('quoteNo') quoteNo: string) {
    return this.quoteService.findByQuoteNo(quoteNo);
  }

  @ApiOperation({ summary: '按 ID 查询报价单' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.quoteService.findOne(id);
  }

  @ApiOperation({ summary: '更新报价单' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateQuoteDto, @Req() req: any) {
    return this.quoteService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '提交报价单' })
  @Post(':id/submit')
  async submitQuote(@Param('id') id: string, @Req() req: any) {
    return this.quoteService.submitQuote(id, req.user.userId);
  }

  @ApiOperation({ summary: '审批报价单' })
  @Post(':id/approve')
  async approveQuote(@Param('id') id: string, @Req() req: any) {
    return this.quoteService.approveQuote(id, req.user.userId);
  }

  @ApiOperation({ summary: '报价单转销售订单' })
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