$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\lib\ruta-colegio.ps1')
$source = @{IPAddress='10.51.1.25'; InterfaceIndex=18}
$route = @{NextHop='0.0.0.0'; InterfaceIndex=18}
$nic = @{Name='USB'; Status='Up'; HardwareInterface=$true; MediaType='802.3'; ifIndex=18}
function Assert-PathChoice([string]$Kind, [string]$Peer) {
    $choice = Select-TrenerPath $source $route $nic
    if ($Kind) {
        if ($choice.Kind -ne $Kind -or $choice.Peer -ne $Peer -or $choice.Address -ne $source.IPAddress) {
            throw "Selección incorrecta para $Kind"
        }
    } elseif ($choice) { throw 'Ruta no permitida' }
}
Assert-PathChoice Ethernet 10.51.1.1
$route.NextHop='10.51.1.254'
Assert-PathChoice
$route.NextHop='0.0.0.0'
$nic.HardwareInterface=$false
Assert-PathChoice
$nic.HardwareInterface=$true
$nic.MediaType='Native 802.11'
Assert-PathChoice
$nic.Name='wgwfm-test'
$source.IPAddress='192.168.2.1'
Assert-PathChoice Teleport 192.168.15.8
$route.InterfaceIndex=20
Assert-PathChoice
$route.InterfaceIndex=18
$source.IPAddress='192.168.2.9'
Assert-PathChoice
$source.IPAddress='192.168.2.1'
$nic.Status='Disconnected'
Assert-PathChoice
Write-Host 'Ocho pruebas de selección de ruta aprobadas.'
