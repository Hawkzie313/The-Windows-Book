//! About page: version, update check, donate / data / releases links, security self-check.
//! (Rust port of the About parts of main.js)

use crate::util;
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

pub struct Config {
    pub paypal: String,
    pub revolut: String,
    pub crypto: String,
    pub crypto_note: String,
    pub update_repo: String,
}

/// Your PayPal link and GitHub update repo. They come from windowsbook.config.json in the project
/// folder and are baked into the .exe when you build (include_str!), so they sit inside the signed
/// app: nobody can point the book at their own PayPal or update source by editing a file.
const BAKED_CONFIG: &str = include_str!("../../windowsbook.config.json");

pub fn read_config(_app: &AppHandle) -> Config {
    parse_config(BAKED_CONFIG)
}

fn parse_config(text: &str) -> Config {
    static PAYPAL: Lazy<regex::Regex> = Lazy::new(|| {
        regex::Regex::new(r"(?i)^https://(www\.)?(paypal\.com|paypal\.me)/[\w\-/?=&.%]+$").unwrap()
    });
    static REVOLUT: Lazy<regex::Regex> =
        Lazy::new(|| regex::Regex::new(r"(?i)^https://(www\.)?revolut\.me/[\w.\-]{1,60}/?$").unwrap());
    static WALLET: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"^0x[0-9a-fA-F]{40}$").unwrap());
    static REPO: Lazy<regex::Regex> =
        Lazy::new(|| regex::Regex::new(r"^[\w.-]{1,60}/[\w.-]{1,100}$").unwrap());
    let c: Value = serde_json::from_str(text).unwrap_or(Value::Null);
    let s = |k: &str| c.get(k).and_then(Value::as_str).unwrap_or("").to_string();
    let (paypal, repo) = (s("paypal"), s("updateRepo"));
    // "revolut.me/name" without https:// is fine too
    let mut revolut = s("revolut");
    if !revolut.is_empty() && !revolut.to_lowercase().starts_with("https://") {
        revolut = format!("https://{revolut}");
    }
    let crypto = s("crypto");
    let note: String = s("cryptoNote").chars().filter(|c| !c.is_control()).take(80).collect();
    Config {
        paypal: if PAYPAL.is_match(&paypal) { paypal } else { String::new() },
        revolut: if REVOLUT.is_match(&revolut) { revolut } else { String::new() },
        crypto_note: if WALLET.is_match(&crypto) { note } else { String::new() },
        crypto: if WALLET.is_match(&crypto) { crypto } else { String::new() },
        update_repo: if REPO.is_match(&repo) { repo } else { String::new() },
    }
}

