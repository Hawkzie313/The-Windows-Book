//! Keybinds chapter → games and apps: the user picks a game's folder, the book finds its keybind files
//! and lists every key the game uses, what it does, and (on the page) what is free and what clashes
//! with Windows / other apps / the book.
//!
//! Only READS files. It never changes a game's files and never touches a running game.
//!
//! Formats: Star Citizen (actionmaps.xml + the defaults inside Data.p4k), Unreal Engine 4/5 (Input.ini),
//! Unreal Engine 3 (*Input.ini), Source / Source 2 (config.cfg, CS2's .vcfg), Minecraft (options.txt),
//! World of Warcraft (bindings-cache.wtf), Elite Dangerous (.binds). Anything else: the files that look
//! like keybinds are listed, and the page says plainly that the book can't read them.

use crate::keybinds::{fmt, key_name, vk_of, MOD_ALT, MOD_CTRL, MOD_SHIFT, MOD_WIN};
use crate::util;
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

/* ---------- one binding ---------- */
#[derive(Clone, Debug)]
struct B {
    action: String,      // the game's own name for it
    label: String,       // readable
    group: String,
    dev: &'static str,   // kb | mouse | pad | joy
    keys: String,        // shown, e.g. "Ctrl+Alt+K", "Mouse 4", "Joystick · Button 5"
    combo: Option<String>, // keyboard combination in the book's spelling (for clashes / the keyboard view)
    changed: bool,       // the user changed it from the game's default
}
impl B {
    fn json(&self) -> Value {
        json!({ "action": self.action, "label": self.label, "group": self.group, "dev": self.dev, "keys": self.keys, "combo": self.combo, "changed": self.changed })
    }
}
struct Set { name: String, note: String, binds: Vec<B> }

/// a keyboard binding: modifiers + our key name (if the book knows the key, it can compare it with Windows' keys)
fn kb(mods: u32, key: &str) -> (&'static str, String, Option<String>) {
    let k = fmt(mods, key);
    let known = vk_of(key).is_some();
    ("kb", k.clone(), known.then_some(k))
}
fn mouse(mods: u32, label: &str) -> (&'static str, String, Option<String>) { ("mouse", fmt(mods, label), None) }

/// "MoveForward" / "move_forward" / "v_strafe_up" / "+forward" → "Move forward"
fn pretty(s: &str) -> String {
    let s = s.trim_start_matches(['+', '-', '@']);
    let mut out = String::new();
    let mut prev: Option<char> = None;
    for c in s.chars() {
        if c == '_' || c == '.' || c == '-' { out.push(' '); prev = Some(' '); continue; }
        if let Some(p) = prev {
            let boundary = (c.is_uppercase() && p.is_lowercase()) || (c.is_ascii_digit() && p.is_alphabetic()) || (c.is_alphabetic() && p.is_ascii_digit());
            if boundary { out.push(' '); }
        }
        out.push(c);
        prev = Some(c);
    }
    let t = out.split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase();
    let mut ch = t.chars();
    match ch.next() { Some(f) => f.to_uppercase().collect::<String>() + ch.as_str(), None => String::new() }
}

/* =====================================================================================
   A tiny XML tree (from plain XML or from CryEngine's binary XML)
   ===================================================================================== */
#[derive(Debug, Default, Clone)]
struct Node { tag: String, attrs: Vec<(String, String)>, kids: Vec<Node> }
impl Node {
    fn a(&self, k: &str) -> Option<&str> { self.attrs.iter().find(|(n, _)| n.eq_ignore_ascii_case(k)).map(|(_, v)| v.as_str()) }
    fn each<'a>(&'a self, tag: &str, out: &mut Vec<&'a Node>) {
        if self.tag.eq_ignore_ascii_case(tag) { out.push(self); }
        for k in &self.kids { k.each(tag, out); }
    }
    fn all<'a>(&'a self, tag: &str) -> Vec<&'a Node> { let mut v = vec![]; self.each(tag, &mut v); v }
}
fn from_xml(text: &str) -> Result<Node, String> {
    let t = text.trim_start_matches('\u{feff}');
    let opt = roxmltree::ParsingOptions { allow_dtd: true, ..Default::default() };
    let doc = roxmltree::Document::parse_with_options(t, opt).map_err(|e| format!("XML: {e}"))?;
    fn conv(n: roxmltree::Node) -> Node {
        Node {
            tag: n.tag_name().name().to_string(),
            attrs: n.attributes().map(|a| (a.name().to_string(), a.value().to_string())).collect(),
            kids: n.children().filter(|c| c.is_element()).map(conv).collect(),
        }
    }
    Ok(conv(doc.root_element()))
}
/// CryEngine binary XML ("CryXmlB\0"): header of 9 u32, then nodes (28 bytes), child indices (i32),
/// attributes (2 × u32) and the string table, back to back, little-endian.
fn from_cryxml(b: &[u8]) -> Result<Node, String> {
    if b.len() < 44 || &b[..8] != b"CryXmlB\0" { return Err("not CryXmlB".into()); }
    let u = |o: usize| -> Result<u32, String> { b.get(o..o + 4).map(|x| u32::from_le_bytes([x[0], x[1], x[2], x[3]])).ok_or_else(|| "CryXmlB is cut short".to_string()) };
    let h: Vec<u32> = (0..9).map(|i| u(8 + i * 4)).collect::<Result<_, _>>()?;
    let (node_pos, node_n, attr_pos, attr_n, child_pos, child_n, str_pos, str_len) =
        (h[1] as usize, h[2] as usize, h[3] as usize, h[4] as usize, h[5] as usize, h[6] as usize, h[7] as usize, h[8] as usize);
    if node_n == 0 || node_n > 5_000_000 || attr_n > 50_000_000 || child_n > 5_000_000 { return Err("CryXmlB looks damaged".into()); }
    // the positions in the header should match back-to-back tables; trust them when they fit
    let fits = |p: usize, n: usize| p >= 44 && p.checked_add(n).is_some_and(|e| e <= b.len());
    let (np, cp, ap, sp) = if fits(node_pos, node_n * 28) && fits(child_pos, child_n * 4) && fits(attr_pos, attr_n * 8) && fits(str_pos, str_len) {
        (node_pos, child_pos, attr_pos, str_pos)
    } else {
        let np = 44; let cp = np + node_n * 28; let ap = cp + child_n * 4; (np, cp, ap, ap + attr_n * 8)
    };
    if sp + str_len > b.len() { return Err("CryXmlB is cut short".into()); }
    let strs = &b[sp..sp + str_len];
    let s = |o: u32| -> String {
        let o = o as usize; if o >= strs.len() { return String::new(); }
        let e = strs[o..].iter().position(|c| *c == 0).map(|p| o + p).unwrap_or(strs.len());
        String::from_utf8_lossy(&strs[o..e]).to_string()
    };
    struct Raw { tag: u32, ac: u16, cc: u16, fa: i32, fc: i32 }
    let i32at = |o: usize| u(o).map(|x| x as i32);
    let mut raw = Vec::with_capacity(node_n);
    for i in 0..node_n {
        let o = np + i * 28;
        let ac_cc = u(o + 8)?;
        raw.push(Raw { tag: u(o)?, ac: (ac_cc & 0xFFFF) as u16, cc: (ac_cc >> 16) as u16, fa: i32at(o + 16)?, fc: i32at(o + 20)? });
    }
    let child = |i: usize| -> Option<usize> { i32at(cp + i * 4).ok().filter(|x| *x >= 0 && (*x as usize) < node_n).map(|x| x as usize) };
    fn build(i: usize, raw: &[Raw], depth: u32, child: &dyn Fn(usize) -> Option<usize>, attr: &dyn Fn(usize) -> (String, String), s: &dyn Fn(u32) -> String) -> Node {
        let r = &raw[i];
        let attrs = (0..r.ac as usize).filter_map(|k| (r.fa >= 0).then(|| attr(r.fa as usize + k))).collect();
        let kids = if depth > 64 || r.fc < 0 { vec![] } else {
            (0..r.cc as usize).filter_map(|k| child(r.fc as usize + k)).filter(|c| *c != i).map(|c| build(c, raw, depth + 1, child, attr, s)).collect()
        };
        Node { tag: s(r.tag), attrs, kids }
    }
    let attr = |k: usize| -> (String, String) {
        if k >= attr_n { return (String::new(), String::new()); }
        let o = ap + k * 8;
        (u(o).map(s).unwrap_or_default(), u(o + 4).map(s).unwrap_or_default())
    };
    Ok(build(0, &raw, 0, &child, &attr, &s))
}
fn any_xml(b: &[u8]) -> Result<Node, String> {
    if b.starts_with(b"CryXmlB\0") { from_cryxml(b) } else { from_xml(&String::from_utf8_lossy(b)) }
}

/* =====================================================================================
   Star Citizen's Data.p4k: a ZIP64 archive; some entries AES-128-CBC encrypted, most zstd-compressed.
   Only the central directory and the two wanted files are read — never the whole archive.
   ===================================================================================== */
const P4K_KEY: [u8; 16] = [0x5E, 0x7A, 0x20, 0x02, 0x30, 0x2E, 0xEB, 0x1A, 0x3B, 0xB6, 0x17, 0xC3, 0x0F, 0xDE, 0x1E, 0x47];

fn le16(b: &[u8], o: usize) -> u64 { u16::from_le_bytes([b[o], b[o + 1]]) as u64 }
fn le32(b: &[u8], o: usize) -> u64 { u32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]) as u64 }
fn le64(b: &[u8], o: usize) -> u64 { u64::from_le_bytes(b[o..o + 8].try_into().unwrap()) }

