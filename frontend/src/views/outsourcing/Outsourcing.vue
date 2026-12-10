<template>
  <div class="outsourcing">
    <el-row :gutter="16" class="stats">
      <el-col :span="6">
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">外协总数</div>
          <div class="stat-value">{{ statistics.totalOrders }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">待发出</div>
          <div class="stat-value warning">{{ statistics.pendingOrders }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">已发出</div>
          <div class="stat-value">{{ statistics.sentOrders }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">已回厂</div>
          <div class="stat-value success">{{ statistics.returnedOrders }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-card>
      <template #header>
        <div class="card-header">
          <div>
            <span class="title">外协管理</span>
            <span class="subtitle">派工自动建单 · 发出/回厂数量批次追溯 · 回厂强制检验</span>
          </div>
          <div class="header-actions">
            <el-button type="primary" @click="openCreate">新建外协单</el-button>
            <el-button @click="fetchData" :loading="loading">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table :data="tableData" v-loading="loading" border>
        <el-table-column prop="orderNo" label="外协单号" width="160" />
        <el-table-column label="供应商" min-width="140">
          <template #default="{ row }">{{ row.supplier?.name || '-' }}</template>
        </el-table-column>
        <el-table-column label="外协工序" min-width="130">
          <template #default="{ row }">{{ row.description || '-' }}</template>
        </el-table-column>
        <el-table-column label="关联" min-width="170">
          <template #default="{ row }">
            <div v-if="row.workOrder" class="rel-main">{{ row.workOrder.workOrderNo }}</div>
            <div v-if="row.salesOrder" class="sub-text">销售单 {{ row.salesOrder.orderNo }}</div>
            <div v-if="row.productionOrder" class="sub-text">生产单 {{ row.productionOrder.productionNo }}</div>
            <span v-if="!row.workOrder && !row.salesOrder && !row.productionOrder" class="sub-text">-</span>
          </template>
        </el-table-column>
        <el-table-column label="数量(发/回)" width="110">
          <template #default="{ row }">
            <div>{{ formatQty(row.sentQty) }} / {{ formatQty(row.returnedQty) }}</div>
            <div class="sub-text">计划 {{ formatQty(row.plannedQty) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="预计/实际成本" width="150">
          <template #default="{ row }">
            <div>¥{{ formatMoney(row.estimatedCost) }}</div>
            <div class="sub-text">实际 ¥{{ row.actualCost ? formatMoney(row.actualCost) : '-' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="文件齐套" width="130">
          <template #default="{ row }">
            <el-tag :type="docComplete(row) ? 'success' : 'warning'" size="small">
              {{ docProgress(row) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="140">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
            <el-tag
              v-if="row.status === 'RETURNED' || row.status === 'REJECTED'"
              :type="inspectionType(row.inspectionResult)"
              size="small"
              class="inspection-tag"
            >
              {{ inspectionLabel(row.inspectionResult) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="250" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDetail(row)">详情/文件</el-button>
            <el-button
              v-if="['CREATED', 'PENDING'].includes(row.status)"
              link
              type="warning"
              @click="openSend(row)"
            >
              发外协
            </el-button>
            <el-button v-if="row.status === 'SENT'" link type="success" @click="openReturn(row)">
              登记回厂
            </el-button>
            <el-button
              v-if="['RETURNED', 'REJECTED'].includes(row.status) && ['PENDING', 'FAILED'].includes(row.inspectionResult || 'PENDING')"
              link
              type="primary"
              @click="openInspection(row)"
            >
              回厂检验
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无外协订单，可新建并关联工单" />
        </template>
      </el-table>
    </el-card>

    <!-- 新建外协单 -->
    <el-dialog v-model="createVisible" title="新建外协单" width="600px" destroy-on-close>
      <el-form :model="createForm" label-width="100px">
        <el-form-item label="供应商" required>
          <el-select v-model="createForm.supplierId" filterable placeholder="请选择外协供应商" style="width: 100%">
            <el-option
              v-for="supplier in suppliers"
              :key="supplier.id"
              :label="`${supplier.name}（${supplier.code}）`"
              :value="supplier.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="外协工序" required>
          <el-select
            v-model="createForm.description"
            filterable
            allow-create
            default-first-option
            placeholder="选择或输入工序，如 热处理"
            style="width: 100%"
          >
            <el-option v-for="process in processOptions" :key="process" :label="process" :value="process" />
          </el-select>
        </el-form-item>
        <el-form-item label="关联工单">
          <el-select
            v-model="createForm.workOrderId"
            filterable
            clearable
            placeholder="选择外协工单（自动带出销售/生产订单）"
            style="width: 100%"
            @change="onWorkOrderChange"
          >
            <el-option
              v-for="wo in workOrders"
              :key="wo.id"
              :label="`${wo.workOrderNo} · ${wo.operationName}`"
              :value="wo.id"
            />
          </el-select>
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="预计成本" required>
              <el-input-number v-model="createForm.estimatedCost" :min="0" :precision="2" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="要求回厂">
              <el-date-picker
                v-model="createForm.expectedReturnAt"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="备注">
          <el-input v-model="createForm.remarks" type="textarea" :rows="2" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>

    <!-- 详情 + 文件清单 -->
    <el-drawer v-model="detailVisible" title="外协订单详情" size="760px">
      <template v-if="currentOrder">
        <el-descriptions :column="2" border size="small" class="detail-desc">
          <el-descriptions-item label="外协单号">{{ currentOrder.orderNo }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusType(currentOrder.status)">{{ statusLabel(currentOrder.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="供应商">{{ currentOrder.supplier?.name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="外协工序">{{ currentOrder.description || '-' }}</el-descriptions-item>
          <el-descriptions-item label="工序号">{{ currentOrder.operationNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="过程类型">{{ currentOrder.processType || '-' }}</el-descriptions-item>
          <el-descriptions-item label="计划数量">{{ formatQty(currentOrder.plannedQty) }}</el-descriptions-item>
          <el-descriptions-item label="发出/报废">{{ formatQty(currentOrder.sentQty) }} / {{ formatQty(currentOrder.scrapQty) }}</el-descriptions-item>
          <el-descriptions-item label="回厂数量">{{ formatQty(currentOrder.returnedQty) }}</el-descriptions-item>
          <el-descriptions-item label="供应商批次">{{ currentOrder.supplierLotNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="炉批号">{{ currentOrder.heatNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="回厂检验">
            <span v-if="currentOrder.inspectionRecord">
              {{ currentOrder.inspectionRecord.inspectionNo }} ·
              <el-tag :type="inspectionType(currentOrder.inspectionResult)" size="small">
                {{ inspectionLabel(currentOrder.inspectionResult) }}
              </el-tag>
            </span>
            <span v-else>-</span>
          </el-descriptions-item>
          <el-descriptions-item label="销售订单">{{ currentOrder.salesOrder?.orderNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="生产订单">{{ currentOrder.productionOrder?.productionNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="关联工单">{{ currentOrder.workOrder?.workOrderNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="要求回厂">{{ formatDate(currentOrder.expectedReturnAt) }}</el-descriptions-item>
          <el-descriptions-item label="预计成本">¥{{ formatMoney(currentOrder.estimatedCost) }}</el-descriptions-item>
          <el-descriptions-item label="实际成本">
            {{ currentOrder.actualCost ? `¥${formatMoney(currentOrder.actualCost)}` : '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="发出时间">{{ formatTime(currentOrder.sentAt) }}</el-descriptions-item>
          <el-descriptions-item label="回厂时间">{{ formatTime(currentOrder.returnedAt) }}</el-descriptions-item>
        </el-descriptions>

        <div class="docs-header">
          <span>必需文件齐套检查</span>
          <el-tag :type="docComplete(currentOrder) ? 'success' : 'warning'" size="small">
            {{ docProgress(currentOrder) }}
          </el-tag>
        </div>
        <el-table :data="currentOrder.documents || []" border size="small">
          <el-table-column prop="documentType" label="文件类型" min-width="140" />
          <el-table-column prop="documentNo" label="文件编号" min-width="150" />
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag :type="row.isUploaded ? 'success' : 'info'" size="small">
                {{ row.isUploaded ? '已上传' : row.isRequired ? '缺失' : '待上传' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="170">
            <template #default="{ row }">
              <el-button
                v-if="!row.isUploaded"
                link
                type="primary"
                @click="openUpload(row)"
              >
                登记上传
              </el-button>
              <template v-else>
                <el-button
                  v-if="row.fileObjectId"
                  link
                  type="success"
                  @click="downloadDoc(row)"
                >
                  下载
                </el-button>
                <span class="sub-text">{{ row.fileName || '已归档' }}</span>
              </template>
            </template>
          </el-table-column>
        </el-table>
      </template>
    </el-drawer>

    <!-- 登记上传文件 -->
    <el-dialog v-model="uploadVisible" title="登记外协文件" width="460px" destroy-on-close>
      <el-form label-width="90px">
        <el-form-item label="文件类型">{{ uploadForm.documentType }}</el-form-item>
        <el-form-item label="选择文件" required>
          <el-upload
            :auto-upload="false"
            :limit="1"
            :on-change="onFileChange"
            :on-remove="onFileRemove"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.zip"
          >
            <el-button>选择文件</el-button>
            <template #tip>
              <div class="el-upload__tip">支持 PDF/Office/图片/压缩包，单文件 ≤ 20MB</div>
            </template>
          </el-upload>
        </el-form-item>
        <el-form-item label="文件编号">
          <el-input v-model="uploadForm.documentNo" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="uploadVisible = false">取消</el-button>
        <el-button type="primary" :loading="uploading" @click="submitUpload">确认上传</el-button>
      </template>
    </el-dialog>

    <!-- 发外协 -->
    <el-dialog v-model="sendVisible" title="发外协登记" width="500px" destroy-on-close>
      <el-form :model="sendForm" label-width="100px">
        <el-form-item label="外协单号">{{ sendForm.orderNo }}</el-form-item>
        <el-form-item label="发出数量" required>
          <el-input-number v-model="sendForm.sentQty" :min="1" :precision="0" style="width: 100%" />
        </el-form-item>
        <el-form-item label="供应商批次">
          <el-input v-model="sendForm.supplierLotNo" placeholder="选填，供应商/外协批次号" />
        </el-form-item>
        <el-form-item label="炉批号">
          <el-input v-model="sendForm.heatNo" placeholder="选填，热处理炉批号" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="sendForm.remarks" type="textarea" :rows="2" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="sendVisible = false">取消</el-button>
        <el-button type="primary" :loading="sending" @click="submitSend">确认发出</el-button>
      </template>
    </el-dialog>

    <!-- 登记回厂 -->
    <el-dialog v-model="returnVisible" title="外协回厂登记" width="520px" destroy-on-close>
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        title="回厂前将校验必需文件是否齐套，未齐套会被拒绝；回厂后自动生成回厂检验记录。"
        class="receive-tip"
      />
      <el-form :model="returnForm" label-width="100px">
        <el-form-item label="外协单号">{{ returnForm.orderNo }}</el-form-item>
        <el-form-item label="回厂数量" required>
          <el-input-number v-model="returnForm.returnedQty" :min="1" :precision="0" style="width: 100%" />
        </el-form-item>
        <el-form-item label="报废数量">
          <el-input-number v-model="returnForm.scrapQty" :min="0" :precision="0" style="width: 100%" />
        </el-form-item>
        <el-form-item label="供应商批次">
          <el-input v-model="returnForm.supplierLotNo" placeholder="选填" />
        </el-form-item>
        <el-form-item label="炉批号">
          <el-input v-model="returnForm.heatNo" placeholder="选填" />
        </el-form-item>
        <el-form-item label="实际成本">
          <el-input-number v-model="returnForm.actualCost" :min="0" :precision="2" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="returnForm.remarks" type="textarea" :rows="2" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="returnVisible = false">取消</el-button>
        <el-button type="primary" :loading="returning" @click="submitReturn">确认回厂</el-button>
      </template>
    </el-dialog>

    <!-- 回厂检验结论 -->
    <el-dialog v-model="inspectionVisible" title="外协回厂检验" width="480px" destroy-on-close>
      <el-form :model="inspectionForm" label-width="100px">
        <el-form-item label="外协单号">{{ inspectionForm.orderNo }}</el-form-item>
        <el-form-item label="检验编号">{{ inspectionForm.inspectionNo || '-' }}</el-form-item>
        <el-form-item label="检验结论" required>
          <el-radio-group v-model="inspectionForm.result">
            <el-radio label="PASSED">合格</el-radio>
            <el-radio label="WAIVED">让步放行</el-radio>
            <el-radio label="FAILED">不合格</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="检验说明">
          <el-input v-model="inspectionForm.remarks" type="textarea" :rows="2" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="inspectionVisible = false">取消</el-button>
        <el-button type="primary" :loading="inspecting" @click="submitInspection">确认结论</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { filesApi, outsourcingApi, productionOrderApi, supplierApi } from '../../api'

const loading = ref(false)
const creating = ref(false)
const uploading = ref(false)
const returning = ref(false)
const sending = ref(false)
const inspecting = ref(false)
const tableData = ref<any[]>([])
const suppliers = ref<any[]>([])
const workOrders = ref<any[]>([])

const statistics = reactive({
  totalOrders: 0,
  pendingOrders: 0,
  sentOrders: 0,
  returnedOrders: 0,
})

const processOptions = ['热处理', '表面处理', '阳极氧化', '喷涂', '无损检测', '特殊清洗']

const createVisible = ref(false)
const createForm = reactive({
  supplierId: '',
  description: '',
  workOrderId: '',
  estimatedCost: 0,
  expectedReturnAt: '',
  remarks: '',
  salesOrderId: '',
  productionOrderId: '',
})

const detailVisible = ref(false)
const currentOrder = ref<any>(null)

const uploadVisible = ref(false)
const selectedFile = ref<File | null>(null)
const uploadForm = reactive({
  documentType: '',
  documentNo: '',
})

const sendVisible = ref(false)
const sendForm = reactive({
  id: '',
  orderNo: '',
  sentQty: 0,
  supplierLotNo: '',
  heatNo: '',
  remarks: '',
})

const returnVisible = ref(false)
const returnForm = reactive({
  id: '',
  orderNo: '',
  returnedQty: 0,
  scrapQty: 0,
  supplierLotNo: '',
  heatNo: '',
  actualCost: 0,
  remarks: '',
})

const inspectionVisible = ref(false)
const inspectionForm = reactive<{
  id: string
  orderNo: string
  inspectionNo: string
  result: 'PASSED' | 'WAIVED' | 'FAILED'
  remarks: string
}>({
  id: '',
  orderNo: '',
  inspectionNo: '',
  result: 'PASSED',
  remarks: '',
})

const STATUS_LABELS: Record<string, string> = {
  CREATED: '待发出',
  PENDING: '待处理',
  SENT: '已发出',
  RETURNED: '已回厂',
  REJECTED: '检验不合格',
  CLOSED: '已关闭',
}

const INSPECTION_LABELS: Record<string, string> = {
  PENDING: '待检验',
  PASSED: '检验合格',
  WAIVED: '让步放行',
  FAILED: '检验不合格',
}

function statusLabel(status: string) {
  return STATUS_LABELS[status] || status
}

function statusType(status: string) {
  if (status === 'SENT') return 'warning'
  if (status === 'RETURNED') return 'success'
  if (status === 'REJECTED') return 'danger'
  return 'info'
}

function inspectionLabel(result?: string) {
  if (!result) return '待检验'
  return INSPECTION_LABELS[result] || result
}

function inspectionType(result?: string) {
  if (result === 'PASSED') return 'success'
  if (result === 'WAIVED') return 'warning'
  if (result === 'FAILED') return 'danger'
  return 'info'
}

function formatQty(value: any) {
  const num = Number(value)
  if (!Number.isFinite(num)) return '0'
  return Number.isInteger(num) ? String(num) : String(num.toFixed(2))
}

function formatMoney(value: any) {
  const num = Number(value)
  if (Number.isNaN(num)) return '0.00'
  return num.toFixed(2)
}

function formatDate(value?: string) {
  if (!value) return '-'
  return new Date(value).toISOString().slice(0, 10)
}

function formatTime(value?: string) {
  if (!value) return '-'
  return new Date(value).toLocaleString('zh-CN', { hour12: false })
}

function requiredDocs(order: any) {
  return (order.documents || []).filter((d: any) => d.isRequired)
}

function docProgress(order: any) {
  const required = requiredDocs(order)
  const uploaded = required.filter((d: any) => d.isUploaded)
  return `${uploaded.length}/${required.length}`
}

function docComplete(order: any) {
  const required = requiredDocs(order)
  return required.length > 0 && required.every((d: any) => d.isUploaded)
}

async function fetchData() {
  loading.value = true
  try {
    const [orderRes, statRes] = await Promise.all([
      outsourcingApi.findAll(),
      outsourcingApi.statistics(),
    ])
    tableData.value = orderRes.data
    Object.assign(statistics, statRes.data)
  } catch (error) {
    console.error(error)
    ElMessage.error('外协数据加载失败')
  } finally {
    loading.value = false
  }
}

async function loadOptions() {
  try {
    const [supplierRes, workOrderRes] = await Promise.all([
      supplierApi.findAll(),
      productionOrderApi.findWorkOrders(),
    ])
    suppliers.value = supplierRes.data
    workOrders.value = workOrderRes.data
  } catch (error) {
    console.error(error)
  }
}

function openCreate() {
  createForm.supplierId = ''
  createForm.description = ''
  createForm.workOrderId = ''
  createForm.estimatedCost = 0
  createForm.expectedReturnAt = ''
  createForm.remarks = ''
  createForm.salesOrderId = ''
  createForm.productionOrderId = ''
  createVisible.value = true
  if (!suppliers.value.length || !workOrders.value.length) {
    loadOptions()
  }
}

function onWorkOrderChange(workOrderId: string) {
  const workOrder = workOrders.value.find((wo) => wo.id === workOrderId)
  createForm.salesOrderId = workOrder?.salesOrderId || ''
  createForm.productionOrderId = workOrder?.productionOrderId || ''
  if (workOrder && !createForm.description && workOrder.isOutsourcing) {
    createForm.description = workOrder.operationName
  }
}

async function submitCreate() {
  if (!createForm.supplierId) {
    ElMessage.warning('请选择供应商')
    return
  }
  if (!createForm.description) {
    ElMessage.warning('请选择或输入外协工序')
    return
  }
  if (!createForm.estimatedCost || createForm.estimatedCost <= 0) {
    ElMessage.warning('预计成本必须大于 0')
    return
  }

  creating.value = true
  try {
    const res = await outsourcingApi.create({
      supplierId: createForm.supplierId,
      description: createForm.description,
      estimatedCost: createForm.estimatedCost,
      workOrderId: createForm.workOrderId || undefined,
      salesOrderId: createForm.salesOrderId || undefined,
      productionOrderId: createForm.productionOrderId || undefined,
      expectedReturnAt: createForm.expectedReturnAt || undefined,
      remarks: createForm.remarks || undefined,
    })
    ElMessage.success(`外协单 ${res.data.orderNo} 已创建`)
    createVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '创建失败')
  } finally {
    creating.value = false
  }
}

function openDetail(order: any) {
  currentOrder.value = order
  detailVisible.value = true
}

function openUpload(document: any) {
  uploadForm.documentType = document.documentType
  uploadForm.documentNo = document.documentNo || ''
  selectedFile.value = null
  uploadVisible.value = true
}

function onFileChange(uploadFile: any) {
  selectedFile.value = uploadFile.raw || null
}

function onFileRemove() {
  selectedFile.value = null
}

async function downloadDoc(document: any) {
  if (!document.fileObjectId) return
  try {
    const res = await filesApi.getUrl(document.fileObjectId)
    window.open(res.data.url, '_blank')
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '获取下载链接失败')
  }
}

async function submitUpload() {
  if (!currentOrder.value) return
  if (!selectedFile.value) {
    ElMessage.warning('请选择要上传的文件')
    return
  }
  uploading.value = true
  try {
    // 1. 上传文件到对象存储，取得对象键 key
    const fileRes = await filesApi.upload(selectedFile.value, 'outsourcing')
    const key = fileRes.data.key
    // 2. 登记外协文件并绑定对象键
    await outsourcingApi.uploadDocument(currentOrder.value.id, {
      documentType: uploadForm.documentType,
      fileName: selectedFile.value.name,
      documentNo: uploadForm.documentNo || undefined,
      fileObjectId: key,
    })
    ElMessage.success('文件已上传并登记')
    uploadVisible.value = false
    const refreshed = await outsourcingApi.findOne(currentOrder.value.id)
    currentOrder.value = refreshed.data
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '上传登记失败')
  } finally {
    uploading.value = false
  }
}

function openSend(order: any) {
  sendForm.id = order.id
  sendForm.orderNo = order.orderNo
  sendForm.sentQty = Number(order.plannedQty) || 0
  sendForm.supplierLotNo = order.supplierLotNo || ''
  sendForm.heatNo = order.heatNo || ''
  sendForm.remarks = order.remarks || ''
  sendVisible.value = true
}

async function submitSend() {
  if (!sendForm.sentQty || sendForm.sentQty <= 0) {
    ElMessage.warning('发出数量必须大于 0')
    return
  }
  sending.value = true
  try {
    await outsourcingApi.send(sendForm.id, {
      sentQty: sendForm.sentQty,
      supplierLotNo: sendForm.supplierLotNo || undefined,
      heatNo: sendForm.heatNo || undefined,
      remarks: sendForm.remarks || undefined,
    })
    ElMessage.success('已发出外协')
    sendVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '发外协失败')
  } finally {
    sending.value = false
  }
}

function openReturn(order: any) {
  returnForm.id = order.id
  returnForm.orderNo = order.orderNo
  returnForm.returnedQty = Number(order.sentQty) || Number(order.plannedQty) || 0
  returnForm.scrapQty = 0
  returnForm.supplierLotNo = order.supplierLotNo || ''
  returnForm.heatNo = order.heatNo || ''
  returnForm.actualCost = Number(order.actualCost) || Number(order.estimatedCost) || 0
  returnForm.remarks = order.remarks || ''
  returnVisible.value = true
}

async function submitReturn() {
  if (!returnForm.returnedQty || returnForm.returnedQty <= 0) {
    ElMessage.warning('回厂数量必须大于 0')
    return
  }
  returning.value = true
  try {
    await outsourcingApi.return(returnForm.id, {
      returnedQty: returnForm.returnedQty,
      scrapQty: returnForm.scrapQty || 0,
      supplierLotNo: returnForm.supplierLotNo || undefined,
      heatNo: returnForm.heatNo || undefined,
      actualCost: returnForm.actualCost,
      remarks: returnForm.remarks || undefined,
    })
    ElMessage.success('外协已登记回厂，待完成回厂检验')
    returnVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '回厂登记失败')
  } finally {
    returning.value = false
  }
}

function openInspection(order: any) {
  inspectionForm.id = order.id
  inspectionForm.orderNo = order.orderNo
  inspectionForm.inspectionNo = order.inspectionRecord?.inspectionNo || ''
  inspectionForm.result = 'PASSED'
  inspectionForm.remarks = order.inspectionRecord?.remarks || ''
  inspectionVisible.value = true
}

async function submitInspection() {
  inspecting.value = true
  try {
    await outsourcingApi.completeInspection(inspectionForm.id, {
      result: inspectionForm.result,
      remarks: inspectionForm.remarks || undefined,
    })
    ElMessage.success('回厂检验结论已登记')
    inspectionVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '检验结论登记失败')
  } finally {
    inspecting.value = false
  }
}

onMounted(() => {
  fetchData()
  loadOptions()
})
</script>

<style scoped>
.stats {
  margin-bottom: 16px;
}

.stat-card {
  border-radius: 8px;
}

.stat-label {
  color: #909399;
  font-size: 13px;
  margin-bottom: 8px;
}

.stat-value {
  font-size: 22px;
  font-weight: 600;
}

.stat-value.warning {
  color: #e6a23c;
}

.stat-value.success {
  color: #67c23a;
}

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

.sub-text {
  color: #909399;
  font-size: 12px;
}

.inspection-tag {
  margin-top: 4px;
}

.rel-main {
  font-weight: 500;
}

.detail-desc {
  margin-bottom: 16px;
}

.docs-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  font-weight: 600;
}

.receive-tip {
  margin-bottom: 12px;
}
</style>
