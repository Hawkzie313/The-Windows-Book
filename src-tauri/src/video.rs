//! Media › Video, the Local side: the films and series on this PC as a library, and what its player needs.
//!  - you choose folders; names like "Film (2010)", "Show S01E02" or "Season 1\02 - Title" say what is what. Files are only read, never changed
//!  - Kodi's own files are understood: .nfo (title, plot, rating…), poster.jpg, fanart.jpg, <name>-thumb.jpg; Kodi's folders can be taken over in one click
//!  - without a picture a still of the film itself is made by the bundled ffmpeg. "Find covers and stories" (only when you press it) asks
//!    TVmaze for series and Wikipedia for films, with nothing but the name and the year
//!  - the player: MP4 and WebM play straight from the disk (http://twbmedia.localhost/file/<id>). Everything else (MKV, AVI, WMV, other sound
//!    tracks…) comes out of ffmpeg as a stream, piece by piece as the player needs it: nothing is written to the disk
use crate::{music::{ext, hash, hidden, mtime, natural, text_of}, util, videocut};
use once_cell::sync::Lazy;
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

const EXTS: &[&str] = &["mp4", "m4v", "mkv", "webm", "mov", "avi", "wmv", "mpg", "mpeg", "ts", "m2ts", "mts", "flv", "ogv", "3gp", "divx", "asf", "vob", "rmvb"];
const SUBS: &[&str] = &["srt", "vtt", "ass", "ssa"];
const MAX: usize = 20_000;

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Item {
    id: String, path: String, kind: String, title: String, year: u32, show: String, season: u32, ep: u32,
    dur: f64, w: u32, h: u32, v: String, pix: String, a: String, hdr: bool, size: u64, added: u64, read: u64,
    plot: String, rate: f32, genres: Vec<String>, poster: String, fan: String, thumb: String, web: String, set: String,
}
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Show { title: String, year: u32, plot: String, rate: f32, genres: Vec<String>, poster: String, fan: String, web: String }
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Seen { pos: f64, dur: f64, at: u64, done: bool, f: String }
/// what you chose for one folder: group its films into sets, and the folders in it that stay out of the library
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Opt { sets: bool, skip: Vec<String> }
#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct Lib { folders: Vec<String>, opts: HashMap<String, Opt>, items: HashMap<String, Item>, shows: HashMap<String, Show>, seen: HashMap<String, Seen>, hide: HashSet<String>, mine: HashSet<String> }

fn file() -> PathBuf { util::data_file("video.json") }
static LIB: Lazy<Mutex<Lib>> = Lazy::new(|| Mutex::new(std::fs::read(file()).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()));
fn lib<R>(f: impl FnOnce(&mut Lib) -> R) -> R { let mut l = LIB.lock().unwrap_or_else(|e| e.into_inner()); f(&mut l) }
/// a film's name and size: how it is known again when it lies somewhere else (another drive letter, another PC)
fn twin(i: &Item) -> String { Path::new(&i.path).file_name().map(|n| format!("{}|{}", n.to_string_lossy().to_lowercase(), i.size)).unwrap_or_default() }
/// what you have seen follows a film that has moved
fn follow(l: &mut Lib) {
    let old: HashMap<String, Seen> = l.seen.iter().filter(|(id, s)| !s.f.is_empty() && !l.items.contains_key(*id)).map(|(_, s)| (s.f.clone(), s.clone())).collect();
    if old.is_empty() { return; }
    let new: Vec<(String, Seen)> = l.items.values().filter(|i| i.size > 0 && !l.seen.contains_key(&i.id)).filter_map(|i| old.get(&twin(i)).map(|s| (i.id.clone(), s.clone()))).collect();
    for (id, s) in new { l.seen.insert(id, s); }
}
pub(crate) fn save() {
    static ONE: Mutex<()> = Mutex::new(());
    let _g = ONE.lock().unwrap_or_else(|e| e.into_inner());
    lib(|l| { let names: Vec<(String, String)> = l.seen.iter().filter(|(_, s)| s.f.is_empty()).filter_map(|(id, _)| l.items.get(id).filter(|i| i.size > 0).map(|i| (id.clone(), twin(i)))).collect(); for (id, f) in names { if let Some(s) = l.seen.get_mut(&id) { s.f = f; } } });
    if let Ok(b) = lib(|l| serde_json::to_vec(&*l)) { let _ = util::write_atomic(&file(), &b); }
}
fn item(id: &str) -> Option<Item> { lib(|l| l.items.get(id).cloned()) }
/// is p this folder, or something in it?
fn inside(p: &str, dir: &str) -> bool { let (p, d) = (p.trim_end_matches('\\').to_lowercase(), dir.trim_end_matches('\\').to_lowercase()); p == d || p.starts_with(&format!("{d}\\")) }
fn id_of(p: &Path) -> String { hash(&p.to_string_lossy().to_lowercase()) }
fn key_of(show: &str) -> String { hash(&format!("show|{}", show.to_lowercase())) }
fn art_dir() -> PathBuf { let d = util::data_dir().join("video-art"); let _ = std::fs::create_dir_all(&d); d }