/// wanted paths use "/" and are compared without case
pub(crate) fn zip_extract(path: &Path, wanted: &[&str]) -> Result<HashMap<String, Vec<u8>>, String> {
    let mut f = std::fs::File::open(path).map_err(|e| format!("Can't open {}: {e}", path.display()))?;
    let len = f.metadata().map_err(|e| e.to_string())?.len();
    // end of central directory
    let tail_n = len.min(65_557 + 20) as usize;
    let mut tail = vec![0u8; tail_n];
    f.seek(SeekFrom::Start(len - tail_n as u64)).map_err(|e| e.to_string())?;
    f.read_exact(&mut tail).map_err(|e| e.to_string())?;
    let e = (0..=tail_n.saturating_sub(22)).rev().find(|&i| tail[i..i + 4] == [0x50, 0x4B, 0x05, 0x06]).ok_or("Not a zip archive")?;
    let (mut cd_off, mut cd_size, mut count) = (le32(&tail, e + 16), le32(&tail, e + 12), le16(&tail, e + 10));
    if cd_off == 0xFFFF_FFFF || cd_size == 0xFFFF_FFFF || count == 0xFFFF {
        // ZIP64: the locator sits right before the end record
        let loc = e.checked_sub(20).filter(|l| tail[*l..*l + 4] == [0x50, 0x4B, 0x06, 0x07]).ok_or("ZIP64 locator missing")?;
        let mut off64 = le64(&tail, loc + 8);
        let mut rec = [0u8; 56];
        let ok = |f: &mut std::fs::File, o: u64, rec: &mut [u8; 56]| -> bool {
            f.seek(SeekFrom::Start(o)).is_ok() && f.read_exact(rec).is_ok() && rec[..4] == [0x50, 0x4B, 0x06, 0x06]
        };
        if !ok(&mut f, off64, &mut rec) {
            // a stale offset: look backwards from the locator for the record's signature
            let base = (len - tail_n as u64) + loc as u64;
            let from = base.saturating_sub(1 << 20);
            let mut chunk = vec![0u8; (base - from) as usize];
            f.seek(SeekFrom::Start(from)).map_err(|e| e.to_string())?;
            f.read_exact(&mut chunk).map_err(|e| e.to_string())?;
            let i = chunk.windows(4).rposition(|w| w == [0x50, 0x4B, 0x06, 0x06]).ok_or("ZIP64 end record missing")?;
            off64 = from + i as u64;
            if !ok(&mut f, off64, &mut rec) { return Err("ZIP64 end record missing".into()); }
        }
        count = le64(&rec, 32); cd_size = le64(&rec, 40); cd_off = le64(&rec, 48);
    }
    if cd_off + cd_size > len || count > 20_000_000 { return Err("The archive's index looks damaged".into()); }
    let want: Vec<String> = wanted.iter().map(|w| w.to_lowercase().replace('\\', "/")).collect();
    let mut found: HashMap<String, (u64, u64, u16, bool)> = HashMap::new(); // name → (local offset, compressed size, method, encrypted)
    let mut rd = std::io::BufReader::with_capacity(1 << 20, &mut f);
    rd.seek(SeekFrom::Start(cd_off)).map_err(|e| e.to_string())?;
    let mut hdr = [0u8; 46];
    let mut name_buf = vec![];
    let mut extra = vec![];
    for _ in 0..count {
        if rd.read_exact(&mut hdr).is_err() { break; }
        let (method, mut csize, usize_, nl, el, cl) = (le16(&hdr, 10) as u16, le32(&hdr, 20), le32(&hdr, 24), le16(&hdr, 28) as usize, le16(&hdr, 30) as usize, le16(&hdr, 32) as usize);
        let (disk, mut off) = (le16(&hdr, 34), le32(&hdr, 42));
        name_buf.resize(nl, 0); extra.resize(el, 0);
        if rd.read_exact(&mut name_buf).is_err() || rd.read_exact(&mut extra).is_err() { break; }
        if cl > 0 { let _ = rd.seek_relative(cl as i64); }
        let name = String::from_utf8_lossy(&name_buf).to_lowercase().replace('\\', "/");
        let Some(w) = want.iter().find(|w| **w == name) else { continue };
        // extras: ZIP64 sizes (0x0001), then CIG's own fields — 0x5002 says if the entry is encrypted
        let mut enc = false;
        if el >= 4 && le16(&extra, 0) == 0x0001 {
            let mut p = 4usize;
            let mut take = || { let v = if p + 8 <= el { le64(&extra, p) } else { 0 }; p += 8; v };
            if usize_ == 0xFFFF_FFFF { take(); }
            if csize == 0xFFFF_FFFF { csize = take(); }
            if off == 0xFFFF_FFFF { off = take(); }
            if disk == 0xFFFF { p += 4; }
            while p + 4 <= el {
                let (tag, size) = (le16(&extra, p), le16(&extra, p + 2) as usize);
                if tag == 0x5002 && p + 6 <= el { enc = le16(&extra, p + 4) == 1; }
                if size < 4 { break; }
                p += size;
            }
        }
        found.insert(w.clone(), (off, csize, method, enc));
        if found.len() == want.len() { break; }
    }
    drop(rd);
    let mut out = HashMap::new();
    for (name, (off, csize, method, enc)) in found {
        if csize > 256 * 1024 * 1024 { continue; }
        let mut lh = [0u8; 30];
        f.seek(SeekFrom::Start(off)).map_err(|e| e.to_string())?;
        f.read_exact(&mut lh).map_err(|e| e.to_string())?;
        let skip = le16(&lh, 26) + le16(&lh, 28);
        f.seek(SeekFrom::Start(off + 30 + skip)).map_err(|e| e.to_string())?;
        let mut data = vec![0u8; csize as usize];
        f.read_exact(&mut data).map_err(|e| e.to_string())?;
        if enc {
            use aes::cipher::{BlockDecryptMut, KeyIvInit};
            if data.len() % 16 != 0 { continue; }
            let dec = cbc::Decryptor::<aes::Aes128>::new(&P4K_KEY.into(), &[0u8; 16].into());
            let n = dec.decrypt_padded_mut::<aes::cipher::block_padding::NoPadding>(&mut data).map(|d| d.len()).unwrap_or(0);
            data.truncate(n);
            while data.last() == Some(&0) { data.pop(); } // CIG pads with zero bytes
        }
        let plain = match method {
            0 => data,
            8 => { let mut v = vec![]; flate2::read::DeflateDecoder::new(&data[..]).read_to_end(&mut v).map_err(|e| e.to_string())?; v }
            100 => {
                let mut v = vec![];
                let mut src = &data[..];
                let mut d = ruzstd::decoding::StreamingDecoder::new(&mut src).map_err(|e| format!("zstd: {e}"))?;
                d.read_to_end(&mut v).map_err(|e| format!("zstd: {e}"))?;
                v
            }
            m => return Err(format!("Unknown packing ({m}) in the archive")),
        };
        out.insert(name, plain);
    }
    Ok(out)
}

/* =====================================================================================
   Star Citizen
   ===================================================================================== */
fn sc_key(t: &str) -> Option<String> {
    let t = t.trim().to_lowercase();
    if let Some(n) = t.strip_prefix("np_") {
        return Some(match n { "add" => "NumAdd".into(), "subtract" => "NumSub".into(), "multiply" => "NumMul".into(), "divide" => "NumDiv".into(),
            "period" => "NumDot".into(), "enter" => "Enter".into(), d if d.len() == 1 && d.chars().all(|c| c.is_ascii_digit()) => format!("Num{d}"), o => format!("Num {o}") });
    }
    Some(match t.as_str() {
        "pgdown" | "pgdn" => "PageDown".into(), "pgup" => "PageUp".into(), "print" => "PrintScreen".into(), "escape" => "Esc".into(),
        "grave" => "`".into(), "lbracket" => "[".into(), "rbracket" => "]".into(), "equals" => "=".into(), "capslock" => "CapsLock".into(),
        "numlock" => "NumLock".into(), "underline" => "_".into(), "colon" => ":".into(),
        o => return key_name(o).or_else(|| (!o.is_empty()).then(|| o.to_string())),
    })
}
fn sc_mouse(t: &str) -> Option<String> {
    let t = t.trim().to_lowercase();
    Some(match t.as_str() {
        "mouse1" => "Mouse 1 (left)".into(), "mouse2" => "Mouse 2 (right)".into(), "mouse3" => "Mouse 3 (middle)".into(),
        "mwheel_up" => "Wheel up".into(), "mwheel_down" => "Wheel down".into(), "maxis_x" => "Mouse X".into(), "maxis_y" => "Mouse Y".into(), "maxis_z" => "Mouse wheel".into(),
        o if o.starts_with("mouse") => format!("Mouse {}", &o[5..]),
        o if o.starts_with("mwheel") || o.starts_with("maxis") => pretty(o),
        _ => return None,
    })
}
/// one SC input ("lalt+f", "kb1_ralt+y", "mo1_mouse2", "js2_button5") → (dev, keys, combo); None = unbound
fn sc_input(input: &str, dev_hint: &str) -> Option<(&'static str, String, Option<String>)> {
    static PFX: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"^(kb|mo|js|xi|gp)(\d+)_(.*)$").unwrap());
    let (dev, inst, rest) = match PFX.captures(input) {
        Some(c) => (match &c[1] { "kb" => "kb", "mo" => "mouse", "js" => "joy", _ => "pad" }, c[2].to_string(), c[3].to_string()),
        None => (match dev_hint { "mouse" => "mouse", "joy" => "joy", "pad" => "pad", _ => "kb" }, String::new(), input.to_string()),
    };
    let rest = rest.trim();
    if rest.is_empty() { return None; }
    let (mut mods, mut main, mut lone) = (0u32, None, None);
    for t in rest.split('+').map(|x| x.trim().to_lowercase()).filter(|x| !x.is_empty()) {
        let m = match t.as_str() { "lalt" | "ralt" => MOD_ALT, "lctrl" | "rctrl" => MOD_CTRL, "lshift" | "rshift" => MOD_SHIFT, "lwin" | "rwin" => MOD_WIN, _ => 0 };
        if m != 0 { mods |= m; lone = Some(t.clone()); } else { main = Some(t); }
    }
    let main = match main {
        Some(m) => m,
        None => { // only a modifier key, e.g. "lshift": that key on its own
            let l = lone?;
            let side = if l.starts_with('l') { "Left " } else { "Right " };
            let n = match &l[1..] { "alt" => "Alt", "ctrl" => "Ctrl", "shift" => "Shift", _ => "Win" };
            return Some((if dev == "kb" { "kb" } else { dev }, format!("{side}{n}"), None));
        }
    };
    if let Some(m) = sc_mouse(&main) { return Some(mouse(mods, &m)); }
    match dev {
        "joy" => Some(("joy", fmt(mods, &format!("Joystick{} · {}", if inst.is_empty() { String::new() } else { format!(" {inst}") }, pretty(&main))), None)),
        "pad" => Some(("pad", fmt(mods, &format!("Gamepad · {}", pretty(&main))), None)),
        _ => { let k = sc_key(&main)?; Some(kb(mods, &k)) }
    }
}

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize)]
struct ScAct { map: String, map_label: String, name: String, label: String, inputs: Vec<(String, String)> }
const SC_DEVS: [(&str, &str); 5] = [("keyboard", "kb"), ("mouse", "mouse"), ("joystick", "joy"), ("gamepad", "pad"), ("xboxpad", "pad")];

