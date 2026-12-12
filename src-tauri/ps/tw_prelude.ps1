$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
function RegGet($p, $n) { try { return (Get-ItemProperty -Path $p -Name $n -ErrorAction Stop).$n } catch { return $null } }
function RegSet($p, $n, $t, $v) { if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }; New-ItemProperty -Path $p -Name $n -PropertyType $t -Value $v -Force | Out-Null }
function RegDel($p, $n) { if (Test-Path $p) { Remove-ItemProperty -Path $p -Name $n -ErrorAction SilentlyContinue } }
function FolderMB($p) { try { [math]::Round(((Get-ChildItem $p -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum) / 1MB, 1) } catch { 0 } }
$res = @()
