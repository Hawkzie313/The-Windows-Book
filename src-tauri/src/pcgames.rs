//! Gaming › This PC: finding the games the launchers in games.rs don't know about.
//!
//!  1. The other stores, from their own records on this PC: Xbox / Game Pass, Ubisoft Connect, EA app, Rockstar,
//!     Riot, Amazon Games, itch.io. Quick, read every time.
//!  2. A walk through the fixed drives for folders that look like an installed game (engine files, Steam / Epic / GOG
//!     libraries, anti-cheat, sound and movie libraries, Windows' own list of games it has seen running …).
//!     Slow on big disks, so it runs in the background and its result is kept (pc-games.json).
//!
//! A found game with a store emulator or a release group's files in it goes under "Pirated": the label says which
//! file it was, and a game can be moved to another group (or hidden) if it is wrong. Nothing is changed in the
//! games' folders and nothing about them leaves this PC.

use crate::games::{best_exe, dir_name, is_broad_dir, short_hash, PlatGame, Start, NOT_GAME_EXE, SKIP_DIR};
use crate::util;
use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

fn low(p: &Path) -> String { p.display().to_string().replace('/', "\\").trim_end_matches('\\').to_lowercase() }
fn fname(p: &Path) -> String { p.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default() }
/// only the letters and digits, small: to compare names
fn squash(x: &str) -> String { x.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect() }
fn is_exe(n: &str) -> bool { n.len() > 4 && n.to_lowercase().ends_with(".exe") }
/// `p` is `root` or lies somewhere in it
fn inside(p: &str, root: &str) -> bool { p == root || (p.len() > root.len() && p.starts_with(root) && p.as_bytes()[root.len()] == b'\\') }

/* ---------- 1. the other stores ---------- */
fn reg_subkeys(path: &str) -> Vec<(String, winreg::RegKey)> {
    use winreg::{enums::*, RegKey};
    let Ok(k) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey_with_flags(path, KEY_READ) else { return vec![] };
    k.enum_keys().flatten().take(500).filter_map(|n| k.open_subkey_with_flags(&n, KEY_READ).ok().map(|s| (n, s))).collect()
}
fn game(plat: &'static str, id: String, name: String, exe: Option<PathBuf>, dir: PathBuf, start: Option<Start>) -> Option<PlatGame> {
    let start = start.or_else(|| exe.clone().map(|e| Start::Exe(e, vec![])))?;
    Some(PlatGame { plat, id, name: name.chars().take(120).collect(), exe, dir: Some(dir), start })
}

