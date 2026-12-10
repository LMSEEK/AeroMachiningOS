# AeroMachiningOS 完整业务流程测试
# 2026-05-24

$baseUrl = "http://localhost:3000"

function Get-Token {
    $login = Invoke-RestMethod -Method Post -Uri "$baseUrl/auth/login" -ContentType "application/json" -Body '{"username":"admin","password":"admin123"}'
    return $login.access_token
}

function Invoke-Api {
    param(
        [string]$Method,
        [string]$Endpoint,
        [string]$Token,
        [string]$Body = $null
    )
    $headers = @{ "Authorization" = "Bearer $Token" }
    if ($Body) {
        return Invoke-RestMethod -Method $Method -Uri "$baseUrl$Endpoint" -ContentType "application/json" -Headers $headers -Body $Body
    } else {
        return Invoke-RestMethod -Method $Method -Uri "$baseUrl$Endpoint" -ContentType "application/json" -Headers $headers
    }
}

Write-Host "======================================" -ForegroundColor Cyan
Write-Host "AeroMachiningOS 完整业务流程测试" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

# Step 1: 登录获取Token
Write-Host "[Step 1] 登录系统..." -ForegroundColor Yellow
$token = Get-Token
Write-Host "✅ 登录成功，Token获取成功" -ForegroundColor Green
Write-Host ""

# Step 2: 创建客户
Write-Host "[Step 2] 创建客户..." -ForegroundColor Yellow
$customer = Invoke-Api -Method "POST" -Endpoint "/customers" -Token $token -Body '{
    "code": "CUST-001",
    "name": "波音航空配件有限公司",
    "contactName": "张明",
    "phone": "13812345678",
    "email": "contact@boeing-parts.com",
    "address": "北京市朝阳区航空路88号"
}'
Write-Host "✅ 客户创建成功: $($customer.name) (ID: $($customer.id))" -ForegroundColor Green
$customerId = $customer.id
Write-Host ""

# Step 3: 创建供应商
Write-Host "[Step 3] 创建供应商..." -ForegroundColor Yellow
$supplier = Invoke-Api -Method "POST" -Endpoint "/suppliers" -Token $token -Body '{
    "code": "SUP-001",
    "name": "航空精密钢材有限公司",
    "type": "原材料供应商",
    "contactName": "李华",
    "phone": "13987654321",
    "email": "sales@aerospace-steel.com"
}'
Write-Host "✅ 供应商创建成功: $($supplier.name) (ID: $($supplier.id))" -ForegroundColor Green
$supplierId = $supplier.id
Write-Host ""

# Step 4: 创建物料
Write-Host "[Step 4] 创建物料..." -ForegroundColor Yellow
$material = Invoke-Api -Method "POST" -Endpoint "/materials" -Token $token -Body '{
    "code": "MAT-001",
    "name": "航空铝合金板材",
    "materialType": "原材料",
    "specification": "6061-T6 10mm",
    "unit": "kg"
}'
Write-Host "✅ 物料创建成功: $($material.name) (ID: $($material.id))" -ForegroundColor Green
$materialId = $material.id
Write-Host ""

# Step 5: 创建设备
Write-Host "[Step 5] 创建设备..." -ForegroundColor Yellow
$equipment = Invoke-Api -Method "POST" -Endpoint "/equipment" -Token $token -Body '{
    "code": "EQP-001",
    "name": "五轴加工中心 #1",
    "type": "加工设备",
    "model": "DMG MORI CMX 50U",
    "manufacturer": "DMG MORI"
}'
Write-Host "✅ 设备创建成功: $($equipment.name) (ID: $($equipment.id))" -ForegroundColor Green
$equipmentId = $equipment.id
Write-Host ""

# Step 6: 创建RFQ
Write-Host "[Step 6] 创建RFQ报价请求..." -ForegroundColor Yellow
$rfq = Invoke-Api -Method "POST" -Endpoint "/rfqs" -Token $token -Body @"
{
    "customerId": "$customerId",
    "subject": "B-737副翼零件报价请求",
    "productName": "B-737副翼连接件",
    "drawingNo": "DWG-B737-AIL-001",
    "drawingRevision": "A",
    "quantity": 100,
    "requiredDate": "2026-07-01",
    "description": "需要高精度五轴加工的航空铝合金零件"
}
"@
Write-Host "✅ RFQ创建成功: $($rfq.rfqNo) (ID: $($rfq.id))" -ForegroundColor Green
$rfqId = $rfq.id
Write-Host ""

