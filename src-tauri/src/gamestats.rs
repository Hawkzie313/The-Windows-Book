//! Gaming → the stats a game itself keeps on this PC, for every game the user adds.
//! The book looks for them by itself when a game is opened:
//!   • Steam games (also ones added as a program from a Steam folder): Steam's own
//!     local copy of the game's stats and achievements (appcache\stats\*.bin)
//!   • Star Citizen: its log files (scstats.rs)
//!   • World of Warcraft: the characters on each realm (WTF folder)
//! Everything is read as it is, nothing is guessed. A game that keeps nothing
//! on the PC says so.
//!
//! Every source gives back "sections": { title, tiles: [[label, value, sub]], lists: [{ title, items: [[text, value]] }], note }

use serde_json::{json, Map, Value};
use std::path::{Path, PathBuf};

/* ---------- Steam's binary KeyValues ---------- */

/// Steam's binary .bin format → JSON objects. None when the file is damaged.
pub fn binary_kv(b: &[u8]) -> Option<Value> {
    fn cstr(b: &[u8], i: &mut usize) -> Option<String> {
        let end = b.get(*i..)?.iter().position(|&c| c == 0)? + *i;
        let s = String::from_utf8_lossy(&b[*i..end]).to_string();
        *i = end + 1;
        Some(s)
    }
    fn take<const N: usize>(b: &[u8], i: &mut usize) -> Option<[u8; N]> {
        let a: [u8; N] = b.get(*i..*i + N)?.try_into().ok()?;
        *i += N;
        Some(a)
    }
    fn obj(b: &[u8], i: &mut usize, depth: u32) -> Option<Map<String, Value>> {
        if depth > 32 { return None; }
        let mut m = Map::new();
        loop {
            let Some(&t) = b.get(*i) else { return Some(m) };
            *i += 1;
            if t == 8 || t == 11 { return Some(m); }
            let k = cstr(b, i)?;
            let v = match t {
                0 => Value::Object(obj(b, i, depth + 1)?),
                1 => json!(cstr(b, i)?),
                2 => json!(i32::from_le_bytes(take::<4>(b, i)?)),
                3 => json!(f32::from_le_bytes(take::<4>(b, i)?) as f64),
                4 | 6 => json!(u32::from_le_bytes(take::<4>(b, i)?)),
                7 => json!(u64::from_le_bytes(take::<8>(b, i)?)),
                10 => json!(i64::from_le_bytes(take::<8>(b, i)?)),
                _ => return None,
            };
            m.insert(k, v);
        }
    }
    let mut i = 0;
    obj(b, &mut i, 0).map(Value::Object)
}

pub(crate) fn steam_root() -> Option<PathBuf> {
    use winreg::enums::HKEY_CURRENT_USER;
    let p: String = winreg::RegKey::predef(HKEY_CURRENT_USER).open_subkey(r"Software\Valve\Steam").ok()?.get_value("SteamPath").ok()?;
    let p = PathBuf::from(p.replace('/', "\\"));
    p.join("appcache").is_dir().then_some(p)
}

