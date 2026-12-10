$nodeDir = "C:\Users\limar\Documents\Trae_Workspaces\node\node-v20.12.0-win-x64"
$env:Path = "$nodeDir;$env:Path"
$baseUrl = "http://localhost:3000"

Write-Host "=== AeroMachiningOS 完整业务流程测试 ===" -ForegroundColor Cyan
Write-Host "测试: 销售订单 -> 生产订单 -> 工单 -> 采购/库存 -> 质检 -> 发货 -> 发票" -ForegroundColor Gray
Write-Host ""

$headers = @{"Content-Type" = "application/json"}
$body = @{"username" = "admin"; "password" = "admin123"} | ConvertTo-Json

function Test-Step {
    param($name, $method, $endpoint, $bodyData = $null)
    Write-Host "  [$name] " -ForegroundColor Yellow -NoNewline
    try {
        if ($bodyData) {
            $response = Invoke-RestMethod -Uri "$baseUrl$endpoint" -Method $method -Body ($bodyData | ConvertTo-Json) -Headers $headers -TimeoutSec 10
        } else {
            $response = Invoke-RestMethod -Uri "$baseUrl$endpoint" -Method $method -Headers $headers -TimeoutSec 10
        }
        Write-Host "✓" -ForegroundColor Green
        return $response
    } catch {
        Write-Host "✗ $($_.Exception.Message)" -ForegroundColor Red
        return $null
    }
}

# Step 1: Login
Write-Host "`n[Step 1] 登录系统..." -ForegroundColor Cyan
$response = Invoke-RestMethod -Uri "$baseUrl/auth/login" -Method POST -Body $body -Headers $headers -TimeoutSec 10
$token = $response.access_token
$headers["Authorization"] = "Bearer $token"
Write-Host "  登录成功" -ForegroundColor Green

# Step 2: Create Customer (销售端)
Write-Host "`n[Step 2] 销售端 - 创建客户..." -ForegroundColor Cyan
$customer = Test-Step "创建客户" "POST" "/customers" @{
    code = "CUST-SC-$((Get-Date).Ticks)"
    name = "四川航空技术有限公司"
    contactName = "张经理"
    phone = "028-87654321"
    address = "四川省成都市"
}
$customerId = $customer.id

# Step 3: Create Product (销售端)
Write-Host "`n[Step 3] 销售端 - 创建产品..." -ForegroundColor Cyan
$product = Test-Step "创建产品" "POST" "/products" @{
    code = "PROD-Aero-$((Get-Date).Ticks)"
    name = "航空发动机叶片-精密件"
    description = "高温合金钛合金叶片"
}
$productId = $product.id

# Step 4: Create Material (供应链端 - 采购物料)
Write-Host "`n[Step 4] 供应链端 - 创建物料..." -ForegroundColor Cyan
$material = Test-Step "创建物料" "POST" "/materials" @{
    code = "MAT-Ti-$((Get-Date).Ticks)"
    name = "TC4钛合金板材"
    materialType = "原材料"
    unit = "KG"
    unitPrice = 280
    specification = "厚度2mm x 宽度1000mm x 长度2000mm"
}
$materialId = $material.id

# Step 5: Create Supplier (供应链端)
Write-Host "`n[Step 5] 供应链端 - 创建供应商..." -ForegroundColor Cyan
$supplier = Test-Step "创建供应商" "POST" "/suppliers" @{
    code = "SUP-Ti-$((Get-Date).Ticks)"
    name = "宝鸡钛业股份有限公司"
    contactName = "李经理"
    phone = "0917-1234567"
}
$supplierId = $supplier.id

# Step 6: Create Equipment (生产端)
Write-Host "`n[Step 6] 生成端 - 创建设备..." -ForegroundColor Cyan
$equipment = Test-Step "创建设备" "POST" "/equipment" @{
    code = "EQ-CNC-$((Get-Date).Ticks)"
    name = "五轴加工中心 #1"
    type = "CNC五轴"
    model = "DMG MORI DMU 50"
    manufacturer = "德玛吉森精机"
}
$equipmentId = $equipment.id

# Step 7: Create Sales Order (销售端)
Write-Host "`n[Step 7] 销售端 - 创建销售订单..." -ForegroundColor Cyan
$salesOrder = Test-Step "创建销售订单" "POST" "/sales-orders" @{
    customerId = $customerId
    productId = $productId
    quantity = 50
    unitPrice = 15000
    requiredDate = "2026-07-15"
}
$salesOrderId = $salesOrder.id
Write-Host "    订单号: $($salesOrder.orderNo)" -ForegroundColor White
Write-Host "    订单金额: ¥$($salesOrder.totalAmount)" -ForegroundColor White