# Step 7: 提交RFQ评审
Write-Host "[Step 7] 提交RFQ评审..." -ForegroundColor Yellow
$review = Invoke-Api -Method "POST" -Endpoint "/rfqs/$rfqId/submit-review" -Token $token -Body '{
    "department": "技术部",
    "result": "APPROVED",
    "riskLevel": "LOW",
    "comments": "技术可行性确认通过"
}'
Write-Host "✅ RFQ评审提交成功" -ForegroundColor Green
Write-Host ""

# Step 8: 创建Quote报价
Write-Host "[Step 8] 创建报价..." -ForegroundColor Yellow
$quote = Invoke-Api -Method "POST" -Endpoint "/quotes" -Token $token -Body @"
{
    "rfqId": "$rfqId",
    "unitPrice": 1500.00,
    "quantity": 100,
    "materialCost": 300.00,
    "machiningCost": 800.00,
    "outsourcingCost": 0,
    "inspectionCost": 100.00,
    "toolingCost": 200.00,
    "overheadCost": 50.00,
    "profit": 50.00,
    "totalAmount": 150000.00,
    "validUntil": "2026-08-01"
}
"@
Write-Host "✅ 报价创建成功: $($quote.quoteNo) (ID: $($quote.id))" -ForegroundColor Green
$quoteId = $quote.id
Write-Host ""

# Step 9: 确认报价
Write-Host "[Step 9] 确认报价..." -ForegroundColor Yellow
$confirmedQuote = Invoke-Api -Method "PATCH" -Endpoint "/quotes/$quoteId" -Token $token -Body '{"status": "APPROVED"}'
Write-Host "✅ 报价已确认" -ForegroundColor Green
Write-Host ""

# Step 10: 创建销售订单
Write-Host "[Step 10] 创建销售订单..." -ForegroundColor Yellow
$salesOrder = Invoke-Api -Method "POST" -Endpoint "/sales-orders" -Token $token -Body @"
{
    "customerId": "$customerId",
    "quoteId": "$quoteId",
    "customerPoNo": "PO-BOEING-2024-001",
    "quantity": 100,
    "unitPrice": 1500.00,
    "totalAmount": 150000.00,
    "deliveryDate": "2026-07-15",
    "paymentTerms": "预付30%，交货后70%",
    "deliveryAddress": "北京市朝阳区航空路88号"
}
"@
Write-Host "✅ 销售订单创建成功: $($salesOrder.orderNo) (ID: $($salesOrder.id))" -ForegroundColor Green
$salesOrderId = $salesOrder.id
Write-Host ""

# Step 11: 创建生产订单
Write-Host "[Step 11] 创建生产订单..." -ForegroundColor Yellow
$productionOrder = Invoke-Api -Method "POST" -Endpoint "/production" -Token $token -Body @"
{
    "salesOrderId": "$salesOrderId",
    "plannedQty": 100,
    "plannedStart": "2026-05-25",
    "plannedEnd": "2026-07-10"
}
"@
Write-Host "✅ 生产订单创建成功: $($productionOrder.productionNo) (ID: $($productionOrder.id))" -ForegroundColor Green
$productionOrderId = $productionOrder.id
Write-Host ""

# Step 12: 发布生产订单
Write-Host "[Step 12] 发布生产订单..." -ForegroundColor Yellow
$releasedProduction = Invoke-Api -Method "POST" -Endpoint "/production/$productionOrderId/release" -Token $token
Write-Host "✅ 生产订单已发布" -ForegroundColor Green
Write-Host ""

# Step 13: 创建工单1
Write-Host "[Step 13] 创建工单1 (粗加工)..." -ForegroundColor Yellow
$workOrder1 = Invoke-Api -Method "POST" -Endpoint "/production/work-orders" -Token $token -Body @"
{
    "productionOrderId": "$productionOrderId",
    "operationNo": "OP01",
    "operationName": "粗加工",
    "sequenceNo": 1,
    "equipmentId": "$equipmentId",
    "plannedQty": 100
}
"@
Write-Host "✅ 工单1创建成功: $($workOrder1.workOrderNo) (ID: $($workOrder1.id))" -ForegroundColor Green
$workOrder1Id = $workOrder1.id
Write-Host ""

