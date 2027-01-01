//! Rainmeter (a tab in Software): the book writes the chosen elements as Rainmeter skins and runs Rainmeter
//! (rainmeter.net, free, GPL). Every element has a folder of its own, TheWindowsBook\w01 … w60, so
//! Rainmeter knows them all from the start and one can be switched on without reloading the others.
//! Packs (.rmskin) from VisualSkins or from a file go into Rainmeter's own Skins folder; one element of a pack can
//! be switched on alone. Their add-ons (.dll) are left out.
//! Settings: on / off, only in desktop mode or always, start with Windows, what happens while the book is open.
use crate::util;
use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;
use tauri::AppHandle;
use windows::core::{HSTRING, PCWSTR};
use windows::Win32::System::WindowsProgramming::{GetPrivateProfileSectionNamesW, GetPrivateProfileStringW, WritePrivateProfileStringW};

const ROOT: &str = "TheWindowsBook";
const SLOTS: usize = 60;
const FILE: &str = "rainmeter.json";

/// desktop mode, the book open: behind it · only the ones beside it stay in sight · always in front
const BOOK: [&str; 3] = ["behind", "beside", "all"];
static ST: Lazy<Mutex<Value>> = Lazy::new(|| {
    let mut s = json!({ "power": false, "mode": "desk", "book": "behind", "items": [] });
    if let Some(Value::Object(m)) = std::fs::read_to_string(util::data_file(FILE)).ok().and_then(|x| serde_json::from_str(&x).ok()) { for (k, v) in m { s[k] = v; } }
    if !BOOK.contains(&s["book"].as_str().unwrap_or("")) { s["book"] = json!("behind"); }   // (0.9.2 and older had other words)
    Mutex::new(s)
});
static SYNC: Mutex<()> = Mutex::new(());
fn save(s: &Value) { let _ = util::write_atomic(&util::data_file(FILE), serde_json::to_string_pretty(s).unwrap_or_default().as_bytes()); }
fn state() -> Value { ST.lock().map(|s| s.clone()).unwrap_or(Value::Null) }

/* ---------- where Rainmeter is ---------- */
struct Rm { exe: PathBuf, set: PathBuf, skins: PathBuf }
impl Rm { fn ini(&self) -> PathBuf { self.set.join("Rainmeter.ini") } fn mine(&self) -> PathBuf { self.skins.join(ROOT) } }
fn exe_path() -> Option<PathBuf> {
    use winreg::{enums::*, RegKey};
    if cfg!(debug_assertions) { if let Some(d) = std::env::var_os("TWB_RAINMETER") { return Some(PathBuf::from(d).join("Rainmeter.exe")).filter(|p| p.is_file()); } }
    let lm = RegKey::predef(HKEY_LOCAL_MACHINE);
    for k in [r"SOFTWARE\Rainmeter", r"SOFTWARE\WOW6432Node\Rainmeter"] {
        if let Ok(d) = lm.open_subkey(k).and_then(|k| k.get_value::<String, _>("")) { let p = PathBuf::from(d).join("Rainmeter.exe"); if p.is_file() { return Some(p); } }
    }
    for root in [RegKey::predef(HKEY_LOCAL_MACHINE), RegKey::predef(HKEY_CURRENT_USER)] {
        if let Ok(k) = root.open_subkey(r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Rainmeter") {
            if let Ok(d) = k.get_value::<String, _>("InstallLocation") { let p = PathBuf::from(d.trim_matches('"')).join("Rainmeter.exe"); if p.is_file() { return Some(p); } }
        }
    }
    let pf = PathBuf::from(std::env::var("ProgramFiles").unwrap_or(r"C:\Program Files".into())).join(r"Rainmeter\Rainmeter.exe");
    if pf.is_file() { return Some(pf); }
    running_pid().and_then(crate::games::proc_path).map(PathBuf::from)
}
fn find() -> Option<Rm> {
    let exe = exe_path()?;
    let dir = exe.parent()?.to_path_buf();
    let set = if dir.join("Rainmeter.ini").is_file() { dir } else { dirs::config_dir()?.join("Rainmeter") };
    let ini = set.join("Rainmeter.ini");
    let skins = prof(&ini, "Rainmeter", "SkinPath").filter(|s| !s.trim().is_empty()).map(|s| PathBuf::from(s.trim()))
        .unwrap_or_else(|| dirs::document_dir().unwrap_or_default().join("Rainmeter").join("Skins"));
    Some(Rm { exe, set, skins })
}
fn running_pid() -> Option<u32> { crate::games::list_procs().into_iter().find(|(k, _)| k.ends_with("rainmeter.exe")).and_then(|(_, v)| v.first().copied()) }
fn running() -> bool { running_pid().is_some() }

/* ---------- Rainmeter.ini (UTF-16, Windows' own reader and writer) ---------- */
fn prof(ini: &Path, sec: &str, key: &str) -> Option<String> {
    if !ini.is_file() { return None; }
    let mut b = vec![0u16; 2048];
    let n = unsafe { GetPrivateProfileStringW(&HSTRING::from(sec), &HSTRING::from(key), &HSTRING::from("\u{1}"), Some(&mut b), &HSTRING::from(ini.as_os_str())) } as usize;
    let v = String::from_utf16_lossy(&b[..n]);
    (v != "\u{1}").then_some(v)
}
fn prof_set(ini: &Path, sec: &str, key: &str, val: Option<&str>) {
    let v = val.map(HSTRING::from);
    unsafe { let _ = WritePrivateProfileStringW(&HSTRING::from(sec), &HSTRING::from(key), v.as_ref().map(|h| PCWSTR(h.as_ptr())).unwrap_or(PCWSTR::null()), &HSTRING::from(ini.as_os_str())); }
}
fn sections(ini: &Path) -> Vec<String> {
    let mut b = vec![0u16; 1 << 16];
    let n = unsafe { GetPrivateProfileSectionNamesW(Some(&mut b), &HSTRING::from(ini.as_os_str())) } as usize;
    String::from_utf16_lossy(&b[..n]).split('\0').filter(|s| !s.is_empty()).map(String::from).collect()
}
fn utf16(t: &str) -> Vec<u8> { let mut v = vec![0xFF, 0xFE]; for u in t.encode_utf16() { v.extend_from_slice(&u.to_le_bytes()); } v }

