//! Screen + sound capture, shared by Remote (chapter IX), couch gaming and the screen recorder.
//!
//! - Screens: DXGI outputs of the main graphics card (the same numbering ffmpeg's ddagrab uses).
//! - Video: the bundled ffmpeg grabs the screen on the graphics card (Desktop Duplication) and
//!   encodes it there too (NVIDIA NVENC / AMD AMF), with x264 on the processor as the fallback.
//! - Sound: what the PC plays (WASAPI loopback), read here and handed to ffmpeg / the network.

use crate::{util, videocut};
use once_cell::sync::{Lazy, OnceCell};
use serde_json::{json, Value};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/* ---------- screens ---------- */
#[derive(Clone, Debug)]
pub struct Screen {
    pub idx: u32,
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
    pub primary: bool,
    pub device: String,
}

pub fn screens() -> Vec<Screen> {
    use windows::Win32::Graphics::Dxgi::*;
    let mut out = vec![];
    unsafe {
        let Ok(f) = CreateDXGIFactory1::<IDXGIFactory1>() else { return out };
        let Ok(a) = f.EnumAdapters1(0) else { return out };
        let mut i = 0u32;
        while let Ok(o) = a.EnumOutputs(i) {
            if let Ok(d) = o.GetDesc() {
                let r = d.DesktopCoordinates;
                let n = d.DeviceName.iter().position(|&c| c == 0).unwrap_or(d.DeviceName.len());
                if d.AttachedToDesktop.as_bool() {
                    out.push(Screen { idx: i, x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top, primary: r.left == 0 && r.top == 0, device: String::from_utf16_lossy(&d.DeviceName[..n]) });
                }
            }
            i += 1;
        }
    }
    out
}
pub fn screens_json() -> Value {
    Value::Array(screens().iter().enumerate().map(|(n, s)| json!({
        "idx": s.idx, "w": s.w, "h": s.h, "primary": s.primary,
        "name": format!("Screen {} — {}×{}{}", n + 1, s.w, s.h, if s.primary { " (main)" } else { "" })
    })).collect())
}
pub fn screen(idx: u32) -> Option<Screen> {
    let all = screens();
    all.iter().find(|s| s.idx == idx).cloned().or_else(|| all.into_iter().next())
}

/* ---------- ffmpeg ---------- */
static FF: OnceCell<Option<PathBuf>> = OnceCell::new();
/// the bundled ffmpeg, fingerprint-checked once
pub fn ffmpeg() -> Option<PathBuf> {
    FF.get_or_init(|| {
        let p = match util::APP.get() {
            Some(app) => videocut::ffmpeg_path(app)?,
            None if !util::PACKAGED => PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("bin").join("ffmpeg.exe"),
            None => return None,
        };
        videocut::ffmpeg_ok(&p).then_some(p)
    }).clone()
}
fn cmd(ff: &Path) -> Command {
    use std::os::windows::process::CommandExt;
    let mut c = Command::new(ff);
    c.creation_flags(0x0800_0000); // no console window
    c
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Enc { Nvenc, Amf, X264 }
impl Enc {
    pub fn name(&self) -> &'static str {
        match self { Enc::Nvenc => "NVIDIA graphics card", Enc::Amf => "AMD graphics card", Enc::X264 => "processor" }
    }
}
static ENC: Lazy<Mutex<Option<Enc>>> = Lazy::new(|| Mutex::new(None));
/// the fastest encoder that works on this PC (tested once with a tiny grab)
pub fn encoder() -> Enc {
    if let Some(e) = *ENC.lock().unwrap() { return e; }
    let found = (|| {
        let ff = ffmpeg()?;
        for (e, codec) in [(Enc::Nvenc, "h264_nvenc"), (Enc::Amf, "h264_amf")] {
            // a test encode of a tiny source (never waits on the screen, which can stall while
            // Windows shows a protected dialog)
            if run_for(&ff, &["-f", "lavfi", "-i", "color=c=black:s=256x144:r=10", "-frames:v", "3", "-c:v", codec, "-f", "null", "-"], 8) { return Some(e); }
        }
        None
    })().unwrap_or(Enc::X264);
    *ENC.lock().unwrap() = Some(found);
    found
}

