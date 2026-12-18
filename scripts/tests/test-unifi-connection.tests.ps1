#requires -Version 7.0
# Pruebas sin red, claves reales, Docker ni servicios. No requiere Pester.
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$probePath = Join-Path $projectRoot 'scripts/test-unifi-connection.ps1'
$startPath = Join-Path $projectRoot 'scripts/start.ps1'
$fixtureState = @{
    Requests = [System.Collections.Generic.List[object]]::new()
    Prompts = 0
    Mode = 'ok'
    ExternalStarts = 0
}
$completed = 0
function Assert-True([bool]$Condition, [string]$Message) {
    if (-not $Condition) { throw $Message }
}
function Read-Host {
    param([string]$Prompt, [switch]$AsSecureString)
    $fixtureState.Prompts++
    ConvertTo-SecureString 'offline-fixture-key' -AsPlainText -Force
}
function Invoke-RestMethod {
    param([string]$Uri, [string]$Method, [hashtable]$Headers, [int]$TimeoutSec,
        [int]$MaximumRedirection, [string]$ErrorAction, [switch]$SkipCertificateCheck)
    Assert-True ($Method -eq 'Get' -and $MaximumRedirection -eq 0 -and
        $Headers['X-API-KEY'] -eq 'offline-fixture-key') 'La consulta cambió de método, autenticación o redirecciones.'
    Assert-True ($Uri.StartsWith('https://192.0.2.1/')) 'Destino inesperado en la prueba.'
    $fixtureState.Requests.Add(@{ Uri=$Uri; SkipCertificate=[bool]$SkipCertificateCheck })
    if ($fixtureState.Mode -eq '401' -or
        ($fixtureState.Mode -eq '404-meta' -and $Uri.EndsWith('/meta/info')) -or
        ($fixtureState.Mode -eq '404-cameras' -and $Uri.EndsWith('/cameras'))) {
        $status = $(if ($fixtureState.Mode -eq '401') { 401 } else { 404 })
        $response = [System.Net.Http.HttpResponseMessage]::new([System.Net.HttpStatusCode]$status)
        throw [Microsoft.PowerShell.Commands.HttpResponseException]::new('Error offline', $response)
    }
    if ($Uri.EndsWith('/meta/info')) { return [PSCustomObject]@{ applicationVersion='7.3.70' } }
    if ($fixtureState.Mode -eq 'bad-shape') { return [PSCustomObject]@{ notCamera='fixture' } }
    if ($fixtureState.Mode -eq 'empty') { return @() }
    @([PSCustomObject]@{
        id='fixture-camera'; modelKey='camera'; name='Equipo ficticio';
        state=$(if ($fixtureState.Mode -eq 'disconnected') { 'DISCONNECTED' } else { 'CONNECTED' });
        featureFlags=@{smartDetectTypes=@('person','face')}; smartDetectSettings=@{objectTypes=@('person')}
    })
}
function Start-Process { $fixtureState.ExternalStarts++; throw 'No deben iniciarse procesos en esta prueba.' }
function docker { $fixtureState.ExternalStarts++; throw 'No debe ejecutarse Docker en esta prueba.' }
function Expect-Failure([scriptblock]$Action, [string]$Pattern) {
    $failure = ''
    try { & $Action *> $null } catch { $failure = $_.Exception.Message }
    Assert-True ($failure -like $Pattern) "Se esperaba '$Pattern'; resultado: '$failure'"
    Assert-True (-not $failure.Contains('offline-fixture-key')) 'Se expuso la clave ficticia en el error.'
}

& $probePath -ConsoleUrl https://192.0.2.1 *> $null
Assert-True ($fixtureState.Requests.Count -eq 2 -and -not $fixtureState.Requests[0].SkipCertificate -and
    $fixtureState.Requests[1].Uri.EndsWith('/v1/cameras')) 'Falló el recorrido de dos GET.'
$completed++

