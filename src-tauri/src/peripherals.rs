//! What is plugged into this PC: keyboards, mice, headsets, microphones, webcams, controllers,
//! wireless receivers and sound cards, as Windows sees them (Plug and Play, this PC only).
//! One entry per physical device: its interfaces (a mouse's extra "keyboard" for its buttons, a
//! headset's game and chat sound) are grouped by their USB vendor and product number.
//! Used by Hardware › Drivers and by Keybinds (to find your keyboard).
use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{json, Value};
use std::collections::BTreeMap;

/// USB vendor numbers of the makers people plug in
pub fn maker_of(vid: &str) -> &'static str {
    match vid.to_ascii_uppercase().as_str() {
        "046D" => "Logitech", "1532" => "Razer", "1B1C" => "Corsair", "1038" => "SteelSeries", "0951" | "03F0" => "HyperX", "0B05" => "ASUS",
        "1E7D" => "ROCCAT", "31E3" => "Wooting", "3434" => "Keychron", "145F" => "Trust", "0FD9" => "Elgato", "1235" => "Focusrite", "19F7" => "RØDE",
        "14ED" => "Shure", "041E" => "Creative", "1395" => "EPOS", "0B0E" => "Jabra", "045E" => "Microsoft", "054C" => "Sony", "057E" => "Nintendo",
        "2DC8" => "8BitDo", "044F" => "Thrustmaster", "0EB7" => "Fanatec", "10F5" | "1BAD" => "Turtle Beach", "1E71" => "NZXT", "3367" => "Endgame Gear",
        "1EA7" => "Sharkoon", "2516" => "Cooler Master", "0E6F" => "PDP", "0F0D" => "HORI", "24AE" => "Rapoo", "1A2C" => "China Resource", "04F2" => "Chicony",
        "05AC" => "Apple", "17EF" => "Lenovo", "413C" => "Dell", "0D8C" => "C-Media", "0BDA" => "Realtek", "8087" => "Intel", "0A12" => "Bluetooth",
        "258A" => "SinoWealth", "320F" => "Evision", "0C45" => "Microdia", "1D6B" => "Linux Foundation", "04D9" => "Holtek", "3554" => "Pulsar", "373B" => "Lamzu",
        "0738" => "Mad Catz", "1A7C" => "Evoluent", "2F68" => "Hoksi", "05E3" => "Genesys", "0B95" => "ASIX", "0CF3" => "Qualcomm", "0489" => "Foxconn",
        "1050" => "Yubico", "28DE" => "Valve", "2833" => "Oculus", "0E8D" => "MediaTek", "0A5C" => "Broadcom", "2B89" => "Audeze", "2752" => "Fifine",
        "2972" => "FiiO", "30BE" => "Schiit", "1397" => "Behringer", "0499" => "Yamaha", "0582" => "Roland", "07FD" => "MOTU", "2708" => "Audient",
        "1852" => "Blue", "B58E" => "Blue", "0909" => "Audio-Technica", "0D8D" => "Logitech", "2EA8" => "Ducky", "04B4" => "Cypress", "1C4F" => "SiGma",
        _ => "",
    }
}
/// makers whose name says nothing to people (chip makers, generic parts): not shown as the maker
fn quiet_maker(m: &str) -> bool {
    ["SinoWealth", "Evision", "China Resource", "Chicony", "C-Media", "Realtek", "Intel", "Bluetooth", "Microdia", "Linux Foundation", "Holtek", "Genesys", "ASIX", "Qualcomm", "Foxconn", "MediaTek", "Broadcom", "Cypress", "SiGma"].contains(&m)
}

#[derive(Default, Debug)]
struct Dev { classes: Vec<String>, names: Vec<String>, bus: Vec<String>, mfr: String, usb: bool, virt: bool }

static GENERIC: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^(hid[- ]|usb (input|composite|audio) device|hid-compliant|hid keyboard|usb receiver$|usb device$|wireless receiver$|usb root hub|generic|composite|standard|microsoft (usb|hid)|sound blaster$)").unwrap());
static VIRTUAL: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)virtual|voicemeeter|vb-audio|steam streaming|nahimic|oculus|\bndi\b|animaze|\bobs\b|xsplit|snap camera|nvidia broadcast|krisp|voicemod|sonar|wave link|remote audio|parsec|vigem|vjoy|droidcam|ivcam|epoccam").unwrap());
static HDMI_AUDIO: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)(nvidia|amd|ati) high definition audio|nvidia virtual audio|intel\(r\) display audio|amd streaming audio").unwrap());