/* ---------- what a file's name says ---------- */
#[derive(Debug, Default, PartialEq)]
struct Name { title: String, year: u32, show: String, season: u32, ep: u32 }
fn clean(s: &str) -> String {
    static JUNK: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)[\s\[\(\-]+(?:2160p|1080[pi]|720p|576p|480p|4k|uhd|hdr(?:10)?|blu-?ray|bd-?rip|br-?rip|web-?dl|web-?rip|web|hdtv|dvd-?rip|dvd|x26[45]|h\.?26[45]|hevc|xvid|divx|aac|ac3|dts|remux|proper|repack|extended|unrated|multi|nordic|internal|amzn|nf|dsnp)\b.*$").unwrap());
    static MARK: Lazy<Regex> = Lazy::new(|| Regex::new(r"^\s*(?:\[[^\]]*\]|www\.\S+\s+-)\s*|\s*[\[{][^\]}]*[\]}]\s*").unwrap());
    let mut t = s.replace('_', " ");
    if !t.contains(' ') { t = t.replace('.', " "); } else { t = t.replace(". ", "\u{1}").replace('.', " ").replace('\u{1}', ". "); }
    let t = MARK.replace_all(&t, " ").to_string();
    let t = JUNK.replace(&format!(" {t}"), "").to_string();
    t.split_whitespace().collect::<Vec<_>>().join(" ").trim_matches(|c: char| " -–([".contains(c)).to_string()
}
fn with_year(s: &str) -> Option<(String, u32)> {
    static Y: Lazy<Regex> = Lazy::new(|| Regex::new(r"^(.+?)[\s._\(\[\-]+((?:19|20)\d\d)(?:[\s._\)\]\-]|$)").unwrap());
    let c = Y.captures(s)?;
    let y = c[2].parse().ok().filter(|y| *y <= 2100)?;
    let t = clean(&c[1]);
    (!t.is_empty()).then_some((t, y))
}
fn parse(p: &Path) -> Name {
    static SE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(.*?)[\s._\-\[\(]*(?:s(\d{1,2})[\s._\-]*e(\d{1,3})|\b(\d{1,2})x(\d{2,3})\b)(?:[\s._\-]*e\d{1,3})*(.*)$").unwrap());
    static FOLD: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(?:season|series|sesong|sæson|staffel|saison|temporada|s)[\s._\-]*(\d{1,2})\b").unwrap());
    static LEAD: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(?:e(?:p(?:isode)?)?[\s._\-]*)?(\d{1,3})(?:[\s._\-]+(.*))?$").unwrap());
    let stem = p.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
    let up = |n: usize| p.ancestors().nth(n).and_then(|d| d.file_name()).map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
    let season = FOLD.captures(&up(1)).and_then(|c| c[1].parse::<u32>().ok());
    let folder_show = || { let f = if season.is_some() { up(2) } else { up(1) }; with_year(&f).unwrap_or((clean(&f), 0)) };
    if let Some(c) = SE.captures(&stem) {
        let n = |a: usize, b: usize| c.get(a).or(c.get(b)).and_then(|m| m.as_str().parse().ok()).unwrap_or(0);
        let own = with_year(&format!("{} ", &c[1])).unwrap_or((clean(&c[1]), 0));
        let (show, year) = if own.0.is_empty() { folder_show() } else { own };
        return Name { title: clean(&format!(" {}", &c[6])), year, show, season: n(2, 4), ep: n(3, 5) };
    }
    if let (Some(s), Some(c)) = (season, LEAD.captures(&stem)) {
        let (show, year) = folder_show();
        if !show.is_empty() { return Name { title: clean(c.get(2).map_or("", |m| m.as_str())), year, show, season: s, ep: c[1].parse().unwrap_or(0) }; }
    }
    if let Some((title, year)) = with_year(&stem).or_else(|| with_year(&up(1))) { return Name { title, year, ..Default::default() }; }
    Name { title: { let c = clean(&stem); if c.is_empty() { stem } else { c } }, ..Default::default() }
}

/* ---------- Kodi's own files beside it ---------- */
#[derive(Default)]
struct Nfo { title: String, year: u32, plot: String, rate: f32, genres: Vec<String>, season: u32, ep: u32, set: String }
fn nfo(p: &Path, root: &str) -> Option<Nfo> {
    if std::fs::metadata(p).ok()?.len() > 2_000_000 { return None; }
    let t = text_of(&std::fs::read(p).ok()?);
    let (a, b) = (t.find('<')?, t.rfind('>')?);                            // some have the film's web address behind it
    let d = roxmltree::Document::parse(&t[a..=b]).ok()?;
    let r = d.root_element();
    if r.tag_name().name() != root { return None; }
    let one = |n: &str| r.children().find(|c| c.has_tag_name(n)).and_then(|c| c.text()).map(|t| t.trim().to_string()).unwrap_or_default();
    let rate = r.descendants().find(|c| c.has_tag_name("rating") && c.parent().is_some_and(|q| q.has_tag_name("ratings"))).and_then(|c| c.children().find(|v| v.has_tag_name("value"))).and_then(|v| v.text()).map(String::from).unwrap_or_else(|| one("rating"));
    let year = [one("year"), one("premiered"), one("aired")].iter().find_map(|y| y.get(..4).and_then(|y| y.parse().ok())).unwrap_or(0);
    // <set><name>…</name></set>, or the older <set>…</set>
    let set = r.children().find(|c| c.has_tag_name("set")).and_then(|c| c.children().find(|n| n.has_tag_name("name")).and_then(|n| n.text()).or_else(|| c.text())).map(|t| t.trim().to_string()).unwrap_or_default();
    Some(Nfo { set, title: one("title"), year, plot: if one("plot").is_empty() { one("outline") } else { one("plot") }, rate: rate.replace(',', ".").parse().unwrap_or(0.0),
        genres: r.children().filter(|c| c.has_tag_name("genre")).filter_map(|c| c.text()).flat_map(|t| t.split('/').map(|x| x.trim().to_string()).collect::<Vec<_>>()).filter(|g| !g.is_empty()).take(5).collect(), season: one("season").parse().unwrap_or(0), ep: one("episode").parse().unwrap_or(0) })
}
fn pic(dir: &Path, names: &[String]) -> String {
    for n in names { for e in ["jpg", "png", "jpeg", "webp"] { let f = dir.join(format!("{n}.{e}")); if f.is_file() { return f.to_string_lossy().into(); } } }
    String::new()
}
fn names(stem: &str, l: &[&str], alone: bool) -> Vec<String> { l.iter().map(|x| format!("{stem}-{x}")).chain(l.iter().filter(|_| alone).map(|x| x.to_string())).collect() }

/* ---------- looking through the folders ---------- */
/// "The Something Collection" as the folder's name says these films belong together
fn set_folder(p: &Path) -> String {
    static R: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\b(collection|trilogy|quadrilogy|duology|anthology|saga|box ?set|samling|samlingen|trilogi|trilogien)\b").unwrap());
    p.ancestors().skip(1).take(2).filter_map(|d| d.file_name()).map(|n| n.to_string_lossy().to_string()).find(|n| R.is_match(n) && n.split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty()).count() > 1).map(|n| clean(&n)).unwrap_or_default()
}
fn walk(dir: &Path, skip: &[String], out: &mut Vec<PathBuf>, deep: usize) {
    if skip.iter().any(|s| inside(&dir.to_string_lossy(), s)) { return; }
    static SKIP: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)(^|[\s._\-])(sample|trailer)([\s._\-]|$)|^(extras?|featurettes|behind the scenes|deleted scenes|trailers|\$recycle\.bin|system volume information)$").unwrap());
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    let mut v: Vec<(bool, PathBuf)> = rd.flatten().filter_map(|e| { let t = e.file_type().ok()?; (!t.is_symlink()).then(|| (t.is_dir(), e.path())) }).collect();
    v.sort_by_cached_key(|(d, p)| (*d, natural(&p.to_string_lossy())));
    for (d, p) in v {
        if out.len() >= MAX { return; }
        if SKIP.is_match(&p.file_stem().unwrap_or_default().to_string_lossy()) { continue; }
        if d { if deep < 10 { walk(&p, skip, out, deep + 1); } } else if EXTS.contains(&ext(&p).as_str()) { out.push(p); }
    }
}
/// length, size, codecs: what ffmpeg says about the file
fn probe(ff: &Path, i: &mut Item) {
    let Ok(o) = hidden(ff).args(["-hide_banner", "-i"]).arg(&i.path).output() else { return };
    let s = String::from_utf8_lossy(&o.stderr);
    static D: Lazy<Regex> = Lazy::new(|| Regex::new(r"Duration: (\d+):(\d\d):(\d\d(?:\.\d+)?)").unwrap());
    static V: Lazy<Regex> = Lazy::new(|| Regex::new(r"Stream #0:\d+.*?: Video: (\w+)([^\r\n]*?), (\d{2,5})x(\d{2,5})").unwrap());
    static A: Lazy<Regex> = Lazy::new(|| Regex::new(r"Stream #0:\d+.*?: Audio: (\w+)").unwrap());
    if let Some(c) = D.captures(&s) { i.dur = c[1].parse::<f64>().unwrap_or(0.0) * 3600.0 + c[2].parse::<f64>().unwrap_or(0.0) * 60.0 + c[3].parse::<f64>().unwrap_or(0.0); }
    if let Some(c) = V.captures_iter(&s).find(|c| !matches!(&c[1], "mjpeg" | "png" | "bmp")) {
        (i.v, i.w, i.h) = (c[1].into(), c[3].parse().unwrap_or(0), c[4].parse().unwrap_or(0));
        static P: Lazy<Regex> = Lazy::new(|| Regex::new(r"\b(yuvj?\d{3}p\w*|p010\w*|nv12|gray\w*|rgb\w*|gbr\w*)").unwrap());
        i.pix = P.find(&c[2]).map(|m| m.as_str().to_string()).unwrap_or_default();
        i.hdr = c[2].contains("smpte2084") || c[2].contains("arib-std-b67");
    }
    i.a = A.captures(&s).map(|c| c[1].to_string()).unwrap_or_default();
}
fn describe(ff: Option<&Path>, i: &mut Item) -> Option<(String, Show)> {
    let p = PathBuf::from(&i.path);
    let (dir, stem) = (p.parent()?.to_path_buf(), p.file_stem()?.to_string_lossy().to_string());
    if let Some(ff) = ff { probe(ff, i); }
    let n = parse(&p);
    i.size = std::fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
    i.thumb = pic(&dir, &[format!("{stem}-thumb")]);
    if !n.show.is_empty() {
        (i.kind, i.show, i.season, i.ep, i.title) = ("ep".into(), key_of(&n.show), n.season, n.ep, n.title);
        if let Some(x) = nfo(&p.with_extension("nfo"), "episodedetails") { if !x.title.is_empty() { i.title = x.title; } i.plot = x.plot; if x.ep > 0 { (i.season, i.ep) = (x.season, x.ep); } i.rate = x.rate; }
        // the show's own folder: the one above "Season 1", or this one
        let mut s = Show { title: n.show, year: n.year, ..Default::default() };
        for d in [Some(dir.as_path()), dir.parent()].into_iter().flatten() {
            if let Some(x) = nfo(&d.join("tvshow.nfo"), "tvshow") { if !x.title.is_empty() { s.title = x.title; } if x.year > 0 { s.year = x.year; } (s.plot, s.rate, s.genres) = (x.plot, x.rate, x.genres); }
            let mine = d == dir || d.join("tvshow.nfo").is_file() || parse(&p).season > 0 && dir != d && d.file_name().is_some_and(|f| key_of(&with_year(&f.to_string_lossy()).map(|x| x.0).unwrap_or_else(|| clean(&f.to_string_lossy()))) == i.show);
            if !mine { continue; }
            if s.poster.is_empty() { s.poster = pic(d, &["poster", "folder", "cover"].map(String::from)); }
            if s.fan.is_empty() { s.fan = pic(d, &["fanart", "backdrop"].map(String::from)); }
        }
        return Some((i.show.clone(), s));
    }
    (i.title, i.year) = (n.title, n.year);
    // pictures without the film's name in front count only when the film has a folder to itself
    let alone = std::fs::read_dir(&dir).map(|r| r.flatten().filter(|e| EXTS.contains(&ext(&e.path()).as_str())).take(2).count() < 2).unwrap_or(false);
    let x = nfo(&p.with_extension("nfo"), "movie").or_else(|| if alone { nfo(&dir.join("movie.nfo"), "movie") } else { None });
    i.poster = pic(&dir, &names(&stem, &["poster", "cover", "folder", "movie"], alone));
    i.fan = pic(&dir, &names(&stem, &["fanart", "backdrop"], alone));
    i.kind = if x.is_some() || i.year > 0 || i.dur >= 45.0 * 60.0 { "film" } else { "clip" }.into();
    if let Some(x) = x { if !x.title.is_empty() { i.title = x.title; } if x.year > 0 { i.year = x.year; } (i.plot, i.rate, i.genres, i.set) = (x.plot, x.rate, x.genres, x.set); }
    if i.kind == "film" && i.set.is_empty() { i.set = set_folder(&p); }
    None
}
static BUSY: AtomicBool = AtomicBool::new(false);
static AGAIN: AtomicBool = AtomicBool::new(false);
/// counts up when the library is emptied: a look that was going on then adds nothing more
static EPOCH: AtomicU64 = AtomicU64::new(0);
/// looks for new, changed and lost files, and reads the new ones three at a time
fn scan(app: &AppHandle) {
    if BUSY.swap(true, Ordering::SeqCst) { AGAIN.store(true, Ordering::SeqCst); return; }
    let app = app.clone();
    std::thread::spawn(move || {
        let ff = videocut::ffmpeg_path(&app).filter(|f| videocut::ffmpeg_ok(f));
        loop {
            AGAIN.store(false, Ordering::SeqCst);
            let (epoch, folders, opts, old, hide, mine) = lib(|l| (EPOCH.load(Ordering::SeqCst), l.folders.clone(), l.opts.clone(), l.items.values().map(|i| (i.id.clone(), (i.path.clone(), i.read))).collect::<HashMap<_, _>>(), l.hide.clone(), l.mine.clone()));
            let mut files = vec![];
            let mut away: Vec<String> = vec![];                               // a drive that isn't plugged in now: its films stay on the list
            let skip: Vec<String> = opts.values().flat_map(|o| o.skip.clone()).collect();
            for f in &folders { let d = Path::new(f); if d.is_dir() { walk(d, &opts.get(f).map(|o| o.skip.clone()).unwrap_or_default(), &mut files, 0); } else { away.push(format!("{}\\", f.trim_end_matches('\\').to_lowercase())); } }
            files.extend(old.iter().filter(|(id, _)| mine.contains(*id)).map(|(_, x)| PathBuf::from(&x.0)).filter(|p| p.is_file()));
            let mut have = HashSet::new();
            files.retain(|p| { let id = id_of(p); !hide.contains(&id) && have.insert(id) });
            lib(|l| if EPOCH.load(Ordering::SeqCst) == epoch { l.items.retain(|id, i| have.contains(id) || away.iter().any(|a| i.path.to_lowercase().starts_with(a.as_str())) && !skip.iter().any(|s| inside(&i.path, s))) });
            let todo: Vec<PathBuf> = files.into_iter().filter(|p| old.get(&id_of(p)).is_none_or(|x| x.1 != mtime(p))).collect();
            let (all, next, done) = (todo.len(), AtomicUsize::new(0), AtomicUsize::new(0));
            if all > 0 { util::emit("vd:scan", json!({ "done": 0, "all": all })); }
            std::thread::scope(|s| for _ in 0..3 { s.spawn(|| while let Some(p) = todo.get(next.fetch_add(1, Ordering::SeqCst)) {
                let id = id_of(p);
                let was = item(&id);
                let mut i = Item { id: id.clone(), path: p.to_string_lossy().into(), added: was.as_ref().map(|w| w.added).unwrap_or_else(util::now_ms), read: mtime(p), ..Default::default() };
                if EPOCH.load(Ordering::SeqCst) != epoch { break; }
                let show = describe(ff.as_deref(), &mut i);
                // what was found online stays when the files themselves say nothing
                if let Some(w) = was.filter(|w| w.title == i.title || i.title.is_empty() || w.kind == "ep" && w.show == i.show && w.ep == i.ep) {
                    if i.title.is_empty() { i.title = w.title; }
                    if i.plot.is_empty() { i.plot = w.plot; }
                    if i.poster.is_empty() && Path::new(&w.poster).is_file() { i.poster = w.poster; }
                    i.web = w.web;
                }
                lib(|l| { if EPOCH.load(Ordering::SeqCst) != epoch { return; } if let Some((k, s)) = show { let e = l.shows.entry(k).or_insert_with(|| s.clone()); if e.web.is_empty() || !s.plot.is_empty() { let web = e.web.clone(); let poster = e.poster.clone(); *e = s; if e.poster.is_empty() { e.poster = poster; } e.web = web; } } l.items.insert(id, i); });
                let n = done.fetch_add(1, Ordering::SeqCst) + 1;
                if n % 8 == 0 || n == all { util::emit("vd:scan", json!({ "done": n, "all": all })); }
            }); });
            lib(|l| { let used: HashSet<String> = l.items.values().map(|i| i.show.clone()).collect(); l.shows.retain(|k, _| used.contains(k)); follow(l); });
            save();
            util::emit("vd:scan", json!({ "done": all, "all": all, "end": true }));
            if !AGAIN.load(Ordering::SeqCst) { break; }
        }
        BUSY.store(false, Ordering::SeqCst);
    });
}

/* ---------- what the page sees ---------- */
fn view() -> Value {
    lib(|l| {
        let mut v: Vec<&Item> = l.items.values().collect();
        v.sort_by_cached_key(|i| (natural(&i.title), i.season, i.ep));
        let sets: Vec<&String> = l.folders.iter().filter(|f| l.opts.get(*f).is_some_and(|o| o.sets)).collect();
        json!({ "folders": l.folders.iter().map(|f| { let o = l.opts.get(f).cloned().unwrap_or_default(); json!({ "path": f, "ok": Path::new(f).is_dir(), "sets": o.sets, "skip": o.skip }) }).collect::<Vec<_>>(), "busy": BUSY.load(Ordering::SeqCst), "kodi": kodi_exe().is_some(), "sources": !kodi_folders().is_empty(),
            "shows": l.shows.iter().map(|(k, s)| (k.clone(), json!({ "title": s.title, "year": s.year, "plot": s.plot, "rate": s.rate, "genres": s.genres, "poster": !s.poster.is_empty(), "fan": !s.fan.is_empty(), "web": s.web }))).collect::<BTreeMap<_, _>>(),
            "items": v.iter().map(|i| { let s = l.seen.get(&i.id); json!({ "id": i.id, "kind": i.kind, "title": i.title, "year": i.year, "show": i.show, "season": i.season, "ep": i.ep, "dur": i.dur, "h": i.h, "w": i.w, "v": i.v, "pix": i.pix, "a": i.a, "hdr": i.hdr, "size": i.size, "added": i.added, "ext": ext(Path::new(&i.path)),
                "plot": i.plot, "rate": i.rate, "genres": i.genres, "poster": !i.poster.is_empty(), "fan": !i.fan.is_empty(), "web": i.web, "set": i.set, "grp": i.kind == "film" && sets.iter().any(|f| inside(&i.path, f)), "pos": s.map_or(0.0, |s| s.pos), "at": s.map_or(0, |s| s.at), "done": s.is_some_and(|s| s.done) }) }).collect::<Vec<_>>() })
    })
}
/// fresh = look through the folders again
#[tauri::command]
pub async fn vd_state(app: AppHandle, fresh: bool) -> Value {
    static FIRST: AtomicBool = AtomicBool::new(true);
    if (FIRST.swap(false, Ordering::SeqCst) || fresh) && lib(|l| !l.folders.is_empty() || !l.mine.is_empty()) { scan(&app); }
    tauri::async_runtime::spawn_blocking(view).await.unwrap_or(Value::Null)
}
/// what: files | kodi (the folders Kodi has for its videos). Folders are chosen with vd_pick, so you can say first how they come in
#[tauri::command]
pub async fn vd_add(app: AppHandle, what: String) -> Result<usize, String> {
    let got: Vec<PathBuf> = if what == "kodi" { kodi_folders() }
        else if let Some(t) = std::env::var_os("TWB_VIDEO_TEST").filter(|_| cfg!(debug_assertions)) { vec![PathBuf::from(t)] }      // a test build doesn't ask
        else {
            let _g = util::single("dialog")?;
            let d = app.dialog().file();
            let d = match dirs::video_dir() { Some(v) => d.set_directory(v), None => d };
            tauri::async_runtime::spawn_blocking(move || d.set_title("Choose videos").add_filter("Videos", EXTS).blocking_pick_files())
                .await.map_err(|e| e.to_string())?.unwrap_or_default().into_iter().filter_map(|f| f.into_path().ok()).collect()
        };
    Ok(take(&app, &got))
}
/// folders you chose in Windows' own window just now, and have not said yes to yet
static PICKED: Lazy<Mutex<HashSet<String>>> = Lazy::new(Default::default);
fn named(p: &Path) -> String { let s = p.to_string_lossy().trim_end_matches('\\').to_string(); if s.ends_with(':') { s + "\\" } else { s } }
/// choose folders: new ones for the library, or (within = one of them) folders in it that stay out
#[tauri::command]
pub async fn vd_pick(app: AppHandle, within: Option<String>) -> Result<Vec<String>, String> {
    if let Some(w) = &within { if !lib(|l| l.folders.contains(w)) && !PICKED.lock().unwrap_or_else(|e| e.into_inner()).contains(w) { return Err("Choose the folder first".into()); } }
    let got: Vec<PathBuf> = if let Some(t) = std::env::var_os("TWB_VIDEO_TEST").filter(|_| cfg!(debug_assertions)) { vec![match &within { Some(w) => PathBuf::from(w).join("Series"), None => PathBuf::from(t) }] } else {
        let _g = util::single("dialog")?;
        let d = app.dialog().file().set_title(if within.is_some() { "Choose the folders to leave out" } else { "Choose folders with films and series" });
        let d = match within.as_ref().map(PathBuf::from).or_else(dirs::video_dir) { Some(v) => d.set_directory(v), None => d };
        tauri::async_runtime::spawn_blocking(move || d.blocking_pick_folders()).await.map_err(|e| e.to_string())?.unwrap_or_default().into_iter().filter_map(|f| f.into_path().ok()).collect()
    };
    let l: Vec<String> = got.iter().filter(|p| p.is_dir()).map(|p| named(p)).collect();
    if let Some(w) = within { if l.iter().any(|p| !inside(p, &w) || inside(&w, p)) { return Err(format!("Choose folders inside {w}")); } return Ok(l); }
    let fresh: Vec<String> = l.into_iter().filter(|p| !lib(|l| l.folders.iter().any(|f| inside(p, f)))).collect();
    PICKED.lock().unwrap_or_else(|e| e.into_inner()).extend(fresh.iter().cloned());
    Ok(fresh)
}
/// a chosen folder comes into the library like this, or one that is there gets other choices
#[tauri::command]
pub async fn vd_folder(app: AppHandle, path: String, opt: Opt) -> Result<Value, String> {
    let new = PICKED.lock().unwrap_or_else(|e| e.into_inner()).remove(&path);
    if !new && !lib(|l| l.folders.contains(&path)) { return Err("That folder is not in the library".into()); }
    let mut skip: Vec<String> = opt.skip.into_iter().filter(|s| inside(s, &path) && !inside(&path, s)).take(200).collect();
    skip.sort_by_key(|s| s.to_lowercase()); skip.dedup();
    lib(|l| {
        if !l.folders.contains(&path) { l.folders.retain(|f| !inside(f, &path)); l.opts.retain(|f, _| !inside(f, &path)); l.folders.push(path.clone()); }
        l.opts.insert(path, Opt { sets: opt.sets, skip });
    });
    save(); scan(&app);
    Ok(view())
}
/// all = read every file again (names, Kodi's own files, pictures, length); otherwise only look for new and lost ones
#[tauri::command]
pub async fn vd_rescan(app: AppHandle, all: bool) { if all { lib(|l| for i in l.items.values_mut() { i.read = 0; }); } scan(&app); }
/// the library is empty again: folders, films, covers the book made or fetched, and what you have seen. The films themselves stay
#[tauri::command]
pub async fn vd_clear() -> Value {
    lib(|l| { EPOCH.fetch_add(1, Ordering::SeqCst); *l = Lib::default(); });
    ASKING.store(false, Ordering::SeqCst);
    let _ = tauri::async_runtime::spawn_blocking(|| { save(); for e in std::fs::read_dir(art_dir()).into_iter().flatten().flatten() { if e.file_type().is_ok_and(|t| t.is_file()) { let _ = std::fs::remove_file(e.path()); } } }).await;
    view()
}
fn take(app: &AppHandle, got: &[PathBuf]) -> usize {
    let mut n = 0;
    lib(|l| for p in got {
        let s = p.to_string_lossy().trim_end_matches('\\').to_string();
        if p.is_dir() { let low = s.to_lowercase(); if !l.folders.iter().any(|f| low == f.to_lowercase() || low.starts_with(&format!("{}\\", f.trim_end_matches('\\').to_lowercase()))) { l.folders.push(if s.ends_with(':') { s + "\\" } else { s }); n += 1; } }
        else if p.is_file() && EXTS.contains(&ext(p).as_str()) { let id = id_of(p); l.hide.remove(&id); l.mine.insert(id.clone()); l.items.entry(id.clone()).or_insert_with(|| Item { id, path: p.to_string_lossy().into(), title: parse(p).title, kind: "clip".into(), added: util::now_ms(), ..Default::default() }); n += 1; }
    });
    if n > 0 { save(); scan(app); }
    n
}
/// a folder leaves the library; the files stay where they are
#[tauri::command]
pub async fn vd_unfolder(app: AppHandle, path: String) -> Value { lib(|l| { l.folders.retain(|f| *f != path); l.opts.remove(&path); }); save(); scan(&app); view() }
/// what: seen | unseen | hide (not in the library any more) | show (in its folder)
#[tauri::command]
pub async fn vd_do(ids: Vec<String>, what: String) -> Result<(), String> {
    if what == "show" {
        let p = ids.first().and_then(|i| item(i)).map(|i| i.path).ok_or("It is not in the library any more")?;
        if !Path::new(&p).is_file() { return Err("That file is not there any more".into()); }
        return util::shell_open("explorer.exe", &format!("/select,\"{p}\""));
    }
    lib(|l| for id in ids {
        let Some(d) = l.items.get(&id).map(|i| i.dur) else { continue };
        match what.as_str() {
            "seen" => { l.seen.insert(id, Seen { pos: 0.0, dur: d, at: util::now_ms(), done: true, f: String::new() }); }
            "unseen" => { l.seen.remove(&id); }
            "hide" => { l.items.remove(&id); l.mine.remove(&id); l.hide.insert(id); }
            _ => {}
        }
    });
    save();
    Ok(())
}
/// how far you are; the last part (the credits) counts as seen
#[tauri::command]
pub fn vd_seen(id: String, pos: f64, dur: f64) {
    static LAST: AtomicU64 = AtomicU64::new(0);
    if !(pos.is_finite() && dur.is_finite()) || dur < 1.0 { return; }
    let done = pos >= dur * 0.93 || dur - pos < 30.0 && dur > 300.0;
    lib(|l| if l.items.contains_key(&id) { let was = l.seen.get(&id).is_some_and(|s| s.done); l.seen.insert(id, Seen { pos: if done { 0.0 } else { pos.max(0.0) }, dur, at: util::now_ms(), done: done || was && pos < 60.0, f: String::new() }); });
    if util::now_ms().saturating_sub(LAST.swap(util::now_ms(), Ordering::SeqCst)) > 2500 { std::thread::spawn(save); }
}
#[tauri::command]
pub async fn vd_keep() { let _ = tauri::async_runtime::spawn_blocking(save).await; }
/// videos dropped on the book while the library is on screen
static HERE: AtomicBool = AtomicBool::new(false);
#[tauri::command]
pub fn vd_here(on: bool) { HERE.store(on, Ordering::SeqCst); }
pub fn dropped(app: &AppHandle, paths: &[PathBuf]) -> bool {
    if !HERE.load(Ordering::SeqCst) || !paths.iter().any(|p| p.is_dir() || EXTS.contains(&ext(p).as_str())) { return false; }
    let (app, v) = (app.clone(), paths.to_vec());
    std::thread::spawn(move || { let n = take(&app, &v); util::emit("vd:dropped", n); });
    true
}

/* ---------- the real Kodi, when it is on this PC ---------- */
fn kodi_exe() -> Option<PathBuf> { ["ProgramFiles", "ProgramFiles(x86)"].iter().filter_map(std::env::var_os).map(|d| PathBuf::from(d).join("Kodi").join("kodi.exe")).find(|p| p.is_file()) }
/// the folders on this PC that stand under "video" in Kodi's own list
fn kodi_folders() -> Vec<PathBuf> {
    let Some(t) = dirs::config_dir().map(|d| d.join(r"Kodi\userdata\sources.xml")).and_then(|f| std::fs::read(f).ok()).map(|b| text_of(&b)) else { return vec![] };
    let Ok(d) = roxmltree::Document::parse(&t) else { return vec![] };
    d.descendants().filter(|n| n.has_tag_name("path") && n.ancestors().any(|a| a.has_tag_name("video"))).filter_map(|n| n.text()).map(|p| PathBuf::from(p.trim())).filter(|p| p.is_absolute() && p.is_dir()).collect()
}
#[tauri::command]
pub async fn vd_kodi() -> Result<(), String> { util::shell_open(&kodi_exe().ok_or("Kodi is not on this PC")?.to_string_lossy(), "") }

/* ---------- covers and stories from the internet, only when you ask ---------- */
fn plain(s: &str) -> String { static T: Lazy<Regex> = Lazy::new(|| Regex::new(r"<[^>]*>").unwrap()); T.replace_all(s, "").replace("&amp;", "&").replace("&quot;", "\"").replace("&#39;", "'").trim().chars().take(900).collect() }
fn same(a: &str, b: &str) -> bool { let n = |s: &str| s.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect::<String>(); let (a, b) = (n(a), n(b)); !a.is_empty() && (a == b || a.len() > 5 && b.starts_with(&a) || b.len() > 5 && a.starts_with(&b)) }
async fn fetch_pic(url: &str, name: &str) -> String {
    if url::Url::parse(url).ok().filter(|u| u.scheme() == "https" && u.host_str().is_some_and(|h| h == "static.tvmaze.com" || h == "upload.wikimedia.org")).is_none() { return String::new(); }
    let Some(b) = util::get_bytes(url, 12_000_000).await else { return String::new() };
    if image::load_from_memory(&b).is_err() { return String::new(); }
    let f = art_dir().join(format!("web-{name}.img"));
    if util::write_atomic(&f, &b).is_ok() { f.to_string_lossy().into() } else { String::new() }
}
static ASKING: AtomicBool = AtomicBool::new(false);
#[tauri::command]
pub async fn vd_web(stop: bool) -> Result<usize, String> {
    if stop { ASKING.store(false, Ordering::SeqCst); return Ok(0); }
    if ASKING.swap(true, Ordering::SeqCst) { return Err("It is looking already".into()); }
    let (shows, films) = lib(|l| (l.shows.iter().filter(|(_, s)| s.web.is_empty()).map(|(k, s)| (k.clone(), s.title.clone())).collect::<Vec<_>>(), l.items.values().filter(|i| i.kind == "film" && i.web.is_empty() && (i.poster.is_empty() || i.plot.is_empty())).map(|i| (i.id.clone(), i.title.clone(), i.year)).collect::<Vec<_>>()));
    let all = shows.len() + films.len();
    let (mut n, mut hit) = (0, 0);
    let r = async {
        for (k, t) in shows {
            if !ASKING.load(Ordering::SeqCst) { break; }
            let u = url::Url::parse_with_params("https://api.tvmaze.com/singlesearch/shows", [("q", t.as_str()), ("embed", "episodes")]).unwrap();
            match util::get_json(u.as_str(), 8_000_000).await {
                Ok(v) if same(&t, v["name"].as_str().unwrap_or("")) => {
                    let poster = fetch_pic(v["image"]["original"].as_str().or(v["image"]["medium"].as_str()).unwrap_or(""), &k).await;
                    lib(|l| {
                        if let Some(s) = l.shows.get_mut(&k) {
                            if s.poster.is_empty() { s.poster = poster; }
                            if s.plot.is_empty() { s.plot = plain(v["summary"].as_str().unwrap_or("")); }
                            if s.genres.is_empty() { s.genres = v["genres"].as_array().into_iter().flatten().filter_map(|g| g.as_str().map(String::from)).take(4).collect(); }
                            if s.rate <= 0.0 { s.rate = v["rating"]["average"].as_f64().unwrap_or(0.0) as f32; }
                            if s.year == 0 { s.year = v["premiered"].as_str().and_then(|p| p.get(..4)).and_then(|p| p.parse().ok()).unwrap_or(0); }
                            s.web = "TVmaze".into();
                        }
                        for e in v["_embedded"]["episodes"].as_array().into_iter().flatten() {
                            let (se, ep) = (e["season"].as_u64().unwrap_or(0) as u32, e["number"].as_u64().unwrap_or(0) as u32);
                            for i in l.items.values_mut().filter(|i| i.show == k && i.season == se && i.ep == ep && ep > 0) { if i.title.is_empty() { i.title = plain(e["name"].as_str().unwrap_or("")); } if i.plot.is_empty() { i.plot = plain(e["summary"].as_str().unwrap_or("")); } }
                        }
                    });
                    hit += 1;
                }
                Err(e) if e == "No connection" => return Err(e),
                _ => lib(|l| if let Some(s) = l.shows.get_mut(&k) { s.web = "-".into(); }),
            }
            n += 1; util::emit("vd:web", json!({ "done": n, "all": all }));
            tokio::time::sleep(std::time::Duration::from_millis(600)).await;      // TVmaze asks for at most 20 in 10 seconds
        }
        for (id, t, y) in films {
            if !ASKING.load(Ordering::SeqCst) { break; }
            let q = if y > 0 { format!("{t} {y} film") } else { format!("{t} film") };
            let u = url::Url::parse_with_params("https://en.wikipedia.org/w/api.php", [("action", "query"), ("format", "json"), ("generator", "search"), ("gsrsearch", q.as_str()), ("gsrlimit", "5"), ("prop", "pageimages|extracts|description"), ("exintro", "1"), ("explaintext", "1"), ("exlimit", "5"), ("piprop", "thumbnail"), ("pithumbsize", "500"), ("pilicense", "any")]).unwrap();
            match util::get_json(u.as_str(), 4_000_000).await {
                Ok(v) => {
                    let mut l: Vec<&Value> = v["query"]["pages"].as_object().map(|p| p.values().collect()).unwrap_or_default();
                    l.sort_by_key(|p| p["index"].as_i64().unwrap_or(99));
                    static TAIL: Lazy<Regex> = Lazy::new(|| Regex::new(r"\s*\([^)]*\)$").unwrap());
                    let ok = |p: &&Value| { let d = p["description"].as_str().unwrap_or("").to_lowercase(); (d.contains("film") || d.contains("movie")) && !d.contains("film series") && same(&t, &TAIL.replace(p["title"].as_str().unwrap_or(""), "")) && (y == 0 || [y - 1, y, y + 1].iter().any(|y| d.contains(&y.to_string()) || p["title"].as_str().unwrap_or("").contains(&y.to_string()))) };
                    let p = l.into_iter().find(ok).cloned();
                    let poster = match &p { Some(p) => fetch_pic(p["thumbnail"]["source"].as_str().unwrap_or(""), &id).await, None => String::new() };
                    if p.is_some() { hit += 1; }
                    lib(|l| if let Some(i) = l.items.get_mut(&id) {
                        if let Some(p) = p { if i.poster.is_empty() { i.poster = poster; } if i.plot.is_empty() { i.plot = p["extract"].as_str().unwrap_or("").split("\n").next().unwrap_or("").chars().take(700).collect(); } i.web = "Wikipedia".into(); } else { i.web = "-".into(); }
                    });
                }
                Err(e) if e == "No connection" => return Err(e),
                Err(_) => {}
            }
            n += 1; util::emit("vd:web", json!({ "done": n, "all": all }));
            tokio::time::sleep(std::time::Duration::from_millis(400)).await;
        }
        Ok(hit)
    }.await;
    ASKING.store(false, Ordering::SeqCst);
    save();
    util::emit("vd:web", json!({ "done": all, "all": all, "end": true }));
    r
}
/// ask again about the ones nothing was found for
#[tauri::command]
pub fn vd_web_again() { lib(|l| { for i in l.items.values_mut() { if i.web == "-" { i.web.clear(); } } for s in l.shows.values_mut() { if s.web == "-" { s.web.clear(); } } }); }

/* ---------- pictures ---------- */
/// at most three stills are made at the same time
fn turn<R>(f: impl FnOnce() -> R) -> R {
    static N: (Mutex<u32>, std::sync::Condvar) = (Mutex::new(0), std::sync::Condvar::new());
    { let mut n = N.0.lock().unwrap_or_else(|e| e.into_inner()); while *n >= 3 { n = N.1.wait(n).unwrap_or_else(|e| e.into_inner()); } *n += 1; }
    let r = f();
    { let mut n = N.0.lock().unwrap_or_else(|e| e.into_inner()); *n -= 1; }
    N.1.notify_one();
    r
}
fn tool() -> Option<PathBuf> {
    static F: Mutex<Option<PathBuf>> = Mutex::new(None);
    let mut f = F.lock().ok()?;
    if f.is_none() { *f = videocut::ffmpeg_path(util::APP.get()?).filter(|f| videocut::ffmpeg_ok(f)); }
    f.clone()
}
fn still(i: &Item, at: f64, w: u32, to: &Path) -> bool {
    let Some(ff) = tool() else { return false };
    let vf = format!("{}scale='min({w},iw)':-2", if i.hdr { "zscale=t=linear:npl=100,tonemap=hable,zscale=p=bt709:t=bt709:m=bt709,format=yuv420p," } else { "" });
    let tmp = to.with_extension("part");
    let ok = hidden(&ff).args(["-hide_banner", "-v", "error", "-y", "-ss", &format!("{at:.2}"), "-i"]).arg(&i.path).args(["-map", "0:V:0", "-frames:v", "1", "-vf", &vf, "-q:v", "3", "-f", "mjpeg"]).arg(&tmp).output().is_ok_and(|o| o.status.success()) && std::fs::metadata(&tmp).is_ok_and(|m| m.len() > 500);
    if ok { std::fs::rename(&tmp, to).is_ok() } else { let _ = std::fs::remove_file(&tmp); false }
}
fn small(src: &Path, w: u32, name: &str) -> Option<Vec<u8>> {
    let f = art_dir().join(format!("{name}-{w}.jpg"));
    if mtime(&f) > 0 && mtime(&f) >= mtime(src) { if let Ok(b) = std::fs::read(&f) { return Some(b); } }
    if std::fs::metadata(src).ok()?.len() > 40 << 20 { return None; }
    let m = image::load_from_memory(&std::fs::read(src).ok()?).ok()?;
    let m = if m.width() > w { m.resize(w, 4 * w, image::imageops::FilterType::CatmullRom) } else { m };
    let mut out = vec![];
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 88).encode_image(&m.to_rgb8()).ok()?;
    let _ = std::fs::write(&f, &out);
    Some(out)
}
/// poster/<id of a film or a series> · fan/<id> · shot/<id> (its still)
fn picture(k: &str, id: &str) -> Option<Vec<u8>> {
    let show = lib(|l| l.shows.get(id).cloned());
    let (own, i) = match &show {
        Some(s) => (if k == "fan" { s.fan.clone() } else { s.poster.clone() }, lib(|l| l.items.values().filter(|i| i.show == id).min_by_key(|i| (i.season == 0, i.season, i.ep)).cloned())?),
        None => { let i = item(id)?; (match k { "fan" => i.fan.clone(), "shot" => i.thumb.clone(), _ => i.poster.clone() }, i) }
    };
    if !own.is_empty() { if let Some(b) = small(Path::new(&own), if k == "fan" { 1600 } else { 480 }, &format!("{k}-{id}")) { return Some(b); } }
    if k == "poster" { return None; }
    let w = if k == "fan" { 1600 } else { 640 };
    let f = art_dir().join(format!("still-{}-{w}.jpg", i.id));
    if !f.is_file() { turn(|| f.is_file() || still(&i, (i.dur * 0.14).clamp(1.0, 900.0).min((i.dur - 1.0).max(0.0)), w, &f)); }
    std::fs::read(&f).ok()
}

