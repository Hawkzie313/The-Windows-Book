// Gaming → Free games: games that are free to keep (or free to play for a while) right now.
// Source: GamerPower's public giveaway list (https only, no key, credited in the tab).
// Only text and a picture link are kept; "Get it" opens only a link from this list.
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::AppHandle;

const URL: &str = "https://www.gamerpower.com/api/giveaways?type=game&sort-by=date";
static CACHE: Lazy<Mutex<Option<(Instant, Vec<Value>)>>> = Lazy::new(|| Mutex::new(None));

fn s(v: &Value, k: &str, max: usize) -> String { v[k].as_str().unwrap_or("").trim().chars().filter(|c| !c.is_control() || *c == '\n').take(max).collect() }
fn gp_link(u: &str) -> String {
    if u.starts_with("https://www.gamerpower.com/") && !u.contains(char::is_whitespace) { u.to_string() } else { String::new() }
}

const MAJOR: [(&str, &str); 10] = [("Steam", "Steam"), ("Epic Games Store", "Epic Games Store"), ("GOG", "GOG"), ("Origin", "EA app"), ("EA App", "EA app"),
    ("EA", "EA app"), ("Battle.net", "Battle.net"), ("Ubisoft", "Ubisoft Connect"), ("Ubisoft Connect", "Ubisoft Connect"), ("Microsoft Store", "Microsoft Store")];

fn clean(v: &Value) -> Option<Value> {
    let id = v["id"].as_u64()?;
    let mut title = s(v, "title", 160);
    for tail in [" Giveaway", " giveaway"] { if let Some(t) = title.strip_suffix(tail) { title = t.trim().to_string(); } }
    if title.is_empty() { return None; }
    let desc = s(v, "description", 1200);
    let low = format!("{} {}", title, desc).to_lowercase();
    // most giveaways are yours to keep; a free weekend / play-for-a-while is marked as such
    let timed = ["free weekend", "free-to-play weekend", "play for free until", "free to play until", "free trial", "play free"].iter().any(|w| low.contains(w));
    let plats = s(v, "platforms", 120);
    // only the big PC stores (no itch.io, phones, consoles or loose DRM-free downloads)
    let store = plats.split(',').map(|p| p.trim()).find_map(|p| MAJOR.iter().find(|(k, _)| p.eq_ignore_ascii_case(k)).map(|(_, n)| *n))?.to_string();
    let end = s(v, "end_date", 30);
    Some(json!({
        "id": id.to_string(), "title": title, "worth": s(v, "worth", 20), "desc": desc,
        "how": s(v, "instructions", 1200), "plats": plats, "store": store,
        "img": gp_link(v["image"].as_str().unwrap_or("")), "thumb": gp_link(v["thumbnail"].as_str().unwrap_or("")),
        "url": gp_link(v["open_giveaway_url"].as_str().unwrap_or("")), "page": gp_link(v["gamerpower_url"].as_str().unwrap_or("")),
        "at": s(v, "published_date", 30), "end": if end == "N/A" { String::new() } else { end },
        "kind": if timed { "timed" } else { "keep" }, "users": v["users"].as_u64().unwrap_or(0)
    }))
}

/// the list (fetched at most every 20 minutes unless `force`)
#[tauri::command]
pub async fn fg_list(force: Option<bool>) -> Result<Value, String> {
    if !force.unwrap_or(false) {
        if let Some((t, l)) = CACHE.lock().ok().and_then(|c| c.clone()) {
            if t.elapsed() < Duration::from_secs(20 * 60) { return Ok(json!({ "items": l, "cached": true })); }
        }
    }
    let raw = crate::util::get_json(URL, 4_000_000).await?;
    let items: Vec<Value> = raw.as_array().map(|a| a.iter().take(200).filter_map(clean).collect()).unwrap_or_default();
    if let Ok(mut c) = CACHE.lock() { *c = Some((Instant::now(), items.clone())); }
    Ok(json!({ "items": items, "cached": false }))
}

/// open a giveaway (or its page) in the browser — only links from the list above
#[tauri::command]
pub fn fg_open(app: AppHandle, id: String, page: Option<bool>) -> bool {
    let l = CACHE.lock().ok().and_then(|c| c.clone()).map(|(_, l)| l).unwrap_or_default();
    let Some(g) = l.iter().find(|g| g["id"].as_str() == Some(id.as_str())) else { return false };
    let u = g[if page.unwrap_or(false) { "page" } else { "url" }].as_str().unwrap_or("");
    if u.is_empty() { return false; }
    crate::about::open_external_safe(&app, u);
    true
}

/* ---------- Major sales: the calendar file in the book's own GitHub repository ---------- */
const SALE_HOSTS: [&str; 10] = ["store.steampowered.com", "store.epicgames.com", "www.gog.com", "www.humblebundle.com", "store.ubisoft.com",
    "www.ea.com", "www.xbox.com", "shop.battle.net", "www.fanatical.com", "www.greenmangaming.com"];
fn sale_url(u: &str) -> Option<String> {
    let p = url::Url::parse(u).ok()?;
    (p.scheme() == "https" && SALE_HOSTS.contains(&p.host_str()?)).then(|| p.to_string())
}
static SALES: Lazy<Mutex<Option<(Instant, Value)>>> = Lazy::new(|| Mutex::new(None));

/// newer sale dates than the ones built into this version (null when there is no file or it can't be read)
#[tauri::command]
pub async fn sales_list(app: AppHandle) -> Value {
    if let Some((t, v)) = SALES.lock().ok().and_then(|c| c.clone()) {
        if t.elapsed() < Duration::from_secs(6 * 3600) { return v; }
    }
    let repo = crate::about::read_config(&app).update_repo;
    if repo.is_empty() { return Value::Null; }
    let Ok(raw) = crate::util::get_json(&format!("https://raw.githubusercontent.com/{repo}/main/sales.json"), 200_000).await else { return Value::Null };
    let sales: Vec<Value> = raw["sales"].as_array().map(|a| a.iter().take(80).filter_map(|x| {
        let id = s(x, "id", 60); let name = s(x, "name", 80); let start = s(x, "start", 30); let end = s(x, "end", 30);
        if id.is_empty() || name.is_empty() || start.is_empty() { return None; }
        Some(json!({ "id": id, "store": s(x, "store", 40), "name": name, "start": start, "end": end,
            "sure": match x["sure"].as_str() { Some("yes") => "yes", Some("maybe") => "maybe", _ => "expected" },
            "kind": if x["kind"].as_str() == Some("event") { "event" } else { "sale" },
            "note": s(x, "note", 300), "url": x["url"].as_str().and_then(sale_url).unwrap_or_default() }))
    }).collect()).unwrap_or_default();
    let v = if sales.is_empty() { Value::Null } else { json!({ "updated": s(&raw, "updated", 12), "sales": sales }) };
    if let Ok(mut c) = SALES.lock() { *c = Some((Instant::now(), v.clone())); }
    v
}

/// open a store's page (only the stores in the list above)
#[tauri::command]
pub fn sales_open(app: AppHandle, url: String) -> bool {
    match sale_url(&url) { Some(u) => { crate::about::open_external_safe(&app, &u); true } None => false }
}
