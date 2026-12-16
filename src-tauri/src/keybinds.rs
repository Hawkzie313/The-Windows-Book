//! Keybinds chapter.
//!
//! 1. A universal list of shortcut keys on this PC: Windows' own, popular apps' (read from their own
//!    settings files where they keep them — PowerToys, OBS, ShareX — otherwise their known defaults,
//!    only for apps that are installed or running), keys set on Start-menu / desktop icons, and the book's own.
//! 2. A live check: every common combination is briefly asked from Windows (RegisterHotKey + at once
//!    UnregisterHotKey). If Windows says no, some running program owns it right now. Windows never says
//!    WHICH program, so unknown owners show as "a program running now".
//! 3. The user's own keybinds for the book; they work everywhere, also while the book sits in the tray.

use crate::{ps, shell, tools, util};
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

/* ---------- key names ---------- */
pub(crate) const MOD_ALT: u32 = 1;
pub(crate) const MOD_CTRL: u32 = 2;
pub(crate) const MOD_SHIFT: u32 = 4;
pub(crate) const MOD_WIN: u32 = 8;

/// (name shown and saved, virtual-key code)
fn key_table() -> Vec<(String, u32)> {
    let mut v: Vec<(String, u32)> = vec![];
    for c in b'A'..=b'Z' { v.push(((c as char).to_string(), c as u32)); }
    for c in b'0'..=b'9' { v.push(((c as char).to_string(), c as u32)); }
    for i in 1..=24u32 { v.push((format!("F{i}"), 0x6F + i)); }
    for (n, k) in [("Space", 0x20), ("PageUp", 0x21), ("PageDown", 0x22), ("End", 0x23), ("Home", 0x24), ("Left", 0x25), ("Up", 0x26),
        ("Right", 0x27), ("Down", 0x28), ("PrintScreen", 0x2C), ("Insert", 0x2D), ("Delete", 0x2E), ("Pause", 0x13), ("ScrollLock", 0x91),
        ("Tab", 0x09), ("Enter", 0x0D), ("Esc", 0x1B), ("Backspace", 0x08), ("`", 0xC0), ("-", 0xBD), ("=", 0xBB), ("[", 0xDB), ("]", 0xDD),
        (";", 0xBA), ("'", 0xDE), (",", 0xBC), (".", 0xBE), ("/", 0xBF), ("\\", 0xDC)] {
        v.push((n.to_string(), k));
    }
    for i in 0..=9u32 { v.push((format!("Num{i}"), 0x60 + i)); }
    // the number pad's other keys, and the two keys only some regions have (ISO's extra key by Shift, UK's ` / French !)
    for (n, k) in [("NumLock", 0x90), ("NumDiv", 0x6F), ("NumMul", 0x6A), ("NumSub", 0x6D), ("NumAdd", 0x6B), ("NumDot", 0x6E),
        ("NumEnter", 0x0D), ("Oem102", 0xE2), ("Oem8", 0xDF)] {
        v.push((n.to_string(), k));
    }
    v
}
static KEYS: Lazy<Vec<(String, u32)>> = Lazy::new(key_table);
pub(crate) fn vk_of(name: &str) -> Option<u32> { KEYS.iter().find(|(n, _)| n == name).map(|(_, k)| *k) }
fn name_of_vk(vk: u32) -> Option<String> { KEYS.iter().find(|(_, k)| *k == vk).map(|(n, _)| n.clone()) }

/// one key name in any spelling (Windows, .NET, OBS, ShareX, the page) → our name
pub(crate) fn key_name(t: &str) -> Option<String> {
    let l = t.trim().to_ascii_lowercase();
    let l = l.strip_prefix("obs_key_").unwrap_or(&l).to_string();
    let n = match l.as_str() {
        "prtsc" | "prtscn" | "printscreen" | "print" | "snapshot" | "printscrn" => "PrintScreen",
        "esc" | "escape" => "Esc",
        "del" | "delete" => "Delete",
        "ins" | "insert" => "Insert",
        "pgup" | "pageup" | "prior" => "PageUp",
        "pgdn" | "pagedown" | "next" => "PageDown",
        "home" => "Home", "end" => "End",
        "up" | "arrowup" => "Up", "down" | "arrowdown" => "Down", "left" | "arrowleft" => "Left", "right" | "arrowright" => "Right",
        "space" | "spacebar" => "Space",
        "enter" | "return" => "Enter",
        "back" | "backspace" => "Backspace",
        "tab" => "Tab", "pause" | "break" | "pausebreak" => "Pause", "scroll" | "scrolllock" => "ScrollLock",
        "`" | "~" | "oemtilde" | "oem3" | "backquote" | "asciitilde" | "quoteleft" => "`",
        "-" | "minus" | "oemminus" => "-",
        "=" | "+" | "plus" | "equal" | "oemplus" => "=",
        "[" | "oemopenbrackets" | "oem4" | "bracketleft" => "[",
        "]" | "oemclosebrackets" | "oem6" | "bracketright" => "]",
        ";" | "oem1" | "oemsemicolon" | "semicolon" => ";",
        "'" | "oem7" | "oemquotes" | "quote" | "apostrophe" => "'",
        "," | "oemcomma" | "comma" => ",",
        "." | "oemperiod" | "period" => ".",
        "/" | "oem2" | "oemquestion" | "slash" => "/",
        "\\" | "oem5" | "oempipe" | "backslash" => "\\",
        "oem102" | "oembackslash" | "intlbackslash" | "<" => "Oem102",
        "oem8" => "Oem8",
        "numlock" => "NumLock",
        "divide" | "numpaddivide" | "numdiv" | "num/" | "kp_divide" => "NumDiv",
        "multiply" | "numpadmultiply" | "nummul" | "num*" | "kp_multiply" => "NumMul",
        "subtract" | "numpadsubtract" | "numsub" | "num-" | "kp_minus" => "NumSub",
        "add" | "numpadadd" | "numadd" | "num+" | "kp_plus" => "NumAdd",
        "decimal" | "numpaddecimal" | "numdot" | "num." | "kp_del" => "NumDot",
        "numpadenter" | "numenter" | "kp_enter" => "Enter",
        _ => {
            let u = l.to_ascii_uppercase();
            if u.len() == 1 && u.chars().all(|c| c.is_ascii_alphanumeric()) { return Some(u); }
            if let Some(d) = u.strip_prefix('D').or_else(|| u.strip_prefix("DIGIT")).or_else(|| u.strip_prefix("KEY")) {
                if d.len() == 1 && d.chars().all(|c| c.is_ascii_alphanumeric()) { return Some(d.to_string()); }
            }
            if let Some(n) = u.strip_prefix("NUMPAD").or_else(|| u.strip_prefix("NUM")) {
                if n.len() == 1 && n.chars().all(|c| c.is_ascii_digit()) { return Some(format!("Num{n}")); }
            }
            if let Some(n) = u.strip_prefix('F') {
                if let Ok(i) = n.parse::<u32>() { if (1..=24).contains(&i) { return Some(format!("F{i}")); } }
            }
            return None;
        }
    };
    Some(n.to_string())
}