# Step 14: 创建工单2
Write-Host "[Step 14] 创建工单2 (精加工)..." -ForegroundColor Yellow
$workOrder2 = Invoke-Api -Method "POST" -Endpoint "/production/work-orders" -Token $token -Body @"
{
    "productionOrderId": "$productionOrderId",
    "operationNo": "OP02",
    "operationName": "精加工",
    "sequenceNo": 2,
    "equipmentId": "$equipmentId",
    "plannedQty": 100
}
"@
Write-Host "✅ 工单2创建成功: $($workOrder2.workOrderNo) (ID: $($workOrder2.id))" -ForegroundColor Green
$workOrder2Id = $workOrder2.id
Write-Host ""

# Step 15: 派工工单1
Write-Host "[Step 15] 派工工单1..." -ForegroundColor Yellow
$dispatched1 = Invoke-Api -Method "POST" -Endpoint "/production/work-orders/$workOrder1Id/dispatch" -Token $token -Body '{"operatorId": "op-001"}'
Write-Host "✅ 工单1已派工" -ForegroundColor Green
Write-Host ""

# Step 16: 开始工单1
Write-Host "[Step 16] 开始工单1..." -ForegroundColor Yellow
$started1 = Invoke-Api -Method "POST" -Endpoint "/production/work-orders/$workOrder1Id/start" -Token $token
Write-Host "✅ 工单1已开始" -ForegroundColor Green
Write-Host ""

# Step 17: 报工工单1
Write-Host "[Step 17] 报工工单1 (完成50件)..." -ForegroundColor Yellow
$report1 = Invoke-Api -Method "POST" -Endpoint "/production/reports" -Token $token -Body @"
{
    "workOrderId": "$workOrder1Id",
    "operatorId": "op-001",
    "equipmentId": "$equipmentId",
    "goodQty": 50,
    "defectQty": 0,
    "remarks": "粗加工第一批完成"
}
"@
Write-Host "✅ 工单1报工成功 (良品50件)" -ForegroundColor Green
Write-Host ""

# Step 18: 继续报工工单1
Write-Host "[Step 18] 继续报工工单1 (完成剩余50件)..." -ForegroundColor Yellow
$report1b = Invoke-Api -Method "POST" -Endpoint "/production/reports" -Token $token -Body @"
{
    "workOrderId": "$workOrder1Id",
    "operatorId": "op-001",
    "equipmentId": "$equipmentId",
    "goodQty": 50,
    "defectQty": 0,
    "remarks": "粗加工第二批完成"
}
"@
Write-Host "✅ 工单1全部完成" -ForegroundColor Green
Write-Host ""

# Step 19: 完工工单1
Write-Host "[Step 19] 完工工单1..." -ForegroundColor Yellow
$completed1 = Invoke-Api -Method "POST" -Endpoint "/production/work-orders/$workOrder1Id/complete" -Token $token
Write-Host "✅ 工单1已完工" -ForegroundColor Green
Write-Host ""

# Step 20: 派工工单2
Write-Host "[Step 20] 派工工单2..." -ForegroundColor Yellow
$dispatched2 = Invoke-Api -Method "POST" -Endpoint "/production/work-orders/$workOrder2Id/dispatch" -Token $token -Body '{"operatorId": "op-002"}'
Write-Host "✅ 工单2已派工" -ForegroundColor Green
Write-Host ""

# Step 21: 开始工单2
Write-Host "[Step 21] 开始工单2..." -ForegroundColor Yellow
$started2 = Invoke-Api -Method "POST" -Endpoint "/production/work-orders/$workOrder2Id/start" -Token $token
Write-Host "✅ 工单2已开始" -ForegroundColor Green
Write-Host ""

# Step 22: 报工工单2
Write-Host "[Step 22] 报工工单2 (完成100件)..." -ForegroundColor Yellow
$report2 = Invoke-Api -Method "POST" -Endpoint "/production/reports" -Token $token -Body @"
{
    "workOrderId": "$workOrder2Id",
    "operatorId": "op-002",
    "equipmentId": "$equipmentId",
    "goodQty": 100,
    "defectQty": 0,
    "remarks": "精加工完成"
}
"@
Write-Host "✅ 工单2报工成功 (良品100件)" -ForegroundColor Green
Write-Host ""

