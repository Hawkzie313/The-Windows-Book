//! Screen recorder (chapter IV, next to the video editor).
//! One key starts and stops it: Scroll Lock, or Ctrl+Alt+F9 if another program already has Scroll Lock.
//! Records the chosen screen (with or without the PC's sound) straight to mp4 on the graphics card.
//! Finished recordings show up in the video editor's list.

use crate::{audiosrc, capture, util, videocut};
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;

const KEYS: [&str; 2] = ["ScrollLock", "Ctrl+Alt+F9"];

struct Rec {
    cfg: Value,
    run: Option<(capture::Recording2, PathBuf, u64, capture::Awake)>,
    hotkey: String,
    last: Option<PathBuf>,
}
static REC: Lazy<Mutex<Rec>> = Lazy::new(|| {
    // sound = the game and the PC; voice = the voice-chat app on its own; mic = your microphone; cam = webcam in a corner
    let mut cfg = json!({ "screen": 0, "sound": true, "voice": true, "voiceApp": "auto", "mic": false, "gameVol": 100, "voiceVol": 100, "micVol": 100,
        "cam": false, "camDev": "", "camPos": "br", "camSize": "m", "format": "mp4", "tracks": "mix", "quality": "high", "fps": 60, "folder": "" });
    if let Some(v) = std::fs::read_to_string(util::data_file("recorder.json")).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok()) {
        if let Some(o) = v.as_object() { for (k, x) in o { cfg[k] = x.clone(); } }
    }
    Mutex::new(Rec { cfg, run: None, hotkey: String::new(), last: None })
});

fn folder(cfg: &Value) -> PathBuf {
    let p = PathBuf::from(cfg["folder"].as_str().unwrap_or(""));
    if p.is_absolute() && p.is_dir() { return p; }
    let d = dirs::video_dir().unwrap_or_else(util::data_dir).join("The Windows Book");
    let _ = std::fs::create_dir_all(&d);
    d
}
fn view() -> Value {
    let Ok(r) = REC.lock() else { return json!({}) };
    let f = folder(&r.cfg);
    json!({
        "settings": r.cfg, "folder": f.display().to_string(), "folderName": f.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(),
        "recording": r.run.as_ref().map(|x| json!({ "since": x.2, "file": x.1.file_name().map(|n| n.to_string_lossy().to_string()) })),
        "hotkey": r.hotkey, "screens": capture::screens_json(), "encoder": capture::encoder().name(), "canRecord": capture::ffmpeg().is_some(),
        "sound": capture::loopback_format().is_some(),
        "voiceApps": audiosrc::running_voice_apps().into_iter().map(|(n, _)| n).collect::<Vec<_>>(),
        "voiceKnown": audiosrc::VOICE_APPS.iter().map(|(n, _)| *n).collect::<Vec<_>>(),
        "perApp": audiosrc::per_app_ok(), "mic": audiosrc::available(&audiosrc::Src::Mic),
        "webcams": CAMS.lock().ok().and_then(|c| c.clone()),
        "sources": r.run.as_ref().map(|x| json!({ "sounds": x.0.sounds, "cam": x.0.cam })),
    })
}
fn emit(app: &AppHandle) { let _ = app.emit_to("main", "rec:state", view()); }

pub fn toggle(app: &AppHandle) -> Result<Value, String> {
    let running = REC.lock().map(|r| r.run.is_some()).unwrap_or(false);
    if running { stop(app) } else { start(app) }
}
/// the webcams found (looked up when the Recorder opens; it takes a moment)
static CAMS: Lazy<Mutex<Option<Vec<String>>>> = Lazy::new(|| Mutex::new(None));
const FORMATS: [&str; 4] = ["mp4", "mkv", "mov", "webm"];

