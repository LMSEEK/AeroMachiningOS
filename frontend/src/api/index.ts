import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000',
  timeout: 30000,
})

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// 防止并发 401 触发多次刷新：共享同一个刷新请求
let isRefreshing = false
let refreshPromise: Promise<string> | null = null

function clearAuth() {
  localStorage.removeItem('access_token')
  localStorage.removeItem('refresh_token')
}

async function refreshAccessToken(): Promise<string> {
  const refreshToken = localStorage.getItem('refresh_token')
  if (!refreshToken) throw new Error('缺少刷新令牌')
  // 使用原生 axios 实例，避免刷新请求自身触发拦截器递归
  const res = await axios.post(`${api.defaults.baseURL}/auth/refresh`, {
    refresh_token: refreshToken,
  })
  const { access_token, refresh_token } = res.data
  localStorage.setItem('access_token', access_token)
  localStorage.setItem('refresh_token', refresh_token)
  return access_token
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config
    const status = error.response?.status

    // 401：尝试用刷新令牌换新访问令牌并重试原请求
    if (status === 401 && original && !original._retry) {
      original._retry = true
      try {
        if (!isRefreshing) {
          isRefreshing = true
          refreshPromise = refreshAccessToken()
        }
        const newToken = await refreshPromise!
        original.headers.Authorization = `Bearer ${newToken}`
        return api(original)
      } catch {
        clearAuth()
        window.location.href = '/login'
        return Promise.reject(error)
      } finally {
        isRefreshing = false
        refreshPromise = null
      }
    }

    if (status === 401) {
      clearAuth()
      window.location.href = '/login'
    }

    return Promise.reject(error)
  }
)

export default api

export const authApi = {
  login: (username: string, password: string) =>
    api.post('/auth/login', { username, password }),
  verify: () => api.get('/auth/verify'),
  logout: (refreshToken: string) =>
    api.post('/auth/logout', { refresh_token: refreshToken }),
}

export const filesApi = {
  /** 上传文件到对象存储，返回 { key, bucket, size, contentType, url } */
  upload: (file: File, folder?: string) => {
    const formData = new FormData()
    formData.append('file', file)
    return api.post('/files/upload', formData, {
      params: folder ? { folder } : undefined,
    })
  },
  /** 为已上传对象生成临时下载链接 */
  getUrl: (key: string) => api.get('/files/url', { params: { key } }),
}

export const userApi = {
  findAll: () => api.get('/users'),
  findOne: (id: string) => api.get(`/users/${id}`),
  create: (data: any) => api.post('/users', data),
  update: (id: string, data: any) => api.patch(`/users/${id}`, data),
  delete: (id: string) => api.delete(`/users/${id}`),
  roles: () => api.get('/users/roles'),
  resetPassword: (id: string, newPassword: string) =>
    api.patch(`/users/${id}/password`, { newPassword }),
}

export const auditApi = {
  getLogs: (params?: any) => api.get('/audit/logs', { params }),
  /** 一键导出审核证据包（自包含 HTML 报告） */
  exportEvidencePackage: () => api.get('/audit/evidence-package', { responseType: 'blob' }),
  /** 导出审计日志 CSV */
  exportLogsCsv: (params?: any) => api.get('/audit/logs/export', { params, responseType: 'blob' }),
}

export const retentionApi = {
  getConfig: () => api.get('/retention/config'),
  getRecords: (params?: any) => api.get('/retention/records', { params }),
}

export const employeeApi = {
  findAll: (params?: any) => api.get('/employees', { params }),
  findOne: (id: string) => api.get(`/employees/${id}`),
  create: (data: any) => api.post('/employees', data),
  update: (id: string, data: any) => api.patch(`/employees/${id}`, data),
  delete: (id: string) => api.delete(`/employees/${id}`),
}

export const customerApi = {
  findAll: (params?: any) => api.get('/customers', { params }),
  findOne: (id: string) => api.get(`/customers/${id}`),
  create: (data: any) => api.post('/customers', data),
  update: (id: string, data: any) => api.patch(`/customers/${id}`, data),
  delete: (id: string) => api.delete(`/customers/${id}`),
}

