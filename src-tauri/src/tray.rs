//! Desktop mode: the rest of the taskbar.
//! 1. The small icons beside the clock. Programs hand theirs to the window named "Shell_TrayWnd". In desktop mode the book has one
//!    too, in front of Windows' own: it reads what comes in and passes everything on, so Windows' taskbar stays up to date and is
//!    complete again the moment the book lets go. The same way other taskbars for Windows do it.
//! 2. The programs pinned to the taskbar, the menu of a program, and a program that asks for attention.
use crate::{desk, util};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicIsize, AtomicU32, Ordering};
use std::sync::Mutex;
use windows::core::{w, HSTRING};
use windows::Win32::Foundation::*;
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::System::DataExchange::COPYDATASTRUCT;
use windows::Win32::UI::WindowsAndMessaging::*;
use winreg::{enums::*, RegKey};

struct Icon { id: u32, win: isize, uid: u32, guid: [u8; 16], call: u32, ver: u32, tip: String, hidden: bool, pic: String, exe: String, up: bool }
static LIST: Mutex<Vec<Icon>> = Mutex::new(Vec::new());
static DIRTY: AtomicBool = AtomicBool::new(false);
static THREAD: AtomicU32 = AtomicU32::new(0);
static OURS: AtomicIsize = AtomicIsize::new(0);
static REAL: AtomicIsize = AtomicIsize::new(0);
static HOOK: AtomicU32 = AtomicU32::new(0);
static FLASH: Mutex<Vec<isize>> = Mutex::new(Vec::new());
/// the icon that was pressed last and where it is on the screen (programs ask, to put their window beside it)
static SPOT: Mutex<Option<(u32, RECT)>> = Mutex::new(None);
static NEXT: AtomicI32 = AtomicI32::new(1);

/* ---------- what a program sends (the same layout for 32 and 64 bit programs) ---------- */
struct Note { what: u32, win: isize, uid: u32, flags: u32, call: u32, icon: isize, tip: String, state: u32, mask: u32, ver: u32, guid: [u8; 16] }
fn parse(b: &[u8]) -> Option<Note> {
    let n = |o: usize| b.get(o..o + 4).map(|x| u32::from_le_bytes([x[0], x[1], x[2], x[3]]));
    if n(0)? != 0x3475_3423 { return None; }
    let text = |o: usize, chars: usize| { let v: Vec<u16> = b.get(o..).unwrap_or(&[]).chunks_exact(2).take(chars).map(|c| u16::from_le_bytes([c[0], c[1]])).take_while(|c| *c != 0).collect(); String::from_utf16_lossy(&v) };
    let size = n(8)? as usize;
    Some(Note {
        what: n(4)?, win: n(12)? as i32 as isize, uid: n(16)?, flags: n(20)?, call: n(24)?, icon: n(28)? as i32 as isize, tip: text(32, if size > 160 { 128 } else { 64 }),
        state: n(288).unwrap_or(0), mask: n(292).unwrap_or(0), ver: n(808).unwrap_or(0), guid: b.get(944..960).and_then(|g| g.try_into().ok()).unwrap_or([0; 16])
    })
}
/// Windows' own symbols (sound, network, battery …): the book has a button for those
fn of_windows(g: &[u8; 16]) -> bool { let a = u32::from_le_bytes([g[0], g[1], g[2], g[3]]); a >> 8 == 0x78_20AE && g[4..8] == [0xE3, 0x23, 0x29, 0x42] && a & 0xFF != 0x78 }

