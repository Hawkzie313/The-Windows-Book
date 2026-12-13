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

/* ---------- Get it in the store's own app (when it is installed on this PC) ---------- */
/// which store apps are installed: Steam, Epic, GOG Galaxy, EA app, Battle.net, Ubisoft Connect (Microsoft Store is part of Windows)
fn store_apps() -> Vec<(&'static str, Option<String>)> {
    use winreg::{enums::*, RegKey};
    let proto = |p: &str| RegKey::predef(HKEY_CLASSES_ROOT).open_subkey_with_flags(p, KEY_READ).is_ok();
    let apps = crate::winx::win32_apps();
    // the launcher's own program, from its entry in Installed apps
    let exe = |re: &str| -> Option<String> {
        let r = regex::Regex::new(re).ok()?;
        apps.iter().filter(|a| r.is_match(a["name"].as_str().unwrap_or(""))).filter_map(|a| a["icon"].as_str().map(String::from))
            .find(|p| p.to_lowercase().ends_with(".exe") && std::path::Path::new(p).is_file())
    };
    let mut out = vec![];
    if proto("steam") { out.push(("Steam", None)); }
    if proto("com.epicgames.launcher") { out.push(("Epic Games Store", None)); }
    if let Some(e) = exe(r"(?i)^GOG GALAXY") { out.push(("GOG", Some(e))); }
    if let Some(e) = exe(r"(?i)^EA app$|^EA$") { out.push(("EA app", Some(e))); }
    if let Some(e) = exe(r"(?i)^Battle\.net$") { out.push(("Battle.net", Some(e))); } else if proto("battlenet") { out.push(("Battle.net", None)); }
    if let Some(e) = exe(r"(?i)^Ubisoft Connect$") { out.push(("Ubisoft Connect", Some(e))); } else if proto("uplay") { out.push(("Ubisoft Connect", None)); }
    if proto("ms-windows-store") { out.push(("Microsoft Store", None)); }
    out
}
static APPS: Lazy<Mutex<Option<(Instant, Vec<(&'static str, Option<String>)>)>>> = Lazy::new(|| Mutex::new(None));
async fn apps_cached() -> Vec<(&'static str, Option<String>)> {
    if let Some((t, a)) = APPS.lock().ok().and_then(|c| c.clone()) { if t.elapsed() < Duration::from_secs(120) { return a; } }
    let a = tauri::async_runtime::spawn_blocking(store_apps).await.unwrap_or_default();
    if let Ok(mut c) = APPS.lock() { *c = Some((Instant::now(), a.clone())); }
    a
}
/// the store apps on this PC (names as the free games list uses them)
#[tauri::command]
pub async fn fg_apps() -> Value {
    json!(apps_cached().await.into_iter().map(|(n, _)| n).collect::<Vec<_>>())
}

/// where a GamerPower link leads (it answers with a redirect to the store's page) — only to the stores' own sites
async fn store_page(u: &str) -> Option<url::Url> {
    static NOFOLLOW: Lazy<reqwest::Client> = Lazy::new(|| reqwest::Client::builder().user_agent("TheWindowsBook-desktop").https_only(true)
        .timeout(Duration::from_secs(10)).redirect(reqwest::redirect::Policy::none()).build().expect("client"));
    if gp_link(u).is_empty() { return None; }
    let r = NOFOLLOW.get(u).send().await.ok()?;
    let loc = r.headers().get(reqwest::header::LOCATION)?.to_str().ok()?;
    let p = url::Url::parse(loc).ok()?;
    let h = p.host_str()?;
    (p.scheme() == "https" && ["store.steampowered.com", "store.epicgames.com", "www.gog.com", "www.ea.com", "shop.battle.net", "store.ubisoft.com", "apps.microsoft.com", "www.microsoft.com", "www.xbox.com"].contains(&h)).then_some(p)
}
fn ok_part(x: &str, max: usize) -> bool { !x.is_empty() && x.len() <= max && x.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') }

/// Get it: in the store's own app when it is installed (Steam and Epic open the game's page; Microsoft Store too;
/// GOG Galaxy, EA app, Battle.net and Ubisoft Connect open the app), else the browser.
/// Returns how it was opened: "app:<store>", "app-home:<store>" (the app, not the game's page) or "web".
#[tauri::command]
pub async fn fg_claim(app: AppHandle, id: String) -> Result<Value, String> {
    let l = CACHE.lock().ok().and_then(|c| c.clone()).map(|(_, l)| l).unwrap_or_default();
    let g = l.iter().find(|g| g["id"].as_str() == Some(id.as_str())).cloned().ok_or("Not in the list")?;
    let store = g["store"].as_str().unwrap_or("").to_string();
    let link = g["url"].as_str().unwrap_or("").to_string();
    let apps = apps_cached().await;
    let mine = apps.iter().find(|(n, _)| *n == store).cloned();
    use tauri_plugin_opener::OpenerExt;
    if let Some((_, exe)) = mine {
        let page = store_page(&link).await;
        let seg: Vec<String> = page.as_ref().and_then(|p| p.path_segments().map(|s| s.map(String::from).collect())).unwrap_or_default();
        let deep = match (store.as_str(), page.as_ref().and_then(|p| p.host_str().map(String::from)).as_deref()) {
            ("Steam", Some("store.steampowered.com")) if seg.first().map(|s| s.as_str()) == Some("app") && seg.get(1).is_some_and(|a| a.len() <= 10 && a.chars().all(|c| c.is_ascii_digit())) =>
                Some(format!("steam://store/{}", seg[1])),
            ("Epic Games Store", Some("store.epicgames.com")) => {
                // /p/<slug> or /<lang>/p/<slug>
                seg.iter().position(|s| s == "p").and_then(|i| seg.get(i + 1)).filter(|s| ok_part(s, 120)).map(|slug| format!("com.epicgames.launcher://store/p/{slug}"))
            }
            ("Microsoft Store", Some("apps.microsoft.com" | "www.microsoft.com")) =>
                seg.iter().rev().find(|s| s.len() == 12 && s.chars().all(|c| c.is_ascii_alphanumeric())).map(|pid| format!("ms-windows-store://pdp/?productid={pid}")),
            _ => None,
        };
        if let Some(d) = deep {
            if app.opener().open_url(d, None::<&str>).is_ok() { return Ok(json!({ "how": "app", "store": store })); }
        }
        // the app itself, for stores whose giveaways are claimed inside the app (GOG, EA and Ubisoft giveaways
        // are claimed on their websites and then show up in the app, so those open the website)
        let in_app = ["Steam", "Epic Games Store", "Battle.net", "Microsoft Store"].contains(&store.as_str());
        let opened = in_app && match exe {
            Some(e) => app.opener().open_path(e, None::<&str>).is_ok(),
            None => match store.as_str() {
                "Steam" => app.opener().open_url("steam://open/main", None::<&str>).is_ok(),
                "Epic Games Store" => app.opener().open_url("com.epicgames.launcher://store", None::<&str>).is_ok(),
                "Battle.net" => app.opener().open_url("battlenet://", None::<&str>).is_ok(),
                "Ubisoft Connect" => app.opener().open_url("uplay://", None::<&str>).is_ok(),
                "Microsoft Store" => app.opener().open_url("ms-windows-store://home", None::<&str>).is_ok(),
                _ => false,
            },
        };
        if opened { return Ok(json!({ "how": "app-home", "store": store })); }
    }
    if link.is_empty() { return Err("No link".into()); }
    crate::about::open_external_safe(&app, &link);
    Ok(json!({ "how": "web", "store": store }))
}
