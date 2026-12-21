//! What Windows said, kept on disk (…\the-windows-book\wincache): pages that read Windows open at once.
//! The page's side (bridge.js) decides what is kept, looks again once a day and after a change; here it is only files.
use crate::util;
use serde_json::{json, Map, Value};
use std::path::PathBuf;

fn dir() -> PathBuf { util::data_dir().join("wincache") }
const MAX: usize = 6 << 20;

/// "ws_read|display" → a safe file name
fn file(key: &str) -> Option<PathBuf> {
    if key.is_empty() || key.len() > 90 || !key.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'|') { return None; }
    Some(dir().join(format!("{}.json", key.replace('|', "-"))))
}
/// everything kept, by key: { at, v (text) }. What another version of the book wrote is thrown away: its shape may differ
#[tauri::command]
pub async fn cache_load(app: tauri::AppHandle) -> Value {
    let ver = app.package_info().version.to_string();
    tauri::async_runtime::spawn_blocking(move || {
        let mut out = Map::new();
        for e in std::fs::read_dir(dir()).into_iter().flatten().flatten() {
            let p = e.path();
            let v = std::fs::read(&p).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).filter(|v| v["ver"].as_str() == Some(&ver) && v["v"].is_string());
            match v.as_ref().and_then(|v| v["key"].as_str()) {
                Some(k) => { out.insert(k.to_string(), json!({ "at": v.as_ref().unwrap()["at"], "v": v.as_ref().unwrap()["v"] })); }
                None => { let _ = std::fs::remove_file(&p); }
            }
        }
        Value::Object(out)
    }).await.unwrap_or(Value::Null)
}
#[tauri::command]
pub async fn cache_save(app: tauri::AppHandle, key: String, at: u64, v: String) -> Result<(), String> {
    let f = file(&key).ok_or("Invalid")?;
    if v.len() > MAX { return Ok(()); }
    let ver = app.package_info().version.to_string();
    tauri::async_runtime::spawn_blocking(move || {
        std::fs::create_dir_all(dir()).map_err(|e| e.to_string())?;
        util::write_atomic(&f, json!({ "ver": ver, "key": key, "at": at, "v": v }).to_string().as_bytes()).map_err(|e| e.to_string())
    }).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::file;
    #[test]
    fn names_stay_in_the_folder() {
        assert!(file("ws_read|display").is_some() && file("tw_state").is_some());
        for k in ["", "..", "a/b", "a\\b", "a.b", "a:b"] { assert!(file(k).is_none(), "{k}"); }
    }
}
