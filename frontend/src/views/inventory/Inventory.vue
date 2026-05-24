<template>
  <div class="inventory">
    <el-card>
      <template #header>
        <span>库存管理</span>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="lotNo" label="批次号" width="150" />
        <el-table-column prop="material.name" label="物料" />
        <el-table-column prop="quantity" label="数量" width="100" />
        <el-table-column prop="availableQty" label="可用数量" width="100" />
        <el-table-column prop="status" label="状态" width="120">
          <template #default="{ row }">
            <el-tag>{{ row.status }}</el-tag>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { inventoryApi } from '../../api'
import type { MaterialLot } from '../../types'

const loading = ref(false)
const tableData = ref<MaterialLot[]>([])

async function fetchData() {
  loading.value = true
  try {
    const res = await inventoryApi.findLots()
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
