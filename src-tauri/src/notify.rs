//! Notifications. (Rust port of notify.js)
//!
//! MESSAGES: Windows keeps every app notification (Discord, Messenger, TeamSpeak…) in its
//! notification centre database (%LOCALAPPDATA%\Microsoft\Windows\Notifications\wpndatabase.db).
//! The book copies it (only when it changed) and reads new toasts with Windows' own SQLite
//! (winsqlite3.dll, loaded from System32 only). Read-only: nothing in Windows is changed.
//! It also lists every app Windows lets send notifications and notices new ones.
//!
//! UPDATES: Steam news for the games in Gaming, GitHub releases, and any https RSS/Atom feed.
//! Also notices when Steam updated a game on this PC, and compares app versions with what is installed.
//! ON YOUR PC: every 30 min the installed-apps list (registry + Store) is compared with the last one.
//! winget, built into Windows 11, says which installed apps have a newer version.

use crate::util::{self, cut};
use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{json, Map, Value};
use std::collections::HashSet;
use std::ffi::c_void;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

const DEFAULT_SOURCES: &[(&str, &str, &str, &str)] = &[
    ("github", "OBS Studio", "obsproject/obs-studio", "OBS Studio"),
    ("github", "VSCodium", "VSCodium/vscodium", "VSCodium"),
    ("github", "Neovim", "neovim/neovim", "Neovim"),
    ("github", "Flameshot", "flameshot-org/flameshot", "Flameshot"),
    ("github", "Greenshot", "greenshot/greenshot", "Greenshot"),
    ("github", "Ventoy", "ventoy/Ventoy", "Ventoy"),
    ("github", "Rufus", "pbatard/rufus", "Rufus"),
    ("github", "Jellyfin", "jellyfin/jellyfin", "Jellyfin Server"),
    ("github", "Logseq", "logseq/logseq", "Logseq"),
    ("github", "Obsidian", "obsidianmd/obsidian-releases", "Obsidian"),
    ("github", "AdGuard Home", "AdguardTeam/AdGuardHome", "AdGuard Home"),
    ("github", "SwarmUI", "mcmonkeyprojects/SwarmUI", ""),
    ("github", "ComfyUI", "comfyanonymous/ComfyUI", "ComfyUI"),
    ("github", "Ollama", "ollama/ollama", "Ollama"),
    ("github", "Vortex", "Nexus-Mods/Vortex", "Vortex"),
    ("github", "RustDesk", "rustdesk/rustdesk", "RustDesk"),
    ("github", "PCSX2", "PCSX2/pcsx2", "PCSX2"),
    ("github", "xemu", "xemu-project/xemu", "xemu"),
    ("github", "Audacity", "audacity/audacity", "Audacity"),
    ("github", "Safing Portmaster", "safing/portmaster", "Portmaster"),
    ("github", "Kodi", "xbmc/xbmc", "Kodi"),
];
fn default_sources() -> Value {
    Value::Array(DEFAULT_SOURCES.iter().map(|(t, n, r, m)| json!({ "id": format!("{t}:{}", r.to_lowercase()), "type": t, "name": n, "ref": r, "match": m, "on": true })).collect())
}
fn is_default(id: &str) -> bool {
    DEFAULT_SOURCES.iter().any(|(t, _, r, _)| format!("{t}:{}", r.to_lowercase()) == id)
}

/* ---------- saved state (notify.json, same format as before) ---------- */
static STORE: Lazy<Mutex<Value>> = Lazy::new(|| {
    let mut s = json!({ "msgs": [], "updates": [], "lastMsgId": 0, "sources": null, "seen": {}, "steamBuilds": {}, "lastCheck": 0,
        "programs": {}, "programsReady": false, "notifApps": {}, "notifAppsReady": false, "availSeen": [],
        "pc": { "lastScan": 0, "available": [], "winget": "", "wingetMsg": "", "wingetAt": 0 } });
    let pc0 = s["pc"].clone();
    if let Some(Value::Object(m)) = std::fs::read_to_string(util::data_file("notify.json")).ok().and_then(|x| serde_json::from_str(&x).ok()) {
        for (k, v) in m { s[k] = v; }
    }
    let mut pc = pc0;
    if let Some(o) = s["pc"].as_object() { for (k, v) in o { pc[k] = v.clone(); } }
    s["pc"] = pc;
    for k in ["programs", "notifApps", "seen", "steamBuilds", "auto", "autoFail", "autoDone"] { if !s[k].is_object() { s[k] = json!({}); } }
    for k in ["msgs", "updates", "availSeen"] { if !s[k].is_array() { s[k] = json!([]); } }
    if !s["sources"].is_array() { s["sources"] = default_sources(); }
    Mutex::new(s)
});
static STATUS: Lazy<Mutex<Value>> = Lazy::new(|| Mutex::new(json!({ "listener": "starting", "msg": "", "checking": false })));
fn save(s: &Value) {
    let _ = util::write_atomic(&util::data_file("notify.json"), s.to_string().as_bytes());
}
fn set_status(p: Value) {
    let st = {
        let Ok(mut st) = STATUS.lock() else { return };
        if let Some(o) = p.as_object() { for (k, v) in o { st[k] = v.clone(); } }
        st.clone()
    };
    util::emit("notify:status", st);
}
fn arr(v: &Value) -> Vec<Value> {
    v.as_array().cloned().unwrap_or_default()
}
fn st(v: &Value, k: &str) -> String {
    v.get(k).and_then(Value::as_str).unwrap_or("").to_string()
}
fn valid_id(x: &str) -> bool {
    static RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"^[\w:./-]{1,120}$").unwrap());
    RE.is_match(x)
}
fn safe_url(u: &str) -> String {
    util::https(u).unwrap_or_default()
}

/* =======================================================
   MESSAGES — Windows' own SQLite, straight from Rust
   ======================================================= */
type FOpen = unsafe extern "system" fn(*const u8, *mut *mut c_void, i32, *const u8) -> i32;
type FPrepare = unsafe extern "system" fn(*mut c_void, *const u8, i32, *mut *mut c_void, *mut *const u8) -> i32;
type FStep = unsafe extern "system" fn(*mut c_void) -> i32;
type FInt64 = unsafe extern "system" fn(*mut c_void, i32) -> i64;
type FBlob = unsafe extern "system" fn(*mut c_void, i32) -> *const u8;
type FBytes = unsafe extern "system" fn(*mut c_void, i32) -> i32;
type FClose = unsafe extern "system" fn(*mut c_void) -> i32;
struct Sqlite { open: FOpen, prepare: FPrepare, step: FStep, int64: FInt64, blob: FBlob, bytes: FBytes, finalize: FClose, close: FClose }
unsafe impl Send for Sqlite {}
unsafe impl Sync for Sqlite {}
static SQLITE: Lazy<Option<Sqlite>> = Lazy::new(|| unsafe {
    use windows::core::{s, w};
    use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryExW, LOAD_LIBRARY_SEARCH_SYSTEM32};
    // System32 only: a planted winsqlite3.dll next to the app is never loaded
    let h = LoadLibraryExW(w!("winsqlite3.dll"), None, LOAD_LIBRARY_SEARCH_SYSTEM32).ok()?;
    macro_rules! f { ($n:expr) => { std::mem::transmute(GetProcAddress(h, $n)?) } }
    Some(Sqlite { open: f!(s!("sqlite3_open_v2")), prepare: f!(s!("sqlite3_prepare_v2")), step: f!(s!("sqlite3_step")), int64: f!(s!("sqlite3_column_int64")),
        blob: f!(s!("sqlite3_column_blob")), bytes: f!(s!("sqlite3_column_bytes")), finalize: f!(s!("sqlite3_finalize")), close: f!(s!("sqlite3_close")) })
});
enum Col { I, T }
/// run one SELECT on a database file, read-only
fn query(file: &std::path::Path, sql: &str, cols: &[Col]) -> Result<Vec<Vec<Value>>, String> {
    let q = SQLITE.as_ref().ok_or("Windows' SQLite (winsqlite3.dll) was not found")?;
    let mut out = vec![];
    let fname = format!("{}\0", file.display());
    let sqlz = format!("{sql}\0");
    unsafe {
        let mut db: *mut c_void = std::ptr::null_mut();
        if (q.open)(fname.as_ptr(), &mut db, 1 /* READONLY */, std::ptr::null()) != 0 {
            if !db.is_null() { (q.close)(db); }
            return Err("Cannot open the notification database".into());
        }
        let mut stmt: *mut c_void = std::ptr::null_mut();
        if (q.prepare)(db, sqlz.as_ptr(), -1, &mut stmt, std::ptr::null_mut()) != 0 {
            (q.close)(db);
            return Err("Could not read notifications".into());
        }
        while (q.step)(stmt) == 100 && out.len() < 5000 {
            let row = cols.iter().enumerate().map(|(i, c)| match c {
                Col::I => json!((q.int64)(stmt, i as i32)),
                Col::T => {
                    let n = (q.bytes)(stmt, i as i32);
                    let p = (q.blob)(stmt, i as i32);
                    if p.is_null() || n <= 0 { json!("") } else { json!(String::from_utf8_lossy(std::slice::from_raw_parts(p, n as usize))) }
                }
            }).collect();
            out.push(row);
        }
        (q.finalize)(stmt);
        (q.close)(db);
    }
    Ok(out)
}