/// the game's defaults from defaultProfile.xml (labels from global.ini)
fn sc_defaults(profile: &Node, loc: &HashMap<String, String>) -> Vec<ScAct> {
    let label = |s: Option<&str>, fallback: &str| -> String {
        s.and_then(|l| loc.get(&l.trim_start_matches('@').to_lowercase()).cloned()).filter(|x| !x.trim().is_empty())
            .unwrap_or_else(|| pretty(fallback.trim_start_matches("v_").trim_start_matches("pc_")))
    };
    let mut out = vec![];
    for am in profile.all("actionmap") {
        let map = am.a("name").unwrap_or("").to_string();
        let map_label = label(am.a("UILabel"), &map);
        for a in am.kids.iter().filter(|k| k.tag.eq_ignore_ascii_case("action")) {
            let name = a.a("name").unwrap_or("").to_string();
            if name.is_empty() { continue; }
            let mut inputs = vec![];
            for (attr, dev) in SC_DEVS {
                if let Some(v) = a.a(attr) { inputs.push((dev.to_string(), v.to_string())); }
                for c in a.kids.iter().filter(|c| c.tag.eq_ignore_ascii_case(attr)) {
                    if let Some(v) = c.a("input") { inputs.push((dev.to_string(), v.to_string())); }
                    for d in c.kids.iter().filter(|d| d.tag.eq_ignore_ascii_case("inputdata")) { if let Some(v) = d.a("input") { inputs.push((dev.to_string(), v.to_string())); } }
                }
            }
            out.push(ScAct { label: label(a.a("UILabel"), &name), map: map.clone(), map_label: map_label.clone(), name, inputs });
        }
    }
    out
}
/// the user's changes from actionmaps.xml: (map, action) → [(dev, input, add)]
fn sc_user(doc: &Node) -> HashMap<(String, String), Vec<(String, String, bool)>> {
    let mut out: HashMap<(String, String), Vec<(String, String, bool)>> = HashMap::new();
    let root = doc.all("ActionProfiles").into_iter().find(|p| p.a("profileName").map(|n| n.eq_ignore_ascii_case("default")).unwrap_or(true)).unwrap_or(doc);
    for am in root.all("actionmap") {
        let map = am.a("name").unwrap_or("").to_string();
        for a in am.kids.iter().filter(|k| k.tag.eq_ignore_ascii_case("action")) {
            let name = a.a("name").unwrap_or("").to_string();
            for r in a.kids.iter().filter(|r| r.tag.eq_ignore_ascii_case("rebind") || r.tag.eq_ignore_ascii_case("addbind")) {
                let input = r.a("input").unwrap_or("").to_string();
                let dev = match input.get(..2) { Some("kb") => "kb", Some("mo") => "mouse", Some("js") => "joy", Some("xi") | Some("gp") => "pad", _ => continue };
                out.entry((map.clone(), name.clone())).or_default().push((dev.to_string(), input, r.tag.eq_ignore_ascii_case("addbind")));
            }
        }
    }
    out
}
fn sc_merge(defs: &[ScAct], user: &HashMap<(String, String), Vec<(String, String, bool)>>) -> Vec<B> {
    let mut out = vec![];
    let mut seen = std::collections::HashSet::new();
    let push = |a: &ScAct, dev: &str, input: &str, changed: bool, out: &mut Vec<B>| {
        if let Some((d, keys, combo)) = sc_input(input, dev) {
            out.push(B { action: a.name.clone(), label: a.label.clone(), group: a.map_label.clone(), dev: d, keys, combo, changed });
        }
    };
    for a in defs {
        let key = (a.map.clone(), a.name.clone());
        seen.insert(key.clone());
        let u = user.get(&key);
        for (dev, input) in &a.inputs {
            let replaced = u.is_some_and(|l| l.iter().any(|(d, _, add)| d == dev && !add));
            if !replaced { push(a, dev, input, false, &mut out); }
        }
        for (dev, input, _) in u.into_iter().flatten() { push(a, dev, input, true, &mut out); }
    }
    // changes for actions the defaults don't list (or defaults could not be read)
    for ((map, name), l) in user {
        if seen.contains(&(map.clone(), name.clone())) { continue; }
        let a = ScAct { map: map.clone(), map_label: pretty(map), name: name.clone(), label: pretty(name.trim_start_matches("v_")), inputs: vec![] };
        for (dev, input, _) in l { push(&a, dev, input, true, &mut out); }
    }
    out
}
fn read_localization(b: &[u8]) -> HashMap<String, String> {
    String::from_utf8_lossy(b).lines().filter_map(|l| {
        let (k, v) = l.split_once('=')?;
        let k = k.trim().trim_start_matches('\u{feff}');
        let k = k.split(',').next().unwrap_or(k); // "ui_X,P=…"
        k.to_lowercase().starts_with("ui_").then(|| (k.to_lowercase(), v.trim().to_string()))
    }).collect()
}

static SC_CACHE: Lazy<Mutex<HashMap<String, Vec<ScAct>>>> = Lazy::new(|| Mutex::new(HashMap::new()));
/// defaults from Data.p4k, remembered (on disk too) as long as the archive is unchanged
fn sc_defaults_cached(p4k: &Path) -> Result<Vec<ScAct>, String> {
    let m = std::fs::metadata(p4k).map_err(|e| e.to_string())?;
    let tag = format!("{}|{}|{:?}", p4k.display(), m.len(), m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()));
    if let Some(v) = SC_CACHE.lock().ok().and_then(|c| c.get(&tag).cloned()) { return Ok(v); }
    let file = util::data_file("sc-keys-cache.json");
    if let Some(v) = std::fs::read_to_string(&file).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok()).filter(|v| v["tag"] == tag.as_str())
        .and_then(|v| serde_json::from_value::<Vec<ScAct>>(v["acts"].clone()).ok()) {
        if let Ok(mut c) = SC_CACHE.lock() { c.insert(tag, v.clone()); }
        return Ok(v);
    }
    let prof = "data/libs/config/defaultprofile.xml";
    let loc = "data/localization/english/global.ini";
    let got = zip_extract(p4k, &[prof, loc])?;
    let node = any_xml(got.get(prof).ok_or("defaultProfile.xml is not in Data.p4k")?)?;
    let labels = got.get(loc).map(|b| read_localization(b)).unwrap_or_default();
    let acts = sc_defaults(&node, &labels);
    if acts.is_empty() { return Err("No actions in the game's default profile".into()); }
    let _ = util::write_atomic(&file, json!({ "tag": tag, "acts": acts }).to_string().as_bytes());
    if let Ok(mut c) = SC_CACHE.lock() { c.insert(tag, acts.clone()); }
    Ok(acts)
}
/// LIVE / PTU / EPTU … folders under what the user chose
fn sc_channels(folder: &Path) -> Vec<PathBuf> {
    let is_ch = |d: &Path| d.join("Data.p4k").is_file() || d.join("user").join("client").is_dir() || d.join("Bin64").join("StarCitizen.exe").is_file();
    let mut v = vec![];
    if is_ch(folder) { v.push(folder.to_path_buf()); }
    for base in [folder.to_path_buf(), folder.join("StarCitizen")] {
        if let Ok(rd) = std::fs::read_dir(&base) { for e in rd.flatten() { let p = e.path(); if p.is_dir() && is_ch(&p) && !v.contains(&p) { v.push(p); } } }
    }
    v
}
fn read_sc(folder: &Path, files: &mut Vec<String>) -> Vec<Set> {
    let mut sets = vec![];
    for ch in sc_channels(folder) {
        let name = ch.file_name().map(|n| n.to_string_lossy().to_uppercase()).unwrap_or_else(|| "LIVE".into());
        let mut notes = vec![];
        let p4k = ch.join("Data.p4k");
        let defs = if p4k.is_file() {
            files.push(p4k.display().to_string());
            match sc_defaults_cached(&p4k) { Ok(d) => d, Err(e) => { notes.push(format!("The game’s default keys could not be read ({e}) — only your own changes are shown.")); vec![] } }
        } else { notes.push("Data.p4k is missing here, so only your own changes are shown.".into()); vec![] };
        let am = ch.join("user").join("client").join("0").join("Profiles").join("default").join("actionmaps.xml");
        let user = match std::fs::read(&am) {
            Ok(b) => { files.push(am.display().to_string()); any_xml(&b).map(|n| sc_user(&n)).unwrap_or_else(|e| { notes.push(format!("Your actionmaps.xml could not be read: {e}")); HashMap::new() }) }
            Err(_) => { notes.push("You have not changed any keys in this version yet (no actionmaps.xml) — these are the game’s defaults.".into()); HashMap::new() }
        };
        let binds = sc_merge(&defs, &user);
        sets.push(Set { name, note: notes.join(" "), binds });
    }
    sets
}

