<template>
  <div class="trace-timeline">
    <el-card shadow="never">
      <template #header>
        <span>序列号全链路时间轴 / Serial Number Timeline</span>
      </template>

      <!-- 搜索栏 -->
      <el-form :inline="true" @submit.prevent="onSearch">
        <el-form-item label="序列号 / SN">
          <el-input
            v-model="serialNo"
            placeholder="输入产品序列号，如 SN-2026-0001"
            clearable
            @keyup.enter="onSearch"
            style="width: 320px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="onSearch">
            查询追溯
          </el-button>
        </el-form-item>
      </el-form>

      <!-- 结果摘要 -->
      <el-descriptions v-if="result" :column="3" border style="margin-top: 16px">
        <el-descriptions-item label="序列号">{{ result.serialNo }}</el-descriptions-item>
        <el-descriptions-item label="产品">{{ result.product }}</el-descriptions-item>
        <el-descriptions-item label="当前状态">
          <el-tag :type="statusTagType(result.status)">{{ statusText(result.status) }}</el-tag>
        </el-descriptions-item>
      </el-descriptions>

      <!-- 时间轴 -->
      <el-timeline v-if="result?.events?.length" style="margin-top: 24px">
        <el-timeline-item
          v-for="(event, idx) in result.events"
          :key="idx"
          :timestamp="formatTime(event.time)"
          :type="event.status === 'completed' ? 'success' : event.status === 'current' ? 'primary' : 'info'"
          :hollow="event.status !== 'completed'"
        >
          <el-card shadow="hover">
            <h4 style="margin: 0 0 8px">{{ event.title }}</h4>
            <p style="margin: 0; color: #666; font-size: 13px">{{ event.description }}</p>
            <el-tag size="small" style="margin-top: 8px">{{ event.type }}</el-tag>
          </el-card>
        </el-timeline-item>
      </el-timeline>

      <el-empty v-else-if="searched && !loading" description="未找到该序列号的追溯数据" />
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'

const serialNo = ref('')
const loading = ref(false)
const searched = ref(false)
const result = ref<any>(null)

async function onSearch() {
  if (!serialNo.value.trim()) {
    ElMessage.warning('请输入序列号')
    return
  }
  loading.value = true
  searched.value = true
  try {
    const res = await api.get(`/traceability/timeline/${encodeURIComponent(serialNo.value.trim())}`)
    result.value = res.data
  } catch (err: any) {
    result.value = null
    ElMessage.error(err.response?.data?.message || '查询失败')
  } finally {
    loading.value = false
  }
}

function formatTime(iso: string) {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function statusText(status: string) {
  const map: Record<string, string> = {
    IN_PROCESS: '在制',
    COMPLETED: '已完工',
    SHIPPED: '已发货',
    SCRAPPED: '已报废',
  }
  return map[status] || status
}

function statusTagType(status: string) {
  const map: Record<string, string> = {
    IN_PROCESS: 'warning',
    COMPLETED: 'success',
    SHIPPED: 'primary',
    SCRAPPED: 'danger',
  }
  return map[status] || 'info'
}
</script>

<style scoped>
.trace-timeline {
  padding: 16px;
}
</style>
