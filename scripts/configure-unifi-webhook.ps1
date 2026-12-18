#requires -Version 7.0
# Guardado explícito del secreto existente. No genera uno nuevo ni modifica Protect.
[CmdletBinding()]
param([switch]$CopyToClipboard)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib/unifi-webhook-secret.ps1')
$token = $null
try {
    if ($CopyToClipboard) {
        $token = Get-UniFiWebhookToken
        try { Set-Clipboard -Value $token -ErrorAction Stop }
        catch { throw 'No se pudo copiar el secreto al portapapeles. Se omiten detalles sensibles.' }
        Write-Host 'Secreto del receptor copiado al portapapeles para pegarlo en la autenticación de la alarma. No se muestra en terminal.'
    } else {
        $token = Read-UniFiWebhookToken
        Save-UniFiWebhookToken -Token $token
        Write-Host 'Guarda el mismo valor que ya usa Protect. Si lo cambias, actualiza la alarma y reinicia el receptor.'
    }
} finally { $token = $null }
