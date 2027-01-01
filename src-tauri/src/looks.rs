//! Settings › Windows looks: a set of colours, wallpaper, pointers, icons and sounds for Windows itself.
//! Only Windows' own settings are used (nothing in Windows' files is changed), and what was there before is written down first,
//! so every part can be put back exactly as it was (looks.json + looks-before.json).
//! The pictures are drawn by the page (looks.js) and arrive here as PNGs; here they become .ico and .cur files.
//! The frames around the windows are in frames.rs.

use crate::util;
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Map, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use windows::core::{HSTRING, PCWSTR};
use windows::Win32::Foundation::*;
use windows::Win32::UI::WindowsAndMessaging::*;
use winreg::{enums::*, RegKey, RegValue};

const PERS: &str = r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize";
const DWM: &str = r"Software\Microsoft\Windows\DWM";
const ACCENT: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\Accent";
const WALLS: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\Wallpapers";
const DESK: &str = r"Control Panel\Desktop";
const CURS: &str = r"Control Panel\Cursors";
const CLSID: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\CLSID";
const DRIVES: &str = r"Software\Classes\Applications\Explorer.exe\Drives";
const SND: &str = r"AppEvents\Schemes\Apps\.Default";
const SHELL_ICONS: &str = r"SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\Shell Icons";
const PARTS: [&str; 6] = ["colors", "wallpaper", "cursors", "icons", "folders", "sounds"];
/// file name → Windows' name for the pointer
const CURSORS: [(&str, &str); 11] = [("arrow", "Arrow"), ("hand", "Hand"), ("wait", "Wait"), ("busy", "AppStarting"), ("help", "Help"), ("no", "No"),
    ("move", "SizeAll"), ("ns", "SizeNS"), ("we", "SizeWE"), ("nwse", "SizeNWSE"), ("nesw", "SizeNESW")];
const BIN: &str = "{645FF040-5081-101B-9F08-00AA002F954E}";
const ICONS: [(&str, &str, &str); 6] = [("pc", "{20D04FE0-3AEA-1069-A2D8-08002B30309D}", ""), ("bin", BIN, ""), ("bin", BIN, "empty"), ("binfull", BIN, "full"),
    ("user", "{59031A47-3F72-44A7-89C5-5595FE6B30EE}", ""), ("network", "{F02C1A0D-BE21-4350-88B0-7367FC96EF3C}", "")];
/// notes of each chime (Hz), one after the other
const SOUNDS: [(&str, &[f32]); 7] = [(".Default", &[880.0]), ("SystemAsterisk", &[784.0, 1046.5]), ("SystemExclamation", &[659.3, 523.3]), ("SystemHand", &[523.3, 415.3]),
    ("Notification.Default", &[1046.5, 1318.5, 1568.0]), ("DeviceConnect", &[784.0, 1174.7]), ("DeviceDisconnect", &[1174.7, 784.0])];
const MORE_SOUNDS: [(&str, &[f32]); 9] = [("SystemNotification", &[784.0, 987.8]), ("SystemQuestion", &[659.3, 880.0]), ("WindowsUAC", &[587.3, 880.0]), ("MailBeep", &[987.8, 1318.5]), ("LowBatteryAlarm", &[587.3, 440.0]), ("CriticalBatteryAlarm", &[440.0, 349.2]),
    ("Notification.Mail", &[987.8, 1318.5]), ("Notification.IM", &[1174.7, 1568.0]), ("Notification.Reminder", &[880.0, 1174.7, 1568.0])];

