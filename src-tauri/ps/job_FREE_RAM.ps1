Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public class HawkzyMem {
  [StructLayout(LayoutKind.Sequential, Pack = 1)] struct TP { public int Count; public long Luid; public int Attr; }
  [DllImport("ntdll.dll")] static extern int NtSetSystemInformation(int c, IntPtr i, int l);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool OpenProcessToken(IntPtr h, int a, out IntPtr t);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool LookupPrivilegeValue(string s, string n, out long l);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool AdjustTokenPrivileges(IntPtr t, bool d, ref TP n, int l, IntPtr p, IntPtr r);
  public static int Purge() {
    IntPtr tok; OpenProcessToken(System.Diagnostics.Process.GetCurrentProcess().Handle, 0x28, out tok);
    TP tp; tp.Count = 1; tp.Attr = 2; LookupPrivilegeValue(null, "SeProfileSingleProcessPrivilege", out tp.Luid);
    AdjustTokenPrivileges(tok, false, ref tp, 0, IntPtr.Zero, IntPtr.Zero);
    IntPtr p = Marshal.AllocHGlobal(4); Marshal.WriteInt32(p, 4);
    int r = NtSetSystemInformation(80, p, 4); Marshal.FreeHGlobal(p); return r;
  }
}
"@
$f1 = (Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory
$r = [HawkzyMem]::Purge()
if ($r -ne 0) { throw ("Windows refused (code 0x{0:X})" -f $r) }
Start-Sleep -Milliseconds 300
$f2 = (Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory
"Freed {0:N0} MB of standby memory" -f [math]::Max(0, ($f2 - $f1) / 1024)