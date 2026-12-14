//! Video editing: the parts you picked (from one clip or several), joined with transitions,
//! then a look (the same sliders and looks as Photo edit), speed, turn / flip, text, fades,
//! volume and size, saved as MP4, MKV, MOV, WebM or GIF. Done by the bundled ffmpeg
//! (fingerprint-checked) on the graphics card when it can. The originals are never changed.

use crate::{capture, util, videocut};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

pub const TRANSITIONS: [&str; 14] = ["cut", "fade", "fadeblack", "fadewhite", "dissolve", "wipeleft", "wiperight", "slideleft", "slideright", "circleopen", "circleclose", "radial", "pixelize", "zoomin"];
const FORMATS: [&str; 5] = ["mp4", "mkv", "mov", "webm", "gif"];

#[derive(Debug, Clone)]
struct Part { file: PathBuf, start: f64, len: f64 }
#[derive(Debug, Clone, Copy, PartialEq)]
struct Probe { w: u32, h: u32, fps: f64, audio: bool }

/// what ffmpeg says about a file: picture size, frame rate, whether it has sound
fn probe(ff: &Path, file: &Path) -> Option<Probe> {
    use std::os::windows::process::CommandExt;
    let out = std::process::Command::new(ff).creation_flags(0x0800_0000).args(["-hide_banner", "-nostdin", "-i"]).arg(file).stdin(std::process::Stdio::null()).output().ok()?;
    parse_probe(&String::from_utf8_lossy(&out.stderr))
}
fn parse_probe(t: &str) -> Option<Probe> {
    let re = regex::Regex::new(r"Stream #\d+:\d+.*?: Video: .*?(\d{2,5})x(\d{2,5})").ok()?;
    let c = re.captures(t)?;
    let fps = regex::Regex::new(r"([\d.]+) fps").ok()?.captures(t).and_then(|c| c[1].parse::<f64>().ok()).filter(|f| (1.0..=240.0).contains(f)).unwrap_or(30.0);
    Some(Probe { w: c[1].parse().ok()?, h: c[2].parse().ok()?, fps, audio: t.contains(": Audio:") })
}

fn num(v: &Value, lo: f64, hi: f64, d: f64) -> f64 {
    v.as_f64().filter(|x| x.is_finite()).map(|x| x.clamp(lo, hi)).unwrap_or(d)
}

/// the look: Photo edit's sliders (−100…100) as ffmpeg filters, in the same order the page previews them
pub fn look_filters(a: &Value, h: u32) -> Vec<String> {
    let g = |k: &str, lo: f64| num(&a[k], lo, 100.0, 0.0);
    let (exposure, bright, contrast, fade) = (g("exposure", -100.0), g("bright", -100.0), g("contrast", -100.0), g("fade", 0.0));
    let (sat, temp, tint, hue) = (g("sat", -100.0), g("temp", -100.0), g("tint", -100.0), num(&a["hue"], -180.0, 180.0, 0.0));
    let (vig, blur, sharpen, grain, sepia, gray) = (g("vignette", 0.0), g("blur", 0.0), g("sharpen", 0.0), g("grain", 0.0), g("sepia", 0.0), g("gray", 0.0));
    let mut f = vec![];
    // brightness × warmth × tint: one colour multiply
    let br = ((100.0 + bright) / 100.0) * 2f64.powf(exposure / 60.0);
    let (r, gg, b) = (br * (1.0 + temp * 0.0012), br * (1.0 - tint * 0.0010), br * (1.0 - temp * 0.0012));
    if (r - 1.0).abs() > 0.001 || (gg - 1.0).abs() > 0.001 || (b - 1.0).abs() > 0.001 { f.push(format!("colorchannelmixer=rr={r:.4}:gg={gg:.4}:bb={b:.4}")); }
    if contrast != 0.0 || sat != 0.0 { f.push(format!("eq=contrast={:.3}:saturation={:.3}", (100.0 + contrast) / 100.0, (100.0 + sat) / 100.0)); }
    if hue != 0.0 { f.push(format!("hue=h={hue:.0}")); }
    if sepia > 0.0 {
        let k = sepia / 100.0;
        let m = |i: f64, s: f64| i * (1.0 - k) + s * k;
        f.push(format!("colorchannelmixer={:.3}:{:.3}:{:.3}:0:{:.3}:{:.3}:{:.3}:0:{:.3}:{:.3}:{:.3}", m(1.0, 0.393), m(0.0, 0.769), m(0.0, 0.189), m(0.0, 0.349), m(1.0, 0.686), m(0.0, 0.168), m(0.0, 0.272), m(0.0, 0.534), m(1.0, 0.131)));
    }
    if gray > 0.0 { f.push(format!("hue=s={:.3}", 1.0 - gray / 100.0)); }
    if fade > 0.0 { f.push(format!("curves=all='0/{:.3} 1/1'", fade / 100.0 * 0.35)); }
    if blur > 0.0 { f.push(format!("gblur=sigma={:.2}", blur / 100.0 * 12.0 * (h as f64 / 1000.0).max(1.0))); }
    if sharpen > 0.0 { f.push(format!("unsharp=5:5:{:.2}", sharpen / 100.0 * 1.5)); }
    if grain > 0.0 { f.push(format!("noise=alls={:.0}:allf=t", grain / 100.0 * 30.0)); }
    if vig > 0.0 { f.push(format!("vignette=angle={:.3}", 0.15 + vig / 100.0 * 0.6)); }
    f
}

