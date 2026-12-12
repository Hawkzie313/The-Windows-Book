$cls = 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e972-e325-11ce-bfc1-08002be10318}'
$ad = @(Get-NetAdapter | Sort-Object Status, Name | ForEach-Object {
  $cfg = Get-NetIPConfiguration -InterfaceIndex $_.ifIndex; $prof = Get-NetConnectionProfile -InterfaceIndex $_.ifIndex
  $ns = [string](RG ('HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces\' + $_.InterfaceGuid) 'NameServer' '')
  $wifi = ($_.NdisPhysicalMedium -eq 9); $pnp = $null
  if ($wifi) { $g = $_.InterfaceGuid
    Get-ChildItem $cls -ErrorAction SilentlyContinue | Where-Object { (Get-ItemProperty $_.PSPath -Name NetCfgInstanceId -ErrorAction SilentlyContinue).NetCfgInstanceId -eq $g } | Select-Object -First 1 | ForEach-Object {
      $pnp = [int](RG $_.PSPath 'PnPCapabilities' 0) } }
  @{ idx = [int]$_.ifIndex; name = [string]$_.Name; desc = [string]$_.InterfaceDescription; up = ($_.Status -eq 'Up'); speed = [string]$_.LinkSpeed; mac = [string]$_.MacAddress; virtual = [bool]$_.Virtual;
     ip = @($cfg.IPv4Address | ForEach-Object { $_.IPAddress }); gw = @($cfg.IPv4DefaultGateway | ForEach-Object { $_.NextHop }); dns = @($cfg.DNSServer | Where-Object { $_.AddressFamily -eq 2 } | ForEach-Object { $_.ServerAddresses });
     manual = [bool]$ns; net = [string]$prof.Name; cat = [string]$prof.NetworkCategory; wifi = $wifi; status = [string]$_.Status; pnp = $pnp } })
# power plan: Wireless Adapter Settings -> Power Saving Mode (last two hex values are AC, DC)
$q = @([regex]::Matches((powercfg.exe /q SCHEME_CURRENT 19cbb8fa-5279-450e-9fac-8a3d5fedd0c1 12bbebe6-58d6-4636-95bb-3217ef867c1a | Out-String), '0x([0-9a-fA-F]{8})') | ForEach-Object { [Convert]::ToInt32($_.Groups[1].Value, 16) })
$wps = if ($q.Count -ge 2) { @{ ac = $q[-2]; dc = $q[-1] } } else { $null }
$bat = [bool](Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue)
@{ adapters = $ad; wifiPs = $wps; battery = $bat } | ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'
