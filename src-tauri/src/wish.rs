//! Gaming › Wishlist: look a game up on Steam and the other PC stores, and everything the list keeps an eye on:
//! release, price, sales and news. Steam's own store and news pages, and CheapShark for the prices in the other stores.
//! The list itself lives on the page (wishlist.js); only a game's name or number is asked for.

use crate::util::{self, cut};
use serde_json::{json, Value};
use tauri::AppHandle;

const CS: &str = "https://www.cheapshark.com/api/1.0";
/// CheapShark's numbers for the stores
const STORES: [(&str, &str); 14] = [("1", "Steam"), ("25", "Epic Games Store"), ("7", "GOG"), ("13", "Ubisoft Store"), ("2", "GamersGate"), ("3", "Green Man Gaming"), ("11", "Humble Store"),
    ("15", "Fanatical"), ("21", "WinGameStore"), ("23", "GameBillet"), ("27", "Gamesplanet"), ("30", "IndieGala"), ("32", "AllYouPlay"), ("35", "DreamGame")];

fn enc(x: &str) -> String { x.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect() }
fn digits(x: &str) -> bool { !x.is_empty() && x.len() <= 10 && x.bytes().all(|b| b.is_ascii_digit()) }
/// the country set in Windows: Steam answers with that country's prices
fn country() -> String {
    let mut b = [0u16; 10];
    let n = unsafe { windows::Win32::Globalization::GetUserDefaultGeoName(&mut b) };
    let c = String::from_utf16_lossy(&b[..(n.max(1) as usize - 1).min(9)]).to_lowercase();
    if c.len() == 2 && c.bytes().all(|b| b.is_ascii_lowercase()) { c } else { "us".into() }
}
fn pic(v: &Value) -> String { v.as_str().filter(|u| u.starts_with("https://") && u.len() < 500).unwrap_or("").to_string() }
fn num(v: &Value) -> f64 { v.as_f64().or_else(|| v.as_str().and_then(|s| s.parse().ok())).unwrap_or(0.0) }

/// games by name: Steam first (also games that aren't out yet), then games only the other stores have
#[tauri::command]
pub async fn wish_search(q: String) -> Result<Value, String> {
    let q: String = q.trim().chars().take(80).collect();
    if q.chars().count() < 2 { return Ok(json!([])); }
    let (su, cu) = (format!("https://store.steampowered.com/api/storesearch/?term={}&cc={}&l=english", enc(&q), country()), format!("{CS}/games?title={}&limit=30", enc(&q)));
    let (a, b) = tokio::join!(util::get_json(&su, 1 << 20), util::get_json(&cu, 1 << 20));
    if a.is_err() && b.is_err() { return Err("The stores didn’t answer — check the internet connection".into()); }
    let mut out: Vec<Value> = vec![];
    for i in a.ok().and_then(|v| v["items"].as_array().cloned()).unwrap_or_default().iter().take(20) {
        let Some(id) = i["id"].as_u64() else { continue };
        let p = &i["price"];
        out.push(json!({ "appid": id.to_string(), "cs": "", "name": cut(&i["name"], 120), "img": pic(&i["tiny_image"]), "stores": "Steam",
            "price": if p.is_object() { json!({ "final": num(&p["final"]) / 100.0, "initial": num(&p["initial"]) / 100.0, "cur": cut(&p["currency"], 5) }) } else { Value::Null } }));
    }
    for i in b.ok().and_then(|v| v.as_array().cloned()).unwrap_or_default() {
        let (cs, app) = (cut(&i["gameID"], 12), cut(&i["steamAppID"], 12));
        if !digits(&cs) { continue; }
        if let Some(x) = out.iter_mut().find(|x| !app.is_empty() && x["appid"] == json!(app)) { x["cs"] = json!(cs); x["stores"] = json!("Steam and others"); continue; }
        if out.len() >= 36 { continue; }
        out.push(json!({ "appid": app, "cs": cs, "name": cut(&i["external"], 120), "img": pic(&i["thumb"]), "stores": if app.is_empty() { "Other stores" } else { "Steam and others" },
            "price": json!({ "final": num(&i["cheapest"]), "initial": num(&i["cheapest"]), "cur": "USD", "from": true }) }));
    }
    Ok(json!(out))
}

