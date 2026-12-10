<template>
  <div class="products">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>产品管理</span>
          <el-button type="primary" @click="handleCreate">新建产品</el-button>
        </div>
      </template>

      <el-form :inline="true" class="search-form">
        <el-form-item label="产品编码">
          <el-input v-model="searchCode" placeholder="请输入产品编码" clearable />
        </el-form-item>
        <el-form-item label="产品名称">
          <el-input v-model="searchName" placeholder="请输入产品名称" clearable />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="searchStatus" placeholder="请选择状态" clearable>
            <el-option label="启用" value="ACTIVE" />
            <el-option label="禁用" value="INACTIVE" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">搜索</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table :data="tableData" v-loading="loading" @row-click="handleRowClick">
        <el-table-column prop="code" label="产品编码" width="150" />
        <el-table-column prop="name" label="产品名称" />
        <el-table-column prop="description" label="描述" show-overflow-tooltip />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'">
              {{ row.status === 'ACTIVE' ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="160">
          <template #default="{ row }">
            {{ formatDate(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="250" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" size="small" @click.stop="handleEdit(row)">编辑</el-button>
            <el-button type="warning" size="small" @click.stop="handleVersions(row)">版本</el-button>
            <el-button type="danger" size="small" @click.stop="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-container">
        <el-button type="success" @click="handleExport" :loading="exportLoading">导出Excel</el-button>
        <el-pagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handleCurrentChange"
        />
      </div>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="600px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="产品编码">
          <el-input v-model="form.code" :disabled="isEdit" />
        </el-form-item>
        <el-form-item label="产品名称">
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status">
            <el-option label="启用" value="ACTIVE" />
            <el-option label="禁用" value="INACTIVE" />
          </el-select>
        </el-form-item>
        <el-form-item label="首件检验">
          <el-checkbox v-model="form.faiRequired">该产品需要 AS9102 首件检验（FAI）</el-checkbox>
        </el-form-item>
        <el-form-item label="序列化管理">
          <el-checkbox v-model="form.isSerialized">完工按单件生成序列号（SN），发货绑定 SN 追溯</el-checkbox>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="versionDialogVisible" title="产品版本管理" width="700px">
      <el-form :inline="true" class="version-search-form">
        <el-form-item label="产品">
          <span class="product-name">{{ selectedProduct?.name }}</span>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleCreateVersion">新建版本</el-button>
        </el-form-item>
      </el-form>

      <el-table :data="versions" v-loading="versionLoading">
        <el-table-column prop="revisionNo" label="版本号" width="120" />
        <el-table-column prop="description" label="描述" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'">
              {{ row.status === 'ACTIVE' ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="effectiveAt" label="生效日期" width="120">
          <template #default="{ row }">
            {{ row.effectiveAt ? formatDate(row.effectiveAt) : '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="160">
          <template #default="{ row }">
            {{ formatDate(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120">
          <template #default="{ row }">
            <el-button type="primary" size="small" @click="handleEditVersion(row)">编辑</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>

    <el-dialog v-model="versionFormDialogVisible" :title="versionFormTitle" width="500px">
      <el-form :model="versionForm" label-width="100px">
        <el-form-item label="版本号">
          <el-input v-model="versionForm.revisionNo" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="versionForm.description" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="versionForm.status">
            <el-option label="启用" value="ACTIVE" />
            <el-option label="禁用" value="INACTIVE" />
          </el-select>
        </el-form-item>
        <el-form-item label="生效日期">
          <el-date-picker
            v-model="versionForm.effectiveAt"
            type="date"
            placeholder="选择生效日期"
            value-format="YYYY-MM-DD"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="versionFormDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleVersionSubmit">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="detailDialogVisible" title="产品详情" width="700px">
      <el-descriptions :column="2" border v-if="selectedProduct">
        <el-descriptions-item label="产品编码">{{ selectedProduct.code }}</el-descriptions-item>
        <el-descriptions-item label="产品名称">{{ selectedProduct.name }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="selectedProduct.status === 'ACTIVE' ? 'success' : 'info'">
            {{ selectedProduct.status === 'ACTIVE' ? '启用' : '禁用' }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDate(selectedProduct.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="描述" :span="2">{{ selectedProduct.description || '-' }}</el-descriptions-item>
      </el-descriptions>

      <el-divider>版本信息</el-divider>

      <el-table :data="productVersions" v-loading="detailLoading" max-height="300">
        <el-table-column prop="revisionNo" label="版本号" width="120" />
        <el-table-column prop="description" label="描述" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'">
              {{ row.status === 'ACTIVE' ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="effectiveAt" label="生效日期" width="120">
          <template #default="{ row }">
            {{ row.effectiveAt ? formatDate(row.effectiveAt) : '-' }}
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { productApi } from '../../../api'
import type { Product, ProductRevision } from '../../../types'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'

const loading = ref(false)
const exportLoading = ref(false)
const tableData = ref<Product[]>([])
const dialogVisible = ref(false)
const dialogTitle = ref('新建产品')
const isEdit = ref(false)

const versionDialogVisible = ref(false)
const versionLoading = ref(false)
const versions = ref<ProductRevision[]>([])
const selectedProduct = ref<Product | null>(null)

const versionFormDialogVisible = ref(false)
const versionFormTitle = ref('新建版本')
const isVersionEdit = ref(false)

const detailDialogVisible = ref(false)
const detailLoading = ref(false)
const productVersions = ref<ProductRevision[]>([])

const currentPage = ref(1)
const pageSize = ref(10)
const total = ref(0)

const searchCode = ref('')
const searchName = ref('')
const searchStatus = ref('')

const form = reactive({
  id: '',
  code: '',
  name: '',
  description: '',
  status: 'ACTIVE',
  faiRequired: false,
  isSerialized: false,
})

const versionForm = reactive({
  id: '',
  productId: '',
  revisionNo: '',
  description: '',
  status: 'ACTIVE',
  effectiveAt: '',
})

function formatDate(date: string) {
  return dayjs(date).format('YYYY-MM-DD HH:mm')
}

async function fetchData() {
  loading.value = true
  try {
    const res = await productApi.findAll()
    let data = res.data

    if (searchCode.value) {
      data = data.filter((item: Product) => item.code.toLowerCase().includes(searchCode.value.toLowerCase()))
    }
    if (searchName.value) {
      data = data.filter((item: Product) => item.name.toLowerCase().includes(searchName.value.toLowerCase()))
    }
    if (searchStatus.value) {
      data = data.filter((item: Product) => item.status === searchStatus.value)
    }

    total.value = data.length
    const start = (currentPage.value - 1) * pageSize.value
    const end = start + pageSize.value
    tableData.value = data.slice(start, end)
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  currentPage.value = 1
  fetchData()
}

function handleReset() {
  searchCode.value = ''
  searchName.value = ''
  searchStatus.value = ''
  currentPage.value = 1
  fetchData()
}

function handleSizeChange() {
  fetchData()
}

function handleCurrentChange() {
  fetchData()
}

function handleCreate() {
  dialogTitle.value = '新建产品'
  isEdit.value = false
  Object.assign(form, {
    id: '',
    code: '',
    name: '',
    description: '',
    status: 'ACTIVE',
    faiRequired: false,
    isSerialized: false,
  })
  dialogVisible.value = true
}

function handleEdit(row: Product) {
  dialogTitle.value = '编辑产品'
  isEdit.value = true
  Object.assign(form, {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description || '',
    status: row.status,
    faiRequired: (row as any).faiRequired || false,
    isSerialized: (row as any).isSerialized || false,
  })
  dialogVisible.value = true
}

async function handleSubmit() {
  try {
    if (isEdit.value) {
      await productApi.update(form.id, form)
      ElMessage.success('更新成功')
    } else {
      await productApi.create(form)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    fetchData()
  } catch (error: any) {
    console.error(error)
    ElMessage.error(error?.response?.data?.message || '操作失败')
  }
}

async function handleDelete(row: Product) {
  try {
    await ElMessageBox.confirm('确定要删除该产品吗?', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await productApi.delete(row.id)
    ElMessage.success('删除成功')
    fetchData()
  } catch (error: any) {
    if (error !== 'cancel') {
      console.error(error)
      ElMessage.error(error?.response?.data?.message || '删除失败')
    }
  }
}

async function handleVersions(row: Product) {
  selectedProduct.value = row
  versionDialogVisible.value = true
  versionLoading.value = true
  try {
    const res = await productApi.getRevisions(row.id)
    versions.value = res.data || []
  } catch (error) {
    console.error(error)
    versions.value = []
  } finally {
    versionLoading.value = false
  }
}

function handleCreateVersion() {
  versionFormTitle.value = '新建版本'
  isVersionEdit.value = false
  Object.assign(versionForm, {
    id: '',
    productId: selectedProduct.value?.id,
    revisionNo: '',
    description: '',
    status: 'ACTIVE',
    effectiveAt: '',
  })
  versionFormDialogVisible.value = true
}

function handleEditVersion(row: ProductRevision) {
  versionFormTitle.value = '编辑版本'
  isVersionEdit.value = true
  Object.assign(versionForm, {
    id: row.id,
    productId: row.productId,
    revisionNo: row.revisionNo,
    description: row.description || '',
    status: row.status || 'ACTIVE',
    effectiveAt: row.effectiveAt || '',
  })
  versionFormDialogVisible.value = true
}

async function handleVersionSubmit() {
  try {
    if (isVersionEdit.value) {
      await productApi.updateRevision(versionForm.id, {
        revisionNo: versionForm.revisionNo,
        description: versionForm.description,
        status: versionForm.status,
        effectiveAt: versionForm.effectiveAt || null,
      })
      ElMessage.success('版本更新成功')
    } else {
      await productApi.createRevision({
        productId: versionForm.productId,
        revisionNo: versionForm.revisionNo,
        description: versionForm.description,
        status: versionForm.status,
        effectiveAt: versionForm.effectiveAt || null,
      })
      ElMessage.success('版本创建成功')
    }
    versionFormDialogVisible.value = false
    handleVersions(selectedProduct.value!)
  } catch (error: any) {
    console.error(error)
    ElMessage.error(error?.response?.data?.message || '操作失败')
  }
}

function handleRowClick(row: Product) {
  handleDetail(row)
}

async function handleDetail(row: Product) {
  selectedProduct.value = row
  detailDialogVisible.value = true
  detailLoading.value = true
  try {
    const res = await productApi.getRevisions(row.id)
    productVersions.value = res.data || []
  } catch (error) {
    console.error(error)
    productVersions.value = []
  } finally {
    detailLoading.value = false
  }
}

async function handleExport() {
  exportLoading.value = true
  try {
    ElMessage.info('正在导出...')
    const res = await productApi.findAll()
    const data = res.data

    let exportData = data
    if (searchCode.value) {
      exportData = exportData.filter((item: Product) => item.code.toLowerCase().includes(searchCode.value.toLowerCase()))
    }
    if (searchName.value) {
      exportData = exportData.filter((item: Product) => item.name.toLowerCase().includes(searchName.value.toLowerCase()))
    }
    if (searchStatus.value) {
      exportData = exportData.filter((item: Product) => item.status === searchStatus.value)
    }

    const csvContent = [
      ['产品编码', '产品名称', '描述', '状态', '创建时间'].join(','),
      ...exportData.map((item: Product) => [
        item.code,
        item.name,
        item.description || '',
        item.status === 'ACTIVE' ? '启用' : '禁用',
        formatDate(item.createdAt),
      ].join(','))
    ].join('\n')

    const BOM = '\uFEFF'
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `产品列表_${dayjs().format('YYYYMMDD_HHmmss')}.csv`
    link.click()
    URL.revokeObjectURL(url)

    ElMessage.success('导出成功')
  } catch (error) {
    console.error(error)
    ElMessage.error('导出失败')
  } finally {
    exportLoading.value = false
  }
}

onMounted(() => {
  fetchData()
})
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.search-form {
  margin-bottom: 15px;
}

.pagination-container {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 20px;
}

.version-search-form {
  margin-bottom: 15px;
}

.product-name {
  font-weight: bold;
  color: #409EFF;
}
</style>