/// what to record, from the settings: which sounds (game / voice chat / microphone), the webcam, the format
fn plan(cfg: &Value) -> (capture::RecPlan, Vec<String>) {
    let mut notes = vec![];
    let b = |k: &str, d: bool| cfg[k].as_bool().unwrap_or(d);
    let vol = |k: &str| (cfg[k].as_u64().unwrap_or(100).min(200) as f32) / 100.0;
    let q = match cfg["quality"].as_str().unwrap_or("high") { "max" => 0, "high" => 1, "medium" => 2, _ => 3 };
    let video = capture::VideoOpts { screen: cfg["screen"].as_u64().unwrap_or(0) as u32, fps: cfg["fps"].as_u64().unwrap_or(60).clamp(24, 120) as u32, kbps: 0, quality: q, max_w: 0, max_h: 0, mouse: true };
    let (game, voice, mic) = (b("sound", true), b("voice", true), b("mic", false));
    // the voice-chat app: the one you chose, else the first one running
    let apps = if game || voice { audiosrc::running_voice_apps() } else { vec![] };
    let want = cfg["voiceApp"].as_str().unwrap_or("auto");
    let app = apps.iter().find(|(n, _)| want == "auto" || n == want).map(|x| x.1).filter(|_| audiosrc::per_app_ok());
    let mut sounds = vec![];
    match (game, voice, app) {
        (true, true, Some(pid)) => { sounds.push(capture::RecSound { label: "Game & PC", src: audiosrc::Src::AllBut(pid), vol: vol("gameVol") }); sounds.push(capture::RecSound { label: "Voice chat", src: audiosrc::Src::App(pid), vol: vol("voiceVol") }); }
        (true, false, Some(pid)) => sounds.push(capture::RecSound { label: "Game & PC", src: audiosrc::Src::AllBut(pid), vol: vol("gameVol") }),
        (true, _, None) => {
            sounds.push(capture::RecSound { label: "Game & PC", src: audiosrc::Src::Pc, vol: vol("gameVol") });
            if !voice && !apps.is_empty() && !audiosrc::per_app_ok() { notes.push("This Windows can't take the voice chat out of the game sound (needs Windows 10 2004 or newer)".into()); }
        }
        (false, true, Some(pid)) => sounds.push(capture::RecSound { label: "Voice chat", src: audiosrc::Src::App(pid), vol: vol("voiceVol") }),
        (false, true, None) => notes.push("No voice chat app is running — recorded without it".into()),
        _ => {}
    }
    if mic { sounds.push(capture::RecSound { label: "Microphone", src: audiosrc::Src::Mic, vol: vol("micVol") }); }
    let dev = cfg["camDev"].as_str().unwrap_or("").to_string();
    let cam = if b("cam", false) && !dev.is_empty() {
        if capture::webcam_ok(&dev) {
            let size = match cfg["camSize"].as_str().unwrap_or("m") { "s" => 0.18, "l" => 0.34, _ => 0.25 };
            Some((dev, cfg["camPos"].as_str().unwrap_or("br").to_string(), size))
        } else { notes.push("The webcam is busy or gone — recorded without it".into()); None }
    } else { None };
    let format = cfg["format"].as_str().filter(|f| FORMATS.contains(f)).unwrap_or("mp4").to_string();
    (capture::RecPlan { video, sounds, cam, format, separate: cfg["tracks"].as_str() == Some("separate") }, notes)
}

fn start(app: &AppHandle) -> Result<Value, String> {
    let (cfg, dir) = { let r = REC.lock().map_err(|_| "Busy")?; if r.run.is_some() { return Ok(view()); } (r.cfg.clone(), folder(&r.cfg)) };
    let (p, notes) = plan(&cfg);
    let name = chrono::Local::now().format(&format!("Recording %Y-%m-%d %H-%M-%S.{}", p.format)).to_string();
    let file = dir.join(name);
    let rec = capture::record(&p, &file)?;
    let hk = { let mut r = REC.lock().map_err(|_| "Busy")?; r.run = Some((rec, file.clone(), util::now_ms(), capture::Awake::new())); r.hotkey.clone() };
    let mut body = format!("Press {} again to stop.", key_label(&hk));
    for n in &notes { body.push_str(&format!("\n{n}")); }
    let _ = app.notification().builder().title("Recording").body(body).show();
    // ffmpeg stopped by itself (screen gone, disk full…)
    let a = app.clone();
    std::thread::spawn(move || loop {
        std::thread::sleep(std::time::Duration::from_secs(1));
        let mut r = match REC.lock() { Ok(r) => r, Err(_) => return };
        let Some(run) = r.run.as_mut() else { return };
        if run.1 != file { return; }
        if let Ok(Some(_)) = run.0.child.try_wait() { r.run = None; drop(r); let _ = a.emit_to("main", "rec:state", view()); return; }
    });
    emit(app);
    Ok(view())
}
fn stop(app: &AppHandle) -> Result<Value, String> {
    let run = REC.lock().map_err(|_| "Busy")?.run.take();
    let Some((rec, file, since, _awake)) = run else { return Ok(view()) };
    emit(app);
    let a = app.clone();
    std::thread::spawn(move || {
        let ok = capture::finish(rec) && file.is_file();
        let secs = (util::now_ms().saturating_sub(since)) / 1000;
        if ok {
            if let Ok(mut r) = REC.lock() { r.last = Some(file.clone()); }
            let _ = a.notification().builder().title("Recording saved").body(format!("{} ({}:{:02}) — it's in Video editing's list.", file.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(), secs / 60, secs % 60)).show();
        }
        let _ = a.emit_to("main", "rec:saved", json!({ "ok": ok, "name": file.file_name().map(|n| n.to_string_lossy().to_string()) }));
        let _ = a.emit_to("main", "rec:state", view());
    });
    Ok(view())
}
fn key_label(k: &str) -> String { if k == "ScrollLock" { "Scroll Lock".into() } else { k.to_string() } }

