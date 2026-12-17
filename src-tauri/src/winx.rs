//! Native Windows settings for the Settings chapter (no PowerShell):
//! screens (resolution, refresh rate, scale, HDR), night light, the volume mixer,
//! taskbar tray icons, the wallpaper slideshow, Bluetooth and installed apps.
//! Every change here is the real Windows setting: the same calls / stores Windows' own Settings app uses.
//! The page only sends ids and values; each one is checked against what was read last.

use once_cell::sync::Lazy;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use windows::core::{Interface, HSTRING, PCWSTR};

static LAST: Lazy<Mutex<HashMap<String, Value>>> = Lazy::new(|| Mutex::new(HashMap::new()));
fn last_set(k: &str, v: Value) {
    if let Ok(mut l) = LAST.lock() { l.insert(k.into(), v); }
}
fn last_get(k: &str) -> Option<Value> {
    LAST.lock().ok().and_then(|l| l.get(k).cloned())
}
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}
fn from_wide(b: &[u16]) -> String {
    String::from_utf16_lossy(&b[..b.iter().position(|c| *c == 0).unwrap_or(b.len())])
}
pub fn short_id(s: &str) -> String {
    Sha256::digest(s.as_bytes()).iter().take(8).map(|b| format!("{b:02x}")).collect()
}

/// run COM work on its own thread (own apartment), so it never clashes with other threads
fn com<T: Send + 'static>(sta: bool, f: impl FnOnce() -> T + Send + 'static) -> T {
    std::thread::spawn(move || {
        use windows::Win32::System::Com::*;
        let _ = unsafe { CoInitializeEx(None, if sta { COINIT_APARTMENTTHREADED } else { COINIT_MULTITHREADED }) };
        let r = f();
        unsafe { CoUninitialize() };
        r
    }).join().expect("com thread")
}

/* =================== screens =================== */
mod screen {
    use super::*;
    use windows::Win32::Devices::Display::*;
    use windows::Win32::Foundation::LUID;
    use windows::Win32::Graphics::Gdi::*;

