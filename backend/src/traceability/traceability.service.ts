import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** 工单追溯需要携带的关联数据 */
const WORK_ORDER_INCLUDE = {
  product: true,
  materialLot: { include: { material: true } },
  salesOrder: { include: { customer: true } },
  productionOrder: true,
  equipment: true,
  employee: true,
  lotConsumptions: {
    include: { materialLot: { include: { material: true } } },
    orderBy: { consumedAt: 'desc' as const },
  },
};

/**
 * 批次追溯：炉批号正向追溯 + 销售订单/工单反向追溯
 */
@Injectable()
export class TraceabilityService {
  constructor(private readonly prisma: PrismaService) {}

  /** 统一检索：自动识别批次号、炉批号、工单号、销售订单号 */
  async search(keyword: string) {
    const kw = (keyword || '').trim();
    if (!kw) {
      throw new BadRequestException('请输入追溯关键字');
    }

    const unit = await this.prisma.productUnit.findUnique({ where: { serialNo: kw } });
    if (unit) {
      return this.traceBySerial(kw);
    }

    const lot = await this.prisma.materialLot.findUnique({ where: { lotNo: kw } });
    if (lot) {
      return this.buildLotTrace('LOT_NO', kw, [lot.id]);
    }

    const heatLots = await this.prisma.materialLot.findMany({
      where: { heatNo: { contains: kw } },
    });
    if (heatLots.length > 0) {
      return this.buildLotTrace('HEAT_NO', kw, heatLots.map((l) => l.id));
    }

    const workOrder = await this.prisma.workOrder.findUnique({
      where: { workOrderNo: kw },
    });
    if (workOrder) {
      return this.buildWorkOrderTrace('WORK_ORDER', kw, [workOrder.id]);
    }

    const salesOrder = await this.prisma.salesOrder.findUnique({
      where: { orderNo: kw },
    });
    if (salesOrder) {
      return this.buildSalesOrderTrace('SALES_ORDER', kw, [salesOrder.id]);
    }

    throw new NotFoundException('未找到匹配的批次、炉批号、工单或销售订单');
  }

  /** 按批次号追溯 */
  async traceByLot(lotNo: string) {
    const lot = await this.prisma.materialLot.findUnique({ where: { lotNo } });
    if (!lot) {
      throw new NotFoundException('批次不存在');
    }
    return this.buildLotTrace('LOT_NO', lotNo, [lot.id]);
  }

  /** 按炉批号追溯（正向：材料 → 工单 → 订单 → 客户/发货） */
  async traceByHeat(heatNo: string) {
    const kw = (heatNo || '').trim();
    if (!kw) {
      throw new BadRequestException('请输入炉批号');
    }
    const lots = await this.prisma.materialLot.findMany({
      where: { heatNo: { contains: kw } },
    });
    if (lots.length === 0) {
      throw new NotFoundException('未找到该炉批号对应的材料批次');
    }
    return this.buildLotTrace('HEAT_NO', kw, lots.map((l) => l.id));
  }

