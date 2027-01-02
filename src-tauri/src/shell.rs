//! The book's window, tray icon, "start with Windows" and the countdown alarm.
//! (Rust port of the window / tray / alarm parts of main.js)

use crate::{games, util};
use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_notification::NotificationExt;

/* ---------- background mode: tray icon + start with Windows ----------
   Closing the book only hides it; it keeps living as a small icon in the
   taskbar tray so game hours are counted all the time.
   "Quit" in the tray menu really closes it.                          */
#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase", default)]
pub struct AppCfg {
    pub keep_in_tray: bool,
    pub start_with_windows: bool,
    pub start_hidden: bool,
    pub tray_hint_shown: bool,
    /// a Windows notification when a new version is out (the book always shows it inside itself)
    pub update_toast: bool,
}
impl Default for AppCfg {
    fn default() -> Self {
        Self { keep_in_tray: true, start_with_windows: false, start_hidden: true, tray_hint_shown: false, update_toast: false }
    }
}

pub struct Shell {
    pub cfg: Mutex<AppCfg>,
    pub quitting: AtomicBool,
    started_hidden: bool,
    shown_once: AtomicBool,
    last_max: AtomicBool,
    alarm: Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
}
const HIDDEN_ARG: &str = "--hidden";
pub static SHELL: Lazy<Shell> = Lazy::new(|| Shell {
    cfg: Mutex::new(AppCfg::default()),
    quitting: AtomicBool::new(false),
    started_hidden: std::env::args().any(|a| a == HIDDEN_ARG) && !crate::gfx::just_restarted(),
    shown_once: AtomicBool::new(false),
    last_max: AtomicBool::new(false),
    alarm: Mutex::new(None),
});

fn cfg() -> AppCfg {
    SHELL.cfg.lock().map(|c| c.clone()).unwrap_or_default()
}
fn load_cfg() {
    let c = std::fs::read_to_string(util::data_file("app-settings.json"))
        .ok()
        .and_then(|s| serde_json::from_str::<AppCfg>(&s).ok())
        .unwrap_or_default();
    if let Ok(mut g) = SHELL.cfg.lock() {
        *g = c;
    }
}
fn save_cfg() {
    if let Ok(s) = serde_json::to_string(&cfg()) {
        let _ = std::fs::write(util::data_file("app-settings.json"), s);
    }
}

/* ---------- start with Windows (HKCU Run key, same entry Electron wrote) ---------- */
const RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const RUN_NAME: &str = "The Windows Book";
fn autostart_cmd(hidden: bool) -> String {
    let exe = std::env::current_exe().map(|p| p.display().to_string()).unwrap_or_default();
    if hidden { format!("\"{exe}\" {HIDDEN_ARG}") } else { format!("\"{exe}\"") }
}
fn apply_login_item() {
    if !util::PACKAGED {
        return; // only the installed app is registered with Windows
    }
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};
    let c = cfg();
    if let Ok((k, _)) = RegKey::predef(HKEY_CURRENT_USER).create_subkey(RUN_KEY) {
        if c.start_with_windows {
            let _ = k.set_value(RUN_NAME, &autostart_cmd(c.start_hidden));
        } else {
            let _ = k.delete_value(RUN_NAME);
        }
    }
}
fn login_item_on() -> bool {
    let c = cfg();
    if !util::PACKAGED {
        return c.start_with_windows;
    }
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};
    RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(RUN_KEY)
        .and_then(|k| k.get_value::<String, _>(RUN_NAME))
        .map(|v| v.eq_ignore_ascii_case(&autostart_cmd(c.start_hidden)))
        .unwrap_or(false)
}

fn app_settings_json() -> Value {
    let c = cfg();
    json!({ "keepInTray": c.keep_in_tray, "startWithWindows": login_item_on(), "startHidden": c.start_hidden, "updateToast": c.update_toast, "canAutostart": util::PACKAGED })
}
fn set_app_cfg(app: &AppHandle, p: &Value) -> Value {
    if let Ok(mut c) = SHELL.cfg.lock() {
        if let Some(b) = p.get("keepInTray").and_then(Value::as_bool) { c.keep_in_tray = b; }
        if let Some(b) = p.get("startWithWindows").and_then(Value::as_bool) { c.start_with_windows = b; }
        if let Some(b) = p.get("startHidden").and_then(Value::as_bool) { c.start_hidden = b; }
        if let Some(b) = p.get("updateToast").and_then(Value::as_bool) { c.update_toast = b; }
    }
    save_cfg();
    apply_login_item();
    refresh_tray(app);
    app_settings_json()
}