export const materialApi = {
  findAll: (params?: any) => api.get('/materials', { params }),
  findOne: (id: string) => api.get(`/materials/${id}`),
  create: (data: any) => api.post('/materials', data),
  update: (id: string, data: any) => api.patch(`/materials/${id}`, data),
  delete: (id: string) => api.delete(`/materials/${id}`),
}

export const equipmentApi = {
  findAll: (params?: any) => api.get('/equipment', { params }),
  findOne: (id: string) => api.get(`/equipment/${id}`),
  findByNo: (no: string) => api.get(`/equipment/no/${no}`),
  create: (data: any) => api.post('/equipment', data),
  update: (id: string, data: any) => api.patch(`/equipment/${id}`, data),
  delete: (id: string) => api.delete(`/equipment/${id}`),
  /** 保养计划 */
  createMaintenancePlan: (data: any) => api.post('/equipment/maintenance-plans', data),
  findMaintenancePlans: (params?: any) =>
    api.get('/equipment/maintenance-plans', { params }),
  findOverduePlans: () => api.get('/equipment/maintenance/overdue'),
  /** 执行保养 */
  executeMaintenance: (equipmentId: string, data: any) =>
    api.post(`/equipment/${equipmentId}/maintenance`, data),
  findMaintenanceRecords: (equipmentId: string) =>
    api.get(`/equipment/${equipmentId}/maintenance-records`),
}

export const gaugeApi = {
  findAll: (params?: any) => api.get('/gauges', { params }),
  findOne: (id: string) => api.get(`/gauges/${id}`),
  create: (data: any) => api.post('/gauges', data),
  update: (id: string, data: any) => api.patch(`/gauges/${id}`, data),
  scrap: (id: string) => api.delete(`/gauges/${id}`),
  findOverdue: () => api.get('/gauges/overdue'),
  calibrate: (id: string, data: any) => api.post(`/gauges/${id}/calibrate`, data),
  findRecords: (id: string) => api.get(`/gauges/${id}/calibration-records`),
}

export const workCenterApi = {
  findAll: (params?: any) => api.get('/work-centers', { params }),
  findOne: (id: string) => api.get(`/work-centers/${id}`),
  create: (data: any) => api.post('/work-centers', data),
  update: (id: string, data: any) => api.patch(`/work-centers/${id}`, data),
  deactivate: (id: string) => api.delete(`/work-centers/${id}`),
  getCapacityLoad: () => api.get('/work-centers/capacity-load'),
}

export const supplierApi = {
  findAll: (params?: any) => api.get('/suppliers', { params }),
  findOne: (id: string) => api.get(`/suppliers/${id}`),
  create: (data: any) => api.post('/suppliers', data),
  update: (id: string, data: any) => api.patch(`/suppliers/${id}`, data),
  delete: (id: string) => api.delete(`/suppliers/${id}`),
  findApprovals: (id: string) => api.get(`/suppliers/${id}/approvals`),
  createApproval: (id: string, data: any) => api.post(`/suppliers/${id}/approvals`, data),
  updateApproval: (approvalId: string, data: any) =>
    api.patch(`/suppliers/approvals/${approvalId}`, data),
  revokeApproval: (approvalId: string) => api.delete(`/suppliers/approvals/${approvalId}`),
  requalifyApproval: (approvalId: string, data: any) =>
    api.post(`/suppliers/approvals/${approvalId}/requalify`, data),
  findRequalifications: (approvalId: string) =>
    api.get(`/suppliers/approvals/${approvalId}/requalifications`),
  findExpiringApprovals: (days = 30) =>
    api.get('/suppliers/approvals/expiring', { params: { days } }),
  /** 供应商绩效清单 */
  performance: () => api.get('/suppliers/performance'),
  supplierPerformance: (id: string) => api.get(`/suppliers/${id}/performance`),
  /** SCAR 纠正措施 */
  findScars: (params?: any) => api.get('/suppliers/scars', { params }),
  createScar: (data: any) => api.post('/suppliers/scars', data),
  updateScar: (id: string, data: any) => api.patch(`/suppliers/scars/${id}`, data),
}