/// the last part of a Store app's family name: the publisher, hashed the way Windows does it
fn publisher_id(publisher: &str) -> String {
    use sha2::Digest;
    let bytes: Vec<u8> = publisher.encode_utf16().flat_map(|c| c.to_le_bytes()).collect();
    let h = sha2::Sha256::digest(&bytes);
    const A: &[u8; 32] = b"0123456789abcdefghjkmnpqrstvwxyz";
    let mut bits = 0u128;
    for b in h.iter().take(8) { bits = bits << 8 | *b as u128; }
    bits <<= 1;                                                    // 64 bits → 13 groups of 5
    (0..13).map(|i| A[(bits >> (60 - i * 5) & 31) as usize] as char).collect()
}
/// folders where the Xbox app keeps its games: every drive's .GamingRoot file names one
fn xbox_roots() -> Vec<PathBuf> {
    drives().into_iter().flat_map(|d| {
        let mut v = vec![d.join("XboxGames")];
        if let Ok(b) = std::fs::read(d.join(".GamingRoot")) {
            let w: Vec<u16> = b.get(8..).unwrap_or(&[]).chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).take_while(|c| *c != 0).collect();
            let n = String::from_utf16_lossy(&w);
            if !n.is_empty() && !n.contains("..") && !n.contains(':') {
                let p = d.join(n.trim_start_matches('\\'));
                if !v.iter().any(|x| low(x) == low(&p)) { v.push(p); }
            }
        }
        v
    }).filter(|p| p.is_dir()).collect()
}
fn xbox_dir(d: &Path) -> Option<PlatGame> {
    let c = if d.join("Content").is_dir() { d.join("Content") } else { d.to_path_buf() };
    let t = std::fs::read_to_string(c.join("MicrosoftGame.config")).ok()?;
    let doc = roxmltree::Document::parse(t.trim_start_matches('\u{feff}')).ok()?;
    let at = |tag: &str, a: &str| doc.descendants().find(|n| n.tag_name().name() == tag).and_then(|n| n.attribute(a)).unwrap_or("").to_string();
    let (id, publisher) = (at("Identity", "Name"), at("Identity", "Publisher"));
    if id.is_empty() || id.len() > 80 || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-') { return None; }
    let shown = at("ShellVisuals", "DefaultDisplayName");
    let name = if shown.is_empty() || shown.starts_with("ms-resource") { dir_name(d) } else { shown };
    let app = Some(at("Executable", "Id")).filter(|x| !x.is_empty() && x.chars().all(|c| c.is_ascii_alphanumeric() || c == '.')).unwrap_or("Game".into());
    let exe = Some(at("Executable", "Name")).filter(|x| is_exe(x)).map(|x| c.join(x)).filter(|p| p.is_file());
    let sys = std::env::var("SystemRoot").unwrap_or(r"C:\Windows".into());
    let start = Start::Exe(PathBuf::from(sys).join("explorer.exe"), vec![format!(r"shell:AppsFolder\{id}_{}!{app}", publisher_id(&publisher))]);
    game("xbox", id, name, exe, d.to_path_buf(), Some(start))
}
fn store_games(apps: &[Value]) -> Vec<PlatGame> {
    // Amazon Games: the game's own uninstall line has its id
    static AMZ: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)Amazon Game Remover\.exe.*-p\s+([A-Za-z0-9.\-]+)").unwrap());
    static RIOT: Lazy<Regex> = Lazy::new(|| Regex::new(r#"(?i)^"?([^"]*RiotClientServices\.exe)"?.*--uninstall-product=([a-z0-9_]+).*--uninstall-patchline=([a-z0-9_]+)"#).unwrap());
    let mut out: Vec<PlatGame> = vec![];
    let s = |a: &Value, k: &str| a[k].as_str().unwrap_or("").to_string();
    for r in xbox_roots() {
        if let Ok(rd) = std::fs::read_dir(&r) { out.extend(rd.flatten().take(300).filter(|e| e.path().is_dir()).filter_map(|e| xbox_dir(&e.path()))); }
    }
    // Ubisoft Connect: its list of installed games; the name is in Windows' own list of apps
    for (id, k) in reg_subkeys(r"SOFTWARE\WOW6432Node\Ubisoft\Launcher\Installs") {
        let d = PathBuf::from(k.get_value::<String, _>("InstallDir").unwrap_or_default().replace('/', "\\"));
        if !id.chars().all(|c| c.is_ascii_digit()) || !d.is_absolute() || !d.is_dir() { continue; }
        let name = apps.iter().find(|a| !s(a, "loc").is_empty() && low(Path::new(&s(a, "loc"))) == low(&d)).map(|a| s(a, "name")).unwrap_or_else(|| dir_name(&d));
        out.extend(game("ubi", id.clone(), name, best_exe(&d), d, Some(Start::Url(format!("uplay://launch/{id}/0")))));
    }
    for (n, k) in reg_subkeys(r"SOFTWARE\WOW6432Node\Rockstar Games").into_iter().chain(reg_subkeys(r"SOFTWARE\Rockstar Games")) {
        let d = PathBuf::from(k.get_value::<String, _>("InstallFolder").unwrap_or_default());
        if n.contains("Launcher") || n.contains("Social Club") || !d.is_absolute() || !d.is_dir() { continue; }
        out.extend(game("rockstar", format!("rs:{}", short_hash(&n)), n, best_exe(&d), d, None));
    }
    for a in apps {
        let (name, publisher, un) = (s(a, "name"), s(a, "pub").to_lowercase(), s(a, "un"));
        let d = PathBuf::from(s(a, "loc"));
        if !d.is_absolute() || !d.is_dir() { continue; }
        let icon = a["icon"].as_str().map(PathBuf::from).filter(|p| is_exe(&fname(p)) && p.is_file() && !NOT_GAME_EXE.is_match(&fname(p)));
        if let Some(c) = AMZ.captures(&un) {
            out.extend(game("amazon", c[1].into(), name, icon.or_else(|| best_exe(&d)), d, Some(Start::Url(format!("amazon-games://play/{}", &c[1])))));
        } else if let Some(c) = RIOT.captures(&un) {
            // started through the Riot client, as its own shortcut does
            let cl = PathBuf::from(&c[1]);
            if cl.is_file() { out.extend(game("riot", c[2].into(), name, icon, d, Some(Start::Exe(cl, vec![format!("--launch-product={}", &c[2]), format!("--launch-patchline={}", &c[3])])))); }
        } else if d.join(r"__Installer\installerdata.xml").is_file() || (publisher.contains("electronic arts") && !name.to_lowercase().starts_with("ea ")) {
            out.extend(game("ea", format!("ea:{}", short_hash(&low(&d))), name, icon.or_else(|| best_exe(&d)), d, None));
        }
    }
    for base in [r"C:\Program Files\EA Games", r"C:\Program Files (x86)\Origin Games"] {
        let Ok(rd) = std::fs::read_dir(base) else { continue };
        for d in rd.flatten().map(|e| e.path()).filter(|d| d.join("__Installer").is_dir()) { out.extend(game("ea", format!("ea:{}", short_hash(&low(&d))), dir_name(&d), best_exe(&d), d, None)); }
    }
    out
}

/* ---------- 2. the drives ---------- */
/// the fixed drives (not discs, sticks or network drives)
pub fn drives() -> Vec<PathBuf> {
    use windows::{core::HSTRING, Win32::Storage::FileSystem::GetDriveTypeW};
    (b'A'..=b'Z').map(|c| format!("{}:\\", c as char)).filter(|d| unsafe { GetDriveTypeW(&HSTRING::from(d.as_str())) } == 3).map(PathBuf::from).filter(|p| p.is_dir()).collect()
}
// folders that never hold installed games
static NO_WALK: Lazy<Regex> = Lazy::new(|| Regex::new(&["(?i)^(", r"\$.*|\..*|windows|windows\.old|winsxs|system volume information|recovery|perflogs|programdata|users|appdata|onedrive.*|node_modules|windowsapps|wpsystem|modifiablewindowsapps|common files",
    r"|windows (nt|defender.*|kits|mail|media player|photo viewer|sidebar|security)|microsoft.*|dotnet|nvidia.*|intel|amd|asus.*|adobe.*|autodesk|python.*|temp|tmp|cache|venv|site-packages|target",
    r"|.*\bback ?up[sz]?\b.*|mods?|saves?|savegames|screenshots?|clips|game ?clips|roms?|emulators?|emulation|isos?|torrents?|servers?|serverz|uplay_download|portal|drivers?|driverz|.*discography.*",
    r"|.*\b(2160p|1080p|720p|x26[45]|h[ .]?26[45]|web-?dl|blu-?ray)\b.*", ")$"].concat()).unwrap());
// programs that use the same files as games do, but are not games
static NOT_A_GAME: Lazy<Regex> = Lazy::new(|| Regex::new(&["(?i)^(", r"unity ?(hub|editor)?|unreal ?(engine|editor)?|ue_?[45][._\d]*|godot.*|rpg ?maker.*|game ?maker.*|blender.*|obs([ -]?studio)?|streamlabs.*|discord|steam|epic games( launcher)?|gog ?galaxy|battle\.?net|origin|ea (app|desktop)",
    r"|ubisoft ?(connect|game launcher)?|uplay|rockstar games launcher|riot client|rsi launcher|amazon games|itch|playnite|launchbox|heroic|legacy games launcher|curse ?forge|overwolf|vortex|nexus mods?.*|mod ?(manager|organizer).*|wemod|cheat ?engine.*|.*trainer|reshade|dlss[ ._].*",
    r"|msi afterburner|rivatuner.*|3d ?mark|pc ?mark.*|futuremark.*|.*benchmark|cinebench.*|furmark.*|heaven|superposition|wallpaper engine|voicemod.*|medal|animaze.*|facerig|vtube studio|soundpad",
    r"|rpcs3.*|pcsx2.*|ppsspp.*|dolphin(-x64)?|dolphin emulator.*|yuzu.*|ryujinx.*|eden emulator.*|citra.*|cemu.*|xenia.*|retroarch.*|duckstation.*|mame.*|dosbox.*|scummvm.*|bluestacks.*|kodi|vlc|stable.?diffusion.*|comfyui.*|lm studio|ollama|krita|gimp.*|photoshop.*|3ds ?max.*|maya.*|davinci.*",
    r"|.*dedicated ?server.*|.*\bserver|steamcmd|steamvr|steamworks.*|steam controller.*|geforce ?now|teamspeak.*|git|launcher|shareplay|battle net \d+|.*patch\d+.*|programz?|logitech.*|corsair.*|razer.*|the windows book", ")$"].concat()).unwrap());
static GAMEY_DIR: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)(^|[ _\-.])(game[sz]?|gamez|spill|steamlibrary|common|steamapps)($|[ _\-.])").unwrap());
static GENERIC: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(game|bin|bin64|bin32|binaries|x64|x86|win64|win32|windows(noeditor|client)?|engine|live|ptu|eptu|release|retail|_retail_|builds?|app|app-.*|content|client|data|main|latest|current|install(ed)?|program|files?|v?\d[\d._]*)$").unwrap());

