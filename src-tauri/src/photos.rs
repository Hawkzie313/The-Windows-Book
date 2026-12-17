//! My files › Sort my photos: pictures and videos in folders by year, and in each year by trip, people, camera, screenshots and so on.
//! 1. `photos_scan` only reads: when and where each picture was taken (the camera writes it in the file), and makes a plan.
//! 2. You look at the plan, rename or leave out what you want, and start it.
//! 3. `photos_go` moves the files on the same drive (never copies, never deletes, never writes over anything) and keeps a list,
//!    so `photos_undo` can put every file back where it was.
//! Files that are only in the cloud are sorted by their name and date, so nothing has to be downloaded.

use crate::util;
use chrono::{Datelike, Local, NaiveDate, NaiveDateTime, TimeZone};
use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{json, Value};
use std::{collections::{BTreeMap, HashMap, HashSet}, io::{Read, Seek, SeekFrom}, os::windows::fs::MetadataExt, path::{Path, PathBuf}, sync::{atomic::{AtomicBool, AtomicUsize, Ordering::Relaxed}, Mutex}};

const PIC: &[&str] = &["jpg", "jpeg", "jpe", "heic", "heif", "png", "webp", "gif", "bmp", "tif", "tiff", "dng", "cr2", "cr3", "nef", "arw", "orf", "rw2", "raf"];
const VID: &[&str] = &["mp4", "mov", "m4v", "3gp", "avi", "mts", "m2ts", "mkv", "wmv", "mpg", "mpeg", "webm"];
const CLOUD: u32 = 0x400000 | 0x40000 | 0x1000;   // recall on data access / on open, offline: only in the cloud
static STOP: AtomicBool = AtomicBool::new(false);
static PLAN: Lazy<Mutex<Option<Plan>>> = Lazy::new(|| Mutex::new(None));
struct Plan { dest: PathBuf, groups: Vec<Group>, files: Vec<(PathBuf, usize)> }
#[derive(Clone)]
struct Group { year: i32, name: String, kind: &'static str, bytes: u64, n: usize, from: String, to: String, some: Vec<String> }

#[derive(Default, Clone)]
struct Info { date: Option<NaiveDateTime>, gps: Option<(f64, f64)>, camera: String, sure: bool }
struct Pic { path: PathBuf, size: u64, vid: bool, cloud: bool, i: Info, own: Option<String>, cat: &'static str }

fn ext(p: &Path) -> String { p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default() }
fn file_name(p: &Path) -> String { p.file_name().map(|e| e.to_string_lossy().to_string()).unwrap_or_default() }

/* ---------- what the camera wrote in the file ---------- */
/// the date, place and camera from the EXIF part of a picture (JPEG, HEIC, WebP, TIFF and most raw files)
fn exif(b: &[u8]) -> Option<Info> {
    let at = if b.starts_with(b"II*\0") || b.starts_with(b"MM\0*") { 0 } else { b.windows(10).position(|w| w.starts_with(b"Exif\0\0") && (w[6..] == *b"II*\0" || w[6..] == *b"MM\0*"))? + 6 };
    let t = &b[at..];
    let le = t[0] == b'I';
    let u16a = |o: usize| t.get(o..o + 2).map(|x| if le { u16::from_le_bytes([x[0], x[1]]) } else { u16::from_be_bytes([x[0], x[1]]) } as usize);
    let u32a = |o: usize| t.get(o..o + 4).map(|x| if le { u32::from_le_bytes([x[0], x[1], x[2], x[3]]) } else { u32::from_be_bytes([x[0], x[1], x[2], x[3]]) } as usize);
    let find = |dir: usize, tag: usize| -> Option<usize> { let n = u16a(dir)?.min(400); (0..n).map(|i| dir + 2 + i * 12).find(|o| u16a(*o) == Some(tag)) };
    let text = |dir: usize, tag: usize| -> Option<String> {
        let e = find(dir, tag)?; let n = u32a(e + 4)?.min(200); let o = if n <= 4 { e + 8 } else { u32a(e + 8)? };
        Some(String::from_utf8_lossy(t.get(o..o + n)?).trim_matches(|c: char| c == '\0' || c.is_whitespace()).to_string()).filter(|s| !s.is_empty())
    };
    let root = u32a(4)?;
    let when = |s: String| NaiveDateTime::parse_from_str(s.get(..19)?, "%Y:%m:%d %H:%M:%S").ok().filter(|d| ok_date(d.date()));
    let sub = find(root, 0x8769).and_then(|e| u32a(e + 8));
    let date = sub.and_then(|s| text(s, 0x9003).and_then(when).or_else(|| text(s, 0x9004).and_then(when))).or_else(|| text(root, 0x0132).and_then(when));
    let gps = find(root, 0x8825).and_then(|e| u32a(e + 8)).and_then(|g| {
        let deg = |tag: usize| -> Option<f64> { let o = u32a(find(g, tag)? + 8)?; let r = |i: usize| -> Option<f64> { let d = u32a(o + i * 8 + 4)? as f64; if d == 0.0 { return Some(0.0); } Some(u32a(o + i * 8)? as f64 / d) }; Some(r(0)? + r(1)? / 60.0 + r(2)? / 3600.0) };
        let (la, lo) = (deg(2)?, deg(4)?);
        let (s, w) = (text(g, 1)?.starts_with('S'), text(g, 3)?.starts_with('W'));
        Some((if s { -la } else { la }, if w { -lo } else { lo })).filter(|(a, b)| a.abs() <= 90.0 && b.abs() <= 180.0 && (a.abs() > 1.5 || b.abs() > 1.5))
    });
    let camera = [text(root, 0x010F), text(root, 0x0110)].into_iter().flatten().collect::<Vec<_>>().join(" ");
    Some(Info { sure: date.is_some(), date, gps, camera })
}
/// when and where a phone or camera video was taken (the moov part of an MP4 or MOV)
fn movie(f: &mut std::fs::File) -> Option<Info> {
    let len = f.metadata().ok()?.len();
    let (mut at, mut h) = (0u64, [0u8; 16]);
    for _ in 0..60 {
        if at + 16 > len { return None; }
        f.seek(SeekFrom::Start(at)).ok()?; f.read_exact(&mut h).ok()?;
        let mut n = u32::from_be_bytes([h[0], h[1], h[2], h[3]]) as u64;
        if n == 1 { n = u64::from_be_bytes(h[8..16].try_into().ok()?); }
        if &h[4..8] == b"moov" {
            let mut b = vec![]; f.seek(SeekFrom::Start(at)).ok()?; f.take(n.min(6 << 20)).read_to_end(&mut b).ok()?;
            let m = b.windows(4).position(|w| w == b"mvhd")? + 4;
            let secs = if *b.get(m)? == 1 { u64::from_be_bytes(b.get(m + 4..m + 12)?.try_into().ok()?) } else { u32::from_be_bytes(b.get(m + 4..m + 8)?.try_into().ok()?) as u64 };
            let date = Local.timestamp_opt(secs as i64 - 2_082_844_800, 0).single().map(|d| d.naive_local()).filter(|d| ok_date(d.date()));
            static RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"^([+-]\d{1,2}\.\d+)([+-]\d{1,3}\.\d+)").unwrap());
            let gps = b.windows(4).position(|w| w == b"\xa9xyz").and_then(|p| { let s = String::from_utf8_lossy(b.get(p + 8..(p + 40).min(b.len()))?).to_string(); let c = RE.captures(&s)?; Some((c[1].parse::<f64>().ok()?, c[2].parse::<f64>().ok()?)) }).filter(|(a, b)| a.abs() > 1.5 || b.abs() > 1.5);
            return Some(Info { sure: date.is_some(), date, gps, camera: String::new() });
        }
        if n < 8 { return None; }
        at += n;
    }
    None
}
fn ok_date(d: NaiveDate) -> bool { d.year() >= 1995 && d <= Local::now().date_naive() + chrono::Duration::days(1) }
/// 20240615_142233, IMG-20240615-WA0001, 2024-06-15 14.22.33, Screenshot_2024-06-15 …
fn date_in_name(n: &str) -> Option<NaiveDateTime> {
    static RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?:^|\D)((?:19|20)\d\d)[-_. ]?([01]\d)[-_. ]?([0-3]\d)(?:[-_. T]*(?:at |kl\.? ?)?([0-2]\d)[-_.:h ]?([0-5]\d)[-_.:m ]?([0-5]\d))?(?:\D|\d{1,3}(?:\D|$)|$)").unwrap());
    let c = RE.captures(n)?;
    let g = |i: usize| c.get(i).and_then(|x| x.as_str().parse::<u32>().ok());
    let d = NaiveDate::from_ymd_opt(g(1)? as i32, g(2)?, g(3)?).filter(|d| ok_date(*d))?;
    d.and_hms_opt(g(4).unwrap_or(12), g(5).unwrap_or(0), g(6).unwrap_or(0)).or_else(|| d.and_hms_opt(12, 0, 0))
}
fn read_info(p: &Path, m: &std::fs::Metadata, vid: bool, cloud: bool) -> Info {
    let mut i = Info::default();
    if !cloud {
        if let Ok(mut f) = std::fs::File::open(p) {
            if vid { if matches!(ext(p).as_str(), "mp4" | "mov" | "m4v" | "3gp") { i = movie(&mut f).unwrap_or_default(); } }
            else { let mut b = vec![]; let _ = f.take(384 << 10).read_to_end(&mut b); i = exif(&b).unwrap_or_default(); }
        }
    }
    if i.date.is_none() { if let Some(d) = date_in_name(&file_name(p)) { i.date = Some(d); i.sure = true; } }
    if i.date.is_none() {
        // the older of "changed" and "made": copying a file makes the second one new
        let t = [m.modified().ok(), m.created().ok()].into_iter().flatten().min().map(|t| chrono::DateTime::<Local>::from(t).naive_local());
        i.date = t.filter(|d| ok_date(d.date()));
    }
    i
}

