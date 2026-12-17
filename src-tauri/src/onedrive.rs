//! My files › OneDrive: only the folders you choose as favourites, and a folder of its own for the phone.
//! Favourites (up to 5) are pinned in File Explorer's Quick access, and the whole OneDrive tree can be taken out of
//! Explorer's side bar (a setting Windows has for it). Files and syncing are not touched, and it can be turned back any time.
//! Phone: the OneDrive app on a phone always uploads to "Pictures\Camera Roll". While the book runs it moves what arrives there
//! to a folder with the phone's name. Off until you turn it on.

use crate::util;
use serde_json::{json, Value};
use std::{path::{Path, PathBuf}, time::Duration};
use winreg::{enums::*, RegKey};

const TREE: [&str; 2] = [r"Software\Classes\CLSID\{018D5C66-4533-4307-9B53-224DE2ED1FE6}", r"Software\Classes\WOW6432Node\CLSID\{018D5C66-4533-4307-9B53-224DE2ED1FE6}"];
const PIN: &str = "System.IsPinnedToNameSpaceTree";

fn file() -> PathBuf { util::data_file("onedrive.json") }
fn load() -> Value { std::fs::read(file()).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_else(|| json!({})) }
fn save(v: &Value) -> Result<(), String> { util::write_atomic(&file(), v.to_string().as_bytes()).map_err(|e| e.to_string()) }

/// the OneDrive folder of the account signed in on this PC
pub fn root() -> Option<PathBuf> {
    let k = RegKey::predef(HKEY_CURRENT_USER).open_subkey(r"Software\Microsoft\OneDrive").ok();
    let a = k.as_ref().and_then(|k| k.open_subkey(r"Accounts\Personal").ok()).and_then(|k| k.get_value::<String, _>("UserFolder").ok());
    [a, k.as_ref().and_then(|k| k.get_value("UserFolder").ok()), std::env::var("OneDrive").ok()].into_iter().flatten().map(PathBuf::from).find(|p| p.is_dir())
}
/// the Pictures folder inside OneDrive: the one Windows uses when it is there ("Bilder" on a Norwegian PC)
fn pictures(r: &Path) -> PathBuf { dirs::picture_dir().filter(|p| p.starts_with(r) && p.is_dir()).unwrap_or_else(|| r.join("Pictures")) }
/// where the phone's pictures arrive (the folder's name depends on the language OneDrive was set up in)
fn arrivals(r: &Path) -> Vec<PathBuf> {
    let mut v = vec![];
    for a in ["Pictures", "Bilder", "Billeder", "Images", "Imágenes"] { for b in ["Camera Roll", "Kamerabilder", "Kamerarull", "Kamerarulle", "Eigene Aufnahmen", "Pellicule", "Álbum de cámara"] { let p = r.join(a).join(b); if p.is_dir() { v.push(p); } } }
    v
}
fn tree_shown() -> bool { RegKey::predef(HKEY_CURRENT_USER).open_subkey(TREE[0]).ok().and_then(|k| k.get_value::<u32, _>(PIN).ok()) != Some(0) }

#[tauri::command]
pub async fn od_state() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        let Some(r) = root() else { return json!({ "root": null }) };
        use std::os::windows::fs::MetadataExt;
        let mut f: Vec<String> = std::fs::read_dir(&r).into_iter().flatten().flatten().filter(|e| e.metadata().map(|m| m.is_dir() && m.file_attributes() & 6 == 0).unwrap_or(false)).map(|e| e.path().display().to_string()).collect();
        f.sort_by_key(|x| x.to_lowercase());
        let c = load();
        let dest = pictures(&r).join(phone_name(&c));
        json!({ "root": r.display().to_string(), "folders": f, "favs": c["favs"].as_array().cloned().unwrap_or_default(), "shown": tree_shown(), "pictures": pictures(&r).display().to_string(),
            "phone": { "on": c["phone"]["on"] == true, "name": phone_name(&c), "moved": c["phone"]["moved"].as_u64().unwrap_or(0), "last": c["phone"]["last"], "dest": dest.display().to_string(),
                "from": arrivals(&r).iter().map(|p| p.display().to_string()).collect::<Vec<_>>(), "waiting": arrivals(&r).iter().map(|p| ready(p).len()).sum::<usize>() } })
    }).await.unwrap_or_else(|_| json!({ "root": null }))
}
/// choose the favourites (up to 5 folders inside OneDrive) and whether Explorer's side bar shows the whole OneDrive
#[tauri::command]
pub async fn od_favs(favs: Vec<String>, shown: bool) -> Result<Value, String> {
    let r = root().ok_or("OneDrive isn't set up on this PC.")?;
    let mut new: Vec<String> = vec![];
    for f in favs { let p = PathBuf::from(&f); if p.starts_with(&r) && p != r && p.is_dir() && !p.components().any(|c| c.as_os_str() == "..") && !new.contains(&f) { new.push(f); } }
    if new.len() > 5 { return Err("Five favourites at most.".into()); }
    let mut c = load();
    let strs = |v: &Value| v.as_array().into_iter().flatten().filter_map(|x| x.as_str().map(String::from)).collect::<Vec<_>>();
    let (old, mut mine) = (strs(&c["favs"]), strs(&c["pinned"]));
    // what was pinned in Explorer before the book did anything stays pinned when it stops being a favourite
    let have: Vec<String> = strs(&json!(crate::files::fx_quick().await.as_array().into_iter().flatten().map(|x| x["path"].clone()).collect::<Vec<_>>())).into_iter().map(|x| x.to_lowercase()).collect();
    let mut bad = vec![];
    for f in old.iter().filter(|f| !new.contains(f) && mine.contains(f)) { if crate::files::fx_pin(f.clone(), false).await.is_err() { bad.push(f.clone()); } }
    for f in new.iter().filter(|f| !have.contains(&f.to_lowercase())) { if crate::files::fx_pin(f.clone(), true).await.is_ok() { if !mine.contains(f) { mine.push(f.clone()); } } else { bad.push(f.clone()); } }
    mine.retain(|f| new.contains(f));
    c["favs"] = json!(new); c["pinned"] = json!(mine);
    save(&c)?;
    if shown != tree_shown() {
        for t in TREE { let (k, _) = RegKey::predef(HKEY_CURRENT_USER).create_subkey(t).map_err(|e| format!("Windows didn't allow it: {e}"))?; k.set_value(PIN, &(shown as u32)).map_err(|e| format!("Windows didn't allow it: {e}"))?; }
        // tell Explorer, so new windows show it at once
        unsafe { windows::Win32::UI::Shell::SHChangeNotify(windows::Win32::UI::Shell::SHCNE_ASSOCCHANGED, windows::Win32::UI::Shell::SHCNF_IDLIST, None, None); }
    }
    Ok(json!({ "bad": bad }))
}

