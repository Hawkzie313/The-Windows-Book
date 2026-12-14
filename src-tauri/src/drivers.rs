//! Hardware → Drivers: the drivers your parts use, and newer ones.
//! - which driver each device uses: read from Windows (Win32_PnPSignedDriver), on this PC only
//! - newer drivers Microsoft has for this PC: Windows Update's own driver search (and install, with permission)
//! - the newest NVIDIA GeForce driver: NVIDIA's public driver lookup (https)
//! - the makers' own software (G HUB, iCUE, Synapse…): installed version from Windows, newer version from winget
//! Links open only on the makers' own sites.
use serde_json::{json, Value};

fn ps_err(e: String) -> String { crate::ps::explain(&e) }

/// the drivers of the parts that matter (graphics, sound, network, chipset, storage, screens, mice/keyboards with their own driver…)
#[tauri::command]
pub async fn drv_devices() -> Result<Value, String> {
    let script = r#"$keep = 'DISPLAY','MEDIA','NET','BLUETOOTH','MONITOR','CAMERA','IMAGE','SCSIADAPTER','HDC','SYSTEM','HIDCLASS','MOUSE','KEYBOARD','USB','SOFTWARECOMPONENT'
$o = foreach ($d in Get-CimInstance Win32_PnPSignedDriver -ErrorAction SilentlyContinue) {
  if (-not $d.DeviceName -or $keep -notcontains $d.DeviceClass) { continue }
  $prov = "$($d.DriverProviderName)"
  # the long tail of Windows' own generic drivers (USB hubs, HID, PCI bridges…) is left out
  if ($d.DeviceClass -in 'SYSTEM','USB','HIDCLASS','MOUSE','KEYBOARD','HDC','SOFTWARECOMPONENT' -and $prov -match '^(Microsoft|\(Standard)') { continue }
  if ($prov -match '^Microsoft' -and $d.DeviceName -match 'WAN Miniport|Kernel Debug|Streaming Service Proxy|Teredo|6to4|ISATAP|Wi-Fi Direct Virtual|Hosted Network') { continue }
  if ($d.DeviceClass -eq 'SYSTEM' -and $d.DeviceName -notmatch 'chipset|SMBus|PSP|GPIO|Management Engine|Serial IO|PCI Express|Platform|I2C|Thermal|Power|Dynamic Tuning|Host Bridge|Ryzen|AMD|Intel') { continue }
  $dt = ''; if ($d.DriverDate) { try { $dt = ([datetime]$d.DriverDate).ToString('yyyy-MM-dd') } catch {} }
  [pscustomobject]@{ n = "$($d.DeviceName)"; c = "$($d.DeviceClass)"; m = "$($d.Manufacturer)"; p = $prov; v = "$($d.DriverVersion)"; d = $dt; inf = "$($d.InfName)"; hw = "$($d.HardWareID)" }
}
@{ list = @($o) } | ConvertTo-Json -Depth 4 -Compress | Out-File -Encoding utf8 '__OUT__'"#;
    let v = crate::ps::run_ps(script, false).await.map_err(ps_err)?;
    let mut seen = std::collections::HashSet::new();
    let list: Vec<Value> = v["list"].as_array().cloned().unwrap_or_default().into_iter().filter(|d| {
        let k = format!("{}|{}", d["n"].as_str().unwrap_or(""), d["v"].as_str().unwrap_or(""));
        seen.insert(k)
    }).take(400).map(|d| {
        let s = |k: &str| d[k].as_str().unwrap_or("").chars().take(160).collect::<String>();
        json!({ "n": s("n"), "c": s("c"), "m": s("m"), "p": s("p"), "v": s("v"), "d": s("d"), "inf": s("inf"), "hw": s("hw") })
    }).collect();
    Ok(json!({ "list": list }))
}

