/* =========================================================
   THE WINDOWS BOOK — PC monitor (Rust port of monitor.js)

   Only runs while the PC Monitor page is open (stops 6 s after the
   page stops asking). One background thread, no helper programs:
   - WMI: hardware that doesn't change (CPU, RAM sticks, disks, GPU,
     board, BIOS), drives every 10 s, ACPI CPU temperature
   - Windows CPU counters (sysinfo) + GlobalMemoryStatusEx: CPU/RAM, 2 s
   - NVML (nvml.dll, comes with the NVIDIA driver): GPU usage, temp,
     VRAM, clocks, power, fan — read directly instead of nvidia-smi
   - Windows performance counters (PDH, English names so any Windows
     language works): disk activity + speed, GPU for non-NVIDIA
   - Windows itself (every 10 min): disk health, hardware errors (WHEA),
     unexpected shutdowns, blue screens, CPU microcode
   - optional: LibreHardwareMonitor's web server (localhost:8085)
   - disk SMART details need admin: read only when you press the button
   ========================================================= */

use crate::{ps, util};
use once_cell::sync::Lazy;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use wmi::{Variant, WMIConnection};

type Row = HashMap<String, Variant>;

#[derive(Default)]
struct Nv {
    name: Option<String>, driver: Option<String>, load: Option<f64>, temp: Option<f64>,
    vram_used: Option<f64>, vram_total: Option<f64>, clock: Option<f64>, mem_clock: Option<f64>,
    power: Option<f64>, power_limit: Option<f64>, fan: Option<f64>, at: u64,
}
struct PerfDisk { i: String, busy: f64, rd: i64, wr: i64 }
struct Perf { disks: Vec<PerfDisk>, gpu: Option<(f64, f64)> }

#[derive(Default)]
struct State {
    stat: Option<Value>,
    cpu: Option<f64>,
    cores: Option<Vec<f64>>,
    mem: Option<(u64, u64)>,
    uptime: Option<f64>,
    drives: Option<Vec<Value>>,
    cpu_temp: Option<f64>,
    lhm: Option<Value>,
    nv: Option<Nv>,
    perf: Option<Perf>,
    health: Option<Value>,
    smart: Option<Value>,
}
static STATE: Lazy<Mutex<State>> = Lazy::new(|| Mutex::new(State::default()));
static LAST_ASK: AtomicU64 = AtomicU64::new(0);
static RUNNING: AtomicBool = AtomicBool::new(false);
static SMART_LOADED: AtomicBool = AtomicBool::new(false);

fn with<R>(f: impl FnOnce(&mut State) -> R) -> R {
    let mut g = STATE.lock().unwrap_or_else(|e| e.into_inner());
    f(&mut g)
}

/* ---------- WMI value helpers ---------- */
fn v_str(r: &Row, k: &str) -> String {
    match r.get(k) {
        Some(Variant::String(s)) => s.trim().to_string(),
        Some(v) => v_f64(v).map(|n| n.to_string()).unwrap_or_default(),
        None => String::new(),
    }
}
fn v_f64(v: &Variant) -> Option<f64> {
    Some(match v {
        Variant::I1(n) => *n as f64, Variant::I2(n) => *n as f64, Variant::I4(n) => *n as f64, Variant::I8(n) => *n as f64,
        Variant::UI1(n) => *n as f64, Variant::UI2(n) => *n as f64, Variant::UI4(n) => *n as f64, Variant::UI8(n) => *n as f64,
        Variant::R4(n) => *n as f64, Variant::R8(n) => *n,
        Variant::String(s) => s.trim().parse().ok()?, // WMI sends uint64 as text
        _ => return None,
    })
}
fn v_num(r: &Row, k: &str) -> Option<f64> {
    r.get(k).and_then(v_f64)
}
fn query(con: &WMIConnection, q: &str) -> Vec<Row> {
    con.raw_query::<Row>(q).unwrap_or_default()
}

/// "41,5 °C", "1 240 RPM", "5.700,0 MHz", "3.424 V" → numbers (LHM writes values in your Windows language)
pub fn num(v: &Value) -> Option<f64> {
    static GROUP: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(\d)[\s\u{00a0}\u{202f}']+(\d)").unwrap());
    static NUM: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"-?[\d.,]+").unwrap());
    let raw = match v {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        other => other.to_string(),
    };
    let mut s = raw;
    loop {
        let t = GROUP.replace_all(&s, "$1$2").to_string();
        if t == s { break; }
        s = t;
    }
    let mut s = NUM.find(&s)?.as_str().to_string();
    if s.contains(',') && s.contains('.') {
        s = if s.rfind(',') > s.rfind('.') { s.replace('.', "").replacen(',', ".", 1) } else { s.replace(',', "") };
    } else {
        s = s.replacen(',', ".", 1);
    }
    // parseFloat: the longest valid number at the start
    let mut end = 0;
    let b = s.as_bytes();
    let mut dot = false;
    for (i, c) in b.iter().enumerate() {
        match c {
            b'-' if i == 0 => {}
            b'0'..=b'9' => end = i + 1,
            b'.' if !dot => dot = true,
            _ => break,
        }
    }
    s[..end].parse::<f64>().ok().filter(|n| n.is_finite())
}

/* ---------- once: hardware that doesn't change ---------- */
const MEMORY_TYPES: &[&str] = &["Unknown", "Other", "DRAM", "Synchronous DRAM", "Cache DRAM", "EDO", "EDRAM", "VRAM", "SRAM", "RAM", "ROM", "FLASH", "EEPROM", "FEPROM", "EPROM", "CDRAM", "3DRAM", "SDRAM", "SGRAM", "RDRAM", "DDR", "DDR2", "DDR2 FB-DIMM", "Reserved", "DDR3", "FBD2", "DDR4", "LPDDR", "LPDDR2", "LPDDR3", "LPDDR4", "Logical non-volatile device", "HBM", "HBM2", "DDR5", "LPDDR5"];
const FORM_FACTORS: &[&str] = &["Unknown", "Other", "SIP", "DIP", "ZIP", "SOJ", "Proprietary", "SIMM", "DIMM", "TSOP", "PGA", "RIMM", "SODIMM", "SRIMM", "SMD", "SSMP", "QFP", "TQFP", "SOIC", "LCC", "PLCC", "BGA", "FPBGA", "LGA"];
const DISK_VENDORS: &[(&str, &str)] = &[
    ("WESTERN.*", "Western Digital"), ("^WDC.*", "Western Digital"), ("WD.*", "Western Digital"), ("TOSHIBA.*", "Toshiba"),
    ("HITACHI.*", "Hitachi"), ("^IC.*", "Hitachi"), ("^HTS.*", "Hitachi"), ("SANDISK.*", "SanDisk"), ("KINGSTON.*", "Kingston Technology"),
    ("^SONY.*", "Sony"), ("TRANSCEND.*", "Transcend"), ("SAMSUNG.*", "Samsung"), ("^ST.*", "Seagate"), ("^STI .*", "SimpleTech"),
    ("^D...-.*", "IBM"), ("^IBM.*", "IBM"), ("^FUJITSU.*", "Fujitsu"), ("^MP.*", "Fujitsu"), ("^MK.*", "Toshiba"), ("MAXTO.*", "Maxtor"),
    ("PIONEER.*", "Pioneer"), ("PHILIPS.*", "Philips"), ("QUANTUM.*", "Quantum Technology"), ("FIREBALL.*", "Quantum Technology"),
    ("^VBOX.*", "VirtualBox"), ("CORSAIR.*", "Corsair Components"), ("CRUCIAL.*", "Crucial"), ("ECM.*", "ECM"), ("INTEL.*", "INTEL"),
    ("EVO.*", "Samsung"), ("APPLE.*", "Apple"),
];
fn disk_vendor(model: &str) -> String {
    let m = model.to_uppercase();
    let mut out = "";
    for (p, name) in DISK_VENDORS {
        // the last match wins (like systeminformation); "^ST" must not match "^STI "
        let hit = if *p == "^ST.*" { m.starts_with("ST") && !m.starts_with("STI ") } else { regex::Regex::new(p).map(|r| r.is_match(&m)).unwrap_or(false) };
        if hit { out = name; }
    }
    out.to_string()
}
fn disk_num(dev: &str) -> Option<u32> {
    let u = dev.to_uppercase();
    let i = u.find("PHYSICALDRIVE")?;
    u[i + 13..].chars().take_while(|c| c.is_ascii_digit()).collect::<String>().parse().ok()
}
const BUS_TYPES: &[&str] = &["Unknown", "SCSI", "ATAPI", "ATA", "1394", "SSA", "Fibre Channel", "USB", "RAID", "iSCSI", "SAS", "SATA", "SD", "MMC", "Virtual", "File Backed Virtual", "Storage Spaces", "NVMe", "SCM", "UFS"];
fn bus_name(n: Option<f64>) -> String {
    n.and_then(|n| BUS_TYPES.get(n as usize)).unwrap_or(&"Unknown").to_string()
}
fn media_name(n: Option<f64>) -> &'static str {
    match n.map(|n| n as u32) { Some(3) => "HDD", Some(4) => "SSD", Some(5) => "SCM", _ => "Unspecified" }
}