/// a filter-safe path inside quotes
fn fpath(p: &Path) -> String { p.display().to_string().replace('\\', "/").replace(':', "\\:").replace('\'', "") }

/// slow down / speed up the sound: atempo takes 0.5–2 at a time
fn atempo(s: f64) -> String {
    let mut parts = vec![];
    let mut x = s;
    while x > 2.0 { parts.push("atempo=2.0".to_string()); x /= 2.0; }
    while x < 0.5 { parts.push("atempo=0.5".to_string()); x /= 0.5; }
    parts.push(format!("atempo={x:.4}"));
    parts.join(",")
}

struct Built { args: Vec<String>, total: f64 }

/// builds the ffmpeg command for the plan
fn build(parts: &[Part], probes: &[Probe], p: &Value, dest: &Path, textfile: Option<&Path>, enc: capture::Enc) -> Result<Built, String> {
    let n = parts.len();
    let first = probes[0];
    // one picture size for all: the first part's (even numbers), or the size you chose
    let (mut w, mut h) = (first.w & !1, first.h & !1);
    let fps = probes.iter().map(|x| x.fps).fold(0.0, f64::max).min(120.0).max(10.0);
    let fmt = p["format"].as_str().filter(|f| FORMATS.contains(f)).unwrap_or("mp4");
    let gif = fmt == "gif";
    let sound = !gif && p["sound"].as_bool() != Some(false);
    let speed = num(&p["speed"], 0.25, 4.0, 1.0);
    let mut kind = p["transition"]["kind"].as_str().filter(|k| TRANSITIONS.contains(k)).unwrap_or("cut");
    let shortest = parts.iter().map(|x| x.len).fold(f64::MAX, f64::min);
    let td = num(&p["transition"]["secs"], 0.2, 3.0, 1.0).min(shortest / 2.0);
    if n < 2 || td < 0.1 { kind = "cut"; }
    let sum: f64 = parts.iter().map(|x| x.len).sum();
    let joined = if kind == "cut" { sum } else { sum - td * (n - 1) as f64 };
    let total = joined / speed;

    let mut a: Vec<String> = ["-hide_banner", "-nostdin", "-y"].map(String::from).to_vec();
    for x in parts {
        a.extend(["-ss".into(), format!("{:.3}", x.start), "-t".into(), format!("{:.3}", x.len), "-i".into(), x.file.display().to_string()]);
    }
    let mut fc: Vec<String> = vec![];
    // every part: same size, frame rate and sound format
    for (i, (x, pr)) in parts.iter().zip(probes).enumerate() {
        fc.push(format!("[{i}:v]scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps={fps:.3},format=yuv420p,settb=AVTB[v{i}]"));
        if sound {
            if pr.audio { fc.push(format!("[{i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,asetpts=PTS-STARTPTS[a{i}]")); }
            else { fc.push(format!("anullsrc=r=48000:cl=stereo,atrim=duration={:.3}[a{i}]", x.len)); }
        }
    }
    // join them
    if n == 1 {
        fc.push("[v0]null[vj]".into());
        if sound { fc.push("[a0]anull[aj]".into()); }
    } else if kind == "cut" {
        let ins: String = (0..n).map(|i| if sound { format!("[v{i}][a{i}]") } else { format!("[v{i}]") }).collect();
        fc.push(format!("{ins}concat=n={n}:v=1:a={}{}", sound as u8, if sound { "[vj][aj]" } else { "[vj]" }));
    } else {
        let mut prev = "v0".to_string();
        let mut off = 0.0;
        for i in 1..n {
            off += parts[i - 1].len - td;
            let out = if i == n - 1 { "vj".to_string() } else { format!("x{i}") };
            fc.push(format!("[{prev}][v{i}]xfade=transition={kind}:duration={td:.3}:offset={off:.3}[{out}]"));
            prev = out;
        }
        if sound {
            let mut prev = "a0".to_string();
            for i in 1..n {
                let out = if i == n - 1 { "aj".to_string() } else { format!("y{i}") };
                fc.push(format!("[{prev}][a{i}]acrossfade=d={td:.3}[{out}]"));
                prev = out;
            }
        }
    }
    // the picture: speed, turn / flip, look, size, text, fades
    let mut vf: Vec<String> = vec![];
    if (speed - 1.0).abs() > 0.001 { vf.push(format!("setpts=PTS/{speed:.4}")); }
    match p["rotate"].as_i64().unwrap_or(0).rem_euclid(360) {
        90 => { vf.push("transpose=1".into()); std::mem::swap(&mut w, &mut h); }
        180 => vf.push("hflip,vflip".into()),
        270 => { vf.push("transpose=2".into()); std::mem::swap(&mut w, &mut h); }
        _ => {}
    }
    if p["flipH"].as_bool() == Some(true) { vf.push("hflip".into()); }
    if p["flipV"].as_bool() == Some(true) { vf.push("vflip".into()); }
    vf.extend(look_filters(&p["look"], h));
    let cap = match p["size"].as_str().unwrap_or("") { "2160" => 2160, "1440" => 1440, "1080" => 1080, "720" => 720, "480" => 480, _ => 0 };
    let cap = if gif && (cap == 0 || cap > 480) { 480 } else { cap };
    if cap > 0 && h.min(w) > cap { vf.push(if h <= w { format!("scale=-2:{cap}") } else { format!("scale={cap}:-2") }); }
    if let Some(tf) = textfile {
        let t = &p["text"];
        let size = match t["size"].as_str().unwrap_or("m") { "s" => 18, "l" => 8, _ => 12 };
        let y = match t["pos"].as_str().unwrap_or("bottom") { "top" => "h*0.07", "middle" => "(h-text_h)/2", _ => "h-text_h-h*0.08" };
        let col = match t["color"].as_str().unwrap_or("gold") { "white" => "white", "black" => "black", _ => "0xF5DC85" };
        let secs = num(&t["secs"], 0.0, 86400.0, 0.0);
        let en = if secs > 0.0 { format!(":enable='lt(t,{secs:.2})'") } else { String::new() };
        let font = ["georgia.ttf", "segoeui.ttf", "arial.ttf"].iter().map(|f| Path::new(r"C:\Windows\Fonts").join(f)).find(|f| f.is_file());
        let font = font.map(|f| format!("fontfile='{}':", fpath(&f))).unwrap_or_default();
        vf.push(format!("drawtext={font}expansion=none:textfile='{}':fontsize=h/{size}:fontcolor={col}:borderw=3:bordercolor=black@0.6:shadowx=2:shadowy=2:shadowcolor=black@0.4:x=(w-text_w)/2:y={y}{en}", fpath(tf)));
    }
    let fin = num(&p["fadeIn"], 0.0, 5.0, 0.0).min(total / 2.0);
    let fout = num(&p["fadeOut"], 0.0, 5.0, 0.0).min(total / 2.0);
    if fin > 0.0 { vf.push(format!("fade=t=in:st=0:d={fin:.2}")); }
    if fout > 0.0 { vf.push(format!("fade=t=out:st={:.3}:d={fout:.2}", total - fout)); }
    if gif {
        vf.push(format!("fps={}", (fps.min(15.0)) as u32));
        fc.push(format!("[vj]{},split[g1][g2];[g1]palettegen=stats_mode=diff[pal];[g2][pal]paletteuse=dither=bayer:bayer_scale=4[vo]", vf.join(",")));
    } else {
        vf.push("format=yuv420p".into());
        fc.push(format!("[vj]{}[vo]", vf.join(",")));
    }
    // the sound: speed, volume, fades
    if sound {
        let mut af: Vec<String> = vec![];
        if (speed - 1.0).abs() > 0.001 { af.push(atempo(speed)); }
        let vol = num(&p["volume"], 0.0, 200.0, 100.0);
        if (vol - 100.0).abs() > 0.5 { af.push(format!("volume={:.2}", vol / 100.0)); }
        if fin > 0.0 { af.push(format!("afade=t=in:st=0:d={fin:.2}")); }
        if fout > 0.0 { af.push(format!("afade=t=out:st={:.3}:d={fout:.2}", total - fout)); }
        if af.is_empty() { af.push("anull".into()); }
        fc.push(format!("[aj]{}[ao]", af.join(",")));
    }
    a.extend(["-filter_complex".into(), fc.join(";"), "-map".into(), "[vo]".into()]);
    if sound { a.extend(["-map".into(), "[ao]".into()]); }
    // the codecs
    match fmt {
        "gif" => a.extend(["-loop", "0"].map(String::from)),
        "webm" => {
            let av1 = match enc { capture::Enc::Nvenc => Some("av1_nvenc"), capture::Enc::Amf => Some("av1_amf"), _ => None }.filter(|c| capture::can_encode(c));
            match av1 {
                Some(c) => a.extend(["-c:v", c, "-cq", "30", "-b:v", "0"].map(String::from)),
                None => a.extend(["-c:v", "libvpx-vp9", "-deadline", "good", "-cpu-used", "4", "-row-mt", "1", "-crf", "32", "-b:v", "0"].map(String::from)),
            }
            if sound { a.extend(["-c:a", "libopus", "-b:a", "160k"].map(String::from)); }
        }
        _ => {
            match enc {
                capture::Enc::Nvenc => a.extend(["-c:v", "h264_nvenc", "-preset", "p5", "-rc", "vbr", "-cq", "21", "-b:v", "0"].map(String::from)),
                capture::Enc::Amf => a.extend(["-c:v", "h264_amf", "-quality", "quality", "-rc", "cqp", "-qp_i", "20", "-qp_p", "22"].map(String::from)),
                capture::Enc::X264 => a.extend(["-c:v", "libx264", "-preset", "veryfast", "-crf", "20"].map(String::from)),
            }
            if sound { a.extend(["-c:a", "aac", "-b:a", "192k"].map(String::from)); }
            if fmt != "mkv" { a.extend(["-movflags", "+faststart"].map(String::from)); }
        }
    }
    a.extend(["-progress".into(), "pipe:1".into(), "-nostats".into(), dest.display().to_string()]);
    Ok(Built { args: a, total })
}

