//! PC Monitor › Processes: like Windows Task Manager — every running program with its CPU, memory and disk use,
//! sorted any way you like; End task, End process tree, priority, open its folder, search for it online.
//! Windows' own vital processes (and the book itself) are protected: ending them would crash Windows or the book.

use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::Mutex;
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

struct St { sys: System, at: u64 }
static ST: Lazy<Mutex<Option<St>>> = Lazy::new(|| Mutex::new(None));

/// ending one of these crashes Windows (or logs you off); Task Manager refuses or warns about them too
const VITAL: &[&str] = &["system", "registry", "memory compression", "smss.exe", "csrss.exe", "wininit.exe", "winlogon.exe", "services.exe",
    "lsass.exe", "lsaiso.exe", "fontdrvhost.exe", "dwm.exe", "system idle process", "secure system", "lsm.exe", "ntoskrnl.exe"];

fn threads_and_parents() -> HashMap<u32, (u32, u32)> {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
    let mut out = HashMap::new();
    unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return out };
        let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut ok = Process32FirstW(snap, &mut e).is_ok();
        while ok {
            out.insert(e.th32ProcessID, (e.cntThreads, e.th32ParentProcessID));
            ok = Process32NextW(snap, &mut e).is_ok();
        }
        let _ = CloseHandle(snap);
    }
    out
}

/// processes with a window on the desktop (Task Manager's "Apps"), with the window's title
fn app_windows() -> HashMap<u32, String> {
    use windows::core::BOOL;
    use windows::Win32::Foundation::{HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetWindow, GetWindowLongPtrW, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible, GWL_EXSTYLE, GW_OWNER, WS_EX_TOOLWINDOW};
    unsafe extern "system" fn each(h: HWND, lp: LPARAM) -> BOOL {
        unsafe {
            let map = &mut *(lp.0 as *mut HashMap<u32, String>);
            if !IsWindowVisible(h).as_bool() { return true.into(); }
            if GetWindow(h, GW_OWNER).is_ok_and(|o| !o.0.is_null()) { return true.into(); }
            if (GetWindowLongPtrW(h, GWL_EXSTYLE) as u32) & WS_EX_TOOLWINDOW.0 != 0 { return true.into(); }
            let mut buf = [0u16; 256];
            let n = GetWindowTextW(h, &mut buf);
            if n <= 0 { return true.into(); }
            let mut pid = 0u32;
            GetWindowThreadProcessId(h, Some(&mut pid));
            if pid != 0 { map.entry(pid).or_insert_with(|| String::from_utf16_lossy(&buf[..n as usize])); }
            true.into()
        }
    }
    let mut map: HashMap<u32, String> = HashMap::new();
    unsafe { let _ = EnumWindows(Some(each), LPARAM(&mut map as *mut _ as isize)); }
    map
}

fn own_family(sys: &System) -> HashSet<u32> {
    // the book and everything it started (its pages run in WebView2 processes under it)
    let me = std::process::id();
    let mut set: HashSet<u32> = HashSet::from([me]);
    loop {
        let before = set.len();
        for (pid, p) in sys.processes() {
            if let Some(pp) = p.parent() { if set.contains(&pp.as_u32()) { set.insert(pid.as_u32()); } }
        }
        if set.len() == before { break; }
    }
    set
}

fn vital(name: &str, pid: u32) -> bool { pid <= 4 || VITAL.contains(&name.to_lowercase().as_str()) }

fn with_sys<R>(f: impl FnOnce(&mut System, f64) -> R) -> Result<R, String> {
    let mut g = ST.lock().map_err(|_| "busy")?;
    if g.is_none() {
        let mut sys = System::new().map_err(|e| e.to_string())?;
        sys.refresh_processes_specifics(ProcessesToUpdate::All, true, kind());
        *g = Some(St { sys, at: crate::util::now_ms() });
        std::thread::sleep(std::time::Duration::from_millis(250));   // CPU use needs two readings
    }
    let st = g.as_mut().unwrap();
    st.sys.refresh_processes_specifics(ProcessesToUpdate::All, true, kind());
    let now = crate::util::now_ms();
    let secs = (now.saturating_sub(st.at) as f64 / 1000.0).max(0.1);
    st.at = now;
    Ok(f(&mut st.sys, secs))
}
fn kind() -> ProcessRefreshKind {
    ProcessRefreshKind::nothing().with_cpu().with_memory().with_disk_usage().with_exe(UpdateKind::OnlyIfNotSet).without_tasks()
}

