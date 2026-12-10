param(
    [string]$BaseUrl = "http://localhost:3000",
    [string]$Username = "admin",
    [string]$Password = "admin123"
)

$ErrorActionPreference = "Stop"

function Write-Header($text) {
    Write-Host ""
    Write-Host ("=" * 60) -ForegroundColor Cyan
    Write-Host "  $text" -ForegroundColor Cyan
    Write-Host ("=" * 60) -ForegroundColor Cyan
}

function Write-Step($num, $text) {
    Write-Host ""
    Write-Host "  [$num] $text" -ForegroundColor Yellow
}

function Write-Ok($text) {
    Write-Host "    ✅ $text" -ForegroundColor Green
}

function Write-Warn($text) {
    Write-Host "    ⚠️  $text" -ForegroundColor DarkYellow
}

function Write-Err($text) {
    Write-Host "    ❌ $text" -ForegroundColor Red
}

function Write-Info($text) {
    Write-Host "       $text" -ForegroundColor Gray
}

function Invoke-Api {
    param(
        [Parameter(Mandatory)] [string]$Method,
        [Parameter(Mandatory)] [string]$Path,
        [object]$Body = $null,
        [string]$Token = $script:Token,
        [switch]$SuppressError
    )

    $uri = "$BaseUrl$Path"
    $headers = @{
        "Content-Type" = "application/json"
    }
    if ($Token) {
        $headers["Authorization"] = "Bearer $Token"
    }

    try {
        if ($Body) {
            $bodyStr = $Body | ConvertTo-Json -Depth 10
            $resp = Invoke-RestMethod -Uri $uri -Method $Method -Headers $headers -Body $bodyStr
        } else {
            $resp = Invoke-RestMethod -Uri $uri -Method $Method -Headers $headers
        }
        return $resp
    } catch {
        if ($SuppressError) { return $null }
        $statusCode = $_.Exception.Response.StatusCode.value__
        try {
            $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            $respBody = $reader.ReadToEnd()
        } catch { $respBody = "" }
        return @{ _error = $true; _status = $statusCode; _body = $respBody }
    }
}

function Check-Error($resp) {
    if ($resp -and $resp._error) {
        Write-Err "HTTP $($resp._status) - $($resp._body)"
        return $true
    }
    return $false
}

Write-Header "AeroMachiningOS 业务流程联动 API 测试"
Write-Info "Base URL: $BaseUrl"

# ─── Step 0: Login ───
Write-Step "0.1" "登录获取 Token"
$loginBody = @{ username = $Username; password = $Password }
$login = Invoke-Api -Method "POST" -Path "/auth/login" -Body $loginBody
if (Check-Error $login) { Write-Err "登录失败，检查账号密码或后端是否启动"; exit 1 }
$script:Token = $login.accessToken
if (-not $script:Token) { $script:Token = $login.token }
Write-Ok "Token 获取成功"

# ─── Step 1: 准备基础数据 ───
Write-Header "Step 1: 准备基础测试数据"

Write-Step "1.1" "创建测试客户"
$customer = Invoke-Api -Method "POST" -Path "/customers" -Body @{
    code = "CUST-TEST-$(Get-Random -Minimum 1000 -Maximum 9999)"
    name = "测试航空客户"
    contactPerson = "张经理"
    contactPhone = "13800000001"
    email = "test@aeroclient.com"
    address = "北京市朝阳区测试路1号"
}
if (Check-Error $customer) { Write-Warn "客户可能已存在，尝试查找"; $customer = (Invoke-Api -Method "GET" -Path "/customers").items | Select-Object -First 1 }
$CustomerId = $customer.id
Write-Ok "客户 ID: $CustomerId"

Write-Step "1.2" "创建测试产品"
$product = Invoke-Api -Method "POST" -Path "/products" -Body @{
    code = "PROD-TEST-$(Get-Random -Minimum 1000 -Maximum 9999)"
    name = "测试精密零件"
    description = "航空级精密加工测试件"
    unit = "件"
    specification = "Φ150×80mm, H7公差"
}
if (Check-Error $product) { Write-Warn "产品可能已存在"; $product = (Invoke-Api -Method "GET" -Path "/products").items | Select-Object -First 1 }
$ProductId = $product.id
Write-Ok "产品 ID: $ProductId"