export const productApi = {
  findAll: (params?: any) => api.get('/products', { params }),
  findOne: (id: string) => api.get(`/products/${id}`),
  findByCode: (code: string) => api.get(`/products/code/${code}`),
  create: (data: any) => api.post('/products', data),
  update: (id: string, data: any) => api.patch(`/products/${id}`, data),
  delete: (id: string) => api.delete(`/products/${id}`),
  createRevision: (data: any) => api.post('/products/revisions', data),
  updateRevision: (id: string, data: any) => api.patch(`/products/revisions/${id}`, data),
  getRevisions: (productId: string) => api.get(`/products/${productId}/revisions`),
}

export const salesOrderApi = {
  findAll: (params?: any) => api.get('/sales-orders', { params }),
  findOne: (id: string) => api.get(`/sales-orders/${id}`),
  findByOrderNo: (orderNo: string) => api.get(`/sales-orders/order-no/${orderNo}`),
  create: (data: any) => api.post('/sales-orders', data),
  update: (id: string, data: any) => api.patch(`/sales-orders/${id}`, data),
  submitReview: (id: string) => api.post(`/sales-orders/${id}/submit-review`),
  release: (id: string) => api.post(`/sales-orders/${id}/release`),
  close: (id: string) => api.post(`/sales-orders/${id}/close`),
  generateProduction: (id: string) => api.post(`/sales-orders/${id}/generate-production`),
}

export const productionOrderApi = {
  findAll: (params?: any) => api.get('/production/production-orders', { params }),
  findOne: (id: string) => api.get(`/production/production-orders/${id}`),
  create: (data: any) => api.post('/production/production-orders', data),
  release: (id: string) => api.post(`/production/production-orders/${id}/release`),
  findWorkOrders: (params?: any) => api.get('/production/work-orders', { params }),
  findWorkOrder: (id: string) => api.get(`/production/work-orders/${id}`),
  createWorkOrder: (data: any) => api.post('/production/work-orders', data),
  dispatchWorkOrder: (id: string, operatorId?: string) =>
    api.post(`/production/work-orders/${id}/dispatch`, { operatorId }),
  startWorkOrder: (id: string) => api.post(`/production/work-orders/${id}/start`),
  pauseWorkOrder: (id: string) => api.post(`/production/work-orders/${id}/pause`),
  resumeWorkOrder: (id: string) => api.post(`/production/work-orders/${id}/resume`),
  holdWorkOrder: (id: string, reason?: string) =>
    api.post(`/production/work-orders/${id}/hold`, { reason }),
  releaseFromHold: (id: string) =>
    api.post(`/production/work-orders/${id}/release-from-hold`),
  completeWorkOrder: (id: string) => api.post(`/production/work-orders/${id}/complete`),
  scrapWorkOrder: (id: string, reason?: string) =>
    api.post(`/production/work-orders/${id}/scrap`, { reason }),
  cancelWorkOrder: (id: string) => api.post(`/production/work-orders/${id}/cancel`),
  bindMaterialLot: (id: string, materialLotId: string) =>
    api.post(`/production/work-orders/${id}/bind-material-lot`, { materialLotId }),
  /** 工单批次消耗（支持多批次） */
  consumeLot: (id: string, data: { materialLotId: string; quantity: number; remarks?: string }) =>
    api.post(`/production/work-orders/${id}/consume-lot`, data),
  reportProduction: (data: any) => api.post('/production/reports', data),
  /** 工时差异汇总（按工作中心） */
  getWorkHoursSummary: (params?: any) =>
    api.get('/production/work-hours/summary', { params }),
  /** 工单列表 CSV 导出 */
  exportWorkOrdersCsv: (params?: any) =>
    api.get('/production/export/work-orders', { params, responseType: 'blob' }),
}

