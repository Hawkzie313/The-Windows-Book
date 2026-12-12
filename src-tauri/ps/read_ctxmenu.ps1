$mine = @()
foreach ($w in @(@{ k = 'files'; p = 'HKCU:\Software\Classes\*\shell' }, @{ k = 'folders'; p = 'HKCU:\Software\Classes\Directory\shell' }, @{ k = 'background'; p = 'HKCU:\Software\Classes\Directory\Background\shell' })) {
  Get-ChildItem -LiteralPath $w.p -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -like 'TWB_*' } | ForEach-Object {
    $cmd = ''; try { $cmd = [string](Get-ItemProperty -LiteralPath ($_.PSPath + '\command') -ErrorAction Stop).'(default)' } catch {}
    $mine += @{ where = $w.k; key = [string]$_.PSChildName; label = [string](Get-ItemProperty -LiteralPath $_.PSPath).'(default)'; cmd = $cmd }
  }
}
$apps = @()
foreach ($h in @('HKCU:', 'HKLM:')) {
  Get-ChildItem -LiteralPath "$h\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths" -ErrorAction SilentlyContinue | ForEach-Object {
    $p = [string](Get-ItemProperty -LiteralPath $_.PSPath -ErrorAction SilentlyContinue).'(default)'
    $p = $p.Trim('"')
    if ($p -and $p.ToLower().EndsWith('.exe') -and (Test-Path -LiteralPath $p)) {
      $n = ''; try { $n = [string](Get-Item -LiteralPath $p).VersionInfo.FileDescription } catch {}
      $apps += @{ exe = $p; name = $n; key = [string]$_.PSChildName }
    }
  }
}
$classic = Test-Path 'HKCU:\Software\Classes\CLSID\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\InprocServer32'
@{ mine = $mine; apps = $apps; classic = $classic; win = $env:SystemRoot; local = $env:LOCALAPPDATA; pf = $env:ProgramFiles; pf86 = ${env:ProgramFiles(x86)} } | ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'
