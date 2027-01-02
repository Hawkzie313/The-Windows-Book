//! Video cutter. (Rust port of videocut.js)
//! Open a clip (Discord, OBS, phone…), pick start and end, save.
//! - The page can only PLAY the clip you chose, through a private address
//!   (http://twbvideo.localhost/clip/<ticket>): it can't read other files.
//! - Cutting is done by the bundled ffmpeg (offline). Its SHA-256 fingerprint is compiled into the
//!   app and checked before every run, so a swapped ffmpeg.exe is never started.
//!     Precise: re-encodes the part you chose, exact to the frame
//!     Fast:    copies without re-encoding, instant, starts on a keyframe
//! - Always saves a NEW file ("… cut.mp4"); the original is never changed.

use crate::util;
use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{json, Value};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use tokio::io::AsyncBufReadExt;

const EXTS: &[&str] = &["mp4", "m4v", "mov", "webm", "mkv"];
fn mime(p: &Path) -> &'static str {
    match p.extension().map(|e| e.to_string_lossy().to_lowercase()).as_deref() {
        Some("mov") => "video/quicktime",
        Some("webm") => "video/webm",
        Some("mkv") => "video/x-matroska",
        _ => "video/mp4",
    }
}
fn is_video(p: &Path) -> bool {
    p.extension().is_some_and(|e| EXTS.contains(&e.to_string_lossy().to_lowercase().as_str()))
}