/* =====================================================================================
   Unreal Engine (4/5 Input.ini, 3 *Input.ini)
   ===================================================================================== */
/// "(ActionName="Jump",bShift=False,Key=SpaceBar)" → fields
fn paren_fields(s: &str) -> HashMap<String, String> {
    let s = s.trim().trim_start_matches('(').trim_end_matches(')');
    let mut out = HashMap::new();
    let (mut k, mut v, mut in_q, mut in_v, mut depth) = (String::new(), String::new(), false, false, 0i32);
    let flush = |k: &mut String, v: &mut String, out: &mut HashMap<String, String>| {
        if !k.trim().is_empty() { out.insert(k.trim().to_lowercase(), v.trim().trim_matches('"').to_string()); }
        k.clear(); v.clear();
    };
    for c in s.chars() {
        match c {
            '"' => { in_q = !in_q; if in_v { v.push(c); } }
            '(' if !in_q => { depth += 1; if in_v { v.push(c); } }
            ')' if !in_q => { depth -= 1; if in_v { v.push(c); } }
            '=' if !in_q && !in_v && depth == 0 => in_v = true,
            ',' if !in_q && depth == 0 => { flush(&mut k, &mut v, &mut out); in_v = false; }
            _ => if in_v { v.push(c) } else { k.push(c) },
        }
    }
    flush(&mut k, &mut v, &mut out);
    out
}
/// Unreal key name → (dev, display name, our key)
fn ue_key(k: &str) -> Option<(&'static str, String)> {
    let l = k.trim().to_lowercase();
    let mouse_n = |s: &str| Some(("mouse", s.to_string()));
    match l.as_str() {
        "leftmousebutton" => return mouse_n("Mouse 1 (left)"), "rightmousebutton" => return mouse_n("Mouse 2 (right)"),
        "middlemousebutton" => return mouse_n("Mouse 3 (middle)"), "thumbmousebutton" => return mouse_n("Mouse 4"), "thumbmousebutton2" => return mouse_n("Mouse 5"),
        "mousescrollup" | "mousewheelup" => return mouse_n("Wheel up"), "mousescrolldown" | "mousewheeldown" => return mouse_n("Wheel down"),
        "mousex" => return mouse_n("Mouse X"), "mousey" => return mouse_n("Mouse Y"), "mouse2d" => return mouse_n("Mouse move"), "mousewheelaxis" => return mouse_n("Mouse wheel"),
        _ => {}
    }
    if l.starts_with("gamepad_") || l.starts_with("xboxtypes_") || l.starts_with("mixedreality") || l.starts_with("steamvr") || l.starts_with("oculus") {
        return Some(("pad", pretty(k.trim_start_matches("Gamepad_").trim_start_matches("gamepad_"))));
    }
    let digits = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
    if let Some(i) = digits.iter().position(|d| *d == l) { return Some(("kb", i.to_string())); }
    if let Some(n) = l.strip_prefix("numpad") { if let Some(i) = digits.iter().position(|d| *d == n) { return Some(("kb", format!("Num{i}"))); } }
    let k2 = match l.as_str() {
        "spacebar" => "Space", "escape" => "Esc", "backspace" => "Backspace", "tilde" => "`", "hyphen" | "underscore" => "-", "equals" => "=",
        "leftbracket" => "[", "rightbracket" => "]", "semicolon" => ";", "apostrophe" | "quote" => "'", "comma" => ",", "period" => ".",
        "slash" => "/", "backslash" => "\\", "capslock" => "CapsLock", "add" => "NumAdd", "subtract" => "NumSub", "multiply" => "NumMul", "divide" => "NumDiv",
        "decimal" => "NumDot", "leftshift" => "Left Shift", "rightshift" => "Right Shift", "leftcontrol" => "Left Ctrl", "rightcontrol" => "Right Ctrl",
        "leftalt" => "Left Alt", "rightalt" => "Right Alt", "pause" => "Pause", "scrolllock" => "ScrollLock", "numlock" => "NumLock",
        _ => return key_name(&l).map(|n| ("kb", n)).or_else(|| (!l.is_empty()).then(|| ("kb", k.trim().to_string()))),
    };
    Some(("kb", k2.to_string()))
}
fn ue_bind(action: &str, label: String, group: String, key: &str, mods: u32) -> Option<B> {
    let (dev, name) = ue_key(key)?;
    let (dev, keys, combo) = if dev == "kb" { kb(mods, &name) } else { (dev, fmt(mods, &name), None) };
    Some(B { action: action.to_string(), label, group, dev, keys, combo, changed: false })
}
fn bool_of(m: &HashMap<String, String>, k: &str) -> bool { m.get(k).map(|v| v.eq_ignore_ascii_case("true")).unwrap_or(false) }
fn read_ue_ini(text: &str) -> Vec<B> {
    let mut out = vec![];
    let mut alias: HashMap<String, String> = HashMap::new(); // UE3: Bindings=(Name="GBA_Jump",Command="Jump")
    let mut ue3_keys = vec![];
    for line in text.lines() {
        let l = line.trim().trim_start_matches(['+', '.']);
        let Some((k, v)) = l.split_once('=') else { continue };
        let k = k.trim().to_lowercase();
        if !v.trim_start().starts_with('(') { continue; }
        let f = paren_fields(v);
        let mods = |f: &HashMap<String, String>| (bool_of(f, "bshift") || bool_of(f, "shift")) as u32 * MOD_SHIFT
            | (bool_of(f, "bctrl") || bool_of(f, "control")) as u32 * MOD_CTRL | (bool_of(f, "balt") || bool_of(f, "alt")) as u32 * MOD_ALT | bool_of(f, "bcmd") as u32 * MOD_WIN;
        match k.as_str() {
            "actionmappings" => {
                let (Some(a), Some(key)) = (f.get("actionname"), f.get("key")) else { continue };
                let g = f.get("groupname").filter(|g| !g.is_empty()).map(|g| pretty(g)).unwrap_or_else(|| "Actions".into());
                out.extend(ue_bind(a, pretty(a), g, key, mods(&f)));
            }
            "axismappings" => {
                let (Some(a), Some(key)) = (f.get("axisname"), f.get("key")) else { continue };
                let neg = f.get("scale").and_then(|s| s.parse::<f64>().ok()).is_some_and(|s| s < 0.0);
                out.extend(ue_bind(a, format!("{}{}", pretty(a), if neg { " (back / reverse)" } else { "" }), "Movement and axes".into(), key, 0));
            }
            "bindings" => {
                let (Some(n), Some(c)) = (f.get("name"), f.get("command")) else { continue };
                if ue_key(n).is_some_and(|(d, k)| d != "kb" || vk_of(&k).is_some() || k.contains(' ')) && !n.starts_with("GBA_") { ue3_keys.push((n.clone(), c.clone(), mods(&f))); }
                else { alias.insert(n.to_lowercase(), c.clone()); }
            }
            "pcbindings" | "gamepadbindings" => {
                let (Some(a), Some(key)) = (f.get("action"), f.get("key")) else { continue };
                out.extend(ue_bind(a, pretty(a), if k == "pcbindings" { "Keyboard and mouse".into() } else { "Controller".into() }, key, mods(&f)));
            }
            _ => {}
        }
    }
    for (n, c, m) in ue3_keys {
        let cmd = c.split('|').next().unwrap_or(&c).trim().to_string();
        if cmd.is_empty() || cmd.to_lowercase().starts_with("count ") { continue; } // UE3 internals (mouse axis counters)
        let _ = &alias; // GBA_ names are the aliases; their own name reads best
        let label = pretty(cmd.trim_start_matches("GBA_"));
        out.extend(ue_bind(&cmd, label, "Actions".into(), &n, m));
    }
    out
}

/* =====================================================================================
   Source / Source 2 (CS2), Minecraft, World of Warcraft, Elite Dangerous
   ===================================================================================== */
