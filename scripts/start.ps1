param(
    [switch]$SkipDatabaseStart,
    [switch]$ValidateUniFi,
    [uri]$ConsoleUrl,
    [switch]$AllowSelfSigned,
    [string]$ExpectedCameraId
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$localDirectory = Join-Path $projectRoot '.local'
$statePath = Join-Path $localDirectory 'processes.json'
$pythonExe = Join-Path $projectRoot '.venv\Scripts\python.exe'
$viteScript = Join-Path $projectRoot 'frontend\node_modules\vite\bin\vite.js'

# La comprobación de hardware es explícita y ocurre antes de cualquier arranque o migración.
if (-not $ValidateUniFi -and ($ConsoleUrl -or $AllowSelfSigned -or $ExpectedCameraId)) {
    throw 'ConsoleUrl, AllowSelfSigned y ExpectedCameraId requieren -ValidateUniFi.'
}
if ($ValidateUniFi) {
    if ($PSVersionTable.PSVersion.Major -lt 7) {
        throw 'La validación UniFi requiere PowerShell 7. Ejecuta pwsh -File .\scripts\start.ps1 -ValidateUniFi -ConsoleUrl https://IP-DE-TU-CONSOLA'
    }
    if (-not $ConsoleUrl) { throw 'Indica -ConsoleUrl con la consola verificada para usar -ValidateUniFi.' }
    $probeOptions = @{ ConsoleUrl = $ConsoleUrl; RequireConnectedCamera = $true }
    if ($AllowSelfSigned) { $probeOptions.AllowSelfSigned = $true }
    if ($ExpectedCameraId) { $probeOptions.ExpectedCameraId = $ExpectedCameraId }
    Write-Host 'Comprobación UniFi previa al arranque. La clave se solicita solo en esta terminal.'
    & (Join-Path $PSScriptRoot 'test-unifi-connection.ps1') @probeOptions
    Write-Host 'Consulta UniFi validada. Iniciando servicios locales; el receptor webhook se inicia por separado con scripts/start-unifi-webhook.ps1.'
}

if (-not (Test-Path -LiteralPath (Join-Path $projectRoot '.env')) -or
    -not (Test-Path -LiteralPath $pythonExe) -or
    -not (Test-Path -LiteralPath $viteScript)) {
    throw 'Primero ejecuta .\scripts\setup.ps1 desde la raíz del proyecto.'
}

# No reutilizar ni detener servicios ajenos que ya ocupen nuestros puertos.
if (Test-Path -LiteralPath $statePath) {
    $recordedProcesses = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
    $activeProcesses = @($recordedProcesses | Where-Object {
        $recordedProcess = Get-Process -Id $_.Id -ErrorAction SilentlyContinue
        $recordedProcess -and $recordedProcess.StartTime.ToUniversalTime().Ticks -eq [long]$_.StartedTicks
    })
    if ($activeProcesses.Count -gt 0) {
        throw 'Hay procesos de este laboratorio activos. Usa scripts/stop.ps1 antes de reiniciar.'
    }
}
foreach ($localPort in @(8000, 5173)) {
    if (Get-NetTCPConnection -LocalPort $localPort -State Listen -ErrorAction SilentlyContinue) {
        throw "El puerto $localPort ya está ocupado. No se modificó el proceso que lo utiliza."
    }
}

New-Item -ItemType Directory -Force -Path $localDirectory | Out-Null
$startedProcesses = @()
Push-Location -LiteralPath $projectRoot
try {
    if (-not $SkipDatabaseStart) {
        docker compose up -d --wait db
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo iniciar PostgreSQL. Revisa Docker Desktop.' }
    }
    & $pythonExe -m alembic -c backend/alembic.ini upgrade head
    if ($LASTEXITCODE -ne 0) { throw 'No se pudieron aplicar las migraciones.' }
    $backendDirectory = Join-Path $projectRoot 'backend'
    $env:ALLOW_SIMULATOR = 'false'
    foreach ($serviceName in @('api', 'frontend')) {
        if ($serviceName -eq 'frontend') {
            $executable = (Get-Command node.exe -ErrorAction Stop).Source
            $serviceArguments = @('"' + $viteScript + '"', '--host', '127.0.0.1', '--port', '5173')
            $serviceDirectory = Join-Path $projectRoot 'frontend'
        } elseif ($serviceName -eq 'api') {
            $executable = $pythonExe
            $serviceArguments = @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000', '--no-proxy-headers')
            $serviceDirectory = $backendDirectory
        } else {
            $executable = $pythonExe
            $serviceArguments = @('-m', 'app.worker')
            $serviceDirectory = $backendDirectory
        }
        $serviceProcess = Start-Process -FilePath $executable -ArgumentList $serviceArguments `
            -WorkingDirectory $serviceDirectory -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput (Join-Path $localDirectory "$serviceName.log") `
            -RedirectStandardError (Join-Path $localDirectory "$serviceName-error.log")
        $startedProcesses += [pscustomobject]@{
            Name = $serviceName
            Id = $serviceProcess.Id
            StartedTicks = $serviceProcess.StartTime.ToUniversalTime().Ticks
        }
        # Registrar inmediatamente para poder detener un arranque parcial.
        ConvertTo-Json -InputObject @($startedProcesses) | Set-Content -LiteralPath $statePath -Encoding utf8
    }
    $ready = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        try {
            $apiReady = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/health' -TimeoutSec 2
            $panelReady = Invoke-WebRequest -Uri 'http://127.0.0.1:5173/' -TimeoutSec 2 -UseBasicParsing
            if ($apiReady.status -eq 'ok' -and $panelReady.StatusCode -eq 200) { $ready = $true; break }
        } catch { }
        Start-Sleep -Milliseconds 500
    }
    foreach ($trackedProcess in $startedProcesses) {
        if (-not (Get-Process -Id $trackedProcess.Id -ErrorAction SilentlyContinue)) {
            throw "El servicio $($trackedProcess.Name) se detuvo. Revisa .local/ y ejecuta stop.ps1 antes de reintentar."
        }
    }
    if (-not $ready) { throw 'La aplicación no respondió a tiempo. Consulta los logs en .local/.' }
    Write-Host 'Panel: http://127.0.0.1:5173/'
    Write-Host 'API documentada: http://127.0.0.1:8000/api/docs'
    Write-Host 'Servicios en segundo plano, sin ventanas. Detener: .\scripts\stop.ps1'
} catch {
    Write-Host 'El arranque no terminó. Los procesos registrados pueden detenerse con scripts/stop.ps1.'
    throw
} finally { Pop-Location }
