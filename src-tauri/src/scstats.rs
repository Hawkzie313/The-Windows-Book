//! Gaming → a game's own stats, read from the game's log files on this PC.
//! Today: Star Citizen (Game.log and logbackups\*.log in LIVE / PTU / …).
//!
//! Only what the logs really record is counted. Star Citizen logs every ship that
//! is destroyed (who owned it, who destroyed it and why), every mission's end, aUEC
//! rewards, CrimeStat changes and the ships whose comms you join. It does NOT log
//! on-foot kills or your own deaths, so those are never guessed.
//! Old log files never change, so each is read once and its numbers are kept in
//! sc-stats.json; only the current Game.log is read again when it grows.

use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const CACHE: &str = "sc-stats.json";
const FORMAT: u32 = 2;
const CHANNELS: [&str; 5] = ["LIVE", "PTU", "EPTU", "HOTFIX", "TECH-PREVIEW"];

/// what one log file says
#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
pub struct FileStats {
    pub handle: String,
    pub start: i64,
    pub end: i64,
    pub pve: u32,
    pub pvp: u32,
    pub lost_player: u32,
    pub lost_npc: u32,
    pub lost_accident: u32,
    pub done: u32,
    pub abandoned: u32,
    pub failed: u32,
    pub accepted: u32,
    pub auec: u64,
    pub crime: u32,
    pub downed: u32,
    pub ships: BTreeMap<String, u32>,
}

#[derive(Serialize, Deserialize, Default)]
struct Cache {
    format: u32,
    files: HashMap<String, (u64, i64, FileStats)>, // path → (size, modified, stats)
}

static BUSY: Lazy<Mutex<()>> = Lazy::new(|| Mutex::new(()));

/// Is this game Star Citizen? Then its install root (the folder that holds LIVE, PTU, …).
pub fn sc_root(name: &str, exe: &str, folder: &str) -> Option<PathBuf> {
    let looks = |s: &str| { let l = s.to_lowercase().replace(' ', ""); l.contains("starcitizen") || l.contains("rsilauncher") };
    if !looks(name) && !looks(exe) && !looks(folder) { return None; }
    for start in [exe, folder].into_iter().filter(|s| !s.is_empty()) {
        let mut p = Some(Path::new(start));
        while let Some(d) = p {
            if CHANNELS.iter().any(|c| d.join(c).join("Game.log").is_file()) { return Some(d.to_path_buf()); }
            if d.join("StarCitizen").is_dir() && CHANNELS.iter().any(|c| d.join("StarCitizen").join(c).join("Game.log").is_file()) { return Some(d.join("StarCitizen")); }
            p = d.parent();
        }
    }
    // the usual places
    for drive in b'C'..=b'Z' {
        for sub in [r"Star Citizen\StarCitizen", r"Program Files\Roberts Space Industries\StarCitizen", r"Roberts Space Industries\StarCitizen", r"Games\Star Citizen\StarCitizen", r"Games\StarCitizen"] {
            let d = PathBuf::from(format!("{}:\\{sub}", drive as char));
            if CHANNELS.iter().any(|c| d.join(c).join("Game.log").is_file()) { return Some(d); }
        }
    }
    None
}

fn log_files(root: &Path) -> Vec<PathBuf> {
    let mut v = vec![];
    for c in CHANNELS {
        let d = root.join(c);
        if d.join("Game.log").is_file() { v.push(d.join("Game.log")); }
        if let Ok(rd) = std::fs::read_dir(d.join("logbackups")) {
            for e in rd.flatten() {
                let p = e.path();
                if p.extension().is_some_and(|x| x.eq_ignore_ascii_case("log")) && p.is_file() { v.push(p); }
            }
        }
    }
    v
}

/* ---------- reading one log ---------- */

fn time_of(line: &str) -> Option<i64> {
    let t = line.get(1..25)?;
    chrono::DateTime::parse_from_rfc3339(t).ok().map(|d| d.timestamp_millis())
}
/// text between `start` and the next `end`, after `from`
fn between<'a>(s: &'a str, start: &str, end: &str) -> Option<&'a str> {
    let i = s.find(start)? + start.len();
    let j = s[i..].find(end)? + i;
    Some(&s[i..j])
}
/// an entity name like "AEGS_Gladius_928000111222" or "PU_Pilots-Human_123456789012" (not a player handle)
fn is_entity(name: &str) -> bool {
    match name.rsplit_once('_') { Some((_, n)) => n.len() >= 9 && n.bytes().all(|b| b.is_ascii_digit()), None => false }
}

struct Destroyed { vid: String, class: String, owner: String, reason: String, killer: String }

