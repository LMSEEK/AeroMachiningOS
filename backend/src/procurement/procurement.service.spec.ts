import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ProcurementService } from './procurement.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = {
    generatePoNo: jest.fn().mockResolvedValue('PO-202601-0001'),
    generateLotNo: jest.fn().mockResolvedValue('M1-SUP1-0001'),
    generateTransactionNo: jest.fn().mockResolvedValue('TXN-IN-0001'),
    generateInspectionNo: jest.fn().mockResolvedValue('INS-0001'),
    generatePayableNo: jest.fn().mockResolvedValue('AP-202601-0001'),
  };
  const supplierApprovalService = { assertMaterialApproved: jest.fn().mockResolvedValue(undefined) };
  const iqcService = { resolvePlan: jest.fn().mockResolvedValue(null) };
  const svc = new ProcurementService(
    prisma as any,
    auditService as any,
    numberingService as any,
    supplierApprovalService as any,
    iqcService as any,
  );
  return { svc, auditService, numberingService, supplierApprovalService, iqcService };
}

/** 标准收货用采购单 */
function makePo() {
  return {
    id: 'po1',
    poNo: 'PO-0001',
    status: 'APPROVED',
    supplierId: 'sup1',
    supplier: { id: 'sup1', code: 'SUP1' },
    items: [{
      id: 'pi1', materialId: 'm1', quantity: 10, receivedQty: 0, unitPrice: 100,
      material: { id: 'm1', code: 'M1', name: '材料', unit: 'kg', cocRequired: false, iqcRequired: false, materialType: 'RAW' },
    }],
  };
}

