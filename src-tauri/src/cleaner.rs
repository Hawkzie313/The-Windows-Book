//! File cleaner + Registry cleaner. (Rust port of cleaner.js)
//! No ads, no subscription, no internet: everything runs on this PC.
//!
//! FILE CLEANER
//! - Analyze first (how much each item would free), then Run.
//! - Only files INSIDE the known cache / temp folders below are removed; the folders themselves,
//!   links/junctions and anything outside are never touched. Files in use are skipped.
//! - Browsers and apps must be closed for their items.
//! - Admin items run in one fingerprint-checked admin PowerShell (one UAC prompt).
//!
//! REGISTRY CLEANER (now native Rust, it used to be a PowerShell scan)
//! - Finds leftovers that point to files/folders that no longer exist.
//! - Before fixing, the affected keys are ALWAYS exported to a .reg backup
//!   (Documents\The Windows Book\Registry backups). Restore = one click.
//! - The page only sends the IDs of issues from the last scan, never registry paths.

use crate::util;
use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::os::windows::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::SystemTime;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;
use winreg::enums::*;
use winreg::RegKey;

fn e(k: &str) -> String {
    std::env::var(k).unwrap_or_default()
}
fn j(base: &str, parts: &[&str]) -> PathBuf {
    let mut p = PathBuf::from(base);
    for x in parts { p.push(x); }
    p
}

/* =======================================================
   FILE CLEANER — the rules
   ======================================================= */
