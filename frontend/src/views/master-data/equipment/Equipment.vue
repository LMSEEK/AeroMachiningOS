<template>
  <div class="equipment">
    <el-card>
      <template #header>
        <span>设备管理</span>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="equipmentNo" label="设备编号" width="120" />
        <el-table-column prop="name" label="设备名称" />
        <el-table-column prop="type" label="设备类型" width="120" />
        <el-table-column prop="workCenter" label="工作中心" width="120" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.status)">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { equipmentApi } from '../../../api'
import type { Equipment } from '../../../types'

const loading = ref(false)
const tableData = ref<Equipment[]>([])

function getStatusType(status: string) {
  const map: Record<string, string> = {
    IDLE: 'info',
    RUNNING: 'success',
    MAINTENANCE: 'warning',
  }
  return map[status] || 'info'
}

async function fetchData() {
  loading.value = true
  try {
    const res = await equipmentApi.findAll()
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
