#requires -Version 7.0
# Credencial del receptor local. Nunca leer/reutilizar la API key de Protect aquí.
function Get-UniFiWebhookConfigPath {
    [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../.local/unifi-webhook.json'))
}

function Assert-UniFiWebhookToken([object]$Token) {
    if ($Token -isnot [string] -or $Token.Length -lt 32 -or $Token.Length -gt 256 -or $Token -match '[^\x21-\x7E]') {
        throw 'El secreto requiere entre 32 y 256 caracteres ASCII visibles, sin espacios.'
    }
}

function Read-UniFiWebhookToken {
    $secureToken = Read-Host 'Secreto del RECEPTOR ya configurado en la alarma (se guardará para próximos arranques)' -AsSecureString
    $tokenPointer = [IntPtr]::Zero
    try {
        $tokenPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
        $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($tokenPointer)
        Assert-UniFiWebhookToken $token
        return $token
    } finally {
        if ($tokenPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($tokenPointer) }
        if ($secureToken) { $secureToken.Dispose() }
        $token = $null
    }
}

function Save-UniFiWebhookToken {
    param([string]$Token, [string]$ConfigPath = (Get-UniFiWebhookConfigPath))
    Assert-UniFiWebhookToken $Token
    try {
        New-Item -ItemType Directory -Path (Split-Path -Parent $ConfigPath) -Force | Out-Null
        @{ token = $Token } | ConvertTo-Json -Compress | Set-Content -LiteralPath $ConfigPath -Encoding utf8 -ErrorAction Stop
    } catch {
        throw 'No se pudo guardar el secreto del receptor en .local/unifi-webhook.json. Revisa los permisos; se omiten detalles sensibles.'
    }
    Write-Host 'Secreto del receptor guardado localmente; se reutilizará en los próximos arranques y pruebas.'
}

function Get-UniFiWebhookToken {
    param([string]$ConfigPath = (Get-UniFiWebhookConfigPath))
    $token = [Environment]::GetEnvironmentVariable('UNIFI_WEBHOOK_TOKEN', 'Process')
    if ($token) {
        Assert-UniFiWebhookToken $token
        return $token
    }
    if (Test-Path -LiteralPath $ConfigPath) {
        try {
            $document = Get-Content -LiteralPath $ConfigPath -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
            Assert-UniFiWebhookToken $document.token
            return $document.token
        } catch {
            throw 'La configuración privada del receptor no es válida. Ejecuta scripts/configure-unifi-webhook.ps1 para guardar de nuevo el mismo secreto de la alarma. Se omiten detalles sensibles.'
        }
    }
    $token = Read-UniFiWebhookToken
    Save-UniFiWebhookToken -Token $token -ConfigPath $ConfigPath
    return $token
}
