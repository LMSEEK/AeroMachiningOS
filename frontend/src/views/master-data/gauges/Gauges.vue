<template>
  <div class="gauges">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>量具管理</span>
          <div>
            <el-input
              v-model="keyword"
              placeholder="搜索量具编号/名称"
              clearable
              style="width: 200px; margin-right: 8px"
            />
            <el-select v-model="filterStatus" style="width: 130px; margin-right: 8px">
              <el-option label="全部状态" value="" />
              <el-option label="在用" value="ACTIVE" />
              <el-option label="停用" value="OUT_OF_SERVICE" />
              <el-option label="已报废" value="SCRAPPED" />
            </el-select>
            <el-button type="primary" @click="handleCreate">新建量具</el-button>
          </div>
        </div>
      </template>

      <el-row :gutter="12" class="stats">
        <el-col :span="6">
          <div class="stat"><div class="stat-value">{{ tableData.length }}</div><div class="stat-label">量具总数</div></div>
        </el-col>
        <el-col :span="6">
          <div class="stat"><div class="stat-value">{{ activeCount }}</div><div class="stat-label">在用</div></div>
        </el-col>
        <el-col :span="6">
          <div class="stat stat-danger">
            <div class="stat-value">{{ overdueCount }}</div>
            <div class="stat-label">校准逾期</div>
          </div>
        </el-col>
        <el-col :span="6">
          <div class="stat"><div class="stat-value">{{ outOfServiceCount }}</div><div class="stat-label">停用/报废</div></div>
        </el-col>
      </el-row>

      <el-table :data="filteredData" v-loading="loading">
        <el-table-column prop="gaugeNo" label="量具编号" width="140" />
        <el-table-column prop="name" label="名称" min-width="140" />
        <el-table-column prop="type" label="类型" width="110" />
        <el-table-column prop="model" label="型号" width="110" />
        <el-table-column prop="range" label="量程" width="110" />
        <el-table-column prop="accuracy" label="精度" width="100" />
        <el-table-column prop="location" label="存放位置" width="110" />
        <el-table-column label="周期(天)" width="90">
          <template #default="{ row }">{{ row.calibrationCycleDays }}</template>
        </el-table-column>
        <el-table-column label="上次校准" width="120">
          <template #default="{ row }">{{ formatDate(row.lastCalibratedAt) }}</template>
        </el-table-column>
        <el-table-column label="下次校准" width="150">
          <template #default="{ row }">
            <span>{{ formatDate(row.nextCalibrationAt) }}</span>
            <el-tag v-if="isOverdue(row)" type="danger" size="small" style="margin-left: 6px">逾期</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="保管人" width="100">
          <template #default="{ row }">{{ getEmployeeName(row.custodianId) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="260" fixed="right">
          <template #default="{ row }">
            <el-button type="success" size="small" @click="openCalibrate(row)">校准</el-button>
            <el-button size="small" @click="openRecords(row)">记录</el-button>
            <el-button type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
            <el-button type="danger" size="small" :disabled="row.status === 'SCRAPPED'" @click="handleScrap(row)">报废</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 新建/编辑量具 -->
    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="560px">
      <el-form :model="form" label-width="110px">
        <el-form-item label="量具编号">
          <el-input v-model="form.gaugeNo" :disabled="isEdit" />
        </el-form-item>
        <el-form-item label="名称">
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="类型">
          <el-select v-model="form.type" style="width: 100%">
            <el-option label="卡尺" value="卡尺" />
            <el-option label="千分尺" value="千分尺" />
            <el-option label="百分表" value="百分表" />
            <el-option label="三坐标" value="三坐标" />
            <el-option label="塞规/环规" value="塞规/环规" />
            <el-option label="硬度计" value="硬度计" />
            <el-option label="其他" value="其他" />
          </el-select>
        </el-form-item>
        <el-form-item label="型号">
          <el-input v-model="form.model" />
        </el-form-item>
        <el-form-item label="制造商">
          <el-input v-model="form.manufacturer" />
        </el-form-item>
        <el-form-item label="量程">
          <el-input v-model="form.range" placeholder="如 0-150mm" />
        </el-form-item>
        <el-form-item label="精度">
          <el-input v-model="form.accuracy" placeholder="如 0.02mm" />
        </el-form-item>
        <el-form-item label="存放位置">
          <el-input v-model="form.location" />
        </el-form-item>
        <el-form-item label="校准周期(天)">
          <el-input-number v-model="form.calibrationCycleDays" :min="1" :step="1" />
        </el-form-item>
        <el-form-item label="下次校准日">
          <el-date-picker
            v-model="form.nextCalibrationAt"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="不填则按周期自动计算"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="保管人">
          <el-select v-model="form.custodianId" clearable placeholder="请选择保管人" style="width: 100%">
            <el-option
              v-for="item in employees"
              :key="item.id"
              :label="`${item.employeeNo} ${item.name}`"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item v-if="isEdit" label="状态">
          <el-select v-model="form.status" style="width: 100%">
            <el-option label="在用" value="ACTIVE" />
            <el-option label="停用" value="OUT_OF_SERVICE" />
            <el-option label="已报废" value="SCRAPPED" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remarks" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>

    <!-- 执行校准 -->
    <el-dialog v-model="calibrateVisible" title="执行校准" width="520px">
      <el-form :model="calibrateForm" label-width="100px">
        <el-form-item label="量具">
          <span>{{ calibrateGauge?.gaugeNo }} {{ calibrateGauge?.name }}</span>
        </el-form-item>
        <el-form-item label="校准日期">
          <el-date-picker
            v-model="calibrateForm.calibratedAt"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="默认今天"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="校准结果">
          <el-select v-model="calibrateForm.result" style="width: 100%">
            <el-option label="合格" value="PASSED" />
            <el-option label="限用" value="LIMITED" />
            <el-option label="不合格" value="FAILED" />
          </el-select>
        </el-form-item>
        <el-form-item label="证书编号">
          <el-input v-model="calibrateForm.certificateNo" />
        </el-form-item>
        <el-form-item label="校准人">
          <el-select v-model="calibrateForm.calibratedBy" clearable placeholder="请选择校准人" style="width: 100%">
            <el-option
              v-for="item in employees"
              :key="item.id"
              :label="`${item.employeeNo} ${item.name}`"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="校准费用">
          <el-input-number v-model="calibrateForm.cost" :min="0" :precision="2" :step="10" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="calibrateForm.remarks" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="calibrateVisible = false">取消</el-button>
        <el-button type="primary" @click="submitCalibrate">确定</el-button>
      </template>
    </el-dialog>

    <!-- 校准记录 -->
    <el-drawer v-model="recordsDrawerVisible" :title="recordsTitle" size="720px">
      <el-table :data="records" v-loading="recordsLoading">
        <el-table-column prop="recordNo" label="记录编号" width="150" />
        <el-table-column label="校准日期" width="120">
          <template #default="{ row }">{{ formatDate(row.calibratedAt) }}</template>
        </el-table-column>
        <el-table-column label="结果" width="100">
          <template #default="{ row }">
            <el-tag :type="resultType(row.result)">{{ resultLabel(row.result) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="certificateNo" label="证书编号" width="150" />
        <el-table-column label="校准人" width="100">
          <template #default="{ row }">{{ getEmployeeName(row.calibratedBy) }}</template>
        </el-table-column>
        <el-table-column label="费用" width="90">
          <template #default="{ row }">{{ row.cost ?? '-' }}</template>
        </el-table-column>
        <el-table-column prop="remarks" label="备注" />
      </el-table>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { gaugeApi, employeeApi } from '../../../api'
import { ElMessage, ElMessageBox } from 'element-plus'

const loading = ref(false)
const tableData = ref<any[]>([])
const keyword = ref('')
const filterStatus = ref('')

const dialogVisible = ref(false)
const dialogTitle = ref('新建量具')
const isEdit = ref(false)

const form = reactive({
  id: '',
  gaugeNo: '',
  name: '',
  type: '卡尺',
  model: '',
  manufacturer: '',
  range: '',
  accuracy: '',
  location: '',
  calibrationCycleDays: 365,
  nextCalibrationAt: '',
  custodianId: '',
  remarks: '',
  status: 'ACTIVE',
})

const calibrateVisible = ref(false)
const calibrateGauge = ref<any>(null)
const calibrateForm = reactive({
  calibratedAt: '',
  result: 'PASSED',
  certificateNo: '',
  calibratedBy: '',
  cost: undefined as number | undefined,
  remarks: '',
})

const recordsDrawerVisible = ref(false)
const recordsLoading = ref(false)
const records = ref<any[]>([])
const recordsTitle = ref('校准记录')
const employees = ref<any[]>([])

const filteredData = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return tableData.value.filter((row) => {
    if (filterStatus.value && row.status !== filterStatus.value) return false
    if (kw && !`${row.gaugeNo} ${row.name}`.toLowerCase().includes(kw)) return false
    return true
  })
})

