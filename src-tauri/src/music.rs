//! Music (Media chapter), the Local side: your own playlists and songs, like Winamp and AIMP.
//!  - playlists: M3U / M3U8, PLS, XSPF, WPL, ASX and AIMP's own (.aimppl4 / .aimppl), whole folders or single files;
//!    a playlist here is only a list: taking a song off it, or deleting it, never touches the song on the disk
//!  - titles, covers and lengths come from the songs' own tags (lofty); WMA and other odd ones through the bundled ffmpeg
//!  - the page plays a song through a private address (http://twbmusic.localhost/song/<id>) and only songs that stand
//!    in one of your playlists have one. What the page can't play by itself (WMA, APE, WavPack, AIFF, ALAC…) is made into FLAC first
//!  - lyrics: a .lrc or .txt beside the song, the song's own tag, or LRCLIB (free, no account; can be switched off)
//!  - the picture of the sound for Spotify: what the book itself plays, measured by Windows (only while it is on screen)
use crate::{util, videocut};
use lofty::prelude::*;
use once_cell::sync::Lazy;
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

/// what the page plays by itself
const PLAIN: &[&str] = &["mp3", "m4a", "m4b", "aac", "flac", "wav", "ogg", "oga", "opus", "weba"];
/// what is made into FLAC first
const ODD: &[&str] = &["wma", "ape", "wv", "aif", "aiff", "aifc", "mpc", "mp+", "tta", "tak", "dsf", "dff", "ac3", "dts", "mka", "mp2", "amr", "au", "ra", "spx"];
const LISTS: &[&str] = &["m3u", "m3u8", "pls", "xspf", "wpl", "asx", "wax", "aimppl4", "aimppl"];
const VIDEO: &[&str] = &["mp4", "webm", "mkv", "mov", "m4v"];
/// songs on one playlist
const MAX_TRACKS: usize = 150_000;

pub(crate) fn ext(p: &Path) -> String { p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default() }
fn is_song(p: &Path) -> bool { let e = ext(p); PLAIN.contains(&e.as_str()) || ODD.contains(&e.as_str()) }
fn is_list(p: &Path) -> bool { LISTS.contains(&ext(p).as_str()) }

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Track {
    pub id: String,
    pub path: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub genre: String,
    pub year: String,
    pub no: u32,
    pub dur: f64,
    pub kbps: u32,
    pub rate: u32,
    pub ch: u8,
    pub cover: bool,
    /// volume levelling (ReplayGain), in dB
    pub gain: Option<f32>,
    /// the file's time when its tags were read (0 = not read yet)
    pub read: u64,
    /// a video you chose for this song
    pub vid: String,
}
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct List { id: String, name: String, src: String, ids: Vec<String>, at: u64 }
#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct Lib { lists: Vec<List>, tracks: HashMap<String, Track> }

fn file() -> PathBuf { util::data_file("music.json") }
static LIB: Lazy<Mutex<Lib>> = Lazy::new(|| Mutex::new(std::fs::read(file()).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()));
fn lib<R>(f: impl FnOnce(&mut Lib) -> R) -> R { let mut l = LIB.lock().unwrap_or_else(|e| e.into_inner()); f(&mut l) }
/// songs that stand in no playlist any more are forgotten (the files stay where they are)
pub(crate) fn save() {
    static ONE: Mutex<()> = Mutex::new(());
    let _g = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let b = lib(|l| {
        let used: HashSet<&String> = l.lists.iter().flat_map(|x| &x.ids).collect();
        let gone: Vec<String> = l.tracks.keys().filter(|k| !used.contains(k)).cloned().collect();
        for g in gone { l.tracks.remove(&g); }
        serde_json::to_vec(&*l)
    });
    if let Ok(b) = b { let _ = util::write_atomic(&file(), &b); }
}
pub(crate) fn hash(s: &str) -> String {
    use sha2::{Digest, Sha256};
    Sha256::digest(s.as_bytes()).iter().take(8).map(|b| format!("{b:02x}")).collect()
}
fn id_of(p: &Path) -> String { hash(&p.to_string_lossy().to_lowercase()) }
fn new_id() -> String { static N: AtomicU64 = AtomicU64::new(0); hash(&format!("{}-{}", util::now_ms(), N.fetch_add(1, Ordering::Relaxed))) }
pub(crate) fn mtime(p: &Path) -> u64 { std::fs::metadata(p).ok().and_then(|m| m.modified().ok()).and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs().max(1)).unwrap_or(0) }

