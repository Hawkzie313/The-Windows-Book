//! My files (chapter X): the book's own file explorer.
//! Listing, drives and thumbnails are read straight from Windows (no PowerShell), so folders open fast.
//! Copy, move and delete go through Windows' own file operation (its progress window, "replace or skip",
//! and the Recycle Bin), so they behave exactly like File Explorer.

use crate::util;
use serde_json::{json, Value};
use std::os::windows::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::UNIX_EPOCH;

const HIDDEN: u32 = 0x2;
const SYSTEM: u32 = 0x4;
const READONLY: u32 = 0x1;
const REPARSE: u32 = 0x400;

fn wide(s: &str) -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() }
/// several paths for SHFileOperation: each ends with a 0, and the list with one more
fn wide_list(paths: &[String]) -> Vec<u16> {
    let mut v: Vec<u16> = vec![];
    for p in paths { v.extend(p.encode_utf16()); v.push(0); }
    v.push(0);
    v
}
fn ms(t: std::io::Result<std::time::SystemTime>) -> u64 {
    t.ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0)
}
fn abs(p: &str) -> Result<PathBuf, String> {
    let pb = PathBuf::from(p.trim());
    if p.len() > 2000 || !pb.is_absolute() || p.contains('\0') { return Err("Not a full path".into()); }
    Ok(pb)
}
fn paths_ok(paths: &[String]) -> Result<(), String> {
    if paths.is_empty() || paths.len() > 5000 { return Err("Nothing chosen".into()); }
    for p in paths { abs(p)?; }
    Ok(())
}

/* ---------- places: your folders and drives ---------- */
/// what a drive is made of: "nvme", "ssd" or "hdd" (Windows is asked once per drive; no admin rights needed)
fn disk_kind(letter: char) -> &'static str {
    use windows::Win32::{Foundation::CloseHandle, Storage::FileSystem::*, System::{Ioctl::*, IO::DeviceIoControl}};
    static KEPT: once_cell::sync::Lazy<std::sync::Mutex<std::collections::HashMap<char, &'static str>>> = once_cell::sync::Lazy::new(Default::default);
    if let Some(k) = KEPT.lock().ok().and_then(|k| k.get(&letter).copied()) { return k; }
    let w = wide(&format!(r"\\.\{letter}:"));
    let k = unsafe {
        let Ok(h) = CreateFileW(windows::core::PCWSTR(w.as_ptr()), 0, FILE_SHARE_READ | FILE_SHARE_WRITE, None, OPEN_EXISTING, FILE_FLAGS_AND_ATTRIBUTES(0), None) else { return "" };
        let ask = |id: STORAGE_PROPERTY_ID, out: &mut [u8]| {
            let q = STORAGE_PROPERTY_QUERY { PropertyId: id, QueryType: PropertyStandardQuery, ..Default::default() };
            let mut n = 0u32;
            DeviceIoControl(h, IOCTL_STORAGE_QUERY_PROPERTY, Some(&q as *const _ as *const _), std::mem::size_of_val(&q) as u32, Some(out.as_mut_ptr() as *mut _), out.len() as u32, Some(&mut n), None).is_ok()
        };
        let (mut d, mut s) = ([0u8; 1024], [0u8; 16]);
        // STORAGE_DEVICE_DESCRIPTOR: the bus is the number at 28 (17 = NVMe); seek penalty: one yes/no at 8
        let nvme = ask(StorageDeviceProperty, &mut d) && d[28] == 17;
        let k = if nvme { "nvme" } else if ask(StorageDeviceSeekPenaltyProperty, &mut s) { if s[8] != 0 { "hdd" } else { "ssd" } } else { "" };
        let _ = CloseHandle(h);
        k
    };
    if let Ok(mut m) = KEPT.lock() { m.insert(letter, k); }
    k
}
fn drives() -> Vec<Value> {
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::{GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives, GetVolumeInformationW};
    let mask = unsafe { GetLogicalDrives() };
    let mut out = vec![];
    for i in 0..26u32 {
        if mask & (1 << i) == 0 { continue; }
        let letter = (b'A' + i as u8) as char;
        let root = format!("{letter}:\\");
        let w = wide(&root);
        let kind = match unsafe { GetDriveTypeW(PCWSTR(w.as_ptr())) } { 2 => "usb", 3 => "fixed", 4 => "network", 5 => "cd", 6 => "ram", _ => "other" };
        let mut name = [0u16; 261];
        let has_vol = unsafe { GetVolumeInformationW(PCWSTR(w.as_ptr()), Some(&mut name), None, None, None, None) }.is_ok();
        let label = String::from_utf16_lossy(&name[..name.iter().position(|&c| c == 0).unwrap_or(0)]);
        let (mut free, mut total) = (0u64, 0u64);
        if has_vol { let _ = unsafe { GetDiskFreeSpaceExW(PCWSTR(w.as_ptr()), Some(&mut free), Some(&mut total), None) }; }
        let disk = if kind == "fixed" { disk_kind(letter) } else { "" };
        let sys = std::env::var("SystemDrive").is_ok_and(|s| s.starts_with(letter));
        out.push(json!({ "letter": letter.to_string(), "disk": disk, "sys": sys, "path": root, "label": label, "kind": kind, "free": free, "total": total, "ready": has_vol }));
    }
    out
}

