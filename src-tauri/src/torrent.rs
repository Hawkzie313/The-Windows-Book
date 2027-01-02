//! Torrent (Software › Torrent): the book's own torrent downloader.
//!
//! The BitTorrent part is librqbit (Apache-2.0), built into the book: no other program, no ads.
//! The engine only runs while something downloads or shares (or the page needs it) and stops itself a minute later;
//! what is on the list is kept in torrent\ in the book's data folder, so downloads carry on after a restart.
//!
//! - look at a magnet link, a .torrent link or a .torrent file first (names and sizes), choose the files and the folder, then start
//! - the names inside a torrent are made safe before anything touches the disk (see Store)
//! - finished files carry Windows' "came from the internet" mark, so SmartScreen and antivirus check programs in them

use crate::{shell, util};
use anyhow::Context;
use librqbit::{
    dht, limits::LimitsConfig, storage::{filesystem::FilesystemStorageFactory, BoxStorageFactory, StorageFactory, StorageFactoryExt, TorrentStorage},
    AddTorrent, AddTorrentOptions, AddTorrentResponse, DhtSessionConfig, ListenerMode, ListenerOptions, ManagedTorrent, ManagedTorrentShared,
    Session, SessionOptions, SessionPersistenceConfig, TorrentMetadata, TorrentStatsState,
};
use once_cell::sync::Lazy;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::num::NonZeroU32;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use std::time::{Duration, Instant};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

type Handle = Arc<ManagedTorrent>;

/* ---------- safe names on the disk ---------- */
/// one part of a path from a torrent, as a name Windows can use (never a drive, never "..")
pub(crate) fn safe_part(p: &str) -> String {
    let mut s: String = p.chars().map(|c| if "<>:\"/\\|?*".contains(c) || (c as u32) < 32 { '_' } else { c }).collect();
    if s.chars().count() > 180 {
        // keep the ending (.mkv) of a very long name
        let ext = Path::new(&s).extension().map(|e| e.to_string_lossy().to_string()).filter(|e| e.len() < 12).map(|e| format!(".{e}")).unwrap_or_default();
        s = s.chars().take(170).collect::<String>() + &ext;
    }
    let s = s.trim_end_matches(['.', ' ']).trim_start().to_string();
    let stem = s.split('.').next().unwrap_or("").trim().to_uppercase();
    let dev = ["CON", "PRN", "AUX", "NUL"].contains(&stem.as_str()) || ((stem.starts_with("COM") || stem.starts_with("LPT")) && stem.len() == 4 && stem.ends_with(|c: char| c.is_ascii_digit()));
    if s.is_empty() { "_".into() } else if dev { format!("_{s}") } else { s }
}
fn safe_rel(p: &Path) -> PathBuf {
    let raw = p.to_string_lossy();
    let parts: Vec<String> = raw.split(['/', '\\']).filter(|x| !x.is_empty()).map(safe_part).collect();
    if parts.is_empty() { PathBuf::from("_") } else { parts.iter().collect() }
}
/// every file of a torrent: where it goes under the torrent's folder (None = padding, never on the disk)
fn rel_paths(m: &TorrentMetadata) -> Vec<Option<PathBuf>> {
    let mut seen = HashSet::new();
    m.file_infos.iter().enumerate().map(|(i, f)| {
        if f.attrs.padding { return None; }
        let mut p = safe_rel(&f.relative_filename);
        if !seen.insert(p.to_string_lossy().to_lowercase()) {
            let n = format!("{} {}", i + 1, p.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default());
            p.set_file_name(n);
            seen.insert(p.to_string_lossy().to_lowercase());
        }
        Some(p)
    }).collect()
}

/// where the downloaded pieces go: like librqbit's own file storage, but with safe names, and a file is only made
/// once something is written to it (files you did not choose never appear)
#[derive(Clone, Copy)]
struct StoreFactory;
struct Slot { path: Option<PathBuf>, file: RwLock<Option<File>> }
struct Store { files: Vec<Slot> }
impl StorageFactory for StoreFactory {
    type Storage = Store;
    fn create(&self, shared: &ManagedTorrentShared, m: &TorrentMetadata) -> anyhow::Result<Store> {
        let dir = shared_dir(shared, m);
        Ok(Store { files: rel_paths(m).into_iter().map(|p| Slot { path: p.map(|p| dir.join(p)), file: RwLock::new(None) }).collect() })
    }
    // librqbit only remembers torrents over a restart when they are kept as plain files — these are
    fn is_type_id(&self, t: std::any::TypeId) -> bool { t == std::any::TypeId::of::<Self>() || t == std::any::TypeId::of::<FilesystemStorageFactory>() }
    fn clone_box(&self) -> BoxStorageFactory { self.boxed() }
}
/// the folder of a torrent (librqbit keeps it to itself; the session's database has it by info hash)
static DIRS: Lazy<Mutex<HashMap<String, PathBuf>>> = Lazy::new(|| Mutex::new(HashMap::new()));
fn shared_dir(shared: &ManagedTorrentShared, _m: &TorrentMetadata) -> PathBuf {
    let h = shared.info_hash.as_string();
    DIRS.lock().ok().and_then(|d| d.get(&h).cloned()).unwrap_or_else(|| default_dir().join(h))
}
impl Slot {
    fn open(&self, make: bool) -> anyhow::Result<()> {
        let Some(p) = &self.path else { return Ok(()) };
        if self.file.read().map_err(|_| anyhow::anyhow!("busy"))?.is_some() { return Ok(()); }
        let mut g = self.file.write().map_err(|_| anyhow::anyhow!("busy"))?;
        if g.is_some() { return Ok(()); }
        if make { if let Some(d) = p.parent() { std::fs::create_dir_all(d).with_context(|| format!("can't make the folder {}", d.display()))?; } }
        let new = make && !p.exists();
        let f = std::fs::OpenOptions::new().read(true).write(true).create(make).truncate(false).open(p).with_context(|| format!("can't open {}", p.display()))?;
        if new { sparse(&f); }
        *g = Some(f);
        Ok(())
    }
    fn with<R>(&self, make: bool, f: impl FnOnce(&File) -> std::io::Result<R>) -> anyhow::Result<R> {
        self.open(make)?;
        let g = self.file.read().map_err(|_| anyhow::anyhow!("busy"))?;
        Ok(f(g.as_ref().context("the file is closed")?)?)
    }
}
/// pieces arrive in any order: without this Windows would first write zeros up to the place of each piece
fn sparse(f: &File) {
    use std::os::windows::io::AsRawHandle;
    unsafe { let _ = windows::Win32::System::IO::DeviceIoControl(windows::Win32::Foundation::HANDLE(f.as_raw_handle()), windows::Win32::System::Ioctl::FSCTL_SET_SPARSE, None, 0, None, 0, None, None); }
}
impl TorrentStorage for Store {
    fn init(&mut self, _s: &ManagedTorrentShared, m: &TorrentMetadata) -> anyhow::Result<()> {
        // an empty file has no piece that would ever make it
        for (s, i) in self.files.iter().zip(m.file_infos.iter()) { if i.len == 0 && s.path.is_some() { s.open(true)?; } }
        Ok(())
    }
    fn pread_exact(&self, id: usize, mut at: u64, buf: &mut [u8]) -> anyhow::Result<()> {
        use std::os::windows::fs::FileExt;
        self.files.get(id).context("no such file")?.with(false, |f| {
            let mut b = buf;
            while !b.is_empty() {
                let n = f.seek_read(b, at)?;
                if n == 0 { return Err(std::io::ErrorKind::UnexpectedEof.into()); }
                at += n as u64; b = &mut b[n..];
            }
            Ok(())
        })
    }
    fn pwrite_all(&self, id: usize, mut at: u64, buf: &[u8]) -> anyhow::Result<()> {
        use std::os::windows::fs::FileExt;
        self.files.get(id).context("no such file")?.with(true, |f| {
            let mut b = buf;
            while !b.is_empty() {
                let n = f.seek_write(b, at)?;
                if n == 0 { return Err(std::io::ErrorKind::WriteZero.into()); }
                at += n as u64; b = &b[n..];
            }
            Ok(())
        })
    }
    // removing is done by the book itself (to the Recycle Bin)
    fn remove_file(&self, _: usize, _: &Path) -> anyhow::Result<()> { Ok(()) }
    fn remove_directory_if_empty(&self, _: &Path) -> anyhow::Result<()> { Ok(()) }
    fn ensure_file_length(&self, id: usize, len: u64) -> anyhow::Result<()> { self.files.get(id).context("no such file")?.with(true, |f| f.set_len(len)) }
    fn take(&self) -> anyhow::Result<Box<dyn TorrentStorage>> {
        Ok(Box::new(Store { files: self.files.iter().map(|s| Slot { path: s.path.clone(), file: RwLock::new(s.file.write().ok().and_then(|mut f| f.take())) }).collect() }))
    }
}

