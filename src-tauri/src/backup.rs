//! Backup of the whole book (⚙ Settings › Backup): one file the user keeps wherever they like,
//! e.g. before reinstalling Windows, and imports again later.
//!
//! The file holds the app core's own saved files (games, hours, notes, notifications, tools…)
//! and the page's saved choices (profiles, look, planner, page settings).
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
const FORMAT: u64 = 1;
/// downloaded caches and this-PC-only state: not worth carrying to another Windows
const SKIP: [&str; 6] = ["rates.json", "sc-keys-cache.json", "zip-update.json", "disk-health.json", "sc-stats.json", "game-stats.json"];
const MAX_FILE: u64 = 40 * 1024 * 1024;
const MAX_BACKUP: u64 = 200 * 1024 * 1024;

/// the backup picked in Import, waiting for the user to press Restore
static PICKED: Mutex<Option<Value>> = Mutex::new(None);

fn restore_dir() -> PathBuf {
    util::data_dir().join("restore-pending")
}

/// a plain file name the book itself saves (no folders, no tricks)
fn ok_name(n: &str) -> bool {
    n.len() <= 64
        && n.ends_with(".json")
        && !n.starts_with('.')
        && n.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
        && !n.contains("..")
        && !SKIP.contains(&n)
}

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

/// Export: the page sends its saved choices; the user picks where the backup file goes.
#[tauri::command]
pub async fn backup_export(app: AppHandle, storage: Value) -> Result<Value, String> {
    let _g = util::single("dialog")?;
    crate::games::flush(); // hours counted this minute are saved first
    let version = app.package_info().version.to_string();
    let day = chrono::Local::now().format("%Y-%m-%d").to_string();
    let files = collect_files(&util::data_dir());
    let body = json!({
        "app": APP_ID, "format": FORMAT, "version": version,
        "created": util::now_ms(), "pc": std::env::var("COMPUTERNAME").unwrap_or_default(),
        "files": files, "storage": storage_of(&storage)
    });
    let d = app
        .dialog()
        .file()
        .set_title("Save a backup of The Windows Book")
        .set_file_name(format!("The Windows Book backup {day}.twbbackup"))
        .add_filter("The Windows Book backup", &["twbbackup"]);
    let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_save_file()).await.ok().flatten() else {
        return Ok(json!({ "cancelled": true }));
    };
    let mut path = p.into_path().map_err(|e| e.to_string())?;
    if path.extension().is_none() {
        path.set_extension("twbbackup");
    }
    let text = serde_json::to_vec_pretty(&body).map_err(|e| e.to_string())?;
    std::fs::write(&path, &text).map_err(|e| format!("Could not save the backup: {e}"))?;
    Ok(json!({ "ok": true, "path": path.display().to_string(), "files": files.len(), "bytes": text.len() }))
}

/// check a backup file's contents; Err = a short reason for the user
fn check(v: &Value) -> Result<(), String> {
    if v["app"] != APP_ID {
        return Err("This isn’t a backup of The Windows Book".into());
    }
    if v["format"].as_u64().unwrap_or(0) > FORMAT {
        return Err("This backup is from a newer version of the book — update the book first".into());
    }
    let files = v["files"].as_object().ok_or("The backup file is damaged")?;
    for (name, text) in files {
        let t = text.as_str().ok_or("The backup file is damaged")?;
        if !ok_name(name) || serde_json::from_str::<Value>(t).is_err() {
            return Err(format!("The backup file is damaged ({name})"));
        }
    }
    if !v["storage"].is_object() {
        return Err("The backup file is damaged".into());
    }
    Ok(())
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
    let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten() else {
        return Ok(json!({ "cancelled": true }));
    };
    let path = p.into_path().map_err(|e| e.to_string())?;
    if std::fs::metadata(&path).map(|m| m.len()).unwrap_or(u64::MAX) > MAX_BACKUP {
        return Err("That file is too big to be a backup of the book".into());
    }
    let text = std::fs::read_to_string(&path).map_err(|e| format!("Could not read the file: {e}"))?;
    let v: Value = serde_json::from_str(&text).map_err(|_| "This isn’t a backup of The Windows Book".to_string())?;
    check(&v)?;
    let info = json!({
        "version": v["version"], "created": v["created"], "pc": v["pc"],
        "files": v["files"].as_object().map(|o| o.len()).unwrap_or(0),
        "keys": v["storage"].as_object().map(|o| o.len()).unwrap_or(0)
    });
    *PICKED.lock().map_err(|_| "Busy")? = Some(v);
    Ok(info)
}

/// Import, step 2: put the picked backup's files aside for the restart, and give the page
/// its saved choices (the page writes them, then asks for the restart).
#[tauri::command]
pub fn backup_restore() -> Result<Value, String> {
    let v = PICKED.lock().map_err(|_| "Busy")?.take().ok_or("Choose a backup first")?;
    check(&v)?;
    let dir = restore_dir();
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    for (name, text) in v["files"].as_object().into_iter().flatten() {
        std::fs::write(dir.join(name), text.as_str().unwrap_or("")).map_err(|e| format!("Could not restore {name}: {e}"))?;
    }
    // written last: only a complete restore folder is used at the next start
    std::fs::write(dir.join("READY"), b"1").map_err(|e| e.to_string())?;
    Ok(json!({ "storage": v["storage"] }))
}

/// the page has written its choices: start the book again (the files go into place at the start)
#[tauri::command]
pub fn backup_restart(app: AppHandle) {
    crate::shell::SHELL.quitting.store(true, std::sync::atomic::Ordering::SeqCst);
    app.restart();
}

/// at the very start, before anything is read: move a finished restore into place
pub fn apply_pending() {
    let dir = restore_dir();
    if !dir.join("READY").is_file() {
        let _ = std::fs::remove_dir_all(&dir); // half-written: ignore it
        return;
    }
    let data = util::data_dir();
    if let Ok(rd) = std::fs::read_dir(&dir) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if ok_name(&name) {
                let _ = std::fs::copy(e.path(), data.join(&name));
            }
        }
    }
    let _ = std::fs::remove_dir_all(&dir);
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
