//! Game library + playtime. (Rust port of games.js)
//! - Steam games: hours + last played from Steam's own files (userdata/<id>/config/localconfig.vdf),
//!   covers from Steam's local library cache (served to the page by twbimg://, see lib.rs).
//! - Other games: you pick the .exe and the book counts the time while it runs.
//! - It does not matter HOW a game is started: the book watches for the game's own programs, learns
//!   the other programs in the game's folder (launcher → game hand-off), and adds time for Steam games
//!   started outside Steam on top of Steam's hours.
//!
//! Faster than the Electron version: the running-program list is one Toolhelp snapshot, and each
//! running game program is watched by a small thread that Windows wakes the moment it closes
//! (the old version started a PowerShell per program).

use crate::util::{self, cut};
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

pub struct Running {
    pub name: String,
    pub since: u64,
}

/* ---------- the library (games.json, same format as before) ---------- */
struct Db {
    games: Vec<Value>,
    dirty: bool,
}
static DB: Lazy<Mutex<Db>> = Lazy::new(|| {
    let v: Value = std::fs::read_to_string(util::data_file("games.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(json!({}));
    let games: Vec<Value> = v["games"].as_array().cloned().unwrap_or_default().into_iter().filter(|g| g.is_object()).collect();
    let (games, merged) = merge_dupes(games);
    let mut db = Db { games, dirty: false };
    if merged { save(&mut db); }
    Mutex::new(db)
});
/// what makes two library entries the same game: the Steam app, or the same program
fn game_key(g: &Value) -> String {
    if s(g, "kind") == "steam" { return format!("steam:{}", s(g, "appid")); }
    let exe = s(g, "exe").replace('/', "\\").to_lowercase();
    if exe.is_empty() { format!("id:{}", s(g, "id")) } else { format!("exe:{exe}") }
}
fn merge_dupes(games: Vec<Value>) -> (Vec<Value>, bool) {
    let mut out: Vec<Value> = vec![];
    let mut merged = false;
    for g in games {
        let k = game_key(&g);
        if let Some(first) = out.iter_mut().find(|x| game_key(x) == k) {
            // keep the first one; add the other's counted time and sessions to it
            first["tracked"] = json!(f(first, "tracked") + f(&g, "tracked"));
            first["outside"] = json!(f(first, "outside") + f(&g, "outside"));
            first["manualHours"] = json!(f(first, "manualHours").max(f(&g, "manualHours")));
            first["lastPlayed"] = json!(f(first, "lastPlayed").max(f(&g, "lastPlayed")));
            let mut ses = first["sessions"].as_array().cloned().unwrap_or_default();
            ses.extend(g["sessions"].as_array().cloned().unwrap_or_default());
            ses.sort_by(|a, b| f(b, "start").partial_cmp(&f(a, "start")).unwrap_or(std::cmp::Ordering::Equal));
            ses.dedup_by(|a, b| f(a, "start") == f(b, "start"));
            first["sessions"] = json!(ses.into_iter().take(500).collect::<Vec<_>>());
            for key in ["plat", "platId", "folder", "icon", "cover"] { if s(first, key).is_empty() && !s(&g, key).is_empty() { first[key] = g[key].clone(); } }
            merged = true;
        } else { out.push(g); }
    }
    (out, merged)
}
fn save(db: &mut Db) {
    let body = json!({ "games": db.games }).to_string();
    if util::write_atomic(&util::data_file("games.json"), body.as_bytes()).is_ok() { db.dirty = false; }
}
fn now() -> f64 {
    util::now_ms() as f64
}
fn uid() -> String {
    let r: u32 = (util::now_ms() as u32).wrapping_mul(2654435761) ^ std::process::id();
    format!("{}{:x}", radix36(util::now_ms()), r & 0xfffff)
}
fn radix36(mut n: u64) -> String {
    let mut s = vec![];
    while n > 0 { s.push(b"0123456789abcdefghijklmnopqrstuvwxyz"[(n % 36) as usize]); n /= 36; }
    s.reverse();
    String::from_utf8(s).unwrap_or_default()
}
fn s<'a>(g: &'a Value, k: &str) -> &'a str {
    g.get(k).and_then(Value::as_str).unwrap_or("")
}
fn f(g: &Value, k: &str) -> f64 {
    g.get(k).and_then(Value::as_f64).unwrap_or(0.0)
}

/* ---------- Valve KeyValues (.vdf / .acf) parser ---------- */
pub fn parse_vdf(txt: &str) -> Value {
    let c: Vec<char> = txt.chars().collect();
    let mut i = 0usize;
    fn skip(c: &[char], i: &mut usize) {
        while *i < c.len() {
            match c[*i] {
                ' ' | '\t' | '\n' | '\r' => *i += 1,
                '/' if c.get(*i + 1) == Some(&'/') => { while *i < c.len() && c[*i] != '\n' { *i += 1; } }
                _ => break,
            }
        }
    }
    fn string(c: &[char], i: &mut usize) -> String {
        let mut s = String::new();
        if c.get(*i) == Some(&'"') {
            *i += 1;
            while *i < c.len() && c[*i] != '"' {
                if c[*i] == '\\' && *i + 1 < c.len() { s.push(c[*i + 1]); *i += 2; continue; }
                s.push(c[*i]); *i += 1;
            }
            *i += 1;
            return s;
        }
        while *i < c.len() && !c[*i].is_whitespace() && !matches!(c[*i], '{' | '}' | '"') { s.push(c[*i]); *i += 1; }
        s
    }
    fn obj(c: &[char], i: &mut usize, depth: usize) -> Value {
        let mut o = serde_json::Map::new();
        loop {
            skip(c, i);
            if *i >= c.len() { return Value::Object(o); }
            if c[*i] == '}' { *i += 1; return Value::Object(o); }
            let before = *i;
            let k = string(c, i).to_lowercase();
            skip(c, i);
            if c.get(*i) == Some(&'{') {
                *i += 1;
                let v = if depth < 64 { obj(c, i, depth + 1) } else { Value::Null };
                o.insert(k, v);
            } else {
                let v = string(c, i);
                o.insert(k, Value::String(v));
            }
            if *i == before { *i += 1; } // never loop on a stray character
        }
    }
    obj(&c, &mut i, 0)
}
fn read_vdf(p: &Path) -> Option<Value> {
    let t = std::fs::read(p).ok()?;
    if t.len() > 64 * 1024 * 1024 { return None; }
    Some(parse_vdf(&String::from_utf8_lossy(&t)))
}

/* ---------- Steam ---------- */
fn steam_key() -> Option<winreg::RegKey> {
    winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER).open_subkey(r"Software\Valve\Steam").ok()
}
static STEAM_ROOT: Lazy<Option<PathBuf>> = Lazy::new(|| {
    let reg: Option<String> = steam_key().and_then(|k| k.get_value("SteamPath").ok());
    let home = dirs::home_dir().map(|h| h.join(".steam").join("steam"));
    [reg.map(|p| PathBuf::from(p.replace('/', "\\"))), Some(PathBuf::from(r"C:\Program Files (x86)\Steam")), Some(PathBuf::from(r"C:\Program Files\Steam")), home]
        .into_iter().flatten().find(|g| g.join("steamapps").is_dir())
});
/// the same folder, however it is written (Windows ignores upper/lower case and / vs \)
fn same_dir(a: &Path, b: &Path) -> bool {
    let n = |p: &Path| p.display().to_string().replace('/', "\\").trim_end_matches('\\').to_lowercase();
    n(a) == n(b)
}
fn steam_libraries() -> Vec<PathBuf> {
    let Some(root) = STEAM_ROOT.clone() else { return vec![] };
    let mut libs = vec![root.clone()];
    if let Some(v) = read_vdf(&root.join("steamapps").join("libraryfolders.vdf")) {
        let lf = v.get("libraryfolders").or_else(|| v.get("libraryfolder")).cloned().unwrap_or(Value::Null);
        if let Some(o) = lf.as_object() {
            for val in o.values() {
                let p = match val { Value::String(x) if x.contains(['\\', '/']) => Some(x.clone()), Value::Object(_) => val["path"].as_str().map(String::from), _ => None };
                if let Some(p) = p { let p = PathBuf::from(p); if !libs.iter().any(|l| same_dir(l, &p)) { libs.push(p); } }
            }
        }
    }
    libs.into_iter().filter(|l| l.join("steamapps").is_dir()).collect()
}
fn manifests() -> Vec<Value> {
    let mut out = vec![];
    let mut libs = steam_libraries();
    for d in plat_dirs_list("steam") {
        let p = PathBuf::from(&d);
        let lib = if p.file_name().is_some_and(|n| n.to_string_lossy().eq_ignore_ascii_case("steamapps")) { p.parent().map(Path::to_path_buf).unwrap_or(p) } else { p };
        if !libs.iter().any(|l| same_dir(l, &lib)) { libs.push(lib); }
    }
    for lib in libs {
        let dir = lib.join("steamapps");
        let Ok(rd) = std::fs::read_dir(&dir) else { continue };
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            let ok = n.starts_with("appmanifest_") && n.ends_with(".acf") && n[12..n.len() - 4].chars().all(|c| c.is_ascii_digit());
            if !ok { continue; }
            if let Some(a) = read_vdf(&e.path()) {
                let mut st = a["appstate"].clone();
                if st.is_object() { st["_dir"] = json!(dir.display().to_string()); out.push(st); }
            }
        }
    }
    out
}
static NOT_GAMES: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)redistributable|steamworks common|steam linux runtime|proton|steamvr|wallpaper engine|soundtrack").unwrap());
fn steam_installed() -> Vec<(String, String)> {
    let mut v: Vec<(String, String)> = manifests().iter()
        .filter(|s| !s["appid"].is_null() && !s["name"].is_null() && !NOT_GAMES.is_match(s["name"].as_str().unwrap_or("")))
        .map(|s| (cut(&s["appid"], 12), cut(&s["name"], 200))).collect();
    let mut seen = HashSet::new();
    v.retain(|x| seen.insert(x.0.clone()));      // one game once, even if two libraries list it
    v.sort_by_key(|x| x.1.to_lowercase());
    v
}

/// playtime per appid, merged across all Steam accounts on this PC (cached until the files change)
static PT: Lazy<Mutex<(String, HashMap<String, (f64, f64, f64)>)>> = Lazy::new(|| Mutex::new((String::new(), HashMap::new())));
fn steam_playtime() -> HashMap<String, (f64, f64, f64)> {
    let Some(root) = STEAM_ROOT.clone() else { return HashMap::new() };
    let files: Vec<PathBuf> = std::fs::read_dir(root.join("userdata")).map(|rd| rd.flatten().map(|u| u.path().join("config").join("localconfig.vdf")).filter(|f| f.is_file()).collect()).unwrap_or_default();
    let key = files.iter().map(|f| format!("{}{:?}", f.display(), std::fs::metadata(f).and_then(|m| m.modified()).ok())).collect::<Vec<_>>().join("|");
    if let Ok(c) = PT.lock() { if c.0 == key { return c.1.clone(); } }
    let mut map: HashMap<String, (f64, f64, f64)> = HashMap::new();
    for fl in &files {
        let Some(v) = read_vdf(fl) else { continue };
        let Some(apps) = v["userlocalconfigstore"]["software"]["valve"]["steam"]["apps"].as_object().cloned() else { continue };
        for (id, a) in apps {
            let p = |k: &str| a[k].as_str().and_then(|x| x.parse::<f64>().ok()).unwrap_or(0.0);
            let e = map.entry(id).or_insert((0.0, 0.0, 0.0));
            e.0 = e.0.max(p("playtime"));
            e.1 = e.1.max(p("lastplayed"));
            e.2 = e.2.max(p("playtime2wks"));
        }
    }
    if let Ok(mut c) = PT.lock() { *c = (key, map.clone()); }
    map
}
/// the cover file for a Steam app id (only ever inside Steam's library cache)
pub fn steam_cover_file(appid: &str) -> Option<PathBuf> {
    if appid.is_empty() || appid.len() > 10 || !appid.chars().all(|c| c.is_ascii_digit()) { return None; }
    let lc = STEAM_ROOT.as_ref()?.join("appcache").join("librarycache");
    for t in [lc.join(format!("{appid}_library_600x900.jpg")), lc.join(appid).join("library_600x900.jpg")] {
        if t.is_file() { return Some(t); }
    }
    std::fs::read_dir(lc.join(appid)).ok()?.flatten().map(|e| e.path().join("library_600x900.jpg")).find(|f| f.is_file())
}
fn steam_running_app() -> u64 {
    steam_key().and_then(|k| k.get_value::<u32, _>("RunningAppID").ok()).unwrap_or(0) as u64
}

