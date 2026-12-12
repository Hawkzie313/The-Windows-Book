$a = (FolderMB $env:TEMP) + (FolderMB "$env:SystemRoot\Temp")
$keep = Split-Path -Parent '__OUT__'
# the book runs this from its own folder inside Temp: leave the book's folders alone
Get-ChildItem $env:TEMP -Force -ErrorAction SilentlyContinue | Where-Object { $_.FullName -ne $keep -and $_.Name -notlike 'twb-*' } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
Get-ChildItem "$env:SystemRoot\Temp" -Force -ErrorAction SilentlyContinue | Where-Object { $_.FullName -ne $keep -and $_.Name -notlike 'twb-*' } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
$b2 = (FolderMB $env:TEMP) + (FolderMB "$env:SystemRoot\Temp")
"Removed {0:N0} MB of temporary files" -f [math]::Max(0, $a - $b2)