/* ---------- what is in a file: sound tracks and subtitles ---------- */
#[derive(Serialize, Debug)]
struct Track { n: usize, lang: String, name: String, codec: String, text: bool, ch: String, on: bool }
fn tracks(s: &str) -> (Vec<Track>, Vec<Track>) {
    static R: Lazy<Regex> = Lazy::new(|| Regex::new(r"^\s*Stream #0:\d+(?:\[0x\w+\])?(?:\((\w+)\))?: (Audio|Subtitle): (\w+)(.*)$").unwrap());
    let (mut a, mut b): (Vec<Track>, Vec<Track>) = (vec![], vec![]);
    let mut last = 0;                                                     // 1 = the title that follows belongs to the last sound track, 2 = to the last subtitle
    for l in s.lines() {
        if let Some(c) = R.captures(l) {
            let rest = &c[4];
            let v = if &c[2] == "Audio" { last = 1; &mut a } else { last = 2; &mut b };
            let n = v.len();
            let ch = if last == 1 { rest.split(", ").nth(2).unwrap_or("").split('(').next().unwrap_or("").trim().to_string() } else { String::new() };
            v.push(Track { n, lang: c.get(1).map_or("", |m| m.as_str()).replace("und", ""), name: if rest.contains("(forced)") { "Forced".into() } else { String::new() }, codec: c[3].into(), text: matches!(&c[3], "subrip" | "srt" | "ass" | "ssa" | "mov_text" | "webvtt" | "text"), ch, on: rest.contains("(default)") });
        } else if l.trim_start().starts_with("Stream #") { last = 0; }
        else if let Some((k, v)) = l.split_once(':') { if k.trim().eq_ignore_ascii_case("title") && last > 0 { if let Some(t) = if last == 1 { a.last_mut() } else { b.last_mut() } { t.name = v.trim().chars().take(60).collect(); } } }
    }
    (a, b)
}
/// subtitle files beside the film: "Film.srt", "Film.en.srt", and everything in a "Subs" folder
fn beside(p: &Path) -> Vec<PathBuf> {
    let (Some(d), Some(stem)) = (p.parent(), p.file_stem().map(|s| s.to_string_lossy().to_lowercase())) else { return vec![] };
    let list = |d: PathBuf, all: bool| std::fs::read_dir(d).map(|r| r.flatten().map(|e| e.path()).filter(|f| SUBS.contains(&ext(f).as_str()) && (all || f.file_stem().is_some_and(|s| { let s = s.to_string_lossy().to_lowercase(); s == stem || s.starts_with(&format!("{stem}.")) || s.starts_with(&format!("{stem}_")) }))).collect::<Vec<_>>()).unwrap_or_default();
    let mut v = list(d.to_path_buf(), false);
    for s in ["Subs", "Subtitles"] { v.extend(list(d.join(s), false)); let own = d.join(s).join(p.file_stem().unwrap()); if own.is_dir() { v.extend(list(own, true)); } }
    if EXTS.iter().filter(|_| d.join("Subs").is_dir()).count() > 0 && v.is_empty() { v = list(d.join("Subs"), true); }
    v.sort(); v.dedup(); v.truncate(40);
    v
}
#[tauri::command]
pub async fn vd_info(id: String) -> Result<Value, String> {
    let i = item(&id).ok_or("It is not in the library any more")?;
    tauri::async_runtime::spawn_blocking(move || {
        let p = PathBuf::from(&i.path);
        if !p.is_file() { return Err("That file is not there any more. Is its drive plugged in?".to_string()); }
        let ff = tool().ok_or("The book’s ffmpeg is missing")?;
        let o = hidden(&ff).args(["-hide_banner", "-i"]).arg(&p).output().map_err(|e| e.to_string())?;
        let (a, s) = tracks(&String::from_utf8_lossy(&o.stderr));
        Ok(json!({ "audio": a, "subs": s, "files": beside(&p).iter().map(|f| f.file_name().unwrap_or_default().to_string_lossy().to_string()).collect::<Vec<_>>(), "dur": i.dur, "v": i.v, "pix": i.pix, "a": i.a, "h": i.h, "hdr": i.hdr, "ext": ext(&p) }))
    }).await.map_err(|e| e.to_string())?
}
/// subtitles as WebVTT or SRT text. which: "t<number>" in the film, "f<number>" a file beside it, "pick" = choose one
#[tauri::command]
pub async fn vd_subs(app: AppHandle, id: String, which: String) -> Result<Value, String> {
    let i = item(&id).ok_or("It is not in the library any more")?;
    let p = PathBuf::from(&i.path);
    let picked = if which == "pick" {
        let _g = util::single("dialog")?;
        let d = app.dialog().file().set_title("Choose the subtitles").add_filter("Subtitles", SUBS);
        let d = match p.parent() { Some(v) => d.set_directory(v), None => d };
        match tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) { Some(f) if SUBS.contains(&ext(&f).as_str()) => Some(f), Some(_) => return Err("Choose a subtitle file (srt, vtt, ass)".into()), None => return Ok(Value::Null) }
    } else { None };
    tauri::async_runtime::spawn_blocking(move || {
        let n: usize = which.get(1..).and_then(|n| n.parse().ok()).unwrap_or(0);
        let ff = tool().ok_or("The book’s ffmpeg is missing")?;
        if which.starts_with('t') {
            let f = art_dir().join(format!("subs-{}-{n}-{}.vtt", i.id, mtime(&p)));
            if !f.is_file() {
                let tmp = f.with_extension("part");
                let o = hidden(&ff).args(["-hide_banner", "-v", "error", "-y", "-i"]).arg(&p).args(["-map", &format!("0:s:{n}"), "-f", "webvtt"]).arg(&tmp).output().map_err(|e| e.to_string())?;
                if !o.status.success() { let _ = std::fs::remove_file(&tmp); return Err("Those subtitles can’t be read".to_string()); }
                std::fs::rename(&tmp, &f).map_err(|e| e.to_string())?;
            }
            return Ok(json!({ "text": std::fs::read_to_string(&f).map_err(|e| e.to_string())? }));
        }
        let f = match picked { Some(f) => f, None => beside(&p).into_iter().nth(n).ok_or("That file is not there any more")? };
        if std::fs::metadata(&f).map(|m| m.len()).unwrap_or(0) > 8_000_000 { return Err("That file is too big for subtitles".into()); }
        let name = f.file_name().unwrap_or_default().to_string_lossy().to_string();
        let text = if matches!(ext(&f).as_str(), "ass" | "ssa") { String::from_utf8_lossy(&hidden(&ff).args(["-hide_banner", "-v", "error", "-i"]).arg(&f).args(["-f", "webvtt", "-"]).output().map_err(|e| e.to_string())?.stdout).to_string() } else { text_of(&std::fs::read(&f).map_err(|e| e.to_string())?) };
        Ok(json!({ "text": text, "name": name }))
    }).await.map_err(|e| e.to_string())?
}

