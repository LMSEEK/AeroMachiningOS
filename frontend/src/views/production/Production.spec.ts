import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

vi.mock('../../api', () => ({
  productionOrderApi: {
    findAll: vi.fn(),
    findWorkOrders: vi.fn(),
    exportWorkOrdersCsv: vi.fn(),
    getWorkHoursSummary: vi.fn(),
    release: vi.fn(),
    startWorkOrder: vi.fn(),
    pauseWorkOrder: vi.fn(),
    resumeWorkOrder: vi.fn(),
    completeWorkOrder: vi.fn(),
    cancelWorkOrder: vi.fn(),
    releaseFromHold: vi.fn(),
    holdWorkOrder: vi.fn(),
    scrapWorkOrder: vi.fn(),
    dispatchWorkOrder: vi.fn(),
    reportProduction: vi.fn(),
    bindMaterialLot: vi.fn(),
    consumeLot: vi.fn(),
  },
  inventoryApi: { findLots: vi.fn() },
  employeeApi: { findAll: vi.fn() },
}))

vi.mock('@element-plus/icons-vue', () => ({ Refresh: {} }))

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
  ElMessageBox: { confirm: vi.fn(), prompt: vi.fn() },
}))

import { productionOrderApi, employeeApi } from '../../api'
import Production from './Production.vue'

const cardStub = { template: '<div><slot name="header" /><slot /></div>' }
const wrapStub = { template: '<div><slot /></div>' }

const stubs: Record<string, any> = {
  'el-tabs': wrapStub,
  'el-tab-pane': wrapStub,
  'el-card': cardStub,
  'el-table': true,
  'el-table-column': true,
  'el-tag': true,
  'el-button': true,
  'el-select': true,
  'el-option': true,
  'el-dialog': true,
  'el-form': true,
  'el-form-item': true,
  'el-input': true,
  'el-input-number': true,
  'el-tooltip': true,
  'el-divider': true,
  'el-empty': true,
}

function mountProduction() {
  return mount(Production, {
    global: {
      stubs,
      directives: { loading: () => {} },
    },
  })
}

describe('Production', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ;(productionOrderApi.findAll as any).mockResolvedValue({ data: [] })
    ;(productionOrderApi.findWorkOrders as any).mockResolvedValue({ data: [] })
    ;(employeeApi.findAll as any).mockResolvedValue({ data: [] })
  })

  it('渲染生产订单与工单区块', () => {
    const wrapper = mountProduction()
    expect(wrapper.text()).toContain('生产订单')
    expect(wrapper.text()).toContain('工单')
  })

  it('挂载后加载生产订单与在职操作员', async () => {
    const wrapper = mountProduction()
    await flushPromises()
    expect(productionOrderApi.findAll).toHaveBeenCalled()
    expect(employeeApi.findAll).toHaveBeenCalledWith({ status: 'ACTIVE' })
    expect(wrapper.text()).toContain('生产订单')
  })
})