/* ---------- settings and the list (torrents.json) ---------- */
fn default_dir() -> PathBuf { dirs::download_dir().unwrap_or_else(|| dirs::home_dir().unwrap_or_default().join("Downloads")) }
fn def_cfg() -> Value { json!({ "dir": default_dir().display().to_string(), "down": 0, "up": 0, "after": "stop", "max": 3, "maxup": 0, "total": 0, "downU": "KB", "upU": "KB", "port": false, "portno": 0, "ask": true, "awake": true }) }
/// gone: what torrents you took off the list had downloaded and shared (they still count in the totals)
struct Kept { cfg: Value, items: Map<String, Value>, gone: (u64, u64), dirty: bool }
static KEPT: Lazy<Mutex<Kept>> = Lazy::new(|| {
    let v = std::fs::read_to_string(util::data_file("torrents.json")).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or(Value::Null);
    let mut cfg = def_cfg();
    if let (Some(c), Some(o)) = (cfg.as_object_mut(), v["cfg"].as_object()) { for (k, x) in o { if c.contains_key(k) { c.insert(k.clone(), x.clone()); } } }
    let items = v["items"].as_object().cloned().unwrap_or_default();
    if let Ok(mut d) = DIRS.lock() { for (h, i) in &items { if let Some(p) = i["dir"].as_str() { d.insert(h.clone(), PathBuf::from(p)); } } }
    let n = |k: &str| v["gone"][k].as_u64().unwrap_or(0);
    Mutex::new(Kept { cfg, items, gone: (n("down"), n("up")), dirty: false })
});
fn cfg() -> Value { KEPT.lock().map(|k| k.cfg.clone()).unwrap_or_else(|_| def_cfg()) }
pub(crate) fn save() {
    let Ok(mut k) = KEPT.lock() else { return };
    k.dirty = false;
    let _ = util::write_atomic(&util::data_file("torrents.json"), json!({ "cfg": k.cfg, "items": k.items, "gone": { "down": k.gone.0, "up": k.gone.1 } }).to_string().as_bytes());
}
fn patch(h: &str, f: impl FnOnce(&mut Value)) { if let Ok(mut k) = KEPT.lock() { if let Some(i) = k.items.get_mut(h) { f(i); k.dirty = true; } } }
fn run_wanted(i: &Value) -> bool { i["run"].as_bool() == Some(true) }
fn finished(i: &Value) -> bool { i["doneAt"].as_u64().is_some() }

/// still has a place in the queue (a paused one keeps it, a stopped one gives it up)
fn queued(i: &Value) -> bool { !finished(i) && i["off"].as_str() != Some("stop") }

/* ---------- the queue: who downloads now, who waits ---------- */
/// everything that is not finished gets its number, 1, 2, 3… (a new one comes last); returns them in that order
fn renumber(items: &mut Map<String, Value>) -> Vec<String> {
    let mut l: Vec<(u64, u64, String)> = items.iter().filter(|(_, i)| queued(i)).map(|(h, i)| (i["pos"].as_u64().filter(|p| *p > 0).unwrap_or(u64::MAX), i["added"].as_u64().unwrap_or(0), h.clone())).collect();
    l.sort();
    for i in items.values_mut() { if !queued(i) && !i["pos"].is_null() { i["pos"] = Value::Null; } }
    for (n, (_, _, h)) in l.iter().enumerate() { if items[h]["pos"].as_u64() != Some(n as u64 + 1) { items[h]["pos"] = json!(n + 1); } }
    l.into_iter().map(|x| x.2).collect()
}
/// whose turn it is: the first `down` downloads and the first `up` finished ones that are shared, and no more than `total`
/// together (0 = no limit). Downloads go first. One that gets nothing for a while (stuck) does not hold up the rest
fn turn(order: &[(String, bool)], seeds: &[String], down: u64, up: u64, total: u64) -> HashSet<String> {
    let n = |x: u64| if x == 0 { u64::MAX } else { x };
    let (mut down, mut up, mut all) = (n(down), n(up), n(total));
    let mut out = HashSet::new();
    for (h, stuck) in order { if *stuck { out.insert(h.clone()); } else if down > 0 && all > 0 { out.insert(h.clone()); down -= 1; all -= 1; } }
    for h in seeds { if up > 0 && all > 0 { out.insert(h.clone()); up -= 1; all -= 1; } }
    out
}
/// what each download had when it last got something
static MOVED: Lazy<Mutex<HashMap<String, (u64, Instant)>>> = Lazy::new(|| Mutex::new(HashMap::new()));
const STUCK: Duration = Duration::from_secs(60);
fn turns() -> (Vec<String>, HashSet<String>) {
    let Ok(mut k) = KEPT.lock() else { return Default::default() };
    let (max, maxup, total) = (k.cfg["max"].as_u64().unwrap_or(3), k.cfg["maxup"].as_u64().unwrap_or(0), k.cfg["total"].as_u64().unwrap_or(0));
    let mut l: Vec<String> = renumber(&mut k.items).into_iter().filter(|h| run_wanted(&k.items[h]) && k.items[h]["state"].as_str() != Some("error")).collect();
    // the finished ones you share: the one that finished first goes first
    let mut seeds: Vec<(u64, String)> = k.items.iter().filter(|(_, i)| finished(i) && run_wanted(i) && i["state"].as_str() != Some("error")).map(|(h, i)| (i["doneAt"].as_u64().unwrap_or(0), h.clone())).collect();
    seeds.sort();
    let seeds: Vec<String> = seeds.into_iter().map(|x| x.1).collect();
    drop(k);
    let m = MOVED.lock().map(|m| m.clone()).unwrap_or_default();
    let now = turn(&l.iter().map(|h| (h.clone(), m.get(h).is_some_and(|x| x.1.elapsed() > STUCK))).collect::<Vec<_>>(), &seeds, max, maxup, total);
    l.extend(seeds);
    (l, now)
}
/// start the ones whose turn it is, let the others wait; returns the ones that could not start, and why
async fn schedule(s: &Arc<Session>) -> Vec<(String, String)> {
    let (order, now) = turns();
    let mut bad = vec![];
    for h in order {
        let Some(t) = find(s, &h) else { continue };
        if matches!(t.stats().state, TorrentStatsState::Error) { continue; }
        if now.contains(&h) && t.is_paused() {
            if let Err(e) = s.unpause(&t).await { if t.is_paused() { patch(&h, |i| i["run"] = json!(false)); bad.push((h, say(&e))); } }
        } else if !now.contains(&h) && !t.is_paused() { let _ = s.pause(&t).await; }
    }
    bad
}

/* ---------- the engine ---------- */
static ENGINE: Lazy<tokio::sync::Mutex<Option<Arc<Session>>>> = Lazy::new(|| tokio::sync::Mutex::new(None));
static WATCHING: AtomicBool = AtomicBool::new(false);
/// how many are downloading (the number on the chapter's button)
static LOADING: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
/// when the page (or a button on it) last needed the engine
static USED: AtomicU64 = AtomicU64::new(0);
fn used() { USED.store(util::now_ms(), Ordering::Relaxed); }
fn kbs(v: &Value) -> Option<NonZeroU32> { v.as_f64().filter(|x| *x > 0.0).and_then(|x| NonZeroU32::new((x * 1024.0).clamp(1024.0, 4e9) as u32)) }

async fn engine() -> Result<Arc<Session>, String> {
    used();
    let mut g = ENGINE.lock().await;
    if let Some(s) = g.as_ref() { return Ok(s.clone()); }
    let c = cfg();
    let dir = util::data_dir().join("torrent");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let port = c["port"].as_bool() == Some(true);
    let no = c["portno"].as_u64().unwrap_or(0) as u16;
    let opts = |no: u16| SessionOptions {
        dht: Some(DhtSessionConfig { bootstrap_addrs: None, port: None, persistence: Some(dht::DhtPersistenceConfig { dump_interval: Some(Duration::from_secs(300)), config_filename: Some(dir.join("dht.json")) }) }),
        fastresume: true,
        persistence: Some(SessionPersistenceConfig::Json { folder: Some(dir.clone()) }),
        listen: port.then(|| ListenerOptions { mode: ListenerMode::TcpOnly, enable_upnp_port_forwarding: true, listen_addr: (std::net::Ipv6Addr::UNSPECIFIED, no).into(), ..Default::default() }),
        disable_local_service_discovery: !port,
        default_storage_factory: Some(StoreFactory.boxed()),
        concurrent_init_limit: Some(2),
        ratelimits: LimitsConfig { upload_bps: kbs(&c["up"]), download_bps: kbs(&c["down"]) },
        client_name_and_version: Some(format!("The Windows Book {}", env!("CARGO_PKG_VERSION"))),
        ..Default::default()
    };
    let mut r = Session::new_with_opts(default_dir(), opts(no)).await;
    // another program has that port: take a free one
    if r.is_err() && port && no != 0 { r = Session::new_with_opts(default_dir(), opts(0)).await; }
    let s = r.map_err(|e| format!("The torrent engine did not start: {}", say(&e)))?;
    *g = Some(s.clone());
    port_watch(port.then(|| s.listen_addr().map(|a| a.port())).flatten());
    drop(g);
    watch();
    Ok(s)
}
async fn stop_engine() {
    let s = ENGINE.lock().await.take();
    if let Some(s) = s { port_watch(None); s.stop().await; }
}

