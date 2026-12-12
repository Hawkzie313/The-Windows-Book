$p = "$env:SystemRoot\SoftwareDistribution\Download"
$a = FolderMB $p
Stop-Service wuauserv, bits -Force -ErrorAction SilentlyContinue
Get-ChildItem $p -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
Start-Service wuauserv, bits -ErrorAction SilentlyContinue
"Removed {0:N0} MB of old update files" -f [math]::Max(0, $a - (FolderMB $p))