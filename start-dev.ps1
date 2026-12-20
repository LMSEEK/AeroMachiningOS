# ============================================================
# AeroMachiningOS 本地开发一键启动
# 双击运行 或 在 PowerShell 里执行 .\start-dev.ps1
# ============================================================

function Test-Port {
    param([int]$Port)
    # -n = 不解析 DNS，快得多；2>$null 屏蔽 stderr
    $line = netstat -ano -n 2>$null | Select-String ":$Port\s" | Select-String "LISTENING"
    return $null -ne $line
}

function Wait-Port {
    param([int]$Port, [int]$TimeoutMs = 5000)
    $elapsed = 0
    while ($elapsed -lt $TimeoutMs) {
        if (Test-Port $Port) { return $true }
        Start-Sleep -Milliseconds 200
        $elapsed += 200
    }
    return Test-Port $Port  # 最后再查一次
}

Write-Host ""
Write-Host "=== AeroMachiningOS 本地开发启动 ===" -ForegroundColor Cyan
Write-Host ""

# 1. 加 Node.js 到 PATH
$nodeDir = "C:\Users\limar\.local\nodejs"
$env:PATH = "$nodeDir;$env:PATH"

# 2. 启动 PostgreSQL（异步，不阻塞）
$pgCtl = "C:\pgsql-embedded\package\native\bin\pg_ctl.exe"
$pgData = "C:\pgsql-embedded\data"
$pgLog = "C:\pgsql-embedded\pg.log"

if (Test-Port 5432) {
    Write-Host "[OK] PostgreSQL 已在跑 (5432)" -ForegroundColor Green
} else {
    Write-Host "[..] 启动 PostgreSQL..." -ForegroundColor Yellow
    if (Test-Path $pgCtl) {
        # 先 kill 残留的 postgres 进程（避免 pg_ctl 卡 "another server running"）
        $deadPids = (Get-Process -Name "postgres" -ErrorAction SilentlyContinue).Id
        if ($deadPids) {
            Write-Host "    清理残留进程 PID: $($deadPids -join ', ')" -ForegroundColor DarkGray
            Stop-Process -Id $deadPids -Force -ErrorAction SilentlyContinue
            Start-Sleep -Milliseconds 500
        }
        Start-Process -FilePath $pgCtl -ArgumentList @("start", "-D", $pgData, "-l", $pgLog) -NoNewWindow
        if (Wait-Port 5432 7000) {
            Write-Host "[OK] PostgreSQL 已启动 (5432)" -ForegroundColor Green
        } else {
            Write-Host "[FAIL] PostgreSQL 启动失败（看 $pgLog）" -ForegroundColor Red
        }
    } else {
        Write-Host "[SKIP] pg_ctl 不存在" -ForegroundColor Yellow
    }
}

# 3. 启动 MinIO
$minioExe = "C:\minio\minio.exe"
$minioData = "C:\minio\data"

if (Test-Port 9000) {
    Write-Host "[OK] MinIO 已在跑 (9000/9001)" -ForegroundColor Green
} else {
    Write-Host "[..] 启动 MinIO..." -ForegroundColor Yellow
    if (Test-Path $minioExe) {
        Start-Process -FilePath $minioExe -ArgumentList @("server", $minioData, "--console-address", ":9001") -WindowStyle Minimized -Environment @{MINIO_ROOT_USER="minioadmin"; MINIO_ROOT_PASSWORD="minioadmin"}
        if (Wait-Port 9000 7000) {
            Write-Host "[OK] MinIO 已启动 (9000 API / 9001 Console)" -ForegroundColor Green
        } else {
            Write-Host "[FAIL] MinIO 启动失败" -ForegroundColor Red
        }
    } else {
        Write-Host "[SKIP] MinIO 不存在" -ForegroundColor Yellow
    }
}

# 4. Redis（绿色版免安装，msiexec /a 解压到 C:\Redis\Redis\）
$redisExe = "C:\Redis\Redis\redis-server.exe"
$redisConf = "C:\Redis\Redis\redis.windows.conf"
if (Test-Port 6379) {
    Write-Host "[OK] Redis 已在跑 (6379)" -ForegroundColor Green
} elseif (Test-Path $redisExe) {
    Write-Host "[..] 启动 Redis..." -ForegroundColor Yellow
    Start-Process -FilePath $redisExe -ArgumentList @($redisConf) -WindowStyle Hidden
    if (Wait-Port 6379 5000) {
        Write-Host "[OK] Redis 已启动 (6379)" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Redis 启动失败" -ForegroundColor Red
    }
} else {
    Write-Host "[SKIP] Redis 未安装 (降级放行)" -ForegroundColor Yellow
}

# 5. 启动后端（新 PowerShell 窗口）
Write-Host "[..] 启动后端 (新窗口)..." -ForegroundColor Yellow
$backendCmd = @"
`$env:PATH = '$nodeDir;' + `$env:PATH
cd 'C:\Users\limar\Documents\Trae_Workspaces\AeroMachiningOS\backend'
Write-Host ''
Write-Host '========================================' -ForegroundColor Cyan
Write-Host '  [后端] 启动中...' -ForegroundColor Cyan
Write-Host '  Swagger: http://localhost:3000/api/docs' -ForegroundColor Cyan
Write-Host '========================================' -ForegroundColor Cyan
Write-Host ''
pnpm run start:dev
"@
Start-Process pwsh -ArgumentList @("-NoExit", "-Command", $backendCmd)

# 6. 启动前端（新 PowerShell 窗口）
Write-Host "[..] 启动前端 (新窗口)..." -ForegroundColor Yellow
$frontendCmd = @"
`$env:PATH = '$nodeDir;' + `$env:PATH
cd 'C:\Users\limar\Documents\Trae_Workspaces\AeroMachiningOS\frontend'
Write-Host ''
Write-Host '========================================' -ForegroundColor Cyan
Write-Host '  [前端] 启动中...' -ForegroundColor Cyan
Write-Host '  前端: http://localhost:5173' -ForegroundColor Cyan
Write-Host '========================================' -ForegroundColor Cyan
Write-Host ''
pnpm run dev
"@
Start-Process pwsh -ArgumentList @("-NoExit", "-Command", $frontendCmd)

Write-Host ""
Write-Host "==========================================" -ForegroundColor Green
Write-Host "  启动中，请等 20-30 秒" -ForegroundColor Green
Write-Host ""
Write-Host "  前端: http://localhost:5173" -ForegroundColor White
Write-Host "  后端: http://localhost:3000/api/docs" -ForegroundColor White
Write-Host "  登录: admin / admin123" -ForegroundColor White
Write-Host ""
Write-Host "  停止: 关闭后端/前端窗口即可" -ForegroundColor Gray
Write-Host "==========================================" -ForegroundColor Green
Write-Host ""
