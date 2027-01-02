//! 1. The Start menu at the logo: Windows' own Start menu, moved to where the book's logo is.
//! 2. Desktop mode: the book lies over the whole screen, under every other window, and the taskbar is gone.
//!    A second, tiny process waits for the book to end, so the taskbar always comes back, also after a crash.
use crate::util;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicIsize, AtomicU32, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use windows::core::{w, BOOL};
use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
use windows::Win32::Graphics::Gdi::{ClientToScreen, GetMonitorInfoW, MonitorFromPoint, MonitorFromWindow, HMONITOR, MONITORINFO, MONITORINFOEXW, MONITOR_DEFAULTTONEAREST};
use windows::Win32::UI::HiDpi::GetDpiForWindow;
use windows::Win32::UI::Input::KeyboardAndMouse::*;
use windows::Win32::UI::Shell::{DefSubclassProc, SHAppBarMessage, SetWindowSubclass, ABE_BOTTOM, ABE_LEFT, ABE_RIGHT, ABE_TOP, ABM_GETSTATE, ABM_NEW, ABM_QUERYPOS, ABM_REMOVE, ABM_SETPOS, ABM_SETSTATE, APPBARDATA};
use windows::Win32::UI::WindowsAndMessaging::*;

pub(crate) fn hwnd(v: isize) -> HWND { HWND(v as *mut _) }
pub(crate) fn nap(ms: u64) { std::thread::sleep(Duration::from_millis(ms)); }
fn pid_of(h: HWND) -> u32 { let mut p = 0; unsafe { GetWindowThreadProcessId(h, Some(&mut p)); } p }
pub(crate) fn rect_of(h: HWND) -> RECT { let mut r = RECT::default(); unsafe { let _ = GetWindowRect(h, &mut r); } r }
fn class_of(h: HWND) -> String { let mut b = [0u16; 80]; let n = unsafe { GetClassNameW(h, &mut b) }.max(0) as usize; String::from_utf16_lossy(&b[..n]) }
fn cloaked(h: HWND) -> bool { let mut c = 0u32; unsafe { DwmGetWindowAttribute(h, DWMWA_CLOAKED, &mut c as *mut _ as *mut _, 4).is_ok() && c != 0 } }
pub(crate) fn screens(m: windows::Win32::Graphics::Gdi::HMONITOR) -> (RECT, RECT) {
    let mut i = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
    unsafe { let _ = GetMonitorInfoW(m, &mut i); }
    (i.rcMonitor, i.rcWork)
}
fn main_hwnd() -> Option<HWND> { crate::shell::main_window(util::APP.get()?)?.hwnd().ok().map(|h| hwnd(h.0 as isize)) }
/// Windows + a key
fn win_key(k: Option<u16>) {
    let one = |vk: VIRTUAL_KEY, up: bool| {
        let mut fl = if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) };
        if vk == VK_LWIN { fl |= KEYEVENTF_EXTENDEDKEY; }
        INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: vk, dwFlags: fl, ..Default::default() } } }
    };
    let mut v = vec![one(VK_LWIN, false)];
    if let Some(k) = k { v.push(one(VIRTUAL_KEY(k), false)); v.push(one(VIRTUAL_KEY(k), true)); }
    v.push(one(VK_LWIN, true));
    unsafe { SendInput(&v, std::mem::size_of::<INPUT>() as i32); }
}

fn press(vk: VIRTUAL_KEY) {
    let one = |f: KEYBD_EVENT_FLAGS| INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: vk, dwFlags: f, ..Default::default() } } };
    unsafe { SendInput(&[one(KEYBD_EVENT_FLAGS(0)), one(KEYEVENTF_KEYUP)], std::mem::size_of::<INPUT>() as i32); }
}

