//! Your Windows account: the picture and the card that opens when you click it in the menu,
//! like the profile button in the Start menu — with a little more on it.
//! The picture and the name come from Windows itself; Lock, Switch user and Sign out really do it.

use crate::util;
use base64::Engine;
use serde_json::{json, Value};
use winreg::enums::*;
use winreg::RegKey;

fn sid() -> Option<String> {
    use windows::Win32::Foundation::{CloseHandle, HANDLE, HLOCAL, LocalFree};
    use windows::Win32::Security::Authorization::ConvertSidToStringSidW;
    use windows::Win32::Security::{GetTokenInformation, TokenUser, TOKEN_QUERY, TOKEN_USER};
    use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
    unsafe {
        let mut tok = HANDLE::default();
        OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut tok).ok()?;
        let mut need = 0u32;
        let _ = GetTokenInformation(tok, TokenUser, None, 0, &mut need);
        let mut buf = vec![0u8; need as usize];
        let ok = GetTokenInformation(tok, TokenUser, Some(buf.as_mut_ptr() as _), need, &mut need).is_ok();
        let _ = CloseHandle(tok);
        if !ok { return None; }
        let tu = &*(buf.as_ptr() as *const TOKEN_USER);
        let mut s = windows::core::PWSTR::null();
        ConvertSidToStringSidW(tu.User.Sid, &mut s).ok()?;
        let out = s.to_string().ok();
        let _ = LocalFree(Some(HLOCAL(s.0 as _)));
        out
    }
}

/// an administrator account (even when the book itself runs without admin rights)
fn is_admin() -> Option<bool> {
    use windows::Win32::Foundation::{CloseHandle, HANDLE};
    use windows::Win32::Security::{GetTokenInformation, TokenElevationType, TokenElevationTypeDefault, TOKEN_ELEVATION_TYPE, TOKEN_QUERY};
    use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
    unsafe {
        let mut tok = HANDLE::default();
        OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut tok).ok()?;
        let mut t = TOKEN_ELEVATION_TYPE::default();
        let mut n = 0u32;
        let ok = GetTokenInformation(tok, TokenElevationType, Some(&mut t as *mut _ as _), std::mem::size_of::<TOKEN_ELEVATION_TYPE>() as u32, &mut n).is_ok();
        let _ = CloseHandle(tok);
        if !ok { return None; }
        // Full or Limited: an admin account behind UAC. Default: a standard account (or UAC is off)
        if t != TokenElevationTypeDefault { return Some(true); }
        Some(windows::Win32::UI::Shell::IsUserAnAdmin().as_bool())
    }
}

/// what Windows knows about the signed-in user (the same API the Start menu uses)
fn user_props() -> Value {
    use windows::core::{Interface, HSTRING};
    use windows::Foundation::IReference;
    use windows::System::{KnownUserProperties as K, User};
    let read = || -> windows::core::Result<Value> {
        let users = User::FindAllAsync()?.join()?;
        let u = users.GetAt(0)?;
        let get = |name: windows::core::Result<HSTRING>| -> String {
            name.and_then(|n| u.GetPropertyAsync(&n)?.join())
                .and_then(|v| v.cast::<IReference<HSTRING>>()?.Value())
                .map(|h| h.to_string_lossy()).unwrap_or_default()
        };
        Ok(json!({
            "display": get(K::DisplayName()), "first": get(K::FirstName()), "last": get(K::LastName()),
            "email": get(K::AccountName()), "principal": get(K::PrincipalName()), "domain": get(K::DomainName())
        }))
    };
    read().unwrap_or_else(|_| json!({}))
}

/// your account picture, as a data: URL (the biggest one Windows made)
fn picture(sid: &str) -> String {
    let mut path = String::new();
    if let Ok(k) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(format!(r"SOFTWARE\Microsoft\Windows\CurrentVersion\AccountPicture\Users\{sid}")) {
        for n in ["Image448", "Image424", "Image240", "Image192", "Image96"] {
            if let Ok(p) = k.get_value::<String, _>(n) { if std::path::Path::new(&p).is_file() { path = p; break; } }
        }
    }
    if path.is_empty() {
        let pd = std::env::var("ProgramData").unwrap_or_else(|_| r"C:\ProgramData".into());
        let p = format!(r"{pd}\Microsoft\User Account Pictures\user-192.png");
        if std::path::Path::new(&p).is_file() { path = p; }
    }
    let Ok(bytes) = std::fs::read(&path) else { return String::new() };
    if bytes.len() > 4 * 1024 * 1024 { return String::new(); }
    let mime = if bytes.starts_with(&[0x89, b'P', b'N', b'G']) { "image/png" } else if bytes.starts_with(b"BM") { "image/bmp" } else { "image/jpeg" };
    format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes))
}