    pub const DPI_VALS: [u32; 12] = [100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500];
    #[repr(C)]
    struct DpiGet { h: DISPLAYCONFIG_DEVICE_INFO_HEADER, min: i32, cur: i32, max: i32 }
    #[repr(C)]
    struct DpiSet { h: DISPLAYCONFIG_DEVICE_INFO_HEADER, rel: i32 }
    #[repr(C)]
    struct ColorGet { h: DISPLAYCONFIG_DEVICE_INFO_HEADER, value: u32, enc: i32, bits: u32, mode: i32 }
    #[repr(C)]
    struct ColorSet { h: DISPLAYCONFIG_DEVICE_INFO_HEADER, value: u32 }
    fn head<T>(t: i32, adapter: LUID, id: u32) -> DISPLAYCONFIG_DEVICE_INFO_HEADER {
        DISPLAYCONFIG_DEVICE_INFO_HEADER { r#type: DISPLAYCONFIG_DEVICE_INFO_TYPE(t), size: std::mem::size_of::<T>() as u32, adapterId: adapter, id }
    }

    pub struct Screen {
        pub gdi: String,       // \\.\DISPLAY1
        pub name: String,      // monitor model
        pub src: (LUID, u32),
        pub tgt: (LUID, u32),
        pub primary: bool,
        pub w: u32, pub h: u32, pub hz: u32,
        pub modes: Vec<(u32, u32, Vec<u32>)>,
        pub dpi: Option<(i32, i32, i32)>,       // min, cur, max (relative to recommended)
        pub hdr: Option<(bool, bool)>,          // supported, on
    }
    fn paths() -> Vec<DISPLAYCONFIG_PATH_INFO> {
        unsafe {
            let (mut np, mut nm) = (0u32, 0u32);
            if GetDisplayConfigBufferSizes(QDC_ONLY_ACTIVE_PATHS, &mut np, &mut nm).is_err() { return vec![]; }
            let mut p = vec![DISPLAYCONFIG_PATH_INFO::default(); np as usize];
            let mut m = vec![DISPLAYCONFIG_MODE_INFO::default(); nm as usize];
            if QueryDisplayConfig(QDC_ONLY_ACTIVE_PATHS, &mut np, p.as_mut_ptr(), &mut nm, m.as_mut_ptr(), None).is_err() { return vec![]; }
            p.truncate(np as usize);
            p
        }
    }
    fn modes_of(gdi: &str) -> Vec<(u32, u32, Vec<u32>)> {
        let w = wide(gdi);
        let mut out: Vec<(u32, u32, Vec<u32>)> = vec![];
        for i in 0.. {
            let mut dm = DEVMODEW { dmSize: std::mem::size_of::<DEVMODEW>() as u16, ..Default::default() };
            if !unsafe { EnumDisplaySettingsW(PCWSTR(w.as_ptr()), ENUM_DISPLAY_SETTINGS_MODE(i), &mut dm) }.as_bool() { break; }
            if dm.dmBitsPerPel < 32 || dm.dmPelsWidth < 800 { continue; }
            let hz = dm.dmDisplayFrequency;
            match out.iter_mut().find(|m| m.0 == dm.dmPelsWidth && m.1 == dm.dmPelsHeight) {
                Some(m) => { if !m.2.contains(&hz) { m.2.push(hz); } }
                None => out.push((dm.dmPelsWidth, dm.dmPelsHeight, vec![hz])),
            }
            if i > 4000 { break; }
        }
        out.sort_by(|a, b| (b.0 * b.1).cmp(&(a.0 * a.1)).then(b.0.cmp(&a.0)));
        for m in &mut out { m.2.sort_unstable_by(|a, b| b.cmp(a)); }
        out
    }
    pub fn current(gdi: &str) -> (u32, u32, u32) {
        let w = wide(gdi);
        let mut dm = DEVMODEW { dmSize: std::mem::size_of::<DEVMODEW>() as u16, ..Default::default() };
        unsafe { let _ = EnumDisplaySettingsW(PCWSTR(w.as_ptr()), ENUM_CURRENT_SETTINGS, &mut dm); }
        (dm.dmPelsWidth, dm.dmPelsHeight, dm.dmDisplayFrequency)
    }
    pub fn list() -> Vec<Screen> {
        let mut out = vec![];
        for p in paths() {
            let (sa, si) = (p.sourceInfo.adapterId, p.sourceInfo.id);
            let (ta, ti) = (p.targetInfo.adapterId, p.targetInfo.id);
            let mut sn = DISPLAYCONFIG_SOURCE_DEVICE_NAME { header: head::<DISPLAYCONFIG_SOURCE_DEVICE_NAME>(1, sa, si), ..Default::default() };
            if unsafe { DisplayConfigGetDeviceInfo(&mut sn.header) } != 0 { continue; }
            let gdi = from_wide(&sn.viewGdiDeviceName);
            let mut tn = DISPLAYCONFIG_TARGET_DEVICE_NAME { header: head::<DISPLAYCONFIG_TARGET_DEVICE_NAME>(2, ta, ti), ..Default::default() };
            let name = if unsafe { DisplayConfigGetDeviceInfo(&mut tn.header) } == 0 { from_wide(&tn.monitorFriendlyDeviceName) } else { String::new() };
            let mut dg = DpiGet { h: head::<DpiGet>(-3, sa, si), min: 0, cur: 0, max: 0 };
            let dpi = (unsafe { DisplayConfigGetDeviceInfo(&mut dg.h) } == 0).then_some((dg.min, dg.cur, dg.max));
            // HDR: the Windows 11 24H2 call first, then the older one
            let mut c2 = ColorGet { h: head::<ColorGet>(15, ta, ti), value: 0, enc: 0, bits: 0, mode: 0 };
            let hdr = if unsafe { DisplayConfigGetDeviceInfo(&mut c2.h) } == 0 {
                Some((c2.value & (1 << 4) != 0, c2.value & (1 << 5) != 0))
            } else {
                let mut c1 = ColorGet { h: head::<ColorGet>(9, ta, ti), value: 0, enc: 0, bits: 0, mode: 0 };
                c1.h.size = 32; // the older struct has no colour-mode field
                (unsafe { DisplayConfigGetDeviceInfo(&mut c1.h) } == 0).then_some((c1.value & 1 != 0, c1.value & 2 != 0))
            };
            let (w, h, hz) = current(&gdi);
            let mut dd = DISPLAY_DEVICEW { cb: std::mem::size_of::<DISPLAY_DEVICEW>() as u32, ..Default::default() };
            let mut primary = false;
            for i in 0..16 {
                if !unsafe { EnumDisplayDevicesW(PCWSTR::null(), i, &mut dd, 0) }.as_bool() { break; }
                if from_wide(&dd.DeviceName) == gdi { primary = dd.StateFlags.contains(DISPLAY_DEVICE_PRIMARY_DEVICE); }
            }
            out.push(Screen { modes: modes_of(&gdi), gdi, name, src: (sa, si), tgt: (ta, ti), primary, w, h, hz, dpi, hdr });
        }
        out.sort_by_key(|s| (!s.primary, s.gdi.clone()));
        out
    }
    pub fn set_mode(gdi: &str, w: u32, h: u32, hz: u32) -> Result<(), String> {
        let mut dm = DEVMODEW { dmSize: std::mem::size_of::<DEVMODEW>() as u16, ..Default::default() };
        dm.dmPelsWidth = w;
        dm.dmPelsHeight = h;
        dm.dmDisplayFrequency = hz;
        dm.dmFields = DM_PELSWIDTH | DM_PELSHEIGHT | DM_DISPLAYFREQUENCY;
        let n = wide(gdi);
        let r = unsafe { ChangeDisplaySettingsExW(PCWSTR(n.as_ptr()), Some(&dm), None, CDS_UPDATEREGISTRY, None) };
        if r == DISP_CHANGE_SUCCESSFUL { Ok(()) } else if r == DISP_CHANGE_RESTART { Err("Restart the PC to use this".into()) } else { Err(format!("Windows refused this mode ({})", r.0)) }
    }
    pub fn set_dpi(s: &Screen, pct: u32) -> Result<(), String> {
        let (min, _, max) = s.dpi.ok_or("This screen’s scale can’t be changed")?;
        let idx = DPI_VALS.iter().position(|v| *v == pct).ok_or("Invalid")? as i32;
        let rel = idx - min.abs();
        if rel < min || rel > max { return Err("Invalid".into()); }
        let p = DpiSet { h: head::<DpiSet>(-4, s.src.0, s.src.1), rel };
        if unsafe { DisplayConfigSetDeviceInfo(&p.h) } == 0 { Ok(()) } else { Err("Windows refused this scale".into()) }
    }
    pub fn set_hdr(s: &Screen, on: bool) -> Result<(), String> {
        if !s.hdr.is_some_and(|h| h.0) { return Err("This screen doesn’t support HDR".into()); }
        let p = ColorSet { h: head::<ColorSet>(16, s.tgt.0, s.tgt.1), value: on as u32 };
        if unsafe { DisplayConfigSetDeviceInfo(&p.h) } == 0 { return Ok(()); }
        let p = ColorSet { h: head::<ColorSet>(10, s.tgt.0, s.tgt.1), value: on as u32 };
        if unsafe { DisplayConfigSetDeviceInfo(&p.h) } == 0 { Ok(()) } else { Err("Windows refused to change HDR".into()) }
    }
    pub fn options(s: &Screen) -> Vec<u32> {
        let Some((min, _, max)) = s.dpi else { return vec![] };
        let base = min.abs();
        (min..=max).filter_map(|r| DPI_VALS.get((base + r) as usize).copied()).collect()
    }
    pub fn pct(s: &Screen) -> Option<(u32, u32)> {
        let (min, cur, _) = s.dpi?;
        Some((*DPI_VALS.get((min.abs() + cur) as usize)?, *DPI_VALS.get(min.unsigned_abs() as usize)?))
    }
}

/// a resolution / refresh change goes back by itself unless you press Keep (like Windows does)
struct Pending { gdi: String, old: (u32, u32, u32), until: u64, id: u64 }
static PENDING: Lazy<Mutex<Option<Pending>>> = Lazy::new(|| Mutex::new(None));
const KEEP_SECS: u64 = 15;

/* =================== night light =================== */
const NL_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\CloudStore\Store\DefaultAccount\Current\default$windows.data.bluelightreduction.bluelightreductionstate\windows.data.bluelightreduction.bluelightreductionstate";
fn nl_read() -> Option<Vec<u8>> {
    use winreg::{enums::*, RegKey};
    let k = RegKey::predef(HKEY_CURRENT_USER).open_subkey(NL_KEY).ok()?;
    let v = k.get_raw_value("Data").ok()?;
    (v.bytes.len() > 24 && v.bytes[..4] == [0x43, 0x42, 0x01, 0x00]).then_some(v.bytes)
}
pub fn nl_on(d: &[u8]) -> bool {
    d.len() > 24 && d[23] == 0x10 && d[24] == 0x00
}
/// the same change Windows makes: a "10 00" (on) field after the inner header, the length byte
/// adjusted, and the change-stamp bumped so Windows notices
pub fn nl_toggle(d: &[u8], on: bool) -> Option<Vec<u8>> {
    if d.len() <= 24 || nl_on(d) == on { return None; }
    let mut n = d.to_vec();
    if on { n.splice(23..23, [0x10, 0x00]); n[18] = n[18].wrapping_add(2); } else { n.drain(23..25); n[18] = n[18].wrapping_sub(2); }
    for i in 10..15 { if n[i] != 0xff { n[i] += 1; break; } }
    Some(n)
}
fn nl_set(on: bool) -> Result<(), String> {
    use winreg::{enums::*, RegKey, RegValue};
    let d = nl_read().ok_or("Night light hasn’t been set up on this PC yet — turn it on once in Windows Settings")?;
    let Some(n) = nl_toggle(&d, on) else { return Ok(()) };
    let k = RegKey::predef(HKEY_CURRENT_USER).open_subkey_with_flags(NL_KEY, KEY_SET_VALUE).map_err(|e| e.to_string())?;
    k.set_raw_value("Data", &RegValue { vtype: REG_BINARY, bytes: n }).map_err(|e| e.to_string())
}

/* =================== process names =================== */
fn exe_of(pid: u32) -> Option<PathBuf> {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::*;
    unsafe {
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = [0u16; 1024];
        let mut n = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, windows::core::PWSTR(buf.as_mut_ptr()), &mut n).is_ok();
        let _ = CloseHandle(h);
        ok.then(|| PathBuf::from(String::from_utf16_lossy(&buf[..n as usize])))
    }
}
/// "Discord", "Google Chrome": the program's own description, else its file name
pub fn app_name(exe: &Path) -> String { file_text(exe, "FileDescription") }
/// one of the texts in a program's file ("FileDescription", "ProductName"), else its file name
pub fn file_text(exe: &Path, what: &str) -> String {
    use windows::Win32::Storage::FileSystem::*;
    let fallback = || exe.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
    let w = wide(&exe.display().to_string());
    unsafe {
        let size = GetFileVersionInfoSizeW(PCWSTR(w.as_ptr()), None);
        if size == 0 { return fallback(); }
        let mut buf = vec![0u8; size as usize];
        if GetFileVersionInfoW(PCWSTR(w.as_ptr()), None, size, buf.as_mut_ptr() as _).is_err() { return fallback(); }
        let (mut p, mut l) = (std::ptr::null_mut(), 0u32);
        let q = wide(r"\VarFileInfo\Translation");
        let tr = if VerQueryValueW(buf.as_ptr() as _, PCWSTR(q.as_ptr()), &mut p, &mut l).as_bool() && l >= 4 {
            let t = std::slice::from_raw_parts(p as *const u16, 2);
            format!("{:04x}{:04x}", t[0], t[1])
        } else { "040904b0".into() };
        let q = wide(&format!(r"\StringFileInfo\{tr}\{what}"));
        if VerQueryValueW(buf.as_ptr() as _, PCWSTR(q.as_ptr()), &mut p, &mut l).as_bool() && l > 1 {
            let s = String::from_utf16_lossy(std::slice::from_raw_parts(p as *const u16, l as usize - 1)).trim().to_string();
            if !s.is_empty() && s.len() < 80 { return s; }
        }
    }
    fallback()
}