export const rfqApi = {
  findAll: (params?: any) => api.get('/rfqs', { params }),
  findOne: (id: string) => api.get(`/rfqs/${id}`),
  create: (data: any) => api.post('/rfqs', data),
  submitReview: (id: string, department: string, data: any) =>
    api.post(`/rfqs/${id}/reviews`, { department, ...data }),
}

export const quoteApi = {
  findAll: (params?: any) => api.get('/quotes', { params }),
  findOne: (id: string) => api.get(`/quotes/${id}`),
  create: (data: any) => api.post('/quotes', data),
  update: (id: string, data: any) => api.patch(`/quotes/${id}`, data),
  submit: (id: string) => api.post(`/quotes/${id}/submit`),
  approve: (id: string) => api.post(`/quotes/${id}/approve`),
  convertToSalesOrder: (
    id: string,
    data?: { customerPoNo?: string; requiredDate?: string; paymentTerms?: string; deliveryAddress?: string },
  ) => api.post(`/quotes/${id}/convert-to-sales-order`, data || {}),
}

export const purchaseOrderApi = {
  findAll: (params?: any) => api.get('/procurement/purchase-orders', { params }),
  findOne: (id: string) => api.get(`/procurement/purchase-orders/${id}`),
  create: (data: any) => api.post('/procurement/purchase-orders', data),
  update: (id: string, data: any) => api.patch(`/procurement/purchase-orders/${id}`, data),
  submit: (id: string) => api.post(`/procurement/purchase-orders/${id}/submit`),
  approve: (id: string) => api.post(`/procurement/purchase-orders/${id}/approve`),
  reject: (id: string, reason?: string) => api.post(`/procurement/purchase-orders/${id}/reject`, { reason }),
  receive: (id: string, items: any[]) => api.post(`/procurement/purchase-orders/${id}/receive`, { items }),
  createItem: (data: { purchaseOrderId: string; materialId: string; quantity: number; unitPrice: number }) =>
    api.post('/procurement/purchase-order-items', data),
  /** 采购订单明细 CSV 导出 */
  exportCsv: () => api.get('/procurement/export/purchase-orders', { responseType: 'blob' }),
  /** MRP 一键生成采购单 */
  generateFromMrp: (items: any[]) => api.post('/procurement/purchase-orders/generate-from-mrp', { items }),
}

export const inventoryApi = {
  findLots: (params?: any) => api.get('/inventory/lots', { params }),
  findLot: (id: string) => api.get(`/inventory/lots/${id}`),
  createLot: (data: any) => api.post('/inventory/lots', data),
  /** 批次状态变更：在库 / 冻结 / 隔离 */
  changeStatus: (lotId: string, status: string, reason?: string) =>
    api.patch(`/inventory/lots/${lotId}/status`, { status, reason }),
  /** 生产领料出库 */
  issue: (lotId: string, quantity: number, notes?: string) =>
    api.post(`/inventory/lots/${lotId}/issue`, { quantity, notes }),
  /** 生产退料入库 */
  return: (lotId: string, quantity: number, notes?: string) =>
    api.post(`/inventory/lots/${lotId}/return`, { quantity, notes }),
  findTransactions: (params?: any) => api.get('/inventory/transactions', { params }),
  summary: () => api.get('/inventory/summary'),
  /** 库存盘点：按实盘数量调整库存 */
  createStocktake: (data: { items: { lotId: string; actualQty: number }[]; remarks?: string }) =>
    api.post('/inventory/stocktakes', data),
  findStocktakes: () => api.get('/inventory/stocktakes'),
  findStocktake: (id: string) => api.get(`/inventory/stocktakes/${id}`),
}

