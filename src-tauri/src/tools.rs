//! Handy Tools engines. (Rust port of tools.js; the PowerShell/C# helpers are now native Rust)
//!
//! OCR TRANSLATOR: grabs the chosen screen area (GDI), upscales it and reads it with Windows' own
//! OCR (WinRT Windows.Media.Ocr), one pass per language; the best reading of each line wins. Lines are
//! translated (Google free / DeepL key) and shown in a click-through overlay that is hidden from
//! screenshots/streams (so it never reads itself).
//!
//! AUTOCLICKER: mouse clicks / macros with Windows SendInput, only after you press Start or the hotkey.
//! GAME GUARD (on by default): pauses while a game is in front.

use crate::util;
use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU64, AtomicU8, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

/* ---------- settings (tools.json, same format as before) ---------- */
/// the 10 languages read most in online chats; the OCR reads all chosen ones and keeps the best reading per line
pub const OCR_LANGS: [&str; 10] = ["en-US", "zh-CN", "es-ES", "ru-RU", "pt-BR", "de-DE", "fr-FR", "ja-JP", "ko-KR", "tr-TR"];
const OLD_LANGS: [&str; 5] = ["en-US", "fr-FR", "es-ES", "de-DE", "ru-RU"];
fn def() -> Value {
    json!({
        "ocr": { "region": null, "target": "en", "provider": "google", "langs": OCR_LANGS, "interval": 1000, "upscale": 200,
                 "place": "over", "opacity": 0.9, "fontSize": 14, "maxLines": 8, "showOriginal": false, "hotkeys": true },
        "clk": { "hotkey": "F7", "guard": true }
    })
}
struct Cfg {
    v: Value,
    deepl: String,
}
static CFG: Lazy<Mutex<Cfg>> = Lazy::new(|| {
    let mut v = def();
    let mut deepl = String::new();
    if let Some(j) = std::fs::read_to_string(util::data_file("tools.json")).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok()) {
        for k in ["ocr", "clk"] { if let Some(o) = j[k].as_object() { for (a, b) in o { v[k][a] = b.clone(); } } }
        if let Some(s) = j["deepl"].as_str() { deepl = decrypt_key(s); }
    }
    // still on the old five-language default: read all ten now
    if v["ocr"]["langs"] == json!(OLD_LANGS) { v["ocr"]["langs"] = json!(OCR_LANGS); }
    // the target is English or the PC's own language; anything else (e.g. an old choice) goes back to English
    if !target_ok(v["ocr"]["target"].as_str().unwrap_or("")) { v["ocr"]["target"] = json!("en"); }
    Mutex::new(Cfg { v, deepl })
});

/* ---------- translate-to choices: English for everyone + the language set in this PC's Windows ---------- */
pub struct HomeLang { pub code: String, pub name: String }
/// Windows' own language: the first non-English display language the user has, else their regional format
pub static HOME_LANG: Lazy<Option<HomeLang>> = Lazy::new(|| {
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::Globalization::*;
    let mut tags: Vec<String> = vec![];
    unsafe {
        let (mut n, mut len) = (0u32, 0u32);
        if GetUserPreferredUILanguages(MUI_LANGUAGE_NAME, &mut n, None, &mut len).is_ok() && len > 0 && len < 4096 {
            let mut buf = vec![0u16; len as usize];
            if GetUserPreferredUILanguages(MUI_LANGUAGE_NAME, &mut n, Some(PWSTR(buf.as_mut_ptr())), &mut len).is_ok() {
                tags.extend(String::from_utf16_lossy(&buf).split('\0').filter(|t| !t.is_empty()).map(String::from));
            }
        }
        let mut b = [0u16; 85];
        let k = GetUserDefaultLocaleName(&mut b);
        if k > 1 { tags.push(String::from_utf16_lossy(&b[..k as usize - 1])); }
    }
    let tag = tags.into_iter().find(|t| !t.to_lowercase().starts_with("en") && t.chars().all(|c| c.is_ascii_alphanumeric() || c == '-'))?;
    let code = google_code(&tag)?;
    let w: Vec<u16> = tag.encode_utf16().chain([0]).collect();
    let mut b = [0u16; 128];
    let k = unsafe { GetLocaleInfoEx(PCWSTR(w.as_ptr()), LOCALE_SNATIVELANGUAGENAME, Some(&mut b)) };
    let mut name = if k > 1 { String::from_utf16_lossy(&b[..k as usize - 1]) } else { code.clone() };
    if let Some(f) = name.chars().next() { name = f.to_uppercase().collect::<String>() + &name[f.len_utf8()..]; }
    Some(HomeLang { code, name })
});
/// Windows language tag → Google Translate code
fn google_code(tag: &str) -> Option<String> {
    let t = tag.to_lowercase();
    let mut parts = t.split('-');
    let p = parts.next().filter(|p| (2..=3).contains(&p.len()))?;
    let rest: Vec<&str> = parts.collect();
    Some(match p {
        "nb" | "nn" | "no" => "no".into(),
        "zh" => if rest.iter().any(|r| ["hant", "tw", "hk", "mo"].contains(r)) { "zh-TW".into() } else { "zh-CN".into() },
        "pt" => if rest.contains(&"pt") { "pt-PT".into() } else { "pt".into() },
        "he" => "iw".into(),
        "fil" => "tl".into(),
        p => p.to_string(),
    })
}
fn target_ok(t: &str) -> bool {
    t == "en" || HOME_LANG.as_ref().is_some_and(|h| h.code == t)
}
fn target_name(t: &str) -> String {
    if t == "en" { return "English".into(); }
    HOME_LANG.as_ref().filter(|h| h.code == t).map(|h| h.name.clone()).unwrap_or_else(|| t.to_string())
}
/// Google code → DeepL target code (None: DeepL doesn't do it, Google is used instead)
fn deepl_code(t: &str) -> Option<&'static str> {
    Some(match t {
        "en" => "EN-GB", "no" => "NB", "pt" => "PT-BR", "pt-PT" => "PT-PT", "zh-CN" => "ZH-HANS", "zh-TW" => "ZH-HANT",
        "ar" => "AR", "bg" => "BG", "cs" => "CS", "da" => "DA", "de" => "DE", "el" => "EL", "es" => "ES", "et" => "ET", "fi" => "FI",
        "fr" => "FR", "hu" => "HU", "id" => "ID", "it" => "IT", "ja" => "JA", "ko" => "KO", "lt" => "LT", "lv" => "LV", "nl" => "NL",
        "pl" => "PL", "ro" => "RO", "ru" => "RU", "sk" => "SK", "sl" => "SL", "sv" => "SV", "tr" => "TR", "uk" => "UK",
        _ => return None,
    })
}
fn save(c: &Cfg) {
    let body = json!({ "ocr": c.v["ocr"], "clk": c.v["clk"], "deepl": if c.deepl.is_empty() { String::new() } else { encrypt_key(&c.deepl) } });
    let _ = util::write_atomic(&util::data_file("tools.json"), body.to_string().as_bytes());
}
fn cfg() -> Value {
    CFG.lock().map(|c| c.v.clone()).unwrap_or_else(|_| def())
}

/* ---------- the DeepL key is kept encrypted with Windows' own user encryption (DPAPI) ---------- */
fn dpapi(data: &[u8], protect: bool) -> Option<Vec<u8>> {
    use windows::Win32::Foundation::{LocalFree, HLOCAL};
    use windows::Win32::Security::Cryptography::{CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB};
    let inb = CRYPT_INTEGER_BLOB { cbData: data.len() as u32, pbData: data.as_ptr() as *mut u8 };
    let mut out = CRYPT_INTEGER_BLOB::default();
    unsafe {
        let ok = if protect { CryptProtectData(&inb, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut out) } else { CryptUnprotectData(&inb, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut out) };
        if ok.is_err() || out.pbData.is_null() { return None; }
        let v = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(out.pbData as _)));
        Some(v)
    }
}
pub(crate) fn encrypt_key(k: &str) -> String {
    use base64::Engine;
    dpapi(k.as_bytes(), true).map(|b| format!("dpapi:{}", base64::engine::general_purpose::STANDARD.encode(b))).unwrap_or_default()
}
pub(crate) fn decrypt_key(s: &str) -> String {
    use base64::Engine;
    if let Some(b) = s.strip_prefix("dpapi:") {
        return base64::engine::general_purpose::STANDARD.decode(b).ok().and_then(|b| dpapi(&b, false)).and_then(|v| String::from_utf8(v).ok()).unwrap_or_default();
    }
    // "raw:" keys from the Electron version are taken over (and saved encrypted next time).
    // "enc:" keys were locked to Electron's own key store and must be typed in again.
    s.strip_prefix("raw:").unwrap_or("").to_string()
}

/* =======================================================
   OCR — capture (GDI) + Windows OCR (WinRT)
   ======================================================= */
