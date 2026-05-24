<template>
  <div class="purchase">
    <el-card>
      <template #header>
        <span>采购管理</span>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="poNo" label="采购单号" width="150" />
        <el-table-column prop="supplier.name" label="供应商" />
        <el-table-column prop="status" label="状态" width="120">
          <template #default="{ row }">
            <el-tag>{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="orderDate" label="订单日期" width="120" />
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { purchaseOrderApi } from '../../api'
import type { PurchaseOrder } from '../../types'

const loading = ref(false)
const tableData = ref<PurchaseOrder[]>([])

async function fetchData() {
  loading.value = true
  try {
    const res = await purchaseOrderApi.findAll()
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