fn cpu_name(raw: &str) -> String {
    // systeminformation: (R)→®, (TM)→™, (C)→©, "CPU" removed; first word = manufacturer
    let ws = |s: &str| s.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut b = raw.split('@').next().unwrap_or("").to_string();
    for (a, z) in [("(R)", "®"), ("(r)", "®"), ("(TM)", "™"), ("(tm)", "™"), ("(C)", "©")] {
        b = b.replace(a, z);
    }
    b = ws(&b.replace("CPU", ""));
    let low = b.to_lowercase();
    let maker = if low.contains("intel") { "Intel".to_string() } else if low.contains("amd") { "AMD".to_string() }
        else if low.contains("qemu") { "QEMU".to_string() } else if low.contains("hygon") { "Hygon".to_string() } else { String::new() };
    let mut parts: Vec<&str> = b.split(' ').collect();
    if !parts.is_empty() { parts.remove(0); }
    let brand = parts.join(" ");
    let maker = if maker.is_empty() { b.split(' ').next().unwrap_or("").to_string() } else { maker };
    format!("{maker} {brand}").trim().to_string()
}

fn gpu_vram_from_registry() -> Vec<(String, f64)> {
    use winreg::{enums::HKEY_LOCAL_MACHINE, RegKey};
    let mut out = vec![];
    let Ok(cls) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(r"SYSTEM\ControlSet001\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}") else { return out };
    for name in cls.enum_keys().flatten() {
        let Ok(k) = cls.open_subkey(&name) else { continue };
        let Ok(id) = k.get_value::<String, _>("MatchingDeviceId") else { continue };
        let size = k.get_raw_value("HardwareInformation.qwMemorySize").ok().and_then(|v| {
            let b = &v.bytes;
            (b.len() >= 8).then(|| u64::from_le_bytes(b[..8].try_into().unwrap()) as f64)
        });
        if let Some(s) = size {
            out.push((id.to_uppercase(), s));
        }
    }
    out
}

fn wmi_date(s: &str) -> String {
    // "20260416000000.000000+000" → "2026-04-16"
    if s.len() >= 8 && s[..8].bytes().all(|c| c.is_ascii_digit()) {
        format!("{}-{}-{}", &s[..4], &s[4..6], &s[6..8])
    } else {
        s.to_string()
    }
}

fn load_static() -> Value {
    let Ok(con) = WMIConnection::new() else { return Value::Null };
    let procs = query(&con, "SELECT Name, NumberOfCores, NumberOfLogicalProcessors, MaxClockSpeed, CurrentClockSpeed, SocketDesignation FROM Win32_Processor");
    let p0 = procs.first().cloned().unwrap_or_default();
    let sum = |k: &str| procs.iter().filter_map(|p| v_num(p, k)).sum::<f64>();
    let ghz = |k: &str| v_num(&p0, k).map(|m| (m / 10.0).round() / 100.0);
    let cpu = json!({
        "name": cpu_name(&v_str(&p0, "Name")),
        "cores": sum("NumberOfCores"), "threads": sum("NumberOfLogicalProcessors"),
        "ghz": ghz("MaxClockSpeed"), "maxGhz": ghz("MaxClockSpeed"),
        "socket": v_str(&p0, "SocketDesignation")
    });

    let ram: Vec<Value> = query(&con, "SELECT Capacity, BankLabel, Tag, MemoryType, SMBIOSMemoryType, ConfiguredClockSpeed, Speed, FormFactor, Manufacturer, PartNumber FROM Win32_PhysicalMemory")
        .iter()
        .filter(|m| v_num(m, "Capacity").unwrap_or(0.0) > 0.0)
        .map(|m| {
            let tag_n: String = v_str(m, "Tag").chars().filter(|c| c.is_ascii_digit()).collect();
            let bank = v_str(m, "BankLabel") + &if tag_n.is_empty() { String::new() } else { format!("/{tag_n}") };
            let t = v_num(m, "MemoryType").filter(|n| *n > 0.0).or(v_num(m, "SMBIOSMemoryType")).unwrap_or(0.0) as usize;
            let mhz = v_num(m, "ConfiguredClockSpeed").filter(|n| *n > 0.0).or(v_num(m, "Speed")).unwrap_or(0.0);
            let ff = v_num(m, "FormFactor").unwrap_or(0.0) as usize;
            json!({ "slot": bank, "size": v_num(m, "Capacity"), "type": MEMORY_TYPES.get(t), "mhz": mhz,
                    "maker": v_str(m, "Manufacturer"), "part": v_str(m, "PartNumber"), "form": FORM_FACTORS.get(ff) })
        })
        .collect();

    // disks: Win32_DiskDrive + media / bus type from MSFT_PhysicalDisk
    let storage = WMIConnection::with_namespace_path(r"ROOT\Microsoft\Windows\Storage").ok();
    let phys = storage.as_ref().map(|s| query(s, "SELECT FriendlyName, SerialNumber, Model, MediaType, BusType, Size FROM MSFT_PhysicalDisk")).unwrap_or_default();
    let disks: Vec<Value> = query(&con, "SELECT DeviceID, Caption, Size, InterfaceType, Status, SerialNumber FROM Win32_DiskDrive")
        .iter()
        .filter(|d| v_num(d, "Size").unwrap_or(0.0) > 0.0)
        .map(|d| {
            let caption = v_str(d, "Caption");
            let serial = v_str(d, "SerialNumber");
            let mut typ = if caption.contains("SSD") { "SSD".to_string() } else { "HD".to_string() };
            let mut iface = v_str(d, "InterfaceType");
            let hit = phys.iter().find(|p| !serial.is_empty() && v_str(p, "SerialNumber") == serial)
                .or_else(|| phys.iter().find(|p| v_str(p, "FriendlyName").replace("Msft ", "Microsoft") == caption));
            if let Some(p) = hit {
                let model = v_str(p, "Model").to_lowercase();
                typ = match v_num(p, "MediaType").map(|n| n as u32) {
                    Some(3) => "HD".into(), Some(4) => "SSD".into(), Some(5) => "SCM".into(),
                    _ if model.contains("virtual") || model.contains("vbox") => "Virtual".into(),
                    _ => "Unspecified".into(),
                };
                iface = bus_name(v_num(p, "BusType"));
            }
            let status = v_str(d, "Status").to_lowercase();
            let smart = match status.as_str() { "ok" => "Ok", "degraded" => "Degraded", "pred fail" => "Predicted Failure", _ => "Unknown" };
            json!({ "n": disk_num(&v_str(d, "DeviceID")), "name": caption, "vendor": disk_vendor(&caption), "type": typ, "iface": iface,
                    "size": v_num(d, "Size"), "temp": Value::Null, "smart": smart })
        })
        .collect();

    let vram = gpu_vram_from_registry();
    static SKIP: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)basic display|virtual|parsec|meta").unwrap());
    let gpus: Vec<Value> = query(&con, "SELECT Name, AdapterCompatibility, AdapterRAM, PNPDeviceID FROM Win32_VideoController")
        .iter()
        .filter(|g| { let m = v_str(g, "Name"); !m.is_empty() && !SKIP.is_match(&m) })
        .map(|g| {
            let pnp = v_str(g, "PNPDeviceID").to_uppercase();
            let mb = vram.iter().filter(|(id, _)| pnp.starts_with(id.as_str())).map(|(id, s)| (id.len(), *s)).max_by_key(|(l, _)| *l)
                .map(|(_, s)| s).or(v_num(g, "AdapterRAM")).map(|b| (b / 1048576.0).round());
            json!({ "model": v_str(g, "Name"), "vram": mb, "vendor": v_str(g, "AdapterCompatibility") })
        })
        .collect();

    let mut labels = Map::new();
    for l in query(&con, "SELECT Caption, VolumeName FROM Win32_LogicalDisk") {
        let n = v_str(&l, "Caption");
        if !n.is_empty() {
            labels.insert(n.to_uppercase(), json!(v_str(&l, "VolumeName")));
        }
    }
    let b = query(&con, "SELECT Manufacturer, Product, Version FROM Win32_BaseBoard").into_iter().next().unwrap_or_default();
    let bi = query(&con, "SELECT Manufacturer, SMBIOSBIOSVersion, ReleaseDate FROM Win32_BIOS").into_iter().next().unwrap_or_default();
    let os = query(&con, "SELECT Caption, Version FROM Win32_OperatingSystem").into_iter().next().unwrap_or_default();
    json!({
        "cpu": cpu, "ram": ram, "disks": disks, "gpus": gpus, "labels": labels,
        "board": { "maker": v_str(&b, "Manufacturer"), "model": v_str(&b, "Product"), "version": v_str(&b, "Version") },
        "bios": { "vendor": v_str(&bi, "Manufacturer"), "version": v_str(&bi, "SMBIOSBIOSVersion"), "date": wmi_date(&v_str(&bi, "ReleaseDate")) },
        "os": format!("{} {}", v_str(&os, "Caption"), v_str(&os, "Version")).trim(),
        "host": host_name()
    })
}

