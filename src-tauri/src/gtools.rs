//! Gaming Tools › Wiki and Map.
//!
//! Wiki: a page link from a game wiki (Fandom, wiki.gg, starcitizen.tools, poe2wiki and
//! every other MediaWiki site) is read through that wiki's own public API (action=parse),
//! so the article comes in as plain HTML that the book cleans and shows in its own style.
//! Only https, only the wiki's api.php, at most 6 MB per answer, nothing is sent but the
//! page title or search words.
//!
//! Map: the picture you choose for a map is copied into the book's data folder
//! (maps\<hex>.<ext>) and served to the page as twbimg://map/<name>.
use crate::util;
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::time::Duration;
use tauri::AppHandle;

static CLIENT: Lazy<reqwest::Client> = Lazy::new(|| {
    reqwest::Client::builder()
        .user_agent("TheWindowsBook-desktop (game wiki reader)")
        .https_only(true)
        .timeout(Duration::from_secs(15))
        .build()
        .expect("client")
});
const MAX: usize = 6 * 1024 * 1024;

async fn get_json(u: &url::Url) -> Result<Value, String> {
    let r = CLIENT.get(u.as_str()).send().await.map_err(|e| e.to_string())?;
    if !r.status().is_success() { return Err(format!("the wiki answered {}", r.status())); }
    let b = r.bytes().await.map_err(|e| e.to_string())?;
    if b.len() > MAX { return Err("the page is too big".into()); }
    serde_json::from_slice(&b).map_err(|_| "not a wiki answer".to_string())
}

/// an api.php address we may call: https, no login in it, the path ends in api.php
fn api_ok(api: &str) -> Option<url::Url> {
    let u = url::Url::parse(api).ok()?;
    (u.scheme() == "https" && u.username().is_empty() && u.password().is_none() && u.path().ends_with("/api.php") && u.host_str().is_some()).then_some(u)
}

fn with_query(api: &url::Url, q: &[(&str, &str)]) -> url::Url {
    let mut u = api.clone();
    u.set_query(None);
    {
        let mut p = u.query_pairs_mut();
        for (k, v) in q { p.append_pair(k, v); }
        p.append_pair("format", "json").append_pair("formatversion", "2").append_pair("origin", "*");
    }
    u
}

async fn parse(api: &url::Url, title: &str) -> Result<Value, String> {
    let j = get_json(&with_query(api, &[("action", "parse"), ("page", title), ("prop", "text|displaytitle|sections"), ("redirects", "1"), ("disableeditsection", "1"), ("disabletoc", "1")])).await?;
    if let Some(e) = j.get("error") { return Err(e.get("info").and_then(Value::as_str).unwrap_or("the wiki has no such page").to_string()); }
    let p = j.get("parse").ok_or("the wiki has no such page")?;
    Ok(json!({
        "api": api.as_str(),
        "title": p.get("title").and_then(Value::as_str).unwrap_or(title),
        "display": p.get("displaytitle").and_then(Value::as_str).unwrap_or(title),
        "html": p.get("text").and_then(Value::as_str).unwrap_or(""),
        "sections": p.get("sections").cloned().unwrap_or(json!([])),
    }))
}

/// a wiki page link → the article (which api.php the wiki uses is found by trying the usual places)
#[tauri::command]
pub async fn gt_wiki(url: String) -> Result<Value, String> {
    let u = url::Url::parse(url.trim()).map_err(|_| "that is not a link".to_string())?;
    if u.scheme() != "https" || !u.username().is_empty() || u.password().is_some() { return Err("only https links".into()); }
    let host = u.host_str().ok_or("that is not a link")?.to_string();
    let path = u.path().to_string();
    // the page title: ?title=X, /wiki/X, /w/X or the whole path (starcitizen.tools/Carrack)
    let from_q = u.query_pairs().find(|(k, _)| k == "title").map(|(_, v)| v.to_string());
    let raw = from_q.unwrap_or_else(|| {
        let p = path.trim_start_matches('/');
        p.strip_prefix("wiki/").or_else(|| p.strip_prefix("w/")).unwrap_or(p).to_string()
    });
    let title = percent_decode(&raw).replace('_', " ");
    let title = if title.trim().is_empty() || title.ends_with(".php") { "Main Page".to_string() } else { title };
    let mut last = String::from("could not read that wiki");
    for p in ["/api.php", "/w/api.php", "/wiki/api.php"] {
        let api = url::Url::parse(&format!("https://{host}{p}")).map_err(|e| e.to_string())?;
        match parse(&api, &title).await {
            Ok(v) => return Ok(v),
            Err(e) => last = e,
        }
    }
    Err(last)
}

