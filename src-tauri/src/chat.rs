//! Remote chat (Notifications › Remote chat): writing and sending files between PCs that are paired in Remote.
//!
//! - It runs over Remote's own encrypted connection (remote.rs): only a PC you paired, with its token, gets in.
//! - Every PC keeps its own copy of a conversation (chat.json). When two of them connect they compare lists and fill in
//!   what the other one missed, so a PC that was off catches up later.
//! - Two PCs that are not paired with each other still talk when a third one in the group is connected to both:
//!   it passes messages on, and files too (piece by piece, without keeping a copy).
//! - A file is only offered. Nothing lands on a PC until you press Download there; pictures come with a small preview.

use crate::remote::{self, Link, Seal, T_CTL};
use crate::{shell, torrent, util};
use base64::Engine;
use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::io::{Read, Write};
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

/// a piece of a file: 16 bytes that say which one, then the piece
const T_CHUNK: u8 = 6;
const CHUNK: usize = 256 * 1024;
/// pieces on their way before the receiver has to confirm some (so a slow PC is never flooded)
const WINDOW: u32 = 16;
const KEEP: usize = 400;
const QUIET: Duration = Duration::from_secs(50);

#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
struct Member { id: String, name: String }
#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
struct Group { id: String, name: String, members: Vec<Member>, by: String, at: u64, rev: u32 }
#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
struct FileInfo { n: String, s: u64, #[serde(default)] w: u32, #[serde(default)] h: u32, /* a small JPEG, base64 */ #[serde(default)] th: String }
#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
struct Msg { id: String, g: String, from: String, name: String, t: u64, #[serde(default)] text: String, #[serde(default)] file: Option<FileInfo> }
/// a message as this PC keeps it: where its file is here, when it came, and who has it
#[derive(Serialize, Deserialize, Clone)]
struct Kept { m: Msg, #[serde(default)] path: String, #[serde(default)] at: u64, #[serde(default)] got: Vec<String> }
#[derive(Serialize, Deserialize, Default)]
struct Data { groups: Vec<Group>, left: Vec<String>, msgs: HashMap<String, Vec<Kept>> }

/// another PC of yours that is connected now
struct Peer { id: String, name: String, link: Arc<Link>, incoming: bool }
/// a file that is coming in
struct Recv { g: String, id: String, peer: String, size: u64, have: u64, file: Option<std::fs::File>, part: PathBuf, name: String, tried: Vec<String>, told: Instant }
/// a file that is going out
struct Give { peer: String, left: Mutex<u32>, more: Condvar, stop: AtomicBool }
/// a file that passes through: who wants it, and who has it
struct Pipe { down: String, up: String }

type Out = Box<dyn Fn(&str, Value) + Send + Sync>;
pub struct Node {
    me: String, name: String, file: PathBuf, save_to: Box<dyn Fn() -> PathBuf + Send + Sync>, out: Out,
    d: Mutex<Data>, dirty: AtomicBool,
    peers: Mutex<Vec<Arc<Peer>>>, recv: Mutex<HashMap<String, Recv>>, give: Mutex<HashMap<String, Arc<Give>>>, pipe: Mutex<HashMap<String, Pipe>>,
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> { m.lock().unwrap_or_else(|e| e.into_inner()) }
fn new_id() -> String { remote::hex(&remote::rand_bytes(16)) }
fn is_id(s: &str) -> bool { remote::is_id(s) }
fn words(s: &str, n: usize) -> String { s.chars().filter(|c| !c.is_control() || matches!(c, '\n' | '\t')).take(n).collect::<String>().trim().to_string() }
/// what another PC says about a file, made safe (its name can never be a path)
fn safe_file(f: FileInfo) -> FileInfo {
    let ok = f.th.len() <= 90_000 && f.th.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'/' | b'='));
    FileInfo { n: torrent::safe_part(&f.n.replace(['/', '\\'], "_")), s: f.s, w: f.w.min(100_000), h: f.h.min(100_000), th: if ok { f.th } else { String::new() } }
}
/// a small preview of a picture (and its real size); nothing for other files
fn preview(p: &Path) -> (u32, u32, String) {
    let e = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    if !["png", "jpg", "jpeg", "webp"].contains(&e.as_str()) || std::fs::metadata(p).map(|m| m.len()).unwrap_or(u64::MAX) > 60 << 20 { return Default::default(); }
    let Some(img) = image::ImageReader::open(p).ok().and_then(|r| r.with_guessed_format().ok()).and_then(|r| r.decode().ok()) else { return Default::default() };
    let small = img.thumbnail(420, 420);
    // see-through parts become dark instead of black noise
    let rgba = small.to_rgba8();
    let mut rgb = image::RgbImage::new(rgba.width(), rgba.height());
    for (x, y, p) in rgba.enumerate_pixels() { let a = p[3] as u32; rgb.put_pixel(x, y, image::Rgb([0, 1, 2].map(|i| ((p[i] as u32 * a + 40 * (255 - a)) / 255) as u8))); }
    for q in [82, 60, 40] {
        let mut b = vec![];
        if image::codecs::jpeg::JpegEncoder::new_with_quality(&mut b, q).encode_image(&rgb).is_err() { break; }
        if b.len() <= 64 * 1024 { return (img.width(), img.height(), base64::engine::general_purpose::STANDARD.encode(&b)); }
    }
    (img.width(), img.height(), String::new())
}
/// a free name in that folder: photo.jpg, photo (2).jpg …
fn free_name(dir: &Path, n: &str) -> PathBuf {
    let p = dir.join(n);
    if !p.exists() { return p; }
    let (stem, ext) = (Path::new(n).file_stem().unwrap_or_default().to_string_lossy().to_string(), Path::new(n).extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default());
    (2..10_000).map(|i| dir.join(format!("{stem} ({i}){ext}"))).find(|p| !p.exists()).unwrap_or(p)
}

impl Node {
    fn new(me: String, name: String, file: PathBuf, save_to: Box<dyn Fn() -> PathBuf + Send + Sync>, out: Out) -> Arc<Node> {
        let d: Data = std::fs::read_to_string(&file).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
        Arc::new(Node { me, name, file, save_to, out, d: Mutex::new(d), dirty: AtomicBool::new(false), peers: Default::default(), recv: Default::default(), give: Default::default(), pipe: Default::default() })
    }
    fn save(&self) {
        if !self.dirty.swap(false, Ordering::SeqCst) { return; }
        let t = serde_json::to_string(&*lock(&self.d)).unwrap_or_default();
        if util::write_atomic(&self.file, t.as_bytes()).is_err() { self.dirty.store(true, Ordering::SeqCst); }
    }
    fn touch(&self) { self.dirty.store(true, Ordering::SeqCst); }
    fn changed(&self) { (self.out)("chat:state", json!(1)); }

    /* ---------- who is connected ---------- */
    fn peer(&self, id: &str) -> Option<Arc<Peer>> { lock(&self.peers).iter().find(|p| p.id == id && p.link.is_alive()).cloned() }
    fn online(&self, id: &str) -> bool { self.peer(id).is_some() }
    fn group(&self, g: &str) -> Option<Group> { lock(&self.d).groups.iter().find(|x| x.id == g).cloned() }
    /// the connected PCs of a group, each once, without `but`
    fn linked(&self, g: &Group, but: &[&str]) -> Vec<Arc<Peer>> { g.members.iter().filter(|m| m.id != self.me && !but.contains(&m.id.as_str())).filter_map(|m| self.peer(&m.id)).collect() }
    fn in_group(g: &Group, id: &str) -> bool { g.members.iter().any(|m| m.id == id) }