/// the PC's name as Windows shows it (what Node's os.hostname() gave)
fn host_name() -> String {
    use winreg::{enums::HKEY_LOCAL_MACHINE, RegKey};
    RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey(r"SYSTEM\CurrentControlSet\Services\Tcpip\Parameters")
        .and_then(|k| k.get_value::<String, _>("Hostname"))
        .unwrap_or_else(|_| std::env::var("COMPUTERNAME").unwrap_or_default())
}

/* ---------- every 2 s: CPU + memory ---------- */
fn fast(sys: &mut sysinfo::System) {
    sys.refresh_cpu_usage();
    let cores: Vec<f64> = sys.cpus().iter().map(|c| c.usage() as f64).collect();
    let total = if cores.is_empty() { 0.0 } else { cores.iter().sum::<f64>() / cores.len() as f64 };
    let mut ms = windows::Win32::System::SystemInformation::MEMORYSTATUSEX {
        dwLength: std::mem::size_of::<windows::Win32::System::SystemInformation::MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };
    let mem = unsafe { windows::Win32::System::SystemInformation::GlobalMemoryStatusEx(&mut ms) }.ok()
        .map(|_| (ms.ullTotalPhys, ms.ullTotalPhys.saturating_sub(ms.ullAvailPhys)));
    let up = unsafe { windows::Win32::System::SystemInformation::GetTickCount64() } as f64 / 1000.0;
    with(|s| {
        s.cpu = Some(total);
        s.cores = Some(cores);
        if mem.is_some() { s.mem = mem; }
        s.uptime = Some(up);
    });
}

/* ---------- every 10 s: drives, temperature, LHM sensors ---------- */
fn slow() {
    if let Ok(con) = WMIConnection::new() {
        let drives: Vec<Value> = query(&con, "SELECT Caption, FileSystem, Size, FreeSpace FROM Win32_LogicalDisk")
            .iter()
            .filter_map(|f| {
                let size = v_num(f, "Size").unwrap_or(0.0);
                if size <= 0.0 { return None; }
                let used = size - v_num(f, "FreeSpace").unwrap_or(0.0);
                let c = v_str(f, "Caption");
                Some(json!({ "mount": c, "fs": c, "type": v_str(f, "FileSystem"), "size": size, "used": used,
                             "use": ((100.0 * used / size) * 100.0).round() / 100.0 }))
            })
            .collect();
        with(|s| s.drives = Some(drives));
    }
    temps();
}
/// the temperatures that don't come from the book's own reader: every 10 s, every second during a stress test
fn temps() {
    // ACPI thermal zone (most PCs hide it; LibreHardwareMonitor gives the real one)
    let t = WMIConnection::with_namespace_path(r"ROOT\WMI").ok().and_then(|c| {
        let v: Vec<f64> = query(&c, "SELECT CurrentTemperature FROM MSAcpi_ThermalZoneTemperature").iter()
            .filter_map(|r| v_num(r, "CurrentTemperature")).map(|k| ((k / 10.0 - 273.15) * 10.0).round() / 10.0).collect();
        (!v.is_empty()).then(|| v.iter().sum::<f64>() / v.len() as f64)
    });
    with(|s| s.cpu_temp = t.filter(|t| *t > 0.0));
    // LibreHardwareMonitor's web server — only when the book's own reader isn't giving numbers
    let lhm = if crate::sensors::latest().is_some() { None } else { tauri::async_runtime::block_on(read_lhm()) };
    with(|s| s.lhm = lhm);
}

/* ---------- NVIDIA: NVML (the library nvidia-smi uses) ---------- */
fn read_nv(nvml: &nvml_wrapper::Nvml) -> Option<Nv> {
    use nvml_wrapper::enum_wrappers::device::{Clock, TemperatureSensor};
    let d = nvml.device_by_index(0).ok()?; // the first GPU is the main one
    let mem = d.memory_info().ok();
    Some(Nv {
        name: d.name().ok(),
        driver: nvml.sys_driver_version().ok(),
        load: d.utilization_rates().ok().map(|u| u.gpu as f64),
        temp: d.temperature(TemperatureSensor::Gpu).ok().map(|t| t as f64),
        vram_used: mem.as_ref().map(|m| (m.used as f64 / 1048576.0).round()),
        vram_total: mem.as_ref().map(|m| (m.total as f64 / 1048576.0).round()),
        clock: d.clock_info(Clock::Graphics).ok().map(|c| c as f64),
        mem_clock: d.clock_info(Clock::Memory).ok().map(|c| c as f64),
        power: d.power_usage().ok().map(|p| (p as f64 / 10.0).round() / 100.0),
        power_limit: d.enforced_power_limit().ok().map(|p| (p as f64 / 10.0).round() / 100.0),
        fan: d.fan_speed(0).ok().map(|f| f as f64),
        at: util::now_ms(),
    })
}

/* ---------- Windows performance counters (PDH) ---------- */
mod pdh {
    use windows::core::PCWSTR;
    use windows::Win32::System::Performance::*;

