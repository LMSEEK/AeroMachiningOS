<template>
  <div class="quotes">
    <el-card>
      <template #header>
        <div class="card-header">
          <div>
            <span class="title">报价管理</span>
            <span class="subtitle">成本构成 · 提交审批 · 转销售订单</span>
          </div>
          <div class="header-actions">
            <el-button type="primary" @click="openCreate">新建报价</el-button>
            <el-button @click="fetchData" :loading="loading">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table :data="tableData" v-loading="loading" border>
        <el-table-column prop="quoteNo" label="报价单号" width="150" />
        <el-table-column label="客户" min-width="140">
          <template #default="{ row }">{{ row.rfq?.customer?.name || '-' }}</template>
        </el-table-column>
        <el-table-column label="产品 / 数量" min-width="150">
          <template #default="{ row }">
            <div>{{ row.rfq?.productName || '-' }}</div>
            <div class="sub-text">{{ row.quantity }} 件</div>
          </template>
        </el-table-column>
        <el-table-column label="单价" width="110" align="right">
          <template #default="{ row }">¥{{ formatMoney(row.unitPrice) }}</template>
        </el-table-column>
        <el-table-column label="报价总额" width="130" align="right">
          <template #default="{ row }">
            <strong>¥{{ formatMoney(row.totalAmount) }}</strong>
          </template>
        </el-table-column>
        <el-table-column label="有效期" width="115">
          <template #default="{ row }">{{ formatDate(row.validUntil) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="销售订单" width="150">
          <template #default="{ row }">
            <el-tag v-if="row.salesOrders?.length" type="success" size="small">
              {{ row.salesOrders[0].orderNo }}
            </el-tag>
            <span v-else class="sub-text">未转换</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDetail(row)">明细</el-button>
            <el-button v-if="row.status === 'DRAFT'" link type="warning" @click="submitQuote(row)">
              提交
            </el-button>
            <el-button v-if="row.status === 'SUBMITTED'" link type="warning" @click="approveQuote(row)">
              审批
            </el-button>
            <el-button
              v-if="['SUBMITTED', 'APPROVED'].includes(row.status) && !row.salesOrders?.length"
              link
              type="success"
              @click="openConvert(row)"
            >
              转销售订单
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无报价单，请先完成询价评审" />
        </template>
      </el-table>
    </el-card>

    <!-- 新建报价 -->
    <el-dialog v-model="createVisible" title="新建报价" width="600px" destroy-on-close>
      <el-form :model="createForm" label-width="100px">
        <el-form-item label="询价单" required>
          <el-select
            v-model="createForm.rfqId"
            filterable
            placeholder="选择已通过评审的询价单"
            style="width: 100%"
            @change="onRfqChange"
          >
            <el-option
              v-for="rfq in rfqOptions"
              :key="rfq.id"
              :label="`${rfq.rfqNo} · ${rfq.productName} · ${rfq.quantity} 件`"
              :value="rfq.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="产品">
          <el-select v-model="createForm.productId" filterable clearable placeholder="选填，关联产品档案" style="width: 100%">
            <el-option
              v-for="product in products"
              :key="product.id"
              :label="`${product.code} ${product.name}`"
              :value="product.id"
            />
          </el-select>
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="数量" required>
              <el-input-number v-model="createForm.quantity" :min="1" :precision="0" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="单价" required>
              <el-input-number v-model="createForm.unitPrice" :min="0" :precision="2" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="有效期">
          <el-date-picker
            v-model="createForm.validUntil"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选填"
            style="width: 100%"
          />
        </el-form-item>
        <el-alert
          :title="`报价总额：¥${formatMoney(createTotal)}`"
          type="info"
          :closable="false"
          show-icon
        />
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>

    <!-- 明细 -->
    <el-drawer v-model="detailVisible" title="报价明细" size="640px">
      <template v-if="currentQuote">
        <el-descriptions :column="2" border size="small" class="detail-desc">
          <el-descriptions-item label="报价单号">{{ currentQuote.quoteNo }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusType(currentQuote.status)">{{ statusLabel(currentQuote.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="客户">{{ currentQuote.rfq?.customer?.name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="产品">{{ currentQuote.rfq?.productName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="数量">{{ currentQuote.quantity }} 件</el-descriptions-item>
          <el-descriptions-item label="单价">¥{{ formatMoney(currentQuote.unitPrice) }}</el-descriptions-item>
          <el-descriptions-item label="有效期">{{ formatDate(currentQuote.validUntil) }}</el-descriptions-item>
          <el-descriptions-item label="报价总额">
            <strong>¥{{ formatMoney(currentQuote.totalAmount) }}</strong>
          </el-descriptions-item>
        </el-descriptions>

        <div class="section-title">成本构成</div>
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="材料费">¥{{ formatMoney(currentQuote.materialCost) }}</el-descriptions-item>
          <el-descriptions-item label="加工费">¥{{ formatMoney(currentQuote.machiningCost) }}</el-descriptions-item>
          <el-descriptions-item label="外协费">¥{{ formatMoney(currentQuote.outsourcingCost) }}</el-descriptions-item>
          <el-descriptions-item label="检验费">¥{{ formatMoney(currentQuote.inspectionCost) }}</el-descriptions-item>
          <el-descriptions-item label="工装费">¥{{ formatMoney(currentQuote.toolingCost) }}</el-descriptions-item>
          <el-descriptions-item label="管理费">¥{{ formatMoney(currentQuote.overheadCost) }}</el-descriptions-item>
          <el-descriptions-item label="利润">¥{{ formatMoney(currentQuote.profit) }}</el-descriptions-item>
        </el-descriptions>

        <div v-if="currentQuote.salesOrders?.length" class="section-title order-link">
          已转销售订单：{{ currentQuote.salesOrders[0].orderNo }}
        </div>
      </template>
    </el-drawer>

    <!-- 转销售订单 -->
    <el-dialog v-model="convertVisible" title="转销售订单" width="500px" destroy-on-close>
      <el-form :model="convertForm" label-width="100px">
        <el-form-item label="报价单号">{{ convertForm.quoteNo }}</el-form-item>
        <el-form-item label="客户 PO 号">
          <el-input v-model="convertForm.customerPoNo" placeholder="选填" />
        </el-form-item>
        <el-form-item label="要求交期">
          <el-date-picker
            v-model="convertForm.requiredDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选填"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="付款条件">
          <el-input v-model="convertForm.paymentTerms" placeholder="如 预付30%，发货前70%" />
        </el-form-item>
        <el-form-item label="交货地址">
          <el-input v-model="convertForm.deliveryAddress" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="convertVisible = false">取消</el-button>
        <el-button type="primary" :loading="converting" @click="submitConvert">确认生成</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { productApi, quoteApi, rfqApi } from '../../api'

const loading = ref(false)
const creating = ref(false)
const converting = ref(false)
const tableData = ref<any[]>([])
const rfqOptions = ref<any[]>([])
const products = ref<any[]>([])

const createVisible = ref(false)
const createForm = reactive({
  rfqId: '',
  productId: '',
  quantity: 1,
  unitPrice: 0,
  validUntil: '',
})

const detailVisible = ref(false)
const currentQuote = ref<any>(null)

const convertVisible = ref(false)
const convertForm = reactive({
  id: '',
  quoteNo: '',
  customerPoNo: '',
  requiredDate: '',
  paymentTerms: '',
  deliveryAddress: '',
})

const createTotal = computed(() => createForm.quantity * createForm.unitPrice)

const STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  SUBMITTED: '已提交',
  APPROVED: '已审批',
  REJECTED: '已拒绝',
}

