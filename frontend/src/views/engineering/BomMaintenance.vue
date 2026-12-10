<template>
  <div class="bom-page">
    <el-row :gutter="16">
      <el-col :span="6">
        <el-card class="product-panel">
          <template #header>
            <div class="panel-header">
              <span>产品</span>
              <el-input v-model="productKeyword" size="small" placeholder="搜索" clearable style="width: 110px" />
            </div>
          </template>
          <el-scrollbar height="520px">
            <div
              v-for="p in filteredProducts"
              :key="p.id"
              class="product-item"
              :class="{ active: p.id === selectedProductId }"
              @click="selectProduct(p)"
            >
              <div class="product-code">{{ p.code }}</div>
              <div class="product-name">{{ p.name }}</div>
            </div>
            <el-empty v-if="!filteredProducts.length" description="暂无产品" :image-size="60" />
          </el-scrollbar>
        </el-card>
      </el-col>

      <el-col :span="18">
        <el-card>
          <template #header>
            <div class="panel-header">
              <div>
                <span class="title">BOM 维护</span>
                <span v-if="selectedProduct" class="subtitle">
                  {{ selectedProduct.code }} · {{ selectedProduct.name }}
                </span>
              </div>
              <div class="header-actions">
                <el-button size="small" :disabled="!selectedProductId" @click="openExplode">多级展开预览</el-button>
                <el-button size="small" type="primary" :disabled="!selectedProductId" @click="openAddDialog">
                  新增子件
                </el-button>
              </div>
            </div>
          </template>

          <el-empty v-if="!selectedProductId" description="请先在左侧选择产品" />
          <el-table v-else :data="boms" v-loading="loading">
            <el-table-column label="类型" width="110">
              <template #default="{ row }">
                <el-tag :type="row.componentType === 'SUB_ASSEMBLY' ? 'warning' : 'info'" size="small">
                  {{ row.componentType === 'SUB_ASSEMBLY' ? '子装配件' : '原材料' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="子件编码" width="140">
              <template #default="{ row }">
                {{ row.componentType === 'SUB_ASSEMBLY' ? row.childProduct?.code : row.material?.code }}
              </template>
            </el-table-column>
            <el-table-column label="子件名称" min-width="160">
              <template #default="{ row }">
                {{ row.componentType === 'SUB_ASSEMBLY' ? row.childProduct?.name : row.material?.name }}
              </template>
            </el-table-column>
            <el-table-column prop="quantity" label="单位用量" width="100" />
            <el-table-column prop="unit" label="单位" width="80" />
            <el-table-column label="损耗率" width="100">
              <template #default="{ row }">{{ ((row.scrapRate || 0) * 100).toFixed(2) }}%</template>
            </el-table-column>
            <el-table-column prop="leadTimeOffset" label="提前期偏移" width="110">
              <template #default="{ row }">{{ row.leadTimeOffset || 0 }} 天</template>
            </el-table-column>
            <el-table-column label="操作" width="140">
              <template #default="{ row }">
                <el-button size="small" link type="primary" @click="openEditDialog(row)">编辑</el-button>
                <el-button size="small" link type="danger" @click="handleDelete(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>

    <!-- 新增/编辑 -->
    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑 BOM 行' : '新增 BOM 行'" width="520px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="子件类型">
          <el-radio-group v-model="form.componentType" :disabled="!!editingId" @change="onTypeChange">
            <el-radio value="MATERIAL">原材料</el-radio>
            <el-radio value="SUB_ASSEMBLY">子装配件</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item :label="form.componentType === 'MATERIAL' ? '原材料' : '子装配件产品'" required>
          <el-select
            v-model="form.componentId"
            filterable
            :disabled="!!editingId"
            style="width: 100%"
            :placeholder="form.componentType === 'MATERIAL' ? '请选择物料' : '请选择产品'"
          >
            <el-option
              v-if="form.componentType === 'MATERIAL'"
              v-for="m in materials"
              :key="m.id"
              :label="`${m.code} · ${m.name}`"
              :value="m.id"
            />
            <template v-else>
              <el-option
                v-for="p in selectableChildProducts"
                :key="p.id"
                :label="`${p.code} · ${p.name}`"
                :value="p.id"
              />
            </template>
          </el-select>
        </el-form-item>
        <el-form-item label="单位用量" required>
          <el-input-number v-model="form.quantity" :min="0.0001" :precision="4" />
        </el-form-item>
        <el-form-item label="单位" required>
          <el-input v-model="form.unit" style="width: 140px" />
        </el-form-item>
        <el-form-item label="损耗率">
          <el-input-number v-model="form.scrapRatePercent" :min="0" :max="100" :precision="2" />
          <span class="hint">%（3 表示 3%）</span>
        </el-form-item>
        <el-form-item label="提前期偏移">
          <el-input-number v-model="form.leadTimeOffset" :min="0" :precision="0" />
          <span class="hint">天</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitForm">保存</el-button>
      </template>
    </el-dialog>

    <!-- 多级展开 -->
    <el-dialog v-model="explodeVisible" title="多级 BOM 展开预览" width="620px">
      <div v-loading="exploding">
        <el-tree
          v-if="treeData.length"
          :data="treeData"
          :props="{ label: 'label', children: 'children' }"
          default-expand-all
          :indent="18"
        />
        <el-empty v-else description="该产品暂无 BOM" :image-size="60" />
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { productApi, materialApi, engineeringApi } from '../../api'
import type { Product, Material } from '../../types'

const loading = ref(false)
const submitting = ref(false)
const products = ref<Product[]>([])
const materials = ref<Material[]>([])
const boms = ref<any[]>([])
const selectedProductId = ref('')
const productKeyword = ref('')

const selectedProduct = computed(() => products.value.find((p) => p.id === selectedProductId.value))
const filteredProducts = computed(() => {
  const kw = productKeyword.value.trim().toLowerCase()
  if (!kw) return products.value
  return products.value.filter(
    (p) => p.code.toLowerCase().includes(kw) || p.name.toLowerCase().includes(kw),
  )
})
const selectableChildProducts = computed(() => products.value.filter((p) => p.id !== selectedProductId.value))

function errorMessage(error: any) {
  const msg = error?.response?.data?.message
  if (Array.isArray(msg)) return msg.join('; ')
  return msg || error?.message || '操作失败'
}

async function loadBaseData() {
  try {
    const [pRes, mRes] = await Promise.all([productApi.findAll(), materialApi.findAll()])
    products.value = pRes.data
    materials.value = mRes.data
    if (products.value.length && !selectedProductId.value) {
      selectProduct(products.value[0])
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

async function selectProduct(product: Product) {
  selectedProductId.value = product.id
  await fetchBoms()
}

async function fetchBoms() {
  if (!selectedProductId.value) return
  loading.value = true
  try {
    const res = await engineeringApi.getProductBoms(selectedProductId.value)
    boms.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    loading.value = false
  }
}

// ── 新增/编辑 ──
const dialogVisible = ref(false)
const editingId = ref('')
const form = ref({
  componentType: 'MATERIAL' as 'MATERIAL' | 'SUB_ASSEMBLY',
  componentId: '',
  quantity: 1,
  unit: '',
  scrapRatePercent: 0,
  leadTimeOffset: 0,
})

function onTypeChange() {
  form.value.componentId = ''
}

function openAddDialog() {
  editingId.value = ''
  form.value = {
    componentType: 'MATERIAL',
    componentId: '',
    quantity: 1,
    unit: '',
    scrapRatePercent: 0,
    leadTimeOffset: 0,
  }
  dialogVisible.value = true
}

function openEditDialog(row: any) {
  editingId.value = row.id
  form.value = {
    componentType: row.componentType,
    componentId: row.componentType === 'SUB_ASSEMBLY' ? row.childProductId : row.materialId,
    quantity: Number(row.quantity),
    unit: row.unit,
    scrapRatePercent: Number(row.scrapRate || 0) * 100,
    leadTimeOffset: row.leadTimeOffset || 0,
  }
  dialogVisible.value = true
}

async function submitForm() {
  if (!form.value.componentId) {
    ElMessage.warning('请选择子件')
    return
  }
  if (!form.value.unit) {
    ElMessage.warning('请填写单位')
    return
  }
  submitting.value = true
  try {
    if (editingId.value) {
      await engineeringApi.updateProductBom(editingId.value, {
        quantity: form.value.quantity,
        unit: form.value.unit,
        scrapRate: form.value.scrapRatePercent / 100,
        leadTimeOffset: form.value.leadTimeOffset,
      })
      ElMessage.success('BOM 行已更新')
    } else {
      await engineeringApi.createProductBom(selectedProductId.value, {
        componentType: form.value.componentType,
        materialId: form.value.componentType === 'MATERIAL' ? form.value.componentId : undefined,
        childProductId: form.value.componentType === 'SUB_ASSEMBLY' ? form.value.componentId : undefined,
        quantity: form.value.quantity,
        unit: form.value.unit,
        scrapRate: form.value.scrapRatePercent / 100,
        leadTimeOffset: form.value.leadTimeOffset,
      })
      ElMessage.success('子件已添加')
    }
    dialogVisible.value = false
    await fetchBoms()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

async function handleDelete(row: any) {
  const name = row.componentType === 'SUB_ASSEMBLY' ? row.childProduct?.code : row.material?.code
  try {
    await ElMessageBox.confirm(`确认删除子件 ${name} 的 BOM 行？`, '删除确认', { type: 'warning' })
  } catch {
    return
  }
  try {
    await engineeringApi.deleteProductBom(row.id)
    ElMessage.success('已删除')
    await fetchBoms()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

// ── 多级展开 ──
const explodeVisible = ref(false)
const exploding = ref(false)
const treeData = ref<any[]>([])

async function buildNodes(productId: string, visitPath: string[], level = 0): Promise<any[]> {
  if (level > 8 || visitPath.includes(productId)) return []
  const res = await engineeringApi.getProductBoms(productId)
  const rows = res.data as any[]
  const nodes: any[] = []
  for (const row of rows) {
    if (row.componentType === 'SUB_ASSEMBLY' && row.childProduct) {
      const children = await buildNodes(row.childProductId, [...visitPath, productId], level + 1)
      nodes.push({
        label: `${row.childProduct.code} · ${row.childProduct.name}  ×${Number(row.quantity)} ${row.unit}（子装配件）`,
        children,
      })
    } else if (row.material) {
      nodes.push({
        label: `${row.material.code} · ${row.material.name}  ×${Number(row.quantity)} ${row.unit}`,
      })
    }
  }
  return nodes
}

async function openExplode() {
  if (!selectedProduct.value) return
  explodeVisible.value = true
  exploding.value = true
  treeData.value = []
  try {
    const children = await buildNodes(selectedProductId.value, [])
    treeData.value = [
      {
        label: `${selectedProduct.value.code} · ${selectedProduct.value.name}`,
        children,
      },
    ]
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    exploding.value = false
  }
}

onMounted(loadBaseData)
</script>

<style scoped>
.product-panel {
  height: 100%;
}
.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.title {
  font-size: 16px;
  font-weight: 600;
}
.subtitle {
  margin-left: 10px;
  font-size: 12px;
  color: #909399;
}
.header-actions {
  display: flex;
  gap: 8px;
}
.product-item {
  padding: 8px 10px;
  border-radius: 4px;
  cursor: pointer;
  margin-bottom: 4px;
}
.product-item:hover {
  background: #f5f7fa;
}
.product-item.active {
  background: #ecf5ff;
  border-left: 3px solid #409eff;
}
.product-code {
  font-size: 13px;
  font-weight: 600;
}
.product-name {
  font-size: 12px;
  color: #909399;
}
.hint {
  margin-left: 8px;
  font-size: 12px;
  color: #909399;
}
</style>
