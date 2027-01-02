//! PC Monitor › Processes: the list of Windows Task Manager, in the book. Apps, background processes and Windows processes,
//! each program with what belongs to it folded under it, and the same numbers: CPU, private memory, disk, network, GPU, power.
//! Everything comes from one question to Windows a second (NtQuerySystemInformation, as Task Manager does) and the rest is
//! remembered, so the list itself costs next to nothing. End task, efficiency mode, priority, switch to its window…
//! Windows' own vital processes (and the book itself) are protected: ending them would crash Windows or the book.

use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::ffi::c_void;
use std::sync::Mutex;
use std::time::Instant;
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
use windows::core::{BOOL, PCWSTR};
use windows::Win32::Foundation::{CloseHandle, HANDLE, HWND, LPARAM};
use windows::Win32::System::Threading::{OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};

/// ending one of these crashes Windows (or logs you off); Task Manager refuses or warns about them too
const VITAL: &[&str] = &["system", "registry", "memory compression", "smss.exe", "csrss.exe", "wininit.exe", "winlogon.exe", "services.exe",
    "lsass.exe", "lsaiso.exe", "fontdrvhost.exe", "dwm.exe", "system idle process", "secure system", "lsm.exe", "ntoskrnl.exe"];
/// what Task Manager calls "Windows processes" (with the vital ones): the system itself. Other programs of Windows are background ones
const SYSTEM: &[&str] = &["svchost.exe", "sihost.exe", "taskhostw.exe", "explorer.exe", "logonui.exe", "userinit.exe", "wudfhost.exe", "vmmem", "vmmemwsl"];
/// starting something does not make it theirs
const HOSTS: &[&str] = &["explorer.exe", "services.exe", "svchost.exe", "wininit.exe", "winlogon.exe", "userinit.exe", "sihost.exe", "taskhostw.exe",
    "smss.exe", "csrss.exe", "system", "runtimebroker.exe", "dllhost.exe", "taskmgr.exe", "wmiprvse.exe"];

fn vital(name: &str, pid: u32) -> bool { pid <= 4 || VITAL.contains(&name.to_lowercase().as_str()) }
fn wide(s: &str) -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() }
fn from_wide(b: &[u16]) -> String { String::from_utf16_lossy(&b[..b.iter().position(|c| *c == 0).unwrap_or(b.len())]) }

/* ---------- the one question: every process with its times, memory, reading and writing, and what its threads wait for ---------- */
#[link(name = "ntdll")]
unsafe extern "system" {
    fn NtQuerySystemInformation(class: u32, buf: *mut c_void, len: u32, ret: *mut u32) -> i32;
    fn NtQueryInformationProcess(h: HANDLE, class: u32, buf: *mut c_void, len: u32, ret: *mut u32) -> i32;
}
#[derive(Clone, Default, Debug)]
struct Raw { pid: u32, ppid: u32, name: String, created: i64, cpu: i64, mem: u64, io: u64, threads: u32, asleep: bool }

fn raw_list() -> Option<Vec<Raw>> {
    let mut buf: Vec<u64> = vec![0; 128 * 1024];      // u64, so the records are aligned
    for _ in 0..6 {
        let mut need = 0u32;
        let r = unsafe { NtQuerySystemInformation(5, buf.as_mut_ptr() as *mut c_void, (buf.len() * 8) as u32, &mut need) };
        if r == 0 { let bytes = unsafe { std::slice::from_raw_parts(buf.as_ptr() as *const u8, buf.len() * 8) }; return Some(parse(bytes)); }
        if r as u32 != 0xC000_0004 { return None; }   // only "too small" is worth another try
        buf = vec![0; (need as usize / 8 + 16 * 1024).max(buf.len() * 2)];
    }
    None
}
/// SYSTEM_PROCESS_INFORMATION (64-bit), record after record. The name points into the same buffer
fn parse(b: &[u8]) -> Vec<Raw> {
    let base = b.as_ptr() as usize;
    let u32_at = |o: usize| b.get(o..o + 4).map(|x| u32::from_le_bytes(x.try_into().unwrap())).unwrap_or(0);
    let u64_at = |o: usize| b.get(o..o + 8).map(|x| u64::from_le_bytes(x.try_into().unwrap())).unwrap_or(0);
    let (mut out, mut at) = (Vec::with_capacity(512), 0usize);
    while at + 256 <= b.len() {
        let n = u32_at(at + 4);
        let len = (u32_at(at + 56) & 0xffff) as usize;
        let name = (u64_at(at + 64) as usize).checked_sub(base).and_then(|o| b.get(o..o + len))
            .map(|x| String::from_utf16_lossy(&x.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect::<Vec<_>>())).unwrap_or_default();
        // every thread waits because it was put to sleep: what Task Manager shows as Suspended
        let asleep = n > 0 && (0..n as usize).all(|i| { let t = at + 256 + i * 80; u32_at(t + 68) == 5 && u32_at(t + 72) == 5 });
        let pid = u64_at(at + 80) as u32;
        out.push(Raw { pid, ppid: u64_at(at + 88) as u32, name: if pid == 0 { "System Idle Process".into() } else { name }, created: u64_at(at + 32) as i64,
                       cpu: (u64_at(at + 40) + u64_at(at + 48)) as i64, mem: u64_at(at + 8), io: u64_at(at + 232).wrapping_add(u64_at(at + 240)), threads: n, asleep });
        match u32_at(at) { 0 => break, next => at += next as usize }
    }
    out
}