fn source_key(k: &str) -> Option<(&'static str, String)> {
    let l = k.trim().trim_matches('"').to_lowercase();
    let m = |s: &str| Some(("mouse", s.to_string()));
    let kp = |s: &str| Some(("kb", s.to_string()));
    match l.as_str() {
        "mouse1" => return m("Mouse 1 (left)"), "mouse2" => return m("Mouse 2 (right)"), "mouse3" => return m("Mouse 3 (middle)"),
        "mouse4" => return m("Mouse 4"), "mouse5" => return m("Mouse 5"), "mwheelup" => return m("Wheel up"), "mwheeldown" => return m("Wheel down"),
        "uparrow" => return kp("Up"), "downarrow" => return kp("Down"), "leftarrow" => return kp("Left"), "rightarrow" => return kp("Right"),
        "ins" => return kp("Insert"), "del" => return kp("Delete"), "pgdn" => return kp("PageDown"), "pgup" => return kp("PageUp"),
        "shift" => return kp("Left Shift"), "rshift" => return kp("Right Shift"), "ctrl" => return kp("Left Ctrl"), "rctrl" => return kp("Right Ctrl"),
        "alt" => return kp("Left Alt"), "ralt" => return kp("Right Alt"), "semicolon" => return kp(";"), "capslock" => return kp("CapsLock"),
        "kp_end" => return kp("Num1"), "kp_downarrow" => return kp("Num2"), "kp_pgdn" => return kp("Num3"), "kp_leftarrow" => return kp("Num4"),
        "kp_5" => return kp("Num5"), "kp_rightarrow" => return kp("Num6"), "kp_home" => return kp("Num7"), "kp_uparrow" => return kp("Num8"),
        "kp_pgup" => return kp("Num9"), "kp_ins" => return kp("Num0"), "kp_del" => return kp("NumDot"), "kp_slash" => return kp("NumDiv"),
        "kp_multiply" => return kp("NumMul"), "kp_minus" => return kp("NumSub"), "kp_plus" => return kp("NumAdd"), "kp_enter" => return kp("Enter"),
        _ => {}
    }
    if l.starts_with("joy") || l.starts_with("aux") || l.starts_with("pov") || l.contains("_button") || l.starts_with("a_") || l.starts_with("l_") || l.starts_with("r_") || l.starts_with("x_") || l.starts_with("y_") || l.starts_with("b_") {
        return Some(("pad", pretty(&l)));
    }
    key_name(&l).map(|n| ("kb", n))
}
fn source_label(cmd: &str) -> String {
    let c = cmd.trim().to_lowercase();
    let known = match c.as_str() {
        "+attack" => "Shoot", "+attack2" => "Secondary fire / aim", "+duck" => "Crouch", "+speed" => "Walk", "+sprint" => "Sprint", "+use" => "Use",
        "+reload" => "Reload", "+jump" => "Jump", "+forward" => "Move forward", "+back" => "Move back", "+left" | "+moveleft" => "Move left",
        "+right" | "+moveright" => "Move right", "+showscores" | "+score" => "Scoreboard", "buymenu" => "Buy menu", "toggleconsole" => "Console",
        "drop" => "Drop weapon", "lastinv" => "Last weapon", "+lookatweapon" => "Inspect weapon", "messagemode" => "Chat (everyone)",
        "messagemode2" => "Chat (team)", "+voicerecord" => "Voice chat", "invprev" => "Previous weapon", "invnext" => "Next weapon",
        "cancelselect" => "Menu / cancel", "teammenu" => "Choose team", "jpeg" | "screenshot" => "Screenshot", "impulse 100" => "Flashlight",
        _ => "",
    };
    if !known.is_empty() { return known.into(); }
    if let Some(n) = c.strip_prefix("slot") { if n.chars().all(|x| x.is_ascii_digit()) { return format!("Weapon slot {n}"); } }
    pretty(cmd)
}
fn read_source(text: &str) -> Vec<B> {
    static BIND: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r#"(?i)^\s*bind\s+"?([^"\s]+)"?\s+"?([^"]*)"?"#).unwrap());
    static KV: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r#"^\s*"([^"]+)"\s+"([^"]*)""#).unwrap());
    let mut out = vec![];
    let vcfg = text.contains("\"bindings\"");
    let mut inside = false;
    for line in text.lines() {
        let (k, c) = if vcfg {
            let t = line.trim();
            if t.eq_ignore_ascii_case("\"bindings\"") { inside = true; continue; }
            if !inside { continue; }
            if t == "}" { inside = false; continue; }
            match KV.captures(line) { Some(m) => (m[1].to_string(), m[2].to_string()), None => continue }
        } else {
            match BIND.captures(line) { Some(m) => (m[1].to_string(), m[2].to_string()), None => continue }
        };
        if c.trim().is_empty() || c.trim() == "<unbound>" { continue; }
        let Some((dev, name)) = source_key(&k) else { continue };
        let (dev, keys, combo) = if dev == "kb" { kb(0, &name) } else { (dev, name, None) };
        out.push(B { action: c.clone(), label: source_label(&c), group: "Game".into(), dev, keys, combo, changed: false });
    }
    out
}
fn read_minecraft(text: &str) -> Vec<B> {
    let mut out = vec![];
    for line in text.lines() {
        let Some(rest) = line.strip_prefix("key_") else { continue };
        let Some((act, key)) = rest.split_once(':') else { continue };
        let key = key.trim();
        if key.ends_with(".unknown") || key.is_empty() { continue; }
        let a = act.trim_start_matches("key.");
        let group = if a.starts_with("hotbar") { "Hotbar" } else if a.contains("forward") || a.contains("back") || a.contains("left") || a.contains("right") || a.contains("jump") || a.contains("sneak") || a.contains("sprint") { "Movement" } else { "Game" };
        let (dev, keys, combo) = if let Some(m) = key.strip_prefix("key.mouse.") {
            mouse(0, &match m { "left" => "Mouse 1 (left)".to_string(), "right" => "Mouse 2 (right)".into(), "middle" => "Mouse 3 (middle)".into(), n => format!("Mouse {n}") })
        } else if let Some(k) = key.strip_prefix("key.keyboard.") {
            let n = match k {
                "left.shift" => "Left Shift".to_string(), "right.shift" => "Right Shift".into(), "left.control" => "Left Ctrl".into(), "right.control" => "Right Ctrl".into(),
                "left.alt" => "Left Alt".into(), "right.alt" => "Right Alt".into(), "grave.accent" => "`".into(), "left.bracket" => "[".into(), "right.bracket" => "]".into(),
                "page.up" => "PageUp".into(), "page.down" => "PageDown".into(), "caps.lock" => "CapsLock".into(), "scroll.lock" => "ScrollLock".into(), "print.screen" => "PrintScreen".into(),
                k if k.starts_with("keypad.") => format!("Num{}", &k[7..]),
                k => key_name(&k.replace('.', "")).unwrap_or_else(|| k.to_string()),
            };
            kb(0, &n)
        } else { continue };
        out.push(B { action: act.to_string(), label: pretty(a), group: group.into(), dev, keys, combo, changed: false });
    }
    out
}
fn read_wow(text: &str) -> Vec<B> {
    let mut out = vec![];
    static BAR: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"^(MULTIACTIONBAR(\d)|ACTION)BUTTON(\d+)$").unwrap());
    for line in text.lines() {
        let mut p = line.split_whitespace();
        if !p.next().is_some_and(|b| b.eq_ignore_ascii_case("bind")) { continue; }
        let (Some(key), Some(cmd)) = (p.next(), p.next()) else { continue };
        let mut mods = 0;
        let mut main = "";
        for t in key.split('-') { match t { "ALT" => mods |= MOD_ALT, "CTRL" => mods |= MOD_CTRL, "SHIFT" => mods |= MOD_SHIFT, x => main = x } }
        let (dev, keys, combo) = match main {
            "BUTTON1" => mouse(mods, "Mouse 1 (left)"), "BUTTON2" => mouse(mods, "Mouse 2 (right)"), "BUTTON3" => mouse(mods, "Mouse 3 (middle)"),
            "MOUSEWHEELUP" => mouse(mods, "Wheel up"), "MOUSEWHEELDOWN" => mouse(mods, "Wheel down"),
            m if m.starts_with("BUTTON") => mouse(mods, &format!("Mouse {}", &m[6..])),
            m if m.starts_with("NUMPAD") && m.len() == 7 => kb(mods, &format!("Num{}", &m[6..])),
            m => kb(mods, &key_name(m).unwrap_or_else(|| m.to_string())),
        };
        let label = match BAR.captures(cmd) {
            Some(c) if c.get(2).is_some() => format!("Action bar {} · button {}", c[2].parse::<u32>().unwrap_or(0) + 1, &c[3]),
            Some(c) => format!("Action bar 1 · button {}", &c[3]),
            None => pretty(&cmd.to_lowercase()),
        };
        out.push(B { action: cmd.to_string(), label, group: if cmd.contains("BUTTON") { "Action bars".into() } else { "Game".into() }, dev, keys, combo, changed: false });
    }
    out
}
fn elite_key(k: &str) -> Option<String> {
    let k = k.strip_prefix("Key_").unwrap_or(k);
    Some(match k {
        "UpArrow" => "Up".into(), "DownArrow" => "Down".into(), "LeftArrow" => "Left".into(), "RightArrow" => "Right".into(),
        "LeftShift" => "Left Shift".into(), "RightShift" => "Right Shift".into(), "LeftControl" => "Left Ctrl".into(), "RightControl" => "Right Ctrl".into(),
        "LeftAlt" => "Left Alt".into(), "RightAlt" => "Right Alt".into(), "Equals" => "=".into(), "LeftBracket" => "[".into(), "RightBracket" => "]".into(),
        "Grave" => "`".into(), "SemiColon" => ";".into(), "Numpad_Enter" => "Enter".into(), "Numpad_Add" => "NumAdd".into(), "Numpad_Subtract" => "NumSub".into(),
        "Numpad_Multiply" => "NumMul".into(), "Numpad_Divide" => "NumDiv".into(), "Numpad_Decimal" => "NumDot".into(),
        k if k.starts_with("Numpad_") => format!("Num{}", &k[7..]),
        k => key_name(k).unwrap_or_else(|| k.to_string()),
    })
}
fn read_elite(doc: &Node) -> Vec<B> {
    let mut out = vec![];
    for a in &doc.kids {
        let name = &a.tag;
        let (base, group) = if let Some(b) = name.strip_suffix("_Buggy") { (b, "SRV") } else if let Some(b) = name.strip_suffix("_Humanoid") { (b, "On foot") }
            else if let Some(b) = name.strip_suffix("_Landing") { (b, "Landing") } else { (name.as_str(), "Ship") };
        let label = pretty(base.trim_end_matches("Button").trim_end_matches("_Button"));
        for slot in a.kids.iter().filter(|s| matches!(s.tag.as_str(), "Primary" | "Secondary" | "Binding")) {
            let (Some(dev), Some(key)) = (slot.a("Device"), slot.a("Key")) else { continue };
            if dev == "{NoDevice}" || key.is_empty() { continue; }
            let mut mods = 0u32;
            for m in slot.kids.iter().filter(|m| m.tag == "Modifier") {
                match m.a("Key").unwrap_or("") { "Key_LeftShift" | "Key_RightShift" => mods |= MOD_SHIFT, "Key_LeftControl" | "Key_RightControl" => mods |= MOD_CTRL, "Key_LeftAlt" | "Key_RightAlt" => mods |= MOD_ALT, _ => {} }
            }
            let (d, keys, combo) = match dev {
                "Keyboard" => { let Some(k) = elite_key(key) else { continue }; kb(mods, &k) }
                "Mouse" => mouse(mods, &match key { "Mouse_1" => "Mouse 1 (left)".to_string(), "Mouse_2" => "Mouse 2 (right)".into(), "Mouse_3" => "Mouse 3 (middle)".into(),
                    "Pos_Mouse_ZAxis" => "Wheel up".into(), "Neg_Mouse_ZAxis" => "Wheel down".into(), k => pretty(k) }),
                "GamePad" => ("pad", fmt(mods, &format!("Gamepad · {}", pretty(key.trim_start_matches("GamePad_")))), None),
                other => ("joy", fmt(mods, &format!("{} · {}", other.trim_matches(['{', '}']), pretty(key.trim_start_matches("Joy_")))), None),
            };
            out.push(B { action: name.clone(), label: label.clone(), group: group.into(), dev: d, keys, combo, changed: false });
        }
    }
    out
}

