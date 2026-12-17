//! Gaming → Achievements: every achievement of every game, in one place.
//!   • Steam games: Steam's own local copy (appcache\stats), so it works without an account page or a key;
//!     games Steam has not kept the list of still show their numbers (achievement_progress.json)
//!   • other games: the game's achievement list as it is on Steam, to tick off yourself
//! How rare each one is comes from Steam's open numbers. Nothing is guessed.

use crate::gamestats::{binary_kv, english, num, pretty, steam_accounts, steam_root};
use crate::util;
use serde_json::{json, Value};
use std::collections::HashMap;

fn digits(x: &str) -> bool { !x.is_empty() && x.len() <= 10 && x.bytes().all(|b| b.is_ascii_digit()) }
fn icon(appid: &str, v: &Value) -> String {
    let s = v.as_str().unwrap_or("");
    let ok = s.len() < 80 && s.contains('.') && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'_');
    if ok { format!("https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/{appid}/{s}") } else { String::new() }
}

/// one game's achievements from Steam's schema and this user's file
pub fn read(appid: &str, schema: &Value, user: &Value) -> Vec<Value> {
    let Some(stats) = schema.as_object().and_then(|m| m.values().next()).and_then(|a| a.get("stats")).and_then(Value::as_object) else { return vec![] };
    let cache = user.get("cache").cloned().unwrap_or(Value::Null);
    let mut out = vec![];
    for (id, st) in stats {
        let mine = cache.get(id);
        let bits = mine.and_then(|m| m.get("data")).and_then(num).unwrap_or(0.0) as i64 as u64;
        let times = mine.and_then(|m| m.get("AchievementTimes"));
        for (bit, a) in st.get("bits").and_then(Value::as_object).into_iter().flatten() {
            let Ok(n) = bit.parse::<u32>() else { continue };
            let got = n < 32 && bits & (1u64 << n) != 0;
            let d = a.get("display").cloned().unwrap_or(Value::Null);
            let key = a.get("name").and_then(Value::as_str).unwrap_or("");
            let name = english(d.get("name").unwrap_or(&Value::Null));
            let name = if name.trim().is_empty() { pretty(key).unwrap_or_else(|| key.to_string()) } else { name };
            let hidden = d.get("hidden").and_then(num).unwrap_or(0.0) > 0.0;
            let when = if got { times.and_then(|t| t.get(bit)).and_then(num).unwrap_or(0.0) as i64 } else { 0 };
            out.push(json!({ "key": key, "name": util::cut(&json!(name), 160), "text": util::cut(&json!(english(d.get("desc").unwrap_or(&Value::Null))), 400), "hidden": hidden,
                "got": got, "at": when * 1000, "icon": icon(appid, d.get("icon").unwrap_or(&Value::Null)), "gray": icon(appid, d.get("icon_gray").unwrap_or(&Value::Null)) }));
        }
    }
    out
}

/// the same list for several accounts: what one of them has counts
fn together(appid: &str, schema: &Value, users: &[Value]) -> Vec<Value> {
    let mut it = users.iter().map(|u| read(appid, schema, u));
    let mut out = it.next().unwrap_or_else(|| read(appid, schema, &Value::Null));
    for l in it {
        for (a, b) in out.iter_mut().zip(l) {
            if b["got"] != true { continue; }
            let (x, y) = (a["at"].as_i64().unwrap_or(0), b["at"].as_i64().unwrap_or(0));
            if a["got"] != true || x == 0 || (y > 0 && y < x) { a["at"] = json!(y); }
            a["got"] = json!(true);
        }
    }
    out
}
fn files(appid: &str, all: bool) -> Option<(Value, Vec<Value>)> {
    let root = steam_root()?;
    let dir = root.join("appcache").join("stats");
    let schema = std::fs::read(dir.join(format!("UserGameStatsSchema_{appid}.bin"))).ok().and_then(|b| binary_kv(&b))?;
    let users = steam_accounts(&root).into_iter().take(if all { 50 } else { 1 }).filter_map(|me| std::fs::read(dir.join(format!("UserGameStats_{me}_{appid}.bin"))).ok().and_then(|b| binary_kv(&b))).collect();
    Some((schema, users))
}

