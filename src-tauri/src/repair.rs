//! Gaming Tools → Game repair: what makes a game that won't start (or crashes) work again.
//!   • the parts games need: DirectX, Visual C++, .NET, XNA: which are missing, install or reinstall them
//!     (with winget, from Microsoft's own packages)
//!   • the game's files: Steam checks them itself; the other launchers open with the steps
//!   • caches: graphics, launchers, one game's own; only files that are made again by themselves
//!   • the last crashes from Windows' own log, in plain words
//!   • one game: its own installers, anti-cheat repair, run as admin, fullscreen, firewall, settings back to default
//! The page only ever names a game or a part; every path is found here.

use crate::games::Game;
use crate::{ps, util};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

/* ---------- the parts games need ---------- */
// (id, name, what it is for, winget ids)
const PARTS: &[(&str, &str, &str, &[&str])] = &[
    ("dx", "DirectX 9, 10 and 11 parts", "“d3dx9_43.dll is missing”, XAudio and XInput errors in older games", &["Microsoft.DirectX"]),
    ("vc14", "Visual C++ 2015 to now", "“VCRUNTIME140.dll / MSVCP140.dll is missing”: nearly every newer game", &["Microsoft.VCRedist.2015+.x64", "Microsoft.VCRedist.2015+.x86"]),
    ("vc13", "Visual C++ 2013", "“MSVCP120.dll is missing”", &["Microsoft.VCRedist.2013.x64", "Microsoft.VCRedist.2013.x86"]),
    ("vc12", "Visual C++ 2012", "“MSVCP110.dll is missing”", &["Microsoft.VCRedist.2012.x64", "Microsoft.VCRedist.2012.x86"]),
    ("vc10", "Visual C++ 2010", "“MSVCP100.dll is missing”", &["Microsoft.VCRedist.2010.x64", "Microsoft.VCRedist.2010.x86"]),
    ("vc08", "Visual C++ 2008", "“side-by-side configuration is incorrect” in older games", &["Microsoft.VCRedist.2008.x64", "Microsoft.VCRedist.2008.x86"]),
    ("vc05", "Visual C++ 2005", "the oldest games on your PC", &["Microsoft.VCRedist.2005.x64", "Microsoft.VCRedist.2005.x86"]),
    ("net8", ".NET 8 Desktop", "launchers, mod tools and some newer games", &["Microsoft.DotNet.DesktopRuntime.8"]),
    ("net10", ".NET 10 Desktop", "the newest launchers and mod tools", &["Microsoft.DotNet.DesktopRuntime.10"]),
    ("net35", ".NET Framework 3.5", "older games and launchers (a Windows feature)", &[]),
    ("xna", "XNA Framework 4", "small indie games such as Terraria", &["Microsoft.XNARedist"]),
];

fn reg_u32(path: &str, name: &str) -> u32 {
    winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE).open_subkey(path).ok().and_then(|k| k.get_value::<u32, _>(name).ok()).unwrap_or(0)
}