export const qualityApi = {
  findRecords: (params?: any) => api.get('/quality/inspections', { params }),
  findRecord: (id: string) => api.get(`/quality/inspections/${id}`),
  create: (data: any) => api.post('/quality/inspections', data),
  /** 关键特性 SPC：Cp/Cpk、Pp/Ppk 与控制图 */
  getSpc: (characteristicId: string) =>
    api.get(`/quality/spc/characteristic/${characteristicId}`),
  /** SPC 过程能力清单（按特性聚合，支持工序与日期过滤） */
  spcCapability: (params?: any) => api.get('/quality/spc/capability', { params }),
  /** SPC 单特性趋势（子组均值/极差与控制限） */
  spcTrend: (characteristicId: string, params?: any) =>
    api.get('/quality/spc/trend', { params: { ...params, characteristicId } }),
  /** 审批：defects 为空数组=合格通过；有缺陷=不合格（自动 HOLD + 建 NCR） */
  approve: (id: string, defects: any[] = [], password?: string) =>
    api.post(`/quality/inspections/${id}/approve`, { defects, password }),
  /** 让步放行 */
  waive: (id: string, remarks?: string, password?: string) =>
    api.post(`/quality/inspections/${id}/waive`, { remarks, password }),
  /** 返工放行 */
  reject: (id: string, remarks?: string) =>
    api.post(`/quality/inspections/${id}/reject`, { remarks }),
  findNonconformances: (params?: any) => api.get('/quality/nonconformances', { params }),
  updateNonconformance: (id: string, data: { disposition?: string; status?: string }) =>
    api.patch(`/quality/nonconformances/${id}`, data),
  /** MRB 处置：返工/返修可自动创建返工工单 */
  mrbDisposition: (id: string, data: any) => api.post(`/quality/nonconformances/${id}/mrb`, data),
  /** 关闭 NCR（返工/返修需复检合格） */
  closeNonconformance: (id: string, remarks?: string, password?: string) =>
    api.post(`/quality/nonconformances/${id}/close`, { remarks, password }),
}

export const nadcapApi = {
  // 炉温均匀性 TUS
  listTus: (params?: any) => api.get('/nadcap/tus', { params }),
  createTus: (data: any) => api.post('/nadcap/tus', data),
  // 槽液分析
  listTank: (params?: any) => api.get('/nadcap/tank', { params }),
  createTank: (data: any) => api.post('/nadcap/tank', data),
  // NDT 人员资格
  listNdt: (params?: any) => api.get('/nadcap/ndt', { params }),
  createNdt: (data: any) => api.post('/nadcap/ndt', data),
  // 到期预警
  getExpiring: (daysAhead?: number) => api.get('/nadcap/expiring', { params: { daysAhead } }),
}

export const faiApi = {
  findAll: (params?: any) => api.get('/quality/fai', { params }),
  findOne: (id: string) => api.get(`/quality/fai/${id}`),
  check: (productRevisionId: string) =>
    api.get('/quality/fai/check', { params: { productRevisionId } }),
  create: (data: any) => api.post('/quality/fai', data),
  update: (id: string, data: any) => api.patch(`/quality/fai/${id}`, data),
  addCharacteristic: (id: string, data: any) =>
    api.post(`/quality/fai/${id}/characteristics`, data),
  updateCharacteristic: (id: string, characteristicId: string, data: any) =>
    api.patch(`/quality/fai/${id}/characteristics/${characteristicId}`, data),
  deleteCharacteristic: (id: string, characteristicId: string) =>
    api.delete(`/quality/fai/${id}/characteristics/${characteristicId}`),
  addProcess: (id: string, data: any) => api.post(`/quality/fai/${id}/processes`, data),
  updateProcess: (id: string, processId: string, data: any) =>
    api.patch(`/quality/fai/${id}/processes/${processId}`, data),
  submit: (id: string) => api.post(`/quality/fai/${id}/submit`),
  approve: (id: string, password?: string) =>
    api.post(`/quality/fai/${id}/approve`, { password }),
  reject: (id: string, reason: string) => api.post(`/quality/fai/${id}/reject`, { reason }),
}

