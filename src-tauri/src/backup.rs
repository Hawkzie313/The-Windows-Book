//! Backup of the whole book (⚙ Settings › Backup): one file the user keeps wherever they like,
//! e.g. before reinstalling Windows, and imports again later.
//!
//! The file holds the app core's own saved files (games, hours, films and what you have seen, playlists, downloads,
//! notes, notifications, tools…), the pictures that go with them (covers, stills) and the page's saved choices
//! (profiles, look, planner, page settings). Never a sign-in: see `without_logins`.
//! It is a packed file (tar + gzip): first book.json with all of the above, then the pictures. Backups from before 1.0.0
//! are plain JSON without pictures, and still come in.
//! Importing never writes straight over files the running book still has open: the files are
//! put in a "restore" folder, the book restarts, and they are moved into place at the very
//! start, before anything is loaded.

use crate::util;
use serde_json::{json, Map, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

const APP_ID: &str = "the-windows-book";
const FORMAT: u64 = 2;
/// downloaded caches and this-PC-only state: not worth carrying to another Windows
const SKIP: [&str; 6] = ["rates.json", "sc-keys-cache.json", "zip-update.json", "disk-health.json", "sc-stats.json", "game-stats.json"];
const MAX_FILE: u64 = 40 * 1024 * 1024;
const MAX_BACKUP: u64 = 200 * 1024 * 1024;
const MAX_BOOK: u64 = 400 * 1024 * 1024;

/// the backup picked in Import, waiting for the user to press Restore
static PICKED: Mutex<Option<(Value, Option<PathBuf>)>> = Mutex::new(None);

fn restore_dir() -> PathBuf {
    util::data_dir().join("restore-pending")
}

/// a plain file name the book itself saves (no folders, no tricks)
fn plain_name(n: &str) -> bool {
    n.len() <= 64
        && n.ends_with(".json")
        && !n.starts_with('.')
        && n.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
        && !n.contains("..")
}
fn ok_name(n: &str) -> bool { plain_name(n) && !SKIP.contains(&n) }

fn collect_files(dir: &Path) -> Map<String, Value> {
    let mut out = Map::new();
    if let Ok(rd) = std::fs::read_dir(dir) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let Ok(md) = e.metadata() else { continue };
            if !md.is_file() || md.len() > MAX_FILE || !ok_name(&name) {
                continue;
            }
            // only files that really are JSON (so a restore can check every one)
            if let Ok(text) = std::fs::read_to_string(e.path()) {
                if serde_json::from_str::<Value>(&text).is_ok() {
                    out.insert(name, Value::String(text));
                }
            }
        }
    }
    out
}

fn storage_of(v: &Value) -> Map<String, Value> {
    v.as_object()
        .map(|o| o.iter().filter(|(k, v)| k.len() <= 200 && v.is_string()).map(|(k, v)| (k.clone(), v.clone())).collect())
        .unwrap_or_default()
}

/* ---------- what goes along, and what never does ---------- */
/// pictures and other files that belong to the book's lists, and what they may be
const PICS: [(&str, &[&str]); 5] = [("covers", &["jpg", "png", "webp"]), ("video-art", &["jpg", "png", "webp"]), ("music-covers", &["jpg", "png", "webp"]), ("music-lyrics", &["json"]), ("torrent", &["torrent", "bitv", "json"])];
const MAX_PIC: u64 = 24 * 1024 * 1024;
const MAX_PICS: u64 = 2 * 1024 * 1024 * 1024;
const MAX_NUM: usize = 60_000;
/// only true on this PC (what Windows looked like before the book changed it), or lists the book gets again by itself
const HERE: [&str; 8] = ["desk-before.json", "looks-before.json", "start-before.json", "graphics-off.json", "onedrive.json", "page-keep.json", "mods-nexus.json", "mods-thunder.json"];
/// not part of a profile, but part of a backup
const ALSO: [&str; 2] = ["sc-stats.json", "game-stats.json"];
fn in_backup(n: &str) -> bool { plain_name(n) && (ALSO.contains(&n) || ok_name(n)) && !HERE.contains(&n) && n != "router-login.json" }

