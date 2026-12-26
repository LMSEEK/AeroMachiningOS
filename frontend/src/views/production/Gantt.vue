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
        >
          <div class="equipment-col">
            <div class="eq-name">{{ eq.code }}</div>
            <div class="eq-desc">{{ eq.name }}</div>
            <el-button size="small" type="danger" plain style="margin-top: 4px; font-size: 11px; padding: 2px 8px;" @click="triggerFault(eq)">
              ⚠️ 设备故障
            </el-button>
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
.equipment-col { width: 120px; flex-shrink: 0; padding: 8px; border-right: 1px solid #e4e7ed; }
.eq-name { font-weight: bold; font-size: 13px; }
.eq-desc { font-size: 11px; color: #999; }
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
