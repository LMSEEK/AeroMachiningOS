<template>
  <div class="gantt-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>生产排程甘特图</span>
          <div>
            <el-date-picker
              v-model="dateRange"
              type="daterange"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              size="small"
              @change="loadData"
            />
            <el-button type="success" size="small" @click="openScheduleDialog" style="margin-left: 8px">＋ 新建排期</el-button>
            <el-button type="primary" size="small" @click="loadData" style="margin-left: 8px">刷新</el-button>
          </div>
        </div>
      </template>

      <div v-if="bars.length === 0" class="no-data">
        <el-empty description="当前时间段无排程工单" />
      </div>

      <div v-else class="gantt-container">
        <!-- 时间轴表头 -->
        <div class="gantt-header">
          <div class="equipment-col">设备</div>
          <div class="timeline-col">
            <div
              v-for="day in days"
              :key="day.date"
              class="timeline-cell"
              :style="{ width: dayWidth + 'px' }"
            >
              {{ day.label }}
            </div>
          </div>
        </div>

        <!-- 设备行 -->
        <div
          v-for="eq in equipments"
          :key="eq.id"
          class="gantt-row"
          :class="{ 'row-fault': eq.status === 'FAULT' }"
        >
          <div class="equipment-col">
            <div class="eq-head">
              <span class="eq-name">{{ eq.code }}</span>
              <el-tag v-if="eq.status === 'FAULT'" type="danger" size="small" effect="dark">FAULT</el-tag>
              <el-tag v-else type="success" size="small" effect="plain">正常</el-tag>
            </div>
            <div class="eq-desc">{{ eq.name }}</div>
            <el-dropdown trigger="hover" class="eq-actions" @command="(cmd: string) => onEqCommand(cmd, eq)">
              <span class="eq-more" title="设备操作">⋯</span>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item v-if="eq.status !== 'FAULT'" command="fault">
                    ⚠️ 标记设备故障
                  </el-dropdown-item>
                  <el-dropdown-item v-else command="repair">
                    🔧 修复复产
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
          <div class="timeline-col">
            <div class="timeline-background" :style="{ width: totalWidth + 'px' }">
              <div
                v-for="day in days"
                :key="day.date"
                class="timeline-grid"
                :style="{ left: getDayLeft(day.date) + 'px', width: dayWidth + 'px' }"
              />
            </div>
            <!-- 工单条（可拖拽） -->
            <div
              v-for="bar in getBarsForEquipment(eq.id)"
              :key="bar.id"
              class="gantt-bar"
              :class="[statusClass(bar.status), { dragging: dragState.barId === bar.id }]"
              :style="barStyle(bar)"
              @mousedown.prevent="startDrag($event, bar)"
              @click="showBarDetail(bar)"
            >
              {{ bar.productCode }} × {{ bar.quantity }}
            </div>
          </div>
        </div>
      </div>
    </el-card>

    <!-- 工单详情弹窗 -->
    <el-dialog v-model="barDialog" title="工单详情" width="500px">
      <el-descriptions v-if="selectedBar" :column="1" border>
        <el-descriptions-item label="工单号">{{ selectedBar.workOrderNo }}</el-descriptions-item>
        <el-descriptions-item label="产品">{{ selectedBar.productCode }} - {{ selectedBar.productName }}</el-descriptions-item>
        <el-descriptions-item label="设备">{{ selectedBar.equipmentCode }}</el-descriptions-item>
        <el-descriptions-item label="数量">{{ selectedBar.quantity }}</el-descriptions-item>
        <el-descriptions-item label="排程时间">{{ formatTime(selectedBar.start) }} ~ {{ formatTime(selectedBar.end) }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="statusTagType(selectedBar.status)" size="small">{{ selectedBar.status }}</el-tag>
        </el-descriptions-item>
      </el-descriptions>
      <div style="margin-top: 16px; padding: 12px; background: #fdf6ec; border-radius: 4px;">
        <div style="font-size: 13px; color: #E6A23C; margin-bottom: 8px;">📅 延期并顺延后续工单</div>
        <div style="display: flex; gap: 8px; align-items: center;">
          <span style="font-size: 13px;">推迟</span>
          <el-input-number v-model="shiftDays" :min="1" :max="30" size="small" style="width: 80px" />
          <span style="font-size: 13px;">天</span>
          <el-button type="warning" size="small" @click="doShift" :loading="shifting">执行顺延</el-button>
        </div>
        <div style="font-size: 12px; color: #909399; margin-top: 6px;">本工单推迟 N 天，同设备后续所有工单自动顺延相同天数</div>
      </div>
    </el-dialog>

    <!-- 新建排期弹窗 -->
    <el-dialog v-model="scheduleDialog" title="新建生产排期" width="520px">
      <el-form label-width="80px">
        <el-form-item label="工单">
          <el-select v-model="newSchedule.workOrderId" placeholder="选择待排程工单" filterable style="width: 100%">
            <el-option
              v-for="wo in unscheduledWorkOrders"
              :key="wo.id"
              :label="`${wo.workOrderNo}（${wo.product?.code || ''} × ${wo.quantity}）`"
              :value="wo.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="设备">
          <el-select v-model="newSchedule.equipmentId" placeholder="选择设备" style="width: 100%">
            <el-option
              v-for="eq in equipments.filter(e => e.status !== 'FAULT')"
              :key="eq.id"
              :label="`${eq.code} ${eq.name}`"
              :value="eq.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="起止时间">
          <el-date-picker
            v-model="newSchedule.range"
            type="datetimerange"
            range-separator="至"
            start-placeholder="开始时间"
            end-placeholder="结束时间"
            style="width: 100%"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="scheduleDialog = false">取消</el-button>
        <el-button type="primary" @click="submitSchedule" :loading="submitting">保存排期</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import api from '../../api'
import { ElMessage, ElMessageBox } from 'element-plus'

const dateRange = ref<[Date, Date] | null>(null)
const equipments = ref<any[]>([])
const bars = ref<any[]>([])
const barDialog = ref(false)
const selectedBar = ref<any>(null)
const shiftDays = ref(1)
const shifting = ref(false)

// 新建排期
const scheduleDialog = ref(false)
const submitting = ref(false)
const unscheduledWorkOrders = ref<any[]>([])
const newSchedule = ref<{ workOrderId: string; equipmentId: string; range: [Date, Date] | null }>({
  workOrderId: '',
  equipmentId: '',
  range: null,
})

const dayWidth = 60

// ── 拖拽状态 ──
const dragState = ref({
  barId: null as string | null,
  startX: 0,
  dragging: false,
})

function startDrag(e: MouseEvent, bar: any) {
  dragState.value = {
    barId: bar.id,
    startX: e.clientX,
    dragging: false,
  }
  document.addEventListener('mousemove', onDrag)
  document.addEventListener('mouseup', endDrag)
}

function onDrag(e: MouseEvent) {
  if (!dragState.value.barId) return
  const dx = e.clientX - dragState.value.startX
  if (Math.abs(dx) > 3) dragState.value.dragging = true
}

function endDrag(e: MouseEvent) {
  document.removeEventListener('mousemove', onDrag)
  document.removeEventListener('mouseup', endDrag)
  if (!dragState.value.barId) return

  const wasDragging = dragState.value.dragging
  const barId = dragState.value.barId
  const startX = dragState.value.startX
  dragState.value.barId = null
  dragState.value.dragging = false

  if (!wasDragging) return

  const deltaDays = Math.round((e.clientX - startX) / dayWidth)
  if (deltaDays === 0) return

  const bar = bars.value.find(b => b.id === barId)
  if (!bar) return

  const newStart = new Date(bar.start)
  const newEnd = new Date(bar.end)
  newStart.setDate(newStart.getDate() + deltaDays)
  newEnd.setDate(newEnd.getDate() + deltaDays)

  saveSchedule(bar.id, newStart.toISOString(), newEnd.toISOString(), bar.equipmentId)
}

// 生成时间轴天数
const days = computed(() => {
  if (!dateRange.value) return []
  const [start, end] = dateRange.value
  const result = []
  const cur = new Date(start)
  while (cur <= end) {
    result.push({
      date: cur.toISOString().slice(0, 10),
      label: `${cur.getMonth() + 1}/${cur.getDate()}`,
    })
    cur.setDate(cur.getDate() + 1)
  }
  return result
})

const totalWidth = computed(() => days.value.length * dayWidth)

function getDayLeft(date: string): number {
  const idx = days.value.findIndex(d => d.date === date)
  return idx >= 0 ? idx * dayWidth : 0
}

function getBarsForEquipment(eqId: string): any[] {
  return bars.value.filter(b => b.equipmentId === eqId)
}

function barStyle(bar: any) {
  const start = new Date(bar.start)
  const end = new Date(bar.end)
  const startTime = start.toISOString().slice(0, 10)
  const left = getDayLeft(startTime)
  const width = Math.max((Math.floor((end.getTime() - start.getTime()) / 86400000) + 1) * dayWidth, dayWidth)
  return {
    left: left + 'px',
    width: width + 'px',
    top: '8px',
  }
}

function statusClass(status: string): string {
  const map: Record<string, string> = {
    CREATED: 'bar-created',
    IN_PROGRESS: 'bar-progress',
    COMPLETED: 'bar-completed',
    DELAYED: 'bar-delayed',
  }
  return map[status] || 'bar-created'
}

function statusTagType(status: string): string {
  const map: Record<string, string> = {
    CREATED: 'info',
    IN_PROGRESS: 'warning',
    COMPLETED: 'success',
    DELAYED: 'danger',
  }
  return map[status] || 'info'
}

function showBarDetail(bar: any) {
  selectedBar.value = bar
  barDialog.value = true
}

function formatTime(d: string): string {
  return d ? new Date(d).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-'
}

async function doShift() {
  if (!selectedBar.value) return
  shifting.value = true
  try {
    const resp = await api.post(`/scheduling/work-orders/${selectedBar.value.id}/shift`, {
      delayDays: shiftDays.value,
    })
    const data = resp.data
    ElMessageBox.alert(
      `✅ 顺延完成\n\n本工单：${data.shifted.workOrderNo} → ${new Date(data.shifted.newStart).toLocaleDateString()}\n后续顺延：${data.followerCount} 个工单\n\n${data.followers.map((f: any) => `  · ${f.workOrderNo} → ${new Date(f.newStart).toLocaleDateString()}`).join('\n')}`,
      '排程顺延',
      { type: 'success', confirmButtonText: '知道了' }
    )
    barDialog.value = false
    loadData()
  } catch {
    ElMessage.error('顺延失败')
  } finally {
    shifting.value = false
  }
}

function onEqCommand(cmd: string, eq: any) {
  if (cmd === 'fault') triggerFault(eq)
  else if (cmd === 'repair') repairEquipment(eq)
}

async function triggerFault(eq: any) {
  try {
    await ElMessageBox.confirm(
      `确认将设备「${eq.code} ${eq.name}」标记为故障停机？\n\n该设备上所有未开始的工单将自动取消，进行中的工单将暂停。`,
      '设备故障确认',
      { type: 'warning', confirmButtonText: '确认故障', cancelButtonText: '取消' }
    )
  } catch {
    return // 用户取消
  }
  try {
    const resp = await api.post(`/scheduling/equipment/${eq.id}/fault`, {
      reason: '设备故障停机',
    })
    const data = resp.data
    const lines: string[] = []
    lines.push(`设备：${data.equipment.code} ${data.equipment.name}（${data.equipment.oldStatus} → FAULT）`)
    lines.push(``)
    if (data.cancelledCount > 0) {
      lines.push(`已取消 ${data.cancelledCount} 个工单：`)
      lines.push(...data.cancelled.map((c: any) => `  · ${c.workOrderNo}`))
    } else {
      lines.push('无待取消的未开始工单')
    }
    if (data.pausedCount > 0) {
      lines.push(``)
      lines.push(`已暂停 ${data.pausedCount} 个进行中工单：`)
      lines.push(...data.paused.map((p: any) => `  · ${p.workOrderNo}`))
    }
    ElMessageBox.alert(lines.join('\n'), '设备故障处理完成', { type: 'warning', confirmButtonText: '知道了' })
    loadData()
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '设备故障处理失败')
  }
}

