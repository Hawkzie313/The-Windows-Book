//! Gaming › Game stats › Player profiles: the stats a game's servers show to everyone, by player name.
//! Battlefield (gametools.network, a fan-run service), Overwatch 2 (OverFast), Dota 2 (OpenDota), World of Warcraft (Raider.IO),
//! Old School RuneScape, Chess.com, Lichess, TETR.IO and Albion Online. Only the player name you typed is sent, to that game's service.
//! Also what Last Epoch and Minecraft keep on this PC. Nothing is guessed: a service that doesn't answer says so.
//! Every answer is a list of "sections", as in gamestats.rs.

use crate::util::{cut, get_json};
use serde_json::{json, Value};
use std::path::Path;

const MB: usize = 1 << 20;
fn enc(x: &str) -> String { x.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect() }
fn num(v: &Value) -> Option<f64> { v.as_f64().or_else(|| v.as_str().and_then(|s| s.parse().ok())) }
/// 12345.6 → "12 346"; small numbers keep two decimals
fn show(v: &Value) -> String {
    let Some(n) = num(v) else { return cut(v, 60) };
    if n.fract().abs() > 1e-9 && n.abs() < 1000.0 { return format!("{n:.2}").trim_end_matches('0').trim_end_matches('.').to_string(); }
    let t = (n.round().abs() as u64).to_string();
    let s = t.as_bytes().rchunks(3).rev().map(|c| std::str::from_utf8(c).unwrap_or("")).collect::<Vec<_>>().join(" ");
    if n < 0.0 { format!("-{s}") } else { s }
}
fn hours(sec: f64) -> String { if sec >= 36000.0 { format!("{:.0} h", sec / 3600.0) } else { format!("{:.1} h", sec / 3600.0) } }
/// [label, field] pairs → tiles, leaving out what isn't there
fn tiles(v: &Value, want: &[(&str, &str)]) -> Vec<Value> {
    want.iter().filter_map(|(l, k)| { let x = v.pointer(k)?; if x.is_null() || x == "" { return None; } Some(json!([l, show(x), ""])) }).collect()
}
fn section(title: &str, tiles: Vec<Value>, lists: Vec<Value>, note: &str) -> Value { json!({ "title": title, "tiles": tiles, "lists": lists, "note": note }) }
fn gone(e: String, who: &str) -> String {
    match e.as_str() {
        "HTTP 404" | "HTTP 400" | "HTTP 422" => format!("{who} knows no player with that name. Check the spelling, and that the profile is public."),
        "HTTP 429" => format!("{who} is asked too often right now — try again in a minute."),
        "No connection" => format!("No answer from {who} — check the internet connection or try again later."),
        x if x.starts_with("HTTP 5") => format!("{who} has trouble right now ({x}). Try again later."),
        _ => format!("{who} gave an answer the book can't read. Try again later."),
    }
}

