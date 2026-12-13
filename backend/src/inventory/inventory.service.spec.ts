import { BadRequestException, NotFoundException } from '@nestjs/common';
import { InventoryService } from './inventory.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = {
    generateLotNo: jest.fn().mockResolvedValue('M1-INT-0001'),
    generateTransactionNo: jest.fn().mockResolvedValue('TXN-OUT-0001'),
    generateStocktakeNo: jest.fn().mockResolvedValue('ST-0001'),
  };
  const svc = new InventoryService(prisma as any, auditService as any, numberingService as any);
  return { svc, auditService, numberingService };
}

describe('InventoryService', () => {
  describe('createLot', () => {
    it('物料不存在抛 NotFoundException', async () => {
      const prisma: any = { material: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.createLot({ materialId: 'm1', quantity: 10 }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('创建批次成功', async () => {
      const prisma: any = {
        material: { findUnique: jest.fn().mockResolvedValue({ id: 'm1', code: 'M1', unit: 'kg' }) },
        materialLot: { create: jest.fn().mockResolvedValue({ id: 'lot1' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.createLot({ materialId: 'm1', quantity: 10 }, 'u1');
      expect(result.id).toBe('lot1');
    });
  });

  describe('findLot / updateLot', () => {
    it('findLot 批次不存在抛 NotFoundException', async () => {
      const prisma: any = { materialLot: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findLot('missing')).rejects.toThrow(NotFoundException);
    });

    it('updateLot 批次不存在抛 NotFoundException', async () => {
      const prisma: any = { materialLot: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.updateLot('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('updateLot 成功', async () => {
      const prisma: any = {
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({ id: 'lot1', quantity: 10, status: 'INSTOCK', location: 'A1' }),
          update: jest.fn().mockResolvedValue({ id: 'lot1' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updateLot('lot1', { location: 'B1' }, 'u1');
      expect(prisma.materialLot.update).toHaveBeenCalled();
    });
  });

  describe('getInventorySummary', () => {
    it('汇总库存总量与物料统计', async () => {
      const prisma: any = {
        materialLot: {
          findMany: jest.fn().mockResolvedValue([{ id: 'lot1', quantity: 10 }]),
          groupBy: jest.fn().mockResolvedValue([{ materialId: 'm1', _sum: { quantity: 10 } }]),
        },
        material: { findUnique: jest.fn().mockResolvedValue({ id: 'm1', code: 'M1', name: '材料' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.getInventorySummary();
      expect(result.totalQuantity).toBe(10);
      expect(result.materialStats[0].materialCode).toBe('M1');
    });

    it('groupBy 的 quantity 为 null 时回退 0', async () => {
      const prisma: any = {
        materialLot: {
          findMany: jest.fn().mockResolvedValue([]),
          groupBy: jest.fn().mockResolvedValue([{ materialId: 'm1', _sum: { quantity: null } }]),
        },
        material: { findUnique: jest.fn().mockResolvedValue({ id: 'm1', code: 'M1', name: '材料' }) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.getInventorySummary();
      expect(result.materialStats[0].totalQuantity).toBe(0);
    });
  });

  describe('issueLot', () => {
    it('批次不存在抛 NotFoundException', async () => {
      const prisma: any = { materialLot: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.issueLot('missing', 1, undefined, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('非在库批次抛 BadRequestException', async () => {
      const prisma: any = { materialLot: { findUnique: jest.fn().mockResolvedValue({ id: 'lot1', status: 'HOLD' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.issueLot('lot1', 1, undefined, 'u1')).rejects.toThrow('仅本库中在库批次');
    });

    it('出库数量为 0 或负数抛 BadRequestException', async () => {
      const prisma: any = {
        materialLot: { findUnique: jest.fn().mockResolvedValue({ id: 'lot1', status: 'INSTOCK', quantity: 5 }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.issueLot('lot1', 0, undefined, 'u1')).rejects.toThrow('出库数量');
      await expect(svc.issueLot('lot1', -3, undefined, 'u1')).rejects.toThrow('出库数量');
    });

    it('出库数量超出库存抛 BadRequestException', async () => {
      const prisma: any = {
        materialLot: { findUnique: jest.fn().mockResolvedValue({ id: 'lot1', status: 'INSTOCK', quantity: 5 }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.issueLot('lot1', 10, undefined, 'u1')).rejects.toThrow('超出库存');
    });

    it('出库成功并写 OUT 流水', async () => {
      const prisma: any = {
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({ id: 'lot1', status: 'INSTOCK', quantity: 10, location: 'A1' }),
          update: jest.fn().mockResolvedValue({ id: 'lot1', quantity: 5 }),
        },
        inventoryTransaction: { create: jest.fn().mockResolvedValue({ id: 't1' }) },
        $transaction: jest.fn((ops: any[]) => Promise.all(ops)),
      };
      const { svc } = makeService(prisma);
      const result = await svc.issueLot('lot1', 5, undefined, 'u1');
      expect(result.transaction.id).toBe('t1');
      expect(prisma.materialLot.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ quantity: 5 }),
      }));
    });

    it('完全出库后批次置为 CONSUMED', async () => {
      const prisma: any = {
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({ id: 'lot1', status: 'INSTOCK', quantity: 3, location: 'A1' }),
          update: jest.fn().mockResolvedValue({ id: 'lot1', quantity: 0 }),
        },
        inventoryTransaction: { create: jest.fn().mockResolvedValue({ id: 't1' }) },
        $transaction: jest.fn((ops: any[]) => Promise.all(ops)),
      };
      const { svc } = makeService(prisma);
      await svc.issueLot('lot1', 3, undefined, 'u1');
      expect(prisma.materialLot.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'CONSUMED' }),
      }));
    });
  });

  describe('returnLot', () => {
    it('批次不存在抛 NotFoundException', async () => {
      const prisma: any = { materialLot: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.returnLot('missing', 1, undefined, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('退库数量非正抛 BadRequestException', async () => {
      const prisma: any = {
        materialLot: { findUnique: jest.fn().mockResolvedValue({ id: 'lot1', quantity: 5 }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.returnLot('lot1', 0, undefined, 'u1')).rejects.toThrow('退库数量');
    });

    it('退库成功', async () => {
      const prisma: any = {
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({ id: 'lot1', quantity: 5, location: 'A1' }),
          update: jest.fn().mockResolvedValue({ id: 'lot1', quantity: 8 }),
        },
        inventoryTransaction: { create: jest.fn().mockResolvedValue({ id: 't1' }) },
        $transaction: jest.fn((ops: any[]) => Promise.all(ops)),
      };
      const { svc } = makeService(prisma);
      const result = await svc.returnLot('lot1', 3, undefined, 'u1');
      expect(result.lot.quantity).toBe(8);
    });
  });

  describe('changeLotStatus', () => {
    it('无效目标状态抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.changeLotStatus('lot1', 'BAD', undefined, 'u1')).rejects.toThrow('目标状态');
    });

    it('批次不存在抛 NotFoundException', async () => {
      const prisma: any = { materialLot: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.changeLotStatus('lot1', 'HOLD', 'r', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('已消耗批次不能变更状态', async () => {
      const prisma: any = { materialLot: { findUnique: jest.fn().mockResolvedValue({ id: 'lot1', status: 'CONSUMED' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.changeLotStatus('lot1', 'HOLD', 'r', 'u1')).rejects.toThrow('已消耗');
    });

    it('冻结未填原因抛 BadRequestException', async () => {
      const prisma: any = { materialLot: { findUnique: jest.fn().mockResolvedValue({ id: 'lot1', status: 'INSTOCK' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.changeLotStatus('lot1', 'HOLD', undefined, 'u1')).rejects.toThrow('必须填写原因');
    });

    it('批次已处于目标状态抛 BadRequestException', async () => {
      const prisma: any = { materialLot: { findUnique: jest.fn().mockResolvedValue({ id: 'lot1', status: 'HOLD' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.changeLotStatus('lot1', 'HOLD', undefined, 'u1')).rejects.toThrow('已处于该状态');
    });

    it('变更状态成功', async () => {
      const prisma: any = {
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({ id: 'lot1', status: 'INSTOCK', location: 'A1' }),
          update: jest.fn().mockResolvedValue({ id: 'lot1', status: 'HOLD' }),
        },
        inventoryTransaction: { create: jest.fn().mockResolvedValue({ id: 't1' }) },
        $transaction: jest.fn((ops: any[]) => Promise.all(ops)),
      };
      const { svc } = makeService(prisma);
      await svc.changeLotStatus('lot1', 'HOLD', '质量问题', 'u1');
      expect(prisma.materialLot.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { status: 'HOLD' },
      }));
    });

    it('从 HOLD 变更到 INSTOCK 且 reason 为空时 notes 不带原因后缀', async () => {
      const prisma: any = {
        materialLot: {
          findUnique: jest.fn().mockResolvedValue({ id: 'lot1', status: 'HOLD', location: 'A1' }),
          update: jest.fn().mockResolvedValue({ id: 'lot1', status: 'INSTOCK' }),
        },
        inventoryTransaction: { create: jest.fn().mockResolvedValue({ id: 't1' }) },
        $transaction: jest.fn((ops: any[]) => Promise.all(ops)),
      };
      const { svc } = makeService(prisma);
      await svc.changeLotStatus('lot1', 'INSTOCK', undefined, 'u1');
      expect(prisma.inventoryTransaction.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ notes: '状态变更 HOLD -> INSTOCK' }),
      }));
    });
  });

  describe('createStocktake', () => {
    it('明细为空抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createStocktake([], undefined, 'u1')).rejects.toThrow('不能为空');
    });

    it('重复批次抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.createStocktake([
        { lotId: 'lot1', actualQty: 1 },
        { lotId: 'lot1', actualQty: 2 },
      ], undefined, 'u1')).rejects.toThrow('重复批次');
    });

    it('无效批次抛 NotFoundException', async () => {
      const prisma: any = {
        materialLot: { findMany: jest.fn().mockResolvedValue([{ id: 'lot1' }]) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.createStocktake([
        { lotId: 'lot1', actualQty: 1 },
        { lotId: 'lot2', actualQty: 2 },
      ], undefined, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('实盘数量为负抛 BadRequestException', async () => {
      const prisma: any = {
        materialLot: { findMany: jest.fn().mockResolvedValue([{ id: 'lot1', quantity: 1 }]) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.createStocktake([{ lotId: 'lot1', actualQty: -1 }], undefined, 'u1')).rejects.toThrow('实盘数量');
    });

    it('盘点成功并生成调整流水', async () => {
      const tx = {
        stocktake: {
          create: jest.fn().mockResolvedValue({ id: 'st1' }),
          findUnique: jest.fn().mockResolvedValue({
            id: 'st1', items: [{ id: 'si1', difference: 2 }],
          }),
        },
        stocktakeItem: { create: jest.fn().mockResolvedValue({}) },
        materialLot: { update: jest.fn().mockResolvedValue({}) },
        inventoryTransaction: { create: jest.fn().mockResolvedValue({}) },
      };
      const prisma: any = {
        materialLot: { findMany: jest.fn().mockResolvedValue([{ id: 'lot1', quantity: 3, location: 'A1', material: {} }]) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);

      const result = await svc.createStocktake([{ lotId: 'lot1', actualQty: 5 }], '盘点', 'u1');
      expect(result.id).toBe('st1');
      expect(tx.inventoryTransaction.create).toHaveBeenCalled();
    });
  });

  describe('findStocktakes / findStocktake', () => {
    it('findStocktake 不存在抛 NotFoundException', async () => {
      const prisma: any = { stocktake: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findStocktake('missing')).rejects.toThrow(NotFoundException);
    });

    it('findLots 按物料与状态过滤', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const prisma: any = { materialLot: { findMany } };
      const { svc } = makeService(prisma);
      await svc.findLots('m1', 'INSTOCK');
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { materialId: 'm1', status: 'INSTOCK' },
      }));
    });
  });

  describe('getInventoryTransactions', () => {
    it('同时按 lotId 和 type 过滤', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const prisma: any = { inventoryTransaction: { findMany } };
      const { svc } = makeService(prisma);
      await svc.getInventoryTransactions('lot1', 'OUT');
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { materialLotId: 'lot1', type: 'OUT' },
      }));
    });
  });

  describe('createStocktake 边界场景', () => {
    it('实盘数量归零后批次置为 CONSUMED', async () => {
      const tx = {
        stocktake: {
          create: jest.fn().mockResolvedValue({ id: 'st1' }),
          findUnique: jest.fn().mockResolvedValue({
            id: 'st1', items: [{ id: 'si1', difference: -3 }],
          }),
        },
        stocktakeItem: { create: jest.fn().mockResolvedValue({}) },
        materialLot: { update: jest.fn().mockResolvedValue({}) },
        inventoryTransaction: { create: jest.fn().mockResolvedValue({}) },
      };
      const prisma: any = {
        materialLot: { findMany: jest.fn().mockResolvedValue([{ id: 'lot1', quantity: 3, location: 'A1', material: {} }]) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);
      await svc.createStocktake([{ lotId: 'lot1', actualQty: 0 }], '盘点归零', 'u1');
      expect(tx.materialLot.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'CONSUMED' }),
      }));
    });

    it('stocktake.findUnique 返回 items=null 时 differences 走空数组分支', async () => {
      const tx = {
        stocktake: {
          create: jest.fn().mockResolvedValue({ id: 'st1' }),
          findUnique: jest.fn().mockResolvedValue({ id: 'st1', items: null }),
        },
        stocktakeItem: { create: jest.fn().mockResolvedValue({}) },
        materialLot: { update: jest.fn().mockResolvedValue({}) },
        inventoryTransaction: { create: jest.fn().mockResolvedValue({}) },
      };
      const prisma: any = {
        materialLot: { findMany: jest.fn().mockResolvedValue([{ id: 'lot1', quantity: 5, location: 'A1', material: {} }]) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc, auditService } = makeService(prisma);
      const result = await svc.createStocktake([{ lotId: 'lot1', actualQty: 5 }], null, 'u1');
      expect(result.id).toBe('st1');
      // auditService.log 应该被调用，differenceCount 为 0
      expect(auditService.log).toHaveBeenCalledWith(
        'u1', 'STOCKTAKE_CONFIRM', 'Stocktake', 'st1', null,
        expect.objectContaining({ differenceCount: 0 }),
      );
    });

    it('事务中途 stocktakeItem.create 抛异常时，后续写操作不被执行（回滚语义）', async () => {
      // 测试目的：验证 createStocktake 在事务内某步失败时，
      // service 能正确传播异常，且事务内后续的 tx 操作不会被调用。
      // 注意：Prisma mock 环境无法真正回滚已执行的数据库写入，
      // 但可验证"代码不会在异常后继续执行后续写操作"——
      // 在真实 PostgreSQL 事务里会自动回滚前面的写入。
      const tx = {
        stocktake: {
          create: jest.fn().mockResolvedValue({ id: 'st1' }),
          findUnique: jest.fn(), // 事务中途失败，这步不应该执行
        },
        // 第二步抛异常：库存批次明细创建失败
        stocktakeItem: { create: jest.fn().mockRejectedValue(new Error('DB constraint: duplicate key')) },
        materialLot: { update: jest.fn() }, // 不应该执行
        inventoryTransaction: { create: jest.fn() }, // 不应该执行
      };
      const prisma: any = {
        materialLot: { findMany: jest.fn().mockResolvedValue([{ id: 'lot1', quantity: 5, location: 'A1', material: {} }]) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
      };
      const { svc } = makeService(prisma);

      await expect(
        svc.createStocktake([{ lotId: 'lot1', actualQty: 3 }], '盘点中途回滚测试', 'u1'),
      ).rejects.toThrow('DB constraint');

      // stocktake.create 虽然被调用了，但真实 DB 事务会回滚
      expect(tx.stocktake.create).toHaveBeenCalled();
      // 关键：失败后后续写操作不应该被调用
      expect(tx.materialLot.update).not.toHaveBeenCalled();
      expect(tx.inventoryTransaction.create).not.toHaveBeenCalled();
      expect(tx.stocktake.findUnique).not.toHaveBeenCalled();
    });
  });
});