/* ---------- playlist files ---------- */
pub(crate) fn text_of(b: &[u8]) -> String {
    let wide = |b: &[u8], le: bool| String::from_utf16_lossy(&b.chunks_exact(2).map(|c| if le { u16::from_le_bytes([c[0], c[1]]) } else { u16::from_be_bytes([c[0], c[1]]) }).collect::<Vec<_>>());
    if let Some(r) = b.strip_prefix(&[0xFF, 0xFE]) { return wide(r, true); }
    if let Some(r) = b.strip_prefix(&[0xFE, 0xFF]) { return wide(r, false); }
    let b = b.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(b);
    // old playlists are in Windows' own western letters
    const HIGH: [char; 32] = ['€', '\u{81}', '‚', 'ƒ', '„', '…', '†', '‡', 'ˆ', '‰', 'Š', '‹', 'Œ', '\u{8d}', 'Ž', '\u{8f}', '\u{90}', '‘', '’', '“', '”', '•', '–', '—', '˜', '™', 'š', '›', 'œ', '\u{9d}', 'ž', 'Ÿ'];
    match std::str::from_utf8(b) { Ok(s) => s.to_string(), Err(_) => b.iter().map(|&c| if (0x80..0xA0).contains(&c) { HIGH[c as usize - 0x80] } else { c as char }).collect() }
}
fn unpercent(s: &str) -> String {
    let b = s.as_bytes();
    let (mut o, mut i) = (Vec::with_capacity(b.len()), 0);
    while i < b.len() {
        if b[i] == b'%' { if let Some(h) = b.get(i + 1..i + 3).and_then(|h| std::str::from_utf8(h).ok()).and_then(|h| u8::from_str_radix(h, 16).ok()) { o.push(h); i += 3; continue; } }
        o.push(b[i]); i += 1;
    }
    String::from_utf8(o).unwrap_or_else(|_| s.to_string())
}
fn unxml(s: &str) -> String { s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&#39;", "'").replace("&amp;", "&") }
/// the songs a playlist file names: (path or web address)
fn entries(kind: &str, t: &str) -> Vec<String> {
    static TAGS: Lazy<Regex> = Lazy::new(|| Regex::new(r#"(?is)<location>\s*(.*?)\s*</location>|<media\b[^>]*?\bsrc\s*=\s*"([^"]*)"|<ref\b[^>]*?\bhref\s*=\s*"([^"]*)""#).unwrap());
    static PLS: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?im)^\s*File\d+\s*=\s*(.+?)\s*$").unwrap());
    match kind {
        "pls" => PLS.captures_iter(t).map(|c| c[1].to_string()).collect(),
        "xspf" | "wpl" | "asx" | "wax" => TAGS.captures_iter(t).filter_map(|c| (1..=3).find_map(|i| c.get(i)).map(|m| unxml(m.as_str()))).collect(),
        // AIMP: one song a line, "path|title|artist|…", after the line that says CONTENT; a line with "-" opens a group
        "aimppl4" | "aimppl" => {
            let body = t.rfind("CONTENT").map(|i| &t[i..]).unwrap_or(t);
            body.lines().skip(usize::from(body.len() != t.len())).filter_map(|l| {
                let p = l.trim().split('|').next()?.trim();
                let p = p.strip_prefix("#Track:").and_then(|x| x.split_once(':').map(|y| y.1)).unwrap_or(p);
                (!p.is_empty() && !p.starts_with('-') && !p.starts_with('#') && (p.contains('\\') || p.contains('/') || p.contains('.'))).then(|| p.to_string())
            }).collect()
        }
        _ => t.lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with('#')).map(String::from).collect(),
    }
}
/// the songs on a playlist, and how many of its lines are web radio or something else the book leaves out
fn read_list(p: &Path) -> Result<(Vec<PathBuf>, usize), String> {
    let m = std::fs::metadata(p).map_err(|_| "That playlist can’t be opened")?;
    if m.len() > 256 * 1024 * 1024 { return Err("That playlist is too big".into()); }
    let t = text_of(&std::fs::read(p).map_err(|_| "That playlist can’t be read")?);
    let dir = p.parent().unwrap_or(Path::new(""));
    let net = p.to_string_lossy().starts_with(r"\\");
    let (mut out, mut left) = (vec![], 0);
    for e in entries(&ext(p), &t) {
        let low = e.to_lowercase();
        let s = if low.starts_with("file:") { unpercent(e[5..].trim_start_matches('/')) }
            else if low.contains("://") { left += 1; continue } else { e };
        let s = s.replace('/', "\\");
        let mut f = PathBuf::from(&s);
        if s.starts_with('\\') && !s.starts_with(r"\\") { if let Some(d) = dir.components().next() { f = PathBuf::from(format!("{}{s}", d.as_os_str().to_string_lossy())); } }
        else if !f.is_absolute() { f = dir.join(&f); if !f.exists() { let un = dir.join(unpercent(&s)); if un.exists() { f = un; } } }
        // a playlist from somewhere else must not make this PC sign in on a strange computer on the network
        if f.to_string_lossy().starts_with(r"\\") && !net { left += 1; continue; }
        if is_song(&f) { out.push(tidy(&f)); } else { left += 1; }
        if out.len() > MAX_TRACKS { break; }          // one more than fits tells that it is full
    }
    Ok((out, left))
}
/// "C:\Music\..\Songs\a.mp3" → "C:\Songs\a.mp3"
fn tidy(p: &Path) -> PathBuf {
    let mut o = PathBuf::new();
    for c in p.components() { match c { std::path::Component::ParentDir => { o.pop(); } std::path::Component::CurDir => {} c => o.push(c) } }
    o
}
fn walk(dir: &Path, out: &mut Vec<PathBuf>, deep: usize) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    let mut v: Vec<(bool, PathBuf)> = rd.flatten().filter(|e| e.file_type().is_ok_and(|t| !t.is_symlink())).map(|e| (e.file_type().is_ok_and(|t| t.is_dir()), e.path())).collect();
    v.sort_by_cached_key(|(d, p)| (*d, natural(&p.to_string_lossy())));
    for (d, p) in v {
        if out.len() > MAX_TRACKS { return; }
        if d { if deep < 12 { walk(&p, out, deep + 1); } } else if is_song(&p) { out.push(p); }
    }
}
/// "2 b" before "10 a"
pub(crate) fn natural(s: &str) -> String {
    let (mut o, mut n) = (String::new(), String::new());
    for c in s.to_lowercase().chars().chain(['\0']) { if c.is_ascii_digit() { n.push(c); } else { if !n.is_empty() { o += &format!("{n:0>12}"); n.clear(); } if c != '\0' { o.push(c); } } }
    o
}

/* ---------- a song's own tags ---------- */
/// "Artist - Title" or "03. Title" from a file's name
fn from_name(t: &mut Track, p: &Path) {
    static NUM: Lazy<Regex> = Lazy::new(|| Regex::new(r"^\s*\d{1,3}\s*[.\-_)]\s*|^\s*0\d\s+").unwrap());
    let stem = p.file_stem().map(|s| s.to_string_lossy().replace('_', " ")).unwrap_or_default();
    let s = NUM.replace(&stem, "").trim().to_string();
    let s = if s.is_empty() { stem } else { s };
    match s.split_once(" - ") {
        Some((a, b)) if !a.trim().is_empty() && !b.trim().is_empty() => { if t.artist.is_empty() { t.artist = a.trim().into(); } t.title = b.trim().into(); }
        _ => t.title = s,
    }
}
const COVERS: &[&str] = &["cover.jpg", "folder.jpg", "front.jpg", "cover.png", "folder.png", "front.png", "cover.jpeg", "album.jpg", "cover.webp"];
fn beside(p: &Path) -> Option<PathBuf> { let d = p.parent()?; COVERS.iter().map(|c| d.join(c)).find(|f| f.is_file()) }
fn short(s: &str, n: usize) -> String { s.trim_matches(['\0', ' ']).chars().take(n).collect() }
fn tagged(p: &Path) -> Option<lofty::file::TaggedFile> { lofty::probe::Probe::open(p).ok()?.guess_file_type().ok()?.read().ok() }
fn read_tags(t: &mut Track, ff: Option<&Path>) {
    let p = PathBuf::from(&t.path);
    t.read = mtime(&p);
    if t.read == 0 { if t.title.is_empty() { from_name(t, &p); } return; }
    let r = tagged(&p);
    let (mut title, mut artist) = (String::new(), String::new());
    if let Some(f) = &r {
        let q = f.properties();
        t.dur = q.duration().as_secs_f64(); t.kbps = q.audio_bitrate().or(q.overall_bitrate()).unwrap_or(0); t.rate = q.sample_rate().unwrap_or(0); t.ch = q.channels().unwrap_or(0);
        for g in f.primary_tag().into_iter().chain(f.tags()) {
            let s = |k: ItemKey| g.get_string(k).map(|s| short(s, 300)).unwrap_or_default();
            let put = |to: &mut String, v: String| if to.is_empty() { *to = v };
            put(&mut title, s(ItemKey::TrackTitle)); put(&mut artist, s(ItemKey::TrackArtist)); put(&mut artist, s(ItemKey::AlbumArtist));
            put(&mut t.album, s(ItemKey::AlbumTitle)); put(&mut t.genre, s(ItemKey::Genre));
            put(&mut t.year, s(ItemKey::RecordingDate).chars().take(4).collect()); put(&mut t.year, s(ItemKey::Year).chars().take(4).collect());
            if t.no == 0 { t.no = s(ItemKey::TrackNumber).split('/').next().and_then(|n| n.trim().parse().ok()).unwrap_or(0); }
            if t.gain.is_none() { t.gain = s(ItemKey::ReplayGainTrackGain).split_whitespace().next().and_then(|n| n.trim_end_matches("dB").parse::<f32>().ok()).filter(|g| g.abs() < 40.0); }
            t.cover |= !g.pictures().is_empty();
        }
    }
    if t.dur <= 0.0 { if let Some(ff) = ff { ff_tags(t, &p, ff, &mut title, &mut artist); } }
    t.cover = t.cover || beside(&p).is_some();
    t.artist = artist;
    if title.is_empty() { from_name(t, &p); } else { t.title = title; }
}
pub(crate) fn hidden(ff: &Path) -> std::process::Command {
    use std::os::windows::process::CommandExt;
    let mut c = std::process::Command::new(ff);
    c.creation_flags(0x0800_0000).stdin(std::process::Stdio::null());
    c
}
/// what ffmpeg says about a file lofty doesn't know (WMA, AC3, TAK…)
fn ff_tags(t: &mut Track, p: &Path, ff: &Path, title: &mut String, artist: &mut String) {
    let Ok(o) = hidden(ff).args(["-hide_banner", "-i"]).arg(p).output() else { return };
    let s = String::from_utf8_lossy(&o.stderr);
    static D: Lazy<Regex> = Lazy::new(|| Regex::new(r"Duration: (\d+):(\d\d):(\d\d(?:\.\d+)?)(?:.*?bitrate: (\d+))?").unwrap());
    static R: Lazy<Regex> = Lazy::new(|| Regex::new(r"Audio:.*?(\d+) Hz").unwrap());
    if let Some(c) = D.captures(&s) { t.dur = c[1].parse::<f64>().unwrap_or(0.0) * 3600.0 + c[2].parse::<f64>().unwrap_or(0.0) * 60.0 + c[3].parse::<f64>().unwrap_or(0.0); t.kbps = c.get(4).and_then(|k| k.as_str().parse().ok()).unwrap_or(0); }
    if let Some(c) = R.captures(&s) { t.rate = c[1].parse().unwrap_or(0); }
    for l in s.lines() {
        let Some((k, v)) = l.split_once(':') else { continue };
        let (k, v) = (k.trim().to_lowercase(), short(v.trim(), 300));
        let to = match k.as_str() { "title" => &mut *title, "artist" => &mut *artist, "album" => &mut t.album, "genre" => &mut t.genre, "date" | "year" => &mut t.year, _ => continue };
        if to.is_empty() { *to = v; }
    }
    t.year = t.year.chars().take(4).collect();
}

