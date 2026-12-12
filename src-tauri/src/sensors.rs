//! PC Monitor → extra sensors, built in.
//!
//! Windows itself hides CPU, motherboard, RAM-stick and VRAM temperatures, fans and voltages. Programs like
//! HWMonitor read them with a small kernel driver. The book does the same with LibreHardwareMonitorLib
//! (open source, MPL-2.0) and the PawnIO driver (signed, the one LibreHardwareMonitor itself uses):
//!
//! - Turning it on (once): PawnIO is installed with winget (Windows asks), then ONE admin prompt copies the
//!   book's small sensor reader (TwbSensors.exe, shipped inside the book) to Program Files — where only admins
//!   can change it — and adds a scheduled task that only this user may start.
//! - While PC Monitor is open: the book opens a pipe, starts the task (no prompt), and the reader sends every
//!   sensor once every 2 seconds. When the page closes the book closes the pipe and the reader stops.
//!   The reader takes no input at all; it only writes numbers.

use crate::{ps, util};
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

macro_rules! f { ($n:literal) => { ($n, include_bytes!(concat!("../sensors/", $n)) as &[u8]) }; }
const FILES: &[(&str, &[u8])] = &[
    f!("TwbSensors.exe"), f!("TwbSensors.exe.config"), f!("LibreHardwareMonitorLib.dll"), f!("LibreHardwareMonitor-LICENSE.txt"),
    f!("BlackSharp.Core.dll"), f!("DiskInfoToolkit.dll"), f!("HidSharp.dll"), f!("RAMSPDToolkit-NDD.dll"),
    f!("System.Buffers.dll"), f!("System.CodeDom.dll"), f!("System.Memory.dll"), f!("System.Numerics.Vectors.dll"),
    f!("System.Runtime.CompilerServices.Unsafe.dll"), f!("System.Security.AccessControl.dll"),
    f!("System.Security.Principal.Windows.dll"), f!("System.Threading.AccessControl.dll"),
];
const TASK: &str = r"\The Windows Book\Sensors";

fn hash(b: &[u8]) -> String { Sha256::digest(b).iter().map(|x| format!("{x:02X}")).collect() }
fn install_dir() -> std::path::PathBuf {
    std::path::PathBuf::from(std::env::var("ProgramW6432").or_else(|_| std::env::var("ProgramFiles")).unwrap_or_else(|_| r"C:\Program Files".into()))
        .join("The Windows Book").join("Sensors")
}
fn driver_installed() -> bool {
    winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE).open_subkey(r"SYSTEM\CurrentControlSet\Services\PawnIO").is_ok()
}
/// the reader in Program Files is exactly the one this book ships
fn files_ok() -> bool {
    let d = install_dir();
    FILES.iter().all(|(n, b)| std::fs::read(d.join(n)).map(|x| x.len() == b.len() && hash(&x) == hash(b)).unwrap_or(false))
}
fn task_installed() -> bool {
    std::process::Command::new("schtasks.exe").args(["/query", "/tn", TASK]).creation_flags_hidden().output().map(|o| o.status.success()).unwrap_or(false)
}
trait Hidden { fn creation_flags_hidden(&mut self) -> &mut Self; }
impl Hidden for std::process::Command {
    fn creation_flags_hidden(&mut self) -> &mut Self { use std::os::windows::process::CommandExt; self.creation_flags(0x0800_0000) }
}

/* ---------- live state ---------- */
#[derive(Default)]
struct Live { at: u64, tree: Option<Value>, error: String, fails: u32 }
static LIVE: Lazy<Mutex<Live>> = Lazy::new(|| Mutex::new(Live::default()));
static RUNNING: AtomicBool = AtomicBool::new(false);
static READY: Lazy<Mutex<Option<(u64, bool)>>> = Lazy::new(|| Mutex::new(None)); // (checked at, installed and current)

fn ready() -> bool {
    let now = util::now_ms();
    if let Some((at, ok)) = *READY.lock().unwrap() { if now.saturating_sub(at) < 60_000 { return ok; } }
    let ok = task_installed() && files_ok();
    *READY.lock().unwrap() = Some((now, ok));
    ok
}
fn forget_ready() { *READY.lock().unwrap() = None; }

/// the latest reading (LHM's tree, already sorted by crate::monitor::parse_lhm), if fresh
pub fn latest() -> Option<Value> {
    let l = LIVE.lock().ok()?;
    (util::now_ms().saturating_sub(l.at) < 7000).then(|| l.tree.clone()).flatten()
}

fn session_id() -> u32 {
    let mut s = 0u32;
    unsafe { let _ = windows::Win32::System::RemoteDesktop::ProcessIdToSessionId(std::process::id(), &mut s); }
    s
}

