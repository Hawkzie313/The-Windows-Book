//! WebView2 settings the window builder doesn't offer:
//!  - the book's page may never use the camera, microphone, location, USB/serial/HID, MIDI and so on
//!    (only notifications and reading the clipboard when you paste are allowed)
//!  - no browser keys (F5 / Ctrl+R reload, Ctrl+F find bar, Ctrl+P, Ctrl+Shift+I…); typing and copy/paste keep working
//!  - while the book is hidden in the tray or minimised it tells WebView2 to give memory back
//!    (MemoryUsageTargetLevel Low) and to stop drawing (IsVisible false); its timers keep running,
//!    so reminders and checks still happen.
use once_cell::sync::Lazy;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use webview2_com::PermissionRequestedEventHandler;
use wcore::Interface;

static AWAY: AtomicBool = AtomicBool::new(false);

fn allowed(kind: COREWEBVIEW2_PERMISSION_KIND) -> bool {
    kind == COREWEBVIEW2_PERMISSION_KIND_NOTIFICATIONS || kind == COREWEBVIEW2_PERMISSION_KIND_CLIPBOARD_READ
}

/// once, right after the main window is made
pub fn setup(w: &tauri::WebviewWindow) {
    let _ = w.with_webview(|pv| unsafe {
        let Ok(core) = pv.controller().CoreWebView2() else { return };
        if let Ok(s) = core.Settings() {
            let _ = s.SetIsStatusBarEnabled(false);
            if let Ok(s3) = s.cast::<ICoreWebView2Settings3>() { let _ = s3.SetAreBrowserAcceleratorKeysEnabled(false); }
            if let Ok(s4) = s.cast::<ICoreWebView2Settings4>() { let _ = s4.SetIsGeneralAutofillEnabled(false); let _ = s4.SetIsPasswordAutosaveEnabled(false); }
        }
        let h = PermissionRequestedEventHandler::create(Box::new(|_, args| {
            if let Some(a) = args {
                let mut kind = COREWEBVIEW2_PERMISSION_KIND::default();
                a.PermissionKind(&mut kind)?;
                a.SetState(if allowed(kind) { COREWEBVIEW2_PERMISSION_STATE_ALLOW } else { COREWEBVIEW2_PERMISSION_STATE_DENY })?;
            }
            Ok(())
        }));
        let mut tok = Default::default();
        let _ = core.add_PermissionRequested(&h, &mut tok);
    });
}

/// the views inside the book (an AI site, the router's page) that were on screen when it went away
static WAS_SHOWN: Lazy<Mutex<Vec<String>>> = Lazy::new(|| Mutex::new(vec![]));
/// counts trips to the tray, so a late "free the AI site" is skipped when the book came back meanwhile
static TRIP: AtomicU64 = AtomicU64::new(0);

unsafe fn tune(c: &ICoreWebView2Controller, on: bool, visible: bool) {
    let _ = c.SetIsVisible(visible);
    if let Ok(core) = c.CoreWebView2() {
        if let Ok(c19) = core.cast::<ICoreWebView2_19>() {
            let _ = c19.SetMemoryUsageTargetLevel(if on { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL });
        }
    }
}

/// a hidden page goes to sleep: its scripts, timers and network stop and it gives memory back.
/// WebView2 refuses while a page makes sound or is on screen, and wakes it by itself the moment it is shown.
pub fn sleep(v: &tauri::Webview) {
    let _ = v.with_webview(|pv| unsafe {
        let c = pv.controller();
        let mut vis = wcore::BOOL::default();
        let _ = c.IsVisible(&mut vis);
        if vis.as_bool() { return; }
        if let Ok(c3) = c.CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_3>()) {
            let _ = c3.TrySuspend(&webview2_com::TrySuspendCompletedHandler::create(Box::new(|_, _| Ok(()))));
        }
    });
}
/// a hidden page you asked to keep: it goes on (messages, sound), with as little memory as it can. on = on screen again
pub fn lean(v: &tauri::Webview, on: bool) {
    let _ = v.with_webview(move |pv| unsafe {
        if let Ok(c19) = pv.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_19>()) {
            let _ = c19.SetMemoryUsageTargetLevel(if on { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW });
        }
    });
}

/// the book went to the tray / was minimised (true) or is back on screen (false).
/// Every page in the book stops drawing and gives memory back — its own page and the AI site / router page
/// shown inside it (those run in a browser of their own). An AI site left in the tray for 5 minutes is closed;
/// it opens again where you were when you come back to the chapter.
pub fn away(app: &AppHandle, on: bool) {
    if AWAY.swap(on, Ordering::SeqCst) == on { return; }
    let trip = TRIP.fetch_add(1, Ordering::SeqCst) + 1;
    for (label, v) in app.webviews() {
        let main = label == "main";
        let back = !on && (main || WAS_SHOWN.lock().map(|l| l.contains(&label)).unwrap_or(false));
        let _ = v.with_webview(move |pv| unsafe {
            let c = pv.controller();
            if on && !main {
                let mut vis = wcore::BOOL::default();
                let _ = c.IsVisible(&mut vis);
                if vis.as_bool() { if let Ok(mut l) = WAS_SHOWN.lock() { l.push(label.clone()); } } else { return; }
            }
            if on || main || back { tune(&c, on, !on); }
        });
    }
    if !on { if let Ok(mut l) = WAS_SHOWN.lock() { l.clear(); } return; }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(300)).await;
        if TRIP.load(Ordering::SeqCst) == trip && AWAY.load(Ordering::SeqCst) {
            crate::ai::free_views(&app);
            crate::sites::rest(&app);
            if let Ok(mut l) = WAS_SHOWN.lock() { l.retain(|x| !x.starts_with("twb-aiv-") && !x.starts_with("twb-site-")); }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_notifications_and_paste() {
        assert!(allowed(COREWEBVIEW2_PERMISSION_KIND_NOTIFICATIONS));
        assert!(allowed(COREWEBVIEW2_PERMISSION_KIND_CLIPBOARD_READ));
        for k in [COREWEBVIEW2_PERMISSION_KIND_MICROPHONE, COREWEBVIEW2_PERMISSION_KIND_CAMERA, COREWEBVIEW2_PERMISSION_KIND_GEOLOCATION,
                  COREWEBVIEW2_PERMISSION_KIND_OTHER_SENSORS, COREWEBVIEW2_PERMISSION_KIND_UNKNOWN_PERMISSION] {
            assert!(!allowed(k));
        }
    }
}
