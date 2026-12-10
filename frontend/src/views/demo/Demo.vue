<template>
  <div class="demo-container">
    <!-- 标题区域 -->
    <div class="header">
      <div class="logo">✈️</div>
      <div class="title">
        <h1>AeroMachiningOS</h1>
        <p>航空高精密机加工管理系统</p>
      </div>
      <div class="demo-badge">DEMO</div>
    </div>

    <!-- 进度条 -->
    <div class="progress-bar-container">
      <div class="progress-bar" :style="{ width: progressPercent + '%' }"></div>
      <div class="progress-markers">
        <span v-for="i in steps.length" :key="i" :class="{ active: currentStep >= i-1 }">{{ i }}</span>
      </div>
    </div>

    <!-- 控制面板 -->
    <div class="controls">
      <button @click="playDemo" :disabled="isPlaying" class="btn btn-primary">
        ▶️ 播放演示
      </button>
      <button @click="pauseDemo" :disabled="!isPlaying" class="btn btn-secondary">
        ⏸️ 暂停
      </button>
      <button @click="resetDemo" class="btn btn-danger">
        🔄 重置
      </button>
      <span class="progress">{{ currentStep + 1 }} / {{ steps.length }}</span>
      <select v-model="playSpeed" class="speed-select">
        <option :value="2000">0.5x 慢速</option>
        <option :value="3000">1x 正常</option>
        <option :value="1500">2x 快速</option>
      </select>
    </div>

    <!-- 流程可视化区域 -->
    <div class="flow-container">
      <!-- 流程节点 -->
      <div class="flow-nodes">
        <div 
          v-for="(step, index) in steps" 
          :key="step.id"
          :class="['flow-node', { 
            active: currentStep === index,
            completed: index < currentStep,
            pending: index > currentStep
          }]"
          @click="jumpToStep(index)"
        >
          <div class="node-icon">{{ step.icon }}</div>
          <div class="node-label">{{ step.label }}</div>
          <div class="node-status">
            <span v-if="index < currentStep" class="status-dot completed">✓</span>
            <span v-else-if="index === currentStep" class="status-dot active">●</span>
            <span v-else class="status-dot pending">○</span>
          </div>
          <div v-if="currentStep === index" class="node-highlight"></div>
        </div>
      </div>

      <!-- 流程连线 -->
      <div class="flow-lines">
        <div 
          v-for="(step, index) in steps.slice(0, -1)" 
          :key="'line-' + step.id"
          :class="['flow-line', { active: currentStep > index }]"
        >
          <div class="arrow">→</div>
        </div>
      </div>
    </div>

    <!-- 数据详情卡片 -->
    <div class="content-area">
      <div class="info-card" :class="{ fadeIn: showCard }">
        <div class="card-header">
          <span class="card-icon">{{ steps[currentStep]?.icon }}</span>
          <div class="card-title">
            <h3>{{ steps[currentStep]?.title }}</h3>
            <span class="step-badge">步骤 {{ currentStep + 1 }}</span>
          </div>
        </div>
        <div class="card-content">
          <p class="description">{{ steps[currentStep]?.description }}</p>
          <div class="data-grid">
            <div v-for="(item, key) in steps[currentStep]?.data" :key="key" class="data-item">
              <span class="data-label">{{ item.label }}</span>
              <span class="data-value">{{ item.value }}</span>
            </div>
          </div>
        </div>
        <div class="card-footer">
          <div class="footer-info">
            <span class="progress-text">流程进度: {{ progressPercent }}%</span>
            <span class="nav-buttons">
              <button @click="prevStep" :disabled="currentStep === 0" class="nav-btn">← 上一步</button>
              <button @click="nextStep" :disabled="currentStep === steps.length - 1" class="nav-btn">下一步 →</button>
            </span>
          </div>
        </div>
      </div>

      <!-- 统计面板 -->
      <div class="stats-panel">
        <h4>📊 实时统计</h4>
        <div class="stat-item" v-for="(stat, key) in stats" :key="key">
          <div class="stat-icon">{{ stat.icon }}</div>
          <div class="stat-content">
            <div class="stat-value" :class="{ highlight: stat.highlight }">
              <span class="counter" :data-target="stat.value">{{ animateNumber(stat.value, key) }}</span>
            </div>
            <div class="stat-label">{{ stat.label }}</div>
          </div>
          <div class="stat-trend" v-if="stat.trend">
            <span :class="stat.trend > 0 ? 'up' : 'down'">
              {{ stat.trend > 0 ? '↑' : '↓' }} {{ Math.abs(stat.trend) }}%
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- 业务流程图 -->
    <div class="diagram-section">
      <h3>📊 业务流程图</h3>
      <div class="diagram">
        <svg viewBox="0 0 800 200" class="flow-svg">
          <!-- 流程框 -->
          <rect v-for="(step, i) in steps" :key="i" 
            :x="60 + i * 100" y="60" width="80" height="60" 
            :fill="currentStep >= i ? '#4CAF50' : '#e0e0e0'"
            rx="8" class="flow-rect"
            :class="{ pulse: currentStep === i }"
          />
          <!-- 箭头 -->
          <path v-for="i in steps.length - 1" :key="'arrow-'+i"
            :d="`M ${140 + i * 100} 90 L ${160 + i * 100} 90`"
            stroke="currentStep > i ? '#4CAF50' : '#ccc'"
            stroke-width="3" marker-end="url(#arrowhead)"
          />
          <!-- 标签 -->
          <text v-for="(step, i) in steps" :key="'text-'+i"
            :x="100 + i * 100" y="97" text-anchor="middle"
            fill="white" font-size="12" font-weight="bold"
          >{{ step.short }}</text>
          <!-- 箭头标记 -->
          <defs>
            <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
              <polygon points="0 0, 10 3.5, 0 7" :fill="currentStep > i ? '#4CAF50' : '#ccc'" />
            </marker>
          </defs>
        </svg>
      </div>
    </div>

    <!-- 功能特性展示 -->
    <div class="features-section">
      <h3>✨ 系统特性</h3>
      <div class="features-grid">
        <div class="feature-card" v-for="feature in features" :key="feature.title">
          <div class="feature-icon">{{ feature.icon }}</div>
          <h4>{{ feature.title }}</h4>
          <p>{{ feature.description }}</p>
        </div>
      </div>
    </div>

    <!-- 动态时间线 -->
    <div class="timeline-section">
      <h3>⏱️ 流程时间线</h3>
      <div class="timeline">
        <div 
          v-for="(step, index) in steps" 
          :key="step.id"
          :class="['timeline-item', { active: currentStep === index, completed: index < currentStep }]"
        >
          <div class="timeline-marker">
            <span class="marker-icon">{{ step.icon }}</span>
          </div>
          <div class="timeline-content">
            <div class="timeline-title">{{ step.label }}</div>
            <div class="timeline-time">{{ formatTime(index) }}</div>
          </div>
          <div v-if="index < currentStep" class="timeline-check">✓</div>
        </div>
      </div>
    </div>

    <!-- 页脚 -->
    <div class="footer">
      <p>✈️ AeroMachiningOS - 航空高精密机加工管理系统</p>
      <p class="footer-links">
        <a href="/login">🔐 登录系统</a> | 
        <a href="/">🏠 返回首页</a>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
