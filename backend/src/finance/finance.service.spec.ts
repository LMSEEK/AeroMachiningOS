import { BadRequestException, NotFoundException } from '@nestjs/common';
import { FinanceService } from './finance.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = {
    generateInvoiceNo: jest.fn().mockResolvedValue('INV-202601-0001'),
    generatePaymentNo: jest.fn().mockResolvedValue('PAY-202601-0001'),
  };
  const svc = new FinanceService(prisma as any, auditService as any, numberingService as any);
  return { svc, auditService, numberingService };
}

describe('FinanceService', () => {
  describe('createInvoice', () => {
    it('销售订单不存在抛 NotFoundException', async () => {
      const prisma: any = { salesOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createInvoice({ salesOrderId: 'so1', amount: 100 }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('创建发票成功（税额与含税总额）', async () => {
      const prisma: any = {
        salesOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'so1' }) },
        invoice: { create: jest.fn().mockResolvedValue({ id: 'inv1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createInvoice({ salesOrderId: 'so1', amount: 100 }, 'u1');
      expect(prisma.invoice.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ taxAmount: 13, totalAmount: 113 }),
      }));
      expect(result.id).toBe('inv1');
    });
  });

  describe('findInvoices / findInvoice', () => {
    it('发票不存在抛 NotFoundException', async () => {
      const prisma: any = { invoice: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findInvoice('x')).rejects.toThrow(NotFoundException);
    });

    it('按销售订单与状态过滤', async () => {
      const prisma: any = { invoice: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findInvoices('so1', 'PAID');
      expect(prisma.invoice.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { salesOrderId: 'so1', status: 'PAID' },
      }));
    });
  });

  describe('updateInvoice', () => {
    it('发票不存在抛 NotFoundException', async () => {
      const prisma: any = { invoice: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.updateInvoice('x', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('置为 PAID 时写入 paidAt', async () => {
      const prisma: any = {
        invoice: {
          findUnique: jest.fn().mockResolvedValue({ id: 'inv1', status: 'CREATED' }),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updateInvoice('inv1', { status: 'PAID' }, 'u1');
      expect(prisma.invoice.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'PAID', paidAt: expect.any(Date) }),
      }));
    });

    it('非 PAID 状态不写入 paidAt', async () => {
      const prisma: any = {
        invoice: {
          findUnique: jest.fn().mockResolvedValue({ id: 'inv1', status: 'CREATED' }),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updateInvoice('inv1', { status: 'SENT' }, 'u1');
      expect(prisma.invoice.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'SENT' },
      }));
    });
  });

  describe('findPayables / findPayable', () => {
    it('应付账款不存在抛 NotFoundException', async () => {
      const prisma: any = { payable: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findPayable('x')).rejects.toThrow(NotFoundException);
    });

    it('按状态与供应商过滤', async () => {
      const prisma: any = { payable: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findPayables('OPEN', 'sup1');
      expect(prisma.payable.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { status: 'OPEN', supplierId: 'sup1' },
      }));
    });
  });

  describe('getPayableStatistics', () => {
    it('汇总应付统计（含逾期）', async () => {
      const now = new Date();
      const prisma: any = {
        payable: {
          findMany: jest.fn().mockResolvedValue([
            { totalAmount: 100, paidAmount: 40, status: 'PARTIALLY_PAID', dueDate: new Date(now.getTime() - 86400000) },
            { totalAmount: 50, paidAmount: 50, status: 'PAID', dueDate: null },
          ]),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.getPayableStatistics();
      expect(result.totalAmount).toBe('150.00');
      expect(result.outstandingAmount).toBe('60.00');
      expect(result.overdueCount).toBe(1);
      expect(result.unpaidCount).toBe(1);
    });
  });

  describe('payPayable', () => {
    it('应付账款不存在抛 NotFoundException', async () => {
      const prisma: any = { payable: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.payPayable('x', { amount: 10 }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('已付清抛 BadRequestException', async () => {
      const prisma: any = { payable: { findUnique: jest.fn().mockResolvedValue({ id: 'ap1', status: 'PAID' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.payPayable('ap1', { amount: 10 }, 'u1')).rejects.toThrow(BadRequestException);
    });

    it('金额非正抛 BadRequestException', async () => {
      const prisma: any = {
        payable: { findUnique: jest.fn().mockResolvedValue({ id: 'ap1', status: 'OPEN', totalAmount: 100, paidAmount: 0 }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.payPayable('ap1', { amount: 0 }, 'u1')).rejects.toThrow('大于 0');
    });

    it('金额超出未付余额抛 BadRequestException', async () => {
      const prisma: any = {
        payable: { findUnique: jest.fn().mockResolvedValue({ id: 'ap1', status: 'OPEN', totalAmount: 100, paidAmount: 90 }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.payPayable('ap1', { amount: 20 }, 'u1')).rejects.toThrow('超出');
    });

    it('部分付款置为 PARTIALLY_PAID', async () => {
      const tx = {
        payment: { create: jest.fn().mockResolvedValue({}) },
        payable: { update: jest.fn().mockResolvedValue({}) },
      };
      const payable = { id: 'ap1', status: 'OPEN', totalAmount: 100, paidAmount: 0 };
      const prisma: any = {
        payable: { findUnique: jest.fn().mockResolvedValue(payable) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      await svc.payPayable('ap1', { amount: 40 }, 'u1');
      expect(tx.payable.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'PARTIALLY_PAID' }),
      }));
    });

    it('付清置为 PAID', async () => {
      const tx = {
        payment: { create: jest.fn().mockResolvedValue({}) },
        payable: { update: jest.fn().mockResolvedValue({}) },
      };
      const payable = { id: 'ap1', status: 'PARTIALLY_PAID', totalAmount: 100, paidAmount: 60 };
      const prisma: any = {
        payable: { findUnique: jest.fn().mockResolvedValue(payable) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      await svc.payPayable('ap1', { amount: 40 }, 'u1');
      expect(tx.payable.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'PAID' }),
      }));
    });
  });

  describe('getFinancialReport', () => {
    it('无日期条件汇总财务数据', async () => {
      const prisma: any = {
        invoice: { findMany: jest.fn().mockResolvedValue([{ amount: 100, status: 'PAID' }, { amount: 50, status: 'CREATED' }]) },
        salesOrder: { findMany: jest.fn().mockResolvedValue([{ totalAmount: 200 }]) },
        payable: { findMany: jest.fn().mockResolvedValue([{ totalAmount: 80, paidAmount: 30 }]) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.getFinancialReport();
      expect(result.totalSales).toBe('200.00');
      expect(result.totalInvoiced).toBe('150.00');
      expect(result.totalPaid).toBe('100.00');
      expect(result.totalPayable).toBe('80.00');
      expect(result.totalPayablePaid).toBe('30.00');
    });

    it('带日期条件过滤', async () => {
      const prisma: any = {
        invoice: { findMany: jest.fn().mockResolvedValue([]) },
        salesOrder: { findMany: jest.fn().mockResolvedValue([]) },
        payable: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);
      await svc.getFinancialReport('2026-01-01', '2026-12-31');
      expect(prisma.invoice.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ createdAt: expect.any(Object) }),
      }));
    });
  });
});
