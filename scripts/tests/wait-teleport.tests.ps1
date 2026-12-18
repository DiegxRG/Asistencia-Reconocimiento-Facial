$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\lib\wait-teleport.ps1')
& {
    function Start-Sleep([int]$Seconds) { $script:elapsed += $Seconds }
    function Test-TrenerTunnel { return (& $script:active $script:elapsed) }
    $script:elapsed = 0
    $script:active = { param($t) $true }
    if (-not (Wait-TrenerTeleport) -or $script:elapsed -ne 15) { throw 'Túnel estable' }
    $script:elapsed = 0
    $script:active = { param($t) $t -lt 11 -or $t -ge 30 }
    if (-not (Wait-TrenerTeleport) -or $script:elapsed -ne 45) { throw 'Recuperación tras caída' }
    $script:elapsed = 0
    $script:active = { param($t) ($t % 14) -lt 10 }
    if ((Wait-TrenerTeleport) -or $script:elapsed -ne 120) { throw 'Túnel inestable' }
}
Write-Host 'Tres pruebas de estabilidad de Teleport aprobadas.'
