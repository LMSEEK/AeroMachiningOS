<template>
  <div class="shipments">
    <el-card>
      <template #header>
        <div class="card-header">
          <div>
            <span class="title">发货管理</span>
            <span class="subtitle">发货确认后自动生成应收发票</span>
          </div>
          <div class="header-actions">
            <el-button type="primary" @click="openCreate">新建发货单</el-button>
            <el-button @click="fetchData" :loading="loading">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table :data="tableData" v-loading="loading" border>
        <el-table-column prop="shipmentNo" label="发货单号" width="170" />
        <el-table-column label="销售订单" width="150">
          <template #default="{ row }">{{ row.salesOrder?.orderNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="客户" min-width="140">
          <template #default="{ row }">{{ row.salesOrder?.customer?.name || '-' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="放行" width="160">
          <template #default="{ row }">
            <el-tag :type="row.releaseStatus === 'RELEASED' ? 'success' : 'info'" size="small">
              {{ row.releaseStatus === 'RELEASED' ? '已放行' : '待放行' }}
            </el-tag>
            <div v-if="row.cocNo" class="doc-no">{{ row.cocNo }}</div>
          </template>
        </el-table-column>
        <el-table-column prop="logisticsNo" label="物流单号" width="150">
          <template #default="{ row }">{{ row.logisticsNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="发货时间" width="170">
          <template #default="{ row }">{{ formatTime(row.shippedAt) }}</template>
        </el-table-column>
        <el-table-column label="签收时间" width="170">
          <template #default="{ row }">{{ formatTime(row.signedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="330" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openItems(row)">批次明细</el-button>
            <el-button v-if="canShip(row)" link type="warning" @click="openRelease(row)">放行/文件</el-button>
            <el-button v-if="canShip(row) && row.releaseStatus === 'RELEASED'" link type="success" @click="ship(row)">确认发货</el-button>
            <el-button v-else-if="canShip(row)" link disabled>待放行</el-button>
            <el-button v-if="row.status === 'SHIPPED'" link type="primary" @click="openSign(row)">登记签收</el-button>
            <el-button v-if="row.status === 'SIGNED'" link disabled>已完成</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无发货单，可选择已释放的销售订单创建" />
        </template>
      </el-table>
    </el-card>

    <!-- 新建发货单 -->
    <el-dialog v-model="createVisible" title="新建发货单" width="520px" destroy-on-close>
      <el-form :model="createForm" label-width="90px">
        <el-form-item label="销售订单" required>
          <el-select v-model="createForm.salesOrderId" placeholder="请选择已释放的销售订单" style="width: 100%">
            <el-option
              v-for="order in releasedOrders"
              :key="order.id"
              :label="`${order.orderNo} · ${order.customer?.name || ''} · 数量 ${order.quantity}`"
              :value="order.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="物流单号">
          <el-input v-model="createForm.logisticsNo" placeholder="选填" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="createForm.remarks" type="textarea" :rows="2" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>

    <!-- 发货批次/序列明细 -->
    <el-drawer v-model="itemsVisible" :title="`发货明细 · ${currentShipment?.shipmentNo || ''}`" size="760px">
      <div v-loading="itemsLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="发货前必须登记成品批次号或序列号，发货时将校验明细是否存在"
          class="items-tip"
        />
        <el-table :data="currentShipment?.items || []" border size="small">
          <el-table-column label="工单号" width="160">
            <template #default="{ row }">{{ row.workOrder?.workOrderNo || '-' }}</template>
          </el-table-column>
          <el-table-column label="产品" min-width="150">
            <template #default="{ row }">{{ row.workOrder?.product?.name || '-' }}</template>
          </el-table-column>
          <el-table-column label="成品批次号" width="150">
            <template #default="{ row }">{{ row.lotNo || '-' }}</template>
          </el-table-column>
          <el-table-column label="序列号" width="140">
            <template #default="{ row }">{{ row.serialNo || '-' }}</template>
          </el-table-column>
          <el-table-column label="单件绑定" min-width="150">
            <template #default="{ row }">
              <template v-if="row.units?.length">
                <el-tag
                  v-for="unit in row.units"
                  :key="unit.id"
                  size="small"
                  type="success"
                  class="unit-tag"
                >{{ unit.serialNo }}</el-tag>
              </template>
              <span v-else class="muted">-</span>
            </template>
          </el-table-column>
          <el-table-column label="数量" width="90">
            <template #default="{ row }">{{ row.quantity }}</template>
          </el-table-column>
          <el-table-column label="备注" min-width="120">
            <template #default="{ row }">{{ row.remarks || '-' }}</template>
          </el-table-column>
          <el-table-column label="操作" width="70" fixed="right">
            <template #default="{ row }">
              <el-button
                v-if="canEditItems"
                link
                type="danger"
                @click="removeItem(row)"
              >
                删除
              </el-button>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="暂无发货明细，请先登记成品批次/序列号" :image-size="60" />
          </template>
        </el-table>

        <el-divider content-position="left">新增明细</el-divider>
        <el-form v-if="canEditItems" label-width="90px">
          <el-form-item label="完工工单" required>
            <el-select v-model="itemForm.workOrderId" placeholder="请选择本订单已完工工单" filterable style="width: 100%">
              <el-option
                v-for="wo in detailWorkOrders"
                :key="wo.id"
                :label="`${wo.workOrderNo} · ${wo.operationName} · 合格 ${wo.goodQty}`"
                :value="wo.id"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="成品批次号">
            <el-input v-model="itemForm.lotNo" placeholder="批次号与序列号至少填写一项" />
          </el-form-item>
          <el-form-item label="序列号">
            <el-input v-model="itemForm.serialNo" placeholder="序列化产品请输入已完工 SN，系统自动绑定单件" />
          </el-form-item>
          <el-form-item label="数量" required>
            <el-input-number v-model="itemForm.quantity" :min="1" :precision="0" />
          </el-form-item>
          <el-form-item label="备注">
            <el-input v-model="itemForm.remarks" placeholder="选填" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="itemSubmitting" @click="submitItem">登记明细</el-button>
          </el-form-item>
        </el-form>
        <el-alert v-else type="warning" :closable="false" title="已发货或已签收，明细不可修改" />
      </div>
    </el-drawer>

    <!-- 产品放行与交付文件包 -->
    <el-drawer v-model="releaseVisible" :title="`产品放行 / 交付文件包 · ${currentShipment?.shipmentNo || ''}`" size="900px">
      <div v-loading="releaseLoading">
        <el-alert
          v-if="releaseBlockers.length"
          type="error"
          :closable="false"
          show-icon
          class="release-alert"
        >
          <template #title>存在 {{ releaseBlockers.length }} 项放行阻断，暂不能生成 CoC</template>
          <ul class="blocker-list">
            <li v-for="(blocker, index) in releaseBlockers" :key="index">{{ blocker }}</li>
          </ul>
        </el-alert>
        <el-alert
          v-else
          type="success"
          :closable="false"
          show-icon
          title="终检、关键特性、FAI、NCR 与材料证书校验通过，可以放行"
          class="release-alert"
        />

        <el-descriptions :column="2" border size="small" class="release-desc">
          <el-descriptions-item label="放行状态">
            <el-tag :type="releaseInfo.releaseStatus === 'RELEASED' ? 'success' : 'info'" size="small">
              {{ releaseInfo.releaseStatus === 'RELEASED' ? '已放行' : '待放行' }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="CoC 编号">{{ releaseInfo.cocNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="授权放行代表">{{ releaseInfo.authorizedRep || '-' }}</el-descriptions-item>
          <el-descriptions-item label="放行时间">{{ formatTime(releaseInfo.releasedAt) }}</el-descriptions-item>
          <el-descriptions-item label="销售订单">{{ releaseInfo.salesOrderNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="客户">{{ releaseInfo.customerName || '-' }}</el-descriptions-item>
        </el-descriptions>

        <el-form v-if="releaseInfo.releaseStatus !== 'RELEASED'" label-width="110px" class="release-form">
          <el-form-item label="授权放行代表">
            <el-input v-model="releaseForm.authorizedRep" placeholder="默认当前登录人，可填写客户指定代表" />
          </el-form-item>
          <el-form-item label="放行说明">
            <el-input v-model="releaseForm.remarks" type="textarea" :rows="2" placeholder="选填，如客户代表批准依据" />
          </el-form-item>
          <el-form-item>
            <el-button
              type="primary"
              :loading="releaseSubmitting"
              :disabled="releaseBlockers.length > 0"
              @click="submitRelease"
            >
              生成 CoC 并放行
            </el-button>
          </el-form-item>
        </el-form>

        <el-divider content-position="left">交付文件包</el-divider>
        <el-table :data="releaseDocuments" border size="small">
          <el-table-column label="类型" width="130">
            <template #default="{ row }">{{ docTypeLabel(row.docType) }}</template>
          </el-table-column>
          <el-table-column prop="docNo" label="文件编号" min-width="150" />
          <el-table-column prop="title" label="名称" min-width="220" show-overflow-tooltip>
            <template #default="{ row }">{{ row.title || '-' }}</template>
          </el-table-column>
          <el-table-column label="签发/生效" width="110">
            <template #default="{ row }">{{ formatTime(row.issuedAt).slice(0, 10) }}</template>
          </el-table-column>
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.verified ? 'success' : 'warning'" size="small">
                {{ row.verified ? '有效' : '待确认' }}
              </el-tag>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="尚未放行，文件包将在放行后自动生成" :image-size="60" />
          </template>
        </el-table>

        <el-divider content-position="left">放行证据明细</el-divider>
        <div class="package-section">
          <div class="section-title">检验记录</div>
          <el-table :data="releaseInspections" border size="small">
            <el-table-column prop="inspectionNo" label="检验单号" width="150" />
            <el-table-column prop="inspectionType" label="类型" width="130" />
            <el-table-column label="结论" width="100">
              <template #default="{ row }">{{ inspectionResultLabel(row.result) }}</template>
            </el-table-column>
            <el-table-column label="检验时间" min-width="150">
              <template #default="{ row }">{{ formatTime(row.inspectedAt || row.createdAt) }}</template>
            </el-table-column>
          </el-table>
        </div>
        <div class="package-section">
          <div class="section-title">不合格单（NCR）</div>
          <el-table :data="releaseNcrs" border size="small">
            <el-table-column prop="ncrNo" label="NCR 单号" width="150" />
            <el-table-column prop="status" label="状态" width="100" />
            <el-table-column prop="disposition" label="处置" min-width="130">
              <template #default="{ row }">{{ row.disposition || '-' }}</template>
            </el-table-column>
            <el-table-column prop="description" label="描述" min-width="200" show-overflow-tooltip />
          </el-table>
        </div>
        <div class="package-section">
          <div class="section-title">首件检验 FAI</div>
          <el-table :data="releaseFais" border size="small">
            <el-table-column prop="faiNo" label="FAI 单号" width="150" />
            <el-table-column prop="status" label="状态" width="110" />
            <el-table-column label="批准时间" min-width="150">
              <template #default="{ row }">{{ formatTime(row.approvedAt) }}</template>
            </el-table-column>
          </el-table>
        </div>
        <div class="package-section">
          <div class="section-title">材料合格证明</div>
          <el-table :data="releaseCerts" border size="small">
            <el-table-column prop="certNo" label="证书编号" width="160" />
            <el-table-column prop="certType" label="类型" width="100" />
            <el-table-column prop="lotNo" label="材料批次" width="180" />
            <el-table-column label="校验" width="100">
              <template #default="{ row }">
                <el-tag :type="row.verified ? 'success' : 'warning'" size="small">
                  {{ row.verified ? '已校验' : '未校验' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="物料" min-width="160">
              <template #default="{ row }">{{ row.materialCode }} {{ row.materialName }}</template>
            </el-table-column>
            <template #empty>
              <el-empty description="该订单工单未消耗材料批次" :image-size="50" />
            </template>
          </el-table>
        </div>
      </div>
    </el-drawer>

    <!-- 签收 -->
    <el-dialog v-model="signVisible" title="登记签收" width="480px" destroy-on-close>
      <el-form :model="signForm" label-width="90px">
        <el-form-item label="发货单号">
          <span>{{ signForm.shipmentNo }}</span>
        </el-form-item>
        <el-form-item label="物流单号">
          <el-input v-model="signForm.logisticsNo" placeholder="可补充回填" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="signForm.remarks" type="textarea" :rows="2" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="signVisible = false">取消</el-button>
        <el-button type="primary" :loading="signing" @click="submitSign">确认签收</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { salesOrderApi, shipmentApi, productionOrderApi } from '../../api'
import type { SalesOrder, Shipment, WorkOrder } from '../../types'

const loading = ref(false)
const creating = ref(false)
const signing = ref(false)
const tableData = ref<Shipment[]>([])
const allOrders = ref<SalesOrder[]>([])

const createVisible = ref(false)
const createForm = reactive({
  salesOrderId: '',
  logisticsNo: '',
  remarks: '',
})

const signVisible = ref(false)
const currentShipment = ref<Shipment | null>(null)
const signForm = reactive({
  shipmentNo: '',
  logisticsNo: '',
  remarks: '',
})

const itemsVisible = ref(false)
const itemsLoading = ref(false)
const itemSubmitting = ref(false)
const detailWorkOrders = ref<WorkOrder[]>([])
const itemForm = reactive({
  workOrderId: '',
  lotNo: '',
  serialNo: '',
  quantity: 1,
  remarks: '',
})

const releaseVisible = ref(false)
const releaseLoading = ref(false)
const releaseSubmitting = ref(false)
const releaseInfo = ref<any>({})
const releaseBlockers = ref<string[]>([])
const releaseDocuments = ref<any[]>([])
const releaseInspections = ref<any[]>([])
const releaseNcrs = ref<any[]>([])
const releaseFais = ref<any[]>([])
const releaseCerts = ref<any[]>([])
const releaseForm = reactive({ authorizedRep: '', remarks: '' })

const canEditItems = computed(
  () => !!currentShipment.value && ['READY', 'PREPARING'].includes(currentShipment.value.status),
)

const releasedOrders = computed(() =>
  allOrders.value.filter((order) => order.status === 'RELEASED'),
)

const STATUS_LABELS: Record<string, string> = {
  READY: '待发货',
  PREPARING: '备货中',
  SHIPPED: '已发货',
  SIGNED: '已签收',
}

function statusLabel(status: string) {
  return STATUS_LABELS[status] || status
}

function statusType(status: string) {
  switch (status) {
    case 'READY':
      return 'warning'
    case 'SHIPPED':
      return 'primary'
    case 'SIGNED':
      return 'success'
    default:
      return 'info'
  }
}

function canShip(shipment: Shipment) {
  return ['READY', 'PREPARING'].includes(shipment.status)
}

function formatTime(value?: string) {
  if (!value) return '-'
  return new Date(value).toLocaleString('zh-CN', { hour12: false })
}

async function fetchData() {
  loading.value = true
  try {
    const [shipmentRes, orderRes] = await Promise.all([
      shipmentApi.findAll(),
      salesOrderApi.findAll(),
    ])
    tableData.value = shipmentRes.data
    allOrders.value = orderRes.data
  } catch (error) {
    console.error(error)
    ElMessage.error('发货数据加载失败')
  } finally {
    loading.value = false
  }
}

function openCreate() {
  createForm.salesOrderId = ''
  createForm.logisticsNo = ''
  createForm.remarks = ''
  createVisible.value = true
}

async function submitCreate() {
  if (!createForm.salesOrderId) {
    ElMessage.warning('请选择销售订单')
    return
  }
  creating.value = true
  try {
    await shipmentApi.create({
      salesOrderId: createForm.salesOrderId,
      logisticsNo: createForm.logisticsNo || undefined,
      remarks: createForm.remarks || undefined,
    })
    ElMessage.success('发货单已创建')
    createVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '创建失败')
  } finally {
    creating.value = false
  }
}

// ── 产品放行与交付文件包 ──
const DOC_TYPE_LABELS: Record<string, string> = {
  COC: '产品合格证 CoC',
  INSPECTION_REPORT: '检验报告',
  MATERIAL_CERT: '材料证书',
  FAI_REPORT: '首件检验 FAI',
  NCR: '不合格品处置',
  OTHER: '其他文件',
}

function docTypeLabel(value?: string) {
  return DOC_TYPE_LABELS[value || ''] || value || '-'
}

function inspectionResultLabel(value?: string) {
  return (
    { PASSED: '合格', FAILED: '不合格', WAIVED: '让步放行', REWORK: '返工' } as Record<string, string>
  )[value || ''] || value || '-'
}

function applyReleaseCheck(data: any) {
  releaseInfo.value = data?.shipment || {}
  releaseBlockers.value = data?.blockers || []
  releaseDocuments.value = data?.documents || []
  releaseInspections.value = data?.inspections || []
  releaseNcrs.value = data?.ncrs || []
  releaseFais.value = data?.faiReports || []
  releaseCerts.value = data?.materialCertificates || []
}

async function loadRelease(id: string) {
  releaseLoading.value = true
  try {
    const res = await shipmentApi.releaseCheck(id)
    applyReleaseCheck(res.data)
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '放行检查失败')
  } finally {
    releaseLoading.value = false
  }
}

async function openRelease(shipment: Shipment) {
  currentShipment.value = shipment
  releaseInfo.value = {}
  releaseBlockers.value = []
  releaseDocuments.value = []
  releaseInspections.value = []
  releaseNcrs.value = []
  releaseFais.value = []
  releaseCerts.value = []
  releaseForm.authorizedRep = shipment.authorizedRep || ''
  releaseForm.remarks = ''
  releaseVisible.value = true
  await loadRelease(shipment.id)
}

async function submitRelease() {
  if (!currentShipment.value) return
  if (releaseBlockers.value.length > 0) {
    ElMessage.warning('存在放行阻断项，不能放行')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认对发货单 ${currentShipment.value.shipmentNo} 执行产品放行并生成 CoC？放行后将锁定发货明细。`,
      '产品放行',
      { type: 'warning' },
    )
  } catch {
    return
  }
  let password = ''
  try {
    const result = await ElMessageBox.prompt(
      '该操作为关键审批，请输入登录密码进行电子签名确认',
      '电子签名',
      {
        inputType: 'password',
        inputPlaceholder: '请输入登录密码',
        confirmButtonText: '确认签名',
        cancelButtonText: '取消',
        type: 'warning',
      },
    )
    password = String(result.value || '').trim()
  } catch {
    return
  }
  if (!password) return
  releaseSubmitting.value = true
  try {
    const res = await shipmentApi.release(currentShipment.value.id, {
      authorizedRep: releaseForm.authorizedRep || undefined,
      remarks: releaseForm.remarks || undefined,
      password,
    })
    applyReleaseCheck(res.data)
    ElMessage.success(`已放行，CoC 编号 ${res.data?.shipment?.cocNo || ''}`)
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '产品放行失败')
  } finally {
    releaseSubmitting.value = false
  }
}

async function ship(shipment: Shipment) {
  try {
    await ElMessageBox.confirm(
      `确认发货单 ${shipment.shipmentNo} 已发出？确认后将自动生成应收发票。`,
      '确认发货',
      { type: 'warning' },
    )
  } catch {
    return
  }

  try {
    const res = await shipmentApi.ship(shipment.id)
    const invoiceNo = res.data?.invoice?.invoiceNo
    ElMessage.success(
      res.data?.invoiceCreated
        ? `发货成功，已自动生成应收发票 ${invoiceNo}`
        : `发货成功，销售订单已存在发票 ${invoiceNo}`,
    )
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '发货失败')
  }
}

// ── 发货批次/序列明细 ──
function resetItemForm() {
  itemForm.workOrderId = ''
  itemForm.lotNo = ''
  itemForm.serialNo = ''
  itemForm.quantity = 1
  itemForm.remarks = ''
}

async function reloadItems() {
  if (!currentShipment.value) return
  const res = await shipmentApi.findOne(currentShipment.value.id)
  currentShipment.value = res.data
}

async function openItems(shipment: Shipment) {
  currentShipment.value = shipment
  itemsVisible.value = true
  itemsLoading.value = true
  resetItemForm()
  detailWorkOrders.value = []
  try {
    const [detailRes, workOrderRes] = await Promise.all([
      shipmentApi.findOne(shipment.id),
      productionOrderApi.findWorkOrders({ salesOrderId: shipment.salesOrderId }),
    ])
    currentShipment.value = detailRes.data
    detailWorkOrders.value = (workOrderRes.data || []).filter(
      (wo: WorkOrder) => wo.status === 'COMPLETED',
    )
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '发货明细加载失败')
  } finally {
    itemsLoading.value = false
  }
}

async function submitItem() {
  if (!currentShipment.value) return
  if (!itemForm.workOrderId) {
    ElMessage.warning('请选择完工工单')
    return
  }
  if (!itemForm.lotNo.trim() && !itemForm.serialNo.trim()) {
    ElMessage.warning('成品批次号与序列号至少填写一项')
    return
  }
  if (!itemForm.quantity || itemForm.quantity <= 0) {
    ElMessage.warning('数量必须大于 0')
    return
  }

  itemSubmitting.value = true
  try {
    await shipmentApi.addItem(currentShipment.value.id, {
      workOrderId: itemForm.workOrderId,
      lotNo: itemForm.lotNo.trim() || undefined,
      serialNo: itemForm.serialNo.trim() || undefined,
      quantity: itemForm.quantity,
      remarks: itemForm.remarks || undefined,
    })
    ElMessage.success('发货明细已登记')
    resetItemForm()
    await reloadItems()
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '登记失败')
  } finally {
    itemSubmitting.value = false
  }
}

async function removeItem(item: any) {
  try {
    await ElMessageBox.confirm(
      `确认删除批次 ${item.lotNo || item.serialNo || ''} 的发货明细？`,
      '删除发货明细',
      { type: 'warning' },
    )
  } catch {
    return
  }
  try {
    await shipmentApi.removeItem(item.id)
    ElMessage.success('明细已删除')
    await reloadItems()
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '删除失败')
  }
}

function openSign(shipment: Shipment) {  currentShipment.value = shipment
  signForm.shipmentNo = shipment.shipmentNo
  signForm.logisticsNo = shipment.logisticsNo || ''
  signForm.remarks = shipment.remarks || ''
  signVisible.value = true
}

async function submitSign() {
  if (!currentShipment.value) return
  signing.value = true
  try {
    await shipmentApi.sign(currentShipment.value.id, {
      logisticsNo: signForm.logisticsNo || undefined,
      remarks: signForm.remarks || undefined,
    })
    ElMessage.success('签收登记完成')
    signVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '签收登记失败')
  } finally {
    signing.value = false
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

.title {
  font-size: 16px;
  font-weight: 600;
  margin-right: 12px;
}

.subtitle {
  color: #909399;
  font-size: 13px;
}

.header-actions {
  display: flex;
  gap: 8px;
}

.items-tip {
  margin-bottom: 12px;
}

.unit-tag {
  margin-right: 4px;
}

.muted {
  color: #909399;
  font-size: 12px;
}

.doc-no {
  color: #909399;
  font-size: 12px;
  margin-top: 2px;
}

.release-alert {
  margin-bottom: 12px;
}

.blocker-list {
  margin: 6px 0 0;
  padding-left: 18px;
  line-height: 1.7;
}

.release-desc {
  margin-bottom: 14px;
}

.release-form {
  margin-bottom: 4px;
}

.package-section {
  margin-bottom: 14px;
}

.section-title {
  font-weight: 600;
  font-size: 13px;
  margin-bottom: 6px;
}
</style>
