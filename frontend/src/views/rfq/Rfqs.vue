<template>
  <div class="rfqs">
    <el-card>
      <template #header>
        <span>询价管理</span>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="rfqNo" label="询价单号" width="150" />
        <el-table-column prop="customer.name" label="客户" />
        <el-table-column prop="productName" label="产品名称" />
        <el-table-column prop="quantity" label="数量" width="100" />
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
import { rfqApi } from '../../api'
import type { Rfq } from '../../types'

const loading = ref(false)
const tableData = ref<Rfq[]>([])

async function fetchData() {
  loading.value = true
  try {
    const res = await rfqApi.findAll()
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