#[tauri::command]
pub async fn fx_places() -> Value {
    let home = [("Desktop", dirs::desktop_dir(), "desktop"), ("Downloads", dirs::download_dir(), "downloads"), ("Documents", dirs::document_dir(), "documents"),
        ("Pictures", dirs::picture_dir(), "pictures"), ("Music", dirs::audio_dir(), "music"), ("Videos", dirs::video_dir(), "videos"), ("Home", dirs::home_dir(), "home")];
    let folders: Vec<Value> = home.iter().filter_map(|(n, p, k)| p.as_ref().filter(|p| p.is_dir()).map(|p| json!({ "name": n, "path": p.display().to_string(), "kind": k }))).collect();
    let d = tauri::async_runtime::spawn_blocking(drives).await.unwrap_or_default();
    json!({ "folders": folders, "drives": d })
}

/// the folders pinned in File Explorer's Quick access (read once; can take a second)
#[tauri::command]
pub async fn fx_quick() -> Value {
    let script = r#"$sh = New-Object -ComObject Shell.Application
$q = $sh.Namespace('shell:::{679f85cb-0220-4080-b29b-5540cc05aab6}')
$out = @()
if ($q) { foreach ($i in @($q.Items())) {
  try { $p = [string]$i.Path; if (-not $i.IsFolder -or -not $p -or -not (Test-Path -LiteralPath $p -PathType Container)) { continue }
    $pin = $null; try { $pin = $i.ExtendedProperty('System.Home.IsPinned') } catch { }
    $out += [pscustomobject]@{ name = [string]$i.Name; path = $p; pinned = [bool]$pin } } catch { } } }
ConvertTo-Json -InputObject @($out) -Compress | Out-File -Encoding utf8 '__OUT__'"#;
    match crate::ps::run_ps(script, false).await {
        Ok(Value::Array(a)) => {
            // Windows 11 marks pinned folders; older Windows can't tell, so every folder there counts
            let any = a.iter().any(|x| x["pinned"].as_bool() == Some(true));
            json!(a.into_iter().filter(|x| !any || x["pinned"].as_bool() == Some(true)).collect::<Vec<_>>())
        }
        Ok(v @ Value::Object(_)) => json!([v]),
        _ => json!([]),
    }
}

/* ---------- a folder's contents ---------- */
fn entry(name: String, md: &std::fs::Metadata, link_dir: bool) -> Value {
    let a = md.file_attributes();
    let dir = md.is_dir() || link_dir;
    json!({ "n": name, "d": dir, "s": if dir { Value::Null } else { json!(md.len()) }, "m": ms(md.modified()), "c": ms(md.created()),
            "h": a & HIDDEN != 0, "y": a & SYSTEM != 0, "r": a & READONLY != 0, "l": a & REPARSE != 0 })
}

#[tauri::command]
pub async fn fx_list(path: String) -> Result<Value, String> {
    let p = abs(&path)?;
    tauri::async_runtime::spawn_blocking(move || {
        let rd = std::fs::read_dir(&p).map_err(|e| match e.kind() {
            std::io::ErrorKind::NotFound => "This folder doesn’t exist (any more)".to_string(),
            std::io::ErrorKind::PermissionDenied => "Windows doesn’t let you open this folder".to_string(),
            _ => e.to_string(),
        })?;
        let mut items = vec![];
        for e in rd.flatten().take(100_000) {
            let name = e.file_name().to_string_lossy().to_string();
            let Ok(md) = e.metadata() else { continue };
            // a link to a folder (junction / symlink) opens like a folder
            let link_dir = md.file_attributes() & REPARSE != 0 && std::fs::metadata(e.path()).map(|m| m.is_dir()).unwrap_or(false);
            items.push(entry(name, &md, link_dir));
        }
        Ok(json!({ "path": p.display().to_string(), "items": items, "at": util::now_ms() }))
    }).await.map_err(|e| e.to_string())?
}

/// only the folders inside (for the tree on the left)
#[tauri::command]
pub async fn fx_dirs(path: String, hidden: bool) -> Result<Value, String> {
    let p = abs(&path)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut out: Vec<String> = std::fs::read_dir(&p).map_err(|e| e.to_string())?.flatten()
            .filter(|e| e.metadata().map(|m| (m.is_dir() || (m.file_attributes() & REPARSE != 0 && e.path().is_dir())) && (hidden || m.file_attributes() & (HIDDEN | SYSTEM) == 0)).unwrap_or(false))
            .map(|e| e.file_name().to_string_lossy().to_string()).take(5000).collect();
        out.sort_by_key(|a| a.to_lowercase());
        Ok(json!(out))
    }).await.map_err(|e| e.to_string())?
}

/// has the folder changed since it was listed? (a cheap look, for refreshing by itself)
#[tauri::command]
pub async fn fx_stamp(path: String) -> Result<Value, String> {
    let p = abs(&path)?;
    tauri::async_runtime::spawn_blocking(move || {
        let md = std::fs::metadata(&p).map_err(|e| e.to_string())?;
        let n = std::fs::read_dir(&p).map(|r| r.count()).unwrap_or(0);
        Ok(json!({ "m": ms(md.modified()), "n": n }))
    }).await.map_err(|e| e.to_string())?
}

/* ---------- open, open with, properties, show in Explorer ---------- */
fn shell_verb(file: &str, verb: &str, params: &str) -> Result<(), String> {
    use windows::core::PCWSTR;
    use windows::Win32::UI::Shell::{ShellExecuteExW, SEE_MASK_INVOKEIDLIST, SEE_MASK_NOASYNC, SHELLEXECUTEINFOW};
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    let (f, v, a) = (wide(file), wide(verb), wide(params));
    let mut sei = SHELLEXECUTEINFOW {
        cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32, fMask: SEE_MASK_NOASYNC | SEE_MASK_INVOKEIDLIST,
        lpVerb: if verb.is_empty() { PCWSTR::null() } else { PCWSTR(v.as_ptr()) }, lpFile: PCWSTR(f.as_ptr()),
        lpParameters: if params.is_empty() { PCWSTR::null() } else { PCWSTR(a.as_ptr()) }, nShow: SW_SHOWNORMAL.0, ..Default::default()
    };
    unsafe { ShellExecuteExW(&mut sei) }.map_err(|e| if e.code().0 as u32 == 0x800704C7 { "Cancelled".into() } else { e.message().to_string() })
}