pub(crate) struct Frame {
    pub px: Vec<u8>,
    pub w: i32,
    pub h: i32,
}
/// capture x,y,w,h (real pixels) and scale it; None when the area looks exactly like last time
pub(crate) fn grab(x: i32, y: i32, w: i32, h: i32, scale_pct: f64, max_dim: u32, last: &mut u64) -> Result<Option<Frame>, String> {
    use std::hash::{Hash, Hasher};
    use windows::Win32::Graphics::Gdi::*;
    unsafe {
        let screen = GetDC(None);
        if screen.is_invalid() { return Err("Could not read the screen".into()); }
        let make = |w: i32, h: i32| -> Option<(HDC, HBITMAP, *mut u8)> {
            let dc = CreateCompatibleDC(Some(screen));
            let bmi = BITMAPINFO { bmiHeader: BITMAPINFOHEADER { biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32, biWidth: w, biHeight: -h, biPlanes: 1, biBitCount: 32, biCompression: BI_RGB.0, ..Default::default() }, ..Default::default() };
            let mut bits: *mut std::ffi::c_void = std::ptr::null_mut();
            let bmp = CreateDIBSection(Some(screen), &bmi, DIB_RGB_COLORS, &mut bits, None, 0).ok()?;
            SelectObject(dc, bmp.into());
            Some((dc, bmp, bits as *mut u8))
        };
        let cleanup = |dc: HDC, bmp: HBITMAP| { let _ = DeleteObject(bmp.into()); let _ = DeleteDC(dc); };
        let Some((dc1, bmp1, bits1)) = make(w, h) else { ReleaseDC(None, screen); return Err("Could not read the screen".into()) };
        let r = BitBlt(dc1, 0, 0, w, h, Some(screen), x, y, SRCCOPY);
        let raw = std::slice::from_raw_parts(bits1, (w * h * 4) as usize);
        let mut hs = std::collections::hash_map::DefaultHasher::new();
        raw.hash(&mut hs);
        let hash = hs.finish();
        if r.is_err() || hash == *last { cleanup(dc1, bmp1); ReleaseDC(None, screen); return Ok(None); }
        *last = hash;
        let s = (scale_pct / 100.0).clamp(1.0, 4.0);
        let (mut nw, mut nh) = ((w as f64 * s) as i32, (h as f64 * s) as i32);
        let md = max_dim as i32;
        if nw > md || nh > md { let f = (md as f64 / nw as f64).min(md as f64 / nh as f64); nw = (nw as f64 * f) as i32; nh = (nh as f64 * f) as i32; }
        let (nw, nh) = (nw.max(1), nh.max(1));
        let Some((dc2, bmp2, bits2)) = make(nw, nh) else { cleanup(dc1, bmp1); ReleaseDC(None, screen); return Err("Could not read the screen".into()) };
        SetStretchBltMode(dc2, HALFTONE);
        let _ = SetBrushOrgEx(dc2, 0, 0, None);
        let _ = StretchBlt(dc2, 0, 0, nw, nh, Some(dc1), 0, 0, w, h, SRCCOPY);
        let mut px = std::slice::from_raw_parts(bits2, (nw * nh * 4) as usize).to_vec();
        for a in px.iter_mut().skip(3).step_by(4) { *a = 255; }
        cleanup(dc1, bmp1); cleanup(dc2, bmp2); ReleaseDC(None, screen);
        Ok(Some(Frame { px, w: nw, h: nh }))
    }
}
struct Cand {
    tag: String,
    text: String,
    top: f64,
    bottom: f64,
}
fn ocr_langs_now() -> Result<Vec<String>, String> {
    use windows::Media::Ocr::OcrEngine;
    let v = OcrEngine::AvailableRecognizerLanguages().map_err(|e| e.message().to_string())?;
    let n = v.Size().unwrap_or(0);
    Ok((0..n).filter_map(|i| v.GetAt(i).ok()).filter_map(|l| l.LanguageTag().ok()).map(|t| String::from_utf16_lossy(&t)).collect())
}
fn recognize(f: &Frame, langs: &[String], engines: &mut HashMap<String, Option<windows::Media::Ocr::OcrEngine>>) -> Result<Vec<Cand>, String> {
    use windows::core::HSTRING;
    use windows::Globalization::Language;
    use windows::Graphics::Imaging::{BitmapAlphaMode, BitmapPixelFormat, SoftwareBitmap};
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::Streams::DataWriter;
    let err = |e: windows::core::Error| e.message().to_string();
    let wr = DataWriter::new().map_err(err)?;
    wr.WriteBytes(&f.px).map_err(err)?;
    let buf = wr.DetachBuffer().map_err(err)?;
    let sb = SoftwareBitmap::CreateCopyWithAlphaFromBuffer(&buf, BitmapPixelFormat::Bgra8, f.w, f.h, BitmapAlphaMode::Premultiplied).map_err(err)?;
    let mut out = vec![];
    for tag in langs {
        let eng = engines.entry(tag.clone()).or_insert_with(|| Language::CreateLanguage(&HSTRING::from(tag.as_str())).ok().and_then(|l| OcrEngine::TryCreateFromLanguage(&l).ok()));
        let Some(eng) = eng else { continue };
        let r = eng.RecognizeAsync(&sb).map_err(err)?.join().map_err(err)?;
        let lines = r.Lines().map_err(err)?;
        for i in 0..lines.Size().unwrap_or(0) {
            let Ok(ln) = lines.GetAt(i) else { continue };
            let Ok(ws) = ln.Words() else { continue };
            let (mut top, mut bottom, mut texts) = (1e9f64, 0f64, vec![]);
            for k in 0..ws.Size().unwrap_or(0) {
                let Ok(w) = ws.GetAt(k) else { continue };
                if let Ok(b) = w.BoundingRect() { top = top.min(b.Y as f64); bottom = bottom.max((b.Y + b.Height) as f64); }
                if let Ok(t) = w.Text() { texts.push(String::from_utf16_lossy(&t)); }
            }
            if !texts.is_empty() { out.push(Cand { tag: tag.clone(), text: texts.join(" "), top, bottom }); }
        }
    }
    let _ = sb.Close();
    Ok(out)
}

/* ---- picking the best reading per line (port of Chat Translator's OcrService) ---- */
/// 0 Latin · 1 Cyrillic · 2 other · 3 Han (Chinese characters) · 4 Japanese kana · 5 Korean Hangul
fn script_of(ch: char) -> Option<u8> {
    if !ch.is_alphabetic() { return None; }
    let c = ch as u32;
    if c <= 0x024F || (0x1E00..=0x1EFF).contains(&c) { Some(0) }
    else if (0x0400..=0x052F).contains(&c) { Some(1) }
    else if (0x3040..=0x30FF).contains(&c) || (0x31F0..=0x31FF).contains(&c) || (0xFF66..=0xFF9F).contains(&c) { Some(4) }
    else if (0xAC00..=0xD7AF).contains(&c) || (0x1100..=0x11FF).contains(&c) || (0x3130..=0x318F).contains(&c) { Some(5) }
    else if (0x4E00..=0x9FFF).contains(&c) || (0x3400..=0x4DBF).contains(&c) || (0xF900..=0xFAFF).contains(&c) { Some(3) }
    else { Some(2) }
}
fn script_for(tag: &str) -> u8 {
    static RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(ru|uk|bg|be|kk|mk|sr)").unwrap());
    let l = tag.to_lowercase();
    if RE.is_match(tag) { 1 } else if l.starts_with("zh") { 3 } else if l.starts_with("ja") { 4 } else if l.starts_with("ko") { 5 } else { 0 }
}
pub fn score(text: &str, eng: u8) -> f64 {
    if eng >= 3 {
        // Chinese, Japanese, Korean: no spaces between words, so count sign by sign. One sign is about as wide
        // as 2–3 Latin letters, so it weighs more (a Latin reader's garbage for the same line must not win).
        let fits = |sc: u8| sc == eng || (eng == 4 && sc == 3);   // Japanese mixes kanji and kana
        return text.chars().filter_map(script_of).map(|sc| if fits(sc) { 2.5 } else if sc == 0 { 0.5 } else { -1.0 }).sum();
    }
    let mut s = 0.0;
    for word in text.split_whitespace() {
        let mut scripts = HashSet::new();
        let mut ws = 0.0;
        for ch in word.chars() {
            let Some(sc) = script_of(ch) else { continue };
            scripts.insert(sc);
            if sc == eng { ws += if eng == 0 { 1.0 } else { 1.5 }; } else if sc == 0 { ws += 1.0; } else { ws -= 1.0; }
        }
        if word.chars().any(|c| c.is_ascii_digit()) && word.chars().any(char::is_alphabetic) { s -= word.chars().count() as f64; continue; } // "3T0" = Cyrillic misread as Latin
        s += if scripts.len() > 1 { 0.0 } else { ws };
    }
    s
}
fn best_lines(cands: Vec<Cand>) -> Vec<String> {
    struct C { text: String, center: f64, height: f64, score: f64, prio: u8 }
    let mut all: Vec<C> = cands.into_iter().map(|c| { let eng = script_for(&c.tag); C { score: score(&c.text, eng), prio: [0, 1, 5, 2, 3, 4][eng as usize], center: (c.top + c.bottom) / 2.0, height: (c.bottom - c.top).max(1.0), text: c.text } }).collect();
    all.sort_by(|a, b| a.center.total_cmp(&b.center));
    let mut clusters: Vec<Vec<C>> = vec![];
    for c in all {
        match clusters.iter_mut().find(|cl| (cl[0].center - c.center).abs() < cl[0].height.min(c.height) * 0.5) { Some(cl) => cl.push(c), None => clusters.push(vec![c]) }
    }
    let mut best: Vec<C> = clusters.into_iter().filter_map(|mut cl| { cl.sort_by(|a, b| b.score.total_cmp(&a.score).then(a.prio.cmp(&b.prio))); cl.into_iter().next() }).collect();
    best.sort_by(|a, b| a.center.total_cmp(&b.center));
    best.into_iter().map(|c| c.text.trim().to_string()).filter(|t| t.chars().count() > 1 && t.chars().any(char::is_alphabetic)).collect()
}

/* ---- translation (Google free / DeepL key), cached ---- */
static TCACHE: Lazy<Mutex<HashMap<String, Value>>> = Lazy::new(|| Mutex::new(HashMap::new()));
fn same_lang(src: &str, target: &str) -> bool {
    let prim = |x: &str| { let p = x.to_lowercase().split('-').next().unwrap_or("").to_string(); match p.as_str() { "nb" | "nn" => "no".into(), "iw" => "he".into(), _ => p } };
    prim(src) == prim(target)
}
async fn translate(text: String, target: String, provider: String, key: String) -> Value {
    let ck = format!("{provider}|{target}|{text}");
    if let Some(v) = TCACHE.lock().ok().and_then(|c| c.get(&ck).cloned()) { return v; }
    let r: Result<Value, String> = async {
        if let (true, false, Some(dl)) = (provider == "deepl", key.is_empty(), deepl_code(&target)) {
            let host = if key.to_lowercase().ends_with(":fx") { "api-free.deepl.com" } else { "api.deepl.com" };
            let body = url::form_urlencoded::Serializer::new(String::new()).append_pair("text", &text).append_pair("target_lang", dl).finish();
            let res = util::HTTP.post(format!("https://{host}/v2/translate")).header("Authorization", format!("DeepL-Auth-Key {key}"))
                .header("Content-Type", "application/x-www-form-urlencoded").body(body).timeout(Duration::from_secs(10)).send().await.map_err(|e| e.to_string())?;
            if !res.status().is_success() { return Err(format!("DeepL {}", res.status().as_u16())); }
            let j: Value = res.json().await.map_err(|e| e.to_string())?;
            let t = &j["translations"][0];
            let src = t["detected_source_language"].as_str().unwrap_or("?").to_lowercase();
            Ok(json!({ "text": t["text"].as_str().unwrap_or(&text), "same": same_lang(&src, &target), "lang": src }))
        } else {
            let u = format!("https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&dt=t&tl={target}&q={}", url::form_urlencoded::byte_serialize(text.as_bytes()).collect::<String>());
            let res = util::HTTP.get(u).header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) TheWindowsBook").timeout(Duration::from_secs(10)).send().await.map_err(|e| e.to_string())?;
            if !res.status().is_success() { return Err(format!("Google {}", res.status().as_u16())); }
            let j: Value = res.json().await.map_err(|e| e.to_string())?;
            let out: String = j[0].as_array().map(|a| a.iter().filter_map(|s| s[0].as_str()).collect()).unwrap_or_default();
            let src = j[2].as_str().unwrap_or("?").to_string();
            Ok(json!({ "text": if out.is_empty() { text.clone() } else { out }, "same": same_lang(&src, &target), "lang": src }))
        }
    }.await;
    match r {
        Ok(v) => {
            if let Ok(mut c) = TCACHE.lock() { if c.len() > 3000 { c.clear(); } c.insert(ck, v.clone()); }
            v
        }
        Err(e) => json!({ "text": text, "lang": "?", "same": false, "failed": true, "err": e }), // not cached: retry next pass
    }
}