/* ---------- UPnP: did the router really open the port? ---------- */
const WANIP: &str = "urn:schemas-upnp-org:service:WANIPConnection:1";
static PORT: Lazy<Mutex<Value>> = Lazy::new(|| Mutex::new(json!({ "state": "off" })));
static PORT_RUN: AtomicU64 = AtomicU64::new(0);
fn control_urls(d: &librqbit_upnp::Device, base: &url::Url, out: &mut Vec<url::Url>) {
    out.extend(d.service_list.services.iter().filter(|s| s.service_type == WANIP).filter_map(|s| base.join(&s.control_url).ok()));
    for x in &d.device_list.devices { control_urls(x, base, out); }
}
/// every router on the home network that answers to UPnP: its name and where to ask it
async fn routers(wait: Duration) -> Vec<(String, url::Url)> {
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
    // one question can get lost on the way (Wi-Fi, more than one network card), so it is asked a few times
    let ask = |after: u64, what: &'static str| { let tx = tx.clone(); async move { tokio::time::sleep(Duration::from_millis(after)).await; let _ = librqbit_upnp::discover_once(&tx, what, wait, None).await; } };
    let (wan, igd) = (librqbit_upnp::SSDP_SEARCH_WAN_IPCONNECTION_ST, "urn:schemas-upnp-org:device:InternetGatewayDevice:1");
    tokio::join!(ask(0, wan), ask(300, igd), ask(700, wan), ask(1200, igd), ask(1800, wan), ask(2500, wan));
    drop(tx);
    let mut seen: Vec<url::Url> = vec![];
    let mut out: Vec<(String, url::Url)> = vec![];
    while let Some(r) = rx.recv().await {
        if seen.contains(&r.location) { continue; }
        seen.push(r.location.clone());
        let Ok(Ok(d)) = tokio::time::timeout(Duration::from_secs(5), librqbit_upnp::discover_services(r.location.clone())).await else { continue };
        for x in &d.devices { let mut u = vec![]; control_urls(x, &r.location, &mut u); for u in u { if !out.iter().any(|o| o.1 == u) { out.push((x.name().to_string(), u)); } } }
    }
    out
}
async fn ask_router(u: &url::Url, act: &str, args: &str) -> Option<String> {
    let body = format!("<?xml version=\"1.0\"?><s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body><u:{act} xmlns:u=\"{WANIP}\">{args}</u:{act}></s:Body></s:Envelope>");
    let c = reqwest::Client::builder().timeout(Duration::from_secs(6)).build().ok()?;
    let r = c.post(u.as_str()).header("Content-Type", "text/xml").header("SOAPAction", format!("\"{WANIP}#{act}\"")).body(body).send().await.ok()?;
    if !r.status().is_success() { return None; }
    r.text().await.ok()
}
fn between(t: &str, tag: &str) -> Option<String> { let a = t.find(&format!("<{tag}>"))? + tag.len() + 2; Some(t[a..].split('<').next()?.trim().to_string()) }
/// an address of the provider's own network: a port in the home router does not reach the internet then
fn shared_line(ip: &str) -> bool { ip.parse::<std::net::Ipv4Addr>().is_ok_and(|a| a.is_private() || (a.octets()[0] == 100 && (64..128).contains(&a.octets()[1]))) }
/// this PC's own address on the way to that router
fn my_ip(u: &url::Url) -> Option<String> {
    let s = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
    s.connect((u.host_str()?, u.port_or_known_default().unwrap_or(80))).ok()?;
    Some(s.local_addr().ok()?.ip().to_string())
}
/// does the router send this port to this PC? (only asks)
async fn mapped(u: &url::Url, port: u16, me: &str) -> bool {
    let args = format!("<NewRemoteHost></NewRemoteHost><NewExternalPort>{port}</NewExternalPort><NewProtocol>TCP</NewProtocol>");
    ask_router(u, "GetSpecificPortMappingEntry", &args).await.and_then(|t| between(&t, "NewInternalClient")).is_some_and(|ip| ip == me)
}
/// open the port for two minutes: it closes by itself when the book stops asking
async fn open_port(u: &url::Url, port: u16, me: &str) {
    let args = format!("<NewRemoteHost></NewRemoteHost><NewExternalPort>{port}</NewExternalPort><NewProtocol>TCP</NewProtocol><NewInternalPort>{port}</NewInternalPort><NewInternalClient>{me}</NewInternalClient><NewEnabled>1</NewEnabled><NewPortMappingDescription>The Windows Book</NewPortMappingDescription><NewLeaseDuration>120</NewLeaseDuration>");
    let _ = ask_router(u, "AddPortMapping", &args).await;
}
async fn port_state(l: &[(String, url::Url)], port: u16) -> Value {
    if l.is_empty() { return json!({ "state": "norouter", "port": port }); }
    for (name, u) in l {
        let Some(me) = my_ip(u) else { continue };
        open_port(u, port, &me).await;
        if mapped(u, port, &me).await {
            let shared = ask_router(u, "GetExternalIPAddress", "").await.and_then(|t| between(&t, "NewExternalIPAddress")).is_some_and(|ip| shared_line(&ip));
            return json!({ "state": if shared { "shared" } else { "open" }, "port": port, "router": name });
        }
    }
    json!({ "state": "refused", "port": port, "router": l[0].0 })
}
/// keep the page's line about the port true while the engine runs (None = no port)
fn port_watch(port: Option<u16>) {
    let mine = PORT_RUN.fetch_add(1, Ordering::SeqCst) + 1;
    let put = |v: Value| if let Ok(mut p) = PORT.lock() { *p = v; };
    let Some(port) = port else { return put(json!({ "state": "off" })) };
    put(json!({ "state": "ask", "port": port }));
    tauri::async_runtime::spawn(async move {
        let (mut wait, mut known) = (1, vec![]);
        loop {
            tokio::time::sleep(Duration::from_secs(wait)).await;
            if PORT_RUN.load(Ordering::SeqCst) != mine { return; }
            if known.is_empty() { known = routers(Duration::from_secs(4)).await; }
            if PORT_RUN.load(Ordering::SeqCst) != mine { return; }
            let v = port_state(&known, port).await;
            if PORT_RUN.load(Ordering::SeqCst) != mine { return; }
            wait = if matches!(v["state"].as_str(), Some("open" | "shared")) { 45 } else { known.clear(); 25 };   // well before the two minutes are over
            if let Ok(mut p) = PORT.lock() { *p = v; }
        }
    });
}
fn find(s: &Session, h: &str) -> Option<Handle> { s.with_torrents(|it| { for (_, t) in it { if t.info_hash().as_string() == h { return Some(t.clone()); } } None }) }

/// an error in plain words
fn say(e: &anyhow::Error) -> String {
    let t = format!("{e:#}"); let l = t.to_lowercase();
    if l.contains("not enough space") || l.contains("os error 112") { return "The drive is full".into(); }
    if l.contains("access is denied") || l.contains("os error 5)") { return "Windows does not let the book write in that folder — choose another one".into(); }
    if l.contains("os error 3)") || l.contains("cannot find the path") { return "The folder is gone (is the drive connected?)".into(); }
    if l.contains("os error 32)") { return "Another program is using the file".into(); }
    if l.contains("no known way to resolve") { return "Nobody to ask for this torrent yet — try again in a moment".into(); }
    t.chars().take(220).collect()
}

