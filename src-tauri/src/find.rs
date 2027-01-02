//! Desktop mode: the search at the taskbar. One small window of its own (find.html), so it lies over the programs.
//! The book's own things come first; then Windows' programs, settings and files. The window asks with the
//! find_ commands and can do nothing else. It closes when you click somewhere else, and is gone after a minute.
use crate::{desk, util};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder};
use windows::core::{HSTRING, PWSTR};
use windows::Win32::Foundation::RECT;
use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTONEAREST};
use windows::Win32::System::Com::{CoInitializeEx, CoTaskMemFree, CoUninitialize, COINIT_APARTMENTTHREADED};
use windows::Win32::UI::Shell::*;

pub const WIN: &str = "twb-find";
const SIZE: (f64, f64) = (620.0, 660.0);

/// Windows' own settings pages: name, address, other words for it
const PAGES: &[(&str, &str, &str)] = &[
    ("Windows Settings", "ms-settings:", "control options"), ("Display", "ms-settings:display", "screen monitor resolution scale brightness hz"), ("Night light", "ms-settings:nightlight", "blue light warm"),
    ("Graphics", "ms-settings:display-advancedgraphics", "gpu game hags performance"), ("Sound", "ms-settings:sound", "audio speaker headset microphone volume output input"), ("Volume mixer", "ms-settings:apps-volume", "app sound"),
    ("Notifications", "ms-settings:notifications", "messages do not disturb"), ("Focus", "ms-settings:quiethours", "assist quiet"), ("Power and sleep", "ms-settings:powersleep", "battery screen off hibernate"),
    ("Storage", "ms-settings:storagesense", "disk space drive clean full"), ("Multitasking", "ms-settings:multitasking", "snap windows alt tab desktops"), ("Clipboard", "ms-settings:clipboard", "copy paste history"),
    ("Remote desktop", "ms-settings:remotedesktop", "rdp"), ("Recovery", "ms-settings:recovery", "reset restore go back"), ("Activation", "ms-settings:activation", "license product key"), ("About this PC", "ms-settings:about", "name rename version specifications"),
    ("Troubleshoot", "ms-settings:troubleshoot", "fix problem"), ("Bluetooth and devices", "ms-settings:bluetooth", "pair headset controller"), ("Printers and scanners", "ms-settings:printers", "print"), ("Mouse", "ms-settings:mousetouchpad", "pointer speed scroll"),
    ("Keyboard typing", "ms-settings:typing", "autocorrect suggestions"), ("AutoPlay", "ms-settings:autoplay", "usb stick memory card"), ("Network and internet", "ms-settings:network-status", "connection ip"), ("Wi-Fi", "ms-settings:network-wifi", "wifi wireless"),
    ("Ethernet", "ms-settings:network-ethernet", "cable lan dns"), ("VPN", "ms-settings:network-vpn", ""), ("Mobile hotspot", "ms-settings:network-mobilehotspot", "share internet"), ("Proxy", "ms-settings:network-proxy", ""),
    ("Personalisation", "ms-settings:personalization", "personalization look"), ("Background", "ms-settings:personalization-background", "wallpaper desktop picture"), ("Colours", "ms-settings:colors", "colors accent dark mode light"), ("Themes", "ms-settings:themes", "icons cursors"),
    ("Lock screen", "ms-settings:lockscreen", "login picture screensaver"), ("Start menu", "ms-settings:personalization-start", ""), ("Taskbar", "ms-settings:taskbar", "tray icons"), ("Fonts", "ms-settings:fonts", "typeface"),
    ("Installed apps", "ms-settings:appsfeatures", "uninstall remove programs"), ("Default apps", "ms-settings:defaultapps", "browser open with"), ("Startup apps", "ms-settings:startupapps", "boot autostart"), ("Optional features", "ms-settings:optionalfeatures", ""),
    ("Your account", "ms-settings:yourinfo", "user profile picture"), ("Sign-in options", "ms-settings:signinoptions", "password pin hello fingerprint"), ("Other users", "ms-settings:otherusers", "family account add"), ("Date and time", "ms-settings:dateandtime", "clock time zone"),
    ("Language and region", "ms-settings:regionlanguage", "keyboard layout country"), ("Game Mode", "ms-settings:gaming-gamemode", ""), ("Game Bar", "ms-settings:gaming-gamebar", "xbox controller"), ("Accessibility", "ms-settings:easeofaccess", "ease of access"),
    ("Text size", "ms-settings:easeofaccess-display", "bigger letters"), ("Magnifier", "ms-settings:easeofaccess-magnifier", "zoom"), ("Mouse pointer", "ms-settings:easeofaccess-mousepointer", "cursor size"), ("Privacy and security", "ms-settings:privacy", "permissions"),
    ("Camera access", "ms-settings:privacy-webcam", "webcam"), ("Microphone access", "ms-settings:privacy-microphone", "mic"), ("Location", "ms-settings:privacy-location", "gps"), ("Searching Windows", "ms-settings:cortana-windowssearch", "index indexing"),
    ("Windows Security", "windowsdefender:", "antivirus virus defender malware firewall"), ("Windows Update", "ms-settings:windowsupdate", "updates patch"), ("Update history", "ms-settings:windowsupdate-history", ""),
    ("Control Panel", "control.exe", "classic"), ("Device Manager", "devmgmt.msc", "drivers hardware"), ("Disk Management", "diskmgmt.msc", "partition format drive letter"), ("Services", "services.msc", ""), ("Task Manager", "taskmgr.exe", "processes cpu memory end task"),
    ("Event Viewer", "eventvwr.msc", "logs errors"), ("Task Scheduler", "taskschd.msc", ""), ("Registry Editor", "regedit.exe", "regedit"), ("System Information", "msinfo32.exe", "msinfo"), ("System Configuration", "msconfig.exe", "msconfig boot safe mode"),
    ("Network connections", "ncpa.cpl", "adapter"), ("Programs and Features", "appwiz.cpl", "uninstall"), ("Mouse properties", "main.cpl", ""), ("Sound devices", "mmsys.cpl", "playback recording"), ("Power plans", "powercfg.cpl", "options"),
];

