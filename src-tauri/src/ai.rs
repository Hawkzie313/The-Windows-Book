//! Chapter XI — AI: ChatGPT, Copilot, Claude, Gemini and Grok, each on its own website in a window of the book,
//! and a sixth you add yourself: a local AI (a web page on your own PC or home network, such as Open WebUI, or a program).
//! You use whatever your account gives you: the free version, or everything your paid plan includes once you sign in.
//! The sites run in their own WebView2 profile (folder "ai-web"), apart from the book's own page,
//! and they can never call the app core (no capability, and lib.rs' trusted() only lets the book's own page in).
//! Pictures, music and videos you download from them are saved in Downloads\The Windows Book AI.

use crate::util;
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::webview::{DownloadEvent, NewWindowFeatures, NewWindowResponse};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

const PREFIX: &str = "twb-ai-";
/// the book's colours on the AI sites (on unless you turn it off in the chapter)
const THEME_JS: &str = include_str!("ai_theme.js");
/// counts the messages you send (see ai_usage.js: only a marker in the title, never what you type)
const USAGE_JS: &str = include_str!("ai_usage.js");
const USAGE_MARK: &str = "\u{2063}twb-sent\u{2063}";
const USAGE_FILE: &str = "ai-usage.json";
const USAGE_KEEP_MS: u64 = 8 * 24 * 3600 * 1000;
static USAGE_LOCK: Mutex<()> = Mutex::new(());
fn usage_read() -> serde_json::Map<String, Value> {
    std::fs::read(util::data_file(USAGE_FILE)).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .and_then(|v| v.as_object().cloned()).unwrap_or_default()
}
/// one more message sent on this AI: kept as a time, for the last 8 days (at most 3000 per AI)
fn usage_add(id: &str) {
    let _g = USAGE_LOCK.lock().unwrap();
    let now = util::now_ms();
    let mut all = usage_read();
    let mut list: Vec<u64> = all.get(id).and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|x| x.as_u64()).filter(|t| now.saturating_sub(*t) < USAGE_KEEP_MS).collect()).unwrap_or_default();
    list.push(now);
    if list.len() > 3000 { let cut = list.len() - 3000; list.drain(..cut); }
    all.insert(id.to_string(), json!(list));
    if let Ok(b) = serde_json::to_vec(&Value::Object(all)) { let _ = util::write_atomic(&util::data_file(USAGE_FILE), &b); }
    util::emit("ai:usage", json!({ "id": id, "at": now }));
}
/// the messages you sent on each AI (times, last 8 days)
#[tauri::command]
pub fn ai_usage() -> Value {
    let _g = USAGE_LOCK.lock().unwrap();
    Value::Object(usage_read())
}
/// start counting again for one AI (after its limit was reset, or the count was off)
#[tauri::command]
pub fn ai_usage_reset(id: String) -> Value {
    let _g = USAGE_LOCK.lock().unwrap();
    let mut all = usage_read();
    if service(&id).is_some() { all.remove(&id); }
    if let Ok(b) = serde_json::to_vec(&Value::Object(all.clone())) { let _ = util::write_atomic(&util::data_file(USAGE_FILE), &b); }
    Value::Object(all)
}
/* ---------- your own limits: what the site itself says about your account ---------- */
const LIMITS_JS: &str = include_str!("ai_limits.js");
const LIMITS_MARK: &str = "\u{2063}twb-lim\u{2063}";
const LIMITS_FILE: &str = "ai-limits.json";
fn limits_read() -> serde_json::Map<String, Value> {
    std::fs::read(util::data_file(LIMITS_FILE)).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).and_then(|v| v.as_object().cloned()).unwrap_or_default()
}
fn limits_write(all: serde_json::Map<String, Value>) { if let Ok(b) = serde_json::to_vec(&Value::Object(all)) { let _ = util::write_atomic(&util::data_file(LIMITS_FILE), &b); } }
fn limits_set(id: &str, l: Vec<Value>) {
    if l.is_empty() { return; }
    { let _g = USAGE_LOCK.lock().unwrap(); let mut all = limits_read(); all.insert(id.into(), json!({ "t": util::now_ms(), "l": l })); limits_write(all); }
    util::emit("ai:usage", json!({ "id": id }));
}
fn limits_drop(id: &str) { let _g = USAGE_LOCK.lock().unwrap(); let mut all = limits_read(); if all.remove(id).is_some() { limits_write(all); } }
/// is this an answer about your limits? (host and path only)
fn limits_url(id: &str, u: &url::Url) -> bool {
    let (h, p) = (u.host_str().unwrap_or(""), u.path());
    u.scheme() == "https" && match id {
        "claude" => h == "claude.ai" && p.starts_with("/api/organizations/") && p.ends_with("/usage") && p.matches('/').count() == 4,
        "chatgpt" => h == "chatgpt.com" && p.starts_with("/backend-") && p.ends_with("/conversation/init"),
        "grok" => h == "grok.com" && p == "/rest/rate-limits",
        "perplexity" => h == "www.perplexity.ai" && p == "/rest/rate-limit/all",
        _ => false,
    }
}
/// the numbers in such an answer: n name · p percent used · left, max · at when it starts again (ms). Nothing else is kept.
fn limits_from(id: &str, v: &Value) -> Vec<Value> {
    let now = util::now_ms() as i64;
    let at = |x: &Value| x.as_str().and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok()).map(|d| d.timestamp_millis()).filter(|t| (now - 86_400_000..now + 100 * 86_400_000).contains(t));
    let num = |x: &Value| x.as_f64().filter(|n| n.is_finite() && *n >= 0.0 && *n < 1e7).map(|n| n.round() as i64);
    let mut out = vec![];
    match id {
        "claude" => for (k, n) in [("five_hour", "5 hours"), ("seven_day", "This week"), ("seven_day_opus", "Opus, this week"), ("seven_day_sonnet", "Sonnet, this week")] {
            if let Some(p) = v[k]["utilization"].as_f64().filter(|p| p.is_finite()) { out.push(json!({ "n": n, "p": p.clamp(0.0, 100.0).round(), "at": at(&v[k]["resets_at"]) })); }
        },
        "chatgpt" => {
            // a model stands here once its messages are used up
            for m in v["model_limits"].as_array().into_iter().flatten().take(3) { if let Some(t) = at(&m["resets_after"]).filter(|t| *t > now) { out.push(json!({ "n": "Messages", "p": 100, "at": t })); break; } }
            for f in v["limits_progress"].as_array().into_iter().flatten().take(8) {
                let n = match f["feature_name"].as_str().unwrap_or("") { "deep_research" => "Deep research".to_string(), "image_gen" => "Pictures".into(), "file_upload" => "Files".into(), "odyssey" | "agent" => "Agent".into(), "reason" => "Thinking".into(), "paste_text_to_file" | "" => continue, o => o.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '_').take(24).collect::<String>().replace('_', " ") };
                if let Some(l) = num(&f["remaining"]) { out.push(json!({ "n": n, "left": l, "at": at(&f["reset_after"]) })); }
            }
        }
        "grok" => {
            let secs = v["windowSizeSeconds"].as_i64().filter(|s| (60..=40 * 86_400).contains(s));
            let n = match secs { Some(s) if s >= 2 * 86_400 => format!("{} days", (s + 43_200) / 86_400), Some(s) => format!("{} h", ((s + 1800) / 3600).max(1)), None => "Messages".into() };
            let wait = v["waitTimeSeconds"].as_i64().filter(|s| (1..=40 * 86_400).contains(s)).map(|s| now + s * 1000);
            for (o, tail) in [(v, ""), (&v["lowEffortRateLimits"], ", fast"), (&v["highEffortRateLimits"], ", expert")] {
                if let Some(l) = num(&o["remainingQueries"]) { out.push(json!({ "n": format!("{n}{tail}"), "left": l, "max": num(&o["totalQueries"]).filter(|m| *m >= l && *m > 0), "at": wait })); }
            }
        }
        "perplexity" => for (k, n) in [("remaining_pro", "Pro searches"), ("remaining_research", "Research"), ("remaining_labs", "Labs")] { if let Some(l) = num(&v[k]) { out.push(json!({ "n": n, "left": l })); } },
        _ => {}
    }
    out
}
/// the site asks for your limits itself (or ai_limits.js does): read that answer as it comes in
fn limits_watch(v: &tauri::Webview, id: &str) {
    if !matches!(id, "claude" | "chatgpt" | "grok" | "perplexity") { return; }
    let id = id.to_string();
    let _ = v.with_webview(move |pv| unsafe {
        use webview2_com::{take_pwstr, Microsoft::Web::WebView2::Win32::*, WebResourceResponseReceivedEventHandler, WebResourceResponseViewGetContentCompletedHandler};
        use wcore::Interface;
        let Ok(core) = pv.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_2>()) else { return };
        let mut tok = 0i64;
        let _ = core.add_WebResourceResponseReceived(&WebResourceResponseReceivedEventHandler::create(Box::new(move |_, a| {
            let Some(a) = a else { return Ok(()) };
            let mut s = wcore::PWSTR::null();
            a.Request()?.Uri(&mut s)?;
            let u = take_pwstr(s);
            if !url::Url::parse(&u).is_ok_and(|u| limits_url(&id, &u)) { return Ok(()); }
            let r = a.Response()?;
            let mut code = 0; r.StatusCode(&mut code)?;
            if code != 200 { return Ok(()); }
            let id = id.clone();
            r.GetContent(&WebResourceResponseViewGetContentCompletedHandler::create(Box::new(move |_, st| {
                let Some(st) = st else { return Ok(()) };
                let (mut all, mut b) = (Vec::new(), [0u8; 8192]);
                while all.len() < 400_000 { let mut n = 0u32; if st.Read(b.as_mut_ptr() as *mut _, b.len() as u32, Some(&mut n)).is_err() || n == 0 { break; } all.extend_from_slice(&b[..n as usize]); }
                if let Ok(v) = serde_json::from_slice::<Value>(&all) { limits_set(&id, limits_from(&id, &v)); }
                Ok(())
            })))
        })), &mut tok);
    });
}
#[tauri::command]
pub fn ai_limits() -> Value { let _g = USAGE_LOCK.lock().unwrap(); Value::Object(limits_read()) }
/// ask again now; page: open the site's own page about your limits
#[tauri::command]
pub async fn ai_limits_ask(app: AppHandle, id: String, page: Option<bool>) -> Result<(), String> {
    let v = app.get_webview(&format!("{VIEW}{id}")).ok_or("Open the AI first")?;
    match (page == Some(true), id.as_str()) {
        (true, "gemini") => v.navigate("https://gemini.google.com/usage".parse().unwrap()),
        (true, "claude") => v.navigate("https://claude.ai/settings/usage".parse().unwrap()),
        _ => v.eval("window.__twbLimits && window.__twbLimits()"),
    }.map_err(|e| e.to_string())
}
static THEMED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(true);
/// ask the site for its dark look (the book's colours are made from it)
fn prefer_dark(v: &tauri::Webview) {
    let _ = v.with_webview(|pv| unsafe {
        use webview2_com::Microsoft::Web::WebView2::Win32::*;
        use wcore::Interface;
        let Ok(core) = pv.controller().CoreWebView2() else { return };
        if let Ok(c13) = core.cast::<ICoreWebView2_13>() {
            if let Ok(p) = c13.Profile() { let _ = p.SetPreferredColorScheme(COREWEBVIEW2_PREFERRED_COLOR_SCHEME_DARK); }
        }
    });
}
static POPUPS: AtomicU32 = AtomicU32::new(0);
/// the last few things saved from the sites (shown in the chapter until it lists the folder itself)
static LAST: Lazy<Mutex<Option<String>>> = Lazy::new(|| Mutex::new(None));

