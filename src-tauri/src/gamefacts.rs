//! Gaming: what is known about a game — genres, tags, what players think of it, who made it, how big it is here.
//! Steam's public pages first (most games are sold there, whatever store yours came from); a game Steam doesn't have is looked
//! up on Wikipedia and Wikidata. Only a game's name or number is asked for, and the answers are kept for a week.

use crate::util::{self, cut};
use once_cell::sync::Lazy;
use serde_json::{json, Map, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const KEEP_MS: u64 = 7 * 24 * 3600 * 1000;
fn file() -> PathBuf { util::data_file("game-facts.json") }
static KEPT: Lazy<Mutex<Map<String, Value>>> = Lazy::new(|| Mutex::new(std::fs::read(file()).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()));

fn enc(x: &str) -> String { x.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect() }
fn digits(x: &str) -> bool { !x.is_empty() && x.len() <= 10 && x.bytes().all(|b| b.is_ascii_digit()) }
fn words(x: &str) -> String {
    static TAG: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"<[^>]*>").unwrap());
    TAG.replace_all(x, " ").replace("&amp;", "&").replace("&quot;", "\"").replace("&#39;", "'").replace("&lt;", "<").replace("&gt;", ">").replace("&nbsp;", " ").split_whitespace().collect::<Vec<_>>().join(" ")
}
/// a launcher's name for a game → the name it is sold under ("Game Standard Edition", "Game™", "Game (PTR)")
fn sold_as(name: &str) -> Vec<String> {
    static END: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)\s*[-–:]?\s*\(?\b((standard|deluxe|ultimate|complete|gold|definitive|premium|digital|game of the year|goty|enhanced|legendary|remastered)\s*)*(edition|goty|ptr|beta|demo|playtest)\)?\s*$").unwrap());
    let a = name.replace(['™', '®', '©'], "").replace('_', " ").split_whitespace().collect::<Vec<_>>().join(" ");
    let b = END.replace(&a, "").trim().to_string();
    let mut v = vec![a];
    if b.chars().count() > 2 && b != v[0] { v.push(b); }
    v
}