/* ---------- what the page sees ---------- */
fn head(l: &Lib, x: &List) -> Value {
    let (mut dur, mut covers, mut seen, mut unread) = (0.0, vec![], HashSet::new(), 0);
    for t in x.ids.iter().filter_map(|i| l.tracks.get(i)) {
        dur += t.dur; if t.read == 0 { unread += 1; }
        // four different covers for the playlist's picture
        if t.cover && covers.len() < 4 && seen.insert(if t.album.is_empty() { t.id.clone() } else { t.album.to_lowercase() }) { covers.push(t.id.clone()); }
    }
    json!({ "id": x.id, "name": x.name, "src": x.src, "n": x.ids.len(), "dur": dur, "covers": covers, "unread": unread, "at": x.at })
}
fn heads() -> Value { lib(|l| json!(l.lists.iter().map(|x| head(l, x)).collect::<Vec<_>>())) }
fn view(t: &Track) -> Value {
    let p = Path::new(&t.path);
    json!({ "id": t.id, "title": t.title, "artist": t.artist, "album": t.album, "genre": t.genre, "year": t.year, "no": t.no, "dur": t.dur, "kbps": t.kbps, "rate": t.rate, "ch": t.ch, "cover": t.cover, "gain": t.gain,
        "ext": ext(p), "odd": ODD.contains(&ext(p).as_str()), "path": t.path, "vid": !t.vid.is_empty() })
}
#[tauri::command]
pub async fn mu_state(app: AppHandle) -> Value {
    // songs whose names were not read yet when the book closed: on with them, once
    static ONCE: std::sync::Once = std::sync::Once::new();
    ONCE.call_once(|| if lib(|l| l.tracks.values().any(|t| t.read == 0)) { read_all(&app); });
    tauri::async_runtime::spawn_blocking(|| json!({ "lists": heads() })).await.unwrap_or_default()
}
#[tauri::command]
pub async fn mu_list(id: String) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let v: Vec<Track> = lib(|l| l.lists.iter().find(|x| x.id == id).map(|x| x.ids.iter().filter_map(|i| l.tracks.get(i).cloned()).collect())).ok_or("That playlist is gone")?;
        // gone from the disk? one look per folder is quicker than one per song
        let mut dirs: HashMap<PathBuf, HashSet<String>> = HashMap::new();
        Ok(json!(v.iter().map(|t| {
            let p = Path::new(&t.path);
            let d = p.parent().unwrap_or(Path::new("")).to_path_buf();
            let names = dirs.entry(d.clone()).or_insert_with(|| std::fs::read_dir(&d).map(|r| r.flatten().map(|e| e.file_name().to_string_lossy().to_lowercase()).collect()).unwrap_or_default());
            let mut j = view(t); if !names.contains(&p.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default()) { j["miss"] = json!(true); } j
        }).collect::<Vec<_>>()))
    }).await.map_err(|e| e.to_string())?
}