async fn battlefield(game: &str, name: &str, plat: &str) -> Result<Vec<Value>, String> {
    const W: &str = "gametools.network";
    let plat = match plat { "xbox" => if game == "bf1" || game == "bf4" { "xboxone" } else { "xboxseries" }, "psn" => if game == "bf1" || game == "bf4" { "ps4" } else { "ps5" }, _ => "pc" };
    let base = format!("https://api.gametools.network/{game}/stats/?platform={plat}");
    let mut r = get_json(&format!("{base}&name={}", enc(name)), 12 * MB).await;
    // the newer games often know a player only by number: look the number up first
    if r.is_err() && plat == "pc" {
        if let Ok(p) = get_json(&format!("https://api.gametools.network/bfglobal/player/?name={}", enc(name)), MB).await {
            if let Some(id) = p["personaId"].as_u64() { r = get_json(&format!("{base}&playerid={id}"), 12 * MB).await; }
        }
    }
    let v = r.map_err(|e| gone(e, W))?;
    let mut t = tiles(&v, &[("Rank", "/rank"), ("Kills", "/kills"), ("Deaths", "/deaths"), ("Kills per death", "/killDeath"), ("Without bots", "/infantryKillDeath"), ("Win rate", "/winPercent"), ("Wins", "/wins"), ("Losses", "/loses"),
        ("Kills per minute", "/killsPerMinute"), ("Accuracy", "/accuracy"), ("Headshots", "/headshots"), ("Revives", "/revives"), ("Assists", "/assists"), ("Vehicles destroyed", "/vehiclesDestroyed"), ("Longest headshot (m)", "/longestHeadShot"),
        ("Best streak", "/highestKillStreak"), ("Best class", "/bestClass"), ("Objectives taken", "/objective/captured")]);
    if let Some(s) = v["secondsPlayed"].as_f64().filter(|s| *s > 0.0) { t.insert(0, json!(["Time played", hours(s), ""])); }
    if t.is_empty() { return Err("This player has no stats in this game yet.".into()); }
    let top = |k: &str, nk: &[&str], title: &str| -> Option<Value> {
        let mut a: Vec<(f64, String)> = v[k].as_array()?.iter().filter_map(|x| { let n = nk.iter().find_map(|n| x[*n].as_str().filter(|s| !s.is_empty() && *s != "All"))?; Some((num(&x["kills"])?, cut(&json!(n), 50))) }).filter(|x| x.0 > 0.0).collect();
        a.sort_by(|a, b| b.0.total_cmp(&a.0));
        (!a.is_empty()).then(|| json!({ "title": title, "items": a.into_iter().take(8).map(|(n, l)| json!([l, n])).collect::<Vec<_>>() }))
    };
    let lists = [top("weapons", &["weaponName", "name"], "Kills per weapon"), top("vehicles", &["vehicleName", "name"], "Kills per vehicle"), top("classes", &["className", "name"], "Kills per class"), top("gameModes", &["gamemodeName", "name"], "Kills per game mode")].into_iter().flatten().collect();
    Ok(vec![section(&cut(&v["userName"], 40), t, lists, "From gametools.network, a free service by Battlefield players. New matches can take a few hours to show.")])
}

async fn overwatch(name: &str) -> Result<Vec<Value>, String> {
    const W: &str = "Overwatch 2";
    let id = name.replace('#', "-");
    let base = format!("https://overfast-api.tekrop.fr/players/{}", enc(&id));
    let (su, st) = tokio::join!(async { get_json(&format!("{base}/summary"), MB).await }, async { get_json(&format!("{base}/stats/summary"), MB).await });
    let su = su.map_err(|e| gone(e, W))?;
    if su["privacy"] == "private" { return Err("This Overwatch profile is private. Make it public in the game: Options › Social › Career profile visibility.".into()); }
    let mut rank = vec![];
    for (plat, pn) in [("pc", "PC"), ("console", "console")] { for role in ["tank", "damage", "support", "open"] {
        let r = &su["competitive"][plat][role];
        if let Some(d) = r["division"].as_str() { rank.push(json!([format!("{} rank ({pn})", cut(&json!(role), 10)), format!("{d} {}", show(&r["tier"])), ""])); }
    } }
    let mut out = vec![];
    if let Ok(s) = &st {
        let g = &s["general"];
        let mut t = tiles(g, &[("Games", "/games_played"), ("Won", "/games_won"), ("Win rate %", "/winrate"), ("KDA", "/kda"), ("Eliminations", "/total/eliminations"), ("Damage", "/total/damage"), ("Healing", "/total/healing")]);
        if let Some(x) = num(&g["time_played"]) { t.insert(0, json!(["Time played", hours(x), ""])); }
        let mut h: Vec<(f64, String)> = s["heroes"].as_object().into_iter().flatten().filter_map(|(k, v)| Some((num(&v["time_played"])?, cut(&json!(k.replace('-', " ")), 30)))).collect();
        h.sort_by(|a, b| b.0.total_cmp(&a.0));
        let lists = if h.is_empty() { vec![] } else { vec![json!({ "title": "Most played heroes", "items": h.into_iter().take(8).map(|(n, l)| json!([l, hours(n)])).collect::<Vec<_>>() })] };
        rank.extend(t);
        out.push(section(&cut(&su["username"], 40), rank, lists, "From your public Overwatch career profile."));
    } else if !rank.is_empty() { out.push(section(&cut(&su["username"], 40), rank, vec![], "From your public Overwatch career profile.")); }
    if out.is_empty() { Err("The profile is there, but shows no stats. Make it public in the game: Options › Social › Career profile visibility.".into()) } else { Ok(out) }
}