/* ---------- where a program lies, without opening it (works for Windows' own ones too) ---------- */
fn drives() -> Vec<(String, String)> {
    use windows::Win32::Storage::FileSystem::QueryDosDeviceW;
    ('A'..='Z').filter_map(|c| {
        let d = format!("{c}:"); let mut buf = [0u16; 512];
        let n = unsafe { QueryDosDeviceW(PCWSTR(wide(&d).as_ptr()), Some(&mut buf)) };
        (n > 0).then(|| (from_wide(&buf), d))
    }).collect()
}
fn image_path(pid: u32, drives: &[(String, String)]) -> String {
    #[repr(C)]
    struct Q { pid: usize, len: u16, max: u16, buf: *mut u16 }
    let mut b = vec![0u16; 1024];
    let mut q = Q { pid: pid as usize, len: 0, max: 2046, buf: b.as_mut_ptr() };
    if unsafe { NtQuerySystemInformation(88, &mut q as *mut _ as *mut c_void, std::mem::size_of::<Q>() as u32, std::ptr::null_mut()) } != 0 { return String::new(); }
    let p = String::from_utf16_lossy(&b[..(q.len as usize / 2).min(b.len())]);
    if let Some((d, l)) = drives.iter().find(|(d, _)| p.len() > d.len() && p.starts_with(d.as_str()) && p.as_bytes()[d.len()] == b'\\') { return format!("{l}{}", &p[d.len()..]); }
    String::new()
}
/// the name and maker a program gives itself ("Google Chrome", "Google LLC")
fn about(exe: &str) -> (String, String) {
    use windows::Win32::Storage::FileSystem::{GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW};
    let p = wide(exe);
    unsafe {
        let n = GetFileVersionInfoSizeW(PCWSTR(p.as_ptr()), None);
        if n == 0 || n > 4 * 1024 * 1024 { return Default::default(); }
        let mut b = vec![0u8; n as usize];
        if GetFileVersionInfoW(PCWSTR(p.as_ptr()), None, n, b.as_mut_ptr() as *mut c_void).is_err() { return Default::default(); }
        let ask = |k: &str| -> Option<(*const u16, usize)> {
            let (mut at, mut len) = (std::ptr::null_mut::<c_void>(), 0u32);
            (VerQueryValueW(b.as_ptr() as *const c_void, PCWSTR(wide(k).as_ptr()), &mut at, &mut len).as_bool() && len > 0 && !at.is_null()).then_some((at as *const u16, len as usize))
        };
        let lang = ask("\\VarFileInfo\\Translation").filter(|x| x.1 >= 4).map(|(p, _)| format!("{:04x}{:04x}", *p, *p.add(1)));
        let get = |k: &str| lang.iter().map(String::as_str).chain(["040904b0", "040904e4"]).find_map(|l| ask(&format!("\\StringFileInfo\\{l}\\{k}")))
            .map(|(p, n)| from_wide(std::slice::from_raw_parts(p, n)).trim().chars().take(120).collect::<String>()).unwrap_or_default();
        (get("FileDescription"), get("CompanyName"))
    }
}

