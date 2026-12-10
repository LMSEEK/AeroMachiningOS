import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export type RetentionType =
  | 'INSPECTION'
  | 'FAI'
  | 'NCR'
  | 'MATERIAL_CERT'
  | 'CALIBRATION'
  | 'MAINTENANCE'
  | 'REQUALIFICATION';

export type RetentionStatus = 'SAFE' | 'EXPIRING' | 'EXPIRED';

const DEFAULT_WARNING_DAYS = 90;

interface RetentionRule {
  type: RetentionType;
  label: string;
  retentionYears: number;
}

/** 质量记录保留年限默认值（AS9100/AS9102 惯例：质量记录 10 年，设备/校准 5 年） */
const RULES: RetentionRule[] = [
  { type: 'INSPECTION', label: '检验记录', retentionYears: 10 },
  { type: 'FAI', label: '首件检验报告', retentionYears: 10 },
  { type: 'NCR', label: '不合格品报告', retentionYears: 10 },
  { type: 'MATERIAL_CERT', label: '材料证书 / CoC', retentionYears: 10 },
  { type: 'CALIBRATION', label: '量具校准记录', retentionYears: 5 },
  { type: 'MAINTENANCE', label: '设备保养记录', retentionYears: 5 },
  { type: 'REQUALIFICATION', label: '特殊过程再确认记录', retentionYears: 10 },
];

interface RawRecord {
  type: RetentionType;
  id: string;
  no: string;
  refDate: Date;
}

/**
 * 质量记录保存期管理：按记录类别设定保留年限，基于各记录的「基准日」
 * （检验/校准/维护/再确认的执行日、FAI 批准日、NCR 关闭日、CoC 签发日）
 * 计算到期日，输出统一台账与 SAFE / EXPIRING / EXPIRED 状态，用于 AS9100 追溯留痕。
 */
@Injectable()
export class RetentionService {
  constructor(private readonly prisma: PrismaService) {}

  getConfig() {
    return {
      warningDays: DEFAULT_WARNING_DAYS,
      types: RULES.map((r) => ({ type: r.type, label: r.label, retentionYears: r.retentionYears })),
    };
  }

  async getRecords(query: {
    type?: string;
    status?: RetentionStatus;
    limit?: number;
    skip?: number;
  }) {
    const now = new Date();
    const raw = await this.loadAll(query.type);

    const items = raw
      .map((r) => {
        const rule = RULES.find((x) => x.type === r.type) as RetentionRule;
        const retentionUntil = new Date(
          r.refDate.getTime() + rule.retentionYears * 365 * 86400000,
        );
        return {
          type: r.type,
          typeLabel: rule.label,
          id: r.id,
          no: r.no,
          refDate: r.refDate,
          retentionYears: rule.retentionYears,
          retentionUntil,
          status: this.classify(retentionUntil, now),
        };
      })
      .filter((r) => !query.status || r.status === query.status)
      .sort((a, b) => a.retentionUntil.getTime() - b.retentionUntil.getTime());

    const summary = { safe: 0, expiring: 0, expired: 0 };
    for (const it of items) {
      if (it.status === 'SAFE') summary.safe += 1;
      else if (it.status === 'EXPIRING') summary.expiring += 1;
      else summary.expired += 1;
    }

    const skip = query.skip ?? 0;
    const limit = query.limit ?? 50;
    const page = items.slice(skip, skip + limit).map((it) => ({
      ...it,
      refDate: it.refDate.toISOString(),
      retentionUntil: it.retentionUntil.toISOString(),
    }));

    return { total: items.length, limit, skip, summary, items: page };
  }

  private classify(retentionUntil: Date, now: Date): RetentionStatus {
    const diff = retentionUntil.getTime() - now.getTime();
    if (diff <= 0) return 'EXPIRED';
    if (diff <= DEFAULT_WARNING_DAYS * 86400000) return 'EXPIRING';
    return 'SAFE';
  }

  private async loadAll(type?: string): Promise<RawRecord[]> {
    const want = (t: RetentionType) => !type || type === t;
    const rows: RawRecord[] = [];

    if (want('INSPECTION')) {
      const list = await this.prisma.inspectionRecord.findMany({
        select: { id: true, inspectionNo: true, inspectedAt: true, createdAt: true },
      });
      for (const r of list) {
        rows.push({ type: 'INSPECTION', id: r.id, no: r.inspectionNo, refDate: r.inspectedAt ?? r.createdAt });
      }
    }
    if (want('FAI')) {
      const list = await this.prisma.faiReport.findMany({
        select: { id: true, faiNo: true, approvedAt: true, createdAt: true },
      });
      for (const r of list) {
        rows.push({ type: 'FAI', id: r.id, no: r.faiNo, refDate: r.approvedAt ?? r.createdAt });
      }
    }
    if (want('NCR')) {
      const list = await this.prisma.nonconformance.findMany({
        select: { id: true, ncrNo: true, closedAt: true, createdAt: true },
      });
      for (const r of list) {
        rows.push({ type: 'NCR', id: r.id, no: r.ncrNo, refDate: r.closedAt ?? r.createdAt });
      }
    }
    if (want('MATERIAL_CERT')) {
      const list = await this.prisma.materialCertificate.findMany({
        select: { id: true, certNo: true, issuedAt: true, createdAt: true },
      });
      for (const r of list) {
        rows.push({ type: 'MATERIAL_CERT', id: r.id, no: r.certNo, refDate: r.issuedAt ?? r.createdAt });
      }
    }
    if (want('CALIBRATION')) {
      const list = await this.prisma.calibrationRecord.findMany({
        select: { id: true, recordNo: true, calibratedAt: true },
      });
      for (const r of list) {
        rows.push({ type: 'CALIBRATION', id: r.id, no: r.recordNo, refDate: r.calibratedAt });
      }
    }
    if (want('MAINTENANCE')) {
      const list = await this.prisma.maintenanceRecord.findMany({
        select: { id: true, recordNo: true, performedAt: true },
      });
      for (const r of list) {
        rows.push({ type: 'MAINTENANCE', id: r.id, no: r.recordNo, refDate: r.performedAt });
      }
    }
    if (want('REQUALIFICATION')) {
      const list = await this.prisma.processRequalification.findMany({
        select: { id: true, recordNo: true, performedAt: true },
      });
      for (const r of list) {
        rows.push({ type: 'REQUALIFICATION', id: r.id, no: r.recordNo, refDate: r.performedAt });
      }
    }

    return rows;
  }
}
