export interface User {
  id: string
  username: string
  displayName: string
  email?: string
  phone?: string
  status: string
  createdAt: string
  roles?: Array<{ role: Role }>
}

export interface Role {
  id: string
  code: string
  name: string
  description?: string
}

export interface Customer {
  id: string
  code: string
  name: string
  contactName?: string
  phone?: string
  email?: string
  address?: string
  status: string
  createdAt: string
}

export interface Material {
  id: string
  code: string
  name: string
  materialType: string
  specification?: string
  unit: string
  status: string
  createdAt: string
}

export interface Equipment {
  id: string
  equipmentNo: string
  name: string
  model?: string
  type?: string
  workCenter?: string
  brand?: string
  hourlyRate?: number
  status: string
}

export interface Supplier {
  id: string
  code: string
  name: string
  type?: string
  status: string
  createdAt: string
}

export interface Product {
  id: string
  code: string
  name: string
  customerId?: string
  status: string
  createdAt: string
  revisions?: ProductRevision[]
}

export interface ProductRevision {
  id: string
  productId: string
  revision: string
  drawingNo?: string
  status: string
  effectiveAt?: string
}

export interface SalesOrder {
  id: string
  orderNo: string
  customerId: string
  customer?: Customer
  customerPoNo?: string
  productId?: string
  productRevisionId?: string
  quantity: number
  unitPrice: number
  totalAmount: number
  requiredDate: string
  status: string
  paymentTerms?: string
  deliveryAddress?: string
  createdAt: string
  productionOrders?: ProductionOrder[]
}

export interface ProductionOrder {
  id: string
  productionNo: string
  salesOrderId: string
  salesOrder?: SalesOrder
  productId?: string
  productRevisionId?: string
  plannedQty: number
  completedQty: number
  status: string
  plannedStart?: string
  plannedEnd?: string
  actualStart?: string
  actualEnd?: string
  createdAt: string
  workOrders?: WorkOrder[]
}

export interface WorkOrder {
  id: string
  workOrderNo: string
  productionOrderId: string
  productionOrder?: ProductionOrder
  operationNo: string
  operationName: string
  sequenceNo: number
  equipmentId?: string
  operatorId?: string
  plannedQty: number
  completedQty: number
  goodQty: number
  defectQty: number
  status: string
  startedAt?: string
  completedAt?: string
}

export interface Rfq {
  id: string
  rfqNo: string
  customerId: string
  customer?: Customer
  productName: string
  drawingNo?: string
  quantity: number
  requiredDate?: string
  status: string
  description?: string
  createdAt: string
  reviews?: RfqReview[]
  quotes?: Quote[]
}

export interface RfqReview {
  id: string
  rfqId: string
  department: string
  reviewerId?: string
  result: string
  riskLevel?: string
  comments?: string
  createdAt: string
}

export interface Quote {
  id: string
  quoteNo: string
  rfqId: string
  materialCost: number
  machiningCost: number
  outsourcingCost: number
  inspectionCost: number
  toolingCost: number
  overheadCost: number
  riskCost: number
  profit: number
  totalAmount: number
  status: string
  createdAt: string
}

export interface PurchaseOrder {
  id: string
  poNo: string
  supplierId: string
  supplier?: Supplier
  status: string
  orderDate: string
  requiredDate?: string
  createdAt: string
  items?: PurchaseOrderItem[]
}

export interface PurchaseOrderItem {
  id: string
  purchaseOrderId: string
  materialId: string
  material?: Material
  quantity: number
  unitPrice: number
  receivedQty: number
}

export interface MaterialLot {
  id: string
  lotNo: string
  materialId: string
  material?: Material
  supplierId?: string
  heatNo?: string
  certificateNo?: string
  quantity: number
  availableQty: number
  status: string
  receivedDate: string
}

export interface Shipment {
  id: string
  shipmentNo: string
  salesOrderId: string
  salesOrder?: SalesOrder
  status: string
  shippedAt?: string
  signedAt?: string
  logisticsNo?: string
  remarks?: string
}

export interface Invoice {
  id: string
  invoiceNo: string
  salesOrderId: string
  salesOrder?: SalesOrder
  amount: number
  status: string
  issuedAt?: string
  paidAt?: string
}

export interface InspectionRecord {
  id: string
  inspectionNo: string
  sourceType: string
  sourceId: string
  workOrderId?: string
  workOrder?: WorkOrder
  inspectionType: string
  result: string
  inspectorId?: string
  inspectedAt: string
  remarks?: string
  defects?: Defect[]
}

export interface Defect {
  id: string
  inspectionRecordId: string
  defectCode: string
  description: string
  quantity: number
  severity?: string
}

export interface DashboardStats {
  totalCustomers: number
  totalSalesOrders: number
  totalProductionOrders: number
  activeWorkOrders: number
  pendingShipments: number
  pendingInspections: number
}