/* ---------- talking to Rainmeter ---------- */
fn bang(rm: &Rm, b: &str) {
    if b.is_empty() { return; }
    use std::os::windows::process::CommandExt;
    // Rainmeter reads its command line as it is: no quoting added
    if let Ok(mut c) = std::process::Command::new(&rm.exe).raw_arg(b).creation_flags(0x0800_0000).spawn() {
        for _ in 0..50 { if c.try_wait().ok().flatten().is_some() { return; } std::thread::sleep(Duration::from_millis(40)); }
        let _ = c.kill();
    }
}
fn cfg(id: &str) -> String { format!("{ROOT}\\{id}") }
fn q(s: &str) -> String { format!("\"{}\"", s.replace('"', "")) }
/// a first Rainmeter.ini, so Rainmeter does not start with its own example skins
fn prepare(rm: &Rm) -> Result<bool, String> {
    let ini = rm.ini();
    if !ini.is_file() {
        std::fs::create_dir_all(&rm.set).map_err(|e| e.to_string())?;
        let mut t = String::from("[Rainmeter]\r\n");
        if !rm.set.starts_with(rm.exe.parent().unwrap_or(Path::new("?"))) { t += &format!("SkinPath={}\\\r\n", rm.skins.display()); }
        std::fs::write(&ini, utf16(&t)).map_err(|e| format!("Rainmeter’s settings could not be written: {e}"))?;
    }
    let mut new = false;
    for i in 1..=SLOTS {
        let id = format!("w{i:02}");
        let f = rm.mine().join(&id).join(format!("{id}.ini"));
        if !f.is_file() {
            std::fs::create_dir_all(f.parent().unwrap_or(&rm.skins)).map_err(|e| format!("Rainmeter’s Skins folder could not be written: {e}"))?;
            std::fs::write(&f, utf16("[Rainmeter]\r\nUpdate=-1\r\n[Empty]\r\nMeter=Image\r\nW=1\r\nH=1\r\n")).map_err(|e| e.to_string())?;
            new = true;
        }
    }
    Ok(new)
}
const WKEYS: &[(&str, &str, i64, i64)] = &[("z", "AlwaysOnTop", -2, 2), ("lock", "Draggable", 0, 1), ("click", "ClickThrough", 0, 1), ("snap", "SnapEdges", 0, 1), ("keep", "KeepOnScreen", 0, 1), ("hover", "OnHover", 0, 3), ("fade", "FadeDuration", 0, 5000), ("alpha", "AlphaValue", 1, 255)];
fn win_keys(ini: &Path, sec: &str, w: &Value) {
    for (k, key, lo, hi) in WKEYS {
        let Some(mut v) = w[*k].as_i64() else { continue };
        if *k == "lock" { v = if v != 0 { 0 } else { 1 }; }                 // locked = not draggable
        prof_set(ini, sec, key, Some(&v.clamp(*lo, *hi).to_string()));
    }
    prof_set(ini, sec, "SavePosition", Some("1"));
}
fn want(s: &Value) -> bool { s["power"].as_bool() == Some(true) && (s["mode"] == "always" || crate::desk::on()) }

/// Rainmeter on or off, as the settings say, with the elements that are on
pub fn sync() -> Result<(), String> {
    let _g = SYNC.lock().map_err(|_| "Busy")?;
    let Some(rm) = find() else { return Ok(()) };
    let s = state();
    if s["power"].as_bool() != Some(true) { return Ok(()); }                // the book leaves Rainmeter alone until it is switched on here
    let run = running();
    if !want(&s) { if run { bang(&rm, "!Quit"); } return Ok(()); }
    let fresh = prepare(&rm)?;
    let ini = rm.ini();
    let items = s["items"].as_array().cloned().unwrap_or_default();
    let mut b = String::new();
    for it in &items {
        let (id, on) = (it["id"].as_str().unwrap_or(""), it["on"].as_bool() == Some(true));
        if !ok_id(id) { continue; }
        win_keys(&ini, &cfg(id), &it["win"]);
        if run { b += &if on { format!("[!ActivateConfig {} {}]", q(&cfg(id)), q(&format!("{id}.ini"))) } else { format!("[!DeactivateConfig {}]", q(&cfg(id))) }; }
        else { prof_set(&ini, &cfg(id), "Active", Some(if on { "1" } else { "0" })); }
    }
    if !run {
        use std::os::windows::process::CommandExt;
        std::process::Command::new(&rm.exe).creation_flags(0x0800_0000).spawn().map_err(|e| format!("Rainmeter would not start: {e}"))?;
    } else {
        if fresh { bang(&rm, "!RefreshApp"); std::thread::sleep(Duration::from_millis(900)); }
        bang(&rm, &b);
    }
    crate::desk::settle();
    Ok(())
}
pub fn changed() { std::thread::spawn(|| { let _ = sync(); }); }
/// the book ends: in “only in desktop mode” Rainmeter ends with it
pub fn shutdown() {
    let s = state();
    if s["power"].as_bool() == Some(true) && s["mode"] != "always" && running() { if let Some(rm) = find() { bang(&rm, "!Quit"); } }
}
fn ok_id(id: &str) -> bool { id.len() == 3 && id.starts_with('w') && id[1..].parse::<usize>().is_ok_and(|n| (1..=SLOTS).contains(&n)) }

