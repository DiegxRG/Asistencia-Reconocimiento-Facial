#requires -Version 7.0
<#
.SYNOPSIS
Inicia en primer plano la entrada UniFi, sin publicar la aplicación del laboratorio.
#>
[CmdletBinding()]
param(
    [string]$ListenAddress = '127.0.0.1',
    [ValidateRange(1024,65535)][int]$Port = 8010,
    [string]$TrustedProtectIp
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$pythonExe = Join-Path $projectRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $pythonExe)) { throw 'Primero prepara el entorno con scripts/setup.ps1.' }
$parsedIp = $null
if (-not [System.Net.IPAddress]::TryParse($ListenAddress, [ref]$parsedIp) -or
    $parsedIp.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork -or
    $ListenAddress -cne $parsedIp.IPAddressToString -or
    $ListenAddress -eq '0.0.0.0') {
    throw 'Indica una IPv4 concreta de esta computadora. No se acepta 0.0.0.0.'
}
$useTrustedIp = $PSBoundParameters.ContainsKey('TrustedProtectIp')
if ($useTrustedIp) {
    $privatePrefix = '^(10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)'
    $peer = $null
    if ($TrustedProtectIp -notmatch $privatePrefix -or
        -not [System.Net.IPAddress]::TryParse($TrustedProtectIp, [ref]$peer) -or
        $peer.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork -or
        $TrustedProtectIp -cne $peer.IPAddressToString) {
        throw 'TrustedProtectIp requiere una IPv4 privada concreta de Protect.'
    }
    if ($ListenAddress -notmatch $privatePrefix -or $ListenAddress -eq $TrustedProtectIp) {
        throw 'El modo sin token requiere una ListenAddress privada de esta computadora, distinta de TrustedProtectIp.'
    }
}
if (-not [System.Net.IPAddress]::IsLoopback($parsedIp)) {
    $localIps = @([System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
        Where-Object {$_.OperationalStatus -eq 'Up'} | ForEach-Object {$_.GetIPProperties().UnicastAddresses} |
        ForEach-Object {$_.Address.IPAddressToString})
    if ($ListenAddress -notin $localIps) { throw 'ListenAddress no pertenece a una interfaz activa de esta computadora.' }
}
$previousToken = [Environment]::GetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN', 'Process')
$previousTrustedIp = [Environment]::GetEnvironmentVariable('UNIFI_WEBHOOK_TRUSTED_IP', 'Process')
. (Join-Path $PSScriptRoot 'lib/unifi-webhook-secret.ps1')
$plainToken = $null
try {
    if ($useTrustedIp) {
        Write-Host "Modo piloto sin token: solo se acepta el origen TCP $TrustedProtectIp."
    } else {
        $plainToken = Get-UniFiWebhookToken
    }
    [Environment]::SetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN', $plainToken, 'Process')
    [Environment]::SetEnvironmentVariable('UNIFI_WEBHOOK_TRUSTED_IP', $TrustedProtectIp, 'Process')
    Push-Location -LiteralPath $projectRoot
    try {
        & $pythonExe -m alembic -c backend/alembic.ini upgrade head
        if ($LASTEXITCODE -ne 0) { throw 'No se aplicaron las migraciones. Comprueba PostgreSQL; no se inició el receptor.' }
        Write-Host "Receptor: http://${ListenAddress}:$Port/integrations/unifi/protect/webhook"
        Write-Host 'Solo captura mensajes. Ctrl+C detiene este receptor. No abre reglas de firewall.'
        & $pythonExe -m uvicorn app.integrations.unifi.webhook:app --app-dir backend --host $ListenAddress --port $Port --no-access-log --no-server-header --no-proxy-headers
        if ($LASTEXITCODE -ne 0) { throw 'El receptor terminó con error. Comprueba puerto, dirección y dependencias.' }
    } finally { Pop-Location }
}
finally {
    [Environment]::SetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN', $previousToken, 'Process')
    [Environment]::SetEnvironmentVariable('UNIFI_WEBHOOK_TRUSTED_IP', $previousTrustedIp, 'Process')
    $plainToken = $null
}