/// Scroll Lock if it's free, otherwise Ctrl+Alt+F9 (called again whenever the other hotkeys are re-registered)
pub fn register_hotkey(app: &AppHandle) {
    let gs = app.global_shortcut();
    let mut got = String::new();
    for k in KEYS {
        let ok = gs.on_shortcut(k, |app, _, e| if e.state == ShortcutState::Pressed {
            let a = app.clone();
            std::thread::spawn(move || { if let Err(e) = toggle(&a) { let _ = a.notification().builder().title("Recording failed").body(e).show(); } });
        }).is_ok();
        if ok { got = k.to_string(); break; }
    }
    if let Ok(mut r) = REC.lock() { r.hotkey = got; }
}

/// recordings in the folder, newest first
fn list() -> Value {
    let dir = REC.lock().map(|r| folder(&r.cfg)).unwrap_or_default();
    let mut v: Vec<(u64, PathBuf, u64)> = std::fs::read_dir(&dir).map(|d| d.flatten().filter_map(|e| {
        let p = e.path();
        let m = e.metadata().ok()?;
        let ext = p.extension()?.to_string_lossy().to_lowercase();
        (m.is_file() && ["mp4", "mkv", "mov", "webm"].contains(&ext.as_str())).then(|| {
            let t = m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0);
            (t, p, m.len())
        })
    }).collect()).unwrap_or_default();
    v.sort_by(|a, b| b.0.cmp(&a.0));
    let busy = REC.lock().ok().and_then(|r| r.run.as_ref().map(|x| x.1.clone()));
    Value::Array(v.into_iter().filter(|x| Some(&x.1) != busy.as_ref()).take(60).map(|(t, p, len)| json!({
        "name": p.file_name().map(|n| n.to_string_lossy().to_string()), "at": t, "mb": (len as f64 / 1048576.0 * 10.0).round() / 10.0
    })).collect())
}
fn in_folder(name: &str) -> Option<PathBuf> {
    let dir = REC.lock().ok().map(|r| folder(&r.cfg))?;
    if name.is_empty() || name.contains(['/', '\\', ':']) || name.contains("..") { return None; }
    let p = dir.join(name);
    (p.is_file() && p.parent() == Some(dir.as_path())).then_some(p)
}

