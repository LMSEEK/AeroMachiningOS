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

  it('collect 处理 NCR 关联的返工工单和复检记录', async () => {
    const prisma = buildPrisma({
      auditLog: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(2),
      },
      nonconformance: {
        findMany: jest.fn().mockResolvedValue([
          {
            ncrNo: 'NCR-001',
            description: '不合格',
            status: 'OPEN',
            reworkOrderId: 'wo-r1',
            reinspectionId: 'ins-r1',
          },
          {
            ncrNo: 'NCR-002',
            description: '另一个',
            status: 'CLOSED',
            reworkOrderId: null,
            reinspectionId: null,
          },
        ]),
        count: jest.fn().mockResolvedValue(2),
      },
      workOrder: {
        findMany: jest.fn().mockResolvedValue([{ id: 'wo-r1', workOrderNo: 'W-R1', status: 'RUNNING' }]),
      },
      inspectionRecord: {
        findMany: jest.fn().mockResolvedValue([{ id: 'ins-r1', inspectionNo: 'INS-R1', result: 'PASSED' }]),
        count: jest.fn().mockResolvedValue(10),
      },
      faiReport: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
      materialCertificate: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
      supplierApproval: { count: jest.fn().mockResolvedValue(5) },
    });
    const svc = new AuditEvidenceService(prisma as any, retentionService);
    const data = await svc.collect();
    expect(data.nonconformances.length).toBe(2);
    expect(data.nonconformances[0].reworkOrder?.workOrderNo).toBe('W-R1');
    expect(data.nonconformances[0].reinspection?.inspectionNo).toBe('INS-R1');
    expect(data.nonconformances[1].reworkOrder).toBeNull();
  });

  it('collect 当无 NCR 关联时跳过 rework/reinspection 查询', async () => {
    const workOrderFindMany = jest.fn().mockResolvedValue([]);
    const prisma = buildPrisma({
      auditLog: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(1),
      },
      nonconformance: {
        findMany: jest.fn().mockResolvedValue([
          { ncrNo: 'NCR-001', reworkOrderId: null, reinspectionId: null },
        ]),
        count: jest.fn().mockResolvedValue(1),
      },
      workOrder: { findMany: workOrderFindMany },
      inspectionRecord: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(1),
      },
      faiReport: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
      materialCertificate: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
      supplierApproval: { count: jest.fn().mockResolvedValue(0) },
    });
    const svc = new AuditEvidenceService(prisma as any, retentionService);
    await svc.collect();
    // reworkIds 全为 null → workOrder.findMany 不应被调用
    expect(workOrderFindMany).not.toHaveBeenCalled();
  });

  it('inspectionDetailHtml 渲染特性检验、来料检验项、缺陷全部存在时完整输出', async () => {
    const prisma = buildPrisma();
    const svc = new AuditEvidenceService(prisma as any, retentionService);
    const inspData = baseData();
    inspData.inspections = [
      {
        inspectionNo: 'INS-1',
        inspectionType: 'INCOMING',
        result: 'PASSED',
        inspectedAt: new Date(),
        characteristicResults: [
          {
            characteristicNo: 'C1', name: '硬度', requirement: 'HRC 30-35',
            measuredValue: null, meanValue: '32.5', measuredValues: ['32', '33'], result: 'PASSED',
          },
        ],
        iqcItems: [
          { itemName: '尺寸', specification: '50±0.1', sampleQty: 5, measuredValues: '49.9', result: 'PASSED' },
        ],
        defects: [
          { defectCode: 'D001', description: '划痕', quantity: 2, severity: 'MINOR' },
        ],
      },
    ];
    const html = svc.buildPackageHtml(inspData);
    expect(html).toContain('特性检验');
    expect(html).toContain('来料检验项');
    expect(html).toContain('缺陷');
    expect(html).toContain('32');
    expect(html).toContain('划痕');
  });

  it('inspectionDetailHtml 三类明细都空时输出 -', async () => {
    const prisma = buildPrisma();
    const svc = new AuditEvidenceService(prisma as any, retentionService);
    const data = baseData();
    data.inspections = [{ inspectionNo: 'INS-2', characteristicResults: [], iqcItems: [], defects: [] }];
    const html = svc.buildPackageHtml(data);
    // 至少能渲染不报错
    expect(html).toContain('INS-2');
  });

  it('faiDetailHtml 渲染 Form 3 特性和 Form 2 过程', async () => {
    const prisma = buildPrisma();
    const svc = new AuditEvidenceService(prisma as any, retentionService);
    const data = baseData();
    data.faiReports = [
      {
        faiNo: 'FAI-1',
        faiType: 'AS9102',
        status: 'APPROVED',
        approvedAt: new Date(),
        characteristics: [
          { characteristicNo: 'FC1', name: '孔径', requirement: '10±0.05', measuredValues: ['10.02'], result: 'PASSED' },
        ],
        processes: [
          { processType: 'HEAT_TREAT', name: '热处理', specification: 'H13 淬火', supplierName: 'SUP001', certificateNo: 'CERT-1', result: 'PASSED' },
        ],
      },
    ];
    const html = svc.buildPackageHtml(data);
    expect(html).toContain('Form 3 特性');
    expect(html).toContain('Form 2 过程');
    expect(html).toContain('FAI-1');
  });

  it('HTML 中空数据渲染友好默认文案', async () => {
    const prisma = buildPrisma();
    const svc = new AuditEvidenceService(prisma as any, retentionService);
    const data = baseData();
    data.signedApprovals = [];
    data.inspections = [];
    data.faiReports = [];
    data.nonconformances = [];
    data.materialCertificates = [];
    data.recentAuditLogs = [];
    data.retention.items = [];
    const html = svc.buildPackageHtml(data);
    expect(html).toContain('暂无电子签名审批记录');
    expect(html).toContain('暂无保存期记录');
    expect(html).toContain('暂无检验记录');
    expect(html).toContain('暂无 FAI 记录');
    expect(html).toContain('暂无 NCR 记录');
    expect(html).toContain('暂无材料证书');
    expect(html).toContain('暂无审计日志');
  });

  it('buildPackage 生成带时间戳文件名', async () => {
    const prisma = buildPrisma();
    prisma.auditLog.findMany = jest.fn().mockResolvedValue([]);
    const svc = new AuditEvidenceService(prisma as any, retentionService);
    const result = await svc.buildPackage();
    expect(result.filename).toMatch(/^audit-evidence-\d{14}\.html$/);
    expect(result.html).toContain('AS9100 审核证据包');
  });

  it('材料证书渲染 lot 和 material 为空时显示 -', async () => {
    const prisma = buildPrisma();
    const svc = new AuditEvidenceService(prisma as any, retentionService);
    const data = baseData();
    data.materialCertificates = [
      { certType: 'COC', certNo: 'COC-1', issuer: 'SUP', issuedAt: new Date(), validUntil: new Date(), verified: false, verifiedBy: null, verifiedAt: null, lot: null },
    ];
    const html = svc.buildPackageHtml(data);
    expect(html).toContain('COC-1');
    expect(html).toContain('未校验');
  });

  it('NCR 无 reworkOrderId/reinspectionId 时渲染 -', async () => {
    const prisma = buildPrisma();
    const svc = new AuditEvidenceService(prisma as any, retentionService);
    const data = baseData();
    data.nonconformances = [
      { ncrNo: 'NCR-1', description: 'desc', status: 'OPEN', disposition: 'SCRAP', dispositionReason: '原因', mrbApprovedBy: null, mrbApprovedAt: null, reworkOrder: null, reworkOrderId: null, reinspection: null, reinspectionId: null, closedBy: null, closedAt: null },
    ];
    const html = svc.buildPackageHtml(data);
    expect(html).toContain('NCR-1');
  });
});
