//! Settings → Security group and more: Windows Security, Firewall, BitLocker,
//! Virtual memory (page file), Windows features and the right-click menu.
//!
//! Same rules as winset.rs: reading is one small PowerShell per section (no admin);
//! the page only sends an id and a value, every value is checked here against the
//! last reading, and every script is built here. "ed": "pro" marks what needs Windows Pro.

use crate::winset::{arg, arr, gb, last_get, last_set, num, run, st, t, ta, want_bool, want_str};
use crate::ps;
use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{json, Value};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

pub const CATS: [&str; 6] = ["security", "firewall", "bitlocker", "pagefile", "features", "ctxmenu"];
const OUT: &str = "| ConvertTo-Json -Depth 6 -Compress | Out-File -Encoding utf8 '__OUT__'";

pub fn read_script(cat: &str) -> Option<&'static str> {
    Some(match cat {
        "security" => include_str!("../ps/read_security.ps1"),
        "firewall" => include_str!("../ps/read_firewall.ps1"),
        "bitlocker" => include_str!("../ps/read_bitlocker.ps1"),
        "pagefile" => include_str!("../ps/read_pagefile.ps1"),
        "features" => include_str!("../ps/read_features.ps1"),
        "ctxmenu" => include_str!("../ps/read_ctxmenu.ps1"),
        _ => return None,
    })
}

/* ---------- Windows edition ---------- */
/// ("home" | "pro" | "unknown", shown name). Pro also covers Enterprise and Education.
pub fn edition() -> (&'static str, String) {
    static E: Lazy<(&'static str, String)> = Lazy::new(|| {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        let id: String = winreg::RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion")
            .and_then(|k| k.get_value("EditionID")).unwrap_or_default();
        edition_of(&id)
    });
    E.clone()
}
fn edition_of(id: &str) -> (&'static str, String) {
    let l = id.to_lowercase();
    if l.is_empty() { return ("unknown", String::new()); }
    if l.starts_with("core") { return ("home", "Home".into()); }
    let name = if l.starts_with("professionalworkstation") { "Pro for Workstations" } else if l.starts_with("professionaleducation") { "Pro Education" }
        else if l.starts_with("professional") { "Pro" } else if l.starts_with("enterprise") { "Enterprise" } else if l.starts_with("education") { "Education" }
        else if l.starts_with("iotenterprise") { "IoT Enterprise" } else { id };
    ("pro", name.to_string())
}

/* ---------- small helpers ---------- */
fn rid() -> String {
    let mut b = [0u8; 6];
    let _ = crate::videocut::getrandom(&mut b);
    b.iter().map(|x| format!("{x:02x}")).collect()
}
fn strs(v: Option<&Value>) -> Vec<String> {
    match v {
        Some(Value::String(s)) if !s.is_empty() => vec![s.clone()],
        Some(Value::Array(a)) => a.iter().filter_map(Value::as_str).map(String::from).collect(),
        _ => vec![],
    }
}
fn form(v: &Value) -> Result<Value, String> {
    let s = v.as_str().ok_or("Invalid")?;
    let f: Value = serde_json::from_str(s).map_err(|_| "Invalid".to_string())?;
    if f.is_object() { Ok(f) } else { Err("Invalid".into()) }
}
fn field(f: &Value, k: &str, max: usize) -> String {
    f[k].as_str().unwrap_or("").chars().filter(|c| !c.is_control()).take(max).collect::<String>().trim().to_string()
}
fn ok(m: &str) -> Value { json!({ "ok": true, "msg": m }) }
fn bad(m: impl Into<String>) -> Value { json!({ "ok": false, "msg": m.into() }) }
fn drive_ok(d: &str) -> bool { d.len() == 1 && d.chars().all(|c| c.is_ascii_uppercase()) }

/// "80", "27015-27030", "80,443,3074" → checked text for New-NetFirewallRule / UPnP
pub fn parse_ports(s: &str) -> Result<Vec<(u16, u16)>, String> {
    let bad = || "Ports are numbers 1–65535, like 25565, 27015-27030 or 80,443".to_string();
    let parts: Vec<&str> = s.split(',').map(str::trim).filter(|p| !p.is_empty()).collect();
    if parts.is_empty() || parts.len() > 20 { return Err(bad()); }
    parts.iter().map(|p| {
        let (a, b) = p.split_once('-').map(|(a, b)| (a.trim(), b.trim())).unwrap_or((p, p));
        let (a, b) = (a.parse::<u16>().map_err(|_| bad())?, b.parse::<u16>().map_err(|_| bad())?);
        if a == 0 || b < a { return Err(bad()); }
        Ok((a, b))
    }).collect()
}
fn ports_text(p: &[(u16, u16)]) -> String {
    p.iter().map(|(a, b)| if a == b { a.to_string() } else { format!("{a}-{b}") }).collect::<Vec<_>>().join(",")
}

async fn pick_exe(app: &AppHandle, title: &str) -> Option<String> {
    let d = app.dialog().file().set_title(title).add_filter("Programs", &["exe"]);
    tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten()
        .and_then(|f| f.into_path().ok()).map(|p| p.display().to_string())
}

/* =================== reading → rows =================== */
const SEV: [(i64, &str); 4] = [(1, "Low"), (2, "Moderate"), (4, "High"), (5, "Severe")];
fn sev_name(n: i64) -> &'static str { SEV.iter().find(|x| x.0 == n).map(|x| x.1).unwrap_or("Unknown") }
fn cat_name(n: i64) -> &'static str {
    match n {
        1 => "Adware", 2 => "Spyware", 3 => "Password stealer", 4 => "Trojan downloader", 5 => "Worm", 6 => "Backdoor", 7 => "Remote-access trojan",
        8 => "Trojan", 10 => "Keylogger", 13 => "Browser hijacker", 18 => "Security disabler", 21 => "Software bundler", 25 => "Remote-control tool",
        27 => "Potentially unwanted app", 30 => "Exploit", 32 | 34 => "Hacking tool", 37 => "Trojan dropper", 40 => "Trojan proxy", 42 => "Virus",
        46 => "Suspicious behaviour", 50 => "Ransomware", 51 => "Attack surface rule", _ => "Threat",
    }
}
fn status_name(n: i64) -> &'static str {
    match n {
        1 => "found — waiting", 2 => "cleaned", 3 => "in quarantine", 4 => "removed", 5 => "allowed", 6 => "blocked",
        102 => "quarantine failed", 103 => "remove failed", 104 => "allow failed", 107 => "block failed", _ => "found",
    }
}
const ACTS: [(&str, &str); 6] = [("0", "Windows decides (recommended)"), ("2", "Quarantine"), ("3", "Remove"), ("1", "Clean (repair the file)"), ("10", "Block"), ("8", "Let me choose each time")];

pub fn schema(cat: &str, d: &Value, s: &mut Vec<Value>) {
    match cat {
        "security" => security_rows(d, s),
        "firewall" => firewall_rows(d, s),
        "bitlocker" => bitlocker_rows(d, s),
        "pagefile" => pagefile_rows(d, s),
        "features" => features_rows(d, s),
        "ctxmenu" => ctx_rows(d, s),
        _ => {}
    }
}