# Step 23: 完工工单2
Write-Host "[Step 23] 完工工单2..." -ForegroundColor Yellow
$completed2 = Invoke-Api -Method "POST" -Endpoint "/production/work-orders/$workOrder2Id/complete" -Token $token
Write-Host "✅ 工单2已完工" -ForegroundColor Green
Write-Host ""

# Step 24: 创建检验记录
Write-Host "[Step 24] 创建检验记录..." -ForegroundColor Yellow
$inspection = Invoke-Api -Method "POST" -Endpoint "/quality/inspections" -Token $token -Body @"
{
    "sourceType": "WORK_ORDER",
    "sourceId": "$workOrder2Id",
    "workOrderId": "$workOrder2Id",
    "inspectionType": "最终检验",
    "inspectorId": "insp-001",
    "result": "PASSED",
    "remarks": "符合航空标准AMS2770"
}
"@
Write-Host "✅ 检验记录创建成功: $($inspection.inspectionNo)" -ForegroundColor Green
$inspectionId = $inspection.id
Write-Host ""

# Step 25: 完成销售订单
Write-Host "[Step 25] 完成销售订单..." -ForegroundColor Yellow
$completedSO = Invoke-Api -Method "PATCH" -Endpoint "/sales-orders/$salesOrderId" -Token $token -Body '{"status": "COMPLETED"}'
Write-Host "✅ 销售订单已完成" -ForegroundColor Green
Write-Host ""

# Step 26: 创建发货单
Write-Host "[Step 26] 创建发货单..." -ForegroundColor Yellow
$shipment = Invoke-Api -Method "POST" -Endpoint "/shipments" -Token $token -Body @"
{
    "salesOrderId": "$salesOrderId",
    "trackingNo": "SF1234567890",
    "logisticsNo": "LOG-2024-001",
    "remarks": "航空件专用包装"
}
"@
Write-Host "✅ 发货单创建成功: $($shipment.shipmentNo) (ID: $($shipment.id))" -ForegroundColor Green
$shipmentId = $shipment.id
Write-Host ""

# Step 27: 更新发货状态
Write-Host "[Step 27] 更新发货状态为已发货..." -ForegroundColor Yellow
$shipped = Invoke-Api -Method "PATCH" -Endpoint "/shipments/$shipmentId" -Token $token -Body '{"status": "SHIPPED"}'
Write-Host "✅ 发货状态已更新为已发货" -ForegroundColor Green
Write-Host ""

# Step 28: 创建发票
Write-Host "[Step 28] 创建发票..." -ForegroundColor Yellow
$invoice = Invoke-Api -Method "POST" -Endpoint "/finance/invoices" -Token $token -Body @"
{
    "salesOrderId": "$salesOrderId",
    "amount": 150000.00,
    "taxAmount": 19500.00,
    "totalAmount": 169500.00,
    "dueDate": "2026-08-15"
}
"@
Write-Host "✅ 发票创建成功: $($invoice.invoiceNo) (ID: $($invoice.id))" -ForegroundColor Green
Write-Host ""

Write-Host "======================================" -ForegroundColor Cyan
Write-Host "完整业务流程测试完成！" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "📋 测试数据汇总:" -ForegroundColor White
Write-Host "  - 客户ID: $customerId" -ForegroundColor Gray
Write-Host "  - 供应商ID: $supplierId" -ForegroundColor Gray
Write-Host "  - RFQ ID: $rfqId" -ForegroundColor Gray
Write-Host "  - 报价ID: $quoteId" -ForegroundColor Gray
Write-Host "  - 销售订单ID: $salesOrderId" -ForegroundColor Gray
Write-Host "  - 生产订单ID: $productionOrderId" -ForegroundColor Gray
Write-Host "  - 工单1 ID: $workOrder1Id" -ForegroundColor Gray
Write-Host "  - 工单2 ID: $workOrder2Id" -ForegroundColor Gray
Write-Host "  - 检验ID: $inspectionId" -ForegroundColor Gray
Write-Host "  - 发货单ID: $shipmentId" -ForegroundColor Gray
Write-Host "  - 发票ID: $($invoice.id)" -ForegroundColor Gray
Write-Host ""