/* ---------- which programs belong to a game ---------- */
pub(crate) static NOT_GAME_EXE: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)(crash|report|error|setup|install|redist|uninst|unins\d|update|prereq|launcher|helper|anticheat|easyanticheat|battleye|beservice|cefprocess|webengine|webhelper|browser|bugsplat|sentry|dxsetup|dotnet|service|agent|vcredist|ue4prereq|dumper|benchmark|config|settings|editor|server|pbsvc|gamesessionmonitor)").unwrap());
pub(crate) static SKIP_DIR: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)^(redist|_commonredist|directx|vcredist|dotnet|support|tools|easyanticheat|battleye|__installer|installer|prereq)").unwrap());
pub fn is_broad_dir(dir: &Path) -> bool {
    let d = dir.display().to_string().to_lowercase().replace('/', "\\").trim_end_matches('\\').to_string();
    if d.len() <= 2 || d.split('\\').filter(|x| !x.is_empty()).count() < 3 { return true; }
    let home = dirs::home_dir().map(|h| h.display().to_string().to_lowercase()).unwrap_or_default();
    let broad = [home.clone(), format!("{home}\\desktop"), format!("{home}\\downloads"), format!("{home}\\documents"),
        r"c:\program files".into(), r"c:\program files (x86)".into(), r"c:\windows".into()];
    static END: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"\\(steamapps\\common|epic games|games|xboxgames|program files( \(x86\))?)$").unwrap());
    broad.contains(&d) || END.is_match(&d)
}
fn scan_exes(dir: &Path) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    let mut seen = 0usize;
    fn walk(d: &Path, lvl: u32, out: &mut Vec<String>, seen: &mut usize) {
        let Ok(rd) = std::fs::read_dir(d) else { return };
        for e in rd.flatten() {
            *seen += 1;
            if *seen > 4000 || out.len() >= 40 { return; }
            let n = e.file_name().to_string_lossy().to_string();
            let Ok(ft) = e.file_type() else { continue };
            if ft.is_file() && n.to_lowercase().ends_with(".exe") && !NOT_GAME_EXE.is_match(&n) {
                let l = n.to_lowercase();
                if !out.contains(&l) { out.push(l); }
            } else if ft.is_dir() && lvl < 3 && !SKIP_DIR.is_match(&n) {
                walk(&e.path(), lvl + 1, out, seen);
            }
        }
    }
    walk(dir, 0, &mut out, &mut seen);
    out
}
/// the game's main folder from where its .exe sits: K:\Epic Games\Library\Fortnite\FortniteGame\Binaries\Win64 → K:\Epic Games\Library\Fortnite
pub fn root_from_exe(exe: &Path) -> Option<PathBuf> {
    let start = exe.parent()?.to_path_buf();
    let ok = |d: &Path| d.is_dir() && !is_broad_dir(d);
    // a launcher marks the main folder: Epic (.egstore), Steam (…\steamapps\common\<game>), GOG (goggame-*.info)
    let mut d = start.clone();
    for _ in 0..7 {
        if d.join(".egstore").is_dir() && ok(&d) { return Some(d); }
        if let Some(p) = d.parent() {
            let pn = p.file_name().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
            let gp = p.parent().and_then(|g| g.file_name()).map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
            if pn == "common" && gp == "steamapps" { return ok(&d).then_some(d); }
            d = p.to_path_buf();
        } else { break; }
    }
    // otherwise step out of the usual program sub-folders (Binaries\Win64, bin\x64 …) and Unreal's <Name>Game folder
    static BIN: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)^(binaries|binary|bin|bin32|bin64|win32|win64|wingdk|x64|x86|x86_64|amd64|release|shipping|game|client)$").unwrap());
    let mut d = start;
    loop {
        let name = d.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
        let Some(p) = d.parent().map(Path::to_path_buf) else { break };
        if !ok(&p) { break; }
        let unreal = name.to_lowercase().ends_with("game") && name.len() > 4 && (p.join("Engine").is_dir() || p.join(".egstore").is_dir()
            || p.file_name().is_some_and(|pn| name.to_lowercase().starts_with(&pn.to_string_lossy().to_lowercase().replace(' ', ""))));
        if BIN.is_match(&name) || unreal { d = p; } else { break; }
    }
    ok(&d).then_some(d)
}
/// the folder that holds the whole game (what "size on disk" counts)
fn game_root(g: &Value) -> Option<PathBuf> {
    if s(g, "kind") == "steam" { return steam_install_dir(s(g, "appid")); }
    let f = PathBuf::from(s(g, "folder"));
    if !s(g, "folder").is_empty() && f.is_dir() && !is_broad_dir(&f) { return Some(f); }
    if s(g, "exe").is_empty() { return None; }
    root_from_exe(Path::new(s(g, "exe")))
}
/// the game program inside a folder you picked: the biggest .exe, preferring one named like the folder (…-Shipping, Win64)
pub(crate) fn best_exe(dir: &Path) -> Option<PathBuf> {
    let mut found: Vec<(PathBuf, u64, u32)> = vec![];
    let mut seen = 0usize;
    fn walk(d: &Path, lvl: u32, out: &mut Vec<(PathBuf, u64, u32)>, seen: &mut usize) {
        let Ok(rd) = std::fs::read_dir(d) else { return };
        for e in rd.flatten() {
            *seen += 1;
            if *seen > 40_000 { return; }
            let n = e.file_name().to_string_lossy().to_string();
            let Ok(ft) = e.file_type() else { continue };
            if ft.is_file() && n.to_lowercase().ends_with(".exe") {
                out.push((e.path(), e.metadata().map(|m| m.len()).unwrap_or(0), lvl));
            } else if ft.is_dir() && lvl < 7 && !SKIP_DIR.is_match(&n) && !n.starts_with('.') && !n.eq_ignore_ascii_case("engine") {
                walk(&e.path(), lvl + 1, out, seen);
            }
        }
    }
    walk(dir, 0, &mut found, &mut seen);
    let norm = |x: &str| x.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect::<String>();
    let folder = norm(&dir.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default());
    let score = |(p, size, lvl): &(PathBuf, u64, u32)| -> f64 {
        let stem = norm(&p.file_stem().map(|x| x.to_string_lossy().to_string()).unwrap_or_default());
        let name = p.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
        let mut sc = (*size as f64 / 1_048_576.0).min(400.0) - *lvl as f64 * 3.0;
        if !folder.is_empty() && (stem.contains(&folder) || (stem.len() >= 3 && folder.contains(&stem))) { sc += 500.0; }
        if stem.contains("shipping") || stem.contains("win64") { sc += 200.0; }
        if NOT_GAME_EXE.is_match(&name) { sc -= 10_000.0; }
        sc
    };
    found.into_iter().max_by(|a, b| score(a).total_cmp(&score(b))).map(|x| x.0)
}
static INSTALL_DIRS: Lazy<Mutex<(f64, HashMap<String, PathBuf>)>> = Lazy::new(|| Mutex::new((0.0, HashMap::new())));
fn steam_install_dir(appid: &str) -> Option<PathBuf> {
    let mut c = INSTALL_DIRS.lock().ok()?;
    if now() - c.0 > 3600.0 * 1000.0 {
        c.1 = manifests().iter().filter(|st| !st["appid"].is_null() && st["installdir"].is_string())
            .map(|st| (cut(&st["appid"], 12), PathBuf::from(s(st, "_dir")).join("common").join(s(st, "installdir")))).collect();
        c.0 = now();
    }
    c.1.get(appid).cloned()
}
/// learn (once a day) which program names belong to a game
fn learn_procs(g: &mut Value) -> bool {
    if f(g, "autoAt") > 0.0 && now() - f(g, "autoAt") < 24.0 * 3600.0 * 1000.0 { return false; }
    g["autoAt"] = json!(now());
    let dir = game_root(g);
    let mut names = match &dir { Some(d) if d.is_dir() && !is_broad_dir(d) => scan_exes(d), _ => vec![] };
    if !s(g, "procName").is_empty() { names.insert(0, s(g, "procName").to_lowercase()); }
    let mut seen = HashSet::new();
    names.retain(|n| seen.insert(n.clone()));
    names.truncate(40);
    g["installDir"] = dir.map(|d| json!(d.display().to_string())).unwrap_or(Value::Null);
    g["autoProcs"] = json!(names);
    true
}

/* ---------- process tracking ---------- */
fn low(x: &str) -> String {
    x.to_lowercase().replace('/', "\\")
}
fn dir_of(fp: &str) -> String {
    let l = low(fp);
    l.rsplit_once('\\').map(|x| x.0.to_string()).unwrap_or_default()
}
fn names_of(g: &Value) -> HashSet<String> {
    let mut n: HashSet<String> = g["autoProcs"].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(str::to_lowercase)).collect()).unwrap_or_default();
    if !s(g, "procName").is_empty() { n.insert(s(g, "procName").to_lowercase()); }
    n
}
fn fit(g: &Value, file: &str) -> usize {
    let fl = low(file);
    if fl.is_empty() { return 0; }
    if !s(g, "exe").is_empty() && fl == low(s(g, "exe")) { return 1_000_000; }
    let mut best = 0;
    for d in [(!s(g, "exe").is_empty()).then(|| dir_of(s(g, "exe"))), (!s(g, "installDir").is_empty()).then(|| low(s(g, "installDir")).trim_end_matches('\\').to_string())].into_iter().flatten() {
        if fl.starts_with(&format!("{d}\\")) { best = best.max(d.len()); }
    }
    best
}
fn owner_for(games: &[Value], name: &str, file: &str) -> Option<String> {
    let cands: Vec<&Value> = games.iter().filter(|g| names_of(g).contains(name)).collect();
    if cands.is_empty() { return None; }
    let exact: Vec<&&Value> = cands.iter().filter(|g| s(g, "procName").to_lowercase() == name).collect();
    if !file.is_empty() {
        let mut best: Option<&Value> = None;
        let mut score = 0;
        for g in &cands { let sc = fit(g, file); if sc > score { score = sc; best = Some(g); } }
        if let Some(b) = best { return Some(s(b, "id").to_string()); }
        return (exact.len() == 1).then(|| s(exact[0], "id").to_string());
    }
    if exact.len() == 1 { return Some(s(exact[0], "id").to_string()); }
    (cands.len() == 1).then(|| s(cands[0], "id").to_string())
}
fn credit(g: &mut Value, up_to: f64, via_steam: Option<bool>) {
    let via = via_steam.unwrap_or_else(|| g["viaSteam"].as_bool().unwrap_or(false));
    let from = [f(g, "credited"), f(g, "session")].into_iter().find(|x| *x > 0.0).unwrap_or(up_to);
    let sec = ((up_to - from) / 1000.0).max(0.0);
    g["tracked"] = json!(f(g, "tracked") + sec);
    if sec > 0.0 { add_day(g, up_to, sec); }
    if s(g, "kind") == "steam" && !via { g["outside"] = json!(f(g, "outside") + sec); }
    g["credited"] = json!(from.max(up_to));
    g["lastPlayed"] = g["credited"].clone();
}
/// seconds played per day (local date), for the game's stats page
fn add_day(g: &mut Value, at: f64, sec: f64) {
    let Some(d) = chrono::DateTime::from_timestamp_millis(at as i64).map(|t| t.with_timezone(&chrono::Local).format("%Y-%m-%d").to_string()) else { return };
    if !g["days"].is_object() { g["days"] = json!({}); }
    let m = g["days"].as_object_mut().unwrap();
    let v = m.get(&d).and_then(Value::as_f64).unwrap_or(0.0) + sec;
    m.insert(d, json!(v.round()));
    if m.len() > 800 { if let Some(k) = m.keys().min().cloned() { m.remove(&k); } }
}
fn last_end(g: &Value) -> f64 {
    g["sessions"].get(0).map(|x| f(x, "end")).unwrap_or(0.0)
}
fn start_session(g: &mut Value, at: f64) {
    let n = now();
    let start = n.min(at.max(last_end(g)).max(n - 7.0 * 24.0 * 3600.0 * 1000.0));
    g["session"] = json!(start); g["credited"] = json!(start); g["running"] = json!(true);
}
/// games closed lately (id, when) → their own stats are read again a minute later
static CLOSED: Lazy<Mutex<Vec<(String, f64)>>> = Lazy::new(|| Mutex::new(vec![]));
fn close_session(g: &mut Value, end: f64) {
    if let Ok(mut c) = CLOSED.lock() { let id = s(g, "id").to_string(); c.retain(|x| x.0 != id); c.push((id, now())); }
    let mut ss = g["sessions"].as_array().cloned().unwrap_or_default();
    ss.insert(0, json!({ "start": g["session"], "end": end }));
    ss.truncate(1000); // a long history for the stats page
    g["sessions"] = json!(ss);
    g["session"] = Value::Null; g["credited"] = Value::Null; g["running"] = json!(false); g["pendingEnd"] = Value::Null;
}

/// exe name (lowercase) → pids, from one Toolhelp snapshot
pub(crate) fn list_procs() -> HashMap<String, Vec<u32>> {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
    let mut map: HashMap<String, Vec<u32>> = HashMap::new();
    unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return map };
        let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut ok = Process32FirstW(snap, &mut e).is_ok();
        while ok {
            let len = e.szExeFile.iter().position(|&c| c == 0).unwrap_or(e.szExeFile.len());
            let name = String::from_utf16_lossy(&e.szExeFile[..len]).to_lowercase();
            map.entry(name).or_default().push(e.th32ProcessID);
            ok = Process32NextW(snap, &mut e).is_ok();
        }
        let _ = CloseHandle(snap);
    }
    map
}
const FT_EPOCH: u64 = 116_444_736_000_000_000;
/// open a process: its full path, start time (ms) and a handle to wait on
fn open_proc(pid: u32) -> Option<(windows::Win32::Foundation::HANDLE, String, f64)> {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::FILETIME;
    use windows::Win32::System::Threading::{GetProcessTimes, OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SYNCHRONIZE};
    unsafe {
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE, false, pid).ok()?;
        let mut buf = [0u16; 1024];
        let mut n = buf.len() as u32;
        let path = if QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut n).is_ok() { String::from_utf16_lossy(&buf[..n as usize]) } else { String::new() };
        let (mut c, mut e, mut k, mut u) = (FILETIME::default(), FILETIME::default(), FILETIME::default(), FILETIME::default());
        let start = if GetProcessTimes(h, &mut c, &mut e, &mut k, &mut u).is_ok() {
            let t = ((c.dwHighDateTime as u64) << 32) | c.dwLowDateTime as u64;
            if t > FT_EPOCH { ((t - FT_EPOCH) / 10_000) as f64 } else { 0.0 }
        } else { 0.0 };
        Some((h, path, start))
    }
}

struct Info {
    owner: Option<String>,
    ended: bool,
    failed: bool,
}
static PIDS: Lazy<Mutex<HashMap<u32, Info>>> = Lazy::new(|| Mutex::new(HashMap::new()));
const MAX_WATCHERS: usize = 40;

fn owned_live(owner: &str) -> usize {
    PIDS.lock().map(|p| p.values().filter(|i| i.owner.as_deref() == Some(owner) && !i.ended).count()).unwrap_or(0)
}

fn watch_pid(pid: u32, name: String) {
    {
        let Ok(mut p) = PIDS.lock() else { return };
        if pid == 0 || p.contains_key(&pid) || p.len() >= MAX_WATCHERS { return; }
        p.insert(pid, Info { owner: None, ended: false, failed: false });
    }
    std::thread::Builder::new().name("twb-game-watch".into()).stack_size(64 * 1024).spawn(move || {
        use windows::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0};
        use windows::Win32::System::Threading::{WaitForSingleObject, INFINITE};
        let Some((h, path, start)) = open_proc(pid) else {
            // protected program: the 30-second check decides instead
            if let Ok(mut p) = PIDS.lock() { if let Some(i) = p.get_mut(&pid) { i.ended = true; i.failed = true; } }
            return;
        };
        // which game is it, and start its session from the real start time
        let owner = {
            let Ok(mut db) = DB.lock() else { return };
            let owner = owner_for(&db.games, &name, &path);
            if let Some(o) = &owner {
                if let Some(g) = db.games.iter_mut().find(|g| s(g, "id") == o) {
                    if g["session"].is_null() || f(g, "session") == 0.0 { start_session(g, if start > 0.0 { start } else { now() }); }
                    else if f(g, "pendingEnd") > 0.0 { g["pendingEnd"] = Value::Null; }
                    else if start > 0.0 && start < f(g, "session") && f(g, "credited") == f(g, "session") {
                        let real = start.max(last_end(g));
                        if real < f(g, "session") { g["session"] = json!(real); g["credited"] = json!(real); }
                    }
                    g["running"] = json!(true);
                }
                db.dirty = true;
            }
            owner
        };
        if let Ok(mut p) = PIDS.lock() { if let Some(i) = p.get_mut(&pid) { i.owner = owner.clone(); } }
        let r = unsafe { WaitForSingleObject(h, INFINITE) };
        unsafe { let _ = CloseHandle(h); }
        let end = now();
        if let Ok(mut p) = PIDS.lock() { if let Some(i) = p.get_mut(&pid) { i.ended = true; i.failed = r != WAIT_OBJECT_0; } }
        if let Some(o) = owner { program_closed(&o, end); }
        std::thread::sleep(Duration::from_secs(1));
        if let Ok(mut p) = PIDS.lock() { p.remove(&pid); }
    }).ok();
}

fn program_closed(owner: &str, end: f64) {
    if owned_live(owner) > 0 { return; } // another program of the same game still runs
    let names = {
        let Ok(mut db) = DB.lock() else { return };
        let Some(g) = db.games.iter_mut().find(|g| s(g, "id") == owner) else { return };
        if g["session"].is_null() { return; }
        credit(g, end, None);
        g["pendingEnd"] = json!(end); // a launcher may be handing over to the real game
        let n = names_of(g);
        save(&mut db);
        n
    };
    let procs = list_procs();
    for n in names { for pid in procs.get(&n).cloned().unwrap_or_default() { watch_pid(pid, n.clone()); } }
    std::thread::sleep(Duration::from_secs(6));
    if owned_live(owner) > 0 {
        if let Ok(mut db) = DB.lock() { if let Some(g) = db.games.iter_mut().find(|g| s(g, "id") == owner) { if f(g, "pendingEnd") == end { g["pendingEnd"] = Value::Null; } } }
        return;
    }
    if let Ok(mut db) = DB.lock() {
        if let Some(g) = db.games.iter_mut().find(|g| s(g, "id") == owner) {
            if f(g, "pendingEnd") == end { close_session(g, end); }
        }
        save(&mut db);
    }
}