async function repairEquipment(eq: any) {
  try {
    await ElMessageBox.confirm(
      `确认将设备「${eq.code} ${eq.name}」修复为正常状态？`,
      '设备修复',
      { type: 'success', confirmButtonText: '确认修复', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    await api.post(`/scheduling/equipment/${eq.id}/repair`)
    ElMessage.success(`设备 ${eq.code} 已恢复为 ACTIVE`)
    loadData()
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '修复失败')
  }
}

async function openScheduleDialog() {
  // 拉取未排程的工单（CREATED/DISPATCHED 且无排程时间）
  try {
    const resp = await api.get('/production/work-orders', {
      params: { status: 'CREATED' },
    })
    const list = Array.isArray(resp.data) ? resp.data : (resp.data?.items || resp.data?.data || [])
    unscheduledWorkOrders.value = list.filter(
      (wo: any) => !wo.scheduledStart && !wo.equipmentId
    )
  } catch {
    unscheduledWorkOrders.value = []
  }
  newSchedule.value = { workOrderId: '', equipmentId: '', range: null }
  scheduleDialog.value = true
}

async function submitSchedule() {
  if (!newSchedule.value.workOrderId) {
    ElMessage.warning('请选择工单')
    return
  }
  if (!newSchedule.value.equipmentId) {
    ElMessage.warning('请选择设备')
    return
  }
  if (!newSchedule.value.range || newSchedule.value.range.length !== 2) {
    ElMessage.warning('请选择起止时间')
    return
  }
  submitting.value = true
  try {
    const [start, end] = newSchedule.value.range
    await saveSchedule(
      newSchedule.value.workOrderId,
      start.toISOString(),
      end.toISOString(),
      newSchedule.value.equipmentId
    )
    scheduleDialog.value = false
  } finally {
    submitting.value = false
  }
}

async function loadData() {
  if (!dateRange.value) return
  const [start, end] = dateRange.value
  try {
    const resp = await api.get('/scheduling/gantt', {
      params: {
        startDate: start.toISOString().slice(0, 10),
        endDate: end.toISOString().slice(0, 10),
      },
    })
    equipments.value = resp.data.equipments || []
    bars.value = resp.data.bars || []
  } catch (e) {
    // 后端未启动时静默
  }
}

async function saveSchedule(id: string, start: string, end: string, equipmentId?: string) {
  try {
    await api.put(`/scheduling/work-orders/${id}/schedule`, {
      scheduledStart: start,
      scheduledEnd: end,
      equipmentId,
    })
    ElMessage.success('排程已更新')
    loadData()
  } catch (err: any) {
    if (err?.response?.status === 409) {
      const conflicts = err.response.data?.conflicts || []
      const list = conflicts.map((c: any) =>
        `${c.workOrderNo}（${new Date(c.start).toLocaleDateString()} - ${new Date(c.end).toLocaleDateString()}）`
      ).join('\n')
      ElMessageBox.alert(
        `⚠️ ${err.response.data?.message || '排程冲突'}\n\n冲突工单：\n${list}\n\n请更换设备或调整时间段。`,
        '排程冲突',
        { type: 'warning', confirmButtonText: '知道了' }
      )
    } else {
      ElMessage.error('排程更新失败')
    }
  }
}

onUnmounted(() => {
  document.removeEventListener('mousemove', onDrag)
  document.removeEventListener('mouseup', endDrag)
})

onMounted(() => {
  // 默认显示未来7天
  const today = new Date()
  const nextWeek = new Date(Date.now() + 7 * 24 * 3600 * 1000)
  dateRange.value = [today, nextWeek]
  loadData()
})
</script>

<style scoped>
.gantt-page { padding: 0; }
.card-header { display: flex; justify-content: space-between; align-items: center; }
.no-data { padding: 40px; }
.gantt-container { overflow-x: auto; }
.gantt-header, .gantt-row { display: flex; border-bottom: 1px solid #e4e7ed; }
.gantt-header { font-weight: bold; background: #f5f7fa; }
.equipment-col { width: 140px; flex-shrink: 0; padding: 8px; border-right: 1px solid #e4e7ed; position: relative; }
.eq-head { display: flex; align-items: center; gap: 6px; }
.eq-name { font-weight: bold; font-size: 13px; }
.eq-desc { font-size: 11px; color: #999; margin-top: 2px; }
.eq-actions { position: absolute; top: 6px; right: 6px; opacity: 0; transition: opacity 0.15s; }
.equipment-col:hover .eq-actions { opacity: 1; }
.eq-more { cursor: pointer; font-size: 16px; color: #909399; padding: 0 4px; line-height: 1; border-radius: 3px; }
.eq-more:hover { background: #f0f0f0; color: #333; }
.row-fault { background: #fef0f0; }
.row-fault .equipment-col { background: #fde2e2; }
.timeline-col { position: relative; min-height: 50px; }
.timeline-cell { display: inline-block; text-align: center; font-size: 11px; color: #666; padding: 4px 0; border-right: 1px solid #ebeef5; }
.timeline-background { position: relative; height: 100%; }
.timeline-grid { position: absolute; top: 0; bottom: 0; border-right: 1px solid #f0f0f0; }
.gantt-bar {
  position: absolute;
  height: 34px;
  border-radius: 4px;
  display: flex;
  align-items: center;
  padding: 0 8px;
  font-size: 11px;
  color: #fff;
  cursor: grab;
  overflow: hidden;
  white-space: nowrap;
  transition: opacity 0.2s;
  user-select: none;
}
.gantt-bar:active { cursor: grabbing; }
.gantt-bar.dragging { opacity: 0.7; box-shadow: 0 2px 8px rgba(0,0,0,0.3); }
.bar-created { background: #909399; }
.bar-progress { background: #e6a23c; }
.bar-completed { background: #67c23a; }
.bar-delayed { background: #f56c6c; }
</style>