function statusLabel(status: string) {
  return STATUS_LABELS[status] || status
}

function statusType(status: string) {
  if (status === 'SUBMITTED') return 'warning'
  if (status === 'APPROVED') return 'success'
  if (status === 'REJECTED') return 'danger'
  return 'info'
}

function formatMoney(value: any) {
  const num = Number(value)
  if (Number.isNaN(num)) return '0.00'
  return num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatDate(value?: string) {
  if (!value) return '-'
  return new Date(value).toISOString().slice(0, 10)
}

async function fetchData() {
  loading.value = true
  try {
    const res = await quoteApi.findAll()
    tableData.value = res.data
  } catch (error) {
    console.error(error)
    ElMessage.error('报价单加载失败')
  } finally {
    loading.value = false
  }
}

async function loadOptions() {
  try {
    const [rfqRes, productRes] = await Promise.all([
      rfqApi.findAll(),
      productApi.findAll(),
    ])
    rfqOptions.value = (rfqRes.data || []).filter((rfq: any) => rfq.status !== 'REJECTED')
    products.value = productRes.data
  } catch (error) {
    console.error(error)
  }
}

function openCreate() {
  createForm.rfqId = ''
  createForm.productId = ''
  createForm.quantity = 1
  createForm.unitPrice = 0
  createForm.validUntil = ''
  createVisible.value = true
  loadOptions()
}

function onRfqChange(rfqId: string) {
  const rfq = rfqOptions.value.find((item) => item.id === rfqId)
  if (rfq) {
    createForm.quantity = Number(rfq.quantity) || 1
  }
}

async function submitCreate() {
  if (!createForm.rfqId) {
    ElMessage.warning('请选择询价单')
    return
  }
  if (!createForm.quantity || createForm.quantity <= 0) {
    ElMessage.warning('数量必须大于 0')
    return
  }
  if (!createForm.unitPrice || createForm.unitPrice <= 0) {
    ElMessage.warning('单价必须大于 0')
    return
  }

  creating.value = true
  try {
    const res = await quoteApi.create({
      rfqId: createForm.rfqId,
      productId: createForm.productId || undefined,
      quantity: createForm.quantity,
      unitPrice: createForm.unitPrice,
      validUntil: createForm.validUntil || undefined,
    })
    ElMessage.success(`报价单 ${res.data.quoteNo} 已创建`)
    createVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '创建失败')
  } finally {
    creating.value = false
  }
}