/// runs ffmpeg with these arguments; true if it finished well within `secs` (killed otherwise)
fn run_for(ff: &Path, args: &[&str], secs: u64) -> bool {
    let Ok(mut c) = cmd(ff).args(["-hide_banner", "-loglevel", "error"]).args(args).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn() else { return false };
    let t = std::time::Instant::now();
    loop {
        match c.try_wait() {
            Ok(Some(st)) => return st.success(),
            Ok(None) if t.elapsed() < std::time::Duration::from_secs(secs) => std::thread::sleep(std::time::Duration::from_millis(30)),
            _ => { let _ = c.kill(); let _ = c.wait(); return false; }
        }
    }
}
/// the fast graphics-card screen grab (Desktop Duplication) gives pictures right now? It can stall
/// (some protected Windows dialogs, some drivers); then the slower GDI grab is used instead.
static DDA_WORKED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
pub fn dda_ok(screen: u32) -> bool {
    use std::sync::atomic::Ordering;
    if DDA_WORKED.load(Ordering::Relaxed) { return true; }
    let Some(ff) = ffmpeg() else { return false };
    let ok = run_for(&ff, &["-f", "lavfi", "-i", &format!("ddagrab=output_idx={screen}:framerate=30"), "-frames:v", "1", "-f", "null", "-"], 3);
    if ok { DDA_WORKED.store(true, Ordering::Relaxed); }
    ok
}

#[derive(Clone)]
pub struct VideoOpts {
    pub screen: u32,
    pub fps: u32,
    /// stream: target bitrate in kbit/s
    pub kbps: u32,
    /// record: 0 = best … 3 = smallest
    pub quality: u8,
    /// scale down to fit this size (0 = keep)
    pub max_w: i32,
    pub max_h: i32,
    pub mouse: bool,
}

/// ffmpeg arguments for grabbing + encoding the screen (input and video codec part)
fn video_args(o: &VideoOpts, stream: bool) -> Vec<String> {
    let e = encoder();
    let mut a: Vec<String> = vec!["-hide_banner".into(), "-loglevel".into(), "error".into(), "-nostats".into()];
    if stream { a.extend(["-fflags", "nobuffer", "-flags", "low_delay"].map(String::from)); }
    let hw = dda_ok(o.screen);
    if hw {
        a.extend(["-f".into(), "lavfi".into(), "-i".into(), format!("ddagrab=output_idx={}:framerate={}:draw_mouse={}", o.screen, o.fps, if o.mouse { 1 } else { 0 })]);
    } else {
        let sc = screen(o.screen).or_else(|| screen(0));
        a.extend(["-f", "gdigrab", "-framerate"].map(String::from));
        a.push(o.fps.min(60).to_string());
        a.extend(["-draw_mouse".into(), if o.mouse { "1" } else { "0" }.into()]);
        if let Some(sc) = sc {
            a.extend(["-offset_x".into(), sc.x.to_string(), "-offset_y".into(), sc.y.to_string(), "-video_size".into(), format!("{}x{}", sc.w, sc.h)]);
        }
        a.extend(["-i", "desktop"].map(String::from));
    }
    let scale = if o.max_w > 0 && o.max_h > 0 { format!("{}:{}:force_original_aspect_ratio=decrease:force_divisible_by=2", o.max_w, o.max_h) } else { String::new() };
    codec_args(a, &scale, e, o, stream, hw)
}
fn codec_args(mut a: Vec<String>, scale: &str, e: Enc, o: &VideoOpts, stream: bool, hw: bool) -> Vec<String> {
    {
        // pictures from the graphics-card grab live in video memory: copy them down before scaling
        let dl = if hw { "hwdownload,format=bgra," } else { "" };
        let g = (o.fps * 2).to_string();
        let br = format!("{}k", o.kbps.max(500));
        let buf = format!("{}k", (o.kbps.max(500) / o.fps.max(1)) * 3);
        let push = |a: &mut Vec<String>, v: &[&str]| a.extend(v.iter().map(|x| x.to_string()));
        match e {
            Enc::Nvenc => {
                if !scale.is_empty() { push(&mut a, &["-vf", &format!("{dl}scale={scale},format=nv12")]); } else if !hw { push(&mut a, &["-vf", "format=nv12"]); }
                push(&mut a, &["-c:v", "h264_nvenc", "-g", &g, "-bf", "0"]);
                if stream {
                    push(&mut a, &["-preset", "p1", "-tune", "ull", "-zerolatency", "1", "-delay", "0", "-rc", "cbr", "-b:v", &br, "-maxrate", &br, "-bufsize", &buf, "-aud", "1", "-profile:v", "high"]);
                } else {
                    let cq = ["19", "23", "27", "31"][o.quality.min(3) as usize];
                    push(&mut a, &["-preset", "p4", "-tune", "hq", "-rc", "vbr", "-cq", cq, "-b:v", "0", "-profile:v", "high"]);
                }
            }
            Enc::Amf => {
                if !scale.is_empty() { push(&mut a, &["-vf", &format!("{dl}scale={scale},format=nv12")]); } else if !hw { push(&mut a, &["-vf", "format=nv12"]); }
                push(&mut a, &["-c:v", "h264_amf", "-g", &g, "-bf", "0"]);
                if stream {
                    push(&mut a, &["-usage", "ultralowlatency", "-quality", "speed", "-rc", "cbr", "-b:v", &br, "-maxrate", &br, "-bufsize", &buf, "-aud", "1"]);
                } else {
                    let qp = ["20", "24", "28", "32"][o.quality.min(3) as usize];
                    push(&mut a, &["-usage", "transcoding", "-quality", "balanced", "-rc", "cqp", "-qp_i", qp, "-qp_p", qp]);
                }
            }
            Enc::X264 => {
                let vf = if scale.is_empty() { format!("{dl}format=yuv420p") } else { format!("{dl}scale={scale},format=yuv420p") };
                push(&mut a, &["-vf", &vf, "-c:v", "libx264", "-g", &g, "-bf", "0"]);
                if stream {
                    push(&mut a, &["-preset", "ultrafast", "-tune", "zerolatency", "-b:v", &br, "-maxrate", &br, "-bufsize", &buf, "-x264-params", "aud=1"]);
                } else {
                    let crf = ["18", "22", "26", "30"][o.quality.min(3) as usize];
                    push(&mut a, &["-preset", "veryfast", "-crf", crf]);
                }
            }
        }
        a
    }
}

