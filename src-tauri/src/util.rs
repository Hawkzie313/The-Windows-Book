//! Shared helpers: data folder, one-at-a-time locks, validators, version compare.
//! (Rust port of the helper parts of security.js and zipupdate.js)

use once_cell::sync::Lazy;
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

/// true in the installed / release build, false when run from source (`npm start`)
pub const PACKAGED: bool = !cfg!(debug_assertions);

/// Same folder the Electron version used (%APPDATA%\the-windows-book), so saved data carries over.
pub fn data_dir() -> PathBuf {
    // test builds only: a folder of their own, away from your real book
    #[cfg(debug_assertions)]
    if let Some(d) = std::env::var_os("TWB_TEST_DATA") { let d = PathBuf::from(d); let _ = std::fs::create_dir_all(&d); return d; }
    let d = dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("the-windows-book");
    let _ = std::fs::create_dir_all(&d);
    d
}
pub fn data_file(name: &str) -> PathBuf {
    data_dir().join(name)
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/* ---------- security counters (shown on the About page) ---------- */
pub static IPC_BLOCKED: AtomicU64 = AtomicU64::new(0);
pub static NAV_BLOCKED: AtomicU64 = AtomicU64::new(0);
pub static DEBUG_FLAGS: AtomicBool = AtomicBool::new(false);

/* ---------- one-at-a-time lock for heavy / admin jobs ---------- */
static BUSY: Lazy<Mutex<HashSet<String>>> = Lazy::new(|| Mutex::new(HashSet::new()));
pub struct SingleGuard(String);
impl Drop for SingleGuard {
    fn drop(&mut self) {
        if let Ok(mut b) = BUSY.lock() {
            b.remove(&self.0);
        }
    }
}
/// Hold the returned guard for as long as the job runs; a second call meanwhile fails with "Already running".
pub fn single(key: &str) -> Result<SingleGuard, String> {
    let mut b = BUSY.lock().map_err(|_| "Busy".to_string())?;
    if !b.insert(key.to_string()) {
        return Err("Already running".into());
    }
    Ok(SingleGuard(key.to_string()))
}

/* ---------- validators ---------- */
/// an https URL without user name / password, or None
pub fn https(x: &str) -> Option<String> {
    let u = url::Url::parse(x).ok()?;
    if u.scheme() == "https" && u.username().is_empty() && u.password().is_none() {
        Some(u.to_string())
    } else {
        None
    }
}

/// is version a newer than b? 1 / 0 / -1 (0.3.0-test.2 < 0.3.0)
pub fn cmp_ver(a: &str, b: &str) -> i32 {
    static RE: Lazy<regex::Regex> =
        Lazy::new(|| regex::Regex::new(r"(?i)^(\d+)\.(\d+)\.(\d+)(?:-([0-9a-z.]+))?$").unwrap());
    let parse = |v: &str| -> Option<([f64; 3], Vec<String>)> {
        let t = v.trim();
        let t = t.strip_prefix('v').or_else(|| t.strip_prefix('V')).unwrap_or(t);
        let m = RE.captures(t)?;
        let n = [
            m[1].parse().ok()?,
            m[2].parse().ok()?,
            m[3].parse().ok()?,
        ];
        let pre = m
            .get(4)
            .map(|p| p.as_str().split('.').map(String::from).collect())
            .unwrap_or_default();
        Some((n, pre))
    };
    let (Some(x), Some(y)) = (parse(a), parse(b)) else { return 0 };
    for i in 0..3 {
        if x.0[i] != y.0[i] {
            return if x.0[i] > y.0[i] { 1 } else { -1 };
        }
    }
    if x.1.is_empty() || y.1.is_empty() {
        return if x.1.len() == y.1.len() { 0 } else if !x.1.is_empty() { -1 } else { 1 };
    }
    let is_num = |s: &str| !s.is_empty() && s.bytes().all(|c| c.is_ascii_digit());
    for i in 0..x.1.len().max(y.1.len()) {
        let (Some(p), Some(q)) = (x.1.get(i), y.1.get(i)) else {
            return if x.1.get(i).is_none() { -1 } else { 1 };
        };
        let (pn, qn) = (is_num(p), is_num(q));
        if pn && qn {
            let (a, b): (f64, f64) = (p.parse().unwrap_or(0.0), q.parse().unwrap_or(0.0));
            if a != b {
                return if a > b { 1 } else { -1 };
            }
        }
        if pn != qn {
            return if pn { -1 } else { 1 };
        }
        if !pn && p != q {
            return if p > q { 1 } else { -1 };
        }
    }
    0
}

/// "10.0.26300" — what Node's os.release() gave
pub fn os_release() -> String {
    use winreg::{enums::HKEY_LOCAL_MACHINE, RegKey};
    let k = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion");
    if let Ok(k) = k {
        let major: u32 = k.get_value("CurrentMajorVersionNumber").unwrap_or(10);
        let minor: u32 = k.get_value("CurrentMinorVersionNumber").unwrap_or(0);
        let build: String = k.get_value("CurrentBuildNumber").unwrap_or_default();
        return format!("{major}.{minor}.{build}");
    }
    String::new()
}

/// a program started without a console window flashing up
pub fn hidden_cmd(program: &str) -> tokio::process::Command {
    let mut c = tokio::process::Command::new(program);
    #[cfg(windows)]
    c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    c.kill_on_drop(true);
    c
}

#[cfg(test)]
mod tests {
    use super::cmp_ver;
    #[test]
    fn versions() {
        assert_eq!(cmp_ver("0.3.12", "0.3.11"), 1);
        assert_eq!(cmp_ver("v0.3.0", "0.3.0"), 0);
        assert_eq!(cmp_ver("0.3.0-test.2", "0.3.0"), -1);
        assert_eq!(cmp_ver("0.3.0-test.10", "0.3.0-test.9"), 1);
        assert_eq!(cmp_ver("0.3.0-test", "0.3.0-test.1"), -1);
        assert_eq!(cmp_ver("garbage", "0.3.0"), 0);
    }
}

/* ---------- one web client for the whole app (keeps connections warm, https only) ---------- */
pub static HTTP: Lazy<reqwest::Client> = Lazy::new(|| {
    reqwest::Client::builder()
        .user_agent("TheWindowsBook-desktop")
        .timeout(std::time::Duration::from_secs(15))
        .connect_timeout(std::time::Duration::from_secs(8))
        .https_only(true)
        .redirect(reqwest::redirect::Policy::limited(4))
        .build()
        .expect("http client")
});
/// GET a JSON document (https only, at most `max` bytes)
pub async fn get_json(url: &str, max: usize) -> Result<serde_json::Value, String> {
    let r = HTTP.get(url).send().await.map_err(|_| "No connection".to_string())?;
    if !r.status().is_success() { return Err(format!("HTTP {}", r.status().as_u16())); }
    if r.content_length().is_some_and(|n| n as usize > max) { return Err("Answer too big".into()); }
    let b = r.bytes().await.map_err(|_| "No connection".to_string())?;
    if b.len() > max { return Err("Answer too big".into()); }
    serde_json::from_slice(&b).map_err(|_| "Bad answer".to_string())
}
/// a file from the web (a picture), None when it can't be had or is too big
pub async fn get_bytes(url: &str, max: usize) -> Option<Vec<u8>> {
    let r = HTTP.get(url).send().await.ok().filter(|r| r.status().is_success() && r.content_length().is_none_or(|n| n as usize <= max))?;
    let b = r.bytes().await.ok()?;
    (b.len() <= max).then(|| b.to_vec())
}
/// text cut to n characters
pub fn cut(v: &serde_json::Value, n: usize) -> String {
    let s = match v { serde_json::Value::String(s) => s.clone(), serde_json::Value::Null => String::new(), o => o.to_string() };
    s.chars().take(n).collect()
}
/// write a file safely: to a temp file next to it, then rename over (no half-written saves)
pub fn write_atomic(path: &std::path::Path, data: &[u8]) -> std::io::Result<()> {
    let tmp = path.with_extension("tmp~");
    std::fs::write(&tmp, data)?;
    std::fs::rename(&tmp, path)
}

/* ---------- events to the book's page (only ever to the book's own windows) ---------- */
/// these are for the first book alone: the taskbar and the tray, keys that open something, and alarms (they would ring twice)
const ONE: &[&str] = &["desk:", "tray:", "alarm:", "kb:", "nav:", "win-", "find:", "tor:arrived", "tor:done", "update:found"];
pub static APP: once_cell::sync::OnceCell<tauri::AppHandle> = once_cell::sync::OnceCell::new();
pub fn emit<S: serde::Serialize + Clone>(event: &str, payload: S) {
    use tauri::{Emitter, Manager};
    if let Some(a) = APP.get() { if !ONE.iter().any(|p| event.starts_with(p)) && a.get_window(crate::shell::SECOND).is_some() { let _ = a.emit_to(crate::shell::SECOND, event, payload.clone()); } let _ = a.emit_to("main", event, payload); }
}

/// Start a Windows program the way Explorer does (ShellExecuteEx). Unlike a plain process start, this shows
/// Windows' own admin prompt (UAC) when the program needs admin rights — instead of failing with "requires elevation (740)".
/// Start a program with the Windows admin prompt (UAC), hidden, and wait for it.
/// Ok(exit code) or Err (pressing No gives a message containing "Cancelled").
pub fn run_as_admin(file: &str, params: &str, limit: std::time::Duration) -> Result<Option<i32>, String> {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0};
    use windows::Win32::System::Threading::{GetExitCodeProcess, TerminateProcess, WaitForSingleObject};
    use windows::Win32::UI::Shell::{ShellExecuteExW, SEE_MASK_NOASYNC, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW};
    use windows::Win32::UI::WindowsAndMessaging::SW_HIDE;
    let w = |s: &str| s.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
    let (f, a, v) = (w(file), w(params), w("runas"));
    let mut sei = SHELLEXECUTEINFOW {
        cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32, fMask: SEE_MASK_NOASYNC | SEE_MASK_NOCLOSEPROCESS, lpVerb: PCWSTR(v.as_ptr()),
        lpFile: PCWSTR(f.as_ptr()), lpParameters: PCWSTR(a.as_ptr()), nShow: SW_HIDE.0, ..Default::default()
    };
    unsafe { ShellExecuteExW(&mut sei) }.map_err(|e| {
        if e.code().0 as u32 == 0x800704C7 { "Cancelled — Windows needs admin rights for this".to_string() } else { e.message().to_string() }
    })?;
    let h = sei.hProcess;
    if h.is_invalid() { return Ok(None); }
    let ms = limit.as_millis().min(u32::MAX as u128 - 1) as u32;
    let done = unsafe { WaitForSingleObject(h, ms) } == WAIT_OBJECT_0;
    let mut code = 0u32;
    let got = done && unsafe { GetExitCodeProcess(h, &mut code) }.is_ok();
    if !done { unsafe { let _ = TerminateProcess(h, 1); } }
    unsafe { let _ = CloseHandle(h); }
    if !done { return Err("timed out".into()); }
    Ok(got.then_some(code as i32))
}

pub fn shell_open(file: &str, params: &str) -> Result<(), String> {
    use windows::core::PCWSTR;
    use windows::Win32::UI::Shell::{ShellExecuteExW, SEE_MASK_NOASYNC, SHELLEXECUTEINFOW};
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    let w = |s: &str| s.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
    let (f, a, v) = (w(file), w(params), w("open"));
    let mut sei = SHELLEXECUTEINFOW {
        cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32, fMask: SEE_MASK_NOASYNC, lpVerb: PCWSTR(v.as_ptr()),
        lpFile: PCWSTR(f.as_ptr()), lpParameters: PCWSTR(a.as_ptr()), nShow: SW_SHOWNORMAL.0, ..Default::default()
    };
    unsafe { ShellExecuteExW(&mut sei) }.map_err(|e| {
        // 0x800704C7: you pressed No on the admin prompt
        if e.code().0 as u32 == 0x800704C7 { "Cancelled — Windows needs admin rights for this".into() } else { e.message().to_string() }
    })
}
