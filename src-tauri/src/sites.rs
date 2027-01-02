//! The sites inside the book: Media › Video › Streaming (Netflix, YouTube, …) and the SoMe chapter (Facebook, Discord, …).
//! Each one is the site's own web page in a view of its own on the book's page. You sign in there yourself: the book never sees
//! a password and reads nothing from the pages but their title ("(3) …" is the number on the tab). Every site has its own folder for
//! its sign-in, so they can't see each other's cookies, and "Sign out" empties just that one.
//! The pages can't call anything in the book (see `trusted` in lib.rs) and only go to https addresses.
use crate::util;
use once_cell::sync::Lazy;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::webview::{DownloadEvent, NewWindowFeatures, NewWindowResponse};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

const PREFIX: &str = "twb-site-";
const POP: &str = "twb-sitepop-";

struct Site { id: &'static str, home: &'static str, own: &'static [&'static str] }
/// own = the site's other addresses: a link to one of them stays in the view, everything else opens in your browser
const SITES: &[Site] = &[
    Site { id: "netflix", home: "https://www.netflix.com/browse", own: &["netflix.com"] },
    Site { id: "prime", home: "https://www.primevideo.com/", own: &["primevideo.com", "amazon.com", "amazon.co.uk", "amazon.de", "amazon.co.jp", "amazon.se"] },
    Site { id: "hbomax", home: "https://play.hbomax.com/", own: &["hbomax.com", "max.com"] },
    Site { id: "hulu", home: "https://www.hulu.com/", own: &["hulu.com", "disneyplus.com"] },
    Site { id: "disney", home: "https://www.disneyplus.com/", own: &["disneyplus.com"] },
    Site { id: "discovery", home: "https://play.discoveryplus.com/", own: &["discoveryplus.com"] },
    Site { id: "twitch", home: "https://www.twitch.tv/", own: &["twitch.tv"] },
    Site { id: "youtube", home: "https://www.youtube.com/", own: &["youtube.com", "youtu.be", "accounts.google.com"] },
    Site { id: "facebook", home: "https://www.facebook.com/", own: &["facebook.com", "messenger.com"] },
    Site { id: "instagram", home: "https://www.instagram.com/", own: &["instagram.com"] },
    Site { id: "x", home: "https://x.com/", own: &["x.com", "twitter.com"] },
    Site { id: "tiktok", home: "https://www.tiktok.com/", own: &["tiktok.com"] },
    Site { id: "snapchat", home: "https://www.snapchat.com/web", own: &["snapchat.com"] },
    Site { id: "discord", home: "https://discord.com/app", own: &["discord.com"] },
];
/// where "Sign in with…" boxes come from: these open as a small window of their own
const SIGN: &[&str] = &["accounts.google.com", "appleid.apple.com", "login.microsoftonline.com", "login.live.com", "facebook.com", "api.twitter.com", "x.com", "accounts.snapchat.com", "id.twitch.tv", "accounts.x.ai"];

fn site(id: &str) -> Result<&'static Site, String> { SITES.iter().find(|s| s.id == id).ok_or_else(|| "Unknown site".into()) }
fn host_in(u: &url::Url, l: &[&str]) -> bool { u.host_str().is_some_and(|h| l.iter().any(|d| h == *d || h.strip_suffix(d).is_some_and(|r| r.ends_with('.')))) }
fn nav_ok(u: &url::Url) -> bool { (u.scheme() == "https" && u.username().is_empty() && u.password().is_none()) || u.as_str() == "about:blank" }
/// YouTube keeps one sign-in for the whole book (the music videos, Streaming and SoMe)
fn folder(id: &str) -> std::path::PathBuf {
    let d = if id == "youtube" { "web-video".to_string() } else { format!("site-{id}") };
    dirs::data_local_dir().unwrap_or_else(util::data_dir).join("the-windows-book").join(d)
}

