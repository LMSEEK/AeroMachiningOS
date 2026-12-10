<template>
  <div class="finance">
    <el-tabs v-model="activeTab" @tab-change="onTabChange">
      <el-tab-pane label="应收发票" name="ar">
        <el-row :gutter="16" class="stats">
          <el-col :span="6">
            <el-card shadow="never" class="stat-card">
              <div class="stat-label">销售总额</div>
              <div class="stat-value">¥{{ formatMoney(report.totalSales) }}</div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card shadow="never" class="stat-card">
              <div class="stat-label">已开票金额</div>
              <div class="stat-value warning">¥{{ formatMoney(report.totalInvoiced) }}</div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card shadow="never" class="stat-card">
              <div class="stat-label">已收款金额</div>
              <div class="stat-value success">¥{{ formatMoney(report.totalPaid) }}</div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card shadow="never" class="stat-card">
              <div class="stat-label">发票 / 已收款</div>
              <div class="stat-value">{{ report.invoiceCount }} / {{ report.paidCount }}</div>
            </el-card>
          </el-col>
        </el-row>

        <el-card>
          <template #header>
            <div class="card-header">
              <span class="title">应收发票</span>
              <el-button @click="fetchData" :loading="loading">刷新</el-button>
            </div>
          </template>

          <el-table :data="tableData" v-loading="loading" border>
            <el-table-column prop="invoiceNo" label="发票号" width="160" />
            <el-table-column label="销售订单" width="150">
              <template #default="{ row }">{{ row.salesOrder?.orderNo || '-' }}</template>
            </el-table-column>
            <el-table-column label="客户" min-width="140">
              <template #default="{ row }">{{ row.salesOrder?.customer?.name || '-' }}</template>
            </el-table-column>
            <el-table-column label="未税金额" width="120" align="right">
              <template #default="{ row }">¥{{ formatMoney(row.amount) }}</template>
            </el-table-column>
            <el-table-column label="税额" width="110" align="right">
              <template #default="{ row }">¥{{ formatMoney(row.taxAmount) }}</template>
            </el-table-column>
            <el-table-column label="价税合计" width="130" align="right">
              <template #default="{ row }">
                <strong>¥{{ formatMoney(row.totalAmount) }}</strong>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="110">
              <template #default="{ row }">
                <el-tag :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="到期日" width="120">
              <template #default="{ row }">{{ formatDate(row.dueDate) }}</template>
            </el-table-column>
            <el-table-column label="收款时间" width="170">
              <template #default="{ row }">{{ formatTime(row.paidAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="130" fixed="right">
              <template #default="{ row }">
                <el-button v-if="row.status !== 'PAID'" link type="success" @click="payInvoice(row)">
                  登记收款
                </el-button>
                <el-button v-else link disabled>已收款</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty description="暂无应收发票，发货确认后会自动生成" />
            </template>
          </el-table>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="应付账款" name="ap">
        <el-row :gutter="16" class="stats">
          <el-col :span="6">
            <el-card shadow="never" class="stat-card">
              <div class="stat-label">应付总额</div>
              <div class="stat-value">¥{{ formatMoney(payableStats.totalAmount) }}</div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card shadow="never" class="stat-card">
              <div class="stat-label">已付金额</div>
              <div class="stat-value success">¥{{ formatMoney(payableStats.paidAmount) }}</div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card shadow="never" class="stat-card">
              <div class="stat-label">未付金额</div>
              <div class="stat-value warning">¥{{ formatMoney(payableStats.outstandingAmount) }}</div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card shadow="never" class="stat-card">
              <div class="stat-label">应付 / 未付清</div>
              <div class="stat-value">
                {{ payableStats.payableCount }} / {{ payableStats.unpaidCount }}
                <span v-if="payableStats.overdueCount" class="overdue">逾期 {{ payableStats.overdueCount }}</span>
              </div>
            </el-card>
          </el-col>
        </el-row>

        <el-card>
          <template #header>
            <div class="card-header">
              <span class="title">应付账款</span>
              <div class="header-actions">
                <el-select
                  v-model="payableStatus"
                  placeholder="全部状态"
                  clearable
                  size="small"
                  style="width: 140px"
                  @change="fetchPayables"
                >
                  <el-option label="未付款" value="UNPAID" />
                  <el-option label="部分付款" value="PARTIALLY_PAID" />
                  <el-option label="已付款" value="PAID" />
                </el-select>
                <el-button :loading="payableLoading" @click="fetchPayables">刷新</el-button>
              </div>
            </div>
          </template>

          <el-table :data="payableData" v-loading="payableLoading" border>
            <el-table-column type="expand">
              <template #default="{ row }">
                <div class="payments-panel">
                  <div class="payments-title">付款记录</div>
                  <el-table :data="row.payments || []" size="small" border>
                    <el-table-column prop="paymentNo" label="付款单号" width="180" />
                    <el-table-column label="金额" width="130" align="right">
                      <template #default="{ row: p }">¥{{ formatMoney(p.amount) }}</template>
                    </el-table-column>
                    <el-table-column prop="method" label="方式" width="110" />
                    <el-table-column prop="remarks" label="备注" min-width="140" />
                    <el-table-column label="付款时间" width="180">
                      <template #default="{ row: p }">{{ formatTime(p.paidAt) }}</template>
                    </el-table-column>
                    <template #empty>
                      <span class="empty-text">暂无付款记录</span>
                    </template>
                  </el-table>
                </div>
              </template>
            </el-table-column>
            <el-table-column prop="payableNo" label="应付单号" width="150" />
            <el-table-column label="采购单" width="150">
              <template #default="{ row }">{{ row.purchaseOrder?.poNo || '-' }}</template>
            </el-table-column>
            <el-table-column label="供应商" min-width="140">
              <template #default="{ row }">{{ row.supplier?.name || '-' }}</template>
            </el-table-column>
            <el-table-column label="未税" width="110" align="right">
              <template #default="{ row }">¥{{ formatMoney(row.amount) }}</template>
            </el-table-column>
            <el-table-column label="税额" width="100" align="right">
              <template #default="{ row }">¥{{ formatMoney(row.taxAmount) }}</template>
            </el-table-column>
            <el-table-column label="价税合计" width="130" align="right">
              <template #default="{ row }">
                <strong>¥{{ formatMoney(row.totalAmount) }}</strong>
              </template>
            </el-table-column>
            <el-table-column label="已付" width="120" align="right">
              <template #default="{ row }">¥{{ formatMoney(row.paidAmount) }}</template>
            </el-table-column>
            <el-table-column label="未付" width="120" align="right">
              <template #default="{ row }">
                <span class="outstanding">¥{{ formatMoney(Number(row.totalAmount) - Number(row.paidAmount)) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="110">
              <template #default="{ row }">
                <el-tag :type="payableStatusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="到期日" width="120">
              <template #default="{ row }">{{ formatDate(row.dueDate) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="110" fixed="right">
              <template #default="{ row }">
                <el-button v-if="row.status !== 'PAID'" link type="success" @click="openPayDialog(row)">
                  登记付款
                </el-button>
                <el-button v-else link disabled>已付清</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty description="暂无应付账款，采购收货后会自动生成" />
            </template>
          </el-table>
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="payDialogVisible" title="登记付款" width="460px">
      <el-form :model="payForm" label-width="90px">
        <el-form-item label="应付单">
          <span>{{ payTarget?.payableNo }}</span>
        </el-form-item>
        <el-form-item label="未付金额">
          <span class="outstanding">¥{{ formatMoney(payTarget ? Number(payTarget.totalAmount) - Number(payTarget.paidAmount) : 0) }}</span>
        </el-form-item>
        <el-form-item label="付款金额">
          <el-input-number v-model="payForm.amount" :min="0.01" :precision="2" style="width: 100%" />
        </el-form-item>
        <el-form-item label="付款方式">
          <el-select v-model="payForm.method" style="width: 100%">
            <el-option label="电汇" value="电汇" />
            <el-option label="银行承兑" value="银行承兑" />
            <el-option label="现金" value="现金" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="payForm.remarks" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="payDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="paySubmitting" @click="submitPay">确认付款</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { financeApi } from '../../api'
import type { Invoice, Payable } from '../../types'

const activeTab = ref('ar')

const loading = ref(false)
const tableData = ref<Invoice[]>([])
const report = reactive({
  totalSales: '0',
  totalInvoiced: '0',
  totalPaid: '0',
  invoiceCount: 0,
  paidCount: 0,
})

const payableLoading = ref(false)
const payableData = ref<Payable[]>([])
const payableStatus = ref('')
const payableStats = reactive({
  totalAmount: '0',
  paidAmount: '0',
  outstandingAmount: '0',
  payableCount: 0,
  unpaidCount: 0,
  overdueCount: 0,
})

const STATUS_LABELS: Record<string, string> = {
  CREATED: '已创建',
  ISSUED: '已开票',
  UNPAID: '未付款',
  PARTIALLY_PAID: '部分付款',
  PAID: '已收款',
  CANCELLED: '已作废',
}

function statusLabel(status: string) {
  if (status === 'PAID') return activeTab.value === 'ap' ? '已付款' : '已收款'
  return STATUS_LABELS[status] || status
}

function statusType(status: string) {
  switch (status) {
    case 'ISSUED':
      return 'warning'
    case 'PAID':
      return 'success'
    case 'CANCELLED':
      return 'info'
    default:
      return ''
  }
}

function payableStatusType(status: string) {
  switch (status) {
    case 'PAID':
      return 'success'
    case 'PARTIALLY_PAID':
      return 'warning'
    default:
      return 'info'
  }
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

function formatTime(value?: string) {
  if (!value) return '-'
  return new Date(value).toLocaleString('zh-CN', { hour12: false })
}

async function fetchData() {
  loading.value = true
  try {
    const [invoiceRes, reportRes] = await Promise.all([
      financeApi.findInvoices(),
      financeApi.report(),
    ])
    tableData.value = invoiceRes.data
    Object.assign(report, reportRes.data)
  } catch (error) {
    console.error(error)
    ElMessage.error('财务数据加载失败')
  } finally {
    loading.value = false
  }
}

async function fetchPayables() {
  payableLoading.value = true
  try {
    const [listRes, statsRes] = await Promise.all([
      financeApi.payables({ status: payableStatus.value || undefined }),
      financeApi.payableStatistics(),
    ])
    payableData.value = listRes.data
    Object.assign(payableStats, statsRes.data)
  } catch (error) {
    console.error(error)
    ElMessage.error('应付账款加载失败')
  } finally {
    payableLoading.value = false
  }
}

function onTabChange(name: string) {
  if (name === 'ap' && payableData.value.length === 0) {
    fetchPayables()
  }
}

async function payInvoice(invoice: Invoice) {
  try {
    await ElMessageBox.confirm(
      `确认发票 ${invoice.invoiceNo} 已收到客户款项 ¥${formatMoney(invoice.totalAmount)}？`,
      '登记收款',
      { type: 'warning' },
    )
  } catch {
    return
  }

  try {
    await financeApi.pay(invoice.id)
    ElMessage.success('收款登记完成')
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '收款登记失败')
  }
}

// ── 应付付款 ──
const payDialogVisible = ref(false)
const paySubmitting = ref(false)
const payTarget = ref<Payable | null>(null)
const payForm = reactive({
  amount: 0,
  method: '电汇',
  remarks: '',
})

function openPayDialog(row: Payable) {
  payTarget.value = row
  payForm.amount = Number((Number(row.totalAmount) - Number(row.paidAmount)).toFixed(2))
  payForm.method = '电汇'
  payForm.remarks = ''
  payDialogVisible.value = true
}

async function submitPay() {
  if (!payTarget.value) return
  if (!payForm.amount || payForm.amount <= 0) {
    ElMessage.warning('请输入付款金额')
    return
  }
  paySubmitting.value = true
  try {
    await financeApi.payPayable(payTarget.value.id, {
      amount: payForm.amount,
      method: payForm.method,
      remarks: payForm.remarks || undefined,
    })
    ElMessage.success('付款登记完成')
    payDialogVisible.value = false
    await Promise.all([fetchPayables(), fetchData()])
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '付款登记失败')
  } finally {
    paySubmitting.value = false
  }
}

onMounted(() => {
  fetchData()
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

.overdue {
  color: #f56c6c;
  font-size: 12px;
  font-weight: 400;
  margin-left: 6px;
}

.outstanding {
  color: #e6a23c;
  font-weight: 600;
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

.title {
  font-size: 16px;
  font-weight: 600;
}

.payments-panel {
  padding: 12px 24px;
}

.payments-title {
  font-size: 13px;
  font-weight: 600;
  color: #606266;
  margin-bottom: 8px;
}

.empty-text {
  color: #909399;
  font-size: 13px;
}
</style>
