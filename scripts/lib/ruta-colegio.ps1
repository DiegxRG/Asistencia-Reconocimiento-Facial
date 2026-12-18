# Solo se acepta la ruta que Windows usaría para la consola fijada en el conector.
function Select-TrenerPath($Source, $Route, $Adapter) {
    if (!$Source -or !$Route -or !$Adapter -or $Adapter.Status -ne 'Up' -or
        $Source.InterfaceIndex -ne $Route.InterfaceIndex -or $Source.InterfaceIndex -ne $Adapter.ifIndex) { return }
    $ip = [string]$Source.IPAddress
    if ($Adapter.Name -like 'wgwfm*' -and $ip -eq '192.168.2.1') {
        return [pscustomobject]@{ Kind='Teleport'; Address=$ip; Peer='192.168.15.8' }
    }
    if ($Adapter.HardwareInterface -and $Adapter.MediaType -eq '802.3' -and
        $Route.NextHop -eq '0.0.0.0' -and $ip -match '^10\.' -and $ip -ne '10.51.1.1') {
        return [pscustomobject]@{ Kind='Ethernet'; Address=$ip; Peer='10.51.1.1' }
    }
}

function Get-TrenerPath {
    $path = @(Find-NetRoute -RemoteIPAddress '10.51.1.1' -ErrorAction SilentlyContinue)
    $source = @($path | Where-Object { $_.IPAddress })
    $route = @($path | Where-Object { $_.NextHop })
    if ($source.Count -ne 1 -or $route.Count -ne 1) { return }
    $adapter = Get-NetAdapter -InterfaceIndex $source[0].InterfaceIndex -ErrorAction SilentlyContinue
    Select-TrenerPath $source[0] $route[0] $adapter
}

function Assert-TrenerPath($Expected) {
    $actual = Get-TrenerPath
    if (!$actual -or $actual.Kind -ne $Expected.Kind -or $actual.Address -ne $Expected.Address) {
        throw 'Cambió la ruta a Protect. Espera a que se estabilice y abre Iniciar TRENER de nuevo.'
    }
}