pub(crate) struct Clip {
    pub(crate) file: PathBuf,
    size: u64,
}
pub(crate) static CLIPS: Lazy<Mutex<Vec<(String, Clip)>>> = Lazy::new(|| Mutex::new(Vec::new()));
static CANCEL: Lazy<tokio::sync::Notify> = Lazy::new(tokio::sync::Notify::new);
pub(crate) static RUNNING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/* ---------- remembered folders ---------- */
fn prefs() -> Value {
    std::fs::read_to_string(util::data_file("video-cut-prefs.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).filter(Value::is_object).unwrap_or(json!({}))
}
fn set_prefs(k: &str, v: &str) {
    let mut p = prefs();
    p[k] = json!(v);
    let _ = util::write_atomic(&util::data_file("video-cut-prefs.json"), p.to_string().as_bytes());
}
fn ok_dir(d: &str) -> Option<PathBuf> {
    let p = PathBuf::from(d);
    (!d.is_empty() && p.is_absolute() && p.is_dir()).then_some(p)
}
pub(crate) fn save_dir() -> Option<PathBuf> {
    ok_dir(prefs()["saveDir"].as_str().unwrap_or(""))
}
fn prefs_view() -> Value {
    match save_dir() {
        Some(d) => json!({ "saveDir": d.display().to_string(), "saveName": d.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or(d.display().to_string()) }),
        None => json!({ "saveDir": "", "saveName": "" }),
    }
}
pub(crate) fn videos() -> PathBuf {
    dirs::video_dir().unwrap_or_else(util::data_dir)
}
/// a file name you typed, made safe for Windows (no folders, no forbidden characters)
pub fn clean_name(n: &str) -> String {
    static BAD: Lazy<Regex> = Lazy::new(|| Regex::new(r#"[\x00-\x1f<>:"/\\|?*]+"#).unwrap());
    static WS: Lazy<Regex> = Lazy::new(|| Regex::new(r"\s+").unwrap());
    static DEV: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(con|prn|aux|nul|com\d|lpt\d)(\.|$)").unwrap());
    let s = BAD.replace_all(n, " ");
    let s = WS.replace_all(&s, " ");
    let mut s = s.trim().trim_end_matches(['.', ' ']).to_string();
    if DEV.is_match(&s) { s = format!("_{s}"); }
    s.chars().take(120).collect()
}

/* ---------- ffmpeg (bundled, fingerprint-checked) ---------- */
pub(crate) fn ffmpeg_path(app: &AppHandle) -> Option<PathBuf> {
    let mut c = vec![];
    if let Ok(r) = app.path().resource_dir() { c.push(r.join("bin").join("ffmpeg.exe")); }
    if !util::PACKAGED { c.push(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("bin").join("ffmpeg.exe")); }
    c.into_iter().find(|p| p.is_file())
}
/// true when the file is exactly the ffmpeg this build was made with
pub(crate) fn ffmpeg_ok(p: &Path) -> bool {
    use sha2::{Digest, Sha256};
    let want = env!("TWB_FFMPEG_SHA256");
    if want.is_empty() { return false; }
    let Ok(mut f) = std::fs::File::open(p) else { return false };
    let mut h = Sha256::new();
    let mut buf = vec![0u8; 1 << 20];
    loop {
        match f.read(&mut buf) { Ok(0) => break, Ok(n) => h.update(&buf[..n]), Err(_) => return false }
    }
    h.finalize().iter().map(|x| format!("{x:02x}")).collect::<String>() == want
}

fn ticket() -> String {
    let mut b = [0u8; 16];
    if getrandom(&mut b).is_err() {
        let n = util::now_ms() as u128 ^ (std::process::id() as u128) << 64;
        b = n.to_le_bytes();
    }
    b.iter().map(|x| format!("{x:02x}")).collect()
}
pub(crate) fn getrandom(b: &mut [u8]) -> Result<(), ()> {
    use windows::Win32::Security::Cryptography::{BCryptGenRandom, BCRYPT_USE_SYSTEM_PREFERRED_RNG};
    unsafe { BCryptGenRandom(None, b, BCRYPT_USE_SYSTEM_PREFERRED_RNG) }.ok().map_err(|_| ())
}

pub(crate) fn open_clip(app: &AppHandle, file: &Path) -> Value {
    if !file.is_absolute() || !is_video(file) { return json!({ "error": "Choose a video file (mp4, mov, webm, mkv)" }); }
    let Ok(m) = std::fs::metadata(file) else { return json!({ "error": "That file can’t be opened" }) };
    if !m.is_file() { return json!({ "error": "That is not a file" }); }
    if m.len() > 8 * 1024 * 1024 * 1024 { return json!({ "error": "That video is too big (max 8 GB)" }); }
    let t = ticket();
    if let Ok(mut c) = CLIPS.lock() {
        c.retain(|(_, x)| x.file != file);
        if c.len() > 20 { c.remove(0); }
        c.push((t.clone(), Clip { file: file.to_path_buf(), size: m.len() }));
    }
    json!({ "ticket": t, "url": format!("http://twbvideo.localhost/clip/{t}"), "name": file.file_name().map(|n| n.to_string_lossy().to_string()),
        "mb": (m.len() as f64 / 1048576.0 * 10.0).round() / 10.0, "canCut": ffmpeg_path(app).is_some() })
}

/// serve the chosen clip to the <video> player, with seeking (Range). Only tickets from open_clip work.
pub fn serve(label: &str, path: &str, range: Option<&str>) -> tauri::http::Response<Vec<u8>> {
    use tauri::http::Response;
    let resp = |s: u16| Response::builder().status(s).body(Vec::new()).unwrap();
    if !crate::shell::is_book(label) { return resp(404); }
    let Some(t) = path.strip_prefix("/clip/") else { return resp(404) };
    let Some((file, size)) = CLIPS.lock().ok().and_then(|c| c.iter().find(|(k, _)| k == t).map(|(_, c)| (c.file.clone(), c.size))) else { return resp(404) };
    part(&file, size, mime(&file), range)
}
/// one part of a file, as a player asks for it (Range)
pub(crate) fn part(file: &Path, size: u64, mime: &str, range: Option<&str>) -> tauri::http::Response<Vec<u8>> {
    use tauri::http::Response;
    let resp = |s: u16| Response::builder().status(s).body(Vec::new()).unwrap();
    if size == 0 { return resp(404); }
    const CHUNK: u64 = 4 * 1024 * 1024; // one answer is at most 4 MB; the player asks for the next part
    static RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"bytes=(\d*)-(\d*)").unwrap());
    let (mut start, mut end) = (0u64, size.saturating_sub(1));
    if let Some(c) = range.and_then(|r| RE.captures(r)) {
        let (a, b) = (c[1].parse::<u64>().ok(), c[2].parse::<u64>().ok());
        match (a, b) {
            (None, Some(n)) => start = size.saturating_sub(n),
            (Some(a), b) => { start = a; if let Some(b) = b { end = end.min(b); } }
            _ => {}
        }
        if start > end || start >= size {
            return Response::builder().status(416).header("Content-Range", format!("bytes */{size}")).body(Vec::new()).unwrap();
        }
    }
    end = end.min(start + CHUNK - 1);
    let mut buf = vec![0u8; (end - start + 1) as usize];
    let ok = std::fs::File::open(file).and_then(|mut f| { f.seek(SeekFrom::Start(start))?; f.read_exact(&mut buf) });
    if ok.is_err() { return resp(404); }
    Response::builder().status(206).header("Content-Type", mime).header("Access-Control-Allow-Origin", "*").header("Accept-Ranges", "bytes")
        .header("Content-Range", format!("bytes {start}-{end}/{size}")).header("Cache-Control", "no-store").header("X-Content-Type-Options", "nosniff")
        .body(buf).unwrap()
}

/// a file dropped onto the book (Windows gives the app core the path; the page never sees it)
pub fn dropped(app: &AppHandle, paths: &[PathBuf]) {
    if let Some(p) = paths.iter().find(|p| is_video(p)) {
        let c = open_clip(app, p);
        if c["error"].is_null() { if let Some(d) = p.parent() { set_prefs("openDir", &d.display().to_string()); } }
        util::emit("vcut:dropped", c);
    }
}

pub(crate) fn out_name(file: &Path, fast: bool, wanted: &str, dir: Option<PathBuf>) -> PathBuf {
    let dir = dir.unwrap_or_else(|| file.parent().map(Path::to_path_buf).unwrap_or_else(videos));
    let base0 = file.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_else(|| "clip".into());
    let ext = if fast { file.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or(".mp4".into()) } else { ".mp4".into() };
    let mut base = clean_name(wanted);
    if base.is_empty() { base = format!("{base0} cut"); }
    if base.to_lowercase().ends_with(&ext.to_lowercase()) { base = base[..base.len() - ext.len()].trim().to_string(); if base.is_empty() { base = format!("{base0} cut"); } }
    let mut dest = dir.join(format!("{base}{ext}"));
    let mut n = 2;
    while dest.exists() { dest = dir.join(format!("{base} {n}{ext}")); n += 1; } // never overwrites
    dest
}
pub(crate) fn fmt(s: f64) -> String {
    let m = (s / 60.0).floor();
    format!("{}:{:04.1}", m as u64, s - m * 60.0)
}
pub(crate) fn writable(dir: &Path) -> bool {
    let t = dir.join(format!(".twb-write-{}", util::now_ms()));
    let ok = std::fs::write(&t, b"").is_ok();
    let _ = std::fs::remove_file(&t);
    ok
}
fn read_recent() -> Vec<Value> {
    std::fs::read_to_string(util::data_file("video-cuts.json")).ok().and_then(|s| serde_json::from_str::<Vec<Value>>(&s).ok()).unwrap_or_default()
        .into_iter().filter(|r| r["file"].as_str().is_some_and(|f| Path::new(f).exists())).take(10).collect()
}

async fn cut(app: &AppHandle, p: &Value) -> Value {
    let Some((file, _)) = p["ticket"].as_str().and_then(|t| CLIPS.lock().ok().and_then(|c| c.iter().find(|(k, _)| k == t).map(|(_, c)| (c.file.clone(), c.size)))) else {
        return json!({ "error": "Open the clip again" });
    };
    let Some(ff) = ffmpeg_path(app) else { return json!({ "error": "The cutting tool (ffmpeg) is missing — reinstall the book" }) };
    let ff2 = ff.clone();
    if !tauri::async_runtime::spawn_blocking(move || ffmpeg_ok(&ff2)).await.unwrap_or(false) {
        return json!({ "error": "The cutting tool (ffmpeg) was changed on disk, so it was not started — reinstall the book" });
    }
    let num = |k: &str| p[k].as_f64().or_else(|| p[k].as_str().and_then(|s| s.parse().ok())).filter(|v: &f64| v.is_finite() && (0.0..=86400.0).contains(v));
    let (Some(start), Some(end)) = (num("start"), num("end")) else { return json!({ "error": "The end must be after the start" }) };
    if end - start < 0.1 { return json!({ "error": "The end must be after the start" }); }
    let dur = end - start;
    let fast = p["mode"].as_str() == Some("fast");
    let sound = p["sound"].as_bool() != Some(false);
    let wanted = p["name"].as_str().unwrap_or("");
    let mut dest = out_name(&file, fast, wanted, save_dir());
    if dest.display().to_string().eq_ignore_ascii_case(&file.display().to_string()) { dest = out_name(&file, fast, &format!("{wanted} cut"), save_dir()); }
    if !dest.parent().is_some_and(writable) { dest = out_name(&file, fast, wanted, Some(videos())); }
    let mut args: Vec<String> = ["-hide_banner", "-nostdin", "-y", "-ss"].iter().map(|s| s.to_string()).collect();
    args.push(format!("{start:.3}"));
    args.push("-i".into());
    args.push(file.display().to_string());
    args.extend(["-t".into(), format!("{dur:.3}"), "-map".into(), "0:v:0?".into()]);
    if sound { args.extend(["-map".into(), "0:a:0?".into()]); } else { args.push("-an".into()); }
    if fast { args.extend(["-c", "copy", "-avoid_negative_ts", "make_zero"].map(String::from)); }
    else {
        args.extend(["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p"].map(String::from));
        if sound { args.extend(["-c:a", "aac", "-b:a", "160k"].map(String::from)); }
    }
    if dest.extension().is_some_and(|e| ["mp4", "m4v", "mov"].contains(&e.to_string_lossy().to_lowercase().as_str())) { args.extend(["-movflags".into(), "+faststart".into()]); }
    args.extend(["-progress".into(), "pipe:1".into(), "-nostats".into(), dest.display().to_string()]);

    run_job(&ff, &args, dur, &dest, fmt(start), fmt(end)).await
}

/// runs ffmpeg with progress (0–99 %, 100 when saved); Esc cancels; the result goes to "Recent"
pub(crate) async fn run_job(ff: &Path, args: &[String], dur: f64, dest: &Path, from: String, to: String) -> Value {
    let mut cmd = util::hidden_cmd(&ff.display().to_string());
    cmd.args(args).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped()).stdin(std::process::Stdio::null()).kill_on_drop(true);
    let mut child = match cmd.spawn() { Ok(c) => c, Err(e) => return json!({ "error": format!("Could not start the cutting tool: {e}") }) };
    let out = child.stdout.take();
    let errp = child.stderr.take();
    let prog = tauri::async_runtime::spawn(async move {
        let Some(o) = out else { return };
        let mut lines = tokio::io::BufReader::new(o).lines();
        static RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"^out_time_(?:ms|us)=(\d+)").unwrap());
        while let Ok(Some(l)) = lines.next_line().await {
            if let Some(c) = RE.captures(l.trim()) {
                let us: f64 = c[1].parse().unwrap_or(0.0);
                util::emit("vcut:progress", json!({ "pct": ((us / 1e6 / dur) * 100.0).round().min(99.0) }));
            }
        }
    });
    let errt = tauri::async_runtime::spawn(async move {
        let mut s = String::new();
        if let Some(e) = errp { let mut lines = tokio::io::BufReader::new(e).lines(); while let Ok(Some(l)) = lines.next_line().await { s.push_str(&l); s.push('\n'); if s.len() > 6000 { s = s[s.len() - 3000..].to_string(); } } }
        s
    });
    let (code, cancelled) = tokio::select! {
        r = child.wait() => (r.ok().and_then(|s| s.code()), false),
        _ = CANCEL.notified() => { let _ = child.kill().await; (None, true) }
    };
    let _ = prog.await;
    let err = errt.await.unwrap_or_default();
    if code != Some(0) || cancelled {
        let _ = std::fs::remove_file(dest);
        return if cancelled { json!({ "cancelled": true }) } else { json!({ "error": "Cutting failed", "log": err.lines().rev().take(6).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("\n") }) };
    }
    let size = std::fs::metadata(dest).map(|m| m.len()).unwrap_or(0);
    let item = json!({ "file": dest.display().to_string(), "name": dest.file_name().map(|n| n.to_string_lossy().to_string()),
        "folder": dest.parent().and_then(|p| p.file_name()).map(|n| n.to_string_lossy().to_string()).unwrap_or_default(),
        "from": from, "to": to, "secs": (dur * 10.0).round() / 10.0, "mb": (size as f64 / 1048576.0 * 10.0).round() / 10.0, "at": util::now_ms() });
    let mut recent = vec![item.clone()];
    recent.extend(read_recent().into_iter().filter(|r| r["file"] != item["file"]));
    recent.truncate(10);
    let _ = util::write_atomic(&util::data_file("video-cuts.json"), serde_json::to_string(&recent).unwrap_or_default().as_bytes());
    util::emit("vcut:progress", json!({ "pct": 100 }));
    let mut r = item;
    r["ok"] = json!(true);
    r
}