/// every Steam game with achievements: how many you have, the newest ones
#[tauri::command]
pub async fn ach_list(all: bool) -> Value {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(root) = steam_root() else { return json!({ "steam": false, "games": [], "recent": [] }) };
        let accs = steam_accounts(&root);
        let me = accs.first().copied().unwrap_or(0);
        let names: HashMap<String, String> = crate::games::steam_all().into_iter().collect();
        let here: std::collections::HashSet<String> = crate::games::steam_manifests().into_keys().collect();
        // Steam's own numbers for the whole library
        let prog = std::fs::read_to_string(root.join("userdata").join(me.to_string()).join(r"config\librarycache\achievement_progress.json")).ok()
            .and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or(Value::Null);
        let mut nums: HashMap<String, (u64, u64)> = HashMap::new();
        for x in prog["mapCache"].as_array().into_iter().flatten() {
            let id = util::cut(&x[0], 12);
            let total = x[1]["total"].as_u64().unwrap_or(0);
            if digits(&id) && total > 0 { nums.insert(id, (x[1]["unlocked"].as_u64().unwrap_or(0), total)); }
        }
        let (mut games, mut recent) = (vec![], vec![]);
        let dir = root.join("appcache").join("stats");
        for e in std::fs::read_dir(&dir).into_iter().flatten().flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            let Some(id) = n.strip_prefix("UserGameStatsSchema_").and_then(|x| x.strip_suffix(".bin")).filter(|x| digits(x)).map(String::from) else { continue };
            // a list without a file of yours belongs to another account on this PC
            if !accs.iter().take(if all { 50 } else { 1 }).any(|a| dir.join(format!("UserGameStats_{a}_{id}.bin")).is_file()) && !nums.contains_key(&id) { continue; }
            let Some((schema, users)) = files(&id, all) else { continue };
            let list = together(&id, &schema, &users);
            if list.is_empty() { continue; }
            let own = schema.as_object().and_then(|m| m.values().next()).map(|a| english(&a["gamename"])).filter(|x| !x.is_empty() && !x.starts_with("ValveTestApp"));
            let name = names.get(&id).cloned().or(own).unwrap_or_else(|| format!("Steam game {id}"));
            let got = list.iter().filter(|a| a["got"] == true).count() as u64;
            let last = list.iter().filter_map(|a| a["at"].as_i64()).max().unwrap_or(0);
            for a in &list { if a["at"].as_i64().unwrap_or(0) > 0 { recent.push(json!({ "id": id, "game": name, "name": a["name"], "text": a["text"], "icon": a["icon"], "at": a["at"] })); } }
            // Steam's library numbers can be ahead of the kept file
            let (g2, t2) = nums.remove(&id).unwrap_or((0, 0));
            let total = (list.len() as u64).max(t2);
            games.push(json!({ "id": id, "name": name, "got": got.max(g2).min(total), "total": total, "last": last, "here": here.contains(&id), "list": true }));
        }
        for (id, (g, t)) in nums {
            let Some(name) = names.get(&id) else { continue };
            games.push(json!({ "id": id, "name": name, "got": g, "total": t, "last": 0, "here": here.contains(&id), "list": false }));
        }
        games.sort_by_key(|g| g["name"].as_str().unwrap_or("").to_lowercase());
        recent.sort_by_key(|r| std::cmp::Reverse(r["at"].as_i64().unwrap_or(0)));
        recent.truncate(60);
        json!({ "steam": true, "accounts": accs.len(), "games": games, "recent": recent })
    }).await.unwrap_or(json!({ "steam": false, "games": [], "recent": [] }))
}

/// the open list of a game on Steam (name, text, picture, how many players have it): the data Steam's own page is drawn from
pub fn web_rows(appid: &str, html: &str) -> Vec<Value> {
    fn walk(v: &Value, lvl: u8, rows: &mut Vec<Value>, pct: &mut Value) {
        if lvl > 24 { return; }
        match v {
            Value::String(s) if s.starts_with(['{', '[']) => { if let Ok(x) = serde_json::from_str::<Value>(s) { walk(&x, lvl + 1, rows, pct); } }
            Value::Array(a) => {
                if rows.is_empty() && a.first().is_some_and(|x| x["api_name"].is_string() && x["icon_achieved"].is_string()) { *rows = a.clone(); }
                for x in a { walk(x, lvl + 1, rows, pct); }
            }
            Value::Object(o) => for (k, x) in o { if k == "percentages" && x.is_object() && pct.is_null() { *pct = x.clone(); } walk(x, lvl + 1, rows, pct); },
            _ => {}
        }
    }
    let Some(j) = html.find("id=\"valve-ssr-data\"").and_then(|i| html[i..].find('>').map(|k| i + k + 1)).and_then(|a| html[a..].find("</script>").map(|b| &html[a..a + b])) else { return vec![] };
    let Ok(v) = serde_json::from_str::<Value>(j) else { return vec![] };
    let (mut rows, mut pct) = (vec![], Value::Null);
    walk(&v, 0, &mut rows, &mut pct);
    rows.iter().take(6000).map(|r| json!({ "key": r["api_name"], "name": util::cut(&r["name"], 160), "text": util::cut(&r["description"], 400), "hidden": r["hidden"] == true, "got": false, "at": 0,
        "icon": icon(appid, &r["icon_achieved"]), "gray": icon(appid, &r["icon_unachieved"]), "pct": pct.get(util::cut(&r["internal_key"], 12)).and_then(num).map(|p| (p * 10.0).round() / 10.0) })).collect()
}

