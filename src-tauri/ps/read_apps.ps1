$o = @(); $sa = 'Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved'
function St($hive, $sub, $name) { $b = RG ("Registry::$hive\$sa\$sub") $name $null; if ($b -is [byte[]] -and $b.Length -gt 0) { -not ($b[0] -band 1) } else { $true } }
foreach ($s in @(@('HKEY_CURRENT_USER', 'Software\Microsoft\Windows\CurrentVersion\Run', 'Run', 'user'), @('HKEY_LOCAL_MACHINE', 'Software\Microsoft\Windows\CurrentVersion\Run', 'Run', 'all'), @('HKEY_LOCAL_MACHINE', 'Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run', 'Run32', 'all'))) {
  $k = Get-Item -LiteralPath ('Registry::' + $s[0] + '\' + $s[1])
  if ($k) { foreach ($n in $k.GetValueNames()) { if ($n) { $o += @{ name = $n; cmd = [string]$k.GetValue($n); hive = $s[0]; sa = $s[2]; scope = $s[3]; on = (St $s[0] $s[2] $n) } } } }
}
foreach ($f in @(@([Environment]::GetFolderPath('Startup'), 'HKEY_CURRENT_USER', 'user'), @([Environment]::GetFolderPath('CommonStartup'), 'HKEY_LOCAL_MACHINE', 'all'))) {
  if ($f[0] -and (Test-Path -LiteralPath $f[0])) { foreach ($i in Get-ChildItem -LiteralPath $f[0] -File) { if ($i.Name -ine 'desktop.ini') { $o += @{ name = $i.Name; cmd = $i.FullName; hive = $f[1]; sa = 'StartupFolder'; scope = $f[2]; on = (St $f[1] 'StartupFolder' $i.Name) } } } }
}
# Store apps that start with Windows (Teams, Terminal, Spotify…): State 0 off · 1 off by you · 2 on · 3 off by policy · 4 on by policy
$ad = 'HKCU:\Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\SystemAppData'
$names = @{}; try { foreach ($x in Get-StartApps) { $f = ($x.AppID -split '!')[0]; if ($f -match '_' -and -not $names[$f]) { $names[$f] = $x.Name } } } catch {}
foreach ($p in (Get-ChildItem -LiteralPath $ad -ErrorAction SilentlyContinue)) {
  foreach ($t in (Get-ChildItem -LiteralPath $p.PSPath -ErrorAction SilentlyContinue)) {
    $v = (Get-ItemProperty -LiteralPath $t.PSPath -ErrorAction SilentlyContinue).State
    if ($null -eq $v) { continue }
    $pf = $p.PSChildName; $n = $names[$pf]
    if (-not $n) { $n = (($pf -split '_')[0] -replace '^[0-9A-F]{8}\.', '' -split '\.')[-1] }
    $o += @{ name = $t.PSChildName; label = $n; cmd = "Store app · $pf"; hive = 'HKEY_CURRENT_USER'; sa = 'appx'; pkg = $pf; scope = 'user'; on = ($v -eq 2 -or $v -eq 4); locked = ($v -eq 3 -or $v -eq 4); pub = $(if ($pf -match '^Microsoft') { 'Microsoft Corporation' } else { '' }) }
  }
}
# who made each program (like Task Manager's Publisher column)
$sh = $null; try { $sh = New-Object -ComObject WScript.Shell } catch {}
foreach ($x in $o) {
  if ($x.sa -eq 'appx') { continue }
  $c = [string]$x.cmd; $exe = $null
  if ($c -match '\.lnk$' -and $sh) { try { $exe = $sh.CreateShortcut($c).TargetPath } catch {} }
  elseif ($c -match '^\s*"([^"]+)"') { $exe = $Matches[1] }
  elseif ($c -match '^\s*(.+?\.exe)(\s|$)') { $exe = $Matches[1] }
  if ($exe) { $exe = [Environment]::ExpandEnvironmentVariables($exe) }
  $x.pub = ''; $x.label = ''
  if ($exe -and (Test-Path -LiteralPath $exe -PathType Leaf)) { try { $vi = (Get-Item -LiteralPath $exe).VersionInfo; $x.pub = [string]$vi.CompanyName; $x.exe = $exe
    # Task Manager shows the program's own description ("Microsoft OneDrive"), not the registry name
    $dsc = ([string]$vi.FileDescription).Trim(); if ($dsc -and $dsc.Length -le 60 -and $dsc -notmatch '^(Update|Updater|Launcher|Helper|Setup|Stub)$' -and $dsc -notmatch '\.exe$') { $x.label = $dsc } } catch {} }
  if (-not $x.label) { $x.label = ([string]$x.name -replace '(?i)\.lnk$', '' -replace '^electron\.app\.', '' -replace '_[0-9A-F]{16,}$', '' -replace '^MicrosoftEdgeAutoLaunch$', 'Microsoft Edge') }
}
@{ startup = $o } | ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'