pub(crate) fn dir() -> PathBuf { let d = util::data_dir().join("looks"); let _ = std::fs::create_dir_all(&d); d }
pub(crate) fn cfg_file() -> PathBuf { util::data_file("looks.json") }
fn old_file() -> PathBuf { util::data_file("looks-before.json") }
pub(crate) fn read(p: &Path) -> Value { std::fs::read(p).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_else(|| json!({})) }
pub(crate) fn write(p: &Path, v: &Value) -> Result<(), String> { util::write_atomic(p, v.to_string().as_bytes()).map_err(|e| e.to_string()) }
pub(crate) fn word(x: &str) -> bool { !x.is_empty() && x.len() <= 24 && x.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-') }
static ONE: Mutex<()> = Mutex::new(());

/* ---------- what was there before ---------- */
fn was(root: &RegKey, key: &str, name: &str) -> Value {
    match root.open_subkey_with_flags(key, KEY_READ).and_then(|k| k.get_raw_value(name)) {
        Ok(v) => json!({ "k": key, "n": name, "t": v.vtype.clone() as u32, "b": B64.encode(&v.bytes[..]) }),
        Err(_) => json!({ "k": key, "n": name }),
    }
}
/// keep the values of a part the first time it is changed (a second look on top of the first must not overwrite them)
fn keep(old: &mut Value, part: &str, list: &[(String, String)], more: impl FnOnce() -> Value) -> Result<(), String> {
    if old[part].is_object() { return Ok(()); }
    let cu = RegKey::predef(HKEY_CURRENT_USER);
    old[part] = json!({ "regs": list.iter().map(|(k, n)| was(&cu, k, n)).collect::<Vec<_>>(), "more": more() });
    write(&old["file"].as_str().map(PathBuf::from).unwrap_or_else(old_file), old)
}
fn vtype(t: u64) -> RegType { match t { 1 => REG_SZ, 2 => REG_EXPAND_SZ, 3 => REG_BINARY, 4 => REG_DWORD, 7 => REG_MULTI_SZ, 11 => REG_QWORD, _ => REG_NONE } }
fn put_back(regs: &Value) {
    let cu = RegKey::predef(HKEY_CURRENT_USER);
    for r in regs.as_array().into_iter().flatten() {
        let (Some(k), Some(n)) = (r["k"].as_str(), r["n"].as_str()) else { continue };
        match r["b"].as_str().and_then(|b| B64.decode(b).ok()) {
            Some(b) => if let Ok((k, _)) = cu.create_subkey(k) { let _ = k.set_raw_value(n, &RegValue { bytes: b.into(), vtype: vtype(r["t"].as_u64().unwrap_or(1)) }); },
            None => if let Ok(k) = cu.open_subkey_with_flags(k, KEY_SET_VALUE) { let _ = k.delete_value(n); },
        }
    }
}
fn set<T: winreg::types::ToRegValue>(key: &str, name: &str, v: T) -> Result<(), String> {
    RegKey::predef(HKEY_CURRENT_USER).create_subkey(key).and_then(|(k, _)| k.set_value(name, &v)).map_err(|e| format!("Windows didn’t let the book change this setting ({e})"))
}
/// tell the running programs: new colours, pointers, icons
fn tell(what: &str) {
    use windows::Win32::UI::Shell::{SHChangeNotify, SHCNE_ASSOCCHANGED, SHCNF_IDLIST};
    unsafe {
        match what {
            "colors" => for s in ["ImmersiveColorSet", "WindowsThemeElement"] {
                let w = HSTRING::from(s);
                let _ = SendMessageTimeoutW(HWND_BROADCAST, WM_SETTINGCHANGE, WPARAM(0), LPARAM(w.as_ptr() as isize), SMTO_ABORTIFHUNG, 300, None);
            },
            "cursors" => { let _ = SystemParametersInfoW(SPI_SETCURSORS, 0, None, SPIF_SENDCHANGE); }
            "icons" => SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None),
            _ => {}
        }
    }
}

