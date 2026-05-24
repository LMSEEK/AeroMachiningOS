<template>
  <div class="sales-orders">
    <el-card>
      <template #header>
        <span>销售订单</span>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="orderNo" label="订单号" width="150" />
        <el-table-column prop="customer.name" label="客户" />
        <el-table-column prop="quantity" label="数量" width="80" />
        <el-table-column prop="totalAmount" label="订单金额" width="120">
          <template #default="{ row }">
            ¥{{ row.totalAmount.toLocaleString() }}
          </template>
        </el-table-column>
        <el-table-column prop="requiredDate" label="要求交期" width="120" />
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
import { salesOrderApi } from '../../api'
import type { SalesOrder } from '../../types'

const loading = ref(false)
const tableData = ref<SalesOrder[]>([])

async function fetchData() {
  loading.value = true
  try {
    const res = await salesOrderApi.findAll()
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
