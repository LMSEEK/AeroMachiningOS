import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { AlertNotificationService } from '../common/services/alert-notification.service';
import { PRODUCTION_ORDER_OPEN_STATUSES } from '../common/constants/status.constants';

// ─────────────────────────────────────────────
// 类型定义
// ─────────────────────────────────────────────

export interface ExplodedNode {
  level: number;
  sourceSalesOrderNo: string | null;
  rootProductId: string;
  rootProductCode: string;
  parentProductId: string;
  parentProductCode: string;
  componentType: 'MATERIAL' | 'SUB_ASSEMBLY';
  materialId?: string;
  childProductId?: string;
  code: string;
  name: string;
  unit: string;
  bomQtyPer: number;
  scrapRate: number;
  grossQty: number;
  needDate: string;
  actionDate: string;
  leadTimeDays: number;
}

export interface PurchaseRequirement {
  materialId: string;
  materialCode: string;
  materialName: string;
  specification?: string;
  unit: string;
  totalDemand: number;
  onHand: number;
  onOrder: number;
  safetyStock: number;
  shortage: number;
  suggestedOrderQty: number;
  moq: number;
  leadTimeDays: number;
  earliestNeedDate: string;
  suggestedOrderDate: string;
  urgency: 'OVERDUE' | 'URGENT' | 'NORMAL';
  dateBuckets: { date: string; qty: number }[];
  requiredBy: { salesOrderNo: string | null; rootProductCode: string; qty: number }[];
  suggestedSupplierId?: string;
  suggestedSupplierName?: string;
}

export interface PlannedProductionOrder {
  productId: string;
  productCode: string;
  productName: string;
  unit: string;
  level: number;
  grossQty: number;
  inMakeQty: number;
  netQty: number;
  needDate: string;
  suggestedStartDate: string;
  makeLeadTimeDays: number;
  parents: string[];
  sources: string[];
}

export interface FullMrpResult {
  runAt: string;
  asOfDate: string;
  totalSalesOrders: number;
  totalBomNodes: number;
  totalSubAssemblies: number;
  totalRawMaterials: number;
  totalShortages: number;
  totalShortageQty: number;
  purchaseRequirements: PurchaseRequirement[];
  plannedProductionOrders: PlannedProductionOrder[];
  explosionTree: ExplodedNode[];
}

export interface MrpResultItem {
  materialId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  totalDemand: number;
  onHand: number;
  onOrder: number;
  shortage: number;
  requiredBySalesOrders: { salesOrderNo: string; quantity: number; productCode: string }[];
  suggestedSupplierId?: string;
  suggestedSupplierName?: string;
}

export interface MrpRunResult {
  runAt: Date;
  totalProductsCalculated: number;
  totalMaterialsInBom: number;
  totalShortages: number;
  totalShortageQty: number;
  items: MrpResultItem[];
}

const OPEN_PO_EXCLUDE = ['RECEIVED', 'CANCELLED'];

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

