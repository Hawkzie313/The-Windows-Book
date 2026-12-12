//! Updates, two ways (both only ever install an installer signed with Hawkzy's own key):
//!  1. On this PC: a newer "The Windows Book_x.y.z_x64-setup.exe" (+ its .sig) in Downloads,
//!     your update folder (and its sub-folders, e.g. builds\0.4.2\) — press Install.
//!  2. From GitHub (when windowsbook.config.json had "updateRepo" at build time; baked into the .exe): the book checks by itself,
//!     downloads the new installer and installs it — press Update now.
//! The installer runs in "passive" mode (small progress window), then the book opens again.
//! Port of zipupdate.js + the electron-updater part of main.js (no Node.js needed any more).

use crate::{about, games, shell, util};
use base64::Engine;
use minisign_verify::{PublicKey, Signature};
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_updater::{Update, UpdaterExt};

static NAME_RE: Lazy<regex::Regex> = Lazy::new(|| {
    regex::Regex::new(r"(?i)^the[ ._-]?windows[ ._-]?book_v?(\d+\.\d+\.\d+(?:-[0-9a-z.]+)?)_x64-setup\.exe$").unwrap()
});
const MAX_INSTALLER: u64 = 200 * 1024 * 1024;

/* ---------- small saved preferences (same file and keys as the Electron version) ---------- */
fn prefs() -> Value {
    std::fs::read_to_string(util::data_file("zip-update.json"))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .filter(Value::is_object)
        .unwrap_or_else(|| json!({}))
}
fn set_pref(k: &str, v: Value) {
    let mut p = prefs();
    p[k] = v;
    let _ = std::fs::write(util::data_file("zip-update.json"), p.to_string());
}
fn pref_dir(k: &str) -> Option<PathBuf> {
    let p = PathBuf::from(prefs().get(k)?.as_str()?);
    (p.is_absolute() && p.is_dir()).then_some(p)
}
/// the update folder you chose (About → Choose folder…), else the last place you picked an installer from
fn update_dir() -> Option<PathBuf> {
    pref_dir("updateDir").or_else(|| pref_dir("lastZipDir"))
}
fn folder_name(p: &Path) -> String {
    p.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_else(|| p.display().to_string())
}

fn current(app: &AppHandle) -> String {
    app.package_info().version.to_string()
}

/* ---------- signature check ---------- */
fn pubkey(app: &AppHandle) -> Result<PublicKey, String> {
    let b64 = app
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|u| u.get("pubkey"))
        .and_then(Value::as_str)
        .ok_or("No update key in this build")?;
    pubkey_from(b64)
}
fn pubkey_from(b64: &str) -> Result<PublicKey, String> {
    let txt = base64::engine::general_purpose::STANDARD.decode(b64.trim()).map_err(|_| "Bad update key")?;
    PublicKey::decode(&String::from_utf8_lossy(&txt)).map_err(|_| "Bad update key".to_string())
}

fn verify_with(pk: PublicKey, bytes: &[u8], sig_file: &Path) -> Result<String, String> {
    let sig_b64 = std::fs::read_to_string(sig_file)
        .map_err(|_| "This installer has no signature (none inside it and no .sig next to it), so it can’t be checked and won’t be installed")?;
    verify_text(pk, bytes, &sig_b64)
}