/* ---------- the Start menu at the logo ---------- */
/// the windows of the Start menu and of its search
fn start_windows() -> (Option<HWND>, Option<HWND>) {
    let (mut st, mut se, mut a) = (None, None, None);
    unsafe {
        while let Ok(h) = FindWindowExW(None, a, w!("Windows.UI.Core.CoreWindow"), None) {
            a = Some(h);
            let exe = crate::games::proc_path(pid_of(h)).unwrap_or_default().to_lowercase();
            if st.is_none() && exe.ends_with("\\startmenuexperiencehost.exe") { st = Some(h); }
            if se.is_none() && exe.ends_with("\\searchhost.exe") { se = Some(h); }
        }
    }
    (st, se)
}
/// where the panel lies inside its window (the window is as big as the screen; only the panel can be seen)
fn panel(h: HWND) -> Option<RECT> {
    use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED};
    use windows::Win32::UI::Accessibility::{CUIAutomation, IUIAutomation, TreeScope_Children};
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let u: IUIAutomation = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER).ok()?;
        let l = u.ElementFromHandle(h).ok()?.FindAll(TreeScope_Children, &u.CreateTrueCondition().ok()?).ok()?;
        let mut o: Option<RECT> = None;
        for i in 0..l.Length().ok()? {
            let Ok(e) = l.GetElement(i) else { continue };
            if e.CurrentProcessId().is_ok_and(|p| p as u32 != pid_of(h)) { continue; }      // the search, a window of its own
            let Ok(r) = e.CurrentBoundingRectangle() else { continue };
            if r.right - r.left < 8 || r.bottom - r.top < 8 { continue; }
            o = Some(match o { None => r, Some(b) => RECT { left: b.left.min(r.left), top: b.top.min(r.top), right: b.right.max(r.right), bottom: b.bottom.max(r.bottom) } });
        }
        let (r, w) = (o?, rect_of(h));
        let m = (16 * GetDpiForWindow(h).max(96) / 96) as i32;
        Some(RECT { left: r.left - w.left, top: r.top - w.top - m, right: r.right - w.left, bottom: r.bottom - w.top + m * 3 / 4 })
    }
}
/// the Start menu's window while it is open (asked many times a second, so its handle is kept)
pub fn start_open() -> Option<HWND> {
    static H: AtomicIsize = AtomicIsize::new(0);
    static ASKED: AtomicU64 = AtomicU64::new(0);
    let h = hwnd(H.load(Ordering::SeqCst));
    if !h.is_invalid() && unsafe { IsWindow(Some(h)) }.as_bool() { return (!cloaked(h)).then_some(h); }
    if util::now_ms().saturating_sub(ASKED.swap(util::now_ms(), Ordering::SeqCst)) < 50 { return None; }
    H.store(start_windows().0.map(|h| h.0 as isize).unwrap_or(0), Ordering::SeqCst);
    None
}
/// look again at how big the panel is; true when it is another size than the book thought
pub fn measure(h: HWND) -> bool {
    let (r, Some(m)) = (rect_of(h), panel(h)) else { return false };
    let now = (r.right - r.left, r.bottom - r.top, m);
    PANEL.lock().map(|mut o| { let c = *o != Some(now); *o = Some(now); c }).unwrap_or(false)
}
/// (x, y, width, height, scale) of the panel on the screen
pub fn panel_at(h: HWND) -> Option<(i32, i32, i32, i32, f32)> {
    let r = rect_of(h);
    let p = PANEL.lock().ok()?.filter(|p| p.0 == r.right - r.left && p.1 == r.bottom - r.top)?.2;
    Some((r.left + p.left, r.top + p.top, p.right - p.left, p.bottom - p.top, unsafe { GetDpiForWindow(h) }.max(96) as f32 / 96.0))
}
pub fn panel_size() -> Option<(i32, i32, f32)> { let (_, _, w, h, k) = panel_at(start_windows().0?)?; Some((w, h, k)) }
type Pos = (isize, i32, i32);
static BACK: Mutex<Vec<Pos>> = Mutex::new(Vec::new());                    // where Windows had them
static PANEL: Mutex<Option<(i32, i32, RECT)>> = Mutex::new(None);         // measured for a window of this size
static OPENING: AtomicBool = AtomicBool::new(false);
static SHUT_AT: AtomicU64 = AtomicU64::new(0);
fn put(h: HWND, x: i32, y: i32) { unsafe { let _ = SetWindowPos(h, None, x, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE); } }
fn start_back() {
    let v = BACK.lock().map(|mut b| std::mem::take(&mut *b)).unwrap_or_default();
    for (h, x, y) in v { if unsafe { IsWindow(Some(hwnd(h))) }.as_bool() { put(hwnd(h), x, y); } }
}
/// put the panel's corner at (x, y) on the screen, as far as it fits
fn place(st: HWND, se: Option<HWND>, x: i32, y: i32) {
    let r = rect_of(st);
    let (w, h) = (r.right - r.left, r.bottom - r.top);
    let k = unsafe { GetDpiForWindow(st) }.max(96) as f32 / 96.0;
    let p = PANEL.lock().ok().and_then(|p| p.filter(|p| p.0 == w && p.1 == h).map(|p| p.2)).unwrap_or_else(|| {
        let (pw, ph) = ((862.0 * k) as i32, (723.0 * k) as i32);
        RECT { left: (w - pw) / 2, top: h - ph - (14.0 * k) as i32, right: (w + pw) / 2, bottom: h - (14.0 * k) as i32 }
    });
    let (m, top) = crate::dress::edge(k);                                  // room for the frame around it
    let p = RECT { left: p.left - m, top: p.top - top, right: p.right + m, bottom: p.bottom + m };
    let (mon, work) = screens(unsafe { MonitorFromPoint(POINT { x, y }, MONITOR_DEFAULTTONEAREST) });
    let a = if ON.load(Ordering::SeqCst) { free(mon) } else { work };
    let fit = |v: i32, len: i32, lo: i32, hi: i32| v.min(hi - len - 8).max(lo + 8);
    let (x, y2) = (fit(x, p.right - p.left, a.left, a.right), fit(y, p.bottom - p.top, a.top, a.bottom));
    put(st, x - p.left, y2 - p.top);
    if let Some(se) = se { let s = rect_of(se); put(se, fit(x, s.right - s.left, a.left, a.right), fit(y, s.bottom - s.top, a.top, a.bottom)); }
}
fn remember(list: &[Option<HWND>]) {
    if let Ok(mut b) = BACK.lock() { if b.is_empty() { for h in list.iter().flatten() { let r = rect_of(*h); b.push((h.0 as isize, r.left, r.top)); } } }
}
/// x, y: where the panel's upper left corner goes (beside the logo), in pixels inside the book
#[tauri::command]
pub async fn win_start(window: tauri::Window, x: f64, y: f64) {
    match at_of(window.hwnd().ok().map(|h| hwnd(h.0 as isize)), x, y) { Some(p) => start_at(p), None => win_key(None) }
}
/// the same at a point of the screen (the taskbars on the other displays)
pub fn start_at(p: POINT) {
    if util::now_ms().saturating_sub(SHUT_AT.load(Ordering::SeqCst)) < 400 || OPENING.swap(true, Ordering::SeqCst) { return; }   // this click just closed it
    std::thread::spawn(move || {
        open_start(p);
        OPENING.store(false, Ordering::SeqCst);
    });
}
pub fn at(x: f64, y: f64) -> Option<POINT> { at_of(main_hwnd(), x, y) }
fn at_of(h: Option<HWND>, x: f64, y: f64) -> Option<POINT> {
    let mut p = POINT { x: x.clamp(-1e5, 1e5) as i32, y: y.clamp(-1e5, 1e5) as i32 };
    unsafe { ClientToScreen(h?, &mut p) }.as_bool().then_some(p)
}
fn open_start(p: POINT) {
    let (st, se) = start_windows();
    let Some(st) = st else { return win_key(None) };
    if !cloaked(st) { return win_key(None); }                             // it is open: close it
    remember(&[Some(st), se]);
    place(st, se, p.x, p.y);
    win_key(None);
    let mut n = 0;
    while cloaked(st) { nap(20); n += 1; if n > 75 { return start_back_if_app(); } }
    nap(280);                                                             // it slides in first
    if !cloaked(st) {
        if let Some(m) = panel(st) {
            let r = rect_of(st);
            let now = (r.right - r.left, r.bottom - r.top, m);
            let same = PANEL.lock().map(|mut o| { let s = o.is_some_and(|o| o.0 == now.0 && o.1 == now.1 && (o.2.left - m.left).abs() < 4 && (o.2.top - m.top).abs() < 4); *o = Some(now); s }).unwrap_or(true);
            if !same { place(st, se, p.x, p.y); crate::dress::tell(); }
        }
    }
    let mut shut = 0;
    while shut < 3 { nap(60); if cloaked(st) && se.is_none_or(cloaked) { shut += 1; if shut == 1 { SHUT_AT.store(util::now_ms(), Ordering::SeqCst); } } else { shut = 0; } }
    start_back_if_app();
}
// in desktop mode there is no taskbar: the Windows key opens it at the logo too. In app mode Windows gets its place back
fn start_back_if_app() { if !ON.load(Ordering::SeqCst) { start_back(); } }
/// 0.8.1 kept Start at the logo in app mode; a hard stop could leave it there. Its window is as big as the screen, so home is the screen's corner
pub fn start_home() {
    nap(3000);
    if ON.load(Ordering::SeqCst) || OPENING.load(Ordering::SeqCst) { return; }
    let (st, se) = start_windows();
    for h in [st, se].into_iter().flatten() {
        let r = rect_of(h);
        let (mon, work) = screens(unsafe { MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST) });
        let full = r.right - r.left == mon.right - mon.left;
        if cloaked(h) && full && (r.left != mon.left || r.top < mon.top || r.bottom > mon.bottom) { put(h, mon.left, work.bottom - (r.bottom - r.top)); }
    }
}

/* ---------- the taskbar ---------- */
const FLAG: &str = "taskbar-away.txt";
fn bars() -> Vec<HWND> {
    let mut v = vec![];
    unsafe {
        if let Some(h) = crate::tray::real() { v.push(h); }
        let mut a = None;
        while let Ok(h) = FindWindowExW(None, a, w!("Shell_SecondaryTrayWnd"), None) { v.push(h); a = Some(h); if v.len() > 12 { break; } }
    }
    v
}
fn bar_state(set: Option<isize>) -> isize {
    let h = crate::tray::real().unwrap_or_default();
    let mut d = APPBARDATA { cbSize: std::mem::size_of::<APPBARDATA>() as u32, hWnd: h, lParam: LPARAM(set.unwrap_or(0)), ..Default::default() };
    unsafe { SHAppBarMessage(if set.is_some() { ABM_SETSTATE } else { ABM_GETSTATE }, &mut d) as isize }
}
/// a test build can run desktop mode without touching the taskbar
fn leave_bar() -> bool { cfg!(debug_assertions) && std::env::var_os("TWB_KEEP_TASKBAR").is_some() }
/// Away: auto-hide gives its strip of the screen back to the windows, and see-through keeps it away
/// when Windows shows it again by itself (it does that each time Start opens).
fn bar_off() {
    if leave_bar() { return; }
    let f = util::data_file(FLAG);
    if !f.exists() { let _ = util::write_atomic(&f, bar_state(None).to_string().as_bytes()); }
    if bar_state(None) & 1 == 0 { bar_state(Some(1)); }
    unsafe {
        for h in bars() {
            let ex = GetWindowLongW(h, GWL_EXSTYLE);
            if ex as u32 & WS_EX_LAYERED.0 == 0 { SetWindowLongW(h, GWL_EXSTYLE, ex | WS_EX_LAYERED.0 as i32); }
            let _ = SetLayeredWindowAttributes(h, Default::default(), 0, LWA_ALPHA);
            if IsWindowVisible(h).as_bool() && !OPENING.load(Ordering::SeqCst) { let _ = ShowWindow(h, SW_HIDE); }
        }
    }
}
/// back exactly as it was; does nothing when the book never took it away
pub fn bar_back() {
    let f = util::data_file(FLAG);
    let Ok(t) = std::fs::read_to_string(&f) else { return };
    let was = t.trim().parse::<isize>().unwrap_or(0);
    for _ in 0..20 { if !bars().is_empty() { break; } nap(500); }          // Explorer may be starting again itself
    unsafe {
        for h in bars() {
            let _ = SetLayeredWindowAttributes(h, Default::default(), 255, LWA_ALPHA);
            let ex = GetWindowLongW(h, GWL_EXSTYLE);
            SetWindowLongW(h, GWL_EXSTYLE, ex & !(WS_EX_LAYERED.0 as i32));
            let _ = ShowWindow(h, SW_SHOWNA);
        }
    }
    bar_state(Some(was));
    let _ = std::fs::remove_file(f);
}
/// the tiny second process: `TheWindowsBook.exe --taskbar-back <pid>` waits for the book to end
pub fn guard() -> bool {
    let a: Vec<String> = std::env::args().collect();
    let Some(pid) = a.iter().position(|x| x == "--taskbar-back").and_then(|i| a.get(i + 1)).and_then(|p| p.parse::<u32>().ok()) else { return false };
    use windows::Win32::System::Threading::{OpenProcess, WaitForSingleObject, INFINITE, PROCESS_SYNCHRONIZE};
    unsafe { if let Ok(h) = OpenProcess(PROCESS_SYNCHRONIZE, false, pid) { WaitForSingleObject(h, INFINITE); let _ = CloseHandle(h); } }
    bar_back();
    crate::looks::undress();
    strip_gone();
    start_home();
    true
}
fn start_guard() -> bool {
    static DONE: AtomicBool = AtomicBool::new(false);
    if DONE.load(Ordering::SeqCst) { return true; }
    let ok = std::env::current_exe().and_then(|e| std::process::Command::new(e).arg("--taskbar-back").arg(std::process::id().to_string()).spawn()).is_ok();
    DONE.store(ok, Ordering::SeqCst);
    ok
}

