//! Advanced → Router & devices.
//!
//! - Finds the router (default gateway) and asks it who it is over UPnP — no login needed.
//! - Port forwarding over UPnP (list / add / remove), the same way games and consoles do it.
//! - Devices on the home network: a quick ping sweep fills Windows' neighbour table, then names come
//!   from the router's own DNS, mDNS (phones, Macs, printers), NetBIOS (Windows PCs, NAS) and UPnP
//!   (TVs, consoles); the maker comes from the MAC address (Wireshark's public vendor list, cached).
//! - The router's own web page inside the book. It can only go to the router; the login you save
//!   is kept encrypted for this Windows account (DPAPI) and filled in for you.

use crate::{ps, tools, util};
use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpStream, UdpSocket};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, WebviewUrl};

/* =================== the network we are on =================== */
#[derive(Clone, Debug, Default)]
pub struct Net { pub gw: Option<Ipv4Addr>, pub ip: Option<Ipv4Addr>, pub prefix: u8, pub iface: i64, pub alias: String, pub desc: String, pub mac: String, pub dns: Vec<Ipv4Addr>, pub name: String }
static NET: Lazy<Mutex<Net>> = Lazy::new(|| Mutex::new(Net::default()));

const NET_PS: &str = r#"$r = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Sort-Object { $_.RouteMetric + (Get-NetIPInterface -InterfaceIndex $_.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue).InterfaceMetric } | Select-Object -First 1
if (-not $r) { @{ none = $true } | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'; return }
$c = Get-NetIPConfiguration -InterfaceIndex $r.InterfaceIndex
$a = @($c.IPv4Address)[0]
$n = @(Get-NetNeighbor -AddressFamily IPv4 -InterfaceIndex $r.InterfaceIndex -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -eq $r.NextHop })[0]
@{ gw = [string]$r.NextHop; ip = [string]$a.IPAddress; prefix = [int]$a.PrefixLength; iface = [int]$r.InterfaceIndex; alias = [string]$c.InterfaceAlias; desc = [string]$c.InterfaceDescription
   mac = [string]$c.NetAdapter.MacAddress; gwmac = [string]$n.LinkLayerAddress; name = [string]$c.NetProfile.Name
   dns = @($c.DNSServer | Where-Object { $_.AddressFamily -eq 2 } | ForEach-Object { $_.ServerAddresses }) } | ConvertTo-Json -Depth 4 -Compress | Out-File -Encoding utf8 '__OUT__'"#;

async fn read_net() -> Result<(Net, String), String> {
    let d = ps::run_ps(NET_PS, false).await?;
    if d["none"].as_bool() == Some(true) { return Err("This PC isn’t connected to a network with a router.".into()); }
    let ip4 = |k: &str| d[k].as_str().and_then(|s| s.parse::<Ipv4Addr>().ok());
    let n = Net {
        gw: ip4("gw"), ip: ip4("ip"), prefix: d["prefix"].as_u64().unwrap_or(24) as u8, iface: d["iface"].as_i64().unwrap_or(0),
        alias: d["alias"].as_str().unwrap_or("").into(), desc: d["desc"].as_str().unwrap_or("").into(), mac: mac_norm(d["mac"].as_str().unwrap_or("")),
        dns: match &d["dns"] { Value::Array(a) => a.iter().filter_map(|x| x.as_str()?.parse().ok()).collect(), Value::String(s) => s.parse().ok().into_iter().collect(), _ => vec![] },
        name: d["name"].as_str().unwrap_or("").into(),
    };
    if n.gw.is_none() || n.ip.is_none() { return Err("Couldn’t find the router (no default gateway).".into()); }
    *NET.lock().unwrap() = n.clone();
    Ok((n, mac_norm(d["gwmac"].as_str().unwrap_or(""))))
}
fn mac_norm(s: &str) -> String {
    let h: String = s.chars().filter(|c| c.is_ascii_hexdigit()).collect::<String>().to_uppercase();
    if h.len() != 12 { return String::new(); }
    h.as_bytes().chunks(2).map(|c| std::str::from_utf8(c).unwrap()).collect::<Vec<_>>().join(":")
}
fn is_private(ip: Ipv4Addr) -> bool { ip.is_private() || ip.is_link_local() }

