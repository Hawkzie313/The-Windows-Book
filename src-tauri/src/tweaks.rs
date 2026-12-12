//! Advanced tweaks engine. (Rust port of tweaks.js)
//! - Reads the real state of every tweak from Windows
//! - Applies changes: normal ones directly, admin ones in ONE elevated PowerShell (one UAC prompt)
//! - Saves the original values first, so "off" puts them back
//!
//! The list of tweaks is compiled in (build.rs turns src/tweaks-def.js into JSON).
//! The page only sends a tweak id and true/false; every script is built here.

use crate::{ps, util};
use once_cell::sync::Lazy;
use serde_json::{json, Map, Value};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

static DEFS: Lazy<Vec<Value>> =
    Lazy::new(|| serde_json::from_str(include_str!(concat!(env!("OUT_DIR"), "/tweaks.json"))).unwrap_or_default());
pub const PRELUDE: &str = include_str!("../ps/tw_prelude.ps1");

fn by_id(id: &str) -> Option<&'static Value> {
    DEFS.iter().find(|t| t["id"].as_str() == Some(id))
}
fn s<'a>(v: &'a Value, k: &str) -> &'a str {
    v.get(k).and_then(Value::as_str).unwrap_or("")
}
fn kind(t: &Value) -> &str {
    s(t, "kind")
}
/// one or more Store package names (e.g. Teams: MSTeams + MicrosoftTeams)
fn appx_names(t: &Value) -> Vec<String> {
    match &t["appx"] {
        Value::String(x) => vec![x.clone()],
        Value::Array(a) => a.iter().filter_map(Value::as_str).map(String::from).collect(),
        _ => vec![],
    }
}
fn admin(t: &Value) -> bool {
    t.get("admin").and_then(Value::as_bool).unwrap_or(false)
}

/// PowerShell single-quoted string
pub fn q(x: &str) -> String {
    format!("'{}'", x.replace('\'', "''"))
}
/// JavaScript's String(x)
fn js_string(v: &Value) -> String {
    match v {
        Value::String(x) => x.clone(),
        Value::Null => "null".into(),
        Value::Number(n) => num_text(n.as_f64().unwrap_or(f64::NAN)),
        other => other.to_string(),
    }
}
fn num_text(f: f64) -> String {
    if f.is_finite() && f.fract() == 0.0 && f.abs() < 1e15 { format!("{}", f as i64) } else { format!("{f}") }
}
fn as_num(v: &Value) -> Option<f64> {
    match v {
        Value::Number(n) => n.as_f64(),
        Value::String(x) => x.trim().parse::<f64>().ok(),
        Value::Bool(b) => Some(if *b { 1.0 } else { 0.0 }),
        _ => None,
    }
}
fn val(v: &Value, typ: &str) -> String {
    if typ == "String" { q(&js_string(v)) } else { format!("({})", num_text(as_num(v).unwrap_or(f64::NAN))) }
}

fn check_expr(t: &Value) -> Option<String> {
    match kind(t) {
        "reg" => Some(
            t["reg"].as_array()?.iter()
                .map(|x| format!("((\"\" + (RegGet {} {})) -eq {})", q(s(x, "path")), q(s(x, "name")), q(&js_string(&x["on"]))))
                .collect::<Vec<_>>().join(" -and "),
        ),
        "service" => Some(format!("((Get-Service -Name {} -ErrorAction Stop).StartType -eq {})", q(s(&t["service"], "name")), q(s(&t["service"], "on")))),
        "appx" => {
            let mut c = appx_names(t).iter().map(|n| format!("(-not ($apps -contains {}))", q(n))).collect::<Vec<_>>().join(" -and ");
            if let Some(x) = t.get("alsoCheck").and_then(Value::as_str) { c = format!("{c} -and ({x})"); }
            Some(c)
        }
        "custom" => Some(format!("({})", s(t, "check"))),
        _ => None,
    }
}

pub fn state_script() -> String {
    let mut sc = format!("{PRELUDE}$st = @{{}}\n$apps = @((Get-AppxPackage -ErrorAction SilentlyContinue).Name)\n");
    for t in DEFS.iter() {
        let Some(c) = check_expr(t) else { continue };
        let id = q(s(t, "id"));
        sc += &format!("try {{ if ({c}) {{ $st[{id}] = 'on' }} else {{ $st[{id}] = 'off' }} }} catch {{ $st[{id}] = 'na' }}\n");
    }
    sc += "$st | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'\n";
    sc
}