static BOOK: Mutex<Value> = Mutex::new(Value::Null);                      // what the page says: the book's list and the theme
static APPS: Mutex<(Option<Instant>, Vec<(String, String)>)> = Mutex::new((None, vec![]));   // (name, address in AppsFolder)
static FILES: Mutex<Vec<String>> = Mutex::new(vec![]);                   // what it may open: only what it has shown
static ICONS: Mutex<Option<HashMap<String, String>>> = Mutex::new(None);
static HID: AtomicU64 = AtomicU64::new(0);
static TURN: AtomicU64 = AtomicU64::new(0);
static ASKED: AtomicU64 = AtomicU64::new(0);

/// COM for this piece of work
fn with_com<T>(f: impl FnOnce() -> T) -> T {
    let init = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.is_ok();
    let r = f();
    if init { unsafe { CoUninitialize(); } }
    r
}
fn text(p: windows::core::Result<PWSTR>) -> Option<String> { let p = p.ok()?; unsafe { let s = p.to_string().ok(); CoTaskMemFree(Some(p.0 as *const _)); s } }
/// everything in a folder of the shell, until `go` says stop
fn each(folder: &IShellItem, mut go: impl FnMut(IShellItem) -> bool) -> Option<()> {
    unsafe {
        let l: IEnumShellItems = folder.BindToHandler(None, &BHID_EnumItems).ok()?;
        loop {
            let (mut one, mut n) = ([None], 0u32);
            if l.Next(&mut one, Some(&mut n)).is_err() || n == 0 { return Some(()); }
            if let Some(i) = one[0].take() { if !go(i) { return Some(()); } }
        }
    }
}
/// every program Windows knows, as in Start's own list
fn read_apps() -> Vec<(String, String)> {
    with_com(|| {
        let mut v = vec![];
        if let Ok(f) = unsafe { SHGetKnownFolderItem::<IShellItem>(&FOLDERID_AppsFolder, KF_FLAG_DEFAULT, None) } {
            each(&f, |i| {
                if let (Some(n), Some(a)) = (text(unsafe { i.GetDisplayName(SIGDN_NORMALDISPLAY) }), text(unsafe { i.GetDisplayName(SIGDN_PARENTRELATIVEPARSING) })) { if !n.trim().is_empty() { v.push((n, a)); } }
                v.len() < 3000
            });
        }
        v
    })
}
fn apps() -> Vec<(String, String)> {
    if let Ok(a) = APPS.lock() { if a.0.is_some_and(|t| t.elapsed() < Duration::from_secs(120)) { return a.1.clone(); } }
    let v = read_apps();
    if let Ok(mut a) = APPS.lock() { *a = (Some(Instant::now()), v.clone()); }
    v
}

