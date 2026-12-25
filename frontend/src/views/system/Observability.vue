<template>
  <div class="observability">
    <el-card shadow="never">
      <template #header>
        <span>系统可观测性 / Observability</span>
        <el-radio-group v-model="windowSec" size="small" style="margin-left: 16px" @change="refresh">
          <el-radio-button :value="60">1分钟</el-radio-button>
          <el-radio-button :value="300">5分钟</el-radio-button>
          <el-radio-button :value="600">10分钟</el-radio-button>
        </el-radio-group>
        <el-button size="small" style="float: right" @click="refresh" :loading="loading">刷新</el-button>
      </template>

      <!-- 核心指标卡片 -->
      <el-row :gutter="16" v-if="data">
        <el-col :span="6">
          <el-card shadow="hover">
            <div class="metric-card">
              <div class="metric-value">{{ data.qps }}</div>
              <div class="metric-label">QPS（每秒请求）</div>
            </div>
          </el-card>
        </el-col>
        <el-col :span="6">
          <el-card shadow="hover">
            <div class="metric-card">
              <div class="metric-value">{{ data.totalRequests }}</div>
              <div class="metric-label">总请求数（{{ data.windowSeconds }}秒）</div>
            </div>
          </el-card>
        </el-col>
        <el-col :span="6">
          <el-card shadow="hover">
            <div class="metric-card">
              <div class="metric-value" :class="{ 'text-danger': data.errorRate > 5 }">{{ data.errorRate }}%</div>
              <div class="metric-label">错误率</div>
            </div>
          </el-card>
        </el-col>
        <el-col :span="6">
          <el-card shadow="hover">
            <div class="metric-card">
              <div class="metric-value" :class="{ 'text-warning': data.slowRequests > 0 }">{{ data.slowRequests }}</div>
              <div class="metric-label">慢请求（>1s）</div>
            </div>
          </el-card>
        </el-col>
      </el-row>

      <!-- 延迟分布 -->
      <el-row :gutter="16" style="margin-top: 16px" v-if="data">
        <el-col :span="24">
          <el-card shadow="hover">
            <h4>延迟分布 / Latency</h4>
            <el-descriptions :column="4" border>
              <el-descriptions-item label="平均">{{ data.avgDuration }}ms</el-descriptions-item>
              <el-descriptions-item label="P50">{{ data.p50 }}ms</el-descriptions-item>
              <el-descriptions-item label="P95">{{ data.p95 }}ms</el-descriptions-item>
              <el-descriptions-item label="P99">{{ data.p99 }}ms</el-descriptions-item>
            </el-descriptions>
          </el-card>
        </el-col>
      </el-row>

      <!-- Top 路径 -->
      <el-row :gutter="16" style="margin-top: 16px" v-if="data">
        <el-col :span="12">
          <el-card shadow="hover">
            <h4>Top 10 请求路径</h4>
            <el-table :data="data.topPaths" size="small" stripe>
              <el-table-column prop="path" label="路径" />
              <el-table-column prop="count" label="次数" width="80" />
              <el-table-column prop="avgDuration" label="平均耗时(ms)" width="120" />
              <el-table-column prop="errors" label="错误" width="80" />
            </el-table>
          </el-card>
        </el-col>
        <el-col :span="12">
          <el-card shadow="hover">
            <h4>慢请求 Top 10（>1s）</h4>
            <el-table :data="data.slowTop" size="small" stripe>
              <el-table-column prop="time" label="时间" width="160" />
              <el-table-column prop="method" label="方法" width="60" />
              <el-table-column prop="path" label="路径" show-overflow-tooltip />
              <el-table-column prop="duration" label="耗时(ms)" width="100" />
            </el-table>
          </el-card>
        </el-col>
      </el-row>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'

const windowSec = ref(60)
const loading = ref(false)
const data = ref<any>(null)

async function refresh() {
  loading.value = true
  try {
    const res = await api.get(`/metrics/summary?seconds=${windowSec.value}`)
    data.value = res.data
  } catch (err: any) {
    ElMessage.error(err.response?.data?.message || '获取指标失败')
  } finally {
    loading.value = false
  }
}

onMounted(refresh)
</script>

<style scoped>
.observability {
  padding: 16px;
}
.metric-card {
  text-align: center;
  padding: 16px;
}
.metric-value {
  font-size: 32px;
  font-weight: bold;
  color: #409eff;
}
.metric-label {
  margin-top: 8px;
  color: #666;
  font-size: 13px;
}
.text-danger {
  color: #f56c6c;
}
.text-warning {
  color: #e6a23c;
}
</style>