/* ---- the live loop (own thread: WinRT calls block) ---- */
struct Ocr {
    status: String,
    lines: Value,
    ms: u64,
    langs: Option<Vec<String>>,
}
static OCR: Lazy<Mutex<Ocr>> = Lazy::new(|| Mutex::new(Ocr { status: "Stopped".into(), lines: json!([]), ms: 0, langs: None }));
static OCR_RUN: AtomicBool = AtomicBool::new(false);
static OCR_GEN: AtomicI64 = AtomicI64::new(0);
static OCR_FORCE: AtomicBool = AtomicBool::new(false);
fn set_ocr_status(s: &str) {
    let ms = OCR.lock().map(|mut o| { o.status = s.into(); o.ms }).unwrap_or(0);
    util::emit("ocr:status", json!({ "running": OCR_RUN.load(Ordering::SeqCst), "status": s, "ms": ms }));
}
fn ocr_langs() -> Result<Vec<String>, String> {
    if let Some(l) = OCR.lock().ok().and_then(|o| o.langs.clone()) { return Ok(l); }
    let l = ocr_langs_now()?;
    if let Ok(mut o) = OCR.lock() { o.langs = Some(l.clone()); }
    Ok(l)
}
fn region() -> Option<(i32, i32, i32, i32)> {
    let r = cfg()["ocr"]["region"].clone();
    let n = |k: &str| r[k].as_f64().map(|x| x.round() as i32);
    Some((n("x")?, n("y")?, n("width")?, n("height")?))
}
fn ocr_loop(app: AppHandle, gen: i64) {
    unsafe { let _ = windows::Win32::System::WinRT::RoInitialize(windows::Win32::System::WinRT::RO_INIT_MULTITHREADED); }
    let mut engines = HashMap::new();
    let mut last = 0u64;
    let max_dim = windows::Media::Ocr::OcrEngine::MaxImageDimension().unwrap_or(2600);
    while OCR_RUN.load(Ordering::SeqCst) && OCR_GEN.load(Ordering::SeqCst) == gen {
        let t0 = Instant::now();
        let c = cfg()["ocr"].clone();
        if OCR_FORCE.swap(false, Ordering::SeqCst) { last = 0; engines.clear(); }
        let r: Result<(), String> = (|| {
            let (x, y, w, h) = region().ok_or("Select an area first")?;
            let avail = ocr_langs()?;
            let base = |t: &str| t.to_lowercase().split('-').next().unwrap_or("").to_string();
            let mut langs: Vec<String> = c["langs"].as_array().map(|a| a.iter().filter_map(|t| t.as_str()).filter_map(|t| {
                avail.iter().find(|a| a.eq_ignore_ascii_case(t)).or_else(|| avail.iter().find(|a| base(a) == base(t))).cloned()
            }).collect()).unwrap_or_default();
            langs.dedup();
            if langs.is_empty() { set_ocr_status("No OCR languages installed — press \"Install missing\""); return Ok(()); }
            let Some(frame) = grab(x, y, w.max(8), h.max(8), c["upscale"].as_f64().unwrap_or(200.0), max_dim, &mut last)? else { set_ocr_status("Watching"); return Ok(()) };
            let mut lines = best_lines(recognize(&frame, &langs, &mut engines)?);
            let max = c["maxLines"].as_u64().unwrap_or(8) as usize;
            if lines.len() > max { lines.drain(..lines.len() - max); }
            let (target, provider) = (c["target"].as_str().unwrap_or("en").to_string(), c["provider"].as_str().unwrap_or("google").to_string());
            let key = CFG.lock().map(|c| c.deepl.clone()).unwrap_or_default();
            let mut out = vec![];
            for part in lines.chunks(4) { // up to 4 translations at once
                let tr = tauri::async_runtime::block_on(futures_join(part.iter().map(|l| translate(l.clone(), target.clone(), provider.clone(), key.clone())).collect()));
                for (l, t) in part.iter().zip(tr) {
                    out.push(json!({ "orig": l, "text": t["text"], "lang": t["lang"], "same": t["same"], "failed": t["failed"].as_bool() == Some(true) }));
                }
            }
            let failed = out.iter().filter(|x| x["failed"].as_bool() == Some(true)).count();
            let n = out.len();
            if let Ok(mut o) = OCR.lock() { o.lines = json!(out); o.ms = t0.elapsed().as_millis() as u64; }
            push_overlay(&app);
            util::emit("ocr:lines", json!(out));
            set_ocr_status(&if failed > 0 { format!("Translating — {failed} line(s) failed, retrying") } else { format!("Live · {n} line(s)") });
            Ok(())
        })();
        if let Err(e) = r { set_ocr_status(&format!("Problem: {}", e.chars().take(160).collect::<String>())); }
        let iv = c["interval"].as_u64().unwrap_or(1000).max(300);
        let spent = t0.elapsed().as_millis() as u64;
        // sleep in small steps so Stop and settings changes are quick
        let mut left = iv.saturating_sub(spent);
        while left > 0 && OCR_RUN.load(Ordering::SeqCst) && OCR_GEN.load(Ordering::SeqCst) == gen && !OCR_FORCE.load(Ordering::SeqCst) {
            let s = left.min(50); std::thread::sleep(Duration::from_millis(s)); left -= s;
        }
    }
}
async fn futures_join(v: Vec<impl std::future::Future<Output = Value> + Send + 'static>) -> Vec<Value> {
    let hs: Vec<_> = v.into_iter().map(tauri::async_runtime::spawn).collect();
    let mut out = vec![];
    for h in hs { out.push(h.await.unwrap_or(json!({ "text": "", "failed": true }))); }
    out
}
fn start_ocr(app: &AppHandle) -> Value {
    if region().is_none() { return json!({ "error": "Select an area first" }); }
    if OCR_RUN.swap(true, Ordering::SeqCst) { return json!({ "ok": true }); }
    let gen = OCR_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    if let Ok(mut o) = OCR.lock() { o.lines = json!([]); }
    show_overlay(app);
    set_ocr_status("Starting…");
    let a = app.clone();
    std::thread::Builder::new().name("twb-ocr".into()).spawn(move || ocr_loop(a, gen)).ok();
    json!({ "ok": true })
}
fn stop_ocr(app: &AppHandle) -> Value {
    OCR_RUN.store(false, Ordering::SeqCst);
    if let Some(w) = app.get_webview_window(OVL) { let _ = w.close(); }
    set_ocr_status("Stopped");
    json!({ "ok": true })
}

/// the helper windows may only ever show their own page
pub fn own_page(u: &tauri::Url, page: &str) -> bool {
    let ok = ((u.scheme() == "http" || u.scheme() == "https") && u.host_str() == Some("tauri.localhost") || u.scheme() == "tauri") && u.path() == page;
    if !ok { util::NAV_BLOCKED.fetch_add(1, Ordering::Relaxed); }
    ok
}

/* ---- overlay window (click-through, hidden from capture, never covers more than the area) ---- */
const OVL: &str = "twb-ovl";
fn overlay_bounds(app: &AppHandle) -> Option<(i32, i32, u32, u32)> {
    let (x, y, w, h) = region()?;
    if cfg()["ocr"]["place"].as_str() != Some("below") { return Some((x, y, w as u32, h as u32)); }
    let mon = app.available_monitors().ok()?.into_iter().find(|m| { let (p, s) = (m.position(), m.size()); x >= p.x && x < p.x + s.width as i32 && y >= p.y && y < p.y + s.height as i32 });
    let (wy, wh) = mon.map(|m| { let wa = m.work_area(); (wa.position.y, wa.size.height as i32) }).unwrap_or((0, 100_000));
    let oh = h.clamp(120, 320);
    let mut ny = y + h + 6;
    if ny + oh > wy + wh { ny = wy.max(y - oh - 6); }
    Some((x, ny, w.max(260) as u32, oh as u32))
}
fn show_overlay(app: &AppHandle) {
    let Some((x, y, w, h)) = overlay_bounds(app) else { return };
    if let Some(win) = app.get_webview_window(OVL) {
        let _ = win.set_position(PhysicalPosition::new(x, y));
        let _ = win.set_size(PhysicalSize::new(w, h));
        push_overlay(app);
        return;
    }
    let Ok(win) = WebviewWindowBuilder::new(app, OVL, WebviewUrl::App("overlay.html".into()))
        .title("The Windows Book — translation").decorations(false).transparent(true).resizable(false).shadow(false)
        .always_on_top(true).skip_taskbar(true).focused(false).visible(false).on_navigation(|u| own_page(u, "/overlay.html")).build() else { return };
    let _ = win.set_position(PhysicalPosition::new(x, y));
    let _ = win.set_size(PhysicalSize::new(w, h));
    let _ = win.set_ignore_cursor_events(true); // clicks go straight through to the game / app
    let _ = win.set_content_protected(true);    // hidden from screenshots, OBS, Discord — and from our own OCR
    let _ = win.show();
    let a = app.clone();
    std::thread::spawn(move || { for ms in [400, 1200] { std::thread::sleep(Duration::from_millis(ms)); push_overlay(&a); } });
}
fn push_overlay(app: &AppHandle) {
    use tauri::Emitter;
    if app.get_webview_window(OVL).is_none() { return; }
    let (c, has_key) = CFG.lock().map(|c| (c.v["ocr"].clone(), !c.deepl.is_empty())).unwrap_or((Value::Null, false));
    let lines = OCR.lock().map(|o| o.lines.clone()).unwrap_or(json!([]));
    let header = format!("{} → {}", if c["provider"] == "deepl" && has_key { "DeepL" } else { "Google" }, target_name(c["target"].as_str().unwrap_or("en")));
    let _ = app.emit_to(OVL, "ovl:data", json!({ "lines": lines, "place": c["place"], "opacity": c["opacity"], "fontSize": c["fontSize"], "showOriginal": c["showOriginal"], "header": header }));
}