export const iqcApi = {
  findAll: (params?: any) => api.get('/quality/iqc', { params }),
  findOne: (id: string) => api.get(`/quality/iqc/${id}`),
  addItem: (id: string, data: any) => api.post(`/quality/iqc/${id}/items`, data),
  updateItem: (id: string, itemId: string, data: any) =>
    api.patch(`/quality/iqc/${id}/items/${itemId}`, data),
  deleteItem: (id: string, itemId: string) => api.delete(`/quality/iqc/${id}/items/${itemId}`),
  complete: (
    id: string,
    data: { result: 'PASSED' | 'FAILED' | 'WAIVED'; remarks?: string; waiveReason?: string },
  ) => api.post(`/quality/iqc/${id}/complete`, data),
  getPlans: (materialId?: string) =>
    api.get('/quality/iqc/plans', { params: materialId ? { materialId } : undefined }),
  createPlan: (data: any) => api.post('/quality/iqc/plans', data),
  updatePlan: (id: string, data: any) => api.patch(`/quality/iqc/plans/${id}`, data),
  deletePlan: (id: string) => api.delete(`/quality/iqc/plans/${id}`),
}

export const cocApi = {
  findCertificates: (params?: { lotId?: string; verified?: string }) =>
    api.get('/quality/coc/certificates', { params }),
  createCertificate: (data: any) => api.post('/quality/coc/certificates', data),
  verifyCertificate: (id: string, data: { verified?: boolean; remarks?: string }) =>
    api.post(`/quality/coc/certificates/${id}/verify`, data),
  findReports: (params?: { status?: string }) => api.get('/quality/coc/suspicious-reports', { params }),
  createReport: (data: { lotId: string; description: string; supplierId?: string }) =>
    api.post('/quality/coc/suspicious-reports', data),
  closeReport: (id: string, data: { status?: string; disposition?: string; remarks?: string }) =>
    api.post(`/quality/coc/suspicious-reports/${id}/close`, data),
}

export const traceabilityApi = {
  /** 统一检索：自动识别批次/炉批号/工单/销售订单 */
  search: (keyword: string) => api.get('/traceability/search', { params: { keyword } }),
  byLot: (lotNo: string) => api.get(`/traceability/lot/${encodeURIComponent(lotNo)}`),
  byHeat: (heatNo: string) => api.get(`/traceability/heat/${encodeURIComponent(heatNo)}`),
  byWorkOrder: (workOrderNo: string) =>
    api.get(`/traceability/work-order/${encodeURIComponent(workOrderNo)}`),
  bySalesOrder: (orderNo: string) =>
    api.get(`/traceability/sales-order/${encodeURIComponent(orderNo)}`),
  /** 单件序列号全链追溯 */
  bySerial: (serialNo: string) =>
    api.get(`/traceability/units/${encodeURIComponent(serialNo)}`),
}

export const mrpApi = {
  /** 完整 MRP：多级 BOM 展开 + 提前期倒排 + 采购/生产净需求 */
  runFull: () => api.post('/mrp/run-full'),
  /** 单层原材料汇总 MRP */
  run: () => api.post('/mrp/run'),
  /** 按供应商分组的采购建议 */
  purchaseSuggestions: () => api.post('/mrp/purchase-suggestions'),
  /** 单产品多级 BOM 试算（接单前模拟） */
  explode: (data: { productId: string; quantity: number; requiredDate?: string }) =>
    api.post('/mrp/explode', data),
  materialDetail: (materialId: string) => api.get(`/mrp/materials/${materialId}`),
}

export const companyApi = {
  getProfile: () => api.get('/company/profile'),
  updateProfile: (data: any) => api.patch('/company/profile', data),
  listVerifications: (shipmentId: string) =>
    api.get(`/company/verifications/shipment/${encodeURIComponent(shipmentId)}`),
  revokeOne: (verificationNo: string, reason: string) =>
    api.post(`/company/verifications/${encodeURIComponent(verificationNo)}/revoke`, { reason }),
  revokeDocument: (data: { shipmentId: string; docType: string; docNo: string; reason: string }) =>
    api.post('/company/verifications/revoke-document', data),
}

