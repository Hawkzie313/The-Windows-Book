//! Software › Uninstaller: take drivers and apps off the PC properly.
//! - Drivers (like DDU): the driver packages in Windows' driver store (C:\Windows\INF\oem*.inf), grouped by
//!   hardware, with the devices that use them. Removing one takes the devices off and deletes the package
//!   (pnputil), so Windows falls back to its own basic driver. "Clean the graphics driver" does all of one
//!   maker's packages, services, leftover folders and stale uninstall entries in one go.
//! - Apps: runs the app's own uninstaller, then finds what it left behind (folders in Program Files,
//!   ProgramData and AppData, Start menu shortcuts, registry keys) for you to tick and remove.
//!   Folders go to the Recycle Bin when Windows allows it; registry keys are saved to a .reg file first.
use crate::util;
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

static SCAN: Lazy<Mutex<HashMap<String, Value>>> = Lazy::new(|| Mutex::new(HashMap::new()));
fn env(k: &str) -> String { std::env::var(k).unwrap_or_default() }
fn norm(s: &str) -> String { s.chars().filter(|c| c.is_alphanumeric()).collect::<String>().to_lowercase() }

/* =================== drivers =================== */
/// [Version] Class / Provider / DriverVer of an .inf, with %strings% filled in
fn inf_info(p: &Path) -> Option<(String, String, String, String)> {
    let raw = std::fs::read(p).ok()?;
    let text = if raw.len() >= 2 && raw[0] == 0xFF && raw[1] == 0xFE {
        String::from_utf16_lossy(&raw[2..].chunks(2).map(|c| u16::from_le_bytes([c[0], *c.get(1).unwrap_or(&0)])).collect::<Vec<_>>())
    } else { String::from_utf8_lossy(&raw).to_string() };
    let mut sec = String::new();
    let mut ver: HashMap<String, String> = HashMap::new();
    let mut strs: HashMap<String, String> = HashMap::new();
    for line in text.lines() {
        let l = line.split(';').next().unwrap_or("").trim();
        if l.starts_with('[') && l.ends_with(']') { sec = l[1..l.len() - 1].trim().to_lowercase(); continue; }
        let Some((k, v)) = l.split_once('=') else { continue };
        let (k, v) = (k.trim().to_lowercase(), v.trim().trim_matches('"').to_string());
        if sec == "version" { ver.insert(k, v); } else if sec == "strings" { strs.entry(k).or_insert(v); }
    }
    let fill = |v: &str| -> String {
        let t = v.trim();
        if t.starts_with('%') && t.ends_with('%') && t.len() > 2 { strs.get(&t[1..t.len() - 1].to_lowercase()).cloned().unwrap_or_else(|| t.to_string()) } else { t.to_string() }
    };
    let class = fill(ver.get("class").map(|s| s.as_str()).unwrap_or(""));
    let prov = fill(ver.get("provider").map(|s| s.as_str()).unwrap_or(""));
    let dv = ver.get("driverver").cloned().unwrap_or_default();
    let (date, version) = dv.split_once(',').map(|(a, b)| (a.trim().to_string(), b.trim().to_string())).unwrap_or((dv.clone(), String::new()));
    Some((class, prov, version, date))
}
fn kind_of(class: &str) -> &'static str {
    match class.to_lowercase().as_str() {
        "display" => "Graphics",
        "media" | "audioendpoint" | "audioprocessingobject" => "Sound",
        "net" | "netservice" | "nettrans" | "netclient" => "Network",
        "bluetooth" => "Bluetooth",
        "usb" | "usbdevice" => "USB",
        "hidclass" | "mouse" | "keyboard" => "Mice & keyboards",
        "monitor" => "Screens",
        "camera" | "image" => "Cameras",
        "scsiadapter" | "hdc" | "diskdrive" => "Storage",
        "printer" | "printqueue" => "Printers",
        "system" | "softwarecomponent" | "extension" | "firmware" => "System & chipset",
        _ => "Other",
    }
}
#[tauri::command]
pub async fn un_drivers() -> Result<Value, String> {
    // which devices use which package (Windows' own list)
    let script = r#"$o = foreach ($d in Get-CimInstance Win32_PnPSignedDriver -ErrorAction SilentlyContinue) {
  if ("$($d.InfName)" -notlike 'oem*.inf') { continue }
  [pscustomobject]@{ inf = "$($d.InfName)".ToLower(); n = "$($d.DeviceName)"; id = "$($d.DeviceID)" }
}
@{ list = @($o) } | ConvertTo-Json -Depth 4 -Compress | Out-File -Encoding utf8 '__OUT__'"#;
    let used = crate::ps::run_ps(script, false).await.unwrap_or(json!({ "list": [] }));
    let mut devs: HashMap<String, Vec<Value>> = HashMap::new();
    for d in used["list"].as_array().cloned().unwrap_or_default() {
        if let Some(inf) = d["inf"].as_str() { devs.entry(inf.to_string()).or_default().push(json!({ "n": d["n"], "id": d["id"] })); }
    }
    let list = tauri::async_runtime::spawn_blocking(move || {
        let dir = PathBuf::from(env("SystemRoot")).join("INF");
        let mut out = vec![];
        for e in std::fs::read_dir(&dir).map(|r| r.flatten().collect::<Vec<_>>()).unwrap_or_default() {
            let n = e.file_name().to_string_lossy().to_lowercase();
            if !(n.starts_with("oem") && n.ends_with(".inf")) { continue; }
            let Some((class, prov, ver, date)) = inf_info(&e.path()) else { continue };
            let d = devs.get(&n).cloned().unwrap_or_default();
            out.push(json!({ "inf": n, "class": class, "kind": kind_of(&class), "prov": prov, "ver": ver, "date": date, "devices": d, "used": !d.is_empty() }));
        }
        out
    }).await.map_err(|e| e.to_string())?;
    let mut list = list;
    list.sort_by(|a, b| a["kind"].as_str().cmp(&b["kind"].as_str()).then(a["prov"].as_str().cmp(&b["prov"].as_str())).then(b["date"].as_str().cmp(&a["date"].as_str())));
    if let Ok(mut s) = SCAN.lock() { s.insert("drivers".into(), json!(list)); }
    Ok(json!({ "list": list }))
}