/* ---------- the book's taskbar: a strip of the screen of its own, on the side you chose ---------- */
static TOP: AtomicI32 = AtomicI32::new(0);                                // how thick, in real pixels (the page says)
static EDGE: AtomicU32 = AtomicU32::new(ABE_TOP);
static MOVING: Mutex<()> = Mutex::new(());                                // one change at a time
/// the strip itself, and what is left of the screen beside it
pub(crate) fn split(edge: u32, t: i32, a: RECT) -> (RECT, RECT) {
    match edge {
        ABE_LEFT => (RECT { right: a.left + t, ..a }, RECT { left: a.left + t, ..a }),
        ABE_RIGHT => (RECT { left: a.right - t, ..a }, RECT { right: a.right - t, ..a }),
        ABE_BOTTOM => (RECT { top: a.bottom - t, ..a }, RECT { bottom: a.bottom - t, ..a }),
        _ => (RECT { bottom: a.top + t, ..a }, RECT { top: a.top + t, ..a }),
    }
}
/// does r stay off the strip?
pub(crate) fn clear_of(edge: u32, r: &RECT, free: &RECT) -> bool {
    match edge { ABE_LEFT => r.left >= free.left, ABE_RIGHT => r.right <= free.right, ABE_BOTTOM => r.bottom <= free.bottom, _ => r.top >= free.top }
}
/// how much more than the strip Windows keeps free on that side: 0 is right, under 0 the strip is not counted
pub(crate) fn gap(edge: u32, work: &RECT, room: &RECT) -> i32 {
    match edge { ABE_LEFT => work.left - room.left, ABE_RIGHT => room.right - work.right, ABE_BOTTOM => room.bottom - work.bottom, _ => work.top - room.top }
}
/// (display, its area, side, thickness, how much more) where another program keeps a strip on the same side: that stays so
type Extra = (isize, RECT, u32, i32, i32);
static EXTRA: Mutex<Vec<Extra>> = Mutex::new(vec![]);
/// the programs get another look after a strip was put right
static AGAIN: AtomicBool = AtomicBool::new(false);
pub(crate) fn seated(mon: isize, e: u32, t: i32, a: RECT) -> bool {
    let g = gap(e, &screens(HMONITOR(mon as *mut _)).1, &split(e, t, a).1);
    g == 0 || g > 0 && EXTRA.lock().map(|x| x.contains(&(mon, a, e, t, g))).unwrap_or(false)
}
/// puts a strip there and looks whether Windows really keeps that much free, no less and no more.
///  - less: now and then Windows writes the strip down without counting again, and asking the same once more changes nothing:
///    a strip of another size for a moment makes it count
///  - more: the strip was put beside Windows' own taskbar, just before that one went away: it is taken out and put there again
pub(crate) fn hold(h: HWND, mon: isize, e: u32, t: i32, a: RECT) {
    if t <= 0 || a.right <= a.left { return; }
    let room = split(e, t, a).1;
    let now = || gap(e, &screens(HMONITOR(mon as *mut _)).1, &room);
    let mut g = now();
    for n in 0..6 {
        if !on() { return; }
        if n > 0 || g > 0 { if g > 0 { undock_at(h); nap(120); } else { dock_at(h, e, t + 1, a); nap(90); } }
        dock_at(h, e, t, a);
        for _ in 0..6 { nap(40); g = now(); if g == 0 { break; } }
        if g == 0 { break; }
    }
    if let Ok(mut x) = EXTRA.lock() { x.retain(|x| x.0 != mon); if g > 0 { x.push((mon, a, e, t, g)); } }
    AGAIN.store(true, Ordering::SeqCst);
}
/// the part of this screen beside the strip (the other displays have one of their own, or none)
pub fn free(mon: RECT) -> RECT {
    let a = AREA.lock().map(|a| *a).unwrap_or_default();
    if on() && a == mon { return split(EDGE.load(Ordering::SeqCst), TOP.load(Ordering::SeqCst), mon).1; }
    crate::bars::strips().into_iter().find(|b| b.0 == mon).map(|b| split(b.1, b.2, mon).1).unwrap_or(mon)
}
fn strip(what: u32, d: &mut APPBARDATA) -> usize { unsafe { SHAppBarMessage(what, d) } }
/// Windows gives the book's title bar its own strip, so maximised programs end at it
fn dock() {
    let (h, t, a) = (hwnd(WIN.load(Ordering::SeqCst)), TOP.load(Ordering::SeqCst), AREA.lock().map(|a| *a).unwrap_or_default());
    if t <= 0 || a.right <= a.left { return; }
    dock_at(h, EDGE.load(Ordering::SeqCst), t, a);
}
pub(crate) fn dock_at(h: HWND, e: u32, t: i32, a: RECT) {
    let mut d = APPBARDATA { cbSize: std::mem::size_of::<APPBARDATA>() as u32, hWnd: h, uCallbackMessage: WM_APP + 0x7B, uEdge: e, rc: split(e, t, a).0, ..Default::default() };
    strip(ABM_NEW, &mut d);                                                // says no when it is known already; that is fine
    strip(ABM_QUERYPOS, &mut d);
    d.rc = split(e, t, d.rc).0;                                             // another strip stands there too: as thick as it was
    strip(ABM_SETPOS, &mut d);
}
fn seat() {
    let _g = MOVING.lock();
    if !on() { return; }
    hold(hwnd(WIN.load(Ordering::SeqCst)), display(), EDGE.load(Ordering::SeqCst), TOP.load(Ordering::SeqCst), AREA.lock().map(|a| *a).unwrap_or_default());
}
fn undock() { undock_at(hwnd(WIN.load(Ordering::SeqCst))); }
pub(crate) fn undock_at(h: HWND) {
    let mut d = APPBARDATA { cbSize: std::mem::size_of::<APPBARDATA>() as u32, hWnd: h, ..Default::default() };
    strip(ABM_REMOVE, &mut d);
}
/// after a crash: Windows looks at its strips again, and the one of a window that is gone goes too
fn strip_gone() {
    unsafe {
        let Ok(h) = CreateWindowExW(WS_EX_TOOLWINDOW, w!("STATIC"), w!(""), WS_POPUP, 0, 0, 1, 1, None, None, None, None) else { return };
        let mut d = APPBARDATA { cbSize: std::mem::size_of::<APPBARDATA>() as u32, hWnd: h, uCallbackMessage: WM_APP + 1, uEdge: ABE_TOP, rc: RECT { left: 0, top: 0, right: 1, bottom: 1 }, ..Default::default() };
        strip(ABM_NEW, &mut d);
        strip(ABM_SETPOS, &mut d);
        strip(ABM_REMOVE, &mut d);
        let _ = DestroyWindow(h);
    }
}
/// how thick the title bar is in real pixels, and its side of the screen; another theme, size, scale or side: again
#[tauri::command]
pub async fn desk_top(px: f64, edge: String) {
    let px = px.clamp(0.0, 400.0).round() as i32;
    let e = match edge.as_str() { "left" => ABE_LEFT, "right" => ABE_RIGHT, "bottom" => ABE_BOTTOM, _ => ABE_TOP };
    let side = EDGE.swap(e, Ordering::SeqCst) != e;
    if (TOP.swap(px, Ordering::SeqCst) != px || side) && on() { let _ = tauri::async_runtime::spawn_blocking(seat).await; }
}
/// a program that lies over the strip anyway goes beside it: windows put there by hand, and the ones that fill the screen without
/// asking Windows how much there is. Real full screen (a game, a film, F11) has no window frame and stays, as with the taskbar
fn below(tried: &mut std::collections::HashMap<isize, u8>, list: &[isize]) {
    if AGAIN.swap(false, Ordering::SeqCst) { tried.clear(); }
    let a = AREA.lock().map(|a| *a).unwrap_or_default();
    below_one(tried, list, a, EDGE.load(Ordering::SeqCst), TOP.load(Ordering::SeqCst));
    for (a, e, t) in crate::bars::strips() { below_one(tried, list, a, e, t); }
}
fn below_one(tried: &mut std::collections::HashMap<isize, u8>, list: &[isize], a: RECT, edge: u32, t: i32) {
    if t <= 0 || unsafe { GetAsyncKeyState(VK_LBUTTON.0 as i32) } < 0 { return; }
    let mon = unsafe { MonitorFromPoint(POINT { x: (a.left + a.right) / 2, y: (a.top + a.bottom) / 2 }, MONITOR_DEFAULTTONEAREST) };
    let (work, room) = (screens(mon).1, split(edge, t, a).1);
    if !clear_of(edge, &work, &room) { return; }                                        // the strip is not there (yet)
    let only = if cfg!(debug_assertions) { std::env::var("TWB_BELOW_ONLY").ok() } else { None };   // a test build leaves other programs alone
    unsafe {
        for h in list.iter().map(|h| hwnd(*h)) {
            if IsIconic(h).as_bool() || MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST) != mon { continue; }
            let mut e = RECT::default();
            if DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS, &mut e as *mut _ as *mut _, 16).is_err() { continue; }
            let id = h.0 as isize;
            let max = IsZoomed(h).as_bool();
            // maximised when Windows kept more free than now, and never told: it ends short of the taskbar
            let short = max && gap(edge, &e, &work) > 2;
            if clear_of(edge, &e, &room) && !short { if !max || gap(edge, &e, &work) == 0 { tried.remove(&id); } continue; }
            let st = GetWindowLongW(h, GWL_STYLE) as u32;
            let all = e.left <= a.left && e.top <= a.top && e.right >= a.right && e.bottom >= a.bottom;
            if st & WS_THICKFRAME.0 == 0 && st & WS_CAPTION.0 != WS_CAPTION.0 || all && !max || e.bottom <= a.top || e.right <= a.left || e.left >= a.right || e.top >= a.bottom { continue; }
            if only.as_ref().is_some_and(|o| { let mut b = [0u16; 160]; let n = GetWindowTextW(h, &mut b).max(0) as usize; !String::from_utf16_lossy(&b[..n]).contains(o.as_str()) }) { continue; }
            let n = tried.entry(id).or_insert(0);
            if *n >= 3 { continue; }                                      // it wants to be there
            *n += 1;
            let fl = SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS;
            let r = rect_of(h);
            // (the rim of a maximised window hangs over the edges of the room)
            if max { let _ = SetWindowPos(h, None, work.left + r.left - e.left, work.top + r.top - e.top, work.right - work.left + (r.right - r.left) - (e.right - e.left), work.bottom - work.top + (r.bottom - r.top) - (e.bottom - e.top), fl); continue; }
            let (x, y, w, tall) = beside(edge, &e, &work, &room);
            // (the window's own size has an invisible rim around what you see)
            let _ = SetWindowPos(h, None, r.left + x, r.top + y, r.right - r.left - w, r.bottom - r.top - tall, fl);
        }
    }
}

