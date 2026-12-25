const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

async function getTimeline(serialNo) {
  const kw = serialNo.trim();
  const unit = await p.productUnit.findUnique({
    where: { serialNo: kw },
    include: {
      product: true,
      workOrder: {
        include: {
          salesOrder: { include: { customer: true } },
          materialLot: { include: { material: true } },
        },
      },
      shipmentItem: {
        include: {
          shipment: {
            include: { salesOrder: { include: { customer: true } } },
          },
        },
      },
    },
  });
  if (!unit) throw new Error('未找到该产品序列号');

  const lot = unit.workOrder?.materialLot;
  const events = [];

  // 1. 原材料入库
  if (lot) {
    events.push({
      time: lot.createdAt,
      type: 'MATERIAL_INBOUND',
      title: `原材料入库: ${lot.material?.name || lot.materialId}`,
      description: `批次 ${lot.lotNo} / 炉批号 ${lot.heatNo || '无'} / 数量 ${lot.quantity} ${lot.unit}`,
      status: 'completed',
    });
  }

  // 2. IQC 放行
  if (lot?.releasedAt) {
    events.push({
      time: lot.releasedAt,
      type: 'IQC_RELEASED',
      title: 'IQC 检验放行',
      description: lot.urgentReleased ? '紧急放行' : '正常放行',
      status: 'completed',
    });
  }

  // 3. 工单创建
  if (unit.workOrder) {
    events.push({
      time: unit.workOrder.createdAt,
      type: 'WORK_ORDER_CREATED',
      title: `工单创建: ${unit.workOrder.workOrderNo}`,
      description: `产品 ${unit.workOrder.productId} / 状态 ${unit.workOrder.status}`,
      status: 'completed',
    });
  }

  // 4. 工序检验
  if (unit.workOrderId) {
    const inspections = await p.inspectionRecord.findMany({
      where: { workOrderId: unit.workOrderId },
      orderBy: { inspectedAt: 'desc' },
      take: 5,
    });
    for (const insp of inspections) {
      events.push({
        time: insp.inspectedAt || insp.createdAt,
        type: 'INSPECTION',
        title: `工序检验: ${insp.inspectionType}`,
        description: `结果 ${insp.result} / 检验员 ${insp.inspectedBy || '未记录'}`,
        status: insp.result === 'PASS' ? 'completed' : 'current',
      });
    }
  }

  // 5. 完工
  if (unit.completedAt) {
    events.push({
      time: unit.completedAt,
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
      time: ship.shippedAt || ship.createdAt,
      type: 'SHIPPED',
      title: `发货: ${ship.shipmentNo || ship.id}`,
      description: `客户 ${ship.salesOrder?.customer?.name || '未知'} / CoC ${ship.cocNo || '无'}`,
      status: 'completed',
    });
  }

  // 7. 当前状态
  events.push({
    time: unit.updatedAt,
    type: 'CURRENT_STATUS',
    title: `当前状态: ${unit.status}`,
    description: `产品 ${unit.product?.name || unit.productId} / 序列号 ${unit.serialNo}`,
    status: 'current',
  });

  events.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());

  return {
    serialNo: unit.serialNo,
    product: unit.product?.name || unit.productId,
    status: unit.status,
    events,
  };
}

(async () => {
  const sn = 'SN-PROD-AERO-001-20261126-0001';
  const result = await getTimeline(sn);

  console.log('========================================');
  console.log(`序列号: ${result.serialNo}`);
  console.log(`产品: ${result.product}`);
  console.log(`状态: ${result.status}`);
  console.log(`事件数: ${result.events.length}`);
  console.log('========================================\n');

  result.events.forEach((e, i) => {
    const time = new Date(e.time).toLocaleString('zh-CN', { hour12: false });
    const status = e.status === 'completed' ? '✅' : '🔵';
    console.log(`${status} [${time}] [${e.type}]`);
    console.log(`   ${e.title}`);
    console.log(`   ${e.description}\n`);
  });

  await p.$disconnect();
})();
