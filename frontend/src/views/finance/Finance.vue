<template>
  <div class="finance">
    <el-card>
      <template #header>
        <span>财务管理</span>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="invoiceNo" label="发票号" width="150" />
        <el-table-column prop="salesOrder.orderNo" label="销售订单" width="150" />
        <el-table-column prop="amount" label="金额" width="120">
          <template #default="{ row }">
            ¥{{ row.amount.toLocaleString() }}
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="120">
          <template #default="{ row }">
            <el-tag>{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="issuedAt" label="开票日期" width="180" />
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { financeApi } from '../../api'
import type { Invoice } from '../../types'

const loading = ref(false)
const tableData = ref<Invoice[]>([])

async function fetchData() {
  loading.value = true
  try {
    const res = await financeApi.findInvoices()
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