async function submitQuote(quote: any) {
  try {
    await quoteApi.submit(quote.id)
    ElMessage.success('报价已提交审批')
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '提交失败')
  }
}

async function approveQuote(quote: any) {
  try {
    await ElMessageBox.confirm(`确认审批通过报价 ${quote.quoteNo}？`, '报价审批', { type: 'warning' })
  } catch {
    return
  }
  try {
    await quoteApi.approve(quote.id)
    ElMessage.success('报价审批通过')
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '审批失败')
  }
}

function openDetail(quote: any) {
  currentQuote.value = quote
  detailVisible.value = true
}

function openConvert(quote: any) {
  convertForm.id = quote.id
  convertForm.quoteNo = quote.quoteNo
  convertForm.customerPoNo = ''
  convertForm.requiredDate = ''
  convertForm.paymentTerms = ''
  convertForm.deliveryAddress = ''
  convertVisible.value = true
}

async function submitConvert() {
  converting.value = true
  try {
    const res = await quoteApi.convertToSalesOrder(convertForm.id, {
      customerPoNo: convertForm.customerPoNo || undefined,
      requiredDate: convertForm.requiredDate || undefined,
      paymentTerms: convertForm.paymentTerms || undefined,
      deliveryAddress: convertForm.deliveryAddress || undefined,
    })
    ElMessage.success(res.data?.message || '已生成销售订单')
    convertVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '转换失败')
  } finally {
    converting.value = false
  }
}

onMounted(() => {
  fetchData()
  loadOptions()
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

.sub-text {
  color: #909399;
  font-size: 12px;
}

.detail-desc {
  margin-bottom: 16px;
}

.section-title {
  font-weight: 600;
  margin: 12px 0 8px;
}

.order-link {
  color: #67c23a;
}
</style>