fn parts() -> Vec<Value> {
    // runtimes hide themselves from the normal list, so the uninstall names are read here with everything in them
    let mut apps: Vec<String> = vec![];
    for p in [r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall", r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"] {
        let Ok(k) = winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE).open_subkey(p) else { continue };
        for n in k.enum_keys().flatten() { if let Ok(x) = k.open_subkey(&n).and_then(|s| s.get_value::<String, _>("DisplayName")) { apps.push(x.to_lowercase()); } }
    }
    let win = PathBuf::from(std::env::var("SystemRoot").unwrap_or(r"C:\Windows".into()));
    let both = |f: &str| win.join("System32").join(f).is_file() && win.join("SysWOW64").join(f).is_file();
    let vc = |y: &str| { let h = format!("visual c++ {y}"); apps.iter().any(|n| n.contains(&h) && n.contains("x64")) && apps.iter().any(|n| n.contains(&h) && !n.contains("x64")) };
    let net = |v: &str| std::env::var("ProgramFiles").ok().and_then(|p| std::fs::read_dir(Path::new(&p).join(r"dotnet\shared\Microsoft.WindowsDesktop.App")).ok())
        .is_some_and(|d| d.flatten().any(|e| e.file_name().to_string_lossy().starts_with(&format!("{v}."))));
    PARTS.iter().map(|(id, name, why, pk)| {
        let ok = match *id {
            "dx" => both("d3dx9_43.dll") && both("XAudio2_7.dll") && both("d3dcompiler_43.dll") && both("xinput1_3.dll"),
            "vc14" => both("vcruntime140.dll") && both("msvcp140.dll") && win.join(r"System32\vcruntime140_1.dll").is_file(),
            "vc13" => both("msvcp120.dll"), "vc12" => both("msvcp110.dll"), "vc10" => both("msvcp100.dll"),
            "vc08" => vc("2008"), "vc05" => vc("2005"),
            "net8" => net("8"), "net10" => net("10"),
            "net35" => reg_u32(r"SOFTWARE\Microsoft\NET Framework Setup\NDP\v3.5", "Install") == 1,
            "xna" => apps.iter().any(|n| n.contains("xna framework redistributable 4")),
            _ => false,
        };
        json!({ "id": id, "name": name, "why": why, "ok": ok, "pack": pk.len() })
    }).collect()
}
#[tauri::command]
pub async fn rep_parts() -> Value {
    let p = tauri::async_runtime::spawn_blocking(parts).await.unwrap_or_default();
    let fw = reg_u32(r"SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full", "Release");
    json!({ "parts": p, "winget": crate::notify::winget_available(), "fw": if fw >= 533320 { "4.8.1" } else if fw >= 528040 { "4.8" } else if fw > 0 { "older than 4.8" } else { "" } })
}
/// install a part, or put it in again over the old one
#[tauri::command]
pub async fn rep_part(id: String, again: bool) -> Result<String, String> {
    let _g = util::single("repair-part")?;
    let (pid, name, _, packs) = PARTS.iter().find(|p| p.0 == id).ok_or("Not a part")?;
    if *pid == "net35" {
        let v = ps::run_ps("$o = & dism.exe /Online /Enable-Feature /FeatureName:NetFx3 /All /NoRestart /English 2>&1 | Out-String; @{ code = $LASTEXITCODE; text = ($o.Trim() -split \"`n\" | Select-Object -Last 3) -join ' ' } | ConvertTo-Json | Out-File -Encoding utf8 '__OUT__'", true).await?;
        return match v["code"].as_i64() {
            Some(0) => Ok(".NET Framework 3.5 is on".into()),
            Some(3010) => Ok(".NET Framework 3.5 is on after a restart".into()),
            _ => Err(format!("Windows could not turn it on here: {}", util::cut(&v["text"], 240))),
        };
    }
    for p in *packs {
        util::emit("repair:step", json!({ "id": id, "text": format!("Installing {p}…") }));
        let mut a = vec!["install", "--id", p, "--exact", "--source", "winget", "--silent", "--accept-package-agreements", "--accept-source-agreements", "--disable-interactivity"];
        if again { a.push("--force"); }
        let (ran, ok, out, _) = crate::notify::winget_run(&a, 1200).await;
        if !ran { return Err("Windows’ installer (winget / App Installer) is missing here".into()); }
        let low = out.to_lowercase();
        // already there, or a newer one is: that is what we want
        if !ok && !["already installed", "no newer package", "no available upgrade", "1638", "3010"].iter().any(|x| low.contains(x)) {
            let last = out.lines().map(str::trim).rfind(|l| l.len() > 8 && l.chars().any(char::is_alphabetic)).unwrap_or("the installer stopped").to_string();
            return Err(format!("{name}: {}", util::cut(&json!(last), 200)));
        }
    }
    let id2 = id.clone();
    let there = tauri::async_runtime::spawn_blocking(move || parts().iter().any(|p| p["id"] == json!(id2) && p["ok"] == true)).await.unwrap_or(false);
    if there { Ok(format!("{name} is in place")) } else { Err(format!("The installer of {name} finished, but Windows does not show it yet. Restart the PC and look again.")) }
}
/// Windows' own check of its files (.NET Framework 4 and DirectX 12 are part of Windows)
#[tauri::command]
pub async fn rep_windows() -> Result<String, String> {
    let _g = util::single("repair-windows")?;
    let v = ps::run_ps("& dism.exe /Online /Cleanup-Image /RestoreHealth /NoRestart | Out-Null; $d = $LASTEXITCODE; & sfc.exe /scannow | Out-Null; $s = $LASTEXITCODE; @{ dism = $d; sfc = $s } | ConvertTo-Json | Out-File -Encoding utf8 '__OUT__'", true).await?;
    match (v["dism"].as_i64().unwrap_or(-1), v["sfc"].as_i64().unwrap_or(-1)) {
        (0, 0) => Ok("Windows’ own files are checked and in order (.NET Framework and DirectX 12 are part of them)".into()),
        (3010, _) | (_, 3010) => Ok("Repaired: restart the PC to finish".into()),
        (d, s) => Err(format!("Windows could not repair everything (DISM {d:#x}, SFC {s:#x}). Restart the PC and try again; the details are in C:\\Windows\\Logs\\CBS\\CBS.log")),
    }
}

