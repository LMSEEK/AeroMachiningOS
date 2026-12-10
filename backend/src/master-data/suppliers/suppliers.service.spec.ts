import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { SuppliersService } from './suppliers.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const supplierApprovalService = {
    findExpiringApprovals: jest.fn().mockResolvedValue([]),
    assertMaterialApproved: jest.fn().mockResolvedValue(undefined),
  };
  const numberingService = {
    generateRequalificationNo: jest.fn().mockResolvedValue('RQ-0001'),
    generateScarNo: jest.fn().mockResolvedValue('SCAR-0001'),
  };
  const svc = new SuppliersService(
    prisma as any,
    auditService as any,
    supplierApprovalService as any,
    numberingService as any,
  );
  return { svc, auditService, supplierApprovalService, numberingService };
}

describe('SuppliersService', () => {
  describe('create', () => {
    it('编码重复抛 ConflictException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue({ id: 's1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ code: 'S1', name: '供应商' }, 'u1')).rejects.toThrow(ConflictException);
    });

    it('创建供应商成功', async () => {
      const prisma: any = {
        supplier: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 's1' }),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.create({ code: 'S1', name: '供应商' }, 'u1');
      expect(result.id).toBe('s1');
    });
  });

  describe('findOne / findByCode / update / delete', () => {
    it('findOne 不存在抛 NotFoundException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('missing')).rejects.toThrow(NotFoundException);
      await expect(svc.findByCode('missing')).rejects.toThrow(NotFoundException);
    });

    it('update 成功', async () => {
      const prisma: any = {
        supplier: {
          findUnique: jest.fn().mockResolvedValue({ id: 's1', name: '旧', status: 'ACTIVE' }),
          update: jest.fn().mockResolvedValue({ id: 's1' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('s1', { name: '新' }, 'u1');
      expect(prisma.supplier.update).toHaveBeenCalled();
    });

    it('delete 置为 INACTIVE', async () => {
      const prisma: any = {
        supplier: {
          findUnique: jest.fn().mockResolvedValue({ id: 's1', code: 'S1', name: '供应商' }),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.delete('s1', 'u1');
      expect(result.message).toBe('供应商已禁用');
    });
  });

  describe('createApproval', () => {
    it('供应商不存在抛 NotFoundException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createApproval('missing', { scope: 'RAW' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('批准范围为空白抛 BadRequestException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue({ id: 's1', code: 'S1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.createApproval('s1', { scope: ' ' }, 'u1')).rejects.toThrow('批准范围');
    });

    it('无效批准类型抛 BadRequestException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue({ id: 's1', code: 'S1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.createApproval('s1', { scope: 'RAW', approvalType: 'BAD' }, 'u1')).rejects.toThrow('批准类型');
    });

    it('客户批准未填客户名称抛 BadRequestException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue({ id: 's1', code: 'S1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.createApproval('s1', { scope: 'RAW', approvalSource: 'CUSTOMER' }, 'u1')).rejects.toThrow('客户名称');
    });

    it('批准有效期截止早于开始抛 BadRequestException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue({ id: 's1', code: 'S1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.createApproval('s1', {
        scope: 'RAW', validFrom: '2026-01-02', validUntil: '2026-01-01',
      }, 'u1')).rejects.toThrow('截止时间不能早于');
    });

    it('创建批准成功', async () => {
      const prisma: any = {
        supplier: { findUnique: jest.fn().mockResolvedValue({ id: 's1', code: 'S1' }) },
        supplierApproval: { create: jest.fn().mockResolvedValue({ id: 'a1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createApproval('s1', { scope: 'RAW', requalificationCycleDays: 90 }, 'u1');
      expect(result.id).toBe('a1');
    });
  });

  describe('updateApproval', () => {
    it('批准记录不存在抛 NotFoundException', async () => {
      const prisma: any = { supplierApproval: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.updateApproval('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('无效批准状态抛 BadRequestException', async () => {
      const prisma: any = {
        supplierApproval: { findUnique: jest.fn().mockResolvedValue({ id: 'a1', approvalSource: 'INTERNAL', customerName: null }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateApproval('a1', { status: 'BAD' }, 'u1')).rejects.toThrow('批准状态');
    });

    it('更新批准成功', async () => {
      const approval = { id: 'a1', approvalSource: 'INTERNAL', customerName: null, validFrom: null, validUntil: null, requalificationCycleDays: null, lastRequalifiedAt: null, nextRequalificationAt: null };
      const prisma: any = {
        supplierApproval: {
          findUnique: jest.fn().mockResolvedValue(approval),
          update: jest.fn().mockResolvedValue(approval),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updateApproval('a1', { status: 'SUSPENDED' }, 'u1');
      expect(prisma.supplierApproval.update).toHaveBeenCalled();
    });
  });

  describe('补充分支覆盖', () => {
    it('createApproval 无效批准来源抛 BadRequestException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue({ id: 's1', code: 'S1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.createApproval('s1', { scope: 'RAW', approvalSource: 'BAD' }, 'u1')).rejects.toThrow('批准来源');
    });

    it('createApproval 生效日期格式错误抛 BadRequestException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue({ id: 's1', code: 'S1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.createApproval('s1', { scope: 'RAW', validFrom: 'not-a-date' }, 'u1')).rejects.toThrow('生效日期');
    });

    it('createApproval 再确认周期非正整数抛 BadRequestException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue({ id: 's1', code: 'S1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.createApproval('s1', { scope: 'RAW', requalificationCycleDays: 0 }, 'u1')).rejects.toThrow('再确认周期');
    });

    it('requalifyApproval 无效结果抛 BadRequestException', async () => {
      const prisma: any = {
        supplierApproval: { findUnique: jest.fn().mockResolvedValue({ id: 'a1', status: 'ACTIVE', requalificationCycleDays: 90, supplier: { code: 'S1' } }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.requalifyApproval('a1', { method: 'OTHER', result: 'BAD' }, 'u1')).rejects.toThrow('再确认结果');
    });

    it('requalifyApproval 不合格暂停批准', async () => {
      const approval = { id: 'a1', status: 'ACTIVE', requalificationCycleDays: 90, nextRequalificationAt: null, supplier: { code: 'S1' } };
      const prisma: any = {
        supplierApproval: {
          findUnique: jest.fn().mockResolvedValue(approval),
          update: jest.fn().mockResolvedValue({}),
        },
        processRequalification: { create: jest.fn().mockResolvedValue({ id: 'rq1' }) },
        $transaction: jest.fn((ops: any[]) => Promise.all(ops)),
      };
      const { svc } = makeService(prisma);
      await svc.requalifyApproval('a1', { method: 'OTHER', result: 'FAILED' }, 'u1');
      expect(prisma.supplierApproval.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'SUSPENDED' }),
      }));
    });

    it('findSupplierPerformance 返回 SCAR 明细', async () => {
      const prisma: any = {
        supplier: { findUnique: jest.fn().mockResolvedValue({ id: 's1', code: 'S1', name: '供应商', type: null, status: 'ACTIVE' }) },
        outsourcingOrder: { findMany: jest.fn().mockResolvedValue([]) },
        inspectionRecord: { findMany: jest.fn().mockResolvedValue([]) },
        scar: {
          findMany: jest.fn().mockResolvedValue([{ id: 'sc1', status: 'OPEN', supplier: {} }]),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.findSupplierPerformance('s1');
      expect(result.scars.length).toBe(1);
    });

    it('updateScar 提交成功', async () => {
      const prisma: any = {
        scar: {
          findUnique: jest.fn().mockResolvedValue({ id: 'sc1', status: 'OPEN', rootCause: null, correctiveAction: null, effectiveness: null }),
          update: jest.fn().mockResolvedValue({ id: 'sc1', status: 'SUBMITTED', effectiveness: null }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updateScar('sc1', { status: 'SUBMITTED', rootCause: '根因', correctiveAction: '纠正' }, 'u1');
      expect(prisma.scar.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'SUBMITTED' }),
      }));
    });
  });

  describe('requalifyApproval', () => {
    it('批准记录不存在抛 NotFoundException', async () => {
      const prisma: any = { supplierApproval: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.requalifyApproval('missing', { method: 'OTHER', result: 'PASSED' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('已撤销批准抛 BadRequestException', async () => {
      const prisma: any = {
        supplierApproval: { findUnique: jest.fn().mockResolvedValue({ id: 'a1', status: 'REVOKED' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.requalifyApproval('a1', { method: 'OTHER', result: 'PASSED' }, 'u1')).rejects.toThrow('已撤销');
    });

    it('无效再确认方式抛 BadRequestException', async () => {
      const prisma: any = {
        supplierApproval: { findUnique: jest.fn().mockResolvedValue({ id: 'a1', status: 'ACTIVE', requalificationCycleDays: 90, supplier: { code: 'S1' } }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.requalifyApproval('a1', { method: 'BAD', result: 'PASSED' }, 'u1')).rejects.toThrow('再确认方式');
    });

    it('再确认合格恢复有效', async () => {
      const approval = {
        id: 'a1', status: 'SUSPENDED', requalificationCycleDays: 90, nextRequalificationAt: null, supplier: { code: 'S1' },
      };
      const prisma: any = {
        supplierApproval: {
          findUnique: jest.fn().mockResolvedValue(approval),
          update: jest.fn().mockResolvedValue({}),
        },
        processRequalification: { create: jest.fn().mockResolvedValue({ id: 'rq1' }) },
        $transaction: jest.fn((ops: any[]) => Promise.all(ops)),
      };
      const { svc } = makeService(prisma);
      await svc.requalifyApproval('a1', { method: 'OTHER', result: 'PASSED' }, 'u1');
      expect(prisma.supplierApproval.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'ACTIVE' }),
      }));
    });
  });

  describe('revokeApproval', () => {
    it('批准记录不存在抛 NotFoundException', async () => {
      const prisma: any = { supplierApproval: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.revokeApproval('missing', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('撤销批准成功', async () => {
      const prisma: any = {
        supplierApproval: {
          findUnique: jest.fn().mockResolvedValue({ id: 'a1', status: 'ACTIVE' }),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      await svc.revokeApproval('a1', 'u1');
      expect(prisma.supplierApproval.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'REVOKED' },
      }));
    });
  });

  describe('findPerformance / findSupplierPerformance', () => {
    it('按供应商计算绩效并排序', async () => {
      const prisma: any = {
        supplier: { findMany: jest.fn().mockResolvedValue([{ id: 's1', code: 'S1', name: '供应商', type: null, status: 'ACTIVE' }]) },
        outsourcingOrder: { findMany: jest.fn().mockResolvedValue([]) },
        inspectionRecord: { findMany: jest.fn().mockResolvedValue([]) },
        scar: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.findPerformance();
      expect(result.items.length).toBe(1);
      expect(result.items[0].rating).toBe('B');
    });

    it('findSupplierPerformance 供应商不存在抛 NotFoundException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findSupplierPerformance('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('SCAR 管理', () => {
    it('createScar 标题或描述为空抛 BadRequestException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue({ id: 's1', code: 'S1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.createScar('s1', { title: '', description: 'd' }, 'u1')).rejects.toThrow('不能为空');
    });

    it('createScar 成功', async () => {
      const prisma: any = {
        supplier: { findUnique: jest.fn().mockResolvedValue({ id: 's1', code: 'S1' }) },
        scar: { create: jest.fn().mockResolvedValue({ id: 'sc1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createScar('s1', { title: '问题', description: '描述' }, 'u1');
      expect(result.id).toBe('sc1');
    });

    it('updateScar 不存在抛 NotFoundException', async () => {
      const prisma: any = { scar: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.updateScar('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('updateScar 无效状态抛 BadRequestException', async () => {
      const prisma: any = { scar: { findUnique: jest.fn().mockResolvedValue({ id: 'sc1', status: 'OPEN' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.updateScar('sc1', { status: 'BAD' }, 'u1')).rejects.toThrow('SCAR 状态无效');
    });

    it('提交 SCAR 前缺根因分析抛 BadRequestException', async () => {
      const prisma: any = {
        scar: { findUnique: jest.fn().mockResolvedValue({ id: 'sc1', status: 'OPEN', rootCause: null, correctiveAction: null }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateScar('sc1', { status: 'SUBMITTED' }, 'u1')).rejects.toThrow('根因分析');
    });

    it('验证 SCAR 前缺有效性结论抛 BadRequestException', async () => {
      const prisma: any = {
        scar: { findUnique: jest.fn().mockResolvedValue({ id: 'sc1', status: 'SUBMITTED', effectiveness: null }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateScar('sc1', { status: 'VERIFIED' }, 'u1')).rejects.toThrow('有效性结论');
    });

    it('关闭 SCAR 成功', async () => {
      const prisma: any = {
        scar: {
          findUnique: jest.fn().mockResolvedValue({ id: 'sc1', status: 'VERIFIED', effectiveness: null }),
          update: jest.fn().mockResolvedValue({ id: 'sc1', status: 'CLOSED', effectiveness: 'EFFECTIVE' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updateScar('sc1', { status: 'CLOSED' }, 'u1');
      expect(prisma.scar.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'CLOSED', effectiveness: 'EFFECTIVE' }),
      }));
    });
  });
});