/// what kind of device, from its names and the Windows classes of its interfaces
fn kind_of(names: &str, classes: &[String], usb: bool) -> (&'static str, &'static str) {
    let n = names.to_lowercase();
    let has = |c: &str| classes.iter().any(|x| x.eq_ignore_ascii_case(c));
    let rx = |p: &str| Regex::new(p).map(|r| r.is_match(&n)).unwrap_or(false);
    if rx(r"led controller|rgb controller|\baura\b|lighting node|argb|fan controller|commander (core|pro)|icue link|smart device") { return ("lighting", "Lighting & fans"); }
    if has("XnaComposite") || has("XboxComposite") || rx(r"controller|gamepad|dualsense|dualshock|joystick|hotas|racing wheel|\bwheel base|pedals|joy-con|8bitdo|flight stick|arcade stick") { return ("controller", "Controller"); }
    if rx(r"webcam|\bcamera|\bcam\b|facecam|streamcam|kiyo|\bbrio\b|c9[0-9]{2}\b|c6[0-9]{2}\b") || has("Camera") || has("Image") { return ("webcam", "Webcam"); }
    if rx(r"headset|headphone|earbud|arctis|\bcloud (ii|iii|alpha|flight|stinger|mix|core)|kraken|blackshark|barracuda|virtuoso|\bvoid\b|astro a|stealth|recon|\bnari\b|hammerhead|g pro x|\bg[0-9]{3}\b.*head|maxwell|nova pro") { return ("headset", "Headset"); }
    if rx(r"scarlett|focusrite|audient|\bmotu\b|\buniversal audio|\binterface\b|goxlr|rodecaster|\bxlr\b") { return ("sound", "Audio interface"); }
    if rx(r"microphone|\bmic\b|yeti|seiren|quadcast|\bwave[: ]?[0-9]|podmic|nt-usb|procast|snowball|solocast|at2020|\bmv[0-9]|xm8500|ampligame|fifine") { return ("mic", "Microphone"); }
    if rx(r"receiver|unifying|lightspeed|dongle|slipstream|hyperspeed|bolt receiver") { return ("receiver", if has("Mouse") { "Wireless mouse" } else { "Wireless receiver" }); }
    if rx(r"keyboard|keypad|huntsman|blackwidow|ornata|cynosa|\bapex\b|alloy|wooting|keychron|ducky|\btkl\b|\bk[0-9]{2}\b|\bg(9|8|7|6|5)1[0-9]\b|\bg213\b|magic keyboard") { return ("keyboard", "Keyboard"); }
    if rx(r"mouse|viper|deathadder|basilisk|\bnaga\b|orochi|\brival\b|aerox|\bprime\b|pulsefire|superlight|\bg(30[0-9]|40[0-9]|50[0-9]|70[0-9]|90[0-9]|20[0-9]|pro wireless)\b|model [odi]\b|\bxm[0-9]\b|\bop1\b|trackball") { return ("mouse", "Mouse"); }
    if has("MEDIA") { return if usb { ("sound", "USB sound") } else { ("sound", "Sound card") }; }
    let (k, m) = (classes.iter().filter(|c| c.eq_ignore_ascii_case("Keyboard")).count(), classes.iter().filter(|c| c.eq_ignore_ascii_case("Mouse")).count());
    if m > 0 && k == 0 { return ("mouse", "Mouse"); }
    if k > 0 && m == 0 { return ("keyboard", "Keyboard"); }
    if k > 0 && m > 0 { return ("input", "Keyboard / mouse"); }
    ("", "")
}