/* ---------- the windows on the desktop (Task Manager's "Apps") ---------- */
struct Win { h: isize, pid: u32, title: String, hung: bool }
fn app_windows() -> Vec<Win> {
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::UI::WindowsAndMessaging::*;
    unsafe extern "system" fn core_of(h: HWND, lp: LPARAM) -> BOOL {
        unsafe { let w = &mut *(lp.0 as *mut (u32, u32)); let mut pid = 0u32; GetWindowThreadProcessId(h, Some(&mut pid)); if pid != 0 && pid != w.0 { w.1 = pid; return false.into(); } true.into() }
    }
    unsafe extern "system" fn each(h: HWND, lp: LPARAM) -> BOOL {
        unsafe {
            let out = &mut *(lp.0 as *mut Vec<Win>);
            if !IsWindowVisible(h).as_bool() || GetWindow(h, GW_OWNER).is_ok_and(|o| !o.0.is_null()) { return true.into(); }
            let ex = GetWindowLongPtrW(h, GWL_EXSTYLE) as u32;
            if ex & WS_EX_TOOLWINDOW.0 != 0 || (ex & WS_EX_NOACTIVATE.0 != 0 && ex & WS_EX_APPWINDOW.0 == 0) { return true.into(); }
            let mut cloak = 0u32;
            let _ = DwmGetWindowAttribute(h, DWMWA_CLOAKED, &mut cloak as *mut _ as *mut c_void, 4);
            if cloak & 3 != 0 { return true.into(); }                     // kept ready by Windows, not on any desktop (2 = by the shell)
            let mut c = [0u16; 64]; let n = GetClassNameW(h, &mut c).max(0) as usize; let class = String::from_utf16_lossy(&c[..n]);
            if ["Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd"].contains(&class.as_str()) { return true.into(); }
            let mut buf = [0u16; 256];
            let n = GetWindowTextW(h, &mut buf);
            if n <= 0 { return true.into(); }
            let mut pid = 0u32;
            GetWindowThreadProcessId(h, Some(&mut pid));
            // a Store app lives in a frame of Windows': the program is the one inside it
            if class == "ApplicationFrameWindow" { let mut w = (pid, 0u32); let _ = EnumChildWindows(Some(h), Some(core_of), LPARAM(&mut w as *mut _ as isize)); if w.1 != 0 { pid = w.1; } }
            if pid != 0 { out.push(Win { h: h.0 as isize, pid, title: String::from_utf16_lossy(&buf[..n as usize]), hung: IsHungAppWindow(h).as_bool() }); }
            true.into()
        }
    }
    let mut out: Vec<Win> = vec![];
    unsafe { let _ = EnumWindows(Some(each), LPARAM(&mut out as *mut _ as isize)); }
    out
}

/// the services each process runs (svchost is many programs with one name)
fn services() -> HashMap<u32, Vec<String>> {
    use windows::Win32::System::Services::*;
    let mut out: HashMap<u32, Vec<String>> = HashMap::new();
    unsafe {
        let Ok(m) = OpenSCManagerW(PCWSTR::null(), PCWSTR::null(), SC_MANAGER_ENUMERATE_SERVICE) else { return out };
        let mut buf: Vec<u64> = vec![0; 30 * 1024];          // Windows takes at most 256 KB here, and goes on where it stopped
        let mut resume = 0u32;
        for _ in 0..8 {
        let (mut need, mut n) = (0u32, 0u32);
        let bytes = std::slice::from_raw_parts_mut(buf.as_mut_ptr() as *mut u8, buf.len() * 8);
        let all = EnumServicesStatusExW(m, SC_ENUM_PROCESS_INFO, SERVICE_WIN32, SERVICE_ACTIVE, Some(bytes), &mut need, &mut n, Some(&mut resume), PCWSTR::null()).is_ok();
        for s in std::slice::from_raw_parts(buf.as_ptr() as *const ENUM_SERVICE_STATUS_PROCESSW, n as usize) {
            if s.ServiceStatusProcess.dwProcessId != 0 && !s.lpDisplayName.is_null() { out.entry(s.ServiceStatusProcess.dwProcessId).or_default().push(s.lpDisplayName.to_string().unwrap_or_default()); }
        }
        if all || resume == 0 { break; }
        }
        let _ = CloseServiceHandle(m);
    }
    out
}