fn parse_destroyed(line: &str) -> Option<Destroyed> {
    let rest = &line[line.find("<Vehicle Destroyed>")?..];
    Some(Destroyed {
        vid: between(rest, "Vehicle '", "'")?.to_string(),
        class: between(rest, "class '", "'")?.to_string(),
        owner: between(rest, "(owner ", ",").map(|o| o.rsplit('[').next().unwrap_or("").trim_end_matches(']').to_string()).unwrap_or_default(),
        reason: between(rest, "reason [", "]").unwrap_or("").to_string(),
        killer: between(rest, "killer '", "'").unwrap_or("").to_string(),
    })
}

pub fn read_lines<I: Iterator<Item = String>>(lines: I) -> FileStats {
    let mut st = FileStats::default();
    let mut geid = String::new();
    let mut gone: Vec<Destroyed> = vec![];
    for line in lines {
        if !line.starts_with("<20") { continue; }
        if let Some(t) = time_of(&line) { if st.start == 0 { st.start = t; } st.end = t; }
        if !line.get(26..36).is_some_and(|x| x.contains("[Notice]")) { continue; }
        if st.handle.is_empty() {
            if let Some(h) = between(&line, "User Login Success - Handle[", "]") { st.handle = h.to_string(); }
        }
        if geid.is_empty() {
            if let Some(g) = between(&line, "playerGEID=", " ").or_else(|| between(&line, "PlayerId[", "]")) { geid = g.to_string(); }
        }
        if line.contains("<Vehicle Destroyed>") {
            if let Some(d) = parse_destroyed(&line) { gone.push(d); }
        } else if line.contains("<EndMission>") {
            match between(&line, "CompletionType[", "]") {
                Some("Complete") => st.done += 1,
                Some("Abandon") => st.abandoned += 1,
                Some("Fail") => st.failed += 1,
                _ => {}
            }
        } else if let Some(n) = line.split_once("Added notification \"").map(|(_, r)| r.split('"').next().unwrap_or(r)) {
            // (a notification can run onto the next line, so the closing quote may be missing)
            if let Some(a) = n.strip_prefix("Awarded ").and_then(|x| x.split(' ').next()) { st.auec += a.replace(',', "").parse::<u64>().unwrap_or(0); }
            else if n.starts_with("CrimeStat Rating Increased") { st.crime += 1; }
            else if n.starts_with("Standby, Local Emergency Services Are En Route") { st.downed += 1; }
            else if n.starts_with("Contract Accepted") { st.accepted += 1; }
            else if let Some(ch) = n.strip_prefix("You have joined channel '") {
                // "Gatac Railen : Hawkzy313" — a ship's channel; only your own ships count
                if let Some((ship, who)) = ch.trim_end_matches(['\'', '.']).rsplit_once(" : ") {
                    if !st.handle.is_empty() && who == st.handle { *st.ships.entry(ship.trim().to_string()).or_insert(0) += 1; }
                }
            }
        }
    }
    // each ship once (it can be logged as disabled, then as destroyed)
    let mut seen = HashSet::new();
    for d in gone.into_iter().rev() {
        if !seen.insert(d.vid.clone()) { continue; }
        let mine = !geid.is_empty() && d.owner == geid;
        let by_me = !st.handle.is_empty() && d.killer == st.handle;
        let accident = matches!(d.reason.as_str(), "Collision" | "SelfDestruct" | "Suicide" | "Crash") || d.killer.is_empty() || d.killer == d.vid;
        if mine {
            if accident || by_me { st.lost_accident += 1; }
            else if is_entity(&d.killer) || d.killer.contains("_AI_") || d.killer.starts_with("PU_") { st.lost_npc += 1; }
            else { st.lost_player += 1; }
        } else if by_me && !accident {
            if d.owner == "0" || d.owner.is_empty() || d.class.contains("_AI_") || d.class.contains("_AI") { st.pve += 1; } else { st.pvp += 1; }
        }
    }
    st
}

fn read_file(p: &Path) -> FileStats {
    let Ok(f) = std::fs::File::open(p) else { return FileStats::default() };
    let mut r = BufReader::with_capacity(1 << 20, f);
    let mut buf = Vec::with_capacity(4096);
    let lines = std::iter::from_fn(move || {
        buf.clear();
        match r.read_until(b'\n', &mut buf) { Ok(0) | Err(_) => None, Ok(_) => Some(String::from_utf8_lossy(&buf).trim_end().to_string()) }
    });
    read_lines(lines)
}

/* ---------- all logs together ---------- */