#[derive(Clone)]
struct Target {
    dir: PathBuf,
    file: Option<String>,
    mat: Option<&'static str>,
    min_age_h: f64,
    rec: bool,
}
fn d(p: PathBuf) -> Target {
    Target { dir: p, file: None, mat: None, min_age_h: 0.0, rec: true }
}
fn f(p: PathBuf, name: &str) -> Target {
    Target { dir: p, file: Some(name.into()), mat: None, min_age_h: 0.0, rec: true }
}
type Targets = Box<dyn Fn() -> Vec<Target> + Send + Sync>;
struct Rule {
    id: String,
    group: String,
    name: &'static str,
    def: bool,
    admin: bool,
    desc: &'static str,
    warn: &'static str,
    closes: Vec<&'static str>,
    special: &'static str,
    targets: Targets,
}
fn rule(id: &str, group: &str, name: &'static str, def: bool, desc: &'static str, targets: Targets) -> Rule {
    Rule { id: id.into(), group: group.into(), name, def, admin: false, desc, warn: "", closes: vec![], special: "", targets }
}
fn none() -> Targets {
    Box::new(Vec::new)
}
const DAY: f64 = 24.0;
const CACHE_DIRS: &[&str] = &["Cache", "Code Cache", "GPUCache", "DawnGraphiteCache", "DawnWebGPUCache", "GrShaderCache", "ShaderCache", r"Service Worker\CacheStorage", r"Service Worker\ScriptCache"];
fn subdirs(p: &Path) -> Vec<PathBuf> {
    std::fs::read_dir(p).map(|r| r.flatten().map(|x| x.path()).collect()).unwrap_or_default()
}
fn chromium_profiles(root: &Path, multi: bool) -> Vec<PathBuf> {
    static RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"^(Default|Profile \d+|Guest Profile)$").unwrap());
    if !multi { return if root.exists() { vec![root.to_path_buf()] } else { vec![] }; }
    std::fs::read_dir(root).map(|r| r.flatten().filter(|x| RE.is_match(&x.file_name().to_string_lossy())).map(|x| x.path()).collect()).unwrap_or_default()
}
fn browser_rules() -> Vec<Rule> {
    let mut out = vec![];
    let (l, r) = (e("LOCALAPPDATA"), e("APPDATA"));
    let chromium: Vec<(&str, &str, PathBuf, Vec<&'static str>, bool)> = vec![
        ("chrome", "Google Chrome", j(&l, &["Google", "Chrome", "User Data"]), vec!["chrome.exe"], true),
        ("edge", "Microsoft Edge", j(&l, &["Microsoft", "Edge", "User Data"]), vec!["msedge.exe"], true),
        ("brave", "Brave", j(&l, &["BraveSoftware", "Brave-Browser", "User Data"]), vec!["brave.exe"], true),
        ("vivaldi", "Vivaldi", j(&l, &["Vivaldi", "User Data"]), vec!["vivaldi.exe"], true),
        ("opera", "Opera", j(&r, &["Opera Software", "Opera Stable"]), vec!["opera.exe"], false),
        ("operagx", "Opera GX", j(&r, &["Opera Software", "Opera GX Stable"]), vec!["opera.exe"], false),
    ];
    for (id, name, root, procs, multi) in chromium {
        let local = id.starts_with("opera").then(|| j(&l, &["Opera Software", &root.file_name().unwrap_or_default().to_string_lossy()]));
        let (r1, r2, r3, r4) = (root.clone(), root.clone(), root.clone(), root.clone());
        out.push(Rule { closes: procs.clone(), ..rule(&format!("{id}.cache"), name, "Internet cache", true, "Saved copies of web pages and pictures. Sites load them again when needed.",
            Box::new(move || {
                let mut t: Vec<Target> = chromium_profiles(&r1, multi).iter().flat_map(|p| CACHE_DIRS.iter().map(move |c| d(p.join(c)))).collect();
                if let Some(lc) = &local { t.extend(CACHE_DIRS.iter().map(|c| d(lc.join(c)))); }
                t
            })) });
        out.push(Rule { closes: procs.clone(), ..rule(&format!("{id}.history"), name, "History", false, "The list of sites you visited, downloads list and address-bar suggestions. Bookmarks are kept.",
            Box::new(move || chromium_profiles(&r2, multi).iter().flat_map(|p| ["History", "History-journal", "Visited Links", "Top Sites", "Top Sites-journal", "Shortcuts", "Shortcuts-journal"].map(|x| f(p.clone(), x))).collect())) });
        out.push(Rule { closes: procs.clone(), warn: "You will be signed out of websites.", ..rule(&format!("{id}.cookies"), name, "Cookies", false, "Small files websites use to remember you — logins, settings and trackers.",
            Box::new(move || chromium_profiles(&r3, multi).iter().flat_map(|p| [r"Network\Cookies", r"Network\Cookies-journal", "Cookies", "Cookies-journal"].map(|x| f(p.clone(), x))).collect())) });
        out.push(Rule { closes: procs.clone(), ..rule(&format!("{id}.session"), name, "Last session", false, "The tabs that reopen when the browser starts.",
            Box::new(move || chromium_profiles(&r4, multi).iter().flat_map(|p| { let mut v = vec![d(p.join("Sessions"))]; v.extend(["Current Session", "Last Session", "Current Tabs", "Last Tabs"].map(|x| f(p.clone(), x))); v }).collect())) });
    }
    // Firefox: cache in Local, cookies/session in Roaming. History lives with bookmarks, so it is never touched.
    let (ff_roam, ff_local) = (j(&r, &["Mozilla", "Firefox", "Profiles"]), j(&l, &["Mozilla", "Firefox", "Profiles"]));
    let (a, b) = (ff_roam.clone(), ff_roam);
    out.push(Rule { closes: vec!["firefox.exe"], ..rule("firefox.cache", "Firefox", "Internet cache", true, "Saved copies of web pages and pictures.",
        Box::new(move || subdirs(&ff_local).iter().flat_map(|p| [d(p.join("cache2")), d(p.join("startupCache")), d(p.join("thumbnails"))]).collect())) });
    out.push(Rule { closes: vec!["firefox.exe"], warn: "You will be signed out of websites.", ..rule("firefox.cookies", "Firefox", "Cookies", false, "Small files websites use to remember you — logins, settings and trackers.",
        Box::new(move || subdirs(&a).iter().flat_map(|p| ["cookies.sqlite", "cookies.sqlite-wal", "cookies.sqlite-shm"].map(|x| f(p.clone(), x))).collect())) });
    out.push(Rule { closes: vec!["firefox.exe"], ..rule("firefox.session", "Firefox", "Last session", false, "The tabs that reopen when Firefox starts.",
        Box::new(move || subdirs(&b).iter().flat_map(|p| [f(p.clone(), "sessionstore.jsonlz4"), d(p.join("sessionstore-backups"))]).collect())) });
    out
}
fn base_rules() -> Vec<Rule> {
    let (l, r) = (e("LOCALAPPDATA"), e("APPDATA"));
    let w = if e("SystemRoot").is_empty() { r"C:\Windows".to_string() } else { e("SystemRoot") };
    let pd = if e("ProgramData").is_empty() { r"C:\ProgramData".to_string() } else { e("ProgramData") };
    let temp = if e("TEMP").is_empty() { j(&l, &["Temp"]) } else { PathBuf::from(e("TEMP")) };
    macro_rules! t { ($($x:expr),* $(,)?) => {{ let v: Vec<Target> = vec![$($x),*]; Box::new(move || v.clone()) as Targets }} }
    let age = |mut t: Target, h: f64| { t.min_age_h = h; t };
    let mat = |mut t: Target, m: &'static str, rec: bool| { t.mat = Some(m); t.rec = rec; t };
    let admin = |mut x: Rule| { x.admin = true; x };
    let epic = j(&l, &["EpicGamesLauncher", "Saved"]);
    let ll = j(&e("USERPROFILE"), &["AppData", "LocalLow"]).display().to_string();
    vec![
        rule("win.temp", "Windows", "Temporary files", true, "Leftovers in your Temp folder older than a day (newer ones may still be in use by installers).", t![age(d(temp), DAY)]),
        Rule { special: "recycle", ..rule("win.recycle", "Windows", "Empty Recycle Bin", true, "Permanently deletes everything in the Recycle Bin on all drives.", none()) },
        rule("win.thumbs", "Windows", "Thumbnail cache", true, "Small preview pictures Explorer makes for photos and videos. They are made again when needed.",
            t![mat(d(j(&l, &["Microsoft", "Windows", "Explorer"])), r"(?i)^(thumbcache|iconcache)_.*\.db$", false)]),
        rule("win.inetcache", "Windows", "Internet cache (Windows)", true, "Web cache used by Windows itself and older apps.", t![d(j(&l, &["Microsoft", "Windows", "INetCache"]))]),
        rule("win.wer", "Windows", "Error reports", true, "Crash reports waiting to be sent to Microsoft.", t![d(j(&l, &["Microsoft", "Windows", "WER"]))]),
        rule("win.dumps", "Windows", "App crash dumps", true, "Memory snapshots saved when an app crashed. Only useful to developers.", t![d(j(&l, &["CrashDumps"]))]),
        Rule { special: "dns", ..rule("win.dns", "Windows", "DNS cache", true, "Remembered website addresses. Fixes \"site not found\" after a site moved.", none()) },
        rule("win.recent", "Windows", "Recent documents", false, "The \"Recent\" lists in Explorer, Start and taskbar jump lists. Your files are not touched.",
            t![mat(d(j(&r, &["Microsoft", "Windows", "Recent"])), r"(?i)\.lnk$", false), d(j(&r, &["Microsoft", "Windows", "Recent", "AutomaticDestinations"])), d(j(&r, &["Microsoft", "Windows", "Recent", "CustomDestinations"]))]),
        Rule { special: "clipboard", ..rule("win.clipboard", "Windows", "Clipboard", false, "Empties what you last copied.", none()) },
        Rule { warn: "Games may stutter a little the first time after cleaning while shaders are rebuilt.", ..rule("win.shaders", "Windows", "Graphics shader caches", false, "Compiled graphics shaders from DirectX, NVIDIA and AMD. Useful after a driver update.",
            t![d(j(&l, &["D3DSCache"])), d(j(&l, &["NVIDIA", "DXCache"])), d(j(&l, &["NVIDIA", "GLCache"])), d(j(&l, &["AMD", "DxCache"])), d(j(&l, &["AMD", "DxcCache"])), d(j(&l, &["AMD", "VkCache"])), d(j(&l, &["AMD", "GLCache"]))]) },
        admin(rule("sys.temp", "System", "Windows temporary files", true, "C:\\Windows\\Temp — leftovers from updates and installers older than a day.", t![age(d(j(&w, &["Temp"])), DAY)])),
        admin(rule("sys.dumps", "System", "Memory dumps", true, "Blue-screen dump files. They can be several GB.",
            t![f(PathBuf::from(&w), "MEMORY.DMP"), d(j(&w, &["Minidump"])), mat(d(j(&w, &["LiveKernelReports"])), r"(?i)\.dmp$", true)])),
        admin(rule("sys.wer", "System", "System error reports", true, "Crash reports of Windows itself and of all users.",
            t![d(j(&pd, &["Microsoft", "Windows", "WER", "ReportArchive"])), d(j(&pd, &["Microsoft", "Windows", "WER", "ReportQueue"])), d(j(&pd, &["Microsoft", "Windows", "WER", "Temp"]))])),
        admin(Rule { special: "do", ..rule("sys.do", "System", "Delivery Optimization files", true, "Update pieces Windows keeps to share with other PCs. Safe to remove.", none()) }),
        admin(rule("sys.logs", "System", "Old Windows log files", false, "Setup and update logs older than 7 days.",
            t![age(mat(d(j(&w, &["Logs"])), r"(?i)\.(log|etl|cab)$", true), 7.0 * DAY), age(mat(d(j(&w, &["Panther"])), r"(?i)\.(log|etl)$", true), 7.0 * DAY)])),
        admin(Rule { special: "wu", ..rule("sys.wu", "System", "Windows Update downloads", false, "Already installed update files. Windows Update is paused for a moment while cleaning.", none()) }),
        Rule { closes: vec!["discord.exe"], ..rule("app.discord", "Discord", "Cache", true, "Pictures, videos and code Discord saved. It downloads what it needs again.",
            { let v: Vec<Target> = ["Cache", "Code Cache", "GPUCache", "DawnGraphiteCache", "DawnWebGPUCache"].iter().map(|x| d(j(&r, &["discord", x]))).collect(); Box::new(move || v.clone()) }) },
        Rule { closes: vec!["discord.exe"], ..rule("app.discord.logs", "Discord", "Logs and crash files", false, "Log files Discord writes. Only useful when reporting a bug.", t![d(j(&r, &["discord", "logs"])), d(j(&r, &["discord", "Crashpad"]))]) },
        Rule { closes: vec!["steam.exe", "steamwebhelper.exe"], ..rule("app.steam", "Steam", "Web cache", true, "Store and community pages Steam saved. Games are not touched.", t![d(j(&l, &["Steam", "htmlcache"]))]) },
        Rule { closes: vec!["battle.net.exe"], ..rule("app.battlenet", "Battle.net", "Cache", true, "Web pages and pictures the Battle.net app saved. Games are not touched.",
            t![d(j(&l, &["Battle.net", "BrowserCaches"])), d(j(&l, &["Battle.net", "Cache"]))]) },
        Rule { closes: vec!["battle.net.exe"], ..rule("app.battlenet.logs", "Battle.net", "Logs", false, "Log files of the Battle.net app.", t![d(j(&l, &["Battle.net", "Logs"])), d(j(&l, &["Blizzard Entertainment", "Battle.net", "Logs"]))]) },
        Rule { closes: vec!["epicgameslauncher.exe"], ..rule("app.epic", "Epic Games Launcher", "Web cache", true, "Web pages the Epic launcher saved.",
            Box::new(move || subdirs(&epic).into_iter().filter(|p| p.file_name().is_some_and(|n| n.to_string_lossy().to_lowercase().starts_with("webcache"))).map(d).collect())) },
        Rule { closes: vec!["epicgameslauncher.exe"], ..rule("app.epic.logs", "Epic Games Launcher", "Logs", false, "Log files of the Epic launcher.", t![d(j(&l, &["EpicGamesLauncher", "Saved", "Logs"]))]) },
        Rule { closes: vec!["spotify.exe"], warn: "Songs you listened to recently stream again instead of playing from the cache.", ..rule("app.spotify", "Spotify", "Music cache", false, "Music Spotify saved while streaming.", t![d(j(&l, &["Spotify", "Data"]))]) },
        Rule { closes: vec!["spotify.exe"], ..rule("app.spotify.web", "Spotify", "Web cache", true, "Pictures and pages of the Spotify app.", t![d(j(&l, &["Spotify", "Browser", "Cache"])), d(j(&l, &["Spotify", "Browser", "Code Cache"]))]) },
        Rule { closes: vec!["code.exe"], ..rule("app.vscode", "VS Code", "Cache", false, "Caches of Visual Studio Code. Your projects and settings are kept.",
            { let v: Vec<Target> = ["Cache", "CachedData", "Code Cache", "GPUCache"].iter().map(|x| d(j(&r, &["Code", x]))).collect(); Box::new(move || v.clone()) }) },
        Rule { closes: vec!["code.exe"], ..rule("app.vscode.logs", "VS Code", "Logs", false, "Log files of VS Code.", t![d(j(&r, &["Code", "logs"]))]) },
        Rule { closes: vec!["ms-teams.exe"], ..rule("app.teams", "Microsoft Teams", "Cache", true, "Pictures and pages Teams saved. Chats and files stay online.",
            t![d(j(&l, &["Packages", "MSTeams_8wekyb3d8bbwe", "LocalCache", "Microsoft", "MSTeams", "EBWebView", "Default", "Cache"])), d(j(&l, &["Packages", "MSTeams_8wekyb3d8bbwe", "LocalCache", "Microsoft", "MSTeams", "EBWebView", "Default", "Code Cache"]))]) },
        Rule { closes: vec!["ms-teams.exe"], ..rule("app.teams.logs", "Microsoft Teams", "Logs", false, "Log files of Teams.", t![d(j(&l, &["Packages", "MSTeams_8wekyb3d8bbwe", "LocalCache", "Microsoft", "MSTeams", "Logs"]))]) },
        Rule { closes: vec!["slack.exe"], ..rule("app.slack", "Slack", "Cache", true, "Pictures and pages Slack saved.",
            { let v: Vec<Target> = ["Cache", "Code Cache", "GPUCache", "Service Worker\\CacheStorage"].iter().map(|x| d(j(&r, &["Slack", x]))).collect(); Box::new(move || v.clone()) }) },
        Rule { closes: vec!["slack.exe"], ..rule("app.slack.logs", "Slack", "Logs", false, "Log files of Slack.", t![d(j(&r, &["Slack", "logs"]))]) },
        Rule { closes: vec!["obs64.exe"], ..rule("app.obs.logs", "OBS Studio", "Logs and crash reports", true, "Old log files and crash reports from OBS. Your scenes and recordings are kept.",
            t![age(d(j(&r, &["obs-studio", "logs"])), DAY), d(j(&r, &["obs-studio", "crashes"])), d(j(&r, &["obs-studio", "updates"]))]) },
        Rule { closes: vec!["eadesktop.exe"], ..rule("app.ea", "EA app", "Web cache", true, "Pages and pictures the EA app saved. Games are not touched.",
            t![d(j(&l, &["Electronic Arts", "EA Desktop", "CEF", "BrowserCache"])), d(j(&l, &["Electronic Arts", "EA Desktop", "cache"]))]) },
        Rule { closes: vec!["eadesktop.exe"], ..rule("app.ea.logs", "EA app", "Logs", false, "Log files of the EA app.", t![d(j(&l, &["Electronic Arts", "EA Desktop", "Logs"]))]) },
        Rule { closes: vec!["upc.exe", "ubisoftconnect.exe"], ..rule("app.ubi", "Ubisoft Connect", "Cache", true, "Pages and pictures Ubisoft Connect saved. Games are not touched.",
            t![d(j(&l, &["Ubisoft Game Launcher", "cache"])), d(j(&l, &["Ubisoft Game Launcher", "logs"]))]) },
        Rule { closes: vec!["riotclientservices.exe"], ..rule("app.riot.logs", "Riot Client", "Logs", false, "Log files of the Riot Client.", t![d(j(&l, &["Riot Games", "Riot Client", "Logs"]))]) },
        Rule { closes: vec!["nvidia app.exe"], ..rule("app.nvidia", "NVIDIA app", "Web cache", true, "Pages and pictures the NVIDIA app saved. Drivers are not touched.",
            t![d(j(&l, &["NVIDIA Corporation", "NVIDIA app", "CefCache"])), d(j(&l, &["NVIDIA Corporation", "NVIDIA Overlay", "CefCache"]))]) },
        Rule { warn: "Premiere and After Effects rebuild these files when you open a project, which takes a while.", ..rule("app.adobe", "Adobe", "Media cache", false, "Audio and video cache files Premiere Pro and After Effects make. Often many GB.",
            t![d(j(&r, &["Adobe", "Common", "Media Cache Files"])), d(j(&r, &["Adobe", "Common", "Media Cache"])), d(j(&r, &["Adobe", "Common", "Peak Files"]))]) },
        rule("app.java", "Java", "Download cache", true, "Old Java applet and Web Start downloads.", t![d(j(&ll, &["Sun", "Java", "Deployment", "cache"]))]),
        rule("app.npm", "Node.js (npm)", "Package cache", false, "Packages npm downloaded. It downloads them again when needed.", t![d(j(&l, &["npm-cache", "_cacache"]))]),
        rule("app.pip", "Python (pip)", "Package cache", false, "Packages pip downloaded. It downloads them again when needed.", t![d(j(&l, &["pip", "cache"]))]),
        rule("app.nuget", "NuGet", "Package cache", false, "Packages NuGet downloaded for .NET projects.", t![d(j(&l, &["NuGet", "v3-cache"])), d(j(&l, &["NuGet", "plugins-cache"]))]),
        rule("app.unity", "Unity", "Asset cache", false, "Unity's global cache of downloaded packages. Projects are kept.", t![d(j(&l, &["Unity", "cache"]))]),
        rule("app.unreal", "Unreal Engine", "Shared shader cache", false, "Unreal's shared Derived Data Cache. Projects rebuild it when opened.", t![d(j(&l, &["UnrealEngine", "Common", "DerivedDataCache"]))]),
    ]
}
static RULES: Lazy<Vec<Rule>> = Lazy::new(|| { let mut v = base_rules(); v.extend(browser_rules()); v });
const GROUP_ORDER: &[&str] = &["Windows", "System", "Google Chrome", "Microsoft Edge", "Firefox", "Brave", "Opera", "Opera GX", "Vivaldi"];
/// an app's item only shows when that app is on this PC (one of its folders is there)
fn present(r: &Rule) -> bool {
    if r.group == "Windows" || r.group == "System" || !r.special.is_empty() { return true; }
    (r.targets)().iter().any(|t| match &t.file { Some(f) => t.dir.join(f).exists(), None => t.dir.exists() })
}
fn rule_by_id(id: &str) -> Option<&'static Rule> {
    RULES.iter().find(|r| r.id == id)
}