const GPU: [(&str, &str, &[&str], &[&str]); 3] = [
    ("nvidia", "(?i)nvidia",
        &[r"%ProgramFiles%\NVIDIA Corporation", r"%ProgramFiles(x86)%\NVIDIA Corporation", r"%ProgramData%\NVIDIA Corporation", r"%ProgramData%\NVIDIA", r"%LOCALAPPDATA%\NVIDIA", r"%LOCALAPPDATA%\NVIDIA Corporation", r"%APPDATA%\NVIDIA"],
        &["NVDisplay.ContainerLocalSystem", "NvContainerLocalSystem", "NvContainerNetworkService", "NVWMI", "nvagent", "FvSvc"]),
    ("amd", r"(?i)^(amd|advanced micro devices|ati)",
        &[r"%ProgramFiles%\AMD", r"%ProgramFiles(x86)%\AMD", r"%ProgramData%\AMD", r"%LOCALAPPDATA%\AMD", r"%APPDATA%\AMD", r"C:\AMD"],
        &["AMD External Events Utility", "AMD Crash Defender Service", "amdfendr", "amdfendrmgr", "AUEPLauncher", "amdlog"]),
    ("intel", r"(?i)^intel",
        &[r"%LOCALAPPDATA%\Intel\ShaderCache", r"%ProgramData%\Intel\ShaderCache"],
        &["igfxCUIService2.0.0.0", "cplspcon"]),
];
fn expand(p: &str) -> PathBuf {
    let mut s = p.to_string();
    for k in ["ProgramFiles(x86)", "ProgramFiles", "ProgramData", "LOCALAPPDATA", "APPDATA", "SystemRoot"] { s = s.replace(&format!("%{k}%"), &env(k)); }
    PathBuf::from(s)
}