/// Windows Update's driver search: newer drivers Microsoft has for the devices in this PC (takes up to a minute or two)
#[tauri::command]
pub async fn drv_wu() -> Result<Value, String> {
    let _g = crate::util::single("drv-wu").map_err(|_| "Already looking".to_string())?;
    let script = r#"$s = New-Object -ComObject Microsoft.Update.Session
$s.ClientApplicationID = 'The Windows Book'
$q = $s.CreateUpdateSearcher()
$r = $q.Search("IsInstalled=0 and Type='Driver' and IsHidden=0")
$o = foreach ($u in $r.Updates) {
  $dt = ''; try { $dt = ([datetime]$u.DriverVerDate).ToString('yyyy-MM-dd') } catch {}
  [pscustomobject]@{ id = "$($u.Identity.UpdateID)"; t = "$($u.Title)"; m = "$($u.DriverManufacturer)"; model = "$($u.DriverModel)"; c = "$($u.DriverClass)"; d = $dt; size = [double]$u.MaxDownloadSize; hw = "$($u.DriverHardwareID)" }
}
@{ list = @($o) } | ConvertTo-Json -Depth 4 -Compress | Out-File -Encoding utf8 '__OUT__'"#;
    let v = crate::ps::run_ps(script, false).await.map_err(ps_err)?;
    let list: Vec<Value> = v["list"].as_array().cloned().unwrap_or_default().into_iter().take(100).filter_map(|u| {
        let id = u["id"].as_str()?.to_string();
        if id.len() != 36 || !id.chars().all(|c| c.is_ascii_hexdigit() || c == '-') { return None; }
        let s = |k: &str| u[k].as_str().unwrap_or("").chars().take(200).collect::<String>();
        Some(json!({ "id": id, "t": s("t"), "m": s("m"), "model": s("model"), "c": s("c"), "d": s("d"), "size": u["size"].as_f64().unwrap_or(0.0), "hw": s("hw") }))
    }).collect();
    Ok(json!({ "list": list, "at": crate::util::now_ms() }))
}