fn security_rows(d: &Value, s: &mut Vec<Value>) {
    let m = d.get("defender").filter(|m| m.is_object());
    let mut st_items = vec![];
    match m {
        Some(m) => {
            let rt = m["rt"].as_bool() == Some(true);
            st_items.push(json!([if rt { "ok" } else { "bad" }, format!("Virus protection: {}", if rt { "on" } else { "OFF" })]));
            if !st(m, "sig").is_empty() { st_items.push(json!(["ok", format!("Definitions: {}", st(m, "sig"))])); }
            if !st(m, "quick").is_empty() { st_items.push(json!(["ok", format!("Last quick scan: {}", st(m, "quick"))])); }
            st_items.push(json!([if m["tamper"].as_bool() == Some(true) { "ok" } else { "unk" }, format!("Tamper protection: {}", if m["tamper"].as_bool() == Some(true) { "on" } else { "off" })]));
        }
        None => st_items.push(json!(["unk", "Microsoft Defender is not the antivirus on this PC (another antivirus is in charge)"])),
    }
    let defender = m.is_some() && st(m.unwrap(), "mode") != "Passive Mode";

    // one switch for everything: Defender's protections, the firewall and SmartScreen
    let rt = m.is_some_and(|m| m["rt"].as_bool() == Some(true));
    let fw_on = d["fwOn"].as_i64().unwrap_or(-1);
    let ss_on = st(d, "ss") != "Off";
    let all_on = rt && fw_on == 3 && ss_on;
    let all_off = !rt && fw_on == 0 && !ss_on;
    s.push(json!({ "title": "All protection", "rows": [
        { "k": "status", "items": [
            [if rt { "ok" } else { "bad" }, format!("Virus protection: {}", if rt { "on" } else if m.is_none() { "another antivirus" } else { "OFF" })],
            [if fw_on == 3 { "ok" } else if fw_on < 0 { "unk" } else { "bad" }, if fw_on < 0 { "Firewall: unknown".to_string() } else { format!("Firewall: {} of 3 networks", fw_on) }],
            [if ss_on { "ok" } else { "bad" }, format!("SmartScreen: {}", if ss_on { "on" } else { "OFF" })]
        ] },
        { "k": "action", "id": "allon", "label": if all_on { "Everything is on" } else { "Turn all protection on" },
          "desc": "Virus, behaviour, download and script scanning, cloud protection, the firewall on every network, and SmartScreen.", "button": "All on", "admin": true },
        { "k": "action", "id": "alloff", "label": if all_off { "Everything is off" } else { "Turn all protection off" },
          "desc": "Turns all of the above off, for example to install or test something the antivirus blocks. Your PC is unprotected until you turn it back on, and Windows turns virus protection back on by itself after a while or a restart. If Tamper protection is on, Windows keeps virus protection on — switch Tamper protection off in Windows Security first.",
          "button": "All off", "danger": true, "admin": true }
    ] }));

    s.push(json!({ "title": "Virus & threat protection", "rows": [
        { "k": "status", "items": st_items },
        { "k": "action", "id": "quickscan", "label": "Quick scan now", "desc": "Checks the places viruses usually hide. Takes a few minutes; Windows Security shows the progress.", "button": "Scan" },
        { "k": "opens", "items": [["virus", "Virus & threat protection"], ["security", "Windows Security"]] }
    ] }));

    // what to do when something is found
    let p = d.get("pref").cloned().unwrap_or(Value::Null);
    let mut rows = vec![json!({ "k": "note", "text": "What Microsoft Defender does by itself when it finds something. Worms, viruses and ransomware are usually High or Severe; adware and unwanted apps are usually Low or Moderate." })];
    for (key, label, desc) in [("sev", "Severe threats", "Ransomware, worms, backdoors, most viruses"), ("high", "High threats", "Trojans, password stealers, most viruses"),
        ("mod", "Moderate threats", "Spyware, browser hijackers"), ("low", "Low threats", "Adware, unwanted apps, hacking tools")] {
        let cur = p[key].as_i64().unwrap_or(0).to_string();
        let cur = if ACTS.iter().any(|a| a.0 == cur) { cur } else { "0".into() };
        rows.push(json!({ "k": "select", "id": format!("act:{key}"), "label": label, "desc": desc, "value": cur, "options": ACTS.iter().map(|a| json!([a.0, a.1])).collect::<Vec<_>>(), "admin": true, "disabled": !defender }));
    }
    rows.push(json!({ "k": "select", "id": "pua", "label": "Block potentially unwanted apps", "desc": "Stops toolbars, bundled “offers”, coin miners and similar from installing.", "admin": true, "disabled": !defender,
        "value": p["pua"].as_i64().unwrap_or(0).to_string(), "options": [["1", "Block"], ["2", "Only log it (audit)"], ["0", "Off"]] }));
    rows.push(json!({ "k": "note", "text": "If Tamper protection is on, Windows may refuse some of these. Turn it off for a moment in Windows Security → Virus & threat protection settings, change it here, then turn it back on." }));
    s.push(json!({ "title": "When a threat is found", "rows": rows }));

    // what was found
    let allowed = strs(d.get("allowed"));
    let threats = arr(d.get("threats"));
    let mut seen = std::collections::HashMap::new();
    let items: Vec<Value> = threats.iter().filter(|x| st(x, "id").chars().all(|c| c.is_ascii_digit()) && !st(x, "id").is_empty()).map(|x| {
        let id = st(x, "id");
        let res: Vec<String> = strs(x.get("res")).into_iter().map(|r| r.trim_start_matches("file:_").trim_start_matches("process:_").to_string()).collect();
        let stn = x["st"].as_i64().unwrap_or(-1);
        let is_allowed = allowed.contains(&id);
        let sub = [sev_name(x["sev"].as_i64().unwrap_or(0)).to_string(), cat_name(x["cat"].as_i64().unwrap_or(0)).to_string(),
            if is_allowed { "allowed on this PC".to_string() } else if x["active"].as_bool() == Some(true) { "ACTIVE".into() } else { status_name(stn).to_string() },
            st(x, "when"), res.first().cloned().unwrap_or_default()].into_iter().filter(|x| !x.is_empty()).collect::<Vec<_>>().join(" · ");
        seen.insert(id.clone(), json!({ "name": st(x, "name"), "q": stn == 3, "allowed": is_allowed }));
        json!({ "id": format!("threat:{id}"), "title": st(x, "name"), "sub": sub, "admin": true,
            "btn": if is_allowed { json!({ "text": "Stop allowing" }) } else { json!({ "text": if stn == 3 { "Restore & allow" } else { "Allow" }, "danger": true }) } })
    }).collect();
    last_set("threats", Value::Object(seen.into_iter().collect()));
    let active = threats.iter().any(|x| x["active"].as_bool() == Some(true));
    let mut rows = vec![];
    if items.is_empty() { rows.push(json!({ "k": "note", "text": "Nothing found. Defender keeps this list for a while after it deals with something." })); }
    else {
        rows.push(json!({ "k": "list", "items": items }));
        rows.push(json!({ "k": "note", "text": "“Allow” tells Defender a detection is a false alarm, so it stops removing that file. Only do this for files you trust." }));
    }
    if active { rows.push(json!({ "k": "action", "id": "removeall", "label": "Remove active threats", "desc": "Runs Defender’s chosen action on everything still active.", "button": "Remove", "admin": true })); }
    s.push(json!({ "title": format!("Found on this PC ({})", threats.len()), "rows": rows }));

    // SmartScreen
    let pol = d["ssPol"].as_i64().unwrap_or(-1);
    let ss_on = st(d, "ss").to_lowercase() != "off";
    let sac = d["sac"].as_i64().unwrap_or(-1);
    s.push(json!({ "title": "SmartScreen", "rows": [
        { "k": "toggle", "id": "ss", "label": "Check apps and files", "admin": true, "value": if pol >= 0 { pol == 1 } else { ss_on }, "disabled": pol >= 0,
          "desc": if pol >= 0 { "Set by a policy on this PC, so it can’t be changed here." } else { "Warns before you open unknown programs and files downloaded from the internet." } },
        { "k": "toggle", "id": "ssstore", "label": "SmartScreen for Microsoft Store apps", "value": d["ssStore"].as_i64().unwrap_or(1) != 0, "desc": "Checks web pages that Store apps open." },
        { "k": "info", "label": "Smart App Control", "value": match sac { 0 => "Off", 1 => "On", 2 => "Evaluating", _ => "Not on this PC" } },
        { "k": "note", "text": "Microsoft Edge has its own SmartScreen switch in Edge → Settings → Privacy." }
    ] }));

    // Core isolation
    let running: Vec<i64> = arr(d.get("running")).iter().filter_map(Value::as_i64).collect();
    let hvci = d["hvci"].as_i64().unwrap_or(0) == 1;
    let state = |on: bool, run: bool| if on && !run { " — on after the next restart" } else if !on && run { " — off after the next restart" } else { "" };
    s.push(json!({ "title": "Core isolation", "rows": [
        { "k": "toggle", "id": "hvci", "label": "Memory integrity", "admin": true, "restart": true, "value": hvci,
          "desc": format!("Stops bad drivers and malware from getting into the core of Windows. Some old drivers (and a few games’ anti-cheat) don’t work with it{}.", state(hvci, running.contains(&2))) },
        { "k": "toggle", "id": "kss", "label": "Kernel-mode hardware-enforced stack protection", "admin": true, "restart": true, "value": d["kss"].as_i64().unwrap_or(0) == 1, "disabled": !hvci,
          "desc": if hvci { "Extra protection against code-injection attacks. Needs a newer CPU (Intel 11th gen / AMD Zen 3 or later)." } else { "Turn on Memory integrity first." } },
        { "k": "toggle", "id": "lsa", "label": "Local Security Authority protection", "admin": true, "restart": true, "value": d["lsa"].as_i64().unwrap_or(0) != 0,
          "desc": "Protects your sign-in passwords and tokens from being read by other programs." },
        { "k": "toggle", "id": "vdb", "label": "Microsoft Vulnerable Driver Blocklist", "admin": true, "restart": true, "value": d["vdb"].as_i64().unwrap_or(1) != 0,
          "desc": "Blocks drivers that are known to be abused by attackers." },
        { "k": "opens", "items": [["coreiso", "Core isolation in Windows Security"]] }
    ] }));
}