async fn dota(name: &str) -> Result<Vec<Value>, String> {
    const W: &str = "OpenDota";
    // your own Steam account when nothing is typed; a 64-bit Steam number works too
    let id: u64 = match name.trim() {
        "" => crate::gamestats::steam_me().ok_or("Steam isn't signed in on this PC. Type your Dota friend ID.")?,
        n => n.parse::<u64>().map_err(|_| "Type your Dota friend ID (the number in your Dota profile), or leave it empty to use the Steam account on this PC.".to_string())?,
    };
    let id = if id > 76_561_197_960_265_728 { id - 76_561_197_960_265_728 } else { id };
    let b = format!("https://api.opendota.com/api/players/{id}");
    let (u1, u2, u3, u4) = (b.clone(), format!("{b}/wl"), format!("{b}/totals"), format!("{b}/heroes"));
    let (p, wl, to, he) = tokio::join!(get_json(&u1, MB), get_json(&u2, MB), get_json(&u3, MB), get_json(&u4, MB));
    let p = p.map_err(|e| gone(e, W))?;
    let wl = wl.unwrap_or_default();
    let (w, l) = (num(&wl["win"]).unwrap_or(0.0), num(&wl["lose"]).unwrap_or(0.0));
    if p["profile"].is_null() || w + l < 1.0 { return Err("OpenDota has no matches for this player. In Dota 2 turn on Options › Social › Expose public match data, then play a match.".into()); }
    let tot = |k: &str| to.as_ref().ok().and_then(|a| a.as_array()?.iter().find(|x| x["field"] == k).and_then(|x| num(&x["sum"]))).unwrap_or(0.0);
    let medal = num(&p["rank_tier"]).map(|t| { let n = ["", "Herald", "Guardian", "Crusader", "Archon", "Legend", "Ancient", "Divine", "Immortal"]; format!("{} {}", n.get(t as usize / 10).unwrap_or(&""), if t < 80.0 { (t as u64 % 10).to_string() } else { String::new() }) });
    let mut t = vec![json!(["Matches", show(&json!(w + l)), ""]), json!(["Won", show(&json!(w)), ""]), json!(["Win rate", format!("{:.1} %", w * 100.0 / (w + l)), ""])];
    if let Some(m) = medal { t.insert(0, json!(["Rank", m.trim(), ""])); }
    for (n, k) in [("Kills", "kills"), ("Deaths", "deaths"), ("Assists", "assists"), ("Last hits", "last_hits"), ("Hero damage", "hero_damage")] { let x = tot(k); if x > 0.0 { t.push(json!([n, show(&json!(x)), ""])); } }
    let names = get_json("https://api.opendota.com/api/constants/heroes", 3 * MB).await.unwrap_or_default();
    let heroes: Vec<Value> = he.ok().and_then(|h| h.as_array().cloned()).unwrap_or_default().iter().filter(|h| num(&h["games"]).unwrap_or(0.0) > 0.0).take(8).map(|h| {
        let hid = cut(&h["hero_id"], 5); json!([names[&hid]["localized_name"].as_str().unwrap_or("Hero"), format!("{} games · {} won", show(&h["games"]), show(&h["win"]))]) }).collect();
    Ok(vec![section(&cut(&p["profile"]["personaname"], 40), t, if heroes.is_empty() { vec![] } else { vec![json!({ "title": "Most played heroes", "items": heroes })] }, "From OpenDota.")])
}

