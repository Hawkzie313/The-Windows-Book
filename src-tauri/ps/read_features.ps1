$f = @(Get-CimInstance Win32_OptionalFeature | Where-Object { $_.InstallState -eq 1 -or $_.InstallState -eq 2 } | ForEach-Object { @{ n = [string]$_.Name; c = [string]$_.Caption; on = ($_.InstallState -eq 1) } })
@{ features = $f } | ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'