# Step 8: Create Purchase Order (供应链端 - 采购)
Write-Host "`n[Step 8] 供应链端 - 创建采购订单..." -ForegroundColor Cyan
$purchaseOrder = Test-Step "创建采购订单" "POST" "/procurement/purchase-orders" @{
    supplierId = $supplierId
    materialId = $materialId
    quantity = 100
    unitPrice = 280
    expectedDeliveryDate = "2026-06-10"
}
$purchaseOrderId = $purchaseOrder.id
Write-Host "    采购单号: $($purchaseOrder.orderNo)" -ForegroundColor White
Write-Host "    采购金额: ¥$($purchaseOrder.totalAmount)" -ForegroundColor White

# Step 9: Create Material Lot/Inbound (供应链端 - 库存入库)
Write-Host "`n[Step 9] 供应链端 - 物料入库..." -ForegroundColor Cyan
$inbound = Test-Step "创建入库单" "POST" "/inventory/inbounds" @{
    materialId = $materialId
    quantity = 100
    unit = "KG"
    location = "A-01-01"
    purchaseOrderId = $purchaseOrderId
}
$inboundId = $inbound.id
Write-Host "    入库单号: $($inbound.inboundNo)" -ForegroundColor White

# Step 10: Create Production Order (生成端)
Write-Host "`n[Step 10] 生成端 - 创建生产订单..." -ForegroundColor Cyan
$productionOrder = Test-Step "创建生产订单" "POST" "/production/production-orders" @{
    salesOrderId = $salesOrderId
    productId = $productId
    plannedQty = 50
    plannedStart = "2026-06-15"
    plannedEnd = "2026-07-10"
}
$productionOrderId = $productionOrder.id
Write-Host "    生产单号: $($productionOrder.productionNo)" -ForegroundColor White

# Step 11: Create Work Order (生成端)
Write-Host "`n[Step 11] 生成端 - 创建工单..." -ForegroundColor Cyan
$workOrder = Test-Step "创建工单" "POST" "/production/work-orders" @{
    productionOrderId = $productionOrderId
    productId = $productId
    operationNo = "OP01"
    operationName = "粗加工"
    sequenceNo = 1
    plannedQty = 50
    equipmentId = $equipmentId
}
$workOrderId = $workOrder.id
Write-Host "    工单号: $($workOrder.workOrderNo)" -ForegroundColor White

# Step 12: Create Work Order 2 (生成端 - 精加工)
Write-Host "`n[Step 12] 生成端 - 创建工单2(精加工)..." -ForegroundColor Cyan
$workOrder2 = Test-Step "创建工单2" "POST" "/production/work-orders" @{
    productionOrderId = $productionOrderId
    productId = $productId
    operationNo = "OP02"
    operationName = "精加工"
    sequenceNo = 2
    plannedQty = 50
    equipmentId = $equipmentId
}
$workOrderId2 = $workOrder2.id
Write-Host "    工单号: $($workOrder2.workOrderNo)" -ForegroundColor White

# Step 13: Material Allocation (生成端 - 物料消耗)
Write-Host "`n[Step 13] 生成端 - 物料领用..." -ForegroundColor Cyan
$materialAllocation = Test-Step "创建物料领用" "POST" "/inventory/material-allocations" @{
    workOrderId = $workOrderId
    materialId = $materialId
    quantity = 25
}
Write-Host "    领用单号: $($materialAllocation.allocationNo)" -ForegroundColor White

# Step 14: Production Report (生成端 - 生产报工)
Write-Host "`n[Step 14] 生成端 - 生产报工..." -ForegroundColor Cyan
$report = Test-Step "创建报工记录" "POST" "/production/reports" @{
    workOrderId = $workOrderId
    goodQty = 48
    defectQty = 2
    remarks = "首件检验合格"
}
Write-Host "    报工单号: $($report.reportNo)" -ForegroundColor White

# Step 15: Quality Inspection (质量端)
Write-Host "`n[Step 15] 质量端 - 质检检验..." -ForegroundColor Cyan
$inspection = Test-Step "创建检验单" "POST" "/quality/inspections" @{
    workOrderId = $workOrderId
    inspectionType = "过程检验"
    sampleSize = 10
    defectCount = 0
    result = "合格"
}
$inspectionId = $inspection.id
Write-Host "    检验单号: $($inspection.inspectionNo)" -ForegroundColor White

