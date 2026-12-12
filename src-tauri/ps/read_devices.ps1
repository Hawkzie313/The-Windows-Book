$cls = @('Keyboard', 'Mouse', 'Monitor', 'Camera', 'Image', 'AudioEndpoint', 'Printer', 'Biometric', 'XnaComposite', 'HIDClass', 'XboxComposite', 'SmartCardReader')
$pad = 'game controller|gamepad|joystick|wheel|xbox|dualsense|dualshock|controller|pen|touch screen'
$o = @(Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { ($cls -contains $_.Class) -and $_.FriendlyName -and ($_.Class -ne 'HIDClass' -or ($_.FriendlyName -match $pad -and $_.FriendlyName -notmatch 'system controller|consumer control|vendor-defined')) } |
  ForEach-Object { @{ name = [string]$_.FriendlyName; cls = [string]$_.Class; st = [string]$_.Status; id = [string]$_.InstanceId; prob = [int]$_.ConfigManagerErrorCode; maker = [string]$_.Manufacturer } })
$bat = @()
try {
  $ids = @(Get-PnpDevice -PresentOnly -ErrorAction Stop | Where-Object { $_.InstanceId -match '^(BTHENUM|BTHLE|BTHLEDEVICE)\' } | ForEach-Object { $_.InstanceId })
  if ($ids.Count) {
    $names = @{}; foreach ($d in Get-PnpDevice -InstanceId $ids -ErrorAction SilentlyContinue) { $names[$d.InstanceId] = $d.FriendlyName }
    $bat = @(Get-PnpDeviceProperty -InstanceId $ids -KeyName '{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2' -ErrorAction SilentlyContinue | Where-Object { $_.Data -ne $null } |
      ForEach-Object { @{ name = [string]$names[$_.InstanceId]; pct = [int]$_.Data } })
  }
} catch {}
@{ devs = $o; battery = $bat } | ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'