struct Service {
    id: &'static str,
    name: &'static str,
    home: &'static str,
    /// address that opens a new chat with a question already typed in ({q})
    ask: Option<&'static str>,
}
const SERVICES: [Service; 8] = [
    Service { id: "chatgpt", name: "ChatGPT", home: "https://chatgpt.com/", ask: Some("https://chatgpt.com/?q={q}") },
    Service { id: "copilot", name: "Copilot", home: "https://copilot.microsoft.com/", ask: Some("https://copilot.microsoft.com/?q={q}") },
    Service { id: "claude", name: "Claude", home: "https://claude.ai/new", ask: Some("https://claude.ai/new?q={q}") },
    Service { id: "gemini", name: "Gemini", home: "https://gemini.google.com/app", ask: None },
    Service { id: "grok", name: "Grok", home: "https://grok.com/", ask: Some("https://grok.com/?q={q}") },
    Service { id: "perplexity", name: "Perplexity", home: "https://www.perplexity.ai/", ask: Some("https://www.perplexity.ai/search?q={q}") },
    Service { id: "deepseek", name: "DeepSeek", home: "https://chat.deepseek.com/", ask: None },
    Service { id: "qwen", name: "Qwen", home: "https://chat.qwen.ai/", ask: Some("https://chat.qwen.ai/?text={q}") },
];
/// one AI, built-in or your own local one
#[derive(Clone)]
struct Svc { id: String, name: String, home: String, ask: Option<String>, local: bool }
fn service(id: &str) -> Option<Svc> {
    if id == "local" || id == "local2" {
        let l = local_get(id);
        let home = l["url"].as_str().unwrap_or("").to_string();
        return Some(Svc { id: id.into(), name: l["name"].as_str().filter(|n| !n.is_empty()).unwrap_or("Local AI").to_string(), home, ask: None, local: true });
    }
    SERVICES.iter().find(|s| s.id == id).map(|s| Svc { id: s.id.into(), name: s.name.into(), home: s.home.into(), ask: s.ask.map(String::from), local: false })
}

