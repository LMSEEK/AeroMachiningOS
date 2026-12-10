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
});
