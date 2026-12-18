function Wait-TrenerTeleport {
    # WiFiman puede crear y retirar el adaptador mientras Windows inicia WireGuard.
    $consecutive = 0
    for ($second = 0; $second -le 120; $second++) {
        if (Test-TrenerTunnel) {
            $consecutive++
            if ($consecutive -ge 16) { return $true }
        } elseif ($consecutive) {
            Write-Host 'WiFiman retiró el túnel durante la conexión. Seguimos esperando Teleport.'
            $consecutive = 0
        }
        if ($second -lt 120) { Start-Sleep -Seconds 1 }
    }
    return $false
}