/* ---------- the GPU, per process and engine ---------- */
struct Gpu { q: windows::Win32::System::Performance::PDH_HQUERY, c: windows::Win32::System::Performance::PDH_HCOUNTER }
unsafe impl Send for Gpu {}
impl Gpu {
    fn new() -> Option<Gpu> {
        use windows::Win32::System::Performance::*;
        unsafe {
            let (mut q, mut c) = (PDH_HQUERY::default(), PDH_HCOUNTER::default());
            if PdhOpenQueryW(PCWSTR::null(), 0, &mut q) != 0 { return None; }
            let p = wide(r"\GPU Engine(*)\Utilization Percentage");
            if PdhAddEnglishCounterW(q, PCWSTR(p.as_ptr()), 0, &mut c) != 0 { PdhCloseQuery(q); return None; }
            PdhCollectQueryData(q);
            Some(Gpu { q, c })
        }
    }
    /// pid → (percent of its busiest engine, that engine's name)
    fn read(&self) -> HashMap<u32, (f64, String)> {
        use windows::Win32::System::Performance::*;
        let mut by: HashMap<(u32, String), f64> = HashMap::new();
        unsafe {
            if PdhCollectQueryData(self.q) != 0 { return HashMap::new(); }
            let (mut size, mut n) = (0u32, 0u32);
            if PdhGetFormattedCounterArrayW(self.c, PDH_FMT_DOUBLE, &mut size, &mut n, None) != PDH_MORE_DATA || size == 0 { return HashMap::new(); }
            let mut buf: Vec<u64> = vec![0; size as usize / 8 + 2];
            let items = buf.as_mut_ptr() as *mut PDH_FMT_COUNTERVALUE_ITEM_W;
            if PdhGetFormattedCounterArrayW(self.c, PDH_FMT_DOUBLE, &mut size, &mut n, Some(items)) != 0 { return HashMap::new(); }
            for it in std::slice::from_raw_parts(items, n as usize) {
                let v = it.FmtValue.Anonymous.doubleValue;
                if it.FmtValue.CStatus > 1 || v < 0.05 { continue; }
                if let Some(k) = engine(&it.szName.to_string().unwrap_or_default()) { *by.entry(k).or_default() += v; }
            }
        }
        let mut out: HashMap<u32, (f64, String)> = HashMap::new();
        for ((pid, e), v) in by { let o = out.entry(pid).or_default(); if v > o.0 { *o = (v.min(100.0), e); } }
        out
    }
}
impl Drop for Gpu { fn drop(&mut self) { unsafe { windows::Win32::System::Performance::PdhCloseQuery(self.q); } } }
/// "pid_4_luid_0x0_0x1_phys_0_eng_3_engtype_VideoDecode" → (4, "GPU 0 · Video Decode")
fn engine(n: &str) -> Option<(u32, String)> {
    let pid = n.strip_prefix("pid_")?.split('_').next()?.parse().ok()?;
    let phys = n.split("_phys_").nth(1)?.split('_').next()?;
    let t = n.split("_engtype_").nth(1)?;
    let mut name = String::new();
    for (i, c) in t.chars().enumerate() { if i > 0 && c.is_uppercase() && name.chars().last().is_some_and(|l| l.is_lowercase()) { name.push(' '); } name.push(c); }
    Some((pid, format!("GPU {phys} · {name}")))
}

/* ---------- what is remembered between two looks ---------- */
struct Known { created: i64, seq: u64, name: String, exe: String, desc: String, by: String, sys: bool }
#[derive(Default)]
struct St { at: Option<Instant>, last: HashMap<u32, (i64, i64, u64, u64)>, known: HashMap<u32, Known>, about: HashMap<String, (String, String)>, seq: u64, drives: Vec<(String, String)>,
            svc: HashMap<u32, Vec<String>>, svc_at: Option<Instant>, gpu: Option<Gpu> }
static ST: Lazy<Mutex<St>> = Lazy::new(Default::default);

const NETS: usize = 11;     // PROCESS_ENERGY_VALUES: how many bytes this process sent and received
/// bytes over the network since it started, and whether it runs in efficiency mode
fn by_handle(pid: u32) -> Option<(u64, bool)> {
    use windows::Win32::System::Threading::*;
    unsafe {
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut e = [0u64; 96]; let mut r = 0u32;
        let net = if NtQueryInformationProcess(h, 76, e.as_mut_ptr() as *mut c_void, 432, &mut r) == 0 { e[NETS] } else { 0 };
        let mut t = PROCESS_POWER_THROTTLING_STATE { Version: 1, ..Default::default() };
        let eco = GetProcessInformation(h, ProcessPowerThrottling, &mut t as *mut _ as *mut c_void, std::mem::size_of_val(&t) as u32).is_ok()
            && t.ControlMask & 1 == 1 && t.StateMask & 1 == 1 && GetPriorityClass(h) == IDLE_PRIORITY_CLASS.0;
        let _ = CloseHandle(h);
        Some((net, eco))
    }
}

/// which process each one belongs under: what started it, as long as that is a program and not Windows itself,
/// and a program with a window of its own stands by itself (a game started by its launcher)
fn roots(l: &[Raw], windowed: &HashSet<u32>, sys: impl Fn(u32) -> bool) -> HashMap<u32, u32> {
    let by: HashMap<u32, &Raw> = l.iter().map(|r| (r.pid, r)).collect();
    let up = |r: &Raw| -> Option<u32> {
        let p = by.get(&r.ppid)?;
        if r.ppid == r.pid || p.pid <= 4 || p.created > r.created || sys(r.pid) { return None; }      // the number was given to a newer one
        let (pn, n) = (p.name.to_lowercase(), r.name.to_lowercase());
        if HOSTS.contains(&pn.as_str()) || sys(p.pid) || (windowed.contains(&r.pid) && pn != n) { return None; }
        Some(p.pid)
    };
    l.iter().map(|r| {
        let (mut at, mut left) = (r, 40);
        while let Some(p) = up(at) { at = by[&p]; left -= 1; if left == 0 { break; } }
        (r.pid, at.pid)
    }).collect()
}
fn family(l: &[Raw], top: u32) -> HashSet<u32> {
    let born: HashMap<u32, i64> = l.iter().map(|r| (r.pid, r.created)).collect();
    let mut set: HashSet<u32> = HashSet::from([top]);
    loop {
        let before = set.len();
        for r in l { if set.contains(&r.ppid) && born.get(&r.ppid).is_some_and(|b| *b <= r.created) { set.insert(r.pid); } }
        if set.len() == before { return set; }
    }
}
fn start_secs(ft: i64) -> i64 { if ft <= 0 { 0 } else { ft / 10_000_000 - 11_644_473_600 } }