/* ---------- the local AI: your own address or program, saved in local-ai.json ---------- */
/// a local AI's page may only be on this PC or your home network (http is fine there)
fn local_ok(u: &url::Url) -> bool {
    if !matches!(u.scheme(), "http" | "https") || !u.username().is_empty() || u.password().is_some() { return false; }
    match u.host() {
        Some(url::Host::Domain(d)) => { let d = d.to_ascii_lowercase(); d == "localhost" || d.ends_with(".localhost") || d.ends_with(".local") || d.ends_with(".lan") || d.ends_with(".home.arpa") }
        Some(url::Host::Ipv4(ip)) => ip.is_loopback() || ip.is_private() || ip.is_link_local(),
        Some(url::Host::Ipv6(ip)) => ip.is_loopback(),
        None => false,
    }
}
/// up to two local AIs: "local" (local-ai.json) and "local2" (local-ai-2.json)
fn slot(id: Option<String>) -> &'static str { if id.as_deref() == Some("local2") { "local2" } else { "local" } }
fn local_file(id: &str) -> PathBuf { util::data_file(if id == "local2" { "local-ai-2.json" } else { "local-ai.json" }) }
fn local_get(id: &str) -> Value {
    std::fs::read(local_file(id)).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(json!({}))
}
/// a program: an existing .exe or shortcut, by its full path
fn exe_ok(p: &str) -> bool {
    let path = Path::new(p);
    p.len() < 400 && path.is_absolute() && !p.starts_with("\\\\") && !p.chars().any(|c| c.is_control())
        && matches!(ext(p).as_str(), "exe" | "lnk" | "bat" | "cmd") && path.is_file()
}
/// save your local AI: a name, and a web address on this PC / home network and/or a program. Empty = remove it.
#[tauri::command]
pub fn ai_local_set(app: AppHandle, name: String, url: String, exe: String, id: Option<String>) -> Result<Value, String> {
    let id = slot(id);
    let name: String = name.trim().chars().filter(|c| !c.is_control()).take(40).collect();
    let url = url.trim().to_string();
    let exe = exe.trim().to_string();
    if url.is_empty() && exe.is_empty() {
        let _ = std::fs::remove_file(local_file(id));
        if let Some(v) = app.get_webview(&format!("{VIEW}{id}")) { let _ = v.close(); }
        if let Some(w) = app.get_webview_window(&format!("{PREFIX}{id}")) { let _ = w.destroy(); }
        emit_main();
        return Ok(json!({}));
    }
    let url = if url.is_empty() || url.contains("://") { url } else { format!("http://{url}") };
    if !url.is_empty() {
        let u: url::Url = url.parse().map_err(|_| "That address doesn't look right — e.g. http://localhost:3000".to_string())?;
        if !local_ok(&u) { return Err("Only an address on this PC or your home network (localhost, 127.0.0.1, 192.168.x.x…)".into()); }
    }
    if !exe.is_empty() && !exe_ok(&exe) { return Err("Choose the AI program (.exe or shortcut)".into()); }
    let logo = local_get(id)["logo"].clone();
    let v = json!({ "name": if name.is_empty() { "Local AI".to_string() } else { name }, "url": url, "exe": exe, "logo": logo });
    util::write_atomic(&local_file(id), v.to_string().as_bytes()).map_err(|e| e.to_string())?;
    // an open view still shows the old address
    if let Some(x) = app.get_webview(&format!("{VIEW}{id}")) { let _ = x.close(); }
    SHOWN.lock().unwrap().clear();
    emit_main();
    Ok(v)
}
/// local AIs on this PC right now: pages that answer on their usual address, and programs in their usual folder
#[tauri::command]
pub async fn ai_local_find() -> Value {
    const PAGES: [(&str, u16); 8] = [("Open WebUI", 3000), ("AnythingLLM", 3001), ("LocalAI / Open WebUI", 8080), ("text-generation-webui", 7860), ("ComfyUI", 8188), ("InvokeAI", 9090), ("SillyTavern", 8000), ("KoboldCpp", 5001)];
    let mut found = vec![];
    for (name, port) in PAGES {
        let hit = tokio::time::timeout(std::time::Duration::from_millis(250), tokio::net::TcpStream::connect(("127.0.0.1", port))).await;
        if matches!(hit, Ok(Ok(_))) { found.push(json!({ "name": name, "url": format!("http://127.0.0.1:{port}"), "exe": "" })); }
    }
    let (loc, home) = (dirs::data_local_dir().unwrap_or_default().join("Programs"), dirs::home_dir().unwrap_or_default());
    for (name, p) in [("LM Studio", loc.join(r"LM Studio\LM Studio.exe")), ("Ollama", loc.join(r"Ollama\ollama app.exe")), ("Jan", loc.join(r"jan\Jan.exe")), ("AnythingLLM", loc.join(r"AnythingLLM\AnythingLLM.exe")),
        ("Msty", loc.join(r"Msty\Msty.exe")), ("ComfyUI", loc.join(r"@comfyorgcomfyui-electron\ComfyUI.exe")), ("GPT4All", home.join(r"gpt4all\bin\chat.exe"))] {
        if p.is_file() { found.push(json!({ "name": name, "url": "", "exe": p.display().to_string() })); }
    }
    json!(found)
}
/// choose the local AI's program (LM Studio, Jan, Ollama…)
#[tauri::command]
pub async fn ai_local_pick(app: AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let _g = util::single("dialog")?;
    let d = app.dialog().file().set_title("Choose your local AI program").add_filter("Programs and shortcuts", &["exe", "lnk", "bat", "cmd"]);
    let p = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten().and_then(|f| f.into_path().ok());
    Ok(p.map(|p| p.display().to_string()).filter(|p| exe_ok(p)))
}
/// a picture is what it says it is: PNG, JPEG, GIF, WebP, BMP or ICO, by its first bytes
fn image_mime(b: &[u8]) -> Option<&'static str> {
    if b.starts_with(b"\x89PNG\r\n\x1a\n") { Some("image/png") }
    else if b.starts_with(&[0xFF, 0xD8, 0xFF]) { Some("image/jpeg") }
    else if b.starts_with(b"GIF87a") || b.starts_with(b"GIF89a") { Some("image/gif") }
    else if b.len() > 12 && &b[0..4] == b"RIFF" && &b[8..12] == b"WEBP" { Some("image/webp") }
    else if b.starts_with(b"BM") { Some("image/bmp") }
    else if b.starts_with(&[0, 0, 1, 0]) { Some("image/x-icon") }
    else { None }
}
/// your own logo for the local AI: a picture you choose (up to 512 KB), kept in local-ai.json. clear = back to the letter
#[tauri::command]
pub async fn ai_local_logo(app: AppHandle, clear: bool, id: Option<String>) -> Result<Value, String> {
    let id = slot(id);
    let mut v = local_get(id);
    if !v.is_object() || (v["url"].as_str().unwrap_or("").is_empty() && v["exe"].as_str().unwrap_or("").is_empty()) { return Err("Add your local AI first".into()); }
    if clear {
        v["logo"] = Value::Null;
    } else {
        use tauri_plugin_dialog::DialogExt;
        let _g = util::single("dialog")?;
        let d = app.dialog().file().set_title("Choose a logo for your local AI").add_filter("Pictures", &["png", "jpg", "jpeg", "gif", "webp", "bmp", "ico"]);
        let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(v) };
        let len = std::fs::metadata(&p).map(|m| m.len()).unwrap_or(u64::MAX);
        if len > 512 * 1024 { return Err("That picture is too big — up to 512 KB".into()); }
        let b = std::fs::read(&p).map_err(|e| e.to_string())?;
        let mime = image_mime(&b).ok_or("That file is not a picture (PNG, JPEG, GIF, WebP, BMP or ICO)")?;
        use base64::Engine;
        v["logo"] = json!(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(&b)));
    }
    util::write_atomic(&local_file(id), v.to_string().as_bytes()).map_err(|e| e.to_string())?;
    emit_main();
    Ok(v)
}
/// start the local AI's program
#[tauri::command]
pub fn ai_local_run(id: Option<String>) -> Result<(), String> {
    let exe = local_get(slot(id))["exe"].as_str().unwrap_or("").to_string();
    if !exe_ok(&exe) { return Err("The program is not there any more — choose it again".into()); }
    util::shell_open(&exe, "")
}