async fn wow(name: &str, realm: &str, region: &str) -> Result<Vec<Value>, String> {
    let region = match region { "us" | "eu" | "kr" | "tw" => region, _ => "eu" };
    let slug = realm.trim().to_lowercase().replace('\'', "").replace(' ', "-");
    if slug.is_empty() { return Err("Type the realm too, for example Draenor.".into()); }
    let v = get_json(&format!("https://raider.io/api/v1/characters/profile?region={region}&realm={}&name={}&fields=gear,mythic_plus_scores_by_season:current,raid_progression,mythic_plus_best_runs", enc(&slug), enc(name)), 2 * MB).await.map_err(|e| gone(e, "Raider.IO"))?;
    let mut t = tiles(&v, &[("Class", "/class"), ("Spec", "/active_spec_name"), ("Race", "/race"), ("Item level", "/gear/item_level_equipped"), ("Achievement points", "/achievement_points"), ("Mythic+ score", "/mythic_plus_scores_by_season/0/scores/all")]);
    if t.is_empty() { t.push(json!(["Realm", cut(&v["realm"], 40), ""])); }
    let raids: Vec<Value> = v["raid_progression"].as_object().into_iter().flatten().filter_map(|(k, x)| Some(json!([k.split('-').map(|w| { let mut c = w.chars(); c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default() }).collect::<Vec<_>>().join(" "), x["summary"].as_str()?]))).collect();
    let runs: Vec<Value> = v["mythic_plus_best_runs"].as_array().into_iter().flatten().take(8).map(|r| json!([cut(&r["dungeon"], 50), format!("+{}", show(&r["mythic_level"]))])).collect();
    let mut lists = vec![];
    if !raids.is_empty() { lists.push(json!({ "title": "Raids", "items": raids })); }
    if !runs.is_empty() { lists.push(json!({ "title": "Best Mythic+ runs", "items": runs })); }
    Ok(vec![section(&format!("{} · {}", cut(&v["name"], 30), cut(&v["realm"], 40)), t, lists, "From Raider.IO.")])
}

async fn osrs(name: &str) -> Result<Vec<Value>, String> {
    let v = get_json(&format!("https://secure.runescape.com/m=hiscore_oldschool/index_lite.json?player={}", enc(name)), MB).await.map_err(|e| gone(e, "The RuneScape hiscores"))?;
    let sk = v["skills"].as_array().cloned().unwrap_or_default();
    let o = sk.first().cloned().unwrap_or_default();
    let t = tiles(&o, &[("Total level", "/level"), ("Total XP", "/xp"), ("World rank", "/rank")]);
    let skills: Vec<Value> = sk.iter().skip(1).filter(|s| num(&s["level"]).unwrap_or(0.0) > 1.0).map(|s| json!([cut(&s["name"], 30), format!("{} · {} XP", show(&s["level"]), show(&s["xp"]))])).collect();
    let mut act: Vec<(f64, String)> = v["activities"].as_array().into_iter().flatten().filter_map(|a| Some((num(&a["score"]).filter(|s| *s > 0.0)?, cut(&a["name"], 50)))).collect();
    act.sort_by(|a, b| b.0.total_cmp(&a.0));
    let mut lists = vec![json!({ "title": "Skills", "items": skills })];
    if !act.is_empty() { lists.push(json!({ "title": "Bosses, clues and activities", "items": act.into_iter().take(14).map(|(n, l)| json!([l, n])).collect::<Vec<_>>() })); }
    Ok(vec![section(&cut(&v["name"], 30), t, lists, "From the official Old School hiscores.")])
}

