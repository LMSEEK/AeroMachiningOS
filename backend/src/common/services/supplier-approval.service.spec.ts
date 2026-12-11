import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SupplierApprovalService } from './supplier-approval.service';

const now = Date.now();

function approval(over: Record<string, any> = {}) {
  return {
    id: 'ap1',
    supplierId: 'sup1',
    approvalType: 'ASL',
    scope: 'MATERIAL_A',
    status: 'ACTIVE',
    validFrom: null,
    validUntil: null,
    nextRequalificationAt: null,
    ...over,
  };
}

const activeSupplier = { id: 'sup1', code: 'SUP001', status: 'ACTIVE' };

describe('SupplierApprovalService', () => {
  it('ASL 范围匹配时放行采购', async () => {
    const prisma: any = {
      supplier: { findUnique: jest.fn().mockResolvedValue(activeSupplier) },
      supplierApproval: { findFirst: jest.fn().mockResolvedValue(approval()) },
    };
    const svc = new SupplierApprovalService(prisma);

    await expect(svc.assertMaterialApproved('sup1', 'MATERIAL_A')).resolves.toMatchObject({
      id: 'ap1',
    });
  });

  it('无 ASL 批准时拒绝采购', async () => {
    const prisma: any = {
      supplier: { findUnique: jest.fn().mockResolvedValue(activeSupplier) },
      supplierApproval: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const svc = new SupplierApprovalService(prisma);

    await expect(svc.assertMaterialApproved('sup1', 'MATERIAL_A')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('供应商已停用时拒绝采购', async () => {
    const prisma: any = {
      supplier: { findUnique: jest.fn().mockResolvedValue({ ...activeSupplier, status: 'INACTIVE' }) },
    };
    const svc = new SupplierApprovalService(prisma);

    await expect(svc.assertMaterialApproved('sup1', 'MATERIAL_A')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('供应商不存在时抛 NotFoundException', async () => {
    const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue(null) } };
    const svc = new SupplierApprovalService(prisma);

    await expect(svc.assertMaterialApproved('sup1', 'MATERIAL_A')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('特殊过程批准有效时放行外协', async () => {
    const prisma: any = {
      supplier: { findUnique: jest.fn().mockResolvedValue(activeSupplier) },
      supplierApproval: {
        findFirst: jest
          .fn()
          .mockResolvedValue(approval({ approvalType: 'PROCESS', scope: 'HEAT_TREAT' })),
      },
    };
    const svc = new SupplierApprovalService(prisma);

    await expect(svc.assertProcessApproved('sup1', 'HEAT_TREAT')).resolves.toMatchObject({
      approvalType: 'PROCESS',
    });
  });

  it('无过程批准且无 ASL 时拒绝外协', async () => {
    const prisma: any = {
      supplier: { findUnique: jest.fn().mockResolvedValue(activeSupplier) },
      supplierApproval: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const svc = new SupplierApprovalService(prisma);

    await expect(svc.assertProcessApproved('sup1', undefined)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('通用外协无过程类型时以 ASL 兜底', async () => {
    const prisma: any = {
      supplier: { findUnique: jest.fn().mockResolvedValue(activeSupplier) },
      supplierApproval: { findFirst: jest.fn().mockResolvedValue(approval({ approvalType: 'ASL' })) },
    };
    const svc = new SupplierApprovalService(prisma);

    await expect(svc.assertProcessApproved('sup1', undefined)).resolves.toMatchObject({
      approvalType: 'ASL',
    });
  });

  it('非 PROCESS 类型批准不可用于特殊过程', async () => {
    const prisma: any = {
      supplierApproval: {
        findUnique: jest.fn().mockResolvedValue(
          approval({ approvalType: 'ASL', supplier: { status: 'ACTIVE', code: 'SUP001' } }),
        ),
      },
    };
    const svc = new SupplierApprovalService(prisma);

    await expect(svc.assertApprovalUsable('ap1')).rejects.toThrow(BadRequestException);
  });

  it('到期与再确认逾期的批准正确分类', async () => {
    const prisma: any = {
      supplierApproval: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'a1',
            status: 'ACTIVE',
            validUntil: new Date(now + 86400000),
            nextRequalificationAt: null,
            supplier: { code: 'SUP001' },
          },
          {
            id: 'a2',
            status: 'ACTIVE',
            validUntil: null,
            nextRequalificationAt: new Date(now - 86400000),
            supplier: { code: 'SUP001' },
          },
        ]),
      },
    };
    const svc = new SupplierApprovalService(prisma);

    const rows = await svc.findExpiringApprovals(30);
    expect(rows[0].dueReason).toBe('CERT_EXPIRING');
    expect(rows[1].dueReason).toBe('REQUAL_OVERDUE');
  });

  it('REQUAL_DUE：再确认未逾期但在预警窗口内', async () => {
    const prisma: any = {
      supplierApproval: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'a3',
            status: 'ACTIVE',
            validUntil: null,
            nextRequalificationAt: new Date(now + 5 * 86400000),
            supplier: { code: 'SUP001' },
          },
        ]),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    const rows = await svc.findExpiringApprovals(30);
    expect(rows[0].dueReason).toBe('REQUAL_DUE');
  });

  it('assertApprovalUsable 批准不存在时拒绝', async () => {
    const prisma: any = {
      supplierApproval: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(svc.assertApprovalUsable('ap1')).rejects.toThrow(BadRequestException);
  });

  it('assertApprovalUsable 供应商不匹配时拒绝', async () => {
    const prisma: any = {
      supplierApproval: {
        findUnique: jest.fn().mockResolvedValue(
          approval({
            approvalType: 'PROCESS',
            supplierId: 'sup1',
            supplier: { id: 'sup1', code: 'SUP001', status: 'ACTIVE' },
          }),
        ),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(
      svc.assertApprovalUsable('ap1', { supplierId: 'other' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('assertApprovalUsable 供应商停用时拒绝', async () => {
    const prisma: any = {
      supplierApproval: {
        findUnique: jest.fn().mockResolvedValue(
          approval({
            approvalType: 'PROCESS',
            supplierId: 'sup1',
            supplier: { id: 'sup1', code: 'SUP001', status: 'INACTIVE' },
          }),
        ),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(svc.assertApprovalUsable('ap1')).rejects.toThrow(BadRequestException);
  });

  it('assertApprovalUsable 批准非 ACTIVE 时拒绝', async () => {
    const prisma: any = {
      supplierApproval: {
        findUnique: jest.fn().mockResolvedValue(
          approval({
            approvalType: 'PROCESS',
            status: 'SUSPENDED',
            supplier: { id: 'sup1', code: 'SUP001', status: 'ACTIVE' },
          }),
        ),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(svc.assertApprovalUsable('ap1')).rejects.toThrow(BadRequestException);
  });

  it('assertApprovalUsable scope 不匹配时拒绝', async () => {
    const prisma: any = {
      supplierApproval: {
        findUnique: jest.fn().mockResolvedValue(
          approval({
            approvalType: 'PROCESS',
            scope: 'HEAT_TREAT',
            supplier: { id: 'sup1', code: 'SUP001', status: 'ACTIVE' },
          }),
        ),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(
      svc.assertApprovalUsable('ap1', { processType: 'PLATING' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('assertApprovalUsable scope 为通配符时通过', async () => {
    const prisma: any = {
      supplierApproval: {
        findUnique: jest.fn().mockResolvedValue(
          approval({
            approvalType: 'PROCESS',
            scope: '*',
            supplier: { id: 'sup1', code: 'SUP001', status: 'ACTIVE' },
          }),
        ),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(
      svc.assertApprovalUsable('ap1', { processType: 'ANYTHING' }),
    ).resolves.toMatchObject({ scope: '*' });
  });

  it('assertApprovalUsable validFrom 未生效时拒绝', async () => {
    const future = new Date(now + 30 * 86400000);
    const prisma: any = {
      supplierApproval: {
        findUnique: jest.fn().mockResolvedValue(
          approval({
            approvalType: 'PROCESS',
            validFrom: future,
            supplier: { id: 'sup1', code: 'SUP001', status: 'ACTIVE' },
          }),
        ),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(svc.assertApprovalUsable('ap1')).rejects.toThrow(BadRequestException);
  });

  it('assertApprovalUsable validUntil 过期时拒绝', async () => {
    const past = new Date(now - 10 * 86400000);
    const prisma: any = {
      supplierApproval: {
        findUnique: jest.fn().mockResolvedValue(
          approval({
            approvalType: 'PROCESS',
            validUntil: past,
            supplier: { id: 'sup1', code: 'SUP001', status: 'ACTIVE' },
          }),
        ),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(svc.assertApprovalUsable('ap1')).rejects.toThrow(BadRequestException);
  });

  it('assertApprovalUsable nextRequalificationAt 逾期时拒绝', async () => {
    const past = new Date(now - 5 * 86400000);
    const prisma: any = {
      supplierApproval: {
        findUnique: jest.fn().mockResolvedValue(
          approval({
            approvalType: 'PROCESS',
            nextRequalificationAt: past,
            supplier: { id: 'sup1', code: 'SUP001', status: 'ACTIVE' },
          }),
        ),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(svc.assertApprovalUsable('ap1')).rejects.toThrow(BadRequestException);
  });

  it('assertApprovalUsable 全部通过时返回 approval', async () => {
    const prisma: any = {
      supplierApproval: {
        findUnique: jest.fn().mockResolvedValue(
          approval({
            approvalType: 'PROCESS',
            supplierId: 'sup1',
            scope: 'HEAT_TREAT',
            supplier: { id: 'sup1', code: 'SUP001', status: 'ACTIVE' },
          }),
        ),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(
      svc.assertApprovalUsable('ap1', { supplierId: 'sup1', processType: 'HEAT_TREAT' }),
    ).resolves.toMatchObject({ id: 'ap1' });
  });

  it('特殊过程批准不可用且 explainBlockReason 返回原因时给出详细错误', async () => {
    const past = new Date(now - 10 * 86400000);
    const prisma: any = {
      supplier: { findUnique: jest.fn().mockResolvedValue(activeSupplier) },
      supplierApproval: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(approval({ nextRequalificationAt: past })),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(
      svc.assertProcessApproved('sup1', 'HEAT_TREAT'),
    ).rejects.toThrow(/再确认已逾期/);
  });

  it('特殊过程批准不可用且 explainBlockReason 找不到 candidate 时给默认错误', async () => {
    const prisma: any = {
      supplier: { findUnique: jest.fn().mockResolvedValue(activeSupplier) },
      supplierApproval: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(null) // findValidApproval (PROCESS)
          .mockResolvedValueOnce(null), // explainBlockReason 里也找不到
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(
      svc.assertProcessApproved('sup1', 'HEAT_TREAT'),
    ).rejects.toThrow(/无有效的 HEAT_TREAT 特殊过程批准/);
  });

  it('特殊过程批准不可用且 explainBlockReason 返回 validUntil 过期原因', async () => {
    const past = new Date(now - 10 * 86400000);
    const prisma: any = {
      supplier: { findUnique: jest.fn().mockResolvedValue(activeSupplier) },
      supplierApproval: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(null) // findValidApproval (PROCESS)
          .mockResolvedValueOnce(approval({ approvalType: 'PROCESS', scope: 'HEAT_TREAT', validUntil: past })),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(
      svc.assertProcessApproved('sup1', 'HEAT_TREAT'),
    ).rejects.toThrow(/已于.*过期/);
  });

  it('特殊过程批准不可用且 explainBlockReason 返回 validFrom 未生效原因', async () => {
    const future = new Date(now + 30 * 86400000);
    const prisma: any = {
      supplier: { findUnique: jest.fn().mockResolvedValue(activeSupplier) },
      supplierApproval: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(null) // findValidApproval (PROCESS)
          .mockResolvedValueOnce(approval({ approvalType: 'PROCESS', scope: 'HEAT_TREAT', validFrom: future })),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(
      svc.assertProcessApproved('sup1', 'HEAT_TREAT'),
    ).rejects.toThrow(/尚未生效/);
  });

  it('findExpiringApprovals 不传参数时使用默认 30 天', async () => {
    const prisma: any = {
      supplierApproval: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'a4',
            status: 'ACTIVE',
            validUntil: new Date(now + 15 * 86400000),
            nextRequalificationAt: null,
            supplier: { code: 'SUP001' },
          },
        ]),
      },
    };
    const svc = new SupplierApprovalService(prisma);
    const rows = await svc.findExpiringApprovals();
    expect(rows).toHaveLength(1);
    expect(rows[0].dueReason).toBe('CERT_EXPIRING');
  });

  it('通用外协无过程批准时走 ASL 兜底，ASL 也无则拒绝', async () => {
    const prisma: any = {
      supplier: { findUnique: jest.fn().mockResolvedValue(activeSupplier) },
      supplierApproval: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(null) // findAnyValidApproval ASL
          .mockResolvedValueOnce(approval({ approvalType: 'PROCESS' })), // findAnyValidApproval PROCESS
      },
    };
    const svc = new SupplierApprovalService(prisma);
    await expect(svc.assertProcessApproved('sup1', undefined)).resolves.toMatchObject({
      approvalType: 'PROCESS',
    });
  });
});