/* ---------- the chapter ---------- */
fn screens(app: &AppHandle) -> Value {
    let main = app.primary_monitor().ok().flatten().map(|m| *m.position());
    json!(app.available_monitors().map(|l| l.iter().map(|m| {
        let (p, z, k) = (m.position(), m.size(), m.scale_factor());
        let w = m.work_area();
        json!({ "x": p.x as f64 / k, "y": p.y as f64 / k, "w": z.width as f64 / k, "h": z.height as f64 / k, "k": k,
            "wx": w.position.x as f64 / k, "wy": w.position.y as f64 / k, "ww": w.size.width as f64 / k, "wh": w.size.height as f64 / k, "main": main == Some(*p) })
    }).collect::<Vec<_>>()).unwrap_or_default())
}
fn boot_on() -> bool {
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};
    let run = RegKey::predef(HKEY_CURRENT_USER).open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Run").and_then(|k| k.get_value::<String, _>("Rainmeter")).is_ok();
    run || dirs::config_dir().is_some_and(|d| d.join(r"Microsoft\Windows\Start Menu\Programs\Startup\Rainmeter.lnk").is_file())
}
fn vram() -> f64 {
    use winreg::{enums::HKEY_LOCAL_MACHINE, RegKey};
    let Ok(cls) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}") else { return 0.0 };
    cls.enum_keys().flatten().filter_map(|n| cls.open_subkey(n).ok()?.get_raw_value("HardwareInformation.qwMemorySize").ok()).filter(|v| v.bytes.len() >= 8)
        .map(|v| u64::from_le_bytes(v.bytes[..8].try_into().unwrap_or_default()) as f64).fold(0.0, f64::max)
}
/// everything the page needs; positions are Rainmeter's own (logical pixels of the whole desktop)
#[tauri::command]
pub async fn rn_state(app: AppHandle) -> Value {
    let rm = find();
    let s = state();
    let mut items = s["items"].as_array().cloned().unwrap_or_default();
    if let Some(rm) = &rm {
        let ini = rm.ini();
        for it in items.iter_mut() {
            let sec = cfg(it["id"].as_str().unwrap_or(""));
            let n = |k: &str| prof(&ini, &sec, k).and_then(|v| v.trim().trim_end_matches(".000000").parse::<f64>().ok());
            if let (Some(x), Some(y)) = (n("WindowX"), n("WindowY")) { it["x"] = json!(x); it["y"] = json!(y); }
        }
    }
    let ver = rm.as_ref().and_then(|r| ver_of(&r.exe)).unwrap_or_default();
    json!({ "have": rm.is_some(), "ver": ver, "exe": rm.as_ref().map(|r| r.exe.display().to_string()), "skins": rm.as_ref().map(|r| r.skins.display().to_string()),
        "running": running(), "power": s["power"], "mode": s["mode"], "book": s["book"], "boot": boot_on(), "desk": crate::desk::on(), "items": items, "screens": screens(&app),
        "env": { "threads": std::thread::available_parallelism().map(|n| n.get()).unwrap_or(8), "drives": crate::pcgames::drives().iter().map(|d| d.display().to_string().trim_end_matches('\\').to_string()).collect::<Vec<_>>(), "vram": vram() } })
}
fn ver_of(exe: &Path) -> Option<String> {
    use winreg::{enums::*, RegKey};
    let _ = exe;
    for root in [RegKey::predef(HKEY_LOCAL_MACHINE), RegKey::predef(HKEY_CURRENT_USER)] {
        if let Ok(v) = root.open_subkey(r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Rainmeter").and_then(|k| k.get_value::<String, _>("DisplayVersion")) { return Some(v); }
    }
    None
}
/// power: the book runs Rainmeter · mode: desk | always · boot: Rainmeter starts with Windows · book: what the elements do while the book is open in desktop mode
#[tauri::command]
pub async fn rn_set(power: Option<bool>, mode: Option<String>, boot: Option<bool>, book: Option<String>) -> Result<Value, String> {
    let was_on;
    {
        let mut s = ST.lock().map_err(|_| "Busy")?;
        was_on = s["power"].as_bool() == Some(true);
        if let Some(p) = power { s["power"] = json!(p); }
        if let Some(m) = mode.filter(|m| m == "desk" || m == "always") { s["mode"] = json!(m); }
        if let Some(b) = book.filter(|b| BOOK.contains(&b.as_str())) { s["book"] = json!(b); }
        save(&s);
    }
    if let Some(b) = boot {
        use winreg::{enums::HKEY_CURRENT_USER, RegKey};
        let rm = find().ok_or("Rainmeter isn’t on this PC")?;
        let (k, _) = RegKey::predef(HKEY_CURRENT_USER).create_subkey(r"Software\Microsoft\Windows\CurrentVersion\Run").map_err(|e| e.to_string())?;
        if b { k.set_value("Rainmeter", &format!("\"{}\"", rm.exe.display())).map_err(|e| e.to_string())?; } else {
            let _ = k.delete_value("Rainmeter");
            if let Some(l) = dirs::config_dir().map(|d| d.join(r"Microsoft\Windows\Start Menu\Programs\Startup\Rainmeter.lnk")) { let _ = std::fs::remove_file(l); }
        }
    }
    let now_on = state()["power"].as_bool() == Some(true);
    tauri::async_runtime::spawn_blocking(move || {
        if was_on && !now_on { if let Some(rm) = find() { if running() { bang(&rm, "!Quit"); } } Ok(()) } else { sync() }
    }).await.map_err(|e| e.to_string())??;
    Ok(json!({ "power": now_on, "boot": boot_on() }))
}
/// lines a skin of the book never needs: programs run from a skin, scripts and add-ons
fn harmless(ini: &str) -> bool {
    static BAD: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?im)^\s*(measure\s*=\s*(plugin|runcommand|script|registry|process|sysinfo)|plugin\s*=|scriptfile\s*=|@include)").unwrap());
    !BAD.is_match(ini)
}
/// save one element: its file, and on the desktop when it is on. pos: where a new one goes
#[tauri::command]
pub async fn rn_put(item: Value, ini: String, pos: Option<(f64, f64)>) -> Result<Value, String> {
    if ini.len() > 400_000 || !harmless(&ini) { return Err("That element can’t be saved".into()); }
    if item.to_string().len() > 200_000 { return Err("Too much".into()); }
    let rm = find().ok_or("Rainmeter isn’t on this PC yet")?;
    let r = tauri::async_runtime::spawn_blocking(move || -> Result<Value, String> {
        let fresh = prepare(&rm)?;
        let mut it = item;
        let id = {
            let mut s = ST.lock().map_err(|_| "Busy")?;
            let l = s["items"].as_array_mut().ok_or("Bad state")?;
            let id = it["id"].as_str().filter(|i| ok_id(i) && l.iter().any(|x| x["id"] == **i)).map(String::from).or_else(|| (1..=SLOTS).map(|i| format!("w{i:02}")).find(|i| !l.iter().any(|x| x["id"] == i.as_str()))).ok_or("All 60 places are used: delete an element first")?;
            it["id"] = json!(id);
            if let Some(o) = it.as_object_mut() { o.remove("x"); o.remove("y"); }
            match l.iter_mut().find(|x| x["id"] == id.as_str()) { Some(x) => *x = it.clone(), None => l.push(it.clone()) }
            save(&s);
            id
        };
        let dir = rm.mine().join(&id);
        std::fs::write(dir.join(format!("{id}.ini")), utf16(&ini)).map_err(|e| format!("The element could not be written: {e}"))?;
        let ini_f = rm.ini();
        let sec = cfg(&id);
        if let Some((x, y)) = pos { prof_set(&ini_f, &sec, "WindowX", Some(&(x.round() as i64).to_string())); prof_set(&ini_f, &sec, "WindowY", Some(&(y.round() as i64).to_string())); }
        win_keys(&ini_f, &sec, &it["win"]);
        let on = it["on"].as_bool() == Some(true);
        let s = state();
        if want(&s) {
            if running() {
                if fresh { bang(&rm, "!RefreshApp"); std::thread::sleep(Duration::from_millis(900)); }
                let active = prof(&ini_f, &sec, "Active").is_some_and(|a| a.trim() != "0" && !a.trim().is_empty());
                bang(&rm, &if !on { format!("[!DeactivateConfig {}]", q(&sec)) } else if active { format!("[!Refresh {}]", q(&sec)) } else { format!("[!ActivateConfig {} {}]", q(&sec), q(&format!("{id}.ini"))) });
            } else if on { drop(s); sync()?; }
        } else { prof_set(&ini_f, &sec, "Active", Some(if on && want(&s) { "1" } else { "0" })); }
        crate::desk::settle();
        Ok(json!({ "id": id, "live": want(&state()) && on }))
    }).await.map_err(|e| e.to_string())??;
    Ok(r)
}
#[tauri::command]
pub async fn rn_del(id: String) -> Result<(), String> {
    if !ok_id(&id) { return Err("Unknown".into()); }
    { let mut s = ST.lock().map_err(|_| "Busy")?; if let Some(l) = s["items"].as_array_mut() { l.retain(|x| x["id"] != id.as_str()); } save(&s); }
    let Some(rm) = find() else { return Ok(()) };
    tauri::async_runtime::spawn_blocking(move || {
        if running() { bang(&rm, &format!("[!DeactivateConfig {}]", q(&cfg(&id)))); }
        prof_set(&rm.ini(), &cfg(&id), "Active", Some("0"));
        let _ = std::fs::write(rm.mine().join(&id).join(format!("{id}.ini")), utf16("[Rainmeter]\r\nUpdate=-1\r\n[Empty]\r\nMeter=Image\r\nW=1\r\nH=1\r\n"));
    }).await.map_err(|e| e.to_string())
}
/// x, y: Rainmeter's own (logical) desktop pixels; config: one of the book's (w01) or of a pack
#[tauri::command]
pub async fn rn_move(id: String, x: f64, y: f64) -> Result<(), String> {
    let rm = find().ok_or("Rainmeter isn’t on this PC")?;
    let sec = if ok_id(&id) { cfg(&id) } else { pack_cfg(&rm, &id)? };
    let (x, y) = (x.clamp(-30000.0, 30000.0).round() as i64, y.clamp(-30000.0, 30000.0).round() as i64);
    tauri::async_runtime::spawn_blocking(move || {
        prof_set(&rm.ini(), &sec, "WindowX", Some(&x.to_string())); prof_set(&rm.ini(), &sec, "WindowY", Some(&y.to_string()));
        if running() { bang(&rm, &format!("[!Move {x} {y} {}]", q(&sec))); }
    }).await.map_err(|e| e.to_string())
}
/// the book is open on the desktop: the elements under it fade away, and come back when it is put away
#[tauri::command]
pub async fn rn_hide(hide: Vec<String>, show: Vec<String>) {
    let Some(rm) = find() else { return };
    if !running() { return; }
    let b: String = hide.iter().filter(|i| ok_id(i)).map(|i| format!("[!HideFade {}]", q(&cfg(i)))).chain(show.iter().filter(|i| ok_id(i)).map(|i| format!("[!ShowFade {}]", q(&cfg(i))))).collect();
    let _ = tauri::async_runtime::spawn_blocking(move || bang(&rm, &b)).await;
}
/// the fonts on this PC
#[tauri::command]
pub async fn rn_fonts() -> Vec<String> {
    tauri::async_runtime::spawn_blocking(|| {
        use windows::Win32::Foundation::LPARAM;
        use windows::Win32::Graphics::Gdi::*;
        unsafe extern "system" fn each(lf: *const LOGFONTW, _: *const TEXTMETRICW, _: u32, l: LPARAM) -> i32 {
            let v = unsafe { &mut *(l.0 as *mut Vec<String>) };
            let f = unsafe { &(*lf).lfFaceName };
            let n = String::from_utf16_lossy(&f[..f.iter().position(|c| *c == 0).unwrap_or(f.len())]);
            if !n.starts_with('@') && !n.is_empty() { v.push(n); }
            1
        }
        let mut v: Vec<String> = vec![];
        unsafe {
            let dc = GetDC(None);
            let lf = LOGFONTW { lfCharSet: DEFAULT_CHARSET, ..Default::default() };
            EnumFontFamiliesExW(dc, &lf, Some(each), LPARAM(&mut v as *mut _ as isize), 0);
            ReleaseDC(None, dc);
        }
        v.sort_by_key(|s| s.to_lowercase()); v.dedup();
        v
    }).await.unwrap_or_default()
}
/// pic: a picture of your own · exe: a program, file or shortcut · dir: a folder. Pictures and icons are kept in the book's skins
#[tauri::command]
pub async fn rn_pick(app: AppHandle, kind: String) -> Result<Value, String> {
    use tauri_plugin_dialog::DialogExt;
    let rm = find().ok_or("Install Rainmeter first")?;
    let d = app.dialog().file();
    let d = match kind.as_str() { "pic" => d.set_title("Choose a picture").add_filter("Pictures", &["png", "jpg", "jpeg", "webp", "bmp", "gif"]), "exe" => d.set_title("Choose a program, file or shortcut"), "dir" => d.set_title("Choose a folder"), _ => return Err("Unknown".into()) };
    let dir = kind == "dir";
    let Some(p) = tauri::async_runtime::spawn_blocking(move || if dir { d.blocking_pick_folder() } else { d.blocking_pick_file() }).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(Value::Null) };
    let path = p.display().to_string();
    if path.contains(['"', '[', ']', '#']) { return Err("Rainmeter can’t open a name with \" [ ] or # in it: rename it first".into()); }
    let name = p.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_else(|| path.clone());
    let pics = rm.mine().join("@Resources").join("pics");
    std::fs::create_dir_all(&pics).map_err(|e| e.to_string())?;
    use sha2::Digest;
    let key: String = sha2::Sha256::digest(path.to_lowercase().as_bytes()).iter().take(6).map(|b| format!("{b:02x}")).collect();
    let small = |img: &image::DynamicImage| -> String {
        use base64::Engine;
        let t = img.thumbnail(320, 320); let mut b = std::io::Cursor::new(Vec::new());
        if t.write_to(&mut b, image::ImageFormat::Png).is_err() { return String::new(); }
        format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(b.into_inner()))
    };
    match kind.as_str() {
        "pic" => {
            let img = image::open(&p).map_err(|_| "This picture could not be read".to_string())?;
            let img = if img.width() > 1600 || img.height() > 1600 { img.thumbnail(1600, 1600) } else { img };
            let f = format!("{key}.png");
            img.save(pics.join(&f)).map_err(|e| e.to_string())?;
            Ok(json!({ "path": path, "png": f, "data": small(&img), "name": name }))
        }
        "dir" => Ok(json!({ "path": path, "name": p.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or(path.clone()), "dir": true })),
        _ => {
            let ic = crate::winx::ws_icons(vec![path.clone()]).await;
            let url = ic[path.as_str()].as_str().unwrap_or("").to_string();
            let mut out = json!({ "path": path, "name": name });
            if let Some(b) = url.strip_prefix("data:image/png;base64,") {
                use base64::Engine;
                if let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(b) {
                    let f = format!("{key}.png");
                    if std::fs::write(pics.join(&f), &bytes).is_ok() { out["png"] = json!(f); out["data"] = json!(url); }
                }
            }
            Ok(out)
        }
    }
}
/// get Rainmeter with Windows' own installer (winget); it does not start with Windows by itself
#[tauri::command]
pub async fn rn_install() -> Result<String, String> {
    let _g = util::single("rainmeter-install")?;
    if find().is_some() { return Ok("Rainmeter is already on this PC".into()); }
    let (ran, ok, out, err) = crate::notify::winget_run(&["install", "--id", "Rainmeter.Rainmeter", "--exact", "--source", "winget", "--silent", "--accept-package-agreements", "--accept-source-agreements", "--disable-interactivity", "--custom", "/AUTOSTARTUP=0 /RESTART=0"], 900).await;
    if !ran { return Err("Windows’ installer (winget / App Installer) is missing here: get Rainmeter from rainmeter.net".into()); }
    for _ in 0..20 { if find().is_some() { break; } tokio::time::sleep(Duration::from_millis(500)).await; }
    if let Some(rm) = find() { let _ = prepare(&rm); return Ok("Rainmeter is installed".into()); }
    let all = format!("{out}\n{err}");
    if !ok && all.to_lowercase().contains("cancel") { return Err("The installation was stopped".into()); }
    Err(format!("Rainmeter could not be installed: {}", all.lines().map(str::trim).rfind(|l| l.len() > 8).unwrap_or("the installer stopped")))
}
/// open Rainmeter's own window (Manage)
#[tauri::command]
pub async fn rn_manage() -> Result<(), String> {
    let rm = find().ok_or("Rainmeter isn’t on this PC")?;
    tauri::async_runtime::spawn_blocking(move || bang(&rm, "!Manage")).await.map_err(|e| e.to_string())
}