/// the look: does the site use its dark side, and the theme's colours for "Book colours"
#[derive(Clone, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Look { dark: bool, themed: bool, ramp: Vec<[u8; 3]>, muted: [u8; 3], white: [u8; 3], gold: Vec<[u8; 3]> }
impl Look {
    fn script(&self) -> Option<String> {
        if !self.themed || self.ramp.len() != 6 || self.gold.len() != 3 { return None; }
        let l = json!({ "ramp": self.ramp, "muted": self.muted, "white": self.white, "gold": self.gold, "light": !self.dark });
        Some(format!("window.__twbLook={l};\n{}", include_str!("ai_theme.js")))
    }
}
fn scheme(v: &tauri::Webview, dark: bool) {
    let _ = v.with_webview(move |pv| unsafe {
        use webview2_com::Microsoft::Web::WebView2::Win32::*;
        use wcore::Interface;
        let Ok(core) = pv.controller().CoreWebView2() else { return };
        if let Ok(p) = core.cast::<ICoreWebView2_13>().and_then(|c| c.Profile()) { let _ = p.SetPreferredColorScheme(if dark { COREWEBVIEW2_PREFERRED_COLOR_SCHEME_DARK } else { COREWEBVIEW2_PREFERRED_COLOR_SCHEME_LIGHT }); }
    });
}
/// a film made full screen in the site: the book's window goes full screen with it, and the page gives the view all of it
fn watch_full(v: &tauri::Webview, id: &'static str) {
    let _ = v.with_webview(move |pv| unsafe {
        use webview2_com::ContainsFullScreenElementChangedEventHandler;
        let Ok(core) = pv.controller().CoreWebView2() else { return };
        let mut t = 0i64;
        let _ = core.add_ContainsFullScreenElementChanged(&ContainsFullScreenElementChangedEventHandler::create(Box::new(move |s, _| {
            let mut on = wcore::BOOL::default();
            if let Some(s) = s { let _ = s.ContainsFullScreenElement(&mut on); }
            util::emit("site:full", json!({ "id": id, "on": on.as_bool() }));
            Ok(())
        })), &mut t);
    });
}

const CLOSE_JS: &str = r#"(() => { const c = () => { try { location.replace('https://close.twb.invalid/'); } catch (e) {} };
  try { Object.defineProperty(window, 'close', { value: c, configurable: true, writable: true }); } catch (e) { window.close = c; } })();"#;
fn is_close(u: &url::Url) -> bool { u.host_str() == Some("close.twb.invalid") }
static POPS: AtomicU32 = AtomicU32::new(0);
/// a sign-in box: a small window with the same sign-ins as the site that opened it. Its title always shows whose page it is
fn popup(app: &AppHandle, url: url::Url, f: NewWindowFeatures) -> NewWindowResponse<tauri::Wry> {
    if !nav_ok(&url) || is_close(&url) || app.webview_windows().keys().filter(|l| l.starts_with(POP)).count() >= 4 { return NewWindowResponse::Deny; }
    let label = format!("{POP}{}", POPS.fetch_add(1, Ordering::Relaxed));
    let (a1, a2, l2) = (app.clone(), app.clone(), label.clone());
    let b = WebviewWindowBuilder::new(app, label, WebviewUrl::External("about:blank".parse().unwrap()))
        .window_features(f)
        .title("Sign in")
        .initialization_script(CLOSE_JS)
        .on_navigation(move |u| {
            if is_close(u) {
                let (a, l) = (a1.clone(), l2.clone());
                tauri::async_runtime::spawn(async move { tokio::time::sleep(Duration::from_millis(150)).await; if let Some(w) = a.get_webview_window(&l) { let _ = w.destroy(); } });
                return false;
            }
            nav_ok(u)
        })
        .on_new_window(move |u, _| { crate::about::open_external_safe(&a2, u.as_str()); NewWindowResponse::Deny })
        .on_download(|_, _| false)
        .on_page_load(|w, p| if let Some(h) = p.url().host_str() { let _ = w.set_title(&format!("{h} · sign in · The Windows Book")); });
    let b = match app.default_window_icon() { Some(i) => match b.icon(i.clone()) { Ok(b) => b, Err(_) => return NewWindowResponse::Deny }, None => b };
    match b.build() { Ok(window) => NewWindowResponse::Create { window }, Err(_) => NewWindowResponse::Deny }
}
fn count(t: &str) -> u32 { t.trim_start().strip_prefix('(').and_then(|r| r.split_once(')')).and_then(|(n, _)| n.trim_end_matches('+').parse().ok()).unwrap_or(0) }