/* =================== tiny HTTP (UPnP speaks plain HTTP on the home network) =================== */
fn http(url: &str, method: &str, headers: &[(&str, String)], body: &str, ms: u64) -> Result<(u16, String), String> {
    let u = url::Url::parse(url).map_err(|e| e.to_string())?;
    if u.scheme() != "http" { return Err("not http".into()); }
    let host: Ipv4Addr = u.host_str().and_then(|h| h.parse().ok()).ok_or("not an IP")?;
    if !is_private(host) { return Err("not on the home network".into()); }
    let addr = SocketAddr::new(IpAddr::V4(host), u.port().unwrap_or(80));
    let t = Duration::from_millis(ms);
    let mut s = TcpStream::connect_timeout(&addr, t).map_err(|e| e.to_string())?;
    let _ = s.set_read_timeout(Some(t));
    let _ = s.set_write_timeout(Some(t));
    let path = match u.query() { Some(q) => format!("{}?{q}", u.path()), None => u.path().to_string() };
    let mut req = format!("{method} {path} HTTP/1.0\r\nHost: {}:{}\r\nConnection: close\r\nUser-Agent: TheWindowsBook UPnP/1.1\r\n", host, addr.port());
    for (k, v) in headers { req.push_str(&format!("{k}: {v}\r\n")); }
    if method == "POST" { req.push_str(&format!("Content-Length: {}\r\n", body.len())); }
    req.push_str("\r\n");
    req.push_str(body);
    s.write_all(req.as_bytes()).map_err(|e| e.to_string())?;
    let mut buf = vec![];
    let mut chunk = [0u8; 8192];
    let start = Instant::now();
    loop {
        match s.read(&mut chunk) { Ok(0) => break, Ok(n) => { buf.extend_from_slice(&chunk[..n]); if buf.len() > 2_000_000 { break; } } Err(_) => break }
        if start.elapsed() > t * 2 { break; }
    }
    let txt = String::from_utf8_lossy(&buf).to_string();
    let (head, body) = txt.split_once("\r\n\r\n").unwrap_or((&txt, ""));
    let code = head.split_whitespace().nth(1).and_then(|c| c.parse().ok()).unwrap_or(0);
    let body = if head.to_lowercase().contains("transfer-encoding: chunked") { unchunk(body) } else { body.to_string() };
    Ok((code, body))
}
fn unchunk(b: &str) -> String {
    let mut out = String::new();
    let mut rest = b;
    while let Some((len, after)) = rest.split_once("\r\n") {
        let Ok(n) = usize::from_str_radix(len.trim().split(';').next().unwrap_or(""), 16) else { break };
        if n == 0 || after.len() < n { if n > 0 { out.push_str(after); } break; }
        out.push_str(&after[..n]);
        rest = after[n..].trim_start_matches("\r\n");
    }
    out
}
fn tag(xml: &str, name: &str) -> String {
    let re = Regex::new(&format!(r"(?is)<(?:[A-Za-z0-9_]+:)?{name}(?:\s[^>]*)?>(.*?)</(?:[A-Za-z0-9_]+:)?{name}>")).unwrap();
    re.captures(xml).map(|c| unxml(c[1].trim())).unwrap_or_default()
}
fn unxml(s: &str) -> String { s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&") }
fn xml_esc(s: &str) -> String { s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;") }

/* =================== SSDP / UPnP =================== */
/// every UPnP device that answers: (its IP, description URL)
fn ssdp(ms: u64) -> Vec<(Ipv4Addr, String, String)> {
    let Ok(s) = UdpSocket::bind(("0.0.0.0", 0)) else { return vec![] };
    let _ = s.set_read_timeout(Some(Duration::from_millis(200)));
    let _ = s.set_multicast_ttl_v4(2);
    for st in ["urn:schemas-upnp-org:device:InternetGatewayDevice:1", "urn:schemas-upnp-org:device:InternetGatewayDevice:2", "upnp:rootdevice", "ssdp:all"] {
        let m = format!("M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: {st}\r\n\r\n");
        let _ = s.send_to(m.as_bytes(), "239.255.255.250:1900");
    }
    let mut out: Vec<(Ipv4Addr, String, String)> = vec![];
    let end = Instant::now() + Duration::from_millis(ms);
    let mut buf = [0u8; 2048];
    while Instant::now() < end {
        let Ok((n, from)) = s.recv_from(&mut buf) else { continue };
        let IpAddr::V4(ip) = from.ip() else { continue };
        let txt = String::from_utf8_lossy(&buf[..n]).to_string();
        let mut loc = String::new();
        let mut st = String::new();
        for l in txt.lines() {
            let ll = l.to_lowercase();
            if ll.starts_with("location:") { loc = l[9..].trim().to_string(); }
            if ll.starts_with("st:") { st = l[3..].trim().to_string(); }
        }
        if !loc.is_empty() && !out.iter().any(|o| o.0 == ip && o.1 == loc) { out.push((ip, loc, st)); }
    }
    out
}

#[derive(Clone, Debug, Default)]
struct Igd { control: String, service: String, name: String, maker: String, model: String, page: String }
static IGD: Lazy<Mutex<Option<Igd>>> = Lazy::new(|| Mutex::new(None));

fn base_of(loc: &str, xml: &str) -> String {
    let b = tag(xml, "URLBase");
    if !b.is_empty() { return b.trim_end_matches('/').to_string(); }
    url::Url::parse(loc).map(|u| format!("{}://{}:{}", u.scheme(), u.host_str().unwrap_or(""), u.port().unwrap_or(80))).unwrap_or_default()
}
fn join(base: &str, p: &str) -> String {
    if p.starts_with("http://") || p.starts_with("https://") { p.to_string() } else if p.starts_with('/') { format!("{base}{p}") } else { format!("{base}/{p}") }
}
fn find_igd(found: &[(Ipv4Addr, String, String)], gw: Ipv4Addr) -> Option<Igd> {
    let mut locs: Vec<&(Ipv4Addr, String, String)> = found.iter().filter(|f| f.0 == gw).collect();
    locs.extend(found.iter().filter(|f| f.0 != gw && f.2.contains("InternetGateway")));
    let mut tried = vec![];
    for (_, loc, _) in locs {
        if tried.contains(loc) { continue; }
        tried.push(loc.clone());
        let Ok((200, xml)) = http(loc, "GET", &[], "", 2500) else { continue };
        static SVC: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?is)<service>(.*?)</service>").unwrap());
        let base = base_of(loc, &xml);
        let svc = SVC.captures_iter(&xml).map(|c| c[1].to_string()).find(|s| { let t = tag(s, "serviceType"); t.contains("WANIPConnection") || t.contains("WANPPPConnection") });
        let Some(svc) = svc else { continue };
        let page = tag(&xml, "presentationURL");
        return Some(Igd {
            control: join(&base, &tag(&svc, "controlURL")), service: tag(&svc, "serviceType"),
            name: tag(&xml, "friendlyName"), maker: tag(&xml, "manufacturer"), model: [tag(&xml, "modelName"), tag(&xml, "modelNumber")].into_iter().filter(|x| !x.is_empty()).collect::<Vec<_>>().join(" "),
            page: if page.is_empty() { String::new() } else { join(&base, &page) },
        });
    }
    None
}
fn soap(g: &Igd, action: &str, args: &[(&str, String)]) -> Result<String, String> {
    let a: String = args.iter().map(|(k, v)| format!("<{k}>{}</{k}>", xml_esc(v))).collect();
    let body = format!("<?xml version=\"1.0\"?><s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body><u:{action} xmlns:u=\"{}\">{a}</u:{action}></s:Body></s:Envelope>", g.service);
    let (code, txt) = http(&g.control, "POST", &[("Content-Type", "text/xml; charset=\"utf-8\"".into()), ("SOAPAction", format!("\"{}#{action}\"", g.service))], &body, 4000)?;
    if code == 200 { return Ok(txt); }
    let ec = tag(&txt, "errorCode");
    Err(match ec.as_str() {
        "" => format!("The router answered {code}"),
        "606" => "The router doesn’t allow programs to change port forwarding (UPnP is limited). Turn on full UPnP in the router, or add the forward on the router page.".into(),
        "718" => "That port is already forwarded to another device.".into(),
        "724" => "The router only accepts the same outside and inside port.".into(),
        "725" => "permanent".into(),
        "713" | "714" => "not found".into(),
        c => format!("The router said no ({c}: {})", tag(&txt, "errorDescription")),
    })
}

/* =================== devices =================== */
fn hosts(n: &Net) -> Vec<Ipv4Addr> {
    let (Some(ip), Some(_)) = (n.ip, n.gw) else { return vec![] };
    let p = n.prefix.clamp(22, 30) as u32;
    let me = u32::from(ip);
    let mask = if p == 0 { 0 } else { u32::MAX << (32 - p) };
    let (net, size) = if n.prefix < 22 { (me & 0xFFFF_FF00, 256u32) } else { (me & mask, 1u32 << (32 - p)) };
    (1..size.saturating_sub(1)).map(|i| Ipv4Addr::from(net + i)).filter(|a| *a != ip).collect()
}
/// ping everybody at once (fills Windows' neighbour table, and tells who answers)
fn sweep(list: &[Ipv4Addr]) -> HashMap<Ipv4Addr, u32> {
    use windows::Win32::NetworkManagement::IpHelper::{IcmpCloseHandle, IcmpCreateFile, IcmpSendEcho, ICMP_ECHO_REPLY};
    let out = Mutex::new(HashMap::new());
    let chunks: Vec<Vec<Ipv4Addr>> = list.chunks(list.len().div_ceil(48).max(1)).map(|c| c.to_vec()).collect();
    std::thread::scope(|sc| {
        for ch in &chunks {
            let out = &out;
            sc.spawn(move || {
                let Ok(h) = (unsafe { IcmpCreateFile() }) else { return };
                let data = *b"twb-hello";
                let mut reply = vec![0u8; std::mem::size_of::<ICMP_ECHO_REPLY>() + 64];
                for ip in ch {
                    let n = unsafe { IcmpSendEcho(h, u32::from_ne_bytes(ip.octets()), data.as_ptr() as _, data.len() as u16, None, reply.as_mut_ptr() as _, reply.len() as u32, 450) };
                    if n > 0 {
                        let r = unsafe { &*(reply.as_ptr() as *const ICMP_ECHO_REPLY) };
                        if r.Status == 0 { out.lock().unwrap().insert(*ip, r.RoundTripTime); }
                    }
                }
                unsafe { let _ = IcmpCloseHandle(h); }
            });
        }
    });
    out.into_inner().unwrap()
}

fn rev_name(ip: Ipv4Addr) -> String { let o = ip.octets(); format!("{}.{}.{}.{}.in-addr.arpa", o[3], o[2], o[1], o[0]) }
fn dns_query(id: u16, name: &str, qtype: u16) -> Vec<u8> {
    let mut p = vec![(id >> 8) as u8, id as u8, 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0];
    for l in name.split('.') { p.push(l.len() as u8); p.extend_from_slice(l.as_bytes()); }
    p.extend_from_slice(&[0, (qtype >> 8) as u8, qtype as u8, 0, 1]);
    p
}
fn dns_name(b: &[u8], mut i: usize) -> Option<(String, usize)> {
    let mut parts = vec![];
    let mut end = None;
    for _ in 0..64 {
        let l = *b.get(i)? as usize;
        if l == 0 { i += 1; break; }
        if l & 0xC0 == 0xC0 { let p = ((l & 0x3F) << 8) | *b.get(i + 1)? as usize; if end.is_none() { end = Some(i + 2); } i = p; continue; }
        parts.push(String::from_utf8_lossy(b.get(i + 1..i + 1 + l)?).to_string());
        i += 1 + l;
    }
    Some((parts.join("."), end.unwrap_or(i)))
}
/// PTR answers in a DNS / mDNS reply: (reverse name → host name)
fn dns_ptrs(b: &[u8]) -> Vec<(String, String)> {
    let mut out = vec![];
    if b.len() < 12 { return out; }
    let qd = u16::from_be_bytes([b[4], b[5]]) as usize;
    let an = u16::from_be_bytes([b[6], b[7]]) as usize + u16::from_be_bytes([b[10], b[11]]) as usize;
    let mut i = 12;
    for _ in 0..qd { let Some((_, e)) = dns_name(b, i) else { return out }; i = e + 4; }
    for _ in 0..an.min(40) {
        let Some((owner, e)) = dns_name(b, i) else { break };
        let Some(h) = b.get(e..e + 10) else { break };
        let (t, len) = (u16::from_be_bytes([h[0], h[1]]), u16::from_be_bytes([h[8], h[9]]) as usize);
        if t == 12 { if let Some((n, _)) = dns_name(b, e + 10) { out.push((owner.to_lowercase(), n)); } }
        i = e + 10 + len;
    }
    out
}
/// names from the router's DNS, other DNS servers and mDNS, all at once
fn ptr_names(ips: &[Ipv4Addr], servers: &[Ipv4Addr]) -> HashMap<Ipv4Addr, String> {
    let mut out = HashMap::new();
    let Ok(s) = UdpSocket::bind(("0.0.0.0", 0)) else { return out };
    let _ = s.set_read_timeout(Some(Duration::from_millis(150)));
    let by_rev: HashMap<String, Ipv4Addr> = ips.iter().map(|ip| (rev_name(*ip), *ip)).collect();
    for (k, ip) in ips.iter().enumerate() {
        let q = dns_query(k as u16 + 1, &rev_name(*ip), 12);
        for sv in servers { let _ = s.send_to(&q, (*sv, 53)); }
        let mut m = q.clone(); m[0] = 0; m[1] = 0;            // mDNS asks the device itself, answer comes straight back
        let _ = s.send_to(&m, (*ip, 5353));
    }
    let end = Instant::now() + Duration::from_millis(1600);
    let mut buf = [0u8; 1500];
    while Instant::now() < end {
        let Ok((n, _)) = s.recv_from(&mut buf) else { continue };
        for (owner, name) in dns_ptrs(&buf[..n]) {
            if let Some(ip) = by_rev.get(&owner) {
                let short = clean_host(&name);
                if !short.is_empty() { out.entry(*ip).or_insert(short); }
            }
        }
    }
    out
}
fn clean_host(n: &str) -> String {
    let n = n.trim_end_matches('.');
    let first = n.split('.').next().unwrap_or("");
    static JUNK: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(lan|home|local|localhost|router|gateway|wlan\d*|eth\d*|en\d*|unknown|android|esp|device[ _-]?\d*|host[ _-]?\d*|client[ _-]?\d*|dhcp.*|\d+([ _-]\d+){0,3})$").unwrap());
    if first.is_empty() || JUNK.is_match(first) || first.contains("in-addr") { return String::new(); }
    first.replace(['_', '-'], " ").trim().chars().take(40).collect()
}
/// Windows PCs and NAS boxes answer a NetBIOS "who are you"
fn netbios(ips: &[Ipv4Addr]) -> HashMap<Ipv4Addr, String> {
    let mut out = HashMap::new();
    let Ok(s) = UdpSocket::bind(("0.0.0.0", 0)) else { return out };
    let _ = s.set_read_timeout(Some(Duration::from_millis(150)));
    let mut q = vec![0x13, 0x37, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0x20, b'C', b'K'];
    q.extend(std::iter::repeat_n(b'A', 30));
    q.extend_from_slice(&[0, 0, 0x21, 0, 1]);
    for ip in ips { let _ = s.send_to(&q, (*ip, 137)); }
    let end = Instant::now() + Duration::from_millis(1400);
    let mut buf = [0u8; 1500];
    while Instant::now() < end {
        let Ok((n, from)) = s.recv_from(&mut buf) else { continue };
        let IpAddr::V4(ip) = from.ip() else { continue };
        let b = &buf[..n];
        if b.len() < 57 { continue; }
        let count = b[56] as usize;
        for k in 0..count {
            let at = 57 + k * 18;
            let Some(e) = b.get(at..at + 18) else { break };
            let flags = u16::from_be_bytes([e[16], e[17]]);
            if e[15] == 0 && flags & 0x8000 == 0 {
                let name = String::from_utf8_lossy(&e[..15]).trim().to_string();
                if !name.is_empty() { out.insert(ip, name); break; }
            }
        }
    }
    out
}

/* ---- maker from the MAC address ---- */
static OUI: Lazy<Mutex<Option<HashMap<String, String>>>> = Lazy::new(|| Mutex::new(None));
fn oui_file() -> std::path::PathBuf { util::data_file("mac-vendors-2.txt") }
async fn oui_load() {
    if OUI.lock().unwrap().is_some() { return; }
    let f = oui_file();
    let old = std::fs::metadata(&f).ok().and_then(|m| m.modified().ok()).and_then(|t| t.elapsed().ok()).is_none_or(|e| e > Duration::from_secs(90 * 86400));
    if old {
        if let Ok(c) = reqwest::Client::builder().timeout(Duration::from_secs(25)).build() {
            if let Ok(r) = c.get("https://www.wireshark.org/download/automated/data/manuf").header("User-Agent", "TheWindowsBook").send().await {
                if r.status().is_success() {
                    if let Ok(t) = r.text().await {
                        if t.len() > 100_000 { let _ = std::fs::write(&f, oui_compact(&t)); }
                    }
                }
            }
        }
    }
    let map: HashMap<String, String> = std::fs::read_to_string(&f).unwrap_or_default().lines().filter_map(|l| l.split_once('\t')).map(|(a, b)| (a.to_string(), b.to_string())).collect();
    *OUI.lock().unwrap() = Some(map);
}
/// keep "AABBCC\tShort name" for the 3-byte blocks
fn oui_compact(t: &str) -> String {
    t.lines().filter(|l| !l.starts_with('#')).filter_map(|l| {
        let mut p = l.split('\t');
        let pre = p.next()?.trim();
        let short = p.next().unwrap_or("").trim();
        let long = p.next().unwrap_or("").trim();
        let hex: String = pre.chars().filter(|c| c.is_ascii_hexdigit()).collect();
        if hex.len() != 6 || pre.contains('/') { return None; }
        let name = company(if long.is_empty() { short } else { long });
        if name.is_empty() { return None; }
        Some(format!("{}\t{}", hex.to_uppercase(), name))
    }).collect::<Vec<_>>().join("\n")
}
/// "Zyxel Communications Corporation" → "Zyxel"
fn company(n: &str) -> String {
    static SUF: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)[\s,.]+(inc|incorporated|corp|corporation|co|company|ltd|limited|llc|gmbh|s\.?a|b\.?v|ag|a/s|oy|ab|plc|pte|technology|technologies|electronics|international|communications?|information|industrial|holdings?|group|shenzhen|electric)\.?$").unwrap());
    let mut x = n.trim().to_string();
    for _ in 0..6 { let y = SUF.replace(&x, "").trim().trim_end_matches([',', '.']).trim().to_string(); if y == x || y.is_empty() { break; } x = y; }
    x.chars().take(32).collect()
}
fn vendor(mac: &str) -> String {
    let h: String = mac.chars().filter(|c| c.is_ascii_hexdigit()).take(6).collect::<String>().to_uppercase();
    OUI.lock().unwrap().as_ref().and_then(|m| m.get(&h).cloned()).unwrap_or_default()
}
/// phones and new laptops use a made-up ("private") address per network
fn random_mac(mac: &str) -> bool { mac.chars().nth(1).is_some_and(|c| "26AEae".contains(c)) }
fn kind_of(name: &str, vendor: &str, upnp: &str) -> &'static str {
    let t = format!("{name} {vendor} {upnp}").to_lowercase();
    let has = |w: &[&str]| w.iter().any(|x| t.contains(x));
    static PHONE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)\b(s\d{2}|a\d{2}|note ?\d*|z ?flip\d*|z ?fold\d*|pixel ?\d*)\b").unwrap());
    if has(&["playstation", "ps5", "ps4", "xbox", "nintendo", "switch", "steam deck", "valve"]) { "console" }
    else if has(&["iphone", "android", "galaxy", "pixel", "phone", "oneplus", "xiaomi", "redmi", "huawei", "oppo", "motorola", "nokia"]) || PHONE.is_match(&t) { "phone" }
    else if has(&["ipad", "tablet", "kindle", "fire"]) { "tablet" }
    else if has(&["tv", "bravia", "roku", "chromecast", "shield", "fire tv", "appletv", "apple tv", "webos", "tizen", "vizio", "hisense", "tcl"]) { "tv" }
    else if has(&["printer", "hp ", "hewlett", "canon", "epson", "brother", "kyocera", "lexmark", "xerox"]) { "printer" }
    else if has(&["sonos", "speaker", "echo", "alexa", "homepod", "google home", "nest", "bose", "denon", "yamaha"]) { "speaker" }
    else if has(&["synology", "qnap", "nas", "western digital", "diskstation"]) { "nas" }
    else if has(&["camera", "ring", "arlo", "hikvision", "dahua", "reolink", "wyze"]) { "camera" }
    else if has(&["espressif", "tuya", "shelly", "philips lighting", "signify", "hue", "tp-link smart", "ikea", "smart", "raspberry", "mxchip", "lumi", "broadlink", "sonoff", "itead"]) { "smart" }
    else if has(&["arcadyan", "zyxel", "ubiquiti", "eero", "mikrotik", "netgear", "tp-link", "linksys", "sagemcom", "technicolor", "avm", "fritz", "huawei hg", "mesh", "extender", "access point"]) { "network" }
    else if has(&["macbook", "imac", "laptop", "desktop", "pc", "intel", "asus", "dell", "lenovo", "msi", "gigabyte", "micro-star", "asrock", "realtek", "apple"]) { "computer" }
    else { "device" }
}

