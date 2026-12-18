#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$configure = Join-Path $projectRoot 'scripts/configure-unifi-monitor.ps1'
$fixture = @{ Prompts=0; Writes=0; Key='offline-protect-monitor-key'; Document=$null; Fail=$false }
$completed = 0
function Read-Host {
    param([string]$Prompt,[switch]$AsSecureString)
    if (-not $AsSecureString) { throw 'Se pidió una clave visible.' }
    $fixture.Prompts++
    ConvertTo-SecureString $fixture.Key -AsPlainText -Force
}
function New-Item { param($ItemType,$Path,[switch]$Force) }
function Set-Content {
    param([Parameter(ValueFromPipeline)]$Value,$LiteralPath,$Encoding)
    process {
        if ($LiteralPath -ne (Join-Path $projectRoot '.local/unifi-monitor.json')) { throw 'Destino incorrecto.' }
        if ($fixture.Fail) { throw "Detalle sensible ficticio: $($fixture.Key)" }
        $fixture.Writes++
        $fixture.Document = $Value | ConvertFrom-Json
    }
}
function Expect-Failure([scriptblock]$Action,[string]$Pattern) {
    $message=''
    try { & $Action *> $null } catch { $message=$_.Exception.Message }
    if ($message -notlike $Pattern) { throw "No se obtuvo el error esperado: $Pattern" }
    if ($message.Contains($fixture.Key)) { throw 'El error expuso la clave ficticia.' }
}
foreach ($url in @('http://192.0.2.1','https://user:password@192.0.2.1','https://192.0.2.1/path','https://192.0.2.1?key=x','https://192.0.2.1:0')) {
    Expect-Failure { & $configure -ConsoleUrl $url } '*dirección HTTPS*'
    $completed++
}
if ($fixture.Prompts -ne 0 -or $fixture.Writes -ne 0) { throw 'Se pidió o guardó una clave para una URL inválida.' }
$output = (& $configure -ConsoleUrl 'https://192.0.2.1' *>&1 | Out-String)
if ($fixture.Document.console_url -ne 'https://192.0.2.1' -or $fixture.Document.api_key -ne $fixture.Key -or
    $fixture.Document.verify_tls -ne $true -or $output.Contains($fixture.Key)) { throw 'Falló el guardado con TLS seguro.' }
$completed++
& $configure -ConsoleUrl 'https://192.0.2.1:8443' -AllowSelfSigned *> $null
if ($fixture.Document.verify_tls -ne $false -or $fixture.Document.console_url -ne 'https://192.0.2.1:8443') { throw 'No se respetó la opción explícita del certificado/puerto.' }
$completed++
$fixture.Fail=$true
Expect-Failure { & $configure -ConsoleUrl 'https://192.0.2.1' } '*No se pudo guardar la configuración privada*'
$fixture.Fail=$false
$completed++
$fixture.Key='invalid key with spaces'
Expect-Failure { & $configure -ConsoleUrl 'https://192.0.2.1' } '*ASCII visible*'
if ($fixture.Writes -ne 2) { throw 'Se escribió una configuración inválida.' }
$completed++
$diagnose = Join-Path $projectRoot 'scripts/diagnose-unifi-monitor.ps1'
$diag = @{
    HasConfig = $true
    Config = @{ console_url = 'https://192.0.2.1'; api_key = 'offline-diagnose-key'; verify_tls = $false }
    Status = @{ info = 200; cameras = 200 }
    Secret = 'offline-diagnose-secret-trap'
}
function Test-Path {
    param([string]$LiteralPath)
    if ($LiteralPath -notlike '*unifi-monitor.json') { throw 'Ruta de configuración inesperada.' }
    $diag.HasConfig
}
function Get-Content {
    param([string]$LiteralPath, [switch]$Raw)
    if ($LiteralPath -notlike '*unifi-monitor.json') { throw 'Ruta de configuración inesperada.' }
    $diag.Config | ConvertTo-Json
}
function Invoke-WebRequest {
    [CmdletBinding()]
    param($Method, $Headers, $TimeoutSec, $MaximumRedirection, [switch]$SkipHttpErrorCheck, [switch]$SkipCertificateCheck, $Uri)
    if ($Headers['X-API-KEY'] -ne $diag.Config.api_key) { throw 'No se envió la clave configurada.' }
    if (-not $SkipCertificateCheck) { throw 'No se respetó verify_tls=false.' }
    if ($Uri -like '*/meta/info') {
        $code = $diag.Status.info
        $content = if ($code -eq 200) { @{ applicationVersion = '7.3.70' } | ConvertTo-Json } else { '{}' }
    } elseif ($Uri -like '*/cameras') {
        $code = $diag.Status.cameras
        $content = if ($code -eq 200) {
            @(@{
                id = 'cam-1'; modelKey = 'camera'; state = 'CONNECTED'; name = 'Acceso'; type = 'UVC G6 Turret'
                guid = 'guid-1'; mac = '00:00:00:00:00:01'; videoMode = 'default'; hdrType = 'auto'
                isMicEnabled = $true; micVolume = 40; hasPackageCamera = $false
                featureFlags = @{ smartDetectTypes = @('person', 'face'); smartDetectAudioTypes = @(); videoModes = @('default', 'sport'); hasHdr = $true; hasMic = $true; hasSpeaker = $true; hasLedStatus = $true; supportFullHdSnapshot = $true }
                smartDetectSettings = @{ objectTypes = @('person', 'face'); audioTypes = @() }
                osdSettings = @{ isNameEnabled = $true; isDateEnabled = $true; isLogoEnabled = $false; isDebugEnabled = $false; overlayLocation = 'topLeft' }
                ledSettings = @{ isEnabled = $true; welcomeLed = $false; floodLed = $false }
                password = $diag.Secret; rtsps = $diag.Secret
            }) | ConvertTo-Json -Depth 5
        } else { '{}' }
    } else { throw "URI inesperada: $Uri" }
    [pscustomobject]@{ StatusCode = $code; Content = $content }
}
function Expect-DiagnoseFailure([scriptblock]$Action, [string]$Pattern) {
    $message = ''
    try { & $Action *> $null } catch { $message = $_.Exception.Message }
    if ($message -notlike $Pattern) { throw "No se obtuvo el error esperado: $Pattern" }
    if ($message.Contains($diag.Secret)) { throw 'El diagnóstico expuso un valor no permitido.' }
}
$output = (& $diagnose *>&1 | Out-String)
if ($output -notlike '*Protect: 7.3.70*' -or $output -notlike '*Equipos devueltos: 1*' -or
    $output -notlike '*featureFlags.smartDetectTypes*person, face*' -or
    $output -notlike '*osdSettings.overlayLocation*topLeft*' -or
    $output -notlike '*Campos devueltos*password*') { throw 'El diagnóstico no mostró la metadata esperada.' }
if ($output.Contains($diag.Secret)) { throw 'El diagnóstico expuso el valor ficticio no permitido.' }
$completed++
$diag.Status.info = 401
Expect-DiagnoseFailure { & $diagnose } '*HTTP 401*Integrations*'
$completed++
$diag.Status.info = 200
$diag.Status.cameras = 403
Expect-DiagnoseFailure { & $diagnose } '*HTTP 403*permisos*'
$completed++
$diag.Status.cameras = 200
$diag.HasConfig = $false
Expect-DiagnoseFailure { & $diagnose } '*No hay configuración privada*'
$diag.HasConfig = $true
$completed++
Write-Host "$completed pruebas offline de configuración y diagnóstico aprobadas. No se escribieron archivos ni se consultó Protect."