Write-Step "1.3" "创建产品版本"
$revision = Invoke-Api -Method "POST" -Path "/engineering/product-revisions" -Body @{
    productId = $ProductId
    revision = "A"
    status = "RELEASED"
}
if (Check-Error $revision) {
    Write-Warn "尝试通过 GET 查找已有版本"
    $allRevisions = Invoke-Api -Method "GET" -Path "/engineering/product-revisions"
    $revision = @($allRevisions.items | Where-Object { $_.productId -eq $ProductId })[0]
}
$RevisionId = $revision.id
Write-Ok "产品版本 ID: $RevisionId"

Write-Step "1.4" "创建工艺路线 + 3 道工序"
$routing = Invoke-Api -Method "POST" -Path "/engineering/routings" -Body @{
    productRevisionId = $RevisionId
    routingNo = "RT-TEST-$(Get-Random -Minimum 100 -Maximum 999)"
    name = "测试零件加工路线"
    status = "RELEASED"
    operations = @(
        @{ operationNo = "OP005"; name = "下料"; sequenceNo = 5; standardHours = 0.5; workCenter = "下料区" },
        @{ operationNo = "OP010"; name = "数控粗车"; sequenceNo = 10; standardHours = 2.0; workCenter = "CNC-01"; inspectionRequired = $true },
        @{ operationNo = "OP020"; name = "精车+检验"; sequenceNo = 20; standardHours = 1.5; workCenter = "CNC-02"; inspectionRequired = $true }
    )
}
if (Check-Error $routing) { Write-Err "无法创建工艺路线，后续测试将无自动生成"; exit 1 }
$RoutingId = $routing.id
Write-Ok "工艺路线 ID: $RoutingId"
Write-Info "工序: OP005(下料) → OP010(粗车) → OP020(精车+检验)"

Write-Step "1.5" "创建材料 + 批次"
$material = Invoke-Api -Method "POST" -Path "/materials" -Body @{
    code = "MAT-AL-7075"
    name = "铝合金 7075"
    materialType = "RAW"
    specification = "Φ160×300mm"
    unit = "个"
}
if (Check-Error $material) { $material = (Invoke-Api -Method "GET" -Path "/materials").items | Where-Object { $_.code -eq "MAT-AL-7075" } | Select-Object -First 1 }
$MaterialId = $material.id
Write-Ok "材料 ID: $MaterialId"

$lotNo = "LOT-TEST-$(Get-Date -Format 'HHmmss')"
$lot = Invoke-Api -Method "POST" -Path "/inventory/material-lots" -Body @{
    materialId = $MaterialId
    lotNo = $lotNo
    quantity = 50
    unit = "个"
    location = "A-01-01"
}
if (Check-Error $lot) { Write-Warn "批次创建可能需要先迁移 Prisma schema" }
$MaterialLotId = $lot.id
Write-Ok "批次 ID: $MaterialLotId (lotNo: $lotNo)"

# ─── Step 2: Quote → SalesOrder ───
Write-Header "Step 2: Quote → SalesOrder 一键转换"

Write-Step "2.1" "创建 RFQ（询价）"
$rfq = Invoke-Api -Method "POST" -Path "/rfqs" -Body @{
    customerId = $CustomerId
    productId = $ProductId
    quantity = 10
    requiredDate = "2026-12-15T00:00:00.000Z"
    specification = "按图纸要求加工"
}
if (Check-Error $rfq) { Write-Warn "RFQ 创建失败，跳过"; continue }
$RfqId = $rfq.id
Write-Ok "RFQ ID: $RfqId"