/* ---------- making and filling playlists ---------- */
static READING: AtomicBool = AtomicBool::new(false);
/// reads the tags of the songs that are new or changed, a few at a time, and tells the page how far it is
fn read_all(app: &AppHandle) {
    if READING.swap(true, Ordering::SeqCst) { return; }
    let app = app.clone();
    std::thread::spawn(move || {
        let ff = videocut::ffmpeg_path(&app).filter(|f| videocut::ffmpeg_ok(f));
        loop {
            let todo: Vec<Track> = lib(|l| l.tracks.values().filter(|t| t.read == 0).cloned().collect());
            let todo: Vec<Track> = todo.into_iter().filter(|t| Path::new(&t.path).is_file()).collect();
            if todo.is_empty() { break; }
            let (all, done, next) = (todo.len(), AtomicU64::new(0), AtomicU64::new(0));
            std::thread::scope(|s| {
                for _ in 0..6 {
                    s.spawn(|| while let Some(t) = todo.get(next.fetch_add(1, Ordering::SeqCst) as usize) {
                        let mut t = t.clone();
                        let keep = std::mem::take(&mut t.vid);
                        t.title.clear(); t.artist.clear(); t.cover = false;
                        read_tags(&mut t, ff.as_deref());
                        t.vid = keep; t.read = t.read.max(1);
                        lib(|l| if let Some(x) = l.tracks.get_mut(&t.id) { *x = t; });
                        let n = done.fetch_add(1, Ordering::SeqCst) + 1;
                        if n % 5000 == 0 { save(); }          // a long list takes a while: what is read so far is kept when the book closes
                        if n % 50 == 0 || n as usize == all { util::emit("mu:scan", json!({ "done": n, "all": all })); }
                    });
                }
            });
            save();
        }
        READING.store(false, Ordering::SeqCst);
        util::emit("mu:changed", json!({}));
    });
}
/// puts songs on a playlist (None = a new one). Answers the playlist's id and how many came on it
fn put(app: &AppHandle, to: Option<String>, name: &str, src: &str, files: Vec<PathBuf>) -> Result<Value, String> {
    let r = lib(|l| {
        let i = match &to { Some(id) => l.lists.iter().position(|x| x.id == *id).ok_or("That playlist is gone".to_string())?,
            None => { l.lists.push(List { id: new_id(), name: short(name, 80), src: src.into(), ids: vec![], at: util::now_ms() }); l.lists.len() - 1 } };
        let mut have: HashSet<String> = l.lists[i].ids.iter().cloned().collect();
        let (mut n, mut full) = (0, false);
        for p in files {
            let id = id_of(&p);
            // a playlist file may name a song twice on purpose; adding to one doesn't double what is there
            if !have.insert(id.clone()) && to.is_some() { continue; }
            if l.lists[i].ids.len() >= MAX_TRACKS { full = true; break; }
            l.tracks.entry(id.clone()).or_insert_with(|| { let mut t = Track { id: id.clone(), path: p.to_string_lossy().into(), ..Default::default() }; from_name(&mut t, &p); t });
            l.lists[i].ids.push(id); n += 1;
        }
        Ok::<Value, String>(json!({ "id": l.lists[i].id, "n": n, "full": full, "max": MAX_TRACKS }))
    })?;
    save(); read_all(app);
    Ok(r)
}
fn gather(paths: &[PathBuf]) -> Vec<PathBuf> {
    let mut v = vec![];
    for p in paths { if p.is_dir() { walk(p, &mut v, 0); } else if is_song(p) && p.is_absolute() { v.push(p.clone()); } }
    v
}
fn name_of(p: &Path) -> String { (if p.is_dir() { p.file_name() } else { p.file_stem() }).map(|s| s.to_string_lossy().to_string()).unwrap_or_else(|| "Playlist".into()) }
/// what: files | folder | list (a playlist file). to = the playlist they go on; without it they become a new one
#[tauri::command]
pub async fn mu_add(app: AppHandle, what: String, to: Option<String>) -> Result<Value, String> {
    // a test build takes its songs from a folder instead of asking
    if let Some(t) = std::env::var_os("TWB_MUSIC_TEST").filter(|_| cfg!(debug_assertions)) {
        let d = PathBuf::from(t);
        let got = vec![match what.as_str() { "folder" => d.join("more"), "list" => d.join("test.m3u8"), _ => d.join("one.wav") }];
        return tauri::async_runtime::spawn_blocking(move || take(&app, &got, to)).await.map_err(|e| e.to_string())?;
    }
    let _g = util::single("dialog")?;
    let d = app.dialog().file();
    let start = dirs::audio_dir();
    let d = if let Some(s) = start { d.set_directory(s) } else { d };
    let w = what.clone();
    let got: Vec<PathBuf> = tauri::async_runtime::spawn_blocking(move || {
        let songs: Vec<&str> = PLAIN.iter().chain(ODD).copied().collect();
        match w.as_str() {
            "folder" => d.set_title("Choose a folder with music").blocking_pick_folders(),
            "list" => d.set_title("Open a playlist").add_filter("Playlists (M3U, PLS, XSPF, WPL, AIMP)", LISTS).blocking_pick_files(),
            _ => d.set_title("Choose songs").add_filter("Music", &songs).blocking_pick_files(),
        }
    }).await.map_err(|e| e.to_string())?.unwrap_or_default().into_iter().filter_map(|f| f.into_path().ok()).collect();
    drop(_g);
    if got.is_empty() { return Ok(Value::Null); }
    tauri::async_runtime::spawn_blocking(move || take(&app, &got, to)).await.map_err(|e| e.to_string())?
}
/// playlists become playlists of their own; songs and folders go on `to`, or become a new one
fn take(app: &AppHandle, got: &[PathBuf], to: Option<String>) -> Result<Value, String> {
    let (lists, rest): (Vec<PathBuf>, Vec<PathBuf>) = got.iter().cloned().partition(|p| p.is_file() && is_list(p));
    let (mut last, mut left) = (Value::Null, 0);
    for p in &lists {
        let (v, skip) = read_list(p)?;
        left += skip;
        if v.is_empty() { return Err(if skip > 0 { "That playlist has only web radio or files the book can’t play".into() } else { "There are no songs on that playlist".to_string() }); }
        last = put(app, None, &name_of(p), &p.to_string_lossy(), v)?;
    }
    if !rest.is_empty() {
        let v = gather(&rest);
        if v.is_empty() { return Err("No music found there".into()); }
        let name = if rest.len() == 1 && rest[0].is_dir() { name_of(&rest[0]) } else { rest[0].parent().map(name_of).unwrap_or_else(|| "New playlist".into()) };
        // a folder's playlist remembers the folder, so "Look again" finds what is new in it
        let src = if to.is_none() && rest.len() == 1 && rest[0].is_dir() { rest[0].to_string_lossy().to_string() } else { String::new() };
        last = put(app, to, &name, &src, v)?;
    }
    if left > 0 { last["left"] = json!(left); }
    Ok(last)
}
#[tauri::command]
pub async fn mu_new(app: AppHandle, name: String, ids: Option<Vec<String>>) -> Result<Value, String> {
    let n = if name.trim().is_empty() { "New playlist".into() } else { name.trim().to_string() };
    let files = lib(|l| ids.unwrap_or_default().iter().filter_map(|i| l.tracks.get(i).map(|t| PathBuf::from(&t.path))).collect());
    put(&app, None, &n, "", files)
}
/// copies songs you have to another playlist
#[tauri::command]
pub async fn mu_copy(app: AppHandle, to: String, ids: Vec<String>) -> Result<Value, String> {
    let files = lib(|l| ids.iter().filter_map(|i| l.tracks.get(i).map(|t| PathBuf::from(&t.path))).collect());
    put(&app, Some(to), "", "", files)
}
/// name, the songs' order (or fewer of them), or the playlists' own order
#[tauri::command]
pub async fn mu_edit(id: String, name: Option<String>, ids: Option<Vec<String>>, order: Option<Vec<String>>) -> Result<Value, String> {
    lib(|l| {
        if let Some(o) = order { l.lists.sort_by_key(|x| o.iter().position(|i| *i == x.id).unwrap_or(usize::MAX)); return Ok(()); }
        let Lib { lists, tracks } = l;
        let x = lists.iter_mut().find(|x| x.id == id).ok_or("That playlist is gone".to_string())?;
        if let Some(n) = name.map(|n| short(&n, 80)).filter(|n| !n.is_empty()) { x.name = n; }
        if let Some(v) = ids { x.ids = v.into_iter().filter(|i| tracks.contains_key(i)).take(MAX_TRACKS).collect(); }
        Ok::<(), String>(())
    })?;
    tauri::async_runtime::spawn_blocking(save).await.map_err(|e| e.to_string())?;
    Ok(heads())
}
/// takes the playlist off the list. The songs and the playlist file stay on the disk
#[tauri::command]
pub async fn mu_del(id: String) -> Value { lib(|l| l.lists.retain(|x| x.id != id)); save(); heads() }
/// reads the songs' tags again, and looks for songs that came or went when the playlist is a folder's or a file's
#[tauri::command]
pub async fn mu_again(app: AppHandle, id: String) -> Result<Value, String> {
    let src = lib(|l| {
        let Lib { lists, tracks } = l;
        let x = lists.iter().find(|x| x.id == id)?;
        for i in &x.ids { if let Some(t) = tracks.get_mut(i) { t.read = 0; } }
        Some(x.src.clone())
    }).ok_or("That playlist is gone")?;
    let p = PathBuf::from(&src);
    let n = if src.is_empty() || !p.exists() { 0 } else {
        let v = if p.is_dir() { gather(&[p]) } else { read_list(&p)?.0 };
        put(&app, Some(id), "", "", v)?["n"].as_u64().unwrap_or(0)
    };
    read_all(&app);
    Ok(json!(n))
}
/// saves a playlist as .m3u8: Winamp, AIMP, VLC and the book itself open it
#[tauri::command]
pub async fn mu_save(app: AppHandle, id: String) -> Result<Option<String>, String> {
    let (name, v) = lib(|l| l.lists.iter().find(|x| x.id == id).map(|x| (x.name.clone(), x.ids.iter().filter_map(|i| l.tracks.get(i).cloned()).collect::<Vec<_>>()))).ok_or("That playlist is gone")?;
    let _g = util::single("dialog")?;
    let d = app.dialog().file().set_title("Save the playlist").set_file_name(format!("{}.m3u8", videocut::clean_name(&name))).add_filter("Playlist", &["m3u8"]);
    let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_save_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(None) };
    let mut s = String::from("#EXTM3U\r\n");
    for t in v { s += &format!("#EXTINF:{},{}\r\n{}\r\n", t.dur.round() as i64, if t.artist.is_empty() { t.title.clone() } else { format!("{} - {}", t.artist, t.title) }.replace(['\r', '\n'], " "), t.path); }
    std::fs::write(&p, s).map_err(|e| e.to_string())?;
    Ok(Some(p.display().to_string()))
}
fn track(id: &str) -> Option<Track> { lib(|l| l.tracks.get(id).cloned()) }
#[tauri::command]
pub async fn mu_show(id: String) -> Result<(), String> {
    let t = track(&id).ok_or("That song is not on a playlist any more")?;
    if !Path::new(&t.path).is_file() { return Err("That file is not there any more".into()); }
    util::shell_open("explorer.exe", &format!("/select,\"{}\"", t.path))
}