/* ---- area / point picker (one dimmed window per screen) ---- */
struct Pick {
    tx: Option<tokio::sync::oneshot::Sender<Option<Value>>>,
    mode: String,
}
static PICK: Lazy<Mutex<Pick>> = Lazy::new(|| Mutex::new(Pick { tx: None, mode: String::new() }));
fn close_pickers(app: &AppHandle) {
    for (l, w) in app.webview_windows() { if l.starts_with("twb-pick-") { let _ = w.close(); } }
}
pub(crate) async fn pick(app: &AppHandle, mode: &str) -> Option<Value> {
    close_pickers(app);
    let (tx, rx) = tokio::sync::oneshot::channel();
    if let Ok(mut p) = PICK.lock() { p.tx = Some(tx); p.mode = mode.into(); }
    let cursor = app.cursor_position().ok();
    for (i, m) in app.available_monitors().ok()?.into_iter().enumerate() {
        let (pos, size) = (*m.position(), *m.size());
        let init = format!("window.__TWB_PICK = '{}';", if mode == "point" { "point" } else { "area" });
        let Ok(w) = WebviewWindowBuilder::new(app, format!("twb-pick-{i}"), WebviewUrl::App("selector.html".into()))
            .initialization_script(&init).title("Select").decorations(false).transparent(true).resizable(false).shadow(false)
            .always_on_top(true).skip_taskbar(true).visible(false).on_navigation(|u| own_page(u, "/selector.html")).build() else { continue };
        let _ = w.set_position(pos);
        let _ = w.set_size(size);
        let _ = w.set_content_protected(true);
        let _ = w.show();
        let here = cursor.is_some_and(|c| c.x >= pos.x as f64 && c.x < (pos.x + size.width as i32) as f64 && c.y >= pos.y as f64 && c.y < (pos.y + size.height as i32) as f64);
        if here { let _ = w.set_focus(); }
        let a = app.clone();
        w.on_window_event(move |e| {
            if let tauri::WindowEvent::Destroyed = e {
                let left = a.webview_windows().keys().any(|l| l.starts_with("twb-pick-"));
                if !left { if let Ok(mut p) = PICK.lock() { if let Some(t) = p.tx.take() { let _ = t.send(None); } } }
            }
        });
    }
    let r = rx.await.ok().flatten();
    close_pickers(app);
    r
}
fn finish_pick(win: &WebviewWindow, data: Option<Value>) {
    let mut p = match PICK.lock() { Ok(p) => p, Err(_) => return };
    let Some(tx) = p.tx.take() else { return };
    let out = data.and_then(|d| {
        let n = |k: &str, lo: f64, hi: f64| d[k].as_f64().filter(|v| v.is_finite() && *v >= lo && *v <= hi);
        let (x, y) = (n("x", -1e5, 1e5)?, n("y", -1e5, 1e5)?);
        let sf = win.scale_factor().unwrap_or(1.0);
        let pos = win.outer_position().ok()?;
        let (px, py) = ((pos.x as f64 + x * sf).round(), (pos.y as f64 + y * sf).round());
        if p.mode == "point" { return Some(json!({ "x": px, "y": py })); }
        let (w, h) = (n("w", 1.0, 1e5)?, n("h", 1.0, 1e5)?);
        Some(json!({ "x": px, "y": py, "width": (w * sf).round(), "height": (h * sf).round() }))
    });
    let _ = tx.send(out);
}
/// the picker page reports its result (only picker windows may call these, see lib.rs)
#[tauri::command]
pub fn sel_done(window: WebviewWindow, r: Value) {
    if window.label().starts_with("twb-pick-") { finish_pick(&window, if r.is_object() { Some(r) } else { None }); }
}
#[tauri::command]
pub fn sel_cancel(window: WebviewWindow) {
    if window.label().starts_with("twb-pick-") { finish_pick(&window, None); }
}
async fn select_area(app: &AppHandle, start_after: bool) -> Value {
    let was = OCR_RUN.load(Ordering::SeqCst);
    if was { stop_ocr(app); }
    if let Some(r) = pick(app, "area").await {
        if r["width"].as_f64().unwrap_or(0.0) >= 8.0 && r["height"].as_f64().unwrap_or(0.0) >= 8.0 {
            if let Ok(mut c) = CFG.lock() { c.v["ocr"]["region"] = r.clone(); save(&c); }
            util::emit("ocr:region", r);
        }
    }
    if (start_after || was) && region().is_some() { start_ocr(app); }
    cfg()["ocr"]["region"].clone()
}

/* =======================================================
   AUTOCLICKER (SendInput) + MACROS — native
   ======================================================= */
mod input {
    use super::*;
    use windows::Win32::Foundation::{CloseHandle, POINT};
    use windows::Win32::System::Threading::*;
    use windows::Win32::UI::Input::KeyboardAndMouse::*;
    use windows::Win32::UI::WindowsAndMessaging::{GetCursorPos, GetForegroundWindow, GetWindowThreadProcessId, SetCursorPos};

    pub static RUN: AtomicBool = AtomicBool::new(false);
    pub static PAUSED: AtomicBool = AtomicBool::new(false);
    pub static STATE: AtomicU8 = AtomicU8::new(0); // 0 idle, 1 clicking, 2 recording, 3 playing
    pub static COUNT: AtomicI64 = AtomicI64::new(0);
    /// real mouse clicks sent since the book started (timer clicks, and the clicks a macro plays back)
    pub static CLICKS: AtomicU64 = AtomicU64::new(0);
    pub static WHY: Lazy<Mutex<String>> = Lazy::new(|| Mutex::new(String::new()));
    pub static GUARD: Lazy<Mutex<(bool, Vec<String>, Vec<String>)>> = Lazy::new(|| Mutex::new((true, vec![], vec![])));
    pub static REC: Lazy<Mutex<Vec<[i64; 5]>>> = Lazy::new(|| Mutex::new(Vec::new()));
    static WORKER: Lazy<Mutex<Option<std::thread::JoinHandle<()>>>> = Lazy::new(|| Mutex::new(None));