/* ---- saved names and first-seen dates ---- */
fn seen_file() -> std::path::PathBuf { util::data_file("network-devices.json") }
fn seen_load() -> Value { std::fs::read_to_string(seen_file()).ok().and_then(|s| serde_json::from_str(&s).ok()).filter(Value::is_object).unwrap_or_else(|| json!({})) }

pub async fn scan_devices() -> Result<Value, String> {
    let (n, gwmac) = read_net().await?;
    let list = hosts(&n);
    let (gw, me) = (n.gw.unwrap(), n.ip.unwrap());
    let mut servers = vec![gw];
    for d in &n.dns { if is_private(*d) && !servers.contains(d) { servers.push(*d); } }
    let oui = tauri::async_runtime::spawn(oui_load());
    let l2 = list.clone();
    let alive = tauri::async_runtime::spawn_blocking(move || sweep(&l2)).await.map_err(|e| e.to_string())?;
    // Windows' neighbour table: everybody that answered ARP, even if they ignore pings
    let nb = ps::run_ps(&format!("@(Get-NetNeighbor -AddressFamily IPv4 -InterfaceIndex {} -ErrorAction SilentlyContinue | Where-Object {{ $_.State -ne 'Unreachable' -and $_.State -ne 'Incomplete' }} | ForEach-Object {{ @{{ ip = [string]$_.IPAddress; mac = [string]$_.LinkLayerAddress }} }}) | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", n.iface), false).await.unwrap_or(json!([]));
    let mut found: HashMap<Ipv4Addr, String> = HashMap::new();
    let rows = match nb { Value::Array(a) => a, v if v.is_object() => vec![v], _ => vec![] };
    for r in rows {
        let (Some(ip), mac) = (r["ip"].as_str().and_then(|s| s.parse::<Ipv4Addr>().ok()), mac_norm(r["mac"].as_str().unwrap_or(""))) else { continue };
        if mac.is_empty() || mac == "00:00:00:00:00:00" || mac == "FF:FF:FF:FF:FF:FF" || mac.starts_with("01:00:5E") || ip.is_multicast() || ip.is_broadcast() || !list.contains(&ip) && ip != gw { continue; }
        found.insert(ip, mac);
    }
    for ip in alive.keys() { found.entry(*ip).or_default(); }
    found.insert(me, n.mac.clone());
    if !gwmac.is_empty() { found.insert(gw, gwmac); } else { found.entry(gw).or_default(); }
    let ips: Vec<Ipv4Addr> = found.keys().copied().collect();
    let (i1, i2, sv) = (ips.clone(), ips.clone(), servers.clone());
    let names = tauri::async_runtime::spawn_blocking(move || ptr_names(&i1, &sv));
    let nbn = tauri::async_runtime::spawn_blocking(move || netbios(&i2));
    let up = tauri::async_runtime::spawn_blocking(|| {
        let s = ssdp(2200);
        let mut out: HashMap<Ipv4Addr, (String, String, String)> = HashMap::new();
        let mut by_ip: HashMap<Ipv4Addr, String> = HashMap::new();
        for (ip, loc, _) in s { by_ip.entry(ip).or_insert(loc); }
        std::thread::scope(|sc| {
            let hs: Vec<_> = by_ip.into_iter().take(40).map(|(ip, loc)| sc.spawn(move || {
                http(&loc, "GET", &[], "", 2000).ok().filter(|r| r.0 == 200).map(|(_, x)| (ip, (tag(&x, "friendlyName"), tag(&x, "manufacturer"), tag(&x, "modelName"))))
            })).collect();
            for h in hs { if let Ok(Some((ip, v))) = h.join() { out.insert(ip, v); } }
        });
        out
    });
    let names = names.await.unwrap_or_default();
    let nbn = nbn.await.unwrap_or_default();
    let up = up.await.unwrap_or_default();
    let _ = oui.await;
    let mut seen = seen_load();
    let had_any = seen.as_object().is_some_and(|o| !o.is_empty());
    let now = util::now_ms();
    let mut out: Vec<Value> = found.into_iter().map(|(ip, mac)| {
        let (uname, umaker, umodel) = up.get(&ip).cloned().unwrap_or_default();
        let v = if mac.is_empty() { String::new() } else { vendor(&mac) };
        let key = if mac.is_empty() { ip.to_string() } else { mac.clone() };
        let rec = seen.get(&key).cloned().unwrap_or(json!({}));
        let first = rec["first"].as_u64().unwrap_or(now);
        let custom = rec["name"].as_str().unwrap_or("").to_string();
        let auto = [nbn.get(&ip).cloned().unwrap_or_default(), names.get(&ip).cloned().unwrap_or_default(), uname.clone()].into_iter().find(|x| !x.is_empty()).unwrap_or_default();
        let maker = if !v.is_empty() { v.clone() } else { umaker.clone() };
        let private = !mac.is_empty() && random_mac(&mac);
        let mut kind = if ip == gw { "router" } else if ip == me { "this" } else { kind_of(&auto, &maker, &format!("{umaker} {umodel} {uname}")) };
        if kind == "device" && nbn.contains_key(&ip) { kind = "computer"; }
        if kind == "device" && private { kind = "phone"; }
        let model = [umaker, umodel].into_iter().filter(|x| !x.is_empty()).collect::<Vec<_>>().join(" ");
        seen[&key] = json!({ "first": first, "last": now, "name": custom, "auto": auto });
        json!({ "ip": ip.to_string(), "mac": mac, "key": key, "name": custom, "auto": auto, "maker": maker, "model": model,
            "kind": kind, "ms": alive.get(&ip), "private": private, "first": first, "new": had_any && first == now, "me": ip == me, "router": ip == gw })
    }).collect();
    out.sort_by_key(|d| { let ip: Ipv4Addr = d["ip"].as_str().unwrap_or("0.0.0.0").parse().unwrap_or(Ipv4Addr::UNSPECIFIED); (d["router"].as_bool() != Some(true), d["me"].as_bool() != Some(true), u32::from(ip)) });
    let _ = std::fs::write(seen_file(), seen.to_string());
    Ok(json!({ "devices": out, "net": n.name, "subnet": format!("{}/{}", n.ip.unwrap(), n.prefix) }))
}