/// body of one change (on = true/false); fills $b with the original values
fn change_body(t: &Value, on: bool, backup: &Value) -> String {
    let empty = Value::Object(Map::new());
    let bk = backup.get(s(t, "id")).filter(|v| v.is_object()).unwrap_or(&empty);
    match kind(t) {
        "reg" => t["reg"].as_array().map(|a| a.iter().map(|x| {
            let (p, n, ty) = (s(x, "path"), s(x, "name"), s(x, "type"));
            let k = format!("{p}|{n}");
            if on {
                return format!("$b[{}] = RegGet {} {}; RegSet {} {} {} {}", q(&k), q(p), q(n), q(p), q(n), q(ty), val(&x["on"], ty));
            }
            if let Some(off) = x.get("off").filter(|v| !v.is_null()) {
                return format!("RegSet {} {} {} {}", q(p), q(n), q(ty), val(off, ty));
            }
            let saved = bk.get(&k).filter(|v| !v.is_null());
            let ok = saved.is_some_and(|v| if ty == "String" { v.as_str().is_some_and(|x| x.chars().count() < 300) } else { as_num(v).is_some_and(f64::is_finite) });
            if ok { format!("RegSet {} {} {} {}", q(p), q(n), q(ty), val(saved.unwrap(), ty)) } else { format!("RegDel {} {}", q(p), q(n)) }
        }).collect::<Vec<_>>().join("; ")).unwrap_or_default(),
        "service" => {
            let svc = &t["service"];
            let n = q(s(svc, "name"));
            let son = s(svc, "on");
            if on {
                return format!("$s = Get-Service -Name {n}; $b['svc'] = [string]$s.StartType; Stop-Service -Name {n} -Force -ErrorAction SilentlyContinue; Set-Service -Name {n} -StartupType {son}");
            }
            const SAFE: [&str; 4] = ["Automatic", "AutomaticDelayedStart", "Manual", "Disabled"];
            let was = s(bk, "svc");
            let to = if SAFE.contains(&was) && was != son { was } else { s(svc, "off") };
            format!("Set-Service -Name {n} -StartupType {to}; if ({} -eq 'Automatic') {{ Start-Service -Name {n} -ErrorAction SilentlyContinue }}", q(to))
        }
        "appx" => {
            if !on { return format!("throw {}", q(t.get("back").and_then(Value::as_str).unwrap_or("Reinstall this app from the Microsoft Store"))); }
            let names = appx_names(t).iter().map(|n| q(n)).collect::<Vec<_>>().join(", ");
            let also = t.get("also").and_then(Value::as_str).unwrap_or("");
            // 1. close it (Windows won't remove an app that is running)  2. remove it for every user,
            // and the copy Windows keeps to install for new users  3. extra steps (e.g. classic Teams)
            // 4. check every user: only say "Removed" when it really is gone, with Windows' own reason if not
            format!(r#"$names = @({names}); $err = @()
foreach ($n in $names) {{
  $pk = @(try {{ Get-AppxPackage -AllUsers -Name $n -ErrorAction Stop }} catch {{ }}) + @(Get-AppxPackage -Name $n -ErrorAction SilentlyContinue)
  foreach ($p in $pk) {{ $loc = [string]$p.InstallLocation; if ($loc) {{ Get-Process -ErrorAction SilentlyContinue | Where-Object {{ $_.Path -and $_.Path.StartsWith($loc, [StringComparison]::OrdinalIgnoreCase) }} | Stop-Process -Force -ErrorAction SilentlyContinue }} }}
  foreach ($full in @($pk | ForEach-Object {{ $_.PackageFullName }} | Select-Object -Unique)) {{
    try {{ Remove-AppxPackage -Package $full -AllUsers -ErrorAction Stop }} catch {{ try {{ Remove-AppxPackage -Package $full -ErrorAction Stop }} catch {{ $err += $_.Exception.Message }} }}
  }}
  try {{ Get-AppxProvisionedPackage -Online -ErrorAction Stop | Where-Object DisplayName -eq $n | ForEach-Object {{ Remove-AppxProvisionedPackage -Online -PackageName $_.PackageName -ErrorAction SilentlyContinue | Out-Null }} }} catch {{ }}
}}
{also}
$left = @(foreach ($n in $names) {{ Get-AppxPackage -Name $n -ErrorAction SilentlyContinue; @(try {{ Get-AppxPackage -AllUsers -Name $n -ErrorAction Stop }} catch {{ }}) | Where-Object {{ @($_.PackageUserInformation | Where-Object {{ [string]$_.InstallState -eq 'Installed' }}).Count -gt 0 }} }})
if ($left.Count -gt 0) {{ $why = if ($err.Count) {{ ': ' + (($err[0] -split "`n")[0]).Trim() }} else {{ ' (it may be a part of Windows that cannot be removed)' }}; throw ('Windows did not remove it' + $why) }}"#)
        }
        "custom" => {
            if !on && t.get("oneway").and_then(Value::as_bool).unwrap_or(false) { return "throw 'Reinstall it from the official download page'".into(); }
            s(t, if on { "on" } else { "off" }).to_string()
        }
        _ => String::new(),
    }
}

fn ops_script(list: &[(String, bool)], backup: &Value) -> String {
    let mut sc = PRELUDE.to_string();
    for (id, on) in list {
        let t = by_id(id).unwrap();
        let qi = q(id);
        sc += &format!("try {{ $b = @{{}}; {}; $res += [pscustomobject]@{{ id = {qi}; ok = $true; backup = $b }} }} catch {{ $res += [pscustomobject]@{{ id = {qi}; ok = $false; msg = $_.Exception.Message }} }}\n", change_body(t, *on, backup));
    }
    sc += "ConvertTo-Json -InputObject @($res) -Depth 4 -Compress | Out-File -Encoding utf8 '__OUT__'\n";
    sc
}

/* ---------- saved files ---------- */
fn read_json(name: &str, d: Value) -> Value {
    std::fs::read_to_string(util::data_file(name)).ok()
        .and_then(|x| serde_json::from_str(x.trim_start_matches('\u{feff}')).ok())
        .unwrap_or(d)
}
fn write_json(name: &str, v: &Value) {
    let _ = std::fs::write(util::data_file(name), serde_json::to_string(v).unwrap_or_default());
}
fn log(entries: Vec<Value>) {
    let mut l = read_json("tweaks-log.json", json!([])).as_array().cloned().unwrap_or_default();
    let t = util::now_ms();
    let mut new: Vec<Value> = entries.into_iter().map(|mut e| { e["t"] = json!(t); e }).collect();
    new.append(&mut l);
    new.truncate(200);
    write_json("tweaks-log.json", &Value::Array(new));
}

async fn read_state() -> Value {
    match ps::run_ps(&state_script(), false).await {
        Ok(d) => json!({ "state": d }),
        Err(e) => json!({ "error": e }),
    }
}

/* ---------- commands ---------- */
#[tauri::command]
pub async fn tw_state() -> Result<Value, String> {
    let _g = util::single("tw-state")?;
    Ok(read_state().await)
}

#[tauri::command]
pub async fn tw_apply(changes: Value) -> Result<Value, String> {
    let obj = changes.as_object().ok_or("Invalid changes")?;
    let list: Vec<(String, bool)> = obj.iter()
        .filter_map(|(id, on)| {
            let t = by_id(id)?;
            (kind(t) != "action").then_some(())?;
            on.as_bool().map(|b| (id.clone(), b))
        })
        .collect();
    let _g = util::single("tweaks")?;
    let mut backup = read_json("tweaks-backup.json", json!({}));
    if !backup.is_object() { backup = json!({}); }
    let mut results: Vec<Value> = vec![];
    // tweaks Windows refuses without admin (e.g. policy keys under HKCU\Software\Policies, which only
    // administrators may write on many PCs) are tried again in the admin run
    let denied = |r: &Value| { let m = s(r, "msg").to_lowercase(); r["ok"] == json!(false) && (m.contains("denied") || m.contains("unauthorized") || m.contains("not allowed")) };
    let mut retry: Vec<String> = vec![];
    for elevated in [false, true] {
        let group: Vec<(String, bool)> = list.iter().filter(|(id, _)| admin(by_id(id).unwrap()) == elevated || (elevated && retry.contains(id))).cloned().collect();
        if group.is_empty() { continue; }
        match ps::run_ps(&ops_script(&group, &backup), elevated).await {
            Ok(v) => {
                let a = match v { Value::Array(a) => a, other => vec![other] };
                for r in a {
                    if !elevated && denied(&r) { retry.push(s(&r, "id").to_string()); continue; }
                    results.push(r);
                }
            }
            Err(e) => results.extend(group.iter().map(|(id, _)| json!({ "id": id, "ok": false,
                "msg": if retry.contains(id) && e.contains("declined") { "Windows only lets an administrator change this setting, and the admin prompt was declined. Click it again and choose Yes.".to_string() } else { e.clone() } }))),
        }
    }
    for r in results.iter_mut() {
        if r["ok"] == json!(false) { if let Some(m) = r["msg"].as_str() { r["msg"] = json!(ps::explain(m)); } }
    }
    // keep the very first original values we saw
    for r in &results {
        let id = s(r, "id");
        let turned_on = list.iter().any(|(i, on)| i == id && *on);
        if r["ok"].as_bool() == Some(true) && turned_on && r.get("backup").is_some_and(|b| !b.is_null()) && backup.get(id).is_none() {
            backup[id] = r["backup"].clone();
        }
    }
    write_json("tweaks-backup.json", &backup);
    log(results.iter().map(|r| {
        let id = s(r, "id");
        json!({ "id": id, "on": list.iter().find(|(i, _)| i == id).map(|x| x.1), "ok": r["ok"], "msg": r.get("msg") })
    }).collect());
    let st = read_state().await;
    Ok(json!({ "results": results, "state": st.get("state").cloned().unwrap_or(Value::Null) }))
}

fn job(name: &str) -> Option<&'static str> {
    Some(match name {
        "FREE_RAM" => include_str!("../ps/job_FREE_RAM.ps1"),
        "CLEAN_TEMP" => include_str!("../ps/job_CLEAN_TEMP.ps1"),
        "CLEAN_WU" => include_str!("../ps/job_CLEAN_WU.ps1"),
        "DISM" => include_str!("../ps/job_DISM.ps1"),
        "RESTORE_POINT" => include_str!("../ps/job_RESTORE_POINT.ps1"),
        "RETRIM" => include_str!("../ps/job_RETRIM.ps1"),
        "SFC" => include_str!("../ps/job_SFC.ps1"),
        _ => return None,
    })
}