/// called by PC Monitor while its page is open: makes sure the reader runs
pub fn keep_running() {
    if RUNNING.load(Ordering::SeqCst) || !ready() { return; }
    if LIVE.lock().map(|l| l.fails >= 3).unwrap_or(false) { return; }   // it keeps failing: wait for "Try again"
    if RUNNING.swap(true, Ordering::SeqCst) { return; }
    tauri::async_runtime::spawn(async {
        let r = read_loop().await;
        if let Err(e) = r {
            if let Ok(mut l) = LIVE.lock() { l.error = e; l.fails += 1; }
        }
        RUNNING.store(false, Ordering::SeqCst);
    });
}

async fn read_loop() -> Result<(), String> {
    use tokio::io::AsyncBufReadExt;
    use tokio::net::windows::named_pipe::ServerOptions;
    let name = format!(r"\\.\pipe\TheWindowsBook.Sensors.{}", session_id());
    let server = ServerOptions::new().first_pipe_instance(true).access_outbound(false).in_buffer_size(1 << 20).create(&name)
        .map_err(|e| format!("Could not open the sensor pipe: {e}"))?;
    let out = util::hidden_cmd("schtasks.exe").args(["/run", "/tn", TASK]).output().await.map_err(|e| e.to_string())?;
    if !out.status.success() {
        forget_ready();
        return Err(format!("Windows would not start the sensor reader: {}", String::from_utf8_lossy(&out.stdout).trim()));
    }
    tokio::time::timeout(Duration::from_secs(25), server.connect()).await
        .map_err(|_| "The sensor reader did not start (an antivirus may have blocked it).".to_string())?
        .map_err(|e| e.to_string())?;
    let mut rd = tokio::io::BufReader::with_capacity(1 << 20, server);
    let mut line = String::new();
    loop {
        line.clear();
        match tokio::time::timeout(Duration::from_secs(12), rd.read_line(&mut line)).await {
            Ok(Ok(n)) if n > 0 => {
                if let Ok(v) = serde_json::from_str::<Value>(&line) {
                    let parsed = crate::monitor::parse_lhm(&v);
                    if let Ok(mut l) = LIVE.lock() { l.at = util::now_ms(); l.tree = Some(parsed); l.error.clear(); l.fails = 0; }
                }
            }
            _ => break,
        }
        if !crate::monitor::page_open() { break; }   // dropping the pipe stops the reader
    }
    Ok(())
}

/* ---------- commands ---------- */
#[tauri::command]
pub async fn sens_status() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        let task = task_installed();
        let files = files_ok();
        let l = LIVE.lock().map(|l| (l.error.clone(), util::now_ms().saturating_sub(l.at) < 7000)).unwrap_or_default();
        json!({ "driver": driver_installed(), "task": task, "current": files, "installed": task && files, "running": l.1,
                "error": l.0, "winget": which_winget().is_some() })
    }).await.unwrap_or(Value::Null)
}

fn which_winget() -> Option<std::path::PathBuf> {
    let p = dirs::data_local_dir()?.join(r"Microsoft\WindowsApps\winget.exe");
    p.exists().then_some(p)
}

/// install PawnIO (signed driver) with winget — Windows' own installer asks for permission itself
async fn install_driver() -> Result<(), String> {
    if driver_installed() { return Ok(()); }
    let Some(wg) = which_winget() else {
        return Err("winget (App Installer) is missing, so the driver can’t be installed automatically. Install “PawnIO” from pawnio.eu, then press Turn on again.".into());
    };
    let run = util::hidden_cmd(&wg.display().to_string())
        .args(["install", "--id", "namazso.PawnIO", "--exact", "--silent", "--accept-package-agreements", "--accept-source-agreements", "--disable-interactivity"])
        .output();
    let o = tokio::time::timeout(Duration::from_secs(600), run).await.map_err(|_| "Installing the driver took too long".to_string())?.map_err(|e| e.to_string())?;
    if driver_installed() { return Ok(()); }
    let txt = String::from_utf8_lossy(&o.stdout).to_string();
    let last = txt.lines().map(str::trim).filter(|l| !l.is_empty() && !l.chars().all(|c| "-\\|/ █▒".contains(c))).last().unwrap_or("").to_string();
    Err(if txt.to_lowercase().contains("cancel") || o.status.code() == Some(-1978335215) { "The driver install was declined in the Windows prompt.".into() }
        else { format!("The sensor driver (PawnIO) could not be installed. {last}") })
}

