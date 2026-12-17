//! Gaming Tools › My Inventory: your items in games, read by the book itself.
//! - Steam keeps the items of many games (Counter-Strike 2, Dota 2, Team Fortress 2, Rust, PUBG, trading cards …). The book asks
//!   Steam's own inventory page which of your games have items, and then for the items. Needs a public inventory.
//! - Guild Wars 2: ArenaNet's official API, with a key you make yourself on their site (kept on this PC only).
//! Nothing can be traded, sold or changed from here: it only reads.

use crate::util::{self, cut, get_json};
use once_cell::sync::Lazy;
use serde_json::{json, Map, Value};
use std::{collections::HashMap, sync::Mutex, time::{Duration, Instant}};

static CACHE: Lazy<Mutex<HashMap<String, (Instant, Value)>>> = Lazy::new(|| Mutex::new(HashMap::new()));
fn cached(k: &str, age: u64) -> Option<Value> { CACHE.lock().ok()?.get(k).filter(|x| x.0.elapsed() < Duration::from_secs(age)).map(|x| x.1.clone()) }
fn keep(k: &str, v: &Value) { if let Ok(mut c) = CACHE.lock() { c.insert(k.into(), (Instant::now(), v.clone())); } }
fn n(v: &Value) -> u64 { v.as_u64().or_else(|| v.as_str().and_then(|s| s.parse().ok())).unwrap_or(0) }
fn steam64() -> Option<u64> { crate::gamestats::steam_me().map(|x| x + 76_561_197_960_265_728) }
const PRIVATE: &str = "Steam doesn't show your inventory to other programs. Set it to Public in Steam: your profile › Edit profile › Privacy settings › Inventory.";

/// which of your games have items
#[tauri::command]
pub async fn ginv_games(fresh: Option<bool>) -> Result<Value, String> {
    let gw2 = gw2_key().is_some();
    if fresh != Some(true) { if let Some(v) = cached("games", 1800) { return Ok(json!({ "games": v["games"], "note": v["note"], "gw2": gw2 })); } }
    let Some(id) = steam64() else { return Ok(json!({ "games": [], "note": "Steam isn't signed in on this PC, so there is nothing to read from it.", "gw2": gw2 })) };
    let v = match steam_games(id).await { Ok(g) => json!({ "games": g, "note": "" }), Err(e) => json!({ "games": [], "note": e }) };
    if v["note"] == "" { keep("games", &v); }
    Ok(json!({ "games": v["games"], "note": v["note"], "gw2": gw2 }))
}
async fn steam_games(id: u64) -> Result<Vec<Value>, String> {
    let r = util::HTTP.get(format!("https://steamcommunity.com/profiles/{id}/inventory/")).header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) TheWindowsBook").send().await.map_err(|_| "No answer from Steam — check the internet connection.".to_string())?;
    if r.status().as_u16() == 429 { return Err("Steam is asked too often right now — try again in a few minutes.".into()); }
    // a private inventory sends you back to the profile page
    if !r.url().path().contains("/inventory") { return Err(PRIVATE.into()); }
    let t = r.text().await.map_err(|_| "No answer from Steam".to_string())?;
    let Some(a) = t.find("g_rgAppContextData = ").map(|i| i + 21) else { return Err(PRIVATE.into()) };
    let v: Value = serde_json::Deserializer::from_str(&t[a..]).into_iter().next().and_then(|x| x.ok()).unwrap_or(Value::Null);
    let mut g: Vec<Value> = v.as_object().into_iter().flatten().flat_map(|(_, a)| {
        let app = n(&a["appid"]);
        let many = a["rgContexts"].as_object().map(|c| c.len()).unwrap_or(0) > 1;
        a["rgContexts"].as_object().into_iter().flatten().filter(|(_, c)| n(&c["asset_count"]) > 0).map(|(cid, c)| json!({ "id": format!("{app}/{}", cut(&json!(cid), 12)), "name": if many { format!("{} · {}", cut(&a["name"], 60), cut(&c["name"], 40)) } else { cut(&a["name"], 60) },
            "icon": a["icon"].as_str().filter(|u| u.starts_with("https://")).unwrap_or(""), "count": n(&c["asset_count"]) })).collect::<Vec<_>>()
    }).collect();
    g.sort_by(|a, b| n(&b["count"]).cmp(&n(&a["count"])));
    Ok(g)
}