/* =================== saved router login (encrypted) =================== */
fn login_file() -> std::path::PathBuf { util::data_file("router-login.json") }
fn login_get() -> Option<(String, String)> {
    let v: Value = std::fs::read_to_string(login_file()).ok().and_then(|s| serde_json::from_str(&s).ok())?;
    let user = v["user"].as_str().unwrap_or("").to_string();
    let pass = tools::decrypt_key(v["pass"].as_str().unwrap_or(""));
    if user.is_empty() && pass.is_empty() { None } else { Some((user, pass)) }
}

/* =================== the router page inside the book =================== */
const VIEW: &str = "twb-rtv";
static ROUTER_HOSTS: [&str; 22] = ["routerlogin.net", "routerlogin.com", "tplinkwifi.net", "tplinklogin.net", "tplinkmodem.net", "tplinkrepeater.net", "fritz.box", "speedport.ip",
    "router.asus.com", "www.asusrouter.com", "asusrouter.com", "mywifiext.net", "linksyssmartwifi.com", "myrouter.local", "dlinkrouter.local", "miwifi.com", "tendawifi.com",
    "192.168.ip", "huaweimobilewifi.com", "zyxel.home", "netgear.home", "home"];
fn host_ok(h: &str) -> bool {
    if let Ok(ip) = h.trim_matches(['[', ']']).parse::<Ipv4Addr>() { return is_private(ip); }
    let h = h.to_lowercase();
    ROUTER_HOSTS.contains(&h.as_str()) || [".lan", ".home", ".box", ".local", ".router", ".home.arpa", ".gateway"].iter().any(|s| h.ends_with(s)) || !h.contains('.')
}
fn nav_ok(u: &url::Url) -> bool {
    u.as_str() == "about:blank" || ((u.scheme() == "http" || u.scheme() == "https") && u.username().is_empty() && u.host_str().is_some_and(host_ok))
}
fn router_url() -> String {
    let n = NET.lock().unwrap().clone();
    let page = IGD.lock().unwrap().as_ref().map(|g| g.page.clone()).unwrap_or_default();
    if let Ok(u) = url::Url::parse(&page) { if nav_ok(&u) && u.host_str() == n.gw.map(|g| g.to_string()).as_deref() { return page; } }
    n.gw.map(|g| format!("http://{g}/")).unwrap_or_else(|| "about:blank".into())
}
/// fills a saved login into the router's sign-in form (never submits by itself)
fn fill_js() -> Option<String> {
    let (u, p) = login_get()?;
    Some(format!(r#"(function(){{var U={},P={};function v(e){{return e&&e.offsetParent!==null&&!e.disabled&&!e.readOnly}}
function put(e,x){{if(!e||e.value)return;var s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;s.call(e,x);e.dispatchEvent(new Event('input',{{bubbles:true}}));e.dispatchEvent(new Event('change',{{bubbles:true}}))}}
function go(){{var ps=[].slice.call(document.querySelectorAll('input[type=password]')).filter(v);if(!ps.length)return false;var p=ps[0];
var all=[].slice.call(document.querySelectorAll('input')).filter(function(e){{return v(e)&&/^(text|email|tel|)$/i.test(e.type)}});
var u=null;for(var i=0;i<all.length;i++){{if(all[i].compareDocumentPosition(p)&Node.DOCUMENT_POSITION_FOLLOWING)u=all[i]}}
if(U&&u)put(u,U);put(p,P);return true}}
var n=0,t=setInterval(function(){{if(go()||++n>20)clearInterval(t)}},500)}})();"#,
        serde_json::to_string(&u).unwrap(), serde_json::to_string(&p).unwrap()))
}

