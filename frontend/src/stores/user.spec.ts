import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('../api', () => ({
  authApi: {
    login: vi.fn(),
    verify: vi.fn(),
    logout: vi.fn(),
  },
}))

import { authApi } from '../api'
import { useUserStore } from './user'

const mockUser = {
  id: 'u1',
  username: 'u',
  displayName: '用户',
  status: 'ACTIVE',
  createdAt: '',
  roles: [],
}

describe('useUserStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('初始状态未登录', () => {
    const store = useUserStore()
    expect(store.isLoggedIn).toBe(false)
    expect(store.userRole).toBe('')
    expect(store.permissions).toEqual([])
  })

  it('login 成功写入 token 与用户信息', async () => {
    ;(authApi.login as any).mockResolvedValue({
      data: { access_token: 'at', refresh_token: 'rt', user: mockUser },
    })
    const store = useUserStore()
    const user = await store.login('u', 'p')
    expect(user).toEqual(mockUser)
    expect(store.isLoggedIn).toBe(true)
    expect(localStorage.getItem('access_token')).toBe('at')
    expect(localStorage.getItem('refresh_token')).toBe('rt')
  })

  it('logout 清理 token 与用户信息', async () => {
    localStorage.setItem('refresh_token', 'rt')
    ;(authApi.logout as any).mockResolvedValue({})
    const store = useUserStore()
    store.token = 'at'
    await store.logout()
    expect(store.isLoggedIn).toBe(false)
    expect(localStorage.getItem('access_token')).toBeNull()
    expect(authApi.logout).toHaveBeenCalledWith('rt')
  })

  it('logout 无刷新令牌时跳过接口', async () => {
    const store = useUserStore()
    store.token = 'at'
    await store.logout()
    expect(authApi.logout).not.toHaveBeenCalled()
    expect(store.isLoggedIn).toBe(false)
  })

  it('logout 接口异常仍清理本地状态', async () => {
    localStorage.setItem('refresh_token', 'rt')
    ;(authApi.logout as any).mockRejectedValue(new Error('x'))
    const store = useUserStore()
    store.token = 'at'
    await store.logout()
    expect(store.isLoggedIn).toBe(false)
  })

  it('fetchUserInfo 无 token 直接返回', async () => {
    const store = useUserStore()
    await store.fetchUserInfo()
    expect(authApi.verify).not.toHaveBeenCalled()
  })

  it('fetchUserInfo 成功更新用户信息', async () => {
    const store = useUserStore()
    store.token = 'at'
    ;(authApi.verify as any).mockResolvedValue({ data: mockUser })
    await store.fetchUserInfo()
    expect(store.userInfo).toEqual(mockUser)
  })

  it('fetchUserInfo 失败触发登出', async () => {
    const store = useUserStore()
    store.token = 'at'
    ;(authApi.verify as any).mockRejectedValue(new Error('x'))
    await store.fetchUserInfo()
    expect(store.isLoggedIn).toBe(false)
  })

  it('permissions 汇总角色权限并校验', () => {
    const store = useUserStore()
    store.userInfo = {
      ...mockUser,
      roles: [
        { role: { id: 'r1', code: 'ADMIN', name: '管理员', permissions: [{ permission: { name: 'user:read' } }] } },
      ],
    } as any
    expect(store.permissions).toEqual(['user:read'])
    expect(store.hasPermission('user:read')).toBe(true)
    expect(store.hasPermission('user:write')).toBe(false)
    expect(store.userRole).toBe('管理员')
  })
})
