$n = 0
Get-PhysicalDisk | Where-Object MediaType -eq 'SSD' | ForEach-Object { Get-Disk -Number $_.DeviceId -ErrorAction SilentlyContinue | Get-Partition -ErrorAction SilentlyContinue | Where-Object DriveLetter | ForEach-Object { Optimize-Volume -DriveLetter $_.DriveLetter -ReTrim -ErrorAction SilentlyContinue; $n++ } }
"TRIM sent to $n SSD volume(s)"