<template>
  <div class="audit-logs">
    <el-card>
      <template #header>
        <div class="card-header">
          <div>
            <span class="title">审计日志</span>
            <span class="subtitle">操作历史追溯 · 数据变更核验</span>
          </div>
          <div class="header-actions">
            <el-button type="success" :loading="csvExporting" @click="exportCsv">导出 CSV</el-button>
            <el-button type="primary" :loading="exporting" @click="exportPackage">导出审核证据包</el-button>
            <el-button @click="fetchData" :loading="loading">刷新</el-button>
          </div>
        </div>
      </template>

      <!-- 筛选 -->
      <div class="filters">
        <el-input
          v-model="filterTargetType"
          placeholder="目标类型（如 WorkOrder）"
          clearable
          style="width: 220px"
          @keyup.enter="applyFilter"
        />
        <el-input
          v-model="filterAction"
          placeholder="操作（如 DISPATCH_WORK_ORDER）"
          clearable
          style="width: 260px"
          @keyup.enter="applyFilter"
        />
        <el-button type="primary" @click="applyFilter">查询</el-button>
        <el-button @click="resetFilter">重置</el-button>
      </div>

      <el-table :data="items" v-loading="loading" border>
        <el-table-column label="时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="用户" width="120">
          <template #default="{ row }">{{ row.user?.username || '-' }}</template>
        </el-table-column>
        <el-table-column prop="action" label="操作" min-width="180" />
        <el-table-column prop="targetType" label="目标类型" width="140" />
        <el-table-column prop="targetId" label="目标 ID" width="200">
          <template #default="{ row }"><span class="mono">{{ row.targetId }}</span></template>
        </el-table-column>
        <el-table-column prop="ipAddress" label="IP" width="140">
          <template #default="{ row }">{{ row.ipAddress || '-' }}</template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无审计记录" />
        </template>
      </el-table>

      <el-pagination
        class="pagination"
        background
        layout="total, prev, pager, next, sizes"
        :total="total"
        :page-sizes="[20, 50, 100]"
        v-model:current-page="page"
        v-model:page-size="pageSize"
        @current-change="fetchData"
        @size-change="onSizeChange"
      />
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { auditApi } from '../../api'

const loading = ref(false)
const exporting = ref(false)
const csvExporting = ref(false)
const items = ref<any[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(50)

const filterTargetType = ref('')
const filterAction = ref('')

function formatTime(value?: string) {
  if (!value) return '-'
  return new Date(value).toLocaleString('zh-CN', { hour12: false })
}

async function fetchData() {
  loading.value = true
  try {
    const res = await auditApi.getLogs({
      targetType: filterTargetType.value || undefined,
      action: filterAction.value || undefined,
      limit: pageSize.value,
      skip: (page.value - 1) * pageSize.value,
    })
    items.value = res.data.items
    total.value = res.data.total
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '审计日志加载失败')
  } finally {
    loading.value = false
  }
}

function applyFilter() {
  page.value = 1
  fetchData()
}

function resetFilter() {
  filterTargetType.value = ''
  filterAction.value = ''
  page.value = 1
  fetchData()
}

function onSizeChange() {
  page.value = 1
  fetchData()
}

async function exportPackage() {
  exporting.value = true
  try {
    const res = await auditApi.exportEvidencePackage()
    const blob = new Blob([res.data], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `audit-evidence-${new Date().toISOString().slice(0, 10)}.html`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    ElMessage.success('审核证据包已导出')
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '审核证据包导出失败')
  } finally {
    exporting.value = false
  }
}

async function exportCsv() {
  csvExporting.value = true
  try {
    const params: any = {}
    if (filterTargetType.value) params.targetType = filterTargetType.value
    if (filterAction.value) params.action = filterAction.value
    const res = await auditApi.exportLogsCsv(params)
    const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    ElMessage.success('CSV 已导出')
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || 'CSV 导出失败')
  } finally {
    csvExporting.value = false
  }
}

onMounted(fetchData)
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.title {
  font-size: 16px;
  font-weight: 600;
  margin-right: 12px;
}
.subtitle {
  color: #909399;
  font-size: 13px;
}
.header-actions {
  display: flex;
  gap: 8px;
}
.filters {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}
.mono {
  font-family: monospace;
  font-size: 12px;
}
.pagination {
  margin-top: 16px;
  justify-content: flex-end;
}
</style>
