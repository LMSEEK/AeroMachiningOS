import '../src/config/env'
import { PrismaClient } from '@prisma/client'
import { randomBytes } from 'crypto'
import * as bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function resolveAdminPassword(): Promise<{
  password: string
  generated: boolean
}> {
  const envPassword = process.env.ADMIN_INITIAL_PASSWORD
  if (envPassword && envPassword.length >= 8) {
    return { password: envPassword, generated: false }
  }

  // 未提供初始密码时，生成一次性强密码并在控制台输出（仅首次创建管理员）
  const random = randomBytes(12)
    .toString('base64')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 12)
  return { password: `Adm1n${random}`, generated: true }
}

async function main() {
  console.log('Starting seed...')

  const adminRole = await prisma.role.upsert({
    where: { code: 'ADMIN' },
    update: {},
    create: {
      code: 'ADMIN',
      name: '系统管理员',
      description: '系统最高权限角色',
    },
  })

  const userRole = await prisma.role.upsert({
    where: { code: 'USER' },
    update: {},
    create: {
      code: 'USER',
      name: '普通用户',
      description: '普通用户角色',
    },
  })

  const permissions = [
    { code: 'USER_VIEW', name: '查看用户', module: '系统管理' },
    { code: 'USER_CREATE', name: '创建用户', module: '系统管理' },
    { code: 'USER_UPDATE', name: '更新用户', module: '系统管理' },
    { code: 'USER_DELETE', name: '删除用户', module: '系统管理' },
    { code: 'CUSTOMER_VIEW', name: '查看客户', module: '客户管理' },
    { code: 'CUSTOMER_CREATE', name: '创建客户', module: '客户管理' },
    { code: 'MATERIAL_VIEW', name: '查看物料', module: '物料管理' },
    { code: 'MATERIAL_CREATE', name: '创建物料', module: '物料管理' },
    { code: 'EQUIPMENT_VIEW', name: '查看设备', module: '设备管理' },
    { code: 'EQUIPMENT_CREATE', name: '创建设备', module: '设备管理' },
    { code: 'SUPPLIER_VIEW', name: '查看供应商', module: '供应商管理' },
    { code: 'SUPPLIER_CREATE', name: '创建供应商', module: '供应商管理' },
    { code: 'PRODUCT_VIEW', name: '查看产品', module: '产品管理' },
    { code: 'PRODUCT_CREATE', name: '创建产品', module: '产品管理' },
    { code: 'RFQ_VIEW', name: '查看询价', module: '询价管理' },
    { code: 'RFQ_CREATE', name: '创建询价', module: '询价管理' },
    { code: 'QUOTE_VIEW', name: '查看报价', module: '报价管理' },
    { code: 'QUOTE_CREATE', name: '创建报价', module: '报价管理' },
    { code: 'SALES_ORDER_VIEW', name: '查看销售订单', module: '销售订单' },
    { code: 'SALES_ORDER_CREATE', name: '创建销售订单', module: '销售订单' },
    { code: 'PRODUCTION_VIEW', name: '查看生产', module: '生产管理' },
    { code: 'PRODUCTION_CREATE', name: '创建生产', module: '生产管理' },
    { code: 'QUALITY_VIEW', name: '查看质量', module: '质量管理' },
    { code: 'QUALITY_CREATE', name: '创建质量记录', module: '质量管理' },
    { code: 'INVENTORY_VIEW', name: '查看库存', module: '库存管理' },
    { code: 'INVENTORY_CREATE', name: '管理库存', module: '库存管理' },
    { code: 'PURCHASE_VIEW', name: '查看采购', module: '采购管理' },
    { code: 'PURCHASE_CREATE', name: '创建采购', module: '采购管理' },
    { code: 'OUTSOURCING_VIEW', name: '查看外协', module: '外协管理' },
    { code: 'OUTSOURCING_CREATE', name: '创建外协', module: '外协管理' },
    { code: 'SHIPMENT_VIEW', name: '查看发货', module: '发货管理' },
    { code: 'SHIPMENT_CREATE', name: '创建发货', module: '发货管理' },
    { code: 'INVOICE_VIEW', name: '查看发票', module: '财务管理' },
    { code: 'INVOICE_CREATE', name: '创建发票', module: '财务管理' },
  ]

  for (const perm of permissions) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: {},
      create: perm,
    })
  }

  const adminPerms = await prisma.permission.findMany()
  for (const perm of adminPerms) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: adminRole.id,
          permissionId: perm.id,
        },
      },
      update: {},
      create: {
        roleId: adminRole.id,
        permissionId: perm.id,
      },
    })
  }

  const existingAdmin = await prisma.user.findUnique({
    where: { username: 'admin' },
  })

  const { password: adminPassword, generated } = await resolveAdminPassword()
  const passwordHash = await bcrypt.hash(adminPassword, 10)
  const adminUser = await prisma.user.upsert({
    where: { username: 'admin' },
    // 已存在管理员时不覆盖密码，避免误重置生产口令
    update: {},
    create: {
      username: 'admin',
      passwordHash,
      displayName: '系统管理员',
      email: 'admin@aeromachining.com',
      phone: '13800138000',
      status: 'ACTIVE',
    },
  })

  if (!existingAdmin) {
    console.log('====================================================')
    console.log('  初始管理员账号已创建')
    console.log('  用户名: admin')
    if (generated) {
      console.log(`  初始密码: ${adminPassword}`)
      console.log('  该密码仅显示一次，请立即登录并修改！')
    } else {
      console.log('  初始密码: 由 ADMIN_INITIAL_PASSWORD 环境变量提供')
    }
    console.log('====================================================')
  }

  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: adminUser.id,
        roleId: adminRole.id,
      },
    },
    update: {},
    create: {
      userId: adminUser.id,
      roleId: adminRole.id,
    },
  })

  const operator = await prisma.employee.upsert({
    where: { employeeNo: 'EMP001' },
    update: {},
    create: {
      employeeNo: 'EMP001',
      name: '张操作员',
      department: '生产部',
      position: '操作工',
      status: 'ACTIVE',
    },
  })

  const customer = await prisma.customer.upsert({
    where: { code: 'CUST001' },
    update: {},
    create: {
      code: 'CUST001',
      name: '航空工业西安飞行自动控制研究所',
      contactName: '李经理',
      phone: '029-88886666',
      email: 'li@facri.com',
      address: '陕西省西安市雁塔区电子二路18号',
      status: 'ACTIVE',
    },
  })

  const supplier = await prisma.supplier.upsert({
    where: { code: 'SUP001' },
    update: {},
    create: {
      code: 'SUP001',
      name: '西安特种钢材有限公司',
      type: '原材料供应商',
      status: 'ACTIVE',
    },
  })

  const material = await prisma.material.upsert({
    where: { code: 'MAT001' },
    update: {},
    create: {
      code: 'MAT001',
      name: '航空铝合金板 2024-T3',
      materialType: '金属材料',
      specification: '6mm x 1000mm x 2000mm',
      unit: '张',
      status: 'ACTIVE',
    },
  })

  const material2 = await prisma.material.upsert({
    where: { code: 'MAT002' },
    update: {},
    create: {
      code: 'MAT002',
      name: 'TC4钛合金板材',
      materialType: '金属材料',
      specification: '厚度2mm x 宽度1000mm x 长度2000mm',
      unit: 'KG',
      status: 'ACTIVE',
    },
  })

  const material3 = await prisma.material.upsert({
    where: { code: 'MAT003' },
    update: {},
    create: {
      code: 'MAT003',
      name: '高温合金焊丝',
      materialType: '焊接材料',
      specification: '直径1.2mm',
      unit: 'KG',
      status: 'ACTIVE',
    },
  })

  const equipment = await prisma.equipment.upsert({
    where: { code: 'EQ001' },
    update: {},
    create: {
      code: 'EQ001',
      name: '五轴加工中心 #1',
      type: 'CNC五轴',
      status: 'ACTIVE',
    },
  })

  const equipment2 = await prisma.equipment.upsert({
    where: { code: 'EQ002' },
    update: {},
    create: {
      code: 'EQ002',
      name: '三轴加工中心 #1',
      type: 'CNC三轴',
      status: 'ACTIVE',
    },
  })

  const equipment3 = await prisma.equipment.upsert({
    where: { code: 'EQ003' },
    update: {},
    create: {
      code: 'EQ003',
      name: '热处理炉 #1',
      type: '热处理设备',
      status: 'ACTIVE',
    },
  })

  const product = await prisma.product.upsert({
    where: { code: 'PROD-AERO-001' },
    update: {},
    create: {
      code: 'PROD-AERO-001',
      name: '航空发动机叶片-精密件',
      description: '高温合金钛合金叶片，应用于航空发动机',
      status: 'ACTIVE',
    },
  })

  const productRevision = await prisma.productRevision.upsert({
    where: { id: 'prod-rev-001' },
    update: {},
    create: {
      id: 'prod-rev-001',
      productId: product.id,
      revisionNo: 'A0',
      description: '初始版本',
      status: 'RELEASED',
      effectiveAt: new Date(),
    },
  })

  const routing = await prisma.routing.upsert({
    where: { routingNo: 'RT-202605-0001' },
    update: {},
    create: {
      routingNo: 'RT-202605-0001',
      productRevisionId: productRevision.id,
      revision: 'A',
      status: 'RELEASED',
    },
  })

  const operations = [
    { operationNo: 'OP10', name: '下料', sequenceNo: 10, workCenter: '下料车间', standardHours: 0.5, isOutsourcing: false, inspectionRequired: false },
    { operationNo: 'OP20', name: '粗铣', sequenceNo: 20, workCenter: 'CNC车间', standardHours: 2.0, isOutsourcing: false, inspectionRequired: true },
    { operationNo: 'OP30', name: '热处理', sequenceNo: 30, workCenter: '热处理车间', standardHours: 8.0, isOutsourcing: false, inspectionRequired: true },
    { operationNo: 'OP40', name: '精铣', sequenceNo: 40, workCenter: 'CNC车间', standardHours: 4.0, isOutsourcing: false, inspectionRequired: true },
    { operationNo: 'OP50', name: '去毛刺', sequenceNo: 50, workCenter: '钳工车间', standardHours: 1.0, isOutsourcing: false, inspectionRequired: false },
    { operationNo: 'OP60', name: '表面处理', sequenceNo: 60, workCenter: '外协', standardHours: 24.0, isOutsourcing: true, inspectionRequired: true },
    { operationNo: 'OP70', name: '清洗', sequenceNo: 70, workCenter: '清洗车间', standardHours: 0.5, isOutsourcing: false, inspectionRequired: false },
    { operationNo: 'OP80', name: '终检', sequenceNo: 80, workCenter: '质检部', standardHours: 2.0, isOutsourcing: false, inspectionRequired: true },
    { operationNo: 'OP90', name: '包装', sequenceNo: 90, workCenter: '仓库', standardHours: 0.5, isOutsourcing: false, inspectionRequired: false },
  ]

  for (const op of operations) {
    await prisma.operation.upsert({
      where: { routingId_operationNo: { routingId: routing.id, operationNo: op.operationNo } },
      update: {},
      create: {
        routingId: routing.id,
        operationNo: op.operationNo,
        name: op.name,
        sequenceNo: op.sequenceNo,
        workCenter: op.workCenter,
        standardHours: op.standardHours,
        isOutsourcing: op.isOutsourcing,
        inspectionRequired: op.inspectionRequired,
      },
    })
  }

  const product2 = await prisma.product.upsert({
    where: { code: 'PROD-AERO-002' },
    update: {},
    create: {
      code: 'PROD-AERO-002',
      name: '航空结构件-支架',
      description: '航空用铝合金结构支架',
      status: 'ACTIVE',
    },
  })

  const productRevision2 = await prisma.productRevision.upsert({
    where: { id: 'prod-rev-002' },
    update: {},
    create: {
      id: 'prod-rev-002',
      productId: product2.id,
      revisionNo: 'A0',
      description: '初始版本',
      status: 'RELEASED',
      effectiveAt: new Date(),
    },
  })

  const routing2 = await prisma.routing.upsert({
    where: { routingNo: 'RT-202605-0002' },
    update: {},
    create: {
      routingNo: 'RT-202605-0002',
      productRevisionId: productRevision2.id,
      revision: 'A',
      status: 'RELEASED',
    },
  })

  const operations2 = [
    { operationNo: 'OP10', name: '下料', sequenceNo: 10, workCenter: '下料车间', standardHours: 0.3, isOutsourcing: false, inspectionRequired: false },
    { operationNo: 'OP20', name: '粗加工', sequenceNo: 20, workCenter: 'CNC车间', standardHours: 1.5, isOutsourcing: false, inspectionRequired: true },
    { operationNo: 'OP30', name: '精加工', sequenceNo: 30, workCenter: 'CNC车间', standardHours: 3.0, isOutsourcing: false, inspectionRequired: true },
    { operationNo: 'OP40', name: '钻孔攻丝', sequenceNo: 40, workCenter: 'CNC车间', standardHours: 1.0, isOutsourcing: false, inspectionRequired: false },
    { operationNo: 'OP50', name: '去毛刺', sequenceNo: 50, workCenter: '钳工车间', standardHours: 0.5, isOutsourcing: false, inspectionRequired: false },
    { operationNo: 'OP60', name: '阳极氧化', sequenceNo: 60, workCenter: '外协', standardHours: 12.0, isOutsourcing: true, inspectionRequired: true },
    { operationNo: 'OP70', name: '清洗', sequenceNo: 70, workCenter: '清洗车间', standardHours: 0.3, isOutsourcing: false, inspectionRequired: false },
    { operationNo: 'OP80', name: '终检', sequenceNo: 80, workCenter: '质检部', standardHours: 1.5, isOutsourcing: false, inspectionRequired: true },
    { operationNo: 'OP90', name: '包装', sequenceNo: 90, workCenter: '仓库', standardHours: 0.3, isOutsourcing: false, inspectionRequired: false },
  ]

  for (const op of operations2) {
    await prisma.operation.upsert({
      where: { routingId_operationNo: { routingId: routing2.id, operationNo: op.operationNo } },
      update: {},
      create: {
        routingId: routing2.id,
        operationNo: op.operationNo,
        name: op.name,
        sequenceNo: op.sequenceNo,
        workCenter: op.workCenter,
        standardHours: op.standardHours,
        isOutsourcing: op.isOutsourcing,
        inspectionRequired: op.inspectionRequired,
      },
    })
  }

  await prisma.productBOM.upsert({
    where: { id: 'bom-001' },
    update: {},
    create: {
      id: 'bom-001',
      productId: product.id,
      materialId: material2.id,
      quantity: 1,
      unit: '件',
    },
  })

  await prisma.productBOM.upsert({
    where: { id: 'bom-002' },
    update: {},
    create: {
      id: 'bom-002',
      productId: product.id,
      materialId: material3.id,
      quantity: 0.1,
      unit: 'KG',
    },
  })

  await prisma.productBOM.upsert({
    where: { id: 'bom-003' },
    update: {},
    create: {
      id: 'bom-003',
      productId: product2.id,
      materialId: material.id,
      quantity: 1,
      unit: '件',
    },
  })

  console.log('Seed completed!')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