/// the items of one game, the same ones put together
#[tauri::command]
pub async fn ginv_items(id: String, fresh: Option<bool>) -> Result<Value, String> {
    let k = format!("i:{id}");
    if fresh != Some(true) { if let Some(v) = cached(&k, 1200) { return Ok(v); } }
    let v = if id == "gw2" { gw2_items().await? } else { steam_items(steam64().ok_or("Steam isn't signed in on this PC.")?, &id).await? };
    keep(&k, &v);
    Ok(v)
}
async fn steam_items(me: u64, id: &str) -> Result<Value, String> {
    let (app, ctx) = id.split_once('/').filter(|(a, c)| [a, c].iter().all(|x| !x.is_empty() && x.len() < 13 && x.bytes().all(|b| b.is_ascii_digit()))).ok_or("Bad game")?;
    let mut items: Map<String, Value> = Map::new();
    let (mut start, mut total, mut part) = (String::new(), 0, false);
    for page in 0..6 {
        let u = format!("https://steamcommunity.com/inventory/{me}/{app}/{ctx}?l=english&count={}{start}", if page == 0 { 1000 } else { 2000 });
        let v = match get_json(&u, 24 << 20).await {
            Ok(v) => v,
            Err(_) if page > 0 => { part = true; break }
            Err(e) if e == "HTTP 403" || e == "HTTP 401" => return Err(PRIVATE.into()),
            Err(e) if e == "HTTP 429" => return Err("Steam is asked too often right now — try again in a few minutes.".into()),
            Err(e) => return Err(format!("Steam gave no items ({e}). Try again later.")),
        };
        total = n(&v["total_inventory_count"]);
        let key = |x: &Value| format!("{}_{}", cut(&x["classid"], 20), cut(&x["instanceid"], 20));
        let desc: HashMap<String, &Value> = v["descriptions"].as_array().into_iter().flatten().map(|d| (key(d), d)).collect();
        for a in v["assets"].as_array().into_iter().flatten() {
            let k = key(a);
            let Some(d) = desc.get(&k) else { continue };
            let c = n(&a["amount"]).max(1);
            if let Some(x) = items.get_mut(&k) { x["count"] = json!(n(&x["count"]) + c); continue; }
            let tag = |cats: &[&str]| d["tags"].as_array().into_iter().flatten().find(|t| cats.contains(&t["category"].as_str().unwrap_or(""))).map(|t| cut(&t["localized_tag_name"], 40)).unwrap_or_default();
            let col = cut(&d["name_color"], 6);
            items.insert(k.clone(), json!({ "k": k, "name": cut(&d["market_name"].as_str().filter(|s| !s.is_empty()).map(|s| json!(s)).unwrap_or(d["name"].clone()), 120), "type": cut(&d["type"], 80), "group": tag(&["Type", "type", "item_class", "Slot", "steamcat.itemclass"]), "rare": tag(&["Rarity", "rarity", "Quality", "droprate"]),
                "color": if col.len() == 6 && col.bytes().all(|b| b.is_ascii_hexdigit()) { col } else { String::new() }, "count": c, "trade": n(&d["tradable"]) == 1, "market": n(&d["marketable"]) == 1, "hash": cut(&d["market_hash_name"], 200),
                "icon": cut(&d["icon_url"], 600).chars().all(|c| c.is_ascii_alphanumeric() || "-_".contains(c)).then(|| format!("https://community.fastly.steamstatic.com/economy/image/{}/96fx96f", cut(&d["icon_url"], 600))).unwrap_or_default() }));
        }
        if n(&v["more_items"]) != 1 { break; }
        start = format!("&start_assetid={}", n(&v["last_assetid"]));
        if page == 5 { part = true; }
        tokio::time::sleep(Duration::from_millis(1200)).await;   // Steam wants a little time between questions
    }
    Ok(json!({ "items": items.into_iter().map(|x| x.1).collect::<Vec<_>>(), "total": total, "part": part, "at": util::now_ms(), "market": true }))
}
/// the price of one item on Steam's market
#[tauri::command]
pub async fn ginv_price(id: String, hash: String) -> Result<Value, String> {
    let app: String = id.split('/').next().unwrap_or("").chars().filter(char::is_ascii_digit).collect();
    let k = format!("p:{app}:{hash}");
    if let Some(v) = cached(&k, 3600) { return Ok(v); }
    let q: String = url::form_urlencoded::byte_serialize(hash.chars().take(200).collect::<String>().as_bytes()).collect();
    let v = get_json(&format!("https://steamcommunity.com/market/priceoverview/?appid={app}&currency={}&market_hash_name={q}", currency()), 1 << 16).await
        .map_err(|e| if e == "HTTP 429" { "Steam is asked too often — try again in a minute".to_string() } else { "No price found".into() })?;
    let o = json!({ "low": cut(&v["lowest_price"], 30), "mid": cut(&v["median_price"], 30), "sold": cut(&v["volume"], 20) });
    if o["low"] == "" && o["mid"] == "" { return Err("Nobody sells this right now".into()); }
    keep(&k, &o);
    Ok(o)
}
/// Steam's number for the money of the country set in Windows
fn currency() -> u8 {
    let mut b = [0u16; 10];
    let l = unsafe { windows::Win32::Globalization::GetUserDefaultGeoName(&mut b) };
    match String::from_utf16_lossy(&b[..(l.max(1) as usize - 1).min(9)]).as_str() {
        "NO" => 9, "GB" => 2, "SE" => 3, "DK" => 3, "PL" => 6, "BR" => 7, "JP" => 8, "PH" => 12, "SG" => 13, "TH" => 14, "KR" => 16, "MX" => 19, "CA" => 20, "AU" => 21, "NZ" => 22, "CN" => 23, "IN" => 24, "CH" => 4,
        "DE" | "FR" | "ES" | "IT" | "NL" | "BE" | "AT" | "FI" | "IE" | "PT" | "GR" | "EE" | "LV" | "LT" | "SK" | "SI" | "HR" | "LU" | "MT" | "CY" | "IS" => 3,
        _ => 1,
    }
}
#[tauri::command]
pub fn ginv_open(app: tauri::AppHandle, id: String) -> bool {
    if id == "gw2key" { crate::about::open_external_safe(&app, "https://account.arena.net/applications"); return true; }
    if id == "privacy" { let Some(me) = steam64() else { return false }; crate::about::open_external_safe(&app, &format!("https://steamcommunity.com/profiles/{me}/edit/settings")); return true; }
    let Some(me) = steam64() else { return false };
    let t = id.split('/').next().unwrap_or("").chars().filter(char::is_ascii_digit).collect::<String>();
    crate::about::open_external_safe(&app, &format!("https://steamcommunity.com/profiles/{me}/inventory/#{t}")); true
}