/// how far a window moves to stay off the strip (x, y), and how much smaller it gets when it is larger than the room there (wide, tall)
fn beside(edge: u32, e: &RECT, work: &RECT, room: &RECT) -> (i32, i32, i32, i32) {
    let less = |len: i32, most: i32| (len - most).clamp(0, (len - 200).max(0));
    let (w, h) = (less(e.right - e.left, work.right - work.left), less(e.bottom - e.top, work.bottom - work.top));
    match edge {
        ABE_LEFT => (room.left - e.left, 0, w, 0),
        ABE_RIGHT => (room.right - e.right + w, 0, w, 0),
        ABE_BOTTOM => (0, room.bottom - e.bottom + h, 0, h),
        _ => (0, room.top - e.top, 0, h),
    }
}

/* ---------- desktop mode ---------- */
static ON: AtomicBool = AtomicBool::new(false);
static RAISE: [AtomicBool; 2] = [AtomicBool::new(false), AtomicBool::new(false)];     // in front of the programs: the first book, the second
fn raise_of(h: HWND) -> &'static AtomicBool { &RAISE[is_second(h) as usize] }
static WIN: AtomicIsize = AtomicIsize::new(0);
static HOOKED: AtomicBool = AtomicBool::new(false);
static AREA: Mutex<RECT> = Mutex::new(RECT { left: 0, top: 0, right: 0, bottom: 0 });
static WAS: Mutex<Option<(RECT, bool)>> = Mutex::new(None);

/// the book's window in desktop mode: always the size of the screen and always the lowest window
unsafe extern "system" fn low(h: HWND, m: u32, wp: WPARAM, lp: LPARAM, _: usize, _: usize) -> LRESULT {
    if ON.load(Ordering::Relaxed) {
        if m == WM_WINDOWPOSCHANGING && lp.0 != 0 && !unsafe { IsIconic(h) }.as_bool() {
            let p = unsafe { &mut *(lp.0 as *mut WINDOWPOS) };
            if let Some(a) = area_of(h).try_lock().ok().filter(|a| a.right > a.left) { (p.x, p.y, p.cx, p.cy) = (a.left, a.top, a.right - a.left, a.bottom - a.top); }
            // open, it lies in front of Rainmeter's elements: a click must not send it under them again
            if !raise_of(h).load(Ordering::Relaxed) && !LIFT.load(Ordering::Relaxed) { if front_of(h).load(Ordering::Relaxed) && !SINK.load(Ordering::Relaxed) { p.flags |= SWP_NOZORDER; } else { p.hwndInsertAfter = HWND_BOTTOM; p.flags &= !SWP_NOZORDER; } }
        }
        // the PC goes off in desktop mode: Windows gets its own looks back first
        if m == WM_ENDSESSION && wp.0 != 0 { ON.store(false, Ordering::SeqCst); crate::looks::undress(); if !bars().is_empty() { bar_back(); } return LRESULT(0); }
        if m == WM_SYSCOMMAND && matches!((wp.0 & 0xFFF0) as u32, SC_MINIMIZE | SC_MAXIMIZE | SC_MOVE | SC_SIZE) { return LRESULT(0); }
    }
    unsafe { DefSubclassProc(h, m, wp, lp) }
}
pub fn on() -> bool { ON.load(Ordering::SeqCst) }
/// the display the book is the desktop of
pub(crate) fn display() -> isize { unsafe { MonitorFromWindow(hwnd(WIN.load(Ordering::SeqCst)), MONITOR_DEFAULTTONEAREST) }.0 as isize }
/// every window, the front one first
pub(crate) fn in_front() -> Vec<isize> { let mut v: Vec<isize> = vec![]; unsafe { let _ = EnumWindows(Some(each), LPARAM(&mut v as *mut _ as isize)); } v }