fn total(files: &[FileStats]) -> Value {
    let mut t = FileStats::default();
    let mut hours = 0.0;
    let mut sessions = 0;
    let mut handles: BTreeMap<String, u32> = BTreeMap::new();
    let (mut first, mut last) = (i64::MAX, 0);
    for f in files {
        if f.start > 0 && f.end > f.start {
            hours += (f.end - f.start) as f64 / 3_600_000.0; sessions += 1;
            first = first.min(f.start); last = last.max(f.end);
        }
        if !f.handle.is_empty() { *handles.entry(f.handle.clone()).or_insert(0) += 1; }
        t.pve += f.pve; t.pvp += f.pvp; t.lost_player += f.lost_player; t.lost_npc += f.lost_npc; t.lost_accident += f.lost_accident;
        t.done += f.done; t.abandoned += f.abandoned; t.failed += f.failed; t.accepted += f.accepted;
        t.auec += f.auec; t.crime += f.crime; t.downed += f.downed;
        for (k, v) in &f.ships { *t.ships.entry(k.clone()).or_insert(0) += v; }
    }
    let mut ships: Vec<(String, u32)> = t.ships.into_iter().collect();
    ships.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    json!({
        "kind": "starcitizen",
        "handle": handles.into_iter().max_by_key(|x| x.1).map(|x| x.0).unwrap_or_default(),
        "logs": files.len(), "sessions": sessions, "hours": (hours * 10.0).round() / 10.0,
        "first": if first == i64::MAX { 0 } else { first }, "last": last,
        "pve": t.pve, "pvp": t.pvp, "lostPlayer": t.lost_player, "lostNpc": t.lost_npc, "lostAccident": t.lost_accident,
        "kd": if t.lost_player > 0 { json!(((t.pvp as f64 / t.lost_player as f64) * 100.0).round() / 100.0) } else { Value::Null },
        "done": t.done, "abandoned": t.abandoned, "failed": t.failed, "accepted": t.accepted,
        "auec": t.auec, "crime": t.crime, "downed": t.downed,
        "ships": ships.into_iter().take(12).map(|(n, c)| json!([n, c])).collect::<Vec<_>>()
    })
}

pub fn stats_for(root: &Path) -> Value {
    let _one = BUSY.lock();
    let path = crate::util::data_file(CACHE);
    let mut cache: Cache = std::fs::read_to_string(&path).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
    if cache.format != FORMAT { cache = Cache { format: FORMAT, files: HashMap::new() }; }
    let files = log_files(root);
    let mut out = vec![];
    let mut changed = false;
    let mut keep = HashSet::new();
    for p in &files {
        let key = p.display().to_string();
        let Ok(m) = std::fs::metadata(p) else { continue };
        let size = m.len();
        let modified = m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs() as i64).unwrap_or(0);
        keep.insert(key.clone());
        match cache.files.get(&key) {
            Some((s, md, st)) if *s == size && *md == modified => out.push(st.clone()),
            _ => {
                let st = read_file(p);
                cache.files.insert(key, (size, modified, st.clone()));
                out.push(st);
                changed = true;
            }
        }
    }
    let before = cache.files.len();
    cache.files.retain(|k, _| keep.contains(k) || !Path::new(k).exists());
    if changed || before != cache.files.len() {
        if let Ok(t) = serde_json::to_string(&cache) { let _ = std::fs::write(&path, t); }
    }
    let mut v = total(&out);
    v["folder"] = json!(root.display().to_string());
    v
}

#[cfg(test)]
mod tests {
    use super::*;
    fn run(lines: &[&str]) -> FileStats { read_lines(lines.iter().map(|s| s.to_string())) }

