//! Gaming: the launchers work in the background. A game that needs Steam, Epic, Battle.net or another launcher is started
//! through it, and the launcher's own window goes straight to the taskbar instead of in front of you.
//! Only the launcher's main window is moved away, and only when it was not open already: a sign-in window, a question
//! from the launcher and the game itself are never touched. It can be turned off (games-launchers.json).

use crate::util;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::time::{Duration, Instant};
use windows::core::BOOL;
use windows::Win32::Foundation::{HWND, LPARAM};
use windows::Win32::UI::WindowsAndMessaging::*;

struct Launcher { plat: &'static str, name: &'static str, exe: &'static str, titles: &'static [&'static str], scheme: &'static str, silent: &'static [&'static str] }
const ALL: [Launcher; 6] = [
    Launcher { plat: "steam", name: "Steam", exe: "steam.exe", titles: &["steam"], scheme: "steam", silent: &["-silent"] },
    Launcher { plat: "epic", name: "Epic Games Launcher", exe: "epicgameslauncher.exe", titles: &["epic games launcher"], scheme: "com.epicgames.launcher", silent: &["-silent"] },
    Launcher { plat: "bnet", name: "Battle.net", exe: "battle.net.exe", titles: &["battle.net"], scheme: "battlenet", silent: &[] },
    Launcher { plat: "gog", name: "GOG GALAXY", exe: "galaxyclient.exe", titles: &["gog galaxy"], scheme: "goggalaxy", silent: &["/launchViaAutoStart"] },
    Launcher { plat: "ubi", name: "Ubisoft Connect", exe: "upc.exe", titles: &["ubisoft connect"], scheme: "uplay", silent: &[] },
    Launcher { plat: "ea", name: "EA app", exe: "eadesktop.exe", titles: &["ea"], scheme: "link2ea", silent: &[] },
];
fn of(plat: &str) -> Option<&'static Launcher> { ALL.iter().find(|l| l.plat == plat) }

fn file() -> PathBuf { util::data_file("games-launchers.json") }
fn on() -> bool { std::fs::read(file()).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).and_then(|v| v["quiet"].as_bool()).unwrap_or(true) }