/// the sites' own profile (sign-ins, cookies) — kept apart from the book's page
fn profile_dir() -> PathBuf {
    // tests never touch your real sign-ins
    if cfg!(test) { return std::env::temp_dir().join("twb-ai-web-test"); }
    dirs::data_local_dir().unwrap_or_else(util::data_dir).join("the-windows-book").join("ai-web")
}
fn forget_marker() -> PathBuf {
    util::data_file("ai-web.forget")
}
pub fn save_dir() -> PathBuf {
    let d = dirs::download_dir().unwrap_or_else(util::data_dir).join("The Windows Book AI");
    let _ = std::fs::create_dir_all(&d);
    d
}

fn emit_main() {
    util::emit("ai:changed", json!({}));
}

/// only web pages over https (or a blank page a site opens itself) — no file://, no app links
fn nav_ok(u: &url::Url) -> bool {
    (u.scheme() == "https" && u.username().is_empty() && u.password().is_none()) || u.as_str() == "about:blank"
}

/// a file from the sites goes to Downloads\The Windows Book AI, never over an existing file
fn on_download(_app: &AppHandle, e: DownloadEvent<'_>) -> bool {
    match e {
        DownloadEvent::Requested { destination, .. } => {
            let name = destination.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
            let name = crate::videocut::clean_name(&name);
            let name = if name.is_empty() { "download".to_string() } else { name };
            *destination = unique(&save_dir(), &name);
            true
        }
        DownloadEvent::Finished { path, success, .. } => {
            if success {
                if let Some(p) = path { *LAST.lock().unwrap() = Some(p.display().to_string()); }
            }
            emit_main();
            true
        }
        _ => true,
    }
}
fn unique(dir: &Path, name: &str) -> PathBuf {
    let p = dir.join(name);
    if !p.exists() { return p; }
    let (stem, ext) = match name.rfind('.') { Some(i) if i > 0 => (&name[..i], &name[i..]), _ => (name, "") };
    (2..1000).map(|n| dir.join(format!("{stem} ({n}){ext}"))).find(|p| !p.exists()).unwrap_or(p)
}

/// a sign-in page calls window.close() when it is done, but WebView2 leaves a window it was given open (a blank
/// "Sign In - Google Accounts" box). So close() goes to this made-up address instead, and the app closes the window.
const CLOSE_JS: &str = r#"(() => { const c = () => { try { location.replace('https://close.twb.invalid/'); } catch (e) {} };
  try { Object.defineProperty(window, 'close', { value: c, configurable: true, writable: true }); } catch (e) { window.close = c; } })();"#;
fn is_close(u: &url::Url) -> bool { u.host_str() == Some("close.twb.invalid") }

/// a sign-in box (Google, Microsoft, Apple…) a site opens: a small window in the same profile
fn popup(app: &AppHandle, url: url::Url, features: NewWindowFeatures) -> NewWindowResponse<tauri::Wry> {
    if !nav_ok(&url) || is_close(&url) { return NewWindowResponse::Deny; }
    let label = format!("{PREFIX}pop-{}", POPUPS.fetch_add(1, Ordering::Relaxed));
    let (a1, a2, a3) = (app.clone(), app.clone(), app.clone());
    let l2 = label.clone();
    let mut b = WebviewWindowBuilder::new(app, label, WebviewUrl::External("about:blank".parse().unwrap()))
        .window_features(features)
        .title("Sign in — The Windows Book")
        .theme(Some(tauri::Theme::Dark))
        .initialization_script(CLOSE_JS)
        .on_navigation(move |u| {
            if is_close(u) {
                // finished: close this sign-in window (later, not inside WebView2's own callback)
                let (a, l) = (a3.clone(), l2.clone());
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(150)).await;
                    if let Some(w) = a.get_webview_window(&l) { let _ = w.destroy(); }
                    emit_main();
                });
                return false;
            }
            nav_ok(u)
        })
        .on_page_load(move |_, p| if matches!(p.event(), tauri::webview::PageLoadEvent::Finished) { emit_main(); })
        .on_new_window(move |u, f| popup(&a1, u, f))
        .on_download(move |_, e| on_download(&a2, e))
        .on_document_title_changed(|w, t| { let _ = w.set_title(&format!("{} — The Windows Book", t.chars().take(80).collect::<String>())); });
    if let Some(icon) = app.default_window_icon() {
        b = match b.icon(icon.clone()) { Ok(x) => x, Err(_) => return NewWindowResponse::Deny };
    }
    match b.build() {
        Ok(window) => NewWindowResponse::Create { window },
        Err(_) => NewWindowResponse::Deny,
    }
}

fn open_window(app: &AppHandle, s: &Svc, url: &str) -> Result<(), String> {
    let label = format!("{PREFIX}{}", s.id);
    let u: url::Url = url.parse().map_err(|_| "Bad address".to_string())?;
    if let Some(w) = app.get_webview_window(&label) {
        if url != s.home { let _ = w.navigate(u); }
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(());
    }
    let (a1, a2) = (app.clone(), app.clone());
    let mut b = WebviewWindowBuilder::new(app, &label, WebviewUrl::External(u))
        .title(format!("{} — The Windows Book", s.name))
        .inner_size(1240.0, 860.0)
        .min_inner_size(420.0, 400.0)
        .center()
        .theme(Some(tauri::Theme::Dark))
        .background_color(tauri::window::Color(20, 14, 28, 255))
        .data_directory(profile_dir())
        .on_navigation({ let local = s.local; move |u| nav_ok(u) || (local && local_ok(u)) })
        .on_new_window(move |u, f| popup(&a1, u, f))
        .on_download(move |_, e| on_download(&a2, e))
        .on_page_load(move |_, p| if matches!(p.event(), tauri::webview::PageLoadEvent::Finished) { emit_main(); });
    if THEMED.load(Ordering::Relaxed) { b = b.initialization_script(THEME_JS); }
    if let Some(icon) = app.default_window_icon() { b = b.icon(icon.clone()).map_err(|e| e.to_string())?; }
    let w = b.build().map_err(|e| e.to_string())?;
    w.on_window_event(move |e| if let tauri::WindowEvent::Destroyed = e { emit_main(); });
    emit_main();
    Ok(())
}

fn ai_windows(app: &AppHandle) -> Vec<tauri::WebviewWindow> {
    app.webview_windows().into_iter().filter(|(l, _)| l.starts_with(PREFIX)).map(|(_, w)| w).collect()
}