/// every process with its use right now. `since` = what the page already knows (names and places are sent once); `gpu` = those columns are shown
#[tauri::command]
pub async fn proc_list(since: u64, gpu: bool) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || look(since, gpu)).await.map_err(|e| e.to_string())?
}
fn look(since: u64, gpu: bool) -> Result<Value, String> {
    let mut g = ST.lock().map_err(|_| "busy")?;
    let st = &mut *g;
    if st.at.is_none_or(|t| t.elapsed().as_secs() > 10) {          // the first look, or the page was closed: two readings make a rate
        let l = raw_list().ok_or("Windows didn’t answer")?;
        st.last = l.iter().map(|r| (r.pid, (r.created, r.cpu, r.io, by_handle(r.pid).map(|x| x.0).unwrap_or(0)))).collect();
        st.at = Some(Instant::now()); st.gpu = None;
        if gpu { st.gpu = Gpu::new(); }
        std::thread::sleep(std::time::Duration::from_millis(250));
        st.drives = drives();
    }
    if gpu && st.gpu.is_none() { st.gpu = Gpu::new(); } else if !gpu { st.gpu = None; }
    let list = raw_list().ok_or("Windows didn’t answer")?;
    let secs = st.at.map(|t| t.elapsed().as_secs_f64()).unwrap_or(1.0).max(0.05);
    st.at = Some(Instant::now());
    if st.svc_at.is_none_or(|t| t.elapsed().as_secs() >= 15) { st.svc = services(); st.svc_at = Some(Instant::now()); }
    let wins = app_windows();
    let windowed: HashSet<u32> = wins.iter().map(|w| w.pid).collect();
    let mine = family(&list, std::process::id());
    let on_gpu = st.gpu.as_ref().map(|g| g.read()).unwrap_or_default();
    let n_cpu = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1) as f64;
    let windir = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into()).to_lowercase();

    // the new ones: what they are called and where they lie
    st.known.retain(|pid, k| list.iter().any(|r| r.pid == *pid && r.created == k.created));
    let mut fresh: Vec<Value> = vec![];
    for r in list.iter().filter(|r| r.pid != 0) {
        if !st.known.contains_key(&r.pid) {
            let exe = image_path(r.pid, &st.drives);
            let (desc, by) = if exe.is_empty() { Default::default() } else { if !st.about.contains_key(&exe) { if st.about.len() > 4000 { st.about.clear(); } st.about.insert(exe.clone(), about(&exe)); } st.about[&exe].clone() };
            let low = r.name.to_lowercase();
            let sys = (vital(&low, r.pid) || SYSTEM.contains(&low.as_str())) && (exe.is_empty() || exe.to_lowercase().starts_with(&windir));
            st.seq += 1;
            st.known.insert(r.pid, Known { created: r.created, seq: st.seq, name: r.name.clone(), exe, desc, by, sys });
        }
        let k = &st.known[&r.pid];
        if k.seq > since {
            fresh.push(json!({ "pid": r.pid, "ppid": r.ppid, "start": start_secs(r.created), "name": k.name, "exe": k.exe, "desc": k.desc, "by": k.by, "sys": k.sys,
                               "lock": vital(&k.name, r.pid) || mine.contains(&r.pid), "book": mine.contains(&r.pid) }));
        }
    }
    let root = roots(&list, &windowed, |p| st.known.get(&p).is_some_and(|k| k.sys));
    let (mem_total, mem_used, disk_busy, disk_bytes, gpu_load) = crate::monitor::totals();
    let mut next = HashMap::with_capacity(list.len());
    let (mut cpu_sum, mut threads, mut net_sum, mut io_sum) = (0f64, 0u64, 0f64, 0f64);
    let mut rows: Vec<(u32, f64, u64, f64, f64, u32, u32)> = Vec::with_capacity(list.len());
    for r in &list {
        if r.pid == 0 { continue; }
        let h = by_handle(r.pid);
        let was = st.last.get(&r.pid).filter(|w| w.0 == r.created);
        let net = h.map(|x| x.0).unwrap_or(0);
        next.insert(r.pid, (r.created, r.cpu, r.io, net));
        let (c, i, n) = was.map(|w| ((r.cpu - w.1).max(0) as f64 / 1e7 / secs / n_cpu * 100.0, r.io.saturating_sub(w.2) as f64 / secs, if w.3 > 0 { net.saturating_sub(w.3) as f64 / secs } else { 0.0 })).unwrap_or((0.0, 0.0, 0.0));
        let flags = r.asleep as u32 | (h.is_some_and(|x| x.1) as u32) << 1;
        cpu_sum += c; threads += r.threads as u64; net_sum += n; io_sum += i;
        rows.push((r.pid, c.min(100.0), r.mem, i, n, flags, r.threads));
    }
    st.last = next;
    // a program's reading and writing counts pipes and cached files too: never more than what the disks really did
    let k = match disk_bytes { Some(b) if io_sum > b && io_sum > 0.0 => b / io_sum, _ => 1.0 };
    let rows: Vec<Value> = rows.into_iter().map(|(pid, c, m, i, n, f, t)| {
        let g = on_gpu.get(&pid);
        json!([pid, root.get(&pid).copied().unwrap_or(pid), (c * 10.0).round() / 10.0, m, (i * k).round(), n.round(), g.map(|g| (g.0 * 10.0).round() / 10.0).unwrap_or(0.0), g.map(|g| g.1.as_str()).unwrap_or(""), f, t])
    }).collect();
    let wins: Vec<Value> = wins.iter().map(|w| json!({ "h": w.h as i64, "pid": w.pid, "title": w.title, "hung": w.hung })).collect();
    let svc: HashMap<String, &Vec<String>> = st.svc.iter().filter(|(p, _)| st.known.get(p).is_some_and(|k| k.name.eq_ignore_ascii_case("svchost.exe"))).map(|(p, v)| (p.to_string(), v)).collect();
    Ok(json!({ "seq": st.seq, "new": fresh, "rows": rows, "wins": wins, "svc": svc, "threads": threads, "cpu": cpu_sum.min(100.0),
               "mem": mem_used, "memTotal": mem_total, "disk": disk_busy, "net": net_sum, "gpu": gpu_load }))
}