/// installers from 0.4.9 on carry their signature at the very end:
/// [signed installer][signature text][u32 length][TWBSIG01]. Windows and the installer ignore it.
const MAGIC: &[u8; 8] = b"TWBSIG01";
fn split_embedded(bytes: &[u8]) -> Option<(&[u8], String)> {
    let n = bytes.len();
    if n < 12 || &bytes[n - 8..] != MAGIC { return None; }
    let len = u32::from_le_bytes(bytes[n - 12..n - 8].try_into().ok()?) as usize;
    if len == 0 || len > 4096 || len + 12 > n { return None; }
    let sig = std::str::from_utf8(&bytes[n - 12 - len..n - 12]).ok()?.to_string();
    Some((&bytes[..n - 12 - len], sig))
}
/// is there a signature inside the file? (reads only its last bytes)
fn has_embedded(file: &Path) -> bool {
    use std::io::{Read, Seek, SeekFrom};
    let Ok(mut f) = std::fs::File::open(file) else { return false };
    let mut tail = [0u8; 8];
    f.seek(SeekFrom::End(-8)).is_ok() && f.read_exact(&mut tail).is_ok() && &tail == MAGIC
}
/// checks an installer: its own signature inside it, or else its .sig file.
/// Returns (version, the exact bytes that were checked = the bytes to install)
fn verify_installer(pk: PublicKey, bytes: &[u8], sig_file: &Path) -> Result<(String, Vec<u8>), String> {
    if let Some((inner, sig)) = split_embedded(bytes) {
        return Ok((verify_text(pk, inner, &sig)?, inner.to_vec()));
    }
    Ok((verify_with(pk, bytes, sig_file)?, bytes.to_vec()))
}
fn verify_text(pk: PublicKey, bytes: &[u8], sig_b64: &str) -> Result<String, String> {
    let txt = base64::engine::general_purpose::STANDARD
        .decode(sig_b64.trim())
        .map_err(|_| "The signature file is damaged")?;
    let sig = Signature::decode(&String::from_utf8_lossy(&txt)).map_err(|_| "The signature file is damaged")?;
    pk
        .verify(bytes, &sig, true)
        .map_err(|_| "The signature does not match — this installer was not made by The Windows Book's maker, or it was changed. Nothing was installed.")?;
    // the version is inside the signed part, so a renamed old installer can't pass as a new one
    sig.trusted_comment()
        .split('\t')
        .find_map(|kv| kv.strip_prefix("version:"))
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .ok_or_else(|| "The signature has no version in it".to_string())
}

/* ---------- 1. installers on this PC ---------- */
struct Found {
    file: PathBuf,
    version: String,
}
static OFFERS: Lazy<Mutex<HashMap<String, Found>>> = Lazy::new(|| Mutex::new(HashMap::new()));

/// the page never sends paths: it gets a one-time token for each installer it may install
fn offer(file: PathBuf, version: String) -> String {
    use std::hash::{BuildHasher, Hasher};
    let mut h = std::collections::hash_map::RandomState::new().build_hasher();
    h.write_u64(util::now_ms());
    h.write(file.as_os_str().as_encoded_bytes());
    let token = format!("{:016x}{:08x}", h.finish(), (util::now_ms() & 0xffff_ffff) as u32);
    if let Ok(mut o) = OFFERS.lock() {
        if o.len() > 50 {
            o.clear();
        }
        o.insert(token.clone(), Found { file, version });
    }
    token
}

fn scan_dirs() -> Vec<(PathBuf, bool)> {
    let dl = dirs::download_dir();
    let mut tops: Vec<PathBuf> = vec![];
    for d in [update_dir(), dl.clone(), pref_dir("lastZipDir")].into_iter().flatten() {
        if !tops.contains(&d) {
            tops.push(d);
        }
    }
    let mut out = vec![];
    for d in tops {
        let is_dl = dl.as_ref() == Some(&d);
        out.push((d.clone(), is_dl));
        // one level down too: builds\0.4.2\, or a folder per download
        if !is_dl {
            if let Ok(rd) = std::fs::read_dir(&d) {
                for e in rd.flatten().take(300) {
                    if e.file_type().map(|t| t.is_dir()).unwrap_or(false) {
                        out.push((e.path(), false));
                    }
                }
            }
        }
    }
    out
}

/// the newest installer that is newer than this book (by its name; the signature is checked on Install)
fn scan(app: &AppHandle) -> Option<Value> {
    let me = current(app);
    let mut best: Option<(PathBuf, String, bool)> = None;
    for (dir, is_dl) in scan_dirs() {
        let Ok(rd) = std::fs::read_dir(&dir) else { continue };
        for e in rd.flatten().take(2000) {
            let name = e.file_name().to_string_lossy().to_string();
            let Some(m) = NAME_RE.captures(&name) else { continue };
            let v = m[1].to_string();
            if util::cmp_ver(&v, &me) <= 0 {
                continue;
            }
            if best.as_ref().map_or(true, |b| util::cmp_ver(&v, &b.1) > 0) {
                best = Some((e.path(), v, is_dl));
            }
        }
    }
    let (file, version, is_dl) = best?;
    Some(found_json(file, version, is_dl))
}

fn found_json(file: PathBuf, version: String, is_dl: bool) -> Value {
    let size = std::fs::metadata(&file).map(|m| m.len()).unwrap_or(0);
    let signed = has_embedded(&file) || sig_path(&file).is_file();
    let name = folder_name(&file);
    let folder = file.parent().map(folder_name).unwrap_or_default();
    json!({
        "token": offer(file, version.clone()), "name": name, "version": version,
        "mb": ((size as f64) / 1048576.0 * 10.0).round() / 10.0,
        "fromDownloads": is_dl, "folder": folder, "signed": signed
    })
}
fn sig_path(file: &Path) -> PathBuf {
    let mut s = file.as_os_str().to_os_string();
    s.push(".sig");
    PathBuf::from(s)
}

