<template>
  <div class="work-centers">
    <el-row :gutter="16" class="stat-row">
      <el-col :span="6">
        <el-card shadow="hover">
          <div class="stat">
            <div class="stat-label">工作中心</div>
            <div class="stat-value">{{ summary.workCenterCount }}</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <div class="stat">
            <div class="stat-label">启用中</div>
            <div class="stat-value">{{ summary.activeCount }}</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <div class="stat">
            <div class="stat-label">在制工单</div>
            <div class="stat-value">{{ summary.openWorkOrderCount }}</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <div class="stat">
            <div class="stat-label">剩余总工时 (h)</div>
            <div class="stat-value">{{ summary.totalRemainingHours }}</div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-card>
      <template #header>
        <div class="card-header">
          <span>工作中心与产能负荷</span>
          <div class="header-actions">
            <el-button size="small" :icon="Refresh" @click="fetchAll">刷新</el-button>
            <el-button size="small" type="primary" @click="openCreate">新建工作中心</el-button>
          </div>
        </div>
      </template>

      <el-table :data="items" v-loading="loading">
        <el-table-column prop="code" label="编码" width="120" />
        <el-table-column label="名称" min-width="150">
          <template #default="{ row }">
            <span>{{ row.name }}</span>
            <el-tag v-if="row.status === 'UNREGISTERED'" type="info" size="small" style="margin-left: 8px">
              未建档
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="department" label="部门" width="120">
          <template #default="{ row }">{{ row.department || '-' }}</template>
        </el-table-column>
        <el-table-column label="日产能 (h)" width="110">
          <template #default="{ row }">{{ row.dailyCapacityHours ?? '-' }}</template>
        </el-table-column>
        <el-table-column prop="workOrderCount" label="在制工单" width="100" />
        <el-table-column prop="remainingHours" label="剩余工时 (h)" width="120" />
        <el-table-column label="负荷天数" width="110">
          <template #default="{ row }">
            <el-tag v-if="row.loadDays != null" :type="loadType(row.loadDays)" size="small">
              {{ row.loadDays }} 天
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag v-if="row.status === 'ACTIVE'" type="success">启用</el-tag>
            <el-tag v-else-if="row.status === 'INACTIVE'" type="info">停用</el-tag>
            <el-tag v-else type="warning">未建档</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <template v-if="row.id">
              <el-button size="small" link type="primary" @click="openEdit(row)">编辑</el-button>
              <el-button
                v-if="row.status === 'ACTIVE'"
                size="small"
                link
                type="danger"
                @click="deactivate(row)"
              >
                停用
              </el-button>
            </template>
            <span v-else>-</span>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog :title="editingId ? '编辑工作中心' : '新建工作中心'" v-model="dialogVisible" width="480px">
      <el-form :model="form" label-width="110px">
        <el-form-item label="编码">
          <el-input v-model="form.code" placeholder="如 CNC-01" :disabled="!!editingId" />
        </el-form-item>
        <el-form-item label="名称">
          <el-input v-model="form.name" placeholder="如 数控车削中心" />
        </el-form-item>
        <el-form-item label="部门">
          <el-input v-model="form.department" placeholder="如 机加车间" />
        </el-form-item>
        <el-form-item label="日产能 (h)">
          <el-input-number v-model="form.dailyCapacityHours" :min="0.5" :precision="1" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import { workCenterApi } from '../../../api'

const loading = ref(false)
const submitting = ref(false)
const items = ref<any[]>([])
const summary = ref({
  workCenterCount: 0,
  activeCount: 0,
  openWorkOrderCount: 0,
  totalRemainingHours: 0,
})

const dialogVisible = ref(false)
const editingId = ref('')
const form = ref({
  code: '',
  name: '',
  department: '',
  dailyCapacityHours: 8,
  description: '',
})

function errorMessage(error: any) {
  return error.response?.data?.message || error.message || '操作失败'
}

function loadType(days: number) {
  if (days >= 10) return 'danger'
  if (days >= 5) return 'warning'
  return 'success'
}

async function fetchAll() {
  loading.value = true
  try {
    const res = await workCenterApi.getCapacityLoad()
    items.value = res.data.items || []
    summary.value = res.data.summary || summary.value
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingId.value = ''
  form.value = { code: '', name: '', department: '', dailyCapacityHours: 8, description: '' }
  dialogVisible.value = true
}

function openEdit(row: any) {
  editingId.value = row.id
  form.value = {
    code: row.code,
    name: row.name,
    department: row.department || '',
    dailyCapacityHours: Number(row.dailyCapacityHours) || 8,
    description: '',
  }
  dialogVisible.value = true
}

async function submit() {
  if (!form.value.code.trim() || !form.value.name.trim()) {
    ElMessage.warning('编码与名称必填')
    return
  }
  submitting.value = true
  try {
    if (editingId.value) {
      await workCenterApi.update(editingId.value, form.value)
      ElMessage.success('工作中心已更新')
    } else {
      await workCenterApi.create(form.value)
      ElMessage.success('工作中心已创建')
    }
    dialogVisible.value = false
    await fetchAll()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

async function deactivate(row: any) {
  try {
    await ElMessageBox.confirm(`确定停用工作中心 ${row.code}？`, '提示', { type: 'warning' })
  } catch {
    return
  }
  try {
    await workCenterApi.deactivate(row.id)
    ElMessage.success('工作中心已停用')
    await fetchAll()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

onMounted(fetchAll)
</script>

<style scoped>
.stat-row {
  margin-bottom: 16px;
}

.stat {
  text-align: center;
}

.stat-label {
  color: #909399;
  font-size: 13px;
}

.stat-value {
  font-size: 24px;
  font-weight: 600;
  margin-top: 6px;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.header-actions {
  display: flex;
  gap: 8px;
}
</style>
