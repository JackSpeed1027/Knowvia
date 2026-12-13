# 本地验收复用现有配置和数据卷，重复执行不会停止已经运行的服务。
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $project
$runtime = Join-Path $project 'output/knowvia-acceptance-runtime'
$stateFile = Join-Path $runtime 'backend-process.json'
New-Item -ItemType Directory -Force -Path $runtime | Out-Null
if (-not (Test-Path infra/.env)) { throw '缺少 infra/.env，请先按 apps/backend/README.md 初始化本机配置。' }

Write-Host '[1/4] 检查 Docker Desktop'
function Test-DockerReady {
    $ErrorActionPreference = 'Continue'
    $engine = docker.exe info --format '{{.OSType}}' 2>$null
    return ($LASTEXITCODE -eq 0 -and $engine -eq 'linux')
}
if (-not (Test-DockerReady)) {
    if (-not (Get-Process 'Docker Desktop' -ErrorAction SilentlyContinue)) {
        Start-Process -FilePath "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe" -WindowStyle Hidden
    }
    $deadline = (Get-Date).AddMinutes(3)
    while (-not (Test-DockerReady)) {
        if ((Get-Date) -gt $deadline) { throw 'Docker 尚未就绪，请检查 Docker Desktop 的 Linux 引擎。' }
        Start-Sleep -Seconds 3
    }
}
Write-Host '[2/4] 启动 PostgreSQL 和 Mailpit'
docker.exe compose --env-file infra/.env -f infra/compose.yaml up -d --no-recreate --wait --wait-timeout 90
if ($LASTEXITCODE -ne 0) { throw '数据库或邮件服务未就绪，请检查 Docker Desktop。' }

# Windows 自带 PowerShell 5.1 也能直接探测回环地址，不经过系统代理。
Add-Type -AssemblyName System.Net.Http
$handler = New-Object System.Net.Http.HttpClientHandler
$handler.UseProxy = $false
$client = New-Object System.Net.Http.HttpClient($handler)
$client.Timeout = [TimeSpan]::FromSeconds(2)
function Read-LocalResponse([string]$Address) {
    try { $client.GetStringAsync($Address).GetAwaiter().GetResult() } catch { $null }
}
function Test-Health([string]$Address) {
    $body = Read-LocalResponse $Address
    if (-not $body) { return $false }
    try { return ($body | ConvertFrom-Json).status -eq 'UP' } catch { return $false }
}
function Test-Backend {
    Test-Health 'http://127.0.0.1:8080/api/v1/health'
}

Write-Host '[3/4] 检查 Java 后端'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
if (-not (Test-Backend)) {
    $sourceJar = Join-Path $project 'apps/backend/target/knowvia-core-0.1.0-SNAPSHOT.jar'
    # 仅在缺包或后端源文件更新时打包，不清理已有构建目录。
    $jar = Get-Item -LiteralPath $sourceJar -ErrorAction SilentlyContinue
    $inputs = Get-ChildItem apps/backend/src/main,apps/backend/pom.xml -File -Recurse
    if (-not $jar -or ($inputs | Where-Object { $_.LastWriteTimeUtc -gt $jar.LastWriteTimeUtc })) {
        Push-Location apps/backend
        try {
            & .\mvnw.cmd -DskipTests package
            if ($LASTEXITCODE -ne 0) { throw '后端打包失败，请检查 Maven 输出。' }
        } finally { Pop-Location }
    }
    $runtimeJar = Join-Path $runtime "knowvia-$stamp.jar"
    Copy-Item -LiteralPath $sourceJar -Destination $runtimeJar
    $python = Join-Path $project 'output/video-runtime-local/Scripts/python.exe'
    if (-not $env:KNOWVIA_VIDEO_PYTHON -and (Test-Path $python)) { $env:KNOWVIA_VIDEO_PYTHON = $python }
    foreach ($name in @('KNOWVIA_FUN_ASR_WORKSPACE','KNOWVIA_FUN_ASR_KEY',
                        'KNOWVIA_FUN_ASR_ALLOWANCE_SECONDS','KNOWVIA_FUN_ASR_TEST_PACK_SECONDS')) {
        if (-not [Environment]::GetEnvironmentVariable($name, 'Process')) {
            $configured = [Environment]::GetEnvironmentVariable($name, 'User')
            if ($configured) { [Environment]::SetEnvironmentVariable($name, $configured, 'Process') }
        }
    }
    # 运行副本避免 Windows 锁住 Maven 生成的原始 JAR。
    $backendLog = Join-Path $runtime "backend-$stamp.log"
    $backend = Start-Process -FilePath (Get-Command java.exe).Source -ArgumentList @(
        '-jar', ('"' + $runtimeJar + '"'), '--spring.profiles.active=local'
    ) -WorkingDirectory (Join-Path $project 'apps/backend') -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput $backendLog -RedirectStandardError (Join-Path $runtime "backend-$stamp.err.log")
    @{ ProcessId = $backend.Id; StartTicks = $backend.StartTime.ToUniversalTime().Ticks.ToString();
       Output = $backendLog } | ConvertTo-Json | Set-Content -LiteralPath $stateFile
    for ($attempt = 0; $attempt -lt 35 -and -not (Test-Backend); $attempt++) {
        if ($backend.HasExited) { throw "后端已退出，日志路径 $backendLog" }
        Start-Sleep -Seconds 1
    }
    if (-not (Test-Backend)) { throw "后端尚未就绪，日志路径 $backendLog" }
}

Write-Host '[4/4] 检查前端和 API 代理'
$FrontendPort = 5173
$frontend = "http://127.0.0.1:$FrontendPort"
if (-not (Read-LocalResponse $frontend)) {
    $web = Join-Path $project 'apps/web'
    if (-not (Test-Path apps/web/node_modules/vite/bin/vite.js)) {
        throw '缺少前端依赖，请先在 apps/web 执行 npm.cmd ci。'
    }
    $env:KNOWVIA_DEV_API_TARGET = 'http://127.0.0.1:8080'
    $vite = Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList @(
        'node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', $FrontendPort, '--strictPort'
    ) -WorkingDirectory $web -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $runtime "frontend-$stamp.log") `
        -RedirectStandardError (Join-Path $runtime "frontend-$stamp.err.log")
    for ($attempt = 0; $attempt -lt 20 -and -not (Read-LocalResponse $frontend); $attempt++) {
        if ($vite.HasExited) { throw "前端已退出，日志目录 $runtime" }
        Start-Sleep -Seconds 1
    }
}
if ((Read-LocalResponse $frontend) -notmatch '<title>Knowvia') { throw '5173 未返回 Knowvia 页面，请检查端口占用。' }
if (-not (Test-Health "$frontend/api/v1/health")) {
    throw "前端未能代理后端健康检查，日志目录 $runtime"
}
Write-Output "Knowvia $frontend"
Write-Output 'Backend http://127.0.0.1:8080/api/v1/health UP'
Write-Output 'Mailpit http://127.0.0.1:8025'

Start-Process -FilePath $frontend