fn scan_info(app: &AppHandle) -> Value {
    let ud = update_dir();
    json!({
        "found": scan(app),
        "windows": cfg!(windows),
        "version": current(app),
        "lastFolder": ud.as_deref().map(folder_name).unwrap_or_default(),
        "updateFolder": ud.map(|p| p.display().to_string()).unwrap_or_default()
    })
}

#[tauri::command]
pub fn upd_scan(app: AppHandle) -> Value {
    scan_info(&app)
}

fn start_dir() -> Option<PathBuf> {
    update_dir().or_else(dirs::download_dir)
}

#[tauri::command]
pub async fn upd_pick_folder(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("dialog")?;
    let mut d = app.dialog().file().set_title("Choose the folder you save The Windows Book updates to");
    if let Some(s) = start_dir() {
        d = d.set_directory(s);
    }
    let picked = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_folder()).await.map_err(|e| e.to_string())?;
    let Some(p) = picked.and_then(|p| p.into_path().ok()) else { return Ok(json!({ "ok": false })) };
    set_pref("updateDir", json!(p.display().to_string()));
    Ok(json!({ "ok": true, "folder": folder_name(&p) }))
}

#[tauri::command]
pub async fn upd_pick(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("dialog")?;
    let mut d = app
        .dialog()
        .file()
        .set_title("Choose The Windows Book installer (…_x64-setup.exe)")
        .add_filter("The Windows Book installer", &["exe"]);
    if let Some(s) = start_dir() {
        d = d.set_directory(s);
    }
    let picked = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.map_err(|e| e.to_string())?;
    let Some(p) = picked.and_then(|p| p.into_path().ok()) else { return Ok(Value::Null) };
    if let Some(dir) = p.parent() {
        set_pref("lastZipDir", json!(dir.display().to_string()));
    }
    let name = folder_name(&p);
    let version = NAME_RE.captures(&name).map(|m| m[1].to_string()).unwrap_or_default();
    Ok(found_json(p, version, false))
}

fn local_progress(app: &AppHandle, step: u32, msg: &str) {
    let _ = app.emit("upd:local", json!({ "step": step, "msg": msg }));
}

#[tauri::command]
pub async fn upd_install(app: AppHandle, token: String) -> Result<Value, String> {
    if token.len() != 24 || !token.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("Invalid".into());
    }
    let _g = util::single("update-install")?;
    let Some(f) = OFFERS.lock().ok().and_then(|o| o.get(&token).map(|f| (f.file.clone(), f.version.clone()))) else {
        return Ok(json!({ "error": "That installer is no longer offered — look again" }));
    };
    let (file, _named) = f;
    local_progress(&app, 1, "Checking the signature…");
    let app2 = app.clone();
    // read the file ONCE: the bytes that are checked are the bytes that are installed
    let res = tauri::async_runtime::spawn_blocking(move || -> Result<(PathBuf, String), String> {
        let len = std::fs::metadata(&file).map_err(|_| "The installer is gone")?.len();
        if len > MAX_INSTALLER {
            return Err("That file is far too big to be The Windows Book".into());
        }
        let bytes = std::fs::read(&file).map_err(|e| format!("Could not read it: {e}"))?;
        let (version, bytes) = verify_installer(pubkey(&app2)?, &bytes, &sig_path(&file))?;
        if util::cmp_ver(&version, &current(&app2)) <= 0 {
            return Err(format!("That installer is version {version} — you already have {}", current(&app2)));
        }
        let dir = std::env::temp_dir().join(format!("twb-update-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let setup = dir.join(format!("The Windows Book_{version}_x64-setup.exe"));
        std::fs::write(&setup, &bytes).map_err(|e| format!("Could not copy it: {e}"))?;
        Ok((setup, version))
    })
    .await
    .map_err(|e| e.to_string())?;
    let (setup, version) = match res {
        Ok(x) => x,
        Err(e) => return Ok(json!({ "error": e })),
    };
    local_progress(&app, 2, &format!("Signature OK · installing {version} — the book closes and opens again…"));
    run_installer(&app, &setup)?;
    Ok(json!({ "ok": true, "version": version }))
}

/// passive install in update mode; the installer restarts the book when it's done
fn run_installer(app: &AppHandle, setup: &Path) -> Result<(), String> {
    std::process::Command::new(setup)
        .args(["/P", "/UPDATE", "/R"])
        .spawn()
        .map_err(|e| format!("Could not start the installer: {e}"))?;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(700)).await;
        shell::quit_app(&app);
    });
    Ok(())
}

