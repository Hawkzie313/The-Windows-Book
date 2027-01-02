//! Desktop mode on more than one display: a taskbar of the book on each of the others, in the book's own look (bar.html).
//!  - how they are is your choice (⚙ › Look): everything as on the book's own, only the programs of that display, no programs, or none at all
//!  - each one has a strip of its display that Windows keeps free, so maximised programs end at it
//!  - a film or a game over the whole display covers it; a display that comes or goes is noticed within a few seconds
//!  - its page may only use the bar_ commands below
use crate::{desk, find, tray, util};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use windows::core::{w, BOOL};
use windows::Win32::Foundation::{HANDLE, HWND, LPARAM, POINT, RECT};
use windows::Win32::Graphics::Gdi::{ClientToScreen, EnumDisplayMonitors, MonitorFromWindow, HDC, HMONITOR, MONITOR_DEFAULTTONEAREST};
use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};
use windows::Win32::UI::Shell::{ABE_BOTTOM, ABE_LEFT, ABE_RIGHT, ABE_TOP};
use windows::Win32::UI::WindowsAndMessaging::*;

pub const PREFIX: &str = "twb-bar-";
#[derive(Clone)]
struct Bar { label: String, win: isize, mon: isize, area: RECT, edge: u32, t: i32, under: bool }
#[derive(Clone, Default, PartialEq)]
struct Want { how: String, edge: String, css: f64, zoom: f64, look: Value }
static BARS: Mutex<Vec<Bar>> = Mutex::new(vec![]);
static WANT: Mutex<Option<Want>> = Mutex::new(None);
static WINS: Mutex<Value> = Mutex::new(Value::Null);
static BUSY: Mutex<()> = Mutex::new(());

fn bars() -> Vec<Bar> { BARS.lock().map(|b| b.clone()).unwrap_or_default() }
fn side(e: &str) -> u32 { match e { "left" => ABE_LEFT, "right" => ABE_RIGHT, "bottom" => ABE_BOTTOM, _ => ABE_TOP } }
pub(crate) fn scale(m: isize) -> f64 {
    let (mut x, mut y) = (96, 96);
    unsafe { let _ = GetDpiForMonitor(HMONITOR(m as *mut _), MDT_EFFECTIVE_DPI, &mut x, &mut y); }
    x as f64 / 96.0
}
unsafe extern "system" fn each(m: HMONITOR, _d: HDC, _r: *mut RECT, l: LPARAM) -> BOOL { unsafe { &mut *(l.0 as *mut Vec<isize>) }.push(m.0 as isize); BOOL(1) }
pub(crate) fn displays() -> Vec<isize> { let mut v: Vec<isize> = vec![]; unsafe { let _ = EnumDisplayMonitors(None, None, Some(each), LPARAM(&mut v as *mut _ as isize)); } v }

/// (the display's area, the strip's side, how thick) of every other taskbar
pub fn strips() -> Vec<(RECT, u32, i32)> { bars().into_iter().map(|b| (b.area, b.edge, b.t)).collect() }

/// their windows (the book ends: only the strips are given back, the windows go with it)
pub fn handles() -> Vec<(HWND, isize)> { bars().into_iter().map(|b| (desk::hwnd(b.win), b.mon)).collect() }

