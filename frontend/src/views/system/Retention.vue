<template>
  <div class="retention">
    <el-card>
      <template #header>
        <div class="card-header">
          <div>
            <span class="title">质量记录保存期管理</span>
            <span class="subtitle">AS9100 记录保留台账 · 到期预警</span>
          </div>
          <div class="header-actions">
            <el-button @click="fetchData" :loading="loading">刷新</el-button>
          </div>
        </div>
      </template>

      <!-- 状态统计 -->
      <div class="summary">
        <div class="stat total">
          <div class="num">{{ summaryTotal }}</div>
          <div class="label">记录总数</div>
        </div>
        <div class="stat safe">
          <div class="num">{{ summary.safe }}</div>
          <div class="label">安全</div>
        </div>
        <div class="stat expiring">
          <div class="num">{{ summary.expiring }}</div>
          <div class="label">即将到期</div>
        </div>
        <div class="stat expired">
          <div class="num">{{ summary.expired }}</div>
          <div class="label">已到期</div>
        </div>
      </div>

      <!-- 筛选 -->
      <div class="filters">
        <el-select
          v-model="filterType"
          placeholder="记录类型"
          clearable
          style="width: 220px"
          @change="applyFilter"
        >
          <el-option v-for="t in types" :key="t.type" :label="t.label" :value="t.type" />
        </el-select>
        <el-select
          v-model="filterStatus"
          placeholder="状态"
          clearable
          style="width: 160px"
          @change="applyFilter"
        >
          <el-option label="安全" value="SAFE" />
          <el-option label="即将到期" value="EXPIRING" />
          <el-option label="已到期" value="EXPIRED" />
        </el-select>
        <el-button type="primary" @click="applyFilter">查询</el-button>
        <el-button @click="resetFilter">重置</el-button>
      </div>

      <el-table :data="items" v-loading="loading" border>
        <el-table-column prop="no" label="记录编号" min-width="180" />
        <el-table-column prop="typeLabel" label="类型" width="180" />
        <el-table-column label="基准日" width="170">
          <template #default="{ row }">{{ formatTime(row.refDate) }}</template>
        </el-table-column>
        <el-table-column label="保留年限" width="100">
          <template #default="{ row }">{{ row.retentionYears }} 年</template>
        </el-table-column>
        <el-table-column label="到期日" width="170">
          <template #default="{ row }">{{ formatTime(row.retentionUntil) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <el-tag :type="statusTag(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无保存期记录" />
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
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { retentionApi } from '../../api'

const loading = ref(false)
const items = ref<any[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(50)
const types = ref<any[]>([])
const summary = ref({ safe: 0, expiring: 0, expired: 0 })

const filterType = ref('')
const filterStatus = ref('')

const summaryTotal = computed(
  () => summary.value.safe + summary.value.expiring + summary.value.expired,
)

function statusLabel(s: string) {
  return ({ SAFE: '安全', EXPIRING: '即将到期', EXPIRED: '已到期' } as Record<string, string>)[s] || s
}

function statusTag(s: string) {
  return ({ SAFE: 'success', EXPIRING: 'warning', EXPIRED: 'danger' } as Record<string, any>)[s] || 'info'
}

function formatTime(value?: string) {
  if (!value) return '-'
  return new Date(value).toLocaleString('zh-CN', { hour12: false })
}

async function fetchConfig() {
  try {
    const res = await retentionApi.getConfig()
    types.value = res.data.types
  } catch {
    /* 配置加载失败不阻断主列表 */
  }
}

async function fetchData() {
  loading.value = true
  try {
    const res = await retentionApi.getRecords({
      type: filterType.value || undefined,
      status: filterStatus.value || undefined,
      limit: pageSize.value,
      skip: (page.value - 1) * pageSize.value,
    })
    items.value = res.data.items
    total.value = res.data.total
    summary.value = res.data.summary
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '保存期台账加载失败')
  } finally {
    loading.value = false
  }
}

function applyFilter() {
  page.value = 1
  fetchData()
}

function resetFilter() {
  filterType.value = ''
  filterStatus.value = ''
  page.value = 1
  fetchData()
}

function onSizeChange() {
  page.value = 1
  fetchData()
}

onMounted(() => {
  fetchConfig()
  fetchData()
})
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
.summary {
  display: flex;
  gap: 16px;
  margin-bottom: 16px;
}
.stat {
  flex: 1;
  padding: 16px;
  border-radius: 6px;
  text-align: center;
  color: #fff;
}
.stat .num {
  font-size: 24px;
  font-weight: 700;
}
.stat .label {
  font-size: 13px;
  opacity: 0.9;
  margin-top: 4px;
}
.stat.total {
  background: #409eff;
}
.stat.safe {
  background: #67c23a;
}
.stat.expiring {
  background: #e6a23c;
}
.stat.expired {
  background: #f56c6c;
}
.filters {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}
.pagination {
  margin-top: 16px;
  justify-content: flex-end;
}
</style>