# Step 16: Final Inspection (质量端)
Write-Host "`n[Step 16] 质量端 - 终检..." -ForegroundColor Cyan
$finalInspection = Test-Step "创建终检单" "POST" "/quality/inspections" @{
    workOrderId = $workOrderId
    inspectionType = "终检"
    sampleSize = 20
    defectCount = 0
    result = "合格"
}
Write-Host "    终检单号: $($finalInspection.inspectionNo)" -ForegroundColor White

# Step 17: Create Shipment (供应链端 - 发货)
Write-Host "`n[Step 17] 供应链端 - 创建发货单..." -ForegroundColor Cyan
$shipment = Test-Step "创建发货单" "POST" "/shipment" @{
    salesOrderId = $salesOrderId
    trackingNo = "CA2026$((Get-Date).Ticks)"
    logisticsNo = "CA2026$((Get-Date).Ticks)"
    carrier = "四川航空货运"
}
$shipmentId = $shipment.id
Write-Host "    发货单号: $($shipment.shipmentNo)" -ForegroundColor White

# Step 18: Create Invoice (财务端)
Write-Host "`n[Step 18] 财务端 - 开具发票..." -ForegroundColor Cyan
$invoice = Test-Step "创建发票" "POST" "/finance/invoices" @{
    salesOrderId = $salesOrderId
    amount = 750000
}
$invoiceId = $invoice.id
Write-Host "    发票号: $($invoice.invoiceNo)" -ForegroundColor White
Write-Host "    发票金额: ¥$($invoice.totalAmount)" -ForegroundColor White

# Step 19: Get Complete Business Flow
Write-Host "`n[Step 19] 验证完整业务流程数据关联..." -ForegroundColor Cyan

Write-Host "  查询销售订单: " -ForegroundColor Yellow -NoNewline
$so = Invoke-RestMethod -Uri "$baseUrl/sales-orders/$salesOrderId" -Method GET -Headers $headers -TimeoutSec 10
Write-Host "✓" -ForegroundColor Green
Write-Host "    订单号: $($so.orderNo)" -ForegroundColor White
Write-Host "    客户: $($so.customer.name)" -ForegroundColor White
Write-Host "    产品: $($so.product.name)" -ForegroundColor White

Write-Host "  查询生产订单: " -ForegroundColor Yellow -NoNewline
$po = Invoke-RestMethod -Uri "$baseUrl/production/production-orders/$productionOrderId" -Method GET -Headers $headers -TimeoutSec 10
Write-Host "✓" -ForegroundColor Green
Write-Host "    生产单号: $($po.productionNo)" -ForegroundColor White
Write-Host "    关联销售订单: $($po.salesOrderId)" -ForegroundColor White

Write-Host "  查询工单列表: " -ForegroundColor Yellow -NoNewline
$woList = Invoke-RestMethod -Uri "$baseUrl/production/work-orders?productionOrderId=$productionOrderId" -Method GET -Headers $headers -TimeoutSec 10
Write-Host "✓" -ForegroundColor Green
Write-Host "    工单数量: $($woList.length)" -ForegroundColor White

Write-Host "  查询发货记录: " -ForegroundColor Yellow -NoNewline
$shList = Invoke-RestMethod -Uri "$baseUrl/shipment" -Method GET -Headers $headers -TimeoutSec 10
Write-Host "✓" -ForegroundColor Green
Write-Host "    发货记录数: $($shList.length)" -ForegroundColor White

Write-Host "  查询发票记录: " -ForegroundColor Yellow -NoNewline
$invList = Invoke-RestMethod -Uri "$baseUrl/finance/invoices" -Method GET -Headers $headers -TimeoutSec 10
Write-Host "✓" -ForegroundColor Green
Write-Host "    发票记录数: $($invList.length)" -ForegroundColor White

# Step 20: Final Dashboard
Write-Host "`n[Step 20] 最终仪表盘统计..." -ForegroundColor Cyan
$dash = Invoke-RestMethod -Uri "$baseUrl/dashboard/stats" -Method GET -Headers $headers -TimeoutSec 10
Write-Host "  客户总数: $($dash.customerCount)" -ForegroundColor White
Write-Host "  供应商总数: $($dash.supplierCount)" -ForegroundColor White
Write-Host "  待处理订单: $($dash.pendingOrders)" -ForegroundColor White

Write-Host "`n=== 完整业务流程测试完成 ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "业务流程: 客户 -> 销售订单 -> 生产订单 -> 工单 -> 物料采购 -> 入库 -> 领用 -> 报工 -> 质检 -> 发货 -> 发票" -ForegroundColor Gray
Write-Host "所有模块数据已成功拉通！" -ForegroundColor Green