/// x, y: beside the logo, so the Windows key opens Start there as well
#[tauri::command]
pub async fn desk_set(app: tauri::AppHandle, on: bool, x: f64, y: f64, at: Option<String>) -> Result<bool, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    let a = app.clone();
    app.run_on_main_thread(move || { let _ = tx.send(if on { enter(&a, at.as_deref().and_then(by_name)) } else { leave(&a); Ok(()) }); }).map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || rx.recv_timeout(Duration::from_secs(8)).unwrap_or(Err("The window did not answer".into()))).await.map_err(|e| e.to_string())??;
    if on {
        std::thread::spawn(move || { nap(900); if self::on() { if let ((Some(st), se), Some(p)) = (start_windows(), self::at(x, y)) { if cloaked(st) { remember(&[Some(st), se]); place(st, se, p.x, p.y); } } } });
    }
    Ok(self::on())
}
fn enter(app: &tauri::AppHandle, to: Option<isize>) -> Result<(), String> {
    if on() { return Ok(()); }
    let w = crate::shell::main_window(app).ok_or("No window")?;
    if !leave_bar() && !start_guard() { return Err("The book could not start the guard that brings the taskbar back, so it left the taskbar alone".into()); }
    let h = main_hwnd().ok_or("No window")?;
    let max = w.is_maximized().unwrap_or(false);
    if max { let _ = w.unmaximize(); }
    if let Ok(mut s) = WAS.lock() { *s = Some((rect_of(h), max)); }
    if let Ok(mut a) = AREA.lock() { *a = screens(to.map(|m| HMONITOR(m as *mut _)).unwrap_or_else(|| unsafe { MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST) })).0; }
    WIN.store(h.0 as isize, Ordering::SeqCst);
    ON.store(true, Ordering::SeqCst);
    unsafe {
        if !HOOKED.swap(true, Ordering::SeqCst) { let _ = SetWindowSubclass(h, Some(low), 0x7B, 0); }
        // a window over the whole screen is not a game: Windows keeps showing messages
        let _ = SetPropW(h, w!("NonRudeHWND"), Some(windows::Win32::Foundation::HANDLE(1 as *mut _)));
        let _ = SetWindowPos(h, Some(HWND_BOTTOM), 0, 0, 0, 0, SWP_NOACTIVATE | SWP_FRAMECHANGED);
    }
    bar_off();
    dock();
    crate::tray::start();
    if !leave_bar() { clear_screen(); }
    std::thread::spawn(watch);
    util::emit("desk:state", true);
    crate::rain::changed();
    Ok(())
}
/// the programs on this screen step aside, so the new desktop can be seen (they stand in the title bar)
fn clear_screen() {
    let mine = unsafe { MonitorFromWindow(hwnd(WIN.load(Ordering::SeqCst)), MONITOR_DEFAULTTONEAREST) };
    let mut v: Vec<isize> = vec![];
    unsafe {
        let _ = EnumWindows(Some(each), LPARAM(&mut v as *mut _ as isize));
        for h in v.into_iter().map(hwnd).filter(|h| is_program(*h) && !IsIconic(*h).as_bool()) {
            if MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST) == mine { let _ = ShowWindowAsync(h, SW_SHOWMINNOACTIVE); }
        }
    }
}
/// the window as it was, and the taskbar back
pub fn leave(app: &tauri::AppHandle) {
    if !ON.swap(false, Ordering::SeqCst) { return; }
    FRONT.store(false, Ordering::SeqCst);
    { let a = app.clone(); std::thread::spawn(move || shut_second(&a)); }
    crate::find::end();
    { let _g = MOVING.lock(); undock(); }
    std::thread::spawn(crate::bars::end);
    crate::tray::stop();
    bar_back();
    std::thread::spawn(crate::looks::undress);
    start_back();
    if let Some(h) = main_hwnd() {
        let (r, max) = WAS.lock().ok().and_then(|mut w| w.take()).unwrap_or((RECT { left: 80, top: 60, right: 1440, bottom: 920 }, false));
        unsafe {
            let _ = RemovePropW(h, w!("NonRudeHWND"));
            if RAISE[0].swap(false, Ordering::SeqCst) { skins_down(); let _ = SetWindowPos(h, Some(HWND_NOTOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE); }
            let _ = SetWindowPos(h, Some(HWND_TOP), r.left, r.top, r.right - r.left, r.bottom - r.top, SWP_FRAMECHANGED);
        }
        if max { if let Some(w) = crate::shell::main_window(app) { let _ = w.maximize(); } }
    }
    util::emit("desk:state", false);
    crate::rain::changed();
}
/* ---------- Rainmeter's elements and the book: put away, the book lies under them like a desktop; open, it lies in front of them ---------- */
static FRONT: AtomicBool = AtomicBool::new(false);
static SINK: AtomicBool = AtomicBool::new(false);
static LIFT: AtomicBool = AtomicBool::new(false);
static STACK: Mutex<()> = Mutex::new(());
/// the book goes under every window
fn sink(book: HWND) {
    SINK.store(true, Ordering::SeqCst);
    unsafe { let _ = SetWindowPos(book, Some(HWND_BOTTOM), 0, 0, 0, 0, SWP_NOACTIVATE); }
    SINK.store(false, Ordering::SeqCst);
}
/// every element in its place: under the open book (not the ones you set to “always on top”), or above it
fn stack(book: HWND) {
    let _g = STACK.lock();
    if !front_of(book).load(Ordering::SeqCst) { return skins_above(book); }
    skins_down();
    // Rainmeter keeps its windows where they are, so the book itself moves: to just above the highest of them, still under every program
    let top = |h: HWND| unsafe { GetWindowLongW(h, GWL_EXSTYLE) } as u32 & WS_EX_TOPMOST.0 != 0;
    let Some((h, _)) = skins(book).into_iter().find(|(h, under)| !under && !top(*h)) else { return };
    let over = unsafe { GetWindow(h, GW_HWNDPREV) }.ok().filter(|p| *p != book && !top(*p)).unwrap_or(HWND_TOP);
    LIFT.store(true, Ordering::SeqCst);
    unsafe { let _ = SetWindowPos(book, Some(over), 0, 0, 0, 0, SWP_NOACTIVATE); }
    LIFT.store(false, Ordering::SeqCst);
}
/// the page says whether the book is open in front of the elements
#[tauri::command]
pub async fn desk_front(window: tauri::Window, on: bool) {
    let Ok(h) = window.hwnd().map(|h| h.0 as isize) else { return };
    let was = front_of(hwnd(h)).swap(on, Ordering::SeqCst);
    if self::on() { if was != on { let _ = tauri::async_runtime::spawn_blocking(move || stack(hwnd(h))).await; } settle(); }
}
/// an element has just been put on the desktop: it takes its place at once, not at the next look
pub fn settle() {
    static BUSY: AtomicBool = AtomicBool::new(false);
    if !on() || BUSY.swap(true, Ordering::SeqCst) { return; }
    std::thread::spawn(|| { for _ in 0..40 { if !on() { break; } books().for_each(stack); nap(30); } BUSY.store(false, Ordering::SeqCst); });
}
static UP: Mutex<Vec<isize>> = Mutex::new(vec![]);                        // the ones lifted together with the book (Windows + D)
/// (element, does it lie under the book?) from the front to the back
fn skins(book: HWND) -> Vec<(HWND, bool)> {
    if unsafe { FindWindowExW(None, None, w!("RainmeterMeterWindow"), None) }.is_err() { return vec![]; }      // no elements: nothing to look through
    let mut v: Vec<isize> = vec![];
    unsafe { let _ = EnumWindows(Some(each), LPARAM(&mut v as *mut _ as isize)); }
    let mut under = false;
    v.into_iter().map(hwnd).filter_map(|h| { if h == book { under = true; return None; } (class_of(h) == "RainmeterMeterWindow").then_some((h, under)) }).collect()
}
fn skins_down() {
    for h in UP.lock().map(|mut u| std::mem::take(&mut *u)).unwrap_or_default() { unsafe { let _ = SetWindowPos(hwnd(h), Some(HWND_NOTOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS); } }
}
fn skins_above(book: HWND) {
    let l = skins(book);
    if raise_of(book).load(Ordering::SeqCst) {
        for (h, _) in l.iter().rev().filter(|(_, under)| *under) {
            let top = unsafe { GetWindowLongW(*h, GWL_EXSTYLE) } as u32 & WS_EX_TOPMOST.0 != 0;
            if !top { if let Ok(mut u) = UP.lock() { if !u.contains(&(h.0 as isize)) { u.push(h.0 as isize); } } }
            unsafe { let _ = SetWindowPos(*h, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS); }
        }
    } else if l.iter().any(|(_, under)| *under) { sink(book); }
}
/// something in the book was opened from the search: the book comes in front of the programs, as with Windows + D, until you go back to one on that display
pub fn raise() { lift(hwnd(WIN.load(Ordering::SeqCst))); }
pub(crate) fn lift(h: HWND) {
    if !on() || h.is_invalid() { return; }
    raise_of(h).store(true, Ordering::SeqCst);
    unsafe { let _ = SetWindowPos(h, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOACTIVATE); let _ = SetForegroundWindow(h); }
}
#[tauri::command]
pub fn desk_raise() { raise(); }
/// Windows' own windows that are in front for a moment only: panels, Alt + Tab, all windows, its taskbars
const PASSING: [&str; 9] = ["Windows.UI.Core.CoreWindow", "XamlExplorerHostIslandWindow", "MultitaskingViewFrame", "TaskSwitcherWnd", "ForegroundStaging", "Shell_TrayWnd", "Shell_SecondaryTrayWnd", "NotifyIconOverflowWindow", "TopLevelWindowForOverflowXamlIsland"];
/// a few times a second, in desktop mode only: is the taskbar still away, the book still on the screen, and which programs are open?
fn watch() {
    let (mut last, mut n, mut tried, mut lang) = (String::new(), 0u32, std::collections::HashMap::new(), None);
    while on() {
        bar_off();
        let h = hwnd(WIN.load(Ordering::SeqCst));
        unsafe {
            if IsWindowVisible(h).as_bool() {
                if IsIconic(h).as_bool() { let _ = ShowWindow(h, SW_SHOWNOACTIVATE); }
                // Windows + D puts Windows' own desktop in front of everything. The book is the desktop, so it goes on top
                // until a program on its display comes to the front again; what you do on another display leaves it where it is
                let f = GetForegroundWindow();
                let c = class_of(f);
                if matches!(c.as_str(), "Progman" | "WorkerW") {
                    for b in books() { raise_of(b).store(true, Ordering::SeqCst); let _ = SetWindowPos(b, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOACTIVATE); }
                    let _ = SetForegroundWindow(h);
                } else if books().all(|b| b != f) && !f.is_invalid() && !IsIconic(f).as_bool() && !PASSING.contains(&c.as_str()) {
                    let m = mon_of(f);
                    for b in books().filter(|b| raise_of(*b).load(Ordering::SeqCst) && mon_of(*b) == m) {
                        let _ = SetWindowPos(b, Some(HWND_NOTOPMOST), 0, 0, 0, 0, SWP_NOACTIVATE);
                        raise_of(b).store(false, Ordering::SeqCst);
                        skins_down();
                        sink(b);
                    }
                }
            }
            books().for_each(stack);
            if n % 12 == 6 { look_second(); }
            if n % 12 == 0 {                                                // another screen size or scale
                let (m, _) = screens(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST));
                let new = AREA.lock().map(|mut a| { let c = *a != m && m.right > m.left; if c { *a = m; } c }).unwrap_or(false);
                if new { let _ = SetWindowPos(h, None, 0, 0, 0, 0, SWP_NOACTIVATE | SWP_NOZORDER); }
                if on() && (new || !seated(display(), EDGE.load(Ordering::SeqCst), TOP.load(Ordering::SeqCst), m)) { seat(); }   // also when Explorer started again
            }
        }
        let list = programs();                                              // looked up once, for both
        below(&mut tried, &list);
        if n % 2 == 0 {
            let l = describe(list);
            let t = l.to_string();
            if t != last { last = t; crate::bars::wins(&l); util::emit("desk:wins", l); }
            let f = unsafe { GetForegroundWindow() };
            let now = Some(crate::tray::language(f));
            if now != lang && !f.is_invalid() { util::emit("desk:lang", now.clone().flatten()); lang = now; }
        }
        crate::bars::look(n);
        n = n.wrapping_add(1);
        nap(250);
    }
}

/* ---------- the book on another display, and a second book ---------- */
static WIN2: AtomicIsize = AtomicIsize::new(0);
static AREA2: Mutex<RECT> = Mutex::new(RECT { left: 0, top: 0, right: 0, bottom: 0 });
static FRONT2: AtomicBool = AtomicBool::new(false);
fn is_second(h: HWND) -> bool { let w = WIN2.load(Ordering::SeqCst); w != 0 && w == h.0 as isize }
fn area_of(h: HWND) -> &'static Mutex<RECT> { if is_second(h) { &AREA2 } else { &AREA } }
fn front_of(h: HWND) -> &'static AtomicBool { if is_second(h) { &FRONT2 } else { &FRONT } }
/// the open books' windows, the first one first
fn books() -> impl Iterator<Item = HWND> { [WIN.load(Ordering::SeqCst), WIN2.load(Ordering::SeqCst)].into_iter().filter(|h| *h != 0).map(hwnd).filter(|h| unsafe { IsWindow(Some(*h)) }.as_bool()) }
fn mon_of(h: HWND) -> isize { unsafe { MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST) }.0 as isize }
/// Windows' own name of a display (\\\\.\\DISPLAY2): it stays the same when the PC starts again
fn name_of(m: isize) -> String {
    let mut i = MONITORINFOEXW::default();
    i.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
    unsafe { let _ = GetMonitorInfoW(HMONITOR(m as *mut _), &mut i.monitorInfo); }
    String::from_utf16_lossy(&i.szDevice).trim_end_matches('\0').to_string()
}
fn by_name(n: &str) -> Option<isize> { crate::bars::displays().into_iter().find(|m| name_of(*m) == n) }
/// the second book, when it is the one on this display
pub(crate) fn second_on(m: isize) -> Option<HWND> { let h = WIN2.load(Ordering::SeqCst); (h != 0 && mon_of(hwnd(h)) == m).then(|| hwnd(h)) }
fn cursor() -> POINT { let mut p = POINT::default(); unsafe { let _ = GetCursorPos(&mut p); } p }
fn this(w: &tauri::Window) -> Option<HWND> { w.hwnd().ok().map(|h| hwnd(h.0 as isize)) }
/// every display, where it lies, and which book is on it
#[tauri::command]
pub fn desk_displays(window: tauri::Window) -> Value {
    let (me, second) = (this(&window), hwnd(WIN2.load(Ordering::SeqCst)));
    let here = me.map(mon_of).unwrap_or(0);
    let other = books().find(|b| Some(*b) != me).map(mon_of);
    json!({ "second": !second.is_invalid(), "list": crate::bars::displays().into_iter().map(|m| { let r = screens(HMONITOR(m as *mut _)).0; json!({ "id": name_of(m), "x": r.left, "y": r.top, "w": r.right - r.left, "h": r.bottom - r.top, "here": m == here, "other": Some(m) == other }) }).collect::<Vec<_>>() })
}
static SHIFT: Mutex<()> = Mutex::new(());
/// the book goes to another display: the one named, or the one under the mouse. Where the other book is, they change places.
/// Answers whether it moved, and where the mouse is on the book's display (0 to 1)
#[tauri::command]
pub async fn desk_move(window: tauri::Window, to: Option<String>) -> Result<Value, String> {
    let h = this(&window).ok_or("No window")?.0 as isize;
    tauri::async_runtime::spawn_blocking(move || {
        let _g = SHIFT.lock();
        if !on() { return Err("Only in desktop mode".to_string()); }
        let (h, p) = (hwnd(h), cursor());
        let mon = match &to { Some(n) => by_name(n).ok_or("That display is not there now")?, None => unsafe { MonitorFromPoint(p, MONITOR_DEFAULTTONEAREST) }.0 as isize };
        let from = mon_of(h);
        if mon != from {
            let first = hwnd(WIN.load(Ordering::SeqCst));
            let other = books().find(|b| *b != h).filter(|b| mon_of(*b) == mon);
            if h == first { shift_first(mon); } else if other.is_some() { shift_first(from); }
            if h != first { seat_second(mon); } else if other.is_some() { seat_second(from); }
            // the book was put there to be seen: programs on that display don't hide it
            if programs().into_iter().any(|w| !unsafe { IsIconic(hwnd(w)) }.as_bool() && mon_of(hwnd(w)) == mon) { lift(h); }
            tell_second();
        }
        let a = area_of(h).lock().map(|a| *a).unwrap_or_default();
        let part = |v: i32, lo: i32, hi: i32| ((v - lo) as f64 / (hi - lo).max(1) as f64).clamp(0.0, 1.0);
        Ok(json!({ "moved": mon != from, "at": name_of(mon), "x": part(p.x, a.left, a.right), "y": part(p.y, a.top, a.bottom) }))
    }).await.map_err(|e| e.to_string())?
}
/// the first book with its taskbar; the display it leaves gets a taskbar like the others
fn shift_first(mon: isize) {
    let h = hwnd(WIN.load(Ordering::SeqCst));
    { let _g = MOVING.lock(); undock(); if let Ok(mut a) = AREA.lock() { *a = screens(HMONITOR(mon as *mut _)).0; } }
    for _ in 0..2 { unsafe { let _ = SetWindowPos(h, None, 0, 0, 0, 0, SWP_NOACTIVATE | SWP_NOZORDER | SWP_FRAMECHANGED); } }      // the second time in the new display's scale
    crate::bars::sync();
    seat();
}
/// the second book fills its display beside the taskbar there
fn seat_second(mon: isize) {
    let h = hwnd(WIN2.load(Ordering::SeqCst));
    if h.is_invalid() { return; }
    let r = free(screens(HMONITOR(mon as *mut _)).0);
    if let Ok(mut a) = AREA2.lock() { *a = r; }
    for _ in 0..2 { unsafe { let _ = SetWindowPos(h, None, r.left, r.top, r.right - r.left, r.bottom - r.top, SWP_NOACTIVATE | SWP_NOZORDER | SWP_FRAMECHANGED); } }
}
/// its display went, or changed: it goes, or takes the new size
fn look_second() {
    let h = hwnd(WIN2.load(Ordering::SeqCst));
    if h.is_invalid() {
        // its display went away for a while (asleep, switched off): it comes back with it
        if LOST.load(Ordering::SeqCst) && crate::bars::displays().len() > 1 && LOST.swap(false, Ordering::SeqCst) { if let Some(a) = util::APP.get() { let a = a.clone(); tauri::async_runtime::spawn(async move { let _ = desk_second(a, true, None).await; }); } }
        return;
    }
    if AREA2.lock().map(|a| a.right <= a.left).unwrap_or(true) { return; }       // it has no place yet
    let (m, own) = (mon_of(h), mon_of(hwnd(WIN.load(Ordering::SeqCst))));
    if m == own { if let Ok(_g) = SHIFT.try_lock() { if mon_of(h) == mon_of(hwnd(WIN.load(Ordering::SeqCst))) { if let Some(a) = util::APP.get() { shut_second(a); LOST.store(true, Ordering::SeqCst); } } } return; }
    if unsafe { IsIconic(h) }.as_bool() { unsafe { let _ = ShowWindow(h, SW_SHOWNOACTIVATE); } }
    let want = free(screens(HMONITOR(m as *mut _)).0);
    if AREA2.lock().map(|a| *a != want).unwrap_or(false) { seat_second(m); }
}
/// the first book's page keeps whether there is a second one, and where
fn tell_second() { let h = hwnd(WIN2.load(Ordering::SeqCst)); util::emit("desk:second", if h.is_invalid() { Value::Null } else { json!(name_of(mon_of(h))) }); }
static LOST: AtomicBool = AtomicBool::new(false);
fn shut_second(app: &tauri::AppHandle) -> bool {
    LOST.store(false, Ordering::SeqCst);
    if WIN2.swap(0, Ordering::SeqCst) == 0 { return false; }
    FRONT2.store(false, Ordering::SeqCst);
    RAISE[1].store(false, Ordering::SeqCst);
    if let Ok(mut a) = AREA2.lock() { *a = RECT::default(); }
    crate::shell::end_second(app);
    true
}
pub fn close_second(app: &tauri::AppHandle) { if shut_second(app) { tell_second(); } }
/// a second book on another display (at = its name), or away with it
#[tauri::command]
pub async fn desk_second(app: tauri::AppHandle, on: bool, at: Option<String>) -> Result<(), String> {
    if !on { let _ = tauri::async_runtime::spawn_blocking(move || close_second(&app)).await; return Ok(()); }
    if !self::on() { return Err("Only in desktop mode".into()); }
    let own = display();
    let mon = at.as_deref().and_then(by_name).filter(|m| *m != own).or_else(|| crate::bars::displays().into_iter().find(|m| *m != own)).ok_or("There is only one display now")?;
    if WIN2.load(Ordering::SeqCst) == 0 {
        let w = crate::shell::second(&app).map_err(|e| e.to_string())?;
        let h = this(&w).ok_or("No window")?.0 as isize;
        WIN2.store(h, Ordering::SeqCst);
        let (tx, rx) = tokio::sync::oneshot::channel();
        app.run_on_main_thread(move || {
            let h = hwnd(h);
            unsafe {
                let _ = SetWindowSubclass(h, Some(low), 0x7C, 0);
                let ex = GetWindowLongW(h, GWL_EXSTYLE);
                SetWindowLongW(h, GWL_EXSTYLE, (ex | WS_EX_TOOLWINDOW.0 as i32) & !(WS_EX_APPWINDOW.0 as i32));       // not a program of its own in Alt + Tab
                let _ = SetPropW(h, w!("NonRudeHWND"), Some(windows::Win32::Foundation::HANDLE(1 as *mut _)));
            }
            let _ = tx.send(());
        }).map_err(|e| e.to_string())?;
        let _ = rx.await;
    }
    tauri::async_runtime::spawn_blocking(move || {
        let _g = SHIFT.lock();
        seat_second(mon);
        let h = hwnd(WIN2.load(Ordering::SeqCst));
        unsafe { let _ = ShowWindow(h, SW_SHOWNOACTIVATE); }
        sink(h);
        tell_second();
    }).await.map_err(|e| e.to_string())
}
/// the small shut book while you carry it over another display: a window of its own that follows the mouse and lets every click through
static GHOST: AtomicU64 = AtomicU64::new(0);
#[tauri::command]
pub async fn desk_ghost(app: tauri::AppHandle, window: tauri::Window, on: bool, look: Option<Value>) -> Result<(), String> {
    use tauri::Manager;
    const LABEL: &str = "twb-ghost";
    let n = GHOST.fetch_add(1, Ordering::SeqCst) + 1;
    if let Some(w) = app.get_webview_window(LABEL) { let _ = w.destroy(); }
    if !on || !self::on() { return Ok(()); }
    let home = this(&window).map(mon_of).ok_or("No window")?;
    for _ in 0..20 { if app.get_webview_window(LABEL).is_none() { break; } tokio::time::sleep(Duration::from_millis(15)).await; }
    let g = tauri::WebviewWindowBuilder::new(&app, LABEL, tauri::WebviewUrl::App("ghost.html".into()))
        .title("The Windows Book").decorations(false).resizable(false).shadow(false).transparent(true).always_on_top(true).skip_taskbar(true).visible(false).focused(false).inner_size(220.0, 300.0)
        .initialization_script(format!("window.__twbLook = {};", look.unwrap_or(Value::Null)))
        .on_navigation(|u| crate::tools::own_page(u, "/ghost.html")).on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
        .build().map_err(|e| e.to_string())?;
    crate::webtune::setup(&g);
    let _ = g.set_ignore_cursor_events(true);
    let h = g.hwnd().map_err(|e| e.to_string())?.0 as isize;
    unsafe { let ex = GetWindowLongW(hwnd(h), GWL_EXSTYLE); SetWindowLongW(hwnd(h), GWL_EXSTYLE, ex | (WS_EX_NOACTIVATE.0 | WS_EX_TOOLWINDOW.0) as i32); }
    std::thread::spawn(move || {
        let mut shown = false;
        for _ in 0..7500 {                                                // at most a minute
            if GHOST.load(Ordering::SeqCst) != n || !self::on() { break; }
            let p = cursor();
            let m = unsafe { MonitorFromPoint(p, MONITOR_DEFAULTTONEAREST) }.0 as isize;
            let k = crate::bars::scale(m);
            let (w, t) = ((220.0 * k) as i32, (300.0 * k) as i32);
            unsafe {
                if m != home { let _ = SetWindowPos(hwnd(h), Some(HWND_TOPMOST), p.x - w / 2, p.y - t * 2 / 5 - t / 50, w, t, SWP_NOACTIVATE); if !shown { let _ = ShowWindow(hwnd(h), SW_SHOWNOACTIVATE); shown = true; } }
                else if shown { let _ = ShowWindow(hwnd(h), SW_HIDE); shown = false; }
            }
            nap(8);
        }
        if GHOST.load(Ordering::SeqCst) == n { let _ = g.destroy(); }
    });
    Ok(())
}