/// a game in a Steam library folder (…\steamapps\common\<dir>\…) → its Steam app id
pub fn steam_appid_of(exe: &str) -> Option<String> {
    let mut p = Path::new(exe).parent();
    while let Some(d) = p {
        let parent = d.parent()?;
        if parent.file_name().is_some_and(|n| n.eq_ignore_ascii_case("common")) {
            let lib = parent.parent()?; // …\steamapps
            let dir = d.file_name()?.to_string_lossy().to_lowercase();
            for e in std::fs::read_dir(lib).ok()?.flatten() {
                let n = e.file_name().to_string_lossy().to_string();
                let Some(id) = n.strip_prefix("appmanifest_").and_then(|x| x.strip_suffix(".acf")) else { continue };
                let txt = std::fs::read_to_string(e.path()).unwrap_or_default();
                if vdf_value(&txt, "installdir").is_some_and(|v| v.to_lowercase() == dir) { return Some(id.to_string()); }
            }
            return None;
        }
        p = d.parent();
    }
    None
}
/// "key"  "value" in a text .vdf / .acf (first match)
fn vdf_value(txt: &str, key: &str) -> Option<String> {
    let k = format!("\"{}\"", key.to_lowercase());
    txt.lines().find_map(|l| {
        let t = l.trim();
        if !t.to_lowercase().starts_with(&k) { return None; }
        let rest = t[k.len()..].trim();
        Some(rest.trim_matches('"').to_string())
    })
}
/// Steam accounts on this PC, the last one signed in first (32-bit account ids)
pub(crate) fn steam_accounts(root: &Path) -> Vec<u64> {
    let txt = std::fs::read_to_string(root.join("config").join("loginusers.vdf")).unwrap_or_default();
    let mut v: Vec<(u64, u64)> = vec![];
    let mut cur: Option<u64> = None;
    for l in txt.lines() {
        let t = l.trim().trim_matches('"');
        if t.len() == 17 && t.starts_with("7656") && t.bytes().all(|b| b.is_ascii_digit()) {
            if let Ok(id) = t.parse::<u64>() { cur = Some(id); v.push((id.saturating_sub(76_561_197_960_265_728), 0)); }
        } else if let (Some(_), Some(last)) = (cur, v.last_mut()) {
            let low = l.trim().to_lowercase();
            if low.starts_with("\"timestamp\"") { last.1 = low.rsplit('"').nth(1).and_then(|x| x.parse().ok()).unwrap_or(0); }
            if low.starts_with("\"mostrecent\"") && low.contains("\"1\"") { last.1 = u64::MAX; }
        }
    }
    v.sort_by(|a, b| b.1.cmp(&a.1));
    v.into_iter().map(|x| x.0).collect()
}

/// the Steam account used on this PC (32-bit number)
pub fn steam_me() -> Option<u64> { steam_accounts(&steam_root()?).first().copied().filter(|x| *x > 0) }

pub(crate) fn english(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Object(m) => m.get("english").or_else(|| m.values().next()).map(english).unwrap_or_default(),
        _ => String::new(),
    }
}
/// "monstersKilled" → "Monsters killed"; None for names that mean nothing ("stat_12", "achievement_stat_6")
pub(crate) fn pretty(name: &str) -> Option<String> {
    let low = name.to_lowercase();
    let digits_only = low.trim_start_matches("ach").trim_start_matches("ievement").trim_start_matches('_')
        .trim_start_matches("stat").trim_start_matches('_').bytes().all(|b| b.is_ascii_digit());
    if low.contains("achievement_stat") || digits_only || low.len() < 3 { return None; }
    let mut out = String::new();
    let mut prev_lower = false;
    for c in name.trim_start_matches("STAT_").trim_start_matches("stat_").chars() {
        if c == '_' || c == '.' { out.push(' '); prev_lower = false; continue; }
        if c.is_uppercase() && prev_lower { out.push(' '); }
        prev_lower = c.is_lowercase() || c.is_ascii_digit();
        out.push(c);
    }
    let out = out.split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase();
    let mut ch = out.chars();
    ch.next().map(|f| f.to_uppercase().collect::<String>() + ch.as_str())
}
pub(crate) fn num(v: &Value) -> Option<f64> { v.as_f64().or_else(|| v.as_str().and_then(|s| s.parse().ok())) }

