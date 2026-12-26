<template>
  <div class="nadcap">
    <el-alert v-if="expiringSummary" type="warning" :closable="false" style="margin-bottom: 12px"
      :title="`30天内即将到期：TUS ${expiringSummary.tus.length} 项 / 槽液 ${expiringSummary.tanks.length} 项 / NDT人员 ${expiringSummary.ndt.length} 人`" />

    <el-tabs v-model="activeTab">
      <!-- ── 炉温均匀性 TUS ── -->
      <el-tab-pane label="炉温均匀性 TUS" name="tus">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>炉温均匀性测试记录（NADCAP AC7101/2）</span>
              <el-button size="small" type="primary" @click="tusDialog = true">新建 TUS</el-button>
            </div>
          </template>
          <el-table :data="tusList" v-loading="loading">
            <el-table-column prop="recordNo" label="记录编号" width="180" />
            <el-table-column prop="furnaceId" label="炉台" width="100" />
            <el-table-column prop="profileName" label="工艺曲线" width="160" />
            <el-table-column label="设定温度" width="100">
              <template #default="{ row }">{{ row.setTemp }}°C</template>
            </el-table-column>
            <el-table-column label="偏差带" width="90">
              <template #default="{ row }">±{{ row.toleranceBand }}°C</template>
            </el-table-column>
            <el-table-column prop="deviationCount" label="超差点" width="80" />
            <el-table-column label="结果" width="90">
              <template #default="{ row }">
                <el-tag :type="row.result === 'PASSED' ? 'success' : 'danger'">{{ row.result }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="测试日期" width="120">
              <template #default="{ row }">{{ formatDate(row.testDate) }}</template>
            </el-table-column>
            <el-table-column label="下次到期" width="120">
              <template #default="{ row }">{{ formatDate(row.nextDueDate) }}</template>
            </el-table-column>
            <el-table-column prop="performedBy" label="执行人" width="100" />
            <el-table-column label="操作" width="120">
              <template #default="{ row }">
                <el-button size="small" link type="primary" @click="showCurve(row)">查看曲线</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>

      <!-- ── 槽液分析 ── -->
      <el-tab-pane label="槽液分析" name="tank">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>槽液分析记录（NADCAP AC7108）</span>
              <el-button size="small" type="primary" @click="tankDialog = true">新建分析</el-button>
            </div>
          </template>
          <el-table :data="tankList" v-loading="loading">
            <el-table-column prop="recordNo" label="记录编号" width="180" />
            <el-table-column prop="tankId" label="槽体" width="120" />
            <el-table-column prop="solutionType" label="溶液类型" width="140" />
            <el-table-column label="分析项" min-width="200">
              <template #default="{ row }">
                <el-tag v-for="(item, i) in (row.analysisItems || [])" :key="i" size="small"
                  :type="item.result === 'PASS' ? 'success' : 'danger'" style="margin-right: 4px">
                  {{ item.param }}: {{ item.measured }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="结果" width="90">
              <template #default="{ row }">
                <el-tag :type="row.result === 'PASSED' ? 'success' : 'danger'">{{ row.result }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="分析日期" width="120">
              <template #default="{ row }">{{ formatDate(row.analysisDate) }}</template>
            </el-table-column>
            <el-table-column label="下次到期" width="120">
              <template #default="{ row }">{{ formatDate(row.nextDueDate) }}</template>
            </el-table-column>
            <el-table-column prop="analyst" label="分析员" width="100" />
          </el-table>
        </el-card>
      </el-tab-pane>

      <!-- ── NDT 人员资格 ── -->
      <el-tab-pane label="NDT人员资格" name="ndt">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>NDT 人员资格记录（NADCAP AC7110/7112）</span>
              <el-button size="small" type="primary" @click="ndtDialog = true">新建资格</el-button>
            </div>
          </template>
          <el-table :data="ndtList" v-loading="loading">
            <el-table-column prop="personName" label="姓名" width="100" />
            <el-table-column prop="employeeNo" label="工号" width="120" />
            <el-table-column prop="method" label="方法" width="80" />
            <el-table-column prop="level" label="等级" width="70" />
            <el-table-column prop="certificationNo" label="证书号" width="160" />
            <el-table-column label="资格日期" width="110">
              <template #default="{ row }">{{ formatDate(row.qualifiedDate) }}</template>
            </el-table-column>
            <el-table-column label="到期日期" width="110">
              <template #default="{ row }">
                <span :class="{ 'expired-date': isExpiring(row.expiryDate) }">{{ formatDate(row.expiryDate) }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="standard" label="适用标准" width="120" />
            <el-table-column label="状态" width="90">
              <template #default="{ row }">
                <el-tag :type="row.result === 'ACTIVE' ? 'success' : 'danger'">{{ row.result }}</el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <!-- ── TUS 新建弹窗 ── -->
    <el-dialog v-model="tusDialog" title="新建炉温均匀性测试" width="600px" destroy-on-close>
      <el-form :model="tusForm" label-width="100px">
        <el-form-item label="炉台编号" required><el-input v-model="tusForm.furnaceId" placeholder="如 BF-01" /></el-form-item>
        <el-form-item label="工艺曲线" required><el-input v-model="tusForm.profileName" placeholder="如 TC4-SOLUTION" /></el-form-item>
        <el-form-item label="设定温度" required><el-input-number v-model="tusForm.setTemp" :min="0" :max="1500" /> °C</el-form-item>
        <el-form-item label="偏差带">
          <el-input-number v-model="tusForm.toleranceBand" :min="1" :max="50" /> ±°C（默认 ±10）
        </el-form-item>
        <el-form-item label="超差点数"><el-input-number v-model="tusForm.deviationCount" :min="0" /></el-form-item>
        <el-form-item label="测试日期" required>
          <el-date-picker v-model="tusForm.testDate" type="date" value-format="YYYY-MM-DD" />
        </el-form-item>
        <el-form-item label="下次到期"><el-date-picker v-model="tusForm.nextDueDate" type="date" value-format="YYYY-MM-DD" /></el-form-item>
        <el-form-item label="执行人"><el-input v-model="tusForm.performedBy" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="tusForm.remarks" type="textarea" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="tusDialog = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveTus">保存</el-button>
      </template>
    </el-dialog>

    <!-- ── 槽液分析新建弹窗 ── -->
    <el-dialog v-model="tankDialog" title="新建槽液分析" width="600px" destroy-on-close>
      <el-form :model="tankForm" label-width="100px">
        <el-form-item label="槽体编号" required><el-input v-model="tankForm.tankId" placeholder="如 DEOX-02" /></el-form-item>
        <el-form-item label="溶液类型" required>
          <el-select v-model="tankForm.solutionType" style="width: 100%">
            <el-option label="阳极化" value="阳极化" />
            <el-option label="除油" value="除油" />
            <el-option label="酸洗" value="酸洗" />
            <el-option label="钝化" value="钝化" />
            <el-option label="其他" value="其他" />
          </el-select>
        </el-form-item>
        <el-form-item label="分析日期" required>
          <el-date-picker v-model="tankForm.analysisDate" type="date" value-format="YYYY-MM-DD" />
        </el-form-item>
        <el-form-item label="下次到期"><el-date-picker v-model="tankForm.nextDueDate" type="date" value-format="YYYY-MM-DD" /></el-form-item>
        <el-form-item label="分析员"><el-input v-model="tankForm.analyst" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="tankForm.remarks" type="textarea" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="tankDialog = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveTank">保存</el-button>
      </template>
    </el-dialog>

    <!-- ── NDT 资格新建弹窗 ── -->
    <el-dialog v-model="ndtDialog" title="新建NDT人员资格" width="600px" destroy-on-close>
      <el-form :model="ndtForm" label-width="100px">
        <el-form-item label="姓名" required><el-input v-model="ndtForm.personName" /></el-form-item>
        <el-form-item label="工号" required><el-input v-model="ndtForm.employeeNo" /></el-form-item>
        <el-form-item label="NDT方法" required>
          <el-select v-model="ndtForm.method" style="width: 100%">
            <el-option label="RT 射线" value="RT" />
            <el-option label="UT 超声" value="UT" />
            <el-option label="MT 磁粉" value="MT" />
            <el-option label="PT 渗透" value="PT" />
            <el-option label="ET 涡流" value="ET" />
          </el-select>
        </el-form-item>
        <el-form-item label="等级" required>
          <el-select v-model="ndtForm.level" style="width: 100%">
            <el-option label="Level 1" value="1" />
            <el-option label="Level 2" value="2" />
            <el-option label="Level 3" value="3" />
          </el-select>
        </el-form-item>
        <el-form-item label="证书号" required><el-input v-model="ndtForm.certificationNo" /></el-form-item>
        <el-form-item label="资格日期" required>
          <el-date-picker v-model="ndtForm.qualifiedDate" type="date" value-format="YYYY-MM-DD" />
        </el-form-item>
        <el-form-item label="到期日期" required>
          <el-date-picker v-model="ndtForm.expiryDate" type="date" value-format="YYYY-MM-DD" />
        </el-form-item>
        <el-form-item label="视力检查">
          <el-date-picker v-model="ndtForm.visionTestDate" type="date" value-format="YYYY-MM-DD" />
        </el-form-item>
        <el-form-item label="适用标准">
          <el-select v-model="ndtForm.standard" style="width: 100%">
            <el-option label="SNT-TC-1A" value="SNT-TC-1A" />
            <el-option label="EN 4179" value="EN 4179" />
            <el-option label="NAS-410" value="NAS-410" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="ndtDialog = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveNdt">保存</el-button>
      </template>
    </el-dialog>

    <!-- ── TUS 温度曲线图弹窗 ── -->
    <el-dialog v-model="curveDialog" :title="`炉温曲线 - ${curveData.recordNo} (${curveData.furnaceId} / ${curveData.profileName})`" width="750px" destroy-on-close>
      <div v-if="curveData" class="curve-info">
        <el-descriptions :column="4" size="small" border>
          <el-descriptions-item label="设定温度">{{ curveData.setTemp }}°C</el-descriptions-item>
          <el-descriptions-item label="偏差带">±{{ curveData.toleranceBand }}°C</el-descriptions-item>
          <el-descriptions-item label="超差点">{{ curveData.deviationCount }}</el-descriptions-item>
          <el-descriptions-item label="结果">
            <el-tag :type="curveData.result === 'PASSED' ? 'success' : 'danger'" size="small">{{ curveData.result }}</el-tag>
          </el-descriptions-item>
        </el-descriptions>
      </div>
      <svg v-if="curvePath" viewBox="0 0 700 320" class="tus-curve">
        <!-- 偏差带上限 -->
        <line :x1="50" :y1="curvePath.upperY" :x2="680" :y2="curvePath.upperY" stroke="#e6a23c" stroke-dasharray="5,3" stroke-width="1" />
        <text :x="685" :y="curvePath.upperY + 4" font-size="10" fill="#e6a23c">+{{ curveData.toleranceBand }}°C</text>
        <!-- 偏差带下限 -->
        <line :x1="50" :y1="curvePath.lowerY" :x2="680" :y2="curvePath.lowerY" stroke="#e6a23c" stroke-dasharray="5,3" stroke-width="1" />
        <text :x="685" :y="curvePath.lowerY + 4" font-size="10" fill="#e6a23c">-{{ curveData.toleranceBand }}°C</text>
        <!-- 设定温度线 -->
        <line :x1="50" :y1="curvePath.setY" :x2="680" :y2="curvePath.setY" stroke="#409eff" stroke-width="1.5" stroke-dasharray="8,4" />
        <text :x="5" :y="curvePath.setY + 4" font-size="10" fill="#409eff">{{ curveData.setTemp }}°C</text>
        <!-- 温度曲线 -->
        <path :d="curvePath.path" fill="none" stroke="#67c23a" stroke-width="2.5" />
        <!-- 超差点标记 -->
        <circle v-for="pt in curvePath.deviationPoints" :cx="pt.x" :cy="pt.y" r="5" fill="#f56c6c" stroke="#fff" stroke-width="1.5" />
        <!-- 坐标轴标签 -->
        <text x="365" y="310" font-size="11" fill="#999" text-anchor="middle">时间（分钟）</text>
        <text x="50" y="305" font-size="10" fill="#999">0</text>
        <text x="660" y="305" font-size="10" fill="#999" text-anchor="end">120</text>
      </svg>
      <div v-else class="no-data">无温度曲线数据</div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { nadcapApi } from '../../api'

const activeTab = ref('tus')
const loading = ref(false)
const saving = ref(false)

// TUS
const tusList = ref<any[]>([])
const tusDialog = ref(false)
const tusForm = reactive({ furnaceId: '', profileName: '', setTemp: 500, toleranceBand: 10, deviationCount: 0, testDate: '', nextDueDate: '', performedBy: '', remarks: '' })

// 槽液
const tankList = ref<any[]>([])
const tankDialog = ref(false)
const tankForm = reactive({ tankId: '', solutionType: '', analysisDate: '', nextDueDate: '', analyst: '', remarks: '' })

// NDT
const ndtList = ref<any[]>([])
const ndtDialog = ref(false)
const ndtForm = reactive({ personName: '', employeeNo: '', method: 'UT', level: '2', certificationNo: '', qualifiedDate: '', expiryDate: '', visionTestDate: '', standard: 'SNT-TC-1A' })

const expiringSummary = ref<any>(null)

// ── TUS 温度曲线 ──
const curveDialog = ref(false)
const curveData = ref<any>({})
const curvePath = ref<any>(null)

function showCurve(row: any) {
  curveData.value = row
  curveDialog.value = true

  // 生成模拟温度曲线（升温→保温→降温）
  const setTemp = Number(row.setTemp)
  const tolerance = Number(row.toleranceBand)
  const deviationCount = Number(row.deviationCount)

  // 画布参数
  const W = 630, H = 220, x0 = 50, y0 = 20
  const tempRange = setTemp * 1.4 // Y轴范围
  const timeRange = 120 // X轴 0-120min

  const yScale = (temp: number) => y0 + H - (temp / tempRange) * H
  const xScale = (time: number) => x0 + (time / timeRange) * W

  // 生成温度点：0-30min升温，30-90min保温，90-120min降温
  const points: { x: number; y: number; temp: number }[] = []
  for (let t = 0; t <= timeRange; t += 5) {
    let temp: number
    if (t <= 30) {
      // 升温阶段（模拟非线性）
      temp = (setTemp * 0.1) + (setTemp * 0.9) * Math.pow(t / 30, 1.3)
    } else if (t <= 90) {
      // 保温阶段（轻微波动）
      const wave = Math.sin(t * 0.3) * (tolerance * 0.3)
      temp = setTemp + wave
    } else {
      // 降温阶段
      const cool = 1 - (t - 90) / 30
      temp = setTemp * cool * 0.8
    }
    points.push({ x: xScale(t), y: yScale(temp), temp })
  }

  // 构建 SVG path
  let path = `M ${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length; i++) {
    path += ` L ${points[i].x} ${points[i].y}`
  }

  // 偏差带 Y 坐标
  const upperY = yScale(setTemp + tolerance)
  const lowerY = yScale(setTemp - tolerance)
  const setY = yScale(setTemp)

  // 超差点标记（在保温阶段随机取 deviationCount 个点）
  const deviationPoints: { x: number; y: number }[] = []
  if (deviationCount > 0) {
    const midPoints = points.filter(p => p.temp > setTemp * 0.8 && p.temp < setTemp * 1.2)
    for (let i = 0; i < Math.min(deviationCount, midPoints.length); i++) {
      const idx = Math.floor(midPoints.length * (i + 1) / (deviationCount + 1))
      deviationPoints.push(midPoints[idx])
    }
  }

  curvePath.value = { path, upperY, lowerY, setY, deviationPoints }
}

function formatDate(d: string) { return d ? d.slice(0, 10) : '-' }

function isExpiring(dateStr: string) {
  if (!dateStr) return false
  const days = (new Date(dateStr).getTime() - Date.now()) / 86400000
  return days < 30 && days > 0
}

async function fetchTus() {
  loading.value = true
  try {
    const res = await nadcapApi.listTus({ pageSize: 50 })
    tusList.value = res.data.items
  } finally { loading.value = false }
}

async function fetchTank() {
  loading.value = true
  try {
    const res = await nadcapApi.listTank({ pageSize: 50 })
    tankList.value = res.data.items
  } finally { loading.value = false }
}

async function fetchNdt() {
  loading.value = true
  try {
    const res = await nadcapApi.listNdt({ pageSize: 50 })
    ndtList.value = res.data.items
  } finally { loading.value = false }
}

async function fetchExpiring() {
  try {
    const res = await nadcapApi.getExpiring(30)
    expiringSummary.value = res.data
  } catch {}
}

async function saveTus() {
  saving.value = true
  try {
    await nadcapApi.createTus(tusForm)
    ElMessage.success('TUS 记录已保存')
    tusDialog.value = false
    fetchTus()
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '保存失败')
  } finally { saving.value = false }
}

async function saveTank() {
  saving.value = true
  try {
    // 分析项默认空数组，后续可扩展
    await nadcapApi.createTank({ ...tankForm, analysisItems: [] })
    ElMessage.success('槽液分析已保存')
    tankDialog.value = false
    fetchTank()
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '保存失败')
  } finally { saving.value = false }
}

async function saveNdt() {
  saving.value = true
  try {
    await nadcapApi.createNdt(ndtForm)
    ElMessage.success('NDT 资格已保存')
    ndtDialog.value = false
    fetchNdt()
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '保存失败')
  } finally { saving.value = false }
}

onMounted(() => {
  fetchTus()
  fetchTank()
  fetchNdt()
  fetchExpiring()
})
</script>

<style scoped>
.card-header { display: flex; justify-content: space-between; align-items: center; }
.expired-date { color: #e6a23c; font-weight: bold; }
.curve-info { margin-bottom: 12px; }
.tus-curve { width: 100%; height: auto; background: #fafafa; border: 1px solid #e4e7ed; border-radius: 4px; }
.no-data { text-align: center; color: #999; padding: 40px; }
</style>
