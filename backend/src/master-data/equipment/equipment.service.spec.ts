import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { EquipmentService } from './equipment.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = {
    generateMaintenancePlanNo: jest.fn().mockResolvedValue('MP-202601-0001'),
    generateMaintenanceRecordNo: jest.fn().mockResolvedValue('MR-202601-0001'),
  };
  const svc = new EquipmentService(prisma as any, auditService as any, numberingService as any);
  return { svc, auditService, numberingService };
}

function makeEquipment(overrides: any = {}) {
  return {
    id: 'e1',
    code: 'E1',
    name: '设备',
    type: 'CNC',
    model: null,
    manufacturer: null,
    status: 'ACTIVE',
    ...overrides,
  };
}

describe('EquipmentService', () => {
  describe('create', () => {
    it('设备编号已存在抛 ConflictException', async () => {
      const prisma: any = { equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'x' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ code: 'E1', name: '设备', type: 'CNC' }, 'u1')).rejects.toThrow(ConflictException);
    });

    it('创建成功', async () => {
      const prisma: any = {
        equipment: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'e1' }),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.create({ code: 'E1', name: '设备', type: 'CNC' }, 'u1');
      expect(result.id).toBe('e1');
    });
  });

  describe('findAll / findOne / findByCode', () => {
    it('设备不存在抛 NotFoundException', async () => {
      const prisma: any = { equipment: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('x')).rejects.toThrow(NotFoundException);
      await expect(svc.findByCode('x')).rejects.toThrow(NotFoundException);
    });

    it('带状态过滤查询', async () => {
      const prisma: any = { equipment: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findAll('ACTIVE');
      expect(prisma.equipment.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'ACTIVE' } }));
    });
  });

  describe('update / delete', () => {
    it('更新成功', async () => {
      const prisma: any = {
        equipment: {
          findUnique: jest.fn().mockResolvedValue(makeEquipment()),
          update: jest.fn().mockResolvedValue(makeEquipment()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('e1', { name: '新设备' }, 'u1');
      expect(prisma.equipment.update).toHaveBeenCalled();
    });

    it('禁用成功', async () => {
      const prisma: any = {
        equipment: {
          findUnique: jest.fn().mockResolvedValue(makeEquipment()),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      await svc.delete('e1', 'u1');
      expect(prisma.equipment.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'INACTIVE' },
      }));
    });
  });

  describe('createMaintenancePlan', () => {
    it('保养周期非正整数抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createMaintenancePlan({ equipmentId: 'e1', name: '计划', periodDays: 0 }, 'u1')).rejects.toThrow('正整数');
    });

    it('保养计划名称为空抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createMaintenancePlan({ equipmentId: 'e1', name: ' ', periodDays: 30 }, 'u1')).rejects.toThrow('不能为空');
    });

    it('设备不存在抛 NotFoundException', async () => {
      const prisma: any = { equipment: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createMaintenancePlan({ equipmentId: 'x', name: '计划', periodDays: 30 }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('下次保养日期格式错误抛 BadRequestException', async () => {
      const prisma: any = { equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'e1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.createMaintenancePlan({ equipmentId: 'e1', name: '计划', periodDays: 30, nextDueAt: 'bad' }, 'u1')).rejects.toThrow('格式不正确');
    });

    it('创建保养计划成功', async () => {
      const prisma: any = {
        equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'e1' }) },
        maintenancePlan: { create: jest.fn().mockResolvedValue({ id: 'mp1' }) },
      };
      const { svc, numberingService } = makeService(prisma);
      const result = await svc.createMaintenancePlan({ equipmentId: 'e1', name: '计划', periodDays: 30 }, 'u1');
      expect(result.id).toBe('mp1');
      expect(numberingService.generateMaintenancePlanNo).toHaveBeenCalled();
    });
  });

  describe('findMaintenancePlans / findOverduePlans / findMaintenanceRecords', () => {
    it('按设备与状态过滤保养计划', async () => {
      const prisma: any = { maintenancePlan: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findMaintenancePlans('e1', 'ACTIVE');
      expect(prisma.maintenancePlan.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { equipmentId: 'e1', status: 'ACTIVE' },
      }));
    });

    it('查询逾期计划', async () => {
      const prisma: any = { maintenancePlan: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findOverduePlans();
      expect(prisma.maintenancePlan.findMany).toHaveBeenCalled();
    });

    it('查询保养记录', async () => {
      const prisma: any = { maintenanceRecord: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findMaintenanceRecords('e1');
      expect(prisma.maintenanceRecord.findMany).toHaveBeenCalled();
    });
  });

  describe('executeMaintenance', () => {
    it('设备不存在抛 NotFoundException', async () => {
      const prisma: any = { equipment: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.executeMaintenance('x', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('保养类型不合法抛 BadRequestException', async () => {
      const prisma: any = { equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'e1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.executeMaintenance('e1', { type: 'BAD' }, 'u1')).rejects.toThrow('保养类型不合法');
    });

    it('保养结果不合法抛 BadRequestException', async () => {
      const prisma: any = { equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'e1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.executeMaintenance('e1', { result: 'BAD' }, 'u1')).rejects.toThrow('保养结果不合法');
    });

    it('保养计划不存在抛 NotFoundException', async () => {
      const prisma: any = {
        equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'e1' }) },
        maintenancePlan: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.executeMaintenance('e1', { planId: 'mp1' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('保养计划与设备不匹配抛 BadRequestException', async () => {
      const prisma: any = {
        equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'e1' }) },
        maintenancePlan: { findUnique: jest.fn().mockResolvedValue({ id: 'mp1', equipmentId: 'e2' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.executeMaintenance('e1', { planId: 'mp1' }, 'u1')).rejects.toThrow('不匹配');
    });

    it('执行保养并顺延计划', async () => {
      const plan = { id: 'mp1', equipmentId: 'e1', periodDays: 30 };
      const tx = {
        maintenanceRecord: { create: jest.fn().mockResolvedValue({ id: 'mr1' }) },
        maintenancePlan: { update: jest.fn().mockResolvedValue({}) },
        equipment: { update: jest.fn().mockResolvedValue({}) },
      };
      const prisma: any = {
        equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'e1' }) },
        maintenancePlan: { findUnique: jest.fn().mockResolvedValue(plan) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      const result = await svc.executeMaintenance('e1', { planId: 'mp1', hours: 2 }, 'u1');
      expect(result.id).toBe('mr1');
      expect(tx.maintenancePlan.update).toHaveBeenCalled();
    });

    it('无计划执行保养', async () => {
      const tx = {
        maintenanceRecord: { create: jest.fn().mockResolvedValue({ id: 'mr1' }) },
        maintenancePlan: { update: jest.fn().mockResolvedValue({}) },
        equipment: { update: jest.fn().mockResolvedValue({}) },
      };
      const prisma: any = {
        equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'e1' }) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      const result = await svc.executeMaintenance('e1', {}, 'u1');
      expect(result.id).toBe('mr1');
      expect(tx.maintenancePlan.update).not.toHaveBeenCalled();
    });
  });

  describe('update / delete 边界场景', () => {
    it('update / delete 设备不存在抛 NotFoundException', async () => {
      const prisma: any = { equipment: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('missing', {}, 'u1')).rejects.toThrow('设备不存在');
      await expect(svc.delete('missing', 'u1')).rejects.toThrow('设备不存在');
    });
  });

  describe('executeMaintenance 边界场景', () => {
    it('hours 为负数抛 BadRequestException', async () => {
      const prisma: any = { equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'e1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.executeMaintenance('e1', { hours: -5 }, 'u1')).rejects.toThrow('不能为负数');
    });

    it('执行保养时传 performedAt 日期', async () => {
      const tx = {
        maintenanceRecord: { create: jest.fn().mockResolvedValue({ id: 'mr1' }) },
        maintenancePlan: { update: jest.fn().mockResolvedValue({}) },
        equipment: { update: jest.fn().mockResolvedValue({}) },
      };
      const prisma: any = {
        equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'e1' }) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      await svc.executeMaintenance('e1', { performedAt: '2026-12-10T08:00:00Z' }, 'u1');
      expect(tx.maintenanceRecord.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ performedAt: expect.any(Date) }),
      }));
    });

    it('performedAt 格式错误抛 BadRequestException', async () => {
      const prisma: any = { equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'e1' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.executeMaintenance('e1', { performedAt: 'not-a-date' }, 'u1')).rejects.toThrow('日期格式');
    });
  });
});