/* ---------- once a second while the engine runs ---------- */
fn live_state(t: &Handle, old: &Value) -> Value {
    let st = t.stats();
    let mut v = old.clone();
    let total = if st.total_bytes > 0 { st.total_bytes } else { old["size"].as_u64().unwrap_or(0) };
    let (mut down, mut up, mut peers, mut seen, mut seeds) = (0u64, 0u64, 0u32, 0u32, 0u32);
    if let Some(l) = &st.live {
        down = l.download_speed.as_bytes(); up = l.upload_speed.as_bytes();
        peers = l.snapshot.peer_stats.live; seen = l.snapshot.peer_stats.seen; seeds = l.snapshot.peer_stats.live_seeders;
    }
    let state = match st.state {
        TorrentStatsState::Initializing { .. } => "check",
        TorrentStatsState::Live if st.finished => "seed",
        TorrentStatsState::Live => "down",
        TorrentStatsState::Paused if st.finished => "done",
        TorrentStatsState::Paused => "pause",
        TorrentStatsState::Error => "error",
    };
    v["state"] = json!(state);
    if state != "error" && total > 0 { v["size"] = json!(total); }
    if state == "check" { v["checked"] = json!(st.progress_bytes); } else if state != "error" { v["have"] = json!(st.progress_bytes); }
    v["down"] = json!(if st.finished { 0 } else { down }); v["up"] = json!(up); v["peers"] = json!(peers); v["seen"] = json!(seen); v["seeds"] = json!(seeds);
    v["eta"] = if state == "down" && down > 1024 { json!(total.saturating_sub(st.progress_bytes) / down) } else { Value::Null };
    v["err"] = json!(if state == "error" { say(&anyhow::anyhow!(st.error.clone().unwrap_or_default())) } else { String::new() });
    v["sess"] = json!(st.uploaded_bytes);
    v
}
fn watch() {
    if WATCHING.swap(true, Ordering::SeqCst) { return; }
    tauri::async_runtime::spawn(async move {
        let mut ticks = 0u32;
        let mut awake = Instant::now() - Duration::from_secs(60);
        let mut last = Instant::now();
        loop {
            tokio::time::sleep(Duration::from_secs(1)).await;
            let Some(s) = ENGINE.lock().await.clone() else { break };
            ticks += 1;
            // (a PC that slept does not count as time spent sharing)
            let gone = last.elapsed().as_millis().min(5000) as u64; last = Instant::now();
            let list: Vec<Handle> = s.with_torrents(|it| it.map(|(_, t)| t.clone()).collect());
            let c = cfg();
            let mut busy = false; let mut loading = 0;
            let mut done = vec![]; let mut stop = vec![];
            for t in &list {
                let h = t.info_hash().as_string();
                let Some(old) = KEPT.lock().ok().and_then(|k| k.items.get(&h).cloned()) else { continue };
                let mut v = live_state(t, &old);
                // what was shared in all: the engine counts from each start
                let (was, now) = (old["sess"].as_u64().unwrap_or(0), v["sess"].as_u64().unwrap_or(0));
                v["shared"] = json!(old["shared"].as_u64().unwrap_or(0) + if now >= was { now - was } else { now });
                if run_wanted(&old) && (v["state"] == "pause" && !finished(&old) || v["state"] == "done" && finished(&old)) { v["state"] = json!("queue"); }
                let state = v["state"].as_str().unwrap_or("").to_string();
                if matches!(state.as_str(), "down" | "seed") { v["active"] = json!(old["active"].as_u64().unwrap_or(0) + gone); }
                if state == "seed" { v["seeded"] = json!(old["seeded"].as_u64().unwrap_or(0) + gone); }
                if let Ok(mut m) = MOVED.lock() {
                    let have = v["have"].as_u64().unwrap_or(0);
                    if state != "down" { m.remove(&h); } else if m.get(&h).is_none_or(|x| x.0 != have) { m.insert(h.clone(), (have, Instant::now())); }
                }
                busy |= matches!(state.as_str(), "check" | "down" | "seed" | "queue"); loading += u32::from(state == "down");
                if matches!(state.as_str(), "seed" | "done") {
                    // finished while it waited for its turn: "stop at once" counts for it too
                    if state == "done" && v["doneAt"].as_u64().is_none() && c["after"].as_str().unwrap_or("stop") == "stop" && v["share"].as_bool() != Some(true) { v["run"] = json!(false); }
                    if v["doneAt"].as_u64().is_none() { v["doneAt"] = json!(util::now_ms()); done.push((h.clone(), t.clone(), v["name"].as_str().unwrap_or("").to_string())); }
                    if state == "seed" {
                        let full = v["shared"].as_u64().unwrap_or(0) >= v["size"].as_u64().unwrap_or(0);
                        if v["share"].as_bool() != Some(true) && match c["after"].as_str() { Some("keep") => false, Some("ratio") => full, _ => true } { v["run"] = json!(false); stop.push(t.clone()); }
                    }
                } else if state == "down" && v["doneAt"].as_u64().is_some() { v["doneAt"] = Value::Null; }   // more files were chosen
                if let Ok(mut k) = KEPT.lock() {
                    // a button may have changed these meanwhile
                    if let Some(i) = k.items.get_mut(&h) { for f in ["run", "share", "pos", "files", "off"] { if i[f] != old[f] { v[f] = i[f].clone(); } } if *i != v { *i = v; k.dirty = true; } }
                }
            }
            for t in stop { let _ = s.pause(&t).await; }
            schedule(&s).await;
            for (h, t, name) in done {
                let paths = chosen_paths(&t);
                tauri::async_runtime::spawn_blocking(move || mark_web(&paths));
                if let Some(a) = util::APP.get() {
                    let front = shell::main_window(a).map(|w| w.is_focused().unwrap_or(false)).unwrap_or(false);
                    if !front { shell::notify(a, "Download finished", &name); }
                }
                util::emit("tor:done", json!({ "h": h, "name": name }));
                save();
            }
            // the PC may not fall asleep in the middle of a download (the screen may)
            if LOADING.swap(loading, Ordering::Relaxed) != loading { util::emit("tor:count", json!(loading)); }
            if loading > 0 && c["awake"].as_bool() != Some(false) && awake.elapsed() > Duration::from_secs(30) {
                awake = Instant::now();
                unsafe { windows::Win32::System::Power::SetThreadExecutionState(windows::Win32::System::Power::ES_SYSTEM_REQUIRED); }
            }
            if ticks % 10 == 0 && KEPT.lock().map(|k| k.dirty).unwrap_or(false) { save(); }
            // nothing to do for a minute: the engine rests, and costs nothing
            if busy { used(); }
            else if util::now_ms().saturating_sub(USED.load(Ordering::Relaxed)) > 60_000 { stop_engine().await; break; }
        }
        rest(); save();
        if LOADING.swap(0, Ordering::Relaxed) != 0 { util::emit("tor:count", json!(0)); }
        WATCHING.store(false, Ordering::SeqCst);
        // started again in that very moment: keep watching
        if ENGINE.lock().await.is_some() { watch(); }
    });
}
/// the engine is off: nothing moves, and the next start counts what it shares from zero
fn rest() {
    if let Ok(mut k) = KEPT.lock() {
        for (_, i) in k.items.iter_mut() {
            for f in ["down", "up", "peers", "seen", "seeds", "sess"] { i[f] = json!(0); }
            i["eta"] = Value::Null;
            if matches!(i["state"].as_str(), Some("down" | "check" | "queue")) { i["state"] = json!(if run_wanted(i) { "queue" } else if finished(i) { "done" } else { "pause" }); }
            if i["state"].as_str() == Some("seed") { i["state"] = json!(if run_wanted(i) { "queue" } else { "done" }); }
        }
    }
}
fn chosen_paths(t: &Handle) -> Vec<PathBuf> {
    let (dir, only) = (t.output_folder().to_path_buf(), t.only_files());
    t.with_metadata(|m| rel_paths(m).into_iter().enumerate().filter(|(i, _)| only.as_ref().is_none_or(|o| o.contains(i))).filter_map(|(_, p)| p.map(|p| dir.join(p))).collect()).unwrap_or_default()
}
/// Windows' own mark for files from the internet: SmartScreen then checks a program before it runs
pub(crate) fn mark_web(paths: &[PathBuf]) {
    for p in paths.iter().take(5000).filter(|p| p.is_file()) {
        let _ = std::fs::write(format!("{}:Zone.Identifier", p.display()), "[ZoneTransfer]\r\nZoneId=3\r\n");
    }
}

/* ---------- looking at a torrent first ---------- */
struct Looked { bytes: Vec<u8>, peers: Vec<std::net::SocketAddr>, name: String, sub: Option<String>, sizes: Vec<u64>, at: Instant }
static LOOKED: Lazy<Mutex<HashMap<String, Looked>>> = Lazy::new(|| Mutex::new(HashMap::new()));
static LOOK: AtomicU64 = AtomicU64::new(0);