/* ---------- caches ---------- */
struct Cache { id: &'static str, name: &'static str, why: &'static str, dirs: Vec<PathBuf>, procs: &'static [&'static str] }
fn caches() -> Vec<Cache> {
    let l = dirs::data_local_dir().unwrap_or_default();
    let low = dirs::home_dir().unwrap_or_default().join(r"AppData\LocalLow");
    let pd = PathBuf::from(std::env::var("ProgramData").unwrap_or(r"C:\ProgramData".into()));
    let epic: Vec<PathBuf> = std::fs::read_dir(l.join(r"EpicGamesLauncher\Saved")).into_iter().flatten().flatten().filter(|e| e.file_name().to_string_lossy().to_lowercase().starts_with("webcache")).map(|e| e.path()).collect();
    let mut v = vec![
        Cache { id: "gpu", name: "Graphics card (shaders)", why: "Flicker, stutter, black textures or crashes after a new driver. The first minutes of a game may stutter while it is made again.",
            dirs: vec![l.join(r"NVIDIA\DXCache"), l.join(r"NVIDIA\GLCache"), low.join(r"NVIDIA\PerDriverVersion\DXCache"), pd.join(r"NVIDIA Corporation\NV_Cache"), l.join(r"AMD\DxCache"), l.join(r"AMD\DxcCache"), l.join(r"AMD\VkCache"), l.join(r"AMD\GLCache"), low.join(r"Intel\ShaderCache"), l.join(r"Intel\ShaderCache")], procs: &[] },
        Cache { id: "d3d", name: "DirectX (Windows’ own)", why: "Wrong colours or freezes in DirectX games.", dirs: vec![l.join("D3DSCache")], procs: &[] },
        Cache { id: "steamweb", name: "Steam’s pages", why: "The Steam window is black, empty or slow.", dirs: vec![l.join(r"Steam\htmlcache")], procs: &["steam.exe"] },
        Cache { id: "epic", name: "Epic Games’ pages", why: "The Epic launcher is empty, or sign-in does not work.", dirs: epic, procs: &["epicgameslauncher.exe"] },
        Cache { id: "gog", name: "GOG GALAXY’s pages", why: "GOG GALAXY shows empty pages.", dirs: vec![l.join(r"GOG.com\Galaxy\webcache")], procs: &["galaxyclient.exe"] },
        Cache { id: "bnet", name: "Battle.net", why: "Battle.net hangs on updating or will not open.", dirs: vec![l.join(r"Battle.net\Cache"), l.join(r"Battle.net\BrowserCaches"), pd.join(r"Battle.net\Setup\Cache"), pd.join(r"Blizzard Entertainment\Battle.net\Cache")], procs: &["battle.net.exe"] },
    ];
    if let Some(s) = crate::gamestats::steam_root() { v.insert(2, Cache { id: "steamshader", name: "Steam (shaders of every game)", why: "Steam’s ready-made shaders; it fetches them again by itself.", dirs: vec![s.join(r"steamapps\shadercache")], procs: &["steam.exe"] }); }
    v.into_iter().map(|mut c| { c.dirs.retain(|d| d.is_absolute() && d.is_dir()); c }).filter(|c| !c.dirs.is_empty()).collect()
}
fn weigh(d: &Path, lvl: u8) -> u64 {
    if lvl > 12 { return 0; }
    std::fs::read_dir(d).into_iter().flatten().flatten().map(|e| match e.file_type() { Ok(t) if t.is_symlink() => 0, Ok(t) if t.is_dir() => weigh(&e.path(), lvl + 1), _ => e.metadata().map(|m| m.len()).unwrap_or(0) }).sum()
}
/// empty a folder; what a running program holds stays. (bytes gone, files that stayed)
fn empty(d: &Path, lvl: u8) -> (u64, u64) {
    let (mut gone, mut left) = (0, 0);
    if lvl > 12 { return (0, 0); }
    for e in std::fs::read_dir(d).into_iter().flatten().flatten() {
        let Ok(t) = e.file_type() else { continue };
        if t.is_symlink() { continue; }
        if t.is_dir() { let (a, b) = empty(&e.path(), lvl + 1); gone += a; left += b; let _ = std::fs::remove_dir(e.path()); }
        else { let n = e.metadata().map(|m| m.len()).unwrap_or(0); if std::fs::remove_file(e.path()).is_ok() { gone += n; } else { left += 1; } }
    }
    (gone, left)
}
fn running(names: &[&str]) -> bool { let p = crate::games::list_procs(); names.iter().any(|n| p.keys().any(|k| k.eq_ignore_ascii_case(n))) }
#[tauri::command]
pub async fn rep_caches() -> Value {
    tauri::async_runtime::spawn_blocking(|| json!(caches().iter().map(|c| json!({ "id": c.id, "name": c.name, "why": c.why, "size": c.dirs.iter().map(|d| weigh(d, 0)).sum::<u64>(), "open": running(c.procs) })).collect::<Vec<_>>())).await.unwrap_or(json!([]))
}
#[tauri::command]
pub async fn rep_cache_clear(ids: Vec<String>) -> Result<Value, String> {
    let _g = util::single("repair-cache")?;
    tauri::async_runtime::spawn_blocking(move || {
        let (mut gone, mut left, mut held) = (0, 0, vec![]);
        for c in caches() {
            if !ids.iter().any(|i| i == c.id) { continue; }
            if running(c.procs) { held.push(c.name); continue; }          // its program is open: it would only be written again
            for d in &c.dirs { let (a, b) = empty(d, 0); gone += a; left += b; }
        }
        json!({ "gone": gone, "left": left, "held": held })
    }).await.map_err(|e| e.to_string())
}

/* ---------- crashes ---------- */
pub fn crash_words(module: &str, code: &str, exe: &str) -> &'static str {
    let (m, c) = (module.to_lowercase(), code.to_lowercase());
    let any = |l: &[&str]| l.iter().any(|x| m.starts_with(x));
    if any(&["nvwgf", "nvgpu", "nvd3d", "nvoglv", "nvlddmkm", "nvrtum", "ati", "amdxx", "amdxc", "amdvlk", "igd", "igc", "igxe"]) { return "The graphics driver stopped: reset the graphics cache, then update the driver (Hardware › Drivers)."; }
    if any(&["vcruntime", "msvc"]) || m.starts_with("ucrtbase") && c != "c0000409" { return "A Visual C++ part failed: press Reinstall at Visual C++."; }
    if any(&["d3d", "dxgi", "xaudio", "xinput"]) { return "A DirectX part failed: reinstall DirectX and reset the DirectX cache."; }
    if any(&["clr", "coreclr", "mscor"]) || c == "e0434352" { return ".NET failed: reinstall the .NET parts."; }
    if ["overlay", "rtss", "discord", "reshade"].iter().any(|x| m.contains(x)) { return "An overlay stopped it: close overlays (Discord, RivaTuner, ReShade) and try again."; }
    if ["easyanticheat", "beservice", "beclient"].iter().any(|x| m.contains(x)) { return "The anti-cheat failed: press Repair anti-cheat."; }
    match c.as_str() {
        "c0000005" if m == exe.to_lowercase() => "The game itself read memory it should not: check its files, then take new mods out.",
        "c0000005" => "Something read memory it should not: check the game’s files and take new mods out.",
        "c0000409" => "The game stopped itself after an error: check its files; a mod or a broken save can do it too.",
        "c0000142" | "c0000135" | "c000007b" => "A part the game needs is missing or of the wrong kind: press Fix everything that is missing.",
        "c000001d" => "The processor was asked for something it cannot do: the game may need a newer processor, or an overclock is unstable.",
        "c0000017" | "c00000fd" | "c000012d" => "It ran out of memory: close other programs, and let Windows manage the page file.",
        "hang" => "It stopped answering and was closed: reset its caches and check its files.",
        _ => "Check the game’s files first; if it keeps happening, fix the missing parts and reset the caches.",
    }
}
/// the last crashes in Windows' log (90 days): of one game, or of every game the book knows (plat empty)
#[tauri::command]
pub async fn rep_crashes(plat: String, id: String) -> Result<Value, String> {
    let want: Vec<String> = tauri::async_runtime::spawn_blocking(move || {
        if !plat.is_empty() { return crate::games::game_of(&plat, &id).map(|g| exes_in(&g)).unwrap_or_default(); }
        let mut v: Vec<String> = crate::games::installed().iter().flat_map(mains).map(|e| base(&e)).collect();
        v.extend(crate::games::exe_names().iter().map(|x| x.to_lowercase()));
        v.sort(); v.dedup(); v
    }).await.unwrap_or_default();
    if want.is_empty() { return Ok(json!([])); }
    let script = format!("{}$o = @(); foreach ($e in @(Get-WinEvent -FilterHashtable @{{ LogName = 'Application'; ProviderName = 'Application Error','Application Hang'; StartTime = (Get-Date).AddDays(-90) }} -MaxEvents 1500 -ErrorAction SilentlyContinue)) {{
  $p = @($e.Properties | ForEach-Object {{ [string]$_.Value }}); if ($p.Count -lt 1 -or $A.names -notcontains $p[0].ToLower()) {{ continue }}
  $hang = $e.ProviderName -eq 'Application Hang'
  $o += [pscustomobject]@{{ at = ([DateTimeOffset]$e.TimeCreated).ToUnixTimeMilliseconds(); exe = $p[0]; mod = $(if ($hang) {{ '' }} else {{ $p[3] }}); code = $(if ($hang) {{ 'hang' }} else {{ $p[6] }}) }}; if ($o.Count -ge 40) {{ break }} }}
ConvertTo-Json -InputObject @($o) -Compress | Out-File -Encoding utf8 '__OUT__'", ps::arg(json!({ "names": want })));
    let v = ps::run_ps(&script, false).await?;
    Ok(json!(v.as_array().into_iter().flatten().map(|c| {
        let (m, k, x) = (util::cut(&c["mod"], 80), util::cut(&c["code"], 20), util::cut(&c["exe"], 120));
        json!({ "at": c["at"], "exe": x, "mod": m, "code": k, "words": crash_words(&m, &k, &x) })
    }).collect::<Vec<_>>()))
}