/// the details of one process: command line, priority, parent, how long it has run
#[tauri::command]
pub async fn proc_info(pid: u32) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use windows::Win32::System::Threading::GetPriorityClass;
        let mut sys = System::new().map_err(|e| e.to_string())?;
        let p = Pid::from_u32(pid);
        sys.refresh_processes_specifics(ProcessesToUpdate::Some(&[p]), false, ProcessRefreshKind::nothing().with_cmd(UpdateKind::Always).with_disk_usage().with_memory().without_tasks());
        let pr = sys.process(p).ok_or("That program has closed")?;
        let cmd: Vec<String> = pr.cmd().iter().map(|s| s.to_string_lossy().to_string()).collect();
        let l = raw_list().unwrap_or_default();
        let me = l.iter().find(|r| r.pid == pid);
        let parent = me.and_then(|m| l.iter().find(|r| r.pid == m.ppid && r.created <= m.created)).map(|r| json!({ "pid": r.pid, "name": r.name }));
        let pri = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok().map(|h| { let c = GetPriorityClass(h); let _ = CloseHandle(h); c }) }.and_then(|c| PRI.iter().find(|x| x.1 == c).map(|x| x.0));
        let d = pr.disk_usage();
        Ok(json!({ "pid": pid, "cmd": cmd.join(" "), "parent": parent, "priority": pri, "run": pr.run_time(), "start": pr.start_time(),
                   "readTotal": d.total_read_bytes, "writeTotal": d.total_written_bytes, "virt": pr.virtual_memory() }))
    }).await.map_err(|e| e.to_string())?
}

/// may this one be ended or slowed? born = when it started, so a number Windows gave to a newer program is never touched
fn target(l: &[Raw], mine: &HashSet<u32>, pid: u32, born: Option<i64>) -> Result<String, (bool, String)> {
    let Some(r) = l.iter().find(|r| r.pid == pid) else { return Err((false, String::new())) };
    if born.is_some_and(|b| b != start_secs(r.created)) { return Err((false, String::new())); }
    if vital(&r.name, pid) || mine.contains(&pid) { Err((true, r.name.clone())) } else { Ok(r.name.clone()) }
}

