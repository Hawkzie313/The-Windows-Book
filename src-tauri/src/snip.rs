//! Software › Screenshots: the book's own snipping tool.
//! An area (the same dimmed picker as the OCR translator), the screen under the mouse, or all screens.
//! Saved as PNG in a folder you choose (Pictures\Screenshots\The Windows Book by default) and copied to the
//! clipboard; the history is the PNG files in that folder. A keybind ("Screenshots: take a screenshot",
//! set on the Keybinds page) works anywhere, also while the book is in the tray.

use crate::{shell, tools, util};
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

/* ---------- settings (snip.json) ---------- */
static CFG: Lazy<Mutex<Value>> = Lazy::new(|| {
    let v: Value = std::fs::read_to_string(util::data_file("snip.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(json!({}));
    Mutex::new(v)
});
fn cfg() -> Value { CFG.lock().map(|c| c.clone()).unwrap_or(json!({})) }
fn set_cfg(k: &str, v: Value) {
    if let Ok(mut c) = CFG.lock() {
        if !c.is_object() { *c = json!({}); }
        c[k] = v;
        let _ = util::write_atomic(&util::data_file("snip.json"), c.to_string().as_bytes());
    }
}
pub fn folder() -> PathBuf {
    let c = cfg();
    if let Some(p) = c["folder"].as_str().map(PathBuf::from).filter(|p| p.is_absolute() && p.is_dir()) { return p; }
    let pics = dirs::picture_dir().unwrap_or_else(|| dirs::home_dir().unwrap_or_default().join("Pictures"));
    let d = pics.join("Screenshots").join("The Windows Book");
    let _ = std::fs::create_dir_all(&d);
    d
}
fn thumbs() -> PathBuf { let d = util::data_dir().join("snip-thumbs"); let _ = std::fs::create_dir_all(&d); d }
/// a file name of ours: no folders, a .png
fn ok_name(n: &str) -> bool {
    !n.is_empty() && n.len() <= 160 && n.to_lowercase().ends_with(".png") && !n.contains(['/', '\\', ':', '*', '?', '"', '<', '>', '|']) && !n.starts_with('.') && !n.contains("..")
}

/* ---------- PNG (no extra crates: zlib from flate2) ---------- */
fn chunk(out: &mut Vec<u8>, kind: &[u8; 4], data: &[u8]) {
    out.extend_from_slice(&(data.len() as u32).to_be_bytes());
    out.extend_from_slice(kind);
    out.extend_from_slice(data);
    let mut c = flate2::Crc::new();
    c.update(kind);
    c.update(data);
    out.extend_from_slice(&c.sum().to_be_bytes());
}
/// BGRA pixels (top row first) → PNG bytes (RGB, "Sub" filter on each row)
pub fn png(bgra: &[u8], w: u32, h: u32) -> Vec<u8> {
    use std::io::Write;
    let mut raw = Vec::with_capacity((w as usize * 3 + 1) * h as usize);
    for y in 0..h as usize {
        raw.push(1u8);
        let row = &bgra[y * w as usize * 4..(y + 1) * w as usize * 4];
        let mut prev = [0u8; 3];
        for px in row.chunks_exact(4) {
            let cur = [px[2], px[1], px[0]];
            raw.extend_from_slice(&[cur[0].wrapping_sub(prev[0]), cur[1].wrapping_sub(prev[1]), cur[2].wrapping_sub(prev[2])]);
            prev = cur;
        }
    }
    let mut z = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::new(6));
    let _ = z.write_all(&raw);
    let idat = z.finish().unwrap_or_default();
    let mut out = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
    let mut ihdr = Vec::with_capacity(13);
    ihdr.extend_from_slice(&w.to_be_bytes());
    ihdr.extend_from_slice(&h.to_be_bytes());
    ihdr.extend_from_slice(&[8, 2, 0, 0, 0]);
    chunk(&mut out, b"IHDR", &ihdr);
    chunk(&mut out, b"IDAT", &idat);
    chunk(&mut out, b"IEND", &[]);
    out
}
/// a small copy for the history (box average, at most 360 px wide)
fn shrink(bgra: &[u8], w: u32, h: u32, max_w: u32) -> (Vec<u8>, u32, u32) {
    if w <= max_w { return (bgra.to_vec(), w, h); }
    let f = w as f64 / max_w as f64;
    let (nw, nh) = (max_w, ((h as f64 / f).round() as u32).max(1));
    let mut out = vec![0u8; (nw * nh * 4) as usize];
    for y in 0..nh {
        let (y0, y1) = (((y as f64) * f) as u32, (((y + 1) as f64 * f) as u32).min(h).max(((y as f64) * f) as u32 + 1));
        for x in 0..nw {
            let (x0, x1) = (((x as f64) * f) as u32, (((x + 1) as f64 * f) as u32).min(w).max(((x as f64) * f) as u32 + 1));
            let mut acc = [0u32; 4];
            let mut n = 0u32;
            for yy in y0..y1 { for xx in x0..x1 { let i = ((yy * w + xx) * 4) as usize; for k in 0..4 { acc[k] += bgra[i + k] as u32; } n += 1; } }
            let o = ((y * nw + x) * 4) as usize;
            for k in 0..4 { out[o + k] = (acc[k] / n.max(1)) as u8; }
        }
    }
    (out, nw, nh)
}

/* ---------- clipboard: the picture as a bitmap (every app) and as PNG (apps that keep it sharp) ---------- */
pub fn to_clipboard(bgra: &[u8], w: u32, h: u32, png_bytes: &[u8]) -> bool {
    use windows::Win32::Foundation::{GlobalFree, HANDLE, HGLOBAL};
    use windows::Win32::Graphics::Gdi::{BITMAPINFOHEADER, BI_RGB};
    use windows::Win32::System::DataExchange::*;
    use windows::Win32::System::Memory::*;
    unsafe fn put(fmt: u32, bytes: &[u8]) -> bool {
        let Ok(g) = GlobalAlloc(GMEM_MOVEABLE, bytes.len()) else { return false };
        let p = GlobalLock(g) as *mut u8;
        if p.is_null() { let _ = GlobalFree(Some(g)); return false; }
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), p, bytes.len());
        let _ = GlobalUnlock(g);
        if SetClipboardData(fmt, Some(HANDLE(g.0))).is_err() { let _ = GlobalFree(Some(HGLOBAL(g.0))); return false; }
        true
    }
    unsafe {
        let mut opened = false;
        for _ in 0..10 { if OpenClipboard(None).is_ok() { opened = true; break; } std::thread::sleep(Duration::from_millis(30)); }
        if !opened { return false; }
        let _ = EmptyClipboard();
        // CF_DIB: header + rows bottom-up, 32-bit
        let hdr = BITMAPINFOHEADER { biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32, biWidth: w as i32, biHeight: h as i32, biPlanes: 1, biBitCount: 32, biCompression: BI_RGB.0, biSizeImage: w * h * 4, ..Default::default() };
        let mut dib = Vec::with_capacity(std::mem::size_of::<BITMAPINFOHEADER>() + bgra.len());
        dib.extend_from_slice(std::slice::from_raw_parts(&hdr as *const _ as *const u8, std::mem::size_of::<BITMAPINFOHEADER>()));
        for y in (0..h as usize).rev() { dib.extend_from_slice(&bgra[y * w as usize * 4..(y + 1) * w as usize * 4]); }
        let ok = put(8, &dib);
        let pngf = RegisterClipboardFormatW(windows::core::w!("PNG"));
        if pngf != 0 { put(pngf, png_bytes); }
        let _ = CloseClipboard();
        ok
    }
}

