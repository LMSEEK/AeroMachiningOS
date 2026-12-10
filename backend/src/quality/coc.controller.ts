import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  CocService,
  CreateCertificateDto,
  VerifyCertificateDto,
  CreateSuspiciousReportDto,
  CloseSuspiciousReportDto,
} from './coc.service';

@Controller('quality/coc')
@UseGuards(JwtAuthGuard)
export class CocController {
  constructor(private readonly cocService: CocService) {}

  // ── 合格证明（CoC）──
  @Get('certificates')
  async findCertificates(@Query('lotId') lotId?: string, @Query('verified') verified?: string) {
    return this.cocService.findCertificates(lotId, verified);
  }

  @Post('certificates')
  async createCertificate(@Body() dto: CreateCertificateDto, @Req() req: any) {
    return this.cocService.createCertificate(dto, req.user.userId);
  }

  @Post('certificates/:id/verify')
  async verifyCertificate(
    @Param('id') id: string,
    @Body() dto: VerifyCertificateDto,
    @Req() req: any,
  ) {
    return this.cocService.verifyCertificate(id, dto, req.user.userId);
  }

  // ── 可疑件报告（假冒件防控）──
  @Get('suspicious-reports')
  async findSuspiciousReports(@Query('status') status?: string) {
    return this.cocService.findSuspiciousReports(status);
  }

  @Post('suspicious-reports')
  async createSuspiciousReport(@Body() dto: CreateSuspiciousReportDto, @Req() req: any) {
    return this.cocService.createSuspiciousReport(dto, req.user.userId);
  }

  @Post('suspicious-reports/:id/close')
  async closeSuspiciousReport(
    @Param('id') id: string,
    @Body() dto: CloseSuspiciousReportDto,
    @Req() req: any,
  ) {
    return this.cocService.closeSuspiciousReport(id, dto, req.user.userId);
  }
}