static LAST_TICK: Lazy<Mutex<f64>> = Lazy::new(|| Mutex::new(now()));
fn tick() {
    let n = now();
    let prev = LAST_TICK.lock().map(|mut l| std::mem::replace(&mut *l, n)).unwrap_or(n);
    // a long gap means the PC was asleep: don't count the sleeping time
    let slept = n - prev > 120_000.0;
    let (wanted, any_steam) = {
        let Ok(mut db) = DB.lock() else { return };
        if db.games.is_empty() { return; }
        let mut changed = false;
        for g in db.games.iter_mut() {
            if slept && f(g, "session") > 0.0 { g["credited"] = json!(n); }
            changed |= learn_procs(g);
        }
        if changed { db.dirty = true; }
        let w: HashSet<String> = db.games.iter().flat_map(names_of).collect();
        (w, db.games.iter().any(|g| s(g, "kind") == "steam"))
    };
    let procs = list_procs();
    for name in &wanted { for pid in procs.get(name).cloned().unwrap_or_default() { watch_pid(pid, name.clone()); } }
    let steam_app = if any_steam { steam_running_app() } else { 0 };
    let alive: HashSet<u32> = procs.values().flatten().copied().collect();
    let pids: Vec<(u32, Option<String>, bool, bool)> = PIDS.lock().map(|p| p.iter().map(|(k, i)| (*k, i.owner.clone(), i.ended, i.failed)).collect()).unwrap_or_default();
    let Ok(mut db) = DB.lock() else { return };
    for g in db.games.iter_mut() {
        let id = s(g, "id").to_string();
        let via = s(g, "kind") == "steam" && steam_app != 0 && steam_app.to_string() == s(g, "appid");
        let mine = pids.iter().any(|p| p.1.as_deref() == Some(&id) && !p.2);
        let failed_alive = pids.iter().any(|p| p.1.as_deref() == Some(&id) && p.3 && alive.contains(&p.0));
        if via || mine || failed_alive {
            g["viaSteam"] = json!(via);
            if g["session"].is_null() { start_session(g, n); }
            credit(g, n, Some(via));
            g["running"] = json!(true);
        } else if !g["session"].is_null() && f(g, "pendingEnd") == 0.0 {
            credit(g, prev + (n - prev) / 2.0, Some(via));
            let c = f(g, "credited");
            close_session(g, c);
        }
    }
    if let Ok(mut p) = PIDS.lock() { p.retain(|k, i| !(i.failed && !alive.contains(k))); }
    if db.dirty || db.games.iter().any(|g| g["running"].as_bool() == Some(true)) { save(&mut db); }
}

/// start the once-a-minute check (called once at start-up)
pub fn start() {
    // read every game's own stats once in the background, so the Stats tab opens at once
    // (Star Citizen's logs can take half a minute the very first time; after that only new logs are read)
    // and again a minute after a game is closed, so new kills, missions and achievements show up
    std::thread::spawn(|| {
        std::thread::sleep(std::time::Duration::from_secs(90));
        let ids: Vec<String> = DB.lock().map(|db| db.games.iter().map(|g| s(g, "id").to_string()).collect()).unwrap_or_default();
        for id in ids { let _ = tauri::async_runtime::block_on(refresh_stats(&id)); }
        loop {
            std::thread::sleep(std::time::Duration::from_secs(30));
            let due: Vec<String> = CLOSED.lock().map(|mut c| {
                let n = now();
                let (go, wait): (Vec<_>, Vec<_>) = c.drain(..).partition(|x| n - x.1 > 60_000.0);
                *c = wait;
                go.into_iter().map(|x| x.0).collect()
            }).unwrap_or_default();
            for id in due { let _ = tauri::async_runtime::block_on(refresh_stats(&id)); }
        }
    });
    if let Ok(mut db) = DB.lock() {
        // the PC was switched off mid-game: close that session
        let mut any = false;
        for g in db.games.iter_mut() {
            if f(g, "session") > 0.0 { let end = f(g, "session").max(f(g, "lastPlayed")); close_session(g, end); any = true; }
        }
        if any { save(&mut db); }
    }
    std::thread::Builder::new().name("twb-games".into()).spawn(|| {
        std::thread::sleep(Duration::from_secs(3));
        loop { tick(); std::thread::sleep(Duration::from_secs(60)); }
    }).ok();
}

pub fn running_now() -> Vec<Running> {
    DB.lock().map(|db| db.games.iter().filter(|g| g["running"].as_bool() == Some(true))
        .map(|g| Running { name: s(g, "name").to_string(), since: if f(g, "session") > 0.0 { f(g, "session") as u64 } else { util::now_ms() } }).collect()).unwrap_or_default()
}
/// save the play hours counted so far (called on quit / log off / before an update)
pub fn flush() {
    if let Ok(mut db) = DB.lock() {
        let n = now();
        for g in db.games.iter_mut() { if f(g, "session") > 0.0 { credit(g, n, None); close_session(g, n); } }
        save(&mut db);
    }
}
/// Steam games in the library (for the Notifications page)
pub fn steam_games() -> Vec<(String, String)> {
    DB.lock().map(|db| db.games.iter().filter(|g| s(g, "kind") == "steam").map(|g| (s(g, "appid").to_string(), s(g, "name").to_string())).collect()).unwrap_or_default()
}
/// appid → { name, lastUpdated, buildid } from Steam's manifests
pub fn steam_manifests() -> HashMap<String, Value> {
    manifests().into_iter().filter(|m| !m["appid"].is_null()).map(|m| (cut(&m["appid"], 12), json!({
        "name": m["name"], "lastUpdated": s(&m, "lastupdated").parse::<f64>().unwrap_or(0.0), "buildid": s(&m, "buildid")
    }))).collect()
}
/// program names of the games in the library (the autoclicker's Game guard)
pub fn exe_names() -> Vec<String> {
    static OK: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)^[\w .()+-]{1,100}\.exe$").unwrap());
    let mut set: Vec<String> = DB.lock().map(|db| db.games.iter().flat_map(|g| {
        let mut v: Vec<String> = g["autoProcs"].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(str::to_lowercase)).collect()).unwrap_or_default();
        let main = if !s(g, "procName").is_empty() { s(g, "procName").to_string() } else { Path::new(s(g, "exe")).file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default() };
        v.insert(0, main.to_lowercase());
        v
    }).collect()).unwrap_or_default();
    set.retain(|n| OK.is_match(n));
    set.sort(); set.dedup();
    set
}

/* ---------- the program's icon, as a small PNG data URL ---------- */
async fn exe_icon(exe: &str) -> String {
    let script = format!("{}Add-Type -AssemblyName System.Drawing; $i = [System.Drawing.Icon]::ExtractAssociatedIcon($A.p); $b = $i.ToBitmap(); $m = New-Object IO.MemoryStream; $b.Save($m, [System.Drawing.Imaging.ImageFormat]::Png)
@{{ png = [Convert]::ToBase64String($m.ToArray()) }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'",
        crate::ps::arg(json!({ "p": exe })));
    match crate::ps::run_ps(&script, false).await {
        Ok(v) => v["png"].as_str().filter(|b| b.len() < 400_000 && b.bytes().all(|c| c.is_ascii_alphanumeric() || b"+/=".contains(&c))).map(|b| format!("data:image/png;base64,{b}")).unwrap_or_default(),
        Err(_) => String::new(),
    }
}
/// the library entry that already has this program, if any
fn has_exe(exe: &Path) -> Option<String> {
    let k = format!("exe:{}", exe.display().to_string().replace('/', "\\").to_lowercase());
    DB.lock().ok()?.games.iter().find(|g| game_key(g) == k).map(|g| s(g, "id").to_string())
}
async fn pick_exe(app: &AppHandle) -> Option<PathBuf> {
    let d = app.dialog().file().set_title("Choose the game program").add_filter("Programs", &["exe"]);
    let p = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok()??.into_path().ok()?;
    (p.is_absolute() && p.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe")) && p.is_file()).then_some(p)
}
/// a program's file name, and a readable name made from it ("FortniteClient-Win64-Shipping" → "Fortnite Client")
fn pretty_exe(exe: &Path) -> (String, String) {
    let base = exe.file_stem().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
    static SEP: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"[_-]+").unwrap());
    static CAMEL: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"([a-z])([A-Z])").unwrap());
    static NOISE: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)\b(win64|shipping|x64|launcher)\b").unwrap());
    let pretty = NOISE.replace_all(&CAMEL.replace_all(&SEP.replace_all(&base, " "), "$1 $2"), "").split_whitespace().collect::<Vec<_>>().join(" ");
    (base, pretty)
}
/// pick a game's program anywhere on the disks and get its name (Armoury: the character's game) — nothing is added to Gaming
#[tauri::command]
pub async fn games_pick_name(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("dialog")?;
    let Some(exe) = pick_exe(&app).await else { return Ok(Value::Null) };
    let (base, pretty) = pretty_exe(&exe);
    let folder = root_from_exe(&exe).and_then(|r| r.file_name().map(|x| x.to_string_lossy().to_string())).filter(|n| !n.trim().is_empty());
    let name = folder.unwrap_or(if pretty.is_empty() { base } else { pretty });
    Ok(json!({ "name": name.chars().take(100).collect::<String>(), "exe": exe.display().to_string() }))
}
fn valid_data_image(x: &str) -> bool {
    static RE: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$").unwrap());
    x.len() <= 2_621_440 && RE.is_match(x)
}

/* ---------- commands ---------- */
#[tauri::command]
pub async fn games_list() -> Value {
    let any_steam = DB.lock().map(|db| db.games.iter().any(|g| s(g, "kind") == "steam")).unwrap_or(false);
    let pt = if any_steam { tauri::async_runtime::spawn_blocking(steam_playtime).await.unwrap_or_default() } else { HashMap::new() };
    let Ok(db) = DB.lock() else { return json!({ "games": [], "steam": false, "windows": true }) };
    let games: Vec<Value> = db.games.iter().map(|g| {
        let steam = s(g, "kind") == "steam";
        let p = if steam { pt.get(s(g, "appid")).copied() } else { None };
        let steam_h = p.map(|x| x.0 / 60.0).unwrap_or(0.0) + f(g, "outside") / 3600.0;
        let tracked_h = f(g, "tracked") / 3600.0;
        let local = if steam && steam_cover_file(s(g, "appid")).is_some() { format!("http://twbimg.localhost/steam/{}", s(g, "appid")) } else { String::new() };
        json!({
            "id": g["id"], "from": g["plat"], "fromId": g["platId"], "name": g["name"], "kind": g["kind"], "appid": g["appid"], "exe": g["exe"], "procName": g["procName"],
            "cover": if !s(g, "cover").is_empty() { s(g, "cover").to_string() } else if steam { local } else { crate::covers::cached(s(g, "name")) },
            "coverWeb": if steam { format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{}/library_600x900.jpg", s(g, "appid")) } else { String::new() },
            "icon": s(g, "icon"), "running": g["running"].as_bool() == Some(true), "manualHours": f(g, "manualHours"),
            "steamHours": steam_h, "trackedHours": tracked_h,
            "hours": f(g, "manualHours") + if steam { steam_h } else { tracked_h + f(g, "preBook") },
            "preBookHours": if steam { 0.0 } else { f(g, "preBook") }, "preBookFrom": g["preBookFrom"], "statsAt": g["statsAt"],
            "lastPlayed": f(g, "lastPlayed").max(p.map(|x| x.1 * 1000.0).unwrap_or(0.0)),
            "sessions": g["sessions"].as_array().map(|a| a.iter().take(30).cloned().collect::<Vec<_>>()).unwrap_or_default(), "added": g["added"]
        })
    }).collect();
    json!({ "games": games, "steam": STEAM_ROOT.is_some(), "windows": true })
}

/* ---------- the game's own stats (its files on this PC + its servers), kept in game-stats.json ---------- */
static GSTATS: Lazy<Mutex<serde_json::Map<String, Value>>> = Lazy::new(|| {
    Mutex::new(std::fs::read_to_string(util::data_file("game-stats.json")).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok())
        .and_then(|v| v.as_object().cloned()).unwrap_or_default())
});
/// when the book started counting a game (its first session, else when it was added)
fn book_start(g: &Value) -> i64 {
    let first = g["sessions"].as_array().into_iter().flatten().map(|x| f(x, "start")).filter(|x| *x > 0.0).fold(f64::MAX, f64::min);
    (if first < f64::MAX { first } else if f(g, "added") > 0.0 { f(g, "added") } else { now() }) as i64
}
/// a launcher's game that is not one of your Favorites goes by "@launcher:its id"; found again here, nothing from the page is used
fn launcher_game(key: &str) -> Option<Value> {
    let (plat, id) = key.strip_prefix('@')?.split_once(':')?;
    if plat == "steam" {
        let name = steam_all().into_iter().find(|(a, _)| a == id)?.1;
        return Some(json!({ "kind": "steam", "appid": id, "name": name }));
    }
    let g = find_plat(plat, id)?;
    let path = |p: &Option<PathBuf>| p.as_ref().map(|p| p.display().to_string()).unwrap_or_default();
    Some(json!({ "kind": "exe", "name": g.name, "exe": path(&g.exe), "folder": path(&g.dir) }))
}
async fn refresh_stats(id: &str) -> Value {
    if id.starts_with('@') {
        let key = id.to_string();
        let Some(g) = tauri::async_runtime::spawn_blocking(move || launcher_game(&key)).await.ok().flatten() else { return Value::Null };
        let v = crate::gamestats::full_for(g, now() as i64).await;
        keep_stats(id, &v);
        return v;
    }
    let Some(g) = DB.lock().ok().and_then(|db| db.games.iter().find(|g| s(g, "id") == id).cloned()) else { return Value::Null };
    let v = crate::gamestats::full_for(g.clone(), book_start(&g)).await;
    // hours played before the book counted them: from the game's logs, or Steam's total for a Steam game added as a program
    let mut pre = v["preBook"].as_f64().map(|h| (h, "the game’s logs"));
    if pre.is_none() && s(&g, "kind") != "steam" {
        if let Some(appid) = v["appid"].as_str().filter(|a| !a.is_empty()) {
            let pt = tauri::async_runtime::spawn_blocking(steam_playtime).await.unwrap_or_default();
            if let Some(p) = pt.get(appid) { pre = Some((((p.0 / 60.0 - f(&g, "tracked") / 3600.0).max(0.0) * 10.0).round() / 10.0, "Steam")); }
        }
    }
    if let Ok(mut db) = DB.lock() {
        if let Some(x) = db.games.iter_mut().find(|x| s(x, "id") == id) {
            x["statsAt"] = v["at"].clone();
            match pre { Some((h, from)) => { x["preBook"] = json!(h); x["preBookFrom"] = json!(from); } None => { x["preBook"] = json!(0); x["preBookFrom"] = Value::Null; } }
        }
        save(&mut db);
    }
    keep_stats(id, &v);
    v
}
/// kept for your Favorites, and for the 200 launcher games that were looked at last
fn keep_stats(id: &str, v: &Value) {
    let ids: HashSet<String> = DB.lock().map(|db| db.games.iter().map(|g| s(g, "id").to_string()).collect()).unwrap_or_default();
    let Ok(mut c) = GSTATS.lock() else { return };
    c.insert(id.to_string(), v.clone());
    let mut old: Vec<(f64, String)> = c.iter().filter(|(k, _)| k.starts_with('@')).map(|(k, v)| (f(v, "at"), k.clone())).collect();
    old.sort_by(|a, b| b.0.total_cmp(&a.0));
    let gone: HashSet<String> = old.into_iter().skip(200).map(|x| x.1).collect();
    c.retain(|k, _| (k.starts_with('@') && !gone.contains(k)) || ids.contains(k));
    let _ = util::write_atomic(&util::data_file("game-stats.json"), Value::Object(c.clone()).to_string().as_bytes());
}