pub async fn render(app: &tauri::AppHandle, p: &Value) -> Value {
    // the parts: only clips the page opened (by ticket), at most 30
    let Some(list) = p["parts"].as_array().filter(|l| !l.is_empty() && l.len() <= 30) else { return json!({ "error": "Add a part first" }) };
    let mut parts = vec![];
    for x in list {
        let Some(file) = x["ticket"].as_str().and_then(|t| videocut::CLIPS.lock().ok().and_then(|c| c.iter().find(|(k, _)| k == t).map(|(_, c)| c.file.clone()))) else {
            return json!({ "error": "A clip was closed — open it again" });
        };
        let (s, e) = (num(&x["start"], 0.0, 86400.0, 0.0), num(&x["end"], 0.0, 86400.0, 0.0));
        if e - s < 0.1 { return json!({ "error": "Each part must be longer than 0.1 s" }); }
        parts.push(Part { file, start: s, len: e - s });
    }
    let Some(ff) = videocut::ffmpeg_path(app) else { return json!({ "error": "The video tool (ffmpeg) is missing — reinstall the book" }) };
    let ff2 = ff.clone();
    let files: Vec<PathBuf> = parts.iter().map(|x| x.file.clone()).collect();
    let probed = tauri::async_runtime::spawn_blocking(move || {
        if !videocut::ffmpeg_ok(&ff2) { return Err("The video tool (ffmpeg) was changed on disk, so it was not started — reinstall the book".to_string()); }
        files.iter().map(|f| probe(&ff2, f).ok_or_else(|| format!("{} has no picture that can be read", f.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default()))).collect::<Result<Vec<_>, _>>()
    }).await.unwrap_or_else(|e| Err(e.to_string()));
    let probes = match probed { Ok(p) => p, Err(e) => return json!({ "error": e }) };
    let fmt = p["format"].as_str().filter(|f| FORMATS.contains(f)).unwrap_or("mp4");
    // the new file: never overwrites, never the original
    let wanted = p["name"].as_str().unwrap_or("");
    let first = parts[0].file.clone();
    let named = |w: &str, dir: Option<PathBuf>| {
        let d = videocut::out_name(&first, false, w, dir);
        d.with_extension(fmt)
    };
    let mut dest = named(wanted, videocut::save_dir());
    if !dest.parent().is_some_and(videocut::writable) { dest = named(wanted, Some(videocut::videos())); }
    let mut k = 2;
    while dest.exists() || parts.iter().any(|x| x.file == dest) {
        let stem = dest.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
        dest = dest.with_file_name(format!("{stem} {k}.{fmt}"));
        k += 1;
    }
    // the text goes through a file, so nothing typed can change the command
    let text = p["text"]["t"].as_str().map(|t| t.chars().filter(|c| !c.is_control() || *c == '\n').take(200).collect::<String>()).filter(|t| !t.trim().is_empty());
    let tf = text.as_ref().and_then(|t| {
        let f = util::data_dir().join("video-text.txt");
        std::fs::write(&f, t).ok().map(|_| f)
    });
    let enc = tauri::async_runtime::spawn_blocking(capture::encoder).await.unwrap_or(capture::Enc::X264);
    let b = match build(&parts, &probes, p, &dest, tf.as_deref(), enc) { Ok(b) => b, Err(e) => return json!({ "error": e }) };
    let from = format!("{} part{}", parts.len(), if parts.len() == 1 { "" } else { "s" });
    let mut r = videocut::run_job(&ff, &b.args, b.total, &dest, from, videocut::fmt(b.total)).await;
    // the graphics card refused (busy, old driver): once more on the processor
    if r["error"].is_string() && !matches!(enc, capture::Enc::X264) && !["gif", "webm"].contains(&fmt) {
        if let Ok(b) = build(&parts, &probes, p, &dest, tf.as_deref(), capture::Enc::X264) { r = videocut::run_job(&ff, &b.args, b.total, &dest, format!("{} parts", parts.len()), videocut::fmt(b.total)).await; }
    }
    if let Some(f) = tf { let _ = std::fs::remove_file(f); }
    r
}

