//! Settings chapter engine. (Rust port of winsettings.js)
//!
//! Every setting here changes the real Windows setting.
//! - Reading: one small PowerShell per section (no admin), scripts in ps/read_*.ps1.
//! - Changing: the page only sends a setting id and a value. This file checks the value
//!   against the setting's own list / range and builds the PowerShell itself, so the
//!   page can never send commands or paths.
//! - Settings marked Admin ask Windows for permission (UAC) when changed.

use crate::{ps, util};
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

const PRE: &str = include_str!("../ps/ws_pre.ps1");
pub(crate) const PRE_PS: &str = PRE;
const AUDIO: &str = include_str!("../ps/ws_audio.ps1");
const OUT: &str = "| ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'";
const CATS: [&str; 12] = ["system", "boot", "display", "sound", "power", "network", "devices", "personal", "startup", "apps", "update", "privacy"];

fn read_script(cat: &str) -> Option<&'static str> {
    Some(match cat {
        "system" => include_str!("../ps/read_system.ps1"),
        "boot" => include_str!("../ps/read_boot.ps1"),
        "display" => include_str!("../ps/read_display.ps1"),
        "power" => include_str!("../ps/read_power.ps1"),
        "network" => include_str!("../ps/read_network.ps1"),
        "personal" => include_str!("../ps/read_personal.ps1"),
        "startup" => include_str!("../ps/read_apps.ps1"),
        "apps" => include_str!("../ps/read_store.ps1"),
        "devices" => include_str!("../ps/read_devices.ps1"),
        "update" => include_str!("../ps/read_update.ps1"),
        "privacy" => include_str!("../ps/read_privacy.ps1"),
        c if crate::winsec::CATS.contains(&c) => return crate::winsec::read_script(c),
        _ => return None,
    })
}

const PERS: &str = r"HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize";
const ADVX: &str = r"HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced";
const WU: &str = r"HKLM:\SOFTWARE\Microsoft\WindowsUpdate\UX\Settings";
const DX: &str = r"HKCU:\Software\Microsoft\DirectX\UserGpuPreferences";
const CS: &str = r"HKCU:\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore";
const CAPS: [(&str, &str); 12] = [("location", "Location"), ("webcam", "Camera"), ("microphone", "Microphone"), ("userNotificationListener", "Notifications"), ("contacts", "Contacts"),
    ("appointments", "Calendar"), ("phoneCallHistory", "Call history"), ("graphicsCaptureProgrammatic", "Screenshots & screen recording"),
    ("documentsLibrary", "Documents"), ("picturesLibrary", "Pictures"), ("videosLibrary", "Videos"), ("broadFileSystemAccess", "File system")];

fn open_target(key: &str) -> Option<&'static str> {
    Some(match key {
        "display" => "ms-settings:display", "graphics" => "ms-settings:display-advancedgraphics", "sound" => "ms-settings:sound", "mixer" => "ms-settings:apps-volume",
        "power" => "ms-settings:powersleep", "network" => "ms-settings:network-status", "personal" => "ms-settings:personalization", "taskbar" => "ms-settings:taskbar",
        "apps" => "ms-settings:appsfeatures", "defaults" => "ms-settings:defaultapps", "startup" => "ms-settings:startupapps", "update" => "ms-settings:windowsupdate",
        "updateNow" => "ms-settings:windowsupdate-action", "history" => "ms-settings:windowsupdate-history", "privacy" => "ms-settings:privacy", "security" => "windowsdefender:",
        "recovery" => "ms-settings:recovery", "virus" => "windowsdefender://threat/", "firewall" => "windowsdefender://network/", "coreiso" => "windowsdefender://coreisolation/",
        "devenc" => "ms-settings:deviceencryption", "optfeat" => "ms-settings:optionalfeatures", "about" => "ms-settings:about", "nightlight" => "ms-settings:nightlight", "bluetooth" => "ms-settings:bluetooth",
        "devices" => "ms-settings:devices", "printers" => "ms-settings:printers", "mouse" => "ms-settings:mousetouchpad",
        _ => return None,
    })
}

/* ---------- small helpers ---------- */
pub(crate) fn arg(o: Value) -> String { crate::ps::arg(o) }
pub(crate) fn st(d: &Value, k: &str) -> String {
    match d.get(k) {
        Some(Value::String(s)) => s.clone(),
        Some(Value::Number(n)) => num_text(n.as_f64().unwrap_or(0.0)),
        Some(Value::Bool(b)) => b.to_string(),
        _ => String::new(),
    }
}
fn num_text(f: f64) -> String {
    if f.fract() == 0.0 && f.abs() < 1e15 { format!("{}", f as i64) } else { format!("{f}") }
}
/// JavaScript's +x
pub(crate) fn num(v: Option<&Value>) -> f64 {
    match v {
        Some(Value::Number(n)) => n.as_f64().unwrap_or(f64::NAN),
        Some(Value::String(s)) if s.trim().is_empty() => 0.0,
        Some(Value::String(s)) => s.trim().parse().unwrap_or(f64::NAN),
        Some(Value::Bool(b)) => if *b { 1.0 } else { 0.0 },
        Some(Value::Null) => 0.0,
        _ => f64::NAN,
    }
}
pub(crate) fn truthy(f: f64) -> bool {
    f != 0.0 && !f.is_nan()
}
/// [].concat(x): a list even when PowerShell wrote a single object
pub(crate) fn arr(v: Option<&Value>) -> Vec<Value> {
    match v {
        Some(Value::Array(a)) => a.clone(),
        // Windows PowerShell 5.1 sometimes writes a list as { "value": [...], "Count": n }
        Some(Value::Object(o)) if o.len() == 2 && o.contains_key("Count") && o.get("value").is_some_and(Value::is_array) => o["value"].as_array().cloned().unwrap_or_default(),
        Some(Value::Null) | None => vec![],
        Some(x) => vec![x.clone()],
    }
}
pub(crate) fn opt_list(items: &[(&str, &str)]) -> Value {
    Value::Array(items.iter().map(|(a, b)| json!([a, b])).collect())
}

/* ---------- saved preferences (winsettings.json) ---------- */
fn prefs() -> Value {
    std::fs::read_to_string(util::data_file("winsettings.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_else(|| json!({}))
}
fn set_pref(k: &str, v: Value) {
    let mut p = prefs();
    if !p.is_object() { p = json!({}); }
    p[k] = v;
    let _ = std::fs::write(util::data_file("winsettings.json"), p.to_string());
}

/// last read per section (startup ids, adapters, plans, devices…): changes must match it
static LAST: Lazy<Mutex<HashMap<&'static str, Value>>> = Lazy::new(|| Mutex::new(HashMap::new()));
/// "Spotify.lnk" → "Spotify"; Store apps use their own name
fn startup_title(x: &Value) -> String {
    static LNK: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)\.lnk$").unwrap());
    let l = st(x, "label");
    if !l.is_empty() { l } else { LNK.replace(&st(x, "name"), "").to_string() }
}
pub(crate) fn last_set(k: &'static str, v: Value) {
    if let Ok(mut l) = LAST.lock() { l.insert(k, v); }
}
pub(crate) fn last_get(k: &str) -> Option<Value> {
    LAST.lock().ok().and_then(|l| l.get(k).cloned())
}

const TIMES: [(i64, &str); 14] = [(60, "1 minute"), (120, "2 minutes"), (180, "3 minutes"), (300, "5 minutes"), (600, "10 minutes"), (900, "15 minutes"), (1200, "20 minutes"), (1800, "30 minutes"), (2700, "45 minutes"), (3600, "1 hour"), (7200, "2 hours"), (10800, "3 hours"), (18000, "5 hours"), (0, "Never")];
fn fmt_time(t: i64) -> String {
    TIMES.iter().find(|x| x.0 == t).map(|x| x.1.to_string()).unwrap_or_else(|| if t > 0 { format!("{} minutes", (t as f64 / 60.0).round() as i64) } else { "Never".into() })
}
fn t_opts(cur: i64) -> Value {
    let mut v: Vec<Value> = TIMES.iter().map(|(a, n)| json!([a.to_string(), n])).collect();
    if !(TIMES.iter().any(|x| x.0 == cur) || cur < 0) { v.push(json!([cur.to_string(), fmt_time(cur)])); }
    Value::Array(v)
}
const DNS: [(&str, &str, &[&str]); 6] = [
    ("auto", "Automatic (from your router / provider)", &[]),
    ("cloudflare", "Cloudflare — 1.1.1.1", &["1.1.1.1", "1.0.0.1"]),
    ("cloudflare-family", "Cloudflare for Families — 1.1.1.3 (blocks malware & adult sites)", &["1.1.1.3", "1.0.0.3"]),
    ("google", "Google — 8.8.8.8", &["8.8.8.8", "8.8.4.4"]),
    ("quad9", "Quad9 (blocks malware sites) — 9.9.9.9", &["9.9.9.9", "149.112.112.112"]),
    ("adguard", "AdGuard (blocks ads) — 94.140.14.14", &["94.140.14.14", "94.140.15.15"]),
];
fn dx_get(s: &str, k: &str) -> i64 {
    s.split(';').find_map(|p| p.strip_prefix(&format!("{k}=")).and_then(|v| v.parse().ok())).unwrap_or(0)
}

/* ---------- dates (no extra crates) ---------- */
fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d - 1;
    era * 146097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719468
}
/// "2026-12-09T10:00:00Z" → ms since 1970
fn parse_utc(s: &str) -> Option<i64> {
    let b = s.trim();
    let n = |a: usize, l: usize| b.get(a..a + l)?.parse::<i64>().ok();
    let (y, mo, d, h, mi, se) = (n(0, 4)?, n(5, 2)?, n(8, 2)?, n(11, 2).unwrap_or(0), n(14, 2).unwrap_or(0), n(17, 2).unwrap_or(0));
    Some(((days_from_civil(y, mo, d) * 86400) + h * 3600 + mi * 60 + se) * 1000)
}
fn fmt_date(ms: i64) -> String {
    let z = ms.div_euclid(86_400_000) + 719468;
    let era = z.div_euclid(146097);
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    const MON: [&str; 12] = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    format!("{d} {} {y}", MON[(m - 1) as usize])
}