// @ts-nocheck
import { ref, reactive, computed } from 'vue'

const isPlaying = ref(false)
const currentStep = ref(0)
const showCard = ref(true)
const playSpeed = ref(3000)
let playInterval = null
let animationFrame = null

const progressPercent = computed(() => {
  return ((currentStep.value + 1) / steps.length) * 100
})

const stats = reactive({
  customers: { icon: '👥', label: '客户数', value: 1, highlight: true, trend: 15, animated: false },
  orders: { icon: '📦', label: '订单数', value: 1, highlight: true, trend: 23, animated: false },
  workOrders: { icon: '🔧', label: '工单数', value: 2, highlight: false, trend: 8, animated: false },
  completed: { icon: '✅', label: '已完成', value: 2, highlight: true, trend: 100, animated: false }
})

const updateStats = (stepIndex) => {
  switch(stepIndex) {
    case 0:
      stats.customers.value = 1
      stats.customers.animated = true
      break
    case 1:
      stats.orders.value = 1
      stats.orders.animated = true
      break
    case 2:
      stats.workOrders.value = 1
      break
    case 3:
      stats.workOrders.value = 2
      stats.workOrders.animated = true
      break
    case 4:
      stats.completed.value = 1
      break
    case 5:
      stats.completed.value = 2
      stats.completed.animated = true
      break
    case 6:
      stats.completed.value = 3
      break
    case 7:
      stats.completed.value = 4
      break
  }
}