    /// one connection, from its start to its end (stays in this function while it lasts)
    pub fn attach(self: &Arc<Self>, mut s: TcpStream, mut r: Seal, w: Seal, id: String, name: String, incoming: bool) {
        if id == self.me { return; }
        let _ = s.set_read_timeout(Some(QUIET));
        let _ = s.set_write_timeout(Some(Duration::from_secs(30)));
        let Ok(s2) = s.try_clone() else { return };
        let p = Arc::new(Peer { id, name, link: Link::start(s2, w), incoming });
        lock(&self.peers).push(p.clone());
        self.changed();
        self.hello(&p);
        while let Ok(ct) = remote::read_plain(&mut s, remote::MAX_MSG) {
            let Some((t, b)) = r.open(&ct) else { break };
            match t {
                T_CTL => if let Ok(v) = serde_json::from_slice::<Value>(&b) { self.ctl(&p, v); },
                T_CHUNK if b.len() > 16 && b.len() <= CHUNK + 16 => self.piece(&p, b),
                _ => {}
            }
            if !p.link.is_alive() { break; }
        }
        p.link.close();
        lock(&self.peers).retain(|x| !Arc::ptr_eq(x, &p));
        if !self.online(&p.id) { self.gone(&p.id); }
        self.changed();
    }
    /// what a new connection hears first: the groups you share, and which messages are here
    fn hello(&self, p: &Peer) {
        let gs: Vec<Group> = lock(&self.d).groups.iter().filter(|g| Self::in_group(g, &p.id)).cloned().collect();
        for g in gs { p.link.ctl(json!({ "t": "group", "group": g })); self.tell_ids(p, &g.id); }
    }
    fn tell_ids(&self, p: &Peer, g: &str) {
        let ids: Vec<String> = lock(&self.d).msgs.get(g).map(|l| l.iter().map(|k| k.m.id.clone()).collect()).unwrap_or_default();
        p.link.ctl(json!({ "t": "ids", "g": g, "ids": ids }));
    }

    fn ctl(self: &Arc<Self>, p: &Arc<Peer>, v: Value) {
        let s = |k: &str| v[k].as_str().unwrap_or("").to_string();
        match v["t"].as_str().unwrap_or("") {
            "group" => if let Ok(g) = serde_json::from_value::<Group>(v["group"].clone()) { self.on_group(p, g) },
            "ids" => self.on_ids(p, &s("g"), v["ids"].as_array().cloned().unwrap_or_default()),
            "msg" => if let Ok(m) = serde_json::from_value::<Msg>(v["m"].clone()) { self.on_msg(p, m, v["old"] == true) },
            "got" => self.on_got(p, &s("g"), &s("id"), &s("who")),
            "get" => self.on_get(p, s("x"), &s("g"), &s("id"), v["hop"].as_u64().unwrap_or(0)),
            "ack" => self.on_ack(p, &s("x")),
            "end" => self.on_end(p, &s("x")),
            "no" => self.on_no(p, &s("x"), &words(&s("why"), 200)),
            "stop" => self.on_stop(p, &s("x")),
            _ => {}   // "ping", and what newer books may say
        }
    }

    /* ---------- groups ---------- */
    fn make(&self, name: &str, ids: Vec<Member>) -> Result<String, String> {
        let mut members = vec![Member { id: self.me.clone(), name: self.name.clone() }];
        for m in ids { if is_id(&m.id) && !members.iter().any(|x| x.id == m.id) { members.push(m); } }
        if members.len() < 2 { return Err("Choose at least one PC".into()); }
        if members.len() > 30 { return Err("No more than 30 PCs in one chat".into()); }
        let name = words(name, 60).replace('\n', " ");
        let name = if name.is_empty() { members[1..].iter().map(|m| m.name.clone()).collect::<Vec<_>>().join(", ").chars().take(60).collect() } else { name };
        let g = Group { id: new_id(), name, members, by: self.me.clone(), at: util::now_ms(), rev: 1 };
        { let mut d = lock(&self.d); if d.groups.len() >= 50 { return Err("There are 50 chats already — leave one first".into()); } d.groups.push(g.clone()); }
        self.touch(); self.save();
        for p in self.linked(&g, &[]) { p.link.ctl(json!({ "t": "group", "group": g })); }
        self.changed();
        Ok(g.id)
    }
    fn on_group(&self, p: &Arc<Peer>, mut g: Group) {
        let mut seen = HashSet::new();
        g.members.retain(|m| is_id(&m.id) && seen.insert(m.id.clone()));
        if !is_id(&g.id) || g.members.len() > 30 { return; }
        for m in &mut g.members { m.name = remote::clean(&m.name, 40); }
        g.name = words(&g.name, 60).replace('\n', " ");
        let me_in = Self::in_group(&g, &self.me);
        let mut d = lock(&self.d);
        if d.left.contains(&g.id) {
            // you left it while that PC was off: say so again
            if me_in { g.members.retain(|m| m.id != self.me); g.rev = g.rev.saturating_add(1); drop(d); p.link.ctl(json!({ "t": "group", "group": g })); }
            return;
        }
        let old = d.groups.iter().position(|x| x.id == g.id);
        let mut fresh = false;
        match old {
            None => { if !me_in || !Self::in_group(&g, &p.id) || d.groups.len() >= 50 { return; } fresh = true; d.groups.push(g.clone()); }
            Some(i) => {
                let have = &d.groups[i];
                // only a PC of the group has a say in it, and nobody can take you out but you
                if !Self::in_group(have, &p.id) || !me_in || g.rev < have.rev || g == *have { return; }
                // two left at the same moment: both are gone
                if g.rev == have.rev { let keep = have.members.clone(); g.members.retain(|m| keep.contains(m)); g.rev += 1; if g.members.len() == keep.len() { return; } }
                d.groups[i] = g.clone();
            }
        }
        drop(d);
        self.touch(); self.save();
        for o in self.linked(&g, &[&p.id]) { o.link.ctl(json!({ "t": "group", "group": g })); }
        if fresh { self.tell_ids(p, &g.id); (self.out)("chat:new", json!({ "g": g.id, "name": g.name, "by": p.name })); }
        self.changed();
    }
    fn leave(&self, id: &str) -> bool {
        let g = { let mut d = lock(&self.d); let Some(i) = d.groups.iter().position(|g| g.id == id) else { return false }; let g = d.groups.remove(i); d.left.push(id.to_string()); if d.left.len() > 300 { d.left.remove(0); } for k in d.msgs.remove(id).unwrap_or_default() { self.forget_file(&k); } g };
        self.touch(); self.save();
        let to = self.linked(&g, &[]);
        let mut g2 = g; g2.members.retain(|m| m.id != self.me); g2.rev = g2.rev.saturating_add(1);
        // (they still have you in it, so they take your word for it)
        for p in to { p.link.ctl(json!({ "t": "group", "group": g2 })); }
        self.changed();
        true
    }
    /// a picture you pasted lives in the book's own folder: it goes with its message
    fn forget_file(&self, k: &Kept) { let p = Path::new(&k.path); if k.m.from == self.me && p.parent().is_some_and(|d| Some(d) == self.file.parent().map(|x| x.join("chat")).as_deref()) { let _ = std::fs::remove_file(p); } }