/* ---------- taking one ---------- */
static BUSY: Lazy<tokio::sync::Mutex<()>> = Lazy::new(|| tokio::sync::Mutex::new(()));
fn virtual_screen() -> (i32, i32, i32, i32) {
    use windows::Win32::UI::WindowsAndMessaging::*;
    unsafe { (GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN), GetSystemMetrics(SM_CXVIRTUALSCREEN), GetSystemMetrics(SM_CYVIRTUALSCREEN)) }
}
fn screen_at_cursor(app: &AppHandle) -> Option<(i32, i32, i32, i32)> {
    let c = app.cursor_position().ok()?;
    let mons = app.available_monitors().ok()?;
    let m = mons.iter().find(|m| { let (p, s) = (m.position(), m.size()); c.x >= p.x as f64 && c.x < (p.x + s.width as i32) as f64 && c.y >= p.y as f64 && c.y < (p.y + s.height as i32) as f64 })
        .or(mons.first())?;
    Some((m.position().x, m.position().y, m.size().width as i32, m.size().height as i32))
}
/// the windows you can take a picture of: visible app windows with a title (not the book's own)
pub fn windows_now() -> Vec<Value> {
    use windows::core::BOOL;
    use windows::Win32::Foundation::{HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetWindow, GetWindowLongPtrW, GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindowVisible, GWL_EXSTYLE, GW_OWNER, WS_EX_TOOLWINDOW};
    unsafe extern "system" fn each(h: HWND, lp: LPARAM) -> BOOL {
        unsafe {
            let v = &mut *(lp.0 as *mut Vec<(isize, String, u32, bool)>);
            if !IsWindowVisible(h).as_bool() { return true.into(); }
            if GetWindow(h, GW_OWNER).is_ok_and(|o| !o.0.is_null()) { return true.into(); }
            if (GetWindowLongPtrW(h, GWL_EXSTYLE) as u32) & WS_EX_TOOLWINDOW.0 != 0 { return true.into(); }
            let mut buf = [0u16; 256];
            let n = GetWindowTextW(h, &mut buf);
            if n <= 0 { return true.into(); }
            let mut pid = 0u32;
            GetWindowThreadProcessId(h, Some(&mut pid));
            v.push((h.0 as isize, String::from_utf16_lossy(&buf[..n as usize]), pid, IsIconic(h).as_bool()));
            true.into()
        }
    }
    let mut v: Vec<(isize, String, u32, bool)> = vec![];
    unsafe { let _ = EnumWindows(Some(each), LPARAM(&mut v as *mut _ as isize)); }
    let me = std::process::id();
    let Ok(mut sys) = sysinfo::System::new() else { return vec![] };
    sys.refresh_processes_specifics(sysinfo::ProcessesToUpdate::All, true, sysinfo::ProcessRefreshKind::nothing());
    v.into_iter().filter(|(_, t, pid, _)| *pid != me && !["Program Manager", "Windows Input Experience", "Settings"].contains(&t.as_str()) && sys.process(sysinfo::Pid::from_u32(*pid)).and_then(|p| p.parent()).map(|pp| pp.as_u32()) != Some(me))
        .map(|(h, t, pid, min)| {
            let exe = sys.process(sysinfo::Pid::from_u32(pid)).map(|p| p.name().to_string_lossy().to_string()).unwrap_or_default();
            json!({ "id": h.to_string(), "title": t, "exe": exe, "min": min })
        }).collect()
}
/// the inside of a window (no title bar or borders) on the screen, after bringing it to the front
async fn window_rect(id: &str) -> Option<(i32, i32, i32, i32)> {
    use windows::Win32::Foundation::{HWND, POINT, RECT};
    use windows::Win32::Graphics::Gdi::ClientToScreen;
    use windows::Win32::UI::WindowsAndMessaging::{GetClientRect, IsIconic, IsWindow, SetForegroundWindow, ShowWindow, SW_RESTORE};
    let raw: isize = id.parse().ok()?;
    let h = HWND(raw as *mut core::ffi::c_void);
    unsafe {
        if !IsWindow(Some(h)).as_bool() { return None; }
        if IsIconic(h).as_bool() { let _ = ShowWindow(h, SW_RESTORE); }
        let _ = SetForegroundWindow(h);
    }
    tokio::time::sleep(Duration::from_millis(350)).await;           // the window is drawn in front
    let h = HWND(raw as *mut core::ffi::c_void);
    unsafe {
        let mut r = RECT::default();
        GetClientRect(h, &mut r).ok()?;
        let mut p = POINT { x: 0, y: 0 };
        if !ClientToScreen(h, &mut p).as_bool() { return None; }
        Some((p.x, p.y, r.right - r.left, r.bottom - r.top))
    }
}
/// mode: area · screen · all · window (with the window's id). hide: the book steps aside first (when you press the button in the book)
pub async fn take(app: &AppHandle, mode: &str, delay: u32, hide: bool) -> Result<Value, String> {
    take_win(app, mode, delay, hide, "").await
}
pub async fn take_win(app: &AppHandle, mode: &str, delay: u32, hide: bool, win_id: &str) -> Result<Value, String> {
    let _g = BUSY.try_lock().map_err(|_| "Already taking a screenshot".to_string())?;
    let win = if hide { shell::main_window(app).filter(|w| w.is_visible().unwrap_or(false)) } else { None };
    if let Some(w) = &win { let _ = w.hide(); }
    tokio::time::sleep(Duration::from_millis(if win.is_some() { 280 } else { 60 } + delay.min(10) as u64 * 1000)).await;
    let rect = match mode {
        "all" => Some(virtual_screen()),
        "screen" => screen_at_cursor(app),
        "window" => { let r = window_rect(win_id).await; if r.is_none() { if let Some(w) = &win { let _ = w.show(); } return Err("That window is gone — pick it again".into()); } r }
        _ => tools::pick(app, "area").await.and_then(|r| {
            let n = |k: &str| r[k].as_f64().map(|v| v as i32);
            Some((n("x")?, n("y")?, n("width")?, n("height")?))
        }),
    };
    let shot = match rect {
        Some((x, y, w, h)) if w >= 4 && h >= 4 => {
            tokio::time::sleep(Duration::from_millis(140)).await;   // the picker is gone from the screen
            tauri::async_runtime::spawn_blocking(move || tools::grab(x, y, w, h, 100.0, 100_000, &mut 0)).await.map_err(|e| e.to_string())?
        }
        _ => Ok(None),
    };
    if let Some(w) = &win { let _ = w.show(); let _ = w.set_focus(); }
    let Some(f) = shot? else { return Ok(json!({ "cancelled": true })) };
    let (w, h) = (f.w as u32, f.h as u32);
    let res = tauri::async_runtime::spawn_blocking(move || -> Result<Value, String> {
        let bytes = png(&f.px, w, h);
        let name = format!("Screenshot {}.png", chrono::Local::now().format("%Y-%m-%d %H-%M-%S"));
        let dir = folder();
        let mut path = dir.join(&name);
        let mut i = 2;
        while path.exists() { path = dir.join(format!("{} ({i}).png", name.trim_end_matches(".png"))); i += 1; }
        let c = cfg();
        let copied = c["copy"].as_bool() != Some(false) && to_clipboard(&f.px, w, h, &bytes);
        std::fs::write(&path, &bytes).map_err(|e| format!("Could not save it: {e}"))?;
        let (t, tw, th) = shrink(&f.px, w, h, 360);
        let fname = path.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
        let _ = std::fs::write(thumbs().join(&fname), png(&t, tw, th));
        Ok(json!({ "name": fname, "w": w, "h": h, "size": bytes.len(), "copied": copied, "t": util::now_ms() }))
    }).await.map_err(|e| e.to_string())??;
    util::emit("snip:new", res.clone());
    Ok(res)
}
/// from a keybind: an area, wherever you are
pub fn hk_take(app: &AppHandle) {
    let a = app.clone();
    tauri::async_runtime::spawn(async move {
        match take(&a, "area", 0, false).await {
            Ok(v) if v["name"].is_string() => {
                let book_open = shell::main_window(&a).is_some_and(|w| w.is_visible().unwrap_or(false));
                if !book_open { shell::notify(&a, "Screenshot", if v["copied"].as_bool() == Some(true) { "Saved and copied — paste it anywhere" } else { "Saved in your screenshots folder" }); }
            }
            Err(e) => shell::notify(&a, "Screenshot", &e),
            _ => {}
        }
    });
}

