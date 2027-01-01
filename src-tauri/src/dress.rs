//! Desktop mode dresses Windows' own Start menu in the book's theme:
//! 1. the colours: Windows' settings for Start get the theme's (looks.rs keeps what was there and puts it back);
//! 2. a picture frame with the book's name, in a see-through window of our own that lies behind the Start panel.
//!    The page draws it (desk.js); clicks go through it, and it is gone as soon as Start closes.
use crate::{desk, util};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use windows::core::w;
use windows::Win32::Foundation::*;
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::UI::WindowsAndMessaging::*;

struct Pic { w: i32, h: i32, px: Vec<u32> }
static PIC: Mutex<Option<Pic>> = Mutex::new(None);
static NEW: AtomicBool = AtomicBool::new(false);
static WANT: AtomicBool = AtomicBool::new(false);
static RUN: AtomicBool = AtomicBool::new(false);

/// how far the frame reaches outside the panel: (the sides and below, above) at this scale
pub fn edge(k: f32) -> (i32, i32) { if WANT.load(Ordering::SeqCst) && desk::on() { ((14.0 * k).round() as i32, (52.0 * k).round() as i32) } else { (0, 0) } }

/// the theme on Windows (None: as it was before): colours, and the parts of the set the page has drawn
#[tauri::command]
pub async fn desk_dress(colours: Option<Value>, set: String, parts: Vec<String>) -> Result<Value, String> {
    let on = colours.is_some() && desk::on();
    WANT.store(on && parts.iter().any(|p| p == "colors"), Ordering::SeqCst);
    if !on { NEW.store(true, Ordering::SeqCst); }
    let r = tauri::async_runtime::spawn_blocking(move || match colours { Some(c) if on => crate::looks::wear(&c, &set, &parts), _ => { crate::looks::undress(); Ok(json!({})) } }).await.map_err(|e| e.to_string())??;
    if on && !desk::on() { let _ = tauri::async_runtime::spawn_blocking(crate::looks::undress).await; }   // app mode came while it was putting things on
    if on { start(); tell(); }
    Ok(r)
}
/// the page draws a frame for a panel of this size
pub fn tell() {
    if let Some((w, h, k)) = desk::panel_size() { let (m, top) = edge(k); if m > 0 { util::emit("desk:frame", json!({ "w": w, "h": h, "m": m, "top": top, "k": k })); } }
}
#[tauri::command]
pub async fn desk_frame(png: String) -> Result<(), String> {
    if png.len() > 6 << 20 { return Err("Picture too big".into()); }
    let b = B64.decode(png).map_err(|_| "Not a picture")?;
    let i = image::load_from_memory_with_format(&b, image::ImageFormat::Png).map_err(|_| "Not a picture")?.to_rgba8();
    if i.width() > 5000 || i.height() > 5000 { return Err("Picture too big".into()); }
    let px = i.pixels().map(|p| { let [r, g, b, a] = p.0.map(u32::from); let m = |c: u32| (c * a + 127) / 255; a << 24 | m(r) << 16 | m(g) << 8 | m(b) }).collect();
    if let Ok(mut p) = PIC.lock() { *p = Some(Pic { w: i.width() as i32, h: i.height() as i32, px }); }
    NEW.store(true, Ordering::SeqCst);
    Ok(())
}
fn blend(a: u8) -> BLENDFUNCTION { BLENDFUNCTION { BlendOp: AC_SRC_OVER as u8, BlendFlags: 0, SourceConstantAlpha: a, AlphaFormat: AC_SRC_ALPHA as u8 } }
fn paint(hw: HWND, x: i32, y: i32, p: &Pic, a: u8) {
    unsafe {
        let screen = GetDC(None);
        let mem = CreateCompatibleDC(Some(screen));
        let bi = BITMAPINFO { bmiHeader: BITMAPINFOHEADER { biSize: 40, biWidth: p.w, biHeight: -p.h, biPlanes: 1, biBitCount: 32, ..Default::default() }, ..Default::default() };
        let mut bits = std::ptr::null_mut();
        if let Ok(b) = CreateDIBSection(Some(mem), &bi, DIB_RGB_COLORS, &mut bits, None, 0) {
            std::ptr::copy_nonoverlapping(p.px.as_ptr(), bits as *mut u32, p.px.len());
            let o = SelectObject(mem, b.into());
            let _ = UpdateLayeredWindow(hw, Some(screen), Some(&POINT { x, y }), Some(&SIZE { cx: p.w, cy: p.h }), Some(mem), Some(&POINT::default()), COLORREF(0), Some(&blend(a)), ULW_ALPHA);
            SelectObject(mem, o);
            let _ = DeleteObject(b.into());
        }
        let _ = DeleteDC(mem);
        ReleaseDC(None, screen);
    }
}
unsafe extern "system" fn plain(h: HWND, m: u32, w: WPARAM, l: LPARAM) -> LRESULT { unsafe { DefWindowProcW(h, m, w, l) } }
/// the frame's own thread, in desktop mode only
fn start() {
    if RUN.swap(true, Ordering::SeqCst) { return; }
    std::thread::spawn(|| {
        unsafe {
            let c = WNDCLASSW { lpfnWndProc: Some(plain), lpszClassName: w!("TwbStartFrame"), ..Default::default() };
            RegisterClassW(&c);
            let Ok(hw) = CreateWindowExW(WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST, w!("TwbStartFrame"), w!(""), WS_POPUP, 0, 0, 1, 1, None, None, None, None) else { RUN.store(false, Ordering::SeqCst); return };
            let (mut shown, mut at, mut alpha, mut open_for) = (false, (0, 0), 0u8, 0u32);
            while desk::on() && WANT.load(Ordering::SeqCst) {
                let mut m = MSG::default();
                while PeekMessageW(&mut m, None, 0, 0, PM_REMOVE).as_bool() { DispatchMessageW(&m); }
                let open = desk::start_open();
                open_for = if open.is_some() { open_for + 1 } else { 0 };
                match open {
                    // it slides in first: a tenth of a second, then the frame comes up behind it
                    Some(h) if open_for > 4 => {
                        if open_for == 14 && desk::measure(h) { tell(); }
                        if let (Some((x, y, w, ph, k)), Ok(p)) = (desk::panel_at(h), PIC.lock()) {
                            let (m, top) = edge(k);
                            match p.as_ref().filter(|p| p.w == w + 2 * m && p.h == ph + m + top) {
                                Some(p) => {
                                    let to = (x - m, y - top);
                                    if !shown || to != at || NEW.swap(false, Ordering::SeqCst) {
                                        if !shown { alpha = 0; }
                                        paint(hw, to.0, to.1, p, alpha);
                                        at = to;
                                        if !shown { let _ = ShowWindow(hw, SW_SHOWNOACTIVATE); shown = true; }
                                    }
                                    if alpha < 255 { alpha = alpha.saturating_add(52); let _ = UpdateLayeredWindow(hw, None, None, None, None, None, COLORREF(0), Some(&blend(alpha)), ULW_ALPHA); }
                                }
                                None if shown => { let _ = ShowWindow(hw, SW_HIDE); shown = false; }
                                None => {}
                            }
                        }
                    }
                    None if shown => { let _ = ShowWindow(hw, SW_HIDE); shown = false; }
                    _ => {}
                }
                std::thread::sleep(Duration::from_millis(if open_for > 0 { 25 } else { 60 }));
            }
            let _ = DestroyWindow(hw);
        }
        RUN.store(false, Ordering::SeqCst);
        if desk::on() && WANT.load(Ordering::SeqCst) { start(); }          // switched off and on again just now
    });
}