/* ---------- which kind of picture ---------- */
/// folder names that say nothing about what is in them
fn plain_folder(n: &str) -> bool {
    static RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(\d{3}\w{5}|dcim|camera( roll)?|kamera(bilder|rull)?|kamera|photos?|pictures?|bilder|bilde|images?|img|videos?|video|movies?|film(er)?|downloads?|nedlast\w*|facebook|messenger|whatsapp.*|instagram|snapchat|telegram|viber|screenshots?\w*|skjermbilde\w*|screen ?recordings?|saved pictures|new folder.*|ny mappe.*|untitled.*|samsung gallery|galleri|gallery|restored|backup|til sortering|to sort|unsorted|usortert|media|sd ?card|camera imports|messages?|documents?|dokumenter|random.*|dualapp|attachments|vedlegg|div( bilder)?|twitter|faceapp|toonme|ar emoji.*|privat|sikkerhetskopi|mobil|phone|iphone|samsung.*|android|onedrive|arkiv(et)?|archive|misc|diverse|annet|other|sort(ed|ert)?|\d{1,2}( [a-zæøå]+)?|(19|20)\d\d([-_. ]*(19|20)?\d\d){0,2}( ?(ph|pics?|photos?|bilder|foto))?|camera|people|videos?|scans.*|from chats|other pictures|exact copies|[0-9a-f]{8,}.*)$").unwrap());
    let n = n.trim(); n.len() < 3 || RE.is_match(n)
}
fn category(p: &Path, i: &Info, vid: bool) -> &'static str {
    static SHOT: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)screen ?-?_?shot|skjermbilde|skærmbillede|screen ?record|snip(ping)?|^capture").unwrap());
    static CHAT: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)-WA\d{3,}|^received_|^snapchat-|^FB_IMG|^messenger|^signal-|^telegram|^viber|^IMG_\d{8}_\d{6}_\d{3}\.|whatsapp|^\d{9,}_\d+_\d+_[no]\.").unwrap());
    static SCAN: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\bscan|^doc(ument)?[-_ ]?\d|office lens|camscanner|adobe scan|kvittering|receipt|faktura").unwrap());
    static CAM: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(IMG|DSC|DSCN|DSCF|P\d|PXL|MVI|VID|GOPR|GH|GX|DJI|PANO|MOV)[-_]?\d{3,}|^(19|20)\d{6}[-_]\d{6}").unwrap());
    let n = file_name(p);
    let folders: String = p.ancestors().skip(1).take(3).map(|x| file_name(x) + "/").collect();
    if SHOT.is_match(&n) || (SHOT.is_match(&folders) && i.camera.is_empty()) { return "shots"; }
    if CHAT.is_match(&n) || (CHAT.is_match(&folders) && i.camera.is_empty()) { return "chats"; }
    if SCAN.is_match(&n) { return "scans"; }
    if vid { return if CAM.is_match(&n) || i.gps.is_some() || folders.to_lowercase().contains("camera") || folders.contains("DCIM") { "camvid" } else { "videos" }; }
    if !i.camera.is_empty() || CAM.is_match(&n) { "camera" } else { "other" }
}