/* =====================================================================================
   Finding the files
   ===================================================================================== */
const SKIP_DIRS: &[&str] = &["content", "paks", "movies", "engine", "redist", "_commonredist", "directx", "shadercache", "__overlay", "assets", "streamingassets",
    "binaries", "bin64", "bin", "logs", "crashes", "webcache", "cache", "screenshots", "mods", "localization", "music", "sound", "audio", "video", "textures"];
fn walk(dir: &Path, depth: u32, out: &mut Vec<PathBuf>, seen: &mut usize, skip_heavy: bool) {
    if depth == 0 || *seen > 40_000 { return; }
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        *seen += 1;
        let p = e.path();
        let Ok(ft) = e.file_type() else { continue };
        if ft.is_symlink() { continue; }
        if ft.is_dir() {
            let n = e.file_name().to_string_lossy().to_lowercase();
            if skip_heavy && SKIP_DIRS.contains(&n.as_str()) { continue; }
            walk(&p, depth - 1, out, seen, skip_heavy);
        } else if ft.is_file() { out.push(p); }
    }
}
fn kind_of_file(p: &Path) -> Option<&'static str> {
    let n = p.file_name()?.to_string_lossy().to_lowercase();
    let size = std::fs::metadata(p).map(|m| m.len()).unwrap_or(0);
    if size == 0 || size > 8 * 1024 * 1024 { return None; }
    Some(if n.ends_with("input.ini") { "ue" } else if n == "config.cfg" || n.starts_with("cs2_user_keys") || n == "user_keys_default.vcfg" { "source" }
        else if n == "options.txt" { "minecraft" } else if n == "bindings-cache.wtf" { "wow" } else if n.ends_with(".binds") { "elite" }
        else if n == "actionmaps.xml" { "sc" } else { return None })
}
fn looks_like_keys(p: &Path) -> bool {
    let n = p.file_name().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
    let ext_ok = [".ini", ".cfg", ".txt", ".xml", ".json", ".vcfg", ".dat", ".sav", ".bindings", ".keys", ".lua", ".yaml", ".yml"].iter().any(|e| n.ends_with(e));
    ext_ok && ["bind", "keymap", "hotkey", "controlmap", "controls", "keyboard", "input", "shortcut", "actionmap"].iter().any(|w| n.contains(w))
}
fn docs() -> PathBuf { dirs::document_dir().unwrap_or_else(|| PathBuf::from(".")) }

pub struct Found { name: String, kind: String, sets: Vec<Set>, files: Vec<String>, other: Vec<String>, notes: Vec<String> }

fn scan(folder: &Path) -> Found {
    let fname = folder.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let mut f = Found { name: fname.clone(), kind: "unknown".into(), sets: vec![], files: vec![], other: vec![], notes: vec![] };
    let low = folder.display().to_string().to_lowercase();
    // ---- Star Citizen
    if !sc_channels(folder).is_empty() || low.contains("starcitizen") || low.contains("roberts space industries") {
        f.name = "Star Citizen".into(); f.kind = "Star Citizen".into();
        let mut files = vec![];
        f.sets = read_sc(folder, &mut files);
        f.files = files;
        if f.sets.is_empty() { f.notes.push("No Star Citizen version (LIVE, PTU …) found in this folder. Choose the StarCitizen folder.".into()); }
        return f;
    }
    // ---- Elite Dangerous: presets in the game folder, your own controls in AppData
    if folder.join("EDLaunch.exe").is_file() || folder.join("Products").join("elite-dangerous-odyssey-64").is_dir() || folder.join("Products").join("elite-dangerous-64").is_dir() {
        f.name = "Elite Dangerous".into(); f.kind = "Elite Dangerous".into();
        let user = dirs::data_local_dir().unwrap_or_default().join("Frontier Developments").join("Elite Dangerous").join("Options").join("Bindings");
        let mut mine: Vec<PathBuf> = std::fs::read_dir(&user).map(|r| r.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|e| e == "binds")).collect()).unwrap_or_default();
        mine.sort_by_key(|p| std::cmp::Reverse(std::fs::metadata(p).and_then(|m| m.modified()).ok()));
        for p in mine.iter().take(3) {
            if let Some(n) = std::fs::read(p).ok().and_then(|b| any_xml(&b).ok()) {
                f.files.push(p.display().to_string());
                let mut b = read_elite(&n);
                b.iter_mut().for_each(|x| x.changed = true);
                f.sets.push(Set { name: format!("Your controls ({})", p.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default()), note: String::new(), binds: b });
            }
        }
        for prod in ["elite-dangerous-odyssey-64", "elite-dangerous-64"] {
            let p = folder.join("Products").join(prod).join("ControlSchemes").join("KeyboardMouseOnly.binds");
            if let Some(n) = std::fs::read(&p).ok().and_then(|b| any_xml(&b).ok()) {
                f.files.push(p.display().to_string());
                f.sets.push(Set { name: "Game preset: keyboard & mouse".into(), note: if mine.is_empty() { "You have no custom controls saved yet — this is the game’s keyboard & mouse preset.".into() } else { String::new() }, binds: read_elite(&n) });
                break;
            }
        }
        return f;
    }
    // ---- everything else: look in the folder and where games keep their settings
    let mut roots: Vec<(PathBuf, u32, bool)> = vec![(folder.to_path_buf(), 6, true)];
    let mut names = vec![fname.clone()];
    if let Ok(rd) = std::fs::read_dir(folder) { // Unreal projects: <Project>\Binaries
        for e in rd.flatten() { if e.path().join("Binaries").is_dir() { let n = e.file_name().to_string_lossy().to_string(); if !n.eq_ignore_ascii_case("engine") { names.push(n); } } }
    }
    let home = dirs::home_dir().unwrap_or_default();
    for n in &names {
        for base in [dirs::data_local_dir(), dirs::data_dir(), Some(docs().join("My Games")), Some(docs()), Some(home.join("Saved Games"))].into_iter().flatten() {
            let p = base.join(n);
            if p.is_dir() && !roots.iter().any(|(r, _, _)| *r == p) { roots.push((p, 6, false)); }
        }
    }
    // CS2 keeps your own keys in Steam's userdata
    let cs2 = folder.join("game").join("csgo").join("cfg").join("user_keys_default.vcfg").is_file() || low.ends_with("counter-strike global offensive");
    if cs2 {
        f.name = "Counter-Strike 2".into();
        let steam = folder.ancestors().find(|a| a.join("userdata").is_dir()).map(|a| a.join("userdata"))
            .or_else(|| folder.ancestors().find(|a| a.file_name().is_some_and(|n| n.eq_ignore_ascii_case("steamapps"))).and_then(|a| a.parent()).map(|a| a.join("userdata")));
        let reg = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER).open_subkey(r"Software\Valve\Steam").ok().and_then(|k| k.get_value::<String, _>("SteamPath").ok()).map(|p| PathBuf::from(p).join("userdata"));
        for u in [steam, reg].into_iter().flatten() {
            if let Ok(rd) = std::fs::read_dir(&u) { for e in rd.flatten() { let p = e.path().join("730").join("local").join("cfg"); if p.is_dir() { roots.push((p, 1, false)); } } }
        }
    }
    if low.contains("minecraft") || folder.join("options.txt").is_file() {
        if let Some(d) = dirs::data_dir() { roots.push((d.join(".minecraft"), 1, false)); }
        f.name = if fname.eq_ignore_ascii_case(".minecraft") { "Minecraft".into() } else { f.name };
    }
    let mut files = vec![];
    let mut seen = 0usize;
    for (r, d, heavy) in &roots { walk(r, *d, &mut files, &mut seen, *heavy); }
    files.sort(); files.dedup();
    let mut kinds = vec![];
    for p in &files {
        let lp = p.display().to_string().to_lowercase();
        if lp.contains("\\core\\cfg\\") || lp.ends_with("user_keys_dev_default.vcfg") { continue; } // CS2's developer keys, not the player's
        let Some(k) = kind_of_file(p) else {
            if looks_like_keys(p) && f.other.len() < 12 { f.other.push(p.display().to_string()); }
            continue;
        };
        let Ok(bytes) = std::fs::read(p) else { continue };
        let text = String::from_utf8_lossy(&bytes);
        let binds = match k {
            "ue" if text.contains("ActionMappings") || text.contains("AxisMappings") || text.contains("Bindings=") || text.contains("PCBindings") => read_ue_ini(&text),
            "source" => read_source(&text),
            "minecraft" if text.contains("key_key.") => read_minecraft(&text),
            "wow" => read_wow(&text),
            "elite" => any_xml(&bytes).map(|n| read_elite(&n)).unwrap_or_default(),
            "sc" => any_xml(&bytes).map(|n| sc_merge(&[], &sc_user(&n))).unwrap_or_default(),
            _ => vec![],
        };
        let short = p.strip_prefix(folder).map(|x| x.display().to_string())
            .unwrap_or_else(|_| p.components().rev().take(3).collect::<Vec<_>>().into_iter().rev().map(|c| c.as_os_str().to_string_lossy().to_string()).collect::<Vec<_>>().join("\\"));
        if binds.is_empty() {
            if k == "ue" || k == "source" { f.notes.push(format!("{short} has no keys in it — the game keeps its keys somewhere the book can’t read (often inside its own data).")); }
            continue;
        }
        f.files.push(p.display().to_string());
        kinds.push(match k { "ue" => if text.contains("ActionMappings") || text.contains("AxisMappings") { "Unreal Engine" } else { "Unreal Engine 3" },
            "source" => if cs2 { "Counter-Strike 2" } else { "Source engine" }, "minecraft" => "Minecraft", "wow" => "World of Warcraft", "elite" => "Elite Dangerous", _ => "Star Citizen" });
        let (name, note) = if k == "source" && p.file_name().is_some_and(|n| n == "user_keys_default.vcfg") { ("Game defaults".to_string(), String::new()) }
            else if k == "source" && cs2 { ("Your keys".to_string(), String::new()) } else { (short, String::new()) };
        f.sets.push(Set { name, note, binds });
    }
    // CS2: your own keys win over the defaults → one merged list, your changes marked
    if cs2 {
        if let (Some(di), Some(ui)) = (f.sets.iter().position(|s| s.name == "Game defaults"), f.sets.iter().position(|s| s.name == "Your keys")) {
            let user = f.sets[ui].binds.clone();
            let mut merged: Vec<B> = f.sets[di].binds.iter().filter(|d| !user.iter().any(|u| u.keys == d.keys)).cloned().collect();
            merged.extend(user.into_iter().map(|mut u| { u.changed = true; u }));
            f.sets = vec![Set { name: "Your keys".into(), note: String::new(), binds: merged }];
        }
    }
    kinds.dedup();
    if let Some(k) = kinds.first() { f.kind = k.to_string(); }
    if f.sets.is_empty() {
        f.notes.push(if f.other.is_empty() { "No keybind files found. Many games keep keys inside their own data or online — the book can’t read those.".into() }
            else { "Found files that look like keybinds, but in a format the book can’t read yet.".into() });
    }
    f
}

