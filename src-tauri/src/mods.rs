//! Gaming Tools → Mods: find mods for your games, install them, and see what is installed.
//!   Where they come from: Nexus Mods, Thunderstore, Modrinth (Minecraft) and the Steam Workshop, read through
//!   their open pages. Thunderstore and Modrinth give the file straight away. Nexus and CurseForge only give it
//!   to a person on their site, so the book opens the mod's page, waits for the file in your Downloads folder and
//!   installs it from there. Workshop mods are added by Steam itself.
//!   Installing: the archive is unpacked in a folder of the book, each file is put where the game reads mods,
//!   a file of the game that is in the way is kept, and everything that was written is written down,
//!   so a mod can be turned off or taken out again and the game is as it was.

use crate::games::Game;
use crate::util;
use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, SystemTime};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

fn enc(x: &str) -> String { x.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect() }
fn slug_ok(x: &str) -> bool { !x.is_empty() && x.len() <= 120 && x.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c)) }
fn digits(x: &str) -> bool { !x.is_empty() && x.len() <= 20 && x.bytes().all(|b| b.is_ascii_digit()) }
fn num(v: &Value) -> f64 { v.as_f64().or_else(|| v.as_str().and_then(|s| s.parse().ok())).unwrap_or(0.0) }
fn low(p: &Path) -> String { p.file_name().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default() }
fn ext(p: &Path) -> String { p.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default() }
/// a description in a few plain words
fn plain(x: &str, n: usize) -> String {
    static T: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?s)<[^>]{0,400}>|\[/?[a-zA-Z*][^\]]{0,300}\]|!\[[^\]]*\]\([^)]*\)|https?://\S+").unwrap());
    let t = T.replace_all(x, " ").replace("&amp;", "&").replace("&quot;", "\"").replace("&#39;", "'").replace("&lt;", "<").replace("&gt;", ">").replace("&nbsp;", " ");
    let t: Vec<&str> = t.lines().map(|l| l.trim().trim_matches(|c| c == '#' || c == '*' || c == '-' || c == '=' || c == '_').trim()).filter(|l| !l.is_empty()).collect();
    let t = t.join("\n").split(' ').filter(|w| !w.is_empty()).collect::<Vec<_>>().join(" ");
    let mut o: String = t.chars().take(n).collect();
    if t.chars().count() > n { o.push('…'); }
    o
}

/* ---------- which site knows the game ---------- */
fn words(x: &str) -> Vec<String> {
    x.to_lowercase().replace('’', "'").replace("'s", "s").replace('&', " and ").split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty() && !["tm", "the", "r"].contains(w)).map(String::from).collect()
}
const EDITION: &[&str] = &["edition", "enhanced", "definitive", "remastered", "goty", "game", "of", "year", "wild", "hunt", "complete", "deluxe", "ultimate", "directors", "director", "s", "cut", "beta", "early", "access", "legendary", "gold", "anniversary", "special", "standard", "public", "test", "launcher", "version", "pc", "steam", "windows"];
/// the same game on a mod site: the same name, or the same name with only words like "Definitive Edition" behind it
fn alias(x: &str) -> String {
    match words(x).join(" ").as_str() {
        "elder scrolls v skyrim special edition" => "skyrim special edition".to_string(),
        "elder scrolls v skyrim" => "skyrim".into(), "elder scrolls iv oblivion" => "oblivion".into(), "elder scrolls iii morrowind" => "morrowind".into(),
        "elder scrolls iv oblivion remastered" => "oblivion remastered".into(),
        o => o.to_string(),
    }
}
pub fn same_game(mine: &str, site: &str) -> bool {
    let (a, b) = (alias(mine), alias(site));
    if a == b { return !a.is_empty(); }
    if b.len() < 5 || matches!(b.as_str(), "skyrim" | "oblivion") { return false; }
    a.strip_prefix(&format!("{b} ")).is_some_and(|r| r.split(' ').all(|w| EDITION.contains(&w)))
}
async fn kept(name: &str, url: &str, max: usize) -> Value {
    let f = util::data_file(name);
    let old = || std::fs::read_to_string(&f).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or(Value::Null);
    let fresh = std::fs::metadata(&f).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).is_some_and(|e| e < Duration::from_secs(7 * 86400));
    if fresh { let v = old(); if !v.is_null() { return v; } }
    match util::get_json(url, max).await { Ok(v) => { let _ = util::write_atomic(&f, v.to_string().as_bytes()); v } Err(_) => old() }
}
async fn nexus_games() -> Value { kept("mods-nexus.json", "https://data.nexusmods.com/file/nexus-data/games.json", 12_000_000).await }
async fn thunder_games() -> Value { kept("mods-thunder.json", "https://thunderstore.io/api/cyberstorm/community/?page=1", 8_000_000).await }
const CURSE: &[(&str, &str)] = &[("minecraft", "minecraft"), ("world of warcraft", "wow"), ("sims 4", "sims4"), ("starfield", "starfield"), ("stardew valley", "stardewvalley"), ("palworld", "palworld"), ("ark survival ascended", "ark-survival-ascended"), ("kerbal space program", "kerbal"), ("terraria", "terraria"), ("hogwarts legacy", "hogwarts-legacy"), ("final fantasy xvi", "final-fantasy-xvi")];
// games with a mods page of their own: that one comes first
const OWN_MENU: &[(&str, &str)] = &[
    ("baldurs gate 3", "Main menu › Mod Manager (Larian’s own, through mod.io)"), ("skyrim special edition", "Main menu › Creations"), ("fallout 4", "Main menu › Creations"), ("starfield", "Main menu › Creations"),
    ("snowrunner", "Main menu › Mod browser (mod.io)"), ("ark survival ascended", "Main menu › Mods list (CurseForge inside the game)"), ("cities skylines ii", "Main menu › Paradox Mods"), ("farming simulator 25", "Main menu › Downloadable content (ModHub)"),
    ("farming simulator 22", "Main menu › Downloadable content (ModHub)"), ("ready or not", "Main menu › Mods (mod.io)"), ("deep rock galactic", "Pause menu › Modding (mod.io)"), ("crusader kings iii", "The launcher › Mods"), ("stellaris", "The launcher › Mods"),
    ("hearts of iron iv", "The launcher › Mods"), ("europa universalis iv", "The launcher › Mods"), ("victoria 3", "The launcher › Mods"), ("sims 4", "Options › Game options › Other › Script mods allowed"), ("teardown", "Main menu › Mod manager"), ("rimworld", "Main menu › Mods"),
];
fn lookup<'a>(list: &[(&str, &'a str)], name: &str) -> Option<&'a str> { list.iter().find(|(n, _)| same_game(name, n)).map(|x| x.1) }

/// the site's games by their first word, so that 200 games don't each read the whole list
type ByWord = HashMap<String, Vec<Value>>;
fn by_word(v: &Value) -> ByWord {
    let mut m = ByWord::new();
    for x in v.as_array().into_iter().flatten() {
        if let Some(w) = words(x["name"].as_str().unwrap_or("")).into_iter().next() { m.entry(w).or_default().push(x.clone()); }
    }
    m
}
async fn sites() -> (ByWord, ByWord) { (by_word(&nexus_games().await), by_word(&thunder_games().await["results"])) }
fn sources(g: &Game, (nx, ts): &(ByWord, ByWord)) -> Value {
    if g.plat == "mc" { return json!({ "modrinth": "minecraft", "curse": "minecraft" }); }
    let mine = words(&g.name);
    let mut keys: Vec<String> = mine.first().cloned().into_iter().chain(alias(&g.name).split(' ').next().map(String::from)).collect();
    keys.dedup();
    let best = |v: &ByWord| {
        let a: Vec<&Value> = keys.iter().filter_map(|k| v.get(k)).flatten().collect();
        a.iter().find(|x| words(x["name"].as_str().unwrap_or("")) == mine).or_else(|| a.iter().find(|x| same_game(&g.name, x["name"].as_str().unwrap_or("")))).map(|x| (*x).clone())
    };
    let mut o = json!({});
    if let Some(x) = best(nx) { o["nexus"] = x["domain_name"].clone(); o["nexusId"] = x["id"].clone(); }
    if let Some(x) = best(ts) { o["thunder"] = x["identifier"].clone(); }
    if g.plat == "steam" { o["workshop"] = json!(g.id); }
    if let Some(c) = lookup(CURSE, &g.name) { o["curse"] = json!(c); }
    o
}

fn mc_dir() -> Option<PathBuf> { dirs::config_dir().map(|d| d.join(".minecraft")).filter(|d| d.is_dir()) }
fn all_games() -> Vec<Game> {
    let mut v = crate::games::installed();
    if let Some(d) = mc_dir() { v.retain(|g| !g.name.to_lowercase().starts_with("minecraft launcher")); v.push(Game { plat: "mc".into(), id: "java".into(), name: "Minecraft".into(), dir: d, exe: None }); }
    v.sort_by_key(|g| g.name.to_lowercase());
    v
}
async fn game(plat: &str, id: &str) -> Result<Game, String> {
    let (p, i) = (plat.to_string(), id.to_string());
    tauri::async_runtime::spawn_blocking(move || if p == "mc" { all_games().into_iter().find(|g| g.plat == "mc") } else { crate::games::game_of(&p, &i) }).await.ok().flatten().ok_or("The game isn’t on this PC any more".into())
}

