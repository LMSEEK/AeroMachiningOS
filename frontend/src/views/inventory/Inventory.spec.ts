import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

vi.mock('../../api', () => ({
  inventoryApi: {
    findLots: vi.fn(),
    summary: vi.fn(),
    findStocktakes: vi.fn(),
    createStocktake: vi.fn(),
    changeStatus: vi.fn(),
    issue: vi.fn(),
    return: vi.fn(),
    findLot: vi.fn(),
    findTransactions: vi.fn(),
  },
  cocApi: {
    findCertificates: vi.fn(),
    createCertificate: vi.fn(),
    verifyCertificate: vi.fn(),
  },
}))

vi.mock('@element-plus/icons-vue', () => ({ Refresh: {} }))

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}))

import { inventoryApi } from '../../api'
import Inventory from './Inventory.vue'

const cardStub = { template: '<div><slot name="header" /><slot /></div>' }
const wrapStub = { template: '<div><slot /></div>' }

const stubs: Record<string, any> = {
  'el-row': wrapStub,
  'el-col': wrapStub,
  'el-card': cardStub,
  'el-table': true,
  'el-table-column': true,
  'el-tag': true,
  'el-button': true,
  'el-select': true,
  'el-option': true,
  'el-dialog': true,
  'el-drawer': true,
  'el-form': true,
  'el-form-item': true,
  'el-input': true,
  'el-input-number': true,
  'el-radio-group': true,
  'el-radio': true,
  'el-date-picker': true,
  'el-descriptions': true,
  'el-descriptions-item': true,
  'el-empty': true,
}

function mountInventory() {
  return mount(Inventory, {
    global: {
      stubs,
      directives: { loading: () => {} },
    },
  })
}

describe('Inventory', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ;(inventoryApi.findLots as any).mockResolvedValue({ data: [] })
    ;(inventoryApi.summary as any).mockResolvedValue({
      data: { totalQuantity: 99, materialStats: [{ materialId: 'm1' }] },
    })
  })

  it('渲染库存统计卡片与标题', () => {
    const wrapper = mountInventory()
    expect(wrapper.text()).toContain('在库批次总数')
    expect(wrapper.text()).toContain('在库数量合计')
    expect(wrapper.text()).toContain('涉及物料种类')
    expect(wrapper.text()).toContain('库存管理')
  })

  it('挂载后加载批次与汇总数据', async () => {
    const wrapper = mountInventory()
    await flushPromises()
    expect(inventoryApi.findLots).toHaveBeenCalled()
    expect(inventoryApi.summary).toHaveBeenCalled()
    expect(wrapper.text()).toContain('99')
  })
})
