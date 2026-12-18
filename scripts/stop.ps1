$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$statePath = Join-Path $projectRoot '.local\processes.json'
if (-not (Test-Path -LiteralPath $statePath)) {
    Write-Host 'No hay servicios registrados por start.ps1. Los procesos iniciados en terminal se detienen con Ctrl+C.'
    exit 0
}
$trackedProcesses = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
foreach ($trackedProcess in $trackedProcesses) {
    $actualProcess = Get-Process -Id $trackedProcess.Id -ErrorAction SilentlyContinue
    # Un PID puede reutilizarse: comprobar además la fecha de creación.
    if ($actualProcess -and $actualProcess.StartTime.ToUniversalTime().Ticks -eq [long]$trackedProcess.StartedTicks) {
        Stop-Process -Id $actualProcess.Id
        Write-Host "Detenido: $($trackedProcess.Name)"
    }
}
Write-Host 'PostgreSQL y sus datos siguen conservados. Para parar la base: docker compose stop db'

