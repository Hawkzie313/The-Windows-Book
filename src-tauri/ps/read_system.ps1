$os = Get-CimInstance Win32_OperatingSystem; $cs = Get-CimInstance Win32_ComputerSystem
$cv = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
@{ name = $env:COMPUTERNAME; edition = [string]$os.Caption; dv = (RG $cv 'DisplayVersion' ''); build = ('{0}.{1}' -f (RG $cv 'CurrentBuild' ''), (RG $cv 'UBR' ''));
   boot = $(if ($os.LastBootUpTime) { $os.LastBootUpTime.ToString('o') } else { '' }); maker = [string]$cs.Manufacturer; model = [string]$cs.Model; ram = [int64]$cs.TotalPhysicalMemory; user = $env:USERNAME } | ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'