fn pic_ok(dir: &str, name: &str) -> bool {
    let Some((_, ext)) = PICS.iter().find(|p| p.0 == dir) else { return false };
    name.len() <= 120 && !name.starts_with('.') && !name.contains("..") && name.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c))
        && name.rsplit_once('.').is_some_and(|(stem, e)| !stem.is_empty() && ext.contains(&e))
}
/// a saved file without its sign-ins: everything kept encrypted for this Windows account, the Spotify account,
/// and the PCs that are paired (their keys are this PC's own)
fn without_logins(name: &str, text: &str) -> String {
    let Ok(mut v) = serde_json::from_str::<Value>(text) else { return text.into() };
    fn strip(v: &mut Value) -> bool {
        match v {
            Value::String(s) if s.starts_with("dpapi:") => { *s = String::new(); true }
            Value::Array(a) => a.iter_mut().fold(false, |x, v| strip(v) | x),
            Value::Object(o) => o.values_mut().fold(false, |x, v| strip(v) | x),
            _ => false,
        }
    }
    let mut changed = strip(&mut v);
    for k in logins(name) { if let Some(o) = v.as_object_mut() { changed |= o.remove(*k).is_some(); } }
    if changed { v.to_string() } else { text.into() }
}
fn logins(name: &str) -> &'static [&'static str] { match name { "spotify.json" => &["key", "me"], "remote.json" => &["me", "trusted", "known"], "tools.json" => &["deepl"], _ => &[] } }
/// a restored file keeps the sign-ins this PC has now
fn with_logins(name: &str, new: &str, now: &str) -> Option<String> {
    let (mut n, o) = (serde_json::from_str::<Value>(new).ok()?, serde_json::from_str::<Value>(now).ok()?);
    for k in logins(name) { if let Some(v) = o.get(*k) { n.as_object_mut()?.insert((*k).into(), v.clone()); } }
    Some(n.to_string())
}

fn home() -> String { dirs::home_dir().map(|p| p.to_string_lossy().trim_end_matches('\\').to_string()).unwrap_or_default() }
/// the same place for a user with another name: every path into the old user folder points at the new one
fn moved(t: &str, from: &str, to: &str) -> String {
    if from.len() < 4 || from == to { return t.into(); }
    let mut t = t.to_string();
    for n in [4, 2, 1] { let e = |p: &str| p.replace('\\', &"\\".repeat(n)) + &"\\".repeat(n); t = t.replace(&e(from), &e(to)); }
    t
}

fn pics() -> Vec<(String, PathBuf, u64)> {
    let (mut out, mut all) = (vec![], 0u64);
    for (dir, _) in PICS {
        for e in std::fs::read_dir(util::data_dir().join(dir)).into_iter().flatten().flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            let Ok(m) = e.metadata() else { continue };
            if !m.is_file() || m.len() > MAX_PIC || !pic_ok(dir, &n) || out.len() >= MAX_NUM { continue; }
            all += m.len();
            if all > MAX_PICS { return out; }
            out.push((format!("{dir}/{n}"), e.path(), m.len()));
        }
    }
    out
}
fn pack(to: &Path, body: &Value, pics: &[(String, PathBuf, u64)]) -> std::io::Result<u64> {
    use std::io::Write;
    let tmp = to.with_extension("part~");
    let done = (|| {
        let f = std::io::BufWriter::new(std::fs::File::create(&tmp)?);
        let mut t = tar::Builder::new(flate2::write::GzEncoder::new(f, flate2::Compression::new(5)));
        let mut add = |name: &str, b: &[u8]| { let mut h = tar::Header::new_gnu(); h.set_size(b.len() as u64); h.set_mode(0o600); h.set_cksum(); t.append_data(&mut h, name, b) };
        add("book.json", &serde_json::to_vec(body)?)?;
        for (n, p, _) in pics { if let Ok(b) = std::fs::read(p) { add(n, &b)?; } }
        let mut f = t.into_inner()?.finish()?;
        f.flush()?;
        f.into_inner().map_err(|e| e.into_error())?.sync_all()
    })();
    if let Err(e) = done { let _ = std::fs::remove_file(&tmp); return Err(e); }
    std::fs::rename(&tmp, to)?;
    Ok(std::fs::metadata(to)?.len())
}
fn body(version: &str, storage: &Value) -> Value {
    let tidy = |m: Map<String, Value>| -> Map<String, Value> { m.into_iter().filter(|(n, _)| in_backup(n)).map(|(n, t)| { let x = without_logins(&n, t.as_str().unwrap_or("")); (n, Value::String(x)) }).collect() };
    let mut files = collect_files(&util::data_dir());
    for n in ALSO { if let Some(t) = std::fs::read_to_string(util::data_file(n)).ok().filter(|t| t.len() as u64 <= MAX_FILE && serde_json::from_str::<Value>(t).is_ok()) { files.insert(n.into(), Value::String(t)); } }
    let mut books = profile_books();
    for b in books.values_mut() { if let Some(f) = b["files"].as_object().cloned() { b["files"] = Value::Object(tidy(f)); } }
    json!({
        "app": APP_ID, "format": FORMAT, "version": version,
        "created": util::now_ms(), "pc": std::env::var("COMPUTERNAME").unwrap_or_default(), "home": home(),
        "files": tidy(files), "storage": storage_of(storage), "profiles": books
    })
}
/// what the program still has in memory goes to its files first
fn settle() { crate::games::flush(); crate::video::save(); crate::music::save(); crate::torrent::save(); }