fn view(app: &AppHandle) -> Option<tauri::Webview> { app.get_webview(VIEW) }

#[tauri::command]
pub async fn rt_view(window: tauri::Window, app: AppHandle, x: f64, y: f64, w: f64, h: f64, go: Option<String>) -> Result<Value, String> {
    let (pos, size) = crate::ai::rect(x, y, w, h)?;
    if NET.lock().unwrap().gw.is_none() { read_net().await?; }
    let start = router_url();
    let v = match view(&app) {
        Some(v) => {
            crate::shell::bring(&window, &v);
            let _ = v.set_position(pos);
            let _ = v.set_size(size);
            let _ = v.show();
            match go.as_deref() {
                Some("home") => { let _ = v.navigate(start.parse().map_err(|_| "Bad address")?); }
                Some("back") => { let _ = v.eval("history.back()"); }
                Some("reload") => { let _ = v.reload(); }
                Some("fill") => { if let Some(js) = fill_js() { let _ = v.eval(&js); } }
                _ => {}
            }
            v
        }
        None => {
            let b = tauri::webview::WebviewBuilder::new(VIEW, WebviewUrl::External(start.parse().map_err(|_| "Bad address")?))
                .background_color(tauri::window::Color(20, 14, 28, 255))
                .data_directory(util::data_dir().join("router-web"))
                .on_navigation(nav_ok)
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                .on_download(|_, e| match e {
                    tauri::webview::DownloadEvent::Requested { destination, .. } => {
                        let name = destination.file_name().map(|n| crate::videocut::clean_name(&n.to_string_lossy())).unwrap_or_default();
                        let dir = dirs::download_dir().unwrap_or_else(std::env::temp_dir);
                        *destination = dir.join(if name.is_empty() { "router-backup".into() } else { name });
                        true
                    }
                    _ => true,
                })
                .on_page_load(|wv, p| {
                    if p.event() == tauri::webview::PageLoadEvent::Finished && nav_ok(p.url()) && p.url().scheme() != "about" {
                        if let Some(js) = fill_js() { let _ = wv.eval(&js); }
                    }
                });
            let v = window.add_child(b, pos, size).map_err(|e| e.to_string())?;
            let _ = v.set_auto_resize(false);
            v
        }
    };
    if go.is_some() { let _ = v.set_focus(); }
    Ok(json!({ "url": start }))
}
#[tauri::command]
pub async fn rt_view_move(window: tauri::Window, app: AppHandle, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    let (pos, size) = crate::ai::rect(x, y, w, h)?;
    let v = view(&app).ok_or("Nothing showing")?;
    if !crate::shell::mine(&window, &v) { return Ok(()); }
    let _ = v.set_position(pos);
    let _ = v.set_size(size);
    Ok(())
}
#[tauri::command]
pub async fn rt_view_hide(window: tauri::Window, app: AppHandle) {
    if let Some(v) = view(&app).filter(|v| crate::shell::mine(&window, v)) { let _ = v.hide(); crate::webtune::sleep(&v); }
}