/// an icon as a PNG, drawn on black and on white so that see-through parts are right for every kind of icon
pub fn picture(h: HICON) -> Option<String> {
    const N: i32 = 32;
    unsafe {
        let dc = CreateCompatibleDC(None);
        let bi = BITMAPINFO { bmiHeader: BITMAPINFOHEADER { biSize: 40, biWidth: N, biHeight: -N, biPlanes: 1, biBitCount: 32, ..Default::default() }, ..Default::default() };
        let mut bits = std::ptr::null_mut();
        let Ok(b) = CreateDIBSection(Some(dc), &bi, DIB_RGB_COLORS, &mut bits, None, 0) else { let _ = DeleteDC(dc); return None };
        let old = SelectObject(dc, b.into());
        let px = std::slice::from_raw_parts_mut(bits as *mut u8, (N * N * 4) as usize);
        let mut on = |c: u8| { px.fill(c); let ok = DrawIconEx(dc, 0, 0, h, N, N, 0, None, DI_NORMAL).is_ok(); let _ = GdiFlush(); ok.then(|| px.to_vec()) };
        let (k, wh) = (on(0), on(255));
        SelectObject(dc, old);
        let _ = DeleteObject(b.into());
        let _ = DeleteDC(dc);
        let (k, wh) = (k?, wh?);
        let mut i = image::RgbaImage::new(N as u32, N as u32);
        for (n, p) in i.pixels_mut().enumerate() {
            let o = n * 4;
            let a = (0..3).map(|c| 255 - (wh[o + c] as i32 - k[o + c] as i32).clamp(0, 255)).max().unwrap_or(0);
            let c = |v: u8| if a == 0 { 0 } else { (v as i32 * 255 / a).min(255) as u8 };
            *p = image::Rgba([c(k[o + 2]), c(k[o + 1]), c(k[o]), a as u8]);
        }
        let mut out = std::io::Cursor::new(vec![]);
        i.write_to(&mut out, image::ImageFormat::Png).ok()?;
        Some(format!("data:image/png;base64,{}", B64.encode(out.into_inner())))
    }
}
/// did you put this one on the taskbar itself (and not behind the arrow)? Windows keeps that
fn promoted(exe: &str, uid: u32, guid: &[u8; 16]) -> bool {
    let name = |p: &str| p.rsplit(['\\', '/']).next().unwrap_or("").to_lowercase();
    let g = (*guid != [0; 16]).then(|| format!("{{{:08X}-{:04X}-{:04X}-{:02X}{:02X}-{:02X}{:02X}{:02X}{:02X}{:02X}{:02X}}}", u32::from_le_bytes([guid[0], guid[1], guid[2], guid[3]]), u16::from_le_bytes([guid[4], guid[5]]), u16::from_le_bytes([guid[6], guid[7]]),
        guid[8], guid[9], guid[10], guid[11], guid[12], guid[13], guid[14], guid[15]));
    let Ok(k) = RegKey::predef(HKEY_CURRENT_USER).open_subkey(r"Control Panel\NotifyIconSettings") else { return false };
    k.enum_keys().flatten().filter_map(|n| k.open_subkey(n).ok()).any(|k| {
        k.get_value::<u32, _>("IsPromoted").unwrap_or(0) == 1 && match &g {
            Some(g) => k.get_value::<String, _>("IconGuid").is_ok_and(|x| x.eq_ignore_ascii_case(g)),
            None => k.get_value::<u32, _>("UID").ok() == Some(uid) && k.get_value::<String, _>("ExecutablePath").is_ok_and(|x| name(&x) == name(exe)),
        }
    })
}
/// keep what came in. True when the book has the icon now
fn take(n: &Note, pic: Option<String>) -> bool {
    if n.flags & 0x20 != 0 && of_windows(&n.guid) { return false; }
    let Ok(mut l) = LIST.lock() else { return false };
    let at = l.iter().position(|i| if n.flags & 0x20 != 0 && n.guid != [0; 16] { i.guid == n.guid } else { i.win == n.win && i.uid == n.uid });
    if n.what == 2 { if let Some(i) = at { l.remove(i); DIRTY.store(true, Ordering::SeqCst); } return at.is_some(); }
    if n.what > 4 || n.what == 3 { return at.is_some(); }
    let at = match at {
        Some(i) => i,
        None if n.what == 4 => return false,
        None => {
            let (h, mut pid) = (HWND(n.win as *mut _), 0);
            unsafe { GetWindowThreadProcessId(h, Some(&mut pid)); }
            if pid == 0 { return false; }
            let guid = if n.flags & 0x20 != 0 { n.guid } else { [0; 16] };
            let exe = crate::games::proc_path(pid).unwrap_or_default();
            let up = promoted(&exe, n.uid, &guid);
            l.push(Icon { id: NEXT.fetch_add(1, Ordering::SeqCst) as u32, win: n.win, uid: n.uid, guid, call: 0, ver: 0, tip: String::new(), hidden: false, pic: String::new(), exe, up });
            l.len() - 1
        }
    };
    let i = &mut l[at];
    if n.what == 4 { i.ver = n.ver; return true; }
    let was = (i.tip.clone(), i.hidden, i.pic.len(), i.win);
    i.win = n.win;
    if n.flags & 1 != 0 { i.call = n.call; }
    let new = pic.filter(|p| *p != i.pic);
    let changed = new.is_some();
    if let Some(p) = new { i.pic = p; }
    if n.flags & 4 != 0 { i.tip = n.tip.clone(); }
    if n.flags & 8 != 0 && n.mask & 1 != 0 { i.hidden = n.state & 1 != 0; }
    if changed || was != (i.tip.clone(), i.hidden, i.pic.len(), i.win) { DIRTY.store(true, Ordering::SeqCst); }
    true
}
fn shown() -> Value {
    let l = LIST.lock().map(|l| l.iter().filter(|i| !i.hidden && !i.pic.is_empty() && i.call != 0).map(|i| json!({ "id": i.id, "tip": i.tip, "pic": i.pic, "up": i.up, "exe": i.exe })).collect::<Vec<_>>()).unwrap_or_default();
    json!(l)
}