/// the stats the game itself keeps (Steam, Star Citizen logs + RSI, WoW characters …).
/// Quick from the saved copy; read again when asked (`fresh`), when older than 6 hours, or never read.
#[tauri::command]
pub async fn games_extra(id: String, fresh: Option<bool>) -> Value {
    if fresh != Some(true) {
        if let Some(v) = GSTATS.lock().ok().and_then(|c| c.get(&id).cloned()) {
            if now() - v["at"].as_f64().unwrap_or(0.0) < 6.0 * 3600.0 * 1000.0 { return v; }
        }
    }
    refresh_stats(&id).await
}

/// everything the book knows about one game, for its stats page
#[tauri::command]
pub async fn games_stats(id: String) -> Value {
    tauri::async_runtime::spawn_blocking(move || stats(&id)).await.unwrap_or(Value::Null)
}
fn stats(id: &str) -> Value {
    use chrono::{Datelike, Local, TimeZone, Timelike};
    let (g, all) = {
        let Ok(db) = DB.lock() else { return Value::Null };
        let Some(g) = db.games.iter().find(|g| s(g, "id") == id).cloned() else { return Value::Null };
        (g, db.games.clone())
    };
    let steam = s(&g, "kind") == "steam";
    let pt = if all.iter().any(|x| s(x, "kind") == "steam") { steam_playtime() } else { HashMap::new() };
    let hours_of = |x: &Value| -> f64 {
        let st = s(x, "kind") == "steam";
        let p = if st { pt.get(s(x, "appid")).copied() } else { None };
        f(x, "manualHours") + if st { p.map(|p| p.0 / 60.0).unwrap_or(0.0) + f(x, "outside") / 3600.0 } else { f(x, "tracked") / 3600.0 + f(x, "preBook") }
    };
    let hours = hours_of(&g);
    let total_all: f64 = all.iter().map(hours_of).sum();
    let mut ranked: Vec<f64> = all.iter().map(hours_of).collect();
    ranked.sort_by(|a, b| b.total_cmp(a));
    let rank = ranked.iter().position(|h| (*h - hours).abs() < 1e-9).map(|p| p + 1).unwrap_or(0);
    let sp = if steam { pt.get(s(&g, "appid")).copied() } else { None };

    // sessions (newest first) → per day, per weekday, per hour of the day
    let sessions: Vec<(f64, f64)> = g["sessions"].as_array().cloned().unwrap_or_default().iter()
        .map(|x| (f(x, "start"), f(x, "end"))).filter(|(a, b)| *a > 0.0 && b > a).collect();
    let mut day: HashMap<String, f64> = HashMap::new();
    let mut wd = [0f64; 7];
    let mut hr = [0f64; 24];
    for &(a, b) in &sessions {
        let mut t = a;
        while t < b {
            let Some(lt) = Local.timestamp_millis_opt(t as i64).single() else { break };
            let next_hour = (t - (lt.minute() as f64 * 60_000.0 + lt.second() as f64 * 1000.0)) + 3_600_000.0;
            let end = b.min(next_hour);
            let sec = (end - t) / 1000.0;
            hr[lt.hour() as usize] += sec;
            wd[lt.weekday().num_days_from_monday() as usize] += sec;
            *day.entry(lt.format("%Y-%m-%d").to_string()).or_default() += sec;
            t = end;
        }
    }
    // the daily totals counted live are more complete than the kept sessions
    if let Some(m) = g["days"].as_object() {
        for (k, v) in m { let e = day.entry(k.clone()).or_default(); *e = e.max(v.as_f64().unwrap_or(0.0)); }
    }
    let today = Local::now().date_naive();
    let key = |d: chrono::NaiveDate| d.format("%Y-%m-%d").to_string();
    let last_days: Vec<Value> = (0..30).rev().map(|i| {
        let d = today - chrono::Duration::days(i);
        json!({ "d": key(d), "h": (day.get(&key(d)).copied().unwrap_or(0.0) / 3600.0 * 100.0).round() / 100.0 })
    }).collect();
    let sum_days = |n: i64| (0..n).map(|i| day.get(&key(today - chrono::Duration::days(i))).copied().unwrap_or(0.0)).sum::<f64>() / 3600.0;
    // streaks: days in a row with some play
    let played = |d: chrono::NaiveDate| day.get(&key(d)).copied().unwrap_or(0.0) >= 60.0;
    let mut cur = 0;
    let mut d = if played(today) { today } else { today - chrono::Duration::days(1) };
    while played(d) { cur += 1; d -= chrono::Duration::days(1); }
    let mut dates: Vec<chrono::NaiveDate> = day.iter().filter(|(_, v)| **v >= 60.0).filter_map(|(k, _)| chrono::NaiveDate::parse_from_str(k, "%Y-%m-%d").ok()).collect();
    dates.sort();
    let (mut best, mut run) = (0, 0);
    for (i, d) in dates.iter().enumerate() {
        run = if i > 0 && *d - dates[i - 1] == chrono::Duration::days(1) { run + 1 } else { 1 };
        best = best.max(run);
    }
    let lens: Vec<f64> = sessions.iter().map(|(a, b)| (b - a) / 60000.0).collect();
    let longest = sessions.iter().max_by(|x, y| (x.1 - x.0).total_cmp(&(y.1 - y.0))).map(|(a, b)| json!({ "start": a, "min": ((b - a) / 60000.0).round() }));

    // the game on disk
    let mut disk = json!({});
    if steam {
        if let Some(m) = manifests().into_iter().find(|m| cut(&m["appid"], 12) == s(&g, "appid")) {
            let dir = PathBuf::from(s(&m, "_dir")).join("common").join(s(&m, "installdir"));
            disk = json!({ "folder": dir.display().to_string(), "bytes": s(&m, "sizeondisk").parse::<f64>().unwrap_or(0.0),
                "updated": s(&m, "lastupdated").parse::<f64>().unwrap_or(0.0) * 1000.0, "build": s(&m, "buildid") });
        }
    } else if let Some(dir) = game_root(&g) {
        let mut bytes = 0u64;
        let mut n = 0usize;
        fn walk(d: &Path, b: &mut u64, n: &mut usize) {
            let Ok(rd) = std::fs::read_dir(d) else { return };
            for e in rd.flatten() {
                *n += 1;
                if *n > 250_000 { return; }
                let Ok(m) = e.metadata() else { continue };
                if m.is_dir() { walk(&e.path(), b, n); } else { *b += m.len(); }
            }
        }
        walk(&dir, &mut bytes, &mut n);
        disk = json!({ "folder": dir.display().to_string(), "bytes": bytes, "partial": n > 250_000 });
    }
    let first = sessions.last().map(|x| x.0).unwrap_or(0.0);
    json!({
        "id": g["id"], "name": g["name"], "kind": g["kind"], "appid": g["appid"],
        "hours": hours, "trackedHours": f(&g, "tracked") / 3600.0, "manualHours": f(&g, "manualHours"),
        "steamHours": sp.map(|p| p.0 / 60.0), "steam2wk": sp.map(|p| p.2 / 60.0),
        "lastPlayed": f(&g, "lastPlayed").max(sp.map(|p| p.1 * 1000.0).unwrap_or(0.0)), "added": g["added"], "firstSession": first,
        "running": g["running"].as_bool() == Some(true),
        "sessions": { "count": sessions.len(), "avgMin": if lens.is_empty() { 0.0 } else { (lens.iter().sum::<f64>() / lens.len() as f64).round() },
            "longest": longest, "recent": sessions.iter().take(12).map(|(a, b)| json!({ "start": a, "end": b })).collect::<Vec<_>>() },
        "week": (sum_days(7) * 10.0).round() / 10.0, "month": (sum_days(30) * 10.0).round() / 10.0,
        "days": last_days, "weekday": wd.iter().map(|x| (x / 3600.0 * 10.0).round() / 10.0).collect::<Vec<_>>(),
        "hourOfDay": hr.iter().map(|x| (x / 3600.0 * 10.0).round() / 10.0).collect::<Vec<_>>(),
        "streak": cur, "bestStreak": best, "rank": rank, "of": all.len(),
        "share": if total_all > 0.0 { (hours / total_all * 1000.0).round() / 10.0 } else { 0.0 },
        "disk": disk
    })
}

#[tauri::command]
pub async fn games_steam_list() -> Value {
    let have: HashSet<String> = DB.lock().map(|db| db.games.iter().filter(|g| s(g, "kind") == "steam").map(|g| s(g, "appid").to_string()).collect()).unwrap_or_default();
    let (installed, pt) = tauri::async_runtime::spawn_blocking(|| (steam_installed(), steam_playtime())).await.unwrap_or_default();
    Value::Array(installed.into_iter().filter(|(a, _)| !have.contains(a)).map(|(a, n)| json!({ "appid": a, "name": n, "hours": pt.get(&a).map(|x| x.0 / 60.0).unwrap_or(0.0) })).collect())
}

#[tauri::command]
pub fn games_add_steam(appid: Value, name: Value) -> Result<Value, String> {
    let appid = match &appid { Value::String(x) => x.clone(), Value::Number(n) => n.to_string(), _ => String::new() };
    let name = name.as_str().filter(|n| !n.trim().is_empty() && n.chars().count() <= 200).ok_or("Invalid game")?.to_string();
    if appid.is_empty() || appid.len() > 10 || !appid.chars().all(|c| c.is_ascii_digit()) { return Err("Invalid game".into()); }
    let mut db = DB.lock().map_err(|_| "Busy")?;
    if db.games.len() >= 500 { return Err("Library is full".into()); }
    if db.games.iter().any(|g| s(g, "kind") == "steam" && s(g, "appid") == appid) { return Ok(Value::Null); }
    let id = uid();
    db.games.push(json!({ "id": id, "kind": "steam", "appid": appid, "name": name, "tracked": 0, "manualHours": 0, "sessions": [], "added": now() }));
    save(&mut db);
    Ok(json!(id))
}

#[tauri::command]
pub async fn games_add_exe(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("dialog")?;
    let Some(exe) = pick_exe(&app).await else { return Ok(Value::Null) };
    let (base, pretty) = pretty_exe(&exe);
    if let Some(id) = has_exe(&exe) { return Ok(json!(id)); }
    let icon = exe_icon(&exe.display().to_string()).await;
    let mut db = DB.lock().map_err(|_| "Busy")?;
    if db.games.len() >= 500 { return Err("Library is full".into()); }
    let id = uid();
    db.games.push(json!({ "id": id, "kind": "exe", "name": (if pretty.is_empty() { base } else { pretty }).chars().take(100).collect::<String>(),
        "exe": exe.display().to_string(), "procName": exe.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default(),
        "icon": icon, "tracked": 0, "manualHours": 0, "sessions": [], "added": now() }));
    save(&mut db);
    Ok(json!(id))
}

/// add a game by its main folder: the book finds the game's .exe inside by itself
#[tauri::command]
pub async fn games_add_folder(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("dialog")?;
    let Some(dir) = pick_game_folder(&app).await? else { return Ok(Value::Null) };
    let d2 = dir.clone();
    let exe = tauri::async_runtime::spawn_blocking(move || best_exe(&d2)).await.ok().flatten()
        .ok_or("No game program (.exe) found in that folder — choose the folder the game is installed in")?;
    let name = dir.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
    if let Some(id) = has_exe(&exe) { return Ok(json!(id)); }
    let icon = exe_icon(&exe.display().to_string()).await;
    let mut db = DB.lock().map_err(|_| "Busy")?;
    if db.games.len() >= 500 { return Err("Library is full".into()); }
    let id = uid();
    db.games.push(json!({ "id": id, "kind": "exe", "name": name.chars().take(100).collect::<String>(),
        "exe": exe.display().to_string(), "procName": exe.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default(),
        "folder": dir.display().to_string(), "icon": icon, "tracked": 0, "manualHours": 0, "sessions": [], "added": now() }));
    save(&mut db);
    Ok(json!(id))
}
/// change which folder counts as the game (its size on disk, and where its programs are looked for)
#[tauri::command]
pub async fn games_set_folder(app: AppHandle, id: String) -> Result<bool, String> {
    let _g = util::single("dialog")?;
    if !DB.lock().map(|db| db.games.iter().any(|g| s(g, "id") == id && s(g, "kind") != "steam")).unwrap_or(false) { return Ok(false); }
    let Some(dir) = pick_game_folder(&app).await? else { return Ok(false) };
    let mut db = DB.lock().map_err(|_| "Busy")?;
    let Some(g) = db.games.iter_mut().find(|g| s(g, "id") == id) else { return Ok(false) };
    g["folder"] = json!(dir.display().to_string());
    g["autoAt"] = json!(0);
    save(&mut db);
    Ok(true)
}
async fn pick_game_folder(app: &AppHandle) -> Result<Option<PathBuf>, String> {
    let d = app.dialog().file().set_title("Choose the game's main folder (where it is installed)");
    let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_folder()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(None) };
    if !p.is_absolute() || !p.is_dir() { return Ok(None); }
    if is_broad_dir(&p) { return Err("That folder holds more than one game — choose the game’s own folder".into()); }
    Ok(Some(p))
}

#[tauri::command]
pub fn games_update(id: String, patch: Value) -> bool {
    let Ok(mut db) = DB.lock() else { return false };
    let Some(g) = db.games.iter_mut().find(|g| s(g, "id") == id) else { return false };
    if !patch.is_object() { return false; }
    if let Some(n) = patch["name"].as_str().filter(|n| n.chars().count() <= 100 && !n.trim().is_empty()) { g["name"] = json!(n.trim()); }
    if let Some(h) = patch["manualHours"].as_f64().filter(|h| h.is_finite() && (0.0..=1e6).contains(h)) { g["manualHours"] = json!(h); }
    if let Some(c) = patch["cover"].as_str().filter(|c| valid_data_image(c)) { g["cover"] = json!(c); }
    save(&mut db);
    true
}

#[tauri::command]
pub async fn games_set_exe(app: AppHandle, id: String) -> Result<bool, String> {
    let _g = util::single("dialog")?;
    if !DB.lock().map(|db| db.games.iter().any(|g| s(g, "id") == id)).unwrap_or(false) { return Ok(false); }
    let Some(exe) = pick_exe(&app).await else { return Ok(false) };
    let icon = exe_icon(&exe.display().to_string()).await;
    let mut db = DB.lock().map_err(|_| "Busy")?;
    let Some(g) = db.games.iter_mut().find(|g| s(g, "id") == id) else { return Ok(false) };
    g["exe"] = json!(exe.display().to_string());
    g["procName"] = json!(exe.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default());
    g["autoAt"] = json!(0);
    if !icon.is_empty() { g["icon"] = json!(icon); }
    save(&mut db);
    Ok(true)
}