fn firewall_rows(d: &Value, s: &mut Vec<Value>) {
    let fw = arr(d.get("firewall"));
    let nets = arr(d.get("nets"));
    let used: Vec<String> = nets.iter().map(|n| st(n, "cat")).collect();
    let mut rows: Vec<Value> = fw.iter().map(|f| {
        let n = st(f, "name");
        let what = match n.as_str() { "Domain" => "Work networks with a company domain", "Private" => "Home networks you trust", _ => "Cafés, hotels, airports and other open networks" };
        let now = if used.iter().any(|u| u == &n || (u == "DomainAuthenticated" && n == "Domain")) { " · your network uses this now" } else { "" };
        json!({ "k": "toggle", "id": format!("fw:{n}"), "label": format!("{n} networks"), "desc": format!("{what}{now}"), "value": f["on"].as_bool() == Some(true), "admin": true })
    }).collect();
    rows.push(json!({ "k": "action", "id": "fwallon", "label": "Turn the firewall on everywhere", "button": "All on", "admin": true }));
    rows.push(json!({ "k": "action", "id": "fwalloff", "label": "Turn the firewall off everywhere", "desc": "Not recommended: every program can then be reached from the network.", "button": "All off", "danger": true, "admin": true }));
    s.push(json!({ "title": "Windows Firewall", "rows": rows }));

    let rules = arr(d.get("rules"));
    last_set("fwrules", Value::Array(rules.iter().map(|r| json!(st(r, "name"))).collect()));
    let items: Vec<Value> = rules.iter().map(|r| {
        let what = if !st(r, "app").is_empty() && st(r, "app") != "Any" { st(r, "app") } else { format!("{} {}", st(r, "proto"), st(r, "port")) };
        let prof = st(r, "prof").replace(", ", " + ");
        json!({ "id": format!("fwrule:{}", st(r, "name")), "title": st(r, "show"), "sub": format!("{} · {} · {}", st(r, "dir"), what, if prof == "Any" { "all networks".into() } else { prof }),
            "value": r["on"].as_bool() == Some(true), "admin": true, "btn": { "text": "Remove", "danger": true } })
    }).collect();
    let mut rows = vec![];
    if items.is_empty() { rows.push(json!({ "k": "note", "text": "No openings made with the book yet." })); } else { rows.push(json!({ "k": "list", "items": items })); }
    rows.push(json!({ "k": "sub", "text": "Allow a program" }));
    rows.push(json!({ "k": "form", "id": "fwapp", "label": "Let a program be reached from the network", "desc": "For game servers, file sharing or remote tools. You choose the .exe next.", "admin": true, "button": "Choose program…",
        "fields": [{ "name": "prof", "kind": "select", "label": "On", "options": [["Private", "Home networks only"], ["Any", "All networks"]] }] }));
    rows.push(json!({ "k": "sub", "text": "Open a port" }));
    rows.push(json!({ "k": "form", "id": "fwport", "label": "Open ports", "desc": "One port (25565), a range (27015-27030) or a list (80,443).", "admin": true, "button": "Open",
        "fields": [
            { "name": "name", "kind": "text", "label": "Name", "placeholder": "Minecraft server", "max": 40 },
            { "name": "ports", "kind": "text", "label": "Ports", "placeholder": "25565", "max": 80 },
            { "name": "proto", "kind": "select", "label": "Type", "options": [["TCP", "TCP"], ["UDP", "UDP"], ["Both", "TCP + UDP"]] },
            { "name": "dir", "kind": "select", "label": "Direction", "options": [["Inbound", "Incoming"], ["Outbound", "Outgoing"]] },
            { "name": "prof", "kind": "select", "label": "On", "options": [["Private", "Home networks only"], ["Any", "All networks"]] }
        ] }));
    rows.push(json!({ "k": "note", "text": "This opens the port in Windows only. To reach this PC from the internet, the router has to forward it too: Advanced → Router & devices." }));
    s.push(json!({ "title": "Openings made with the book", "rows": rows }));
    s.push(json!({ "title": "More", "rows": [{ "k": "opens", "items": [["firewall", "Firewall & network protection"]] }] }));
}

fn bl_state(n: i64) -> (&'static str, Option<bool>) {
    match n {
        1 => ("On", Some(true)), 2 => ("Off", Some(false)), 3 => ("Encrypting…", None), 4 => ("Decrypting…", None),
        5 => ("On, paused (suspended)", Some(true)), 6 => ("On, locked", None), _ => ("Can’t use BitLocker", None),
    }
}
fn bitlocker_rows(d: &Value, s: &mut Vec<Value>) {
    let (ed, edname) = edition();
    let home = ed == "home";
    let sys = st(d, "sys");
    let drives = arr(d.get("drives"));
    last_set("bldrives", Value::Array(drives.iter().filter(|x| x["bl"].as_i64().unwrap_or(-1) > 0).map(|x| json!(st(x, "d"))).collect()));
    let items: Vec<Value> = drives.iter().map(|x| {
        let dl = st(x, "d");
        let (txt, val) = bl_state(x["bl"].as_i64().unwrap_or(-1));
        let lbl = if st(x, "label").is_empty() { String::new() } else { format!(" {}", st(x, "label")) };
        let sub = [txt.to_string(), gb(num(x.get("size"))), if dl == sys { "Windows drive".into() } else { String::new() }].into_iter().filter(|x| !x.is_empty()).collect::<Vec<_>>().join(" · ");
        // Home can turn it off (Device encryption) but not on
        let value = match val { Some(false) if home => Value::Null, Some(b) => json!(b), None => Value::Null };
        let mut it = json!({ "id": format!("bl:{dl}"), "title": format!("{dl}:{lbl}"), "sub": sub, "value": value, "admin": true, "ed": if val == Some(true) { "" } else { "pro" } });
        if val == Some(true) { it["btn"] = json!({ "text": "Save recovery key" }); it["btnId"] = json!(format!("blkey:{dl}")); }
        it
    }).collect();
    let mut rows = vec![json!({ "k": "list", "items": items })];
    rows.push(json!({ "k": "note", "text": if home { format!("This PC has Windows {edname}: BitLocker can only be turned on with Windows Pro. Home PCs may have “Device encryption” instead (same protection, fewer choices).") }
        else { "Turning BitLocker on asks where to save the recovery key first. Keep it on a USB stick, printed, or in your Microsoft account — NOT only on the drive you lock. The Windows drive needs a TPM chip; other drives unlock by themselves once the Windows drive uses BitLocker.".to_string() } }));
    rows.push(json!({ "k": "note", "text": "Encrypting and decrypting run in the background and can take hours on big drives. You can keep using the PC." }));
    s.push(json!({ "title": "Drives", "rows": rows }));
    s.push(json!({ "title": "More", "rows": [{ "k": "opens", "items": [["devenc", "Device encryption"]] }] }));
}