/// files saved from the sites, newest first
fn files() -> Vec<Value> {
    let Ok(rd) = std::fs::read_dir(save_dir()) else { return vec![] };
    let mut v: Vec<(u64, Value)> = rd.flatten().filter_map(|e| {
        let m = e.metadata().ok()?;
        if !m.is_file() { return None; }
        let name = e.file_name().to_string_lossy().to_string();
        if name.ends_with(".crdownload") || name.ends_with(".tmp") { return None; }
        let t = m.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_millis() as u64;
        Some((t, json!({ "name": name, "bytes": m.len(), "time": t, "kind": kind(&name), "opens": opens(&name) })))
    }).collect();
    v.sort_by(|a, b| b.0.cmp(&a.0));
    v.into_iter().take(40).map(|x| x.1).collect()
}
fn ext(name: &str) -> String {
    Path::new(name).extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default()
}
fn kind(name: &str) -> &'static str {
    match ext(name).as_str() {
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "bmp" | "avif" | "svg" => "image",
        "mp3" | "wav" | "m4a" | "ogg" | "flac" | "aac" | "opus" => "audio",
        "mp4" | "webm" | "mov" | "mkv" => "video",
        _ => "file",
    }
}
/// only pictures, sound, video and documents open with a click; anything else (a program…) is only shown in its folder
fn opens(name: &str) -> bool {
    kind(name) != "file" || matches!(ext(name).as_str(), "pdf" | "txt" | "md" | "csv" | "docx" | "xlsx" | "pptx" | "json")
}
/// a name from the list → its path, only inside the save folder
fn in_folder(name: &str) -> Option<PathBuf> {
    if name.is_empty() || name.contains(['/', '\\', ':']) || name.starts_with('.') { return None; }
    let p = save_dir().join(name);
    p.is_file().then_some(p)
}

/* =================== commands =================== */
/// which of the six you are signed in to, read from each site's own sign-in cookie (async: WebView2 cookie calls
/// deadlock in a main-thread command). Needs one of the sites open; otherwise the last answer is kept.
static SIGNED: Lazy<Mutex<Value>> = Lazy::new(|| Mutex::new(json!({})));
/// (service, address to read cookies for, cookie names that mean "signed in")
const SIGN_COOKIES: [(&str, &str, &[&str]); 7] = [
    ("chatgpt", "https://chatgpt.com/", &["__Secure-next-auth.session-token", "__Secure-next-auth.session-token.0"]),
    ("claude", "https://claude.ai/", &["sessionKey"]),
    ("gemini", "https://gemini.google.com/", &["__Secure-1PSID", "SID"]),
    ("copilot", "https://login.live.com/", &["__Host-MSAAUTH", "__Host-MSAAUTHP", "MSPAuth"]),
    ("grok", "https://grok.com/", &["sso", "sso-rw"]),
    ("perplexity", "https://www.perplexity.ai/", &["__Secure-next-auth.session-token"]),
    ("qwen", "https://chat.qwen.ai/", &["token"]),
];
/// the sites whose cookies "Sign out" clears for each service
fn sign_sites(id: &str) -> &'static [&'static str] {
    match id {
        "chatgpt" => &["https://chatgpt.com/", "https://auth.openai.com/", "https://openai.com/"],
        "claude" => &["https://claude.ai/", "https://www.anthropic.com/"],
        "gemini" => &["https://gemini.google.com/", "https://accounts.google.com/", "https://www.google.com/", "https://google.com/"],
        "grok" => &["https://grok.com/", "https://accounts.x.ai/", "https://x.ai/"],
        "perplexity" => &["https://www.perplexity.ai/", "https://perplexity.ai/"],
        "deepseek" => &["https://chat.deepseek.com/", "https://www.deepseek.com/"],
        "qwen" => &["https://chat.qwen.ai/", "https://qwen.ai/"],
        "copilot" => &["https://copilot.microsoft.com/", "https://login.live.com/", "https://login.microsoftonline.com/", "https://www.bing.com/", "https://account.microsoft.com/"],
        _ => &[],
    }
}
fn any_site_view(app: &AppHandle) -> Option<tauri::Webview> {
    views(app).into_iter().next().or_else(|| ai_windows(app).into_iter().next().map(|w| w.as_ref().clone()))
}
fn read_signed(app: &AppHandle) -> Value {
    if !profile_dir().exists() || forget_marker().exists() { *SIGNED.lock().unwrap() = json!({}); return json!({}); }
    let Some(v) = any_site_view(app) else { return SIGNED.lock().unwrap().clone() };
    let mut out = serde_json::Map::new();
    for (id, url, names) in SIGN_COOKIES {
        let Ok(list) = v.cookies_for_url(url.parse().unwrap()) else { return SIGNED.lock().unwrap().clone() };
        out.insert(id.into(), json!(list.iter().any(|c| names.contains(&c.name()) && !c.value().is_empty())));
    }
    let out = Value::Object(out);
    *SIGNED.lock().unwrap() = out.clone();
    out
}

#[tauri::command]
pub async fn ai_state(app: AppHandle) -> Value {
    let open: Vec<&str> = SERVICES.iter().map(|s| s.id).chain(["local", "local2"]).filter(|id| app.get_webview_window(&format!("{PREFIX}{id}")).is_some()).collect();
    let signed = read_signed(&app);
    json!({
        "open": open,
        "files": files(),
        "folder": save_dir().display().to_string(),
        "signedIn": profile_dir().exists() && !forget_marker().exists(),
        "signed": signed,
        "last": LAST.lock().ok().and_then(|l| l.clone()),
        "local": local_get("local"),
        "local2": local_get("local2"),
    })
}

/// open a service; with a question, start a new chat with it typed in (where the site allows that)
/// async on purpose: a window built inside a plain (main-thread) command never gets its page on Windows — it stays blank
#[tauri::command]
pub async fn ai_open(app: AppHandle, id: String, q: Option<String>) -> Result<Value, String> {
    let s = service(&id).ok_or("Unknown service")?;
    if s.local && s.home.is_empty() { ai_local_run(Some(s.id.clone()))?; return Ok(json!({ "filled": false, "program": true })); }
    if s.home.is_empty() { return Err("Add your local AI first".into()); }
    let q = q.unwrap_or_default().trim().chars().take(4000).collect::<String>();
    let (url, filled) = match (&s.ask, q.is_empty()) {
        (Some(a), false) => (a.replace("{q}", &urlencoding(&q)), true),
        _ => (s.home.clone(), false),
    };
    open_window(&app, &s, &url)?;
    Ok(json!({ "filled": filled }))
}
fn urlencoding(s: &str) -> String {
    url::form_urlencoded::byte_serialize(s.as_bytes()).collect::<String>().replace('+', "%20")
}

/// the same service in your own web browser instead
#[tauri::command]
pub fn ai_browser(app: AppHandle, id: String) -> bool {
    match service(&id) { Some(s) if !s.home.is_empty() => app.opener().open_url(&s.home, None::<&str>).is_ok(), _ => false }
}
#[tauri::command]
pub fn ai_close(app: AppHandle, id: String) {
    if let Some(w) = app.get_webview_window(&format!("{PREFIX}{id}")) { let _ = w.destroy(); }
}
#[tauri::command]
pub fn ai_file(app: AppHandle, name: String, how: String) -> bool {
    match (in_folder(&name), how.as_str()) {
        (Some(p), "open") if opens(&name) => app.opener().open_path(p.display().to_string(), None::<&str>).is_ok(),
        (Some(p), _) => app.opener().reveal_item_in_dir(p).is_ok(),
        (None, _) => app.opener().open_path(save_dir().display().to_string(), None::<&str>).is_ok(),
    }
}

