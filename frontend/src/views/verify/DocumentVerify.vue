<template>
  <div class="verify-page">
    <div class="verify-shell">
      <header class="verify-header">
        <div class="brand-mark">AOS</div>
        <div>
          <h1>交付文件公开验真</h1>
          <p>Document Verification · 无需登录</p>
        </div>
      </header>

      <el-card shadow="never" class="search-card">
        <el-form label-position="top" @submit.prevent="queryRecord">
          <el-form-item label="副本编号 / Verification No.">
            <el-input
              v-model="verificationNo"
              size="large"
              clearable
              placeholder="DV-YYYYMMDD-..."
              @keyup.enter="queryRecord"
            />
          </el-form-item>
          <el-button type="primary" size="large" :loading="loading" @click="queryRecord">查询签发状态</el-button>
        </el-form>
        <el-alert v-if="errorMessage" :title="errorMessage" type="error" :closable="false" show-icon class="mt16" />
      </el-card>

      <template v-if="record">
        <el-card shadow="never" class="result-card">
          <div class="result-heading">
            <div>
              <span class="result-label">签发记录状态</span>
              <h2>{{ record.valid ? '系统存在有效签发记录' : (record.draft ? '草稿副本，尚未正式放行' : '该副本已吊销') }}</h2>
            </div>
            <el-tag :type="record.valid ? 'success' : (record.draft ? 'warning' : 'danger')" size="large" effect="dark">
              {{ record.valid ? '有效 / VALID' : (record.draft ? '草稿 / DRAFT' : '已吊销 / REVOKED') }}
            </el-tag>
          </div>

          <el-alert
            v-if="record.draft"
            type="warning"
            :closable="false"
            show-icon
            title="该编号对应未正式放行的草稿副本，只能用于草稿文件完整性核对，不是 CoC 或正式交付放行凭证。"
            class="mt16"
          />

          <el-descriptions :column="2" border class="mt20">
            <el-descriptions-item label="文件类型">{{ docTypeLabel(record.docType) }}</el-descriptions-item>
            <el-descriptions-item label="业务单据编号">{{ record.docNo }}</el-descriptions-item>
            <el-descriptions-item label="文件名" :span="2">{{ record.fileName }}</el-descriptions-item>
            <el-descriptions-item label="签发时间">{{ formatTime(record.issuedAt) }}</el-descriptions-item>
            <el-descriptions-item label="查询次数">{{ record.queryCount }}</el-descriptions-item>
            <el-descriptions-item label="是否加盖章样">{{ record.stampApplied ? '是（以纸面图像为准）' : '否' }}</el-descriptions-item>
            <el-descriptions-item label="最近查询">{{ formatTime(record.lastQueriedAt) }}</el-descriptions-item>
            <el-descriptions-item v-if="record.revokedAt" label="吊销时间">{{ formatTime(record.revokedAt) }}</el-descriptions-item>
            <el-descriptions-item v-if="record.revokeReason" label="吊销原因" :span="2">{{ record.revokeReason }}</el-descriptions-item>
          </el-descriptions>
        </el-card>

        <el-card shadow="never" class="result-card">
          <template #header>
            <div class="card-title">
              <span>PDF 完整性核验</span>
              <span class="subtle">SHA-256 · 上传文件仅在服务端计算摘要，不保存文件内容</span>
            </div>
          </template>
          <el-upload
            drag
            :auto-upload="false"
            :show-file-list="false"
            accept="application/pdf,.pdf"
            :on-change="onFileChange"
          >
            <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
            <div class="el-upload__text">选择或拖入需要核验的 PDF 原件</div>
            <template #tip>
              <div class="el-upload__tip">仅限 PDF，最大 10 MB；请使用下载得到的原始电子文件。</div>
            </template>
          </el-upload>
          <div v-if="selectedFile" class="file-row">
            <span>{{ selectedFile.name }} · {{ formatBytes(selectedFile.size) }}</span>
            <el-button type="primary" :loading="verifyingFile" @click="verifyFile">比对签发哈希</el-button>
          </div>

          <el-alert
            v-if="fileResult"
            :type="fileResult.verified ? 'success' : (fileResult.hashMatch ? (fileResult.draft ? 'warning' : 'info') : 'error')"
            :title="fileResult.verified ? '文件完整且副本有效' : (fileResult.hashMatch ? (fileResult.draft ? '草稿完整性一致，但未正式放行' : '文件哈希一致，但副本已吊销') : '文件内容不一致')"
            :description="fileResult.message"
            :closable="false"
            show-icon
            class="mt16"
          />
          <div v-if="fileResult?.actualSha256" class="hash-box">
            <span>本次上传文件 SHA-256</span>
            <code>{{ fileResult.actualSha256 }}</code>
          </div>
        </el-card>
      </template>

      <el-alert type="info" :closable="false" show-icon class="boundary-note">
        <template #title>防伪能力边界</template>
        <p>本服务可核验编号对应的签发/吊销状态，并发现 PDF 电子文件在签发后是否被修改。</p>
        <p><strong>无法识别或阻止原样彩色复印、拍照、扫描后复制，也不等同于 CA 数字签名或可信时间戳。</strong>纸质文件仍应结合授权签字、实体印章、骑缝章、受控打印和交付记录管理。</p>
        <p>如对文件来源有疑问，请通过采购合同或送货单上的官方联系方式与本公司核实。</p>
      </el-alert>

      <footer class="verify-footer">AeroMachiningOS · 交付文件完整性与副本状态查询</footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { UploadFilled } from '@element-plus/icons-vue'
