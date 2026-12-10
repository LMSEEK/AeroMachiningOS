<template>
  <div class="order-cockpit">
    <el-card v-if="order" class="main-card">
      <template #header>
        <div class="header-flex">
          <span class="order-title">订单驾驶舱</span>
          <span class="order-no">{{ order.orderNo }}</span>
        </div>
      </template>

      <el-row :gutter="20">
        <el-col :span="8">
          <div class="info-section">
            <h3 class="section-title">基本信息</h3>
            <el-descriptions :column="1" border>
              <el-descriptions-item label="客户">
                {{ order.customer?.name || '-' }}
              </el-descriptions-item>
              <el-descriptions-item label="客户PO号">
                {{ order.customerPoNo || '-' }}
              </el-descriptions-item>
              <el-descriptions-item label="产品">
                {{ order.productName || '-' }}
              </el-descriptions-item>
              <el-descriptions-item label="数量">
                {{ order.quantity }}
              </el-descriptions-item>
              <el-descriptions-item label="单价">
                ¥{{ order.unitPrice.toLocaleString() }}
              </el-descriptions-item>
              <el-descriptions-item label="订单金额">
                ¥{{ order.totalAmount.toLocaleString() }}
              </el-descriptions-item>
              <el-descriptions-item label="要求交期">
                {{ formatDate(order.requiredDate) }}
              </el-descriptions-item>
              <el-descriptions-item label="状态">
                <el-tag :type="getStatusType(order.status)">{{ getStatusLabel(order.status) }}</el-tag>
              </el-descriptions-item>
            </el-descriptions>
          </div>
        </el-col>

        <el-col :span="8">
          <div class="info-section">
            <h3 class="section-title">产品与图纸</h3>
            <el-descriptions :column="1" border>
              <el-descriptions-item label="产品版本">
                <span v-if="productRevision">{{ productRevision.revision }}</span>
                <span v-else>-</span>
              </el-descriptions-item>
              <el-descriptions-item label="图纸编号">
                <span v-if="productRevision">{{ productRevision.drawingNo }}</span>
                <span v-else>-</span>
              </el-descriptions-item>
              <el-descriptions-item label="生效日期">
                <span v-if="productRevision">{{ formatDate(productRevision.effectiveAt) }}</span>
                <span v-else>-</span>
              </el-descriptions-item>
              <el-descriptions-item label="版本状态">
                <el-tag v-if="productRevision" :type="getRevisionStatusType(productRevision.status)">
                  {{ getRevisionStatusLabel(productRevision.status) }}
                </el-tag>
                <span v-else>-</span>
              </el-descriptions-item>
            </el-descriptions>
          </div>

          <div class="info-section" style="margin-top: 20px;">
            <h3 class="section-title">物料齐套</h3>
            <div class="material-status">
              <div v-if="materialStatus === '齐套'">
                <div class="status-icon success">✓</div>
                <span class="status-text">物料已齐套</span>
              </div>
              <div v-else-if="materialStatus === '部分齐套'">
                <div class="status-icon warning">!</div>
                <span class="status-text">部分物料待到货</span>
              </div>
              <div v-else>
                <div class="status-icon danger">✕</div>
                <span class="status-text">物料未齐套</span>
              </div>
            </div>
            <el-table v-if="bomItems.length" :data="bomItems" size="small" style="margin-top: 10px;">
              <el-table-column prop="materialName" label="物料名称" />
              <el-table-column prop="quantity" label="需求数量" width="80" />
              <el-table-column prop="stockQty" label="库存数量" width="80" />
              <el-table-column prop="status" label="状态" width="80">
                <template #default="{ row }">
                  <el-tag :type="row.status === '齐套' ? 'success' : 'warning'">{{ row.status }}</el-tag>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </el-col>

        <el-col :span="8">
          <div class="info-section">
            <h3 class="section-title">采购进度</h3>
            <div v-if="purchaseOrders.length">
              <div v-for="po in purchaseOrders" :key="po.id" class="po-item">
                <div class="po-header">
                  <span class="po-no">{{ po.poNo }}</span>
                  <el-tag :type="getPoStatusType(po.status)">{{ getPoStatusLabel(po.status) }}</el-tag>
                </div>
                <div class="po-items">
                  <div v-for="item in po.items" :key="item.id" class="po-item-row">
                    <span>{{ item.materialName }}</span>
                    <span>已收: {{ item.receivedQty }}/{{ item.quantity }}</span>
                  </div>
                </div>
              </div>
            </div>
            <div v-else class="empty-state">
              暂无采购订单
            </div>
          </div>

          <div class="info-section" style="margin-top: 20px;">
            <h3 class="section-title">质量问题</h3>
            <div v-if="ncrCount > 0" class="ncr-warning">
              <div class="ncr-count">{{ ncrCount }}</div>
              <span class="ncr-text">个不合格项待处理</span>
            </div>
            <div v-else class="empty-state success">
              暂无质量问题
            </div>
          </div>
        </el-col>
      </el-row>

      <el-divider />

      <div class="progress-section">
        <h3 class="section-title">生产进度</h3>
        <el-timeline>
          <el-timeline-item
            v-for="(op, index) in operations"
            :key="index"
            :timestamp="op.operationNo"
            :status="getOperationStatus(op.status)"
          >
            <div class="operation-item">
              <span class="operation-name">{{ op.operationName }}</span>
              <span v-if="op.completedQty" class="operation-progress">
                {{ op.completedQty }}/{{ op.plannedQty }}
              </span>
              <span v-if="op.equipmentName" class="operation-equipment">
                {{ op.equipmentName }}
              </span>
              <span v-if="op.operatorName" class="operation-operator">
                {{ op.operatorName }}
              </span>
            </div>
          </el-timeline-item>
        </el-timeline>
      </div>

      <el-divider />

      <el-row :gutter="20" class="bottom-section">
        <el-col :span="8">
          <div class="info-section">
            <h3 class="section-title">文件齐套</h3>
            <div class="document-status">
              <div v-for="doc in documentChecklist" :key="doc.name" class="doc-item">
                <el-checkbox :checked="doc.checked" :disabled="true">
                  {{ doc.name }}
                </el-checkbox>
              </div>
            </div>
            <div v-if="allDocumentsReady" class="doc-ready">
              ✓ 所有文件已齐套
            </div>
          </div>
        </el-col>

        <el-col :span="8">
          <div class="info-section">
            <h3 class="section-title">发货状态</h3>
            <el-descriptions :column="1" border>
              <el-descriptions-item label="发货单">
                <span v-if="shipment">{{ shipment.shipmentNo }}</span>
                <span v-else>-</span>
              </el-descriptions-item>
              <el-descriptions-item label="发货状态">
                <el-tag v-if="shipment" :type="getShipmentStatusType(shipment.status)">
                  {{ getShipmentStatusLabel(shipment.status) }}
                </el-tag>
                <span v-else>-</span>
              </el-descriptions-item>
              <el-descriptions-item label="物流单号">
                {{ shipment?.logisticsNo || '-' }}
              </el-descriptions-item>
              <el-descriptions-item label="发货时间">
                {{ shipment?.shippedAt ? formatDate(shipment.shippedAt) : '-' }}
              </el-descriptions-item>
            </el-descriptions>
          </div>
        </el-col>

        <el-col :span="8">
          <div class="info-section">
            <h3 class="section-title">开票回款</h3>
            <el-descriptions :column="1" border>
              <el-descriptions-item label="发票号">
                <span v-if="invoice">{{ invoice.invoiceNo }}</span>
                <span v-else>-</span>
              </el-descriptions-item>
              <el-descriptions-item label="开票金额">
                <span v-if="invoice">¥{{ invoice.amount.toLocaleString() }}</span>
                <span v-else>-</span>
              </el-descriptions-item>
              <el-descriptions-item label="状态">
                <el-tag v-if="invoice" :type="getInvoiceStatusType(invoice.status)">
                  {{ getInvoiceStatusLabel(invoice.status) }}
                </el-tag>
                <span v-else>-</span>
              </el-descriptions-item>
              <el-descriptions-item label="回款状态">
                <span v-if="invoice?.status === 'PAID'" class="paid-text">已回款</span>
                <span v-else-if="invoice" class="unpaid-text">待回款</span>
                <span v-else>-</span>
              </el-descriptions-item>
            </el-descriptions>
          </div>
        </el-col>
      </el-row>
    </el-card>

    <div v-else class="empty-cockpit">
      <el-empty description="请选择一个订单查看详情" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { salesOrderApi, productApi } from '../../api'