/// "alt + ctrl + k", "Control, Alt, K", "Win+Shift+S" … → (modifier bits, key) — the one way keys are written in the book
fn parse(s: &str) -> Option<(u32, String)> {
    let s = s.trim();
    if s.is_empty() || s.len() > 60 { return None; }
    // ShareX / .NET writes "K, Shift, Control"; others use "+"
    let parts: Vec<String> = if s.contains(", ") || (s.contains(',') && s.len() > 1 && !s.contains('+')) {
        s.split(',').map(|x| x.trim().to_string()).filter(|x| !x.is_empty()).collect()
    } else {
        // "Ctrl++" or "Win+Plus": the last "+" may be the key itself
        let mut v: Vec<String> = s.split('+').map(|x| x.trim().to_string()).collect();
        if s.ends_with("++") { v.retain(|x| !x.is_empty()); v.push("=".into()); }
        v.into_iter().filter(|x| !x.is_empty()).collect()
    };
    let (mut m, mut key) = (0u32, None);
    for p in parts {
        match p.to_ascii_lowercase().as_str() {
            "ctrl" | "control" | "strg" => m |= MOD_CTRL,
            "alt" | "option" | "menu" => m |= MOD_ALT,
            "shift" => m |= MOD_SHIFT,
            "win" | "windows" | "super" | "meta" | "cmd" | "command" | "lwin" | "rwin" => m |= MOD_WIN,
            _ => { if key.is_some() { return None; } key = Some(key_name(&p)?); }
        }
    }
    Some((m, key?))
}
pub(crate) fn fmt(m: u32, key: &str) -> String {
    let mut s = String::new();
    if m & MOD_WIN != 0 { s += "Win+"; }
    if m & MOD_CTRL != 0 { s += "Ctrl+"; }
    if m & MOD_ALT != 0 { s += "Alt+"; }
    if m & MOD_SHIFT != 0 { s += "Shift+"; }
    s + key
}
pub fn norm(s: &str) -> Option<String> { parse(s).map(|(m, k)| fmt(m, &k)) }
fn fmt_flags(win: bool, ctrl: bool, alt: bool, shift: bool, key: &str) -> String {
    fmt((win as u32) * MOD_WIN | (ctrl as u32) * MOD_CTRL | (alt as u32) * MOD_ALT | (shift as u32) * MOD_SHIFT, key)
}