/// sign out of one: delete that site's cookies (its sign-in) and reload it. Gemini signs out of Google in the book.
#[tauri::command]
pub async fn ai_signout(app: AppHandle, id: String) -> Result<Value, String> {
    let s = service(&id).ok_or("Unknown service")?;
    let v = any_site_view(&app).ok_or("Open the AI first")?;
    let mut n = 0;
    for site in sign_sites(&s.id) {
        for c in v.cookies_for_url(site.parse().unwrap()).map_err(|e| e.to_string())? {
            if v.delete_cookie(c).is_ok() { n += 1; }
        }
    }
    limits_drop(&s.id);
    // reload whatever shows this AI so it notices
    if let Ok(home) = s.home.parse::<url::Url>() {
        if let Some(x) = app.get_webview(&format!("{VIEW}{}", s.id)) { let _ = x.navigate(home.clone()); }
        if let Some(w) = app.get_webview_window(&format!("{PREFIX}{}", s.id)) { let _ = w.navigate(home); }
    }
    tokio::time::sleep(Duration::from_millis(300)).await;
    let signed = read_signed(&app);
    emit_main();
    Ok(json!({ "removed": n, "signed": signed }))
}

/// sign out of all six at once: close their windows and delete the sites' profile (sign-ins, cookies, history)
#[tauri::command]
pub async fn ai_forget(app: AppHandle) -> Value {
    for w in ai_windows(&app) { let _ = w.destroy(); }
    close_views(&app);
    *SIGNED.lock().unwrap() = json!({});
    let _ = std::fs::write(forget_marker(), b"1");
    let done = tauri::async_runtime::spawn_blocking(|| {
        // the sites' browser processes take a moment to let go of the folder
        for _ in 0..40 {
            if wipe() { return true; }
            std::thread::sleep(Duration::from_millis(250));
        }
        false
    }).await.unwrap_or(false);
    emit_main();
    json!({ "done": done })
}
fn wipe() -> bool {
    let d = profile_dir();
    let _ = std::fs::remove_file(util::data_file(LIMITS_FILE));
    let ok = !d.exists() || std::fs::remove_dir_all(&d).is_ok();
    if ok { let _ = std::fs::remove_file(forget_marker()); }
    ok
}


/* =================== the AI inside the book's right page =================== */
/// the sites shown inside the book: child views of the main window (labels twb-aiv-<id>).
/// Careful: they live in the "main" window, so only ever use them as Webview — never as a WebviewWindow
/// (closing that would close the book itself).
const VIEW: &str = "twb-aiv-";
/// which one each book shows (by the name of its window)
static SHOWN: Lazy<Mutex<HashMap<String, String>>> = Lazy::new(|| Mutex::new(HashMap::new()));

fn signin_url(id: &str) -> &'static str {
    match id {
        "chatgpt" => "https://chatgpt.com/auth/login",
        "claude" => "https://claude.ai/login",
        "grok" => "https://accounts.x.ai/sign-in?redirect=grok-com",
        "gemini" => "https://accounts.google.com/AccountChooser?continue=https%3A%2F%2Fgemini.google.com%2Fapp&service=bard",
        "perplexity" => "https://www.perplexity.ai/",
        "deepseek" => "https://chat.deepseek.com/sign_in",
        "qwen" => "https://chat.qwen.ai/auth",
        // Copilot and Perplexity sign in from their own page (the Sign in button at the top)
        _ => "https://copilot.microsoft.com/",
    }
}
fn views(app: &AppHandle) -> Vec<tauri::Webview> {
    app.webviews().into_iter().filter(|(l, _)| l.starts_with(VIEW)).map(|(_, w)| w).collect()
}
pub(crate) fn rect(x: f64, y: f64, w: f64, h: f64) -> Result<(tauri::PhysicalPosition<i32>, tauri::PhysicalSize<u32>), String> {
    if !(x.is_finite() && y.is_finite() && w.is_finite() && h.is_finite()) || w < 40.0 || h < 40.0 || w > 20000.0 || h > 20000.0 {
        return Err("Bad size".into());
    }
    Ok((tauri::PhysicalPosition::new(x.round() as i32, y.round() as i32), tauri::PhysicalSize::new(w.round() as u32, h.round() as u32)))
}

