//! Music (chapter XVI), the Streaming side: your own Spotify, through Spotify's official ways only.
//!  - signing in happens on Spotify's own page in your browser (OAuth with PKCE: the book never sees a password and has no secret).
//!    The key Spotify gives is kept encrypted with Windows' own user encryption (DPAPI)
//!  - Spotify wants an app registration for this: everybody makes their own (free) and gives the book its Client ID
//!  - the sound comes from Spotify's Web Playback SDK, in a small page of its own (twbspotify.localhost) that can't call
//!    anything in the book; it gets a key for an hour and reports what plays. Playing in the book needs Premium
//!  - only these few questions are asked, and answers are kept while the book runs: Spotify counts them
use crate::util;
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

const SCOPES: &str = "streaming user-read-private user-read-email user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative playlist-modify-private playlist-modify-public user-library-read user-library-modify";
const PORT: u16 = 8899;
const PLAYER: &str = "twb-spplay";

#[derive(Default)]
struct Keys { access: String, until: u64 }
static KEYS: Lazy<tokio::sync::Mutex<Keys>> = Lazy::new(Default::default);
static CACHE: Lazy<Mutex<HashMap<String, Value>>> = Lazy::new(Default::default);
static LOGIN: AtomicU64 = AtomicU64::new(0);