    pub struct Pdh {
        q: PDH_HQUERY,
        idle: PDH_HCOUNTER, rd: PDH_HCOUNTER, wr: PDH_HCOUNTER,
        gpu: Option<(PDH_HCOUNTER, PDH_HCOUNTER)>,
    }
    fn w(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }
    fn add(q: PDH_HQUERY, path: &str) -> Option<PDH_HCOUNTER> {
        let mut c = PDH_HCOUNTER::default();
        let p = w(path);
        (unsafe { PdhAddEnglishCounterW(q, PCWSTR(p.as_ptr()), 0, &mut c) } == 0).then_some(c)
    }
    impl Pdh {
        pub fn new(with_gpu: bool) -> Option<Self> {
            let mut q = PDH_HQUERY::default();
            if unsafe { PdhOpenQueryW(PCWSTR::null(), 0, &mut q) } != 0 {
                return None;
            }
            let idle = add(q, r"\PhysicalDisk(*)\% Idle Time")?;
            let rd = add(q, r"\PhysicalDisk(*)\Disk Read Bytes/sec")?;
            let wr = add(q, r"\PhysicalDisk(*)\Disk Write Bytes/sec")?;
            let gpu = if with_gpu {
                add(q, r"\GPU Engine(*)\Utilization Percentage").zip(add(q, r"\GPU Adapter Memory(*)\Dedicated Usage"))
            } else {
                None
            };
            unsafe { PdhCollectQueryData(q) }; // rates need two samples
            Some(Self { q, idle, rd, wr, gpu })
        }
        pub fn collect(&self) -> bool {
            unsafe { PdhCollectQueryData(self.q) == 0 }
        }
        /// (instance name, value) for every instance of a wildcard counter
        pub fn values(&self, c: PDH_HCOUNTER) -> Vec<(String, f64)> {
            let (mut size, mut count) = (0u32, 0u32);
            let r = unsafe { PdhGetFormattedCounterArrayW(c, PDH_FMT_DOUBLE, &mut size, &mut count, None) };
            if r != PDH_MORE_DATA || size == 0 {
                return vec![];
            }
            let mut buf = vec![0u8; size as usize + 16];
            let items = buf.as_mut_ptr() as *mut PDH_FMT_COUNTERVALUE_ITEM_W;
            if unsafe { PdhGetFormattedCounterArrayW(c, PDH_FMT_DOUBLE, &mut size, &mut count, Some(items)) } != 0 {
                return vec![];
            }
            (0..count as usize)
                .filter_map(|i| unsafe {
                    let it = &*items.add(i);
                    if it.FmtValue.CStatus != 0 && it.FmtValue.CStatus != 1 { return None; } // PDH_CSTATUS_VALID_DATA / NEW_DATA
                    Some((it.szName.to_string().unwrap_or_default(), it.FmtValue.Anonymous.doubleValue))
                })
                .collect()
        }
        pub fn idle(&self) -> PDH_HCOUNTER { self.idle }
        pub fn rd(&self) -> PDH_HCOUNTER { self.rd }
        pub fn wr(&self) -> PDH_HCOUNTER { self.wr }
        pub fn gpu(&self) -> Option<(PDH_HCOUNTER, PDH_HCOUNTER)> { self.gpu }
    }
    impl Drop for Pdh {
        fn drop(&mut self) {
            unsafe { PdhCloseQuery(self.q) };
        }
    }
}

fn read_perf(p: &pdh::Pdh) -> Option<Perf> {
    if !p.collect() {
        return None;
    }
    let rd: HashMap<String, f64> = p.values(p.rd()).into_iter().collect();
    let wr: HashMap<String, f64> = p.values(p.wr()).into_iter().collect();
    let disks = p.values(p.idle()).into_iter().filter(|(n, _)| n != "_Total")
        .map(|(n, idle)| PerfDisk { busy: (100.0 - idle).max(0.0), rd: rd.get(&n).copied().unwrap_or(0.0) as i64, wr: wr.get(&n).copied().unwrap_or(0.0) as i64, i: n })
        .collect();
    let gpu = p.gpu().map(|(eng, mem)| {
        static RE: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"luid_(0x[0-9a-fA-F]+_0x[0-9a-fA-F]+).*engtype_(.+)$").unwrap());
        let mut by: HashMap<String, f64> = HashMap::new();
        for (n, v) in p.values(eng) {
            if let Some(m) = RE.captures(&n) {
                *by.entry(format!("{}|{}", &m[1], &m[2])).or_default() += v;
            }
        }
        let util = by.values().fold(0.0f64, |a, b| a.max(*b));
        let ded = p.values(mem).into_iter().fold(0.0f64, |a, (_, v)| a.max(v));
        (util.min(100.0), ded)
    });
    Some(Perf { disks, gpu })
}

/* ---------- health: Windows' own records (no admin), every 10 min ---------- */
mod evt {
    use windows::core::PCWSTR;
    use windows::Win32::System::EventLog::*;

    /// (event id, time created as FILETIME) of matching System events, newest first
    pub fn events(xpath: &str) -> Vec<(u16, u64)> {
        let mut out = vec![];
        let chan: Vec<u16> = "System".encode_utf16().chain(std::iter::once(0)).collect();
        let q: Vec<u16> = xpath.encode_utf16().chain(std::iter::once(0)).collect();
        let Ok(rs) = (unsafe { EvtQuery(None, PCWSTR(chan.as_ptr()), PCWSTR(q.as_ptr()), (EvtQueryChannelPath.0 | EvtQueryReverseDirection.0) as u32) }) else { return out };
        let ctx = unsafe { EvtCreateRenderContext(None, EvtRenderContextSystem.0 as u32) }.ok();
        let mut buf = vec![0u8; 8192];
        loop {
            let mut ev = [0isize; 32];
            let mut got = 0u32;
            if unsafe { EvtNext(rs, &mut ev, 2000, 0, &mut got) }.is_err() || got == 0 {
                break;
            }
            for h in ev.iter().take(got as usize) {
                let h = EVT_HANDLE(*h);
                let (mut used, mut props) = (0u32, 0u32);
                let ok = ctx.is_some_and(|c| unsafe { EvtRender(Some(c), h, EvtRenderEventValues.0 as u32, buf.len() as u32, Some(buf.as_mut_ptr() as _), &mut used, &mut props) }.is_ok());
                if ok {
                    let vals = buf.as_ptr() as *const EVT_VARIANT;
                    let (id, t) = unsafe {
                        ((*vals.add(EvtSystemEventID.0 as usize)).Anonymous.UInt16Val, (*vals.add(EvtSystemTimeCreated.0 as usize)).Anonymous.FileTimeVal)
                    };
                    out.push((id, t));
                }
                let _ = unsafe { EvtClose(h) };
            }
        }
        if let Some(c) = ctx { let _ = unsafe { EvtClose(c) }; }
        let _ = unsafe { EvtClose(rs) };
        out
    }
}

/// did Windows note a power cut (it came back up without being shut down) after this time?
pub fn power_cut_since(ms: u64) -> bool {
    let ft = (ms as i128 + 11_644_473_600_000) * 10_000;
    evt::events("*[System[Provider[@Name='Microsoft-Windows-Kernel-Power'] and EventID=41 and TimeCreated[timediff(@SystemTime) <= 2592000000]]]").iter().any(|(_, t)| *t as i128 > ft)
}
/// HW Checker › Motherboard: what only a look at the whole board tells: parts with a problem, how the graphics card is connected
pub fn board_facts() -> Value {
    let Ok(con) = WMIConnection::new() else { return Value::Null };
    // 22 = switched off by you, 45 = not plugged in now: no faults
    let bad: Vec<Value> = query(&con, "SELECT Name, PNPClass, DeviceID, ConfigManagerErrorCode FROM Win32_PnPEntity WHERE ConfigManagerErrorCode <> 0")
        .iter().filter(|r| !matches!(v_num(r, "ConfigManagerErrorCode").unwrap_or(0.0) as u32, 0 | 22 | 45))
        .take(30).map(|r| json!({ "name": v_str(r, "Name"), "class": v_str(r, "PNPClass"), "id": v_str(r, "DeviceID").split('\\').take(2).collect::<Vec<_>>().join("\\"), "code": v_num(r, "ConfigManagerErrorCode") })).collect();
    let ram: Vec<Value> = query(&con, "SELECT Capacity, Speed, ConfiguredClockSpeed, DeviceLocator, PartNumber FROM Win32_PhysicalMemory").iter()
        .map(|m| json!({ "slot": v_str(m, "DeviceLocator"), "gb": v_num(m, "Capacity").unwrap_or(0.0) / 1073741824.0, "rated": v_num(m, "Speed"), "now": v_num(m, "ConfiguredClockSpeed"), "part": v_str(m, "PartNumber").trim() })).collect();
    let slots = query(&con, "SELECT MemoryDevices FROM Win32_PhysicalMemoryArray").iter().filter_map(|a| v_num(a, "MemoryDevices")).sum::<f64>();
    let link = nvml_wrapper::Nvml::init().ok().and_then(|n| { let d = n.device_by_index(0).ok()?;
        Some(json!({ "width": d.current_pcie_link_width().ok()?, "maxWidth": d.max_pcie_link_width().ok()?, "maxGen": d.max_pcie_link_gen().ok(), "name": d.name().ok() })) });
    json!({ "bad": bad, "ram": ram, "ramSlots": slots, "link": link })
}