/* ---------- Guild Wars 2 ---------- */
fn gw2_file() -> std::path::PathBuf { util::data_file("gw2-key.json") }
fn gw2_key() -> Option<String> { serde_json::from_slice::<Value>(&std::fs::read(gw2_file()).ok()?).ok()?["key"].as_str().filter(|k| ok_key(k)).map(String::from) }
fn ok_key(k: &str) -> bool { k.len() == 72 && k.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-') }
async fn gw2(path: &str, key: &str) -> Result<Value, String> {
    let r = util::HTTP.get(format!("https://api.guildwars2.com/v2/{path}")).bearer_auth(key).send().await.map_err(|_| "No answer from Guild Wars 2".to_string())?;
    if matches!(r.status().as_u16(), 401 | 403) { return Err("Guild Wars 2 doesn't accept this key. Make a new one with account, inventories, wallet and characters ticked.".into()); }
    if !r.status().is_success() { return Err(format!("Guild Wars 2 has trouble right now (HTTP {})", r.status().as_u16())); }
    r.json().await.map_err(|_| "Guild Wars 2 gave an answer the book can't read".into())
}
/// keep your key (empty = forget it); it is tried first
#[tauri::command]
pub async fn ginv_gw2_key(key: String) -> Result<String, String> {
    let key = key.trim().to_string();
    if let Ok(mut c) = CACHE.lock() { c.remove("i:gw2"); }
    if key.is_empty() { let _ = std::fs::remove_file(gw2_file()); return Ok(String::new()); }
    if !ok_key(&key) { return Err("That isn't a whole Guild Wars 2 key (72 characters with dashes).".into()); }
    let a = gw2("account", &key).await?;
    util::write_atomic(&gw2_file(), json!({ "key": key }).to_string().as_bytes()).map_err(|e| e.to_string())?;
    Ok(cut(&a["name"], 60))
}
async fn gw2_items() -> Result<Value, String> {
    let key = gw2_key().ok_or("Add your Guild Wars 2 key first.")?;
    let (bank, mats, shared, wallet, chars) = tokio::join!(gw2("account/bank", &key), gw2("account/materials", &key), gw2("account/inventory", &key), gw2("account/wallet", &key), gw2("characters?ids=all", &key));
    let mut have: HashMap<u64, (u64, Vec<String>)> = HashMap::new();
    let mut add = |x: &Value, place: &str| { let (id, c) = (n(&x["id"]), n(&x["count"])); if id > 0 && c > 0 { let e = have.entry(id).or_default(); e.0 += c; if !e.1.iter().any(|p| p == place) { e.1.push(place.into()); } } };
    let bank = bank?;
    bank.as_array().into_iter().flatten().for_each(|x| add(x, "Bank"));
    if let Ok(m) = &mats { m.as_array().into_iter().flatten().for_each(|x| add(x, "Materials")); }
    if let Ok(m) = &shared { m.as_array().into_iter().flatten().for_each(|x| add(x, "Shared slots")); }
    if let Ok(c) = &chars { for ch in c.as_array().into_iter().flatten() { let nm = cut(&ch["name"], 30);
        for b in ch["bags"].as_array().into_iter().flatten() { b["inventory"].as_array().into_iter().flatten().for_each(|x| add(x, &nm)); } } }
    let ids: Vec<u64> = have.keys().copied().collect();
    let mut items = vec![];
    for c in ids.chunks(200) {
        let q = c.iter().map(u64::to_string).collect::<Vec<_>>().join(",");
        for d in get_json(&format!("https://api.guildwars2.com/v2/items?ids={q}"), 8 << 20).await.unwrap_or_default().as_array().into_iter().flatten() {
            let Some((cnt, at)) = have.get(&n(&d["id"])) else { continue };
            let r = cut(&d["rarity"], 20);
            let col = match r.as_str() { "Junk" => "aaaaaa", "Fine" => "62a4da", "Masterwork" => "1a9306", "Rare" => "fcd00b", "Exotic" => "ffa405", "Ascended" => "fb3e8d", "Legendary" => "974efa", _ => "" };
            items.push(json!({ "k": cut(&d["id"], 12), "name": cut(&d["name"], 120), "type": at.join(", "), "group": cut(&d["type"], 40), "rare": r, "color": col, "count": cnt, "trade": false, "market": false, "hash": "", "icon": d["icon"].as_str().filter(|u| u.starts_with("https://render.guildwars2.com/")).unwrap_or("") }));
        }
    }
    let gold = wallet.ok().and_then(|w| w.as_array()?.iter().find(|x| n(&x["id"]) == 1).map(|x| n(&x["value"]))).map(|c| format!("{} gold {} silver {} copper", c / 10000, c / 100 % 100, c % 100)).unwrap_or_default();
    let total: u64 = have.values().map(|x| x.0).sum();
    Ok(json!({ "items": items, "total": total, "part": mats.is_err() || chars.is_err(), "at": util::now_ms(), "market": false, "money": gold }))
}

#[cfg(test)]
mod tests {
    use super::*;
    /// a public inventory: set TWB_STEAM to its Steam ID, then cargo test ginv_live -- --ignored --nocapture
    #[tokio::test]
    #[ignore]
    async fn ginv_live() {
        let Some(id) = std::env::var("TWB_STEAM").ok().and_then(|x| x.parse().ok()) else { return };
        let g = steam_games(id).await;
        println!("{:?}", g.as_ref().map(|g| g.iter().map(|x| format!("{} {} {}", x["id"], x["name"], x["count"])).collect::<Vec<_>>()));
        let v = steam_items(id, "730/2").await.unwrap();
        println!("{} kinds of {}, {}", v["items"].as_array().unwrap().len(), v["total"], v["items"][0]);
        println!("{:?}", ginv_price("730/2".into(), "Tec-9 | Groundwater (Field-Tested)".into()).await);
    }
}