/* ---------- the window in front of Windows' own ---------- */
/// Windows' own taskbar, not the book's stand-in
pub fn real() -> Option<HWND> {
    let h = HWND(REAL.load(Ordering::SeqCst) as *mut _);
    if !h.is_invalid() && unsafe { IsWindow(Some(h)) }.as_bool() { return Some(h); }
    let mut a = None;
    unsafe {
        while let Ok(h) = FindWindowExW(None, a, w!("Shell_TrayWnd"), None) {
            let mut pid = 0;
            GetWindowThreadProcessId(h, Some(&mut pid));
            if pid != std::process::id() { REAL.store(h.0 as isize, Ordering::SeqCst); return Some(h); }
            a = Some(h);
        }
    }
    None
}
fn pass(m: u32, wp: WPARAM, lp: LPARAM) -> isize {
    let Some(r) = real() else { return 0 };
    let mut o = 0usize;
    unsafe { let _ = SendMessageTimeoutW(r, m, wp, lp, SMTO_ABORTIFHUNG, 3000, Some(&mut o)); }
    o as isize
}
unsafe extern "system" fn proc(h: HWND, m: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    unsafe {
        match m {
            WM_COPYDATA if lp.0 != 0 => {
                let c = &*(lp.0 as *const COPYDATASTRUCT);
                let b = if c.lpData.is_null() { &[][..] } else { std::slice::from_raw_parts(c.lpData as *const u8, (c.cbData as usize).min(4096)) };
                if c.dwData == 1 {
                    let Some(n) = parse(b) else { return LRESULT(pass(m, wp, lp)) };
                    let pic = if n.what < 2 && n.flags & 2 != 0 && n.icon != 0 { picture(HICON(n.icon as *mut _)) } else { None };
                    let mine = take(&n, pic);
                    let r = pass(m, wp, lp);
                    return LRESULT(if r == 0 && mine && n.what != 2 { 1 } else { r });
                }
                if c.dwData == 3 && b.len() >= 24 {                        // "where is my icon?"
                    let n = |o: usize| u32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]);
                    let at = SPOT.lock().ok().and_then(|s| *s);
                    if let (Some((id, r)), Ok(l)) = (at, LIST.lock()) {
                        let g = b.get(24..40).filter(|g| g.iter().any(|x| *x != 0));
                        if l.iter().any(|i| i.id == id && match g { Some(g) => i.guid == *g, None => i.win == n(16) as i32 as isize && i.uid == n(20) }) {
                            let (x, y) = if n(4) == 1 { (r.left, r.top) } else { (r.right - r.left, r.bottom - r.top) };
                            return LRESULT(((y as u16 as isize) << 16) | x as u16 as isize);
                        }
                    }
                }
                LRESULT(pass(m, wp, lp))
            }
            // once more for programs that were busy with the new theme when the first call came
            WM_TIMER if wp.0 == 2 => { let _ = KillTimer(Some(h), 2); let _ = SendNotifyMessageW(HWND_BROADCAST, RegisterWindowMessageW(w!("TaskbarCreated")), WPARAM(0), LPARAM(0)); LRESULT(0) }
            WM_TIMER => { tick(h); LRESULT(0) }
            WM_NCHITTEST => LRESULT(HTTRANSPARENT as isize),
            _ if m != 0 && m == HOOK.load(Ordering::SeqCst) => {
                if wp.0 == 0x8006 { if let Ok(mut f) = FLASH.lock() { if !f.contains(&lp.0) { f.push(lp.0); } } }
                LRESULT(0)
            }
            _ if m == WM_COMMAND || m >= WM_USER => LRESULT(pass(m, wp, lp)),
            _ => DefWindowProcW(h, m, wp, lp),
        }
    }
}
fn tick(h: HWND) {
    unsafe {
        // Windows lifts its own taskbar now and then: the stand-in goes in front again
        if FindWindowW(w!("Shell_TrayWnd"), None).is_ok_and(|f| f != h) { let _ = SetWindowPos(h, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE); }
        if let Ok(mut l) = LIST.lock() { let n = l.len(); l.retain(|i| IsWindow(Some(HWND(i.win as *mut _))).as_bool()); if l.len() != n { DIRTY.store(true, Ordering::SeqCst); } }
    }
    if DIRTY.swap(false, Ordering::SeqCst) { util::emit("desk:tray", shown()); }
}
pub fn start() {
    if THREAD.load(Ordering::SeqCst) != 0 { return; }
    std::thread::spawn(|| unsafe {
        let class = WNDCLASSW { lpfnWndProc: Some(proc), lpszClassName: w!("Shell_TrayWnd"), ..Default::default() };
        let part = WNDCLASSW { lpfnWndProc: Some(plain), lpszClassName: w!("TrayNotifyWnd"), ..Default::default() };
        RegisterClassW(&class); RegisterClassW(&part);
        let r = real().map(|h| { let mut r = RECT::default(); let _ = GetWindowRect(h, &mut r); r }).unwrap_or_default();
        let Ok(h) = CreateWindowExW(WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, w!("Shell_TrayWnd"), w!(""), WS_POPUP | WS_CLIPCHILDREN | WS_CLIPSIBLINGS, r.left, r.top, r.right - r.left, r.bottom - r.top, None, None, None, None) else { return };
        let _ = CreateWindowExW(Default::default(), w!("TrayNotifyWnd"), w!(""), WS_CHILD, 0, 0, 1, 1, Some(h), None, None, None);
        THREAD.store(windows::Win32::System::Threading::GetCurrentThreadId(), Ordering::SeqCst);
        OURS.store(h.0 as isize, Ordering::SeqCst);
        let _ = ChangeWindowMessageFilterEx(h, WM_COPYDATA, MSGFLT_ALLOW, None);
        HOOK.store(RegisterWindowMessageW(w!("SHELLHOOK")), Ordering::SeqCst);
        let _ = RegisterShellHookWindow(h);
        let _ = SetWindowPos(h, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        // "there is a new taskbar": every program hands in its icon again
        let _ = SendNotifyMessageW(HWND_BROADCAST, RegisterWindowMessageW(w!("TaskbarCreated")), WPARAM(0), LPARAM(0));
        SetTimer(Some(h), 1, 300, None);
        SetTimer(Some(h), 2, 6000, None);
        let mut m = MSG::default();
        while GetMessageW(&mut m, None, 0, 0).as_bool() { DispatchMessageW(&m); }
        let _ = DeregisterShellHookWindow(h);
        OURS.store(0, Ordering::SeqCst);
        let _ = DestroyWindow(h);
        if let Ok(mut l) = LIST.lock() { l.clear(); }
        if let Ok(mut f) = FLASH.lock() { f.clear(); }
        THREAD.store(0, Ordering::SeqCst);
        if desk::on() { start(); }                                         // off and on again just now
    });
}
unsafe extern "system" fn plain(h: HWND, m: u32, w: WPARAM, l: LPARAM) -> LRESULT { unsafe { DefWindowProcW(h, m, w, l) } }
pub fn stop() { let t = THREAD.load(Ordering::SeqCst); if t != 0 { unsafe { let _ = PostThreadMessageW(t, WM_QUIT, WPARAM(0), LPARAM(0)); } } }
/// programs that ask for attention; the one in front has it
pub fn calls(front: isize) -> Vec<isize> { FLASH.lock().map(|mut f| { f.retain(|h| *h != front && unsafe { IsWindow(Some(HWND(*h as *mut _))) }.as_bool()); f.clone() }).unwrap_or_default() }

#[tauri::command]
pub async fn desk_tray() -> Value { shown() }

/// what: left | right | double | over. x, y, w, h: the icon's place in the page, in real pixels
#[tauri::command]
pub async fn desk_tray_do(id: u32, what: String, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    let (win, uid, call, ver) = LIST.lock().ok().and_then(|l| l.iter().find(|i| i.id == id).map(|i| (i.win, i.uid, i.call, i.ver))).ok_or("It is gone already")?;
    let p = desk::at(x, y).ok_or("No window")?;
    if let Ok(mut s) = SPOT.lock() { *s = Some((id, RECT { left: p.x, top: p.y, right: p.x + w.clamp(1.0, 200.0) as i32, bottom: p.y + h.clamp(1.0, 200.0) as i32 })); }
    let hw = HWND(win as *mut _);
    let list: &[u32] = match what.as_str() {
        "left" => &[WM_LBUTTONDOWN, WM_LBUTTONUP, WM_USER],                // the last one: "chosen", for newer programs
        "right" => &[WM_RBUTTONDOWN, WM_RBUTTONUP, WM_CONTEXTMENU],
        "double" => &[WM_LBUTTONDBLCLK, WM_LBUTTONUP],
        "over" => &[WM_MOUSEMOVE],
        _ => return Err("Unknown".into()),
    };
    unsafe {
        let mut pid = 0;
        GetWindowThreadProcessId(hw, Some(&mut pid));
        if what != "over" { let _ = AllowSetForegroundWindow(pid); }
        let mut c = POINT::default();
        let _ = GetCursorPos(&mut c);
        for m in list {
            if matches!(*m, WM_USER | WM_CONTEXTMENU) && ver < 3 { continue; }
            let (wp, lp) = if ver >= 4 { ((c.x as u16 as usize) | (c.y as u16 as usize) << 16, (*m as isize & 0xFFFF) | (uid as u16 as isize) << 16) } else { (uid as usize, *m as isize) };
            SendNotifyMessageW(hw, call, WPARAM(wp), LPARAM(lp)).map_err(|e| if e.code() == E_ACCESSDENIED { "This program runs as administrator and takes no clicks from the book".to_string() } else { e.message().to_string() })?;
        }
    }
    Ok(())
}

/* ---------- pinned to the taskbar ---------- */
fn pin_dir() -> Option<PathBuf> { dirs::config_dir().map(|d| d.join(r"Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar")) }
fn target(lnk: &std::path::Path) -> String {
    use windows::core::Interface;
    use windows::Win32::System::Com::*;
    use windows::Win32::UI::Shell::{IShellLinkW, ShellLink};
    unsafe {
        let init = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
        let r = (|| -> windows::core::Result<String> {
            let l: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
            l.cast::<IPersistFile>()?.Load(&HSTRING::from(lnk), STGM_READ)?;
            let mut b = [0u16; 600];
            l.GetPath(&mut b, std::ptr::null_mut(), 0)?;
            Ok(String::from_utf16_lossy(&b[..b.iter().position(|c| *c == 0).unwrap_or(0)]))
        })();
        if init { CoUninitialize(); }
        r.unwrap_or_default()
    }
}
/// in the order they stand on Windows' taskbar
fn pins() -> Vec<Value> {
    let Some(d) = pin_dir() else { return vec![] };
    let order: Vec<u8> = RegKey::predef(HKEY_CURRENT_USER).open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Explorer\Taskband").and_then(|k| k.get_raw_value("Favorites")).map(|v| v.bytes.to_vec()).unwrap_or_default();
    let place = |f: &str| { let w: Vec<u8> = f.encode_utf16().flat_map(u16::to_le_bytes).collect(); order.windows(w.len().max(1)).position(|x| x == w) };
    let mut v: Vec<(usize, Value)> = std::fs::read_dir(d).into_iter().flatten().flatten().filter_map(|e| {
        let (p, f) = (e.path(), e.file_name().to_string_lossy().to_string());
        if !f.to_lowercase().ends_with(".lnk") { return None; }
        let at = place(&f);
        if at.is_none() && !order.is_empty() { return None; }              // left behind by something that is not pinned any more
        let mut exe = target(&p);
        let name = f[..f.len() - 4].to_string();
        if exe.is_empty() && f.eq_ignore_ascii_case("File Explorer.lnk") { exe = format!(r"{}\explorer.exe", std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into())); }
        Some((at.unwrap_or(usize::MAX), json!({ "lnk": p, "name": name, "exe": exe })))
    }).collect();
    v.sort_by_key(|x| x.0);
    v.into_iter().map(|x| x.1).collect()
}
#[tauri::command]
pub async fn desk_pins() -> Value { tauri::async_runtime::spawn_blocking(|| json!(pins())).await.unwrap_or_else(|_| json!([])) }
#[tauri::command]
pub async fn desk_pin(lnk: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || { if !pins().iter().any(|p| p["lnk"].as_str() == Some(lnk.as_str())) { return Err("It is not pinned any more".to_string()); } util::shell_open(&lnk, "") }).await.map_err(|e| e.to_string())?
}