pub fn notify(app: &AppHandle, title: &str, body: &str) {
    let _ = app.notification().builder().title(title).body(body).show();
}

/* ---------- the window ---------- */
fn is_app_url(u: &url::Url) -> bool {
    // the book may only ever show its own page (tauri.localhost is the app's own files)
    let own = (u.scheme() == "http" || u.scheme() == "https") && u.host_str() == Some("tauri.localhost")
        || u.scheme() == "tauri";
    own && matches!(u.path(), "/" | "/index.html")
}

/// the second book (desktop mode, on another display)
pub const SECOND: &str = "book2";
pub fn is_book(label: &str) -> bool { label == "main" || label == SECOND }
/// a page that lives inside the book (an AI, a site, a map) moves to the book that asks for it
pub fn bring(book: &tauri::Window, v: &tauri::Webview) {
    if mine(book, v) { return; }
    let _ = v.hide();
    if v.reparent(book).is_ok() { util::emit("view:moved", json!({ "view": v.label(), "to": book.label() })); }
}
pub fn mine(book: &tauri::Window, v: &tauri::Webview) -> bool { v.window().label() == book.label() }
/// the second book goes; the pages that live in it move to the first one, so nothing you kept open is lost
pub fn end_second(app: &AppHandle) {
    let Some(w) = app.get_window(SECOND) else { return };
    if let Some(main) = main_window(app) { for (l, v) in app.webviews() { if l != SECOND && v.window().label() == SECOND { bring(&main, &v); } } }
    let _ = w.destroy();
}
pub fn second(app: &AppHandle) -> tauri::Result<tauri::Window> {
    if let Some(w) = app.get_window(SECOND) { return Ok(w); }
    let w = book(app, SECOND, "window.__twbSecond = true;".into())?;
    let app2 = app.clone();
    w.on_window_event(move |e| match e {
        WindowEvent::CloseRequested { api, .. } => { api.prevent_close(); let a = app2.clone(); std::thread::spawn(move || crate::desk::close_second(&a)); }
        WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) => dropped(&app2, paths),
        _ => {}
    });
    app.get_window(SECOND).ok_or(tauri::Error::WindowNotFound)
}
fn dropped(app: &AppHandle, paths: &[std::path::PathBuf]) { if !crate::chat::dropped(paths) && !crate::music::dropped(app, paths) && !crate::video::dropped(app, paths) && !crate::torrent::arrived(paths.iter().map(|p| p.display().to_string())) { crate::videocut::dropped(app, paths) } }
fn create_window(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    // the kept copy of the page's saved data, so the page can put back anything its storage lost
    let w = book(app, "main", crate::backup::keep_script())?;
    events(app, &w);
    Ok(w)
}
fn book(app: &AppHandle, label: &str, script: String) -> tauri::Result<WebviewWindow> {
    let w = WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))
        .title("The Windows Book")
        .inner_size(1360.0, 860.0)
        .min_inner_size(440.0, 480.0) // small enough to stand beside a game; tall or small windows get their pages on top of each other
        .decorations(false) // custom title bar
        .transparent(true) // allows rounded corners
        .shadow(false)
        .resizable(true)
        .always_on_top(false) // the book itself never sits on top of games
        .visible(false)
        .center()
        .initialization_script(script)
        .on_navigation(|u| {
            let ok = is_app_url(u);
            if !ok {
                util::NAV_BLOCKED.fetch_add(1, Ordering::Relaxed);
            }
            ok
        })
        // window.open / target=_blank from the book's page: never a window inside the app. A web page
        // (http/https, no user name or password in it) opens in your normal browser; anything else is dropped.
        .on_new_window({
            let a = app.clone();
            move |u, _| {
                if (u.scheme() == "https" || u.scheme() == "http") && u.username().is_empty() && u.password().is_none() && u.host_str().is_some() {
                    use tauri_plugin_opener::OpenerExt;
                    let _ = a.opener().open_url(u.as_str(), None::<&str>);
                }
                tauri::webview::NewWindowResponse::Deny
            }
        })
        .build()?;
    crate::webtune::setup(&w);
    Ok(w)
}
fn events(app: &AppHandle, w: &WebviewWindow) {
    let app2 = app.clone();
    w.on_window_event(move |e| match e {
        // closing hides the book to the tray (it keeps counting hours); Quit in the tray really closes it
        WindowEvent::CloseRequested { api, .. } => {
            if SHELL.quitting.load(Ordering::SeqCst) || !cfg().keep_in_tray {
                SHELL.quitting.store(true, Ordering::SeqCst);
                games::flush();
                return;
            }
            api.prevent_close();
            hide_to_tray(&app2);
        }
        WindowEvent::Resized(_) => {
            send_state(&app2);
            // hiding the book in the tray also sends a resize: hidden counts as away, like minimised
            if let Some(w) = main_window(&app2) { crate::webtune::away(&app2, w.is_minimized().unwrap_or(false) || !w.is_visible().unwrap_or(true)); }
        }
        // a clip dropped onto the book opens in the video editor (the path never goes through the page)
        WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) => dropped(&app2, paths),
        _ => {}
    });
}

