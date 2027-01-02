//! Sound for the recorder, each from its own source so they can be switched on and off one by one:
//!   - the PC's sound (everything you hear),
//!   - one app's sound only (the voice chat: Discord, TeamSpeak…) and everything EXCEPT that app (the game),
//!     with Windows' per-app capture (Windows 10 2004 or newer),
//!   - the microphone.
//! Each source is read here (WASAPI) as 48 kHz stereo; they go to ffmpeg side by side in one stream.

#![allow(non_snake_case)]
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use windows::core::{implement, Interface, Ref, HRESULT, PCWSTR};
use windows::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0};
use windows::Win32::Media::Audio::*;
use windows::Win32::System::Com::*;
use windows::Win32::System::Threading::{CreateEventW, WaitForSingleObject};

#[derive(Clone, Debug, PartialEq)]
pub enum Src {
    /// everything the PC plays
    Pc,
    /// only this app (and its child processes)
    App(u32),
    /// everything except this app
    AllBut(u32),
    /// the default microphone
    Mic,
}

/// the voice-chat apps the book knows: (shown name, program names)
pub const VOICE_APPS: [(&str, &[&str]); 9] = [
    ("Discord", &["discord.exe", "discordptb.exe", "discordcanary.exe"]),
    ("TeamSpeak", &["ts3client_win64.exe", "ts3client_win32.exe", "teamspeak.exe"]),
    ("Mumble", &["mumble.exe"]),
    ("Microsoft Teams", &["ms-teams.exe", "teams.exe"]),
    ("Skype", &["skype.exe"]),
    ("Zoom", &["zoom.exe"]),
    ("Guilded", &["guilded.exe"]),
    ("WhatsApp", &["whatsapp.exe"]),
    ("Telegram", &["telegram.exe"]),
];

/// the running voice apps: (name, the top process of its tree)
pub fn running_voice_apps() -> Vec<(String, u32)> {
    use windows::Win32::System::Diagnostics::ToolHelp::*;
    let mut procs: Vec<(u32, u32, String)> = vec![];
    unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return vec![] };
        let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        if Process32FirstW(snap, &mut e).is_ok() {
            loop {
                let n = String::from_utf16_lossy(&e.szExeFile[..e.szExeFile.iter().position(|&c| c == 0).unwrap_or(e.szExeFile.len())]).to_lowercase();
                procs.push((e.th32ProcessID, e.th32ParentProcessID, n));
                if Process32NextW(snap, &mut e).is_err() { break; }
            }
        }
        let _ = CloseHandle(snap);
    }
    let mut out = vec![];
    for (name, exes) in VOICE_APPS {
        // the top one: its parent is not the same program
        let top = procs.iter().find(|(_, ppid, n)| exes.contains(&n.as_str()) && !procs.iter().any(|(pid, _, pn)| pid == ppid && exes.contains(&pn.as_str())));
        if let Some((pid, _, _)) = top { out.push((name.to_string(), *pid)); }
    }
    out
}

/// per-app capture needs Windows 10 version 2004 (build 19041) or newer
pub fn per_app_ok() -> bool {
    crate::util::os_release().rsplit('.').next().and_then(|b| b.parse::<u32>().ok()).is_some_and(|b| b >= 19041)
}

/// (sample rate, channels) the source delivers
/// is there a device for this source (the microphone may be missing)
pub fn available(src: &Src) -> bool {
    match src {
        Src::App(_) | Src::AllBut(_) => per_app_ok(),
        Src::Pc => device_format(eRender).is_some(),
        Src::Mic => device_format(eCapture).is_some(),
    }
}
fn device_format(flow: EDataFlow) -> Option<(u32, u16)> {
    std::thread::spawn(move || unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let r = (|| {
            let en: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
            let dev = en.GetDefaultAudioEndpoint(flow, if flow == eCapture { eCommunications } else { eConsole }).ok()?;
            let client: IAudioClient = dev.Activate(CLSCTX_ALL, None).ok()?;
            let p = client.GetMixFormat().ok()?;
            let f = *p;
            CoTaskMemFree(Some(p as _));
            Some((f.nSamplesPerSec, f.nChannels))
        })();
        CoUninitialize();
        r
    }).join().ok().flatten()
}