/* =================== volume mixer =================== */
mod mixer {
    use super::*;
    use windows::Win32::Media::Audio::*;
    use windows::Win32::System::Com::*;

    fn sessions() -> Vec<(u32, ISimpleAudioVolume)> {
        let mut out = vec![];
        unsafe {
            let Ok(en) = CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL) else { return out };
            let Ok(devs) = en.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE) else { return out };
            for i in 0..devs.GetCount().unwrap_or(0) {
                let Ok(d) = devs.Item(i) else { continue };
                let Ok(m) = d.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else { continue };
                let Ok(e) = m.GetSessionEnumerator() else { continue };
                for j in 0..e.GetCount().unwrap_or(0) {
                    let Ok(c) = e.GetSession(j) else { continue };
                    if c.GetState().ok() == Some(AudioSessionStateExpired) { continue; }
                    let Ok(c2) = c.cast::<IAudioSessionControl2>() else { continue };
                    let pid = if c2.IsSystemSoundsSession().0 == 0 { 0 } else { c2.GetProcessId().unwrap_or(0) };
                    if let Ok(v) = c.cast::<ISimpleAudioVolume>() { out.push((pid, v)); }
                }
            }
        }
        out
    }
    /// speakers (flow 0) or microphones (flow 1): Ok(list of { id, name, def }) or Err(Windows error code)
    pub fn devices(en: &IMMDeviceEnumerator, flow: i32) -> Result<Vec<Value>, i32> {
        use windows::Win32::Foundation::PROPERTYKEY;
        use windows::Win32::System::Com::StructuredStorage::PropVariantToStringAlloc;
        let fl = EDataFlow(flow);
        unsafe {
            let list = en.EnumAudioEndpoints(fl, DEVICE_STATE_ACTIVE).map_err(|e| e.code().0)?;
            let def = en.GetDefaultAudioEndpoint(fl, eConsole).ok().and_then(|d| d.GetId().ok()).and_then(|p| { let s = p.to_string().ok(); CoTaskMemFree(Some(p.0 as _)); s }).unwrap_or_default();
            let key = PROPERTYKEY { fmtid: windows::core::GUID::from_u128(0xa45c254e_df1c_4efd_8020_67d146a850e0), pid: 14 };
            let mut out = vec![];
            for i in 0..list.GetCount().unwrap_or(0) {
                let Ok(d) = list.Item(i) else { continue };
                let Some(id) = d.GetId().ok().and_then(|p| { let s = p.to_string().ok(); CoTaskMemFree(Some(p.0 as _)); s }) else { continue };
                let name = d.OpenPropertyStore(STGM_READ).ok().and_then(|st| st.GetValue(&key).ok())
                    .and_then(|v| PropVariantToStringAlloc(&v).ok()).and_then(|p| { let s = p.to_string().ok(); CoTaskMemFree(Some(p.0 as _)); s }).unwrap_or_default();
                out.push(json!({ "def": id == def, "id": id, "name": name }));
            }
            Ok(out)
        }
    }
    fn endpoint(flow: i32) -> Option<windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume> {
        unsafe {
            let en = CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
            let d = en.GetDefaultAudioEndpoint(EDataFlow(flow), eConsole).ok()?;
            d.Activate(CLSCTX_ALL, None).ok()
        }
    }
    /// everything Settings → Sound shows, read straight from Windows' audio system
    pub fn sound() -> Value {
        com(false, || unsafe {
            let svc = super::audio_service_running();
            let Ok(en) = CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL) else {
                return json!({ "out": [], "inp": [], "vol": -1, "mic": -1, "svc": svc, "err": "Windows’ audio system isn’t available" });
            };
            let (o, i) = (devices(&en, 0), devices(&en, 1));
            let err = o.as_ref().err().or(i.as_ref().err()).map(|c| format!("0x{:08X}", *c as u32));
            let vol = |f: i32| endpoint(f).map(|v| (v.GetMasterVolumeLevelScalar().map(|x| (x * 100.0).round() as i64).unwrap_or(-1), v.GetMute().map(|b| b.as_bool() as i64).unwrap_or(0))).unwrap_or((-1, 0));
            let ((ov, om), (iv, im)) = (vol(0), vol(1));
            json!({ "out": o.unwrap_or_default(), "inp": i.unwrap_or_default(), "vol": ov, "mute": om, "mic": iv, "micMute": im, "svc": svc, "err": err })
        })
    }
    pub fn set_master(flow: i32, vol: Option<f32>, mute: Option<bool>) -> Result<(), String> {
        com(false, move || unsafe {
            let v = endpoint(flow).ok_or(if flow == 0 { "No speakers or headphones are in use" } else { "No microphone is in use" })?;
            if let Some(x) = vol { v.SetMasterVolumeLevelScalar(x, std::ptr::null()).map_err(|e| e.to_string())?; }
            if let Some(m) = mute { v.SetMute(m, std::ptr::null()).map_err(|e| e.to_string())?; }
            Ok(())
        })
    }
    /// one entry per app (all its sessions on all speakers / headphones)
    pub fn read() -> Vec<Value> {
        com(false, || {
            let mut apps: Vec<(u32, f32, bool)> = vec![];
            for (pid, v) in sessions() {
                let (vol, mute) = unsafe { (v.GetMasterVolume().unwrap_or(1.0), v.GetMute().map(|b| b.as_bool()).unwrap_or(false)) };
                if !apps.iter().any(|a| a.0 == pid) { apps.push((pid, vol, mute)); }
            }
            // one row per app name (Discord, browsers… play from several processes)
            let mut list: Vec<Value> = vec![];
            for (pid, vol, mute) in apps {
                let name = if pid == 0 { "System sounds".to_string() } else { match exe_of(pid) { Some(e) => app_name(&e), None => continue } };
                match list.iter_mut().find(|x| x["name"] == json!(name)) {
                    Some(x) => { if let Some(p) = x["pids"].as_array_mut() { p.push(json!(pid)); } }
                    None => list.push(json!({ "pid": pid, "pids": [pid], "name": name, "vol": (vol * 100.0).round(), "mute": mute })),
                }
            }
            list.sort_by_key(|a| (a["pid"] != 0, a["name"].as_str().unwrap_or("").to_lowercase()));
            list
        })
    }
    pub fn set(pids: Vec<u32>, vol: Option<f32>, mute: Option<bool>) -> Result<(), String> {
        com(false, move || {
            let mut hit = false;
            for (p, v) in sessions() {
                if !pids.contains(&p) { continue; }
                hit = true;
                unsafe {
                    if let Some(x) = vol { v.SetMasterVolume(x, std::ptr::null()).map_err(|e| e.to_string())?; }
                    if let Some(m) = mute { v.SetMute(m, std::ptr::null()).map_err(|e| e.to_string())?; }
                }
            }
            if hit { Ok(()) } else { Err("That app isn’t playing sound any more".into()) }
        })
    }
}