/* ---------- the stream out of ffmpeg ---------- */
type Live = (u32, std::process::Child, Arc<Mutex<std::process::ChildStdout>>);
/// one for each open book (the window's name)
static LIVE: Lazy<Mutex<HashMap<String, Live>>> = Lazy::new(Default::default);
pub fn shut(book: &str) { let x = LIVE.lock().ok().and_then(|mut l| l.remove(book)); if let Some((_, mut c, _)) = x { let _ = c.kill(); let _ = c.wait(); } }
/// how the picture is made when it can't be passed on as it is
fn encoder(ff: &Path) -> &'static [&'static str] {
    static E: once_cell::sync::OnceCell<&'static [&'static str]> = once_cell::sync::OnceCell::new();
    E.get_or_init(|| {
        for (n, a) in [("h264_nvenc", &["-c:v", "h264_nvenc", "-preset", "p4", "-rc", "vbr", "-cq", "22", "-b:v", "0", "-bf", "0"] as &[&str]), ("h264_amf", &["-c:v", "h264_amf", "-quality", "balanced", "-rc", "cqp", "-qp_i", "21", "-qp_p", "22"])] {
            if hidden(ff).args(["-hide_banner", "-v", "error", "-f", "lavfi", "-i", "color=s=256x144:d=0.1", "-c:v", n, "-f", "null", "-"]).output().is_ok_and(|o| o.status.success()) { return a; }
        }
        &["-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-bf", "0"]
    })
}
/// starts at `at` seconds with this sound track. can = the picture formats the player takes as they are. Answers the stream's number
#[tauri::command]
pub async fn vd_open(window: tauri::Window, id: String, at: f64, audio: usize, can: Vec<String>) -> Result<Value, String> {
    let i = item(&id).ok_or("It is not in the library any more")?;
    tauri::async_runtime::spawn_blocking(move || {
        static N: AtomicU64 = AtomicU64::new(1);
        let book = window.label().to_string();
        shut(&book);
        let ff = tool().ok_or("The book’s ffmpeg is missing, so it can’t play this kind of file")?;
        let eight = matches!(i.pix.as_str(), "yuv420p" | "yuvj420p" | "");
        let kind = match i.v.as_str() { "h264" if eight => "h264", "hevc" if eight => "hevc", "hevc" if i.pix.starts_with("yuv420p10") => "hevc10", "av1" => "av1", "vp9" if eight => "vp9", _ => "" };
        let copy = !kind.is_empty() && can.iter().any(|c| c == kind);
        let at = if at.is_finite() { at.clamp(0.0, (i.dur - 1.0).max(0.0)) } else { 0.0 };
        let mut a: Vec<String> = ["-hide_banner", "-v", "error", "-nostdin"].map(String::from).into();
        if !copy { a.extend(["-hwaccel", "auto"].map(String::from)); }
        a.extend(["-ss".into(), format!("{at:.3}"), "-i".into(), i.path.clone()]);
        a.extend(["-copyts", "-start_at_zero", "-map", "0:V:0", "-map", &format!("0:a:{audio}?"), "-sn", "-dn"].map(String::from));
        if copy { a.extend(["-c:v", "copy"].map(String::from)); if kind.starts_with("hevc") { a.extend(["-tag:v", "hvc1"].map(String::from)); } } else {
            let tone = if i.hdr { "zscale=t=linear:npl=100,tonemap=hable,zscale=p=bt709:t=bt709:m=bt709," } else { "" };
            a.extend(["-vf".into(), format!("scale='min(1920,iw)':-2:flags=bicubic,{tone}format=yuv420p")]);
            a.extend(encoder(&ff).iter().map(|s| s.to_string()));
            a.extend(["-g", "48"].map(String::from));
        }
        a.extend(["-c:a", "aac", "-b:a", "224k", "-ac", "2", "-af", "aresample=async=1000", "-max_muxing_queue_size", "4096", "-f", "mp4", "-movflags", "+frag_keyframe+empty_moov+default_base_moof+frag_discont+delay_moov", "-frag_duration", "1000000", "pipe:1"].map(String::from));
        let mut c = hidden(&ff).args(&a).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::null()).spawn().map_err(|e| e.to_string())?;
        let out = c.stdout.take().ok_or("No stream")?;
        let n = N.fetch_add(1, Ordering::SeqCst) as u32;
        if let Ok(mut l) = LIVE.lock() { l.insert(book, (n, c, Arc::new(Mutex::new(out)))); }
        Ok(json!({ "n": n, "copy": copy, "at": at }))
    }).await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub fn vd_shut(window: tauri::Window) { shut(window.label()); }
