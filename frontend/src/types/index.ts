export interface User {
  id: string
  username: string
  displayName: string
  email?: string
  phone?: string
  status: string
  createdAt: string
  /** /auth/verify 返回的主角色显示名与稳定编码 */
  role?: string
  roleCode?: string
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
  iqcRequired?: boolean
  cocRequired?: boolean
  createdAt: string
}

export interface Equipment {
  id: string
  code: string
  name: string
  model?: string
  type?: string
  manufacturer?: string
  status: string
  createdAt?: string
}

export interface Supplier {
  id: string
  code: string
  name: string
  contactName?: string
  phone?: string
  email?: string
  address?: string
  type?: string
  status: string
  isTemporary?: boolean
  createdAt: string
}

export interface Product {
  id: string
  code: string
  name: string
  description?: string
  customerId?: string
  status: string
  createdAt: string
  isSerialized?: boolean
  revisions?: ProductRevision[]
}

export interface ProductRevision {
  id: string
  productId: string
  revisionNo: string
  description?: string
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
  routingId?: string
  operationId?: string
  workCenter?: string
  standardHours?: number | string
  actualHours?: number | string
  inspectionRequired?: boolean
  isKeyOperation?: boolean
  isSpecialProcess?: boolean
  keyCharacteristicCount?: number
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
  materialLot?: MaterialLot
  lotConsumptions?: WorkOrderLotConsumption[]
  units?: ProductUnit[]
}

export interface ProductUnit {
  id: string
  serialNo: string
  productId: string
  workOrderId?: string
  productionOrderId?: string
  salesOrderId?: string
  status: string
  completedAt?: string
  shipmentItemId?: string
  shipmentId?: string
  materialLotId?: string
  remarks?: string
}

export interface WorkOrderLotConsumption {
  id: string
  workOrderId: string
  materialLotId: string
  materialLot?: MaterialLot
  quantity: number | string
  transactionNo?: string
  remarks?: string
  consumedAt: string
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
  unit?: string
  location?: string
  iqcRequired?: boolean
  iqcStatus?: string
  sourceType?: string
  oemLotNo?: string
  countryOfOrigin?: string
  dfarsApplicable?: boolean
  cocNo?: string
  suspicious?: boolean
  createdAt?: string
  certificates?: any[]
  suspiciousReports?: any[]
}

export interface Shipment {
  id: string
  shipmentNo: string
  salesOrderId: string
  salesOrder?: SalesOrder
  status: string
  releaseStatus?: string
  cocNo?: string
  authorizedRep?: string
  releasedBy?: string
  releasedAt?: string
  releaseRemarks?: string
  shippedAt?: string
  signedAt?: string
  logisticsNo?: string
  trackingNo?: string
  carrier?: string
  packageCount?: number | null
  netWeight?: number | string | null
  grossWeight?: number | string | null
  packageDimensions?: string
  shippingMarks?: string
  remarks?: string
  items?: ShipmentItem[]
  documents?: any[]
}

export interface ShipmentItem {
  id: string
  shipmentId: string
  workOrderId?: string
  workOrder?: WorkOrder
  lotNo?: string
  serialNo?: string
  packageNo?: string
  quantity: number | string
  remarks?: string
  createdAt: string
}

export interface Invoice {
  id: string
  invoiceNo: string
  salesOrderId: string
  salesOrder?: SalesOrder
  amount: number
  taxAmount?: number
  totalAmount: number
  status: string
  issuedAt?: string
  paidAt?: string
}

export interface Payable {
  id: string
  payableNo: string
  purchaseOrderId: string
  purchaseOrder?: PurchaseOrder
  supplierId: string
  supplier?: Supplier
  amount: number
  taxAmount: number
  totalAmount: number
  paidAmount: number
  status: string
  dueDate?: string
  payments?: PaymentRecord[]
}

export interface PaymentRecord {
  id: string
  paymentNo: string
  amount: number
  method?: string
  remarks?: string
  paidAt: string
}

export interface InspectionRecord {
  id: string
  inspectionNo: string
  sourceType: string
  sourceId: string
  workOrderId?: string
  operationNo?: string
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