/// another page of the same wiki (a link inside an article)
#[tauri::command]
pub async fn gt_wiki_page(api: String, title: String) -> Result<Value, String> {
    let a = api_ok(&api).ok_or("not a wiki")?;
    parse(&a, title.trim()).await
}

/// search the wiki: up to 12 page titles
#[tauri::command]
pub async fn gt_wiki_search(api: String, q: String) -> Result<Value, String> {
    let a = api_ok(&api).ok_or("not a wiki")?;
    let q: String = q.chars().take(120).collect();
    let j = get_json(&with_query(&a, &[("action", "opensearch"), ("search", q.trim()), ("limit", "12"), ("namespace", "0")])).await?;
    Ok(j.get(1).cloned().unwrap_or(json!([])))
}

/// open a page in the browser (a map site, a link out of a wiki article)
#[tauri::command]
pub fn gt_open(app: AppHandle, url: String) {
    crate::about::open_external_safe(&app, &url);
}

fn percent_decode(s: &str) -> String {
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
    String::from_utf8_lossy(&out).into_owned()
}

/* ---------------- map pictures ---------------- */

fn maps_dir() -> std::path::PathBuf { util::data_file("maps") }

/// choose a picture for a map: it is copied into the book and its twbimg address comes back
#[tauri::command]
pub async fn gt_map_pick(app: AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let _g = util::single("dialog")?;
    let d = app.dialog().file().set_title("Choose the map picture").add_filter("Pictures", &["png", "jpg", "jpeg", "webp", "gif"]);
    let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(None) };
    let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    if !["png", "jpg", "jpeg", "webp", "gif"].contains(&ext.as_str()) { return Err("pick a picture".into()); }
    let bytes = std::fs::read(&p).map_err(|e| e.to_string())?;
    if bytes.len() > 48 * 1024 * 1024 { return Err("the picture is too big (48 MB at most)".into()); }
    let name = format!("{:016x}.{ext}", util::now_ms() as u64 ^ (bytes.len() as u64).rotate_left(29));
    std::fs::create_dir_all(maps_dir()).map_err(|e| e.to_string())?;
    std::fs::write(maps_dir().join(&name), &bytes).map_err(|e| e.to_string())?;
    Ok(Some(format!("http://twbimg.localhost/map/{name}")))
}

/// forget a map's picture when the map is deleted
#[tauri::command]
pub fn gt_map_forget(src: String) {
    if let Some(n) = src.strip_prefix("http://twbimg.localhost/map/") {
        if let Some((f, _)) = served(n) { let _ = std::fs::remove_file(f); }
    }
}

/// twbimg://map/<name>: only a file in maps\ with a plain hex name and a picture type
pub fn served(name: &str) -> Option<(std::path::PathBuf, &'static str)> {
    let (stem, ext) = name.split_once('.')?;
    if stem.len() != 16 || !stem.chars().all(|c| c.is_ascii_hexdigit()) { return None; }
    let mime = match ext { "png" => "image/png", "jpg" | "jpeg" => "image/jpeg", "webp" => "image/webp", "gif" => "image/gif", _ => return None };
    let f = maps_dir().join(name);
    f.is_file().then_some((f, mime))
}

/* =================== Map: a game's interactive map site, inside the book's right page ===================
   One child view of the main window (label twb-gtmap), like the AI chapter's. Only https pages; links that
   open a new window go to your own browser; nothing is downloaded. Its sign-ins (for a map site's own account)
   are kept apart from the book, in web-maps\. Leaving the map for 20 s closes it so its memory is freed.
   Careful: it lives in the "main" window, so only ever use it as a Webview — never as a WebviewWindow. */
const WEB: &str = "twb-gtmap";
static WEB_GEN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
static WEB_URL: Lazy<std::sync::Mutex<String>> = Lazy::new(|| std::sync::Mutex::new(String::new()));

