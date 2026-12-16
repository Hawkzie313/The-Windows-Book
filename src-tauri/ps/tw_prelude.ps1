$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
function RegGet($p, $n) { try { return (Get-ItemProperty -Path $p -Name $n -ErrorAction Stop).$n } catch { return $null } }
function RegSet($p, $n, $t, $v) { if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }; New-ItemProperty -Path $p -Name $n -PropertyType $t -Value $v -Force | Out-Null }
function RegDel($p, $n) { if (Test-Path $p) { Remove-ItemProperty -Path $p -Name $n -ErrorAction SilentlyContinue } }
function FolderMB($p) { try { [math]::Round(((Get-ChildItem $p -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum) / 1MB, 1) } catch { 0 } }
$res = @()

# NVIDIA driver settings (the same store as the NVIDIA Control Panel): the global profile, through nvapi64.dll
function NvDrsInit {
  if ('TwbNv' -as [type]) { return }
  Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class TwbNv {
  [DllImport("nvapi64.dll", EntryPoint="nvapi_QueryInterface", CallingConvention=CallingConvention.Cdecl)] static extern IntPtr QI(uint id);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int D0();
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int D1(out IntPtr s);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int DS(IntPtr s);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int DP(IntPtr s, out IntPtr p);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int DG(IntPtr s, IntPtr p, uint id, IntPtr setting);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int DSet(IntPtr s, IntPtr p, IntPtr setting);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int DDel(IntPtr s, IntPtr p, uint id);
  static T F<T>(uint id) { IntPtr p = QI(id); if (p == IntPtr.Zero) throw new Exception("NVIDIA driver function missing"); return (T)(object)Marshal.GetDelegateForFunctionPointer(p, typeof(T)); }
  const int SZ = 12320;
  static IntPtr ses, prof;
  static void Open() {
    if (F<D0>(0x0150E828)() != 0) throw new Exception("No NVIDIA driver found");
    IntPtr s; if (F<D1>(0x0694D52E)(out s) != 0) throw new Exception("NVIDIA settings could not open"); ses = s;
    if (F<DS>(0x375DBD6B)(ses) != 0) throw new Exception("NVIDIA settings could not load");
    IntPtr p; if (F<DP>(0xDA8466A0)(ses, out p) != 0) throw new Exception("NVIDIA base profile missing"); prof = p;
  }
  static void Close() { if (ses != IntPtr.Zero) { F<DS>(0xDAD9CFF8)(ses); ses = IntPtr.Zero; } }
  static IntPtr Buf() { IntPtr b = Marshal.AllocHGlobal(SZ); for (int i = 0; i < SZ; i++) Marshal.WriteByte(b, i, 0); Marshal.WriteInt32(b, 0, SZ | (1 << 16)); return b; }
  // the value set for every program (base profile); -1 = not set, the driver's default applies
  public static long Get(uint id) {
    Open();
    try { IntPtr b = Buf(); try { int r = F<DG>(0x73BF8338)(ses, prof, id, b); if (r != 0) return -1; return (long)(uint)Marshal.ReadInt32(b, 8220); } finally { Marshal.FreeHGlobal(b); } }
    finally { Close(); }
  }
  // back to the driver's own default (removes the setting from the base profile)
  public static void Del(uint id) {
    Open();
    try {
      int r = F<DDel>(0xE4A26362)(ses, prof, id);
      if (r != 0 && r != -160) throw new Exception("NVIDIA setting could not be reset (" + r + ")");
      r = F<DS>(0xFCBC7E14)(ses); if (r != 0) throw new Exception("NVIDIA settings could not be saved (" + r + ")");
    } finally { Close(); }
  }
  public static void Set(uint id, uint v) {
    Open();
    try {
      IntPtr b = Buf();
      try {
        Marshal.WriteInt32(b, 4100, (int)id); Marshal.WriteInt32(b, 4104, 0); Marshal.WriteInt32(b, 8220, (int)v);
        int r = F<DSet>(0x577DD202)(ses, prof, b); if (r != 0) throw new Exception("NVIDIA setting not accepted (" + r + ")");
        r = F<DS>(0xFCBC7E14)(ses); if (r != 0) throw new Exception("NVIDIA settings could not be saved (" + r + ")");
      } finally { Marshal.FreeHGlobal(b); }
    } finally { Close(); }
  }
}
'@
}
function NvGet($id) { NvDrsInit; [TwbNv]::Get([uint32]$id) }
function NvSet($id, $v) { NvDrsInit; [TwbNv]::Set([uint32]$id, [uint32]$v) }
function NvDel($id) { NvDrsInit; [TwbNv]::Del([uint32]$id) }
# Windows' own graphics defaults (Settings › Display › Graphics): one string of flags, each switch changes only its own flag
function DxFlag($k, $on) { $p = 'HKCU:\Software\Microsoft\DirectX\UserGpuPreferences'; $parts = @(("" + (RegGet $p 'DirectXUserGlobalSettings')) -split ';' | Where-Object { $_ -and $_ -notlike "$k=*" }); if ($on) { $parts += "$k=1" }; RegSet $p 'DirectXUserGlobalSettings' 'String' ((($parts -join ';') + ';').TrimStart(';')) }
function DxHas($k) { ("" + (RegGet 'HKCU:\Software\Microsoft\DirectX\UserGpuPreferences' 'DirectXUserGlobalSettings')) -match "(^|;)$k=1(;|$)" }
