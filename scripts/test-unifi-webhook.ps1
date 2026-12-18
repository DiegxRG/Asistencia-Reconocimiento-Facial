#requires -Version 7.0
# Envío ficticio desde esta terminal: NO acredita envío desde Protect.
[CmdletBinding()]
param([uri]$ReceiverUrl = 'http://127.0.0.1:8010/integrations/unifi/protect/webhook')
$ErrorActionPreference = 'Stop'
if (-not $ReceiverUrl.IsAbsoluteUri -or $ReceiverUrl.Scheme -notin @('http','https') -or
    $ReceiverUrl.UserInfo -or $ReceiverUrl.Query -or $ReceiverUrl.Fragment -or
    $ReceiverUrl.AbsolutePath -cne '/integrations/unifi/protect/webhook') {
    throw 'Se requiere la URL completa del receptor, sin usuario, query ni fragmento.'
}
Write-Host "Destino del POST ficticio: $($ReceiverUrl.AbsoluteUri)"
. (Join-Path $PSScriptRoot 'lib/unifi-webhook-secret.ps1')
$headers = @{}
$plainToken = Get-UniFiWebhookToken
try {
    $headers = @{ Authorization = "Bearer $plainToken" }
    $payload = @{ alarm = @{name='Trener - prueba local del receptor';sources=@();triggers=@()};sent_by='local_test_script' } | ConvertTo-Json -Depth 5
    $response = Invoke-RestMethod -Method Post -Uri $ReceiverUrl -Headers $headers -ContentType 'application/json' -Body $payload -MaximumRedirection 0 -TimeoutSec 15
    if (-not $response.stored -or -not $response.receipt_id) { throw 'No se obtuvo confirmación de almacenamiento.' }
    Write-Host "Recepción ficticia guardada: $($response.receipt_id). No es una prueba de envío desde Protect."
} catch {
    $httpResponse = $_.Exception.Response
    if ($httpResponse -and $httpResponse.StatusCode) {
        throw "HTTP $([int]$httpResponse.StatusCode): POST $($ReceiverUrl.AbsoluteUri) no confirmó guardado. Revisa receptor, secreto y base de datos."
    }
    throw "No se confirmó POST $($ReceiverUrl.AbsoluteUri). Comprueba que el receptor siga abierto y que la dirección coincida con ListenAddress. Si lo iniciaste en una IP de LAN/VPN, especifica esa misma IP con -ReceiverUrl; el valor predeterminado es 127.0.0.1. No se muestran detalles sensibles del error."
} finally {
    $headers.Clear()
    $plainToken = $null
}