/* ---------- the window ---------- */
static AT: Mutex<Option<RECT>> = Mutex::new(None);
/// the next search opens at this button (a taskbar on another display)
pub fn ask_at(r: RECT) { if let Ok(mut a) = AT.lock() { *a = Some(r); } }
/// x, y, w, h: the search button in the page, in real pixels. data: { items, vars, theme, mode }. A second press closes it
#[tauri::command]
pub async fn desk_find(app: tauri::AppHandle, x: f64, y: f64, w: f64, h: f64, data: Value) -> Result<(), String> {
    if !desk::on() || util::now_ms().saturating_sub(HID.load(Ordering::SeqCst)) < 350 { return Ok(()); }          // this click just closed it
    TURN.fetch_add(1, Ordering::SeqCst);
    if let Ok(mut b) = BOOK.lock() { *b = data; }
    // from a taskbar on another display: beside the button there
    let there = AT.lock().ok().and_then(|mut a| a.take());
    let p = match there { Some(r) => windows::Win32::Foundation::POINT { x: r.left, y: r.top }, None => desk::at(x, y).ok_or("No window")? };
    let (w, h) = there.map(|r| ((r.right - r.left) as f64, (r.bottom - r.top) as f64)).unwrap_or((w, h));
    let (mon, k) = unsafe {
        let m = MonitorFromPoint(p, MONITOR_DEFAULTTONEAREST);
        let mut i = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
        let _ = GetMonitorInfoW(m, &mut i);
        let (mut dx, mut dy) = (96, 96);
        let _ = windows::Win32::UI::HiDpi::GetDpiForMonitor(m, windows::Win32::UI::HiDpi::MDT_EFFECTIVE_DPI, &mut dx, &mut dy);
        (i.rcMonitor, dx as f64 / 96.0)
    };
    let (sw, sh, sx, sy) = spot(desk::free(mon), RECT { left: p.x, top: p.y, right: p.x + w as i32, bottom: p.y + h as i32 }, k);
    let new = app.get_webview_window(WIN).is_none();
    let win = match app.get_webview_window(WIN) {
        Some(w) => w,
        None => {
            let w = WebviewWindowBuilder::new(&app, WIN, WebviewUrl::App("find.html".into()))
                .title("Search").decorations(false).transparent(true).resizable(false).shadow(false).always_on_top(true).skip_taskbar(true).visible(false)
                .on_navigation(|u| crate::tools::own_page(u, "/find.html")).on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                .build().map_err(|e| e.to_string())?;
            crate::webtune::setup(&w);
            w
        }
    };
    let _ = win.set_size(PhysicalSize::new(sw as u32, sh as u32));
    let _ = win.set_position(PhysicalPosition::new(sx, sy));
    let _ = win.show();
    let _ = win.set_focus();
    if !new { let _ = app.emit_to(WIN, "find:open", ()); }
    Ok(())
}
/// (width, height, x, y): beside the button, on the free part of the screen
fn spot(room: RECT, b: RECT, k: f64) -> (i32, i32, i32, i32) {
    let g = (8.0 * k) as i32;
    let (w, h) = (((SIZE.0 * k) as i32).min(room.right - room.left - 2 * g), ((SIZE.1 * k) as i32).min(room.bottom - room.top - 2 * g));
    let fit = |v: i32, len: i32, lo: i32, hi: i32| v.min(hi - len - g).max(lo + g);
    (w, h, fit(b.left - g, w, room.left, room.right), fit(b.top - g, h, room.top, room.bottom))
}
fn hide() {
    let Some(w) = util::APP.get().and_then(|a| a.get_webview_window(WIN)) else { return };
    if !w.is_visible().unwrap_or(false) { return; }
    HID.store(util::now_ms(), Ordering::SeqCst);
    ASKED.fetch_add(1, Ordering::SeqCst);
    let _ = w.hide();
    // not used for a minute: it gives its memory back
    let t = TURN.load(Ordering::SeqCst);
    tauri::async_runtime::spawn(async move { tokio::time::sleep(Duration::from_secs(60)).await; if TURN.load(Ordering::SeqCst) == t { end(); } });
}
/// app mode: no search window, and nothing of it kept
pub fn end() {
    if let Some(w) = util::APP.get().and_then(|a| a.get_webview_window(WIN)) { let _ = w.destroy(); }
    if let Ok(mut i) = ICONS.lock() { *i = None; }
    if let Ok(mut b) = BOOK.lock() { *b = Value::Null; }
}
#[tauri::command]
pub fn find_hide() { hide(); }