/* ---------- Windows' per-app capture is opened asynchronously: this is told when it's ready ---------- */
#[implement(IActivateAudioInterfaceCompletionHandler, IAgileObject)]
struct Ready(std::sync::Mutex<Option<std::sync::mpsc::Sender<()>>>);
impl IActivateAudioInterfaceCompletionHandler_Impl for Ready_Impl {
    fn ActivateCompleted(&self, _op: Ref<IActivateAudioInterfaceAsyncOperation>) -> windows::core::Result<()> {
        if let Some(tx) = self.0.lock().ok().and_then(|mut t| t.take()) { let _ = tx.send(()); }
        Ok(())
    }
}
impl windows::Win32::System::Com::IAgileObject_Impl for Ready_Impl {}

unsafe fn app_client(pid: u32, include: bool) -> Option<IAudioClient> {
    let mut p = AUDIOCLIENT_ACTIVATION_PARAMS { ActivationType: AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK, ..Default::default() };
    p.Anonymous.ProcessLoopbackParams = AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS {
        TargetProcessId: pid,
        ProcessLoopbackMode: if include { PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE } else { PROCESS_LOOPBACK_MODE_EXCLUDE_TARGET_PROCESS_TREE },
    };
    let mut pv = StructuredStorage::PROPVARIANT::default();
    {
        let inner = &mut *pv.Anonymous.Anonymous;
        inner.vt = windows::Win32::System::Variant::VT_BLOB;
        inner.Anonymous.blob = BLOB { cbSize: std::mem::size_of::<AUDIOCLIENT_ACTIVATION_PARAMS>() as u32, pBlobData: &mut p as *mut _ as *mut u8 };
    }
    let (tx, rx) = std::sync::mpsc::channel();
    let h: IActivateAudioInterfaceCompletionHandler = Ready(std::sync::Mutex::new(Some(tx))).into();
    let op = ActivateAudioInterfaceAsync(VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK, &IAudioClient::IID, Some(&pv), &h).ok()?;
    // the PROPVARIANT only points at `p` (no ownership): it must not be cleared
    std::mem::forget(pv);
    rx.recv_timeout(Duration::from_secs(5)).ok()?;
    let mut hr = HRESULT(0);
    let mut iface: Option<windows::core::IUnknown> = None;
    op.GetActivateResult(&mut hr, &mut iface).ok()?;
    hr.ok().ok()?;
    iface?.cast::<IAudioClient>().ok()
}

/// the rate and channels every source is delivered in
pub const RATE: u32 = 48000;