/// is the Windows Audio service running? (None when Windows won't say)
pub fn audio_service_running() -> Option<bool> {
    use windows::Win32::System::Services::*;
    unsafe {
        let m = OpenSCManagerW(PCWSTR::null(), PCWSTR::null(), SC_MANAGER_CONNECT).ok()?;
        let n = wide("Audiosrv");
        let r = OpenServiceW(m, PCWSTR(n.as_ptr()), SERVICE_QUERY_STATUS).ok().and_then(|h| {
            let mut st = SERVICE_STATUS::default();
            let ok = QueryServiceStatus(h, &mut st).is_ok();
            let _ = CloseServiceHandle(h);
            ok.then_some(st.dwCurrentState == SERVICE_RUNNING)
        });
        let _ = CloseServiceHandle(m);
        r
    }
}

/* =================== tray icons (Settings → Taskbar → Other system tray icons) =================== */
const TRAY: &str = r"Control Panel\NotifyIconSettings";
fn known_folder(guid: &str) -> Option<String> {
    use windows::Win32::UI::Shell::*;
    let n = u128::from_str_radix(&guid.trim_matches(['{', '}']).replace('-', ""), 16).ok()?;
    let g = windows::core::GUID::from_u128(n);
    unsafe {
        let p = SHGetKnownFolderPath(&g, KF_FLAG_DEFAULT, None).ok()?;
        let s = p.to_string().ok();
        windows::Win32::System::Com::CoTaskMemFree(Some(p.0 as _));
        s
    }
}
fn tray_read() -> Vec<Value> {
    use winreg::{enums::*, RegKey};
    let Ok(k) = RegKey::predef(HKEY_CURRENT_USER).open_subkey(TRAY) else { return vec![] };
    let mut out: Vec<Value> = vec![];
    for id in k.enum_keys().flatten() {
        if !id.chars().all(|c| c.is_ascii_digit()) { continue; }
        let Ok(sk) = k.open_subkey(&id) else { continue };
        let raw: String = sk.get_value("ExecutablePath").unwrap_or_default();
        let path = match raw.strip_prefix('{').and_then(|r| r.split_once('}')) {
            Some((g, rest)) => match known_folder(g) { Some(b) => format!("{b}{rest}"), None => continue },
            None => raw,
        };
        let p = PathBuf::from(&path);
        if !p.is_file() { continue; }
        let tip: String = sk.get_value("InitialTooltip").unwrap_or_default();
        let name = app_name(&p);
        let title = if tip.trim().is_empty() || tip.trim() == name { name } else { format!("{name} — {}", tip.trim().lines().next().unwrap_or("")) };
        let on = sk.get_value::<u32, _>("IsPromoted").unwrap_or(0) == 1;
        if out.iter().any(|x| x["title"] == json!(title)) { continue; }
        out.push(json!({ "id": id, "title": title, "sub": path, "on": on }));
    }
    out.sort_by_key(|x| x["title"].as_str().unwrap_or("").to_lowercase());
    out
}
fn tray_set(id: &str, on: bool) -> Result<(), String> {
    use winreg::{enums::*, RegKey};
    let k = RegKey::predef(HKEY_CURRENT_USER).open_subkey_with_flags(format!(r"{TRAY}\{id}"), KEY_SET_VALUE).map_err(|e| e.to_string())?;
    k.set_value("IsPromoted", &(on as u32)).map_err(|e| e.to_string())
}

/* =================== wallpaper slideshow =================== */
mod slide {
    use super::*;
    use windows::Win32::System::Com::*;
    use windows::Win32::UI::Shell::*;
    fn wp() -> Option<IDesktopWallpaper> {
        unsafe { CoCreateInstance(&DesktopWallpaper, None, CLSCTX_ALL).ok() }
    }
    pub fn read() -> Value {
        com(true, || unsafe {
            let Some(w) = wp() else { return Value::Null };
            let on = w.GetStatus().map(|s| s.0 & 2 != 0).unwrap_or(false);
            let (mut o, mut t) = (DESKTOP_SLIDESHOW_OPTIONS(0), 0u32);
            let _ = w.GetSlideshowOptions(&mut o, &mut t);
            let folder = w.GetSlideshow().ok().and_then(|a| a.GetItemAt(0).ok()).and_then(|i| i.GetDisplayName(SIGDN_FILESYSPATH).ok())
                .and_then(|p| { let s = p.to_string().ok(); CoTaskMemFree(Some(p.0 as _)); s }).unwrap_or_default();
            json!({ "on": on, "shuffle": o.0 & 1 != 0, "tick": t, "folder": folder })
        })
    }
    pub fn set_folder(dir: PathBuf) -> Result<(), String> {
        com(true, move || unsafe {
            let w = wp().ok_or("The wallpaper service isn’t available")?;
            let d = wide(&dir.display().to_string());
            let item: IShellItem = SHCreateItemFromParsingName(PCWSTR(d.as_ptr()), None).map_err(|e| e.to_string())?;
            let arr: IShellItemArray = SHCreateShellItemArrayFromShellItem(&item).map_err(|e| e.to_string())?;
            w.SetSlideshow(&arr).map_err(|e| format!("Windows refused this folder: {e}"))
        })
    }
    pub fn set_options(shuffle: Option<bool>, tick: Option<u32>) -> Result<(), String> {
        com(true, move || unsafe {
            let w = wp().ok_or("The wallpaper service isn’t available")?;
            let (mut o, mut t) = (DESKTOP_SLIDESHOW_OPTIONS(0), 0u32);
            let _ = w.GetSlideshowOptions(&mut o, &mut t);
            if let Some(s) = shuffle { o = DESKTOP_SLIDESHOW_OPTIONS(if s { 1 } else { 0 }); }
            w.SetSlideshowOptions(o, tick.unwrap_or(t.max(60_000))).map_err(|e| e.to_string())
        })
    }
}

/* =================== Bluetooth =================== */
mod bt {
    use super::*;
    use windows::Devices::Bluetooth::*;
    use windows::Devices::Enumeration::DeviceInformation;
    use windows::Devices::Radios::*;