/// one game: all its achievements and how many players have each
#[tauri::command]
pub async fn ach_game(appid: String, all: bool) -> Result<Value, String> {
    if !digits(&appid) { return Err("Not a Steam game".into()); }
    let id = appid.clone();
    let mut list = tauri::async_runtime::spawn_blocking(move || files(&id, all).map(|(s, u)| together(&id, &s, &u)).unwrap_or_default()).await.unwrap_or_default();
    if list.is_empty() {
        let r = util::HTTP.get(format!("https://steamcommunity.com/stats/{appid}/achievements?l=english")).send().await.map_err(|_| "No connection".to_string())?;
        let html = r.text().await.map_err(|_| "No connection".to_string())?;
        if html.len() > 12_000_000 { return Err("Steam’s answer was too big".into()); }
        let rows = web_rows(&appid, &html);
        return if rows.is_empty() { Err("Steam has no achievements for this game".into()) } else { Ok(json!({ "list": rows, "local": false })) };
    }
    if let Ok(v) = util::get_json(&format!("https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/?gameid={appid}"), 4_000_000).await {
        let m: HashMap<&str, f64> = v["achievementpercentages"]["achievements"].as_array().into_iter().flatten().filter_map(|a| Some((a["name"].as_str()?, num(&a["percent"])?))).collect();
        for a in &mut list {
            let p = a["key"].as_str().and_then(|k| m.get(k)).copied();
            if let Some(p) = p { a["pct"] = json!((p * 10.0).round() / 10.0); }
        }
    }
    Ok(json!({ "list": list, "local": true }))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reads_steam() {
        let s = json!({ "10": { "gamename": "X", "stats": { "1": { "type": "4", "bits": { "0": { "name": "A", "display": { "name": { "english": "First" }, "desc": "d", "hidden": "1", "icon": "ab.jpg" } }, "31": { "name": "B", "display": { "name": "Last" } } } } } } });
        let u = json!({ "cache": { "1": { "data": i32::MIN, "AchievementTimes": { "31": 1700000000 } } } });
        let l = read("10", &s, &u);
        assert_eq!(l.len(), 2);
        let b = l.iter().find(|a| a["key"] == "B").unwrap();
        assert_eq!((b["got"].clone(), b["at"].clone()), (json!(true), json!(1700000000000i64)));
        let a = l.iter().find(|a| a["key"] == "A").unwrap();
        assert_eq!((a["got"].clone(), a["hidden"].clone()), (json!(false), json!(true)));
        assert!(a["icon"].as_str().unwrap().ends_with("/10/ab.jpg"));
    }
    #[test]
    fn reads_web() {
        let inner = json!({ "data": { "list": [{ "internal_key": 260, "api_name": "A1", "name": "Tom \"J\"", "description": "Do it", "hidden": false, "icon_achieved": "ab.jpg", "icon_unachieved": "cd.jpg" }], "p": { "percentages": { "260": 12.54 } } } });
        let h = format!("<script type=\"application/json\" id=\"valve-ssr-data\" nonce=\"x\">{}</script>", json!({ "loaderData": [inner.to_string()] }));
        let l = web_rows("10", &h);
        assert_eq!((l[0]["name"].clone(), l[0]["pct"].clone(), l[0]["text"].clone()), (json!("Tom \"J\""), json!(12.5), json!("Do it")));
    }
    #[test]
    #[ignore] // this PC and Steam's site
    fn real_achievements() {
        let t = std::time::Instant::now();
        let v = tauri::async_runtime::block_on(ach_list(true));
        let g = v["games"].as_array().unwrap();
        println!("{} games, {} with a list, {} unlocked, {} recent, {} ms", g.len(), g.iter().filter(|x| x["list"] == true).count(), g.iter().map(|x| x["got"].as_u64().unwrap()).sum::<u64>(), v["recent"].as_array().unwrap().len(), t.elapsed().as_millis());
        let top = g.iter().filter(|x| x["list"] == true).max_by_key(|x| x["got"].as_u64()).unwrap();
        let d = tauri::async_runtime::block_on(ach_game(top["id"].as_str().unwrap().into(), true)).unwrap();
        println!("{} {}/{} -> {}", top["name"], top["got"], top["total"], d["list"][0]);
        let w = tauri::async_runtime::block_on(ach_game("1245620".into(), false)).unwrap();
        println!("web/local {} {} {}", w["local"], w["list"].as_array().unwrap().len(), w["list"][1]);
    }
}