/* ---------- songs dropped on the book ---------- */
static OPEN: Mutex<Option<String>> = Mutex::new(None);       // Some = the Music chapter is open (the playlist that is open, or "")
#[tauri::command]
pub fn mu_here(list: Option<String>) { if let Ok(mut o) = OPEN.lock() { *o = list; } }
/// true: these were for the Music chapter. Songs and playlists always are; a folder only while the chapter is open
pub fn dropped(app: &AppHandle, paths: &[PathBuf]) -> bool {
    let here = OPEN.lock().ok().and_then(|o| o.clone());
    let v: Vec<PathBuf> = paths.iter().filter(|p| is_song(p) || is_list(p) || (here.is_some() && p.is_dir())).cloned().collect();
    if v.is_empty() { return false; }
    let app = app.clone();
    std::thread::spawn(move || {
        let r = take(&app, &v, here.filter(|h| !h.is_empty()));
        util::emit("mu:dropped", match r { Ok(v) => v, Err(e) => json!({ "error": e }) });
    });
    true
}

/* ---------- the private addresses ---------- */
fn small(id: &str, big: bool) -> Option<Vec<u8>> {
    let dir = util::data_dir().join("music-covers");
    let f = dir.join(format!("{id}{}.jpg", if big { "-b" } else { "" }));
    let t = track(id)?;
    let p = PathBuf::from(&t.path);
    if mtime(&f) > mtime(&p) { if let Ok(b) = std::fs::read(&f) { return Some(b); } }
    let own = tagged(&p).and_then(|f| {
        let pics: Vec<_> = f.tags().iter().flat_map(|t| t.pictures()).collect();
        pics.iter().find(|p| p.pic_type() == lofty::picture::PictureType::CoverFront).or(pics.first()).map(|p| p.data().to_vec())
    });
    let b = match own { Some(b) => b, None => std::fs::read(beside(&p)?).ok()? };
    if b.len() > 40 * 1024 * 1024 { return None; }
    let img = image::load_from_memory(&b).ok()?;
    let w = if big { 720 } else { 192 };
    let img = if img.width().max(img.height()) > w { img.resize(w, w, image::imageops::FilterType::CatmullRom) } else { img };
    let mut out = vec![];
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 88).encode_image(&img.to_rgb8()).ok()?;
    let _ = std::fs::create_dir_all(&dir);
    let _ = std::fs::write(&f, &out);
    Some(out)
}
fn conv_dir() -> PathBuf { let d = util::data_dir().join("music-made"); let _ = std::fs::create_dir_all(&d); d }
fn conv_file(t: &Track) -> PathBuf { conv_dir().join(format!("{}-{}.flac", t.id, mtime(Path::new(&t.path)))) }
fn mime(p: &Path) -> &'static str {
    match ext(p).as_str() { "mp3" => "audio/mpeg", "flac" => "audio/flac", "wav" => "audio/wav", "ogg" | "oga" | "opus" => "audio/ogg", "weba" => "audio/webm", "aac" => "audio/aac", "webm" => "video/webm", "mkv" => "video/x-matroska", "mov" => "video/quicktime", "mp4" | "m4v" => "video/mp4", _ => "audio/mp4" }
}
/// /song/<id> · /made/<id> (the FLAC of an odd one) · /video/<id> · /cover/<id> · /art/<id>
pub fn serve(label: &str, path: &str, range: Option<&str>) -> tauri::http::Response<Vec<u8>> {
    use tauri::http::Response;
    let none = || Response::builder().status(404).body(vec![]).unwrap();
    if !crate::shell::is_book(label) { return none(); }
    let mut it = path.trim_start_matches('/').splitn(2, '/');
    let (Some(k), Some(id)) = (it.next(), it.next()) else { return none() };
    if k == "cover" || k == "art" {
        return match small(id, k == "art") { Some(b) => Response::builder().header("Content-Type", "image/jpeg").header("Cache-Control", "max-age=3600").header("Access-Control-Allow-Origin", "*").body(b).unwrap(), None => none() };
    }
    let Some(t) = track(id) else { return none() };
    let f = match k { "song" => PathBuf::from(&t.path), "made" => conv_file(&t), "video" => match video_of(&t) { Some(v) => v, None => return none() }, _ => return none() };
    let Ok(m) = std::fs::metadata(&f) else { return none() };
    videocut::part(&f, m.len(), mime(&f), range)
}
/// makes a song the page can't play into FLAC (kept for next time, the oldest go when it passes 2 GB)
#[tauri::command]
pub async fn mu_make(app: AppHandle, id: String) -> Result<(), String> {
    let t = track(&id).ok_or("That song is not on a playlist any more")?;
    let to = conv_file(&t);
    if to.is_file() { return Ok(()); }
    if !Path::new(&t.path).is_file() { return Err("That file is not there any more".into()); }
    tauri::async_runtime::spawn_blocking(move || {
        let ff = videocut::ffmpeg_path(&app).filter(|f| videocut::ffmpeg_ok(f)).ok_or("The book’s ffmpeg is missing, so it can’t play this kind of file")?;
        let tmp = to.with_extension("part");
        let o = hidden(&ff).args(["-hide_banner", "-v", "error", "-y", "-i"]).arg(&t.path).args(["-map", "0:a:0", "-vn", "-c:a", "flac", "-compression_level", "2", "-sample_fmt", "s16", "-f", "flac"]).arg(&tmp).output().map_err(|e| e.to_string())?;
        if !o.status.success() || std::fs::metadata(&tmp).map(|m| m.len()).unwrap_or(0) < 1000 { let _ = std::fs::remove_file(&tmp); return Err("This file can’t be played: it may be damaged or copy-protected".to_string()); }
        std::fs::rename(&tmp, &to).map_err(|e| e.to_string())?;
        let mut v: Vec<(u64, u64, PathBuf)> = std::fs::read_dir(conv_dir()).map(|r| r.flatten().filter_map(|e| e.metadata().ok().map(|m| (mtime(&e.path()), m.len(), e.path()))).collect()).unwrap_or_default();
        v.sort_by(|a, b| b.0.cmp(&a.0));
        let mut sum = 0;
        for (_, n, p) in v { sum += n; if sum > 2 << 30 && p != to { let _ = std::fs::remove_file(p); } }
        Ok(())
    }).await.map_err(|e| e.to_string())?
}