async fn chess(name: &str) -> Result<Vec<Value>, String> {
    let v = get_json(&format!("https://api.chess.com/pub/player/{}/stats", enc(&name.to_lowercase())), MB).await.map_err(|e| gone(e, "Chess.com"))?;
    let mut t = vec![];
    let mut games = vec![];
    for (k, n) in [("chess_bullet", "Bullet"), ("chess_blitz", "Blitz"), ("chess_rapid", "Rapid"), ("chess_daily", "Daily")] {
        let g = &v[k]; if g.is_null() { continue; }
        t.push(json!([n, show(&g["last"]["rating"]), format!("best {}", show(&g["best"]["rating"]))]));
        let r = &g["record"]; games.push(json!([n, format!("{} won · {} lost · {} drawn", show(&r["win"]), show(&r["loss"]), show(&r["draw"]))]));
    }
    t.extend(tiles(&v, &[("Puzzles (best)", "/tactics/highest/rating"), ("Puzzle rush (best)", "/puzzle_rush/best/score")]));
    if t.is_empty() { return Err("This player has no rated games yet.".into()); }
    Ok(vec![section(name, t, vec![json!({ "title": "Games", "items": games })], "From Chess.com.")])
}
async fn lichess(name: &str) -> Result<Vec<Value>, String> {
    let v = get_json(&format!("https://lichess.org/api/user/{}", enc(name)), MB).await.map_err(|e| gone(e, "Lichess"))?;
    let mut t = tiles(&v, &[("Games", "/count/all"), ("Won", "/count/win"), ("Lost", "/count/loss"), ("Drawn", "/count/draw")]);
    if let Some(s) = num(&v["playTime"]["total"]) { t.push(json!(["Time played", hours(s), ""])); }
    let mut p: Vec<(f64, String, String)> = v["perfs"].as_object().into_iter().flatten().filter_map(|(k, x)| { let g = num(&x["games"])?; let r = num(&x["rating"])?; (g > 0.0).then(|| (g, cut(&json!(k), 30), format!("{r:.0} · {} games", show(&json!(g))))) }).collect();
    p.sort_by(|a, b| b.0.total_cmp(&a.0));
    Ok(vec![section(&cut(&v["username"], 30), t, vec![json!({ "title": "Ratings", "items": p.into_iter().take(10).map(|x| json!([x.1, x.2])).collect::<Vec<_>>() })], "From Lichess.")])
}
async fn tetrio(name: &str) -> Result<Vec<Value>, String> {
    let b = format!("https://ch.tetr.io/api/users/{}", enc(&name.to_lowercase()));
    let sb = format!("{b}/summaries");
    let (u, s) = tokio::join!(get_json(&b, MB), get_json(&sb, 4 * MB));
    let u = u.map_err(|e| gone(e, "TETR.IO"))?;
    if u["success"] != true { return Err(gone("HTTP 404".into(), "TETR.IO")); }
    let (d, s) = (&u["data"], s.unwrap_or_default());
    let mut t = tiles(d, &[("XP", "/xp"), ("Online games", "/gamesplayed"), ("Online wins", "/gameswon"), ("Country", "/country")]);
    if let Some(x) = num(&d["gametime"]).filter(|x| *x > 0.0) { t.push(json!(["Time played", hours(x), ""])); }
    if let Some(ms) = num(&s["data"]["40l"]["record"]["results"]["stats"]["finaltime"]) { t.push(json!(["40 lines (best)", format!("{:.3} s", ms / 1000.0), ""])); }
    t.extend(tiles(&s["data"], &[("Blitz (best)", "/blitz/record/results/stats/score"), ("Tetra League rank", "/league/rank"), ("Tetra rating", "/league/tr")]));
    Ok(vec![section(&cut(&d["username"], 30), t, vec![], "From TETRA CHANNEL.")])
}
async fn albion(name: &str, region: &str) -> Result<Vec<Value>, String> {
    let host = match region { "us" => "gameinfo.albiononline.com", "asia" => "gameinfo-sgp.albiononline.com", _ => "gameinfo-ams.albiononline.com" };
    let v = get_json(&format!("https://{host}/api/gameinfo/search?q={}", enc(name)), MB).await.map_err(|e| gone(e, "Albion Online"))?;
    let p = v["players"].as_array().and_then(|a| a.iter().find(|p| p["Name"].as_str().is_some_and(|n| n.eq_ignore_ascii_case(name)))).cloned().ok_or_else(|| gone("HTTP 404".into(), "Albion Online"))?;
    let full = match p["Id"].as_str() { Some(id) => get_json(&format!("https://{host}/api/gameinfo/players/{}", enc(id)), MB).await.unwrap_or_else(|_| p.clone()), None => p.clone() };
    let t = tiles(&full, &[("Guild", "/GuildName"), ("Alliance", "/AllianceName"), ("Kill fame", "/KillFame"), ("Death fame", "/DeathFame"), ("Fame ratio", "/FameRatio"), ("PvE fame", "/LifetimeStatistics/PvE/Total"), ("Gathering fame", "/LifetimeStatistics/Gathering/All/Total"), ("Crafting fame", "/LifetimeStatistics/Crafting/Total")]);
    Ok(vec![section(&cut(&full["Name"], 30), t, vec![], "From Albion Online's own game info service.")])
}