import dayjs from 'dayjs'

const route = useRoute()

interface OrderDetail {
  id: string
  orderNo: string
  customerId: string
  customer?: { name: string }
  customerPoNo?: string
  productId?: string
  productRevisionId?: string
  productName?: string
  quantity: number
  unitPrice: number
  totalAmount: number
  requiredDate: string
  status: string
  createdAt: string
  updatedAt: string
}

interface ProductRevision {
  id: string
  productId: string
  revision: string
  drawingNo?: string
  status: string
  effectiveAt?: string
}

interface BomItem {
  materialName: string
  quantity: number
  stockQty: number
  status: string
}

interface PurchaseOrder {
  id: string
  poNo: string
  status: string
  items: Array<{
    id: string
    materialName: string
    quantity: number
    receivedQty: number
  }>
}

interface Operation {
  operationNo: string
  operationName: string
  status: string
  plannedQty: number
  completedQty: number
  equipmentName?: string
  operatorName?: string
}

interface DocumentItem {
  name: string
  checked: boolean
}

interface Shipment {
  id: string
  shipmentNo: string
  status: string
  logisticsNo?: string
  shippedAt?: string
}

interface Invoice {
  id: string
  invoiceNo: string
  amount: number
  status: string
}

const order = ref<OrderDetail | null>(null)
const productRevision = ref<ProductRevision | null>(null)
const bomItems = ref<BomItem[]>([])
const purchaseOrders = ref<PurchaseOrder[]>([])
const operations = ref<Operation[]>([])
const documentChecklist = ref<DocumentItem[]>([])
const shipment = ref<Shipment | null>(null)
const invoice = ref<Invoice | null>(null)
const ncrCount = ref(0)