/// everything about one game on the list, as it is now
#[tauri::command]
pub async fn wish_info(appid: String, cs: String) -> Result<Value, String> {
    if (!appid.is_empty() && !digits(&appid)) || (!cs.is_empty() && !digits(&cs)) || (appid.is_empty() && cs.is_empty()) { return Err("Not a game".into()); }
    let steam = async {
        if appid.is_empty() { return (Value::Null, Value::Null); }
        let (u, n) = (format!("https://store.steampowered.com/api/appdetails?appids={appid}&cc={}&l=english", country()), format!("https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid={appid}&count=6&maxlength=500&feeds=steam_community_announcements"));
        let (d, n) = tokio::join!(util::get_json(&u, 4 << 20), util::get_json(&n, 2 << 20));
        (d.ok().map(|d| d[appid.as_str()]["data"].clone()).unwrap_or(Value::Null), n.unwrap_or(Value::Null))
    };
    let shops = async {
        let id = if !cs.is_empty() { cs.clone() } else {
            let l = util::get_json(&format!("{CS}/games?steamAppID={appid}&limit=1"), 1 << 18).await.unwrap_or(Value::Null);
            cut(&l[0]["gameID"], 12)
        };
        if !digits(&id) { return (String::new(), Value::Null); }
        let v = util::get_json(&format!("{CS}/games?id={id}"), 1 << 20).await.unwrap_or(Value::Null);
        (id, v)
    };
    // the exact hour it comes out and when Steam's sale ends (Steam's own shop pages read them here too)
    let times = async {
        if appid.is_empty() { return Value::Null; }
        let q = json!({ "ids": [{ "appid": appid.parse::<u64>().unwrap_or(0) }], "context": { "language": "english", "country_code": country().to_uppercase() }, "data_request": { "include_release": true, "include_all_purchase_options": true } });
        util::get_json(&format!("https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json={}", enc(&q.to_string())), 1 << 20).await.map(|v| v["response"]["store_items"][0].clone()).unwrap_or(Value::Null)
    };
    let ((d, news), (cs, deals), times) = tokio::join!(steam, shops, times);
    if !d.is_object() && !deals.is_object() { return Err("The stores didn’t answer for this game".into()); }
    let mut out = json!({ "cs": cs });
    if d.is_object() {
        let p = &d["price_overview"];
        let list = |v: &Value, n: usize| v.as_array().into_iter().flatten().filter_map(|x| x["description"].as_str().or_else(|| x.as_str()).map(String::from)).take(n).collect::<Vec<_>>().join(", ");
        out["steam"] = json!({ "name": cut(&d["name"], 120), "coming": d["release_date"]["coming_soon"] == json!(true), "date": cut(&d["release_date"]["date"], 40), "free": d["is_free"] == json!(true),
            "early": d["genres"].as_array().is_some_and(|g| g.iter().any(|x| x["id"] == json!("70"))), "img": pic(&d["header_image"]), "about": util_text(&cut(&d["short_description"], 500)),
            "genres": list(&d["genres"], 5), "dev": list(&d["developers"], 2),
            "price": if p.is_object() { json!({ "final": num(&p["final"]) / 100.0, "initial": num(&p["initial"]) / 100.0, "cur": cut(&p["currency"], 5), "pct": num(&p["discount_percent"]) }) } else { Value::Null } });
        let (r, sale) = (&times["release"], &times["best_purchase_option"]["active_discounts"][0]["discount_end_date"]);
        if r["coming_soon_display"] == json!("date_full") { out["steam"]["outAt"] = json!(num(&r["steam_release_date"]) * 1000.0); }
        if num(sale) > 0.0 { out["steam"]["saleEnd"] = json!(num(sale) * 1000.0); }
        out["news"] = news["appnews"]["newsitems"].as_array().into_iter().flatten().map(|n| json!({ "id": cut(&n["gid"], 40), "title": cut(&n["title"], 160), "date": num(&n["date"]) * 1000.0, "url": pic(&n["url"]), "text": crate::games::news_text(&cut(&n["contents"], 500)) })).collect();
    }
    if deals.is_object() {
        out["name"] = json!(cut(&deals["info"]["title"], 120));
        out["thumb"] = json!(pic(&deals["info"]["thumb"]));
        out["low"] = json!({ "usd": num(&deals["cheapestPriceEver"]["price"]), "at": num(&deals["cheapestPriceEver"]["date"]) * 1000.0 });
        let mut l: Vec<Value> = deals["deals"].as_array().into_iter().flatten().filter_map(|x| {
            let name = STORES.iter().find(|s| x["storeID"] == json!(s.0))?.1;
            Some(json!({ "store": name, "deal": cut(&x["dealID"], 200), "usd": num(&x["price"]), "was": num(&x["retailPrice"]), "pct": num(&x["savings"]).round() }))
        }).collect();
        l.sort_by(|a, b| num(&a["usd"]).total_cmp(&num(&b["usd"])));
        out["deals"] = json!(l);
    }
    Ok(out)
}
fn util_text(x: &str) -> String { x.replace("&amp;", "&").replace("&quot;", "\"").replace("&#39;", "'").replace("&lt;", "<").replace("&gt;", ">") }