#[tauri::command]
pub async fn prof_get(game: String, name: String, extra: Option<String>, region: Option<String>) -> Result<Value, String> {
    let name: String = name.trim().chars().filter(|c| !c.is_control()).take(60).collect();
    let (extra, region) = (extra.unwrap_or_default().chars().take(60).collect::<String>(), region.unwrap_or_default());
    if name.is_empty() && game != "dota2" { return Err("Type your player name first.".into()); }
    let s = match game.as_str() {
        "bf6" | "bf2042" | "bfv" | "bf1" | "bf4" => battlefield(&game, &name, &region).await?,
        "ow2" => overwatch(&name).await?, "dota2" => dota(&name).await?, "wow" => wow(&name, &extra, &region).await?, "osrs" => osrs(&name).await?,
        "chess" => chess(&name).await?, "lichess" => lichess(&name).await?, "tetrio" => tetrio(&name).await?, "albion" => albion(&name, &region).await?,
        _ => return Err("Unknown game".into()),
    };
    Ok(json!({ "sections": s, "at": crate::util::now_ms() }))
}

/* ---------- pages for the games that share nothing with other programs ---------- */
const PAGES: [(&str, &str); 6] = [("cod", "https://www.callofduty.com/"), ("codtrn", "https://tracker.gg/warzone"), ("fortnite", "https://tracker.gg/fortnite"), ("apex", "https://tracker.gg/apex"), ("valorant", "https://tracker.gg/valorant"), ("lol", "https://www.op.gg/")];
#[tauri::command]
pub fn prof_open(app: tauri::AppHandle, id: String) -> bool {
    let Some((_, u)) = PAGES.iter().find(|p| p.0 == id) else { return false };
    crate::about::open_external_safe(&app, u); true
}