/// how the other taskbars are, how thick the book's own is (in the page's pixels), its zoom and its look
#[tauri::command]
pub async fn desk_bars(app: AppHandle, how: String, edge: String, css: f64, ratio: f64, look: Value) {
    let k = crate::shell::main_window(&app).and_then(|w| w.scale_factor().ok()).unwrap_or(1.0);
    let new = Want { how, edge, css: css.clamp(20.0, 200.0), zoom: (ratio / k).clamp(0.25, 2.0), look };
    let same = WANT.lock().map(|mut w| { let s = w.as_ref() == Some(&new); *w = Some(new); s }).unwrap_or(false);
    let _ = tauri::async_runtime::spawn_blocking(move || { sync(); if !same { for b in bars() { let _ = app.emit_to(b.label.as_str(), "bar:look", ()); } } }).await;
}
/// a bar on every display that should have one, in its place; the others go
pub fn sync() {
    let _g = BUSY.lock();
    let Some(app) = util::APP.get() else { return };
    let want = WANT.lock().ok().and_then(|w| w.clone()).filter(|w| w.how != "none" && desk::on());
    let own = desk::display();
    let list: Vec<isize> = if want.is_some() { displays().into_iter().filter(|m| *m != own).take(8).collect() } else { vec![] };
    for b in bars() { if !list.contains(&b.mon) { drop_bar(app, &b); } }
    let Some(w) = want else { return };
    for m in list {
        let (area, _) = desk::screens(HMONITOR(m as *mut _));
        let (edge, t) = (side(&w.edge), (w.css * w.zoom * scale(m)).round() as i32);
        if area.right <= area.left { continue; }
        let old = bars().into_iter().find(|b| b.mon == m);
        if old.as_ref().is_some_and(|b| b.area == area && b.edge == edge && b.t == t && unsafe { IsWindow(Some(desk::hwnd(b.win))) }.as_bool()) { continue; }
        let Some(win) = old.as_ref().and_then(|b| app.get_webview_window(&b.label)).or_else(|| make(app)) else { continue };
        let Ok(h) = win.hwnd() else { continue };
        let b = Bar { label: win.label().to_string(), win: h.0 as isize, mon: m, area, edge, t, under: false };
        if let Ok(mut l) = BARS.lock() { l.retain(|x| x.mon != m); l.push(b.clone()); }
        let _ = win.set_zoom(w.zoom);
        seat(&win, &b);
    }
}
fn make(app: &AppHandle) -> Option<WebviewWindow> {
    static N: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
    let w = WebviewWindowBuilder::new(app, format!("{PREFIX}{}", N.fetch_add(1, Ordering::Relaxed)), WebviewUrl::App("bar.html".into()))
        .title("The Windows Book taskbar").decorations(false).resizable(false).shadow(false).always_on_top(true).skip_taskbar(true).visible(false).focused(false)
        .background_color(tauri::window::Color(12, 8, 18, 255))
        .on_navigation(|u| crate::tools::own_page(u, "/bar.html")).on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
        .build().ok()?;
    crate::webtune::setup(&w);
    if let Ok(h) = w.hwnd() {
        let h = HWND(h.0 as *mut _);
        // a click on it takes the keyboard from no program, like the taskbar
        unsafe { let ex = GetWindowLongW(h, GWL_EXSTYLE); SetWindowLongW(h, GWL_EXSTYLE, ex | (WS_EX_NOACTIVATE.0 | WS_EX_TOOLWINDOW.0) as i32); let _ = SetPropW(h, w!("NonRudeHWND"), Some(HANDLE(1 as *mut _))); }
    }
    Some(w)
}
fn seat(win: &WebviewWindow, b: &Bar) {
    let r = desk::split(b.edge, b.t, b.area).0;
    let put = || { let _ = win.set_position(PhysicalPosition::new(r.left, r.top)); let _ = win.set_size(PhysicalSize::new((r.right - r.left) as u32, (r.bottom - r.top) as u32)); };
    put();
    put();                                                                // the second time in the new display's scale
    unsafe { let _ = ShowWindow(desk::hwnd(b.win), SW_SHOWNOACTIVATE); }
    for n in 0..6 {
        if !desk::on() { return; }
        if n > 0 { desk::dock_at(desk::hwnd(b.win), b.edge, b.t + 1, b.area); desk::nap(90); }
        desk::dock_at(desk::hwnd(b.win), b.edge, b.t, b.area);
        for _ in 0..6 { desk::nap(40); if desk::clear_of(b.edge, &desk::screens(HMONITOR(b.mon as *mut _)).1, &desk::split(b.edge, b.t, b.area).1) { return; } }
    }
}
fn drop_bar(app: &AppHandle, b: &Bar) {
    if let Ok(mut l) = BARS.lock() { l.retain(|x| x.label != b.label); }
    desk::undock_at(desk::hwnd(b.win));
    if let Some(w) = app.get_webview_window(&b.label) { let _ = w.destroy(); }
}
/// app mode, or the book ends: all of them go and their strips are given back
pub fn end() {
    let _g = BUSY.lock();
    let l = bars();
    for b in &l { desk::undock_at(desk::hwnd(b.win)); }
    if let Ok(mut b) = BARS.lock() { b.clear(); }
    if let Some(app) = util::APP.get() { for b in l { if let Some(w) = app.get_webview_window(&b.label) { let _ = w.destroy(); } } }
    if let Ok(mut w) = WINS.lock() { *w = Value::Null; }
}

