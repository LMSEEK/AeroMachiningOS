const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

(async () => {
  const unitCount = await p.productUnit.count();
  const woCount = await p.workOrder.count();
  const inspCount = await p.inspectionRecord.count();
  const lotCount = await p.materialLot.count();
  const shipCount = await p.shipment.count();

  console.log('ProductUnit:', unitCount);
  console.log('WorkOrder:', woCount);
  console.log('InspectionRecord:', inspCount);
  console.log('MaterialLot:', lotCount);
  console.log('Shipment:', shipCount);

  const units = await p.productUnit.findMany({
    take: 5,
    include: { product: true, workOrder: true },
  });
  if (units.length) {
    console.log('\n现有 SN:');
    units.forEach(u => {
      console.log(`  ${u.serialNo} | ${u.product?.name || '?'} | 工单: ${u.workOrder?.workOrderNo || '无'} | 状态: ${u.status}`);
    });
  } else {
    console.log('\n❌ 无 ProductUnit 数据');
  }

  await p.$disconnect();
})();
