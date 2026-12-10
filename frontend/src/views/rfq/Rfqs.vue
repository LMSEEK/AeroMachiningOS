<template>
  <div class="rfqs">
    <el-card>
      <template #header>
        <div class="card-header">
          <div>
            <span class="title">询价管理</span>
            <span class="subtitle">四部门评审通过后进入报价</span>
          </div>
          <div class="header-actions">
            <el-button type="primary" @click="openCreate">新建询价</el-button>
            <el-button @click="fetchData" :loading="loading">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table :data="tableData" v-loading="loading" border>
        <el-table-column prop="rfqNo" label="询价单号" width="150" />
        <el-table-column label="客户" min-width="140">
          <template #default="{ row }">{{ row.customer?.name || '-' }}</template>
        </el-table-column>
        <el-table-column prop="productName" label="产品名称" min-width="140" />
        <el-table-column prop="drawingNo" label="图号" width="130">
          <template #default="{ row }">{{ row.drawingNo || '-' }}</template>
        </el-table-column>
        <el-table-column prop="quantity" label="数量" width="90" />
        <el-table-column label="要求交期" width="115">
          <template #default="{ row }">{{ formatDate(row.requiredDate) }}</template>
        </el-table-column>
        <el-table-column label="评审进度" width="110">
          <template #default="{ row }">
            <el-tag :type="(row.reviews?.length || 0) >= 4 ? 'success' : 'info'" size="small">
              {{ row.reviews?.length || 0 }} / 4
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="170" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDetail(row)">详情</el-button>
            <el-button
              v-if="canReview(row)"
              link
              type="warning"
              @click="openReview(row)"
            >
              评审
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无询价单，点击新建开始" />
        </template>
      </el-table>
    </el-card>

    <!-- 新建询价 -->
    <el-dialog v-model="createVisible" title="新建询价单" width="600px" destroy-on-close>
      <el-form :model="createForm" label-width="90px">
        <el-form-item label="客户" required>
          <el-select v-model="createForm.customerId" filterable placeholder="请选择客户" style="width: 100%">
            <el-option
              v-for="customer in customers"
              :key="customer.id"
              :label="`${customer.name}（${customer.code}）`"
              :value="customer.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="主题" required>
          <el-input v-model="createForm.subject" placeholder="如 TC4 钛合金结构件询价" />
        </el-form-item>
        <el-form-item label="产品名称" required>
          <el-input v-model="createForm.productName" placeholder="如 发动机支架" />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="图号">
              <el-input v-model="createForm.drawingNo" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="图版次">
              <el-input v-model="createForm.drawingRevision" placeholder="选填" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="数量" required>
              <el-input-number v-model="createForm.quantity" :min="1" :precision="0" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="要求交期">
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
        <el-form-item label="说明">
          <el-input v-model="createForm.description" type="textarea" :rows="2" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>

    <!-- 部门评审 -->
    <el-dialog v-model="reviewVisible" title="询价评审" width="500px" destroy-on-close>
      <el-form :model="reviewForm" label-width="90px">
        <el-form-item label="询价单号">{{ reviewForm.rfqNo }}</el-form-item>
        <el-form-item label="评审部门" required>
          <el-select v-model="reviewForm.department" placeholder="请选择部门" style="width: 100%">
            <el-option v-for="dept in reviewDepartments" :key="dept" :label="dept" :value="dept" />
          </el-select>
        </el-form-item>
        <el-form-item label="评审结论" required>
          <el-radio-group v-model="reviewForm.result">
            <el-radio value="APPROVED">通过</el-radio>
            <el-radio value="REJECTED">不通过</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="风险等级">
          <el-select v-model="reviewForm.riskLevel" placeholder="选填" clearable style="width: 100%">
            <el-option label="低" value="LOW" />
            <el-option label="中" value="MEDIUM" />
            <el-option label="高" value="HIGH" />
          </el-select>
        </el-form-item>
        <el-form-item label="评审意见">
          <el-input v-model="reviewForm.comments" type="textarea" :rows="2" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reviewVisible = false">取消</el-button>
        <el-button type="primary" :loading="reviewing" @click="submitReview">提交评审</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" title="询价详情" size="640px">
      <template v-if="currentRfq">
        <el-descriptions :column="2" border size="small" class="detail-desc">
          <el-descriptions-item label="询价单号">{{ currentRfq.rfqNo }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusType(currentRfq.status)">{{ statusLabel(currentRfq.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="客户">{{ currentRfq.customer?.name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="产品">{{ currentRfq.productName }}</el-descriptions-item>
          <el-descriptions-item label="图号">{{ currentRfq.drawingNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="图版次">{{ currentRfq.drawingRevision || '-' }}</el-descriptions-item>
          <el-descriptions-item label="数量">{{ currentRfq.quantity }}</el-descriptions-item>
          <el-descriptions-item label="要求交期">{{ formatDate(currentRfq.requiredDate) }}</el-descriptions-item>
        </el-descriptions>

        <div class="section-title">评审记录</div>
        <el-table :data="currentRfq.reviews || []" border size="small">
          <el-table-column prop="department" label="部门" width="100" />
          <el-table-column label="结论" width="100">
            <template #default="{ row }">
              <el-tag :type="row.result === 'APPROVED' ? 'success' : 'danger'" size="small">
                {{ row.result === 'APPROVED' ? '通过' : '不通过' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="riskLevel" label="风险" width="90" />
          <el-table-column prop="comments" label="意见" min-width="140" />
          <el-table-column label="时间" width="160">
            <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
          </el-table-column>
          <template #empty>
            <el-empty description="暂无评审记录" />
          </template>
        </el-table>
      </template>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { customerApi, rfqApi } from '../../api'

const loading = ref(false)
const creating = ref(false)
const reviewing = ref(false)
const tableData = ref<any[]>([])
const customers = ref<any[]>([])

const createVisible = ref(false)
const createForm = reactive({
  customerId: '',
  subject: '',
  productName: '',
  drawingNo: '',
  drawingRevision: '',
  quantity: 1,
  requiredDate: '',
  description: '',
})

const reviewVisible = ref(false)
const reviewForm = reactive({
  id: '',
  rfqNo: '',
  department: '',
  result: 'APPROVED',
  riskLevel: '',
  comments: '',
})

const detailVisible = ref(false)
const currentRfq = ref<any>(null)

const reviewDepartments = ['技术部', '质量部', '生产部', '采购部']

const STATUS_LABELS: Record<string, string> = {
  CREATED: '已创建',
  REVIEWING: '评审中',
  QUOTING: '报价中',
  QUOTED: '已报价',
  WON: '已中标',
  REJECTED: '已拒绝',
}

function statusLabel(status: string) {
  return STATUS_LABELS[status] || status
}

function statusType(status: string) {
  if (status === 'QUOTING') return 'warning'
  if (status === 'WON') return 'success'
  if (status === 'REJECTED') return 'danger'
  return 'info'
}

function canReview(rfq: any) {
  return ['CREATED', 'REVIEWING'].includes(rfq.status) && (rfq.reviews?.length || 0) < 4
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
    const res = await rfqApi.findAll()
    tableData.value = res.data
  } catch (error) {
    console.error(error)
    ElMessage.error('询价单加载失败')
  } finally {
    loading.value = false
  }
}

async function loadCustomers() {
  try {
    const res = await customerApi.findAll()
    customers.value = res.data
  } catch (error) {
    console.error(error)
  }
}

function openCreate() {
  createForm.customerId = ''
  createForm.subject = ''
  createForm.productName = ''
  createForm.drawingNo = ''
  createForm.drawingRevision = ''
  createForm.quantity = 1
  createForm.requiredDate = ''
  createForm.description = ''
  createVisible.value = true
  if (!customers.value.length) {
    loadCustomers()
  }
}

async function submitCreate() {
  if (!createForm.customerId || !createForm.subject || !createForm.productName) {
    ElMessage.warning('请填写客户、主题和产品名称')
    return
  }
  if (!createForm.quantity || createForm.quantity <= 0) {
    ElMessage.warning('数量必须大于 0')
    return
  }

  creating.value = true
  try {
    const res = await rfqApi.create({
      customerId: createForm.customerId,
      subject: createForm.subject,
      productName: createForm.productName,
      drawingNo: createForm.drawingNo || undefined,
      drawingRevision: createForm.drawingRevision || undefined,
      quantity: createForm.quantity,
      requiredDate: createForm.requiredDate || undefined,
      description: createForm.description || undefined,
    })
    ElMessage.success(`询价单 ${res.data.rfqNo} 已创建`)
    createVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '创建失败')
  } finally {
    creating.value = false
  }
}

function openReview(rfq: any) {
  reviewForm.id = rfq.id
  reviewForm.rfqNo = rfq.rfqNo
  const used = (rfq.reviews || []).map((r: any) => r.department)
  reviewForm.department = reviewDepartments.find((d) => !used.includes(d)) || ''
  reviewForm.result = 'APPROVED'
  reviewForm.riskLevel = ''
  reviewForm.comments = ''
  reviewVisible.value = true
}

async function submitReview() {
  if (!reviewForm.department) {
    ElMessage.warning('请选择评审部门')
    return
  }
  reviewing.value = true
  try {
    const res = await rfqApi.submitReview(reviewForm.id, reviewForm.department, {
      result: reviewForm.result,
      riskLevel: reviewForm.riskLevel || undefined,
      comments: reviewForm.comments || undefined,
    })
    ElMessage.success(
      res.data?.status === 'QUOTING'
        ? '四部门评审通过，已进入报价阶段'
        : res.data?.status === 'REJECTED'
          ? '评审不通过，询价已关闭'
          : '评审已记录',
    )
    reviewVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '评审提交失败')
  } finally {
    reviewing.value = false
  }
}

function openDetail(rfq: any) {
  currentRfq.value = rfq
  detailVisible.value = true
}

onMounted(() => {
  fetchData()
  loadCustomers()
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

.detail-desc {
  margin-bottom: 16px;
}

.section-title {
  font-weight: 600;
  margin-bottom: 8px;
}
</style>