const activeCount = computed(() => tableData.value.filter((g) => g.status === 'ACTIVE').length)
const outOfServiceCount = computed(
  () => tableData.value.filter((g) => g.status === 'OUT_OF_SERVICE' || g.status === 'SCRAPPED').length,
)
const overdueCount = computed(() => tableData.value.filter((g) => isOverdue(g)).length)

function isOverdue(gauge: any) {
  return (
    gauge.status !== 'SCRAPPED' &&
    gauge.nextCalibrationAt &&
    new Date(gauge.nextCalibrationAt).getTime() <= Date.now()
  )
}

function statusLabel(status: string) {
  const map: Record<string, string> = {
    ACTIVE: '在用',
    OUT_OF_SERVICE: '停用',
    SCRAPPED: '已报废',
  }
  return map[status] || status
}

function statusType(status: string) {
  const map: Record<string, string> = {
    ACTIVE: 'success',
    OUT_OF_SERVICE: 'warning',
    SCRAPPED: 'info',
  }
  return map[status] || 'info'
}

function resultLabel(result: string) {
  const map: Record<string, string> = {
    PASSED: '合格',
    LIMITED: '限用',
    FAILED: '不合格',
  }
  return map[result] || result
}

function resultType(result: string) {
  const map: Record<string, string> = {
    PASSED: 'success',
    LIMITED: 'warning',
    FAILED: 'danger',
  }
  return map[result] || 'info'
}