    #[test]
    fn counts_real_lines() {
        let st = run(&[
            "<2026-11-12T18:00:00.000Z> [Notice] <Legacy login response> [CIG-net] User Login Success - Handle[Me313] - Time[1] [Team_GameServices][Login]",
            "<2026-11-12T18:00:01.000Z> [Notice] <Gateway> nickname=\"Me313\" playerGEID=204000000001 [Team_Network]",
            // NPC ship I shot down (logged twice: disabled, then destroyed)
            "<2026-11-12T18:10:00.000Z> [Notice] <Vehicle Destroyed> Vehicle 'VNCL_Blade_PU_AI_VAN_900000000001' [900000000001] class 'VNCL_Blade_PU_AI_VAN' (owner player [0], driver [0]) destroyed: reason [Combat] level [0] -> [1] flags [1] killer 'Me313' [204000000001] authority [0] [Team_CGP4][Vehicle]",
            "<2026-11-12T18:10:01.000Z> [Notice] <Vehicle Destroyed> Vehicle 'VNCL_Blade_PU_AI_VAN_900000000001' [900000000001] class 'VNCL_Blade_PU_AI_VAN' (owner player [0], driver [0]) destroyed: reason [Combat] level [1] -> [2] flags [1] killer 'Me313' [204000000001] authority [0] [Team_CGP4][Vehicle]",
            // another player's ship I shot down
            "<2026-11-12T18:20:00.000Z> [Notice] <Vehicle Destroyed> Vehicle 'AEGS_Gladius_900000000002' [900000000002] class 'AEGS_Gladius' (owner player [204000000777], driver [204000000777]) destroyed: reason [Combat] level [0] -> [2] flags [1] killer 'Some_Pilot' [204000000777] authority [0] [Team_CGP4][Vehicle]",
            "<2026-11-12T18:21:00.000Z> [Notice] <Vehicle Destroyed> Vehicle 'AEGS_Gladius_900000000003' [900000000003] class 'AEGS_Gladius' (owner player [204000000778], driver [204000000778]) destroyed: reason [Combat] level [0] -> [2] flags [1] killer 'Me313' [204000000001] authority [0] [Team_CGP4][Vehicle]",
            // my ships: crashed, shot by a player, shot by an NPC
            "<2026-11-12T18:30:00.000Z> [Notice] <Vehicle Destroyed> Vehicle 'MISC_Hull_C_900000000004' [900000000004] class 'MISC_Hull_C' (owner player [204000000001], driver [0]) destroyed: reason [Collision] level [0] -> [2] flags [1] killer 'Me313' [204000000001] authority [0] [Team_CGP4][Vehicle]",
            "<2026-11-12T18:31:00.000Z> [Notice] <Vehicle Destroyed> Vehicle 'ORIG_m80_900000000005' [900000000005] class 'ORIG_m80' (owner player [204000000001], driver [204000000001]) destroyed: reason [Combat] level [0] -> [2] flags [1] killer 'Some_Pilot' [204000000777] authority [0] [Team_CGP4][Vehicle]",
            "<2026-11-12T18:32:00.000Z> [Notice] <Vehicle Destroyed> Vehicle 'ORIG_m80_900000000006' [900000000006] class 'ORIG_m80' (owner player [204000000001], driver [204000000001]) destroyed: reason [Combat] level [0] -> [2] flags [1] killer 'PU_Pilots-Human-Criminal_900000000099' [900000000099] authority [0] [Team_CGP4][Vehicle]",
            "<2026-11-12T18:40:00.000Z> [Notice] <EndMission> Ending mission for player. MissionId[x] Player[Me313] PlayerId[204000000001] CompletionType[Complete] Reason[Done] [Team_MissionFeatures][Missions]",
            "<2026-11-12T18:41:00.000Z> [Notice] <EndMission> Ending mission for player. MissionId[y] Player[Me313] PlayerId[204000000001] CompletionType[Abandon] Reason[Player left] [Team_MissionFeatures][Missions]",
            "<2026-11-12T18:42:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification \"Awarded 165250 aUEC: \" [398] to queue. New queue size: 2 [Team_CoreGameplayFeatures]",
            "<2026-11-12T18:42:00.000Z>    \"Awarded 165250 aUEC: \" [398]",
            "<2026-11-12T18:43:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification \"CrimeStat Rating Increased: \" [7] to queue. [Team_CoreGameplayFeatures]",
            "<2026-11-12T18:44:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification \"You have joined channel 'Gatac Railen : Me313'.",
            "<2026-11-12T18:45:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification \"You have joined channel 'Anvil Carrack : Friend'.\" [1] to queue. [Team_CoreGameplayFeatures]",
            "<2026-11-12T20:00:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification \"Standby, Local Emergency Services Are En Route: \" [1] to queue. [Team_CoreGameplayFeatures]",
        ]);
        assert_eq!(st.handle, "Me313");
        assert_eq!((st.pve, st.pvp), (1, 1));
        assert_eq!((st.lost_accident, st.lost_player, st.lost_npc), (1, 1, 1));
        assert_eq!((st.done, st.abandoned, st.failed), (1, 1, 0));
        assert_eq!(st.auec, 165250);
        assert_eq!((st.crime, st.downed), (1, 1));
        assert_eq!(st.ships.get("Gatac Railen"), Some(&1));
        assert!(!st.ships.contains_key("Anvil Carrack"));
        assert_eq!(st.end - st.start, 2 * 3_600_000);
        let t = total(&[st]);
        assert_eq!(t["kd"], json!(1.0));
        assert_eq!(t["hours"], json!(2.0));
    }

    #[test]
    fn spots_star_citizen() {
        assert!(sc_root("Fortnite", r"C:\Games\Fortnite\Fortnite.exe", "").is_none());
        assert!(is_entity("PU_Pilots-Human_900000000099"));
        assert!(!is_entity("Some_Pilot"));
    }
}
