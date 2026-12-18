$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\reparar-wifiman.ps1')
function Assert-TrenerPlan($Client, $Daemon, $State, $Connected, $Expected) {
    if ((Get-TrenerRepairPlan $Client $Daemon $State $Connected) -ne $Expected) { throw "Plan incorrecto: $Expected" }
}
Assert-TrenerPlan $clientHash $serviceHash Running $true Healthy
Assert-TrenerPlan $clientHash $serviceHash Running $false Healthy
Assert-TrenerPlan $clientHash $serviceHash Stopped $false Start
Assert-TrenerPlan $clientHash $previousHash Running $false Replace
Assert-TrenerPlan $clientHash $previousHash Stopped $false Replace
Assert-TrenerPlan $clientHash $previousHash Running $true Wait
Assert-TrenerPlan $clientHash $serviceHash StartPending $false Wait
Assert-TrenerPlan future $previousHash Running $false Unknown
Assert-TrenerPlan $clientHash unknown Stopped $false Unknown
Write-Host '9 decisiones de diagnóstico verificadas sin modificar servicios.'