@Injectable()
export class MrpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly alertNotification: AlertNotificationService,
  ) {}

  // ─────────────────────────────────────────────
  // 核心：递归多级 BOM 展开（含损耗率 + 提前期倒排）
  // ─────────────────────────────────────────────

  private async explodeBom(params: {
    productId: string;
    quantity: number;
    parentStartDate: Date;
    level: number;
    path: Set<string>;
    acc: ExplodedNode[];
    sourceSalesOrderNo: string | null;
    rootProductId: string;
    rootProductCode: string;
    parentProductId: string;
    parentProductCode: string;
  }): Promise<void> {
    const {
      productId,
      quantity,
      parentStartDate,
      level,
      path,
      acc,
      sourceSalesOrderNo,
      rootProductId,
      rootProductCode,
      parentProductId,
      parentProductCode,
    } = params;

    const bomRows = await this.prisma.productBOM.findMany({
      where: { productId },
      include: {
        material: true,
        childProduct: true,
      },
    });

    for (const row of bomRows) {
      const bomQtyPer = row.quantity.toNumber();
      const scrapRate = row.scrapRate.toNumber();
      const grossQty = round2(quantity * bomQtyPer * (1 + scrapRate));
      const offset = row.leadTimeOffset ?? 0;
      // 子件必须在父件开工前 offset 天到位
      const needDate = addDays(parentStartDate, -offset);

      if (row.componentType === 'MATERIAL' || !row.childProductId) {
        if (!row.materialId || !row.material) continue;
        const leadTimeDays = row.material.leadTimeDays ?? 0;
        acc.push({
          level,
          sourceSalesOrderNo,
          rootProductId,
          rootProductCode,
          parentProductId,
          parentProductCode,
          componentType: 'MATERIAL',
          materialId: row.materialId,
          code: row.material.code,
          name: row.material.name,
          unit: row.unit,
          bomQtyPer,
          scrapRate,
          grossQty,
          needDate: dayKey(needDate),
          actionDate: dayKey(addDays(needDate, -leadTimeDays)),
          leadTimeDays,
        });
        continue;
      }

      // 子装配件：继续递归
      const child = row.childProduct;
      if (path.has(child.id)) {
        throw new BadRequestException(
          `BOM 存在循环引用：${parentProductCode} → ${child.code}，请检查产品 ${child.code} 的 BOM 配置`,
        );
      }

      const leadTimeDays = child.makeLeadTimeDays ?? 0;
      acc.push({
        level,
        sourceSalesOrderNo,
        rootProductId,
        rootProductCode,
        parentProductId,
        parentProductCode,
        componentType: 'SUB_ASSEMBLY',
        childProductId: child.id,
        code: child.code,
        name: child.name,
        unit: row.unit,
        bomQtyPer,
        scrapRate,
        grossQty,
        needDate: dayKey(needDate),
        actionDate: dayKey(addDays(needDate, -leadTimeDays)),
        leadTimeDays,
      });

      const nextPath = new Set(path);
      nextPath.add(child.id);

      await this.explodeBom({
        productId: child.id,
        quantity: grossQty,
        parentStartDate: addDays(needDate, -leadTimeDays),
        level: level + 1,
        path: nextPath,
        acc,
        sourceSalesOrderNo,
        rootProductId,
        rootProductCode,
        parentProductId: child.id,
        parentProductCode: child.code,
      });
    }
  }

  // ─────────────────────────────────────────────
  // 库存 / 在途 / 在制 供应查询
  // ─────────────────────────────────────────────

  private async getMaterialSupply(materialIds: string[]) {
    if (materialIds.length === 0) {
      return { onHandMap: new Map(), onOrderMap: new Map() };
    }

    const lots = await this.prisma.materialLot.findMany({
      where: { materialId: { in: materialIds }, status: 'INSTOCK' },
    });

    const poItems = await this.prisma.purchaseOrderItem.findMany({
      where: {
        materialId: { in: materialIds },
        purchaseOrder: { status: { notIn: OPEN_PO_EXCLUDE } },
      },
      include: { purchaseOrder: true },
    });

    const onHandMap = new Map<string, number>();
    for (const lot of lots) {
      onHandMap.set(
        lot.materialId,
        (onHandMap.get(lot.materialId) || 0) + lot.quantity.toNumber(),
      );
    }

    const onOrderMap = new Map<string, number>();
    for (const item of poItems) {
      const remaining = Math.max(0, item.quantity.toNumber() - item.receivedQty.toNumber());
      onOrderMap.set(item.materialId, (onOrderMap.get(item.materialId) || 0) + remaining);
    }

    return { onHandMap, onOrderMap };
  }

  private async getInMakeSupply(productIds: string[]) {
    const map = new Map<string, number>();
    if (productIds.length === 0) return map;

    const pos = await this.prisma.productionOrder.findMany({
      where: {
        productId: { in: productIds },
        status: { in: PRODUCTION_ORDER_OPEN_STATUSES },
      },
    });

    for (const po of pos) {
      const qty = Math.max(0, po.plannedQty.toNumber() - po.actualQty.toNumber());
      map.set(po.productId!, (map.get(po.productId!) || 0) + qty);
    }
    return map;
  }

  private async getPreferredSupplierMap(materialIds: string[]) {
    const map = new Map<string, { id: string; name: string }>();
    if (materialIds.length === 0) return map;

    // 从历史已收货采购单推断常用供应商（JS 端去重，取最近一单）
    const items = await this.prisma.purchaseOrderItem.findMany({
      where: {
        materialId: { in: materialIds },
        purchaseOrder: { status: 'RECEIVED' },
      },
      include: { purchaseOrder: { include: { supplier: true } } },
      orderBy: { purchaseOrder: { createdAt: 'desc' } },
    });

    for (const item of items) {
      if (!map.has(item.materialId) && item.purchaseOrder?.supplier) {
        map.set(item.materialId, {
          id: item.purchaseOrder.supplierId,
          name: item.purchaseOrder.supplier.name,
        });
      }
    }
    return map;
  }

  private urgencyOf(suggestedOrderDate: string, asOf: Date): 'OVERDUE' | 'URGENT' | 'NORMAL' {
    const orderDay = new Date(suggestedOrderDate + 'T00:00:00Z');
    const diffDays = Math.ceil((orderDay.getTime() - asOf.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return 'OVERDUE';
    if (diffDays <= 3) return 'URGENT';
    return 'NORMAL';
  }

  // ─────────────────────────────────────────────
  // 完整 MRP：多级 BOM + 倒排排程 + 净需求
  // ─────────────────────────────────────────────

  async runFullMrp(userId: string): Promise<FullMrpResult> {
    const asOf = new Date();

    const openSalesOrders = await this.prisma.salesOrder.findMany({
      where: { status: { notIn: ['CLOSED', 'CANCELLED'] }, productId: { not: null } },
      include: { product: true },
      orderBy: { requiredDate: 'asc' },
    });

    const tree: ExplodedNode[] = [];

    for (const so of openSalesOrders) {
      if (!so.productId || !so.product) continue;
      const quantity = so.quantity.toNumber();
      if (quantity <= 0) continue;

      // 成品需求日 → 成品开工日（倒排）
      const needDate = so.requiredDate || so.deliveryDate || addDays(asOf, 30);
      const finishedStart = addDays(needDate, -(so.product.makeLeadTimeDays ?? 0));

      await this.explodeBom({
        productId: so.productId,
        quantity,
        parentStartDate: finishedStart,
        level: 1,
        path: new Set([so.productId]),
        acc: tree,
        sourceSalesOrderNo: so.orderNo,
        rootProductId: so.productId,
        rootProductCode: so.product.code,
        parentProductId: so.productId,
        parentProductCode: so.product.code,
      });
    }

    // ── 原材料净需求 ──
    const materialNodes = tree.filter((n) => n.componentType === 'MATERIAL');
    const materialIds = Array.from(new Set(materialNodes.map((n) => n.materialId!)));
    const materials = await this.prisma.material.findMany({
      where: { id: { in: materialIds } },
    });
    const materialMap = new Map(materials.map((m) => [m.id, m]));
    const { onHandMap, onOrderMap } = await this.getMaterialSupply(materialIds);
    const supplierMap = await this.getPreferredSupplierMap(materialIds);

    const matAgg = new Map<string, PurchaseRequirement>();

    for (const node of materialNodes) {
      const id = node.materialId!;
      const mat = materialMap.get(id);
      if (!mat) continue;

      let agg = matAgg.get(id);
      if (!agg) {
        agg = {
          materialId: id,
          materialCode: mat.code,
          materialName: mat.name,
          specification: mat.specification ?? undefined,
          unit: mat.unit,
          totalDemand: 0,
          onHand: round2(onHandMap.get(id) || 0),
          onOrder: round2(onOrderMap.get(id) || 0),
          safetyStock: mat.safetyStock.toNumber(),
          shortage: 0,
          suggestedOrderQty: 0,
          moq: mat.moq.toNumber(),
          leadTimeDays: mat.leadTimeDays,
          earliestNeedDate: node.needDate,
          suggestedOrderDate: node.actionDate,
          urgency: 'NORMAL',
          dateBuckets: [],
          requiredBy: [],
          suggestedSupplierId: undefined,
          suggestedSupplierName: undefined,
        };
        matAgg.set(id, agg);
      }

      agg.totalDemand = round2(agg.totalDemand + node.grossQty);
      if (node.needDate < agg.earliestNeedDate) {
        agg.earliestNeedDate = node.needDate;
        agg.suggestedOrderDate = node.actionDate;
      }

      const bucket = agg.dateBuckets.find((b) => b.date === node.needDate);
      if (bucket) bucket.qty = round2(bucket.qty + node.grossQty);
      else agg.dateBuckets.push({ date: node.needDate, qty: node.grossQty });

      if (!agg.requiredBy.some((r) => r.salesOrderNo === node.sourceSalesOrderNo && r.rootProductCode === node.rootProductCode)) {
        agg.requiredBy.push({
          salesOrderNo: node.sourceSalesOrderNo,
          rootProductCode: node.rootProductCode,
          qty: node.grossQty,
        });
      }
    }

    let totalShortages = 0;
    let totalShortageQty = 0;

    for (const agg of matAgg.values()) {
      agg.dateBuckets.sort((a, b) => (a.date < b.date ? -1 : 1));
      const shortage = Math.max(
        0,
        round2(agg.totalDemand + agg.safetyStock - agg.onHand - agg.onOrder),
      );
      agg.shortage = shortage;
      if (shortage > 0) {
        totalShortages++;
        totalShortageQty = round2(totalShortageQty + shortage);
        agg.suggestedOrderQty = agg.moq > 0 ? Math.max(shortage, agg.moq) : shortage;
        agg.urgency = this.urgencyOf(agg.suggestedOrderDate, asOf);
      }
      const supplier = supplierMap.get(agg.materialId);
      if (supplier) {
        agg.suggestedSupplierId = supplier.id;
        agg.suggestedSupplierName = supplier.name;
      }
    }

    const purchaseRequirements = Array.from(matAgg.values()).sort((a, b) => {
      if (a.shortage !== b.shortage) return b.shortage - a.shortage;
      return a.earliestNeedDate < b.earliestNeedDate ? -1 : 1;
    });

    // ── 子装配件计划订单（毛需求 - 在制）──
    const subNodes = tree.filter((n) => n.componentType === 'SUB_ASSEMBLY');
    const subProductIds = Array.from(new Set(subNodes.map((n) => n.childProductId!)));
    const inMakeMap = await this.getInMakeSupply(subProductIds);
    const subProducts = await this.prisma.product.findMany({
      where: { id: { in: subProductIds } },
    });
    const subProductMap = new Map(subProducts.map((p) => [p.id, p]));

    const subAgg = new Map<string, PlannedProductionOrder>();

    for (const node of subNodes) {
      const id = node.childProductId!;
      const key = `${id}@${node.needDate}`;
      let agg = subAgg.get(key);
      if (!agg) {
        const product = subProductMap.get(id);
        agg = {
          productId: id,
          productCode: node.code,
          productName: node.name,
          unit: node.unit,
          level: node.level,
          grossQty: 0,
          inMakeQty: 0,
          netQty: 0,
          needDate: node.needDate,
          suggestedStartDate: node.actionDate,
          makeLeadTimeDays: node.leadTimeDays,
          parents: [],
          sources: [],
        };
        subAgg.set(key, agg);
      }
      agg.grossQty = round2(agg.grossQty + node.grossQty);
      if (!agg.parents.includes(node.parentProductCode)) agg.parents.push(node.parentProductCode);
      if (node.sourceSalesOrderNo && !agg.sources.includes(node.sourceSalesOrderNo)) {
        agg.sources.push(node.sourceSalesOrderNo);
      }
    }

    for (const agg of subAgg.values()) {
      agg.inMakeQty = round2(inMakeMap.get(agg.productId) || 0);
      agg.netQty = Math.max(0, round2(agg.grossQty - agg.inMakeQty));
    }

    const plannedProductionOrders = Array.from(subAgg.values())
      .filter((p) => p.netQty > 0)
      .sort((a, b) => (a.suggestedStartDate < b.suggestedStartDate ? -1 : 1));

    await this.auditService.log(
      userId,
      'MRP_FULL_RUN',
      'MRP',
      'GLOBAL',
      null,
      {
        totalSalesOrders: openSalesOrders.length,
        totalBomNodes: tree.length,
        totalSubAssemblies: plannedProductionOrders.length,
        totalShortages,
        totalShortageQty,
      },
    );

    // ── 缺料自动告警（Webhook + 邮件双通道，未配置时 fail-open）──
    if (totalShortages > 0) {
      const topShortages = purchaseRequirements
        .filter((p) => p.shortage > 0)
        .slice(0, 5)
        .map((p) => `${p.materialCode} ${p.materialName} 缺${p.shortage}${p.unit}`)
        .join('；');
      await this.alertNotification.notify(
        'MATERIAL_SHORTAGE',
        `MRP 运算发现 ${totalShortages} 种物料缺料，总缺料 ${totalShortageQty}`,
        {
          totalShortages,
          totalShortageQty,
          top5: topShortages,
          runAt: asOf.toISOString(),
        },
      );
    }

    return {
      runAt: asOf.toISOString(),
      asOfDate: dayKey(asOf),
      totalSalesOrders: openSalesOrders.length,
      totalBomNodes: tree.length,
      totalSubAssemblies: plannedProductionOrders.length,
      totalRawMaterials: matAgg.size,
      totalShortages,
      totalShortageQty,
      purchaseRequirements,
      plannedProductionOrders,
      explosionTree: tree.sort((a, b) => (a.level - b.level) || (a.rootProductCode < b.rootProductCode ? -1 : 1)),
    };
  }

  // ─────────────────────────────────────────────
  // 单个产品 BOM 展开预览（报价/接单前模拟）
  // ─────────────────────────────────────────────

  async explodePreview(productId: string, quantity: number, requiredDate?: Date, userId?: string) {
    const product = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw new NotFoundException('产品不存在');
    if (quantity <= 0) throw new BadRequestException('数量必须大于 0');

    const asOf = new Date();
    const needDate = requiredDate || addDays(asOf, 30);
    const finishedStart = addDays(needDate, -(product.makeLeadTimeDays ?? 0));

    const tree: ExplodedNode[] = [];
    await this.explodeBom({
      productId,
      quantity,
      parentStartDate: finishedStart,
      level: 1,
      path: new Set([productId]),
      acc: tree,
      sourceSalesOrderNo: null,
      rootProductId: productId,
      rootProductCode: product.code,
      parentProductId: productId,
      parentProductCode: product.code,
    });

    const materialNodes = tree.filter((n) => n.componentType === 'MATERIAL');
    const materialIds = Array.from(new Set(materialNodes.map((n) => n.materialId!)));
    const { onHandMap, onOrderMap } = await this.getMaterialSupply(materialIds);

    const summary = new Map<string, { code: string; name: string; grossQty: number; onHand: number; onOrder: number; earliestNeedDate: string }>();
    for (const node of materialNodes) {
      const id = node.materialId!;
      const cur = summary.get(id) || {
        code: node.code,
        name: node.name,
        grossQty: 0,
        onHand: round2(onHandMap.get(id) || 0),
        onOrder: round2(onOrderMap.get(id) || 0),
        earliestNeedDate: node.needDate,
      };
      cur.grossQty = round2(cur.grossQty + node.grossQty);
      if (node.needDate < cur.earliestNeedDate) cur.earliestNeedDate = node.needDate;
      summary.set(id, cur);
    }

    if (userId) {
      await this.auditService.log(userId, 'MRP_EXPLODE_PREVIEW', 'MRP', productId, null, {
        quantity,
        requiredDate: dayKey(needDate),
        nodes: tree.length,
      });
    }

    return {
      rootProduct: {
        productId: product.id,
        code: product.code,
        name: product.name,
        quantity,
        procurementType: product.procurementType,
        makeLeadTimeDays: product.makeLeadTimeDays,
        needDate: dayKey(needDate),
        suggestedStartDate: dayKey(finishedStart),
      },
      materials: Array.from(summary.entries()).map(([materialId, v]) => ({ materialId, ...v })),
      subAssemblies: tree
        .filter((n) => n.componentType === 'SUB_ASSEMBLY')
        .map((n) => ({
          code: n.code,
          name: n.name,
          level: n.level,
          grossQty: n.grossQty,
          needDate: n.needDate,
          suggestedStartDate: n.actionDate,
          parent: n.parentProductCode,
        })),
      explosionTree: tree,
    };
  }

  // ─────────────────────────────────────────────
  // 兼容旧版：单层聚合 MRP（基于多级引擎汇总原材料）
  // ─────────────────────────────────────────────

  async calculateDemand(productId: string, quantity: number): Promise<Map<string, number>> {
    const preview = await this.explodePreview(productId, quantity);
    const map = new Map<string, number>();
    for (const m of preview.materials) {
      map.set(m.materialId, m.grossQty);
    }
    return map;
  }

  async runMrp(userId: string): Promise<MrpRunResult> {
    const full = await this.runFullMrp(userId);
    const items: MrpResultItem[] = full.purchaseRequirements.map((p) => ({
      materialId: p.materialId,
      materialCode: p.materialCode,
      materialName: p.materialName,
      unit: p.unit,
      totalDemand: p.totalDemand,
      onHand: p.onHand,
      onOrder: p.onOrder,
      shortage: Math.max(0, round2(p.totalDemand - p.onHand - p.onOrder)),
      requiredBySalesOrders: p.requiredBy
        .filter((r) => r.salesOrderNo)
        .map((r) => ({
          salesOrderNo: r.salesOrderNo!,
          quantity: r.qty,
          productCode: r.rootProductCode,
        })),
      suggestedSupplierId: p.suggestedSupplierId,
      suggestedSupplierName: p.suggestedSupplierName,
    }));

    return {
      runAt: new Date(full.runAt),
      totalProductsCalculated: full.totalSalesOrders,
      totalMaterialsInBom: full.totalRawMaterials,
      totalShortages: full.totalShortages,
      totalShortageQty: full.totalShortageQty,
      items,
    };
  }

  async generatePurchaseSuggestions(userId: string) {
    const full = await this.runFullMrp(userId);
    const suggestions = full.purchaseRequirements.filter((i) => i.shortage > 0);

    const groupedBySupplier = new Map<string, typeof suggestions>();
    for (const item of suggestions) {
      const key = item.suggestedSupplierId || 'NO_SUPPLIER';
      const list = groupedBySupplier.get(key) || [];
      list.push(item);
      groupedBySupplier.set(key, list);
    }

    return {
      runAt: full.runAt,
      asOfDate: full.asOfDate,
      totalShortages: full.totalShortages,
      totalShortageQty: full.totalShortageQty,
      purchaseSuggestions: Array.from(groupedBySupplier.entries()).map(([supplierId, items]) => ({
        supplierId,
        supplierName: items[0]?.suggestedSupplierName || '未指定供应商（需手动选择）',
        materials: items.map((i) => ({
          materialId: i.materialId,
          materialCode: i.materialCode,
          materialName: i.materialName,
          unit: i.unit,
          suggestedQty: i.suggestedOrderQty,
          urgency: i.urgency,
          earliestNeedDate: i.earliestNeedDate,
          suggestedOrderDate: i.suggestedOrderDate,
          leadTimeDays: i.leadTimeDays,
        })),
        totalItems: items.length,
      })),
    };
  }

  async getMaterialDemandBreakdown(materialId: string, userId: string) {
    const material = await this.prisma.material.findUnique({ where: { id: materialId } });
    if (!material) {
      throw new NotFoundException('材料不存在');
    }

    const result = await this.runFullMrp(userId);
    const item = result.purchaseRequirements.find((i) => i.materialId === materialId);

    return {
      material: {
        id: material.id,
        code: material.code,
        name: material.name,
        specification: material.specification,
        unit: material.unit,
        leadTimeDays: material.leadTimeDays,
        safetyStock: material.safetyStock.toNumber(),
        moq: material.moq.toNumber(),
      },
      ...item,
      runAt: result.runAt,
    };
  }
}
