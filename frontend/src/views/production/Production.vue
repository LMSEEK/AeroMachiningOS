<template>
  <div class="production">
    <el-tabs v-model="activeTab" @tab-change="onTabChange">
      <el-tab-pane label="生产订单" name="orders">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>生产订单</span>
              <el-button size="small" :icon="Refresh" @click="fetchProductionOrders">刷新</el-button>
            </div>
          </template>
          <el-table :data="productionOrders" v-loading="loadingOrders">
            <el-table-column prop="productionNo" label="生产单号" width="160" />
            <el-table-column label="销售订单" width="160">
              <template #default="{ row }">{{ row.salesOrder?.orderNo || '-' }}</template>
            </el-table-column>
            <el-table-column prop="plannedQty" label="计划数量" width="100" />
            <el-table-column prop="completedQty" label="完成数量" width="100" />
            <el-table-column label="状态" width="120">
              <template #default="{ row }">
                <el-tag :type="mapStatusType(row.status)">{{ mapStatus(row.status) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" min-width="180">
              <template #default="{ row }">
                <el-button
                  v-if="row.status === 'CREATED' || row.status === 'PLANNED'"
                  size="small"
                  type="primary"
                  link
                  @click="handleReleaseOrder(row)"
                >
                  释放
                </el-button>
                <el-button size="small" link @click="showOrderWorkOrders(row)">查看工单</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="工单" name="work-orders">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>工单</span>
              <div class="header-actions">
                <el-select
                  v-model="workOrderStatusFilter"
                  placeholder="全部状态"
                  clearable
                  size="small"
                  style="width: 140px"
                  @change="fetchWorkOrders"
                >
                  <el-option v-for="s in statusOptions" :key="s.value" :label="s.label" :value="s.value" />
                </el-select>
                <el-button size="small" @click="openHoursAnalysis">工时分析</el-button>
                <el-button size="small" :loading="exporting" @click="exportWorkOrders">导出 CSV</el-button>
                <el-button size="small" :icon="Refresh" @click="fetchWorkOrders">刷新</el-button>
              </div>
            </div>
          </template>
          <el-table :data="workOrders" v-loading="loadingWorkOrders">
            <el-table-column prop="workOrderNo" label="工单号" width="150" />
            <el-table-column label="生产单号" width="150">
              <template #default="{ row }">{{ row.productionOrder?.productionNo || '-' }}</template>
            </el-table-column>
            <el-table-column label="工序" min-width="160">
              <template #default="{ row }">{{ row.operationNo }} {{ row.operationName }}</template>
            </el-table-column>
            <el-table-column label="工作中心" width="110">
              <template #default="{ row }">{{ row.workCenter || '-' }}</template>
            </el-table-column>
            <el-table-column label="标准工时" width="90">
              <template #default="{ row }">{{ row.standardHours ?? '-' }}</template>
            </el-table-column>
            <el-table-column label="实际工时" width="90">
              <template #default="{ row }">{{ Number(row.actualHours ?? 0) }}</template>
            </el-table-column>
            <el-table-column label="检验/标识" width="140">
              <template #default="{ row }">
                <el-tag v-if="row.inspectionRequired" type="warning" size="small" style="margin-right: 4px">需检验</el-tag>
                <el-tag v-if="row.isKeyOperation" type="danger" size="small" style="margin-right: 4px">关键</el-tag>
                <el-tag v-if="row.isSpecialProcess" type="success" size="small">特殊</el-tag>
                <span v-if="!row.inspectionRequired && !row.isKeyOperation && !row.isSpecialProcess">-</span>
              </template>
            </el-table-column>
            <el-table-column prop="plannedQty" label="计划" width="80" />
            <el-table-column prop="goodQty" label="合格" width="80" />
            <el-table-column label="序列号" min-width="170">
              <template #default="{ row }">
                <el-tooltip
                  v-if="row.units?.length"
                  :content="row.units.map((unit: any) => unit.serialNo).join('、')"
                  placement="top"
                >
                  <el-tag size="small" type="success">
                    {{ row.units.length }} 件 · {{ row.units[0].serialNo }}{{ row.units.length > 1 ? ' …' : '' }}
                  </el-tag>
                </el-tooltip>
                <span v-else class="muted">-</span>
              </template>
            </el-table-column>
            <el-table-column prop="defectQty" label="不良" width="80" />
            <el-table-column label="操作员" width="110">
              <template #default="{ row }">{{ operatorName(row.operatorId) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="110">
              <template #default="{ row }">
                <el-tag :type="mapStatusType(row.status)">{{ mapStatus(row.status) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" min-width="300">
              <template #default="{ row }">
                <template v-if="row.status === 'CREATED'">
                  <el-button size="small" type="primary" link @click="openDispatchDialog(row)">派工</el-button>
                  <el-button size="small" link type="danger" @click="doAction(row, 'cancel')">取消</el-button>
                </template>
                <template v-else-if="row.status === 'DISPATCHED'">
                  <el-button size="small" type="primary" link @click="doAction(row, 'start')">开工</el-button>
                  <el-button size="small" link type="danger" @click="doAction(row, 'cancel')">取消</el-button>
                </template>
                <template v-else-if="row.status === 'RUNNING'">
                  <el-button size="small" type="success" link @click="openReportDialog(row)">报工</el-button>
                  <el-button size="small" link @click="doAction(row, 'pause')">暂停</el-button>
                  <el-button size="small" link type="warning" @click="doAction(row, 'hold')">挂起</el-button>
                  <el-button size="small" link type="primary" @click="doAction(row, 'complete')">完工</el-button>
                  <el-button size="small" link type="danger" @click="doAction(row, 'scrap')">报废</el-button>
                </template>
                <template v-else-if="row.status === 'PAUSED'">
                  <el-button size="small" type="primary" link @click="doAction(row, 'resume')">继续</el-button>
                  <el-button size="small" link type="danger" @click="doAction(row, 'cancel')">取消</el-button>
                </template>
                <template v-else-if="row.status === 'QC_HOLD'">
                  <el-button size="small" type="primary" link @click="doAction(row, 'releaseFromHold')">解除挂起</el-button>
                  <el-button size="small" link type="success" @click="doAction(row, 'complete')">完工</el-button>
                  <el-button size="small" link type="danger" @click="doAction(row, 'scrap')">报废</el-button>
                </template>
                <el-button size="small" link @click="openBindLotDialog(row)">绑定批次</el-button>
                <el-button size="small" link type="primary" @click="openConsumeDialog(row)">消耗批次</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <!-- 派工 -->
    <el-dialog v-model="dispatchVisible" title="工单派工" width="460px">
      <el-form label-width="90px">
        <el-form-item label="工单">
          <span>{{ dispatchTarget?.workOrderNo }}</span>
        </el-form-item>
        <el-form-item label="操作员">
          <el-select v-model="dispatchOperatorId" placeholder="请选择在职操作员" filterable style="width: 100%">
            <el-option
              v-for="emp in employees"
              :key="emp.id"
              :label="`${emp.employeeNo} ${emp.name} · ${emp.department}`"
              :value="emp.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dispatchVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitDispatch">确认派工</el-button>
      </template>
    </el-dialog>

    <!-- 报工 -->
    <el-dialog v-model="reportVisible" title="生产报工" width="480px">
      <el-form :model="reportForm" label-width="90px">
        <el-form-item label="工单">
          <span>{{ reportForm.workOrderNo }}</span>
        </el-form-item>
        <el-form-item label="合格数量">
          <el-input-number v-model="reportForm.goodQty" :min="0" :precision="0" />
        </el-form-item>
        <el-form-item label="不良数量">
          <el-input-number v-model="reportForm.defectQty" :min="0" :precision="0" />
        </el-form-item>
        <el-form-item label="实际工时">
          <el-input-number v-model="reportForm.actualHours" :min="0" :precision="1" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="reportForm.remarks" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reportVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitReport">提交</el-button>
      </template>
    </el-dialog>

    <!-- 绑定材料批次 -->
    <el-dialog v-model="bindLotVisible" title="绑定材料批次" width="480px">
      <el-form label-width="90px">
        <el-form-item label="工单">
          <span>{{ bindLotTarget?.workOrderNo }}</span>
        </el-form-item>
        <el-form-item label="材料批次">
          <el-select v-model="selectedLotId" placeholder="请选择批次" filterable style="width: 100%">
            <el-option
              v-for="lot in lots"
              :key="lot.id"
              :label="`${lot.lotNo} · ${lot.material?.code || ''} · 炉号 ${lot.heatNo || '-'}`"
              :value="lot.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="bindLotVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitBindLot">确定</el-button>
      </template>
    </el-dialog>

    <!-- 工单批次消耗 -->
    <el-dialog v-model="consumeVisible" title="工单批次消耗" width="720px" destroy-on-close>
      <el-form label-width="90px">
        <el-form-item label="工单">
          <span>{{ consumeTarget?.workOrderNo }}</span>
        </el-form-item>
      </el-form>
      <el-table :data="consumeTarget?.lotConsumptions || []" border size="small" max-height="220">
        <el-table-column label="批次号" width="180">
          <template #default="{ row }">{{ row.materialLot?.lotNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="物料" min-width="150">
          <template #default="{ row }">{{ row.materialLot?.material?.name || '-' }}</template>
        </el-table-column>
        <el-table-column label="消耗数量" width="100">
          <template #default="{ row }">{{ row.quantity }}</template>
        </el-table-column>
        <el-table-column label="消耗时间" width="170">
          <template #default="{ row }">{{ formatTime(row.consumedAt) }}</template>
        </el-table-column>
        <el-table-column label="备注" min-width="120">
          <template #default="{ row }">{{ row.remarks || '-' }}</template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无批次消耗记录" :image-size="60" />
        </template>
      </el-table>
      <el-divider content-position="left">新增消耗</el-divider>
      <el-form label-width="90px">
        <el-form-item label="材料批次" required>
          <el-select v-model="consumeForm.materialLotId" placeholder="请选择在库批次" filterable style="width: 100%">
            <el-option
              v-for="lot in consumeLots"
              :key="lot.id"
              :label="`${lot.lotNo} · ${lot.material?.name || ''} · 可用 ${lot.quantity} · 炉号 ${lot.heatNo || '-'}`"
              :value="lot.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="消耗数量" required>
          <el-input-number v-model="consumeForm.quantity" :min="0.01" :precision="2" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="consumeForm.remarks" placeholder="选填，如领料单号/炉批号核对" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="consumeVisible = false">关闭</el-button>
        <el-button type="primary" :loading="submitting" @click="submitConsume">登记消耗</el-button>
      </template>
    </el-dialog>

    <!-- 工时差异分析 -->
    <el-dialog v-model="hoursVisible" title="工时差异分析（按工作中心）" width="760px">
      <el-table :data="hoursSummary" v-loading="hoursLoading" size="small">
        <el-table-column prop="workCenter" label="工作中心" width="120" />
        <el-table-column prop="workOrderCount" label="工单数" width="80" />
        <el-table-column prop="plannedQty" label="计划数量" width="100" />
        <el-table-column prop="standardHoursTotal" label="标准总工时" width="110" />
        <el-table-column prop="actualHoursTotal" label="实际总工时" width="110" />
        <el-table-column label="工时差异" width="110">
          <template #default="{ row }">
            <el-tag :type="row.varianceHours > 0 ? 'danger' : 'success'" size="small">
              {{ row.varianceHours > 0 ? '+' : '' }}{{ row.varianceHours }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="效率" width="90">
          <template #default="{ row }">{{ row.efficiencyRate != null ? row.efficiencyRate + '%' : '-' }}</template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import { productionOrderApi, inventoryApi, employeeApi } from '../../api'
import type { ProductionOrder, WorkOrder, MaterialLot } from '../../types'

const activeTab = ref('orders')

const loadingOrders = ref(false)
const productionOrders = ref<ProductionOrder[]>([])

const loadingWorkOrders = ref(false)
const workOrders = ref<WorkOrder[]>([])
const workOrderStatusFilter = ref('')
const exporting = ref(false)

const submitting = ref(false)

const statusOptions = [
  { label: '已创建', value: 'CREATED' },
  { label: '已派工', value: 'DISPATCHED' },
  { label: '进行中', value: 'RUNNING' },
  { label: '已暂停', value: 'PAUSED' },
  { label: '质检挂起', value: 'QC_HOLD' },
  { label: '已完工', value: 'COMPLETED' },
  { label: '已报废', value: 'SCRAPPED' },
  { label: '已取消', value: 'CANCELLED' },
]

const statusLabelMap: Record<string, string> = {
  CREATED: '已创建',
  PLANNED: '已计划',
  DISPATCHED: '已派工',
  RUNNING: '进行中',
  PAUSED: '已暂停',
  QC_HOLD: '质检挂起',
  COMPLETED: '已完工',
  SCRAPPED: '已报废',
  CANCELLED: '已取消',
}

function mapStatus(status: string) {
  return statusLabelMap[status] || status
}

function mapStatusType(status: string) {
  const map: Record<string, string> = {
    CREATED: 'info',
    PLANNED: 'info',
    DISPATCHED: 'warning',
    RUNNING: 'primary',
    PAUSED: 'warning',
    QC_HOLD: 'danger',
    COMPLETED: 'success',
    SCRAPPED: 'danger',
    CANCELLED: 'info',
  }
  return (map[status] || 'info') as any
}

function errorMessage(error: any) {
  const msg = error?.response?.data?.message
  if (Array.isArray(msg)) return msg.join('; ')
  return msg || error?.message || '操作失败'
}

async function fetchProductionOrders() {
  loadingOrders.value = true
  try {
    const res = await productionOrderApi.findAll()
    productionOrders.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    loadingOrders.value = false
  }
}

async function fetchWorkOrders() {
  loadingWorkOrders.value = true
  try {
    const params = workOrderStatusFilter.value ? { status: workOrderStatusFilter.value } : undefined
    const res = await productionOrderApi.findWorkOrders(params)
    workOrders.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    loadingWorkOrders.value = false
  }
}

function onTabChange(name: string | number) {
  if (name === 'work-orders' && workOrders.value.length === 0) {
    fetchWorkOrders()
  }
}

/** 按当前筛选条件导出工单 CSV */
async function exportWorkOrders() {
  exporting.value = true
  try {
    const params = workOrderStatusFilter.value ? { status: workOrderStatusFilter.value } : undefined
    const res = await productionOrderApi.exportWorkOrdersCsv(params)
    const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `work-orders-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
    ElMessage.success('工单 CSV 已导出')
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    exporting.value = false
  }
}

// ── 工时分析 ──
const hoursVisible = ref(false)
const hoursLoading = ref(false)
const hoursSummary = ref<any[]>([])

async function openHoursAnalysis() {
  hoursVisible.value = true
  hoursLoading.value = true
  try {
    const res = await productionOrderApi.getWorkHoursSummary()
    hoursSummary.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    hoursLoading.value = false
  }
}

async function handleReleaseOrder(row: ProductionOrder) {
  try {
    await productionOrderApi.release(row.id)
    ElMessage.success('生产订单已释放')
    fetchProductionOrders()
    fetchWorkOrders()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

function showOrderWorkOrders(row: ProductionOrder) {
  activeTab.value = 'work-orders'
  workOrderStatusFilter.value = ''
  loadingWorkOrders.value = true
  productionOrderApi
    .findWorkOrders({ productionOrderId: row.id })
    .then((res) => {
      workOrders.value = res.data
    })
    .catch((error) => ElMessage.error(errorMessage(error)))
    .finally(() => {
      loadingWorkOrders.value = false
    })
}

const actionMap: Record<string, { label: string; fn: (id: string) => Promise<any> }> = {
  start: { label: '开工', fn: (id) => productionOrderApi.startWorkOrder(id) },
  pause: { label: '暂停', fn: (id) => productionOrderApi.pauseWorkOrder(id) },
  resume: { label: '继续', fn: (id) => productionOrderApi.resumeWorkOrder(id) },
  complete: { label: '完工', fn: (id) => productionOrderApi.completeWorkOrder(id) },
  cancel: { label: '取消', fn: (id) => productionOrderApi.cancelWorkOrder(id) },
  releaseFromHold: { label: '解除挂起', fn: (id) => productionOrderApi.releaseFromHold(id) },
}

async function doAction(row: WorkOrder, action: string) {
  if (action === 'hold' || action === 'scrap') {
    try {
      const { value } = await ElMessageBox.prompt(
        `请输入${action === 'hold' ? '挂起' : '报废'}原因`,
        action === 'hold' ? '挂起工单' : '报废工单',
        { inputPlaceholder: '必填', inputValidator: (v) => (!!v && v.trim().length > 0) || '原因不能为空' },
      )
      if (action === 'hold') {
        await productionOrderApi.holdWorkOrder(row.id, value)
      } else {
        await productionOrderApi.scrapWorkOrder(row.id, value)
      }
      ElMessage.success(`${action === 'hold' ? '挂起' : '报废'}成功`)
      await refreshAll()
    } catch (error: any) {
      if (error === 'cancel' || error === 'close') return
      ElMessage.error(errorMessage(error))
    }
    return
  }

  const conf = actionMap[action]
  if (!conf) return
  try {
    await ElMessageBox.confirm(`确认对工单 ${row.workOrderNo} 执行「${conf.label}」？`, '操作确认', { type: 'warning' })
  } catch {
    return
  }

  try {
    await conf.fn(row.id)
    ElMessage.success(`${conf.label}成功`)
    await refreshAll()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

async function refreshAll() {
  await Promise.all([fetchProductionOrders(), fetchWorkOrders()])
}

// ── 派工 ──
const dispatchVisible = ref(false)
const dispatchTarget = ref<WorkOrder | null>(null)
const dispatchOperatorId = ref('')
const employees = ref<any[]>([])

function operatorName(operatorId?: string) {
  if (!operatorId) return '-'
  const emp = employees.value.find((e) => e.id === operatorId)
  return emp ? emp.name : '-'
}

async function loadEmployees() {
  try {
    const res = await employeeApi.findAll({ status: 'ACTIVE' })
    employees.value = res.data
  } catch (error) {
    console.error(error)
  }
}

async function openDispatchDialog(row: WorkOrder) {
  dispatchTarget.value = row
  dispatchOperatorId.value = row.operatorId || ''
  dispatchVisible.value = true
  if (employees.value.length === 0) {
    await loadEmployees()
  }
}

async function submitDispatch() {
  if (!dispatchTarget.value || !dispatchOperatorId.value) {
    ElMessage.warning('请选择操作员')
    return
  }
  submitting.value = true
  try {
    await productionOrderApi.dispatchWorkOrder(dispatchTarget.value.id, dispatchOperatorId.value)
    ElMessage.success('派工成功')
    dispatchVisible.value = false
    await refreshAll()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

// ── 报工 ──
const reportVisible = ref(false)
const reportForm = ref({
  workOrderId: '',
  workOrderNo: '',
  goodQty: 0,
  defectQty: 0,
  actualHours: 0,
  remarks: '',
})

function openReportDialog(row: WorkOrder) {
  reportForm.value = {
    workOrderId: row.id,
    workOrderNo: row.workOrderNo,
    goodQty: 0,
    defectQty: 0,
    actualHours: 0,
    remarks: '',
  }
  reportVisible.value = true
}

async function submitReport() {
  const { workOrderId, goodQty, defectQty, actualHours, remarks } = reportForm.value
  if (goodQty + defectQty <= 0) {
    ElMessage.warning('合格与不良数量之和必须大于 0')
    return
  }
  submitting.value = true
  try {
    const res = await productionOrderApi.reportProduction({
      workOrderId,
      goodQty,
      defectQty,
      actualHours: actualHours || undefined,
      remarks: remarks || undefined,
    })
    if (res.data?.blockedByInspection || res.data?.blockedByKeyCharacteristic) {
      ElMessage.warning(res.data.message || '存在未完成的检验或关键特性，工单暂不自动完工')
    } else {
      ElMessage.success('报工成功')
    }
    reportVisible.value = false
    await refreshAll()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

// ── 绑定批次 ──
const bindLotVisible = ref(false)
const bindLotTarget = ref<WorkOrder | null>(null)
const selectedLotId = ref('')
const lots = ref<MaterialLot[]>([])

async function openBindLotDialog(row: WorkOrder) {
  bindLotTarget.value = row
  selectedLotId.value = ''
  bindLotVisible.value = true
  try {
    const res = await inventoryApi.findLots({ status: 'INSTOCK' })
    lots.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

async function submitBindLot() {
  if (!bindLotTarget.value || !selectedLotId.value) {
    ElMessage.warning('请选择材料批次')
    return
  }
  submitting.value = true
  try {
    await productionOrderApi.bindMaterialLot(bindLotTarget.value.id, selectedLotId.value)
    ElMessage.success('批次绑定成功')
    bindLotVisible.value = false
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

// ── 批次消耗 ──
const consumeVisible = ref(false)
const consumeTarget = ref<WorkOrder | null>(null)
const consumeLots = ref<MaterialLot[]>([])
const consumeForm = reactive({ materialLotId: '', quantity: 1, remarks: '' })

async function loadConsumeLots() {
  try {
    const res = await inventoryApi.findLots({ status: 'INSTOCK' })
    consumeLots.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

async function openConsumeDialog(row: WorkOrder) {
  consumeTarget.value = row
  consumeForm.materialLotId = ''
  consumeForm.quantity = 1
  consumeForm.remarks = ''
  consumeVisible.value = true
  await loadConsumeLots()
}

async function submitConsume() {
  if (!consumeTarget.value || !consumeForm.materialLotId) {
    ElMessage.warning('请选择消耗批次')
    return
  }
  if (!consumeForm.quantity || consumeForm.quantity <= 0) {
    ElMessage.warning('消耗数量必须大于 0')
    return
  }
  submitting.value = true
  try {
    const targetId = consumeTarget.value.id
    await productionOrderApi.consumeLot(targetId, {
      materialLotId: consumeForm.materialLotId,
      quantity: consumeForm.quantity,
      remarks: consumeForm.remarks || undefined,
    })
    ElMessage.success('批次消耗已登记')
    await fetchWorkOrders()
    consumeTarget.value = workOrders.value.find((item) => item.id === targetId) || consumeTarget.value
    consumeForm.materialLotId = ''
    consumeForm.quantity = 1
    consumeForm.remarks = ''
    await loadConsumeLots()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

function formatTime(value?: string) {
  if (!value) return '-'
  return new Date(value).toLocaleString('zh-CN', { hour12: false })
}

onMounted(() => {
  fetchProductionOrders()
  loadEmployees()
})
</script>

<style scoped>
.muted {
  color: #909399;
  font-size: 12px;
}
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.header-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>
