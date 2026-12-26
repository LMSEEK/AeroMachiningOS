import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const { apiMock, elMsgMock, elBoxMock } = vi.hoisted(() => ({
  apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
  elMsgMock: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
  elBoxMock: { confirm: vi.fn().mockResolvedValue('confirm'), alert: vi.fn().mockResolvedValue('ok') },
}))

vi.mock('../../api', () => ({ default: apiMock }))

vi.mock('element-plus', () => ({
  ElMessage: elMsgMock,
  ElMessageBox: elBoxMock,
}))

import { ElMessage, ElMessageBox } from 'element-plus'
import Gantt from './Gantt.vue'

const wrapStub = { template: '<div><slot /></div>' }
const stubs: Record<string, any> = {
  'el-card': { template: '<div><slot name="header" /><slot /></div>' },
  'el-date-picker': true,
  'el-button': { template: '<button @click="$emit(\'click\')"><slot /></button>' },
  'el-tag': true,
  'el-dropdown': wrapStub,
  'el-dropdown-menu': wrapStub,
  'el-dropdown-item': wrapStub,
  'el-dialog': true,
  'el-form': wrapStub,
  'el-form-item': wrapStub,
  'el-select': true,
  'el-option': true,
  'el-empty': true,
}

function mountGantt() {
  return mount(Gantt, { global: { stubs, directives: { loading: () => {} } } })
}

describe('Gantt 排程甘特图 - 设备故障/修复', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiMock.get.mockResolvedValue({
      data: {
        equipments: [
          { id: 'eq1', code: 'EQ001', name: '五轴#1', status: 'ACTIVE' },
          { id: 'eq2', code: 'EQ003', name: '热处理炉#1', status: 'FAULT' },
        ],
        bars: [],
      },
    })
  })

  it('挂载后调用 /scheduling/gantt 加载数据', async () => {
    const wrapper = mountGantt()
    await flushPromises()
    expect(apiMock.get).toHaveBeenCalledWith('/scheduling/gantt', expect.any(Object))
  })

  it('triggerFault 确认后调 POST /equipment/:id/fault', async () => {
    apiMock.post.mockResolvedValue({
      data: {
        equipment: { code: 'EQ001', name: '五轴#1', oldStatus: 'ACTIVE', newStatus: 'FAULT' },
        cancelledCount: 2, cancelled: [], pausedCount: 1, paused: [],
      },
    })
    const wrapper = mountGantt()
    await flushPromises()
    const vm = wrapper.vm as any
    await vm.triggerFault({ id: 'eq1', code: 'EQ001', name: '五轴#1' })
    await flushPromises()
    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(apiMock.post).toHaveBeenCalledWith('/scheduling/equipment/eq1/fault', { reason: '设备故障停机' })
    expect(ElMessageBox.alert).toHaveBeenCalled()
  })

  it('用户取消故障确认时不调接口', async () => {
    ;(ElMessageBox.confirm as any).mockRejectedValueOnce('cancel')
    const wrapper = mountGantt()
    await flushPromises()
    const vm = wrapper.vm as any
    await vm.triggerFault({ id: 'eq1', code: 'EQ001', name: '五轴#1' })
    await flushPromises()
    expect(apiMock.post).not.toHaveBeenCalled()
  })

  it('repairEquipment 调 POST /equipment/:id/repair 并提示成功', async () => {
    apiMock.post.mockResolvedValue({ data: { success: true } })
    const wrapper = mountGantt()
    await flushPromises()
    const vm = wrapper.vm as any
    await vm.repairEquipment({ id: 'eq2', code: 'EQ003', name: '热处理炉#1' })
    await flushPromises()
    expect(apiMock.post).toHaveBeenCalledWith('/scheduling/equipment/eq2/repair')
    expect(ElMessage.success).toHaveBeenCalled()
  })

  it('onEqCommand 路由 fault 到 triggerFault', async () => {
    apiMock.post.mockResolvedValue({ data: { cancelledCount: 0, cancelled: [], pausedCount: 0, paused: [] } })
    const wrapper = mountGantt()
    await flushPromises()
    const vm = wrapper.vm as any
    await vm.onEqCommand('fault', { id: 'eq1', code: 'EQ001', name: '五轴#1' })
    await flushPromises()
    expect(apiMock.post).toHaveBeenCalledWith('/scheduling/equipment/eq1/fault', expect.any(Object))
  })

  it('onEqCommand 路由 repair 到 repairEquipment', async () => {
    apiMock.post.mockResolvedValue({ data: { success: true } })
    const wrapper = mountGantt()
    await flushPromises()
    const vm = wrapper.vm as any
    await vm.onEqCommand('repair', { id: 'eq2', code: 'EQ003', name: '热处理炉#1' })
    await flushPromises()
    expect(apiMock.post).toHaveBeenCalledWith('/scheduling/equipment/eq2/repair')
  })
})