fn xml_text(s: &str) -> String {
    s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&#39;", "'").replace("&amp;", "&")
}
/// (texts inside <binding>, the toast's launch value)
fn parse_toast(xml: &str) -> (Vec<String>, String) {
    static BIND: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?s)<binding\b.*?</binding>").unwrap());
    static TEXT: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?s)<text\b[^>]*?(?:/>|>(.*?)</text>)").unwrap());
    static LAUNCH: Lazy<Regex> = Lazy::new(|| Regex::new(r#"<toast\b[^>]*?\blaunch\s*=\s*"([^"]*)""#).unwrap());
    let texts = BIND.find_iter(xml).flat_map(|b| TEXT.captures_iter(b.as_str()).map(|c| xml_text(c.get(1).map(|m| m.as_str()).unwrap_or("").trim())).collect::<Vec<_>>()).collect();
    let launch = LAUNCH.captures(xml).map(|c| xml_text(&c[1])).unwrap_or_default();
    (texts, launch)
}
const FT_EPOCH: i64 = 116_444_736_000_000_000;
fn filetime_ms(t: i64) -> f64 {
    if t > FT_EPOCH { ((t - FT_EPOCH) / 10_000) as f64 } else { util::now_ms() as f64 }
}

fn apps_list(s: &Value) -> Value {
    Value::Array(s["notifApps"].as_object().map(|m| m.iter().map(|(id, a)| json!({ "id": id, "name": a["name"], "first": a["first"], "base": a["base"].as_bool() == Some(true) })).collect()).unwrap_or_default())
}
/// Start-menu names for app ids (Get-StartApps), only asked when the list of apps changes
fn start_app_names() -> Map<String, Value> {
    let script = "$n=@{}; try { Get-StartApps | ForEach-Object { $n[([string]$_.AppID).ToLower()] = [string]$_.Name } } catch {}\n$n | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'";
    tauri::async_runtime::block_on(crate::ps::run_ps(script, false)).ok().and_then(|v| v.as_object().cloned()).unwrap_or_default()
}
fn got_apps(ids: Vec<String>) {
    let names = start_app_names();
    let now = util::now_ms();
    let Ok(mut s) = STORE.lock() else { return };
    let base = s["notifAppsReady"].as_bool() != Some(true);
    let mut next = Map::new();
    for id in ids.into_iter().take(1000) {
        let id: String = id.trim().chars().take(200).collect();
        if id.is_empty() { continue; }
        let old = s["notifApps"].get(&id).cloned();
        let nm: String = names.get(&id.to_lowercase()).and_then(Value::as_str).unwrap_or("").trim().chars().take(100).collect();
        next.insert(id, json!({
            "name": if !nm.is_empty() { nm } else { old.as_ref().map(|o| st(o, "name")).unwrap_or_default() },
            "first": old.as_ref().map(|o| o["first"].clone()).unwrap_or(json!(now)),
            "base": old.as_ref().map(|o| o["base"].as_bool() == Some(true)).unwrap_or(base),
        }));
    }
    s["notifApps"] = Value::Object(next);
    s["notifAppsReady"] = json!(true);
    save(&s);
    util::emit("notify:apps", apps_list(&s));
}

fn file_sig(p: &std::path::Path) -> String {
    std::fs::metadata(p).map(|m| format!("{}:{:?}", m.len(), m.modified().ok())).unwrap_or_default()
}
fn reader_loop() {
    let src = PathBuf::from(std::env::var("LOCALAPPDATA").unwrap_or_default()).join(r"Microsoft\Windows\Notifications\wpndatabase.db");
    let cache = util::data_dir().join("wpn-cache"); // the book's own folder, not a shared temp path
    let _ = std::fs::create_dir_all(&cache);
    let copy = cache.join("wpn.db");
    let (mut last_sig, mut app_sig) = (String::new(), String::new());
    set_status(json!({ "listener": "running", "msg": "" }));
    loop {
        let r: Result<(), String> = (|| {
            if !src.is_file() { return Err("Windows notification database not found".into()); }
            let sig = ["", "-wal", "-shm"].iter().map(|e| file_sig(&PathBuf::from(format!("{}{e}", src.display())))).collect::<Vec<_>>().join("|");
            if sig == last_sig { return Ok(()); } // nothing new: no copy, no read
            for e in ["", "-wal", "-shm"] {
                let (from, to) = (PathBuf::from(format!("{}{e}", src.display())), PathBuf::from(format!("{}{e}", copy.display())));
                if from.is_file() { std::fs::copy(&from, &to).map_err(|_| "Could not copy the notification database")?; } else { let _ = std::fs::remove_file(&to); }
            }
            last_sig = sig;
            let after = STORE.lock().map(|s| s["lastMsgId"].as_i64().unwrap_or(0)).unwrap_or(0);
            let rows = query(&copy, &format!("SELECT n.Id, n.ArrivalTime, n.Payload, h.PrimaryId FROM Notification n JOIN NotificationHandler h ON n.HandlerId = h.RecordId WHERE n.Type = 'toast' AND n.Id > {after} ORDER BY n.Id"), &[Col::I, Col::I, Col::T, Col::T])?;
            if !rows.is_empty() {
                let mut s = STORE.lock().map_err(|_| "busy")?;
                let first = s["lastMsgId"].as_i64().unwrap_or(0) == 0; // the very first read imports history quietly
                let mut msgs = arr(&s["msgs"]);
                let mut fresh = vec![];
                for r in rows {
                    let id = r[0].as_i64().unwrap_or(0);
                    s["lastMsgId"] = json!(id.max(s["lastMsgId"].as_i64().unwrap_or(0)));
                    let (texts, _launch) = parse_toast(r[2].as_str().unwrap_or(""));
                    let app_id: String = r[3].as_str().unwrap_or("").chars().take(200).collect();
                    let known = st(&s["notifApps"][&app_id], "name");
                    let item = json!({ "kind": "msg", "id": format!("m{id}"), "t": filetime_ms(r[1].as_i64().unwrap_or(0)), "appId": app_id, "appName": known,
                        "title": texts.first().map(|t| t.chars().take(300).collect::<String>()).unwrap_or_default(),
                        "body": texts.iter().skip(1).cloned().collect::<Vec<_>>().join("\n").chars().take(2000).collect::<String>(), "old": first });
                    msgs.insert(0, item.clone());
                    if !first { fresh.push(item); }
                }
                msgs.truncate(400);
                s["msgs"] = json!(msgs);
                save(&s);
                drop(s);
                for f in fresh { util::emit("notify:new", f); }
            }
            let mut h: Vec<String> = query(&copy, "SELECT PrimaryId FROM NotificationHandler", &[Col::T]).unwrap_or_default().into_iter().filter_map(|r| r[0].as_str().map(String::from)).filter(|x| !x.is_empty()).collect();
            h.sort(); h.dedup();
            let sig = h.join("|");
            if sig != app_sig { app_sig = sig; got_apps(h); }
            Ok(())
        })();
        let ok = r.is_ok();
        let cur = STATUS.lock().map(|s| st(&s, "listener")).unwrap_or_default();
        match r {
            Err(m) => set_status(json!({ "listener": "error", "msg": m })),
            Ok(()) if cur != "running" => set_status(json!({ "listener": "running", "msg": "" })),
            _ => {}
        }
        // a cheap "did it change?" look every 10 s (the old version copied the database every 60 s)
        std::thread::sleep(Duration::from_secs(if ok { 10 } else { 30 }));
    }
}

/* =======================================================
   ON YOUR PC — installed apps and their updates
   ======================================================= */
static REJECT_NAME: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(Security )?Update for|\(KB\d+\)").unwrap());
/// a game installed by a game launcher (Steam, GOG, Battle.net, EA, Ubisoft, Riot, Legacy Games…): those
/// belong in Gaming › Updates, not with the apps
pub fn is_game_entry(name: &str, publisher: &str, uninstall: &str, loc: &str) -> bool {
    let (u, l, p, n) = (uninstall.to_lowercase(), loc.to_lowercase().replace('/', "\\"), publisher.to_lowercase(), name.to_lowercase());
    let launcher = ["steam", "gog galaxy", "battle.net", "ea app", "ubisoft connect", "epic games launcher", "riot client", "legacy games launcher"].iter().any(|x| n == *x || n.starts_with(&format!("{x} ")));
    if launcher { return false; }
    u.contains("steam://uninstall") || u.contains("uplay://uninstall") || u.contains("riotclientservices") || u.contains("\\__installer\\")
        || (u.contains("battle.net") && u.contains("--uid=") && !u.contains("--uid=battle.net"))
        || p == "gog.com" || p.contains("legacy games")
        || ["\\steamapps\\common\\", "\\epic games\\", "\\gog games\\", "\\gog galaxy\\games\\", "\\riot games\\", "\\ubisoft game launcher\\games\\", "\\ea games\\"].iter().any(|x| l.contains(x))
}
fn registry_programs() -> Vec<Value> {
    use winreg::enums::*;
    use winreg::RegKey;
    let mut out = vec![];
    let spots = [(HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
        (HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Uninstall")];
    for (hive, path) in spots {
        let Ok(k) = RegKey::predef(hive).open_subkey_with_flags(path, KEY_READ) else { continue };
        for name in k.enum_keys().flatten() {
            let Ok(sk) = k.open_subkey_with_flags(&name, KEY_READ) else { continue };
            let s = |n: &str| sk.get_value::<String, _>(n).unwrap_or_default();
            let dn = s("DisplayName");
            if dn.is_empty() || sk.get_value::<u32, _>("SystemComponent").ok() == Some(1) || !s("ParentKeyName").is_empty() { continue; }
            let rt = s("ReleaseType");
            if rt.contains("Update") || rt.contains("Hotfix") || REJECT_NAME.is_match(&dn) { continue; }
            out.push(json!({ "n": dn, "v": s("DisplayVersion"), "p": s("Publisher"), "s": "w", "g": is_game_entry(&dn, &s("Publisher"), &s("UninstallString"), &s("InstallLocation")) }));
        }
    }
    out
}
const STORE_APPS_PS: &str = r"$start = @{}
try { Get-StartApps | Where-Object { ([string]$_.AppID).Contains('!') } | ForEach-Object { $start[([string]$_.AppID).Split('!')[0].ToLower()] = [string]$_.Name } } catch {}
$st = @()
try { $st = @(Get-AppxPackage -PackageTypeFilter Main -ErrorAction Stop | Where-Object { $_.SignatureKind -eq 'Store' -and -not $_.IsFramework } |
  ForEach-Object { $nm = $start[([string]$_.PackageFamilyName).ToLower()]; if ($nm) { [pscustomobject]@{ n = $nm; v = [string]$_.Version; p = ''; s = 's' } } }) } catch {}
ConvertTo-Json -InputObject @{ apps = $st } -Compress -Depth 3 | Out-File -Encoding utf8 '__OUT__'";
async fn scan_list() -> Option<Vec<Value>> {
    let mut list = tauri::async_runtime::spawn_blocking(registry_programs).await.ok()?;
    if let Ok(v) = crate::ps::run_ps(STORE_APPS_PS, false).await {
        match &v["apps"] { Value::Array(a) => list.extend(a.iter().cloned()), o @ Value::Object(_) => list.push(o.clone()), _ => {} }
    }
    Some(list)
}

/// "Mozilla Firefox (x64 en-US)", "7-Zip 24.08 (x64)" -> "mozilla firefox", "7-zip"
pub fn pkey(n: &str) -> String {
    static PAR: Lazy<Regex> = Lazy::new(|| Regex::new(r"\([^)]*\)").unwrap());
    static VER: Lazy<Regex> = Lazy::new(|| Regex::new(r"(^|\s)v?\d+(\.\d+)+[\w.-]*").unwrap());
    static WS: Lazy<Regex> = Lazy::new(|| Regex::new(r"\s+").unwrap());
    let l = n.to_lowercase();
    let a = PAR.replace_all(&l, " ");
    let b = VER.replace_all(&a, " ");
    WS.replace_all(&b, " ").trim().to_string()
}
/// loose version compare: the numbers in each string, left to right
pub fn cmp_ver(a: &str, b: &str) -> i64 {
    let nums = |s: &str| s.split(|c: char| !c.is_ascii_digit()).filter(|x| !x.is_empty()).map(|x| x.parse::<i64>().unwrap_or(i64::MAX)).collect::<Vec<_>>();
    let (x, y) = (nums(a), nums(b));
    for i in 0..x.len().max(y.len()) {
        let d = x.get(i).copied().unwrap_or(0).saturating_sub(y.get(i).copied().unwrap_or(0));
        if d != 0 { return d; }
    }
    0
}
/// compare a new scan with what we had. Apps must be missing twice before they count as removed.
pub fn diff_programs(prev: &Map<String, Value>, list: &[Value], now: f64) -> (Map<String, Value>, Vec<Value>) {
    let mut next = Map::new();
    let mut events = vec![];
    for a in list {
        let n: String = cut(&a["n"], 150).trim().to_string();
        if n.is_empty() { continue; }
        let k = pkey(&n);
        let key = if k.is_empty() { n.to_lowercase() } else { k };
        let ver = cut(&a["v"], 60).trim().to_string();
        if let Some(x) = next.get(&key) { if cmp_ver(&st(x, "v"), &ver) >= 0 { continue; } }
        next.insert(key.clone(), json!({ "n": n, "v": ver, "p": cut(&a["p"], 100).trim(), "s": if st(a, "s") == "s" { "s" } else { "w" }, "g": a["g"].as_bool() == Some(true),
            "first": prev.get(&key).map(|p| p["first"].clone()).unwrap_or(json!(now)) }));
    }
    for (key, a) in &next {
        let mut e = a.clone();
        e["key"] = json!(key);
        match prev.get(key) {
            None => { e["kind"] = json!("new"); events.push(e); }
            Some(old) if old["miss"].as_bool() == Some(true) && st(old, "v") == st(a, "v") => {}
            Some(old) if !st(a, "v").is_empty() && !st(old, "v").is_empty() && st(a, "v") != st(old, "v") => { e["kind"] = json!("upd"); e["from"] = old["v"].clone(); events.push(e); }
            _ => {}
        }
    }
    for (key, old) in prev {
        if next.contains_key(key) { continue; }
        if old["miss"].as_bool() == Some(true) { let mut e = old.clone(); e["kind"] = json!("gone"); e["key"] = json!(key); events.push(e); }
        else { let mut o = old.clone(); o["miss"] = json!(true); next.insert(key.clone(), o); }
    }
    (next, events)
}

/// the app the book is updating by itself right now (so the scan can say so)
static AUTO_NOW: Mutex<String> = Mutex::new(String::new());
fn same_app(a: &str, b: &str) -> bool {
    let a = a.trim_end_matches('…');
    !a.is_empty() && (pkey(a) == pkey(b) || b.to_lowercase().starts_with(&a.to_lowercase()))
}
static SCAN: Lazy<tokio::sync::Mutex<()>> = Lazy::new(|| tokio::sync::Mutex::new(()));
async fn scan_programs() {
    let _g = SCAN.lock().await; // a second caller waits for the running scan
    let Some(list) = scan_list().await else { return };
    if list.is_empty() { return; }
    let now = util::now_ms() as f64;
    let Ok(mut s) = STORE.lock() else { return };
    let prev = s["programs"].as_object().cloned().unwrap_or_default();
    let (next, events) = diff_programs(&prev, &list, now);
    let quiet = s["programsReady"].as_bool() != Some(true); // the first scan is the starting point
    let found: Vec<Value> = if quiet { vec![] } else { events.iter().map(|e| {
        let (kind, n, v) = (st(e, "kind"), st(e, "n"), st(e, "v"));
        json!({ "kind": "update", "id": format!("pc-{kind}:{}:{v}:{now}", st(e, "key")).chars().take(300).collect::<String>(), "sourceId": "pc", "source": n.chars().take(100).collect::<String>(),
            "patch": true, "t": now, "type": format!("pc-{kind}"), "game": e["g"].as_bool() == Some(true),
            "auto": kind == "upd" && AUTO_NOW.lock().is_ok_and(|a| same_app(&a, &n)),
            "title": match kind.as_str() { "new" => format!("{n} was installed"), "upd" => format!("{n} was updated"), _ => format!("{n} was removed") },
            "installed": if kind == "gone" { String::new() } else { v.chars().take(60).collect() }, "from": if kind == "upd" { st(e, "from") } else { String::new() },
            "text": match kind.as_str() { "new" => if !st(e, "p").is_empty() { format!("From {}", st(e, "p")) } else if st(e, "s") == "s" { "From Microsoft Store".into() } else { String::new() }, "gone" => "No longer on this PC".into(), _ => String::new() } })
    }).collect() };
    // apps winget said were behind but are now up to date drop off the list
    let avail: Vec<Value> = arr(&s["pc"]["available"]).into_iter().filter(|a| {
        let nm = st(a, "name").trim_end_matches('…').to_lowercase();
        match next.values().find(|x| st(x, "n").to_lowercase().starts_with(&nm)) { Some(p) if !st(p, "v").is_empty() => cmp_ver(&st(p, "v"), &st(a, "avail")) < 0, _ => true }
    }).collect();
    s["programs"] = Value::Object(next);
    s["programsReady"] = json!(true);
    s["pc"]["lastScan"] = json!(now);
    s["pc"]["available"] = json!(avail);
    add_updates(&mut s, found);
    save(&s);
    util::emit("notify:pc", pc_state(&s));
}

/* ---- winget ---- */
fn winget_exe() -> PathBuf {
    let p = PathBuf::from(std::env::var("LOCALAPPDATA").unwrap_or_default()).join(r"Microsoft\WindowsApps\winget.exe");
    if p.is_file() { p } else { PathBuf::from("winget.exe") }
}
/// header, a line of dashes, then rows. Column starts come from the header, so any language works.
pub fn parse_winget(text: &str) -> Vec<Value> { winget_rows(text, false) }
/// all: also the rows without a newer version (from "winget list")
fn winget_rows(text: &str, all: bool) -> Vec<Value> {
    static DASH: Lazy<Regex> = Lazy::new(|| Regex::new(r"^-{10,}\s*$").unwrap());
    static LEAD: Lazy<Regex> = Lazy::new(|| Regex::new(r"^[\s\-\\|/]+").unwrap());
    static ID: Lazy<Regex> = Lazy::new(|| Regex::new(r"^[\w.+-]{1,128}$").unwrap());
    static AV: Lazy<Regex> = Lazy::new(|| Regex::new(r"^[\w.+-]{1,64}$").unwrap());
    let lines: Vec<String> = text.split('\n').map(|l| { let l = l.trim_end_matches('\r'); l.rsplit('\r').next().unwrap_or(l).to_string() }).collect();
    let Some(i) = lines.iter().position(|l| DASH.is_match(l)) else { return vec![] };
    if i < 1 { return vec![]; }
    // the spinner may sit in front of the header: blank it out
    let mut head: Vec<char> = lines[i - 1].chars().collect();
    if let Some(m) = LEAD.find(&lines[i - 1]) {
        let n = lines[i - 1][..m.end()].chars().count();
        if head.len() > n + 1 && !head[n].is_whitespace() && !head[n + 1].is_whitespace() { for c in head.iter_mut().take(n) { *c = ' '; } }
    }
    let starts: Vec<usize> = (0..head.len()).filter(|&j| head[j] != ' ' && (j == 0 || head[j - 1] == ' ')).collect();
    if starts.len() < 4 { return vec![]; }
    let mut out = vec![];
    for l in &lines[i + 1..] {
        let c: Vec<char> = l.chars().collect();
        if l.trim().is_empty() || c.len() < starts[if all { 2 } else { 3 }] { break; }
        let col = |ix: usize| -> String { let a = starts[ix].min(c.len()); let b = starts.get(ix + 1).copied().unwrap_or(c.len()).min(c.len()); c[a..b].iter().collect::<String>().trim().to_string() };
        let (name, id, have, avail) = (col(0), col(1), col(2), col(3));
        if !ID.is_match(&id) || !(AV.is_match(&avail) || all && avail.is_empty()) || name.is_empty() { continue; }
        out.push(json!({ "name": name.chars().take(120).collect::<String>(), "id": id, "have": have.chars().take(64).collect::<String>(), "avail": avail }));
        if out.len() >= 300 { break; }
    }
    out
}
/// (ran at all, ok exit, stdout, stderr)
pub async fn winget_run(args: &[&str], secs: u64) -> (bool, bool, String, String) {
    let mut c = util::hidden_cmd(&winget_exe().display().to_string());
    c.args(args).kill_on_drop(true);
    match tokio::time::timeout(Duration::from_secs(secs), c.output()).await {
        Ok(Ok(o)) => (true, o.status.success(), String::from_utf8_lossy(&o.stdout).to_string(), String::from_utf8_lossy(&o.stderr).to_string()),
        Ok(Err(e)) => (e.kind() != std::io::ErrorKind::NotFound, false, String::new(), e.to_string()),
        Err(_) => (true, false, String::new(), "timed out".into()),
    }
}
async fn winget_check() {
    let ((ran, ok, out, err), (_, _, have, _)) = tokio::join!(winget_run(&["upgrade", "--accept-source-agreements", "--disable-interactivity"], 180),
        winget_run(&["list", "--source", "winget", "--accept-source-agreements", "--disable-interactivity"], 180));
    let Ok(mut s) = STORE.lock() else { return };
    if !ran {
        s["pc"]["winget"] = json!("missing"); s["pc"]["wingetMsg"] = json!("");
        util::emit("notify:pc", pc_state(&s));
        return;
    }
    let list = parse_winget(&out);
    // every app winget can keep up to date: the switches in Updates
    let mut apps = winget_rows(&have, true);
    if !apps.is_empty() { apps.sort_by_key(|a| st(a, "name").to_lowercase()); s["pc"]["apps"] = json!(apps); }
    static NONE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)no (installed package|available upgrade)|ingen").unwrap());
    if list.is_empty() && !ok && !out.contains("----------") && !NONE.is_match(&out) {
        let msg = format!("{out} {err}");
        s["pc"]["winget"] = json!("error");
        s["pc"]["wingetMsg"] = json!(msg.trim().lines().last().unwrap_or("").chars().take(160).collect::<String>());
        util::emit("notify:pc", pc_state(&s));
        return;
    }
    let quiet = s["pc"]["wingetAt"].as_f64().unwrap_or(0.0) == 0.0;
    let now = util::now_ms() as f64;
    s["pc"]["winget"] = json!("ok"); s["pc"]["wingetMsg"] = json!(""); s["pc"]["wingetAt"] = json!(now);
    s["pc"]["available"] = json!(list);
    let mut seen: Vec<String> = arr(&s["availSeen"]).iter().filter_map(|x| x.as_str().map(String::from)).collect();
    let mut found = vec![];
    for a in &list {
        let k = format!("{}@{}", st(a, "id"), st(a, "avail"));
        if seen.contains(&k) { continue; }
        seen.push(k.clone());
        let nm = st(a, "name").trim_end_matches('…').to_string();
        found.push(json!({ "kind": "update", "id": format!("pc-avail:{k}").chars().take(300).collect::<String>(), "sourceId": "pc", "source": nm, "type": "pc-avail", "wid": a["id"], "patch": true, "t": now,
            "title": format!("New version of {nm}"), "installed": if st(a, "have") == "Unknown" { String::new() } else { st(a, "have") }, "version": a["avail"], "behind": true, "text": "", "old": quiet }));
    }
    let skip = seen.len().saturating_sub(600);
    s["availSeen"] = json!(seen[skip..]);
    add_updates(&mut s, found);
    save(&s);
    util::emit("notify:pc", pc_state(&s));
}
static UPGRADING: Lazy<Mutex<HashSet<String>>> = Lazy::new(|| Mutex::new(HashSet::new()));
fn pc_state(s: &Value) -> Value {
    let count = s["programs"].as_object().map(|m| m.values().filter(|p| p["miss"].as_bool() != Some(true)).count()).unwrap_or(0);
    let up: Vec<String> = UPGRADING.lock().map(|u| u.iter().cloned().collect()).unwrap_or_default();
    // only apps (not a launcher's games) that are still on this PC
    let avail: Vec<Value> = arr(&s["pc"]["available"]).into_iter().filter(|a| !program_of(s, &st(a, "name")).is_some_and(|p| p["g"].as_bool() == Some(true) || p["miss"].as_bool() == Some(true))).collect();
    json!({ "count": count, "lastScan": s["pc"]["lastScan"], "available": avail, "winget": s["pc"]["winget"], "wingetMsg": s["pc"]["wingetMsg"],
        "apps": s["pc"]["apps"], "auto": s["auto"], "autoFail": s["autoFail"],
        "wingetAt": s["pc"]["wingetAt"], "upgrading": up, "ready": s["programsReady"].as_bool() == Some(true), "windows": true })
}
fn emit_pc() {
    if let Ok(s) = STORE.lock() { util::emit("notify:pc", pc_state(&s)); }
}
fn add_updates(s: &mut Value, mut found: Vec<Value>) {
    if found.is_empty() { return; }
    for f in found.iter_mut() { f["at"] = json!(util::now_ms()); } // when the book saw it (a feed's own date can be older)
    found.sort_by(|a, b| b["t"].as_f64().unwrap_or(0.0).total_cmp(&a["t"].as_f64().unwrap_or(0.0)));
    let ids: HashSet<String> = found.iter().map(|f| st(f, "id")).collect();
    let mut all = found.clone();
    all.extend(arr(&s["updates"]).into_iter().filter(|u| !ids.contains(&st(u, "id"))));
    all.truncate(300);
    s["updates"] = json!(all);
    for f in found.into_iter().filter(|f| f["old"].as_bool() != Some(true)) { util::emit("notify:new", f); }
}
/// the program an update is about (by its name), if the book has seen it in Windows' list
fn program_of<'a>(s: &'a Value, name: &str) -> Option<&'a Value> {
    let k = pkey(name.trim_end_matches('…'));
    if k.is_empty() { return None; }
    let p = s["programs"].as_object()?;
    p.get(&k).or_else(|| p.iter().find(|(key, _)| key.starts_with(&k) || k.starts_with(key.as_str())).map(|(_, v)| v))
}
/// each update with "game" (a launcher's game) and "gone" (no longer on this PC)
fn tag_updates(s: &Value) -> Value {
    json!(arr(&s["updates"]).into_iter().map(|mut u| {
        let ty = st(&u, "type");
        if ty.starts_with("pc-") {
            let p = program_of(s, &st(&u, "source"));
            if u["game"].as_bool() != Some(true) { u["game"] = json!(p.is_some_and(|p| p["g"].as_bool() == Some(true))); }
            u["gone"] = json!(ty == "pc-gone" || p.is_some_and(|p| p["miss"].as_bool() == Some(true)) || (p.is_none() && ty != "pc-avail" && s["programsReady"].as_bool() == Some(true)));
        } else if ty == "steam" || ty == "installed" { u["game"] = json!(true); }
        u
    }).collect::<Vec<_>>())
}
fn is_installed(s: &Value, m: &str) -> bool {
    let m = m.to_lowercase();
    !m.is_empty() && s["programs"].as_object().is_some_and(|p| p.values().any(|x| x["miss"].as_bool() != Some(true) && st(x, "n").to_lowercase().contains(&m)))
}

/* =======================================================
   UPDATES
   ======================================================= */
fn all_sources(s: &Value) -> Value {
    let saved = arr(&s["sources"]);
    let steam: Vec<Value> = crate::games::steam_games().into_iter().map(|(appid, name)| {
        let id = format!("steam:{appid}");
        let on = saved.iter().find(|x| st(x, "id") == id).map(|x| x["on"].as_bool() != Some(false)).unwrap_or(true);
        json!({ "id": id, "type": "steam", "name": name, "ref": appid, "on": on, "auto": true })
    }).collect();
    let ready = s["programsReady"].as_bool() == Some(true);
    let rest = saved.into_iter().filter(|x| st(x, "type") != "steam" || !steam.iter().any(|y| y["id"] == x["id"])).map(|mut x| {
        if is_default(&st(&x, "id")) && ready { let miss = !is_installed(s, &st(&x, "match")); x["missing"] = json!(miss); }
        x
    }).collect::<Vec<_>>();
    Value::Array(steam.into_iter().chain(rest).collect())
}

static PATCH: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)patch|update|hotfix|notes|changelog|release|version|v\d|\d+\.\d+").unwrap());
static WS: Lazy<Regex> = Lazy::new(|| Regex::new(r"\s+").unwrap());
fn squash(s: &str, n: usize) -> String {
    WS.replace_all(s, " ").trim().chars().take(n).collect()
}
/// RFC 2822 (RSS) or ISO 8601 (Atom) → ms
fn parse_date(s: &str) -> Option<f64> {
    let s = s.trim();
    if let Ok(d) = chrono::DateTime::parse_from_rfc3339(s) { return Some(d.timestamp_millis() as f64); }
    if let Ok(d) = chrono::DateTime::parse_from_rfc2822(s) { return Some(d.timestamp_millis() as f64); }
    None
}
fn html_clean(h: &str) -> String {
    static TAG: Lazy<Regex> = Lazy::new(|| Regex::new(r"<[^>]+>").unwrap());
    let a = h.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace("&nbsp;", " ");
    let b = TAG.replace_all(&a, " ").replace("&amp;", "&");
    squash(&b, 100_000)
}
fn rss_tag(blk: &str, t: &str) -> String {
    let re = Regex::new(&format!(r"(?is)<{t}[^>]*>(.*?)</{t}>")).unwrap();
    re.captures(blk).map(|c| c[1].replace("<![CDATA[", "").replace("]]>", "").trim().to_string()).unwrap_or_default()
}
async fn get_text(url: &str, max: usize) -> Result<String, String> {
    let r = util::HTTP.get(url).send().await.map_err(|_| "No connection".to_string())?;
    if !r.status().is_success() { return Err(format!("HTTP {}", r.status().as_u16())); }
    if r.content_length().is_some_and(|n| n as usize > max) { return Err("Feed too large".into()); }
    let b = r.bytes().await.map_err(|_| "No connection".to_string())?;
    Ok(String::from_utf8_lossy(&b[..b.len().min(max)]).to_string())
}
async fn fetch_source(s: &Value) -> Result<Vec<Value>, String> {
    let r = st(s, "ref");
    match st(s, "type").as_str() {
        "steam" => {
            if r.is_empty() || r.len() > 10 || !r.chars().all(|c| c.is_ascii_digit()) { return Err("Bad app id".into()); }
            let j = util::get_json(&format!("https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid={r}&count=5&maxlength=240&feeds=steam_community_announcements"), 2 << 20).await?;
            static JUNK: Lazy<Regex> = Lazy::new(|| Regex::new(r"\[[^\]]+\]|<[^>]+>|\{STEAM_CLAN_IMAGE\}\S*").unwrap());
            Ok(arr(&j["appnews"]["newsitems"]).iter().map(|n| { let title = cut(&n["title"], 300); json!({
                "key": cut(&n["gid"], 60), "patch": PATCH.is_match(&title), "title": title, "url": n["url"], "date": n["date"].as_f64().unwrap_or(0.0) * 1000.0,
                "text": squash(&JUNK.replace_all(&cut(&n["contents"], 4000), " "), 220) }) }).collect())
        }
        "github" => {
            static RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"^[\w.-]{1,60}/[\w.-]{1,100}$").unwrap());
            if !RE.is_match(&r) { return Err("Bad repository".into()); }
            let j = util::get_json(&format!("https://api.github.com/repos/{r}/releases/latest"), 4 << 20).await?;
            static MD: Lazy<Regex> = Lazy::new(|| Regex::new(r"[#*`>_\[\]]").unwrap());
            static LNK: Lazy<Regex> = Lazy::new(|| Regex::new(r"\(http\S+\)").unwrap());
            let body = cut(&j["body"], 20_000);
            let name = st(&j, "name");
            Ok(vec![json!({ "key": cut(&j["id"], 40), "title": if name.is_empty() { st(&j, "tag_name") } else { name }, "version": j["tag_name"], "url": j["html_url"],
                "date": j["published_at"].as_str().and_then(parse_date).unwrap_or(0.0), "patch": true,
                "text": squash(&LNK.replace_all(&MD.replace_all(&body, " "), ""), 220) })])
        }
        "rss" => {
            if safe_url(&r).is_empty() { return Err("Feed must use https".into()); }
            let xml = get_text(&r, 3_000_000).await?;
            static ITEM: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?is)<item[\s>].*?</item>").unwrap());
            static ENTRY: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?is)<entry[\s>].*?</entry>").unwrap());
            static HREF: Lazy<Regex> = Lazy::new(|| Regex::new(r#"(?i)<link[^>]*href="([^"]+)""#).unwrap());
            let mut blocks: Vec<&str> = ITEM.find_iter(&xml).map(|m| m.as_str()).collect();
            if blocks.is_empty() { blocks = ENTRY.find_iter(&xml).map(|m| m.as_str()).collect(); }
            Ok(blocks.into_iter().take(5).map(|b| {
                let mut link = rss_tag(b, "link");
                if link.is_empty() { link = HREF.captures(b).map(|c| c[1].to_string()).unwrap_or_default(); }
                let title = html_clean(&rss_tag(b, "title"));
                let key = [rss_tag(b, "guid"), rss_tag(b, "id"), link.clone(), title.clone()].into_iter().find(|x| !x.is_empty()).unwrap_or_default();
                let date = ["pubDate", "updated", "published"].iter().map(|t| rss_tag(b, t)).find(|x| !x.is_empty()).and_then(|d| parse_date(&d)).unwrap_or(util::now_ms() as f64);
                let desc = ["description", "summary", "content"].iter().map(|t| rss_tag(b, t)).find(|x| !x.is_empty()).unwrap_or_default();
                json!({ "key": key.chars().take(300).collect::<String>(), "patch": PATCH.is_match(&title), "title": title, "url": html_clean(&link), "date": date,
                    "text": html_clean(&desc).chars().take(220).collect::<String>() })
            }).collect())
        }
        _ => Ok(vec![]),
    }
}
fn norm(v: &str) -> String {
    let t = v.trim_start_matches(|c: char| !c.is_ascii_digit());
    let first = t.split(|c: char| !c.is_ascii_digit() && c != '.').next().unwrap_or("");
    static Z: Lazy<Regex> = Lazy::new(|| Regex::new(r"\.0+$").unwrap());
    Z.replace(first, "").to_string()
}

