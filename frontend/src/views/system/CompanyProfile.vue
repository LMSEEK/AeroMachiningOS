<template>
  <div class="company-page">
    <el-page-header content="公司资料与文件印章" class="page-header" />
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="资料用于后续新生成的交付 PDF；未填写的信息保持空白预留，系统不会代填公司资料。"
      description="LOGO 和章样保存在系统数据库中，不依赖 MinIO。请仅上传本公司有权使用的图片；印章默认关闭，启用后也仅在已放行文件且下载时明确选择盖章才绘制。"
      class="mb18"
    />

    <el-card v-loading="loading" shadow="never">
      <el-form :model="form" label-width="150px" class="profile-form">
        <el-divider content-position="left">中英文名称与地址</el-divider>
        <el-row :gutter="20">
          <el-col :xs="24" :md="12">
            <el-form-item label="中文名称">
              <el-input v-model="form.nameCn" maxlength="120" show-word-limit placeholder="请输入本公司中文名称" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :md="12">
            <el-form-item label="英文名称">
              <el-input v-model="form.nameEn" maxlength="180" show-word-limit placeholder="Company English Name" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :md="12">
            <el-form-item label="中文地址">
              <el-input v-model="form.addressCn" type="textarea" :rows="2" maxlength="240" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :md="12">
            <el-form-item label="英文地址">
              <el-input v-model="form.addressEn" type="textarea" :rows="2" maxlength="300" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-divider content-position="left">联系方式与公开验真地址</el-divider>
        <el-row :gutter="20">
          <el-col :xs="24" :md="12">
            <el-form-item label="联系电话">
              <el-input v-model="form.phone" maxlength="60" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :md="12">
            <el-form-item label="公司邮箱">
              <el-input v-model="form.email" maxlength="160" placeholder="quality@your-company.com" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :md="12">
            <el-form-item label="公司网站">
              <el-input v-model="form.website" maxlength="300" placeholder="https://..." />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :md="12">
            <el-form-item label="验真页面基础 URL">
              <el-input v-model="form.verifyBaseUrl" maxlength="300" placeholder="https://your-domain.com/verify" />
            </el-form-item>
          </el-col>
        </el-row>
        <div class="field-help">生产环境建议填写公网 HTTPS 的 `/verify` 页面地址；留空时使用 FRONTEND_BASE_URL。非生产环境才会按下载请求来源推导。</div>

        <el-divider content-position="left">公司 LOGO</el-divider>
        <el-form-item label="LOGO 图片">
          <div class="image-editor">
            <div class="image-preview logo-preview">
              <img v-if="form.logoDataUrl" :src="form.logoDataUrl" alt="公司 LOGO 预览" />
              <span v-else>PDF 固定 LOGO 预留区</span>
            </div>
            <div class="image-actions">
              <el-upload :auto-upload="false" :show-file-list="false" accept="image/png,image/jpeg" :on-change="(file: any) => selectImage(file, 'logo')">
                <el-button>选择 PNG/JPEG</el-button>
              </el-upload>
              <el-button v-if="form.logoDataUrl" text type="danger" @click="clearImage('logo')">清除 LOGO</el-button>
              <span class="hint">原图不超过 2 MB；建议横向透明底 PNG。</span>
            </div>
          </div>
        </el-form-item>

        <el-divider content-position="left">受控印章</el-divider>
        <el-form-item label="印章图片">
          <div class="image-editor">
            <div class="image-preview stamp-preview">
              <img v-if="form.stampDataUrl" :src="form.stampDataUrl" alt="印章预览" />
              <span v-else>未上传章样</span>
            </div>
            <div class="image-actions">
              <el-upload :auto-upload="false" :show-file-list="false" accept="image/png,image/jpeg" :on-change="(file: any) => selectImage(file, 'stamp')">
                <el-button>选择章样</el-button>
              </el-upload>
              <el-button v-if="form.stampDataUrl" text type="danger" @click="clearImage('stamp')">清除章样</el-button>
              <span class="hint">建议透明底 PNG；请确保上传和使用已获授权。</span>
            </div>
          </div>
        </el-form-item>
        <el-form-item label="启用盖章">
          <el-switch v-model="form.stampEnabled" :disabled="!form.stampDataUrl" />
          <span class="inline-hint">总开关。开启后，仍需在发货文件下载时单独勾选“本次盖章”。</span>
        </el-form-item>
        <el-form-item label="印章下方说明">
          <el-input v-model="form.stampLabel" maxlength="80" show-word-limit placeholder="例如：检验专用章 / 授权放行章（选填）" style="max-width: 420px" />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" :loading="saving" @click="save">保存配置</el-button>
          <el-button @click="load">重新读取</el-button>
          <span v-if="updatedAt" class="updated-at">最近更新：{{ formatTime(updatedAt) }}</span>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never" class="mt18">
      <template #header><strong>防伪与盖章使用说明</strong></template>
      <ul class="security-list">
        <li>每次下载生成独立副本编号，二维码指向公开验真页；服务端保存最终 PDF 的 SHA-256，用于发现电子文件改动。</li>
        <li>吊销单个副本只影响该副本；“按业务文件吊销全部副本”会撤回同一发货单、类型和文件编号下的全部有效副本。</li>
        <li>二维码和哈希<strong>不能阻止或识别原样彩色复印、拍照、扫描复制</strong>，也不等同于 CA 数字签名；重要纸质文件应配合授权签字、骑缝章和受控打印。</li>
      </ul>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { companyApi } from '../../api'