fn web_dir() -> std::path::PathBuf {
    dirs::data_local_dir().unwrap_or_else(util::data_dir).join("the-windows-book").join("web-maps")
}
fn web_ok(u: &url::Url) -> bool {
    (u.scheme() == "https" && u.username().is_empty() && u.password().is_none()) || u.as_str() == "about:blank"
}

/// show this map site at this spot (physical pixels of the book's window). go: "back" / "reload" / "home"
#[tauri::command]
pub async fn gt_web_view(window: tauri::Window, app: AppHandle, url: String, x: f64, y: f64, w: f64, h: f64, go: Option<String>) -> Result<(), String> {
    use std::sync::atomic::Ordering;
    use tauri::Manager;
    let u: url::Url = url.trim().parse().map_err(|_| "That map link doesn't look right".to_string())?;
    if u.scheme() != "https" || !web_ok(&u) { return Err("Only https map sites".into()); }
    let (pos, size) = crate::ai::rect(x, y, w, h)?;
    WEB_GEN.fetch_add(1, Ordering::Relaxed);           // showing: cancel a pending close
    let changed = { let mut g = WEB_URL.lock().unwrap(); let c = *g != u.as_str(); *g = u.to_string(); c };
    if let Some(v) = app.get_webview(WEB) {
        crate::shell::bring(&window, &v);
        let _ = v.set_position(pos);
        let _ = v.set_size(size);
        let _ = v.show();
        match go.as_deref() {
            Some("back") => { let _ = v.eval("history.back()"); }
            Some("reload") => { let _ = v.reload(); }
            Some("home") => { let _ = v.navigate(u.clone()); }
            _ => if changed { let _ = v.navigate(u.clone()); }   // another map picked
        }
        return Ok(());
    }
    let a1 = app.clone();
    let b = tauri::webview::WebviewBuilder::new(WEB, tauri::WebviewUrl::External(u))
        .background_color(tauri::window::Color(20, 14, 28, 255))
        .data_directory(web_dir())
        .on_navigation(web_ok)
        .on_new_window(move |nu, _| { if web_ok(&nu) && nu.scheme() == "https" { crate::about::open_external_safe(&a1, nu.as_str()); } tauri::webview::NewWindowResponse::Deny })
        .on_download(|_, _| false)
        // tell the page which map is open, so a map you pick on the site is kept for that game
        .on_page_load(move |wv, p| if matches!(p.event(), tauri::webview::PageLoadEvent::Finished) {
            util::emit("gt:web-url", json!({ "url": wv.url().map(|u| u.to_string()).unwrap_or_default() }));
        });
    let v = window.add_child(b, pos, size).map_err(|e| e.to_string())?;
    let _ = v.set_auto_resize(false);
    Ok(())
}
#[tauri::command]
pub async fn gt_web_move(window: tauri::Window, app: AppHandle, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    use tauri::Manager;
    let (pos, size) = crate::ai::rect(x, y, w, h)?;
    let v = app.get_webview(WEB).ok_or("Nothing showing")?;
    if !crate::shell::mine(&window, &v) { return Ok(()); }
    let _ = v.set_position(pos);
    let _ = v.set_size(size);
    Ok(())
}
/// hide it (a menu over the page, another tab); leave = you left the map: close it after 20 s
#[tauri::command]
pub async fn gt_web_hide(window: tauri::Window, app: AppHandle, leave: Option<bool>) {
    use std::sync::atomic::Ordering;
    use tauri::Manager;
    if let Some(v) = app.get_webview(WEB) { if !crate::shell::mine(&window, &v) { return; } let _ = v.hide(); crate::webtune::sleep(&v); }
    if leave != Some(true) { return; }
    let gen = WEB_GEN.fetch_add(1, Ordering::Relaxed) + 1;
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(20)).await;
        if WEB_GEN.load(Ordering::Relaxed) == gen {
            if let Some(v) = app.get_webview(WEB) { let _ = v.close(); }
            WEB_URL.lock().unwrap().clear();
        }
    });
}

/// the address the map site is on now (for "Use this page", and sites that change maps without loading a new page)
#[tauri::command]
pub async fn gt_web_url(app: AppHandle) -> Option<String> {
    use tauri::Manager;
    app.get_webview(WEB).and_then(|v| v.url().ok()).map(|u| u.to_string())
}