async fn check_updates() {
    {
        let Ok(mut stt) = STATUS.lock() else { return };
        if stt["checking"].as_bool() == Some(true) { return; }
        stt["checking"] = json!(true);
    }
    set_status(json!({ "checking": true }));
    scan_programs().await;
    let (sources, installed, seen_all) = {
        let Ok(s) = STORE.lock() else { set_status(json!({ "checking": false })); return };
        let src: Vec<Value> = arr(&all_sources(&s)).into_iter().filter(|x| x["on"].as_bool() != Some(false) && x["missing"].as_bool() != Some(true)).collect();
        let inst: Vec<(String, String)> = s["programs"].as_object().map(|m| m.values().filter(|p| p["miss"].as_bool() != Some(true)).map(|p| (st(p, "n"), st(p, "v"))).collect()).unwrap_or_default();
        (src, inst, s["seen"].clone())
    };
    let mut found = vec![];
    let mut seen_upd = Map::new();
    let mut errors: Vec<(String, String)> = vec![];
    for s in &sources {
        let id = st(s, "id");
        let (items, error) = match fetch_source(s).await { Ok(i) => (i, String::new()), Err(e) => (vec![], e) };
        errors.push((id.clone(), error));
        let first_time = seen_all.get(&id).is_none();
        let mut seen: Vec<String> = arr(&seen_all[&id]).iter().filter_map(|x| x.as_str().map(String::from)).collect();
        let m = st(s, "match").to_lowercase();
        let inst = if m.is_empty() { String::new() } else { installed.iter().find(|x| x.0.to_lowercase().contains(&m)).map(|x| x.1.clone()).unwrap_or_default() };
        let mut items = items;
        items.sort_by(|a, b| b["date"].as_f64().unwrap_or(0.0).total_cmp(&a["date"].as_f64().unwrap_or(0.0)));
        for (i, it) in items.iter().enumerate() {
            let key = st(it, "key");
            if seen.contains(&key) { continue; }
            seen.push(key.clone());
            if first_time && i > 0 { continue; } // first look at a source: keep only the newest one, quietly
            let ver = st(it, "version");
            let (nv, ni) = (norm(&ver), norm(&inst));
            let behind = !inst.is_empty() && !ver.is_empty() && !nv.is_empty() && !ni.is_empty() && !nv.starts_with(&ni) && !ni.starts_with(&nv);
            found.push(json!({ "kind": "update", "id": format!("{id}:{key}").chars().take(300).collect::<String>(), "sourceId": id, "source": cut(&s["name"], 100), "type": s["type"],
                "title": cut(&it["title"], 300), "text": cut(&it["text"], 400), "url": safe_url(&st(it, "url")), "version": ver.chars().take(60).collect::<String>(),
                "installed": inst.chars().take(60).collect::<String>(), "behind": behind, "patch": it["patch"].as_bool() == Some(true),
                "t": it["date"].as_f64().filter(|d| *d > 0.0).unwrap_or(util::now_ms() as f64), "old": first_time }));
        }
        let skip = seen.len().saturating_sub(40);
        seen_upd.insert(id, json!(seen[skip..]));
    }
    let manifests = tauri::async_runtime::spawn_blocking(crate::games::steam_manifests).await.unwrap_or_default();
    if let Ok(mut s) = STORE.lock() {
        for (k, v) in seen_upd { s["seen"][k] = v; }
        let mut srcs = arr(&s["sources"]);
        for x in srcs.iter_mut() { if let Some((_, e)) = errors.iter().find(|(id, _)| *id == st(x, "id")) { x["error"] = json!(e); } }
        s["sources"] = json!(srcs);
        // Steam actually updated a game on this PC
        for (appid, name) in crate::games::steam_games() {
            let Some(m) = manifests.get(&appid) else { continue };
            let lu = m["lastUpdated"].as_f64().unwrap_or(0.0);
            if lu <= 0.0 { continue; }
            let prev = s["steamBuilds"][&appid].as_f64().unwrap_or(0.0);
            s["steamBuilds"][&appid] = json!(lu);
            if prev > 0.0 && lu > prev {
                let news = arr(&s["updates"]).into_iter().find(|u| st(u, "sourceId") == format!("steam:{appid}"));
                let b = st(m, "buildid");
                found.push(json!({ "kind": "update", "id": format!("installed:{appid}:{lu}"), "sourceId": format!("steam:{appid}"), "source": name, "type": "installed",
                    "title": format!("{name} was updated on your PC"), "text": if b.is_empty() { String::new() } else { format!("Steam build {b}") },
                    "url": news.map(|n| st(&n, "url")).filter(|u| !u.is_empty()).unwrap_or(format!("https://store.steampowered.com/news/app/{appid}")), "t": lu * 1000.0, "patch": true }));
            }
        }
        s["lastCheck"] = json!(util::now_ms());
        add_updates(&mut s, found);
        save(&s);
    }
    winget_check().await;
    set_status(json!({ "checking": false }));
    tauri::async_runtime::spawn(auto_run());
}