fn version(app: &AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
pub fn app_info(app: AppHandle) -> Value {
    let c = read_config(&app);
    json!({
        "version": version(&app),
        "tauri": tauri::VERSION,
        "webview": tauri::webview_version().unwrap_or_default(),
        "platform": format!("win32 {}", util::os_release()),
        "paypal": !c.paypal.is_empty(),
        "revolut": !c.revolut.is_empty(),
        // a public receiving address, shown in the book with a Copy button
        "crypto": c.crypto,
        "cryptoNote": c.crypto_note,
        "updateRepo": c.update_repo,
        // one-click update: the installed app, once a GitHub repo is set
        "canAutoUpdate": util::PACKAGED && !c.update_repo.is_empty()
    })
}

#[tauri::command]
pub async fn app_check_update(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("update")?;
    // signed latest.json from your GitHub releases (see update.rs)
    Ok(crate::update::check_github(&app).await)
}

#[tauri::command]
pub fn app_open(app: AppHandle, what: Value) {
    let c = read_config(&app);
    match what.as_str() {
        Some("donate" | "paypal") if !c.paypal.is_empty() => {
            let _ = app.opener().open_url(c.paypal, None::<&str>);
        }
        Some("revolut") if !c.revolut.is_empty() => {
            let _ = app.opener().open_url(c.revolut, None::<&str>);
        }
        Some("data") => {
            let _ = app.opener().open_path(util::data_dir().display().to_string(), None::<&str>);
        }
        // the free driver that gives couch gaming its virtual Xbox controller
        Some("vigem") => open_external_safe(&app, "https://github.com/nefarius/ViGEmBus/releases/latest"),
        Some("tailscale") => open_external_safe(&app, "https://tailscale.com/download/windows"),
        Some("releases") if !c.update_repo.is_empty() => {
            let _ = app
                .opener()
                .open_url(format!("https://github.com/{}/releases", c.update_repo), None::<&str>);
        }
        // ideas, changes and bugs: the book's Issues page
        Some("issues") if !c.update_repo.is_empty() => open_external_safe(&app, &format!("https://github.com/{}/issues", c.update_repo)),
        _ => {}
    }
}

/// safe "open in browser": https only
pub fn open_external_safe(app: &AppHandle, url: &str) {
    if let Some(u) = util::https(url) {
        let _ = app.opener().open_url(u, None::<&str>);
    }
}

#[tauri::command]
pub fn sys_lhm_help(app: AppHandle) {
    open_external_safe(&app, "https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/releases");
}

/// PC monitor → Health: open one of Windows' own tools (fixed list)
#[tauri::command]
pub fn sys_health_open(app: AppHandle, what: String, view: Option<String>) -> Result<bool, String> {
    let win = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
    let sys = format!(r"{win}\System32");
    match what.as_str() {
        // these go through Windows' own launcher, so the admin prompt shows when a tool needs it
        "memtest" => util::shell_open(&format!(r"{sys}\MdSched.exe"), "")?,
        "reliability" => util::shell_open(&format!(r"{sys}\perfmon.exe"), "/rel")?,
        "events" => match view.as_deref().and_then(event_view) {
            // straight to the right events: a ready-made filter for just this problem
            Some(file) => util::shell_open(&format!(r"{sys}\eventvwr.exe"), &format!("/v:\"{}\"", file.display()))?,
            None => util::shell_open(&format!(r"{sys}\eventvwr.exe"), "")?,
        },
        "dumps" => {
            let d = format!(r"{win}\Minidump");
            if !std::path::Path::new(&d).is_dir() { return Err("There is no crash dump folder on this PC".into()); }
            app.opener().open_path(d, None::<&str>).map_err(|e| e.to_string())?
        }
        _ => return Err("Invalid".into()),
    }
    Ok(true)
}

/// a Custom View file for Event Viewer that shows only the events behind one health row (last 30 days)
fn event_view(key: &str) -> Option<std::path::PathBuf> {
    let (name, desc, select) = match key {
        "whea" => ("Hardware errors (WHEA)", "Errors the CPU, memory and PCIe links reported to Windows.",
            "*[System[Provider[@Name='Microsoft-Windows-WHEA-Logger'] and TimeCreated[timediff(@SystemTime) &lt;= 2592000000]]]"),
        "shutdowns" => ("Unexpected shutdowns", "Kernel-Power 41 (Windows started again without a proper shut-down) and EventLog 6008.",
            "*[System[((Provider[@Name='Microsoft-Windows-Kernel-Power'] and EventID=41) or (Provider[@Name='EventLog'] and EventID=6008)) and TimeCreated[timediff(@SystemTime) &lt;= 2592000000]]]"),
        "bsod" => ("Blue screens", "Bug checks (blue screens) with their stop codes.",
            "*[System[(Provider[@Name='Microsoft-Windows-WER-SystemErrorReporting'] or Provider[@Name='BugCheck']) and EventID=1001 and TimeCreated[timediff(@SystemTime) &lt;= 2592000000]]]"),
        "memory" => ("Memory test results", "Windows Memory Diagnostic results.",
            "*[System[Provider[@Name='Microsoft-Windows-MemoryDiagnostics-Results']]]"),
        _ => return None,
    };
    let xml = format!(
        "<ViewerConfig><QueryConfig><QueryParams><UserQuery /></QueryParams><QueryNode><Name>The Windows Book — {name}</Name><Description>{desc}</Description>\
         <QueryList><Query Id=\"0\" Path=\"System\"><Select Path=\"System\">{select}</Select></Query></QueryList></QueryNode></QueryConfig></ViewerConfig>"
    );
    let dir = util::data_dir().join("event-views");
    let _ = std::fs::create_dir_all(&dir);
    let file = dir.join(format!("{key}.xml"));
    std::fs::write(&file, xml).ok()?;
    Some(file)
}

/* ---------- Security self-check (About page) ---------- */
/// TCP ports that this app (or its WebView2 helper processes) listen on: "" = none, None = could not check
async fn listening_ports() -> Option<String> {
    let ps = format!(
        "$p = Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId; $set = @{{ {pid} = 1 }}; \
         do {{ $n = 0; foreach ($x in $p) {{ if ($set.ContainsKey([int]$x.ParentProcessId) -and -not $set.ContainsKey([int]$x.ProcessId)) {{ $set[[int]$x.ProcessId] = 1; $n++ }} }} }} while ($n); \
         @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object {{ $set.ContainsKey([int]$_.OwningProcess) }} | Select-Object -ExpandProperty LocalPort) -join ','",
        pid = std::process::id()
    );
    let out = util::hidden_cmd("powershell.exe").args(["-NoProfile", "-Command", &ps]).output();
    match tokio::time::timeout(Duration::from_secs(15), out).await {
        Ok(Ok(o)) if o.status.success() => Some(String::from_utf8_lossy(&o.stdout).trim().to_string()),
        _ => None,
    }
}

#[tauri::command]
pub async fn app_security() -> Result<Value, String> {
    let _g = util::single("security")?;
    let ports = listening_ports().await;
    let webview = tauri::webview_version().unwrap_or_default();
    Ok(json!({
        "engine": format!("Tauri {} · WebView2 {}", tauri::VERSION, webview),
        "remoteOn": crate::remote::hosting(),
        "engineSupported": !webview.is_empty(),
        // WebView2 always runs the page in sandboxed renderer processes; the page has no Node.js at all
        "sandbox": true,
        "contextIsolation": true,
        "nodeIntegration": false,
        "webSecurity": true,
        "devTools": cfg!(debug_assertions),
        "packaged": util::PACKAGED,
        "debugFlags": util::DEBUG_FLAGS.load(Ordering::Relaxed),
        "runAsNode": false,
        "ports": ports,
        "blocked": {
            "ipcBlocked": util::IPC_BLOCKED.load(Ordering::Relaxed),
            "navBlocked": util::NAV_BLOCKED.load(Ordering::Relaxed),
            "netBlocked": 0,
            "permBlocked": 0,
            "debugFlags": util::DEBUG_FLAGS.load(Ordering::Relaxed)
        }
    }))
}

#[cfg(test)]
mod donate_tests {
    use super::*;

    #[test]
    fn baked_links_are_accepted() {
        let c = parse_config(BAKED_CONFIG);
        assert!(c.paypal.starts_with("https://www.paypal.com/"), "paypal: {}", c.paypal);
        assert_eq!(c.revolut, "https://revolut.me/hawkzy");
        assert_eq!(c.crypto.len(), 42);
        assert!(!c.crypto_note.is_empty());
    }

    #[test]
    fn foreign_links_are_refused() {
        let c = parse_config(r#"{"paypal":"https://evil.com/paypal.com/x","revolut":"https://revolut.me.evil.com/a","crypto":"0x123"}"#);
        assert!(c.paypal.is_empty() && c.revolut.is_empty() && c.crypto.is_empty() && c.crypto_note.is_empty());
    }
}
