#requires -Version 7.0
# Configuración local del backend. No envía ni muestra la clave de Protect.
[CmdletBinding()]
param([Parameter(Mandatory)][uri]$ConsoleUrl, [switch]$AllowSelfSigned)
$ErrorActionPreference = 'Stop'
if (-not $ConsoleUrl.IsAbsoluteUri -or $ConsoleUrl.Scheme -ne 'https' -or $ConsoleUrl.UserInfo -or
    $ConsoleUrl.Query -or $ConsoleUrl.Fragment -or $ConsoleUrl.AbsolutePath -ne '/' -or $ConsoleUrl.Port -lt 1 -or $ConsoleUrl.AbsoluteUri.Length -gt 512) {
    throw 'Indica solo la dirección HTTPS de la consola UniFi verificada, sin usuario, ruta ni parámetros.'
}
$projectRoot = Split-Path -Parent $PSScriptRoot
$localDirectory = Join-Path $projectRoot '.local'
$configPath = Join-Path $localDirectory 'unifi-monitor.json'
$secureKey = Read-Host 'API key LOCAL de Protect para el panel (no es el secreto del webhook)' -AsSecureString
$pointer = [IntPtr]::Zero
$key = $null
$config = $null
try {
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
    $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    if (-not $key -or $key.Length -gt 4096 -or $key -match '[^\x21-\x7E]') { throw 'La clave debe ser ASCII visible, sin espacios ni saltos de línea.' }
    $config = @{ console_url=$ConsoleUrl.GetLeftPart([System.UriPartial]::Authority); api_key=$key; verify_tls=(-not [bool]$AllowSelfSigned) }
    try {
        New-Item -ItemType Directory -Path $localDirectory -Force | Out-Null
        $config | ConvertTo-Json | Set-Content -LiteralPath $configPath -Encoding utf8
    } catch { throw 'No se pudo guardar la configuración privada. Revisa permisos del directorio .local; se omiten detalles sensibles.' }
    Write-Host 'Configuración guardada para el backend en .local/unifi-monitor.json (archivo privado ignorado por Git).'
    Write-Host 'El panel ya puede leer esta configuración; usa Comprobar Protect. No se ha realizado una consulta con este comando.'
} finally {
    if ($config) { $config.Clear() }
    $key = $null
    if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
    $secureKey.Dispose()
}
