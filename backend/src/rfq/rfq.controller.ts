import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { RfqService, CreateRfqDto, SubmitReviewDto, UpdateRfqDto } from './rfq.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('rfqs')
@UseGuards(JwtAuthGuard)
export class RfqController {
  constructor(private readonly rfqService: RfqService) {}

  @Post()
  async create(@Body() dto: CreateRfqDto, @Req() req: any) {
    return this.rfqService.create(dto, req.user.userId);
  }

  @Get()
  async findAll(@Query('status') status?: string) {
    return this.rfqService.findAll(status);
  }

  /** 静态路径需在 :id 之前，避免被动态参数捕获 */
  @Get('rfq-no/:rfqNo')
  async findByRfqNo(@Param('rfqNo') rfqNo: string) {
    return this.rfqService.findByRfqNo(rfqNo);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.rfqService.findOne(id);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateRfqDto, @Req() req: any) {
    return this.rfqService.update(id, dto, req.user.userId);
  }

  @Post(':id/reviews')
  async submitReview(@Param('id') id: string, @Body() dto: SubmitReviewDto, @Req() req: any) {
    return this.rfqService.submitReview(id, dto, req.user.userId);
  }

  @Post(':id/complete-review')
  async completeReview(@Param('id') id: string, @Req() req: any) {
    return this.rfqService.completeReview(id, req.user.userId);
  }
}