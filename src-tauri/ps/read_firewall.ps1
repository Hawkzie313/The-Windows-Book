$fw = @(Get-NetFirewallProfile | ForEach-Object { @{ name = [string]$_.Name; on = [bool]$_.Enabled } })
$net = @(); try { $net = @(Get-NetConnectionProfile -ErrorAction Stop | ForEach-Object { @{ name = [string]$_.Name; cat = [string]$_.NetworkCategory } }) } catch {}
$rules = @(); try { $rules = @(Get-NetFirewallRule -Group 'The Windows Book' -ErrorAction Stop | ForEach-Object {
  $pf = $_ | Get-NetFirewallPortFilter; $af = $_ | Get-NetFirewallApplicationFilter
  @{ name = [string]$_.Name; show = [string]$_.DisplayName; on = ([string]$_.Enabled -eq 'True'); dir = [string]$_.Direction; prof = [string]$_.Profile; proto = [string]$pf.Protocol; port = (@($pf.LocalPort) -join ','); app = [string]$af.Program }
}) } catch {}
@{ firewall = $fw; nets = $net; rules = $rules } | ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'