/* ---------- saves on this PC ---------- */
/// Last Epoch: offline characters and stash (…\LocalLow\Eleventh Hour Games\Last Epoch\Saves, JSON after the word EPOCH)
pub fn last_epoch(dir: &Path) -> Vec<Value> {
    let rd = |p: &Path| -> Option<Value> { let t = std::fs::read_to_string(p).ok()?; serde_json::from_str(t.trim_start_matches('\u{feff}').strip_prefix("EPOCH").unwrap_or(&t)).ok() };
    const CL: [(&str, [&str; 4]); 5] = [("Primalist", ["", "Beastmaster", "Shaman", "Druid"]), ("Mage", ["", "Sorcerer", "Spellblade", "Runemaster"]), ("Sentinel", ["", "Void Knight", "Forge Guard", "Paladin"]),
        ("Acolyte", ["", "Necromancer", "Lich", "Warlock"]), ("Rogue", ["", "Bladedancer", "Marksman", "Falconer"])];
    let (mut chars, mut deaths, mut best, mut echoes, mut gold, mut shards) = (vec![], 0.0, 0u64, 0.0, 0.0, 0.0);
    for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        let n = e.file_name().to_string_lossy().to_string();
        if n.contains("CHARACTERSLOT") && !n.ends_with(".bak") && !n.ends_with("_temp") {
            let Some(c) = rd(&e.path()) else { continue };
            let lv = c["level"].as_u64().unwrap_or(0);
            let cl = c["characterClass"].as_u64().and_then(|i| CL.get(i as usize));
            let m = cl.and_then(|x| x.1.get(c["chosenMastery"].as_u64().unwrap_or(0) as usize)).filter(|x| !x.is_empty()).copied();
            let d = num(&c["deaths"]).unwrap_or(0.0); deaths += d; best = best.max(lv);
            echoes += num(&c["monolithEchoesConquered"]).unwrap_or(0.0);
            let extra = format!("Level {lv} {} · {} deaths{}", m.or(cl.map(|x| x.0)).unwrap_or(""), show(&json!(d)), if c["hardcore"] == true { " · hardcore" } else { "" });
            chars.push((lv, json!([cut(&c["characterName"], 30), extra])));
        } else if n.starts_with("STASH_") && !n.ends_with(".bak") && !n.ends_with("_temp") {
            if let Some(s) = rd(&e.path()) { gold += num(&s["gold"]).unwrap_or(0.0); shards += s["savedShards"].as_array().into_iter().flatten().filter_map(|x| num(&x["quantity"])).sum::<f64>(); }
        }
    }
    if chars.is_empty() { return vec![]; }
    chars.sort_by(|a, b| b.0.cmp(&a.0));
    let mut t = vec![json!(["Offline characters", chars.len().to_string(), ""]), json!(["Highest level", best.to_string(), ""]), json!(["Deaths", show(&json!(deaths)), ""])];
    if gold > 0.0 { t.push(json!(["Gold in the stash", show(&json!(gold)), ""])); }
    if shards > 0.0 { t.push(json!(["Crafting shards", show(&json!(shards)), ""])); }
    if echoes > 0.0 { t.push(json!(["Monolith echoes", show(&json!(echoes)), ""])); }
    vec![section("From your Last Epoch saves", t, vec![json!({ "title": "Characters", "items": chars.into_iter().map(|c| c.1).collect::<Vec<_>>() })], "Offline characters only. Online characters live on the game's servers, which don't share them with other programs.")]
}
/// Minecraft (Java): every world's own stats files added together
pub fn minecraft(dir: &Path) -> Vec<Value> {
    let (mut worlds, mut sum) = (0, std::collections::BTreeMap::<String, f64>::new());
    for w in std::fs::read_dir(dir.join("saves")).into_iter().flatten().flatten() {
        let mut any = false;
        for f in std::fs::read_dir(w.path().join("stats")).into_iter().flatten().flatten() {
            let Some(v) = std::fs::read(f.path()).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else { continue };
            any = true;
            for (k, x) in v["stats"]["minecraft:custom"].as_object().into_iter().flatten() { *sum.entry(k.trim_start_matches("minecraft:").into()).or_default() += num(x).unwrap_or(0.0); }
            for x in v["stats"]["minecraft:mined"].as_object().into_iter().flatten() { *sum.entry("mined".into()).or_default() += num(x.1).unwrap_or(0.0); }
        }
        if any { worlds += 1; }
    }
    if worlds == 0 { return vec![]; }
    let g = |k: &str| sum.get(k).copied().unwrap_or(0.0);
    let km: f64 = sum.iter().filter(|(k, _)| k.ends_with("_one_cm")).map(|x| x.1).sum::<f64>() / 100_000.0;
    let mut t = vec![json!(["Worlds", worlds.to_string(), ""]), json!(["Time in worlds", hours(g("play_time").max(g("play_one_minute")) / 20.0), ""])];
    for (n, k) in [("Blocks mined", "mined"), ("Mobs killed", "mob_kills"), ("Deaths", "deaths"), ("Jumps", "jump"), ("Animals bred", "animals_bred"), ("Fish caught", "fish_caught")] { if g(k) > 0.0 { t.push(json!([n, show(&json!(g(k))), ""])); } }
    if km > 0.0 { t.push(json!(["Distance (km)", show(&json!(km.round())), ""])); }
    vec![section("From your Minecraft worlds", t, vec![], "All your own worlds added together. Servers keep their own numbers.")]
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn numbers() { assert_eq!(show(&json!(1234567)), "1 234 567"); assert_eq!(show(&json!(1.590)), "1.59"); assert_eq!(show(&json!("48.57%")), "48.57%"); assert_eq!(enc("a b#1"), "a%20b%231"); }
    /// real services with public example players: cargo test prof_live -- --ignored --nocapture
    #[tokio::test]
    #[ignore]
    async fn prof_live() {
        for (g, n, x, r) in [("bf6", "MajorFoley", "", "pc"), ("bf1", "DANNYonPC", "", "pc"), ("ow2", "TeKrop#2217", "", ""), ("dota2", "70388657", "", ""), ("wow", "Dorki", "Mal'Ganis", "us"), ("osrs", "Lynx Titan", "", ""), ("chess", "hikaru", "", ""), ("lichess", "thibault", "", ""), ("tetrio", "osk", "", ""), ("albion", "Robinhoodrs", "", "eu"), ("chess", "no_such_player_zz91", "", "")] {
            match prof_get(g.into(), n.into(), Some(x.into()), Some(r.into())).await { Ok(v) => println!("{g}: {}", v["sections"].to_string().chars().take(700).collect::<String>()), Err(e) => println!("{g}: ERR {e}") }
        }
        if let Some(h) = dirs::home_dir() { println!("LE {}", json!(last_epoch(&h.join(r"AppData\LocalLow\Eleventh Hour Games\Last Epoch\Saves")))); }
    }
}
