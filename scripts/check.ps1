$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$powerShellExe = (Get-Command pwsh -ErrorAction Stop).Source
foreach ($suite in @('test-unifi-connection.tests.ps1','test-unifi-webhook-scripts.tests.ps1','test-unifi-monitor.tests.ps1','wait-teleport.tests.ps1','ruta-colegio.tests.ps1','reparar-wifiman.tests.ps1')) {
    & $powerShellExe -NoProfile -File (Join-Path $PSScriptRoot "tests\$suite")
    if ($LASTEXITCODE -ne 0) { throw "Falló la suite offline $suite." }
}
Push-Location -LiteralPath (Join-Path $projectRoot 'backend')
try {
    & '..\.venv\Scripts\python.exe' -m pytest -q --tb=short
    if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de backend.' }
} finally { Pop-Location }
Push-Location -LiteralPath (Join-Path $projectRoot 'frontend')
try {
    npm.cmd test
    if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de frontend.' }
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación del frontend.' }
} finally { Pop-Location }