/* ---------- live stream: H.264 frames out of ffmpeg ---------- */
pub struct Frame {
    pub key: bool,
    pub data: Vec<u8>,
}
/// starts ffmpeg; `on_frame` gets one whole frame (access unit) at a time. Returns the child to kill.
pub fn start_stream(o: &VideoOpts, mut on_frame: impl FnMut(Frame) -> bool + Send + 'static) -> Result<Child, String> {
    let ff = ffmpeg().ok_or("ffmpeg is missing or changed — reinstall the book")?;
    let mut args = video_args(o, true);
    args.extend(["-an", "-f", "h264", "-flush_packets", "1", "pipe:1"].map(String::from));
    let mut child = cmd(&ff).args(&args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|e| e.to_string())?;
    let mut out = child.stdout.take().ok_or("no output")?;
    std::thread::Builder::new().name("twb-cap-read".into()).spawn(move || {
        let mut buf: Vec<u8> = Vec::with_capacity(1 << 20);
        let mut tmp = vec![0u8; 256 * 1024];
        loop {
            let n = match out.read(&mut tmp) { Ok(0) | Err(_) => break, Ok(n) => n };
            buf.extend_from_slice(&tmp[..n]);
            // split at access unit delimiters (NAL type 9), keep the last (unfinished) one
            let starts = aud_starts(&buf);
            if starts.len() < 2 { if buf.len() > 32 << 20 { buf.clear(); } continue; }
            let mut last = 0;
            for w in starts.windows(2) {
                let au = &buf[w[0]..w[1]];
                if !on_frame(Frame { key: has_idr(au), data: au.to_vec() }) { return; }
                last = w[1];
            }
            buf.drain(..last);
        }
    }).map_err(|e| e.to_string())?;
    Ok(child)
}
/// positions of 00 00 00 01 09 / 00 00 01 09 (the start code of an AUD NAL)
fn aud_starts(b: &[u8]) -> Vec<usize> {
    let mut v = vec![];
    let mut i = 0;
    while i + 4 < b.len() {
        if b[i] == 0 && b[i + 1] == 0 {
            if b[i + 2] == 1 && b[i + 3] & 0x1f == 9 { v.push(i); i += 4; continue; }
            if b[i + 2] == 0 && b[i + 3] == 1 && b[i + 4] & 0x1f == 9 { v.push(i); i += 5; continue; }
        }
        i += 1;
    }
    v
}
fn has_idr(b: &[u8]) -> bool {
    let mut i = 0;
    while i + 3 < b.len() {
        if b[i] == 0 && b[i + 1] == 0 && b[i + 2] == 1 {
            let t = b[i + 3] & 0x1f;
            if t == 5 || t == 7 { return true; }
            i += 3;
        } else { i += 1; }
    }
    false
}