/// the program Windows starts for a launcher's own links ("steam://…")
fn program(l: &Launcher) -> Option<PathBuf> {
    use winreg::{enums::*, RegKey};
    let cmd: String = RegKey::predef(HKEY_CLASSES_ROOT).open_subkey_with_flags(format!(r"{}\shell\open\command", l.scheme), KEY_READ).ok()?.get_value("").ok()?;
    let t = cmd.trim();
    let p = match t.strip_prefix('"') { Some(r) => r.split('"').next()?.to_string(), None => { let i = t.to_lowercase().find(".exe")?; t[..i + 4].to_string() } };
    let p = PathBuf::from(p);
    // the link can go through a small helper: the launcher itself lies next to it
    let own = p.with_file_name(l.exe);
    [own, p].into_iter().find(|p| p.is_absolute() && p.is_file() && p.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe")))
}
fn procs() -> HashMap<String, Vec<u32>> { crate::games::list_procs().into_iter().map(|(k, v)| (k.to_lowercase(), v)).collect() }
fn pids(l: &Launcher, p: &HashMap<String, Vec<u32>>) -> HashSet<u32> {
    let mut s: HashSet<u32> = p.get(l.exe).into_iter().flatten().copied().collect();
    if l.plat == "steam" { s.extend(p.get("steamwebhelper.exe").into_iter().flatten()); }
    s
}
/// every window on the screen (or on the taskbar): which program it belongs to and its title
fn windows_now() -> Vec<(isize, u32, String)> {
    unsafe extern "system" fn each(h: HWND, l: LPARAM) -> BOOL {
        let out = unsafe { &mut *(l.0 as *mut Vec<(isize, u32, String)>) };
        if unsafe { IsWindowVisible(h) }.as_bool() {
            let mut b = [0u16; 200];
            let n = unsafe { GetWindowTextW(h, &mut b) }.max(0) as usize;
            let mut pid = 0u32;
            unsafe { GetWindowThreadProcessId(h, Some(&mut pid)) };
            if n > 0 { out.push((h.0 as isize, pid, String::from_utf16_lossy(&b[..n]).trim().to_lowercase())); }
        }
        BOOL(1)
    }
    let mut v: Vec<(isize, u32, String)> = vec![];
    unsafe { let _ = EnumWindows(Some(each), LPARAM(&mut v as *mut _ as isize)); }
    v
}
fn hwnd(h: isize) -> HWND { HWND(h as *mut _) }
fn main_windows(l: &Launcher, p: &HashMap<String, Vec<u32>>) -> Vec<isize> {
    let ids = pids(l, p);
    if ids.is_empty() { return vec![]; }
    windows_now().into_iter().filter(|(_, pid, t)| ids.contains(pid) && l.titles.contains(&t.as_str())).map(|x| x.0).collect()
}
fn open_windows(l: &Launcher) -> Vec<isize> { main_windows(l, &procs()).into_iter().filter(|h| !unsafe { IsIconic(hwnd(*h)) }.as_bool()).collect() }

/// call before something is asked of a launcher: for a while its main window goes to the taskbar when it comes up
pub fn keep_down(plat: &str) {
    let Some(l) = of(plat) else { return };
    if !on() { return; }
    let mine: HashSet<isize> = open_windows(l).into_iter().collect();      // you had it open: it stays as it is
    std::thread::spawn(move || {
        let Ok(_one) = util::single(&format!("quiet:{}", l.plat)) else { return };
        let stop = Instant::now() + Duration::from_secs(40);
        let mut times: HashMap<isize, u8> = HashMap::new();
        while Instant::now() < stop {
            std::thread::sleep(Duration::from_millis(300));
            for h in open_windows(l) {
                let n = times.entry(h).or_insert(0);
                if mine.contains(&h) || *n >= 2 { continue; }           // brought back by you: let it be
                *n += 1;
                unsafe { let _ = ShowWindowAsync(hwnd(h), SW_SHOWMINNOACTIVE); }
            }
        }
    });
}
pub fn running(plat: &str) -> bool { of(plat).is_some_and(|l| procs().contains_key(l.exe)) }
/// start a Steam game when Steam itself is not running: Steam comes up in the notification area, without its window
pub fn steam_cold(id: &str) -> bool {
    if !on() || running("steam") { return false; }
    let Some(p) = of("steam").and_then(program) else { return false };
    std::process::Command::new(&p).args(["-silent", "-applaunch", id]).current_dir(p.parent().unwrap_or(&p)).spawn().is_ok()
}
pub fn start(plat: &str) -> Result<(), String> {
    let l = of(plat).ok_or("Not a launcher")?;
    if running(plat) { return Ok(()); }
    let p = program(l).ok_or(format!("{} isn’t on this PC", l.name))?;
    keep_down(plat);
    util::shell_open(&p.display().to_string(), &l.silent.join(" "))
}

#[tauri::command]
pub async fn launchers_state() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        let p = procs();
        let list: Vec<Value> = ALL.iter().filter(|l| program(l).is_some()).map(|l| {
            let w = main_windows(l, &p);
            let open = w.iter().any(|h| !unsafe { IsIconic(hwnd(*h)) }.as_bool());
            json!({ "plat": l.plat, "name": l.name, "running": p.contains_key(l.exe), "open": open })
        }).collect();
        json!({ "quiet": on(), "list": list })
    }).await.unwrap_or_default()
}
#[tauri::command]
pub fn launchers_quiet(quiet: bool) -> Result<bool, String> {
    util::write_atomic(&file(), json!({ "quiet": quiet }).to_string().as_bytes()).map_err(|e| e.to_string())?;
    Ok(quiet)
}
/// start: in the background · down: to the taskbar · show: its window in front
#[tauri::command]
pub async fn launchers_do(plat: String, what: String) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let l = of(&plat).ok_or("Not a launcher")?;
        match what.as_str() {
            "start" => start(&plat)?,
            "down" => for h in open_windows(l) { unsafe { let _ = ShowWindowAsync(hwnd(h), SW_SHOWMINNOACTIVE); } },
            // starting it once more brings its window up, as its own icon does
            "show" => util::shell_open(&program(l).ok_or("It isn’t on this PC")?.display().to_string(), "")?,
            _ => return Err("Unknown".to_string()),
        }
        Ok(true)
    }).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    /// cargo test --lib live_launchers -- --ignored --nocapture   (only looks)
    #[test]
    #[ignore]
    fn live_launchers() {
        let p = procs();
        for l in &ALL { println!("{:8} {:?} running {} main {:?} open {:?}", l.plat, program(l), p.contains_key(l.exe), main_windows(l, &p), open_windows(l)); }
    }
}