    fn radio() -> Option<Radio> {
        let _ = Radio::RequestAccessAsync().ok()?.join();
        let rs = Radio::GetRadiosAsync().ok()?.join().ok()?;
        (0..rs.Size().ok()?).filter_map(|i| rs.GetAt(i).ok()).find(|r| r.Kind().ok() == Some(RadioKind::Bluetooth))
    }
    pub fn read() -> Value {
        com(false, || {
            let r = radio();
            let state = r.as_ref().and_then(|r| r.State().ok());
            let mut devs: Vec<Value> = vec![];
            let mut add = |sel: windows::core::Result<HSTRING>, le: bool| {
                let Ok(sel) = sel else { return };
                let Ok(list) = DeviceInformation::FindAllAsyncAqsFilter(&sel).and_then(|o| o.join()) else { return };
                for i in 0..list.Size().unwrap_or(0) {
                    let Ok(d) = list.GetAt(i) else { continue };
                    let (Ok(id), Ok(name)) = (d.Id(), d.Name()) else { continue };
                    let id = String::from_utf16_lossy(&id);
                    let name = String::from_utf16_lossy(&name);
                    let hid = HSTRING::from(id.as_str());
                    let conn = if le {
                        BluetoothLEDevice::FromIdAsync(&hid).and_then(|o| o.join()).and_then(|x| x.ConnectionStatus()).ok().map(|c| c == BluetoothConnectionStatus::Connected)
                    } else {
                        BluetoothDevice::FromIdAsync(&hid).and_then(|o| o.join()).and_then(|x| x.ConnectionStatus()).ok().map(|c| c == BluetoothConnectionStatus::Connected)
                    };
                    if name.trim().is_empty() || devs.iter().any(|x| x["name"] == json!(name)) { continue; }
                    devs.push(json!({ "key": short_id(&id), "dev": id, "name": name, "le": le, "on": conn.unwrap_or(false) }));
                }
            };
            add(BluetoothDevice::GetDeviceSelectorFromPairingState(true), false);
            add(BluetoothLEDevice::GetDeviceSelectorFromPairingState(true), true);
            devs.sort_by_key(|d| (!d["on"].as_bool().unwrap_or(false), d["name"].as_str().unwrap_or("").to_lowercase()));
            json!({ "radio": state.map(|s| s == RadioState::On), "hasRadio": r.is_some(), "devices": devs })
        })
    }
    pub fn set_radio(on: bool) -> Result<(), String> {
        com(false, move || {
            let r = radio().ok_or("No Bluetooth adapter found")?;
            let st = r.SetStateAsync(if on { RadioState::On } else { RadioState::Off }).and_then(|o| o.join()).map_err(|e| e.to_string())?;
            if st == RadioAccessStatus::Allowed { Ok(()) } else { Err("Windows didn’t allow changing Bluetooth (check Settings → Privacy → Radios)".into()) }
        })
    }
    pub fn unpair(dev: String) -> Result<(), String> {
        com(false, move || {
            let d = DeviceInformation::CreateFromIdAsync(&HSTRING::from(dev.as_str())).and_then(|o| o.join()).map_err(|e| e.to_string())?;
            let r = d.Pairing().and_then(|p| p.UnpairAsync()).and_then(|o| o.join()).and_then(|r| r.Status()).map_err(|e| e.to_string())?;
            use windows::Devices::Enumeration::DeviceUnpairingResultStatus as S;
            if r == S::Unpaired || r == S::AlreadyUnpaired { Ok(()) } else { Err("Windows couldn’t remove this device".into()) }
        })
    }
}

/* =================== app icons (tray icons, startup apps, installed apps) =================== */
/// the program file in a command line or a DisplayIcon value ("C:\x\app.exe",0 · C:\x\app.exe -arg)
pub fn icon_path(s: &str) -> Option<String> {
    let s = s.trim();
    let raw = if let Some(r) = s.strip_prefix('"') { r.split('"').next()?.to_string() } else {
        let l = s.to_lowercase();
        [".exe", ".ico", ".dll"].iter().filter_map(|e| l.find(e).map(|i| i + e.len())).min().map(|i| s[..i].to_string())?
    };
    let raw = std::env::var("SystemRoot").map(|w| raw.replace("%SystemRoot%", &w).replace("%windir%", &w)).unwrap_or(raw);
    let p = PathBuf::from(raw.trim());
    let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    (p.is_absolute() && ["exe", "ico", "dll"].contains(&ext.as_str()) && p.is_file()).then(|| p.display().to_string())
}
static ICONS: Lazy<std::sync::Mutex<std::collections::HashMap<String, String>>> = Lazy::new(Default::default);
/// small PNG icons for program files, as data URLs ("" when a file has none); cached while the book runs
#[tauri::command]
pub async fn ws_icons(paths: Vec<String>) -> Value {
    let mut want: Vec<String> = vec![];
    let mut out = serde_json::Map::new();
    for p in paths.into_iter().take(400) {
        if let Some(v) = ICONS.lock().ok().and_then(|c| c.get(&p).cloned()) { out.insert(p, json!(v)); continue; }
        if icon_path(&format!("\"{p}\"")).as_deref() == Some(p.as_str()) && !want.contains(&p) { want.push(p); }
    }
    for chunk in want.chunks(80) {
        let script = format!("{}Add-Type -AssemblyName System.Drawing; $o = @{{}}
foreach ($p in $A.p) {{ try {{ $i = [System.Drawing.Icon]::ExtractAssociatedIcon($p); $b = $i.ToBitmap(); $m = New-Object IO.MemoryStream; $b.Save($m, [System.Drawing.Imaging.ImageFormat]::Png); $o[$p] = [Convert]::ToBase64String($m.ToArray()); $b.Dispose(); $i.Dispose() }} catch {{ $o[$p] = '' }} }}
$o | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "p": chunk })));
        let got = crate::ps::run_ps(&script, false).await.unwrap_or(Value::Null);
        for p in chunk {
            let b = got[p.as_str()].as_str().unwrap_or("");
            let url = if !b.is_empty() && b.len() < 200_000 && b.bytes().all(|c| c.is_ascii_alphanumeric() || b"+/=".contains(&c)) { format!("data:image/png;base64,{b}") } else { String::new() };
            if let Ok(mut c) = ICONS.lock() { c.insert(p.clone(), url.clone()); }
            out.insert(p.clone(), json!(url));
        }
    }
    Value::Object(out)
}