async fn from_steam(id: &str) -> Option<Value> {
    let (u, r, n) = (format!("https://store.steampowered.com/api/appdetails?appids={id}&l=english"),
        format!("https://store.steampowered.com/appreviews/{id}?json=1&language=all&purchase_type=all&num_per_page=0"),
        format!("https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid={id}"));
    let (d, r, n, t) = tokio::join!(util::get_json(&u, 4 << 20), util::get_json(&r, 1 << 20), util::get_json(&n, 1 << 14), crate::games::sug_app(Some(id.to_string()), None));
    let d = d.ok().map(|d| d[id]["data"].clone()).unwrap_or(Value::Null);
    let (r, t) = (r.unwrap_or(Value::Null), t.unwrap_or(Value::Null));
    if !d.is_object() && !t.is_object() { return None; }
    let list = |v: &Value, n: usize| v.as_array().into_iter().flatten().filter_map(|x| x["description"].as_str().or_else(|| x.as_str()).map(|s| s.chars().take(60).collect::<String>())).take(n).collect::<Vec<_>>();
    let genres = { let g = list(&d["genres"], 6); if g.is_empty() { t["genre"].as_str().unwrap_or("").split(',').map(|x| x.trim().to_string()).filter(|x| !x.is_empty()).take(6).collect() } else { g } };
    let q = &r["query_summary"];
    let (pos, all) = (q["total_positive"].as_f64().unwrap_or(0.0), q["total_reviews"].as_f64().unwrap_or(0.0));
    Some(json!({ "src": "Steam", "appid": id, "name": cut(&d["name"], 120), "genres": genres, "tags": t["tags"], "about": words(&cut(&d["short_description"], 700)),
        "dev": list(&d["developers"], 2), "pub": list(&d["publishers"], 2), "date": cut(&d["release_date"]["date"], 40), "soon": d["release_date"]["coming_soon"] == json!(true),
        "players": list(&d["categories"], 40).into_iter().filter(|c| ["Single-player", "Multi-player", "Co-op", "Online Co-op", "Online PvP", "MMO", "Full controller support", "Steam Cloud"].contains(&c.as_str())).collect::<Vec<_>>(),
        "review": if all > 0.0 { json!({ "pct": (pos / all * 100.0).round(), "count": all, "word": cut(&q["review_score_desc"], 40) }) } else { Value::Null },
        "critics": d["metacritic"]["score"].as_f64(), "now": n.ok().and_then(|n| n["response"]["player_count"].as_u64()),
        "img": d["header_image"].as_str().filter(|u| u.starts_with("https://")), "url": format!("https://store.steampowered.com/app/{id}/") }))
}
/// a game no store of Steam's has: its Wikipedia page, and the facts Wikidata keeps for it
async fn from_wiki(name: &str) -> Option<Value> {
    let want = crate::covers::norm(name);
    let u = format!("https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch={}&gsrlimit=4&prop=extracts%7Cpageprops%7Cinfo&inprop=url&exintro=1&explaintext=1&exsentences=4&redirects=1", enc(&format!("{name} video game")));
    let v = util::get_json(&u, 2 << 20).await.ok()?;
    let mut pages: Vec<&Value> = v["query"]["pages"].as_object()?.values().collect();
    pages.sort_by_key(|p| p["index"].as_u64().unwrap_or(99));
    let p = pages.into_iter().find(|p| { let t = crate::covers::norm(p["title"].as_str().unwrap_or("")); t == want || t.starts_with(&format!("{want} video game")) || t.ends_with("video game") && t.starts_with(&want) })?;
    let q = p["pageprops"]["wikibase_item"].as_str().filter(|q| q.len() < 14 && q.starts_with('Q') && digits(&q[1..]))?.to_string();
    let about = words(p["extract"].as_str().unwrap_or(""));
    let e = util::get_json(&format!("https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&ids={q}&props=claims"), 8 << 20).await.ok()?;
    let claims = &e["entities"][&q]["claims"];
    let ids = |p: &str, n: usize| claims[p].as_array().into_iter().flatten().filter_map(|c| c["mainsnak"]["datavalue"]["value"]["id"].as_str().map(String::from)).take(n).collect::<Vec<_>>();
    let (ge, de, pu) = (ids("P136", 6), ids("P178", 2), ids("P123", 2));
    if ge.is_empty() && de.is_empty() { return None; }                       // not a game after all
    let mut l: Vec<String> = [ge.clone(), de.clone(), pu.clone()].concat(); l.sort(); l.dedup();
    let names = util::get_json(&format!("https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&ids={}&props=labels&languages=en", l.join("%7C")), 1 << 20).await.unwrap_or(Value::Null);
    let named = |v: Vec<String>| v.iter().filter_map(|i| names["entities"][i]["labels"]["en"]["value"].as_str()).map(|s| { let mut c = s.trim_end_matches(" video game").chars(); c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default() }).collect::<Vec<_>>();
    let score = claims["P444"].as_array().into_iter().flatten().filter_map(|c| {
        let s = c["mainsnak"]["datavalue"]["value"].as_str()?;
        let n = s.strip_suffix("/100").or_else(|| s.strip_suffix('%'))?.trim().parse::<f64>().ok()?;
        (n > 0.0 && n <= 100.0).then_some(n)
    }).collect::<Vec<_>>();
    let year = claims["P577"].as_array().into_iter().flatten().filter_map(|c| c["mainsnak"]["datavalue"]["value"]["time"].as_str().and_then(|t| t.get(1..5)).map(String::from)).filter(|y| y > &"1950".to_string()).min().unwrap_or_default();
    Some(json!({ "src": "Wikipedia", "name": p["title"], "genres": named(ge), "tags": [], "about": about.chars().take(600).collect::<String>(), "dev": named(de), "pub": named(pu), "date": year, "review": null,
        "critics": if score.is_empty() { Value::Null } else { json!((score.iter().sum::<f64>() / score.len() as f64).round()) },
        "url": p["fullurl"].as_str().filter(|u| u.starts_with("https://en.wikipedia.org/")) }))
}

