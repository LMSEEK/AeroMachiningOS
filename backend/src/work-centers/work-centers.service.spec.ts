import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { WorkCentersService } from './work-centers.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const svc = new WorkCentersService(prisma as any, auditService as any);
  return { svc, auditService };
}

function dec(n: number) {
  return { toNumber: () => n };
}

function makeWorkCenter(overrides: any = {}) {
  return {
    id: 'wc1',
    code: 'WC1',
    name: '中心',
    department: '生产',
    dailyCapacityHours: dec(8),
    description: null,
    status: 'ACTIVE',
    ...overrides,
  };
}

describe('WorkCentersService', () => {
  describe('create', () => {
    it('编码或名称为空抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.create({ code: ' ', name: '中心' }, 'u1')).rejects.toThrow('必填');
    });

    it('日产能工时非正抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.create({ code: 'WC1', name: '中心', dailyCapacityHours: 0 }, 'u1')).rejects.toThrow('大于 0');
    });

    it('编码已存在抛 ConflictException', async () => {
      const prisma: any = { workCenter: { findUnique: jest.fn().mockResolvedValue({ id: 'x' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ code: 'WC1', name: '中心' }, 'u1')).rejects.toThrow(ConflictException);
    });

    it('创建成功', async () => {
      const prisma: any = {
        workCenter: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'wc1' }),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.create({ code: 'WC1', name: '中心' }, 'u1');
      expect(result.id).toBe('wc1');
    });
  });

  describe('findAll / findOne', () => {
    it('带状态过滤查询', async () => {
      const prisma: any = { workCenter: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findAll('ACTIVE');
      expect(prisma.workCenter.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'ACTIVE' } }));
    });

    it('不存在抛 NotFoundException', async () => {
      const prisma: any = { workCenter: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('x')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('不存在抛 NotFoundException', async () => {
      const prisma: any = { workCenter: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('x', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('编码重复抛 ConflictException', async () => {
      const prisma: any = {
        workCenter: {
          findUnique: jest.fn()
            .mockResolvedValueOnce(makeWorkCenter())
            .mockResolvedValueOnce({ id: 'other' }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.update('wc1', { code: 'WC2' }, 'u1')).rejects.toThrow(ConflictException);
    });

    it('更新成功', async () => {
      const prisma: any = {
        workCenter: {
          findUnique: jest.fn().mockResolvedValue(makeWorkCenter()),
          update: jest.fn().mockResolvedValue(makeWorkCenter()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('wc1', { name: '新中心' }, 'u1');
      expect(prisma.workCenter.update).toHaveBeenCalled();
    });

    it('dailyCapacityHours 为 0 或负数时抛 BadRequestException', async () => {
      const prisma: any = {
        workCenter: { findUnique: jest.fn().mockResolvedValue(makeWorkCenter()) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.update('wc1', { dailyCapacityHours: 0 }, 'u1')).rejects.toThrow(
        BadRequestException,
      );
      await expect(svc.update('wc1', { dailyCapacityHours: -5 }, 'u1')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('deactivate', () => {
    it('不存在抛 NotFoundException', async () => {
      const prisma: any = { workCenter: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.deactivate('x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('停用成功', async () => {
      const prisma: any = {
        workCenter: {
          findUnique: jest.fn().mockResolvedValue(makeWorkCenter()),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      await svc.deactivate('wc1', 'u1');
      expect(prisma.workCenter.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'INACTIVE' },
      }));
    });
  });

  describe('getCapacityLoad', () => {
    it('统计工作中心负荷（含未建档中心与未指定中心）', async () => {
      const prisma: any = {
        workCenter: {
          findMany: jest.fn().mockResolvedValue([
            makeWorkCenter(),
          ]),
        },
        workOrder: {
          findMany: jest.fn().mockResolvedValue([
            { workCenter: 'WC1', plannedQty: dec(10), completedQty: dec(4), standardHours: dec(2) },
            { workCenter: 'UNKNOWN', plannedQty: dec(5), completedQty: dec(0), standardHours: null },
            { workCenter: null, plannedQty: dec(3), completedQty: dec(0), standardHours: dec(1) },
          ]),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.getCapacityLoad();
      expect(result.summary.workCenterCount).toBe(1);
      expect(result.summary.openWorkOrderCount).toBe(3);
      expect(result.items.length).toBe(3);
    });
  });
});