/// FILETIME → "2026-12-09T14:20:25.472Z"
fn filetime_iso(ft: u64) -> String {
    let ms = (ft / 10_000) as i64 - 11_644_473_600_000;
    let (days, rem) = (ms.div_euclid(86_400_000), ms.rem_euclid(86_400_000));
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}.{:03}Z", rem / 3_600_000, rem / 60_000 % 60, rem / 1000 % 60, rem % 1000)
}

fn microcode() -> Option<String> {
    use winreg::{enums::HKEY_LOCAL_MACHINE, RegKey};
    let k = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(r"HARDWARE\DESCRIPTION\System\CentralProcessor\0").ok()?;
    let b = k.get_raw_value("Update Revision").ok()?.bytes;
    // 8 bytes: the revision is the high half; some PCs store only the 4-byte revision
    let rev = if b.len() >= 8 { u32::from_le_bytes(b[4..8].try_into().ok()?) } else if b.len() >= 4 { u32::from_le_bytes(b[..4].try_into().ok()?) } else { return None };
    (rev != 0).then(|| format!("0x{rev:X}"))
}

fn read_health() -> Value {
    const OP: &[(u32, &str)] = &[(0, "Unknown"), (1, "Other"), (2, "OK"), (3, "Degraded"), (4, "Stressed"), (5, "Predictive Failure"), (6, "Error"),
        (7, "Non-Recoverable Error"), (8, "Starting"), (9, "Stopping"), (10, "Stopped"), (11, "In Service"), (12, "No Contact"), (13, "Lost Communication"),
        (14, "Aborted"), (15, "Dormant"), (16, "Supporting Entity in Error"), (17, "Completed"), (18, "Power Mode"), (53264, "Online"), (53265, "Not Ready"),
        (53266, "No Media"), (53267, "Offline"), (53268, "Failed"), (53269, "Missing")];
    let disks: Vec<Value> = WMIConnection::with_namespace_path(r"ROOT\Microsoft\Windows\Storage").ok()
        .map(|c| query(&c, "SELECT DeviceId, FriendlyName, MediaType, BusType, HealthStatus, OperationalStatus FROM MSFT_PhysicalDisk"))
        .unwrap_or_default()
        .iter()
        .map(|d| {
            let health = match v_num(d, "HealthStatus").map(|n| n as u32) { Some(0) => "Healthy", Some(1) => "Warning", Some(2) => "Unhealthy", _ => "Unknown" };
            let op = match d.get("OperationalStatus") {
                Some(Variant::Array(a)) => a.iter().filter_map(v_f64).map(|n| OP.iter().find(|(k, _)| *k == n as u32).map(|(_, s)| s.to_string()).unwrap_or(n.to_string())).collect::<Vec<_>>().join(", "),
                Some(v) => v_f64(v).map(|n| OP.iter().find(|(k, _)| *k == n as u32).map(|(_, s)| s.to_string()).unwrap_or(n.to_string())).unwrap_or_default(),
                None => String::new(),
            };
            json!({ "n": v_str(d, "DeviceId").parse::<i64>().unwrap_or(0), "name": v_str(d, "FriendlyName"), "media": media_name(v_num(d, "MediaType")),
                    "bus": bus_name(v_num(d, "BusType")), "health": health, "op": op })
        })
        .collect();
    const SINCE: &str = "TimeCreated[timediff(@SystemTime) <= 2592000000]"; // 30 days
    // hardware errors Windows recorded (WHEA): 19 = corrected CPU, 47 = corrected memory, 17 = PCIe, 18/1 = fatal
    let w = evt::events(&format!("*[System[Provider[@Name='Microsoft-Windows-WHEA-Logger'] and (Level=1 or Level=2 or Level=3) and {SINCE}]]")); // not the informational ones
    let cnt = |f: &dyn Fn(u16) -> bool| w.iter().filter(|(id, _)| f(*id)).count();
    let whea = json!({ "total": w.len(), "cpu": cnt(&|i| i == 19), "memory": cnt(&|i| i == 47 || i == 46), "pcie": cnt(&|i| i == 17),
                       "fatal": cnt(&|i| i == 18 || i == 1), "last": w.first().map(|(_, t)| filetime_iso(*t)).unwrap_or_default() });
    let shutdowns = evt::events(&format!("*[System[Provider[@Name='Microsoft-Windows-Kernel-Power'] and EventID=41 and {SINCE}]]")).len();
    let bsod = evt::events(&format!("*[System[Provider[@Name='Microsoft-Windows-WER-SystemErrorReporting'] and EventID=1001 and {SINCE}]]")).len();
    let mut o = json!({ "disks": disks, "whea": whea, "shutdowns": shutdowns, "bsod": bsod, "at": util::now_ms() });
    if let Some(mc) = microcode() {
        o["microcode"] = json!(mc);
    }
    o
}

/* ---------- health details: the events behind the counts (no admin, on request) ---------- */
const HEALTH_PS: &str = r#"$ErrorActionPreference = 'SilentlyContinue'
$since = (Get-Date).AddDays(-30)
function Q($h) { @(Get-WinEvent -FilterHashtable $h -MaxEvents 80 -ErrorAction SilentlyContinue) }
function D($e) { $o = @{}; foreach ($d in ([xml]$e.ToXml()).Event.EventData.Data) { if ($d.Name -and ([string]$d.'#text').Length -lt 300) { $o[$d.Name] = [string]$d.'#text' } }; $o }
function M($m, $p) { if ($m -match $p) { $matches[1].Trim() } else { '' } }
function T($e) { $e.TimeCreated.ToUniversalTime().ToString('o') }
$whea = @(Q @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-WHEA-Logger'; Level = 1, 2, 3; StartTime = $since } | ForEach-Object {
  $m = [string]$_.Message; $d = D $_
  @{ t = T $_; id = $_.Id; comp = (M $m '(?im)component:\s*(.+)$'); src = (M $m '(?im)Error Source:\s*(.+)$'); type = (M $m '(?im)Error Type:\s*(.+)$');
     apic = [string]$d.ApicId; bdf = (M $m '(?im)^Primary Bus:Device:Function:\s*(.+)$'); dev = (M $m '(?im)^Primary Device Name:\s*(.+)$'); first = (($m -split "`n")[0]).Trim() } })
$kp = @(Q @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Kernel-Power'; Id = 41; StartTime = $since } | ForEach-Object {
  $d = D $_; @{ t = T $_; bug = [int64]$d.BugcheckCode; btn = [string]$d.PowerButtonTimestamp; sleep = [string]$d.SleepInProgress; whea = [string]$d.WHEABootErrorCount; long = [string]$d.LongPowerButtonPressDetected } })
$bs = @(Q @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-WER-SystemErrorReporting'; Id = 1001; StartTime = $since } | ForEach-Object {
  $p = @($_.Properties | ForEach-Object { [string]$_.Value }); $a = [string]$p[0]
  @{ t = T $_; code = (M $a '^(0x[0-9a-fA-F]+)'); args = (M $a '\(([^)]*)\)'); dump = [string]$p[1] } })
