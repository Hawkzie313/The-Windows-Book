//! PC Monitor › Stress test: load the CPU (whole numbers and AVX floating point), its cache, the memory and a disk
//! as hard as they go, and check every answer. A wrong answer is an error — the sign of an unstable or failing part —
//! and it is pinned to the thread (logical processor) that made it. The graphics card is loaded by the page (WebGL).
//! It stops by itself at the temperature limit, the time limit, or (if you like) the first error.

use once_cell::sync::Lazy;
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

#[derive(Deserialize, Clone, Default)]
pub struct Opts {
    tests: Vec<String>,                // cpu, fpu, cache, mem, disk, gpu
    threads: Vec<usize>,               // logical processors (0-based) to load
    minutes: u64,                      // 0 = until you stop it
    temp: f64,                         // stop when the CPU reaches this (°C)
    #[serde(rename = "gpuTemp")] gpu_temp: f64,
    #[serde(rename = "stopOnError")] stop_on_error: bool,
    #[serde(default)] psu: bool,       // the power supply test: full load, then load that jumps up and down, with the voltages watched
    #[serde(rename = "memPct")] mem_pct: Option<u64>,    // how much of the free memory the memory test takes
}

#[derive(Default)]
struct Run {
    running: bool,
    started: u64,
    ended: u64,
    opts: Opts,
    reason: String,
    log: Vec<(u64, String)>,
    errors: Vec<Value>,               // { test, thread, at }
    samples: Vec<Value>,              // one a second: t, cpuTemp, gpuTemp, cpu, gpu, clock, power
    peak: (Option<f64>, Option<f64>, Option<f64>, Option<f64>, Option<f64>), // max cpu temp, max gpu temp, max clock, min clock under load, max power
    throttle: u32,
    mem_mb: u64,
    dropped: usize,                   // samples dropped from the front (only the last 2 hours are kept)
    disk_path: String,
}
static RUN: Lazy<Mutex<Run>> = Lazy::new(|| Mutex::new(Run::default()));
static STOP: Lazy<Mutex<Arc<AtomicBool>>> = Lazy::new(|| Mutex::new(Arc::new(AtomicBool::new(true))));
static WORK: [AtomicU64; 5] = [AtomicU64::new(0), AtomicU64::new(0), AtomicU64::new(0), AtomicU64::new(0), AtomicU64::new(0)];
static PAUSE: AtomicBool = AtomicBool::new(false);   // the power supply test takes the load off for a moment
const TESTS: [&str; 5] = ["cpu", "fpu", "cache", "mem", "disk"];

/// a test is running now (PC Monitor then reads the temperatures every second)
pub fn running() -> bool { with(|r| r.running) }
fn with<R>(f: impl FnOnce(&mut Run) -> R) -> R { let mut g = RUN.lock().unwrap_or_else(|e| e.into_inner()); f(&mut g) }
fn log(msg: impl Into<String>) { let m = msg.into(); with(|r| { r.log.push((crate::util::now_ms(), m)); if r.log.len() > 200 { r.log.remove(0); } }); }
fn error(test: &str, thread: Option<usize>) {
    let stop = with(|r| {
        if r.errors.len() < 500 { r.errors.push(json!({ "test": test, "thread": thread.map(|t| t + 1), "at": crate::util::now_ms() })); }
        r.opts.stop_on_error
    });
    log(match thread { Some(t) => format!("Error in the {} test on thread {}", name(test), t + 1), None => format!("Error in the {} test", name(test)) });
    if stop { finish("Stopped at the first error"); }
}
fn name(t: &str) -> &'static str {
    match t { "cpu" => "CPU", "fpu" => "FPU", "cache" => "cache", "mem" => "memory", "disk" => "disk", _ => "graphics" }
}
fn finish(reason: &str) {
    STOP.lock().unwrap_or_else(|e| e.into_inner()).store(true, Ordering::SeqCst);
    let first = with(|r| { let was = r.running; if was { r.running = false; r.ended = crate::util::now_ms(); r.reason = reason.to_string(); } was });
    PAUSE.store(false, Ordering::SeqCst);
    if first { log(reason.to_string()); if with(|r| r.opts.psu) { let _ = std::fs::remove_file(marker()); } }
}

