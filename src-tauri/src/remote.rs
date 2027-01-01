//! Remote (chapter IX) and couch gaming: two PCs with the book installed talk to each other.
//!
//! - The HOST shares its screen + sound and takes mouse, keyboard and controller input.
//!   The CLIENT shows the host in a window and sends its input.
//! - Finding PCs: a small "who is there?" broadcast on the home network (UDP 47820).
//! - Connecting: TCP 47821. The first time, the client types the host's 6-digit code. Both sides
//!   run SPAKE2 with it (a wrong code can't be tested offline, and nobody listening learns it),
//!   which gives a shared key; everything after that is encrypted with ChaCha20-Poly1305.
//!   The host then gives the client a long random token, so the next connection needs no code.
//! - Couch gaming is the same connection: the client asks for the host's game list, presses Play,
//!   the host starts the game and streams it; a controller on the client becomes a virtual
//!   Xbox controller on the host (needs the free ViGEmBus driver there).
//! - Remote chat (chat.rs) keeps a connection of its own between paired PCs (mode "chat").

use crate::{capture, games, tools, util};
use chacha20poly1305::aead::{Aead, KeyInit};
use chacha20poly1305::{ChaCha20Poly1305, Key, Nonce};
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::io::{Read, Write};
use std::net::{IpAddr, Ipv4Addr, Shutdown, SocketAddr, TcpListener, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{sync_channel, Receiver, SyncSender, TrySendError};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

const DISCO_PORT: u16 = 47820;
const PORT: u16 = 47821;
const ASK: &[u8] = b"TWB-REMOTE?1";
const SPAKE_ID: &[u8] = b"the-windows-book/remote/1";
const VIEW: &str = "twb-view";

// message types inside the encrypted connection
pub(crate) const T_CTL: u8 = 1; // JSON, both ways
const T_VIDEO: u8 = 2; // host → client: [flags][H.264 access unit]
const T_AUDIO: u8 = 3; // host → client: s16le stereo
const T_INPUT: u8 = 4; // client → host: JSON list of events
const T_PAD: u8 = 5; // client → host: 12-byte XInput state

/* =================== saved state =================== */
#[derive(Clone, Default)]
struct Trusted { id: String, name: String, token: String, added: u64 }
#[derive(Clone, Default)]
struct Known { id: String, name: String, ip: String, port: u16, token: String, mac: String, desk: bool, games: bool, last: u64 }
#[derive(Default)]
struct Store {
    me: String,
    enabled: bool,
    desk: bool,
    games: bool,
    chat: bool,
    trusted: Vec<Trusted>,
    known: Vec<Known>,
    fw_done: bool,
}
static STORE: Lazy<Mutex<Store>> = Lazy::new(|| Mutex::new(load()));
fn load() -> Store {
    let v: Value = std::fs::read_to_string(util::data_file("remote.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(json!({}));
    let s = |x: &Value, k: &str| x[k].as_str().unwrap_or("").to_string();
    let mut st = Store {
        me: s(&v, "me"),
        enabled: v["enabled"].as_bool().unwrap_or(false),
        desk: v["desk"].as_bool().unwrap_or(true),
        games: v["games"].as_bool().unwrap_or(true),
        chat: v["chat"].as_bool().unwrap_or(true),
        fw_done: v["fwDone"].as_bool().unwrap_or(false),
        trusted: v["trusted"].as_array().cloned().unwrap_or_default().iter().map(|t| Trusted { id: s(t, "id"), name: s(t, "name"), token: tools::decrypt_key(&s(t, "token")), added: t["added"].as_u64().unwrap_or(0) }).filter(|t| !t.token.is_empty()).collect(),
        known: v["known"].as_array().cloned().unwrap_or_default().iter().map(|k| Known {
            id: s(k, "id"), name: s(k, "name"), ip: s(k, "ip"), port: k["port"].as_u64().unwrap_or(PORT as u64) as u16, token: tools::decrypt_key(&s(k, "token")),
            mac: s(k, "mac"), desk: k["desk"].as_bool().unwrap_or(true), games: k["games"].as_bool().unwrap_or(true), last: k["last"].as_u64().unwrap_or(0),
        }).filter(|k| !k.token.is_empty()).collect(),
    };
    if st.me.len() != 32 { st.me = hex(&rand_bytes(16)); }
    st
}
fn save(st: &Store) {
    let v = json!({
        "me": st.me, "enabled": st.enabled, "desk": st.desk, "games": st.games, "chat": st.chat, "fwDone": st.fw_done,
        "trusted": st.trusted.iter().map(|t| json!({ "id": t.id, "name": t.name, "token": tools::encrypt_key(&t.token), "added": t.added })).collect::<Vec<_>>(),
        "known": st.known.iter().map(|k| json!({ "id": k.id, "name": k.name, "ip": k.ip, "port": k.port, "token": tools::encrypt_key(&k.token), "mac": k.mac, "desk": k.desk, "games": k.games, "last": k.last })).collect::<Vec<_>>(),
    });
    let _ = util::write_atomic(&util::data_file("remote.json"), v.to_string().as_bytes());
}

pub(crate) fn rand_bytes(n: usize) -> Vec<u8> {
    let mut b = vec![0u8; n];
    let _ = crate::videocut::getrandom(&mut b);
    b
}
pub(crate) fn hex(b: &[u8]) -> String { b.iter().map(|x| format!("{x:02x}")).collect() }
fn pc_name() -> String {
    std::env::var("COMPUTERNAME").unwrap_or_else(|_| "PC".into()).chars().filter(|c| !c.is_control()).take(40).collect()
}
pub(crate) fn clean(s: &str, n: usize) -> String { s.chars().filter(|c| !c.is_control()).take(n).collect() }
pub(crate) fn is_id(s: &str) -> bool { s.len() == 32 && s.chars().all(|c| c.is_ascii_hexdigit()) }

/* =================== host state =================== */
struct HostRun {
    code: String,
    stop: Arc<AtomicBool>,
    fails: Vec<Instant>,
    session: Option<SessionInfo>,
    kick: Option<Arc<AtomicBool>>,
}
#[derive(Clone)]
struct SessionInfo { name: String, mode: String, since: u64, ip: String }
static HOST: Lazy<Mutex<Option<HostRun>>> = Lazy::new(|| Mutex::new(None));

fn new_code() -> String {
    let b = rand_bytes(4);
    format!("{:06}", u32::from_le_bytes([b[0], b[1], b[2], b[3]]) % 1_000_000)
}
fn emit_main(ev: &str, v: Value) {
    if let Some(app) = util::APP.get() { let _ = app.emit_to("main", ev, v); }
}

/* =================== wire =================== */
fn write_plain(s: &mut TcpStream, b: &[u8]) -> std::io::Result<()> {
    s.write_all(&(b.len() as u32).to_le_bytes())?;
    s.write_all(b)
}
pub(crate) fn read_plain(s: &mut TcpStream, max: usize) -> std::io::Result<Vec<u8>> {
    let mut l = [0u8; 4];
    s.read_exact(&mut l)?;
    let n = u32::from_le_bytes(l) as usize;
    if n > max { return Err(std::io::Error::other("too big")); }
    let mut b = vec![0u8; n];
    s.read_exact(&mut b)?;
    Ok(b)
}
pub(crate) struct Seal { c: ChaCha20Poly1305, n: u64 }
impl Seal {
    pub(crate) fn new(key: &[u8], dir: &[u8]) -> Seal {
        let mut h = Sha256::new();
        h.update(key);
        h.update(dir);
        let k = h.finalize();
        Seal { c: ChaCha20Poly1305::new(Key::from_slice(&k)), n: 0 }
    }
    fn nonce(&mut self) -> Nonce {
        let mut b = [0u8; 12];
        b[4..].copy_from_slice(&self.n.to_le_bytes());
        self.n += 1;
        *Nonce::from_slice(&b)
    }
    fn seal(&mut self, t: u8, body: &[u8]) -> Vec<u8> {
        let mut pt = Vec::with_capacity(body.len() + 1);
        pt.push(t);
        pt.extend_from_slice(body);
        let n = self.nonce();
        self.c.encrypt(&n, pt.as_slice()).unwrap_or_default()
    }
    pub(crate) fn open(&mut self, ct: &[u8]) -> Option<(u8, Vec<u8>)> {
        let n = self.nonce();
        let mut pt = self.c.decrypt(&n, ct).ok()?;
        if pt.is_empty() { return None; }
        let t = pt.remove(0);
        Some((t, pt))
    }
}
pub(crate) const MAX_MSG: usize = 16 << 20;

/// one side of the encrypted connection: a writer thread with a small queue, so a slow network
/// drops video frames (until the next key frame) instead of piling up delay
pub(crate) struct Link {
    tx: SyncSender<(u8, Vec<u8>)>,
    alive: Arc<AtomicBool>,
    need_key: AtomicBool,
    sock: TcpStream,
    sent: AtomicU64,
}
impl Link {
    pub(crate) fn start(sock: TcpStream, mut w: Seal) -> Arc<Link> {
        let (tx, rx): (SyncSender<(u8, Vec<u8>)>, Receiver<(u8, Vec<u8>)>) = sync_channel(48);
        let alive = Arc::new(AtomicBool::new(true));
        let mut ws = sock.try_clone().expect("socket");
        let a2 = alive.clone();
        std::thread::Builder::new().name("twb-rm-send".into()).spawn(move || {
            while let Ok((t, b)) = rx.recv() {
                let ct = w.seal(t, &b);
                if write_plain(&mut ws, &ct).is_err() { break; }
            }
            a2.store(false, Ordering::SeqCst);
            let _ = ws.shutdown(Shutdown::Both);
        }).ok();
        Arc::new(Link { tx, alive, need_key: AtomicBool::new(false), sock, sent: AtomicU64::new(0) })
    }
    pub(crate) fn is_alive(&self) -> bool { self.alive.load(Ordering::SeqCst) }
    /// only when there is room right now
    pub(crate) fn nudge(&self, v: Value) { let _ = self.tx.try_send((T_CTL, v.to_string().into_bytes())); }
    pub(crate) fn ctl(&self, v: Value) -> bool { self.tx.send((T_CTL, v.to_string().into_bytes())).is_ok() }
    pub(crate) fn send(&self, t: u8, b: Vec<u8>) -> bool { self.tx.send((t, b)).is_ok() }
    fn video(&self, f: capture::Frame) -> bool {
        if !self.alive.load(Ordering::SeqCst) { return false; }
        if self.need_key.load(Ordering::SeqCst) && !f.key { return true; }
        let mut b = Vec::with_capacity(f.data.len() + 1);
        b.push(f.key as u8);
        b.extend_from_slice(&f.data);
        match self.tx.try_send((T_VIDEO, b)) {
            Ok(()) => { self.need_key.store(false, Ordering::SeqCst); self.sent.fetch_add(1, Ordering::Relaxed); true }
            Err(TrySendError::Full(_)) => { self.need_key.store(true, Ordering::SeqCst); true }
            Err(TrySendError::Disconnected(_)) => false,
        }
    }
    fn audio(&self, b: Vec<u8>) -> bool {
        match self.tx.try_send((T_AUDIO, b)) { Err(TrySendError::Disconnected(_)) => false, _ => true }
    }
    pub(crate) fn close(&self) {
        self.alive.store(false, Ordering::SeqCst);
        let _ = self.sock.shutdown(Shutdown::Both);
    }
}

/* =================== host =================== */
/// test builds only: another port, on this PC alone (so a test never opens anything to the network)
fn test_port() -> Option<u16> { if cfg!(debug_assertions) { std::env::var("TWB_RM_PORT").ok()?.parse().ok() } else { None } }
fn my_port() -> u16 { test_port().unwrap_or(PORT) }
fn listen_on() -> (&'static str, u16) { if test_port().is_some() { ("127.0.0.1", my_port()) } else { ("0.0.0.0", PORT) } }
fn host_start() {
    let mut h = HOST.lock().unwrap();
    if h.is_some() { return; }
    let stop = Arc::new(AtomicBool::new(false));
    *h = Some(HostRun { code: new_code(), stop: stop.clone(), fails: vec![], session: None, kick: None });
    drop(h);
    // answer "who is there?" on the home network
    let s1 = stop.clone();
    std::thread::Builder::new().name("twb-rm-disco".into()).spawn(move || {
        if test_port().is_some() { return; }
        let Ok(sock) = UdpSocket::bind(("0.0.0.0", DISCO_PORT)) else { return };
        let _ = sock.set_read_timeout(Some(Duration::from_millis(500)));
        let mut buf = [0u8; 64];
        while !s1.load(Ordering::SeqCst) {
            let Ok((n, from)) = sock.recv_from(&mut buf) else { continue };
            if &buf[..n] != ASK { continue; }
            let (me, desk, games) = STORE.lock().map(|s| (s.me.clone(), s.desk, s.games)).unwrap_or_default();
            let r = json!({ "twb": 1, "id": me, "name": pc_name(), "port": PORT, "desk": desk, "games": games });
            let _ = sock.send_to(r.to_string().as_bytes(), from);
        }
    }).ok();
    // take connections
    let s2 = stop.clone();
    std::thread::Builder::new().name("twb-rm-listen".into()).spawn(move || {
        let Ok(l) = TcpListener::bind(listen_on()) else {
            emit_main("rm:host", json!({ "error": "Port 47821 is in use by another program" }));
            return;
        };
        for c in l.incoming() {
            if s2.load(Ordering::SeqCst) { break; }
            let Ok(c) = c else { continue };
            // a flood of connections gets no thread each: 48 at once is far more than your own PCs need
            static OPEN: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
            struct One; impl Drop for One { fn drop(&mut self) { OPEN.fetch_sub(1, Ordering::SeqCst); } }
            let (n, one) = (OPEN.fetch_add(1, Ordering::SeqCst), One);
            if n >= 48 { continue; }
            std::thread::Builder::new().name("twb-rm-conn".into()).spawn(move || { let _one = one; let _ = host_conn(c); }).ok();
        }
    }).ok();
}
fn host_stop() {
    let h = HOST.lock().unwrap().take();
    if let Some(h) = h {
        h.stop.store(true, Ordering::SeqCst);
        if let Some(k) = h.kick { k.store(true, Ordering::SeqCst); }
        let _ = TcpStream::connect_timeout(&SocketAddr::from(([127, 0, 0, 1], my_port())), Duration::from_millis(300)); // wake the listener
    }
}

fn host_conn(mut s: TcpStream) -> Result<(), String> {
    let _ = s.set_nodelay(true);
    let _ = s.set_read_timeout(Some(Duration::from_secs(15)));
    let peer = s.peer_addr().map(|a| a.ip().to_string()).unwrap_or_default();
    let hello: Value = serde_json::from_slice(&read_plain(&mut s, 4096).map_err(|e| e.to_string())?).map_err(|_| "bad hello")?;
    let cid = hello["id"].as_str().unwrap_or("").to_string();
    let cname = clean(hello["name"].as_str().unwrap_or("PC"), 40);
    let mode = hello["mode"].as_str().unwrap_or("").to_string();
    // (what the other one still sends is read first: closing with unread bytes makes Windows throw the answer away)
    let deny = |s: &mut TcpStream, why: &str| {
        let _ = write_plain(s, format!("DENIED:{why}").as_bytes());
        let _ = s.shutdown(Shutdown::Write);
        let _ = s.set_read_timeout(Some(Duration::from_millis(500)));
        let (mut b, t) = ([0u8; 1024], Instant::now());
        while t.elapsed() < Duration::from_secs(2) && matches!(std::io::Read::read(s, &mut b), Ok(n) if n > 0) {}
    };
    if !is_id(&cid) || !["desk", "games", "list", "chat"].contains(&mode.as_str()) { deny(&mut s, "bad"); return Err("bad hello".into()); }
    let (allow_desk, allow_games, allow_chat) = STORE.lock().map(|s| (s.desk, s.games, s.chat)).unwrap_or((false, false, false));
    if mode == "chat" && !allow_chat { deny(&mut s, "Remote chat is off on that PC"); return Ok(()); }
    if (mode == "desk" && !allow_desk) || (["games", "list"].contains(&mode.as_str()) && !allow_games) {
        deny(&mut s, if mode == "desk" { "This PC doesn't allow remote control" } else { "This PC doesn't allow game streaming" });
        return Ok(());
    }
    // which password: a remembered token, or the code shown on this PC
    let by_token = hello["auth"] == "token";
    let pw = if by_token {
        STORE.lock().ok().and_then(|s| s.trusted.iter().find(|t| t.id == cid).map(|t| t.token.clone()))
    } else {
        let mut h = HOST.lock().unwrap();
        let Some(h) = h.as_mut() else { return Err("off".into()) };
        h.fails.retain(|t| t.elapsed() < Duration::from_secs(300));
        // every try counts from its start (and is taken back when the code was right), so many at the same moment are not more tries
        if h.fails.len() >= 5 { None } else { h.fails.push(Instant::now()); Some(h.code.clone()) }
    };
    let Some(pw) = pw else {
        deny(&mut s, if by_token { "forgotten" } else { "Too many wrong codes — wait 5 minutes" });
        return Ok(());
    };
    let theirs = read_plain(&mut s, 256).map_err(|e| e.to_string())?;
    let (sp, mine) = spake2::Spake2::<spake2::Ed25519Group>::start_symmetric(&spake2::Password::new(pw.as_bytes()), &spake2::Identity::new(SPAKE_ID));
    write_plain(&mut s, &mine).map_err(|e| e.to_string())?;
    let key = sp.finish(&theirs).map_err(|_| "spake")?;
    let mut r = Seal::new(&key, b"c2h");
    let mut w = Seal::new(&key, b"h2c");
    // the client proves it has the same key
    let ok = read_plain(&mut s, 1024).ok().and_then(|ct| r.open(&ct)).is_some_and(|(t, b)| t == T_CTL && b == b"hello");
    if !ok {
        deny(&mut s, if by_token { "forgotten" } else { "Wrong code" });
        return Ok(());
    }
    // first time with the code: give the client a token to come back with
    let mut token = String::new();
    if !by_token {
        token = hex(&rand_bytes(32));
        if let Ok(mut st) = STORE.lock() {
            st.trusted.retain(|t| t.id != cid);
            st.trusted.push(Trusted { id: cid.clone(), name: cname.clone(), token: token.clone(), added: util::now_ms() });
            if st.trusted.len() > 30 { st.trusted.remove(0); }
            save(&st);
        }
        if let Some(h) = HOST.lock().unwrap().as_mut() { h.code = new_code(); h.fails.clear(); } // a code works once
        emit_main("rm:host", json!({ "changed": true }));
    }
    let local_ip = s.local_addr().map(|a| a.ip()).ok();
    let (me, desk, gm) = STORE.lock().map(|s| (s.me.clone(), s.desk, s.games)).unwrap_or_default();
    let welcome = json!({ "t": "welcome", "id": me, "name": pc_name(), "token": token, "desk": desk, "games": gm,
        "screens": capture::screens_json(), "mac": local_ip.and_then(mac_of).unwrap_or_default(), "enc": capture::encoder().name(), "vigem": vigem_ok() });
    write_plain(&mut s, &w.seal(T_CTL, welcome.to_string().as_bytes())).map_err(|e| e.to_string())?;
    let _ = s.set_read_timeout(None);

    if mode == "chat" { crate::chat::incoming(s, r, w, cid, cname); return Ok(()); }
    if mode == "list" {
        // just the game list, then goodbye
        let _ = s.set_read_timeout(Some(Duration::from_secs(10)));
        if let Ok(ct) = read_plain(&mut s, 4096) {
            if let Some((T_CTL, b)) = r.open(&ct) {
                let v: Value = serde_json::from_slice(&b).unwrap_or(Value::Null);
                let reply = match v["t"].as_str() {
                    Some("games") => json!({ "t": "games", "games": game_list() }),
                    Some("launch") => json!({ "t": "launched", "ok": launch(v["id"].as_str().unwrap_or("")) }),
                    _ => json!({ "t": "?" }),
                };
                let _ = write_plain(&mut s, &w.seal(T_CTL, reply.to_string().as_bytes()));
            }
        }
        return Ok(());
    }

    // one shared screen at a time
    let kick = Arc::new(AtomicBool::new(false));
    {
        let mut h = HOST.lock().unwrap();
        let Some(h) = h.as_mut() else { return Ok(()) };
        if h.session.is_some() {
            let _ = write_plain(&mut s, &w.seal(T_CTL, json!({ "t": "busy" }).to_string().as_bytes()));
            return Ok(());
        }
        h.session = Some(SessionInfo { name: cname.clone(), mode: mode.clone(), since: util::now_ms(), ip: peer.clone() });
        h.kick = Some(kick.clone());
    }
    emit_main("rm:host", json!({ "changed": true }));
    if let Some(app) = util::APP.get() {
        use tauri_plugin_notification::NotificationExt;
        let what = if mode == "desk" { "is controlling this PC" } else { "is playing on this PC" };
        let _ = app.notification().builder().title("The Windows Book — Remote").body(format!("{cname} {what}. Stop it in chapter IX.")).show();
    }
    let link = Link::start(s.try_clone().map_err(|e| e.to_string())?, w);
    let mut sess = HostSession { link: link.clone(), pipe: None, input: Input::default(), pad: None, pad_note: false, mode_restore: None, screen: None };
    let _awake = capture::Awake::new();
    // a kick from this PC's page closes the socket
    let (l2, k2) = (link.clone(), kick.clone());
    std::thread::spawn(move || { while l2.alive.load(Ordering::SeqCst) { if k2.load(Ordering::SeqCst) { l2.close(); break; } std::thread::sleep(Duration::from_millis(200)); } });
    loop {
        let Ok(ct) = read_plain(&mut s, MAX_MSG) else { break };
        let Some((t, b)) = r.open(&ct) else { break };
        match t {
            T_CTL => {
                let v: Value = serde_json::from_slice(&b).unwrap_or(Value::Null);
                if !sess.control(&v) { break; }
            }
            T_INPUT if mode == "desk" || mode == "games" => {
                if let Ok(Value::Array(ev)) = serde_json::from_slice::<Value>(&b) { sess.input.apply(&ev, sess.screen.as_ref()); }
            }
            T_PAD if b.len() == 13 => sess.pad(&b),
            _ => {}
        }
        if !link.alive.load(Ordering::SeqCst) { break; }
    }
    link.close();
    drop(sess);
    if let Some(h) = HOST.lock().unwrap().as_mut() { h.session = None; h.kick = None; }
    emit_main("rm:host", json!({ "changed": true }));
    Ok(())
}

struct HostSession {
    link: Arc<Link>,
    pipe: Option<Pipe>,
    input: Input,
    pad: Option<vigem_client::Xbox360Wired<vigem_client::Client>>,
    pad_note: bool,
    mode_restore: Option<String>,
    screen: Option<capture::Screen>,
}
struct Pipe { child: Arc<Mutex<std::process::Child>>, audio_stop: Arc<AtomicBool> }
impl Drop for Pipe {
    fn drop(&mut self) {
        self.audio_stop.store(true, Ordering::SeqCst);
        if let Ok(mut c) = self.child.lock() { let _ = c.kill(); let _ = c.wait(); }
    }
}
/// the screen grab can stop when a game switches to exclusive full screen or the resolution
/// changes: start it again (same settings) while the connection lasts
fn watch_stream(child: Arc<Mutex<std::process::Child>>, stop: Arc<AtomicBool>, link: Arc<Link>, o: capture::VideoOpts) {
    std::thread::Builder::new().name("twb-rm-watch".into()).spawn(move || {
        let mut fails = 0u32;
        let mut started = Instant::now();
        loop {
            std::thread::sleep(Duration::from_millis(400));
            if stop.load(Ordering::SeqCst) || !link.alive.load(Ordering::SeqCst) { return; }
            let exited = child.lock().map(|mut c| matches!(c.try_wait(), Ok(Some(_)))).unwrap_or(true);
            if !exited { continue; }
            fails = if started.elapsed() < Duration::from_secs(5) { fails + 1 } else { 1 };
            if fails > 8 { link.ctl(json!({ "t": "error", "msg": "The screen of the other PC can't be captured right now" })); return; }
            std::thread::sleep(Duration::from_millis(600));
            if stop.load(Ordering::SeqCst) { return; }
            let l = link.clone();
            l.need_key.store(true, Ordering::SeqCst);
            match capture::start_stream(&o, move |f| l.video(f)) {
                Ok(c) => { if let Ok(mut g) = child.lock() { *g = c; } started = Instant::now(); }
                Err(e) => { link.ctl(json!({ "t": "error", "msg": e })); return; }
            }
        }
    }).ok();
}
impl HostSession {
    fn control(&mut self, v: &Value) -> bool {
        match v["t"].as_str() {
            Some("start") => {
                self.pipe = None;
                let idx = v["screen"].as_u64().unwrap_or(0) as u32;
                // couch gaming: switch the host screen to the TV's size while playing
                if let (Some(w), Some(h)) = (v["fitW"].as_i64(), v["fitH"].as_i64()) {
                    if let Some(sc) = capture::screen(idx) {
                        if self.mode_restore.is_none() && set_mode(&sc.device, w as i32, h as i32) {
                            self.mode_restore = Some(sc.device.clone());
                            std::thread::sleep(Duration::from_millis(1500));
                        }
                    }
                }
                self.screen = capture::screen(idx);
                let o = capture::VideoOpts {
                    screen: self.screen.as_ref().map(|s| s.idx).unwrap_or(0),
                    fps: v["fps"].as_u64().unwrap_or(60).clamp(15, 120) as u32,
                    kbps: v["kbps"].as_u64().unwrap_or(15000).clamp(1000, 100_000) as u32,
                    quality: 0,
                    max_w: v["maxW"].as_i64().unwrap_or(0).clamp(0, 7680) as i32,
                    max_h: v["maxH"].as_i64().unwrap_or(0).clamp(0, 4320) as i32,
                    mouse: true,
                };
                let l = self.link.clone();
                l.need_key.store(true, Ordering::SeqCst);
                match capture::start_stream(&o, move |f| l.video(f)) {
                    Ok(child) => {
                        let audio_stop = Arc::new(AtomicBool::new(false));
                        if v["audio"].as_bool().unwrap_or(true) {
                            let (l, st) = (self.link.clone(), audio_stop.clone());
                            std::thread::Builder::new().name("twb-rm-audio".into()).spawn(move || {
                                let mut sent_fmt = false;
                                capture::loopback(st, |pcm, rate, ch| {
                                    if !sent_fmt { l.ctl(json!({ "t": "audio", "rate": rate })); sent_fmt = true; }
                                    // stereo 16-bit (first two channels)
                                    let ch = ch.max(1) as usize;
                                    let mut b = Vec::with_capacity(pcm.len() / ch * 4);
                                    for fr in pcm.chunks(ch) {
                                        let (lft, rgt) = (fr[0], if ch > 1 { fr[1] } else { fr[0] });
                                        b.extend_from_slice(&((lft.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes());
                                        b.extend_from_slice(&((rgt.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes());
                                    }
                                    l.audio(b)
                                });
                            }).ok();
                        }
                        let child = Arc::new(Mutex::new(child));
                        watch_stream(child.clone(), audio_stop.clone(), self.link.clone(), o.clone());
                        self.pipe = Some(Pipe { child, audio_stop });
                        self.link.ctl(json!({ "t": "started", "enc": capture::encoder().name(), "screens": capture::screens_json() }));
                    }
                    Err(e) => { self.link.ctl(json!({ "t": "error", "msg": e })); }
                }
                true
            }
            Some("games") => self.link.ctl(json!({ "t": "games", "games": game_list() })),
            Some("launch") => { let ok = launch(v["id"].as_str().unwrap_or("")); self.link.ctl(json!({ "t": "launched", "ok": ok })) }
            Some("ping") => self.link.ctl(json!({ "t": "pong", "at": v["at"] })),
            Some("bye") => false,
            _ => true,
        }
    }
    fn pad(&mut self, b: &[u8]) {
        if self.pad.is_none() {
            if self.pad_note { return; }
            match vigem_client::Client::connect() {
                Ok(c) => {
                    let mut t = vigem_client::Xbox360Wired::new(c, vigem_client::TargetId::XBOX360_WIRED);
                    if t.plugin().is_ok() && t.wait_ready().is_ok() { self.pad = Some(t); }
                }
                Err(_) => {}
            }
            if self.pad.is_none() {
                self.pad_note = true;
                self.link.ctl(json!({ "t": "note", "msg": "Controllers need the free ViGEmBus driver on the host PC (see chapter IX there)." }));
                return;
            }
        }
        let g = vigem_client::XGamepad {
            buttons: vigem_client::XButtons(u16::from_le_bytes([b[0], b[1]])),
            left_trigger: b[2], right_trigger: b[3],
            thumb_lx: i16::from_le_bytes([b[4], b[5]]), thumb_ly: i16::from_le_bytes([b[6], b[7]]),
            thumb_rx: i16::from_le_bytes([b[8], b[9]]), thumb_ry: i16::from_le_bytes([b[10], b[11]]),
        };
        if let Some(p) = self.pad.as_mut() { let _ = p.update(&g); }
    }
}
impl Drop for HostSession {
    fn drop(&mut self) {
        self.pipe = None;
        self.input.release_all();
        if let Some(mut p) = self.pad.take() { let _ = p.unplug(); }
        if let Some(d) = self.mode_restore.take() { restore_mode(&d); }
    }
}

/// is the ViGEmBus driver there (controller support for couch gaming)?
fn vigem_ok() -> bool { vigem_client::Client::connect().is_ok() }

/* ---------- games for couch gaming ---------- */
fn game_list() -> Value {
    let v = tauri::async_runtime::block_on(games::games_list());
    let list: Vec<Value> = v["games"].as_array().cloned().unwrap_or_default().into_iter().map(|g| {
        // covers: custom pictures as they are; Steam's local cover as a picture (the other PC can't reach this one's files)
        let mut cover = g["cover"].as_str().unwrap_or("").to_string();
        if cover.starts_with("http://twbimg.localhost/steam/") {
            cover = g["appid"].as_str().and_then(games::steam_cover_file).and_then(|f| std::fs::read(f).ok()).filter(|b| b.len() < 600_000)
                .map(|b| { use base64::Engine; format!("data:image/jpeg;base64,{}", base64::engine::general_purpose::STANDARD.encode(b)) }).unwrap_or_default();
        }
        if cover.len() > 900_000 { cover.clear(); }
        json!({ "id": g["id"], "name": g["name"], "kind": g["kind"], "appid": g["appid"], "cover": cover, "coverWeb": g["coverWeb"],
            "icon": if g["icon"].as_str().map(|i| i.len() < 200_000).unwrap_or(false) { g["icon"].clone() } else { json!("") },
            "hours": g["hours"], "lastPlayed": g["lastPlayed"], "running": g["running"] })
    }).collect();
    Value::Array(list)
}
fn launch(id: &str) -> bool {
    let Some(app) = util::APP.get() else { return false };
    if id.is_empty() || id.len() > 40 { return false; }
    games::games_launch(app.clone(), id.to_string())
}

/* ---------- host screen size for couch gaming ---------- */
fn set_mode(device: &str, w: i32, h: i32) -> bool {
    use windows::core::PCWSTR;
    use windows::Win32::Graphics::Gdi::*;
    let dev: Vec<u16> = device.encode_utf16().chain([0]).collect();
    unsafe {
        let mut cur = DEVMODEW { dmSize: std::mem::size_of::<DEVMODEW>() as u16, ..Default::default() };
        if !EnumDisplaySettingsW(PCWSTR(dev.as_ptr()), ENUM_CURRENT_SETTINGS, &mut cur).as_bool() { return false; }
        if cur.dmPelsWidth as i32 == w && cur.dmPelsHeight as i32 == h { return false; }
        // the best refresh rate the screen has at that size (not above the current one)
        let mut best: Option<DEVMODEW> = None;
        let mut i = 0u32;
        loop {
            let mut m = DEVMODEW { dmSize: std::mem::size_of::<DEVMODEW>() as u16, ..Default::default() };
            if !EnumDisplaySettingsW(PCWSTR(dev.as_ptr()), ENUM_DISPLAY_SETTINGS_MODE(i), &mut m).as_bool() { break; }
            i += 1;
            if m.dmPelsWidth as i32 != w || m.dmPelsHeight as i32 != h || m.dmBitsPerPel != cur.dmBitsPerPel { continue; }
            if m.dmDisplayFrequency > cur.dmDisplayFrequency { continue; }
            if best.map(|b| m.dmDisplayFrequency > b.dmDisplayFrequency).unwrap_or(true) { best = Some(m); }
        }
        let Some(mut m) = best else { return false };
        m.dmFields = DM_PELSWIDTH | DM_PELSHEIGHT | DM_DISPLAYFREQUENCY;
        ChangeDisplaySettingsExW(PCWSTR(dev.as_ptr()), Some(&m), None, CDS_FULLSCREEN, None) == DISP_CHANGE_SUCCESSFUL
    }
}
fn restore_mode(device: &str) {
    use windows::core::PCWSTR;
    use windows::Win32::Graphics::Gdi::*;
    let dev: Vec<u16> = device.encode_utf16().chain([0]).collect();
    unsafe { let _ = ChangeDisplaySettingsExW(PCWSTR(dev.as_ptr()), None, None, CDS_TYPE(0), None); }
}

/* ---------- this PC's network card address (for Wake-on-LAN) ---------- */
fn mac_of(ip: IpAddr) -> Option<String> {
    use windows::Win32::NetworkManagement::IpHelper::*;
    use windows::Win32::Networking::WinSock::{AF_INET, AF_UNSPEC, SOCKADDR_IN};
    let IpAddr::V4(want) = ip else { return None };
    unsafe {
        let mut len: u32 = 32 * 1024;
        let mut buf = vec![0u8; len as usize];
        let p = buf.as_mut_ptr() as *mut IP_ADAPTER_ADDRESSES_LH;
        if GetAdaptersAddresses(AF_UNSPEC.0 as u32, GAA_FLAG_SKIP_DNS_SERVER | GAA_FLAG_SKIP_MULTICAST | GAA_FLAG_SKIP_ANYCAST, None, Some(p), &mut len) != 0 { return None; }
        let mut a = p;
        while !a.is_null() {
            let ad = &*a;
            let mut u = ad.FirstUnicastAddress;
            while !u.is_null() {
                let sa = (*u).Address.lpSockaddr;
                if !sa.is_null() && (*sa).sa_family == AF_INET {
                    let sin = &*(sa as *const SOCKADDR_IN);
                    let b = sin.sin_addr.S_un.S_addr.to_ne_bytes();
                    if Ipv4Addr::new(b[0], b[1], b[2], b[3]) == want && ad.PhysicalAddressLength == 6 {
                        return Some(ad.PhysicalAddress[..6].iter().map(|x| format!("{x:02X}")).collect::<Vec<_>>().join(":"));
                    }
                }
                u = (*u).Next;
            }
            a = ad.Next;
        }
    }
    None
}
fn wake(mac: &str) -> bool {
    let b: Vec<u8> = mac.split([':', '-']).filter_map(|x| u8::from_str_radix(x, 16).ok()).collect();
    if b.len() != 6 { return false; }
    let mut pkt = vec![0xffu8; 6];
    for _ in 0..16 { pkt.extend_from_slice(&b); }
    let Ok(s) = UdpSocket::bind(("0.0.0.0", 0)) else { return false };
    let _ = s.set_broadcast(true);
    let mut ok = false;
    for port in [9u16, 7] { ok |= s.send_to(&pkt, ("255.255.255.255", port)).is_ok(); }
    ok
}

/* ---------- mouse + keyboard on the host ---------- */
#[derive(Default)]
struct Input { keys: HashSet<String>, buttons: HashSet<u8> }
impl Input {
    fn apply(&mut self, ev: &[Value], sc: Option<&capture::Screen>) {
        use windows::Win32::UI::Input::KeyboardAndMouse::*;
        use windows::Win32::UI::WindowsAndMessaging::*;
        let mut list: Vec<INPUT> = vec![];
        let mouse = |dx: i32, dy: i32, data: i32, flags: MOUSE_EVENT_FLAGS| INPUT { r#type: INPUT_MOUSE, Anonymous: INPUT_0 { mi: MOUSEINPUT { dx, dy, mouseData: data as u32, dwFlags: flags, time: 0, dwExtraInfo: 0 } } };
        for e in ev.iter().take(400) {
            match e["k"].as_str().unwrap_or("") {
                "mm" => {
                    let (Some(x), Some(y)) = (e["x"].as_f64(), e["y"].as_f64()) else { continue };
                    let Some(s) = sc else { continue };
                    let (vx, vy, vw, vh) = unsafe { (GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN), GetSystemMetrics(SM_CXVIRTUALSCREEN), GetSystemMetrics(SM_CYVIRTUALSCREEN)) };
                    let px = s.x as f64 + x.clamp(0.0, 1.0) * (s.w - 1) as f64;
                    let py = s.y as f64 + y.clamp(0.0, 1.0) * (s.h - 1) as f64;
                    let ax = ((px - vx as f64) * 65535.0 / (vw - 1).max(1) as f64).round() as i32;
                    let ay = ((py - vy as f64) * 65535.0 / (vh - 1).max(1) as f64).round() as i32;
                    list.push(mouse(ax, ay, 0, MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK));
                }
                "mr" => {
                    let dx = e["dx"].as_f64().unwrap_or(0.0).clamp(-4000.0, 4000.0) as i32;
                    let dy = e["dy"].as_f64().unwrap_or(0.0).clamp(-4000.0, 4000.0) as i32;
                    if dx != 0 || dy != 0 { list.push(mouse(dx, dy, 0, MOUSEEVENTF_MOVE)); }
                }
                k @ ("md" | "mu") => {
                    let b = e["b"].as_u64().unwrap_or(0).min(4) as u8;
                    let down = k == "md";
                    if down { self.buttons.insert(b); } else { self.buttons.remove(&b); }
                    list.push(button(b, down));
                }
                "wh" => {
                    let dy = e["dy"].as_f64().unwrap_or(0.0).clamp(-2400.0, 2400.0) as i32;
                    let dx = e["dx"].as_f64().unwrap_or(0.0).clamp(-2400.0, 2400.0) as i32;
                    if dy != 0 { list.push(mouse(0, 0, -dy, MOUSEEVENTF_WHEEL)); }
                    if dx != 0 { list.push(mouse(0, 0, dx, MOUSEEVENTF_HWHEEL)); }
                }
                k @ ("kd" | "ku") => {
                    let code = e["c"].as_str().unwrap_or("");
                    let down = k == "kd";
                    if let Some(i) = key_input(code, down) {
                        if down { self.keys.insert(code.to_string()); } else { self.keys.remove(code); }
                        list.push(i);
                    }
                }
                _ => {}
            }
        }
        if !list.is_empty() { unsafe { SendInput(&list, std::mem::size_of::<INPUT>() as i32); } }
    }
    fn release_all(&mut self) {
        use windows::Win32::UI::Input::KeyboardAndMouse::*;
        let mut list: Vec<INPUT> = self.keys.drain().filter_map(|k| key_input(&k, false)).collect();
        list.extend(self.buttons.drain().map(|b| button(b, false)));
        if !list.is_empty() { unsafe { SendInput(&list, std::mem::size_of::<INPUT>() as i32); } }
    }
}
fn button(b: u8, down: bool) -> windows::Win32::UI::Input::KeyboardAndMouse::INPUT {
    use windows::Win32::UI::Input::KeyboardAndMouse::*;
    let (flags, data) = match (b, down) {
        (0, true) => (MOUSEEVENTF_LEFTDOWN, 0), (0, false) => (MOUSEEVENTF_LEFTUP, 0),
        (1, true) => (MOUSEEVENTF_MIDDLEDOWN, 0), (1, false) => (MOUSEEVENTF_MIDDLEUP, 0),
        (2, true) => (MOUSEEVENTF_RIGHTDOWN, 0), (2, false) => (MOUSEEVENTF_RIGHTUP, 0),
        (3, d) => (if d { MOUSEEVENTF_XDOWN } else { MOUSEEVENTF_XUP }, 1),
        (_, d) => (if d { MOUSEEVENTF_XDOWN } else { MOUSEEVENTF_XUP }, 2),
    };
    INPUT { r#type: INPUT_MOUSE, Anonymous: INPUT_0 { mi: MOUSEINPUT { dx: 0, dy: 0, mouseData: data, dwFlags: flags, time: 0, dwExtraInfo: 0 } } }
}
/// browser key code (KeyboardEvent.code) → a scan-code key press, which games read too
fn key_input(code: &str, down: bool) -> Option<windows::Win32::UI::Input::KeyboardAndMouse::INPUT> {
    use windows::Win32::UI::Input::KeyboardAndMouse::*;
    let (scan, ext, vk): (u16, bool, u16) = match code {
        "Escape" => (0x01, false, 0), "Minus" => (0x0C, false, 0), "Equal" => (0x0D, false, 0), "Backspace" => (0x0E, false, 0), "Tab" => (0x0F, false, 0),
        "KeyQ" => (0x10, false, 0), "KeyW" => (0x11, false, 0), "KeyE" => (0x12, false, 0), "KeyR" => (0x13, false, 0), "KeyT" => (0x14, false, 0),
        "KeyY" => (0x15, false, 0), "KeyU" => (0x16, false, 0), "KeyI" => (0x17, false, 0), "KeyO" => (0x18, false, 0), "KeyP" => (0x19, false, 0),
        "BracketLeft" => (0x1A, false, 0), "BracketRight" => (0x1B, false, 0), "Enter" => (0x1C, false, 0), "ControlLeft" => (0x1D, false, 0),
        "KeyA" => (0x1E, false, 0), "KeyS" => (0x1F, false, 0), "KeyD" => (0x20, false, 0), "KeyF" => (0x21, false, 0), "KeyG" => (0x22, false, 0),
        "KeyH" => (0x23, false, 0), "KeyJ" => (0x24, false, 0), "KeyK" => (0x25, false, 0), "KeyL" => (0x26, false, 0), "Semicolon" => (0x27, false, 0),
        "Quote" => (0x28, false, 0), "Backquote" => (0x29, false, 0), "ShiftLeft" => (0x2A, false, 0), "Backslash" => (0x2B, false, 0),
        "KeyZ" => (0x2C, false, 0), "KeyX" => (0x2D, false, 0), "KeyC" => (0x2E, false, 0), "KeyV" => (0x2F, false, 0), "KeyB" => (0x30, false, 0),
        "KeyN" => (0x31, false, 0), "KeyM" => (0x32, false, 0), "Comma" => (0x33, false, 0), "Period" => (0x34, false, 0), "Slash" => (0x35, false, 0),
        "ShiftRight" => (0x36, false, 0), "NumpadMultiply" => (0x37, false, 0), "AltLeft" => (0x38, false, 0), "Space" => (0x39, false, 0), "CapsLock" => (0x3A, false, 0),
        "F1" => (0x3B, false, 0), "F2" => (0x3C, false, 0), "F3" => (0x3D, false, 0), "F4" => (0x3E, false, 0), "F5" => (0x3F, false, 0),
        "F6" => (0x40, false, 0), "F7" => (0x41, false, 0), "F8" => (0x42, false, 0), "F9" => (0x43, false, 0), "F10" => (0x44, false, 0),
        "ScrollLock" => (0x46, false, 0), "Numpad7" => (0x47, false, 0), "Numpad8" => (0x48, false, 0), "Numpad9" => (0x49, false, 0), "NumpadSubtract" => (0x4A, false, 0),
        "Numpad4" => (0x4B, false, 0), "Numpad5" => (0x4C, false, 0), "Numpad6" => (0x4D, false, 0), "NumpadAdd" => (0x4E, false, 0), "Numpad1" => (0x4F, false, 0),
        "Numpad2" => (0x50, false, 0), "Numpad3" => (0x51, false, 0), "Numpad0" => (0x52, false, 0), "NumpadDecimal" => (0x53, false, 0), "IntlBackslash" => (0x56, false, 0),
        "F11" => (0x57, false, 0), "F12" => (0x58, false, 0), "F13" => (0x64, false, 0), "F14" => (0x65, false, 0), "F15" => (0x66, false, 0), "F16" => (0x67, false, 0),
        "F17" => (0x68, false, 0), "F18" => (0x69, false, 0), "F19" => (0x6A, false, 0), "F20" => (0x6B, false, 0), "F21" => (0x6C, false, 0), "F22" => (0x6D, false, 0),
        "F23" => (0x6E, false, 0), "F24" => (0x76, false, 0),
        "Digit1" => (0x02, false, 0), "Digit2" => (0x03, false, 0), "Digit3" => (0x04, false, 0), "Digit4" => (0x05, false, 0), "Digit5" => (0x06, false, 0),
        "Digit6" => (0x07, false, 0), "Digit7" => (0x08, false, 0), "Digit8" => (0x09, false, 0), "Digit9" => (0x0A, false, 0), "Digit0" => (0x0B, false, 0),
        "NumpadEnter" => (0x1C, true, 0), "ControlRight" => (0x1D, true, 0), "NumpadDivide" => (0x35, true, 0), "PrintScreen" => (0x37, true, 0),
        "AltRight" => (0x38, true, 0), "Home" => (0x47, true, 0), "ArrowUp" => (0x48, true, 0), "PageUp" => (0x49, true, 0), "ArrowLeft" => (0x4B, true, 0),
        "ArrowRight" => (0x4D, true, 0), "End" => (0x4F, true, 0), "ArrowDown" => (0x50, true, 0), "PageDown" => (0x51, true, 0), "Insert" => (0x52, true, 0),
        "Delete" => (0x53, true, 0), "MetaLeft" => (0x5B, true, 0), "MetaRight" => (0x5C, true, 0), "ContextMenu" => (0x5D, true, 0),
        // keys that are easier as virtual keys
        "NumLock" => (0, false, 0x90), "Pause" => (0, false, 0x13), "AudioVolumeMute" => (0, false, 0xAD), "AudioVolumeDown" => (0, false, 0xAE),
        "AudioVolumeUp" => (0, false, 0xAF), "MediaTrackNext" => (0, false, 0xB0), "MediaTrackPrevious" => (0, false, 0xB1), "MediaPlayPause" => (0, false, 0xB3),
        "MediaStop" => (0, false, 0xB2),
        _ => return None,
    };
    let mut flags = if vk != 0 { KEYBD_EVENT_FLAGS(0) } else { KEYEVENTF_SCANCODE };
    if ext || (vk >= 0xAD) { flags |= KEYEVENTF_EXTENDEDKEY; }
    if !down { flags |= KEYEVENTF_KEYUP; }
    Some(INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(vk), wScan: scan, dwFlags: flags, time: 0, dwExtraInfo: 0 } } })
}

/* =================== client =================== */
struct ClientConn {
    link: Arc<Link>,
    host: Known,
    mode: String,
    channel: Mutex<Option<Channel<InvokeResponseBody>>>,
    welcome: Value,
    opts: Mutex<Value>,
}
static CLIENT: Lazy<Mutex<Option<Arc<ClientConn>>>> = Lazy::new(|| Mutex::new(None));

/// connect + pair. Returns the socket, both ciphers and the host's welcome.
fn dial(ip: &str, port: u16, mode: &str, code: Option<&str>, token: Option<&str>) -> Result<(TcpStream, Seal, Seal, Value), String> {
    let ip: IpAddr = ip.trim().parse().map_err(|_| "That is not an IP address (like 192.168.1.20)")?;
    let mut s = TcpStream::connect_timeout(&SocketAddr::new(ip, port), Duration::from_secs(4)).map_err(|_| "Can't reach that PC — is the book open there with “Allow connections” on?")?;
    let _ = s.set_nodelay(true);
    let _ = s.set_read_timeout(Some(Duration::from_secs(15)));
    let me = STORE.lock().map(|s| s.me.clone()).unwrap_or_default();
    let pw = token.or(code).ok_or("No code")?;
    write_plain(&mut s, json!({ "v": 1, "id": me, "name": pc_name(), "mode": mode, "auth": if token.is_some() { "token" } else { "code" } }).to_string().as_bytes()).map_err(|e| e.to_string())?;
    let (sp, mine) = spake2::Spake2::<spake2::Ed25519Group>::start_symmetric(&spake2::Password::new(pw.as_bytes()), &spake2::Identity::new(SPAKE_ID));
    let _ = write_plain(&mut s, &mine);   // (refused already? then the answer below says why)
    let theirs = read_plain(&mut s, 256).map_err(|_| "The other PC closed the connection")?;
    if let Some(why) = theirs.strip_prefix(b"DENIED:") { return Err(String::from_utf8_lossy(why).to_string()); }
    let key = sp.finish(&theirs).map_err(|_| "Pairing failed")?;
    let mut r = Seal::new(&key, b"h2c");
    let mut w = Seal::new(&key, b"c2h");
    write_plain(&mut s, &w.seal(T_CTL, b"hello")).map_err(|e| e.to_string())?;
    let ct = read_plain(&mut s, 1 << 20).map_err(|_| "The other PC closed the connection")?;
    if let Some(why) = ct.strip_prefix(b"DENIED:") { return Err(String::from_utf8_lossy(why).to_string()); }
    let (_, b) = r.open(&ct).ok_or("Wrong code")?;
    let welcome: Value = serde_json::from_slice(&b).map_err(|_| "Bad answer")?;
    if welcome["t"] == "busy" { return Err("Someone else is already connected to that PC".into()); }
    let _ = s.set_read_timeout(None);
    Ok((s, r, w, welcome))
}
/// dial a saved PC (token), updating its address from a quick search when the old one fails
fn dial_known(id: &str, mode: &str) -> Result<(TcpStream, Seal, Seal, Value, Known), String> {
    let k = STORE.lock().ok().and_then(|s| s.known.iter().find(|k| k.id == id).cloned()).ok_or("That PC isn't paired")?;
    let first = dial(&k.ip, k.port, mode, None, Some(&k.token));
    let res = match first {
        Err(e) if e.starts_with("Can't reach") => {
            let found = scan(1200);
            match found.iter().find(|f| f["id"] == id) {
                Some(f) => dial(f["ip"].as_str().unwrap_or(""), f["port"].as_u64().unwrap_or(PORT as u64) as u16, mode, None, Some(&k.token)),
                None => Err(e),
            }
        }
        r => r,
    };
    match res {
        Ok((s, r, w, wel)) => {
            let ip = s.peer_addr().map(|a| a.ip().to_string()).unwrap_or(k.ip.clone());
            let k2 = remember(&wel, &ip, k.port, None);
            Ok((s, r, w, wel, k2.unwrap_or(k)))
        }
        Err(e) if e == "forgotten" => {
            if let Ok(mut st) = STORE.lock() { st.known.retain(|x| x.id != id); save(&st); }
            Err("That PC has forgotten this one — pair again with its code".into())
        }
        Err(e) => Err(e),
    }
}
/* ---------- for the chat ---------- */
pub(crate) fn who() -> (String, String) { 
    // (its number is made once: it is saved before another PC learns it)
    let me = STORE.lock().map(|s| { if !util::data_file("remote.json").exists() { save(&s); } s.me.clone() }).unwrap_or_default();
    (me, pc_name())
}
pub(crate) fn chat_on() -> bool { STORE.lock().map(|s| s.chat).unwrap_or(false) }
/// the PCs this one can call
pub(crate) fn chat_known() -> Vec<String> { STORE.lock().map(|s| s.known.iter().map(|k| k.id.clone()).collect()).unwrap_or_default() }
/// every paired PC, whichever of the two typed the code: id, name, can this one call it
pub(crate) fn chat_pcs() -> Vec<(String, String, bool)> {
    let Ok(s) = STORE.lock() else { return vec![] };
    let mut l: Vec<(String, String, bool)> = s.known.iter().map(|k| (k.id.clone(), k.name.clone(), true)).collect();
    for t in &s.trusted { if !l.iter().any(|x| x.0 == t.id) { l.push((t.id.clone(), t.name.clone(), false)); } }
    l
}
/// call a paired PC for the chat; `search` also looks for its new address when the old one does not answer
pub(crate) fn chat_dial(id: &str, search: bool) -> Result<(TcpStream, Seal, Seal, String), String> {
    let k = STORE.lock().ok().and_then(|s| s.known.iter().find(|k| k.id == id).cloned()).ok_or("Not paired")?;
    let r = match dial(&k.ip, k.port, "chat", None, Some(&k.token)) {
        Err(e) if search && e.starts_with("Can't reach") && test_port().is_none() => match scan(1000).iter().find(|f| f["id"] == id) {
            Some(f) => {
                let ip = f["ip"].as_str().unwrap_or("").to_string();
                let r = dial(&ip, k.port, "chat", None, Some(&k.token));
                if r.is_ok() { if let Ok(mut st) = STORE.lock() { if let Some(x) = st.known.iter_mut().find(|x| x.id == id) { x.ip = ip; } save(&st); } }
                r
            }
            None => Err(e),
        },
        r => r,
    };
    match r {
        // (the one that answers has to be the one you paired: its token says so, and so does its number)
        Ok((_, _, _, wel)) if wel["id"] != id => Err("Another PC answered at that address".into()),
        Ok((s, r, w, wel)) => Ok((s, r, w, clean(wel["name"].as_str().unwrap_or(&k.name), 40))),
        Err(e) if e.starts_with("Can't reach") => Err("off".into()),
        // (an older book may also just hang up)
        Err(e) if e == "bad" || e.starts_with("The other PC closed") => Err("No answer for the chat: that PC needs The Windows Book 0.9.2 or newer".into()),
        Err(e) if e == "forgotten" => Err("That PC has forgotten this one — pair again in Remote".into()),
        Err(e) => Err(e),
    }
}
fn remember(wel: &Value, ip: &str, port: u16, token: Option<&str>) -> Option<Known> {
    let id = wel["id"].as_str().filter(|i| is_id(i))?.to_string();
    let mut st = STORE.lock().ok()?;
    let old = st.known.iter().find(|k| k.id == id).cloned();
    let token = token.filter(|t| !t.is_empty()).map(String::from).or(old.as_ref().map(|o| o.token.clone()))?;
    let k = Known {
        id: id.clone(), name: clean(wel["name"].as_str().unwrap_or("PC"), 40), ip: ip.to_string(), port, token,
        mac: wel["mac"].as_str().map(String::from).filter(|m| !m.is_empty()).or(old.map(|o| o.mac)).unwrap_or_default(),
        desk: wel["desk"].as_bool().unwrap_or(true), games: wel["games"].as_bool().unwrap_or(true), last: util::now_ms(),
    };
    st.known.retain(|x| x.id != id);
    st.known.insert(0, k.clone());
    st.known.truncate(20);
    save(&st);
    drop(st);
    crate::chat::again(&id);
    Some(k)
}

/// look for books with "Allow connections" on, on this network
fn scan(ms: u64) -> Vec<Value> {
    let Ok(s) = UdpSocket::bind(("0.0.0.0", 0)) else { return vec![] };
    let _ = s.set_broadcast(true);
    let _ = s.set_read_timeout(Some(Duration::from_millis(150)));
    let me = STORE.lock().map(|s| s.me.clone()).unwrap_or_default();
    let mut found: Vec<Value> = vec![];
    let t = Instant::now();
    let mut sent = 0;
    while t.elapsed() < Duration::from_millis(ms) {
        if sent < 3 && t.elapsed() >= Duration::from_millis(sent * 300) {
            let _ = s.send_to(ASK, ("255.255.255.255", DISCO_PORT));
            let _ = s.send_to(ASK, ("127.0.0.1", DISCO_PORT));
            sent += 1;
        }
        let mut buf = [0u8; 1024];
        let Ok((n, from)) = s.recv_from(&mut buf) else { continue };
        let Ok(v) = serde_json::from_slice::<Value>(&buf[..n]) else { continue };
        let Some(id) = v["id"].as_str().filter(|i| is_id(i)) else { continue };
        let ip = from.ip().to_string();
        if found.iter().any(|f| f["id"] == id) { continue; }
        found.push(json!({ "id": id, "name": clean(v["name"].as_str().unwrap_or("PC"), 40), "ip": ip, "port": v["port"].as_u64().unwrap_or(PORT as u64),
            "desk": v["desk"], "games": v["games"], "self": id == me }));
    }
    found
}

fn start_client(app: &AppHandle, s: TcpStream, mut r: Seal, w: Seal, wel: Value, host: Known, mode: &str) -> Result<(), String> {
    client_close();
    let link = Link::start(s.try_clone().map_err(|e| e.to_string())?, w);
    let conn = Arc::new(ClientConn { link: link.clone(), host: host.clone(), mode: mode.to_string(), channel: Mutex::new(None), welcome: wel, opts: Mutex::new(json!({})) });
    *CLIENT.lock().unwrap() = Some(conn.clone());
    // everything from the host goes straight to the viewer window
    let mut rs = s;
    let c2 = conn.clone();
    std::thread::Builder::new().name("twb-rm-recv".into()).spawn(move || {
        loop {
            let Ok(ct) = read_plain(&mut rs, MAX_MSG) else { break };
            let Some((t, b)) = r.open(&ct) else { break };
            let ch = c2.channel.lock().ok().and_then(|c| c.clone());
            if let Some(ch) = ch {
                let mut out = Vec::with_capacity(b.len() + 1);
                out.push(t);
                out.extend_from_slice(&b);
                let _ = ch.send(InvokeResponseBody::Raw(out));
            }
        }
        c2.link.close();
        let ch = c2.channel.lock().ok().and_then(|c| c.clone());
        if let Some(ch) = ch { let _ = ch.send(InvokeResponseBody::Raw(vec![T_CTL, b'{', b'"', b't', b'"', b':', b'"', b'e', b'n', b'd', b'"', b'}'])); }
        let mine = CLIENT.lock().ok().and_then(|c| c.as_ref().map(|x| Arc::ptr_eq(x, &c2))).unwrap_or(false);
        if mine { *CLIENT.lock().unwrap() = None; }
        emit_main("rm:client", json!({ "connected": false }));
    }).map_err(|e| e.to_string())?;
    open_viewer(app, &host.name, mode)?;
    emit_main("rm:client", json!({ "connected": true, "name": host.name, "mode": mode }));
    Ok(())
}
fn client_close() {
    let c = CLIENT.lock().unwrap().take();
    if let Some(c) = c {
        c.link.ctl(json!({ "t": "bye" }));
        std::thread::sleep(Duration::from_millis(50));
        c.link.close();
    }
}
fn open_viewer(app: &AppHandle, name: &str, mode: &str) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(VIEW) { let _ = w.destroy(); }
    let url = format!("viewer.html?mode={mode}");
    let games = mode == "games";
    let mut b = WebviewWindowBuilder::new(app, VIEW, WebviewUrl::App(url.into()))
        .title(format!("{name} — The Windows Book"))
        .inner_size(1280.0, 760.0).min_inner_size(480.0, 300.0).center()
        .on_navigation(|u| (u.scheme() == "tauri" || u.host_str() == Some("tauri.localhost")) && u.path() == "/viewer.html");
    if games { b = b.fullscreen(true); }
    if let Some(icon) = app.default_window_icon() { b = b.icon(icon.clone()).map_err(|e| e.to_string())?; }
    let w = b.build().map_err(|e| e.to_string())?;
    w.on_window_event(|e| if let tauri::WindowEvent::Destroyed = e { std::thread::spawn(client_close); });
    Ok(())
}

/* =================== commands: main page =================== */
fn state_json() -> Value {
    let st = STORE.lock();
    let h = HOST.lock();
    let (Ok(st), Ok(h)) = (st, h) else { return json!({}) };
    let ips: Vec<String> = local_ips();
    let cl = CLIENT.lock().ok().and_then(|c| c.as_ref().map(|c| json!({ "name": c.host.name, "mode": c.mode })));
    json!({
        "me": { "name": pc_name(), "ips": ips },
        "host": {
            "enabled": st.enabled, "desk": st.desk, "games": st.games, "chat": st.chat, "running": h.is_some(),
            "code": h.as_ref().map(|h| h.code.clone()).unwrap_or_default(),
            "session": h.as_ref().and_then(|h| h.session.clone()).map(|s| json!({ "name": s.name, "mode": s.mode, "since": s.since, "ip": s.ip })),
            "trusted": st.trusted.iter().map(|t| json!({ "id": t.id, "name": t.name, "added": t.added })).collect::<Vec<_>>(),
            "vigem": vigem_ok(), "enc": capture::encoder().name(),
        },
        "known": st.known.iter().map(|k| json!({ "id": k.id, "name": k.name, "ip": k.ip, "desk": k.desk, "games": k.games, "last": k.last, "wake": !k.mac.is_empty() })).collect::<Vec<_>>(),
        "client": cl,
    })
}
fn local_ips() -> Vec<String> {
    // the address other PCs reach this one on (the one used for the internet route)
    let mut v = vec![];
    if let Ok(s) = UdpSocket::bind(("0.0.0.0", 0)) {
        if s.connect(("8.8.8.8", 53)).is_ok() { if let Ok(a) = s.local_addr() { v.push(a.ip().to_string()); } }
    }
    v
}

#[tauri::command]
pub async fn rm_state() -> Value {
    tauri::async_runtime::spawn_blocking(state_json).await.unwrap_or(json!({}))
}
#[tauri::command]
pub async fn rm_host_set(p: Value) -> Value {
    tauri::async_runtime::spawn_blocking(move || {
        let (on, first_fw) = {
            let Ok(mut st) = STORE.lock() else { return json!({}) };
            if let Some(b) = p["desk"].as_bool() { st.desk = b; }
            if let Some(b) = p["games"].as_bool() { st.games = b; }
            if let Some(b) = p["chat"].as_bool() { st.chat = b; }
            if let Some(b) = p["enabled"].as_bool() { st.enabled = b; }
            let first = st.enabled && !st.fw_done;
            if first { st.fw_done = true; }
            save(&st);
            (st.enabled, first)
        };
        if on { host_start(); } else { host_stop(); crate::chat::close(false); }
        if p["chat"] == false { crate::chat::close(true); }
        if first_fw && test_port().is_none() { firewall_rule(); }
        state_json()
    }).await.unwrap_or(json!({}))
}
/// let other PCs on home networks in (asks Windows for admin once)
fn firewall_rule() {
    let Ok(exe) = std::env::current_exe() else { return };
    let exe = exe.display().to_string().replace('\'', "''");
    let script = format!("$n='The Windows Book - Remote'; Get-NetFirewallRule -DisplayName $n -ErrorAction SilentlyContinue | Remove-NetFirewallRule; \
        New-NetFirewallRule -DisplayName $n -Direction Inbound -Action Allow -Program '{exe}' -Profile Private,Domain | Out-Null; '{{}}' | Set-Content -Encoding utf8 '__OUT__'");
    let _ = tauri::async_runtime::block_on(crate::ps::run_ps(&script, true));
}
#[tauri::command]
pub fn rm_new_code() -> Value {
    if let Some(h) = HOST.lock().unwrap().as_mut() { h.code = new_code(); h.fails.clear(); }
    state_json()
}
#[tauri::command]
pub fn rm_untrust(id: String) -> Value {
    if let Ok(mut st) = STORE.lock() { st.trusted.retain(|t| t.id != id); save(&st); }
    crate::chat::drop_peer(&id);
    state_json()
}
#[tauri::command]
pub fn rm_forget(id: String) -> Value {
    if let Ok(mut st) = STORE.lock() { st.known.retain(|t| t.id != id); save(&st); }
    crate::chat::drop_peer(&id);
    state_json()
}
#[tauri::command]
pub fn rm_kick() -> Value {
    if let Some(h) = HOST.lock().unwrap().as_ref() { if let Some(k) = &h.kick { k.store(true, Ordering::SeqCst); } }
    state_json()
}
#[tauri::command]
pub async fn rm_scan() -> Value {
    Value::Array(tauri::async_runtime::spawn_blocking(|| scan(1300)).await.unwrap_or_default())
}
#[tauri::command]
pub fn rm_wake(id: String) -> bool {
    let mac = STORE.lock().ok().and_then(|s| s.known.iter().find(|k| k.id == id).map(|k| k.mac.clone())).unwrap_or_default();
    wake(&mac)
}
/// pair with a code (first time) or connect to a saved PC, and open the viewer
#[tauri::command]
pub async fn rm_connect(app: AppHandle, p: Value) -> Result<Value, String> {
    let _g = util::single("rm-connect")?;
    let mode = match p["mode"].as_str() { Some("games") => "games", _ => "desk" }.to_string();
    tauri::async_runtime::spawn_blocking(move || {
        if let Some(id) = p["id"].as_str().filter(|i| is_id(i)) {
            let (s, r, w, wel, k) = dial_known(id, &mode)?;
            start_client(&app, s, r, w, wel, k, &mode)?;
        } else {
            let ip = p["ip"].as_str().unwrap_or("").trim().to_string();
            let code: String = p["code"].as_str().unwrap_or("").chars().filter(|c| c.is_ascii_digit()).collect();
            if code.len() != 6 { return Err("Type the 6-digit code shown on the other PC".to_string()); }
            let port = p["port"].as_u64().unwrap_or(PORT as u64) as u16;
            let (s, r, w, wel) = dial(&ip, port, &mode, Some(&code), None)?;
            let peer = s.peer_addr().map(|a| a.ip().to_string()).unwrap_or(ip);
            let k = remember(&wel, &peer, port, wel["token"].as_str()).ok_or("Pairing failed")?;
            start_client(&app, s, r, w, wel, k, &mode)?;
        }
        Ok(state_json())
    }).await.map_err(|e| e.to_string())?
}
/// pair only (no viewer): used by the Gaming page to add a PC to stream from
#[tauri::command]
pub async fn rm_pair(p: Value) -> Result<Value, String> {
    let _g = util::single("rm-connect")?;
    tauri::async_runtime::spawn_blocking(move || {
        let ip = p["ip"].as_str().unwrap_or("").trim().to_string();
        let code: String = p["code"].as_str().unwrap_or("").chars().filter(|c| c.is_ascii_digit()).collect();
        if code.len() != 6 { return Err("Type the 6-digit code shown on the other PC".to_string()); }
        let port = p["port"].as_u64().unwrap_or(PORT as u64) as u16;
        let (mut s, _r, mut w, wel) = dial(&ip, port, "list", Some(&code), None)?;
        let _ = write_plain(&mut s, &w.seal(T_CTL, br#"{"t":"bye"}"#));
        let peer = s.peer_addr().map(|a| a.ip().to_string()).unwrap_or(ip);
        remember(&wel, &peer, port, wel["token"].as_str()).ok_or("Pairing failed")?;
        Ok(state_json())
    }).await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub fn rm_disconnect(app: AppHandle) -> Value {
    client_close();
    if let Some(w) = app.get_webview_window(VIEW) { let _ = w.destroy(); }
    state_json()
}
/// couch gaming: the host's game list
#[tauri::command]
pub async fn rm_games(id: String) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (mut s, mut r, mut w, wel, k) = dial_known(&id, "list")?;
        write_plain(&mut s, &w.seal(T_CTL, br#"{"t":"games"}"#)).map_err(|e| e.to_string())?;
        let _ = s.set_read_timeout(Some(Duration::from_secs(20)));
        let ct = read_plain(&mut s, MAX_MSG).map_err(|_| "No answer from the other PC")?;
        let (_, b) = r.open(&ct).ok_or("Bad answer")?;
        let v: Value = serde_json::from_slice(&b).map_err(|_| "Bad answer")?;
        Ok(json!({ "host": { "id": k.id, "name": k.name }, "games": v["games"], "vigem": wel["vigem"] }))
    }).await.map_err(|e| e.to_string())?
}
/// couch gaming: start the game on the host and open the stream full screen
#[tauri::command]
pub async fn rm_play(app: AppHandle, id: String, game: String) -> Result<Value, String> {
    let _g = util::single("rm-connect")?;
    tauri::async_runtime::spawn_blocking(move || {
        let (s, r, w, wel, k) = dial_known(&id, "games")?;
        start_client(&app, s, r, w, wel, k, "games")?;
        if let Some(c) = CLIENT.lock().unwrap().as_ref() {
            if !game.is_empty() { c.link.ctl(json!({ "t": "launch", "id": game })); }
        }
        Ok(state_json())
    }).await.map_err(|e| e.to_string())?
}

/* =================== commands: the viewer window =================== */
#[tauri::command]
pub fn rv_attach(channel: Channel<InvokeResponseBody>, opts: Value) -> Value {
    let Some(c) = CLIENT.lock().unwrap().clone() else { return json!({ "error": "Not connected" }) };
    *c.channel.lock().unwrap() = Some(channel);
    rv_start(&c, opts);
    json!({ "name": c.host.name, "mode": c.mode, "screens": c.welcome["screens"], "enc": c.welcome["enc"] })
}
fn rv_start(c: &ClientConn, opts: Value) {
    let mut o = json!({ "t": "start", "screen": opts["screen"].as_u64().unwrap_or(0), "fps": opts["fps"].as_u64().unwrap_or(60),
        "kbps": opts["kbps"].as_u64().unwrap_or(15000), "maxW": opts["maxW"].as_i64().unwrap_or(0), "maxH": opts["maxH"].as_i64().unwrap_or(0),
        "audio": opts["audio"].as_bool().unwrap_or(true) });
    if opts["fit"].as_bool() == Some(true) { o["fitW"] = opts["maxW"].clone(); o["fitH"] = opts["maxH"].clone(); }
    *c.opts.lock().unwrap() = o.clone();
    c.link.ctl(o);
}
#[tauri::command]
pub fn rv_options(opts: Value) -> bool {
    let Some(c) = CLIENT.lock().unwrap().clone() else { return false };
    rv_start(&c, opts);
    true
}
#[tauri::command]
pub fn rv_input(ev: Value) -> bool {
    let Some(c) = CLIENT.lock().unwrap().clone() else { return false };
    if !ev.is_array() { return false; }
    c.link.send(T_INPUT, ev.to_string().into_bytes())
}
#[tauri::command]
pub fn rv_pad(s: Vec<u8>) -> bool {
    let Some(c) = CLIENT.lock().unwrap().clone() else { return false };
    if s.len() != 13 { return false; }
    c.link.send(T_PAD, s)
}
#[tauri::command]
pub fn rv_ctl(v: Value) -> bool {
    let Some(c) = CLIENT.lock().unwrap().clone() else { return false };
    match v["t"].as_str() {
        Some("ping") | Some("games") => c.link.ctl(v),
        Some("launch") => c.link.ctl(json!({ "t": "launch", "id": v["id"] })),
        _ => false,
    }
}
#[tauri::command]
pub fn rv_close(app: AppHandle) {
    client_close();
    if let Some(w) = app.get_webview_window(VIEW) { let _ = w.destroy(); }
}
#[tauri::command]
pub fn rv_fullscreen(app: AppHandle, on: bool) {
    if let Some(w) = app.get_webview_window(VIEW) { let _ = w.set_fullscreen(on); }
}

/// "Allow connections" is on (so port 47821 is open, by your choice)
pub fn hosting() -> bool { HOST.lock().map(|h| h.is_some()).unwrap_or(false) }

/// start the host at app start if it was on
pub fn setup() {
    let on = STORE.lock().map(|s| s.enabled).unwrap_or(false);
    if on { host_start(); }
}
pub fn shutdown() {
    client_close();
    host_stop();
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn seal_roundtrip() {
        let k = [7u8; 32];
        let mut a = Seal::new(&k, b"x");
        let mut b = Seal::new(&k, b"x");
        let ct = a.seal(T_CTL, b"hi");
        assert_eq!(b.open(&ct), Some((T_CTL, b"hi".to_vec())));
        let mut c = Seal::new(&[8u8; 32], b"x");
        assert!(c.open(&a.seal(T_CTL, b"hi")).is_none());
    }
    #[test]
    fn spake_codes() {
        let id = spake2::Identity::new(SPAKE_ID);
        let (a, ma) = spake2::Spake2::<spake2::Ed25519Group>::start_symmetric(&spake2::Password::new(b"123456"), &id);
        let (b, mb) = spake2::Spake2::<spake2::Ed25519Group>::start_symmetric(&spake2::Password::new(b"123456"), &id);
        assert_eq!(a.finish(&mb).unwrap(), b.finish(&ma).unwrap());
        let (a, ma) = spake2::Spake2::<spake2::Ed25519Group>::start_symmetric(&spake2::Password::new(b"123456"), &id);
        let (b, mb) = spake2::Spake2::<spake2::Ed25519Group>::start_symmetric(&spake2::Password::new(b"654321"), &id);
        assert_ne!(a.finish(&mb).unwrap(), b.finish(&ma).unwrap());
    }
    /// cargo test --lib live_remote -- --ignored --nocapture   (host + client on this PC)
    #[test]
    #[ignore]
    fn live_remote() {
        if let Ok(mut st) = STORE.lock() { st.desk = true; st.games = true; }
        host_start();
        std::thread::sleep(Duration::from_millis(300));
        println!("found: {:?}", scan(800));
        let code = HOST.lock().unwrap().as_ref().unwrap().code.clone();
        assert!(dial("127.0.0.1", PORT, "desk", Some("000000").filter(|c| *c != code), None).is_err(), "wrong code must fail");
        let t = Instant::now();
        let (mut s, mut r, w, wel) = dial("127.0.0.1", PORT, "desk", Some(&code), None).expect("pair");
        println!("paired in {:?}: {}", t.elapsed(), wel);
        let link = Link::start(s.try_clone().unwrap(), w);
        link.ctl(json!({ "t": "start", "screen": 0, "fps": 60, "kbps": 20000, "audio": true }));
        let t = Instant::now();
        let (mut frames, mut keys, mut bytes, mut audio, mut first) = (0, 0, 0usize, 0usize, None);
        while t.elapsed() < Duration::from_secs(4) {
            let ct = read_plain(&mut s, MAX_MSG).unwrap();
            let (ty, b) = r.open(&ct).unwrap();
            match ty {
                T_VIDEO => { frames += 1; bytes += b.len(); if b[0] == 1 { keys += 1; } first.get_or_insert(t.elapsed()); }
                T_AUDIO => audio += b.len(),
                _ => println!("ctl: {}", String::from_utf8_lossy(&b)),
            }
        }
        println!("first frame after {:?}; {frames} frames ({keys} key) in 4 s, {:.1} Mbit/s; audio {} KB", first, bytes as f64 * 8.0 / 4.0 / 1e6, audio / 1024);
        link.ctl(json!({ "t": "bye" }));
        assert!(frames > 30);
    }
    #[test]
    fn keys() {
        assert!(key_input("KeyW", true).is_some());
        assert!(key_input("ArrowUp", false).is_some());
        assert!(key_input("Nope", true).is_none());
        assert_eq!(new_code().len(), 6);
    }
}