#[tauri::command]
pub async fn fx_open(path: String, how: String) -> Result<bool, String> {
    let p = abs(&path)?.display().to_string();
    tauri::async_runtime::spawn_blocking(move || match how.as_str() {
        "with" => util::shell_open("rundll32.exe", &format!("shell32.dll,OpenAs_RunDLL {p}")),
        "props" => shell_verb(&p, "properties", ""),
        "explorer" => util::shell_open("explorer.exe", &format!("/select,\"{p}\"")),
        "folder" => util::shell_open("explorer.exe", &format!("\"{p}\"")),
        "admin" => shell_verb(&p, "runas", ""),
        // drives (Properties): Disk Cleanup and a read-only error check, for that drive only
        "cleanup" if p.len() == 3 => util::shell_open("cleanmgr.exe", &format!("/d {}", &p[..1])),
        "checkdisk" if p.len() == 3 => shell_verb("cmd.exe", "runas", &format!("/k chkdsk {}: /scan", &p[..1])),
        "edit" => shell_verb(&p, "edit", "").or_else(|_| util::shell_open("notepad.exe", &format!("\"{p}\""))),
        "terminal" => util::shell_open("wt.exe", &format!("-d \"{p}\"")).or_else(|_| util::shell_open("powershell.exe", &format!("-NoExit -Command Set-Location -LiteralPath '{}'", p.replace('\'', "''")))),
        _ => shell_verb(&p, "", ""),
    }).await.map_err(|e| e.to_string())??;
    Ok(true)
}

/* ---------- new, rename ---------- */
fn free_name(dir: &Path, base: &str, ext: &str) -> PathBuf {
    let mut p = dir.join(format!("{base}{ext}"));
    let mut n = 2;
    while p.exists() { p = dir.join(format!("{base} ({n}){ext}")); n += 1; }
    p
}
fn name_ok(n: &str) -> Result<(), String> {
    let t = n.trim();
    if t.is_empty() || t == "." || t == ".." { return Err("Type a name".into()); }
    if t.chars().any(|c| "\\/:*?\"<>|".contains(c) || (c as u32) < 32) { return Err("A name can’t have any of these: \\ / : * ? \" < > |".into()); }
    if t.ends_with('.') || t.len() > 255 { return Err("That name isn’t allowed by Windows".into()); }
    let stem = t.split('.').next().unwrap_or("").to_uppercase();
    if ["CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "LPT1", "LPT2", "LPT3"].contains(&stem.as_str()) { return Err("Windows keeps that name for itself".into()); }
    Ok(())
}

#[tauri::command]
pub fn fx_new(dir: String, kind: String) -> Result<Value, String> {
    let d = abs(&dir)?;
    let p = match kind.as_str() {
        "folder" => { let p = free_name(&d, "New folder", ""); std::fs::create_dir(&p).map_err(|e| e.to_string())?; p }
        "text" => { let p = free_name(&d, "New text document", ".txt"); std::fs::write(&p, b"").map_err(|e| e.to_string())?; p }
        _ => return Err("Invalid".into()),
    };
    Ok(json!({ "path": p.display().to_string(), "name": p.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default() }))
}

#[tauri::command]
pub fn fx_rename(path: String, name: String) -> Result<Value, String> {
    let p = abs(&path)?;
    name_ok(&name)?;
    let to = p.parent().ok_or("Invalid")?.join(name.trim());
    if to.exists() && to.to_string_lossy().to_lowercase() != p.to_string_lossy().to_lowercase() { return Err("Something with that name is already there".into()); }
    std::fs::rename(&p, &to).map_err(|e| if e.kind() == std::io::ErrorKind::PermissionDenied { "Windows says no — the file may be open in a program".into() } else { e.to_string() })?;
    Ok(json!({ "path": to.display().to_string() }))
}

/* ---------- copy, move, delete: Windows' own file operation ---------- */
fn file_op(func: u32, from: &[String], to: Option<&str>, flags: u16) -> Result<bool, String> {
    use windows::core::PCWSTR;
    use windows::Win32::UI::Shell::{SHFileOperationW, SHFILEOPSTRUCTW};
    let f = wide_list(from);
    let t = to.map(|x| wide_list(&[x.to_string()]));
    let hwnd = windows::Win32::Foundation::HWND(crate::tools::MAIN_HWND.load(Ordering::Relaxed) as *mut core::ffi::c_void);
    let mut op = SHFILEOPSTRUCTW {
        hwnd, wFunc: func, pFrom: PCWSTR(f.as_ptr()), pTo: t.as_ref().map(|t| PCWSTR(t.as_ptr())).unwrap_or(PCWSTR::null()),
        fFlags: flags, ..Default::default()
    };
    let r = unsafe { SHFileOperationW(&mut op) };
    if r != 0 && r != 0x4C7 { return Err(format!("Windows couldn’t finish it (code {r:#x})")); }
    Ok(r == 0 && !op.fAnyOperationsAborted.as_bool())
}
const FO_MOVE: u32 = 1;
const FO_COPY: u32 = 2;
const FO_DELETE: u32 = 3;
const FOF_NOCONFIRMATION: u16 = 0x10;
const FOF_ALLOWUNDO: u16 = 0x40;
const FOF_RENAMEONCOLLISION: u16 = 0x8;
const FOF_WANTNUKEWARNING: u16 = 0x4000;

/// to the Recycle Bin (for other parts of the book)
pub fn recycle(paths: &[std::path::PathBuf]) -> Result<bool, String> {
    let p: Vec<String> = paths.iter().map(|x| x.display().to_string()).collect();
    file_op(FO_DELETE, &p, None, FOF_NOCONFIRMATION | FOF_ALLOWUNDO)
}
#[tauri::command]
pub async fn fx_delete(paths: Vec<String>, permanent: bool) -> Result<bool, String> {
    paths_ok(&paths)?;
    tauri::async_runtime::spawn_blocking(move || {
        file_op(FO_DELETE, &paths, None, FOF_NOCONFIRMATION | if permanent { 0 } else { FOF_ALLOWUNDO | FOF_WANTNUKEWARNING })
    }).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fx_transfer(paths: Vec<String>, dest: String, mov: bool) -> Result<bool, String> {
    paths_ok(&paths)?;
    let d = abs(&dest)?;
    if !d.is_dir() { return Err("The folder to paste into is gone".into()); }
    let dl = d.display().to_string().to_lowercase();
    for p in &paths {
        let pl = p.to_lowercase();
        if dl == pl || dl.starts_with(&format!("{}\\", pl.trim_end_matches('\\'))) { return Err("A folder can’t go inside itself".into()); }
    }
    // pasting into the same folder makes "… - Copy" (as in File Explorer); moving there does nothing
    let same = paths.iter().all(|p| Path::new(p).parent().map(|x| x.display().to_string().to_lowercase()) == Some(dl.clone()));
    if same && mov { return Ok(true); }
    let ds = d.display().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        file_op(if mov { FO_MOVE } else { FO_COPY }, &paths, Some(&ds), FOF_ALLOWUNDO | if same { FOF_RENAMEONCOLLISION } else { 0 })
    }).await.map_err(|e| e.to_string())?
}

