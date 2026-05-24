<template>
  <div class="outsourcing">
    <el-card>
      <template #header>
        <span>外协管理</span>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="outsourcingNo" label="外协单号" width="150" />
        <el-table-column prop="supplier.name" label="供应商" />
        <el-table-column prop="processName" label="工序名称" />
        <el-table-column prop="quantity" label="数量" width="80" />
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

const loading = ref(false)
const tableData = ref<any[]>([])

async function fetchData() {
  loading.value = true
  try {
    // TODO: call outsourcing API
    // const res = await outsourcingApi.findAll()
    // tableData.value = res.data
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