#[tauri::command]
pub async fn vedit_render(app: tauri::AppHandle, p: Value) -> Result<Value, String> {
    if !p.is_object() { return Err("Invalid".into()); }
    let _g = util::single("vcut")?;
    videocut::RUNNING.store(true, std::sync::atomic::Ordering::SeqCst);
    let r = render(&app, &p).await;
    videocut::RUNNING.store(false, std::sync::atomic::Ordering::SeqCst);
    Ok(r)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reads_ffmpeg_info() {
        let t = "  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 1920x1080 [SAR 1:1 DAR 16:9], 8000 kb/s, 59.94 fps, 60 tbr\n  Stream #0:1[0x2](und): Audio: aac (LC), 48000 Hz, stereo";
        assert_eq!(parse_probe(t), Some(Probe { w: 1920, h: 1080, fps: 59.94, audio: true }));
        assert_eq!(parse_probe("Stream #0:0: Audio: mp3"), None);
        assert_eq!(atempo(4.0), "atempo=2.0,atempo=2.0000");
        assert_eq!(atempo(0.25), "atempo=0.5,atempo=0.5000");
    }
    #[test]
    fn looks_become_filters() {
        assert!(look_filters(&json!({}), 1080).is_empty());
        let f = look_filters(&json!({ "gray": 100, "contrast": 45, "vignette": 45, "bright": 9999 }), 1080);
        assert!(f.iter().any(|x| x.starts_with("hue=s=0.000")) && f.iter().any(|x| x.starts_with("vignette")) && f.iter().any(|x| x.contains("rr=2.0000")));
    }
    #[test]
    fn plan_joins_and_names() {
        let parts = vec![Part { file: "C:\\a.mp4".into(), start: 1.0, len: 5.0 }, Part { file: "C:\\b.mov".into(), start: 0.0, len: 3.0 }];
        let pr = [Probe { w: 1920, h: 1080, fps: 60.0, audio: true }, Probe { w: 1280, h: 720, fps: 30.0, audio: false }];
        let b = build(&parts, &pr, &json!({ "transition": { "kind": "fade", "secs": 1 }, "speed": 2, "format": "mp4", "text": { "t": "x" } }), Path::new("C:\\o.mp4"), Some(Path::new("C:\\t.txt")), capture::Enc::X264).unwrap();
        let fc = &b.args[b.args.iter().position(|x| x == "-filter_complex").unwrap() + 1];
        assert!(fc.contains("xfade=transition=fade:duration=1.000:offset=4.000") && fc.contains("acrossfade") && fc.contains("anullsrc") && fc.contains("setpts=PTS/2"));
        assert!(fc.contains("textfile='C\\:/t.txt'"));
        assert!((b.total - 3.5).abs() < 1e-9);
        // a made-up transition is just a cut
        let b = build(&parts, &pr, &json!({ "transition": { "kind": "x;rm" }, "format": "gif" }), Path::new("C:\\o.gif"), None, capture::Enc::X264).unwrap();
        let fc = &b.args[b.args.iter().position(|x| x == "-filter_complex").unwrap() + 1];
        assert!(fc.contains("concat=n=2:v=1:a=0") && fc.contains("palettegen") && !fc.contains("x;rm"));
    }
}