// 公开验真不能使用带 401 跳登录拦截器的内部 api 实例。
export const publicVerificationApi = {
  get: (verificationNo: string) =>
    axios.get(`${api.defaults.baseURL}/public/verify/${encodeURIComponent(verificationNo)}`, { timeout: 30000 }),
  verifyPdf: (verificationNo: string, file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return axios.post(
      `${api.defaults.baseURL}/public/verify/${encodeURIComponent(verificationNo)}/pdf`,
      formData,
      { timeout: 60000, maxContentLength: 12 * 1024 * 1024 },
    )
  },
}

export const shipmentApi = {
  findAll: (params?: any) => api.get('/shipment', { params }),
  findOne: (id: string) => api.get(`/shipment/${id}`),
  create: (data: any) => api.post('/shipment', data),
  update: (id: string, data: any) => api.patch(`/shipment/${id}`, data),
  ship: (id: string) => api.post(`/shipment/${id}/ship`),
  sign: (id: string, data: any) => api.post(`/shipment/${id}/sign`, data),
  /** 新增发货明细（成品批次/序列号） */
  addItem: (id: string, data: any) => api.post(`/shipment/${id}/items`, data),
  /** 删除发货明细 */
  removeItem: (itemId: string) => api.delete(`/shipment/items/${itemId}`),
  /** 产品放行检查（阻断原因 + 交付文件包） */
  releaseCheck: (id: string) => api.get(`/shipment/${id}/release-check`),
  /** 产品放行并生成 CoC */
  release: (id: string, data: any) => api.post(`/shipment/${id}/release`, data),
  /** 可下载交付文件目录 */
  documents: (id: string) => api.get(`/shipment/${id}/documents`),
  /** 实时生成并下载指定 PDF；docNo 用于选择具体检验/FAI/证书/NCR */
  downloadDocument: (id: string, docType: string, docNo?: string, stamp = false) =>
    api.get(`/shipment/${id}/documents/${encodeURIComponent(docType)}/download`, {
      params: { ...(docNo ? { docNo } : {}), ...(stamp ? { stamp: 'true' } : {}) },
      responseType: 'blob',
      timeout: 60000,
    }),
}

export const financeApi = {
  findInvoices: (params?: any) => api.get('/finance/invoices', { params }),
  findInvoice: (id: string) => api.get(`/finance/invoices/${id}`),
  create: (data: any) => api.post('/finance/invoices', data),
  issue: (id: string) => api.post(`/finance/invoices/${id}/issue`),
  pay: (id: string, data?: any) => api.post(`/finance/invoices/${id}/pay`, data || {}),
  payables: (params?: any) => api.get('/finance/payables', { params }),
  payable: (id: string) => api.get(`/finance/payables/${id}`),
  payableStatistics: () => api.get('/finance/payables/statistics'),
  payPayable: (id: string, data: any) => api.post(`/finance/payables/${id}/pay`, data),
  report: (params?: any) => api.get('/finance/report', { params }),
}

export const dashboardApi = {
  stats: () => api.get('/dashboard/stats'),
  production: () => api.get('/dashboard/production'),
  quality: () => api.get('/dashboard/quality'),
  inventory: () => api.get('/dashboard/inventory'),
  workOrderBreakdown: () => api.get('/dashboard/workorder-breakdown'),
  recentActivities: (limit?: number) => api.get('/dashboard/recent-activities', { params: { limit } }),
}

export const outsourcingApi = {
  findAll: (params?: any) => api.get('/outsourcing', { params }),
  findOne: (id: string) => api.get(`/outsourcing/${id}`),
  create: (data: any) => api.post('/outsourcing', data),
  update: (id: string, data: any) => api.patch(`/outsourcing/${id}`, data),
  /** 发外协（登记发出数量与批次） */
  send: (id: string, data?: any) => api.post(`/outsourcing/${id}/send`, data || {}),
  /** 外协回厂（必需文件未齐套会被拒绝，自动创建回厂检验） */
  return: (id: string, data?: any) => api.post(`/outsourcing/${id}/return`, data || {}),
  /** 登记外协回厂检验结论 */
  completeInspection: (id: string, data: { result: 'PASSED' | 'WAIVED' | 'FAILED'; remarks?: string }) =>
    api.post(`/outsourcing/${id}/inspection`, data),
  /** 上传/登记外协文件 */
  uploadDocument: (id: string, data: { documentType: string; documentNo?: string; fileName?: string; filePath?: string; fileObjectId?: string }) =>
    api.post(`/outsourcing/${id}/documents`, data),
  checkDocuments: (id: string) => api.get(`/outsourcing/documents/check/${id}`),
  statistics: () => api.get('/outsourcing/statistics'),
}

