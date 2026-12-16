//! Software chapter: opening and saving files for Coding, Photo edit, PDF reader, Word and Excel.
//! The page never names a path to write by itself: it may only write where you chose (an Open or Save
//! dialog in this session) or a file from that tool's recent list.

use crate::util;
use base64::Engine;
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

const KINDS: [&str; 5] = ["code", "photo", "pdf", "word", "excel"];
static ALLOWED: Lazy<Mutex<HashSet<String>>> = Lazy::new(|| Mutex::new(HashSet::new()));
static RECENT: Lazy<Mutex<Value>> = Lazy::new(|| Mutex::new(std::fs::read_to_string(util::data_file("soft-recent.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(json!({}))));

fn key(p: &Path) -> String { p.display().to_string().to_lowercase() }
fn allow(p: &Path) { if let Ok(mut a) = ALLOWED.lock() { a.insert(key(p)); } }
fn recent_list(kind: &str) -> Vec<String> {
    RECENT.lock().ok().and_then(|r| r[kind].as_array().cloned()).unwrap_or_default().into_iter().filter_map(|x| x.as_str().map(String::from)).collect()
}
fn remember(kind: &str, p: &Path) {
    allow(p);
    if let Ok(mut r) = RECENT.lock() {
        let s = p.display().to_string();
        let mut l: Vec<String> = r[kind].as_array().cloned().unwrap_or_default().into_iter().filter_map(|x| x.as_str().map(String::from)).filter(|x| x.to_lowercase() != s.to_lowercase()).collect();
        l.insert(0, s);
        l.truncate(15);
        if !r.is_object() { *r = json!({}); }
        r[kind] = json!(l);
        let _ = util::write_atomic(&util::data_file("soft-recent.json"), r.to_string().as_bytes());
    }
}
fn may_write(kind: &str, p: &Path) -> bool {
    p.is_absolute() && !p.display().to_string().starts_with("\\\\")
        && (ALLOWED.lock().map(|a| a.contains(&key(p))).unwrap_or(false) || recent_list(kind).iter().any(|x| x.to_lowercase() == key(p)))
}
fn filters(kind: &str) -> Vec<(&'static str, Vec<&'static str>)> {
    match kind {
        "photo" => vec![("Pictures", vec!["png", "jpg", "jpeg", "webp", "bmp", "gif"])],
        "pdf" => vec![("PDF document", vec!["pdf"])],
        "word" => vec![("Documents", vec!["docx", "txt", "html", "htm", "md"]), ("Word document", vec!["docx"])],
        "excel" => vec![("Spreadsheets", vec!["xlsx", "csv", "tsv"])],
        _ => vec![],
    }
}
const TEXT_MAX: u64 = 20 << 20;
const BIN_MAX: u64 = 150 << 20;
fn read(kind: &str, p: &Path) -> Result<Value, String> {
    let m = std::fs::metadata(p).map_err(|_| "The file is gone".to_string())?;
    let name = p.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
    let ext = p.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
    let text_kind = kind == "code" || (kind == "word" && ["txt", "html", "htm", "md"].contains(&ext.as_str())) || (kind == "excel" && ["csv", "tsv"].contains(&ext.as_str()));
    if text_kind {
        if m.len() > TEXT_MAX { return Err("This file is too big to open here (over 20 MB)".into()); }
        let b = std::fs::read(p).map_err(|e| e.to_string())?;
        // UTF-8 (with or without BOM), UTF-16 with a BOM, else Windows-1252
        let (text, enc) = if b.starts_with(&[0xEF, 0xBB, 0xBF]) { (String::from_utf8_lossy(&b[3..]).to_string(), "UTF-8 BOM") }
            else if b.starts_with(&[0xFF, 0xFE]) { (String::from_utf16_lossy(&b[2..].chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect::<Vec<_>>()), "UTF-16 LE") }
            else if b.starts_with(&[0xFE, 0xFF]) { (String::from_utf16_lossy(&b[2..].chunks_exact(2).map(|c| u16::from_be_bytes([c[0], c[1]])).collect::<Vec<_>>()), "UTF-16 BE") }
            else if let Ok(t) = std::str::from_utf8(&b) { (t.to_string(), "UTF-8") }
            else { (b.iter().map(|&c| c as char).collect(), "ANSI") };
        if kind == "code" && b.iter().take(8000).filter(|&&c| c == 0).count() > 0 && !enc.starts_with("UTF-16") { return Err("This looks like a program or picture, not text".into()); }
        return Ok(json!({ "path": p.display().to_string(), "name": name, "ext": ext, "text": text, "enc": enc, "size": m.len() }));
    }
    if m.len() > BIN_MAX { return Err("This file is too big to open here".into()); }
    let b = std::fs::read(p).map_err(|e| e.to_string())?;
    Ok(json!({ "path": p.display().to_string(), "name": name, "ext": ext, "b64": base64::engine::general_purpose::STANDARD.encode(&b), "size": m.len() }))
}

/// Open…: the file dialog, then the file (text, or base64 for the others)
#[tauri::command]
pub async fn sw_open(app: AppHandle, kind: String) -> Result<Value, String> {
    if !KINDS.contains(&kind.as_str()) { return Err("Unknown tool".into()); }
    let _g = util::single("dialog")?;
    let mut d = app.dialog().file().set_title("Open");
    for (n, e) in filters(&kind) { d = d.add_filter(n, &e); }
    if kind == "code" { d = d.add_filter("All files", &["*"]); }
    let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(Value::Null) };
    let k = kind.clone();
    let p2 = p.clone();
    let v = tauri::async_runtime::spawn_blocking(move || read(&k, &p2)).await.map_err(|e| e.to_string())??;
    remember(&kind, &p);
    Ok(v)
}
/// a file from the recent list (only those), or one you dropped on the page earlier this session
#[tauri::command]
pub async fn sw_reopen(kind: String, path: String) -> Result<Value, String> {
    let p = PathBuf::from(&path);
    if !KINDS.contains(&kind.as_str()) || !may_write(&kind, &p) { return Err("Open it with Open… first".into()); }
    let k = kind.clone();
    let p2 = p.clone();
    let v = tauri::async_runtime::spawn_blocking(move || read(&k, &p2)).await.map_err(|e| e.to_string())??;
    remember(&kind, &p);
    Ok(v)
}
#[tauri::command]
pub fn sw_recent(kind: String) -> Value {
    json!(recent_list(&kind).into_iter().map(|p| { let pb = PathBuf::from(&p); json!({ "path": p, "name": pb.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default(), "exists": pb.is_file() }) }).collect::<Vec<_>>())
}
#[tauri::command]
pub fn sw_forget(kind: String, path: String) -> Value {
    if let Ok(mut r) = RECENT.lock() {
        let l: Vec<Value> = r[&kind].as_array().cloned().unwrap_or_default().into_iter().filter(|x| x.as_str().map(|s| s.to_lowercase()) != Some(path.to_lowercase())).collect();
        if r.is_object() { r[&kind] = json!(l); }
        let _ = util::write_atomic(&util::data_file("soft-recent.json"), r.to_string().as_bytes());
    }
    sw_recent(kind)
}
/// Save / Save as: to the file it came from (when allowed), else where you choose in the Save dialog.
/// text or b64 (exactly one)
#[tauri::command]
pub async fn sw_save(app: AppHandle, kind: String, path: Option<String>, name: String, text: Option<String>, b64: Option<String>, enc: Option<String>, ext: Option<Vec<String>>) -> Result<Value, String> {
    if !KINDS.contains(&kind.as_str()) { return Err("Unknown tool".into()); }
    let bytes: Vec<u8> = match (text, b64) {
        (Some(t), None) => match enc.as_deref() {
            Some("UTF-8 BOM") => [vec![0xEF, 0xBB, 0xBF], t.into_bytes()].concat(),
            Some("UTF-16 LE") => [vec![0xFF, 0xFE], t.encode_utf16().flat_map(|u| u.to_le_bytes()).collect()].concat(),
            Some("UTF-16 BE") => [vec![0xFE, 0xFF], t.encode_utf16().flat_map(|u| u.to_be_bytes()).collect()].concat(),
            Some("ANSI") if t.chars().all(|c| (c as u32) < 256) => t.chars().map(|c| c as u8).collect(),
            _ => t.into_bytes(),
        },
        (None, Some(b)) => base64::engine::general_purpose::STANDARD.decode(b).map_err(|_| "Bad data".to_string())?,
        _ => return Err("Nothing to save".into()),
    };
    if bytes.len() as u64 > BIN_MAX { return Err("Too big to save".into()); }
    let target = match path.map(PathBuf::from).filter(|p| may_write(&kind, p)) {
        Some(p) => p,
        None => {
            let _g = util::single("dialog")?;
            let clean: String = name.chars().filter(|c| !"/\\:*?\"<>|".contains(*c)).take(120).collect();
            let mut d = app.dialog().file().set_title("Save as").set_file_name(if clean.is_empty() { "Untitled".to_string() } else { clean });
            if let Some(exts) = ext.filter(|e| !e.is_empty() && e.len() <= 6 && e.iter().all(|x| x.len() <= 6 && x.chars().all(|c| c.is_ascii_alphanumeric()))) {
                let refs: Vec<&str> = exts.iter().map(|s| s.as_str()).collect();
                d = d.add_filter(exts[0].to_uppercase(), &refs);
            }
            if kind == "code" { d = d.add_filter("All files", &["*"]); }
            let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_save_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(Value::Null) };
            p
        }
    };
    let t2 = target.clone();
    tauri::async_runtime::spawn_blocking(move || util::write_atomic(&t2, &bytes)).await.map_err(|e| e.to_string())?.map_err(|e| format!("Could not save: {e}"))?;
    remember(&kind, &target);
    Ok(json!({ "path": target.display().to_string(), "name": target.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default() }))
}
/// rename the open file on disk (same folder, same kind of file); the recent list follows it
#[tauri::command]
pub fn sw_rename(kind: String, path: String, name: String) -> Result<Value, String> {
    let p = PathBuf::from(&path);
    if !may_write(&kind, &p) || !p.is_file() { return Err("Unknown file".into()); }
    let clean: String = name.trim().chars().filter(|c| !"/\\:*?\"<>|".contains(*c) && !c.is_control()).take(150).collect();
    let clean = clean.trim().trim_end_matches('.').to_string();
    if clean.is_empty() { return Err("Give it a name".into()); }
    let ext = p.extension().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
    let file = if ext.is_empty() || clean.to_lowercase().ends_with(&format!(".{}", ext.to_lowercase())) { clean } else { format!("{clean}.{ext}") };
    let to = p.with_file_name(&file);
    if to == p { return Ok(json!({ "path": path, "name": file })); }
    if to.exists() && key(&to) != key(&p) { return Err(format!("There is already a file called {file}")); }
    std::fs::rename(&p, &to).map_err(|e| format!("Could not rename it: {e}"))?;
    let _ = sw_forget(kind.clone(), path);
    remember(&kind, &to);
    Ok(json!({ "path": to.display().to_string(), "name": file }))
}
/// open the file's folder in File Explorer, with the file selected
#[tauri::command]
pub fn sw_reveal(kind: String, path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if !may_write(&kind, &p) || !p.is_file() { return Err("Unknown file".into()); }
    util::shell_open("explorer.exe", &format!("/select,\"{}\"", p.display())).map_err(|e| e.to_string())
}