/* ---------- the power supply test: a note on the disk tells the next start that the PC went off in the middle ---------- */
fn marker() -> std::path::PathBuf { crate::util::data_file("psu-test.json") }
fn mark(started: u64, watts: Option<f64>) {
    use std::io::Write;
    let _ = std::fs::File::create(marker()).and_then(|mut f| {
        f.write_all(json!({ "started": started, "at": crate::util::now_ms(), "watts": watts }).to_string().as_bytes())?;
        f.sync_all()      // onto the disk now: the power may go any moment
    });
}
/// did the PC go off during the last power supply test? Told once
#[tauri::command]
pub async fn stress_psu_last() -> Value {
    if running() { return Value::Null; }
    tauri::async_runtime::spawn_blocking(|| {
        let Some(m) = std::fs::read(marker()).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else { return Value::Null };
        let _ = std::fs::remove_file(marker());
        let cut = crate::monitor::power_cut_since(m["started"].as_u64().unwrap_or(u64::MAX));
        json!({ "cut": cut, "started": m["started"], "at": m["at"], "watts": m["watts"] })
    }).await.unwrap_or(Value::Null)
}
/// a supply line's voltage as the motherboard measures it ("+12V", "12V", "+3.3V", "3VCC"…)
fn rail(d: &Value, volts: f64) -> Option<f64> {
    let ok = |n: &str| {
        let n = n.trim().trim_start_matches('+').to_lowercase().replace(' ', "");
        match volts as u32 { 12 => n == "12v" || n == "12.0v", 5 => n == "5v" || n == "5vcc" || n == "5.0v", _ => n == "3.3v" || n == "3vcc" || n == "3.3vcc" }
    };
    d["sensors"].as_array()?.iter().filter(|h| h["kind"] == "board").flat_map(|h| h["sensors"].as_array().into_iter().flatten())
        .filter(|s| s["t"] == "Voltage" && s["n"].as_str().is_some_and(&ok)).find_map(|s| s["v"].as_f64())
        .filter(|v| (v - volts).abs() < volts * 0.2)      // a chip the reader can't scale gives nonsense: better nothing
}

/* ---------- the work: each returns a number that must be the same every time ---------- */
fn int_work(seed: u64) -> u64 {
    // four independent chains of multiply / rotate / xor keep every integer unit busy
    let (mut a, mut b, mut c, mut d) = (seed | 1, seed ^ 0x9E37_79B9_7F4A_7C15, seed.rotate_left(17) | 3, !seed);
    for i in 0..1_500_000u64 {
        a = a.wrapping_mul(0x5851_F42D_4C95_7F2D).wrapping_add(i).rotate_left(13);
        b ^= a.wrapping_mul(0xD6E8_FEB8_6659_FD93);
        c = c.wrapping_add(b.rotate_right(7)).wrapping_mul(0x2545_F491_4F6C_DD1D);
        d = (d ^ c).rotate_left(29).wrapping_add(a >> 3);
    }
    a ^ b ^ c ^ d
}
#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2,fma")]
unsafe fn fpu_avx(seed: u64) -> u64 {
    use std::arch::x86_64::*;
    let s = (seed % 1000) as f64 / 1000.0;
    let mut acc = [_mm256_set1_pd(0.5 + s), _mm256_set1_pd(0.25), _mm256_set1_pd(0.125 + s), _mm256_set1_pd(0.75),
                   _mm256_set1_pd(0.3), _mm256_set1_pd(0.6 + s), _mm256_set1_pd(0.9), _mm256_set1_pd(0.1)];
    let m = _mm256_set_pd(0.999_999_7, 0.999_999_3, 0.999_998_9, 0.999_999_1);
    let k = _mm256_set_pd(1e-7, 3e-7, 2e-7, 5e-7);
    for _ in 0..1_200_000 {
        for a in acc.iter_mut() { *a = _mm256_fmadd_pd(*a, m, k); }
    }
    let mut out = [0f64; 4];
    let mut sum = _mm256_setzero_pd();
    for a in acc { sum = _mm256_add_pd(sum, a); }
    _mm256_storeu_pd(out.as_mut_ptr(), sum);
    out.iter().fold(0u64, |h, v| h.rotate_left(11) ^ v.to_bits())
}
fn fpu_plain(seed: u64) -> u64 {
    let s = (seed % 1000) as f64 / 1000.0;
    let mut a = [0.5 + s, 0.25, 0.125 + s, 0.75, 0.3, 0.6 + s, 0.9, 0.1];
    for _ in 0..1_500_000 { for (i, x) in a.iter_mut().enumerate() { *x = *x * (0.999_999_0 + i as f64 * 1e-8) + 1e-7 * (i + 1) as f64; } }
    a.iter().fold(0u64, |h, v| h.rotate_left(11) ^ v.to_bits())
}
fn fpu_work(seed: u64) -> u64 {
    #[cfg(target_arch = "x86_64")]
    if std::is_x86_feature_detected!("avx2") && std::is_x86_feature_detected!("fma") { return unsafe { fpu_avx(seed) }; }
    fpu_plain(seed)
}
fn cache_work(seed: u64, buf: &mut [u64]) -> u64 {
    // a buffer about the size of a core's own cache, read and written in a jumping order
    let n = buf.len();
    let mut x = seed | 1;
    for (i, v) in buf.iter_mut().enumerate() { x ^= x << 13; x ^= x >> 7; x ^= x << 17; *v = x ^ i as u64; }
    let mut h = 0u64;
    let mut j = (seed as usize) % n;
    for _ in 0..24 {
        for _ in 0..n {
            j = (j.wrapping_mul(5).wrapping_add(1)) % n;
            buf[j] = buf[j].rotate_left(5) ^ h;
            h = h.wrapping_add(buf[j]).rotate_left(3);
        }
    }
    h
}

