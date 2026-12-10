import { describe, it, expect, vi, beforeEach } from 'vitest'
import { authGuard } from './index'

describe('authGuard', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('需要认证且无 token 时重定向到登录页', () => {
    const next = vi.fn()
    authGuard({ path: '/dashboard', matched: [{ meta: { requiresAuth: true } }] } as any, {} as any, next)
    expect(next).toHaveBeenCalledWith('/login')
  })

  it('已登录访问登录页重定向到首页', () => {
    localStorage.setItem('access_token', 'at')
    const next = vi.fn()
    authGuard({ path: '/login', matched: [{ meta: { requiresAuth: false } }] } as any, {} as any, next)
    expect(next).toHaveBeenCalledWith('/')
  })

  it('无需认证的页面直接放行', () => {
    const next = vi.fn()
    authGuard({ path: '/demo', matched: [{ meta: { requiresAuth: false } }] } as any, {} as any, next)
    expect(next).toHaveBeenCalledWith()
  })

  it('已登录访问受保护页面放行', () => {
    localStorage.setItem('access_token', 'at')
    const next = vi.fn()
    authGuard({ path: '/dashboard', matched: [{ meta: { requiresAuth: true } }] } as any, {} as any, next)
    expect(next).toHaveBeenCalledWith()
  })
})