/// the games on this PC, each with the sites that have mods for it
#[tauri::command]
pub async fn mods_games() -> Value {
    let list = tauri::async_runtime::spawn_blocking(all_games).await.unwrap_or_default();
    let s = sites().await;
    let mut out = vec![];
    for g in &list { out.push(json!({ "plat": g.plat, "id": g.id, "name": g.name, "src": sources(g, &s), "own": lookup(OWN_MENU, &g.name) })); }
    json!(out)
}
/// a game you don't have (yet), by name, on Nexus Mods and Thunderstore
#[tauri::command]
pub async fn mods_find_game(q: String) -> Value {
    let k = words(&q).join(" ");
    if k.len() < 2 { return json!([]); }
    let (nx, ts) = (nexus_games().await, thunder_games().await);
    let mut m: HashMap<String, Value> = HashMap::new();
    for x in nx.as_array().into_iter().flatten() {
        let n = util::cut(&x["name"], 100);
        if !words(&n).join(" ").contains(&k) { continue; }
        m.insert(words(&n).join(" "), json!({ "plat": "", "id": x["domain_name"], "name": n, "src": { "nexus": x["domain_name"], "nexusId": x["id"] }, "n": x["downloads"] }));
    }
    for x in ts["results"].as_array().into_iter().flatten() {
        let n = util::cut(&x["name"], 100);
        if !words(&n).join(" ").contains(&k) { continue; }
        m.entry(words(&n).join(" ")).or_insert_with(|| json!({ "plat": "", "id": x["identifier"], "name": n, "src": {}, "n": 0 }))["src"]["thunder"] = x["identifier"].clone();
    }
    let mut v: Vec<Value> = m.into_values().collect();
    v.sort_by(|a, b| num(&b["n"]).total_cmp(&num(&a["n"])));
    v.truncate(24);
    json!(v)
}

/* ---------- browse ---------- */
async fn graph(q: &str, vars: Value) -> Result<Value, String> {
    let r = util::HTTP.post("https://api.nexusmods.com/v2/graphql").json(&json!({ "query": q, "variables": vars })).send().await.map_err(|_| "No connection to Nexus Mods".to_string())?;
    let v: Value = r.json().await.map_err(|_| "Nexus Mods gave no answer".to_string())?;
    if v["data"].is_null() { return Err("Nexus Mods gave no answer to this".into()); }
    Ok(v["data"].clone())
}
fn card(src: &str, id: String, name: &str, by: &str, text: &str) -> Value { json!({ "src": src, "id": id, "name": name.chars().take(140).collect::<String>(), "by": by.chars().take(80).collect::<String>(), "text": plain(text, 220) }) }
fn merge(mut a: Value, b: Value) -> Value { if let (Some(x), Some(y)) = (a.as_object_mut(), b.as_object()) { for (k, v) in y { x.insert(k.clone(), v.clone()); } } a }
fn ms(v: &Value) -> i64 { v.as_i64().map(|x| if x < 100_000_000_000 { x * 1000 } else { x }).or_else(|| chrono::DateTime::parse_from_rfc3339(v.as_str()?).ok().map(|d| d.timestamp_millis())).unwrap_or(0) }
const PER: u64 = 20;