/* =================== installed apps =================== */
fn dir_of_cmd(s: &str) -> Option<PathBuf> {
    let s = s.trim();
    let exe = if let Some(r) = s.strip_prefix('"') { r.split('"').next()?.to_string() } else {
        let l = s.to_lowercase();
        l.find(".exe").map(|i| s[..i + 4].to_string()).unwrap_or_else(|| s.split(',').next().unwrap_or(s).to_string())
    };
    let p = PathBuf::from(exe.trim());
    let d = p.parent()?.to_path_buf();
    let low = d.display().to_string().to_lowercase();
    (p.is_absolute() && d.is_dir() && !low.contains(r"\windows\installer") && !low.ends_with(r"\windows\system32") && !low.contains("package cache")).then_some(d)
}
pub(crate) fn win32_apps() -> Vec<Value> {
    use winreg::{enums::*, RegKey};
    let mut out: Vec<Value> = vec![];
    for (hive, hn, path) in [(HKEY_LOCAL_MACHINE, "HKLM", r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
        (HKEY_LOCAL_MACHINE, "HKLM", r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
        (HKEY_CURRENT_USER, "HKCU", r"Software\Microsoft\Windows\CurrentVersion\Uninstall")] {
        let Ok(k) = RegKey::predef(hive).open_subkey_with_flags(path, KEY_READ) else { continue };
        for name in k.enum_keys().flatten() {
            let Ok(sk) = k.open_subkey_with_flags(&name, KEY_READ) else { continue };
            let s = |n: &str| sk.get_value::<String, _>(n).unwrap_or_default();
            let dn = s("DisplayName").trim().to_string();
            let un = s("UninstallString");
            if dn.is_empty() || un.trim().is_empty() || sk.get_value::<u32, _>("SystemComponent").ok() == Some(1) || !s("ParentKeyName").is_empty() { continue; }
            if s("ReleaseType").contains("Update") || s("ReleaseType").contains("Hotfix") { continue; }
            let loc = Some(PathBuf::from(s("InstallLocation").trim().trim_matches('"'))).filter(|p| p.is_absolute() && p.is_dir())
                .or_else(|| dir_of_cmd(&s("DisplayIcon"))).or_else(|| dir_of_cmd(&un));
            let kb = sk.get_value::<u32, _>("EstimatedSize").unwrap_or(0);
            let id = short_id(&format!("{hn}|{path}|{name}"));
            if out.iter().any(|x| x["name"] == json!(dn) && x["ver"] == json!(s("DisplayVersion"))) { continue; }
            let icon = icon_path(&s("DisplayIcon")).or_else(|| icon_path(&un).filter(|p| !p.to_lowercase().contains("unins") && !p.to_lowercase().ends_with("msiexec.exe")));
            out.push(json!({ "id": id, "name": dn, "ver": s("DisplayVersion"), "pub": s("Publisher"), "loc": loc.map(|p| p.display().to_string()).unwrap_or_default(), "icon": icon.unwrap_or_default(),
                "mb": (kb as f64 / 1024.0).round(), "date": s("InstallDate"), "un": un, "quiet": s("QuietUninstallString"), "store": false }));
        }
    }
    out
}

pub(crate) fn launch_uninstall_pub(cmd: &str) -> Result<(), String> { launch_uninstall(cmd) }
/// start the app's own uninstaller (it asks for admin itself when it needs to)
fn launch_uninstall(cmd: &str) -> Result<(), String> {
    use windows::Win32::UI::Shell::*;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    static MSI: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)^\s*(?:\x22?[^\x22]*\\)?msiexec(?:\.exe)?\x22?\s.*?(\{[0-9A-F-]{36}\})").unwrap());
    let sys = std::env::var("SystemRoot").unwrap_or(r"C:\Windows".into());
    let (file, params) = if let Some(c) = MSI.captures(cmd) {
        (format!(r"{sys}\System32\msiexec.exe"), format!("/x {}", &c[1]))
    } else {
        let t = cmd.trim();
        let (exe, rest) = if let Some(r) = t.strip_prefix('"') {
            let (a, b) = r.split_once('"').ok_or("This app’s uninstaller can’t be found")?;
            (a.to_string(), b.trim().to_string())
        } else {
            let l = t.to_lowercase();
            match l.find(".exe") { Some(i) => (t[..i + 4].to_string(), t[i + 4..].trim().to_string()), None => (t.to_string(), String::new()) }
        };
        let mut p = PathBuf::from(&exe);
        if !p.is_absolute() { p = PathBuf::from(format!(r"{sys}\System32")).join(&exe); }
        if !p.is_file() { return Err("This app’s uninstaller is missing — it may already be removed".into()); }
        (p.display().to_string(), rest)
    };
    let (f, a, v) = (wide(&file), wide(&params), wide("open"));
    let mut sei = SHELLEXECUTEINFOW { cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32, fMask: SEE_MASK_NOASYNC, lpVerb: PCWSTR(v.as_ptr()),
        lpFile: PCWSTR(f.as_ptr()), lpParameters: PCWSTR(a.as_ptr()), nShow: SW_SHOWNORMAL.0, ..Default::default() };
    unsafe { ShellExecuteExW(&mut sei) }.map_err(|e| if e.code().0 as u32 == 0x800704C7 { "Cancelled".into() } else { format!("Couldn’t start the uninstaller: {e}") })
}

/* =================== reading (merged into what the section's script read) =================== */
pub fn read(cat: &str, d: &mut Value) {
    if !d.is_object() { *d = json!({}); }
    match cat {
        "display" => {
            let list = screen::list();
            let pend = PENDING.lock().ok().and_then(|p| p.as_ref().map(|p| (p.gdi.clone(), p.until.saturating_sub(crate::util::now_ms()) / 1000)));
            d["screens"] = Value::Array(list.iter().map(|s| {
                let (scale, rec) = screen::pct(s).unzip();
                json!({ "gdi": s.gdi, "name": s.name, "primary": s.primary, "w": s.w, "h": s.h, "hz": s.hz,
                    "modes": s.modes.iter().map(|m| json!([m.0, m.1, m.2])).collect::<Vec<_>>(), "scale": scale, "rec": rec,
                    "scales": screen::options(s), "hdr": s.hdr.map(|h| json!({ "ok": h.0, "on": h.1 })) })
            }).collect());
            last_set("screens", d["screens"].clone());
            d["pending"] = pend.map(|(g, s)| json!({ "gdi": g, "secs": s })).unwrap_or(Value::Null);
            d["night"] = nl_read().map(|b| json!(nl_on(&b))).unwrap_or(Value::Null);
        }
        "sound" => {
            if let Value::Object(o) = mixer::sound() { for (k, v) in o { d[k] = v; } }
            use winreg::{enums::HKEY_CURRENT_USER, RegKey};
            d["duck"] = json!(RegKey::predef(HKEY_CURRENT_USER).open_subkey(r"Software\Microsoft\Multimedia\Audio").and_then(|k| k.get_value::<u32, _>("UserDuckingPreference")).unwrap_or(1));
            let m = mixer::read();
            last_set("mixer", json!(m.iter().map(|x| x["pids"].clone()).collect::<Vec<_>>()));
            d["mixer"] = Value::Array(m);
        }
        "personal" => {
            let t = tray_read();
            last_set("tray", json!(t.iter().map(|x| x["id"].clone()).collect::<Vec<_>>()));
            d["tray"] = Value::Array(t);
            d["slide"] = slide::read();
        }
        "devices" => {
            let b = bt::read();
            last_set("bt", Value::Object(b["devices"].as_array().cloned().unwrap_or_default().iter().map(|x| (x["key"].as_str().unwrap_or("").to_string(), x["dev"].clone())).collect()));
            d["bt"] = b;
        }
        "apps" => {
            let mut all = win32_apps();
            for s in super::winx::as_list(d.get("store")) {
                all.push(json!({ "id": short_id(&format!("store|{}", s["full"].as_str().unwrap_or(""))), "name": s["n"], "ver": s["v"], "pub": "Microsoft Store app",
                    "loc": s["loc"], "mb": 0, "full": s["full"], "store": true }));
            }
            all.sort_by_key(|x| x["name"].as_str().unwrap_or("").to_lowercase());
            last_set("apps", Value::Object(all.iter().map(|x| (x["id"].as_str().unwrap_or("").to_string(), x.clone())).collect()));
            d["installed"] = Value::Array(all);
        }
        _ => {}
    }
}
pub fn as_list(v: Option<&Value>) -> Vec<Value> {
    match v {
        Some(Value::Array(a)) => a.clone(),
        Some(Value::Object(o)) if o.len() == 2 && o.contains_key("Count") && o.get("value").is_some_and(Value::is_array) => o["value"].as_array().cloned().unwrap_or_default(),
        Some(Value::Null) | None => vec![],
        Some(x) => vec![x.clone()],
    }
}
fn screen_by(gdi: &str) -> Result<screen::Screen, String> {
    let known = last_get("screens").and_then(|v| v.as_array().cloned()).unwrap_or_default().iter().any(|s| s["gdi"] == json!(gdi));
    if !known { return Err("Open Display again".into()); }
    screen::list().into_iter().find(|s| s.gdi == gdi).ok_or_else(|| "That screen is gone".into())
}

/* =================== changing =================== */
/// Some(result) when the setting is one of these native ones
pub async fn set(cat: &str, id: &str, v: &Value) -> Option<Result<String, String>> {
    let (kind, rest) = id.split_once(':').unwrap_or((id, ""));
    let v = v.clone();
    let rest = rest.to_string();
    let k = kind.to_string();
    let job: Box<dyn FnOnce() -> Result<String, String> + Send> = match (cat, kind) {
        ("display", "res") | ("display", "hz") => Box::new(move || {
            let s = screen_by(&rest)?;
            let txt = v.as_str().ok_or("Invalid")?;
            let (w, h, hz) = if k == "res" {
                let (a, b) = txt.split_once('x').ok_or("Invalid")?;
                let (w, h): (u32, u32) = (a.parse().map_err(|_| "Invalid")?, b.parse().map_err(|_| "Invalid")?);
                let m = s.modes.iter().find(|m| m.0 == w && m.1 == h).ok_or("This screen doesn’t offer that resolution")?;
                let hz = if m.2.contains(&s.hz) { s.hz } else { m.2[0] };
                (w, h, hz)
            } else {
                let hz: u32 = txt.parse().map_err(|_| "Invalid")?;
                if !s.modes.iter().any(|m| m.0 == s.w && m.1 == s.h && m.2.contains(&hz)) { return Err("This screen doesn’t offer that refresh rate".into()); }
                (s.w, s.h, hz)
            };
            let old = (s.w, s.h, s.hz);
            screen::set_mode(&s.gdi, w, h, hz)?;
            // goes back by itself unless Keep is pressed
            let pid = crate::util::now_ms();
            if let Ok(mut p) = PENDING.lock() {
                let old = p.take().filter(|x| x.gdi == s.gdi).map(|x| x.old).unwrap_or(old);
                *p = Some(Pending { gdi: s.gdi.clone(), old, until: pid + KEEP_SECS * 1000, id: pid });
            }
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(KEEP_SECS));
                let back = PENDING.lock().ok().and_then(|mut p| if p.as_ref().is_some_and(|x| x.id == pid) { p.take() } else { None });
                if let Some(b) = back {
                    let _ = screen::set_mode(&b.gdi, b.old.0, b.old.1, b.old.2);
                    crate::util::emit("ws:changed", json!("display"));
                }
            });
            Ok(format!("Changed — press Keep within {KEEP_SECS} s or it goes back"))
        }),
        ("display", "scale") => Box::new(move || {
            let s = screen_by(&rest)?;
            let pct = super::winx::int(&v).ok_or("Invalid")? as u32;
            screen::set_dpi(&s, pct)?;
            Ok("Scale changed".into())
        }),
        ("display", "hdr") => Box::new(move || {
            let s = screen_by(&rest)?;
            screen::set_hdr(&s, v.as_bool().ok_or("Invalid")?)?;
            Ok("Done".into())
        }),
        ("display", "night") => Box::new(move || { nl_set(v.as_bool().ok_or("Invalid")?)?; Ok("Done".into()) }),
        ("sound", "app") | ("sound", "appmute") => Box::new(move || {
            let pid: u32 = rest.parse().map_err(|_| "Invalid")?;
            let group = last_get("mixer").and_then(|l| l.as_array().cloned()).unwrap_or_default().into_iter()
                .find(|g| g.as_array().is_some_and(|a| a.first() == Some(&json!(pid))));
            let Some(group) = group else { return Err("Open Sound again".into()) };
            let pids: Vec<u32> = group.as_array().map(|a| a.iter().filter_map(|p| p.as_u64().map(|p| p as u32)).collect()).unwrap_or_default();
            if k == "app" {
                let n = super::winx::int(&v).filter(|n| (0..=100).contains(n)).ok_or("Invalid")?;
                mixer::set(pids, Some(n as f32 / 100.0), None)?;
            } else {
                mixer::set(pids, None, Some(v.as_bool().ok_or("Invalid")?))?;
            }
            Ok("Done".into())
        }),
        ("sound", "vol") | ("sound", "micvol") => Box::new(move || {
            let n = super::winx::int(&v).filter(|n| (0..=100).contains(n)).ok_or("Invalid")?;
            mixer::set_master(if k == "vol" { 0 } else { 1 }, Some(n as f32 / 100.0), None)?;
            Ok("Done".into())
        }),
        ("sound", "mute") | ("sound", "micmute") => Box::new(move || {
            mixer::set_master(if k == "mute" { 0 } else { 1 }, None, Some(v.as_bool().ok_or("Invalid")?))?;
            Ok("Done".into())
        }),
        ("personal", "tray") => Box::new(move || {
            let known = last_get("tray").and_then(|l| l.as_array().cloned()).unwrap_or_default().contains(&json!(rest));
            if !known || !rest.chars().all(|c| c.is_ascii_digit()) { return Err("Open Personalization again".into()); }
            tray_set(&rest, v.as_bool().ok_or("Invalid")?)?;
            Ok("Done".into())
        }),
        ("personal", "slidetime") => Box::new(move || {
            let mins = super::winx::int(&v).filter(|m| SLIDE_TIMES.iter().any(|t| t.0 == *m)).ok_or("Invalid")?;
            slide::set_options(None, Some(mins as u32 * 60_000))?;
            Ok("Done".into())
        }),
        ("personal", "shuffle") => Box::new(move || { slide::set_options(Some(v.as_bool().ok_or("Invalid")?), None)?; Ok("Done".into()) }),
        ("devices", "btradio") => Box::new(move || { bt::set_radio(v.as_bool().ok_or("Invalid")?)?; Ok("Done".into()) }),
        _ => return None,
    };
    Some(tauri::async_runtime::spawn_blocking(job).await.unwrap_or_else(|e| Err(e.to_string())))
}
pub const SLIDE_TIMES: [(i64, &str); 7] = [(1, "Every minute"), (10, "Every 10 minutes"), (30, "Every 30 minutes"), (60, "Every hour"), (360, "Every 6 hours"), (1440, "Every day"), (10080, "Every week")];
fn int(v: &Value) -> Option<i64> {
    v.as_i64().or_else(|| v.as_f64().filter(|f| f.fract() == 0.0).map(|f| f as i64)).or_else(|| v.as_str().and_then(|s| s.trim().parse().ok()))
}

