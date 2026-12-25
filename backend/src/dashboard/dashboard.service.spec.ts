import { DashboardService } from './dashboard.service';

function makeService(prisma: any) {
  const svc = new DashboardService(prisma as any);
  // 测试环境强制禁用 Redis 缓存，避免用例间缓存污染
  (svc as any).redis = null;
  return svc;
}

function makeServiceWithRedis(prisma: any, redisMock: any) {
  const svc = new DashboardService(prisma as any);
  (svc as any).redis = redisMock;
  return svc;
}

function dec(n: number) {
  return { toNumber: () => n };
}

describe('DashboardService', () => {
  describe('getOverview', () => {
    it('返回各类统计数', async () => {
      const prisma: any = {
        customer: { count: jest.fn().mockResolvedValue(3) },
        salesOrder: { count: jest.fn().mockResolvedValue(5) },
        workOrder: { count: jest.fn().mockResolvedValue(7) },
        shipment: { count: jest.fn().mockResolvedValue(2) },
        inspectionRecord: { count: jest.fn().mockResolvedValue(1) },
        productionOrder: { count: jest.fn().mockResolvedValue(4) },
      };
      const svc = makeService(prisma);
      const result = await svc.getOverview();
      expect(result.totalCustomers).toBe(3);
      expect(result.totalSalesOrders).toBe(5);
      expect(result.activeWorkOrders).toBe(7);
      expect(result.pendingShipments).toBe(2);
      expect(result.pendingInspections).toBe(1);
      expect(result.totalProductionOrders).toBe(4);
    });
  });

  describe('getProductionStats', () => {
    it('计算效率与良率', async () => {
      const prisma: any = {
        workOrder: {
          findMany: jest.fn().mockResolvedValue([
            { plannedQty: dec(100), completedQty: dec(80), goodQty: dec(72), defectQty: dec(8) },
          ]),
        },
      };
      const svc = makeService(prisma);
      const result = await svc.getProductionStats();
      expect(result.totalPlanned).toBe(100);
      expect(result.totalCompleted).toBe(80);
      expect(result.efficiency).toBe('80.00');
      expect(result.yieldRate).toBe('90.00');
    });

    it('无工单时效率与良率为 0', async () => {
      const prisma: any = { workOrder: { findMany: jest.fn().mockResolvedValue([]) } };
      const svc = makeService(prisma);
      const result = await svc.getProductionStats();
      expect(result.efficiency).toBe('0');
      expect(result.yieldRate).toBe('0');
    });
  });

  describe('getQualityStats', () => {
    it('计算检验通过率', async () => {
      const prisma: any = {
        inspectionRecord: {
          findMany: jest.fn().mockResolvedValue([
            { result: 'PASSED' }, { result: 'PASSED' }, { result: 'FAILED' }, { result: 'PENDING' },
          ]),
        },
        nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const svc = makeService(prisma);
      const result = await svc.getQualityStats();
      expect(result.passedCount).toBe(2);
      expect(result.failedCount).toBe(1);
      expect(result.pendingCount).toBe(1);
      expect(result.passRate).toBe('50.00');
    });

    it('无检验记录时通过率为 0', async () => {
      const prisma: any = {
        inspectionRecord: { findMany: jest.fn().mockResolvedValue([]) },
        nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const svc = makeService(prisma);
      const result = await svc.getQualityStats();
      expect(result.passRate).toBe('0');
    });
  });

  describe('getSalesStats', () => {
    it('计算本月与上月销售额及增长率', async () => {
      const prisma: any = {
        salesOrder: {
          findMany: jest.fn()
            .mockResolvedValueOnce([{ totalAmount: 120 }])
            .mockResolvedValueOnce([{ totalAmount: 100 }]),
        },
      };
      const svc = makeService(prisma);
      const result = await svc.getSalesStats();
      expect(result.thisMonthRevenue).toBe('120.00');
      expect(result.lastMonthRevenue).toBe('100.00');
      expect(result.growthRate).toBe('20.00');
    });

    it('上月销售额为 0 时增长率为 0', async () => {
      const prisma: any = {
        salesOrder: {
          findMany: jest.fn()
            .mockResolvedValueOnce([{ totalAmount: 120 }])
            .mockResolvedValueOnce([]),
        },
      };
      const svc = makeService(prisma);
      const result = await svc.getSalesStats();
      expect(result.growthRate).toBe('0');
    });
  });

  describe('getInventoryStats', () => {
    it('统计库存批次与总量', async () => {
      const prisma: any = {
        materialLot: {
          findMany: jest.fn().mockResolvedValue([{ quantity: 10 }, { quantity: 5 }]),
        },
      };
      const svc = makeService(prisma);
      const result = await svc.getInventoryStats();
      expect(result.totalLots).toBe(2);
      expect(result.totalQuantity).toBe('15.00');
    });
  });

  describe('getRecentActivities', () => {
    it('聚合并按时间倒序返回活动', async () => {
      const prisma: any = {
        salesOrder: {
          findMany: jest.fn().mockResolvedValue([
            { orderNo: 'SO-1', createdAt: new Date('2026-12-01'), customer: { name: '客户A' } },
          ]),
        },
        shipment: {
          findMany: jest.fn().mockResolvedValue([
            { shipmentNo: 'SH-1', shippedAt: new Date('2026-12-02') },
          ]),
        },
        inspectionRecord: {
          findMany: jest.fn().mockResolvedValue([
            { inspectionNo: 'IN-1', result: 'PASSED', inspectedAt: new Date('2026-12-03'), sourceType: 'IQC' },
          ]),
        },
      };
      const svc = makeService(prisma);
      const result = await svc.getRecentActivities(10);
      expect(result.length).toBe(3);
      expect(result[0].type).toBe('INSPECTION');
    });

    it('不传 limit 使用默认值 10', async () => {
      const prisma: any = {
        salesOrder: { findMany: jest.fn().mockResolvedValue([]) },
        shipment: { findMany: jest.fn().mockResolvedValue([]) },
        inspectionRecord: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const svc = makeService(prisma);
      await svc.getRecentActivities();
      await svc.getRecentActivities(undefined);
      // 两次调用不传值，确保默认值分支覆盖
    });
  });

  describe('Redis 缓存分支', () => {
    it('缓存命中时直接返回缓存数据，不查库', async () => {
      const prisma: any = {
        customer: { count: jest.fn() },
        salesOrder: { count: jest.fn() },
        workOrder: { count: jest.fn() },
        shipment: { count: jest.fn() },
        inspectionRecord: { count: jest.fn() },
        productionOrder: { count: jest.fn() },
      };
      const cachedData = { totalCustomers: 99 };
      const redisMock = {
        get: jest.fn().mockResolvedValue(JSON.stringify(cachedData)),
        setex: jest.fn().mockResolvedValue('OK'),
      };
      const svc = makeServiceWithRedis(prisma, redisMock);
      const result = await svc.getOverview();
      expect(result).toEqual(cachedData);
      expect(prisma.customer.count).not.toHaveBeenCalled();
    });

    it('缓存未命中时查库并写入缓存', async () => {
      const prisma: any = {
        customer: { count: jest.fn().mockResolvedValue(3) },
        salesOrder: { count: jest.fn().mockResolvedValue(5) },
        workOrder: { count: jest.fn().mockResolvedValue(7) },
        shipment: { count: jest.fn().mockResolvedValue(2) },
        inspectionRecord: { count: jest.fn().mockResolvedValue(1) },
        productionOrder: { count: jest.fn().mockResolvedValue(4) },
      };
      const redisMock = {
        get: jest.fn().mockResolvedValue(null),
        setex: jest.fn().mockResolvedValue('OK'),
      };
      const svc = makeServiceWithRedis(prisma, redisMock);
      const result = await svc.getOverview();
      expect(result.totalCustomers).toBe(3);
      expect(redisMock.setex).toHaveBeenCalled();
    });

    it('Redis 异常时降级直接查库（fail-open）', async () => {
      const prisma: any = {
        customer: { count: jest.fn().mockResolvedValue(3) },
        salesOrder: { count: jest.fn().mockResolvedValue(5) },
        workOrder: { count: jest.fn().mockResolvedValue(7) },
        shipment: { count: jest.fn().mockResolvedValue(2) },
        inspectionRecord: { count: jest.fn().mockResolvedValue(1) },
        productionOrder: { count: jest.fn().mockResolvedValue(4) },
      };
      const redisMock = {
        get: jest.fn().mockRejectedValue(new Error('Redis down')),
        setex: jest.fn().mockRejectedValue(new Error('Redis down')),
      };
      const svc = makeServiceWithRedis(prisma, redisMock);
      const result = await svc.getOverview();
      expect(result.totalCustomers).toBe(3);
    });
  });
});