/// Steam's local stats for one game: schema (names) + this user's values
pub fn steam_sections(schema: &Value, user: &Value) -> Vec<Value> {
    let Some(stats) = schema.as_object().and_then(|m| m.values().next()).and_then(|a| a.get("stats")).and_then(Value::as_object) else { return vec![] };
    let cache = user.get("cache").cloned().unwrap_or(Value::Null);
    let mut tiles = vec![];
    let mut numbers: Vec<(String, f64)> = vec![];
    let (mut total, mut got) = (0, 0);
    let mut recent: Vec<(i64, String, String)> = vec![];
    for (id, st) in stats {
        let ty = st.get("type").map(|t| t.as_str().map(|s| s.to_uppercase()).unwrap_or_else(|| t.to_string())).unwrap_or_default();
        let mine = cache.get(id);
        if ty == "ACHIEVEMENTS" || ty == "4" || ty == "5" {
            let bits = mine.and_then(|m| m.get("data")).and_then(num).unwrap_or(0.0) as u64;
            let times = mine.and_then(|m| m.get("AchievementTimes"));
            for (bit, a) in st.get("bits").and_then(Value::as_object).into_iter().flatten() {
                let Ok(n) = bit.parse::<u32>() else { continue };
                total += 1;
                if n < 64 && bits & (1u64 << n) != 0 {
                    got += 1;
                    let when = times.and_then(|t| t.get(bit)).and_then(num).unwrap_or(0.0) as i64;
                    let disp = a.get("display").cloned().unwrap_or(Value::Null);
                    let name = english(disp.get("name").unwrap_or(&Value::Null));
                    let name = if name.is_empty() { pretty(a.get("name").and_then(Value::as_str).unwrap_or("")).unwrap_or_default() } else { name };
                    if !name.is_empty() { recent.push((when, name, english(disp.get("desc").unwrap_or(&Value::Null)))); }
                }
            }
        } else if matches!(ty.as_str(), "INT" | "FLOAT" | "AVGRATE" | "1" | "2" | "3") {
            let Some(raw) = mine.and_then(|m| m.get("data")) else { continue };
            let mut v = num(raw).unwrap_or(0.0);
            if (ty == "FLOAT" || ty == "2" || ty == "AVGRATE" || ty == "3") && raw.is_i64() { v = f32::from_bits(v as i64 as u32) as f64; }
            if !v.is_finite() || v == 0.0 { continue; }
            let disp = english(st.get("display").and_then(|d| d.get("name")).unwrap_or(&Value::Null));
            let label = if !disp.trim().is_empty() { Some(disp) } else { pretty(st.get("name").and_then(Value::as_str).unwrap_or("")) };
            if let Some(l) = label { numbers.push((l, (v * 100.0).round() / 100.0)); }
        }
    }
    let mut out = vec![];
    if total > 0 {
        tiles.push(json!(["Achievements", format!("{got} of {total}"), format!("{}%", (got as f64 / total as f64 * 100.0).round())]));
        recent.sort_by(|a, b| b.0.cmp(&a.0));
        if let Some(r) = recent.first().filter(|r| r.0 > 0) { tiles.push(json!(["Latest achievement", r.1, chrono::DateTime::from_timestamp(r.0, 0).map(|d| d.format("%d %b %Y").to_string()).unwrap_or_default()])); }
    }
    numbers.sort_by(|a, b| a.0.cmp(&b.0));
    let mut lists = vec![];
    if !numbers.is_empty() { lists.push(json!({ "title": "The game’s own counters", "items": numbers.iter().take(40).map(|(l, v)| json!([l, v])).collect::<Vec<_>>() })); }
    if !recent.is_empty() {
        lists.push(json!({ "title": "Achievements unlocked, newest first", "items": recent.iter().take(10).map(|r| json!([
            if r.2.is_empty() { r.1.clone() } else { format!("{} — {}", r.1, r.2) },
            chrono::DateTime::from_timestamp(r.0, 0).filter(|_| r.0 > 0).map(|d| d.format("%d %b %Y").to_string()).unwrap_or_default()
        ])).collect::<Vec<_>>() }));
    }
    if !tiles.is_empty() || !lists.is_empty() {
        out.push(json!({ "title": "From Steam", "tiles": tiles, "lists": lists, "note": "Steam’s own copy on this PC; it updates when Steam syncs after you play." }));
    }
    out
}

fn steam_for(appid: &str) -> Vec<Value> {
    if appid.is_empty() || !appid.bytes().all(|b| b.is_ascii_digit()) { return vec![]; }
    let Some(root) = steam_root() else { return vec![] };
    let dir = root.join("appcache").join("stats");
    let Some(schema) = std::fs::read(dir.join(format!("UserGameStatsSchema_{appid}.bin"))).ok().and_then(|b| binary_kv(&b)) else { return vec![] };
    let user = steam_accounts(&root).into_iter()
        .find_map(|acc| std::fs::read(dir.join(format!("UserGameStats_{acc}_{appid}.bin"))).ok())
        .and_then(|b| binary_kv(&b)).unwrap_or(Value::Null);
    steam_sections(&schema, &user)
}