/// a target is only ever a folder inside your own profile / ProgramData / Windows, never a drive or a top folder
pub fn safe_dir(dir: &Path) -> bool {
    if !dir.is_absolute() { return false; }
    let n = dir.display().to_string().to_lowercase().replace('/', "\\");
    if n.split('\\').any(|p| p == "..") { return false; }
    let n = n.trim_end_matches('\\').to_string();
    let mut roots: Vec<String> = ["LOCALAPPDATA", "APPDATA", "TEMP", "ProgramData", "SystemRoot"].iter().map(|k| e(k)).filter(|x| !x.is_empty()).map(|x| x.to_lowercase().trim_end_matches('\\').to_string()).collect();
    if !e("USERPROFILE").is_empty() { roots.push(format!("{}\\appdata\\locallow", e("USERPROFILE").to_lowercase().trim_end_matches('\\'))); }
    n.split('\\').filter(|x| !x.is_empty()).count() >= 3 && roots.iter().any(|r| n == *r || n.starts_with(&format!("{r}\\")))
}

const REPARSE: u32 = 0x400;
/// walk a target: calls on_file(path, size) for every file that matches. Never follows links or junctions.
fn walk(t: &Target, on_file: &mut dyn FnMut(&Path, u64)) {
    if let Some(name) = &t.file {
        let p = t.dir.join(name);
        if let Ok(m) = std::fs::symlink_metadata(&p) {
            if m.is_file() && m.file_attributes() & REPARSE == 0 { on_file(&p, m.len()); }
        }
        return;
    }
    if !safe_dir(&t.dir) { return; }
    let re = t.mat.and_then(|m| Regex::new(m).ok());
    let now = SystemTime::now();
    fn visit(dir: &Path, depth: u32, t: &Target, re: &Option<Regex>, now: SystemTime, on_file: &mut dyn FnMut(&Path, u64)) {
        let Ok(rd) = std::fs::read_dir(dir) else { return };
        for ent in rd.flatten() {
            let Ok(m) = ent.metadata() else { continue }; // DirEntry::metadata does not follow links on Windows
            if m.file_attributes() & REPARSE != 0 || m.file_type().is_symlink() { continue; }
            let p = ent.path();
            if m.is_dir() { if t.rec && depth < 32 { visit(&p, depth + 1, t, re, now, on_file); } continue; }
            if !m.is_file() { continue; }
            if let Some(r) = re { if !r.is_match(&ent.file_name().to_string_lossy()) { continue; } }
            if t.min_age_h > 0.0 {
                let age = m.modified().ok().and_then(|x| now.duration_since(x).ok()).map(|x| x.as_secs_f64() / 3600.0).unwrap_or(0.0);
                if age < t.min_age_h { continue; }
            }
            on_file(&p, m.len());
        }
    }
    visit(&t.dir, 0, t, &re, now, on_file);
}
fn remove_empty_dirs(root: &Path) {
    fn visit(dir: &Path, is_root: bool) {
        if let Ok(rd) = std::fs::read_dir(dir) {
            for ent in rd.flatten() {
                if let Ok(m) = ent.metadata() { if m.is_dir() && m.file_attributes() & REPARSE == 0 { visit(&ent.path(), false); } }
            }
        }
        if !is_root { let _ = std::fs::remove_dir(dir); } // only succeeds when empty
    }
    if safe_dir(root) { visit(root, true); }
}