fn windows_name() -> (String, String) {
    let k = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion").ok();
    let g = |n: &str| k.as_ref().and_then(|k| k.get_value::<String, _>(n).ok()).unwrap_or_default();
    let build: u32 = g("CurrentBuild").parse().unwrap_or(0);
    let ubr = k.as_ref().and_then(|k| k.get_value::<u32, _>("UBR").ok()).unwrap_or(0);
    let mut name = g("ProductName");
    if build >= 22000 { name = name.replace("Windows 10", "Windows 11"); }   // Windows 11 still says 10 here
    let ver = g("DisplayVersion");
    (if ver.is_empty() { name } else { format!("{name} {ver}") }, format!("{build}.{ubr}"))
}

/// when you signed in to this Windows session (ms since 1970)
fn signed_in_at() -> Option<f64> {
    use windows::Win32::System::RemoteDesktop::{WTSFreeMemory, WTSQuerySessionInformationW, WTSSessionInfo, WTS_CURRENT_SERVER_HANDLE, WTS_CURRENT_SESSION, WTSINFOW};
    unsafe {
        let mut p = windows::core::PWSTR::null();
        let mut n = 0u32;
        WTSQuerySessionInformationW(Some(WTS_CURRENT_SERVER_HANDLE), WTS_CURRENT_SESSION, WTSSessionInfo, &mut p, &mut n).ok()?;
        let info = &*(p.0 as *const WTSINFOW);
        let ft = info.LogonTime;
        WTSFreeMemory(p.0 as _);
        if ft <= 0 { return None; }
        Some((ft as f64 / 10_000.0) - 11_644_473_600_000.0)
    }
}

fn onedrive() -> String {
    RegKey::predef(HKEY_CURRENT_USER).open_subkey(r"Software\Microsoft\OneDrive\Accounts\Personal").ok()
        .and_then(|k| k.get_value::<String, _>("UserEmail").ok()).unwrap_or_default()
}

#[tauri::command]
pub async fn account_info() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        let sid = sid().unwrap_or_default();
        let p = user_props();
        let email = p["email"].as_str().unwrap_or("").to_string();
        let user = std::env::var("USERNAME").unwrap_or_default();
        let pc = std::env::var("COMPUTERNAME").unwrap_or_default();
        let dom = std::env::var("USERDOMAIN").unwrap_or_default();
        let mut display = p["display"].as_str().unwrap_or("").to_string();
        if display.is_empty() { display = user.clone(); }
        let (win, build) = windows_name();
        let up = unsafe { windows::Win32::System::SystemInformation::GetTickCount64() } as f64;
        let od = onedrive();
        let kind = if email.contains('@') { "Microsoft account" } else if !dom.is_empty() && !dom.eq_ignore_ascii_case(&pc) { "Work or school (domain)" } else { "Local account" };
        json!({
            "name": display, "first": p["first"], "last": p["last"], "email": email,
            "kind": kind, "admin": is_admin(), "user": user, "domain": dom, "pc": pc,
            "windows": win, "build": build, "upMs": up, "signedIn": signed_in_at(),
            "profile": std::env::var("USERPROFILE").unwrap_or_default(),
            "onedrive": od, "pic": picture(&sid)
        })
    }).await.unwrap_or_else(|_| json!({}))
}

/// the buttons on the card: these really act on the PC
#[tauri::command]
pub async fn account_do(what: String) -> Result<(), String> {
    match what.as_str() {
        "settings" => util::shell_open("ms-settings:yourinfo", ""),
        "accounts" => util::shell_open("ms-settings:accounts", ""),
        "signin" => util::shell_open("ms-settings:signinoptions", ""),
        "others" => util::shell_open("ms-settings:otherusers", ""),
        "profile" => util::shell_open(&std::env::var("USERPROFILE").map_err(|e| e.to_string())?, ""),
        "lock" => unsafe { windows::Win32::System::Shutdown::LockWorkStation() }.map_err(|e| e.message().to_string()),
        "switch" => unsafe {
            use windows::Win32::System::RemoteDesktop::{WTSDisconnectSession, WTS_CURRENT_SERVER_HANDLE, WTS_CURRENT_SESSION};
            WTSDisconnectSession(Some(WTS_CURRENT_SERVER_HANDLE), WTS_CURRENT_SESSION, false).map_err(|e| e.message().to_string())
        },
        "signout" => unsafe {
            use windows::Win32::System::Shutdown::{ExitWindowsEx, EWX_LOGOFF, SHUTDOWN_REASON};
            ExitWindowsEx(EWX_LOGOFF, SHUTDOWN_REASON(0)).map_err(|e| e.message().to_string())
        },
        _ => Err("Unknown".into()),
    }
}