const SETUP_PS: &str = r#"
$ErrorActionPreference = 'Stop'
$res = @{ ok = $false }
try {
  $dst = $A.dst
  Get-Process -Name TwbSensors -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 300
  New-Item -ItemType Directory -Force -Path $dst | Out-Null
  $sha = [Security.Cryptography.SHA256]::Create()
  foreach ($f in $A.files) {
    $b = [IO.File]::ReadAllBytes((Join-Path $A.src $f.name))
    $h = [BitConverter]::ToString($sha.ComputeHash($b)).Replace('-', '')
    if ($h -ne $f.hash) { throw "A file changed before it could be installed ($($f.name)) - nothing was set up. Try again." }
    [IO.File]::WriteAllBytes((Join-Path $dst $f.name), $b)
  }
  $sid = (New-Object Security.Principal.NTAccount($A.user)).Translate([Security.Principal.SecurityIdentifier]).Value
  $act = New-ScheduledTaskAction -Execute (Join-Path $dst 'TwbSensors.exe')
  $pr  = New-ScheduledTaskPrincipal -UserId $sid -LogonType Interactive -RunLevel Highest
  $set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -Hidden -Priority 7
  Register-ScheduledTask -TaskPath '\The Windows Book\' -TaskName 'Sensors' -Action $act -Principal $pr -Settings $set -Force `
    -Description 'The Windows Book: reads temperatures, fans and voltages while PC Monitor is open. Started by the book only.' | Out-Null
  # only admins may change the task; this user may read and start it (so the book needs no prompt each time)
  $svc = New-Object -ComObject Schedule.Service; $svc.Connect()
  $svc.GetFolder('\The Windows Book').GetTask('Sensors').SetSecurityDescriptor("D:P(A;;FA;;;BA)(A;;FA;;;SY)(A;;GRGX;;;$sid)", 0)
  $res.ok = $true
} catch { $res.error = $_.Exception.Message }
$res | ConvertTo-Json -Compress | Set-Content -Encoding utf8 '__OUT__'
"#;

const REMOVE_PS: &str = r#"
$res = @{ ok = $true }
try {
  Get-Process -Name TwbSensors -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskPath '\The Windows Book\' -TaskName 'Sensors' -Confirm:$false -ErrorAction SilentlyContinue
  try { $svc = New-Object -ComObject Schedule.Service; $svc.Connect(); $r = $svc.GetFolder('\'); $f = $r.GetFolder('\The Windows Book'); if ($f.GetTasks(1).Count -eq 0) { $r.DeleteFolder('The Windows Book', 0) } } catch {}
  Start-Sleep -Milliseconds 300
  if (Test-Path -LiteralPath $A.dst) { Remove-Item -LiteralPath $A.dst -Recurse -Force }
  $p = Split-Path $A.dst -Parent
  if ((Test-Path -LiteralPath $p) -and -not (Get-ChildItem -LiteralPath $p -Force)) { Remove-Item -LiteralPath $p -Force }
} catch { $res.ok = $false; $res.error = $_.Exception.Message }
$res | ConvertTo-Json -Compress | Set-Content -Encoding utf8 '__OUT__'
"#;

/// turn extra sensors on: driver (if missing) + reader + task. `driver=false` skips the driver.
#[tauri::command]
pub async fn sens_setup(driver: bool) -> Result<Value, String> {
    let _g = util::single("sensors")?;
    let mut note = String::new();
    if driver {
        if let Err(e) = install_driver().await { note = e; }
    }
    // stage the files in a private folder; the admin step checks each fingerprint before copying
    let src = std::env::temp_dir().join(format!("twb-sens-{}-{}", std::process::id(), util::now_ms()));
    std::fs::create_dir(&src).map_err(|e| e.to_string())?;
    for (n, b) in FILES { std::fs::write(src.join(n), b).map_err(|e| e.to_string())?; }
    let user = format!("{}\\{}", std::env::var("USERDOMAIN").unwrap_or_default(), std::env::var("USERNAME").unwrap_or_default());
    let a = json!({ "src": src.display().to_string(), "dst": install_dir().display().to_string(), "user": user,
                    "files": FILES.iter().map(|(n, b)| json!({ "name": n, "hash": hash(b) })).collect::<Vec<_>>() });
    let r = ps::run_ps(&format!("{}{}", ps::arg(a), SETUP_PS), true).await;
    let _ = std::fs::remove_dir_all(&src);
    forget_ready();
    if let Ok(mut l) = LIVE.lock() { l.fails = 0; l.error.clear(); }
    let r = r?;
    if r["ok"] != true { return Err(r["error"].as_str().unwrap_or("Setting up the sensor reader failed").to_string()); }
    Ok(json!({ "ok": true, "note": note, "driver": driver_installed() }))
}

#[tauri::command]
pub async fn sens_remove() -> Result<Value, String> {
    let _g = util::single("sensors")?;
    let r = ps::run_ps(&format!("{}{}", ps::arg(json!({ "dst": install_dir().display().to_string() })), REMOVE_PS), true).await?;
    forget_ready();
    if let Ok(mut l) = LIVE.lock() { *l = Live::default(); }
    if r["ok"] != true { return Err(r["error"].as_str().unwrap_or("Removing failed").to_string()); }
    Ok(json!({ "ok": true }))
}

/// after an error: try starting the reader again
#[tauri::command]
pub fn sens_retry() { if let Ok(mut l) = LIVE.lock() { l.fails = 0; l.error.clear(); } forget_ready(); }

#[cfg(test)]
mod tests {
    #[test]
    fn files_are_embedded() {
        assert!(super::FILES.iter().all(|(_, b)| !b.is_empty()));
        assert!(super::FILES[0].1.starts_with(b"MZ"));
    }
}
