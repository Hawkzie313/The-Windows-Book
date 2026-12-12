//! Runs a PowerShell script and reads back the JSON it writes. (Rust port of runPS in tweaks.js)
//!
//! The script is written to a private temp folder ONCE; the small launcher checks its
//! SHA-256 fingerprint and only then runs it, so nothing can swap the script between
//! writing and running. `elevated` asks Windows for admin (the UAC prompt).

use crate::util;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::path::PathBuf;
use std::time::Duration;

fn make_temp_dir() -> Option<PathBuf> {
    let base = std::env::temp_dir();
    for i in 0..20u32 {
        let tag = format!("twb-{}-{}-{i}", std::process::id(), util::now_ms());
        let d = base.join(tag);
        if std::fs::create_dir(&d).is_ok() {
            return Some(d); // create_dir fails if it exists: the folder is ours alone
        }
    }
    None
}

fn read_json(p: &PathBuf) -> Option<Value> {
    let s = std::fs::read_to_string(p).ok()?;
    serde_json::from_str(s.trim_start_matches('\u{feff}')).ok()
}

/// Ok(data written to __OUT__) or Err(message for the page)
pub async fn run_ps(script: &str, elevated: bool) -> Result<Value, String> {
    let dir = make_temp_dir().ok_or("Could not create a temp folder")?;
    let file = dir.join("run.ps1");
    let out = dir.join("out.json");
    let q = |p: &PathBuf| p.display().to_string().replace('\'', "''");
    let body = script.replace("__OUT__", &q(&out));
    let hash: String = Sha256::digest(body.as_bytes()).iter().map(|b| format!("{b:02X}")).collect();
    if std::fs::write(&file, body.as_bytes()).is_err() {
        let _ = std::fs::remove_dir_all(&dir);
        return Err("Could not create a temp folder".into());
    }
    // Plain, readable launcher: no encoded commands, no policy overrides, no hidden Start-Process.
    // (-Command text is not subject to the script execution policy, so nothing has to be bypassed.)
    let stub = format!(
        "$ProgressPreference='SilentlyContinue';$b=[IO.File]::ReadAllBytes('{f}');$h=[BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($b)).Replace('-','');if($h -ne '{hash}'){{exit 97}};& ([ScriptBlock]::Create([Text.Encoding]::UTF8.GetString($b)))",
        f = q(&file)
    );
    let limit = Duration::from_secs(30 * 60);
    // (stderr, error, exit code)
    let res: (String, String, Option<i32>) = if elevated {
        let params = format!("-NoProfile -NonInteractive -Command \"{stub}\"");
        match tauri::async_runtime::spawn_blocking(move || util::run_as_admin("powershell.exe", &params, limit)).await {
            Ok(Ok(code)) => (String::new(), String::new(), code),
            Ok(Err(e)) => (String::new(), e, None),
            Err(e) => (String::new(), e.to_string(), None),
        }
    } else {
        let run = util::hidden_cmd("powershell.exe").args(["-NoProfile", "-NonInteractive", "-Command", &stub]).output();
        match tokio::time::timeout(limit, run).await {
            Ok(Ok(o)) => (String::from_utf8_lossy(&o.stderr).to_string(), String::new(), o.status.code()),
            Ok(Err(e)) => (String::new(), e.to_string(), None),
            Err(_) => (String::new(), "timed out".to_string(), None),
        }
    };
    let data = read_json(&out);
    let _ = std::fs::remove_dir_all(&dir);
    match data {
        Some(d) => Ok(d),
        None => {
            let (stderr, err, exit) = res;
            let stderr = clean_stderr(&stderr);
            let all = format!("{stderr}{err}");
            if all.to_lowercase().contains("cancel") {
                Err("Admin permission was declined, so nothing was changed. Click again and choose Yes in the Windows prompt.".into())
            } else if exit == Some(97) {
                Err("The book’s script was changed on disk before it could run, so it was stopped (antivirus or another program touched it). Try again.".into())
            } else if err == "timed out" {
                Err("This took longer than 30 minutes and was stopped.".into())
            } else if !stderr.trim().is_empty() {
                Err(explain(stderr.trim()))
            } else if !err.is_empty() {
                Err(format!("PowerShell could not be started: {err}. Windows PowerShell may be removed or blocked on this PC."))
            } else {
                Err("Windows PowerShell stopped without giving a reason. This usually means an antivirus or a company policy blocks scripts on this PC.".into())
            }
        }
    }
}

/// pass values to a script safely: they arrive as $A, from JSON in a single-quoted here-string.
/// Nothing in it is run or expanded, and one-line JSON can never contain the closing '@ line.
pub fn arg(o: Value) -> String {
    let j = o.to_string().replace('\u{2028}', "\\u2028").replace('\u{2029}', "\\u2029").replace('\u{85}', "\\u0085");
    format!("$A = @'\n{j}\n'@ | ConvertFrom-Json\n")
}

