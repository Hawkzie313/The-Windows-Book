//! Chapter VIII — Hardware: your own PC (read from Windows, like Settings › System), and an online parts
//! database for upgrades and dream builds.
//!
//! Parts: BuildCores OpenDB (github.com/buildcores/buildcores-open-db, CC BY-NC-SA 4.0) — a community parts
//! database that is synced twice a day, so new parts show up by themselves. Once a month the book downloads it as
//! one .tar.gz (~16 MB), keeps only a small index per part type in %APPDATA%\the-windows-book\hw-parts\
//! (name and main specs) and throws the download away. Without internet the saved index is used.
//! The book changes nothing in the data; it only picks the fields it shows.

use crate::util;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::Read;

const ARCHIVE: &str = "https://codeload.github.com/buildcores/buildcores-open-db/tar.gz/refs/heads/main";
const MONTH_MS: u64 = 30 * 24 * 3600 * 1000;
const MAX_ARCHIVE: usize = 150 * 1024 * 1024;
/// OpenDB folder → the book's name for the part type
const CATS: [(&str, &str); 8] = [("PCCase", "case"), ("CPU", "cpu"), ("GPU", "gpu"), ("RAM", "ram"), ("Storage", "storage"),
    ("Motherboard", "board"), ("PSU", "psu"), ("CPUCooler", "cooler")];

