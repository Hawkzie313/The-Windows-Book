//! Windows looks: a fancy frame around the window you work in, and a trim along the taskbar.
//! They are see-through windows of the book's own that let every click pass; no other program is touched. They are only moved when
//! Windows says something moved, and drawn again only when a size changes, so they cost next to nothing.
//! No frame around a maximised window, and none of it over a game or film in full screen. They show while the book runs.

use crate::looks::{cfg_file, dir, own, read, word, write};
use image::RgbaImage;
use serde_json::json;
use std::cell::RefCell;
use std::sync::atomic::{AtomicBool, AtomicIsize, AtomicU32, Ordering};
use windows::core::{w, BOOL};
use windows::Win32::Foundation::*;
use windows::Win32::Graphics::{Dwm::*, Gdi::*};
use windows::Win32::UI::Accessibility::*;
use windows::Win32::UI::HiDpi::*;
use windows::Win32::UI::WindowsAndMessaging::*;

static RUN: AtomicBool = AtomicBool::new(false);
static THREAD: AtomicU32 = AtomicU32::new(0);
static NOW: AtomicIsize = AtomicIsize::new(0);          // the window in front

/// the size of the largest screen, for the wallpaper
pub(crate) fn biggest() -> (i32, i32) {
    unsafe extern "system" fn each(_m: HMONITOR, _d: HDC, r: *mut RECT, l: LPARAM) -> BOOL {
        let (b, r) = unsafe { (&mut *(l.0 as *mut (i32, i32)), &*r) };
        let (w, h) = (r.right - r.left, r.bottom - r.top);
        if w * h > b.0 * b.1 { *b = (w, h); }
        BOOL(1)
    }
    let mut b = (0, 0);
    unsafe { let _ = EnumDisplayMonitors(None, None, Some(each), LPARAM(&mut b as *mut _ as isize)); }
    if b.0 < 640 { (1920, 1080) } else { b }
}

/// frame: around the window in front · bar: along the taskbar · set: whose pictures
#[tauri::command]
pub async fn looks_frame(set: String, frame: bool, bar: bool) -> Result<bool, String> {
    if !word(&set) { return Err("Wrong name".into()); }
    if frame { own(&set, "frame.png")?; }
    if bar { own(&set, "trim.png")?; }
    let mut c = read(&cfg_file());
    c["frame"] = json!({ "set": set, "frame": frame, "bar": bar });
    write(&cfg_file(), &c)?;
    tauri::async_runtime::spawn_blocking(|| { stop(); setup(); }).await.map_err(|e| e.to_string())?;
    Ok(frame || bar)
}
fn stop() {
    RUN.store(false, Ordering::SeqCst);
    let t = THREAD.load(Ordering::SeqCst);
    if t != 0 { unsafe { let _ = PostThreadMessageW(t, WM_QUIT, WPARAM(0), LPARAM(0)); } }
    for _ in 0..100 { if THREAD.load(Ordering::SeqCst) == 0 { break; } std::thread::sleep(std::time::Duration::from_millis(20)); }
}
/// desktop mode: the book's own frame instead of the one you picked (None: yours again)
static DESK: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);
pub(crate) fn desk(set: Option<String>) {
    if let Ok(mut d) = DESK.lock() { if *d == set { return; } *d = set; } else { return; }
    stop(); setup();
}
pub fn setup() {
    let f = match DESK.lock().ok().and_then(|d| d.clone()) { Some(s) => json!({ "set": s, "frame": true, "bar": false }), None => read(&cfg_file())["frame"].clone() };
    let Some(set) = f["set"].as_str().filter(|s| word(s)).map(String::from) else { return };
    let load = |on: bool, n: &str| if on { image::open(dir().join(&set).join(n)).ok().map(|i| i.to_rgba8()) } else { None };
    let (frame, bar) = (load(f["frame"] == json!(true), "frame.png"), load(f["bar"] == json!(true), "trim.png"));
    if (frame.is_none() && bar.is_none()) || THREAD.load(Ordering::SeqCst) != 0 { return; }
    RUN.store(true, Ordering::SeqCst);
    std::thread::spawn(move || run(frame, bar));
}

