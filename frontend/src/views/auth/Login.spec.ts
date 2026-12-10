import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: pushMock }),
}))

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), error: vi.fn() },
}))

vi.mock('../../api', () => ({
  authApi: { login: vi.fn(), verify: vi.fn(), logout: vi.fn() },
}))

import { ElMessage } from 'element-plus'
import { authApi } from '../../api'
import Login from './Login.vue'

const validateMock = vi.fn()

const elFormStub: any = {
  template: '<div><slot /></div>',
  setup(_props: any, { expose }: any) {
    expose({ validate: validateMock })
  },
}

const stubs: Record<string, any> = {
  'el-card': { template: '<div><slot name="header" /><slot /></div>' },
  'el-form': elFormStub,
  'el-form-item': { template: '<div><slot /></div>' },
  'el-input': {
    props: ['modelValue'],
    template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
  'el-button': { template: '<button type="button" @click="$emit(\'click\')"><slot /></button>' },
}

function mountLogin() {
  return mount(Login, { global: { stubs } })
}

describe('Login', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('渲染标题与登录按钮', () => {
    const wrapper = mountLogin()
    expect(wrapper.text()).toContain('AeroMachiningOS')
    expect(wrapper.text()).toContain('登录')
  })

  it('表单校验失败不执行登录', async () => {
    validateMock.mockResolvedValue(false)
    const wrapper = mountLogin()
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(authApi.login).not.toHaveBeenCalled()
    expect(pushMock).not.toHaveBeenCalled()
  })

  it('登录成功跳转首页并提示', async () => {
    validateMock.mockResolvedValue(true)
    ;(authApi.login as any).mockResolvedValue({
      data: { access_token: 'at', refresh_token: 'rt', user: { id: 'u1', username: 'u', displayName: '用户' } },
    })
    const wrapper = mountLogin()
    const inputs = wrapper.findAll('input')
    await inputs[0].setValue('u')
    await inputs[1].setValue('p')
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(authApi.login).toHaveBeenCalledWith('u', 'p')
    expect(pushMock).toHaveBeenCalledWith('/')
    expect(ElMessage.success).toHaveBeenCalled()
  })

  it('登录失败提示错误信息', async () => {
    validateMock.mockResolvedValue(true)
    ;(authApi.login as any).mockRejectedValue({ response: { data: { message: '用户名或密码错误' } } })
    const wrapper = mountLogin()
    const inputs = wrapper.findAll('input')
    await inputs[0].setValue('u')
    await inputs[1].setValue('p')
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(ElMessage.error).toHaveBeenCalledWith('用户名或密码错误')
  })
})
