import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const { purchaseOrderApiMock, supplierApiMock, materialApiMock, elMsgMock, elBoxMock } = vi.hoisted(() => ({
  purchaseOrderApiMock: {
    findAll: vi.fn(), create: vi.fn(), createItem: vi.fn(), submit: vi.fn(),
    approve: vi.fn(), reject: vi.fn(), receive: vi.fn(), exportCsv: vi.fn(),
  },
  supplierApiMock: { findAll: vi.fn().mockResolvedValue({ data: [] }) },
  materialApiMock: { findAll: vi.fn().mockResolvedValue({ data: [] }) },
  elMsgMock: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  elBoxMock: { alert: vi.fn().mockResolvedValue('ok'), confirm: vi.fn(), prompt: vi.fn().mockResolvedValue({ value: '' }) },
}))

vi.mock('../../api', () => ({
  purchaseOrderApi: purchaseOrderApiMock,
  supplierApi: supplierApiMock,
  materialApi: materialApiMock,
}))

vi.mock('element-plus', () => ({
  ElMessage: elMsgMock,
  ElMessageBox: elBoxMock,
}))

import { ElMessage, ElMessageBox } from 'element-plus'
import Purchase from './Purchase.vue'

const wrapStub = { template: '<div><slot /></div>' }
const stubs: Record<string, any> = {
  'el-card': { template: '<div><slot name="header" /><slot /></div>' },
  'el-table': true,
  'el-table-column': true,
  'el-tag': true,
  'el-button': { template: '<button @click="$emit(\'click\')"><slot /></button>' },
  'el-progress': true,
  'el-empty': true,
  'el-dialog': true,
  'el-drawer': true,
  'el-form': wrapStub,
  'el-form-item': wrapStub,
  'el-input': true,
  'el-input-number': true,
  'el-select': true,
  'el-option': true,
  'el-date-picker': true,
  'el-switch': true,
  'el-radio-group': wrapStub,
  'el-radio': wrapStub,
  'el-alert': true,
  'el-descriptions': true,
  'el-descriptions-item': true,
  'el-row': wrapStub,
  'el-col': wrapStub,
  'el-divider': true,
}

function mountPurchase() {
  return mount(Purchase, { global: { stubs, directives: { loading: () => {} } } })
}

describe('采购单金额分级审批', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    purchaseOrderApiMock.findAll.mockResolvedValue({ data: [] })
  })

  it('挂载后加载采购订单列表', async () => {
    const wrapper = mountPurchase()
    await flushPromises()
    expect(purchaseOrderApiMock.findAll).toHaveBeenCalled()
  })

  it('小额提交（<5000）后端返回 AUTO_APPROVED，弹窗显示免审', async () => {
    purchaseOrderApiMock.submit.mockResolvedValue({
      data: { totalAmount: 1000, approvalLevel: 'AUTO_APPROVED' },
    })
    const wrapper = mountPurchase()
    await flushPromises()
    // 通过 vm 调用组件内函数（表格被 stub，按钮找不到）
    const vm = wrapper.vm as any
    await vm.submitOrder({ id: 'po1', poNo: 'PO-001' })
    await flushPromises()
    expect(purchaseOrderApiMock.submit).toHaveBeenCalledWith('po1')
    expect(ElMessageBox.alert).toHaveBeenCalled()
    const alertArg = (ElMessageBox.alert as any).mock.calls[0][0]
    expect(alertArg).toContain('小额免审')
  })

  it('大额提交（>=50000）返回 GENERAL_MANAGER，弹窗显示待总经理审批', async () => {
    purchaseOrderApiMock.submit.mockResolvedValue({
      data: { totalAmount: 100000, approvalLevel: 'GENERAL_MANAGER' },
    })
    const wrapper = mountPurchase()
    await flushPromises()
    const vm = wrapper.vm as any
    await vm.submitOrder({ id: 'po1', poNo: 'PO-001' })
    await flushPromises()
    const alertArg = (ElMessageBox.alert as any).mock.calls[0][0]
    expect(alertArg).toContain('待总经理审批')
  })

  it('中等金额提交返回 SUPERVISOR，弹窗显示待主管审批', async () => {
    purchaseOrderApiMock.submit.mockResolvedValue({
      data: { totalAmount: 10000, approvalLevel: 'SUPERVISOR' },
    })
    const wrapper = mountPurchase()
    await flushPromises()
    const vm = wrapper.vm as any
    await vm.submitOrder({ id: 'po1', poNo: 'PO-001' })
    await flushPromises()
    const alertArg = (ElMessageBox.alert as any).mock.calls[0][0]
    expect(alertArg).toContain('待主管审批')
  })

  it('驳回调用 reject 接口并提示', async () => {
    purchaseOrderApiMock.reject.mockResolvedValue({ data: {} })
    const wrapper = mountPurchase()
    await flushPromises()
    const vm = wrapper.vm as any
    await vm.rejectOrder({ id: 'po1', poNo: 'PO-001' })
    await flushPromises()
    expect(ElMessageBox.prompt).toHaveBeenCalled()
    expect(purchaseOrderApiMock.reject).toHaveBeenCalledWith('po1', undefined)
    expect(ElMessage.success).toHaveBeenCalledWith('已驳回，可修改后重新提交')
  })

  it('审批调用 approve 接口', async () => {
    purchaseOrderApiMock.approve.mockResolvedValue({ data: {} })
    const wrapper = mountPurchase()
    await flushPromises()
    const vm = wrapper.vm as any
    await vm.approveOrder({ id: 'po1' })
    await flushPromises()
    expect(purchaseOrderApiMock.approve).toHaveBeenCalledWith('po1')
    expect(ElMessage.success).toHaveBeenCalledWith('采购订单审批通过')
  })
})
