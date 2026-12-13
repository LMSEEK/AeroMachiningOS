import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';

export interface IssueVerificationDto {
  verificationNo: string;
  shipmentId: string;
  shipmentNo: string;
  docType: string;
  docNo: string;
  fileName: string;
  pdfBuffer: Buffer;
  issuedBy: string;
  stampApplied: boolean;
  documentStatus?: 'DRAFT' | 'RELEASED';
}

@Injectable()
export class DocumentVerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  createVerificationNo(): string {
    // 128 位随机量，避免从连续单号推断或枚举其他副本。
    return `DV-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${randomBytes(16).toString('hex').toUpperCase()}`;
  }

  sha256(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex');
  }

  async issue(dto: IssueVerificationDto) {
    const pdfSha256 = this.sha256(dto.pdfBuffer);
    const record = await this.prisma.documentVerification.create({
      data: {
        verificationNo: dto.verificationNo,
        shipmentId: dto.shipmentId,
        shipmentNo: dto.shipmentNo,
        docType: dto.docType,
        docNo: dto.docNo,
        fileName: dto.fileName,
        pdfSha256,
        issuedBy: dto.issuedBy,
        stampApplied: dto.stampApplied,
        issuedAt: new Date(),
        // 未放行送货单/装箱单允许下载，但只能作为草稿副本验真，不能显示为正式有效放行文件。
        status: dto.documentStatus === 'DRAFT' ? 'DRAFT' : 'VALID',
      },
    });
    return { record, pdfSha256 };
  }

  async getPublic(verificationNo: string, trackQuery = true) {
    const record = await this.getRecord(verificationNo, trackQuery);
    return this.toPublic(record);
  }

  async verifyPdf(verificationNo: string, file: any) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('请上传需要核验的 PDF 文件');
    }
    if (file.buffer.length > 10 * 1024 * 1024) {
      throw new BadRequestException('PDF 文件不得超过 10 MB');
    }
    const record = await this.getRecord(verificationNo, true);
    const publicRecord = this.toPublic(record);
    const actualSha256 = this.sha256(file.buffer);
    const hashMatch = actualSha256 === record.pdfSha256;
    return {
      ...publicRecord,
      hashMatch,
      integrityStatus: hashMatch ? 'MATCH' : 'MISMATCH',
      actualSha256,
      verified: record.status === 'VALID' && hashMatch,
      message: !hashMatch
        ? '上传文件的 SHA-256 与签发记录不一致，文件可能被修改，或上传了其他版本/副本。'
        : record.status === 'DRAFT'
          ? '草稿副本哈希一致，但该文件尚未正式放行，不能作为正式交付或放行凭证。'
          : record.status === 'REVOKED'
            ? '文件哈希一致，但该副本已被吊销。'
            : '上传文件与签发时保存的 SHA-256 完全一致。',
    };
  }

  async listForShipment(shipmentId: string) {
    const records = await this.prisma.documentVerification.findMany({
      where: { shipmentId },
      orderBy: { issuedAt: 'desc' },
      take: 500,
    });
    return records.map((record) => this.toInternal(record));
  }

  async revokeOne(verificationNo: string, reason: string, userId: string, ipAddress?: string | null) {
    const normalizedReason = this.validateReason(reason);
    const record = await this.prisma.documentVerification.findUnique({
      where: { verificationNo: this.normalizeNo(verificationNo) },
    });
    if (!record) throw new NotFoundException('验真副本不存在');
    if (record.status === 'REVOKED') {
      return { record: this.toInternal(record), changed: false };
    }

    const updated = await this.prisma.documentVerification.update({
      where: { id: record.id },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
        revokedBy: userId,
        revokeReason: normalizedReason,
      },
    });
    await this.auditService.log(
      userId,
      'REVOKE_DOCUMENT_VERIFICATION',
      'DocumentVerification',
      record.id,
      { status: record.status },
      { verificationNo: record.verificationNo, status: 'REVOKED', reason: normalizedReason },
      ipAddress,
    );
    return { record: this.toInternal(updated), changed: true };
  }

  async revokeDocument(
    dto: { shipmentId: string; docType: string; docNo: string },
    reason: string,
    userId: string,
    ipAddress?: string | null,
  ) {
    const normalizedReason = this.validateReason(reason);
    if (!dto.shipmentId || !dto.docType || !dto.docNo) {
      throw new BadRequestException('shipmentId、docType 和 docNo 均为必填项');
    }
    const result = await this.prisma.documentVerification.updateMany({
      where: {
        shipmentId: dto.shipmentId,
        docType: dto.docType,
        docNo: dto.docNo,
        status: { in: ['VALID', 'DRAFT'] },
      },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
        revokedBy: userId,
        revokeReason: normalizedReason,
      },
    });
    await this.auditService.log(
      userId,
      'REVOKE_DOCUMENT_VERIFICATION_BATCH',
      'Shipment',
      dto.shipmentId,
      null,
      { ...dto, reason: normalizedReason, revokedCount: result.count },
      ipAddress,
    );
    return { ...dto, revokedCount: result.count, changed: result.count > 0 };
  }

  private async getRecord(verificationNo: string, trackQuery: boolean) {
    const normalizedNo = this.normalizeNo(verificationNo);
    const existing = await this.prisma.documentVerification.findUnique({
      where: { verificationNo: normalizedNo },
    });
    if (!existing) {
      throw new NotFoundException('未找到该验真编号对应的签发记录');
    }
    if (trackQuery) {
      // 计数更新失败时不返回成功结果，避免把未完整处理的查询当成有效验真。
      return this.prisma.documentVerification.update({
        where: { id: existing.id },
        data: { queryCount: { increment: 1 }, lastQueriedAt: new Date() },
      });
    }
    return existing;
  }

  private toPublic(record: any) {
    return {
      verificationNo: record.verificationNo,
      docType: record.docType,
      docNo: record.docNo,
      fileName: record.fileName,
      status: record.status,
      valid: record.status === 'VALID',
      draft: record.status === 'DRAFT',
      issuedAt: record.issuedAt,
      queryCount: record.queryCount,
      lastQueriedAt: record.lastQueriedAt,
      revokedAt: record.revokedAt,
      revokeReason: record.status === 'REVOKED' ? record.revokeReason : null,
      stampApplied: record.stampApplied,
      integrityMethod: 'SHA-256',
      notice: '验真结果仅对应本系统签发记录及所上传文件的完整性；无法识别原样复印、拍照或扫描复制，也不等同于 CA 数字签名。',
    };
  }

  private normalizeNo(value: string): string {
    const normalized = String(value || '').trim().toUpperCase();
    if (!/^DV-\d{8}-[A-F0-9]{32}$/.test(normalized)) {
      throw new NotFoundException('验真编号格式不正确或记录不存在');
    }
    return normalized;
  }

  private validateReason(reason: string): string {
    const value = String(reason || '').trim();
    if (value.length < 2 || value.length > 300) {
      throw new BadRequestException('吊销原因须为 2–300 个字符');
    }
    return value;
  }

  private toInternal(record: any) {
    return {
      id: record.id,
      verificationNo: record.verificationNo,
      shipmentId: record.shipmentId,
      shipmentNo: record.shipmentNo,
      docType: record.docType,
      docNo: record.docNo,
      fileName: record.fileName,
      status: record.status,
      draft: record.status === 'DRAFT',
      stampApplied: record.stampApplied,
      issuedAt: record.issuedAt,
      queryCount: record.queryCount,
      revokedAt: record.revokedAt,
      revokedBy: record.revokedBy,
      revokeReason: record.revokeReason,
    };
  }
}