/* ---------- Windows' clipboard: files copied in File Explorer can be pasted here, and the other way ---------- */
#[tauri::command]
pub async fn fx_clip_get() -> Value {
    let script = "Add-Type -AssemblyName System.Windows.Forms
$l = [System.Windows.Forms.Clipboard]::GetFileDropList(); $cut = $false
try { $d = [System.Windows.Forms.Clipboard]::GetData('Preferred DropEffect'); if ($d) { $b = New-Object byte[] 4; [void]$d.Read($b, 0, 4); $cut = (($b[0] -band 2) -ne 0) } } catch { }
@{ paths = @($l); cut = $cut } | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'";
    crate::ps::run_ps(script, false).await.unwrap_or(json!({ "paths": [] }))
}
#[tauri::command]
pub async fn fx_clip_set(paths: Vec<String>, cut: bool) -> Result<bool, String> {
    paths_ok(&paths)?;
    let script = format!("{}Add-Type -AssemblyName System.Windows.Forms
$c = New-Object System.Collections.Specialized.StringCollection; foreach ($p in $A.p) {{ [void]$c.Add($p) }}
$d = New-Object System.Windows.Forms.DataObject; $d.SetFileDropList($c)
$m = New-Object IO.MemoryStream(,[byte[]]@($(if ($A.cut) {{ 2 }} else {{ 5 }}), 0, 0, 0)); $d.SetData('Preferred DropEffect', $m)
[System.Windows.Forms.Clipboard]::SetDataObject($d, $true)
@{{ ok = $true }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "p": paths, "cut": cut })));
    crate::ps::run_ps(&script, false).await.map(|_| true)
}

/* ---------- search: names under a folder, newest search wins ---------- */
static SEARCH_GEN: AtomicU64 = AtomicU64::new(0);
#[tauri::command]
pub async fn fx_search(root: String, query: String, hidden: bool) -> Result<Value, String> {
    let r = abs(&root)?;
    let gen = SEARCH_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    let words: Vec<String> = query.to_lowercase().split_whitespace().map(String::from).collect();
    if words.is_empty() { return Ok(json!({ "items": [], "done": true })); }
    tauri::async_runtime::spawn_blocking(move || {
        let start = std::time::Instant::now();
        let mut out = vec![];
        let mut stack = vec![r];
        let mut full = false;
        while let Some(dir) = stack.pop() {
            if SEARCH_GEN.load(Ordering::SeqCst) != gen { return json!({ "items": [], "stale": true }); }
            if start.elapsed().as_secs() > 45 || out.len() >= 3000 { full = true; break; }
            let Ok(rd) = std::fs::read_dir(&dir) else { continue };
            for e in rd.flatten() {
                let Ok(md) = e.metadata() else { continue };
                let a = md.file_attributes();
                if !hidden && a & (HIDDEN | SYSTEM) != 0 { continue; }
                let name = e.file_name().to_string_lossy().to_string();
                let low = name.to_lowercase();
                if words.iter().all(|w| low.contains(w.as_str())) {
                    let mut v = entry(name, &md, false);
                    v["p"] = json!(dir.display().to_string());
                    out.push(v);
                }
                if md.is_dir() && a & REPARSE == 0 { stack.push(e.path()); }
            }
        }
        json!({ "items": out, "done": !full })
    }).await.map_err(|e| e.to_string())
}
#[tauri::command]
pub fn fx_search_stop() { SEARCH_GEN.fetch_add(1, Ordering::SeqCst); }

