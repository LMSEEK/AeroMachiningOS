import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  CocService,
  CreateCertificateDto,
  VerifyCertificateDto,
  CreateSuspiciousReportDto,
  CloseSuspiciousReportDto,
} from './coc.service';

@ApiTags('质量-合格证明 CoC')
@ApiBearerAuth('Authorization')
@Controller('quality/coc')
@UseGuards(JwtAuthGuard)
export class CocController {
  constructor(private readonly cocService: CocService) {}

  // ── 合格证明（CoC）──
  @ApiOperation({ summary: 'CoC 合格证明列表' })
  @Get('certificates')
  async findCertificates(@Query('lotId') lotId?: string, @Query('verified') verified?: string) {
    return this.cocService.findCertificates(lotId, verified);
  }

  @ApiOperation({ summary: '创建 CoC 合格证明' })
  @Post('certificates')
  async createCertificate(@Body() dto: CreateCertificateDto, @Req() req: any) {
    return this.cocService.createCertificate(dto, req.user.userId);
  }

  @ApiOperation({ summary: '核验 CoC 合格证明' })
  @Post('certificates/:id/verify')
  async verifyCertificate(
    @Param('id') id: string,
    @Body() dto: VerifyCertificateDto,
    @Req() req: any,
  ) {
    return this.cocService.verifyCertificate(id, dto, req.user.userId);
  }

  // ── 可疑件报告（假冒件防控）──
  @ApiOperation({ summary: '可疑件报告列表' })
  @Get('suspicious-reports')
  async findSuspiciousReports(@Query('status') status?: string) {
    return this.cocService.findSuspiciousReports(status);
  }

  @ApiOperation({ summary: '创建可疑件报告' })
  @Post('suspicious-reports')
  async createSuspiciousReport(@Body() dto: CreateSuspiciousReportDto, @Req() req: any) {
    return this.cocService.createSuspiciousReport(dto, req.user.userId);
  }

  @ApiOperation({ summary: '关闭可疑件报告' })
  @Post('suspicious-reports/:id/close')
  async closeSuspiciousReport(
    @Param('id') id: string,
    @Body() dto: CloseSuspiciousReportDto,
    @Req() req: any,
  ) {
    return this.cocService.closeSuspiciousReport(id, dto, req.user.userId);
  }
}