/// is this program able to do something (the page shows a sign for them)
pub(crate) fn is_program(name: &str) -> bool {
    let e = Path::new(name).extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    ["exe", "msi", "bat", "cmd", "com", "scr", "ps1", "vbs", "js", "jse", "wsf", "hta", "lnk", "pif", "reg", "msix", "appx", "jar"].contains(&e.as_str())
}
pub(crate) fn free_on(dir: &Path) -> Option<u64> {
    let mut d = dir;
    while !d.is_dir() { d = d.parent()?; }
    let mut f = 0u64;
    unsafe { windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW(&windows::core::HSTRING::from(d), Some(&mut f), None, None) }.ok().map(|_| f)
}
/// a magnet link, a bare info hash, a web link to a .torrent, or a .torrent file on this PC
fn source(src: &str) -> Result<AddTorrent<'static>, String> {
    let t = src.trim().trim_matches('"').to_string();
    if t.is_empty() || t.len() > 20_000 { return Err("Paste a magnet link or the address of a .torrent file".into()); }
    let hex = t.len() == 40 && t.bytes().all(|b| b.is_ascii_hexdigit());
    let b32 = t.len() == 32 && t.bytes().all(|b| b.is_ascii_uppercase() || (b'2'..=b'7').contains(&b));
    if hex || b32 { return Ok(AddTorrent::from_url(format!("magnet:?xt=urn:btih:{t}"))); }
    let low: String = t.chars().take(12).collect::<String>().to_lowercase();
    if low.starts_with("magnet:?") {
        if !t.to_lowercase().contains("xt=urn:btih:") { return Err("This magnet link is of a newer kind (v2 only) the book can’t open yet".into()); }
        return Ok(AddTorrent::from_url(t));
    }
    if low.starts_with("https://") || low.starts_with("http://") { return Ok(AddTorrent::from_url(t)); }
    let p = PathBuf::from(&t);
    if p.is_absolute() && p.extension().is_some_and(|e| e.eq_ignore_ascii_case("torrent")) {
        if std::fs::metadata(&p).map_err(|_| "That file is gone")?.len() > 30 << 20 { return Err("That .torrent file is too big to be one".into()); }
        return Ok(AddTorrent::from_bytes(std::fs::read(&p).map_err(|e| e.to_string())?));
    }
    Err("That is not a magnet link or a .torrent".into())
}
async fn look(src: String) -> Result<Value, String> {
    let s = engine().await?;
    let magnet = src.trim().to_lowercase().starts_with("magnet:") || src.trim().len() <= 40;
    let add = source(&src)?;
    let mine = LOOK.fetch_add(1, Ordering::SeqCst) + 1;
    let ask = s.add_torrent(add, Some(AddTorrentOptions { list_only: true, ..Default::default() }));
    tokio::pin!(ask);
    let t0 = Instant::now();
    let r = loop {
        tokio::select! {
            r = &mut ask => break r.map_err(|e| {
                let t = format!("{e:#}").to_lowercase();
                if !magnet && (t.contains("bencode") || t.contains("deserial") || t.contains("invalid") || t.contains("decod")) { "That is not a torrent file".to_string() } else { say(&e) }
            })?,
            _ = tokio::time::sleep(Duration::from_millis(200)) => {
                used();
                if LOOK.load(Ordering::SeqCst) != mine { return Err("stopped".into()); }
                if t0.elapsed() > Duration::from_secs(if magnet { 180 } else { 40 }) {
                    return Err(if magnet { "Nobody with this torrent answered in three minutes — it may have no one sharing it any more" } else { "The site did not answer" }.into());
                }
            }
        }
    };
    let AddTorrentResponse::ListOnly(r) = r else { return Err("Could not read the torrent".into()) };
    let h = r.info_hash.as_string();
    let files: Vec<(PathBuf, u64, bool)> = r.info.iter_file_details().map(|f| (safe_rel(&f.filename.to_pathbuf()), f.len, f.attrs().padding)).collect();
    // more than one file: a folder of its own, as other torrent programs do
    let sub = r.output_folder.strip_prefix(default_dir()).ok().map(|p| p.to_string_lossy().to_string()).filter(|p| !p.is_empty()).map(|p| safe_part(&p));
    let name = sub.clone().or_else(|| files.iter().find(|f| !f.2).map(|f| f.0.to_string_lossy().to_string())).unwrap_or_else(|| h.clone());
    let have = KEPT.lock().map(|k| k.items.contains_key(&h)).unwrap_or(false);
    let dir = PathBuf::from(cfg()["dir"].as_str().unwrap_or(""));
    let out = json!({ "h": h, "name": name, "size": files.iter().filter(|f| !f.2).map(|f| f.1).sum::<u64>(), "peers": r.seen_peers.len(), "have": have,
        "files": files.iter().enumerate().filter(|(_, f)| !f.2).map(|(i, f)| { let n = f.0.to_string_lossy().to_string(); json!({ "i": i, "p": is_program(&n), "n": n, "s": f.1 }) }).collect::<Vec<_>>(),
        "dir": dir.display().to_string(), "free": free_on(&dir) });
    if let Ok(mut l) = LOOKED.lock() {
        l.retain(|_, x| x.at.elapsed() < Duration::from_secs(3600));
        l.insert(h, Looked { bytes: r.torrent_bytes.to_vec(), peers: r.seen_peers, name, sub, sizes: files.iter().map(|f| f.1).collect(), at: Instant::now() });
    }
    Ok(out)
}
fn good_dir(d: &str) -> Result<PathBuf, String> {
    let p = PathBuf::from(d.trim());
    if !p.is_absolute() || p.components().any(|c| matches!(c, Component::ParentDir)) { return Err("Choose a folder on this PC".into()); }
    let win = std::env::var("SystemRoot").unwrap_or(r"C:\Windows".into()).to_lowercase();
    if p.to_string_lossy().to_lowercase().starts_with(&win) { return Err("Not inside the Windows folder — choose another one".into()); }
    std::fs::create_dir_all(&p).map_err(|_| "The book can’t write in that folder — choose another one".to_string())?;
    Ok(p)
}
async fn add(h: &str, files: Option<Vec<usize>>, dir: Option<String>, paused: bool) -> Result<Value, String> {
    let dir = good_dir(&dir.unwrap_or_else(|| cfg()["dir"].as_str().unwrap_or("").to_string()))?;
    let (bytes, peers, name, sub, sizes) = { let l = LOOKED.lock().map_err(|_| "Busy")?; let x = l.get(h).ok_or("Paste the link again")?; (x.bytes.clone(), x.peers.clone(), x.name.clone(), x.sub.clone(), x.sizes.clone()) };
    let files = files.map(|mut f| { f.retain(|i| *i < sizes.len()); f.sort_unstable(); f.dedup(); f }).filter(|f| f.len() < sizes.len());
    if files.as_ref().is_some_and(|f| f.is_empty()) { return Err("Choose at least one file".into()); }
    let size: u64 = files.as_ref().map(|f| f.iter().map(|i| sizes[*i]).sum()).unwrap_or_else(|| sizes.iter().sum());
    let out = match &sub { Some(s) => dir.join(s), None => dir };
    let s = engine().await?;
    if KEPT.lock().map(|k| k.items.contains_key(h)).unwrap_or(false) && find(&s, h).is_some() { return Err("This torrent is already on your list".into()); }
    if let Ok(mut d) = DIRS.lock() { d.insert(h.to_string(), out.clone()); }
    let count = files.as_ref().map(|f| f.len()).unwrap_or(sizes.len());
    if let Ok(mut k) = KEPT.lock() {
        k.items.insert(h.to_string(), json!({ "h": h, "name": name, "size": size, "have": 0, "dir": out.display().to_string(), "files": count, "added": util::now_ms(), "run": !paused, "state": "check", "shared": 0, "sess": 0 }));
    }
    // (not its turn yet: it is checked now and waits in the queue)
    let paused = paused || !turns().1.contains(h);
    let r = s.add_torrent(AddTorrent::from_bytes(bytes), Some(AddTorrentOptions { paused, only_files: files, overwrite: true, output_folder: Some(out.to_string_lossy().to_string()), initial_peers: (!peers.is_empty()).then_some(peers), ..Default::default() })).await;
    if let Err(e) = r {
        if let Ok(mut k) = KEPT.lock() { k.items.remove(h); }
        if let Ok(mut d) = DIRS.lock() { d.remove(h); }
        save();
        return Err(say(&e));
    }
    if let Ok(mut l) = LOOKED.lock() { l.remove(h); }
    save();
    Ok(json!({ "h": h, "name": name }))
}

/* ---------- links and files that arrive from outside (a click in the browser, a dropped file) ---------- */
static ARRIVED: Lazy<Mutex<Vec<String>>> = Lazy::new(|| Mutex::new(vec![]));
fn torrent_arg(a: &str) -> bool { let l = a.to_lowercase(); l.starts_with("magnet:?") || l.ends_with(".torrent") && Path::new(a).is_absolute() && Path::new(a).is_file() }
/// true when one of them was for this chapter
pub fn arrived(list: impl IntoIterator<Item = String>) -> bool {
    let l: Vec<String> = list.into_iter().filter(|a| a.len() < 20_000 && torrent_arg(a)).take(10).collect();
    if l.is_empty() { return false; }
    if let Ok(mut a) = ARRIVED.lock() { a.extend(l); a.truncate(30); }
    util::emit("tor:arrived", json!(1));
    true
}

/* ---------- open magnet links and .torrent files with the book (for this Windows user) ---------- */
const PROG: &str = "TheWindowsBook.Torrent";
fn links_on() -> bool {
    use winreg::{enums::*, RegKey};
    let exe = std::env::current_exe().map(|e| e.display().to_string()).unwrap_or_default().to_lowercase();
    RegKey::predef(HKEY_CURRENT_USER).open_subkey_with_flags(format!(r"Software\Classes\{PROG}\shell\open\command"), KEY_READ).ok()
        .and_then(|k| k.get_value::<String, _>("").ok()).is_some_and(|c| c.to_lowercase().contains(&exe))
}
fn links_set(root: &winreg::RegKey, exe: &str, on: bool) -> std::io::Result<()> {
    let classes = root.create_subkey(r"Software\Classes")?.0;
    let caps = r"Software\TheWindowsBook\Capabilities";
    if on {
        let p = classes.create_subkey(PROG)?.0;
        p.set_value("", &"Torrent (The Windows Book)")?;
        p.set_value("URL Protocol", &"")?;
        p.create_subkey("DefaultIcon")?.0.set_value("", &format!("\"{exe}\",0"))?;
        p.create_subkey(r"shell\open\command")?.0.set_value("", &format!("\"{exe}\" \"%1\""))?;
        // Windows' own list of programs you can choose for a kind of link (Settings › Default apps)
        let c = root.create_subkey(caps)?.0;
        c.set_value("ApplicationName", &"The Windows Book")?;
        c.set_value("ApplicationDescription", &"Downloads torrents in the book (Software, Torrent)")?;
        c.create_subkey("URLAssociations")?.0.set_value("magnet", &PROG)?;
        c.create_subkey("FileAssociations")?.0.set_value(".torrent", &PROG)?;
        root.create_subkey(r"Software\RegisteredApplications")?.0.set_value("The Windows Book", &caps)?;
        classes.create_subkey(r".torrent\OpenWithProgids")?.0.set_value(PROG, &"")?;
        // nobody opens them yet: the book does
        if classes.open_subkey(r"magnet\shell\open\command").is_err() {
            let m = classes.create_subkey("magnet")?.0;
            m.set_value("", &"URL:Magnet link")?; m.set_value("URL Protocol", &"")?; m.set_value("TwbMade", &"1")?;
            m.create_subkey(r"shell\open\command")?.0.set_value("", &format!("\"{exe}\" \"%1\""))?;
        }
    } else {
        // only what the book itself wrote
        let _ = classes.delete_subkey_all(PROG);
        if let Ok(k) = classes.open_subkey_with_flags(r".torrent\OpenWithProgids", winreg::enums::KEY_ALL_ACCESS) { let _ = k.delete_value(PROG); }
        if classes.open_subkey("magnet").and_then(|m| m.get_value::<String, _>("TwbMade")).is_ok() { let _ = classes.delete_subkey_all("magnet"); }
        if let Ok(k) = root.open_subkey_with_flags(r"Software\RegisteredApplications", winreg::enums::KEY_ALL_ACCESS) { let _ = k.delete_value("The Windows Book"); }
        let _ = root.delete_subkey_all(caps);
    }
    Ok(())
}