/* ---------- one game ---------- */
fn walk_exes(d: &Path, lvl: u8, out: &mut Vec<PathBuf>, seen: &mut usize) {
    if lvl > 6 || *seen > 60_000 { return; }
    for e in std::fs::read_dir(d).into_iter().flatten().flatten() {
        *seen += 1;
        let Ok(t) = e.file_type() else { continue };
        if t.is_dir() && !t.is_symlink() { walk_exes(&e.path(), lvl + 1, out, seen); }
        else if e.file_name().to_string_lossy().to_lowercase().ends_with(".exe") { out.push(e.path()); }
    }
}
fn all_exes(g: &Game) -> Vec<PathBuf> { let mut v = vec![]; let mut n = 0; walk_exes(&g.dir, 0, &mut v, &mut n); v }
fn base(p: &Path) -> String { p.file_name().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default() }
pub fn exes_in(g: &Game) -> Vec<String> { all_exes(g).iter().map(|p| base(p)).filter(|n| !n.contains("unins") && !n.contains("redist") && !n.contains("setup")).take(200).collect() }
/// the programs Windows itself starts for the game
fn mains(g: &Game) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = g.exe.iter().cloned().collect();
    if let Some(b) = crate::games::best_exe(&g.dir) { if !v.contains(&b) { v.push(b); } }
    v.retain(|p| p.starts_with(&g.dir));
    v
}
/// the installers the game brought itself: DirectX, Visual C++, .NET… in its _CommonRedist (or alike) folder
fn redist(g: &Game) -> Vec<PathBuf> {
    let mut v = all_exes(g);
    v.retain(|p| {
        let (l, n) = (p.to_string_lossy().to_lowercase(), base(p));
        ["redist", "__installer", "prereq", "directx"].iter().any(|x| l.contains(x)) && (n == "dxsetup.exe" || ["vcredist", "vc_redist", "ue4prereq", "ueprereq", "ndp", "dotnet", "oalinst"].iter().any(|x| n.starts_with(x)))
    });
    // Steam keeps them in one place for all games
    if v.is_empty() && g.plat == "steam" {
        if let Some(c) = g.dir.parent().map(|p| p.join("Steamworks Shared").join("_CommonRedist")).filter(|c| c.is_dir()) {
            let mut n = 0; walk_exes(&c, 0, &mut v, &mut n);
            v.retain(|p| { let n = base(p); n.starts_with("vc") || n == "dxsetup.exe" });
        }
    }
    v.truncate(12);
    v
}
fn anticheat(g: &Game) -> Option<(String, PathBuf)> {
    let v = all_exes(g);
    v.iter().find(|p| base(p).starts_with("easyanticheat") && base(p).contains("setup")).map(|p| ("Easy Anti-Cheat".to_string(), p.clone()))
        .or_else(|| v.iter().find(|p| base(p).starts_with("beservice")).map(|p| ("BattlEye".to_string(), p.clone())))
}
fn eac_id(setup: &Path) -> Option<String> {
    let t = std::fs::read_to_string(setup.parent()?.join("Settings.json")).ok()?;
    let v: Value = serde_json::from_str(t.trim_start_matches('\u{feff}')).ok()?;
    let id = v["productid"].as_str()?.to_string();
    (id.len() < 80 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')).then_some(id)
}
/// an Unreal game keeps its settings in AppData\Local\<project>\Saved: graphics settings that stop it from starting live here
fn ue(g: &Game) -> Option<(PathBuf, PathBuf)> {
    let local = dirs::data_local_dir()?;
    std::fs::read_dir(&g.dir).ok()?.flatten().filter(|e| e.path().join(r"Content\Paks").is_dir() && !e.file_name().eq_ignore_ascii_case("Engine"))
        .map(|e| local.join(e.file_name())).find(|p| p.join("Saved").is_dir()).map(|p| (p.join("Saved"), p))
}
fn ue_conf(saved: &Path) -> Option<PathBuf> { ["Windows", "WindowsNoEditor", "WindowsClient", "WinGDK"].iter().map(|x| saved.join("Config").join(x)).find(|p| p.is_dir()) }
fn game_cache(g: &Game) -> Vec<PathBuf> {
    let mut v = vec![];
    if g.plat == "steam" { if let Some(s) = g.dir.parent().and_then(|c| c.parent()) { v.push(s.join("shadercache").join(&g.id)); } }
    if let Some((saved, root)) = ue(g) {
        v.extend([saved.join("webcache"), saved.join("Crashes"), root.join("DerivedDataCache")]);
        v.extend(std::fs::read_dir(&saved).into_iter().flatten().flatten().filter(|e| e.file_name().to_string_lossy().to_lowercase().starts_with("webcache_")).map(|e| e.path()));
    }
    v.retain(|p| p.is_dir());
    v
}
const LAYERS: &str = r"Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers";
fn flags(exe: &Path) -> String { winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER).open_subkey(LAYERS).ok().and_then(|k| k.get_value::<String, _>(exe.display().to_string()).ok()).unwrap_or_default() }
pub fn with_flag(old: &str, flag: &str, on: bool) -> String {
    let mut v: Vec<&str> = old.split_whitespace().filter(|x| *x != "~" && *x != flag).collect();
    if on { v.push(flag); }
    if v.is_empty() { String::new() } else { format!("~ {}", v.join(" ")) }
}
fn steps(plat: &str) -> &'static str {
    match plat {
        "steam" => "Steam checks every file of the game and downloads what is wrong.",
        "epic" => "Epic opens on your Library: press ··· on the game › Manage › Verify.",
        "gog" => "GOG GALAXY opens on the game: press the settings icon next to Play › Manage installation › Verify / Repair.",
        "bnet" => "Battle.net opens: press the cog next to Play on the game › Scan and Repair.",
        "xbox" => "The Xbox app opens: ··· on the game › Manage › Files › Verify and repair.",
        "ubi" => "Ubisoft Connect opens: the game › Settings (gear) › Verify files.",
        "ea" => "The EA app opens: ··· on the game › Repair.",
        "rockstar" => "In the Rockstar launcher: Settings › the game › Verify integrity.",
        "riot" => "In the Riot Client: Settings › the game › Repair.",
        _ => "This game came without a launcher that can check it: install it again over the old one to repair its files.",
    }
}
fn launcher_url(plat: &str, id: &str) -> Option<String> {
    let ok = |n: usize| !id.is_empty() && id.len() <= n && id.bytes().all(|b| b.is_ascii_digit());
    Some(match plat {
        "steam" if ok(10) => format!("steam://validate/{id}"),
        "epic" => "com.epicgames.launcher://apps/library".into(),
        "gog" if ok(14) => format!("goggalaxy://openGameView/{id}"),
        "bnet" => "battlenet://".into(),
        "xbox" => "msxbox://".into(),
        "ubi" => "uplay://".into(),
        "ea" => "origin2://library/open".into(),
        _ => return None,
    })
}