/* ---------- the music video of a song ---------- */
fn video_of(t: &Track) -> Option<PathBuf> {
    if !t.vid.is_empty() { let p = PathBuf::from(&t.vid); if p.is_file() { return Some(p); } }
    let p = Path::new(&t.path);
    VIDEO.iter().map(|e| p.with_extension(e)).find(|f| f.is_file())
}
/// is there a video for this song on the PC? pick = choose one yourself, forget = not this one any more
#[tauri::command]
pub async fn mu_video(app: AppHandle, id: String, what: Option<String>) -> Result<bool, String> {
    if what.as_deref() == Some("pick") {
        let _g = util::single("dialog")?;
        let d = app.dialog().file().set_title("Choose the video for this song").add_filter("Videos", VIDEO);
        let d = match dirs::video_dir() { Some(v) => d.set_directory(v), None => d };
        if let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) {
            if !VIDEO.contains(&ext(&p).as_str()) { return Err("Choose a video file (mp4, webm, mkv, mov)".into()); }
            lib(|l| if let Some(t) = l.tracks.get_mut(&id) { t.vid = p.to_string_lossy().into(); }); save();
        }
    } else if what.as_deref() == Some("forget") { lib(|l| if let Some(t) = l.tracks.get_mut(&id) { t.vid.clear(); }); save(); }
    Ok(track(&id).is_some_and(|t| video_of(&t).is_some()))
}

/* ---------- a site inside the page: YouTube for the video, Spotify's own player ---------- */
fn web_label(kind: &str) -> Result<(&'static str, &'static str), String> {
    match kind { "video" => Ok(("twb-muvid", "web-video")), "spotify" => Ok(("twb-muspot", "web-spotify")), _ => Err("Unknown site".into()) }
}
fn host_in(u: &url::Url, list: &[&str]) -> bool { u.host_str().is_some_and(|h| list.iter().any(|d| h == *d || h.ends_with(&format!(".{d}")))) }
fn web_start(kind: &str, url: &str) -> Result<url::Url, String> {
    let u: url::Url = url.parse().map_err(|_| "Bad address")?;
    let ok = u.scheme() == "https" && u.username().is_empty() && if kind == "video" { host_in(&u, &["youtube.com"]) } else { host_in(&u, &["spotify.com"]) };
    if ok { Ok(u) } else { Err("Only YouTube and Spotify open here".into()) }
}
/// a narrow page shows the site smaller, so more of it fits
fn zoom_for(kind: &str, w: f64) -> f64 { (w / if kind == "spotify" { 820.0 } else { 640.0 }).clamp(0.62, 1.0) }
fn fit(v: &tauri::Webview, kind: &str, w: f64) {
    let k = v.window().scale_factor().unwrap_or(1.0);
    let _ = v.set_zoom(zoom_for(kind, w / k));
}
/// show it at this spot (physical pixels of the book's window)
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn mu_web(window: tauri::Window, app: AppHandle, kind: String, url: String, x: f64, y: f64, w: f64, h: f64, go: Option<String>) -> Result<(), String> {
    let (label, dir) = web_label(&kind)?;
    let u = web_start(&kind, &url)?;
    let (pos, size) = crate::ai::rect(x, y, w, h)?;
    if let Some(v) = app.get_webview(label) {
        crate::shell::bring(&window, &v);
        let _ = v.set_position(pos); let _ = v.set_size(size); fit(&v, &kind, w); let _ = v.show();
        match go.as_deref() { Some("back") => { let _ = v.eval("history.back()"); } Some("reload") => { let _ = v.reload(); } Some("home") => { let _ = v.navigate(u); } _ => {} }
        return Ok(());
    }
    let (a, k) = (app.clone(), kind.clone());
    let mut b = tauri::webview::WebviewBuilder::new(label, tauri::WebviewUrl::External(u))
        .background_color(tauri::window::Color(18, 18, 18, 255))
        .data_directory(dirs::data_local_dir().unwrap_or_else(util::data_dir).join("the-windows-book").join(dir))
        .on_navigation(|u| (u.scheme() == "https" && u.username().is_empty() && u.password().is_none()) || u.as_str() == "about:blank")
        .on_new_window(move |u, _| { crate::about::open_external_safe(&a, u.as_str()); tauri::webview::NewWindowResponse::Deny })
        .on_download(|_, _| false);
    // Spotify's page says in its title what plays ("Song • Artist"): the book finds the lyrics and the video with it
    if kind == "spotify" { b = b.on_document_title_changed(move |_, t| util::emit("mu:web", json!({ "kind": k, "title": t.chars().take(300).collect::<String>() }))); }
    let v = window.add_child(b, pos, size).map_err(|e| e.to_string())?;
    let _ = v.set_auto_resize(false);
    fit(&v, &kind, w);
    Ok(())
}
#[tauri::command]
pub async fn mu_web_move(window: tauri::Window, app: AppHandle, kind: String, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    let (pos, size) = crate::ai::rect(x, y, w, h)?;
    let v = app.get_webview(web_label(&kind)?.0).ok_or("Nothing showing")?;
    if !crate::shell::mine(&window, &v) { return Ok(()); }
    let _ = v.set_position(pos); let _ = v.set_size(size);
    fit(&v, &kind, w);
    Ok(())
}
/// out of sight; close = its page is closed too (the video stops). Spotify's player plays on when it is only hidden
#[tauri::command]
pub async fn mu_web_hide(window: tauri::Window, app: AppHandle, kind: String, close: Option<bool>) -> Result<(), String> {
    if let Some(v) = app.get_webview(web_label(&kind)?.0).filter(|v| crate::shell::mine(&window, v)) { let _ = if close == Some(true) { v.close() } else { v.hide() }; }
    Ok(())
}
/// sign out of the site: its page closes and its cookies go
#[tauri::command]
pub async fn mu_web_forget(app: AppHandle, kind: String) -> Result<(), String> {
    let (label, _) = web_label(&kind)?;
    let v = app.get_webview(label).ok_or("Open it first")?;
    v.clear_all_browsing_data().map_err(|e| e.to_string())?;
    tokio::time::sleep(Duration::from_millis(500)).await;
    let _ = v.close();
    Ok(())
}
#[tauri::command]
pub async fn mu_web_url(app: AppHandle, kind: String) -> Option<String> { app.get_webview(web_label(&kind).ok()?.0).and_then(|v| v.url().ok()).map(|u| u.to_string()) }

/// the book's own play, next and previous buttons press the ones of Spotify's player
#[tauri::command]
pub async fn mu_web_press(app: AppHandle, what: String) -> Result<(), String> {
    let b = match what.as_str() { "toggle" => "control-button-playpause", "next" => "control-button-skip-forward", "prev" => "control-button-skip-back", _ => return Err("Unknown".into()) };
    let v = app.get_webview("twb-muspot").ok_or("Spotify’s player isn’t open")?;
    v.eval(format!("document.querySelector('[data-testid=\"{b}\"]')?.click()")).map_err(|e| e.to_string())
}