function formatDate(value?: string) {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleDateString()
}

function getEmployeeName(id?: string) {
  if (!id) return '-'
  return employees.value.find((e) => e.id === id)?.name || '-'
}

async function fetchData() {
  loading.value = true
  try {
    const res = await gaugeApi.findAll()
    tableData.value = res.data
  } catch (error) {
    console.error(error)
    ElMessage.error('加载量具列表失败')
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

function handleCreate() {
  dialogTitle.value = '新建量具'
  isEdit.value = false
  Object.assign(form, {
    id: '',
    gaugeNo: '',
    name: '',
    type: '卡尺',
    model: '',
    manufacturer: '',
    range: '',
    accuracy: '',
    location: '',
    calibrationCycleDays: 365,
    nextCalibrationAt: '',
    custodianId: '',
    remarks: '',
    status: 'ACTIVE',
  })
  dialogVisible.value = true
}

function handleEdit(row: any) {
  dialogTitle.value = '编辑量具'
  isEdit.value = true
  Object.assign(form, {
    id: row.id,
    gaugeNo: row.gaugeNo,
    name: row.name,
    type: row.type,
    model: row.model || '',
    manufacturer: row.manufacturer || '',
    range: row.range || '',
    accuracy: row.accuracy || '',
    location: row.location || '',
    calibrationCycleDays: row.calibrationCycleDays,
    nextCalibrationAt: row.nextCalibrationAt ? row.nextCalibrationAt.slice(0, 10) : '',
    custodianId: row.custodianId || '',
    remarks: row.remarks || '',
    status: row.status,
  })
  dialogVisible.value = true
}

async function handleSubmit() {
  if (!form.gaugeNo.trim() || !form.name.trim() || !form.type) {
    ElMessage.warning('请填写量具编号、名称和类型')
    return
  }
  try {
    if (isEdit.value) {
      await gaugeApi.update(form.id, { ...form })
      ElMessage.success('更新成功')
    } else {
      await gaugeApi.create({ ...form })
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    fetchData()
  } catch (error: any) {
    console.error(error)
    ElMessage.error(error?.response?.data?.message || '操作失败')
  }
}

async function openCalibrate(row: any) {
  calibrateGauge.value = row
  Object.assign(calibrateForm, {
    calibratedAt: '',
    result: 'PASSED',
    certificateNo: '',
    calibratedBy: '',
    cost: undefined,
    remarks: '',
  })
  calibrateVisible.value = true
}

async function submitCalibrate() {
  if (!calibrateGauge.value) return
  try {
    const payload: any = { result: calibrateForm.result, remarks: calibrateForm.remarks }
    if (calibrateForm.calibratedAt) payload.calibratedAt = calibrateForm.calibratedAt
    if (calibrateForm.certificateNo) payload.certificateNo = calibrateForm.certificateNo
    if (calibrateForm.calibratedBy) payload.calibratedBy = calibrateForm.calibratedBy
    if (calibrateForm.cost !== undefined && calibrateForm.cost !== null) payload.cost = calibrateForm.cost

    const res = await gaugeApi.calibrate(calibrateGauge.value.id, payload)
    ElMessage.success(`校准完成，记录号 ${res.data.recordNo}`)
    calibrateVisible.value = false
    fetchData()
  } catch (error: any) {
    console.error(error)
    ElMessage.error(error?.response?.data?.message || '校准失败')
  }
}

async function openRecords(row: any) {
  recordsTitle.value = `校准记录 - ${row.gaugeNo} ${row.name}`
  recordsDrawerVisible.value = true
  recordsLoading.value = true
  try {
    const res = await gaugeApi.findRecords(row.id)
    records.value = res.data
  } catch (error) {
    console.error(error)
  } finally {
    recordsLoading.value = false
  }
}

async function handleScrap(row: any) {
  try {
    await ElMessageBox.confirm(`确定要报废量具 ${row.gaugeNo} 吗?`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await gaugeApi.scrap(row.id)
    ElMessage.success('已报废')
    fetchData()
  } catch (error: any) {
    if (error !== 'cancel') {
      console.error(error)
      ElMessage.error(error?.response?.data?.message || '操作失败')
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
.stats {
  margin-bottom: 12px;
}
.stat {
  border: 1px solid #ebeef5;
  border-radius: 4px;
  padding: 12px;
  text-align: center;
}
.stat-danger .stat-value {
  color: #f56c6c;
}
.stat-value {
  font-size: 22px;
  font-weight: 600;
  color: #303133;
}
.stat-label {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}
</style>