  /** 按工单号追溯 */
  async traceByWorkOrder(workOrderNo: string) {
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { workOrderNo },
    });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    return this.buildWorkOrderTrace('WORK_ORDER', workOrderNo, [workOrder.id]);
  }

  /** 按销售订单号追溯（反向：订单 → 工单 → 材料批次/炉批号） */
  async traceBySalesOrder(orderNo: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({
      where: { orderNo },
    });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }
    return this.buildSalesOrderTrace('SALES_ORDER', orderNo, [salesOrder.id]);
  }

  /** 按单件序列号追溯（SN → 工单 → 材料批次/检验/外协/发货/CoC） */
  async traceBySerial(serialNo: string) {
    const kw = (serialNo || '').trim();
    if (!kw) {
      throw new BadRequestException('请输入产品序列号');
    }
    const unit = await this.prisma.productUnit.findUnique({ where: { serialNo: kw } });
    if (!unit) {
      throw new NotFoundException('未找到该产品序列号');
    }

    const trace = unit.workOrderId
      ? await this.buildWorkOrderTrace('SERIAL_NO', kw, [unit.workOrderId])
      : {
          query: { keyword: kw, matchedBy: 'SERIAL_NO' },
          summary: {
            lotCount: 0,
            workOrderCount: 0,
            productionOrderCount: 0,
            salesOrderCount: 0,
            inspectionCount: 0,
            nonconformanceCount: 0,
            shipmentCount: 0,
            invoiceCount: 0,
            outsourcingCount: 0,
            consumptionCount: 0,
            shipmentItemCount: 0,
          },
          lots: [],
          workOrders: [],
          productionOrders: [],
          salesOrders: [],
          inspections: [],
          nonconformances: [],
          shipments: [],
          invoices: [],
          outsourcingOrders: [],
          lotConsumptions: [],
          shipmentItems: [],
        };

    const [product, shipmentItem] = await Promise.all([
      this.prisma.product.findUnique({ where: { id: unit.productId } }),
      unit.shipmentItemId
        ? this.prisma.shipmentItem.findUnique({
            where: { id: unit.shipmentItemId },
            include: {
              shipment: {
                include: {
                  documents: true,
                  salesOrder: { include: { customer: true } },
                },
              },
              workOrder: true,
            },
          })
        : Promise.resolve(null),
    ]);

    return {
      ...trace,
      query: { keyword: kw, matchedBy: 'SERIAL_NO' },
      unit: {
        ...unit,
        product,
      },
      shipmentItem,
      shipment: shipmentItem?.shipment || null,
      cocNo: shipmentItem?.shipment?.cocNo || null,
      documents: shipmentItem?.shipment?.documents || [],
    };
  }

  /**
   * 序列号全链路时间轴可视化
   * 输入 SN，输出按时间排序的事件数组：
   * 原材料入库 → IQC 放行 → 工单开工 → 工序检验 → 完工 → 发货 → 开票
   */
  async getTimeline(serialNo: string) {
    const kw = (serialNo || '').trim();
    if (!kw) {
      throw new BadRequestException('请输入产品序列号');
    }

    const unit = await this.prisma.productUnit.findUnique({
      where: { serialNo: kw },
      include: {
        product: true,
        workOrder: { include: { salesOrder: { include: { customer: true } }, materialLot: { include: { material: true } } } },
        shipmentItem: { include: { shipment: { include: { salesOrder: { include: { customer: true } } } } } },
      },
    });
    if (!unit) {
      throw new NotFoundException('未找到该产品序列号');
    }

    const lot = unit.workOrder?.materialLot;

    const events: Array<{
      time: string;
      type: string;
      title: string;
      description: string;
      status: 'completed' | 'current' | 'pending';
    }> = [];

    // 1. 原材料入库
    if (lot) {
      events.push({
        time: lot.createdAt.toISOString(),
        type: 'MATERIAL_INBOUND',
        title: `原材料入库: ${lot.material?.name || lot.materialId}`,
        description: `批次 ${lot.lotNo} / 炉批号 ${lot.heatNo || '无'} / 数量 ${lot.quantity} ${lot.unit}`,
        status: 'completed',
      });
    }

    // 2. IQC 放行
    if (lot?.releasedAt) {
      events.push({
        time: lot.releasedAt.toISOString(),
        type: 'IQC_RELEASED',
        title: 'IQC 检验放行',
        description: lot.urgentReleased ? '紧急放行' : '正常放行',
        status: 'completed',
      });
    }

    // 3. 工单开工
    if (unit.workOrder) {
      events.push({
        time: unit.workOrder.createdAt.toISOString(),
        type: 'WORK_ORDER_CREATED',
        title: `工单创建: ${unit.workOrder.workOrderNo}`,
        description: `产品 ${unit.workOrder.productId} / 状态 ${unit.workOrder.status}`,
        status: unit.workOrder.status === 'CLOSED' || unit.workOrder.status === 'COMPLETED' ? 'completed' : 'current',
      });
    }

    // 4. 工序检验（取最新一条）
    if (unit.workOrderId) {
      const inspections = await this.prisma.inspectionRecord.findMany({
        where: { workOrderId: unit.workOrderId },
        orderBy: { inspectedAt: 'desc' },
        take: 5,
      });
      for (const insp of inspections) {
        events.push({
          time: (insp.inspectedAt || insp.createdAt).toISOString(),
          type: 'INSPECTION',
          title: `工序检验: ${insp.inspectionType}`,
          description: `结果 ${insp.result} / 检验员 ${(insp as any).inspectedBy || '未记录'}`,
          status: insp.result === 'PASS' || insp.result === 'ACCEPTED' ? 'completed' : 'current',
        });
      }
    }

    // 5. 完工
    if (unit.completedAt) {
      events.push({
        time: unit.completedAt.toISOString(),
        type: 'COMPLETED',
        title: '产品完工',
        description: `序列号 ${unit.serialNo} / 状态 ${unit.status}`,
        status: 'completed',
      });
    }

    // 6. 发货
    if (unit.shipmentItem?.shipment) {
      const ship = unit.shipmentItem.shipment;
      events.push({
        time: (ship.shippedAt || ship.createdAt).toISOString(),
        type: 'SHIPPED',
        title: `发货: ${(ship as any).shipmentNo || ship.id}`,
        description: `客户 ${ship.salesOrder?.customer?.name || '未知'} / CoC ${(ship as any).cocNo || '无'}`,
        status: 'completed',
      });
    }

    // 7. 当前状态
    const statusMap: Record<string, string> = {
      IN_PROCESS: '在制',
      COMPLETED: '已完工',
      SHIPPED: '已发货',
      SCRAPPED: '已报废',
    };
    events.push({
      time: unit.updatedAt.toISOString(),
      type: 'CURRENT_STATUS',
      title: `当前状态: ${statusMap[unit.status] || unit.status}`,
      description: `产品 ${unit.product?.name || unit.productId} / 序列号 ${unit.serialNo}`,
      status: 'current',
    });

    // 按时间升序排列
    events.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());

    return {
      serialNo: unit.serialNo,
      product: unit.product?.name || unit.productId,
      status: unit.status,
      events,
    };
  }

  private async buildLotTrace(matchedBy: string, keyword: string, lotIds: string[]) {
    const lots = await this.prisma.materialLot.findMany({
      where: { id: { in: lotIds } },
      include: { material: true },
      orderBy: { lotNo: 'asc' },
    });

    const workOrders = await this.prisma.workOrder.findMany({
      where: {
        OR: [
          { materialLotId: { in: lotIds } },
          { lotConsumptions: { some: { materialLotId: { in: lotIds } } } },
        ],
      },
      include: WORK_ORDER_INCLUDE,
      orderBy: { workOrderNo: 'asc' },
    });

    return this.compose(matchedBy, keyword, lots, workOrders, []);
  }

  private async buildWorkOrderTrace(
    matchedBy: string,
    keyword: string,
    workOrderIds: string[],
  ) {
    const workOrders = await this.prisma.workOrder.findMany({
      where: { id: { in: workOrderIds } },
      include: WORK_ORDER_INCLUDE,
      orderBy: { workOrderNo: 'asc' },
    });

    const lotIds = workOrders
      .flatMap((w) => [
        w.materialLotId,
        ...(w.lotConsumptions || []).map((item: any) => item.materialLotId),
      ])
      .filter((id): id is string => !!id);
    const uniqueLotIds = Array.from(new Set(lotIds));
    const lots = uniqueLotIds.length
      ? await this.prisma.materialLot.findMany({
          where: { id: { in: uniqueLotIds } },
          include: { material: true },
          orderBy: { lotNo: 'asc' },
        })
      : [];

    return this.compose(matchedBy, keyword, lots, workOrders, []);
  }

  private async buildSalesOrderTrace(
    matchedBy: string,
    keyword: string,
    salesOrderIds: string[],
  ) {
    const workOrders = await this.prisma.workOrder.findMany({
      where: { salesOrderId: { in: salesOrderIds } },
      include: WORK_ORDER_INCLUDE,
      orderBy: { workOrderNo: 'asc' },
    });

    const lotIds = workOrders
      .flatMap((w) => [
        w.materialLotId,
        ...(w.lotConsumptions || []).map((item: any) => item.materialLotId),
      ])
      .filter((id): id is string => !!id);
    const uniqueLotIds = Array.from(new Set(lotIds));
    const lots = uniqueLotIds.length
      ? await this.prisma.materialLot.findMany({
          where: { id: { in: uniqueLotIds } },
          include: { material: true },
          orderBy: { lotNo: 'asc' },
        })
      : [];

    return this.compose(matchedBy, keyword, lots, workOrders, salesOrderIds);
  }

  /** 汇总追溯链路上的全部实体 */
  private async compose(
    matchedBy: string,
    keyword: string,
    lots: any[],
    workOrders: any[],
    seedSalesOrderIds: string[],
  ) {
    const workOrderIds = workOrders.map((w) => w.id);
    const salesOrderIds = Array.from(
      new Set([
        ...workOrders.map((w) => w.salesOrderId).filter((id): id is string => !!id),
        ...seedSalesOrderIds,
      ]),
    );
    const productionOrderIds = Array.from(
      new Set(
        workOrders
          .map((w) => w.productionOrderId)
          .filter((id): id is string => !!id),
      ),
    );

    const [
      salesOrders,
      productionOrders,
      inspections,
      shipments,
      invoices,
      outsourcingOrders,
      lotConsumptions,
      shipmentItems,
    ] = await Promise.all([
        salesOrderIds.length
          ? this.prisma.salesOrder.findMany({
              where: { id: { in: salesOrderIds } },
              include: { customer: true, product: true },
              orderBy: { orderNo: 'asc' },
            })
          : Promise.resolve([]),
        productionOrderIds.length
          ? this.prisma.productionOrder.findMany({
              where: { id: { in: productionOrderIds } },
              orderBy: { productionNo: 'asc' },
            })
          : Promise.resolve([]),
        workOrderIds.length
          ? this.prisma.inspectionRecord.findMany({
              where: { workOrderId: { in: workOrderIds } },
              include: { defects: true },
              orderBy: { createdAt: 'desc' },
            })
          : Promise.resolve([]),
        salesOrderIds.length
          ? this.prisma.shipment.findMany({
              where: { salesOrderId: { in: salesOrderIds } },
              include: { items: { include: { workOrder: true } } },
              orderBy: { createdAt: 'desc' },
            })
          : Promise.resolve([]),
        salesOrderIds.length
          ? this.prisma.invoice.findMany({
              where: { salesOrderId: { in: salesOrderIds } },
              orderBy: { createdAt: 'desc' },
            })
          : Promise.resolve([]),
        workOrderIds.length
          ? this.prisma.outsourcingOrder.findMany({
              where: { workOrderId: { in: workOrderIds } },
              include: { supplier: true },
              orderBy: { createdAt: 'desc' },
            })
          : Promise.resolve([]),
        workOrderIds.length
          ? this.prisma.workOrderLotConsumption.findMany({
              where: { workOrderId: { in: workOrderIds } },
              include: { materialLot: { include: { material: true } }, workOrder: true },
              orderBy: { consumedAt: 'desc' },
            })
          : Promise.resolve([]),
        workOrderIds.length
          ? this.prisma.shipmentItem.findMany({
              where: { workOrderId: { in: workOrderIds } },
              include: { shipment: true, workOrder: true },
              orderBy: { createdAt: 'desc' },
            })
          : Promise.resolve([]),
      ]);

    const inspectionIds = inspections.map((i) => i.id);
    const nonconformances = inspectionIds.length
      ? await this.prisma.nonconformance.findMany({
          where: { sourceType: 'INSPECTION', sourceId: { in: inspectionIds } },
          orderBy: { createdAt: 'desc' },
        })
      : [];

    return {
      query: { keyword, matchedBy },
      summary: {
        lotCount: lots.length,
        workOrderCount: workOrders.length,
        productionOrderCount: productionOrders.length,
        salesOrderCount: salesOrders.length,
        inspectionCount: inspections.length,
        nonconformanceCount: nonconformances.length,
        shipmentCount: shipments.length,
        invoiceCount: invoices.length,
        outsourcingCount: outsourcingOrders.length,
        consumptionCount: lotConsumptions.length,
        shipmentItemCount: shipmentItems.length,
      },
      lots,
      workOrders,
      productionOrders,
      salesOrders,
      inspections,
      nonconformances,
      shipments,
      invoices,
      outsourcingOrders,
      lotConsumptions,
      shipmentItems,
    };
  }
}
