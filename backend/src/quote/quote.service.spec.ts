import { BadRequestException, NotFoundException } from '@nestjs/common';
import { QuoteService } from './quote.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = {
    generateQuoteNo: jest.fn().mockResolvedValue('Q-202601-0001'),
    generateOrderNo: jest.fn().mockResolvedValue('SO-202601-0001'),
  };
  const svc = new QuoteService(prisma as any, auditService as any, numberingService as any);
  return { svc, auditService, numberingService };
}

function dec(n: number) {
  return { toNumber: () => n };
}

function makeQuote(overrides: any = {}) {
  return {
    id: 'q1',
    quoteNo: 'Q-1',
    status: 'DRAFT',
    quantity: dec(10),
    unitPrice: dec(5),
    materialCost: dec(1),
    machiningCost: dec(1),
    outsourcingCost: dec(1),
    inspectionCost: dec(1),
    toolingCost: dec(1),
    overheadCost: dec(1),
    profit: dec(1),
    totalAmount: dec(50),
    ...overrides,
  };
}

describe('QuoteService', () => {
  describe('create', () => {
    it('RFQ不存在抛 NotFoundException', async () => {
      const prisma: any = { rfq: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ rfqId: 'rfq1' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('有单价时按单价×数量计算总额', async () => {
      const prisma: any = {
        rfq: {
          findUnique: jest.fn().mockResolvedValue({ id: 'rfq1', quantity: 10 }),
          update: jest.fn().mockResolvedValue({}),
        },
        quote: { create: jest.fn().mockResolvedValue({ id: 'q1' }) },
      };
      const { svc } = makeService(prisma);
      await svc.create({ rfqId: 'rfq1', quantity: 3, unitPrice: 20 }, 'u1');
      expect(prisma.quote.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ totalAmount: 60 }),
      }));
      expect(prisma.rfq.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'QUOTED' } }));
    });

    it('无单价时回退成本加成', async () => {
      const prisma: any = {
        rfq: {
          findUnique: jest.fn().mockResolvedValue({ id: 'rfq1', quantity: 10 }),
          update: jest.fn().mockResolvedValue({}),
        },
        quote: { create: jest.fn().mockResolvedValue({ id: 'q1' }) },
      };
      const { svc } = makeService(prisma);
      await svc.create({
        rfqId: 'rfq1', unitPrice: 0, materialCost: 1, machiningCost: 1,
        outsourcingCost: 1, inspectionCost: 1, toolingCost: 1, overheadCost: 1, profit: 1,
      }, 'u1');
      expect(prisma.quote.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ totalAmount: 7 }),
      }));
    });
  });

  describe('findAll / findOne / findByQuoteNo', () => {
    it('报价不存在抛 NotFoundException', async () => {
      const prisma: any = { quote: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('x')).rejects.toThrow(NotFoundException);
      await expect(svc.findByQuoteNo('x')).rejects.toThrow(NotFoundException);
    });

    it('带状态过滤查询', async () => {
      const prisma: any = { quote: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findAll('DRAFT');
      expect(prisma.quote.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'DRAFT' } }));
    });
  });

  describe('update', () => {
    it('报价不存在抛 NotFoundException', async () => {
      const prisma: any = { quote: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('x', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('更新成功重算总额', async () => {
      const prisma: any = {
        quote: {
          findUnique: jest.fn().mockResolvedValue(makeQuote()),
          update: jest.fn().mockResolvedValue(makeQuote()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('q1', { unitPrice: 6 }, 'u1');
      expect(prisma.quote.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ totalAmount: 60 }),
      }));
    });
  });

  describe('submitQuote / approveQuote', () => {
    it('非草稿状态提交抛 BadRequestException', async () => {
      const prisma: any = { quote: { findUnique: jest.fn().mockResolvedValue(makeQuote({ status: 'SUBMITTED' })) } };
      const { svc } = makeService(prisma);
      await expect(svc.submitQuote('q1', 'u1')).rejects.toThrow(BadRequestException);
    });

    it('提交成功', async () => {
      const prisma: any = {
        quote: {
          findUnique: jest.fn().mockResolvedValue(makeQuote()),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      await svc.submitQuote('q1', 'u1');
      expect(prisma.quote.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'SUBMITTED' } }));
    });

    it('非已提交状态审批抛 BadRequestException', async () => {
      const prisma: any = { quote: { findUnique: jest.fn().mockResolvedValue(makeQuote({ status: 'DRAFT' })) } };
      const { svc } = makeService(prisma);
      await expect(svc.approveQuote('q1', 'u1')).rejects.toThrow(BadRequestException);
    });

    it('审批成功', async () => {
      const prisma: any = {
        quote: {
          findUnique: jest.fn().mockResolvedValue(makeQuote({ status: 'SUBMITTED' })),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      await svc.approveQuote('q1', 'u1');
      expect(prisma.quote.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'APPROVED' } }));
    });
  });

  describe('convertToSalesOrder', () => {
    it('报价不存在抛 NotFoundException', async () => {
      const prisma: any = { quote: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.convertToSalesOrder('x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('非 APPROVED/SUBMITTED 状态抛 BadRequestException', async () => {
      const prisma: any = { quote: { findUnique: jest.fn().mockResolvedValue(makeQuote({ status: 'DRAFT' })) } };
      const { svc } = makeService(prisma);
      await expect(svc.convertToSalesOrder('q1', 'u1')).rejects.toThrow(BadRequestException);
    });

    it('已存在销售订单时跳过', async () => {
      const quote = makeQuote({ status: 'APPROVED', salesOrders: [{ id: 'so1' }] });
      const prisma: any = { quote: { findUnique: jest.fn().mockResolvedValue(quote) } };
      const { svc } = makeService(prisma);
      const result = await svc.convertToSalesOrder('q1', 'u1');
      expect(result.skipped).toBe(true);
    });

    it('APPROVED 状态转换并更新 RFQ 为 WON', async () => {
      const quote = makeQuote({
        status: 'APPROVED',
        salesOrders: [],
        rfqId: 'rfq1',
        rfq: { customerId: 'c1', customer: { code: 'C1' } },
      });
      const prisma: any = {
        quote: { findUnique: jest.fn().mockResolvedValue(quote) },
        salesOrder: { create: jest.fn().mockResolvedValue({ id: 'so1' }) },
        rfq: { update: jest.fn().mockResolvedValue({}) },
      };
      const { svc, numberingService } = makeService(prisma);
      const result = await svc.convertToSalesOrder('q1', 'u1', { customerPoNo: 'PO-X' });
      expect(result.success).toBe(true);
      expect(numberingService.generateOrderNo).toHaveBeenCalledWith('C1');
      expect(prisma.rfq.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'WON' } }));
    });

    it('SUBMITTED 状态转换不更新 RFQ', async () => {
      const quote = makeQuote({
        status: 'SUBMITTED',
        salesOrders: [],
        rfqId: 'rfq1',
        rfq: { customerId: 'c1', customer: { code: 'C1' } },
      });
      const prisma: any = {
        quote: { findUnique: jest.fn().mockResolvedValue(quote) },
        salesOrder: { create: jest.fn().mockResolvedValue({ id: 'so1' }) },
        rfq: { update: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      await svc.convertToSalesOrder('q1', 'u1');
      expect(prisma.rfq.update).not.toHaveBeenCalled();
    });

    it('create 时传 validUntil 日期', async () => {
      const prisma: any = {
        rfq: {
          findUnique: jest.fn().mockResolvedValue({ id: 'rfq1', customerId: 'c1' }),
          update: jest.fn().mockResolvedValue({}),
        },
        quote: { create: jest.fn().mockResolvedValue({ id: 'q1', quoteNo: 'Q-001', totalAmount: 100 }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.create({
        rfqId: 'rfq1', quantity: 10, unitPrice: 10, validUntil: '2026-12-31',
      } as any, 'u1');
      expect(result.id).toBe('q1');
      expect(prisma.quote.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ validUntil: expect.any(Date) }),
      }));
    });

    it('update 时显式传 unitPrice 和 quantity 覆盖 ?? 左分支 + unitPrice>0 分支', async () => {
      const prisma: any = {
        quote: {
          findUnique: jest.fn().mockResolvedValue(makeQuote()),
          update: jest.fn().mockResolvedValue(makeQuote()),
        },
      };
      const { svc } = makeService(prisma);
      // 显式传 quantity 和 unitPrice，确保 ?? 左分支（非 nullish）被触发
      await svc.update('q1', { quantity: 7, unitPrice: 15 } as any, 'u1');
      expect(prisma.quote.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          quantity: 7,
          unitPrice: 15,
          totalAmount: expect.any(Number),
        }),
      }));
    });

    it('update 时传 validUntil 日期', async () => {
      const prisma: any = {
        quote: {
          findUnique: jest.fn().mockResolvedValue(makeQuote()),
          update: jest.fn().mockResolvedValue(makeQuote()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('q1', { validUntil: '2026-12-31' } as any, 'u1');
      expect(prisma.quote.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ validUntil: expect.any(Date) }),
      }));
    });

    it('submitQuote / approveQuote 报价不存在抛 NotFoundException', async () => {
      const prisma: any = { quote: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.submitQuote('missing', 'u1')).rejects.toThrow('报价不存在');
      await expect(svc.approveQuote('missing', 'u1')).rejects.toThrow('报价不存在');
    });

    it('convertToSalesOrder 传 requiredDate 覆盖参数', async () => {
      const quote = makeQuote({
        status: 'APPROVED',
        salesOrders: [],
        rfqId: 'rfq1',
        rfq: { customerId: 'c1', customer: { code: 'C1' } },
      });
      const prisma: any = {
        quote: { findUnique: jest.fn().mockResolvedValue(quote) },
        salesOrder: { create: jest.fn().mockResolvedValue({ id: 'so1' }) },
        rfq: { update: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      await svc.convertToSalesOrder('q1', 'u1', { requiredDate: '2027-01-15' } as any);
      expect(prisma.salesOrder.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ requiredDate: expect.any(Date) }),
      }));
    });
  });
});