/* ---------- packs ---------- */
fn ok_name(s: &str) -> bool { !s.is_empty() && s.len() < 200 && !s.contains("..") && !s.contains(['/', ':', '"', '[', ']', '*', '?', '<', '>', '|']) && !s.starts_with('\\') }
fn pack_cfg(rm: &Rm, c: &str) -> Result<String, String> {
    if !ok_name(c) || c.split('\\').next().is_some_and(|r| r.eq_ignore_ascii_case(ROOT) || r.starts_with('@')) || !rm.skins.join(c).is_dir() { return Err("Unknown element".into()); }
    Ok(c.to_string())
}
/// every pack in Rainmeter's Skins folder, each element (folder) with its versions (.ini files)
#[tauri::command]
pub async fn rn_packs() -> Value {
    let Some(rm) = find() else { return json!([]) };
    tauri::async_runtime::spawn_blocking(move || {
        let ini = rm.ini();
        let mut out = vec![];
        let Ok(rd) = std::fs::read_dir(&rm.skins) else { return json!([]) };
        let mut roots: Vec<PathBuf> = rd.flatten().map(|e| e.path()).filter(|p| p.is_dir()).collect();
        roots.sort();
        for r in roots {
            let name = r.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
            if name.eq_ignore_ascii_case(ROOT) || name.starts_with('@') { continue; }
            let mut parts = vec![];
            let mut stack = vec![(r.clone(), 0)];
            while let Some((d, depth)) = stack.pop() {
                let Ok(rd) = std::fs::read_dir(&d) else { continue };
                let mut files = vec![]; let mut subs = vec![];
                for e in rd.flatten() {
                    let p = e.path(); let n = e.file_name().to_string_lossy().to_string();
                    if p.is_dir() { if !n.starts_with('@') && depth < 4 { subs.push((p, depth + 1)); } } else if n.to_lowercase().ends_with(".ini") { files.push(n); }
                }
                files.sort_by_key(|f| f.to_lowercase());
                if !files.is_empty() {
                    let c = d.strip_prefix(&rm.skins).map(|x| x.display().to_string()).unwrap_or_default();
                    let act = prof(&ini, &c, "Active").and_then(|a| a.trim().parse::<usize>().ok()).unwrap_or(0);
                    let pic = ["preview.png", "Preview.png", "preview.jpg"].iter().map(|f| d.join(f)).find(|p| p.is_file());
                    parts.push(json!({ "config": c, "files": files, "on": if act > 0 { files.get(act - 1).cloned() } else { None }, "alpha": prof(&ini, &c, "AlphaValue"), "z": prof(&ini, &c, "AlwaysOnTop"), "click": prof(&ini, &c, "ClickThrough"), "pic": pic.is_some() }));
                }
                stack.extend(subs);
            }
            parts.sort_by(|a, b| a["config"].as_str().cmp(&b["config"].as_str()));
            if !parts.is_empty() { out.push(json!({ "root": name, "parts": parts })); }
        }
        json!(out)
    }).await.unwrap_or(json!([]))
}
/// one element of a pack on (file) or off (no file); win: its window options
#[tauri::command]
pub async fn rn_pack_on(config: String, file: Option<String>, win: Option<Value>) -> Result<(), String> {
    let rm = find().ok_or("Rainmeter isn’t on this PC")?;
    let c = pack_cfg(&rm, &config)?;
    if let Some(f) = &file { if !ok_name(f) || !f.to_lowercase().ends_with(".ini") || !rm.skins.join(&c).join(f).is_file() { return Err("Unknown element".into()); } }
    tauri::async_runtime::spawn_blocking(move || {
        let ini = rm.ini();
        if let Some(w) = &win { win_keys(&ini, &c, w); }
        let s = state();
        if running() {
            bang(&rm, &match &file { Some(f) => format!("[!ActivateConfig {} {}]{}", q(&c), q(f), if win.is_some() { format!("[!Refresh {}]", q(&c)) } else { String::new() }), None => format!("[!DeactivateConfig {}]", q(&c)) });
        } else if let Some(f) = &file {
            // Rainmeter counts the files of a folder from 1, in alphabetical order
            let mut l: Vec<String> = std::fs::read_dir(rm.skins.join(&c)).map(|r| r.flatten().map(|e| e.file_name().to_string_lossy().to_string()).filter(|n| n.to_lowercase().ends_with(".ini")).collect()).unwrap_or_default();
            l.sort_by_key(|x| x.to_lowercase());
            let i = l.iter().position(|x| x == f).map(|i| i + 1).unwrap_or(1);
            prof_set(&ini, &c, "Active", Some(&i.to_string()));
            if s["power"].as_bool() == Some(true) && want(&s) { drop(s); sync()?; } else { return Err("Saved. It shows when Rainmeter is on (the switch at the top)".to_string()); }
        } else { prof_set(&ini, &c, "Active", Some("0")); }
        crate::desk::settle();
        Ok(())
    }).await.map_err(|e| e.to_string())?
}
/// a whole pack to the Recycle Bin
#[tauri::command]
pub async fn rn_pack_del(root: String) -> Result<(), String> {
    let rm = find().ok_or("Rainmeter isn’t on this PC")?;
    if !ok_name(&root) || root.contains('\\') || root.eq_ignore_ascii_case(ROOT) || root.starts_with('@') { return Err("Unknown pack".into()); }
    let d = rm.skins.join(&root);
    if !d.is_dir() { return Ok(()); }
    tauri::async_runtime::spawn_blocking(move || {
        if running() {
            let b: String = sections(&rm.ini()).into_iter().filter(|s| s.to_lowercase().starts_with(&format!("{}\\", root.to_lowercase())) || s.eq_ignore_ascii_case(&root)).map(|s| format!("[!DeactivateConfig {}]", q(&s))).collect();
            bang(&rm, &b); std::thread::sleep(Duration::from_millis(500));
        }
        crate::files::recycle(&[d]).map(|_| ())
    }).await.map_err(|e| e.to_string())?
}
/// unpack a .rmskin and put its packs in the Skins folder (a pack that is there already stays as it is)
async fn add_pack(file: &Path) -> Result<Value, String> {
    let rm = find().ok_or("Install Rainmeter first")?;
    let tmp = std::env::temp_dir().join(format!("twb-rmskin-{}", util::now_ms()));
    let r = add_pack_in(&rm, file, &tmp).await;
    let _ = std::fs::remove_dir_all(&tmp);
    if r.is_ok() && running() { let rm2 = find(); if let Some(rm2) = rm2 { let _ = tauri::async_runtime::spawn_blocking(move || bang(&rm2, "!RefreshApp")).await; } }
    r
}
async fn add_pack_in(rm: &Rm, file: &Path, tmp: &Path) -> Result<Value, String> {
    std::fs::create_dir_all(tmp).map_err(|e| e.to_string())?;
    // a .rmskin is a .zip with 16 bytes added at the end: cut them off, then Windows' own unpacker (it refuses paths that leave the folder)
    let mut b = std::fs::read(file).map_err(|e| e.to_string())?;
    if b.len() > 16 && &b[b.len() - 8..b.len() - 1] == b"RMSKIN\0" { b.truncate(b.len() - 16); }
    if b.len() < 4 || &b[..2] != b"PK" { return Err("This is not a Rainmeter pack (.rmskin)".into()); }
    let z = tmp.join("p.zip");
    std::fs::write(&z, &b).map_err(|e| e.to_string())?;
    let out = tmp.join("x");
    std::fs::create_dir_all(&out).map_err(|e| e.to_string())?;
    let tar = PathBuf::from(std::env::var("SystemRoot").unwrap_or(r"C:\Windows".into())).join(r"System32\tar.exe");
    let o = util::hidden_cmd(&tar.display().to_string()).arg("-xf").arg(&z).arg("-C").arg(&out).output().await.map_err(|_| "Windows’ unpacker (tar) isn’t on this PC".to_string())?;
    if !o.status.success() { return Err("The pack could not be unpacked".into()); }
    let skins = std::fs::read_dir(&out).map_err(|e| e.to_string())?.flatten().map(|e| e.path()).find(|p| p.is_dir() && p.file_name().is_some_and(|n| n.to_string_lossy().eq_ignore_ascii_case("Skins"))).ok_or("There are no skins in this pack")?;
    let plugins = out.read_dir().map(|r| r.flatten().any(|e| e.file_name().to_string_lossy().eq_ignore_ascii_case("Plugins"))).unwrap_or(false);
    let (mut added, mut kept) = (vec![], vec![]);
    for e in std::fs::read_dir(&skins).map_err(|e| e.to_string())?.flatten() {
        let p = e.path(); let n = e.file_name().to_string_lossy().to_string();
        if !p.is_dir() || !ok_name(&n) || n.eq_ignore_ascii_case(ROOT) { continue; }
        let to = rm.skins.join(&n);
        if to.exists() { kept.push(n); continue; }
        copy_dir(&p, &to).map_err(|e| format!("The pack could not be copied: {e}"))?;
        added.push(n);
    }
    if added.is_empty() && kept.is_empty() { return Err("There are no skins in this pack".into()); }
    Ok(json!({ "added": added, "kept": kept, "plugins": plugins }))
}
fn copy_dir(a: &Path, b: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(b)?;
    for e in std::fs::read_dir(a)?.flatten() {
        let (p, t) = (e.path(), b.join(e.file_name()));
        if e.file_type()?.is_symlink() { continue; }
        if p.is_dir() { copy_dir(&p, &t)?; } else { std::fs::copy(&p, &t)?; }
    }
    Ok(())
}
#[tauri::command]
pub async fn rn_pack_file(app: AppHandle) -> Result<Value, String> {
    use tauri_plugin_dialog::DialogExt;
    let d = app.dialog().file().set_title("Choose a Rainmeter pack").add_filter("Rainmeter packs", &["rmskin", "zip"]);
    let Some(f) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(Value::Null) };
    let _g = util::single("rainmeter-pack")?;
    add_pack(&f).await
}