    /* ---------- messages ---------- */
    fn store(&self, k: Kept) -> bool {
        let mut d = lock(&self.d);
        let l = d.msgs.entry(k.m.g.clone()).or_default();
        if l.iter().any(|x| x.m.id == k.m.id) { return false; }
        // older than everything in a full list: it was dropped before
        if l.len() >= KEEP && l.first().is_some_and(|f| f.m.t > k.m.t) { return false; }
        // (two written in the same moment: their number decides, so every PC shows the same order)
        let at = l.iter().rposition(|x| (x.m.t, &x.m.id) <= (k.m.t, &k.m.id)).map(|i| i + 1).unwrap_or(0);
        l.insert(at, k);
        let gone: Vec<Kept> = if l.len() > KEEP { l.drain(..l.len() - KEEP).collect() } else { vec![] };
        drop(d);
        for k in &gone { self.forget_file(k); }
        self.touch();
        true
    }
    fn send(&self, g: &str, text: &str, files: &[PathBuf]) -> Result<usize, String> {
        let g = self.group(g).ok_or("That chat is gone")?;
        let text = words(text, 8000);
        let mut list: Vec<(String, Option<(FileInfo, PathBuf)>)> = vec![];
        for f in files {
            let md = std::fs::metadata(f).map_err(|_| format!("Not found: {}", f.display()))?;
            if !md.is_file() { return Err("Folders can’t be sent: zip it first (My files › Zip)".into()); }
            let (w, h, th) = preview(f);
            list.push((String::new(), Some((FileInfo { n: f.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(), s: md.len(), w, h, th }, f.clone()))));
        }
        if !text.is_empty() { list.push((text, None)); }
        let n = list.len();
        for (text, file) in list {
            let (file, path) = match file { Some((f, p)) => (Some(f), p.display().to_string()), None => (None, String::new()) };
            // always after the last one here, also when two are sent in the same moment
            let last = lock(&self.d).msgs.get(&g.id).and_then(|l| l.last().map(|k| k.m.t)).unwrap_or(0);
            let m = Msg { id: new_id(), g: g.id.clone(), from: self.me.clone(), name: self.name.clone(), t: util::now_ms().max(last + 1), text, file };
            self.store(Kept { m: m.clone(), path, at: m.t, got: vec![] });
            (self.out)("chat:msg", json!({ "g": g.id, "mine": true }));
            for p in self.linked(&g, &[]) { p.link.ctl(json!({ "t": "msg", "m": m })); }
        }
        self.save();
        Ok(n)
    }
    fn on_msg(&self, p: &Arc<Peer>, mut m: Msg, old: bool) {
        let Some(g) = self.group(&m.g) else { return };
        if !Self::in_group(&g, &p.id) || !is_id(&m.id) || !is_id(&m.from) || m.from == self.me { return; }
        m.text = words(&m.text, 8000);
        m.name = g.members.iter().find(|x| x.id == m.from).map(|x| x.name.clone()).unwrap_or_else(|| remote::clean(&m.name, 40));
        // (a little ahead is fine: several sent in the same moment, or a clock that runs fast. Cut to now, the order would differ from the sender's)
        m.t = m.t.min(util::now_ms() + 5 * 60_000);
        m.file = m.file.map(safe_file);
        if m.text.is_empty() && m.file.is_none() { return; }
        let (id, from) = (m.id.clone(), m.from.clone());
        let what = if m.text.is_empty() { m.file.as_ref().map(|f| f.n.clone()).unwrap_or_default() } else { m.text.chars().take(200).collect() };
        let name = m.name.clone();
        let new = self.store(Kept { m: m.clone(), path: String::new(), at: util::now_ms(), got: vec![p.id.clone()] });
        p.link.ctl(json!({ "t": "got", "g": g.id, "id": id, "who": self.me }));
        if !new { return; }
        for o in self.linked(&g, &[&p.id, &from]) { o.link.ctl(json!({ "t": "msg", "m": m, "old": old })); }
        (self.out)("chat:msg", json!({ "g": g.id, "group": g.name, "name": name, "text": what, "old": old, "pic": m.file.as_ref().is_some_and(|f| !f.th.is_empty()), "file": m.file.is_some() }));
    }
    /// another PC tells what it has: it gets the rest (in a thread of its own, so this connection keeps reading)
    fn on_ids(self: &Arc<Self>, p: &Arc<Peer>, g: &str, ids: Vec<Value>) {
        let Some(gr) = self.group(g).filter(|x| Self::in_group(x, &p.id)) else { return };
        let have: HashSet<&str> = ids.iter().take(2000).filter_map(|i| i.as_str()).collect();
        let mut miss = vec![]; let mut news = vec![];
        if let Some(l) = lock(&self.d).msgs.get_mut(g) { for k in l.iter_mut() { if have.contains(k.m.id.as_str()) { if !k.got.contains(&p.id) { k.got.push(p.id.clone()); news.push(k.m.id.clone()); } } else if k.m.from != p.id { miss.push(k.m.clone()); } } }
        for id in &news { for o in self.linked(&gr, &[&p.id]) { o.link.ctl(json!({ "t": "got", "g": g, "id": id, "who": p.id })); } }
        if !news.is_empty() { self.touch(); self.changed(); }
        if miss.is_empty() { return; }
        let p = p.clone();
        std::thread::spawn(move || { for m in miss { if !p.link.ctl(json!({ "t": "msg", "m": m, "old": true })) { break; } } });
    }
    fn on_got(&self, p: &Arc<Peer>, g: &str, id: &str, who: &str) {
        let Some(g) = self.group(g).filter(|x| Self::in_group(x, &p.id) && Self::in_group(x, who)) else { return };
        let new = lock(&self.d).msgs.get_mut(&g.id).and_then(|l| l.iter_mut().rev().find(|k| k.m.id == id)).is_some_and(|k| { let n = !k.got.iter().any(|x| x == who); if n { k.got.push(who.to_string()); } n });
        if !new { return; }
        self.touch();
        for o in self.linked(&g, &[&p.id, who]) { o.link.ctl(json!({ "t": "got", "g": g.id, "id": id, "who": who })); }
        (self.out)("chat:got", json!({ "g": g.id, "id": id, "who": who }));
    }

