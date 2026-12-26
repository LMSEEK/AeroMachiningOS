<template>
  <el-container class="layout-container">
    <el-aside width="200px" class="aside">
      <div class="logo">
        <h3>AeroMachiningOS</h3>
      </div>
      <el-menu
        :default-active="activeMenu"
        router
        class="menu"
        background-color="#304156"
        text-color="#bfcbd9"
        active-text-color="#409EFF"
      >
        <el-menu-item index="/">
          <el-icon><HomeFilled /></el-icon>
          <span>首页</span>
        </el-menu-item>

        <el-sub-menu v-if="showMasterData" index="master-data">
          <template #title>
            <el-icon><FolderOpened /></el-icon>
            <span>主数据</span>
          </template>
          <el-menu-item index="/master-data/customers">客户管理</el-menu-item>
          <el-menu-item index="/master-data/materials">物料管理</el-menu-item>
          <el-menu-item index="/master-data/equipment">设备管理</el-menu-item>
          <el-menu-item index="/master-data/gauges">量具管理</el-menu-item>
          <el-menu-item index="/master-data/work-centers">工作中心</el-menu-item>
          <el-menu-item index="/master-data/suppliers">供应商管理</el-menu-item>
          <el-menu-item index="/master-data/products">产品管理</el-menu-item>
          <el-menu-item index="/master-data/employees">员工管理</el-menu-item>
        </el-sub-menu>

        <el-sub-menu v-if="showSales" index="sales">
          <template #title>
            <el-icon><Sell /></el-icon>
            <span>销售</span>
          </template>
          <el-menu-item index="/rfqs">询价管理</el-menu-item>
          <el-menu-item index="/quotes">报价管理</el-menu-item>
          <el-menu-item index="/sales-orders">销售订单</el-menu-item>
        </el-sub-menu>

        <el-sub-menu v-if="showEngineering" index="engineering">
          <template #title>
            <el-icon><Document /></el-icon>
            <span>工程技术</span>
          </template>
          <el-menu-item index="/engineering">工艺路线</el-menu-item>
          <el-menu-item index="/engineering/boms">BOM 维护</el-menu-item>
          <el-menu-item index="/engineering/ecn">工程变更 ECN</el-menu-item>
        </el-sub-menu>

        <el-sub-menu v-if="showProduction" index="production">
          <template #title>
            <el-icon><Setting /></el-icon>
            <span>生产</span>
          </template>
          <el-menu-item index="/production">生产订单</el-menu-item>
          <el-menu-item index="/gantt">排程甘特图</el-menu-item>
        </el-sub-menu>

        <el-sub-menu v-if="showProduction" index="quality">
          <template #title>
            <el-icon><Stamp /></el-icon>
            <span>质量</span>
          </template>
          <el-menu-item index="/quality?tab=inspections">检验记录</el-menu-item>
          <el-menu-item index="/quality?tab=spc">SPC 过程能力</el-menu-item>
          <el-menu-item index="/quality?tab=ncr">不合格品 NCR</el-menu-item>
          <el-menu-item index="/quality?tab=fai">首件检验 FAI</el-menu-item>
          <el-menu-item index="/quality?tab=iqc">来料检验 IQC</el-menu-item>
          <el-menu-item index="/quality?tab=trace">批次追溯</el-menu-item>
          <el-menu-item index="/quality?tab=coc">合格证明/假冒件</el-menu-item>
          <el-menu-item index="/nadcap">NADCAP过程记录</el-menu-item>
        </el-sub-menu>

        <el-sub-menu v-if="showSupply" index="supply">
          <template #title>
            <el-icon><Shop /></el-icon>
            <span>供应链</span>
          </template>
          <el-menu-item index="/mrp">MRP 运算</el-menu-item>
          <el-menu-item index="/inventory">库存管理</el-menu-item>
          <el-menu-item index="/purchase">采购管理</el-menu-item>
          <el-menu-item index="/outsourcing">外协管理</el-menu-item>
        </el-sub-menu>

        <el-sub-menu v-if="showLogistics" index="logistics">
          <template #title>
            <el-icon><Van /></el-icon>
            <span>物流</span>
          </template>
          <el-menu-item index="/shipments">发货管理</el-menu-item>
        </el-sub-menu>

        <el-menu-item v-if="showFinance" index="/finance">
          <el-icon><Money /></el-icon>
          <span>财务</span>
        </el-menu-item>

        <el-sub-menu v-if="showSystem" index="system">
          <template #title>
            <el-icon><Setting /></el-icon>
            <span>系统管理</span>
          </template>
          <el-menu-item v-if="isAdmin" index="/company">公司资料与印章</el-menu-item>
          <el-menu-item index="/users">用户与角色</el-menu-item>
          <el-menu-item index="/audit-logs">审计日志</el-menu-item>
          <el-menu-item index="/retention">保存期管理</el-menu-item>
          <el-menu-item index="/traceability/timeline">序列号时间轴</el-menu-item>
          <el-menu-item index="/observability">可观测性面板</el-menu-item>
        </el-sub-menu>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="header">
        <div class="header-left">
          <el-breadcrumb separator="/">
            <el-breadcrumb-item :to="{ path: '/' }">首页</el-breadcrumb-item>
            <el-breadcrumb-item v-if="currentRoute">{{ currentRoute }}</el-breadcrumb-item>
          </el-breadcrumb>
        </div>
        <div class="header-right">
          <el-dropdown @command="handleCommand">
            <span class="user-info">
              <el-icon><User /></el-icon>
              {{ userStore.userInfo?.displayName || userStore.userInfo?.username }}
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="profile">个人中心</el-dropdown-item>
                <el-dropdown-item command="logout" divided>退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>

      <el-main class="main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '../stores/user'