/* ---------- lyrics ---------- */
fn timed(s: &str) -> bool { static R: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?m)^\s*\[\d{1,3}:\d\d(?:[.:]\d+)?\]").unwrap()); R.find_iter(s).count() > 2 }
fn words(s: &str, from: &str) -> Value { let s = s.replace('\r', ""); json!({ "text": s.trim(), "timed": timed(&s), "from": from }) }
fn local_words(t: &Track) -> Option<Value> {
    let p = Path::new(&t.path);
    for e in ["lrc", "txt"] {
        let f = p.with_extension(e);
        if std::fs::metadata(&f).is_ok_and(|m| m.len() < 300_000) { if let Ok(b) = std::fs::read(&f) { let s = text_of(&b); if !s.trim().is_empty() { return Some(words(&s, "a file beside the song")); } } }
    }
    let f = tagged(p)?;
    let w = f.tags().iter().flat_map(|g| [g.get_string(ItemKey::Lyrics), g.get_string(ItemKey::UnsyncLyrics)]).flatten().find(|s| s.trim().len() > 20).map(|s| words(s, "the song itself"));
    w
}
/// "Song - Remastered 2011", "Song (feat. X)" → "Song"
fn plain_title(s: &str) -> String {
    static R: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\s*[\(\[][^\)\]]*(?:feat|ft\.|remaster|official|video|lyric|audio|explicit|version|live)[^\)\]]*[\)\]]|\s+-\s+[^-]*(?:remaster|version|edit|live|mono|stereo)[^-]*$|\s+(?:feat|ft)\.?\s.*$").unwrap());
    let r = R.replace_all(s, "").trim().to_string();
    if r.is_empty() { s.to_string() } else { r }
}
/// id = a song on this PC; otherwise the names (Spotify). web = may ask LRCLIB
#[tauri::command]
pub async fn mu_lyrics(id: Option<String>, artist: String, title: String, album: String, dur: f64, web: bool, fresh: Option<bool>) -> Result<Value, String> {
    if let Some(t) = id.as_deref().and_then(track) {
        if let Some(v) = tauri::async_runtime::spawn_blocking(move || local_words(&t)).await.ok().flatten() { return Ok(v); }
    }
    let (artist, title) = (short(&artist, 200), short(&title, 200));
    if !web || title.is_empty() { return Ok(Value::Null); }
    let dir = util::data_dir().join("music-lyrics");
    let _ = std::fs::create_dir_all(&dir);
    let f = dir.join(format!("{}.json", hash(&format!("{artist}|{title}|{}", dur.round()).to_lowercase())));
    if fresh != Some(true) { if let Some(v) = std::fs::read(&f).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) {
        // "nothing found" is asked again after a week
        if !v["none"].as_bool().unwrap_or(false) { return Ok(v); }
        if util::now_ms() / 1000 - mtime(&f).min(util::now_ms() / 1000) < 7 * 86400 { return Ok(Value::Null); }
    } }
    // the first artist, and the name without "(Official Video)" and the like
    let first = artist.split([',', ';', '&']).next().unwrap_or("").trim().to_string();
    let q = |k: &str, a: &str, t: &str, more: bool| { let mut u = url::Url::parse(&format!("https://lrclib.net/api/{k}")).unwrap(); { let mut p = u.query_pairs_mut(); p.append_pair("track_name", t); if !a.is_empty() { p.append_pair("artist_name", a); } if more { p.append_pair("duration", &format!("{}", dur.round())); if !album.is_empty() { p.append_pair("album_name", &album); } } } u.to_string() };
    let pick = |v: &Value| -> Option<Value> { let s = v["syncedLyrics"].as_str().filter(|s| !s.trim().is_empty()).or(v["plainLyrics"].as_str()).filter(|s| !s.trim().is_empty())?; Some(words(s, "LRCLIB")) };
    let mut got = None;
    let mut down = false;
    if dur > 0.0 && !first.is_empty() { match util::get_json(&q("get", &artist, &title, true), 2_000_000).await { Ok(v) => got = pick(&v), Err(e) => down = e == "No connection" } }
    if got.as_ref().is_none_or(|g| g["timed"] != json!(true)) && !down {
        if let Ok(v) = util::get_json(&q("search", &first, &plain_title(&title), false), 4_000_000).await {
            let near = |x: &&Value| dur <= 0.0 || (x["duration"].as_f64().unwrap_or(0.0) - dur).abs() < 4.0;
            let best = v.as_array().into_iter().flatten().filter(near).filter_map(pick).max_by_key(|x| x["timed"] == json!(true));
            if got.is_none() || best.as_ref().is_some_and(|b| b["timed"] == json!(true)) { got = best.or(got); }
        }
    }
    if down { return Err("No connection to LRCLIB".into()); }
    let _ = util::write_atomic(&f, got.clone().unwrap_or(json!({ "none": true })).to_string().as_bytes());
    Ok(got.unwrap_or(Value::Null))
}

/* ---------- the picture of the sound when Spotify plays ----------
   Its sound is protected, so the page can't look at it. Windows lets the book hear what the book itself plays. */
