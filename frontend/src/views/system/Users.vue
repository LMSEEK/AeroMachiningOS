<template>
  <div class="users">
    <el-card>
      <template #header>
        <div class="card-header">
          <div>
            <span class="title">用户与角色</span>
            <span class="subtitle">账号启用/禁用 · 角色分配 · 密码重置</span>
          </div>
          <div class="header-actions">
            <el-button type="primary" @click="openCreate">新建用户</el-button>
            <el-button @click="fetchData" :loading="loading">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table :data="tableData" v-loading="loading" border>
        <el-table-column prop="username" label="用户名" width="130" />
        <el-table-column prop="displayName" label="姓名" width="120" />
        <el-table-column prop="email" label="邮箱" min-width="180">
          <template #default="{ row }">{{ row.email || '-' }}</template>
        </el-table-column>
        <el-table-column prop="phone" label="手机" width="130">
          <template #default="{ row }">{{ row.phone || '-' }}</template>
        </el-table-column>
        <el-table-column label="角色" min-width="180">
          <template #default="{ row }">
            <el-tag
              v-for="item in row.roles"
              :key="item.role.id"
              size="small"
              class="role-tag"
            >
              {{ item.role.name }}
            </el-tag>
            <span v-if="!row.roles?.length" class="sub-text">未分配</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">
              {{ row.status === 'ACTIVE' ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑/角色</el-button>
            <el-button link type="warning" @click="resetPassword(row)">重置密码</el-button>
            <el-button
              v-if="row.status === 'ACTIVE' && row.username !== currentUsername"
              link
              type="danger"
              @click="disableUser(row)"
            >
              停用
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无用户" />
        </template>
      </el-table>
    </el-card>

    <!-- 新建用户 -->
    <el-dialog v-model="createVisible" title="新建用户" width="540px" destroy-on-close>
      <el-form :model="createForm" label-width="90px">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="用户名" required>
              <el-input v-model="createForm.username" placeholder="登录账号" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="姓名" required>
              <el-input v-model="createForm.displayName" placeholder="真实姓名" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="初始密码" required>
          <el-input v-model="createForm.password" type="password" show-password placeholder="至少 6 位" />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="邮箱">
              <el-input v-model="createForm.email" placeholder="选填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="手机">
              <el-input v-model="createForm.phone" placeholder="选填" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="角色">
          <el-select v-model="createForm.roleIds" multiple placeholder="选择角色" style="width: 100%">
            <el-option
              v-for="role in roles"
              :key="role.id"
              :label="`${role.name}（${role.code}）`"
              :value="role.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>

    <!-- 编辑用户 -->
    <el-dialog v-model="editVisible" title="编辑用户" width="540px" destroy-on-close>
      <el-form :model="editForm" label-width="90px">
        <el-form-item label="用户名">{{ editForm.username }}</el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="姓名" required>
              <el-input v-model="editForm.displayName" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <el-select v-model="editForm.status" style="width: 100%">
                <el-option label="启用" value="ACTIVE" />
                <el-option label="停用" value="INACTIVE" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="邮箱">
              <el-input v-model="editForm.email" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="手机">
              <el-input v-model="editForm.phone" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="角色">
          <el-select v-model="editForm.roleIds" multiple placeholder="选择角色" style="width: 100%">
            <el-option
              v-for="role in roles"
              :key="role.id"
              :label="`${role.name}（${role.code}）`"
              :value="role.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitEdit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { userApi } from '../../api'
import { useUserStore } from '../../stores/user'

const userStore = useUserStore()

const loading = ref(false)
const creating = ref(false)
const saving = ref(false)
const tableData = ref<any[]>([])
const roles = ref<any[]>([])
const currentUsername = ref('')

const createVisible = ref(false)
const createForm = reactive({
  username: '',
  displayName: '',
  password: '',
  email: '',
  phone: '',
  roleIds: [] as string[],
})

const editVisible = ref(false)
const editForm = reactive({
  id: '',
  username: '',
  displayName: '',
  email: '',
  phone: '',
  status: 'ACTIVE',
  roleIds: [] as string[],
})

function formatTime(value?: string) {
  if (!value) return '-'
  return new Date(value).toLocaleString('zh-CN', { hour12: false })
}

async function fetchData() {
  loading.value = true
  try {
    const res = await userApi.findAll()
    tableData.value = res.data
  } catch (error) {
    console.error(error)
    ElMessage.error('用户列表加载失败')
  } finally {
    loading.value = false
  }
}

async function loadRoles() {
  try {
    const res = await userApi.roles()
    roles.value = res.data
  } catch (error) {
    console.error(error)
  }
}

function openCreate() {
  createForm.username = ''
  createForm.displayName = ''
  createForm.password = ''
  createForm.email = ''
  createForm.phone = ''
  createForm.roleIds = []
  createVisible.value = true
}

async function submitCreate() {
  if (!createForm.username || !createForm.displayName || !createForm.password) {
    ElMessage.warning('请填写用户名、姓名和初始密码')
    return
  }
  if (createForm.password.length < 6) {
    ElMessage.warning('密码至少 6 位')
    return
  }

  creating.value = true
  try {
    await userApi.create({
      username: createForm.username,
      displayName: createForm.displayName,
      password: createForm.password,
      email: createForm.email || undefined,
      phone: createForm.phone || undefined,
      roleIds: createForm.roleIds,
    })
    ElMessage.success(`用户 ${createForm.username} 已创建`)
    createVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '创建失败')
  } finally {
    creating.value = false
  }
}

function openEdit(user: any) {
  editForm.id = user.id
  editForm.username = user.username
  editForm.displayName = user.displayName
  editForm.email = user.email || ''
  editForm.phone = user.phone || ''
  editForm.status = user.status
  editForm.roleIds = (user.roles || []).map((item: any) => item.role.id)
  editVisible.value = true
}

async function submitEdit() {
  if (!editForm.displayName) {
    ElMessage.warning('姓名不能为空')
    return
  }
  saving.value = true
  try {
    await userApi.update(editForm.id, {
      displayName: editForm.displayName,
      email: editForm.email || undefined,
      phone: editForm.phone || undefined,
      status: editForm.status,
      roleIds: editForm.roleIds,
    })
    ElMessage.success('用户已更新')
    editVisible.value = false
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

async function resetPassword(user: any) {
  try {
    const { value } = await ElMessageBox.prompt(
      `请输入用户 ${user.username} 的新密码（至少 6 位）`,
      '重置密码',
      {
        inputType: 'password',
        inputValidator: (val) => (val && val.length >= 6 ? true : '密码至少 6 位'),
        confirmButtonText: '确认重置',
        cancelButtonText: '取消',
      },
    )
    await userApi.resetPassword(user.id, value)
    ElMessage.success('密码已重置')
  } catch (error: any) {
    if (error !== 'cancel' && error !== 'close') {
      ElMessage.error(error.response?.data?.message || '重置失败')
    }
  }
}

async function disableUser(user: any) {
  try {
    await ElMessageBox.confirm(`确认停用用户 ${user.username}？停用后将无法登录。`, '停用用户', {
      type: 'warning',
    })
  } catch {
    return
  }
  try {
    await userApi.delete(user.id)
    ElMessage.success('用户已停用')
    await fetchData()
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '停用失败')
  }
}

onMounted(() => {
  fetchData()
  loadRoles()
  currentUsername.value = userStore.userInfo?.username || ''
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
  margin-right: 12px;
}

.subtitle {
  color: #909399;
  font-size: 13px;
}

.header-actions {
  display: flex;
  gap: 8px;
}

.role-tag {
  margin-right: 4px;
  margin-bottom: 2px;
}

.sub-text {
  color: #909399;
  font-size: 12px;
}
</style>