import { ElMessage } from 'element-plus'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const activeMenu = computed(() => route.path)
const isAdmin = computed(() => userStore.userInfo?.roleCode === 'ADMIN'
  || userStore.userInfo?.roles?.some((ur: any) => ur.role?.code === 'ADMIN'))

// 角色权限过滤
const userPermissions = computed(() => {
  const info: any = userStore.userInfo
  if (isAdmin.value) return ['*'] // admin 全权限
  const perms = new Set<string>()
  info?.permissions?.forEach((p: any) => perms.add(p.code || p))
  info?.roles?.forEach((ur: any) => {
    ur.role?.permissions?.forEach((rp: any) => perms.add(rp.permission?.code))
  })
  return [...perms]
})

function hasPerm(perm: string): boolean {
  if (isAdmin.value) return true
  if (userPermissions.value.includes('*')) return true
  return userPermissions.value.includes(perm)
}

// 菜单分组可见性
const showMasterData = computed(() => hasPerm('CUSTOMER_VIEW') || hasPerm('MATERIAL_VIEW') || hasPerm('EQUIPMENT_VIEW') || hasPerm('SUPPLIER_VIEW') || hasPerm('PRODUCT_VIEW'))
const showSales = computed(() => hasPerm('RFQ_VIEW') || hasPerm('QUOTE_VIEW') || hasPerm('SALES_ORDER_VIEW'))
const showEngineering = computed(() => hasPerm('PRODUCT_VIEW'))
const showProduction = computed(() => hasPerm('PRODUCTION_VIEW') || hasPerm('QUALITY_VIEW'))
const showSupply = computed(() => hasPerm('PURCHASE_VIEW') || hasPerm('INVENTORY_VIEW') || hasPerm('OUTSOURCING_VIEW'))
const showLogistics = computed(() => hasPerm('SHIPMENT_VIEW'))
const showFinance = computed(() => hasPerm('INVOICE_VIEW'))
const showSystem = computed(() => isAdmin.value)

onMounted(() => {
  const info: any = userStore.userInfo
  const hasRole = info?.roleCode || info?.roles?.length
  if (!info || !hasRole) userStore.fetchUserInfo()
})

const currentRoute = computed(() => {
  const name = route.name as string
  // Quality 页面根据 tab 参数显示具体子项
  if (name === 'Quality' && route.query.tab) {
    const tabMap: Record<string, string> = {
      inspections: '检验记录',
      spc: 'SPC 过程能力',
      ncr: '不合格品 NCR',
      fai: '首件检验 FAI',
      iqc: '来料检验 IQC',
      trace: '批次追溯',
      coc: '合格证明/假冒件',
    }
    return tabMap[route.query.tab as string] || '质量管理'
  }
  const routeMap: Record<string, string> = {
    Dashboard: '首页',
    Customers: '客户管理',
    Materials: '物料管理',
    Equipment: '设备管理',
    Gauges: '量具管理',
    WorkCenters: '工作中心',
    Suppliers: '供应商管理',
    Products: '产品管理',
    Employees: '员工管理',
    Rfqs: '询价管理',
    Quotes: '报价管理',
    Engineering: '工艺路线',
    BomMaintenance: 'BOM 维护',
    Ecn: '工程变更 ECN',
    SalesOrders: '销售订单',
    Production: '生产订单',
    Quality: '质量管理',
    Gantt: '排程甘特图',
    Mrp: 'MRP 物料需求',
    Inventory: '库存管理',
    Purchase: '采购管理',
    Outsourcing: '外协管理',
    Shipments: '发货管理',
    Finance: '财务管理',
    CompanyProfile: '公司资料与印章',
    Users: '用户与角色',
    AuditLogs: '审计日志',
    Retention: '保存期管理',
  }
  return routeMap[name] || ''
})

async function handleCommand(command: string) {
  if (command === 'logout') {
    await userStore.logout()
    ElMessage.success('已退出登录')
    router.push('/login')
  } else if (command === 'profile') {
    ElMessage.info('个人中心功能开发中')
  }
}
</script>

<style scoped>
.layout-container {
  height: 100vh;
}
.aside {
  background-color: #304156;
}
.logo {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #2b3a4d;
}
.logo h3 {
  color: #fff;
  margin: 0;
  font-size: 16px;
}
.menu {
  border-right: none;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background-color: #fff;
  border-bottom: 1px solid #e6e6e6;
}
.header-left {
  display: flex;
  align-items: center;
}
.header-right {
  display: flex;
  align-items: center;
}
.user-info {
  display: flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}
.main {
  background-color: #f0f2f5;
  padding: 20px;
}
</style>