/// test builds only: the file to use instead of asking
fn test_file() -> Option<PathBuf> { if cfg!(debug_assertions) { std::env::var_os("TWB_BACKUP_TEST").map(PathBuf::from) } else { None } }

/// Export: the page sends its saved choices; the user picks where the backup file goes.
#[tauri::command]
pub async fn backup_export(app: AppHandle, storage: Value) -> Result<Value, String> {
    let _g = util::single("dialog")?;
    let version = app.package_info().version.to_string();
    let day = chrono::Local::now().format("%Y-%m-%d").to_string();
    let d = app
        .dialog()
        .file()
        .set_title("Save a backup of The Windows Book")
        .set_file_name(format!("The Windows Book backup {day}.twbbackup"))
        .add_filter("The Windows Book backup", &["twbbackup"]);
    let mut path = match test_file() {
        Some(p) => p,
        None => match tauri::async_runtime::spawn_blocking(move || d.blocking_save_file()).await.ok().flatten() { Some(p) => p.into_path().map_err(|e| e.to_string())?, None => return Ok(json!({ "cancelled": true })) },
    };
    if path.extension().is_none() {
        path.set_extension("twbbackup");
    }
    tauri::async_runtime::spawn_blocking(move || {
        settle();
        let b = body(&version, &storage);
        let pics = pics();
        let bytes = pack(&path, &b, &pics).map_err(|e| format!("Could not save the backup: {e}"))?;
        // read back before saying it is done: a backup that can't be opened is worse than none
        let (back, _) = open(&path)?;
        if back["files"] != b["files"] || back["storage"] != b["storage"] { return Err("The backup was written, but reading it back gave something else. Try another disk.".into()); }
        let mut r = counts(&b); r["ok"] = json!(true); r["path"] = json!(path.display().to_string()); r["pics"] = json!(pics.len()); r["bytes"] = json!(bytes);
        Ok(r)
    }).await.map_err(|e| e.to_string())?
}
/// what is in it, in numbers
fn counts(v: &Value) -> Value {
    let f = |n: &str| v["files"][n].as_str().and_then(|t| serde_json::from_str::<Value>(t).ok()).unwrap_or(Value::Null);
    let len = |v: &Value| v.as_object().map(|o| o.len()).or(v.as_array().map(|a| a.len())).unwrap_or(0);
    let (g, vd, mu, tor) = (f("games.json"), f("video.json"), f("music.json"), f("torrents.json"));
    json!({ "files": len(&v["files"]), "keys": len(&v["storage"]), "profiles": len(&v["profiles"]), "games": len(&g["games"]), "films": len(&vd["items"]),
            "seen": vd["seen"].as_object().map(|o| o.values().filter(|s| s["done"] == true).count()).unwrap_or(0), "lists": len(&mu["lists"]), "songs": len(&mu["tracks"]), "torrents": len(&tor["items"]) })
}