/* ---------- places ---------- */
// the nearest of these names a trip: name, country, latitude, longitude (about 0.1° right is enough)
const PLACES: &str = include_str!("places.txt");
fn places() -> &'static Vec<(&'static str, &'static str, f64, f64)> {
    static P: Lazy<Vec<(&'static str, &'static str, f64, f64)>> = Lazy::new(|| PLACES.lines().filter_map(|l| { let mut x = l.trim().split('|'); Some((x.next()?, x.next()?, x.next()?.parse().ok()?, x.next()?.parse().ok()?)) }).collect());
    &P
}
fn km(a: (f64, f64), b: (f64, f64)) -> f64 {
    let (p1, p2) = (a.0.to_radians(), b.0.to_radians());
    let h = ((p2 - p1) / 2.0).sin().powi(2) + p1.cos() * p2.cos() * ((b.1 - a.1).to_radians() / 2.0).sin().powi(2);
    12742.0 * h.sqrt().min(1.0).asin()
}
fn near(g: (f64, f64)) -> Option<(&'static str, &'static str, f64)> { places().iter().map(|p| (p.0, p.1, km(g, (p.2, p.3)))).min_by(|a, b| a.2.total_cmp(&b.2)).filter(|x| x.2 < 700.0) }

struct Trip { a: NaiveDate, b: NaiveDate, name: String, abroad: bool }
/// days far from home in a row. Home is where most days with a place were in the country you live in, looked at for each half year, so moving house is fine
fn trips(pics: &[Pic], country: &str) -> Vec<Trip> {
    let mut days: BTreeMap<NaiveDate, Vec<(f64, f64)>> = BTreeMap::new();
    for p in pics { if let (Some(d), Some(g), true) = (p.i.date, p.i.gps, p.i.sure) { days.entry(d.date()).or_default().push(g); } }
    let at_home = |g: (f64, f64)| country.is_empty() || near(g).is_some_and(|n| n.1 == country);
    let best = |r: &mut dyn Iterator<Item = (&NaiveDate, &Vec<(f64, f64)>)>| -> Option<(f64, f64)> {
        let mut c: HashMap<(i32, i32), (usize, f64, f64, usize)> = HashMap::new();
        for (_, g) in r {
            let mut seen = HashSet::new();
            for x in g { let k = ((x.0 * 2.0).round() as i32, (x.1 * 2.0).round() as i32); let e = c.entry(k).or_default(); if seen.insert(k) { e.0 += 1; } e.1 += x.0; e.2 += x.1; e.3 += 1; }
        }
        let mut v: Vec<_> = c.into_values().map(|x| (x.0, (x.1 / x.3 as f64, x.2 / x.3 as f64))).filter(|x| at_home(x.1)).collect();
        v.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.0.total_cmp(&b.1.0)));
        v.first().filter(|x| x.0 >= 3).map(|x| x.1)
    };
    let always = best(&mut days.iter());
    let home = |d: NaiveDate| { let w = chrono::Duration::days(200); best(&mut days.range(d - w..=d + w)).or(always) };
    // each away day: how far, and where
    let mut run: Vec<(NaiveDate, (f64, f64), (f64, f64))> = vec![];
    let mut out = vec![];
    let mut close = |run: &mut Vec<(NaiveDate, (f64, f64), (f64, f64))>| {
        if let (Some(a), Some(b)) = (run.first().map(|x| x.0), run.last().map(|x| x.0)) {
            if (b - a).num_days() >= 1 {
                let hc = near(run[0].2).map(|x| x.1).unwrap_or("");
                let (mut country, mut city): (HashMap<&str, usize>, HashMap<&str, usize>) = Default::default();
                for x in run.iter() { if let Some(n) = near(x.1) { *country.entry(n.1).or_default() += 1; if n.2 < 120.0 { *city.entry(n.0).or_default() += 1; } } }
                let mut cs: Vec<(&str, usize)> = country.into_iter().filter(|x| x.0 != hc).collect(); cs.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));
                let name = if !cs.is_empty() { cs.iter().take(3).map(|x| x.0).collect::<Vec<_>>().join(", ") }
                    else { city.into_iter().max_by_key(|x| x.1).map(|x| x.0.to_string()).unwrap_or_else(|| "Away".into()) };
                out.push(Trip { a, b, name, abroad: !cs.is_empty() });
            }
        }
        run.clear();
    };
    for (d, g) in &days {
        let Some(h) = home(*d) else { continue };
        let far = g.iter().copied().max_by(|a, b| km(*a, h).total_cmp(&km(*b, h))).unwrap_or(h);
        let away = km(far, h) > 100.0;
        // a few days without a place don't end a trip; abroad in the same country a longer pause doesn't either
        let abroad = |g| near(g).map(|n| n.1).filter(|c| near(h).map(|n| n.1) != Some(c));
        if run.last().is_some_and(|l| !away || (*d - l.0).num_days() > if abroad(far).is_some() && abroad(far) == abroad(l.1) { 14 } else { 4 }) { close(&mut run); }
        if away { run.push((*d, far, h)); }
    }
    close(&mut run);
    // a single day with a wrong place in the middle doesn't make two trips of one
    let mut v: Vec<Trip> = vec![];
    for t in out { match v.last_mut() { Some(l) if t.abroad && l.name == t.name && (t.a - l.b).num_days() <= 14 => l.b = t.b, _ => v.push(t) } }
    v
}
const MON: [&str; 12] = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH: [&str; 12] = ["01 January", "02 February", "03 March", "04 April", "05 May", "06 June", "07 July", "08 August", "09 September", "10 October", "11 November", "12 December"];
fn span(a: NaiveDate, b: NaiveDate) -> String {
    let f = |d: NaiveDate| format!("{} {}", d.day(), MON[d.month0() as usize]);
    if a.year() != b.year() { format!("{} {} – {} {}", f(a), a.year(), f(b), b.year()) } else if a == b { f(a) } else if a.month() == b.month() && a.year() == b.year() { format!("{}–{} {}", a.day(), b.day(), MON[a.month0() as usize]) } else { format!("{} – {}", f(a), f(b)) }
}