/// show one AI in the book at this spot (physical pixels of the book's window); `go`: "home" / "signin" / "back" / "reload"
#[tauri::command]
pub async fn ai_view(window: tauri::Window, app: AppHandle, id: String, x: f64, y: f64, w: f64, h: f64, go: Option<String>, themed: Option<bool>) -> Result<Value, String> {
    let s = service(&id).ok_or("Unknown service")?;
    if s.home.is_empty() { return Err(if s.local { "Your local AI is a program — press Start".into() } else { "Unknown service".into() }); }
    let home: url::Url = s.home.parse().map_err(|_| "Bad address".to_string())?;
    let signin: url::Url = if s.local { home.clone() } else { signin_url(&s.id).parse().unwrap() };
    let (pos, size) = rect(x, y, w, h)?;
    let label = format!("{VIEW}{}", s.id);
    HIDE_GEN.fetch_add(1, Ordering::Relaxed);       // showing again: cancel a pending close
    // only one AI page at a time: each one is a whole browser page (~200 MB), so the others are closed, not hidden
    for v in views(&app) { if v.label() != label && crate::shell::mine(&window, &v) { let _ = v.close(); } }
    // "ask:<question>": open the AI with the question typed in (from Hardware's "Ask an AI")
    let ask: Option<url::Url> = go.as_deref().and_then(|g| g.strip_prefix("ask:")).and_then(|q| {
        let q: String = q.trim().chars().take(4000).collect();
        s.ask.as_ref().filter(|_| !q.is_empty()).and_then(|a| a.replace("{q}", &urlencoding(&q)).parse().ok())
    });
    // the book's colours were turned on or off: open the page again with (or without) them, where you were
    let want = themed.unwrap_or(true);
    let mut again: Option<url::Url> = None;
    if THEMED.swap(want, Ordering::Relaxed) != want {
        if let Some(v) = app.get_webview(&label) { again = v.url().ok().filter(|u| nav_ok(u) || (s.local && local_ok(u))); let _ = v.close(); }
    }
    let view = match app.get_webview(&label).filter(|_| again.is_none()) {
        Some(v) => {
            crate::shell::bring(&window, &v);
            let _ = v.set_position(pos);
            let _ = v.set_size(size);
            let _ = v.show();
            match go.as_deref() {
                Some("home") => { let _ = v.navigate(home.clone()); }
                Some("signin") => { let _ = v.navigate(signin.clone()); }
                Some("back") => { let _ = v.eval("history.back()"); }
                Some("reload") => { let _ = v.reload(); }
                _ => if let Some(u) = &ask { let _ = v.navigate(u.clone()); }
            }
            v
        }
        None => {
            let start = if go.as_deref() == Some("signin") { signin.clone() } else { ask.clone().or(again).unwrap_or_else(|| home.clone()) };
            let (a1, a2) = (app.clone(), app.clone());
            let local = s.local;
            let sid = s.id.clone();
            let b = tauri::webview::WebviewBuilder::new(&label, WebviewUrl::External(start))
                .background_color(tauri::window::Color(20, 14, 28, 255))
                .data_directory(profile_dir())
                .on_navigation(move |u| nav_ok(u) || (local && local_ok(u)))
                .on_new_window(move |u, f| popup(&a1, u, f))
                .on_download(move |_, e| on_download(&a2, e))
                .on_page_load(move |_, p| if matches!(p.event(), tauri::webview::PageLoadEvent::Finished) { emit_main(); })
                .on_document_title_changed(move |_, t| if t.starts_with(USAGE_MARK) { usage_add(&sid); }
                    else if let Some(n) = t.strip_prefix(LIMITS_MARK).filter(|_| sid == "gemini") { limits_set(&sid, n.split(',').take(2).filter_map(|x| x.parse::<u8>().ok()).filter(|p| *p <= 100).zip(["5 hours", "This week"]).map(|(p, n)| json!({ "n": n, "p": p })).collect()); })
                .initialization_script(USAGE_JS);
            let b = if local { b } else { b.initialization_script(LIMITS_JS) };
            let b = if want { b.initialization_script(THEME_JS) } else { b };
            let v = window.add_child(b, pos, size).map_err(|e| e.to_string())?;
            let _ = v.set_auto_resize(false);
            if want { prefer_dark(&v); }
            limits_watch(&v, &s.id);
            v
        }
    };
    if go.is_some() { let _ = view.set_focus(); }
    SHOWN.lock().unwrap().insert(window.label().into(), s.id.clone());
    Ok(json!({ "shown": s.id }))
}
/// move the AI that is showing (the page was resized or scrolled)
#[tauri::command]
pub async fn ai_view_move(window: tauri::Window, app: AppHandle, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    let (pos, size) = rect(x, y, w, h)?;
    let id = SHOWN.lock().unwrap().get(window.label()).cloned().ok_or("Nothing showing")?;
    let v = app.get_webview(&format!("{VIEW}{id}")).ok_or("Nothing showing")?;
    if !crate::shell::mine(&window, &v) { return Ok(()); }
    let _ = v.set_position(pos);
    let _ = v.set_size(size);
    Ok(())
}
/// hide it (another chapter, a menu over the page, the book closed)
#[tauri::command]
pub async fn ai_view_hide(window: tauri::Window, app: AppHandle, leave: Option<bool>) {
    let book = window.label().to_string();
    for v in views(&app) { if crate::shell::mine(&window, &v) { let _ = v.hide(); } }
    SHOWN.lock().unwrap().remove(&book);
    if leave != Some(true) { return; }     // only a menu over the page, or the book minimised: keep it
    // you left the chapter: if you don't come back within 20 s, close it so its memory is freed
    let gen = HIDE_GEN.fetch_add(1, Ordering::Relaxed) + 1;
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(20)).await;
        if HIDE_GEN.load(Ordering::Relaxed) == gen && SHOWN.lock().map(|s| !s.contains_key(&book)).unwrap_or(false) { for v in views(&app) { if v.window().label() == book { let _ = v.close(); } } }
    });
}
/// counts show/hide, so a close planned at hide time is skipped when the AI was shown again
static HIDE_GEN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
/// the book has been in the tray a while: close the AI site (a whole browser page) so its memory is freed
pub fn free_views(app: &AppHandle) { close_views(app); }
fn close_views(app: &AppHandle) {
    for v in views(app) { let _ = v.close(); }
    SHOWN.lock().unwrap().clear();
}