/// check a backup file's contents; Err = a short reason for the user
fn check(v: &Value) -> Result<(), String> {
    if v["app"] != APP_ID {
        return Err("This isn’t a backup of The Windows Book".into());
    }
    if v["format"].as_u64().unwrap_or(0) > FORMAT {
        return Err("This backup is from a newer version of the book — update the book first".into());
    }
    let good = |f: &Value| -> Result<(), String> {
        for (name, text) in f.as_object().ok_or("The backup file is damaged")? {
            if !plain_name(name) || text.as_str().is_none_or(|t| serde_json::from_str::<Value>(t).is_err()) { return Err(format!("The backup file is damaged ({})", name.chars().take(64).collect::<String>())); }
        }
        Ok(())
    };
    good(&v["files"])?;
    let words = |s: &Value| s.as_object().is_some_and(|o| o.iter().all(|(k, v)| k.len() <= 200 && v.is_string()));
    if !words(&v["storage"]) {
        return Err("The backup file is damaged".into());
    }
    for (id, b) in v["profiles"].as_object().into_iter().flatten() {
        if !ok_id(id) || !b["files"].is_object() || !b["storage"].is_object() {
            return Err("The backup file is damaged (profiles)".into());
        }
    }
    Ok(())
}
/// opens a backup of either kind. The second value: does it carry pictures
fn open(path: &Path) -> Result<(Value, bool), String> {
    use std::io::Read;
    let bad = |_| "This isn’t a backup of The Windows Book".to_string();
    let mut f = std::fs::File::open(path).map_err(|e| format!("Could not read the file: {e}"))?;
    let mut two = [0u8; 2];
    let _ = f.read(&mut two);
    let packed = two == [0x1f, 0x8b];
    drop(f);
    let v: Value = if packed {
        let f = std::io::BufReader::new(std::fs::File::open(path).map_err(|e| e.to_string())?);
        let mut t = tar::Archive::new(flate2::read::GzDecoder::new(f));
        let e = t.entries().map_err(|_| "This isn’t a backup of The Windows Book".to_string())?.next().and_then(|e| e.ok()).ok_or("This isn’t a backup of The Windows Book")?;
        if e.path().ok().as_deref() != Some(Path::new("book.json")) || e.size() > MAX_BOOK { return Err("This isn’t a backup of The Windows Book".into()); }
        serde_json::from_reader(std::io::BufReader::new(e.take(MAX_BOOK))).map_err(bad)?
    } else {
        if std::fs::metadata(path).map(|m| m.len()).unwrap_or(u64::MAX) > MAX_BACKUP { return Err("That file is too big to be a backup of the book".into()); }
        serde_json::from_slice(&std::fs::read(path).map_err(|e| format!("Could not read the file: {e}"))?).map_err(bad)?
    };
    check(&v)?;
    Ok((v, packed))
}

/// Import, step 1: pick a backup file and show what is in it (nothing changes yet).
#[tauri::command]
pub async fn backup_pick(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("dialog")?;
    let d = app
        .dialog()
        .file()
        .set_title("Choose a backup of The Windows Book")
        .add_filter("The Windows Book backup", &["twbbackup", "json"]);
    let path = match test_file() {
        Some(p) => p,
        None => match tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten() { Some(p) => p.into_path().map_err(|e| e.to_string())?, None => return Ok(json!({ "cancelled": true })) },
    };
    tauri::async_runtime::spawn_blocking(move || {
        let (v, packed) = open(&path)?;
        let mut info = counts(&v);
        info["version"] = v["version"].clone(); info["created"] = v["created"].clone(); info["pc"] = v["pc"].clone(); info["pics"] = json!(packed);
        *PICKED.lock().map_err(|_| "Busy")? = Some((v, packed.then_some(path)));
        Ok(info)
    }).await.map_err(|e| e.to_string())?
}