#[tauri::command]
pub fn games_remove(id: String) -> bool {
    let Ok(mut db) = DB.lock() else { return false };
    db.games.retain(|g| s(g, "id") != id);
    save(&mut db);
    true
}

#[tauri::command]
pub fn games_reorder(ids: Vec<String>) -> bool {
    if ids.len() > 1000 { return false; }
    let Ok(mut db) = DB.lock() else { return false };
    let pos = |id: &str| ids.iter().position(|x| x == id).map(|p| p as i64).unwrap_or(-1);
    db.games.sort_by_key(|g| pos(s(g, "id")));
    save(&mut db);
    true
}

#[tauri::command]
pub fn games_open_folder(app: AppHandle, id: String) -> bool {
    let Some(st) = Some(stats(&id)).filter(|v| !v.is_null()) else { return false };
    let Some(dir) = st["disk"]["folder"].as_str().map(PathBuf::from).filter(|d| d.is_dir()) else { return false };
    app.opener().open_path(dir.display().to_string(), None::<&str>).is_ok()
}

#[tauri::command]
pub fn games_launch(app: AppHandle, id: String) -> bool {
    let Some(g) = DB.lock().ok().and_then(|db| db.games.iter().find(|g| s(g, "id") == id).cloned()) else { return false };
    let (plat, pid) = (s(&g, "plat").to_string(), s(&g, "platId").to_string());
    if !plat.is_empty() && plat != "steam" {
        if let Some(pg) = find_plat(&plat, &pid) { if start_plat(&app, &pg) { return true; } }
    }
    let appid = s(&g, "appid");
    if s(&g, "kind") == "steam" && !appid.is_empty() && appid.len() <= 10 && appid.chars().all(|c| c.is_ascii_digit()) {
        start_steam(&app, appid);
    } else {
        // only a real .exe you picked yourself
        let exe = PathBuf::from(s(&g, "exe"));
        if exe.is_absolute() && exe.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe")) && exe.is_file() {
            let _ = app.opener().open_path(exe.display().to_string(), None::<&str>);
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn game_folders() {
        let t = std::env::temp_dir().join("twb-root-test");
        let _ = std::fs::remove_dir_all(&t);
        let lib = t.join("Epic Games").join("Library");
        let fort = lib.join("Fortnite");
        let bin = fort.join("FortniteGame").join("Binaries").join("Win64");
        std::fs::create_dir_all(&bin).unwrap();
        std::fs::create_dir_all(fort.join(".egstore")).unwrap();
        std::fs::write(bin.join("FortniteClient-Win64-Shipping.exe"), vec![0u8; 4096]).unwrap();
        std::fs::write(bin.join("FortniteLauncher.exe"), vec![0u8; 8192]).unwrap();
        std::fs::write(bin.join("CrashReportClient.exe"), vec![0u8; 9000]).unwrap();
        assert_eq!(root_from_exe(&bin.join("FortniteClient-Win64-Shipping.exe")), Some(fort.clone()));
        assert_eq!(best_exe(&fort).unwrap().file_name().unwrap(), "FortniteClient-Win64-Shipping.exe");
        // no launcher marker: steps out of bin\x64 and <Name>Game
        let g = t.join("Games2").join("Cool Game");
        let b2 = g.join("CoolGame").join("Binaries").join("Win64");
        std::fs::create_dir_all(&b2).unwrap();
        assert_eq!(root_from_exe(&b2.join("CoolGame.exe")), Some(g.clone()));
        let _ = std::fs::remove_dir_all(&t);
    }

    #[test]
    fn vdf() {
        let v = parse_vdf("\"AppState\"\n{\n \"appid\" \"570\"\n // c\n \"Name\" \"Dota \\\"2\\\"\"\n \"x\" { \"y\" \"1\" }\n}");
        assert_eq!(v["appstate"]["appid"], "570");
        assert_eq!(v["appstate"]["name"], "Dota \"2\"");
        assert_eq!(v["appstate"]["x"]["y"], "1");
        let _ = parse_vdf("}}}{{{\"\"\"");  // garbage must not hang or crash
    }
    #[test]
    fn broad_dirs() {
        assert!(is_broad_dir(Path::new("C:\\")));
        assert!(is_broad_dir(Path::new("C:\\Games")));
        assert!(is_broad_dir(Path::new(r"D:\SteamLibrary\steamapps\common")));
        assert!(!is_broad_dir(Path::new(r"D:\SteamLibrary\steamapps\common\Dota 2")));
    }
    #[test]
    fn owners() {
        let games = vec![
            json!({ "id": "a", "exe": r"C:\G\WoW\_retail_\Wow.exe", "procName": "Wow.exe" }),
            json!({ "id": "b", "exe": r"C:\G\WoW\_classic_\Wow.exe", "procName": "Wow.exe" }),
        ];
        assert_eq!(owner_for(&games, "wow.exe", r"C:\G\WoW\_classic_\Wow.exe").as_deref(), Some("b"));
        assert_eq!(owner_for(&games, "wow.exe", "").as_deref(), None);
        let mut g = json!({ "kind": "steam", "session": 1000.0, "credited": 1000.0 });
        credit(&mut g, 61_000.0, Some(false));
        assert_eq!(g["tracked"], json!(60.0));
        assert_eq!(g["outside"], json!(60.0));
    }
    /// cargo test --lib live_games -- --ignored --nocapture
    #[test]
    #[ignore]
    fn live_games() {
        let t = std::time::Instant::now();
        let p = list_procs();
        println!("processes: {} names in {:?}", p.len(), t.elapsed());
        println!("steam root: {:?}", *STEAM_ROOT);
        let t = std::time::Instant::now();
        let inst = steam_installed();
        println!("steam installed: {} in {:?}; first: {:?}", inst.len(), t.elapsed(), inst.first());
        let pt = steam_playtime();
        println!("playtime entries: {}", pt.len());
        if let Some((a, _)) = inst.first() { println!("cover {a}: {:?}", steam_cover_file(a)); }
        let me = std::process::id();
        let o = open_proc(me).map(|(h, p, s)| { unsafe { let _ = windows::Win32::Foundation::CloseHandle(h); } (p, s) });
        println!("own process: {o:?}");
    }
}

/* ---------- This PC → the game launchers: Steam, Epic Games Store, Battle.net, GOG Galaxy, Legacy Games ----------
   What each launcher has installed, read from its own files on this PC (nothing goes online).
   Play starts the game through its own launcher; ☆ adds it to Favorites (the book then counts its hours). */
#[derive(Clone)]
pub(crate) enum Start { Url(String), Exe(PathBuf, Vec<String>) }
#[derive(Clone)]
pub(crate) struct PlatGame { pub plat: &'static str, pub id: String, pub name: String, pub exe: Option<PathBuf>, pub dir: Option<PathBuf>, pub start: Start }

fn epic_games() -> Vec<PlatGame> {
    let pd = std::env::var("ProgramData").unwrap_or(r"C:\ProgramData".into());
    let dir = PathBuf::from(pd).join(r"Epic\EpicGamesLauncher\Data\Manifests");
    let ok = |x: &str| !x.is_empty() && x.len() <= 100 && x.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.');
    let mut out = vec![];
    let Ok(rd) = std::fs::read_dir(&dir) else { return out };
    for e in rd.flatten().take(500) {
        if !e.file_name().to_string_lossy().to_lowercase().ends_with(".item") { continue; }
        let Some(v) = std::fs::read_to_string(e.path()).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()) else { continue };
        if v["bIsIncompleteInstall"].as_bool() == Some(true) { continue; }
        // only games (not Unreal Engine, plug-ins, add-ons)
        let cats: Vec<String> = v["AppCategories"].as_array().map(|a| a.iter().filter_map(|c| c.as_str().map(|s| s.to_lowercase())).collect()).unwrap_or_default();
        if !cats.is_empty() && !cats.iter().any(|c| c == "games") { continue; }
        let (app, ns, cid) = (s(&v, "AppName"), s(&v, "CatalogNamespace"), s(&v, "CatalogItemId"));
        let name = cut(&v["DisplayName"], 120);
        if !ok(app) || !ok(ns) || !ok(cid) || name.is_empty() { continue; }
        let loc = PathBuf::from(s(&v, "InstallLocation"));
        let exe = Some(loc.join(s(&v, "LaunchExecutable"))).filter(|p| p.extension().is_some_and(|x| x.eq_ignore_ascii_case("exe")) && p.is_file());
        out.push(PlatGame { plat: "epic", id: app.to_string(), name, exe, dir: Some(loc).filter(|d| d.is_dir()),
            start: Start::Url(format!("com.epicgames.launcher://apps/{ns}%3A{cid}%3A{app}?action=launch&silent=true")) });
    }
    out
}
fn gog_games() -> Vec<PlatGame> {
    use winreg::{enums::*, RegKey};
    let mut out = vec![];
    for path in [r"SOFTWARE\WOW6432Node\GOG.com\Games", r"SOFTWARE\GOG.com\Games"] {
        let Ok(k) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey_with_flags(path, KEY_READ) else { continue };
        for sub in k.enum_keys().flatten().take(500) {
            let Ok(g) = k.open_subkey_with_flags(&sub, KEY_READ) else { continue };
            let v = |n: &str| g.get_value::<String, _>(n).unwrap_or_default();
            if !v("dependsOn").trim().is_empty() { continue; }   // a DLC
            let id = v("gameID");
            let id = if id.is_empty() { sub.clone() } else { id };
            let name = v("gameName").chars().take(120).collect::<String>();
            let exe = PathBuf::from(v("exe"));
            if name.is_empty() || !id.chars().all(|c| c.is_ascii_digit()) || out.iter().any(|x: &PlatGame| x.id == id) { continue; }
            if !(exe.is_absolute() && exe.extension().is_some_and(|x| x.eq_ignore_ascii_case("exe")) && exe.is_file()) { continue; }
            let args: Vec<String> = v("launchParam").split_whitespace().take(10).map(String::from).collect();
            let dir = Some(PathBuf::from(v("path"))).filter(|d| d.is_dir()).or_else(|| exe.parent().map(Path::to_path_buf));
            out.push(PlatGame { plat: "gog", id, name, exe: Some(exe.clone()), dir, start: Start::Exe(exe, args) });
        }
    }
    out
}
/// Battle.net's game codes for "launch <code>" (the installer's --uid → the launcher's code)
const BNET_CODES: [(&str, &str); 22] = [("wow", "WoW"), ("wow_classic", "WoWC"), ("wow_classic_era", "WoWCE"), ("fenris", "Fen"), ("diablo3", "D3"), ("osi", "OSI"),
    ("hs_beta", "WTCG"), ("heroes", "Hero"), ("s2", "S2"), ("s1", "S1"), ("w3", "W3"), ("prometheus", "Pro"), ("odin", "ODIN"), ("viper", "VIPR"), ("zeus", "ZEUS"),
    ("fore", "FORE"), ("auks", "AUKS"), ("lazarus", "LAZR"), ("anbs", "ANBS"), ("rtro", "RTRO"), ("wlby", "WLBY"), ("spot", "SPOT")];
fn bnet_games(apps: &[Value]) -> Vec<PlatGame> {
    static UID: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"--uid=([A-Za-z0-9_.\-]+)").unwrap());
    let launcher = apps.iter().find(|a| UID.captures(a["un"].as_str().unwrap_or("")).is_some_and(|c| &c[1] == "battle.net"))
        .and_then(|a| a["icon"].as_str().map(PathBuf::from))
        .or_else(|| Some(PathBuf::from(r"C:\Program Files (x86)\Battle.net\Battle.net.exe")))
        .filter(|p| p.is_file());
    let Some(bnet) = launcher else { return vec![] };
    apps.iter().filter_map(|a| {
        let un = a["un"].as_str().unwrap_or("");
        if !un.contains("Blizzard Uninstaller") { return None; }
        let uid = UID.captures(un)?[1].to_string();
        if uid == "battle.net" { return None; }
        let exe = a["icon"].as_str().map(PathBuf::from).filter(|p| p.extension().is_some_and(|x| x.eq_ignore_ascii_case("exe")) && p.is_file());
        let args = BNET_CODES.iter().find(|(u, _)| *u == uid).map(|(_, c)| vec![format!("--exec=launch {c}")]).unwrap_or_default();
        Some(PlatGame { plat: "bnet", id: uid, name: cut(&a["name"], 120), exe, dir: a["loc"].as_str().map(PathBuf::from).filter(|d| d.is_dir()), start: Start::Exe(bnet.clone(), args) })
    }).collect()
}
fn legacy_games(apps: &[Value]) -> Vec<PlatGame> {
    apps.iter().filter_map(|a| {
        let name = a["name"].as_str().unwrap_or("");
        if !a["pub"].as_str().unwrap_or("").to_lowercase().contains("legacy games") || name.to_lowercase().contains("launcher") { return None; }
        let dir = a["loc"].as_str().map(PathBuf::from).filter(|d| d.is_dir());
        let exe = a["icon"].as_str().map(PathBuf::from).filter(|p| p.extension().is_some_and(|x| x.eq_ignore_ascii_case("exe")) && p.is_file() && !p.to_string_lossy().to_lowercase().contains("unins"))
            .or_else(|| dir.as_deref().and_then(best_exe))?;
        Some(PlatGame { plat: "legacy", id: a["id"].as_str().unwrap_or("").to_string(), name: name.chars().take(120).collect(), exe: Some(exe.clone()), dir, start: Start::Exe(exe, vec![]) })
    }).collect()
}
fn plat_games() -> Vec<PlatGame> {
    let apps = crate::winx::win32_apps();
    let mut v = epic_games();
    v.extend(bnet_games(&apps));
    v.extend(gog_games());
    v.extend(legacy_games(&apps));
    // + the folders you chose for each launcher
    let dirs = plat_dirs();
    for (plat, list) in dirs.iter() {
        if plat == "steam" { continue; }
        for d in list.as_array().into_iter().flatten().filter_map(|d| d.as_str()) { v.extend(scan_plat_dir(plat, Path::new(d))); }
    }
    // the other stores, and the games found on the drives
    let mut have: Vec<PathBuf> = v.iter().filter_map(|g| g.dir.clone()).collect();
    have.extend(steam_dirs());
    let have: Vec<String> = have.iter().map(|d| d.display().to_string().replace('/', "\\").trim_end_matches('\\').to_lowercase()).collect();
    v.extend(crate::pcgames::all(&apps, &have));
    // one game once: the same launcher id, the same program or the same name on a launcher
    let mut seen = HashSet::new();
    v.retain(|g| {
        let exe = g.exe.as_ref().map(|e| e.display().to_string().to_lowercase()).unwrap_or_default();
        let a = seen.insert(format!("{}:{}", g.plat, g.id.to_lowercase()));
        let b = exe.is_empty() || seen.insert(format!("exe:{exe}"));
        let c = seen.insert(format!("{}:name:{}", g.plat, g.name.to_lowercase()));
        a && b && c
    });
    v
}