/* ---------- start and stop with the book ---------- */
pub fn setup() {
    arrived(std::env::args().skip(1));
    // downloads that were running when the book closed carry on, once the start is over
    if KEPT.lock().map(|k| k.items.values().any(run_wanted)).unwrap_or(false) {
        tauri::async_runtime::spawn(async { tokio::time::sleep(Duration::from_secs(8)).await; let _ = engine().await; });
    } else { rest(); }
}
pub fn shutdown() {
    tauri::async_runtime::block_on(async { let _ = tokio::time::timeout(Duration::from_millis(2500), stop_engine()).await; });
    if KEPT.lock().map(|k| !k.items.is_empty()).unwrap_or(false) { rest(); save(); }
}

/* ---------- commands ---------- */
#[tauri::command]
pub fn tor_state() -> Value {
    let (c, mut items, gone) = KEPT.lock().map(|mut k| { renumber(&mut k.items); (k.cfg.clone(), k.items.values().cloned().collect::<Vec<_>>(), k.gone) }).unwrap_or_default();
    items.sort_by_key(|i| std::cmp::Reverse(i["added"].as_u64().unwrap_or(0)));
    json!({ "cfg": c, "items": items, "gone": { "down": gone.0, "up": gone.1 }, "port": PORT.lock().map(|p| p.clone()).unwrap_or(Value::Null), "on": ENGINE.try_lock().map(|e| e.is_some()).unwrap_or(true), "free": free_on(Path::new(c["dir"].as_str().unwrap_or(""))) })
}
#[tauri::command]
pub async fn tor_look(src: String) -> Result<Value, String> { look(src).await }
#[tauri::command]
pub fn tor_look_stop() { LOOK.fetch_add(1, Ordering::SeqCst); }
#[tauri::command]
pub async fn tor_add(h: String, files: Option<Vec<usize>>, dir: Option<String>, paused: bool) -> Result<Value, String> { add(&h, files, dir, paused).await }
#[tauri::command]
pub fn tor_arrived() -> Vec<String> { ARRIVED.lock().map(|mut a| std::mem::take(&mut *a)).unwrap_or_default() }