/* ---------- people: does the picture show anyone's face? (Windows' own face finder) ---------- */
fn has_face(p: &Path) -> Option<bool> { faces(p).ok().map(|n| n > 0) }
fn faces(p: &Path) -> Result<u32, String> {
    use windows::{Graphics::Imaging::*, Media::FaceAnalysis::FaceDetector, Storage::Streams::{DataWriter, InMemoryRandomAccessStream}};
    let e = |w: &'static str| move |x: windows::core::Error| format!("{w}: {x}");
    thread_local!(static DET: Result<FaceDetector, String> = { unsafe { let _ = windows::Win32::System::Com::CoInitializeEx(None, windows::Win32::System::Com::COINIT_MULTITHREADED); } FaceDetector::CreateAsync().and_then(|x| x.join()).map_err(|x| format!("finder: {x}")) });
    let b = std::fs::read(p).map_err(|x| x.to_string())?;
    if b.len() > 60 << 20 { return Err("too big".into()); }
    DET.with(|f| {
        let f = f.as_ref().map_err(|x| x.clone())?;
        let st = InMemoryRandomAccessStream::new().map_err(e("stream"))?;
        let w = DataWriter::CreateDataWriter(&st).map_err(e("writer"))?;
        w.WriteBytes(&b).map_err(e("write"))?; w.StoreAsync().and_then(|x| x.join()).map_err(e("store"))?; w.DetachStream().map_err(e("detach"))?; st.Seek(0).map_err(e("seek"))?;
        let d = BitmapDecoder::CreateAsync(&st).and_then(|x| x.join()).map_err(e("open"))?;
        let (pw, ph) = (d.PixelWidth().map_err(e("size"))?, d.PixelHeight().map_err(e("size"))?);
        let k = (1200.0 / pw.max(ph).max(1) as f64).min(1.0);
        let t = BitmapTransform::new().map_err(e("transform"))?;
        t.SetScaledWidth(((pw as f64 * k) as u32).max(1)).map_err(e("transform"))?; t.SetScaledHeight(((ph as f64 * k) as u32).max(1)).map_err(e("transform"))?;
        // decoded in colour first: not every picture type can be read straight to grey
        let s = d.GetSoftwareBitmapTransformedAsync(BitmapPixelFormat::Bgra8, BitmapAlphaMode::Ignore, &t, ExifOrientationMode::RespectExifOrientation, ColorManagementMode::DoNotColorManage).and_then(|x| x.join()).map_err(e("decode"))?;
        let s = SoftwareBitmap::Convert(&s, BitmapPixelFormat::Gray8).map_err(e("grey"))?;
        f.DetectFacesAsync(&s).and_then(|x| x.join()).and_then(|x| x.Size()).map_err(e("look"))
    })
}