/// open the game's page in a store: its Steam page, one of the offers in the list, or a news post
#[tauri::command]
pub fn wish_open(app: AppHandle, kind: String, id: String) -> bool {
    use tauri_plugin_opener::OpenerExt;
    match kind.as_str() {
        "steam" if digits(&id) => app.opener().open_url(format!("steam://store/{id}"), None::<&str>).is_ok() || { crate::about::open_external_safe(&app, &format!("https://store.steampowered.com/app/{id}/")); true },
        "deal" if !id.is_empty() && id.len() <= 200 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b"%+/=-_".contains(&b)) => { crate::about::open_external_safe(&app, &format!("https://www.cheapshark.com/redirect?dealID={id}")); true }
        "news" => match url::Url::parse(&id) {
            Ok(u) if u.scheme() == "https" && u.host_str().is_some_and(|h| ["steamstore-a.akamaihd.net", "store.steampowered.com", "steamcommunity.com"].contains(&h)) => { crate::about::open_external_safe(&app, u.as_str()); true }
            _ => false,
        },
        _ => false,
    }
}

/// a Windows notification about a game on the list
#[tauri::command]
pub fn wish_tell(app: AppHandle, title: String, text: String) {
    crate::shell::notify(&app, &title.chars().take(120).collect::<String>(), &text.chars().take(240).collect::<String>());
}

#[cfg(test)]
mod tests {
    /// cargo test --lib live_wish -- --ignored --nocapture
    #[tokio::test]
    #[ignore]
    async fn live_wish() {
        println!("country {}", super::country());
        let l = super::wish_search("hades".into()).await.unwrap();
        assert!(l.as_array().unwrap().len() > 2);
        for x in l.as_array().unwrap().iter().take(8) { println!("{x}"); }
        let i = super::wish_info("1145350".into(), String::new()).await.unwrap();
        println!("{}", serde_json::to_string_pretty(&i).unwrap().chars().take(3500).collect::<String>());
        assert!(i["steam"]["name"] == "Hades II" && i["deals"].as_array().is_some_and(|d| !d.is_empty()) && i["news"].as_array().is_some_and(|d| !d.is_empty()));
    }
}
