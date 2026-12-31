//! Box covers for games that are not on Steam (Gaming › This PC: Epic, Battle.net, GOG, Legacy and your own).
//!
//! Steam games have their cover in Steam's own library cache. For the others the book looks the cover up once:
//!   1. Epic's own catalog on this PC (the launcher keeps every owned game's tall library picture),
//!   2. the Steam store (many launcher games are sold there too — the same name, its tall library picture),
//!   3. the game's Wikipedia page (its box art).
//! The picture is downloaded once into the book's folder (covers\) and served to the page by
//! twbimg://cover/<key>. A game with no cover anywhere is not looked up again for a week.

use crate::util;
use base64::Engine;
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

const MAX_IMG: usize = 4 * 1024 * 1024;
const RETRY_MS: u64 = 7 * 24 * 3600 * 1000;

fn dir() -> PathBuf {
    let d = util::data_dir().join("covers");
    let _ = std::fs::create_dir_all(&d);
    d
}

/// a name as words: "Diablo® IV" → "diablo iv"
pub fn norm(name: &str) -> String {
    let n: String = name.to_lowercase().chars().map(|c| if c.is_alphanumeric() { c } else { ' ' }).collect();
    n.split_whitespace().collect::<Vec<_>>().join(" ")
}
fn key(name: &str) -> String {
    let h = Sha256::digest(norm(name).as_bytes());
    h.iter().take(12).map(|b| format!("{b:02x}")).collect()
}
fn file_of(k: &str) -> Option<PathBuf> {
    ["jpg", "png", "webp"].iter().map(|x| dir().join(format!("{k}.{x}"))).find(|p| p.is_file())
}

/// the cover already downloaded for this game name, as a page address (or "")
pub fn cached(name: &str) -> String {
    if norm(name).is_empty() { return String::new(); }
    let k = key(name);
    if file_of(&k).is_some() { format!("http://twbimg.localhost/cover/{k}") } else { String::new() }
}

/// for twbimg://cover/<key>: the file and its type (only ever a file in covers\ with a plain hex name)
pub fn served(k: &str) -> Option<(PathBuf, &'static str)> {
    if k.len() != 24 || !k.bytes().all(|b| b.is_ascii_hexdigit()) { return None; }
    let f = file_of(k)?;
    let mime = match f.extension().and_then(|x| x.to_str()) { Some("png") => "image/png", Some("webp") => "image/webp", _ => "image/jpeg" };
    Some((f, mime))
}

/* ---------- looking up ---------- */
static MISSES: Lazy<Mutex<HashMap<String, u64>>> = Lazy::new(|| {
    let m = std::fs::read_to_string(util::data_file("cover-misses.json")).ok()
        .and_then(|t| serde_json::from_str::<HashMap<String, u64>>(&t).ok()).unwrap_or_default();
    Mutex::new(m)
});
static BUSY: Lazy<Mutex<bool>> = Lazy::new(|| Mutex::new(false));

/// Epic's catalog on this PC: title → tall library picture
fn epic_catalog() -> HashMap<String, String> {
    let pd = std::env::var("ProgramData").unwrap_or(r"C:\ProgramData".into());
    let f = PathBuf::from(pd).join(r"Epic\EpicGamesLauncher\Data\Catalog\catcache.bin");
    let Ok(raw) = std::fs::read(&f) else { return HashMap::new() };
    if raw.len() > 64 * 1024 * 1024 { return HashMap::new(); }
    let raw: Vec<u8> = raw.into_iter().filter(|b| !b.is_ascii_whitespace()).collect();
    let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(&raw) else { return HashMap::new() };
    let Ok(Value::Array(items)) = serde_json::from_slice::<Value>(&bytes) else { return HashMap::new() };
    let mut out = HashMap::new();
    for it in items {
        let title = norm(it["title"].as_str().unwrap_or(""));
        if title.is_empty() { continue; }
        let imgs = it["keyImages"].as_array().cloned().unwrap_or_default();
        let pick = |t: &str| imgs.iter().find(|i| i["type"].as_str() == Some(t)).and_then(|i| i["url"].as_str().map(String::from));
        if let Some(u) = pick("DieselGameBoxTall").or_else(|| pick("OfferImageTall")).or_else(|| pick("DieselGameBox")) {
            out.entry(title).or_insert(u);
        }
    }
    out
}

