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
    static TAGS: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)\s*\((steam|epic games( store)?|gog|ea|ea app|origin|ubisoft( connect)?|battle\.net|microsoft store|xbox|pc)\)|\s+(steam\s+)?(game\s+)?key\s*$|\s+giveaway\s*$").unwrap());
    for _ in 0..3 { title = TAGS.replace_all(&title, "").trim().to_string(); }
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

/// where a GamerPower link leads (it answers with a redirect): the store's page, or another site that gives out keys
async fn leads_to(u: &str) -> Option<url::Url> {
    static NOFOLLOW: Lazy<reqwest::Client> = Lazy::new(|| reqwest::Client::builder().user_agent("TheWindowsBook-desktop").https_only(true)
        .timeout(Duration::from_secs(10)).redirect(reqwest::redirect::Policy::none()).build().expect("client"));
    if gp_link(u).is_empty() { return None; }
    let r = NOFOLLOW.get(u).send().await.ok()?;
    let loc = r.headers().get(reqwest::header::LOCATION)?.to_str().ok()?;
    let p = url::Url::parse(loc).ok()?;
    (p.scheme() == "https" && p.host_str().is_some()).then_some(p)
}
const STORE_HOSTS: [&str; 9] = ["store.steampowered.com", "store.epicgames.com", "www.gog.com", "www.ea.com", "shop.battle.net", "store.ubisoft.com", "apps.microsoft.com", "www.microsoft.com", "www.xbox.com"];
fn ok_part(x: &str, max: usize) -> bool { !x.is_empty() && x.len() <= max && x.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') }
fn norm(x: &str) -> String { x.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect() }

#[derive(Clone, Default)]
struct Found { page: Option<url::Url>, key_site: String, appid: String }
static FOUND: Lazy<Mutex<std::collections::HashMap<String, Found>>> = Lazy::new(|| Mutex::new(std::collections::HashMap::new()));
/// the game's Steam app id, found by its name in Steam's store search (exact name first)
async fn steam_search(title: &str) -> String {
    let u = format!("https://store.steampowered.com/api/storesearch/?term={}&cc=us&l=en", urlenc(title));
    let Ok(v) = crate::util::get_json(&u, 300_000).await else { return String::new() };
    let items = v["items"].as_array().cloned().unwrap_or_default();
    let want = norm(title);
    let pick = items.iter().find(|i| norm(i["name"].as_str().unwrap_or("")) == want)
        .or_else(|| items.iter().find(|i| { let n = norm(i["name"].as_str().unwrap_or("")); !want.is_empty() && (n.starts_with(&want) || want.starts_with(&n)) && n.len() + 3 >= want.len() }));
    pick.and_then(|i| i["id"].as_u64()).map(|x| x.to_string()).unwrap_or_default()
}
fn urlenc(x: &str) -> String {
    x.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect()
}
/// where a giveaway leads, and its Steam app (cached while the book runs)
async fn find(g: &Value) -> Found {
    let id = g["id"].as_str().unwrap_or("").to_string();
    if let Some(f) = FOUND.lock().ok().and_then(|m| m.get(&id).cloned()) { return f; }
    let mut f = Found::default();
    if let Some(p) = leads_to(g["url"].as_str().unwrap_or("")).await {
        let host = p.host_str().unwrap_or("").to_string();
        if STORE_HOSTS.contains(&host.as_str()) {
            if host == "store.steampowered.com" {
                let seg: Vec<String> = p.path_segments().map(|s| s.map(String::from).collect()).unwrap_or_default();
                if seg.first().map(|x| x.as_str()) == Some("app") { if let Some(a) = seg.get(1).filter(|a| a.len() <= 10 && a.chars().all(|c| c.is_ascii_digit())) { f.appid = a.clone(); } }
            }
            f.page = Some(p);
        } else {
            f.key_site = host;   // a key handed out on another site (e.g. Alienware Arena): claim there, then activate in the app
            f.page = Some(p);
        }
    }
    // Steam info for every giveaway that is on Steam too (most Epic and key giveaways are)
    if f.appid.is_empty() { f.appid = steam_search(g["title"].as_str().unwrap_or("")).await; }
    if let Ok(mut m) = FOUND.lock() { m.insert(id, f.clone()); }
    f
}
fn listed(id: &str) -> Option<Value> {
    CACHE.lock().ok().and_then(|c| c.clone()).map(|(_, l)| l).unwrap_or_default().into_iter().find(|g| g["id"].as_str() == Some(id))
}

/// More about a free game: genre, reviews, screenshots and a trailer — from the Steam store (the same game on Steam)
#[tauri::command]
pub async fn fg_info(id: String) -> Result<Value, String> {
    static INFO: Lazy<Mutex<std::collections::HashMap<String, Value>>> = Lazy::new(|| Mutex::new(std::collections::HashMap::new()));
    if let Some(v) = INFO.lock().ok().and_then(|m| m.get(&id).cloned()) { return Ok(v); }
    let g = listed(&id).ok_or("Not in the list")?;
    let f = find(&g).await;
    let mut out = json!({ "appid": f.appid, "keySite": f.key_site, "storeHost": f.page.as_ref().and_then(|p| p.host_str().map(String::from)).unwrap_or_default() });
    if !f.appid.is_empty() {
        let a = &f.appid;
        let (det, rev) = tokio_join(
            crate::util::get_json(&format!("https://store.steampowered.com/api/appdetails?appids={a}&cc=us&l=english"), 3_000_000),
            crate::util::get_json(&format!("https://store.steampowered.com/appreviews/{a}?json=1&language=all&purchase_type=all&num_per_page=0"), 200_000)).await;
        if let Ok(d) = det { let d = &d[a.as_str()]["data"];
            if d.is_object() {
                let st = |v: &Value, n: usize| crate::util::cut(v, n);
                let steam_img = |u: &str| (u.starts_with("https://") && url::Url::parse(u).ok().and_then(|p| p.host_str().map(|h| h.ends_with(".steamstatic.com"))).unwrap_or(false)).then(|| u.to_string());
                out["genres"] = json!(d["genres"].as_array().into_iter().flatten().filter_map(|x| x["description"].as_str()).take(6).collect::<Vec<_>>());
                out["tags"] = json!(d["categories"].as_array().into_iter().flatten().filter_map(|x| x["description"].as_str()).filter(|c| ["Single-player", "Multi-player", "Co-op", "Online Co-op", "PvP", "Online PvP", "Full controller support", "Steam Achievements", "Steam Cloud"].contains(c)).take(6).collect::<Vec<_>>());
                out["about"] = json!(st(&d["short_description"], 600));
                out["released"] = json!(st(&d["release_date"]["date"], 30));
                out["dev"] = json!(d["developers"].as_array().into_iter().flatten().filter_map(|x| x.as_str()).take(2).collect::<Vec<_>>().join(", "));
                out["pub"] = json!(d["publishers"].as_array().into_iter().flatten().filter_map(|x| x.as_str()).take(2).collect::<Vec<_>>().join(", "));
                out["metacritic"] = json!(d["metacritic"]["score"].as_u64());
                out["shots"] = json!(d["screenshots"].as_array().into_iter().flatten().take(10).filter_map(|x| Some(json!({ "t": steam_img(x["path_thumbnail"].as_str()?)?, "f": steam_img(x["path_full"].as_str()?)? }))).collect::<Vec<_>>());
                let mv = d["movies"].as_array().and_then(|a| a.iter().find(|m| m["highlight"].as_bool() == Some(true)).or(a.first()).cloned());
                if let Some(m) = mv {
                    let vid = |k: &str| m[k].as_str().filter(|u| u.starts_with("https://video.") && u.contains(".steamstatic.com/")).map(String::from)
                        .or_else(|| m[k]["max"].as_str().filter(|u| u.starts_with("https://") && u.contains(".steamstatic.com/")).map(String::from));
                    out["trailer"] = json!({ "name": st(&m["name"], 120), "thumb": m["thumbnail"].as_str().and_then(steam_img), "hls": vid("hls_h264"), "mp4": vid("mp4"), "webm": vid("webm") });
                }
            }
        }
        if let Ok(r) = rev { let q = &r["query_summary"];
            if q["total_reviews"].as_u64().unwrap_or(0) > 0 {
                let (pos, tot) = (q["total_positive"].as_u64().unwrap_or(0), q["total_reviews"].as_u64().unwrap_or(0));
                out["reviews"] = json!({ "desc": crate::util::cut(&q["review_score_desc"], 40), "pos": pos, "total": tot, "pct": (pos as f64 * 100.0 / tot as f64).round() });
            }
        }
    }
    if let Ok(mut m) = INFO.lock() { if m.len() > 200 { m.clear(); } m.insert(id, out.clone()); }
    Ok(out)
}
async fn tokio_join<A: std::future::Future, B: std::future::Future>(a: A, b: B) -> (A::Output, B::Output) {
    let (mut ra, mut rb) = (None, None);
    let (mut a, mut b) = (Box::pin(a), Box::pin(b));
    std::future::poll_fn(|cx| {
        use std::task::Poll;
        if ra.is_none() { if let Poll::Ready(v) = a.as_mut().poll(cx) { ra = Some(v); } }
        if rb.is_none() { if let Poll::Ready(v) = b.as_mut().poll(cx) { rb = Some(v); } }
        if ra.is_some() && rb.is_some() { Poll::Ready(()) } else { Poll::Pending }
    }).await;
    (ra.unwrap(), rb.unwrap())
}

/// open the game's Steam page (in the Steam app when it is on this PC, else the browser)
#[tauri::command]
pub async fn fg_steam_page(app: AppHandle, id: String) -> bool {
    use tauri_plugin_opener::OpenerExt;
    let Some(g) = listed(&id) else { return false };
    let f = find(&g).await;
    if f.appid.is_empty() { return false; }
    let in_app = apps_cached().await.iter().any(|(n, _)| *n == "Steam");
    if in_app { app.opener().open_url(format!("steam://store/{}", f.appid), None::<&str>).is_ok() }
    else { crate::about::open_external_safe(&app, &format!("https://store.steampowered.com/app/{}/", f.appid)); true }
}
/// open the site that hands out the key (for key giveaways)
#[tauri::command]
pub async fn fg_key_site(app: AppHandle, id: String) -> bool {
    let Some(g) = listed(&id) else { return false };
    let f = find(&g).await;
    match f.page.filter(|_| !f.key_site.is_empty()) { Some(p) => { crate::about::open_external_safe(&app, p.as_str()); true } None => false }
}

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
        let f = find(&g).await;
        let page = f.page.clone().filter(|_| f.key_site.is_empty());
        let seg: Vec<String> = page.as_ref().and_then(|p| p.path_segments().map(|s| s.map(String::from).collect())).unwrap_or_default();
        let host = page.as_ref().and_then(|p| p.host_str().map(String::from)).unwrap_or_default();
        let deep = match store.as_str() {
            "Steam" if !f.appid.is_empty() => Some(format!("steam://store/{}", f.appid)),
            "Epic Games Store" if host == "store.epicgames.com" =>
                seg.iter().position(|s| s == "p").and_then(|i| seg.get(i + 1)).filter(|s| ok_part(s, 120)).map(|slug| format!("com.epicgames.launcher://store/p/{slug}")),
            "Microsoft Store" if host == "apps.microsoft.com" || host == "www.microsoft.com" =>
                seg.iter().rev().find(|s| s.len() == 12 && s.chars().all(|c| c.is_ascii_alphanumeric())).map(|pid| format!("ms-windows-store://pdp/?productid={pid}")),
            _ => None,
        };
        if let Some(d) = deep {
            if app.opener().open_url(d, None::<&str>).is_ok() { return Ok(json!({ "how": "app", "store": store, "keySite": f.key_site })); }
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

#[cfg(test)]
mod steam_find_tests {
    use super::*;
    #[test]
    fn titles_lose_store_and_key_tags() {
        let t = |x: &str| clean(&json!({ "id": 1, "title": x, "platforms": "PC, Steam", "type": "Game", "status": "Active" })).map(|v| v["title"].as_str().unwrap_or("").to_string());
        assert_eq!(t("Dwarven Realms (Steam) Key Giveaway").as_deref(), Some("Dwarven Realms"));
        assert_eq!(t("Hades (Epic Games) Giveaway").as_deref(), Some("Hades"));
    }
    #[tokio::test]
    #[ignore]
    async fn finds_on_steam() {
        let id = steam_search("Dwarven Realms").await;
        println!("dwarven realms appid: {id}");
        assert_eq!(id, "2015240");
    }
}