const materialStatus = computed(() => {
  const readyCount = bomItems.value.filter(item => item.status === '齐套').length
  if (readyCount === bomItems.value.length && bomItems.value.length > 0) return '齐套'
  if (readyCount > 0 && readyCount < bomItems.value.length) return '部分齐套'
  return '未齐套'
})

const allDocumentsReady = computed(() => {
  return documentChecklist.value.every(doc => doc.checked)
})

function formatDate(date?: string) {
  return date ? dayjs(date).format('YYYY-MM-DD') : '-'
}

function getStatusType(status: string) {
  const types: Record<string, string> = {
    CREATED: 'info',
    REVIEWING: 'warning',
    RELEASED: 'primary',
    ENGINEERING: 'primary',
    PROCUREMENT: 'primary',
    PRODUCTION: 'success',
    QUALITY_CHECK: 'warning',
    READY_TO_SHIP: 'success',
    SHIPPED: 'success',
    CLOSED: 'info',
    CANCELLED: 'danger',
  }
  return types[status] || 'info'
}

function getStatusLabel(status: string) {
  const labels: Record<string, string> = {
    CREATED: '已创建',
    REVIEWING: '评审中',
    RELEASED: '已释放',
    ENGINEERING: '工程准备中',
    PROCUREMENT: '采购中',
    PRODUCTION: '生产中',
    QUALITY_CHECK: '终检中',
    READY_TO_SHIP: '待发货',
    SHIPPED: '已发货',
    CLOSED: '已关闭',
    CANCELLED: '已取消',
  }
  return labels[status] || status
}