/// the open programs, for the bars too
pub fn wins(l: &Value) {
    if let Ok(mut w) = WINS.lock() { *w = l.clone(); }
    if let Some(app) = util::APP.get() { for b in bars() { let _ = app.emit_to(b.label.as_str(), "bar:wins", l); } }
}
/// something fills the whole display: the bar goes under it, and comes back afterwards. `n` counts the looks (4 a second)
pub fn look(n: u32) {
    let l = bars();
    if n % 12 == 0 {
        static ON: AtomicBool = AtomicBool::new(false);
        let (own, all) = (desk::display(), displays());
        let want = WANT.lock().ok().and_then(|w| w.as_ref().map(|w| w.how != "none")).unwrap_or(false);
        let same = l.iter().filter(|b| all.contains(&b.mon) && b.mon != own && desk::screens(HMONITOR(b.mon as *mut _)).0 == b.area).count() == l.len();
        let free = l.iter().all(|b| desk::clear_of(b.edge, &desk::screens(HMONITOR(b.mon as *mut _)).1, &desk::split(b.edge, b.t, b.area).1));
        if want && (!same || l.len() != all.iter().filter(|m| **m != own).count()) && !ON.swap(true, Ordering::SeqCst) { std::thread::spawn(|| { sync(); ON.store(false, Ordering::SeqCst); }); return; }
        if !free { for b in &l { desk::dock_at(desk::hwnd(b.win), b.edge, b.t, b.area); } }          // Explorer started again
    }
    if l.is_empty() || n % 2 == 1 { return; }
    let mut full: Vec<isize> = vec![];
    let mut seen: Vec<isize> = vec![];
    for h in desk::in_front() {
        let h = desk::hwnd(h);
        let m = unsafe { MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST) }.0 as isize;
        if seen.contains(&m) || !l.iter().any(|b| b.mon == m) || unsafe { IsIconic(h) }.as_bool() || !desk::is_program(h) { continue; }
        seen.push(m);                                                     // the front one of each display counts
        if covers(h, &desk::screens(HMONITOR(m as *mut _)).0) { full.push(m); }
        if seen.len() >= l.len() { break; }
    }
    for b in l {
        let under = full.contains(&b.mon);
        if under == b.under { continue; }
        unsafe {
            let fl = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE;
            let h = desk::hwnd(b.win);
            if under { let _ = SetWindowPos(h, Some(HWND_NOTOPMOST), 0, 0, 0, 0, fl); let _ = SetWindowPos(h, Some(HWND_BOTTOM), 0, 0, 0, 0, fl); } else { let _ = SetWindowPos(h, Some(HWND_TOPMOST), 0, 0, 0, 0, fl); }
        }
        if let Ok(mut x) = BARS.lock() { if let Some(x) = x.iter_mut().find(|x| x.label == b.label) { x.under = under; } }
    }
}
/// a window without a frame as large as the display: a game or a film
fn covers(h: HWND, a: &RECT) -> bool {
    let r = desk::rect_of(h);
    let st = unsafe { GetWindowLongW(h, GWL_STYLE) } as u32;
    !(unsafe { IsZoomed(h) }.as_bool() && st & WS_CAPTION.0 == WS_CAPTION.0) && r.left <= a.left && r.top <= a.top && r.right >= a.right && r.bottom >= a.bottom
}

/* ---------- what the bar's page may ask ---------- */
fn of(w: &WebviewWindow) -> Result<Bar, String> { bars().into_iter().find(|b| b.label == w.label()).ok_or_else(|| "This taskbar is gone".into()) }
#[tauri::command]
pub async fn bar_hello(window: WebviewWindow) -> Result<Value, String> {
    let b = of(&window)?;
    let w = WANT.lock().ok().and_then(|w| w.clone()).ok_or("Not ready")?;
    let pins = if w.how == "slim" { json!([]) } else { tray::desk_pins().await };
    Ok(json!({ "how": w.how, "edge": w.edge, "look": w.look, "mon": b.mon.to_string(), "wins": WINS.lock().map(|w| w.clone()).unwrap_or(Value::Null), "pins": pins }))
}
#[tauri::command]
pub async fn bar_icons(paths: Vec<String>) -> Value { crate::winx::ws_icons(paths.into_iter().take(80).collect()).await }
#[tauri::command]
pub async fn bar_win(id: String, what: String) -> Result<(), String> { desk::desk_win(id, what) }
#[tauri::command]
pub async fn bar_pin(lnk: String) -> Result<(), String> { tray::desk_pin(lnk).await }
#[tauri::command]
pub async fn bar_again(id: String) -> Result<(), String> { tray::desk_again(id).await }
#[tauri::command]
pub async fn bar_menu(wins: Vec<String>, lnk: String, exe: String, dark: bool) -> Result<String, String> { tray::desk_menu(wins, lnk, exe, dark).await }
#[tauri::command]
pub fn bar_panel(what: String) { desk::desk_panel(what) }
/// start | search | book | twice (the book's name clicked twice), at this spot of the bar
#[tauri::command]
pub async fn bar_go(window: WebviewWindow, what: String, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    let b = of(&window)?;
    let mut p = POINT { x: x.clamp(-1e5, 1e5) as i32, y: y.clamp(-1e5, 1e5) as i32 };
    if !unsafe { ClientToScreen(desk::hwnd(b.win), &mut p) }.as_bool() { return Err("No window".into()); }
    match what.as_str() {
        "start" => desk::start_at(p),
        "search" => { find::ask_at(RECT { left: p.x, top: p.y, right: p.x + w.clamp(1.0, 400.0) as i32, bottom: p.y + h.clamp(1.0, 400.0) as i32 }); util::emit("desk:ask", "search"); }
        "book" | "twice" => match desk::second_on(b.mon) {                 // the second book stands on this display: to that one
            Some(h) => { desk::lift(h); if let Some(a) = util::APP.get() { let _ = a.emit_to(crate::shell::SECOND, "desk:ask", what); } }
            None => { desk::raise(); util::emit("desk:ask", what); }
        },
        _ => return Err("Unknown".into()),
    }
    Ok(())
}