/* ---------- what it finds ---------- */
/// the book's list with the theme, the programs and the settings pages
#[tauri::command]
pub async fn find_list() -> Value {
    let a = tauri::async_runtime::spawn_blocking(apps).await.unwrap_or_default();
    json!({ "book": BOOK.lock().map(|b| b.clone()).unwrap_or(Value::Null), "apps": a, "pages": PAGES.iter().map(|p| json!([p.0, p.1, p.2])).collect::<Vec<_>>() })
}
/// what Windows shows for this kind of file; asks for the name only, so a file that is still in the cloud stays there
fn kind(path: &str) -> Option<String> {
    use windows::Win32::Storage::FileSystem::FILE_ATTRIBUTE_NORMAL;
    let mut i = SHFILEINFOW::default();
    unsafe {
        SHGetFileInfoW(&HSTRING::from(path), FILE_ATTRIBUTE_NORMAL, Some(&mut i), std::mem::size_of::<SHFILEINFOW>() as u32, SHGFI_ICON | SHGFI_LARGEICON | SHGFI_USEFILEATTRIBUTES);
        if i.hIcon.is_invalid() { return None; }
        let p = crate::tray::picture(i.hIcon);
        let _ = windows::Win32::UI::WindowsAndMessaging::DestroyIcon(i.hIcon);
        p
    }
}
fn png(path: &str) -> Option<String> {
    let (w, h, px) = crate::files::picture(path, 48, true).ok()?;
    let mut out = std::io::Cursor::new(vec![]);
    image::RgbaImage::from_raw(w as u32, h as u32, px)?.write_to(&mut out, image::ImageFormat::Png).ok()?;
    Some(format!("data:image/png;base64,{}", B64.encode(out.into_inner())))
}
/// pictures of programs and files that are in the list
#[tauri::command]
pub async fn find_icons(ids: Vec<String>) -> Value {
    tauri::async_runtime::spawn_blocking(move || with_com(|| {
        let mut o = serde_json::Map::new();
        for id in ids.into_iter().take(24) {
            if let Some(u) = ICONS.lock().ok().and_then(|i| i.as_ref().and_then(|i| i.get(&id).cloned())) { o.insert(id, json!(u)); continue; }
            let p = if APPS.lock().is_ok_and(|a| a.1.iter().any(|x| x.1 == id)) { format!("shell:AppsFolder\\{id}") } else if FILES.lock().is_ok_and(|f| f.contains(&id)) { id.clone() } else { continue };
            let u = png(&p).or_else(|| kind(&p)).unwrap_or_default();
            if let Ok(mut i) = ICONS.lock() { let m = i.get_or_insert_with(HashMap::new); if m.len() > 400 { m.clear(); } m.insert(id.clone(), u.clone()); }
            o.insert(id, json!(u));
        }
        Value::Object(o)
    })).await.unwrap_or_else(|_| json!({}))
}
/// the question to Windows' own index: names with all these words in them, the newest first
fn query(q: &str) -> Option<String> {
    // only letters, numbers and a few signs: nothing that means something in the question itself
    let w: Vec<String> = q.split_whitespace().map(|w| w.chars().filter(|c| c.is_alphanumeric() || "-._+&()#@".contains(*c)).collect::<String>()).filter(|w| !w.is_empty()).take(6).collect();
    if w.is_empty() { return None; }
    Some(format!("SELECT TOP 60 System.ItemPathDisplay FROM SystemIndex WHERE SCOPE='file:' AND {} ORDER BY System.DateModified DESC", w.iter().map(|w| format!("System.FileName LIKE '%{w}%'")).collect::<Vec<_>>().join(" AND ")))
}
/// each answer's path, until `go` says stop
fn ask_index(sql: &str, mut go: impl FnMut(String) -> bool) -> windows::core::Result<()> {
    use windows::core::{w, Interface, GUID};
    use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_INPROC_SERVER};
    use windows::Win32::System::Search::*;
    const DIALECT: GUID = GUID::from_u128(0xc8b521fb_5cf3_11ce_ade5_00aa0044773d);      // DBGUID_DEFAULT
    #[repr(C)]
    struct Row { status: u32, path: [u16; 800] }
    unsafe {
        let init: IDataInitialize = CoCreateInstance(&MSDAINITIALIZE, None, CLSCTX_INPROC_SERVER)?;
        let mut u = None;
        init.GetDataSource(None, CLSCTX_INPROC_SERVER.0, w!("Provider=Search.CollatorDSO;Extended Properties=\"Application=Windows\""), &IDBInitialize::IID, &mut u)?;
        let db: IDBInitialize = u.ok_or_else(windows::core::Error::empty)?.cast()?;
        db.Initialize()?;
        let cmd: ICommandText = db.cast::<IDBCreateSession>()?.CreateSession(None, &IDBCreateCommand::IID)?.cast::<IDBCreateCommand>()?.CreateCommand(None, &ICommandText::IID)?.cast()?;
        cmd.SetCommandText(&DIALECT, &HSTRING::from(sql))?;
        let mut u = None;
        cmd.Execute(None, &IRowset::IID, None, None, Some(&mut u))?;
        let rows: IRowset = u.ok_or_else(windows::core::Error::empty)?.cast()?;
        let acc: IAccessor = rows.cast()?;
        let bind = DBBINDING { iOrdinal: 1, obValue: std::mem::offset_of!(Row, path), obStatus: 0, dwPart: (DBPART_VALUE.0 | DBPART_STATUS.0) as u32, cbMaxLen: 1600, wType: DBTYPE_WSTR.0 as u16, ..Default::default() };
        let mut h = HACCESSOR::default();
        acc.CreateAccessor(DBACCESSOR_ROWDATA.0 as u32, 1, &bind, std::mem::size_of::<Row>(), &mut h, None)?;
        loop {
            let (mut row, mut n) = (0usize, 0usize);
            if rows.GetNextRows(0, 0, &mut n, &mut [&mut row]).is_err() || n == 0 { break; }
            let mut r = Row { status: 1, path: [0; 800] };
            let ok = rows.GetData(row, h, &mut r as *mut _ as *mut _).is_ok() && r.status == 0;
            let _ = rows.ReleaseRows(1, &row, std::ptr::null(), std::ptr::null_mut(), std::ptr::null_mut());
            if ok && !go(String::from_utf16_lossy(&r.path[..r.path.iter().position(|c| *c == 0).unwrap_or(0)])) { break; }
        }
        let _ = acc.ReleaseAccessor(h, None);
    }
    Ok(())
}
/// files and folders with these words in the name, from Windows' own index
fn read_files(q: &str, go: impl Fn() -> bool) -> Vec<Value> {
    let Some(sql) = query(q) else { return vec![] };
    let home = dirs::home_dir().map(|h| h.display().to_string()).unwrap_or_default();
    let mut v = vec![];
    let _ = with_com(|| ask_index(&sql, |p| {
        let low = p.to_lowercase();
        if !["\\appdata\\", "\\node_modules\\", "\\start menu\\", "\\."].iter().any(|x| low.contains(x)) {
            let b = std::path::Path::new(&p);
            let d = b.parent().map(|d| d.display().to_string()).unwrap_or_default();
            v.push(json!({ "p": p, "n": b.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(), "d": d.strip_prefix(&home).filter(|_| !home.is_empty()).map(|r| format!("~{r}")).unwrap_or(d.clone()) }));
        }
        v.len() < 8 && go()
    }));
    v
}
#[tauri::command]
pub async fn find_files(q: String) -> Value {
    let me = ASKED.fetch_add(1, Ordering::SeqCst) + 1;
    let q: String = q.chars().take(80).collect();
    if q.trim().chars().count() < 2 { return json!([]); }
    let v = tauri::async_runtime::spawn_blocking(move || read_files(&q, || ASKED.load(Ordering::SeqCst) == me)).await.unwrap_or_default();
    if ASKED.load(Ordering::SeqCst) != me { return Value::Null; }          // you typed on
    if let Ok(mut f) = FILES.lock() { *f = v.iter().filter_map(|x| x["p"].as_str().map(String::from)).collect(); }
    json!(v)
}
/// book | app | page | file | folder (where a file lies) | web
#[tauri::command]
pub async fn find_open(kind: String, id: String) -> Result<(), String> {
    let mine = |id: &str| FILES.lock().is_ok_and(|f| f.iter().any(|x| x == id));
    match kind.as_str() {
        "book" => { let n: u32 = id.parse().map_err(|_| "Unknown")?; desk::raise(); util::emit("find:go", n); }
        "app" if APPS.lock().is_ok_and(|a| a.1.iter().any(|x| x.1 == id)) => go(format!("shell:AppsFolder\\{id}"), String::new()).await?,
        "page" if PAGES.iter().any(|p| p.1 == id) => go(id, String::new()).await?,
        "file" if mine(&id) => go(id, String::new()).await?,
        "folder" if mine(&id) => go("explorer.exe".into(), format!("/select,\"{id}\"")).await?,
        _ => return Err("It is not in the list any more".into()),
    }
    hide();
    Ok(())
}
async fn go(f: String, a: String) -> Result<(), String> { tauri::async_runtime::spawn_blocking(move || with_com(|| util::shell_open(&f, &a))).await.map_err(|e| e.to_string())? }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stays_on_the_free_part_of_the_screen() {
        let room = RECT { left: 58, top: 0, right: 1920, bottom: 1080 };
        for (x, y) in [(0, 20), (1900, 1060), (900, 0)] {
            let (w, h, l, t) = spot(room, RECT { left: x, top: y, right: x + 38, bottom: y + 38 }, 1.0);
            assert!(l >= 66 && t >= 8 && l + w <= 1912 && t + h <= 1072, "{x} {y}: {l} {t} {w} {h}");
        }
        let (w, h, ..) = spot(RECT { left: 0, top: 0, right: 500, bottom: 400 }, RECT::default(), 2.0);
        assert!(w <= 468 && h <= 368);
    }
    #[test]
    fn the_question_to_windows_is_safe() {
        let q = query("a' OR %_[x] 'rapport 2026.docx").unwrap();
        assert!(q.contains("LIKE '%rapport%'") && q.contains("'%2026.docx%'") && !q.contains("a'") && q.matches('\'').count() % 2 == 0, "{q}");
        assert!(query("'' %").is_none());
    }
    #[test]
    #[ignore]
    fn live_find() {
        let t = Instant::now(); let a = read_apps(); println!("{} programs in {:?}", a.len(), t.elapsed()); assert!(a.len() > 5);
        let t = Instant::now(); println!("icon {} in {:?}", with_com(|| png(&format!("shell:AppsFolder\\{}", a[0].1))).map(|s| s.len()).unwrap_or(0), t.elapsed());
        for q in ["windows", "readme", "doc"] { let t = Instant::now(); let v = read_files(q, || true); assert!(with_com(|| kind("C:\\a.jpg")).is_some()); println!("{q}: {} files in {:?}", v.len(), t.elapsed()); }
    }
}
