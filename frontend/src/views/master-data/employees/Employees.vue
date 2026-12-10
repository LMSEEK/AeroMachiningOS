<template>
  <div class="employees">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>员工管理</span>
          <el-button type="primary" @click="handleCreate">新建员工</el-button>
        </div>
      </template>

      <el-form :inline="true" class="filter-form">
        <el-form-item label="部门">
          <el-select v-model="filters.department" placeholder="全部部门" clearable style="width: 160px" @change="fetchData">
            <el-option v-for="d in departments" :key="d" :label="d" :value="d" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="filters.status" placeholder="全部状态" clearable style="width: 140px" @change="fetchData">
            <el-option label="在职" value="ACTIVE" />
            <el-option label="停用" value="INACTIVE" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="employeeNo" label="工号" width="140" />
        <el-table-column prop="name" label="姓名" width="140" />
        <el-table-column prop="department" label="部门" />
        <el-table-column prop="position" label="岗位" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'">
              {{ row.status === 'ACTIVE' ? '在职' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="handleEdit(row)">编辑</el-button>
            <el-button
              v-if="row.status === 'ACTIVE'"
              link
              type="danger"
              @click="handleDelete(row)"
            >停用</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑员工' : '新建员工'" width="500px">
      <el-form ref="formRef" :model="form" label-width="90px">
        <el-form-item label="工号" prop="employeeNo">
          <el-input v-model="form.employeeNo" :disabled="isEdit" />
        </el-form-item>
        <el-form-item label="姓名" prop="name">
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="部门" prop="department">
          <el-input v-model="form.department" />
        </el-form-item>
        <el-form-item label="岗位" prop="position">
          <el-input v-model="form.position" />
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
import { employeeApi } from '../../../api'
import { ElMessage, ElMessageBox } from 'element-plus'

interface Employee {
  id: string
  employeeNo: string
  name: string
  department: string
  position: string
  status: string
}

const departments = ['生产部', '质量部', '技术部', '采购部', '销售部', '财务部', '仓储部']

const loading = ref(false)
const tableData = ref<Employee[]>([])
const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref()
const currentId = ref('')

const filters = reactive({
  department: '',
  status: '',
})

const form = reactive({
  employeeNo: '',
  name: '',
  department: '',
  position: '',
})

async function fetchData() {
  loading.value = true
  try {
    const res = await employeeApi.findAll({
      department: filters.department || undefined,
      status: filters.status || undefined,
    })
    tableData.value = res.data
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

function handleReset() {
  filters.department = ''
  filters.status = ''
  fetchData()
}

function handleCreate() {
  isEdit.value = false
  Object.assign(form, { employeeNo: '', name: '', department: '', position: '' })
  dialogVisible.value = true
}

function handleEdit(row: Employee) {
  isEdit.value = true
  currentId.value = row.id
  Object.assign(form, {
    employeeNo: row.employeeNo,
    name: row.name,
    department: row.department,
    position: row.position,
  })
  dialogVisible.value = true
}

async function handleSubmit() {
  if (!form.employeeNo || !form.name || !form.department || !form.position) {
    ElMessage.warning('请填写完整信息')
    return
  }
  try {
    if (isEdit.value) {
      await employeeApi.update(currentId.value, {
        name: form.name,
        department: form.department,
        position: form.position,
      })
      ElMessage.success('更新成功')
    } else {
      await employeeApi.create(form)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    fetchData()
  } catch (error: any) {
    ElMessage.error(error?.response?.data?.message || '操作失败')
  }
}

async function handleDelete(row: Employee) {
  try {
    await ElMessageBox.confirm(`确定停用员工 ${row.name}?`, '提示', {
      type: 'warning',
    })
    await employeeApi.delete(row.id)
    ElMessage.success('已停用')
    fetchData()
  } catch {
    // cancelled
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
.filter-form {
  margin-bottom: 4px;
}
</style>