/// where Steam has its installed games
fn steam_dirs() -> Vec<PathBuf> {
    manifests().iter().filter(|st| st["installdir"].is_string()).map(|st| PathBuf::from(s(st, "_dir")).join("common").join(s(st, "installdir"))).filter(|d| d.is_dir()).collect()
}
/// every folder a launcher already told about (the search through the drives leaves these out)
pub(crate) fn known_dirs(apps: &[Value]) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = steam_dirs();
    for l in [epic_games(), bnet_games(apps), gog_games(), legacy_games(apps)] { v.extend(l.into_iter().filter_map(|g| g.dir)); }
    for (plat, list) in plat_dirs().iter() {
        if plat == "steam" { continue; }
        for d in list.as_array().into_iter().flatten().filter_map(|d| d.as_str()) { v.extend(scan_plat_dir(plat, Path::new(d)).into_iter().filter_map(|g| g.dir)); }
    }
    v
}

/* the folders you chose for each launcher (game-folders.json) */
const PLATS: [&str; 13] = ["steam", "epic", "bnet", "gog", "legacy", "xbox", "ubi", "ea", "rockstar", "riot", "amazon", "itch", "other"];
fn plat_dirs() -> serde_json::Map<String, Value> {
    std::fs::read_to_string(util::data_file("game-folders.json")).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok())
        .and_then(|v| v.as_object().cloned()).unwrap_or_default()
        .into_iter().filter(|(k, _)| PLATS.contains(&k.as_str())).map(|(k, v)| {
            let l: Vec<Value> = v.as_array().cloned().unwrap_or_default().into_iter().filter(|d| d.as_str().is_some_and(|d| Path::new(d).is_absolute())).take(20).collect();
            (k, json!(l))
        }).collect()
}
fn plat_dirs_list(plat: &str) -> Vec<String> {
    plat_dirs().get(plat).and_then(|v| v.as_array().cloned()).unwrap_or_default().into_iter().filter_map(|d| d.as_str().map(String::from)).collect()
}
pub(crate) fn short_hash(x: &str) -> String {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in x.to_lowercase().bytes() { h ^= b as u64; h = h.wrapping_mul(0x100000001b3); }
    format!("{:x}", h)
}
/// a game's folder: its name for showing (the folder name, made readable)
pub(crate) fn dir_name(d: &Path) -> String {
    d.file_name().map(|x| x.to_string_lossy().replace(['_', '.'], " ")).unwrap_or_default().trim().chars().take(120).collect()
}
/// games inside a folder you chose, the way that launcher lays them out
fn scan_plat_dir(plat: &str, root: &Path) -> Vec<PlatGame> {
    let mut out = vec![];
    if !root.is_dir() { return out; }
    // the folder may itself be one game, or hold one game per sub-folder
    let mut dirs = vec![root.to_path_buf()];
    if let Ok(rd) = std::fs::read_dir(root) { dirs.extend(rd.flatten().filter(|e| e.path().is_dir()).map(|e| e.path()).take(400)); }
    for d in dirs {
        let is_root = d == root;
        let g = match plat {
            "epic" => epic_dir(&d),
            "gog" => gog_dir(&d),
            "bnet" => bnet_dir(&d),
            _ => None,
        };
        if let Some(g) = g { out.push(g); continue; }
        // a plain game folder (Legacy Games, or a launcher's game without its own marker file)
        if is_root || is_broad_dir(&d) || SKIP_DIR.is_match(&d.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default()) { continue; }
        if let Some(exe) = best_exe(&d) {
            out.push(PlatGame { plat: plat_static(plat), id: format!("dir:{}", short_hash(&d.display().to_string())), name: dir_name(&d), exe: Some(exe.clone()), dir: Some(d.clone()), start: Start::Exe(exe, vec![]) });
        }
    }
    out
}
fn plat_static(p: &str) -> &'static str { PLATS.iter().find(|x| **x == p).copied().unwrap_or("legacy") }
/// Epic: <game>\.egstore\*.mancpn says which game it is
pub(crate) fn epic_dir(d: &Path) -> Option<PlatGame> {
    let eg = d.join(".egstore");
    let m = std::fs::read_dir(&eg).ok()?.flatten().find(|e| e.file_name().to_string_lossy().to_lowercase().ends_with(".mancpn"))?;
    let v: Value = serde_json::from_str(&std::fs::read_to_string(m.path()).ok()?).ok()?;
    let ok = |x: &str| !x.is_empty() && x.len() <= 100 && x.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.');
    let (app, ns, cid) = (s(&v, "AppName"), s(&v, "CatalogNamespace"), s(&v, "CatalogItemId"));
    if !ok(app) || !ok(ns) || !ok(cid) { return None; }
    let t = crate::covers::epic_titles();
    let name = t.get(cid).or_else(|| t.get(&format!("dir:{}", d.file_name().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default()))).cloned().unwrap_or_else(|| dir_name(d));
    let exe = best_exe(d);
    // Epic's own list doesn't have this copy any more (it was set up again, or the drive was moved): its link would only
    // offer to install the game, so the game's own program is started
    let start = match &exe { Some(e) => Start::Exe(e.clone(), vec![]), None => Start::Url(format!("com.epicgames.launcher://apps/{ns}%3A{cid}%3A{app}?action=launch&silent=true")) };
    Some(PlatGame { plat: "epic", id: app.to_string(), name, exe, dir: Some(d.to_path_buf()), start })
}
/// GOG: <game>\goggame-<id>.info has its id, name and the program to start
pub(crate) fn gog_dir(d: &Path) -> Option<PlatGame> {
    let f = std::fs::read_dir(d).ok()?.flatten().find(|e| { let n = e.file_name().to_string_lossy().to_lowercase(); n.starts_with("goggame-") && n.ends_with(".info") })?;
    let v: Value = serde_json::from_str(&std::fs::read_to_string(f.path()).ok()?).ok()?;
    let id = match &v["gameId"] { Value::String(x) => x.clone(), Value::Number(n) => n.to_string(), _ => return None };
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_digit()) { return None; }
    if !s(&v, "rootGameId").is_empty() && s(&v, "rootGameId") != id { return None; }   // a DLC
    let task = v["playTasks"].as_array().and_then(|a| a.iter().find(|t| t["isPrimary"].as_bool() == Some(true)).or(a.first()).cloned());
    let exe = task.as_ref().and_then(|t| t["path"].as_str()).map(|p| d.join(p)).filter(|p| p.extension().is_some_and(|x| x.eq_ignore_ascii_case("exe")) && p.is_file()).or_else(|| best_exe(d))?;
    let name = Some(cut(&v["name"], 120)).filter(|n| !n.is_empty()).unwrap_or_else(|| dir_name(d));
    Some(PlatGame { plat: "gog", id, name, exe: Some(exe.clone()), dir: Some(d.to_path_buf()), start: Start::Exe(exe, vec![]) })
}
/// Battle.net: a game folder has .build.info; started through Battle.net when the book knows its code
pub(crate) fn bnet_dir(d: &Path) -> Option<PlatGame> {
    if !d.join(".build.info").is_file() { return None; }
    let name = dir_name(d);
    const BY_NAME: [(&str, &str, &str); 10] = [("world of warcraft", "wow", "WoW"), ("diablo iv", "fenris", "Fen"), ("diablo iii", "diablo3", "D3"), ("hearthstone", "hs_beta", "WTCG"),
        ("overwatch", "prometheus", "Pro"), ("starcraft ii", "s2", "S2"), ("heroes of the storm", "heroes", "Hero"), ("warcraft iii", "w3", "W3"), ("diablo ii resurrected", "osi", "OSI"), ("starcraft", "s1", "S1")];
    let low = name.to_lowercase();
    let hit = BY_NAME.iter().find(|(n, _, _)| low == *n);
    let exe = best_exe(d);
    let bnet = crate::winx::win32_apps().iter().find(|a| a["un"].as_str().unwrap_or("").contains("--uid=battle.net")).and_then(|a| a["icon"].as_str().map(PathBuf::from)).filter(|p| p.is_file());
    let start = match (hit, bnet, exe.clone()) {
        (Some((_, _, code)), Some(b), _) => Start::Exe(b, vec![format!("--exec=launch {code}")]),
        (_, _, Some(e)) => Start::Exe(e, vec![]),
        _ => return None,
    };
    Some(PlatGame { plat: "bnet", id: hit.map(|h| h.1.to_string()).unwrap_or_else(|| format!("dir:{}", short_hash(&d.display().to_string()))), name, exe, dir: Some(d.to_path_buf()), start })
}
/// Steam games in the folders you chose for Steam (a library with steamapps\appmanifest_*.acf)
fn steam_extra() -> Vec<(String, String)> {
    let mut out = vec![];
    for d in plat_dirs_list("steam") {
        let p = PathBuf::from(&d);
        let apps = if p.join("steamapps").is_dir() { p.join("steamapps") } else if p.file_name().is_some_and(|n| n.to_string_lossy().eq_ignore_ascii_case("steamapps")) { p } else { continue };
        let Ok(rd) = std::fs::read_dir(&apps) else { continue };
        for e in rd.flatten().take(2000) {
            let n = e.file_name().to_string_lossy().to_string();
            if !(n.starts_with("appmanifest_") && n.ends_with(".acf")) { continue; }
            if let Some(a) = read_vdf(&e.path()) {
                let st = &a["appstate"];
                let (id, name) = (cut(&st["appid"], 12), cut(&st["name"], 200));
                if !id.is_empty() && id.chars().all(|c| c.is_ascii_digit()) && !name.is_empty() && !NOT_GAMES.is_match(&name) { out.push((id, name)); }
            }
        }
    }
    out
}
/// every Steam game: Steam's own libraries and the folders you chose, each once
pub(crate) fn steam_all() -> Vec<(String, String)> {
    let mut v = steam_installed();
    v.extend(steam_extra());
    let mut seen = HashSet::new();
    v.retain(|x| seen.insert(x.0.clone()));
    v.sort_by_key(|x| x.1.to_lowercase());
    v
}

/// the folders chosen for each launcher
#[tauri::command]
pub fn games_plat_folders() -> Value { Value::Object(plat_dirs()) }
/// Add folder: choose a folder where a launcher keeps its games; the book looks for games in it
#[tauri::command]
pub async fn games_plat_folder_add(app: AppHandle, plat: String) -> Result<Value, String> {
    if !PLATS.contains(&plat.as_str()) { return Err("Unknown launcher".into()); }
    let _g = util::single("dialog")?;
    let d = app.dialog().file().set_title("Choose the folder where this launcher keeps its games");
    let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_folder()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(Value::Null) };
    if !p.is_absolute() || !p.is_dir() { return Ok(Value::Null); }
    let mut all = plat_dirs();
    let mut l: Vec<String> = all.get(&plat).and_then(|v| v.as_array().cloned()).unwrap_or_default().into_iter().filter_map(|d| d.as_str().map(String::from)).collect();
    if !l.iter().any(|d| same_dir(Path::new(d), &p)) { l.push(p.display().to_string()); }
    all.insert(plat.clone(), json!(l.into_iter().take(20).collect::<Vec<_>>()));
    let _ = util::write_atomic(&util::data_file("game-folders.json"), Value::Object(all.clone()).to_string().as_bytes());
    Ok(Value::Object(all))
}
#[tauri::command]
pub fn games_plat_folder_remove(plat: String, path: String) -> Value {
    let mut all = plat_dirs();
    if let Some(v) = all.get_mut(&plat) {
        let l: Vec<Value> = v.as_array().cloned().unwrap_or_default().into_iter().filter(|d| !d.as_str().is_some_and(|d| same_dir(Path::new(d), Path::new(&path)))).collect();
        *v = json!(l);
    }
    let _ = util::write_atomic(&util::data_file("game-folders.json"), Value::Object(all.clone()).to_string().as_bytes());
    Value::Object(all)
}
static ICONS: Lazy<Mutex<HashMap<String, String>>> = Lazy::new(|| Mutex::new(HashMap::new()));
/// the programs' icons, all in one go (kept while the book runs)
async fn icons_for(exes: Vec<String>) {
    let need: Vec<String> = { let c = ICONS.lock().map(|c| c.clone()).unwrap_or_default(); exes.into_iter().filter(|e| !c.contains_key(e)).take(80).collect() };
    if need.is_empty() { return; }
    let script = format!("{}Add-Type -AssemblyName System.Drawing
$o = @{{}}; foreach ($p in $A.p) {{ try {{ $i = [System.Drawing.Icon]::ExtractAssociatedIcon($p); $m = New-Object IO.MemoryStream; $i.ToBitmap().Save($m, [System.Drawing.Imaging.ImageFormat]::Png); $o[$p] = [Convert]::ToBase64String($m.ToArray()) }} catch {{ $o[$p] = '' }} }}
$o | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "p": need })));
    let got = crate::ps::run_ps(&script, false).await.unwrap_or(Value::Null);
    if let Ok(mut c) = ICONS.lock() {
        for e in need {
            let b = got[&e].as_str().filter(|b| !b.is_empty() && b.len() < 400_000 && b.bytes().all(|c| c.is_ascii_alphanumeric() || b"+/=".contains(&c)));
            c.insert(e, b.map(|b| format!("data:image/png;base64,{b}")).unwrap_or_default());
        }
    }
}

