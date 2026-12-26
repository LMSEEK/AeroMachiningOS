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

  @ApiOperation({ summary: '导出审计日志为 CSV' })
  @Get('logs/export')
  async exportLogs(
    @Res({ passthrough: true }) res: any,
    @Query('targetType') targetType?: string,
    @Query('action') action?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const logs = await this.auditService.getLogs({
      targetType,
      action,
      limit: 10000,
    });

    // CSV 表头
    const header = '时间,用户,操作,目标类型,目标ID,IP地址,签名人,签名时间\n';
    const rows = logs.items.map((log: any) => {
      const escape = (v: any) => `"${String(v || '').replace(/"/g, '""')}"`;
      return [
        escape(log.createdAt),
        escape(log.user?.username),
        escape(log.action),
        escape(log.targetType),
        escape(log.targetId),
        escape(log.ipAddress),
        escape(log.signedBy),
        escape(log.signedAt),
      ].join(',');
    }).join('\n');

    const csv = '\uFEFF' + header + rows; // BOM for Excel UTF-8
    const filename = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return csv;
  }
}