/* ---------- automatic updates: the apps whose switch is on ---------- */
/// which of the apps with a new version to update now: switched on, not done already (some apps keep telling winget
/// their old version), and not tried in the last day
fn auto_due(s: &Value, now: f64) -> Vec<Value> {
    arr(&s["pc"]["available"]).into_iter().filter(|a| {
        let (id, v) = (st(a, "id"), st(a, "avail"));
        let f = &s["autoFail"][&id];
        s["auto"][&id].as_bool() == Some(true) && s["autoDone"][&id].as_str() != Some(v.as_str())
            && !(f["v"].as_str() == Some(v.as_str()) && now - f["at"].as_f64().unwrap_or(0.0) < 24.0 * 3600e3)
    }).collect()
}
/// a game or a presentation fills the screen: updates wait
fn screen_taken() -> bool {
    use windows::Win32::UI::Shell::{SHQueryUserNotificationState, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN};
    unsafe { SHQueryUserNotificationState() }.is_ok_and(|q| q == QUNS_RUNNING_D3D_FULL_SCREEN || q == QUNS_PRESENTATION_MODE)
}
async fn auto_run() {
    let Ok(_g) = util::single("notify-auto") else { return };
    loop {
        if screen_taken() { return; }
        // asked again for every app: a switch may have been turned off meanwhile
        let Some(a) = STORE.lock().ok().and_then(|s| auto_due(&s, util::now_ms() as f64).into_iter().next()) else { return };
        let (id, name, v, t0) = (st(&a, "id"), st(&a, "name").trim_end_matches('…').to_string(), st(&a, "avail"), util::now_ms() as f64);
        let r = upgrade_one(&id).await;
        let ok = r["ok"].as_bool() == Some(true);
        if let Ok(mut s) = STORE.lock() {
            if ok { s["autoDone"][&id] = json!(v); if let Some(m) = s["autoFail"].as_object_mut() { m.remove(&id); } }
            else { s["autoFail"][&id] = json!({ "v": v, "at": util::now_ms(), "msg": r["error"] }); }
            save(&s);
        }
        if ok {
            if let Ok(mut n) = AUTO_NOW.lock() { *n = name.clone(); }
            scan_programs().await;
            if let Ok(mut n) = AUTO_NOW.lock() { n.clear(); }
            if let Ok(mut s) = STORE.lock() {
                let told = arr(&s["updates"]).iter().any(|u| st(u, "type") == "pc-upd" && u["at"].as_f64().unwrap_or(0.0) >= t0 && same_app(&name, &st(u, "source")));
                if !told {
                    let have = st(&a, "have");
                    add_updates(&mut s, vec![json!({ "kind": "update", "id": format!("pc-upd:{id}:{v}:{t0}"), "sourceId": "pc", "source": name, "type": "pc-upd", "wid": id, "auto": true, "patch": true, "t": util::now_ms(),
                        "title": format!("{name} was updated"), "installed": v, "from": if have == "Unknown" { String::new() } else { have }, "text": "" })]);
                    save(&s);
                }
            }
        }
        emit_pc();
    }
}
/// ids: a list of winget ids, or "all"
#[tauri::command]
pub fn notify_auto(ids: Value, on: bool) -> Result<Value, String> {
    let mut s = STORE.lock().map_err(|_| "Busy")?;
    let known: Vec<String> = arr(&s["pc"]["apps"]).iter().chain(arr(&s["pc"]["available"]).iter()).map(|a| st(a, "id")).collect();
    let want: Vec<String> = if ids == json!("all") { known } else { arr(&ids).iter().filter_map(|x| x.as_str().map(String::from)).filter(|x| known.contains(x)).collect() };
    if want.is_empty() { return Err("winget doesn’t know this app".into()); }
    for id in want {
        if on { s["auto"][&id] = json!(true); } else if let Some(m) = s["auto"].as_object_mut() { m.remove(&id); }
        if let Some(m) = s["autoFail"].as_object_mut() { m.remove(&id); }
    }
    save(&s);
    // a few seconds' wait, so a switch turned on by mistake can be turned off again
    if on { tauri::async_runtime::spawn(async { tokio::time::sleep(Duration::from_secs(8)).await; auto_run().await; }); }
    Ok(pc_state(&s))
}