/// the right answers, worked out twice before the test starts (a third time if the two disagree)
fn reference(f: &dyn Fn(u64) -> u64, seeds: &[u64]) -> Vec<u64> {
    seeds.iter().map(|&s| { let a = f(s); let b = f(s); if a == b { a } else { let c = f(s); if c == a { a } else { b } } }).collect()
}

fn pin(cpu: usize) {
    use windows::Win32::System::Threading::{GetCurrentThread, SetThreadAffinityMask, SetThreadPriority, THREAD_PRIORITY_BELOW_NORMAL};
    unsafe {
        if cpu < 64 { SetThreadAffinityMask(GetCurrentThread(), 1usize << cpu); }
        // below normal: every core still runs flat out, but Windows and the book stay usable
        let _ = SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL);
    }
}

#[tauri::command]
pub fn stress_start(opts: Opts) -> Result<Value, String> {
    if with(|r| r.running) { return Err("A test is already running".into()); }
    let n = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1).min(64);
    let mut threads: Vec<usize> = opts.threads.iter().copied().filter(|&t| t < n).collect();
    threads.sort_unstable(); threads.dedup();
    let tests: Vec<String> = opts.tests.iter().filter(|t| ["cpu", "fpu", "cache", "mem", "disk", "gpu"].contains(&t.as_str())).cloned().collect();
    if tests.is_empty() { return Err("Tick at least one part to test".into()); }
    let compute: Vec<&'static str> = ["cpu", "fpu", "cache", "mem"].into_iter().filter(|t| tests.iter().any(|x| x == t)).collect();
    if !compute.is_empty() && threads.is_empty() { return Err("Tick at least one thread".into()); }

    let stop = Arc::new(AtomicBool::new(false));
    *STOP.lock().unwrap_or_else(|e| e.into_inner()) = stop.clone();
    for w in &WORK { w.store(0, Ordering::SeqCst); }
    let opts = Opts { tests: tests.clone(), threads: threads.clone(), ..opts };
    with(|r| { *r = Run { running: true, started: crate::util::now_ms(), opts: opts.clone(), ..Default::default() }; });
    let names: Vec<&str> = tests.iter().map(|t| name(t)).collect();
    log(format!("Started: {} on {} thread{}", names.join(", "), threads.len(), if threads.len() == 1 { "" } else { "s" }));

    // memory: one block of the free memory, shared out between the threads
    let mem: Option<Arc<Vec<Mutex<Vec<u64>>>>> = if compute.contains(&"mem") {
        let mut s = sysinfo::System::new().map_err(|e| e.to_string())?;
        s.refresh_memory();
        let pct = opts.mem_pct.unwrap_or(50).clamp(10, 85);
        let bytes = (s.available_memory() / 100 * pct).min(32 << 30);
        let per = (bytes / threads.len().max(1) as u64 / 8) as usize;
        let mut blocks = vec![];
        for _ in &threads {
            let mut v: Vec<u64> = vec![];
            if v.try_reserve_exact(per).is_err() { break; }
            v.resize(per, 0);
            blocks.push(Mutex::new(v));
        }
        let got = blocks.iter().map(|b| b.lock().map(|v| v.len()).unwrap_or(0) as u64 * 8).sum::<u64>();
        with(|r| r.mem_mb = got >> 20);
        log(format!("Memory test uses {:.1} GB", got as f64 / 1073741824.0));
        Some(Arc::new(blocks))
    } else { None };

    // the right answers first
    let seeds: Vec<u64> = (0..8u64).map(|i| 0x1234_5678_9ABC_DEF0u64.wrapping_mul(i + 1)).collect();
    let refs = Arc::new((
        if compute.contains(&"cpu") { reference(&int_work, &seeds) } else { vec![] },
        if compute.contains(&"fpu") { reference(&fpu_work, &seeds) } else { vec![] },
        if compute.contains(&"cache") { reference(&|s| cache_work(s, &mut vec![0u64; 32768]), &seeds) } else { vec![] },
    ));
    let seeds = Arc::new(seeds);

    for (slot, &cpu) in threads.iter().enumerate() {
        if compute.is_empty() { break; }
        let (stop, refs, seeds, mem, compute) = (stop.clone(), refs.clone(), seeds.clone(), mem.clone(), compute.clone());
        std::thread::Builder::new().name(format!("stress-{cpu}")).spawn(move || {
            pin(cpu);
            let mut cache = vec![0u64; 32768];  // 256 KB
            let mut round = 0usize;
            while !stop.load(Ordering::Relaxed) {
                if PAUSE.load(Ordering::Relaxed) { std::thread::sleep(Duration::from_millis(15)); continue; }
                // take turns between the tests, about a second each
                let test = compute[round % compute.len()];
                let t0 = std::time::Instant::now();
                while t0.elapsed() < Duration::from_millis(1000) && !stop.load(Ordering::Relaxed) && !PAUSE.load(Ordering::Relaxed) {
                    let k = (round + slot) % seeds.len();
                    let s = seeds[k];
                    let ok = match test {
                        "cpu" => int_work(s) == refs.0[k],
                        "fpu" => fpu_work(s) == refs.1[k],
                        "cache" => cache_work(s, &mut cache) == refs.2[k],
                        _ => mem_pass(mem.as_ref().and_then(|m| m.get(slot)), s ^ round as u64, &stop),
                    };
                    if !ok && !stop.load(Ordering::Relaxed) { error(test, Some(cpu)); }
                    WORK[TESTS.iter().position(|x| *x == test).unwrap_or(0)].fetch_add(1, Ordering::Relaxed);
                    round = round.wrapping_add(1);
                }
                round = round.wrapping_add(1);
            }
        }).ok();
    }
    if opts.psu { mark(with(|r| r.started), None); }
    if tests.iter().any(|t| t == "disk") { let stop = stop.clone(); std::thread::Builder::new().name("stress-disk".into()).spawn(move || disk_loop(stop)).ok(); }
    { let stop = stop.clone(); std::thread::Builder::new().name("stress-watch".into()).spawn(move || watch(stop)).ok(); }
    Ok(state(0))
}