const loading = ref(false)
const saving = ref(false)
const updatedAt = ref<string | null>(null)
const form = reactive<any>({
  nameCn: '', nameEn: '', addressCn: '', addressEn: '', phone: '', email: '', website: '', verifyBaseUrl: '',
  logoDataUrl: null, stampDataUrl: null, stampEnabled: false, stampLabel: '',
  removeLogo: false, removeStamp: false,
})

function assign(data: any) {
  Object.assign(form, {
    nameCn: data.nameCn || '', nameEn: data.nameEn || '',
    addressCn: data.addressCn || '', addressEn: data.addressEn || '',
    phone: data.phone || '', email: data.email || '', website: data.website || '',
    verifyBaseUrl: data.verifyBaseUrl || '', logoDataUrl: data.logoUrl || null,
    stampDataUrl: data.stampUrl || null, stampEnabled: Boolean(data.stampEnabled),
    stampLabel: data.stampLabel || '', removeLogo: false, removeStamp: false,
  })
  updatedAt.value = data.updatedAt
}

async function load() {
  loading.value = true
  try {
    const response = await companyApi.getProfile()
    assign(response.data)
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '读取公司资料失败')
  } finally {
    loading.value = false
  }
}

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
}

async function selectImage(uploadFile: any, kind: 'logo' | 'stamp') {
  const file = uploadFile.raw as File
  if (!file) return
  if (!['image/png', 'image/jpeg'].includes(file.type)) {
    ElMessage.error('仅支持 PNG/JPEG 图片')
    return
  }
  if (file.size > 2 * 1024 * 1024) {
    ElMessage.error('图片不得超过 2 MB')
    return
  }
  try {
    const dataUrl = await fileToDataUrl(file)
    if (kind === 'logo') {
      form.logoDataUrl = dataUrl
      form.removeLogo = false
    } else {
      form.stampDataUrl = dataUrl
      form.removeStamp = false
    }
  } catch (error: any) {
    ElMessage.error(error.message)
  }
}

async function clearImage(kind: 'logo' | 'stamp') {
  try {
    await ElMessageBox.confirm(`确定清除${kind === 'logo' ? 'LOGO' : '印章图片'}？保存后生效。`, '清除确认', { type: 'warning' })
    if (kind === 'logo') {
      form.logoDataUrl = null
      form.removeLogo = true
    } else {
      form.stampDataUrl = null
      form.removeStamp = true
      form.stampEnabled = false
    }
  } catch {
    // 用户取消，不修改表单。
  }
}

async function save() {
  saving.value = true
  try {
    const payload: any = {
      nameCn: form.nameCn || null, nameEn: form.nameEn || null,
      addressCn: form.addressCn || null, addressEn: form.addressEn || null,
      phone: form.phone || null, email: form.email || null, website: form.website || null,
      verifyBaseUrl: form.verifyBaseUrl || null, stampEnabled: form.stampEnabled,
      stampLabel: form.stampLabel || null,
    }
    if (form.logoDataUrl?.startsWith('data:')) payload.logoDataUrl = form.logoDataUrl
    else if (form.removeLogo) payload.logoDataUrl = null
    if (form.stampDataUrl?.startsWith('data:')) payload.stampDataUrl = form.stampDataUrl
    else if (form.removeStamp) payload.stampDataUrl = null
    const response = await companyApi.updateProfile(payload)
    assign(response.data)
    ElMessage.success('公司资料已保存，将应用于之后新生成的 PDF')
  } catch (error: any) {
    const message = error.response?.data?.message
    ElMessage.error(Array.isArray(message) ? message.join('；') : (message || '保存失败'))
  } finally {
    saving.value = false
  }
}

function formatTime(value: any) {
  return value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '—'
}

onMounted(load)
</script>

<style scoped>
.page-header { margin-bottom: 18px; }
.profile-form { max-width: 1120px; }
.image-editor { display: flex; gap: 20px; align-items: center; width: 100%; }
.image-preview { border: 1px dashed #b8c4d0; border-radius: 8px; background: #f8fafc; display: grid; place-items: center; color: #94a3b8; font-size: 12px; overflow: hidden; flex: 0 0 auto; }
.logo-preview { width: 190px; height: 82px; }
.stamp-preview { width: 120px; height: 120px; }
.image-preview img { max-width: 94%; max-height: 94%; object-fit: contain; }
.image-actions { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.hint, .field-help, .inline-hint, .updated-at { color: #64748b; font-size: 12px; line-height: 1.6; }
.field-help { margin: -8px 0 10px 150px; }
.inline-hint { margin-left: 12px; }
.updated-at { margin-left: 14px; }
.security-list { margin: 0; padding-left: 20px; color: #475569; line-height: 1.9; font-size: 13px; }
.mb18 { margin-bottom: 18px; }
.mt18 { margin-top: 18px; }
@media (max-width: 760px) {
  .profile-form :deep(.el-form-item__label) { width: 110px !important; }
  .field-help { margin-left: 0; }
  .image-editor { align-items: flex-start; flex-direction: column; }
}
</style>