/* ---------- the plan ---------- */
fn walk(dir: &Path, skip: &dyn Fn(&Path) -> bool, out: &mut Vec<(PathBuf, std::fs::Metadata)>) {
    let mut st = vec![dir.to_path_buf()];
    while let Some(d) = st.pop() {
        if STOP.load(Relaxed) { return; }
        for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
            let Ok(m) = e.metadata() else { continue };
            if m.file_attributes() & (2 | 4) != 0 { continue; }          // hidden and system files stay where they are
            let p = e.path();
            if m.is_dir() { if !file_name(&p).starts_with('.') && !skip(&p) { st.push(p); } }
            else if m.len() > 0 { let x = ext(&p); if PIC.contains(&x.as_str()) || VID.contains(&x.as_str()) { out.push((p, m)); } }
        }
    }
}
/// <dest>\2024\… is already sorted
fn sorted_already(p: &Path, dest: &Path) -> bool { p.strip_prefix(dest).ok().and_then(|r| r.components().next()).is_some_and(|c| { let t = c.as_os_str().to_string_lossy(); t.len() == 4 && t.bytes().all(|b| b.is_ascii_digit()) }) }
fn progress(step: &str, done: usize, all: usize) { util::emit("photos:progress", json!({ "step": step, "done": done, "all": all })); }
/// do one thing for every file on a few threads, telling how far it is
fn each<T: Send + Sync, R: Send>(v: &[T], threads: usize, step: &str, f: impl Fn(&T) -> R + Sync) -> Vec<Option<R>> {
    let (next, done) = (AtomicUsize::new(0), AtomicUsize::new(0));
    let out: Mutex<Vec<Option<R>>> = Mutex::new((0..v.len()).map(|_| None).collect());
    std::thread::scope(|s| { for _ in 0..threads { s.spawn(|| loop {
        let i = next.fetch_add(1, Relaxed);
        if i >= v.len() || STOP.load(Relaxed) { break; }
        let r = f(&v[i]);
        if let Ok(mut o) = out.lock() { o[i] = Some(r); }
        let n = done.fetch_add(1, Relaxed) + 1;
        if n % 100 == 0 || n == v.len() { progress(step, n, v.len()); }
    }); } });
    out.into_inner().unwrap_or_default()
}
fn same_files(pics: &[Pic]) -> HashSet<usize> {
    let mut by: HashMap<u64, Vec<usize>> = HashMap::new();
    for (i, p) in pics.iter().enumerate() { if !p.cloud { by.entry(p.size).or_default().push(i); } }
    let look: Vec<usize> = by.into_values().filter(|v| v.len() > 1).flatten().collect();
    let h = each(&look, 4, "Looking for exact copies", |i| {
        use sha2::Digest;
        let mut f = std::fs::File::open(&pics[*i].path).ok()?; let mut s = sha2::Sha256::new(); let mut b = vec![0u8; 1 << 20];
        loop { let n = f.read(&mut b).ok()?; if n == 0 { break; } s.update(&b[..n]); if STOP.load(Relaxed) { return None; } }
        Some(s.finalize().to_vec())
    });
    let mut first: HashMap<Vec<u8>, usize> = HashMap::new(); let mut out = HashSet::new();
    let mut v: Vec<(usize, Vec<u8>)> = look.into_iter().zip(h).filter_map(|(i, h)| Some((i, h??))).collect();
    // the one with the shortest path (no "copy (2)" in a deep folder) is the one that stays
    v.sort_by_key(|(i, _)| (pics[*i].path.as_os_str().len(), *i));
    for (i, h) in v { if first.contains_key(&h) { out.insert(i); } else { first.insert(h, i); } }
    out
}
fn clean(n: &str) -> String {
    let t: String = n.chars().map(|c| if "<>:\"/\\|?*".contains(c) || c.is_control() { ' ' } else { c }).collect();
    t.split_whitespace().collect::<Vec<_>>().join(" ").trim_end_matches('.').chars().take(80).collect::<String>().trim().to_string()
}
fn same_drive(a: &Path, b: &Path) -> bool { a.components().next().map(|x| x.as_os_str().to_ascii_lowercase()) == b.components().next().map(|x| x.as_os_str().to_ascii_lowercase()) }