/* ---------- the history: the PNG files in the folder ---------- */
fn list() -> Vec<Value> {
    let dir = folder();
    let mut v: Vec<(std::time::SystemTime, Value)> = std::fs::read_dir(&dir).map(|rd| rd.flatten().filter_map(|e| {
        let n = e.file_name().to_string_lossy().to_string();
        if !ok_name(&n) { return None; }
        let m = e.metadata().ok()?;
        if !m.is_file() { return None; }
        let t = m.modified().ok()?;
        Some((t, json!({ "name": n, "size": m.len(), "t": t.duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0) })))
    }).collect()).unwrap_or_default();
    v.sort_by(|a, b| b.0.cmp(&a.0));
    v.into_iter().take(300).map(|x| x.1).collect()
}
/// twbimg://localhost/snip/<name> (the picture) and /snipt/<name> (its small copy)
pub fn image_file(thumb: bool, name: &str) -> Option<PathBuf> {
    let name = urlencoding_decode(name);
    if !ok_name(&name) { return None; }
    let full = folder().join(&name);
    if !full.is_file() { return None; }
    if thumb { let t = thumbs().join(&name); if t.is_file() { return Some(t); } }
    Some(full)
}
fn urlencoding_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) { out.push(v); i += 3; continue; }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}
fn file_of(name: &str) -> Result<PathBuf, String> {
    if !ok_name(name) { return Err("Unknown screenshot".into()); }
    let p = folder().join(name);
    if p.is_file() { Ok(p) } else { Err("That screenshot is gone".into()) }
}

