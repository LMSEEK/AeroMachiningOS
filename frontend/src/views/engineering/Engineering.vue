<template>
  <div class="engineering">
    <el-card>
      <template #header>
        <div class="header-flex">
          <span>工艺路线管理</span>
          <el-button type="primary" @click="handleCreateRouting">新建工艺路线</el-button>
        </div>
      </template>
      <el-table :data="routings" v-loading="loading">
        <el-table-column prop="routingNo" label="工艺路线号" width="150" />
        <el-table-column prop="productRevision.product.name" label="产品" />
        <el-table-column prop="productRevision.revisionNo" label="版本" width="80" />
        <el-table-column prop="revision" label="工艺版本" width="80" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.status)">{{ getStatusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="operationCount" label="工序数" width="80" />
        <el-table-column prop="action" label="操作" width="200">
          <template #default="{ row }">
            <el-button size="small" @click="viewRouting(row)">查看工序</el-button>
            <el-button v-if="row.status === 'DRAFT'" size="small" @click="handleRelease(row)">发布</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog :title="routingDetail?.routingNo || '工艺路线详情'" v-model="routingDetailVisible" width="800px">
      <div v-if="routingDetail">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-descriptions :column="1" border>
              <el-descriptions-item label="工艺路线号">{{ routingDetail.routingNo }}</el-descriptions-item>
              <el-descriptions-item label="产品">{{ routingDetail.productRevision?.product?.name }}</el-descriptions-item>
              <el-descriptions-item label="产品版本">{{ routingDetail.productRevision?.revisionNo }}</el-descriptions-item>
              <el-descriptions-item label="工艺版本">{{ routingDetail.revision }}</el-descriptions-item>
              <el-descriptions-item label="状态">
                <el-tag :type="getStatusType(routingDetail.status)">{{ getStatusLabel(routingDetail.status) }}</el-tag>
              </el-descriptions-item>
              <el-descriptions-item v-if="routingDetail.effectiveAt" label="生效时间">
                {{ formatDate(routingDetail.effectiveAt) }}
              </el-descriptions-item>
            </el-descriptions>
          </el-col>
          <el-col :span="12">
            <el-descriptions :column="1" border>
              <el-descriptions-item label="创建时间">{{ formatDate(routingDetail.createdAt) }}</el-descriptions-item>
              <el-descriptions-item label="更新时间">{{ formatDate(routingDetail.updatedAt) }}</el-descriptions-item>
            </el-descriptions>
          </el-col>
        </el-row>

        <el-divider />

        <div class="operations-section">
          <div class="section-header">
            <span class="section-title">工序列表</span>
            <div class="section-actions">
              <el-button size="small" @click="openCharacteristicList">特性清单</el-button>
              <el-button v-if="routingDetail.status === 'DRAFT'" size="small" type="primary" @click="handleAddOperation">添加工序</el-button>
            </div>
          </div>
          <el-table :data="operations" size="small">
            <el-table-column prop="sequenceNo" label="序号" width="60" />
            <el-table-column prop="operationNo" label="工序号" width="100" />
            <el-table-column prop="name" label="工序名称" />
            <el-table-column prop="workCenter" label="工作中心" width="100" />
            <el-table-column prop="standardHours" label="标准工时" width="100">
              <template #default="{ row }">{{ row.standardHours }}h</template>
            </el-table-column>
            <el-table-column prop="isOutsourcing" label="外协" width="80">
              <template #default="{ row }">
                <el-tag :type="row.isOutsourcing ? 'warning' : 'success'">
                  {{ row.isOutsourcing ? '是' : '否' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="inspectionRequired" label="需检验" width="80">
              <template #default="{ row }">
                <el-tag :type="row.inspectionRequired ? 'primary' : 'info'">
                  {{ row.inspectionRequired ? '是' : '否' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="关键/特殊" width="150">
              <template #default="{ row }">
                <el-tag v-if="row.isKeyOperation" type="danger" size="small" style="margin-right: 4px">关键</el-tag>
                <el-tooltip
                  v-if="row.isSpecialProcess"
                  :content="`${row.specialProcessType || '特殊过程'} / 批准号 ${row.processApprovalNo || '-'}`"
                >
                  <el-tag type="warning" size="small">特殊过程</el-tag>
                </el-tooltip>
                <span v-if="!row.isKeyOperation && !row.isSpecialProcess">-</span>
              </template>
            </el-table-column>
            <el-table-column prop="action" label="操作" width="120">
              <template #default="{ row }">
                <el-button v-if="routingDetail.status === 'DRAFT'" size="small" @click="handleEditOperation(row)">编辑</el-button>
                <el-button v-if="routingDetail.status === 'DRAFT'" size="small" type="danger" @click="handleDeleteOperation(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </div>
    </el-dialog>

    <el-dialog :title="isOperationEdit ? '编辑工序' : '添加工序'" v-model="operationDialogVisible" width="500px">
      <el-form :model="operationForm" label-width="120px">
        <el-form-item label="工序号">
          <el-input v-model="operationForm.operationNo" placeholder="如 OP10" />
        </el-form-item>
        <el-form-item label="工序名称">
          <el-input v-model="operationForm.name" placeholder="如 下料" />
        </el-form-item>
        <el-form-item label="顺序号">
          <el-input-number v-model="operationForm.sequenceNo" :min="1" />
        </el-form-item>
        <el-form-item label="工作中心">
          <el-select
            v-model="operationForm.workCenter"
            placeholder="选择或输入工作中心编码"
            filterable
            allow-create
            default-first-option
            style="width: 100%"
          >
            <el-option
              v-for="center in workCenters"
              :key="center.id"
              :label="`${center.code} ${center.name}`"
              :value="center.code"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="标准工时(h)">
          <el-input-number v-model="operationForm.standardHours" :min="0" step="0.5" />
        </el-form-item>
        <el-form-item label="外协工序">
          <el-switch v-model="operationForm.isOutsourcing" />
        </el-form-item>
        <template v-if="operationForm.isOutsourcing">
          <el-form-item label="外协供应商">
            <el-select
              v-model="operationForm.outsourcingSupplierId"
              filterable
              clearable
              placeholder="选择已批准的供应商（留空则派工时自动匹配）"
              style="width: 100%"
            >
              <el-option
                v-for="supplier in suppliers"
                :key="supplier.id"
                :label="`${supplier.name}（${supplier.code}）`"
                :value="supplier.id"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="外协单价">
            <el-input-number v-model="operationForm.outsourcingPrice" :min="0" :precision="2" style="width: 100%" />
          </el-form-item>
        </template>
        <el-form-item label="需要检验">
          <el-switch v-model="operationForm.inspectionRequired" />
        </el-form-item>
        <el-form-item label="关键工序">
          <el-switch v-model="operationForm.isKeyOperation" />
        </el-form-item>
        <el-form-item label="特殊过程">
          <el-switch v-model="operationForm.isSpecialProcess" />
        </el-form-item>
        <template v-if="operationForm.isSpecialProcess">
          <el-form-item label="特殊过程类型">
            <el-input v-model="operationForm.specialProcessType" placeholder="如 热处理 / 焊接 / 无损检测 / 表面处理" />
          </el-form-item>
          <el-form-item label="过程批准号">
            <el-input v-model="operationForm.processApprovalNo" placeholder="如 NADCAP 或客户批准编号" />
          </el-form-item>
          <el-form-item label="结构化批准">
            <el-select
              v-model="operationForm.specialProcessApprovalId"
              clearable
              filterable
              style="width: 100%"
              :disabled="!operationForm.outsourcingSupplierId"
              :loading="approvalOptionsLoading"
              placeholder="指定外协供应商后选择有效的过程批准（必选）"
            >
              <el-option
                v-for="item in specialProcessApprovals"
                :key="item.id"
                :label="`${item.scope} · ${item.approvalBody || item.approvalSource} · ${item.certificateNo || '无证书号'}（至 ${formatApprovalDate(item.validUntil)}）`"
                :value="item.id"
              />
            </el-select>
            <div class="form-hint">发布时校验批准有效、未过期且再确认未逾期</div>
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="operationDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleOperationSubmit">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog title="新建工艺路线" v-model="routingDialogVisible" width="500px">
      <el-form :model="routingForm" label-width="120px">
        <el-form-item label="产品版本">
          <el-select v-model="routingForm.productRevisionId" placeholder="请选择产品版本">
            <el-option v-for="rev in productRevisions" :key="rev.id" :label="`${rev.product.name} - ${rev.revisionNo}`" :value="rev.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="工艺路线号">
          <el-input v-model="routingForm.routingNo" placeholder="自动生成" :disabled="true" />
        </el-form-item>
        <el-form-item label="工艺版本">
          <el-input v-model="routingForm.revision" placeholder="默认 A" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="routingDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleRoutingSubmit">确定</el-button>
      </template>
    </el-dialog>

    <!-- 产品/过程特性清单 -->
    <el-dialog title="产品/过程特性清单" v-model="characteristicDialogVisible" width="980px">
      <div class="characteristic-header">
        <span class="section-title">关键特性与特殊要求识别（发布前必须关联到需检验工序）</span>
        <el-button size="small" type="primary" @click="openCharacteristicCreate">新增特性</el-button>
      </div>
      <el-table :data="characteristics" size="small" v-loading="characteristicLoading">
        <el-table-column prop="characteristicNo" label="特性编号" width="110" />
        <el-table-column prop="name" label="名称" min-width="120" />
        <el-table-column label="类型" width="80">
          <template #default="{ row }">{{ row.type === 'PROCESS' ? '过程' : '产品' }}</template>
        </el-table-column>
        <el-table-column label="类别" width="90">
          <template #default="{ row }">
            <el-tag :type="categoryType(row.category)" size="small">{{ categoryLabel(row.category) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="requirement" label="规范/公差" min-width="130" />
        <el-table-column label="公差范围" width="150">
          <template #default="{ row }">
            <span v-if="row.lowerLimit != null || row.upperLimit != null">
              {{ row.lowerLimit ?? '-' }} ~ {{ row.upperLimit ?? '-' }}{{ row.unit ? ` ${row.unit}` : '' }}
            </span>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="数据类型" width="90">
          <template #default="{ row }">{{ row.dataType === 'ATTRIBUTE' ? '计数型' : '计量型' }}</template>
        </el-table-column>
        <el-table-column label="样本量" width="80">
          <template #default="{ row }">{{ row.sampleSize ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="建议量具" width="140">
          <template #default="{ row }">{{ row.gauge?.gaugeNo ? `${row.gauge.gaugeNo} ${row.gauge.name}` : '-' }}</template>
        </el-table-column>
        <el-table-column prop="inspectionMethod" label="检验方法" width="110">
          <template #default="{ row }">{{ row.inspectionMethod || '-' }}</template>
        </el-table-column>
        <el-table-column prop="samplePlan" label="抽样" width="80">
          <template #default="{ row }">{{ row.samplePlan || '-' }}</template>
        </el-table-column>
        <el-table-column prop="operationNo" label="关联工序" width="90">
          <template #default="{ row }">{{ row.operationNo || '-' }}</template>
        </el-table-column>
        <el-table-column label="来源" width="80">
          <template #default="{ row }">{{ sourceLabel(row.source) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120">
          <template #default="{ row }">
            <el-button size="small" link type="primary" @click="openCharacteristicEdit(row)">编辑</el-button>
            <el-button size="small" link type="danger" @click="deleteCharacteristic(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>

    <el-dialog :title="characteristicEditingId ? '编辑特性' : '新增特性'" v-model="characteristicFormVisible" width="540px">
      <el-form :model="characteristicForm" label-width="110px">
        <el-form-item label="特性编号">
          <el-input v-model="characteristicForm.characteristicNo" placeholder="如 KC-01" />
        </el-form-item>
        <el-form-item label="名称">
          <el-input v-model="characteristicForm.name" placeholder="如 外圆直径" />
        </el-form-item>
        <el-form-item label="特性类型">
          <el-select v-model="characteristicForm.type" style="width: 100%">
            <el-option label="产品特性" value="PRODUCT" />
            <el-option label="过程特性" value="PROCESS" />
          </el-select>
        </el-form-item>
        <el-form-item label="类别">
          <el-select v-model="characteristicForm.category" style="width: 100%">
            <el-option label="关键（KC）" value="CRITICAL" />
            <el-option label="重要" value="KEY" />
            <el-option label="一般" value="GENERAL" />
          </el-select>
        </el-form-item>
        <el-form-item label="规范/公差">
          <el-input v-model="characteristicForm.requirement" placeholder="如 φ50 ±0.02 / HRC 58-62" />
        </el-form-item>
        <el-form-item label="数据类型">
          <el-select v-model="characteristicForm.dataType" style="width: 100%">
            <el-option label="计量型（可计算 SPC）" value="VARIABLE" />
            <el-option label="计数型（合格/不合格）" value="ATTRIBUTE" />
          </el-select>
        </el-form-item>
        <template v-if="characteristicForm.dataType === 'VARIABLE'">
          <el-form-item label="名义值">
            <el-input-number v-model="characteristicForm.nominalValue" :controls="false" placeholder="如 50" style="width: 100%" />
          </el-form-item>
          <el-form-item label="公差下限">
            <el-input-number v-model="characteristicForm.lowerLimit" :controls="false" placeholder="如 49.98" style="width: 100%" />
          </el-form-item>
          <el-form-item label="公差上限">
            <el-input-number v-model="characteristicForm.upperLimit" :controls="false" placeholder="如 50.02" style="width: 100%" />
          </el-form-item>
          <el-form-item label="单位">
            <el-input v-model="characteristicForm.unit" placeholder="如 mm / HRC / MPa" />
          </el-form-item>
          <el-form-item label="样本量">
            <el-input-number v-model="characteristicForm.sampleSize" :min="1" :precision="0" placeholder="每次检验读数个数" style="width: 100%" />
          </el-form-item>
          <el-form-item label="建议量具">
            <el-select v-model="characteristicForm.gaugeId" clearable filterable placeholder="选择量具（可选）" style="width: 100%">
              <el-option
                v-for="gauge in gauges"
                :key="gauge.id"
                :label="`${gauge.gaugeNo} ${gauge.name}`"
                :value="gauge.id"
              />
            </el-select>
          </el-form-item>
        </template>
        <el-form-item label="检验方法">
          <el-input v-model="characteristicForm.inspectionMethod" placeholder="如 千分尺 / 硬度计" />
        </el-form-item>
        <el-form-item label="抽样方案">
          <el-input v-model="characteristicForm.samplePlan" placeholder="如 100% / GB2828 II" />
        </el-form-item>
        <el-form-item label="特殊要求来源">
          <el-select v-model="characteristicForm.source" style="width: 100%">
            <el-option label="客户" value="CUSTOMER" />
            <el-option label="法规" value="REGULATION" />
            <el-option label="内部" value="INTERNAL" />
          </el-select>
        </el-form-item>
        <el-form-item label="关联工序号">
          <el-input v-model="characteristicForm.operationNo" placeholder="如 OP10" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="characteristicFormVisible = false">取消</el-button>
        <el-button type="primary" @click="saveCharacteristic">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import dayjs from 'dayjs'
import { engineeringApi, productApi, workCenterApi, gaugeApi, supplierApi } from '../../api'

interface Routing {
  id: string
  routingNo: string
  productRevisionId: string
  productRevision?: {
    revisionNo: string
    product?: {
      name: string
    }
  }
  revision: string
  status: string
  effectiveAt?: string
  operationCount: number
  createdAt: string
  updatedAt: string
}

interface Operation {
  id: string
  routingId: string
  operationNo: string
  name: string
  sequenceNo: number
  workCenter?: string
  standardHours?: number
  isOutsourcing: boolean
  outsourcingSupplierId?: string
  outsourcingPrice?: number
  inspectionRequired: boolean
  isKeyOperation?: boolean
  isSpecialProcess?: boolean
  specialProcessType?: string
  processApprovalNo?: string
  specialProcessApprovalId?: string
}

interface ProductRevision {
  id: string
  revisionNo: string
  product: {
    name: string
  }
}

const loading = ref(false)
const routings = ref<Routing[]>([])
const productRevisions = ref<ProductRevision[]>([])
const routingDetail = ref<Routing | null>(null)
const operations = ref<Operation[]>([])
const routingDetailVisible = ref(false)
const routingDialogVisible = ref(false)
const operationDialogVisible = ref(false)
const isOperationEdit = ref(false)
const workCenters = ref<any[]>([])
const suppliers = ref<any[]>([])
const specialProcessApprovals = ref<any[]>([])
const approvalOptionsLoading = ref(false)

function formatApprovalDate(value?: string) {
  return value ? String(value).slice(0, 10) : '长期'
}

async function fetchSpecialProcessApprovals(supplierId: string) {
  specialProcessApprovals.value = []
  if (!supplierId) return
  approvalOptionsLoading.value = true
  try {
    const res = await supplierApi.findApprovals(supplierId)
    specialProcessApprovals.value = (res.data || []).filter(
      (item: any) => item.approvalType === 'PROCESS' && item.status === 'ACTIVE',
    )
  } catch (error: any) {
    ElMessage.error(errorMessage(error))
  } finally {
    approvalOptionsLoading.value = false
  }
}

function errorMessage(error: any) {
  const message = error?.response?.data?.message
  return Array.isArray(message) ? message.join('; ') : message || '操作失败'
}

async function fetchSuppliers() {
  try {
    const res = await supplierApi.findAll({ status: 'ACTIVE' })
    suppliers.value = res.data
  } catch (error: any) {
    ElMessage.error(`获取供应商失败: ${error.response?.data?.message || error.message || '未知错误'}`)
  }
}

async function fetchWorkCenters() {
  try {
    const res = await workCenterApi.findAll({ status: 'ACTIVE' })
    workCenters.value = res.data
  } catch (error: any) {
    ElMessage.error(`获取工作中心失败: ${error.response?.data?.message || error.message || '未知错误'}`)
  }
}

const routingForm = ref({
  productRevisionId: '',
  routingNo: '',
  revision: 'A',
})

const operationForm = ref({
  id: '',
  routingId: '',
  operationNo: '',
  name: '',
  sequenceNo: 1,
  workCenter: '',
  standardHours: 0,
  isOutsourcing: false,
  outsourcingSupplierId: '',
  outsourcingPrice: 0,
  inspectionRequired: false,
  isKeyOperation: false,
  isSpecialProcess: false,
  specialProcessType: '',
  processApprovalNo: '',
  specialProcessApprovalId: '',
})

watch(
  () => operationForm.value.outsourcingSupplierId,
  (supplierId, previous) => {
    if (previous !== undefined && supplierId !== previous) {
      operationForm.value.specialProcessApprovalId = ''
    }
    if (operationDialogVisible.value) {
      fetchSpecialProcessApprovals(supplierId)
    }
  },
)

// ── 产品/过程特性 ──
const characteristicLoading = ref(false)
const characteristicDialogVisible = ref(false)
const characteristicFormVisible = ref(false)
const characteristicEditingId = ref('')
const characteristics = ref<any[]>([])
const gauges = ref<any[]>([])
const characteristicForm = ref({
  characteristicNo: '',
  name: '',
  type: 'PRODUCT',
  category: 'GENERAL',
  requirement: '',
  inspectionMethod: '',
  samplePlan: '',
  source: 'INTERNAL',
  operationNo: '',
  dataType: 'VARIABLE',
  nominalValue: undefined as number | undefined,
  lowerLimit: undefined as number | undefined,
  upperLimit: undefined as number | undefined,
  unit: '',
  sampleSize: undefined as number | undefined,
  gaugeId: '',
})

async function fetchGauges() {
  try {
    const res = await gaugeApi.findAll({ status: 'ACTIVE' })
    gauges.value = res.data
  } catch (error) {
    console.error(error)
  }
}

function emptyCharacteristicForm() {
  return {
    characteristicNo: '',
    name: '',
    type: 'PRODUCT',
    category: 'GENERAL',
    requirement: '',
    inspectionMethod: '',
    samplePlan: '',
    source: 'INTERNAL',
    operationNo: '',
    dataType: 'VARIABLE',
    nominalValue: undefined,
    lowerLimit: undefined,
    upperLimit: undefined,
    unit: '',
    sampleSize: undefined,
    gaugeId: '',
  }
}

function categoryLabel(category: string) {
  return ({ CRITICAL: '关键 KC', KEY: '重要', GENERAL: '一般' } as Record<string, string>)[category] || category
}

function categoryType(category: string) {
  return ({ CRITICAL: 'danger', KEY: 'warning', GENERAL: 'info' } as Record<string, string>)[category] || 'info'
}

function sourceLabel(source: string) {
  return ({ CUSTOMER: '客户', REGULATION: '法规', INTERNAL: '内部' } as Record<string, string>)[source] || source
}

async function fetchCharacteristics() {
  if (!routingDetail.value) return
  characteristicLoading.value = true
  try {
    const res = await engineeringApi.getCharacteristics({
      productRevisionId: routingDetail.value.productRevisionId,
    })
    characteristics.value = res.data
  } catch (error: any) {
    ElMessage.error(`获取特性失败: ${error.response?.data?.message || error.message || '未知错误'}`)
  } finally {
    characteristicLoading.value = false
  }
}

function openCharacteristicList() {
  characteristicDialogVisible.value = true
  fetchCharacteristics()
}

function openCharacteristicCreate() {
  characteristicEditingId.value = ''
  characteristicForm.value = emptyCharacteristicForm()
  characteristicFormVisible.value = true
  fetchGauges()
}

function openCharacteristicEdit(row: any) {
  characteristicEditingId.value = row.id
  characteristicForm.value = {
    characteristicNo: row.characteristicNo,
    name: row.name,
    type: row.type,
    category: row.category,
    requirement: row.requirement,
    inspectionMethod: row.inspectionMethod || '',
    samplePlan: row.samplePlan || '',
    source: row.source,
    operationNo: row.operationNo || '',
    dataType: row.dataType || 'VARIABLE',
    nominalValue: row.nominalValue ?? undefined,
    lowerLimit: row.lowerLimit ?? undefined,
    upperLimit: row.upperLimit ?? undefined,
    unit: row.unit || '',
    sampleSize: row.sampleSize ?? undefined,
    gaugeId: row.gaugeId || '',
  }
  characteristicFormVisible.value = true
  fetchGauges()
}

async function saveCharacteristic() {
  if (!characteristicForm.value.characteristicNo.trim() || !characteristicForm.value.name.trim()) {
    ElMessage.warning('特性编号与名称必填')
    return
  }
  if (!characteristicForm.value.requirement.trim()) {
    ElMessage.warning('规范/公差要求必填')
    return
  }
  try {
    if (characteristicEditingId.value) {
      await engineeringApi.updateCharacteristic(characteristicEditingId.value, characteristicForm.value)
      ElMessage.success('特性已更新')
    } else {
      await engineeringApi.createCharacteristic({
        ...characteristicForm.value,
        productRevisionId: routingDetail.value!.productRevisionId,
      })
      ElMessage.success('特性已创建')
    }
    characteristicFormVisible.value = false
    await fetchCharacteristics()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '保存失败')
  }
}

async function deleteCharacteristic(row: any) {
  if (!confirm(`确定删除特性 ${row.characteristicNo}？`)) return
  try {
    await engineeringApi.deleteCharacteristic(row.id)
    ElMessage.success('特性已删除')
    await fetchCharacteristics()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '删除失败')
  }
}

function getStatusType(status: string) {
  const types: Record<string, string> = {
    DRAFT: 'warning',
    REVIEWING: 'primary',
    RELEASED: 'success',
    OBSOLETE: 'danger',
  }
  return types[status] || 'info'
}

function getStatusLabel(status: string) {
  const labels: Record<string, string> = {
    DRAFT: '草稿',
    REVIEWING: '审核中',
    RELEASED: '已发布',
    OBSOLETE: '已作废',
  }
  return labels[status] || status
}

function formatDate(date?: string) {
  return date ? dayjs(date).format('YYYY-MM-DD HH:mm') : '-'
}

async function fetchRoutings() {
  loading.value = true
  try {
    const res = await engineeringApi.getRoutings()
    routings.value = res.data.map((r: any) => ({
      ...r,
      operationCount: r.operations?.length || 0,
    }))
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

async function fetchProductRevisions() {
  try {
    const res = await productApi.findAll()
    const revisions: ProductRevision[] = []
    for (const product of res.data) {
      const revRes = await productApi.getRevisions(product.id)
      revRes.data.forEach((rev: any) => {
        revisions.push({
          id: rev.id,
          revisionNo: rev.revisionNo,
          product: { name: product.name },
        })
      })
    }
    productRevisions.value = revisions
  } catch (error) {
    console.error(error)
  }
}

async function viewRouting(row: Routing) {
  routingDetail.value = row
  operations.value = []
  try {
    const res = await engineeringApi.getOperations(row.id)
    operations.value = res.data
  } catch (error: any) {
    console.error('获取工序失败:', error)
    ElMessage.error(`获取工序失败: ${error.response?.data?.message || error.message || '未知错误'}`)
  }
  routingDetailVisible.value = true
}

async function handleRelease(row: Routing) {
  try {
    await engineeringApi.releaseRouting(row.id)
    ElMessage.success('工艺路线已发布')
    fetchRoutings()
  } catch (error) {
    ElMessage.error('发布失败')
    console.error(error)
  }
}

function handleCreateRouting() {
  routingForm.value = {
    productRevisionId: '',
    routingNo: '',
    revision: 'A',
  }
  routingDialogVisible.value = true
}

async function handleRoutingSubmit() {
  try {
    await engineeringApi.createRouting(routingForm.value)
    ElMessage.success('工艺路线创建成功')
    routingDialogVisible.value = false
    fetchRoutings()
  } catch (error) {
    ElMessage.error('创建失败')
    console.error(error)
  }
}

function handleAddOperation() {
  isOperationEdit.value = false
  operationForm.value = {
    id: '',
    routingId: routingDetail.value!.id,
    operationNo: '',
    name: '',
    sequenceNo: operations.value.length + 1,
    workCenter: '',
    standardHours: 0,
    isOutsourcing: false,
    outsourcingSupplierId: '',
    outsourcingPrice: 0,
    inspectionRequired: false,
    isKeyOperation: false,
    isSpecialProcess: false,
    specialProcessType: '',
    processApprovalNo: '',
    specialProcessApprovalId: '',
  }
  specialProcessApprovals.value = []
  operationDialogVisible.value = true
}

function handleEditOperation(row: Operation) {
  isOperationEdit.value = true
  operationForm.value = {
    id: row.id,
    routingId: row.routingId,
    operationNo: row.operationNo,
    name: row.name,
    sequenceNo: row.sequenceNo,
    workCenter: row.workCenter || '',
    standardHours: row.standardHours || 0,
    isOutsourcing: row.isOutsourcing,
    outsourcingSupplierId: row.outsourcingSupplierId || '',
    outsourcingPrice: row.outsourcingPrice ? Number(row.outsourcingPrice) : 0,
    inspectionRequired: row.inspectionRequired,
    isKeyOperation: row.isKeyOperation || false,
    isSpecialProcess: row.isSpecialProcess || false,
    specialProcessType: row.specialProcessType || '',
    processApprovalNo: row.processApprovalNo || '',
    specialProcessApprovalId: row.specialProcessApprovalId || '',
  }
  operationDialogVisible.value = true
  fetchSpecialProcessApprovals(row.outsourcingSupplierId || '')
}

async function handleOperationSubmit() {
  if (
    operationForm.value.isSpecialProcess &&
    operationForm.value.outsourcingSupplierId &&
    !operationForm.value.specialProcessApprovalId
  ) {
    ElMessage.warning('特殊过程工序已指定外协供应商，请选择有效的结构化过程批准记录')
    return
  }
  try {
    if (isOperationEdit.value) {
      await engineeringApi.updateOperation(operationForm.value.id, operationForm.value)
      ElMessage.success('工序更新成功')
    } else {
      await engineeringApi.createOperation(operationForm.value)
      ElMessage.success('工序添加成功')
    }
    operationDialogVisible.value = false
    await viewRouting(routingDetail.value!)
  } catch (error) {
    ElMessage.error('操作失败')
    console.error(error)
  }
}

async function handleDeleteOperation(row: Operation) {
  if (!confirm('确定删除此工序？')) return
  try {
    await engineeringApi.deleteOperation(row.id)
    ElMessage.success('工序已删除')
    await viewRouting(routingDetail.value!)
  } catch (error) {
    ElMessage.error('删除失败')
    console.error(error)
  }
}

onMounted(() => {
  fetchRoutings()
  fetchProductRevisions()
  fetchWorkCenters()
  fetchSuppliers()
})
</script>

<style scoped>
.header-flex {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 15px;
}
.section-title {
  font-weight: bold;
}
.form-hint {
  font-size: 12px;
  color: #909399;
  line-height: 1.4;
}
.section-actions {
  display: flex;
  gap: 8px;
}
.characteristic-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}
.operations-section {
  margin-top: 20px;
}
</style>