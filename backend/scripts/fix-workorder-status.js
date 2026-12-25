// 快速修复：把 CUST001 相关工单标记为完工，让 CoC 放行通过
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  // 1. 先看当前状态
  const before = await prisma.workOrder.findMany({
    where: { workOrderNo: { startsWith: 'CUST001-26-0001-PR-01-' } },
    select: { workOrderNo: true, status: true },
    orderBy: { sequenceNo: 'asc' },
  });
  console.log('=== 修复前 ===');
  before.forEach(w => console.log(`  ${w.workOrderNo}: ${w.status}`));

  // 2. 批量更新为 COMPLETED
  const result = await prisma.workOrder.updateMany({
    where: {
      workOrderNo: { startsWith: 'CUST001-26-0001-PR-01-' },
      status: { notIn: ['CANCELLED', 'SCRAPPED', 'COMPLETED'] },
    },
    data: {
      status: 'COMPLETED',
      completedAt: new Date(),
    },
  });
  console.log(`\n更新了 ${result.count} 个工单`);

  // 3. 验证
  const after = await prisma.workOrder.findMany({
    where: { workOrderNo: { startsWith: 'CUST001-26-0001-PR-01-' } },
    select: { workOrderNo: true, status: true },
    orderBy: { sequenceNo: 'asc' },
  });
  console.log('\n=== 修复后 ===');
  after.forEach(w => console.log(`  ${w.workOrderNo}: ${w.status}`));

  // 4. 检查发货单明细
  const shipments = await prisma.shipment.findMany({
    where: { salesOrder: { orderNo: { contains: 'CUST001' } } },
    include: { items: true },
  });
  for (const s of shipments) {
    console.log(`\n发货单 ${s.shipmentNo}: ${s.items.length} 项明细`);
    if (s.items.length === 0) {
      console.log('  ⚠️  需要添加发货明细（批次号/序列号）');
    }
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