/* ---------- the open programs (the taskbar is gone, so the book lists them) ---------- */
unsafe extern "system" fn each(h: HWND, lp: LPARAM) -> BOOL {
    let v = unsafe { &mut *(lp.0 as *mut Vec<isize>) };
    v.push(h.0 as isize);
    BOOL(1)
}
pub(crate) fn is_program(h: HWND) -> bool {
    unsafe {
        if !IsWindowVisible(h).as_bool() || cloaked(h) || pid_of(h) == std::process::id() { return false; }
        let ex = GetWindowLongW(h, GWL_EXSTYLE) as u32;
        if ex & WS_EX_APPWINDOW.0 == 0 && (ex & (WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0) != 0 || GetWindow(h, GW_OWNER).is_ok_and(|o| !o.is_invalid())) { return false; }
        GetWindowTextLengthW(h) > 0 && !matches!(class_of(h).as_str(), "Progman" | "WorkerW" | "Windows.UI.Core.CoreWindow" | "Shell_TrayWnd")
    }
}
/// every program window, each in a place of its own (not the order they lie in)
fn programs() -> Vec<isize> {
    let mut v: Vec<isize> = vec![];
    unsafe { let _ = EnumWindows(Some(each), LPARAM(&mut v as *mut _ as isize)); }
    v.retain(|h| is_program(hwnd(*h)));
    v.sort_unstable();
    v
}
/// a window's program file: it never changes while the window is there, so Windows is asked once
fn path_of(h: isize) -> String {
    static SEEN: Mutex<std::collections::BTreeMap<(isize, u32), String>> = Mutex::new(std::collections::BTreeMap::new());
    let k = (h, pid_of(hwnd(h)));
    let Ok(mut m) = SEEN.lock() else { return String::new() };
    if let Some(p) = m.get(&k) { return p.clone(); }
    let p = crate::games::proc_path(k.1).unwrap_or_default();
    if m.len() > 200 { m.clear(); }
    if !p.is_empty() { m.insert(k, p.clone()); }
    p
}
fn open_windows() -> Value { describe(programs()) }
fn describe(v: Vec<isize>) -> Value {
    let front = unsafe { GetForegroundWindow() }.0 as isize;
    let calls = crate::tray::calls(front);
    let own = display();
    json!(v.into_iter().take(40).map(|h| {
        let mon = unsafe { MonitorFromWindow(hwnd(h), MONITOR_DEFAULTTONEAREST) }.0 as isize;
        let mut b = [0u16; 160];
        let n = unsafe { GetWindowTextW(hwnd(h), &mut b) }.max(0) as usize;
        json!({ "id": h.to_string(), "title": String::from_utf16_lossy(&b[..n]), "exe": path_of(h), "min": unsafe { IsIconic(hwnd(h)) }.as_bool(), "front": h == front, "call": calls.contains(&h), "mon": mon.to_string(), "here": mon == own })
    }).collect::<Vec<_>>())
}
#[tauri::command]
pub async fn desk_wins() -> Value { tauri::async_runtime::spawn_blocking(open_windows).await.unwrap_or_else(|_| json!([])) }
/// show | min | close one of them
#[tauri::command]
pub fn desk_win(id: String, what: String) -> Result<(), String> {
    let h = hwnd(id.parse().map_err(|_| "Unknown window")?);
    if !unsafe { IsWindow(Some(h)) }.as_bool() || !is_program(h) { return Err("It is closed already".into()); }
    unsafe {
        match what.as_str() {
            "show" => { if IsIconic(h).as_bool() { let _ = ShowWindow(h, SW_RESTORE); } let _ = SetForegroundWindow(h); let _ = BringWindowToTop(h); }
            "min" => { let _ = ShowWindow(h, SW_MINIMIZE); }
            "close" => { let _ = PostMessageW(Some(h), WM_CLOSE, WPARAM(0), LPARAM(0)); }
            _ => return Err("Unknown".into()),
        }
    }
    Ok(())
}
/// the program a window belongs to
pub fn exe_of(id: &str) -> Result<String, String> {
    let h = hwnd(id.parse().map_err(|_| "Unknown window")?);
    if !is_program(h) { return Err("It is closed already".into()); }
    crate::games::proc_path(pid_of(h)).ok_or_else(|| "Windows does not say which program this is".into())
}
/// Windows' own panels that hang on the taskbar: sound, network and battery, messages and the calendar, all windows, the keyboard's language, the desktop
#[tauri::command]
pub fn desk_panel(what: String) { match what.as_str() { "quick" => win_key(Some(b'A' as u16)), "news" => win_key(Some(b'N' as u16)), "tasks" => win_key(Some(9)), "lang" => win_key(Some(32)), "show" => win_key(Some(b'D' as u16)), "up" => press(VK_VOLUME_UP), "down" => press(VK_VOLUME_DOWN), _ => {} } }