/// write a pattern through a block of memory, read it back and check every word
fn mem_pass(block: Option<&Mutex<Vec<u64>>>, seed: u64, stop: &AtomicBool) -> bool {
    let Some(b) = block else { return true };
    let Ok(mut v) = b.lock() else { return true };
    let pat = |i: usize| (i as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ seed;
    for (i, x) in v.iter_mut().enumerate() { *x = pat(i); if i & 0xFFFFF == 0 && stop.load(Ordering::Relaxed) { return true; } }
    let mut ok = true;
    for (i, x) in v.iter().enumerate() { if *x != pat(i) { ok = false; break; } }
    ok
}

/// write a 512 MB file in the temp folder straight to the disk, read it back from the disk and check it
fn disk_loop(stop: Arc<AtomicBool>) {
    use std::alloc::{alloc, dealloc, Layout};
    use std::io::{Read, Seek, SeekFrom, Write};
    use std::os::windows::fs::OpenOptionsExt;
    const BLOCK: usize = 4 << 20;
    const BLOCKS: u64 = 128;
    let path = std::env::temp_dir().join("twb-stress-test.bin");
    with(|r| r.disk_path = path.display().to_string());
    let free = fs2_free(&path).unwrap_or(u64::MAX);
    if free < 4 << 30 { log("Disk test skipped: less than 4 GB free on the temp drive"); return; }
    let layout = Layout::from_size_align(BLOCK, 4096).unwrap();
    let buf = unsafe { alloc(layout) };
    if buf.is_null() { return; }
    let b = unsafe { std::slice::from_raw_parts_mut(buf, BLOCK) };
    let fill = |b: &mut [u8], n: u64, pass: u64| { for (i, c) in b.chunks_exact_mut(8).enumerate() { c.copy_from_slice(&((i as u64) ^ (n << 32) ^ pass.wrapping_mul(0x9E37_79B9)).to_le_bytes()); } };
    let mut pass = 0u64;
    'outer: while !stop.load(Ordering::Relaxed) {
        // FILE_FLAG_NO_BUFFERING | FILE_FLAG_WRITE_THROUGH: past Windows' cache, so the disk itself does the work
        let f = std::fs::OpenOptions::new().read(true).write(true).create(true).truncate(true).custom_flags(0x2000_0000 | 0x8000_0000).open(&path);
        let Ok(mut f) = f else { log("Disk test: can't write in the temp folder"); break };
        for n in 0..BLOCKS {
            if stop.load(Ordering::Relaxed) { break 'outer; }
            fill(b, n, pass);
            if f.write_all(b).is_err() { error("disk", None); break 'outer; }
            WORK[4].fetch_add(1, Ordering::Relaxed);
        }
        if f.seek(SeekFrom::Start(0)).is_err() { break; }
        let mut want = vec![0u8; BLOCK];
        for n in 0..BLOCKS {
            if stop.load(Ordering::Relaxed) { break 'outer; }
            if f.read_exact(b).is_err() { error("disk", None); break 'outer; }
            fill(&mut want, n, pass);
            if b != &want[..] { error("disk", None); }
            WORK[4].fetch_add(1, Ordering::Relaxed);
        }
        pass += 1;
    }
    unsafe { dealloc(buf, layout) };
    let _ = std::fs::remove_file(&path);
}
fn fs2_free(p: &std::path::Path) -> Option<u64> {
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    let root = p.ancestors().last()?.display().to_string();
    let w: Vec<u16> = root.encode_utf16().chain(std::iter::once(0)).collect();
    let mut free = 0u64;
    unsafe { GetDiskFreeSpaceExW(PCWSTR(w.as_ptr()), Some(&mut free), None, None).ok()?; }
    Some(free)
}

/// once a second: the temperatures, the limits, and whether the CPU slows itself down
fn watch(stop: Arc<AtomicBool>) {
    let mut slow_for = 0u32;
    let mut last_throttle_note = 0u64;
    while !stop.load(Ordering::Relaxed) {
        std::thread::sleep(Duration::from_millis(1000));
        if stop.load(Ordering::Relaxed) { break; }
        let d = crate::monitor::snapshot();   // keeps the PC Monitor's readers running while the test runs
        let f = |v: &Value| v.as_f64();
        let (ct, gt, cu, gu, ck, pw) = (f(&d["cpuTemp"]), f(&d["gpu"]["temp"]), f(&d["cpu"]), f(&d["gpu"]["load"]), f(&d["cpuClock"]), f(&d["cpuPower"]));
        let now = crate::util::now_ms();
        let watts = match (pw, f(&d["gpu"]["power"])) { (None, None) => None, (a, b) => Some(a.unwrap_or(0.0) + b.unwrap_or(0.0)) };
        let (v12, v5, v33) = (rail(&d, 12.0), rail(&d, 5.0), rail(&d, 3.3));
        if with(|r| r.opts.psu) {
            // first full load without a break, then (from 60% of the time) 3 seconds on, 3 seconds off: jumps are the hardest for a supply
            let (t, all) = with(|r| (now.saturating_sub(r.started), r.opts.minutes.max(1) * 60_000));
            PAUSE.store(t > all * 6 / 10 && (t / 3000) % 2 == 1, Ordering::SeqCst);
            if (t / 1000).is_multiple_of(4) { mark(now - t, watts); }
        }
        let (limit, glimit, minutes, started, gpu_on) = with(|r| {
            let mx = |a: Option<f64>, b: Option<f64>| match (a, b) { (Some(a), Some(b)) => Some(a.max(b)), (a, None) => a, (None, b) => b };
            r.peak.0 = mx(r.peak.0, ct); r.peak.1 = mx(r.peak.1, gt); r.peak.2 = mx(r.peak.2, ck); r.peak.4 = mx(r.peak.4, pw);
            if cu.unwrap_or(0.0) > 80.0 { if let Some(c) = ck { r.peak.3 = Some(r.peak.3.map_or(c, |m: f64| m.min(c))); } }
            r.samples.push(json!({ "t": now - r.started, "cpuTemp": ct, "gpuTemp": gt, "cpu": cu, "gpu": gu, "clock": ck, "power": pw, "watts": watts, "v12": v12, "v5": v5, "v33": v33, "rest": PAUSE.load(Ordering::Relaxed) }));
            if r.samples.len() > 7200 { r.samples.remove(0); r.dropped += 1; }
            (r.opts.temp, r.opts.gpu_temp, r.opts.minutes, r.started, r.opts.tests.iter().any(|t| t == "gpu"))
        });
        // the CPU running much slower than its best while fully loaded: it is too hot or at its power limit
        let top = with(|r| r.peak.2);
        if let (Some(c), Some(t), Some(u)) = (ck, top, cu) {
            if u > 80.0 && c < t * 0.85 { slow_for += 1; } else { slow_for = 0; }
            if slow_for == 5 && now.saturating_sub(last_throttle_note) > 60_000 {
                last_throttle_note = now;
                with(|r| r.throttle += 1);
                log(format!("The CPU slowed to {:.2} GHz (best {:.2} GHz): it is throttling — heat or its power limit", c / 1000.0, t / 1000.0));
            }
        }
        if limit > 0.0 && ct.is_some_and(|t| t >= limit) { finish(&format!("Stopped: the CPU reached {:.0} °C (your limit is {limit:.0} °C)", ct.unwrap_or(0.0))); break; }
        if gpu_on && glimit > 0.0 && gt.is_some_and(|t| t >= glimit) { finish(&format!("Stopped: the graphics card reached {:.0} °C (your limit is {glimit:.0} °C)", gt.unwrap_or(0.0))); break; }
        if minutes > 0 && now.saturating_sub(started) >= minutes * 60_000 { finish(&format!("Finished: {minutes} minutes")); break; }
    }
}

#[tauri::command]
pub fn stress_stop() -> Value { finish("Stopped by you"); state(0) }

/// the page reports a graphics error (WebGL lost its context, or the picture came out wrong)
#[tauri::command]
pub fn stress_gpu_error(what: String) { if with(|r| r.running) { let w: String = what.chars().take(80).collect(); log(format!("Graphics: {w}")); error("gpu", None); } }

fn state(since: usize) -> Value {
    with(|r| {
        let now = crate::util::now_ms();
        json!({
            "running": r.running, "started": r.started, "ended": r.ended,
            "elapsed": if r.started == 0 { 0 } else if r.running { now - r.started } else { r.ended.saturating_sub(r.started) },
            "tests": r.opts.tests, "threads": r.opts.threads.iter().map(|t| t + 1).collect::<Vec<_>>(), "minutes": r.opts.minutes, "temp": r.opts.temp,
            "psu": r.opts.psu, "rest": PAUSE.load(Ordering::Relaxed),
            "reason": r.reason, "errors": r.errors, "throttle": r.throttle, "memMB": r.mem_mb,
            "log": r.log.iter().map(|(t, m)| json!({ "at": t, "msg": m })).collect::<Vec<_>>(),
            "samples": r.samples.iter().skip(since.saturating_sub(r.dropped)).cloned().collect::<Vec<_>>(), "total": r.dropped + r.samples.len(),
            "peak": { "cpuTemp": r.peak.0, "gpuTemp": r.peak.1, "clock": r.peak.2, "minClock": r.peak.3, "power": r.peak.4 },
            "work": TESTS.iter().zip(WORK.iter()).map(|(t, w)| (t.to_string(), json!(w.load(Ordering::Relaxed)))).collect::<serde_json::Map<_, _>>(),
            "threadsAll": std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1),
            "avx": cfg!(target_arch = "x86_64") && std::is_x86_feature_detected!("avx2") && std::is_x86_feature_detected!("fma"),
        })
    })
}
#[tauri::command]
pub fn stress_state(since: Option<usize>) -> Value { state(since.unwrap_or(0)) }

/// the book is closing: stop the load and remove the disk test's file
pub fn shutdown() { finish("Stopped: the book closed"); }