/* ---------- commands ---------- */
#[tauri::command]
pub fn snip_state() -> Value {
    let c = cfg();
    json!({ "folder": folder().display().to_string(), "items": list(), "copy": c["copy"].as_bool() != Some(false), "delay": c["delay"].as_u64().unwrap_or(0), "mode": c["mode"].as_str().unwrap_or("area") })
}
#[tauri::command]
pub async fn snip_take(app: AppHandle, mode: String, delay: u32, win: Option<String>) -> Result<Value, String> {
    let mode = if ["area", "screen", "all", "window"].contains(&mode.as_str()) { mode } else { "area".into() };
    let id = win.unwrap_or_default();
    if mode == "window" && id.parse::<isize>().is_err() { return Err("Pick a window first".into()); }
    take_win(&app, &mode, delay, true, &id).await
}
#[tauri::command]
pub async fn snip_windows() -> Value {
    json!(tauri::async_runtime::spawn_blocking(windows_now).await.unwrap_or_default())
}
#[tauri::command]
pub fn snip_set(key: String, value: Value) -> Value {
    match key.as_str() {
        "copy" => set_cfg("copy", json!(value.as_bool() != Some(false))),
        "delay" => set_cfg("delay", json!(value.as_u64().unwrap_or(0).min(10))),
        "mode" => if let Some(m) = value.as_str().filter(|m| ["area", "screen", "all", "window"].contains(m)) { set_cfg("mode", json!(m)) },
        _ => {}
    }
    snip_state()
}
#[tauri::command]
pub async fn snip_pick_folder(app: AppHandle) -> Value {
    let d = app.dialog().file().set_title("Where should screenshots be saved?").set_directory(folder());
    if let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_folder()).await.ok().flatten().and_then(|f| f.into_path().ok()) {
        if p.is_absolute() && p.is_dir() { set_cfg("folder", json!(p.display().to_string())); }
    }
    snip_state()
}
#[tauri::command]
pub fn snip_open_folder(app: AppHandle) {
    use tauri_plugin_opener::OpenerExt;
    let _ = app.opener().open_path(folder().display().to_string(), None::<&str>);
}
#[tauri::command]
pub async fn snip_copy(name: String) -> Result<bool, String> {
    let p = file_of(&name)?;
    tauri::async_runtime::spawn_blocking(move || {
        let bytes = std::fs::read(&p).map_err(|e| e.to_string())?;
        let (px, w, h) = decode_png(&bytes).ok_or("Could not read the picture")?;
        Ok(to_clipboard(&px, w, h, &bytes))
    }).await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub fn snip_delete(name: String) -> Result<Value, String> {
    let p = file_of(&name)?;
    // to the Recycle Bin, so a mistake can be undone
    crate::files::recycle(&[p]).map_err(|e| format!("Could not delete it: {e}"))?;
    let _ = std::fs::remove_file(thumbs().join(&name));
    Ok(snip_state())
}
#[tauri::command]
pub async fn snip_save_as(app: AppHandle, name: String) -> Result<bool, String> {
    let p = file_of(&name)?;
    let d = app.dialog().file().set_title("Save the screenshot as").set_file_name(&name).add_filter("PNG picture", &["png"]);
    let Some(to) = tauri::async_runtime::spawn_blocking(move || d.blocking_save_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(false) };
    std::fs::copy(&p, &to).map_err(|e| e.to_string())?;
    Ok(true)
}
#[tauri::command]
pub fn snip_reveal(name: String) -> Result<(), String> {
    let p = file_of(&name)?;
    util::shell_open("explorer.exe", &format!("/select,\"{}\"", p.display())).map_err(|e| e.to_string())
}
/// the picture as base64 (for Photo edit)
#[tauri::command]
pub async fn snip_data(name: String) -> Result<Value, String> {
    use base64::Engine;
    let p = file_of(&name)?;
    let b = tokio::fs::read(&p).await.map_err(|e| e.to_string())?;
    Ok(json!({ "name": name, "path": p.display().to_string(), "b64": base64::engine::general_purpose::STANDARD.encode(b) }))
}

/* ---------- reading our own PNGs back (8-bit RGB / RGBA, no interlace — what we and most tools write) ---------- */
pub fn decode_png(b: &[u8]) -> Option<(Vec<u8>, u32, u32)> {
    use std::io::Read;
    if b.len() < 33 || &b[..8] != b"\x89PNG\r\n\x1a\n" { return None; }
    let (mut i, mut w, mut h, mut ct, mut idat) = (8usize, 0u32, 0u32, 0u8, Vec::new());
    while i + 8 <= b.len() {
        let len = u32::from_be_bytes(b[i..i + 4].try_into().ok()?) as usize;
        let kind = &b[i + 4..i + 8];
        let data = b.get(i + 8..i + 8 + len)?;
        match kind {
            b"IHDR" => { w = u32::from_be_bytes(data[0..4].try_into().ok()?); h = u32::from_be_bytes(data[4..8].try_into().ok()?); if data[8] != 8 || data[12] != 0 { return None; } ct = data[9]; }
            b"IDAT" => idat.extend_from_slice(data),
            b"IEND" => break,
            _ => {}
        }
        i += 12 + len;
    }
    let bpp = match ct { 2 => 3, 6 => 4, _ => return None };
    if w == 0 || h == 0 || (w as u64 * h as u64) > 200_000_000 { return None; }
    let mut raw = Vec::new();
    flate2::read::ZlibDecoder::new(&idat[..]).read_to_end(&mut raw).ok()?;
    let stride = w as usize * bpp;
    if raw.len() < (stride + 1) * h as usize { return None; }
    let mut cur = vec![0u8; stride];
    let mut prev = vec![0u8; stride];
    let mut out = Vec::with_capacity(w as usize * h as usize * 4);
    for y in 0..h as usize {
        let f = raw[y * (stride + 1)];
        let line = &raw[y * (stride + 1) + 1..(y + 1) * (stride + 1)];
        for x in 0..stride {
            let a = if x >= bpp { cur[x - bpp] as i32 } else { 0 };
            let up = prev[x] as i32;
            let c = if x >= bpp { prev[x - bpp] as i32 } else { 0 };
            let v = line[x] as i32 + match f { 1 => a, 2 => up, 3 => (a + up) / 2, 4 => { let p = a + up - c; let (pa, pb, pc) = ((p - a).abs(), (p - up).abs(), (p - c).abs()); if pa <= pb && pa <= pc { a } else if pb <= pc { up } else { c } }, _ => 0 };
            cur[x] = v as u8;
        }
        for px in cur.chunks_exact(bpp) { out.extend_from_slice(&[px[2], px[1], px[0], 255]); }
        std::mem::swap(&mut cur, &mut prev);
    }
    Some((out, w, h))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn png_round_trip() {
        let (w, h) = (37u32, 11u32);
        let px: Vec<u8> = (0..w * h).flat_map(|i| [(i * 7) as u8, (i * 3) as u8, (i * 11) as u8, 255]).collect();
        let p = png(&px, w, h);
        let (back, bw, bh) = decode_png(&p).unwrap();
        assert_eq!((bw, bh), (w, h));
        assert_eq!(back, px);
        let (_, tw, th) = shrink(&px, w, h, 10);
        assert_eq!((tw, th), (10, 3));
    }
    #[test]
    fn names() {
        assert!(ok_name("Screenshot 2026-12-13 10-00-00.png"));
        assert!(!ok_name("..\\x.png") && !ok_name("a/b.png") && !ok_name("x.exe"));
    }
}