const features = [
  {
    icon: '🔄',
    title: '流程自动化',
    description: '从订单到发货的全流程自动化管理'
  },
  {
    icon: '📊',
    title: '实时监控',
    description: '生产进度实时追踪与监控'
  },
  {
    icon: '✅',
    title: '质量管控',
    description: '严格的质量检验与追溯体系'
  },
  {
    icon: '📈',
    title: '数据分析',
    description: '全面的数据分析与报表功能'
  },
  {
    icon: '🔒',
    title: '安全可靠',
    description: '企业级安全认证与权限管理'
  },
  {
    icon: '📱',
    title: '移动访问',
    description: '支持多终端访问，随时随地办公'
  }
]

const steps = [
  {
    id: 1,
    icon: '👥',
    label: '客户管理',
    short: '客户',
    title: '客户管理',
    description: '创建并管理航空零部件客户信息，维护客户档案和联系方式，支持客户分类和信用等级管理。',
    data: {
      code: { label: '客户编码', value: 'CUST-DEMO-001' },
      name: { label: '客户名称', value: '波音航空零部件有限公司' },
      contact: { label: '联系人', value: '王经理' },
      phone: { label: '联系电话', value: '13812345678' }
    }
  },
  {
    id: 2,
    icon: '📋',
    label: '销售订单',
    short: '订单',
    title: '销售订单创建',
    description: '根据客户需求创建销售订单，记录产品、数量、金额等关键信息，支持订单审核流程。',
    data: {
      orderNo: { label: '订单编号', value: 'CUST-DEMO-001-26-0003' },
      customerPo: { label: '客户PO号', value: 'PO-BOEING-2024-DEMO' },
      quantity: { label: '数量', value: '100 件' },
      amount: { label: '订单金额', value: '¥ 350,000' }
    }
  },
  {
    id: 3,
    icon: '🏭',
    label: '生产订单',
    short: '生产',
    title: '生产计划编制',
    description: '根据销售订单生成生产订单，安排生产计划和产能分配，支持MRP物料需求计算。',
    data: {
      productionNo: { label: '生产订单号', value: 'CUST-DEMO-001-26-0003-PR-01' },
      plannedQty: { label: '计划数量', value: '100 件' },
      startDate: { label: '计划开始', value: '2026-06-01' },
      endDate: { label: '计划完成', value: '2026-06-30' }
    }
  },
  {
    id: 4,
    icon: '🔧',
    label: '工单管理',
    short: '工单',
    title: '工单创建与派工',
    description: '将生产订单分解为多个工序工单，分配设备和操作人员，支持产能负载均衡。',
    data: {
      workOrder1: { label: '工单1', value: 'OP01 - 粗加工' },
      workOrder2: { label: '工单2', value: 'OP02 - 精加工' },
      status: { label: '状态', value: '已完成' },
      operator: { label: '操作人员', value: 'EMP-001, EMP-002' }
    }
  },
  {
    id: 5,
    icon: '📈',
    label: '生产报工',
    short: '报工',
    title: '生产报工记录',
    description: '记录每道工序的实际产出，包括良品数量和不良品数量，实时更新生产进度。',
    data: {
      goodQty: { label: '良品数量', value: '98 件' },
      defectQty: { label: '不良数量', value: '2 件' },
      rate: { label: '良品率', value: '98%' },
      remarks: { label: '备注', value: '2件因尺寸偏差报废' }
    }
  },
  {
    id: 6,
    icon: '✅',
    label: '质量检验',
    short: '检验',
    title: '质量检验',
    description: '对成品进行严格的质量检验，确保符合航空标准要求，支持多种检验类型。',
    data: {
      inspectionNo: { label: '检验单号', value: 'INS-20260525-0001' },
      type: { label: '检验类型', value: '最终检验' },
      result: { label: '检验结果', value: '合格' },
      inspector: { label: '检验员', value: 'INSP-001' }
    }
  },
  {
    id: 7,
    icon: '📦',
    label: '发货管理',
    short: '发货',
    title: '发货管理',
    description: '安排物流发货，跟踪货物运输状态，生成发货通知单和装箱单。',
    data: {
      shipmentNo: { label: '发货单号', value: 'SHP-20260525-001' },
      tracking: { label: '运单号', value: 'SF1234567890' },
      logistics: { label: '物流公司', value: '顺丰速运' },
      status: { label: '状态', value: '已发货' }
    }
  },
  {
    id: 8,
    icon: '💰',
    label: '发票管理',
    short: '开票',
    title: '发票管理',
    description: '生成销售发票，支持增值税专用发票和普通发票，完成财务结算流程。',
    data: {
      invoiceNo: { label: '发票号', value: 'INV-202605-001' },
      amount: { label: '金额', value: '¥ 395,500' },
      tax: { label: '税额', value: '¥ 45,500' },
      status: { label: '状态', value: '已开具' }
    }
  }
]