/* ---------- thumbnails (pictures, videos, documents) from Windows' own thumbnail cache ---------- */
#[tauri::command]
pub async fn fx_thumb(path: String, size: u32) -> Result<Value, String> {
    let p = abs(&path)?.display().to_string();
    let size = size.clamp(16, 512) as i32;
    tauri::async_runtime::spawn_blocking(move || thumb(&p, size)).await.map_err(|e| e.to_string())?
}
fn thumb(path: &str, size: i32) -> Result<Value, String> {
    use base64::Engine;
    let (w, h, px) = picture(path, size, false)?;
    Ok(json!({ "w": w, "h": h, "rgba": base64::engine::general_purpose::STANDARD.encode(&px) }))
}
/// Windows' own picture of a file, folder or app (width, height, RGBA); icon: never what is inside the file
pub fn picture(path: &str, size: i32, icon: bool) -> Result<(i32, i32, Vec<u8>), String> {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::SIZE;
    use windows::Win32::Graphics::Gdi::*;
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_APARTMENTTHREADED};
    use windows::Win32::UI::Shell::{IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF_BIGGERSIZEOK, SIIGBF_ICONONLY, SIIGBF_RESIZETOFIT};
    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let w = wide(path);
        let f: IShellItemImageFactory = SHCreateItemFromParsingName(PCWSTR(w.as_ptr()), None).map_err(|e| e.message().to_string())?;
        let hb = f.GetImage(SIZE { cx: size, cy: size }, if icon { SIIGBF_ICONONLY } else { SIIGBF_RESIZETOFIT | SIIGBF_BIGGERSIZEOK }).map_err(|e| e.message().to_string())?;
        let mut bm = BITMAP::default();
        GetObjectW(HGDIOBJ(hb.0), std::mem::size_of::<BITMAP>() as i32, Some(&mut bm as *mut _ as *mut core::ffi::c_void));
        let (bw, bh) = (bm.bmWidth, bm.bmHeight.abs());
        if bw <= 0 || bh <= 0 || bw > 1024 || bh > 1024 { let _ = DeleteObject(HGDIOBJ(hb.0)); return Err("No picture".into()); }
        let mut bi = BITMAPINFO { bmiHeader: BITMAPINFOHEADER { biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32, biWidth: bw, biHeight: -bh, biPlanes: 1, biBitCount: 32, biCompression: 0, ..Default::default() }, ..Default::default() };
        let mut px = vec![0u8; (bw * bh * 4) as usize];
        let dc = GetDC(None);
        let got = GetDIBits(dc, hb, 0, bh as u32, Some(px.as_mut_ptr() as *mut core::ffi::c_void), &mut bi, DIB_RGB_COLORS);
        ReleaseDC(None, dc);
        let _ = DeleteObject(HGDIOBJ(hb.0));
        if got == 0 { return Err("No picture".into()); }
        // BGRA → RGBA; pictures without transparency come with alpha 0 everywhere
        let opaque = px.chunks(4).all(|c| c[3] == 0);
        for c in px.chunks_mut(4) { c.swap(0, 2); if opaque { c[3] = 255; } }
        Ok((bw, bh, px))
    }
}

/// a small piece of a text file, for the preview pane
#[tauri::command]
pub async fn fx_peek(path: String) -> Result<Value, String> {
    let p = abs(&path)?;
    tauri::async_runtime::spawn_blocking(move || {
        use std::io::Read;
        let mut f = std::fs::File::open(&p).map_err(|e| e.to_string())?;
        let mut b = vec![0u8; 32 * 1024];
        let n = f.read(&mut b).map_err(|e| e.to_string())?;
        b.truncate(n);
        if b.iter().take(4096).filter(|&&c| c == 0).count() > 2 { return Ok(json!({ "binary": true })); }
        Ok(json!({ "text": String::from_utf8_lossy(&b).to_string(), "more": n == b.capacity() }))
    }).await.map_err(|e| e.to_string())?
}

/// the size of a folder (everything inside), for Properties-style info; stops after 20 s
#[tauri::command]
pub async fn fx_size(path: String) -> Result<Value, String> { count(path, None).await }
/// the same for the folder you have chosen in the list: choosing another one stops the count
#[tauri::command]
pub async fn fx_size_sel(path: String) -> Result<Value, String> {
    let n = SEL.fetch_add(1, std::sync::atomic::Ordering::SeqCst) + 1;
    count(path, Some(n)).await
}
static SEL: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
async fn count(path: String, sel: Option<u64>) -> Result<Value, String> {
    let r = abs(&path)?;
    tauri::async_runtime::spawn_blocking(move || {
        let start = std::time::Instant::now();
        let (mut bytes, mut files, mut folders) = (0u64, 0u64, 0u64);
        let mut stack = vec![r];
        while let Some(d) = stack.pop() {
            if sel.is_some_and(|n| n != SEL.load(std::sync::atomic::Ordering::Relaxed)) { return json!({ "stopped": true }); }
            if start.elapsed().as_secs() > if sel.is_some() { 60 } else { 20 } { return json!({ "bytes": bytes, "files": files, "folders": folders, "partial": true }); }
            let Ok(rd) = std::fs::read_dir(&d) else { continue };
            for e in rd.flatten() {
                let Ok(md) = e.metadata() else { continue };
                if md.is_dir() { folders += 1; if md.file_attributes() & REPARSE == 0 { stack.push(e.path()); } } else { files += 1; bytes += md.len(); }
            }
        }
        json!({ "bytes": bytes, "files": files, "folders": folders })
    }).await.map_err(|e| e.to_string())
}