    /* ---------- files: coming in ---------- */
    fn kept(&self, g: &str, id: &str) -> Option<Kept> { lock(&self.d).msgs.get(g)?.iter().find(|k| k.m.id == id).cloned() }
    fn tell(&self, g: &str, id: &str, state: &str, have: u64, size: u64, why: &str) { (self.out)("chat:file", json!({ "g": g, "id": id, "state": state, "have": have, "size": size, "why": why })); }
    fn get(&self, g: &str, id: &str) -> Result<(), String> {
        let k = self.kept(g, id).ok_or("That message is gone")?;
        let f = k.m.file.ok_or("There is no file in it")?;
        if Path::new(&k.path).is_file() { return Ok(()); }
        if k.m.from == self.me { return Err("You sent this one: it was moved or removed on this PC".into()); }
        if lock(&self.recv).values().any(|r| r.id == id) { return Ok(()); }
        let dir = (self.save_to)();
        std::fs::create_dir_all(&dir).map_err(|_| "The book can’t write in your Downloads folder")?;
        if torrent::free_on(&dir).is_some_and(|free| free < f.s.saturating_add(50 << 20)) { return Err("Not enough room on the drive".into()); }
        let x = new_id();
        let part = dir.join(format!("{}.{}.part", f.n, &x[..6]));
        let file = std::fs::File::create(&part).map_err(|e| format!("The book can’t write in {}: {e}", dir.display()))?;
        lock(&self.recv).insert(x.clone(), Recv { g: g.into(), id: id.into(), peer: String::new(), size: f.s, have: 0, file: Some(file), part, name: f.n, tried: vec![], told: Instant::now() });
        self.tell(g, id, "get", 0, f.s, "");
        self.ask(&x, "");
        Ok(())
    }
    /// ask the PC that sent it, else another one that may have it or can pass it on
    fn ask(&self, x: &str, why: &str) {
        let Some((g, id, tried)) = lock(&self.recv).get(x).map(|r| (r.g.clone(), r.id.clone(), r.tried.clone())) else { return };
        let (Some(gr), Some(k)) = (self.group(&g), self.kept(&g, &id)) else { return self.fail(x, "That chat is gone", "fail") };
        let next = self.peer(&k.m.from).filter(|p| !tried.contains(&p.id)).or_else(|| self.linked(&gr, &[]).into_iter().find(|p| !tried.contains(&p.id)));
        let Some(p) = next else { return self.fail(x, if why.is_empty() { "The PC that sent it is not connected now. Try again when it is on" } else { why }, "fail") };
        if let Some(r) = lock(&self.recv).get_mut(x) {
            r.peer = p.id.clone(); r.tried.push(p.id.clone()); r.have = 0;
            if let Some(f) = &mut r.file { use std::io::Seek; let _ = f.set_len(0); let _ = f.rewind(); }
        }
        if !p.link.ctl(json!({ "t": "get", "x": x, "g": g, "id": id, "hop": 1 })) { self.ask(x, why); }
    }
    fn fail(&self, x: &str, why: &str, state: &str) {
        let Some(mut r) = lock(&self.recv).remove(x) else { return };
        r.file.take(); let _ = std::fs::remove_file(&r.part);
        self.tell(&r.g, &r.id, state, r.have, r.size, why);
    }
    fn piece(&self, p: &Arc<Peer>, b: Vec<u8>) {
        let x = remote::hex(&b[..16]);
        let n = (b.len() - 16) as u64;
        let mut bad = None; let mut mine = false; let mut told = None;
        if let Some(r) = lock(&self.recv).get_mut(&x) {
            if r.peer != p.id { return; }
            mine = true;
            if r.have + n > r.size { bad = Some("The file changed while it was sent".to_string()); }
            else if let Some(Err(e)) = r.file.as_mut().map(|f| f.write_all(&b[16..])) { bad = Some(format!("Could not write it: {e}")); }
            else { r.have += n; if r.told.elapsed() > Duration::from_millis(250) { r.told = Instant::now(); told = Some((r.g.clone(), r.id.clone(), r.have, r.size)); } }
        }
        if mine {
            if let Some(why) = bad { p.link.ctl(json!({ "t": "stop", "x": x })); return self.fail(&x, &why, "fail"); }
            if let Some((g, id, have, size)) = told { self.tell(&g, &id, "get", have, size, ""); }
            p.link.ctl(json!({ "t": "ack", "x": x }));
            return;
        }
        // only passing through
        let down = lock(&self.pipe).get(&x).filter(|q| q.up == p.id).map(|q| q.down.clone());
        if let Some(d) = down { if !self.peer(&d).is_some_and(|d| d.link.send(T_CHUNK, b)) { lock(&self.pipe).remove(&x); p.link.ctl(json!({ "t": "stop", "x": x })); } }
    }
    fn on_end(&self, p: &Arc<Peer>, x: &str) {
        if let Some(d) = self.pipe_from_up(p, x) { lock(&self.pipe).remove(x); d.link.ctl(json!({ "t": "end", "x": x })); return; }
        if lock(&self.recv).get(x).is_none_or(|r| r.peer != p.id) { return; }
        if lock(&self.recv).get(x).is_some_and(|r| r.have != r.size) { return self.fail(x, "The file changed while it was sent", "fail"); }
        let Some(mut r) = lock(&self.recv).remove(x) else { return };
        if let Some(f) = r.file.take() { let _ = f.sync_all(); }
        let to = free_name(r.part.parent().unwrap_or(Path::new("")), &r.name);
        // (a virus scanner may hold a new file for a moment: a few tries before it counts as failed)
        let mut done = std::fs::rename(&r.part, &to);
        for _ in 0..12 { if done.is_ok() { break; } std::thread::sleep(Duration::from_millis(150)); done = std::fs::rename(&r.part, &to); }
        if let Err(e) = done { let _ = std::fs::remove_file(&r.part); return self.tell(&r.g, &r.id, "fail", r.have, r.size, &format!("Could not save it: {e}")); }
        torrent::mark_web(&[to.clone()]);   // (Windows then checks a program before it runs)
        if let Some(k) = lock(&self.d).msgs.get_mut(&r.g).and_then(|l| l.iter_mut().find(|k| k.m.id == r.id)) { k.path = to.display().to_string(); }
        self.touch(); self.save();
        self.tell(&r.g, &r.id, "done", r.size, r.size, "");
    }
    fn on_no(&self, p: &Arc<Peer>, x: &str, why: &str) {
        if let Some(d) = self.pipe_from_up(p, x) { lock(&self.pipe).remove(x); d.link.ctl(json!({ "t": "no", "x": x, "why": why })); return; }
        if lock(&self.recv).get(x).is_some_and(|r| r.peer == p.id) { self.ask(x, if why.is_empty() { "It is not there any more" } else { why }); }
    }
    /// stop a download you started
    fn cancel(&self, id: &str) {
        let Some((x, peer)) = lock(&self.recv).iter().find(|(_, r)| r.id == id).map(|(x, r)| (x.clone(), r.peer.clone())) else { return };
        if let Some(p) = self.peer(&peer) { p.link.ctl(json!({ "t": "stop", "x": x })); }
        self.fail(&x, "", "stop");
    }