const PF_KEY: &str = r"HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management";
/// the page file setting as (drive, initial MB, max MB); None = Windows manages it
fn pf_now(d: &Value) -> Option<(String, u64, u64)> {
    let f = strs(d.get("files"));
    let first = f.first()?;
    if first.starts_with('?') { return None; }
    let mut p = first.split_whitespace();
    let path = p.next()?;
    let a = p.next().and_then(|x| x.parse().ok()).unwrap_or(0);
    let b = p.next().and_then(|x| x.parse().ok()).unwrap_or(0);
    Some((path.chars().next()?.to_ascii_uppercase().to_string(), a, b))
}
fn pagefile_rows(d: &Value, s: &mut Vec<Value>) {
    let drives = arr(d.get("drives"));
    last_set("pfdrives", Value::Object(drives.iter().map(|x| (st(x, "d"), x["free"].clone())).collect()));
    let now = pf_now(d);
    let sys = st(d, "sys");
    let drive = now.as_ref().map(|n| n.0.clone()).unwrap_or(sys.clone());
    last_set("pfnow", json!({ "drive": drive, "a": now.as_ref().map(|n| n.1).unwrap_or(0), "b": now.as_ref().map(|n| n.2).unwrap_or(0) }));
    let desc = match &now {
        None => "Windows manages the size".to_string(),
        Some((dr, 0, 0)) => format!("{dr}: — Windows manages the size"),
        Some((dr, a, b)) if a == b => format!("{dr}: — fixed {}", gb(*a as f64 * 1048576.0)),
        Some((dr, a, b)) => format!("{dr}: — {} to {}", gb(*a as f64 * 1048576.0), gb(*b as f64 * 1048576.0)),
    };
    let use_ = arr(d.get("use"));
    let alloc: f64 = use_.iter().map(|u| num(u.get("mb"))).sum();
    let used: f64 = use_.iter().map(|u| num(u.get("used"))).sum();
    let size = match &now { None | Some((_, 0, 0)) => "auto".to_string(), Some((_, a, b)) if a == b && [10240, 51200, 102400].contains(a) => a.to_string(), _ => "custom".into() };
    s.push(json!({ "title": "Page file", "rows": [
        { "k": "infos", "items": [["Setting", desc], ["Size now", gb(alloc * 1048576.0)], ["In use", gb(used * 1048576.0)], ["Memory (RAM)", gb(num(d.get("ram")))]] },
        { "k": "note", "text": "The page file is disk space Windows uses as extra memory when RAM runs full. Too small can crash big games and programs; Windows managing it is the safe choice." },
        { "k": "select", "id": "pfsize", "label": "Size", "admin": true, "restart": true, "value": size, "options": [["auto", "Windows manages it (recommended)"], ["10240", "10 GB"], ["51200", "50 GB"], ["102400", "100 GB"], ["custom", "Custom (below)"]] },
        { "k": "select", "id": "pfdrive", "label": "Drive", "desc": "A fast SSD is best.", "admin": true, "restart": true, "value": drive,
          "options": drives.iter().map(|x| json!([st(x, "d"), format!("{}:{} — {} free", st(x, "d"), if st(x, "label").is_empty() { String::new() } else { format!(" {}", st(x, "label")) }, gb(num(x.get("free"))))])).collect::<Vec<_>>() },
        { "k": "form", "id": "pfcustom", "label": "Custom size", "desc": "In GB. Same number twice = a fixed size.", "admin": true, "restart": true, "button": "Set",
          "fields": [{ "name": "min", "kind": "number", "label": "From (GB)", "placeholder": "16", "max": 5 }, { "name": "max", "kind": "number", "label": "Up to (GB)", "placeholder": "32", "max": 5 }] }
    ] }));
}

const POPULAR: [&str; 12] = ["Microsoft-Windows-Subsystem-Linux", "VirtualMachinePlatform", "Microsoft-Hyper-V-All", "Containers-DisposableClientVM", "HypervisorPlatform", "NetFx3",
    "SMB1Protocol", "TelnetClient", "TFTP", "MediaPlayback", "Printing-PrintToPDFServices-Features", "IIS-WebServerRole"];
fn feat_pro(n: &str) -> bool {
    let l = n.to_lowercase();
    l.starts_with("microsoft-hyper-v") || l.starts_with("containers") || l.starts_with("windows-defender-applicationguard") || l == "client-devicelockdown"
}
fn feat_item(f: &Value) -> Value {
    let n = st(f, "n");
    let c = st(f, "c");
    json!({ "id": format!("feat:{n}"), "title": if c.is_empty() { n.clone() } else { c }, "sub": n, "value": f["on"].as_bool() == Some(true), "admin": true, "ed": if feat_pro(&n) { "pro" } else { "" } })
}
fn features_rows(d: &Value, s: &mut Vec<Value>) {
    let mut f = arr(d.get("features"));
    f.sort_by_key(|x| { let c = st(x, "c"); if c.is_empty() { st(x, "n") } else { c }.to_lowercase() });
    last_set("features", Value::Array(f.iter().map(|x| json!(st(x, "n"))).collect()));
    let pop: Vec<Value> = POPULAR.iter().filter_map(|p| f.iter().find(|x| st(x, "n") == *p)).map(feat_item).collect();
    if !pop.is_empty() {
        s.push(json!({ "title": "Popular", "rows": [{ "k": "list", "items": pop },
            { "k": "note", "text": "WSL + Virtual Machine Platform run Linux. Hyper-V and Windows Sandbox need Windows Pro. SMB 1.0 is old and unsafe — only for very old network drives." }] }));
    }
    let on = f.iter().filter(|x| x["on"].as_bool() == Some(true)).count();
    s.push(json!({ "title": format!("All Windows features ({on} of {} on)", f.len()), "rows": [
        { "k": "list", "find": "Search features…", "items": f.iter().map(feat_item).collect::<Vec<_>>() },
        { "k": "note", "text": "Turning features on or off can take a few minutes (some download from Windows Update). Most need a restart to finish." }
    ] }));
    s.push(json!({ "title": "More", "rows": [{ "k": "opens", "items": [["optfeat", "Optional features in Settings"]] }] }));
}

