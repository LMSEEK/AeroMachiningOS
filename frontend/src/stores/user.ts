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
    const { access_token, user } = res.data
    token.value = access_token
    userInfo.value = user
    localStorage.setItem('access_token', access_token)
    return user
  }

  async function logout() {
    token.value = ''
    userInfo.value = null
    localStorage.removeItem('access_token')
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
