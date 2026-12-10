import { AuditEvidenceService } from './audit-evidence.service';

const retentionService = {
  getRecords: jest.fn().mockResolvedValue({
    total: 0,
    summary: { safe: 0, expiring: 0, expired: 0 },
    items: [],
  }),
} as any;

function buildPrisma(overrides: Record<string, any> = {}) {
  return {
    auditLog: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    inspectionRecord: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    faiReport: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    nonconformance: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    materialCertificate: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    supplierApproval: { count: jest.fn().mockResolvedValue(0) },
    workOrder: { findMany: jest.fn().mockResolvedValue([]) },
    ...overrides,
  };
}

function baseData(): any {
  return {
    generatedAt: new Date().toISOString(),
    counts: {
      auditLogs: 1,
      signedApprovals: 1,
      retention: 1,
      inspections: 0,
      faiReports: 0,
      nonconformances: 0,
      materialCertificates: 0,
      supplierApprovals: 0,
    },
    signedApprovals: [
      {
        createdAt: new Date(),
        action: 'APPROVE_FAI',
        targetType: 'FaiReport',
        targetId: 'f1',
        username: 'admin',
        signedBy: 'admin',
        signedAt: new Date(),
        oldValue: '{"status":"SUBMITTED"}',
        newValue: '{"status":"APPROVED"}',
        ipAddress: null,
      },
    ],
    recentAuditLogs: [],
    retention: { total: 0, summary: { safe: 0, expiring: 0, expired: 0 }, items: [] },
    inspections: [],
    faiReports: [],
    nonconformances: [],
    materialCertificates: [],
  };
}

describe('AuditEvidenceService', () => {
  it('collect 聚合电子签名审批与各类计数', async () => {
    const prisma = buildPrisma({
      auditLog: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([
            {
              createdAt: new Date(),
              action: 'APPROVE_FAI',
              targetType: 'FaiReport',
              targetId: 'f1',
              user: { username: 'admin' },
              signedBy: 'admin',
              signedAt: new Date(),
              oldValue: '{"status":"SUBMITTED"}',
              newValue: '{"status":"APPROVED"}',
              ipAddress: '1.2.3.4',
            },
          ])
          .mockResolvedValueOnce([]),
        count: jest.fn().mockResolvedValue(42),
      },
    });
    const svc = new AuditEvidenceService(prisma as any, retentionService);
    const data = await svc.collect();

    expect(data.counts.auditLogs).toBe(42);
    expect(data.counts.signedApprovals).toBe(1);
    expect(data.signedApprovals[0].signedBy).toBe('admin');
    expect(data.signedApprovals[0].username).toBe('admin');
    expect(data.signedApprovals[0].oldValue).toBe('{"status":"SUBMITTED"}');
  });

  it('buildPackageHtml 生成含关键章节的自包含报告', () => {
    const svc = new AuditEvidenceService({} as any, retentionService);
    const html = svc.buildPackageHtml(baseData());

    expect(html).toContain('AS9100 审核证据包');
    expect(html).toContain('电子签名审批记录');
    expect(html).toContain('保存期台账');
    expect(html).toContain('APPROVE_FAI');
    expect(html).toContain('<!DOCTYPE html>');
  });

  it('HTML 转义特殊字符防止注入', () => {
    const svc = new AuditEvidenceService({} as any, retentionService);
    const data = baseData();
    data.signedApprovals[0].action = '<script>alert(1)</script>';
    const html = svc.buildPackageHtml(data);

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});