$md = @(Q @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-MemoryDiagnostics-Results'; StartTime = (Get-Date).AddDays(-365) } | Select-Object -First 3 | ForEach-Object { @{ t = T $_; id = $_.Id; msg = [string]$_.Message } })
@{ whea = $whea; shutdowns = $kp; bsod = $bs; memtest = $md } | ConvertTo-Json -Depth 5 -Compress | Out-File -Encoding utf8 '__OUT__'"#;

#[tauri::command]
pub async fn sys_health_events() -> Result<Value, String> {
    let _g = util::single("health-events")?;
    let v = ps::run_ps(HEALTH_PS, false).await?;
    Ok(json!({ "whea": as_array(v.get("whea")), "shutdowns": as_array(v.get("shutdowns")), "bsod": as_array(v.get("bsod")),
               "memtest": as_array(v.get("memtest")), "at": util::now_ms() }))
}

/* ---------- disk SMART details (admin, on request), remembered ---------- */
const SMART_PS: &str = r#"$ErrorActionPreference = 'SilentlyContinue'
$r = @(Get-PhysicalDisk | ForEach-Object { $c = $_ | Get-StorageReliabilityCounter
  @{ n = [int]$_.DeviceId; temp = $c.Temperature; tempMax = $c.TemperatureMax; wear = $c.Wear; hours = $c.PowerOnHours;
     readErr = $c.ReadErrorsUncorrected; writeErr = $c.WriteErrorsUncorrected; readErrTotal = $c.ReadErrorsTotal; writeErrTotal = $c.WriteErrorsTotal; starts = $c.StartStopCycleCount } })
@{ disks = $r } | ConvertTo-Json -Depth 4 -Compress | Out-File -Encoding utf8 '__OUT__'"#;

fn as_array(v: Option<&Value>) -> Vec<Value> {
    match v {
        Some(Value::Array(a)) => a.clone(),
        Some(Value::Null) | None => vec![],
        Some(other) => vec![other.clone()], // PowerShell writes a single item without the list
    }
}
fn load_smart() {
    let s = std::fs::read_to_string(util::data_file("disk-health.json")).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok());
    with(|st| st.smart = s);
}
pub async fn read_smart() -> Value {
    match ps::run_ps(SMART_PS, true).await {
        Err(e) => json!({ "error": e }),
        Ok(data) => {
            let smart = json!({ "disks": as_array(data.get("disks")), "at": util::now_ms() });
            let _ = std::fs::write(util::data_file("disk-health.json"), smart.to_string());
            with(|s| s.smart = Some(smart));
            json!({ "ok": true })
        }
    }
}

/* ---------- LibreHardwareMonitor (optional) ---------- */
async fn read_lhm() -> Option<Value> {
    let client = reqwest::Client::builder().timeout(Duration::from_millis(1500)).build().ok()?;
    let r = client.get("http://localhost:8085/data.json").send().await.ok()?;
    if r.status().as_u16() != 200 {
        return (r.status().as_u16() == 401).then(|| json!({ "auth": true }));
    }
    let body = r.bytes().await.ok()?;
    if body.len() > 8_000_000 {
        return None;
    }
    serde_json::from_slice::<Value>(&body).ok().map(|j| parse_lhm(&j))
}

struct Hw { name: String, kind: Option<&'static str>, sensors: Vec<Sensor> }
struct Sensor { name: String, typ: String, value: Option<f64>, min: Option<f64>, max: Option<f64> }

// LHM's tree: computer > hardware (> sub-hardware) > sensor groups > sensors (SensorId like /intelcpu/0/temperature/0)
pub fn parse_lhm(root: &Value) -> Value {
    fn kind_of(id: &str, img: &str) -> Option<&'static str> {
        static RES: Lazy<Vec<(regex::Regex, &'static str)>> = Lazy::new(|| {
            [(r"/(intelcpu|amdcpu|cpu)/|cpu\.png", "cpu"), (r"/gpu-|nvidia|ati\.png|/gpu/", "gpu"), (r"/(memory|ram)/|ram\.png", "ram"),
             (r"/(lpc|mainboard|motherboard|ec)/|mainboard\.png|chip\.png", "board"), (r"/(nvme|hdd|ssd|storage|ata)/|hdd\.png", "disk"),
             (r"/(psu|power-supply)|psu\.png|power\.png", "psu")]
                .iter().map(|(p, k)| (regex::Regex::new(p).unwrap(), *k)).collect()
        });
        let s = format!("{id} {img}").to_lowercase();
        RES.iter().find(|(r, _)| r.is_match(&s)).map(|(_, k)| *k)
    }
    static GROUP: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r"(?i)^(temperatures|load|fans|clocks|powers|voltages|controls|data|small ?data|throughput|levels|factors|currents|energy|noise)$").unwrap());
    let s = |v: &Value, k: &str| v.get(k).and_then(Value::as_str).unwrap_or("").to_string();
    let kids = |v: &Value| v.get("Children").and_then(Value::as_array).cloned().unwrap_or_default();

    let mut hw: Vec<Hw> = vec![];
    fn walk(node: &Value, cur: Option<usize>, hw: &mut Vec<Hw>, s: &dyn Fn(&Value, &str) -> String, kids: &dyn Fn(&Value) -> Vec<Value>,
            kind_of: &dyn Fn(&str, &str) -> Option<&'static str>, group: &regex::Regex) {
        let children = kids(node);
        let sid = s(node, "SensorId");
        if !sid.is_empty() && node.get("Children").is_some() && children.is_empty() {
            if let Some(i) = cur {
                let k = kind_of(&sid, "");
                if hw[i].kind.is_none() && k.is_some() { hw[i].kind = k; }
                hw[i].sensors.push(Sensor { name: s(node, "Text"), typ: s(node, "Type"), value: num(node.get("Value").unwrap_or(&Value::Null)),
                    min: num(node.get("Min").unwrap_or(&Value::Null)), max: num(node.get("Max").unwrap_or(&Value::Null)) });
            }
            return;
        }
        let mut me = cur;
        let is_group = group.is_match(&s(node, "Text"));
        let is_root = node.get("id").and_then(Value::as_i64) == Some(0);
        if !is_group && !children.is_empty() && children.iter().any(|c| !kids(c).is_empty()) && !is_root {
            let img = s(node, "ImageURL");
            hw.push(Hw { name: s(node, "Text"), kind: kind_of("", &img), sensors: vec![] });
            me = Some(hw.len() - 1);
        }
        for c in &children {
            walk(c, me, hw, s, kids, kind_of, group);
        }
    }
    walk(root, None, &mut hw, &s, &kids, &kind_of, &GROUP);

    let used: Vec<&Hw> = hw.iter().filter(|h| !h.sensors.is_empty() && h.kind.is_some()).collect();
    let of = |k: &str| used.iter().copied().filter(|h| h.kind == Some(k)).collect::<Vec<&Hw>>();
    let pick = |h: Option<&Hw>, typ: Option<&str>, re: Option<&str>| -> Option<f64> {
        let re = re.map(|r| regex::Regex::new(&format!("(?i){r}")).unwrap());
        h?.sensors.iter().find(|x| typ.is_none_or(|t| x.typ.to_lowercase() == t) && re.as_ref().is_none_or(|r| r.is_match(&x.name)) && x.value.is_some())?.value
    };
    let max_of = |h: Option<&Hw>, typ: &str| -> Option<f64> {
        h?.sensors.iter().filter(|x| x.typ.to_lowercase() == typ).filter_map(|x| x.value).reduce(f64::max)
    };
    // real temperatures only: RAM sticks also list their "Thermal Sensor … Limit" settings as temperatures
    let is_limit = |n: &str| { let n = n.to_lowercase(); n.contains("limit") || n.contains("threshold") || n.contains("resolution") };
    let temps = |h: &Hw| h.sensors.iter().filter(|x| x.typ.to_lowercase() == "temperature" && x.value.is_some() && !is_limit(&x.name)).map(|x| (x.name.clone(), x.value.unwrap())).collect::<Vec<_>>();

    let cpu = of("cpu").first().copied();
    let gpu = of("gpu").first().copied();
    let cpu_v = cpu.map(|c| json!({
        "temp": pick(Some(c), Some("temperature"), Some("package|tctl|tdie|cpu")).or(max_of(Some(c), "temperature")),
        "power": pick(Some(c), Some("power"), Some("package|cpu")),
        "clock": c.sensors.iter().filter(|x| x.typ.to_lowercase() == "clock" && x.name.to_lowercase().contains("core") && x.value.is_some_and(|v| v != 0.0)).filter_map(|x| x.value).reduce(f64::max),
        "coreMax": pick(Some(c), Some("temperature"), Some(r"core max|core \(max\)"))
    }));
    let gpu_v = gpu.map(|g| json!({
        "temp": pick(Some(g), Some("temperature"), Some("gpu core|^core|edge")),
        "hotspot": pick(Some(g), Some("temperature"), Some("hot ?spot|junction")),
        "memTemp": pick(Some(g), Some("temperature"), Some("memory")),
        "power": pick(Some(g), Some("power"), Some("package|board|gpu"))
    }));
    let ram: Vec<Value> = of("ram").iter().flat_map(|h| temps(h)).map(|(n, t)| json!({ "name": n, "temp": t })).collect();
    let b = of("board");
    let btemps: Vec<Value> = b.iter().flat_map(|h| temps(h)).filter(|(_, v)| *v > 0.0 && *v < 125.0).take(12).map(|(n, v)| json!({ "name": n, "v": v })).collect();
    let fans: Vec<Value> = b.iter().chain(of("cpu").iter()).chain(of("gpu").iter())
        .flat_map(|h| h.sensors.iter().filter(|x| x.typ.to_lowercase() == "fan" && x.value.is_some_and(|v| v > 0.0)).map(move |x| {
            let name = if h.kind == Some("board") { x.name.clone() } else { format!("{} {}", h.kind.unwrap_or("").to_uppercase(), x.name) };
            json!({ "name": name, "rpm": x.value })
        }))
        .take(12).collect();
    let disks: Vec<Value> = of("disk").iter().map(|h| {
        let used = pick(Some(h), Some("level"), Some("percentage used|wear"));
        let life = pick(Some(h), Some("level"), Some("remaining life|life"));
        json!({ "name": h.name, "temp": max_of(Some(h), "temperature"), "wear": used.or(life.map(|l| 100.0 - l)) })
    }).collect();
    let psu = of("psu").first().map(|p| json!({ "name": p.name, "power": pick(Some(p), Some("power"), Some("total|output|power")),
                                                "temp": max_of(Some(p), "temperature"), "fan": pick(Some(p), Some("fan"), None) }));
    // every sensor, like HWMonitor: part → sensors (value, lowest, highest)
    let all: Vec<Value> = hw.iter().filter(|h| h.sensors.iter().any(|x| x.value.is_some())).map(|h| json!({
        "name": h.name, "kind": h.kind.unwrap_or("other"),
        "sensors": h.sensors.iter().filter(|x| x.value.is_some()).map(|x| json!({ "n": x.name, "t": x.typ, "v": x.value, "min": x.min, "max": x.max })).collect::<Vec<_>>()
    })).collect();
    json!({ "all": all, "cpu": cpu_v, "gpu": gpu_v, "ram": ram,
            "board": { "name": b.first().map(|h| h.name.clone()).unwrap_or_default(), "temps": btemps, "fans": fans },
            "disks": disks, "psu": psu })
}

