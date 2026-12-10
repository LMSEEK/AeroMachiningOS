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
            <el-icon class="stat-icon" color="#F56C6C"><Van /></el-icon>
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
          <div class="production-summary">
            <el-row :gutter="10">
              <el-col :span="8">
                <div class="progress-item">
                  <div class="progress-header">
                    <span class="progress-label">计划完成率</span>
                    <span class="progress-value">{{ productionStats.efficiency || '0' }}%</span>
                  </div>
                  <el-progress :percentage="Number(productionStats.efficiency) || 0" :color="getProgressColor(Number(productionStats.efficiency) || 0)" />
                </div>
              </el-col>
              <el-col :span="8">
                <div class="progress-item">
                  <div class="progress-header">
                    <span class="progress-label">良品率</span>
                    <span class="progress-value">{{ productionStats.yieldRate || '0' }}%</span>
                  </div>
                  <el-progress :percentage="Number(productionStats.yieldRate) || 0" :color="getProgressColor(Number(productionStats.yieldRate) || 0)" />
                </div>
              </el-col>
              <el-col :span="8">
                <div class="progress-item">
                  <div class="progress-header">
                    <span class="progress-label">合格率</span>
                    <span class="progress-value">{{ qualityStats.passRate || '0' }}%</span>
                  </div>
                  <el-progress :percentage="Number(qualityStats.passRate) || 0" :color="getProgressColor(Number(qualityStats.passRate) || 0)" />
                </div>
              </el-col>
            </el-row>
            <el-divider />
            <el-row :gutter="10" class="stats-grid">
              <el-col :span="6">
                <div class="mini-stat">
                  <div class="mini-value">{{ productionStats.totalPlanned || 0 }}</div>
                  <div class="mini-label">本月计划产量</div>
                </div>
              </el-col>
              <el-col :span="6">
                <div class="mini-stat">
                  <div class="mini-value">{{ productionStats.totalCompleted || 0 }}</div>
                  <div class="mini-label">本月完成产量</div>
                </div>
              </el-col>
              <el-col :span="6">
                <div class="mini-stat">
                  <div class="mini-value">{{ productionStats.totalGood || 0 }}</div>
                  <div class="mini-label">合格品数量</div>
                </div>
              </el-col>
              <el-col :span="6">
                <div class="mini-stat">
                  <div class="mini-value">{{ productionStats.totalDefect || 0 }}</div>
                  <div class="mini-label">不良品数量</div>
                </div>
              </el-col>
            </el-row>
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
        <el-card style="margin-top: 20px;">
          <template #header>
            <span>质量概览</span>
          </template>
          <div class="quality-summary">
            <div class="quality-row">
              <span class="quality-label">检验总数</span>
              <span class="quality-value">{{ qualityStats.totalInspections || 0 }}</span>
            </div>
            <div class="quality-row">
              <span class="quality-label">合格数</span>
              <span class="quality-value success">{{ qualityStats.passedCount || 0 }}</span>
            </div>
            <div class="quality-row">
              <span class="quality-label">不合格数</span>
              <span class="quality-value danger">{{ qualityStats.failedCount || 0 }}</span>
            </div>
            <div class="quality-row">
              <span class="quality-label">待检验</span>
              <span class="quality-value warning">{{ qualityStats.pendingCount || 0 }}</span>
            </div>
            <div class="quality-row">
              <span class="quality-label">NCR数量</span>
              <span class="quality-value danger">{{ qualityStats.ncrCount || 0 }}</span>
            </div>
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
import dayjs from 'dayjs'

interface Stats {
  totalCustomers: number
  totalSalesOrders: number
  totalProductionOrders: number
  activeWorkOrders: number
  pendingShipments: number
  pendingInspections: number
}

interface ProductionStats {
  totalPlanned: number
  totalCompleted: number
  totalGood: number
  totalDefect: number
  efficiency: string
  yieldRate: string
  orderCount: number
}

interface QualityStats {
  totalInspections: number
  passedCount: number
  failedCount: number
  pendingCount: number
  passRate: string
  ncrCount: number
}

interface Activity {
  type: string
  message: string
  time: string
}

const stats = ref<Stats>({
  totalCustomers: 0,
  totalSalesOrders: 0,
  totalProductionOrders: 0,
  activeWorkOrders: 0,
  pendingShipments: 0,
  pendingInspections: 0,
})
const productionStats = ref<ProductionStats>({
  totalPlanned: 0,
  totalCompleted: 0,
  totalGood: 0,
  totalDefect: 0,
  efficiency: '0%',
  yieldRate: '0%',
  orderCount: 0,
})
const qualityStats = ref<QualityStats>({
  totalInspections: 0,
  passedCount: 0,
  failedCount: 0,
  pendingCount: 0,
  passRate: '0%',
  ncrCount: 0,
})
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

function getProgressColor(value: number) {
  if (value >= 90) return '#67C23A'
  if (value >= 70) return '#E6A23C'
  return '#F56C6C'
}

function formatTime(time: string) {
  return dayjs(time).format('YYYY-MM-DD HH:mm')
}

async function fetchData() {
  try {
    const [statsRes, productionRes, qualityRes, activitiesRes] = await Promise.all([
      dashboardApi.stats(),
      dashboardApi.production(),
      dashboardApi.quality(),
      dashboardApi.recentActivities(10),
    ])
    stats.value = statsRes.data
    productionStats.value = productionRes.data
    qualityStats.value = qualityRes.data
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
.production-summary {
  padding: 10px;
}
.progress-item {
  margin-bottom: 15px;
}
.progress-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 5px;
}
.progress-label {
  font-size: 14px;
  color: #666;
}
.progress-value {
  font-size: 14px;
  font-weight: bold;
  color: #333;
}
.stats-grid {
  margin-top: 15px;
}
.mini-stat {
  text-align: center;
  padding: 10px;
  background: #f8f9fa;
  border-radius: 8px;
}
.mini-value {
  font-size: 24px;
  font-weight: bold;
  color: #333;
}
.mini-label {
  font-size: 12px;
  color: #666;
  margin-top: 5px;
}
.quality-summary {
  padding: 10px;
}
.quality-row {
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid #eee;
}
.quality-row:last-child {
  border-bottom: none;
}
.quality-label {
  font-size: 14px;
  color: #666;
}
.quality-value {
  font-size: 14px;
  font-weight: bold;
  color: #333;
}
.quality-value.success {
  color: #67C23A;
}
.quality-value.danger {
  color: #F56C6C;
}
.quality-value.warning {
  color: #E6A23C;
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