static EAR: Mutex<Option<Arc<AtomicBool>>> = Mutex::new(None);
#[tauri::command]
pub async fn mu_ear(app: AppHandle, on: bool, side: Option<String>) {
    // Windows gives the sound of a web view only when asked for the web view's own process
    let label = match side.as_deref() { Some("web") => "twb-muspot", Some("spot") => "twb-spplay", _ => "main" };
    let pid = if on { pid_of(&app, label).await } else { None };
    ear(pid);
}
async fn pid_of(app: &AppHandle, label: &str) -> Option<u32> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.get_webview(label)?.with_webview(move |pv| {
        let mut p = 0u32;
        unsafe { if let Ok(c) = pv.controller().CoreWebView2() { let _ = c.BrowserProcessId(&mut p); } }
        let _ = tx.send(p);
    }).ok()?;
    tokio::time::timeout(Duration::from_secs(3), rx).await.ok()?.ok().filter(|p| *p != 0)
}
fn ear(pid: Option<u32>) {
    let Ok(mut e) = EAR.lock() else { return };
    if let Some(s) = e.take() { s.store(true, Ordering::SeqCst); }
    let Some(pid) = pid else { return };
    let stop = Arc::new(AtomicBool::new(false));
    *e = Some(stop.clone());
    std::thread::spawn(move || {
        let mut buf: Vec<f32> = vec![];
        let mut last = std::time::Instant::now();
        let mut top = 0f32;
        crate::audiosrc::run(crate::audiosrc::Src::App(pid), stop.clone(), |pcm| {
            buf.extend(pcm.chunks_exact(2).map(|c| (c[0] + c[1]) * 0.5));
            if buf.len() > 2048 { let x = buf.len() - 2048; buf.drain(..x); }
            if last.elapsed() >= Duration::from_millis(33) && buf.len() == 2048 {
                last = std::time::Instant::now();
                // quiet music moves the picture as much as loud music does
                top = buf.iter().fold(top * 0.995, |a, x| a.max(x.abs()));
                let k = if top > 0.00003 { (0.5 / top).clamp(1.0, 5000.0) } else { 1.0 };
                let buf: Vec<f32> = buf.iter().map(|x| x * k).collect();
                let wave: Vec<i32> = buf[1024..].iter().step_by(8).map(|x| (x.clamp(-1.0, 1.0) * 127.0) as i32).collect();
                util::emit("mu:ear", json!([bands(&buf), wave]));
            }
            true
        });
        stop.store(true, Ordering::SeqCst);
    });
}
/// 2048 samples → 64 bands from 40 Hz to 16 kHz, 0–255
fn bands(x: &[f32]) -> Vec<u8> {
    let n = x.len();
    let mut re: Vec<f32> = x.iter().enumerate().map(|(i, v)| v * (0.5 - 0.5 * (std::f32::consts::TAU * i as f32 / n as f32).cos())).collect();
    let mut im = vec![0f32; n];
    let mut j = 0;
    for i in 1..n { let mut b = n >> 1; while j & b != 0 { j ^= b; b >>= 1; } j |= b; if i < j { re.swap(i, j); } }
    let mut len = 2;
    while len <= n {
        let (ws, wc) = (-std::f32::consts::TAU / len as f32).sin_cos();
        for s in (0..n).step_by(len) {
            let (mut cr, mut ci) = (1f32, 0f32);
            for k in 0..len / 2 {
                let (a, b) = (s + k, s + k + len / 2);
                let (tr, ti) = (re[b] * cr - im[b] * ci, re[b] * ci + im[b] * cr);
                re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
                let t = cr * wc - ci * ws; ci = cr * ws + ci * wc; cr = t;
            }
        }
        len <<= 1;
    }
    let hz = crate::audiosrc::RATE as f32 / n as f32;
    (0..64).map(|i| {
        let f = |k: usize| 40.0 * (400f32).powf(k as f32 / 64.0) / hz;
        let (a, b) = (f(i) as usize, (f(i + 1) as usize).max(f(i) as usize + 1).min(n / 2));
        let m = (a..b).map(|k| re[k].hypot(im[k])).fold(0f32, f32::max) * 2.0 / n as f32;
        // the same scale as the page's own meter: -85 … -15 dB
        (((20.0 * (m.max(1e-9)).log10() + 85.0) / 70.0) * 255.0).clamp(0.0, 255.0) as u8
    }).collect()
}
pub fn shutdown() { ear(None); }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sites_get_smaller_on_a_narrow_page() { assert_eq!(zoom_for("spotify", 1200.0), 1.0); assert_eq!(zoom_for("spotify", 200.0), 0.62); assert!(zoom_for("video", 500.0) < 1.0); }
    #[test]
    fn playlists_of_every_kind() {
        assert_eq!(entries("m3u", "#EXTM3U\n#EXTINF:10,A - B\nC:\\a.mp3\n\nb\\c.flac\n"), ["C:\\a.mp3", "b\\c.flac"]);
        assert_eq!(entries("pls", "[playlist]\nFile1=D:\\x y.mp3\nTitle1=x\nFile2=z.ogg\n"), ["D:\\x y.mp3", "z.ogg"]);
        assert_eq!(entries("xspf", "<playlist><trackList><track><location>file:///C:/A%20%26amp;/b.mp3</location></track></trackList></playlist>"), ["file:///C:/A%20%26amp;/b.mp3".replace("&amp;", "&")]);
        assert_eq!(entries("wpl", r#"<smil><body><seq><media src="..\a &amp; b.wma" tid="{1}"/></seq></body></smil>"#), ["..\\a & b.wma"]);
        assert_eq!(entries("aimppl4", "#-----SUMMARY-----#\nName=Mine\n#-----CONTENT-----#\n-D:\\Music\nD:\\Music\\a.mp3|Title|Artist|Album\nD:\\Music\\b.ape|T\n"), ["D:\\Music\\a.mp3", "D:\\Music\\b.ape"]);
    }
    #[test]
    fn a_playlist_holds_150_000_songs() {
        let f = std::env::temp_dir().join(format!("twb-mu-{}.m3u8", util::now_ms()));
        let t = |n: usize| (0..n).map(|i| format!("C:\\Music\\{i}.mp3\r\n")).collect::<String>();
        std::fs::write(&f, t(103_000)).unwrap();
        assert_eq!(read_list(&f).unwrap().0.len(), 103_000);
        std::fs::write(&f, t(151_000)).unwrap();
        assert_eq!(read_list(&f).unwrap().0.len(), MAX_TRACKS + 1, "one more than fits tells that it is full");
        std::fs::remove_file(&f).unwrap();
    }
    #[test]
    fn reads_a_playlist_beside_its_songs() {
        let d = std::env::temp_dir().join(format!("twb-mu-{}", util::now_ms()));
        std::fs::create_dir_all(d.join("sub")).unwrap();
        for f in ["a.mp3", "sub/b c.flac"] { std::fs::write(d.join(f), b"x").unwrap(); }
        // old western letters, a web radio, a strange computer, a path with ".."
        let mut t = b"#EXTM3U\r\na.mp3\r\nsub\\b c.flac\r\nsub\\..\\a.mp3\r\nhttp://radio.example/live.mp3\r\n\\\\evil\\share\\c.mp3\r\n".to_vec();
        t.extend_from_slice(b"Bj\xf8rk.mp3\r\n");
        std::fs::write(d.join("my.m3u"), t).unwrap();
        let (v, left) = read_list(&d.join("my.m3u")).unwrap();
        assert_eq!(v, [d.join("a.mp3"), d.join("sub").join("b c.flac"), d.join("a.mp3"), d.join("Bjørk.mp3")]);
        assert_eq!(left, 2);
        std::fs::write(d.join("x.xspf"), format!("<location>file:///{}/sub/b%20c.flac</location>", d.to_string_lossy().replace('\\', "/"))).unwrap();
        assert_eq!(read_list(&d.join("x.xspf")).unwrap().0, [d.join("sub").join("b c.flac")]);
        let mut w = vec![]; walk(&d, &mut w, 0); assert_eq!(w.len(), 2);
        std::fs::remove_dir_all(&d).unwrap();
    }
    #[test]
    fn names_and_titles() {
        let mut t = Track::default(); from_name(&mut t, Path::new("C:\\03. The Band - A Song.mp3")); assert_eq!((t.artist.as_str(), t.title.as_str()), ("The Band", "A Song"));
        let mut t = Track::default(); from_name(&mut t, Path::new("C:\\99 problems.mp3")); assert_eq!(t.title, "99 problems");
        assert_eq!(plain_title("Song (feat. X) [Official Video]"), "Song"); assert_eq!(plain_title("Song - Remastered 2011"), "Song"); assert_eq!(plain_title("Alive"), "Alive");
        assert!(natural("2 b") < natural("10 a"));
        assert!(timed("[00:01.00]a\n[00:02.00]b\n[00:03.00]c") && !timed("a\nb"));
    }
    #[test]
    fn only_the_two_sites() {
        for ok in ["https://www.youtube.com/results?search_query=x", "https://youtube.com/watch?v=1"] { assert!(web_start("video", ok).is_ok()); }
        assert!(web_start("spotify", "https://open.spotify.com/").is_ok());
        for bad in ["http://www.youtube.com/", "https://youtube.com.evil.example/", "https://a@www.youtube.com/", "file:///c:/x"] { assert!(web_start("video", bad).is_err()); }
        assert!(web_start("spotify", "https://www.youtube.com/").is_err());
    }
    #[test]
    fn hears_a_tone() {
        let b = bands(&(0..2048).map(|i| (std::f32::consts::TAU * 1000.0 * i as f32 / 48000.0).sin() * 0.5).collect::<Vec<_>>());
        let top = b.iter().enumerate().max_by_key(|x| x.1).unwrap().0;
        let at = (1000f32 / 40.0).ln() / 400f32.ln() * 64.0;
        assert!((top as f32 - at).abs() < 2.0, "{top} {at}"); assert!(b[0] < 60 && b[63] < 60);
    }
    /// cargo test --lib music::tests::speed -- --ignored --nocapture with TWB_MU_DIR=<a folder with music>
    #[test] #[ignore]
    fn speed() {
        let d = PathBuf::from(std::env::var("TWB_MU_DIR").unwrap()); let mut v = vec![]; walk(&d, &mut v, 0);
        let t0 = std::time::Instant::now(); let mut ok = 0;
        let ff = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("bin").join("ffmpeg.exe");
        for p in v.iter().take(500) { let mut t = Track { path: p.to_string_lossy().into(), ..Default::default() }; read_tags(&mut t, Some(&ff)); if t.dur > 0.0 { ok += 1; } }
        println!("{} songs, {ok} with a length, {:?}", v.len().min(500), t0.elapsed());
    }
}
