import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { authApi } from '../api'
import type { User } from '../types'

export const useUserStore = defineStore('user', () => {
  const token = ref(localStorage.getItem('access_token') || '')
  const userInfo = ref<User | null>(null)

  const isLoggedIn = computed(() => !!token.value)
  const userRole = computed(() => userInfo.value?.roles?.[0]?.role?.name || '')
  const permissions = computed(() => {
    const perms: string[] = []
    userInfo.value?.roles?.forEach((ur: any) => {
      ur.role?.permissions?.forEach((p: any) => {
        if (p.permission?.name) perms.push(p.permission.name)
      })
    })
    return perms
  })

  async function login(username: string, password: string) {
    const res = await authApi.login(username, password)
    const { access_token, refresh_token, user } = res.data
    token.value = access_token
    userInfo.value = user
    localStorage.setItem('access_token', access_token)
    localStorage.setItem('refresh_token', refresh_token)
    return user
  }

  async function logout() {
    const refreshToken = localStorage.getItem('refresh_token')
    if (refreshToken) {
      try {
        await authApi.logout(refreshToken)
      } catch {
        // 忽略登出接口错误，继续清理本地状态
      }
    }
    token.value = ''
    userInfo.value = null
    localStorage.removeItem('access_token')
    localStorage.removeItem('refresh_token')
  }

  async function fetchUserInfo() {
    if (!token.value) return
    try {
      const res = await authApi.verify()
      userInfo.value = res.data
    } catch {
      logout()
    }
  }

  function hasPermission(permission: string): boolean {
    return permissions.value.includes(permission)
  }

  return {
    token,
    userInfo,
    isLoggedIn,
    userRole,
    permissions,
    login,
    logout,
    fetchUserInfo,
    hasPermission,
  }
})
