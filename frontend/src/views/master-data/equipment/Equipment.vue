<template>
  <div class="equipment">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>设备管理</span>
          <div>
            <el-button @click="openPlans">保养计划</el-button>
            <el-button type="primary" @click="handleCreate">新建设备</el-button>
          </div>
        </div>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="code" label="设备编号" width="120" />
        <el-table-column prop="name" label="设备名称" />
        <el-table-column prop="type" label="设备类型" width="120" />
        <el-table-column prop="model" label="型号" width="120" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.status)">{{ getStatusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="280" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
            <el-button type="success" size="small" @click="openExecute(row)">保养</el-button>
            <el-button size="small" @click="openRecords(row)">记录</el-button>
            <el-button type="danger" size="small" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 设备新建/编辑 -->
    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="500px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="设备编号">
          <el-input v-model="form.code" :disabled="isEdit" />
        </el-form-item>
        <el-form-item label="设备名称">
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="设备类型">
          <el-select v-model="form.type" placeholder="请选择">
            <el-option label="加工中心" value="加工中心" />
            <el-option label="车床" value="车床" />
            <el-option label="铣床" value="铣床" />
            <el-option label="钻床" value="钻床" />
            <el-option label="检测设备" value="检测设备" />
            <el-option label="其他" value="其他" />
          </el-select>
        </el-form-item>
        <el-form-item label="型号">
          <el-input v-model="form.model" />
        </el-form-item>
        <el-form-item label="制造商">
          <el-input v-model="form.manufacturer" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status">
            <el-option label="启用" value="ACTIVE" />
            <el-option label="禁用" value="INACTIVE" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>

    <!-- 保养计划 -->
    <el-dialog v-model="plansDialogVisible" title="保养计划" width="960px">
      <div class="toolbar">
        <el-select v-model="planEquipmentFilter" placeholder="全部设备" clearable style="width: 220px" @change="fetchPlans">
          <el-option
            v-for="item in tableData"
            :key="item.id"
            :label="`${item.code} ${item.name}`"
            :value="item.id"
          />
        </el-select>
        <el-button type="primary" @click="openPlanForm()">新建计划</el-button>
      </div>
      <el-table :data="plans" v-loading="plansLoading">
        <el-table-column prop="planNo" label="计划编号" width="140" />
        <el-table-column label="设备" width="200">
          <template #default="{ row }">
            {{ row.equipment?.code }} {{ row.equipment?.name }}
          </template>
        </el-table-column>
        <el-table-column prop="name" label="保养项目" />
        <el-table-column prop="periodDays" label="周期(天)" width="90" />
        <el-table-column label="上次保养" width="120">
          <template #default="{ row }">{{ formatDate(row.lastMaintenanceAt) }}</template>
        </el-table-column>
        <el-table-column label="下次到期" width="140">
          <template #default="{ row }">
            <span>{{ formatDate(row.nextDueAt) }}</span>
            <el-tag v-if="isOverdue(row)" type="danger" size="small" style="margin-left: 6px">逾期</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'">
              {{ row.status === 'ACTIVE' ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button type="success" size="small" @click="openExecute(row.equipment, row)">执行保养</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>

    <!-- 新建保养计划 -->
    <el-dialog v-model="planFormVisible" title="新建保养计划" width="520px">
      <el-form :model="planForm" label-width="110px">
        <el-form-item label="设备">
          <el-select v-model="planForm.equipmentId" placeholder="请选择设备" style="width: 100%">
            <el-option
              v-for="item in tableData"
              :key="item.id"
              :label="`${item.code} ${item.name}`"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="保养项目">
          <el-input v-model="planForm.name" placeholder="如：主轴润滑保养" />
        </el-form-item>
        <el-form-item label="保养周期(天)">
          <el-input-number v-model="planForm.periodDays" :min="1" :step="1" />
        </el-form-item>
        <el-form-item label="下次保养日">
          <el-date-picker
            v-model="planForm.nextDueAt"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="不填则按周期自动计算"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="planForm.remarks" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="planFormVisible = false">取消</el-button>
        <el-button type="primary" @click="submitPlan">确定</el-button>
      </template>
    </el-dialog>

    <!-- 执行保养 -->
    <el-dialog v-model="executeVisible" title="执行保养" width="520px">
      <el-form :model="executeForm" label-width="100px">
        <el-form-item label="设备">
          <span>{{ executeEquipment?.code }} {{ executeEquipment?.name }}</span>
        </el-form-item>
        <el-form-item label="保养计划">
          <el-select v-model="executeForm.planId" clearable placeholder="不关联计划" style="width: 100%">
            <el-option
              v-for="item in equipmentPlans"
              :key="item.id"
              :label="`${item.planNo} ${item.name}`"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="保养类型">
          <el-select v-model="executeForm.type" style="width: 100%">
            <el-option label="例行保养" value="ROUTINE" />
            <el-option label="检修" value="REPAIR" />
            <el-option label="点检" value="INSPECTION" />
          </el-select>
        </el-form-item>
        <el-form-item label="执行人">
          <el-select v-model="executeForm.performedById" clearable placeholder="请选择执行人" style="width: 100%">
            <el-option
              v-for="item in employees"
              :key="item.id"
              :label="`${item.employeeNo} ${item.name}`"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="工时(小时)">
          <el-input-number v-model="executeForm.hours" :min="0" :precision="1" :step="0.5" />
        </el-form-item>
        <el-form-item label="保养结果">
          <el-select v-model="executeForm.result" style="width: 100%">
            <el-option label="正常" value="PASSED" />
            <el-option label="异常" value="ABNORMAL" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="executeForm.remarks" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="executeVisible = false">取消</el-button>
        <el-button type="primary" @click="submitExecute">确定</el-button>
      </template>
    </el-dialog>

    <!-- 保养记录 -->
    <el-drawer v-model="recordsDrawerVisible" :title="recordsTitle" size="720px">
      <el-table :data="records" v-loading="recordsLoading">
        <el-table-column prop="recordNo" label="记录编号" width="150" />
        <el-table-column label="类型" width="100">
          <template #default="{ row }">{{ getTypeText(row.type) }}</template>
        </el-table-column>
        <el-table-column label="计划" width="150">
          <template #default="{ row }">{{ row.plan?.planNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="执行人" width="100">
          <template #default="{ row }">{{ getEmployeeName(row.performedById) }}</template>
        </el-table-column>
        <el-table-column label="工时" width="80">
          <template #default="{ row }">{{ row.hours ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="结果" width="100">
          <template #default="{ row }">
            <el-tag :type="row.result === 'PASSED' ? 'success' : 'danger'">
              {{ row.result === 'PASSED' ? '正常' : '异常' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="保养时间" width="120">
          <template #default="{ row }">{{ formatDate(row.performedAt) }}</template>
        </el-table-column>
        <el-table-column prop="remarks" label="备注" />
      </el-table>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { equipmentApi, employeeApi } from '../../../api'
import type { Equipment } from '../../../types'
import { ElMessage, ElMessageBox } from 'element-plus'

const loading = ref(false)
const tableData = ref<Equipment[]>([])
const dialogVisible = ref(false)
const dialogTitle = ref('新建设备')
const isEdit = ref(false)

const form = reactive({
  id: '',
  code: '',
  name: '',
  type: '',
  model: '',
  manufacturer: '',
  status: 'ACTIVE',
})

// 保养计划
const plansDialogVisible = ref(false)
const plansLoading = ref(false)
const plans = ref<any[]>([])
const planEquipmentFilter = ref('')
const planFormVisible = ref(false)
const planForm = reactive({
  equipmentId: '',
  name: '',
  periodDays: 30,
  nextDueAt: '',
  remarks: '',
})

// 执行保养
const executeVisible = ref(false)
const executeEquipment = ref<any>(null)
const equipmentPlans = ref<any[]>([])
const executeForm = reactive({
  planId: '',
  type: 'ROUTINE',
  performedById: '',
  hours: undefined as number | undefined,
  result: 'PASSED',
  remarks: '',
})

// 保养记录
const recordsDrawerVisible = ref(false)
const recordsLoading = ref(false)
const records = ref<any[]>([])
const recordsTitle = ref('保养记录')
const employees = ref<any[]>([])

function getStatusType(status: string) {
  const map: Record<string, string> = {
    ACTIVE: 'success',
    INACTIVE: 'info',
  }
  return map[status] || 'info'
}

function getStatusText(status: string) {
  const map: Record<string, string> = {
    ACTIVE: '启用',
    INACTIVE: '禁用',
  }
  return map[status] || status
}

function getTypeText(type: string) {
  const map: Record<string, string> = {
    ROUTINE: '例行保养',
    REPAIR: '检修',
    INSPECTION: '点检',
  }
  return map[type] || type
}

function formatDate(value?: string) {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleDateString()
}

function isOverdue(plan: any) {
  return plan.status === 'ACTIVE' && plan.nextDueAt && new Date(plan.nextDueAt).getTime() <= Date.now()
}

function getEmployeeName(id?: string) {
  if (!id) return '-'
  return employees.value.find((e) => e.id === id)?.name || '-'
}

async function fetchData() {
  loading.value = true
  try {
    const res = await equipmentApi.findAll()
    tableData.value = res.data
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

async function fetchEmployees() {
  try {
    const res = await employeeApi.findAll({ status: 'ACTIVE' })
    employees.value = res.data
  } catch (error) {
    console.error(error)
  }
}

async function fetchPlans() {
  plansLoading.value = true
  try {
    const params: any = {}
    if (planEquipmentFilter.value) params.equipmentId = planEquipmentFilter.value
    const res = await equipmentApi.findMaintenancePlans(params)
    plans.value = res.data
  } catch (error) {
    console.error(error)
  } finally {
    plansLoading.value = false
  }
}

function openPlans() {
  plansDialogVisible.value = true
  fetchPlans()
}

function openPlanForm() {
  Object.assign(planForm, {
    equipmentId: planEquipmentFilter.value || '',
    name: '',
    periodDays: 30,
    nextDueAt: '',
    remarks: '',
  })
  planFormVisible.value = true
}

async function submitPlan() {
  if (!planForm.equipmentId) {
    ElMessage.warning('请选择设备')
    return
  }
  if (!planForm.name.trim()) {
    ElMessage.warning('请输入保养项目')
    return
  }
  try {
    await equipmentApi.createMaintenancePlan({ ...planForm })
    ElMessage.success('保养计划创建成功')
    planFormVisible.value = false
    fetchPlans()
  } catch (error: any) {
    console.error(error)
    ElMessage.error(error?.response?.data?.message || '创建失败')
  }
}

async function openExecute(equipment: any, plan?: any) {
  executeEquipment.value = equipment
  Object.assign(executeForm, {
    planId: plan?.id || '',
    type: 'ROUTINE',
    performedById: '',
    hours: undefined,
    result: 'PASSED',
    remarks: '',
  })
  try {
    const res = await equipmentApi.findMaintenancePlans({ equipmentId: equipment.id, status: 'ACTIVE' })
    equipmentPlans.value = res.data
  } catch (error) {
    console.error(error)
    equipmentPlans.value = []
  }
  executeVisible.value = true
}

async function submitExecute() {
  if (!executeEquipment.value) return
  try {
    const payload: any = {
      type: executeForm.type,
      result: executeForm.result,
      remarks: executeForm.remarks,
    }
    if (executeForm.planId) payload.planId = executeForm.planId
    if (executeForm.performedById) payload.performedById = executeForm.performedById
    if (executeForm.hours !== undefined && executeForm.hours !== null) payload.hours = executeForm.hours

    const res = await equipmentApi.executeMaintenance(executeEquipment.value.id, payload)
    ElMessage.success(`保养完成，记录号 ${res.data.recordNo}`)
    executeVisible.value = false
    fetchPlans()
  } catch (error: any) {
    console.error(error)
    ElMessage.error(error?.response?.data?.message || '执行保养失败')
  }
}

async function openRecords(equipment: any) {
  recordsTitle.value = `保养记录 - ${equipment.code} ${equipment.name}`
  recordsDrawerVisible.value = true
  recordsLoading.value = true
  try {
    const res = await equipmentApi.findMaintenanceRecords(equipment.id)
    records.value = res.data
  } catch (error) {
    console.error(error)
  } finally {
    recordsLoading.value = false
  }
}

function handleCreate() {
  dialogTitle.value = '新建设备'
  isEdit.value = false
  Object.assign(form, {
    id: '',
    code: '',
    name: '',
    type: '',
    model: '',
    manufacturer: '',
    status: 'ACTIVE',
  })
  dialogVisible.value = true
}

function handleEdit(row: Equipment) {
  dialogTitle.value = '编辑设备'
  isEdit.value = true
  Object.assign(form, {
    id: row.id,
    code: row.code,
    name: row.name,
    type: row.type || '',
    model: row.model || '',
    manufacturer: row.manufacturer || '',
    status: row.status,
  })
  dialogVisible.value = true
}

async function handleSubmit() {
  try {
    if (isEdit.value) {
      await equipmentApi.update(form.id, form)
      ElMessage.success('更新成功')
    } else {
      await equipmentApi.create(form)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    fetchData()
  } catch (error: any) {
    console.error(error)
    ElMessage.error(error?.response?.data?.message || '操作失败')
  }
}

async function handleDelete(row: Equipment) {
  try {
    await ElMessageBox.confirm('确定要删除该设备吗?', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await equipmentApi.delete(row.id)
    ElMessage.success('删除成功')
    fetchData()
  } catch (error: any) {
    if (error !== 'cancel') {
      console.error(error)
      ElMessage.error(error?.response?.data?.message || '删除失败')
    }
  }
}

onMounted(() => {
  fetchData()
  fetchEmployees()
})
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.toolbar {
  display: flex;
  justify-content: space-between;
  margin-bottom: 12px;
}
</style>