/// which ones "start all", "pause all" and "stop all" are about (starting a finished one shares it)
fn all_of(items: &Map<String, Value>, on: bool, stop: bool) -> Vec<String> { items.iter().filter(|(_, i)| if on { !run_wanted(i) } else { run_wanted(i) || stop && queued(i) }).map(|(h, _)| h.clone()).collect() }
/// start, pause (keeps its number in the queue) or stop (gives it up) — one of them, or "all"
#[tauri::command]
pub async fn tor_run(h: String, on: bool, stop: Option<bool>) -> Result<bool, String> {
    let stop = !on && stop == Some(true);
    let every = h == "all";
    let hs: Vec<String> = if every { KEPT.lock().map(|k| all_of(&k.items, on, stop)).unwrap_or_default() } else { vec![h] };
    if hs.is_empty() { return Ok(true); }
    let s = engine().await?;
    for h in hs {
        let Some(t) = find(&s, &h) else { if every { continue; } return Err("The book lost this torrent — remove it and add its link again".into()) };
        let err = matches!(t.stats().state, TorrentStatsState::Error);
        patch(&h, |i| {
            i["run"] = json!(on); i["share"] = json!(on && finished(i)); i["off"] = json!(if on { "" } else if stop { "stop" } else { "pause" });
            if on && (err || matches!(i["state"].as_str(), Some("done" | "pause"))) { i["state"] = json!("queue"); }
        });
        if on {
            // (the others start, or are shared, when it is their turn: at once when there is room)
            if err { if let Err(e) = s.unpause(&t).await { if !every { return Err(say(&e)); } } }
        } else if !t.is_paused() { let _ = s.pause(&t).await; }
    }
    let bad = schedule(&s).await;
    save();
    match bad.into_iter().next() { Some((_, e)) if on => Err(e), _ => Ok(true) }
}
/// another place in the queue: "up", "down", "top" or "bottom"
#[tauri::command]
pub async fn tor_queue(h: String, to: String) -> Result<bool, String> {
    if let Ok(mut k) = KEPT.lock() {
        let mut l = renumber(&mut k.items);
        let at = l.iter().position(|x| *x == h).ok_or("It is not in the queue")?;
        let x = l.remove(at);
        let n = match to.as_str() { "up" => at.saturating_sub(1), "down" => (at + 1).min(l.len()), "top" => 0, _ => l.len() };
        l.insert(n, x);
        for (n, h) in l.iter().enumerate() { k.items[h]["pos"] = json!(n + 1); }
    }
    save();
    let s = ENGINE.lock().await.clone();
    if let Some(s) = s { schedule(&s).await; }
    Ok(true)
}
fn peers_of(t: &Handle) -> Vec<Value> {
    let Some(l) = t.live() else { return vec![] };
    let total = t.with_metadata(|m| m.lengths().total_pieces()).unwrap_or(0).max(1);
    l.per_peer_stats_snapshot(Default::default()).peers.into_iter().map(|(a, p)| {
        let (ip, port) = a.parse::<std::net::SocketAddr>().map(|s| (s.ip().to_canonical().to_string(), s.port())).unwrap_or((a.clone(), 0));
        json!({ "a": a, "ip": ip, "port": port, "name": p.client_name.unwrap_or_default().chars().filter(|c| !c.is_control()).take(60).collect::<String>(), "seed": p.seeder, "has": (p.pieces as f64 / total as f64).min(1.0),
            "down": p.counters.fetched_bytes, "up": p.counters.uploaded_bytes, "came": p.counters.incoming_connections > 0, "wants": p.interested })
    }).collect()
}
/// who this torrent is connected to now: the ones with all of it (seeds) and the others
#[tauri::command]
pub async fn tor_peers(h: String) -> Result<Value, String> {
    let s = ENGINE.lock().await.clone();
    let Some(t) = s.and_then(|s| find(&s, &h)) else { return Ok(json!({ "list": [] })) };
    let st = t.stats().live.map(|l| l.snapshot.peer_stats);
    Ok(json!({ "list": peers_of(&t), "trying": st.as_ref().map(|s| s.connecting + s.queued).unwrap_or(0), "gone": st.as_ref().map(|s| s.dead).unwrap_or(0), "seen": st.map(|s| s.seen).unwrap_or(0) }))
}
/// off the list; with `files` its files go to the Recycle Bin
#[tauri::command]
pub async fn tor_remove(h: String, files: bool) -> Result<bool, String> {
    let s = engine().await?;
    let mut paths = vec![];
    let dir = DIRS.lock().ok().and_then(|d| d.get(&h).cloned());
    if let Some(t) = find(&s, &h) {
        if files { let d = t.output_folder().to_path_buf(); paths = t.with_metadata(|m| rel_paths(m).into_iter().flatten().map(|p| d.join(p)).collect::<Vec<_>>()).unwrap_or_default(); }
        let id = t.id(); drop(t);
        s.delete(id.into(), false).await.map_err(|e| say(&e))?;
    }
    if let Ok(mut k) = KEPT.lock() { if let Some(i) = k.items.remove(&h) { let n = |f: &str| i[f].as_u64().unwrap_or(0); k.gone = (k.gone.0 + n("have"), k.gone.1 + n("shared")); } }
    if let Ok(mut d) = DIRS.lock() { d.remove(&h); }
    if let Ok(mut m) = MOVED.lock() { m.remove(&h); }
    schedule(&s).await;
    save();
    paths.retain(|p| p.is_file());
    if !paths.is_empty() {
        tokio::time::sleep(Duration::from_millis(300)).await;   // the engine lets go of the files
        tauri::async_runtime::spawn_blocking(move || {
            for c in paths.chunks(200) { crate::files::recycle(c)?; }
            // its folders, when they are empty now (never the folder you download to)
            if let Some(root) = dir.filter(|d| *d != PathBuf::from(cfg()["dir"].as_str().unwrap_or("")) && *d != default_dir()) {
                let mut ds: Vec<PathBuf> = paths.iter().flat_map(|p| p.ancestors().skip(1).take_while(|a| a.starts_with(&root)).map(PathBuf::from).collect::<Vec<_>>()).collect();
                ds.sort_by_key(|d| std::cmp::Reverse(d.components().count())); ds.dedup();
                if paths.iter().all(|p| p.parent() != Some(root.as_path()) || !p.exists()) { for d in ds { let _ = std::fs::remove_dir(d); } }   // (only removes empty ones)
            }
            Ok::<_, String>(())
        }).await.map_err(|e| e.to_string())??;
    }
    Ok(true)
}
#[tauri::command]
pub async fn tor_files(h: String) -> Result<Value, String> {
    let s = engine().await?;
    let t = find(&s, &h).ok_or("Not on the list")?;
    let (st, only) = (t.stats(), t.only_files());
    let dir = t.output_folder().display().to_string();
    let files = t.with_metadata(|m| rel_paths(m).into_iter().enumerate().filter_map(|(i, p)| p.map(|p| {
        let n = p.to_string_lossy().to_string();
        json!({ "i": i, "p": is_program(&n), "n": n, "s": m.file_infos[i].len, "have": st.file_progress.get(i).copied().unwrap_or(0), "on": only.as_ref().is_none_or(|o| o.contains(&i)) })
    })).collect::<Vec<_>>()).map_err(|e| say(&e))?;
    let mut tr: Vec<String> = t.shared().trackers.iter().filter_map(|u| u.host_str().map(String::from)).collect(); tr.sort(); tr.dedup();
    Ok(json!({ "dir": dir, "files": files, "trackers": tr }))
}
#[tauri::command]
pub async fn tor_choose(h: String, files: Vec<usize>) -> Result<bool, String> {
    if files.is_empty() { return Err("Choose at least one file".into()); }
    let s = engine().await?;
    let t = find(&s, &h).ok_or("Not on the list")?;
    let n = files.len();
    s.update_only_files(&t, &files.into_iter().collect::<HashSet<_>>()).await.map_err(|e| say(&e))?;
    patch(&h, |i| i["files"] = json!(n));
    save();
    Ok(true)
}
/// the folder, or one file (a program is shown in its folder, not started)
#[tauri::command]
pub async fn tor_open(h: String, file: Option<usize>) -> Result<bool, String> {
    let dir = DIRS.lock().ok().and_then(|d| d.get(&h).cloned()).ok_or("Not on the list")?;
    let Some(i) = file else {
        // one file straight in the download folder: show it there
        let one = KEPT.lock().ok().and_then(|k| k.items.get(&h).and_then(|i| i["name"].as_str().map(|n| dir.join(n)))).filter(|p| p.is_file());
        return match one { Some(p) => util::shell_open("explorer.exe", &format!("/select,\"{}\"", p.display())), None if dir.is_dir() => util::shell_open("explorer.exe", &format!("\"{}\"", dir.display())), None => Err("The folder is not there yet".into()) }.map(|_| true);
    };
    let s = engine().await?;
    let t = find(&s, &h).ok_or("Not on the list")?;
    let p = t.with_metadata(|m| rel_paths(m).get(i).cloned().flatten()).ok().flatten().map(|p| dir.join(p)).filter(|p| p.is_file()).ok_or("That file is not on the disk yet")?;
    if is_program(&p.to_string_lossy()) { util::shell_open("explorer.exe", &format!("/select,\"{}\"", p.display()))?; } else { util::shell_open(&p.display().to_string(), "")?; }
    Ok(true)
}
#[tauri::command]
pub async fn tor_magnet(h: String) -> Result<String, String> {
    let s = engine().await?;
    let t = find(&s, &h).ok_or("Not on the list")?;
    let enc = |x: &str| url::form_urlencoded::byte_serialize(x.as_bytes()).collect::<String>();
    let name = KEPT.lock().ok().and_then(|k| k.items.get(&h).and_then(|i| i["name"].as_str().map(String::from))).unwrap_or_default();
    Ok(format!("magnet:?xt=urn:btih:{h}&dn={}{}", enc(&name).replace('+', "%20"), t.shared().trackers.iter().take(20).map(|u| format!("&tr={}", enc(u.as_str()))).collect::<String>()))
}
#[tauri::command]
pub async fn tor_set(p: Value) -> Result<Value, String> {
    let before = cfg();
    if let Some(d) = p["dir"].as_str() { good_dir(d)?; }
    if let Ok(mut k) = KEPT.lock() {
        let c = &mut k.cfg;
        if let Some(d) = p["dir"].as_str() { c["dir"] = json!(d.trim()); }
        for f in ["down", "up"] { if let Some(v) = p[f].as_f64().filter(|v| v.is_finite() && (0.0..=4_000_000.0).contains(v)) { c[f] = json!(v); } }
        for f in ["downU", "upU"] { if let Some(u) = p[f].as_str().filter(|u| ["KB", "MB", "Kbit", "Mbit"].contains(u)) { c[f] = json!(u); } }
        if let Some(a) = p["after"].as_str().filter(|a| ["stop", "ratio", "keep"].contains(a)) { c["after"] = json!(a); }
        for f in ["max", "maxup", "total"] { if let Some(v) = p[f].as_u64().filter(|v| *v <= 999) { c[f] = json!(v); } }
        if let Some(v) = p["portno"].as_u64().filter(|v| *v == 0 || (1024..=65535).contains(v)) { c["portno"] = json!(v); }
        for f in ["port", "ask", "awake"] { if let Some(b) = p[f].as_bool() { c[f] = json!(b); } }
    }
    save();
    let c = cfg();
    let on = c["port"].as_bool() == Some(true);
    if before["port"] != c["port"] || on && before["portno"] != c["portno"] {
        // the open port belongs to the engine's start; switched on, it starts now, so you see whether the router opens it
        let was = ENGINE.lock().await.is_some();
        if was { stop_engine().await; }
        if was || on { engine().await?; }
    } else if let Some(s) = ENGINE.lock().await.as_ref() { s.ratelimits.set_download_bps(kbs(&c["down"])); s.ratelimits.set_upload_bps(kbs(&c["up"])); }
    Ok(c)
}
#[tauri::command]
pub async fn tor_pick(app: AppHandle, what: String) -> Result<Option<String>, String> {
    let _g = util::single("dialog")?;
    let file = what == "file";
    let mut d = app.dialog().file().set_title(if file { "Choose a .torrent file" } else { "Choose the folder to download to" });
    if file { d = d.add_filter("Torrent", &["torrent"]); } else { let c = cfg(); let p = PathBuf::from(c["dir"].as_str().unwrap_or("")); if p.is_dir() { d = d.set_directory(p); } }
    let p = tauri::async_runtime::spawn_blocking(move || if file { d.blocking_pick_file() } else { d.blocking_pick_folder() }).await.ok().flatten().and_then(|f| f.into_path().ok());
    Ok(p.map(|p| p.display().to_string()))
}
#[tauri::command]
pub fn tor_free(dir: String) -> Option<u64> { free_on(Path::new(&dir)) }
/// open magnet links and .torrent files with the book: None = only ask
#[tauri::command]
pub fn tor_links(on: Option<bool>) -> Result<bool, String> {
    if let Some(on) = on {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?.display().to_string();
        links_set(&winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER), &exe, on).map_err(|e| e.to_string())?;
        unsafe { windows::Win32::UI::Shell::SHChangeNotify(windows::Win32::UI::Shell::SHCNE_ASSOCCHANGED, windows::Win32::UI::Shell::SHCNF_IDLIST, None, None); }
        // Windows only lets you yourself choose the program for a link: its page for the book
        if on { let _ = util::shell_open("ms-settings:defaultapps?registeredAppUser=The%20Windows%20Book", ""); }
    }
    Ok(links_on())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn names_are_safe() {
        for (a, b) in [("a:b?.mkv", "a_b_.mkv"), ("C:evil.exe", "C_evil.exe"), ("..", "_"), ("CON.txt", "_CON.txt"), ("com1", "_com1"), ("name. ", "name"), ("", "_"), ("Æøå 日本.mp4", "Æøå 日本.mp4")] { assert_eq!(safe_part(a), b, "{a}"); }
        assert_eq!(safe_rel(Path::new(r"..\..\Windows\x.dll")), PathBuf::from(r"_\_\Windows\x.dll"));
        assert_eq!(safe_rel(Path::new(r"C:\Windows\x.dll")), PathBuf::from(r"C_\Windows\x.dll"));
        let long = safe_part(&format!("{}.mkv", "x".repeat(300))); assert!(long.len() < 190 && long.ends_with(".mkv"));
    }
    #[test]
    fn the_queue() {
        let mut m = Map::new();
        for (h, added, pos, done) in [("old", 1, 0, true), ("a", 5, 0, false), ("b", 3, 0, false), ("c", 9, 1, false)] { m.insert(h.into(), json!({ "added": added, "pos": pos, "doneAt": if done { json!(7) } else { Value::Null } })); }
        assert_eq!(renumber(&mut m), ["c", "b", "a"]);
        assert_eq!((m["c"]["pos"].as_u64(), m["a"]["pos"].as_u64(), m["old"]["pos"].is_null()), (Some(1), Some(3), true));
        // a paused one keeps its number, a stopped one has none and joins at the end when it starts again
        m["c"]["off"] = json!("pause"); m["b"]["off"] = json!("stop");
        assert_eq!(renumber(&mut m), ["c", "a"]); assert!(m["b"]["pos"].is_null());
        m["b"]["off"] = json!(""); assert_eq!(renumber(&mut m), ["c", "a", "b"]);
        // all at once: starting takes the finished one along (it is shared), stopping also stops the paused one
        m["a"]["run"] = json!(true); m["c"]["off"] = json!("pause"); m["b"]["off"] = json!("stop");
        assert_eq!((all_of(&m, true, false), all_of(&m, false, false), all_of(&m, false, true)), (vec!["b".to_string(), "c".into(), "old".into()], vec!["a".to_string()], vec!["a".to_string(), "c".into()]));
        let w = |l: &[(&str, bool)], s: &[&str], a, b, c| { let mut v: Vec<String> = turn(&l.iter().map(|x| (x.0.to_string(), x.1)).collect::<Vec<_>>(), &s.iter().map(|x| x.to_string()).collect::<Vec<_>>(), a, b, c).into_iter().collect(); v.sort(); v.join("") };
        let q = |l: &[(&str, bool)], max| w(l, &[], max, 0, 0);
        let three = [("a", false), ("b", false), ("c", false)];
        assert_eq!(w(&three, &["x", "y", "z"], 2, 1, 0), "abx");
        assert_eq!(w(&three, &["x", "y", "z"], 2, 0, 3), "abx", "downloads first, the rest of the total for sharing");
        assert_eq!(w(&three, &["x", "y"], 0, 0, 0), "abcxy");
        assert_eq!(w(&three, &["x"], 0, 0, 2), "ab");
        assert!(kbs(&json!(0)).is_none() && kbs(&json!(0.1)).unwrap().get() == 1024 && kbs(&json!(6103.515625)).unwrap().get() == 6_250_000, "50 Mbit/s is 6.25 million bytes");
        assert_eq!(q(&[("a", false), ("b", false), ("c", false)], 2), "ab");
        assert_eq!(q(&[("a", true), ("b", false), ("c", false), ("d", false)], 2), "abc", "a stuck one holds nobody up");
        assert_eq!(q(&[("a", false), ("b", false)], 0), "ab");
    }
    #[test]
    fn router_answers() {
        assert_eq!(between("<a><NewExternalIPAddress>100.70.1.2</NewExternalIPAddress></a>", "NewExternalIPAddress").as_deref(), Some("100.70.1.2"));
        assert!(shared_line("100.70.1.2") && shared_line("10.0.0.4") && !shared_line("84.20.1.1") && !shared_line(""));
    }
    /// only asks who is there (changes nothing in the router): cargo test -- --ignored who_is_the_router --nocapture
    #[test]
    #[ignore]
    fn who_is_the_router() {
        let rt = tokio::runtime::Builder::new_multi_thread().enable_all().build().unwrap();
        for _ in 0..4 {
            let l = rt.block_on(routers(Duration::from_secs(4)));
            println!("{} router(s), this PC's address known: {}, a port nobody opened is open: {}", l.len(), l.first().and_then(|r| my_ip(&r.1)).is_some(), l.first().is_some_and(|r| rt.block_on(mapped(&r.1, 50999, &my_ip(&r.1).unwrap_or_default()))));
        }
    }
    #[test]
    fn sources() {
        assert!(source("magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567").is_ok());
        assert!(source("0123456789abcdef0123456789abcdef01234567").is_ok());
        assert!(source("https://example.org/x.torrent").is_ok());
        for bad in ["", "hello", "file:///C:/x.torrent", r"C:\Windows\win.ini", "magnet:?xt=urn:btmh:1220aa"] { assert!(source(bad).is_err(), "{bad}"); }
        assert!(!torrent_arg("--flag") && torrent_arg("magnet:?xt=urn:btih:00"));
        assert!(good_dir("relative").is_err() && good_dir(r"C:\a\..\b").is_err() && good_dir(r"C:\Windows\Temp").is_err());
    }
    /// links on and off again leaves the registry as it was (in a key of its own, not your real settings)
    #[test]
    fn links_leave_no_trace() {
        use winreg::{enums::*, RegKey};
        let base = RegKey::predef(HKEY_CURRENT_USER);
        let name = format!(r"Software\TwbLinksTest{}", std::process::id());
        let root = base.create_subkey(&name).unwrap().0;
        links_set(&root, r"C:\x\book.exe", true).unwrap();
        let cmd: String = root.open_subkey(r"Software\Classes\magnet\shell\open\command").unwrap().get_value("").unwrap();
        assert_eq!(cmd, "\"C:\\x\\book.exe\" \"%1\"");
        links_set(&root, r"C:\x\book.exe", false).unwrap();
        assert!(root.open_subkey(r"Software\Classes\magnet").is_err() && root.open_subkey(format!(r"Software\Classes\{PROG}")).is_err());
        // another program's magnet links are left alone
        let m = root.create_subkey(r"Software\Classes\magnet\shell\open\command").unwrap().0; m.set_value("", &"other.exe").unwrap();
        links_set(&root, r"C:\x\book.exe", true).unwrap(); links_set(&root, r"C:\x\book.exe", false).unwrap();
        assert_eq!(m.get_value::<String, _>("").unwrap(), "other.exe");
        drop(m); drop(root);
        base.delete_subkey_all(&name).unwrap();
    }
    /// a whole download on this PC only: one engine shares two made-up files, another fetches them through the book's own storage
    #[test]
    fn downloads_from_a_neighbour() {
        let rt = tokio::runtime::Builder::new_multi_thread().enable_all().build().unwrap();
        rt.block_on(async {
            let base = std::env::temp_dir().join(format!("twb-tor-test-{}", std::process::id()));
            let (a, b) = (base.join("a"), base.join("b"));
            std::fs::create_dir_all(a.join("Pack")).unwrap(); std::fs::create_dir_all(&b).unwrap();
            let body: Vec<u8> = (0..5_000_000u32).map(|i| (i.wrapping_mul(2654435761) >> 13) as u8).collect();
            std::fs::write(a.join("Pack").join("one.bin"), &body).unwrap();
            std::fs::write(a.join("Pack").join("two.bin"), &body[..1_500_000]).unwrap();
            std::fs::write(a.join("Pack").join("an-empty-one.txt"), b"").unwrap();
            // (librqbit's torrent maker loses the last piece when the LAST file is empty, so the empty one comes first here)
            let quiet = || SessionOptions { dht: None, disable_trackers: true, disable_local_service_discovery: true, default_storage_factory: Some(StoreFactory.boxed()), ..Default::default() };
            let tf = librqbit::create_torrent(&a.join("Pack"), Default::default(), &librqbit::spawn_utils::BlockingSpawner::new(2)).await.unwrap();
            let bytes = tf.as_bytes().unwrap().to_vec();
            let h = tf.info_hash().as_string();
            let seed = Session::new_with_opts(a.clone(), SessionOptions { listen: Some(ListenerOptions { listen_addr: "127.0.0.1:0".parse().unwrap(), ..Default::default() }), ..quiet() }).await.unwrap();
            DIRS.lock().unwrap().insert(h.clone(), a.join("Pack"));
            let sh = seed.add_torrent(AddTorrent::from_bytes(bytes.clone()), Some(AddTorrentOptions { overwrite: true, output_folder: Some(a.join("Pack").to_string_lossy().to_string()), ..Default::default() })).await.unwrap().into_handle().unwrap();
            tokio::time::timeout(Duration::from_secs(20), sh.wait_until_completed()).await.expect("the made-up files were not recognised").unwrap();
            let addr = std::net::SocketAddr::from(([127, 0, 0, 1], seed.listen_addr().unwrap().port()));
            // the second one: into b\Pack
            let get = Session::new_with_opts(b.clone(), SessionOptions { ratelimits: LimitsConfig { upload_bps: None, download_bps: NonZeroU32::new(3_000_000) }, ..quiet() }).await.unwrap();
            DIRS.lock().unwrap().insert(h.clone(), b.join("Pack"));
            let gh = get.add_torrent(AddTorrent::from_bytes(bytes), Some(AddTorrentOptions { overwrite: true, output_folder: Some(b.join("Pack").to_string_lossy().to_string()), initial_peers: Some(vec![addr]), ..Default::default() })).await.unwrap().into_handle().unwrap();
            let t0 = Instant::now();
            // while it runs the list of connections shows the other one: it has everything, and we get data from it
            let mut met = vec![];
            while t0.elapsed() < Duration::from_secs(20) { met = peers_of(&gh); if met.iter().any(|p| p["seed"] == true && p["down"].as_u64() > Some(0)) { break; } tokio::time::sleep(Duration::from_millis(50)).await; }
            println!("{met:?}");
            assert!(met.len() == 1 && met[0]["seed"] == true && met[0]["has"] == 1.0 && met[0]["ip"] == "127.0.0.1", "{met:?}");
            tokio::time::timeout(Duration::from_secs(40), gh.wait_until_completed()).await.expect("did not finish").unwrap();
            println!("6.5 MB in {:?}", t0.elapsed());
            let v = live_state(&gh, &json!({}));
            assert_eq!((v["state"].as_str(), v["size"].as_u64(), v["have"].as_u64()), (Some("seed"), Some(6_500_000), Some(6_500_000)));
            assert_eq!(chosen_paths(&gh).len(), 3);
            assert!(std::fs::read(b.join("Pack").join("one.bin")).unwrap() == body, "one.bin differs");
            assert!(std::fs::read(b.join("Pack").join("two.bin")).unwrap() == body[..1_500_000], "two.bin differs");
            assert!(b.join("Pack").join("an-empty-one.txt").is_file());
            mark_web(&chosen_paths(&gh));
            assert!(std::fs::read_to_string(format!("{}:Zone.Identifier", b.join("Pack").join("one.bin").display())).unwrap().contains("ZoneId=3"));
            get.pause(&gh).await.unwrap();
            get.stop().await; seed.stop().await;
            drop((gh, sh, get, seed));
            let _ = std::fs::remove_dir_all(&base);
        });
    }
}
