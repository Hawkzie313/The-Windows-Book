$m = $null; try { $s = Get-MpComputerStatus -ErrorAction Stop; $m = @{ rt = [bool]$s.RealTimeProtectionEnabled; av = [bool]$s.AntivirusEnabled; tamper = [bool]$s.IsTamperProtected; mode = [string]$s.AMRunningMode; sig = $(if ($s.AntivirusSignatureLastUpdated) { $s.AntivirusSignatureLastUpdated.ToString('yyyy-MM-dd') } else { '' }); quick = $(if ($s.QuickScanEndTime) { $s.QuickScanEndTime.ToString('yyyy-MM-dd HH:mm') } else { '' }) } } catch {}
$p = $null; try { $q = Get-MpPreference -ErrorAction Stop; $p = @{ low = [int]$q.LowThreatDefaultAction; mod = [int]$q.ModerateThreatDefaultAction; high = [int]$q.HighThreatDefaultAction; sev = [int]$q.SevereThreatDefaultAction; pua = [int]$q.PUAProtection } } catch {}
$det = @{}; try { Get-MpThreatDetection -ErrorAction Stop | ForEach-Object { $k = [string]$_.ThreatID; if (-not $det[$k] -or $_.InitialDetectionTime -gt $det[$k].t) { $det[$k] = @{ t = $_.InitialDetectionTime; st = [int]$_.ThreatStatusID; res = @($_.Resources | ForEach-Object { [string]$_ }) } } } } catch {}
$th = @(); try { $th = @(Get-MpThreat -ErrorAction Stop | ForEach-Object { $d = $det[[string]$_.ThreatID]; @{ id = [string]$_.ThreatID; name = [string]$_.ThreatName; sev = [int]$_.SeverityID; cat = [int]$_.CategoryID; active = [bool]$_.IsActive; ran = [bool]$_.DidThreatExecute; st = $(if ($d) { $d.st } else { -1 }); when = $(if ($d -and $d.t) { $d.t.ToString('yyyy-MM-dd HH:mm') } else { '' }); res = $(if ($d) { $d.res } else { @() }) } }) } catch {}
$allowed = @(); try { $q2 = Get-MpPreference -ErrorAction Stop; $ids = @($q2.ThreatIDDefaultAction_Ids); $acts = @($q2.ThreatIDDefaultAction_Actions); for ($i = 0; $i -lt $ids.Count; $i++) { if ($acts[$i] -eq 6) { $allowed += [string]$ids[$i] } } } catch {}
$dg = @(); try { $dg = @((Get-CimInstance -Namespace root\Microsoft\Windows\DeviceGuard -ClassName Win32_DeviceGuard -ErrorAction Stop).SecurityServicesRunning | ForEach-Object { [int]$_ }) } catch {}
$sc = 'HKLM:\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios'
@{
  defender = $m; pref = $p; threats = $th; allowed = $allowed
  ss = [string](RG 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer' 'SmartScreenEnabled' '')
  ssPol = [int](RG 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\System' 'EnableSmartScreen' -1)
  ssStore = [int](RG 'HKCU:\Software\Microsoft\Windows\CurrentVersion\AppHost' 'EnableWebContentEvaluation' 1)
  sac = [int](RG 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy' 'VerifiedAndReputablePolicyState' -1)
  hvci = [int](RG "$sc\HypervisorEnforcedCodeIntegrity" 'Enabled' 0)
  kss = [int](RG "$sc\KernelShadowStacks" 'Enabled' 0)
  lsa = [int](RG 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' 'RunAsPPL' 0)
  vdb = [int](RG 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Config' 'VulnerableDriverBlocklistEnable' 1)
  running = $dg
  fwOn = $(try { @(Get-NetFirewallProfile -ErrorAction Stop | Where-Object { $_.Enabled }).Count } catch { -1 })
} | ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'
