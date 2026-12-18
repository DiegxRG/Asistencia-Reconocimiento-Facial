#requires -Version 7.0
[CmdletBinding()]
param([switch]$SinVentana)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$portal = 'http://127.0.0.1:5173'
. (Join-Path $PSScriptRoot 'lib\ruta-colegio.ps1')

function Test-TrenerService([string]$Url, [string]$Field, [string]$Expected) {
    try {
        $info = Invoke-RestMethod -Uri $Url -NoProxy -TimeoutSec 3 -MaximumRedirection 0
        return $info.$Field -eq $Expected
    } catch { return $false }
}
function Test-TrenerTunnel {
    foreach ($adapter in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
        if ($adapter.Name -notlike 'wgwfm*' -or $adapter.OperationalStatus -ne 'Up') { continue }
        foreach ($ip in $adapter.GetIPProperties().UnicastAddresses) {
            if ($ip.Address.IPAddressToString -eq '192.168.2.1' -and $ip.DuplicateAddressDetectionState -eq 'Preferred') { return $true }
        }
    }
    return $false
}
. (Join-Path $PSScriptRoot 'lib\wait-teleport.ps1')
function Test-TrenerDocker {
    docker info --format '{{.ServerVersion}}' *> $null
    return $LASTEXITCODE -eq 0
}
Push-Location -LiteralPath $root
try {
    if (-not (Test-TrenerDocker)) {
        Write-Host 'Iniciando Docker Desktop...'
        if (-not (Get-Process 'Docker Desktop' -ErrorAction SilentlyContinue)) {
            Start-Process -FilePath "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe" -WindowStyle Hidden
        }
        for ($i=0; $i -lt 60 -and -not (Test-TrenerDocker); $i++) { Start-Sleep -Seconds 2 }
        if (-not (Test-TrenerDocker)) { throw 'Docker Desktop no está disponible.' }
    }
    if (-not (Test-TrenerService "$portal/api/health" 'status' 'ok')) {
        & (Join-Path $PSScriptRoot 'start.ps1')
    }
    if (-not (Test-TrenerService "$portal/api/health" 'status' 'ok')) { throw 'Revisa el servicio local de TRENER.' }
    if (-not $SinVentana) { Start-Process -FilePath "$portal/ingreso-hoy" }
    $network = Get-TrenerPath
    if (!$network -and -not (Test-TrenerTunnel)) {
        if (-not $SinVentana) { & (Join-Path $PSScriptRoot 'reparar-wifiman.ps1') }
        Write-Host 'En WiFiman pulsa Conectar en Teleport. TRENER esperará hasta dos minutos.'
        if (-not $SinVentana) {
            Start-Process -FilePath "$env:ProgramFiles\WiFiman Desktop\wifiman-desktop.exe" -WindowStyle Normal
        }
    }
    if ($network.Kind -ne 'Ethernet') {
        Write-Host 'Comprobando que Teleport permanezca conectado durante 15 segundos...'
        while (-not (Wait-TrenerTeleport)) {
            $network = Get-TrenerPath
            if ($network.Kind -eq 'Ethernet') { break }
            if ($SinVentana -or (Read-Host 'Teleport no está estable. El portal sigue activo sin cámara. ¿Esperar otros dos minutos? [S/N]') -notmatch '^(s|sí|si)$') {
                throw 'No hay una ruta estable por cable o Teleport.'
            }
        }
        $network = Get-TrenerPath
    }
    if (!$network) { throw 'Windows no dirige el tráfico a Protect por Ethernet directa ni por el túnel previsto.' }
    $address = $network.Address
    $receiver = "http://${address}:8010/health"
    Write-Host "Ruta a Protect por $($network.Kind). Comprobando certificado..."
    Push-Location -LiteralPath (Join-Path $root 'backend')
    try {
        & (Join-Path $root '.venv\Scripts\python.exe') -c 'from app.integrations.unifi.face_connector import ConsoleSession, CONSOLE, PIN; ConsoleSession(CONSOLE,PIN).verify_tls()' 2>$null
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo verificar la conexión HTTPS a Protect. Comprueba el túnel y el certificado.' }
    } finally { Pop-Location }
    Assert-TrenerPath $network
    $inventory = Invoke-RestMethod "$portal/api/integrations/unifi/check" -Method Post -NoProxy -TimeoutSec 45
    if ($inventory.connection.state -ne 'connected' -or !($inventory.cameras | Where-Object {
        $_.id -eq '6b174bfc015d8603e4000db7' -and $_.state -eq 'CONNECTED'
    })) { throw 'No se pudo confirmar la G6 Turret conectada en Protect. Comprueba el inventario.' }
    Write-Host "Protect $($inventory.connection.protect_version) y G6 Turret conectados."
    Write-Host "Destino de la alarma http://${address}:8010/integrations/unifi/protect/webhook"
    Assert-TrenerPath $network
    if (-not (Test-TrenerService $receiver 'purpose' 'webhook_capture')) {
        if (Get-NetTCPConnection -LocalPort 8010 -State Listen -ErrorAction SilentlyContinue |
            Where-Object { $_.LocalAddress -in @($address,'0.0.0.0','::') }) {
            throw 'El puerto del receptor está ocupado por otro servicio.'
        }
        $script = Join-Path $PSScriptRoot 'start-unifi-webhook.ps1'
        $watch = Start-Process -FilePath 'pwsh.exe' -WindowStyle Hidden -PassThru -WorkingDirectory $root `
            -ArgumentList @('-NoProfile','-File',('"' + $script + '"'),'-ListenAddress',$address,'-TrustedProtectIp',$network.Peer) `
            -RedirectStandardOutput (Join-Path $root ".local\receiver-$address.log") `
            -RedirectStandardError (Join-Path $root ".local\receiver-$address-error.log")
        for ($i=0; $i -lt 60 -and -not $watch.HasExited -and -not (Test-TrenerService $receiver 'purpose' 'webhook_capture'); $i++) {
            Start-Sleep -Seconds 1
        }
    }
    Assert-TrenerPath $network
    if (!(Test-TrenerService $receiver 'purpose' 'webhook_capture') -or !(Test-TrenerService $receiver 'status' 'ready')) {
        throw "No se pudo iniciar el receptor. Revisa .local\receiver-$address-error.log"
    }
    Write-Host 'Receptor local listo. Verifica la entrega desde Protect con Test Alarm antes de presentar.'
    $school = Invoke-RestMethod "$portal/api/pilot/ingress/school" -NoProxy -TimeoutSec 10
    Write-Host "TRENER disponible. Matrículas: $($school.enrollments.Count). Receptor listo."
    if (-not $school.mode.ready) {
        $faces = "$portal/api/integrations/unifi/faces"
        $state = Invoke-RestMethod $faces -NoProxy -TimeoutSec 5
        if ($state.configured -and $state.paused -and !$state.busy -and $state.message -like 'Falló el transporte HTTPS*') {
            Write-Host 'Revalidando el conector tras recuperar el túnel...'
            Invoke-RestMethod "$faces/check" -NoProxy -Method Post -TimeoutSec 65 -Headers @{'X-Trener-Local'='1'} -ContentType 'application/json' -Body '{}' | Out-Null
            $school = Invoke-RestMethod "$portal/api/pilot/ingress/school" -NoProxy -TimeoutSec 10
        }
        if (-not $school.mode.ready) { throw 'Comprueba la cuenta local en Cámaras e identidades.' }
    }
    if (-not $school.is_open) { Write-Host 'Jornada cerrada.' }
    elseif ($school.mode.automatic) { Write-Host 'Registro automático habilitado.' }
    else { Write-Host 'Registro con confirmación. Puedes cambiarlo en Ingreso de hoy.' }
} finally { Pop-Location }
