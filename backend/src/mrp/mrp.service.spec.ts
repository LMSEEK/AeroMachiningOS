import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MrpService } from './mrp.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const alertNotification = { notify: jest.fn().mockResolvedValue(false) };
  const svc = new MrpService(prisma as any, auditService as any, alertNotification as any);
  return { svc, auditService };
}

function dec(n: number) {
  return { toNumber: () => n };
}

function makeBomMock() {
  return jest.fn((args: any) => {
    const id = args.where.productId;
    if (id === 'p1') {
      return [
        {
          quantity: dec(2),
          scrapRate: dec(0.1),
          leadTimeOffset: 0,
          componentType: 'MATERIAL',
          materialId: 'm1',
          childProductId: null,
          material: { id: 'm1', code: 'M1', name: '材料1', leadTimeDays: 3 },
          unit: 'kg',
        },
        {
          quantity: dec(1),
          scrapRate: dec(0),
          leadTimeOffset: 2,
          componentType: 'SUB_ASSEMBLY',
          materialId: null,
          childProductId: 'p2',
          childProduct: { id: 'p2', code: 'P2', name: '子件', makeLeadTimeDays: 4 },
          unit: 'pcs',
        },
      ];
    }
    if (id === 'p2') {
      return [
        {
          quantity: dec(3),
          scrapRate: dec(0),
          leadTimeOffset: 0,
          componentType: 'MATERIAL',
          materialId: 'm2',
          childProductId: null,
          material: { id: 'm2', code: 'M2', name: '材料2', leadTimeDays: 2 },
          unit: 'kg',
        },
      ];
    }
    return [];
  });
}

function makeMaterials() {
  return [
    { id: 'm1', code: 'M1', name: '材料1', specification: 'spec', unit: 'kg', leadTimeDays: 3, safetyStock: dec(5), moq: dec(10) },
    { id: 'm2', code: 'M2', name: '材料2', specification: null, unit: 'kg', leadTimeDays: 2, safetyStock: dec(2), moq: dec(0) },
  ];
}

function makeSalesOrder() {
  return {
    id: 'so1',
    orderNo: 'SO-1',
    status: 'RELEASED',
    productId: 'p1',
    quantity: dec(10),
    requiredDate: new Date('2026-12-31'),
    deliveryDate: null,
    product: { id: 'p1', code: 'P1', name: '成品', makeLeadTimeDays: 5 },
  };
}