/// the Wi-Fi band this PC is connected on ("2.4", "5", "6"), "wired", or "" when unknown
async fn this_band(alias: &str, desc: &str) -> String {
    let wifi = Regex::new(r"(?i)wi-?fi|wireless|wlan|802\.11").unwrap();
    if !wifi.is_match(alias) && !wifi.is_match(desc) { return if alias.is_empty() { String::new() } else { "wired".into() }; }
    let Ok(o) = util::hidden_cmd("netsh").args(["wlan", "show", "interfaces"]).output().await else { return String::new() };
    let t = String::from_utf8_lossy(&o.stdout).to_string();
    if let Some(c) = Regex::new(r"(?im)^\s*Band\s*:\s*([0-9.]+)\s*GHz").unwrap().captures(&t) { return c[1].trim_end_matches(".0").to_string(); }
    if let Some(c) = Regex::new(r"(?im)^\s*Channel\s*:\s*(\d+)").unwrap().captures(&t) {
        let ch: u32 = c[1].parse().unwrap_or(0);
        return if (1..=14).contains(&ch) { "2.4".into() } else if ch >= 32 { "5".into() } else { String::new() };
    }
    String::new()
}

/* =================== commands =================== */
#[tauri::command]
pub async fn rt_info() -> Result<Value, String> {
    let _g = util::single("router-info")?;
    let (n, gwmac) = read_net().await?;
    let gw = n.gw.unwrap();
    let igd = tauri::async_runtime::spawn_blocking(move || find_igd(&ssdp(2500), gw)).await.map_err(|e| e.to_string())?;
    let ext = igd.as_ref().and_then(|g| soap(g, "GetExternalIPAddress", &[]).ok()).map(|x| tag(&x, "NewExternalIPAddress")).unwrap_or_default();
    *IGD.lock().unwrap() = igd.clone();
    oui_load().await;
    let maker = if igd.as_ref().is_some_and(|g| !g.maker.is_empty()) { igd.as_ref().unwrap().maker.clone() } else { vendor(&gwmac) };
    let login = login_get();
    let band = this_band(&n.alias, &n.desc).await;
    Ok(json!({
        "band": band,
        "gw": gw.to_string(), "ip": n.ip.map(|i| i.to_string()), "prefix": n.prefix, "adapter": n.alias, "adapterDesc": n.desc, "net": n.name, "mac": n.mac, "gwmac": gwmac,
        "upnp": igd.is_some(), "name": igd.as_ref().map(|g| g.name.clone()).unwrap_or_default(), "maker": maker, "model": igd.as_ref().map(|g| g.model.clone()).unwrap_or_default(),
        "ext": ext, "cgnat": ext.parse::<Ipv4Addr>().is_ok_and(|e| is_private(e) || (e.octets()[0] == 100 && (64..128).contains(&e.octets()[1]))),
        "page": router_url(), "login": login.as_ref().map(|l| l.0.clone()), "hasLogin": login.is_some()
    }))
}

