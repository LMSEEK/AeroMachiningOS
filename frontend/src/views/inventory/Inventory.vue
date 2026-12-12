<template>
  <div class="inventory">
    <el-row :gutter="16" class="stats">
      <el-col :span="8">
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">在库批次总数</div>
          <div class="stat-value">{{ tableData.length }}</div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">在库数量合计</div>
          <div class="stat-value">{{ summary.totalQuantity }}</div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card shadow="never" class="stat-card">
          <div class="stat-label">涉及物料种类</div>
          <div class="stat-value">{{ summary.materialStats.length }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-card>
      <template #header>
        <div class="card-header">
          <div>
            <span class="title">库存管理</span>
            <span class="subtitle">采购收货自动生成批次 · 炉批号可追溯</span>
          </div>
          <div class="header-actions">
            <el-select v-model="statusFilter" placeholder="全部状态" clearable style="width: 150px" @change="fetchData">
              <el-option label="在库 INSTOCK" value="INSTOCK" />
              <el-option label="待检 PENDING" value="PENDING" />
              <el-option label="拒收 REJECTED" value="REJECTED" />
              <el-option label="已占用 ALLOCATED" value="ALLOCATED" />
              <el-option label="冻结 HOLD" value="HOLD" />
              <el-option label="隔离 QUARANTINE" value="QUARANTINE" />
              <el-option label="已消耗 CONSUMED" value="CONSUMED" />
            </el-select>
            <el-select v-model="suspiciousFilter" placeholder="假冒件筛选" clearable style="width: 130px" @change="fetchData">
              <el-option label="有嫌疑" value="true" />
              <el-option label="已排除" value="false" />
            </el-select>
            <el-select v-model="dfarsFilter" placeholder="DFARS" clearable style="width: 120px" @change="fetchData">
              <el-option label="适用 DFARS" value="true" />
              <el-option label="不适用" value="false" />
            </el-select>
            <el-button @click="openStocktakes">盘点记录</el-button>
            <el-button type="primary" @click="openStocktake">库存盘点</el-button>
            <el-button @click="fetchData" :loading="loading">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table :data="tableData" v-loading="loading" border>
        <el-table-column prop="lotNo" label="批次号" width="220" />
        <el-table-column label="物料" min-width="170">
          <template #default="{ row }">
            <div>{{ row.material?.name || '-' }}</div>
            <div class="sub-text">{{ row.material?.code || '-' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="数量" width="110">
          <template #default="{ row }">{{ row.quantity }} {{ row.unit }}</template>
        </el-table-column>
        <el-table-column label="炉批号" width="160">
          <template #default="{ row }">
            <el-tag v-if="row.heatNo" type="warning" size="small">{{ row.heatNo }}</el-tag>
            <span v-else class="sub-text">-</span>
          </template>
        </el-table-column>
        <el-table-column label="风险标记" width="160">
          <template #default="{ row }">
            <el-tag v-if="row.suspicious" type="danger" size="small">假冒件嫌疑</el-tag>
            <el-tag v-else-if="row.dfarsApplicable" type="warning" size="small">DFARS 适用</el-tag>
            <span v-else class="sub-text">-</span>
          </template>
        </el-table-column>
        <el-table-column label="库位" width="120">
          <template #default="{ row }">{{ row.location || '-' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <el-tag :type="statusTagType(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="入库时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="320" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openTransactions(row)">流水</el-button>
            <el-button link type="primary" @click="openLotDetail(row)">来源/证书</el-button>
            <el-button
              v-if="row.status === 'INSTOCK'"
              link
              type="warning"
              @click="openAction(row, 'issue')"
            >
              出库
            </el-button>
            <el-button link type="success" @click="openAction(row, 'return')">退库</el-button>
            <el-button
              v-if="row.status !== 'CONSUMED'"
              link
              type="danger"
              @click="openStatusDialog(row)"
            >
              状态
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无库存批次，可在采购页面收货自动入库" />
        </template>
      </el-table>
    </el-card>

    <!-- 出库 / 退库 -->
    <el-dialog
      v-model="actionVisible"
      :title="actionMode === 'issue' ? '生产领料出库' : '生产退料入库'"
      width="480px"
      destroy-on-close
    >
      <el-form label-width="90px">
        <el-form-item label="批次号">{{ currentLot?.lotNo }}</el-form-item>
        <el-form-item label="物料">
          {{ currentLot?.material?.name }}（{{ currentLot?.material?.code }}）
        </el-form-item>
        <el-form-item label="当前库存">{{ currentLot?.quantity }} {{ currentLot?.unit }}</el-form-item>
        <el-form-item :label="actionMode === 'issue' ? '出库数量' : '退库数量'" required>
          <el-input-number
            v-model="actionForm.quantity"
            :min="0.01"
            :max="actionMode === 'issue' ? Number(currentLot?.quantity || 0) : undefined"
            :precision="2"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="actionForm.notes" placeholder="选填，如领料工单号" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="actionVisible = false">取消</el-button>
        <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确定</el-button>
      </template>
    </el-dialog>

    <!-- 批次状态变更 -->
    <el-dialog v-model="statusVisible" title="批次状态变更" width="480px" destroy-on-close>
      <el-form label-width="90px">
        <el-form-item label="批次号">{{ currentLot?.lotNo }}</el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="statusTagType(currentLot?.status || '')" size="small">
            {{ statusLabel(currentLot?.status || '') }}
          </el-tag>
        </el-form-item>
        <el-form-item label="目标状态" required>
          <el-radio-group v-model="statusForm.status">
            <el-radio value="INSTOCK">放行在库</el-radio>
            <el-radio value="HOLD">冻结</el-radio>
            <el-radio value="QUARANTINE">隔离</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="变更原因" :required="statusForm.status !== 'INSTOCK'">
          <el-input
            v-model="statusForm.reason"
            type="textarea"
            :rows="2"
            placeholder="冻结/隔离必须填写原因，如质量异常待判定"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusVisible = false">取消</el-button>
        <el-button type="primary" :loading="statusSubmitting" @click="submitStatus">确定</el-button>
      </template>
    </el-dialog>

    <!-- 库存盘点 -->
    <el-dialog v-model="stocktakeVisible" title="库存盘点" width="760px" destroy-on-close>
      <div class="stocktake-tip">
        按实盘数量调整在库批次库存，提交后系统数量将同步为实盘数量并生成盘点调整流水。
      </div>
      <el-table :data="stocktakeRows" v-loading="stocktakeLoading" border size="small" max-height="420">
        <el-table-column prop="lotNo" label="批次号" width="220" />
        <el-table-column label="物料" min-width="140">
          <template #default="{ row }">
            <div>{{ row.materialName || '-' }}</div>
            <div class="sub-text">{{ row.materialCode || '-' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="系统数量" width="120">
          <template #default="{ row }">{{ row.systemQty }} {{ row.unit }}</template>
        </el-table-column>
        <el-table-column label="实盘数量" width="160">
          <template #default="{ row }">
            <el-input-number v-model="row.actualQty" :min="0" :precision="2" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="差异" width="110">
          <template #default="{ row }">
            <el-tag v-if="Number(row.actualQty) - Number(row.systemQty) !== 0" type="warning" size="small">
              {{ (Number(row.actualQty) - Number(row.systemQty)).toFixed(2) }}
            </el-tag>
            <span v-else class="sub-text">无差异</span>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无在库批次可盘点" />
        </template>
      </el-table>
      <el-form label-width="70px" style="margin-top: 12px">
        <el-form-item label="备注">
          <el-input v-model="stocktakeRemarks" placeholder="选填，如盘点范围/盘点人" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="stocktakeVisible = false">取消</el-button>
        <el-button type="primary" :loading="stocktakeSubmitting" @click="submitStocktake">提交盘点</el-button>
      </template>
    </el-dialog>

    <!-- 盘点记录 -->
    <el-drawer v-model="historyVisible" title="盘点记录" size="820px">
      <el-table :data="stocktakeList" v-loading="historyLoading" border size="small">
        <el-table-column type="expand">
          <template #default="{ row }">
            <el-table :data="row.items" border size="small" class="inner-table">
              <el-table-column label="批次号" width="200">
                <template #default="{ row: item }">{{ item.materialLot?.lotNo || '-' }}</template>
              </el-table-column>
              <el-table-column label="物料" min-width="140">
                <template #default="{ row: item }">{{ item.materialLot?.material?.name || '-' }}</template>
              </el-table-column>
              <el-table-column label="系统数量" prop="systemQty" width="100" />
              <el-table-column label="实盘数量" prop="actualQty" width="100" />
              <el-table-column label="差异" width="100">
                <template #default="{ row: item }">
                  <el-tag v-if="Number(item.difference) !== 0" type="warning" size="small">{{ item.difference }}</el-tag>
                  <span v-else class="sub-text">0</span>
                </template>
              </el-table-column>
            </el-table>
          </template>
        </el-table-column>
        <el-table-column prop="stocktakeNo" label="盘点单号" width="190" />
        <el-table-column label="明细数" width="90">
          <template #default="{ row }">{{ row.items?.length || 0 }}</template>
        </el-table-column>
        <el-table-column label="差异项" width="90">
          <template #default="{ row }">{{ diffCount(row) }}</template>
        </el-table-column>
        <el-table-column label="备注" min-width="140">
          <template #default="{ row }">{{ row.remarks || '-' }}</template>
        </el-table-column>
        <el-table-column label="盘点时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无盘点记录" />
        </template>
      </el-table>
    </el-drawer>

    <!-- 批次来源与合格证明 -->
    <el-drawer v-model="lotDetailVisible" :title="`批次来源/证书 · ${currentLot?.lotNo || ''}`" size="760px">
      <div v-loading="lotDetailLoading">
        <el-descriptions :column="2" border size="small" class="source-desc">
          <el-descriptions-item label="物料">
            {{ lotDetail?.material?.code }} {{ lotDetail?.material?.name }}
          </el-descriptions-item>
          <el-descriptions-item label="批次状态">
            <el-tag :type="statusTagType(lotDetail?.status || '')" size="small">
              {{ statusLabel(lotDetail?.status || '') }}
            </el-tag>
            <el-tag v-if="lotDetail?.suspicious" type="danger" size="small" style="margin-left: 6px">
              假冒件嫌疑
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="来源类型">{{ sourceTypeLabel(lotDetail?.sourceType) }}</el-descriptions-item>
          <el-descriptions-item label="原厂批号">{{ lotDetail?.oemLotNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="炉批号">{{ lotDetail?.heatNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="原产地">{{ lotDetail?.countryOfOrigin || '-' }}</el-descriptions-item>
          <el-descriptions-item label="CoC 证书号">{{ lotDetail?.cocNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="DFARS">
            <el-tag :type="lotDetail?.dfarsApplicable ? 'warning' : 'info'" size="small">
              {{ lotDetail?.dfarsApplicable ? '适用' : '不适用' }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="来料检验" :span="2">
            <el-tag :type="iqcStatusType(lotDetail?.iqcStatus)" size="small">
              {{ iqcStatusLabel(lotDetail?.iqcRequired, lotDetail?.iqcStatus) }}
            </el-tag>
            <span v-if="lotDetail?.material?.cocRequired" class="sub-text" style="margin-left: 8px">
              该物料要求 CoC，需登记并校验 CoC 后 IQC 才能合格放行
            </span>
          </el-descriptions-item>
        </el-descriptions>

        <div class="cert-header">
          <span class="cert-title">合格证明（CoC / CoA / 检测报告）</span>
          <div class="header-actions">
            <el-button size="small" type="primary" @click="openCertForm">登记证书</el-button>
            <el-button size="small" :icon="Refresh" @click="refreshLotDetail">刷新</el-button>
          </div>
        </div>
        <el-table :data="certList" v-loading="certLoading" border size="small">
          <el-table-column prop="certNo" label="证书编号" min-width="150" />
          <el-table-column label="类型" width="100">
            <template #default="{ row }">{{ certTypeLabel(row.certType) }}</template>
          </el-table-column>
          <el-table-column prop="issuer" label="签发方" min-width="130">
            <template #default="{ row }">{{ row.issuer || '-' }}</template>
          </el-table-column>
          <el-table-column label="签发日期" width="120">
            <template #default="{ row }">{{ formatDate(row.issuedAt) }}</template>
          </el-table-column>
          <el-table-column label="校验" width="150">
            <template #default="{ row }">
              <el-tag :type="row.verified ? 'success' : 'warning'" size="small">
                {{ row.verified ? '已校验' : '未校验' }}
              </el-tag>
              <div v-if="row.verified" class="sub-text">
                {{ row.verifiedByName || '-' }} {{ formatDate(row.verifiedAt) }}
              </div>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="90">
            <template #default="{ row }">
              <el-button link :type="row.verified ? 'warning' : 'success'" @click="toggleVerify(row)">
                {{ row.verified ? '取消校验' : '校验通过' }}
              </el-button>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="暂无合格证明，可点击「登记证书」上传登记" :image-size="60" />
          </template>
        </el-table>
      </div>
    </el-drawer>

    <!-- 登记证书 -->
    <el-dialog v-model="certFormVisible" title="登记合格证明" width="520px" append-to-body destroy-on-close>
      <el-form label-width="90px">
        <el-form-item label="批次号">{{ currentLot?.lotNo }}</el-form-item>
        <el-form-item label="证书类型">
          <el-select v-model="certForm.certType" style="width: 100%">
            <el-option label="CoC 合格证明" value="COC" />
            <el-option label="CoA 分析证书" value="COA" />
            <el-option label="检测报告" value="TEST_REPORT" />
          </el-select>
        </el-form-item>
        <el-form-item label="证书编号" required>
          <el-input v-model="certForm.certNo" placeholder="如 COC-2026-001" />
        </el-form-item>
        <el-form-item label="签发方">
          <el-input v-model="certForm.issuer" placeholder="选填，如 原厂/检测机构" />
        </el-form-item>
        <el-form-item label="签发日期">
          <el-date-picker v-model="certForm.issuedAt" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="certForm.remarks" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="certFormVisible = false">取消</el-button>
        <el-button type="primary" :loading="certSaving" @click="submitCert">保存</el-button>
      </template>
    </el-dialog>

    <!-- 库存流水 -->

    <el-drawer v-model="txnVisible" :title="`库存流水 · ${currentLot?.lotNo || ''}`" size="700px">
      <el-table :data="transactions" v-loading="txnLoading" border size="small">
        <el-table-column prop="transactionNo" label="流水号" width="190" />
        <el-table-column label="类型" width="90">
          <template #default="{ row }">
            <el-tag :type="txnTagType(row.type)" size="small">{{ txnLabel(row.type) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="数量" width="100">
          <template #default="{ row }">{{ row.quantity }}</template>
        </el-table-column>
        <el-table-column label="库位" width="100">
          <template #default="{ row }">{{ row.location || '-' }}</template>
        </el-table-column>
        <el-table-column label="备注" min-width="150">
          <template #default="{ row }">{{ row.notes || '-' }}</template>
        </el-table-column>
        <el-table-column label="时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无库存流水" />
        </template>
      </el-table>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import { cocApi, inventoryApi } from '../../api'
import type { MaterialLot } from '../../types'

const loading = ref(false)
const statusFilter = ref('')
const suspiciousFilter = ref('')
const dfarsFilter = ref('')
const tableData = ref<MaterialLot[]>([])
const summary = reactive({
  totalQuantity: 0,
  materialStats: [] as any[],
})

const actionVisible = ref(false)
const actionSubmitting = ref(false)
const actionMode = ref<'issue' | 'return'>('issue')
const currentLot = ref<MaterialLot | null>(null)
const actionForm = reactive({ quantity: 1, notes: '' })

const statusVisible = ref(false)
const statusSubmitting = ref(false)
const statusForm = reactive({ status: 'INSTOCK', reason: '' })

const txnVisible = ref(false)
const txnLoading = ref(false)
const transactions = ref<any[]>([])

const stocktakeVisible = ref(false)
const stocktakeLoading = ref(false)
const stocktakeSubmitting = ref(false)
const stocktakeRows = ref<any[]>([])
const stocktakeRemarks = ref('')

const historyVisible = ref(false)
const historyLoading = ref(false)
const stocktakeList = ref<any[]>([])

const lotDetailVisible = ref(false)
const lotDetailLoading = ref(false)
const lotDetail = ref<any>(null)
const certLoading = ref(false)
const certList = ref<any[]>([])
const certFormVisible = ref(false)
const certSaving = ref(false)
const certForm = reactive({
  certType: 'COC',
  certNo: '',
  issuer: '',
  issuedAt: '',
  remarks: '',
})

const SOURCE_TYPE_LABELS: Record<string, string> = {
  ORIGINAL_MANUFACTURER: '原厂制造商',
  AUTHORIZED_DISTRIBUTOR: '授权分销商',
  INDEPENDENT_DISTRIBUTOR: '独立分销商',
  BROKER: '经纪商',
}

function sourceTypeLabel(value?: string) {
  if (!value) return '-'
  return SOURCE_TYPE_LABELS[value] || value
}

function certTypeLabel(value?: string) {
  return ({ COC: 'CoC 合格证明', COA: 'CoA 分析证书', TEST_REPORT: '检测报告' } as Record<string, string>)[
    value || ''
  ] || value || '-'
}

function iqcStatusLabel(required?: boolean, status?: string) {
  if (!required) return '免检'
  return ({ PENDING: '待检', PASSED: '合格', FAILED: '不合格', WAIVED: '紧急放行' } as Record<string, string>)[
    status || ''
  ] || status || '待检'
}

function iqcStatusType(status?: string) {
  if (status === 'PASSED') return 'success'
  if (status === 'FAILED') return 'danger'
  if (status === 'WAIVED') return 'warning'
  return 'warning'
}

function formatDate(value?: string) {
  if (!value) return '-'
  return new Date(value).toLocaleDateString('zh-CN')
}

function txnLabel(type: string) {
  const labels: Record<string, string> = {
    IN: '入库',
    OUT: '出库',
    RETURN: '退库',
    ADJUST: '盘点调整',
    STATUS_CHANGE: '状态变更',
    BIND_TO_WORK_ORDER: '绑定工单',
  }
  return labels[type] || type
}

function txnTagType(type: string) {
  if (type === 'IN') return 'success'
  if (type === 'OUT') return 'warning'
  if (type === 'ADJUST') return 'danger'
  if (type === 'STATUS_CHANGE') return 'danger'
  return 'primary'
}

const LOT_STATUS_LABELS: Record<string, string> = {
  INSTOCK: '在库',
  PENDING: '待检',
  REJECTED: '拒收',
  ALLOCATED: '已占用',
  HOLD: '冻结',
  QUARANTINE: '隔离',
  CONSUMED: '已消耗',
}

function statusLabel(status: string) {
  return LOT_STATUS_LABELS[status] || status || '-'
}

function statusTagType(status: string) {
  switch (status) {
    case 'INSTOCK':
      return 'success'
    case 'PENDING':
      return 'warning'
    case 'REJECTED':
      return 'danger'
    case 'ALLOCATED':
      return 'warning'
    case 'HOLD':
      return 'warning'
    case 'QUARANTINE':
      return 'danger'
    default:
      return 'info'
  }
}

function openStatusDialog(lot: MaterialLot) {
  currentLot.value = lot
  statusForm.status = lot.status === 'INSTOCK' ? 'HOLD' : 'INSTOCK'
  statusForm.reason = ''
  statusVisible.value = true
}

async function submitStatus() {
  if (!currentLot.value) return
  const target = statusForm.status
  if (target !== 'INSTOCK' && !statusForm.reason.trim()) {
    ElMessage.warning('冻结或隔离批次必须填写原因')
    return
  }
  statusSubmitting.value = true
  try {
    await inventoryApi.changeStatus(currentLot.value.id, target, statusForm.reason || undefined)
    ElMessage.success('批次状态已更新')
    statusVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '状态变更失败')
  } finally {
    statusSubmitting.value = false
  }
}

function diffCount(row: any) {
  return (row.items || []).filter((item: any) => Number(item.difference) !== 0).length
}

async function openStocktake() {
  stocktakeVisible.value = true
  stocktakeRemarks.value = ''
  stocktakeRows.value = []
  stocktakeLoading.value = true
  try {
    const res = await inventoryApi.findLots({ status: 'INSTOCK' })
    stocktakeRows.value = res.data.map((lot: MaterialLot) => ({
      lotId: lot.id,
      lotNo: lot.lotNo,
      materialName: lot.material?.name,
      materialCode: lot.material?.code,
      unit: lot.unit,
      systemQty: Number(lot.quantity),
      actualQty: Number(lot.quantity),
    }))
  } catch (error) {
    console.error(error)
    ElMessage.error('在库批次加载失败')
  } finally {
    stocktakeLoading.value = false
  }
}

async function submitStocktake() {
  if (!stocktakeRows.value.length) {
    ElMessage.warning('暂无可盘点的在库批次')
    return
  }
  const invalid = stocktakeRows.value.find(
    (row) => row.actualQty === null || row.actualQty === undefined || Number(row.actualQty) < 0,
  )
  if (invalid) {
    ElMessage.warning(`批次 ${invalid.lotNo} 的实盘数量无效`)
    return
  }

  stocktakeSubmitting.value = true
  try {
    const res = await inventoryApi.createStocktake({
      items: stocktakeRows.value.map((row) => ({
        lotId: row.lotId,
        actualQty: Number(row.actualQty),
      })),
      remarks: stocktakeRemarks.value || undefined,
    })
    const diff = diffCount(res.data)
    ElMessage.success(`盘点完成 ${res.data?.stocktakeNo}，差异 ${diff} 项`)
    stocktakeVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '盘点提交失败')
  } finally {
    stocktakeSubmitting.value = false
  }
}

async function openStocktakes() {
  historyVisible.value = true
  historyLoading.value = true
  stocktakeList.value = []
  try {
    const res = await inventoryApi.findStocktakes()
    stocktakeList.value = res.data
  } catch (error) {
    console.error(error)
    ElMessage.error('盘点记录加载失败')
  } finally {
    historyLoading.value = false
  }
}

function openAction(lot: MaterialLot, mode: 'issue' | 'return') {
  currentLot.value = lot
  actionMode.value = mode
  actionForm.quantity = mode === 'issue' ? Math.min(1, Number(lot.quantity)) : 1
  actionForm.notes = ''
  actionVisible.value = true
}

async function submitAction() {
  if (!currentLot.value) return
  if (!actionForm.quantity || actionForm.quantity <= 0) {
    ElMessage.warning('数量必须大于 0')
    return
  }

  actionSubmitting.value = true
  try {
    if (actionMode.value === 'issue') {
      await inventoryApi.issue(currentLot.value.id, actionForm.quantity, actionForm.notes || undefined)
    } else {
      await inventoryApi.return(currentLot.value.id, actionForm.quantity, actionForm.notes || undefined)
    }
    ElMessage.success(actionMode.value === 'issue' ? '出库完成' : '退库完成')
    actionVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '操作失败')
  } finally {
    actionSubmitting.value = false
  }
}

async function openLotDetail(lot: MaterialLot) {
  currentLot.value = lot
  lotDetail.value = null
  certList.value = []
  lotDetailVisible.value = true
  await refreshLotDetail()
}

async function refreshLotDetail() {
  if (!currentLot.value) return
  lotDetailLoading.value = true
  certLoading.value = true
  try {
    const [detailRes, certRes] = await Promise.all([
      inventoryApi.findLot(currentLot.value.id),
      cocApi.findCertificates({ lotId: currentLot.value.id }),
    ])
    lotDetail.value = detailRes.data
    certList.value = certRes.data || []
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '批次来源/证书加载失败')
  } finally {
    lotDetailLoading.value = false
    certLoading.value = false
  }
}

function openCertForm() {
  certForm.certType = 'COC'
  certForm.certNo = ''
  certForm.issuer = ''
  certForm.issuedAt = ''
  certForm.remarks = ''
  certFormVisible.value = true
}

async function submitCert() {
  if (!currentLot.value) return
  if (!certForm.certNo.trim()) {
    ElMessage.warning('请填写证书编号')
    return
  }
  certSaving.value = true
  try {
    await cocApi.createCertificate({
      lotId: currentLot.value.id,
      certType: certForm.certType,
      certNo: certForm.certNo.trim(),
      issuer: certForm.issuer || undefined,
      issuedAt: certForm.issuedAt || undefined,
      remarks: certForm.remarks || undefined,
    })
    ElMessage.success('证书已登记，请点击校验通过')
    certFormVisible.value = false
    await refreshLotDetail()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '证书登记失败')
  } finally {
    certSaving.value = false
  }
}

async function toggleVerify(cert: any) {
  try {
    await cocApi.verifyCertificate(cert.id, { verified: !cert.verified })
    ElMessage.success(cert.verified ? '已取消校验' : '证书校验通过')
    await refreshLotDetail()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '证书校验失败')
  }
}

async function openTransactions(lot: MaterialLot) {
  currentLot.value = lot
  txnVisible.value = true
  txnLoading.value = true
  transactions.value = []
  try {
    const res = await inventoryApi.findTransactions({ lotId: lot.id })
    transactions.value = res.data
  } catch (error) {
    console.error(error)
    ElMessage.error('库存流水加载失败')
  } finally {
    txnLoading.value = false
  }
}

function formatTime(value?: string) {
  if (!value) return '-'
  return new Date(value).toLocaleString('zh-CN', { hour12: false })
}

async function fetchData() {
  loading.value = true
  try {
    const params: any = {}
    if (statusFilter.value) params.status = statusFilter.value
    if (suspiciousFilter.value) params.suspicious = suspiciousFilter.value
    if (dfarsFilter.value) params.dfarsApplicable = dfarsFilter.value
    const [lotsRes, summaryRes] = await Promise.all([
      inventoryApi.findLots(Object.keys(params).length > 0 ? params : undefined),
      inventoryApi.summary(),
    ])
    tableData.value = lotsRes.data
    summary.totalQuantity = Number(summaryRes.data?.totalQuantity || 0)
    summary.materialStats = summaryRes.data?.materialStats || []
  } catch (error) {
    console.error(error)
    ElMessage.error('库存数据加载失败')
  } finally {
    loading.value = false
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

.stocktake-tip {
  color: #909399;
  font-size: 13px;
  margin-bottom: 12px;
}

.inner-table {
  margin: 4px 12px;
}

.source-desc {
  margin-bottom: 16px;
}

.cert-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.cert-title {
  font-weight: 600;
  font-size: 14px;
}
</style>
