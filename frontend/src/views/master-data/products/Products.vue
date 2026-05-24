<template>
  <div class="products">
    <el-card>
      <template #header>
        <span>产品管理</span>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="code" label="产品编码" width="120" />
        <el-table-column prop="name" label="产品名称" />
        <el-table-column prop="status" label="状态" width="120">
          <template #default="{ row }">
            <el-tag>{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="180" />
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { productApi } from '../../../api'
import type { Product } from '../../../types'

const loading = ref(false)
const tableData = ref<Product[]>([])

async function fetchData() {
  loading.value = true
  try {
    const res = await productApi.findAll()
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