    /* ---------- files: going out, and passing through ---------- */
    fn pipe_from_up(&self, p: &Peer, x: &str) -> Option<Arc<Peer>> { let d = lock(&self.pipe).get(x).filter(|q| q.up == p.id).map(|q| q.down.clone())?; self.peer(&d) }
    fn on_get(self: &Arc<Self>, p: &Arc<Peer>, x: String, g: &str, id: &str, hop: u64) {
        let no = |why: &str| { p.link.ctl(json!({ "t": "no", "x": x, "why": why })); };
        if !is_id(&x) || lock(&self.give).contains_key(&x) || lock(&self.pipe).contains_key(&x) { return; }
        let Some(gr) = self.group(g).filter(|g| Self::in_group(g, &p.id)) else { return no("") };
        let Some(k) = self.kept(g, id) else { return no("") };
        let Some(f) = k.m.file.clone() else { return no("") };
        let path = PathBuf::from(&k.path);
        if !k.path.is_empty() && std::fs::metadata(&path).is_ok_and(|m| m.is_file() && m.len() == f.s) {
            if lock(&self.give).len() >= 6 { return no("That PC is sending a lot already — try again in a moment"); }
            let gv = Arc::new(Give { peer: p.id.clone(), left: Mutex::new(WINDOW), more: Condvar::new(), stop: AtomicBool::new(false) });
            lock(&self.give).insert(x.clone(), gv.clone());
            let (me, p) = (self.clone(), p.clone());
            std::thread::spawn(move || {
                let r = Node::pour(&p, &x, &path, f.s, &gv);
                lock(&me.give).remove(&x);
                if gv.stop.load(Ordering::SeqCst) { return; }
                match r { Ok(()) => p.link.ctl(json!({ "t": "end", "x": x })), Err(why) => p.link.ctl(json!({ "t": "no", "x": x, "why": why })) };
            });
            return;
        }
        if k.m.from == self.me { return no("It was moved or removed on the PC that sent it"); }
        // not here: pass the question on, once
        let up = (hop > 0).then(|| self.peer(&k.m.from).filter(|u| u.id != p.id).or_else(|| self.linked(&gr, &[&p.id]).into_iter().next())).flatten();
        let Some(up) = up else { return no("The PC that sent it is not connected now. Try again when it is on") };
        if lock(&self.pipe).len() >= 20 { return no("That PC is busy — try again in a moment"); }
        lock(&self.pipe).insert(x.clone(), Pipe { down: p.id.clone(), up: up.id.clone() });
        if !up.link.ctl(json!({ "t": "get", "x": x, "g": g, "id": id, "hop": hop - 1 })) { lock(&self.pipe).remove(&x); no(""); }
    }
    fn pour(p: &Peer, x: &str, path: &Path, size: u64, gv: &Give) -> Result<(), String> {
        let mut f = std::fs::File::open(path).map_err(|_| "It can’t be opened on that PC")?;
        let key: Vec<u8> = (0..16).filter_map(|i| u8::from_str_radix(&x[i * 2..i * 2 + 2], 16).ok()).collect();
        let mut left = size;
        while left > 0 {
            {
                let mut n = lock(&gv.left);
                while *n == 0 {
                    if gv.stop.load(Ordering::SeqCst) { return Ok(()); }
                    let (g, t) = gv.more.wait_timeout(n, Duration::from_secs(60)).unwrap_or_else(|e| e.into_inner());
                    n = g; if t.timed_out() && *n == 0 { return Err("The other PC stopped answering".into()); }
                }
                *n -= 1;
            }
            if gv.stop.load(Ordering::SeqCst) { return Ok(()); }
            let want = (CHUNK as u64).min(left) as usize;
            let mut b = vec![0u8; 16 + want]; b[..16].copy_from_slice(&key);
            f.read_exact(&mut b[16..]).map_err(|_| "The file changed while it was sent")?;
            if !p.link.send(T_CHUNK, b) { return Err("The connection was lost".into()); }
            left -= want as u64;
        }
        Ok(())
    }
    fn on_ack(&self, p: &Arc<Peer>, x: &str) {
        let g = lock(&self.give).get(x).filter(|g| g.peer == p.id).cloned();
        if let Some(g) = g { let mut n = lock(&g.left); *n = (*n + 1).min(WINDOW); g.more.notify_one(); return; }
        let up = lock(&self.pipe).get(x).filter(|q| q.down == p.id).map(|q| q.up.clone());
        if let Some(u) = up.and_then(|u| self.peer(&u)) { u.link.ctl(json!({ "t": "ack", "x": x })); }
    }
    fn halt(g: &Give) { let _n = lock(&g.left); g.stop.store(true, Ordering::SeqCst); g.more.notify_all(); }
    fn on_stop(&self, p: &Arc<Peer>, x: &str) {
        let g = lock(&self.give).get(x).filter(|g| g.peer == p.id).cloned();
        if let Some(g) = g { return Self::halt(&g); }
        let mut pipes = lock(&self.pipe);
        if pipes.get(x).is_none_or(|q| q.down != p.id) { return; }
        let q = pipes.remove(x); drop(pipes);
        if let Some(u) = q.and_then(|q| self.peer(&q.up)) { u.link.ctl(json!({ "t": "stop", "x": x })); }
    }
    /// a PC is no longer connected: what ran with it stops, or goes on with another one
    fn gone(&self, id: &str) {
        for g in lock(&self.give).values().filter(|g| g.peer == id) { Self::halt(g); }
        let pipes: Vec<(String, Pipe)> = { let mut l = lock(&self.pipe); let k: Vec<String> = l.iter().filter(|(_, q)| q.up == id || q.down == id).map(|(x, _)| x.clone()).collect(); k.into_iter().filter_map(|x| l.remove(&x).map(|q| (x, q))).collect() };
        for (x, q) in pipes {
            if q.up == id { if let Some(d) = self.peer(&q.down) { d.link.ctl(json!({ "t": "no", "x": x, "why": "The PC that sent it is not connected any more" })); } }
            else if let Some(u) = self.peer(&q.up) { u.link.ctl(json!({ "t": "stop", "x": x })); }
        }
        let asks: Vec<String> = lock(&self.recv).iter().filter(|(_, r)| r.peer == id).map(|(x, _)| x.clone()).collect();
        for x in asks { self.ask(&x, "The connection was lost"); }
    }