/* ---------- commands ---------- */
#[tauri::command]
pub async fn vcut_pick(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("dialog")?;
    let start = ok_dir(prefs()["openDir"].as_str().unwrap_or("")).unwrap_or_else(videos);
    let d = app.dialog().file().set_title("Open a video clip").set_directory(start).add_filter("Video", EXTS);
    let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(Value::Null) };
    if let Some(dd) = p.parent() { set_prefs("openDir", &dd.display().to_string()); }
    Ok(open_clip(&app, &p))
}
/// the page's own drop handler: the real path arrives through the window's drop event instead
#[tauri::command]
pub fn vcut_open_dropped() -> Value {
    json!({ "error": "Drop the clip onto the book again" })
}
#[tauri::command]
pub fn vcut_prefs() -> Value {
    prefs_view()
}
#[tauri::command]
pub async fn vcut_pick_save_dir(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("dialog")?;
    let start = save_dir().or_else(|| ok_dir(prefs()["openDir"].as_str().unwrap_or(""))).unwrap_or_else(videos);
    let d = app.dialog().file().set_title("Choose where to save cut clips").set_directory(start);
    if let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_folder()).await.ok().flatten().and_then(|f| f.into_path().ok()) {
        set_prefs("saveDir", &p.display().to_string());
    }
    Ok(prefs_view())
}
#[tauri::command]
pub fn vcut_same_folder() -> Value {
    set_prefs("saveDir", "");
    prefs_view()
}
#[tauri::command]
pub async fn vcut_cut(app: AppHandle, p: Value) -> Result<Value, String> {
    if !p.is_object() || !p["ticket"].is_string() { return Err("Invalid".into()); }
    let _g = util::single("vcut")?;
    RUNNING.store(true, std::sync::atomic::Ordering::SeqCst);
    let r = cut(&app, &p).await;
    RUNNING.store(false, std::sync::atomic::Ordering::SeqCst);
    Ok(r)
}
#[tauri::command]
pub fn vcut_cancel() -> bool {
    if RUNNING.load(std::sync::atomic::Ordering::SeqCst) { CANCEL.notify_one(); }
    true
}
#[tauri::command]
pub fn vcut_recent() -> Value {
    Value::Array(read_recent().iter().enumerate().map(|(i, r)| json!({ "i": i, "name": r["name"], "folder": r["folder"], "from": r["from"], "to": r["to"], "secs": r["secs"], "mb": r["mb"], "at": r["at"] })).collect())
}
#[tauri::command]
pub fn vcut_show(app: AppHandle, i: Value) -> bool {
    let Some(r) = i.as_u64().and_then(|i| read_recent().into_iter().nth(i as usize)) else { return false };
    if let Some(f) = r["file"].as_str() { let _ = app.opener().reveal_item_in_dir(f); }
    true
}
#[tauri::command]
pub fn vcut_status(app: AppHandle) -> Value {
    json!({ "canCut": ffmpeg_path(&app).is_some() })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn names() {
        assert_eq!(clean_name(r"..\..\evil:name?.mp4"), ".. .. evil name .mp4");
        assert_eq!(clean_name("con"), "_con");
        assert_eq!(clean_name("clip.  "), "clip");
        assert_eq!(fmt(75.25), "1:15.2");
        let f = std::env::temp_dir().join("twb-test-clip.mp4");
        let o = out_name(&f, false, "../x", None);
        assert_eq!(o.parent(), f.parent());
    }
    #[test]
    fn ffmpeg_fingerprint() {
        let p = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("bin").join("ffmpeg.exe");
        if p.exists() { assert!(ffmpeg_ok(&p)); }
        assert!(!ffmpeg_ok(&PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("Cargo.toml")));
    }
}
