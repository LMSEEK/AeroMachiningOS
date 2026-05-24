import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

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

  const passwordHash = '$2b$10$P/MRcrVAqrdpKPdym.1xResffeoa2GV/aS68hf/z.N5JnfAI8fv9C'
  const adminUser = await prisma.user.upsert({
    where: { username: 'admin' },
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

  console.log('Seed completed!')
  console.log('Admin user: admin / admin123')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
