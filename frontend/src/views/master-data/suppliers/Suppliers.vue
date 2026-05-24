<template>
  <div class="suppliers">
    <el-card>
      <template #header>
        <span>供应商管理</span>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="code" label="供应商编码" width="120" />
        <el-table-column prop="name" label="供应商名称" />
        <el-table-column prop="type" label="类型" width="120" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'">
              {{ row.status === 'ACTIVE' ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { supplierApi } from '../../../api'
import type { Supplier } from '../../../types'

const loading = ref(false)
const tableData = ref<Supplier[]>([])

async function fetchData() {
  loading.value = true
  try {
    const res = await supplierApi.findAll()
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