function getRevisionStatusType(status: string) {
  const types: Record<string, string> = {
    DRAFT: 'warning',
    REVIEWING: 'primary',
    RELEASED: 'success',
    OBSOLETE: 'danger',
  }
  return types[status] || 'info'
}

function getRevisionStatusLabel(status: string) {
  const labels: Record<string, string> = {
    DRAFT: '草稿',
    REVIEWING: '审核中',
    RELEASED: '已发布',
    OBSOLETE: '已作废',
  }
  return labels[status] || status
}

function getPoStatusType(status: string) {
  const types: Record<string, string> = {
    CREATED: 'info',
    SUBMITTED: 'primary',
    APPROVED: 'success',
    RECEIVED: 'success',
    CLOSED: 'info',
  }
  return types[status] || 'info'
}

function getPoStatusLabel(status: string) {
  const labels: Record<string, string> = {
    CREATED: '已创建',
    SUBMITTED: '已提交',
    APPROVED: '已批准',
    RECEIVED: '已收货',
    CLOSED: '已关闭',
  }
  return labels[status] || status
}

function getOperationStatus(status: string) {
  const statusMap: Record<string, string> = {
    CREATED: 'pending',
    READY: 'pending',
    DISPATCHED: 'process',
    RUNNING: 'process',
    PAUSED: 'error',
    COMPLETED: 'success',
    QC_HOLD: 'error',
    SCRAPPED: 'error',
    CANCELLED: 'error',
  }
  return statusMap[status] || 'pending'
}

function getShipmentStatusType(status: string) {
  const types: Record<string, string> = {
    READY: 'warning',
    SHIPPED: 'success',
    SIGNED: 'success',
  }
  return types[status] || 'info'
}

function getShipmentStatusLabel(status: string) {
  const labels: Record<string, string> = {
    READY: '待发货',
    SHIPPED: '已发货',
    SIGNED: '已签收',
  }
  return labels[status] || status
}

function getInvoiceStatusType(status: string) {
  const types: Record<string, string> = {
    CREATED: 'info',
    ISSUED: 'primary',
    PAID: 'success',
  }
  return types[status] || 'info'
}

function getInvoiceStatusLabel(status: string) {
  const labels: Record<string, string> = {
    CREATED: '已创建',
    ISSUED: '已开票',
    PAID: '已回款',
  }
  return labels[status] || status
}

async function fetchOrderDetail(orderId: string) {
  try {
    const res = await salesOrderApi.findOne(orderId)
    const detail = res.data
    order.value = detail

    if (detail.productRevisionId) {
      const revisions = await productApi.getRevisions(detail.productId!)
      productRevision.value = revisions.data.find((r: ProductRevision) => r.id === detail.productRevisionId) || null
    }

    loadMockData()
  } catch (error) {
    console.error('Failed to fetch order detail:', error)
  }
}