/// remove driver packages (and the devices using them). gpu: "nvidia" | "amd" | "intel" cleans that maker fully.
#[tauri::command]
pub async fn un_driver_remove(infs: Vec<String>, gpu: Option<String>, block_wu: bool, restore: bool) -> Result<Value, String> {
    let list = SCAN.lock().ok().and_then(|s| s.get("drivers").cloned()).and_then(|v| v.as_array().cloned()).ok_or("Open the driver list again")?;
    let mut infs: Vec<String> = infs.into_iter().map(|s| s.to_lowercase()).filter(|s| s.starts_with("oem") && s.ends_with(".inf") && s.len() < 20 && s[3..s.len() - 4].chars().all(|c| c.is_ascii_digit())).collect();
    let (mut folders, mut services, mut prov_re) = (vec![], vec![], String::new());
    if let Some(g) = gpu.as_deref() {
        let Some((_, re, f, sv)) = GPU.iter().find(|x| x.0 == g) else { return Err("Unknown maker".into()) };
        let r = regex::Regex::new(re).map_err(|e| e.to_string())?;
        for d in &list {
            let k = d["kind"].as_str().unwrap_or("");
            let prov = d["prov"].as_str().unwrap_or("");
            // NVIDIA: the HDMI sound driver goes with it, NVIDIA Broadcast's virtual sound (another app) stays
            let broadcast = g == "nvidia" && k == "Sound" && norm(prov) != "nvidia";
            if r.is_match(prov) && !broadcast && (g != "intel" || k == "Graphics") && ["Graphics", "Sound", "System & chipset", "Other", "USB"].contains(&k) {
                if let Some(i) = d["inf"].as_str() { infs.push(i.to_string()); }
            }
        }
        folders = f.iter().map(|p| expand(p)).filter(|p| p.is_dir() && p.components().count() >= 3).map(|p| p.display().to_string()).collect();
        services = sv.iter().map(|s| s.to_string()).collect();
        prov_re = re.to_string();
    }
    infs.sort(); infs.dedup();
    if infs.is_empty() && folders.is_empty() { return Err("Nothing to remove".into()); }
    let devices: Vec<String> = list.iter().filter(|d| d["inf"].as_str().is_some_and(|i| infs.iter().any(|x| x == i)))
        .flat_map(|d| d["devices"].as_array().cloned().unwrap_or_default()).filter_map(|x| x["id"].as_str().map(String::from)).collect();
    let script = format!(r#"{}$log = New-Object System.Collections.Generic.List[string]
if ($A.restore) {{ try {{ Checkpoint-Computer -Description 'Before removing drivers (The Windows Book)' -RestorePointType MODIFY_SETTINGS -ErrorAction Stop; $log.Add('Restore point made') }} catch {{ $log.Add('No restore point: ' + $_.Exception.Message) }} }}
foreach ($s in $A.services) {{ $sv = Get-Service -Name $s -ErrorAction SilentlyContinue; if ($sv) {{ try {{ Stop-Service -Name $s -Force -ErrorAction SilentlyContinue; & sc.exe delete "$s" | Out-Null; $log.Add("Service removed: $s") }} catch {{}} }} }}
$okDev = 0; foreach ($id in $A.devices) {{ $r = & pnputil.exe /remove-device "$id" 2>&1; if ($LASTEXITCODE -eq 0) {{ $okDev++ }} }}
$okInf = 0; $bad = @()
foreach ($i in $A.infs) {{ $r = & pnputil.exe /delete-driver $i /uninstall /force 2>&1; if ($LASTEXITCODE -eq 0 -or $LASTEXITCODE -eq 3010) {{ $okInf++ }} else {{ $bad += $i }} }}
$gone = 0; foreach ($f in $A.folders) {{ if (Test-Path -LiteralPath $f) {{ Remove-Item -LiteralPath $f -Recurse -Force -ErrorAction SilentlyContinue; if (-not (Test-Path -LiteralPath $f)) {{ $gone++ }} else {{ $log.Add("Some files in use, left: $f") }} }} }}
$ue = 0
if ($A.prov) {{
  foreach ($root in 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall','HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall') {{
    foreach ($k in Get-ChildItem $root -ErrorAction SilentlyContinue) {{
      $p = Get-ItemProperty $k.PSPath -ErrorAction SilentlyContinue
      if ("$($p.Publisher)" -match $A.prov -and "$($p.DisplayName)" -match 'graphics|display|driver|physx|hd audio|control panel|frameview|usbc|nvidia app|geforce|adrenalin|radeon|amd software|install manager') {{
        $un = "$($p.UninstallString)"; $exe = ($un -replace '^"([^"]+)".*','$1') -replace '\s.*$',''
        if (-not $un -or $un -match 'msiexec' -or -not (Test-Path -LiteralPath $exe)) {{ Remove-Item $k.PSPath -Recurse -Force -ErrorAction SilentlyContinue; $ue++ }}
      }}
    }}
  }}
}}
if ($A.wu) {{ New-Item -Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate' -Force | Out-Null; Set-ItemProperty -Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate' -Name ExcludeWUDriversInQualityUpdate -Type DWord -Value 1; $log.Add('Windows Update will not install drivers') }}
@{{ ok = $true; devices = $okDev; infs = $okInf; bad = @($bad); folders = $gone; entries = $ue; log = @($log) }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'"#,
        crate::ps::arg(json!({ "infs": infs, "devices": devices, "folders": folders, "services": services, "prov": prov_re, "wu": block_wu, "restore": restore })));
    crate::ps::run_ps(&script, true).await
}
/// Windows Update installing drivers by itself: on (normal) or off
#[tauri::command]
pub async fn un_wu_drivers(allow: bool) -> Result<Value, String> {
    let script = format!("{}$p='HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate'; if ($A.allow) {{ Remove-ItemProperty -Path $p -Name ExcludeWUDriversInQualityUpdate -ErrorAction SilentlyContinue }} else {{ New-Item -Path $p -Force | Out-Null; Set-ItemProperty -Path $p -Name ExcludeWUDriversInQualityUpdate -Type DWord -Value 1 }}; @{{ ok = $true }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "allow": allow })));
    crate::ps::run_ps(&script, true).await
}
#[tauri::command]
pub fn un_state() -> Value {
    use winreg::{enums::*, RegKey};
    let wu_blocked = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(r"SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate").ok()
        .and_then(|k| k.get_value::<u32, _>("ExcludeWUDriversInQualityUpdate").ok()) == Some(1);
    let safe = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(r"SYSTEM\CurrentControlSet\Control\SafeBoot\Option").ok()
        .and_then(|k| k.get_value::<u32, _>("OptionValue").ok()).is_some();
    json!({ "wuBlocked": wu_blocked, "safeMode": safe })
}
/// Safe Mode on the next start (DDU's advice), or back to a normal start. Restarts when asked.
#[tauri::command]
pub async fn un_safe_mode(on: bool, restart: bool) -> Result<Value, String> {
    let script = format!("{}if ($A.on) {{ & bcdedit.exe /set '{{current}}' safeboot minimal | Out-Null }} else {{ & bcdedit.exe /deletevalue '{{current}}' safeboot | Out-Null }}; $ok = $LASTEXITCODE -eq 0 -or -not $A.on; if ($ok -and $A.restart) {{ & shutdown.exe /r /t 8 /c 'The Windows Book: restarting' }}; @{{ ok = $ok }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "on": on, "restart": restart })));
    crate::ps::run_ps(&script, true).await
}

/* =================== apps =================== */
#[tauri::command]
pub async fn un_apps() -> Value {
    let list = tauri::async_runtime::spawn_blocking(crate::winx::win32_apps).await.unwrap_or_default();
    if let Ok(mut s) = SCAN.lock() { s.insert("apps".into(), json!(list)); }
    let mut l: Vec<Value> = list.iter().map(|a| json!({ "id": a["id"], "name": a["name"], "ver": a["ver"], "pub": a["pub"], "mb": a["mb"], "date": a["date"], "loc": a["loc"], "icon": a["icon"] })).collect();
    l.sort_by(|a, b| a["name"].as_str().unwrap_or("").to_lowercase().cmp(&b["name"].as_str().unwrap_or("").to_lowercase()));
    json!(l)
}
fn app_of(id: &str) -> Option<Value> {
    SCAN.lock().ok()?.get("apps")?.as_array()?.iter().find(|a| a["id"].as_str() == Some(id)).cloned()
}
#[tauri::command]
pub async fn un_app_run(id: String) -> Result<Value, String> {
    let a = app_of(&id).ok_or("Open the app list again")?;
    let cmd = a["un"].as_str().unwrap_or("").to_string();
    tauri::async_runtime::spawn_blocking(move || crate::winx::launch_uninstall_pub(&cmd)).await.map_err(|e| e.to_string())??;
    Ok(json!({ "ok": true }))
}

/// words that name an app: "Discord", "Epic Games Launcher"… never a shared folder
const SHARED: [&str; 34] = ["microsoft", "windows", "common files", "commonfiles", "packages", "temp", "programs", "startmenu", "start menu", "system32", "intel", "amd", "nvidia", "nvidiacorporation",
    "google", "mozilla", "apple", "adobe", "steam", "steamlibrary", "microsoftnet", "net", "internetexplorer", "windowsapps", "windowspowershell", "installshield", "installer", "package cache", "packagecache",
    "crashdumps", "d3dscache", "connecteddevicesplatform", "comms", "virtualstore"];
fn names(a: &Value) -> Vec<String> {
    let n = a["name"].as_str().unwrap_or("");
    // drop versions, bitness and editions: "7-Zip 24.08 (x64)" → "7-Zip"
    let re = regex::Regex::new(r"(?i)\s*(\(.*?\)|\bv?\d+(\.\d+)+\S*|\bx64\b|\bx86\b|\b64-bit\b|\b32-bit\b|\bversion\b.*$)").unwrap();
    let base = re.replace_all(n, "").trim().to_string();
    let mut v = vec![norm(n), norm(&base)];
    let words: Vec<&str> = base.split_whitespace().collect();
    if words.len() >= 2 { v.push(norm(&words[..2].join(""))); }
    if let Some(loc) = Path::new(a["loc"].as_str().unwrap_or("")).file_name() { v.push(norm(&loc.to_string_lossy())); }
    v.retain(|x| x.len() >= 3 && !SHARED.contains(&x.as_str()));
    v.sort(); v.dedup();
    v
}
fn dir_size(p: &Path, budget: &mut u32) -> (u64, u64) {
    let (mut s, mut n) = (0u64, 0u64);
    let Ok(rd) = std::fs::read_dir(p) else { return (0, 0) };
    for e in rd.flatten() {
        if *budget == 0 { break; }
        *budget -= 1;
        let Ok(m) = std::fs::symlink_metadata(e.path()) else { continue };
        if m.is_symlink() { continue; }
        if m.is_dir() { let (a, b) = dir_size(&e.path(), budget); s += a; n += b; } else { s += m.len(); n += 1; }
    }
    (s, n)
}
fn allowed_root(p: &Path) -> bool {
    let low = p.display().to_string().to_lowercase();
    let roots: Vec<String> = ["ProgramFiles", "ProgramFiles(x86)", "ProgramData", "APPDATA", "LOCALAPPDATA"].iter().map(|k| env(k).to_lowercase()).filter(|x| !x.is_empty())
        .chain([format!("{}\\appdata\\locallow", env("USERPROFILE").to_lowercase()), format!("{}\\documents", env("USERPROFILE").to_lowercase())]).collect();
    p.is_absolute() && p.components().count() >= 3 && !low.contains("..") && roots.iter().any(|r| low.starts_with(&format!("{r}\\")))
        && !SHARED.contains(&norm(&p.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default()).as_str())
}
#[tauri::command]
pub async fn un_leftovers(id: String) -> Result<Value, String> {
    let a = app_of(&id).ok_or("Open the app list again")?;
    let items = tauri::async_runtime::spawn_blocking(move || {
        use winreg::{enums::*, RegKey};
        let want = names(&a);
        let publ = norm(a["pub"].as_str().unwrap_or(""));
        let hit = |s: &str| { let n = norm(s); !n.is_empty() && want.iter().any(|w| n == *w || (w.len() >= 5 && n.starts_with(w.as_str()) && n.len() <= w.len() + 6)) };
        let mut out: Vec<Value> = vec![];
        let mut add_dir = |p: PathBuf, why: &str| {
            if !p.is_dir() || !allowed_root(&p) { return; }
            let ps = p.display().to_string();
            if out.iter().any(|x| x["path"].as_str().is_some_and(|y| ps.to_lowercase().starts_with(&y.to_lowercase()))) { return; }
            let mut budget = 200_000;
            let (size, files) = dir_size(&p, &mut budget);
            out.push(json!({ "id": crate::winx::short_id(&ps), "type": "folder", "path": ps, "size": size, "files": files, "why": why, "on": true }));
        };
        // where it was installed
        let loc = PathBuf::from(a["loc"].as_str().unwrap_or(""));
        if loc.is_absolute() { add_dir(loc, "Where it was installed"); }
        let roots = [("ProgramFiles", "Program Files"), ("ProgramFiles(x86)", "Program Files (x86)"), ("ProgramData", "ProgramData"), ("APPDATA", "AppData (Roaming)"), ("LOCALAPPDATA", "AppData (Local)")];
        let mut bases: Vec<(PathBuf, String)> = roots.iter().map(|(k, n)| (PathBuf::from(env(k)), n.to_string())).filter(|(p, _)| p.is_dir()).collect();
        bases.push((PathBuf::from(env("USERPROFILE")).join(r"AppData\LocalLow"), "AppData (LocalLow)".into()));
        for (b, label) in &bases {
            for e in std::fs::read_dir(b).map(|r| r.flatten().collect::<Vec<_>>()).unwrap_or_default() {
                let n = e.file_name().to_string_lossy().to_string();
                if hit(&n) { add_dir(e.path(), label); continue; }
                // Publisher\App
                if !publ.is_empty() && norm(&n) == publ && e.path().is_dir() {
                    for s in std::fs::read_dir(e.path()).map(|r| r.flatten().collect::<Vec<_>>()).unwrap_or_default() {
                        if hit(&s.file_name().to_string_lossy()) { add_dir(s.path(), label); }
                    }
                }
            }
        }
        // Start menu shortcuts
        for sm in [PathBuf::from(env("APPDATA")).join(r"Microsoft\Windows\Start Menu\Programs"), PathBuf::from(env("ProgramData")).join(r"Microsoft\Windows\Start Menu\Programs")] {
            for e in std::fs::read_dir(&sm).map(|r| r.flatten().collect::<Vec<_>>()).unwrap_or_default() {
                let n = e.file_name().to_string_lossy().to_string();
                let stem = n.trim_end_matches(".lnk");
                if !hit(stem) { continue; }
                let p = e.path(); let ps = p.display().to_string();
                if p.is_dir() { out.push(json!({ "id": crate::winx::short_id(&ps), "type": "folder", "path": ps, "size": 0, "files": 0, "why": "Start menu", "on": true })); }
                else if n.ends_with(".lnk") { out.push(json!({ "id": crate::winx::short_id(&ps), "type": "file", "path": ps, "size": p.metadata().map(|m| m.len()).unwrap_or(0), "files": 1, "why": "Start menu shortcut", "on": true })); }
            }
        }
        // registry: Software\App and Software\Publisher\App
        for (hive, hn) in [(HKEY_CURRENT_USER, "HKCU"), (HKEY_LOCAL_MACHINE, "HKLM")] {
            for base in [r"SOFTWARE", r"SOFTWARE\WOW6432Node"] {
                if hn == "HKCU" && base.contains("WOW") { continue; }
                let Ok(k) = RegKey::predef(hive).open_subkey_with_flags(base, KEY_READ) else { continue };
                for n in k.enum_keys().flatten() {
                    let nn = norm(&n);
                    if SHARED.contains(&nn.as_str()) || ["classes", "policies", "clients", "registeredapplications", "wow6432node"].contains(&nn.as_str()) { continue; }
                    if hit(&n) { let p = format!(r"{hn}\{base}\{n}"); out.push(json!({ "id": crate::winx::short_id(&p), "type": "reg", "path": p, "size": 0, "files": 0, "why": "Settings in the registry", "on": true })); continue; }
                    if !publ.is_empty() && nn == publ {
                        if let Ok(pk) = k.open_subkey_with_flags(&n, KEY_READ) {
                            for s in pk.enum_keys().flatten() {
                                if hit(&s) { let p = format!(r"{hn}\{base}\{n}\{s}"); out.push(json!({ "id": crate::winx::short_id(&p), "type": "reg", "path": p, "size": 0, "files": 0, "why": "Settings in the registry", "on": true })); }
                            }
                        }
                    }
                }
            }
        }
        // its own uninstall entry, when the uninstaller left it behind (or there is no uninstaller any more)
        let un = a["un"].as_str().unwrap_or("");
        for (hive, hn, path) in [(HKEY_LOCAL_MACHINE, "HKLM", r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"), (HKEY_LOCAL_MACHINE, "HKLM", r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"), (HKEY_CURRENT_USER, "HKCU", r"Software\Microsoft\Windows\CurrentVersion\Uninstall")] {
            let Ok(k) = RegKey::predef(hive).open_subkey_with_flags(path, KEY_READ) else { continue };
            for n in k.enum_keys().flatten() {
                let Ok(sk) = k.open_subkey_with_flags(&n, KEY_READ) else { continue };
                if sk.get_value::<String, _>("DisplayName").ok().as_deref() == a["name"].as_str() && sk.get_value::<String, _>("UninstallString").ok().as_deref() == Some(un) {
                    let p = format!(r"{hn}\{path}\{n}");
                    out.push(json!({ "id": crate::winx::short_id(&p), "type": "reg", "path": p, "size": 0, "files": 0, "why": "Its entry in Installed apps", "on": false }));
                }
            }
        }
        out
    }).await.map_err(|e| e.to_string())?;
    if let Ok(mut s) = SCAN.lock() { s.insert(format!("left:{id}"), json!(items)); }
    Ok(json!({ "items": items }))
}
/// remove what was ticked: folders and shortcuts to the Recycle Bin (or deleted with admin when Windows won't),
/// registry keys saved to a .reg file in the book's folder first, then deleted
#[tauri::command]
pub async fn un_clean(id: String, ids: Vec<String>) -> Result<Value, String> {
    let all = SCAN.lock().ok().and_then(|s| s.get(&format!("left:{id}")).cloned()).and_then(|v| v.as_array().cloned()).ok_or("Look for leftovers again")?;
    let pick: Vec<Value> = all.into_iter().filter(|x| x["id"].as_str().is_some_and(|i| ids.iter().any(|y| y == i))).collect();
    if pick.is_empty() { return Err("Nothing ticked".into()); }
    let name = app_of(&id).and_then(|a| a["name"].as_str().map(String::from)).unwrap_or_else(|| "app".into());
    let backup_dir = util::data_dir().join("uninstall-backups");
    let _ = std::fs::create_dir_all(&backup_dir);
    let safe_name: String = name.chars().filter(|c| c.is_alphanumeric() || *c == ' ').take(60).collect();
    let stamp = chrono::Local::now().format("%Y-%m-%d %H-%M").to_string();
    let (mut files_done, mut reg_done, mut admin_paths, mut admin_keys, mut backups) = (0, 0, vec![], vec![], vec![]);
    for (i, it) in pick.iter().enumerate() {
        let p = it["path"].as_str().unwrap_or("").to_string();
        match it["type"].as_str() {
            Some("folder") | Some("file") => {
                let pb = PathBuf::from(&p);
                let ok_place = allowed_root(&pb) || p.to_lowercase().contains(r"\start menu\programs\");
                if !ok_place { continue; }
                if crate::files::recycle(&[pb.clone()]).is_ok() && !pb.exists() { files_done += 1; } else { admin_paths.push(p); }
            }
            Some("reg") => {
                let full = p.replacen("HKCU\\", "HKEY_CURRENT_USER\\", 1).replacen("HKLM\\", "HKEY_LOCAL_MACHINE\\", 1);
                let file = backup_dir.join(format!("{stamp} {safe_name} {}.reg", i + 1));
                let _ = util::hidden_cmd("reg.exe").args(["export", &full, &file.display().to_string(), "/y"]).output().await;
                if file.is_file() { backups.push(file.display().to_string()); }
                if p.starts_with("HKCU\\") {
                    use winreg::{enums::*, RegKey};
                    let sub = &p[5..];
                    if RegKey::predef(HKEY_CURRENT_USER).delete_subkey_all(sub).is_ok() { reg_done += 1; } else { admin_keys.push(full); }
                } else { admin_keys.push(full); }
            }
            _ => {}
        }
    }
    let mut admin_note = String::new();
    if !admin_paths.is_empty() || !admin_keys.is_empty() {
        let script = format!(r#"{}$f = 0; $r = 0
foreach ($p in $A.paths) {{ Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue; if (-not (Test-Path -LiteralPath $p)) {{ $f++ }} }}
foreach ($k in $A.keys) {{ Remove-Item -LiteralPath ('Registry::' + $k) -Recurse -Force -ErrorAction SilentlyContinue; if (-not (Test-Path -LiteralPath ('Registry::' + $k))) {{ $r++ }} }}
@{{ f = $f; r = $r }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'"#, crate::ps::arg(json!({ "paths": admin_paths, "keys": admin_keys })));
        match crate::ps::run_ps(&script, true).await {
            Ok(v) => { files_done += v["f"].as_u64().unwrap_or(0) as usize; reg_done += v["r"].as_u64().unwrap_or(0) as usize; }
            Err(e) => admin_note = e,
        }
    }
    Ok(json!({ "files": files_done, "keys": reg_done, "backups": backups, "backupDir": backup_dir.display().to_string(), "note": admin_note }))
}
#[tauri::command]
pub fn un_open_backups(app: tauri::AppHandle) -> bool {
    use tauri_plugin_opener::OpenerExt;
    let d = util::data_dir().join("uninstall-backups");
    let _ = std::fs::create_dir_all(&d);
    app.opener().open_path(d.display().to_string(), None::<&str>).is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn app_names() {
        let a = json!({ "name": "7-Zip 24.08 (x64)", "pub": "Igor Pavlov", "loc": "C:\\Program Files\\7-Zip" });
        let n = names(&a);
        assert!(n.contains(&"7zip".to_string()));
        assert!(!n.iter().any(|x| x == "microsoft"));
        assert!(!allowed_root(Path::new("C:\\")));
        assert!(!allowed_root(&PathBuf::from(env("ProgramFiles")).join("Common Files")));
        assert!(allowed_root(&PathBuf::from(env("ProgramFiles")).join("SomeApp")));
    }
    /// cargo test --lib live_infs -- --ignored --nocapture   (reads only)
    #[test]
    #[ignore]
    fn live_infs() {
        let dir = PathBuf::from(env("SystemRoot")).join("INF");
        let mut n = 0;
        for e in std::fs::read_dir(&dir).unwrap().flatten() {
            let f = e.file_name().to_string_lossy().to_lowercase();
            if !(f.starts_with("oem") && f.ends_with(".inf")) { continue; }
            n += 1;
            if let Some((c, p, v, d)) = inf_info(&e.path()) { if n <= 400 && (kind_of(&c) == "Graphics" || kind_of(&c) == "Sound") { println!("{f}: {c} [{}] {p} {v} {d}", kind_of(&c)); } }
        }
        println!("{n} packages");
        let apps = crate::winx::win32_apps();
        for a in apps.iter().take(6) { println!("{} -> {:?}", a["name"], names(a)); }
    }
    #[test]
    fn inf_kinds() {
        assert_eq!(kind_of("Display"), "Graphics");
        assert_eq!(kind_of("MEDIA"), "Sound");
    }
}
