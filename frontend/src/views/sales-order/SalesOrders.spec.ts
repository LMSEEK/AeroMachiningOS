import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

vi.mock('../../api', () => ({
  salesOrderApi: { findAll: vi.fn(), create: vi.fn(), update: vi.fn() },
  customerApi: { findAll: vi.fn() },
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), error: vi.fn() },
}))

import { salesOrderApi, customerApi } from '../../api'
import SalesOrders from './SalesOrders.vue'

const cardStub = { template: '<div><slot name="header" /><slot /></div>' }
const buttonStub = { template: '<button><slot /></button>' }

const stubs: Record<string, any> = {
  'el-card': cardStub,
  'el-button': buttonStub,
  'el-table': true,
  'el-table-column': true,
  'el-tag': true,
  'el-dialog': true,
  'el-form': true,
  'el-form-item': true,
  'el-select': true,
  'el-option': true,
  'el-input': true,
  'el-input-number': true,
  'el-date-picker': true,
}

function mountSalesOrders() {
  return mount(SalesOrders, {
    global: {
      stubs,
      directives: { loading: () => {} },
    },
  })
}

describe('SalesOrders', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ;(salesOrderApi.findAll as any).mockResolvedValue({ data: [] })
    ;(customerApi.findAll as any).mockResolvedValue({ data: [] })
  })

  it('渲染销售订单标题与新建按钮', () => {
    const wrapper = mountSalesOrders()
    expect(wrapper.text()).toContain('销售订单')
    expect(wrapper.text()).toContain('新建订单')
  })

  it('挂载后并行加载订单与客户', async () => {
    mountSalesOrders()
    await flushPromises()
    expect(salesOrderApi.findAll).toHaveBeenCalled()
    expect(customerApi.findAll).toHaveBeenCalled()
  })
})