describe('MrpService', () => {
  describe('explodePreview', () => {
    it('产品不存在抛 NotFoundException', async () => {
      const prisma: any = { product: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.explodePreview('p1', 10)).rejects.toThrow(NotFoundException);
    });

    it('数量非正抛 BadRequestException', async () => {
      const prisma: any = {
        product: { findUnique: jest.fn().mockResolvedValue({ id: 'p1', code: 'P1', name: '成品', makeLeadTimeDays: 5 }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.explodePreview('p1', 0)).rejects.toThrow(BadRequestException);
    });

    it('多级 BOM 展开（材料+子装配）', async () => {
      const prisma: any = {
        product: {
          findUnique: jest.fn().mockResolvedValue({ id: 'p1', code: 'P1', name: '成品', makeLeadTimeDays: 5, procurementType: 'MAKE' }),
        },
        productBOM: { findMany: makeBomMock() },
        materialLot: { findMany: jest.fn().mockResolvedValue([]) },
        purchaseOrderItem: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc, auditService } = makeService(prisma);
      const result = await svc.explodePreview('p1', 10, new Date('2026-12-31'), 'u1');
      expect(result.rootProduct.code).toBe('P1');
      expect(result.materials.length).toBe(2);
      expect(result.subAssemblies.length).toBe(1);
      expect(result.explosionTree.length).toBe(3);
      expect(auditService.log).toHaveBeenCalled();
    });

    it('BOM 循环引用抛 BadRequestException', async () => {
      const cyclicBom = jest.fn((args: any) => [
        {
          quantity: dec(1),
          scrapRate: dec(0),
          leadTimeOffset: 0,
          componentType: 'SUB_ASSEMBLY',
          materialId: null,
          childProductId: 'p1',
          childProduct: { id: 'p1', code: 'P1', name: '成品', makeLeadTimeDays: 1 },
          unit: 'pcs',
        },
      ]);
      const prisma: any = {
        product: { findUnique: jest.fn().mockResolvedValue({ id: 'p1', code: 'P1', name: '成品', makeLeadTimeDays: 5 }) },
        productBOM: { findMany: cyclicBom },
      };
      const { svc } = makeService(prisma);
      await expect(svc.explodePreview('p1', 1)).rejects.toThrow('循环引用');
    });

    it('BOM 条目 materialId 缺失或 material 为 null 时跳过', async () => {
      const skipBom = jest.fn(() => [
        {
          quantity: dec(1), scrapRate: dec(0), leadTimeOffset: 0,
          componentType: 'MATERIAL', materialId: null, childProductId: null,
          material: null, unit: 'kg',
        },
      ]);
      const prisma: any = {
        product: { findUnique: jest.fn().mockResolvedValue({ id: 'p1', code: 'P1', name: 'P', makeLeadTimeDays: 5 }) },
        productBOM: { findMany: skipBom },
        materialLot: { findMany: jest.fn().mockResolvedValue([]) },
        purchaseOrderItem: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.explodePreview('p1', 10, new Date('2026-12-31'), 'u1');
      expect(result.materials.length).toBe(0);
    });

    it('leadTimeOffset 为 null 时回退到 0', async () => {
      const bom = jest.fn(() => [
        {
          quantity: dec(1), scrapRate: dec(0), leadTimeOffset: null,
          componentType: 'MATERIAL', materialId: 'm1', childProductId: null,
          material: { id: 'm1', code: 'M1', name: '材料1', leadTimeDays: null }, unit: 'kg',
        },
      ]);
      const prisma: any = {
        product: { findUnique: jest.fn().mockResolvedValue({ id: 'p1', code: 'P1', name: 'P', makeLeadTimeDays: null }) },
        productBOM: { findMany: bom },
        materialLot: { findMany: jest.fn().mockResolvedValue([]) },
        purchaseOrderItem: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.explodePreview('p1', 10, new Date('2026-12-31'), 'u1');
      expect(result.materials.length).toBe(1);
    });
  });

  describe('runFullMrp', () => {
    it('无在制销售订单时返回空结果', async () => {
      const prisma: any = {
        salesOrder: { findMany: jest.fn().mockResolvedValue([]) },
        material: { findMany: jest.fn().mockResolvedValue([]) },
        materialLot: { findMany: jest.fn().mockResolvedValue([]) },
        purchaseOrderItem: { findMany: jest.fn().mockResolvedValue([]) },
        productionOrder: { findMany: jest.fn().mockResolvedValue([]) },
        product: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.runFullMrp('u1');
      expect(result.totalSalesOrders).toBe(0);
      expect(result.purchaseRequirements).toEqual([]);
      expect(result.plannedProductionOrders).toEqual([]);
    });

    it('完整 MRP：计算净需求与子装配计划订单', async () => {
      const prisma: any = {
        salesOrder: { findMany: jest.fn().mockResolvedValue([makeSalesOrder()]) },
        productBOM: { findMany: makeBomMock() },
        material: { findMany: jest.fn().mockResolvedValue(makeMaterials()) },
        materialLot: { findMany: jest.fn().mockResolvedValue([]) },
        purchaseOrderItem: { findMany: jest.fn().mockResolvedValue([]) },
        productionOrder: { findMany: jest.fn().mockResolvedValue([]) },
        product: { findMany: jest.fn().mockResolvedValue([{ id: 'p2', code: 'P2', name: '子件' }]) },
      };
      const { svc, auditService } = makeService(prisma);
      const result = await svc.runFullMrp('u1');
      expect(result.totalSalesOrders).toBe(1);
      expect(result.totalRawMaterials).toBe(2);
      expect(result.totalSubAssemblies).toBe(1);
      expect(result.totalShortages).toBeGreaterThan(0);
      expect(auditService.log).toHaveBeenCalled();
    });

    it('汇总库存、在途、在制与推荐供应商', async () => {
      const materials = [
        { id: 'm1', code: 'M1', name: '材料1', specification: 's', unit: 'kg', leadTimeDays: 3, safetyStock: dec(0), moq: dec(0) },
        { id: 'm2', code: 'M2', name: '材料2', specification: null, unit: 'kg', leadTimeDays: 2, safetyStock: dec(0), moq: dec(0) },
      ];
      const prisma: any = {
        salesOrder: { findMany: jest.fn().mockResolvedValue([makeSalesOrder()]) },
        productBOM: { findMany: makeBomMock() },
        material: { findMany: jest.fn().mockResolvedValue(materials) },
        materialLot: { findMany: jest.fn().mockResolvedValue([{ materialId: 'm1', quantity: dec(100), status: 'INSTOCK' }]) },
        purchaseOrderItem: {
          findMany: jest.fn((args: any) => {
            if (args.where.purchaseOrder?.status === 'RECEIVED') {
              return [{ materialId: 'm1', purchaseOrder: { status: 'RECEIVED', supplierId: 'sup1', supplier: { name: '供应商A' } } }];
            }
            return [{ materialId: 'm1', quantity: dec(50), receivedQty: dec(20) }];
          }),
        },
        productionOrder: { findMany: jest.fn().mockResolvedValue([{ productId: 'p2', plannedQty: dec(100), actualQty: dec(0) }]) },
        product: { findMany: jest.fn().mockResolvedValue([{ id: 'p2', code: 'P2', name: '子件' }]) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.runFullMrp('u1');
      const m1 = result.purchaseRequirements.find((p: any) => p.materialId === 'm1');
      expect(m1.onHand).toBe(100);
      expect(m1.onOrder).toBe(30);
      expect(m1.suggestedSupplierName).toBe('供应商A');
    });
  });

  describe('calculateDemand', () => {
    it('返回材料需求量 Map', async () => {
      const prisma: any = {
        product: { findUnique: jest.fn().mockResolvedValue({ id: 'p1', code: 'P1', name: '成品', makeLeadTimeDays: 5 }) },
        productBOM: { findMany: makeBomMock() },
        materialLot: { findMany: jest.fn().mockResolvedValue([]) },
        purchaseOrderItem: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);
      const map = await svc.calculateDemand('p1', 10);
      expect(map.get('m1')).toBe(22);
      expect(map.get('m2')).toBe(30);
    });
  });

  describe('runMrp', () => {
    it('返回聚合 MRP 结果', async () => {
      const prisma: any = {
        salesOrder: { findMany: jest.fn().mockResolvedValue([makeSalesOrder()]) },
        productBOM: { findMany: makeBomMock() },
        material: { findMany: jest.fn().mockResolvedValue(makeMaterials()) },
        materialLot: { findMany: jest.fn().mockResolvedValue([]) },
        purchaseOrderItem: { findMany: jest.fn().mockResolvedValue([]) },
        productionOrder: { findMany: jest.fn().mockResolvedValue([]) },
        product: { findMany: jest.fn().mockResolvedValue([{ id: 'p2', code: 'P2', name: '子件' }]) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.runMrp('u1');
      expect(result.totalProductsCalculated).toBe(1);
      expect(result.items.length).toBe(2);
    });
  });

  describe('generatePurchaseSuggestions', () => {
    it('按供应商分组返回建议', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      const fakeFull: any = {
        runAt: '2026-12-10T00:00:00.000Z',
        asOfDate: '2026-12-10',
        totalShortages: 2,
        totalShortageQty: 59,
        purchaseRequirements: [
          { materialId: 'm1', materialCode: 'M1', materialName: '材料1', unit: 'kg', suggestedOrderQty: 27, urgency: 'OVERDUE', earliestNeedDate: '2026-12-01', suggestedOrderDate: '2026-11-28', leadTimeDays: 3, suggestedSupplierId: 'sup1', suggestedSupplierName: '供应商A', shortage: 27 },
          { materialId: 'm2', materialCode: 'M2', materialName: '材料2', unit: 'kg', suggestedOrderQty: 32, urgency: 'URGENT', earliestNeedDate: '2026-12-02', suggestedOrderDate: '2026-11-30', leadTimeDays: 2, suggestedSupplierId: null, suggestedSupplierName: undefined, shortage: 32 },
        ],
      };
      jest.spyOn(svc, 'runFullMrp').mockResolvedValue(fakeFull as any);
      const result = await svc.generatePurchaseSuggestions('u1');
      expect(result.purchaseSuggestions.length).toBe(2);
      expect(result.purchaseSuggestions[0].supplierName).toBe('供应商A');
    });
  });

  describe('getMaterialDemandBreakdown', () => {
    it('材料不存在抛 NotFoundException', async () => {
      const prisma: any = { material: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.getMaterialDemandBreakdown('m1', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('返回材料需求明细', async () => {
      const prisma: any = {
        material: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'm1', code: 'M1', name: '材料1', specification: 's', unit: 'kg',
            leadTimeDays: 3, safetyStock: dec(5), moq: dec(10),
          }),
        },
      };
      const { svc } = makeService(prisma);
      const fakeFull: any = {
        runAt: '2026-12-10T00:00:00.000Z',
        purchaseRequirements: [
          { materialId: 'm1', materialCode: 'M1', materialName: '材料1', unit: 'kg', totalDemand: 22, onHand: 0, onOrder: 0, shortage: 27 },
        ],
      };
      jest.spyOn(svc, 'runFullMrp').mockResolvedValue(fakeFull as any);
      const result = await svc.getMaterialDemandBreakdown('m1', 'u1');
      expect(result.material.code).toBe('M1');
      expect(result.materialId).toBe('m1');
    });
  });
});
