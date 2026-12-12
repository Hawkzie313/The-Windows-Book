if (-not ('TwbAudio.Api' -as [type])) { Add-Type -TypeDefinition @'

using System; using System.Runtime.InteropServices; using System.Text;
namespace TwbAudio {
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorCo { }
  [ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")] class PolicyConfigCo { }
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator {
    int EnumAudioEndpoints(int dataFlow, int stateMask, out IMMDeviceCollection devices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
    int GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IMMDevice device);
  }
  [Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceCollection { int GetCount(out int count); int Item(int index, out IMMDevice device); }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice {
    int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
    int OpenPropertyStore(int access, out IPropertyStore store);
    int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
    int GetState(out int state);
  }
  [Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IPropertyStore { int GetCount(out int c); int GetAt(int i, out PKEY k); int GetValue(ref PKEY k, out PROPVARIANT v); }
  [StructLayout(LayoutKind.Sequential)] struct PKEY { public Guid fmtid; public int pid; }
  [StructLayout(LayoutKind.Explicit, Size = 24)] struct PROPVARIANT { [FieldOffset(0)] public short vt; [FieldOffset(8)] public IntPtr p; }
  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    int RegisterControlChangeNotify(IntPtr n); int UnregisterControlChangeNotify(IntPtr n); int GetChannelCount(out uint c);
    int SetMasterVolumeLevel(float db, ref Guid ctx); int SetMasterVolumeLevelScalar(float v, ref Guid ctx);
    int GetMasterVolumeLevel(out float db); int GetMasterVolumeLevelScalar(out float v);
    int SetChannelVolumeLevel(uint ch, float db, ref Guid ctx); int SetChannelVolumeLevelScalar(uint ch, float v, ref Guid ctx);
    int GetChannelVolumeLevel(uint ch, out float db); int GetChannelVolumeLevelScalar(uint ch, out float v);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx); int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
  }
  [Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IPolicyConfig {
    int GetMixFormat([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr f); int GetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id, int def, IntPtr f);
    int ResetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id); int SetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr a, IntPtr b);
    int GetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string id, int def, IntPtr a, IntPtr b); int SetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr a);
    int GetShareMode([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr m); int SetShareMode([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr m);
    int GetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string id, int store, IntPtr k, IntPtr v); int SetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string id, int store, IntPtr k, IntPtr v);
    int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role);
    int SetEndpointVisibility([MarshalAs(UnmanagedType.LPWStr)] string id, int visible);
  }
  public static class Api {
    static IMMDeviceEnumerator E() { return (IMMDeviceEnumerator)new MMDeviceEnumeratorCo(); }
    static string Name(IMMDevice d) {
      IPropertyStore s; if (d.OpenPropertyStore(0, out s) != 0) return "";
      PKEY k = new PKEY(); k.fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"); k.pid = 14;
      PROPVARIANT v; if (s.GetValue(ref k, out v) != 0 || v.p == IntPtr.Zero) return "";
      return Marshal.PtrToStringUni(v.p);
    }
    static string Esc(string s) { return (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\""); }
    // JSON list of active devices: flow 0 = speakers/headphones, 1 = microphones
    public static string List(int flow) {
      IMMDeviceCollection c; E().EnumAudioEndpoints(flow, 1, out c);
      int n; c.GetCount(out n);
      string def = ""; IMMDevice dd; if (E().GetDefaultAudioEndpoint(flow, 0, out dd) == 0) dd.GetId(out def);
      StringBuilder sb = new StringBuilder("[");
      for (int i = 0; i < n; i++) { IMMDevice d; c.Item(i, out d); string id; d.GetId(out id);
        if (i > 0) sb.Append(","); sb.Append("{\"id\":\"" + Esc(id) + "\",\"name\":\"" + Esc(Name(d)) + "\",\"def\":" + (id == def ? "true" : "false") + "}"); }
      return sb.Append("]").ToString();
    }
    static IAudioEndpointVolume Vol(int flow) {
      IMMDevice d; if (E().GetDefaultAudioEndpoint(flow, 0, out d) != 0) return null;
      Guid iid = typeof(IAudioEndpointVolume).GUID; object o; if (d.Activate(ref iid, 23, IntPtr.Zero, out o) != 0) return null;
      return (IAudioEndpointVolume)o;
    }
    public static int GetVolume(int flow) { IAudioEndpointVolume v = Vol(flow); if (v == null) return -1; float f; v.GetMasterVolumeLevelScalar(out f); return (int)Math.Round(f * 100); }
    public static int GetMute(int flow) { IAudioEndpointVolume v = Vol(flow); if (v == null) return -1; bool m; v.GetMute(out m); return m ? 1 : 0; }
    public static void SetVolume(int flow, int pct) { IAudioEndpointVolume v = Vol(flow); if (v == null) return; Guid g = Guid.Empty; v.SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, pct)) / 100f, ref g); }
    public static void SetMute(int flow, bool m) { IAudioEndpointVolume v = Vol(flow); if (v == null) return; Guid g = Guid.Empty; v.SetMute(m, ref g); }
    public static void SetDefault(string id) { IPolicyConfig p = (IPolicyConfig)new PolicyConfigCo(); for (int r = 0; r < 3; r++) p.SetDefaultEndpoint(id, r); }
  }
}
'@ }

@{ out = ([TwbAudio.Api]::List(0) | ConvertFrom-Json); inp = ([TwbAudio.Api]::List(1) | ConvertFrom-Json); vol = [TwbAudio.Api]::GetVolume(0); mute = [TwbAudio.Api]::GetMute(0);
   mic = [TwbAudio.Api]::GetVolume(1); micMute = [TwbAudio.Api]::GetMute(1); duck = (RG 'HKCU:\Software\Microsoft\Multimedia\Audio' 'UserDuckingPreference' 1) } | ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'