/// Import, step 2: put the picked backup's files aside for the restart, and give the page
/// its saved choices (the page writes them, then asks for the restart).
#[tauri::command]
pub async fn backup_restore() -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let (v, path) = PICKED.lock().map_err(|_| "Busy")?.take().ok_or("Choose a backup first")?;
        aside(&v, path.as_deref(), &restore_dir(), &home())
    }).await.map_err(|e| e.to_string())?
}
fn aside(v: &Value, packed: Option<&Path>, dir: &Path, home: &str) -> Result<Value, String> {
    check(v)?;
    let was = v["home"].as_str().unwrap_or("");
    let _ = std::fs::remove_dir_all(dir);
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    for (name, text) in v["files"].as_object().into_iter().flatten() {
        if in_backup(name) { std::fs::write(dir.join(name), moved(text.as_str().unwrap_or(""), was, home)).map_err(|e| format!("Could not restore {name}: {e}"))?; }
    }
    let here = |s: &Value| -> Map<String, Value> { storage_of(s).into_iter().map(|(k, t)| { let x = moved(t.as_str().unwrap_or(""), was, home); (k, Value::String(x)) }).collect() };
    let mut storage = here(&v["storage"]);
    // newer than anything the page has counted to, so neither side puts the old choices back
    storage.insert("twb-keep-seq".into(), json!((util::now_ms() / 1000).to_string()));
    let storage = Value::Object(storage);
    // the kept copy of the page's choices is the backup's from now on, or the old one would put things back at the next start
    std::fs::write(dir.join(KEEP_FILE), storage.to_string()).map_err(|e| e.to_string())?;
    // every profile's own book (backups from 0.7.0 on)
    if let Some(ps) = v["profiles"].as_object() {
        let pd = dir.join("profiles");
        std::fs::create_dir_all(&pd).map_err(|e| e.to_string())?;
        for (id, b) in ps {
            let mut b = b.clone();
            if let Some(f) = b["files"].as_object_mut() { f.retain(|n, _| in_backup(n)); for t in f.values_mut() { *t = Value::String(moved(t.as_str().unwrap_or(""), was, home)); } }
            b["storage"] = Value::Object(here(&b["storage"]));
            std::fs::write(pd.join(format!("{id}.json")), b.to_string()).map_err(|e| format!("Could not restore a profile: {e}"))?;
        }
    }
    if let Some(p) = packed { unpack(p, &dir.join("pics")).map_err(|e| format!("Could not restore the pictures: {e}"))?; }
    std::fs::write(dir.join("BACKUP"), b"1").map_err(|e| e.to_string())?;
    // written last: only a complete restore folder is used at the next start
    std::fs::write(dir.join("READY"), b"1").map_err(|e| e.to_string())?;
    Ok(json!({ "storage": storage }))
}
/// the pictures of a packed backup: plain files with the book's own names, in the book's own folders, and nothing else
fn unpack(path: &Path, to: &Path) -> std::io::Result<usize> {
    use std::io::Read;
    let mut t = tar::Archive::new(flate2::read::GzDecoder::new(std::io::BufReader::new(std::fs::File::open(path)?)));
    let (mut n, mut all) = (0usize, 0u64);
    for e in t.entries()?.skip(1) {
        let e = e?;
        let name = String::from_utf8_lossy(&e.path_bytes()).to_string();
        let Some((dir, file)) = name.split_once('/') else { continue };
        if e.header().entry_type() != tar::EntryType::Regular || !pic_ok(dir, file) || e.size() > MAX_PIC { continue; }
        all += e.size(); n += 1;
        if all > MAX_PICS || n > MAX_NUM { break; }
        std::fs::create_dir_all(to.join(dir))?;
        let mut b = Vec::with_capacity(e.size() as usize);
        e.take(MAX_PIC).read_to_end(&mut b)?;
        std::fs::write(to.join(dir).join(file), b)?;
    }
    Ok(n)
}

/// the page has written its choices: start the book again (the files go into place at the start)
#[tauri::command]
pub fn backup_restart(app: AppHandle) {
    crate::shell::SHELL.quitting.store(true, std::sync::atomic::Ordering::SeqCst);
    app.restart();
}