/// Epic's own names for its games: by catalog number, and by the folder Epic installs them in ("JWE2" → "Jurassic World Evolution 2")
pub(crate) fn epic_titles() -> std::sync::Arc<HashMap<String, String>> {
    type Kept = (Option<std::time::SystemTime>, std::sync::Arc<HashMap<String, String>>);
    static K: Lazy<Mutex<Option<Kept>>> = Lazy::new(|| Mutex::new(None));
    let f = PathBuf::from(std::env::var("ProgramData").unwrap_or(r"C:\ProgramData".into())).join(r"Epic\EpicGamesLauncher\Data\Catalog\catcache.bin");
    let at = std::fs::metadata(&f).ok().and_then(|m| m.modified().ok());
    let Ok(mut k) = K.lock() else { return Default::default() };
    if let Some((t, m)) = k.as_ref() { if *t == at { return m.clone(); } }
    let mut out = HashMap::new();
    let items = std::fs::read(&f).ok().filter(|b| b.len() < 64 << 20).map(|b| b.into_iter().filter(|x| !x.is_ascii_whitespace()).collect::<Vec<u8>>())
        .and_then(|b| base64::engine::general_purpose::STANDARD.decode(b).ok()).and_then(|b| serde_json::from_slice::<Value>(&b).ok()).unwrap_or(Value::Null);
    for it in items.as_array().into_iter().flatten() {
        let t = it["title"].as_str().unwrap_or("").replace(['™', '®', '©', '\u{fffd}', '?'], "").split_whitespace().collect::<Vec<_>>().join(" ");
        // (the ™ signs reach this file as a "?"); a code name in one word is no better than the folder's own
        if t.is_empty() || t.chars().count() > 100 || it["title"].as_str().is_some_and(|x| x.matches('?').count() > 2) || (!t.contains(' ') && t.chars().filter(|c| c.is_uppercase()).count() > 2 && t.len() > 12) { continue; }
        if let Some(id) = it["id"].as_str() { out.insert(id.to_string(), t.clone()); }
        if let Some(d) = it["customAttributes"]["FolderName"]["value"].as_str().filter(|d| d.len() > 2) { out.entry(format!("dir:{}", d.to_lowercase())).or_insert(t); }
    }
    let m = std::sync::Arc::new(out);
    *k = Some((at, m.clone()));
    m
}

fn enc(s: &str) -> String { url::form_urlencoded::byte_serialize(s.as_bytes()).collect() }