/// turns Windows' list (one row per interface) into one entry per device
fn sort(rows: &[Value]) -> Vec<Value> {
    static VP: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)VID_([0-9A-F]{4})&PID_([0-9A-F]{4})").unwrap());
    static VP2: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)_VID&[0-9]{2}([0-9A-F]{4})_PID&([0-9A-F]{4})").unwrap()); // Bluetooth LE / HID over BT
    let mut by: BTreeMap<String, Dev> = BTreeMap::new();
    for r in rows {
        let s = |k: &str| r[k].as_str().unwrap_or("").trim().to_string();
        let (id, class, name, bus) = (s("id"), s("c"), s("n"), s("bus"));
        if id.starts_with("ROOT\\") || id.starts_with("SWD\\") { continue; }
        let key = if let Some(c) = VP.captures(&id).or_else(|| VP2.captures(&id)) { format!("{}:{}", c[1].to_uppercase(), c[2].to_uppercase()) }
            else if class.eq_ignore_ascii_case("MEDIA") && !HDMI_AUDIO.is_match(&name) && id.starts_with("HDAUDIO\\") { format!("pci:{name}") }
            else if (class.eq_ignore_ascii_case("Camera") || class.eq_ignore_ascii_case("Image")) && !name.is_empty() { format!("cam:{name}") }
            else { continue };
        let d = by.entry(key.clone()).or_default();
        d.usb |= !key.starts_with("pci:") && !key.starts_with("cam:");
        // a virtual device (G HUB's virtual keyboard, a virtual camera…): all its parts are left out
        d.virt |= VIRTUAL.is_match(&name) || VIRTUAL.is_match(&bus);
        if !class.is_empty() { d.classes.push(class); }
        if !name.is_empty() && !GENERIC.is_match(&name) && !d.names.contains(&name) { d.names.push(name); }
        if !bus.is_empty() && !GENERIC.is_match(&bus) && !d.bus.contains(&bus) { d.bus.push(bus); }
        let m = s("m");
        if d.mfr.is_empty() && !m.is_empty() && !m.starts_with('(') && !m.eq_ignore_ascii_case("Microsoft") && !m.to_lowercase().contains("standard") { d.mfr = m; }
    }
    let mut out = vec![];
    for (key, d) in by {
        let wanted = ["Keyboard", "Mouse", "MEDIA", "Camera", "Image", "XnaComposite", "XboxComposite", "HIDClass"];
        if d.virt || !d.classes.iter().any(|c| wanted.iter().any(|w| c.eq_ignore_ascii_case(w))) { continue; }
        // the device's own name (what it tells the USB bus), else Windows' name for one of its parts
        let best = if key.starts_with("pci:") { d.names.first().or(d.bus.first()) } else { d.bus.first().or(d.names.first()) }.cloned().unwrap_or_default();
        let all = format!("{} {}", d.bus.join(" "), d.names.join(" "));
        let (kind, label) = kind_of(&all, &d.classes, d.usb);
        if kind.is_empty() { continue; }
        let (vid, pid) = key.split_once(':').filter(|(a, _)| a.len() == 4).map(|(a, b)| (a.to_string(), b.to_string())).unwrap_or_default();
        let mut maker = maker_of(&vid).to_string();
        if maker.is_empty() || quiet_maker(&maker) {
            // the brand in the name, or what the driver says
            maker = ["Logitech", "Razer", "Corsair", "SteelSeries", "HyperX", "ASUS", "Trust", "Creative", "Realtek", "Sennheiser", "Sony", "Microsoft", "Xbox", "Elgato", "Blue", "Audio-Technica", "Turtle Beach", "Jabra"]
                .iter().find(|b| all.to_lowercase().contains(&b.to_lowercase())).map(|b| b.to_string())
                .unwrap_or_else(|| if quiet_maker(&maker) && d.mfr.is_empty() { String::new() } else if d.mfr.is_empty() { maker.clone() } else { d.mfr.clone() });
        }
        let mut name = if !best.is_empty() { best } else if maker.is_empty() { format!("USB {}", label.to_lowercase()) } else { format!("{maker} {}", label.to_lowercase()) };
        if !maker.is_empty() && !name.to_lowercase().contains(&maker.to_lowercase().replace('ø', "o")) && !name.to_lowercase().contains(&maker.to_lowercase()) { name = format!("{maker} {name}"); }
        if name.is_empty() { continue; }
        out.push(json!({ "kind": kind, "label": label, "name": name.chars().take(100).collect::<String>(), "maker": maker, "vid": vid, "pid": pid, "usb": d.usb }));
    }
    // one device with two USB numbers (a microphone's sound and its lights): shown once
    let mut seen = std::collections::HashSet::new();
    out.retain(|x| seen.insert(format!("{}|{}", x["kind"], x["name"].as_str().unwrap_or("").to_lowercase())));
    let order = ["keyboard", "mouse", "input", "receiver", "headset", "mic", "webcam", "controller", "sound", "lighting"];
    out.sort_by_key(|x| order.iter().position(|k| Some(*k) == x["kind"].as_str()).unwrap_or(99));
    out.truncate(40);
    out
}

