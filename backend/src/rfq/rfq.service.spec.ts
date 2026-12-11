import { NotFoundException } from '@nestjs/common';
import { RfqService } from './rfq.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = { generateRfqNo: jest.fn().mockResolvedValue('RFQ-202601-0001') };
  const svc = new RfqService(prisma as any, auditService as any, numberingService as any);
  return { svc, auditService, numberingService };
}

function makeRfq(overrides: any = {}) {
  return {
    id: 'rfq1',
    rfqNo: 'RFQ-1',
    subject: 's',
    productName: 'p',
    drawingNo: null,
    drawingRevision: null,
    quantity: 10,
    requiredDate: null,
    description: null,
    status: 'CREATED',
    ...overrides,
  };
}

describe('RfqService', () => {
  describe('create', () => {
    it('创建成功', async () => {
      const prisma: any = { rfq: { create: jest.fn().mockResolvedValue({ id: 'rfq1' }) } };
      const { svc, numberingService } = makeService(prisma);
      const result = await svc.create({ customerId: 'c1', subject: 's', productName: 'p', quantity: 10 }, 'u1');
      expect(numberingService.generateRfqNo).toHaveBeenCalled();
      expect(result.id).toBe('rfq1');
    });

    it('带 requiredDate 创建时转为 Date', async () => {
      const create = jest.fn().mockResolvedValue({ id: 'rfq1' });
      const prisma: any = { rfq: { create } };
      const { svc } = makeService(prisma);
      await svc.create({
        customerId: 'c1', subject: 's', productName: 'p', quantity: 10,
        requiredDate: '2027-01-01',
      }, 'u1');
      expect(create.mock.calls[0][0].data.requiredDate).toBeInstanceOf(Date);
    });
  });

  describe('findAll / findOne / findByRfqNo', () => {
    it('RFQ不存在抛 NotFoundException', async () => {
      const prisma: any = { rfq: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('x')).rejects.toThrow(NotFoundException);
      await expect(svc.findByRfqNo('x')).rejects.toThrow(NotFoundException);
    });

    it('带状态过滤查询', async () => {
      const prisma: any = { rfq: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findAll('CREATED');
      expect(prisma.rfq.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'CREATED' } }));
    });
  });

  describe('update', () => {
    it('RFQ不存在抛 NotFoundException', async () => {
      const prisma: any = { rfq: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('x', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('更新成功', async () => {
      const prisma: any = {
        rfq: {
          findUnique: jest.fn().mockResolvedValue(makeRfq()),
          update: jest.fn().mockResolvedValue(makeRfq()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('rfq1', { subject: 'new' }, 'u1');
      expect(prisma.rfq.update).toHaveBeenCalled();
    });

    it('更新时 requiredDate 有值转为 Date', async () => {
      const update = jest.fn().mockResolvedValue(makeRfq());
      const prisma: any = {
        rfq: {
          findUnique: jest.fn().mockResolvedValue(makeRfq()),
          update,
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('rfq1', { requiredDate: '2027-06-01' }, 'u1');
      expect(update.mock.calls[0][0].data.requiredDate).toBeInstanceOf(Date);
    });
  });

  describe('submitReview', () => {
    it('RFQ不存在抛 NotFoundException', async () => {
      const prisma: any = { rfq: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.submitReview('x', { department: 'D', result: 'APPROVED' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('评审不足4人置为 REVIEWING', async () => {
      const prisma: any = {
        rfq: {
          findUnique: jest.fn().mockResolvedValue(makeRfq()),
          update: jest.fn().mockResolvedValue({}),
        },
        rfqReview: {
          create: jest.fn().mockResolvedValue({}),
          findMany: jest.fn().mockResolvedValue([{ result: 'APPROVED' }]),
        },
      };
      const { svc } = makeService(prisma);
      await svc.submitReview('rfq1', { department: 'D', result: 'APPROVED' }, 'u1');
      expect(prisma.rfq.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'REVIEWING' } }));
    });

    it('4人全部通过置为 QUOTING', async () => {
      const reviews = [{ result: 'APPROVED' }, { result: 'APPROVED' }, { result: 'APPROVED' }, { result: 'APPROVED' }];
      const prisma: any = {
        rfq: {
          findUnique: jest.fn().mockResolvedValue(makeRfq()),
          update: jest.fn().mockResolvedValue({}),
        },
        rfqReview: {
          create: jest.fn().mockResolvedValue({}),
          findMany: jest.fn().mockResolvedValue(reviews),
        },
      };
      const { svc } = makeService(prisma);
      await svc.submitReview('rfq1', { department: 'D', result: 'APPROVED' }, 'u1');
      expect(prisma.rfq.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'QUOTING' } }));
    });

    it('4人未全通过置为 REJECTED', async () => {
      const reviews = [{ result: 'APPROVED' }, { result: 'APPROVED' }, { result: 'APPROVED' }, { result: 'REJECTED' }];
      const prisma: any = {
        rfq: {
          findUnique: jest.fn().mockResolvedValue(makeRfq()),
          update: jest.fn().mockResolvedValue({}),
        },
        rfqReview: {
          create: jest.fn().mockResolvedValue({}),
          findMany: jest.fn().mockResolvedValue(reviews),
        },
      };
      const { svc } = makeService(prisma);
      await svc.submitReview('rfq1', { department: 'D', result: 'APPROVED' }, 'u1');
      expect(prisma.rfq.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'REJECTED' } }));
    });

    it('原状态 REVIEWING 时审计走 REVIEWING 分支', async () => {
      const prisma: any = {
        rfq: {
          findUnique: jest.fn().mockResolvedValue(makeRfq({ status: 'REVIEWING' })),
          update: jest.fn().mockResolvedValue({}),
        },
        rfqReview: {
          create: jest.fn().mockResolvedValue({}),
          findMany: jest.fn().mockResolvedValue([{ result: 'APPROVED' }]),
        },
      };
      const { svc, auditService } = makeService(prisma);
      await svc.submitReview('rfq1', { department: 'D', result: 'APPROVED' }, 'u1');
      expect(auditService.log).toHaveBeenCalled();
    });
  });

  describe('completeReview', () => {
    it('RFQ不存在抛 NotFoundException', async () => {
      const prisma: any = { rfq: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.completeReview('x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('完成评审置为 QUOTING', async () => {
      const prisma: any = {
        rfq: {
          findUnique: jest.fn().mockResolvedValue(makeRfq()),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      await svc.completeReview('rfq1', 'u1');
      expect(prisma.rfq.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'QUOTING' } }));
    });
  });
});