describe('ProcurementService', () => {
  describe('createPurchaseOrder', () => {
    it('供应商不存在抛 NotFoundException', async () => {
      const prisma: any = { supplier: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createPurchaseOrder({ supplierId: 'sup1' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('供应商已停用抛 BadRequestException', async () => {
      const prisma: any = {
        supplier: { findUnique: jest.fn().mockResolvedValue({ id: 'sup1', code: 'SUP1', status: 'INACTIVE' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.createPurchaseOrder({ supplierId: 'sup1' }, 'u1')).rejects.toThrow('已批准供应商');
    });

    it('研发采购允许非ACTIVE供应商', async () => {
      const prisma: any = {
        supplier: { findUnique: jest.fn().mockResolvedValue({ id: 'sup1', code: 'SUP1', status: 'PENDING_APPROVAL' }) },
        purchaseOrder: { create: jest.fn().mockResolvedValue({ id: 'po1', poNo: 'PO-001' }) },
      };
      const { svc, numberingService } = makeService(prisma);
      numberingService.generatePoNo.mockResolvedValue('PO-001');
      const result = await svc.createPurchaseOrder({ supplierId: 'sup1', procurementType: 'RND' }, 'u1');
      expect(result.id).toBe('po1');
    });

    it('创建采购订单成功', async () => {
      const prisma: any = {
        supplier: { findUnique: jest.fn().mockResolvedValue({ id: 'sup1', code: 'SUP1', status: 'ACTIVE' }) },
        purchaseOrder: { create: jest.fn().mockResolvedValue({ id: 'po1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createPurchaseOrder({ supplierId: 'sup1' }, 'u1');
      expect(result.id).toBe('po1');
    });

    it('带 requiredDate 创建采购订单', async () => {
      const create = jest.fn().mockResolvedValue({ id: 'po1' });
      const prisma: any = {
        supplier: { findUnique: jest.fn().mockResolvedValue({ id: 'sup1', code: 'SUP1', status: 'ACTIVE' }) },
        purchaseOrder: { create },
      };
      const { svc } = makeService(prisma);
      await svc.createPurchaseOrder({ supplierId: 'sup1', requiredDate: '2026-12-31' }, 'u1');
      expect(create.mock.calls[0][0].data.requiredDate).toBeInstanceOf(Date);
    });
  });

  describe('findPurchaseOrders', () => {
    it('按 status 过滤', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const prisma: any = { purchaseOrder: { findMany } };
      const { svc } = makeService(prisma);
      await svc.findPurchaseOrders('APPROVED');
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { status: 'APPROVED' },
      }));
    });

    it('不传 status 返回全部', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const prisma: any = { purchaseOrder: { findMany } };
      const { svc } = makeService(prisma);
      await svc.findPurchaseOrders();
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: {},
      }));
    });
  });

  describe('findPurchaseOrder / findByPoNo', () => {
    it('采购订单不存在抛 NotFoundException', async () => {
      const prisma: any = { purchaseOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findPurchaseOrder('missing')).rejects.toThrow(NotFoundException);
      await expect(svc.findByPoNo('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('addPurchaseOrderItem', () => {
    it('采购订单不存在抛 NotFoundException', async () => {
      const prisma: any = { purchaseOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.addPurchaseOrderItem({ purchaseOrderId: 'x', materialId: 'm1', quantity: 1, unitPrice: 1 }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('物料不存在抛 NotFoundException', async () => {
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'po1' }) },
        material: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addPurchaseOrderItem({ purchaseOrderId: 'po1', materialId: 'm1', quantity: 1, unitPrice: 1 }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('新增明细成功', async () => {
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'po1' }) },
        material: { findUnique: jest.fn().mockResolvedValue({ id: 'm1' }) },
        purchaseOrderItem: { create: jest.fn().mockResolvedValue({ id: 'pi1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.addPurchaseOrderItem({ purchaseOrderId: 'po1', materialId: 'm1', quantity: 1, unitPrice: 1 }, 'u1');
      expect(result.id).toBe('pi1');
    });
  });

  describe('submitPurchaseOrder / approvePurchaseOrder', () => {
    it('提交成功', async () => {
      const po = { id: 'po1', status: 'CREATED' };
      const prisma: any = {
        purchaseOrder: {
          findUnique: jest.fn().mockResolvedValue(po),
          update: jest.fn().mockResolvedValue({ ...po, status: 'SUBMITTED' }),
        },
        purchaseOrderItem: {
          findMany: jest.fn().mockResolvedValue([{ quantity: 10, unitPrice: 1000 }]),
        },
      };
      const { svc } = makeService(prisma);
      await svc.submitPurchaseOrder('po1', 'u1');
      expect(prisma.purchaseOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'SUBMITTED' },
      }));
    });

    it('非已提交状态审批抛 BadRequestException', async () => {
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'po1', status: 'CREATED', items: [] }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.approvePurchaseOrder('po1', 'u1')).rejects.toThrow('不可审批');
    });

    it('无明细审批抛 BadRequestException', async () => {
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'po1', status: 'SUBMITTED', items: [] }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.approvePurchaseOrder('po1', 'u1')).rejects.toThrow('没有明细');
    });

    it('审批成功并校验 ASL', async () => {
      const po = {
        id: 'po1', status: 'SUBMITTED', supplierId: 'sup1',
        items: [{ id: 'pi1', material: { materialType: 'RAW' } }],
      };
      const prisma: any = {
        purchaseOrder: {
          findUnique: jest.fn().mockResolvedValue(po),
          update: jest.fn().mockResolvedValue({ ...po, status: 'APPROVED' }),
        },
      };
      const { svc, supplierApprovalService } = makeService(prisma);
      await svc.approvePurchaseOrder('po1', 'u1');
      expect(supplierApprovalService.assertMaterialApproved).toHaveBeenCalledWith('sup1', 'RAW');
    });
  });

  describe('receivePurchaseOrder', () => {
    it('采购订单不存在抛 NotFoundException', async () => {
      const prisma: any = { purchaseOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.receivePurchaseOrder('missing', [], 'u1')).rejects.toThrow(NotFoundException);
    });

    it('状态不允许收货抛 BadRequestException', async () => {
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'po1', status: 'CREATED', supplier: {}, items: [] }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.receivePurchaseOrder('po1', [{ itemId: 'pi1', receivedQty: 1 }], 'u1')).rejects.toThrow('可以收货');
    });

    it('空收货明细抛 BadRequestException', async () => {
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue(makePo()) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.receivePurchaseOrder('po1', [], 'u1')).rejects.toThrow('至少填写一条收货明细');
    });

    it('行项不存在抛 NotFoundException', async () => {
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue(makePo()) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.receivePurchaseOrder('po1', [{ itemId: 'missing', receivedQty: 1 }], 'u1')).rejects.toThrow('行项不存在');
    });

    it('要求 CoC 但未填写证书号抛 BadRequestException', async () => {
      const po = makePo();
      po.items[0].material.cocRequired = true;
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue(po) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.receivePurchaseOrder('po1', [{ itemId: 'pi1', receivedQty: 1 }], 'u1')).rejects.toThrow('CoC');
    });

    it('收货成功并生成批次与应付', async () => {
      const tx = {
        purchaseOrderItem: {
          update: jest.fn().mockResolvedValue({}),
          findMany: jest.fn().mockResolvedValue([{ receivedQty: 10, quantity: 10 }]),
        },
        materialLot: {
          create: jest.fn().mockResolvedValue({ id: 'lot1', lotNo: 'M1-SUP1-0001', quantity: 5, status: 'INSTOCK', iqcRequired: false }),
          update: jest.fn().mockResolvedValue({}),
        },
        inventoryTransaction: { create: jest.fn().mockResolvedValue({}) },
        inspectionRecord: { create: jest.fn().mockResolvedValue({ id: 'ir1' }) },
        purchaseOrder: { update: jest.fn().mockResolvedValue({}) },
        payable: {
          create: jest.fn().mockResolvedValue({ id: 'ap1' }),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const prisma: any = {
        purchaseOrder: {
          findUnique: jest.fn().mockResolvedValue(makePo()),
        },
        payable: { findUnique: jest.fn().mockResolvedValue(null) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);

      const result = await svc.receivePurchaseOrder('po1', [{ itemId: 'pi1', receivedQty: 5 }], 'u1');
      expect(tx.materialLot.create).toHaveBeenCalled();
      expect(tx.payable.create).toHaveBeenCalled();
      expect(result.iqcLots).toEqual([]);
    });

    it('要求 IQC 的物料收货后生成待检批次与检验单', async () => {
      const po = makePo();
      po.items[0].material.iqcRequired = true;
      const tx = {
        purchaseOrderItem: {
          update: jest.fn().mockResolvedValue({}),
          findMany: jest.fn().mockResolvedValue([{ receivedQty: 5, quantity: 10 }]),
        },
        materialLot: {
          create: jest.fn().mockResolvedValue({ id: 'lot1', lotNo: 'M1-SUP1-0001', quantity: 5, status: 'PENDING', iqcRequired: true }),
          update: jest.fn().mockResolvedValue({}),
        },
        inventoryTransaction: { create: jest.fn().mockResolvedValue({}) },
        inspectionRecord: { create: jest.fn().mockResolvedValue({ id: 'ir1' }) },
        purchaseOrder: { update: jest.fn().mockResolvedValue({}) },
        payable: {
          create: jest.fn().mockResolvedValue({ id: 'ap1' }),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue(po) },
        payable: { findUnique: jest.fn().mockResolvedValue(null) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);

      const result = await svc.receivePurchaseOrder('po1', [{ itemId: 'pi1', receivedQty: 5 }], 'u1');
      expect(tx.inspectionRecord.create).toHaveBeenCalled();
      expect(result.iqcLots.length).toBe(1);
    });

    it('收货数量为 0 抛 BadRequestException', async () => {
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue(makePo()) },
      };
      const { svc } = makeService(prisma);
      await expect(
        svc.receivePurchaseOrder('po1', [{ itemId: 'pi1', receivedQty: 0 }], 'u1'),
      ).rejects.toThrow('必须大于 0');
    });

    it('收货数量超出未收数量抛 BadRequestException', async () => {
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue(makePo()) },
      };
      const { svc } = makeService(prisma);
      await expect(
        svc.receivePurchaseOrder('po1', [{ itemId: 'pi1', receivedQty: 999 }], 'u1'),
      ).rejects.toThrow('超出未收数量');
    });

    it('sourceType 无效抛 BadRequestException', async () => {
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue(makePo()) },
      };
      const { svc } = makeService(prisma);
      await expect(
        svc.receivePurchaseOrder('po1', [{ itemId: 'pi1', receivedQty: 1, sourceType: 'INVALID' }], 'u1'),
      ).rejects.toThrow('来源类型无效');
    });

    it('cocType 无效抛 BadRequestException', async () => {
      const po = makePo();
      po.items[0].material.cocRequired = true;
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue(po) },
      };
      const { svc } = makeService(prisma);
      await expect(
        svc.receivePurchaseOrder('po1', [{
          itemId: 'pi1', receivedQty: 1, cocNo: 'COC-1', cocType: 'BAD',
        }], 'u1'),
      ).rejects.toThrow('证书类型');
    });

    it('带 CoC 证书完整收货路径', async () => {
      const po = makePo();
      po.items[0].material.cocRequired = true;
      const tx = {
        purchaseOrderItem: {
          update: jest.fn().mockResolvedValue({}),
          findMany: jest.fn().mockResolvedValue([{ receivedQty: 10, quantity: 10 }]),
        },
        materialLot: {
          create: jest.fn().mockResolvedValue({ id: 'lot1', lotNo: 'M1-SUP1-0001', quantity: 5, status: 'PENDING', iqcRequired: true }),
          update: jest.fn().mockResolvedValue({}),
        },
        inventoryTransaction: { create: jest.fn().mockResolvedValue({}) },
        inspectionRecord: { create: jest.fn().mockResolvedValue({ id: 'ir1' }) },
        purchaseOrder: { update: jest.fn().mockResolvedValue({}) },
        payable: { create: jest.fn().mockResolvedValue({ id: 'ap1' }) },
      };
      const prisma: any = {
        purchaseOrder: { findUnique: jest.fn().mockResolvedValue(po) },
        payable: { findUnique: jest.fn().mockResolvedValue(null) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      await svc.receivePurchaseOrder('po1', [{
        itemId: 'pi1', receivedQty: 5, cocNo: 'COC-2026-001', cocType: 'COC',
        cocIssuer: 'SUP001', cocIssuedAt: '2026-12-01', sourceType: 'ORIGINAL_MANUFACTURER',
        oemLotNo: 'LOT-A', countryOfOrigin: 'CN', dfarsApplicable: false,
      }], 'u1');
      expect(tx.materialLot.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          certificates: {
            create: expect.objectContaining({ certNo: 'COC-2026-001', certType: 'COC' }),
          },
        }),
      }));
    });
  });
});