/* ---------- right-click menu ---------- */
#[derive(Clone)]
struct Cand { slug: String, name: String, exe: String, files: String, folders: String }
const WHERE: [(&str, &str, &str); 3] = [("files", r"*", "files"), ("folders", r"Directory", "folders"), ("background", r"Directory\Background", "inside a folder")];
fn slug_of(s: &str) -> String {
    let st: String = s.replace('+', "p").chars().filter(|c| c.is_ascii_alphanumeric()).take(32).collect::<String>().to_lowercase();
    if st.is_empty() { "app".into() } else { st }
}
fn candidates(d: &Value) -> Vec<Cand> {
    let win = st(d, "win");
    let local = st(d, "local");
    let pf = st(d, "pf");
    let exists = |p: &str| !p.is_empty() && std::path::Path::new(p).is_file();
    let q = |e: &str| format!("\"{e}\"");
    let mut out: Vec<Cand> = vec![];
    let cmd = format!(r"{win}\System32\cmd.exe");
    if exists(&cmd) { out.push(Cand { slug: "cmd".into(), name: "Command Prompt".into(), files: String::new(), folders: format!("{} /s /k pushd \"%V\"", q(&cmd)), exe: cmd }); }
    let psx = format!(r"{win}\System32\WindowsPowerShell\v1.0\powershell.exe");
    if exists(&psx) { out.push(Cand { slug: "powershell".into(), name: "PowerShell".into(), files: String::new(), folders: format!("{} -NoExit -Command Set-Location -LiteralPath '%V'", q(&psx)), exe: psx }); }
    let pwsh = format!(r"{pf}\PowerShell\7\pwsh.exe");
    if exists(&pwsh) { out.push(Cand { slug: "pwsh".into(), name: "PowerShell 7".into(), files: String::new(), folders: format!("{} -NoExit -WorkingDirectory \"%V\"", q(&pwsh)), exe: pwsh }); }
    let wt = format!(r"{local}\Microsoft\WindowsApps\wt.exe");
    if exists(&wt) { out.push(Cand { slug: "wt".into(), name: "Windows Terminal".into(), files: String::new(), folders: format!("{} -d \"%V\"", q(&wt)), exe: wt }); }
    for code in [format!(r"{local}\Programs\Microsoft VS Code\Code.exe"), format!(r"{pf}\Microsoft VS Code\Code.exe")] {
        if exists(&code) { out.push(Cand { slug: "code".into(), name: "VS Code".into(), files: format!("{} \"%1\"", q(&code)), folders: format!("{} \"%V\"", q(&code)), exe: code }); break; }
    }
    let np = format!(r"{win}\System32\notepad.exe");
    if exists(&np) { out.push(Cand { slug: "notepad".into(), name: "Notepad".into(), files: format!("{} \"%1\"", q(&np)), folders: String::new(), exe: np }); }
    static JUNK: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)helper|updat|server|diag|component|handler|wrapper|import|shellext|shim|trusted|host|setup|install|crash|report|service|licen|tabtip|touch keyboard|contacts|internet explorer|gethelp|package|\.dll|winget|teams|xbox|copilot|snipping").unwrap());
    for a in arr(d.get("apps")) {
        let key = st(&a, "key");
        let mut exe = st(&a, "exe");
        let name = st(&a, "name").trim_end_matches(".exe").trim_end_matches(".EXE").to_string();
        if name.is_empty() || JUNK.is_match(&name) || JUNK.is_match(&key) { continue; }
        if exe.to_lowercase().contains(r"\windowsapps\") {
            let alias = format!(r"{local}\Microsoft\WindowsApps\{key}");
            if exists(&alias) { exe = alias } else { continue }
        }
        let slug = slug_of(key.trim_end_matches(".exe").trim_end_matches(".EXE"));
        if out.iter().any(|c| c.slug == slug || c.exe.eq_ignore_ascii_case(&exe) || c.name.eq_ignore_ascii_case(&name)) { continue; }
        let name = match slug.as_str() { "mspaint" => "Paint".into(), "notepad" => "Notepad".into(), _ => name };
        out.push(Cand { slug, name, files: format!("{} \"%1\"", q(&exe)), folders: String::new(), exe });
    }
    out
}
fn ctx_rows(d: &Value, s: &mut Vec<Value>) {
    let mine = arr(d.get("mine"));
    let has = |w: &str, key: &str| mine.iter().any(|m| st(m, "where") == w && st(m, "key").eq_ignore_ascii_case(key));
    let cands = candidates(d);
    let mut items = vec![];
    let mut known = serde_json::Map::new();
    for c in &cands {
        let key = format!("TWB_{}", c.slug);
        for (w, _, wn) in WHERE {
            let cmd = if w == "files" { &c.files } else { &c.folders };
            if cmd.is_empty() { continue; }
            let title = if w == "files" { format!("Open with {}", c.name) } else { format!("Open in {}", c.name) };
            known.insert(format!("{w}:{}", c.slug), json!({ "key": key, "label": title, "cmd": cmd, "icon": format!("\"{}\",0", c.exe) }));
            items.push(json!({ "id": format!("cm:{w}:{}", c.slug), "title": title, "sub": format!("On {wn} · {}", c.exe), "value": has(w, &key) }));
        }
    }
    last_set("ctxknown", Value::Object(known));
    let own: Vec<Value> = mine.iter().filter(|m| !cands.iter().any(|c| st(m, "key").eq_ignore_ascii_case(&format!("TWB_{}", c.slug)))).map(|m| {
        let wn = WHERE.iter().find(|w| w.0 == st(m, "where")).map(|w| w.2).unwrap_or("");
        json!({ "id": format!("cmdel:{}:{}", st(m, "where"), st(m, "key")), "title": st(m, "label"), "sub": format!("On {wn} · {}", st(m, "cmd")), "btn": { "text": "Remove", "danger": true } })
    }).collect();
    last_set("ctxmine", Value::Array(mine.iter().map(|m| json!(format!("{}:{}", st(m, "where"), st(m, "key")))).collect()));
    let mut rows = vec![];
    if d["classic"].as_bool() != Some(true) {
        rows.push(json!({ "k": "note", "text": "Windows 11 shows these under “Show more options” (or Shift + right-click). Turn on Advanced → Interface → “Classic right-click menu” to see them straight away." }));
    }
    rows.push(json!({ "k": "list", "find": "Search programs…", "items": items }));
    s.push(json!({ "title": "Programs found on this PC", "rows": rows }));
    let mut rows = vec![];
    if !own.is_empty() { rows.push(json!({ "k": "list", "items": own })); }
    rows.push(json!({ "k": "form", "id": "cmcustom", "label": "Add any program", "desc": "Give it a name and choose where it shows; you pick the .exe next.", "button": "Choose program…",
        "fields": [{ "name": "label", "kind": "text", "label": "Menu text", "placeholder": "Open with My Editor", "max": 40 },
            { "name": "where", "kind": "select", "label": "Shows on", "options": [["files", "Files"], ["folders", "Folders"], ["background", "Inside a folder (empty space)"]] }] }));
    s.push(json!({ "title": "Your own entries", "rows": rows }));
}

/* =================== changing =================== */
fn reg_cmd(base: &str, key: &str, label: &str, cmd: &str, icon: &str) -> String {
    format!(r"{}$k = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Software\Classes\' + $A.base + '\shell\' + $A.key)
$k.SetValue('', $A.label); $k.SetValue('Icon', $A.icon); $k.Close()
$c = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Software\Classes\' + $A.base + '\shell\' + $A.key + '\command'); $c.SetValue('', $A.cmd); $c.Close()",
        arg(json!({ "base": base, "key": key, "label": label, "cmd": cmd, "icon": icon })))
}
fn reg_del(base: &str, key: &str) -> String {
    format!(r"{}[Microsoft.Win32.Registry]::CurrentUser.DeleteSubKeyTree('Software\Classes\' + $A.base + '\shell\' + $A.key, $false)", arg(json!({ "base": base, "key": key })))
}