#[tauri::command]
pub async fn rep_games() -> Value {
    tauri::async_runtime::spawn_blocking(|| json!(crate::games::installed().iter().map(|g| json!({ "plat": g.plat, "id": g.id, "name": g.name })).collect::<Vec<_>>())).await.unwrap_or(json!([]))
}
#[tauri::command]
pub async fn rep_game(plat: String, id: String) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let g = crate::games::game_of(&plat, &id).ok_or("The game isn’t on this PC any more")?;
        let m = mains(&g);
        let f = m.first().map(|p| flags(p)).unwrap_or_default();
        let has = |x: &str| f.split_whitespace().any(|y| y == x);
        let procs = crate::games::list_procs();
        let run: Vec<String> = exes_in(&g).into_iter().filter(|e| procs.keys().any(|k| k.eq_ignore_ascii_case(e))).collect();
        let cache = game_cache(&g);
        Ok(json!({ "plat": g.plat, "id": g.id, "name": g.name, "dir": g.dir.display().to_string(), "exe": m.first().map(|p| base(p)), "running": run, "steps": steps(&g.plat), "can": launcher_url(&g.plat, &g.id).is_some(),
            "redist": redist(&g).iter().map(|p| base(p)).collect::<Vec<_>>(), "cheat": anticheat(&g).map(|a| a.0), "cache": cache.iter().map(|d| weigh(d, 0)).sum::<u64>(), "hasCache": !cache.is_empty(),
            "conf": ue(&g).and_then(|x| ue_conf(&x.0)).is_some(), "admin": has("RUNASADMIN"), "nofs": has("DISABLEDXMAXIMIZEDWINDOWEDMODE"), "dpi": has("HIGHDPIAWARE"),
            "free": crate::gamefacts::free_on(&g.dir) }))
    }).await.map_err(|e| e.to_string())?
}
fn stop_game(g: &Game) -> Result<String, String> {
    let names = exes_in(g);
    let root = g.dir.to_string_lossy().to_lowercase();
    let mut n = 0;
    for (k, pids) in crate::games::list_procs() {
        if !names.iter().any(|x| x.eq_ignore_ascii_case(&k)) { continue; }
        // only a program that really runs from this game's folder
        for pid in pids { if crate::games::proc_path(pid).is_some_and(|p| Path::new(&p.to_lowercase()).starts_with(&root)) && crate::games::end_proc(pid) { n += 1; } }
    }
    if n > 0 { Ok(format!("{} is closed", g.name)) } else { Err("It isn’t running, or Windows did not let the book close it".into()) }
}
#[tauri::command]
pub async fn rep_do(app: AppHandle, plat: String, id: String, what: String, on: bool) -> Result<String, String> {
    let _s = util::single("repair-game")?;
    if what == "steamcache" {
        app.opener().open_url("steam://flushconfig", None::<&str>).map_err(|_| "Steam isn’t on this PC".to_string())?;
        return Ok("Steam asks if it may clear its download cache: press OK there, and sign in again after".into());
    }
    let g = tauri::async_runtime::spawn_blocking(move || crate::games::game_of(&plat, &id)).await.ok().flatten().ok_or("The game isn’t on this PC any more")?;
    match what.as_str() {
        "verify" => {
            let Some(u) = launcher_url(&g.plat, &g.id) else { return Err(steps(&g.plat).into()) };
            if g.plat == "steam" { crate::quiet::keep_down("steam"); }
            app.opener().open_url(u, None::<&str>).map_err(|_| "Its launcher isn’t on this PC".to_string())?;
            Ok(steps(&g.plat).into())
        }
        "stop" => tauri::async_runtime::spawn_blocking(move || stop_game(&g)).await.map_err(|e| e.to_string())?,
        "redist" => {
            let list = redist(&g);
            if list.is_empty() { return Err("This game brought no installers of its own".into()); }
            let items: Vec<Value> = list.iter().map(|p| {
                let n = base(p);
                let a = if n == "dxsetup.exe" { "/silent" } else if n.starts_with("ndp") || p.to_string_lossy().contains("2005") { "/q" } else if n.starts_with("oalinst") { "/s" } else { "/quiet /norestart" };
                json!({ "f": p.display().to_string(), "a": a })
            }).collect();
            // only installers with a valid signature run
            let v = ps::run_ps(&format!("{}$n = 0; $bad = @(); foreach ($i in @($A.items)) {{ $leaf = Split-Path $i.f -Leaf; try {{ if ((Get-AuthenticodeSignature -LiteralPath $i.f).Status -ne 'Valid') {{ $bad += $leaf; continue }}
  $p = Start-Process -FilePath $i.f -ArgumentList $i.a -PassThru -Wait; if (@(0, 1638, 3010, 5100) -contains $p.ExitCode) {{ $n++ }} else {{ $bad += $leaf }} }} catch {{ $bad += $leaf }} }}
@{{ n = $n; bad = @($bad) }} | ConvertTo-Json | Out-File -Encoding utf8 '__OUT__'", ps::arg(json!({ "items": items }))), true).await?;
            let bad: Vec<String> = v["bad"].as_array().into_iter().flatten().map(|x| util::cut(x, 60)).collect();
            if bad.is_empty() { Ok(format!("{} of the game’s own installers ran", v["n"])) } else { Err(format!("{} ran; these did not: {}", v["n"], bad.join(", "))) }
        }
        "cheat" => {
            let (name, exe) = anticheat(&g).ok_or("No anti-cheat found in this game")?;
            if name == "BattlEye" { // BattlEye puts itself back when its service is taken away
                let v = ps::run_ps("& sc.exe stop BEService | Out-Null; Start-Sleep 1; & sc.exe delete BEService | Out-Null; @{ c = $LASTEXITCODE } | ConvertTo-Json | Out-File -Encoding utf8 '__OUT__'", true).await?;
                return if v["c"] == 0 || v["c"] == 1060 { Ok("BattlEye is reset: it installs itself again the next time you start the game".into()) } else { Err("Windows did not let the book reset BattlEye".into()) };
            }
            let (f, params) = (exe.display().to_string(), format!("install {}", eac_id(&exe).unwrap_or_default()));
            let code = tauri::async_runtime::spawn_blocking(move || util::run_as_admin(&f, params.trim(), std::time::Duration::from_secs(300))).await.map_err(|e| e.to_string())??;
            if code == Some(0) { Ok(format!("{name} is installed again")) } else { Err(format!("{name}’s own installer stopped ({})", code.unwrap_or(-1))) }
        }
        "admin" | "nofs" | "dpi" => {
            let flag = match what.as_str() { "admin" => "RUNASADMIN", "nofs" => "DISABLEDXMAXIMIZEDWINDOWEDMODE", _ => "HIGHDPIAWARE" };
            let m = mains(&g);
            if m.is_empty() { return Err("The game’s program wasn’t found".into()); }
            let (k, _) = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER).create_subkey(LAYERS).map_err(|e| e.to_string())?;
            for p in &m {
                let (n, v) = (p.display().to_string(), with_flag(&flags(p), flag, on));
                if v.is_empty() { let _ = k.delete_value(&n); } else { k.set_value(&n, &v).map_err(|e| e.to_string())?; }
            }
            Ok(if on { "On: it counts from the next start of the game".into() } else { "Off again".into() })
        }
        "firewall" => {
            let ex: Vec<String> = mains(&g).iter().map(|p| p.display().to_string()).collect();
            if ex.is_empty() { return Err("The game’s program wasn’t found".into()); }
            ps::run_ps(&format!("{}$n = 'The Windows Book - ' + $A.name; foreach ($f in @($A.ex)) {{ $r = @(Get-NetFirewallApplicationFilter -Program $f -ErrorAction SilentlyContinue | Get-NetFirewallRule -ErrorAction SilentlyContinue)
  $r | Where-Object {{ $_.Action -eq 'Block' }} | Disable-NetFirewallRule
  if (-not ($r | Where-Object {{ $_.DisplayName -eq $n }})) {{ New-NetFirewallRule -DisplayName $n -Direction Inbound -Program $f -Action Allow -Profile Private,Public -ErrorAction Stop | Out-Null }} }}
@{{ ok = $true }} | ConvertTo-Json | Out-File -Encoding utf8 '__OUT__'", ps::arg(json!({ "ex": ex, "name": g.name }))), true).await?;
            Ok("Windows’ firewall lets this game through".into())
        }
        "cache" => tauri::async_runtime::spawn_blocking(move || {
            let (mut a, mut b) = (0, 0);
            for d in game_cache(&g) { let r = empty(&d, 0); a += r.0; b += r.1; }
            Ok(format!("{} MB cleared{}", a / 1_048_576, if b > 0 { format!("; {b} files are in use") } else { String::new() }))
        }).await.map_err(|e| e.to_string())?,
        "conf" => tauri::async_runtime::spawn_blocking(move || {
            let c = ue(&g).and_then(|x| ue_conf(&x.0)).ok_or("No settings found for this game")?;
            let to = c.with_file_name(format!("{} kept {}", c.file_name().unwrap_or_default().to_string_lossy(), chrono::Local::now().format("%Y-%m-%d %H%M%S")));
            std::fs::rename(&c, &to).map_err(|_| "The settings are in use: close the game first".to_string())?;
            Ok(format!("The game starts with its standard settings. Your old ones are kept in “{}”", to.file_name().unwrap_or_default().to_string_lossy()))
        }).await.map_err(|e| e.to_string())?,
        "folder" => { app.opener().open_path(g.dir.display().to_string(), None::<&str>).map_err(|e| e.to_string())?; Ok(String::new()) }
        _ => Err("Unknown".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn compat_flags() {
        assert_eq!(with_flag("", "RUNASADMIN", true), "~ RUNASADMIN");
        assert_eq!(with_flag("~ HIGHDPIAWARE RUNASADMIN", "RUNASADMIN", false), "~ HIGHDPIAWARE");
        assert_eq!(with_flag("~ RUNASADMIN", "RUNASADMIN", false), "");
    }
    #[test]
    fn crash_advice() {
        assert!(crash_words("nvwgf2umx.dll", "c0000005", "a.exe").contains("driver"));
        assert!(crash_words("VCRUNTIME140.dll", "c0000005", "a.exe").contains("Visual C++"));
        assert!(crash_words("a.exe", "c0000005", "A.exe").contains("game itself"));
    }
    #[test]
    #[ignore] // only looks at this PC
    fn real_repair_look() {
        let on = |f| tauri::async_runtime::block_on(f);
        let v = on(rep_parts());
        for p in v["parts"].as_array().unwrap() { println!("{} {}", if p["ok"] == true { "ok     " } else { "MISSING" }, p["name"]); }
        println!("fw {} winget {}", v["fw"], v["winget"]);
        for c in tauri::async_runtime::block_on(rep_caches()).as_array().unwrap() { println!("{} {} MB open:{}", c["name"], c["size"].as_u64().unwrap() / 1048576, c["open"]); }
        let g = crate::games::installed();
        println!("{} games", g.len());
        for x in g.iter().take(14) {
            let r = tauri::async_runtime::block_on(rep_game(x.plat.clone(), x.id.clone())).unwrap();
            println!("{} [{}] exe {} redist {} cheat {} cache {} conf {}", r["name"], r["plat"], r["exe"], r["redist"].as_array().unwrap().len(), r["cheat"], r["cache"], r["conf"]);
        }
        for c in tauri::async_runtime::block_on(rep_crashes(String::new(), String::new())).unwrap().as_array().unwrap().iter().take(4) { println!("{c}"); }
    }
}