$fixtureState.Requests.Clear()
$previousTlsCallback = [System.Net.ServicePointManager]::ServerCertificateValidationCallback
& $probePath -ConsoleUrl https://192.0.2.1 -AllowSelfSigned *> $null
Assert-True (@($fixtureState.Requests | Where-Object SkipCertificate).Count -eq 2) 'No se aplicó la opción TLS explícita.'
Assert-True ([object]::ReferenceEquals($previousTlsCallback, [System.Net.ServicePointManager]::ServerCertificateValidationCallback)) 'Se modificó la validación TLS global.'
$completed++

$beforePrompt = $fixtureState.Prompts
Expect-Failure { & $probePath -ConsoleUrl https://192.0.2.1/path } '*solo la dirección*'
Assert-True ($fixtureState.Prompts -eq $beforePrompt) 'Pidió una clave antes de rechazar el destino inválido.'
$completed++

$fixtureState.Mode = 'bad-shape'
Expect-Failure { & $probePath -ConsoleUrl https://192.0.2.1 } '*contrato esperado*'
$completed++

foreach ($case in @('404-meta', '404-cameras')) {
    $fixtureState.Mode = $case
    $fixtureState.Requests.Clear()
    $path = $(if ($case -eq '404-meta') { '/meta/info' } else { '/cameras' })
    $count = $(if ($case -eq '404-meta') { 1 } else { 2 })
    Expect-Failure { & $probePath -ConsoleUrl https://192.0.2.1 } "HTTP 404 en GET https://192.0.2.1/proxy/protect/integration/v1$path*"
    Assert-True ($fixtureState.Requests.Count -eq $count) 'No se detuvo en la ruta que falló.'
    $completed++
}
$fixtureState.Mode = '401'
Expect-Failure { & $probePath -ConsoleUrl https://192.0.2.1 } 'HTTP 401*'
$completed++

$fixtureState.Mode = 'empty'
Expect-Failure { & $probePath -ConsoleUrl https://192.0.2.1 -RequireConnectedCamera } '*no hay ninguna cámara CONNECTED*'
$completed++

$fixtureState.Mode = 'disconnected'
Expect-Failure { & $probePath -ConsoleUrl https://192.0.2.1 -ExpectedCameraId fixture-camera } '*cámara esperada está DISCONNECTED*'
$completed++

$fixtureState.Mode = 'ok'
Expect-Failure { & $probePath -ConsoleUrl https://192.0.2.1 -ExpectedCameraId other-camera } '*ExpectedCameraId*'
$completed++
& $probePath -ConsoleUrl https://192.0.2.1 -ExpectedCameraId fixture-camera -RequireConnectedCamera *> $null
$completed++

$beforePrompt = $fixtureState.Prompts
Expect-Failure { & $startPath -ConsoleUrl https://192.0.2.1 } '*requieren -ValidateUniFi*'
Expect-Failure { & $startPath -ValidateUniFi } '*Indica -ConsoleUrl*'
Assert-True ($fixtureState.Prompts -eq $beforePrompt) 'El arranque pidió clave pese a argumentos incompletos.'
$completed++

$fixtureState.Mode = '401'
Expect-Failure { & $startPath -ValidateUniFi -ConsoleUrl https://192.0.2.1 } 'HTTP 401*'
$fixtureState.Mode = 'disconnected'
Expect-Failure { & $startPath -ValidateUniFi -ConsoleUrl https://192.0.2.1 } '*no hay ninguna cámara CONNECTED*'
Assert-True ($fixtureState.ExternalStarts -eq 0) 'Se iniciaron servicios pese a fallar la validación UniFi.'
$completed++

$fixtureState.Mode = 'ok'
Expect-Failure { & $startPath -ValidateUniFi -ConsoleUrl https://192.0.2.1 -ExpectedCameraId other-camera } '*ExpectedCameraId*'
Assert-True ($fixtureState.ExternalStarts -eq 0) 'Se inició un servicio con otra cámara distinta de la esperada.'
$completed++

Write-Host "$completed pruebas offline UniFi aprobadas. Sin peticiones de red ni claves reales."
