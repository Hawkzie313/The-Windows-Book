$start = @{}
try { Get-StartApps | Where-Object { ([string]$_.AppID).Contains('!') } | ForEach-Object { $start[([string]$_.AppID).Split('!')[0].ToLower()] = [string]$_.Name } } catch {}
$st = @()
try { $st = @(Get-AppxPackage -PackageTypeFilter Main -ErrorAction Stop | Where-Object { -not $_.IsFramework -and -not $_.NonRemovable -and $_.SignatureKind -ne 'System' } |
  ForEach-Object { $nm = $start[([string]$_.PackageFamilyName).ToLower()]; if ($nm) { @{ n = $nm; v = [string]$_.Version; loc = [string]$_.InstallLocation; full = [string]$_.PackageFullName } } }) } catch {}
@{ store = $st } | ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'
