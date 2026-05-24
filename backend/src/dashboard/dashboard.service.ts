import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const today = new Date();
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [
      customerCount,
      supplierCount,
      openRfqCount,
      pendingOrders,
      todayShipments,
      todayInspections,
      openNcrs,
      overdueOrders,
    ] = await Promise.all([
      this.prisma.customer.count({ where: { status: 'ACTIVE' } }),
      this.prisma.supplier.count({ where: { status: 'ACTIVE' } }),
      this.prisma.rfq.count({ where: { status: { in: ['CREATED', 'REVIEWING'] } } }),
      this.prisma.salesOrder.count({ where: { status: { in: ['CREATED', 'REVIEWING', 'APPROVED', 'PRODUCING'] } } }),
      this.prisma.shipment.count({ where: { status: 'SHIPPED', shippedAt: { gte: new Date(today.toDateString()) } } }),
      this.prisma.inspectionRecord.count({ where: { inspectedAt: { gte: new Date(today.toDateString()) } } }),
      this.prisma.nonconformance.count({ where: { status: { in: ['OPEN', 'PROCESSING'] } } }),
      this.prisma.salesOrder.count({ where: { status: { not: 'COMPLETED' }, requiredDate: { lt: today } } }),
    ]);

    return {
      customerCount,
      supplierCount,
      openRfqCount,
      pendingOrders,
      todayShipments,
      todayInspections,
      openNcrs,
      overdueOrders,
    };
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
