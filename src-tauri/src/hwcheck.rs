//! PC Monitor › HW Checker: well-known test tools (memory, CPU, graphics card, power supply, disks).
//! Nothing comes with the book: a tool is installed only when you press Install, through Windows' own
//! installer (winget, from the makers' own packages), and started only when you press Start.
//! Windows' own memory test (MdSched) needs no install.
use crate::util;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::Duration;

struct Tool { id: &'static str, winget: &'static str, dirs: &'static [&'static str], exes: &'static [&'static str], site: &'static str }
const TOOLS: &[Tool] = &[
    Tool { id: "memtest", winget: "", dirs: &[], exes: &[], site: "https://www.memtest86.com/" },
    Tool { id: "prime95", winget: "mersenne.prime95", dirs: &["prime95", "mersenne"], exes: &["prime95.exe"], site: "https://www.mersenne.org/download/" },
    Tool { id: "furmark", winget: "Geeks3D.FurMark.2", dirs: &["furmark", "geeks3d"], exes: &["furmark_gui.exe", "furmark.exe"], site: "https://geeks3d.com/furmark/" },
    Tool { id: "occt", winget: "OCBase.OCCT.Personal", dirs: &["occt", "ocbase"], exes: &["occt.exe"], site: "https://www.ocbase.com/" },
    Tool { id: "hwinfo", winget: "REALiX.HWiNFO", dirs: &["hwinfo"], exes: &["hwinfo64.exe", "hwinfo32.exe"], site: "https://www.hwinfo.com/download/" },
    Tool { id: "cpuz", winget: "CPUID.CPU-Z", dirs: &["cpu-z", "cpuid"], exes: &["cpuz.exe", "cpuz_x64.exe"], site: "https://www.cpuid.com/softwares/cpu-z.html" },
    Tool { id: "cdi", winget: "CrystalDewWorld.CrystalDiskInfo", dirs: &["crystaldiskinfo"], exes: &["diskinfo64.exe", "diskinfo32.exe"], site: "https://crystalmark.info/en/software/crystaldiskinfo/" },
    Tool { id: "cdm", winget: "CrystalDewWorld.CrystalDiskMark", dirs: &["crystaldiskmark"], exes: &["diskmark64.exe", "diskmark32.exe"], site: "https://crystalmark.info/en/software/crystaldiskmark/" },
];
fn tool(id: &str) -> Option<&'static Tool> {
    // the OCCT power test is OCCT itself
    let id = if id == "occtpower" { "occt" } else { id };
    TOOLS.iter().find(|t| t.id == id)
}
fn mdsched() -> PathBuf {
    PathBuf::from(std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into())).join(r"System32\MdSched.exe")
}

/// where programs live: Program Files, your own programs, winget's portable packages
fn roots() -> Vec<PathBuf> {
    let mut r = vec![];
    for v in ["ProgramFiles", "ProgramFiles(x86)", "ProgramW6432"] { if let Ok(p) = std::env::var(v) { r.push(PathBuf::from(p)); } }
    if let Some(l) = dirs::data_local_dir() { r.push(l.join("Programs")); r.push(l.join(r"Microsoft\WinGet\Packages")); }
    r.sort(); r.dedup();
    r
}
fn find_in(dir: &Path, exes: &[&str], depth: u8) -> Option<PathBuf> {
    let rd = std::fs::read_dir(dir).ok()?;
    let mut subs = vec![];
    for e in rd.flatten() {
        let p = e.path();
        let n = e.file_name().to_string_lossy().to_lowercase();
        if p.is_file() && exes.contains(&n.as_str()) { return Some(p); }
        if depth > 0 && p.is_dir() { subs.push(p); }
    }
    subs.into_iter().take(40).find_map(|s| find_in(&s, exes, depth - 1))
}
/// a folder of this tool in one of the roots (named after it), then its program inside (3 folders deep at most)
fn locate(t: &Tool) -> Option<PathBuf> {
    if t.exes.is_empty() { return None; }
    for root in roots() {
        let Ok(rd) = std::fs::read_dir(&root) else { continue };
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_lowercase();
            if e.path().is_dir() && t.dirs.iter().any(|d| n.contains(d)) {
                if let Some(p) = find_in(&e.path(), t.exes, 3) { return Some(p); }
            }
        }
    }
    // installed somewhere else: its uninstall entry knows
    reg_locate(t)
}
fn reg_locate(t: &Tool) -> Option<PathBuf> {
    use winreg::{enums::*, RegKey};
    for (hive, path) in [(HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"), (HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"), (HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall")] {
        let Ok(k) = RegKey::predef(hive).open_subkey(path) else { continue };
        for name in k.enum_keys().flatten() {
            let Ok(s) = k.open_subkey(&name) else { continue };
            let dn: String = s.get_value("DisplayName").unwrap_or_default();
            if !t.dirs.iter().any(|d| dn.to_lowercase().replace(' ', "").contains(d)) { continue; }
            let loc: String = s.get_value("InstallLocation").unwrap_or_default();
            let icon: String = s.get_value("DisplayIcon").unwrap_or_default();
            let icon = icon.split(',').next().unwrap_or("").trim_matches('"').to_string();
            for d in [PathBuf::from(loc.trim_matches('"')), Path::new(&icon).parent().map(Path::to_path_buf).unwrap_or_default()] {
                if !d.as_os_str().is_empty() && d.is_dir() { if let Some(p) = find_in(&d, t.exes, 2) { return Some(p); } }
            }
        }
    }
    None
}
fn winget() -> Option<PathBuf> {
    let p = dirs::data_local_dir()?.join(r"Microsoft\WindowsApps\winget.exe");
    p.exists().then_some(p)
}

/// every tool: installed (and where), can it be installed here
#[tauri::command]
pub async fn hw_tools() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        let mut out = serde_json::Map::new();
        for t in TOOLS {
            let p = locate(t);
            out.insert(t.id.into(), json!({ "installed": p.is_some(), "path": p.map(|p| p.display().to_string()), "can": !t.winget.is_empty() }));
        }
        out.insert("mdsched".into(), json!({ "installed": mdsched().is_file() }));
        json!({ "tools": out, "winget": winget().is_some() })
    }).await.unwrap_or(Value::Null)
}