/// every launcher's installed games, and which launchers are on this PC
#[tauri::command]
pub async fn games_platforms() -> Value {
    let (steam, pt, other) = tauri::async_runtime::spawn_blocking(|| (steam_all(), steam_playtime(), plat_games())).await.unwrap_or_default();
    icons_for(other.iter().filter_map(|g| g.exe.as_ref().map(|e| e.display().to_string())).collect()).await;
    let icons = ICONS.lock().map(|c| c.clone()).unwrap_or_default();
    let (favs, fav_ids): (HashSet<String>, HashSet<String>) = DB.lock().map(|db| (
        db.games.iter().filter(|g| s(g, "kind") == "steam").map(|g| s(g, "appid").to_string()).collect(),
        db.games.iter().filter(|g| !s(g, "plat").is_empty()).map(|g| format!("{}:{}", s(g, "plat"), s(g, "platId"))).collect())).unwrap_or_default();
    let mut list: Vec<Value> = steam.into_iter().map(|(a, n)| {
        let p = pt.get(&a);
        json!({ "plat": "steam", "id": a, "name": n, "hours": p.map(|x| x.0 / 60.0).unwrap_or(0.0), "lastPlayed": p.map(|x| x.1 * 1000.0).unwrap_or(0.0),
            "cover": if steam_cover_file(&a).is_some() { format!("http://twbimg.localhost/steam/{a}") } else { String::new() },
            "coverWeb": format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{a}/library_600x900.jpg"), "fav": favs.contains(&a) })
    }).collect();
    // covers for the games that are not on Steam: looked up once in the background (covers.rs)
    crate::covers::fill(other.iter().map(|g| (g.plat.to_string(), g.name.clone())).collect());
    let why = crate::pcgames::reasons();
    let mut rest: Vec<Value> = other.iter().map(|g| json!({ "why": why.get(&g.id), "dir": g.dir.as_ref().map(|d| d.display().to_string()), "plat": g.plat, "id": g.id, "name": g.name, "hours": 0, "cover": crate::covers::cached(&g.name), "coverWeb": "",
        "lost": g.plat == "epic" && matches!(g.start, Start::Exe(..)),
        "icon": g.exe.as_ref().and_then(|e| icons.get(&e.display().to_string()).cloned()).unwrap_or_default(),
        "fav": fav_ids.contains(&format!("{}:{}", g.plat, g.id)) || (g.id.starts_with("pc:") && fav_ids.iter().any(|f| f.ends_with(&g.id))) })).collect();
    rest.sort_by_key(|g| s(g, "name").to_lowercase());
    list.extend(rest);
    let have = |p: &str| list.iter().any(|g| s(g, "plat") == p);
    let apps_have = |re: &str| { let r = regex::Regex::new(re).unwrap(); crate::winx::win32_apps().iter().any(|a| r.is_match(a["name"].as_str().unwrap_or(""))) };
    let launchers = json!({ "steam": STEAM_ROOT.is_some(), "epic": have("epic") || apps_have(r"(?i)^Epic Games Launcher"), "bnet": have("bnet") || apps_have(r"(?i)^Battle\.net$"),
        "gog": have("gog") || apps_have(r"(?i)^GOG GALAXY"), "legacy": have("legacy") || apps_have(r"(?i)^Legacy Games Launcher"),
        "ubi": have("ubi") || apps_have(r"(?i)^Ubisoft Connect"), "ea": have("ea") || apps_have(r"(?i)^EA app"), "amazon": have("amazon") || apps_have(r"(?i)^Amazon Games") });
    json!({ "games": list, "launchers": launchers, "folders": plat_dirs(), "scan": crate::pcgames::state() })
}
fn find_plat(plat: &str, id: &str) -> Option<PlatGame> {
    plat_games().into_iter().find(|g| g.plat == plat && g.id == id)
}
/// a game that is installed here, for Game repair and Mods
#[derive(Clone, Debug)]
pub struct Game { pub plat: String, pub id: String, pub name: String, pub dir: PathBuf, pub exe: Option<PathBuf> }
pub fn installed() -> Vec<Game> {
    let mut v: Vec<Game> = steam_installed().into_iter().filter(|(_, n)| !NOT_GAMES.is_match(n)).filter_map(|(id, name)| steam_install_dir(&id).filter(|d| d.is_dir()).map(|dir| Game { plat: "steam".into(), id, name, dir, exe: None })).collect();
    v.extend(plat_games().into_iter().filter_map(|g| g.dir.filter(|d| d.is_dir()).map(|dir| Game { plat: g.plat.into(), id: g.id, name: g.name, dir, exe: g.exe })));
    // the ones you added yourself as a program
    let own: Vec<Value> = DB.lock().map(|d| d.games.iter().filter(|g| s(g, "kind") != "steam" && s(g, "plat").is_empty()).cloned().collect()).unwrap_or_default();
    for g in own {
        let Some(dir) = game_root(&g).filter(|d| d.is_dir()) else { continue };
        if v.iter().any(|x| same_dir(&x.dir, &dir)) { continue; }
        v.push(Game { plat: "fav".into(), id: s(&g, "id").into(), name: s(&g, "name").into(), dir, exe: Some(PathBuf::from(s(&g, "exe"))).filter(|e| e.is_file()) });
    }
    v.retain(|g| !is_broad_dir(&g.dir));
    v.sort_by_key(|g| g.name.to_lowercase());
    v
}
pub fn game_of(plat: &str, id: &str) -> Option<Game> { installed().into_iter().find(|g| g.plat == plat && g.id == id) }
pub(crate) fn proc_path(pid: u32) -> Option<String> { let (h, p, _) = open_proc(pid)?; unsafe { let _ = windows::Win32::Foundation::CloseHandle(h); } Some(p).filter(|p| !p.is_empty()) }
pub(crate) fn end_proc(pid: u32) -> bool {
    use windows::Win32::System::Threading::{OpenProcess, TerminateProcess, PROCESS_TERMINATE};
    unsafe { OpenProcess(PROCESS_TERMINATE, false, pid).map(|h| { let r = TerminateProcess(h, 1).is_ok(); let _ = windows::Win32::Foundation::CloseHandle(h); r }).unwrap_or(false) }
}
/// where a game lies on this PC, and its size when Steam keeps it
pub(crate) fn place_of(plat: &str, id: &str) -> (Option<PathBuf>, u64) {
    if plat == "steam" {
        let size = manifests().iter().find(|m| cut(&m["appid"], 12) == id).map(|m| num(&m["SizeOnDisk"])).unwrap_or(0);
        return (steam_install_dir(id), size);
    }
    if plat == "fav" {
        let Some(g) = DB.lock().ok().and_then(|db| db.games.iter().find(|g| s(g, "id") == id).cloned()) else { return (None, 0) };
        if s(&g, "kind") == "steam" { return place_of("steam", s(&g, "appid")); }
        if !s(&g, "plat").is_empty() { let r = place_of(s(&g, "plat"), s(&g, "platId")); if r.0.is_some() { return r; } }
        return (game_root(&g), 0);
    }
    (find_plat(plat, id).and_then(|g| g.dir), 0)
}
/// through Steam, with Steam's own window kept out of the way
fn start_steam(app: &AppHandle, id: &str) -> bool {
    if crate::quiet::steam_cold(id) { crate::quiet::keep_down("steam"); return true; }
    crate::quiet::keep_down("steam");
    app.opener().open_url(format!("steam://rungameid/{id}"), None::<&str>).is_ok()
}
fn start_plat(app: &AppHandle, g: &PlatGame) -> bool {
    crate::quiet::keep_down(g.plat);
    // a game Epic has forgotten still signs in through the launcher: have it ready in the background
    if g.plat == "epic" && matches!(g.start, Start::Exe(..)) { let _ = crate::quiet::start("epic"); }
    match &g.start {
        Start::Url(u) => app.opener().open_url(u.clone(), None::<&str>).is_ok(),
        Start::Exe(exe, args) => {
            let mut c = std::process::Command::new(exe);
            c.args(args);
            // Battle.net runs from its own folder; a game from its install folder
            let dir = if g.plat == "bnet" { exe.parent() } else { g.dir.as_deref().or(exe.parent()) };
            if let Some(d) = dir { c.current_dir(d); }
            c.spawn().is_ok()
        }
    }
}
/// Play a game from a launcher's tab (found again here by its id — nothing from the page is run)
#[tauri::command]
pub async fn games_plat_play(app: AppHandle, plat: String, id: String) -> bool {
    if plat == "steam" {
        if id.is_empty() || id.len() > 10 || !id.chars().all(|c| c.is_ascii_digit()) { return false; }
        return start_steam(&app, &id);
    }
    let Some(g) = tauri::async_runtime::spawn_blocking(move || find_plat(&plat, &id)).await.ok().flatten() else { return false };
    start_plat(&app, &g)
}
/// ☆: add a launcher's game to Favorites (its hours are counted from then on)
#[tauri::command]
pub async fn games_plat_fav(plat: String, id: String) -> Result<Value, String> {
    if plat == "steam" {
        let name = tauri::async_runtime::spawn_blocking(steam_all).await.unwrap_or_default().into_iter().find(|(a, _)| *a == id).map(|(_, n)| n).ok_or("Not installed")?;
        return games_add_steam(json!(id), json!(name));
    }
    let (p2, i2) = (plat.clone(), id.clone());
    let g = tauri::async_runtime::spawn_blocking(move || find_plat(&p2, &i2)).await.ok().flatten().ok_or("Not installed")?;
    let exe = g.exe.clone().ok_or("The book can't find this game's program")?;
    if let Some(found) = has_exe(&exe) {
        // already a favourite as a program: remember which launcher it belongs to
        if let Ok(mut db) = DB.lock() {
            if let Some(x) = db.games.iter_mut().find(|x| s(x, "id") == found) { x["plat"] = json!(plat); x["platId"] = json!(id); }
            save(&mut db);
        }
        return Ok(json!(found));
    }
    let icon = exe_icon(&exe.display().to_string()).await;
    let mut db = DB.lock().map_err(|_| "Busy")?;
    if db.games.iter().any(|x| s(x, "plat") == plat && s(x, "platId") == id) { return Ok(Value::Null); }
    if db.games.len() >= 500 { return Err("Library is full".into()); }
    let nid = uid();
    db.games.push(json!({ "id": nid, "kind": "exe", "name": g.name, "exe": exe.display().to_string(),
        "procName": exe.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default(),
        "folder": g.dir.as_ref().map(|d| d.display().to_string()), "plat": plat, "platId": id,
        "icon": icon, "tracked": 0, "manualHours": 0, "sessions": [], "added": now() }));
    save(&mut db);
    Ok(json!(nid))
}
#[cfg(test)]
mod plat_tests {
    #[test]
    #[ignore]
    fn list_launcher_games() {
        println!("libs: {:?}", super::steam_libraries());
        let st = super::steam_installed();
        println!("steam: {} games, {} unique ids", st.len(), st.iter().map(|x| &x.0).collect::<std::collections::HashSet<_>>().len());
        for g in super::plat_games() {
            let st = match &g.start { super::Start::Url(u) => u.clone(), super::Start::Exe(e, a) => format!("{} {:?}", e.display(), a) };
            println!("{} | {} | {} | exe={:?} | {}", g.plat, g.id, g.name, g.exe, st);
        }
    }
}


/* =======================================================
   Gaming › Updates and Patch notes
   ======================================================= */
fn num(v: &Value) -> u64 { v.as_str().and_then(|x| x.trim().parse::<u64>().ok()).or_else(|| v.as_u64()).unwrap_or(0) }
/// what Steam is downloading right now (read from its own files, for the progress in the book)
#[tauri::command]
pub async fn games_progress() -> Value {
    tauri::async_runtime::spawn_blocking(|| json!(steam_update_rows().into_iter().filter(|r| r["status"] != json!("ok")).collect::<Vec<_>>())).await.unwrap_or(json!([]))
}
/// take a game off the PC with its own uninstaller (Steam, or the one the game registered in Windows); it asks before it starts
#[tauri::command]
pub async fn games_uninstall(app: AppHandle, plat: String, id: String) -> Result<String, String> {
    if plat == "steam" {
        if id.is_empty() || id.len() > 10 || !id.chars().all(|c| c.is_ascii_digit()) { return Err("Not a Steam game".into()); }
        app.opener().open_url(format!("steam://uninstall/{id}"), None::<&str>).map_err(|_| "Steam isn’t on this PC".to_string())?;
        return Ok("Steam asks if you are sure — press Uninstall there".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let g = find_plat(&plat, &id).ok_or("The game wasn’t found")?;
        let dir = g.dir.clone().ok_or("Its folder wasn’t found")?;
        let apps = crate::winx::win32_apps();
        let hit = apps.iter().find(|a| !s(a, "loc").is_empty() && same_dir(Path::new(s(a, "loc")), &dir)).or_else(|| apps.iter().find(|a| s(a, "name").eq_ignore_ascii_case(&g.name)));
        let un = hit.map(|a| s(a, "un").to_string()).filter(|u| !u.is_empty()).ok_or(if plat == "epic" { "Epic has no uninstaller of its own: remove it in the Epic Games Launcher › Library, or delete its folder in My files" } else { "This game has no uninstaller. Its folder can be deleted in My files" })?;
        crate::winx::launch_uninstall_pub(&un)?;
        Ok("The game’s own uninstaller has opened".into())
    }).await.map_err(|e| e.to_string())?
}
/// every installed game with whether it needs an update.
/// Steam: its own files say so (an update Steam knows about but hasn't installed). GOG: the newest build on GOG
/// compared with the installed version. Epic and Battle.net keep their games up to date themselves.
fn steam_update_rows() -> Vec<Value> {
    let mut seen = HashSet::new();
    let mut out = vec![];
    for m in manifests() {
        let (id, name) = (cut(&m["appid"], 12), cut(&m["name"], 200));
        if id.is_empty() || name.is_empty() || NOT_GAMES.is_match(&name) || !seen.insert(id.clone()) { continue; }
        let flags = num(&m["StateFlags"]);
        let (build, target) = (num(&m["buildid"]), num(&m["TargetBuildID"]));
        let (todl, dl) = (num(&m["BytesToDownload"]), num(&m["BytesDownloaded"]));
        let status = if flags & (256 | 1024 | 1048576 | 2097152 | 4194304 | 131072) != 0 { "updating" }
            else if flags & 512 != 0 { "paused" }
            else if flags & 2 != 0 || (target > 0 && target != build) || todl > dl { "update" }
            else { "ok" };
        out.push(json!({ "plat": "steam", "id": id, "name": name, "status": status, "ver": if build > 0 { format!("Build {build}") } else { String::new() },
            "size": num(&m["SizeOnDisk"]), "left": todl.saturating_sub(dl), "todo": todl, "done": dl, "updated": num(&m["LastUpdated"]) * 1000 }));
    }
    out
}
fn gog_installed_ver(id: &str) -> String {
    use winreg::{enums::*, RegKey};
    for path in [r"SOFTWARE\WOW6432Node\GOG.com\Games", r"SOFTWARE\GOG.com\Games"] {
        if let Ok(k) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey_with_flags(format!("{path}\\{id}"), KEY_READ) {
            for n in ["ver", "version", "buildId"] { if let Ok(v) = k.get_value::<String, _>(n) { if !v.trim().is_empty() { return v.trim().chars().take(40).collect(); } } }
        }
    }
    String::new()
}
fn epic_versions() -> HashMap<String, String> {
    let dir = PathBuf::from(std::env::var("ProgramData").unwrap_or_else(|_| r"C:\ProgramData".into())).join(r"Epic\EpicGamesLauncher\Data\Manifests");
    let mut m = HashMap::new();
    if let Ok(rd) = std::fs::read_dir(dir) {
        for e in rd.flatten().take(500) {
            if let Some(v) = std::fs::read_to_string(e.path()).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()) {
                m.insert(s(&v, "AppName").to_string(), s(&v, "AppVersionString").chars().take(60).collect());
            }
        }
    }
    m
}
static GOG_LATEST: Lazy<Mutex<HashMap<String, (u64, String, f64)>>> = Lazy::new(|| Mutex::new(HashMap::new()));
/// the newest public Windows build of a GOG game: (version, published)
async fn gog_latest(id: &str) -> Option<(String, f64)> {
    if let Some((at, v, d)) = GOG_LATEST.lock().ok().and_then(|m| m.get(id).cloned()) { if util::now_ms().saturating_sub(at) < 3 * 3600_000 { return Some((v, d)); } }
    let j = util::get_json(&format!("https://content-system.gog.com/products/{id}/os/windows/builds?generation=2"), 2 << 20).await.ok()?;
    let b = j["items"].as_array()?.iter().find(|b| b["branch"].is_null() && b["public"].as_bool() != Some(false))?.clone();
    let v: String = cut(&b["version_name"], 60);
    let d = b["date_published"].as_str().and_then(|x| chrono::DateTime::parse_from_rfc3339(x).ok()).map(|x| x.timestamp_millis() as f64).unwrap_or(0.0);
    if let Ok(mut m) = GOG_LATEST.lock() { m.insert(id.to_string(), (util::now_ms(), v.clone(), d)); }
    Some((v, d))
}
#[tauri::command]
pub async fn games_updates() -> Value {
    let (mut rows, others, epic) = tauri::async_runtime::spawn_blocking(|| (steam_update_rows(), plat_games(), epic_versions())).await.unwrap_or_default();
    let mut gog = vec![];
    for g in others {
        match g.plat {
            "gog" => { let have = gog_installed_ver(&g.id); gog.push((g.id.clone(), g.name.clone(), have)); }
            "epic" => rows.push(json!({ "plat": "epic", "id": g.id, "name": g.name, "status": "launcher", "ver": epic.get(&g.id).cloned().unwrap_or_default() })),
            "bnet" => rows.push(json!({ "plat": "bnet", "id": g.id, "name": g.name, "status": "launcher", "ver": "" })),
            _ => rows.push(json!({ "plat": g.plat, "id": g.id, "name": g.name, "status": "none", "ver": "" })),
        }
    }
    // GOG: ask GOG for the newest build, a few at a time
    for chunk in gog.chunks(6) {
        let hs: Vec<_> = chunk.iter().map(|(id, _, _)| { let id = id.clone(); tauri::async_runtime::spawn(async move { gog_latest(&id).await }) }).collect();
        for ((id, name, have), h) in chunk.iter().zip(hs) {
            let latest = h.await.ok().flatten();
            let status = match &latest { Some((v, _)) if !have.is_empty() && !v.is_empty() && crate::notify::cmp_ver(v, have) > 0 => "update", Some(_) if !have.is_empty() => "ok", _ => "launcher" };
            rows.push(json!({ "plat": "gog", "id": id, "name": name, "status": status, "ver": have, "latest": latest.as_ref().map(|l| l.0.clone()).unwrap_or_default() }));
        }
    }
    rows.sort_by_key(|r| r["name"].as_str().unwrap_or("").to_lowercase());
    json!({ "games": rows, "at": util::now_ms() })
}
/// Update a game: Steam verifies it and downloads what is missing or out of date (the update); GOG Galaxy and
/// Battle.net open on the game, where their Update button is; Epic opens (it updates its games itself)
#[tauri::command]
pub async fn games_update_game(app: AppHandle, plat: String, id: String) -> Result<Value, String> {
    let ok_id = |x: &str, n: usize| !x.is_empty() && x.len() <= n && x.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.');
    let url = match plat.as_str() {
        "steam" if id.chars().all(|c| c.is_ascii_digit()) && ok_id(&id, 10) => format!("steam://validate/{id}"),
        "gog" if id.chars().all(|c| c.is_ascii_digit()) && ok_id(&id, 14) => format!("goggalaxy://openGameView/{id}"),
        // Battle.net too: it updates its games by itself while it runs
        "bnet" if ok_id(&id, 30) => { crate::quiet::start("bnet")?; return Ok(json!({ "how": "Battle.net is running in the background and updates its games by itself. A game that still needs an update gets it when you press Play." })); }
        // Epic updates its games by itself while it runs: start it in the background, no window needed
        "epic" => { crate::quiet::start("epic")?; return Ok(json!({ "how": "Epic is running in the background and updates its games by itself. A game that still needs an update gets it when you press Play." })); }
        _ => return Err("This launcher has no updates the book can start".into()),
    };
    // Steam needs no one to press anything; GOG GALAXY has its own Update button, so its window may show
    if plat == "steam" { crate::quiet::keep_down("steam"); }
    app.opener().open_url(url, None::<&str>).map_err(|_| "The launcher isn't on this PC".to_string())?;
    Ok(json!({ "how": match plat.as_str() { "steam" => "Steam is checking the game and downloading its update in the background", "gog" => "GOG GALAXY opened on the game — it updates it there", _ => "Epic Games Launcher opened — it updates its games by itself" } }))
}

/* ---- patch notes ---- */
static GNOTES: Lazy<Mutex<HashMap<String, (u64, Value)>>> = Lazy::new(|| Mutex::new(HashMap::new()));
/// BBCode / HTML from Steam news and GOG changelogs → plain text with "# " headings and "- " bullets
pub fn news_text(raw: &str) -> String {
    static RULES: Lazy<Vec<(regex::Regex, &'static str)>> = Lazy::new(|| vec![
        (regex::Regex::new(r"(?is)\[img\].*?\[/img\]|\{STEAM_CLAN_IMAGE\}\S*|\[previewyoutube[^\]]*\].*?\[/previewyoutube\]|\[video[^\]]*\].*?\[/video\]").unwrap(), ""),
        (regex::Regex::new(r"(?i)\[h[1-6]\]|<h[1-6][^>]*>").unwrap(), "\n# "),
        (regex::Regex::new(r"(?i)\[/h[1-6]\]|</h[1-6]>").unwrap(), "\n"),
        (regex::Regex::new(r"(?i)\[\*\]|<li[^>]*>").unwrap(), "\n- "),
        (regex::Regex::new(r"(?i)\[/?(list|olist|p|quote|table|tr|td|th|code|noparse|spoiler)[^\]]*\]|</?(ul|ol|p|div|table|tr|td)[^>]*>|</li>|<br\s*/?>").unwrap(), "\n"),
        (regex::Regex::new(r"(?i)\[url=[^\]]*\]|\[/url\]|\[/\*\]|\[/?(b|i|u|strike|hr)\]|<[^>]+>").unwrap(), ""),
    ]);
    let mut t = raw.replace("\\[", "[").replace("\\]", "]");
    for (re, to) in RULES.iter() { t = re.replace_all(&t, *to).to_string(); }
    let t = t.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace("&nbsp;", " ");
    let mut out: Vec<String> = vec![];
    for l in t.lines() {
        let l = l.trim();
        if l.is_empty() && out.last().is_some_and(|x| x.is_empty()) { continue; }
        if l == "#" || l == "-" { continue; }
        out.push(l.to_string());
    }
    out.join("\n").trim().chars().take(30_000).collect()
}
static IS_PATCH: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)patch|update|hotfix|notes|changelog|fix|version|v\d|\d+\.\d+").unwrap());
pub async fn steam_news(id: &str, full: bool) -> Result<Vec<Value>, String> {
    let j = util::get_json(&format!("https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid={id}&count={}&maxlength={}&feeds=steam_community_announcements", if full { 25 } else { 12 }, if full { 0 } else { 400 }), 8 << 20).await?;
    let items = j["appnews"]["newsitems"].as_array().cloned().unwrap_or_default();
    let mut v: Vec<Value> = items.iter().filter(|n| {
        let tagged = n["tags"].as_array().is_some_and(|t| t.iter().any(|x| x.as_str() == Some("patchnotes")));
        tagged || IS_PATCH.is_match(n["title"].as_str().unwrap_or(""))
    }).map(|n| json!({ "title": cut(&n["title"], 200), "date": n["date"].as_f64().unwrap_or(0.0) * 1000.0,
        "url": n["url"].as_str().filter(|u| u.starts_with("https://")).unwrap_or(""), "text": news_text(n["contents"].as_str().unwrap_or("")) })).collect();
    v.truncate(if full { 15 } else { 1 });
    Ok(v)
}
async fn gog_changelog(id: &str) -> Result<Vec<Value>, String> {
    let j = util::get_json(&format!("https://api.gog.com/products/{id}?expand=changelog"), 4 << 20).await?;
    let c = j["changelog"].as_str().unwrap_or("");
    if c.is_empty() { return Ok(vec![]); }
    Ok(vec![json!({ "title": "Changelog", "date": 0, "url": format!("https://www.gog.com/game/{}", s(&j, "slug")), "text": news_text(c) })])
}
const BNET_NEWS: [(&str, &str); 6] = [("wow", "https://worldofwarcraft.blizzard.com/en-us/news"), ("wow_classic", "https://worldofwarcraft.blizzard.com/en-us/news"),
    ("fenris", "https://news.blizzard.com/en-us/diablo4"), ("diablo3", "https://news.blizzard.com/en-us/diablo3"), ("hs_beta", "https://hearthstone.blizzard.com/en-us/news"), ("prometheus", "https://overwatch.blizzard.com/en-us/news/patch-notes/")];