/* ---------- files ---------- */
type Pic = (u32, Vec<u8>, image::RgbaImage);
fn pngs(list: &[String]) -> Result<Vec<Pic>, String> {
    let mut out = vec![];
    for p in list.iter().take(8) {
        let b = B64.decode(p).map_err(|_| "Not a picture")?;
        if b.len() > 4 << 20 { return Err("Picture too big".into()); }
        let i = image::load_from_memory_with_format(&b, image::ImageFormat::Png).map_err(|_| "Not a picture")?.to_rgba8();
        if i.width() != i.height() || i.width() > 256 || i.width() < 8 { return Err("Wrong size".into()); }
        out.push((i.width(), b, i));
    }
    if out.is_empty() { return Err("No pictures".into()); }
    Ok(out)
}
/// one size inside an .ico / .cur: a plain picture, the form every program can read
fn bmp(i: &image::RgbaImage) -> Vec<u8> {
    let (w, h) = i.dimensions();
    let mut v = vec![];
    v.extend(40u32.to_le_bytes()); v.extend((w as i32).to_le_bytes()); v.extend((h as i32 * 2).to_le_bytes());
    v.extend(1u16.to_le_bytes()); v.extend(32u16.to_le_bytes()); v.extend([0u8; 24]);
    for y in (0..h).rev() { for x in 0..w { let p = i.get_pixel(x, y).0; v.extend([p[2], p[1], p[0], p[3]]); } }
    let row = w.div_ceil(32) * 4;
    for y in (0..h).rev() {
        let mut m = vec![0u8; row as usize];
        for x in 0..w { if i.get_pixel(x, y).0[3] < 8 { m[(x / 8) as usize] |= 0x80 >> (x % 8); } }
        v.extend(m);
    }
    v
}
/// an .ico (hot = None) or .cur with all the sizes in it
fn ico(list: &[Pic], hot: Option<(f32, f32)>) -> Vec<u8> {
    let mut head = vec![0u8, 0, if hot.is_some() { 2 } else { 1 }, 0];
    head.extend((list.len() as u16).to_le_bytes());
    let mut at = 6 + 16 * list.len();
    let mut body = vec![];
    for (s, png, img) in list {
        let d = if *s >= 256 && hot.is_none() { png.clone() } else { bmp(img) };
        let (a, b) = match hot { Some((x, y)) => ((x * *s as f32) as u16, (y * *s as f32) as u16), None => (1, 32) };
        let side = if *s >= 256 { 0 } else { *s as u8 };
        head.extend([side, side, 0, 0]);
        head.extend(a.to_le_bytes()); head.extend(b.to_le_bytes());
        head.extend((d.len() as u32).to_le_bytes()); head.extend((at as u32).to_le_bytes());
        at += d.len(); body.extend(d);
    }
    head.extend(body);
    head
}
/// a soft bell, as a small .wav; page: a page turns first
fn chime(notes: &[f32], page: bool) -> Vec<u8> {
    const R: f32 = 44100.0;
    let n = (R * (0.16 * (notes.len() - 1) as f32 + 0.9)) as usize;
    let mut pcm: Vec<u8> = Vec::with_capacity(n * 2);
    let (mut seed, mut lo, mut hi) = (0x2545_F491u32, 0.0f32, 0.0f32);
    let wait = if page { 0.17 } else { 0.0 };
    let n = n + (R * wait) as usize;
    for i in 0..n {
        let t = i as f32 / R;
        let mut v = 0.0;
        for (k, f) in notes.iter().enumerate() {
            let u = t - wait - 0.16 * k as f32;
            if u <= 0.0 { continue; }
            let a = (u * 400.0).min(1.0);
            for (m, g, d) in [(1.0, 1.0, 5.0), (2.0, 0.35, 8.0), (3.01, 0.16, 12.0)] { v += a * g * (-d * u).exp() * (std::f32::consts::TAU * f * m * u).sin(); }
        }
        if page && t < 0.3 {                                               // paper: noise that swells, gets brighter and lands
            seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5;
            let x = seed as f32 / u32::MAX as f32 * 2.0 - 1.0;
            lo += (0.10 + t) * (x - lo); hi += 0.05 * (lo - hi);
            let env = (t / 0.3 * std::f32::consts::PI).sin().powi(2) * (1.0 + 0.5 * (t * 190.0).sin());
            v += (lo - hi) * env * 2.2;
        }
        let fade = ((n - i) as f32 / (R * 0.05)).min(1.0);
        pcm.extend((((v * 0.13 * fade).clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes());
    }
    let mut w = b"RIFF".to_vec();
    w.extend((36 + pcm.len() as u32).to_le_bytes()); w.extend(b"WAVEfmt "); w.extend(16u32.to_le_bytes());
    w.extend(1u16.to_le_bytes()); w.extend(1u16.to_le_bytes()); w.extend(44100u32.to_le_bytes()); w.extend(88200u32.to_le_bytes()); w.extend(2u16.to_le_bytes()); w.extend(16u16.to_le_bytes());
    w.extend(b"data"); w.extend((pcm.len() as u32).to_le_bytes()); w.extend(pcm);
    w
}
pub(crate) fn own(set: &str, file: &str) -> Result<String, String> {
    let p = dir().join(set).join(file);
    if p.is_file() { Ok(p.display().to_string()) } else { Err(format!("{file} wasn’t made. Try again")) }
}

/// the pictures of a set, as the page drew them: icons, pointers (with the point that clicks), the wallpaper and the frames
#[tauri::command]
pub async fn looks_put(set: String, kind: String, name: String, pics: Vec<String>, hot: Option<(f32, f32)>) -> Result<bool, String> {
    if !word(&set) || !word(&name) { return Err("Wrong name".into()); }
    tauri::async_runtime::spawn_blocking(move || {
        let d = dir().join(&set);
        std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
        let (f, b) = match kind.as_str() {
            "icon" => (format!("{name}.ico"), ico(&pngs(&pics)?, None)),
            "cursor" => (format!("{name}.cur"), ico(&pngs(&pics)?, Some(hot.filter(|h| (0.0..1.0).contains(&h.0) && (0.0..1.0).contains(&h.1)).unwrap_or((0.0, 0.0))))),
            "picture" => {
                let b = B64.decode(pics.first().ok_or("No picture")?).map_err(|_| "Not a picture")?;
                let end = if b.starts_with(b"\x89PNG") { "png" } else if b.starts_with(&[0xFF, 0xD8, 0xFF]) { "jpg" } else { return Err("Not a picture".into()) };
                (format!("{name}.{end}"), b)
            }
            _ => return Err("Wrong kind".into()),
        };
        util::write_atomic(&d.join(f), &b).map_err(|e| e.to_string())?;
        Ok(true)
    }).await.map_err(|e| e.to_string())?
}

/* ---------- all of Windows in the book's theme, in desktop mode (wear.js draws it, dress.rs asks for it) ---------- */
// its own list of what was there before (also a look you put on yourself), so app mode gives back exactly that
fn desk_file() -> PathBuf { util::data_file("desk-before.json") }
pub(crate) const WEAR: [&str; 5] = ["colors", "wallpaper", "cursors", "icons", "sounds"];
/// c: palette (8 colours, light to dark, as Windows keeps them) and light (a light theme)
pub(crate) fn wear(c: &Value, look: &str, parts: &[String]) -> Result<Value, String> {
    if !word(look) { return Err("Wrong name".into()); }
    let want = |p: &str| parts.iter().any(|x| x == p);
    let _g = ONE.lock().map_err(|_| "Busy")?;
    let mut old = read(&desk_file());
    old["file"] = json!(desk_file());
    let mut m = Map::new();
    for p in WEAR {
        if !want(p) { if old[p].is_object() { undo_part(p, &old[p])?; if let Some(o) = old.as_object_mut() { o.remove(p); } write(&desk_file(), &old)?; } continue; }
        let r = match p {
            "colors" => {
                let light = c["light"] == json!(true);
                let glass = RegKey::predef(HKEY_CURRENT_USER).open_subkey(PERS).and_then(|k| k.get_value::<u32, _>("EnableTransparency")).unwrap_or(1) != 0;
                colors(&mut old, &json!({ "palette": c["palette"], "dark": !light, "bar": !light, "titles": true, "glass": glass }))      // Windows colours Start only in its dark mode
            }
            "wallpaper" => wallpaper(&mut old, look), "cursors" => cursors(&mut old, look), "icons" => icons(&mut old, look), "sounds" => sounds(&mut old, look), _ => continue,
        };
        m.insert(p.into(), match r { Ok(()) => json!(true), Err(e) => json!(e) });
    }
    crate::frames::desk(want("frame").then(|| look.to_string()));
    Ok(Value::Object(m))
}
/// Windows exactly as it was; does nothing when the book never changed it
pub(crate) fn undress() {
    crate::frames::desk(None);
    let Ok(_g) = ONE.lock() else { return };
    let f = util::data_file("start-before.json");                          // 0.9.4 kept only the colours, in a file of this name
    if f.exists() { put_back(&read(&f)["regs"]); let _ = std::fs::remove_file(f); tell("colors"); }
    let f = desk_file();
    if !f.exists() { return; }
    let mut old = read(&f);
    for p in WEAR {
        if !old[p].is_object() { continue; }
        if undo_part(p, &old[p]).is_ok() { if let Some(o) = old.as_object_mut() { o.remove(p); } let _ = write(&f, &old); }
    }
    if !WEAR.iter().any(|p| old[*p].is_object()) { let _ = std::fs::remove_file(f); }
}
/// is this theme drawn already? The pictures of other themes go, so they don't pile up
#[tauri::command]
pub async fn desk_drawn(set: String) -> Result<bool, String> {
    if !word(&set) || !set.starts_with("book-") { return Err("Wrong name".into()); }
    let worn = read(&desk_file())["icons"].is_object();
    if !worn { for e in std::fs::read_dir(dir()).into_iter().flatten().flatten() { let n = e.file_name().to_string_lossy().to_string(); if n.starts_with("book-") && n != set && word(&n) { let _ = std::fs::remove_dir_all(e.path()); } } }
    Ok(dir().join(&set).join("done.png").is_file())
}

/* ---------- putting it on ---------- */
fn rgb(x: &str) -> Option<[u8; 3]> {
    let h = x.strip_prefix('#').filter(|h| h.len() == 6)?;
    let n = u32::from_str_radix(h, 16).ok()?;
    Some([(n >> 16) as u8, (n >> 8) as u8, n as u8])
}
fn abgr(c: [u8; 3]) -> u32 { 0xFF00_0000 | (c[2] as u32) << 16 | (c[1] as u32) << 8 | c[0] as u32 }
fn s(x: &str) -> String { x.to_string() }

fn colors(old: &mut Value, c: &Value) -> Result<(), String> {
    let pal: Vec<[u8; 3]> = c["palette"].as_array().into_iter().flatten().filter_map(|x| rgb(x.as_str()?)).collect();
    if pal.len() != 8 { return Err("Wrong colours".into()); }
    let l: Vec<(String, String)> = [(PERS, "AppsUseLightTheme"), (PERS, "SystemUsesLightTheme"), (PERS, "EnableTransparency"), (PERS, "ColorPrevalence"), (DWM, "AccentColor"), (DWM, "AccentColorInactive"),
        (DWM, "ColorizationColor"), (DWM, "ColorizationAfterglow"), (DWM, "ColorPrevalence"), (ACCENT, "AccentPalette"), (ACCENT, "StartColorMenu"), (ACCENT, "AccentColorMenu"), (DESK, "AutoColorization")]
        .iter().map(|(a, b)| (s(a), s(b))).collect();
    keep(old, "colors", &l, || Value::Null)?;
    let a = pal[3];
    let argb = 0xC400_0000 | (a[0] as u32) << 16 | (a[1] as u32) << 8 | a[2] as u32;
    let bytes: Vec<u8> = pal.iter().enumerate().flat_map(|(i, p)| [p[0], p[1], p[2], if i == 7 { 0 } else { 255 }]).collect();
    RegKey::predef(HKEY_CURRENT_USER).create_subkey(ACCENT).and_then(|(k, _)| k.set_raw_value("AccentPalette", &RegValue { bytes: bytes.into(), vtype: REG_BINARY })).map_err(|e| e.to_string())?;
    set(ACCENT, "AccentColorMenu", abgr(a))?;
    set(ACCENT, "StartColorMenu", abgr(pal[4]))?;
    set(DWM, "AccentColor", abgr(a))?;
    set(DWM, "AccentColorInactive", abgr(pal[1]))?;
    set(DWM, "ColorizationColor", argb)?;
    set(DWM, "ColorizationAfterglow", argb)?;
    set(DESK, "AutoColorization", 0u32)?;
    let on = |k: &str| u32::from(c[k] == json!(true));
    set(DWM, "ColorPrevalence", on("titles"))?;
    set(PERS, "AppsUseLightTheme", 1 - on("dark"))?;
    // the accent colour on the taskbar and in Start: Windows only does that in its dark mode
    set(PERS, "SystemUsesLightTheme", if on("bar") == 1 { 0 } else { 1 - on("dark") })?;
    set(PERS, "ColorPrevalence", on("bar"))?;
    set(PERS, "EnableTransparency", on("glass"))?;
    tell("colors");
    Ok(())
}

/// every screen's own picture, through Windows' own interface for it
fn with_wall<T>(f: impl FnOnce(&windows::Win32::UI::Shell::IDesktopWallpaper) -> windows::core::Result<T>) -> Result<T, String> {
    use windows::Win32::System::Com::*;
    use windows::Win32::UI::Shell::{DesktopWallpaper, IDesktopWallpaper};
    unsafe {
        let init = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
        let r = CoCreateInstance::<_, IDesktopWallpaper>(&DesktopWallpaper, None, CLSCTX_ALL).and_then(|w| f(&w));
        if init { CoUninitialize(); }
        r.map_err(|e| e.message().to_string())
    }
}
fn take(p: windows::core::PWSTR) -> String {
    unsafe { let s = p.to_string().unwrap_or_default(); windows::Win32::System::Com::CoTaskMemFree(Some(p.0 as *const _)); s }
}
/// 0 a picture, 1 a colour, 2 a slideshow, 3 Windows spotlight
fn wall_kind() -> u32 { RegKey::predef(HKEY_CURRENT_USER).open_subkey(WALLS).and_then(|k| k.get_value("BackgroundType")).unwrap_or(0) }
fn wall_now() -> Value {
    with_wall(|w| unsafe {
        let mut l = vec![];
        for i in 0..w.GetMonitorDevicePathCount()?.min(16) {
            let Ok(m) = w.GetMonitorDevicePathAt(i).map(take) else { continue };
            if w.GetMonitorRECT(&HSTRING::from(&m)).is_err() { continue; }                       // a screen that is not connected now
            l.push(json!({ "m": m, "p": w.GetWallpaper(&HSTRING::from(&m)).map(take).unwrap_or_default() }));
        }
        Ok(json!({ "screens": l, "pos": w.GetPosition().map(|p| p.0).unwrap_or(4), "kind": wall_kind(), "slides": if wall_kind() == 2 { slides(w) } else { Value::Null } }))
    }).unwrap_or(Value::Null)
}
/// a slideshow: its folder (or pictures), how long each stays and whether they are mixed
fn slides(w: &windows::Win32::UI::Shell::IDesktopWallpaper) -> Value {
    use windows::Win32::UI::Shell::*;
    unsafe {
        let Ok(a) = w.GetSlideshow() else { return Value::Null };
        let l: Vec<String> = (0..a.GetCount().unwrap_or(0).min(500)).filter_map(|i| a.GetItemAt(i).ok()?.GetDisplayName(SIGDN_DESKTOPABSOLUTEPARSING).ok().map(take)).filter(|p| !p.is_empty()).collect();
        let (mut o, mut t) = (DESKTOP_SLIDESHOW_OPTIONS::default(), 0u32);
        let _ = w.GetSlideshowOptions(&mut o, &mut t);
        if l.is_empty() { Value::Null } else { json!({ "list": l, "mix": o.0, "ms": t }) }
    }
}
fn slides_back(w: &windows::Win32::UI::Shell::IDesktopWallpaper, s: &Value) -> windows::core::Result<()> {
    use windows::Win32::UI::Shell::*;
    unsafe {
        let ids: Vec<_> = s["list"].as_array().into_iter().flatten().filter_map(|p| { let mut i = std::ptr::null_mut(); SHParseDisplayName(&HSTRING::from(p.as_str()?), None, &mut i, 0, None).ok()?; Some(i) }).collect();
        if ids.is_empty() { return Ok(()); }
        let c: Vec<_> = ids.iter().map(|i| *i as *const _).collect();
        let r = SHCreateShellItemArrayFromIDLists(&c).and_then(|a| w.SetSlideshow(&a));
        for i in ids { windows::Win32::System::Com::CoTaskMemFree(Some(i as *const _)); }
        r?;
        if let Some(ms) = s["ms"].as_u64().filter(|m| *m > 0) { w.SetSlideshowOptions(DESKTOP_SLIDESHOW_OPTIONS(s["mix"].as_i64().unwrap_or(0) as i32), ms as u32)?; }
        Ok(())
    }
}
fn wallpaper(old: &mut Value, look: &str) -> Result<(), String> {
    let p = own(look, "wallpaper.jpg")?;
    // desktop mode changes it by itself, so only what the book can bring back later: pictures, colours and slideshows
    if look.starts_with("book-") && !old["wallpaper"].is_object() {
        let now = wall_now();
        if now.is_null() || wall_kind() > 2 || wall_kind() == 2 && now["slides"].is_null() { return Err("Your wallpaper changes by itself, so the book left it alone".into()); }
    }
    keep(old, "wallpaper", &(0..5).map(|i| (s(WALLS), format!("BackgroundHistoryPath{i}"))).collect::<Vec<_>>(), wall_now)?;   // the recent pictures in Windows' Settings too
    with_wall(|w| unsafe { w.SetPosition(windows::Win32::UI::Shell::DWPOS_FILL)?; w.SetWallpaper(PCWSTR::null(), &HSTRING::from(p)) })
}
fn cursors(old: &mut Value, look: &str) -> Result<(), String> {
    let files: Vec<(String, String)> = CURSORS.iter().map(|(f, n)| own(look, &format!("{f}.cur")).map(|p| (s(n), p))).collect::<Result<_, _>>()?;
    let mut l: Vec<(String, String)> = files.iter().map(|(n, _)| (s(CURS), n.clone())).collect();
    l.push((s(CURS), String::new())); l.push((s(CURS), s("Scheme Source")));
    keep(old, "cursors", &l, || Value::Null)?;
    for (n, p) in files { set(CURS, &n, p)?; }
    set(CURS, "", s("The Windows Book"))?;
    set(CURS, "Scheme Source", 0u32)?;
    tell("cursors");
    Ok(())
}
/// Downloads, Documents and the other folders Windows knows: each can have an icon of its own (desktop.ini, Windows' own way).
/// Not the ones inside OneDrive: it would send the icon on to your other PCs
fn known() -> Vec<(&'static str, PathBuf)> {
    let cloud = crate::onedrive::root();
    [("downloads", dirs::download_dir()), ("documents", dirs::document_dir()), ("pictures", dirs::picture_dir()), ("music", dirs::audio_dir()), ("videos", dirs::video_dir()), ("desktop", dirs::desktop_dir())].into_iter()
        .filter_map(|(n, p)| p.map(|p| (n, p))).filter(|(_, p)| p.is_dir() && !cloud.as_ref().is_some_and(|c| p.starts_with(c))).collect()
}
fn attrs(p: &Path) -> u32 { unsafe { windows::Win32::Storage::FileSystem::GetFileAttributesW(&HSTRING::from(p)) } }
fn set_attrs(p: &Path, a: u32) {
    use windows::Win32::Storage::FileSystem::{SetFileAttributesW, FILE_FLAGS_AND_ATTRIBUTES};
    unsafe { let _ = SetFileAttributesW(&HSTRING::from(p), FILE_FLAGS_AND_ATTRIBUTES(a)); }
}
fn folder_icon(d: &Path, icon: &str) -> Result<(), String> {
    use windows::Win32::UI::Shell::*;
    let mut i: Vec<u16> = icon.encode_utf16().chain([0]).collect();
    let mut c = SHFOLDERCUSTOMSETTINGS { dwSize: std::mem::size_of::<SHFOLDERCUSTOMSETTINGS>() as u32, dwMask: FCSM_ICONFILE, pszIconFile: windows::core::PWSTR(i.as_mut_ptr()), ..Default::default() };
    unsafe { SHGetSetFolderCustomSettings(&mut c, &HSTRING::from(d), FCS_FORCEWRITE) }.map_err(|e| e.message().to_string())
}
fn icons(old: &mut Value, look: &str) -> Result<(), String> {
    let files: Vec<(String, &str, String)> = ICONS.iter().map(|(f, id, n)| own(look, &format!("{f}.ico")).map(|p| (format!(r"{CLSID}\{id}\DefaultIcon"), *n, format!("{p},0")))).collect::<Result<_, _>>()?;
    let mut files = files;
    if let Ok(p) = own(look, "drive.ico") {
        for d in crate::pcgames::drives() { if let Some(c) = d.display().to_string().chars().next() { files.push((format!(r"{DRIVES}\{c}\DefaultIcon"), "", p.clone())); } }
    }
    let l: Vec<(String, String)> = files.iter().map(|(k, n, _)| (k.clone(), s(n))).collect();
    keep(old, "icons", &l, || json!(known().iter().map(|(_, p)| {
        let i = p.join("desktop.ini");
        json!({ "dir": p, "attr": attrs(p), "ini": std::fs::read(&i).ok().map(|b| B64.encode(b)), "iattr": attrs(&i) })
    }).collect::<Vec<_>>()))?;
    for (k, n, v) in files { set(&k, n, v)?; }
    for (n, p) in known() { if let Ok(i) = own(look, &format!("{n}.ico")) { let _ = folder_icon(&p, &i); } }
    tell("icons");
    Ok(())
}
/// look: a book theme gets a page that turns before the bell, and sounds for more of what Windows says
fn sounds(old: &mut Value, look: &str) -> Result<(), String> {
    let book = look.starts_with("book-");
    let list: Vec<(&str, &[f32])> = SOUNDS.iter().chain(MORE_SOUNDS.iter().filter(|_| book)).copied().collect();
    let l: Vec<(String, String)> = list.iter().map(|(e, _)| (format!(r"{SND}\{e}\.Current"), String::new())).collect();
    keep(old, "sounds", &l, || Value::Null)?;
    for (e, n) in list {
        let p = dir().join(format!("{}-{}.wav", if book { "page" } else { "chime" }, e.trim_matches('.').replace('.', "-").to_lowercase()));
        util::write_atomic(&p, &chime(n, book)).map_err(|e| e.to_string())?;
        set(&format!(r"{SND}\{e}\.Current"), "", p.display().to_string())?;
    }
    Ok(())
}
/// every folder's icon: one setting for the whole PC, so Windows asks for admin rights. Explorer has to start again to show it
async fn folders(icon: Option<(String, String)>, before: Value) -> Result<(), String> {
    let script = match icon {
        Some((a, b)) => format!(r#"{}$k = 'HKLM:\{SHELL_ICONS}'; if (-not (Test-Path $k)) {{ New-Item -Path $k -Force | Out-Null }}
New-ItemProperty -Path $k -Name '3' -Value $A.a -PropertyType String -Force -ErrorAction Stop | Out-Null
New-ItemProperty -Path $k -Name '4' -Value $A.b -PropertyType String -Force -ErrorAction Stop | Out-Null"#, crate::ps::arg(json!({ "a": a, "b": b }))),
        None => format!(r#"{}$k = 'HKLM:\{SHELL_ICONS}'
foreach ($n in '3', '4') {{ $v = $A.$n; if ($v) {{ New-ItemProperty -Path $k -Name $n -Value $v -PropertyType String -Force -ErrorAction Stop | Out-Null }} else {{ Remove-ItemProperty -Path $k -Name $n -ErrorAction SilentlyContinue }} }}"#, crate::ps::arg(before)),
    };
    crate::ps::run_ps(&format!("{script}\n@{{ ok = $true }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'"), true).await.map(|_| ()).map_err(|e| crate::ps::explain(&e))
}
async fn folders_on(look: &str) -> Result<(), String> {
    let (a, b) = (own(look, "folder.ico")?, own(look, "folderopen.ico")?);
    let mut old = read(&old_file());
    if !old["folders"].is_object() {
        let v = {
            let lm = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey_with_flags(SHELL_ICONS, KEY_READ | KEY_WOW64_64KEY).ok();
            let v = |n: &str| lm.as_ref().and_then(|k| k.get_value::<String, _>(n).ok());
            json!({ "more": { "3": v("3"), "4": v("4") } })
        };
        old["folders"] = v;
        write(&old_file(), &old)?;
    }
    folders(Some((a, b)), Value::Null).await
}

/// put parts of a set on Windows. Each part says for itself whether it worked
#[tauri::command]
pub async fn looks_apply(set: String, parts: Vec<String>, colours: Value) -> Result<Value, String> {
    if !word(&set) { return Err("Wrong name".into()); }
    let (p2, look) = (parts.clone(), set.clone());
    let _ = tauri::async_runtime::spawn_blocking(undress).await;           // first what was there before desktop mode
    let mut out = tauri::async_runtime::spawn_blocking(move || {
        let _g = ONE.lock().map_err(|_| "Busy")?;
        let mut old = read(&old_file());
        let mut m = Map::new();
        for p in PARTS.iter().filter(|p| p2.iter().any(|x| x == *p)) {
            let r = match *p {
                "colors" => colors(&mut old, &colours), "wallpaper" => wallpaper(&mut old, &look), "cursors" => cursors(&mut old, &look),
                "icons" => icons(&mut old, &look), "sounds" => sounds(&mut old, ""), _ => continue,
            };
            m.insert(p.to_string(), match r { Ok(()) => json!(true), Err(e) => json!(e) });
        }
        Ok::<_, String>(m)
    }).await.map_err(|e| e.to_string())??;
    if parts.iter().any(|p| p == "folders") { out.insert("folders".into(), match folders_on(&set).await { Ok(()) => json!(true), Err(e) => json!(e) }); }
    let mut c = read(&cfg_file());
    for (p, r) in &out { if *r == json!(true) { c["on"][p] = json!(set); } }
    write(&cfg_file(), &c)?;
    Ok(Value::Object(out))
}

/// put parts back as they were before the book changed them
#[tauri::command]
pub async fn looks_undo(parts: Vec<String>) -> Result<Value, String> {
    let mut out = Map::new();
    let _ = tauri::async_runtime::spawn_blocking(undress).await;
    let mut old = read(&old_file());
    for p in PARTS.iter().filter(|p| parts.iter().any(|x| x == *p)) {
        let o = old[*p].clone();
        if !o.is_object() { continue; }
        let r: Result<(), String> = if *p == "folders" { folders(None, o["more"].clone()).await } else {
            tauri::async_runtime::spawn_blocking(move || undo_part(p, &o)).await.map_err(|e| e.to_string())?
        };
        if r.is_ok() {
            if let Some(m) = old.as_object_mut() { m.remove(*p); }
            write(&old_file(), &old)?;
            let mut c = read(&cfg_file());
            if let Some(m) = c["on"].as_object_mut() { m.remove(*p); }
            write(&cfg_file(), &c)?;
        }
        out.insert(p.to_string(), match r { Ok(()) => json!(true), Err(e) => json!(e) });
    }
    Ok(Value::Object(out))
}
fn undo_part(p: &str, o: &Value) -> Result<(), String> {
    use windows::Win32::UI::Shell::*;
    put_back(&o["regs"]);
    if p == "wallpaper" {
        with_wall(|w| unsafe {
            w.SetPosition(DESKTOP_WALLPAPER_POSITION(o["more"]["pos"].as_i64().unwrap_or(4) as i32))?;
            for m in o["more"]["screens"].as_array().into_iter().flatten() {
                let (Some(id), Some(f)) = (m["m"].as_str(), m["p"].as_str()) else { continue };
                if f.is_empty() || Path::new(f).is_file() { let _ = w.SetWallpaper(&HSTRING::from(id), &HSTRING::from(f)); }
            }
            if o["more"]["slides"].is_object() { slides_back(w, &o["more"]["slides"])?; }
            Ok(())
        })?;
        put_back(&o["regs"]);
    }
    if p == "icons" {
        for d in o["more"].as_array().into_iter().flatten() {
            let Some(dir) = d["dir"].as_str().map(PathBuf::from).filter(|d| d.is_dir()) else { continue };
            let ini = dir.join("desktop.ini");
            if ini.exists() { set_attrs(&ini, 0x80); }
            match d["ini"].as_str().and_then(|b| B64.decode(b).ok()) {
                Some(b) => { std::fs::write(&ini, b).map_err(|e| e.to_string())?; set_attrs(&ini, d["iattr"].as_u64().unwrap_or(6) as u32); }
                None => { let _ = std::fs::remove_file(&ini); }
            }
            if let Some(a) = d["attr"].as_u64().filter(|a| *a != u32::MAX as u64) { set_attrs(&dir, a as u32); }
            let w = HSTRING::from(dir.as_path());
            unsafe { SHChangeNotify(SHCNE_UPDATEDIR, SHCNF_PATHW, Some(w.as_ptr() as *const _), None); }
        }
    }
    tell(p);
    Ok(())
}

#[tauri::command]
pub async fn looks_state() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        let (c, old) = (read(&cfg_file()), read(&old_file()));
        let light = RegKey::predef(HKEY_CURRENT_USER).open_subkey(PERS).and_then(|k| k.get_value::<u32, _>("AppsUseLightTheme")).ok() != Some(0);
        let (w, h) = crate::frames::biggest();
        json!({ "on": c["on"], "frame": c["frame"], "can": PARTS.iter().filter(|p| old[**p].is_object()).collect::<Vec<_>>(), "wall": old["wallpaper"]["more"]["kind"], "w": w, "h": h, "light": light, "kind": wall_kind() })
    }).await.unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    fn dot(n: u32) -> Pic {
        let mut i = image::RgbaImage::new(n, n);
        for p in i.pixels_mut() { *p = image::Rgba([255, 120, 180, 255]); }
        let mut b = std::io::Cursor::new(vec![]);
        i.write_to(&mut b, image::ImageFormat::Png).unwrap();
        (n, b.into_inner(), i)
    }
    /// Windows itself must be able to open what is written
    #[test]
    fn windows_reads_the_files() {
        let d = std::env::temp_dir().join("twb-looks-test"); std::fs::create_dir_all(&d).unwrap();
        let (a, b) = (d.join("a.ico"), d.join("a.cur"));
        std::fs::write(&a, ico(&[dot(16), dot(48), dot(256)], None)).unwrap();
        std::fs::write(&b, ico(&[dot(32), dot(64)], Some((0.25, 0.5)))).unwrap();
        unsafe {
            for s in [16, 48, 256] { assert!(LoadImageW(None, &HSTRING::from(a.as_path()), IMAGE_ICON, s, s, LR_LOADFROMFILE).is_ok(), "{s}"); }
            let c = LoadImageW(None, &HSTRING::from(b.as_path()), IMAGE_CURSOR, 32, 32, LR_LOADFROMFILE).unwrap();
            let mut i = ICONINFO::default();
            GetIconInfo(HICON(c.0), &mut i).unwrap();
            assert_eq!((i.xHotspot, i.yHotspot), (8, 16));
        }
        let w = chime(&[880.0, 1046.5], false);
        assert_eq!(&w[..4], b"RIFF"); assert!(w[44..].iter().any(|x| *x > 100));
        assert!(chime(&[880.0], true).len() > chime(&[880.0], false).len());
        let _ = std::fs::remove_dir_all(&d);
    }
    #[test]
    fn values_come_back() {
        let k = r"Software\TheWindowsBookTest\Looks";
        let cu = RegKey::predef(HKEY_CURRENT_USER);
        let (r, _) = cu.create_subkey(k).unwrap();
        r.set_value("a", &7u32).unwrap(); r.set_value("", &"own").unwrap(); let _ = r.delete_value("b");
        let old: Vec<Value> = ["a", "", "b"].iter().map(|n| was(&cu, k, n)).collect();
        set(k, "a", 9u32).unwrap(); set(k, "", "x".to_string()).unwrap(); set(k, "b", 1u32).unwrap();
        put_back(&json!(old));
        assert_eq!(r.get_value::<u32, _>("a").unwrap(), 7);
        assert_eq!(r.get_value::<String, _>("").unwrap(), "own");
        assert!(r.get_value::<u32, _>("b").is_err());
        let _ = cu.delete_subkey_all(r"Software\TheWindowsBookTest");
    }
    /// live: this PC's slideshow is read and set again as it is
    #[test]
    #[ignore]
    fn live_slides() {
        let a = wall_now();
        println!("kind {} slides {}", a["kind"], a["slides"]["list"].as_array().map(|l| l.len()).unwrap_or(0));
        if a["slides"].is_object() { with_wall(|w| slides_back(w, &a["slides"])).unwrap(); std::thread::sleep(std::time::Duration::from_secs(2)); let b = wall_now(); assert_eq!(a["kind"], b["kind"]); assert_eq!(a["slides"], b["slides"]); assert_eq!(a["pos"], b["pos"]); }
    }
    /// a folder's icon goes on and its desktop.ini comes back as it was
    #[test]
    fn folder_icon_and_back() {
        let d = std::env::temp_dir().join("twb-looks-folder"); let _ = std::fs::remove_dir_all(&d); std::fs::create_dir_all(&d).unwrap();
        let before = attrs(&d);
        let o = json!({ "regs": [], "more": [{ "dir": d, "attr": before, "ini": null, "iattr": attrs(&d.join("desktop.ini")) }] });
        folder_icon(&d, r"C:\Windows\System32\shell32.dll").unwrap();
        assert!(std::fs::read_to_string(d.join("desktop.ini")).is_ok() || d.join("desktop.ini").exists());
        undo_part("icons", &o).unwrap();
        assert!(!d.join("desktop.ini").exists()); assert_eq!(attrs(&d), before);
        let _ = std::fs::remove_dir_all(&d);
    }
}
