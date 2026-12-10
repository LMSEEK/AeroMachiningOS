# AeroMachiningOS 演示脚本
# 运行此脚本可自动生成完整的业务流程演示数据

$baseUrl = "http://localhost:3000"

function Show-Header {
    Write-Host "╔══════════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
    Write-Host "║            AeroMachiningOS 航空高精密机加工管理系统              ║" -ForegroundColor Cyan
    Write-Host "║                        演示数据生成脚本                           ║" -ForegroundColor Cyan
    Write-Host "╚══════════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
    Write-Host ""
}

function Show-Step {
    param([string]$step, [string]$action)
    Write-Host "[$step] $action" -ForegroundColor Yellow
}

function Show-Success {
    param([string]$message)
    Write-Host "✅ $message" -ForegroundColor Green
}

function Show-Data {
    param([string]$label, [string]$value)
    Write-Host "  - $label`: $value" -ForegroundColor Gray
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

Show-Header

# 1. 登录
Show-Step "1/12" "登录系统..."
$login = Invoke-RestMethod -Method Post -Uri "$baseUrl/auth/login" -ContentType "application/json" -Body '{"username":"admin","password":"admin123"}'
$token = $login.access_token
Show-Success "登录成功"

# 2. 创建演示客户
Show-Step "2/12" "创建演示客户..."
$customer = Invoke-Api -Method "POST" -Endpoint "/customers" -Token $token -Body '{
    "code": "CUST-DEMO-001",
    "name": "波音航空零部件有限公司",
    "contactName": "王经理",
    "phone": "13812345678",
    "email": "wang@boeing-parts.com",
    "address": "北京市朝阳区航空工业园88号"
}'
Show-Success "客户创建成功"
Show-Data "客户名称" $customer.name
Show-Data "客户编码" $customer.code

# 3. 创建演示产品
Show-Step "3/12" "创建演示产品..."
$product = Invoke-Api -Method "POST" -Endpoint "/products" -Token $token -Body '{
    "code": "PROD-A320-001",
    "name": "空客A320机翼连接件",
    "description": "航空级铝合金精密加工零件，用于空客A320机翼连接"
}'
Show-Success "产品创建成功"
Show-Data "产品名称" $product.name
Show-Data "产品编码" $product.code

# 4. 创建演示销售订单
Show-Step "4/12" "创建演示销售订单..."
$salesOrder = Invoke-Api -Method "POST" -Endpoint "/sales-orders" -Token $token -Body @"
{
    "customerId": "$($customer.id)",
    "productId": "$($product.id)",
    "customerPoNo": "PO-BOEING-2024-DEMO",
    "quantity": 100,
    "unitPrice": 3500,
    "totalAmount": 350000
}
"@
Show-Success "销售订单创建成功"
Show-Data "订单编号" $salesOrder.orderNo
Show-Data "订单金额" "$($salesOrder.totalAmount) 元"

# 5. 创建演示生产订单
Show-Step "5/12" "创建演示生产订单..."
$productionOrder = Invoke-Api -Method "POST" -Endpoint "/production/production-orders" -Token $token -Body @"
{
    "salesOrderId": "$($salesOrder.id)",
    "productId": "$($product.id)",
    "plannedQty": 100,
    "plannedStart": "2026-06-01",
    "plannedEnd": "2026-06-30"
}
"@
Show-Success "生产订单创建成功"
Show-Data "生产订单号" $productionOrder.productionNo
Show-Data "计划数量" "$($productionOrder.plannedQty) 件"

# 6. 发布生产订单
Show-Step "6/12" "发布生产订单..."
Invoke-Api -Method "POST" -Endpoint "/production/$($productionOrder.id)/release" -Token $token | Out-Null
Show-Success "生产订单已发布"

# 7. 创建工单1 - 粗加工
Show-Step "7/12" "创建工单1 (粗加工)..."
$workOrder1 = Invoke-Api -Method "POST" -Endpoint "/production/work-orders" -Token $token -Body @"
{
    "productionOrderId": "$($productionOrder.id)",
    "productId": "$($product.id)",
    "operationNo": "OP01",
    "operationName": "粗加工",
    "sequenceNo": 1,
    "plannedQty": 100
}
"@
Show-Success "工单1创建成功"
Show-Data "工单号" $workOrder1.workOrderNo
Show-Data "工序名称" $workOrder1.operationName

# 8. 创建工单2 - 精加工
Show-Step "8/12" "创建工单2 (精加工)..."
$workOrder2 = Invoke-Api -Method "POST" -Endpoint "/production/work-orders" -Token $token -Body @"
{
    "productionOrderId": "$($productionOrder.id)",
    "productId": "$($product.id)",
    "operationNo": "OP02",
    "operationName": "精加工",
    "sequenceNo": 2,
    "plannedQty": 100
}
"@
Show-Success "工单2创建成功"
Show-Data "工单号" $workOrder2.workOrderNo
Show-Data "工序名称" $workOrder2.operationName