/* ---------- Size (Settings › Look, 10–200 %) ----------
   Zooms the whole page like Ctrl + / − in a browser; the page's own layout fits any window on its own. */
#[tauri::command]
pub fn ui_fit(window: tauri::Window, size: u32) {
    let f = size.clamp(10, 200) as f64 / 100.0;
    if let Some(wv) = window.get_webview(window.label()) { let _ = wv.set_zoom(f); }
}

#[cfg(test)]
mod ui_tests {
    /// a real window: what the page sees at the smallest and largest Size
    #[test]
    #[ignore]
    fn live_zoom() {
        use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
        let app = tauri::Builder::default().any_thread().build(tauri::generate_context!()).unwrap();
        let h = app.handle().clone();
        WebviewWindowBuilder::new(&h, "main", WebviewUrl::External("about:blank".parse().unwrap())).inner_size(1000.0, 700.0).build().unwrap();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(2));
            let wv = h.get_webview("main").unwrap();
            for size in [10u32, 25, 100, 200] {
                super::ui_fit(h.get_window("main").unwrap(), size);
                std::thread::sleep(std::time::Duration::from_millis(900));
                let _ = wv.eval("location.replace('about:blank#'+innerWidth+'x'+innerHeight+'@'+devicePixelRatio)");
                std::thread::sleep(std::time::Duration::from_millis(700));
                println!("SIZE {size} -> page {:?}", wv.url().map(|u| u.fragment().unwrap_or("").to_string()));
            }
            h.exit(0);
        });
        app.run(|_, _| {});
    }
}

fn send_state(app: &AppHandle) {
    if let Some(w) = main_window(app) {
        let m = w.is_maximized().unwrap_or(false);
        if SHELL.last_max.swap(m, Ordering::SeqCst) != m {
            let _ = app.emit_to("main", "win-state", m);
        }
    }
}

/// The book's window. Note: once the AI chapter or the router login put a view inside it, Tauri no longer
/// counts it as a "webview window" (get_webview_window("main") gives None, and commands that ask for a
/// WebviewWindow fail) — so everything here works with the plain Window.
pub fn main_window(app: &AppHandle) -> Option<tauri::Window> {
    app.get_window("main")
}

fn hide_to_tray(app: &AppHandle) {
    crate::desk::leave(app); // the taskbar comes back first
    if let Some(w) = main_window(app) {
        let _ = w.hide();
    }
    crate::webtune::away(app, true);
    let first = SHELL.cfg.lock().map(|mut c| !std::mem::replace(&mut c.tray_hint_shown, true)).unwrap_or(false);
    if first {
        save_cfg();
        notify(app, "The Windows Book is still counting",
            "It keeps tracking your game hours from the tray (by the clock). Right-click the icon there to quit.");
    }
}

pub fn show_book(app: &AppHandle) {
    let w = match main_window(app) {
        Some(w) => w,
        None => match create_window(app).ok().and_then(|_| main_window(app)) {
            Some(w) => w,
            None => return,
        },
    };
    crate::webtune::away(app, false);
    let _ = w.unminimize();
    let _ = w.show();
    let _ = w.set_focus();
    SHELL.shown_once.store(true, Ordering::SeqCst);
    crate::gfx::watch(app);
}

pub fn quit_app(app: &AppHandle) {
    SHELL.quitting.store(true, Ordering::SeqCst);
    games::flush();
    app.exit(0);
}

/* ---------- tray ---------- */
/// the book's profiles (they live in the page; the page tells us the names so the tray can list them)
#[derive(Default, Clone)]
struct TrayProfiles {
    list: Vec<(String, String)>, // (id, name)
    active: String,
}
static PROFILES: Lazy<Mutex<TrayProfiles>> = Lazy::new(|| Mutex::new(TrayProfiles::default()));