/// at the very start, before anything is read: move a finished restore into place
pub fn apply_pending() { apply(&restore_dir(), &util::data_dir()); }
fn apply(dir: &Path, data: &Path) {
    if !dir.join("READY").is_file() {
        let _ = std::fs::remove_dir_all(dir); // half-written: ignore it
        return;
    }
    let backup = dir.join("BACKUP").is_file();
    // a profile switch: the book becomes exactly that profile's book (files it never had are taken away)
    if dir.join("REPLACE").is_file() {
        if let Ok(rd) = std::fs::read_dir(data) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                if e.path().is_file() && ok_name(&name) && name != KEEP_FILE && !dir.join(&name).is_file() {
                    let _ = std::fs::remove_file(e.path());
                }
            }
        }
    }
    // a backup's profiles replace the saved profiles
    let pd = dir.join("profiles");
    if pd.is_dir() {
        let to = data.join("profiles");
        let _ = std::fs::remove_dir_all(&to);
        let _ = std::fs::create_dir_all(&to);
        if let Ok(rd) = std::fs::read_dir(&pd) {
            for e in rd.flatten() {
                let _ = std::fs::copy(e.path(), to.join(e.file_name()));
            }
        }
    }
    if let Ok(rd) = std::fs::read_dir(dir) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if if backup { in_backup(&name) || name == KEEP_FILE } else { ok_name(&name) } {
                let to = data.join(&name);
                // the sign-ins of this PC stay
                if backup && !logins(&name).is_empty() {
                    if let Some(t) = std::fs::read_to_string(&to).ok().and_then(|now| with_logins(&name, &std::fs::read_to_string(e.path()).ok()?, &now)) { let _ = util::write_atomic(&to, t.as_bytes()); continue; }
                }
                let _ = std::fs::copy(e.path(), &to);
            }
        }
    }
    for (d, _) in PICS {
        for e in std::fs::read_dir(dir.join("pics").join(d)).into_iter().flatten().flatten() {
            if !pic_ok(d, &e.file_name().to_string_lossy()) { continue; }
            let to = data.join(d); let _ = std::fs::create_dir_all(&to);
            let _ = std::fs::copy(e.path(), to.join(e.file_name()));
        }
    }
    let _ = std::fs::remove_dir_all(dir);
}

/* ---------- profiles: each profile has a whole book of its own ----------
   Switching saves the book in use (the app core's files and the page's choices) as the old profile's book,
   then puts the new profile's book in place the same way a restore does: its files wait in the restore
   folder and go into place when the book starts again. A profile that has no book yet starts as a copy. */
fn profiles_dir() -> PathBuf {
    util::data_dir().join("profiles")
}
fn ok_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 40 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}
fn profile_books() -> Map<String, Value> {
    let mut out = Map::new();
    if let Ok(rd) = std::fs::read_dir(profiles_dir()) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let Some(id) = name.strip_suffix(".json") else { continue };
            if !ok_id(id) {
                continue;
            }
            if let Some(v) = std::fs::read(e.path()).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) {
                out.insert(id.to_string(), v);
            }
        }
    }
    out
}

#[tauri::command]
pub fn profile_switch(from: String, storage: Value, to: String, keep: Option<Vec<String>>) -> Result<Value, String> {
    if !ok_id(&from) || !ok_id(&to) || from == to {
        return Err("Invalid".into());
    }
    crate::games::flush();
    let mut files = collect_files(&util::data_dir());
    files.remove(KEEP_FILE);
    let body = json!({ "saved": util::now_ms(), "files": files, "storage": storage_of(&storage) });
    std::fs::create_dir_all(profiles_dir()).map_err(|e| e.to_string())?;
    util::write_atomic(&profiles_dir().join(format!("{from}.json")), body.to_string().as_bytes()).map_err(|e| format!("Could not save the profile: {e}"))?;
    let Some(v) = std::fs::read(profiles_dir().join(format!("{to}.json"))).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else {
        return Ok(json!({ "fresh": true }));
    };
    let dir = restore_dir();
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    for (name, text) in v["files"].as_object().into_iter().flatten() {
        let Some(t) = text.as_str() else { continue };
        if ok_name(name) && name != KEEP_FILE && serde_json::from_str::<Value>(t).is_ok() {
            std::fs::write(dir.join(name), t).map_err(|e| e.to_string())?;
        }
    }
    // the parts the new profile shares (does not keep for itself) stay as they are now
    for name in keep.unwrap_or_default().iter().filter(|n| ok_name(n) && n.as_str() != KEEP_FILE).take(64) {
        let now = util::data_dir().join(name);
        if now.is_file() { let _ = std::fs::copy(&now, dir.join(name)); } else { let _ = std::fs::remove_file(dir.join(name)); }
    }
    std::fs::write(dir.join("REPLACE"), b"1").map_err(|e| e.to_string())?;
    std::fs::write(dir.join("READY"), b"1").map_err(|e| e.to_string())?;
    Ok(json!({ "storage": v["storage"] }))
}