/// PowerShell's error stream: when it isn't a console, PowerShell writes it as CLIXML
/// (with "Preparing modules for first use" progress records). Keep only the real error text.
pub fn clean_stderr(s: &str) -> String {
    if !s.trim_start().starts_with("#< CLIXML") { return s.trim().to_string(); }
    static ERR: once_cell::sync::Lazy<regex::Regex> = once_cell::sync::Lazy::new(|| regex::Regex::new(r#"(?s)<S S="Error">(.*?)</S>"#).unwrap());
    let mut out = String::new();
    for c in ERR.captures_iter(s) { out.push_str(&c[1]); }
    let out = out.replace("_x000D__x000A_", "\n").replace("_x000A_", "\n").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&");
    out.lines().map(str::trim_end).filter(|l| !l.trim().is_empty()).collect::<Vec<_>>().join("\n")
}

/// a Windows / PowerShell error in plain words, with what to do about it
pub fn explain(msg: &str) -> String {
    let m = msg.trim();
    let l = m.to_lowercase();
    let first = m.lines().find(|x| !x.trim().is_empty() && !x.trim_start().starts_with("At line") && !x.trim_start().starts_with('+')).unwrap_or(m).trim();
    let short: String = first.chars().take(220).collect();
    if l.contains("software\\policies") && (l.contains("denied") || l.contains("unauthorized")) {
        return "Windows only lets an administrator change this policy setting. Accept the admin prompt when it appears, or ask whoever manages this PC.".into();
    }
    if l.contains("is denied") || l.contains("access denied") || l.contains("unauthorizedaccess") || l.contains("access to the path") || l.contains("requested registry access is not allowed") {
        return format!("Windows refused access: only an administrator (or the program that owns it) may change this. Accept the admin prompt, or ask whoever manages this PC. ({short})");
    }
    if l.contains("is disabled on this system") || l.contains("execution policy") || l.contains("constrainedlanguage") || l.contains("blocked by group policy") || l.contains("applocker") {
        return "A policy on this PC blocks PowerShell scripts (company PC, AppLocker or an antivirus), so the book can’t change this here.".into();
    }
    if l.contains("add-type") || l.contains("cannot add type") || l.contains("compiler") {
        return format!("Windows couldn’t prepare a small helper needed for this (the .NET compiler is missing or blocked). ({short})");
    }
    if l.contains("not recognized as the name of a cmdlet") || l.contains("is not recognized as") {
        return format!("This Windows version doesn’t have the tool needed for this (often Windows N/LTSC editions or a trimmed Windows). ({short})");
    }
    if l.contains("0x80070422") || l.contains("service cannot be started") || l.contains("service is disabled") {
        return format!("A Windows service this needs is turned off. ({short})");
    }
    if short.is_empty() { "Windows reported an error without details.".into() } else { short }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn args_arrive_intact() {
        let v = serde_json::json!({ "t": "a'b \"c\" $(x) `n\n'@\r\n@'\u{2028}é", "n": [1, 2] });
        let script = format!("{}@{{ t = $A.t; n = $A.n.Count }} | ConvertTo-Json | Set-Content -Encoding utf8 '__OUT__'", super::arg(v.clone()));
        let r = tauri::async_runtime::block_on(super::run_ps(&script, false)).unwrap();
        assert_eq!(r["t"], v["t"]);
        assert_eq!(r["n"], 2);
    }
    #[test]
    fn runs_plain_script() {
        let r = tauri::async_runtime::block_on(super::run_ps("$x = 'it''s ok'; @{ v = $x; n = 3 } | ConvertTo-Json | Set-Content -Encoding utf8 '__OUT__'", false)).unwrap();
        assert_eq!(r["v"], "it's ok");
        assert_eq!(r["n"], 3);
        let e = tauri::async_runtime::block_on(super::run_ps("throw 'nope'", false)).unwrap_err();
        assert!(e.contains("nope"), "{e}");
    }
    #[test]
    fn errors_are_readable() {
        let x = r#"#< CLIXML
<Objs Version="1.1.0.1" xmlns="http://schemas.microsoft.com/powershell/2004/04"><Obj S="progress" RefId="0"><TN RefId="0"><T>System.Management.Automation.PSCustomObject</T><T>System.Object</T></TN><MS><I64 N="SourceId">1</I64><PR N="Record"><AV>Preparing modules for first use.</AV><AI>0</AI></PR></MS></Obj><S S="Error">Exception calling "GetCount": "Object reference not set"_x000D__x000A_</S><S S="Error">At line:1 char:5_x000D__x000A_</S></Objs>"#;
        let c = clean_stderr(x);
        assert!(c.starts_with("Exception calling \"GetCount\""));
        assert!(!c.contains("CLIXML"));
        assert!(explain(&c).starts_with("Exception calling"));
        assert!(explain(r"Access to the registry key 'HKEY_CURRENT_USER\Software\Policies\Microsoft\Windows\Explorer' is denied.").contains("administrator"));
        assert_eq!(clean_stderr("#< CLIXML\n<Objs><Obj S=\"progress\"></Obj></Objs>"), "");
    }
}
