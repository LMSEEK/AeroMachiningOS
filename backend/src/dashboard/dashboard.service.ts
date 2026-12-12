import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  SALES_ORDER_OPEN_STATUSES,
  WORK_ORDER_ACTIVE_STATUSES,
  SHIPMENT_PENDING_STATUSES,
  PRODUCTION_ORDER_CLOSED_STATUSES,
  WORK_ORDER_STATUS,
} from '../common/constants/status.constants';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const today = new Date();

    const [
      customerCount,
      salesOrderCount,
      activeWorkOrders,
      pendingShipments,
      pendingInspections,
      productionOrderCount,
      overdueShipments,
    ] = await Promise.all([
      this.prisma.customer.count({ where: { status: 'ACTIVE' } }),
      this.prisma.salesOrder.count({ where: { status: { in: SALES_ORDER_OPEN_STATUSES } } }),
      this.prisma.workOrder.count({ where: { status: { in: WORK_ORDER_ACTIVE_STATUSES } } }),
      this.prisma.shipment.count({ where: { status: { in: SHIPMENT_PENDING_STATUSES } } }),
      this.prisma.inspectionRecord.count({ where: { result: 'PENDING' } }),
      this.prisma.productionOrder.count({ where: { status: { notIn: PRODUCTION_ORDER_CLOSED_STATUSES } } }),
      // 逾期发货：待发货状态 + 关联 SO 的 requiredDate < 今天
      this.prisma.shipment.count({
        where: {
          status: { in: SHIPMENT_PENDING_STATUSES },
          salesOrder: { requiredDate: { lt: today } },
        },
      }),
    ]);

    return {
      totalCustomers: customerCount,
      totalSalesOrders: salesOrderCount,
      totalProductionOrders: productionOrderCount,
      activeWorkOrders,
      pendingShipments,
      pendingInspections,
      overdueShipments,
    };
  }

  /** WorkOrder 按状态分组统计（用于 Dashboard 可视化） */
  async getWorkOrderBreakdown() {
    const counts = await this.prisma.workOrder.groupBy({
      by: ['status'],
      _count: { status: true },
    });
    // 补齐可能缺失的状态，保证前端能渲染完整分组
    const allStatuses = Object.values(WORK_ORDER_STATUS);
    const map: Record<string, number> = {};
    for (const row of counts) {
      map[row.status] = row._count.status || 0;
    }
    return allStatuses.map(s => ({ status: s, count: map[s] || 0 }));
  }

  async getProductionStats() {
    const today = new Date();
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

    const workOrders = await this.prisma.workOrder.findMany({
      where: { createdAt: { gte: monthStart } },
      include: { productionOrder: true },
    });

    const totalPlanned = workOrders.reduce((sum, wo) => sum + wo.plannedQty.toNumber(), 0);
    const totalCompleted = workOrders.reduce((sum, wo) => sum + wo.completedQty.toNumber(), 0);
    const totalGood = workOrders.reduce((sum, wo) => sum + wo.goodQty.toNumber(), 0);
    const totalDefect = workOrders.reduce((sum, wo) => sum + wo.defectQty.toNumber(), 0);

    const efficiency = totalPlanned > 0 ? ((totalCompleted / totalPlanned) * 100).toFixed(2) : '0';
    const yieldRate = totalCompleted > 0 ? ((totalGood / totalCompleted) * 100).toFixed(2) : '0';

    return {
      totalPlanned,
      totalCompleted,
      totalGood,
      totalDefect,
      efficiency,
      yieldRate,
      orderCount: workOrders.length,
    };
  }

  async getQualityStats() {
    const today = new Date();
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

    const inspections = await this.prisma.inspectionRecord.findMany({
      where: { inspectedAt: { gte: monthStart } },
    });

    const passedCount = inspections.filter(i => i.result === 'PASSED').length;
    const failedCount = inspections.filter(i => i.result === 'FAILED').length;
    const pendingCount = inspections.filter(i => i.result === 'PENDING').length;

    const passRate = inspections.length > 0
      ? ((passedCount / inspections.length) * 100).toFixed(2)
      : '0';

    const ncrs = await this.prisma.nonconformance.findMany({
      where: { createdAt: { gte: monthStart } },
    });

    return {
      totalInspections: inspections.length,
      passedCount,
      failedCount,
      pendingCount,
      passRate,
      ncrCount: ncrs.length,
    };
  }

  async getSalesStats() {
    const today = new Date();
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);

    const thisMonthOrders = await this.prisma.salesOrder.findMany({
      where: { createdAt: { gte: monthStart } },
    });

    const lastMonthOrders = await this.prisma.salesOrder.findMany({
      where: { createdAt: { gte: lastMonthStart, lte: lastMonthEnd } },
    });

    const thisMonthRevenue = thisMonthOrders.reduce((sum, so) => sum + Number(so.totalAmount), 0);
    const lastMonthRevenue = lastMonthOrders.reduce((sum, so) => sum + Number(so.totalAmount), 0);

    const growthRate = lastMonthRevenue > 0
      ? (((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100).toFixed(2)
      : '0';

    return {
      thisMonthOrders: thisMonthOrders.length,
      thisMonthRevenue: thisMonthRevenue.toFixed(2),
      lastMonthOrders: lastMonthOrders.length,
      lastMonthRevenue: lastMonthRevenue.toFixed(2),
      growthRate,
    };
  }

  async getInventoryStats() {
    const lots = await this.prisma.materialLot.findMany({});

    const totalQuantity = lots.reduce((sum, lot) => sum + Number(lot.quantity), 0);

    return {
      totalLots: lots.length,
      totalQuantity: totalQuantity.toFixed(2),
    };
  }

  async getRecentActivities(limit = 10) {
    const [recentOrders, recentShipments, recentInspections] = await Promise.all([
      this.prisma.salesOrder.findMany({
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: { customer: true },
      }),
      this.prisma.shipment.findMany({
        orderBy: { shippedAt: 'desc' },
        take: limit,
      }),
      this.prisma.inspectionRecord.findMany({
        orderBy: { inspectedAt: 'desc' },
        take: limit,
      }),
    ]);

    const activities = [
      ...recentOrders.map(order => ({
        type: 'SALES_ORDER',
        message: `销售订单 ${order.orderNo} 已创建`,
        time: order.createdAt,
        customer: order.customer?.name,
      })),
      ...recentShipments.map(shipment => ({
        type: 'SHIPMENT',
        message: `发货单 ${shipment.shipmentNo} 已创建`,
        time: shipment.shippedAt,
      })),
      ...recentInspections.map(inspection => ({
        type: 'INSPECTION',
        message: `检验 ${inspection.inspectionNo} ${inspection.result}`,
        time: inspection.inspectedAt,
        sourceType: inspection.sourceType,
      })),
    ];

    return activities.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()).slice(0, limit);
  }
}