/* ---------- the menu of a program in the bar ---------- */
/// a small Windows menu at the mouse; gives the number of what was chosen (0: nothing)
fn menu(items: &[(usize, &str)], dark: bool) -> usize {
    static BUSY: AtomicBool = AtomicBool::new(false);
    if BUSY.swap(true, Ordering::SeqCst) { return 0; }
    let r = unsafe { ask(items, dark) };
    BUSY.store(false, Ordering::SeqCst);
    r
}
unsafe fn ask(items: &[(usize, &str)], dark: bool) -> usize {
    use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
    unsafe {
        // dark menus in dark themes: Windows has the switch, without a name
        if let Ok(ux) = LoadLibraryW(w!("uxtheme.dll")) {
            let f = |n: usize| GetProcAddress(ux, windows::core::PCSTR(n as *const u8));
            if let (Some(mode), Some(flush)) = (f(135), f(136)) {
                let mode: extern "system" fn(i32) -> i32 = std::mem::transmute(mode);
                let flush: extern "system" fn() = std::mem::transmute(flush);
                mode(if dark { 2 } else { 3 }); flush();
            }
        }
        let Ok(own) = CreateWindowExW(WS_EX_TOOLWINDOW, w!("STATIC"), w!(""), WS_POPUP, 0, 0, 0, 0, None, None, None, None) else { return 0 };
        let mut r = 0;
        if let Ok(m) = CreatePopupMenu() {
            for (n, t) in items { let _ = if t.is_empty() { AppendMenuW(m, MF_SEPARATOR, 0, None) } else { AppendMenuW(m, MF_STRING, *n, &HSTRING::from(*t)) }; }
            let mut p = POINT::default();
            let _ = GetCursorPos(&mut p);
            let _ = SetForegroundWindow(own);
            r = TrackPopupMenu(m, TPM_RETURNCMD | TPM_RIGHTBUTTON, p.x, p.y, None, own, None).0 as usize;
            let _ = DestroyMenu(m);
        }
        let _ = DestroyWindow(own);
        r
    }
}
/// right click on a program in the bar. wins: its open windows; lnk: its pin, or exe: the program itself
#[tauri::command]
pub async fn desk_menu(wins: Vec<String>, lnk: String, exe: String, dark: bool) -> Result<String, String> {
    let n = tauri::async_runtime::spawn_blocking(move || {
        let open = if wins.is_empty() { "Open" } else { "New window" };
        let all = format!("Close all {} windows", wins.len());
        let mut l: Vec<(usize, &str)> = vec![];
        if !lnk.is_empty() || !exe.is_empty() { l.push((1, open)); }
        if !wins.is_empty() { if !l.is_empty() { l.push((0, "")); } l.push((2, "Show")); l.push((3, "Minimise")); l.push((4, "Close window")); }
        if wins.len() > 1 { l.push((5, &all)); }
        menu(&l, dark)
    }).await.map_err(|e| e.to_string())?;
    Ok(["", "open", "show", "min", "close", "all"].get(n).unwrap_or(&"").to_string())
}
/// another window of a program that is open now (only of one the book lists)
#[tauri::command]
pub async fn desk_again(id: String) -> Result<(), String> { tauri::async_runtime::spawn_blocking(move || util::shell_open(&desk::exe_of(&id)?, "")).await.map_err(|e| e.to_string())? }