/// the number of new messages, told to the book only when it really changed. Some sites blink their title between "(1) …" and
/// "Someone wrote to you" every second: the number has to stay away for a while before it counts as read
static COUNT: Lazy<Mutex<HashMap<&'static str, (u32, u64)>>> = Lazy::new(Default::default);
fn titled(id: &'static str, n: u32) {
    let t = N.fetch_add(1, Ordering::SeqCst);
    let was = { let mut c = COUNT.lock().unwrap_or_else(|e| e.into_inner()); let e = c.entry(id).or_insert((0, 0)); let was = e.0; if n > 0 { *e = (n, t); } else if was > 0 { e.1 = t; } was };
    if n > 0 && n != was { util::emit("site:title", json!({ "id": id, "n": n })); }
    if n == 0 && was > 0 {
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_secs(5)).await;
            let gone = { let mut c = COUNT.lock().unwrap_or_else(|e| e.into_inner()); c.get(id) == Some(&(was, t)) && { c.insert(id, (0, t)); true } };
            if gone { util::emit("site:title", json!({ "id": id, "n": 0 })); }
        });
    }
}

static LOOKS: Lazy<Mutex<HashMap<&'static str, Look>>> = Lazy::new(Default::default);
/// counts up each time a site is shown or hidden: a closing that was planned before that doesn't happen
static TURN: Lazy<Mutex<HashMap<&'static str, u64>>> = Lazy::new(Default::default);
static N: AtomicU64 = AtomicU64::new(1);
fn turn(id: &'static str) -> u64 { let n = N.fetch_add(1, Ordering::SeqCst); TURN.lock().unwrap_or_else(|e| e.into_inner()).insert(id, n); n }
fn is_turn(id: &str, n: u64) -> bool { TURN.lock().unwrap_or_else(|e| e.into_inner()).get(id) == Some(&n) }

fn fit(v: &tauri::Webview, id: &str, w: f64) {
    let k = v.window().scale_factor().unwrap_or(1.0);
    // Snapchat's chats need a page as wide as a computer's; on a narrow one it only offers its phone app
    let (wide, least) = if id == "snapchat" { (1100.0, 0.45) } else { (860.0, 0.7) };
    let _ = v.set_zoom((w / k / wide).clamp(least, 1.0));
}
/// show a site at this spot (physical pixels of the book's window). go: back | reload | home
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn site_view(window: tauri::Window, app: AppHandle, id: String, x: f64, y: f64, w: f64, h: f64, go: Option<String>, look: Look) -> Result<(), String> {
    let s = site(&id)?;
    let (pos, size) = crate::ai::rect(x, y, w, h)?;
    let label = format!("{PREFIX}{}", s.id);
    turn(s.id);
    let was = LOOKS.lock().unwrap_or_else(|e| e.into_inner()).insert(s.id, look.clone());
    if let Some(v) = app.get_webview(&label) {
        crate::shell::bring(&window, &v);
        crate::webtune::lean(&v, true);
        if was.as_ref() == Some(&look) {
            let _ = v.set_position(pos); let _ = v.set_size(size); fit(&v, &id, w); let _ = v.show();
            match go.as_deref() { Some("back") => { let _ = v.eval("history.back()"); } Some("reload") => { let _ = v.reload(); } Some("home") => { let _ = v.navigate(s.home.parse().unwrap()); } _ => {} }
            return Ok(());
        }
        // another look: the page is made again where it was
        let at = v.url().ok().filter(|u| u.scheme() == "https" && host_in(u, s.own));
        let _ = v.close();
        tokio::time::sleep(Duration::from_millis(250)).await;
        return make(&app, &window, s, at, pos, size, w, &look);
    }
    make(&app, &window, s, None, pos, size, w, &look)
}
#[allow(clippy::too_many_arguments)]
fn make(app: &AppHandle, main: &tauri::Window, s: &'static Site, at: Option<url::Url>, pos: tauri::PhysicalPosition<i32>, size: tauri::PhysicalSize<u32>, w: f64, look: &Look) -> Result<(), String> {
    let (a, id) = (app.clone(), s.id);
    COUNT.lock().unwrap_or_else(|e| e.into_inner()).remove(id);
    let bg = look.ramp.get(1).copied().filter(|_| look.themed && look.dark).unwrap_or(if look.dark { [18, 18, 18] } else { [250, 250, 250] });
    let mut b = tauri::webview::WebviewBuilder::new(format!("{PREFIX}{id}"), WebviewUrl::External(at.unwrap_or_else(|| s.home.parse().unwrap())))
        .background_color(tauri::window::Color(bg[0], bg[1], bg[2], 255))
        .data_directory(folder(id))
        .on_navigation(nav_ok)
        .on_new_window(move |u, f| {
            let boxed = f.size().is_some();
            if u.as_str() == "about:blank" && boxed || host_in(&u, SIGN) && boxed { return popup(&a, u, f); }
            if u.scheme() == "https" && host_in(&u, s.own) { if let Some(v) = a.get_webview(&format!("{PREFIX}{id}")) { let _ = v.navigate(u); } } else { crate::about::open_external_safe(&a, u.as_str()); }
            NewWindowResponse::Deny
        })
        // a file you save lands in Downloads, never over one that is there (WebView2 picks a free name)
        .on_download(move |_, e| { if let DownloadEvent::Finished { path, success, .. } = e { util::emit("site:file", json!({ "id": id, "ok": success, "name": path.and_then(|p| p.file_name().map(|n| n.to_string_lossy().to_string())) })); } true })
        .on_page_load(move |_, p| util::emit("site:load", json!({ "id": id, "done": matches!(p.event(), tauri::webview::PageLoadEvent::Finished) })))
        .on_document_title_changed(move |_, t| titled(id, count(&t)));
    if let Some(js) = look.script() { b = b.initialization_script(js); }
    let v = main.add_child(b, pos, size).map_err(|e| e.to_string())?;
    let _ = v.set_auto_resize(false);
    scheme(&v, look.dark);
    watch_full(&v, id);
    fit(&v, id, w);
    Ok(())
}
#[tauri::command]
pub async fn site_move(window: tauri::Window, app: AppHandle, id: String, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    let (pos, size) = crate::ai::rect(x, y, w, h)?;
    let v = app.get_webview(&format!("{PREFIX}{}", site(&id)?.id)).ok_or("Nothing showing")?;
    if !crate::shell::mine(&window, &v) { return Err("In the other book".into()); }
    let _ = v.set_position(pos); let _ = v.set_size(size);
    fit(&v, &id, w);
    Ok(())
}
const PAUSE: &str = "document.querySelectorAll('video,audio').forEach((m) => { try { m.pause(); } catch (e) {} })";
/// out of sight. left = you went elsewhere: it stops playing and falls asleep (no scripts, timers or network), and after two
/// minutes its page is closed to give the memory back.
/// keep = it goes on as it is (you asked for that), otherwise it waits
#[tauri::command]
pub async fn site_hide(window: tauri::Window, app: AppHandle, id: String, left: bool, keep: bool) -> Result<(), String> {
    let s = site(&id)?;
    let Some(v) = app.get_webview(&format!("{PREFIX}{}", s.id)) else { return Ok(()) };
    if !crate::shell::mine(&window, &v) { return Ok(()); }                 // the other book has it now
    let _ = v.hide();
    let n = turn(s.id);
    { let mut k = KEPT.lock().unwrap_or_else(|e| e.into_inner()); if keep { k.insert(s.id); } else { k.remove(s.id); } }
    if keep { crate::webtune::lean(&v, false); return Ok(()); }
    if left { let _ = v.eval(PAUSE); }
    tauri::async_runtime::spawn(async move {
        // a menu over the page is gone in a moment; longer than that and the page sleeps (not while it plays something)
        tokio::time::sleep(Duration::from_secs(if left { 2 } else { 20 })).await;
        if !is_turn(s.id, n) { return; }
        crate::webtune::sleep(&v);
        if !left { return; }
        tokio::time::sleep(Duration::from_secs(118)).await;
        if is_turn(s.id, n) { let _ = v.close(); util::emit("site:closed", s.id); }
    });
    Ok(())
}
static KEPT: Lazy<Mutex<std::collections::HashSet<&'static str>>> = Lazy::new(Default::default);
/// the book has been away (minimised or in the tray) for five minutes: pages you didn't ask to keep and that play nothing are closed
pub fn rest(app: &AppHandle) {
    for s in SITES {
        let Some(v) = app.get_webview(&format!("{PREFIX}{}", s.id)) else { continue };
        if KEPT.lock().unwrap_or_else(|e| e.into_inner()).contains(s.id) { continue; }
        let a = app.clone();
        let _ = v.with_webview(move |pv| unsafe {
            use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_8;
            use wcore::Interface;
            let mut plays = wcore::BOOL::default();
            if let Ok(c) = pv.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_8>()) { let _ = c.IsDocumentPlayingAudio(&mut plays); }
            if !plays.as_bool() { tauri::async_runtime::spawn(async move { if let Some(v) = a.get_webview(&format!("{PREFIX}{}", s.id)) { let _ = v.close(); util::emit("site:closed", s.id); } }); }
        });
    }
}
/// close = end the page (it starts fresh next time; you stay signed in)
#[tauri::command]
pub async fn site_close(app: AppHandle, id: String) -> Result<(), String> { if let Some(v) = app.get_webview(&format!("{PREFIX}{}", site(&id)?.id)) { let _ = v.close(); } Ok(()) }
/// sign out of one site: everything it keeps on this PC goes
#[tauri::command]
pub async fn site_forget(app: AppHandle, id: String) -> Result<(), String> {
    let s = site(&id)?;
    let v = app.get_webview(&format!("{PREFIX}{}", s.id)).ok_or("Open it first")?;
    v.clear_all_browsing_data().map_err(|e| e.to_string())?;
    tokio::time::sleep(Duration::from_millis(600)).await;
    let _ = v.close();
    Ok(())
}
/// this page in your own browser
#[tauri::command]
pub async fn site_browser(app: AppHandle, id: String) -> Result<(), String> {
    let s = site(&id)?;
    let u = app.get_webview(&format!("{PREFIX}{}", s.id)).and_then(|v| v.url().ok()).filter(|u| u.scheme() == "https").map(|u| u.to_string()).unwrap_or_else(|| s.home.into());
    crate::about::open_external_safe(&app, &u);
    Ok(())
}
/// which ones are running now, and which have been used on this PC
#[tauri::command]
pub async fn site_state(app: AppHandle) -> Value {
    json!({ "on": SITES.iter().filter(|s| app.get_webview(&format!("{PREFIX}{}", s.id)).is_some()).map(|s| s.id).collect::<Vec<_>>(), "used": SITES.iter().filter(|s| folder(s.id).is_dir()).map(|s| s.id).collect::<Vec<_>>() })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_its_own_addresses() {
        let u = |s: &str| url::Url::parse(s).unwrap();
        assert!(SITES.iter().all(|s| host_in(&u(s.home), s.own) && nav_ok(&u(s.home))));
        assert!(host_in(&u("https://m.facebook.com/x"), &["facebook.com"]) && !host_in(&u("https://notfacebook.com/"), &["facebook.com"]) && !host_in(&u("https://facebook.com.evil.test/"), &["facebook.com"]));
        assert!(!nav_ok(&u("http://x.com/")) && !nav_ok(&u("file:///c:/x")) && !nav_ok(&u("discord://x")) && !nav_ok(&u("https://a:b@x.com/")));
        assert!(site("nothing").is_err());
    }
    #[test]
    fn the_number_in_a_title() { assert_eq!([count("(3) Home / X"), count("(12+) Facebook"), count("Home (3)"), count("(new) x")], [3, 12, 0, 0]); }
    #[test]
    fn book_colours_need_a_whole_look() {
        assert!(Look { themed: true, ..Default::default() }.script().is_none());
        let l = Look { dark: true, themed: true, ramp: vec![[1, 2, 3]; 6], gold: vec![[4, 5, 6]; 3], ..Default::default() };
        assert!(l.script().unwrap().starts_with("window.__twbLook={"));
    }
}