Write-Step "2.2" "创建 Quote（报价）"
$quote = Invoke-Api -Method "POST" -Path "/quotes" -Body @{
    rfqId = $RfqId
    productId = $ProductId
    quantity = 10
    unitPrice = 2500.00
    totalAmount = 25000.00
    validUntil = "2026-11-15T00:00:00.000Z"
}
if (Check-Error $quote) { Write-Warn "Quote 创建失败，跳过"; continue }
$QuoteId = $quote.id
Write-Ok "Quote ID: $QuoteId, totalAmount: $($quote.totalAmount)"

Write-Step "2.3" "✅ 一键转 SalesOrder"
$convResp = Invoke-Api -Method "POST" -Path "/quotes/$QuoteId/convert-to-sales-order" -Body @{
    customerPoNo = "PO-2026-TEST-001"
    requiredDate = "2026-12-15T00:00:00.000Z"
    paymentTerms = "Net 60"
}
if (Check-Error $convResp) { Write-Err "转换失败: $($convResp._body)"; continue }
if ($convResp.success -and -not $convResp.skipped) {
    $SalesOrderId = $convResp.salesOrder.id
    Write-Ok "SalesOrder ID: $SalesOrderId"
    Write-Info "orderNo: $($convResp.salesOrder.orderNo)"
    Write-Info "totalAmount: $($convResp.salesOrder.totalAmount)"
    Write-Info "quoteId 关联: $($convResp.salesOrder.quoteId)"
} elseif ($convResp.skipped) {
    $SalesOrderId = $convResp.salesOrder.id
    Write-Warn "已存在关联 SalesOrder: $SalesOrderId"
}

# ─── Step 3: SalesOrder → ProductionOrder + WorkOrder ───
Write-Header "Step 3: SalesOrder 释放 → 自动生成 ProductionOrder + WorkOrder"

Write-Step "3.1" "释放 SalesOrder（自动触发生成）"
$release = Invoke-Api -Method "POST" -Path "/sales-orders/$SalesOrderId/release"
if (Check-Error $release) { Write-Err "释放失败"; continue }
$pg = $release.productionGeneration
if ($pg) {
    Write-Ok "自动生成结果: $($pg.message)"
    Write-Info "success: $($pg.success), skipped: $($pg.skipped)"
    Write-Info "routingNo: $($pg.routingNo)"
    if ($pg.productionOrder) {
        $ProductionOrderId = $pg.productionOrder.id
        Write-Ok "ProductionOrder ID: $ProductionOrderId (productionNo: $($pg.productionOrder.productionNo))"
    }
    if ($pg.workOrders -and $pg.workOrders.Count -gt 0) {
        Write-Ok "WorkOrder 数量: $($pg.workOrders.Count)"
        foreach ($wo in $pg.workOrders) {
            Write-Info "   - $($wo.operationNo) $($wo.operationName) [$($wo.status)]"
        }
        $WorkOrderId = $pg.workOrders[0].id
        $SecondWorkOrderId = if ($pg.workOrders.Count -gt 1) { $pg.workOrders[1].id } else { $null }
    }
} else {
    Write-Warn "productionGeneration 字段缺失，查看完整响应"
    Write-Info ($release | ConvertTo-Json -Depth 3).Substring(0, 300)
}

Write-Step "3.2" "验证 ProductionOrder 详情"
$poDetail = Invoke-Api -Method "GET" -Path "/production/production-orders/$ProductionOrderId"
if (-not (Check-Error $poDetail)) {
    Write-Ok "ProductionOrder status: $($poDetail.status)"
    Write-Ok "WorkOrder count: $($poDetail.workOrders.Count)"
}

Write-Step "3.3" "重复生成测试（应跳过）"
$dup = Invoke-Api -Method "POST" -Path "/sales-orders/$SalesOrderId/generate-production"
if ($dup.skipped -eq $true) { Write-Ok "防重复生效: skipped=$($dup.skipped)" }
else { Write-Warn "防重复未生效，skipped=$($dup.skipped)" }

# ─── Step 4: WorkOrder 状态机 + 报工 ───
Write-Header "Step 4: WorkOrder 状态机 + 报工 + 绑 MaterialLot"

