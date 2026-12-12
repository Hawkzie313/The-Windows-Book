# Keybinds chapter: everything on this PC that can tell us which shortcut keys it uses.
# Read-only: it only reads files and the registry, it changes nothing.
#  - shortcut keys set on Start menu / desktop icons (the "Shortcut key" box in an icon's Properties)
#  - PowerToys, OBS Studio and ShareX: the keys from their own settings files
#  - which apps are installed and which programs run now (to match the known defaults of popular apps)
$ErrorActionPreference = 'SilentlyContinue'

# ---- icon shortcut keys ----
$lnk = @()
$sh = New-Object -ComObject WScript.Shell
$dirs = @([Environment]::GetFolderPath('StartMenu'), [Environment]::GetFolderPath('CommonStartMenu'),
          [Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('CommonDesktopDirectory')) | Where-Object { $_ -and (Test-Path $_) }
foreach ($d in $dirs) {
  Get-ChildItem -LiteralPath $d -Recurse -Filter *.lnk -File -ErrorAction SilentlyContinue | Select-Object -First 3000 | ForEach-Object {
    try {
      $s = $sh.CreateShortcut($_.FullName)
      if ($s.Hotkey -and $s.Hotkey.Trim() -and $s.Hotkey -ne '!') {
        $lnk += @{ name = [IO.Path]::GetFileNameWithoutExtension($_.Name); keys = [string]$s.Hotkey; target = [string]$s.TargetPath }
      }
    } catch {}
  }
}

# ---- PowerToys: every hotkey object {win, ctrl, alt, shift, code} in its settings files ----
$pt = @()
$ptDir = Join-Path $env:LOCALAPPDATA 'Microsoft\PowerToys'
if (Test-Path $ptDir) {
  $enabled = $null
  try { $enabled = (Get-Content -Raw (Join-Path $ptDir 'settings.json') | ConvertFrom-Json).enabled } catch {}
  function Walk($o, $path, $module) {
    if ($null -eq $o) { return }
    if ($o -is [System.Array]) { $i = 0; foreach ($x in $o) { Walk $x "$path[$i]" $module; $i++ }; return }
    if ($o -isnot [System.Management.Automation.PSCustomObject]) { return }
    $names = @($o.PSObject.Properties.Name)
    if ($names -contains 'code' -and ($names -contains 'win' -or $names -contains 'ctrl')) {
      if ([int]$o.code -gt 0) {
        $script:pt += @{ module = $module; action = $path; vk = [int]$o.code; win = [bool]$o.win; ctrl = [bool]$o.ctrl; alt = [bool]$o.alt; shift = [bool]$o.shift }
      }
      return
    }
    foreach ($p in $o.PSObject.Properties) { Walk $p.Value $p.Name $module }
  }
  Get-ChildItem -LiteralPath $ptDir -Directory | ForEach-Object {
    $mod = $_.Name
    $on = $true
    if ($enabled) { $e = $enabled.PSObject.Properties | Where-Object { ($_.Name -replace ' ', '') -eq ($mod -replace ' ', '') } | Select-Object -First 1; if ($e) { $on = [bool]$e.Value } }
    if ($on) {
      $f = Join-Path $_.FullName 'settings.json'
      if (Test-Path $f) { try { Walk (Get-Content -Raw $f | ConvertFrom-Json) 'settings' $mod } catch {} }
    }
  }
}

# ---- OBS Studio: [Hotkeys] in each profile's basic.ini ----
$obs = @()
$obsDir = Join-Path $env:APPDATA 'obs-studio\basic\profiles'
if (Test-Path $obsDir) {
  Get-ChildItem -LiteralPath $obsDir -Directory | ForEach-Object {
    $prof = $_.Name; $f = Join-Path $_.FullName 'basic.ini'; $in = $false
    if (Test-Path $f) { foreach ($line in (Get-Content $f)) {
      if ($line -match '^\[(.+)\]') { $in = ($Matches[1] -eq 'Hotkeys'); continue }
      if ($in -and $line -match '^([^=]+)=(\{.*\})\s*$') {
        try { $b = ($Matches[2] | ConvertFrom-Json).bindings
          foreach ($x in @($b)) { if ($x.key) { $obs += @{ profile = $prof; action = $Matches[1]; key = [string]$x.key; ctrl = [bool]$x.control; alt = [bool]$x.alt; shift = [bool]$x.shift; win = [bool]$x.command } } }
        } catch {}
      }
    } }
  }
}

# ---- ShareX: HotkeysConfig.json ----
$sx = @()
foreach ($f in @((Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'ShareX\HotkeysConfig.json'), (Join-Path $env:ProgramFiles 'ShareX\ShareX\HotkeysConfig.json'))) {
  if (Test-Path $f) {
    try { foreach ($h in (Get-Content -Raw $f | ConvertFrom-Json).Hotkeys) {
      $k = [string]$h.HotkeyInfo.Hotkey
      if ($k -and $k -ne 'None') { $sx += @{ keys = $k; win = [bool]$h.HotkeyInfo.Win; job = [string]$h.TaskSettings.Job; what = [string]$h.TaskSettings.Description } }
    } } catch {}
    break
  }
}

# ---- installed apps and running programs ----
$inst = @()
foreach ($k in @('HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*')) {
  $inst += @(Get-ItemProperty $k -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName } | ForEach-Object { [string]$_.DisplayName })
}
try { $inst += @(Get-AppxPackage -ErrorAction SilentlyContinue | ForEach-Object { [string]$_.Name }) } catch {}
$run = @(Get-Process -ErrorAction SilentlyContinue | ForEach-Object { [string]$_.ProcessName } | Sort-Object -Unique)

# Windows 11: does Print Screen open the Snipping Tool?
$prt = $null; try { $prt = (Get-ItemProperty 'HKCU:\Control Panel\Keyboard' -Name PrintScreenKeyForSnippingEnabled -ErrorAction Stop).PrintScreenKeyForSnippingEnabled } catch {}

@{ lnk = $lnk; powertoys = $pt; obs = $obs; sharex = $sx; installed = @($inst | Sort-Object -Unique); running = $run; prtSnip = $prt } | ConvertTo-Json -Depth 5 -Compress | Out-File -Encoding utf8 '__OUT__'
