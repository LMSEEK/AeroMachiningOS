import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { GaugesService } from './gauges.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = {
    generateCalibrationRecordNo: jest.fn().mockResolvedValue('CR-202601-0001'),
  };
  const svc = new GaugesService(prisma as any, auditService as any, numberingService as any);
  return { svc, auditService, numberingService };
}

function makeGauge(overrides: any = {}) {
  return {
    id: 'g1',
    gaugeNo: 'G1',
    name: '量具',
    type: '卡尺',
    status: 'ACTIVE',
    calibrationCycleDays: 365,
    lastCalibratedAt: null,
    nextCalibrationAt: new Date(),
    ...overrides,
  };
}

describe('GaugesService', () => {
  describe('create', () => {
    it('必填字段为空抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.create({ gaugeNo: ' ', name: '量具', type: '卡尺' }, 'u1')).rejects.toThrow('不能为空');
    });

    it('量具编号已存在抛 ConflictException', async () => {
      const prisma: any = { gauge: { findUnique: jest.fn().mockResolvedValue({ id: 'x' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ gaugeNo: 'G1', name: '量具', type: '卡尺' }, 'u1')).rejects.toThrow(ConflictException);
    });

    it('校准周期非正整数抛 BadRequestException', async () => {
      const prisma: any = { gauge: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ gaugeNo: 'G1', name: '量具', type: '卡尺', calibrationCycleDays: 0 }, 'u1')).rejects.toThrow('正整数');
    });

    it('下次校准日期格式错误抛 BadRequestException', async () => {
      const prisma: any = { gauge: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ gaugeNo: 'G1', name: '量具', type: '卡尺', nextCalibrationAt: 'bad' }, 'u1')).rejects.toThrow('格式不正确');
    });

    it('创建成功', async () => {
      const prisma: any = {
        gauge: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'g1' }),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.create({ gaugeNo: 'G1', name: '量具', type: '卡尺' }, 'u1');
      expect(result.id).toBe('g1');
    });
  });

  describe('findAll / findOverdue / findOne', () => {
    it('按状态与关键字过滤', async () => {
      const prisma: any = { gauge: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findAll('ACTIVE', '卡尺');
      expect(prisma.gauge.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ status: 'ACTIVE' }),
      }));
    });

    it('查询逾期量具', async () => {
      const prisma: any = { gauge: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findOverdue();
      expect(prisma.gauge.findMany).toHaveBeenCalled();
    });

    it('量具不存在抛 NotFoundException', async () => {
      const prisma: any = { gauge: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('x')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('量具不存在抛 NotFoundException', async () => {
      const prisma: any = { gauge: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('x', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('状态不合法抛 BadRequestException', async () => {
      const prisma: any = { gauge: { findUnique: jest.fn().mockResolvedValue(makeGauge()) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('g1', { status: 'BAD' }, 'u1')).rejects.toThrow('状态不合法');
    });

    it('calibrationCycleDays 非整数或负数抛 BadRequestException', async () => {
      const prisma: any = { gauge: { findUnique: jest.fn().mockResolvedValue(makeGauge()) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('g1', { calibrationCycleDays: 3.5 }, 'u1')).rejects.toThrow('校准周期');
      await expect(svc.update('g1', { calibrationCycleDays: -10 }, 'u1')).rejects.toThrow('校准周期');
      await expect(svc.update('g1', { calibrationCycleDays: 0 }, 'u1')).rejects.toThrow('校准周期');
    });

    it('传入 calibrationCycleDays 时自动计算下次校准日期（lastCalibratedAt 为 null 时以当前时间为基准）', async () => {
      const prisma: any = {
        gauge: {
          findUnique: jest.fn().mockResolvedValue(makeGauge({ lastCalibratedAt: null })),
          update: jest.fn().mockResolvedValue(makeGauge()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('g1', { calibrationCycleDays: 90 }, 'u1');
      expect(prisma.gauge.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          calibrationCycleDays: 90,
          nextCalibrationAt: expect.any(Date),
        }),
      }));
    });

    it('手动传入 nextCalibrationAt 覆盖自动计算', async () => {
      const manualDate = new Date('2027-01-01');
      const prisma: any = {
        gauge: {
          findUnique: jest.fn().mockResolvedValue(makeGauge({ lastCalibratedAt: new Date('2026-01-01') })),
          update: jest.fn().mockResolvedValue(makeGauge()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('g1', { calibrationCycleDays: 90, nextCalibrationAt: manualDate.toISOString() }, 'u1');
      expect(prisma.gauge.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ nextCalibrationAt: expect.any(Date) }),
      }));
    });

    it('更新成功', async () => {
      const prisma: any = {
        gauge: {
          findUnique: jest.fn().mockResolvedValue(makeGauge()),
          update: jest.fn().mockResolvedValue(makeGauge()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('g1', { name: '新量具' }, 'u1');
      expect(prisma.gauge.update).toHaveBeenCalled();
    });
  });

  describe('calibrate', () => {
    it('量具不存在抛 NotFoundException', async () => {
      const prisma: any = { gauge: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.calibrate('x', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('校准结果不合法抛 BadRequestException', async () => {
      const prisma: any = { gauge: { findUnique: jest.fn().mockResolvedValue(makeGauge()) } };
      const { svc } = makeService(prisma);
      await expect(svc.calibrate('g1', { result: 'BAD' }, 'u1')).rejects.toThrow('结果不合法');
    });

    it('校准费用为负抛 BadRequestException', async () => {
      const prisma: any = { gauge: { findUnique: jest.fn().mockResolvedValue(makeGauge()) } };
      const { svc } = makeService(prisma);
      await expect(svc.calibrate('g1', { cost: -1 }, 'u1')).rejects.toThrow('不能为负数');
    });

    it('校准通过置为 ACTIVE', async () => {
      const tx = {
        calibrationRecord: { create: jest.fn().mockResolvedValue({ id: 'cr1' }) },
        gauge: { update: jest.fn().mockResolvedValue({}) },
      };
      const prisma: any = {
        gauge: { findUnique: jest.fn().mockResolvedValue(makeGauge()) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      const result = await svc.calibrate('g1', { result: 'PASSED' }, 'u1');
      expect(result.id).toBe('cr1');
      expect(tx.gauge.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'ACTIVE' }),
      }));
    });

    it('校准失败置为 OUT_OF_SERVICE', async () => {
      const tx = {
        calibrationRecord: { create: jest.fn().mockResolvedValue({ id: 'cr1' }) },
        gauge: { update: jest.fn().mockResolvedValue({}) },
      };
      const prisma: any = {
        gauge: { findUnique: jest.fn().mockResolvedValue(makeGauge()) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      await svc.calibrate('g1', { result: 'FAILED' }, 'u1');
      expect(tx.gauge.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'OUT_OF_SERVICE' }),
      }));
    });

    it('校准传 cost=99 时 calibrationRecord.cost 写入实际值', async () => {
      const tx = {
        calibrationRecord: { create: jest.fn().mockResolvedValue({ id: 'cr1', cost: 99 }) },
        gauge: { update: jest.fn().mockResolvedValue({}) },
      };
      const prisma: any = {
        gauge: { findUnique: jest.fn().mockResolvedValue(makeGauge()) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      await svc.calibrate('g1', { result: 'PASSED', cost: 99 }, 'u1');
      expect(tx.calibrationRecord.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ cost: 99 }),
      }));
    });

    it('校准传 cost=null 时 calibrationRecord.cost 写入 null', async () => {
      const tx = {
        calibrationRecord: { create: jest.fn().mockResolvedValue({ id: 'cr1', cost: null }) },
        gauge: { update: jest.fn().mockResolvedValue({}) },
      };
      const prisma: any = {
        gauge: { findUnique: jest.fn().mockResolvedValue(makeGauge()) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      await svc.calibrate('g1', { result: 'PASSED', cost: null }, 'u1');
      expect(tx.calibrationRecord.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ cost: null }),
      }));
    });
  });

  describe('findCalibrationRecords / scrap', () => {
    it('量具不存在抛 NotFoundException', async () => {
      const prisma: any = { gauge: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findCalibrationRecords('x')).rejects.toThrow(NotFoundException);
      await expect(svc.scrap('x', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('查询校准记录', async () => {
      const prisma: any = {
        gauge: { findUnique: jest.fn().mockResolvedValue(makeGauge()) },
        calibrationRecord: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);
      await svc.findCalibrationRecords('g1');
      expect(prisma.calibrationRecord.findMany).toHaveBeenCalled();
    });

    it('报废成功', async () => {
      const prisma: any = {
        gauge: {
          findUnique: jest.fn().mockResolvedValue(makeGauge()),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.scrap('g1', 'u1');
      expect(result.message).toBe('量具已报废');
    });
  });
});