    /* ---------- for the page ---------- */
    fn list(&self, g: &str) -> Value {
        let run: HashMap<String, (u64, u64)> = lock(&self.recv).values().map(|r| (r.id.clone(), (r.have, r.size))).collect();
        let d = lock(&self.d);
        json!(d.msgs.get(g).map(|l| l.iter().map(|k| {
            let here = !k.path.is_empty() && Path::new(&k.path).is_file();
            json!({ "id": k.m.id, "from": k.m.from, "name": k.m.name, "mine": k.m.from == self.me, "t": k.m.t, "text": k.m.text, "got": k.got,
                "file": k.m.file.as_ref().map(|f| json!({ "n": f.n, "s": f.s, "w": f.w, "h": f.h, "th": f.th, "here": here, "prog": torrent::is_program(&f.n), "run": run.get(&k.m.id).map(|r| r.0) })) })
        }).collect::<Vec<_>>()).unwrap_or_default())
    }
    fn groups(&self) -> Value {
        let on: HashSet<String> = lock(&self.peers).iter().filter(|p| p.link.is_alive()).map(|p| p.id.clone()).collect();
        let d = lock(&self.d);
        let mut l: Vec<(u64, Value)> = d.groups.iter().map(|g| {
            let m = d.msgs.get(&g.id);
            let last = m.and_then(|l| l.last());
            let t = last.map(|k| k.m.t).unwrap_or(g.at).max(g.at);
            (t, json!({ "id": g.id, "name": g.name, "t": t, "members": g.members.iter().map(|m| json!({ "id": m.id, "name": m.name, "me": m.id == self.me, "on": m.id == self.me || on.contains(&m.id) })).collect::<Vec<_>>(),
                "last": last.map(|k| json!({ "name": k.m.name, "mine": k.m.from == self.me, "text": if k.m.text.is_empty() { k.m.file.as_ref().map(|f| f.n.clone()).unwrap_or_default() } else { k.m.text.chars().take(120).collect() }, "file": k.m.file.is_some() })),
                // (what came in, and when: the page counts what you have not seen)
                "in": m.map(|l| l.iter().rev().filter(|k| k.m.from != self.me).take(100).map(|k| k.at).collect::<Vec<_>>()).unwrap_or_default() }))
        }).collect();
        l.sort_by_key(|x| std::cmp::Reverse(x.0));
        json!(l.into_iter().map(|x| x.1).collect::<Vec<_>>())
    }
}

/* =================== in the book =================== */
static NODE: Lazy<Arc<Node>> = Lazy::new(|| {
    let (me, name) = remote::who();
    Node::new(me, name, util::data_file("chat.json"), Box::new(|| dirs::download_dir().unwrap_or_else(|| util::data_dir().join("chat"))), Box::new(|ev, v| {
        // away from the book: Windows tells you (a catch-up of old messages stays quiet)
        if let Some(a) = util::APP.get() {
            let front = shell::main_window(a).map(|w| w.is_focused().unwrap_or(false)).unwrap_or(false);
            if !front {
                if ev == "chat:msg" && v["mine"] != true && v["old"] != true { shell::notify(a, &format!("{} · {}", v["name"].as_str().unwrap_or(""), v["group"].as_str().unwrap_or("")), &format!("{}{}", if v["file"] == true { "Sent a file: " } else { "" }, v["text"].as_str().unwrap_or(""))); }
                if ev == "chat:new" { shell::notify(a, "New remote chat", &format!("{} made the chat “{}”", v["by"].as_str().unwrap_or(""), v["name"].as_str().unwrap_or(""))); }
            }
        }
        util::emit(ev, v);
    }))
});
/// until when the page counts as open (it says so every few seconds), and as showing a conversation
static OPEN: AtomicU64 = AtomicU64::new(0);
static TALK: AtomicU64 = AtomicU64::new(0);
/// what went wrong with a PC the last time, in words
static NOTE: Lazy<Mutex<HashMap<String, String>>> = Lazy::new(Default::default);
static DUE: Lazy<Mutex<HashMap<String, (Instant, u32, bool)>>> = Lazy::new(Default::default);   // next try, how often it failed, trying now
static STOP: AtomicBool = AtomicBool::new(false);

/// a paired PC connected to this one for the chat (remote.rs checked who it is)
pub fn incoming(s: TcpStream, r: Seal, w: Seal, id: String, name: String) { lock(&NOTE).remove(&id); NODE.attach(s, r, w, id, name, true); }
/// it was just reached in Remote, or paired again: the chat does not wait for its next turn
pub fn again(id: &str) { lock(&NOTE).remove(id); if let Some(e) = lock(&DUE).get_mut(id) { e.0 = Instant::now(); e.1 = 0; } }
/// it is no longer paired
pub fn drop_peer(id: &str) { let l: Vec<_> = lock(&NODE.peers).iter().filter(|p| p.id == id).cloned().collect(); for p in l { p.link.close(); } }
/// "Allow connections" was switched off, or the chat itself
pub fn close(all: bool) { let l: Vec<_> = lock(&NODE.peers).iter().filter(|p| all || p.incoming).cloned().collect(); for p in l { p.link.close(); } }

pub fn setup() {
    let _ = std::thread::Builder::new().name("twb-chat".into()).spawn(|| {
        std::thread::sleep(Duration::from_secs(6));   // (the book's start goes first)
        let mut ping = Instant::now();
        while !STOP.load(Ordering::SeqCst) {
            std::thread::sleep(Duration::from_secs(2));
            NODE.save();
            if ping.elapsed() > Duration::from_secs(15) { ping = Instant::now(); let l: Vec<_> = lock(&NODE.peers).clone(); for p in l { p.link.nudge(json!({ "t": "ping" })); } }
            if !remote::chat_on() { continue; }
            let open = util::now_ms() < OPEN.load(Ordering::Relaxed);
            for id in remote::chat_known() {
                if id == NODE.me || NODE.online(&id) { continue; }
                // soon when you look at the chat or share one, else only now and then
                let near = open || lock(&NODE.d).groups.iter().any(|g| Node::in_group(g, &id));
                {
                    let mut due = lock(&DUE);
                    let e = due.entry(id.clone()).or_insert((Instant::now(), 0, false));
                    if e.2 || e.0 > Instant::now() { continue; }
                    e.2 = true;
                }
                std::thread::spawn(move || {
                    let began = Instant::now();
                    let r = remote::chat_dial(&id, near);
                    let ok = r.is_ok();
                    {
                        let mut due = lock(&DUE);
                        // (paired again while this was going on: once more right away)
                        let anew = due.get(&id).is_some_and(|e| e.0 > began);
                        let fails = if ok || anew { 0 } else { due.get(&id).map(|e| e.1 + 1).unwrap_or(1) };
                        let wait = if near { (10 * fails as u64).clamp(5, 60) } else { 180 };
                        due.insert(id.clone(), (Instant::now() + Duration::from_secs(wait), fails, false));
                    }
                    match r {
                        Ok((s, r, w, name)) => { lock(&NOTE).remove(&id); NODE.attach(s, r, w, id, name, false); }
                        Err(e) => { let was = lock(&NOTE).insert(id, e.clone()); if was.as_deref() != Some(&e) { NODE.changed(); } }
                    }
                });
            }
        }
    });
}
pub fn shutdown() { STOP.store(true, Ordering::SeqCst); NODE.save(); close(true); }
/// files dropped on the book while a conversation is open: they are for it
pub fn dropped(paths: &[PathBuf]) -> bool {
    if util::now_ms() > TALK.load(Ordering::Relaxed) { return false; }
    let l = about(paths);
    util::emit("chat:drop", json!(l));
    true
}
/// name, size and a preview of files before they are sent
fn about(paths: &[PathBuf]) -> Vec<Value> {
    paths.iter().take(30).map(|p| { let md = std::fs::metadata(p).ok(); json!({ "path": p.display().to_string(), "n": p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(), "s": md.as_ref().map(|m| m.len()).unwrap_or(0), "dir": md.is_some_and(|m| m.is_dir()), "th": preview(p).2 }) }).collect()
}

/* ---------- commands ---------- */
async fn work<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> Result<T, String> { tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string()) }
#[tauri::command]
pub async fn chat_state() -> Result<Value, String> {
    work(|| {
        let note = lock(&NOTE).clone();
        let pcs: Vec<Value> = remote::chat_pcs().into_iter().filter(|p| p.0 != NODE.me).map(|(id, name, known)| json!({ "on": NODE.online(&id), "known": known, "note": note.get(&id), "id": id, "name": name })).collect();
        json!({ "me": { "id": NODE.me, "name": NODE.name }, "enabled": remote::chat_on(), "hosting": remote::hosting(), "pcs": pcs, "groups": NODE.groups() })
    }).await
}
#[tauri::command]
pub async fn chat_list(g: String) -> Result<Value, String> { work(move || NODE.list(&g)).await }
/// the page is open (`talk`: with a conversation on it)
#[tauri::command]
pub fn chat_here(talk: bool) {
    let n = util::now_ms();
    if n > OPEN.load(Ordering::Relaxed) { lock(&DUE).values_mut().for_each(|e| if !e.2 { e.0 = Instant::now(); e.1 = 0; }); }
    OPEN.store(n + 15_000, Ordering::Relaxed);
    TALK.store(if talk { n + 15_000 } else { 0 }, Ordering::Relaxed);
}
#[tauri::command]
pub async fn chat_make(name: String, ids: Vec<String>) -> Result<String, String> {
    work(move || { let all = remote::chat_pcs(); NODE.make(&name, ids.iter().filter_map(|i| all.iter().find(|p| p.0 == *i)).map(|p| Member { id: p.0.clone(), name: p.1.clone() }).collect()) }).await?
}
#[tauri::command]
pub async fn chat_leave(g: String) -> Result<bool, String> { work(move || NODE.leave(&g)).await }
#[tauri::command]
pub async fn chat_send(g: String, text: String, files: Vec<String>) -> Result<usize, String> {
    if files.len() > 30 { return Err("No more than 30 files at a time".into()); }
    work(move || NODE.send(&g, &text, &files.iter().map(PathBuf::from).collect::<Vec<_>>())).await?
}
#[tauri::command]
pub async fn chat_get(g: String, id: String) -> Result<(), String> { work(move || NODE.get(&g, &id)).await? }
#[tauri::command]
pub async fn chat_stop(id: String) -> Result<(), String> { work(move || NODE.cancel(&id)).await }
/// open a file of the chat (a program is shown in its folder, not started)
#[tauri::command]
pub async fn chat_open(g: String, id: String, folder: bool) -> Result<(), String> {
    work(move || {
        let p = NODE.kept(&g, &id).map(|k| k.path).filter(|p| !p.is_empty() && Path::new(p).is_file()).ok_or("It was moved or removed on this PC")?;
        if folder || torrent::is_program(&p) { util::shell_open("explorer.exe", &format!("/select,\"{p}\"")) } else { util::shell_open(&p, "") }
    }).await?
}
#[tauri::command]
pub async fn chat_pick(app: AppHandle) -> Result<Vec<Value>, String> {
    let _g = util::single("dialog")?;
    let d = app.dialog().file().set_title("Choose the files to send");
    work(move || about(&d.blocking_pick_files().unwrap_or_default().into_iter().filter_map(|f| f.into_path().ok()).collect::<Vec<_>>())).await
}
/// a picture pasted in the text box: kept in the book's own folder until it is sent and fetched
#[tauri::command]
pub async fn chat_paste(data: String) -> Result<Value, String> {
    work(move || {
        let b = base64::engine::general_purpose::STANDARD.decode(data.as_bytes()).map_err(|_| "That is not a picture")?;
        let ext = match image::guess_format(&b) { Ok(image::ImageFormat::Png) => "png", Ok(image::ImageFormat::Jpeg) => "jpg", Ok(image::ImageFormat::WebP) => "webp", _ => return Err("That is not a picture the book knows".to_string()) };
        let dir = util::data_dir().join("chat");
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let p = free_name(&dir, &format!("picture-{}.{ext}", util::now_ms()));
        std::fs::write(&p, &b).map_err(|e| e.to_string())?;
        Ok(about(&[p]).remove(0))
    }).await?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;
    fn node(base: &Path, n: &str) -> Arc<Node> {
        let dir = base.join(n); std::fs::create_dir_all(dir.join("dl")).unwrap();
        let dl = dir.join("dl");
        Node::new(new_id(), n.into(), dir.join("chat.json"), Box::new(move || dl.clone()), Box::new(|e, v| if v["state"] == "fail" { println!("{e}: {v}") }))
    }
    /// two of them on a real (local) connection, with the same encryption as in the book
    fn join(a: &Arc<Node>, b: &Arc<Node>) {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let c = TcpStream::connect(l.local_addr().unwrap()).unwrap();
        let (s, _) = l.accept().unwrap();
        let k = remote::rand_bytes(32);
        let (a2, b2, ka) = (a.clone(), b.clone(), k.clone());
        let (ai, an, bi, bn) = (a.me.clone(), a.name.clone(), b.me.clone(), b.name.clone());
        std::thread::spawn(move || a2.attach(c, Seal::new(&ka, b"h2c"), Seal::new(&ka, b"c2h"), bi, bn, false));
        std::thread::spawn(move || b2.attach(s, Seal::new(&k, b"c2h"), Seal::new(&k, b"h2c"), ai, an, true));
        until("connected", || a.online(&b.me) && b.online(&a.me));
    }
    fn part(a: &Arc<Node>, b: &Arc<Node>) { a.peer(&b.me).unwrap().link.close(); until("apart", || !a.online(&b.me) && !b.online(&a.me)); }
    fn until(what: &str, f: impl Fn() -> bool) { let t = Instant::now(); while !f() { assert!(t.elapsed() < Duration::from_secs(15), "waited too long for: {what}"); std::thread::sleep(Duration::from_millis(10)); } }
    fn m(n: &Arc<Node>) -> Member { Member { id: n.me.clone(), name: n.name.clone() } }
    fn texts(n: &Node, g: &str) -> Vec<String> { lock(&n.d).msgs.get(g).map(|l| l.iter().map(|k| if k.m.text.is_empty() { k.m.file.as_ref().unwrap().n.clone() } else { k.m.text.clone() }).collect()).unwrap_or_default() }
    fn id_of(n: &Node, g: &str, name: &str) -> String { lock(&n.d).msgs[g].iter().find(|k| k.m.file.as_ref().is_some_and(|f| f.n == name)).unwrap().m.id.clone() }

    /// A is connected to B and C; B and C only know each other through A
    #[test]
    fn three_pcs_talk() {
        let base = std::env::temp_dir().join(format!("twb-chat-{}", std::process::id()));
        let (a, b, c) = (node(&base, "A"), node(&base, "B"), node(&base, "C"));
        join(&a, &b); join(&a, &c);
        let g = a.make("Home", vec![m(&b), m(&c)]).unwrap();
        until("the group everywhere", || b.group(&g).is_some() && c.group(&g).is_some());
        a.send(&g, "hello", &[]).unwrap();
        until("hello at both", || texts(&b, &g) == ["hello"] && texts(&c, &g) == ["hello"]);
        b.send(&g, "from B\nline two", &[]).unwrap();
        until("B's words reach C through A", || texts(&c, &g).len() == 2);
        assert_eq!(texts(&c, &g)[1], "from B\nline two");
        until("B knows that C has it", || lock(&b.d).msgs[&g][1].got.contains(&c.me));
        // a file from B, fetched by C through A: nothing stays on A
        let body: Vec<u8> = (0..9_000_001u32).map(|i| (i.wrapping_mul(2654435761) >> 11) as u8).collect();
        let f = base.join("big file.bin"); std::fs::write(&f, &body).unwrap();
        let empty = base.join("empty.txt"); std::fs::write(&empty, b"").unwrap();
        let pic = base.join("pic.png"); image::RgbaImage::from_fn(900, 500, |x, y| image::Rgba([x as u8, y as u8, 90, 255])).save(&pic).unwrap();
        assert_eq!(b.send(&g, "look", &[f.clone(), empty, pic]).unwrap(), 4);
        until("four more at C", || texts(&c, &g).len() == 6);
        assert!(!base.join("C").join("dl").join("big file.bin").exists(), "nothing lands by itself");
        for n in ["big file.bin", "empty.txt", "pic.png"] { c.get(&g, &id_of(&c, &g, n)).unwrap(); }
        for n in ["big file.bin", "empty.txt", "pic.png"] { until(n, || c.kept(&g, &id_of(&c, &g, n)).is_some_and(|k| !k.path.is_empty())); }
        assert!(std::fs::read(base.join("C").join("dl").join("big file.bin")).unwrap() == body, "the file differs");
        assert!(std::fs::read_to_string(format!("{}:Zone.Identifier", base.join("C").join("dl").join("big file.bin").display())).unwrap().contains("ZoneId=3"));
        assert_eq!(std::fs::read_dir(base.join("A").join("dl")).unwrap().count(), 0, "a file that only passes through is not kept");
        until("nothing left running", || lock(&a.pipe).is_empty() && lock(&b.give).is_empty() && lock(&c.recv).is_empty());
        let k = c.kept(&g, &id_of(&c, &g, "pic.png")).unwrap().m.file.unwrap();
        assert!((k.w, k.h) == (900, 500) && k.th.len() > 100);
        // the same one again gets a name of its own (A fetches it from B)
        std::fs::write(base.join("A").join("dl").join("big file.bin"), b"mine").unwrap();
        a.get(&g, &id_of(&a, &g, "big file.bin")).unwrap();
        until("A has it", || base.join("A").join("dl").join("big file (2).bin").exists());
        assert_eq!(std::fs::read(base.join("A").join("dl").join("big file.bin")).unwrap(), b"mine");
        // C is off: it catches up later, in the right order
        part(&a, &c);
        a.send(&g, "one", &[]).unwrap(); b.send(&g, "two", &[]).unwrap();
        until("two at A", || texts(&a, &g).len() == 8);
        c.send(&g, "three, written while away", &[]).unwrap();
        join(&a, &c);
        until("all of them everywhere", || [&a, &b, &c].iter().all(|n| texts(n, &g).len() == 9));
        assert_eq!(texts(&a, &g), texts(&c, &g)); assert_eq!(texts(&b, &g), texts(&c, &g));
        // the sender is off and its file is not here: a clear no, and no half file
        b.send(&g, "", &[f.clone()]).unwrap(); until("offered", || texts(&c, &g).len() == 10);
        let last = lock(&c.d).msgs[&g].last().unwrap().m.id.clone();
        std::fs::remove_file(&f).unwrap();
        c.get(&g, &last).unwrap(); until("refused", || lock(&c.recv).is_empty());
        assert!(c.kept(&g, &last).unwrap().path.is_empty());
        assert!(!std::fs::read_dir(base.join("C").join("dl")).unwrap().flatten().any(|e| e.file_name().to_string_lossy().ends_with(".part")));
        // saved, and read again
        c.save(); let again = Node::new(c.me.clone(), "C".into(), c.file.clone(), Box::new(PathBuf::new), Box::new(|_, _| {}));
        assert_eq!(texts(&again, &g), texts(&c, &g));
        // leaving while another one is off: it hears about it later, and the group does not come back
        part(&a, &b);
        assert!(b.leave(&g) && b.group(&g).is_none());
        join(&a, &b);
        until("B is out at A and C", || [&a, &c].iter().all(|n| n.group(&g).unwrap().members.len() == 2));
        assert!(b.group(&g).is_none());
        a.send(&g, "without B", &[]).unwrap(); until("at C", || texts(&c, &g).last().unwrap() == "without B");
        assert!(texts(&b, &g).is_empty());
        for n in [&a, &b, &c] { for p in lock(&n.peers).clone() { p.link.close(); } }
        std::thread::sleep(Duration::from_millis(200));
        let _ = std::fs::remove_dir_all(&base);
    }
    /// a PC that is paired but not in a group can't write in it, read it or fetch from it; bad names stay harmless
    #[test]
    fn outsiders_stay_out() {
        let base = std::env::temp_dir().join(format!("twb-chat-x-{}", std::process::id()));
        let (a, b, x) = (node(&base, "A"), node(&base, "B"), node(&base, "X"));
        join(&a, &b); join(&a, &x);
        let g = a.make("", vec![m(&b)]).unwrap();
        assert_eq!(a.group(&g).unwrap().name, "B");
        let f = base.join("secret.txt"); std::fs::write(&f, b"secret").unwrap();
        a.send(&g, "only us", &[f]).unwrap(); until("B has it", || texts(&b, &g).len() == 2);
        // X learnt the group's number somehow
        let mut gr = a.group(&g).unwrap(); gr.members.push(m(&x)); gr.rev = 9;
        lock(&x.d).groups.push(gr.clone());
        let p = x.peer(&a.me).unwrap();
        p.link.ctl(json!({ "t": "group", "group": gr }));
        p.link.ctl(json!({ "t": "ids", "g": g, "ids": [] }));
        let id = id_of(&a, &g, "secret.txt");
        p.link.ctl(json!({ "t": "get", "x": new_id(), "g": g, "id": id, "hop": 1 }));
        x.send(&g, "let me in", &[]).unwrap();
        std::thread::sleep(Duration::from_millis(400));
        assert_eq!((texts(&a, &g).len(), a.group(&g).unwrap().members.len(), texts(&x, &g)), (2, 2, vec!["let me in".to_string()]));
        // B may write, but a name can't be a path and a message can't be made to look like yours
        let evil = Msg { id: new_id(), g: g.clone(), from: b.me.clone(), name: "A".into(), t: u64::MAX, text: String::new(), file: Some(FileInfo { n: r"..\..\Windows\evil.exe".into(), s: 5, w: 0, h: 0, th: "\"><script>".into() }) };
        let q = b.peer(&a.me).unwrap();
        q.link.ctl(json!({ "t": "msg", "m": evil }));
        q.link.ctl(json!({ "t": "msg", "m": Msg { id: new_id(), from: a.me.clone(), text: "I am A".into(), file: None, ..evil.clone() } }));
        until("the file is offered", || texts(&a, &g).len() == 3);
        let k = lock(&a.d).msgs[&g].last().unwrap().clone();
        let n = k.m.file.as_ref().unwrap();
        assert!(!n.n.contains(['\\', '/']) && n.th.is_empty() && k.m.name == "B" && k.m.t <= util::now_ms() + 5 * 60_000, "{:?}", k.m);
        std::thread::sleep(Duration::from_millis(100)); assert_eq!(texts(&a, &g).len(), 3);
        for n in [&a, &b, &x] { for p in lock(&n.peers).clone() { p.link.close(); } }
        std::thread::sleep(Duration::from_millis(200));
        let _ = std::fs::remove_dir_all(&base);
    }
}
