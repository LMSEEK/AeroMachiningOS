import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreateCertificateDto {
  lotId: string;
  certType?: string;
  certNo: string;
  issuer?: string;
  issuedAt?: string;
  validUntil?: string;
  fileName?: string;
  remarks?: string;
}

export interface VerifyCertificateDto {
  verified?: boolean;
  remarks?: string;
}

export interface CreateSuspiciousReportDto {
  lotId: string;
  description: string;
  supplierId?: string;
}

export interface CloseSuspiciousReportDto {
  status?: string;
  disposition?: string;
  remarks?: string;
}

export const CERT_TYPES = ['COC', 'COA', 'TEST_REPORT'];
export const SOURCE_TYPES = [
  'ORIGINAL_MANUFACTURER',
  'AUTHORIZED_DISTRIBUTOR',
  'INDEPENDENT_DISTRIBUTOR',
  'BROKER',
];
const DISPOSITIONS = ['QUARANTINE', 'RETURN', 'SCRAP', 'RELEASE'];

/**
 * 假冒件防控与合格证明（CoC）：
 * 证书登记/校验、可疑件报告、隔离与处置闭环。
 */
@Injectable()
export class CocService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async findCertificates(lotId?: string, verified?: string) {
    const where: any = {};
    if (lotId) where.lotId = lotId;
    if (verified === 'true') where.verified = true;
    if (verified === 'false') where.verified = false;