/* ---------- World of Warcraft ---------- */

fn wow_root(exe: &str) -> Option<PathBuf> {
    let d = Path::new(exe).parent()?;
    let name = Path::new(exe).file_name()?.to_string_lossy().to_lowercase();
    (name.starts_with("wow") && d.join("WTF").join("Account").is_dir()).then(|| d.to_path_buf())
}
fn wow_sections(dir: &Path) -> Vec<Value> {
    let mut items: Vec<(String, String, i64)> = vec![];
    let mut realms = std::collections::BTreeSet::new();
    for acc in std::fs::read_dir(dir.join("WTF").join("Account")).into_iter().flatten().flatten() {
        if !acc.path().is_dir() { continue; }
        for realm in std::fs::read_dir(acc.path()).into_iter().flatten().flatten() {
            let rn = realm.file_name().to_string_lossy().to_string();
            if !realm.path().is_dir() || rn == "SavedVariables" || rn == "*" { continue; }
            for ch in std::fs::read_dir(realm.path()).into_iter().flatten().flatten() {
                if !ch.path().is_dir() { continue; }
                let last = std::fs::read_dir(ch.path()).into_iter().flatten().flatten()
                    .filter_map(|f| f.metadata().ok()?.modified().ok())
                    .chain(std::fs::read_dir(ch.path().join("SavedVariables")).into_iter().flatten().flatten().filter_map(|f| f.metadata().ok()?.modified().ok()))
                    .max().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs() as i64).unwrap_or(0);
                realms.insert(rn.clone());
                items.push((ch.file_name().to_string_lossy().to_string(), rn.clone(), last));
            }
        }
    }
    if items.is_empty() { return vec![]; }
    items.sort_by(|a, b| b.2.cmp(&a.2));
    let date = |t: i64| chrono::DateTime::from_timestamp(t, 0).filter(|_| t > 0).map(|d| d.format("%d %b %Y").to_string()).unwrap_or_default();
    vec![json!({
        "title": "Your characters",
        "tiles": [["Characters", items.len().to_string(), ""], ["Realms", realms.len().to_string(), ""], ["Played last", items[0].0.clone(), date(items[0].2)]],
        "lists": [{ "title": "Characters, last played first", "items": items.iter().take(30).map(|(c, r, t)| json!([format!("{c} · {r}"), date(*t)])).collect::<Vec<_>>() }],
        "note": "Read from the game’s WTF folder. Levels and /played time are kept on Blizzard’s servers, not on this PC."
    })]
}

/* ---------- Star Citizen → sections ---------- */

fn date_ms(ms: i64) -> String { chrono::DateTime::from_timestamp_millis(ms).filter(|_| ms > 0).map(|d| d.format("%d %b %Y").to_string()).unwrap_or_default() }
fn dur_min(m: i64) -> String { if m >= 60 { format!("{}h {:02}m", m / 60, m % 60) } else { format!("{m} min") } }
fn spaced(n: u64) -> String { n.to_string().as_bytes().rchunks(3).rev().map(|c| std::str::from_utf8(c).unwrap_or("")).collect::<Vec<_>>().join(" ") }
fn pairs(v: &Value, suffix: &str) -> Vec<Value> {
    v.as_array().cloned().unwrap_or_default().iter().map(|x| json!([x[0].as_str().unwrap_or("").replace('_', " "), format!("{}{suffix}", x[1])])).collect()
}