/* ---------- drawing ---------- */
struct Box4 { x: f32, y: f32, w: f32, h: f32 }
struct Spot { x: i32, y: i32, w: i32, h: i32 }
/// `out` (w × h, 0xAARRGGBB with the colours already multiplied) gets a piece of `src`, stretched smoothly
fn blit(out: &mut [u32], w: i32, h: i32, src: &RgbaImage, from: Box4, to: Spot) {
    let (iw, ih) = (src.width() as i32, src.height() as i32);
    for j in 0..to.h {
        let ty = to.y + j;
        if ty < 0 || ty >= h { continue; }
        let fy = (from.y + (j as f32 + 0.5) * from.h / to.h as f32 - 0.5).max(0.0);
        for i in 0..to.w {
            let tx = to.x + i;
            if tx < 0 || tx >= w { continue; }
            let fx = (from.x + (i as f32 + 0.5) * from.w / to.w as f32 - 0.5).max(0.0);
            let (x0, y0) = (fx as i32, fy as i32);
            let (ax, ay) = (fx - x0 as f32, fy - y0 as f32);
            let mut c = [0f32; 4];
            for (px, py, g) in [(x0, y0, (1.0 - ax) * (1.0 - ay)), (x0 + 1, y0, ax * (1.0 - ay)), (x0, y0 + 1, (1.0 - ax) * ay), (x0 + 1, y0 + 1, ax * ay)] {
                let p = src.get_pixel(px.clamp(0, iw - 1) as u32, py.clamp(0, ih - 1) as u32).0;
                let a = p[3] as f32 / 255.0 * g;
                for k in 0..3 { c[k] += p[k] as f32 * a; }
                c[3] += 255.0 * a;
            }
            out[(ty * w + tx) as usize] = (c[3].round() as u32) << 24 | (c[0].round() as u32) << 16 | (c[1].round() as u32) << 8 | c[2].round() as u32;
        }
    }
}
/// a 3 × 3 picture around a hole: the corners as they are, the sides repeated a whole number of times
fn ring(src: &RgbaImage, w: i32, h: i32, c: i32) -> Vec<u32> {
    let mut o = vec![0u32; (w * h) as usize];
    let s = src.width() as f32 / 3.0;
    let cell = |x: i32, y: i32| Box4 { x: x as f32 * s, y: y as f32 * s, w: s, h: s };
    for (cx, cy, x, y) in [(0, 0, 0, 0), (2, 0, w - c, 0), (0, 2, 0, h - c), (2, 2, w - c, h - c)] { blit(&mut o, w, h, src, cell(cx, cy), Spot { x, y, w: c, h: c }); }
    let steps = |l: i32| -> Vec<(i32, i32)> { if l <= 0 { return vec![]; } let n = ((l as f32 / c as f32).round() as i32).max(1); (0..n).map(|i| (c + l * i / n, c + l * (i + 1) / n)).collect() };
    for (a, b) in steps(w - 2 * c) { for (cy, y) in [(0, 0), (2, h - c)] { blit(&mut o, w, h, src, cell(1, cy), Spot { x: a, y, w: b - a, h: c }); } }
    for (a, b) in steps(h - 2 * c) { for (cx, x) in [(0, 0), (2, w - c)] { blit(&mut o, w, h, src, cell(cx, 1), Spot { x, y: a, w: c, h: b - a }); } }
    o
}
/// show a picture in one of our see-through windows
fn paint(hw: HWND, at: Spot, px: &[u32]) {
    unsafe {
        let screen = GetDC(None);
        let mem = CreateCompatibleDC(Some(screen));
        let bi = BITMAPINFO { bmiHeader: BITMAPINFOHEADER { biSize: 40, biWidth: at.w, biHeight: -at.h, biPlanes: 1, biBitCount: 32, ..Default::default() }, ..Default::default() };
        let mut bits = std::ptr::null_mut();
        if let Ok(b) = CreateDIBSection(Some(mem), &bi, DIB_RGB_COLORS, &mut bits, None, 0) {
            std::ptr::copy_nonoverlapping(px.as_ptr(), bits as *mut u32, px.len().min((at.w * at.h) as usize));
            let o = SelectObject(mem, b.into());
            let bf = BLENDFUNCTION { BlendOp: AC_SRC_OVER as u8, BlendFlags: 0, SourceConstantAlpha: 255, AlphaFormat: AC_SRC_ALPHA as u8 };
            let _ = UpdateLayeredWindow(hw, Some(screen), Some(&POINT { x: at.x, y: at.y }), Some(&SIZE { cx: at.w, cy: at.h }), Some(mem), Some(&POINT::default()), COLORREF(0), Some(&bf), ULW_ALPHA);
            SelectObject(mem, o);
            let _ = DeleteObject(b.into());
        }
        let _ = DeleteDC(mem);
        ReleaseDC(None, screen);
    }
}

