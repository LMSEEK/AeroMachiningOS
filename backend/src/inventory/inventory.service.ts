import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreateMaterialLotDto {
  materialId: string;
  quantity: number;
  unit?: string;
  location?: string;
}

export interface UpdateMaterialLotDto {
  quantity?: number;
  status?: string;
  location?: string;
}

export interface StocktakeItemDto {
  lotId: string;
  actualQty: number;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async createLot(dto: CreateMaterialLotDto, userId: string) {
    const material = await this.prisma.material.findUnique({ where: { id: dto.materialId } });
    if (!material) {
      throw new NotFoundException('物料不存在');
    }

    const lotNo = await this.numberingService.generateLotNo(material.code, 'INTERNAL');

    const lot = await this.prisma.materialLot.create({
      data: {
        lotNo,
        materialId: dto.materialId,
        quantity: dto.quantity,
        unit: dto.unit || material.unit,
        location: dto.location || 'DEFAULT',
        status: 'INSTOCK',
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_MATERIAL_LOT',
      'MaterialLot',
      lot.id,
      null,
      { lotNo, ...dto },
    );

    return lot;
  }

  async findLots(
    materialId?: string,
    status?: string,
    suspiciousStr?: string,
    dfarsStr?: string,
  ) {
    const where: any = {};
    if (materialId) where.materialId = materialId;
    if (status) where.status = status;
    // 假冒件嫌疑筛选：'true' → 有嫌疑，'false' → 已排除，其他值或不传 → 不过滤
    if (suspiciousStr === 'true') where.suspicious = true;
    else if (suspiciousStr === 'false') where.suspicious = false;
    // DFARS 特殊金属筛选
    if (dfarsStr === 'true') where.dfarsApplicable = true;
    else if (dfarsStr === 'false') where.dfarsApplicable = false;

    return this.prisma.materialLot.findMany({
      where,
      include: { material: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findLot(id: string) {
    const lot = await this.prisma.materialLot.findUnique({
      where: { id },
      include: {
        material: true,
        certificates: { orderBy: { createdAt: 'desc' } },
        suspiciousReports: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!lot) {
      throw new NotFoundException('批次不存在');
    }
    return lot;
  }

  async updateLot(id: string, dto: UpdateMaterialLotDto, userId: string) {
    const lot = await this.prisma.materialLot.findUnique({ where: { id } });
    if (!lot) {
      throw new NotFoundException('批次不存在');
    }

    const oldValue = {
      quantity: lot.quantity,
      status: lot.status,
      location: lot.location,
    };

    const updated = await this.prisma.materialLot.update({
      where: { id },
      data: dto,
    });

    await this.auditService.log(
      userId,
      'UPDATE_MATERIAL_LOT',
      'MaterialLot',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async getInventorySummary() {
    const lots = await this.prisma.materialLot.findMany({
      where: { status: 'INSTOCK' },
      include: { material: true },
    });

    const summary = lots.reduce(
      (acc, lot) => {
        acc.totalQuantity += Number(lot.quantity);
        return acc;
      },
      { totalQuantity: 0 },
    );

    const materialStats = await this.prisma.materialLot.groupBy({
      by: ['materialId'],
      _sum: { quantity: true },
      where: { status: 'INSTOCK' },
    });

    const enrichedStats = await Promise.all(
      materialStats.map(async (stat) => {
        const material = await this.prisma.material.findUnique({ where: { id: stat.materialId } });
        return {
          materialId: stat.materialId,
          materialCode: material?.code,
          materialName: material?.name,
          totalQuantity: stat._sum.quantity || 0,
        };
      }),
    );

    return {
      totalQuantity: summary.totalQuantity,
      materialStats: enrichedStats,
    };
  }

  /**
   * 生产领料出库：扣减批次数量并写 OUT 流水；数量归零时批次置为 CONSUMED。
   */
  async issueLot(id: string, quantity: number, notes: string | undefined, userId: string) {
    const lot = await this.prisma.materialLot.findUnique({ where: { id } });
    if (!lot) {
      throw new NotFoundException('批次不存在');
    }
    if (lot.status !== 'INSTOCK') {
      throw new BadRequestException('仅本库中在库批次可以出库');
    }
    const qty = Number(quantity);
    if (!qty || qty <= 0) {
      throw new BadRequestException('出库数量必须大于 0');
    }
    const current = Number(lot.quantity);
    if (qty > current + 1e-6) {
      throw new BadRequestException(`出库数量超出库存，当前可用 ${current}`);
    }

    const transactionNo = await this.numberingService.generateTransactionNo('OUT');
    const remaining = Number((current - qty).toFixed(4));

    const [updated, transaction] = await this.prisma.$transaction([
      this.prisma.materialLot.update({
        where: { id },
        data: {
          quantity: remaining,
          status: remaining <= 1e-6 ? 'CONSUMED' : 'INSTOCK',
        },
      }),
      this.prisma.inventoryTransaction.create({
        data: {
          transactionNo,
          type: 'OUT',
          materialLotId: id,
          quantity: -qty,
          location: lot.location,
          notes: notes || '生产领料出库',
        },
      }),
    ]);

    await this.auditService.log(
      userId,
      'ISSUE_MATERIAL_LOT',
      'MaterialLot',
      id,
      { quantity: current },
      { quantity: remaining, issuedQty: qty, transactionNo },
    );

    return { lot: updated, transaction };
  }

  /**
   * 生产退料：批次数量回增并写 RETURN 流水，状态恢复为 INSTOCK。
   */
  async returnLot(id: string, quantity: number, notes: string | undefined, userId: string) {
    const lot = await this.prisma.materialLot.findUnique({ where: { id } });
    if (!lot) {
      throw new NotFoundException('批次不存在');
    }
    const qty = Number(quantity);
    if (!qty || qty <= 0) {
      throw new BadRequestException('退库数量必须大于 0');
    }

    const transactionNo = await this.numberingService.generateTransactionNo('RETURN');
    const restored = Number((Number(lot.quantity) + qty).toFixed(4));

    const [updated, transaction] = await this.prisma.$transaction([
      this.prisma.materialLot.update({
        where: { id },
        data: { quantity: restored, status: 'INSTOCK' },
      }),
      this.prisma.inventoryTransaction.create({
        data: {
          transactionNo,
          type: 'RETURN',
          materialLotId: id,
          quantity: qty,
          location: lot.location,
          notes: notes || '生产退料入库',
        },
      }),
    ]);

    await this.auditService.log(
      userId,
      'RETURN_MATERIAL_LOT',
      'MaterialLot',
      id,
      { quantity: lot.quantity },
      { quantity: restored, returnedQty: qty, transactionNo },
    );

    return { lot: updated, transaction };
  }

  /**
   * 批次状态变更：支持在库/冻结(HOLD)/隔离(QUARANTINE)之间流转。
   * 冻结与隔离批次不可领料出库或绑定工单，需先放行回 INSTOCK。
   */
  async changeLotStatus(id: string, status: string, reason: string | undefined, userId: string) {
    const allowed = ['INSTOCK', 'HOLD', 'QUARANTINE'];
    if (!allowed.includes(status)) {
      throw new BadRequestException('目标状态仅支持 INSTOCK / HOLD / QUARANTINE');
    }

    const lot = await this.prisma.materialLot.findUnique({ where: { id } });
    if (!lot) {
      throw new NotFoundException('批次不存在');
    }
    if (lot.status === 'CONSUMED') {
      throw new BadRequestException('已消耗完毕的批次不能变更状态');
    }
    if (lot.status === status) {
      throw new BadRequestException('批次已处于该状态');
    }
    const trimmedReason = (reason || '').trim();
    if (status !== 'INSTOCK' && !trimmedReason) {
      throw new BadRequestException('冻结或隔离批次必须填写原因');
    }

    const transactionNo = await this.numberingService.generateTransactionNo('STATUS');
    const [updated, transaction] = await this.prisma.$transaction([
      this.prisma.materialLot.update({ where: { id }, data: { status } }),
      this.prisma.inventoryTransaction.create({
        data: {
          transactionNo,
          type: 'STATUS_CHANGE',
          materialLotId: id,
          quantity: 0,
          location: lot.location,
          notes: `状态变更 ${lot.status} -> ${status}${trimmedReason ? `：${trimmedReason}` : ''}`,
        },
      }),
    ]);

    await this.auditService.log(
      userId,
      'CHANGE_MATERIAL_LOT_STATUS',
      'MaterialLot',
      id,
      { status: lot.status },
      { status, reason: trimmedReason, transactionNo },
    );

    return { lot: updated, transaction };
  }

  async getInventoryTransactions(lotId?: string, type?: string) {
    const where: any = {};
    if (lotId) where.materialLotId = lotId;
    if (type) where.type = type;

    return this.prisma.inventoryTransaction.findMany({
      where,
      include: { materialLot: { include: { material: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * 库存盘点：按实盘数量调整批次库存并写 ADJUST 流水。
   * 数量归零的批次置为 CONSUMED，重新盘盈的批次恢复 INSTOCK。
   */
  async createStocktake(items: StocktakeItemDto[], remarks: string | undefined, userId: string) {
    if (!items || items.length === 0) {
      throw new BadRequestException('盘点明细不能为空');
    }

    const lotIds = items.map((item) => item.lotId);
    if (new Set(lotIds).size !== lotIds.length) {
      throw new BadRequestException('盘点明细中存在重复批次');
    }

    const lots = await this.prisma.materialLot.findMany({
      where: { id: { in: lotIds } },
      include: { material: true },
    });
    if (lots.length !== lotIds.length) {
      throw new NotFoundException('存在无效的库存批次，请刷新后重试');
    }
    const lotMap = new Map(lots.map((lot) => [lot.id, lot]));

    for (const item of items) {
      const actualQty = Number(item.actualQty);
      if (!Number.isFinite(actualQty) || actualQty < 0) {
        throw new BadRequestException('实盘数量必须为不小于 0 的数字');
      }
    }

    const stocktakeNo = await this.numberingService.generateStocktakeNo();

    // 事务内不能调用计数型单号生成，需在事务外预生成流水号
    const transactionNos: string[] = [];
    for (let i = 0; i < items.length; i++) {
      transactionNos.push(await this.numberingService.generateTransactionNo('ADJUST', i));
    }

    const stocktake = await this.prisma.$transaction(async (tx) => {
      const created = await tx.stocktake.create({
        data: { stocktakeNo, status: 'CONFIRMED', remarks },
      });

      for (let i = 0; i < items.length; i++) {
        const lot = lotMap.get(items[i].lotId)!;
        const systemQty = Number(lot.quantity);
        const actualQty = Number(items[i].actualQty);
        const difference = Number((actualQty - systemQty).toFixed(4));

        await tx.stocktakeItem.create({
          data: {
            stocktakeId: created.id,
            materialLotId: lot.id,
            systemQty,
            actualQty,
            difference,
          },
        });

        await tx.materialLot.update({
          where: { id: lot.id },
          data: {
            quantity: actualQty,
            status: actualQty <= 1e-6 ? 'CONSUMED' : 'INSTOCK',
          },
        });

        if (difference !== 0) {
          await tx.inventoryTransaction.create({
            data: {
              transactionNo: transactionNos[i],
              type: 'ADJUST',
              materialLotId: lot.id,
              quantity: difference,
              location: lot.location,
              notes: `库存盘点调整 ${stocktakeNo}`,
            },
          });
        }
      }

      return tx.stocktake.findUnique({
        where: { id: created.id },
        include: {
          items: { include: { materialLot: { include: { material: true } } } },
        },
      });
    });

    const differences = (stocktake?.items || []).filter((item) => Number(item.difference) !== 0);
    await this.auditService.log(
      userId,
      'STOCKTAKE_CONFIRM',
      'Stocktake',
      stocktake!.id,
      null,
      {
        stocktakeNo,
        itemCount: items.length,
        differenceCount: differences.length,
      },
    );

    return stocktake;
  }

  async findStocktakes() {
    return this.prisma.stocktake.findMany({
      include: {
        items: { include: { materialLot: { include: { material: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findStocktake(id: string) {
    const stocktake = await this.prisma.stocktake.findUnique({
      where: { id },
      include: {
        items: { include: { materialLot: { include: { material: true } } } },
      },
    });
    if (!stocktake) {
      throw new NotFoundException('盘点单不存在');
    }
    return stocktake;
  }
}