fn sc_sections(t: &Value) -> Vec<Value> {
    let n = |k: &str| t[k].as_u64().unwrap_or(0);
    let tile = |a: &str, b: String, c: String| json!([a, b, c]);
    let kd = t["kd"].as_f64().map(|x| format!("{x:.2}")).unwrap_or_else(|| if n("pvp") + n("fpsPvp") > 0 { "∞".into() } else { "—".into() });
    let actor = t["actorLogged"].as_bool() == Some(true);
    let mut out = vec![];
    out.push(json!({ "title": format!("Star Citizen{}", t["handle"].as_str().filter(|h| !h.is_empty()).map(|h| format!(" · {h}")).unwrap_or_default()),
        "tiles": [
            tile("Logged time", format!("{:.1} h", t["hours"].as_f64().unwrap_or(0.0)), format!("{} sessions", n("sessions"))),
            tile("Active days", n("days").to_string(), format!("{} – {}", date_ms(t["first"].as_i64().unwrap_or(0)), date_ms(t["last"].as_i64().unwrap_or(0)))),
            tile("Average session", dur_min(t["avgMin"].as_f64().unwrap_or(0.0) as i64), String::new()),
            tile("Longest session", dur_min(t["longestMin"].as_i64().unwrap_or(0)), String::new()),
            tile("Game versions", n("versions").to_string(), t["version"].as_str().unwrap_or("").to_string()),
            tile("Crashes", n("crashes").to_string(), if n("sessions") > 0 { format!("{:.1}% of sessions", n("crashes") as f64 * 100.0 / n("sessions") as f64) } else { String::new() }),
        ],
        "lists": [],
        "note": format!("Read from {} log files on this PC (Game.log and logbackups).", n("logs")) }));
    let mut combat = vec![
        tile("Ship kills · NPC", n("pve").to_string(), "PvE".into()),
        tile("Ship kills · players", n("pvp").to_string(), "PvP".into()),
    ];
    if actor {
        combat.push(tile("On-foot kills · NPC", n("fpsPve").to_string(), "PvE".into()));
        combat.push(tile("On-foot kills · players", n("fpsPvp").to_string(), "PvP".into()));
        combat.push(tile("Killed by players", n("diedPlayer").to_string(), String::new()));
        combat.push(tile("Killed by NPCs", n("diedNpc").to_string(), String::new()));
        combat.push(tile("Died by accident", n("diedOther").to_string(), "falls, crashes, suicide".into()));
    }
    combat.extend([
        tile("PvP K/D", kd, "kills ÷ deaths to players".into()),
        tile("Kills per hour", t["killsPerHour"].as_f64().map(|x| format!("{x:.2}")).unwrap_or("—".into()), String::new()),
        tile("Ships lost to players", n("lostPlayer").to_string(), String::new()),
        tile("Ships lost to NPCs", n("lostNpc").to_string(), String::new()),
        tile("Ships lost by accident", n("lostAccident").to_string(), "crashes and self-destructs".into()),
        tile("Downed", n("downed").to_string(), "emergency services called".into()),
        tile("CrimeStat raised", n("crime").to_string(), "times".into()),
    ]);
    out.push(json!({ "title": "Combat", "tiles": combat, "lists": [],
        "note": if actor { "Kills and deaths come from the game’s own death records." } else { "These game versions don’t log on-foot kills or your character’s deaths (no Actor Death records), so only ship fights are counted." } }));
    let mut lists = vec![];
    if !pairs(&t["contracts"], "").is_empty() { lists.push(json!({ "title": "Most completed contracts", "items": pairs(&t["contracts"], "×") })); }
    out.push(json!({ "title": "Missions & money", "tiles": [
            tile("Contracts accepted", n("accepted").to_string(), String::new()),
            tile("Missions completed", n("done").to_string(), format!("{} different contracts", n("contractsN"))),
            tile("Missions abandoned", n("abandoned").to_string(), format!("{} failed", n("failed"))),
            tile("aUEC rewards", spaced(n("auec")), "mission payouts".into()),
        ], "lists": lists }));
    let mut lists = vec![];
    if !pairs(&t["places"], "").is_empty() { lists.push(json!({ "title": "Places you visited most", "items": pairs(&t["places"], "×") })); }
    if !pairs(&t["quantum"], "").is_empty() { lists.push(json!({ "title": "Favourite quantum destinations", "items": pairs(&t["quantum"], "×") })); }
    out.push(json!({ "title": "Travel", "tiles": [
            tile("Places visited", n("placesN").to_string(), "different locations".into()),
            tile("Quantum jumps planned", t["quantum"].as_array().map(|a| a.iter().map(|x| x[1].as_u64().unwrap_or(0)).sum::<u64>()).unwrap_or(0).to_string(), "top 10 destinations".into()),
        ], "lists": lists }));
    let ships = pairs(&t["ships"], "×");
    out.push(json!({ "title": "Ships", "tiles": [
            tile("Ships & vehicles owned", if n("owned") > 0 { n("owned").to_string() } else { "—".into() }, "pledged and bought, from the hangar list".into()),
            tile("Ships called from ASOP", n("spawns").to_string(), String::new()),
            tile("Different ships flown", t["ships"].as_array().map(|a| a.len()).unwrap_or(0).to_string(), String::new()),
        ], "lists": if ships.is_empty() { json!([]) } else { json!([{ "title": "Your ships flown (times you boarded)", "items": ships }]) } }));
    out.push(json!({ "title": "Your setup", "tiles": [
            tile("CPU", t["cpu"].as_str().unwrap_or("—").to_string(), String::new()),
            tile("Graphics card", t["gpu"].as_str().unwrap_or("—").to_string(), String::new()),
            tile("Screen", t["display"].as_str().unwrap_or("—").to_string(), String::new()),
            tile("Key rebinds", n("rebinds").to_string(), "in your control profile".into()),
            tile("Saved characters", n("characters").to_string(), ".chf files".into()),
        ], "lists": [] }));
    out
}

