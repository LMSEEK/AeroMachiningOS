import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { AuditService } from '../services/audit.service';
import { AuditEvidenceService } from '../services/audit-evidence.service';

/**
 * 审计日志查询接口（仅管理员）：
 * 供前端「审计日志」页核对操作历史，满足 P1 审计核验要求。
 */
@ApiTags('审计日志')
@ApiBearerAuth('Authorization')
@Controller('audit')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AuditController {
  constructor(
    private readonly auditService: AuditService,
    private readonly auditEvidenceService: AuditEvidenceService,
  ) {}

  /** 一键导出审核证据包：自包含 HTML 报告（电子签名审批 + 保存期台账 + 质量记录 + 审计日志） */
  @ApiOperation({ summary: '一键导出审核证据包（自包含 HTML 报告）' })
  @Get('evidence-package')
  async exportEvidencePackage(@Res({ passthrough: true }) res: any) {
    const { html, filename } = await this.auditEvidenceService.buildPackage();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return html;
  }

  @ApiOperation({ summary: '审计日志查询（支持分页）' })
  @Get('logs')
  async getLogs(
    @Query('targetType') targetType?: string,
    @Query('targetId') targetId?: string,
    @Query('action') action?: string,
    @Query('limit') limit?: string,
    @Query('skip') skip?: string,
  ) {
    return this.auditService.getLogs({
      targetType,
      targetId,
      action,
      limit: limit ? parseInt(limit, 10) : undefined,
      skip: skip ? parseInt(skip, 10) : undefined,
    });
  }
}