Write-Step "4.1" "派工 CREATED → DISPATCHED"
$dispatch = Invoke-Api -Method "POST" -Path "/production/work-orders/$WorkOrderId/dispatch" -Body @{ operatorId = $null }
if (Check-Error $dispatch) { Write-Warn "派工可能需要 operatorId" }
else { Write-Ok "status: $($dispatch.status)" }

Write-Step "4.2" "开工 DISPATCHED → RUNNING"
$start = Invoke-Api -Method "POST" -Path "/production/work-orders/$WorkOrderId/start"
if (Check-Error $start) { Write-Err "开工失败" }
else {
    Write-Ok "status: $($start.status)"
    Write-Ok "startedAt: $($start.startedAt)"
}

Write-Step "4.3" "❌ 非法转换测试（RUNNING 不能派工）"
$bad = Invoke-Api -Method "POST" -Path "/production/work-orders/$WorkOrderId/dispatch" -SuppressError
if ($bad -and $bad._error -and $bad._status -eq 400) {
    Write-Ok "状态机正确拒绝非法转换 (HTTP 400)"
} else {
    Write-Warn "预期 HTTP 400，实际: $($bad | ConvertTo-Json -Depth 2)"
}

Write-Step "4.4" "绑 MaterialLot"
if ($MaterialLotId) {
    $bind = Invoke-Api -Method "POST" -Path "/production/work-orders/$WorkOrderId/bind-material-lot" -Body @{ materialLotId = $MaterialLotId }
    if (-not (Check-Error $bind)) {
        Write-Ok "materialLotId: $($bind.materialLotId)"
        Write-Info "lotNo: $($bind.materialLot.lotNo)"
    } else {
        Write-Warn "绑批次可能需要先运行 prisma migrate"
    }
} else {
    Write-Warn "跳过（无 MaterialLotId）"
}

Write-Step "4.5" "报工 - 部分完成 (goodQty=3)"
$rpt1 = Invoke-Api -Method "POST" -Path "/production/reports" -Body @{
    workOrderId = $WorkOrderId
    goodQty = 3
    defectQty = 0
    remarks = "第一批"
}
if (-not (Check-Error $rpt1)) {
    Write-Ok "cumulativeGoodQty: $($rpt1.cumulativeGoodQty)"
    Write-Ok "autoCompleted: $($rpt1.autoCompleted) (应为 False)"
}

Write-Step "4.6" "报工 - 达到计划数量自动完工 (goodQty=7)"
$rpt2 = Invoke-Api -Method "POST" -Path "/production/reports" -Body @{
    workOrderId = $WorkOrderId
    goodQty = 7
    defectQty = 0
    remarks = "完成剩余"
}
if (-not (Check-Error $rpt2)) {
    Write-Ok "cumulativeGoodQty: $($rpt2.cumulativeGoodQty)"
    if ($rpt2.autoCompleted -eq $true) {
        Write-Ok "🎉 autoCompleted: True - 自动完工生效！"
    } else {
        Write-Warn "autoCompleted: $($rpt2.autoCompleted) - 未自动完工，检查 plannedQty"
    }
}

Write-Step "4.7" "❌ 完工后无法继续报工"
$badRpt = Invoke-Api -Method "POST" -Path "/production/reports" -Body @{
    workOrderId = $WorkOrderId
    goodQty = 1
    defectQty = 0
} -SuppressError
if ($badRpt -and $badRpt._error) {
    Write-Ok "正确拒绝完工后的报工 (HTTP $($badRpt._status))"
}

# ─── Step 5: Inspection 驱动 WorkOrder ───
Write-Header "Step 5: InspectionRecord 驱动 WorkOrder 状态"

