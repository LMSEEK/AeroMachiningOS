import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RetentionService } from './retention.service';

/** 电子签名审批记录（含 before/after diff 快照） */
interface SignedApproval {
  createdAt: Date;
  action: string;
  targetType: string;
  targetId: string;
  username: string | null;
  signedBy: string | null;
  signedAt: Date | null;
  oldValue: string | null;
  newValue: string | null;
  ipAddress: string | null;
}

/** 审计证据包聚合结果（供单元测试断言结构） */
export interface EvidencePackageData {
  generatedAt: string;
  counts: {
    auditLogs: number;
    signedApprovals: number;
    retention: number;
    inspections: number;
    faiReports: number;
    nonconformances: number;
    materialCertificates: number;
    supplierApprovals: number;
  };
  signedApprovals: SignedApproval[];
  recentAuditLogs: SignedApproval[];
  retention: { total: number; summary: any; items: any[] };
  inspections: any[];
  faiReports: any[];
  nonconformances: any[];
  materialCertificates: any[];
}

function esc(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtDateTime(value: Date | string | null | undefined): string {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('zh-CN', { hour12: false });
}

function fmtDiff(value: string | null | undefined): string {
  if (!value) return '-';
  try {
    const parsed = JSON.parse(value);
    return JSON.stringify(parsed);
  } catch {
    return value;
  }
}

/** 检验记录明细：特性检验 + 来料检验项 + 缺陷 */
function inspectionDetailHtml(row: any): string {
  const parts: string[] = [];
  if (row.characteristicResults?.length) {
    const rows = row.characteristicResults
      .map(
        (c: any) => `<tr>
          <td>${esc(c.characteristicNo)}</td>
          <td>${esc(c.name)}</td>
          <td>${esc(c.requirement ?? '-')}</td>
          <td>${esc(c.measuredValue ?? c.meanValue ?? '-')}${c.measuredValues ? `<div class="muted">${esc(c.measuredValues)}</div>` : ''}</td>
          <td>${esc(c.result)}</td>
        </tr>`,
      )
      .join('');
    parts.push(
      `<div class="sub-title">特性检验（${row.characteristicResults.length}）</div><table class="sub"><thead><tr><th>特性号</th><th>名称</th><th>要求</th><th>实测值</th><th>判定</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  }
  if (row.iqcItems?.length) {
    const rows = row.iqcItems
      .map(
        (c: any) => `<tr>
          <td>${esc(c.itemName)}</td>
          <td>${esc(c.specification ?? '-')}</td>
          <td>${esc(c.sampleQty ?? '-')}</td>
          <td>${esc(c.measuredValues ?? '-')}</td>
          <td>${esc(c.result)}</td>
        </tr>`,
      )
      .join('');
    parts.push(
      `<div class="sub-title">来料检验项（${row.iqcItems.length}）</div><table class="sub"><thead><tr><th>检查项</th><th>规格</th><th>抽样数</th><th>实测值</th><th>判定</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  }
  if (row.defects?.length) {
    const rows = row.defects
      .map(
        (d: any) => `<tr>
          <td>${esc(d.defectCode)}</td>
          <td>${esc(d.description)}</td>
          <td>${esc(d.quantity)}</td>
          <td>${esc(d.severity ?? '-')}</td>
        </tr>`,
      )
      .join('');
    parts.push(
      `<div class="sub-title">缺陷（${row.defects.length}）</div><table class="sub"><thead><tr><th>缺陷代码</th><th>描述</th><th>数量</th><th>严重度</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  }
  return parts.join('') || '-';
}

/** FAI 明细：AS9102 Form 3 特性 + Form 2 过程 */
function faiDetailHtml(row: any): string {
  const parts: string[] = [];
  if (row.characteristics?.length) {
    const rows = row.characteristics
      .map(
        (c: any) => `<tr>
          <td>${esc(c.characteristicNo)}</td>
          <td>${esc(c.name)}</td>
          <td>${esc(c.requirement ?? '-')}</td>
          <td>${esc(c.measuredValues ?? '-')}</td>
          <td>${esc(c.result)}</td>
        </tr>`,
      )
      .join('');
    parts.push(
      `<div class="sub-title">Form 3 特性（${row.characteristics.length}）</div><table class="sub"><thead><tr><th>特性号</th><th>名称</th><th>要求</th><th>实测值</th><th>判定</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  }
  if (row.processes?.length) {
    const rows = row.processes
      .map(
        (p: any) => `<tr>
          <td>${esc(p.processType)}</td>
          <td>${esc(p.name)}</td>
          <td>${esc(p.specification ?? '-')}</td>
          <td>${esc(p.supplierName ?? '-')}</td>
          <td>${esc(p.certificateNo ?? '-')}</td>
          <td>${esc(p.result)}</td>
        </tr>`,
      )
      .join('');
    parts.push(
      `<div class="sub-title">Form 2 过程（${row.processes.length}）</div><table class="sub"><thead><tr><th>类型</th><th>名称</th><th>规格</th><th>供应商</th><th>证书号</th><th>判定</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  }
  return parts.join('') || '-';
}

/**
 * 审核证据包：一键聚合 AS9100 审计所需的关键证据（电子签名审批、
 * 审计日志、保存期台账、质量记录），生成自包含 HTML 报告供离线查阅/归档。
 */
@Injectable()
export class AuditEvidenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly retentionService: RetentionService,
  ) {}

  async collect(): Promise<EvidencePackageData> {
    const [
      signedApprovals,
      auditLogCount,
      recentAuditLogs,
      retention,
      inspections,
      inspectionCount,
      faiReports,
      faiCount,
      nonconformances,
      ncrCount,
      materialCertificates,
      certCount,
      approvalCount,
    ] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: { signedAt: { not: null } },
        orderBy: { createdAt: 'desc' },
        take: 500,
        include: { user: { select: { username: true } } },
      }),
      this.prisma.auditLog.count(),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 200,
        include: { user: { select: { username: true } } },
      }),
      this.retentionService.getRecords({ limit: 1000 }),
      this.prisma.inspectionRecord.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          inspectionNo: true,
          inspectionType: true,
          result: true,
          inspectedAt: true,
          sourceType: true,
          sourceId: true,
          operationNo: true,
          remarks: true,
          characteristicResults: {
            orderBy: { createdAt: 'asc' },
            select: {
              characteristicNo: true,
              name: true,
              requirement: true,
              measuredValue: true,
              measuredValues: true,
              meanValue: true,
              result: true,
            },
          },
          iqcItems: {
            orderBy: { createdAt: 'asc' },
            select: {
              itemName: true,
              specification: true,
              sampleQty: true,
              measuredValues: true,
              result: true,
            },
          },
          defects: {
            select: {
              defectCode: true,
              description: true,
              quantity: true,
              severity: true,
            },
          },
        },
      }),
      this.prisma.inspectionRecord.count(),
      this.prisma.faiReport.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          faiNo: true,
          faiType: true,
          status: true,
          approvedAt: true,
          lotNo: true,
          serialNo: true,
          characteristics: {
            orderBy: { createdAt: 'asc' },
            select: {
              characteristicNo: true,
              name: true,
              requirement: true,
              measuredValues: true,
              result: true,
            },
          },
          processes: {
            orderBy: { createdAt: 'asc' },
            select: {
              processType: true,
              name: true,
              specification: true,
              supplierName: true,
              certificateNo: true,
              result: true,
            },
          },
        },
      }),
      this.prisma.faiReport.count(),
      this.prisma.nonconformance.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          ncrNo: true,
          sourceType: true,
          sourceId: true,
          workOrderId: true,
          description: true,
          responsibleDept: true,
          quantity: true,
          disposition: true,
          dispositionReason: true,
          reworkOrderId: true,
          reinspectionId: true,
          mrbApprovedBy: true,
          mrbApprovedAt: true,
          status: true,
          closedAt: true,
          closedBy: true,
        },
      }),
      this.prisma.nonconformance.count(),
      this.prisma.materialCertificate.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          certType: true,
          certNo: true,
          issuer: true,
          issuedAt: true,
          validUntil: true,
          verified: true,
          verifiedBy: true,
          verifiedAt: true,
          remarks: true,
          lot: {
            select: {
              lotNo: true,
              material: { select: { code: true, name: true } },
            },
          },
        },
      }),
      this.prisma.materialCertificate.count(),
      this.prisma.supplierApproval.count(),
    ]);

    // 解析 NCR 关联的返工工单与复检记录（reworkOrderId/reinspectionId 为弱关联）
    const reworkIds = nonconformances
      .map((n) => n.reworkOrderId)
      .filter((v): v is string => !!v);
    const reinspectionIds = nonconformances
      .map((n) => n.reinspectionId)
      .filter((v): v is string => !!v);

    const [reworkOrders, reinspections] = await Promise.all([
      reworkIds.length
        ? this.prisma.workOrder.findMany({
            where: { id: { in: reworkIds } },
            select: { id: true, workOrderNo: true, status: true },
          })
        : Promise.resolve([] as any[]),
      reinspectionIds.length
        ? this.prisma.inspectionRecord.findMany({
            where: { id: { in: reinspectionIds } },
            select: { id: true, inspectionNo: true, result: true },
          })
        : Promise.resolve([] as any[]),
    ]);

    const reworkMap = new Map(reworkOrders.map((r) => [r.id, r]));
    const reinspectionMap = new Map(reinspections.map((r) => [r.id, r]));

    const ncrDetails = nonconformances.map((n) => ({
      ...n,
      reworkOrder: n.reworkOrderId ? reworkMap.get(n.reworkOrderId) ?? null : null,
      reinspection: n.reinspectionId
        ? reinspectionMap.get(n.reinspectionId) ?? null
        : null,
    }));

    return {
      generatedAt: new Date().toISOString(),
      counts: {
        auditLogs: auditLogCount,
        signedApprovals: signedApprovals.length,
        retention: retention.total,
        inspections: inspectionCount,
        faiReports: faiCount,
        nonconformances: ncrCount,
        materialCertificates: certCount,
        supplierApprovals: approvalCount,
      },
      signedApprovals: signedApprovals.map((row) => ({
        createdAt: row.createdAt,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        username: row.user?.username ?? null,
        signedBy: row.signedBy,
        signedAt: row.signedAt,
        oldValue: row.oldValue,
        newValue: row.newValue,
        ipAddress: row.ipAddress,
      })),
      recentAuditLogs: recentAuditLogs.map((row) => ({
        createdAt: row.createdAt,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        username: row.user?.username ?? null,
        signedBy: row.signedBy,
        signedAt: row.signedAt,
        oldValue: row.oldValue,
        newValue: row.newValue,
        ipAddress: row.ipAddress,
      })),
      retention,
      inspections,
      faiReports,
      nonconformances: ncrDetails,
      materialCertificates,
    };
  }

  buildPackageHtml(data: EvidencePackageData): string {
    const approvalRows = data.signedApprovals
      .map(
        (row) => `<tr>
          <td>${esc(fmtDateTime(row.createdAt))}</td>
          <td>${esc(row.action)}</td>
          <td>${esc(row.username ?? '-')}</td>
          <td>${esc(row.signedBy ?? '-')}</td>
          <td>${esc(fmtDateTime(row.signedAt))}</td>
          <td>${esc(row.targetType)}/${esc(row.targetId)}</td>
          <td class="diff">${esc(fmtDiff(row.oldValue))}</td>
          <td class="diff">${esc(fmtDiff(row.newValue))}</td>
        </tr>`,
      )
      .join('');

    const auditRows = data.recentAuditLogs
      .map(
        (row) => `<tr>
          <td>${esc(fmtDateTime(row.createdAt))}</td>
          <td>${esc(row.action)}</td>
          <td>${esc(row.username ?? '-')}</td>
          <td>${esc(row.targetType)}/${esc(row.targetId)}</td>
          <td>${esc(row.ipAddress ?? '-')}</td>
        </tr>`,
      )
      .join('');

    const retentionOrder = [
      'INSPECTION',
      'FAI',
      'NCR',
      'MATERIAL_CERT',
      'CALIBRATION',
      'MAINTENANCE',
      'REQUALIFICATION',
    ];
    const retentionRows = retentionOrder
      .map((type) => {
        const rows = data.retention.items.filter((row) => row.type === type);
        if (rows.length === 0) return '';
        const label = rows[0].typeLabel || type;
        const body = rows
          .map(
            (row) => `<tr>
          <td>${esc(row.no)}</td>
          <td>${esc(fmtDateTime(row.refDate))}</td>
          <td>${esc(row.retentionYears)} 年</td>
          <td>${esc(fmtDateTime(row.retentionUntil))}</td>
          <td>${esc(row.status)}</td>
        </tr>`,
          )
          .join('');
        return `<tr class="group"><td colspan="5">${esc(label)}（${rows.length} 条）</td></tr>${body}`;
      })
      .join('');

    const inspectionRows = data.inspections
      .map(
        (row) => `<tr>
          <td>${esc(row.inspectionNo)}</td>
          <td>${esc(row.inspectionType)}</td>
          <td>${esc(row.result)}</td>
          <td>${esc(fmtDateTime(row.inspectedAt))}</td>
          <td>${inspectionDetailHtml(row)}</td>
        </tr>`,
      )
      .join('');

    const faiRows = data.faiReports
      .map(
        (row) => `<tr>
          <td>${esc(row.faiNo)}</td>
          <td>${esc(row.faiType ?? '-')}</td>
          <td>${esc(row.status)}</td>
          <td>${esc(fmtDateTime(row.approvedAt))}</td>
          <td>${faiDetailHtml(row)}</td>
        </tr>`,
      )
      .join('');

    const ncrRows = data.nonconformances
      .map(
        (row) => `<tr>
          <td>${esc(row.ncrNo)}</td>
          <td>${esc(row.description ?? '-')}</td>
          <td>${esc(row.status)}</td>
          <td>${esc(row.disposition ?? '-')}</td>
          <td>${esc(row.dispositionReason ?? '-')}</td>
          <td>${esc(row.mrbApprovedBy ?? '-')}<div class="muted">${esc(fmtDateTime(row.mrbApprovedAt))}</div></td>
          <td>${esc(row.reworkOrder?.workOrderNo ?? row.reworkOrderId ?? '-')}<div class="muted">${esc(row.reinspection?.inspectionNo ?? row.reinspectionId ?? '-')}</div></td>
          <td>${esc(row.closedBy ?? '-')}<div class="muted">${esc(fmtDateTime(row.closedAt))}</div></td>
        </tr>`,
      )
      .join('');

    const certRows = data.materialCertificates
      .map(
        (row) => `<tr>
          <td>${esc(row.certType)}</td>
          <td>${esc(row.certNo)}</td>
          <td>${esc(row.lot?.lotNo ?? '-')}</td>
          <td>${esc(row.lot?.material?.code ?? '-')} ${esc(row.lot?.material?.name ?? '')}</td>
          <td>${esc(row.issuer ?? '-')}</td>
          <td>${esc(fmtDateTime(row.issuedAt))}</td>
          <td>${esc(fmtDateTime(row.validUntil))}</td>
          <td>${row.verified ? '已校验' : '未校验'}</td>
          <td>${esc(row.verifiedBy ?? '-')}<div class="muted">${esc(fmtDateTime(row.verifiedAt))}</div></td>
        </tr>`,
      )
      .join('');

    const c = data.counts;
    const ret = data.retention.summary;

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>AS9100 审核证据包</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; margin: 0; background: #f5f7fa; color: #303133; }
  .wrap { max-width: 1200px; margin: 0 auto; padding: 24px; }
  header { background: #1f2d3d; color: #fff; padding: 24px 28px; border-radius: 8px; }
  header h1 { margin: 0 0 6px; font-size: 20px; }
  header p { margin: 0; color: #c0c4cc; font-size: 13px; }
  section { background: #fff; border-radius: 8px; padding: 20px 24px; margin-top: 16px; box-shadow: 0 1px 3px rgba(0,0,0,.06); }
  section h2 { margin: 0 0 12px; font-size: 16px; border-left: 4px solid #409eff; padding-left: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { border: 1px solid #ebeef5; padding: 8px 10px; text-align: left; vertical-align: top; }
  th { background: #f5f7fa; font-weight: 600; white-space: nowrap; }
  tr:nth-child(even) td { background: #fafafa; }
  .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
  .card { background: #fff; border-radius: 8px; padding: 16px; box-shadow: 0 1px 3px rgba(0,0,0,.06); }
  .card .num { font-size: 26px; font-weight: 700; color: #409eff; }
  .card .label { font-size: 13px; color: #909399; margin-top: 4px; }
  .diff { font-family: monospace; font-size: 12px; word-break: break-all; max-width: 320px; }
  .group td { background: #ecf5ff; font-weight: 600; color: #409eff; }
  .sub { width: 100%; margin: 0; font-size: 12px; }
  .sub th, .sub td { padding: 4px 6px; }
  .sub-title { font-size: 12px; color: #909399; margin: 6px 0 4px; }
  .sub-title:first-child { margin-top: 0; }
  .muted { color: #909399; font-size: 12px; }
  footer { text-align: center; color: #909399; font-size: 12px; padding: 20px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>AS9100 审核证据包</h1>
    <p>生成时间：${esc(fmtDateTime(data.generatedAt))} · 自包含离线报告 · 数据以系统当前状态为准</p>
  </header>

  <div class="cards" style="margin-top:16px;">
    <div class="card"><div class="num">${esc(c.auditLogs)}</div><div class="label">审计日志总数</div></div>
    <div class="card"><div class="num">${esc(c.signedApprovals)}</div><div class="label">电子签名审批</div></div>
    <div class="card"><div class="num">${esc(c.retention)}</div><div class="label">保存期记录</div></div>
    <div class="card"><div class="num">${esc(c.inspections)}</div><div class="label">检验记录</div></div>
    <div class="card"><div class="num">${esc(c.faiReports)}</div><div class="label">FAI 报告</div></div>
    <div class="card"><div class="num">${esc(c.nonconformances)}</div><div class="label">不合格品报告</div></div>
    <div class="card"><div class="num">${esc(c.materialCertificates)}</div><div class="label">材料证书</div></div>
    <div class="card"><div class="num">${esc(c.supplierApprovals)}</div><div class="label">供应商批准</div></div>
  </div>

  <section>
    <h2>电子签名审批记录（含变更前后快照）</h2>
    <table>
      <thead><tr><th>时间</th><th>操作</th><th>用户</th><th>签名人</th><th>签名时间</th><th>目标</th><th>变更前</th><th>变更后</th></tr></thead>
      <tbody>${approvalRows || '<tr><td colspan="8">暂无电子签名审批记录</td></tr>'}</tbody>
    </table>
  </section>

  <section>
    <h2>保存期台账（安全 ${esc(ret.safe)} / 即将到期 ${esc(ret.expiring)} / 已到期 ${esc(ret.expired)}）</h2>
    <table>
      <thead><tr><th>编号</th><th>基准日</th><th>保留年限</th><th>到期日</th><th>状态</th></tr></thead>
      <tbody>${retentionRows || '<tr><td colspan="5">暂无保存期记录</td></tr>'}</tbody>
    </table>
  </section>

  <section>
    <h2>检验记录（近 ${esc(data.inspections.length)} 条，含特性实测与缺陷明细）</h2>
    <table>
      <thead><tr><th>检验单号</th><th>类型</th><th>结果</th><th>检验时间</th><th>明细</th></tr></thead>
      <tbody>${inspectionRows || '<tr><td colspan="5">暂无检验记录</td></tr>'}</tbody>
    </table>
  </section>

  <section>
    <h2>首件检验 FAI（近 ${esc(data.faiReports.length)} 条，含 Form 3 特性 / Form 2 过程）</h2>
    <table>
      <thead><tr><th>FAI 单号</th><th>类型</th><th>状态</th><th>批准时间</th><th>明细</th></tr></thead>
      <tbody>${faiRows || '<tr><td colspan="5">暂无 FAI 记录</td></tr>'}</tbody>
    </table>
  </section>

  <section>
    <h2>不合格品报告 NCR（近 ${esc(data.nonconformances.length)} 条，含 MRB 处置 / 返工 / 复检）</h2>
    <table>
      <thead><tr><th>NCR 单号</th><th>描述</th><th>状态</th><th>处置</th><th>处置理由</th><th>MRB 批准</th><th>返工/复检</th><th>关闭</th></tr></thead>
      <tbody>${ncrRows || '<tr><td colspan="8">暂无 NCR 记录</td></tr>'}</tbody>
    </table>
  </section>

  <section>
    <h2>材料证书（近 ${esc(data.materialCertificates.length)} 条）</h2>
    <table>
      <thead><tr><th>类型</th><th>证书号</th><th>批次</th><th>物料</th><th>签发方</th><th>签发日期</th><th>有效期至</th><th>校验状态</th><th>校验人/时间</th></tr></thead>
      <tbody>${certRows || '<tr><td colspan="9">暂无材料证书</td></tr>'}</tbody>
    </table>
  </section>

  <section>
    <h2>审计日志（近 ${esc(data.recentAuditLogs.length)} 条）</h2>
    <table>
      <thead><tr><th>时间</th><th>操作</th><th>用户</th><th>目标</th><th>IP</th></tr></thead>
      <tbody>${auditRows || '<tr><td colspan="5">暂无审计日志</td></tr>'}</tbody>
    </table>
  </section>

  <footer>AeroMachiningOS · AS9100 审核证据包（审计可追溯 · 防篡改）</footer>
</div>
</body>
</html>`;
  }

  async buildPackage(): Promise<{ html: string; filename: string }> {
    const data = await this.collect();
    const html = this.buildPackageHtml(data);
    const stamp = new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[:T]/g, '')
      .replace(/-/g, '');
    return { html, filename: `audit-evidence-${stamp}.html` };
  }
}