/* ---------- System: every part of the PC, with live readings (from the PC Monitor's engine) ---------- */
fn monitor_now() -> Value {
    for _ in 0..20 {
        let m = crate::monitor::snapshot();
        if !m["static"].is_null() && !m["cpu"].is_null() { return m; }
        std::thread::sleep(std::time::Duration::from_millis(250));
    }
    crate::monitor::snapshot()
}
pub(crate) fn gb(b: f64) -> String {
    if !(b > 0.0) { return String::new(); }
    let g = b / 1073741824.0;
    if g >= 1000.0 { format!("{:.1} TB", g / 1024.0) } else if g >= 10.0 { format!("{g:.0} GB") } else { format!("{g:.1} GB") }
}
fn unit(v: Option<&Value>, u: &str, dec: usize) -> String {
    match v.and_then(Value::as_f64).filter(|f| f.is_finite() && *f > 0.0) {
        Some(f) => if u == "%" { format!("{f:.dec$}%") } else { format!("{f:.dec$} {u}") },
        None => String::new(),
    }
}
fn infos(items: Vec<(String, String)>) -> Value {
    json!({ "k": "infos", "items": items.into_iter().map(|(a, b)| json!([a, b])).collect::<Vec<_>>() })
}
fn kv(items: &[(&str, String)]) -> Value {
    infos(items.iter().map(|(a, b)| (a.to_string(), b.clone())).collect())
}
fn specs(s: &mut Vec<Value>, m: &Value) {
    let stc = &m["static"];
    if stc.is_null() { s.push(json!({ "title": "Hardware", "rows": [{ "k": "note", "text": "Reading the hardware… open System again in a moment." }] })); return; }
    let lhm = m["lhm"].as_bool() == Some(true);
    let lhm_note = json!({ "k": "note", "text": "Temperatures, fans and power of every part show when LibreHardwareMonitor is running (see PC Monitor → Sensors)." });

    // motherboard
    let (b, bi) = (&stc["board"], &stc["bios"]);
    let mut rows = vec![kv(&[("Maker", st(b, "maker")), ("Model", st(b, "model")), ("Revision", st(b, "version")),
        ("BIOS", [st(bi, "vendor"), st(bi, "version")].into_iter().filter(|x| !x.is_empty()).collect::<Vec<_>>().join(" ")), ("BIOS date", st(bi, "date"))])];
    let sens: Vec<(String, String)> = arr(m["board"].get("temps")).iter().map(|t| (st(t, "name"), unit(t.get("v"), "°C", 0)))
        .chain(arr(m["board"].get("fans")).iter().map(|f| (st(f, "name"), unit(f.get("rpm"), "RPM", 0)))).collect();
    if !sens.is_empty() { rows.push(json!({ "k": "sub", "text": "Sensors now" })); rows.push(infos(sens)); }
    s.push(json!({ "title": "Motherboard & BIOS", "rows": rows }));

    // processor
    let c = &stc["cpu"];
    s.push(json!({ "title": "Processor (CPU)", "rows": [kv(&[("Model", st(c, "name")), ("Cores", format!("{} cores · {} threads", st(c, "cores"), st(c, "threads"))),
        ("Base clock", unit(c.get("maxGhz"), "GHz", 2)), ("Socket", st(c, "socket")),
        ("Load now", unit(m.get("cpu"), "%", 0)), ("Clock now", unit(m.get("cpuClock"), "MHz", 0)), ("Temperature", unit(m.get("cpuTemp"), "°C", 0)), ("Power", unit(m.get("cpuPower"), "W", 0))])] }));

    // memory
    let sticks = arr(stc.get("ram"));
    let (tot, used) = (num(m["mem"].get("total")), num(m["mem"].get("used")));
    let first = sticks.first().cloned().unwrap_or(Value::Null);
    let temps = arr(m.get("ramTemps"));
    let rows = vec![
        kv(&[("Installed", gb(tot)), ("In use", if tot > 0.0 { format!("{} ({:.0}%)", gb(used), used / tot * 100.0) } else { String::new() }),
            ("Type", st(&first, "type")), ("Speed", unit(first.get("mhz"), "MT/s", 0)), ("Sticks", sticks.len().to_string())]),
        json!({ "k": "sub", "text": "Each stick" }),
        infos(sticks.iter().enumerate().map(|(i, x)| {
            let t = temps.get(i).map(|t| unit(t.get("temp"), "°C", 0)).filter(|t| !t.is_empty()).map(|t| format!(" · {t}")).unwrap_or_default();
            (format!("Slot {}", st(x, "slot")), [gb(num(x.get("size"))), st(x, "type"), unit(x.get("mhz"), "MT/s", 0), st(x, "maker"), st(x, "part").trim().to_string()]
                .into_iter().filter(|v| !v.is_empty()).collect::<Vec<_>>().join(" · ") + &t)
        }).collect()),
    ];
    s.push(json!({ "title": "Memory (RAM)", "rows": rows }));

    // graphics
    let g = &m["gpu"];
    for (i, x) in arr(stc.get("gpus")).iter().enumerate() {
        let vram = num(x.get("vram"));
        let mut items = vec![("Model", st(x, "model")), ("Maker", st(x, "vendor")), ("Video memory (VRAM)", if vram > 0.0 { gb(vram * 1048576.0) } else { String::new() })];
        if i == 0 && !g.is_null() {
            let (vu, vt) = (num(g.get("vramUsed")), num(g.get("vramTotal")));
            let pw = unit(g.get("power"), "W", 0);
            let pl = unit(g.get("powerLimit"), "W", 0);
            items.extend([("Driver", st(g, "driver")), ("Load now", unit(g.get("load"), "%", 0)),
                ("VRAM in use", if vu > 0.0 { format!("{}{}", gb(vu * 1048576.0), if vt > 0.0 { format!(" of {}", gb(vt * 1048576.0)) } else { String::new() }) } else { String::new() }),
                ("Temperature", unit(g.get("temp"), "°C", 0)), ("Hot spot", unit(g.get("hotspot"), "°C", 0)), ("Memory temp", unit(g.get("memTemp"), "°C", 0)),
                ("Core clock", unit(g.get("clock"), "MHz", 0)), ("Memory clock", unit(g.get("memClock"), "MHz", 0)),
                ("Power", if !pw.is_empty() && !pl.is_empty() { format!("{pw} of {pl}") } else { pw }), ("Fan", unit(g.get("fan"), "%", 0))]);
        }
        s.push(json!({ "title": format!("Graphics card (GPU){}", if i > 0 { format!(" {}", i + 1) } else { String::new() }), "rows": [kv(&items)] }));
    }

    // power supply
    let psu = &m["psu"];
    let rows = match psu.get("sensor").filter(|v| !v.is_null()) {
        Some(p) => vec![kv(&[("Model", st(p, "name")), ("Output now", unit(p.get("power"), "W", 0)), ("Temperature", unit(p.get("temp"), "°C", 0)), ("Fan", unit(p.get("fan"), "RPM", 0))])],
        None => {
            let (cw, gw) = (num(psu.get("cpuW")).max(0.0), num(psu.get("gpuW")).max(0.0));
            let est = match (cw > 0.0, gw > 0.0) {
                (true, true) => format!("about {:.0} W (CPU {cw:.0} W + GPU {gw:.0} W + ~50 W for the rest)", cw + gw + 50.0),
                (false, true) => format!("graphics card {gw:.0} W (the CPU’s power is only measured with LibreHardwareMonitor)"),
                (true, false) => format!("CPU {cw:.0} W"),
                _ => String::new(),
            };
            vec![kv(&[("Model", "not reported to Windows".into()), ("Power used now", est)]),
                json!({ "k": "note", "text": "A power supply only reports its model and readings if it has a USB link (Corsair iCUE / HXi / RMi, NZXT, Thermaltake…) and LibreHardwareMonitor is running. Otherwise the model is on the sticker on its side." })]
        }
    };
    s.push(json!({ "title": "Power supply (PSU)", "rows": rows }));

    // storage
    let mut rows = vec![];
    for x in arr(m.get("disks")) {
        let (t, f) = (st(&x, "type"), st(&x, "iface"));
        let kind = if t == "SSD" && f.contains("NVMe") { "NVMe SSD".to_string() } else if t == "HD" { "Hard disk (HDD)".to_string() } else { t };
        let hours = num(x.get("hours"));
        let health = { let h = st(&x, "health"); if h.is_empty() { st(&x, "smart") } else { h } };
        rows.push(json!({ "k": "sub", "text": format!("{} — {}", st(&x, "name"), gb(num(x.get("size")))) }));
        rows.push(kv(&[("Type", kind), ("Connection", f), ("Health", health), ("Temperature", unit(x.get("temp"), "°C", 0)),
            ("Worn", unit(x.get("wear"), "%", 0)), ("Powered on", if hours > 0.0 { format!("{hours:.0} hours") } else { String::new() }),
            ("Busy now", unit(x.get("busy"), "%", 0)), ("Read / write errors", if x["errors"].is_number() { st(&x, "errors") } else { String::new() })]));
    }
    let drives = arr(m.get("drives"));
    if !drives.is_empty() {
        rows.push(json!({ "k": "sub", "text": "Drives" }));
        rows.push(infos(drives.iter().map(|d| {
            let (sz, us) = (num(d.get("size")), num(d.get("used")));
            (st(d, "mount"), format!("{} free of {} · {}", gb(sz - us), gb(sz), st(d, "type")))
        }).collect()));
    }
    if !lhm { rows.push(lhm_note); }
    s.push(json!({ "title": "Storage (SSD & HDD)", "rows": rows }));
}

