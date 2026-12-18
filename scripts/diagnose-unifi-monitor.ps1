#requires -Version 7.0
<#
.SYNOPSIS
Diagnostica los dos GET del monitor usando la configuración privada ya guardada.
No muestra la clave, no escribe archivos y no modifica Protect.
.EXAMPLE
pwsh -File .\scripts\diagnose-unifi-monitor.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$projectRoot = Split-Path -Parent $PSScriptRoot
$configPath = Join-Path $projectRoot '.local/unifi-monitor.json'

function Show-Value([string]$Label, $Value) {
    if ($null -eq $Value) { return }
    if ($Value -is [array]) {
        if ($Value.Count -eq 0) { return }
        $Value = $Value -join ', '
    }
    Write-Host ("  {0}: {1}" -f $Label, $Value)
}

function Stop-WithHttpError([int]$StatusCode, [string]$Uri) {
    switch ($StatusCode) {
        401 { throw "HTTP 401 en GET $Uri : la consola rechazó la clave. Genera una API key LOCAL en Protect > Settings > Control Plane > Integrations. No uses la clave de la nube ni el secreto del webhook." }
        403 { throw "HTTP 403 en GET $Uri : acceso rechazado. Revisa los permisos de la integración de Protect." }
        404 { throw "HTTP 404 en GET $Uri : el destino respondió, pero no ofrece la ruta de Protect. Comprueba que sea la consola UniFi correcta y la ruta/VPN." }
        default { throw "HTTP $StatusCode en GET $Uri : la consulta no se completó. No se modificó ningún equipo." }
    }
}

if (-not (Test-Path -LiteralPath $configPath)) {
    throw 'No hay configuración privada. Ejecuta scripts/configure-unifi-monitor.ps1 con la clave local de Protect.'
}

$config = $null
$headers = @{}
try {
    $config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
    if (-not $config.console_url -or -not $config.api_key) {
        throw 'La configuración privada está incompleta. Vuelve a ejecutar scripts/configure-unifi-monitor.ps1.'
    }
    $headers = @{ 'X-API-KEY' = [string]$config.api_key; Accept = 'application/json' }
    $requestOptions = @{
        Method = 'Get'
        Headers = $headers
        TimeoutSec = 15
        MaximumRedirection = 0
        SkipHttpErrorCheck = $true
        ErrorAction = 'Stop'
    }
    if ($config.verify_tls -eq $false) {
        Write-Host 'TLS: validación omitida para esta consola, según la configuración guardada.'
        $requestOptions.SkipCertificateCheck = $true
    } else {
        Write-Host 'TLS: certificado validado.'
    }

    $base = ([string]$config.console_url).TrimEnd('/') + '/proxy/protect/integration/v1'
    $infoUri = "$base/meta/info"
    Write-Host "GET $infoUri"
    $infoResponse = Invoke-WebRequest @requestOptions -Uri $infoUri
    Write-Host "HTTP $($infoResponse.StatusCode)"
    if ($infoResponse.StatusCode -ne 200) { Stop-WithHttpError $infoResponse.StatusCode $infoUri }
    try { $info = $infoResponse.Content | ConvertFrom-Json }
    catch { throw 'La respuesta de versión no es JSON válido.' }
    if (-not $info.applicationVersion) { throw 'La respuesta no contiene applicationVersion.' }
    Write-Host "Protect: $($info.applicationVersion)"
    Write-Host "Campos de /meta/info: $(($info.PSObject.Properties.Name) -join ', ')"

    $camerasUri = "$base/cameras"
    Write-Host "GET $camerasUri"
    $cameraResponse = Invoke-WebRequest @requestOptions -Uri $camerasUri
    Write-Host "HTTP $($cameraResponse.StatusCode)"
    if ($cameraResponse.StatusCode -ne 200) { Stop-WithHttpError $cameraResponse.StatusCode $camerasUri }
    try { $cameraPayload = $cameraResponse.Content | ConvertFrom-Json }
    catch { throw 'La respuesta de cámaras no es JSON válido.' }
    $cameras = @($cameraPayload | Where-Object { $null -ne $_ })
    Write-Host "Equipos devueltos: $($cameras.Count)"
    if (-not $cameras.Count) {
        Write-Host 'La API respondió sin cámaras. Revisa el inventario de Protect.' -ForegroundColor Yellow
        return
    }

    $index = 0
    foreach ($camera in $cameras) {
        $index++
        Write-Host ''
        Write-Host "--- Cámara $index ---"
        Write-Host "  Campos devueltos: $(($camera.PSObject.Properties.Name) -join ', ')"
        Show-Value 'id' $camera.id
        Show-Value 'name' $camera.name
        Show-Value 'modelKey' $camera.modelKey
        Show-Value 'type' $camera.type
        Show-Value 'state' $camera.state
        Show-Value 'guid' $camera.guid
        Show-Value 'mac' $camera.mac
        Show-Value 'videoMode' $camera.videoMode
        Show-Value 'hdrType' $camera.hdrType
        Show-Value 'isMicEnabled' $camera.isMicEnabled
        Show-Value 'micVolume' $camera.micVolume
        Show-Value 'hasPackageCamera' $camera.hasPackageCamera
        if ($camera.featureFlags) {
            Show-Value 'featureFlags.smartDetectTypes' $camera.featureFlags.smartDetectTypes
            Show-Value 'featureFlags.smartDetectAudioTypes' $camera.featureFlags.smartDetectAudioTypes
            Show-Value 'featureFlags.videoModes' $camera.featureFlags.videoModes
            Show-Value 'featureFlags.hasHdr' $camera.featureFlags.hasHdr
            Show-Value 'featureFlags.hasMic' $camera.featureFlags.hasMic
            Show-Value 'featureFlags.hasSpeaker' $camera.featureFlags.hasSpeaker
            Show-Value 'featureFlags.hasLedStatus' $camera.featureFlags.hasLedStatus
            Show-Value 'featureFlags.supportFullHdSnapshot' $camera.featureFlags.supportFullHdSnapshot
        }
        if ($camera.smartDetectSettings) {
            Show-Value 'smartDetectSettings.objectTypes' $camera.smartDetectSettings.objectTypes
            Show-Value 'smartDetectSettings.audioTypes' $camera.smartDetectSettings.audioTypes
        }
        if ($camera.osdSettings) {
            Show-Value 'osdSettings.isNameEnabled' $camera.osdSettings.isNameEnabled
            Show-Value 'osdSettings.isDateEnabled' $camera.osdSettings.isDateEnabled
            Show-Value 'osdSettings.isLogoEnabled' $camera.osdSettings.isLogoEnabled
            Show-Value 'osdSettings.isDebugEnabled' $camera.osdSettings.isDebugEnabled
            Show-Value 'osdSettings.overlayLocation' $camera.osdSettings.overlayLocation
        }
        if ($camera.ledSettings) {
            Show-Value 'ledSettings.isEnabled' $camera.ledSettings.isEnabled
            Show-Value 'ledSettings.welcomeLed' $camera.ledSettings.welcomeLed
            Show-Value 'ledSettings.floodLed' $camera.ledSettings.floodLed
        }
    }
    Write-Host ''
    Write-Host 'Diagnóstico limitado a los dos GET de inventario. No acredita webhooks, reconocimiento facial ni asistencia.' -ForegroundColor Green
}
finally {
    if ($headers.Count) { $headers.Clear() }
    $config = $null
}