/// Settings → change a value. None = not one of these sections.
pub async fn set(app: &AppHandle, cat: &str, id: &str, v: &Value) -> Option<Value> {
    if !CATS.contains(&cat) { return None; }
    Some(match set_inner(app, cat, id, v).await {
        Ok(r) => r,
        Err(e) => bad(e),
    })
}
async fn set_inner(app: &AppHandle, cat: &str, id: &str, v: &Value) -> Result<Value, String> {
    let (kind, rest) = id.split_once(':').unwrap_or((id, ""));
    Ok(match (cat, kind) {
        ("security", "act") => {
            let pref = match rest { "low" => "Low", "mod" => "Moderate", "high" => "High", "sev" => "Severe", _ => return Err("Invalid".into()) };
            let x = want_str(v, &["0", "1", "2", "3", "8", "10"])?;
            let name = match x { "1" => "Clean", "2" => "Quarantine", "3" => "Remove", "8" => "UserDefined", "10" => "Block", _ => "" };
            let sc = if name.is_empty() { format!("Remove-MpPreference -{pref}ThreatDefaultAction -ErrorAction Stop") } else { format!("Set-MpPreference -{pref}ThreatDefaultAction {name} -ErrorAction Stop") };
            run(ta(sc), "Changed").await
        }
        ("security", "pua") => {
            let x = want_str(v, &["0", "1", "2"])?;
            run(ta(format!("Set-MpPreference -PUAProtection {} -ErrorAction Stop", match x { "1" => "Enabled", "2" => "AuditMode", _ => "Disabled" })), "Changed").await
        }
        ("security", "ss") => {
            let b = want_bool(v)?;
            run(ta(format!(r"RS 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer' 'SmartScreenEnabled' String '{}'", if b { "Warn" } else { "Off" })), if b { "SmartScreen on" } else { "SmartScreen off — be careful with downloads" }).await
        }
        ("security", "ssstore") => {
            let b = want_bool(v)?;
            run(t(format!(r"RS 'HKCU:\Software\Microsoft\Windows\CurrentVersion\AppHost' 'EnableWebContentEvaluation' DWord {}", b as u8)), "Changed").await
        }
        ("security", "hvci" | "kss" | "lsa" | "vdb") => {
            let b = want_bool(v)? as u8;
            let sc = match kind {
                "hvci" => format!(r"RS 'HKLM:\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity' 'Enabled' DWord {b}"),
                "kss" => format!(r"RS 'HKLM:\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\KernelShadowStacks' 'Enabled' DWord {b}"),
                "lsa" => format!(r"RS 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' 'RunAsPPL' DWord {}; RS 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' 'RunAsPPLBoot' DWord {}", b * 2, b * 2),
                _ => format!(r"RS 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Config' 'VulnerableDriverBlocklistEnable' DWord {b}"),
            };
            run(ta(sc), "Changed — restart the PC to finish").await
        }
        ("firewall", "fw") => {
            let p = want_str(&json!(rest), &["Domain", "Private", "Public"])?.to_string();
            let b = want_bool(v)?;
            run(ta(format!("Set-NetFirewallProfile -Profile {p} -Enabled {} -ErrorAction Stop", if b { "True" } else { "False" })), if b { "Firewall on" } else { "Firewall off for these networks" }).await
        }
        ("firewall", "fwrule") => {
            let b = want_bool(v)?;
            if !last_get("fwrules").and_then(|a| a.as_array().cloned()).is_some_and(|a| a.contains(&json!(rest))) { return Err("Open Firewall again".into()); }
            run(ta(format!("{}Set-NetFirewallRule -Name $A.n -Enabled {} -ErrorAction Stop", arg(json!({ "n": rest })), if b { "True" } else { "False" })), if b { "Opening on" } else { "Opening off" }).await
        }
        ("firewall", "fwport") => {
            let f = form(v)?;
            let ports = parse_ports(&field(&f, "ports", 80))?;
            let name = field(&f, "name", 40);
            let name = if name.is_empty() { format!("Ports {}", ports_text(&ports)) } else { name };
            let proto = want_str(&f["proto"], &["TCP", "UDP", "Both"])?;
            let dir = want_str(&f["dir"], &["Inbound", "Outbound"])?;
            let prof = want_str(&f["prof"], &["Private", "Any"])?;
            let prof = if prof == "Private" { "Private,Domain" } else { "Any" };
            let protos: Vec<&str> = if proto == "Both" { vec!["TCP", "UDP"] } else { vec![proto] };
            let mut sc = arg(json!({ "name": name, "ports": ports.iter().map(|(a, b)| if a == b { a.to_string() } else { format!("{a}-{b}") }).collect::<Vec<_>>() }));
            for p in &protos {
                let show = if protos.len() > 1 { format!(" ({p})") } else { String::new() };
                sc.push_str(&format!("New-NetFirewallRule -Name 'TWB-{}' -DisplayName ($A.name + '{show}') -Group 'The Windows Book' -Direction {dir} -Action Allow -Protocol {p} -LocalPort @($A.ports) -Profile {prof} -ErrorAction Stop | Out-Null\n", rid()));
            }
            run(ta(sc), &format!("Opened {} {}", proto.replace("Both", "TCP + UDP"), ports_text(&ports))).await
        }
        ("firewall", "fwapp") => {
            let f = form(v)?;
            let prof = if want_str(&f["prof"], &["Private", "Any"])? == "Private" { "Private,Domain" } else { "Any" };
            let Some(exe) = pick_exe(app, "Choose the program to allow through the firewall").await else { return Ok(json!({ "ok": false, "cancelled": true })) };
            let name = std::path::Path::new(&exe).file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
            let sc = format!("{}$n = $A.name; try {{ $d = (Get-Item -LiteralPath $A.exe).VersionInfo.FileDescription; if ($d) {{ $n = $d }} }} catch {{}}\nNew-NetFirewallRule -Name 'TWB-{}' -DisplayName $n -Group 'The Windows Book' -Direction Inbound -Action Allow -Program $A.exe -Profile {prof} -ErrorAction Stop | Out-Null",
                arg(json!({ "exe": exe, "name": name })), rid());
            run(ta(sc), &format!("{name} can now be reached from the network")).await
        }
        ("bitlocker", "bl") => {
            let b = want_bool(v)?;
            if !drive_ok(rest) { return Err("Invalid".into()); }
            if b { bitlocker_on(app, rest).await? } else {
                let sc = format!("{}try {{ Disable-BitLocker -MountPoint ($A.d + ':') -ErrorAction Stop | Out-Null }} catch {{ if ($_.Exception.Message -match 'auto|unlock') {{ throw 'Turn BitLocker off on the other drives first — they unlock with keys kept on this drive.' }} else {{ throw }} }}", arg(json!({ "d": rest })));
                run(ta(sc), "Turning off — the drive is being decrypted in the background").await
            }
        }
        ("pagefile", "pfsize" | "pfdrive" | "pfcustom") => {
            let now = last_get("pfnow").ok_or("Open Virtual memory again")?;
            let free: serde_json::Map<String, Value> = last_get("pfdrives").and_then(|v| v.as_object().cloned()).unwrap_or_default();
            let drive = st(&now, "drive");
            match kind {
                "pfsize" => match want_str(v, &["auto", "10240", "51200", "102400", "custom"])? {
                    "custom" => ok("Type the sizes under Custom size and press Set"),
                    "auto" => pf_apply(None, &free).await?,
                    x => { let n: u64 = x.parse().unwrap_or(0); pf_apply(Some((&drive, n, n)), &free).await? }
                },
                "pfdrive" => {
                    let to = v.as_str().filter(|d| free.contains_key(*d)).ok_or("Invalid")?.to_string();
                    let (a, b) = (now["a"].as_u64().unwrap_or(0), now["b"].as_u64().unwrap_or(0));
                    pf_apply(Some((&to, a, b)), &free).await?
                }
                _ => {
                    let f = form(v)?;
                    let g = |k: &str| field(&f, k, 5).parse::<u64>().ok().filter(|n| (1..=1024).contains(n));
                    let (Some(lo), Some(hi)) = (g("min"), g("max")) else { return Err("Sizes are whole GB from 1 to 1024".into()) };
                    if hi < lo { return Err("“Up to” must be at least “From”".into()); }
                    pf_apply(Some((&drive, lo * 1024, hi * 1024)), &free).await?
                }
            }
        }
        ("features", "feat") => {
            let b = want_bool(v)?;
            if !last_get("features").and_then(|a| a.as_array().cloned()).is_some_and(|a| a.contains(&json!(rest))) { return Err("Open Windows features again".into()); }
            let sc = format!("{}$ErrorActionPreference = 'Stop'\n$r = {} -Online -FeatureName $A.n {} -NoRestart -WarningAction SilentlyContinue\n@{{ ok = $true; restart = [bool]$r.RestartNeeded }} {OUT}",
                arg(json!({ "n": rest })), if b { "Enable-WindowsOptionalFeature" } else { "Disable-WindowsOptionalFeature" }, if b { "-All" } else { "" });
            let script = format!("{}try {{ {sc} }} catch {{ @{{ ok = $false; msg = $_.Exception.Message }} {OUT} }}", crate::winset::PRE_PS);
            match ps::run_ps(&script, true).await {
                Err(e) => bad(e),
                Ok(d) if d["ok"].as_bool() != Some(true) => bad(ps::explain(&st(&d, "msg"))),
                Ok(d) => ok(&format!("Turned {}{}", if b { "on" } else { "off" }, if d["restart"].as_bool() == Some(true) { " — restart the PC to finish" } else { "" })),
            }
        }
        ("ctxmenu", "cm") => {
            let b = want_bool(v)?;
            let k = last_get("ctxknown").and_then(|m| m.get(rest).cloned()).ok_or("Open Right-click menu again")?;
            let (w, _) = rest.split_once(':').ok_or("Invalid")?;
            let base = WHERE.iter().find(|x| x.0 == w).map(|x| x.1).ok_or("Invalid")?;
            let sc = if b { reg_cmd(base, &st(&k, "key"), &st(&k, "label"), &st(&k, "cmd"), &st(&k, "icon")) } else { reg_del(base, &st(&k, "key")) };
            run(t(sc), if b { "Added to the right-click menu" } else { "Removed" }).await
        }
        ("ctxmenu", "cmcustom") => {
            let f = form(v)?;
            let label = field(&f, "label", 40);
            let w = want_str(&f["where"], &["files", "folders", "background"])?;
            let Some(exe) = pick_exe(app, "Choose the program for the right-click menu").await else { return Ok(json!({ "ok": false, "cancelled": true })) };
            let stem = std::path::Path::new(&exe).file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
            let label = if label.is_empty() { format!("Open with {stem}") } else { label };
            let base = WHERE.iter().find(|x| x.0 == w).map(|x| x.1).unwrap_or("*");
            let arg1 = if w == "files" { "%1" } else { "%V" };
            run(t(reg_cmd(base, &format!("TWB_c{}", rid()), &label, &format!("\"{exe}\" \"{arg1}\""), &format!("\"{exe}\",0"))), "Added to the right-click menu").await
        }
        _ => return Err("Unknown setting".into()),
    })
}