/// the next piece; nothing more = the end
fn piece(n: u32) -> Option<Vec<u8>> {
    let out = LIVE.lock().ok()?.values().find(|l| l.0 == n).map(|l| l.2.clone())?;
    let mut o = out.lock().ok()?;
    let mut b = vec![0u8; 1 << 20];
    let mut k = 0;
    while k < b.len() { match o.read(&mut b[k..]) { Ok(0) | Err(_) => break, Ok(r) => k += r } if k > 256 << 10 { break; } }
    b.truncate(k);
    Some(b)
}
/// file/<id> (with seeking) · stream/<number> · poster, fan, shot/<id> · frame/<id>/<second> (the small picture over the time bar)
pub fn serve(label: &str, path: &str, range: Option<&str>) -> tauri::http::Response<Vec<u8>> {
    use tauri::http::Response;
    let none = || Response::builder().status(404).header("Access-Control-Allow-Origin", "*").body(vec![]).unwrap();
    if !crate::shell::is_book(label) { return none(); }
    let mut it = path.trim_start_matches('/').split('/');
    let (Some(k), Some(id)) = (it.next(), it.next()) else { return none() };
    let img = |b: Option<Vec<u8>>| match b { Some(b) => Response::builder().header("Content-Type", "image/jpeg").header("Cache-Control", "max-age=600").body(b).unwrap(), None => none() };
    match k {
        "poster" | "fan" | "shot" => img(picture(k, id)),
        "frame" => {
            let (Some(i), Some(s)) = (item(id), it.next().and_then(|s| s.parse::<f64>().ok())) else { return none() };
            let f = std::env::temp_dir().join(format!("twb-frame-{}.jpg", std::process::id()));
            static ONE: Mutex<()> = Mutex::new(());
            let _g = ONE.lock();
            img(still(&i, s.clamp(0.0, i.dur), 240, &f).then(|| std::fs::read(&f).ok()).flatten())
        }
        "stream" => match id.parse().ok().and_then(piece) { Some(b) => Response::builder().header("Content-Type", "application/octet-stream").header("Cache-Control", "no-store").header("Access-Control-Allow-Origin", "*").body(b).unwrap(), None => none() },
        "file" => {
            let Some(i) = item(id) else { return none() };
            let f = PathBuf::from(&i.path);
            let Ok(m) = std::fs::metadata(&f) else { return none() };
            videocut::part(&f, m.len(), match ext(&f).as_str() { "webm" => "video/webm", "mov" => "video/quicktime", "mkv" => "video/x-matroska", _ => "video/mp4" }, range)
        }
        _ => none(),
    }
}
pub fn shutdown() { for b in LIVE.lock().map(|l| l.keys().cloned().collect::<Vec<_>>()).unwrap_or_default() { shut(&b); } }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn seen_follows_a_moved_film() {
        let mut l = Lib::default();
        let it = |id: &str, p: &str, size| Item { id: id.into(), path: p.into(), size, ..Default::default() };
        l.items.insert("new".into(), it("new", "F:\\Films\\Blue.mkv", 9));
        l.items.insert("other".into(), it("other", "F:\\Films\\Blue.mkv", 8));
        l.seen.insert("old".into(), Seen { pos: 0.0, dur: 5.0, at: 1, done: true, f: "blue.mkv|9".into() });
        follow(&mut l);
        assert!(l.seen["new"].done && !l.seen.contains_key("other"));
    }
    #[test]
    fn names_of_files() {
        let f = |p: &str| parse(Path::new(p));
        let film = |t: &str, y| Name { title: t.into(), year: y, ..Default::default() };
        let ep = |show: &str, s, e, t: &str| Name { title: t.into(), year: 0, show: show.into(), season: s, ep: e };
        assert_eq!(f(r"D:\Films\The.Long.Night.2012.1080p.BluRay.x264-GRP.mkv"), film("The Long Night", 2012));
        assert_eq!(f(r"D:\Films\Blue Harbour (1998)\movie.mkv"), film("Blue Harbour", 1998));
        assert_eq!(f(r"D:\Films\2001 A Space Trip (1968).mp4"), film("2001 A Space Trip", 1968));
        assert_eq!(f(r"D:\TV\Night.Ferry.S02E05.The.Storm.720p.WEB-DL.mkv"), ep("Night Ferry", 2, 5, "The Storm"));
        assert_eq!(f(r"D:\TV\Night Ferry\Season 1\03 - Low Tide.mkv"), ep("Night Ferry", 1, 3, "Low Tide"));
        assert_eq!(f(r"D:\TV\Night Ferry\Season 1\S01E04.avi"), ep("Night Ferry", 1, 4, ""));
        assert_eq!(f(r"D:\TV\Old Show 1x07 Lost.avi"), ep("Old Show", 1, 7, "Lost"));
        assert_eq!(f(r"D:\TV\Night Ferry (2019)\Season 2\Night Ferry (2019) - s02e01 - Home.mkv"), Name { title: "Home".into(), year: 2019, show: "Night Ferry".into(), season: 2, ep: 1 });
        assert_eq!(f(r"C:\Users\x\Videos\holiday in the sun.mp4"), film("holiday in the sun", 0));
        assert!(same("Blue Harbour", "blue harbour!") && !same("Up", "Uptown") && !same("", ""));
    }
    #[test]
    fn folders_and_sets() {
        assert!(inside(r"D:\Films\A", r"d:\films") && inside(r"D:\Films", r"D:\Films\") && !inside(r"D:\Films2", r"D:\Films") && inside(r"D:\x", r"D:\"));
        assert_eq!(set_folder(Path::new(r"D:\Films\Blue Harbour Trilogy\Blue Harbour 2 (1999).mkv")), "Blue Harbour Trilogy");
        assert_eq!(set_folder(Path::new(r"D:\Films\Blue Harbour Collection\Blue Harbour (1998)\x.mkv")), "Blue Harbour Collection");
        assert_eq!(set_folder(Path::new(r"D:\Collection\Blue Harbour (1998).mkv")), "");
    }
    #[test]
    fn what_is_in_a_file() {
        let t = "  Stream #0:0(eng): Video: h264 (High), yuv420p(tv, bt709), 1920x1080, 24 fps\n  Stream #0:1(eng): Audio: ac3, 48000 Hz, 5.1(side), fltp, 448 kb/s (default)\n    Metadata:\n      title           : Surround\n  Stream #0:2[0x3](nor): Audio: aac (LC), 48000 Hz, stereo, fltp\n  Stream #0:3(eng): Subtitle: subrip (srt) (forced)\n  Stream #0:4(dan): Subtitle: hdmv_pgs_subtitle\n    Metadata:\n      title           : Danish\n";
        let (a, s) = tracks(t);
        assert_eq!((a.len(), a[0].name.as_str(), a[0].ch.as_str(), a[0].on, a[1].lang.as_str(), a[1].ch.as_str()), (2, "Surround", "5.1", true, "nor", "stereo"));
        assert_eq!((s.len(), s[0].name.as_str(), s[0].text, s[1].text, s[1].name.as_str(), s[1].n), (2, "Forced", true, false, "Danish", 1));
    }
    #[test]
    fn only_the_book_gets_files() {
        assert_eq!(serve("twb-site-x", "/file/abc", None).status(), 404);
        assert_eq!(serve("main", "/file/..%2f..%2fwindows", None).status(), 404);
        assert_eq!(serve("main", "/stream/7", None).status(), 404);
    }
}