/// every process with its use right now
#[tauri::command]
pub async fn proc_list() -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let tp = threads_and_parents();
        let apps = app_windows();
        with_sys(|sys, secs| {
            let n_cpu = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1) as f32;
            let mine = own_family(sys);
            let win = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into()).to_lowercase();
            let (mut threads, mut cpu_sum) = (0u64, 0f32);
            let list: Vec<Value> = sys.processes().iter().map(|(pid, p)| {
                let id = pid.as_u32();
                let name = p.name().to_string_lossy().to_string();
                let exe = p.exe().map(|e| e.display().to_string()).unwrap_or_default();
                let (th, ppid) = tp.get(&id).copied().unwrap_or((0, p.parent().map(|x| x.as_u32()).unwrap_or(0)));
                threads += th as u64;
                let cpu = (p.cpu_usage() / n_cpu).clamp(0.0, 100.0);
                cpu_sum += cpu;
                let d = p.disk_usage();
                let kind = if apps.contains_key(&id) { "app" } else if id <= 4 || exe.is_empty() || exe.to_lowercase().starts_with(&win) { "win" } else { "bg" };
                json!({ "pid": id, "ppid": ppid, "name": name, "exe": exe, "cpu": (cpu * 10.0).round() / 10.0, "mem": p.memory(),
                        "disk": ((d.read_bytes + d.written_bytes) as f64 / secs).round(), "th": th, "kind": kind,
                        "title": apps.get(&id), "start": p.start_time(), "lock": vital(&name, id) || mine.contains(&id),
                        "book": mine.contains(&id) })
            }).collect();
            json!({ "procs": list, "threads": threads, "cpu": cpu_sum.min(100.0), "at": crate::util::now_ms() })
        })
    }).await.map_err(|e| e.to_string())?
}

const PRI: &[(&str, u32)] = &[("realtime", 0x100), ("high", 0x80), ("above", 0x8000), ("normal", 0x20), ("below", 0x4000), ("low", 0x40)];

/// the details of one process: command line, priority, parent, how long it has run
#[tauri::command]
pub async fn proc_info(pid: u32) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Threading::{GetPriorityClass, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
        let mut g = ST.lock().map_err(|_| "busy")?;
        let Some(st) = g.as_mut() else { return Err("Not ready".to_string()) };
        let p = Pid::from_u32(pid);
        st.sys.refresh_processes_specifics(ProcessesToUpdate::Some(&[p]), false, ProcessRefreshKind::nothing().with_cmd(UpdateKind::OnlyIfNotSet).with_exe(UpdateKind::OnlyIfNotSet).without_tasks());
        let pr = st.sys.process(p).ok_or("That program has closed")?;
        let cmd: Vec<String> = pr.cmd().iter().map(|s| s.to_string_lossy().to_string()).collect();
        let parent = pr.parent().and_then(|pp| st.sys.process(pp).map(|x| json!({ "pid": pp.as_u32(), "name": x.name().to_string_lossy() })));
        let pri = unsafe {
            OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok().map(|h| { let c = GetPriorityClass(h); let _ = CloseHandle(h); c })
        }.and_then(|c| PRI.iter().find(|x| x.1 == c).map(|x| x.0));
        let d = pr.disk_usage();
        Ok(json!({ "pid": pid, "cmd": cmd.join(" "), "parent": parent, "priority": pri, "run": pr.run_time(), "start": pr.start_time(),
                   "readTotal": d.total_read_bytes, "writeTotal": d.total_written_bytes, "virt": pr.virtual_memory() }))
    }).await.map_err(|e| e.to_string())?
}

/// End task (tree: with everything it started). Windows' vital processes and the book itself are refused.
#[tauri::command]
pub async fn proc_end(pids: Vec<u32>, tree: bool) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Threading::{OpenProcess, TerminateProcess, PROCESS_TERMINATE};
        with_sys(|sys, _| {
            let mine = own_family(sys);
            let mut want: Vec<u32> = pids.clone();
            if tree {
                let mut i = 0;
                while i < want.len() {
                    let parent = want[i];
                    for (pid, p) in sys.processes() {
                        let id = pid.as_u32();
                        if p.parent().map(|x| x.as_u32()) == Some(parent) && !want.contains(&id) { want.push(id); }
                    }
                    i += 1;
                }
            }
            let (mut ended, mut refused, mut failed) = (0, vec![], vec![]);
            // children first, so a parent doesn't restart them
            for pid in want.iter().rev() {
                let name = sys.process(Pid::from_u32(*pid)).map(|p| p.name().to_string_lossy().to_string()).unwrap_or_default();
                if vital(&name, *pid) || mine.contains(pid) { refused.push(name); continue; }
                let ok = unsafe { OpenProcess(PROCESS_TERMINATE, false, *pid).ok().map(|h| { let r = TerminateProcess(h, 1).is_ok(); let _ = CloseHandle(h); r }) };
                match ok { Some(true) => ended += 1, _ => failed.push(name) }
            }
            json!({ "ended": ended, "refused": refused, "failed": failed })
        })
    }).await.map_err(|e| e.to_string())?
}

/// set how much CPU time Windows gives it (Realtime is left out on purpose: it can freeze the PC)
#[tauri::command]
pub fn proc_priority(pid: u32, level: String) -> Result<(), String> {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{OpenProcess, SetPriorityClass, PROCESS_CREATION_FLAGS, PROCESS_SET_INFORMATION};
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
