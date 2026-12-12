import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { RfqService, CreateRfqDto, SubmitReviewDto, UpdateRfqDto } from './rfq.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('需求询价 RFQ')
@ApiBearerAuth('Authorization')
@Controller('rfqs')
@UseGuards(JwtAuthGuard)
export class RfqController {
  constructor(private readonly rfqService: RfqService) {}

  @ApiOperation({ summary: '创建 RFQ' })
  @Post()
  async create(@Body() dto: CreateRfqDto, @Req() req: any) {
    return this.rfqService.create(dto, req.user.userId);
  }

  @ApiOperation({ summary: 'RFQ 列表' })
  @Get()
  async findAll(@Query('status') status?: string) {
    return this.rfqService.findAll(status);
  }

  /** 静态路径需在 :id 之前，避免被动态参数捕获 */
  @ApiOperation({ summary: '按 RFQ 编号查询' })
  @Get('rfq-no/:rfqNo')
  async findByRfqNo(@Param('rfqNo') rfqNo: string) {
    return this.rfqService.findByRfqNo(rfqNo);
  }

  @ApiOperation({ summary: '按 ID 查询 RFQ' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.rfqService.findOne(id);
  }

  @ApiOperation({ summary: '更新 RFQ' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateRfqDto, @Req() req: any) {
    return this.rfqService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '提交 RFQ 评审' })
  @Post(':id/reviews')
  async submitReview(@Param('id') id: string, @Body() dto: SubmitReviewDto, @Req() req: any) {
    return this.rfqService.submitReview(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '完成 RFQ 评审' })
  @Post(':id/complete-review')
  async completeReview(@Param('id') id: string, @Req() req: any) {
    return this.rfqService.completeReview(id, req.user.userId);
  }
}