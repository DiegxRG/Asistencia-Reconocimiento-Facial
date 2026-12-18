[CmdletBinding()]
param(
    [ValidateRange(1,100)][int]$Limit = 10,
    [Nullable[guid]]$ReceiptId
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$pythonExe = Join-Path $projectRoot '.venv\Scripts\python.exe'
$receiptArguments = @('-m', 'app.integrations.unifi.receipts', '--limit', "$Limit")
if ($null -ne $ReceiptId) { $receiptArguments += @('--id', "$ReceiptId") }
Push-Location -LiteralPath (Join-Path $projectRoot 'backend')
try {
    & $pythonExe @receiptArguments
    if ($LASTEXITCODE -ne 0) { throw 'No se completó la consulta local de recepciones.' }
} finally { Pop-Location }