fn igd() -> Result<Igd, String> { IGD.lock().unwrap().clone().ok_or_else(|| "The router doesn’t answer UPnP (it’s off or not supported). Use the router page to forward ports.".to_string()) }

#[tauri::command]
pub async fn rt_maps() -> Result<Value, String> {
    let g = igd()?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut out = vec![];
        for i in 0..256u32 {
            let Ok(x) = soap(&g, "GetGenericPortMappingEntry", &[("NewPortMappingIndex", i.to_string())]) else { break };
            out.push(json!({ "ext": tag(&x, "NewExternalPort").parse::<u32>().unwrap_or(0), "proto": tag(&x, "NewProtocol"), "int": tag(&x, "NewInternalPort").parse::<u32>().unwrap_or(0),
                "to": tag(&x, "NewInternalClient"), "on": tag(&x, "NewEnabled") != "0", "desc": tag(&x, "NewPortMappingDescription"), "lease": tag(&x, "NewLeaseDuration").parse::<u64>().unwrap_or(0),
                "remote": tag(&x, "NewRemoteHost") }));
        }
        Ok(json!({ "maps": out }))
    }).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn rt_map_add(p: Value) -> Result<Value, String> {
    let g = igd()?;
    let ports = crate::winsec::parse_ports(p["ports"].as_str().unwrap_or(""))?;
    let total: u32 = ports.iter().map(|(a, b)| (*b - *a) as u32 + 1).sum();
    if total > 100 { return Err("At most 100 ports at once".into()); }
    let proto = p["proto"].as_str().filter(|x| ["TCP", "UDP", "Both"].contains(x)).ok_or("Invalid")?.to_string();
    let to: Ipv4Addr = p["to"].as_str().and_then(|s| s.parse().ok()).ok_or("Choose a device")?;
    let n = NET.lock().unwrap().clone();
    if !is_private(to) || n.gw == Some(to) { return Err("Choose a device on your home network".into()); }
    let inner: Option<u16> = p["inner"].as_str().filter(|s| !s.trim().is_empty()).map(|s| s.trim().parse::<u16>().map_err(|_| "Inside port is a number 1–65535")).transpose()?.filter(|x| *x > 0);
    if inner.is_some() && total > 1 { return Err("An inside port can only be set when forwarding one port".into()); }
    let desc: String = p["name"].as_str().unwrap_or("").chars().filter(|c| !c.is_control()).take(40).collect::<String>().trim().to_string();
    let desc = if desc.is_empty() { "The Windows Book".to_string() } else { format!("{desc} (The Windows Book)") };
    tauri::async_runtime::spawn_blocking(move || {
        let protos: Vec<&str> = if proto == "Both" { vec!["TCP", "UDP"] } else { vec![proto.as_str()] };
        let mut done = 0;
        for (a, b) in &ports {
            for port in *a..=*b {
                for pr in &protos {
                    let args = |lease: &str| vec![("NewRemoteHost", String::new()), ("NewExternalPort", port.to_string()), ("NewProtocol", pr.to_string()), ("NewInternalPort", inner.unwrap_or(port).to_string()),
                        ("NewInternalClient", to.to_string()), ("NewEnabled", "1".to_string()), ("NewPortMappingDescription", desc.clone()), ("NewLeaseDuration", lease.to_string())];
                    match soap(&g, "AddPortMapping", &args("0")) {
                        Ok(_) => done += 1,
                        Err(e) if e == "permanent" || e.contains("402") => { soap(&g, "AddPortMapping", &args("604800")).map_err(|e| format!("Port {port} {pr}: {e}"))?; done += 1; }
                        Err(e) => return Err(format!("Port {port} {pr}: {e}")),
                    }
                }
            }
        }
        Ok(json!({ "ok": true, "done": done }))
    }).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn rt_map_del(ext: u32, proto: String) -> Result<Value, String> {
    let g = igd()?;
    if !(1..=65535).contains(&ext) || !["TCP", "UDP"].contains(&proto.as_str()) { return Err("Invalid".into()); }
    tauri::async_runtime::spawn_blocking(move || soap(&g, "DeletePortMapping", &[("NewRemoteHost", String::new()), ("NewExternalPort", ext.to_string()), ("NewProtocol", proto)]).map(|_| json!({ "ok": true })))
        .await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn rt_devices() -> Result<Value, String> {
    let _g = util::single("router-scan")?;
    scan_devices().await
}

#[tauri::command]
pub fn rt_rename(key: String, name: String) -> Result<bool, String> {
    if key.len() > 20 || name.chars().count() > 40 { return Err("Invalid".into()); }
    let mut s = seen_load();
    if s.get(&key).is_none() { return Err("Scan again first".into()); }
    s[&key]["name"] = json!(name.chars().filter(|c| !c.is_control()).collect::<String>().trim());
    std::fs::write(seen_file(), s.to_string()).map_err(|e| e.to_string())?;
    Ok(true)
}

/// save (or with both empty: forget) the router login
#[tauri::command]
pub fn rt_login(user: String, pass: String) -> Result<bool, String> {
    if user.chars().count() > 80 || pass.chars().count() > 200 { return Err("Too long".into()); }
    if user.is_empty() && pass.is_empty() { let _ = std::fs::remove_file(login_file()); return Ok(false); }
    std::fs::write(login_file(), json!({ "user": user, "pass": tools::encrypt_key(&pass) }).to_string()).map_err(|e| e.to_string())?;
    Ok(true)
}

/// the router page in the normal browser
#[tauri::command]
pub fn rt_browser(app: AppHandle) -> Result<bool, String> {
    use tauri_plugin_opener::OpenerExt;
    let u = router_url();
    if !u.starts_with("http") { return Err("No router found".into()); }
    app.opener().open_url(u, None::<&str>).map_err(|e| e.to_string())?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pieces() {
        assert_eq!(mac_norm("a4-5e-60-11-22-33"), "A4:5E:60:11:22:33");
        assert_eq!(mac_norm("xx"), "");
        assert!(random_mac("DA:A1:19:00:00:01") && !random_mac("A4:5E:60:11:22:33"));
        assert_eq!(rev_name("192.168.1.20".parse().unwrap()), "20.1.168.192.in-addr.arpa");
        let n = Net { gw: Some("192.168.1.1".parse().unwrap()), ip: Some("192.168.1.20".parse().unwrap()), prefix: 24, ..Default::default() };
        let h = hosts(&n);
        assert_eq!(h.len(), 253);
        assert!(!h.contains(&"192.168.1.20".parse().unwrap()) && h.contains(&"192.168.1.1".parse().unwrap()) && !h.contains(&"192.168.1.255".parse().unwrap()));
        let big = Net { prefix: 16, ..n.clone() };
        assert_eq!(hosts(&big).len(), 253);
        assert!(nav_ok(&"http://192.168.1.1/login".parse().unwrap()) && nav_ok(&"https://fritz.box/".parse().unwrap()) && nav_ok(&"http://routerlogin.net".parse().unwrap()));
        assert!(!nav_ok(&"https://google.com/".parse().unwrap()) && !nav_ok(&"http://8.8.8.8/".parse().unwrap()) && !nav_ok(&"file:///C:/".parse().unwrap()) && !nav_ok(&"http://user@192.168.1.1/".parse().unwrap()));
        assert_eq!(clean_host("Johns-iPhone.lan."), "Johns iPhone");
        assert_eq!(clean_host("192-168-1-5.home"), "");
        assert_eq!(clean_host("device-314.lan"), "");
        assert_eq!(clean_host("lan"), "");
        assert_eq!(company("Zyxel Communications Corporation"), "Zyxel");
        assert_eq!(company("MXCHIP Information Technology Co., Ltd."), "MXCHIP");
        assert_eq!(company("Apple, Inc."), "Apple");
        assert_eq!(kind_of("frode s s20 ultra", "", ""), "phone");
        assert_eq!(kind_of("", "Sony Interactive Entertainment", "PlayStation 5"), "console");
        assert_eq!(kind_of("Galaxy-S23", "", ""), "phone");
        assert_eq!(unchunk("4\r\nWiki\r\n5\r\npedia\r\n0\r\n\r\n"), "Wikipedia");
        assert_eq!(tag("<root><s:friendlyName>R &amp; D</s:friendlyName></root>", "friendlyName"), "R & D");
        assert_eq!(oui_compact("00:00:0C\tCisco\tCisco Systems, Inc\n00:1B:C5:00:00:00/36\tX\tY\nA4:5E:60\tApple\tApple, Inc."), "00000C\tCisco Systems\nA45E60\tApple");
    }
    #[test]
    fn dns_parse() {
        // a PTR answer: 20.1.168.192.in-addr.arpa → laptop.lan (with a name pointer)
        let mut b = dns_query(7, "20.1.168.192.in-addr.arpa", 12);
        b[2] = 0x81; b[3] = 0x80; b[7] = 1;
        b.extend_from_slice(&[0xC0, 12, 0, 12, 0, 1, 0, 0, 0, 60, 0, 12, 6, b'l', b'a', b'p', b't', b'o', b'p', 3, b'l', b'a', b'n', 0]);
        assert_eq!(dns_ptrs(&b), vec![("20.1.168.192.in-addr.arpa".to_string(), "laptop.lan".to_string())]);
    }
    #[test]
    #[ignore]
    fn live_router() {
        let r = tauri::async_runtime::block_on(rt_info()).unwrap();
        println!("INFO {r}");
        let d = tauri::async_runtime::block_on(scan_devices()).unwrap();
        for x in d["devices"].as_array().unwrap() { println!("DEV {} {} {} {} {} {}", x["ip"], x["mac"], x["auto"], x["maker"], x["kind"], x["ms"]); }
        if r["upnp"].as_bool() == Some(true) { println!("MAPS {}", tauri::async_runtime::block_on(rt_maps()).unwrap()); }
    }
}