/* ---------- servers ---------- */

/// Star Citizen: the public RSI citizen page (no sign-in needed)
async fn rsi_profile(handle: &str) -> Option<Value> {
    if handle.is_empty() || handle.len() > 40 || !handle.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-') { return None; }
    let r = crate::util::HTTP.get(format!("https://robertsspaceindustries.com/en/citizens/{handle}")).send().await.ok()?;
    if !r.status().is_success() { return None; }
    let html = r.text().await.ok()?;
    if html.len() > 2_000_000 { return None; }
    let clean = |s: &str| s.split_whitespace().collect::<Vec<_>>().join(" ").replace("&amp;", "&").replace("&#039;", "’").replace("&quot;", "\"");
    let mut tiles = vec![];
    let mut rest = html.as_str();
    while let Some(i) = rest.find("<span class=\"label\">") {
        rest = &rest[i + 20..];
        let Some(j) = rest.find("</span>") else { break };
        let label = clean(&rest[..j]);
        let after = &rest[j..];
        let Some(k) = after.find("<strong class=\"value") else { continue };
        if k > 120 { continue; }
        let v = &after[k..];
        let (Some(a), Some(b)) = (v.find('>'), v.find("</strong>")) else { continue };
        let value = clean(&v[a + 1..b]);
        if !label.is_empty() && !value.is_empty() && value.len() < 80 && !tiles.iter().any(|t: &Value| t[0] == label.as_str()) { tiles.push(json!([label, value, ""])); }
    }
    if let Some(i) = html.find("Main organization") {
        let part = &html[i..(i + 3000).min(html.len())];
        if let Some(org) = part.find("class=\"value data").and_then(|a| part[a..].find('>').map(|b| a + b + 1)).and_then(|s| part[s..].find('<').map(|e| clean(&part[s..s + e]))) {
            if !org.is_empty() { tiles.push(json!(["Main organization", org, ""])); }
        }
    }
    if tiles.is_empty() { return None; }
    Some(json!({ "title": "Online · RSI citizen record", "tiles": tiles, "lists": [], "note": "From your public page on robertsspaceindustries.com." }))
}