#[tauri::command]
pub async fn tw_run(id: String) -> Result<Value, String> {
    let t = by_id(&id).filter(|t| kind(t) == "action").ok_or("Unknown job")?;
    let _g = util::single("tweaks")?;
    let run = s(t, "run");
    let body = job(run).unwrap_or(run);
    let script = format!("{PRELUDE}try {{ $m = (& {{ {body} }} | Out-String).Trim(); $res = @{{ ok = $true; msg = $m }} }} catch {{ $res = @{{ ok = $false; msg = $_.Exception.Message }} }}\n$res | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'\n");
    let mut out = match ps::run_ps(&script, admin(t)).await {
        Ok(d) => d,
        Err(e) => json!({ "ok": false, "msg": e }),
    };
    if out["ok"] == json!(false) { if let Some(m) = out["msg"].as_str() { out["msg"] = json!(ps::explain(m)); } }
    log(vec![json!({ "id": id, "action": true, "ok": out.get("ok"), "msg": out.get("msg") })]);
    Ok(out)
}

#[tauri::command]
pub fn tw_log() -> Value {
    read_json("tweaks-log.json", json!([]))
}

#[tauri::command]
pub fn tw_store(app: AppHandle, id: String) {
    let Some(t) = by_id(&id) else { return };
    let u = match t.get("storeUrl").and_then(Value::as_str) {
        Some(u) if u.starts_with("ms-windows-store://") || util::https(u).is_some() => u.to_string(),
        _ => format!("ms-windows-store://search/?query={}", url::form_urlencoded::byte_serialize(s(t, "name").as_bytes()).collect::<String>()),
    };
    let _ = app.opener().open_url(u, None::<&str>);
}