/// End task (tree: with everything it started). Windows' vital processes and the book itself are refused.
#[tauri::command]
pub async fn proc_end(pids: Vec<u32>, born: Vec<i64>, tree: bool) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use windows::Win32::System::Threading::{TerminateProcess, PROCESS_TERMINATE};
        let l = raw_list().ok_or("Windows didn’t answer")?;
        let mine = family(&l, std::process::id());
        let mut want: Vec<(u32, Option<i64>)> = pids.iter().take(2000).enumerate().map(|(i, p)| (*p, born.get(i).copied())).collect();
        if tree { for (p, b) in want.clone() { if target(&l, &mine, p, b).is_ok() { for k in family(&l, p) { if !want.iter().any(|w| w.0 == k) { want.push((k, None)); } } } } }
        let (mut ended, mut refused, mut failed) = (0, vec![], vec![]);
        // children first, so a parent doesn't restart them
        for (pid, b) in want.iter().rev() {
            match target(&l, &mine, *pid, *b) {
                Err((true, n)) => refused.push(n),
                Err(_) => {}                                       // gone already
                Ok(n) => match unsafe { OpenProcess(PROCESS_TERMINATE, false, *pid).ok().map(|h| { let r = TerminateProcess(h, 1).is_ok(); let _ = CloseHandle(h); r }) } {
                    Some(true) => ended += 1,
                    _ => if raw_list().is_some_and(|l| l.iter().any(|r| r.pid == *pid)) { failed.push(n) } else { ended += 1 },
                },
            }
        }
        Ok(json!({ "ended": ended, "refused": refused, "failed": failed }))
    }).await.map_err(|e| e.to_string())?
}

/// Efficiency mode, the way Task Manager does it: lowest priority, and Windows runs it on slow, frugal cores
#[tauri::command]
pub async fn proc_eco(pids: Vec<u32>, on: bool) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use windows::Win32::System::Threading::*;
        let l = raw_list().ok_or("Windows didn’t answer")?;
        let mine = family(&l, std::process::id());
        let (mut done, mut failed) = (0, 0);
        for pid in pids.into_iter().take(2000) {
            if target(&l, &mine, pid, None).is_err() { failed += 1; continue; }
            let t = PROCESS_POWER_THROTTLING_STATE { Version: 1, ControlMask: on as u32, StateMask: on as u32 };
            let ok = unsafe { OpenProcess(PROCESS_SET_INFORMATION, false, pid).ok().map(|h| {
                let a = SetPriorityClass(h, if on { IDLE_PRIORITY_CLASS } else { NORMAL_PRIORITY_CLASS }).is_ok();
                let b = SetProcessInformation(h, ProcessPowerThrottling, &t as *const _ as *const c_void, std::mem::size_of_val(&t) as u32).is_ok();
                let _ = CloseHandle(h); a && b }) };
            if ok == Some(true) { done += 1 } else { failed += 1 }
        }
        Ok(json!({ "done": done, "failed": failed }))
    }).await.map_err(|e| e.to_string())?
}

/// one of a program's windows: go to it, or make it small or large. Only windows that are in the list
#[tauri::command]
pub fn proc_window(h: i64, what: String) -> Result<(), String> {
    use windows::Win32::UI::WindowsAndMessaging::*;
    if !app_windows().iter().any(|w| w.h as i64 == h) { return Err("That window has closed".into()); }
    let w = HWND(h as isize as *mut c_void);
    unsafe {
        match what.as_str() {
            "switch" => { if IsIconic(w).as_bool() { let _ = ShowWindowAsync(w, SW_RESTORE); } let _ = SetForegroundWindow(w); }
            "min" => { let _ = ShowWindowAsync(w, SW_MINIMIZE); }
            "max" => { let _ = ShowWindowAsync(w, SW_MAXIMIZE); }
            _ => return Err("Unknown action".into()),
        }
    }
    Ok(())
}

const PRI: &[(&str, u32)] = &[("realtime", 0x100), ("high", 0x80), ("above", 0x8000), ("normal", 0x20), ("below", 0x4000), ("low", 0x40)];

/// set how much CPU time Windows gives it (Realtime is left out on purpose: it can freeze the PC)
#[tauri::command]
pub fn proc_priority(pid: u32, level: String) -> Result<(), String> {
    use windows::Win32::System::Threading::{SetPriorityClass, PROCESS_CREATION_FLAGS, PROCESS_SET_INFORMATION};
    if vital(&raw_list().unwrap_or_default().into_iter().find(|r| r.pid == pid).map(|r| r.name).unwrap_or_default(), pid) { return Err("Windows needs this one as it is".into()); }
    let c = PRI.iter().find(|x| x.0 == level && x.0 != "realtime").ok_or("Unknown priority")?.1;
    unsafe {
        let h = OpenProcess(PROCESS_SET_INFORMATION, false, pid).map_err(|_| "Windows doesn't allow changing this one (it may need admin rights)".to_string())?;
        let r = SetPriorityClass(h, PROCESS_CREATION_FLAGS(c));
        let _ = CloseHandle(h);
        r.map_err(|e| e.message().to_string())
    }
}