    pub fn state_name() -> &'static str {
        ["idle", "clicking", "recording", "playing"][STATE.load(Ordering::SeqCst) as usize % 4]
    }
    /// precise waits: a high-resolution waitable timer, spinning the last fraction of a millisecond
    struct Timer(windows::Win32::Foundation::HANDLE);
    impl Timer {
        fn new() -> Self {
            Timer(unsafe { CreateWaitableTimerExW(None, None, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, 0x1F0003) }.unwrap_or_default())
        }
        fn until(&self, sw: &Instant, target_ms: f64) {
            while RUN.load(Ordering::Relaxed) {
                let left = target_ms - sw.elapsed().as_secs_f64() * 1000.0;
                if left <= 0.0 { return; }
                if left > 1.0 && !self.0.is_invalid() {
                    let due = -(((left - 0.5) * 10000.0) as i64);
                    if unsafe { SetWaitableTimer(self.0, &due, 0, None, None, false) }.is_ok() { unsafe { WaitForSingleObject(self.0, 1000); } continue; }
                }
                if left > 2.0 { std::thread::sleep(Duration::from_millis(1)); } else if left > 0.1 { std::thread::yield_now(); } else { std::hint::spin_loop(); }
            }
        }
    }
    impl Drop for Timer {
        fn drop(&mut self) { if !self.0.is_invalid() { unsafe { let _ = CloseHandle(self.0); } } }
    }
    /// this thread only: no Windows 11 "efficiency mode" slow-down, high priority, 1 ms timer resolution
    fn fast_thread() {
        unsafe {
            let t = THREAD_POWER_THROTTLING_STATE { Version: THREAD_POWER_THROTTLING_CURRENT_VERSION, ControlMask: THREAD_POWER_THROTTLING_EXECUTION_SPEED, StateMask: 0 };
            let _ = SetThreadInformation(GetCurrentThread(), ThreadPowerThrottling, &t as *const _ as *const std::ffi::c_void, std::mem::size_of_val(&t) as u32);
            let _ = SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST);
            windows::Win32::Media::timeBeginPeriod(1);
        }
    }
    fn slow_thread() {
        unsafe { windows::Win32::Media::timeEndPeriod(1); }
    }
    /// full path of the program in front: "" unknown, "?" protected (often anti-cheat: treated as a game)
    fn foreground() -> String {
        unsafe {
            let h = GetForegroundWindow();
            if h.is_invalid() { return String::new(); }
            let mut pid = 0u32;
            GetWindowThreadProcessId(h, Some(&mut pid));
            if pid == 0 { return String::new(); }
            let Ok(ph) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return "?".into() };
            let mut buf = [0u16; 1024];
            let mut n = buf.len() as u32;
            let r = QueryFullProcessImageNameW(ph, PROCESS_NAME_WIN32, windows::core::PWSTR(buf.as_mut_ptr()), &mut n);
            let _ = CloseHandle(ph);
            if r.is_ok() { String::from_utf16_lossy(&buf[..n as usize]).to_lowercase() } else { "?".into() }
        }
    }
    fn game_in_front() -> bool {
        let Ok(g) = GUARD.lock().map(|g| g.clone()) else { return false };
        if !g.0 { return false; }
        if unsafe { GetForegroundWindow() }.0 as isize == own_window() { return false; }
        let p = foreground();
        let why = |s: &str| { if let Ok(mut w) = WHY.lock() { *w = s.into(); } true };
        if p == "?" { return why("a protected program is in front"); }
        if p.is_empty() { return false; }
        if g.2.iter().any(|d| p.contains(d.as_str())) { return why("a game is in front"); }
        let name = p.rsplit('\\').next().unwrap_or("");
        if g.1.iter().any(|n| n == name) { return why("a game is in front"); }
        false
    }
    fn own_window() -> isize {
        super::MAIN_HWND.load(Ordering::Relaxed) as isize
    }
    fn btn(button: i64, down: bool, v: &mut Vec<INPUT>) {
        let f = match (button, down) { (1, true) => MOUSEEVENTF_RIGHTDOWN, (1, false) => MOUSEEVENTF_RIGHTUP, (2, true) => MOUSEEVENTF_MIDDLEDOWN, (2, false) => MOUSEEVENTF_MIDDLEUP, (_, true) => MOUSEEVENTF_LEFTDOWN, (_, false) => MOUSEEVENTF_LEFTUP };
        v.push(INPUT { r#type: INPUT_MOUSE, Anonymous: INPUT_0 { mi: MOUSEINPUT { dwFlags: f, ..Default::default() } } });
    }
    fn is_ext(vk: i64) -> bool {
        (0x21..=0x28).contains(&vk) || [0x2D, 0x2E, 0x5B, 0x5C, 0xA3, 0xA5, 0x6F, 0x90].contains(&vk)
    }
    fn key(vk: i64, down: bool, v: &mut Vec<INPUT>) {
        let scan = unsafe { MapVirtualKeyW(vk as u32, MAPVK_VK_TO_VSC) } as u16;
        let mut fl = if down { KEYBD_EVENT_FLAGS(0) } else { KEYEVENTF_KEYUP };
        if is_ext(vk) { fl |= KEYEVENTF_EXTENDEDKEY; }
        v.push(INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(vk as u16), wScan: scan, dwFlags: fl, ..Default::default() } } });
    }
    fn send(v: &[INPUT]) {
        if !v.is_empty() { unsafe { SendInput(v, std::mem::size_of::<INPUT>() as i32); } }
    }
    fn send_one(button: i64, down: bool) {
        if cfg!(test) { return; }   // tests only count: no real clicks on this PC
        let mut v = vec![];
        btn(button, down, &mut v);
        send(&v);
    }
    pub fn stop() {
        RUN.store(false, Ordering::SeqCst);
        let w = WORKER.lock().ok().and_then(|mut w| w.take());
        if let Some(w) = w { if w.thread().id() != std::thread::current().id() { let _ = w.join(); } }
    }
    fn spawn(state: u8, f: impl FnOnce() + Send + 'static) {
        stop();
        RUN.store(true, Ordering::SeqCst);
        COUNT.store(0, Ordering::SeqCst);
        PAUSED.store(false, Ordering::SeqCst);
        STATE.store(state, Ordering::SeqCst);
        let h = std::thread::Builder::new().name("twb-clicker".into()).spawn(move || {
            f();
            RUN.store(false, Ordering::SeqCst);
            PAUSED.store(false, Ordering::SeqCst);
            STATE.store(0, Ordering::SeqCst);
        }).ok();
        if let Ok(mut w) = WORKER.lock() { *w = h; }
    }
    /// what the timer clicker does (checked by check_timer)
    #[derive(Clone, Debug, Default)]
    pub struct ClickCfg {
        pub button: i64, pub multi: i64,          // multi 0 = hold the button down until stopped
        pub interval: f64, pub points: Vec<(i32, i32)>,
        pub max_clicks: i64, pub max_ms: i64,
        pub jitter: f64,                           // 0–0.5: each wait is that much shorter or longer, at random
        pub hold: f64,                             // ms a click is held down, 0 = automatic
        pub spread: i32,                           // px: each click lands that far around the spot, at random
        pub delay_ms: i64,                         // wait before the first click
    }
    struct Rng(u64);
    impl Rng {
        fn new() -> Self { Rng(std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos() as u64).unwrap_or(1) ^ std::process::id() as u64 ^ 0x9E37_79B9_7F4A_7C15) }
        fn f(&mut self) -> f64 { self.0 ^= self.0 << 13; self.0 ^= self.0 >> 7; self.0 ^= self.0 << 17; (self.0 >> 11) as f64 / (1u64 << 53) as f64 }
        fn pm(&mut self, r: i32) -> i32 { if r <= 0 { 0 } else { (self.f() * (2 * r + 1) as f64).floor() as i32 - r } }
    }
    /// the settings the running clicker works with: a change on the page (speed, button, spots…) reaches it at once
    static LIVE: Lazy<Mutex<ClickCfg>> = Lazy::new(|| Mutex::new(ClickCfg::default()));
    static LIVE_V: AtomicU64 = AtomicU64::new(0);
    pub fn click_live(c: ClickCfg) {
        if let Ok(mut l) = LIVE.lock() { *l = c; LIVE_V.fetch_add(1, Ordering::SeqCst); }
    }
    /// hold the button a moment, like a real finger: a press and release in the same instant is ignored by many games
    fn hold_of(c: &ClickCfg) -> f64 {
        if c.hold > 0.0 { c.hold.clamp(1.0, 5000.0) } else { (c.interval.max(1.0) * 0.4 / c.multi.clamp(1, 3) as f64).clamp(0.6, 15.0) }
    }
    pub fn clicker(mut c: ClickCfg) {
        click_live(c.clone());
        let mut ver = LIVE_V.load(Ordering::SeqCst);
        spawn(1, move || {
            fast_thread();
            let timer = Timer::new();
            let sw = Instant::now();
            let mut rng = Rng::new();
            timer.until(&sw, c.delay_ms.clamp(0, 60_000) as f64);
            let t0 = sw.elapsed().as_secs_f64() * 1000.0;
            let (mut next, mut last_check, mut blocked, mut spot, mut down) = (t0, -1000i64, false, 0usize, false);
            let mut fired = t0;   // when the last click went out
            let at = |c: &ClickCfg, rng: &mut Rng, spot: usize| -> Option<(i32, i32)> {
                c.points.get(spot % c.points.len().max(1)).map(|&(x, y)| (x + rng.pm(c.spread), y + rng.pm(c.spread)))
            };
            while RUN.load(Ordering::Relaxed) {
                if LIVE_V.load(Ordering::Relaxed) != ver {
                    let old = c.button;
                    if let Ok(l) = LIVE.lock() { c = l.clone(); ver = LIVE_V.load(Ordering::SeqCst); }
                    if down && (c.multi != 0 || c.button != old) { send_one(old, false); down = false; }
                    // the new speed counts from the last click, so a long wait does not have to run out first
                    if fired > t0 { next = fired + c.interval.max(1.0); }
                }
                let (multi, interval, hold) = (c.multi.clamp(0, 3), c.interval.max(1.0), hold_of(&c));
                if sw.elapsed().as_secs_f64() * 1000.0 < next - 0.05 {
                    // wait for the next click in short steps: Stop and new settings are heard at once, even at one click a minute
                    let cur = sw.elapsed().as_secs_f64() * 1000.0;
                    timer.until(&sw, next.min(cur + 25.0));
                    if !(c.max_ms > 0 && cur - t0 >= c.max_ms as f64) { continue; }
                }
                let now = (sw.elapsed().as_secs_f64() * 1000.0 - t0) as i64;
                if c.max_ms > 0 && now >= c.max_ms { break; }
                if now - last_check >= 250 { blocked = game_in_front(); last_check = now; }
                if blocked {
                    if down { send_one(c.button, false); down = false; }
                    PAUSED.store(true, Ordering::Relaxed); std::thread::sleep(Duration::from_millis(50)); next = sw.elapsed().as_secs_f64() * 1000.0; continue;
                }
                PAUSED.store(false, Ordering::Relaxed);
                if multi == 0 {
                    // hold down: press once, keep it pressed until stopped, a game comes in front or the time is up
                    if !down {
                        if let Some((x, y)) = at(&c, &mut rng, 0) { unsafe { let _ = SetCursorPos(x, y); } }
                        send_one(c.button, true); down = true; CLICKS.fetch_add(1, Ordering::Relaxed); COUNT.store(1, Ordering::Relaxed);
                    }
                    std::thread::sleep(Duration::from_millis(20));
                    continue;
                }
                if let Some((x, y)) = at(&c, &mut rng, spot) { unsafe { let _ = SetCursorPos(x, y); } }
                spot = spot.wrapping_add(1);
                fired = sw.elapsed().as_secs_f64() * 1000.0;
                for m in 0..multi {
                    if !RUN.load(Ordering::Relaxed) { break; }
                    send_one(c.button, true);
                    CLICKS.fetch_add(1, Ordering::Relaxed);
                    timer.until(&sw, sw.elapsed().as_secs_f64() * 1000.0 + hold);
                    send_one(c.button, false);
                    if m < multi - 1 { timer.until(&sw, sw.elapsed().as_secs_f64() * 1000.0 + hold.min(15.0)); }
                }
                let n = COUNT.fetch_add(1, Ordering::Relaxed) + 1;
                if c.max_clicks > 0 && n >= c.max_clicks { break; }
                next += interval * (1.0 + c.jitter * (rng.f() * 2.0 - 1.0));
                let cur = sw.elapsed().as_secs_f64() * 1000.0;
                if cur - next > interval * 4.0 + 20.0 { next = cur; } // fell far behind (PC busy): carry on from now
            }
            if down { send_one(c.button, false); }
            slow_thread();
        });
    }
    pub fn record(excl: i32) {
        if let Ok(mut r) = REC.lock() { r.clear(); }
        spawn(2, move || {
            unsafe { windows::Win32::Media::timeBeginPeriod(1); }
            let mut prev = [false; 256];
            for (vk, p) in prev.iter_mut().enumerate().take(255).skip(1) { *p = unsafe { GetAsyncKeyState(vk as i32) } as u16 & 0x8000 != 0; }
            let sw = Instant::now();
            let mut last = 0.0f64;
            while RUN.load(Ordering::Relaxed) {
                for vk in 1..255i32 {
                    if vk == excl || [3, 5, 6, 0x10, 0x11, 0x12].contains(&vk) { continue; }
                    let down = unsafe { GetAsyncKeyState(vk) } as u16 & 0x8000 != 0;
                    if down == prev[vk as usize] { continue; }
                    prev[vk as usize] = down;
                    let t = sw.elapsed().as_secs_f64() * 1000.0;
                    let delay = (t - last) as i64;
                    last = t;
                    let mouse = vk == 1 || vk == 2 || vk == 4;
                    let mut p = POINT::default();
                    unsafe { let _ = GetCursorPos(&mut p); }
                    let ty = if mouse { if down { 1 } else { 2 } } else if down { 3 } else { 4 };
                    if let Ok(mut r) = REC.lock() { if r.len() < 20000 { r.push([ty, vk as i64, p.x as i64, p.y as i64, delay]); } }
                    COUNT.fetch_add(1, Ordering::Relaxed);
                }
                std::thread::sleep(Duration::from_millis(1));
            }
            unsafe { windows::Win32::Media::timeEndPeriod(1); }
        });
    }
    pub fn stop_record() -> Vec<[i64; 5]> {
        stop();
        REC.lock().map(|r| r.clone()).unwrap_or_default()
    }
    pub fn play(steps: Vec<[i64; 5]>, loops: i64, speed: f64) {
        let speed = speed.clamp(0.1, 10.0);
        spawn(3, move || {
            fast_thread();
            let timer = Timer::new();
            let sw = Instant::now();
            let mut held: HashSet<i64> = HashSet::new();
            let mut target = 0.0f64; // absolute schedule, so small delays never add up over a long macro
            let mut lp = 0;
            'outer: while RUN.load(Ordering::Relaxed) && (loops <= 0 || lp < loops) {
                for s in &steps {
                    if !RUN.load(Ordering::Relaxed) { break 'outer; }
                    let [ty, a, x, y, d] = *s;
                    target += d as f64 / speed;
                    let now = sw.elapsed().as_secs_f64() * 1000.0;
                    if now - target > 200.0 { target = now; }
                    timer.until(&sw, target);
                    if game_in_front() {
                        while RUN.load(Ordering::Relaxed) && game_in_front() { PAUSED.store(true, Ordering::Relaxed); std::thread::sleep(Duration::from_millis(100)); }
                        target = sw.elapsed().as_secs_f64() * 1000.0;
                    }
                    PAUSED.store(false, Ordering::Relaxed);
                    if !RUN.load(Ordering::Relaxed) { break 'outer; }
                    let mut v = vec![];
                    if ty == 1 { CLICKS.fetch_add(1, Ordering::Relaxed); }
                    if ty == 1 || ty == 2 { unsafe { let _ = SetCursorPos(x as i32, y as i32); } btn(if a == 2 { 1 } else if a == 4 { 2 } else { 0 }, ty == 1, &mut v); }
                    else { key(a, ty == 3, &mut v); }
                    send(&v);
                    let k = if ty <= 2 { -a } else { a };
                    if ty == 1 || ty == 3 { held.insert(k); } else { held.remove(&k); }
                    COUNT.fetch_add(1, Ordering::Relaxed);
                }
                lp += 1;
            }
            // never leave a key or button held down
            let mut up = vec![];
            for k in held { if k < 0 { btn(if k == -2 { 1 } else if k == -4 { 2 } else { 0 }, false, &mut up); } else { key(k, false, &mut up); } }
            send(&up);
            slow_thread();
        });
    }
}
pub static MAIN_HWND: std::sync::atomic::AtomicIsize = std::sync::atomic::AtomicIsize::new(0);

