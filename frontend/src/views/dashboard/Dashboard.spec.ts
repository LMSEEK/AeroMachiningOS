import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

vi.mock('../../api', () => ({
  dashboardApi: {
    stats: vi.fn(),
    production: vi.fn(),
    quality: vi.fn(),
    workOrderBreakdown: vi.fn(),
    recentActivities: vi.fn(),
  },
}))

import { dashboardApi } from '../../api'
import Dashboard from './Dashboard.vue'

// el-card 需要渲染 header 与默认插槽；其余复杂表格组件用 true 桩避免作用域插槽求值
const cardStub = { template: '<div><slot name="header" /><slot /></div>' }
const wrapStub = { template: '<div><slot /></div>' }

const stubs: Record<string, any> = {
  'el-row': wrapStub,
  'el-col': wrapStub,
  'el-card': cardStub,
  'el-icon': true,
  'el-progress': true,
  'el-divider': true,
  'el-button': true,
  'el-table': true,
  'el-table-column': true,
  'el-tag': true,
  User: true,
  Sell: true,
  Setting: true,
  Van: true,
  Warning: true,
}

function mountDashboard() {
  return mount(Dashboard, { global: { stubs } })
}

describe('Dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ;(dashboardApi.stats as any).mockResolvedValue({
      data: { totalCustomers: 12, totalSalesOrders: 5, totalProductionOrders: 3, activeWorkOrders: 7, pendingShipments: 2, pendingInspections: 1 },
    })
    ;(dashboardApi.production as any).mockResolvedValue({
      data: { totalPlanned: 100, totalCompleted: 80, totalGood: 72, totalDefect: 8, efficiency: '80.00', yieldRate: '90.00', orderCount: 4 },
    })
    ;(dashboardApi.quality as any).mockResolvedValue({
      data: { totalInspections: 10, passedCount: 8, failedCount: 1, pendingCount: 1, passRate: '80.00', ncrCount: 2 },
    })
    ;(dashboardApi.workOrderBreakdown as any).mockResolvedValue({
      data: [{ status: 'RUNNING', count: 7 }],
    })
    ;(dashboardApi.recentActivities as any).mockResolvedValue({ data: [] })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('渲染关键区块标题', () => {
    const wrapper = mountDashboard()
    expect(wrapper.text()).toContain('生产概览')
    expect(wrapper.text()).toContain('质量概览')
    expect(wrapper.text()).toContain('快捷操作')
    expect(wrapper.text()).toContain('客户数量')
    expect(wrapper.text()).toContain('待发货')
  })

  it('挂载后加载并展示统计数据', async () => {
    const wrapper = mountDashboard()
    await flushPromises()
    expect(dashboardApi.stats).toHaveBeenCalled()
    expect(wrapper.text()).toContain('12')
    expect(wrapper.text()).toContain('计划完成率')
    expect(wrapper.text()).toContain('生产中')
  })

  it('单个区块请求失败时保留其他区块已加载的数据', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    ;(dashboardApi.workOrderBreakdown as any).mockRejectedValue(new Error('服务暂不可用'))

    const wrapper = mountDashboard()
    await flushPromises()

    expect(wrapper.text()).toContain('12')
    expect(wrapper.text()).toContain('80.00%')
    expect(wrapper.text()).toContain('检验总数')
    expect(wrapper.text()).toContain('NCR数量')
    expect(console.error).toHaveBeenCalledWith(
      'Failed to fetch dashboard work orders:',
      expect.any(Error),
    )
  })
})
