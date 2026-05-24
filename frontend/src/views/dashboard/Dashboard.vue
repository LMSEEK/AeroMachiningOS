<template>
  <div class="dashboard">
    <el-row :gutter="20" class="stats-row">
      <el-col :span="6">
        <el-card shadow="hover">
          <div class="stat-card">
            <el-icon class="stat-icon" color="#409EFF"><User /></el-icon>
            <div class="stat-content">
              <div class="stat-value">{{ stats.totalCustomers || 0 }}</div>
              <div class="stat-label">客户数量</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <div class="stat-card">
            <el-icon class="stat-icon" color="#67C23A"><Sell /></el-icon>
            <div class="stat-content">
              <div class="stat-value">{{ stats.totalSalesOrders || 0 }}</div>
              <div class="stat-label">销售订单</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <div class="stat-card">
            <el-icon class="stat-icon" color="#E6A23C"><Setting /></el-icon>
            <div class="stat-content">
              <div class="stat-value">{{ stats.activeWorkOrders || 0 }}</div>
              <div class="stat-label">进行中工单</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <div class="stat-card">
            <el-icon class="stat-icon" color="#F56C6C"><Vehicle /></el-icon>
            <div class="stat-content">
              <div class="stat-value">{{ stats.pendingShipments || 0 }}</div>
              <div class="stat-label">待发货</div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="chart-row">
      <el-col :span="16">
        <el-card>
          <template #header>
            <span>生产概览</span>
          </template>
          <div class="chart-placeholder">
            <el-empty description="图表数据加载中..." />
          </div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card>
          <template #header>
            <span>快捷操作</span>
          </template>
          <div class="quick-actions">
            <el-button type="primary" @click="$router.push('/sales-orders')">新建销售订单</el-button>
            <el-button type="success" @click="$router.push('/rfqs')">新建询价</el-button>
            <el-button type="warning" @click="$router.push('/production')">查看工单</el-button>
            <el-button type="info" @click="$router.push('/inventory')">查看库存</el-button>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="activity-row">
      <el-col :span="24">
        <el-card>
          <template #header>
            <span>最近活动</span>
          </template>
          <el-table :data="activities" style="width: 100%">
            <el-table-column prop="type" label="类型" width="120">
              <template #default="{ row }">
                <el-tag :type="getTypeColor(row.type)">{{ getTypeName(row.type) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="message" label="消息" />
            <el-table-column prop="time" label="时间" width="180">
              <template #default="{ row }">
                {{ formatTime(row.time) }}
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { dashboardApi } from '../../api'
import { ElMessage } from 'element-plus'
import dayjs from 'dayjs'

interface Stats {
  totalCustomers: number
  totalSalesOrders: number
  totalProductionOrders: number
  activeWorkOrders: number
  pendingShipments: number
  pendingInspections: number
}

interface Activity {
  type: string
  message: string
  time: string
}

const stats = ref<Stats>({})
const activities = ref<Activity[]>([])

function getTypeColor(type: string) {
  const colors: Record<string, string> = {
    SALES_ORDER: 'primary',
    PRODUCTION: 'success',
    SHIPMENT: 'warning',
    INSPECTION: 'info',
  }
  return colors[type] || 'info'
}

function getTypeName(type: string) {
  const names: Record<string, string> = {
    SALES_ORDER: '销售订单',
    PRODUCTION: '生产',
    SHIPMENT: '发货',
    INSPECTION: '检验',
  }
  return names[type] || type
}

function formatTime(time: string) {
  return dayjs(time).format('YYYY-MM-DD HH:mm')
}

async function fetchData() {
  try {
    const [statsRes, activitiesRes] = await Promise.all([
      dashboardApi.stats(),
      dashboardApi.recentActivities(10),
    ])
    stats.value = statsRes.data
    activities.value = activitiesRes.data
  } catch (error) {
    console.error('Failed to fetch dashboard data:', error)
  }
}

onMounted(() => {
  fetchData()
})
</script>

<style scoped>
.dashboard {
  padding: 0;
}
.stats-row {
  margin-bottom: 20px;
}
.stat-card {
  display: flex;
  align-items: center;
}
.stat-icon {
  font-size: 48px;
  margin-right: 20px;
}
.stat-value {
  font-size: 28px;
  font-weight: bold;
  color: #333;
}
.stat-label {
  font-size: 14px;
  color: #666;
}
.chart-row {
  margin-bottom: 20px;
}
.chart-placeholder {
  height: 300px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.quick-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.quick-actions .el-button {
  width: 100%;
}
.activity-row {
  margin-bottom: 20px;
}
</style>
