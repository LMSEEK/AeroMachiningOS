<template>
  <div class="sales-orders">
    <el-card>
      <template #header>
        <div class="header-flex">
          <span>销售订单</span>
          <el-button type="primary" @click="handleCreate">新建订单</el-button>
        </div>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="orderNo" label="订单号" width="150" />
        <el-table-column prop="customer.name" label="客户" />
        <el-table-column prop="quantity" label="数量" width="80" />
        <el-table-column prop="totalAmount" label="订单金额" width="120">
          <template #default="{ row }">
            ¥{{ row.totalAmount.toLocaleString() }}
          </template>
        </el-table-column>
        <el-table-column prop="requiredDate" label="要求交期" width="120" />
        <el-table-column prop="status" label="状态" width="120">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.status)">{{ getStatusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="action" label="操作" width="180">
          <template #default="{ row }">
            <el-button size="small" @click="viewCockpit(row.id)">驾驶舱</el-button>
            <el-button size="small" @click="handleEdit(row)">编辑</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog :title="isEdit ? '编辑订单' : '新建订单'" :visible.sync="dialogVisible" width="600px">
      <el-form :model="form" label-width="120px">
        <el-form-item label="客户">
          <el-select v-model="form.customerId" placeholder="请选择客户">
            <el-option v-for="c in customers" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="客户PO号">
          <el-input v-model="form.customerPoNo" placeholder="请输入客户PO号" />
        </el-form-item>
        <el-form-item label="产品">
          <el-input v-model="form.productName" placeholder="请输入产品名称" />
        </el-form-item>
        <el-form-item label="数量">
          <el-input-number v-model="form.quantity" :min="1" />
        </el-form-item>
        <el-form-item label="单价">
          <el-input-number v-model="form.unitPrice" :min="0" step="0.01" />
        </el-form-item>
        <el-form-item label="要求交期">
          <el-date-picker v-model="form.requiredDate" type="date" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { salesOrderApi, customerApi } from '../../api'
import type { SalesOrder } from '../../types'
import { ElMessage } from 'element-plus'

const router = useRouter()
const loading = ref(false)
const tableData = ref<SalesOrder[]>([])
const customers = ref<any[]>([])
const dialogVisible = ref(false)
const isEdit = ref(false)
const form = ref({
  id: '',
  customerId: '',
  customerPoNo: '',
  productName: '',
  quantity: 1,
  unitPrice: 0,
  requiredDate: '',
})

function getStatusType(status: string) {
  const types: Record<string, string> = {
    CREATED: 'info',
    REVIEWING: 'warning',
    RELEASED: 'primary',
    ENGINEERING: 'primary',
    PROCUREMENT: 'primary',
    PRODUCTION: 'success',
    QUALITY_CHECK: 'warning',
    READY_TO_SHIP: 'success',
    SHIPPED: 'success',
    CLOSED: 'info',
    CANCELLED: 'danger',
  }
  return types[status] || 'info'
}

function getStatusLabel(status: string) {
  const labels: Record<string, string> = {
    CREATED: '已创建',
    REVIEWING: '评审中',
    RELEASED: '已释放',
    ENGINEERING: '工程准备中',
    PROCUREMENT: '采购中',
    PRODUCTION: '生产中',
    QUALITY_CHECK: '终检中',
    READY_TO_SHIP: '待发货',
    SHIPPED: '已发货',
    CLOSED: '已关闭',
    CANCELLED: '已取消',
  }
  return labels[status] || status
}

function viewCockpit(orderId: string) {
  router.push(`/sales-orders/${orderId}/cockpit`)
}

function handleCreate() {
  isEdit.value = false
  form.value = {
    id: '',
    customerId: '',
    customerPoNo: '',
    productName: '',
    quantity: 1,
    unitPrice: 0,
    requiredDate: '',
  }
  dialogVisible.value = true
}

function handleEdit(row: any) {
  isEdit.value = true
  form.value = {
    id: row.id,
    customerId: row.customerId,
    customerPoNo: row.customerPoNo || '',
    productName: row.productName || '',
    quantity: row.quantity,
    unitPrice: row.unitPrice,
    requiredDate: row.requiredDate,
  }
  dialogVisible.value = true
}

async function handleSubmit() {
  try {
    if (isEdit.value) {
      await salesOrderApi.update(form.value.id, form.value)
      ElMessage.success('订单更新成功')
    } else {
      await salesOrderApi.create(form.value)
      ElMessage.success('订单创建成功')
    }
    dialogVisible.value = false
    fetchData()
  } catch (error) {
    ElMessage.error('操作失败')
    console.error(error)
  }
}

async function fetchData() {
  loading.value = true
  try {
    const [ordersRes, customersRes] = await Promise.all([
      salesOrderApi.findAll(),
      customerApi.findAll(),
    ])
    tableData.value = ordersRes.data
    customers.value = customersRes.data
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchData()
})
</script>

<style scoped>
.header-flex {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>