/// the book's own motherboard check: what Windows knows of the board, its memory slots and the parts on it
#[tauri::command]
pub async fn hw_board() -> Value { tauri::async_runtime::spawn_blocking(crate::monitor::board_facts).await.unwrap_or(Value::Null) }

/// install one tool with winget (the maker's own package); Windows asks for permission itself when it needs to
#[tauri::command]
pub async fn hw_install(id: String) -> Result<Value, String> {
    let t = tool(&id).ok_or("Unknown tool")?;
    if t.winget.is_empty() { return Err("This one isn't installed through Windows — use its site".into()); }
    if let Some(p) = tauri::async_runtime::spawn_blocking(move || locate(t)).await.ok().flatten() { return Ok(json!({ "path": p.display().to_string() })); }
    let wg = winget().ok_or("Windows' installer (winget / App Installer) is missing here. Use the tool's site instead.")?;
    let run = util::hidden_cmd(&wg.display().to_string())
        .args(["install", "--id", t.winget, "--exact", "--source", "winget", "--silent", "--accept-package-agreements", "--accept-source-agreements", "--disable-interactivity"])
        .kill_on_drop(true)
        .output();
    let o = tokio::time::timeout(Duration::from_secs(900), run).await.map_err(|_| "Installing took too long".to_string())?.map_err(|e| e.to_string())?;
    if let Some(p) = tauri::async_runtime::spawn_blocking(move || locate(t)).await.ok().flatten() { return Ok(json!({ "path": p.display().to_string() })); }
    let txt = String::from_utf8_lossy(&o.stdout).to_string();
    let last = txt.lines().map(str::trim).filter(|l| !l.is_empty() && !l.chars().all(|c| "-\\|/ █▒".contains(c))).last().unwrap_or("").to_string();
    Err(if o.status.code() == Some(-1978335215) || txt.to_lowercase().contains("cancel") { "The install was declined in the Windows prompt.".into() }
        else if o.status.success() { "It was installed, but the book can't find its program. Use “Open its site” or start it from the Start menu.".into() }
        else { format!("It could not be installed. {}", last.chars().take(200).collect::<String>()) })
}

/// start a tool (Windows asks for permission itself when the tool needs it)
#[tauri::command]
pub async fn hw_run(app: tauri::AppHandle, id: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let p = if id == "mdsched" { mdsched() } else {
        let t = tool(&id).ok_or("Unknown tool")?;
        tauri::async_runtime::spawn_blocking(move || locate(t)).await.ok().flatten().ok_or("It isn't installed yet")?
    };
    if !p.is_file() { return Err("Its program wasn't found".into()); }
    app.opener().open_path(p.display().to_string(), None::<&str>).map_err(|e| e.to_string())
}

/// the tool's own site (only these makers' sites)
#[tauri::command]
pub fn hw_site(app: tauri::AppHandle, id: String) -> bool {
    let Some(t) = tool(&id) else { return false };
    crate::about::open_external_safe(&app, t.site);
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn tools_are_known() {
        assert!(tool("occtpower").is_some_and(|t| t.id == "occt"));
        assert!(tool("nope").is_none());
        for t in TOOLS { assert!(t.site.starts_with("https://")); assert!(t.exes.iter().all(|e| e.ends_with(".exe") && *e == e.to_lowercase())); }
    }
}