/* ---------- start / stop (only while the page is open) ---------- */
fn start() {
    LAST_ASK.store(util::now_ms(), Ordering::SeqCst);
    if RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }
    std::thread::Builder::new().name("pc-monitor".into()).spawn(|| {
        if !SMART_LOADED.swap(true, Ordering::SeqCst) {
            load_smart();
        }
        let Ok(mut sys) = sysinfo::System::new() else { RUNNING.store(false, Ordering::SeqCst); return };
        fast(&mut sys);
        if with(|s| s.stat.is_none()) {
            let st = load_static();
            with(|s| s.stat = Some(st));
        }
        let nvml = nvml_wrapper::Nvml::init().ok();
        let perf = pdh::Pdh::new(nvml.is_none());
        let (mut last_slow, mut last_health_try, mut last_temps) = (0u64, 0u64, 0u64);
        loop {
            let now = util::now_ms();
            if now.saturating_sub(LAST_ASK.load(Ordering::SeqCst)) > 6000 {
                break; // the page stopped asking
            }
            fast(&mut sys);
            crate::sensors::keep_running();   // the book's own sensor reader (when turned on)
            if let Some(n) = nvml.as_ref().and_then(read_nv) {
                with(|s| s.nv = Some(n));
            }
            if let Some(p) = perf.as_ref().and_then(read_perf) {
                with(|s| s.perf = Some(p));
            }
            if now.saturating_sub(last_slow) >= 10_000 {
                last_slow = now; last_temps = now;
                slow();
            } else if crate::stress::running() && now.saturating_sub(last_temps) >= 1000 {
                last_temps = now;
                temps();
            }
            let stale = with(|s| s.health.as_ref().and_then(|h| h.get("at")).and_then(Value::as_u64).is_none_or(|at| now.saturating_sub(at) > 600_000));
            if stale && now.saturating_sub(last_health_try) >= 60_000 {
                last_health_try = now;
                let h = read_health();
                with(|s| s.health = Some(h));
            }
            std::thread::sleep(Duration::from_millis(500));   // twice a second while the page is open
        }
        RUNNING.store(false, Ordering::SeqCst);
    }).ok();
}

/// PC Monitor's page asked for numbers in the last 6 s
pub fn page_open() -> bool { util::now_ms().saturating_sub(LAST_ASK.load(Ordering::SeqCst)) <= 6000 }

fn opt(v: Option<f64>) -> Value {
    v.map(|n| json!(n)).unwrap_or(Value::Null)
}