fn make(folders: Vec<PathBuf>, dest: PathBuf, faces: bool, country: &str) -> Result<Value, String> {
    for f in &folders { if !f.is_dir() { return Err(format!("This folder isn't there: {}", f.display())); } if !same_drive(f, &dest) { return Err("The folder to sort into has to be on the same drive as the pictures.".into()); } }
    progress("Looking through the folders", 0, 0);
    let mut list = vec![];
    for (i, f) in folders.iter().enumerate() { if !folders.iter().enumerate().any(|(j, o)| j != i && f != o && f.starts_with(o)) { walk(f, &|p| sorted_already(p, &dest), &mut list); } }
    let infos = each(&list, 6, "Reading when and where each one was taken", |(p, m)| { let vid = VID.contains(&ext(p).as_str()); let cloud = m.file_attributes() & CLOUD != 0; (read_info(p, m, vid, cloud), vid, cloud) });
    if STOP.load(Relaxed) { return Err("Stopped".into()); }
    let mut pics: Vec<Pic> = vec![];
    for ((path, m), i) in list.into_iter().zip(infos) {
        let Some((i, vid, cloud)) = i else { continue };
        let root = folders.iter().filter(|f| path.starts_with(f)).max_by_key(|f| f.as_os_str().len());
        // the nearest folder with a name of its own ("Wedding Anna"), inside the chosen folder
        let own = path.ancestors().skip(1).take_while(|a| Some(*a) != root.map(|r| r.as_path())).map(file_name).find(|n| !plain_folder(n)).map(|n| clean(&n)).filter(|n| n.len() > 2);
        let cat = category(&path, &i, vid);
        pics.push(Pic { size: m.len(), path, vid, cloud, i, own, cat });
    }
    let copies = same_files(&pics);
    let tr = trips(&pics, country);
    let want: Vec<usize> = if faces { (0..pics.len()).filter(|i| { let p = &pics[*i]; !p.vid && !p.cloud && !copies.contains(i) && p.own.is_none() && matches!(p.cat, "camera" | "other" | "chats") && !tr.iter().any(|t| p.i.date.is_some_and(|d| p.cat == "camera" && d.date() >= t.a && d.date() <= t.b)) }).collect() } else { vec![] };
    let face: HashSet<usize> = each(&want, 4, "Looking for people", |i| has_face(&pics[*i].path).unwrap_or(false)).into_iter().zip(&want).filter(|(r, _)| *r == Some(true)).map(|(_, i)| *i).collect();
    if STOP.load(Relaxed) { return Err("Stopped".into()); }
    let mut at: HashMap<(i32, String), usize> = HashMap::new();
    let (mut groups, mut files): (Vec<Group>, Vec<(PathBuf, usize)>) = (vec![], vec![]);
    let mut unsure = 0;
    for (n, p) in pics.iter().enumerate() {
        let d = p.i.date;
        if !p.i.sure { unsure += 1; }
        let day = d.map(|d| d.date());
        let month = day.map(|d| MONTH[d.month0() as usize]).unwrap_or("No date");
        let trip = day.filter(|_| p.i.sure && matches!(p.cat, "camera" | "camvid")).and_then(|d| tr.iter().find(|t| d >= t.a && d <= t.b));
        let (year, name, kind): (i32, String, &'static str) = if copies.contains(&n) { (0, "Exact copies".into(), "copies") }
            else if let Some(t) = trip { (t.a.year(), format!("{} - {} ({})", if (t.b - t.a).num_days() > 90 { "Stay" } else { "Trip" }, t.name, span(t.a, t.b)), "trip") }
            else if let Some(o) = p.own.clone().filter(|_| p.cat != "shots") { (day.map(|d| d.year()).unwrap_or(0), o, "own") }
            else { let y = day.map(|d| d.year()).unwrap_or(0); match p.cat {
                "shots" => (y, "Screenshots".into(), "shots"),
                "scans" => (y, "Scans and receipts".into(), "scans"),
                _ if face.contains(&n) => (y, format!("People\\{month}"), "people"),
                "camera" => (y, format!("Camera\\{month}"), "camera"),
                "camvid" | "videos" => (y, "Videos".into(), "videos"),
                "chats" => (y, "From chats".into(), "chats"),
                _ => (y, "Other pictures".into(), "other") } };
        let i = *at.entry((year, name.to_lowercase())).or_insert_with(|| { groups.push(Group { year, name: name.clone(), kind, bytes: 0, n: 0, from: String::new(), to: String::new(), some: vec![] }); groups.len() - 1 });
        let g = &mut groups[i];
        g.n += 1; g.bytes += p.size;
        if let Some(d) = day { let t = d.to_string(); if g.from.is_empty() || t < g.from { g.from = t.clone(); } if t > g.to { g.to = t; } }
        if g.some.len() < 4 && !p.cloud && !p.vid { g.some.push(p.path.display().to_string()); }
        files.push((p.path.clone(), i));
    }
    let out = json!({ "dest": dest.display().to_string(), "total": files.len(), "unsure": unsure, "cloud": pics.iter().filter(|p| p.cloud).count(), "trips": tr.len(),
        "groups": groups.iter().enumerate().map(|(i, g)| json!({ "i": i, "year": g.year, "name": g.name, "kind": g.kind, "n": g.n, "bytes": g.bytes, "from": g.from, "to": g.to, "some": g.some })).collect::<Vec<_>>() });
    if let Ok(mut p) = PLAN.lock() { *p = Some(Plan { dest, groups, files }); }
    Ok(out)
}

/// the folders in OneDrive (or another folder), with how many pictures and videos each one holds
#[tauri::command]
pub async fn photos_folders(root: String) -> Result<Value, String> {
    let r = PathBuf::from(root.trim());
    if !r.is_absolute() || !r.is_dir() { return Err("That folder isn't there.".into()); }
    let _g = util::single("photos")?;
    STOP.store(false, Relaxed);
    tauri::async_runtime::spawn_blocking(move || {
        let mut v: Vec<Value> = std::fs::read_dir(&r).into_iter().flatten().flatten().filter(|e| e.metadata().map(|m| m.is_dir() && m.file_attributes() & (2 | 4) == 0).unwrap_or(false)).map(|e| {
            let mut l = vec![]; walk(&e.path(), &|_| false, &mut l);
            // pictures that look like a camera or phone took them: a good first guess for what to sort
            let cam = l.iter().filter(|(p, _)| date_in_name(&file_name(p)).is_some() || matches!(category(p, &Info::default(), false), "camera" | "chats" | "shots")).count();
            json!({ "name": file_name(&e.path()), "path": e.path().display().to_string(), "n": l.len(), "cam": cam })
        }).filter(|x| x["n"].as_u64().unwrap_or(0) > 0).collect();
        v.sort_by_key(|x| std::cmp::Reverse(x["n"].as_u64().unwrap_or(0)));
        let mut c: Vec<&str> = places().iter().map(|p| p.1).collect(); c.sort(); c.dedup();
        Ok(json!({ "folders": v, "countries": c, "home": home_code() }))
    }).await.map_err(|e| e.to_string())?
}
/// the country set in Windows ("NO")
fn home_code() -> String { let mut b = [0u16; 10]; let l = unsafe { windows::Win32::Globalization::GetUserDefaultGeoName(&mut b) }; String::from_utf16_lossy(&b[..(l.max(1) as usize - 1).min(9)]) }
#[tauri::command]
pub async fn photos_scan(folders: Vec<String>, dest: String, people: bool, country: String) -> Result<Value, String> {
    let d = PathBuf::from(dest.trim());
    if !d.is_absolute() || folders.is_empty() { return Err("Choose at least one folder.".into()); }
    let _g = util::single("photos")?;
    STOP.store(false, Relaxed);
    tauri::async_runtime::spawn_blocking(move || make(folders.into_iter().map(PathBuf::from).filter(|p| p.is_absolute()).collect(), d, people, &country)).await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub fn photos_stop() { STOP.store(true, Relaxed); }

fn log_dir() -> PathBuf { util::data_file("photo-sort") }
fn free_name(dir: &Path, p: &Path) -> PathBuf {
    let t = dir.join(file_name(p));
    if !t.exists() { return t; }
    let (s, e) = (p.file_stem().map(|x| x.to_string_lossy().to_string()).unwrap_or_default(), ext(p));
    (2..).map(|i| dir.join(format!("{s} ({i}).{e}"))).find(|t| !t.exists()).unwrap_or(t)
}
/// `groups` = [{ i, name }]: the groups you left in, with the names you gave them
#[tauri::command]
pub async fn photos_go(groups: Vec<Value>) -> Result<Value, String> {
    let _g = util::single("photos")?;
    STOP.store(false, Relaxed);
    tauri::async_runtime::spawn_blocking(move || {
        let plan = PLAN.lock().map_err(|_| "Busy")?.take().ok_or("Make a plan first.")?;
        let names: HashMap<usize, String> = groups.iter().filter_map(|g| Some((g["i"].as_u64()? as usize, g["name"].as_str()?.to_string()))).collect();
        std::fs::create_dir_all(log_dir()).map_err(|e| e.to_string())?;
        let file = log_dir().join(format!("{}.json", Local::now().format("%Y-%m-%d %H.%M.%S")));
        let all: Vec<&(PathBuf, usize)> = plan.files.iter().filter(|f| names.contains_key(&f.1)).collect();
        let (mut log, mut bad): (Vec<(String, String)>, Vec<String>) = (vec![], vec![]);
        let save = |log: &Vec<(String, String)>| util::write_atomic(&file, json!({ "at": util::now_ms(), "dest": plan.dest, "moves": log }).to_string().as_bytes()).map_err(|e| format!("The list for Undo can't be saved, so nothing more was moved: {e}"));
        save(&log)?;
        for (n, (p, g)) in all.iter().enumerate() {
            if STOP.load(Relaxed) { break; }
            let gr = &plan.groups[*g];
            let mut dir = plan.dest.clone();
            if gr.kind != "copies" { dir.push(if gr.year > 0 { gr.year.to_string() } else { "No date".into() }); }
            let parts: Vec<String> = names[g].split('\\').map(clean).filter(|x| !x.is_empty()).collect();
            if parts.is_empty() { dir.push(&gr.name); } else { dir.extend(parts); }
            if p.parent() == Some(dir.as_path()) { continue; }
            let r = std::fs::create_dir_all(&dir).and_then(|_| { let t = free_name(&dir, p); std::fs::rename(p, &t).map(|_| t) });
            match r { Ok(t) => log.push((p.display().to_string(), t.display().to_string())), Err(e) => if bad.len() < 200 { bad.push(format!("{}: {e}", file_name(p))) } }
            if log.len() % 100 == 99 { save(&log)?; }
            if n % 50 == 0 || n + 1 == all.len() { progress("Moving the pictures", n + 1, all.len()); }
        }
        save(&log)?;
        Ok(json!({ "moved": log.len(), "bad": bad, "stopped": STOP.load(Relaxed), "dest": plan.dest.display().to_string() }))
    }).await.map_err(|e| e.to_string())?
}
/// earlier sortings that can be put back, newest first
#[tauri::command]
pub fn photos_logs() -> Value {
    let mut v: Vec<Value> = std::fs::read_dir(log_dir()).into_iter().flatten().flatten().filter_map(|e| { let j: Value = serde_json::from_slice(&std::fs::read(e.path()).ok()?).ok()?; let n = j["moves"].as_array()?.len(); (n > 0).then(|| json!({ "id": file_name(&e.path()), "at": j["at"], "n": n, "dest": j["dest"] })) }).collect();
    v.sort_by_key(|x| std::cmp::Reverse(x["at"].as_u64().unwrap_or(0)));
    json!(v)
}
#[tauri::command]
pub async fn photos_undo(id: String) -> Result<Value, String> {
    if id.contains(['/', '\\', ':']) || !id.ends_with(".json") { return Err("Not a list of the book's".into()); }
    let _g = util::single("photos")?;
    STOP.store(false, Relaxed);
    tauri::async_runtime::spawn_blocking(move || {
        let file = log_dir().join(&id);
        let j: Value = serde_json::from_slice(&std::fs::read(&file).map_err(|_| "That list is gone.")?).map_err(|_| "That list can't be read.")?;
        let dest = PathBuf::from(j["dest"].as_str().unwrap_or("?"));
        let moves: Vec<(String, String)> = serde_json::from_value(j["moves"].clone()).map_err(|_| "That list can't be read.")?;
        let (mut back, mut left, mut dirs) = (0, vec![], HashSet::new());
        for (n, (from, to)) in moves.iter().rev().enumerate() {
            if STOP.load(Relaxed) { left.push((from.clone(), to.clone())); continue; }
            let (f, t) = (PathBuf::from(from), PathBuf::from(to));
            let ok = !f.exists() && f.parent().is_some_and(|d| std::fs::create_dir_all(d).is_ok()) && std::fs::rename(&t, &f).is_ok();
            if ok { back += 1; if let Some(d) = t.parent() { dirs.insert(d.to_path_buf()); } } else { left.push((from.clone(), to.clone())); }
            if n % 50 == 0 || n + 1 == moves.len() { progress("Putting the pictures back", n + 1, moves.len()); }
        }
        // the folders the sorting made go again once they are empty (remove_dir only takes empty ones)
        for d in dirs { let mut d = d; while d.starts_with(&dest) && d != dest { if std::fs::remove_dir(&d).is_err() { break; } if !d.pop() { break; } } }
        let gone = left.iter().filter(|x| !Path::new(&x.1).exists()).count();
        if left.is_empty() || left.len() == gone { let _ = std::fs::remove_file(&file); } else { left.reverse(); let _ = util::write_atomic(&file, json!({ "at": j["at"], "dest": j["dest"], "moves": left }).to_string().as_bytes()); }
        Ok(json!({ "back": back, "left": left.len() }))
    }).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    fn jpg(date: &str, gps: Option<(f64, f64)>) -> Vec<u8> {
        // a tiny EXIF block: camera, date and place
        let mut t: Vec<u8> = b"II*\0\x08\0\0\0".to_vec();
        let mut data: Vec<u8> = vec![];
        let base = 8 + 2 + 12 * 3 + 4;
        let e = |tag: u16, ty: u16, n: u32, v: u32| { let mut x = vec![]; x.extend(tag.to_le_bytes()); x.extend(ty.to_le_bytes()); x.extend(n.to_le_bytes()); x.extend(v.to_le_bytes()); x };
        data.extend(b"SM-A556B\0"); let sub = base + data.len();
        data.extend(1u16.to_le_bytes()); data.extend(e(0x9003, 2, 20, (sub + 18) as u32)); data.extend([0; 4]); data.extend(date.as_bytes()); data.push(0);
        let g = base + data.len();
        let (a, b) = gps.unwrap_or((0.0, 0.0));
        let q = g + 2 + 48 + 4;
        data.extend(4u16.to_le_bytes()); data.extend(e(1, 2, 2, if a < 0.0 { b'S' } else { b'N' } as u32)); data.extend(e(2, 5, 3, q as u32)); data.extend(e(3, 2, 2, if b < 0.0 { b'W' } else { b'E' } as u32)); data.extend(e(4, 5, 3, (q + 24) as u32)); data.extend([0; 4]);
        for v in [a.abs(), b.abs()] { for (n, d) in [((v * 10000.0) as u32, 10000u32), (0, 1), (0, 1)] { data.extend(n.to_le_bytes()); data.extend(d.to_le_bytes()); } }
        t.extend(3u16.to_le_bytes()); t.extend(e(0x0110, 2, 9, base as u32)); t.extend(e(0x8769, 4, 1, sub as u32)); t.extend(e(0x8825, 4, 1, g as u32)); t.extend([0; 4]); t.extend(data);
        let mut o = b"\xff\xd8\xff\xe1\0\0Exif\0\0".to_vec(); o.extend(t); o.extend(date.as_bytes()); o
    }
    #[test]
    fn names() {
        for (n, d) in [("IMG-20240615-WA0001.jpg", "2024-06-15"), ("20230102_101112.jpg", "2023-01-02"), ("Screenshot_20260401_120000_Chrome.png", "2026-04-01"), ("2019-08-09 14.22.33.jpg", "2019-08-09"), ("20230102_101112(1).jpg", "2023-01-02")] { assert_eq!(date_in_name(n).map(|x| x.date().to_string()).as_deref(), Some(d), "{n}"); }
        assert!(date_in_name("IMG_1234.jpg").is_none()); assert!(date_in_name("998877665544332211.jpg").is_none());
        assert!(plain_folder("2020 PH") && plain_folder("2017-2018") && plain_folder("100ANDRO") && plain_folder("Camera Roll") && !plain_folder("Anna's wedding"));
    }
    #[test]
    fn sort_and_undo() {
        let root = std::env::temp_dir().join(format!("twb-photos-{}", std::process::id()));
        let (src, dest) = (root.join("Phone"), root.join("Pictures"));
        std::fs::create_dir_all(src.join("DCIM")).unwrap(); std::fs::create_dir_all(src.join("Annas bursdag")).unwrap();
        let (oslo, manila) = ((59.91, 10.75), (14.6, 120.98));
        for d in 1..=9 { std::fs::write(src.join(format!("DCIM/h{d}.jpg")), jpg(&format!("2024:01:0{d} 10:00:00"), Some(oslo))).unwrap(); }
        for d in 1..=5 { std::fs::write(src.join(format!("DCIM/t{d}.jpg")), jpg(&format!("2024:02:0{d} 10:00:00"), Some(manila))).unwrap(); }
        std::fs::write(src.join("DCIM/nogps.jpg"), jpg("2024:02:03 12:00:00", None)).unwrap();           // during the trip
        std::fs::write(src.join("Annas bursdag/a.jpg"), jpg("2024:03:03 12:00:00", None)).unwrap();
        std::fs::write(src.join("DCIM/Screenshot_20240304_101010.png"), b"x").unwrap();
        std::fs::write(src.join("DCIM/IMG-20240305-WA0001.jpg"), b"yy").unwrap();
        std::fs::copy(src.join("DCIM/h1.jpg"), src.join("DCIM/h1 - copy.jpg")).unwrap();
        std::fs::write(src.join("notes.txt"), b"stay").unwrap();
        let v = make(vec![src.clone()], dest.clone(), false, "Norway").unwrap();
        let g: HashMap<String, u64> = v["groups"].as_array().unwrap().iter().map(|g| (format!("{}/{}", g["year"], g["name"].as_str().unwrap()), g["n"].as_u64().unwrap())).collect();
        println!("{g:?}");
        assert_eq!(g["2024/Trip - Philippines (1–5 Feb)"], 6); assert_eq!(g["2024/Camera\\01 January"], 9); assert_eq!(g["2024/Annas bursdag"], 1);
        assert_eq!(g["2024/Screenshots"], 1); assert_eq!(g["2024/From chats"], 1); assert_eq!(g["0/Exact copies"], 1);
        let _ = std::fs::remove_dir_all(&root);
    }
    #[test]
    #[ignore]
    fn face_real() {
        let Ok(f) = std::env::var("TWB_FACE") else { return };
        let mut l = vec![]; walk(Path::new(&f), &|_| false, &mut l);
        let mut n = BTreeMap::<String, usize>::new();
        for (p, _) in l.iter().filter(|x| PIC.contains(&ext(&x.0).as_str())).step_by(7).take(120) { *n.entry(match faces(p) { Ok(0) => "no face".into(), Ok(_) => "faces".into(), Err(e) => e }).or_default() += 1; }
        println!("FACES {n:?}");
    }
    /// counts only, for a real folder: set TWB_PHOTOS to the folders (;) and run: cargo test photos_real -- --ignored --nocapture
    #[test]
    #[ignore]
    fn photos_real() {
        let Ok(f) = std::env::var("TWB_PHOTOS") else { return };
        let l: Vec<PathBuf> = f.split(';').map(PathBuf::from).collect();
        let t = std::time::Instant::now();
        let v = make(l.clone(), l[0].parent().unwrap().join("Pictures"), std::env::var("TWB_FACES").is_ok(), "Norway").unwrap();
        println!("{} files, {} without a sure date, {} only in the cloud, {} trips, {:?}", v["total"], v["unsure"], v["cloud"], v["trips"], t.elapsed());
        let mut k: BTreeMap<String, (u64, u64)> = BTreeMap::new();
        for g in v["groups"].as_array().unwrap() { let e = k.entry(format!("{} {}", g["year"], g["kind"])).or_default(); e.0 += 1; e.1 += g["n"].as_u64().unwrap(); }
        println!("{k:#?}");
        for g in v["groups"].as_array().unwrap() { if g["kind"] == "trip" { println!("{} {} {}", g["year"], g["name"], g["n"]); } }
        if std::env::var("TWB_NAMES").is_ok() { for g in v["groups"].as_array().unwrap() { if g["kind"] == "own" { println!("OWN {} {} {}", g["year"], g["name"], g["n"]); } } }
    }
}