/* ---------- 2. one-click update from GitHub ---------- */
static PENDING: Lazy<Mutex<Option<Update>>> = Lazy::new(|| Mutex::new(None));

fn endpoint(repo: &str) -> Result<url::Url, String> {
    url::Url::parse(&format!("https://github.com/{repo}/releases/latest/download/latest.json")).map_err(|e| e.to_string())
}

/// used by About → Check for updates (and the quiet check in the background)
pub async fn check_github(app: &AppHandle) -> Value {
    let repo = about::read_config(app).update_repo;
    if repo.is_empty() {
        return json!({ "state": "unset" });
    }
    let page = format!("https://github.com/{repo}/releases");
    let res = async {
        app.updater_builder()
            .endpoints(vec![endpoint(&repo)?])
            .map_err(|e| e.to_string())?
            .timeout(Duration::from_secs(20))
            .build()
            .map_err(|e| e.to_string())?
            .check()
            .await
            .map_err(|e| e.to_string())
    }
    .await;
    match res {
        Ok(Some(u)) => {
            let v = json!({
                "state": "available", "latest": u.version, "url": format!("{page}/tag/v{}", u.version),
                "notes": u.body.clone().unwrap_or_default().chars().take(1200).collect::<String>(),
                "date": u.date.map(|d| d.to_string())
            });
            if let Ok(mut p) = PENDING.lock() {
                *p = Some(u);
            }
            v
        }
        Ok(None) => json!({ "state": "uptodate", "url": page }),
        // no release with a latest.json yet
        Err(e) if e.contains("404") || e.to_lowercase().contains("could not fetch a valid release") => json!({ "state": "none" }),
        Err(e) => json!({ "state": "error", "msg": e.chars().take(200).collect::<String>() }),
    }
}

#[tauri::command]
pub async fn app_install_update(app: AppHandle) -> Result<Value, String> {
    if !util::PACKAGED {
        return Ok(json!({ "error": "dev" }));
    }
    if about::read_config(&app).update_repo.is_empty() {
        return Ok(json!({ "error": "unset" }));
    }
    let _g = util::single("update-install")?;
    let mut upd = PENDING.lock().ok().and_then(|p| p.clone());
    if upd.is_none() {
        let _ = check_github(&app).await;
        upd = PENDING.lock().ok().and_then(|p| p.clone());
    }
    let Some(u) = upd else { return Ok(json!({ "error": "uptodate" })) };
    let version = u.version.clone();
    let _ = app.emit("update:progress", json!({ "percent": 0, "version": version }));
    let (a1, a2) = (app.clone(), app.clone());
    let v2 = version.clone();
    let mut got: u64 = 0;
    let r = u
        .download_and_install(
            move |chunk, total| {
                got += chunk as u64;
                let t = total.unwrap_or(0);
                let pct = if t > 0 { (got * 100 / t).min(100) } else { 0 };
                let _ = a1.emit("update:progress", json!({ "percent": pct, "mb": got / 1048576, "total": t / 1048576 }));
            },
            move || {
                games::flush(); // hours played are saved before the installer takes over
                let _ = a2.emit("update:progress", json!({ "installing": true, "version": v2 }));
            },
        )
        .await;
    // on Windows a successful install ends the app here; reaching this line means it failed
    match r {
        Ok(()) => Ok(json!({ "ok": true, "version": version })),
        Err(e) => {
            let msg: String = e.to_string().chars().take(200).collect();
            let _ = app.emit("update:progress", json!({ "error": msg }));
            Ok(json!({ "error": msg }))
        }
    }
}