/* ---------- Windows' own shortcuts ---------- */
// scope: "g" = works anywhere (global), "a" = inside most apps (the app in front decides)
fn windows_list(prt_snip: bool) -> Vec<(String, String, &'static str)> {
    let mut v: Vec<(String, String, &'static str)> = vec![];
    let mut g = |k: &str, w: &str| v.push((k.to_string(), w.to_string(), "g"));
    for (k, w) in [
        ("Win+A", "Quick settings (Wi-Fi, sound, Bluetooth…)"), ("Win+B", "Jump to the system tray"), ("Win+C", "Copilot"),
        ("Win+D", "Show / hide the desktop"), ("Win+E", "File Explorer"), ("Win+F", "Feedback Hub"), ("Win+G", "Xbox Game Bar"),
        ("Win+H", "Voice typing"), ("Win+I", "Settings"), ("Win+K", "Cast to a screen"), ("Win+L", "Lock the PC"),
        ("Win+M", "Minimise all windows"), ("Win+Shift+M", "Restore minimised windows"), ("Win+N", "Notifications and calendar"),
        ("Win+O", "Lock screen rotation"), ("Win+P", "Projector / second screen mode"), ("Win+R", "Run box"), ("Win+S", "Search"),
        ("Win+Shift+S", "Screenshot of an area (Snipping Tool)"), ("Win+Shift+R", "Screen recording (Snipping Tool)"),
        ("Win+T", "Step through the taskbar apps"), ("Win+U", "Accessibility settings"), ("Win+V", "Clipboard history"),
        ("Win+W", "Widgets"), ("Win+X", "Quick link menu (right-click on Start)"), ("Win+Z", "Snap layouts"),
        ("Win+.", "Emoji panel"), ("Win+;", "Emoji panel"), ("Win+,", "Peek at the desktop"), ("Win+Pause", "System information"),
        ("Win+Tab", "Task view"), ("Win+Ctrl+D", "New virtual desktop"), ("Win+Ctrl+F4", "Close this virtual desktop"),
        ("Win+Ctrl+Left", "Previous virtual desktop"), ("Win+Ctrl+Right", "Next virtual desktop"),
        ("Win+Up", "Maximise the window"), ("Win+Down", "Restore / minimise the window"), ("Win+Left", "Snap the window left"),
        ("Win+Right", "Snap the window right"), ("Win+Shift+Up", "Stretch the window top to bottom"),
        ("Win+Shift+Left", "Move the window to the left screen"), ("Win+Shift+Right", "Move the window to the right screen"),
        ("Win+Home", "Minimise all but the active window"), ("Win+PrintScreen", "Screenshot saved to Pictures\\Screenshots"),
        ("Win+Alt+PrintScreen", "Game Bar: screenshot of the game"), ("Win+Alt+R", "Game Bar: start / stop recording"),
        ("Win+Alt+G", "Game Bar: record what just happened"), ("Win+Alt+B", "HDR on / off"), ("Win+Alt+T", "Game Bar: show the recording timer"),
        ("Win+Alt+M", "Game Bar: microphone on / off while recording"), ("Win+Alt+K", "Mute / unmute the microphone in calls"),
        ("Win+Ctrl+Enter", "Narrator on / off"), ("Win+=", "Magnifier: zoom in"), ("Win+-", "Magnifier: zoom out"), ("Win+Esc", "Close Magnifier"),
        ("Win+Ctrl+Shift+B", "Restart the graphics driver (fixes a black screen)"), ("Win+Space", "Switch keyboard language"),
        ("Win+Ctrl+Space", "Previous keyboard language"), ("Win+Ctrl+O", "On-screen keyboard"), ("Win+Ctrl+C", "Colour filters on / off"),
        ("Win+Ctrl+N", "Narrator settings"), ("Win+Ctrl+Q", "Quick Assist"), ("Win+Ctrl+V", "Sound output choices"),
        ("Win+Alt+D", "Date and time on the taskbar"), ("Win+Alt+H", "Voice typing keyboard focus"),
        ("Ctrl+Shift+Esc", "Task Manager"), ("Ctrl+Alt+Delete", "Security screen (lock, sign out, Task Manager)"), ("Alt+Tab", "Switch between apps"),
        ("Alt+Shift+Tab", "Switch between apps, backwards"), ("Ctrl+Alt+Tab", "Switch between apps (stays open)"), ("Alt+Esc", "Cycle through windows"),
        ("Alt+F4", "Close the app (on the desktop: shut down)"), ("Alt+Space", "Window menu of the app in front"), ("Ctrl+Esc", "Open Start"),
        ("Alt+PrintScreen", "Screenshot of the active window to the clipboard"), ("Alt+Shift+PrintScreen", "High contrast on / off"),
    ] { g(k, w); }
    for n in 1..=9 {
        g(&format!("Win+{n}"), &format!("Open taskbar app number {n}"));
        g(&format!("Win+Shift+{n}"), &format!("New window of taskbar app {n}"));
        g(&format!("Win+Ctrl+{n}"), &format!("Last window of taskbar app {n}"));
        g(&format!("Win+Alt+{n}"), &format!("Jump list of taskbar app {n}"));
    }
    g("PrintScreen", if prt_snip { "Snipping Tool (screenshot of an area)" } else { "Screenshot of the whole screen to the clipboard" });
    let mut a = |k: &str, w: &str| v.push((k.to_string(), w.to_string(), "a"));
    for (k, w) in [
        ("Ctrl+C", "Copy"), ("Ctrl+X", "Cut"), ("Ctrl+V", "Paste"), ("Ctrl+Shift+V", "Paste as plain text"), ("Ctrl+Z", "Undo"), ("Ctrl+Y", "Redo"),
        ("Ctrl+A", "Select all"), ("Ctrl+S", "Save"), ("Ctrl+Shift+S", "Save as"), ("Ctrl+O", "Open"), ("Ctrl+N", "New"), ("Ctrl+P", "Print"),
        ("Ctrl+F", "Find"), ("Ctrl+H", "Replace / history"), ("Ctrl+W", "Close the tab"), ("Ctrl+F4", "Close the tab"), ("Ctrl+T", "New tab"),
        ("Ctrl+Shift+T", "Reopen the closed tab"), ("Ctrl+Tab", "Next tab"), ("Ctrl+Shift+Tab", "Previous tab"), ("Ctrl+R", "Reload"),
        ("F5", "Reload / refresh"), ("Ctrl+Shift+N", "New folder / private window"), ("Ctrl+B", "Bold"), ("Ctrl+I", "Italic"), ("Ctrl+U", "Underline"),
        ("Ctrl+L", "Address bar"), ("Ctrl+D", "Bookmark / delete"), ("Ctrl+E", "Search"), ("Ctrl+J", "Downloads"), ("Ctrl+K", "Insert link / search"),
        ("Ctrl+=", "Zoom in"), ("Ctrl+-", "Zoom out"), ("Ctrl+0", "Reset zoom"), ("Ctrl+Backspace", "Delete a whole word"),
        ("Ctrl+Left", "One word left"), ("Ctrl+Right", "One word right"), ("Ctrl+Home", "To the top"), ("Ctrl+End", "To the bottom"),
        ("Ctrl+Enter", "Send / open in new tab"), ("Ctrl+Shift+I", "Developer tools (browsers)"), ("F12", "Developer tools (browsers)"),
        ("Alt+Left", "Back"), ("Alt+Right", "Forward"), ("Alt+D", "Address bar"), ("Alt+Enter", "Properties / full screen"),
        ("Shift+Delete", "Delete without the Recycle Bin"), ("Shift+F10", "Right-click menu"), ("F1", "Help"), ("F2", "Rename"),
        ("F3", "Search"), ("F4", "Address bar list"), ("F6", "Jump between parts of the window"), ("F10", "Menu bar"), ("F11", "Full screen"),
        ("Ctrl+Shift+Esc", "Task Manager"),
    ] { a(k, w); }
    for n in 1..=9 { a(&format!("Ctrl+{n}"), &format!("Tab number {n}")); }
    v
}

/* ---------- popular apps: their default keys (used only when the app is installed or running) ---------- */
struct KnownApp { name: &'static str, find: &'static [&'static str], keys: &'static [(&'static str, &'static str, &'static str)] }
// scope: "g" anywhere, "games" inside games (overlay), "app" only inside that app
const APPS: &[KnownApp] = &[
    KnownApp { name: "NVIDIA overlay", find: &["nvidia app", "geforce experience", "nvidia overlay"], keys: &[
        ("Alt+Z", "Open the NVIDIA overlay", "g"), ("Alt+F9", "Start / stop recording", "g"), ("Alt+F10", "Save the last minutes (Instant Replay)", "g"),
        ("Alt+Shift+F10", "Instant Replay on / off", "g"), ("Alt+F1", "Screenshot", "g"), ("Alt+F2", "Photo mode", "g"), ("Alt+F3", "Game filters", "g"),
        ("Alt+R", "Performance overlay", "g")] },
    KnownApp { name: "AMD Software", find: &["amd software", "radeonsoftware", "radeon software"], keys: &[
        ("Alt+R", "Open AMD Software overlay", "g"), ("Ctrl+Shift+E", "Start / stop recording", "g"), ("Ctrl+Shift+S", "Save Instant Replay", "g"),
        ("Ctrl+Shift+R", "Instant Replay on / off", "g"), ("Ctrl+Shift+I", "Screenshot", "g"), ("Ctrl+Shift+O", "Performance overlay", "g"),
        ("Ctrl+Shift+G", "Instant GIF", "g")] },
    KnownApp { name: "Steam", find: &["steam"], keys: &[("Shift+Tab", "Steam overlay", "games"), ("F12", "Steam screenshot", "games")] },
    KnownApp { name: "EA app", find: &["ea app", "eadesktop", "origin"], keys: &[("Shift+F1", "EA overlay", "games")] },
    KnownApp { name: "Ubisoft Connect", find: &["ubisoft connect", "upc"], keys: &[("Shift+F2", "Ubisoft overlay", "games")] },
    KnownApp { name: "Epic Games", find: &["epic games launcher", "epicgameslauncher"], keys: &[("Shift+F3", "Epic overlay", "games")] },
    KnownApp { name: "Rockstar Games Launcher", find: &["rockstar games launcher", "launcherpatcher"], keys: &[("Home", "Rockstar overlay", "games")] },
    KnownApp { name: "Discord", find: &["discord"], keys: &[
        ("Ctrl+Shift+M", "Mute (inside Discord)", "app"), ("Ctrl+Shift+D", "Deafen (inside Discord)", "app"), ("Ctrl+K", "Quick switcher (inside Discord)", "app"),
        ("Shift+`", "Lock the Discord overlay", "games")] },
    KnownApp { name: "Microsoft Teams", find: &["teams"], keys: &[("Ctrl+Shift+M", "Mute in a call (inside Teams)", "app"), ("Ctrl+Shift+O", "Camera on / off (inside Teams)", "app")] },
    KnownApp { name: "Zoom", find: &["zoom workplace", "zoom"], keys: &[("Alt+A", "Mute (inside Zoom)", "app"), ("Alt+V", "Camera on / off (inside Zoom)", "app")] },
    KnownApp { name: "Medal", find: &["medal"], keys: &[("F8", "Save a clip", "g")] },
    KnownApp { name: "Lightshot", find: &["lightshot"], keys: &[("PrintScreen", "Lightshot screenshot", "g")] },
    KnownApp { name: "Greenshot", find: &["greenshot"], keys: &[
        ("PrintScreen", "Screenshot of an area", "g"), ("Alt+PrintScreen", "Screenshot of a window", "g"), ("Ctrl+PrintScreen", "Screenshot of the whole screen", "g"),
        ("Shift+PrintScreen", "Same area again", "g")] },
    KnownApp { name: "Snagit", find: &["snagit"], keys: &[("PrintScreen", "Snagit capture", "g")] },
    KnownApp { name: "Ditto", find: &["ditto"], keys: &[("Ctrl+`", "Open clipboard history", "g")] },
    KnownApp { name: "Flow Launcher", find: &["flow launcher", "flow.launcher"], keys: &[("Alt+Space", "Open Flow Launcher", "g")] },
    KnownApp { name: "Microsoft Copilot", find: &["microsoft.copilot"], keys: &[("Alt+Space", "Open Copilot", "g")] },
    KnownApp { name: "ChatGPT", find: &["chatgpt", "openai.chatgpt"], keys: &[("Alt+Space", "ChatGPT companion window", "g")] },
    KnownApp { name: "f.lux", find: &["f.lux", "flux"], keys: &[("Alt+End", "f.lux off for an hour", "g"), ("Alt+PageUp", "f.lux brighter", "g"), ("Alt+PageDown", "f.lux dimmer", "g")] },
    KnownApp { name: "Windows Terminal", find: &["windowsterminal", "windows terminal"], keys: &[("Win+`", "Quake mode terminal", "g")] },
    KnownApp { name: "OneNote", find: &["onenote"], keys: &[("Win+Alt+N", "New OneNote note", "g")] },
    // defaults below are used only if the app's own settings file could not be read
    KnownApp { name: "PowerToys", find: &["powertoys"], keys: &[
        ("Alt+Space", "PowerToys Run", "g"), ("Win+Shift+C", "Color Picker", "g"), ("Win+Shift+T", "Text Extractor", "g"),
        ("Win+Ctrl+T", "Always on Top", "g"), ("Win+Shift+`", "FancyZones layout editor", "g"), ("Win+Shift+/", "Shortcut Guide", "g")] },
    KnownApp { name: "ShareX", find: &["sharex"], keys: &[
        ("Ctrl+PrintScreen", "Capture an area", "g"), ("PrintScreen", "Capture the whole screen", "g"), ("Alt+PrintScreen", "Capture the active window", "g"),
        ("Shift+PrintScreen", "Screen recording", "g"), ("Ctrl+Shift+PrintScreen", "Screen recording (GIF)", "g")] },
];

/* ---------- live check ---------- */
/// every combination the page shows on its keyboard: (keys, modifiers, vk)
fn probe_list() -> Vec<(String, u32, u32)> {
    let mut v = vec![];
    let fkeys: Vec<String> = (1..=12).map(|i| format!("F{i}")).collect();
    let special = ["PrintScreen", "Pause", "ScrollLock", "Insert", "Home", "End", "PageUp", "PageDown"];
    let mut main: Vec<String> = (b'A'..=b'Z').map(|c| (c as char).to_string()).collect();
    main.extend((b'0'..=b'9').map(|c| (c as char).to_string()));
    main.extend(fkeys.iter().cloned());
    for k in ["Space", "Up", "Down", "Left", "Right", "Home", "End", "Insert", "Delete", "PageUp", "PageDown", "PrintScreen", "Pause",
        "ScrollLock", "Tab", "Enter", "Esc", "Backspace", "`", "-", "=", "[", "]", ";", "'", ",", ".", "/", "\\",
        "NumDiv", "NumMul", "NumSub", "NumAdd", "NumDot", "Oem102", "Oem8"] { main.push(k.to_string()); }
    main.extend((0..=9).map(|i| format!("Num{i}")));
    let mut add = |m: u32, keys: &[String]| for k in keys { if let Some(vk) = vk_of(k) { v.push((fmt(m, k), m, vk)); } };
    let bare: Vec<String> = fkeys.iter().cloned().chain(special.iter().map(|s| s.to_string())).collect();
    add(0, &bare);
    add(MOD_SHIFT, &bare);
    for m in [MOD_CTRL, MOD_ALT, MOD_CTRL | MOD_ALT, MOD_CTRL | MOD_SHIFT, MOD_ALT | MOD_SHIFT, MOD_CTRL | MOD_ALT | MOD_SHIFT,
        MOD_WIN, MOD_WIN | MOD_SHIFT, MOD_WIN | MOD_CTRL, MOD_WIN | MOD_ALT, MOD_WIN | MOD_CTRL | MOD_SHIFT] {
        add(m, &main);
    }
    v
}
/// keys → true when some program already owns it
fn probe(list: &[(String, u32, u32)]) -> HashMap<String, bool> {
    use windows::Win32::UI::Input::KeyboardAndMouse::{RegisterHotKey, UnregisterHotKey, HOT_KEY_MODIFIERS};
    let mut out = HashMap::new();
    for (i, (k, m, vk)) in list.iter().enumerate() {
        let id = 0x2000 + i as i32;
        let ok = unsafe { RegisterHotKey(None, id, HOT_KEY_MODIFIERS(m | 0x4000), *vk) }.is_ok();
        if ok { unsafe { let _ = UnregisterHotKey(None, id); } }
        out.insert(k.clone(), !ok);
    }
    out
}

/* ---------- the user's own keybinds ---------- */
#[derive(Clone)]
struct Bind { id: String, keys: String, action: String, on: bool }
struct KB { binds: Vec<Bind>, errs: HashMap<String, String> }
static KB_STATE: Lazy<Mutex<KB>> = Lazy::new(|| Mutex::new(KB { binds: load(), errs: HashMap::new() }));

const TOOLS: &[&str] = &["calc", "units", "cur", "data", "dl", "ocr", "clk", "cut", "rec", "code", "photo", "snip", "pdf", "word", "excel", "ddu"];
fn action_ok(a: &str) -> bool {
    matches!(a, "book:toggle" | "book:show" | "app:profiles" | "ocr:start" | "ocr:stop" | "ocr:area" | "rec:toggle" | "clk:toggle" | "snip:area")
        || a.strip_prefix("tool:").is_some_and(|t| TOOLS.contains(&t))
        || a.strip_prefix("page:").is_some_and(|p| !p.is_empty() && p.len() <= 30 && p.chars().all(|c| c.is_ascii_alphabetic() || c == ' '))
        || a.strip_prefix("game:").is_some_and(|g| !g.is_empty() && g.len() <= 40 && g.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'))
        || a.strip_prefix("open:").is_some_and(open_ok)
        || a.strip_prefix("macro:").is_some_and(|id| MACROS.lock().map(|m| m.iter().any(|x| x.id == id)).unwrap_or(false))
}
/// what an "open:" keybind may start: a file or folder by its full path, or a Store app (shell:AppsFolder\…)
fn open_ok(p: &str) -> bool {
    if p.is_empty() || p.chars().count() > 400 || p.chars().any(|c| c.is_control()) { return false; }
    if let Some(id) = p.strip_prefix("shell:AppsFolder\\") {
        return !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric() || "._-!{}".contains(c));
    }
    std::path::Path::new(p).is_absolute() && !p.starts_with("\\\\")
}
fn load() -> Vec<Bind> {
    let v: Value = std::fs::read_to_string(util::data_file("keybinds.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(Value::Null);
    v["binds"].as_array().map(|a| a.iter().filter_map(|b| {
        let keys = norm(b["keys"].as_str()?)?;
        let action = b["action"].as_str()?.to_string();
        action_ok(&action).then(|| Bind { id: b["id"].as_str().unwrap_or("").chars().filter(|c| c.is_ascii_alphanumeric()).take(20).collect(), keys, action, on: b["on"].as_bool() != Some(false) })
    }).take(40).collect()).unwrap_or_default()
}
fn save(b: &[Bind]) {
    let v = json!({ "binds": b.iter().map(|x| json!({ "id": x.id, "keys": x.keys, "action": x.action, "on": x.on })).collect::<Vec<_>>() });
    let _ = util::write_atomic(&util::data_file("keybinds.json"), v.to_string().as_bytes());
}
/// our key names → what the shortcut plugin reads
fn plugin_keys(k: &str) -> String {
    let (m, key) = match k.rfind('+') { Some(i) if i + 1 < k.len() => (&k[..=i], &k[i + 1..]), _ => ("", k) };
    let key = match key { "NumDiv" => "NumDivide", "NumMul" => "NumMultiply", "NumSub" => "NumSubtract", "NumAdd" => "NumAdd", "NumDot" => "NumDecimal", o => o };
    format!("{}{}", m.replace("Win+", "Super+"), key)
}
/// the shortcut plugin can't take every key (the ISO key by Shift, Oem8)
fn plugin_ok(k: &str) -> bool { plugin_keys(k).parse::<tauri_plugin_global_shortcut::Shortcut>().is_ok() }

/// the book's own global keys (not the user's): (keys, what)
fn book_keys() -> Vec<(String, String)> {
    let mut v: Vec<(String, String)> = tools::own_hotkeys().into_iter().map(|(k, w)| (norm(&k).unwrap_or(k), w.to_string())).collect();
    let r = crate::recorder::current_hotkey();
    if !r.is_empty() { v.push((norm(&r).unwrap_or(r), "Recorder: start / stop recording".into())); }
    v
}

/// called from tools::register_hotkeys (after it cleared every key)
pub fn register(app: &AppHandle) {
    let gs = app.global_shortcut();
    let Ok(mut st) = KB_STATE.lock() else { return };
    st.errs.clear();
    let taken: HashSet<String> = book_keys().into_iter().map(|(k, _)| k).collect();
    let binds = st.binds.clone();
    for b in binds.iter().filter(|b| b.on) {
        if taken.contains(&b.keys) { st.errs.insert(b.id.clone(), "The book already uses this key for something else".into()); continue; }
        let action = b.action.clone();
        let r = gs.on_shortcut(plugin_keys(&b.keys).as_str(), move |app, _, e| if e.state == ShortcutState::Pressed { run(app, &action); });
        if r.is_err() { st.errs.insert(b.id.clone(), "Another program already uses this key — pick another".into()); }
    }
}

fn run(app: &AppHandle, action: &str) {
    match action {
        "book:toggle" => {
            let front = shell::main_window(app).map(|w| w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false) && w.is_focused().unwrap_or(false)).unwrap_or(false);
            if front { if let Some(w) = shell::main_window(app) { let _ = w.hide(); } crate::webtune::away(app, true); } else { shell::show_book(app); }
        }
        "book:show" => shell::show_book(app),
        "ocr:start" => tools::hk_ocr_start(app),
        "ocr:stop" => tools::hk_ocr_stop(app),
        "ocr:area" => tools::hk_ocr_area(app),
        "clk:toggle" => tools::hk_clk(),
        "rec:toggle" => crate::recorder::hk_toggle(app),
        "snip:area" => crate::snip::hk_take(app),
        a if a.starts_with("macro:") => play_macro(app, &a[6..]),
        a if a.starts_with("game:") => { crate::games::games_launch(app.clone(), a[5..].to_string()); }
        a if a.starts_with("open:") => {
            let p = &a[5..];
            if open_ok(p) && (p.starts_with("shell:") || std::path::Path::new(p).exists()) {
                let (f, args) = if p.starts_with("shell:") { ("explorer.exe".to_string(), p.to_string()) } else { (p.to_string(), String::new()) };
                if let Err(e) = util::shell_open(&f, &args) { shell::notify(app, "Keybind", &format!("Could not open it: {e}")); }
            } else {
                shell::notify(app, "Keybind", "The file this keybind opens is gone — change the keybind in the book");
            }
        }
        _ => { shell::show_book(app); let _ = app.emit_to("main", "kb:go", action.to_string()); }
    }
}

fn state() -> Value {
    let (binds, errs) = KB_STATE.lock().map(|s| (s.binds.clone(), s.errs.clone())).unwrap_or_default();
    json!({
        "binds": binds.iter().map(|b| json!({ "id": b.id, "keys": b.keys, "action": b.action, "on": b.on, "error": errs.get(&b.id) })).collect::<Vec<_>>(),
        "own": book_keys().iter().map(|(k, w)| json!({ "keys": k, "what": w })).collect::<Vec<_>>(),
    })
}

#[tauri::command]
pub fn kb_state() -> Value { state() }

/// save the whole list of the user's keybinds
#[tauri::command]
pub fn kb_set(app: AppHandle, binds: Vec<Value>) -> Result<Value, String> {
    if binds.len() > 40 { return Err("At most 40 keybinds".into()); }
    let own: HashSet<String> = book_keys().into_iter().map(|(k, _)| k).collect();
    let mut seen = HashSet::new();
    let mut out = vec![];
    for (i, b) in binds.iter().enumerate() {
        let (m, key) = parse(b["keys"].as_str().unwrap_or("")).ok_or("That is not a key combination the book understands")?;
        let keys = fmt(m, &key);
        let bare_ok = key.starts_with('F') && key.len() > 1 || ["PrintScreen", "Pause", "ScrollLock", "Insert", "Home", "End", "PageUp", "PageDown"].contains(&key.as_str()) || key.starts_with("Num");
        if m == 0 && !bare_ok { return Err(format!("{keys} alone would stop you typing it — add Ctrl, Alt, Shift or Win")); }
        if m == MOD_SHIFT && !bare_ok { return Err(format!("{keys} is how you type a capital letter or sign — add Ctrl, Alt or Win")); }
        if !seen.insert(keys.clone()) { return Err(format!("{keys} is in the list twice")); }
        if own.contains(&keys) { return Err(format!("{keys} is already one of the book's own keys")); }
        if !plugin_ok(&keys) { return Err(format!("{keys}: this key can’t be used for the book’s keybinds — pick another")); }
        let action = b["action"].as_str().unwrap_or("").to_string();
        if !action_ok(&action) { return Err("Pick what the key should do".into()); }
        let id: String = b["id"].as_str().unwrap_or("").chars().filter(|c| c.is_ascii_alphanumeric()).take(20).collect();
        let id = if id.is_empty() { format!("k{}{i}", util::now_ms() % 1_000_000) } else { id };
        out.push(Bind { id, keys, action, on: b["on"].as_bool() != Some(false) });
    }
    save(&out);
    if let Ok(mut s) = KB_STATE.lock() { s.binds = out; }
    tools::register_hotkeys(&app); // clears every key and adds them all again, ours included
    Ok(state())
}

/// the whole universal list (takes a few seconds: it reads settings files and asks Windows about ~800 combinations)
#[tauri::command]
pub async fn kb_scan() -> Result<Value, String> {
    let _g = util::single("kb_scan")?;
    let read = ps::run_ps(include_str!("../ps/read_keys.ps1"), false);
    let list = probe_list();
    let live = tauri::async_runtime::spawn_blocking(move || probe(&list));
    let found = read.await.unwrap_or(Value::Null);
    let live = live.await.map_err(|e| e.to_string())?;
    Ok(build(&found, &live))
}

/* ---------- "open an app" keybinds ---------- */
/// the apps you start most, from Windows' own count (UserAssist): [{ name, path, count }]
#[tauri::command]
pub async fn kb_apps() -> Value {
    tauri::async_runtime::spawn_blocking(most_used).await.unwrap_or_default().into()
}
fn rot13(s: &str) -> String {
    s.chars().map(|c| match c { 'a'..='z' => (((c as u8 - b'a') + 13) % 26 + b'a') as char, 'A'..='Z' => (((c as u8 - b'A') + 13) % 26 + b'A') as char, _ => c }).collect()
}
/// "{6D809377-…}\\Foo\\foo.exe" → a real path
fn known_folder(p: &str) -> String {
    let env = |k: &str| std::env::var(k).unwrap_or_default();
    let win = env("SystemRoot");
    let appdata = env("APPDATA");
    let map: [(&str, String); 9] = [
        ("{6D809377-6AF0-444B-8957-A3773F02200E}", env("ProgramW6432")), ("{7C5A40EF-A0FB-4BFC-874A-C0F2E0B9FA8E}", env("ProgramFiles(x86)")),
        ("{905E63B6-C1BF-494E-B29C-65B732D3D21A}", env("ProgramFiles")), ("{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}", format!("{win}\\System32")),
        ("{D65231B0-B2F1-4857-A4CE-A8E7C6EA7D27}", format!("{win}\\SysWOW64")), ("{F38BF404-1D43-42F2-9305-67DE0B28FC23}", win.clone()),
        ("{0139D44E-6AFE-49F2-8690-3DAFCAE6FFB8}", format!("{}\\Microsoft\\Windows\\Start Menu\\Programs", env("ProgramData"))),
        ("{A77F5D77-2E2B-44C3-A6A2-ABA601054A51}", format!("{appdata}\\Microsoft\\Windows\\Start Menu\\Programs")),
        ("{9E3995AB-1F9C-4F13-B827-48B24B6C7174}", format!("{appdata}\\Microsoft\\Internet Explorer\\Quick Launch\\User Pinned")),
    ];
    for (g, base) in map.iter() {
        if p.len() > g.len() && p[..g.len()].eq_ignore_ascii_case(g) && !base.is_empty() { return format!("{base}{}", &p[g.len()..]); }
    }
    p.to_string()
}
/// "Microsoft.WindowsCalculator_8wekyb3d8bbwe!App" → "Windows Calculator"
fn pretty_app(stem: &str) -> String {
    let s = stem.split(['_', '!']).next().unwrap_or(stem);
    let s = s.rsplit('.').next().unwrap_or(s);
    let mut out = String::new();
    let mut prev_lower = false;
    for c in s.chars() {
        if c == '-' || c == '_' { out.push(' '); prev_lower = false; continue; }
        if c.is_uppercase() && prev_lower { out.push(' '); }
        prev_lower = c.is_lowercase();
        out.push(c);
    }
    out.trim().to_string()
}
fn most_used() -> Vec<Value> {
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};
    let base = r"Software\Microsoft\Windows\CurrentVersion\Explorer\UserAssist";
    let mut found: HashMap<String, (String, String, u32)> = HashMap::new();   // name (lower) → (name, path, count)
    let skip = ["unins", "setup", "install", "update", "crashpad", "helper", "elevat", "rundll", "msiexec", "consent", "proxy", "the windows book"];
    for g in ["{CEBFF5CD-ACE2-4F4F-9178-9926F41749EA}", "{F4E57C4B-2036-45F0-A9AB-443BCFE33D9F}"] {
        let Ok(k) = RegKey::predef(HKEY_CURRENT_USER).open_subkey(format!("{base}\\{g}\\Count")) else { continue };
        for (name, val) in k.enum_values().flatten() {
            if val.bytes.len() < 8 { continue; }
            let count = u32::from_le_bytes([val.bytes[4], val.bytes[5], val.bytes[6], val.bytes[7]]);
            if count == 0 || count > 1_000_000 { continue; }
            let raw = rot13(&name);
            if raw.starts_with("UEME_") { continue; }
            let (path, title) = if raw.contains('!') && !raw.contains('\\') {
                (format!("shell:AppsFolder\\{raw}"), pretty_app(&raw))
            } else {
                let p = known_folder(&raw);
                let pb = std::path::Path::new(&p);
                let ext = pb.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
                if !pb.is_absolute() || !["exe", "lnk"].contains(&ext.as_str()) || !pb.is_file() { continue; }
                let stem = pb.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
                (p.clone(), if ext == "exe" && !stem.contains(' ') { pretty_app(&stem) } else { stem })
            };
            if !open_ok(&path) || title.is_empty() { continue; }
            let title = if title.eq_ignore_ascii_case("immersivecontrolpanel") { "Settings".to_string() } else { title };
            let low: String = title.to_lowercase().chars().filter(|c| !c.is_whitespace()).collect();
            if skip.iter().any(|w| low.contains(&w.replace(' ', ""))) { continue; }
            let e = found.entry(low).or_insert((title, path.clone(), 0));
            if count > e.2 { e.1 = path; }
            e.2 += count;
        }
    }
    let mut v: Vec<_> = found.into_values().collect();
    v.sort_by(|a, b| b.2.cmp(&a.2).then(a.0.cmp(&b.0)));
    let mut out: Vec<Value> = v.into_iter().take(30).map(|(n, p, c)| json!({ "name": n, "path": p, "count": c, "top": true })).collect();
    // then every app in the Start menu
    let key = |n: &str| n.to_lowercase().chars().filter(|c| !c.is_whitespace()).collect::<String>();
    let mut seen: HashSet<String> = out.iter().filter_map(|a| a["name"].as_str()).map(key).collect();
    let mut rest: Vec<(String, String)> = vec![];
    let env = |k: &str| std::env::var(k).unwrap_or_default();
    let dirs = [format!("{}\\Microsoft\\Windows\\Start Menu\\Programs", env("ProgramData")), format!("{}\\Microsoft\\Windows\\Start Menu\\Programs", env("APPDATA"))];
    fn walk(d: &std::path::Path, depth: u32, out: &mut Vec<std::path::PathBuf>) {
        let Ok(rd) = std::fs::read_dir(d) else { return };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() { if depth < 3 { walk(&p, depth + 1, out); } }
            else if p.extension().is_some_and(|x| x.eq_ignore_ascii_case("lnk")) && out.len() < 2000 { out.push(p); }
        }
    }
    let mut files = vec![];
    for d in dirs.iter().filter(|d| !d.starts_with('\\')) { walk(std::path::Path::new(d), 0, &mut files); }
    let skip2 = ["unins", "uninstall", "readme", "help", "website", "license", "release notes", "documentation", "manual", "support", "the windows book"];
    for f in files {
        let n = f.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
        let low = n.to_lowercase();
        if n.is_empty() || skip2.iter().any(|w| low.contains(w)) { continue; }
        let p = f.display().to_string();
        if open_ok(&p) && seen.insert(key(&n)) { rest.push((n, p)); }
    }
    rest.sort_by(|a, b| a.0.to_lowercase().cmp(&b.0.to_lowercase()));
    out.extend(rest.into_iter().take(400).map(|(n, p)| json!({ "name": n, "path": p, "count": 0, "top": false })));
    out
}
/// choose any file (or program) for a keybind to open
#[tauri::command]
pub async fn kb_pick_file(app: AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let _g = util::single("dialog")?;
    let d = app.dialog().file().set_title("Choose what the keybind opens")
        .add_filter("Programs and shortcuts", &["exe", "lnk", "url", "bat", "cmd"]).add_filter("All files", &["*"]);
    let p = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten().and_then(|f| f.into_path().ok());
    Ok(p.map(|p| p.display().to_string()).filter(|p| open_ok(p)))
}
/// while you press keys for a new keybind, the book's own keys are let go so the page gets them; back after 30 s at most
static PAUSED: Lazy<Mutex<u64>> = Lazy::new(|| Mutex::new(0));
#[tauri::command]
pub fn kb_pause(app: AppHandle, on: bool) {
    let stamp = if on { util::now_ms() } else { 0 };
    if let Ok(mut p) = PAUSED.lock() {
        if !on && *p == 0 { return; }
        *p = stamp;
    }
    if on {
        let _ = app.global_shortcut().unregister_all();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(30));
            let again = PAUSED.lock().map(|mut p| { let a = *p == stamp; if a { *p = 0; } a }).unwrap_or(false);
            if again { tools::register_hotkeys(&app); }
        });
    } else {
        tools::register_hotkeys(&app);
    }
}

fn build(found: &Value, live: &HashMap<String, bool>) -> Value {
    let mut items: Vec<Value> = vec![];
    let lv = |k: &str| live.get(k).map(|t| if *t { "taken" } else { "free" });
    let mut push = |keys: String, who: &str, what: &str, kind: &str, scope: &str, src: &str| {
        let l = lv(&keys);
        items.push(json!({ "keys": keys, "who": who, "what": what, "kind": kind, "scope": scope, "src": src, "live": l }));
    };

    // the book and the user
    for (k, w) in book_keys() { push(k, "The Windows Book", &w, "book", "g", "settings"); }
    if let Ok(s) = KB_STATE.lock() {
        for b in s.binds.iter().filter(|b| b.on) { push(b.keys.clone(), "You (The Windows Book)", &b.action, "mine", "g", "settings"); }
    }
    // Windows
    let prt = found["prtSnip"].as_i64().map(|v| v == 1).unwrap_or(true);
    for (k, w, sc) in windows_list(prt) {
        if let Some(k) = norm(&k) { push(k, if sc == "g" { "Windows" } else { "Most apps" }, &w, if sc == "g" { "windows" } else { "apps" }, if sc == "g" { "g" } else { "app" }, "windows"); }
    }
    // icon shortcut keys
    for l in found["lnk"].as_array().into_iter().flatten() {
        if let Some(k) = l["keys"].as_str().and_then(norm) {
            let n = l["name"].as_str().unwrap_or("A shortcut");
            push(k, n, &format!("Opens {n} (shortcut key on its icon)"), "lnk", "g", "settings");
        }
    }
    // apps that keep their keys in a settings file
    let mut read_from: HashSet<&str> = HashSet::new();
    for p in found["powertoys"].as_array().into_iter().flatten() {
        let Some(key) = p["vk"].as_u64().and_then(|v| name_of_vk(v as u32)) else { continue };
        let k = fmt_flags(p["win"].as_bool() == Some(true), p["ctrl"].as_bool() == Some(true), p["alt"].as_bool() == Some(true), p["shift"].as_bool() == Some(true), &key);
        let what = format!("{} — {}", pretty(p["module"].as_str().unwrap_or("")), pretty(p["action"].as_str().unwrap_or("")));
        push(k, "PowerToys", &what, "app", "g", "settings");
        read_from.insert("PowerToys");
    }
    for o in found["obs"].as_array().into_iter().flatten() {
        let Some(key) = o["key"].as_str().and_then(key_name) else { continue };
        let k = fmt_flags(o["win"].as_bool() == Some(true), o["ctrl"].as_bool() == Some(true), o["alt"].as_bool() == Some(true), o["shift"].as_bool() == Some(true), &key);
        let a = o["action"].as_str().unwrap_or("").trim_start_matches("OBSBasic.").trim_start_matches("libobs.");
        push(k, "OBS Studio", &pretty(a), "app", "g", "settings");
        read_from.insert("OBS Studio");
    }
    for x in found["sharex"].as_array().into_iter().flatten() {
        let Some(mut k) = x["keys"].as_str().and_then(norm) else { continue };
        if x["win"].as_bool() == Some(true) && !k.starts_with("Win+") { k = format!("Win+{k}"); }
        let what = x["what"].as_str().filter(|s| !s.is_empty()).map(|s| s.to_string()).unwrap_or_else(|| pretty(x["job"].as_str().unwrap_or("")));
        push(k, "ShareX", &what, "app", "g", "settings");
        read_from.insert("ShareX");
    }
    // popular apps that are installed / running: their known defaults
    let lower = |v: &Value| v.as_array().map(|a| a.iter().filter_map(|x| x.as_str()).map(|s| s.to_lowercase()).collect::<Vec<_>>()).unwrap_or_default();
    let (inst, run) = (lower(&found["installed"]), lower(&found["running"]));
    let mut apps_seen = vec![];
    for a in APPS {
        if read_from.contains(a.name) { apps_seen.push(json!({ "name": a.name, "src": "settings" })); continue; }
        let hit = |list: &Vec<String>| list.iter().any(|n| a.find.iter().any(|f| if f.len() <= 5 { n == f || n.split(|c: char| !c.is_alphanumeric() && c != '.').any(|w| w == *f) } else { n.contains(f) }));
        let running = hit(&run);
        if !(running || hit(&inst)) { continue; }
        apps_seen.push(json!({ "name": a.name, "src": "default", "running": running }));
        for (k, w, sc) in a.keys {
            if let Some(k) = norm(k) { push(k, a.name, w, "app", sc, "default"); }
        }
    }
    // taken right now, but nobody we know claims it
    let claimed: HashSet<String> = items.iter().filter(|i| i["scope"] == "g").filter_map(|i| i["keys"].as_str().map(|s| s.to_string())).collect();
    let mut unknown = 0;
    let mut free = vec![];
    for (k, t) in live {
        if *t && !claimed.contains(k) {
            unknown += 1;
            // an app we know uses this key inside games / itself, and something holds it right now: most likely that app
            let guess = items.iter().find(|i| i["keys"] == k.as_str() && (i["kind"] == "app" || i["kind"] == "lnk")).map(|i| (i["who"].as_str().unwrap_or("").to_string(), i["what"].as_str().unwrap_or("").to_string()));
            if let Some((who, what)) = guess {
                items.push(json!({ "keys": k, "who": format!("Probably {who}"), "what": format!("Taken right now — most likely {who}: {what}"), "kind": "unknown", "scope": "g", "src": "live", "live": "taken" }));
                continue;
            }
            let win = k.starts_with("Win+");
            items.push(json!({ "keys": k, "who": if win { "Windows (or a program)" } else { "A program running now" },
                "what": if win { "Taken — most Win keys are kept by Windows itself, even ones it does not document" } else { "Taken right now — Windows does not say which program" },
                "kind": "unknown", "scope": "g", "src": "live", "live": "taken" }));
        } else if !*t && !claimed.contains(k) {
            free.push(k.clone());
        }
    }
    free.sort();
    json!({ "items": items, "free": free, "tested": live.len(), "unknown": unknown, "apps": apps_seen, "at": util::now_ms(),
        "icons": found["lnk"].as_array().map(|a| a.len()).unwrap_or(0), "readOk": !found.is_null() })
}
/// "ActivationShortcut" / "open_powerlauncher" / "StartRecording" → "Activation shortcut" / "Open powerlauncher" / "Start recording"
fn pretty(s: &str) -> String {
    let mut out = String::new();
    let mut prev_lower = false;
    for c in s.chars() {
        if c == '_' || c == '.' { out.push(' '); prev_lower = false; continue; }
        if c.is_uppercase() && prev_lower { out.push(' '); }
        prev_lower = c.is_lowercase() || c.is_ascii_digit();
        out.push(c);
    }
    let t = out.trim().to_lowercase();
    let mut ch = t.chars();
    match ch.next() { Some(f) => f.to_uppercase().collect::<String>() + ch.as_str(), None => String::new() }
}

#[cfg(test)]
mod tests {
    #[test]
    #[ignore]
    fn real_most_used() { for a in super::most_used() { println!("{a}"); } }
    #[test]
    fn open_actions() {
        assert!(super::action_ok("open:C:\\Windows\\notepad.exe"));
        assert!(super::action_ok("open:shell:AppsFolder\\Microsoft.WindowsCalculator_8wekyb3d8bbwe!App"));
        assert!(!super::action_ok("open:notepad.exe"));
        assert!(!super::action_ok("open:\\\\server\\x.exe"));
        assert!(!super::action_ok("open:shell:AppsFolder\\a b"));
        assert!(super::action_ok("game:abc123"));
        assert!(!super::action_ok("game:a/b"));
        assert_eq!(super::pretty_app("Microsoft.WindowsCalculator_8wekyb3d8bbwe!App"), "Windows Calculator");
        assert_eq!(super::rot13("Pnyp"), "Calc");
    }
    use super::*;
    #[test]
    fn names() {
        assert_eq!(norm("alt+ctrl+k").as_deref(), Some("Ctrl+Alt+K"));
        assert_eq!(norm("PrintScreen, Control").as_deref(), Some("Ctrl+PrintScreen"));
        assert_eq!(norm("D5, Shift, Control").as_deref(), Some("Ctrl+Shift+5"));
        assert_eq!(norm("Win+Plus").as_deref(), Some("Win+="));
        assert_eq!(norm("Ctrl++").as_deref(), Some("Ctrl+="));
        assert_eq!(norm("Super+Shift+s").as_deref(), Some("Win+Shift+S"));
        assert_eq!(key_name("OBS_KEY_F9").as_deref(), Some("F9"));
        assert_eq!(key_name("OBS_KEY_NUM1").as_deref(), Some("Num1"));
        assert_eq!(norm("Ctrl+Alt"), None);
        for k in ["Ctrl+NumAdd", "Win+NumDiv", "Alt+NumDot", "Ctrl+Alt+Num5", "Ctrl+`", "Ctrl+Esc", "Alt+NumLock"] { assert!(plugin_ok(k), "{k}"); }
        assert_eq!(key_name("Add").as_deref(), Some("NumAdd"));
        assert_eq!(pretty("ActivationShortcut"), "Activation shortcut");
        assert_eq!(pretty("open_powerlauncher"), "Open powerlauncher");
        for (k, _, _) in windows_list(true) { assert!(norm(&k).is_some(), "{k}"); }
        for a in APPS { for (k, _, _) in a.keys { assert!(norm(k).is_some(), "{k}"); } }
        let l = probe_list();
        assert!(l.len() > 600 && l.len() < 1300, "{}", l.len());
        assert!(l.iter().all(|(k, _, _)| norm(k).as_deref() == Some(k.as_str())));
    }
    #[test]
    #[ignore]
    fn live_scan() {
        let found = tauri::async_runtime::block_on(ps::run_ps(include_str!("../ps/read_keys.ps1"), false)).unwrap();
        println!("LNK {}\nPT {}\nOBS {}\nSX {}\nPRT {}", found["lnk"], found["powertoys"].as_array().map(|a| a.len()).unwrap_or(0), found["obs"], found["sharex"], found["prtSnip"]);
        let t = std::time::Instant::now();
        let live = probe(&probe_list());
        println!("PROBE {} in {:?}, taken {}", live.len(), t.elapsed(), live.values().filter(|t| **t).count());
        let b = build(&found, &live);
        println!("APPS {}", b["apps"]);
        println!("FREE {} UNKNOWN {}", b["free"].as_array().unwrap().len(), b["unknown"]);
        for i in b["items"].as_array().unwrap() { if i["kind"] != "windows" && i["kind"] != "apps" { println!("{} | {} | {} | {} | {}", i["keys"], i["who"], i["what"], i["scope"], i["live"]); } }
    }
}


/* =======================================================
   MACROS — a keybind that types text, presses keys and waits, in the program in front
   ======================================================= */
#[derive(Clone)]
struct Macro { id: String, name: String, steps: Vec<Step> }
#[derive(Clone)]
enum Step { Text(String), Keys(String), Wait(u64) }
static MACROS: Lazy<Mutex<Vec<Macro>>> = Lazy::new(|| Mutex::new(load_macros()));
static PLAYING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

fn step_of(v: &Value) -> Option<Step> {
    match v["t"].as_str()? {
        "text" => { let t: String = v["v"].as_str()?.chars().filter(|c| !c.is_control() || *c == '\n' || *c == '\t').take(500).collect(); (!t.is_empty()).then_some(Step::Text(t)) }
        "keys" => { let (m, k) = parse(v["v"].as_str()?)?; Some(Step::Keys(fmt(m, &k))) }
        "wait" => Some(Step::Wait(v["v"].as_u64().or_else(|| v["v"].as_str().and_then(|x| x.trim().parse().ok()))?.min(10_000))),
        _ => None,
    }
}
fn step_json(s: &Step) -> Value {
    match s { Step::Text(t) => json!({ "t": "text", "v": t }), Step::Keys(k) => json!({ "t": "keys", "v": k }), Step::Wait(ms) => json!({ "t": "wait", "v": ms }) }
}
fn macro_of(v: &Value, i: usize) -> Option<Macro> {
    let id: String = v["id"].as_str().unwrap_or("").chars().filter(|c| c.is_ascii_alphanumeric()).take(20).collect();
    let id = if id.is_empty() { format!("m{}{i}", util::now_ms() % 1_000_000) } else { id };
    let name: String = v["name"].as_str().unwrap_or("").trim().chars().filter(|c| !c.is_control()).take(40).collect();
    let steps: Vec<Step> = v["steps"].as_array()?.iter().filter_map(step_of).take(60).collect();
    (!steps.is_empty()).then(|| Macro { id, name: if name.is_empty() { "Macro".into() } else { name }, steps })
}
fn load_macros() -> Vec<Macro> {
    let v: Value = std::fs::read_to_string(util::data_file("macros.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(Value::Null);
    v["macros"].as_array().map(|a| a.iter().enumerate().filter_map(|(i, m)| macro_of(m, i)).take(30).collect()).unwrap_or_default()
}
fn macros_json(m: &[Macro]) -> Value {
    json!(m.iter().map(|x| json!({ "id": x.id, "name": x.name, "steps": x.steps.iter().map(step_json).collect::<Vec<_>>() })).collect::<Vec<_>>())
}
#[tauri::command]
pub fn kb_macros() -> Value { macros_json(&MACROS.lock().map(|m| m.clone()).unwrap_or_default()) }
/// save the whole list of macros (a keybind runs one with the action "macro:<id>")
#[tauri::command]
pub fn kb_macros_set(app: AppHandle, macros: Vec<Value>) -> Result<Value, String> {
    if macros.len() > 30 { return Err("At most 30 macros".into()); }
    let mut out: Vec<Macro> = vec![];
    for (i, m) in macros.iter().enumerate() {
        let x = macro_of(m, i).ok_or("A macro needs at least one step (text, keys or a wait)")?;
        if out.iter().any(|y| y.id == x.id) { return Err("Two macros have the same id".into()); }
        out.push(x);
    }
    let v = json!({ "macros": macros_json(&out) });
    util::write_atomic(&util::data_file("macros.json"), v.to_string().as_bytes()).map_err(|e| e.to_string())?;
    if let Ok(mut g) = MACROS.lock() { *g = out; }
    // keybinds whose macro is gone stop working; the rest are registered again
    if let Ok(mut st) = KB_STATE.lock() { st.binds.retain(|b| !b.action.starts_with("macro:") || action_ok(&b.action)); save(&st.binds); }
    tools::register_hotkeys(&app);
    Ok(kb_macros())
}
/// try a macro from the page: after 3 s, so there is time to click into the program it should type in
#[tauri::command]
pub fn kb_macro_test(app: AppHandle, id: String) -> Result<(), String> {
    if !MACROS.lock().map(|m| m.iter().any(|x| x.id == id)).unwrap_or(false) { return Err("Save the macro first".into()); }
    std::thread::spawn(move || { std::thread::sleep(std::time::Duration::from_secs(3)); play_macro(&app, &id); });
    Ok(())
}
fn play_macro(app: &AppHandle, id: &str) {
    let Some(m) = MACROS.lock().ok().and_then(|l| l.iter().find(|x| x.id == id).cloned()) else { shell::notify(app, "Macro", "This macro is gone — change the keybind in the book"); return };
    if PLAYING.swap(true, std::sync::atomic::Ordering::SeqCst) { return; }   // one at a time
    std::thread::spawn(move || {
        use windows::Win32::UI::Input::KeyboardAndMouse::*;
        // wait until the keys of the keybind itself are let go, or they would change what is typed
        let held = || [0x10, 0x11, 0x12, 0x5B, 0x5C].iter().any(|vk| unsafe { GetAsyncKeyState(*vk) } as u16 & 0x8000 != 0);
        let t0 = std::time::Instant::now();
        while held() && t0.elapsed().as_millis() < 2000 { std::thread::sleep(std::time::Duration::from_millis(15)); }
        std::thread::sleep(std::time::Duration::from_millis(40));
        let send = |v: &[INPUT]| { if !v.is_empty() { unsafe { SendInput(v, std::mem::size_of::<INPUT>() as i32); } } };
        let ki = |vk: u16, scan: u16, fl: KEYBD_EVENT_FLAGS| INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(vk), wScan: scan, dwFlags: fl, time: 0, dwExtraInfo: 0 } } };
        let ext = |vk: u32| (0x21..=0x2E).contains(&vk) || [0x5B, 0x5C, 0x6F, 0x90, 0xA3, 0xA5].contains(&vk);
        for st in &m.steps {
            match st {
                Step::Wait(ms) => std::thread::sleep(std::time::Duration::from_millis(*ms)),
                Step::Text(t) => {
                    for ch in t.chars() {
                        let mut v = vec![];
                        if ch == '\n' { v.push(ki(0x0D, 0, KEYBD_EVENT_FLAGS(0))); v.push(ki(0x0D, 0, KEYEVENTF_KEYUP)); }
                        else if ch == '\t' { v.push(ki(0x09, 0, KEYBD_EVENT_FLAGS(0))); v.push(ki(0x09, 0, KEYEVENTF_KEYUP)); }
                        else {
                            let mut b = [0u16; 2];
                            for u in ch.encode_utf16(&mut b).iter() { v.push(ki(0, *u, KEYEVENTF_UNICODE)); v.push(ki(0, *u, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP)); }
                        }
                        send(&v);
                        std::thread::sleep(std::time::Duration::from_millis(4));
                    }
                }
                Step::Keys(k) => {
                    let (mods, key) = match k.rfind('+') { Some(i) if i + 1 < k.len() => (&k[..i], &k[i + 1..]), _ => ("", k.as_str()) };
                    let Some(vk) = vk_of(key) else { continue };
                    let mvk: Vec<u32> = mods.split('+').filter_map(|m| match m { "Ctrl" => Some(0xA2), "Alt" => Some(0xA4), "Shift" => Some(0xA0), "Win" => Some(0x5B), _ => None }).collect();
                    let mut v = vec![];
                    let k1 = |vk: u32, up: bool| { let scan = unsafe { MapVirtualKeyW(vk, MAPVK_VK_TO_VSC) } as u16; let mut f = if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) }; if ext(vk) { f |= KEYEVENTF_EXTENDEDKEY; } ki(vk as u16, scan, f) };
                    for m in &mvk { v.push(k1(*m, false)); }
                    v.push(k1(vk, false)); v.push(k1(vk, true));
                    for m in mvk.iter().rev() { v.push(k1(*m, true)); }
                    send(&v);
                    std::thread::sleep(std::time::Duration::from_millis(30));
                }
            }
        }
        PLAYING.store(false, std::sync::atomic::Ordering::SeqCst);
    });
}