/// download and install the chosen Windows Update drivers (Windows asks for permission)
#[tauri::command]
pub async fn drv_wu_install(ids: Vec<String>) -> Result<Value, String> {
    let ids: Vec<String> = ids.into_iter().filter(|id| id.len() == 36 && id.chars().all(|c| c.is_ascii_hexdigit() || c == '-')).take(50).collect();
    if ids.is_empty() { return Err("Nothing chosen".into()); }
    let _g = crate::util::single("drv-wu").map_err(|_| "Windows Update is busy — try again in a moment".to_string())?;
    let script = format!(r#"{}$s = New-Object -ComObject Microsoft.Update.Session
$s.ClientApplicationID = 'The Windows Book'
$r = $s.CreateUpdateSearcher().Search("IsInstalled=0 and Type='Driver' and IsHidden=0")
$c = New-Object -ComObject Microsoft.Update.UpdateColl
foreach ($u in $r.Updates) {{ if ($A.ids -contains $u.Identity.UpdateID) {{ if (-not $u.EulaAccepted) {{ $u.AcceptEula() }}; [void]$c.Add($u) }} }}
if ($c.Count -eq 0) {{ @{{ done = 0; reboot = $false; msg = 'Already installed' }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'; exit }}
$dl = $s.CreateUpdateDownloader(); $dl.Updates = $c; [void]$dl.Download()
$in = $s.CreateUpdateInstaller(); $in.Updates = $c; $res = $in.Install()
$ok = 0; for ($i = 0; $i -lt $c.Count; $i++) {{ if ($res.GetUpdateResult($i).ResultCode -eq 2) {{ $ok++ }} }}
@{{ done = $ok; total = $c.Count; reboot = [bool]$res.RebootRequired }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'"#, crate::ps::arg(json!({ "ids": ids })));
    crate::ps::run_ps(&script, true).await.map_err(ps_err)
}

/// the newest NVIDIA GeForce Game Ready driver (desktop and laptop GeForce cards share it)
#[tauri::command]
pub async fn drv_nvidia() -> Result<Value, String> {
    let url = "https://gfwsl.geforce.com/services_toolkit/services/com/nvidia/services/AjaxDriverService.php?func=DriverManualLookup&psid=120&pfid=929&osID=57&languageCode=1033&isWHQL=1&dch=1&sort1=0&numberOfResults=1";
    let v = crate::util::get_json(url, 2_000_000).await?;
    let d = &v["IDS"][0]["downloadInfo"];
    let ver = d["Version"].as_str().unwrap_or("").to_string();
    if ver.is_empty() || !ver.chars().all(|c| c.is_ascii_digit() || c == '.') { return Err("NVIDIA gave no driver".into()); }
    let dl = d["DownloadURL"].as_str().unwrap_or("");
    let ok_dl = dl.starts_with("https://us.download.nvidia.com/") || dl.starts_with("https://international.download.nvidia.com/");
    let det = d["DetailsURL"].as_str().unwrap_or("");
    let name = urlencoding_decode(d["Name"].as_str().unwrap_or("GeForce Game Ready Driver"));
    Ok(json!({ "version": ver, "date": d["ReleaseDateTime"].as_str().unwrap_or(""), "name": name, "size": d["DownloadURLFileSize"].as_str().unwrap_or(""),
        "url": if ok_dl { dl } else { "" }, "details": if det.starts_with("https://www.nvidia.com/") { det } else { "" } }))
}
fn urlencoding_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(h) = u8::from_str_radix(&s[i + 1..i + 3], 16) { out.push(h); i += 3; continue; }
        }
        out.push(b[i]); i += 1;
    }
    String::from_utf8_lossy(&out).chars().take(120).collect()
}

/// installed programs (name, version, maker) and winget's list of newer versions;
/// `located`: programs you pointed the book to yourself (Locate software) — their version now, or gone
#[tauri::command]
pub async fn drv_apps(located: Option<Vec<String>>) -> Value {
    let apps = tauri::async_runtime::spawn_blocking(|| crate::winx::win32_apps()).await.unwrap_or_default();
    let list: Vec<Value> = apps.iter().map(|a| json!({ "name": a["name"], "ver": a["ver"], "pub": a["pub"] })).collect();
    let paths: Vec<String> = located.unwrap_or_default().into_iter().filter(|p| is_exe(p)).take(60).collect();
    let vers = if paths.is_empty() { Value::Null } else { versions(&paths).await };
    let located: Vec<Value> = paths.iter().map(|p| json!({ "path": p, "ok": std::path::Path::new(p).is_file(), "ver": vers[p].as_str().unwrap_or("") })).collect();
    json!({ "apps": list, "winget": crate::notify::winget_available(), "located": located })
}
fn is_exe(p: &str) -> bool {
    let p = std::path::Path::new(p);
    p.is_absolute() && p.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe"))
}
/// the version written inside programs (as in Properties → Details)
async fn versions(paths: &[String]) -> Value {
    let script = format!(r#"{}$o = @{{}}; foreach ($p in $A.p) {{ try {{ $v = (Get-Item -LiteralPath $p -ErrorAction Stop).VersionInfo; $o[$p] = "$(if ($v.ProductVersion) {{ $v.ProductVersion }} else {{ $v.FileVersion }})".Trim() }} catch {{ $o[$p] = '' }} }}
$o | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'"#, crate::ps::arg(json!({ "p": paths })));
    crate::ps::run_ps(&script, false).await.unwrap_or(Value::Null)
}
/// Locate software: you choose the maker's program (.exe) yourself when the book doesn't find it
#[tauri::command]
pub async fn drv_locate(app: tauri::AppHandle, name: String) -> Result<Value, String> {
    use tauri_plugin_dialog::DialogExt;
    let _g = crate::util::single("dialog")?;
    let title: String = format!("Where is {}? Choose its program (.exe)", name.chars().filter(|c| !c.is_control()).take(60).collect::<String>());
    let d = app.dialog().file().set_title(title).add_filter("Programs", &["exe"]);
    let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(Value::Null) };
    let ps = p.display().to_string();
    if !is_exe(&ps) || !p.is_file() { return Err("Choose a program (.exe)".into()); }
    let v = versions(std::slice::from_ref(&ps)).await;
    Ok(json!({ "path": ps, "ver": v[&ps].as_str().unwrap_or("") }))
}
/// open a program you located yourself
#[tauri::command]
pub fn drv_run(app: tauri::AppHandle, path: String) -> bool {
    use tauri_plugin_opener::OpenerExt;
    is_exe(&path) && std::path::Path::new(&path).is_file() && app.opener().open_path(path, None::<&str>).is_ok()
}

const HOSTS: [&str; 52] = ["www.nvidia.com", "us.download.nvidia.com", "international.download.nvidia.com", "www.amd.com", "www.intel.com", "www.asus.com", "rog.asus.com",
    "www.msi.com", "www.gigabyte.com", "www.asrock.com", "www.logitechg.com", "www.logitech.com", "www.razer.com", "www.corsair.com", "steelseries.com", "hyperx.com",
    "www.gloriousgaming.com", "www.turtlebeach.com", "wooting.io", "nzxt.com", "lian-li.com", "www.elgato.com", "www.samsung.com", "semiconductor.samsung.com", "www.lg.com",
    "www.dell.com", "www.benq.com", "www.coolermaster.com", "www.deepcool.com", "www.thermaltake.com", "www.kingston.com", "www.westerndigital.com", "www.crucial.com",
    "www.seagate.com", "www.gskill.com", "www.creative.com", "www.epos.com", "www.jabra.com", "support.thrustmaster.com", "www.fanatec.com", "www.realtek.com",
    "launcher.keychron.com", "www.aoc.com", "www.acer.com", "apps.microsoft.com", "controller.dl.playstation.net", "www.8bitdo.com", "downloads.focusrite.com",
    "rode.com", "www.shure.com", "www.trust.com", "duckduckgo.com"];
/// open a maker's driver or software page (only the makers' own sites)
#[tauri::command]
pub fn drv_open(app: tauri::AppHandle, url: String) -> bool {
    let Ok(u) = url::Url::parse(&url) else { return false };
    if u.scheme() != "https" || !u.host_str().is_some_and(|h| HOSTS.contains(&h)) { return false; }
    crate::about::open_external_safe(&app, u.as_str());
    true
}