/* ---------- commands ---------- */
#[tauri::command]
pub async fn rec_get() -> Value {
    tauri::async_runtime::spawn_blocking(view).await.unwrap_or(json!({}))
}
/// look for webcams (again)
#[tauri::command]
pub async fn rec_cams() -> Value {
    let l = tauri::async_runtime::spawn_blocking(capture::webcams).await.unwrap_or_default();
    if let Ok(mut c) = CAMS.lock() { *c = Some(l); }
    tauri::async_runtime::spawn_blocking(view).await.unwrap_or(json!({}))
}
#[tauri::command]
pub fn rec_set(p: Value) -> Value {
    if let Ok(mut r) = REC.lock() {
        if let Some(x) = p["screen"].as_u64().filter(|x| *x < 16) { r.cfg["screen"] = json!(x); }
        if let Some(x) = p["sound"].as_bool() { r.cfg["sound"] = json!(x); }
        if let Some(x) = p["quality"].as_str().filter(|x| ["max", "high", "medium", "low"].contains(x)) { r.cfg["quality"] = json!(x); }
        if let Some(x) = p["fps"].as_u64().filter(|x| [30, 60].contains(x)) { r.cfg["fps"] = json!(x); }
        for k in ["voice", "mic", "cam"] { if let Some(x) = p[k].as_bool() { r.cfg[k] = json!(x); } }
        for k in ["gameVol", "voiceVol", "micVol"] { if let Some(x) = p[k].as_u64().filter(|x| *x <= 200) { r.cfg[k] = json!(x); } }
        if let Some(x) = p["voiceApp"].as_str().filter(|x| *x == "auto" || audiosrc::VOICE_APPS.iter().any(|(n, _)| n == x)) { r.cfg["voiceApp"] = json!(x); }
        if let Some(x) = p["camDev"].as_str().filter(|x| x.len() <= 120 && !x.contains(['"', '\n', '\r'])) { r.cfg["camDev"] = json!(x); }
        if let Some(x) = p["camPos"].as_str().filter(|x| ["tl", "tr", "bl", "br"].contains(x)) { r.cfg["camPos"] = json!(x); }
        if let Some(x) = p["camSize"].as_str().filter(|x| ["s", "m", "l"].contains(x)) { r.cfg["camSize"] = json!(x); }
        if let Some(x) = p["format"].as_str().filter(|x| FORMATS.contains(x)) { r.cfg["format"] = json!(x); }
        if let Some(x) = p["tracks"].as_str().filter(|x| ["mix", "separate"].contains(x)) { r.cfg["tracks"] = json!(x); }
        let _ = util::write_atomic(&util::data_file("recorder.json"), r.cfg.to_string().as_bytes());
    }
    view()
}
#[tauri::command]
pub async fn rec_pick_folder(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("dialog")?;
    let start = REC.lock().map(|r| folder(&r.cfg)).unwrap_or_default();
    let d = app.dialog().file().set_title("Choose where recordings are saved").set_directory(start);
    if let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_folder()).await.ok().flatten().and_then(|f| f.into_path().ok()) {
        if let Ok(mut r) = REC.lock() { r.cfg["folder"] = json!(p.display().to_string()); let _ = util::write_atomic(&util::data_file("recorder.json"), r.cfg.to_string().as_bytes()); }
    }
    Ok(view())
}
#[tauri::command]
pub async fn rec_toggle(app: AppHandle) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || toggle(&app)).await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn rec_list() -> Value {
    tauri::async_runtime::spawn_blocking(list).await.unwrap_or(json!([]))
}
#[tauri::command]
pub fn rec_show(app: AppHandle, name: String) -> bool {
    match in_folder(&name) { Some(p) => app.opener().reveal_item_in_dir(p).is_ok(), None => { let d = REC.lock().map(|r| folder(&r.cfg)).unwrap_or_default(); app.opener().open_path(d.display().to_string(), None::<&str>).is_ok() } }
}
/// take recordings off the list: to the Recycle Bin (so it can be undone), or only hide them in the book (the files stay)
#[tauri::command]
pub async fn rec_remove(names: Vec<String>) -> Result<Value, String> {
    let paths: Vec<PathBuf> = names.iter().filter_map(|n| in_folder(n)).collect();
    if !paths.is_empty() { crate::files::recycle(&paths).map_err(|e| format!("Could not delete it: {e}"))?; }
    Ok(json!(paths.len()))
}
/// open a recording in the video editor
#[tauri::command]
pub fn rec_cut(app: AppHandle, name: String) -> Value {
    match in_folder(&name) { Some(p) => videocut::open_clip(&app, Path::new(&p)), None => json!({ "error": "That recording is gone" }) }
}
pub fn shutdown() {
    let run = REC.lock().ok().and_then(|mut r| r.run.take());
    if let Some((rec, ..)) = run { capture::finish(rec); }
}

/// the Recorder's start/stop key right now ("" = none was free)
pub fn current_hotkey() -> String { REC.lock().map(|r| r.hotkey.clone()).unwrap_or_default() }
/// start or stop recording from a keybind
pub fn hk_toggle(app: &AppHandle) {
    let a = app.clone();
    std::thread::spawn(move || { if let Err(e) = toggle(&a) { let _ = a.notification().builder().title("Recording failed").body(e).show(); } });
}
