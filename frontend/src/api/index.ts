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

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('access_token')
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
}

export const userApi = {
  findAll: () => api.get('/users'),
  findOne: (id: string) => api.get(`/users/${id}`),
  create: (data: any) => api.post('/users', data),
  update: (id: string, data: any) => api.patch(`/users/${id}`, data),
  delete: (id: string) => api.delete(`/users/${id}`),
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
}

export const supplierApi = {
  findAll: (params?: any) => api.get('/suppliers', { params }),
  findOne: (id: string) => api.get(`/suppliers/${id}`),
  create: (data: any) => api.post('/suppliers', data),
  update: (id: string, data: any) => api.patch(`/suppliers/${id}`, data),
  delete: (id: string) => api.delete(`/suppliers/${id}`),
}

export const productApi = {
  findAll: (params?: any) => api.get('/products', { params }),
  findOne: (id: string) => api.get(`/products/${id}`),
  findByCode: (code: string) => api.get(`/products/code/${code}`),
  create: (data: any) => api.post('/products', data),
  update: (id: string, data: any) => api.patch(`/products/${id}`, data),
  delete: (id: string) => api.delete(`/products/${id}`),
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
}

export const productionOrderApi = {
  findAll: (params?: any) => api.get('/production-orders', { params }),
  findOne: (id: string) => api.get(`/production-orders/${id}`),
  create: (data: any) => api.post('/production-orders', data),
  release: (id: string) => api.post(`/production-orders/${id}/release`),
  createWorkOrder: (data: any) => api.post('/production-orders/work-orders', data),
  dispatchWorkOrder: (id: string, operatorId: string) =>
    api.post(`/production-orders/work-orders/${id}/dispatch`, { operatorId }),
  startWorkOrder: (id: string) => api.post(`/production-orders/work-orders/${id}/start`),
  completeWorkOrder: (id: string) => api.post(`/production-orders/work-orders/${id}/complete`),
  reportProduction: (data: any) => api.post('/production-orders/work-orders/report', data),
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
}

export const purchaseOrderApi = {
  findAll: (params?: any) => api.get('/purchase-orders', { params }),
  findOne: (id: string) => api.get(`/purchase-orders/${id}`),
  create: (data: any) => api.post('/purchase-orders', data),
  update: (id: string, data: any) => api.patch(`/purchase-orders/${id}`, data),
  submit: (id: string) => api.post(`/purchase-orders/${id}/submit`),
  approve: (id: string) => api.post(`/purchase-orders/${id}/approve`),
  receive: (id: string, items: any[]) => api.post(`/purchase-orders/${id}/receive`, { items }),
}

export const inventoryApi = {
  findLots: (params?: any) => api.get('/inventory/lots', { params }),
  findLot: (id: string) => api.get(`/inventory/lots/${id}`),
  createLot: (data: any) => api.post('/inventory/lots', data),
  approveLot: (id: string) => api.post(`/inventory/lots/${id}/approve`),
  issue: (lotId: string, quantity: number) =>
    api.post(`/inventory/lots/${lotId}/issue`, { quantity }),
  return: (lotId: string, quantity: number) =>
    api.post(`/inventory/lots/${lotId}/return`, { quantity }),
  summary: () => api.get('/inventory/summary'),
}

export const qualityApi = {
  findRecords: (params?: any) => api.get('/quality/inspections', { params }),
  findRecord: (id: string) => api.get(`/quality/inspections/${id}`),
  create: (data: any) => api.post('/quality/inspections', data),
  approve: (id: string, result: string) =>
    api.post(`/quality/inspections/${id}/approve`, { result }),
}

export const shipmentApi = {
  findAll: (params?: any) => api.get('/shipments', { params }),
  findOne: (id: string) => api.get(`/shipments/${id}`),
  create: (data: any) => api.post('/shipments', data),
  ship: (id: string) => api.post(`/shipments/${id}/ship`),
  sign: (id: string, data: any) => api.post(`/shipments/${id}/sign`, data),
}

export const financeApi = {
  findInvoices: (params?: any) => api.get('/finance/invoices', { params }),
  findInvoice: (id: string) => api.get(`/finance/invoices/${id}`),
  create: (data: any) => api.post('/finance/invoices', data),
  issue: (id: string) => api.post(`/finance/invoices/${id}/issue`),
  pay: (id: string, data: any) => api.post(`/finance/invoices/${id}/pay`, data),
}

export const dashboardApi = {
  stats: () => api.get('/dashboard/stats'),
  recentActivities: (limit?: number) => api.get('/dashboard/recent-activities', { params: { limit } }),
}