/* ---------- the rows each section shows (built from what Windows reported) ---------- */
fn schema(cat: &str, d: &Value) -> Vec<Value> {
    let mut s: Vec<Value> = vec![];
    match cat {
        "system" => {
            let up = sysinfo::System::uptime().unwrap_or(0);
            let edition = st(d, "edition");
            let win = format!("{} {}", edition.strip_prefix("Microsoft ").unwrap_or(&edition), st(d, "dv")).trim().to_string();
            let maker = [st(d, "maker"), st(d, "model")].into_iter().filter(|x| !x.is_empty()).collect::<Vec<_>>().join(" · ");
            let ram = num(d.get("ram"));
            s.push(json!({ "title": "This PC", "rows": [
                { "k": "infos", "items": [["Name", st(d, "name")], ["Windows", win], ["Build", st(d, "build")], ["Maker", maker],
                    ["Memory", if truthy(ram) { format!("{:.0} GB", ram / 1073741824.0) } else { String::new() }],
                    ["Running for", if up > 0 { format!("{} d {} h", up / 86400, up % 86400 / 3600) } else { String::new() }], ["Signed in as", st(d, "user")]] },
                { "k": "text", "id": "rename", "label": "Rename this PC", "desc": "Up to 15 letters, numbers or dashes. Takes effect after a restart.", "value": st(d, "name"), "button": "Rename", "admin": true, "restart": true }
            ] }));
            specs(&mut s, d.get("mon").unwrap_or(&Value::Null));
            s.push(json!({ "title": "More", "rows": [{ "k": "opens", "items": [["about", "About this PC"], ["recovery", "Recovery options"]] }] }));
        }
        "boot" => {
            let p = prefs();
            let f8 = p.get("f8always");
            s.push(json!({ "title": "Restart into…", "rows": [
                { "k": "action", "id": "f8once", "label": "Restart to Startup Settings (F8 menu)", "desc": "Restarts now and shows the classic boot list once: Safe Mode, Safe Mode with Networking, low-resolution video, disable driver signing… Press the number of the option you want.", "button": "Restart to F8 menu", "admin": true, "danger": true },
                { "k": "action", "id": "recovery", "label": "Restart to Advanced startup (recovery)", "desc": "Restarts into Windows’ blue recovery menu: Startup Repair, System Restore, uninstall updates, Command Prompt, and Startup Settings.", "button": "Restart to recovery", "danger": true },
                { "k": "action", "id": "uefi", "label": "Restart to BIOS / UEFI", "desc": "Restarts straight into your motherboard’s BIOS setup — no need to hit Del or F2 at the right moment.", "button": "Restart to BIOS", "admin": true, "danger": true }
            ] }));
            s.push(json!({ "title": "Every boot", "rows": [
                { "k": "toggle", "id": "f8always", "label": "F8 works at every boot", "desc": format!("Lets you press F8 while the PC starts to open the boot menu (the Windows 7 way). Startup is a moment slower.{}", if f8.is_none() { " The book can only show what it set itself." } else { "" }), "value": f8.and_then(Value::as_bool).unwrap_or(false), "admin": true },
                { "k": "note", "text": "Save your work first — the restart buttons restart the PC 5 seconds after you confirm." },
                { "k": "opens", "items": [["recovery", "Recovery options in Settings"]] }
            ] }));
        }
        "display" => {
            let pend = d.get("pending").filter(|p| !p.is_null());
            let scr = arr(d.get("screens"));
            for (i, x) in scr.iter().enumerate() {
                let gdi = st(x, "gdi");
                let (w, h, hz) = (num(x.get("w")) as i64, num(x.get("h")) as i64, num(x.get("hz")) as i64);
                let modes = arr(x.get("modes"));
                let res_opts: Vec<Value> = modes.iter().enumerate().map(|(j, m)| {
                    let (mw, mh) = (num(m.get(0)) as i64, num(m.get(1)) as i64);
                    json!([format!("{mw}x{mh}"), format!("{mw} × {mh}{}", if j == 0 { " (native)" } else { "" })])
                }).collect();
                let hz_opts: Vec<Value> = modes.iter().find(|m| num(m.get(0)) as i64 == w && num(m.get(1)) as i64 == h)
                    .map(|m| arr(m.get(2)).iter().map(|r| { let n = num(Some(r)) as i64; json!([n.to_string(), format!("{n} Hz")]) }).collect()).unwrap_or_default();
                let mut rows = vec![
                    json!({ "k": "select", "id": format!("res:{gdi}"), "label": "Resolution", "value": format!("{w}x{h}"), "options": res_opts }),
                    json!({ "k": "select", "id": format!("hz:{gdi}"), "label": "Refresh rate", "desc": "Higher is smoother in games (if your screen and cable support it).", "value": hz.to_string(), "options": hz_opts }),
                ];
                if pend.is_some_and(|p| st(p, "gdi") == gdi) {
                    let secs = num(pend.and_then(|p| p.get("secs")));
                    rows.push(json!({ "k": "action", "id": "keepres", "label": "Keep this display setting?", "desc": format!("It goes back by itself in about {secs} s if you don’t press Keep."), "button": "Keep" }));
                    rows.push(json!({ "k": "action", "id": "undores", "label": "Go back to the old setting", "button": "Go back" }));
                }
                let scales = arr(x.get("scales"));
                if !scales.is_empty() {
                    let rec = num(x.get("rec")) as i64;
                    rows.push(json!({ "k": "select", "id": format!("scale:{gdi}"), "label": "Scale (size of text and apps)", "value": st(x, "scale"),
                        "options": scales.iter().map(|v| { let n = num(Some(v)) as i64; json!([n.to_string(), format!("{n}%{}", if n == rec { " (recommended)" } else { "" })]) }).collect::<Vec<_>>() }));
                }
                let hdr = x.get("hdr").filter(|v| !v.is_null());
                let hdr_ok = hdr.is_some_and(|v| v["ok"].as_bool() == Some(true));
                rows.push(json!({ "k": "toggle", "id": format!("hdr:{gdi}"), "label": "HDR", "desc": if hdr_ok { "Brighter, more colourful picture in HDR games and videos." } else { "This screen doesn’t support HDR." },
                    "value": hdr.is_some_and(|v| v["on"].as_bool() == Some(true)), "disabled": !hdr_ok }));
                if i == 0 {
                    if let Some(b) = d.get("brightness").filter(|b| !b.is_null()) {
                        rows.push(json!({ "k": "slider", "id": "brightness", "label": "Brightness (built-in screen)", "value": b, "min": 0, "max": 100, "unit": "%" }));
                    }
                }
                let name = st(x, "name");
                s.push(json!({ "title": format!("Screen {}{}{}", i + 1, if name.is_empty() { String::new() } else { format!(" — {name}") }, if x["primary"].as_bool() == Some(true) { " · main" } else { "" }), "rows": rows }));
            }
            if scr.is_empty() { s.push(json!({ "title": "Screens", "rows": [{ "k": "note", "text": "No screens found." }] })); }
            s.push(json!({ "title": "Night light", "rows": match d.get("night").and_then(Value::as_bool) {
                Some(on) => json!([{ "k": "toggle", "id": "night", "label": "Night light", "desc": "Warmer colours that are easier on the eyes in the evening.", "value": on },
                                   { "k": "opens", "items": [["nightlight", "Strength and schedule"]] }]),
                None => json!([{ "k": "note", "text": "Night light hasn’t been used on this PC yet. Turn it on once in Windows Settings; after that it can be switched here." },
                               { "k": "opens", "items": [["nightlight", "Night light settings"]] }]),
            } }));
            let dx = st(d, "dx");
            s.push(json!({ "title": "Gaming & graphics", "rows": [
                { "k": "toggle", "id": "winopt", "label": "Optimizations for windowed games", "desc": "Lower input lag and Auto HDR / VRR support for games in windowed or borderless mode.", "value": dx_get(&dx, "SwapEffectUpgradeEnable") != 0 },
                { "k": "toggle", "id": "vrr", "label": "Variable refresh rate", "desc": "Lets G-Sync / FreeSync style VRR work in more games, including older DirectX 11 games.", "value": dx_get(&dx, "VRROptimizeEnable") != 0 },
                { "k": "toggle", "id": "autohdr", "label": "Auto HDR", "desc": "Adds HDR to older games on an HDR screen. Only does something when HDR is on in Windows.", "value": dx_get(&dx, "AutoHDREnable") != 0 },
                { "k": "note", "text": "Hardware-accelerated GPU scheduling and Game Mode are in Advanced → Performance." }
            ] }));
            s.push(json!({ "title": "More", "rows": [{ "k": "opens", "items": [["display", "Display settings"], ["graphics", "Graphics settings (per-app GPU)"]] }] }));
        }
        "sound" => {
            let (outs, ins) = (arr(d.get("out")), arr(d.get("inp")));
            let ids = |l: &Vec<Value>| l.iter().map(|x| st(x, "id")).collect::<Vec<_>>();
            last_set("sound", json!({ "out": ids(&outs), "inp": ids(&ins) }));
            let def = |l: &Vec<Value>| l.iter().find(|x| x["def"].as_bool() == Some(true)).map(|x| st(x, "id")).unwrap_or_default();
            let opts = |l: &Vec<Value>, dflt: &str| Value::Array(l.iter().map(|x| { let n = st(x, "name"); json!([st(x, "id"), if n.is_empty() { dflt.to_string() } else { n }]) }).collect());
            let (vol, mic) = (num(d.get("vol")), num(d.get("mic")));
            if outs.is_empty() && ins.is_empty() {
                let svc_off = d.get("svc").and_then(Value::as_bool) == Some(false);
                let mut rows = vec![json!({ "k": "note", "text": if svc_off {
                    "The Windows Audio service is turned off, so Windows can’t use any sound devices. Start it below (needs admin)."
                } else {
                    "Windows doesn’t see any speakers, headphones or microphones. On a virtual machine this is normal: it has no sound card until you add one in the VM’s settings (VirtualBox: Audio, VMware: Sound Card, Hyper-V: connect with Enhanced Session). On a normal PC, plug in a device or check the sound driver."
                } })];
                if svc_off { rows.push(json!({ "k": "action", "id": "startaudio", "label": "Start Windows Audio", "desc": "Turns the Windows Audio service on and makes it start with Windows.", "button": "Start", "admin": true })); }
                if let Some(e) = d.get("err").and_then(Value::as_str) { rows.push(json!({ "k": "note", "text": format!("Windows’ answer: {e}") })); }
                rows.push(json!({ "k": "opens", "items": [["sound", "Sound settings"]] }));
                s.push(json!({ "title": "No sound devices", "rows": rows }));
            }
            if !outs.is_empty() || !ins.is_empty() {
            s.push(json!({ "title": "Output — speakers & headphones", "rows": if outs.is_empty() { json!([{ "k": "note", "text": "No speakers or headphones found." }]) } else { json!([
                { "k": "select", "id": "out", "label": "Play sound on", "value": def(&outs), "options": opts(&outs, "Audio device") },
                { "k": "slider", "id": "vol", "label": "Volume", "value": vol.max(0.0), "min": 0, "max": 100, "unit": "%", "disabled": vol < 0.0 },
                { "k": "toggle", "id": "mute", "label": "Mute", "value": num(d.get("mute")) == 1.0 }
            ]) } }));
            s.push(json!({ "title": "Input — microphones", "rows": if ins.is_empty() { json!([{ "k": "note", "text": "No microphones found." }]) } else { json!([
                { "k": "select", "id": "inp", "label": "Use microphone", "value": def(&ins), "options": opts(&ins, "Microphone") },
                { "k": "slider", "id": "micvol", "label": "Microphone level", "value": mic.max(0.0), "min": 0, "max": 100, "unit": "%", "disabled": mic < 0.0 },
                { "k": "toggle", "id": "micmute", "label": "Mute microphone", "value": num(d.get("micMute")) == 1.0 }
            ]) } }));
            }
            let mix = arr(d.get("mixer"));
            s.push(json!({ "title": "Volume mixer", "rows": if mix.is_empty() { json!([{ "k": "note", "text": "No apps are playing sound right now. Apps show up here while they play (games, Discord, browsers…)." }]) } else {
                Value::Array(mix.iter().map(|m| { let pid = num(m.get("pid")) as i64;
                    json!({ "k": "slider", "id": format!("app:{pid}"), "label": st(m, "name"), "value": num(m.get("vol")), "min": 0, "max": 100, "unit": "%", "muteId": format!("appmute:{pid}"), "muted": m["mute"].as_bool() == Some(true) })
                }).collect())
            } }));
            let duck = d.get("duck").filter(|v| !v.is_null()).map(|_| st(d, "duck")).unwrap_or_else(|| "1".into());
            s.push(json!({ "title": "Calls", "rows": [
                { "k": "select", "id": "duck", "label": "When you’re in a call (Discord, Teams…)", "desc": "What Windows does with other sounds while a call is active.", "value": duck,
                  "options": opt_list(&[("3", "Do nothing (keep game volume)"), ("1", "Lower other sounds by 80%"), ("2", "Lower other sounds by 50%"), ("0", "Mute all other sounds")]) }
            ] }));
            s.push(json!({ "title": "More", "rows": [{ "k": "opens", "items": [["sound", "Sound settings"], ["mixer", "Volume mixer in Windows"]] }] }));
        }
        "power" => {
            let plans = arr(d.get("plans"));
            last_set("power", json!({ "plans": plans.iter().map(|p| st(p, "guid").to_lowercase()).collect::<Vec<_>>() }));
            let bat = d.get("battery").is_some_and(|b| !b.is_null());
            let pair = |k: &str| { let a = arr(d.get(k)); (a.first().map(|v| num(Some(v)) as i64).unwrap_or(-1), a.get(1).map(|v| num(Some(v)) as i64).unwrap_or(-1)) };
            let ((s_ac, s_dc), (l_ac, l_dc), (d_ac, d_dc)) = (pair("screen"), pair("sleep"), pair("disk"));
            let active = plans.iter().find(|p| p["active"].as_bool() == Some(true)).map(|p| st(p, "guid").to_lowercase()).unwrap_or_default();
            s.push(json!({ "title": "Power plan", "rows": [
                { "k": "select", "id": "plan", "label": "Active power plan", "desc": "High performance / Ultimate keep the CPU ready for games; Balanced saves power when idle.", "value": active,
                  "options": plans.iter().map(|p| json!([st(p, "guid").to_lowercase(), st(p, "name")])).collect::<Vec<_>>() },
                { "k": "note", "text": "The Ultimate Performance plan can be added in Advanced → Maintenance." }
            ] }));
            let mut rows = vec![json!({ "k": "select", "id": "screenAC", "label": if bat { "Turn off the screen (plugged in)" } else { "Turn off the screen after" }, "value": s_ac.to_string(), "options": t_opts(s_ac) })];
            if bat { rows.push(json!({ "k": "select", "id": "screenDC", "label": "Turn off the screen (on battery)", "value": s_dc.to_string(), "options": t_opts(s_dc) })); }
            rows.push(json!({ "k": "select", "id": "sleepAC", "label": if bat { "Put the PC to sleep (plugged in)" } else { "Put the PC to sleep after" }, "value": l_ac.to_string(), "options": t_opts(l_ac) }));
            if bat {
                rows.push(json!({ "k": "select", "id": "sleepDC", "label": "Put the PC to sleep (on battery)", "value": l_dc.to_string(), "options": t_opts(l_dc) }));
                rows.push(json!({ "k": "info", "label": "Battery", "value": format!("{}%", st(d, "battery")) }));
            }
            rows.push(json!({ "k": "select", "id": "diskAC", "label": if bat { "Turn off hard disks (plugged in)" } else { "Turn off hard disks after" }, "desc": "Spinning hard drives stop when idle and spin up again when used. SSDs aren’t affected.", "value": d_ac.to_string(), "options": t_opts(d_ac) }));
            if bat { rows.push(json!({ "k": "select", "id": "diskDC", "label": "Turn off hard disks (on battery)", "value": d_dc.to_string(), "options": t_opts(d_dc) })); }
            rows.push(json!({ "k": "note", "text": "Hibernation and Fast Startup are in Advanced → Performance." }));
            s.push(json!({ "title": "Screen & sleep", "rows": rows }));
            s.push(json!({ "title": "More", "rows": [{ "k": "opens", "items": [["power", "Power & sleep settings"]] }] }));
        }
        "network" => {
            let ads = arr(d.get("adapters"));
            last_set("network", json!({ "idx": ads.iter().map(|a| num(a.get("idx")) as i64).collect::<Vec<_>>() }));
            let list = |a: &Value, k: &str| arr(a.get(k)).iter().map(|x| st(&json!({ "v": x }), "v")).collect::<Vec<_>>();
            let (up, down): (Vec<&Value>, Vec<&Value>) = ads.iter().partition(|a| a["up"].as_bool() == Some(true));
            for a in &up {
                let dns = list(a, "dns");
                let cur = if a["manual"].as_bool() != Some(true) { "auto".to_string() } else {
                    DNS.iter().find(|x| !x.2.is_empty() && dns.first().map(String::as_str) == Some(x.2[0])).map(|x| x.0.to_string()).unwrap_or_else(|| "custom".into())
                };
                let idx = num(a.get("idx")) as i64;
                let mut opts: Vec<Value> = DNS.iter().map(|x| json!([x.0, x.1])).collect();
                if cur == "custom" { opts.push(json!(["custom", format!("Custom — {}", dns.join(", "))])); }
                let net = st(a, "net");
                let mut rows = vec![
                    json!({ "k": "infos", "items": [["Adapter", st(a, "desc")], ["Speed", st(a, "speed")], ["IP address", list(a, "ip").join(", ")], ["Router", list(a, "gw").join(", ")], ["DNS servers", dns.join(", ")], ["MAC", st(a, "mac")]] }),
                    json!({ "k": "select", "id": format!("dns:{idx}"), "label": "DNS (who looks up website names)", "desc": "A fast public DNS can speed up browsing; Quad9 and AdGuard also block bad / ad sites.", "value": cur, "options": opts, "admin": true }),
                ];
                let ncat = st(a, "cat");
                if !ncat.is_empty() {
                    rows.push(json!({ "k": "select", "id": format!("cat:{idx}"), "label": "Network type", "desc": "Private: your PC can be found by others on this network (home). Public: hidden (cafés, hotels).",
                        "value": if ncat == "Private" { "Private" } else { "Public" }, "options": [["Private", "Private (home)"], ["Public", "Public (hidden)"]], "admin": true }));
                }
                s.push(json!({ "title": format!("{}{}", st(a, "name"), if net.is_empty() { String::new() } else { format!(" — {net}") }), "rows": rows }));
            }
            if up.is_empty() { s.push(json!({ "title": "Network", "rows": [{ "k": "note", "text": "Not connected to any network." }] })); }
            if !down.is_empty() {
                s.push(json!({ "title": "Not connected", "rows": [{ "k": "infos", "items": down.iter().take(8).map(|a| json!([st(a, "name"), st(a, "desc")])).collect::<Vec<_>>() }] }));
            }
            let wifis: Vec<&Value> = ads.iter().filter(|a| a["wifi"].as_bool() == Some(true)).collect();
            if !wifis.is_empty() {
                const WPS: [(&str, &str); 4] = [("0", "Off — maximum performance"), ("1", "Low power saving"), ("2", "Medium power saving"), ("3", "Maximum power saving")];
                let opts: Vec<Value> = WPS.iter().map(|x| json!([x.0, x.1])).collect();
                let mut rows = vec![];
                if let Some(w) = d.get("wifiPs").filter(|w| w.is_object()) {
                    let bat = d["battery"].as_bool() == Some(true);
                    let desc = "How much the Wi-Fi card may doze between packets. Power saving can cause lag spikes and dropouts in games and calls; Off keeps it fully awake.";
                    rows.push(json!({ "k": "select", "id": "wifips:ac", "label": if bat { "Wi-Fi power saving (plugged in)" } else { "Wi-Fi power saving" }, "desc": desc,
                        "value": (num(w.get("ac")) as i64).clamp(0, 3).to_string(), "options": opts }));
                    if bat {
                        rows.push(json!({ "k": "select", "id": "wifips:dc", "label": "Wi-Fi power saving (on battery)", "desc": "Saving power on battery gives longer battery life; Off gives the steadiest connection.",
                            "value": (num(w.get("dc")) as i64).clamp(0, 3).to_string(), "options": opts }));
                    }
                }
                for a in &wifis {
                    let Some(pnp) = a.get("pnp").and_then(Value::as_i64) else { continue };
                    let present = st(a, "status") != "Not Present";
                    rows.push(json!({ "k": "toggle", "id": format!("wifioff:{}", num(a.get("idx")) as i64),
                        "label": format!("Let Windows turn off {} to save power", if wifis.len() > 1 { st(a, "name") } else { "the Wi-Fi adapter".into() }),
                        "desc": format!("{}Off stops Windows from switching the card off when it thinks it's idle, a common cause of Wi-Fi dropping out after sleep. Takes effect after a restart.",
                            if present { String::new() } else { "This adapter is switched off or unplugged right now. ".into() }),
                        "value": pnp & 0x8 == 0, "admin": true }));
                }
                if !rows.is_empty() { s.push(json!({ "title": "Wi-Fi power saving", "rows": rows })); }
            }
            s.push(json!({ "title": "Fix problems", "rows": [
                { "k": "action", "id": "flushdns", "label": "Flush DNS cache", "desc": "Fixes “site not found” after a website moved.", "button": "Flush" },
                { "k": "action", "id": "renew", "label": "Get a new IP address", "desc": "Asks your router for a fresh address. The connection drops for a few seconds.", "button": "Renew", "admin": true },
                { "k": "action", "id": "netreset", "label": "Reset network settings", "desc": "Resets Windows’ network stack (Winsock and TCP/IP) when nothing else helps. Needs a restart; VPN apps may need reinstalling.", "button": "Reset", "admin": true, "danger": true },
                { "k": "opens", "items": [["network", "Network settings"]] }
            ] }));
        }
        "personal" => {
            let sys_light = truthy(num(d.get("sysLight")));
            let wall = st(d, "wall");
            let wall_name = wall.replace('\\', "/").rsplit('/').next().unwrap_or("").to_string();
            let style = if st(d, "tile") == "1" { "tile".to_string() } else { let x = st(d, "style"); if x.is_empty() { "10".into() } else { x } };
            s.push(json!({ "title": "Colours", "rows": [
                { "k": "toggle", "id": "appsDark", "label": "Dark mode for apps", "desc": "Settings, Explorer and apps that follow Windows.", "value": !truthy(num(d.get("appsLight"))) },
                { "k": "toggle", "id": "sysDark", "label": "Dark mode for Windows", "desc": "Taskbar, Start menu and notifications.", "value": !sys_light },
                { "k": "toggle", "id": "accentTask", "label": "Accent colour on Start & taskbar", "desc": "Needs dark mode for Windows.", "value": truthy(num(d.get("accentTask"))), "disabled": sys_light },
                { "k": "toggle", "id": "accentTitle", "label": "Accent colour on title bars", "value": truthy(num(d.get("accentTitle"))) }
            ] }));
            s.push(json!({ "title": "Wallpaper", "rows": [
                { "k": "action", "id": "wall", "label": "Picture", "desc": if wall.is_empty() { "Choose a picture for your desktop.".to_string() } else { wall_name }, "button": "Choose picture…" },
                { "k": "select", "id": "wallstyle", "label": "Fit", "value": style, "options": opt_list(&[("10", "Fill"), ("6", "Fit"), ("2", "Stretch"), ("0", "Center"), ("tile", "Tile"), ("22", "Span (all screens)")]) }
            ] }));
            let sl = d.get("slide").cloned().unwrap_or(Value::Null);
            let sl_on = sl["on"].as_bool() == Some(true);
            let folder = st(&sl, "folder");
            let mut rows = vec![json!({ "k": "action", "id": "slideshow", "label": if sl_on { "Slideshow is on" } else { "Slideshow" },
                "desc": if sl_on && !folder.is_empty() { format!("Pictures from {folder}") } else { "Show the pictures in a folder, changing by themselves. Choosing a single picture above turns it off.".to_string() },
                "button": if sl_on { "Change folder…" } else { "Choose folder…" } })];
            if sl_on {
                let mins = (num(sl.get("tick")) / 60000.0).round() as i64;
                let mut o: Vec<Value> = crate::winx::SLIDE_TIMES.iter().map(|(m, n)| json!([m.to_string(), n])).collect();
                if !crate::winx::SLIDE_TIMES.iter().any(|t| t.0 == mins) { o.push(json!([mins.to_string(), format!("Every {mins} minutes")])); }
                rows.push(json!({ "k": "select", "id": "slidetime", "label": "Change picture", "value": mins.to_string(), "options": o }));
                rows.push(json!({ "k": "toggle", "id": "shuffle", "label": "Shuffle", "desc": "Pictures in random order.", "value": sl["shuffle"].as_bool() == Some(true) }));
            }
            s.push(json!({ "title": "Slideshow", "rows": rows }));

            s.push(json!({ "title": "Taskbar", "rows": [
                { "k": "select", "id": "align", "label": "Taskbar icons", "value": if num(d.get("align")) == 0.0 { "0" } else { "1" }, "options": [["1", "Centre"], ["0", "Left (classic)"]] },
                { "k": "select", "id": "search", "label": "Search on the taskbar", "value": st(d, "search"), "options": opt_list(&[("0", "Hide"), ("1", "Icon only"), ("3", "Icon and label"), ("2", "Search box")]) },
                { "k": "toggle", "id": "taskview", "label": "Task View button", "value": truthy(num(d.get("taskview"))) },
                { "k": "note", "text": "Transparency, seconds in the clock and the classic right-click menu are in Advanced → Interface." }
            ] }));
            let tray = arr(d.get("tray"));
            s.push(json!({ "title": "Other system tray icons", "rows": if tray.is_empty() { json!([{ "k": "note", "text": "No tray icons found yet. Apps show up here after they have put an icon by the clock once." }]) } else { json!([
                { "k": "list", "items": tray.iter().map(|x| json!({ "id": format!("tray:{}", st(x, "id")), "title": st(x, "title"), "sub": st(x, "sub"), "icon": crate::winx::icon_path(&format!("\"{}\"", st(x, "sub"))).unwrap_or_default(), "value": x["on"].as_bool() == Some(true) })).collect::<Vec<_>>() },
                { "k": "note", "text": "On: the icon always shows on the taskbar by the clock. Off: it moves into the ^ hidden icons menu." }
            ]) } }));
            s.push(json!({ "title": "More", "rows": [{ "k": "opens", "items": [["personal", "Personalization settings"], ["taskbar", "Taskbar settings"]] }] }));
        }
        "startup" => {
            let mut list: Vec<Value> = arr(d.get("startup")).into_iter().map(|mut x| {
                let h = Sha256::digest(format!("{}|{}|{}|{}", st(&x, "hive"), st(&x, "sa"), st(&x, "pkg"), st(&x, "name")).as_bytes());
                x["id"] = json!(h.iter().take(8).map(|b| format!("{b:02x}")).collect::<String>());
                x
            }).collect();
            last_set("startup", Value::Object(list.iter().map(|x| (st(x, "id"), x.clone())).collect()));
            let on = list.iter().filter(|x| x["on"].as_bool() == Some(true)).count();
            list.sort_by_key(|x| startup_title(x).to_lowercase());
            let rows = if list.is_empty() { json!([{ "k": "note", "text": "No startup apps found." }]) } else {
                json!([
                    { "k": "list", "items": list.iter().map(|x| json!({ "id": format!("startup:{}", st(x, "id")), "title": startup_title(x), "sub": st(x, "cmd"), "icon": crate::winx::icon_path(&st(x, "cmd")).unwrap_or_default(),
                        "value": x["on"].as_bool() == Some(true), "admin": st(x, "hive") == "HKEY_LOCAL_MACHINE", "disabled": x["locked"].as_bool() == Some(true),
                        "pub": st(x, "pub"), "store": st(x, "sa") == "appx", "scope": st(x, "scope"),
                        "tag": if x["locked"].as_bool() == Some(true) { "set by your organisation" } else if st(x, "scope") == "all" { "all users" } else { "" } })).collect::<Vec<_>>() },
                    { "k": "note", "text": "The same switches as Task Manager → Startup apps. Turning one off doesn’t uninstall it; the app just won’t start with Windows. The Windows Book’s own “Start with Windows” is in ⚙ → Background & startup." }
                ])
            };
            s.push(json!({ "title": format!("Startup apps ({on} of {} on)", list.len()), "rows": rows }));
            s.push(json!({ "title": "More", "rows": [{ "k": "opens", "items": [["startup", "Startup apps in Settings"]] }] }));
        }
        "apps" => {
            let all = arr(d.get("installed"));
            let items: Vec<Value> = all.iter().map(|a| {
                let mb = num(a.get("mb"));
                let date = st(a, "date");
                let date = if date.len() == 8 && date.chars().all(|c| c.is_ascii_digit()) { format!("installed {}-{}-{}", &date[..4], &date[4..6], &date[6..]) } else { String::new() };
                let size = if mb >= 1024.0 { format!("{:.1} GB", mb / 1024.0) } else if mb > 0.0 { format!("{mb:.0} MB") } else { String::new() };
                let sub = [st(a, "ver"), st(a, "pub"), size, date].into_iter().filter(|x| !x.is_empty()).collect::<Vec<_>>().join(" · ");
                let id = st(a, "id");
                json!({ "id": format!("uninstall:{id}"), "title": st(a, "name"), "sub": sub, "tag": if a["store"].as_bool() == Some(true) { "Store" } else { "" },
                    "loc": st(a, "loc"), "locId": format!("folder:{id}"), "icon": st(a, "icon"), "btn": { "text": "Uninstall", "danger": true } })
            }).collect();
            s.push(json!({ "title": format!("Installed apps ({})", items.len()), "rows": [
                { "k": "list", "find": "Search installed apps…", "items": items },
                { "k": "note", "text": "Uninstall starts the app’s own uninstaller (it may ask for admin). Store apps are removed straight away. Click a folder to open where the app is installed." }
            ] }));
            s.push(json!({ "title": "More", "rows": [{ "k": "opens", "items": [["apps", "Installed apps in Settings"], ["defaults", "Default apps"]] }] }));
        }
        "devices" => {
            let bt = d.get("bt").cloned().unwrap_or(Value::Null);
            let bats = arr(d.get("battery"));
            let mut rows = vec![];
            if bt["hasRadio"].as_bool() == Some(true) {
                rows.push(json!({ "k": "toggle", "id": "btradio", "label": "Bluetooth", "value": bt["radio"].as_bool() == Some(true) }));
            } else {
                rows.push(json!({ "k": "note", "text": "No Bluetooth adapter found on this PC." }));
            }
            let devs = arr(bt.get("devices"));
            if !devs.is_empty() {
                rows.push(json!({ "k": "list", "items": devs.iter().map(|x| {
                    let name = st(x, "name");
                    let bat = bats.iter().find(|b| st(b, "name") == name).map(|b| format!(" · battery {}%", st(b, "pct"))).unwrap_or_default();
                    json!({ "id": format!("unpair:{}", st(x, "key")), "title": name, "tag": if x["on"].as_bool() == Some(true) { "Connected" } else { "" },
                        "sub": format!("{}{bat}", if x["le"].as_bool() == Some(true) { "Bluetooth LE" } else { "Bluetooth" }), "btn": { "text": "Remove", "danger": true } })
                }).collect::<Vec<_>>() }));
            } else if bt["hasRadio"].as_bool() == Some(true) {
                rows.push(json!({ "k": "note", "text": "No paired Bluetooth devices." }));
            }
            rows.push(json!({ "k": "action", "id": "btadd", "label": "Add a Bluetooth device", "desc": "Put the device in pairing mode first. Windows’ own pairing window opens.", "button": "Add device…" }));
            rows.push(json!({ "k": "opens", "items": [["bluetooth", "Bluetooth & devices settings"]] }));
            s.push(json!({ "title": "Bluetooth", "rows": rows }));
            let list = arr(d.get("devs"));
            let mut known = serde_json::Map::new();
            let groups: [(&str, &[&str], bool); 7] = [("Keyboards & mice", &["Keyboard", "Mouse"], false), ("Game controllers & pens", &["XnaComposite", "XboxComposite", "HIDClass"], true),
                ("Audio", &["AudioEndpoint"], true), ("Cameras & scanners", &["Camera", "Image"], true), ("Screens", &["Monitor"], false),
                ("Printers", &["Printer"], true), ("Other", &["Biometric", "SmartCardReader"], true)];
            for (title, classes, can) in groups {
                let mut items: Vec<(String, Value, usize)> = vec![];
                for x in list.iter().filter(|x| classes.contains(&st(x, "cls").as_str())) {
                    let name = st(x, "name");
                    if !can { if let Some(it) = items.iter_mut().find(|i| i.0 == name) { it.2 += 1; continue; } }
                    let prob = num(x.get("prob")) as i64;
                    let state = if prob == 22 { "Turned off".to_string() } else if prob != 0 { format!("Problem (code {prob})") } else if st(x, "st") == "OK" { "Working".to_string() } else { st(x, "st") };
                    let h = Sha256::digest(st(x, "id").as_bytes()).iter().take(8).map(|b| format!("{b:02x}")).collect::<String>();
                    let sub = [st(x, "maker"), state].into_iter().filter(|v| !v.is_empty()).collect::<Vec<_>>().join(" · ");
                    let mut it = json!({ "id": format!("dev:{h}"), "title": name.clone(), "sub": sub });
                    if can { it["value"] = json!(prob != 22); it["admin"] = json!(true); known.insert(h, json!(st(x, "id"))); }
                    items.push((name, it, 1));
                }
                if items.is_empty() { continue; }
                let items: Vec<Value> = items.into_iter().map(|(_, mut it, n)| { if n > 1 { it["tag"] = json!(format!("×{n}")); } it }).collect();
                s.push(json!({ "title": title, "rows": [{ "k": "list", "items": items }] }));
            }
            last_set("devices", Value::Object(known));
            s.push(json!({ "title": "More", "rows": [
                { "k": "note", "text": "A switch turns a device off in Windows (like Device Manager does) without removing its driver. Keyboards, mice and screens have no switch, so you can’t lock yourself out." },
                { "k": "opens", "items": [["devices", "Devices in Settings"], ["mouse", "Mouse & touchpad"], ["printers", "Printers & scanners"]] }
            ] }));
        }

        "update" => {
            let pe = parse_utc(&st(d, "pauseEnd")).unwrap_or(0);
            let paused = pe > util::now_ms() as i64;
            let until = fmt_date(pe);
            let hours: Vec<Value> = (0..24).map(|h| json!([h.to_string(), format!("{h:02}:00")])).collect();
            let mut popts: Vec<Value> = vec![];
            if paused { popts.push(json!(["keep", format!("Paused until {until}")])); }
            popts.push(json!(["0", if paused { "Resume updates now" } else { "Not paused" }]));
            for (v, n) in [("1", "Pause for 1 week"), ("2", "Pause for 2 weeks"), ("3", "Pause for 3 weeks"), ("4", "Pause for 4 weeks"), ("5", "Pause for 5 weeks (maximum)")] { popts.push(json!([v, n])); }
            s.push(json!({ "title": "Windows Update", "rows": [
                { "k": "select", "id": "pause", "label": "Pause updates", "desc": if paused { format!("Paused until {until}") } else { "Updates install normally.".into() }, "value": if paused { "keep" } else { "0" }, "options": popts, "admin": true },
                { "k": "toggle", "id": "latest", "label": "Get the latest updates as soon as they’re available", "desc": "New Windows features arrive early instead of gradually.", "value": truthy(num(d.get("latest"))), "admin": true },
                { "k": "select", "id": "ahStart", "label": "Active hours — from", "desc": if num(d.get("smart")) == 1.0 { "Windows currently picks active hours automatically; choosing here turns that off." } else { "Windows won’t restart for updates during these hours." }, "value": st(d, "ahStart"), "options": hours, "admin": true },
                { "k": "select", "id": "ahEnd", "label": "Active hours — to", "value": st(d, "ahEnd"), "options": hours, "admin": true },
                { "k": "opens", "items": [["updateNow", "Check for updates now"], ["history", "Update history"]] }
            ] }));
            let hot = arr(d.get("hot"));
            if !hot.is_empty() {
                s.push(json!({ "title": "Recently installed", "rows": [{ "k": "infos", "items": hot.iter().map(|h| json!([st(h, "id"), ([st(h, "desc"), st(h, "on")].into_iter().filter(|x| !x.is_empty()).collect::<Vec<_>>().join(" · "))])).collect::<Vec<_>>() }] }));
            }
        }
        "privacy" => {
            let c = d.get("caps").cloned().unwrap_or(json!({}));
            let mut rows: Vec<Value> = CAPS.iter().map(|(k, n)| {
                let x = c.get(*k).cloned().unwrap_or(json!({}));
                let off = st(&x, "device") == "Deny";
                json!({ "k": "toggle", "id": format!("cap:{k}"), "label": n, "value": st(&x, "user") != "Deny" && !off, "disabled": off, "desc": if off { "Turned off for the whole PC (by an admin or policy)." } else { "" } })
            }).collect();
            rows.push(json!({ "k": "note", "text": "Lets apps from the Microsoft Store ask for these. For camera, microphone and location, the switches below cover normal desktop programs (Discord, games, browsers)." }));
            s.push(json!({ "title": "App permissions", "rows": rows }));
            s.push(json!({ "title": "Desktop programs", "rows": (["webcam", "microphone", "location"].iter().map(|k| {
                let x = c.get(*k).cloned().unwrap_or(json!({}));
                let n = CAPS.iter().find(|y| y.0 == *k).map(|y| y.1).unwrap_or(k);
                json!({ "k": "toggle", "id": format!("capd:{k}"), "label": format!("{n} for desktop programs"), "value": st(&x, "desktop") != "Deny", "disabled": st(&x, "device") == "Deny" })
            }).collect::<Vec<_>>()) }));
            s.push(json!({ "title": "Clipboard", "rows": [{ "k": "toggle", "id": "clip", "label": "Clipboard history (Win + V)", "desc": "Keeps the last things you copied so you can paste them again.", "value": truthy(num(d.get("clip"))) }] }));
            let m = d.get("defender").filter(|m| m.is_object());
            let mut items: Vec<Value> = vec![];
            match m {
                Some(m) => {
                    let rt = m["rt"].as_bool() == Some(true);
                    items.push(json!([if rt { "ok" } else { "bad" }, format!("Virus protection: {}", if rt { "on" } else { "OFF" })]));
                    let sig = st(m, "sig");
                    if !sig.is_empty() { items.push(json!(["ok", format!("Virus definitions: {sig}")])); }
                }
                None => items.push(json!(["unk", "Virus protection: another antivirus or unknown"])),
            }
            for f in arr(d.get("firewall")) {
                let on = f["on"].as_bool() == Some(true);
                items.push(json!([if on { "ok" } else { "bad" }, format!("Firewall ({}): {}", st(&f, "name"), if on { "on" } else { "OFF" })]));
            }
            s.push(json!({ "title": "Security", "rows": [{ "k": "status", "items": items }, { "k": "opens", "items": [["security", "Windows Security"], ["privacy", "Privacy settings"]] }] }));
        }
        c => crate::winsec::schema(c, d, &mut s),
    }
    s
}

