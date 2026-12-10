<template>
  <div class="materials">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>物料管理</span>
          <el-button type="primary" @click="handleCreate">新建物料</el-button>
        </div>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="code" label="物料编码" width="120" />
        <el-table-column prop="name" label="物料名称" />
        <el-table-column prop="materialType" label="物料类型" width="120" />
        <el-table-column prop="specification" label="规格" />
        <el-table-column prop="unit" label="单位" width="80" />
        <el-table-column label="CoC 要求" width="100">
          <template #default="{ row }">
            <el-tag :type="row.cocRequired ? 'warning' : 'info'" size="small">
              {{ row.cocRequired ? '需 CoC' : '免 CoC' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'">
              {{ row.status === 'ACTIVE' ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
            <el-button type="danger" size="small" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="500px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="物料编码">
          <el-input v-model="form.code" />
        </el-form-item>
        <el-form-item label="物料名称">
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="物料类型">
          <el-select v-model="form.materialType" placeholder="请选择">
            <el-option label="原材料" value="原材料" />
            <el-option label="金属材料" value="金属材料" />
            <el-option label="辅助材料" value="辅助材料" />
            <el-option label="包装材料" value="包装材料" />
          </el-select>
        </el-form-item>
        <el-form-item label="规格">
          <el-input v-model="form.specification" />
        </el-form-item>
        <el-form-item label="单位">
          <el-input v-model="form.unit" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status">
            <el-option label="启用" value="ACTIVE" />
            <el-option label="禁用" value="INACTIVE" />
          </el-select>
        </el-form-item>
        <el-form-item label="合格证明">
          <el-switch v-model="form.cocRequired" active-text="需 CoC" inactive-text="免 CoC" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { materialApi } from '../../../api'
import type { Material } from '../../../types'
import { ElMessage, ElMessageBox } from 'element-plus'

const loading = ref(false)
const tableData = ref<Material[]>([])
const dialogVisible = ref(false)
const dialogTitle = ref('新建物料')
const isEdit = ref(false)

const form = reactive({
  id: '',
  code: '',
  name: '',
  materialType: '',
  specification: '',
  unit: '',
  status: 'ACTIVE',
  cocRequired: false,
})

async function fetchData() {
  loading.value = true
  try {
    const res = await materialApi.findAll()
    tableData.value = res.data
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

function handleCreate() {
  dialogTitle.value = '新建物料'
  isEdit.value = false
  Object.assign(form, {
    id: '',
    code: '',
    name: '',
    materialType: '',
    specification: '',
    unit: '',
    status: 'ACTIVE',
    cocRequired: false,
  })
  dialogVisible.value = true
}

function handleEdit(row: Material) {
  dialogTitle.value = '编辑物料'
  isEdit.value = true
  Object.assign(form, {
    id: row.id,
    code: row.code,
    name: row.name,
    materialType: row.materialType,
    specification: row.specification || '',
    unit: row.unit,
    status: row.status,
    cocRequired: !!row.cocRequired,
  })
  dialogVisible.value = true
}

async function handleSubmit() {
  try {
    if (isEdit.value) {
      await materialApi.update(form.id, form)
      ElMessage.success('更新成功')
    } else {
      await materialApi.create(form)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    fetchData()
  } catch (error) {
    console.error(error)
    ElMessage.error('操作失败')
  }
}

async function handleDelete(row: Material) {
  try {
    await ElMessageBox.confirm('确定要删除该物料吗?', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await materialApi.delete(row.id)
    ElMessage.success('删除成功')
    fetchData()
  } catch (error) {
    if (error !== 'cancel') {
      console.error(error)
      ElMessage.error('删除失败')
    }
  }
}

onMounted(() => {
  fetchData()
})
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>