/* ---------- zip ---------- */
#[tauri::command]
pub async fn fx_zip(paths: Vec<String>, dest: String) -> Result<Value, String> {
    paths_ok(&paths)?;
    let d = abs(&dest)?;
    let first = Path::new(&paths[0]).file_stem().map(|x| x.to_string_lossy().to_string()).unwrap_or_else(|| "Archive".into());
    let base = if paths.len() == 1 { first } else { "Archive".into() };
    let to = free_name(&d, &base, ".zip").display().to_string();
    let script = format!("{}Compress-Archive -LiteralPath $A.p -DestinationPath $A.to -CompressionLevel Optimal -ErrorAction Stop
@{{ ok = $true }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "p": paths, "to": to })));
    crate::ps::run_ps(&script, false).await.map_err(|e| crate::ps::explain(&e))?;
    Ok(json!({ "path": to }))
}
#[tauri::command]
pub async fn fx_unzip(path: String) -> Result<Value, String> {
    let p = abs(&path)?;
    let dir = p.parent().ok_or("Invalid")?;
    let stem = p.file_stem().map(|x| x.to_string_lossy().to_string()).unwrap_or_else(|| "Extracted".into());
    let to = free_name(dir, &stem, "").display().to_string();
    let script = format!("{}Expand-Archive -LiteralPath $A.p -DestinationPath $A.to -ErrorAction Stop
@{{ ok = $true }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "p": p.display().to_string(), "to": to })));
    crate::ps::run_ps(&script, false).await.map_err(|e| crate::ps::explain(&e))?;
    Ok(json!({ "path": to }))
}

/* ---------- Recycle Bin ---------- */
#[tauri::command]
pub async fn fx_bin() -> Value {
    let script = r#"$sh = New-Object -ComObject Shell.Application; $rb = $sh.Namespace(10); $out = @()
foreach ($i in @($rb.Items())) { try {
  $from = [string]$i.ExtendedProperty('System.Recycle.DeletedFrom'); $when = $i.ExtendedProperty('System.Recycle.DateDeleted')
  $out += [pscustomobject]@{ n = [string]$i.Name; id = [string]$i.Path; from = $from; s = [int64]$i.Size; m = $(if ($when) { [int64]([DateTimeOffset]$when).ToUnixTimeMilliseconds() } else { 0 }); d = [bool]$i.IsFolder } } catch { } }
ConvertTo-Json -InputObject @($out) -Compress | Out-File -Encoding utf8 '__OUT__'"#;
    match crate::ps::run_ps(script, false).await { Ok(Value::Array(a)) => json!(a), Ok(v @ Value::Object(_)) => json!([v]), _ => json!([]) }
}
/// put things back where they were deleted from (ids are the Recycle Bin's own $R… paths)
#[tauri::command]
pub async fn fx_bin_restore(ids: Vec<String>) -> Result<Value, String> {
    paths_ok(&ids)?;
    let script = format!("{}$sh = New-Object -ComObject Shell.Application; $rb = $sh.Namespace(10); $n = 0; $bad = @()
foreach ($i in @($rb.Items())) {{ if ($A.ids -notcontains [string]$i.Path) {{ continue }}
  try {{ $from = [string]$i.ExtendedProperty('System.Recycle.DeletedFrom'); $name = [string]$i.Name; $ext = [IO.Path]::GetExtension([string]$i.Path)
    if ($ext -and -not $name.EndsWith($ext, [StringComparison]::OrdinalIgnoreCase)) {{ $name += $ext }}
    $to = Join-Path $from $name; if (Test-Path -LiteralPath $to) {{ throw ('Something called ' + $name + ' is already there') }}
    if (-not (Test-Path -LiteralPath $from)) {{ New-Item -ItemType Directory -Path $from -Force | Out-Null }}
    Move-Item -LiteralPath ([string]$i.Path) -Destination $to -ErrorAction Stop
    $info = Join-Path (Split-Path ([string]$i.Path)) ('$I' + (Split-Path ([string]$i.Path) -Leaf).Substring(2)); Remove-Item -LiteralPath $info -Force -ErrorAction SilentlyContinue; $n++
  }} catch {{ $bad += $_.Exception.Message }} }}
@{{ restored = $n; errors = @($bad) }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "ids": ids })));
    crate::ps::run_ps(&script, false).await
}
#[tauri::command]
pub async fn fx_bin_empty() -> Result<bool, String> {
    crate::ps::run_ps("Clear-RecycleBin -Force -ErrorAction SilentlyContinue\n@{ ok = $true } | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", false).await.map(|_| true)
}

/* ---------- Network: PCs on your network, and their shared folders ---------- */
#[tauri::command]
pub async fn fx_network(host: String) -> Value {
    if host.is_empty() {
        let script = r#"$sh = New-Object -ComObject Shell.Application; $out = @()
foreach ($i in @($sh.Namespace(18).Items())) { try { $p = [string]$i.Path; if ($p -like '\\*') { $out += [pscustomobject]@{ n = [string]$i.Name; path = $p } } } catch { } }
ConvertTo-Json -InputObject @($out) -Compress | Out-File -Encoding utf8 '__OUT__'"#;
        return match crate::ps::run_ps(script, false).await { Ok(Value::Array(a)) => json!(a), Ok(v @ Value::Object(_)) => json!([v]), _ => json!([]) };
    }
    let h = host.trim_start_matches('\\').trim_end_matches('\\').to_string();
    if h.is_empty() || h.len() > 64 || !h.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c)) { return json!([]); }
    let out = util::hidden_cmd("net.exe").args(["view", &format!("\\\\{h}"), "/all"]).output().await;
    let txt = out.map(|o| String::from_utf8_lossy(&o.stdout).to_string()).unwrap_or_default();
    // the share table: lines after the ---- line, "Name  Disk  …"
    let mut rows = vec![];
    let mut on = false;
    for l in txt.lines() {
        if l.starts_with("---") { on = true; continue; }
        if !on || l.trim().is_empty() { continue; }
        let parts: Vec<&str> = l.split("  ").filter(|x| !x.trim().is_empty()).collect();
        if parts.len() >= 2 && parts[1].trim().eq_ignore_ascii_case("disk") { rows.push(json!({ "n": parts[0].trim(), "path": format!("\\\\{h}\\{}", parts[0].trim()) })); }
    }
    json!(rows)
}