#[tauri::command]
pub fn tray_profiles(app: AppHandle, list: Vec<Value>, active: String) {
    let clean = |s: &str, n: usize| s.chars().filter(|c| !c.is_control()).take(n).collect::<String>();
    let list: Vec<(String, String)> = list
        .iter()
        .filter_map(|p| Some((p.get("id")?.as_str()?.to_string(), p.get("name")?.as_str()?.to_string())))
        .filter(|(id, _)| !id.is_empty() && id.len() <= 40 && id.chars().all(|c| c.is_ascii_alphanumeric()))
        .take(8)
        .map(|(id, n)| (id, clean(&n, 30)))
        .collect();
    if let Ok(mut g) = PROFILES.lock() {
        *g = TrayProfiles { list, active: clean(&active, 40) };
    }
    refresh_tray(&app);
}

fn fmt_dur(ms: u64) -> String {
    let m = ((ms as f64) / 60000.0).round() as u64;
    if m >= 60 { format!("{} h {} min", m / 60, m % 60) } else { format!("{m} min") }
}

fn build_tray_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let playing = games::running_now();
    let now = util::now_ms();
    let menu = Menu::new(app)?;
    menu.append(&MenuItem::with_id(app, "open", "Open The Windows Book", true, None::<&str>)?)?;
    menu.append(&PredefinedMenuItem::separator(app)?)?;
    if playing.is_empty() {
        menu.append(&MenuItem::new(app, "No game running — hours are counted automatically", false, None::<&str>)?)?;
    }
    for g in &playing {
        let name: String = g.name.chars().take(40).collect();
        let label = format!("▶ {name} — {}", fmt_dur(now.saturating_sub(g.since)));
        menu.append(&MenuItem::new(app, label, false, None::<&str>)?)?;
    }
    menu.append(&PredefinedMenuItem::separator(app)?)?;
    // Profiles ▸ one click switches (the book reloads with that profile's look and choices)
    let pf = PROFILES.lock().map(|g| g.clone()).unwrap_or_default();
    if !pf.list.is_empty() {
        let sub = Submenu::with_id(app, "profiles", "Profiles", true)?;
        for (id, name) in &pf.list {
            let label = if name.is_empty() { "Profile".to_string() } else { name.replace('&', "&&") };
            sub.append(&CheckMenuItem::with_id(app, format!("pf:{id}"), label, true, *id == pf.active, None::<&str>)?)?;
        }
        sub.append(&PredefinedMenuItem::separator(app)?)?;
        sub.append(&MenuItem::with_id(app, "pf-manage", "Manage profiles…", true, None::<&str>)?)?;
        menu.append(&sub)?;
        menu.append(&PredefinedMenuItem::separator(app)?)?;
    }
    menu.append(&CheckMenuItem::with_id(app, "autostart", "Start with Windows", util::PACKAGED, login_item_on(), None::<&str>)?)?;
    menu.append(&MenuItem::with_id(app, "quit", "Quit (stops counting hours)", true, None::<&str>)?)?;
    Ok(menu)
}

fn tray_tip() -> String {
    let playing = games::running_now();
    let now = util::now_ms();
    let tip = if playing.is_empty() {
        "The Windows Book — watching for games".to_string()
    } else {
        let list: Vec<String> = playing.iter().map(|g| format!("{} ({})", g.name, fmt_dur(now.saturating_sub(g.since)))).collect();
        format!("The Windows Book — counting {}", list.join(", "))
    };
    tip.chars().take(127).collect() // Windows limit
}

pub fn refresh_tray(app: &AppHandle) {
    let Some(tray) = app.tray_by_id("main") else { return };
    let _ = tray.set_tooltip(Some(tray_tip()));
    if let Ok(m) = build_tray_menu(app) {
        let _ = tray.set_menu(Some(m));
    }
}