/* ---------- changing a setting: value checked here, script built here ---------- */
pub(crate) struct Task {
    pub(crate) script: String,
    pub(crate) admin: bool,
    pub(crate) after: &'static str,
}
pub(crate) fn t(script: String) -> Task {
    Task { script, admin: false, after: "" }
}
pub(crate) fn ta(script: String) -> Task {
    Task { script, admin: true, after: "" }
}
pub(crate) fn want_bool(v: &Value) -> Result<bool, String> {
    v.as_bool().ok_or_else(|| "Invalid".to_string())
}
pub(crate) fn want_str<'a>(v: &'a Value, allowed: &[&str]) -> Result<&'a str, String> {
    v.as_str().filter(|x| allowed.contains(x)).ok_or_else(|| "Invalid".to_string())
}
/// a whole number from a number or a numeric string, inside [lo, hi]
pub(crate) fn want_int(v: &Value, lo: i64, hi: i64, round: bool) -> Result<i64, String> {
    let f = num(Some(v));
    let n = if round { f.round() } else { f };
    if f.is_finite() && (round || f.fract() == 0.0) && n >= lo as f64 && n <= hi as f64 { Ok(n as i64) } else { Err("Invalid".into()) }
}
fn in_last(k: &str, field: &str, v: &Value) -> bool {
    last_get(k).and_then(|l| l.get(field).cloned()).and_then(|a| a.as_array().cloned()).is_some_and(|a| a.contains(v))
}