pub fn snapshot() -> Value {
    start();
    with(|st| {
        let now = util::now_ms();
        let own = crate::sensors::latest();
        let h = own.as_ref().or(st.lhm.as_ref().filter(|l| l.get("auth").is_none()));
        let hget = |a: &str, b: &str| h.and_then(|h| h.get(a)).and_then(|x| x.get(b)).and_then(Value::as_f64);
        let s = st.stat.as_ref().filter(|v| !v.is_null());
        let nv = st.nv.as_ref().filter(|n| now.saturating_sub(n.at) < 8000);
        let pg = st.perf.as_ref().and_then(|p| p.gpu);
        let gpu_static = s.and_then(|s| s.get("gpus")).and_then(Value::as_array).and_then(|a| a.first());
        let h_gpu = h.and_then(|h| h.get("gpu")).filter(|g| !g.is_null());
        let gpu = if nv.is_some() || pg.is_some() || h_gpu.is_some() || gpu_static.is_some() {
            let gs = |k: &str| gpu_static.and_then(|g| g.get(k));
            let power = nv.and_then(|n| n.power).or(hget("gpu", "power"));
            json!({
                "name": nv.and_then(|n| n.name.clone()).filter(|n| !n.is_empty())
                    .or(gs("model").and_then(Value::as_str).filter(|m| !m.is_empty()).map(String::from)).unwrap_or("Graphics".into()),
                "driver": nv.and_then(|n| n.driver.clone()),
                "load": if let Some(n) = nv { opt(n.load) } else if let Some((u, _)) = pg { json!(u) } else { Value::Null },
                "temp": opt(nv.and_then(|n| n.temp).or(hget("gpu", "temp"))),
                "hotspot": opt(hget("gpu", "hotspot")), "memTemp": opt(hget("gpu", "memTemp")),
                "vramUsed": if let Some(n) = nv { opt(n.vram_used) } else if let Some((_, d)) = pg { json!(d / 1048576.0) } else { Value::Null },
                "vramTotal": opt(nv.and_then(|n| n.vram_total).filter(|v| *v != 0.0).or(gs("vram").and_then(Value::as_f64).filter(|v| *v != 0.0))),
                "clock": opt(nv.and_then(|n| n.clock)), "memClock": opt(nv.and_then(|n| n.mem_clock)),
                "power": opt(power), "powerLimit": opt(nv.and_then(|n| n.power_limit)), "fan": opt(nv.and_then(|n| n.fan)),
                "source": if nv.is_some() { json!("nvidia") } else if pg.is_some() { json!("windows") } else { Value::Null }
            })
        } else {
            Value::Null
        };

        // physical disks: activity (perf counters) + Windows health + SMART (admin read) + LHM temps
        let perf_disks: &[PerfDisk] = st.perf.as_ref().map(|p| p.disks.as_slice()).unwrap_or(&[]);
        let h_disks = as_array(st.health.as_ref().and_then(|x| x.get("disks")));
        let sm = as_array(st.smart.as_ref().and_then(|x| x.get("disks")));
        let lhm_disks = as_array(h.and_then(|h| h.get("disks")));
        let disks: Vec<Value> = s.and_then(|s| s.get("disks")).and_then(Value::as_array).cloned().unwrap_or_default().iter().enumerate().map(|(idx, d)| {
            let n = d.get("n").and_then(Value::as_i64).unwrap_or(idx as i64);
            let p = perf_disks.iter().find(|x| x.i.split(' ').next() == Some(n.to_string().as_str()));
            let by_n = |list: &[Value]| list.iter().find(|x| x.get("n").and_then(Value::as_i64) == Some(n)).cloned();
            let hd = by_n(&h_disks);
            let sd = by_n(&sm);
            let dname = d.get("name").and_then(Value::as_str).unwrap_or("");
            let lt = lhm_disks.iter().find(|x| x.get("name").and_then(Value::as_str).is_some_and(|xn| !xn.is_empty() && !dname.is_empty() && (xn.contains(dname) || dname.contains(xn))));
            let g = |o: &Option<Value>, k: &str| o.as_ref().and_then(|v| v.get(k)).cloned().unwrap_or(Value::Null);
            let gf = |o: Option<&Value>, k: &str| o.and_then(|v| v.get(k)).and_then(Value::as_f64);
            let sd_ref = sd.as_ref();
            let mut out = d.as_object().cloned().unwrap_or_default();
            out.insert("n".into(), json!(n));
            out.insert("busy".into(), p.map(|p| json!(p.busy.round())).unwrap_or(Value::Null));
            out.insert("rd".into(), p.map(|p| json!(p.rd)).unwrap_or(Value::Null));
            out.insert("wr".into(), p.map(|p| json!(p.wr)).unwrap_or(Value::Null));
            for k in ["health", "op", "bus", "media"] {
                out.insert(k.into(), g(&hd, k));
            }
            let static_temp = d.get("temp").and_then(Value::as_f64).filter(|t| *t > 0.0);
            out.insert("temp".into(), opt(gf(lt, "temp").or(gf(sd_ref, "temp")).or(static_temp)));
            out.insert("tempMax".into(), g(&sd, "tempMax"));
            out.insert("wear".into(), opt(gf(sd_ref, "wear").or(gf(lt, "wear"))));
            out.insert("hours".into(), g(&sd, "hours"));
            out.insert("errors".into(), sd_ref.map(|x| json!(gf(Some(x), "readErr").unwrap_or(0.0) + gf(Some(x), "writeErr").unwrap_or(0.0))).unwrap_or(Value::Null));
            Value::Object(out)
        }).collect();

        let cpu_power = hget("cpu", "power");
        json!({
            "static": s.cloned().unwrap_or(Value::Null),
            "cpu": opt(st.cpu), "cores": st.cores.clone(), "mem": st.mem.map(|(t, u)| json!({ "total": t, "used": u })),
            "uptime": opt(st.uptime), "drives": st.drives.clone().unwrap_or_default(),
            "cpuTemp": opt(hget("cpu", "temp").or(st.cpu_temp)), "cpuPower": opt(cpu_power), "cpuClock": opt(hget("cpu", "clock")),
            "gpu": gpu,
            "ramTemps": h.and_then(|h| h.get("ram")).cloned().unwrap_or(json!([])),
            "board": h.and_then(|h| h.get("board")).cloned().unwrap_or(Value::Null),
            "psu": { "sensor": h.and_then(|h| h.get("psu")).cloned().unwrap_or(Value::Null), "cpuW": opt(cpu_power), "gpuW": gpu.get("power").cloned().unwrap_or(Value::Null) },
            "disks": disks,
            "smartAt": st.smart.as_ref().and_then(|x| x.get("at")).cloned().unwrap_or(Value::Null),
            "health": st.health.as_ref().map(|x| json!({ "whea": x.get("whea"), "shutdowns": x.get("shutdowns"), "bsod": x.get("bsod"),
                                                        "microcode": x.get("microcode"), "at": x.get("at") })),
            "lhm": h.is_some(),
            "lhmSrc": if own.is_some() { "book" } else if h.is_some() { "lhm" } else { "" },
            "sensors": h.and_then(|h| h.get("all")).cloned().unwrap_or(Value::Null),
            "lhmAuth": st.lhm.as_ref().is_some_and(|l| l.get("auth").is_some())
        })
    })
}

/// the headings of the process list: memory (all, used), how busy the busiest disk is, bytes a second on all disks, GPU load
pub fn totals() -> (Option<f64>, Option<f64>, Option<f64>, Option<f64>, Option<f64>) {
    start();
    with(|st| {
        let d = st.perf.as_ref().map(|p| p.disks.as_slice()).unwrap_or(&[]);
        let some = !d.is_empty();
        (st.mem.map(|m| m.0 as f64), st.mem.map(|m| m.1 as f64), some.then(|| d.iter().fold(0.0f64, |a, x| a.max(x.busy)).min(100.0)), some.then(|| d.iter().map(|x| (x.rd + x.wr) as f64).sum()),
         st.nv.as_ref().and_then(|n| n.load).or(st.perf.as_ref().and_then(|p| p.gpu).map(|g| g.0)))
    })
}

/* ---------- commands ---------- */
#[tauri::command]
pub async fn sys() -> Value {
    tauri::async_runtime::spawn_blocking(snapshot).await.unwrap_or(Value::Null)
}
#[tauri::command]
pub async fn sys_smart() -> Result<Value, String> {
    let _g = util::single("smart")?;
    Ok(read_smart().await)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn numbers() {
        assert_eq!(num(&json!("41,5 °C")), Some(41.5));
        assert_eq!(num(&json!("1 240 RPM")), Some(1240.0));
        assert_eq!(num(&json!("5.700,0 MHz")), Some(5700.0));
        assert_eq!(num(&json!("3.424 V")), Some(3.424));
        assert_eq!(num(&json!("1,234.5 W")), Some(1234.5));
        assert_eq!(num(&json!("")), None);
    }
    #[test]
    fn names() {
        assert_eq!(cpu_name("Intel(R) Core(TM) i9-14900KF"), "Intel Core™ i9-14900KF");
        assert_eq!(cpu_name("AMD Ryzen 9 7950X 16-Core Processor"), "AMD Ryzen 9 7950X 16-Core Processor");
        assert_eq!(disk_vendor("ST18000NM000J-2TV103"), "Seagate");
        assert_eq!(disk_vendor("KINGSTON SKC3000D2048G"), "Kingston Technology");
        assert_eq!(disk_vendor("Corsair MP600 CORE XT"), "Corsair Components");
        assert_eq!(disk_num(r"\\.\PHYSICALDRIVE12"), Some(12));
        assert_eq!(filetime_iso(133_000_000_000_000_000), "2022-06-18T04:26:40.000Z");
    }
    /// cargo test dump -- --ignored --nocapture : the real data on this PC
    #[test]
    #[ignore]
    fn dump() {
        println!("STATIC {}", serde_json::to_string_pretty(&load_static()).unwrap());
        println!("HEALTH {}", read_health());
        for _ in 0..7 { let _ = snapshot(); std::thread::sleep(Duration::from_secs(2)); }
        let mut snap = snapshot();
        if let Some(c) = snap.get_mut("cores") { *c = json!(format!("{} threads", c.as_array().map(|a| a.len()).unwrap_or(0))); }
        snap["static"] = json!("(above)");
        println!("SNAPSHOT {}", serde_json::to_string_pretty(&snap).unwrap());
    }
    #[test]
    fn lhm() {
        let tree = json!({ "id": 0, "Text": "Sensor", "Children": [ { "id": 1, "Text": "PC", "Children": [
            { "id": 2, "Text": "Intel Core i9", "ImageURL": "images_icon/cpu.png", "Children": [
                { "id": 3, "Text": "Temperatures", "Children": [
                    { "id": 4, "Text": "CPU Package", "Type": "Temperature", "Value": "61,0 °C", "SensorId": "/intelcpu/0/temperature/0", "Children": [] } ] },
                { "id": 5, "Text": "Powers", "Children": [
                    { "id": 6, "Text": "CPU Package", "Type": "Power", "Value": "120,5 W", "SensorId": "/intelcpu/0/power/0", "Children": [] } ] } ] } ] } ] });
        let o = parse_lhm(&tree);
        assert_eq!(o["cpu"]["temp"], json!(61.0));
        assert_eq!(o["cpu"]["power"], json!(120.5));
    }
}