import { publicVerificationApi } from '../../api'

const route = useRoute()
const router = useRouter()
const verificationNo = ref(String(route.params.verificationNo || ''))
const loading = ref(false)
const verifyingFile = ref(false)
const record = ref<any>(null)
const errorMessage = ref('')
const selectedFile = ref<File | null>(null)
const fileResult = ref<any>(null)

const DOC_LABELS: Record<string, string> = {
  COC: '产品合格证明 CoC',
  INSPECTION_REPORT: '检验报告',
  FAI_REPORT: '首件检验报告 FAI',
  MATERIAL_CERT: '材料/特殊过程证书',
  NCR: '不合格品处置记录',
  DELIVERY_NOTE: '送货单',
  PACKING_LIST: '装箱单',
}

function docTypeLabel(type: string) {
  return DOC_LABELS[type] || type
}

function formatTime(value: any) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('zh-CN', { hour12: false })
}

function formatBytes(size: number) {
  return size > 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(2)} MB` : `${(size / 1024).toFixed(1)} KB`
}

function publicError(error: any) {
  if (error.response?.status === 404) return '未找到该验真编号对应的签发记录，请核对编号或联系签发方。'
  if (error.response?.status === 400) {
    const message = error.response?.data?.message
    return Array.isArray(message) ? message.join('；') : (message || '请求内容不正确')
  }
  return '验真服务暂时不可用，请稍后重试或联系签发方。'
}

async function queryRecord() {
  const no = verificationNo.value.trim()
  if (!no) {
    errorMessage.value = '请输入 PDF 上的副本编号。'
    return
  }
  loading.value = true
  errorMessage.value = ''
  record.value = null
  fileResult.value = null
  selectedFile.value = null
  try {
    const response = await publicVerificationApi.get(no)
    record.value = response.data
    verificationNo.value = response.data.verificationNo
    if (route.params.verificationNo !== verificationNo.value) {
      router.replace(`/verify/${verificationNo.value}`)
    }
  } catch (error: any) {
    errorMessage.value = publicError(error)
  } finally {
    loading.value = false
  }
}

function onFileChange(uploadFile: any) {
  const file = uploadFile.raw as File
  if (!file) return
  if (file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    ElMessage.error('请选择 PDF 文件')
    return
  }
  if (file.size > 10 * 1024 * 1024) {
    ElMessage.error('PDF 文件不得超过 10 MB')
    return
  }
  selectedFile.value = file
  fileResult.value = null
}

async function verifyFile() {
  if (!selectedFile.value || !record.value) return
  verifyingFile.value = true
  fileResult.value = null
  try {
    const response = await publicVerificationApi.verifyPdf(record.value.verificationNo, selectedFile.value)
    fileResult.value = response.data
    record.value.queryCount = response.data.queryCount
    record.value.lastQueriedAt = response.data.lastQueriedAt
  } catch (error: any) {
    ElMessage.error(publicError(error))
  } finally {
    verifyingFile.value = false
  }
}

watch(() => route.params.verificationNo, (value) => {
  const next = String(value || '')
  if (next && next !== record.value?.verificationNo) {
    verificationNo.value = next
    queryRecord()
  }
}, { immediate: true })
</script>

<style scoped>
.verify-page { min-height: 100vh; padding: 36px 20px; background: linear-gradient(145deg, #eef3f8 0%, #f8fafc 48%, #e7eef6 100%); }
.verify-shell { max-width: 900px; margin: 0 auto; }
.verify-header { display: flex; align-items: center; gap: 16px; margin-bottom: 24px; }
.brand-mark { width: 54px; height: 54px; border-radius: 12px; background: #17365d; color: #fff; display: grid; place-items: center; font-weight: 700; letter-spacing: 1px; }
h1 { margin: 0; color: #17365d; font-size: 25px; }
.verify-header p { margin: 5px 0 0; color: #64748b; font-size: 13px; letter-spacing: .4px; }
.search-card, .result-card { border: 1px solid #d8e1ea; border-radius: 12px; margin-bottom: 18px; }
.result-heading { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
.result-label { color: #64748b; font-size: 12px; }
.result-heading h2 { margin: 6px 0 0; font-size: 20px; color: #17202a; }
.card-title { display: flex; justify-content: space-between; gap: 12px; align-items: center; font-weight: 600; }
.subtle { color: #64748b; font-size: 12px; font-weight: 400; }
.file-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 4px 0; color: #334155; font-size: 13px; }
.hash-box { margin-top: 14px; padding: 12px; background: #f6f8fb; border: 1px solid #e2e8f0; border-radius: 8px; }
.hash-box span { display: block; color: #64748b; font-size: 12px; margin-bottom: 6px; }
.hash-box code { word-break: break-all; color: #1e3a5f; font-size: 12px; }
.boundary-note { border-radius: 10px; }
.boundary-note p { margin: 6px 0 0; line-height: 1.7; font-size: 13px; }
.verify-footer { text-align: center; color: #94a3b8; font-size: 12px; margin-top: 22px; }
.mt16 { margin-top: 16px; }
.mt20 { margin-top: 20px; }
@media (max-width: 640px) {
  .verify-page { padding: 22px 12px; }
  h1 { font-size: 20px; }
  .result-heading, .file-row, .card-title { align-items: flex-start; flex-direction: column; }
}
</style>