/* ---------- VisualSkins (visualskins.com): looking for packs, and getting one ---------- */
const VS: &str = "https://visualskins.com";
async fn page(url: &str) -> Result<String, String> {
    let r = util::HTTP.get(url).header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) TheWindowsBook").send().await.map_err(|_| "No connection".to_string())?;
    if !r.status().is_success() { return Err(format!("VisualSkins answered {}", r.status().as_u16())); }
    let b = r.bytes().await.map_err(|_| "No connection".to_string())?;
    Ok(String::from_utf8_lossy(&b[..b.len().min(3 << 20)]).to_string())
}
fn slug_ok(s: &str) -> bool { !s.is_empty() && s.len() < 120 && s.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_') }
fn unhtml(s: &str) -> String { s.replace("&amp;", "&").replace("&#39;", "’").replace("&quot;", "\"").replace("&lt;", "<").replace("&gt;", ">").trim().to_string() }
#[tauri::command]
pub async fn rn_shop(tag: String, pg: u32) -> Result<Value, String> {
    if !slug_ok(&tag) { return Err("Unknown kind".into()); }
    let u = if pg > 1 { format!("{VS}/tag/{tag}/{}/", pg.min(500)) } else { format!("{VS}/tag/{tag}/") };
    let h = page(&u).await?;
    static CARD: Lazy<Regex> = Lazy::new(|| Regex::new(r#"<a href="https://visualskins\.com/skin/([\w-]+)"><figure><img[^>]*src="(/i/c/[^"]+)"[^>]*alt="([^"]*)"[^>]*></figure><span class='tname'>([^<]*)</span>"#).unwrap());
    let mut seen = std::collections::HashSet::new();
    let l: Vec<Value> = CARD.captures_iter(&h).filter(|c| seen.insert(c[1].to_string())).map(|c| json!({ "slug": &c[1], "pic": format!("{VS}{}", &c[2]), "name": unhtml(&c[4]) })).collect();
    let more = h.contains(&format!("/tag/{tag}/{}/", pg.max(1) + 1));
    Ok(json!({ "list": l, "more": more }))
}
async fn shop_page(slug: &str) -> Result<(String, String), String> {
    if !slug_ok(slug) { return Err("Unknown skin".into()); }
    let h = page(&format!("{VS}/skin/{slug}")).await?;
    static FILE: Lazy<Regex> = Lazy::new(|| Regex::new(r#"href="(/media/p/\d+/[\w.-]+\.rmskin)""#).unwrap());
    let f = FILE.captures(&h).map(|c| c[1].to_string()).unwrap_or_default();
    Ok((h, f))
}
#[tauri::command]
pub async fn rn_shop_info(slug: String) -> Result<Value, String> {
    let (h, f) = shop_page(&slug).await?;
    let meta = |n: &str| Regex::new(&format!(r#"<meta (?:name|property)="{n}" content="([^"]*)""#)).ok().and_then(|r| r.captures(&h).map(|c| unhtml(&c[1]))).unwrap_or_default();
    static PICS: Lazy<Regex> = Lazy::new(|| Regex::new(r#"(?:src|href)="(/media/p/\d+/[\w.-]+\.(?:jpe?g|png|gif|webp))""#).unwrap());
    static DEV: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?is)Developer.{0,200}?>([^<>]{2,60})</a>").unwrap());
    static SIZE: Lazy<Regex> = Lazy::new(|| Regex::new(r"\.rmskin\s*\(([\d.]+\s*[KMG]B)\)").unwrap());
    let mut pics: Vec<String> = PICS.captures_iter(&h).map(|c| format!("{VS}{}", &c[1])).collect();
    pics.dedup(); pics.truncate(6);
    Ok(json!({ "slug": slug, "about": meta("description"), "pics": pics, "by": DEV.captures(&h).map(|c| unhtml(&c[1])).unwrap_or_default(), "size": SIZE.captures(&h).map(|c| c[1].to_string()).unwrap_or_default(), "file": !f.is_empty(), "page": format!("{VS}/skin/{slug}") }))
}
#[tauri::command]
pub async fn rn_shop_get(slug: String) -> Result<Value, String> {
    let _g = util::single("rainmeter-pack")?;
    let (_, f) = shop_page(&slug).await?;
    if f.is_empty() { return Err("This skin is not a download on VisualSkins: open its page".into()); }
    let r = util::HTTP.get(format!("{VS}{f}")).send().await.map_err(|_| "No connection".to_string())?;
    if !r.status().is_success() { return Err(format!("VisualSkins answered {}", r.status().as_u16())); }
    if r.content_length().is_some_and(|n| n > 80 << 20) { return Err("The pack is too big".into()); }
    let b = r.bytes().await.map_err(|_| "The download stopped".to_string())?;
    let tmp = std::env::temp_dir().join(format!("twb-{}.rmskin", util::now_ms()));
    std::fs::write(&tmp, &b).map_err(|e| e.to_string())?;
    let r = add_pack(&tmp).await;
    let _ = std::fs::remove_file(&tmp);
    r
}
#[tauri::command]
pub fn rn_open(app: AppHandle, slug: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let u = if slug.is_empty() { VS.to_string() } else if slug_ok(&slug) { format!("{VS}/skin/{slug}") } else { return Err("Unknown".into()) };
    app.opener().open_url(u, None::<&str>).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_harmless_skins() {
        assert!(harmless("[Rainmeter]\r\nUpdate=1000\r\n[M]\r\nMeasure=CPU\r\n"));
        assert!(!harmless("[M]\r\nMeasure=RunCommand\r\nProgram=cmd"));
        assert!(!harmless("[M]\r\nMeasure = Plugin\r\n"));
        assert!(!harmless("[M]\r\n@Include=x.inc"));
        assert!(ok_id("w01") && ok_id("w60") && !ok_id("w61") && !ok_id("w00") && !ok_id("x01"));
        assert!(ok_name("illustro\\Clock") && !ok_name("..\\x") && !ok_name("a\"b") && !ok_name("\\abs"));
    }
    #[test]
    fn unpacks_a_pack() {
        let base = std::env::temp_dir().join(format!("twb-rn-test-{}", util::now_ms()));
        let src = base.join("src");
        std::fs::create_dir_all(src.join(r"Skins\Neo\Clock")).unwrap();
        std::fs::create_dir_all(src.join(r"Plugins\64bit")).unwrap();
        std::fs::write(src.join(r"Skins\Neo\Clock\Clock.ini"), "[Rainmeter]\r\n").unwrap();
        std::fs::write(src.join(r"Plugins\64bit\x.dll"), "x").unwrap();
        let zip = base.join("p.zip");
        let ok = std::process::Command::new(r"C:\Windows\System32\tar.exe").arg("-a").arg("-cf").arg(&zip).arg("-C").arg(&src).arg("Skins").arg("Plugins").status().unwrap();
        assert!(ok.success());
        let mut b = std::fs::read(&zip).unwrap();
        b.extend_from_slice(&(b.len() as u64).to_le_bytes()); b.extend_from_slice(b"RMSKIN\0\0"[..8].as_ref());
        let pack = base.join("neo.rmskin"); std::fs::write(&pack, &b).unwrap();
        let rm = Rm { exe: base.join("Rainmeter.exe"), set: base.clone(), skins: base.join("MySkins") };
        std::fs::create_dir_all(&rm.skins).unwrap();
        let r = tauri::async_runtime::block_on(add_pack_in(&rm, &pack, &base.join("tmp"))).unwrap();
        assert_eq!(r["added"][0], "Neo"); assert_eq!(r["plugins"], true);
        assert!(rm.skins.join(r"Neo\Clock\Clock.ini").is_file());
        assert!(!rm.skins.join("Plugins").exists());
        let r2 = tauri::async_runtime::block_on(add_pack_in(&rm, &pack, &base.join("tmp2"))).unwrap();
        assert_eq!(r2["kept"][0], "Neo");
        assert!(tauri::async_runtime::block_on(add_pack_in(&rm, &zip.with_extension("nope"), &base.join("tmp3"))).is_err());
        let _ = std::fs::remove_dir_all(&base);
    }
}