export const engineeringApi = {
  getDocuments: (params?: any) => api.get('/engineering/documents', { params }),
  createRouting: (data: any) => api.post('/engineering/routings', data),
  getRoutings: (params?: any) => api.get('/engineering/routings', { params }),
  getRouting: (id: string) => api.get(`/engineering/routings/${id}`),
  releaseRouting: (id: string) => api.post(`/engineering/routings/${id}/release`),
  createOperation: (data: any) => api.post('/engineering/operations', data),
  getOperations: (routingId: string) => api.get(`/engineering/routings/${routingId}/operations`),
  updateOperation: (id: string, data: any) => api.patch(`/engineering/operations/${id}`, data),
  deleteOperation: (id: string) => api.delete(`/engineering/operations/${id}`),
  /** 产品/过程特性识别 */
  getCharacteristics: (params?: any) => api.get('/engineering/characteristics', { params }),
  getCharacteristicsByWorkOrder: (workOrderId: string) =>
    api.get(`/engineering/characteristics/by-work-order/${workOrderId}`),
  createCharacteristic: (data: any) => api.post('/engineering/characteristics', data),
  updateCharacteristic: (id: string, data: any) => api.patch(`/engineering/characteristics/${id}`, data),
  deleteCharacteristic: (id: string) => api.delete(`/engineering/characteristics/${id}`),
  /** 多级 BOM：componentType=MATERIAL 传 materialId；SUB_ASSEMBLY 传 childProductId */
  getProductBoms: (productId: string) => api.get(`/engineering/products/${productId}/boms`),
  createProductBom: (
    productId: string,
    data: {
      componentType?: 'MATERIAL' | 'SUB_ASSEMBLY'
      materialId?: string
      childProductId?: string
      quantity: number
      unit: string
      scrapRate?: number
      leadTimeOffset?: number
    },
  ) => api.post(`/engineering/products/${productId}/boms`, data),
  updateProductBom: (
    id: string,
    data: { quantity?: number; unit?: string; scrapRate?: number; leadTimeOffset?: number },
  ) => api.patch(`/engineering/boms/${id}`, data),
  deleteProductBom: (id: string) => api.delete(`/engineering/boms/${id}`),
}

export const ecnApi = {
  findAll: (params?: any) => api.get('/engineering/ecn', { params }),
  findOne: (id: string) => api.get(`/engineering/ecn/${id}`),
  create: (data: any) => api.post('/engineering/ecn', data),
  update: (id: string, data: any) => api.patch(`/engineering/ecn/${id}`, data),
  addItem: (id: string, data: any) => api.post(`/engineering/ecn/${id}/items`, data),
  updateItem: (id: string, itemId: string, data: any) =>
    api.patch(`/engineering/ecn/${id}/items/${itemId}`, data),
  deleteItem: (id: string, itemId: string) =>
    api.delete(`/engineering/ecn/${id}/items/${itemId}`),
  submit: (id: string) => api.post(`/engineering/ecn/${id}/submit`),
  approve: (id: string) => api.post(`/engineering/ecn/${id}/approve`),
  reject: (id: string, reason: string) => api.post(`/engineering/ecn/${id}/reject`, { reason }),
  implement: (id: string, data?: any) => api.post(`/engineering/ecn/${id}/implement`, data || {}),
  close: (id: string, remarks?: string) => api.post(`/engineering/ecn/${id}/close`, { remarks }),
  impactAnalysis: (id: string) => api.get(`/engineering/ecn/${id}/impact-analysis`),
}