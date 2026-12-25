<template>
  <div class="ecn-page">
    <el-card>
      <template #header>
        <div class="panel-header">
          <div>
            <span class="title">工程变更 ECN</span>
            <span class="subtitle">设计 / 工艺 / 材料 / 文档变更的评审、批准与实施闭环</span>
          </div>
          <div class="header-actions">
            <el-select v-model="statusFilter" size="small" clearable placeholder="全部状态" style="width: 130px" @change="fetchList">
              <el-option v-for="(label, value) in statusLabels" :key="value" :label="label" :value="value" />
            </el-select>
            <el-button size="small" @click="fetchList">刷新</el-button>
            <el-button size="small" type="primary" @click="openCreate">新建变更</el-button>
          </div>
        </div>
      </template>

      <el-table :data="list" v-loading="loading" row-key="id">
        <el-table-column prop="ecnNo" label="ECN 编号" width="170" />
        <el-table-column prop="title" label="标题" min-width="200" show-overflow-tooltip />
        <el-table-column label="类型" width="100">
          <template #default="{ row }">
            <el-tag size="small" effect="plain">{{ typeLabel(row.changeType) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="产品 / 版本" min-width="190">
          <template #default="{ row }">
            <template v-if="row.product">
              <div>{{ row.product.code }} · {{ row.product.name }}</div>
              <div class="revision-line">
                <span>{{ row.productRevision?.revisionNo || '-' }}</span>
                <span v-if="row.newRevision" class="revision-new">→ {{ row.newRevision.revisionNo }}</span>
              </div>
            </template>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="明细" width="80" align="center">
          <template #default="{ row }">{{ row._count?.items ?? row.items?.length ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag size="small" :type="statusTagType(row.status)">{{ statusLabels[row.status] || row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="requestedByName" label="申请人" width="100" />
        <el-table-column label="创建时间" width="160">
          <template #default="{ row }">{{ formatDate(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="{ row }">
            <el-button size="small" link type="primary" @click="openDetail(row.id)">处理</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-if="!loading && !list.length" description="暂无工程变更单" :image-size="70" />
    </el-card>

    <!-- 新建变更 -->
    <el-dialog v-model="createVisible" title="新建工程变更（ECN）" width="620px">
      <el-form :model="createForm" label-width="110px">
        <el-form-item label="变更标题" required>
          <el-input v-model="createForm.title" placeholder="如：叶轮型面公差调整" />
        </el-form-item>
        <el-form-item label="变更类型" required>
          <el-radio-group v-model="createForm.changeType" @change="onCreateTypeChange">
            <el-radio value="DESIGN">设计变更</el-radio>
            <el-radio value="PROCESS">工艺变更</el-radio>
            <el-radio value="MATERIAL">材料变更</el-radio>
            <el-radio value="DOCUMENT">文档变更</el-radio>
          </el-radio-group>
        </el-form-item>
        <template v-if="createForm.changeType === 'DESIGN'">
          <el-form-item label="产品" required>
            <el-select v-model="createProductId" filterable style="width: 100%" placeholder="请选择产品" @change="loadCreateRevisions">
              <el-option v-for="p in products" :key="p.id" :label="`${p.code} · ${p.name}`" :value="p.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="产品版本" required>
            <el-select v-model="createForm.productRevisionId" style="width: 100%" placeholder="请选择版本">
              <el-option
                v-for="r in createRevisions"
                :key="r.id"
                :label="`${r.revisionNo}（${r.status}）`"
                :value="r.id"
              />
            </el-select>
          </el-form-item>
        </template>
        <el-form-item v-if="createForm.changeType === 'PROCESS'" label="工艺路线" required>
          <el-select v-model="createForm.routingId" filterable style="width: 100%" placeholder="请选择工艺路线">
            <el-option
              v-for="r in routings"
              :key="r.id"
              :label="`${r.routingNo} · ${r.productRevision?.product?.code || ''} Rev${r.revision}（${r.status}）`"
              :value="r.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item v-if="createForm.changeType === 'DOCUMENT'" label="工程文档" required>
          <el-select v-model="createForm.documentId" filterable style="width: 100%" placeholder="请选择工程文档">
            <el-option
              v-for="d in documents"
              :key="d.id"
              :label="`${d.documentNo} · ${d.name}（V${d.version}）`"
              :value="d.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="变更内容" required>
          <el-input v-model="createForm.description" type="textarea" :rows="3" placeholder="描述变更的具体内容" />
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input v-model="createForm.reason" type="textarea" :rows="2" placeholder="提交评审前必填" />
        </el-form-item>
        <el-form-item label="影响分析">
          <el-input
            v-model="createForm.impactAssessment"
            type="textarea"
            :rows="2"
            placeholder="产品 / 在制工单 / 库存 / 客户影响，提交评审前必填"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="createForm.remarks" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleCreate">创建并维护明细</el-button>
      </template>
    </el-dialog>

    <!-- 变更详情与处理 -->
    <el-drawer v-model="detailVisible" title="工程变更单处理" size="720px" @closed="onDetailClosed">
      <div v-if="detail" v-loading="detailLoading" class="detail-body">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="ECN 编号">{{ detail.ecnNo }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag size="small" :type="statusTagType(detail.status)">{{ statusLabels[detail.status] || detail.status }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="标题" :span="2">{{ detail.title }}</el-descriptions-item>
          <el-descriptions-item label="变更类型">{{ typeLabel(detail.changeType) }}</el-descriptions-item>
          <el-descriptions-item label="申请人">{{ detail.requestedByName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="产品" :span="2">
            <template v-if="detail.product">{{ detail.product.code }} · {{ detail.product.name }}</template>
            <span v-else>-</span>
          </el-descriptions-item>
          <el-descriptions-item label="原版本">{{ detail.productRevision?.revisionNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="新版本">{{ detail.newRevision?.revisionNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="工艺路线" :span="2">
            <template v-if="detail.routing">
              {{ detail.routing.routingNo }} Rev{{ detail.routing.revision }}（{{ detail.routing.status }}）
              <span v-if="detail.newRouting" class="revision-new">
                → {{ detail.newRouting.routingNo }} Rev{{ detail.newRouting.revision }}
              </span>
            </template>
            <span v-else>-</span>
          </el-descriptions-item>
          <el-descriptions-item label="工程文档" :span="2">
            <template v-if="detail.document">{{ detail.document.documentNo }} · {{ detail.document.name }}</template>
            <span v-else>-</span>
          </el-descriptions-item>
          <el-descriptions-item label="变更内容" :span="2">{{ detail.description }}</el-descriptions-item>
          <el-descriptions-item label="变更原因" :span="2">{{ detail.reason || '-' }}</el-descriptions-item>
          <el-descriptions-item label="影响分析" :span="2">{{ detail.impactAssessment || '-' }}</el-descriptions-item>
          <el-descriptions-item label="驳回原因" :span="2">
            <span :class="{ 'danger-text': detail.rejectedReason }">{{ detail.rejectedReason || '-' }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="批准人">{{ detail.approvedByName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="批准时间">{{ formatDate(detail.approvedAt) || '-' }}</el-descriptions-item>
          <el-descriptions-item label="实施时间">{{ formatDate(detail.implementedAt) || '-' }}</el-descriptions-item>
          <el-descriptions-item label="生效时间">{{ formatDate(detail.effectiveAt) || '-' }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remarks || '-' }}</el-descriptions-item>
        </el-descriptions>

        <div class="section-header">
          <span>自动影响分析</span>
          <el-button size="small" type="primary" plain :loading="impactLoading" @click="loadImpactAnalysis">
            {{ impactData ? '重新分析' : '运行分析' }}
          </el-button>
        </div>
        <div v-if="impactData" class="impact-section">
          <el-alert
            :type="impactData.riskLevel === 'HIGH' ? 'error' : impactData.riskLevel === 'MEDIUM' ? 'warning' : 'success'"
            :title="impactData.summary"
            :closable="false"
            show-icon
            style="margin-bottom: 12px"
          />
          <el-row :gutter="12" class="impact-stats">
            <el-col :span="12">
              <el-card shadow="never" class="stat-card">
                <div class="stat-value">{{ impactData.bom.length }}</div>
                <div class="stat-label">BOM 物料项</div>
              </el-card>
            </el-col>
            <el-col :span="12">
              <el-card shadow="never" class="stat-card">
                <div class="stat-value">{{ impactData.openWorkOrders.length }}</div>
                <div class="stat-label">在制工单</div>
              </el-card>
            </el-col>
            <el-col :span="12" style="margin-top: 12px">
              <el-card shadow="never" class="stat-card">
                <div class="stat-value">{{ impactData.pendingShipments.length }}</div>
                <div class="stat-label">待发货单</div>
              </el-card>
            </el-col>
            <el-col :span="12" style="margin-top: 12px">
              <el-card shadow="never" class="stat-card">
                <div class="stat-value">{{ impactData.affectedCustomers.length }}</div>
                <div class="stat-label">受影响客户</div>
              </el-card>
            </el-col>
          </el-row>

          <el-tabs v-if="impactData.bom.length || impactData.openWorkOrders.length" style="margin-top: 12px">
            <el-tab-pane :label="`BOM (${impactData.bom.length})`" v-if="impactData.bom.length">
              <el-table :data="impactData.bom" size="small" border>
                <el-table-column label="类型" width="100">
                  <template #default="{ row }">{{ row.componentType === 'MATERIAL' ? '原材料' : '子件' }}</template>
                </el-table-column>
                <el-table-column label="物料/子件" min-width="160">
                  <template #default="{ row }">{{ row.materialName || row.childProductName || '-' }}</template>
                </el-table-column>
                <el-table-column prop="quantity" label="数量" width="80" />
                <el-table-column prop="unit" label="单位" width="60" />
                <el-table-column prop="scrapRate" label="损耗%" width="80" />
              </el-table>
            </el-tab-pane>
            <el-tab-pane :label="`在制工单 (${impactData.openWorkOrders.length})`" v-if="impactData.openWorkOrders.length">
              <el-table :data="impactData.openWorkOrders" size="small" border>
                <el-table-column prop="workOrderNo" label="工单号" width="170" />
                <el-table-column label="状态" width="100">
                  <template #default="{ row }">
                    <el-tag size="small">{{ row.status }}</el-tag>
                  </template>
                </el-table-column>
                <el-table-column prop="quantity" label="数量" width="80" />
                <el-table-column label="创建时间" width="160">
                  <template #default="{ row }">{{ formatDate(row.createdAt) }}</template>
                </el-table-column>
              </el-table>
            </el-tab-pane>
            <el-tab-pane :label="`待发货 (${impactData.pendingShipments.length})`" v-if="impactData.pendingShipments.length">
              <el-table :data="impactData.pendingShipments" size="small" border>
                <el-table-column prop="shipmentNo" label="发货单号" width="170" />
                <el-table-column prop="customerName" label="客户" min-width="180" show-overflow-tooltip />
                <el-table-column label="发货日期" width="160">
                  <template #default="{ row }">{{ formatDate(row.shippedAt) }}</template>
                </el-table-column>
              </el-table>
            </el-tab-pane>
            <el-tab-pane :label="`客户 (${impactData.affectedCustomers.length})`" v-if="impactData.affectedCustomers.length">
              <div style="padding: 8px 0">
                <el-tag v-for="c in impactData.affectedCustomers" :key="c" size="small" style="margin: 4px">
                  {{ c }}
                </el-tag>
              </div>
            </el-tab-pane>
          </el-tabs>
          <el-empty v-else-if="!impactData.bom.length && !impactData.openWorkOrders.length && !impactData.pendingShipments.length"
            description="无受影响的 BOM/工单/发货" :image-size="50" style="margin-top: 10px" />
        </div>
        <el-empty v-else description="点击「运行分析」自动计算 BOM 级联、在制工单、待发货和客户影响" :image-size="50" style="margin-top: 10px" />

        <div class="section-header">
          <span>变更明细</span>
          <el-button v-if="editable" size="small" type="primary" plain @click="openItemDialog()">新增明细</el-button>
        </div>
        <el-table :data="detail.items || []" size="small" border>
          <el-table-column label="对象类型" width="110">
            <template #default="{ row }">{{ targetTypeLabel(row.targetType) }}</template>
          </el-table-column>
          <el-table-column prop="targetName" label="变更对象" min-width="150" />
          <el-table-column prop="oldValue" label="变更前" min-width="120" show-overflow-tooltip>
            <template #default="{ row }">{{ row.oldValue || '-' }}</template>
          </el-table-column>
          <el-table-column prop="newValue" label="变更后" min-width="120" show-overflow-tooltip>
            <template #default="{ row }">{{ row.newValue || '-' }}</template>
          </el-table-column>
          <el-table-column prop="remarks" label="备注" min-width="110" show-overflow-tooltip />
          <el-table-column v-if="editable" label="操作" width="110">
            <template #default="{ row }">
              <el-button size="small" link type="primary" @click="openItemDialog(row)">编辑</el-button>
              <el-button size="small" link type="danger" @click="handleDeleteItem(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-empty v-if="!(detail.items || []).length" description="尚未维护变更明细" :image-size="60" />

        <div class="footer-actions">
          <el-button v-if="editable" @click="openEditMeta">编辑基本信息</el-button>
          <el-button v-if="editable" type="primary" :loading="submitting" @click="handleSubmit">提交评审</el-button>
          <template v-if="detail.status === 'SUBMITTED'">
            <el-button type="danger" plain :loading="submitting" @click="handleReject">驳回</el-button>
            <el-button type="primary" :loading="submitting" @click="handleApprove">批准</el-button>
          </template>
          <el-button
            v-if="detail.status === 'APPROVED'"
            type="success"
            :loading="submitting"
            @click="handleImplement"
          >
            实施变更
          </el-button>
          <el-button v-if="detail.status === 'IMPLEMENTED'" type="primary" :loading="submitting" @click="handleClose">
            关闭 ECN
          </el-button>
        </div>
      </div>
    </el-drawer>

    <!-- 基本信息编辑 -->
    <el-dialog v-model="metaVisible" title="编辑 ECN 基本信息" width="560px">
      <el-form :model="metaForm" label-width="100px">
        <el-form-item label="标题" required>
          <el-input v-model="metaForm.title" />
        </el-form-item>
        <el-form-item label="变更原因">
          <el-input v-model="metaForm.reason" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="影响分析">
          <el-input v-model="metaForm.impactAssessment" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="变更内容">
          <el-input v-model="metaForm.description" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="metaForm.remarks" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="metaVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSaveMeta">保存</el-button>
      </template>
    </el-dialog>

    <!-- 明细新增/编辑 -->
    <el-dialog v-model="itemVisible" :title="itemForm.id ? '编辑变更明细' : '新增变更明细'" width="520px">
      <el-form :model="itemForm" label-width="90px">
        <el-form-item label="对象类型">
          <el-select v-model="itemForm.targetType" style="width: 100%">
            <el-option label="图纸" value="DRAWING" />
            <el-option label="工程文档" value="DOCUMENT" />
            <el-option label="BOM" value="BOM" />
            <el-option label="工艺路线" value="ROUTING" />
            <el-option label="工序" value="OPERATION" />
            <el-option label="材料" value="MATERIAL" />
            <el-option label="检验特性" value="CHARACTERISTIC" />
          </el-select>
        </el-form-item>
        <el-form-item label="变更对象" required>
          <el-input v-model="itemForm.targetName" placeholder="如：叶轮零件图 / 粗铣工序" />
        </el-form-item>
        <el-form-item label="变更前">
          <el-input v-model="itemForm.oldValue" />
        </el-form-item>
        <el-form-item label="变更后">
          <el-input v-model="itemForm.newValue" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="itemForm.remarks" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="itemVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSaveItem">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ecnApi, productApi, engineeringApi } from '../../api'

const statusLabels: Record<string, string> = {
  DRAFT: '草稿',
  SUBMITTED: '待评审',
  APPROVED: '已批准',
  REJECTED: '已驳回',
  IMPLEMENTED: '已实施',
  CLOSED: '已关闭',
}

const typeLabels: Record<string, string> = {
  DESIGN: '设计变更',
  PROCESS: '工艺变更',
  MATERIAL: '材料变更',
  DOCUMENT: '文档变更',
}

const targetTypeLabels: Record<string, string> = {
  DRAWING: '图纸',
  DOCUMENT: '工程文档',
  BOM: 'BOM',
  ROUTING: '工艺路线',
  OPERATION: '工序',
  MATERIAL: '材料',
  CHARACTERISTIC: '检验特性',
}

const loading = ref(false)
const submitting = ref(false)
const list = ref<any[]>([])
const statusFilter = ref('')
const products = ref<any[]>([])
const routings = ref<any[]>([])
const documents = ref<any[]>([])

const createVisible = ref(false)
const createProductId = ref('')
const createRevisions = ref<any[]>([])
const createForm = ref<any>({
  title: '',
  changeType: 'DESIGN',
  productRevisionId: '',
  routingId: '',
  documentId: '',
  description: '',
  reason: '',
  impactAssessment: '',
  remarks: '',
})

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<any>(null)
const impactData = ref<any>(null)
const impactLoading = ref(false)

const metaVisible = ref(false)
const metaForm = ref<any>({})

const itemVisible = ref(false)
const itemForm = ref<any>({})

const editable = computed(() => ['DRAFT', 'REJECTED'].includes(detail.value?.status || ''))

function statusTagType(status: string) {
  if (status === 'APPROVED') return 'primary'
  if (status === 'REJECTED') return 'danger'
  if (status === 'IMPLEMENTED') return 'success'
  if (status === 'SUBMITTED') return 'warning'
  return 'info'
}

function typeLabel(type: string) {
  return typeLabels[type] || type
}

function targetTypeLabel(type: string) {
  return targetTypeLabels[type] || type
}

function formatDate(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('zh-CN', { hour12: false })
}

function errorMessage(error: any) {
  const msg = error?.response?.data?.message
  if (Array.isArray(msg)) return msg.join('; ')
  return msg || error?.message || '操作失败'
}

async function fetchList() {
  loading.value = true
  try {
    const res = await ecnApi.findAll(statusFilter.value ? { status: statusFilter.value } : undefined)
    list.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    loading.value = false
  }
}

async function loadBaseData() {
  try {
    const [pRes, rRes, dRes] = await Promise.all([
      productApi.findAll(),
      engineeringApi.getRoutings(),
      engineeringApi.getDocuments(),
    ])
    products.value = pRes.data
    routings.value = rRes.data
    documents.value = dRes.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

// ── 新建 ──
function openCreate() {
  createProductId.value = ''
  createRevisions.value = []
  createForm.value = {
    title: '',
    changeType: 'DESIGN',
    productRevisionId: '',
    routingId: '',
    documentId: '',
    description: '',
    reason: '',
    impactAssessment: '',
    remarks: '',
  }
  createVisible.value = true
}

function onCreateTypeChange() {
  createForm.value.productRevisionId = ''
  createForm.value.routingId = ''
  createForm.value.documentId = ''
}

async function loadCreateRevisions() {
  createForm.value.productRevisionId = ''
  if (!createProductId.value) {
    createRevisions.value = []
    return
  }
  try {
    const res = await productApi.getRevisions(createProductId.value)
    createRevisions.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

async function handleCreate() {
  if (!createForm.value.title?.trim()) return ElMessage.warning('请填写变更标题')
  if (!createForm.value.description?.trim()) return ElMessage.warning('请填写变更内容')
  if (createForm.value.changeType === 'DESIGN' && !createForm.value.productRevisionId) {
    return ElMessage.warning('设计变更需选择产品版本')
  }
  if (createForm.value.changeType === 'PROCESS' && !createForm.value.routingId) {
    return ElMessage.warning('工艺变更需选择工艺路线')
  }
  if (createForm.value.changeType === 'DOCUMENT' && !createForm.value.documentId) {
    return ElMessage.warning('文档变更需选择工程文档')
  }
  submitting.value = true
  try {
    const res = await ecnApi.create(createForm.value)
    ElMessage.success(`已创建 ${res.data.ecnNo}`)
    createVisible.value = false
    await fetchList()
    await openDetail(res.data.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

// ── 详情 ──
async function openDetail(id: string) {
  detailVisible.value = true
  detail.value = null
  await loadDetail(id)
}

async function loadDetail(id: string) {
  detailLoading.value = true
  try {
    const res = await ecnApi.findOne(id)
    detail.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    detailLoading.value = false
  }
}

function onDetailClosed() {
  detail.value = null
  impactData.value = null
}

async function loadImpactAnalysis() {
  if (!detail.value?.id) return
  impactLoading.value = true
  try {
    const res = await ecnApi.impactAnalysis(detail.value.id)
    impactData.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    impactLoading.value = false
  }
}

function openEditMeta() {
  metaForm.value = {
    title: detail.value.title,
    reason: detail.value.reason,
    impactAssessment: detail.value.impactAssessment,
    description: detail.value.description,
    remarks: detail.value.remarks,
  }
  metaVisible.value = true
}

async function handleSaveMeta() {
  submitting.value = true
  try {
    await ecnApi.update(detail.value.id, metaForm.value)
    ElMessage.success('已保存')
    metaVisible.value = false
    await loadDetail(detail.value.id)
    await fetchList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

// ── 明细 ──
function openItemDialog(row?: any) {
  itemForm.value = row
    ? { ...row }
    : { targetType: 'DRAWING', targetName: '', oldValue: '', newValue: '', remarks: '' }
  itemVisible.value = true
}

async function handleSaveItem() {
  if (!itemForm.value.targetName?.trim()) return ElMessage.warning('请填写变更对象')
  submitting.value = true
  try {
    if (itemForm.value.id) {
      await ecnApi.updateItem(detail.value.id, itemForm.value.id, itemForm.value)
    } else {
      await ecnApi.addItem(detail.value.id, itemForm.value)
    }
    ElMessage.success('已保存明细')
    itemVisible.value = false
    await loadDetail(detail.value.id)
    await fetchList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

async function handleDeleteItem(row: any) {
  try {
    await ElMessageBox.confirm(`确认删除变更对象「${row.targetName}」？`, '提示', { type: 'warning' })
  } catch {
    return
  }
  try {
    await ecnApi.deleteItem(detail.value.id, row.id)
    ElMessage.success('已删除')
    await loadDetail(detail.value.id)
    await fetchList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

// ── 流程 ──
async function handleSubmit() {
  submitting.value = true
  try {
    await ecnApi.submit(detail.value.id)
    ElMessage.success('已提交评审')
    await loadDetail(detail.value.id)
    await fetchList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

async function handleApprove() {
  try {
    await ElMessageBox.confirm('批准后该 ECN 将进入待实施状态，确认批准？', '批准变更', { type: 'warning' })
  } catch {
    return
  }
  submitting.value = true
  try {
    await ecnApi.approve(detail.value.id)
    ElMessage.success('已批准')
    await loadDetail(detail.value.id)
    await fetchList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

async function handleReject() {
  let reason = ''
  try {
    const res = await ElMessageBox.prompt('请填写驳回原因', '驳回变更', {
      inputType: 'textarea',
      inputValidator: (value) => (value?.trim() ? true : '驳回原因不能为空'),
    })
    reason = res.value
  } catch {
    return
  }
  submitting.value = true
  try {
    await ecnApi.reject(detail.value.id, reason)
    ElMessage.success('已驳回')
    await loadDetail(detail.value.id)
    await fetchList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

async function handleImplement() {
  try {
    await ElMessageBox.confirm(
      '实施后将自动创建新的产品版本 / 工艺路线版本，并将旧版本置为已替代。确认实施？',
      '实施变更',
      { type: 'warning' },
    )
  } catch {
    return
  }
  submitting.value = true
  try {
    await ecnApi.implement(detail.value.id, { effectiveAt: new Date().toISOString() })
    ElMessage.success('变更已实施，已生成新版本')
    await loadDetail(detail.value.id)
    await fetchList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

async function handleClose() {
  try {
    await ElMessageBox.confirm('确认关闭该 ECN？关闭后流程结束。', '关闭 ECN', { type: 'warning' })
  } catch {
    return
  }
  submitting.value = true
  try {
    await ecnApi.close(detail.value.id, '变更已实施并关闭')
    ElMessage.success('已关闭')
    await loadDetail(detail.value.id)
    await fetchList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  await Promise.all([loadBaseData(), fetchList()])
})
</script>

<style scoped>
.ecn-page {
  padding: 4px;
}

.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.title {
  font-size: 16px;
  font-weight: 600;
  margin-right: 10px;
}

.subtitle {
  font-size: 12px;
  color: #909399;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.revision-line {
  font-size: 12px;
  color: #606266;
}

.revision-new {
  color: #67c23a;
  margin-left: 4px;
}

.detail-body {
  padding: 0 4px 16px;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 18px 0 10px;
  font-weight: 600;
}

.footer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
  padding-top: 14px;
  border-top: 1px solid #ebeef5;
}

.danger-text {
  color: #f56c6c;
}

.impact-stats {
  margin-bottom: 4px;
}

.stat-card {
  text-align: center;
  min-height: 90px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.stat-card :deep(.el-card__body) {
  width: 100%;
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
  color: #303133;
}

.stat-label {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}
</style>
