#requires -Version 7.0
[CmdletBinding()]
param([switch]$Diagnostico, [switch]$Elevado)
$ErrorActionPreference = 'Stop'
# Huellas de los dos archivos extraídos del paquete oficial 1.3.3 amd64
# contrastado con el manifiesto WinGet el 18/12/2026.
$clientHash = '89DF2EAFAC6C110FED01E474061F95DC3E79104DB7504718F1E07007B14A8E22'
$serviceHash = 'E90F9DEA7B578AED9D8B559BF1DB6E743F3C6778B5A0F2A699AE5E439D021C99'
$previousHash = '604D99BC07099BDEA01F5FC0F3235F235DFC6C06DA95CF310ECE6DAC898026A3'
$folder = Join-Path ([Environment]::GetFolderPath('ProgramFiles')) 'WiFiman Desktop'
$client = Join-Path $folder 'wifiman-desktop.exe'
$target = Join-Path $folder 'wifiman-desktopd.exe'
$source = Join-Path (Split-Path -Parent $PSScriptRoot) '.local\wifi-verify-133\wifiman-desktopd.exe'
$serviceName = 'wifiman-desktop'

function Get-TrenerRepairPlan($ClientDigest, $ServiceDigest, $State, $Connected) {
    if ($ClientDigest -ne $clientHash -or $ServiceDigest -notin @($serviceHash,$previousHash)) { return 'Unknown' }
    if ($State -notin @('Running','Stopped')) { return 'Wait' }
    if ($ServiceDigest -eq $serviceHash -and $State -eq 'Running') { return 'Healthy' }
    if ($Connected) { return 'Wait' }
    if ($ServiceDigest -eq $previousHash) { return 'Replace' }
    return 'Start'
}

function Get-TrenerWiFimanState {
    $svc = Get-CimInstance Win32_Service -Filter "Name='wifiman-desktop'"
    if (!$svc -or $svc.PathName.Trim('"') -ne $target) { throw 'Ruta de servicio no reconocida. Revisa la instalación oficial de WiFiman.' }
    $active = [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
        Where-Object { $_.Name -like 'wgwfm*' -and $_.OperationalStatus -eq 'Up' }
    Get-TrenerRepairPlan (Get-FileHash $client).Hash (Get-FileHash $target).Hash $svc.State ([bool]$active)
}

function Repair-TrenerServiceFile {
    if ((Get-FileHash -LiteralPath $source).Hash -ne $serviceHash) { throw 'Copia de recuperación inválida.' }
    $stage = "$target.$([guid]::NewGuid()).stage"
    $backup = "$target.$([guid]::NewGuid()).bak"
    [IO.File]::Copy($source,$stage,$false)
    try {
        if ((Get-FileHash $stage).Hash -ne $serviceHash -or (Get-TrenerWiFimanState) -ne 'Replace') {
            throw 'Cambió el estado antes de reparar. No se reemplazó el servicio.'
        }
        $running = (Get-Service $serviceName).Status -eq 'Running'
        if ($running) { Stop-Service -Name $serviceName }
        try {
            [IO.File]::Replace($stage,$target,$backup)
            if ((Get-FileHash $target).Hash -ne $serviceHash) { throw 'La copia instalada no coincide.' }
            Start-Service -Name $serviceName
            Start-Sleep -Seconds 6
            if ((Get-TrenerWiFimanState) -ne 'Healthy') { throw 'El servicio no se mantuvo activo.' }
        } catch {
            if ((Test-Path -LiteralPath $backup) -and (Get-FileHash $backup).Hash -eq $previousHash) {
                Stop-Service -Name $serviceName
                [IO.File]::Replace($backup,$target,"$backup.failed")
            }
            if ($running) { Start-Service -Name $serviceName }
            throw
        }
    } finally {
        if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage }
    }
}

if ($MyInvocation.InvocationName -eq '.') { return }
$plan = Get-TrenerWiFimanState
switch ($plan) {
    'Healthy' { Write-Host 'WiFiman 1.3.3 verificado. Servicio activo, sin cambios.'; return }
    'Unknown' { Write-Warning 'Versión diferente o archivos no reconocidos. No se aplicará la reparación 1.3.3.'; return }
    'Wait' { throw 'Hay una conexión activa o una transición del servicio. No se interrumpió.' }
    'Start' { Write-Host 'WiFiman está detenido. Se requiere iniciar el servicio.' }
    'Replace' { Write-Host 'Detectada la mezcla de versiones del 18/12. Se requiere restaurar el servicio verificado.' }
}
if ($Diagnostico) { return }
if (!$Elevado) {
    $process = Start-Process -FilePath (Join-Path $PSHOME 'pwsh.exe') -WindowStyle Hidden -Verb RunAs -Wait -PassThru `
        -ArgumentList @('-NoProfile','-NonInteractive','-File',('"' + $PSCommandPath + '"'),'-Elevado')
    if ($process.ExitCode -ne 0 -or (Get-TrenerWiFimanState) -ne 'Healthy') {
        throw 'No se confirmó la recuperación. Comprueba el servicio y la copia local verificada.'
    }
    Write-Host 'Servicio WiFiman verificado tras la recuperación.'
} elseif ($plan -eq 'Start') {
    Start-Service -Name $serviceName
    Start-Sleep -Seconds 5
    if ((Get-TrenerWiFimanState) -ne 'Healthy') { throw 'No se mantuvo activo el servicio.' }
} else {
    Repair-TrenerServiceFile
}