/// reads the source until `stop` is set or `sink` returns false. `sink` gets 48 kHz stereo 32-bit float
/// (Windows converts it; when it can't, it's converted here). Silence is filled in when nothing plays.
pub fn run(src: Src, stop: Arc<AtomicBool>, mut sink: impl FnMut(&[f32]) -> bool) {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let _ = (|| -> Option<()> {
            let want = WAVEFORMATEX { wFormatTag: 3 /* IEEE float */, nChannels: 2, nSamplesPerSec: RATE, nAvgBytesPerSec: RATE * 8, nBlockAlign: 8, wBitsPerSample: 32, cbSize: 0 };
            const CONVERT: u32 = AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY;
            // the client and the format it delivers
            let (client, rate, ch, bits, float) = match &src {
                Src::App(pid) | Src::AllBut(pid) => {
                    let c = app_client(*pid, matches!(src, Src::App(_)))?;
                    c.Initialize(AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK | AUDCLNT_STREAMFLAGS_EVENTCALLBACK | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM, 2_000_000, 0, &want, None).ok()?;
                    (c, RATE, 2u16, 32u16, true)
                }
                Src::Pc | Src::Mic => {
                    let en: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
                    let dev = if src == Src::Pc { en.GetDefaultAudioEndpoint(eRender, eConsole) } else { en.GetDefaultAudioEndpoint(eCapture, eCommunications) }.ok()?;
                    let loop_flag = if src == Src::Pc { AUDCLNT_STREAMFLAGS_LOOPBACK } else { 0 };
                    let c: IAudioClient = dev.Activate(CLSCTX_ALL, None).ok()?;
                    if c.Initialize(AUDCLNT_SHAREMODE_SHARED, loop_flag | AUDCLNT_STREAMFLAGS_EVENTCALLBACK | CONVERT, 2_000_000, 0, &want, None).is_ok() {
                        (c, RATE, 2u16, 32u16, true)
                    } else {
                        // this Windows won't convert: take the device's own format and convert below
                        let c: IAudioClient = dev.Activate(CLSCTX_ALL, None).ok()?;
                        let pf = c.GetMixFormat().ok()?;
                        let f = *pf;
                        // an "extensible" format says in its sub-type whether the 32-bit samples are float
                        let float = f.wFormatTag == 3 || (f.wFormatTag == 0xFFFE && std::ptr::read_unaligned(std::ptr::addr_of!((*(pf as *const WAVEFORMATEXTENSIBLE)).SubFormat)).data1 == 3);
                        let ok = c.Initialize(AUDCLNT_SHAREMODE_SHARED, loop_flag | AUDCLNT_STREAMFLAGS_EVENTCALLBACK, 2_000_000, 0, pf, None).is_ok();
                        CoTaskMemFree(Some(pf as _));
                        if !ok { return None; }
                        (c, f.nSamplesPerSec, f.nChannels, f.wBitsPerSample, float)
                    }
                }
            };
            if (bits != 32 && bits != 16) || ch == 0 || rate == 0 { return None; }
            let ev = CreateEventW(None, false, false, PCWSTR::null()).ok()?;
            let _ = client.SetEventHandle(ev);
            let cap: IAudioCaptureClient = client.GetService().ok()?;
            client.Start().ok()?;
            let mut conv = Convert::new(rate, ch);
            let t0 = Instant::now();
            let mut written: u64 = 0;
            let mut raw: Vec<f32> = Vec::with_capacity(rate as usize * ch as usize / 10);
            let mut out: Vec<f32> = Vec::with_capacity(RATE as usize / 5);
            while !stop.load(Ordering::SeqCst) {
                let _ = WaitForSingleObject(ev, 20) == WAIT_OBJECT_0;
                raw.clear();
                let mut n = cap.GetNextPacketSize().unwrap_or(0);
                while n > 0 {
                    let mut data: *mut u8 = std::ptr::null_mut();
                    let (mut frames, mut fl) = (0u32, 0u32);
                    if cap.GetBuffer(&mut data, &mut frames, &mut fl, None, None).is_err() { break; }
                    let count = frames as usize * ch as usize;
                    if fl & (AUDCLNT_BUFFERFLAGS_SILENT.0 as u32) != 0 || data.is_null() {
                        raw.resize(raw.len() + count, 0.0);
                    } else if bits == 32 && float {
                        raw.extend_from_slice(std::slice::from_raw_parts(data as *const f32, count));
                    } else if bits == 32 {
                        raw.extend(std::slice::from_raw_parts(data as *const i32, count).iter().map(|&s| s as f32 / 2147483648.0));
                    } else {
                        raw.extend(std::slice::from_raw_parts(data as *const i16, count).iter().map(|&s| s as f32 / 32768.0));
                    }
                    let _ = cap.ReleaseBuffer(frames);
                    n = cap.GetNextPacketSize().unwrap_or(0);
                }
                out.clear();
                conv.push(&raw, &mut out);
                written += (out.len() / 2) as u64;
                let due = (t0.elapsed().as_secs_f64() * RATE as f64) as u64;
                if due > written + RATE as u64 / 20 {
                    let gap = (due - written) as usize;
                    out.resize(out.len() + gap * 2, 0.0);
                    written += gap as u64;
                }
                if !out.is_empty() && !sink(&out) { break; }
            }
            let _ = client.Stop();
            let _ = CloseHandle(ev);
            Some(())
        })();
        CoUninitialize();
    }
}