async fn notes_for(plat: &str, id: &str, full: bool) -> Value {
    let key = format!("{plat}:{id}:{full}");
    if let Some((at, v)) = GNOTES.lock().ok().and_then(|m| m.get(&key).cloned()) { if util::now_ms().saturating_sub(at) < 3 * 3600_000 { return v; } }
    let v = match plat {
        "steam" if id.chars().all(|c| c.is_ascii_digit()) && id.len() <= 10 => match steam_news(id, full).await { Ok(n) => json!({ "notes": n }), Err(e) => json!({ "notes": [], "error": e }) },
        "gog" if id.chars().all(|c| c.is_ascii_digit()) && id.len() <= 14 => match gog_changelog(id).await { Ok(n) => json!({ "notes": n }), Err(e) => json!({ "notes": [], "error": e }) },
        "bnet" => json!({ "notes": [], "link": BNET_NEWS.iter().find(|(u, _)| *u == id).map(|x| x.1).unwrap_or("https://news.blizzard.com/") }),
        _ => json!({ "notes": [] }),
    };
    if v["error"].is_null() { if let Ok(mut m) = GNOTES.lock() { if m.len() > 600 { m.clear(); } m.insert(key, (util::now_ms(), v.clone())); } }
    v
}
/// the newest patch notes of every installed game (title and date, for the list)
#[tauri::command]
pub async fn games_notes_list() -> Value {
    let (steam, others) = tauri::async_runtime::spawn_blocking(|| (steam_all(), plat_games())).await.unwrap_or_default();
    let mut all: Vec<(String, String, String)> = steam.into_iter().map(|(id, n)| ("steam".to_string(), id, n)).collect();
    all.extend(others.into_iter().map(|g| (g.plat.to_string(), g.id, g.name)));
    let mut rows = vec![];
    for chunk in all.chunks(8) {
        let hs: Vec<_> = chunk.iter().map(|(p, id, _)| { let (p, id) = (p.clone(), id.clone()); tauri::async_runtime::spawn(async move { notes_for(&p, &id, false).await }) }).collect();
        for ((p, id, name), h) in chunk.iter().zip(hs) {
            let v = h.await.unwrap_or(Value::Null);
            let last = v["notes"].as_array().and_then(|a| a.first().cloned());
            rows.push(json!({ "plat": p, "id": id, "name": name, "title": last.as_ref().map(|l| l["title"].clone()), "date": last.as_ref().map(|l| l["date"].clone()), "link": v["link"] }));
        }
    }
    json!({ "games": rows, "at": util::now_ms() })
}
/* ---- suggested games (Gaming › This PC › Suggested games) ----
   From SteamSpy's public lists: the games of a tag (genre) with their reviews, owners and price,
   and the tags of one game (to learn what you like from what you play). Read only, cached 12 h. */
static SUG: Lazy<Mutex<HashMap<String, (u64, Value)>>> = Lazy::new(|| Mutex::new(HashMap::new()));
async fn sug_cached(key: String, url: String) -> Result<Value, String> {
    if let Some((at, v)) = SUG.lock().ok().and_then(|m| m.get(&key).cloned()) { if util::now_ms().saturating_sub(at) < 12 * 3600_000 { return Ok(v); } }
    let v = util::get_json(&url, 12 << 20).await?;
    if let Ok(mut m) = SUG.lock() { if m.len() > 200 { m.clear(); } m.insert(key, (util::now_ms(), v.clone())); }
    Ok(v)
}
fn owners_low(v: &Value) -> u64 { v.as_str().unwrap_or("").split("..").next().unwrap_or("").chars().filter(|c| c.is_ascii_digit()).collect::<String>().parse().unwrap_or(0) }
/// the best-reviewed games of one Steam tag (genre)
#[tauri::command]
pub async fn sug_tag(tag: String) -> Result<Value, String> {
    if tag.is_empty() || tag.len() > 40 || !tag.chars().all(|c| c.is_ascii_alphanumeric() || " &'-".contains(c)) { return Err("Unknown genre".into()); }
    let enc: String = tag.bytes().map(|b| if b.is_ascii_alphanumeric() { (b as char).to_string() } else { format!("%{b:02X}") }).collect();
    let j = sug_cached(format!("tag:{tag}"), format!("https://steamspy.com/api.php?request=tag&tag={enc}")).await?;
    let mut v: Vec<Value> = j.as_object().map(|o| o.values().filter_map(|g| {
        let id = g["appid"].as_u64()?; let pos = g["positive"].as_u64().unwrap_or(0); let neg = g["negative"].as_u64().unwrap_or(0);
        (pos + neg >= 200).then(|| json!({ "id": id, "name": cut(&g["name"], 120), "dev": cut(&g["developer"], 80), "pub": cut(&g["publisher"], 80),
            "pos": pos, "neg": neg, "owners": owners_low(&g["owners"]), "price": g["initialprice"].as_str().and_then(|p| p.parse::<u64>().ok()).unwrap_or(0),
            "now": g["price"].as_str().and_then(|p| p.parse::<u64>().ok()).unwrap_or(0), "hours": g["median_forever"].as_u64().unwrap_or(0) / 60 }))
    }).collect()).unwrap_or_default();
    v.sort_by_key(|g| std::cmp::Reverse(g["pos"].as_u64().unwrap_or(0)));
    v.truncate(500);
    Ok(json!({ "tag": tag, "games": v }))
}
/// the tags and genres of one Steam game; a name is looked up in the Steam store first
#[tauri::command]
pub async fn sug_app(appid: Option<String>, name: Option<String>) -> Result<Value, String> {
    let id = match appid.filter(|a| !a.is_empty() && a.len() <= 10 && a.chars().all(|c| c.is_ascii_digit())) {
        Some(a) => a,
        None => crate::notify::steam_id_for(&name.unwrap_or_default()).await.ok_or("Not found on Steam")?,
    };
    let j = sug_cached(format!("app:{id}"), format!("https://steamspy.com/api.php?request=appdetails&appid={id}")).await?;
    let mut tags: Vec<(String, u64)> = j["tags"].as_object().map(|o| o.iter().map(|(k, v)| (k.chars().take(40).collect(), v.as_u64().unwrap_or(0))).collect()).unwrap_or_default();
    tags.sort_by_key(|t| std::cmp::Reverse(t.1)); tags.truncate(15);
    Ok(json!({ "id": id, "name": cut(&j["name"], 120), "genre": cut(&j["genre"], 200), "tags": tags.into_iter().map(|t| t.0).collect::<Vec<_>>() }))
}
/// all recent patch notes of one game, in full
#[tauri::command]
pub async fn games_notes(plat: String, id: String) -> Value { notes_for(&plat, &id, true).await }

#[cfg(test)]
mod upd_tests {
    use super::*;
    #[test]
    fn bbcode_becomes_text() {
        let t = news_text("[h2]Fixes[/h2][list][*]Crash fixed[/*][*][b]Faster[/b] loading[/list][img]{STEAM_CLAN_IMAGE}/x.png[/img]");
        assert_eq!(t, "# Fixes\n\n- Crash fixed\n- Faster loading");
    }
    #[test]
    #[ignore]
    fn list_updates() {
        let r = tauri::async_runtime::block_on(games_updates());
        for g in r["games"].as_array().unwrap().iter().filter(|g| g["status"] != "ok") { println!("{} {} {} {}", g["plat"], g["name"], g["status"], g["ver"]); }
        let n = tauri::async_runtime::block_on(notes_for("steam", "1245620", true));
        println!("elden ring notes: {}", n["notes"].as_array().map(|a| a.len()).unwrap_or(0));
        if let Some(x) = n["notes"].as_array().and_then(|a| a.first()) { println!("{}\n{}", x["title"], x["text"].as_str().unwrap_or("").chars().take(300).collect::<String>()); }
    }
}