/// pin a folder to (or take it off) File Explorer's Quick access — the same list the book shows
#[tauri::command]
pub async fn fx_pin(path: String, on: bool) -> Result<bool, String> {
    let p = abs(&path)?.display().to_string();
    let script = format!("{}$sh = New-Object -ComObject Shell.Application
if ($A.on) {{ $f = $sh.Namespace($A.p); if (-not $f) {{ throw 'Folder not found' }}; $f.Self.InvokeVerb('pintohome') }}
else {{ $q = $sh.Namespace('shell:::{{679f85cb-0220-4080-b29b-5540cc05aab6}}'); foreach ($i in @($q.Items())) {{ if ([string]$i.Path -eq $A.p) {{ $i.InvokeVerb('unpinfromhome') }} }} }}
@{{ ok = $true }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "p": p, "on": on })));
    crate::ps::run_ps(&script, false).await.map(|_| true)
}

/* ---------- Properties (the book's own window) ---------- */
fn assoc(ext: &str, what: windows::Win32::UI::Shell::ASSOCSTR) -> String {
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::UI::Shell::{AssocQueryStringW, ASSOCF_NONE};
    if ext.is_empty() { return String::new(); }
    let e = wide(&format!(".{ext}"));
    let mut buf = [0u16; 512];
    let mut n = buf.len() as u32;
    let ok = unsafe { AssocQueryStringW(ASSOCF_NONE, what, PCWSTR(e.as_ptr()), PCWSTR::null(), Some(PWSTR(buf.as_mut_ptr())), &mut n) }.is_ok();
    if !ok { return String::new(); }
    String::from_utf16_lossy(&buf[..buf.iter().position(|&c| c == 0).unwrap_or(0)])
}
fn cluster_of(root: &str) -> u64 {
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceW;
    let w = wide(root);
    let (mut spc, mut bps, mut a, mut b) = (0u32, 0u32, 0u32, 0u32);
    if unsafe { GetDiskFreeSpaceW(PCWSTR(w.as_ptr()), Some(&mut spc), Some(&mut bps), Some(&mut a), Some(&mut b)) }.is_ok() { (spc as u64) * (bps as u64) } else { 4096 }
}
fn volume(root: &str) -> (String, String, u32) {
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::GetVolumeInformationW;
    let w = wide(root);
    let (mut name, mut fs) = ([0u16; 261], [0u16; 64]);
    let mut serial = 0u32;
    let _ = unsafe { GetVolumeInformationW(PCWSTR(w.as_ptr()), Some(&mut name), Some(&mut serial), None, None, Some(&mut fs)) };
    let s = |b: &[u16]| String::from_utf16_lossy(&b[..b.iter().position(|&c| c == 0).unwrap_or(0)]);
    (s(&name), s(&fs), serial)
}

#[tauri::command]
pub async fn fx_props(path: String) -> Result<Value, String> {
    let p = abs(&path)?;
    let ps = p.display().to_string();
    // a drive
    if ps.len() <= 3 && ps.ends_with(":\\") {
        let d = drives().into_iter().find(|d| d["path"].as_str() == Some(ps.as_str())).ok_or("This drive isn’t there")?;
        let (label, fs, serial) = volume(&ps);
        return Ok(json!({ "drive": true, "path": ps, "label": label, "fs": fs, "serial": format!("{:04X}-{:04X}", serial >> 16, serial & 0xFFFF),
            "kind": d["kind"], "free": d["free"], "total": d["total"], "cluster": cluster_of(&ps) }));
    }
    let md = std::fs::symlink_metadata(&p).map_err(|_| "This item isn’t there any more".to_string())?;
    let a = md.file_attributes();
    let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    let dir = md.is_dir();
    let root = format!("{}\\", ps.get(..2).unwrap_or("C:"));
    let cl = cluster_of(&root).max(512);
    let size = if dir { 0 } else { md.len() };
    let mut out = json!({
        "drive": false, "path": ps, "name": p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(),
        "where": p.parent().map(|x| x.display().to_string()).unwrap_or_default(), "dir": dir, "ext": ext,
        "size": size, "disk": if dir { 0 } else { size.div_ceil(cl) * cl },
        "created": ms(md.created()), "modified": ms(md.modified()), "accessed": ms(md.accessed()),
        "readonly": a & READONLY != 0, "hidden": a & HIDDEN != 0, "system": a & SYSTEM != 0, "archive": a & 0x20 != 0,
        "compressed": a & 0x800 != 0, "encrypted": a & 0x4000 != 0, "link": a & REPARSE != 0,
        "blocked": !dir && std::fs::metadata(format!("{ps}:Zone.Identifier")).is_ok(),
        "type": if dir { "File folder".to_string() } else { assoc(&ext, windows::Win32::UI::Shell::ASSOCSTR_FRIENDLYDOCNAME) },
        "app": if dir { String::new() } else { assoc(&ext, windows::Win32::UI::Shell::ASSOCSTR_FRIENDLYAPPNAME) },
    });
    // programs and shortcuts: the details Windows keeps inside them
    if !dir && ["exe", "dll", "msi", "sys", "lnk"].contains(&ext.as_str()) {
        let script = format!("{}$o = @{{}}
if ($A.p -like '*.lnk') {{ $s = (New-Object -ComObject WScript.Shell).CreateShortcut($A.p); $o.target = $s.TargetPath; $o.args = $s.Arguments; $o.startIn = $s.WorkingDirectory }}
else {{ $v = (Get-Item -LiteralPath $A.p).VersionInfo; $o.desc = $v.FileDescription; $o.product = $v.ProductName; $o.company = $v.CompanyName; $o.version = $v.FileVersion; $o.copyright = $v.LegalCopyright }}
$o | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "p": ps })));
        if let Ok(v) = crate::ps::run_ps(&script, false).await {
            for k in ["target", "args", "startIn", "desc", "product", "company", "version", "copyright"] {
                if let Some(s) = v[k].as_str() { if !s.trim().is_empty() { out[k] = json!(s.chars().take(400).collect::<String>()); } }
            }
        }
    }
    Ok(out)
}