/// any rate / channel count → 48 kHz stereo (only used when Windows can't convert)
struct Convert { rate: u32, ch: u16, pos: f64, last: [f32; 2] }
impl Convert {
    fn new(rate: u32, ch: u16) -> Self { Convert { rate, ch, pos: 0.0, last: [0.0; 2] } }
    fn stereo(f: &[f32]) -> [f32; 2] {
        match f.len() {
            0 => [0.0; 2],
            1 => [f[0]; 2],
            2 => [f[0], f[1]],
            // front left / right, with the centre (and the rest, quieter) folded in
            n => {
                let c = f[2] * 0.707;
                let (mut l, mut r) = (f[0] + c, f[1] + c);
                for (i, x) in f.iter().enumerate().skip(4) { if i % 2 == 0 { l += x * 0.5 } else { r += x * 0.5 } }
                let _ = n;
                [l, r]
            }
        }
    }
    fn push(&mut self, raw: &[f32], out: &mut Vec<f32>) {
        let ch = self.ch as usize;
        if self.rate == RATE && ch == 2 { out.extend_from_slice(raw); return; }
        let frames: Vec<[f32; 2]> = raw.chunks_exact(ch).map(Self::stereo).collect();
        if self.rate == RATE { out.extend(frames.iter().flatten()); return; }
        // straight-line in-between values; `pos` carries over between packets
        let step = self.rate as f64 / RATE as f64;
        while self.pos < frames.len() as f64 {
            let i = self.pos.floor() as isize;
            let t = (self.pos - i as f64) as f32;
            let a = if i < 0 { self.last } else { frames[i as usize] };
            let b = frames.get((i + 1).max(0) as usize).copied().unwrap_or(a);
            out.push(a[0] + (b[0] - a[0]) * t);
            out.push(a[1] + (b[1] - a[1]) * t);
            self.pos += step;
        }
        self.pos -= frames.len() as f64;
        if let Some(l) = frames.last() { self.last = *l; }
        if self.pos >= 0.0 { self.pos -= 1.0; } // the next packet starts right after `last`
    }
}

/* ---------- several sources → one stream for ffmpeg ---------- */
/// Each source is read on its own thread; one clock takes 10 ms from each, side by side
/// (source 1 = channels 1–2, source 2 = channels 3–4 …), and writes that to `out`
/// until `stop` is set. A source that has nothing (yet) gives silence, so they never drift apart.
pub fn mix_into(mut out: impl std::io::Write, srcs: Vec<Src>, stop: Arc<AtomicBool>) {
    use std::collections::VecDeque;
    use std::sync::Mutex;
    let n = srcs.len();
    let bufs: Vec<Arc<Mutex<VecDeque<f32>>>> = (0..n).map(|_| Arc::new(Mutex::new(VecDeque::new()))).collect();
    let hs: Vec<_> = srcs.into_iter().zip(&bufs).map(|(s, b)| {
        let (b, st) = (b.clone(), stop.clone());
        std::thread::Builder::new().name("twb-rec-src".into()).spawn(move || run(s, st, |pcm| {
            if let Ok(mut q) = b.lock() {
                q.extend(pcm.iter().copied());
                // never more than half a second behind: drop the oldest
                let max = RATE as usize; // 0.5 s × 2 channels
                if q.len() > max { let x = q.len() - max; q.drain(..x); }
            }
            true
        })).ok()
    }).collect();
    let t0 = Instant::now();
    let mut sent: u64 = 0;
    // a small head start so every source has delivered something
    std::thread::sleep(Duration::from_millis(60));
    while !stop.load(Ordering::SeqCst) {
        let due = (t0.elapsed().as_secs_f64() * RATE as f64) as u64;
        let frames = (due.saturating_sub(sent)) as usize;
        if frames >= (RATE / 100) as usize {
            let mut block = vec![0f32; frames * 2 * n];
            for (k, b) in bufs.iter().enumerate() {
                if let Ok(mut q) = b.lock() {
                    let take = q.len().min(frames * 2);
                    for (j, x) in q.drain(..take).enumerate() { block[(j / 2) * 2 * n + k * 2 + (j % 2)] = x; }
                }
            }
            let bytes: &[u8] = unsafe { std::slice::from_raw_parts(block.as_ptr() as *const u8, block.len() * 4) };
            if out.write_all(bytes).is_err() { break; }
            sent += frames as u64;
        }
        std::thread::sleep(Duration::from_millis(10));
    }
    stop.store(true, Ordering::SeqCst);
    drop(out);
    for h in hs.into_iter().flatten() { let _ = h.join(); }
}