/* ---------- quiet checks in the background ---------- */
pub fn start_background(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(60)).await;
        let mut n: u32 = 0;
        loop {
            // an installer waiting on this PC (every 30 min)
            if let Some(f) = scan(&app) {
                let v = f["version"].as_str().unwrap_or("").to_string();
                if prefs().get("notified").and_then(Value::as_str) != Some(v.as_str()) {
                    let where_ = if f["fromDownloads"].as_bool() == Some(true) {
                        "your Downloads".to_string()
                    } else {
                        format!("your “{}” folder", f["folder"].as_str().unwrap_or(""))
                    };
                    shell::notify(&app, &format!("The Windows Book {v} is ready"), &format!("Found in {where_}. Open About and press Install."));
                    set_pref("notified", json!(v));
                }
                let _ = app.emit("upd:found", f);
            }
            // GitHub (installed app only, every 6 h)
            if util::PACKAGED && n % 12 == 0 && !about::read_config(&app).update_repo.is_empty() {
                let r = check_github(&app).await;
                if r["state"] == "available" {
                    let v = r["latest"].as_str().unwrap_or("").to_string();
                    if prefs().get("notifiedOnline").and_then(Value::as_str) != Some(v.as_str()) {
                        shell::notify(&app, &format!("The Windows Book {v} is out"), "Open About and press Update now — it installs by itself.");
                        set_pref("notifiedOnline", json!(v));
                    }
                    let _ = app.emit("update:found", r);
                }
            }
            n = n.wrapping_add(1);
            tokio::time::sleep(Duration::from_secs(30 * 60)).await;
        }
    });
}

/// leftovers of an earlier update (the copied installer) are removed at start
pub fn clean_temp() {
    let Ok(rd) = std::fs::read_dir(std::env::temp_dir()) else { return };
    for e in rd.flatten() {
        let n = e.file_name().to_string_lossy().to_string();
        if n.starts_with("twb-update-") && n != format!("twb-update-{}", std::process::id()) {
            let _ = std::fs::remove_dir_all(e.path());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names() {
        for (n, v) in [("The Windows Book_0.4.2_x64-setup.exe", "0.4.2"), ("The.Windows.Book_0.4.2_x64-setup.exe", "0.4.2"),
                       ("the-windows-book_1.0.0-beta.1_x64-setup.exe", "1.0.0-beta.1")] {
            assert_eq!(&NAME_RE.captures(n).unwrap()[1], v);
        }
        for n in ["The Windows Book_0.4.2_x64-setup.exe.sig", "Other App_0.4.2_x64-setup.exe", "The Windows Book_0.4.2_x64-setup (1).exe"] {
            assert!(NAME_RE.captures(n).is_none(), "{n}");
        }
    }

    /// cargo test real_signature -- --ignored   (needs builds\<version>\ from npm run build)
    #[test]
    #[ignore]
    fn real_signature() {
        let root = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let conf: Value = serde_json::from_str(&std::fs::read_to_string(root.join("tauri.conf.json")).unwrap()).unwrap();
        let ver = conf["version"].as_str().unwrap();
        let pk = || pubkey_from(conf["plugins"]["updater"]["pubkey"].as_str().unwrap()).unwrap();
        let exe = root.join(format!("../builds/{ver}/The Windows Book_{ver}_x64-setup.exe"));
        let mut bytes = std::fs::read(&exe).unwrap();
        assert_eq!(verify_with(pk(), &bytes, &sig_path(&exe)).unwrap(), ver, "the real installer passes");
        let mid = bytes.len() / 2;
        bytes[mid] ^= 1;
        assert!(verify_with(pk(), &bytes, &sig_path(&exe)).is_err(), "one changed byte is refused");
        bytes[mid] ^= 1;
        assert!(verify_with(pk(), &bytes, &PathBuf::from("missing.sig")).is_err(), "no .sig is refused");
        // a signature from another key is refused
        let other = "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEU3NjIwRjFCMjg0QzMwRkYKUldUL01Fd29HdzlpNTQ0aUJBVzNOOGRkOWVMRDRuK1RqSzZZUUJKZVhkeUhrTjVGNmNsRitzZi8K";
        assert!(verify_with(pubkey_from(other).unwrap(), &bytes, &sig_path(&exe)).is_err(), "another key is refused");
        // the signature inside the installer (0.4.9+): works with no .sig file at all
        let none = PathBuf::from("missing.sig");
        let (v2, inner) = verify_installer(pk(), &bytes, &none).expect("embedded signature passes");
        assert_eq!(v2, ver);
        assert!(inner.len() < bytes.len() && has_embedded(&exe));
        let mut bad = bytes.clone();
        bad[mid] ^= 1;
        assert!(verify_installer(pk(), &bad, &none).is_err(), "a changed byte is refused (embedded)");
        assert!(verify_installer(pubkey_from(other).unwrap(), &bytes, &none).is_err(), "another key is refused (embedded)");
        assert!(verify_installer(pk(), split_embedded(&bytes).unwrap().0, &none).is_err(), "no signature at all is refused");
        println!("signature checks OK for {ver}");
    }
}