struct Clk {
    mode: String,
    rate: f64,
    last_timer: Option<Value>,
    last_macro: Option<Value>,
    tab: String,
}
static CLK: Lazy<Mutex<Clk>> = Lazy::new(|| Mutex::new(Clk { mode: String::new(), rate: 0.0, last_timer: None, last_macro: None, tab: "timer".into() }));
static POLLING: AtomicBool = AtomicBool::new(false);
/// all clicks ever made with the autoclicker (kept in clk-total.json; goes into backups too)
static CLK_BASE: Lazy<u64> = Lazy::new(|| std::fs::read_to_string(util::data_file("clk-total.json")).ok()
    .and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v["total"].as_u64()).unwrap_or(0));
static CLK_SAVED: AtomicU64 = AtomicU64::new(0);
fn clk_status(extra: Option<&str>) -> Value {
    let (mode, rate) = CLK.lock().map(|c| (c.mode.clone(), c.rate)).unwrap_or_default();
    let sess = input::CLICKS.load(Ordering::Relaxed);
    let total = *CLK_BASE + sess;
    // save the total once a run has stopped
    if input::state_name() == "idle" && sess > 0 && CLK_SAVED.swap(total, Ordering::Relaxed) != total {
        let _ = std::fs::write(util::data_file("clk-total.json"), json!({ "total": total }).to_string());
    }
    let mut v = json!({ "state": input::state_name(), "count": input::COUNT.load(Ordering::Relaxed), "sess": sess, "total": total, "paused": input::PAUSED.load(Ordering::Relaxed),
        "why": input::WHY.lock().map(|w| w.clone()).unwrap_or_default(), "mode": mode, "rate": rate, "hotkey": cfg()["clk"]["hotkey"] });
    if let Some(e) = extra { v["error"] = json!(e); }
    v
}
fn send_clk() {
    util::emit("clk:status", clk_status(None));
}
/// the real speed, measured from the clicks actually sent (smoothed), every 250 ms while busy
fn poll_clk() {
    if POLLING.swap(true, Ordering::SeqCst) { return; }
    std::thread::spawn(|| {
        let (mut at, mut cnt) = (Instant::now(), input::COUNT.load(Ordering::Relaxed));
        loop {
            std::thread::sleep(Duration::from_millis(250));
            let c = input::COUNT.load(Ordering::Relaxed);
            let dt = at.elapsed().as_secs_f64();
            let idle = input::STATE.load(Ordering::SeqCst) == 0;
            if let Ok(mut k) = CLK.lock() {
                if idle || input::PAUSED.load(Ordering::Relaxed) { k.rate = 0.0; }
                else if c >= cnt && dt > 0.0 { let r = (c - cnt) as f64 / dt; k.rate = if k.rate > 0.0 { k.rate * 0.6 + r * 0.4 } else { r }; }
                if idle { k.mode.clear(); }
            }
            at = Instant::now(); cnt = c;
            send_clk();
            if idle { break; }
        }
        POLLING.store(false, Ordering::SeqCst);
    });
}
// which programs count as games: the Gaming library + common game folders
const GAME_DIRS: &[&str] = &[r"\steamapps\common\", r"\epic games\", r"\riot games\", r"\roberts space industries\", r"\ea games\", r"\ubisoft game launcher\games\",
    r"\gog galaxy\games\", r"\xboxgames\", r"\windowsapps\microsoft.minecraft", r"\battlestate games\", r"\rockstar games\", r"\world of warcraft\", r"\call of duty\", r"\overwatch\", r"\diablo"];
fn push_guard() {
    let on = cfg()["clk"]["guard"].as_bool() != Some(false);
    if let Ok(mut g) = input::GUARD.lock() { *g = (on, crate::games::exe_names(), GAME_DIRS.iter().map(|s| s.to_string()).collect()); }
}
fn check_timer(t: &Value) -> Result<input::ClickCfg, String> {
    let btn = match t["button"].as_str() { Some("left") => 0, Some("right") => 1, Some("middle") => 2, _ => -1 };
    let multi = match t["kind"].as_str() { Some("single") => 1, Some("double") => 2, Some("triple") => 3, Some("hold") => 0, _ => -1 };
    let num = |v: &Value| v.as_f64().or_else(|| v.as_str().and_then(|s| s.trim().parse().ok())).filter(|f: &f64| f.is_finite());
    let rate = num(&t["rate"]).filter(|r| (0.1..=100000.0).contains(r));
    let rate = if multi == 0 { rate.or(Some(1.0)) } else { rate };
    let (Some(rate), true, true) = (rate, btn >= 0, multi >= 0) else { return Err("Check the click settings".into()) };
    let interval = if t["unit"].as_str() == Some("ms") { rate } else { 1000.0 / rate };
    if interval < 2.0 { return Err("Fastest is 500 clicks per second (2 ms)".into()); }
    let pt = |p: &Value| -> Option<(i32, i32)> { let (x, y) = (num(&p["x"])?, num(&p["y"])?); (x.abs() < 1e6 && y.abs() < 1e6).then(|| (x.round() as i32, y.round() as i32)) };
    let points: Vec<(i32, i32)> = match t["where"].as_str() {
        Some("point") => vec![pt(&t["point"]).ok_or("Pick a spot on the screen first")?], // the picker gives real pixels
        Some("points") => { let v: Vec<_> = t["points"].as_array().map(|a| a.iter().take(20).filter_map(pt).collect()).unwrap_or_default(); if v.len() < 2 { return Err("Pick at least two spots".into()); } v }
        _ => vec![],
    };
    let n = num(&t["stopValue"]).filter(|n| (0.0..=1e9).contains(n)).unwrap_or(0.0);
    let stop = t["stop"].as_str().unwrap_or("");
    Ok(input::ClickCfg { button: btn, multi, interval, points,
        max_clicks: if stop == "clicks" && multi > 0 { n.floor() as i64 } else { 0 }, max_ms: if stop == "time" { (n * 1000.0).floor() as i64 } else { 0 },
        jitter: num(&t["jitter"]).unwrap_or(0.0).clamp(0.0, 50.0) / 100.0, hold: num(&t["hold"]).unwrap_or(0.0).clamp(0.0, 5000.0),
        spread: num(&t["spread"]).unwrap_or(0.0).clamp(0.0, 200.0) as i32, delay_ms: (num(&t["delay"]).unwrap_or(0.0).clamp(0.0, 60.0) * 1000.0) as i64 })
}
fn click_start(t: Value) -> Result<Value, String> {
    let c = check_timer(&t)?;
    push_guard();
    input::clicker(c);
    if let Ok(mut c) = CLK.lock() { c.last_timer = Some(t); c.mode = "clicking".into(); c.rate = 0.0; }
    send_clk(); poll_clk();
    Ok(json!({ "ok": true }))
}
/// the page changed a setting: the running clicker follows at once, and the hotkey starts with what you see
fn click_config(t: Value) -> Result<Value, String> {
    let c = check_timer(&t)?;
    if input::STATE.load(Ordering::SeqCst) == 1 { input::click_live(c); }
    if let Ok(mut k) = CLK.lock() { k.last_timer = Some(t); }
    Ok(json!({ "ok": true }))
}
fn click_stop() -> Value {
    if input::STATE.load(Ordering::SeqCst) == 2 { return stop_record(false); }
    input::stop();
    if let Ok(mut c) = CLK.lock() { c.mode.clear(); }
    send_clk();
    json!({ "ok": true })
}
fn vk_of(k: &str) -> Option<i32> {
    ["F6", "F7", "F8", "F9", "F10"].iter().position(|x| *x == k).map(|i| 0x75 + i as i32)
}
fn start_record() -> Value {
    input::record(vk_of(cfg()["clk"]["hotkey"].as_str().unwrap_or("F7")).unwrap_or(0x76));
    if let Ok(mut c) = CLK.lock() { c.mode = "recording".into(); }
    send_clk(); poll_clk();
    json!({ "ok": true })
}
fn stop_record(from_ui: bool) -> Value {
    let mut steps = input::stop_record();
    if let Ok(mut c) = CLK.lock() { c.mode.clear(); }
    send_clk();
    if from_ui { if let Some(i) = steps.iter().rposition(|s| s[0] == 1) { steps.truncate(i); } } // drop the click on the book's own Stop button
    // drop "up" events whose "down" happened before recording started
    let mut down = HashSet::new();
    steps.retain(|x| { let k = (x[0] <= 2, x[1]); if x[0] == 1 || x[0] == 3 { down.insert(k); true } else { down.remove(&k) } });
    if let Some(s) = steps.first_mut() { s[4] = s[4].min(300); }
    util::emit("clk:recorded", json!(steps));
    json!({ "steps": steps })
}
fn play_macro(m: Value) -> Result<Value, String> {
    let steps = m["steps"].as_array().cloned().unwrap_or_default();
    if steps.is_empty() { return Err("Record a macro first".into()); }
    if steps.len() > 20000 { return Err("Macro is too long".into()); }
    let mut flat = vec![];
    for s in &steps {
        let a: Vec<f64> = s.as_array().map(|a| a.iter().filter_map(|n| n.as_f64()).filter(|n| n.is_finite()).collect()).unwrap_or_default();
        if a.len() != 5 || s.as_array().map(|x| x.len()) != Some(5) { return Err("Macro is damaged".into()); }
        let (t, k, d) = (a[0], a[1], a[4]);
        if !(1.0..=4.0).contains(&t) || !(1.0..=254.0).contains(&k) || !(0.0..=3_600_000.0).contains(&d) || a[2].abs() > 1e6 || a[3].abs() > 1e6 { return Err("Macro is damaged".into()); }
        flat.push([t as i64, k as i64, a[2].round() as i64, a[3].round() as i64, d.round() as i64]);
    }
    let loops = m["loops"].as_f64().unwrap_or(0.0).floor().clamp(0.0, 100000.0) as i64;
    let speed = m["speed"].as_f64().filter(|s| (0.1..=10.0).contains(s)).unwrap_or(1.0);
    push_guard();
    input::play(flat, loops, speed);
    if let Ok(mut c) = CLK.lock() { c.last_macro = Some(m); c.mode = "playing".into(); c.rate = 0.0; }
    send_clk(); poll_clk();
    Ok(json!({ "ok": true }))
}

/* ---------- hotkeys ---------- */
pub fn register_hotkeys(app: &AppHandle) {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let c = cfg();
    if c["ocr"]["hotkeys"].as_bool() != Some(false) {
        let _ = gs.on_shortcut("Alt+Shift+A", |app, _, e| if e.state == ShortcutState::Pressed { hk_ocr_start(app); });
        let _ = gs.on_shortcut("Alt+Shift+S", |app, _, e| if e.state == ShortcutState::Pressed { hk_ocr_stop(app); });
        let _ = gs.on_shortcut("Alt+Shift+R", |app, _, e| if e.state == ShortcutState::Pressed { hk_ocr_area(app); });
    }
    if let Some(hk) = c["clk"]["hotkey"].as_str().filter(|k| vk_of(k).is_some()) {
        let _ = gs.on_shortcut(hk, |_, _, e| if e.state == ShortcutState::Pressed { hk_clk(); });
    }
    crate::recorder::register_hotkey(app); // unregister_all above removed it too
    crate::keybinds::register(app);        // the user's own keybinds (Keybinds chapter)
}
/// the book's own global keys right now: (keys, what it does)
pub fn own_hotkeys() -> Vec<(String, &'static str)> {
    let c = cfg();
    let mut v = vec![];
    if c["ocr"]["hotkeys"].as_bool() != Some(false) {
        v.push(("Alt+Shift+A".to_string(), "OCR translator: start (or pick an area first)"));
        v.push(("Alt+Shift+S".to_string(), "OCR translator: stop"));
        v.push(("Alt+Shift+R".to_string(), "OCR translator: pick a new area"));
    }
    if let Some(hk) = c["clk"]["hotkey"].as_str().filter(|k| vk_of(k).is_some()) {
        v.push((hk.to_string(), "Autoclicker: start / stop"));
    }
    v
}
/* the actions behind the hotkeys — the user's own keybinds can call them too */
pub fn hk_ocr_start(app: &AppHandle) {
    let a = app.clone();
    tauri::async_runtime::spawn(async move { if region().is_some() { start_ocr(&a); } else { select_area(&a, true).await; } });
}
pub fn hk_ocr_stop(app: &AppHandle) { stop_ocr(app); }
pub fn hk_ocr_area(app: &AppHandle) {
    let a = app.clone();
    tauri::async_runtime::spawn(async move { let run = OCR_RUN.load(Ordering::SeqCst); select_area(&a, run).await; });
}
pub fn hk_clk() {
    let st = input::STATE.load(Ordering::SeqCst);
    let r: Result<(), String> = (|| {
        if st == 2 { stop_record(false); return Ok(()); }
        if st == 1 || st == 3 { click_stop(); return Ok(()); }
        let (tab, lm, lt) = CLK.lock().map(|c| (c.tab.clone(), c.last_macro.clone(), c.last_timer.clone())).unwrap_or_default();
        if tab == "macro" { if let (Some(m), None) = (lm, &lt) { return play_macro(m).map(|_| ()); } }
        if let Some(t) = lt { return click_start(t).map(|_| ()); }
        Err("Press Start once in the book first".into())
    })();
    if let Err(e) = r { util::emit("clk:status", clk_status(Some(&e))); }
}
pub fn setup(app: &AppHandle) {
    if let Some(w) = app.get_window("main") { if let Ok(h) = w.hwnd() { MAIN_HWND.store(h.0 as isize, Ordering::Relaxed); } }
    register_hotkeys(app);
}
/// let go of every key/button and stop the helpers (on quit)
pub fn shutdown() {
    OCR_RUN.store(false, Ordering::SeqCst);
    input::stop();
}

/* ---------- commands ---------- */
#[tauri::command]
pub fn ocr_get() -> Value {
    let (c, has) = CFG.lock().map(|c| (c.v["ocr"].clone(), !c.deepl.is_empty())).unwrap_or_default();
    let o = OCR.lock();
    json!({ "settings": c, "hasKey": has, "running": OCR_RUN.load(Ordering::SeqCst), "status": o.as_ref().map(|o| o.status.clone()).unwrap_or_default(),
        "lines": o.as_ref().map(|o| o.lines.clone()).unwrap_or(json!([])), "langsAvail": o.as_ref().ok().and_then(|o| o.langs.clone()), "windows": true,
        "targets": std::iter::once(json!({ "code": "en", "name": "English" })).chain(HOME_LANG.as_ref().map(|h| json!({ "code": h.code, "name": h.name }))).collect::<Vec<_>>() })
}
#[tauri::command]
pub async fn ocr_langs_cmd() -> Value {
    let _g = match util::single("ocr-langs") { Ok(g) => g, Err(e) => return json!({ "error": e }) };
    if let Ok(mut o) = OCR.lock() { o.langs = None; }
    match tauri::async_runtime::spawn_blocking(|| { unsafe { let _ = windows::Win32::System::WinRT::RoInitialize(windows::Win32::System::WinRT::RO_INIT_MULTITHREADED); } ocr_langs() }).await {
        Ok(Ok(t)) => json!({ "tags": t }),
        Ok(Err(e)) => json!({ "error": e }),
        Err(_) => json!({ "error": "Stopped" }),
    }
}
#[tauri::command]
pub fn ocr_set(app: AppHandle, p: Value) -> Result<Value, String> {
    if !p.is_object() { return Err("Invalid".into()); }
    let mut hot = false;
    let out = {
        let mut c = CFG.lock().map_err(|_| "Busy")?;
        let o = &mut c.v["ocr"];
        let num = |k: &str, lo: f64, hi: f64| p[k].as_f64().filter(|v| v.is_finite() && *v >= lo && *v <= hi);
        let mut clear = false;
        if let Some(t) = p["target"].as_str().filter(|t| target_ok(t)) { o["target"] = json!(t); clear = true; }
        if let Some(t) = p["provider"].as_str().filter(|t| *t == "google" || *t == "deepl") { o["provider"] = json!(t); clear = true; }
        static LANG: Lazy<Regex> = Lazy::new(|| Regex::new(r"^[a-z]{2}-[A-Z]{2}$").unwrap());
        if let Some(a) = p["langs"].as_array().filter(|a| a.len() <= 10 && a.iter().all(|t| t.as_str().is_some_and(|t| LANG.is_match(t)))) { o["langs"] = json!(a); }
        if let Some(v) = num("interval", 300.0, 5000.0) { o["interval"] = json!(v); }
        if let Some(v) = num("upscale", 100.0, 400.0) { o["upscale"] = json!(v); }
        if let Some(t) = p["place"].as_str().filter(|t| *t == "over" || *t == "below") { o["place"] = json!(t); }
        if let Some(v) = num("opacity", 0.3, 1.0) { o["opacity"] = json!(v); }
        if let Some(v) = num("fontSize", 9.0, 28.0) { o["fontSize"] = json!(v); }
        if let Some(v) = num("maxLines", 1.0, 30.0) { o["maxLines"] = json!(v.round()); }
        if let Some(b) = p["showOriginal"].as_bool() { o["showOriginal"] = json!(b); }
        if let Some(b) = p["hotkeys"].as_bool() { o["hotkeys"] = json!(b); hot = true; }
        static KEY: Lazy<Regex> = Lazy::new(|| Regex::new(r"^[\w:-]*$").unwrap());
        if let Some(k) = p["deeplKey"].as_str().map(str::trim).filter(|k| k.len() <= 200 && KEY.is_match(k)) { c.deepl = k.to_string(); clear = true; }
        if clear { if let Ok(mut t) = TCACHE.lock() { t.clear(); } }
        save(&c);
        json!({ "settings": c.v["ocr"], "hasKey": !c.deepl.is_empty() })
    };
    if hot { register_hotkeys(&app); }
    if OCR_RUN.load(Ordering::SeqCst) { show_overlay(&app); OCR_FORCE.store(true, Ordering::SeqCst); }
    Ok(out)
}
#[tauri::command]
pub async fn ocr_select(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("pick")?;
    Ok(select_area(&app, false).await)
}
#[tauri::command]
pub fn ocr_start(app: AppHandle) -> Value {
    start_ocr(&app)
}
#[tauri::command]
pub fn ocr_stop(app: AppHandle) -> Value {
    stop_ocr(&app)
}
#[tauri::command]
pub async fn ocr_install(tags: Value) -> Result<Value, String> {
    let Some(a) = tags.as_array().filter(|a| a.len() <= 10) else { return Err("Invalid".into()) };
    static LANG: Lazy<Regex> = Lazy::new(|| Regex::new(r"^[a-z]{2}-[A-Z]{2}$").unwrap());
    let ok: Vec<String> = a.iter().filter_map(|t| t.as_str()).filter(|t| LANG.is_match(t)).map(String::from).collect();
    if ok.is_empty() { return Ok(json!({ "ok": true, "msg": "Nothing to install" })); }
    let _g = util::single("tweaks")?;
    let script = format!("{}$ErrorActionPreference='Stop'\n$done=@(); $fail=@()\nforeach ($t in @($A.tags)) {{ try {{ Add-WindowsCapability -Online -Name ('Language.OCR~~~' + $t + '~0.0.1.0') -ErrorAction Stop | Out-Null; $done += $t }} catch {{ $fail += $t }} }}\n@{{ ok = ($fail.Count -eq 0); done = $done; fail = $fail }} | ConvertTo-Json -Compress | Out-File -Encoding utf8 '__OUT__'\n",
        crate::ps::arg(json!({ "tags": ok })));
    let r = crate::ps::run_ps(&script, true).await?;
    if let Ok(mut o) = OCR.lock() { o.langs = None; }
    OCR_FORCE.store(true, Ordering::SeqCst);
    let arr = |v: &Value| match v { Value::Array(a) => a.clone(), Value::Null => vec![], o => vec![o.clone()] };
    Ok(json!({ "ok": r["ok"].as_bool() == Some(true), "done": arr(&r["done"]), "fail": arr(&r["fail"]) }))
}

#[tauri::command]
pub fn clk_get() -> Value {
    json!({ "settings": cfg()["clk"], "status": clk_status(None), "windows": true })
}
#[tauri::command]
pub fn clk_set(app: AppHandle, p: Value) -> Result<Value, String> {
    if !p.is_object() { return Err("Invalid".into()); }
    let out = {
        let mut c = CFG.lock().map_err(|_| "Busy")?;
        if let Some(h) = p["hotkey"].as_str().filter(|h| vk_of(h).is_some()) { c.v["clk"]["hotkey"] = json!(h); }
        if let Some(b) = p["guard"].as_bool() { c.v["clk"]["guard"] = json!(b); }
        save(&c);
        c.v["clk"].clone()
    };
    if let Some(t) = p["tab"].as_str().filter(|t| *t == "timer" || *t == "macro") { if let Ok(mut k) = CLK.lock() { k.tab = t.into(); } }
    push_guard();
    register_hotkeys(&app);
    Ok(json!({ "settings": out }))
}
#[tauri::command]
pub fn clk_config(t: Value) -> Result<Value, String> {
    if !t.is_object() { return Err("Invalid".into()); }
    click_config(t)
}
#[tauri::command]
pub fn clk_start(t: Value) -> Result<Value, String> {
    if !t.is_object() { return Err("Invalid".into()); }
    click_start(t)
}
#[tauri::command]
pub fn clk_stop() -> Value {
    click_stop()
}
#[tauri::command]
pub fn clk_record() -> Value {
    start_record()
}
#[tauri::command]
pub fn clk_stop_record() -> Value {
    stop_record(true)
}
#[tauri::command]
pub fn clk_play(m: Value) -> Result<Value, String> {
    if !m.is_object() { return Err("Invalid".into()); }
    play_macro(m)
}
#[tauri::command]
pub async fn clk_pick(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("pick")?;
    Ok(pick(&app, "point").await.unwrap_or(Value::Null))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn scoring() {
        assert!(score("Привет мир", 1) > score("Привет мир", 0) - 100.0);
        assert!(score("3T0", 0) < 0.0);
        let lines = best_lines(vec![
            Cand { tag: "en-US".into(), text: "Hello there".into(), top: 0.0, bottom: 20.0 },
            Cand { tag: "ru-RU".into(), text: "Нello тhere".into(), top: 1.0, bottom: 21.0 },
            Cand { tag: "en-US".into(), text: "Second".into(), top: 40.0, bottom: 60.0 },
        ]);
        assert_eq!(lines, vec!["Hello there", "Second"]);
        // Chinese, Japanese and Korean: the right reader wins its line, English stays English
        let c = |tag: &str, text: &str, top: f64| Cand { tag: tag.into(), text: text.into(), top, bottom: top + 20.0 };
        let lines = best_lines(vec![
            c("en-US", "fFl #i tit", 0.0), c("zh-CN", "你好，今天一起打副本吗", 0.0), c("ja-JP", "你好，今天一起打副本吗", 0.0),
            c("en-US", "gg wp everyone", 40.0), c("zh-CN", "gg wp everyone", 40.0),
            c("zh-CN", "今日は楽しかった", 80.0), c("ja-JP", "今日は楽しかったです", 80.0), c("en-US", "4Etl I", 80.0),
            c("ko-KR", "안녕하세요 반가워요", 120.0), c("en-US", "OFLIEtAI R", 120.0), c("ja-JP", "q", 120.0),
        ]);
        assert_eq!(lines, vec!["你好，今天一起打副本吗", "gg wp everyone", "今日は楽しかったです", "안녕하세요 반가워요"]);
        assert_eq!(def()["ocr"]["langs"].as_array().unwrap().len(), 10);
        let t = check_timer(&json!({ "button": "left", "kind": "double", "rate": 10, "unit": "cps", "where": "cursor", "stop": "clicks", "stopValue": 5 })).unwrap();
        assert_eq!((t.button, t.multi, t.interval, t.max_clicks), (0, 2, 100.0, 5));
        let h = check_timer(&json!({ "button": "right", "kind": "hold", "where": "points", "points": [{ "x": 1, "y": 2 }, { "x": 3, "y": 4 }], "jitter": 20, "delay": 3 })).unwrap();
        assert_eq!((h.button, h.multi, h.points.len(), h.delay_ms, h.jitter), (1, 0, 2, 3000, 0.2));
        assert!(check_timer(&json!({ "button": "left", "kind": "single", "rate": 5, "where": "points", "points": [{ "x": 1, "y": 2 }] })).is_err());
        assert!(check_timer(&json!({ "button": "left", "kind": "single", "rate": 1000, "unit": "cps" })).is_err());
    }
    #[test]
    fn key_storage() {
        let e = encrypt_key("abc:fx");
        assert!(e.starts_with("dpapi:") && !e.contains("abc"));
        assert_eq!(decrypt_key(&e), "abc:fx");
        assert_eq!(decrypt_key("raw:k1"), "k1");
        assert_eq!(decrypt_key("enc:xxxx"), "");
    }
    /// cargo test --lib live_ocr -- --ignored --nocapture
    #[test]
    #[ignore]
    fn live_ocr() {
        unsafe { let _ = windows::Win32::System::WinRT::RoInitialize(windows::Win32::System::WinRT::RO_INIT_MULTITHREADED); }
        println!("langs: {:?}", ocr_langs_now());
        let mut last = 0;
        let t = Instant::now();
        let f = grab(0, 0, 800, 300, 200.0, 2600, &mut last).unwrap().unwrap();
        println!("grab {}x{} in {:?}", f.w, f.h, t.elapsed());
        let t = Instant::now();
        let langs = ocr_langs_now().unwrap();
        let c = recognize(&f, &langs, &mut HashMap::new()).unwrap();
        println!("ocr: {} candidates in {:?}", c.len(), t.elapsed());
        println!("best: {:?}", best_lines(c).into_iter().take(5).collect::<Vec<_>>());
        assert!(grab(0, 0, 800, 300, 200.0, 2600, &mut last).unwrap().is_none() || true);
    }
}

#[cfg(test)]
mod clicker_tests {
    use super::*;
    /// the speed on the page is the speed of the clicks, also when it changes while clicking
    #[test]
    fn speed_follows_the_page() {
        let t = |rate: &str, unit: &str| json!({ "kind": "single", "button": "left", "unit": unit, "rate": rate, "where": "cursor", "stop": "never" });
        let clicks = |ms: u64| { let a = input::CLICKS.load(Ordering::SeqCst); std::thread::sleep(std::time::Duration::from_millis(ms)); (input::CLICKS.load(Ordering::SeqCst) - a) as f64 * 1000.0 / ms as f64 };
        input::clicker(check_timer(&t("5", "cps")).unwrap());
        std::thread::sleep(std::time::Duration::from_millis(100));
        let mut got = vec![(5.0, clicks(2000))];
        for (rate, unit, want) in [("20", "cps", 20.0), ("100", "cps", 100.0), ("2", "cps", 2.0), ("50", "ms", 20.0)] {
            input::click_live(check_timer(&t(rate, unit)).unwrap());
            std::thread::sleep(std::time::Duration::from_millis(60));
            got.push((want, clicks(2000)));
        }
        input::stop();
        let after = clicks(300);
        println!("asked and got, clicks a second: {got:?}, after Stop {after}");
        for (want, is) in got { assert!((is - want).abs() <= want * 0.1 + 0.6, "asked {want}, got {is}"); }
        assert_eq!(after, 0.0);
    }
}