/// a Steam game's tall library picture: the plain address, and the one newer games have (Steam's own store list names it)
async fn steam_tall(id: &str) -> Vec<String> {
    let mut out = vec![format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{id}/library_600x900.jpg")];
    let q = format!(r#"{{"ids":[{{"appid":{id}}}],"context":{{"language":"english","country_code":"US"}},"data_request":{{"include_assets":true}}}}"#);
    if let Ok(v) = util::get_json(&format!("https://api.steampowered.com/IStoreBrowseService/GetItems/v1?input_json={}", enc(&q)), 400_000).await {
        let a = &v["response"]["store_items"][0]["assets"];
        if let (Some(f), Some(n)) = (a["asset_url_format"].as_str(), a["library_capsule"].as_str()) {
            let u = f.replace("${FILENAME}", n);
            if !u.contains("..") { out.push(format!("https://shared.akamai.steamstatic.com/store_item_assets/{}", u.trim_start_matches('/'))); }
        }
    }
    out
}

/// the Steam store: a game of exactly that name → its Steam number
async fn steam_store(name: &str) -> Option<String> {
    let v = util::get_json(&format!("https://store.steampowered.com/api/storesearch/?term={}&l=english&cc=US", enc(name)), 400_000).await.ok()?;
    let want = norm(name);
    let it = v["items"].as_array()?.iter().find(|i| norm(i["name"].as_str().unwrap_or("")) == want)?;
    it["id"].as_u64().map(|x| x.to_string())
}

/// Wikipedia: the game's page → the picture in its info box (the box art)
async fn wikipedia(name: &str) -> Option<String> {
    let q = format!("{name} video game");
    let v = util::get_json(&format!("https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch={}&gsrlimit=3&prop=pageimages&piprop=original&pilicense=any&redirects=1", enc(&q)), 400_000).await.ok()?;
    let want = norm(name);
    let pages = v["query"]["pages"].as_object()?;
    let mut list: Vec<&Value> = pages.values().collect();
    list.sort_by_key(|p| p["index"].as_u64().unwrap_or(99));
    // the page must be about this game: its title starts with the game's name
    let p = list.into_iter().find(|p| norm(p["title"].as_str().unwrap_or("")).starts_with(&want))?;
    let src = p["original"]["source"].as_str()?;
    let low = src.split('?').next().unwrap_or("").to_lowercase();
    if low.ends_with(".svg") || low.contains("logo") { return None; }   // a logo is not a cover
    Some(src.to_string())
}

fn host_ok(u: &str) -> bool {
    let Ok(u) = url::Url::parse(u) else { return false };
    let h = u.host_str().unwrap_or("");
    u.scheme() == "https" && (h.ends_with(".epicgames.com") || h.ends_with(".steamstatic.com") || h == "upload.wikimedia.org")
}

/// download a picture (https, known hosts, at most 4 MB, and it must really be a picture)
async fn download(u: &str) -> Option<(Vec<u8>, &'static str)> {
    if !host_ok(u) { return None; }
    let r = util::HTTP.get(u).send().await.ok()?;
    if !r.status().is_success() || r.content_length().is_some_and(|n| n as usize > MAX_IMG) { return None; }
    let b = r.bytes().await.ok()?;
    if b.len() > MAX_IMG || b.len() < 2000 { return None; }
    let ext = if b.starts_with(&[0xFF, 0xD8, 0xFF]) { "jpg" } else if b.starts_with(b"\x89PNG") { "png" } else if b.len() > 12 && &b[0..4] == b"RIFF" && &b[8..12] == b"WEBP" { "webp" } else { return None };
    Some((b.to_vec(), ext))
}

/// look up the covers the page lacks (in the background, one run at a time); tells the page when new ones arrived
/// (a second list that comes while one is being looked up waits its turn)
pub fn fill(names: Vec<(String, String)>) {
    static NEXT: Lazy<Mutex<Vec<(String, String)>>> = Lazy::new(|| Mutex::new(Vec::new()));
    {
        let Ok(mut b) = BUSY.lock() else { return };
        if *b { if let Ok(mut n) = NEXT.lock() { if n.len() < 400 { n.extend(names); } } return; }
        *b = true;
    }
    tauri::async_runtime::spawn(async move {
        let now = util::now_ms();
        let need: Vec<(String, String)> = {
            let m = MISSES.lock().map(|m| m.clone()).unwrap_or_default();
            let mut seen = std::collections::HashSet::new();
            names.into_iter().filter(|(_, n)| {
                let k = key(n);
                !norm(n).is_empty() && seen.insert(k.clone()) && file_of(&k).is_none() && m.get(&k).is_none_or(|t| now.saturating_sub(*t) > RETRY_MS)
            }).take(120).collect()
        };
        let epic = if need.is_empty() { HashMap::new() } else { tauri::async_runtime::spawn_blocking(epic_catalog).await.unwrap_or_default() };
        let mut got = 0;
        for (plat, name) in need {
            let k = key(&name);
            let mut urls = vec![];
            if let Some(u) = epic.get(&norm(&name)) { urls.push(u.clone()); }
            if plat != "epic" || urls.is_empty() {
                let mut id = steam_store(&name).await.unwrap_or_default();
                if id.is_empty() && plat == "free" { id = crate::freegames::steam_search(&name).await; }   // giveaways: also "X: Complete Edition"
                if !id.is_empty() { urls.extend(steam_tall(&id).await); }
            }
            let mut saved = false;
            for u in urls.iter() {
                if let Some((b, ext)) = download(u).await {
                    saved = util::write_atomic(&dir().join(format!("{k}.{ext}")), &b).is_ok();
                    if saved { break; }
                }
            }
            if !saved {
                if let Some(u) = wikipedia(&name).await {
                    if let Some((b, ext)) = download(&u).await { saved = util::write_atomic(&dir().join(format!("{k}.{ext}")), &b).is_ok(); }
                }
            }
            if saved { got += 1; } else if let Ok(mut m) = MISSES.lock() { m.insert(k, now); }
        }
        if let Ok(m) = MISSES.lock() { let _ = util::write_atomic(&util::data_file("cover-misses.json"), json!(*m).to_string().as_bytes()); }
        if let Ok(mut b) = BUSY.lock() { *b = false; }
        if got > 0 { util::emit("games:covers", got); }
        let more = NEXT.lock().map(|mut n| std::mem::take(&mut *n)).unwrap_or_default();
        if !more.is_empty() { fill(more); }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn names_and_keys() {
        assert_eq!(norm("Diablo® IV"), "diablo iv");
        assert_eq!(norm("  World of  Warcraft™ "), "world of warcraft");
        assert_eq!(key("Diablo IV"), key("diablo® iv"));
        assert_eq!(key("x").len(), 24);
    }
    #[test]
    fn only_known_hosts_and_plain_keys() {
        assert!(host_ok("https://cdn1.epicgames.com/item/x/EGS.jpg"));
        assert!(host_ok("https://cdn.cloudflare.steamstatic.com/steam/apps/1/library_600x900.jpg"));
        assert!(host_ok("https://upload.wikimedia.org/wikipedia/en/a/a1/X.jpg"));
        assert!(!host_ok("http://upload.wikimedia.org/x.jpg"));
        assert!(!host_ok("https://evil.example/x.jpg"));
        assert!(!host_ok("https://epicgames.com.evil.example/x.jpg"));
        assert!(served("../../x").is_none());
        assert!(served("zzzzzzzzzzzzzzzzzzzzzzzz").is_none());
    }
}