/// at start: finish a "sign out of all" that could not delete everything last time
pub fn setup() {
    if forget_marker().exists() { wipe(); }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn win(h: &AppHandle) -> tauri::Window { h.get_window("main").unwrap() }
    #[test]
    fn own_limits() {
        let soon = (chrono::Utc::now() + chrono::Duration::hours(3)).to_rfc3339();
        let c = limits_from("claude", &json!({ "five_hour": { "utilization": 42.4, "resets_at": soon }, "seven_day": { "utilization": 7, "resets_at": null }, "seven_day_opus": null, "email": "a@b.c" }));
        assert_eq!(c.len(), 2); assert_eq!(c[0]["p"], 42.0); assert!(c[0]["at"].as_i64().is_some()); assert!(!json!(c).to_string().contains("a@b.c"));
        let g = limits_from("grok", &json!({ "windowSizeSeconds": 7200, "remainingQueries": 24, "totalQueries": 25 }));
        assert_eq!((g[0]["left"].as_i64(), g[0]["max"].as_i64(), g[0]["n"].as_str()), (Some(24), Some(25), Some("2 h")));
        let t = limits_from("chatgpt", &json!({ "limits_progress": [{ "feature_name": "deep_research", "remaining": 20, "reset_after": soon }] }));
        assert_eq!((t[0]["n"].as_str(), t[0]["left"].as_i64()), (Some("Deep research"), Some(20)));
        assert_eq!(limits_from("perplexity", &json!({ "remaining_pro": 3, "remaining_research": -1 })).len(), 1);
        assert!(limits_from("claude", &json!("x")).is_empty() && limits_from("chatgpt", &Value::Null).is_empty());
        let u = |s: &str| s.parse::<url::Url>().unwrap();
        assert!(limits_url("claude", &u("https://claude.ai/api/organizations/abc/usage")) && !limits_url("claude", &u("https://claude.ai/api/organizations/abc/chat_conversations/x/usage")));
        assert!(limits_url("chatgpt", &u("https://chatgpt.com/backend-api/conversation/init")) && !limits_url("chatgpt", &u("https://chatgpt.com/backend-api/conversation")));
        assert!(!limits_url("grok", &u("https://evil.com/rest/rate-limits")) && !limits_url("gemini", &u("https://gemini.google.com/usage")));
    }
    #[test]
    fn files_and_links() {
        assert!(in_folder("../x.png").is_none());
        assert!(in_folder("a\\b.png").is_none());
        assert!(in_folder("C:x").is_none());
        assert!(opens("song.mp3") && opens("pic.PNG") && opens("notes.pdf"));
        assert!(!opens("setup.exe") && !opens("run.bat") && !opens("x.lnk"));
        assert!(nav_ok(&"https://chatgpt.com/".parse().unwrap()));
        assert!(!nav_ok(&"http://chatgpt.com/".parse().unwrap()));
        assert!(!nav_ok(&"file:///C:/Windows".parse().unwrap()));
        assert!(!nav_ok(&"ms-settings:".parse().unwrap()));
        assert_eq!(urlencoding("a b&c?"), "a%20b%26c%3F");
        // the local AI: only this PC or the home network
        for ok in ["http://localhost:3000/", "http://127.0.0.1:7860", "http://192.168.1.20:8080/", "https://ai.local/", "http://[::1]:11434/"] { assert!(local_ok(&ok.parse().unwrap()), "{ok}"); }
        for no in ["http://chatgpt.com/", "http://8.8.8.8/", "file:///C:/x", "http://user:pw@localhost/", "ms-settings:"] { assert!(!local_ok(&no.parse().unwrap()), "{no}"); }
        assert_eq!(image_mime(b"\x89PNG\r\n\x1a\nrest"), Some("image/png"));
        assert_eq!(image_mime(b"<svg onload=x>"), None);
        assert!(!exe_ok("notes.txt") && !exe_ok("\\\\server\\x.exe") && !exe_ok("C:\\nope\\missing.exe"));
        assert_eq!(unique(Path::new("Z:\\nope"), "a.png"), Path::new("Z:\\nope").join("a.png"));
    }

    /// opens the four sites for real, a pop-up and a download; prints what happened (cargo test live_ai -- --ignored --nocapture)
    #[test]
    #[ignore]
    fn live_ai() {
        let app = tauri::Builder::default()
            .plugin(tauri_plugin_opener::init())
            .any_thread()
            .build(tauri::generate_context!())
            .unwrap();
        let h = app.handle().clone();
        std::thread::spawn(move || {
            for s in SERVICES.iter() { open_window(&h, &service(s.id).unwrap(), s.home).unwrap(); std::thread::sleep(Duration::from_millis(400)); }
            std::thread::sleep(Duration::from_secs(14));
            let w = h.get_webview_window("twb-ai-gemini").unwrap();
            let _ = w.eval("window.open('https://accounts.google.com/', 'login', 'width=480,height=640')");
            let _ = w.eval("const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['hello'],{type:'text/plain'}));a.download='twb-live-test.txt';document.body.appendChild(a);a.click();");
            std::thread::sleep(Duration::from_secs(10));
            for (l, w) in h.webview_windows() { println!("WINDOW {l} -> {}", w.url().map(|u| u.to_string()).unwrap_or_default()); }
            println!("FILES {}", serde_json::to_string(&files()).unwrap());
            println!("LAST {:?}", LAST.lock().unwrap());
            std::thread::sleep(Duration::from_secs(8));
            h.exit(0);
        });
        app.run(|_, _| {});
    }

    /// a sign-in pop-up that calls window.close() really closes; the sign-in state reads (cargo test live_popup_close -- --ignored --nocapture)
    #[test]
    #[ignore]
    fn live_popup_close() {
        let app = tauri::Builder::default().plugin(tauri_plugin_opener::init()).any_thread().build(tauri::generate_context!()).unwrap();
        let h = app.handle().clone();
        std::thread::spawn(move || {
            open_window(&h, &service("claude").unwrap(), "https://example.com/").unwrap();
            std::thread::sleep(Duration::from_secs(5));
            let w = h.get_webview_window("twb-ai-claude").unwrap();
            let _ = w.eval("window.__p = window.open('https://example.org/', 'login', 'width=480,height=640')");
            std::thread::sleep(Duration::from_secs(5));
            let pops = || h.webview_windows().keys().filter(|l| l.contains("pop-")).cloned().collect::<Vec<_>>();
            println!("POPUPS OPEN {:?}", pops());
            for (l, p) in h.webview_windows() { if l.contains("pop-") { let _ = p.eval("window.close()"); } }
            std::thread::sleep(Duration::from_secs(2));
            println!("POPUPS AFTER CLOSE {:?}", pops());
            println!("STATE {}", tauri::async_runtime::block_on(ai_state(h.clone()))["signed"]);
            h.exit(0);
        });
        app.run(|_, _| {});
    }

    /// the AI inside a book window: create, move, switch, hide, sign-out — the book window must survive it all
    #[test]
    #[ignore]
    fn live_view() {
        let app = tauri::Builder::default()
            .plugin(tauri_plugin_opener::init())
            .any_thread()
            .build(tauri::generate_context!())
            .unwrap();
        let h = app.handle().clone();
        WebviewWindowBuilder::new(&h, "main", WebviewUrl::External("about:blank".parse().unwrap())).inner_size(1200.0, 800.0).build().unwrap();
        std::thread::spawn(move || {
            let r = tauri::async_runtime::block_on(ai_view(win(&h), h.clone(), "chatgpt".into(), 600.0, 60.0, 560.0, 700.0, None, None));
            println!("VIEW chatgpt {r:?}");
            std::thread::sleep(Duration::from_secs(8));
            let v = h.get_webview("twb-aiv-chatgpt").unwrap();
            println!("URL {:?} POS {:?} SIZE {:?}", v.url().map(|u| u.to_string()), v.position(), v.size());
            tauri::async_runtime::block_on(ai_view_move(win(&h), h.clone(), 500.0, 80.0, 600.0, 650.0)).unwrap();
            std::thread::sleep(Duration::from_millis(500));
            println!("MOVED POS {:?} SIZE {:?}", v.position(), v.size());
            println!("SIGNIN {:?}", tauri::async_runtime::block_on(ai_view(win(&h), h.clone(), "gemini".into(), 500.0, 80.0, 600.0, 650.0, Some("signin".into()), None)));
            std::thread::sleep(Duration::from_secs(6));
            println!("GEMINI URL {:?}", h.get_webview("twb-aiv-gemini").and_then(|v| v.url().ok()).map(|u| u.to_string()));
            tauri::async_runtime::block_on(ai_view_hide(win(&h), h.clone(), None));
            for v in views(&h) { let _ = v.close(); }
            std::thread::sleep(Duration::from_secs(1));
            println!("MAIN ALIVE {} VIEWS LEFT {}", h.get_webview_window("main").is_some(), views(&h).len());
            println!("MAIN EVAL {:?}", h.get_webview_window("main").map(|w| w.eval("1")));
            h.exit(0);
        });
        app.run(|_, _| {});
    }

    /// the window buttons after the AI view went into the book window (bug in 0.5.8: they stopped working)
    #[test]
    #[ignore]
    fn live_window_buttons() {
        let app = tauri::Builder::default().any_thread().build(tauri::generate_context!()).unwrap();
        let h = app.handle().clone();
        WebviewWindowBuilder::new(&h, "main", WebviewUrl::External("about:blank".parse().unwrap())).inner_size(1000.0, 700.0).build().unwrap();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_secs(2));
            println!("BEFORE: webview window {} window {}", h.get_webview_window("main").is_some(), h.get_window("main").is_some());
            let r = tauri::async_runtime::block_on(ai_view(win(&h), h.clone(), "chatgpt".into(), 500.0, 60.0, 450.0, 600.0, None, None));
            println!("VIEW {}", r.is_ok());
            std::thread::sleep(Duration::from_secs(2));
            println!("AFTER: webview window {} (old code used this) window {}", h.get_webview_window("main").is_some(), h.get_window("main").is_some());
            let w = crate::shell::main_window(&h).expect("main window");
            crate::shell::win_minimize(w.clone());
            std::thread::sleep(Duration::from_millis(800));
            println!("MINIMIZED {:?}", w.is_minimized());
            crate::shell::show_book(&h);
            std::thread::sleep(Duration::from_millis(800));
            println!("RESTORED minimized={:?} visible={:?}", w.is_minimized(), w.is_visible());
            crate::shell::win_maximize(w.clone());
            std::thread::sleep(Duration::from_millis(800));
            println!("MAXIMIZED {:?}", w.is_maximized());
            crate::shell::win_maximize(w.clone());
            std::thread::sleep(Duration::from_millis(800));
            println!("UNMAXIMIZED {:?}", w.is_maximized().map(|m| !m));
            h.exit(0);
        });
        app.run(|_, _| {});
    }
}