    const certificates = await this.prisma.materialCertificate.findMany({
      where,
      include: { lot: { include: { material: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return this.enrichUsers(certificates, 'verifiedBy');
  }

  async createCertificate(dto: CreateCertificateDto, userId: string) {
    if (!dto.certNo?.trim()) {
      throw new BadRequestException('证书编号不能为空');
    }
    const lot = await this.prisma.materialLot.findUnique({
      where: { id: dto.lotId },
      include: { material: true },
    });
    if (!lot) {
      throw new NotFoundException('材料批次不存在');
    }
    const certType = (dto.certType || 'COC').toUpperCase();
    if (!CERT_TYPES.includes(certType)) {
      throw new BadRequestException('证书类型仅支持 COC / COA / TEST_REPORT');
    }

    const certificate = await this.prisma.materialCertificate.create({
      data: {
        lotId: dto.lotId,
        certType,
        certNo: dto.certNo.trim(),
        issuer: dto.issuer,
        issuedAt: dto.issuedAt ? new Date(dto.issuedAt) : null,
        validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
        fileName: dto.fileName,
        remarks: dto.remarks,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_MATERIAL_CERTIFICATE',
      'MaterialCertificate',
      certificate.id,
      null,
      { ...dto, certType },
    );

    return this.findCertificates(dto.lotId).then((list) =>
      list.find((item) => item.id === certificate.id),
    );
  }

  /** 校验证书：verified=true 视为校验通过，可解除 CoC 放行门禁 */
  async verifyCertificate(id: string, dto: VerifyCertificateDto, userId: string) {
    const certificate = await this.prisma.materialCertificate.findUnique({ where: { id } });
    if (!certificate) {
      throw new NotFoundException('证书不存在');
    }
    const verified = dto.verified ?? true;
    const updated = await this.prisma.materialCertificate.update({
      where: { id },
      data: {
        verified,
        verifiedBy: verified ? userId : null,
        verifiedAt: verified ? new Date() : null,
        remarks: dto.remarks === undefined ? undefined : dto.remarks,
      },
    });
    await this.auditService.log(
      userId,
      verified ? 'VERIFY_MATERIAL_CERTIFICATE' : 'UNVERIFY_MATERIAL_CERTIFICATE',
      'MaterialCertificate',
      id,
      { verified: certificate.verified },
      { verified, remarks: dto.remarks },
    );
    return updated;
  }

  async findSuspiciousReports(status?: string) {
    const where: any = {};
    if (status) where.status = status;
    const reports = await this.prisma.suspiciousPartReport.findMany({
      where,
      include: {
        lot: { include: { material: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return this.enrichUsers(reports, 'reportedBy', 'closedBy');
  }

  /** 创建可疑件报告：批次立即置为隔离并打嫌疑标记 */
  async createSuspiciousReport(dto: CreateSuspiciousReportDto, userId: string) {
    if (!dto.description?.trim()) {
      throw new BadRequestException('可疑件描述不能为空');
    }
    const lot = await this.prisma.materialLot.findUnique({
      where: { id: dto.lotId },
      include: { material: true },
    });
    if (!lot) {
      throw new NotFoundException('材料批次不存在');
    }

    const reportNo = await this.numberingService.generateSprNo();
    const report = await this.prisma.$transaction(async (tx) => {
      const created = await tx.suspiciousPartReport.create({
        data: {
          reportNo,
          lotId: dto.lotId,
          supplierId: dto.supplierId || null,
          description: dto.description.trim(),
          status: 'OPEN',
          reportedBy: userId,
        },
      });
      await tx.materialLot.update({
        where: { id: dto.lotId },
        data: { status: 'QUARANTINE', suspicious: true },
      });
      return created;
    });

    await this.auditService.log(
      userId,
      'CREATE_SUSPICIOUS_PART_REPORT',
      'SuspiciousPartReport',
      report.id,
      { lotStatus: lot.status },
      { reportNo, lotNo: lot.lotNo, description: dto.description, lotStatus: 'QUARANTINE' },
    );

    return this.findSuspiciousReports().then((list) =>
      list.find((item) => item.id === report.id),
    );
  }

  /**
   * 关闭可疑件报告并执行处置：
   * RELEASE 放行在库、RETURN/SCRAP 拒收、QUARANTINE 继续隔离。
   */
  async closeSuspiciousReport(id: string, dto: CloseSuspiciousReportDto, userId: string) {
    const report = await this.prisma.suspiciousPartReport.findUnique({
      where: { id },
      include: { lot: { include: { material: true } } },
    });
    if (!report) {
      throw new NotFoundException('可疑件报告不存在');
    }
    if (report.status === 'CLOSED') {
      throw new BadRequestException('该可疑件报告已关闭');
    }

    const status = (dto.status || 'CLOSED').toUpperCase();
    if (!['CONFIRMED', 'CLOSED'].includes(status)) {
      throw new BadRequestException('报告状态仅支持 CONFIRMED / CLOSED');
    }

    if (status === 'CONFIRMED') {
      const confirmed = await this.prisma.suspiciousPartReport.update({
        where: { id },
        data: { status: 'CONFIRMED', remarks: dto.remarks },
      });
      await this.auditService.log(userId, 'CONFIRM_SUSPICIOUS_PART', 'SuspiciousPartReport', id, report, {
        status: 'CONFIRMED',
      });
      return confirmed;
    }

    const disposition = (dto.disposition || '').toUpperCase();
    if (!DISPOSITIONS.includes(disposition)) {
      throw new BadRequestException('关闭可疑件报告必须选择处置方式（隔离/退货/报废/放行）');
    }

    const lot = report.lot;
    if (disposition === 'RELEASE') {
      if (lot.iqcRequired && !['PASSED', 'WAIVED'].includes(lot.iqcStatus || '')) {
        throw new BadRequestException('该批次来料检验尚未合格，不能放行');
      }
      if (lot.material.cocRequired) {
        const cert = await this.prisma.materialCertificate.findFirst({
          where: { lotId: lot.id, certType: 'COC', verified: true },
        });
        if (!cert) {
          throw new BadRequestException('该物料要求合格证明（CoC），请先登记并校验 CoC 后才能放行');
        }
      }
    }

    const lotStatus =
      disposition === 'RELEASE' ? 'INSTOCK' : disposition === 'QUARANTINE' ? 'QUARANTINE' : 'REJECTED';
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.suspiciousPartReport.update({
        where: { id },
        data: {
          status: 'CLOSED',
          disposition,
          remarks: dto.remarks,
          closedBy: userId,
          closedAt: now,
        },
      });
      await tx.materialLot.update({
        where: { id: lot.id },
        data: { status: lotStatus, suspicious: disposition === 'RELEASE' ? false : lot.suspicious },
      });
    });

    await this.auditService.log(
      userId,
      'CLOSE_SUSPICIOUS_PART_REPORT',
      'SuspiciousPartReport',
      id,
      { status: report.status, lotStatus: lot.status },
      { status: 'CLOSED', disposition, lotStatus, remarks: dto.remarks },
    );

    return this.findSuspiciousReports().then((list) =>
      list.find((item) => item.id === id),
    );
  }

  private async enrichUsers<T extends Record<string, any>>(records: T[], ...fields: string[]): Promise<T[]> {
    const ids = Array.from(
      new Set(records.flatMap((record) => fields.map((field) => record[field])).filter(Boolean)),
    ) as string[];
    if (!ids.length) {
      return records.map((record) => ({ ...record }));
    }
    const users = await this.prisma.user.findMany({ where: { id: { in: ids } } });
    const userMap = new Map(users.map((user) => [user.id, user.displayName || user.username]));
    return records.map((record) => {
      const enriched: Record<string, any> = { ...record };
      for (const field of fields) {
        if (record[field]) {
          enriched[`${field}Name`] = userMap.get(record[field]) || null;
        }
      }
      return enriched as T;
    });
  }
}
