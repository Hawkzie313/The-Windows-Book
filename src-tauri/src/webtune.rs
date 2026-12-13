//! WebView2 settings the window builder doesn't offer:
//!  - the book's page may never use the camera, microphone, location, USB/serial/HID, MIDI and so on
//!    (only notifications and reading the clipboard when you paste are allowed)
//!  - no browser keys (F5 / Ctrl+R reload, Ctrl+F find bar, Ctrl+P, Ctrl+Shift+I…); typing and copy/paste keep working
//!  - while the book is hidden in the tray or minimised it tells WebView2 to give memory back
//!    (MemoryUsageTargetLevel Low) and to stop drawing (IsVisible false); its timers keep running,
//!    so reminders and checks still happen.
use std::sync::atomic::{AtomicBool, Ordering};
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

/// the book went to the tray / was minimised (true) or is back on screen (false)
pub fn away(app: &AppHandle, on: bool) {
    if AWAY.swap(on, Ordering::SeqCst) == on { return; }
    let Some(v) = app.get_webview("main") else { return };
    let _ = v.with_webview(move |pv| unsafe {
        let c = pv.controller();
        let _ = c.SetIsVisible(!on);
        if let Ok(core) = c.CoreWebView2() {
            if let Ok(c19) = core.cast::<ICoreWebView2_19>() {
                let _ = c19.SetMemoryUsageTargetLevel(if on { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL });
            }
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