function loadMockData() {
  bomItems.value = [
    { materialName: 'TC4钛合金板材', quantity: 100, stockQty: 100, status: '齐套' },
    { materialName: '铝合金紧固件', quantity: 500, stockQty: 300, status: '待到货' },
    { materialName: '高温合金焊丝', quantity: 50, stockQty: 50, status: '齐套' },
  ]

  purchaseOrders.value = [
    {
      id: '1',
      poNo: 'PO-20260526-001',
      status: 'RECEIVED',
      items: [
        { id: '1', materialName: '铝合金紧固件', quantity: 500, receivedQty: 300 },
      ],
    },
  ]

  operations.value = [
    { operationNo: 'OP10', operationName: '下料', status: 'COMPLETED', plannedQty: 100, completedQty: 100 },
    { operationNo: 'OP20', operationName: '粗铣', status: 'COMPLETED', plannedQty: 100, completedQty: 100 },
    { operationNo: 'OP30', operationName: '热处理', status: 'RUNNING', plannedQty: 100, completedQty: 60, equipmentName: '热处理炉#1' },
    { operationNo: 'OP40', operationName: '精铣', status: 'PENDING', plannedQty: 100, completedQty: 0 },
    { operationNo: 'OP50', operationName: '去毛刺', status: 'PENDING', plannedQty: 100, completedQty: 0 },
    { operationNo: 'OP60', operationName: '清洗', status: 'PENDING', plannedQty: 100, completedQty: 0 },
    { operationNo: 'OP70', operationName: '终检', status: 'PENDING', plannedQty: 100, completedQty: 0 },
    { operationNo: 'OP80', operationName: '包装', status: 'PENDING', plannedQty: 100, completedQty: 0 },
  ]

  documentChecklist.value = [
    { name: '图纸', checked: true },
    { name: '工艺路线', checked: true },
    { name: 'NC程序', checked: true },
    { name: '材料证书', checked: false },
    { name: '检验报告', checked: false },
    { name: '合格证', checked: false },
  ]

  shipment.value = null
  invoice.value = null
  ncrCount.value = 1
}

onMounted(() => {
  const orderId = route.params.id as string
  if (orderId) {
    fetchOrderDetail(orderId)
  }
})

watch(
  () => route.params.id,
  (newId) => {
    if (newId) {
      fetchOrderDetail(newId as string)
    }
  }
)
</script>

<style scoped>
.order-cockpit {
  padding: 0;
}
.main-card {
  margin-bottom: 20px;
}
.header-flex {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.order-title {
  font-size: 18px;
  font-weight: bold;
}
.order-no {
  font-size: 16px;
  color: #666;
}
.info-section {
  background: #fafafa;
  padding: 15px;
  border-radius: 8px;
}
.section-title {
  font-size: 14px;
  font-weight: bold;
  color: #333;
  margin-bottom: 15px;
  padding-bottom: 10px;
  border-bottom: 1px solid #eee;
}
.material-status {
  display: flex;
  align-items: center;
  gap: 10px;
}
.status-icon {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  color: white;
}
.status-icon.success {
  background: #67C23A;
}
.status-icon.warning {
  background: #E6A23C;
}
.status-icon.danger {
  background: #F56C6C;
}
.status-text {
  font-size: 14px;
  color: #666;
}
.empty-state {
  text-align: center;
  padding: 20px;
  color: #999;
}
.empty-state.success {
  color: #67C23A;
}
.po-item {
  margin-bottom: 15px;
  padding: 10px;
  background: white;
  border-radius: 6px;
}
.po-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
}
.po-no {
  font-weight: bold;
  font-size: 13px;
}
.po-items {
  padding-left: 10px;
}
.po-item-row {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #666;
  margin-bottom: 4px;
}
.ncr-warning {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 15px;
  background: #fef0f0;
  border-radius: 8px;
}
.ncr-count {
  width: 36px;
  height: 36px;
  background: #F56C6C;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-size: 18px;
  font-weight: bold;
}
.ncr-text {
  font-size: 14px;
  color: #F56C6C;
}
.progress-section {
  margin-top: 20px;
}
.operation-item {
  display: flex;
  flex-wrap: wrap;
  gap: 15px;
  font-size: 14px;
}
.operation-name {
  font-weight: bold;
}
.operation-progress {
  color: #67C23A;
}
.operation-equipment {
  color: #409EFF;
}
.operation-operator {
  color: #E6A23C;
}
.document-status {
  padding-left: 10px;
}
.doc-item {
  margin-bottom: 8px;
}
.doc-ready {
  margin-top: 15px;
  padding: 10px;
  background: #f0f9eb;
  border-radius: 6px;
  text-align: center;
  color: #67C23A;
  font-weight: bold;
}
.bottom-section {
  margin-top: 20px;
}
.paid-text {
  color: #67C23A;
  font-weight: bold;
}
.unpaid-text {
  color: #E6A23C;
}
.empty-cockpit {
  padding: 100px 0;
}
</style>