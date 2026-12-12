$g = [string](RG 'HKCU:\Software\Microsoft\DirectX\UserGpuPreferences' 'DirectXUserGlobalSettings' '')
$b = $null; try { $w = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1; if ($w) { $b = [int]$w.CurrentBrightness } } catch {}
@{ dx = $g; brightness = $b } | ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'