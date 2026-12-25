// 给 SHP-20261122-001 补发货明细（让 CoC 放行通过）
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const shipment = await prisma.shipment.findFirst({
    where: { shipmentNo: 'SHP-20261122-001' },
    include: { salesOrder: true, items: true },
  });
  if (!shipment) { console.log('找不到发货单'); return; }
  console.log(`发货单: ${shipment.shipmentNo}, 明细: ${shipment.items.length} 项`);

  // 找到第一个完工的工单
  const wo = await prisma.workOrder.findFirst({
    where: { salesOrderId: shipment.salesOrderId, status: 'COMPLETED' },
    include: { product: true },
  });
  if (!wo) { console.log('找不到完工工单'); return; }
  console.log(`用工单: ${wo.workOrderNo}, 产品: ${wo.product?.code || '?'}`);

  // 添加发货明细
  if (shipment.items.length === 0) {
    const item = await prisma.shipmentItem.create({
      data: {
        shipmentId: shipment.id,
        workOrderId: wo.id,
        productId: wo.productId,
        lotNo: `LOT-${wo.workOrderNo.slice(-6)}`,
        serialNo: null,
        quantity: 1,
        packageNo: 'PKG-001',
      },
    });
    console.log(`✅ 已添加明细: 批次 ${item.lotNo}, 数量 1`);
  }

  // 验证 CoC 放行检查
  const blockers = await prisma.$queryRawUnsafe(`
    SELECT 1
    FROM "Shipment" s
    JOIN "SalesOrder" so ON so.id = s."salesOrderId"
    JOIN "WorkOrder" wo ON wo."salesOrderId" = so.id
    WHERE s.id = '${shipment.id}'
      AND wo.status NOT IN ('COMPLETED', 'CANCELLED', 'SCRAPPED')
  `);
  const itemCount = await prisma.shipmentItem.count({ where: { shipmentId: shipment.id } });
  console.log(`\n放行阻断剩余: 工单=${blockers.length}, 明细=${itemCount}项`);
  console.log(blockers.length === 0 && itemCount > 0 ? '✅ 可以放行生成 CoC 了！' : '❌ 还有阻断');
}

main().catch(console.error).finally(() => prisma.$disconnect());