/* =====================================================================================
   Commands: the user's list of games / apps
   ===================================================================================== */
static LIST: Lazy<Mutex<Vec<Value>>> = Lazy::new(|| Mutex::new(
    std::fs::read_to_string(util::data_file("gamekeys.json")).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v["games"].as_array().cloned()).unwrap_or_default()));
fn save(l: &[Value]) { let _ = util::write_atomic(&util::data_file("gamekeys.json"), json!({ "games": l }).to_string().as_bytes()); }

fn result_json(id: &str, f: &Found) -> Value {
    json!({ "id": id, "name": f.name, "kind": f.kind, "files": f.files, "other": f.other, "notes": f.notes, "at": util::now_ms(),
        "sets": f.sets.iter().map(|s| json!({ "name": s.name, "note": s.note, "binds": s.binds.iter().map(|b| b.json()).collect::<Vec<_>>() })).collect::<Vec<_>>() })
}

#[tauri::command]
pub fn gk_list() -> Value { json!(LIST.lock().map(|l| l.clone()).unwrap_or_default()) }

/// choose a game's (or app's) folder, read its keys and keep it in the list
#[tauri::command]
pub async fn gk_add(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("dialog")?;
    let d = app.dialog().file().set_title("Choose the game's or app's main folder");
    let Some(dir) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_folder()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(Value::Null) };
    if !dir.is_absolute() || !dir.is_dir() { return Ok(Value::Null); }
    if crate::games::is_broad_dir(&dir) && sc_channels(&dir).is_empty() { return Err("That folder holds more than one game — choose the game’s own folder".into()); }
    let d2 = dir.clone();
    let found = tauri::async_runtime::spawn_blocking(move || scan(&d2)).await.map_err(|e| e.to_string())?;
    let folder = dir.display().to_string();
    let mut l = LIST.lock().map_err(|_| "Busy")?;
    if let Some(g) = l.iter().find(|g| g["folder"].as_str().is_some_and(|x| x.eq_ignore_ascii_case(&folder))) {
        return Ok(json!({ "id": g["id"], "result": result_json(g["id"].as_str().unwrap_or(""), &found), "again": true }));
    }
    if l.len() >= 60 { return Err("The list is full (60 games)".into()); }
    let id = format!("g{:x}", util::now_ms());
    l.push(json!({ "id": id, "name": found.name.chars().take(60).collect::<String>(), "folder": folder, "kind": found.kind }));
    save(&l);
    Ok(json!({ "id": id, "result": result_json(&id, &found) }))
}
#[tauri::command]
pub fn gk_remove(id: String) -> Value {
    if let Ok(mut l) = LIST.lock() { l.retain(|g| g["id"] != id.as_str()); save(&l); }
    gk_list()
}
#[tauri::command]
pub fn gk_rename(id: String, name: String) -> Value {
    let n: String = name.trim().chars().filter(|c| !c.is_control()).take(60).collect();
    if let Ok(mut l) = LIST.lock() { if let Some(g) = l.iter_mut().find(|g| g["id"] == id.as_str()) { if !n.is_empty() { g["name"] = json!(n); save(&l); } } }
    gk_list()
}
/// read a game's keys again (after you changed them in the game)
#[tauri::command]
pub async fn gk_read(id: String) -> Result<Value, String> {
    let g = LIST.lock().ok().and_then(|l| l.iter().find(|g| g["id"] == id.as_str()).cloned()).ok_or("Not in the list")?;
    let folder = PathBuf::from(g["folder"].as_str().unwrap_or(""));
    if !folder.is_dir() { return Err(format!("The folder is gone: {}", folder.display())); }
    let found = tauri::async_runtime::spawn_blocking(move || scan(&folder)).await.map_err(|e| e.to_string())?;
    let mut r = result_json(&id, &found);
    r["name"] = g["name"].clone();
    Ok(r)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn star_citizen_formats() {
        let prof = r#"<profile version="1"><actionmap name="spaceship_movement" version="18" UILabel="@ui_CGSpaceFlightMovement">
            <action name="v_strafe_up" onPress="1" keyboard="space" gamepad=" " joystick="button9" UILabel="@ui_CIStrafeUp"/>
            <action name="v_eject" keyboard="ralt+y" UILabel="@ui_CIEject"/>
            <action name="v_boost" keyboard="lshift" mouse="mouse4"/>
            <action name="v_brake" keyboard="u+lshift"/>
            <action name="v_mfd"><keyboard><inputdata input="lbracket"/><inputdata input="rbracket"/></keyboard><gamepad ActivationMode="press" input="shoulderl+shoulderr"/></action>
            <action name="v_self_destruct" keyboard="backspace"/>
            </actionmap></profile>"#;
        let loc = read_localization("\u{feff}ui_CGSpaceFlightMovement=Flight - Movement\nui_CIStrafeUp,P=Strafe Up\nui_CIEject=Eject".as_bytes());
        let defs = sc_defaults(&from_xml(prof).unwrap(), &loc);
        assert_eq!(defs.len(), 6);
        assert_eq!(defs[0].label, "Strafe Up");
        assert_eq!(defs[0].map_label, "Flight - Movement");
        let user = r#"<ActionMaps version="1"><ActionProfiles profileName="default"><actionmap name="spaceship_movement">
            <action name="v_eject"><rebind input="kb1_lctrl+np_8"/></action>
            <action name="v_self_destruct"><rebind input="kb1_ "/></action>
            <action name="v_strafe_up"><rebind input="js2_button5"/></action></actionmap></ActionProfiles></ActionMaps>"#;
        let b = sc_merge(&defs, &sc_user(&from_xml(user).unwrap()));
        let find = |l: &str| b.iter().filter(|x| x.label == l).map(|x| (x.dev, x.keys.clone(), x.combo.clone(), x.changed)).collect::<Vec<_>>();
        assert_eq!(find("Strafe Up"), vec![("kb", "Space".into(), Some("Space".into()), false), ("joy", "Joystick 2 · Button 5".into(), None, true)]);
        assert_eq!(find("Eject"), vec![("kb", "Ctrl+Num8".into(), Some("Ctrl+Num8".into()), true)]);
        assert!(find("Self destruct").is_empty(), "unbound by the user");
        assert_eq!(find("Boost"), vec![("kb", "Left Shift".into(), None, false), ("mouse", "Mouse 4".into(), None, false)]);
        assert_eq!(find("Brake")[0].1, "Shift+U");
        assert_eq!(find("Mfd").len(), 3);
    }

    #[test]
    fn cryxml_roundtrip() {
        // <a x="1"><b y="2"/><c/></a> written as CryXmlB
        let strs = b"a\0x\x001\0b\0y\x002\0c\0".to_vec(); // offsets: a0 x2 1:4 b6 y8 2:10 c12
        let mut v = b"CryXmlB\0".to_vec();
        let (nn, cn, an) = (3u32, 2u32, 2u32);
        let np = 44u32; let cp = np + nn * 28; let ap = cp + cn * 4; let sp = ap + an * 8;
        for x in [0u32, np, nn, ap, an, cp, cn, sp, strs.len() as u32] { v.extend(x.to_le_bytes()); }
        let node = |tag: u32, ac: u16, cc: u16, parent: i32, fa: i32, fc: i32| {
            let mut n = vec![]; n.extend(tag.to_le_bytes()); n.extend(0u32.to_le_bytes()); n.extend(ac.to_le_bytes()); n.extend(cc.to_le_bytes());
            for x in [parent, fa, fc, 0] { n.extend(x.to_le_bytes()); } n
        };
        v.extend(node(0, 1, 2, -1, 0, 0)); v.extend(node(6, 1, 0, 0, 1, 0)); v.extend(node(12, 0, 0, 0, 0, 0));
        for x in [1i32, 2] { v.extend(x.to_le_bytes()); }
        for (k, val) in [(2u32, 4u32), (8, 10)] { v.extend(k.to_le_bytes()); v.extend(val.to_le_bytes()); }
        v.extend(strs);
        let n = from_cryxml(&v).unwrap();
        assert_eq!(n.tag, "a"); assert_eq!(n.a("x"), Some("1"));
        assert_eq!(n.kids.len(), 2); assert_eq!(n.kids[0].tag, "b"); assert_eq!(n.kids[0].a("y"), Some("2")); assert_eq!(n.kids[1].tag, "c");
    }

    #[test]
    fn other_formats() {
        let ue = "[/Script/Engine.InputSettings]\nActionMappings=(ActionName=\"CannonExit\",bShift=False,bCtrl=True,bAlt=False,bCmd=False,Key=Q)\n+ActionMappings=(ActionName=\"Fire\",Key=LeftMouseButton,GroupName=\"Combat\")\nAxisMappings=(AxisName=\"MoveForward\",Scale=-1.000000,Key=S)\nActionMappings=(ActionName=\"Jump\",bShift=False,Key=Gamepad_FaceButton_Bottom)";
        let b = read_ue_ini(ue);
        assert_eq!(b.iter().map(|x| x.keys.as_str()).collect::<Vec<_>>(), vec!["Ctrl+Q", "Mouse 1 (left)", "S", "Face button bottom"]);
        assert_eq!(b[2].label, "Move forward (back / reverse)");
        assert_eq!(b[1].group, "Combat");
        let ue3 = "Bindings=(Name=\"GBA_Jump\",Command=\"Jump\")\nBindings=(Name=\"SpaceBar\",Command=\"GBA_Jump\",Control=False,Shift=False,Alt=False)\nBindings=(Command=\"TRANSACTION UNDO\",Name=Z,Control=True)\nPCBindings=( Action=\"ThrottleForward\",\t\tKey=\"W\" )";
        let b = read_ue_ini(ue3);
        let ks: Vec<_> = b.iter().map(|x| (x.keys.as_str(), x.label.as_str())).collect();
        assert!(ks.contains(&("W", "Throttle forward")), "{ks:?}");
        assert!(ks.contains(&("Space", "Jump")), "{ks:?}");
        assert!(ks.contains(&("Ctrl+Z", "Transaction undo")), "{ks:?}");
        let src = "bind \"w\" \"+forward\"\nbind \"MOUSE1\" \"+attack\"\nbind kp_end slot1\nbind \"f\" \"<unbound>\"";
        let b = read_source(src);
        assert_eq!(b.iter().map(|x| (x.keys.as_str(), x.label.as_str())).collect::<Vec<_>>(), vec![("W", "Move forward"), ("Mouse 1 (left)", "Shoot"), ("Num1", "Weapon slot 1")]);
        let mc = "version:3700\nkey_key.jump:key.keyboard.space\nkey_key.attack:key.mouse.left\nkey_key.hotbar.1:key.keyboard.1\nkey_key.sneak:key.keyboard.left.shift\nkey_key.spectatorOutlines:key.keyboard.unknown";
        let b = read_minecraft(mc);
        assert_eq!(b.iter().map(|x| (x.keys.as_str(), x.label.as_str())).collect::<Vec<_>>(), vec![("Space", "Jump"), ("Mouse 1 (left)", "Attack"), ("1", "Hotbar 1"), ("Left Shift", "Sneak")]);
        let wow = "BINDINGMODE 0\nbind SHIFT-1 MULTIACTIONBAR1BUTTON1\nbind BUTTON3 TOGGLEAUTORUN\nbind CTRL-F MOVEFORWARD\nbind 2 ACTIONBUTTON2";
        let b = read_wow(wow);
        assert_eq!(b.iter().map(|x| (x.keys.as_str(), x.label.as_str())).collect::<Vec<_>>(), vec![("Shift+1", "Action bar 2 · button 1"), ("Mouse 3 (middle)", "Toggleautorun"), ("Ctrl+F", "Moveforward"), ("2", "Action bar 1 · button 2")]);
        let ed = r#"<Root PresetName="X"><YawLeftButton><Primary Device="Keyboard" Key="Key_A" /><Secondary Device="{NoDevice}" Key="" /></YawLeftButton>
            <PhotoCameraToggle_Buggy><Primary Device="Keyboard" Key="Key_Space"><Modifier Device="Keyboard" Key="Key_LeftControl" /><Modifier Device="Keyboard" Key="Key_LeftAlt" /></Primary></PhotoCameraToggle_Buggy>
            <FireButton><Primary Device="Mouse" Key="Mouse_1" /><Secondary Device="ThrustMasterHOTAS4" Key="Joy_1" /></FireButton></Root>"#;
        let b = read_elite(&from_xml(ed).unwrap());
        assert_eq!(b.iter().map(|x| (x.keys.as_str(), x.label.as_str(), x.group.as_str())).collect::<Vec<_>>(),
            vec![("A", "Yaw left", "Ship"), ("Ctrl+Alt+Space", "Photo camera toggle", "SRV"), ("Mouse 1 (left)", "Fire", "Ship"), ("ThrustMasterHOTAS4 · 1", "Fire", "Ship")]);
    }

    #[test]
    fn zip_reader() {
        // a normal zip (stored + deflate) made with flate2: the same code path Data.p4k uses, minus ZIP64 and encryption
        use std::io::Write;
        let dir = std::env::temp_dir().join(format!("twb-zip-{}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        let p = dir.join("t.zip");
        let files: [(&str, &[u8], u16); 2] = [("Data/Libs/Config/defaultProfile.xml", b"<profile><actionmap name='a'/></profile>", 8), ("Data/x.txt", b"hello", 0)];
        let mut out = vec![]; let mut cd = vec![];
        for (name, data, method) in files {
            let body = if method == 8 { let mut e = flate2::write::DeflateEncoder::new(vec![], flate2::Compression::default()); e.write_all(data).unwrap(); e.finish().unwrap() } else { data.to_vec() };
            let off = out.len() as u32;
            let mut h = vec![0x50, 0x4B, 0x03, 0x04, 20, 0, 0, 0]; h.extend(method.to_le_bytes()); h.extend([0u8; 8]);
            h.extend((body.len() as u32).to_le_bytes()); h.extend((data.len() as u32).to_le_bytes()); h.extend((name.len() as u16).to_le_bytes()); h.extend(0u16.to_le_bytes());
            h.extend(name.as_bytes()); out.extend(h); out.extend(&body);
            let mut c = vec![0x50, 0x4B, 0x01, 0x02, 20, 0, 20, 0, 0, 0]; c.extend(method.to_le_bytes()); c.extend([0u8; 8]);
            c.extend((body.len() as u32).to_le_bytes()); c.extend((data.len() as u32).to_le_bytes()); c.extend((name.len() as u16).to_le_bytes());
            c.extend([0u8; 8]); c.extend([0u8; 4]); c.extend(off.to_le_bytes()); c.extend(name.as_bytes()); cd.extend(c);
        }
        let cd_off = out.len() as u32; out.extend(&cd);
        let mut e = vec![0x50, 0x4B, 0x05, 0x06, 0, 0, 0, 0, 2, 0, 2, 0]; e.extend((cd.len() as u32).to_le_bytes()); e.extend(cd_off.to_le_bytes()); e.extend([0, 0]); out.extend(e);
        std::fs::write(&p, out).unwrap();
        let got = zip_extract(&p, &["data/libs/config/defaultprofile.xml", "data/x.txt"]).unwrap();
        assert_eq!(got["data/x.txt"], b"hello");
        assert!(String::from_utf8_lossy(&got["data/libs/config/defaultprofile.xml"]).contains("actionmap"));
        let _ = std::fs::remove_dir_all(&dir);
        // zstd + the AES path's padding trim
        let z = ruzstd::encoding::compress_to_vec(&b"zstd works"[..], ruzstd::encoding::CompressionLevel::Fastest);
        let mut v = vec![]; ruzstd::decoding::StreamingDecoder::new(&mut &z[..]).unwrap().read_to_end(&mut v).unwrap();
        assert_eq!(v, b"zstd works");
    }

    #[test]
    #[ignore]
    fn live_games() {
        let docs = docs();
        for f in [r"C:\Users\Hawkz\AppData\Local\Hogwarts Legacy", r"K:\Steam\steamapps\common\Counter-Strike Global Offensive", r"J:\SteamLibrary\steamapps\common\Elite Dangerous",
            r"J:\SteamLibrary\steamapps\common\killingfloor2", r"J:\SteamLibrary\steamapps\common\Hogwarts Legacy", r"C:\Program Files\Roberts Space Industries"] {
            let t = std::time::Instant::now();
            let r = scan(Path::new(f));
            println!("== {f} → {} [{}] sets {} files {:?} other {:?} notes {:?} in {:?}", r.name, r.kind, r.sets.len(), r.files, r.other, r.notes, t.elapsed());
            for s in &r.sets { println!("   set {} ({} binds) {}", s.name, s.binds.len(), s.note); for b in s.binds.iter().take(6) { println!("      {:<22} {:<5} {} / {} {}", b.keys, b.dev, b.label, b.group, if b.changed { "(changed)" } else { "" }); } }
        }
        let _ = docs;
    }
}
