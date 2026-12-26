<template>
  <div class="purchase">
    <el-card>
      <template #header>
        <div class="card-header">
          <div>
            <span class="title">采购管理</span>
            <span class="subtitle">采购订单 · 收货自动入库（批次/炉批号）</span>
          </div>
          <div class="header-actions">
            <el-button type="primary" @click="openCreate">新建采购单</el-button>
            <el-button @click="exportCsv" :loading="exporting">导出 CSV</el-button>
            <el-button @click="fetchData" :loading="loading">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table :data="tableData" v-loading="loading" border>
        <el-table-column prop="poNo" label="采购单号" width="160" />
        <el-table-column label="供应商" min-width="150">
          <template #default="{ row }">{{ row.supplier?.name || '-' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="130">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="要求到货" width="120">
          <template #default="{ row }">{{ formatDate(row.requiredDate) }}</template>
        </el-table-column>
        <el-table-column label="来源" width="110">
          <template #default="{ row }">
            <el-tag size="small" :type="row.sourceType === 'MRP_SHORTAGE' ? 'warning' : 'info'">
              {{ row.sourceType === 'MRP_SHORTAGE' ? 'MRP缺料' : '手工创建' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="币种" width="70">
          <template #default="{ row }">{{ row.currency || 'CNY' }}</template>
        </el-table-column>
        <el-table-column label="金额（分级）" width="170">
          <template #default="{ row }">
            <span style="font-size: 12px;">{{ orderTotalText(row) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="收货进度" width="180">
          <template #default="{ row }">
            <div class="progress-cell">
              <el-progress
                :percentage="progressPercent(row)"
                :stroke-width="10"
                :status="progressPercent(row) >= 100 ? 'success' : undefined"
              />
              <span class="progress-text">{{ progressText(row) }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="300" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDetail(row)">明细</el-button>
            <el-button
              v-if="row.status === 'CREATED' || row.status === 'REJECTED'"
              link
              type="warning"
              @click="submitOrder(row)"
            >
              提交
            </el-button>
            <el-button
              v-if="row.status === 'SUBMITTED' || row.status === 'HIGH_VALUE_PENDING'"
              link
              type="success"
              @click="approveOrder(row)"
            >
              审批
            </el-button>
            <el-button
              v-if="row.status === 'SUBMITTED' || row.status === 'HIGH_VALUE_PENDING'"
              link
              type="danger"
              @click="rejectOrder(row)"
            >
              驳回
            </el-button>
            <el-button
              v-if="canReceive(row)"
              link
              type="success"
              @click="openReceive(row)"
            >
              收货
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无采购订单，可在 MRP 页面生成采购建议" />
        </template>
      </el-table>
    </el-card>

    <!-- 新建采购单 -->
    <el-dialog v-model="createVisible" title="新建采购单" width="760px" destroy-on-close>
      <el-form :model="createForm" label-width="90px">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="供应商" required>
              <div style="display: flex; gap: 8px; width: 100%">
                <el-select v-model="createForm.supplierId" filterable placeholder="请选择供应商" style="flex: 1">
                  <el-option
                    v-for="supplier in suppliers"
                    :key="supplier.id"
                    :label="`${supplier.name}（${supplier.code}）${supplier.isTemporary ? ' [临时]' : ''}`"
                    :value="supplier.id"
                  />
                </el-select>
                <el-button @click="tempSupplierVisible = true">临时供应商</el-button>
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="要求到货">
              <el-date-picker
                v-model="createForm.requiredDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>

        <!-- 采购类型 -->
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="采购类型">
              <el-select v-model="createForm.procurementType" style="width: 100%">
                <el-option label="量产采购" value="PRODUCTION" />
                <el-option label="研发采购" value="RND" />
                <el-option label="临时采购" value="TEMPORARY" />
                <el-option label="紧急采购" value="EMERGENCY" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="到货方式">
              <el-select v-model="createForm.shipMethod" clearable placeholder="运输方式" style="width: 100%">
                <el-option label="自提" value="SELF_PICKUP" />
                <el-option label="快递" value="EXPRESS" />
                <el-option label="物流" value="LOGISTICS" />
                <el-option label="空运" value="AIR" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <!-- 航空采购扩展字段 -->
        <el-divider content-position="left">航空采购要求</el-divider>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="质量要求">
              <el-select v-model="createForm.qualityReq" clearable placeholder="IQC标准/检验特性/CoC要求" style="width: 100%">
                <el-option label="常规 IQC 抽检" value="IQC_SAMPLING" />
                <el-option label="全检 + 首件检验（FAI）" value="FULL_INSPECTION_FAI" />
                <el-option label="材质证明（Mill Cert）" value="MILL_CERT" />
                <el-option label="CoC + CoO 双证书" value="COC_COO" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="包装运输">
              <el-select v-model="createForm.packingReq" clearable placeholder="防震/防潮/温度控制" style="width: 100%">
                <el-option label="常规包装" value="STANDARD" />
                <el-option label="防潮真空包装" value="VACUUM_SEAL" />
                <el-option label="防震木箱 + 干燥剂" value="SHOCK_WOODEN" />
                <el-option label="温控运输（15-25°C）" value="TEMP_CONTROLLED" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="炉批号要求">
              <el-switch v-model="createForm.heatNoRequired" active-text="要求" inactive-text="不要求" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="付款条件">
              <el-select v-model="createForm.paymentTerms" clearable style="width: 100%">
                <el-option label="货到付款" value="NET_30" />
                <el-option label="月结 30 天" value="NET_30" />
                <el-option label="月结 60 天" value="NET_60" />
                <el-option label="预付 30%" value="PREPAID_30" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="币种">
              <el-select v-model="createForm.currency" style="width: 100%">
                <el-option label="人民币 CNY" value="CNY" />
                <el-option label="美元 USD" value="USD" />
                <el-option label="欧元 EUR" value="EUR" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <div class="items-header">
          <span>采购明细</span>
          <el-button link type="primary" @click="addCreateItem">+ 添加明细</el-button>
        </div>
        <el-table :data="createForm.items" border size="small">
          <el-table-column label="物料" min-width="200">
            <template #default="{ row }">
              <el-select v-model="row.materialId" filterable placeholder="选择物料" style="width: 100%">
                <el-option
                  v-for="material in materials"
                  :key="material.id"
                  :label="`${material.code} ${material.name}`"
                  :value="material.id"
                />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="数量" width="130">
            <template #default="{ row }">
              <el-input-number v-model="row.quantity" :min="1" :precision="0" size="small" controls-position="right" />
            </template>
          </el-table-column>
          <el-table-column label="单价" width="140">
            <template #default="{ row }">
              <el-input-number v-model="row.unitPrice" :min="0" :precision="2" size="small" controls-position="right" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="70">
            <template #default="{ $index }">
              <el-button link type="danger" @click="removeCreateItem($index)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>

    <!-- 临时供应商快速录入 -->
    <el-dialog v-model="tempSupplierVisible" title="临时供应商快速录入" width="480px" destroy-on-close>
      <el-alert type="info" :closable="false" style="margin-bottom: 12px"
        title="仅用于研发/临时/紧急采购。保存后自动设为「待批准 + 临时」，后续在供应商管理中完成正式批准。" />
      <el-form :model="tempSupplierForm" label-width="80px">
        <el-form-item label="名称" required>
          <el-input v-model="tempSupplierForm.name" placeholder="供应商全称" />
        </el-form-item>
        <el-form-item label="联系人">
          <el-input v-model="tempSupplierForm.contactName" />
        </el-form-item>
        <el-form-item label="电话">
          <el-input v-model="tempSupplierForm.phone" />
        </el-form-item>
        <el-form-item label="邮箱">
          <el-input v-model="tempSupplierForm.email" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="tempSupplierVisible = false">取消</el-button>
        <el-button type="primary" :loading="tempSaving" @click="saveTempSupplier">保存并选中</el-button>
      </template>
    </el-dialog>

    <!-- 明细抽屉 -->
    <el-drawer v-model="detailVisible" title="采购订单明细" size="720px">
      <template v-if="currentOrder">
        <el-descriptions :column="2" border size="small" class="detail-desc">
          <el-descriptions-item label="采购单号">{{ currentOrder.poNo }}</el-descriptions-item>
          <el-descriptions-item label="供应商">{{ currentOrder.supplier?.name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusType(currentOrder.status)">{{ statusLabel(currentOrder.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="要求到货">{{ formatDate(currentOrder.requiredDate) }}</el-descriptions-item>
        </el-descriptions>

        <el-table :data="currentOrder.items || []" border size="small" class="detail-table">
          <el-table-column label="物料编码" width="130">
            <template #default="{ row }">{{ row.material?.code || '-' }}</template>
          </el-table-column>
          <el-table-column label="物料名称" min-width="140">
            <template #default="{ row }">{{ row.material?.name || '-' }}</template>
          </el-table-column>
          <el-table-column prop="quantity" label="订购数量" width="100" />
          <el-table-column prop="receivedQty" label="已收数量" width="100" />
          <el-table-column prop="unitPrice" label="单价" width="100" />
        </el-table>
      </template>
    </el-drawer>

    <!-- 收货弹窗 -->
    <el-dialog v-model="receiveVisible" title="采购收货（需检物料生成待检批次）" width="1280px" destroy-on-close>
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="确认后按收货数量自动生成物料批次并写入库存流水；需检物料收货后生成待检批次，需到「质量 → 来料检验 IQC」放行后方可入库。要求 CoC 的物料必须填写证书编号，并在校验 CoC 后才能合格放行。"
        class="receive-tip"
      />
      <el-table :data="receiveRows" border size="small">
        <el-table-column label="物料" min-width="150" fixed>
          <template #default="{ row }">
            <div>{{ row.materialCode }}</div>
            <div class="sub-text">{{ row.materialName }}</div>
            <el-tag v-if="row.cocRequired" type="warning" size="small">需 CoC</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="remaining" label="未收数量" width="90" />
        <el-table-column label="本次收货" width="130">
          <template #default="{ row }">
            <el-input-number
              v-model="row.receivedQty"
              :min="0"
              :max="row.remaining"
              :precision="0"
              size="small"
              controls-position="right"
            />
          </template>
        </el-table-column>
        <el-table-column label="炉批号" width="140">
          <template #default="{ row }">
            <el-input v-model="row.heatNo" size="small" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="来源" width="170">
          <template #default="{ row }">
            <el-select v-model="row.sourceType" size="small" placeholder="请选择" clearable style="width: 100%">
              <el-option label="原厂制造商" value="ORIGINAL_MANUFACTURER" />
              <el-option label="授权分销商" value="AUTHORIZED_DISTRIBUTOR" />
              <el-option label="独立分销商" value="INDEPENDENT_DISTRIBUTOR" />
              <el-option label="经纪商" value="BROKER" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="原厂批号" width="130">
          <template #default="{ row }">
            <el-input v-model="row.oemLotNo" size="small" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="原产地" width="110">
          <template #default="{ row }">
            <el-input v-model="row.countryOfOrigin" size="small" placeholder="如 CN/US" />
          </template>
        </el-table-column>
        <el-table-column label="CoC 证书号" width="160">
          <template #default="{ row }">
            <el-input
              v-model="row.cocNo"
              size="small"
              :placeholder="row.cocRequired ? '必填' : '选填'"
            />
          </template>
        </el-table-column>
        <el-table-column label="证书签发方" width="140">
          <template #default="{ row }">
            <el-input v-model="row.cocIssuer" size="small" placeholder="选填" />
          </template>
        </el-table-column>
        <el-table-column label="DFARS" width="80">
          <template #default="{ row }">
            <el-switch v-model="row.dfarsApplicable" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="库位" width="110">
          <template #default="{ row }">
            <el-input v-model="row.location" size="small" placeholder="默认 DEFAULT" />
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="receiveVisible = false">取消</el-button>
        <el-button type="primary" :loading="receiving" @click="submitReceive">确认收货</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { materialApi, purchaseOrderApi, supplierApi } from '../../api'
import type { Material, PurchaseOrder, Supplier } from '../../types'

interface ReceiveRow {
  itemId: string
  materialCode: string
  materialName: string
  remaining: number
  receivedQty: number
  heatNo: string
  location: string
  cocRequired: boolean
  sourceType: string
  oemLotNo: string
  countryOfOrigin: string
  cocNo: string
  cocIssuer: string
  dfarsApplicable: boolean
}

const loading = ref(false)
const exporting = ref(false)
const receiving = ref(false)
const creating = ref(false)
const tableData = ref<PurchaseOrder[]>([])

const suppliers = ref<Supplier[]>([])
const materials = ref<Material[]>([])

const createVisible = ref(false)
const createForm = reactive<{
  supplierId: string
  requiredDate: string
  procurementType: string
  shipMethod: string
  qualityReq: string
  packingReq: string
  heatNoRequired: boolean
  paymentTerms: string
  currency: string
  shippingAddress: string
  remarks: string
  items: { materialId: string; quantity: number; unitPrice: number }[]
}>({
  supplierId: '',
  requiredDate: '',
  procurementType: 'PRODUCTION',
  shipMethod: '',
  qualityReq: '',
  packingReq: '',
  heatNoRequired: true,
  paymentTerms: '',
  currency: 'CNY',
  shippingAddress: '',
  remarks: '',
  items: [],
})

const detailVisible = ref(false)
const currentOrder = ref<PurchaseOrder | null>(null)

// ── 临时供应商快速录入 ──
const tempSupplierVisible = ref(false)
const tempSaving = ref(false)
const tempSupplierForm = reactive({
  name: '',
  contactName: '',
  phone: '',
  email: '',
})

async function saveTempSupplier() {
  if (!tempSupplierForm.name.trim()) {
    ElMessage.warning('请填写供应商名称')
    return
  }
  tempSaving.value = true
  try {
    const res = await supplierApi.create({
      code: `TMP${Date.now().toString().slice(-8)}`,
      name: tempSupplierForm.name.trim(),
      contactName: tempSupplierForm.contactName || undefined,
      phone: tempSupplierForm.phone || undefined,
      email: tempSupplierForm.email || undefined,
      status: 'PENDING_APPROVAL',
      isTemporary: true,
    })
    const newSupplier = res.data
    suppliers.value.push(newSupplier)
    createForm.supplierId = newSupplier.id
    // 自动切换为研发采购（因为用了未批准供应商）
    if (createForm.procurementType === 'PRODUCTION') {
      createForm.procurementType = 'RND'
      ElMessage.info('已自动切换为研发采购（临时供应商需非量产类型）')
    }
    tempSupplierVisible.value = false
    ElMessage.success(`临时供应商「${newSupplier.name}」已创建并选中`)
  } catch (error: any) {
    ElMessage.error(error?.response?.data?.message || '创建失败')
  } finally {
    tempSaving.value = false
  }
}

const receiveVisible = ref(false)
const receiveRows = ref<ReceiveRow[]>([])
const receiveOrderId = ref('')

const STATUS_LABELS: Record<string, string> = {
  CREATED: '已创建',
  SUBMITTED: '待主管审批',
  HIGH_VALUE_PENDING: '待总经理审批',
  APPROVED: '已审批',
  REJECTED: '已驳回',
  PARTIALLY_RECEIVED: '部分收货',
  RECEIVED: '已收货',
  CLOSED: '已关闭',
}

function statusLabel(status: string) {
  return STATUS_LABELS[status] || status
}

function statusType(status: string) {
  switch (status) {
    case 'SUBMITTED':
      return 'warning'
    case 'HIGH_VALUE_PENDING':
      return 'danger'
    case 'APPROVED':
      return 'primary'
    case 'REJECTED':
      return 'info'
    case 'PARTIALLY_RECEIVED':
      return 'info'
    case 'RECEIVED':
      return 'success'
    case 'CLOSED':
      return 'info'
    default:
      return ''
  }
}

function orderTotal(row: PurchaseOrder): number {
  return (row.items || []).reduce((sum, i) => sum + Number(i.quantity) * Number(i.unitPrice), 0)
}

function orderTotalText(row: PurchaseOrder): string {
  const total = orderTotal(row)
  if (total <= 0) return '-'
  const level = total < 5000 ? '免审' : total < 50000 ? '主管' : '总经理'
  return `¥${total.toLocaleString()}（${level}）`
}

function formatDate(value?: string) {
  if (!value) return '-'
  return new Date(value).toISOString().slice(0, 10)
}

function totalQty(order: PurchaseOrder) {
  return (order.items || []).reduce((sum, item) => sum + Number(item.quantity), 0)
}

function receivedQty(order: PurchaseOrder) {
  return (order.items || []).reduce((sum, item) => sum + Number(item.receivedQty), 0)
}

function progressText(order: PurchaseOrder) {
  return `${receivedQty(order)} / ${totalQty(order)}`
}

function progressPercent(order: PurchaseOrder) {
  const total = totalQty(order)
  if (!total) return 0
  return Math.min(100, Math.round((receivedQty(order) / total) * 100))
}

function canReceive(order: PurchaseOrder) {
  return ['SUBMITTED', 'APPROVED', 'PARTIALLY_RECEIVED'].includes(order.status)
}

async function fetchData() {
  loading.value = true
  try {
    const res = await purchaseOrderApi.findAll()
    tableData.value = res.data
  } catch (error) {
    console.error(error)
    ElMessage.error('采购订单加载失败')
  } finally {
    loading.value = false
  }
}

async function loadOptions() {
  try {
    const [supplierRes, materialRes] = await Promise.all([
      supplierApi.findAll(),
      materialApi.findAll(),
    ])
    suppliers.value = supplierRes.data
    materials.value = materialRes.data
  } catch (error) {
    console.error(error)
  }
}

function openCreate() {
  createForm.supplierId = ''
  createForm.requiredDate = ''
  createForm.procurementType = 'PRODUCTION'
  createForm.shipMethod = ''
  createForm.qualityReq = ''
  createForm.packingReq = ''
  createForm.heatNoRequired = true
  createForm.paymentTerms = ''
  createForm.currency = 'CNY'
  createForm.shippingAddress = ''
  createForm.remarks = ''
  createForm.items = [{ materialId: '', quantity: 1, unitPrice: 0 }]
  createVisible.value = true
  if (!suppliers.value.length || !materials.value.length) {
    loadOptions()
  }
}

function addCreateItem() {
  createForm.items.push({ materialId: '', quantity: 1, unitPrice: 0 })
}

function removeCreateItem(index: number) {
  if (createForm.items.length === 1) {
    ElMessage.warning('至少保留一条明细')
    return
  }
  createForm.items.splice(index, 1)
}

async function submitCreate() {
  if (!createForm.supplierId) {
    ElMessage.warning('请选择供应商')
    return
  }
  const validItems = createForm.items.filter((item) => item.materialId)
  if (validItems.length === 0) {
    ElMessage.warning('请至少选择一条物料明细')
    return
  }
  if (validItems.some((item) => !item.quantity || item.quantity <= 0)) {
    ElMessage.warning('采购数量必须大于 0')
    return
  }

  creating.value = true
  try {
    const poRes = await purchaseOrderApi.create({
      supplierId: createForm.supplierId,
      requiredDate: createForm.requiredDate || undefined,
      procurementType: createForm.procurementType,
      qualityReq: createForm.qualityReq || undefined,
      packingReq: createForm.packingReq || undefined,
      heatNoRequired: createForm.heatNoRequired,
      paymentTerms: createForm.paymentTerms || undefined,
      currency: createForm.currency,
      shipMethod: createForm.shipMethod || undefined,
      shippingAddress: createForm.shippingAddress || undefined,
      remarks: createForm.remarks || undefined,
      sourceType: 'MANUAL',
    })
    for (const item of validItems) {
      await purchaseOrderApi.createItem({
        purchaseOrderId: poRes.data.id,
        materialId: item.materialId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })
    }
    ElMessage.success(`采购单 ${poRes.data.poNo} 已创建`)
    createVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '创建失败')
  } finally {
    creating.value = false
  }
}

async function approveOrder(order: PurchaseOrder) {
  try {
    await purchaseOrderApi.approve(order.id)
    ElMessage.success('采购订单审批通过')
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '审批失败')
  }
}

function openDetail(order: PurchaseOrder) {
  currentOrder.value = order
  detailVisible.value = true
}

function openReceive(order: PurchaseOrder) {
  receiveOrderId.value = order.id
  receiveRows.value = (order.items || [])
    .map((item) => {
      const remaining = Number(item.quantity) - Number(item.receivedQty)
      return {
        itemId: item.id,
        materialCode: item.material?.code || '-',
        materialName: item.material?.name || '-',
        remaining,
        receivedQty: remaining > 0 ? remaining : 0,
        heatNo: '',
        location: '',
        cocRequired: !!item.material?.cocRequired,
        sourceType: 'AUTHORIZED_DISTRIBUTOR',
        oemLotNo: '',
        countryOfOrigin: '',
        cocNo: '',
        cocIssuer: '',
        dfarsApplicable: false,
      }
    })
    .filter((row) => row.remaining > 0)
  if (receiveRows.value.length === 0) {
    ElMessage.warning('该采购订单没有待收数量')
    return
  }
  receiveVisible.value = true
}

async function submitReceive() {
  const invalidCoc = receiveRows.value.find(
    (row) => row.receivedQty > 0 && row.cocRequired && !row.cocNo.trim(),
  )
  if (invalidCoc) {
    ElMessage.warning(`物料 ${invalidCoc.materialCode} 要求 CoC，请填写证书编号`)
    return
  }

  const items = receiveRows.value
    .filter((row) => row.receivedQty > 0)
    .map((row) => ({
      itemId: row.itemId,
      receivedQty: row.receivedQty,
      heatNo: row.heatNo || undefined,
      location: row.location || undefined,
      sourceType: row.sourceType || undefined,
      oemLotNo: row.oemLotNo || undefined,
      countryOfOrigin: row.countryOfOrigin || undefined,
      dfarsApplicable: row.dfarsApplicable,
      cocNo: row.cocNo || undefined,
      cocIssuer: row.cocIssuer || undefined,
    }))

  if (items.length === 0) {
    ElMessage.warning('请填写至少一条收货数量')
    return
  }

  receiving.value = true
  try {
    const res = await purchaseOrderApi.receive(receiveOrderId.value, items)
    const iqcLots = res.data?.iqcLots || []
    if (iqcLots.length > 0) {
      ElMessage.success(
        `收货完成，生成 ${iqcLots.length} 个待检批次，请到 质量 → 来料检验 IQC 处理`,
      )
    } else {
      ElMessage.success('收货完成，已自动入库')
    }
    receiveVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '收货失败')
  } finally {
    receiving.value = false
  }
}

async function submitOrder(order: PurchaseOrder) {
  try {
    const res = await purchaseOrderApi.submit(order.id)
    const data = res.data
    const levelText = data.approvalLevel === 'AUTO_APPROVED'
      ? '小额免审（< ¥5,000），已自动通过'
      : data.approvalLevel === 'SUPERVISOR'
        ? '中等金额（¥5,000 ~ ¥50,000），待主管审批'
        : '大额（≥ ¥50,000），待总经理审批'
    ElMessageBox.alert(
      `采购单 ${order.poNo}\n总金额：¥${Number(data.totalAmount).toLocaleString()}\n\n审批路由：${levelText}`,
      '提交成功',
      { type: data.approvalLevel === 'AUTO_APPROVED' ? 'success' : 'info', confirmButtonText: '知道了' }
    )
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '提交失败')
  }
}

async function rejectOrder(order: PurchaseOrder) {
  try {
    const { value: reason } = await ElMessageBox.prompt(
      `请输入驳回原因（可选）`,
      `驳回采购单 ${order.poNo}`,
      { confirmButtonText: '确认驳回', cancelButtonText: '取消', inputPlaceholder: '驳回原因...' }
    )
    await purchaseOrderApi.reject(order.id, reason || undefined)
    ElMessage.success('已驳回，可修改后重新提交')
    await fetchData()
  } catch (error: any) {
    if (error === 'cancel') return
    ElMessage.error(error?.response?.data?.message || '驳回失败')
  }
}

async function exportCsv() {
  exporting.value = true
  try {
    const res = await purchaseOrderApi.exportCsv()
    const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `purchase-orders-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
    ElMessage.success('采购订单 CSV 已导出')
  } catch (error) {
    console.error(error)
    ElMessage.error('导出失败')
  } finally {
    exporting.value = false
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

.progress-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.progress-text {
  font-size: 12px;
  color: #909399;
}

.detail-desc {
  margin-bottom: 16px;
}

.items-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  font-weight: 600;
}

.detail-table {
  margin-bottom: 8px;
}

.receive-tip {
  margin-bottom: 12px;
}

.sub-text {
  color: #909399;
  font-size: 12px;
}
</style>