/// the game being played now, for the Keybind helper: games in the book's library that run,
/// and games added here in Keybinds whose program runs from their folder
#[tauri::command]
pub async fn kb_playing() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        let mut out: Vec<Value> = vec![];
        let gk = crate::gamekeys::gk_list();
        let gk = gk.as_array().cloned().unwrap_or_default();
        let norm = |s: &str| s.chars().filter(|c| c.is_alphanumeric()).collect::<String>().to_lowercase();
        for r in crate::games::running_now() {
            let id = gk.iter().find(|g| { let a = norm(g["name"].as_str().unwrap_or("")); let b = norm(&r.name); !a.is_empty() && (a.contains(&b) || b.contains(&a)) }).and_then(|g| g["id"].as_str().map(String::from));
            out.push(json!({ "name": r.name, "gk": id }));
        }
        let Ok(mut sys) = sysinfo::System::new() else { return json!(out) };
        sys.refresh_processes_specifics(sysinfo::ProcessesToUpdate::All, true, sysinfo::ProcessRefreshKind::nothing().with_exe(sysinfo::UpdateKind::OnlyIfNotSet));
        let exes: Vec<String> = sys.processes().values().filter_map(|p| p.exe().map(|e| e.display().to_string().to_lowercase())).collect();
        for g in &gk {
            let folder = g["folder"].as_str().unwrap_or("").to_lowercase();
            if folder.len() < 4 || out.iter().any(|o| o["gk"] == g["id"]) { continue; }
            if exes.iter().any(|e| e.starts_with(&format!("{}\\", folder.trim_end_matches('\\')))) { out.push(json!({ "name": g["name"], "gk": g["id"] })); }
        }
        json!(out)
    }).await.unwrap_or(json!([]))
}
