import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ShipmentService } from './shipment.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = {
    generateShipmentNo: jest.fn().mockResolvedValue('SH-202601-0001'),
    generateInvoiceNo: jest.fn().mockResolvedValue('INV-202601-0001'),
    generateShipmentCocNo: jest.fn().mockResolvedValue('COC-202601-0001'),
  };
  const qualityGate = { getShipmentBlockers: jest.fn().mockResolvedValue([]) };
  const signatureService = { verify: jest.fn().mockResolvedValue({ username: 'tester' }) };
  const storageService = {
    upload: jest.fn().mockResolvedValue('shipments/test.pdf'),
    getPresignedUrl: jest.fn().mockResolvedValue('http://localhost/file.pdf'),
  };
  const svc = new ShipmentService(
    prisma as any,
    auditService as any,
    numberingService as any,
    qualityGate as any,
    signatureService as any,
    storageService as any,
  );
  return { svc, auditService, numberingService, qualityGate, signatureService };
}

function makeShipment(overrides: any = {}) {
  return {
    id: 'sh1',
    shipmentNo: 'SH-1',
    status: 'READY',
    releaseStatus: null,
    cocNo: null,
    salesOrderId: 'so1',
    logisticsNo: null,
    remarks: null,
    authorizedRep: null,
    releaseRemarks: null,
    releasedBy: null,
    releasedAt: null,
    salesOrder: { orderNo: 'SO-1', customer: { name: '客户' } },
    items: [],
    documents: [],
    ...overrides,
  };
}