/// mods of one game from one site. sort: best, down, new, upd, name
#[tauri::command]
pub async fn mods_browse(src: String, key: String, q: String, sort: String, cat: String, page: u64) -> Result<Value, String> {
    if !slug_ok(&key) { return Err("Not a game".into()); }
    let (q, cat, page) = (q.trim().chars().take(80).collect::<String>(), cat.chars().take(80).collect::<String>(), page.clamp(1, 500));
    match src.as_str() {
        "nexus" => {
            let mut f = json!({ "gameDomainName": [{ "value": key, "op": "EQUALS" }], "adultContent": [{ "value": false, "op": "EQUALS" }] });
            if !q.is_empty() { f["nameStemmed"] = json!([{ "value": q, "op": "MATCHES" }]); }
            if !cat.is_empty() { f["categoryName"] = json!([{ "value": cat, "op": "EQUALS" }]); }
            let (by, dir) = match sort.as_str() { "down" => ("downloads", "DESC"), "new" => ("createdAt", "DESC"), "upd" => ("updatedAt", "DESC"), "name" => ("name", "ASC"), _ if !q.is_empty() => ("relevance", "DESC"), _ => ("endorsements", "DESC") };
            let d = graph("query($f: ModsFilter, $s: [ModsSort!], $c: Int, $o: Int) { mods(filter: $f, sort: $s, count: $c, offset: $o) { totalCount nodes { modId name summary downloads endorsements fileSize updatedAt createdAt thumbnailUrl pictureUrl author version modCategory { name } game { id } } } }",
                json!({ "f": f, "s": [{ by: { "direction": dir } }], "c": PER, "o": (page - 1) * PER })).await?;
            let m: Vec<Value> = d["mods"]["nodes"].as_array().into_iter().flatten().map(|x| merge(card("nexus", util::cut(&x["modId"], 12), x["name"].as_str().unwrap_or(""), x["author"].as_str().unwrap_or(""), x["summary"].as_str().unwrap_or("")),
                json!({ "pic": x["thumbnailUrl"].as_str().or(x["pictureUrl"].as_str()), "down": num(&x["downloads"]), "likes": num(&x["endorsements"]), "size": num(&x["fileSize"]) * 1024.0, "at": ms(&x["updatedAt"]), "ver": x["version"], "cat": x["modCategory"]["name"], "gid": x["game"]["id"],
                    "url": format!("https://www.nexusmods.com/{key}/mods/{}", util::cut(&x["modId"], 12)) }))).collect();
            Ok(json!({ "total": d["mods"]["totalCount"], "per": PER, "mods": m }))
        }
        "thunder" => {
            let o = match sort.as_str() { "new" => "newest", "upd" => "last-updated", "best" => "top-rated", _ => "most-downloaded" };
            let mut u = format!("https://thunderstore.io/api/cyberstorm/listing/{key}/?page={page}&ordering={o}&q={}", enc(&q));
            if digits(&cat) { u += &format!("&included_categories={cat}"); }
            let d = util::get_json(&u, 4_000_000).await?;
            let m: Vec<Value> = d["results"].as_array().into_iter().flatten().filter(|x| x["is_deprecated"] != true).map(|x| { let (ns, n) = (x["namespace"].as_str().unwrap_or(""), x["name"].as_str().unwrap_or(""));
                merge(card("thunder", format!("{ns}-{n}"), &n.replace('_', " "), ns, x["description"].as_str().unwrap_or("")), json!({ "pic": x["icon_url"], "down": num(&x["download_count"]), "likes": num(&x["rating_count"]), "size": num(&x["size"]), "at": ms(&x["last_updated"]),
                    "cat": x["categories"][0]["name"], "url": format!("https://thunderstore.io/c/{key}/p/{ns}/{n}/") })) }).collect();
            Ok(json!({ "total": d["count"], "per": PER, "mods": m }))
        }
        "modrinth" => {
            let kind = if ["resourcepack", "shader"].contains(&cat.as_str()) { cat.as_str() } else { "mod" };
            let mut fa = vec![format!("[\"project_type:{kind}\"]")];
            if kind == "mod" && slug_ok(&cat) { fa.push(format!("[\"categories:{cat}\"]")); }
            let ix = match sort.as_str() { "down" => "downloads", "new" => "newest", "upd" => "updated", _ if !q.is_empty() => "relevance", _ => "follows" };
            let d = util::get_json(&format!("https://api.modrinth.com/v2/search?query={}&facets={}&index={ix}&limit={PER}&offset={}", enc(&q), enc(&format!("[{}]", fa.join(","))), (page - 1) * PER), 4_000_000).await?;
            let m: Vec<Value> = d["hits"].as_array().into_iter().flatten().map(|x| merge(card("modrinth", util::cut(&x["project_id"], 20), x["title"].as_str().unwrap_or(""), x["author"].as_str().unwrap_or(""), x["description"].as_str().unwrap_or("")),
                json!({ "pic": x["icon_url"], "down": num(&x["downloads"]), "likes": num(&x["follows"]), "size": 0, "at": ms(&x["date_modified"]), "cat": x["display_categories"][0], "url": format!("https://modrinth.com/{kind}/{}", util::cut(&x["slug"], 100)) }))).collect();
            Ok(json!({ "total": d["total_hits"], "per": PER, "mods": m }))
        }
        "workshop" => {
            if !digits(&key) { return Err("Not a Steam game".into()); }
            let b = match sort.as_str() { "down" => "totaluniquesubscribers", "new" => "mostrecent", "upd" => "lastupdated", _ if !q.is_empty() => "textsearch", _ => "trend" };
            let mut u = format!("https://steamcommunity.com/workshop/browse/?appid={key}&browsesort={b}&section=readytouseitems&actualsort={b}&p={page}&l=english");
            if b == "trend" { u += "&days=365"; }
            if !q.is_empty() { u += &format!("&searchtext={}", enc(&q)); }
            if !cat.is_empty() { u += &format!("&requiredtags%5B%5D={}", enc(&cat)); }
            let html = util::HTTP.get(&u).send().await.map_err(|_| "No connection to Steam".to_string())?.text().await.map_err(|_| "No connection to Steam".to_string())?;
            static ID: Lazy<Regex> = Lazy::new(|| Regex::new(r#"filedetails/\?id=(\d{5,20})|\{\\*"publishedfileid\\*":\\*"(\d{5,20})"#).unwrap());
            static TOT: Lazy<Regex> = Lazy::new(|| Regex::new(r#"total_count\\*":(\d+)"#).unwrap());
            let mut seen = HashSet::new();
            let ids: Vec<String> = ID.captures_iter(&html).filter_map(|c| c.get(1).or(c.get(2)).map(|m| m.as_str().to_string())).filter(|x| seen.insert(x.clone())).take(40).collect();
            let m = workshop(&ids).await?.into_iter().filter(|x| x["app"].as_str() == Some(&key)).collect::<Vec<_>>();
            let total = if m.is_empty() { Some(0) } else { None }.or_else(|| TOT.captures(&html).and_then(|c| c[1].parse::<u64>().ok())).unwrap_or(m.len() as u64);
            Ok(json!({ "total": total, "per": 30, "mods": m }))
        }
        _ => Err("Unknown".into()),
    }
}
/// Steam's own details of workshop items
async fn workshop(ids: &[String]) -> Result<Vec<Value>, String> {
    let mut out = vec![];
    for part in ids.chunks(80) {
        let mut body = format!("itemcount={}", part.len());
        for (i, id) in part.iter().enumerate() { body += &format!("&publishedfileids%5B{i}%5D={id}"); }
        let r = util::HTTP.post("https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/").header("Content-Type", "application/x-www-form-urlencoded").body(body).send().await.map_err(|_| "No connection to Steam".to_string())?;
        let v: Value = r.json().await.map_err(|_| "Steam gave no answer".to_string())?;
        for x in v["response"]["publishedfiledetails"].as_array().into_iter().flatten().filter(|x| x["result"] == 1) {
            let id = util::cut(&x["publishedfileid"], 20);
            let d = x["description"].as_str().unwrap_or("");
            out.push(merge(card("workshop", id.clone(), x["title"].as_str().unwrap_or(""), "", d), json!({ "long": plain(d, 1600), "pic": x["preview_url"], "down": num(&x["lifetime_subscriptions"]), "likes": num(&x["favorited"]), "size": num(&x["file_size"]), "at": ms(&x["time_updated"]),
                "cat": x["tags"][0]["tag"], "tags": x["tags"].as_array().into_iter().flatten().map(|t| t["tag"].clone()).collect::<Vec<_>>(), "app": util::cut(&x["consumer_app_id"], 12), "url": format!("https://steamcommunity.com/sharedfiles/filedetails/?id={id}") })));
        }
    }
    Ok(out)
}
/// the kinds a site sorts its mods in: [id, name]
#[tauri::command]
pub async fn mods_cats(src: String, key: String, gid: u64) -> Value {
    let pairs = |v: &Value, id: &str| json!(v.as_array().into_iter().flatten().map(|x| json!([util::cut(&x[id], 80), util::cut(&x["name"], 80)])).collect::<Vec<_>>());
    match src.as_str() {
        "nexus" => { // the kinds that are really used, from the game's best mods
            let d = graph("query($f: ModsFilter) { mods(filter: $f, sort: [{ endorsements: { direction: DESC } }], count: 80) { nodes { modCategory { name } } } }", json!({ "f": { "gameDomainName": [{ "value": key, "op": "EQUALS" }] } })).await.unwrap_or(Value::Null);
            let _ = gid;
            let mut n: HashMap<String, u32> = HashMap::new();
            for x in d["mods"]["nodes"].as_array().into_iter().flatten() { if let Some(c) = x["modCategory"]["name"].as_str() { *n.entry(c.into()).or_default() += 1; } }
            let mut v: Vec<String> = n.into_keys().collect(); v.sort();
            json!(v.iter().map(|x| json!([x, x])).collect::<Vec<_>>())
        }
        "thunder" if slug_ok(&key) => util::get_json(&format!("https://thunderstore.io/api/cyberstorm/community/{key}/filters/"), 1_000_000).await.map(|v| pairs(&v["package_categories"], "id")).unwrap_or(json!([])),
        "modrinth" => json!([["resourcepack", "Resource packs"], ["shader", "Shaders"], ["adventure", "Adventure"], ["decoration", "Decoration"], ["equipment", "Equipment"], ["food", "Food"], ["library", "Library"], ["magic", "Magic"], ["management", "Management"], ["mobs", "Mobs"], ["optimization", "Optimization"], ["storage", "Storage"], ["technology", "Technology"], ["transportation", "Transportation"], ["utility", "Utility"], ["worldgen", "World generation"]]),
        _ => json!([]),
    }
}
/// more about one mod: the longer text, what it needs, its file
#[tauri::command]
pub async fn mods_info(src: String, key: String, id: String, gid: u64) -> Result<Value, String> {
    match src.as_str() {
        "nexus" if digits(&id) => {
            let d = graph("query($m: ID!, $g: ID!) { mod(modId: $m, gameId: $g) { description modRequirements { nexusRequirements { nodes { modId modName } } } } modFiles(modId: $m, gameId: $g) { name version category sizeInBytes date } }", json!({ "m": id, "g": gid.to_string() })).await?;
            let f = d["modFiles"].as_array().into_iter().flatten().filter(|f| f["category"] == "MAIN").max_by_key(|f| f["date"].as_i64().unwrap_or(0)).cloned().unwrap_or(Value::Null);
            Ok(json!({ "text": plain(d["mod"]["description"].as_str().unwrap_or(""), 1600), "needs": d["mod"]["modRequirements"]["nexusRequirements"]["nodes"].as_array().into_iter().flatten().take(20).map(|n| n["modName"].clone()).collect::<Vec<_>>(), "file": util::cut(&f["name"], 120), "ver": f["version"], "size": num(&f["sizeInBytes"]) }))
        }
        "thunder" => { let p = thunder_pack(&id).await?; Ok(json!({ "text": "", "needs": p["latest"]["dependencies"].as_array().into_iter().flatten().map(|x| x.as_str().unwrap_or("").rsplit_once('-').map(|a| a.0.to_string()).unwrap_or_default()).collect::<Vec<_>>(), "ver": p["latest"]["version_number"] })) }
        "modrinth" if slug_ok(&id) => { let p = util::get_json(&format!("https://api.modrinth.com/v2/project/{id}"), 4_000_000).await?; Ok(json!({ "text": plain(p["body"].as_str().unwrap_or(""), 1600), "needs": [], "ver": "", "works": p["loaders"], "for": p["game_versions"].as_array().and_then(|a| a.last()).cloned() })) }
        "workshop" if digits(&id) => Ok(json!({ "text": workshop(&[id]).await?.first().map(|x| x["long"].clone()).unwrap_or_default(), "needs": [] })),
        _ => { let _ = key; Err("Unknown".into()) }
    }
}
async fn thunder_pack(id: &str) -> Result<Value, String> {
    let (ns, n) = id.split_once('-').filter(|(a, b)| slug_ok(a) && slug_ok(b)).ok_or("Not a mod")?;
    util::get_json(&format!("https://thunderstore.io/api/experimental/package/{ns}/{n}/"), 4_000_000).await
}

/* ---------- the list of what the book installed ---------- */
static LOCK: Lazy<Mutex<()>> = Lazy::new(|| Mutex::new(()));
fn list_file() -> PathBuf { util::data_file("mods.json") }
fn list() -> Vec<Value> { std::fs::read_to_string(list_file()).ok().and_then(|t| serde_json::from_str::<Vec<Value>>(&t).ok()).unwrap_or_default() }
fn store(v: &[Value]) -> Result<(), String> { util::write_atomic(&list_file(), json!(v).to_string().as_bytes()).map_err(|e| e.to_string()) }
fn home(id: &str) -> PathBuf { util::data_dir().join("mods").join(id) }
fn new_id() -> String { static N: AtomicU64 = AtomicU64::new(0); format!("m{:x}{:x}", util::now_ms(), N.fetch_add(1, Ordering::Relaxed)) }
fn gkey(g: &Game) -> String { format!("{}:{}", g.plat, g.id) }
fn state(v: Value) { util::emit("mods:state", v); }

/* ---------- where a game reads its mods ---------- */
fn folder_file() -> PathBuf { util::data_file("mods-folders.json") }
fn chosen(g: &Game) -> Option<PathBuf> { std::fs::read_to_string(folder_file()).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v[gkey(g)].as_str().map(PathBuf::from)).filter(|p| p.is_dir()) }
#[derive(Clone, Debug, PartialEq)]
pub enum Way {
    /// Bethesda: everything goes in Data, plug-ins are switched on in plugins.txt
    Data(PathBuf),
    /// each mod keeps a folder of its own in here
    Folders(PathBuf),
    /// only files of these kinds, without their folders
    Flat(PathBuf, &'static [&'static str]),
    /// Unity with BepInEx
    Bep(PathBuf),
    Minecraft(PathBuf),
}
impl Way { fn dir(&self) -> &Path { match self { Way::Data(p) | Way::Folders(p) | Way::Flat(p, _) | Way::Bep(p) | Way::Minecraft(p) => p } } }
fn find_paks(dir: &Path) -> Option<PathBuf> {
    std::fs::read_dir(dir).ok()?.flatten().filter(|e| !e.file_name().eq_ignore_ascii_case("Engine")).map(|e| e.path().join(r"Content\Paks")).find(|p| p.is_dir())
}
pub fn way(g: &Game) -> Option<Way> {
    let d = &g.dir;
    if g.plat == "mc" { return Some(Way::Minecraft(d.clone())); }
    if let Some(p) = chosen(g) { return Some(Way::Folders(p)); }
    let data = d.join("Data");
    if data.is_dir() && std::fs::read_dir(&data).ok()?.flatten().any(|e| ext(&e.path()) == "esm") { return Some(Way::Data(data)); }
    if same_game(&g.name, "Baldur's Gate 3") { return dirs::data_local_dir().map(|l| Way::Flat(l.join(r"Larian Studios\Baldur's Gate 3\Mods"), &["pak"])); }
    if d.join(r"archive\pc\content").is_dir() { return Some(Way::Flat(d.join(r"archive\pc\mod"), &["archive", "xl"])); }        // Cyberpunk 2077
    if d.join(r"bin\x64\witcher3.exe").is_file() { return Some(Way::Folders(d.join("Mods"))); }
    if g.id.starts_with("wow_classic") {                                        // World of Warcraft Classic next to the normal one
        let c = d.join(if g.id.contains("era") { "_classic_era_" } else { "_classic_" });
        return c.is_dir().then(|| Way::Folders(c.join(r"Interface\AddOns")));
    }
    if d.join("_retail_").is_dir() { return Some(Way::Folders(d.join(r"_retail_\Interface\AddOns"))); }                         // World of Warcraft
    if d.join("WowClassic.exe").is_file() || d.join("Wow.exe").is_file() { return Some(Way::Folders(d.join(r"Interface\AddOns"))); }
    if same_game(&g.name, "The Sims 4") { return dirs::document_dir().map(|x| Way::Folders(x.join(r"Electronic Arts\The Sims 4\Mods"))); }
    if d.join("Stardew Valley.exe").is_file() || d.join("StardewModdingAPI.exe").is_file() { return Some(Way::Folders(d.join("Mods"))); }
    if d.join("BepInEx").is_dir() { return Some(Way::Bep(d.clone())); }
    if let Some(p) = find_paks(d) { return Some(Way::Flat(p.join("~mods"), &["pak", "ucas", "utoc", "sig"])); }
    if let Some(m) = ["Mods", "mods", "Addons"].iter().map(|m| d.join(m)).find(|m| m.is_dir()) { return Some(Way::Folders(m)); }
    if std::fs::read_dir(d).ok()?.flatten().any(|e| e.file_name().to_string_lossy().ends_with("_Data") && e.path().join("Managed").is_dir() || e.file_name() == "GameAssembly.dll") { return Some(Way::Bep(d.clone())); }
    None
}

/* ---------- where each file of a mod goes ---------- */
/// every file in a folder, as paths from it. A link (it could point anywhere) is refused
fn files_of(root: &Path) -> Result<Vec<PathBuf>, String> {
    fn walk(root: &Path, d: &Path, out: &mut Vec<PathBuf>) -> Result<(), String> {
        for e in std::fs::read_dir(d).map_err(|e| e.to_string())?.flatten() {
            let t = e.file_type().map_err(|e| e.to_string())?;
            if t.is_symlink() { return Err("This file holds a link to another place, so the book doesn’t install it".into()); }
            if t.is_dir() { walk(root, &e.path(), out)?; } else { out.push(e.path().strip_prefix(root).map_err(|e| e.to_string())?.to_path_buf()); }
            if out.len() > 60_000 { return Err("Too many files for one mod".into()); }
        }
        Ok(())
    }
    let mut v = vec![];
    walk(root, root, &mut v)?;
    v.sort();
    Ok(v)
}
fn safe(p: &Path) -> bool { p.components().all(|c| matches!(c, Component::Normal(_))) }
fn first(p: &Path) -> String { p.components().next().map(|c| c.as_os_str().to_string_lossy().to_lowercase()).unwrap_or_default() }
fn readme(p: &Path) -> bool { p.components().count() == 1 && ["txt", "md", "url", "pdf", "png", "jpg", "jpeg"].contains(&ext(p).as_str()) }
fn clean(n: &str) -> String { let x: String = n.chars().map(|c| if c.is_alphanumeric() || " -_.()[]+'".contains(c) { c } else { ' ' }).collect(); let x = x.trim().trim_end_matches('.').trim().chars().take(70).collect::<String>(); if x.is_empty() { "Mod".into() } else { x } }

/// (file in the mod, where it goes) for every file. `tops`: the folders in the game's own folder, lower case
pub fn plan(way: &Way, gdir: &Path, tops: &HashSet<String>, files: &[PathBuf], name: &str, src: &str) -> Result<Vec<(PathBuf, PathBuf)>, String> {
    let files: Vec<PathBuf> = files.iter().filter(|f| safe(f)).cloned().collect();
    if files.iter().any(|f| f.to_string_lossy().to_lowercase().replace('/', "\\").ends_with("fomod\\moduleconfig.xml")) {
        return Err("This mod asks you to choose parts while it installs. Use Vortex (the mod manager of Nexus Mods) for this one; the book shows it under Installed mods after".into());
    }
    let real: Vec<&PathBuf> = files.iter().filter(|f| !readme(f)).collect();
    if real.is_empty() { return Err("There is nothing to install in this file".into()); }
    let name = clean(name);
    // one folder around everything?
    let wrap = { let a = first(real[0]); (real.iter().all(|f| f.components().count() > 1 && first(f) == a)).then(|| real[0].components().next().unwrap().as_os_str().to_os_string()) };
    let inner = |f: &Path| f.strip_prefix(Path::new(wrap.as_ref().unwrap())).map(Path::to_path_buf).unwrap_or_default();
    const ROOTS: &[&str] = &["bepinex", "melonloader", "red4ext", "r6", "_retail_"];
    let is_root = |x: &str| ROOTS.contains(&x) || tops.contains(x);
    let root = |v: Vec<(PathBuf, PathBuf)>| Ok(v.into_iter().map(|(a, b)| (a, gdir.join(b))).collect::<Vec<_>>());

    match way {
        Way::Minecraft(d) => return Ok(real.iter().map(|f| { let sub = match ext(f).as_str() { "jar" => "mods", "zip" if src == "shader" => "shaderpacks", "zip" => "resourcepacks", _ => "mods" }; ((*f).clone(), d.join(sub).join(f.file_name().unwrap())) }).collect()),
        Way::Bep(d) => {
            // the loader itself comes in a folder named BepInExPack…
            if let Some(w) = files.iter().find(|f| low(f) == "winhttp.dll").and_then(|f| f.parent()).map(Path::to_path_buf) { return root(files.iter().filter_map(|f| f.strip_prefix(&w).ok().map(|r| (f.clone(), r.to_path_buf()))).collect()); }
            let wrapped = wrap.is_some() && src != "thunder" && { let x = real.iter().map(|f| first(&inner(f))).collect::<HashSet<_>>(); x.contains("bepinex") || x.contains("plugins") };
            let b = d.join("BepInEx");
            return Ok(real.iter().map(|f| {
                let r = if wrapped { inner(f) } else { (*f).clone() };
                let rest: PathBuf = r.components().skip(1).collect();
                let to = match first(&r).as_str() {
                    "bepinex" => b.join(rest),
                    t @ ("plugins" | "patchers" | "monomod") if r.components().count() > 1 => b.join(t).join(&name).join(rest),
                    t @ ("config" | "core") if r.components().count() > 1 => b.join(t).join(rest),
                    _ => b.join("plugins").join(&name).join(&r),
                };
                ((*f).clone(), to)
            }).collect());
        }
        _ => {}
    }
    // made to be laid over the game's own folder?
    if real.iter().any(|f| f.components().count() > 1 && is_root(&first(f))) { return root(real.iter().map(|f| ((*f).clone(), (*f).clone())).collect()); }
    if wrap.is_some() && !matches!(way, Way::Folders(_)) && real.iter().any(|f| { let i = inner(f); i.components().count() > 1 && is_root(&first(&i)) }) { return root(real.iter().map(|f| ((*f).clone(), inner(f))).collect()); }
    match way {
        Way::Data(d) => {
            const IN: &[&str] = &["meshes", "textures", "scripts", "interface", "sound", "skse", "f4se", "sfse", "nvse", "strings", "music", "materials", "seq", "video", "geometries"];
            let strip = wrap.is_some() && real.iter().any(|f| { let i = inner(f); IN.contains(&first(&i).as_str()) || i.components().count() == 1 && ["esp", "esm", "esl", "bsa", "ba2"].contains(&ext(&i).as_str()) });
            Ok(real.iter().map(|f| ((*f).clone(), d.join(if strip { inner(f) } else { (*f).clone() }))).collect())
        }
        Way::Flat(d, kinds) => {
            let v: Vec<_> = real.iter().filter(|f| kinds.contains(&ext(f).as_str())).map(|f| ((*f).clone(), d.join(f.file_name().unwrap()))).collect();
            if v.is_empty() { Err("The book doesn’t know where these files go in this game. Choose the game’s mods folder under “Mods folder” and try again".into()) } else { Ok(v) }
        }
        Way::Folders(d) => Ok(real.iter().map(|f| ((*f).clone(), if f.components().count() > 1 && (wrap.is_some() || real.iter().all(|x| x.components().count() > 1)) { d.join(f) } else { d.join(&name).join(f) })).collect()),
        _ => unreachable!(),
    }
}

/* ---------- put in, take out ---------- */
fn say(e: &std::io::Error, p: &Path) -> String {
    let n = p.file_name().unwrap_or_default().to_string_lossy().to_string();
    match e.raw_os_error() {
        Some(5) => format!("Windows doesn’t let the book write “{n}” in the game’s folder. Close the game, or start the book as administrator"),
        Some(32) => format!("“{n}” is in use: close the game first"),
        Some(112) | Some(39) => "The drive is full".into(),
        _ => format!("{n}: {e}"),
    }
}
fn mv(a: &Path, b: &Path) -> std::io::Result<()> {
    if let Some(p) = b.parent() { std::fs::create_dir_all(p)?; }
    if std::fs::rename(a, b).is_ok() { return Ok(()); }
    std::fs::copy(a, b)?;
    std::fs::remove_file(a)
}
/// empty folders a mod leaves behind, never higher than the game's own folder
fn tidy(p: &Path, stop: &[PathBuf]) {
    let mut d = p.parent();
    while let Some(x) = d {
        if stop.iter().any(|s| s == x) || x.components().count() < 4 || std::fs::remove_dir(x).is_err() { return; }
        d = x.parent();
    }
}
/// the files go in; what is in the way is kept in `bak`. If one fails, everything goes back
fn put(pairs: &[(PathBuf, PathBuf)], bak: &Path) -> Result<Vec<Value>, String> {
    let mut done: Vec<(PathBuf, PathBuf, bool)> = vec![];
    for (i, (from, to)) in pairs.iter().enumerate() {
        let keep = bak.join(i.to_string());
        let mut had = false;
        let r = (|| { if to.is_file() { mv(to, &keep)?; had = true; } mv(from, to) })();
        if let Err(e) = r {
            if had { let _ = mv(&keep, to); }
            for (j, (f, t, h)) in done.iter().enumerate().rev() { let _ = mv(t, f); if *h { let _ = mv(&bak.join(j.to_string()), t); } }
            return Err(say(&e, to));
        }
        done.push((from.clone(), to.clone(), had));
    }
    Ok(done.iter().map(|(_, t, h)| json!([t.display().to_string(), h])).collect())
}
/// the files come out again (to `off` when the mod is only turned off), the game's own come back
fn take(m: &Value, off: Option<&Path>) -> Result<(), String> {
    let id = m["id"].as_str().unwrap_or("");
    let (bak, stop) = (home(id).join("bak"), vec![PathBuf::from(m["dir"].as_str().unwrap_or("")), PathBuf::from(m["base"].as_str().unwrap_or(""))]);
    let files: Vec<(PathBuf, bool)> = m["files"].as_array().into_iter().flatten().filter_map(|f| Some((PathBuf::from(f[0].as_str()?), f[1] == true))).collect();
    for (i, (p, had)) in files.iter().enumerate() {
        if p.is_file() {
            let r = match off { Some(o) => mv(p, &o.join(i.to_string())), None => std::fs::remove_file(p) };
            if let Err(e) = r { return Err(say(&e, p)); }
        }
        let k = bak.join(i.to_string());
        if *had && k.is_file() { mv(&k, p).map_err(|e| say(&e, p))?; } else { tidy(p, &stop); }
    }
    Ok(())
}
/// Bethesda games only load plug-ins that are named in plugins.txt
fn plugins(g_name: &str, files: &[Value], on: bool) {
    let star = !["skyrim", "fallout new vegas", "fallout 3", "oblivion"].iter().any(|n| same_game(g_name, n));
    let names: Vec<String> = files.iter().filter_map(|f| f[0].as_str()).map(PathBuf::from).filter(|p| ["esp", "esm", "esl"].contains(&ext(p).as_str()) && p.parent().is_some_and(|d| low(d) == "data")).map(|p| p.file_name().unwrap().to_string_lossy().to_string()).collect();
    if names.is_empty() { return; }
    let w = words(g_name).join("").replace("elderscrollsv", "").replace("elderscrollsiv", "");
    for e in dirs::data_local_dir().and_then(|d| std::fs::read_dir(d).ok()).into_iter().flatten().flatten() {
        let n = e.file_name().to_string_lossy().to_string();
        let k = words(&n.replace(" GOG", "").replace(" EPIC", "")).join("");
        let f = e.path().join("plugins.txt");
        if k != w || !(f.is_file() || e.path().is_dir()) { continue; }
        let old = std::fs::read(&f).map(|b| String::from_utf8_lossy(&b).to_string()).unwrap_or_default();
        let mut l: Vec<String> = old.lines().filter(|x| !names.iter().any(|n| x.trim().trim_start_matches('*').eq_ignore_ascii_case(n))).map(String::from).collect();
        if on { l.extend(names.iter().map(|n| if star { format!("*{n}") } else { n.clone() })); }
        let _ = util::write_atomic(&f, (l.join("\r\n") + "\r\n").as_bytes());
    }
}
fn busy(g: &Game) -> bool {
    let p = crate::games::list_procs();
    g.exe.iter().chain(crate::games::best_exe(&g.dir).iter()).any(|e| p.contains_key(&low(e)))
}

async fn unpack(file: &Path, to: &Path) -> Result<(), String> {
    std::fs::create_dir_all(to).map_err(|e| e.to_string())?;
    if !["zip", "7z", "rar", "tar", "gz"].contains(&ext(file).as_str()) { std::fs::copy(file, to.join(file.file_name().unwrap_or_default())).map_err(|e| e.to_string())?; return Ok(()); }
    // Windows' own unpacker: zip, 7z and rar; it refuses paths that leave the folder
    let tar = PathBuf::from(std::env::var("SystemRoot").unwrap_or(r"C:\Windows".into())).join(r"System32\tar.exe");
    let o = util::hidden_cmd(&tar.display().to_string()).arg("-xf").arg(file).arg("-C").arg(to).output().await.map_err(|_| "Windows’ unpacker (tar) isn’t on this PC".to_string())?;
    if !o.status.success() { return Err(format!("This file could not be unpacked{}", if ["7z", "rar"].contains(&ext(file).as_str()) { ": unpack it with 7-Zip and choose the .zip instead" } else { "" })); }
    Ok(())
}
struct Meta { src: String, sid: String, name: String, ver: String, by: String, pic: String, url: String }
impl Meta {
    fn from(src: &str, sid: &str, v: &Value) -> Meta {
        let s = |k: &str, n: usize| util::cut(&v[k], n);
        let web = |x: String| if x.starts_with("https://") { x } else { String::new() };
        Meta { src: src.into(), sid: sid.into(), name: s("name", 140), ver: s("ver", 40), by: s("by", 80), pic: web(s("pic", 400)), url: web(s("url", 400)) }
    }
}
/// unpack a file and put it in the game. Err starting with "RUN:" = it holds an installer of its own
async fn install(g: &Game, file: &Path, m: Meta, kind: &str) -> Result<Value, String> {
    let id = new_id();
    let base = home(&id);
    let r = install_in(g, file, &m, kind, &id).await;
    if r.is_err() { let _ = std::fs::remove_dir_all(&base); } else { let _ = std::fs::remove_dir_all(base.join("new")); }
    r
}
async fn install_in(g: &Game, file: &Path, m: &Meta, kind: &str, id: &str) -> Result<Value, String> {
    let new = home(id).join("new");
    let mc = g.plat == "mc";
    if mc && ext(file) == "zip" { std::fs::create_dir_all(&new).map_err(|e| e.to_string())?; std::fs::copy(file, new.join(file.file_name().unwrap_or_default())).map_err(|e| e.to_string())?; } else { unpack(file, &new).await?; }
    let (g, id, m) = (g.clone(), id.to_string(), Meta { src: m.src.clone(), sid: m.sid.clone(), name: m.name.clone(), ver: m.ver.clone(), by: m.by.clone(), pic: m.pic.clone(), url: m.url.clone() });
    let kind = kind.to_string();
    tauri::async_runtime::spawn_blocking(move || {
        let files = files_of(&new)?;
        let body: Vec<&PathBuf> = files.iter().filter(|f| !readme(f)).collect();
        if !body.is_empty() && body.len() <= 4 && body.iter().all(|f| ["exe", "msi", "bin"].contains(&ext(f).as_str())) { return Err("This mod is an installer of its own. Download it from its page and start it yourself, or press Install: the book asks before it runs it".into()); }
        if busy(&g) { return Err(format!("Close {} first, then press Install again", g.name)); }
        let w = way(&g).ok_or("The book doesn’t know where this game reads its mods. Choose the folder under “Mods folder” first")?;
        let tops: HashSet<String> = if matches!(w, Way::Folders(ref p) if chosen(&g).as_ref() == Some(p)) || mc { HashSet::new() } else { std::fs::read_dir(&g.dir).into_iter().flatten().flatten().filter(|e| e.path().is_dir()).map(|e| e.file_name().to_string_lossy().to_lowercase()).collect() };
        let to = plan(&w, &g.dir, &tops, &files, &m.name, if mc { &kind } else { &m.src })?;
        let _l = LOCK.lock().map_err(|_| "Busy")?;
        let mut all = list();
        // a newer version takes the place of the old one
        let same = |x: &Value| x["game"] == json!(gkey(&g)) && x["src"] == json!(m.src) && x["sid"] == json!(m.sid) && !m.sid.is_empty();
        for old in all.iter().filter(|x| same(x)) { if old["on"] == true { take(old, None)?; plugins(&g.name, old["files"].as_array().unwrap_or(&vec![]), false); } let _ = std::fs::remove_dir_all(home(old["id"].as_str().unwrap_or("-"))); }
        all.retain(|x| !same(x));
        store(&all)?;
        let pairs: Vec<(PathBuf, PathBuf)> = to.into_iter().map(|(a, b)| (new.join(a), b)).collect();
        let size: u64 = pairs.iter().filter_map(|p| p.0.metadata().ok()).map(|x| x.len()).sum();
        let done = put(&pairs, &home(&id).join("bak"))?;
        plugins(&g.name, &done, true);
        let e = json!({ "id": id, "game": gkey(&g), "gname": g.name, "dir": g.dir.display().to_string(), "base": w.dir().display().to_string(), "name": m.name, "ver": m.ver, "by": m.by, "pic": m.pic, "url": m.url, "src": m.src, "sid": m.sid, "at": util::now_ms(), "on": true, "size": size, "files": done });
        all.push(e.clone());
        store(&all)?;
        Ok(e)
    }).await.map_err(|e| e.to_string())?
}

async fn download(url: &str, hosts: &[&str], to: &Path, label: &str) -> Result<(), String> {
    use std::io::Write;
    let ok = |u: &url::Url| u.scheme() == "https" && u.host_str().is_some_and(|h| hosts.iter().any(|x| h == *x || h.ends_with(&format!(".{x}"))));
    if !url::Url::parse(url).is_ok_and(|u| ok(&u)) { return Err("The download isn’t on the site’s own server".into()); }
    let mut r = util::HTTP.get(url).timeout(Duration::from_secs(3600)).send().await.map_err(|_| "The download didn’t start".to_string())?;
    if !r.status().is_success() || !ok(r.url()) { return Err("The site didn’t give the file".into()); }
    let total = r.content_length().unwrap_or(0);
    if total > 6 << 30 { return Err("This file is bigger than 6 GB".into()); }
    if let Some(p) = to.parent() { std::fs::create_dir_all(p).map_err(|e| e.to_string())?; }
    let mut f = std::fs::File::create(to).map_err(|e| e.to_string())?;
    let (mut n, mut told) = (0u64, std::time::Instant::now());
    while let Some(c) = r.chunk().await.map_err(|_| "The download stopped".to_string())? {
        n += c.len() as u64;
        if n > 6 << 30 { return Err("This file is bigger than 6 GB".into()); }
        f.write_all(&c).map_err(|e| say(&e, to))?;
        if told.elapsed().as_millis() > 250 { told = std::time::Instant::now(); state(json!({ "step": "down", "name": label, "pct": if total > 0 { n * 100 / total } else { 0 }, "got": n })); }
    }
    Ok(())
}
struct Temp(PathBuf);
impl Temp { fn new() -> Temp { Temp(util::data_dir().join("mods").join(format!("get-{}", new_id()))) } }
impl Drop for Temp { fn drop(&mut self) { let _ = std::fs::remove_dir_all(&self.0); } }

/// the newest Minecraft version on this PC that has a mod loader: (game version, loader)
pub fn mc_loader(names: &[String]) -> Option<(String, &'static str)> {
    static V: Lazy<Regex> = Lazy::new(|| Regex::new(r"^\d+\.\d+(\.\d+)?$").unwrap());
    names.iter().filter_map(|n| {
        let l = n.to_lowercase();
        if l.starts_with("fabric-loader-") || l.starts_with("quilt-loader-") { let v = n.rsplit('-').next()?.to_string(); return V.is_match(&v).then_some((v, if l.starts_with('f') { "fabric" } else { "quilt" })); }
        if let Some(x) = l.strip_prefix("neoforge-") { // neoforge-21.1.77 is for Minecraft 1.21.1, neoforge-26.4.… for 26.4
            let mut p = x.split(['.', '-']); let (a, b) = (p.next()?, p.next()?);
            let v = if a.parse::<u32>().ok()? >= 25 { format!("{a}.{b}") } else if b == "0" { format!("1.{a}") } else { format!("1.{a}.{b}") };
            return Some((v, "neoforge"));
        }
        let (v, rest) = n.split_once('-')?;
        (V.is_match(v) && rest.to_lowercase().starts_with("forge")).then(|| (v.to_string(), "forge"))
    }).max_by(|a, b| util::cmp_ver(&(a.0.clone() + if a.0.matches('.').count() < 2 { ".0" } else { "" }), &(b.0.clone() + if b.0.matches('.').count() < 2 { ".0" } else { "" })).cmp(&0))
}

/// install a mod straight from its site (Thunderstore and Modrinth), with the mods it needs
#[tauri::command]
pub async fn mods_install(plat: String, id: String, src: String, sid: String, info: Value) -> Result<Value, String> {
    let _g = util::single("mods")?;
    let g = game(&plat, &id).await?;
    let tmp = Temp::new();
    let key = gkey(&g);
    let has = |s: &str| list().iter().any(|x| x["game"] == json!(key) && x["sid"] == json!(s) && x["on"] == true);
    let mut names = vec![];
    match src.as_str() {
        "thunder" => {
            let (mut todo, mut seen, mut order) = (vec![sid.clone()], HashSet::new(), vec![]);
            while let Some(x) = todo.pop() {
                if !seen.insert(x.clone()) || (x != sid && has(&x)) { continue; }
                if seen.len() > 60 { return Err("This mod needs too many others".into()); }
                state(json!({ "step": "look", "name": x }));
                let p = thunder_pack(&x).await?;
                for d in p["latest"]["dependencies"].as_array().into_iter().flatten().filter_map(|d| d.as_str()) { if let Some((a, _)) = d.rsplit_once('-') { todo.push(a.to_string()); } }
                order.push((x, p));
            }
            // what it needs goes in first (the loader is at the end of the chain)
            for (x, p) in order.iter().rev() {
                let l = &p["latest"];
                let name = x.split_once('-').map(|a| a.1.replace('_', " ")).unwrap_or_default();
                let f = tmp.0.join(format!("{}.zip", clean(x)));
                download(l["download_url"].as_str().unwrap_or(""), &["thunderstore.io"], &f, &name).await?;
                state(json!({ "step": "put", "name": name }));
                let mut m = Meta::from("thunder", x, &json!({ "name": x, "ver": l["version_number"], "by": p["namespace"], "pic": l["icon"], "url": p["package_url"] }));
                if *x == sid { if let Some(u) = info["url"].as_str().filter(|u| u.starts_with("https://thunderstore.io/")) { m.url = u.into(); } }
                install(&g, &f, m, "").await?;
                names.push(name);
            }
        }
        "modrinth" => {
            let d = mc_dir().ok_or("Minecraft: Java Edition isn’t on this PC")?;
            let have: Vec<String> = std::fs::read_dir(d.join("versions")).into_iter().flatten().flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect();
            let (mut todo, mut seen) = (vec![sid.clone()], HashSet::new());
            while let Some(x) = todo.pop() {
                if !slug_ok(&x) || !seen.insert(x.clone()) || (x != sid && has(&x)) { continue; }
                state(json!({ "step": "look", "name": info["name"] }));
                let p = util::get_json(&format!("https://api.modrinth.com/v2/project/{x}"), 4_000_000).await?;
                let kind = p["project_type"].as_str().unwrap_or("mod").to_string();
                let mut u = format!("https://api.modrinth.com/v2/project/{x}/version");
                if kind == "mod" {
                    let (v, l) = mc_loader(&have).ok_or("Minecraft needs a mod loader first: install Fabric (fabricmc.net) or NeoForge (neoforged.net), start the game once, then press Install again")?;
                    u += &format!("?loaders={}&game_versions={}", enc(&format!("[\"{l}\"]")), enc(&format!("[\"{v}\"]")));
                    let vs = util::get_json(&u, 8_000_000).await?;
                    if vs.as_array().is_none_or(|a| a.is_empty()) { return Err(format!("{} has no version for Minecraft {v} with {l}, the one on this PC", util::cut(&p["title"], 80))); }
                    for q in vs[0]["dependencies"].as_array().into_iter().flatten().filter(|q| q["dependency_type"] == "required") { if let Some(y) = q["project_id"].as_str() { todo.push(y.into()); } }
                }
                let vs = util::get_json(&u, 16_000_000).await?;
                let v = &vs[0];
                let f = v["files"].as_array().into_iter().flatten().find(|f| f["primary"] == true).or(v["files"].get(0)).ok_or("This one has no file")?;
                let n = Path::new(f["filename"].as_str().unwrap_or("")).file_name().map(|n| n.to_string_lossy().to_string()).filter(|n| n.ends_with(".jar") || n.ends_with(".zip")).ok_or("This one has no file")?;
                let name = util::cut(&p["title"], 100);
                let to = tmp.0.join(&n);
                download(f["url"].as_str().unwrap_or(""), &["modrinth.com"], &to, &name).await?;
                state(json!({ "step": "put", "name": name }));
                install(&g, &to, Meta::from("modrinth", &x, &json!({ "name": name, "ver": v["version_number"], "pic": p["icon_url"], "by": if x == sid { info["by"].clone() } else { json!("") }, "url": format!("https://modrinth.com/{kind}/{}", util::cut(&p["slug"], 100)) })), &kind).await?;
                names.push(name);
            }
        }
        _ => return Err("This site gives its files only to a person: the book opens its page".into()),
    }
    state(json!({ "step": "done", "name": info["name"] }));
    Ok(json!({ "names": names, "note": note(&g) }))
}
fn note(g: &Game) -> &'static str {
    match way(g) {
        Some(Way::Bep(_)) => "Start the game once so the mod loader can set itself up.",
        Some(Way::Data(_)) => "Plug-ins are switched on for you. A mod that needs a script extender (SKSE, F4SE …) needs that one too.",
        Some(Way::Flat(p, _)) if p.to_string_lossy().contains("Larian") => "Switch it on in the game: main menu › Mod Manager.",
        Some(Way::Minecraft(_)) => "Start Minecraft with the Fabric, Forge or NeoForge version.",
        Some(Way::Folders(p)) if p.to_string_lossy().contains("Sims 4") => "In the game: Options › Other › enable custom content and mods.",
        _ => "",
    }
}

/* ---------- from a site that only gives files to a person: open the page, wait for the download ---------- */
struct Wait { n: u64, g: Game, src: String, sid: String, info: Value, found: Option<PathBuf> }
static WAIT: Lazy<Mutex<Option<Wait>>> = Lazy::new(|| Mutex::new(None));
static WN: AtomicU64 = AtomicU64::new(1);
const KINDS: &[&str] = &["zip", "7z", "rar", "jar", "pak", "package", "ts4script", "exe", "msi", "archive"];
fn downloads() -> Vec<PathBuf> { dirs::download_dir().into_iter().collect() }

#[tauri::command]
pub async fn mods_fetch(app: AppHandle, plat: String, id: String, src: String, key: String, sid: String, info: Value) -> Result<(), String> {
    let g = game(&plat, &id).await?;
    if !slug_ok(&key) || (src == "nexus" && !digits(&sid)) { return Err("Not a mod".into()); }
    let url = match src.as_str() {
        "nexus" => format!("https://www.nexusmods.com/{key}/mods/{sid}?tab=files"),
        "curse" => format!("https://www.curseforge.com/{key}/search?search={}", enc(&util::cut(&info["q"], 80))),
        _ => return Err("Unknown".into()),
    };
    let n = WN.fetch_add(1, Ordering::Relaxed);
    *WAIT.lock().map_err(|_| "Busy")? = Some(Wait { n, g, src, sid, info, found: None });
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())?;
    let since = SystemTime::now();
    std::thread::spawn(move || watch(n, since));
    Ok(())
}
#[tauri::command]
pub fn mods_fetch_stop() { if let Ok(mut w) = WAIT.lock() { *w = None; } }
/// Nexus names its files "<name>-<mod number>-<version>-<time>.zip"
pub fn is_nexus_file(name: &str, sid: &str) -> bool { name.contains(&format!("-{sid}-")) || name.contains(&format!(" {sid} ")) }
fn watch(n: u64, since: SystemTime) {
    let mut sizes: HashMap<PathBuf, u64> = HashMap::new();
    let mut told: HashSet<PathBuf> = HashSet::new();
    for _ in 0..1800 {
        std::thread::sleep(Duration::from_secs(1));
        let Some((src, sid)) = WAIT.lock().ok().and_then(|w| w.as_ref().filter(|w| w.n == n).map(|w| (w.src.clone(), w.sid.clone()))) else { return };
        for d in downloads() {
            for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
                let p = e.path();
                let Ok(m) = e.metadata() else { continue };
                if !m.is_file() || m.len() == 0 || told.contains(&p) || !KINDS.contains(&ext(&p).as_str()) { continue; }
                if !m.created().is_ok_and(|t| t >= since) && !m.modified().is_ok_and(|t| t >= since) { continue; }
                // finished when it stops growing and nobody writes to it
                if sizes.insert(p.clone(), m.len()) != Some(m.len()) || std::fs::OpenOptions::new().read(true).write(true).open(&p).is_err() { continue; }
                let name = e.file_name().to_string_lossy().to_string();
                told.insert(p.clone());
                let sure = src == "nexus" && is_nexus_file(&name, &sid) && !["exe", "msi"].contains(&ext(&p).as_str());
                if let Ok(mut w) = WAIT.lock() { if let Some(w) = w.as_mut().filter(|w| w.n == n) { w.found = Some(p.clone()); } else { return; } }
                if sure { tauri::async_runtime::spawn(async { let r = take_found().await; state(match r { Ok(v) => json!({ "step": "done", "name": v["name"], "note": v["note"] }), Err(e) => json!({ "step": "error", "text": e }) }); }); return; }
                let run = ["exe", "msi"].contains(&ext(&p).as_str());
                state(json!({ "step": "ask", "file": name, "run": run }));
            }
        }
    }
    if let Ok(mut w) = WAIT.lock() { if w.as_ref().is_some_and(|w| w.n == n) { *w = None; state(json!({ "step": "error", "text": "No download came in half an hour, so the book stopped waiting" })); } }
}
async fn take_found() -> Result<Value, String> {
    let w = WAIT.lock().map_err(|_| "Busy")?.take().ok_or("The book isn’t waiting for a file")?;
    let f = w.found.ok_or("No file yet")?;
    let name = f.file_stem().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
    if ["exe", "msi"].contains(&ext(&f).as_str()) { // its own installer: Windows checks it and asks, the way it does when you open it yourself
        if ext(&f) == "msi" { util::shell_open("msiexec.exe", &format!("/i \"{}\"", f.display()))?; } else { util::shell_open(&f.display().to_string(), "")?; }
        return Ok(json!({ "name": name, "note": "The mod’s own installer has opened: follow its steps." }));
    }
    let _g = util::single("mods")?;
    state(json!({ "step": "put", "name": w.info["name"] }));
    let mut m = Meta::from(&w.src, &w.sid, &w.info);
    if m.name.is_empty() || w.src == "curse" { m.name = name; }
    let e = install(&w.g, &f, m, "").await?;
    Ok(json!({ "name": e["name"], "note": note(&w.g) }))
}
/// yes, the file that came in is the mod: install it (or start its installer)
#[tauri::command]
pub async fn mods_take() -> Result<Value, String> { take_found().await }
/// a mod file you already have
#[tauri::command]
pub async fn mods_from_file(app: AppHandle, plat: String, id: String) -> Result<Value, String> {
    let g = game(&plat, &id).await?;
    let d = app.dialog().file().set_title("Choose the mod’s file").add_filter("Mods", &["zip", "7z", "rar", "jar", "pak", "archive", "package", "ts4script"]);
    let Some(f) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(Value::Null) };
    let _s = util::single("mods")?;
    let name = f.file_stem().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
    let e = install(&g, &f, Meta::from("file", "", &json!({ "name": name })), "").await?;
    Ok(json!({ "name": e["name"], "note": note(&g) }))
}
/// the page of a mod, or the Workshop item inside Steam (Subscribe is there)
#[tauri::command]
pub fn mods_open(app: AppHandle, url: String, steam: bool) -> Result<(), String> {
    if steam { if !digits(&url) { return Err("Not a Workshop item".into()); } return app.opener().open_url(format!("steam://url/CommunityFilePage/{url}"), None::<&str>).map_err(|_| "Steam isn’t on this PC".into()); }
    let u = url::Url::parse(&url).map_err(|_| "Not a link".to_string())?;
    let h = u.host_str().unwrap_or("").to_string();
    if u.scheme() != "https" || !["nexusmods.com", "thunderstore.io", "modrinth.com", "curseforge.com", "steamcommunity.com", "github.com"].iter().any(|x| h == *x || h.ends_with(&format!(".{x}"))) { return Err("Not a mod site".into()); }
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

/* ---------- what is installed ---------- */
fn vdf_ids(txt: &str) -> Vec<String> {
    static R: Lazy<Regex> = Lazy::new(|| Regex::new(r#""(\d{5,20})"\s*\{"#).unwrap());
    let part = txt.find("WorkshopItemsInstalled").map(|i| &txt[i..]).unwrap_or("");
    let part = part.find("WorkshopItemDetails").map(|i| &part[..i]).unwrap_or(part);
    R.captures_iter(part).map(|c| c[1].to_string()).collect()
}
/// every mod on this PC, by game: the book's own, the Workshop's, Vortex's, and what lies in the mods folder
#[tauri::command]
pub async fn mods_installed() -> Value {
    let (mut games, ids) = tauri::async_runtime::spawn_blocking(|| {
        let mine = list();
        let (mut out, mut ids) = (vec![], vec![]);
        for g in all_games() {
            let k = gkey(&g);
            let own: Vec<Value> = mine.iter().filter(|x| x["game"] == json!(k)).map(|x| { let mut y = x.clone(); y["n"] = json!(x["files"].as_array().map_or(0, |a| a.len())); if let Some(o) = y.as_object_mut() { o.remove("files"); } y }).collect();
            let ws: Vec<String> = if g.plat == "steam" { g.dir.parent().and_then(|c| c.parent()).and_then(|s| std::fs::read_to_string(s.join("workshop").join(format!("appworkshop_{}.acf", g.id))).ok()).map(|t| vdf_ids(&t)).unwrap_or_default() } else { vec![] };
            let w = way(&g);
            let mut vortex: Vec<String> = vec![];
            let mut found = vec![];
            if let Some(w) = &w {
                let d = match w { Way::Bep(d) => d.join(r"BepInEx\plugins"), Way::Minecraft(d) => d.join("mods"), x => x.dir().to_path_buf() };
                for dir in [&g.dir, &d] { for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
                    let n = e.file_name().to_string_lossy().to_lowercase();
                    if !n.starts_with("vortex.deployment") || !n.ends_with(".json") { continue; }
                    let v = std::fs::read_to_string(e.path()).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or(Value::Null);
                    for f in v["files"].as_array().into_iter().flatten() { let s = util::cut(&f["source"], 160); if !s.is_empty() && !vortex.contains(&s) { vortex.push(s); } }
                } }
                let book: HashSet<String> = mine.iter().flat_map(|m| m["files"].as_array().cloned().unwrap_or_default()).filter_map(|f| Path::new(f[0].as_str()?).strip_prefix(&d).ok().map(first)).collect();
                for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
                    let (p, n) = (e.path(), e.file_name().to_string_lossy().to_string());
                    let ok = match w { Way::Data(_) => ext(&p) == "esp" && !n.to_lowercase().starts_with("cc"), Way::Flat(_, k) => p.is_dir() || ext(&p) == k[0], Way::Minecraft(_) => ext(&p) == "jar" || p.extension().is_some_and(|x| x == "disabled"), _ => p.is_dir() || ["dll", "zip", "package", "ts4script"].contains(&ext(&p).as_str()) };
                    if !ok || n.starts_with('.') || book.contains(&n.to_lowercase()) || vortex.contains(&n) || found.len() >= 400 { continue; }
                    found.push(json!({ "name": n, "path": p.display().to_string(), "at": e.metadata().and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|t| t.as_millis() as u64) }));
                }
            }
            ids.extend(ws.iter().cloned());
            out.push(json!({ "plat": g.plat, "id": g.id, "name": g.name, "folder": w.as_ref().map(|w| w.dir().display().to_string()), "chosen": chosen(&g).is_some(), "own": own, "workshop": ws, "vortex": vortex, "found": found, "menu": lookup(OWN_MENU, &g.name) }));
        }
        (out, ids)
    }).await.unwrap_or_default();
    let names: HashMap<String, Value> = workshop(&ids[..ids.len().min(800)]).await.unwrap_or_default().into_iter().filter_map(|x| Some((x["id"].as_str()?.to_string(), x))).collect();
    for g in &mut games {
        let w: Vec<Value> = g["workshop"].as_array().into_iter().flatten().filter_map(|i| i.as_str()).map(|i| names.get(i).map(|x| json!({ "id": i, "name": x["name"], "pic": x["pic"], "size": x["size"], "at": x["at"], "text": x["text"] })).unwrap_or(json!({ "id": i, "name": format!("Workshop item {i}") }))).collect();
        g["workshop"] = json!(w);
    }
    json!(games)
}
#[tauri::command]
pub async fn mods_toggle(id: String, on: bool) -> Result<(), String> {
    let _g = util::single("mods")?;
    tauri::async_runtime::spawn_blocking(move || {
        let _l = LOCK.lock().map_err(|_| "Busy")?;
        let mut all = list();
        let m = all.iter_mut().find(|m| m["id"] == json!(id)).ok_or("This mod isn’t in the list any more")?;
        if m["on"] == json!(on) { return Ok(()); }
        let (off, gname) = (home(&id).join("off"), m["gname"].as_str().unwrap_or("").to_string());
        if on {
            let pairs: Vec<(PathBuf, PathBuf)> = m["files"].as_array().into_iter().flatten().enumerate().filter_map(|(i, f)| Some((off.join(i.to_string()), PathBuf::from(f[0].as_str()?)))).collect();
            if pairs.iter().any(|p| !p.0.is_file()) { return Err("Some of its files are gone: install it again".into()); }
            m["files"] = json!(put(&pairs, &home(&id).join("bak"))?);
        } else { take(m, Some(&off))?; }
        plugins(&gname, m["files"].as_array().unwrap_or(&vec![]), on);
        m["on"] = json!(on);
        store(&all)
    }).await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn mods_remove(id: String) -> Result<(), String> {
    let _g = util::single("mods")?;
    tauri::async_runtime::spawn_blocking(move || {
        let _l = LOCK.lock().map_err(|_| "Busy")?;
        let mut all = list();
        let m = all.iter().find(|m| m["id"] == json!(id)).cloned().ok_or("This mod isn’t in the list any more")?;
        if m["on"] == true { take(&m, None)?; plugins(m["gname"].as_str().unwrap_or(""), m["files"].as_array().unwrap_or(&vec![]), false); }
        all.retain(|x| x["id"] != json!(id));
        store(&all)?;
        if id.starts_with('m') && id.chars().all(|c| c.is_ascii_alphanumeric()) { let _ = std::fs::remove_dir_all(home(&id)); }
        Ok(())
    }).await.map_err(|e| e.to_string())?
}
/// the folder the game reads its mods from: choose it (what = pick), back to the book's own choice (auto), or open it (open)
#[tauri::command]
pub async fn mods_folder(app: AppHandle, plat: String, id: String, what: String) -> Result<String, String> {
    let g = game(&plat, &id).await?;
    if what == "open" {
        let d = way(&g).map(|w| w.dir().to_path_buf()).unwrap_or(g.dir);
        let d = d.ancestors().find(|x| x.is_dir()).ok_or("No folder yet")?;
        app.opener().open_path(d.display().to_string(), None::<&str>).map_err(|e| e.to_string())?;
        return Ok(d.display().to_string());
    }
    let mut v = std::fs::read_to_string(folder_file()).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).filter(|v| v.is_object()).unwrap_or(json!({}));
    if what == "pick" {
        let d = app.dialog().file().set_title(format!("Choose the folder where {} reads its mods", g.name)).set_directory(&g.dir);
        let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_folder()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(String::new()) };
        if p.components().count() < 3 { return Err("Choose a folder inside the game".into()); }
        v[gkey(&g)] = json!(p.display().to_string());
    } else if let Some(o) = v.as_object_mut() { o.remove(&gkey(&g)); }
    util::write_atomic(&folder_file(), v.to_string().as_bytes()).map_err(|e| e.to_string())?;
    Ok(way(&g).map(|w| w.dir().display().to_string()).unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fl(x: &[&str]) -> Vec<PathBuf> { x.iter().map(PathBuf::from).collect() }
    fn tos(way: Way, tops: &[&str], x: &[&str], src: &str) -> Vec<String> {
        plan(&way, Path::new(r"C:\G"), &tops.iter().map(|t| t.to_string()).collect(), &fl(x), "My Mod", src).unwrap().into_iter().map(|p| p.1.display().to_string()).collect()
    }
    #[test]
    fn names() {
        assert!(same_game("The Elder Scrolls V: Skyrim Special Edition", "Skyrim Special Edition"));
        assert!(!same_game("The Elder Scrolls V: Skyrim Special Edition", "Skyrim"));
        assert!(same_game("The Witcher 3: Wild Hunt", "The Witcher 3"));
        assert!(same_game("ELDEN RING", "Elden Ring"));
        assert!(!same_game("Borderlands 3", "Borderlands"));
        assert!(!same_game("Assassin's Creed Odyssey", "Assassin's Creed"));
    }
    #[test]
    fn places() {
        let d = || Way::Data(PathBuf::from(r"C:\G\Data"));
        assert_eq!(tos(d(), &["data"], &["SkyUI.esp", "SkyUI.bsa", "readme.txt"], "nexus"), [r"C:\G\Data\SkyUI.esp", r"C:\G\Data\SkyUI.bsa"]);
        assert_eq!(tos(d(), &["data"], &[r"My\textures\a.dds", r"My\a.esp"], "nexus"), [r"C:\G\Data\textures\a.dds", r"C:\G\Data\a.esp"]);
        assert_eq!(tos(d(), &["data"], &[r"skse64_2\skse64_loader.exe", r"skse64_2\Data\Scripts\x.pex"], "nexus"), [r"C:\G\skse64_loader.exe", r"C:\G\Data\Scripts\x.pex"]);
        let f = || Way::Folders(PathBuf::from(r"C:\G\Mods"));
        assert_eq!(tos(f(), &["mods", "content"], &[r"CJB\manifest.json", r"CJB\a.dll"], "nexus"), [r"C:\G\Mods\CJB\manifest.json", r"C:\G\Mods\CJB\a.dll"]);
        assert_eq!(tos(f(), &["mods"], &["manifest.json", "a.dll"], "nexus"), [r"C:\G\Mods\My Mod\manifest.json", r"C:\G\Mods\My Mod\a.dll"]);
        assert_eq!(tos(Way::Flat(PathBuf::from(r"C:\G\P\~mods"), &["pak"]), &["engine"], &[r"x\y\a.pak", r"x\y\b.txt"], "nexus"), [r"C:\G\P\~mods\a.pak"]);
        let b = || Way::Bep(PathBuf::from(r"C:\G"));
        assert_eq!(tos(b(), &[], &[r"BepInExPack\winhttp.dll", r"BepInExPack\BepInEx\core\a.dll", "icon.png"], "thunder"), [r"C:\G\winhttp.dll", r"C:\G\BepInEx\core\a.dll"]);
        assert_eq!(tos(b(), &[], &["a.dll", r"config\a.cfg"], "thunder"), [r"C:\G\BepInEx\plugins\My Mod\a.dll", r"C:\G\BepInEx\config\a.cfg"]);
        assert_eq!(tos(b(), &[], &[r"BepInEx\plugins\a.dll"], "thunder"), [r"C:\G\BepInEx\plugins\a.dll"]);
        // nothing ever leaves the game's folder
        assert!(plan(&f(), Path::new(r"C:\G"), &HashSet::new(), &fl(&[r"..\..\evil.dll", r"C:\Windows\x.dll"]), "x", "nexus").is_err());
        assert!(plan(&d(), Path::new(r"C:\G"), &HashSet::new(), &fl(&[r"fomod\ModuleConfig.xml", "a.esp"]), "x", "nexus").unwrap_err().contains("Vortex"));
    }
    #[test]
    fn minecraft_and_nexus_names() {
        let v = |x: &[&str]| mc_loader(&x.iter().map(|s| s.to_string()).collect::<Vec<_>>());
        assert_eq!(v(&["1.21.1", "fabric-loader-0.16.5-1.21.1", "1.20.1-forge-47.2.0"]), Some(("1.21.1".into(), "fabric")));
        assert_eq!(v(&["neoforge-21.1.77"]), Some(("1.21.1".into(), "neoforge")));
        assert_eq!(v(&["1.21.1"]), None);
        assert!(is_nexus_file("SkyUI_5_2_SE-12604-5-2SE-1623.7z", "12604"));
        assert!(!is_nexus_file("holiday.zip", "12604"));
    }
    #[test]
    fn in_and_out_again() {
        let t = std::env::temp_dir().join(format!("twb-mod-{}", new_id()));
        let (game, new, bak) = (t.join("game"), t.join("new"), t.join("bak"));
        std::fs::create_dir_all(game.join("Data")).unwrap(); std::fs::create_dir_all(&new).unwrap();
        std::fs::write(game.join(r"Data\a.txt"), "game").unwrap();
        std::fs::write(new.join("a.txt"), "mod").unwrap(); std::fs::write(new.join("b.txt"), "mod").unwrap();
        let done = put(&[(new.join("a.txt"), game.join(r"Data\a.txt")), (new.join("b.txt"), game.join(r"Data\sub\b.txt"))], &bak).unwrap();
        assert_eq!(std::fs::read_to_string(game.join(r"Data\a.txt")).unwrap(), "mod");
        assert_eq!((done[0][1].clone(), done[1][1].clone()), (json!(true), json!(false)));
        // a file that can't go in puts everything back
        std::fs::write(new.join("c.txt"), "x").unwrap();
        assert!(put(&[(new.join("c.txt"), game.join(r"Data\c.txt")), (new.join("missing"), game.join(r"Data\a.txt"))], &t.join("bak2")).is_err());
        assert!(!game.join(r"Data\c.txt").exists());
        assert_eq!(std::fs::read_to_string(game.join(r"Data\a.txt")).unwrap(), "mod");
        let _ = std::fs::remove_dir_all(&t);
    }
    #[test]
    #[ignore] // the mod sites; installs a real mod in a made-up game in the temp folder
    fn real_mods() {
        let on = tauri::async_runtime::block_on::<std::pin::Pin<Box<dyn std::future::Future<Output = Result<Value, String>>>>>;
        for (s, k, q, c) in [("nexus", "skyrimspecialedition", "", ""), ("nexus", "skyrimspecialedition", "sky ui", "User Interface"), ("thunder", "lethal-company", "more", ""), ("modrinth", "minecraft", "", "optimization"), ("workshop", "294100", "", ""), ("workshop", "294100", "harmony", "")] {
            let v = on(Box::pin(mods_browse(s.into(), k.into(), q.into(), "best".into(), c.into(), 1))).unwrap();
            let m = v["mods"].as_array().unwrap();
            println!("{s} {q} {c}: total {} got {} first {} | {} | down {} size {} cat {}", v["total"], m.len(), m[0]["name"], util::cut(&m[0]["text"], 90), m[0]["down"], m[0]["size"], m[0]["cat"]);
            let i = on(Box::pin(mods_info(s.into(), k.into(), m[0]["id"].as_str().unwrap().into(), m[0]["gid"].as_u64().unwrap_or(0)))).unwrap();
            println!("   info: {} needs {} ver {}", util::cut(&i["text"], 100), i["needs"], i["ver"]);
        }
        println!("cats {} {}", tauri::async_runtime::block_on(mods_cats("nexus".into(), "skyrimspecialedition".into(), 1704)), tauri::async_runtime::block_on(mods_cats("thunder".into(), "lethal-company".into(), 0)));
        let g = tauri::async_runtime::block_on(mods_games());
        for x in g.as_array().unwrap() { println!("{} [{}] {}", x["name"], x["plat"], x["src"]); }
        // a whole mod with its loader, in a game that only looks like one
        let t = std::env::temp_dir().join(format!("twb-fake-{}", new_id()));
        std::fs::create_dir_all(t.join(r"Fake_Data\Managed")).unwrap();
        let game = Game { plat: "test".into(), id: new_id(), name: "Fake".into(), dir: t.clone(), exe: None };
        let mut ids = vec![];
        tauri::async_runtime::block_on(async {
            for x in ["BepInEx-BepInExPack", "notnotnotswipez-MoreCompany"] {
                let p = thunder_pack(x).await.unwrap();
                let tmp = Temp::new(); let f = tmp.0.join("a.zip");
                download(p["latest"]["download_url"].as_str().unwrap(), &["thunderstore.io"], &f, x).await.unwrap();
                let e = install(&game, &f, Meta::from("thunder", x, &json!({ "name": x })), "").await.unwrap();
                ids.push(e["id"].as_str().unwrap().to_string());
            }
        });
        for f in files_of(&t).unwrap().iter().take(40) { println!("   {}", f.display()); }
        tauri::async_runtime::block_on(mods_toggle(ids[1].clone(), false)).unwrap();
        assert!(!t.join(r"BepInEx\plugins\notnotnotswipez-MoreCompany").exists());
        tauri::async_runtime::block_on(mods_toggle(ids[1].clone(), true)).unwrap();
        for i in ids { tauri::async_runtime::block_on(mods_remove(i)).unwrap(); }
        println!("left after taking out: {:?}", files_of(&t).unwrap());
        assert!(files_of(&t).unwrap().is_empty());
        let _ = std::fs::remove_dir_all(&t);
    }
}