fn cfg() -> Value { std::fs::read(util::data_file("spotify.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).filter(Value::is_object).unwrap_or(json!({})) }
fn set(k: &str, v: Value) { let mut c = cfg(); c[k] = v; let _ = util::write_atomic(&util::data_file("spotify.json"), c.to_string().as_bytes()); }
fn client() -> String { cfg()["client"].as_str().unwrap_or("").to_string() }
fn refresh_key() -> String { crate::tools::decrypt_key(cfg()["key"].as_str().unwrap_or("")) }
fn forget_cache() { if let Ok(mut c) = CACHE.lock() { c.clear(); } }

#[tauri::command]
pub fn sp_state() -> Value {
    let c = cfg();
    json!({ "client": !client().is_empty(), "signed": !client().is_empty() && !refresh_key().is_empty(), "me": c["me"], "redirect": format!("http://127.0.0.1:{PORT}/callback") })
}
fn client_ok(s: &str) -> bool { s.len() == 32 && s.bytes().all(|b| b.is_ascii_hexdigit()) }
#[tauri::command]
pub async fn sp_client(app: AppHandle, id: String) -> Result<Value, String> {
    let id = id.trim().to_lowercase();
    if !id.is_empty() && !client_ok(&id) { return Err("A Client ID is 32 letters and digits. Copy it from your app’s page on Spotify".into()); }
    if id != client() { sp_logout(app).await; set("client", json!(id)); }
    Ok(sp_state())
}
/// Spotify's own pages where the registration is made
#[tauri::command]
pub fn sp_open(app: AppHandle, what: String) {
    let u = match what.as_str() { "make" => "https://developer.spotify.com/dashboard/create", "app" => "https://developer.spotify.com/dashboard", "access" => "https://www.spotify.com/account/apps/", _ => match spotify_link(&what) { Some(_) => &what, None => return } };
    crate::about::open_external_safe(&app, u);
}
fn spotify_link(u: &str) -> Option<()> { u.strip_prefix("https://open.spotify.com/").filter(|r| r.chars().all(|c| c.is_ascii_alphanumeric() || "/?=_-&".contains(c))).map(|_| ()) }

/* ---------- signing in ---------- */
fn random(n: usize) -> String {
    use base64::Engine;
    let mut b = vec![0u8; n];
    // no weak stand-in: without real random numbers there is no signing in
    if crate::videocut::getrandom(&mut b).is_err() { return String::new(); }
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(b)
}
fn challenge(v: &str) -> String {
    use base64::Engine; use sha2::{Digest, Sha256};
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(Sha256::digest(v.as_bytes()))
}
#[tauri::command]
pub fn sp_login_stop() { LOGIN.fetch_add(1, Ordering::SeqCst); }
/// opens Spotify's sign-in page in your browser and waits for its answer on this PC (5 minutes)
#[tauri::command]
pub async fn sp_login(app: AppHandle) -> Result<Value, String> {
    let id = client();
    if !client_ok(&id) { return Err("Add your Client ID first".into()); }
    let me = LOGIN.fetch_add(1, Ordering::SeqCst) + 1;
    // Spotify accepts any port on this PC when the rest of the address is the same
    let l = match tokio::net::TcpListener::bind(("127.0.0.1", PORT)).await { Ok(l) => l, Err(_) => tokio::net::TcpListener::bind(("127.0.0.1", 0)).await.map_err(|_| "The book can’t listen for Spotify’s answer on this PC")? };
    let back = format!("http://127.0.0.1:{}/callback", l.local_addr().map_err(|e| e.to_string())?.port());
    let (verifier, state) = (random(48), random(16));
    if verifier.is_empty() || state.is_empty() { return Err("Windows gave no random numbers".into()); }
    let u = url::Url::parse_with_params("https://accounts.spotify.com/authorize", [("client_id", id.as_str()), ("response_type", "code"), ("redirect_uri", &back), ("scope", SCOPES), ("state", &state), ("code_challenge_method", "S256"), ("code_challenge", &challenge(&verifier))]).map_err(|e| e.to_string())?;
    crate::about::open_external_safe(&app, u.as_str());
    let end = tokio::time::Instant::now() + Duration::from_secs(300);
    let code = loop {
        if LOGIN.load(Ordering::SeqCst) != me { return Err("Stopped".into()); }
        if tokio::time::Instant::now() > end { return Err("Spotify didn’t answer. Press Sign in to try again".into()); }
        let Ok(Ok((mut s, _))) = tokio::time::timeout(Duration::from_millis(400), l.accept()).await else { continue };
        let mut b = vec![0u8; 8192];
        let n = match tokio::time::timeout(Duration::from_secs(3), s.read(&mut b)).await { Ok(Ok(n)) => n, _ => continue };
        let r = answer(&String::from_utf8_lossy(&b[..n]), &state);
        let (status, text) = match &r { None => ("404 Not Found", ""), Some(Ok(_)) => ("200 OK", "Signed in. You can close this tab and go back to The Windows Book."), Some(Err(_)) => ("200 OK", "Spotify did not sign you in. Go back to The Windows Book to try again.") };
        let page = format!("<!doctype html><meta charset=utf-8><title>The Windows Book</title><body style=\"background:#1a1024;color:#f3dfa8;font:20px Georgia;display:grid;place-items:center;height:90vh\">{text}");
        let _ = s.write_all(format!("HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{page}", page.len()).as_bytes()).await;
        let _ = s.shutdown().await;
        match r { Some(Ok(c)) => break c, Some(Err(e)) => return Err(e), None => {} }
    };
    drop(l);
    take_key(&[("grant_type", "authorization_code"), ("code", &code), ("redirect_uri", &back), ("client_id", &id), ("code_verifier", &verifier)], &mut *KEYS.lock().await).await?;
    forget_cache();
    let m = api("GET", "/me", &[], None).await?;
    set("me", json!({ "name": util::cut(&m["display_name"], 80), "id": util::cut(&m["id"], 80), "pic": pic(&m["images"]), "product": m["product"] }));
    crate::shell::show_book(&app);
    Ok(sp_state())
}
/// the browser's visit: None = something else (an icon), Ok = the code, Err = you said no
fn answer(req: &str, state: &str) -> Option<Result<String, String>> {
    let path = req.strip_prefix("GET ")?.split(' ').next()?;
    let u = url::Url::parse(&format!("http://127.0.0.1{path}")).ok()?;
    if u.path() != "/callback" { return None; }
    let q: HashMap<String, String> = u.query_pairs().into_owned().collect();
    if q.get("state").map(String::as_str) != Some(state) { return None; }       // not the answer to our question
    match (q.get("code"), q.get("error")) { (Some(c), _) if !c.is_empty() => Some(Ok(c.clone())), _ => Some(Err("Spotify did not sign you in".into())) }
}
async fn take_key(form: &[(&str, &str)], k: &mut Keys) -> Result<(), String> {
    let body = url::form_urlencoded::Serializer::new(String::new()).extend_pairs(form).finish();
    let r = util::HTTP.post("https://accounts.spotify.com/api/token").header("Content-Type", "application/x-www-form-urlencoded").body(body).send().await.map_err(|_| "No connection to Spotify")?;
    let bad = r.status().as_u16();
    let v: Value = r.json().await.unwrap_or_default();
    let Some(a) = v["access_token"].as_str() else {
        // signed out on Spotify's side: the old key is worth nothing
        if v["error"] == json!("invalid_grant") { set("key", Value::Null); return Err("Spotify signed you out. Sign in again".into()); }
        return Err(if v["error"] == json!("invalid_client") { "Spotify doesn’t know that Client ID".into() } else { format!("Spotify said no ({bad})") });
    };
    k.access = a.to_string(); k.until = util::now_ms() + v["expires_in"].as_u64().unwrap_or(3600) * 1000;
    if let Some(r) = v["refresh_token"].as_str() { set("key", json!(crate::tools::encrypt_key(r))); }
    Ok(())
}
async fn key(fresh: bool) -> Result<String, String> {
    let mut k = KEYS.lock().await;
    if !fresh && !k.access.is_empty() && k.until > util::now_ms() + 60_000 { return Ok(k.access.clone()); }
    let (r, id) = (refresh_key(), client());
    if r.is_empty() { return Err("Sign in to Spotify first".into()); }
    take_key(&[("grant_type", "refresh_token"), ("refresh_token", &r), ("client_id", &id)], &mut k).await?;
    Ok(k.access.clone())
}
#[tauri::command]
pub async fn sp_logout(app: AppHandle) -> Value {
    if let Some(v) = app.get_webview(PLAYER) { let _ = v.close(); }
    set("key", Value::Null); set("me", Value::Null); forget_cache(); *KEYS.lock().await = Keys::default();
    sp_state()
}

/* ---------- questions to Spotify ---------- */
static WAIT: AtomicU64 = AtomicU64::new(0);          // Spotify said "too many": nothing is asked before this moment
async fn api(how: &str, path: &str, q: &[(&str, &str)], body: Option<Value>) -> Result<Value, String> {
    let mut u = url::Url::parse(&format!("https://api.spotify.com/v1{path}")).map_err(|e| e.to_string())?;
    if !q.is_empty() { u.query_pairs_mut().extend_pairs(q); }
    let mut fresh = false;
    for turn in 0..4 {
        let now = util::now_ms();
        if WAIT.load(Ordering::SeqCst) > now { return Err(busy((WAIT.load(Ordering::SeqCst) - now) / 1000)); }
        let k = key(fresh).await?;
        let mut r = util::HTTP.request(how.parse().map_err(|_| "Bad question")?, u.clone()).bearer_auth(k);
        r = match &body { Some(b) => r.json(b), None if how != "GET" => r.header("Content-Length", "0"), None => r };
        let r = r.send().await.map_err(|_| "No connection to Spotify")?;
        let s = r.status().as_u16();
        if s == 401 && !fresh { fresh = true; continue; }
        let wait = r.headers().get("retry-after").and_then(|h| h.to_str().ok()).and_then(|h| h.parse::<u64>().ok()).unwrap_or(1);
        let t = r.bytes().await.map_err(|_| "No connection to Spotify")?;
        let v: Value = serde_json::from_slice(&t).unwrap_or_default();
        if s < 300 { return Ok(v); }
        if s == 429 {
            if v["error"]["reason"] != json!("QUOTA_EXCEEDED") && wait <= 5 && turn < 3 { tokio::time::sleep(Duration::from_secs(wait.max(1))).await; continue; }
            WAIT.store(util::now_ms() + wait * 1000, Ordering::SeqCst);
            return Err(busy(wait));
        }
        return Err(match (s, v["error"]["reason"].as_str()) {
            (_, Some("PREMIUM_REQUIRED")) => "Spotify only lets Premium accounts play here".into(),
            (404, Some("NO_ACTIVE_DEVICE")) => "no-device".into(),
            (403, _) => format!("Spotify doesn’t allow that{}", v["error"]["message"].as_str().map(|m| format!(": {}", m.chars().take(160).collect::<String>())).unwrap_or_default()),
            (404, _) => "Spotify can’t find that any more".into(),
            _ => format!("Spotify has a problem ({s})"),
        });
    }
    Err("Spotify is busy. Try again in a moment".into())
}
fn busy(s: u64) -> String { format!("Spotify asks the book to wait {}", if s < 90 { format!("{s} seconds") } else if s < 5400 { format!("{} minutes", s.div_ceil(60)) } else { format!("{} hours", s.div_ceil(3600)) }) }
/// the smallest picture that is still sharp on a tile
fn pic(v: &Value) -> Value {
    let a: Vec<&Value> = v.as_array().into_iter().flatten().filter(|p| p["url"].as_str().is_some_and(|u| u.starts_with("https://"))).collect();
    a.iter().filter(|p| p["width"].as_u64().unwrap_or(300) >= 200).min_by_key(|p| p["width"].as_u64().unwrap_or(300)).or(a.first()).map(|p| p["url"].clone()).unwrap_or(Value::Null)
}
fn thumb(v: &Value) -> Value { v.as_array().and_then(|a| a.iter().filter(|p| p["url"].as_str().is_some_and(|u| u.starts_with("https://"))).min_by_key(|p| p["width"].as_u64().unwrap_or(9999))).map(|p| p["url"].clone()).unwrap_or(Value::Null) }
fn song(t: &Value) -> Option<Value> {
    let uri = t["uri"].as_str()?;
    let names = |v: &Value| v.as_array().into_iter().flatten().filter_map(|a| a["name"].as_str()).collect::<Vec<_>>().join(", ");
    let al = if t["album"].is_object() { &t["album"] } else { &t["show"] };
    Some(json!({ "id": uri, "title": t["name"], "artist": if t["artists"].is_array() { names(&t["artists"]) } else { al["name"].as_str().unwrap_or("").to_string() }, "album": al["name"], "dur": t["duration_ms"].as_f64().unwrap_or(0.0) / 1000.0,
        "pic": pic(&al["images"]), "thumb": thumb(&al["images"]), "year": al["release_date"].as_str().map(|d| d.chars().take(4).collect::<String>()), "link": t["external_urls"]["spotify"], "explicit": t["explicit"], "no": t["track_number"], "off": t["is_playable"] == json!(false) }))
}
fn good_id(s: &str) -> bool { !s.is_empty() && s.len() <= 64 && s.bytes().all(|b| b.is_ascii_alphanumeric()) }
fn good_uri(s: &str) -> bool { let mut p = s.split(':'); p.next() == Some("spotify") && matches!(p.next(), Some("track" | "episode" | "playlist" | "album" | "artist")) && p.next().is_some_and(good_id) && p.next().is_none() }
fn kept(k: &str) -> Option<Value> { CACHE.lock().ok().and_then(|c| c.get(k).cloned()) }
fn keep(k: String, v: &Value) { if let Ok(mut c) = CACHE.lock() { if c.len() > 400 { c.clear(); } c.insert(k, v.clone()); } }

/// your playlists, with Liked Songs first
#[tauri::command]
pub async fn sp_lists(fresh: bool) -> Result<Value, String> {
    if fresh { forget_cache(); } else if let Some(v) = kept("lists") { return Ok(v); }
    let me = cfg()["me"]["id"].as_str().unwrap_or("").to_string();
    let liked = api("GET", "/me/tracks", &[("limit", "1")], None).await?;
    let mut out = vec![json!({ "id": "liked", "name": "Liked Songs", "n": liked["total"], "uri": "", "mine": true })];
    let mut at = 0;
    loop {
        let v = api("GET", "/me/playlists", &[("limit", "50"), ("offset", &at.to_string())], None).await?;
        let a = v["items"].as_array().cloned().unwrap_or_default();
        for p in a.iter().filter(|p| p["id"].is_string()) {
            // the count stands under "items" since 2026, "tracks" before
            let n = if p["items"]["total"].is_number() { &p["items"]["total"] } else { &p["tracks"]["total"] };
            out.push(json!({ "id": p["id"], "name": p["name"], "n": n, "pic": pic(&p["images"]), "uri": p["uri"], "owner": p["owner"]["display_name"], "mine": p["owner"]["id"].as_str() == Some(&me) || p["collaborative"] == json!(true), "snap": p["snapshot_id"], "link": p["external_urls"]["spotify"] }));
        }
        at += 50;
        if v["next"].is_null() || a.is_empty() || at >= 1000 { break; }
    }
    let v = json!(out); keep("lists".into(), &v); Ok(v)
}
/// one part of a playlist (up to 50 songs from `at`)
#[tauri::command]
pub async fn sp_list(id: String, at: u32, snap: Option<String>) -> Result<Value, String> {
    if id != "liked" && !good_id(&id) { return Err("Unknown playlist".into()); }
    let k = format!("{id}|{at}|{}", snap.unwrap_or_default());
    if let Some(v) = kept(&k) { return Ok(v); }
    let path = if id == "liked" { "/me/tracks".to_string() } else { format!("/playlists/{id}/items") };
    let v = api("GET", &path, &[("limit", "50"), ("offset", &at.to_string())], None).await?;
    let items: Vec<Value> = v["items"].as_array().into_iter().flatten().enumerate().filter_map(|(i, x)| { let t = if x["item"].is_object() { &x["item"] } else { &x["track"] }; let mut s = song(t)?; s["at"] = json!(at as usize + i); Some(s) }).collect();
    let r = json!({ "total": v["total"], "items": items, "more": !v["next"].is_null() });
    keep(k, &r); Ok(r)
}
#[tauri::command]
pub async fn sp_search(q: String) -> Result<Value, String> {
    let q: String = q.trim().chars().take(120).collect();
    if q.is_empty() { return Ok(json!([])); }
    let k = format!("?{}", q.to_lowercase());
    if let Some(v) = kept(&k) { return Ok(v); }
    let mut out = vec![];
    // at most 10 in one answer since 2026
    for at in ["0", "10"] {
        let v = api("GET", "/search", &[("q", &q), ("type", "track"), ("limit", "10"), ("offset", at)], None).await?;
        let n = out.len(); out.extend(v["tracks"]["items"].as_array().into_iter().flatten().filter_map(song)); if out.len() - n < 10 { break; }
    }
    let v = json!(out); keep(k, &v); Ok(v)
}
/// plays in the book: a playlist from one of its songs, or these songs
#[tauri::command]
pub async fn sp_play(device: String, context: Option<String>, uris: Option<Vec<String>>, at: Option<String>, ms: Option<u64>) -> Result<(), String> {
    if !device.bytes().all(|b| b.is_ascii_alphanumeric()) || device.is_empty() || device.len() > 80 { return Err("The player isn’t ready yet".into()); }
    let mut b = json!({ "position_ms": ms.unwrap_or(0) });
    if let Some(c) = context.filter(|c| good_uri(c)) { b["context_uri"] = json!(c); if let Some(a) = at.filter(|a| good_uri(a)) { b["offset"] = json!({ "uri": a }); } }
    else {
        let v: Vec<String> = uris.unwrap_or_default().into_iter().filter(|u| good_uri(u)).take(100).collect();
        if v.is_empty() { return Err("Nothing to play".into()); }
        if let Some(a) = at.filter(|a| v.contains(a)) { b["offset"] = json!({ "uri": a }); }
        b["uris"] = json!(v);
    }
    let q = [("device_id", device.as_str())];
    match api("PUT", "/me/player/play", &q, Some(b.clone())).await {
        // the player has only just said hello: Spotify may need a second to know it
        Err(e) if e == "no-device" || e.contains("can’t find") => { tokio::time::sleep(Duration::from_millis(1200)).await; api("PUT", "/me/player/play", &q, Some(b)).await.map(|_| ()).map_err(|e| if e == "no-device" { "Spotify doesn’t see the book’s player yet. Try again in a moment".into() } else { e }) }
        r => r.map(|_| ()),
    }
}
/// shuffle and repeat (off | context | track) of what plays now, or a song that comes next
#[tauri::command]
pub async fn sp_mode(device: String, shuffle: Option<bool>, repeat: Option<String>, queue: Option<String>) -> Result<(), String> {
    if device.is_empty() || device.len() > 80 || !device.bytes().all(|b| b.is_ascii_alphanumeric()) { return Err("The player isn’t ready yet".into()); }
    if let Some(s) = shuffle { api("PUT", "/me/player/shuffle", &[("state", if s { "true" } else { "false" }), ("device_id", &device)], None).await?; }
    if let Some(r) = repeat.filter(|r| ["off", "context", "track"].contains(&r.as_str())) { api("PUT", "/me/player/repeat", &[("state", &r), ("device_id", &device)], None).await?; }
    if let Some(u) = queue.filter(|u| good_uri(u)) { api("POST", "/me/player/queue", &[("uri", &u), ("device_id", &device)], None).await?; }
    Ok(())
}
/// is it in your Liked Songs (set = None), or put it there / take it out
#[tauri::command]
pub async fn sp_like(uri: String, set: Option<bool>) -> Result<bool, String> {
    if !good_uri(&uri) { return Err("Unknown song".into()); }
    match set {
        None => api("GET", "/me/library/contains", &[("uris", &uri)], None).await.map(|v| v[0] == json!(true)),
        Some(on) => { api(if on { "PUT" } else { "DELETE" }, "/me/library", &[("uris", &uri)], None).await?; if let Ok(mut c) = CACHE.lock() { c.retain(|k, _| !k.starts_with("liked|") && k != "lists"); } Ok(on) }
    }
}
/// add a song to one of your own playlists
#[tauri::command]
pub async fn sp_put(list: String, uri: String) -> Result<(), String> {
    if !good_id(&list) || !good_uri(&uri) { return Err("Unknown playlist".into()); }
    api("POST", &format!("/playlists/{list}/items"), &[], Some(json!({ "uris": [uri] }))).await?;
    if let Ok(mut c) = CACHE.lock() { c.retain(|k, _| !k.starts_with(&format!("{list}|")) && k != "lists"); }
    Ok(())
}

/* ---------- the small page Spotify's player lives in ---------- */
const HTML: &str = "<!doctype html><meta charset=utf-8><title>Spotify player</title><script src=\"/p.js\"></script><script src=\"https://sdk.scdn.co/spotify-player.js\"></script>";
const JS: &str = r#"
const say = (t, v) => fetch('/ev', { method: 'POST', body: JSON.stringify({ t, v: v === undefined ? null : v }) }).catch(() => {});
let P = null, vol = 0.8, want = null;
window.TwbP = (what, v) => { if (what === 'vol') vol = v; if (!P) return; ({ toggle: () => P.togglePlay(), play: () => P.resume(), pause: () => P.pause(), next: () => P.nextTrack(), prev: () => P.previousTrack(), seek: () => P.seek(v), vol: () => P.setVolume(v) })[what]?.()?.catch?.(() => {}); };
window.onSpotifyWebPlaybackSDKReady = () => {
  P = new Spotify.Player({ name: 'The Windows Book', volume: vol, enableMediaSession: true, getOAuthToken: (cb) => fetch('/key', { method: 'POST' }).then((r) => r.text()).then((k) => { if (k) cb(k); else say('auth', 'Sign in to Spotify again'); }) });
  P.addListener('ready', (e) => say('ready', e.device_id)); P.addListener('not_ready', () => say('away'));
  P.addListener('initialization_error', (e) => say('bad', e.message)); P.addListener('authentication_error', (e) => say('auth', e.message));
  P.addListener('account_error', (e) => say('free', e.message)); P.addListener('playback_error', (e) => say('err', e.message)); P.addListener('autoplay_failed', () => say('err', 'The player could not start by itself'));
  P.addListener('player_state_changed', (s) => { if (!s) return say('state', null); const t = s.track_window.current_track; if (!t) return;
    say('state', { paused: s.paused, loading: s.loading, pos: s.position, dur: s.duration, shuffle: s.shuffle, repeat: s.repeat_mode, context: s.context && s.context.uri, track: { uri: (t.linked_from && t.linked_from.uri) || t.uri, name: t.name, artists: t.artists.map((a) => a.name), album: t.album.name, pics: t.album.images } }); });
  P.connect().then((ok) => { if (!ok) say('bad', 'Could not connect'); });
};
window.addEventListener('error', (e) => { if (e.target && e.target.tagName === 'SCRIPT') say('bad', 'No connection to Spotify'); }, true);
"#;
pub async fn serve(label: &str, req: tauri::http::Request<Vec<u8>>) -> tauri::http::Response<Vec<u8>> {
    use tauri::http::Response;
    let out = |s: u16, m: &str, b: Vec<u8>| Response::builder().status(s).header("Content-Type", m).header("Cache-Control", "no-store").header("X-Content-Type-Options", "nosniff")
        .header("Content-Security-Policy", "default-src 'none'; script-src 'self' https://sdk.scdn.co; frame-src https://sdk.scdn.co; connect-src 'self' https://*.spotify.com wss://*.spotify.com https://*.scdn.co; style-src 'unsafe-inline'; media-src blob: https:; base-uri 'none'; form-action 'none'").body(b).unwrap();
    if label != PLAYER { return out(404, "text/plain", vec![]); }
    // what the page asks for itself comes with its own address; a frame from somewhere else has another one
    let own = req.headers().get("origin").and_then(|o| o.to_str().ok()).is_some_and(|o| o == "http://twbspotify.localhost" || o == "https://twbspotify.localhost");
    match (req.method().as_str(), req.uri().path()) {
        ("GET", "/") => out(200, "text/html; charset=utf-8", HTML.into()),
        ("GET", "/p.js") => out(200, "text/javascript; charset=utf-8", JS.into()),
        ("POST", "/key") if own => out(200, "text/plain", key(false).await.unwrap_or_default().into_bytes()),
        ("POST", "/ev") if own => { if req.body().len() < 100_000 { if let Ok(v) = serde_json::from_slice::<Value>(req.body()) { util::emit("sp:ev", v); } } out(200, "text/plain", vec![]) }
        _ => out(404, "text/plain", vec![]),
    }
}
/// starts the player (no window: it only makes sound), or closes it
#[tauri::command]
pub async fn sp_page(app: AppHandle, on: bool) -> Result<(), String> {
    let old = app.get_webview(PLAYER);
    if !on { if let Some(v) = old { let _ = v.close(); } return Ok(()); }
    if old.is_some() { return Ok(()); }
    let main = app.get_window("main").ok_or("No book window")?;
    let u: url::Url = "http://twbspotify.localhost/".parse().unwrap();
    let b = tauri::webview::WebviewBuilder::new(PLAYER, tauri::WebviewUrl::CustomProtocol(u))
        .data_directory(dirs::data_local_dir().unwrap_or_else(util::data_dir).join("the-windows-book").join("spotify-player"))
        .on_navigation(|u| u.host_str() == Some("twbspotify.localhost") || (u.scheme() == "https" && u.host_str() == Some("sdk.scdn.co")) || u.as_str() == "about:blank")
        .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
        .on_download(|_, _| false);
    let v = main.add_child(b, tauri::PhysicalPosition::new(-60, -60), tauri::PhysicalSize::new(40, 40)).map_err(|e| e.to_string())?;
    let _ = v.set_auto_resize(false);
    Ok(())
}
#[tauri::command]
pub fn sp_do(app: AppHandle, what: String, v: Option<f64>) -> Result<(), String> {
    if !["toggle", "play", "pause", "next", "prev", "seek", "vol"].contains(&what.as_str()) { return Err("Unknown".into()); }
    let p = app.get_webview(PLAYER).ok_or("The player isn’t running")?;
    p.eval(format!("TwbP('{what}', {})", v.filter(|x| x.is_finite()).unwrap_or(0.0))).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn the_answer_of_the_browser() {
        assert_eq!(answer("GET /callback?code=abc&state=S HTTP/1.1\r\n", "S"), Some(Ok("abc".into())));
        assert!(answer("GET /callback?code=abc&state=other HTTP/1.1\r\n", "S").is_none(), "someone else's answer is not ours");
        assert!(answer("GET /favicon.ico HTTP/1.1\r\n", "S").is_none());
        assert!(matches!(answer("GET /callback?error=access_denied&state=S HTTP/1.1\r\n", "S"), Some(Err(_))));
        // the example of RFC 7636
        assert_eq!(challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
        assert!(random(48).len() == 64 && random(48) != random(48));
    }
    #[test]
    fn only_real_names() {
        assert!(good_uri("spotify:track:4uLU6hMCjMI75M1A2tKUQC") && !good_uri("spotify:track:../me") && !good_uri("spotify:user:x") && !good_uri("spotify:track:a:b"));
        assert!(client_ok("0123456789abcdef0123456789abcdef") && !client_ok("0123"));
        assert!(spotify_link("https://open.spotify.com/track/4uLU6?si=1").is_some() && spotify_link("https://open.spotify.com.evil.example/").is_none() && spotify_link("https://open.spotify.com/@x").is_none());
    }
    #[test]
    fn songs_old_and_new() {
        let t = json!({ "uri": "spotify:track:a", "name": "N", "duration_ms": 61000, "artists": [{ "name": "A" }, { "name": "B" }], "album": { "name": "L", "release_date": "1999-01-02", "images": [{ "url": "https://i/640", "width": 640 }, { "url": "https://i/300", "width": 300 }, { "url": "https://i/64", "width": 64 }] } });
        let s = song(&t).unwrap();
        assert_eq!((s["artist"].as_str(), s["dur"].as_f64(), s["pic"].as_str(), s["thumb"].as_str(), s["year"].as_str()), (Some("A, B"), Some(61.0), Some("https://i/300"), Some("https://i/64"), Some("1999")));
        assert!(song(&Value::Null).is_none());
    }
}