/* ---------- which window ---------- */
fn class_of(h: HWND) -> String { let mut b = [0u16; 80]; let n = unsafe { GetClassNameW(h, &mut b) }.max(0) as usize; String::from_utf16_lossy(&b[..n]) }
fn bounds(h: HWND) -> Option<RECT> {
    let mut r = RECT::default();
    unsafe { DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS, &mut r as *mut _ as *mut _, std::mem::size_of::<RECT>() as u32) }.ok()?;
    Some(r)
}
fn screen_of(h: HWND) -> RECT {
    let mut m = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
    unsafe { let _ = GetMonitorInfoW(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST), &mut m); }
    m.rcMonitor
}
fn covers(r: &RECT, m: &RECT) -> bool { r.left <= m.left && r.top <= m.top && r.right >= m.right && r.bottom >= m.bottom }
const NOT: [&str; 7] = ["Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd", "Windows.UI.Core.CoreWindow", "XamlExplorerHostIslandWindow", "TwbFrame"];
/// should this window have a frame? (a real window with a border; not full screen, maximised, the desktop, the taskbar or the book)
fn framed(h: HWND) -> Option<RECT> {
    unsafe {
        if h.is_invalid() || !IsWindowVisible(h).as_bool() || IsIconic(h).as_bool() || IsZoomed(h).as_bool() { return None; }
        let mut pid = 0u32;
        GetWindowThreadProcessId(h, Some(&mut pid));
        if pid == std::process::id() { return None; }
        let mut cl = 0u32;
        if DwmGetWindowAttribute(h, DWMWA_CLOAKED, &mut cl as *mut _ as *mut _, 4).is_ok() && cl != 0 { return None; }
        let st = GetWindowLongW(h, GWL_STYLE) as u32;
        if st & WS_THICKFRAME.0 == 0 && st & WS_CAPTION.0 != WS_CAPTION.0 { return None; }
        if NOT.contains(&class_of(h).as_str()) { return None; }
        let r = bounds(h)?;
        if r.right - r.left < 180 || r.bottom - r.top < 120 || covers(&r, &screen_of(h)) { return None; }
        Some(r)
    }
}

/* ---------- the frames ---------- */
struct Bar { win: HWND, task: isize, at: RECT }
struct Frames { win: HWND, pic: Option<RgbaImage>, size: (i32, i32, i32), shown: bool, bars: Vec<Bar>, trim: Option<RgbaImage>, hook: HWINEVENTHOOK }
thread_local! { static F: RefCell<Option<Frames>> = const { RefCell::new(None) }; }