pub async fn list() -> Result<Vec<Value>, String> {
    let script = r#"$cls = 'Keyboard','Mouse','MEDIA','Camera','Image','HIDClass','XnaComposite','XboxComposite','USB'
$devs = @(Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $cls -contains $_.Class })
$ids = @($devs | ForEach-Object { $_.InstanceId })
$desc = @{}
if ($ids.Count) { foreach ($p in @(Get-PnpDeviceProperty -InstanceId $ids -KeyName 'DEVPKEY_Device_BusReportedDeviceDesc' -ErrorAction SilentlyContinue)) { if ($p.Data) { $desc[$p.InstanceId] = "$($p.Data)" } } }
$o = foreach ($d in $devs) { [pscustomobject]@{ id = "$($d.InstanceId)"; c = "$($d.Class)"; n = "$($d.FriendlyName)"; bus = "$($desc[$d.InstanceId])"; m = "$($d.Manufacturer)" } }
@{ list = @($o) } | ConvertTo-Json -Depth 3 -Compress | Out-File -Encoding utf8 '__OUT__'"#;
    let v = crate::ps::run_ps(script, false).await.map_err(|e| crate::ps::explain(&e))?;
    let rows = v["list"].as_array().cloned().unwrap_or_default();
    Ok(sort(&rows))
}

#[tauri::command]
pub async fn drv_peripherals() -> Result<Value, String> {
    Ok(json!({ "list": list().await? }))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn row(id: &str, c: &str, n: &str, bus: &str) -> Value { json!({ "id": id, "c": c, "n": n, "bus": bus, "m": "" }) }
    #[test]
    fn one_entry_per_device() {
        let rows = vec![
            // a Logitech mouse: a mouse and a keyboard interface (its extra buttons)
            row(r"HID\VID_046D&PID_C08B&MI_00\7&1", "Mouse", "HID-compliant mouse", ""),
            row(r"HID\VID_046D&PID_C08B&MI_01&COL01\7&2", "Keyboard", "HID Keyboard Device", ""),
            row(r"USB\VID_046D&PID_C08B\123", "USB", "USB Composite Device", "G502 HERO Gaming Mouse"),
            // a SteelSeries headset: game and chat sound
            row(r"USB\VID_1038&PID_12AD&MI_00\8", "MEDIA", "Arctis 7 Game", "SteelSeries Arctis 7"),
            row(r"USB\VID_1038&PID_12AD&MI_01\8", "MEDIA", "Arctis 7 Chat", ""),
            // a plain keyboard with only Windows' names
            row(r"HID\VID_258A&PID_0049&MI_00\9", "Keyboard", "HID Keyboard Device", ""),
            // the motherboard's sound and the graphics card's HDMI sound (left out)
            row(r"HDAUDIO\FUNC_01&VEN_10EC&DEV_0897\4", "MEDIA", "Realtek(R) Audio", ""),
            row(r"HDAUDIO\FUNC_01&VEN_10DE&DEV_00A3\4", "MEDIA", "NVIDIA High Definition Audio", ""),
            // a webcam, a virtual camera (left out) and an Xbox controller
            row(r"USB\VID_145F&PID_02A0&MI_00\5", "Camera", "Trust QHD Webcam", ""),
            row(r"ROOT\IMAGE\0000", "Camera", "Animaze Virtual Camera", ""),
            row(r"USB\VID_045E&PID_0B12\6", "XboxComposite", "Xbox Controller", ""),
            // a USB hub: not a device people care about
            row(r"USB\VID_05E3&PID_0610\1", "USB", "Generic USB Hub", ""),
        ];
        let l = sort(&rows);
        let names: Vec<String> = l.iter().map(|x| format!("{}={}", x["kind"].as_str().unwrap(), x["name"].as_str().unwrap())).collect();
        assert_eq!(names, vec!["keyboard=USB keyboard", "mouse=Logitech G502 HERO Gaming Mouse", "headset=SteelSeries Arctis 7", "webcam=Trust QHD Webcam", "controller=Microsoft Xbox Controller", "sound=Realtek(R) Audio"]);
        assert_eq!(l[1]["vid"], "046D");
    }
}

#[cfg(test)]
mod live {
    /// cargo test --lib peripherals::live -- --ignored --nocapture
    #[test]
    #[ignore]
    fn this_pc() {
        let rt = tokio::runtime::Runtime::new().unwrap();
        for d in rt.block_on(super::list()).unwrap() { println!("{d}"); }
    }
}