const displayedNumbers = reactive({})

const animateNumber = (target, key) => {
  if (!displayedNumbers[key]) {
    displayedNumbers[key] = 0
  }
  const current = displayedNumbers[key]
  const increment = target / 20
  if (current < target) {
    displayedNumbers[key] = Math.min(Math.ceil(current + increment), target)
    requestAnimationFrame(() => animateNumber(target, key))
  }
  return displayedNumbers[key]
}

const resetNumbers = () => {
  Object.keys(displayedNumbers).forEach(key => {
    displayedNumbers[key] = 0
  })
}

const playDemo = () => {
  isPlaying.value = true
  if (playInterval) clearInterval(playInterval)
  playInterval = setInterval(() => {
    if (currentStep.value < steps.length - 1) {
      currentStep.value++
      updateStats(currentStep.value)
      showCard.value = false
      setTimeout(() => { showCard.value = true }, 100)
    } else {
      pauseDemo()
    }
  }, playSpeed.value)
}

const pauseDemo = () => {
  isPlaying.value = false
  if (playInterval) {
    clearInterval(playInterval)
    playInterval = null
  }
}

const resetDemo = () => {
  pauseDemo()
  currentStep.value = 0
  showCard.value = true
  resetNumbers()
}

const jumpToStep = (index) => {
  pauseDemo()
  currentStep.value = index
  updateStats(index)
  showCard.value = false
  setTimeout(() => { showCard.value = true }, 100)
}

const prevStep = () => {
  if (currentStep.value > 0) {
    currentStep.value--
    updateStats(currentStep.value)
    showCard.value = false
    setTimeout(() => { showCard.value = true }, 100)
  }
}

const nextStep = () => {
  if (currentStep.value < steps.length - 1) {
    currentStep.value++
    updateStats(currentStep.value)
    showCard.value = false
    setTimeout(() => { showCard.value = true }, 100)
  }
}

const formatTime = (index) => {
  const baseDate = new Date('2026-06-01')
  const dates = [
    '06-01 09:00',
    '06-02 14:30',
    '06-05 10:00',
    '06-10 16:00',
    '06-15 11:30',
    '06-20 09:00',
    '06-25 14:00',
    '06-30 10:30'
  ]
  return dates[index] || ''
}
</script>

<style scoped>
.demo-container {
  min-height: 100vh;
  background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
  padding: 20px;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
}

.header {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
  margin-bottom: 30px;
  color: white;
  position: relative;
}

.logo {
  font-size: 48px;
  animation: float 3s ease-in-out infinite;
}