/// Read-only / Hidden, as in the Properties window
#[tauri::command]
pub fn fx_set_attr(path: String, readonly: Option<bool>, hidden: Option<bool>) -> Result<Value, String> {
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::{SetFileAttributesW, FILE_FLAGS_AND_ATTRIBUTES};
    let p = abs(&path)?;
    let md = std::fs::symlink_metadata(&p).map_err(|e| e.to_string())?;
    let mut a = md.file_attributes();
    if let Some(r) = readonly { if r { a |= READONLY } else { a &= !READONLY } }
    if let Some(h) = hidden { if h { a |= HIDDEN } else { a &= !HIDDEN } }
    if a == 0 { a = 0x80; } // NORMAL
    let w = wide(&p.display().to_string());
    unsafe { SetFileAttributesW(PCWSTR(w.as_ptr()), FILE_FLAGS_AND_ATTRIBUTES(a)) }.map_err(|e| e.message().to_string())?;
    Ok(json!({ "ok": true }))
}

/// a file downloaded from the internet: take away Windows' "came from another computer" mark
#[tauri::command]
pub fn fx_unblock(path: String) -> Result<Value, String> {
    let p = abs(&path)?;
    std::fs::remove_file(format!("{}:Zone.Identifier", p.display())).map_err(|e| e.to_string())?;
    Ok(json!({ "ok": true }))
}

/// rename a drive (Windows asks for permission)
#[tauri::command]
pub async fn fx_label(letter: String, label: String) -> Result<Value, String> {
    let l = letter.chars().next().filter(|c| c.is_ascii_alphabetic()).ok_or("Invalid")?.to_ascii_uppercase();
    let t = label.trim();
    if t.chars().count() > 32 || t.chars().any(|c| "\\/:*?\"<>|".contains(c) || (c as u32) < 32) { return Err("A drive name can be 32 letters, without \\ / : * ? \" < > |".into()); }
    let script = format!("{}Set-Volume -DriveLetter $A.l -NewFileSystemLabel $A.t -ErrorAction Stop
@{{ ok = $true }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "l": l.to_string(), "t": t })));
    crate::ps::run_ps(&script, true).await.map_err(|e| crate::ps::explain(&e))?;
    Ok(json!({ "ok": true }))
}

/* ---------- disk images: mount and eject ---------- */
/// mount an .iso / .img (or .vhd / .vhdx, which needs permission) as a drive, like double-clicking it in File Explorer
#[tauri::command]
pub async fn fx_mount(path: String) -> Result<Value, String> {
    let p = abs(&path)?;
    let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    if !["iso", "img", "vhd", "vhdx"].contains(&ext.as_str()) { return Err("Only .iso, .img, .vhd and .vhdx files can be mounted".into()); }
    let script = format!("{}$i = Get-DiskImage -ImagePath $A.p -ErrorAction SilentlyContinue
if (-not $i -or -not $i.Attached) {{ $i = Mount-DiskImage -ImagePath $A.p -PassThru -ErrorAction Stop }}
$l = $null; for ($n = 0; $n -lt 20 -and -not $l; $n++) {{ $l = ($i | Get-Volume -ErrorAction SilentlyContinue | Where-Object DriveLetter | Select-Object -First 1).DriveLetter; if (-not $l) {{ Start-Sleep -Milliseconds 250 }} }}
@{{ letter = \"$l\" }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "p": p.display().to_string() })));
    let v = crate::ps::run_ps(&script, ext.starts_with("vhd")).await.map_err(|e| crate::ps::explain(&e))?;
    let l = v["letter"].as_str().unwrap_or("").chars().next().filter(|c| c.is_ascii_alphabetic());
    Ok(json!({ "path": l.map(|c| format!("{c}:\\")).unwrap_or_default() }))
}

/// eject a drive: a mounted image, a USB stick or a disc (the same as Eject in File Explorer)
#[tauri::command]
pub async fn fx_eject(letter: String) -> Result<Value, String> {
    let l = letter.chars().next().filter(|c| c.is_ascii_alphabetic()).ok_or("Invalid")?.to_ascii_uppercase();
    let script = format!("{}$img = Get-Volume -DriveLetter $A.l -ErrorAction SilentlyContinue | Get-DiskImage -ErrorAction SilentlyContinue
if ($img) {{ Dismount-DiskImage -ImagePath $img.ImagePath -ErrorAction Stop | Out-Null }}
else {{ (New-Object -ComObject Shell.Application).Namespace(17).ParseName(\"$($A.l):\\\").InvokeVerb('Eject'); Start-Sleep -Milliseconds 800 }}
@{{ ok = (-not (Test-Path \"$($A.l):\\\")) }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'", crate::ps::arg(json!({ "l": l.to_string() })));
    let v = crate::ps::run_ps(&script, false).await.map_err(|e| crate::ps::explain(&e))?;
    if v["ok"].as_bool() == Some(true) { Ok(json!({ "ok": true })) } else { Err("Windows could not eject it — a program may still be using it".into()) }
}