# 9. 工单1执行流程
Show-Step "9/12" "执行工单1流程..."
Invoke-Api -Method "POST" -Endpoint "/production/work-orders/$($workOrder1.id)/dispatch" -Token $token -Body '{"operatorId":"EMP-001"}' | Out-Null
Invoke-Api -Method "POST" -Endpoint "/production/work-orders/$($workOrder1.id)/start" -Token $token | Out-Null
Invoke-Api -Method "POST" -Endpoint "/production/reports" -Token $token -Body @"
{
    "workOrderId": "$($workOrder1.id)",
    "operatorId": "EMP-001",
    "goodQty": 100,
    "defectQty": 2,
    "remarks": "粗加工完成，2件因尺寸偏差报废"
}
"@ | Out-Null
Invoke-Api -Method "POST" -Endpoint "/production/work-orders/$($workOrder1.id)/complete" -Token $token | Out-Null
Show-Success "工单1已完成"

# 10. 工单2执行流程
Show-Step "10/12" "执行工单2流程..."
Invoke-Api -Method "POST" -Endpoint "/production/work-orders/$($workOrder2.id)/dispatch" -Token $token -Body '{"operatorId":"EMP-002"}' | Out-Null
Invoke-Api -Method "POST" -Endpoint "/production/work-orders/$($workOrder2.id)/start" -Token $token | Out-Null
Invoke-Api -Method "POST" -Endpoint "/production/reports" -Token $token -Body @"
{
    "workOrderId": "$($workOrder2.id)",
    "operatorId": "EMP-002",
    "goodQty": 98,
    "defectQty": 0,
    "remarks": "精加工完成，全部合格"
}
"@ | Out-Null
Invoke-Api -Method "POST" -Endpoint "/production/work-orders/$($workOrder2.id)/complete" -Token $token | Out-Null
Show-Success "工单2已完成"

# 11. 创建检验记录
Show-Step "11/12" "创建检验记录..."
$inspection = Invoke-Api -Method "POST" -Endpoint "/quality/inspections" -Token $token -Body @"
{
    "sourceType": "WORK_ORDER",
    "sourceId": "$($workOrder2.id)",
    "workOrderId": "$($workOrder2.id)",
    "inspectionType": "最终检验",
    "inspectorId": "INSP-001",
    "result": "PASSED",
    "remarks": "符合航空标准AMS2770，全部98件合格"
}
"@
Show-Success "检验记录创建成功"
Show-Data "检验单号" $inspection.inspectionNo
Show-Data "检验结果" $inspection.result

# 12. 创建发货单和发票
Show-Step "12/12" "创建发货单和发票..."
$shipment = Invoke-Api -Method "POST" -Endpoint "/shipment" -Token $token -Body @"
{
    "salesOrderId": "$($salesOrder.id)",
    "trackingNo": "SF1234567890",
    "logisticsNo": "LOG-DEMO-2024-001",
    "remarks": "航空件专用包装，易碎品"
}
"@
Show-Success "发货单创建成功"
Show-Data "发货单号" $shipment.shipmentNo

$invoice = Invoke-Api -Method "POST" -Endpoint "/finance/invoices" -Token $token -Body @"
{
    "salesOrderId": "$($salesOrder.id)",
    "amount": 350000,
    "taxAmount": 45500,
    "totalAmount": 395500
}
"@
Show-Success "发票创建成功"
Show-Data "发票号" $invoice.invoiceNo
Show-Data "发票金额" "$($invoice.totalAmount) 元"

Write-Host ""
Write-Host "╔══════════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║                      演示数据生成完成！                           ║" -ForegroundColor Cyan
Write-Host "╚══════════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""
Write-Host "📋 演示数据汇总:" -ForegroundColor White
Write-Host "  ├─ 客户: $($customer.name)" -ForegroundColor Gray
Write-Host "  ├─ 产品: $($product.name)" -ForegroundColor Gray
Write-Host "  ├─ 销售订单: $($salesOrder.orderNo)" -ForegroundColor Gray
Write-Host "  ├─ 生产订单: $($productionOrder.productionNo)" -ForegroundColor Gray
Write-Host "  ├─ 工单: $($workOrder1.workOrderNo), $($workOrder2.workOrderNo)" -ForegroundColor Gray
Write-Host "  ├─ 检验: $($inspection.inspectionNo) - $($inspection.result)" -ForegroundColor Gray
Write-Host "  ├─ 发货: $($shipment.shipmentNo)" -ForegroundColor Gray
Write-Host "  └─ 发票: $($invoice.invoiceNo)" -ForegroundColor Gray
Write-Host ""
Write-Host "🌐 访问地址:" -ForegroundColor White
Write-Host "  - 前端: http://localhost:5173" -ForegroundColor Gray
Write-Host "  - 后端API: http://localhost:3000" -ForegroundColor Gray
Write-Host ""
Write-Host "🔑 登录凭证:" -ForegroundColor White
Write-Host "  - 用户名: admin" -ForegroundColor Gray
Write-Host "  - 密码: admin123" -ForegroundColor Gray