#[tauri::command]
pub async fn game_facts(appid: Option<String>, name: String, fresh: Option<bool>) -> Result<Value, String> {
    let appid = appid.filter(|a| digits(a));
    let name: String = name.trim().chars().take(120).collect();
    if appid.is_none() && name.chars().count() < 2 { return Err("No name".into()); }
    let key = appid.as_ref().map(|a| format!("s:{a}")).unwrap_or_else(|| format!("n:{}", crate::covers::norm(&name)));
    if fresh != Some(true) {
        if let Some(v) = KEPT.lock().ok().and_then(|k| k.get(&key).cloned()).filter(|v| util::now_ms().saturating_sub(v["at"].as_u64().unwrap_or(0)) < KEEP_MS) { return Ok(v); }
    }
    // is anyone there at all? (no connection must not be kept as "nothing found")
    let mut got = None;
    if let Some(a) = &appid { got = from_steam(a).await; }
    else {
        for n in sold_as(&name) { if let Some(id) = crate::notify::steam_id_for(&n).await { got = from_steam(&id).await; if got.is_some() { break; } } }
        if got.is_none() { for n in sold_as(&name) { got = from_wiki(&n).await; if got.is_some() { break; } } }
    }
    let mut v = match got { Some(v) => v, None => {
        if util::get_json("https://store.steampowered.com/api/storesearch/?term=portal&cc=us&l=en", 1 << 20).await.is_err() { return Err("No connection".into()); }
        json!({ "none": true })
    } };
    v["at"] = json!(util::now_ms());
    if let Ok(mut k) = KEPT.lock() {
        if k.len() > 1500 { k.clear(); }
        k.insert(key, v.clone());
        let _ = util::write_atomic(&file(), Value::Object(k.clone()).to_string().as_bytes());
    }
    Ok(v)
}

/// how much room a game takes on this PC, and how much is left on its drive
#[tauri::command]
pub async fn game_disk(plat: String, id: String) -> Result<Value, String> {
    let (dir, known) = { let (p, i) = (plat.clone(), id.clone()); tauri::async_runtime::spawn_blocking(move || crate::games::place_of(&p, &i)).await.map_err(|e| e.to_string())? };
    let dir = dir.ok_or("Its folder wasn’t found")?;
    let size = if known > 0 { json!({ "bytes": known }) } else { crate::files::fx_size(dir.display().to_string()).await? };
    Ok(json!({ "dir": dir.display().to_string(), "bytes": size["bytes"], "partial": size["partial"], "free": free_on(&dir) }))
}
pub(crate) fn free_on(p: &Path) -> Option<u64> {
    use windows::{core::HSTRING, Win32::Storage::FileSystem::GetDiskFreeSpaceExW};
    let mut f = 0u64;
    unsafe { GetDiskFreeSpaceExW(&HSTRING::from(p), Some(&mut f), None, None) }.ok().map(|_| f)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn names_to_look_for() {
        assert_eq!(sold_as("Overwatch® 2"), vec!["Overwatch 2"]);
        assert_eq!(sold_as("Hogwarts Legacy Digital Deluxe Edition"), vec!["Hogwarts Legacy Digital Deluxe Edition", "Hogwarts Legacy"]);
        assert_eq!(words("<b>A</b> &amp; B"), "A & B");
    }
    /// cargo test --lib live_facts -- --ignored --nocapture
    #[tokio::test]
    #[ignore]
    async fn live_facts() {
        for (a, n) in [(Some("1245620"), "Elden Ring"), (None, "Diablo IV"), (None, "World of Warcraft"), (None, "Star Citizen"), (None, "Fortnite"), (None, "Hearthstone")] {
            let v = match a { Some(a) => from_steam(a).await, None => { let id = crate::notify::steam_id_for(n).await; match id { Some(i) => from_steam(&i).await, None => from_wiki(n).await } } };
            println!("{n}: {}", v.map(|v| v.to_string().chars().take(900).collect::<String>()).unwrap_or("-".into()));
        }
    }
}