/* ---------- the language of the keyboard ---------- */
/// "ENG", and only when there is more than one to choose from
pub fn language(front: HWND) -> Option<String> {
    use windows::Win32::Globalization::GetLocaleInfoW;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetKeyboardLayout, GetKeyboardLayoutList};
    unsafe {
        if GetKeyboardLayoutList(None) < 2 { return None; }
        let id = GetKeyboardLayout(GetWindowThreadProcessId(front, None)).0 as usize & 0xFFFF;
        let mut b = [0u16; 16];
        let n = GetLocaleInfoW(id as u32, 3, Some(&mut b));                // LOCALE_SABBREVLANGNAME
        (n > 1).then(|| String::from_utf16_lossy(&b[..n as usize - 1]))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn sent(what: u32, win: u32, uid: u32, flags: u32, tip: &str) -> Vec<u8> {
        let mut b = vec![0u8; 964];
        for (o, v) in [(0, 0x3475_3423), (4, what), (8, 956), (12, win), (16, uid), (20, flags), (24, 0x8001u32)] { b[o..o + 4].copy_from_slice(&v.to_le_bytes()); }
        for (i, c) in tip.encode_utf16().enumerate() { b[32 + i * 2..34 + i * 2].copy_from_slice(&c.to_le_bytes()); }
        b
    }
    #[test]
    fn reads_what_programs_send() {
        let n = parse(&sent(0, 77, 5, 7, "Música · 3")).unwrap();
        assert_eq!((n.what, n.win, n.uid, n.call, n.tip.as_str()), (0, 77, 5, 0x8001, "Música · 3"));
        assert!(parse(&[1, 2, 3]).is_none());
        let volume = [0x73, 0xAE, 0x20, 0x78, 0xE3, 0x23, 0x29, 0x42, 0x82, 0xC1, 0xE4, 0x1C, 0xB6, 0x7D, 0x5B, 0x9C];
        assert!(of_windows(&volume));
        let mut usb = volume; usb[0] = 0x78;
        assert!(!of_windows(&usb) && !of_windows(&[0; 16]));
    }
    #[test]
    fn an_icon_becomes_a_picture() {
        let h = unsafe { LoadIconW(None, IDI_INFORMATION) }.unwrap();
        let p = picture(h).unwrap();
        let i = image::load_from_memory(&B64.decode(p.split(',').nth(1).unwrap()).unwrap()).unwrap().to_rgba8();
        assert_eq!(i.get_pixel(0, 0).0[3], 0);
        assert!(i.pixels().filter(|p| p.0[3] > 200).count() > 300);
    }
}