#[cfg(test)]
mod live {
    use super::*;
    /// cargo test --lib videoedit::live -- --ignored --nocapture
    #[test]
    #[ignore]
    fn renders_every_format() {
        let ff = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("bin").join("ffmpeg.exe");
        let tmp = std::env::temp_dir();
        let (a, b) = (tmp.join("twb-rec-test.mp4"), tmp.join("twb-clip-b.mov"));
        let parts = vec![Part { file: a.clone(), start: 0.2, len: 2.5 }, Part { file: b.clone(), start: 0.5, len: 3.0 }];
        let pr = [probe(&ff, &a).unwrap(), probe(&ff, &b).unwrap()];
        println!("{pr:?}");
        let tf = tmp.join("twb-text.txt");
        std::fs::write(&tf, "The Windows Book: it's 100% \"quoted\"").unwrap();
        for (fmt, enc) in [("mp4", capture::encoder()), ("mkv", capture::Enc::X264), ("mov", capture::encoder()), ("webm", capture::encoder()), ("gif", capture::Enc::X264)] {
            let dest = tmp.join(format!("twb-edit-test.{fmt}"));
            let p = json!({ "transition": { "kind": "circleopen", "secs": 0.8 }, "speed": 1.5, "rotate": 0, "flipH": true, "look": { "gray": 100, "contrast": 45, "vignette": 45, "grain": 18, "fade": 20, "temp": 30 },
                "text": { "pos": "bottom", "size": "m", "color": "gold", "secs": 2 }, "fadeIn": 0.5, "fadeOut": 0.5, "volume": 150, "size": "720", "format": fmt });
            let bl = build(&parts, &pr, &p, &dest, Some(&tf), enc).unwrap();
            let out = std::process::Command::new(&ff).args(&bl.args).stdout(std::process::Stdio::null()).output().unwrap();
            let err = String::from_utf8_lossy(&out.stderr);
            println!("{fmt}: ok={} {} bytes, {:.2} s planned {}", out.status.success(), std::fs::metadata(&dest).map(|m| m.len()).unwrap_or(0), bl.total, err.lines().filter(|l| l.contains("rror")).take(3).collect::<Vec<_>>().join(" | "));
            assert!(out.status.success());
        }
    }
}
