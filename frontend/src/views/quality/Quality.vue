<template>
  <div class="quality">
    <el-card>
      <template #header>
        <span>质量管理</span>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="inspectionNo" label="检验单号" width="150" />
        <el-table-column prop="sourceType" label="来源类型" width="120" />
        <el-table-column prop="inspectionType" label="检验类型" width="120" />
        <el-table-column prop="result" label="结果" width="120">
          <template #default="{ row }">
            <el-tag :type="row.result === 'PASS' ? 'success' : 'danger'">{{ row.result }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="inspectedAt" label="检验时间" width="180" />
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { qualityApi } from '../../api'
import type { InspectionRecord } from '../../types'

const loading = ref(false)
const tableData = ref<InspectionRecord[]>([])

async function fetchData() {
  loading.value = true
  try {
    const res = await qualityApi.findRecords()
    tableData.value = res.data
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchData()
})
</script>