fn glass() -> HWND {
    unsafe { CreateWindowExW(WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, w!("TwbFrame"), w!(""), WS_POPUP, 0, 0, 1, 1, None, None, None, None) }.unwrap_or_default()
}
impl Frames {
    fn hide(&mut self) { if self.shown { self.shown = false; unsafe { let _ = ShowWindow(self.win, SW_HIDE); } } }
    /// put the frame around the window in front
    fn follow(&mut self) {
        let Some(pic) = &self.pic else { return };
        let h = HWND(NOW.load(Ordering::SeqCst) as *mut _);
        let Some(r) = framed(h) else { self.hide(); return };
        let k = unsafe { GetDpiForWindow(h) }.max(96) as f32 / 96.0;
        let (m, c) = ((22.0 * k) as i32, (84.0 * k) as i32);
        let (w, hh) = (r.right - r.left + 2 * m, r.bottom - r.top + 2 * m);
        if self.size != (w, hh, c) {
            paint(self.win, Spot { x: r.left - m, y: r.top - m, w, h: hh }, &ring(pic, w, hh, c));
            self.size = (w, hh, c);
        }
        unsafe {
            // right above its window, under anything that lies on top of that one
            let top = GetWindowLongW(h, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST.0 != 0;
            let _ = SetWindowPos(self.win, Some(if top { HWND_TOPMOST } else { HWND_NOTOPMOST }), r.left - m, r.top - m, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_SHOWWINDOW);
            if !top { let _ = SetWindowPos(self.win, Some(HWND_TOP), 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE | SWP_NOOWNERZORDER); }
        }
        self.shown = true;
    }
    /// the trim along every taskbar that lies at the bottom
    fn bars(&mut self) {
        let Some(pic) = &self.trim else { return };
        unsafe {
            let fg = GetForegroundWindow();
            let full = bounds(fg).filter(|r| covers(r, &screen_of(fg)) && !NOT.contains(&class_of(fg).as_str())).map(|_| screen_of(fg));
            let mut found = vec![];
            if let Ok(b) = FindWindowW(w!("Shell_TrayWnd"), None) { found.push(b); }
            let mut a = None;
            while let Ok(b) = FindWindowExW(None, a, w!("Shell_SecondaryTrayWnd"), None) { found.push(b); a = Some(b); if found.len() > 8 { break; } }
            self.bars.retain(|b| { let ok = found.iter().any(|f| f.0 as isize == b.task); if !ok { let _ = DestroyWindow(b.win); } ok });
            for t in found {
                let mut r = RECT::default();
                let _ = GetWindowRect(t, &mut r);
                let m = screen_of(t);
                let k = GetDpiForWindow(t).max(96) as f32 / 96.0;
                let th = (20.0 * k) as i32;
                let i = match self.bars.iter().position(|b| b.task == t.0 as isize) { Some(i) => i, None => { self.bars.push(Bar { win: glass(), task: t.0 as isize, at: RECT::default() }); self.bars.len() - 1 } };
                let b = &mut self.bars[i];
                // hidden away (auto-hide), at the side, or a game in full screen: no trim
                let ok = IsWindowVisible(t).as_bool() && r.bottom >= m.bottom && r.right - r.left > r.bottom - r.top && m.bottom - r.top > (12.0 * k) as i32 && full != Some(m);
                if !ok { let _ = ShowWindow(b.win, SW_HIDE); b.at = RECT::default(); continue; }
                if b.at == r { continue; }
                b.at = r;
                let wide = r.right - r.left;
                let n = ((wide as f32 / (th as f32 * pic.width() as f32 / pic.height() as f32)).round() as i32).max(1);
                let mut o = vec![0u32; (wide * th) as usize];
                for j in 0..n {
                    let (x0, x1) = (wide * j / n, wide * (j + 1) / n);
                    blit(&mut o, wide, th, pic, Box4 { x: 0.0, y: 0.0, w: pic.width() as f32, h: pic.height() as f32 }, Spot { x: x0, y: 0, w: x1 - x0, h: th });
                }
                paint(b.win, Spot { x: r.left, y: r.top - th, w: wide, h: th }, &o);
                let _ = SetWindowPos(b.win, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
            }
        }
    }
    /// hear from the program in front only, when its window moves
    fn listen(&mut self) {
        unsafe {
            if !self.hook.is_invalid() { let _ = UnhookWinEvent(self.hook); self.hook = HWINEVENTHOOK::default(); }
            let mut pid = 0u32;
            let tid = GetWindowThreadProcessId(HWND(NOW.load(Ordering::SeqCst) as *mut _), Some(&mut pid));
            if self.pic.is_some() && pid != 0 && pid != std::process::id() { self.hook = SetWinEventHook(EVENT_OBJECT_DESTROY, EVENT_OBJECT_LOCATIONCHANGE, None, Some(moved), pid, tid, WINEVENT_OUTOFCONTEXT); }
        }
    }
    fn look(&mut self) {
        let h = unsafe { GetForegroundWindow() }.0 as isize;
        if NOW.swap(h, Ordering::SeqCst) != h { self.listen(); }
        self.follow();
        self.bars();
    }
}
fn with(f: impl FnOnce(&mut Frames)) { F.with(|x| if let Ok(mut x) = x.try_borrow_mut() { if let Some(x) = x.as_mut() { f(x); } }); }
unsafe extern "system" fn moved(_h: HWINEVENTHOOK, _ev: u32, w: HWND, obj: i32, child: i32, _t: u32, _ms: u32) {
    if obj == OBJID_WINDOW.0 && child == 0 && w.0 as isize == NOW.load(Ordering::Relaxed) { with(|f| f.follow()); }
}
unsafe extern "system" fn front(_h: HWINEVENTHOOK, _ev: u32, _w: HWND, _obj: i32, _child: i32, _t: u32, _ms: u32) { with(|f| f.look()); }
unsafe extern "system" fn plain(h: HWND, m: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    if m == WM_NCHITTEST { return LRESULT(HTTRANSPARENT as isize); }
    unsafe { DefWindowProcW(h, m, w, l) }
}
fn run(pic: Option<RgbaImage>, trim: Option<RgbaImage>) {
    unsafe {
        THREAD.store(windows::Win32::System::Threading::GetCurrentThreadId(), Ordering::SeqCst);
        SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        let wc = WNDCLASSW { lpfnWndProc: Some(plain), lpszClassName: w!("TwbFrame"), ..Default::default() };
        RegisterClassW(&wc);
        NOW.store(0, Ordering::SeqCst);
        F.with(|f| *f.borrow_mut() = Some(Frames { win: glass(), pic, size: (0, 0, 0), shown: false, bars: vec![], trim, hook: HWINEVENTHOOK::default() }));
        let hooks = [(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND), (EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MINIMIZEEND)].map(|(a, b)| SetWinEventHook(a, b, None, Some(front), 0, 0, WINEVENT_OUTOFCONTEXT));
        // once a second: did the taskbar hide, or a window go full screen without a word?
        let tm = SetTimer(None, 0, 1000, None);
        with(|f| f.look());
        let mut m = MSG::default();
        while RUN.load(Ordering::SeqCst) && GetMessageW(&mut m, None, 0, 0).as_bool() {
            if m.message == WM_TIMER && m.hwnd.is_invalid() { with(|f| f.look()); continue; }
            let _ = TranslateMessage(&m);
            DispatchMessageW(&m);
        }
        let _ = KillTimer(None, tm);
        for h in hooks { let _ = UnhookWinEvent(h); }
        F.with(|f| if let Some(f) = f.borrow_mut().take() {
            if !f.hook.is_invalid() { let _ = UnhookWinEvent(f.hook); }
            let _ = DestroyWindow(f.win);
            for b in f.bars { let _ = DestroyWindow(b.win); }
        });
        THREAD.store(0, Ordering::SeqCst);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_ring_has_a_hole() {
        let i = RgbaImage::from_pixel(90, 90, image::Rgba([255, 120, 180, 255]));
        let o = ring(&i, 400, 300, 40);
        assert_eq!(o[150 * 400 + 200], 0);
        for p in [0, 10 * 400 + 200, 150 * 400 + 395, 299 * 400 + 399] { assert_eq!(o[p] >> 24, 255); }
    }
}