#[tauri::command]
pub fn profile_forget(id: String) -> Result<(), String> {
    if !ok_id(&id) {
        return Err("Invalid".into());
    }
    let _ = std::fs::remove_file(profiles_dir().join(format!("{id}.json")));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names() {
        assert!(ok_name("games.json") && ok_name("video-cut-prefs.json"));
        for bad in ["../games.json", "a/b.json", "x.exe", "rates.json", ".hidden.json", "C:\\x.json", "games.json:ads"] {
            assert!(!ok_name(bad), "{bad}");
        }
    }

    #[test]
    fn there_and_back() {
        let t = std::env::temp_dir().join(format!("twb-bk-{}", std::process::id()));
        let (data, file, rest) = (t.join("data"), t.join("a.twbbackup"), t.join("rest"));
        std::fs::create_dir_all(data.join("covers")).unwrap();
        std::fs::write(t.join("p.jpg"), b"picture").unwrap();
        let video = json!({ "folders": ["E:\\"], "items": { "a": { "poster": "C:\\Users\\Old\\AppData\\x.jpg" } }, "seen": { "a": { "done": true }, "b": { "done": false } } }).to_string();
        let b = json!({ "app": APP_ID, "format": FORMAT, "version": "1.0.0", "created": 1, "pc": "", "home": "C:\\Users\\Old",
            "files": { "video.json": video, "spotify.json": without_logins("spotify.json", r#"{"client":"c","key":"dpapi:zz","me":{"id":"x"}}"#), "desk-before.json": "{}" },
            "storage": { "twb-app": "{\"p\":\"C:\\\\Users\\\\Old\\\\a\"}" }, "profiles": { "p1": { "files": { "games.json": "{}" }, "storage": {} } } });
        let pic = t.join("p.jpg");
        pack(&file, &b, &[("covers/abc.jpg".into(), pic.clone(), 7), ("video-art/evil.exe".into(), pic.clone(), 7), ("elsewhere/x.jpg".into(), pic, 7)]).unwrap();
        let (v, packed) = open(&file).unwrap();
        assert!(packed && v == b);
        assert_eq!((counts(&v)["films"].as_u64(), counts(&v)["seen"].as_u64()), (Some(1), Some(1)));
        let r = aside(&v, Some(&file), &rest, "D:\\New").unwrap();
        assert_eq!(r["storage"]["twb-app"], "{\"p\":\"D:\\\\New\\\\a\"}");
        assert!(rest.join("pics/covers/abc.jpg").is_file() && !rest.join("pics/video-art").exists() && !rest.join("pics/elsewhere").exists() && !rest.join("desk-before.json").exists());
        std::fs::write(data.join("spotify.json"), r#"{"client":"old","key":"dpapi:mine","me":{"id":"me"}}"#).unwrap();
        apply(&rest, &data);
        let at = |n: &str| serde_json::from_str::<Value>(&std::fs::read_to_string(data.join(n)).unwrap()).unwrap();
        assert_eq!(at("video.json")["items"]["a"]["poster"], "D:\\New\\AppData\\x.jpg");
        assert_eq!((at("spotify.json")["client"].as_str(), at("spotify.json")["key"].as_str()), (Some("c"), Some("dpapi:mine")));
        assert!(data.join("covers/abc.jpg").is_file() && data.join("profiles/p1.json").is_file() && at(KEEP_FILE)["twb-app"].is_string() && !rest.exists());
        // an old backup (plain JSON) still comes in
        std::fs::write(&file, json!({ "app": APP_ID, "format": 1, "version": "0.9.11", "files": { "games.json": "{}" }, "storage": {} }).to_string()).unwrap();
        assert!(!open(&file).unwrap().1);
        std::fs::write(&file, [0x1f, 0x8b, 1, 2, 3]).unwrap();
        assert!(open(&file).is_err());
        let _ = std::fs::remove_dir_all(&t);
    }
    #[test]
    fn no_sign_in_goes_along() {
        let x = without_logins("remote.json", r#"{"me":"id","enabled":true,"trusted":[{"token":"dpapi:a"}],"known":[]}"#);
        assert!(x.contains("enabled") && !x.contains("trusted") && !x.contains("dpapi"));
        assert!(!without_logins("new.json", r#"{"a":[{"b":"dpapi:q"}]}"#).contains("dpapi"));
        assert!(!in_backup("router-login.json") && !in_backup("desk-before.json") && !in_backup("../x.json") && in_backup("video.json") && in_backup("music.json") && in_backup("game-stats.json"));
        assert!(pic_ok("covers", "a1.jpg") && !pic_ok("covers", "..\\a.jpg") && !pic_ok("covers", ".jpg") && !pic_ok("covers", "a.jpg.exe") && !pic_ok("looks", "a.jpg"));
    }

    #[test]
    fn checks_contents() {
        let good = json!({ "app": APP_ID, "format": 1, "files": { "games.json": "{\"games\":[]}" }, "storage": { "twb-app": "{}" } });
        assert!(check(&good).is_ok());
        let mut bad = good.clone();
        bad["files"]["../evil.json"] = json!("{}");
        assert!(check(&bad).is_err());
        let mut bad2 = good.clone();
        bad2["files"]["games.json"] = json!("not json");
        assert!(check(&bad2).is_err());
        assert!(check(&json!({ "app": "other" })).is_err());
        assert!(check(&json!({ "app": APP_ID, "format": 9, "files": {}, "storage": {} })).is_err());
    }
}

/* ---------- a copy of the page's saved data, kept by the app core ----------
   The page's own storage (WebView2) is written to disk lazily: when the book is stopped hard — an update
   closes it, Windows shuts down, the installer replaces it — the last changes (a calendar event you just
   added) could be lost. So the page also sends its saved data here (a moment after every change and right
   before an update), and at the next start anything the page's storage lost is put back. */
const KEEP_FILE: &str = "page-keep.json";
const KEEP_MAX: usize = 8 * 1024 * 1024;

fn keep_ok(v: &Value) -> bool {
    v.as_object().is_some_and(|o| o.len() <= 5000 && o.iter().all(|(k, v)| k.len() <= 200 && v.is_string()))
}

#[tauri::command]
pub fn keep_save(data: Value) -> Result<(), String> {
    if !keep_ok(&data) {
        return Err("Invalid".into());
    }
    let s = data.to_string();
    if s.len() > KEEP_MAX {
        return Err("Too big".into());
    }
    util::write_atomic(&util::data_file(KEEP_FILE), s.as_bytes()).map_err(|e| e.to_string())
}

/// the start-up script for the page: the kept copy, or nothing
pub fn keep_script() -> String {
    let v = std::fs::read(util::data_file(KEEP_FILE))
        .ok()
        .filter(|b| b.len() <= KEEP_MAX)
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .filter(keep_ok);
    match v {
        Some(v) => format!("window.__twbKeep = {};", v),
        None => String::new(),
    }
}

#[cfg(test)]
mod keep_tests {
    use super::*;
    #[test]
    fn keep_only_takes_plain_text_values() {
        assert!(keep_ok(&json!({ "hawkzy-events": "[]", "a": "1" })));
        assert!(!keep_ok(&json!({ "a": 1 })));
        assert!(!keep_ok(&json!(["a"])));
        assert!(!keep_ok(&json!({ "a": { "b": "c" } })));
    }
}
