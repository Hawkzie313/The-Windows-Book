$sh = New-Object -ComObject Shell.Application
$d = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object {
  $bl = $null; try { $bl = $sh.NameSpace(17).ParseName($_.DeviceID).ExtendedProperty('System.Volume.BitLockerProtection') } catch {}
  @{ d = ([string]$_.DeviceID).TrimEnd(':'); label = [string]$_.VolumeName; size = [double]$_.Size; free = [double]$_.FreeSpace; fs = [string]$_.FileSystem; bl = $(if ($bl -eq $null) { -1 } else { [int]$bl }) }
})
@{ drives = $d; sys = ([string]$env:SystemDrive).TrimEnd(':') } | ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'
