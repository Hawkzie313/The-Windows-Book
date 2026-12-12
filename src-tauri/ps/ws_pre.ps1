$ErrorActionPreference = 'SilentlyContinue'
function RG($p, $n, $d) { try { $v = (Get-ItemProperty -LiteralPath $p -Name $n -ErrorAction Stop).$n; if ($v -eq $null) { $d } else { $v } } catch { $d } }
function RS($p, $n, $t, $v) { if (-not (Test-Path -LiteralPath $p)) { New-Item -Path $p -Force | Out-Null }; New-ItemProperty -LiteralPath $p -Name $n -PropertyType $t -Value $v -Force -ErrorAction Stop | Out-Null }
function Broadcast([string]$what) {
  if (-not ('TwbMsg.Win' -as [type])) { Add-Type -Namespace TwbMsg -Name Win -MemberDefinition '[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr SendMessageTimeout(IntPtr h, uint m, UIntPtr w, string l, uint f, uint t, out UIntPtr r);' }
  $r = [UIntPtr]::Zero; [void][TwbMsg.Win]::SendMessageTimeout([IntPtr]0xffff, 0x1A, [UIntPtr]::Zero, $what, 2, 2000, [ref]$r)
}