fn dir() -> std::path::PathBuf {
    let d = util::data_dir().join("hw-parts");
    let _ = std::fs::create_dir_all(&d);
    d
}
fn meta() -> Value {
    std::fs::read(dir().join("meta.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(Value::Null)
}

/* ---------- from one OpenDB record to the few fields the chapter uses ---------- */
fn s(v: &Value, n: usize) -> Value {
    match v { Value::String(x) => Value::String(x.chars().filter(|c| !c.is_control()).take(n).collect()), _ => Value::Null }
}
fn f(v: &Value) -> Value { v.as_f64().filter(|x| x.is_finite()).map(|x| json!(x)).unwrap_or(Value::Null) }
fn first(v: &Value) -> Value { v.as_array().and_then(|a| a.first()).map(|x| s(x, 30)).unwrap_or(Value::Null) }
fn strs(v: &Value, max: usize) -> Value {
    Value::Array(v.as_array().into_iter().flatten().filter_map(|x| x.as_str()).take(max).map(|x| json!(x.chars().take(30).collect::<String>())).collect())
}
fn compact(kind: &str, d: &Value) -> Option<Value> {
    let m = &d["metadata"];
    let name = m["name"].as_str().map(str::trim).filter(|n| !n.is_empty())?;
    let mut o = json!({ "n": name.chars().take(120).collect::<String>(), "mf": s(&m["manufacturer"], 40), "yr": f(&m["releaseYear"]) });
    let x = o.as_object_mut()?;
    let mut put = |k: &str, v: Value| { if !v.is_null() { x.insert(k.into(), v); } };
    match kind {
        "case" => {
            put("ff", s(&d["form_factor"], 40)); put("mb", strs(&d["supported_motherboard_form_factors"], 8)); put("col", first(&d["color"]));
            put("panel", s(&d["side_panel"], 40)); put("glass", d["has_transparent_side_panel"].as_bool().map(Value::Bool).unwrap_or(Value::Null));
            put("gpuMax", f(&d["max_video_card_length"])); put("coolMax", f(&d["max_cpu_cooler_height"]));
            let dm = &d["dimensions_mm"];
            if dm["width"].is_number() { put("dim", json!([f(&dm["width"]), f(&dm["height"]), f(&dm["depth"])])); }
            put("vol", f(&d["volume"])); put("b35", f(&d["internal_3_5_bays"])); put("b25", f(&d["internal_2_5_bays"]));
            put("psu", s(&d["power_supply"], 30));
        }
        "cpu" => {
            put("arch", s(&d["microarchitecture"], 40)); put("sock", s(&d["socket"], 20));
            put("c", f(&d["cores"]["total"])); put("pc", f(&d["cores"]["performance"])); put("ec", f(&d["cores"]["efficiency"])); put("t", f(&d["cores"]["threads"]));
            put("base", f(&d["clocks"]["performance"]["base"])); put("boost", f(&d["clocks"]["performance"]["boost"]));
            let sp = &d["specifications"];
            put("tdp", f(&sp["tdp"])); put("igpu", s(&sp["integratedGraphics"]["model"], 40)); put("mem", strs(&sp["memory"]["types"], 3));
            put("smt", sp["simultaneousMultithreading"].as_bool().map(Value::Bool).unwrap_or(Value::Null)); put("l3", f(&d["cache"]["l3"]));
            put("cooler", sp["includesCooler"].as_bool().map(Value::Bool).unwrap_or(Value::Null));
        }
        "gpu" => {
            put("chip", s(&d["chipset"], 40)); put("cmf", s(&d["chipset_manufacturer"], 20)); put("mem", f(&d["memory"])); put("mt", s(&d["memory_type"], 12));
            put("boost", f(&d["core_boost_clock"])); put("tdp", f(&d["tdp"])); put("len", f(&d["length"])); put("slots", f(&d["total_slot_width"]));
        }
        "ram" => {
            put("ddr", s(&d["ram_type"], 8)); put("spd", f(&d["speed"])); put("q", f(&d["modules"]["quantity"])); put("gb", f(&d["modules"]["capacity_gb"]));
            put("cap", f(&d["capacity"])); put("cl", f(&d["cas_latency"])); put("col", first(&d["color"]));
            put("rgb", d["rgb"].as_bool().map(Value::Bool).unwrap_or(Value::Null));
        }
        "storage" => {
            put("cap", f(&d["capacity"])); put("type", s(&d["storage_type"], 12)); put("ff", s(&d["form_factor"], 20)); put("if", s(&d["interface"], 30));
            put("nvme", d["nvme"].as_bool().map(Value::Bool).unwrap_or(Value::Null));
        }
        "board" => {
            put("sock", s(&d["socket"], 20)); put("ff", s(&d["form_factor"], 20)); put("chip", s(&d["chipset"], 30));
            put("ddr", s(&d["memory"]["ram_type"], 8)); put("slots", f(&d["memory"]["slots"])); put("max", f(&d["memory"]["max"]));
            put("m2", json!(d["m2_slots"].as_array().map(|a| a.len()).unwrap_or(0)));
        }
        "psu" => {
            put("w", f(&d["wattage"])); put("ff", s(&d["form_factor"], 12)); put("eff", s(&d["efficiency_rating"], 20)); put("mod", s(&d["modular"], 20));
            put("len", f(&d["length"]));
        }
        "cooler" => {
            put("h", f(&d["height"])); put("water", d["water_cooled"].as_bool().map(Value::Bool).unwrap_or(Value::Null)); put("rad", f(&d["radiator_size"]));
            put("socks", strs(&d["cpu_sockets"], 24)); put("noise", f(&d["min_noise_level"]));
        }
        _ => return None,
    }
    if o["yr"].is_null() { o.as_object_mut()?.remove("yr"); }
    Some(o)
}

/// read the downloaded archive: each part is one small JSON file (open-db/<Type>/<id>.json); nothing is written from it
fn index(gz: &[u8]) -> Result<HashMap<&'static str, Vec<Value>>, String> {
    let mut out: HashMap<&'static str, Vec<Value>> = HashMap::new();
    let mut ar = tar::Archive::new(flate2::read::GzDecoder::new(gz));
    for e in ar.entries().map_err(|e| e.to_string())? {
        let Ok(mut e) = e else { continue };
        let Ok(path) = e.path().map(|p| p.to_string_lossy().replace('\\', "/")) else { continue };
        let parts: Vec<&str> = path.split('/').collect();
        if parts.len() != 4 || parts[1] != "open-db" || !parts[3].ends_with(".json") { continue; }
        let Some((_, kind)) = CATS.iter().find(|(c, _)| *c == parts[2]) else { continue };
        if e.size() > 512 * 1024 { continue; }
        let mut b = String::new();
        if e.read_to_string(&mut b).is_err() { continue; }
        let Ok(v) = serde_json::from_str::<Value>(&b) else { continue };
        if let Some(c) = compact(kind, &v) {
            let l = out.entry(kind).or_default();
            if l.len() < 40_000 { l.push(c); }
        }
    }
    if out.values().map(Vec::len).sum::<usize>() < 100 { return Err("The parts list came back empty".into()); }
    Ok(out)
}

/// one download at a time: the chapter asks for several part lists at once on the first visit
static SYNC: tauri::async_runtime::Mutex<()> = tauri::async_runtime::Mutex::const_new(());

async fn sync() -> Result<Value, String> {
    let r = util::HTTP.get(ARCHIVE).timeout(std::time::Duration::from_secs(600)).send().await.map_err(|_| "No connection".to_string())?;
    if !r.status().is_success() { return Err(format!("The parts database answered {}", r.status().as_u16())); }
    if r.content_length().is_some_and(|n| n as usize > MAX_ARCHIVE) { return Err("The parts database is too big".into()); }
    let b = r.bytes().await.map_err(|_| "The download stopped — try again".to_string())?;
    if b.len() > MAX_ARCHIVE { return Err("The parts database is too big".into()); }
    let idx = tauri::async_runtime::spawn_blocking(move || index(&b)).await.map_err(|e| e.to_string())??;
    let now = util::now_ms();
    let mut counts = serde_json::Map::new();
    for (kind, mut list) in idx {
        list.sort_by(|a, b| a["n"].as_str().unwrap_or("").to_lowercase().cmp(&b["n"].as_str().unwrap_or("").to_lowercase()));
        counts.insert(kind.into(), json!(list.len()));
        util::write_atomic(&dir().join(format!("{kind}.json")), Value::Array(list).to_string().as_bytes()).map_err(|e| e.to_string())?;
    }
    let m = json!({ "at": now, "counts": counts, "source": "BuildCores OpenDB", "license": "CC BY-NC-SA 4.0" });
    let _ = util::write_atomic(&dir().join("meta.json"), m.to_string().as_bytes());
    Ok(m)
}

/// one part list: { items, at (when the database was downloaded), counts, stale (true = old copy, the update failed), err }
/// The first call downloads the database; after that it is fetched again when it is a month old.
#[tauri::command]
pub async fn hw_parts(kind: String) -> Result<Value, String> {
    if !CATS.iter().any(|(_, k)| *k == kind) { return Err("Unknown part type".into()); }
    let mut m = meta();
    let mut err = Value::Null;
    let old = util::now_ms().saturating_sub(m["at"].as_u64().unwrap_or(0)) > MONTH_MS;
    if m.is_null() || old {
        let _g = SYNC.lock().await;
        let again = meta();     // another call may have just downloaded it
        let fresh = !again.is_null() && util::now_ms().saturating_sub(again["at"].as_u64().unwrap_or(0)) <= MONTH_MS;
        let r = if fresh { Ok(again) } else { sync().await };
        match r {
            Ok(x) => m = x,
            Err(e) if m.is_null() => return Err(format!("Could not get the parts database: {e}")),
            Err(e) => err = json!(e),
        }
    }
    let items: Value = std::fs::read(dir().join(format!("{kind}.json"))).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(json!([]));
    Ok(json!({ "items": items, "at": m["at"], "counts": m["counts"], "stale": !err.is_null(), "err": err }))
}
/// download the parts database again now (the "Update now" button)
#[tauri::command]
pub async fn hw_update() -> Result<Value, String> {
    let _g = SYNC.lock().await;
    sync().await
}

/// the parts in this PC, as Windows reports them (same source as Settings › System)
#[tauri::command]
pub async fn hw_mine() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        let mut m = crate::monitor::snapshot();
        for _ in 0..24 {
            if !m["static"].is_null() && !m["cpu"].is_null() { break; }
            std::thread::sleep(std::time::Duration::from_millis(250));
            m = crate::monitor::snapshot();
        }
        let s = &m["static"];
        json!({
            "cpu": s["cpu"], "ram": s["ram"], "gpus": s["gpus"], "board": s["board"], "bios": s["bios"], "disks": m["disks"], "drives": m["drives"],
            "mem": m["mem"], "psu": m["psu"], "cpuTemp": m["cpuTemp"], "gpu": m["gpu"], "os": s["os"],
        })
    }).await.unwrap_or(Value::Null)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn compacts_parts() {
        let case = json!({ "form_factor": "ATX Mid Tower", "supported_motherboard_form_factors": ["ATX", "Micro ATX"], "color": ["BLACK"], "side_panel": "Solid",
            "has_transparent_side_panel": false, "max_video_card_length": 315, "dimensions_mm": { "depth": 413, "width": 217, "height": 453 }, "volume": 40.6,
            "identifiers": { "huge": [1, 2, 3] }, "metadata": { "name": "Fractal Design Meshify C", "manufacturer": "Fractal Design" } });
        let c = compact("case", &case).unwrap();
        assert_eq!(c["n"], "Fractal Design Meshify C");
        assert_eq!(c["dim"], json!([217.0, 453.0, 413.0]));
        assert_eq!(c["gpuMax"], json!(315.0));
        assert!(c.get("identifiers").is_none());
        assert!(compact("case", &json!({ "metadata": { "name": " " } })).is_none());
        let ram = compact("ram", &json!({ "ram_type": "DDR5", "speed": 6000, "modules": { "quantity": 2, "capacity_gb": 16 }, "metadata": { "name": "Kit" } })).unwrap();
        assert_eq!(ram["q"], json!(2.0));
    }
    /// downloads the real database once (cargo test real_sync -- --ignored --nocapture)
    #[test]
    #[ignore]
    fn real_sync() {
        let m = tauri::async_runtime::block_on(sync()).unwrap();
        println!("{m}");
        let gpu: Value = serde_json::from_slice(&std::fs::read(dir().join("gpu.json")).unwrap()).unwrap();
        println!("{}", gpu.as_array().unwrap().iter().filter(|g| g["chip"].as_str().unwrap_or("").contains("5070")).take(2).map(|g| g.to_string()).collect::<Vec<_>>().join("\n"));
    }
}