if ($SecondWorkOrderId) {
    Write-Step "5.0" "准备第 2 个 WorkOrder 进入 RUNNING 状态"
    $d2 = Invoke-Api -Method "POST" -Path "/production/work-orders/$SecondWorkOrderId/dispatch" -Body @{ operatorId = $null } -SuppressError
    $s2 = Invoke-Api -Method "POST" -Path "/production/work-orders/$SecondWorkOrderId/start"
    if (-not (Check-Error $s2)) {
        Write-Ok "第二工单状态: $($s2.status)"
    }

    Write-Step "5.1" "创建 InspectionRecord"
    $insp = Invoke-Api -Method "POST" -Path "/quality/inspections" -Body @{
        workOrderId = $SecondWorkOrderId
        inspectionType = "IN_PROCESS"
        specification = "Φ150±0.02mm"
        actualValue = "Φ150.015mm"
        result = "PENDING"
    }
    if (-not (Check-Error $insp)) {
        $InspId = $insp.id
        Write-Ok "Inspection ID: $InspId"
    }

    Write-Step "5.2" "✅ 质检通过 → 自动完工"
    $approve = Invoke-Api -Method "POST" -Path "/quality/inspections/$InspId/approve" -Body @{ defects = @() }
    if (-not (Check-Error $approve)) {
        Write-Ok "质检结果: $($approve.result) (应为 PASSED)"
    }

    Write-Step "5.3" "创建第二个 Inspection + 有缺陷批准 → FAILED → HOLD"
    $insp2 = Invoke-Api -Method "POST" -Path "/quality/inspections" -Body @{
        workOrderId = $SecondWorkOrderId
        inspectionType = "FINAL"
        specification = "表面粗糙度 Ra 1.6"
        actualValue = "Ra 3.2"
        result = "PENDING"
    }
    $InspId2 = $insp2.id

    $fail = Invoke-Api -Method "POST" -Path "/quality/inspections/$InspId2/approve" -Body @{
        defects = @(
            @{ type = "表面粗糙度超标"; description = "实测 Ra 3.2"; severity = "MAJOR"; quantity = 2 }
        )
    }
    if (-not (Check-Error $fail)) {
        Write-Ok "质检结果: $($fail.result) (应为 FAILED)"
    }

    Write-Step "5.4" "✅ 让步放行 WAIVED → HOLD 工单自动 COMPLETED"
    $waive = Invoke-Api -Method "POST" -Path "/quality/inspections/$InspId2/waive" -Body @{ remarks = "客户同意让步" }
    if (-not (Check-Error $waive)) {
        Write-Ok "质检结果: $($waive.result) (应为 WAIVED)"
    }

    Write-Step "5.5" "✅ 返工放行 REWORK → 工单回到 RUNNING"
    $rework = Invoke-Api -Method "POST" -Path "/quality/inspections/$InspId2/reject" -Body @{ remarks = "要求返工" }
    if (-not (Check-Error $rework)) {
        Write-Ok "质检结果: $($rework.result) (应为 REWORK)"
    }
} else {
    Write-Warn "跳过质检测试（只有 1 个 WorkOrder）"
}

# ─── Step 6: Audit Log ───
Write-Header "Step 6: 审计日志验证"

Write-Step "6.1" "查看审计日志"
$audit = Invoke-Api -Method "GET" -Path "/audit-logs?limit=50"
$logs = if ($audit.items) { $audit.items } else { @($audit) }
$keyActions = @("AUTO_GENERATE", "AUTO_CREATE_WORK", "PRODUCTION_REPORT", "INSPECTION", "BIND_MATERIAL", "DISPATCH_WORK", "START_WORK", "COMPLETE_WORK", "HOLD_WORK", "CONVERT_QUOTE")
$matched = @($logs | Where-Object { $action = $_.action; $keyActions | Where-Object { $action -like "*$_*" } }).Count
Write-Ok "关键业务审计日志: $matched 条"
foreach ($log in @($logs | Select-Object -First 15)) {
    Write-Info "  $($log.action) | $($log.entityType)"
}

# ─── Summary ───
Write-Header "测试完成！"
Write-Info "Postman Collection 位置: backend/scripts/AeroMachiningOS-API-Test.postman_collection.json"
Write-Info "PowerShell 脚本位置: backend/scripts/test-api-flow.ps1"
Write-Info ""
Write-Info "下一步："
Write-Info "  1. 运行 prisma migrate: npx prisma migrate dev --name add_material_lot_to_workorder"
Write-Info "  2. 导入 Postman Collection 到 Postman 中运行更直观"
Write-Info "  3. 开始前端页面开发"
