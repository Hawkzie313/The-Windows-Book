//! When the graphics driver is stuck, WebView2 can't draw: the book's (see-through) window opens empty, so it
//! looks as if the book never opened. The page says gfx_ok once it has drawn; when that doesn't come within seconds
//! of the window opening (watch), or the page later sees no picture arrive (bridge.js → gfx_stuck),
//! the book then starts again without graphics acceleration, and keeps to that until Windows has been restarted
//! (or for 6 hours, whichever comes first).
use crate::{shell, util};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Manager};

static SOFT: AtomicBool = AtomicBool::new(false);
static JUST: AtomicBool = AtomicBool::new(false);
static DRAWN: AtomicBool = AtomicBool::new(false);
static WATCHING: AtomicBool = AtomicBool::new(false);
static TRIED: AtomicBool = AtomicBool::new(false);
const FOR_MS: u64 = 6 * 3600 * 1000;

fn file() -> std::path::PathBuf { util::data_file("graphics-off.json") }
/// when Windows started (ms)
fn boot() -> u64 { util::now_ms().saturating_sub(unsafe { windows::Win32::System::SystemInformation::GetTickCount64() }) }
/// the note is still good: same Windows session, not older than 6 hours
fn valid(v: &Value, boot: u64, now: u64) -> bool {
    let (b, at) = (v["boot"].as_u64().unwrap_or(0), v["at"].as_u64().unwrap_or(0));
    b.abs_diff(boot) < 5 * 60 * 1000 && now >= at && now - at < FOR_MS
}

/// before any window is made: every view in the book (its page, AI sites, router page) reads this setting
pub fn setup() {
    let v: Value = std::fs::read(file()).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(Value::Null);
    if v.is_null() { return; }
    if !valid(&v, boot(), util::now_ms()) { let _ = std::fs::remove_file(file()); return; }
    let old = std::env::var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").unwrap_or_default();
    std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", format!("{old} --disable-gpu").trim());
    SOFT.store(true, Ordering::SeqCst);
    JUST.store(util::now_ms().saturating_sub(v["at"].as_u64().unwrap_or(0)) < 60_000, Ordering::SeqCst);
}
/// this start is the book starting itself again: show the window, even if Windows first started it hidden
pub fn just_restarted() -> bool { JUST.load(Ordering::SeqCst) }

/// the page asks once when it starts: is the book drawing without graphics acceleration?
#[tauri::command]
pub fn gfx_soft() -> bool { SOFT.load(Ordering::SeqCst) }

/// the page has drawn its first pictures
#[tauri::command]
pub fn gfx_ok() { DRAWN.store(true, Ordering::SeqCst); }

/// the window was just put on screen: if the page has never drawn and still hasn't after 8 seconds, it is stuck.
/// (with a stuck driver the page's own script doesn't even start, so the page can't tell us)
pub fn watch(app: &AppHandle) {
    if DRAWN.load(Ordering::SeqCst) || WATCHING.swap(true, Ordering::SeqCst) { return; }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(8)).await;
        WATCHING.store(false, Ordering::SeqCst);
        if !DRAWN.load(Ordering::SeqCst) { gfx_stuck(app); }
    });
}

/// the page has been on screen for seconds without a single picture. false = not really (hidden): keep looking
#[tauri::command]
pub fn gfx_stuck(app: AppHandle) -> bool {
    let Some(w) = shell::main_window(&app) else { return false };
    if !w.is_visible().unwrap_or(false) || w.is_minimized().unwrap_or(true) { return false; }
    if TRIED.swap(true, Ordering::SeqCst) { return true; }
    if SOFT.load(Ordering::SeqCst) {
        // already without acceleration: starting again would not help
        shell::notify(&app, "The Windows Book can't draw its window", "The graphics driver is stuck. Restart the PC to fix it.");
        return true;
    }
    if util::write_atomic(&file(), json!({ "boot": boot(), "at": util::now_ms() }).to_string().as_bytes()).is_err() { return true; }
    shell::SHELL.quitting.store(true, Ordering::SeqCst);
    crate::games::flush();
    let Some(wv) = app.get_webview("main") else { app.restart() };
    let a = app.clone();
    let _ = wv.with_webview(move |pv| {
        let mut pid = 0u32;
        unsafe { if let Ok(c) = pv.controller().CoreWebView2() { let _ = c.BrowserProcessId(&mut pid); } }
        std::thread::spawn(move || {
            // the stuck browser keeps its folder locked, and a new one with other settings can't share it: end it first
            if pid > 0 {
                use std::os::windows::process::CommandExt;
                let _ = std::process::Command::new("taskkill.exe").args(["/F", "/T", "/PID", &pid.to_string()]).creation_flags(0x0800_0000).status();
                std::thread::sleep(std::time::Duration::from_millis(800));
            }
            a.request_restart();
        });
    });
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn soft_only_this_session() {
        let v = json!({ "boot": 1_000_000_000u64, "at": 1_000_100_000u64 });
        assert!(valid(&v, 1_000_000_900, 1_000_200_000));
        assert!(!valid(&v, 1_009_000_000, 1_009_100_000)); // Windows was restarted
        assert!(!valid(&v, 1_000_000_000, 1_000_100_000 + FOR_MS)); // too old
        assert!(!valid(&json!({}), 1_000_000_000, 1_000_200_000));
    }
}