/// None = Windows manages it on all drives; Some((drive, from MB, to MB)), 0/0 = Windows picks the size on that drive
async fn pf_apply(set: Option<(&str, u64, u64)>, free: &serde_json::Map<String, Value>) -> Result<Value, String> {
    let line = match set {
        None => r"?:\pagefile.sys".to_string(),
        Some((drive, a, b)) => {
            if !drive_ok(drive) { return Err("Invalid".into()); }
            let f = free.get(drive).and_then(Value::as_f64).unwrap_or(0.0);
            if b > 0 && (b as f64) * 1048576.0 > f - 2.0 * 1073741824.0 { return Err(format!("{drive}: has only {} free — choose a smaller size or another drive", gb(f))); }
            format!(r"{drive}:\pagefile.sys {a} {b}")
        }
    };
    let sc = format!("{}$cs = Get-CimInstance Win32_ComputerSystem; $auto = $A.auto\nif ([bool]$cs.AutomaticManagedPagefile -ne $auto) {{ Set-CimInstance -InputObject $cs -Property @{{ AutomaticManagedPagefile = $auto }} -ErrorAction Stop }}\nRS '{PF_KEY}' 'PagingFiles' MultiString @($A.line)",
        arg(json!({ "auto": set.is_none(), "line": line })));
    Ok(run(ta(sc), "Saved — restart the PC to use the new page file").await)
}

