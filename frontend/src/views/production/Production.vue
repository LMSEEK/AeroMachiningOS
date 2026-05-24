<template>
  <div class="production">
    <el-card>
      <template #header>
        <span>生产订单</span>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="productionNo" label="生产单号" width="150" />
        <el-table-column prop="salesOrder.orderNo" label="销售订单" width="150" />
        <el-table-column prop="plannedQty" label="计划数量" width="100" />
        <el-table-column prop="completedQty" label="完成数量" width="100" />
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
import { productionOrderApi } from '../../api'
import type { ProductionOrder } from '../../types'

const loading = ref(false)
const tableData = ref<ProductionOrder[]>([])

async function fetchData() {
  loading.value = true
  try {
    const res = await productionOrderApi.findAll()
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