/// buttons (keep resolution, slideshow folder, remove device, uninstall…): Some(result) when it's one of these
pub async fn act(app: &tauri::AppHandle, cat: &str, id: &str) -> Option<Value> {
    let (kind, rest) = id.split_once(':').unwrap_or((id, ""));
    let ok = |m: &str| json!({ "ok": true, "msg": m });
    let bad = |m: String| json!({ "ok": false, "msg": m });
    Some(match (cat, kind) {
        ("display", "keepres") => {
            let had = PENDING.lock().ok().and_then(|mut p| p.take()).is_some();
            if had { ok("Kept") } else { bad("Nothing to keep".into()) }
        }
        ("display", "undores") => {
            let back = PENDING.lock().ok().and_then(|mut p| p.take());
            match back {
                Some(b) => match tauri::async_runtime::spawn_blocking(move || screen::set_mode(&b.gdi, b.old.0, b.old.1, b.old.2)).await.unwrap_or(Err("failed".into())) {
                    Ok(()) => ok("Back to the old setting"), Err(e) => bad(e) },
                None => bad("Nothing to undo".into()),
            }
        }
        ("personal", "slideshow") => {
            use tauri_plugin_dialog::DialogExt;
            let mut d = app.dialog().file().set_title("Choose a folder of pictures for the slideshow");
            if let Some(p) = dirs::picture_dir() { d = d.set_directory(p); }
            let picked = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_folder()).await.ok().flatten().and_then(|f| f.into_path().ok());
            let Some(dir) = picked else { return Some(json!({ "ok": false, "cancelled": true })) };
            match tauri::async_runtime::spawn_blocking(move || slide::set_folder(dir)).await.unwrap_or(Err("failed".into())) {
                Ok(()) => ok("Slideshow on"), Err(e) => bad(e),
            }
        }
        ("devices", "btadd") => {
            let w = format!(r"{}\System32\DevicePairingWizard.exe", std::env::var("SystemRoot").unwrap_or(r"C:\Windows".into()));
            let r = if Path::new(&w).is_file() { crate::util::shell_open(&w, "") } else {
                use tauri_plugin_opener::OpenerExt;
                app.opener().open_url("ms-settings:bluetooth", None::<&str>).map_err(|e| e.to_string())
            };
            match r { Ok(()) => ok("Windows’ “Add a device” window opened"), Err(e) => bad(e) }
        }
        ("devices", "unpair") => {
            let dev = last_get("bt").and_then(|m| m.get(rest).cloned()).and_then(|v| v.as_str().map(String::from));
            let Some(dev) = dev else { return Some(bad("Open Devices again".into())) };
            match tauri::async_runtime::spawn_blocking(move || bt::unpair(dev)).await.unwrap_or(Err("failed".into())) { Ok(()) => ok("Removed"), Err(e) => bad(e) }
        }
        ("apps", "folder") | ("apps", "uninstall") => {
            let Some(a) = last_get("apps").and_then(|m| m.get(rest).cloned()) else { return Some(bad("Open Installed apps again".into())) };
            if kind == "folder" {
                use tauri_plugin_opener::OpenerExt;
                let loc = a["loc"].as_str().unwrap_or("");
                if loc.is_empty() || !Path::new(loc).is_dir() { return Some(bad("Windows doesn’t know where this app is installed".into())); }
                return Some(match app.opener().open_path(loc, None::<&str>) { Ok(()) => ok("Folder opened"), Err(e) => bad(e.to_string()) });
            }
            if a["store"] == json!(true) {
                let full = a["full"].as_str().unwrap_or("").to_string();
                if full.is_empty() || full.contains(['\'', '"', '\n']) { return Some(bad("Invalid".into())); }
                let script = format!("{}$ErrorActionPreference='Stop'; try {{ Remove-AppxPackage -Package $A.f; @{{ ok = $true }} }} catch {{ @{{ ok = $false; msg = $_.Exception.Message }} }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "f": full })));
                return Some(match crate::ps::run_ps(&script, false).await {
                    Ok(r) if r["ok"] == json!(true) => ok("Uninstalled"),
                    Ok(r) => bad(r["msg"].as_str().unwrap_or("Windows refused").to_string()),
                    Err(e) => bad(e),
                });
            }
            let cmd = a["un"].as_str().unwrap_or("").to_string();
            match tauri::async_runtime::spawn_blocking(move || launch_uninstall(&cmd)).await.unwrap_or(Err("failed".into())) {
                Ok(()) => ok("The app’s uninstaller opened — follow its steps"),
                Err(e) if e == "Cancelled" => json!({ "ok": false, "cancelled": true }),
                Err(e) => bad(e),
            }
        }
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn night_light_blob() {
        // this PC's real "off" blob
        let off: Vec<u8> = "43 42 01 00 0a 02 01 00 2a 06 95 e0 dc d0 06 2a 2b 0e 10 43 42 01 00 c6 14 e4 aa 92 9b a0 c0 bb ee 01 00 00 00 00".split(' ').map(|h| u8::from_str_radix(h, 16).unwrap()).collect();
        assert!(!nl_on(&off));
        let on = nl_toggle(&off, true).unwrap();
        assert!(nl_on(&on));
        assert_eq!(on.len(), off.len() + 2);
        assert_eq!(on[18], 0x12);
        assert_eq!(on[10], 0x96);
        let back = nl_toggle(&on, false).unwrap();
        assert!(!nl_on(&back));
        assert_eq!(back[23..], off[23..]);
        assert!(nl_toggle(&off, false).is_none());
    }
    #[test]
    fn uninstall_dirs() {
        assert!(dir_of_cmd(r#""C:\Windows\System32\cmd.exe" /x"#).is_none()); // system32 is never "where an app lives"
        assert!(MSI_TEST.is_match(r"MsiExec.exe /X{12345678-1234-1234-1234-123456789ABC}"));
    }
    static MSI_TEST: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)^\s*(?:\x22?[^\x22]*\\)?msiexec(?:\.exe)?\x22?\s.*?(\{[0-9A-F-]{36}\})").unwrap());
    #[test]
    #[ignore]
    fn live_night() {
        let hex = |b: &[u8]| b.iter().map(|x| format!("{x:02x}")).collect::<Vec<_>>().join(" ");
        println!("before {}", hex(&nl_read().unwrap()));
        println!("on -> {:?}", nl_set(true));
        std::thread::sleep(std::time::Duration::from_secs(3));
        let d = nl_read().unwrap();
        println!("after on: on={} {}", nl_on(&d), hex(&d));
        println!("off -> {:?}", nl_set(false));
        std::thread::sleep(std::time::Duration::from_secs(3));
        let d = nl_read().unwrap();
        println!("after off: on={} {}", nl_on(&d), hex(&d));
    }
    #[test]
    #[ignore]
    fn live_winx() {
        for s in screen::list() {
            println!("{} {} {}x{}@{} primary={} dpi={:?} pct={:?} opts={:?} hdr={:?} modes={}", s.gdi, s.name, s.w, s.h, s.hz, s.primary, s.dpi, screen::pct(&s), screen::options(&s), s.hdr, s.modes.len());
        }
        println!("night {:?}", nl_read().map(|b| nl_on(&b)));
        println!("mixer {}", serde_json::to_string(&mixer::read()).unwrap());
        println!("sound {}", mixer::sound());
        let t = tray_read();
        println!("tray {} e.g. {}", t.len(), t.first().cloned().unwrap_or_default());
        println!("slide {}", slide::read());
        println!("bt {}", bt::read());
        let a = win32_apps();
        // writes: each set to the value it already has (nothing changes)
        let t0 = tray_read();
        if let Some(x) = t0.first() { println!("tray same -> {:?}", tray_set(x["id"].as_str().unwrap(), x["on"].as_bool().unwrap())); }
        let sl = slide::read();
        println!("slide same -> {:?}", slide::set_options(sl["shuffle"].as_bool(), sl["tick"].as_u64().map(|t| t as u32)));
        let m = mixer::read();
        if let Some(x) = m.iter().find(|x| x["pid"] != json!(0)) {
            let pids = x["pids"].as_array().unwrap().iter().map(|p| p.as_u64().unwrap() as u32).collect();
            println!("mixer same -> {:?}", mixer::set(pids, Some(x["vol"].as_f64().unwrap() as f32 / 100.0), Some(x["mute"].as_bool().unwrap())));
        }
        for s in screen::list() {
            if let Some((cur, _)) = screen::pct(&s) { println!("scale same {} -> {:?}", s.gdi, screen::set_dpi(&s, cur)); }
            if let Some((_, on)) = s.hdr { println!("hdr same {} -> {:?}", s.gdi, screen::set_hdr(&s, on)); }
        }
        let b = bt::read();
        if let Some(on) = b["radio"].as_bool() { println!("bt radio same -> {:?}", bt::set_radio(on)); }
        println!("apps {} e.g. {}", a.len(), a.iter().find(|x| x["loc"] != json!("")).cloned().unwrap_or_default());
    }
}