/// what says that a game came without its store: the file → in words
fn crack_sign(n: &str, dir: bool) -> Option<&'static str> {
    if dir { return match n { "steam_settings" => Some("a Steam emulator"), "_codex" | "codex" => Some("a release group’s files"), "_crack" | "crack" | "cracked" => Some("a crack folder"), _ => None }; }
    static F: Lazy<Vec<(Regex, &'static str)>> = Lazy::new(|| [
        (r"^(steam_emu|steam_interfaces|local_save|coldclientloader|valve|goldberg.*)\.(ini|txt)$", "a Steam emulator"),
        (r"^steam_api(64)?(_o|_org|_orig|_original|\.org|\.orig|\.bak|\.cdx|\.rne|\.rld|_crack)+(\.dll)?$", "a replaced Steam library"),
        (r"^(steamclient_loader.*|steamclient(64)?_extra.*|smartsteamemu.*|sseoverlay.*|sse(ex|loader).*)$", "a Steam emulator"),
        (r"^(codex|cdx|rune|rne|flt|fairlight|tenoke|empress|emp|hlm|hoodlum|plaza|skidrow|reloaded|rld|cpy|3dm(game)?|ali213|darksiders|simplex|prophet|razor1911|doge|tinyiso|chronos|paradox|voices38)(64)?\.(ini|dll|nfo|url|cfg)$", "a release group’s files"),
        (r"^(onlinefix(64)?\.(dll|ini|url)|winmm_onlinefix.*|steamoverlay_fix.*)$", "an online fix"),
        (r"^(uplay_r[12]_loader(64)?|upc_r[12]_loader(64)?|eossdk-win(64|32)-shipping|galaxy(64)?|orbit_api)(_o|\.org|\.orig|\.bak|_orig)(\.dll)?$", "a replaced store library"),
        (r"^(fitgirl.*|dodi.*|elamigos.*|steamrip.*|igg-?games.*|.*steamunlocked.*|gog-games.*|ankergames.*|repack.*)\.(url|txt|nfo|html?|bat|ini|md5|dll)$", "a repack’s files"),
    ].into_iter().map(|(r, w)| (Regex::new(&format!("(?i){r}")).unwrap(), w)).collect());
    F.iter().find(|(r, _)| r.is_match(n)).map(|(_, w)| *w)
}
static SCENE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)[-_. \[(]+(codex|skidrow|reloaded|plaza|cpy|empress|rune|flt|fairlight|tenoke|razor1911|hoodlum|darksiders|simplex|prophet|tinyiso|doge|chronos|insaneramzes|kaos|fitgirl|dodi|elamigos|steamrip(\.com)?|igg-?games|steamunlocked|gog-?games|repack|cracked|xatab|r\.g\.[ .]?mechanics|corepack|online-?fix|voices38)\b.*$").unwrap());
// at the end of a folder's name these can also be plain words ("… Chronos", "… Prophet"): there only the real naming style counts
static SCENE_TAG: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)(-(codex|skidrow|reloaded|plaza|cpy|empress|rune|flt|fairlight|tenoke|razor1911|hoodlum|darksiders|simplex|prophet|tinyiso|doge|chronos|insaneramzes|kaos|voices38)|[\[( _.-](fitgirl|dodi|elamigos|steamrip|igg-?games|steamunlocked|xatab|corepack|online-?fix|repack)\b.*)$").unwrap());
/// "Some.Game.v1.2.3-CODEX" → "Some Game"
fn clean_name(n: &str) -> String {
    static VER: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)[ _.\-(\[]+(v\.?\d[\w.\-]*|build[ .]?\d+|update[ .]?\d[\d.]*|\d+\.\d+(\.\d+)+)\b.*$").unwrap());
    static TAG: Lazy<Regex> = Lazy::new(|| Regex::new(r"\s*\[[^\]]*\]\s*").unwrap());
    let mut a = TAG.replace_all(n, " ").to_string();
    if SCENE_TAG.is_match(&a) { a = SCENE.replace(&a, "").to_string(); }
    let a = VER.replace(&a, "").to_string();
    let a = if a.contains(' ') { a } else { a.replace(['.', '_'], " ") };
    let a = a.split_whitespace().collect::<Vec<_>>().join(" ").trim_matches(['-', '_', ' ', '.']).to_string();
    if a.chars().filter(|c| c.is_alphanumeric()).count() < 2 { n.replace('_', " ").trim().to_string() } else { a }
}

#[derive(Default)]
struct Look { score: i32, crack: Option<String>, plat: Option<&'static str>, dev: bool, exe: bool }
/// how much a folder looks like an installed game (3 or more: it is one)
fn look(root: &Path) -> Look {
    let mut l = Look::default();
    let mut seen = 0usize;
    let mut had: HashSet<&'static str> = HashSet::new();
    let mut todo = std::collections::VecDeque::from([(root.to_path_buf(), 0u8)]);
    while let Some((d, lvl)) = todo.pop_front() {
        let Ok(rd) = std::fs::read_dir(&d) else { continue };
        for e in rd.flatten() {
            seen += 1;
            if seen > 8000 { return l; }
            let Ok(ft) = e.file_type() else { continue };
            let real = e.file_name().to_string_lossy().to_string();
            let n = real.to_lowercase();
            if l.crack.is_none() { if let Some(w) = crack_sign(&n, ft.is_dir()) { l.crack = Some(format!("{w} ({real})")); } }
            let mut hit = |what: &'static str, pts: i32| { if had.insert(what) { l.score += pts; } };
            if ft.is_dir() {
                match n.as_str() {
                    ".egstore" => { l.plat = Some("epic"); hit("store", 4) }
                    ".itch" => { l.plat = Some("itch"); hit("store", 4) }
                    "easyanticheat" | "battleye" => hit("anticheat", 3),
                    "renpy" | "dosbox" => hit("engine", 3),
                    "__installer" => if e.path().join("installerdata.xml").is_file() { l.plat = Some("ea"); hit("store", 4) },
                    "projectsettings" | ".git" | ".vs" => if lvl == 0 { l.dev = true },
                    "paks" => hit("paks", 2),
                    _ => if n.ends_with("_data") && ["globalgamemanagers", "data.unity3d", "mainData"].iter().any(|f| e.path().join(f).is_file()) { hit("engine", 4) }
                }
                if lvl < 4 && !SKIP_DIR.is_match(&n) && !n.starts_with('.') { todo.push_back((e.path(), lvl + 1)); }
                continue;
            }
            if is_exe(&n) {
                if !NOT_GAME_EXE.is_match(&n) { l.exe = true; }
                if n.contains("-shipping.exe") { hit("engine", 3); }
                if matches!(n.as_str(), "unrealeditor.exe" | "ue4editor.exe" | "unity.exe") { l.dev = true; }
                continue;
            }
            match n.as_str() {
                "unityplayer.dll" | "gameassembly.dll" | "love.dll" | "rgss301.dll" | "rgss202e.dll" | "data.win" | "rpg_core.js" | "rmmz_core.js" => hit("engine", 4),
                "microsoftgame.config" => { l.plat = Some("xbox"); hit("store", 4) }
                "steam_api.dll" | "steam_api64.dll" | "steam_appid.txt" => hit("steam", 3),
                "galaxy.dll" | "galaxy64.dll" | "uplay_r1_loader64.dll" | "uplay_r1_loader.dll" | "upc_r2_loader64.dll" => hit("storelib", 3),
                "eossdk-win64-shipping.dll" | "eossdk-win32-shipping.dll" => hit("storelib", 2),
                "gameinfo.txt" | "gameinfo.gi" => hit("engine", 3),
                "bink2w64.dll" | "binkw32.dll" | "binkw64.dll" | "bink2w32.dll" => hit("bink", 2),
                "physx3_x64.dll" | "physxcore.dll" | "physxloader.dll" | "physx3common_x64.dll" | "physx_64.dll" => hit("physx", 1),
                "openvr_api.dll" | "xinput1_3.dll" | "xinput9_1_0.dll" | "d3dx9_43.dll" | "d3dx11_43.dll" | "sdl2.dll" | "discord_game_sdk.dll" => hit("small", 1),
                _ => {
                    if n.starts_with("fmod") && n.ends_with(".dll") { hit("sound", 1) }
                    else if n.starts_with("goggame-") && n.ends_with(".info") { l.plat = Some("gog"); hit("store", 4) }
                    else if n.starts_with("cryrender") { hit("engine", 3) }
                    else if [".forge", ".vpk", ".utoc", ".bsa", ".ba2", ".rpf", ".bsp", ".unr", ".utx", ".p4k", ".wad", ".pk3", ".pk4", ".mpq"].iter().any(|x| n.ends_with(x)) { hit("data", 3) }
                    else if (n.ends_with(".pak") || n.ends_with(".big") || n.ends_with(".pck") || n.ends_with(".assets")) && !n.contains("percent") && !n.starts_with("resources") && lvl < 4 && !["locales"].contains(&fname(&d).to_lowercase().as_str()) { hit("data2", 2) }
                    else if n.ends_with(".uproject") { l.dev = true; }
                }
            }
        }
    }
    l
}

#[derive(Clone)]
struct Found { dir: PathBuf, name: String, exe: PathBuf, why: String, pirated: bool, store: String }
struct Walk { known: Vec<String>, stop: Instant, dirs: AtomicUsize }

fn has_game_exe(p: &Path) -> bool {
    std::fs::read_dir(p).is_ok_and(|rd| rd.flatten().take(400).any(|e| { let n = e.file_name().to_string_lossy().to_string(); is_exe(&n) && !NOT_GAME_EXE.is_match(&n) }))
}
/// a name worth showing: a folder called "Game", "LIVE" or "x64" says nothing, the one above it does
fn shown_name(d: &Path) -> String {
    // "World of Warcraft\\_classic_" is a game of its own
    let edition = fname(d).trim_matches('_').to_lowercase();
    if let (true, Some(p)) = (["classic", "classic_era", "ptr", "beta", "anniversary", "forever"].contains(&edition.as_str()), d.parent().map(fname).filter(|p| !p.is_empty())) {
        let e = edition.replace('_', " ");
        return format!("{} {}{}", clean_name(&p), e[..1].to_uppercase(), &e[1..]);
    }
    let mut nd = d;
    for _ in 0..3 {
        let Some(p) = nd.parent().filter(|p| !fname(p).is_empty()) else { break };
        let (me, up) = (clean_name(&fname(nd)), clean_name(&fname(p)));
        if (GENERIC.is_match(&me) && !GAMEY_DIR.is_match(&fname(p))) || (up.contains(' ') && squash(&me) == squash(&up)) { nd = p; } else { break; }
    }
    clean_name(&fname(nd))
}
/// "DakarDesertRally" → "Dakar Desert Rally"; a folder named with a code gets the name in the game's program
fn nicer(n: String, exe: &Path) -> String {
    if n.contains(' ') { return n; }
    let code = n.len() >= 16 && n.chars().all(|c| c.is_ascii_hexdigit() || c == '-');
    let text = crate::winx::file_text(exe, "ProductName").replace(['™', '®', '©'], "").split_whitespace().collect::<Vec<_>>().join(" ");
    let (a, b) = (squash(&n), squash(&text));
    let real = b.len() > 2 && !["unreal", "unity", "bootstrap", "game"].iter().any(|x| b.contains(x));
    if real && text.len() < 60 && (code || (a.len() > 3 && text.contains(' ') && b.starts_with(&a))) { return text; }
    // Epic's folders can end in a few random letters; the program's own file name often reads better
    let stem = exe.file_stem().map(|x| x.to_string_lossy().trim_end_matches("64").to_string()).unwrap_or_default();
    if stem.contains(' ') && a.starts_with(&squash(&stem)) { return stem; }
    let n = if squash(&stem) == a && stem.chars().filter(|c| c.is_uppercase()).count() > n.chars().filter(|c| c.is_uppercase()).count() && stem.chars().any(|c| c.is_lowercase()) { stem } else { n };
    let c: Vec<char> = n.chars().collect();
    let mut out = String::new();
    for (i, x) in c.iter().enumerate() {
        if i > 0 && ((x.is_uppercase() && (c[i - 1].is_lowercase() || (c[i - 1].is_uppercase() && i > 2 && c.get(i + 1).is_some_and(|y| y.is_lowercase())))) || (x.is_ascii_digit() && c[i - 1].is_lowercase())) && !code { out.push(' '); }
        if i == 0 { out.extend(x.to_uppercase()); } else { out.push(*x); }
    }
    out
}
/// is this folder the root of a game? (a program in it, or one step down where engines put it)
fn check(d: &Path, files: &[String], subs: &[String], boost: i32) -> Option<Found> {
    let own = files.iter().any(|f| is_exe(f) && !NOT_GAME_EXE.is_match(f));
    let engine = subs.iter().any(|x| x.eq_ignore_ascii_case("engine"));
    let below = !own && subs.iter().any(|s| {
        let (l, p) = (s.to_lowercase(), d.join(s));
        (matches!(l.as_str(), "bin" | "bin32" | "bin64" | "binaries" | "x64" | "x86" | "win64" | "system" | "release") && (has_game_exe(&p) || has_game_exe(&p.join("Win64")) || has_game_exe(&p.join("x64"))))
            || (engine && has_game_exe(&p.join("Binaries").join("Win64")))
    });
    let n = fname(d);
    if (!own && !below) || NOT_A_GAME.is_match(&n) { return None; }
    let l = look(d);
    if l.dev || !l.exe { return None; }
    let tag = SCENE_TAG.find(&n).map(|m| m.as_str().trim_matches(['-', '_', ' ', '.', '[', '(', ']', ')']).to_string());
    // a "Crack" folder alone says nothing about what it belongs to
    if l.score < 2 && tag.is_none() { return None; }
    if l.score + boost + if l.crack.is_some() { 3 } else { 0 } + if tag.is_some() { 3 } else { 0 } < 3 { return None; }
    let name = shown_name(d);
    if NOT_A_GAME.is_match(&name) { return None; }
    let exe = best_exe(d)?;
    let name = nicer(name, &exe);
    let stem = exe.file_stem().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
    if NOT_GAME_EXE.is_match(&fname(&exe)) || NOT_A_GAME.is_match(&stem) { return None; }
    let why = l.crack.or(tag.map(|t| format!("the name of its folder ({t})")));
    Some(Found { dir: d.to_path_buf(), name, exe, pirated: why.is_some(), why: why.unwrap_or_default(), store: l.plat.unwrap_or("").into() })
}
fn walk(w: &Walk, d: &Path, lvl: u8, boost: i32, out: &mut Vec<Found>) {
    if Instant::now() > w.stop || w.dirs.fetch_add(1, Ordering::Relaxed) > 150_000 { return; }
    let me = low(d);
    if w.known.iter().any(|k| inside(&me, k)) { return; }          // a launcher already has it
    let Ok(rd) = std::fs::read_dir(d) else { return };
    let (mut files, mut subs) = (vec![], vec![]);
    for e in rd.flatten().take(5000) {
        let Ok(ft) = e.file_type() else { continue };
        let n = e.file_name().to_string_lossy().to_string();
        if ft.is_dir() { subs.push(n); } else if ft.is_file() { files.push(n); }
    }
    let name = fname(d);
    if files.iter().any(|f| f.to_lowercase().ends_with(".uproject")) || subs.iter().any(|s| s.eq_ignore_ascii_case("ProjectSettings")) { return; }
    let holds_known = w.known.iter().any(|k| inside(k, &me));
    let programs = files.iter().any(|f| is_exe(f));
    // "D:\Some Game" is fine, "D:\Games" is a folder of games
    if lvl > 0 && !holds_known && (!is_broad_dir(d) || (lvl == 1 && !GAMEY_DIR.is_match(&name) && !name.to_lowercase().starts_with("program files"))) {
        if let Some(f) = check(d, &files, &subs, boost) { out.push(f); return; }
    }
    let gamey = boost > 0 || GAMEY_DIR.is_match(&name);
    // a folder of programs under Program Files is one app; far down only where games are kept
    if lvl >= 6 || (lvl >= 4 && !gamey) || (me.contains(r"\program files") && lvl >= 2 && programs && !holds_known) { return; }
    for s in subs {
        if NO_WALK.is_match(&s) || SKIP_DIR.is_match(&s) { continue; }
        walk(w, &d.join(&s), lvl + 1, if gamey { 1 } else { 0 }, out);
    }
}

/// downloads of games that were never installed: a disc image or a setup with a crack or a release group's files next to it
fn kits(d: &Path, lvl: u8, stop: Instant, out: &mut Vec<Value>) {
    static TAGGED: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(fg-.*|setup-?\d+.*|data\d*)\.(bin|fitgirl|doi)$").unwrap());
    if Instant::now() > stop || out.len() > 300 { return; }
    let Ok(rd) = std::fs::read_dir(d) else { return };
    let (mut subs, mut big, mut sign, mut parts) = (vec![], None::<PathBuf>, None::<String>, 0);
    for e in rd.flatten().take(3000) {
        let Ok(ft) = e.file_type() else { continue };
        let real = e.file_name().to_string_lossy().to_string();
        let n = real.to_lowercase();
        if sign.is_none() { if let Some(w) = crack_sign(&n, ft.is_dir()) { sign = Some(format!("{w} ({real})")); } }
        if ft.is_dir() { subs.push(e.path()); continue; }
        if TAGGED.is_match(&n) { parts += 1; }
        let image = [".iso", ".bin", ".mdf", ".nrg", ".img"].iter().any(|x| n.ends_with(x)) && e.metadata().is_ok_and(|m| m.len() > 200 << 20);
        if image || n == "setup.exe" { if big.is_none() || image { big = Some(e.path()); } }
    }
    let name = fname(d);
    if sign.is_none() { sign = SCENE_TAG.find(&name).map(|m| format!("the name of its folder ({})", m.as_str().trim_matches(['-', '_', ' ', '.', '[', '(', ']', ')']))); }
    if sign.is_none() && parts > 1 { sign = Some("a repack’s files".into()); }
    if lvl > 0 {
        if let (Some(b), Some(w)) = (&big, &sign) {
            // an installed game has its own program and libraries there too: that one is found by the walk
            let image = !fname(b).eq_ignore_ascii_case("setup.exe");
            if image || look(d).score < 3 {
                let n = clean_name(&name);
                let n = if GENERIC.is_match(&n) || n.len() < 3 { b.file_stem().map(|x| clean_name(&x.to_string_lossy())).unwrap_or(n) } else { n };
                out.push(json!({ "dir": d.display().to_string(), "name": n, "exe": b.display().to_string(), "why": w, "pirated": true, "store": "", "kit": true }));
                return;
            }
        }
    }
    if lvl < 3 { for s in subs { if !SKIP_DIR.is_match(&fname(&s)) { kits(&s, lvl + 1, stop, out); } } }
}
/// where downloads lie: the Downloads folder, and folders on the drives named for them
fn kit_places() -> Vec<PathBuf> {
    static K: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(.*\b(isos?|torrents?|downloads?|nedlastinger|repacks?|cracked|pirated?|setups?|installers?)\b.*)$").unwrap());
    let mut v: Vec<PathBuf> = dirs::download_dir().into_iter().collect();
    for d in drives() {
        for e in std::fs::read_dir(&d).into_iter().flatten().flatten().take(300) {
            let (p, n) = (e.path(), e.file_name().to_string_lossy().to_string());
            if !p.is_dir() || n.starts_with('$') { continue; }
            if K.is_match(&n) { v.push(p); continue; }
            if GAMEY_DIR.is_match(&n) { v.extend(std::fs::read_dir(&p).into_iter().flatten().flatten().take(300).filter(|x| K.is_match(&x.file_name().to_string_lossy()) && x.path().is_dir()).map(|x| x.path())); }
        }
    }
    let mut seen = HashSet::new();
    v.retain(|p| seen.insert(low(p)));
    v
}

/// programs Windows itself has seen running as a game (what the Game Bar uses)
fn windows_seen() -> Vec<PathBuf> {
    use winreg::{enums::*, RegKey};
    let Ok(k) = RegKey::predef(HKEY_CURRENT_USER).open_subkey_with_flags(r"System\GameConfigStore\Children", KEY_READ) else { return vec![] };
    k.enum_keys().flatten().take(1000).filter_map(|n| k.open_subkey_with_flags(n, KEY_READ).ok()?.get_value::<String, _>("MatchedExeFullPath").ok())
        .map(PathBuf::from).filter(|p| p.is_absolute() && p.is_file()).collect()
}
/// the program a shortcut points to (read straight from the .lnk file)
fn lnk_target(p: &Path) -> Option<PathBuf> {
    let b = std::fs::read(p).ok().filter(|b| b.len() > 0x4c && b.len() < 1 << 20 && b[0] == 0x4c)?;
    let u32at = |i: usize| b.get(i..i + 4).map(|x| u32::from_le_bytes([x[0], x[1], x[2], x[3]]) as usize);
    let flags = u32at(0x14)?;
    let mut i = 0x4c;
    if flags & 1 != 0 { i += 2 + u16::from_le_bytes([*b.get(i)?, *b.get(i + 1)?]) as usize; }
    if flags & 2 == 0 { return None; }
    let (head, lflags) = (u32at(i + 4)?, u32at(i + 8)?);
    if lflags & 1 == 0 { return None; }
    let t = if head >= 0x24 && u32at(i + 0x1c)? > 0 {
        let s = i + u32at(i + 0x1c)?;
        String::from_utf16_lossy(&b.get(s..)?.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).take_while(|c| *c != 0).collect::<Vec<_>>())
    } else {
        let s = i + u32at(i + 0x10)?;
        String::from_utf8_lossy(&b.get(s..)?.iter().copied().take_while(|c| *c != 0).collect::<Vec<_>>()).to_string()
    };
    Some(PathBuf::from(t)).filter(|p| p.is_absolute() && is_exe(&fname(p)) && p.is_file())
}
fn shortcuts() -> Vec<PathBuf> {
    let env = |k: &str| std::env::var(k).unwrap_or_default();
    let mut out = vec![];
    let mut todo: Vec<(PathBuf, u8)> = [format!(r"{}\Desktop", env("USERPROFILE")), format!(r"{}\Desktop", env("PUBLIC")), format!(r"{}\OneDrive\Desktop", env("USERPROFILE")),
        format!(r"{}\Microsoft\Windows\Start Menu\Programs", env("APPDATA")), format!(r"{}\Microsoft\Windows\Start Menu\Programs", env("ProgramData"))].into_iter().map(|p| (PathBuf::from(p), 0)).collect();
    while let Some((d, l)) = todo.pop() {
        for e in std::fs::read_dir(&d).into_iter().flatten().flatten().take(800) {
            let p = e.path();
            if p.is_dir() { if l < 3 { todo.push((p, l + 1)); } } else if fname(&p).to_lowercase().ends_with(".lnk") { out.extend(lnk_target(&p)); }
        }
    }
    out
}

static BUSY: AtomicBool = AtomicBool::new(false);
struct Kept { at: u64, list: Vec<Value> }
fn file() -> PathBuf { util::data_file("pc-games.json") }
fn mine_file() -> PathBuf { util::data_file("pc-games-mine.json") }
static KEPT: Lazy<Mutex<Kept>> = Lazy::new(|| {
    let v = std::fs::read_to_string(file()).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or(Value::Null);
    Mutex::new(Kept { at: v["at"].as_u64().unwrap_or(0), list: v["list"].as_array().cloned().unwrap_or_default() })
});
/// the groups you moved games to: id → group
static MINE: Lazy<Mutex<HashMap<String, String>>> = Lazy::new(|| Mutex::new(std::fs::read_to_string(mine_file()).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()));

/// looks through the drives (known: folders the launchers already told about)
fn scan(known: Vec<String>, extra: Vec<PathBuf>) -> Vec<Value> {
    let w = std::sync::Arc::new(Walk { known, stop: Instant::now() + Duration::from_secs(90), dirs: AtomicUsize::new(0) });
    let mut found: Vec<Found> = vec![];
    let hs: Vec<_> = drives().into_iter().map(|d| { let w = w.clone(); std::thread::spawn(move || { let mut o = vec![]; walk(&w, &d, 0, 0, &mut o); o }) }).collect();
    for h in hs { if let Ok(o) = h.join() { found.extend(o); } }
    // programs Windows saw as a game, shortcuts and installed apps: their folders get a closer look, wherever they are
    for (exe, sure) in windows_seen().into_iter().map(|p| (p, true)).chain(extra.into_iter().chain(shortcuts()).map(|p| (p, false))) {
        let Some(root) = crate::games::root_from_exe(&exe).or_else(|| exe.parent().map(Path::to_path_buf).filter(|d| !is_broad_dir(d))) else { continue };
        let (r, e) = (low(&root), low(&exe));
        if r.contains(r"\windows\") || w.known.iter().any(|k| inside(&e, k) || inside(&r, k) || inside(k, &r)) || found.iter().any(|f| inside(&e, &low(&f.dir)) || inside(&low(&f.dir), &r)) { continue; }
        let names = |dirs: bool| -> Vec<String> { std::fs::read_dir(&root).into_iter().flatten().flatten().filter(|x| x.path().is_dir() == dirs).map(|x| x.file_name().to_string_lossy().to_string()).take(2000).collect() };
        if let Some(f) = check(&root, &names(false), &names(true), 0) { found.push(f); }
        else if sure && !NOT_A_GAME.is_match(&shown_name(&root)) && !NOT_GAME_EXE.is_match(&fname(&exe)) {
            found.push(Found { name: shown_name(&root), dir: root, exe, why: String::new(), pirated: false, store: String::new() });
        }
    }
    let mut seen = HashSet::new();
    found.retain(|f| seen.insert(low(&f.dir)));
    let dirs: Vec<String> = found.iter().map(|f| low(&f.dir)).collect();
    let mut list: Vec<Value> = found.into_iter().filter(|f| { let d = low(&f.dir); !dirs.iter().any(|x| *x != d && inside(&d, x)) })
        .map(|f| json!({ "dir": f.dir.display().to_string(), "name": f.name, "exe": f.exe.display().to_string(), "why": f.why, "pirated": f.pirated, "store": f.store })).collect();
    let mut down = vec![];
    for p in kit_places() { kits(&p, 0, Instant::now() + Duration::from_secs(10), &mut down); }
    down.retain(|k| { let d = low(Path::new(k["dir"].as_str().unwrap_or(""))); !dirs.iter().any(|x| inside(&d, x) || inside(x, &d)) });
    list.extend(down);
    list
}

/// the store a game came from, by the folder it lies in (a launcher that forgot the game, or isn't on this PC any more)
fn store_of(d: &str) -> Option<&'static str> {
    [("\\battle.net\\", "bnet"), ("\\epic games", "epic"), ("\\ubisoft", "ubi"), ("\\gog g", "gog"), ("\\legacy games", "legacy"), ("\\ea games\\", "ea"), ("\\origin games\\", "ea"), ("\\rockstar games\\", "rockstar"), ("\\amazon games\\", "amazon")]
        .into_iter().find(|(p, _)| d.contains(p)).map(|x| x.1)
}
/// ("pirated" was a group of its own in 0.7.16 – 0.7.18)
fn group(p: &str) -> Option<&'static str> { (p == "other" || p == "pirated").then_some("other") }

/// everything this file knows about, without what the launchers in `have` already list
pub fn all(apps: &[Value], have: &[String]) -> Vec<PlatGame> {
    let mut out: Vec<PlatGame> = vec![];
    let mut dirs: Vec<String> = have.to_vec();
    for g in store_games(apps) {
        let d = g.dir.as_deref().map(low).unwrap_or_default();
        if d.is_empty() || dirs.iter().any(|x| inside(&d, x)) { continue; }
        dirs.push(d);
        out.push(g);
    }
    let mine = MINE.lock().map(|m| m.clone()).unwrap_or_default();
    let mut list = KEPT.lock().map(|k| k.list.clone()).unwrap_or_default();
    // two copies of one game: the one with the better written name
    list.sort_by_key(|v| std::cmp::Reverse(v["name"].as_str().unwrap_or("").matches(' ').count()));
    let mut names = HashSet::new();
    for v in list {
        let s = |k: &str| v[k].as_str().unwrap_or("").to_string();
        let (dir, exe) = (PathBuf::from(s("dir")), PathBuf::from(s("exe")));
        let d = low(&dir);
        // removed since, or a launcher has it now
        if !exe.is_file() || dirs.iter().any(|x| inside(&d, x) || inside(x, &d)) { continue; }
        let id = format!("pc:{}", short_hash(&d));
        let mv = mine.get(&id).map(String::as_str).unwrap_or("");
        if mv == "hidden" { continue; }
        let pirated = v["pirated"] == json!(true);
        if !names.insert(format!("{}{}", squash(&s("name")), pirated)) { continue; }
        let plat = group(mv).unwrap_or(if pirated { "other" } else { match s("store").as_str() { "itch" => "itch", "ea" => "ea", _ => store_of(&d).unwrap_or("other") } });
        // the store's own files say which game it is: then it is started the store's way
        if mv.is_empty() && !pirated {
            if let Some(mut g) = crate::games::epic_dir(&dir).or_else(|| crate::games::gog_dir(&dir)).or_else(|| crate::games::bnet_dir(&dir)) {
                if g.plat == "bnet" { g.name = s("name"); }
                dirs.push(d); out.push(g); continue;
            }
        }
        dirs.push(d);
        // a disc image or a repack that was never installed: its folder opens
        if v["kit"] == json!(true) {
            let sys = std::env::var("SystemRoot").unwrap_or(r"C:\Windows".into());
            let start = Start::Exe(PathBuf::from(sys).join("explorer.exe"), vec![dir.display().to_string()]);
            out.extend(game(plat, id, s("name"), None, dir, Some(start)));
            continue;
        }
        // Star Citizen is started by its own launcher
        let rsi = dir.parent().and_then(Path::parent).map(|p| p.join(r"RSI Launcher\RSI Launcher.exe")).filter(|p| p.is_file());
        let start = Start::Exe(rsi.unwrap_or_else(|| exe.clone()), vec![]);
        out.extend(game(plat, id, s("name"), Some(exe), dir, Some(start)));
    }
    out
}
/// why a game is under Pirated, by its id
pub fn reasons() -> HashMap<String, String> {
    KEPT.lock().map(|k| k.list.iter().filter_map(|v| {
        let d = low(Path::new(v["dir"].as_str()?));
        let w = match v["why"].as_str().unwrap_or("") {
            "" if d.contains(r"\steamapps\common\") => "it lies in a Steam library, but Steam has no record of it".to_string(),
            "" => return None,
            w if v["kit"] == json!(true) => format!("not installed yet: a download with {w}"),
            w => w.to_string(),
        };
        Some((format!("pc:{}", short_hash(&d)), w))
    }).collect()).unwrap_or_default()
}
pub fn state() -> Value {
    json!({ "busy": BUSY.load(Ordering::Relaxed), "at": KEPT.lock().map(|k| k.at).unwrap_or(0), "hidden": MINE.lock().map(|m| m.values().filter(|g| *g == "hidden").count()).unwrap_or(0) })
}

/// look through the drives again, in the background; the page hears 'games:scan' when it is done
#[tauri::command]
pub fn games_scan(force: bool) -> Value {
    let at = KEPT.lock().map(|k| k.at).unwrap_or(0);
    if (!force && util::now_ms().saturating_sub(at) < 30 * 60_000) || BUSY.swap(true, Ordering::SeqCst) { return state(); }
    std::thread::spawn(move || {
        rescan();
        BUSY.store(false, Ordering::SeqCst);
        util::emit("games:scan", state());
    });
    state()
}
fn rescan() {
    let apps = crate::winx::win32_apps();
    let mut known: Vec<String> = crate::games::known_dirs(&apps).iter().map(|d| low(d)).collect();
    known.extend(store_games(&apps).iter().filter_map(|g| g.dir.as_deref().map(low)));
    let extra = apps.iter().filter_map(|a| {
        let icon = a["icon"].as_str().map(PathBuf::from).filter(|p| is_exe(&fname(p)) && p.is_file() && !NOT_GAME_EXE.is_match(&fname(p)));
        icon.or_else(|| {
            let d = a["loc"].as_str().map(PathBuf::from).filter(|d| d.is_dir() && !is_broad_dir(d))?;
            std::fs::read_dir(d).ok()?.flatten().map(|e| e.path()).find(|p| is_exe(&fname(p)) && !NOT_GAME_EXE.is_match(&fname(p)))
        })
    }).collect();
    let list = scan(known, extra);
    let at = util::now_ms();
    let _ = util::write_atomic(&file(), json!({ "at": at, "list": list }).to_string().as_bytes());
    if let Ok(mut k) = KEPT.lock() { k.at = at; k.list = list; }
}
fn save_mine(m: &HashMap<String, String>) -> Result<(), String> {
    util::write_atomic(&mine_file(), serde_json::to_string(m).unwrap_or_default().as_bytes()).map_err(|e| e.to_string())
}
/// put a found game in another group, hide it, or back where the book put it ("")
#[tauri::command]
pub fn games_pc_move(id: String, group: String) -> Result<(), String> {
    if !id.starts_with("pc:") || id.len() > 40 { return Err("Only for games the book found by itself".into()); }
    let mut m = MINE.lock().map_err(|_| "Busy")?;
    match group.as_str() {
        "" => { m.remove(&id); }
        "other" | "hidden" => { m.insert(id, group); }
        _ => return Err("Unknown group".into()),
    }
    save_mine(&m)
}
/// show every hidden game again
#[tauri::command]
pub fn games_pc_unhide() -> Result<(), String> {
    let mut m = MINE.lock().map_err(|_| "Busy")?;
    m.retain(|_, g| g != "hidden");
    save_mine(&m)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn names_and_signs() {
        for (a, b) in [("Some.Game.v1.2.3-CODEX", "Some Game"), ("Cool Game [FitGirl Repack]", "Cool Game"), ("Subnautica", "Subnautica"), ("Battlefield 4", "Battlefield 4"), ("Prince Prophet", "Prince Prophet")] { assert_eq!(clean_name(a), b); }
        for (a, b) in [("DakarDesertRally", "Dakar Desert Rally"), ("JWE2", "JWE2"), ("LEGOBuildersJourney", "LEGO Builders Journey"), ("Redout2", "Redout 2")] { assert_eq!(nicer(a.into(), Path::new("x.exe")), b); }
        for bad in ["steam_emu.ini", "steam_api64.cdx", "onlinefix64.dll", "steam_api64_o.dll"] { assert!(crack_sign(bad, false).is_some(), "{bad}"); }
        assert!(crack_sign("steam_settings", true).is_some());
        for ok in ["steam_api64.dll", "steam_appid.txt", "eossdk-win64-shipping.dll", "galaxy64.dll", "settings.ini", "unityplayer.dll", "steamclient64.dll", "codec.dll", "runes.ini"] { assert!(crack_sign(ok, false).is_none(), "{ok}"); }
        assert_eq!(publisher_id("CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US"), "8wekyb3d8bbwe");
        assert!(inside(r"c:\a\b", r"c:\a") && !inside(r"c:\ab", r"c:\a"));
    }
    #[test]
    fn finds_a_game_folder() {
        let t = std::env::temp_dir().join("twb-pcg-test");
        let _ = std::fs::remove_dir_all(&t);
        let mk = |p: &str| { let f = t.join(p); std::fs::create_dir_all(f.parent().unwrap()).unwrap(); std::fs::write(f, vec![1u8; 2048]).unwrap(); };
        for f in [r"Stuff\Games\Nice Game-RUNE\NiceGame.exe", r"Stuff\Games\Nice Game-RUNE\UnityPlayer.dll", r"Stuff\Games\Nice Game-RUNE\steam_emu.ini",
            r"Stuff\Games\Own Game\Own\Binaries\Win64\Own-Win64-Shipping.exe", r"Stuff\Games\Own Game\Engine\x.txt", r"Stuff\Games\Own Game\Own.exe",
            r"Stuff\Some Tool\tool.exe", r"Stuff\Some Tool\readme.txt", r"Stuff\Repack\setup.exe", r"Stuff\Repack\fitgirl.url",
            r"Stuff\Proj\Proj.uproject", r"Stuff\Proj\Binaries\Win64\Proj-Shipping.exe"] { mk(f); }
        let w = Walk { known: vec![], stop: Instant::now() + Duration::from_secs(20), dirs: AtomicUsize::new(0) };
        let mut o = vec![];
        walk(&w, &t, 0, 0, &mut o);
        o.sort_by(|a, b| a.name.cmp(&b.name));
        let l: Vec<_> = o.iter().map(|f| (f.name.as_str(), f.pirated)).collect();
        assert_eq!(l, vec![("Nice Game", true), ("Own Game", false)]);
        let _ = std::fs::remove_dir_all(&t);
    }
    #[test]
    fn finds_a_download() {
        let t = std::env::temp_dir().join("twb-kit-test");
        let _ = std::fs::remove_dir_all(&t);
        for f in [r"Cool Game\Crack\x.dll", r"Cool Game\setup.exe", r"Own Disc\setup.exe", r"Big.Game-RUNE\setup.exe", r"Rep\setup.exe", r"Rep\fg-01.bin", r"Rep\fg-02.bin"] { let f = t.join(f); std::fs::create_dir_all(f.parent().unwrap()).unwrap(); std::fs::write(f, b"x").unwrap(); }
        let mut o = vec![];
        kits(&t, 0, Instant::now() + Duration::from_secs(10), &mut o);
        let mut n: Vec<&str> = o.iter().filter_map(|v| v["name"].as_str()).collect(); n.sort();
        assert_eq!(n, vec!["Big Game", "Cool Game", "Rep"]);
        let _ = std::fs::remove_dir_all(&t);
    }
    /// cargo test --lib live_pc_games -- --ignored --nocapture
    #[test]
    #[ignore]
    fn live_pc_games() {
        let t = Instant::now();
        let apps = crate::winx::win32_apps();
        for g in store_games(&apps) { println!("STORE {} | {} | {} | {:?}", g.plat, g.id, g.name, g.exe); }
        let mut known: Vec<String> = crate::games::known_dirs(&apps).iter().map(|d| low(d)).collect();
        known.extend(store_games(&apps).iter().filter_map(|g| g.dir.as_deref().map(low)));
        println!("known {} in {:?}", known.len(), t.elapsed());
        let t = Instant::now();
        for v in scan(known, vec![]) { println!("{} | {} | {} | {}", v["name"], v["dir"], v["exe"], v["why"]); }
        println!("scan took {:?}", t.elapsed());
    }
}