#[cfg(test)]
mod debloat {
    use super::*;
    /// every app removal script parses, the state check runs, and removing an app that
    /// isn't there passes the "really gone" check (nothing on this PC is removed)
    #[test]
    #[ignore]
    fn live_debloat_scripts() {
        let mut all = String::new();
        for t in DEFS.iter().filter(|t| kind(t) == "appx") {
            all += &format!("function f_{}() {{ {} }}
", s(t, "id"), change_body(t, true, &json!({})));
        }
        let dir = std::env::temp_dir().join(format!("twb-parse-{}", util::now_ms()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("a.ps1"), &all).unwrap();
        let o = std::process::Command::new("powershell").args(["-NoProfile", "-Command",
            &format!("$e=$null; [void][Management.Automation.Language.Parser]::ParseFile('{}', [ref]$null, [ref]$e); $e | ForEach-Object {{ $_.Message + ' @ ' + $_.Extent.StartLineNumber }}", dir.join("a.ps1").display())]).output().unwrap();
        let _ = std::fs::remove_dir_all(&dir);
        let errs = String::from_utf8_lossy(&o.stdout).to_string();
        assert!(errs.trim().is_empty(), "parse errors: {errs}");
        let st = tauri::async_runtime::block_on(ps::run_ps(&state_script(), false)).unwrap();
        for t in DEFS.iter().filter(|t| kind(t) == "appx") { println!("{:40} {}", s(t, "name"), st[s(t, "id")]); }
        let fake = json!({ "id": "x", "kind": "appx", "appx": ["Twb.NotInstalled.App"] });
        let r = tauri::async_runtime::block_on(ps::run_ps(&format!("{PRELUDE}try {{ {}; $r = @{{ok=$true}} }} catch {{ $r = @{{ok=$false; msg=$_.Exception.Message}} }}
$r | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'
", change_body(&fake, true, &json!({}))), false)).unwrap();
        println!("fake removal: {r}");
        assert_eq!(r["ok"], json!(true));
    }
}

#[cfg(test)]
mod temp_job {
    use super::*;
    /// the Temp job in a throwaway folder: it must remove junk but not the book's own run folder
    #[test]
    #[ignore]
    fn live_temp_job_keeps_own_folder() {
        let root = std::env::temp_dir().join(format!("twb-test-root-{}", util::now_ms()));
        let fake_temp = root.join("Temp");
        let fake_sys = root.join("SysTemp");
        for d in [&fake_temp, &fake_sys] { std::fs::create_dir_all(d.join("junkdir")).unwrap(); std::fs::write(d.join("junk.txt"), vec![0u8; 2_000_000]).unwrap(); }
        std::env::set_var("TEMP", &fake_temp);
        std::env::set_var("TMP", &fake_temp);
        let body = job("CLEAN_TEMP").unwrap().replace(r#""$env:SystemRoot\Temp""#, &format!("'{}'", fake_sys.display()));
        let script = format!("{PRELUDE}try {{ $m = (& {{ {body} }} | Out-String).Trim(); $res = @{{ ok = $true; msg = $m }} }} catch {{ $res = @{{ ok = $false; msg = $_.Exception.Message }} }}
$res | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'
");
        let r = tauri::async_runtime::block_on(ps::run_ps(&script, false));
        println!("{r:?}");
        let left: Vec<String> = std::fs::read_dir(&fake_temp).unwrap().flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect();
        println!("left in Temp: {left:?}");
        let _ = std::fs::remove_dir_all(&root);
        assert_eq!(r.unwrap()["ok"], json!(true));
        assert!(!left.iter().any(|n| n == "junk.txt" || n == "junkdir"));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn list_and_scripts() {
        assert!(DEFS.len() > 50, "tweaks list compiled in");
        let sc = state_script();
        assert!(sc.contains("$st = @{}") && sc.contains("ConvertTo-Json"));
        // every non-action tweak gets a check and a body both ways
        for t in DEFS.iter().filter(|t| kind(t) != "action") {
            assert!(check_expr(t).is_some(), "{}", t["id"]);
            assert!(!change_body(t, true, &json!({})).is_empty(), "{}", t["id"]);
        }
        assert_eq!(val(&json!(1), "DWord"), "(1)");
        assert_eq!(val(&json!("a'b"), "String"), "'a''b'");
    }
}

#[cfg(test)]
pub fn first_on_user_reg(state: &Value) -> Option<String> {
    DEFS.iter().find(|t| kind(t) == "reg" && !admin(t) && state[s(t, "id")] == "on").map(|t| s(t, "id").to_string())
}
#[cfg(test)]
pub fn ops_for_test(id: &str) -> String {
    ops_script(&[(id.to_string(), true)], &json!({}))
}

/// finish tweaks that need it, when you say yes: restart Explorer (taskbar, Start, desktop), sign out, or restart the PC
#[tauri::command]
pub async fn tw_restart(what: String) -> Result<Value, String> {
    let win = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
    match what.as_str() {
        "explorer" => {
            let running = || async {
                util::hidden_cmd("tasklist.exe").args(["/FI", "IMAGENAME eq explorer.exe", "/NH"]).output().await
                    .map(|o| String::from_utf8_lossy(&o.stdout).to_lowercase().contains("explorer.exe")).unwrap_or(false)
            };
            let _ = util::hidden_cmd("taskkill.exe").args(["/F", "/IM", "explorer.exe"]).output().await;
            // Windows usually starts Explorer again by itself; only start it if it hasn't (starting a second one would open a folder window)
            for _ in 0..12 {
                tokio::time::sleep(std::time::Duration::from_millis(250)).await;
                if running().await { return Ok(json!({ "ok": true })); }
            }
            util::shell_open(&format!(r"{win}\explorer.exe"), "")?;
            Ok(json!({ "ok": true }))
        }
        "signout" => { util::shell_open(&format!(r"{win}\System32\shutdown.exe"), "/l")?; Ok(json!({ "ok": true })) }
        "reboot" => {
            util::shell_open(&format!(r"{win}\System32\shutdown.exe"), "/r /t 10 /c \"The Windows Book: restarting to finish your changes\"")?;
            Ok(json!({ "ok": true }))
        }
        _ => Err("Invalid".into()),
    }
}