/// Steam: public achievements from the Steam Community (only when the profile is public)
async fn steam_online(appid: &str) -> Option<Value> {
    let root = steam_root()?;
    let acc = *steam_accounts(&root).first()?;
    let id64 = acc + 76_561_197_960_265_728;
    let r = crate::util::HTTP.get(format!("https://steamcommunity.com/profiles/{id64}/stats/{appid}/achievements/?xml=1&l=english")).send().await.ok()?;
    let x = r.text().await.ok()?;
    if x.len() > 3_000_000 || !x.contains("<achievement") { return None; }
    let total = x.matches("<achievement ").count();
    let got = x.matches("<achievement closed=\"1\"").count();
    if total == 0 { return None; }
    Some(json!({ "title": "Online · Steam Community", "tiles": [["Achievements", format!("{got} of {total}"), format!("{}%", (got as f64 * 100.0 / total as f64).round())]], "lists": [], "note": "From your public Steam profile." }))
}

/// hours in `spans` ([start, end] ms) that lie before `before` (ms)
pub fn hours_before(spans: &Value, before: i64) -> f64 {
    spans.as_array().into_iter().flatten().map(|s| {
        let (a, b) = (s[0].as_i64().unwrap_or(0), s[1].as_i64().unwrap_or(0));
        (b.min(before) - a).max(0) as f64 / 3_600_000.0
    }).sum()
}

/// the stats a game keeps on this PC, as sections (empty = nothing found).
/// `book_start` (ms): when the book started counting this game; logs from before then become "pre-book" hours.
pub fn local_for(g: &Value, book_start: i64) -> Value {
    let s = |k: &str| g.get(k).and_then(Value::as_str).unwrap_or("");
    let mut out: Vec<Value> = vec![];
    let mut source = "";
    let mut handle = String::new();
    let mut pre_book = Value::Null;
    let mut found = Value::Null;
    if let Some(root) = crate::scstats::sc_root(s("name"), s("exe"), s("folder")) {
        let t = crate::scstats::stats_for(&root);
        handle = t["handle"].as_str().unwrap_or("").to_string();
        pre_book = json!((hours_before(&t["spans"], book_start) * 10.0).round() / 10.0);
        found = t["hours"].clone();
        out.extend(sc_sections(&t));
        source = "Star Citizen logs";
    }
    let appid = if s("kind") == "steam" { s("appid").to_string() } else { steam_appid_of(s("exe")).unwrap_or_default() };
    if !appid.is_empty() {
        let st = steam_for(&appid);
        if !st.is_empty() && source.is_empty() { source = "Steam"; }
        out.extend(st);
    }
    if let Some(d) = wow_root(s("exe")) {
        out.extend(wow_sections(&d));
        if source.is_empty() { source = "WTF folder"; }
    }
    let low = s("name").to_lowercase();
    if low.contains("last epoch") {
        let x = dirs::home_dir().map(|h| crate::gameprof::last_epoch(&h.join(r"AppData\LocalLow\Eleventh Hour Games\Last Epoch\Saves"))).unwrap_or_default();
        if !x.is_empty() { source = "its saves"; out.splice(0..0, x); }
    }
    if low.starts_with("minecraft") {
        let x = dirs::config_dir().map(|h| crate::gameprof::minecraft(&h.join(".minecraft"))).unwrap_or_default();
        if !x.is_empty() { source = "its worlds"; out.splice(0..0, x); }
    }
    json!({ "sections": out, "source": source, "appid": appid, "handle": handle, "preBook": pre_book, "found": found })
}

/// local stats plus what the game's servers say
pub async fn full_for(g: Value, book_start: i64) -> Value {
    let g2 = g.clone();
    let mut v = tauri::async_runtime::spawn_blocking(move || local_for(&g2, book_start)).await.unwrap_or_else(|_| json!({ "sections": [] }));
    let mut online = vec![];
    if let Some(h) = v["handle"].as_str().filter(|h| !h.is_empty()) { if let Some(x) = rsi_profile(h).await { online.push(x); } }
    let appid = v["appid"].as_str().unwrap_or("").to_string();
    let has_local_steam = v["sections"].as_array().is_some_and(|a| a.iter().any(|x| x["title"] == "From Steam"));
    if !appid.is_empty() && !has_local_steam { if let Some(x) = steam_online(&appid).await { online.push(x); } }
    v["online"] = json!(!online.is_empty());
    if let Some(a) = v["sections"].as_array_mut() { a.extend(online); }
    v["at"] = json!(crate::util::now_ms());
    v
}