fn blocked_by(r: &Rule, running: &HashMap<String, Vec<u32>>) -> Vec<String> {
    r.closes.iter().filter(|p| running.contains_key(&p.to_lowercase())).map(|p| p.to_string()).collect()
}
fn progress(phase: &str, name: Option<String>, pct: u32) {
    let mut p = json!({ "phase": phase, "pct": pct });
    if let Some(n) = name { p["name"] = json!(n); }
    util::emit("clean:progress", p);
}

/* ---------- Windows API bits ---------- */
fn recycle_info() -> (i64, i64) {
    use windows::Win32::UI::Shell::{SHQueryRecycleBinW, SHQUERYRBINFO};
    let mut i = SHQUERYRBINFO { cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32, ..Default::default() };
    unsafe { if SHQueryRecycleBinW(windows::core::PCWSTR::null(), &mut i).is_ok() { (i.i64Size, i.i64NumItems) } else { (0, 0) } }
}
fn recycle_empty() -> Result<(), String> {
    use windows::Win32::UI::Shell::{SHEmptyRecycleBinW, SHERB_NOCONFIRMATION, SHERB_NOPROGRESSUI, SHERB_NOSOUND};
    unsafe { SHEmptyRecycleBinW(None, windows::core::PCWSTR::null(), SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND) }
        .or_else(|e| if e.code().0 as u32 == 0x8000FFFF { Ok(()) } else { Err(e) }) // E_UNEXPECTED = already empty
        .map_err(|e| e.message().to_string())
}
fn clipboard_clear() -> bool {
    use windows::Win32::System::DataExchange::{CloseClipboard, EmptyClipboard, OpenClipboard};
    unsafe {
        if OpenClipboard(None).is_err() { return false; }
        let ok = EmptyClipboard().is_ok();
        let _ = CloseClipboard();
        ok
    }
}

