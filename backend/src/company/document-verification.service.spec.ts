import { NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DocumentVerificationService } from './document-verification.service';

const no = `DV-20261212-${'A'.repeat(32)}`;

describe('DocumentVerificationService', () => {
  let prisma: any;
  let audit: any;
  let service: DocumentVerificationService;
  let records: any[];

  const makeRecord = (overrides: any = {}) => ({
    id: 'v1',
    verificationNo: no,
    shipmentId: 'sh1',
    shipmentNo: 'SHP-1',
    docType: 'COC',
    docNo: 'COC-1',
    fileName: 'coc.pdf',
    pdfSha256: createHash('sha256').update('%PDF-original').digest('hex'),
    status: 'VALID',
    issuedAt: new Date('2026-12-12T00:00:00Z'),
    issuedBy: 'internal-user',
    queryCount: 0,
    lastQueriedAt: null,
    revokedAt: null,
    revokedBy: null,
    revokeReason: null,
    stampApplied: false,
    ...overrides,
  });

  beforeEach(() => {
    records = [makeRecord()];
    prisma = {
      documentVerification: {
        create: jest.fn(async ({ data }: any) => {
          const record = { id: `v${records.length + 1}`, queryCount: 0, status: 'VALID', ...data };
          records.push(record);
          return record;
        }),
        findUnique: jest.fn(async ({ where }: any) => records.find((r) =>
          r.id === where.id || r.verificationNo === where.verificationNo) || null),
        findMany: jest.fn(async ({ where }: any) => records.filter((r) => r.shipmentId === where.shipmentId)),
        update: jest.fn(async ({ where, data }: any) => {
          const record = records.find((r) => r.id === where.id);
          const { queryCount, ...rest } = data;
          Object.assign(record, rest);
          if (queryCount?.increment) record.queryCount += queryCount.increment;
          return record;
        }),
        updateMany: jest.fn(async ({ where, data }: any) => {
          const allowedStatuses = where.status?.in || [where.status];
          const matched = records.filter((r) => r.shipmentId === where.shipmentId
            && r.docType === where.docType && r.docNo === where.docNo && allowedStatuses.includes(r.status));
          matched.forEach((r) => Object.assign(r, data));
          return { count: matched.length };
        }),
      },
    };
    audit = { log: jest.fn().mockResolvedValue(undefined) };
    service = new DocumentVerificationService(prisma, audit);
  });

  it('生成高熵且格式固定的唯一编号', () => {
    const first = service.createVerificationNo();
    const second = service.createVerificationNo();
    expect(first).toMatch(/^DV-\d{8}-[A-F0-9]{32}$/);
    expect(second).not.toBe(first);
  });

  it('签发时保存最终 PDF 的 SHA-256，不保存公开哈希字段', async () => {
    const buffer = Buffer.from('%PDF-original');
    const result = await service.issue({
      verificationNo: no, shipmentId: 'sh1', shipmentNo: 'SHP-1', docType: 'COC', docNo: 'COC-1',
      fileName: 'coc.pdf', pdfBuffer: buffer, issuedBy: 'u1', stampApplied: true,
    });
    expect(result.pdfSha256).toBe(createHash('sha256').update(buffer).digest('hex'));
    expect(result.record.pdfSha256).toBe(result.pdfSha256);
  });

  it('公开查询增加计数并剔除内部和敏感字段', async () => {
    const result = await service.getPublic(no.toLowerCase());
    expect(result).toMatchObject({ verificationNo: no, status: 'VALID', valid: true, queryCount: 1 });
    expect(result.notice).toContain('原样复印');
    for (const key of ['pdfSha256', 'shipmentId', 'shipmentNo', 'issuedBy', 'revokedBy', 'id']) {
      expect(result).not.toHaveProperty(key);
    }
    const second = await service.getPublic(no);
    expect(second.queryCount).toBe(2);
  });

  it('草稿副本不标记为正式有效，哈希一致也明确提示尚未放行', async () => {
    await service.issue({
      verificationNo: `DV-20261212-${'E'.repeat(32)}`, shipmentId: 'sh1', shipmentNo: 'SHP-1',
      docType: 'DELIVERY_NOTE', docNo: 'DN-1', fileName: 'draft.pdf',
      pdfBuffer: Buffer.from('%PDF-draft'), issuedBy: 'u1', stampApplied: false, documentStatus: 'DRAFT',
    });
    const draftNo = `DV-20261212-${'E'.repeat(32)}`;
    const publicResult = await service.getPublic(draftNo);
    expect(publicResult).toMatchObject({ status: 'DRAFT', draft: true, valid: false });
    const result = await service.verifyPdf(draftNo, { buffer: Buffer.from('%PDF-draft') });
    expect(result).toMatchObject({ hashMatch: true, verified: false, draft: true });
    expect(result.message).toContain('尚未正式放行');
  });

  it('不存在或非法编号返回 404，且不更新计数', async () => {
    await expect(service.getPublic('DV-20261212-UNKNOWN')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.getPublic(`DV-20261212-${'B'.repeat(32)}`)).rejects.toThrow('未找到');
    expect(prisma.documentVerification.update).not.toHaveBeenCalled();
  });

  it('PDF 哈希一致与不一致均返回明确结果', async () => {
    const original = { buffer: Buffer.from('%PDF-original') };
    const modified = { buffer: Buffer.from('%PDF-modified') };
    const match = await service.verifyPdf(no, original);
    expect(match).toMatchObject({ hashMatch: true, integrityStatus: 'MATCH', verified: true });
    const mismatch = await service.verifyPdf(no, modified);
    expect(mismatch).toMatchObject({ hashMatch: false, integrityStatus: 'MISMATCH', verified: false });
    expect(mismatch.actualSha256).toBe(createHash('sha256').update(modified.buffer).digest('hex'));
  });

  it('缺少或超大 PDF 拒绝核验', async () => {
    await expect(service.verifyPdf(no, null)).rejects.toThrow('请上传');
    await expect(service.verifyPdf(no, { buffer: Buffer.alloc(10 * 1024 * 1024 + 1) })).rejects.toThrow('10 MB');
  });

  it('单副本吊销只影响目标，重复吊销幂等并写一次审计', async () => {
    records.push(makeRecord({ id: 'v2', verificationNo: `DV-20261212-${'B'.repeat(32)}` }));
    const first = await service.revokeOne(no, '文件作废', 'admin', '127.0.0.1');
    const second = await service.revokeOne(no, '再次吊销', 'admin');
    expect(first.changed).toBe(true);
    expect(second.changed).toBe(false);
    expect(records[0]).toMatchObject({ status: 'REVOKED', revokeReason: '文件作废', revokedBy: 'admin' });
    expect(records[1].status).toBe('VALID');
    expect(audit.log).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith('admin', 'REVOKE_DOCUMENT_VERIFICATION', 'DocumentVerification', 'v1',
      expect.anything(), expect.objectContaining({ reason: '文件作废' }), '127.0.0.1');
    const publicResult = await service.getPublic(no);
    expect(publicResult.valid).toBe(false);
    expect(publicResult.revokeReason).toBe('文件作废');
  });

  it('批量吊销仅匹配发货单、类型和业务单号，并记录数量', async () => {
    records = [
      makeRecord(),
      makeRecord({ id: 'v2', verificationNo: `DV-20261212-${'B'.repeat(32)}` }),
      makeRecord({ id: 'v3', verificationNo: `DV-20261212-${'C'.repeat(32)}`, docNo: 'COC-2' }),
      makeRecord({ id: 'v4', verificationNo: `DV-20261212-${'D'.repeat(32)}`, docType: 'DELIVERY_NOTE' }),
      makeRecord({ id: 'v5', verificationNo: `DV-20261212-${'F'.repeat(32)}`, status: 'DRAFT' }),
    ];
    const result = await service.revokeDocument(
      { shipmentId: 'sh1', docType: 'COC', docNo: 'COC-1' }, '整份文件撤回', 'admin',
    );
    expect(result.revokedCount).toBe(3);
    expect(records.map((r) => r.status)).toEqual(['REVOKED', 'REVOKED', 'VALID', 'VALID', 'REVOKED']);
    expect(audit.log).toHaveBeenCalledWith('admin', 'REVOKE_DOCUMENT_VERIFICATION_BATCH', 'Shipment', 'sh1',
      null, expect.objectContaining({ revokedCount: 3 }), undefined);
  });

  it('吊销原因必填且长度受限，批量参数完整', async () => {
    await expect(service.revokeOne(no, 'x', 'admin')).rejects.toThrow('2–300');
    await expect(service.revokeOne(no, 'x'.repeat(301), 'admin')).rejects.toThrow('2–300');
    await expect(service.revokeDocument({ shipmentId: '', docType: '', docNo: '' }, '合法原因', 'admin'))
      .rejects.toThrow('均为必填');
  });

  it('内部发货单列表包含管理字段但不包含哈希', async () => {
    const list = await service.listForShipment('sh1');
    expect(list[0]).toMatchObject({ verificationNo: no, shipmentId: 'sh1', revokedBy: null });
    expect(list[0]).not.toHaveProperty('pdfSha256');
  });
});
