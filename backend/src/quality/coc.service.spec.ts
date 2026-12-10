import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CocService } from './coc.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = { generateSprNo: jest.fn().mockResolvedValue('SPR-20260101-001') };
  const svc = new CocService(prisma as any, auditService as any, numberingService as any);
  return { svc, auditService, numberingService };
}

describe('CocService', () => {
  describe('createCertificate', () => {
    it('证书编号为空抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createCertificate({ lotId: 'lot1', certNo: ' ' }, 'u1')).rejects.toThrow('证书编号不能为空');
    });

    it('材料批次不存在时抛 NotFoundException', async () => {
      const prisma: any = { materialLot: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createCertificate({ lotId: 'lot1', certNo: 'C-1' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('无效证书类型抛 BadRequestException', async () => {
      const prisma: any = {
        materialLot: { findUnique: jest.fn().mockResolvedValue({ id: 'lot1', material: {} }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.createCertificate({ lotId: 'lot1', certNo: 'C-1', certType: 'BAD' }, 'u1')).rejects.toThrow('证书类型');
    });

    it('创建证书成功', async () => {
      const cert = { id: 'cert1', certNo: 'C-1', certType: 'COC' };
      const prisma: any = {
        materialLot: { findUnique: jest.fn().mockResolvedValue({ id: 'lot1', material: {} }) },
        materialCertificate: {
          create: jest.fn().mockResolvedValue(cert),
          findMany: jest.fn().mockResolvedValue([cert]),
        },
      };
      const { svc, auditService } = makeService(prisma);
      const result = await svc.createCertificate({ lotId: 'lot1', certNo: 'C-1' }, 'u1');
      expect(result.id).toBe('cert1');
      expect(auditService.log).toHaveBeenCalled();
    });
  });

  describe('verifyCertificate', () => {
    it('证书不存在时抛 NotFoundException', async () => {
      const prisma: any = { materialCertificate: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.verifyCertificate('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('校验通过（verified=true）成功', async () => {
      const prisma: any = {
        materialCertificate: {
          findUnique: jest.fn().mockResolvedValue({ id: 'cert1', verified: false }),
          update: jest.fn().mockResolvedValue({ id: 'cert1' }),
        },
      };
      const { svc, auditService } = makeService(prisma);
      await svc.verifyCertificate('cert1', { verified: true }, 'u1');
      expect(prisma.materialCertificate.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ verified: true, verifiedBy: 'u1' }),
      }));
      expect(auditService.log).toHaveBeenCalledWith('u1', 'VERIFY_MATERIAL_CERTIFICATE', expect.anything(), expect.anything(), expect.anything(), expect.anything());
    });

    it('取消校验（verified=false）成功', async () => {
      const prisma: any = {
        materialCertificate: {
          findUnique: jest.fn().mockResolvedValue({ id: 'cert1', verified: true }),
          update: jest.fn().mockResolvedValue({ id: 'cert1' }),
        },
      };
      const { svc, auditService } = makeService(prisma);
      await svc.verifyCertificate('cert1', { verified: false }, 'u1');
      expect(auditService.log).toHaveBeenCalledWith('u1', 'UNVERIFY_MATERIAL_CERTIFICATE', expect.anything(), expect.anything(), expect.anything(), expect.anything());
    });
  });

  describe('createSuspiciousReport', () => {
    it('描述为空抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createSuspiciousReport({ lotId: 'lot1', description: '' }, 'u1')).rejects.toThrow('描述不能为空');
    });

    it('材料批次不存在时抛 NotFoundException', async () => {
      const prisma: any = { materialLot: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createSuspiciousReport({ lotId: 'lot1', description: '可疑' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('创建可疑件报告并隔离批次', async () => {
      const tx = {
        suspiciousPartReport: { create: jest.fn().mockResolvedValue({ id: 'spr1' }) },
        materialLot: { update: jest.fn().mockResolvedValue({}) },
      };
      const prisma: any = {
        materialLot: { findUnique: jest.fn().mockResolvedValue({ id: 'lot1', lotNo: 'L1', material: {} }) },
        suspiciousPartReport: { findMany: jest.fn().mockResolvedValue([{ id: 'spr1' }]) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc, numberingService } = makeService(prisma);

      const result = await svc.createSuspiciousReport({ lotId: 'lot1', description: '可疑' }, 'u1');
      expect(result.id).toBe('spr1');
      expect(numberingService.generateSprNo).toHaveBeenCalled();
      expect(tx.materialLot.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'QUARANTINE', suspicious: true }),
      }));
    });
  });

  describe('closeSuspiciousReport', () => {
    it('报告不存在时抛 NotFoundException', async () => {
      const prisma: any = { suspiciousPartReport: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.closeSuspiciousReport('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('已关闭报告抛 BadRequestException', async () => {
      const prisma: any = {
        suspiciousPartReport: { findUnique: jest.fn().mockResolvedValue({ id: 'spr1', status: 'CLOSED' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.closeSuspiciousReport('spr1', {}, 'u1')).rejects.toThrow('已关闭');
    });

    it('无效状态抛 BadRequestException', async () => {
      const prisma: any = {
        suspiciousPartReport: { findUnique: jest.fn().mockResolvedValue({ id: 'spr1', status: 'OPEN' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.closeSuspiciousReport('spr1', { status: 'BAD' }, 'u1')).rejects.toThrow('报告状态');
    });

    it('确认嫌疑成功', async () => {
      const prisma: any = {
        suspiciousPartReport: {
          findUnique: jest.fn().mockResolvedValue({ id: 'spr1', status: 'OPEN' }),
          update: jest.fn().mockResolvedValue({ id: 'spr1', status: 'CONFIRMED' }),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.closeSuspiciousReport('spr1', { status: 'CONFIRMED' }, 'u1');
      expect(result.status).toBe('CONFIRMED');
    });

    it('未选择处置方式抛 BadRequestException', async () => {
      const prisma: any = {
        suspiciousPartReport: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'spr1', status: 'OPEN', lot: { id: 'lot1', iqcRequired: false, material: { cocRequired: false } },
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.closeSuspiciousReport('spr1', {}, 'u1')).rejects.toThrow('必须选择处置方式');
    });

    it('放行但来料检验未合格抛 BadRequestException', async () => {
      const prisma: any = {
        suspiciousPartReport: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'spr1', status: 'OPEN',
            lot: { id: 'lot1', iqcRequired: true, iqcStatus: 'PENDING', material: { cocRequired: false } },
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.closeSuspiciousReport('spr1', { disposition: 'RELEASE' }, 'u1')).rejects.toThrow('来料检验尚未合格');
    });

    it('退货处置关闭报告成功', async () => {
      const tx = {
        suspiciousPartReport: { update: jest.fn().mockResolvedValue({}) },
        materialLot: { update: jest.fn().mockResolvedValue({}) },
      };
      const report = {
        id: 'spr1', status: 'OPEN',
        lot: { id: 'lot1', suspicious: true, iqcRequired: false, material: { cocRequired: false } },
      };
      const prisma: any = {
        suspiciousPartReport: {
          findUnique: jest.fn().mockResolvedValue(report),
          findMany: jest.fn().mockResolvedValue([{ id: 'spr1' }]),
        },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);

      await svc.closeSuspiciousReport('spr1', { disposition: 'RETURN' }, 'u1');
      expect(tx.materialLot.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'REJECTED' }),
      }));
    });

    it('放行处置关闭报告并解除嫌疑', async () => {
      const tx = {
        suspiciousPartReport: { update: jest.fn().mockResolvedValue({}) },
        materialLot: { update: jest.fn().mockResolvedValue({}) },
      };
      const report = {
        id: 'spr1', status: 'OPEN',
        lot: { id: 'lot1', suspicious: true, iqcRequired: false, material: { cocRequired: false } },
      };
      const prisma: any = {
        suspiciousPartReport: {
          findUnique: jest.fn().mockResolvedValue(report),
          findMany: jest.fn().mockResolvedValue([{ id: 'spr1' }]),
        },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);

      await svc.closeSuspiciousReport('spr1', { disposition: 'RELEASE' }, 'u1');
      expect(tx.materialLot.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'INSTOCK', suspicious: false }),
      }));
    });
  });

  describe('findCertificates / findSuspiciousReports', () => {
    it('findCertificates 按 lotId 与 verified 过滤', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const prisma: any = { materialCertificate: { findMany } };
      const { svc } = makeService(prisma);
      await svc.findCertificates('lot1', 'true');
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { lotId: 'lot1', verified: true },
      }));
    });
  });
});
