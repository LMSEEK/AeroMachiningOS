<template>
  <div class="quotes">
    <el-card>
      <template #header>
        <span>报价管理</span>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="quoteNo" label="报价单号" width="150" />
        <el-table-column prop="rfqId" label="询价单" width="150" />
        <el-table-column prop="totalAmount" label="报价金额" width="120">
          <template #default="{ row }">
            ¥{{ row.totalAmount.toLocaleString() }}
          </template>
        </el-table-column>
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
import { quoteApi } from '../../api'
import type { Quote } from '../../types'

const loading = ref(false)
const tableData = ref<Quote[]>([])

async function fetchData() {
  loading.value = true
  try {
    const res = await quoteApi.findAll()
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
