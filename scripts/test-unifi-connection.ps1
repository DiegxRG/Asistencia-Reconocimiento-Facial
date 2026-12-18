#requires -Version 7.0
<#
.SYNOPSIS
Comprueba la API local de Protect mediante dos consultas GET, sin modificar equipos.
.EXAMPLE
.\scripts\test-unifi-connection.ps1 -ConsoleUrl https://192.168.1.1
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [uri]$ConsoleUrl,
    [switch]$AllowSelfSigned,
    [switch]$RequireConnectedCamera,
    [string]$ExpectedCameraId
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if (-not $ConsoleUrl.IsAbsoluteUri -or $ConsoleUrl.Scheme -ne 'https' -or
    $ConsoleUrl.UserInfo -or $ConsoleUrl.Query -or $ConsoleUrl.Fragment -or
    $ConsoleUrl.AbsolutePath -ne '/') {
    throw 'Usa solo la dirección HTTPS de la consola, sin usuario, ruta ni parámetros. Ejemplo: https://192.168.1.1'
}

$baseUrl = $ConsoleUrl.GetLeftPart([System.UriPartial]::Authority)
$secureKey = Read-Host 'API key LOCAL de la consola (entrada oculta)' -AsSecureString
$keyPointer = [IntPtr]::Zero
$apiKey = $null
$headers = @{}
try {
    $keyPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
    $apiKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPointer)
    if ([string]::IsNullOrWhiteSpace($apiKey)) { throw 'La clave no puede estar vacía.' }
    $headers = @{ 'X-API-KEY' = $apiKey; Accept = 'application/json' }
    $requestOptions = @{
        Method = 'Get'
        Headers = $headers
        TimeoutSec = 15
        MaximumRedirection = 0
        ErrorAction = 'Stop'
    }
    if ($AllowSelfSigned) {
        Write-Host 'Prueba local: se omite la validación del certificado TLS en estas dos consultas.' -ForegroundColor Yellow
        $requestOptions.SkipCertificateCheck = $true
    }
    $requestUri = "$baseUrl/proxy/protect/integration/v1/meta/info"
    try {
        Write-Host "GET $requestUri"
        $info = Invoke-RestMethod @requestOptions -Uri $requestUri
        Write-Host 'Consulta de versión: HTTP correcto.' -ForegroundColor Green
        $requestUri = "$baseUrl/proxy/protect/integration/v1/cameras"
        Write-Host "GET $requestUri"
        $cameraResponse = Invoke-RestMethod @requestOptions -Uri $requestUri
    }
    catch {
        $response = $_.Exception.Response
        if ($response -and $response.StatusCode) {
            switch ([int]$response.StatusCode) {
                401 { throw "HTTP 401 en GET $requestUri : la consola no aceptó la clave. Comprueba la clave de integración LOCAL." }
                403 { throw "HTTP 403 en GET $requestUri : acceso rechazado. Comprueba los permisos de integración en la consola." }
                404 { throw "HTTP 404 en GET $requestUri : un servidor HTTP respondió, pero no ofrece esta ruta. Esto no confirma la identidad de la consola ni la validez de la clave. Compara la IP y el prefijo con Integraciones > API Request Format de tu consola. Comparte solo la URL, sin cabeceras ni clave." }
                default { throw "HTTP $([int]$response.StatusCode) en GET $requestUri : la consola no completó la consulta. No se modificó ningún equipo." }
            }
        }
        throw "No se completó GET $requestUri . Comprueba dirección, red/VLAN, puerto 443 y confianza del certificado. Para una consola local conocida con certificado autofirmado existe -AllowSelfSigned."
    }

    if (-not $info.applicationVersion) {
        throw 'La respuesta no contiene applicationVersion; no se puede acreditar que corresponda a la API de Protect.'
    }
    $cameras = @($cameraResponse | Where-Object { $null -ne $_ })
    foreach ($camera in $cameras) {
        if (-not $camera.id -or $camera.modelKey -ne 'camera') {
            throw 'La lista recibida no coincide con el contrato esperado de cámaras. No se interpretó como una conexión válida.'
        }
    }
    if ($ExpectedCameraId) {
        $expectedCamera = @($cameras | Where-Object { $_.id -ceq $ExpectedCameraId })
        if ($expectedCamera.Count -ne 1) {
            throw 'La API responde, pero no aparece exactamente una cámara con ExpectedCameraId. Confirma consola, identificador e inventario.'
        }
        if ($expectedCamera[0].state -ne 'CONNECTED') {
            throw "La API responde, pero la cámara esperada está $($expectedCamera[0].state). Revisa alimentación PoE, red y estado en Protect."
        }
    }
    if ($RequireConnectedCamera -and -not @($cameras | Where-Object { $_.state -eq 'CONNECTED' }).Count) {
        throw 'La API responde, pero no hay ninguna cámara CONNECTED. Revisa el inventario y la conexión de las cámaras.'
    }
    Write-Host "Protect responde: $($info.applicationVersion)" -ForegroundColor Green
    Write-Host "Cámaras listadas: $($cameras.Count)"
    $cameras | ForEach-Object {
        [PSCustomObject]@{
            Id = $_.id
            Nombre = $_.name
            Modelo = $(if ($_.type) { $_.type } else { $_.modelKey })
            Estado = $_.state
            TiposSoportados = ($_.featureFlags.smartDetectTypes -join ', ')
            TiposConfigurados = ($_.smartDetectSettings.objectTypes -join ', ')
        }
    } | Format-Table -AutoSize -Wrap
    if ($ExpectedCameraId -or $RequireConnectedCamera) {
        Write-Host 'Validación de cámara conectada: correcta para esta consulta.' -ForegroundColor Green
    }
    Write-Host 'Resultado limitado a consultas de API. No acredita recepción de webhooks, reconocimiento facial ni asistencia.'
}
finally {
    $headers.Clear()
    $apiKey = $null
    if ($keyPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPointer) }
    if ($secureKey) { $secureKey.Dispose() }
}