/* ---------- recording to a file ---------- */
pub struct Recording {
    pub child: Child,
    pub with_sound: bool,
    pub stop_sound: Arc<AtomicBool>,
}
pub fn start_recording(o: &VideoOpts, file: &std::path::Path, sound: bool) -> Result<Recording, String> {
    let ff = ffmpeg().ok_or("ffmpeg is missing or changed — reinstall the book")?;
    let fmt = if sound { loopback_format() } else { None };
    let mut args = video_args(o, false);
    let mut stdin_audio = false;
    if let Some((rate, ch)) = fmt {
        // the PC's sound arrives on ffmpeg's input pipe as 32-bit float
        args.extend(["-f", "f32le", "-ar", &rate.to_string(), "-ac", &ch.to_string(), "-thread_queue_size", "1024", "-i", "pipe:0",
            "-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "192k", "-ac", "2", "-shortest"].map(String::from));
        stdin_audio = true;
    } else {
        args.push("-an".into());
    }
    args.extend(["-movflags", "+faststart", "-y"].map(String::from));
    args.push(file.display().to_string());
    let mut child = cmd(&ff).args(&args).stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map_err(|e| e.to_string())?;
    let stop = Arc::new(AtomicBool::new(false));
    if stdin_audio {
        let mut pipe = child.stdin.take().ok_or("no input")?;
        let st = stop.clone();
        std::thread::Builder::new().name("twb-rec-sound".into()).spawn(move || {
            use std::io::Write;
            loopback(st, |pcm, _, _| {
                let bytes: &[u8] = unsafe { std::slice::from_raw_parts(pcm.as_ptr() as *const u8, pcm.len() * 4) };
                pipe.write_all(bytes).is_ok()
            });
            drop(pipe); // end of sound → ffmpeg finishes the file (-shortest)
        }).map_err(|e| e.to_string())?;
    }
    Ok(Recording { child, with_sound: stdin_audio, stop_sound: stop })
}
/// stop and let ffmpeg finish the file properly; waits up to 20 s
pub fn stop_recording(mut r: Recording) -> bool {
    if r.with_sound {
        r.stop_sound.store(true, Ordering::SeqCst);
    } else if let Some(mut i) = r.child.stdin.take() {
        use std::io::Write;
        let _ = i.write_all(b"q");
        let _ = i.flush();
    }
    let t = Instant::now();
    loop {
        match r.child.try_wait() {
            Ok(Some(s)) => return s.success() || s.code() == Some(255),
            Ok(None) if t.elapsed() < Duration::from_secs(20) => std::thread::sleep(Duration::from_millis(100)),
            _ => { let _ = r.child.kill(); return false; }
        }
    }
}

/* ---------- the PC's sound (WASAPI loopback) ---------- */
/// (sample rate, channels) of the default playback device
pub fn loopback_format() -> Option<(u32, u16)> {
    std::thread::spawn(|| unsafe {
        use windows::Win32::Media::Audio::*;
        use windows::Win32::System::Com::*;
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let r = (|| {
            let en: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
            let dev = en.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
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

/// reads what the PC plays until `stop` is set or `sink` returns false.
/// `sink` gets interleaved 32-bit float samples, sample rate and channel count.
/// Silence is filled in when nothing plays, so the sound keeps pace with the clock.
pub fn loopback(stop: Arc<AtomicBool>, mut sink: impl FnMut(&[f32], u32, u16) -> bool) {
    unsafe {
        use windows::Win32::Media::Audio::*;
        use windows::Win32::System::Com::*;
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let _ = (|| -> Option<()> {
            let en: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
            let dev = en.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
            let client: IAudioClient = dev.Activate(CLSCTX_ALL, None).ok()?;
            let pf = client.GetMixFormat().ok()?;
            let f = *pf;
            let (rate, ch, bits) = (f.nSamplesPerSec, f.nChannels, f.wBitsPerSample);
            let ok = client.Initialize(AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK, 2_000_000, 0, pf, None).is_ok();
            CoTaskMemFree(Some(pf as _));
            if !ok || (bits != 32 && bits != 16) { return None; }
            let cap: IAudioCaptureClient = client.GetService().ok()?;
            client.Start().ok()?;
            let t0 = Instant::now();
            let mut written: u64 = 0;
            let mut out: Vec<f32> = Vec::with_capacity(rate as usize * ch as usize / 10);
            while !stop.load(Ordering::SeqCst) {
                std::thread::sleep(Duration::from_millis(10));
                out.clear();
                let mut n = cap.GetNextPacketSize().unwrap_or(0);
                while n > 0 {
                    let mut data: *mut u8 = std::ptr::null_mut();
                    let (mut frames, mut flags) = (0u32, 0u32);
                    if cap.GetBuffer(&mut data, &mut frames, &mut flags, None, None).is_err() { break; }
                    let count = frames as usize * ch as usize;
                    if flags & (AUDCLNT_BUFFERFLAGS_SILENT.0 as u32) != 0 || data.is_null() {
                        out.resize(out.len() + count, 0.0);
                    } else if bits == 32 {
                        out.extend_from_slice(std::slice::from_raw_parts(data as *const f32, count));
                    } else {
                        out.extend(std::slice::from_raw_parts(data as *const i16, count).iter().map(|&s| s as f32 / 32768.0));
                    }
                    let _ = cap.ReleaseBuffer(frames);
                    n = cap.GetNextPacketSize().unwrap_or(0);
                }
                written += (out.len() / ch as usize) as u64;
                // nothing playing: Windows sends nothing, so add the missing silence
                let due = (t0.elapsed().as_secs_f64() * rate as f64) as u64;
                if due > written + rate as u64 / 20 {
                    let gap = (due - written) as usize;
                    out.resize(out.len() + gap * ch as usize, 0.0);
                    written += gap as u64;
                }
                if !out.is_empty() && !sink(&out, rate, ch) { break; }
            }
            let _ = client.Stop();
            Some(())
        })();
        CoUninitialize();
    }
}

/// keep the PC (and its screen) awake while something is shared or recorded
pub struct Awake;
impl Awake {
    pub fn new() -> Awake {
        // per-thread in Windows; held by a small thread that lives as long as this value
        AWAKE.fetch_add(1, Ordering::SeqCst);
        Awake
    }
}
impl Drop for Awake {
    fn drop(&mut self) { AWAKE.fetch_sub(1, Ordering::SeqCst); }
}
static AWAKE: std::sync::atomic::AtomicI32 = std::sync::atomic::AtomicI32::new(0);
pub fn start_awake_keeper() {
    std::thread::Builder::new().name("twb-awake".into()).spawn(|| {
        use windows::Win32::System::Power::*;
        let mut on = false;
        loop {
            let want = AWAKE.load(Ordering::SeqCst) > 0;
            if want != on {
                unsafe { SetThreadExecutionState(if want { ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED } else { ES_CONTINUOUS }); }
                on = want;
            }
            std::thread::sleep(Duration::from_secs(2));
        }
    }).ok();
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn split() {
        let s = [0, 0, 0, 1, 9, 0x10, 0, 0, 1, 0x65, 1, 2, 0, 0, 0, 1, 9, 0x10, 0, 0, 1, 0x41, 3];
        let st = aud_starts(&s);
        assert_eq!(st, vec![0, 12]);
        assert!(has_idr(&s[0..12]));
        assert!(!has_idr(&s[12..]));
    }
    /// cargo test --lib live_capture -- --ignored --nocapture
    #[test]
    #[ignore]
    fn live_capture() {
        println!("screens: {:?}", screens());
        println!("sound: {:?}", loopback_format());
        let stop = Arc::new(AtomicBool::new(false));
        let st = stop.clone();
        let mut total = 0usize;
        std::thread::spawn(move || { std::thread::sleep(Duration::from_millis(1500)); st.store(true, Ordering::SeqCst); });
        loopback(stop, |p, r, c| { total += p.len(); let _ = (r, c); true });
        println!("loopback samples in 1.5 s: {total}");
    }
}