fn create_tray(app: &AppHandle) -> tauri::Result<()> {
    let mut b = TrayIconBuilder::with_id("main")
        .tooltip(tray_tip())
        .menu(&build_tray_menu(app)?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, ev| match ev.id().as_ref() {
            "open" => show_book(app),
            "autostart" => {
                let on = !login_item_on();
                set_app_cfg(app, &json!({ "startWithWindows": on }));
            }
            "quit" => quit_app(app),
            "pf-manage" => {
                show_book(app);
                let _ = app.emit("tray:profiles", ());
            }
            id if id.starts_with("pf:") => {
                let id = id[3..].to_string();
                if PROFILES.lock().map(|g| g.active != id).unwrap_or(false) {
                    let _ = app.emit("tray:profile", id);
                } else {
                    refresh_tray(app); // keep the tick on the active one
                }
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, ev| match ev {
            TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } => show_book(tray.app_handle()),
            // double-click: open the book on the page the active profile chose (Profile → Tray icon)
            TrayIconEvent::DoubleClick { button: MouseButton::Left, .. } => {
                show_book(tray.app_handle());
                let _ = tray.app_handle().emit("tray:dbl", ());
            }
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        b = b.icon(icon.clone());
    }
    b.build(app)?;
    let app2 = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(60)).await;
            refresh_tray(&app2);
        }
    });
    Ok(())
}

pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    load_cfg();
    apply_login_item();
    create_window(app)?;
    create_tray(app)?;
    // safety net: show the book even if the page never says it is ready
    let app2 = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(4)).await;
        first_show(&app2);
    });
    Ok(())
}

fn first_show(app: &AppHandle) {
    if SHELL.shown_once.load(Ordering::SeqCst) {
        return;
    }
    if SHELL.started_hidden && cfg().keep_in_tray {
        SHELL.shown_once.store(true, Ordering::SeqCst); // started with Windows: stay in the tray
        return;
    }
    show_book(app);
}

/* ---------- commands for the page ---------- */
#[tauri::command]
pub fn app_ready(app: AppHandle) {
    first_show(&app); // the page has drawn itself: show it now (Electron's ready-to-show)
}
#[tauri::command]
pub fn win_minimize(window: tauri::Window) {
    let _ = window.minimize();
}
#[tauri::command]
pub fn win_maximize(window: tauri::Window) {
    if window.is_maximized().unwrap_or(false) {
        let _ = window.unmaximize();
    } else {
        let _ = window.maximize();
    }
}
#[tauri::command]
pub fn win_close(window: tauri::Window) {
    let _ = window.close(); // goes through CloseRequested: hides to the tray or quits
}
/// the book's own Close button: always to the tray (the window's X follows the user's choice)
#[tauri::command]
pub fn win_tray(app: AppHandle) {
    hide_to_tray(&app);
}
#[tauri::command]
pub fn win_drag(window: tauri::Window) {
    let _ = window.start_dragging(); // the title bar (-webkit-app-region: drag)
}
#[tauri::command]
pub fn app_settings() -> Value {
    app_settings_json()
}
#[tauri::command]
pub fn app_set_settings(app: AppHandle, p: Value) -> Result<Value, String> {
    if !p.is_object() {
        return Err("Invalid".into());
    }
    Ok(set_app_cfg(&app, &p))
}

/* ---------- countdown alarm: kept here so it rings on time even when the book is hidden ---------- */
#[tauri::command]
pub fn alarm_set(app: AppHandle, at: Value, label: Value) -> Result<bool, String> {
    let at = match &at {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => s.trim().parse::<f64>().ok(),
        _ => None,
    };
    let ms = at.map(|a| a - util::now_ms() as f64).filter(|m| m.is_finite()).ok_or("Invalid")?;
    if ms > 8.0 * 24.0 * 3600.0 * 1000.0 {
        return Err("Invalid".into());
    }
    let text: String = match &label {
        Value::String(s) if !s.is_empty() => s.clone(),
        Value::Null | Value::Bool(false) => "Countdown".into(),
        Value::String(_) => "Countdown".into(),
        Value::Number(n) if n.as_f64() == Some(0.0) => "Countdown".into(),
        other => other.to_string(),
    };
    let text: String = text.chars().take(100).collect();
    let wait = Duration::from_millis(ms.max(0.0) as u64);
    let app2 = app.clone();
    let task = tauri::async_runtime::spawn(async move {
        tokio::time::sleep(wait).await;
        if let Ok(mut a) = SHELL.alarm.lock() {
            *a = None;
        }
        let _ = app2.emit_to("main", "alarm:ring", ());
        notify(&app2, "The Windows Book — timer", &format!("{text} is done!"));
    });
    if let Ok(mut a) = SHELL.alarm.lock() {
        if let Some(old) = a.replace(task) {
            old.abort();
        }
    }
    Ok(true)
}
#[tauri::command]
pub fn alarm_clear() -> bool {
    if let Ok(mut a) = SHELL.alarm.lock() {
        if let Some(old) = a.take() {
            old.abort();
        }
    }
    true
}
