#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$startReceiver = Join-Path $projectRoot 'scripts/start-unifi-webhook.ps1'
$sendFixture = Join-Path $projectRoot 'scripts/test-unifi-webhook.ps1'
$configure = Join-Path $projectRoot 'scripts/configure-unifi-webhook.ps1'
$fixtureConfigPath = Join-Path $projectRoot '.local/unifi-webhook.json'
$fixtureState = @{Prompts=0; Requests=0; Writes=0; Token='offline-webhook-fixture-token-123456789'; RawFile=$null; WriteFailure=$false; ClipboardFailure=$false; Clipboard=$null; Fail=$false; NetworkFailure=$false; ExpectedUrl='http://127.0.0.1:8010/integrations/unifi/protect/webhook'}
$completed = 0
function Read-Host {
    param([string]$Prompt,[switch]$AsSecureString)
    if (-not $AsSecureString) { throw 'El prompt debe ocultar el secreto.' }
    $fixtureState.Prompts++
    ConvertTo-SecureString $fixtureState.Token -AsPlainText -Force
}
# Aislar todos los archivos privados. Nunca leer/sobrescribir la credencial real.
function Test-Path {
    param([string]$LiteralPath)
    if ($LiteralPath -like '*unifi-webhook.json') { return $null -ne $fixtureState.RawFile }
    Microsoft.PowerShell.Management\Test-Path -LiteralPath $LiteralPath
}
function Get-Content {
    [CmdletBinding()]
    param([string]$LiteralPath,[switch]$Raw)
    if ($LiteralPath -ne $fixtureConfigPath) { throw 'Lectura fuera de la configuración ficticia.' }
    $fixtureState.RawFile
}
function New-Item { param($ItemType,$Path,[switch]$Force) }
function Set-Content {
    [CmdletBinding()]
    param([Parameter(ValueFromPipeline)]$Value,$LiteralPath,$Encoding)
    process {
        if ($LiteralPath -ne $fixtureConfigPath) { throw 'Escritura fuera de la configuración ficticia.' }
        if ($fixtureState.WriteFailure) { throw "Detalle sensible ficticio: $($fixtureState.Token)" }
        $fixtureState.Writes++
        $fixtureState.RawFile=$Value
    }
}
function Set-Clipboard {
    [CmdletBinding()]
    param($Value)
    if ($fixtureState.ClipboardFailure) { throw "Detalle sensible ficticio: $Value" }
    $fixtureState.Clipboard=$Value
}
function Expect-Failure([scriptblock]$Action,[string]$Pattern) {
    $message = ''
    try { & $Action *> $null } catch { $message = $_.Exception.Message }
    if ($message -notlike $Pattern) { throw "No se obtuvo el error esperado: $Pattern" }
    if ($message.Contains($fixtureState.Token)) { throw 'Se expuso el secreto ficticio.' }
}
function Invoke-RestMethod {
    param([string]$Method,[uri]$Uri,[hashtable]$Headers,[string]$ContentType,[string]$Body,[int]$MaximumRedirection,[int]$TimeoutSec)
    $fixtureState.Requests++
    $payload = $Body | ConvertFrom-Json
    if ($Method -ne 'Post' -or $Uri.AbsoluteUri -ne $fixtureState.ExpectedUrl -or
        $Headers.Authorization -ne "Bearer $($fixtureState.Token)" -or $MaximumRedirection -ne 0 -or
        $ContentType -ne 'application/json' -or $payload.sent_by -ne 'local_test_script') { throw 'POST ficticio fuera del contrato.' }
    if ($fixtureState.NetworkFailure) { throw [System.Net.Http.HttpRequestException]::new("offline sensitive detail: $($fixtureState.Token)") }
    if ($fixtureState.Fail) {
        $response = [System.Net.Http.HttpResponseMessage]::new([System.Net.HttpStatusCode]::Unauthorized)
        throw [Microsoft.PowerShell.Commands.HttpResponseException]::new('Fixture', $response)
    }
    return @{ stored=$true; receipt_id='00000000-0000-4000-8000-000000000001' }
}
$previousToken = [Environment]::GetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN','Process')
try {
    [Environment]::SetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN',$null,'Process')
    foreach ($address in @('0.0.0.0','0','invalid')) {
        Expect-Failure { & $startReceiver -ListenAddress $address } '*IPv4 concreta*'
        $completed++
    }
    foreach ($peer in @('', '172.31.252.0/24', '127.0.0.1', '8.8.8.8')) {
        Expect-Failure { & $startReceiver -TrustedProtectIp $peer } '*IPv4 privada concreta de Protect*'
        $completed++
    }
    Expect-Failure { & $startReceiver -TrustedProtectIp '172.31.252.115' } '*ListenAddress privada*'
    $completed++
    Expect-Failure { & $startReceiver -ListenAddress '172.31.252.115' -TrustedProtectIp '172.31.252.115' } '*distinta de TrustedProtectIp*'
    $completed++
    Expect-Failure { & $sendFixture -ReceiverUrl 'http://127.0.0.1:8010/other' } '*URL completa del receptor*'
    $completed++
    if ($fixtureState.Prompts -ne 0) { throw 'Se pidió clave antes de rechazar argumentos.' }

    [Environment]::SetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN','preserved-short-fixture','Process')
    Expect-Failure { & $startReceiver } '*32 y 256 caracteres*'
    if ([Environment]::GetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN','Process') -ne 'preserved-short-fixture') { throw 'No se restauró el entorno.' }
    $completed++
    [Environment]::SetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN',$null,'Process')
    $fixtureState.Token='short-fixture'
    Expect-Failure { & $startReceiver } '*32 y 256 caracteres*'
    if ($fixtureState.Writes -ne 0 -or [Environment]::GetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN','Process')) { throw 'Persistió un secreto inválido.' }
    $completed++

    $fixtureState.Token='offline-webhook-fixture-token-123456789'
    $output=(& $sendFixture *>&1 | Out-String)
    if ($fixtureState.Requests -ne 1 -or $fixtureState.Writes -ne 1 -or $output.Contains($fixtureState.Token)) { throw 'Falló el primer guardado privado o el POST.' }
    $completed++
    $prompts=$fixtureState.Prompts
    $fixtureState.ExpectedUrl='http://192.0.2.1:8010/integrations/unifi/protect/webhook'
    & $sendFixture -ReceiverUrl $fixtureState.ExpectedUrl *> $null
    if ($fixtureState.Requests -ne 2 -or $fixtureState.Prompts -ne $prompts -or $fixtureState.Writes -ne 1) { throw 'El segundo proceso debe reutilizar el secreto guardado sin pedirlo ni cambiarlo.' }
    $completed++

    $fixtureState.NetworkFailure=$true
    Expect-Failure { & $sendFixture -ReceiverUrl $fixtureState.ExpectedUrl } 'No se confirmó POST http://192.0.2.1:8010/integrations/unifi/protect/webhook*ReceiverUrl*'
    $fixtureState.NetworkFailure=$false
    $completed++
    $fixtureState.Fail=$true
    Expect-Failure { & $sendFixture -ReceiverUrl $fixtureState.ExpectedUrl } 'HTTP 401:*'
    $fixtureState.Fail=$false
    $completed++

    $saved=$fixtureState.RawFile
    $fixtureState.Token='offline-environment-override-token-123456789'
    [Environment]::SetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN',$fixtureState.Token,'Process')
    & $sendFixture -ReceiverUrl $fixtureState.ExpectedUrl *> $null
    if ($fixtureState.RawFile -ne $saved -or $fixtureState.Prompts -ne $prompts) { throw 'La variable de entorno debe prevalecer sin sobrescribir el archivo.' }
    $completed++
    [Environment]::SetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN',$null,'Process')
    $fixtureState.Token='offline-webhook-fixture-token-123456789'
    & $sendFixture -ReceiverUrl $fixtureState.ExpectedUrl *> $null
    if ($fixtureState.Prompts -ne $prompts) { throw 'No se recuperó el valor persistente.' }
    $completed++

    $requests=$fixtureState.Requests
    $fixtureState.RawFile='{malformed'
    Expect-Failure { & $sendFixture -ReceiverUrl $fixtureState.ExpectedUrl } '*configuración privada del receptor no es válida*'
    $completed++
    $fixtureState.RawFile='{"token":"short"}'
    Expect-Failure { & $sendFixture -ReceiverUrl $fixtureState.ExpectedUrl } '*configuración privada del receptor no es válida*'
    if ($fixtureState.Prompts -ne $prompts -or $fixtureState.Requests -ne $requests) { throw 'Una configuración inválida no debe regenerarse ni enviar peticiones.' }
    $completed++

    $fixtureState.RawFile=$null
    $fixtureState.WriteFailure=$true
    Expect-Failure { & $sendFixture -ReceiverUrl $fixtureState.ExpectedUrl } '*No se pudo guardar el secreto*'
    if ($fixtureState.Requests -ne $requests) { throw 'Se envió un POST pese a fallar el guardado.' }
    $fixtureState.WriteFailure=$false
    $completed++
    $output=(& $configure *>&1 | Out-String)
    if (($fixtureState.RawFile | ConvertFrom-Json).token -ne $fixtureState.Token -or $output.Contains($fixtureState.Token)) { throw 'La configuración debe conservar exactamente el valor introducido sin imprimirlo.' }
    $completed++

    $prompts=$fixtureState.Prompts
    $output=(& $configure -CopyToClipboard *>&1 | Out-String)
    if ($fixtureState.Clipboard -ne $fixtureState.Token -or $fixtureState.Prompts -ne $prompts -or $output.Contains($fixtureState.Token)) { throw 'La copia explícita debe reutilizar el valor guardado sin mostrarlo.' }
    $completed++
    $fixtureState.ClipboardFailure=$true
    Expect-Failure { & $configure -CopyToClipboard } '*No se pudo copiar el secreto*'
    $completed++

    [Environment]::SetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN','invalid-short','Process')
    Expect-Failure { & $sendFixture -ReceiverUrl $fixtureState.ExpectedUrl } '*32 y 256 caracteres*'
    if ($fixtureState.Requests -ne $requests) { throw 'Un secreto inválido del entorno no debe permitir un POST.' }
    $completed++
} finally { [Environment]::SetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN',$previousToken,'Process') }
Write-Host "$completed pruebas offline de scripts webhook aprobadas. Sin tráfico, archivos privados reales, portapapeles ni procesos del receptor."
