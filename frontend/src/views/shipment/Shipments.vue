<template>
  <div class="shipments">
    <el-card>
      <template #header>
        <span>发货管理</span>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="shipmentNo" label="发货单号" width="150" />
        <el-table-column prop="salesOrder.orderNo" label="销售订单" width="150" />
        <el-table-column prop="status" label="状态" width="120">
          <template #default="{ row }">
            <el-tag>{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="shippedAt" label="发货时间" width="180" />
        <el-table-column prop="logisticsNo" label="物流单号" width="150" />
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { shipmentApi } from '../../api'
import type { Shipment } from '../../types'

const loading = ref(false)
const tableData = ref<Shipment[]>([])

async function fetchData() {
  loading.value = true
  try {
    const res = await shipmentApi.findAll()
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