async fn bitlocker_on(app: &AppHandle, d: &str) -> Result<Value, String> {
    let (ed, name) = edition();
    if ed == "home" { return Err(format!("BitLocker needs Windows Pro — this PC has Windows {name}")); }
    let sys = std::env::var("SystemDrive").unwrap_or("C:".into()).trim_end_matches(':').to_uppercase();
    let os = d == sys;
    let pc = std::env::var("COMPUTERNAME").unwrap_or_default();
    let mut dlg = app.dialog().file().set_title(&format!("Save the BitLocker recovery key for {d}: (keep it off this drive)")).set_file_name(&format!("BitLocker recovery key {d} - {pc}.txt")).add_filter("Text", &["txt"]);
    if let Some(p) = dirs::document_dir() { dlg = dlg.set_directory(p); }
    let Some(file) = tauri::async_runtime::spawn_blocking(move || dlg.blocking_save_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) else {
        return Ok(json!({ "ok": false, "cancelled": true }));
    };
    let sc = format!(r#"{}$ErrorActionPreference = 'Stop'
$m = $A.d + ':'
function Keys {{ @((Get-BitLockerVolume -MountPoint $m).KeyProtector | Where-Object {{ [string]$_.KeyProtectorType -eq 'RecoveryPassword' }}) }}
function Save {{
  $t = @('The Windows Book - BitLocker recovery key', ('Drive: ' + $m + '   PC: ' + $env:COMPUTERNAME + '   Saved: ' + (Get-Date -Format 'yyyy-MM-dd HH:mm')), '',
    'Keep this somewhere safe and NOT only on this drive (USB stick, printed, or your Microsoft account).', 'Windows asks for it if it cannot unlock the drive by itself.', '')
  foreach ($k in Keys) {{ $t += ('Key ID:        ' + $k.KeyProtectorId); $t += ('Recovery key:  ' + $k.RecoveryPassword); $t += '' }}
  Set-Content -LiteralPath $A.file -Value $t -Encoding UTF8
  return ((Keys | Select-Object -Last 1).RecoveryPassword)
}}
if ($A.os) {{
  $tpm = Get-Tpm
  if (-not $tpm.TpmPresent -or -not $tpm.TpmReady) {{ throw 'This PC has no ready TPM security chip, so the Windows drive could not unlock by itself. Turn on TPM (called fTPM, PTT or Security Device) in the BIOS first.' }}
  if (@(Keys).Count -eq 0) {{ Add-BitLockerKeyProtector -MountPoint $m -RecoveryPasswordProtector | Out-Null }}
  $key = Save
  Enable-BitLocker -MountPoint $m -TpmProtector -UsedSpaceOnly -SkipHardwareTest -EncryptionMethod XtsAes128 | Out-Null
}} else {{
  $c = Get-BitLockerVolume -MountPoint $env:SystemDrive
  if ([string]$c.VolumeStatus -eq 'FullyDecrypted') {{ throw ('Turn BitLocker on for the Windows drive (' + $env:SystemDrive + ') first: other drives use it to unlock by themselves.') }}
  Enable-BitLocker -MountPoint $m -RecoveryPasswordProtector -UsedSpaceOnly -EncryptionMethod XtsAes128 | Out-Null
  $key = Save
  Enable-BitLockerAutoUnlock -MountPoint $m | Out-Null
}}
@{{ ok = $true; key = $key }} {OUT}"#, arg(json!({ "d": d, "os": os, "file": file.display().to_string() })));
    let script = format!("{}try {{ {sc} }} catch {{ @{{ ok = $false; msg = $_.Exception.Message }} {OUT} }}", crate::winset::PRE_PS);
    Ok(match ps::run_ps(&script, true).await {
        Err(e) => bad(e),
        Ok(r) if r["ok"].as_bool() != Some(true) => bad(ps::explain(&st(&r, "msg"))),
        Ok(r) => ok(&format!("Encrypting {d}: in the background. Recovery key {} — saved to {}", st(&r, "key"), file.display())),
    })
}

/// Settings → button. None = not one of these sections.
pub async fn act(app: &AppHandle, cat: &str, id: &str) -> Option<Value> {
    if !CATS.contains(&cat) { return None; }
    let (kind, rest) = id.split_once(':').unwrap_or((id, ""));
    Some(match (cat, kind) {
        ("security", "quickscan") => {
            let _ = tauri_plugin_opener::OpenerExt::opener(app).open_url("windowsdefender://threat/", None::<&str>);
            let r = run(t("Start-MpScan -ScanType QuickScan -AsJob | Out-Null".into()), "Quick scan started — progress shows in Windows Security").await;
            if r["ok"].as_bool() == Some(true) { r } else { run(ta("Start-MpScan -ScanType QuickScan -AsJob | Out-Null; Start-Sleep -Seconds 2".into()), "Quick scan started — progress shows in Windows Security").await }
        }
        ("security", "allon" | "alloff") => {
            let on = kind == "allon";
            let v = if on { "$false" } else { "$true" };
            let script = format!(r#"{}$r = @{{ ok = $true }}
try {{ Set-MpPreference -DisableRealtimeMonitoring {v} -DisableBehaviorMonitoring {v} -DisableIOAVProtection {v} -DisableScriptScanning {v} -MAPSReporting {maps} -SubmitSamplesConsent {sub} -ErrorAction Stop }} catch {{ $r.mp = $_.Exception.Message }}
try {{ Set-NetFirewallProfile -Profile Domain,Private,Public -Enabled {fw} -ErrorAction Stop }} catch {{ $r.fwErr = $_.Exception.Message }}
try {{ RS 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer' 'SmartScreenEnabled' String '{ss}' }} catch {{ $r.ssErr = $_.Exception.Message }}
Start-Sleep -Milliseconds 800
try {{ $st = Get-MpComputerStatus -ErrorAction Stop; $r.rt = [bool]$st.RealTimeProtectionEnabled; $r.tamper = [bool]$st.IsTamperProtected }} catch {{ $r.rt = $null }}
try {{ $r.fw = @(Get-NetFirewallProfile -ErrorAction Stop | Where-Object {{ $_.Enabled }}).Count }} catch {{ $r.fw = -1 }}
$r {OUT}"#, crate::winset::PRE_PS, maps = if on { 2 } else { 0 }, sub = if on { 1 } else { 2 }, fw = if on { "True" } else { "False" }, ss = if on { "Warn" } else { "Off" });
            match ps::run_ps(&script, true).await {
                Err(e) => bad(&e),
                Ok(r) => {
                    let rt = r["rt"].as_bool();
                    let fw = r["fw"].as_i64().unwrap_or(-1);
                    let tamper = r["tamper"].as_bool() == Some(true);
                    if on {
                        if rt == Some(false) { bad("Firewall and SmartScreen are on, but Windows kept virus protection off — another antivirus may be in charge") }
                        else if fw != 3 { bad("Virus protection is on, but the firewall could not be turned on everywhere") }
                        else { ok("All protection is on") }
                    } else if rt == Some(true) {
                        if tamper { let _ = tauri_plugin_opener::OpenerExt::opener(app).open_url("windowsdefender://threatsettings/", None::<&str>); }
                        bad(if tamper { "Firewall and SmartScreen are off, but Tamper protection kept virus protection on. Windows Security is open: switch Tamper protection off, then press All off again." } else { "Firewall and SmartScreen are off, but Windows kept virus protection on" })
                    } else if fw != 0 { bad("Virus protection is off, but the firewall could not be turned off everywhere") }
                    else { ok("All protection is off — press All on when you’re done") }
                }
            }
        }
        ("security", "removeall") => run(ta("Remove-MpThreat -ErrorAction Stop".into()), "Done").await,
        ("security", "threat") => {
            let Some(x) = last_get("threats").and_then(|m| m.get(rest).cloned()).filter(|_| rest.chars().all(|c| c.is_ascii_digit())) else { return Some(bad("Open Windows Security again")) };
            if x["allowed"].as_bool() == Some(true) {
                run(ta(format!("Remove-MpPreference -ThreatIDDefaultAction_Ids {rest} -ErrorAction Stop")), "Defender treats it as a threat again").await
            } else {
                let restore = if x["q"].as_bool() == Some(true) { "\n& \"$env:ProgramFiles\\Windows Defender\\MpCmdRun.exe\" -Restore -Name $A.n | Out-Null" } else { "" };
                run(ta(format!("{}Add-MpPreference -ThreatIDDefaultAction_Ids {rest} -ThreatIDDefaultAction_Actions Allow -ErrorAction Stop{restore}", arg(json!({ "n": st(&x, "name") })))),
                    if restore.is_empty() { "Allowed — Defender won’t touch it again" } else { "Allowed and put back from quarantine" }).await
            }
        }
        ("firewall", "fwallon") => run(ta("Set-NetFirewallProfile -Profile Domain,Private,Public -Enabled True -ErrorAction Stop".into()), "Firewall on everywhere").await,
        ("firewall", "fwalloff") => run(ta("Set-NetFirewallProfile -Profile Domain,Private,Public -Enabled False -ErrorAction Stop".into()), "Firewall off everywhere — turn it back on when you’re done").await,
        ("firewall", "fwrule") => {
            if !last_get("fwrules").and_then(|a| a.as_array().cloned()).is_some_and(|a| a.contains(&json!(rest))) { return Some(bad("Open Firewall again")); }
            run(ta(format!("{}Remove-NetFirewallRule -Name $A.n -ErrorAction Stop", arg(json!({ "n": rest })))), "Removed").await
        }
        ("bitlocker", "blkey") => {
            if !drive_ok(rest) || !last_get("bldrives").and_then(|a| a.as_array().cloned()).is_some_and(|a| a.contains(&json!(rest))) { return Some(bad("Open BitLocker again")); }
            let pc = std::env::var("COMPUTERNAME").unwrap_or_default();
            let mut dlg = app.dialog().file().set_title(&format!("Save the BitLocker recovery key for {rest}:")).set_file_name(&format!("BitLocker recovery key {rest} - {pc}.txt")).add_filter("Text", &["txt"]);
            if let Some(p) = dirs::document_dir() { dlg = dlg.set_directory(p); }
            let Some(file) = tauri::async_runtime::spawn_blocking(move || dlg.blocking_save_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) else {
                return Some(json!({ "ok": false, "cancelled": true }));
            };
            let sc = format!(r"{}$m = $A.d + ':'
$ks = @((Get-BitLockerVolume -MountPoint $m -ErrorAction Stop).KeyProtector | Where-Object {{ [string]$_.KeyProtectorType -eq 'RecoveryPassword' }})
if ($ks.Count -eq 0) {{ throw 'This drive has no recovery key (it may use Device encryption backed up to your Microsoft account: account.microsoft.com/devices/recoverykey).' }}
$t = @('The Windows Book - BitLocker recovery key', ('Drive: ' + $m + '   PC: ' + $env:COMPUTERNAME + '   Saved: ' + (Get-Date -Format 'yyyy-MM-dd HH:mm')), '')
foreach ($k in $ks) {{ $t += ('Key ID:        ' + $k.KeyProtectorId); $t += ('Recovery key:  ' + $k.RecoveryPassword); $t += '' }}
Set-Content -LiteralPath $A.file -Value $t -Encoding UTF8 -ErrorAction Stop", arg(json!({ "d": rest, "file": file.display().to_string() })));
            run(ta(sc), &format!("Saved to {}", file.display())).await
        }
        ("ctxmenu", "cmdel") => {
            let mine = last_get("ctxmine").and_then(|a| a.as_array().cloned()).unwrap_or_default();
            let Some((w, key)) = rest.split_once(':').filter(|_| mine.contains(&json!(rest))) else { return Some(bad("Open Right-click menu again")) };
            static KEY: Lazy<Regex> = Lazy::new(|| Regex::new(r"^TWB_[A-Za-z0-9]{1,40}$").unwrap());
            let Some(base) = WHERE.iter().find(|x| x.0 == w).map(|x| x.1).filter(|_| KEY.is_match(key)) else { return Some(bad("Invalid")) };
            run(t(reg_del(base, key)), "Removed").await
        }
        _ => bad("Unknown action"),
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn editions() {
        assert_eq!(edition_of("Core").0, "home");
        assert_eq!(edition_of("CoreSingleLanguage").0, "home");
        assert_eq!(edition_of("Professional"), ("pro", "Pro".to_string()));
        assert_eq!(edition_of("Enterprise").1, "Enterprise");
        assert_eq!(edition_of("").0, "unknown");
    }
    #[test]
    fn ports() {
        assert_eq!(parse_ports("25565").unwrap(), vec![(25565, 25565)]);
        assert_eq!(parse_ports(" 27015-27030 , 80").unwrap(), vec![(27015, 27030), (80, 80)]);
        assert!(parse_ports("0").is_err() && parse_ports("70000").is_err() && parse_ports("30-20").is_err() && parse_ports("80;rm").is_err() && parse_ports("").is_err());
        assert_eq!(ports_text(&[(1, 1), (5, 9)]), "1,5-9");
    }
    #[test]
    fn page_file_reading() {
        assert_eq!(pf_now(&json!({ "files": ["?:\\pagefile.sys"] })), None);
        assert_eq!(pf_now(&json!({ "files": "D:\\pagefile.sys 10240 10240" })), Some(("D".into(), 10240, 10240)));
        assert_eq!(pf_now(&json!({ "files": ["c:\\pagefile.sys 0 0"] })), Some(("C".into(), 0, 0)));
    }
    #[test]
    fn threat_rows() {
        let d = json!({ "threats": [{ "id": "2147593794", "name": "HackTool:Win32/Keygen", "sev": 4, "cat": 34, "active": false, "st": 3, "when": "2026-12-09 21:01", "res": "file:_G:\\x\\kg.exe" }], "allowed": [], "pref": { "low": 0, "mod": 2, "high": 0, "sev": 99 } });
        let mut s = vec![];
        security_rows(&d, &mut s);
        let txt = serde_json::to_string(&s).unwrap();
        assert!(txt.contains("High · Hacking tool · in quarantine · 2026-12-09 21:01 · G:\\\\x\\\\kg.exe"), "{txt}");
        assert!(txt.contains("Restore & allow"));
        assert!(last_get("threats").unwrap().get("2147593794").is_some());
    }
    #[test]
    fn right_click_candidates() {
        let win = std::env::var("SystemRoot").unwrap();
        let d = json!({ "win": win, "local": std::env::var("LOCALAPPDATA").unwrap(), "pf": "C:\\Program Files", "mine": [{ "where": "files", "key": "TWB_notepad", "label": "x", "cmd": "y" }, { "where": "background", "key": "TWB_cabc", "label": "Mine", "cmd": "z" }],
            "apps": [{ "key": "helper.exe", "name": "Some Helper", "exe": "C:\\Windows\\System32\\notepad.exe" }, { "key": "regedit.exe", "name": "Registry Editor", "exe": format!("{win}\\regedit.exe") }] });
        let c = candidates(&d);
        assert!(c.iter().any(|x| x.slug == "cmd" && x.folders.contains("pushd \"%V\"")));
        assert!(c.iter().any(|x| x.slug == "regedit"));
        assert!(!c.iter().any(|x| x.name.contains("Helper")));
        let mut s = vec![];
        ctx_rows(&d, &mut s);
        let txt = serde_json::to_string(&s).unwrap();
        assert!(txt.contains("\"id\":\"cm:files:notepad\"") && txt.contains("cmdel:background:TWB_cabc"), "{txt}");
        assert!(last_get("ctxknown").unwrap().get("folders:cmd").is_some());
    }
}