@keyframes float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-10px); }
}

.title h1 {
  font-size: 36px;
  margin: 0;
  background: linear-gradient(90deg, #4CAF50, #8BC34A);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.title p {
  margin: 5px 0 0 0;
  color: #aaa;
}

.demo-badge {
  background: linear-gradient(135deg, #FF6B6B, #FF8E53);
  padding: 8px 16px;
  border-radius: 20px;
  font-size: 14px;
  font-weight: bold;
  color: white;
  position: absolute;
  right: 20px;
  animation: pulse 2s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.05); }
}

.progress-bar-container {
  max-width: 800px;
  margin: 0 auto 30px auto;
  position: relative;
}

.progress-bar {
  height: 8px;
  background: linear-gradient(90deg, #4CAF50, #8BC34A);
  border-radius: 4px;
  transition: width 0.5s ease;
}

.progress-markers {
  display: flex;
  justify-content: space-between;
  margin-top: 8px;
  padding: 0 4px;
}

.progress-markers span {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #444;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #888;
  font-size: 12px;
  transition: all 0.3s ease;
}

.progress-markers span.active {
  background: #4CAF50;
  color: white;
  box-shadow: 0 0 10px rgba(76, 175, 80, 0.5);
}

.controls {
  display: flex;
  justify-content: center;
  gap: 15px;
  align-items: center;
  margin-bottom: 30px;
}

.btn {
  padding: 12px 24px;
  border: none;
  border-radius: 8px;
  font-size: 16px;
  cursor: pointer;
  transition: all 0.3s ease;
}

.btn-primary {
  background: linear-gradient(135deg, #4CAF50, #8BC34A);
  color: white;
}

.btn-primary:hover:not(:disabled) {
  transform: scale(1.05);
  box-shadow: 0 4px 15px rgba(76, 175, 80, 0.4);
}

.btn-secondary {
  background: #607D8B;
  color: white;
}

.btn-secondary:hover:not(:disabled) {
  background: #78909C;
}

.btn-danger {
  background: #E53935;
  color: white;
}

.btn-danger:hover {
  background: #EF5350;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.progress {
  color: white;
  font-size: 18px;
  font-weight: bold;
  background: rgba(255, 255, 255, 0.1);
  padding: 12px 24px;
  border-radius: 8px;
}

.speed-select {
  padding: 12px 16px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.1);
  color: white;
  border: 1px solid rgba(255, 255, 255, 0.2);
  font-size: 14px;
}

.speed-select option {
  background: #1a1a2e;
  color: white;
}

.flow-container {
  position: relative;
  margin: 40px 0;
}

.flow-nodes {
  display: flex;
  justify-content: center;
  gap: 30px;
  position: relative;
  z-index: 2;
  flex-wrap: wrap;
}

.flow-node {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 20px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 12px;
  min-width: 80px;
  transition: all 0.5s ease;
  position: relative;
  cursor: pointer;
}

.flow-node:hover {
  transform: scale(1.05);
}

.flow-node.completed {
  background: rgba(76, 175, 80, 0.3);
  border: 2px solid #4CAF50;
}

.flow-node.active {
  background: linear-gradient(135deg, #4CAF50, #8BC34A);
  transform: scale(1.1);
  box-shadow: 0 0 30px rgba(76, 175, 80, 0.6);
}

.flow-node.pending {
  opacity: 0.5;
}

.node-icon {
  font-size: 32px;
  margin-bottom: 8px;
}

.node-label {
  color: white;
  font-size: 14px;
  text-align: center;
}

.node-status {
  margin-top: 8px;
}

.status-dot {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
}

.status-dot.completed {
  background: #4CAF50;
  color: white;
}

.status-dot.active {
  background: #FFD700;
  animation: blink 1s ease-in-out infinite;
}

@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.status-dot.pending {
  background: #666;
  color: #888;
}

.node-highlight {
  position: absolute;
  top: -5px;
  left: -5px;
  right: -5px;
  bottom: -5px;
  border: 3px solid #FFD700;
  border-radius: 15px;
  animation: pulse-border 1s ease-in-out infinite;
}

@keyframes pulse-border {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.flow-lines {
  position: absolute;
  top: 40px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 110px;
  z-index: 1;
}

.flow-line {
  width: 80px;
  height: 4px;
  background: #444;
  border-radius: 2px;
  transition: all 0.5s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.flow-line.active {
  background: linear-gradient(90deg, #4CAF50, #8BC34A);
}

.flow-line .arrow {
  color: #666;
  font-size: 16px;
}

.flow-line.active .arrow {
  color: #8BC34A;
}

.content-area {
  display: grid;
  grid-template-columns: 1fr 320px;
  gap: 20px;
  max-width: 1200px;
  margin: 0 auto;
}

.info-card {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 16px;
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  overflow: hidden;
  transition: all 0.5s ease;
}

.info-card.fadeIn {
  animation: fadeIn 0.5s ease;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(20px); }
  to { opacity: 1; transform: translateY(0); }
}

.card-header {
  display: flex;
  align-items: center;
  gap: 15px;
  padding: 20px;
  background: linear-gradient(135deg, rgba(76, 175, 80, 0.2), transparent);
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.card-icon {
  font-size: 36px;
}

.card-title {
  flex: 1;
}

.card-title h3 {
  color: white;
  margin: 0;
  font-size: 20px;
}

.step-badge {
  background: rgba(76, 175, 80, 0.2);
  padding: 4px 12px;
  border-radius: 10px;
  font-size: 12px;
  color: #8BC34A;
}

.card-content {
  padding: 20px;
}

.description {
  color: #aaa;
  margin-bottom: 20px;
  line-height: 1.6;
}

.data-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 15px;
}

.data-item {
  background: rgba(255, 255, 255, 0.05);
  padding: 12px;
  border-radius: 8px;
  transition: all 0.3s ease;
}

.data-item:hover {
  background: rgba(255, 255, 255, 0.1);
}

.data-label {
  display: block;
  color: #888;
  font-size: 12px;
  margin-bottom: 5px;
}

.data-value {
  display: block;
  color: white;
  font-size: 16px;
  font-weight: bold;
}

.card-footer {
  padding: 15px 20px;
  background: rgba(0, 0, 0, 0.2);
}

.footer-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.progress-text {
  color: #8BC34A;
  font-weight: bold;
}

.nav-buttons {
  display: flex;
  gap: 10px;
}

.nav-btn {
  padding: 8px 16px;
  background: rgba(255, 255, 255, 0.1);
  border: none;
  border-radius: 6px;
  color: white;
  cursor: pointer;
  transition: all 0.3s ease;
}

.nav-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.2);
}

.nav-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.stats-panel {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.stats-panel h4 {
  color: white;
  margin: 0;
  padding: 10px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.stat-item {
  display: flex;
  align-items: center;
  gap: 15px;
  background: rgba(255, 255, 255, 0.05);
  padding: 15px;
  border-radius: 12px;
  transition: all 0.3s ease;
}

.stat-item:hover {
  background: rgba(255, 255, 255, 0.1);
  transform: translateX(5px);
}

.stat-icon {
  font-size: 28px;
}

.stat-content {
  flex: 1;
}

.stat-value {
  color: #4CAF50;
  font-size: 24px;
  font-weight: bold;
}

.stat-value.highlight {
  color: #FFD700;
}

.stat-label {
  color: #888;
  font-size: 12px;
}

.stat-trend {
  font-size: 12px;
}

.stat-trend .up {
  color: #4CAF50;
}

.stat-trend .down {
  color: #E53935;
}

.diagram-section {
  max-width: 900px;
  margin: 40px auto;
  text-align: center;
}

.diagram-section h3 {
  color: white;
  margin-bottom: 20px;
}

.diagram {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 16px;
  padding: 20px;
}

.flow-svg {
  width: 100%;
  max-width: 800px;
  height: auto;
}

.flow-rect {
  transition: all 0.5s ease;
}

.flow-rect.pulse {
  animation: pulse-rect 1s ease-in-out infinite;
}

@keyframes pulse-rect {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.7; }
}

.features-section {
  max-width: 1200px;
  margin: 40px auto;
}

.features-section h3 {
  color: white;
  text-align: center;
  margin-bottom: 30px;
}

.features-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 20px;
}

.feature-card {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 12px;
  padding: 20px;
  text-align: center;
  transition: all 0.3s ease;
}

.feature-card:hover {
  background: rgba(255, 255, 255, 0.1);
  transform: translateY(-5px);
}

.feature-icon {
  font-size: 40px;
  margin-bottom: 10px;
}

.feature-card h4 {
  color: white;
  margin: 0 0 10px 0;
}

.feature-card p {
  color: #888;
  margin: 0;
  font-size: 14px;
}

.footer {
  text-align: center;
  margin-top: 40px;
  color: #666;
}

.footer-links {
  margin-top: 10px;
}

.footer-links a {
  color: #4CAF50;
  text-decoration: none;
  margin: 0 10px;
}

.footer-links a:hover {
  text-decoration: underline;
}

.timeline-section {
  max-width: 800px;
  margin: 40px auto;
}

.timeline-section h3 {
  color: white;
  text-align: center;
  margin-bottom: 20px;
}

.timeline {
  position: relative;
  padding-left: 40px;
}

.timeline::before {
  content: '';
  position: absolute;
  left: 15px;
  top: 0;
  bottom: 0;
  width: 3px;
  background: linear-gradient(180deg, #4CAF50, #8BC34A);
  border-radius: 2px;
}

.timeline-item {
  position: relative;
  margin-bottom: 20px;
  opacity: 0.5;
  transition: all 0.5s ease;
}

.timeline-item.completed {
  opacity: 1;
}

.timeline-item.active {
  opacity: 1;
  transform: translateX(10px);
}

.timeline-marker {
  position: absolute;
  left: -35px;
  top: 50%;
  transform: translateY(-50%);
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.1);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.5s ease;
}

.timeline-item.completed .timeline-marker {
  background: rgba(76, 175, 80, 0.3);
}

.timeline-item.active .timeline-marker {
  background: linear-gradient(135deg, #4CAF50, #8BC34A);
  box-shadow: 0 0 20px rgba(76, 175, 80, 0.5);
}

.marker-icon {
  font-size: 18px;
}

.timeline-content {
  background: rgba(255, 255, 255, 0.05);
  padding: 15px 20px;
  border-radius: 10px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  transition: all 0.5s ease;
}

.timeline-item.active .timeline-content {
  background: rgba(76, 175, 80, 0.1);
  border: 1px solid rgba(76, 175, 80, 0.3);
}

.timeline-title {
  color: white;
  font-weight: bold;
}

.timeline-time {
  color: #8BC34A;
  font-size: 14px;
}

.timeline-check {
  position: absolute;
  right: 15px;
  top: 50%;
  transform: translateY(-50%);
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #4CAF50;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  animation: checkAppear 0.5s ease;
}

@keyframes checkAppear {
  from { transform: translateY(-50%) scale(0); }
  to { transform: translateY(-50%) scale(1); }
}

@media (max-width: 768px) {
  .content-area {
    grid-template-columns: 1fr;
  }
  
  .flow-nodes {
    flex-wrap: wrap;
  }
  
  .flow-lines {
    display: none;
  }
  
  .title h1 {
    font-size: 24px;
  }
  
  .demo-badge {
    display: none;
  }
  
  .controls {
    flex-wrap: wrap;
  }
  
  .data-grid {
    grid-template-columns: 1fr;
  }
  
  .timeline {
    padding-left: 30px;
  }
  
  .timeline::before {
    left: 10px;
  }
  
  .timeline-marker {
    left: -28px;
    width: 32px;
    height: 32px;
  }
  
  .marker-icon {
    font-size: 14px;
  }
  
  .timeline-content {
    padding: 12px 15px;
  }
  
  .timeline-time {
    font-size: 12px;
  }
  
  .timeline-check {
    right: 10px;
    width: 20px;
    height: 20px;
    font-size: 12px;
  }
}
</style>