/* ---------- the phone's own folder ---------- */
fn phone_name(c: &Value) -> String { c["phone"]["name"].as_str().filter(|s| !s.is_empty()).unwrap_or("Samsung Galaxy A55").to_string() }
/// pictures and videos that have finished arriving (not changed for 2 minutes)
fn ready(d: &Path) -> Vec<PathBuf> {
    let old = |p: &Path| p.metadata().ok().filter(|m| m.is_file() && m.len() > 0).and_then(|m| m.created().ok().max(m.modified().ok())).and_then(|t| t.elapsed().ok()).is_some_and(|e| e > Duration::from_secs(120));
    let mut v = vec![]; let mut st = vec![(d.to_path_buf(), 0)];
    while let Some((d, n)) = st.pop() { for e in std::fs::read_dir(d).into_iter().flatten().flatten() { let p = e.path();
        if p.is_dir() { if n < 3 { st.push((p, n + 1)); } }
        else if p.extension().is_some_and(|x| ["jpg", "jpeg", "heic", "heif", "png", "webp", "gif", "dng", "mp4", "mov", "3gp", "m4v"].contains(&x.to_string_lossy().to_lowercase().as_str())) && old(&p) { v.push(p); } } }
    v
}
fn move_new() -> usize {
    let (Some(r), mut c) = (root(), load()) else { return 0 };
    if c["phone"]["on"] != true { return 0; }
    let dest = pictures(&r).join(phone_name(&c));
    let mut n = 0;
    for a in arrivals(&r) { for p in ready(&a) {
        let Some(name) = p.file_name() else { continue };
        if std::fs::create_dir_all(&dest).is_err() { return n; }
        let t = dest.join(name);
        // the same picture twice, or another one with that name: it stays where it is, nothing is written over
        if t.exists() || std::fs::rename(&p, &t).is_err() { continue; }
        n += 1;
    } }
    if n > 0 { c = load(); c["phone"]["moved"] = json!(c["phone"]["moved"].as_u64().unwrap_or(0) + n as u64); c["phone"]["last"] = json!(util::now_ms()); let _ = save(&c); util::emit("onedrive:phone", json!({ "n": n })); }
    n
}
#[tauri::command]
pub async fn od_phone(on: bool, name: String) -> Result<usize, String> {
    let n: String = name.chars().filter(|c| !"<>:\"/\\|?*".contains(*c) && !c.is_control()).take(60).collect::<String>().trim().trim_end_matches('.').to_string();
    if n.is_empty() || n == "Camera Roll" { return Err("Give the phone's folder a name.".into()); }
    let r = root().ok_or("OneDrive isn't set up on this PC.")?;
    std::fs::create_dir_all(pictures(&r).join(&n)).map_err(|e| e.to_string())?;
    let mut c = load(); let m = c["phone"]["moved"].clone(); let l = c["phone"]["last"].clone();
    c["phone"] = json!({ "on": on, "name": n, "moved": m, "last": l });
    save(&c)?;
    if on { tauri::async_runtime::spawn_blocking(move_new).await.map_err(|e| e.to_string()) } else { Ok(0) }
}
/// looks every 5 minutes while the book runs; does nothing while it is off
pub fn watch() {
    tauri::async_runtime::spawn(async { loop { tokio::time::sleep(Duration::from_secs(300)).await; let _ = tauri::async_runtime::spawn_blocking(move_new).await; } });
}