describe('ShipmentService', () => {
  describe('createShipment', () => {
    it('销售订单不存在抛 NotFoundException', async () => {
      const prisma: any = { salesOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createShipment({ salesOrderId: 'x' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('创建发货单成功', async () => {
      const prisma: any = {
        salesOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'so1' }) },
        shipment: { create: jest.fn().mockResolvedValue({ id: 'sh1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createShipment({ salesOrderId: 'so1' }, 'u1');
      expect(result.id).toBe('sh1');
    });
  });

  describe('findShipment', () => {
    it('发货单不存在抛 NotFoundException', async () => {
      const prisma: any = { shipment: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findShipment('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateShipment', () => {
    it('发货单不存在抛 NotFoundException', async () => {
      const prisma: any = { shipment: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.updateShipment('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('未放行时置为 SHIPPED 抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateShipment('sh1', { status: 'SHIPPED' }, 'u1')).rejects.toThrow('产品放行');
    });

    it('更新成功', async () => {
      const prisma: any = {
        shipment: {
          findUnique: jest.fn().mockResolvedValue(makeShipment()),
          update: jest.fn().mockResolvedValue(makeShipment()),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updateShipment('sh1', { logisticsNo: 'SF-1' }, 'u1');
      expect(prisma.shipment.update).toHaveBeenCalled();
    });
  });

  describe('shipShipment', () => {
    it('非待发货状态抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment({ status: 'SHIPPED', salesOrder: { totalAmount: 0 } })) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.shipShipment('sh1', 'u1')).rejects.toThrow('待发货');
    });

    it('未放行抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment({ salesOrder: { totalAmount: 0 } })) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.shipShipment('sh1', 'u1')).rejects.toThrow('产品放行');
    });

    it('发货成功并生成发票', async () => {
      const shipment = makeShipment({ releaseStatus: 'RELEASED', cocNo: 'COC-1', salesOrder: { totalAmount: 1000 } });
      const invoice = { id: 'inv1', invoiceNo: 'INV-1', totalAmount: 1130 };
      const tx = {
        shipment: { update: jest.fn().mockResolvedValue({ ...shipment, status: 'SHIPPED' }) },
        productUnit: { updateMany: jest.fn().mockResolvedValue({}) },
        invoice: { create: jest.fn().mockResolvedValue(invoice) },
      };
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(shipment) },
        shipmentItem: { count: jest.fn().mockResolvedValue(1) },
        invoice: { findFirst: jest.fn().mockResolvedValue(null) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);

      const result = await svc.shipShipment('sh1', 'u1');
      expect(result.invoiceCreated).toBe(true);
      expect(tx.invoice.create).toHaveBeenCalled();
    });

    it('已存在发票时不重复开票', async () => {
      const shipment = makeShipment({ releaseStatus: 'RELEASED', cocNo: 'COC-1', salesOrder: { totalAmount: 1000 } });
      const existingInvoice = { id: 'inv1', invoiceNo: 'INV-1', totalAmount: 1130 };
      const tx = {
        shipment: { update: jest.fn().mockResolvedValue({ ...shipment, status: 'SHIPPED' }) },
        productUnit: { updateMany: jest.fn().mockResolvedValue({}) },
        invoice: { create: jest.fn().mockResolvedValue(existingInvoice) },
      };
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(shipment) },
        shipmentItem: { count: jest.fn().mockResolvedValue(1) },
        invoice: { findFirst: jest.fn().mockResolvedValue(existingInvoice) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);

      const result = await svc.shipShipment('sh1', 'u1');
      expect(result.invoiceCreated).toBe(false);
      expect(tx.invoice.create).not.toHaveBeenCalled();
    });
  });

  describe('signShipment', () => {
    it('非已发货状态抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.signShipment('sh1', {}, 'u1')).rejects.toThrow('已发货');
    });

    it('签收成功', async () => {
      const prisma: any = {
        shipment: {
          findUnique: jest.fn().mockResolvedValue(makeShipment({ status: 'SHIPPED' })),
          update: jest.fn().mockResolvedValue(makeShipment({ status: 'SIGNED' })),
        },
      };
      const { svc } = makeService(prisma);
      await svc.signShipment('sh1', {}, 'u1');
      expect(prisma.shipment.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'SIGNED' }),
      }));
    });
  });

  describe('getReleaseCheck', () => {
    it('无明细时返回缺少明细阻断', async () => {
      const shipment = makeShipment();
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(shipment) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.getReleaseCheck('sh1');
      expect(result.blockers).toContain('发货单缺少成品批次/序列号明细');
    });

    it('有明细时汇总检验与材料证书', async () => {
      const shipment = makeShipment({ items: [{ id: 'si1', workOrderId: 'wo1' }] });
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(shipment) },
        inspectionRecord: { findMany: jest.fn().mockResolvedValue([]) },
        nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
        faiReport: { findMany: jest.fn().mockResolvedValue([]) },
        workOrderLotConsumption: {
          findMany: jest.fn().mockResolvedValue([
            { materialLot: { lotNo: 'L1', material: { code: 'M1', name: '材料' }, certificates: [{ id: 'c1', certNo: 'C-1', verified: true }] } },
          ]),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.getReleaseCheck('sh1');
      expect(result.materialCertificates.length).toBe(1);
    });
  });

  describe('releaseShipment', () => {
    it('发货单不存在抛 NotFoundException', async () => {
      const prisma: any = { shipment: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.releaseShipment('missing', { password: 'pwd' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('非待发货状态抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment({ status: 'SHIPPED', salesOrder: { customer: {} } })) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseShipment('sh1', { password: 'pwd' }, 'u1')).rejects.toThrow('待发货');
    });

    it('已放行抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment({ releaseStatus: 'RELEASED', cocNo: 'COC-1', salesOrder: { customer: {} } })) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseShipment('sh1', { password: 'pwd' }, 'u1')).rejects.toThrow('已放行');
    });

    it('存在阻断原因抛 BadRequestException', async () => {
      const shipment = makeShipment({ items: [], salesOrder: { customer: {} } });
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(shipment) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.releaseShipment('sh1', { password: 'pwd' }, 'u1')).rejects.toThrow('不满足放行条件');
    });

    it('放行成功并生成 CoC 文档', async () => {
      const shipment = makeShipment({ items: [{ id: 'si1', workOrderId: 'wo1' }], salesOrder: { customer: { name: '客户' } } });
      const tx = {
        shipment: { update: jest.fn().mockResolvedValue({}) },
        shipmentDocument: { create: jest.fn().mockResolvedValue({}) },
      };
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(shipment) },
        inspectionRecord: { findMany: jest.fn().mockResolvedValue([]) },
        nonconformance: { findMany: jest.fn().mockResolvedValue([]) },
        faiReport: { findMany: jest.fn().mockResolvedValue([]) },
        workOrderLotConsumption: { findMany: jest.fn().mockResolvedValue([]) },
        user: { findUnique: jest.fn().mockResolvedValue({ displayName: '测试' }) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);

      await svc.releaseShipment('sh1', { password: 'pwd' }, 'u1');
      expect(tx.shipment.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ releaseStatus: 'RELEASED' }),
      }));
      expect(tx.shipmentDocument.create).toHaveBeenCalled();
    });
  });

  describe('findDocuments', () => {
    it('发货单不存在抛 NotFoundException', async () => {
      const prisma: any = { shipment: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findDocuments('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('addShipmentItem', () => {
    it('发货单不存在抛 NotFoundException', async () => {
      const prisma: any = { shipment: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('missing', { quantity: 1 }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('未填写批次号或序列号抛 BadRequestException', async () => {
      const prisma: any = { shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) } };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('sh1', { quantity: 1 }, 'u1')).rejects.toThrow('批次号或序列号');
    });

    it('数量非正抛 BadRequestException', async () => {
      const prisma: any = { shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) } };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('sh1', { lotNo: 'L1', quantity: 0 }, 'u1')).rejects.toThrow('发货数量');
    });

    it('工单未完工抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
        workOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'wo1', salesOrderId: 'so1', status: 'RUNNING', product: null }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('sh1', { workOrderId: 'wo1', lotNo: 'L1', quantity: 1 }, 'u1')).rejects.toThrow('尚未完工');
    });

    it('按批次号登记明细成功', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
        shipmentItem: {
          create: jest.fn().mockResolvedValue({ id: 'si1' }),
          aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: 0 } }),
        },
        workOrder: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'wo1', salesOrderId: 'so1', status: 'COMPLETED', productId: 'p1',
            workOrderNo: 'WO-1', goodQty: { toNumber: () => 10 }, product: { isSerialized: false },
          }),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.addShipmentItem('sh1', { workOrderId: 'wo1', lotNo: 'L1', quantity: 2 }, 'u1');
      expect(result.id).toBe('si1');
    });

    it('按序列号发货成功并绑定单件', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
        productUnit: {
          findUnique: jest.fn().mockResolvedValue({ id: 'u1', serialNo: 'SN-1', status: 'INSTOCK', shipmentItemId: null, workOrderId: null, productId: 'p1' }),
          update: jest.fn().mockResolvedValue({}),
        },
        shipmentItem: { create: jest.fn().mockResolvedValue({ id: 'si1' }) },
      };
      const { svc } = makeService(prisma);
      await svc.addShipmentItem('sh1', { serialNo: 'SN-1', quantity: 1 }, 'u1');
      expect(prisma.productUnit.update).toHaveBeenCalled();
    });
  });

  describe('deleteShipmentItem / deleteShipment', () => {
    it('删除明细成功', async () => {
      const prisma: any = {
        shipmentItem: {
          findUnique: jest.fn().mockResolvedValue({ id: 'si1', shipment: { status: 'READY', releaseStatus: null }, shipmentId: 'sh1' }),
          delete: jest.fn().mockResolvedValue({}),
        },
        productUnit: { updateMany: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.deleteShipmentItem('si1', 'u1');
      expect(result.success).toBe(true);
    });

    it('删除非 READY 发货单抛 Error', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue({ id: 'sh1', status: 'SHIPPED' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.deleteShipment('sh1', 'u1')).rejects.toThrow('只能删除待发货');
    });

    it('删除发货单成功', async () => {
      const prisma: any = {
        shipment: {
          findUnique: jest.fn().mockResolvedValue({ id: 'sh1', status: 'READY', shipmentNo: 'SH-1' }),
          delete: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.deleteShipment('sh1', 'u1');
      expect(result.success).toBe(true);
    });
  });

  describe('findShipments', () => {
    it('按销售订单与状态过滤', async () => {
      const prisma: any = { shipment: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findShipments('so1', 'READY');
      expect(prisma.shipment.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { salesOrderId: 'so1', status: 'READY' },
      }));
    });

    it('无过滤条件查询全部', async () => {
      const prisma: any = { shipment: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);
      await svc.findShipments();
      expect(prisma.shipment.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
    });
  });

  describe('updateShipment 状态分支', () => {
    it('置为 SIGNED 记录签收时间', async () => {
      const prisma: any = {
        shipment: {
          findUnique: jest.fn().mockResolvedValue(makeShipment()),
          update: jest.fn().mockResolvedValue(makeShipment({ status: 'SIGNED' })),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updateShipment('sh1', { status: 'SIGNED' }, 'u1');
      expect(prisma.shipment.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'SIGNED', signedAt: expect.any(Date) }),
      }));
    });

    it('已放行且检验闭环时置为 SHIPPED 成功', async () => {
      const shipment = makeShipment({ releaseStatus: 'RELEASED', cocNo: 'COC-1' });
      const prisma: any = {
        shipment: {
          findUnique: jest.fn().mockResolvedValue(shipment),
          update: jest.fn().mockResolvedValue({ ...shipment, status: 'SHIPPED' }),
        },
        shipmentItem: { count: jest.fn().mockResolvedValue(1) },
        productUnit: { updateMany: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);
      await svc.updateShipment('sh1', { status: 'SHIPPED' }, 'u1');
      expect(prisma.productUnit.updateMany).toHaveBeenCalled();
    });

    it('置为 SHIPPED 时存在质量阻断则抛错', async () => {
      const shipment = makeShipment({ releaseStatus: 'RELEASED', cocNo: 'COC-1' });
      const prisma: any = { shipment: { findUnique: jest.fn().mockResolvedValue(shipment) } };
      const { svc, qualityGate } = makeService(prisma);
      qualityGate.getShipmentBlockers.mockResolvedValue(['关键特性未闭环']);
      await expect(svc.updateShipment('sh1', { status: 'SHIPPED' }, 'u1')).rejects.toThrow('不满足发货放行条件');
    });

    it('置为 SHIPPED 时无明细则抛错', async () => {
      const shipment = makeShipment({ releaseStatus: 'RELEASED', cocNo: 'COC-1' });
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(shipment) },
        shipmentItem: { count: jest.fn().mockResolvedValue(0) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateShipment('sh1', { status: 'SHIPPED' }, 'u1')).rejects.toThrow('缺少成品批次');
    });
  });

  describe('shipShipment / signShipment 补充', () => {
    it('shipShipment 发货单不存在抛 NotFoundException', async () => {
      const prisma: any = { shipment: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.shipShipment('missing', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('signShipment 发货单不存在抛 NotFoundException', async () => {
      const prisma: any = { shipment: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.signShipment('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('releaseShipment 文档汇总', () => {
    it('放行时汇总检验/FAI/材料证书/NCR 文档（含跳过分支）', async () => {
      const shipment = makeShipment({ items: [{ id: 'si1', workOrderId: 'wo1' }], salesOrder: { customer: { name: '客户' } } });
      const tx = {
        shipment: { update: jest.fn().mockResolvedValue({}) },
        shipmentDocument: { create: jest.fn().mockResolvedValue({}) },
      };
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(shipment) },
        inspectionRecord: { findMany: jest.fn().mockResolvedValue([
          { inspectionNo: 'IN-1', inspectionType: '终检', result: 'PASSED', inspectedAt: new Date(), inspectorId: 'u2' },
          { inspectionNo: 'IN-2', inspectionType: '终检', result: 'FAILED' },
        ]) },
        nonconformance: { findMany: jest.fn().mockResolvedValue([
          { ncrNo: 'NCR-1', status: 'CLOSED', disposition: '返工', closedAt: new Date(), closedBy: 'u3' },
          { ncrNo: 'NCR-2', status: 'OPEN' },
        ]) },
        faiReport: { findMany: jest.fn().mockResolvedValue([
          { faiNo: 'FAI-1', status: 'APPROVED', approvedAt: new Date(), approvedBy: 'u4' },
          { faiNo: 'FAI-2', status: 'DRAFT' },
        ]) },
        workOrderLotConsumption: { findMany: jest.fn().mockResolvedValue([
          { materialLot: { lotNo: 'L1', material: { code: 'M1', name: '材料' }, certificates: [{ id: 'c1', certNo: 'C-1', certType: '材质证', verified: true }] } },
        ]) },
        user: { findUnique: jest.fn().mockResolvedValue({ displayName: '测试' }) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      await svc.releaseShipment('sh1', { password: 'pwd', authorizedRep: '授权人' }, 'u1');
      // COC + 1 检验 + 1 FAI + 1 材料证书 + 1 NCR = 5
      expect(tx.shipmentDocument.create).toHaveBeenCalledTimes(5);
    });
  });

  describe('findDocuments 成功路径', () => {
    it('返回发货单文档列表', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
        shipmentDocument: { findMany: jest.fn().mockResolvedValue([{ id: 'd1' }]) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.findDocuments('sh1');
      expect(result.length).toBe(1);
    });
  });

  describe('addShipmentItem 异常分支', () => {
    it('已发货状态不能新增明细', async () => {
      const prisma: any = { shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment({ status: 'SHIPPED' })) } };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('sh1', { lotNo: 'L1', quantity: 1 }, 'u1')).rejects.toThrow('不能新增明细');
    });

    it('已放行不能新增明细', async () => {
      const prisma: any = { shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment({ releaseStatus: 'RELEASED' })) } };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('sh1', { lotNo: 'L1', quantity: 1 }, 'u1')).rejects.toThrow('已放行');
    });

    it('工单不存在抛 NotFoundException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
        workOrder: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('sh1', { workOrderId: 'wo1', lotNo: 'L1', quantity: 1 }, 'u1')).rejects.toThrow('工单不存在');
    });

    it('工单不属于该销售订单抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
        workOrder: { findUnique: jest.fn().mockResolvedValue({ id: 'wo1', salesOrderId: 'other', status: 'COMPLETED', product: null }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('sh1', { workOrderId: 'wo1', lotNo: 'L1', quantity: 1 }, 'u1')).rejects.toThrow('不属于该发货单');
    });

    it('发运数量超出工单合格数量抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
        shipmentItem: { aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: 8 } }) },
        workOrder: { findUnique: jest.fn().mockResolvedValue({
          id: 'wo1', salesOrderId: 'so1', status: 'COMPLETED', productId: 'p1',
          workOrderNo: 'WO-1', goodQty: { toNumber: () => 10 }, product: { isSerialized: false },
        }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('sh1', { workOrderId: 'wo1', lotNo: 'L1', quantity: 5 }, 'u1')).rejects.toThrow('超出工单合格数量');
    });

    it('序列化产品序列号不存在抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
        shipmentItem: { aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: 0 } }) },
        workOrder: { findUnique: jest.fn().mockResolvedValue({
          id: 'wo1', salesOrderId: 'so1', status: 'COMPLETED', productId: 'p1',
          workOrderNo: 'WO-1', goodQty: { toNumber: () => 10 }, product: { isSerialized: true },
        }) },
        productUnit: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('sh1', { workOrderId: 'wo1', serialNo: 'SN-X', quantity: 1 }, 'u1')).rejects.toThrow('无法绑定单件产品');
    });

    it('序列号已报废抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
        productUnit: { findUnique: jest.fn().mockResolvedValue({ id: 'u1', serialNo: 'SN-1', status: 'SCRAPPED', shipmentItemId: null, workOrderId: null, productId: 'p1' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('sh1', { serialNo: 'SN-1', quantity: 1 }, 'u1')).rejects.toThrow('已报废');
    });

    it('序列号已在其他明细登记抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
        productUnit: { findUnique: jest.fn().mockResolvedValue({ id: 'u1', serialNo: 'SN-1', status: 'INSTOCK', shipmentItemId: 'other', workOrderId: null, productId: 'p1' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('sh1', { serialNo: 'SN-1', quantity: 1 }, 'u1')).rejects.toThrow('已在其他发货明细');
    });

    it('序列号不属于所选工单抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
        shipmentItem: { aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: 0 } }) },
        workOrder: { findUnique: jest.fn().mockResolvedValue({
          id: 'wo1', salesOrderId: 'so1', status: 'COMPLETED', productId: 'p1',
          workOrderNo: 'WO-1', goodQty: { toNumber: () => 10 }, product: { isSerialized: false },
        }) },
        productUnit: { findUnique: jest.fn().mockResolvedValue({ id: 'u1', serialNo: 'SN-1', status: 'INSTOCK', shipmentItemId: null, workOrderId: 'wo-other', productId: 'p1' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('sh1', { workOrderId: 'wo1', serialNo: 'SN-1', quantity: 1 }, 'u1')).rejects.toThrow('不属于所选工单');
    });

    it('按序列号发货数量不为1抛 BadRequestException', async () => {
      const prisma: any = {
        shipment: { findUnique: jest.fn().mockResolvedValue(makeShipment()) },
        productUnit: { findUnique: jest.fn().mockResolvedValue({ id: 'u1', serialNo: 'SN-1', status: 'INSTOCK', shipmentItemId: null, workOrderId: null, productId: 'p1' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addShipmentItem('sh1', { serialNo: 'SN-1', quantity: 2 }, 'u1')).rejects.toThrow('数量必须为 1');
    });
  });

  describe('deleteShipmentItem / deleteShipment 异常分支', () => {
    it('明细不存在抛 NotFoundException', async () => {
      const prisma: any = { shipmentItem: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.deleteShipmentItem('missing', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('已发货状态不能删除明细', async () => {
      const prisma: any = {
        shipmentItem: { findUnique: jest.fn().mockResolvedValue({ id: 'si1', shipment: { status: 'SHIPPED', releaseStatus: null } }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.deleteShipmentItem('si1', 'u1')).rejects.toThrow('不能删除明细');
    });

    it('已放行不能删除明细', async () => {
      const prisma: any = {
        shipmentItem: { findUnique: jest.fn().mockResolvedValue({ id: 'si1', shipment: { status: 'READY', releaseStatus: 'RELEASED' } }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.deleteShipmentItem('si1', 'u1')).rejects.toThrow('已放行');
    });

    it('deleteShipment 发货单不存在抛 NotFoundException', async () => {
      const prisma: any = { shipment: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.deleteShipment('missing', 'u1')).rejects.toThrow(NotFoundException);
    });
  });
});