/* ---------- the one admin script for all selected System items ---------- */
const ADMIN_PS: &str = r"$ErrorActionPreference = 'SilentlyContinue'
function Clean-Dir([string]$p, [string]$rx, [double]$age, [bool]$rec, $acc) {
  if (-not [IO.Directory]::Exists($p)) { return }
  $di = New-Object IO.DirectoryInfo $p
  try { $files = $di.GetFiles() } catch { $files = @() }
  foreach ($f in $files) {
    if ($f.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
    if ($rx -and ($f.Name -notmatch $rx)) { continue }
    if ($age -gt 0 -and ((Get-Date) - $f.LastWriteTime).TotalHours -lt $age) { continue }
    try { $len = $f.Length; $f.Delete(); $acc.bytes += $len; $acc.files++ } catch { $acc.skipped++ }
  }
  if ($rec) {
    try { $dirs = $di.GetDirectories() } catch { $dirs = @() }
    foreach ($d in $dirs) {
      if ($d.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
      Clean-Dir $d.FullName $rx $age $true $acc
      try { if (-not $d.EnumerateFileSystemInfos().GetEnumerator().MoveNext()) { $d.Delete() } } catch {}
    }
  }
}
function Dir-Size([string]$p) { $s = 0; try { foreach ($f in (New-Object IO.DirectoryInfo $p).GetFiles('*', 'AllDirectories')) { $s += $f.Length } } catch {}; $s }
$res = @{}
foreach ($j in $A) {
  $acc = @{ bytes = [int64]0; files = 0; skipped = 0 }
  try {
    if ($j.special -eq 'do') {
      $p = Join-Path $env:windir 'ServiceProfiles\NetworkService\AppData\Local\Microsoft\Windows\DeliveryOptimization\Cache'
      $before = Dir-Size $p
      try { Delete-DeliveryOptimizationCache -Force -ErrorAction Stop } catch { Clean-Dir $p '' 0 $true $acc }
      $acc.bytes = [Math]::Max([int64]0, $before - (Dir-Size $p))
    } elseif ($j.special -eq 'wu') {
      $p = Join-Path $env:windir 'SoftwareDistribution\Download'
      Stop-Service wuauserv, bits -Force
      Clean-Dir $p '' 0 $true $acc
      Start-Service wuauserv, bits
    } else {
      foreach ($t in $j.targets) {
        if ($t.file) { $f = Join-Path $t.dir $t.name; if ([IO.File]::Exists($f)) { try { $len = (New-Object IO.FileInfo $f).Length; [IO.File]::Delete($f); $acc.bytes += $len; $acc.files++ } catch { $acc.skipped++ } } }
        else { Clean-Dir $t.dir $t.match $t.minAgeH ($t.rec -ne $false) $acc }
      }
    }
  } catch { $acc.error = $_.Exception.Message }
  $res[$j.id] = $acc
}
$res | ConvertTo-Json -Depth 4 -Compress | Out-File -Encoding utf8 '__OUT__'";
fn targets_for_ps(r: &Rule) -> Value {
    Value::Array((r.targets)().into_iter().filter(|t| t.file.is_some() || safe_dir(&t.dir)).map(|t| json!({ "dir": t.dir.display().to_string(), "file": t.file.is_some(),
        "name": t.file.clone().unwrap_or_default(), "match": t.mat.unwrap_or(""), "minAgeH": t.min_age_h, "rec": t.rec })).collect())
}

/* ---------- analyze + run ---------- */
fn analyze(ids: &[String]) -> Value {
    let running = crate::games::list_procs();
    let list: Vec<&Rule> = ids.iter().filter_map(|i| rule_by_id(i)).collect();
    let mut out = Map::new();
    for (i, r) in list.iter().enumerate() {
        progress("analyze", Some(format!("{} · {}", r.group, r.name)), (i * 100 / list.len()) as u32);
        let mut o = json!({ "bytes": 0, "files": 0 });
        let block = blocked_by(r, &running);
        if !block.is_empty() { o["blocked"] = json!(block); }
        if r.special == "recycle" { let (b, n) = recycle_info(); o["bytes"] = json!(b); o["files"] = json!(n); }
        else if !r.special.is_empty() { o["unknown"] = json!(true); }
        else {
            let (mut bytes, mut files, mut denied) = (0u64, 0u64, false);
            for t in (r.targets)() {
                if t.file.is_none() { if let Err(e) = std::fs::read_dir(&t.dir) { if e.kind() == std::io::ErrorKind::PermissionDenied { denied = true; } } }
                walk(&t, &mut |_, s| { bytes += s; files += 1; });
            }
            o["bytes"] = json!(bytes); o["files"] = json!(files);
            if denied && r.admin { o["unknown"] = json!(true); }
        }
        out.insert(r.id.clone(), o);
    }
    progress("analyze", None, 100);
    json!({ "results": out })
}
async fn run_clean(ids: Vec<String>) -> Value {
    let running = crate::games::list_procs();
    let list: Vec<&'static Rule> = ids.iter().filter_map(|i| rule_by_id(i)).collect();
    let mut out = Map::new();
    let mut admin_jobs = vec![];
    for (i, r) in list.iter().enumerate() {
        progress("run", Some(format!("{} · {}", r.group, r.name)), (i * 90 / list.len()) as u32);
        let block = blocked_by(r, &running);
        if !block.is_empty() { out.insert(r.id.clone(), json!({ "bytes": 0, "files": 0, "blocked": block })); continue; }
        if r.admin { admin_jobs.push(json!({ "id": r.id, "special": r.special, "targets": if r.special.is_empty() { targets_for_ps(r) } else { json!([]) } })); continue; }
        let o = match r.special {
            "recycle" => { let (b, n) = recycle_info(); match recycle_empty() { Ok(()) => json!({ "bytes": b, "files": n, "skipped": 0 }), Err(e) => json!({ "bytes": 0, "files": 0, "error": e }) } }
            "dns" => { let _ = util::hidden_cmd("ipconfig.exe").arg("/flushdns").output().await; json!({ "bytes": 0, "files": 0, "done": true }) }
            "clipboard" => json!({ "bytes": 0, "files": 0, "done": clipboard_clear() }),
            _ => {
                let r: &'static Rule = r;
                tauri::async_runtime::spawn_blocking(move || {
                    let (mut bytes, mut files, mut skipped) = (0u64, 0u64, 0u64);
                    for t in (r.targets)() {
                        walk(&t, &mut |p, s| if std::fs::remove_file(p).is_ok() { bytes += s; files += 1 } else { skipped += 1 });
                        if t.file.is_none() { remove_empty_dirs(&t.dir); }
                    }
                    json!({ "bytes": bytes, "files": files, "skipped": skipped })
                }).await.unwrap_or(json!({ "bytes": 0, "files": 0, "error": "Stopped" }))
            }
        };
        out.insert(r.id.clone(), o);
    }
    if !admin_jobs.is_empty() {
        progress("run", Some("System items — accept the Windows admin prompt".into()), 92);
        let x = crate::ps::run_ps(&format!("{}{ADMIN_PS}", crate::ps::arg(Value::Array(admin_jobs.clone()))), true).await;
        for jb in &admin_jobs {
            let id = jb["id"].as_str().unwrap_or("").to_string();
            let v = match &x {
                Err(e) => json!({ "bytes": 0, "files": 0, "error": e }),
                Ok(d) => { let a = &d[&id]; json!({ "bytes": a["bytes"].as_f64().unwrap_or(0.0), "files": a["files"].as_f64().unwrap_or(0.0), "skipped": a["skipped"].as_f64().unwrap_or(0.0),
                    "error": a["error"], "done": !jb["special"].as_str().unwrap_or("").is_empty() }) }
            };
            out.insert(id, v);
        }
    }
    progress("run", None, 100);
    json!({ "results": out })
}

/* =======================================================
   REGISTRY CLEANER (native)
   ======================================================= */
const REG_CATS: &[(&str, &str, &str)] = &[
    ("startup", "Startup entries", "Programs set to start with Windows whose file is gone."),
    ("uninstall", "Leftover uninstall entries", "Apps still listed in “Installed apps” but already removed."),
    ("apppaths", "Application paths", "Shortcuts Windows keeps to programs that no longer exist."),
    ("ext", "Unused file types", "File types pointing to a program type that no longer exists."),
    ("shareddll", "Missing shared DLLs", "Counters for shared files that were deleted."),
    ("mui", "Program name cache", "Cached names of programs that are gone."),
    ("installer", "Installer folders", "Install folders Windows remembers that no longer exist."),
    ("fonts", "Fonts", "Font entries whose font file is missing."),
    ("help", "Help files", "Help files that no longer exist."),
    ("sounds", "Sound events", "System sounds pointing to missing sound files."),
];
#[derive(Clone, Debug)]
struct Issue {
    id: String,
    cat: String,
    root: String,
    key: String,
    value: Option<String>,
    what: String,
    why: String,
}
fn hive(root: &str) -> RegKey {
    RegKey::predef(if root == "HKLM" { HKEY_LOCAL_MACHINE } else { HKEY_CURRENT_USER })
}
fn open(root: &str, k: &str) -> Option<RegKey> {
    hive(root).open_subkey_with_flags(k, KEY_READ | KEY_WOW64_64KEY).ok()
}
fn sval(k: &RegKey, name: &str) -> String {
    k.get_value::<String, _>(name).unwrap_or_default()
}
/// %VAR% → its value (like [Environment]::ExpandEnvironmentVariables)
pub fn expand(s: &str) -> String {
    static RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"%([^%\s]+)%").unwrap());
    RE.replace_all(s, |c: &regex::Captures| std::env::var(&c[1]).unwrap_or_else(|_| c[0].to_string())).trim().to_string()
}
static DRIVE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^[a-z]:\\").unwrap());
/// the program path inside a command line, or None
pub fn path_of(cmd: &str) -> Option<String> {
    static EXE: Lazy<Regex> = Lazy::new(|| Regex::new(r#"(?i)^([a-z]:\\.*?\.(?:exe|com|bat|cmd|dll|scr|cpl|msc|lnk|vbs|ps1))(?:$|[\s,"])"#).unwrap());
    static BARE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^[a-z]:\\[^\s,]+$").unwrap());
    static HOST: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\\(rundll32|regsvr32)\.exe$").unwrap());
    static DLL: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^([a-z]:\\.*?\.(?:dll|cpl|ocx))").unwrap());
    let c = expand(cmd);
    if c.is_empty() { return None; }
    let mut p = if let Some(rest) = c.strip_prefix('"') {
        rest.find('"').filter(|&e| e > 0).map(|e| rest[..e].to_string())
    } else if let Some(m) = EXE.captures(&c) { Some(m[1].to_string()) } else if BARE.is_match(&c) { Some(c.clone()) } else { None }?;
    if HOST.is_match(&p) {
        let at = c.to_lowercase().find(".exe")? + 4;
        let rest = c[at..].trim().trim_start_matches('"').trim();
        p = DLL.captures(rest)?[1].to_string();
    }
    DRIVE.is_match(&p).then_some(p)
}
/// true only when the drive is there but the file is not (also checks the 32-bit twin folders)
pub fn missing(p: &str) -> bool {
    if p.is_empty() || !DRIVE.is_match(p) { return false; }
    if !Path::new(&p[..3]).exists() { return false; } // drive not connected: not an issue
    if Path::new(p).exists() { return false; }
    static S32: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\\System32\\").unwrap());
    static PF: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\\Program Files\\").unwrap());
    let alt = S32.replace(p, r"\SysWOW64\").to_string();
    if alt != p && Path::new(&alt).exists() { return false; }
    let alt2 = PF.replace(p, r"\Program Files (x86)\").to_string();
    if alt2 != p && Path::new(&alt2).exists() { return false; }
    true
}
fn issue_id(root: &str, key: &str, value: &Option<String>) -> String {
    use sha1::{Digest, Sha1};
    let s = format!("{root}\\{key}|{}", value.as_deref().unwrap_or("<key>"));
    Sha1::digest(s.as_bytes()).iter().take(8).map(|b| format!("{b:02x}")).collect()
}
fn file_name(p: &str) -> String {
    p.rsplit('\\').next().unwrap_or(p).to_string()
}
fn reg_scan_native(cats: &[&str]) -> Vec<Issue> {
    let mut out = vec![];
    let mut add = |cat: &str, root: &str, key: &str, value: Option<String>, what: String, why: String| {
        out.push(Issue { id: issue_id(root, key, &value), cat: cat.into(), root: root.into(), key: key.into(), value, what, why });
    };
    let has = |c: &str| cats.contains(&c);
    let windir = e("windir");
    if has("startup") {
        for r in ["HKCU", "HKLM"] { for k in [r"Software\Microsoft\Windows\CurrentVersion\Run", r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run"] {
            let Some(key) = open(r, k) else { continue };
            for (n, _) in key.enum_values().flatten() {
                if let Some(p) = path_of(&sval(&key, &n)) { if missing(&p) { add("startup", r, k, Some(n.clone()), n, format!("File not found: {p}")); } }
            }
        } }
    }
    if has("apppaths") {
        for (r, k) in [("HKCU", r"Software\Microsoft\Windows\CurrentVersion\App Paths"), ("HKLM", r"Software\Microsoft\Windows\CurrentVersion\App Paths"), ("HKLM", r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths")] {
            let Some(key) = open(r, k) else { continue };
            for s in key.enum_keys().flatten() {
                let Ok(sk) = key.open_subkey_with_flags(&s, KEY_READ) else { continue };
                if let Some(p) = path_of(&sval(&sk, "")) { if missing(&p) { add("apppaths", r, &format!("{k}\\{s}"), None, s.clone(), format!("File not found: {p}")); } }
            }
        }
    }
    if has("uninstall") {
        for (r, k) in [("HKCU", r"Software\Microsoft\Windows\CurrentVersion\Uninstall"), ("HKLM", r"Software\Microsoft\Windows\CurrentVersion\Uninstall"), ("HKLM", r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall")] {
            let Some(key) = open(r, k) else { continue };
            for s in key.enum_keys().flatten() {
                let Ok(sk) = key.open_subkey_with_flags(&s, KEY_READ) else { continue };
                if sk.get_value::<u32, _>("SystemComponent").ok() == Some(1) { continue; }
                let u = sval(&sk, "UninstallString");
                if u.is_empty() || u.to_lowercase().contains("msiexec") { continue; }
                let Some(p) = path_of(&u) else { continue };
                if !missing(&p) { continue; }
                let loc = expand(&sval(&sk, "InstallLocation"));
                if !loc.is_empty() && Path::new(&loc).exists() { continue; }
                let name = sval(&sk, "DisplayName");
                add("uninstall", r, &format!("{k}\\{s}"), None, if name.is_empty() { s.clone() } else { name }, format!("Uninstaller not found: {p}"));
            }
        }
    }
    if has("shareddll") {
        for k in [r"Software\Microsoft\Windows\CurrentVersion\SharedDLLs", r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\SharedDLLs"] {
            let Some(key) = open("HKLM", k) else { continue };
            for (n, _) in key.enum_values().flatten() {
                let p = expand(&n);
                if DRIVE.is_match(&p) && missing(&p) { add("shareddll", "HKLM", k, Some(n.clone()), file_name(&p), format!("File not found: {p}")); }
            }
        }
    }
    if has("mui") {
        static MUI: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^([a-z]:\\.*?\.(?:exe|dll|com))\.").unwrap());
        let k = r"Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache";
        if let Some(key) = open("HKCU", k) {
            for (n, _) in key.enum_values().flatten() {
                if let Some(c) = MUI.captures(&n) { let p = c[1].to_string(); if missing(&p) { add("mui", "HKCU", k, Some(n.clone()), file_name(&p), format!("File not found: {p}")); } }
            }
        }
    }
    if has("ext") {
        let k = r"Software\Classes";
        if let Some(key) = open("HKCU", k) {
            for s in key.enum_keys().flatten() {
                if !s.starts_with('.') { continue; }
                let Ok(sk) = key.open_subkey_with_flags(&s, KEY_READ) else { continue };
                if sk.query_info().map(|i| i.sub_keys > 0).unwrap_or(true) { continue; }
                let prog = sval(&sk, "");
                if prog.is_empty() { continue; }
                if open("HKCU", &format!(r"Software\Classes\{prog}")).is_some() || open("HKLM", &format!(r"Software\Classes\{prog}")).is_some() { continue; }
                add("ext", "HKCU", &format!("{k}\\{s}"), None, s.clone(), format!("Points to missing program type: {prog}"));
            }
        }
    }
    if has("installer") {
        let k = r"Software\Microsoft\Windows\CurrentVersion\Installer\Folders";
        if let Some(key) = open("HKLM", k) {
            for (n, _) in key.enum_values().flatten() {
                let p = expand(&n);
                if DRIVE.is_match(&p) && missing(&p) { add("installer", "HKLM", k, Some(n.clone()), p, "Folder not found".into()); }
            }
        }
    }
    if has("fonts") {
        let k = r"Software\Microsoft\Windows NT\CurrentVersion\Fonts";
        let user_fonts = j(&e("LOCALAPPDATA"), &["Microsoft", "Windows", "Fonts"]);
        for r in ["HKLM", "HKCU"] {
            let Some(key) = open(r, k) else { continue };
            for (n, _) in key.enum_values().flatten() {
                let dv = expand(&sval(&key, &n));
                if dv.is_empty() { continue; }
                let ok = if DRIVE.is_match(&dv) { !missing(&dv) } else { j(&windir, &["Fonts", &dv]).exists() || user_fonts.join(&dv).exists() };
                if !ok { add("fonts", r, k, Some(n.clone()), n, format!("Font file not found: {dv}")); }
            }
        }
    }
    if has("help") {
        for k in [r"Software\Microsoft\Windows\Help", r"Software\Microsoft\Windows\HTML Help", r"Software\WOW6432Node\Microsoft\Windows\Help", r"Software\WOW6432Node\Microsoft\Windows\HTML Help"] {
            let Some(key) = open("HKLM", k) else { continue };
            for (n, _) in key.enum_values().flatten() {
                let dv = expand(&sval(&key, &n));
                if !DRIVE.is_match(&dv) { continue; }
                let p = Path::new(&dv).join(&n).display().to_string();
                if missing(&p) { add("help", "HKLM", k, Some(n.clone()), n, format!("Help file not found: {p}")); }
            }
        }
    }
    if has("sounds") {
        let base = r"AppEvents\Schemes\Apps";
        if let Some(apps) = open("HKCU", base) {
            for a in apps.enum_keys().flatten() {
                let Ok(ak) = apps.open_subkey_with_flags(&a, KEY_READ) else { continue };
                for ev in ak.enum_keys().flatten() {
                    let Ok(ck) = ak.open_subkey_with_flags(format!(r"{ev}\.Current"), KEY_READ) else { continue };
                    let mut dv = expand(&sval(&ck, ""));
                    if dv.is_empty() { continue; }
                    if !DRIVE.is_match(&dv) { dv = j(&windir, &["Media", &dv]).display().to_string(); }
                    if missing(&dv) { add("sounds", "HKCU", &format!(r"{base}\{a}\{ev}\.Current"), Some(String::new()), ev.clone(), format!("Sound file not found: {dv}")); }
                }
            }
        }
    }
    out
}

fn reg_dir() -> PathBuf {
    dirs::document_dir().unwrap_or_else(util::data_dir).join("The Windows Book").join("Registry backups")
}
fn ign_file() -> PathBuf {
    util::data_file("registry-ignore.json")
}
fn read_ignore() -> HashSet<String> {
    std::fs::read_to_string(ign_file()).ok().and_then(|s| serde_json::from_str::<Vec<String>>(&s).ok()).unwrap_or_default().into_iter().collect()
}
static LAST: Lazy<Mutex<HashMap<String, Issue>>> = Lazy::new(|| Mutex::new(HashMap::new()));

/// export each affected key with reg.exe into ONE .reg file (UTF-16, like regedit). Err = nothing is changed.
async fn backup(items: &[Issue], dest: &Path) -> Result<(), String> {
    let full = |r: &str| if r == "HKLM" { "HKEY_LOCAL_MACHINE" } else { "HKEY_CURRENT_USER" };
    let keys: Vec<String> = items.iter().map(|i| format!("{}\\{}", full(&i.root), i.key)).collect::<HashSet<_>>().into_iter().collect();
    let tmp = util::data_dir().join(format!("reg-export-{}", util::now_ms()));
    std::fs::create_dir_all(&tmp).map_err(|_| "Could not make the backup")?;
    let mut text = String::from("Windows Registry Editor Version 5.00\r\n");
    for (n, k) in keys.iter().enumerate() {
        let f = tmp.join(format!("k{n}.reg"));
        let ok = util::hidden_cmd("reg.exe").arg("export").arg(k).arg(&f).arg("/y").output().await.map(|o| o.status.success()).unwrap_or(false);
        if !ok { continue; }
        if let Ok(b) = std::fs::read(&f) {
            let u: Vec<u16> = b.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
            let t = String::from_utf16_lossy(&u);
            let t = t.trim_start_matches('\u{feff}');
            let t = t.strip_prefix("Windows Registry Editor Version 5.00").unwrap_or(t).trim_start_matches(['\r', '\n']);
            text.push_str("\r\n");
            text.push_str(t);
        }
    }
    let _ = std::fs::remove_dir_all(&tmp);
    std::fs::create_dir_all(dest.parent().ok_or("bad path")?).map_err(|_| "Could not make the backup folder")?;
    let mut bytes = vec![0xFF, 0xFE];
    for u in text.encode_utf16() { bytes.extend(u.to_le_bytes()); }
    std::fs::write(dest, bytes).map_err(|_| "Could not save the backup, nothing was changed".to_string())
}
fn delete_hkcu(i: &Issue) -> Result<(), String> {
    let base = RegKey::predef(HKEY_CURRENT_USER);
    match &i.value {
        Some(v) => {
            let k = base.open_subkey_with_flags(&i.key, KEY_SET_VALUE).map_err(|_| "Already gone")?;
            k.delete_value(v).or_else(|e| if e.kind() == std::io::ErrorKind::NotFound { Ok(()) } else { Err(e) }).map_err(|e| e.to_string())
        }
        None => {
            let (parent, leaf) = i.key.rsplit_once('\\').ok_or("Bad key")?;
            let p = base.open_subkey_with_flags(parent, KEY_ALL_ACCESS).map_err(|_| "Already gone")?;
            p.delete_subkey_all(leaf).map_err(|e| e.to_string())
        }
    }
}
const HKLM_FIX_PS: &str = r"$ErrorActionPreference = 'Stop'
$HKLM = [Microsoft.Win32.RegistryKey]::OpenBaseKey('LocalMachine', 'Registry64')
$res = @()
foreach ($i in $A) {
  try {
    if ($i.value -ne $null) {
      $k = $HKLM.OpenSubKey($i.key, $true); if (-not $k) { throw 'Already gone' }
      $k.DeleteValue([string]$i.value, $false); $k.Close()
    } else {
      $cut = $i.key.LastIndexOf('\'); $parent = $HKLM.OpenSubKey($i.key.Substring(0, $cut), $true)
      if (-not $parent) { throw 'Already gone' }
      $parent.DeleteSubKeyTree($i.key.Substring($cut + 1), $false); $parent.Close()
    }
    $res += [pscustomobject]@{ id = $i.id; ok = $true }
  } catch { $res += [pscustomobject]@{ id = $i.id; ok = $false; msg = $_.Exception.Message } }
}
ConvertTo-Json -InputObject @{ results = @($res) } -Depth 3 -Compress | Out-File -Encoding utf8 '__OUT__'";

/* ---------- commands ---------- */
fn ids_of(x: &Value) -> Vec<String> {
    x.as_array().map(|a| a.iter().filter_map(|i| i.as_str()).filter(|i| rule_by_id(i).is_some()).take(200).map(String::from).collect()).unwrap_or_default()
}
#[tauri::command]
pub fn clean_rules() -> Value {
    let mut v: Vec<&Rule> = RULES.iter().collect();
    v.sort_by_key(|r| GROUP_ORDER.iter().position(|g| *g == r.group).unwrap_or(99));
    json!({ "rules": v.iter().map(|r| json!({ "id": r.id, "group": r.group, "name": r.name, "desc": r.desc, "def": r.def, "admin": r.admin, "warn": r.warn, "closes": r.closes, "present": present(r), "tab": if r.group == "Windows" || r.group == "System" { "windows" } else { "apps" } })).collect::<Vec<_>>(),
        "groups": GROUP_ORDER, "windows": true })
}
#[tauri::command]
pub async fn clean_analyze(list: Value) -> Result<Value, String> {
    let _g = util::single("cleaner")?;
    let ids = ids_of(&list);
    tauri::async_runtime::spawn_blocking(move || analyze(&ids)).await.map_err(|_| "Stopped".to_string())
}
#[tauri::command]
pub async fn clean_run(list: Value) -> Result<Value, String> {
    let _g = util::single("cleaner")?;
    Ok(run_clean(ids_of(&list)).await)
}
#[tauri::command]
pub fn reg_cats() -> Value {
    json!({ "cats": REG_CATS.iter().map(|(a, b, c)| json!([a, b, c])).collect::<Vec<_>>() })
}
#[tauri::command]
pub async fn reg_scan(cats: Value) -> Result<Value, String> {
    let _g = util::single("regclean")?;
    let ok: Vec<&'static str> = cats.as_array().map(|a| a.iter().filter_map(|c| c.as_str()).filter_map(|c| REG_CATS.iter().find(|x| x.0 == c).map(|x| x.0)).collect()).unwrap_or_default();
    if ok.is_empty() { return Ok(json!({ "issues": [] })); }
    let found = tauri::async_runtime::spawn_blocking(move || reg_scan_native(&ok)).await.map_err(|_| "Stopped".to_string())?;
    let ign = read_ignore();
    let mut last = LAST.lock().map_err(|_| "Busy")?;
    last.clear();
    let mut issues = vec![];
    for it in found {
        if ign.contains(&it.id) || last.contains_key(&it.id) { continue; }
        let where_ = format!("{}\\{}{}", it.root, it.key, it.value.as_ref().map(|v| format!(" → {}", if v.is_empty() { "(default)" } else { v })).unwrap_or_default());
        issues.push(json!({ "id": it.id, "cat": it.cat, "root": it.root, "what": it.what, "why": it.why, "where": where_ }));
        last.insert(it.id.clone(), it);
    }
    Ok(json!({ "issues": issues }))
}
#[tauri::command]
pub async fn reg_fix(list: Value) -> Result<Value, String> {
    let _g = util::single("regclean")?;
    let items: Vec<Issue> = {
        let last = LAST.lock().map_err(|_| "Busy")?;
        list.as_array().map(|a| a.iter().filter_map(|i| i.as_str()).filter_map(|i| last.get(i).cloned()).collect()).unwrap_or_default()
    };
    if items.is_empty() { return Ok(json!({ "error": "Scan again first" })); }
    let stamp = chrono::Local::now().format("%Y-%m-%d %H-%M").to_string();
    let dest = reg_dir().join(format!("Registry backup {stamp}.reg"));
    if let Err(e) = backup(&items, &dest).await { return Ok(json!({ "error": e })); }
    let mut res: Vec<Value> = items.iter().filter(|i| i.root == "HKCU").map(|i| match delete_hkcu(i) {
        Ok(()) => json!({ "id": i.id, "ok": true }), Err(m) => json!({ "id": i.id, "ok": false, "msg": m }),
    }).collect();
    let lm: Vec<Value> = items.iter().filter(|i| i.root == "HKLM").map(|i| json!({ "id": i.id, "key": i.key, "value": i.value })).collect();
    if !lm.is_empty() {
        match crate::ps::run_ps(&format!("{}{HKLM_FIX_PS}", crate::ps::arg(Value::Array(lm.clone()))), true).await {
            Ok(d) => match &d["results"] { Value::Array(a) => res.extend(a.iter().cloned()), o @ Value::Object(_) => res.push(o.clone()), _ => {} },
            Err(e) => res.extend(lm.iter().map(|x| json!({ "id": x["id"], "ok": false, "msg": e }))),
        }
    }
    if let Ok(mut last) = LAST.lock() { for x in &res { if x["ok"].as_bool() == Some(true) { last.remove(x["id"].as_str().unwrap_or("")); } } }
    let fixed = res.iter().filter(|x| x["ok"].as_bool() == Some(true)).count();
    Ok(json!({ "fixed": fixed, "failed": res.len() - fixed, "results": res, "backup": dest.file_name().map(|x| x.to_string_lossy().to_string()) }))
}
#[tauri::command]
pub fn reg_ignore(id: Value) -> bool {
    let Some(id) = id.as_str() else { return false };
    let Ok(mut last) = LAST.lock() else { return false };
    if last.remove(id).is_none() { return false; }
    let mut s: Vec<String> = read_ignore().into_iter().collect();
    s.push(id.to_string());
    let _ = util::write_atomic(&ign_file(), serde_json::to_string(&s).unwrap_or_default().as_bytes());
    true
}
#[tauri::command]
pub fn reg_backups() -> Value {
    let mut v: Vec<Value> = std::fs::read_dir(reg_dir()).map(|r| r.flatten().filter(|x| x.file_name().to_string_lossy().to_lowercase().ends_with(".reg")).map(|x| {
        let m = x.metadata().ok();
        let at = m.as_ref().and_then(|m| m.modified().ok()).and_then(|t| t.duration_since(SystemTime::UNIX_EPOCH).ok()).map(|d| d.as_millis() as f64).unwrap_or(0.0);
        json!({ "name": x.file_name().to_string_lossy(), "at": at, "kb": m.map(|m| (m.len() as f64 / 1024.0).round().max(1.0)).unwrap_or(0.0) })
    }).collect()).unwrap_or_default();
    v.sort_by(|a, b| b["at"].as_f64().unwrap_or(0.0).total_cmp(&a["at"].as_f64().unwrap_or(0.0)));
    v.truncate(30);
    Value::Array(v)
}
#[tauri::command]
pub async fn reg_restore(name: Value) -> Result<Value, String> {
    let _g = util::single("regclean")?;
    static OK: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^[\w .()-]+\.reg$").unwrap());
    let Some(name) = name.as_str().filter(|n| OK.is_match(n) && !n.contains("..")) else { return Ok(json!({ "error": "Invalid" })) };
    let f = reg_dir().join(name);
    let Ok(b) = std::fs::read(&f) else { return Ok(json!({ "error": "That backup is gone" })) };
    let u: Vec<u16> = b.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
    let elevated = String::from_utf16_lossy(&u).to_uppercase().contains("HKEY_LOCAL_MACHINE");
    let ok = if elevated {
        let s = format!("{}& reg.exe import $A.p 2>$null | Out-Null\n@{{ ok = ($LASTEXITCODE -eq 0) }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "p": f.display().to_string() })));
        match crate::ps::run_ps(&s, true).await { Ok(d) => d["ok"].as_bool() == Some(true), Err(e) => return Ok(json!({ "error": e })) }
    } else {
        util::hidden_cmd("reg.exe").arg("import").arg(&f).output().await.map(|o| o.status.success()).unwrap_or(false)
    };
    Ok(if ok { json!({ "ok": true }) } else { json!({ "error": "Windows could not import that backup" }) })
}
#[tauri::command]
pub fn reg_open_backups(app: AppHandle) -> bool {
    let d = reg_dir();
    let _ = std::fs::create_dir_all(&d);
    let _ = app.opener().open_path(d.display().to_string(), None::<&str>);
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn paths() {
        assert_eq!(path_of(r#""C:\Program Files\X\x.exe" --hide"#).as_deref(), Some(r"C:\Program Files\X\x.exe"));
        assert_eq!(path_of(r"C:\Tools\a b\run.exe -q").as_deref(), Some(r"C:\Tools\a b\run.exe"));
        assert_eq!(path_of(r"C:\Windows\System32\rundll32.exe C:\X\y.dll,Entry").as_deref(), Some(r"C:\X\y.dll"));
        assert_eq!(path_of("notepad.exe"), None);
        assert!(!missing(r"Q:\nope\x.exe") || !Path::new("Q:\\").exists());
        assert!(missing(r"C:\Windows\twb-does-not-exist.exe"));
        assert!(!missing(r"C:\Windows\System32\notepad.exe"));
    }
    #[test]
    fn safe_dirs() {
        assert!(!safe_dir(Path::new("C:\\")));
        assert!(!safe_dir(Path::new(r"C:\Users")));
        assert!(!safe_dir(Path::new(r"D:\Games\cache")));
        assert!(safe_dir(&PathBuf::from(e("LOCALAPPDATA")).join("Temp")));
        assert!(!safe_dir(&PathBuf::from(e("LOCALAPPDATA")).join(r"..\..\Documents")));
        assert_eq!(issue_id("HKCU", r"Software\X", &None).len(), 16);
    }
    /// cargo test --lib live_cleaner -- --ignored --nocapture
    #[test]
    #[ignore]
    fn live_cleaner() {
        let t = std::time::Instant::now();
        let all: Vec<&str> = REG_CATS.iter().map(|c| c.0).collect();
        let found = reg_scan_native(&all);
        println!("registry scan: {} issues in {:?}", found.len(), t.elapsed());
        for i in found.iter().take(5) { println!("  {} {}\\{} {:?} — {}", i.cat, i.root, i.key, i.value, i.why); }
        let t = std::time::Instant::now();
        let ids: Vec<String> = RULES.iter().map(|r| r.id.clone()).collect();
        let a = analyze(&ids);
        let total: f64 = a["results"].as_object().unwrap().values().map(|v| v["bytes"].as_f64().unwrap_or(0.0)).sum();
        println!("analyze {} rules: {:.1} MB in {:?}", ids.len(), total / 1048576.0, t.elapsed());
        println!("recycle bin: {:?}", recycle_info());
    }
}