pub fn shutdown() { if ON.swap(false, Ordering::SeqCst) { undock(); for (h, ..) in crate::bars::handles() { undock_at(h); } crate::tray::stop(); } start_back(); bar_back(); crate::looks::undress(); }

#[cfg(test)]
mod tests {
    use super::*;
    fn r(left: i32, top: i32, right: i32, bottom: i32) -> RECT { RECT { left, top, right, bottom } }
    /// on the real screen, two thin strips of our own at the left edge: one goes away like Windows' taskbar does, the other has to follow
    #[test]
    #[ignore]
    fn strip_moves_up_live() {
        use windows::core::w;
        unsafe {
            let win = || CreateWindowExW(WS_EX_TOOLWINDOW, w!("STATIC"), w!(""), WS_POPUP, 0, 0, 10, 10, None, None, None, None).unwrap();
            let (bar, ours) = (win(), win());
            let m = MonitorFromWindow(ours, MONITOR_DEFAULTTONEAREST);
            let (a, before) = screens(m);
            if before.left != a.left { println!("something is at the left edge: skipped"); return; }
            let room = split(ABE_LEFT, 12, a).1;
            dock_at(bar, ABE_LEFT, 14, a); nap(300);
            dock_at(ours, ABE_LEFT, 12, a); nap(300);
            undock_at(bar); nap(400);
            let bad = gap(ABE_LEFT, &screens(m).1, &room);
            ON.store(true, Ordering::SeqCst);
            let t = std::time::Instant::now();
            hold(ours, m.0 as isize, ABE_LEFT, 12, a);
            let (good, took) = (gap(ABE_LEFT, &screens(m).1, &room), t.elapsed());
            let ok = seated(m.0 as isize, ABE_LEFT, 12, a);
            // a strip that stays there is accepted, and not fought with
            dock_at(bar, ABE_LEFT, 14, a); nap(300);
            hold(ours, m.0 as isize, ABE_LEFT, 12, a);
            let (other, fine) = (gap(ABE_LEFT, &screens(m).1, &room), seated(m.0 as isize, ABE_LEFT, 12, a));
            ON.store(false, Ordering::SeqCst);
            undock_at(ours); undock_at(bar); let _ = (DestroyWindow(ours), DestroyWindow(bar)); nap(300);
            println!("too much {bad} -> {good} in {took:?}; beside another strip {other}, accepted {fine}; after {:?} {:?}", screens(m).1.left, before.left);
            assert!(good == 0 && ok && fine && screens(m).1 == before);
        }
    }
    #[test]
    fn how_much_windows_keeps_free() {
        let a = r(0, 0, 3440, 1440);
        for e in [ABE_LEFT, ABE_TOP, ABE_RIGHT, ABE_BOTTOM] {
            let room = split(e, 47, a).1;
            assert_eq!(gap(e, &room, &room), 0);
            assert_eq!(gap(e, &split(e, 95, a).1, &room), 48);        // Windows' own taskbar was still counted
            assert_eq!(gap(e, &a, &room), -47);                       // not counted at all
        }
    }
    #[test]
    fn the_strip_on_every_side() {
        let a = r(0, 0, 1000, 800);
        for (e, strip, room) in [(ABE_TOP, r(0, 0, 1000, 50), r(0, 50, 1000, 800)), (ABE_LEFT, r(0, 0, 50, 800), r(50, 0, 1000, 800)), (ABE_RIGHT, r(950, 0, 1000, 800), r(0, 0, 950, 800)), (ABE_BOTTOM, r(0, 750, 1000, 800), r(0, 0, 1000, 750))] {
            assert_eq!(split(e, 50, a), (strip, room));
            assert!(clear_of(e, &room, &room) && !clear_of(e, &a, &room));
            // a window over the strip, small or as large as the screen, ends up beside it and on the screen
            for w in [r(300, 300, 700, 800), r(300, 0, 700, 400), r(0, 200, 400, 500), r(600, 200, 1000, 500), a] {
                if clear_of(e, &w, &room) { continue; }
                let (x, y, dw, dh) = beside(e, &w, &room, &room);
                let n = r(w.left + x, w.top + y, w.right + x - dw, w.bottom + y - dh);
                assert!(clear_of(e, &n, &room) && n.left >= 0 && n.top >= 0 && n.right <= 1000 && n.bottom <= 800, "{e} {w:?} {n:?}");
            }
        }
    }
    #[test]
    #[ignore]
    fn live_windows() { println!("{:#}", super::open_windows()); let (a, b) = super::start_windows(); println!("start {a:?} search {b:?}"); }
}