/// open its folder with the file selected / search for it online / restart Windows Explorer
#[tauri::command]
pub fn proc_do(what: String, exe: String, name: String) -> Result<(), String> {
    match what.as_str() {
        "folder" => {
            if exe.is_empty() || !std::path::Path::new(&exe).is_file() { return Err("Windows doesn't say where this one is".into()); }
            crate::util::shell_open("explorer.exe", &format!("/select,\"{exe}\""))
        }
        "search" => {
            let q: String = name.chars().filter(|c| c.is_alphanumeric() || " ._-".contains(*c)).take(80).collect();
            crate::util::shell_open(&format!("https://www.google.com/search?q={}", q.replace(' ', "+") + "+process"), "")
        }
        // Windows' own Run box
        "run" => crate::util::shell_open("rundll32.exe", "shell32.dll,#61"),
        "explorer" => {
            // like Task Manager's Restart: end every explorer.exe of this user, then start it again
            let _ = std::process::Command::new("taskkill").args(["/f", "/im", "explorer.exe"]).creation_flags_hidden().status();
            std::thread::sleep(std::time::Duration::from_millis(600));
            crate::util::shell_open("explorer.exe", "")
        }
        _ => Err("Unknown action".into()),
    }
}

trait Hidden { fn creation_flags_hidden(&mut self) -> &mut Self; }
impl Hidden for std::process::Command {
    fn creation_flags_hidden(&mut self) -> &mut Self { use std::os::windows::process::CommandExt; self.creation_flags(0x0800_0000) }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn r(pid: u32, ppid: u32, name: &str, created: i64) -> Raw { Raw { pid, ppid, name: name.into(), created, ..Default::default() } }
    #[test]
    fn what_belongs_together() {
        let l = [r(10, 4, "explorer.exe", 1), r(20, 10, "chrome.exe", 2), r(21, 20, "chrome.exe", 3), r(22, 21, "chrome.exe", 4), r(30, 10, "steam.exe", 2), r(31, 30, "game.exe", 5), r(32, 31, "helper.exe", 6),
                 r(40, 50, "late.exe", 3), r(50, 10, "newer.exe", 9), r(60, 61, "a.exe", 1), r(61, 60, "b.exe", 1)];
        let m = roots(&l, &HashSet::from([20, 30, 31]), |_| false);
        assert_eq!([m[&21], m[&22], m[&20]], [20, 20, 20]);
        assert_eq!([m[&31], m[&32], m[&30]], [31, 31, 30]);        // a game with its own window stands by itself, with its helper
        assert_eq!(m[&40], 40);                                     // its parent's number belongs to something newer
        assert!(m.contains_key(&60));                               // a circle ends
        assert_eq!(family(&l, 20), HashSet::from([20, 21, 22]));
    }
    #[test]
    fn engines() {
        assert_eq!(engine("pid_4120_luid_0x00000000_0x0001_phys_0_eng_3_engtype_VideoDecode"), Some((4120, "GPU 0 · Video Decode".into())));
        assert_eq!(engine("pid_7_luid_0x0_0x1_phys_1_eng_0_engtype_3D").unwrap().1, "GPU 1 · 3D");
        assert!(engine("_Total").is_none());
    }
    #[test]
    fn the_real_list() {
        let l = raw_list().unwrap();
        let me = l.iter().find(|r| r.pid == std::process::id()).unwrap();
        assert!(me.name.ends_with(".exe") && me.mem > 1_000_000 && me.threads > 0 && !me.asleep && (start_secs(me.created) - crate::util::now_ms() as i64 / 1000).abs() < 3600);
        assert!(l.iter().any(|r| r.pid == 4 && r.name == "System"));
        let exe = image_path(me.pid, &drives());
        assert!(std::env::current_exe().unwrap().to_string_lossy().eq_ignore_ascii_case(&exe), "{exe}");
        let v = look(0, false).unwrap();
        assert_eq!(v["new"].as_array().unwrap().len(), v["rows"].as_array().unwrap().len());
        let next = look(v["seq"].as_u64().unwrap(), false).unwrap();
        assert!(next["new"].as_array().unwrap().len() < 60);
        assert!(!about("C:\\Windows\\explorer.exe").0.is_empty());
        assert!(services().values().map(Vec::len).sum::<usize>() > 20);
        // numbers and protection
        let mine = family(&l, std::process::id());
        assert!(target(&l, &mine, me.pid, None).is_err() && target(&l, &mine, 4, None).is_err());
        let e = l.iter().find(|r| r.name == "explorer.exe"); if let Some(e) = e { assert!(target(&l, &mine, e.pid, Some(1)).is_err() && target(&l, &mine, e.pid, Some(start_secs(e.created))).is_ok()); }
    }
}