#[cfg(test)]
mod tests {
    use super::*;

    fn kv(parts: &[(u8, &str, Vec<u8>)]) -> Vec<u8> {
        let mut b = vec![];
        for (t, k, v) in parts { b.push(*t); b.extend_from_slice(k.as_bytes()); b.push(0); b.extend_from_slice(v); }
        b
    }
    #[test]
    fn reads_binary_kv() {
        let mut inner = kv(&[(2, "data", 5i32.to_le_bytes().to_vec()), (1, "name", b"hi\0".to_vec())]);
        inner.push(8);
        let mut b = kv(&[(0, "cache", vec![])]);
        b.extend(kv(&[(0, "1", vec![])]));
        b.extend(inner);
        b.push(8); b.push(8); b.push(8);
        let v = binary_kv(&b).unwrap();
        assert_eq!(v["cache"]["1"]["data"], json!(5));
        assert_eq!(v["cache"]["1"]["name"], json!("hi"));
        assert!(binary_kv(&[0, b'x']).is_none());
    }
    #[test]
    fn steam_stats_and_achievements() {
        let schema = json!({ "440900": { "stats": {
            "1": { "type": "ACHIEVEMENTS", "bits": {
                "0": { "name": "ACH_Level10", "display": { "name": { "english": "Level 10" }, "desc": { "english": "Reach level 10" } } },
                "1": { "name": "ACH_Level20", "display": { "name": { "english": "Level 20" } } },
                "2": { "name": "ACH_Level30", "display": { "name": { "english": "Level 30" } } } } },
            "5": { "type": "INT", "name": "monstersKilled", "display": { "name": "" } },
            "6": { "type": "INT", "name": "achievement_stat_6", "display": { "name": "" } },
            "7": { "type": "FLOAT", "name": "distance", "display": { "name": "Distance walked" } } } } });
        let user = json!({ "cache": { "1": { "data": 5, "AchievementTimes": { "0": 1700000000, "2": 1710000000 } },
            "5": { "data": 321 }, "6": { "data": 9 }, "7": { "data": 2.5 } } });
        let s = steam_sections(&schema, &user);
        let t = &s[0]["tiles"];
        assert_eq!(t[0][1], json!("2 of 3"));
        assert_eq!(t[1][1], json!("Level 30"));
        let counters = &s[0]["lists"][0]["items"];
        assert_eq!(counters.as_array().unwrap().len(), 2);   // the nameless achievement_stat is left out
        assert!(counters.as_array().unwrap().iter().any(|x| x[0] == "Monsters killed" && x[1] == 321.0));
        assert_eq!(pretty("stat_12"), None);
        assert_eq!(pretty("TotalKills").as_deref(), Some("Total kills"));
    }
}

#[cfg(test)]
mod real_pc {
    /// prints what this PC's added games give (cargo test real_games -- --ignored --nocapture)
    #[test]
    #[ignore]
    fn real_games() {
        let txt = std::fs::read_to_string(crate::util::data_file("games.json")).unwrap();
        let v: serde_json::Value = serde_json::from_str(&txt).unwrap();
        let list = v.get("games").cloned().unwrap_or(v);
        for g in list.as_array().unwrap() {
            let t = std::time::Instant::now();
            let r = super::local_for(g, i64::MAX);
            println!("== {} ({} ms) source={}\n{}", g["name"], t.elapsed().as_millis(), r["source"], serde_json::to_string_pretty(&r["sections"]).unwrap().chars().take(30000).collect::<String>());
        }
    }
}

#[cfg(test)]
mod online {
    /// cargo test rsi_live -- --ignored --nocapture
    #[test]
    #[ignore]
    fn rsi_live() {
        let v = tauri::async_runtime::block_on(super::rsi_profile("Hawkzy313"));
        println!("{}", serde_json::to_string_pretty(&v).unwrap());
        assert!(v.is_some());
    }
}