#[cfg(test)]
mod live {
    use super::*;
    /// TWB_PIDS=1,2 cargo test --lib hears_a_program -- --ignored --nocapture : how loud each program is
    #[test]
    #[ignore]
    fn hears_a_program() {
        let mut v: Vec<(String, Src)> = std::env::var("TWB_PIDS").unwrap_or_default().split(',').filter_map(|p| p.parse().ok()).map(|p: u32| (p.to_string(), Src::App(p))).collect();
        v.push(("pc".into(), Src::Pc));
        let stop = Arc::new(AtomicBool::new(false));
        let hs: Vec<_> = v.into_iter().map(|(n, s)| { let st = stop.clone(); std::thread::spawn(move || { let mut top = 0f32; let mut c = 0; run(s, st, |p| { c += p.len(); top = p.iter().fold(top, |a, x| a.max(x.abs())); true }); println!("{n}: {top:.4} ({c})"); }) }).collect();
        std::thread::sleep(Duration::from_secs(4)); stop.store(true, Ordering::SeqCst); for h in hs { let _ = h.join(); }
    }
    /// cargo test --lib audiosrc::live -- --ignored --nocapture : plays a tone and measures each source
    #[test]
    #[ignore]
    fn sources_hear_a_tone() {
        let tone = std::env::temp_dir().join("twb-tone.wav");
        let voice = running_voice_apps();
        let mut srcs = vec![("pc", Src::Pc), ("mic", Src::Mic)];
        if let Some((_, pid)) = voice.first() { srcs.push(("all but voice", Src::AllBut(*pid))); srcs.push(("voice only", Src::App(*pid))); }
        let stop = Arc::new(AtomicBool::new(false));
        let hs: Vec<_> = srcs.into_iter().map(|(n, s)| { let st = stop.clone(); std::thread::spawn(move || {
            // Goertzel at 440 Hz (left channel) and the overall level
            let k = 2.0 * (2.0 * std::f64::consts::PI * 440.0 / RATE as f64).cos();
            let (mut s1, mut s2, mut cnt, mut sum) = (0f64, 0f64, 0usize, 0f64);
            run(s, st, |p| { for x in p.iter().step_by(2) { let s0 = *x as f64 + k * s1 - s2; s2 = s1; s1 = s0; sum += (*x as f64).powi(2); } cnt += p.len() / 2; true });
            let pw = (s1 * s1 + s2 * s2 - k * s1 * s2).max(1e-30) / (cnt.max(1) as f64).powi(2);
            (n, cnt, 10.0 * pw.log10(), 10.0 * (sum / cnt.max(1) as f64).max(1e-30).log10())
        }) }).collect();
        std::thread::sleep(Duration::from_millis(600));
        let _ = std::process::Command::new("powershell").args(["-NoProfile", "-Command", &format!("(New-Object Media.SoundPlayer '{}').PlaySync()", tone.display())]).status();
        std::thread::sleep(Duration::from_millis(300));
        stop.store(true, Ordering::SeqCst);
        for h in hs { let (n, c, tone_db, all_db) = h.join().unwrap(); println!("{n:>14}: {:.2} s   440 Hz {tone_db:>6.1} dB   all {all_db:>6.1} dB", c as f64 / RATE as f64); }
    }
}
