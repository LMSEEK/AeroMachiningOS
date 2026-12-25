<template>
  <div class="mrp">
    <el-card>
      <template #header>
        <div class="card-header">
          <div>
            <span class="title">MRP 物料需求运算</span>
            <span class="subtitle">多级 BOM 展开 · 提前期倒排 · 净需求计算</span>
          </div>
          <div class="header-actions">
            <el-button :icon="TrendCharts" type="primary" :loading="running" @click="runFull">运行完整 MRP</el-button>
            <el-button :icon="Refresh" @click="runFull">刷新</el-button>
          </div>
        </div>
      </template>

      <el-empty v-if="!result" description="尚未运行 MRP，点击右上角「运行完整 MRP」开始运算" />

      <template v-else>
        <el-row :gutter="16" class="stats">
          <el-col :span="6">
            <el-card shadow="never" class="stat-card">
              <div class="stat-label">参与运算销售订单</div>
              <div class="stat-value">{{ result.totalSalesOrders }}</div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card shadow="never" class="stat-card">
              <div class="stat-label">BOM 展开节点</div>
              <div class="stat-value">{{ result.totalBomNodes }}</div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card shadow="never" class="stat-card">
              <div class="stat-label">缺料物料数</div>
              <div class="stat-value warning">{{ result.totalShortages }}</div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card shadow="never" class="stat-card">
              <div class="stat-label">总缺料数量</div>
              <div class="stat-value danger">{{ result.totalShortageQty }}</div>
            </el-card>
          </el-col>
        </el-row>

        <div class="run-info">
          运算时间：{{ formatTime(result.runAt) }} · 基准日期：{{ result.asOfDate }} ·
          原材料需求 {{ result.totalRawMaterials }} 项 · 子装配件需求 {{ result.totalSubAssemblies }} 项
        </div>

        <el-tabs v-model="activeTab">
          <el-tab-pane :label="`采购需求 (${result.purchaseRequirements.length})`" name="purchase">
            <div class="table-toolbar">
              <el-button
                type="primary"
                size="small"
                :disabled="!selectedRequirements.length"
                @click="openPoDialog"
              >
                生成采购订单（已选 {{ selectedRequirements.length }} 项）
              </el-button>
              <el-button
                type="success"
                size="small"
                :loading="batchGenerating"
                :disabled="!actualShortageCount"
                @click="batchGeneratePO"
              >
                一键生成全部（{{ actualShortageCount }} 项缺料）
              </el-button>
            </div>
            <el-table
              ref="purchaseTableRef"
              :data="result.purchaseRequirements"
              v-loading="running"
              max-height="520"
              @selection-change="onRequirementSelect"
            >
              <el-table-column type="selection" width="48" />
              <el-table-column prop="materialCode" label="物料编码" width="130" />
              <el-table-column prop="materialName" label="物料名称" min-width="140" />
              <el-table-column prop="totalDemand" label="毛需求" width="100" />
              <el-table-column prop="onHand" label="现库存" width="90" />
              <el-table-column prop="onOrder" label="在途" width="90" />
              <el-table-column prop="safetyStock" label="安全库存" width="100" />
              <el-table-column prop="shortage" label="净缺料" width="100">
                <template #default="{ row }">
                  <span class="danger">{{ row.shortage }}</span>
                </template>
              </el-table-column>
              <el-table-column prop="suggestedOrderQty" label="建议下单量" width="110" />
              <el-table-column prop="leadTimeDays" label="采购提前期" width="110">
                <template #default="{ row }">{{ row.leadTimeDays }} 天</template>
              </el-table-column>
              <el-table-column prop="earliestNeedDate" label="最早需求日" width="120" />
              <el-table-column prop="suggestedOrderDate" label="建议下单日" width="120" />
              <el-table-column label="紧急度" width="100">
                <template #default="{ row }">
                  <el-tag :type="urgencyType(row.urgency)" effect="dark">{{ urgencyLabel(row.urgency) }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column label="需求来源" min-width="180">
                <template #default="{ row }">
                  <span v-if="!row.requiredBy?.length">-</span>
                  <span v-else>
                    {{ row.requiredBy.map((r: any) => `${r.salesOrderNo || '模拟'} / ${r.rootProductCode}`).join('、') }}
                  </span>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane :label="`计划生产订单 (${result.plannedProductionOrders.length})`" name="production">
            <el-table :data="result.plannedProductionOrders" v-loading="running" max-height="520">
              <el-table-column prop="productCode" label="产品编码" width="130" />
              <el-table-column prop="productName" label="产品名称" min-width="150" />
              <el-table-column prop="level" label="层级" width="80" />
              <el-table-column prop="grossQty" label="毛需求" width="100" />
              <el-table-column prop="inMakeQty" label="在制" width="90" />
              <el-table-column prop="netQty" label="净需求" width="100">
                <template #default="{ row }">
                  <span class="warning">{{ row.netQty }}</span>
                </template>
              </el-table-column>
              <el-table-column prop="makeLeadTimeDays" label="制造提前期" width="110">
                <template #default="{ row }">{{ row.makeLeadTimeDays }} 天</template>
              </el-table-column>
              <el-table-column prop="needDate" label="需求日" width="120" />
              <el-table-column prop="suggestedStartDate" label="建议开工日" width="120" />
              <el-table-column label="上级产品" min-width="150">
                <template #default="{ row }">{{ row.parents?.join('、') || '-' }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane :label="`BOM 展开明细 (${result.explosionTree.length})`" name="tree">
            <el-table :data="result.explosionTree" v-loading="running" max-height="520">
              <el-table-column prop="level" label="层级" width="70" />
              <el-table-column prop="code" label="子件编码" width="130" />
              <el-table-column prop="name" label="子件名称" min-width="140" />
              <el-table-column label="类型" width="110">
                <template #default="{ row }">
                  <el-tag :type="row.componentType === 'SUB_ASSEMBLY' ? 'warning' : 'info'" size="small">
                    {{ row.componentType === 'SUB_ASSEMBLY' ? '子装配件' : '原材料' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="parentProductCode" label="父件" width="130" />
              <el-table-column prop="bomQtyPer" label="单位用量" width="100" />
              <el-table-column prop="scrapRate" label="损耗率" width="90">
                <template #default="{ row }">{{ ((row.scrapRate || 0) * 100).toFixed(2) }}%</template>
              </el-table-column>
              <el-table-column prop="grossQty" label="毛需求" width="100" />
              <el-table-column prop="needDate" label="需求日" width="120" />
              <el-table-column prop="actionDate" label="建议行动日" width="120" />
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </template>
    </el-card>

    <el-card class="explode-card">
      <template #header>
        <div class="card-header">
          <span>接单前试算（单产品 BOM 展开）</span>
          <el-button size="small" :icon="Cpu" @click="explodeVisible = true">开始试算</el-button>
        </div>
      </template>
      <el-empty v-if="!explodeResult" description="选择产品与数量，模拟接单后的物料需求与交期" :image-size="60" />
      <template v-else>
        <div class="run-info">
          {{ explodeResult.rootProduct.code }} {{ explodeResult.rootProduct.name }} × {{ explodeResult.rootProduct.quantity }}，
          需求日 {{ explodeResult.rootProduct.needDate }}，建议开工日 {{ explodeResult.rootProduct.suggestedStartDate }}
        </div>

        <el-tabs>
          <el-tab-pane :label="`多级 BOM 展开树 (${explodeResult.explosionTree?.length || 0})`">
            <el-table
              :data="explodeResult.explosionTree"
              size="small"
              border
              row-key="rowKey"
              :tree-props="{ children: 'children' }"
              default-expand-all
            >
              <el-table-column prop="code" label="编码" width="160">
                <template #default="{ row }">
                  <el-tag v-if="row.componentType === 'SUB_ASSEMBLY'" size="small" type="warning">{{ row.code }}</el-tag>
                  <span v-else style="color: #606266">{{ row.code }}</span>
                </template>
              </el-table-column>
              <el-table-column prop="name" label="名称" min-width="160" />
              <el-table-column label="类型" width="100">
                <template #default="{ row }">
                  <el-tag size="small" :type="row.componentType === 'SUB_ASSEMBLY' ? 'warning' : 'info'">
                    {{ row.componentType === 'SUB_ASSEMBLY' ? '子装配件' : '原材料' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="bomQtyPer" label="单位用量" width="90" />
              <el-table-column label="损耗率" width="80">
                <template #default="{ row }">{{ ((row.scrapRate || 0) * 100).toFixed(1) }}%</template>
              </el-table-column>
              <el-table-column prop="grossQty" label="毛需求" width="90">
                <template #default="{ row }">{{ row.grossQty }} {{ row.unit }}</template>
              </el-table-column>
              <el-table-column prop="parentProductCode" label="父件" width="130" />
              <el-table-column prop="needDate" label="需求日" width="110" />
              <el-table-column prop="actionDate" label="下单/开工日" width="110" />
            </el-table>
          </el-tab-pane>

          <el-tab-pane :label="`物料采购建议 (${explodeResult.materials?.length || 0})`">
            <el-table :data="explodeResult.materials" size="small" border>
              <el-table-column prop="code" label="物料编码" width="130" />
              <el-table-column prop="name" label="物料名称" min-width="150" />
              <el-table-column prop="grossQty" label="毛需求" width="90" />
              <el-table-column prop="onHand" label="现库存" width="80" />
              <el-table-column prop="onOrder" label="在途" width="80" />
              <el-table-column label="净需求" width="90">
                <template #default="{ row }">
                  <span :class="{ danger: calcNet(row) > 0, warning: calcNet(row) < 0 }">
                    {{ calcNet(row) }}
                  </span>
                </template>
              </el-table-column>
              <el-table-column label="状态" width="90">
                <template #default="{ row }">
                  <el-tag v-if="calcNet(row) > 0" size="small" type="danger">缺料 {{ calcNet(row) }}</el-tag>
                  <el-tag v-else size="small" type="success">充足</el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="earliestNeedDate" label="最早需求日" width="120" />
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </template>
    </el-card>

    <el-dialog v-model="poVisible" title="生成采购订单" width="560px">
      <el-form label-width="100px">
        <el-form-item label="供应商" required>
          <el-select v-model="poForm.supplierId" filterable placeholder="请选择供应商" style="width: 100%">
            <el-option
              v-for="s in suppliers"
              :key="s.id"
              :label="`${s.code} · ${s.name}`"
              :value="s.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="要求到货日">
          <el-date-picker v-model="poForm.requiredDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="统一单价">
          <el-input-number v-model="poForm.unitPrice" :min="0" :precision="2" />
          <span class="hint">元 / 单位</span>
        </el-form-item>
        <el-form-item label="采购明细">
          <div class="po-lines">
            <div v-for="r in selectedRequirements" :key="r.materialId" class="po-line">
              {{ r.materialCode }} · {{ r.materialName }} × {{ r.suggestedOrderQty }} {{ r.unit }}
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="poVisible = false">取消</el-button>
        <el-button type="primary" :loading="creatingPo" @click="submitPo">生成采购订单</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="explodeVisible" title="接单前试算" width="520px">
      <el-form label-width="90px">
        <el-form-item label="产品">
          <el-select v-model="explodeForm.productId" placeholder="请选择产品" filterable style="width: 100%">
            <el-option
              v-for="p in products"
              :key="p.id"
              :label="`${p.code} · ${p.name}`"
              :value="p.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="数量">
          <el-input-number v-model="explodeForm.quantity" :min="1" :precision="0" />
        </el-form-item>
        <el-form-item label="需求日期">
          <el-date-picker v-model="explodeForm.requiredDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="explodeVisible = false">取消</el-button>
        <el-button type="primary" :loading="exploding" @click="submitExplode">试算</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh, TrendCharts, Cpu } from '@element-plus/icons-vue'
import { mrpApi, productApi, supplierApi, purchaseOrderApi } from '../../api'
import type { Product } from '../../types'

const running = ref(false)
const result = ref<any>(null)
const activeTab = ref('purchase')

// 实际缺料数（shortage > 0 且有建议供应商）
const actualShortageCount = computed(() => {
  const reqs = result.value?.purchaseRequirements || []
  return reqs.filter((r: any) => r.shortage > 0 && r.suggestedSupplierId).length
})

// 一键生成全部采购单（按供应商分组自动创建）
async function batchGeneratePO() {
  const requirements = result.value?.purchaseRequirements
  if (!requirements?.length) {
    ElMessage.warning('没有缺料项')
    return
  }
  // 过滤出有建议供应商的缺料项
  const items = requirements
    .filter((r: any) => r.suggestedSupplierId && r.shortage > 0)
    .map((r: any) => ({
      materialId: r.materialId,
      quantity: r.suggestedOrderQty || r.shortage,
      unitPrice: 0,
      supplierId: r.suggestedSupplierId,
      requiredDate: r.earliestNeedDate,
    }))
  if (!items.length) {
    ElMessage.warning('缺料项缺少建议供应商，无法自动分组。请手动生成。')
    return
  }
  batchGenerating.value = true
  try {
    const res = await purchaseOrderApi.generateFromMrp(items)
    ElMessage.success(`已生成 ${res.data.generatedCount} 张采购订单`)
    // 重新加载 MRP 结果
    await runFull()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    batchGenerating.value = false
  }
}

function errorMessage(error: any) {
  const msg = error?.response?.data?.message
  if (Array.isArray(msg)) return msg.join('; ')
  return msg || error?.message || '操作失败'
}

async function runFull() {
  running.value = true
  try {
    const res = await mrpApi.runFull()
    result.value = res.data
    ElMessage.success('MRP 运算完成')
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    running.value = false
  }
}

function formatTime(t: string) {
  return t ? new Date(t).toLocaleString() : '-'
}

function urgencyType(urgency: string) {
  return ({ OVERDUE: 'danger', URGENT: 'warning', NORMAL: 'success' } as any)[urgency] || 'info'
}

function urgencyLabel(urgency: string) {
  return ({ OVERDUE: '已逾期', URGENT: '紧急', NORMAL: '正常' } as any)[urgency] || urgency
}

// 净需求 = 毛需求 - 现库存 - 在途（正数表示缺料）
function calcNet(row: any) {
  return Math.max(0, Math.round((row.grossQty - row.onHand - row.onOrder) * 100) / 100)
}

// ── 采购订单生成 ──
const purchaseTableRef = ref<any>(null)
const selectedRequirements = ref<any[]>([])
const poVisible = ref(false)
const creatingPo = ref(false)
const batchGenerating = ref(false)
const suppliers = ref<any[]>([])
const poForm = ref({ supplierId: '', requiredDate: '', unitPrice: 0 })

function onRequirementSelect(rows: any[]) {
  selectedRequirements.value = rows
}

async function openPoDialog() {
  if (!selectedRequirements.value.length) return
  poForm.value = {
    supplierId: '',
    requiredDate: selectedRequirements.value
      .map((r) => r.earliestNeedDate)
      .filter(Boolean)
      .sort()[0] || '',
    unitPrice: 0,
  }
  poVisible.value = true
  if (!suppliers.value.length) {
    try {
      const res = await supplierApi.findAll()
      suppliers.value = res.data
    } catch (error) {
      ElMessage.error(errorMessage(error))
    }
  }
}

async function submitPo() {
  if (!poForm.value.supplierId) {
    ElMessage.warning('请选择供应商')
    return
  }
  creatingPo.value = true
  try {
    const po = await purchaseOrderApi.create({
      supplierId: poForm.value.supplierId,
      requiredDate: poForm.value.requiredDate || undefined,
      sourceType: 'MRP_SHORTAGE',
      sourceRef: `MRP-${new Date().toISOString().slice(0, 10)}`,
    })
    for (const row of selectedRequirements.value) {
      await purchaseOrderApi.createItem({
        purchaseOrderId: po.data.id,
        materialId: row.materialId,
        quantity: row.suggestedOrderQty,
        unitPrice: poForm.value.unitPrice,
      })
    }
    ElMessage.success(`采购订单 ${po.data.poNo} 已生成，共 ${selectedRequirements.value.length} 项`)
    poVisible.value = false
    selectedRequirements.value = []
    purchaseTableRef.value?.clearSelection()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    creatingPo.value = false
  }
}

// ── 试算 ──
const explodeVisible = ref(false)
const exploding = ref(false)
const explodeResult = ref<any>(null)
const products = ref<Product[]>([])
const explodeForm = ref({ productId: '', quantity: 1, requiredDate: '' })

async function loadProducts() {
  try {
    const res = await productApi.findAll()
    products.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

async function submitExplode() {
  if (!explodeForm.value.productId) {
    ElMessage.warning('请选择产品')
    return
  }
  exploding.value = true
  try {
    const res = await mrpApi.explode({
      productId: explodeForm.value.productId,
      quantity: explodeForm.value.quantity,
      requiredDate: explodeForm.value.requiredDate || undefined,
    })
    const data = res.data
    // 把平铺 explosionTree 转成嵌套树（按 parentProductCode 分组）
    if (data.explosionTree) {
      data.explosionTree = buildBomTree(data.explosionTree)
    }
    explodeResult.value = data
    explodeVisible.value = false
    ElMessage.success('试算完成')
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    exploding.value = false
  }
}

// 把平铺的 BOM 节点数组转成嵌套树结构
function buildBomTree(nodes: any[]) {
  // 给每行加 rowKey
  const enriched = nodes.map((n, i) => ({ ...n, rowKey: `${n.code}-${i}`, children: [] }))
  // 按 parentProductCode 分组（父件 code -> 子件列表）
  const childrenMap: Record<string, any[]> = {}
  for (const node of enriched) {
    const parentCode = node.parentProductCode
    if (!childrenMap[parentCode]) childrenMap[parentCode] = []
    childrenMap[parentCode].push(node)
  }
  // 找根节点（parentProductCode 等于 rootProductCode 的行，或没有父节点的）
  const rootProductCode = nodes[0]?.rootProductCode || ''
  for (const node of enriched) {
    const children = childrenMap[node.code] || []
    node.children = children
    if (!children.length) delete node.children
  }
  // 根节点 = level=1 且 parentProductCode === rootProductCode
  const roots = enriched.filter((n) => n.parentProductCode === rootProductCode)
  return roots.length ? roots : enriched
}

onMounted(() => {
  loadProducts()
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
}
.subtitle {
  margin-left: 12px;
  font-size: 12px;
  color: #909399;
}
.header-actions {
  display: flex;
  gap: 8px;
}
.stats {
  margin-bottom: 16px;
}
.stat-card {
  text-align: center;
}
.stat-label {
  font-size: 13px;
  color: #909399;
}
.stat-value {
  font-size: 26px;
  font-weight: 600;
  margin-top: 6px;
}
.stat-value.warning {
  color: #e6a23c;
}
.stat-value.danger {
  color: #f56c6c;
}
.danger {
  color: #f56c6c;
}
.warning {
  color: #e6a23c;
}
.run-info {
  font-size: 12px;
  color: #909399;
  margin-bottom: 12px;
}
.explode-card {
  margin-top: 16px;
}
.table-toolbar {
  margin-bottom: 8px;
}
.hint {
  margin-left: 8px;
  font-size: 12px;
  color: #909399;
}
.po-lines {
  max-height: 150px;
  overflow-y: auto;
  width: 100%;
}
.po-line {
  font-size: 12px;
  color: #606266;
  line-height: 20px;
}
</style>