/// start the reader and the timers (called once at start-up)
pub fn start() {
    std::thread::Builder::new().name("twb-notify".into()).spawn(reader_loop).ok();
    tauri::async_runtime::spawn(async {
        tokio::time::sleep(Duration::from_secs(15)).await;
        let mut n = 0u64;
        loop {
            if n % 6 == 0 { check_updates().await; } else { scan_programs().await; auto_run().await; } // updates every 3 h, PC apps every 30 min
            n += 1;
            tokio::time::sleep(Duration::from_secs(30 * 60)).await;
        }
    });
}

/* ---------- commands ---------- */
/// one value from a winget manifest (YAML): plain, quoted, or a block (| or >) on the lines below
fn yaml_field(y: &str, key: &str) -> String {
    let lines: Vec<&str> = y.lines().collect();
    let Some(i) = lines.iter().position(|l| l.starts_with(&format!("{key}:"))) else { return String::new() };
    let v = lines[i][key.len() + 1..].trim();
    if v.starts_with('|') || v.starts_with('>') {
        let mut out = vec![];
        for l in &lines[i + 1..] {
            if !l.is_empty() && !l.starts_with(' ') { break; }
            out.push(l.trim_start_matches("  ").trim_end());
        }
        let t = out.join("\n");
        return if v.starts_with('>') { t.replace("\n\n", "\u{0}").replace('\n', " ").replace('\u{0}', "\n") } else { t }.trim().to_string();
    }
    let v = v.trim_matches(|c| c == '"' || c == '\'');
    v.replace("\\n", "\n").to_string()
}
/// Patch notes for an app's new version: from its winget record (the public winget-pkgs list on GitHub);
/// the maker's notes, their link and their website. Cached while the book runs.
#[tauri::command]
pub async fn notify_notes(id: String, version: String) -> Result<Value, String> {
    static ID: Lazy<Regex> = Lazy::new(|| Regex::new(r"^[A-Za-z0-9][\w+-]*(\.[\w+-]+)+$").unwrap());
    static VER: Lazy<Regex> = Lazy::new(|| Regex::new(r"^[\w.+-]{1,64}$").unwrap());
    static CACHE: Lazy<Mutex<std::collections::HashMap<String, Value>>> = Lazy::new(|| Mutex::new(std::collections::HashMap::new()));
    if !ID.is_match(&id) || id.len() > 128 || !VER.is_match(&version) || version.contains("..") { return Err("Unknown app".into()); }
    let key = format!("{id}@{version}");
    if let Some(v) = CACHE.lock().ok().and_then(|c| c.get(&key).cloned()) { return Ok(v); }
    let first = id.chars().next().unwrap_or('x').to_ascii_lowercase();
    let base = format!("https://raw.githubusercontent.com/microsoft/winget-pkgs/master/manifests/{first}/{}/{version}", id.replace('.', "/"));
    let main = get_text(&format!("{base}/{id}.yaml"), 200_000).await.unwrap_or_default();
    let mut loc = yaml_field(&main, "DefaultLocale");
    if loc.is_empty() || loc.len() > 12 || !loc.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') { loc = "en-US".into(); }
    let y = get_text(&format!("{base}/{id}.locale.{loc}.yaml"), 400_000).await.map_err(|_| "No notes found for this version".to_string())?;
    let notes: String = yaml_field(&y, "ReleaseNotes").chars().take(20_000).collect();
    let out = json!({ "notes": notes, "url": safe_url(&yaml_field(&y, "ReleaseNotesUrl")), "site": safe_url(&yaml_field(&y, "PublisherUrl")),
        "name": cut(&json!(yaml_field(&y, "PackageName")), 120), "publisher": cut(&json!(yaml_field(&y, "Publisher")), 120) });
    if let Ok(mut c) = CACHE.lock() { if c.len() > 300 { c.clear(); } c.insert(key, out.clone()); }
    Ok(out)
}
/// the whole notes of a GitHub release (the feed keeps only the start)
#[tauri::command]
pub async fn notify_gh_notes(repo: String, tag: String) -> Result<Value, String> {
    static RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"^[\w.-]{1,60}/[\w.-]{1,100}$").unwrap());
    static TAG: Lazy<Regex> = Lazy::new(|| Regex::new(r"^[\w.+-]{1,80}$").unwrap());
    if !RE.is_match(&repo) || !TAG.is_match(&tag) { return Err("Unknown release".into()); }
    let j = util::get_json(&format!("https://api.github.com/repos/{repo}/releases/tags/{tag}"), 4 << 20).await?;
    Ok(json!({ "notes": cut(&j["body"], 30_000), "url": safe_url(&st(&j, "html_url")) }))
}
/// Patch notes the maker posted on the web, for apps whose winget record has none:
/// Star Citizen → the Patch Notes forum on RSI Spectrum; a game on Steam → its Steam patch notes;
/// otherwise the maker's own notes page, read as text. Never runs anything, only reads public pages.
#[tauri::command]
pub async fn notify_web_notes(name: String, url: String) -> Result<Value, String> {
    static CACHE: Lazy<Mutex<std::collections::HashMap<String, Value>>> = Lazy::new(|| Mutex::new(std::collections::HashMap::new()));
    let name: String = name.chars().take(120).collect();
    let key = format!("{name}|{url}");
    if let Some(v) = CACHE.lock().ok().and_then(|c| c.get(&key).cloned()) { return Ok(v); }
    let low = name.to_lowercase();
    let out = if low.contains("star citizen") || low.contains("rsi launcher") || low.contains("roberts space") || url.contains("robertsspaceindustries.com/spectrum") {
        spectrum_notes().await?
    } else {
        let mut got = Value::Null;
        if let Some(id) = steam_id_for(&name).await {
            if let Ok(n) = crate::games::steam_news(&id, true).await {
                if let Some(f) = n.first() { got = json!({ "notes": format!("{}\n\n{}", st(f, "title"), st(f, "text")), "url": f["url"], "from": "Steam" }); }
            }
        }
        if got.is_null() {
            let u = util::https(&url).ok_or("No web page for these notes")?;
            let html = get_text(&u, 3 << 20).await?;
            static MAIN: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?is)<(main|article)[^>]*>(.*)</(main|article)>").unwrap());
            static JUNK: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?is)<(script|style|nav|header|footer|aside|noscript|svg|form)[^>]*>.*?</(script|style|nav|header|footer|aside|noscript|svg|form)>").unwrap());
            let body = MAIN.captures(&html).map(|c| c[2].to_string()).unwrap_or(html);
            let t: String = crate::games::news_text(&JUNK.replace_all(&body, " ")).chars().take(20_000).collect();
            if t.trim().len() < 40 { return Err("That page shows its notes only in a browser".into()); }
            got = json!({ "notes": t, "url": u, "from": "the maker’s page" });
        }
        got
    };
    if let Ok(mut c) = CACHE.lock() { if c.len() > 200 { c.clear(); } c.insert(key, out.clone()); }
    Ok(out)
}
/// a Steam app id for an exact name match in the Steam store
pub(crate) async fn steam_id_for(name: &str) -> Option<String> {
    let norm = |x: &str| x.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect::<String>();
    if norm(name).len() < 3 { return None; }
    let u = format!("https://store.steampowered.com/api/storesearch/?term={}&cc=us&l=en", urlencoding_min(name));
    let j = util::get_json(&u, 1 << 20).await.ok()?;
    arr(&j["items"]).iter().find(|i| norm(&st(i, "name")) == norm(name)).map(|i| i["id"].to_string()).filter(|id| id.chars().all(|c| c.is_ascii_digit()))
}
fn urlencoding_min(s: &str) -> String {
    s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect()
}
/// the newest thread in Star Citizen's Patch Notes forum on Spectrum (public, no sign-in)
async fn spectrum_notes() -> Result<Value, String> {
    let post = |path: &str, body: Value| { let u = format!("https://robertsspaceindustries.com/api/spectrum/{path}"); async move {
        let r = util::HTTP.post(u).json(&body).send().await.map_err(|_| "No connection".to_string())?;
        if !r.status().is_success() { return Err(format!("Spectrum answered HTTP {}", r.status().as_u16())); }
        let b = r.bytes().await.map_err(|_| "No connection".to_string())?;
        if b.len() > 8 << 20 { return Err("Too large".to_string()); }
        serde_json::from_slice::<Value>(&b).map_err(|_| "Spectrum sent something unexpected".to_string())
    } };
    let list = post("forum/channel/threads", json!({ "channel_id": "190048", "page": 1, "sort": "newest", "label_id": null })).await?;
    let threads = arr(&list["data"]["threads"]);
    let th = threads.iter().max_by_key(|t| t["time_created"].as_u64().unwrap_or(0)).ok_or("No patch notes on Spectrum right now")?;
    let slug = st(th, "slug");
    if slug.is_empty() || slug.len() > 200 || !slug.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') { return Err("No patch notes on Spectrum right now".into()); }
    let t = post("forum/thread/nested", json!({ "slug": slug, "sort": "oldest", "target_reply_id": null })).await?;
    let mut lines = vec![format!("# {}", cut(&t["data"]["subject"], 200))];
    for blk in arr(&t["data"]["content_blocks"]) {
        for b in arr(&blk["data"]["blocks"]) {
            let x = st(&b, "text"); let x = x.trim();
            let typ = st(&b, "type");
            lines.push(if x.is_empty() { String::new() } else if typ.starts_with("header") { format!("# {x}") }
                else if typ.ends_with("list-item") { format!("{}- {x}", "  ".repeat(b["depth"].as_u64().unwrap_or(0).min(4) as usize)) } else { x.to_string() });
        }
    }
    let notes: String = lines.join("\n").chars().take(40_000).collect();
    Ok(json!({ "notes": notes, "from": "RSI Spectrum", "url": format!("https://robertsspaceindustries.com/spectrum/community/SC/forum/190048/thread/{slug}"),
        "title": cut(&t["data"]["subject"], 200), "date": t["data"]["time_created"].as_u64().unwrap_or(0) * 1000 }))
}
#[tauri::command]
pub fn notify_list() -> Result<Value, String> {
    let s = STORE.lock().map_err(|_| "Busy")?;
    let status = STATUS.lock().map(|x| x.clone()).unwrap_or(Value::Null);
    Ok(json!({ "msgs": s["msgs"], "updates": tag_updates(&s), "sources": all_sources(&s), "status": status, "lastCheck": s["lastCheck"], "apps": apps_list(&s), "pc": pc_state(&s) }))
}
#[tauri::command]
pub async fn notify_scan_pc() -> Result<Value, String> {
    scan_programs().await;
    let s = STORE.lock().map_err(|_| "Busy")?;
    Ok(json!({ "pc": pc_state(&s), "sources": all_sources(&s) }))
}
#[tauri::command]
pub async fn notify_check() -> Result<Value, String> {
    let _g = util::single("notify-check")?;
    check_updates().await;
    let s = STORE.lock().map_err(|_| "Busy")?;
    Ok(json!({ "updates": tag_updates(&s), "sources": all_sources(&s), "lastCheck": s["lastCheck"] }))
}
#[tauri::command]
pub async fn notify_upgrade(id: Value) -> Value {
    let Some(id) = id.as_str().map(String::from) else { return json!({ "error": "Not in the list of updates" }) };
    let listed = STORE.lock().map(|s| arr(&s["pc"]["available"]).iter().any(|a| st(a, "id") == id)).unwrap_or(false);
    if !listed { return json!({ "error": "Not in the list of updates" }); }
    let r = upgrade_one(&id).await;
    tauri::async_runtime::spawn(scan_programs());
    r
}
async fn upgrade_one(id: &str) -> Value {
    let id = id.to_string();
    if !UPGRADING.lock().map(|mut u| u.insert(id.clone())).unwrap_or(false) { return json!({ "error": "Already updating" }); }
    emit_pc();
    // id is checked against winget's own list and passed as one argument (never through a shell)
    let (_ran, ok, out, _err) = winget_run(&["upgrade", "--id", &id, "--exact", "--silent", "--accept-package-agreements", "--accept-source-agreements", "--disable-interactivity"], 20 * 60).await;
    static BAR: Lazy<Regex> = Lazy::new(|| Regex::new(r"^[\s\-\\|/█▒]+$").unwrap());
    static SIZE: Lazy<Regex> = Lazy::new(|| Regex::new(r"^\S*\s*[\d.]+\s*[KMG]?B\s*/\s*[\d.]+").unwrap());
    let last = out.lines().map(|l| l.rsplit('\r').next().unwrap_or(l).trim().to_string()).filter(|l| !l.is_empty() && !BAR.is_match(l) && !SIZE.is_match(l)).last().unwrap_or_default();
    if let Ok(mut s) = STORE.lock() {
        if ok { let a: Vec<Value> = arr(&s["pc"]["available"]).into_iter().filter(|a| st(a, "id") != id).collect(); s["pc"]["available"] = json!(a); }
        save(&s);
    }
    if let Ok(mut u) = UPGRADING.lock() { u.remove(&id); }
    emit_pc();
    if ok { json!({ "ok": true, "msg": "Updated" }) } else { json!({ "error": if last.is_empty() { "The update did not finish".to_string() } else { last.chars().take(160).collect() } }) }
}
#[tauri::command]
pub fn notify_set_source(id: Value, on: Value) -> Result<Value, String> {
    let (Some(id), Some(on)) = (id.as_str().filter(|x| valid_id(x)), on.as_bool()) else { return Err("Invalid source".into()) };
    let mut s = STORE.lock().map_err(|_| "Busy")?;
    let mut srcs = arr(&s["sources"]);
    match srcs.iter_mut().find(|x| st(x, "id") == id) {
        Some(x) => x["on"] = json!(on),
        None if id.starts_with("steam:") => srcs.push(json!({ "id": id, "type": "steam", "ref": &id[6..], "name": "", "on": on })),
        None => {}
    }
    s["sources"] = json!(srcs);
    save(&s);
    Ok(all_sources(&s))
}
#[tauri::command]
pub fn notify_add_source(src: Value) -> Value {
    if !src.is_object() { return json!({ "error": "Missing details" }); }
    let t = st(&src, "type");
    let r = cut(&src["ref"], 500).trim().to_string();
    let (name, m) = (cut(&src["name"], 80).trim().to_string(), cut(&src["match"], 80).trim().to_string());
    if !["github", "rss", "steam"].contains(&t.as_str()) || r.is_empty() { return json!({ "error": "Missing details" }); }
    let r = match t.as_str() {
        "github" => {
            static A: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)github\.com/([^/\s]+/[^/\s#?]+)").unwrap());
            static B: Lazy<Regex> = Lazy::new(|| Regex::new(r"^([\w.-]+/[\w.-]+)$").unwrap());
            let Some(c) = A.captures(&r).or_else(|| B.captures(&r)) else { return json!({ "error": "Use owner/repo or a GitHub link" }) };
            c[1].trim_end_matches(".git").to_string()
        }
        "rss" => { if safe_url(&r).is_empty() { return json!({ "error": "Feed must start with https://" }); } r }
        _ => {
            static D: Lazy<Regex> = Lazy::new(|| Regex::new(r"(\d{2,10})").unwrap());
            let Some(c) = D.captures(&r) else { return json!({ "error": "Use a Steam app ID or store link" }) };
            c[1].to_string()
        }
    };
    let id = format!("{t}:{}", r.to_lowercase());
    if !valid_id(&id) && t != "rss" { return json!({ "error": "Missing details" }); }
    let Ok(mut s) = STORE.lock() else { return json!({ "error": "Busy" }) };
    let mut srcs = arr(&s["sources"]);
    if srcs.len() >= 200 { return json!({ "error": "Too many sources" }); }
    if !srcs.iter().any(|x| st(x, "id") == id) {
        srcs.push(json!({ "id": id, "type": t, "name": if name.is_empty() { r.clone() } else { name }, "ref": r, "match": m, "on": true }));
    }
    s["sources"] = json!(srcs);
    save(&s);
    let out = json!({ "sources": all_sources(&s) });
    drop(s);
    tauri::async_runtime::spawn(check_updates());
    out
}
#[tauri::command]
pub fn notify_remove_source(id: Value) -> Result<Value, String> {
    let mut s = STORE.lock().map_err(|_| "Busy")?;
    if let Some(id) = id.as_str() {
        let srcs: Vec<Value> = arr(&s["sources"]).into_iter().filter(|x| st(x, "id") != id).collect();
        s["sources"] = json!(srcs);
        if let Some(o) = s["seen"].as_object_mut() { o.remove(id); }
        save(&s);
    }
    Ok(all_sources(&s))
}
#[tauri::command]
pub fn notify_open_app(app: AppHandle, url: Value) {
    // only these four app links, nothing else
    if let Some(u) = url.as_str().filter(|u| ["discord://", "steam://open/main", "tg://", "whatsapp://"].iter().any(|x| u.eq_ignore_ascii_case(x))) {
        let _ = app.opener().open_url(u.to_lowercase(), None::<&str>);
    }
}
#[tauri::command]
pub fn notify_clear(kind: Value) -> bool {
    let Some(k) = kind.as_str().filter(|k| *k == "msgs" || *k == "updates") else { return false };
    let Ok(mut s) = STORE.lock() else { return false };
    s[k] = json!([]);
    save(&s);
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn keys_and_versions() {
        assert_eq!(pkey("Mozilla Firefox (x64 en-US)"), "mozilla firefox");
        assert_eq!(pkey("7-Zip 24.08 (x64)"), "7-zip");
        assert!(cmp_ver("1.10", "1.9") > 0);
        assert_eq!(norm("v30.1.0"), "30.1");
        let (t, l) = parse_toast(r#"<toast launch="x&amp;y"><visual><binding template="ToastGeneric"><text>Hi &lt;3</text><text>Body</text></binding></visual></toast>"#);
        assert_eq!(t, vec!["Hi <3", "Body"]);
        assert_eq!(l, "x&y");
    }
    #[test]
    fn winget_table() {
        let t = "Name               Id                 Version  Available Source\n------------------------------------------------------------\nGit                Git.Git            2.40.0   2.41.0    winget\nBad row\n";
        let r = parse_winget(t);
        assert_eq!(r.len(), 1);
        assert_eq!(r[0]["id"], "Git.Git");
        assert_eq!(r[0]["avail"], "2.41.0");
    }
    #[test]
    fn automatic_updates() {
        let t = "Name               Id                 Version  Available\n------------------------------------------------------\nAIMP               AIMP.AIMP          5.40             \nGit                Git.Git            2.40.0   2.41.0\n";
        assert_eq!(winget_rows(t, true).len(), 2);

        let day = 24.0 * 3600e3;
        let mut s = json!({ "pc": { "available": [{ "id": "A.A", "avail": "2" }, { "id": "B.B", "avail": "2" }] }, "auto": { "A.A": true }, "autoFail": {}, "autoDone": {} });
        assert_eq!(auto_due(&s, day).len(), 1); // only the one that is switched on
        s["autoFail"]["A.A"] = json!({ "v": "2", "at": day });
        assert_eq!(auto_due(&s, day * 1.5).len(), 0);
        assert_eq!(auto_due(&s, day * 2.5).len(), 1); // tried again the next day
        s["autoDone"]["A.A"] = json!("2");
        assert_eq!(auto_due(&s, day * 9.0).len(), 0);
        assert!(same_app("Mozilla Firefox (x64", "Mozilla Firefox (x64 en-US)") && !same_app("", "Git"));
    }
    #[test]
    fn diff() {
        let prev = Map::new();
        let (next, ev) = diff_programs(&prev, &[json!({ "n": "App 1.0", "v": "1.0" })], 1.0);
        assert_eq!(ev.len(), 1);
        let (next2, ev2) = diff_programs(&next, &[], 2.0);
        assert!(ev2.is_empty() && next2["app"]["miss"] == json!(true));
        let (_, ev3) = diff_programs(&next2, &[], 3.0);
        assert_eq!(ev3[0]["kind"], "gone");
    }
    /// cargo test --lib live_notify -- --ignored --nocapture
    #[test]
    #[ignore]
    fn live_notify() {
        let t = std::time::Instant::now();
        let p = registry_programs();
        println!("registry programs: {} in {:?}", p.len(), t.elapsed());
        let src = PathBuf::from(std::env::var("LOCALAPPDATA").unwrap()).join(r"Microsoft\Windows\Notifications\wpndatabase.db");
        let tmp = std::env::temp_dir().join("twb-test-wpn");
        let _ = std::fs::create_dir_all(&tmp);
        for e in ["", "-wal", "-shm"] { let _ = std::fs::copy(format!("{}{e}", src.display()), format!("{}{e}", tmp.join("wpn.db").display())); }
        let t = std::time::Instant::now();
        let rows = query(&tmp.join("wpn.db"), "SELECT n.Id, n.ArrivalTime, n.Payload, h.PrimaryId FROM Notification n JOIN NotificationHandler h ON n.HandlerId = h.RecordId WHERE n.Type = 'toast' ORDER BY n.Id", &[Col::I, Col::I, Col::T, Col::T]);
        match rows {
            Ok(r) => { println!("toasts: {} in {:?}", r.len(), t.elapsed()); if let Some(x) = r.last() { println!("last app: {} texts: {}", x[3], parse_toast(x[2].as_str().unwrap()).0.len()); } }
            Err(e) => println!("error: {e}"),
        }
        let h = query(&tmp.join("wpn.db"), "SELECT PrimaryId FROM NotificationHandler", &[Col::T]).map(|r| r.len());
        println!("handlers: {h:?}");
        let _ = std::fs::remove_dir_all(&tmp);
    }
}

/// apps winget says have a newer version (for Hardware → Drivers: the makers' software)
pub fn winget_available() -> Value {
    STORE.lock().map(|s| json!({ "list": s["pc"]["available"].clone(), "at": s["pc"]["wingetAt"].clone() })).unwrap_or(Value::Null)
}

#[cfg(test)]
mod notes_tests {
    use super::*;
    #[test]
    #[ignore]
    fn winget_notes() {
        for (id, v) in [("OBSProject.OBSStudio", "31.0.2"), ("7zip.7zip", "24.09"), ("Discord.Discord", "1.0.9175")] {
            let r = tauri::async_runtime::block_on(notify_notes(id.into(), v.into()));
            match r { Ok(x) => println!("{id} {v}: notes {} chars, url {}, first: {}", x["notes"].as_str().unwrap_or("").len(), x["url"], x["notes"].as_str().unwrap_or("").lines().next().unwrap_or("")), Err(e) => println!("{id} {v}: {e}") }
        }
    }
}