fn plan(cat: &str, id: &str, v: &Value) -> Result<Option<Task>, String> {
    match cat {
        "system" if id == "rename" => {
            let n = v.as_str().unwrap_or("").trim().to_string();
            let ok = (1..=15).contains(&n.chars().count()) && n.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') && n.chars().any(|c| c.is_ascii_alphabetic() || c == '-');
            if !ok { return Err("Use 1–15 letters, numbers or dashes (not only numbers)".into()); }
            return Ok(Some(Task { script: format!("{}Rename-Computer -NewName $A.n -Force -ErrorAction Stop | Out-Null", arg(json!({ "n": n }))), admin: true, after: "Restart the PC to use the new name" }));
        }
        "boot" if id == "f8always" => {
            let b = want_bool(v)?;
            return Ok(Some(ta(format!("bcdedit.exe /set '{{current}}' bootmenupolicy {} | Out-Null; if ($LASTEXITCODE -ne 0) {{ throw 'bcdedit failed' }}", if b { "legacy" } else { "standard" }))));
        }
        "display" => {
            if id == "brightness" {
                let n = want_int(v, 0, 100, true)?;
                return Ok(Some(t(format!("$m = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightnessMethods | Select-Object -First 1; Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{{ Timeout = 1; Brightness = [byte]{n} }} | Out-Null"))));
            }
            let key = match id { "winopt" => "SwapEffectUpgradeEnable", "vrr" => "VRROptimizeEnable", "autohdr" => "AutoHDREnable", _ => "" };
            if !key.is_empty() {
                let b = want_bool(v)?;
                return Ok(Some(Task { script: format!(r"$s = [string](RG '{DX}' 'DirectXUserGlobalSettings' ''); $p = [ordered]@{{}}; foreach ($x in $s.Split(';')) {{ if ($x -match '^(\w+)=(.*)$') {{ $p[$Matches[1]] = $Matches[2] }} }}
$p['{key}'] = '{}'; $n = (($p.Keys | ForEach-Object {{ $_ + '=' + $p[$_] }}) -join ';') + ';'; RS '{DX}' 'DirectXUserGlobalSettings' String $n", b as u8), admin: false, after: "Restart running games to use it" }));
            }
        }
        "sound" => match id {
            "out" | "inp" => {
                if !in_last("sound", id, v) { return Err("Open Sound again".into()); }
                return Ok(Some(t(format!("{AUDIO}{}[TwbAudio.Api]::SetDefault($A.id)", arg(json!({ "id": v }))))));
            }
            "vol" | "micvol" => {
                let n = want_int(v, 0, 100, true)?;
                return Ok(Some(t(format!("{AUDIO}[TwbAudio.Api]::SetVolume({}, {n})", if id == "vol" { 0 } else { 1 }))));
            }
            "mute" | "micmute" => {
                let b = want_bool(v)?;
                return Ok(Some(t(format!("{AUDIO}[TwbAudio.Api]::SetMute({}, ${b})", if id == "mute" { 0 } else { 1 }))));
            }
            "duck" => {
                let x = want_str(v, &["0", "1", "2", "3"])?;
                return Ok(Some(t(format!(r"RS 'HKCU:\Software\Microsoft\Multimedia\Audio' 'UserDuckingPreference' DWord {x}"))));
            }
            _ => {}
        },
        "power" => {
            if id == "plan" {
                let g = v.as_str().unwrap_or("").to_lowercase();
                let shape = g.len() == 36 && g.chars().all(|c| c.is_ascii_hexdigit() || c == '-');
                if !(shape && in_last("power", "plans", &json!(g))) { return Err("Open Power again".into()); }
                return Ok(Some(t(format!("powercfg.exe /setactive {g}"))));
            }
            let m = match id { "screenAC" => "monitor-timeout-ac", "screenDC" => "monitor-timeout-dc", "sleepAC" => "standby-timeout-ac", "sleepDC" => "standby-timeout-dc", "diskAC" => "disk-timeout-ac", "diskDC" => "disk-timeout-dc", _ => "" };
            if !m.is_empty() {
                let secs = want_int(v, 0, 86400 * 7, false)?;
                // /change takes minutes; for "1 minute" etc. that is exact
                return Ok(Some(t(format!("powercfg.exe /change {m} {}", (secs as f64 / 60.0).round() as i64))));
            }
        }
        "network" => {
            let (kind, idx_s) = id.split_once(':').unwrap_or((id, ""));
            if kind == "wifips" {
                let which = match idx_s { "ac" => "setacvalueindex", "dc" => "setdcvalueindex", _ => return Err("Invalid".into()) };
                let n = want_str(v, &["0", "1", "2", "3"])?;
                return Ok(Some(t(format!("powercfg.exe /{which} SCHEME_CURRENT 19cbb8fa-5279-450e-9fac-8a3d5fedd0c1 12bbebe6-58d6-4636-95bb-3217ef867c1a {n}; if ($LASTEXITCODE) {{ throw 'Windows refused to change the power plan' }}; powercfg.exe /setactive SCHEME_CURRENT"))));
            }
            if kind == "wifioff" {
                let idx: i64 = idx_s.parse().map_err(|_| "Open Network again")?;
                if !in_last("network", "idx", &json!(idx)) { return Err("Open Network again".into()); }
                let on = want_bool(v)?;
                let change = if on { "$p = $p -band (-bnot 0x8)" } else { "$p = $p -bor 0x18" };
                return Ok(Some(ta(format!(
                    "$a = Get-NetAdapter | Where-Object {{ $_.ifIndex -eq {idx} }} | Select-Object -First 1; if (-not $a) {{ throw 'Open Network again' }}
$k = Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{{4d36e972-e325-11ce-bfc1-08002be10318}}' -ErrorAction SilentlyContinue | Where-Object {{ (Get-ItemProperty $_.PSPath -Name NetCfgInstanceId -ErrorAction SilentlyContinue).NetCfgInstanceId -eq $a.InterfaceGuid }} | Select-Object -First 1
if (-not $k) {{ throw 'Could not find the Wi-Fi driver settings' }}
$p = [int]((Get-ItemProperty $k.PSPath -Name PnPCapabilities -ErrorAction SilentlyContinue).PnPCapabilities); {change}
Set-ItemProperty $k.PSPath -Name PnPCapabilities -Value $p -Type DWord -ErrorAction Stop"))));
            }
            if kind == "dns" || kind == "cat" {
                let idx: i64 = idx_s.parse().map_err(|_| "Open Network again")?;
                if !in_last("network", "idx", &json!(idx)) { return Err("Open Network again".into()); }
                if kind == "dns" {
                    let p = DNS.iter().find(|x| Some(x.0) == v.as_str()).ok_or("Invalid")?;
                    let script = if p.2.is_empty() {
                        format!("Set-DnsClientServerAddress -InterfaceIndex {idx} -ResetServerAddresses -ErrorAction Stop; Clear-DnsClientCache")
                    } else {
                        format!("Set-DnsClientServerAddress -InterfaceIndex {idx} -ServerAddresses @({}) -ErrorAction Stop; Clear-DnsClientCache", p.2.iter().map(|x| format!("'{x}'")).collect::<Vec<_>>().join(","))
                    };
                    return Ok(Some(ta(script)));
                }
                let c = want_str(v, &["Private", "Public"])?;
                return Ok(Some(ta(format!("Set-NetConnectionProfile -InterfaceIndex {idx} -NetworkCategory {c} -ErrorAction Stop"))));
            }
        }
        "personal" => {
            let tg: Option<(&str, &str, bool)> = match id {
                "appsDark" => Some((PERS, "AppsUseLightTheme", true)),
                "sysDark" => Some((PERS, "SystemUsesLightTheme", true)),
                "accentTask" => Some((PERS, "ColorPrevalence", false)),
                "accentTitle" => Some((r"HKCU:\Software\Microsoft\Windows\DWM", "ColorPrevalence", false)),
                "taskview" => Some((ADVX, "ShowTaskViewButton", false)),
                _ => None,
            };
            if let Some((p, n, invert)) = tg {
                let b = want_bool(v)?;
                let val = if invert { !b } else { b } as u8;
                return Ok(Some(t(format!("RS '{p}' '{n}' DWord {val}; Broadcast 'ImmersiveColorSet'; Broadcast 'TraySettings'"))));
            }
            match id {
                "align" => { let x = want_str(v, &["0", "1"])?; return Ok(Some(t(format!("RS '{ADVX}' 'TaskbarAl' DWord {x}; Broadcast 'TraySettings'")))); }
                "search" => { let x = want_str(v, &["0", "1", "2", "3"])?; return Ok(Some(t(format!(r"RS 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Search' 'SearchboxTaskbarMode' DWord {x}; Broadcast 'TraySettings'")))); }
                "wallstyle" => {
                    let x = want_str(v, &["10", "6", "2", "0", "tile", "22"])?;
                    let (style, tile) = if x == "tile" { ("0", "1") } else { (x, "0") };
                    return Ok(Some(t(format!(r#"RS 'HKCU:\Control Panel\Desktop' 'WallpaperStyle' String '{style}'; RS 'HKCU:\Control Panel\Desktop' 'TileWallpaper' String '{tile}'
if (-not ('TwbWp.Win' -as [type])) {{ Add-Type -Namespace TwbWp -Name Win -MemberDefinition '[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int SystemParametersInfo(int a, int b, string c, int d);' }}
$w = [string](RG 'HKCU:\Control Panel\Desktop' 'WallPaper' ''); if ($w) {{ [void][TwbWp.Win]::SystemParametersInfo(0x14, 0, $w, 3) }}"#))));
                }
                _ => {}
            }
        }
        "devices" => {
            let x = id.strip_prefix("dev:").filter(|h| h.len() == 16 && h.chars().all(|c| c.is_ascii_hexdigit()))
                .and_then(|h| last_get("devices").and_then(|a| a.get(h).cloned()));
            let (Some(x), Some(b)) = (x, v.as_bool()) else { return Err("Open Devices again".into()) };
            return Ok(Some(ta(format!("{}$o = pnputil.exe /{}-device $A.id 2>&1; if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 3010) {{ throw (($o | Select-Object -Last 2) -join ' ') }}", arg(json!({ "id": x })), if b { "enable" } else { "disable" }))));
        }
        "startup" => {
            let x = id.strip_prefix("startup:").filter(|h| h.len() == 16 && h.chars().all(|c| c.is_ascii_hexdigit()))
                .and_then(|h| last_get("startup").and_then(|a| a.get(h).cloned()));
            let (Some(x), Some(b)) = (x, v.as_bool()) else { return Err("Open Startup again".into()) };
            if x["locked"].as_bool() == Some(true) { return Err("Your organisation controls this one".into()); }
            if st(&x, "sa") == "appx" {
                // a Store app's startup task: 2 = on, 1 = off by you (what Task Manager writes)
                return Ok(Some(ta(format!(r"{}$k = 'HKCU:\Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\SystemAppData\' + $A.pkg + '\' + $A.name
if (-not (Test-Path -LiteralPath $k)) {{ throw 'This app is no longer installed' }}
Set-ItemProperty -LiteralPath $k -Name State -Type DWord -Value {} -ErrorAction Stop", arg(json!({ "pkg": x["pkg"], "name": x["name"] })), if b { 2 } else { 1 }))));
            }
            let bytes = if b { "[byte[]](2,0,0,0,0,0,0,0,0,0,0,0)" } else { "([byte[]](3,0,0,0) + [BitConverter]::GetBytes([DateTime]::Now.ToFileTimeUtc()))" };
            return Ok(Some(Task {
                script: format!(r"{}$k = 'Registry::' + $A.hive + '\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\' + $A.sa
if (-not (Test-Path -LiteralPath $k)) {{ New-Item -Path $k -Force | Out-Null }}
New-ItemProperty -LiteralPath $k -Name $A.name -PropertyType Binary -Value {bytes} -Force -ErrorAction Stop | Out-Null", arg(json!({ "hive": x["hive"], "sa": x["sa"], "name": x["name"] }))),
                admin: st(&x, "hive") == "HKEY_LOCAL_MACHINE",
                after: "",
            }));
        }
        "update" => match id {
            "pause" => {
                if v.as_str() == Some("keep") { return Ok(None); }
                let w = want_str(v, &["0", "1", "2", "3", "4", "5"])?;
                let script = if w == "0" {
                    format!("foreach ($n in @('PauseFeatureUpdatesStartTime','PauseQualityUpdatesStartTime','PauseUpdatesStartTime','PauseFeatureUpdatesEndTime','PauseQualityUpdatesEndTime','PauseUpdatesExpiryTime')) {{ Remove-ItemProperty -LiteralPath '{WU}' -Name $n -ErrorAction SilentlyContinue }}")
                } else {
                    let days = 7 * w.parse::<i64>().unwrap_or(1);
                    format!("$now = (Get-Date).ToUniversalTime(); $end = $now.AddDays({days}); $f = 'yyyy-MM-ddTHH:mm:ssZ'
foreach ($n in 'PauseFeatureUpdatesStartTime', 'PauseQualityUpdatesStartTime', 'PauseUpdatesStartTime') {{ RS '{WU}' $n String $now.ToString($f) }}
foreach ($n in 'PauseFeatureUpdatesEndTime', 'PauseQualityUpdatesEndTime', 'PauseUpdatesExpiryTime') {{ RS '{WU}' $n String $end.ToString($f) }}")
                };
                return Ok(Some(ta(script)));
            }
            "latest" => { let b = want_bool(v)?; return Ok(Some(ta(format!("RS '{WU}' 'IsContinuousInnovationOptedIn' DWord {}", b as u8)))); }
            "ahStart" | "ahEnd" => {
                let h = want_int(v, 0, 23, false)?;
                return Ok(Some(ta(format!("RS '{WU}' 'SmartActiveHoursState' DWord 0; RS '{WU}' '{}' DWord {h}", if id == "ahStart" { "ActiveHoursStart" } else { "ActiveHoursEnd" }))));
            }
            _ => {}
        },
        "privacy" => {
            if let Some((k, cap)) = id.split_once(':') {
                let known = CAPS.iter().any(|c| c.0 == cap);
                if known && v.is_boolean() && (k == "cap" || (k == "capd" && ["webcam", "microphone", "location"].contains(&cap))) {
                    let sub = if k == "capd" { r"\NonPackaged" } else { "" };
                    return Ok(Some(t(format!(r"RS '{CS}\{cap}{sub}' 'Value' String '{}'", if v.as_bool() == Some(true) { "Allow" } else { "Deny" }))));
                }
            }
            if id == "clip" { let b = want_bool(v)?; return Ok(Some(t(format!(r"RS 'HKCU:\Software\Microsoft\Clipboard' 'EnableClipboardHistory' DWord {}", b as u8)))); }
        }
        _ => {}
    }
    Err("Unknown setting".into())
}

/// while a batch (ws_batch) runs, changes are collected here instead of each running on its own,
/// so the whole batch needs one admin prompt instead of one per setting
static COLLECT: Lazy<Mutex<Option<Vec<(String, bool)>>>> = Lazy::new(|| Mutex::new(None));

pub(crate) async fn run(task: Task, ok_msg: &str) -> Value {
    if let Ok(mut c) = COLLECT.lock() {
        if let Some(v) = c.as_mut() {
            v.push((task.script, task.admin));
            return json!({ "ok": true, "msg": "Done", "queued": v.len() - 1 });
        }
    }
    let script = format!("{PRE}try {{ {}\n}} catch {{ @{{ ok = $false; msg = $_.Exception.Message }} {OUT}; return }}\n@{{ ok = $true }} {OUT}", task.script);
    match ps::run_ps(&script, task.admin).await {
        Err(e) => json!({ "ok": false, "msg": e }),
        Ok(d) if d.get("ok").and_then(Value::as_bool) == Some(false) => {
            let m = st(&d, "msg");
            json!({ "ok": false, "msg": if m.is_empty() { "Windows refused the change".to_string() } else { ps::explain(&m) } })
        }
        Ok(_) => json!({ "ok": true, "msg": if !ok_msg.is_empty() { ok_msg } else if !task.after.is_empty() { task.after } else { "Done" } }),
    }
}

/* ---------- commands ---------- */
fn valid_cat(cat: &str) -> Result<(), String> {
    if CATS.contains(&cat) || crate::winsec::CATS.contains(&cat) { Ok(()) } else { Err("Invalid".into()) }
}

#[tauri::command]
pub async fn ws_read(cat: String) -> Result<Value, String> {
    valid_cat(&cat)?;
    let _g = util::single(&format!("winset-{cat}"))?;
    // Sound is read straight from Windows' audio system (no PowerShell)
    let mut d = match read_script(&cat) {
        Some(sc) => match ps::run_ps(&format!("{PRE}{sc}"), false).await { Ok(d) => d, Err(e) => return Ok(json!({ "error": e })) },
        None if cat == "sound" => json!({}),
        None => return Err("Unknown section".into()),
    };
    let c2 = cat.clone();
    d = tauri::async_runtime::spawn_blocking(move || {
        crate::winx::read(&c2, &mut d);
        if c2 == "system" { d["mon"] = monitor_now(); }
        d
    }).await.map_err(|e| e.to_string())?;
    let (ed, edname) = crate::winsec::edition();
    Ok(json!({ "sections": schema(&cat, &d), "edition": ed, "editionName": edname }))
}

#[tauri::command]
pub async fn ws_set(app: AppHandle, cat: String, id: String, value: Value) -> Result<Value, String> {
    valid_cat(&cat)?;
    let ok_type = matches!(value, Value::String(_) | Value::Bool(_) | Value::Number(_));
    let vlen = match &value { Value::String(s) => s.chars().count(), v => v.to_string().len() };
    if id.chars().count() > 80 || !ok_type || vlen > 300 { return Err("Invalid".into()); }
    let _g = util::single("winset-set")?;
    if let Some(r) = crate::winsec::set(&app, &cat, &id, &value).await { return Ok(r); }
    if let Some(r) = crate::winx::set(&cat, &id, &value).await {
        return Ok(match r { Ok(m) => json!({ "ok": true, "msg": m }), Err(e) => json!({ "ok": false, "msg": e }) });
    }
    let task = match plan(&cat, &id, &value) {
        Ok(Some(t)) => t,
        Ok(None) => return Ok(json!({ "ok": true, "msg": "" })),
        Err(e) => return Ok(json!({ "ok": false, "msg": e })),
    };
    let r = run(task, "").await;
    if r["ok"].as_bool() == Some(true) && id == "f8always" { set_pref("f8always", value); }
    Ok(r)
}

/// one setting of a batch, the same way ws_set does it
async fn set_one(app: &AppHandle, cat: &str, id: &str, value: &Value) -> Value {
    if valid_cat(cat).is_err() || id.chars().count() > 80 { return json!({ "ok": false, "msg": "Invalid" }); }
    if let Some(r) = crate::winsec::set(app, cat, id, value).await { return r; }
    if let Some(r) = crate::winx::set(cat, id, value).await {
        return match r { Ok(m) => json!({ "ok": true, "msg": m }), Err(e) => json!({ "ok": false, "msg": e }) };
    }
    match plan(cat, id, value) {
        Ok(Some(t)) => run(t, "").await,
        Ok(None) => json!({ "ok": true, "msg": "" }),
        Err(e) => json!({ "ok": false, "msg": e }),
    }
}

/// many settings at once (a backup put back on a new Windows): [[cat, id, value], …].
/// Everything that needs PowerShell runs in one normal and one admin run.
#[tauri::command]
pub async fn ws_batch(app: AppHandle, items: Value) -> Result<Value, String> {
    let list = items.as_array().ok_or("Invalid")?.clone();
    if list.len() > 400 { return Err("Invalid".into()); }
    let _g = util::single("winset-set")?;
    *COLLECT.lock().map_err(|_| "Busy")? = Some(vec![]);
    let mut res: Vec<Value> = vec![];
    for it in &list {
        let (cat, id, v) = (it[0].as_str().unwrap_or(""), it[1].as_str().unwrap_or(""), it[2].clone());
        let r = set_one(&app, cat, id, &v).await;
        res.push(json!({ "cat": cat, "id": id, "ok": r["ok"], "msg": r["msg"], "queued": r.get("queued") }));
    }
    let jobs = COLLECT.lock().map_err(|_| "Busy")?.take().unwrap_or_default();
    // each queued change in its own try, so one refused setting doesn't stop the rest
    let mut done: std::collections::HashMap<usize, Value> = std::collections::HashMap::new();
    for admin in [false, true] {
        let idx: Vec<usize> = (0..jobs.len()).filter(|i| jobs[*i].1 == admin).collect();
        if idx.is_empty() { continue; }
        let mut sc = format!("{PRE}$res = @{{}}\n");
        for i in &idx {
            sc += &format!("try {{ {}\n$res['{i}'] = 'ok' }} catch {{ $res['{i}'] = [string]$_.Exception.Message }}\n", jobs[*i].0);
        }
        sc += &format!("$res {OUT}");
        match ps::run_ps(&sc, admin).await {
            Ok(d) => for i in &idx { done.insert(*i, d.get(i.to_string()).cloned().unwrap_or(json!("No answer"))); },
            Err(e) => for i in &idx { done.insert(*i, json!(e.clone())); },
        }
    }
    for r in res.iter_mut() {
        if let Some(q) = r["queued"].as_u64() {
            let a = done.get(&(q as usize)).cloned().unwrap_or(json!("No answer"));
            if a == json!("ok") { r["ok"] = json!(true); } else { r["ok"] = json!(false); r["msg"] = json!(ps::explain(a.as_str().unwrap_or(""))); }
        }
        if let Some(o) = r.as_object_mut() { o.remove("queued"); }
    }
    Ok(json!({ "results": res }))
}

#[tauri::command]
pub async fn ws_act(app: AppHandle, cat: String, id: String) -> Result<Value, String> {
    valid_cat(&cat)?;
    let _g = util::single("winset-set")?;
    if id.chars().count() > 80 { return Err("Invalid".into()); }
    if let Some(r) = crate::winsec::act(&app, &cat, &id).await { return Ok(r); }
    if let Some(r) = crate::winx::act(&app, &cat, &id).await { return Ok(r); }
    Ok(match (cat.as_str(), id.as_str()) {
        ("boot", "f8once") => run(ta("bcdedit.exe /set '{current}' onetimeadvancedoptions on | Out-Null; if ($LASTEXITCODE -ne 0) { throw 'bcdedit failed' }\nshutdown.exe /r /t 5 /c \"The Windows Book: restarting to Startup Settings (F8 menu)\"".into()), "Restarting in 5 seconds…").await,
        ("boot", "recovery") => {
            let r = run(t("shutdown.exe /r /o /f /t 5; if ($LASTEXITCODE -ne 0) { throw 'denied' }".into()), "Restarting in 5 seconds…").await;
            if r["ok"].as_bool() == Some(true) { r } else { run(ta("shutdown.exe /r /o /f /t 5".into()), "Restarting in 5 seconds…").await }
        }
        ("boot", "uefi") => run(ta("shutdown.exe /r /fw /f /t 5; if ($LASTEXITCODE -ne 0) { throw 'This PC does not support restarting to the firmware from Windows (old BIOS mode).' }".into()), "Restarting to BIOS in 5 seconds…").await,
        ("sound", "startaudio") => run(ta("Set-Service -Name Audiosrv -StartupType Automatic -ErrorAction Stop; Set-Service -Name AudioEndpointBuilder -StartupType Automatic -ErrorAction SilentlyContinue; Start-Service -Name AudioEndpointBuilder -ErrorAction SilentlyContinue; Start-Service -Name Audiosrv -ErrorAction Stop".into()), "Windows Audio started").await,
        ("network", "flushdns") => run(t("ipconfig.exe /flushdns | Out-Null".into()), "DNS cache cleared").await,
        ("network", "renew") => run(ta("ipconfig.exe /release | Out-Null; ipconfig.exe /renew | Out-Null".into()), "New IP address requested").await,
        ("network", "netreset") => run(ta("netsh.exe winsock reset | Out-Null; netsh.exe int ip reset | Out-Null".into()), "Network reset — restart the PC to finish").await,
        ("personal", "wall") => {
            let mut d = app.dialog().file().set_title("Choose a wallpaper").add_filter("Pictures", &["jpg", "jpeg", "png", "bmp", "webp"]);
            if let Some(p) = dirs::picture_dir() { d = d.set_directory(p); }
            let picked = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.map_err(|e| e.to_string())?;
            let Some(p) = picked.and_then(|p| p.into_path().ok()) else { return Ok(json!({ "ok": false, "cancelled": true })) };
            run(t(format!(r#"{}RS 'HKCU:\Control Panel\Desktop' 'WallPaper' String $A.p
if (-not ('TwbWp.Win' -as [type])) {{ Add-Type -Namespace TwbWp -Name Win -MemberDefinition '[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int SystemParametersInfo(int a, int b, string c, int d);' }}
if ([TwbWp.Win]::SystemParametersInfo(0x14, 0, $A.p, 3) -eq 0) {{ throw 'Windows refused this picture' }}"#, arg(json!({ "p": p.display().to_string() })))), "Wallpaper changed").await
        }
        _ => json!({ "ok": false, "msg": "Unknown action" }),
    })
}

#[tauri::command]
pub fn ws_open(app: AppHandle, key: String) -> Result<bool, String> {
    let u = open_target(&key).ok_or("Invalid")?;
    app.opener().open_url(u, None::<&str>).map_err(|e| e.to_string())?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn values_are_checked() {
        assert!(plan("system", "rename", &json!("123")).is_err());
        assert!(plan("system", "rename", &json!("GAMING-PC")).unwrap().is_some());
        assert!(plan("system", "rename", &json!("a;rm")).is_err());
        assert!(plan("sound", "duck", &json!("4")).is_err());
        assert!(plan("sound", "vol", &json!(150)).is_err());
        assert!(plan("power", "plan", &json!("x")).is_err());
        assert!(plan("network", "dns:5", &json!("google")).is_err()); // not read yet
        assert!(plan("privacy", "capd:contacts", &json!(true)).is_err());
        assert!(plan("privacy", "cap:contacts", &json!(false)).unwrap().unwrap().script.contains(r"ConsentStore\contacts' 'Value' String 'Deny'"));
        assert!(plan("update", "pause", &json!("keep")).unwrap().is_none());
        assert_eq!(want_int(&json!("600"), 0, 604800, false).unwrap(), 600);
        assert!(plan("bogus", "x", &json!(1)).is_err());
    }
    #[test]
    fn no_sound_devices_explained() {
        let vm = schema("sound", &json!({ "out": [], "inp": [], "svc": true, "mixer": [] }));
        assert_eq!(vm[0]["title"], json!("No sound devices"));
        assert!(vm[0]["rows"][0]["text"].as_str().unwrap().contains("virtual machine"));
        let off = schema("sound", &json!({ "out": [], "inp": [], "svc": false }));
        assert!(off[0]["rows"].as_array().unwrap().iter().any(|r| r["id"] == json!("startaudio")));
    }
    #[test]
    fn ps_lists() {
        assert_eq!(arr(Some(&json!({ "value": [1, 2], "Count": 2 }))).len(), 2);
        assert_eq!(arr(Some(&json!({ "id": "x" }))).len(), 1);
    }
    #[test]
    fn dates() {
        let ms = parse_utc("2026-12-09T10:00:00Z").unwrap();
        assert_eq!(fmt_date(ms), "9 Dec 2026");
        assert_eq!(fmt_date(0), "1 Jan 1970");
    }
}

#[cfg(test)]
mod live {
    use super::*;
    /// cargo test --lib live_reads -- --ignored --nocapture   (reads only, changes nothing)
    /// cargo test --lib live_sections -- --ignored --nocapture   (reads only)
    #[test]
    #[ignore]
    fn live_sections() {
        for cat in ["system", "display", "sound", "power", "network", "devices", "personal", "startup", "apps", "security", "firewall", "bitlocker", "pagefile", "features", "ctxmenu"] {
            let t0 = std::time::Instant::now();
            let mut d = match read_script(cat) { Some(sc) => tauri::async_runtime::block_on(ps::run_ps(&format!("{PRE}{sc}"), false)).expect(cat), None => json!({}) };
            crate::winx::read(cat, &mut d);
            if cat == "system" { d["mon"] = monitor_now(); }
            let secs = schema(cat, &d);
            if let Ok(dir) = std::env::var("TWB_DUMP") { let _ = std::fs::write(format!("{dir}/ws-{cat}.json"), serde_json::to_string(&json!({ "sections": secs })).unwrap()); }
            println!("== {cat} ({} ms)", t0.elapsed().as_millis());
            for x in &secs {
                let rows = x["rows"].as_array().cloned().unwrap_or_default();
                let summary: Vec<String> = rows.iter().map(|r| match r["k"].as_str().unwrap_or("") {
                    "infos" => format!("infos[{}]", r["items"].as_array().map(|a| a.iter().filter(|i| i[1].as_str().is_some_and(|v| !v.is_empty())).map(|i| format!("{}={}", i[0].as_str().unwrap_or(""), i[1].as_str().unwrap_or(""))).collect::<Vec<_>>().join("; ")).unwrap_or_default()),
                    "list" => format!("list({})", r["items"].as_array().map(|a| a.len()).unwrap_or(0)),
                    k => format!("{k}:{}", r["id"].as_str().or(r["text"].as_str()).unwrap_or("").chars().take(40).collect::<String>()),
                }).collect();
                println!("  [{}] {}", x["title"].as_str().unwrap_or(""), summary.join(" | ").chars().take(700).collect::<String>());
            }
        }
    }
    #[test]
    #[ignore]
    fn live_reads() {
        for cat in CATS {
            let Some(sc) = read_script(cat) else { continue };
            let script = format!("{PRE}{sc}");
            let t0 = std::time::Instant::now();
            let r = tauri::async_runtime::block_on(ps::run_ps(&script, false));
            match r {
                Ok(d) => {
                    let keys: Vec<String> = d.as_object().map(|o| o.keys().cloned().collect()).unwrap_or_default();
                    println!("{cat:9} ok   {:>5} ms  keys: {}", t0.elapsed().as_millis(), keys.join(","));
                }
                Err(e) => panic!("{cat}: {e}"),
            }
        }
        let t0 = std::time::Instant::now();
        let st = tauri::async_runtime::block_on(ps::run_ps(&crate::tweaks::state_script(), false)).expect("tweak state");
        let o = st.as_object().unwrap();
        let count = |v: &str| o.values().filter(|x| x.as_str() == Some(v)).count();
        println!("tweaks    ok   {:>5} ms  {} read: {} on, {} off, {} n/a", t0.elapsed().as_millis(), o.len(), count("on"), count("off"), count("na"));
    }
}

#[cfg(test)]
mod live_write {
    use super::*;
    /// writes back the CURRENT values only, so nothing changes
    #[test]
    #[ignore]
    fn live_same_value_writes() {
        // Windows setting: call ducking, set to what it already is
        let mut d = json!({});
        crate::winx::read("sound", &mut d);
        let cur = st(&d, "duck");
        let cur = if cur.is_empty() { "1".to_string() } else { cur };
        let r = tauri::async_runtime::block_on(run(plan("sound", "duck", &json!(cur)).unwrap().unwrap(), ""));
        println!("winset duck={cur} -> {r}");
        assert_eq!(r["ok"], json!(true));
        // disk sleep, set to what it already is
        let pw = tauri::async_runtime::block_on(ps::run_ps(&format!("{PRE}{}", read_script("power").unwrap()), false)).unwrap();
        let cur = num(arr(pw.get("disk")).first()) as i64;
        let r = tauri::async_runtime::block_on(run(plan("power", "diskAC", &json!(cur.to_string())).unwrap().unwrap(), ""));
        println!("disk sleep {cur}s -> {r}");
        assert_eq!(r["ok"], json!(true));
        // a tweak that is already on (no admin): turn it "on" again
        let st8 = tauri::async_runtime::block_on(ps::run_ps(&crate::tweaks::state_script(), false)).unwrap();
        let id = crate::tweaks::first_on_user_reg(&st8).expect("one non-admin reg tweak is on");
        let r = tauri::async_runtime::block_on(ps::run_ps(&crate::tweaks::ops_for_test(&id), false)).unwrap();
        println!("tweak {id} on again -> {r}");
        assert_eq!(r[0]["ok"], json!(true));
    }
}
