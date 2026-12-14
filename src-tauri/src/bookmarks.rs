//! Handy Links › Import bookmarks: the bookmarks of the browsers on this PC, read straight from their files.
//!
//! Chrome, Edge, Brave, Vivaldi, Opera / Opera GX and Chromium keep them in a "Bookmarks" file (JSON) in
//! every profile. Firefox and other browsers can export an HTML bookmarks file (the standard Netscape format),
//! which is read too. Only web addresses (http / https) are passed on; nothing is changed in the browsers.
//! The page sorts them into the Handy Links sections (menu7.js).

use crate::util;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

const MAX_ITEMS: usize = 20_000;
const MAX_FILE: u64 = 40 * 1024 * 1024;

fn clean(s: &str, n: usize) -> String {
    s.chars().filter(|c| !c.is_control()).take(n).collect::<String>().trim().to_string()
}
fn web(u: &str) -> bool {
    let l = u.to_ascii_lowercase();
    (l.starts_with("https://") || l.starts_with("http://")) && u.len() <= 2000 && url::Url::parse(u).is_ok_and(|x| x.host_str().is_some() && x.username().is_empty() && x.password().is_none())
}

/// one Chromium "Bookmarks" file → [{name, url, folder: [..]}]
fn chromium_items(v: &Value) -> Vec<Value> {
    fn walk(n: &Value, path: &mut Vec<String>, out: &mut Vec<Value>, depth: usize) {
        if out.len() >= MAX_ITEMS || depth > 30 { return; }
        match n["type"].as_str() {
            Some("url") => {
                let u = n["url"].as_str().unwrap_or("");
                if web(u) { out.push(json!({ "name": clean(n["name"].as_str().unwrap_or(""), 200), "url": u, "folder": path.clone() })); }
            }
            _ => {
                let pushed = depth > 0 && n["name"].is_string();
                if pushed { path.push(clean(n["name"].as_str().unwrap_or(""), 80)); }
                for c in n["children"].as_array().into_iter().flatten() { walk(c, path, out, depth + 1); }
                if pushed { path.pop(); }
            }
        }
    }
    let mut out = vec![];
    let roots = &v["roots"];
    for (key, label) in [("bookmark_bar", "Bookmarks bar"), ("other", "Other bookmarks"), ("synced", "Mobile bookmarks")] {
        let mut p = vec![label.to_string()];
        for c in roots[key]["children"].as_array().into_iter().flatten() { walk(c, &mut p, &mut out, 1); }
    }
    out
}

/// the Chromium-type browsers and where their profiles are
fn chromium_browsers() -> Vec<(&'static str, PathBuf)> {
    let local = dirs::data_local_dir().unwrap_or_default();
    let roaming = dirs::config_dir().unwrap_or_default();
    vec![
        ("Google Chrome", local.join(r"Google\Chrome\User Data")),
        ("Microsoft Edge", local.join(r"Microsoft\Edge\User Data")),
        ("Brave", local.join(r"BraveSoftware\Brave-Browser\User Data")),
        ("Vivaldi", local.join(r"Vivaldi\User Data")),
        ("Chromium", local.join(r"Chromium\User Data")),
        ("Opera", roaming.join(r"Opera Software\Opera Stable")),
        ("Opera GX", roaming.join(r"Opera Software\Opera GX Stable")),
    ]
}
/// a profile's name as the browser shows it ("Person 1", "Work"…), from "Local State"
fn profile_names(root: &Path) -> serde_json::Map<String, Value> {
    std::fs::read(root.join("Local State")).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .and_then(|v| v["profile"]["info_cache"].as_object().cloned()).unwrap_or_default()
}

fn scan() -> Vec<Value> {
    let mut out = vec![];
    for (browser, root) in chromium_browsers() {
        if !root.is_dir() { continue; }
        // Opera keeps one profile right in its folder; the others have Default, Profile 1, …
        let mut profiles: Vec<(String, PathBuf)> = vec![];
        if root.join("Bookmarks").is_file() { profiles.push((String::new(), root.clone())); }
        let names = profile_names(&root);
        if let Ok(rd) = std::fs::read_dir(&root) {
            for e in rd.flatten().take(200) {
                let n = e.file_name().to_string_lossy().to_string();
                if (n == "Default" || n.starts_with("Profile ")) && e.path().join("Bookmarks").is_file() {
                    let shown = names.get(&n).and_then(|p| p["name"].as_str()).map(String::from).unwrap_or_else(|| n.clone());
                    profiles.push((shown, e.path()));
                }
            }
        }
        for (pname, dir) in profiles {
            let f = dir.join("Bookmarks");
            if std::fs::metadata(&f).map(|m| m.len() > MAX_FILE).unwrap_or(true) { continue; }
            let Some(v) = std::fs::read(&f).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else { continue };
            let items = chromium_items(&v);
            if items.is_empty() { continue; }
            out.push(json!({ "id": format!("{browser}|{pname}"), "browser": browser, "profile": clean(&pname, 60), "items": items }));
        }
    }
    out
}

/// an exported bookmarks file (Netscape HTML: Firefox, Safari, Chrome… all write it)
fn parse_html(t: &str) -> Vec<Value> {
    use once_cell::sync::Lazy;
    static TOK: Lazy<regex::Regex> = Lazy::new(|| regex::Regex::new(r#"(?is)<h3[^>]*>(.*?)</h3>|<a\s[^>]*?href\s*=\s*"([^"]*)"[^>]*>(.*?)</a>|</dl>"#).unwrap());
    let unent = |s: &str| {
        let s = regex::Regex::new(r"<[^>]*>").unwrap().replace_all(s, "");
        s.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace("&#x27;", "'")
    };
    let mut path: Vec<String> = vec![];
    let mut pending: Option<String> = None;   // a folder heading, until its list closes
    let mut stack: Vec<bool> = vec![];        // for each open list: did it come with a folder name
    let mut out = vec![];
    let lower = t.to_lowercase();
    let mut last = 0;
    for m in TOK.captures_iter(t) {
        let whole = m.get(0).unwrap();
        // count the lists that open between the last token and this one
        for _ in lower[last..whole.start()].matches("<dl").take(50) {
            let named = pending.take();
            stack.push(named.is_some());
            if let Some(n) = named { path.push(n); }
        }
        last = whole.end();
        if let Some(h) = m.get(1) { pending = Some(clean(&unent(h.as_str()), 80)); }
        else if let Some(u) = m.get(2) {
            let u = unent(u.as_str());
            if web(&u) && out.len() < MAX_ITEMS { out.push(json!({ "name": clean(&unent(m.get(3).map(|x| x.as_str()).unwrap_or("")), 200), "url": u, "folder": path.clone() })); }
        } else if stack.pop() == Some(true) { path.pop(); }
    }
    out
}

#[tauri::command]
pub async fn bm_scan() -> Value {
    json!({ "browsers": tauri::async_runtime::spawn_blocking(scan).await.unwrap_or_default() })
}

/// From a file…: an exported bookmarks file
#[tauri::command]
pub async fn bm_file(app: AppHandle) -> Result<Value, String> {
    let _g = util::single("dialog")?;
    let d = app.dialog().file().set_title("Bookmarks file exported from your browser").add_filter("Bookmarks (HTML)", &["html", "htm"]);
    let Some(p) = tauri::async_runtime::spawn_blocking(move || d.blocking_pick_file()).await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(Value::Null) };
    let items = tauri::async_runtime::spawn_blocking(move || -> Result<Vec<Value>, String> {
        if std::fs::metadata(&p).map_err(|_| "The file is gone")?.len() > MAX_FILE { return Err("That file is too big".into()); }
        let b = std::fs::read(&p).map_err(|e| e.to_string())?;
        Ok(parse_html(&String::from_utf8_lossy(&b)))
    }).await.map_err(|e| e.to_string())??;
    if items.is_empty() { return Err("No web links were found in that file".into()); }
    Ok(json!({ "id": "file", "browser": "Bookmarks file", "profile": "", "items": items }))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn chromium_file() {
        let v = json!({ "roots": { "bookmark_bar": { "children": [
            { "type": "url", "name": "GitHub", "url": "https://github.com/" },
            { "type": "folder", "name": "Games", "children": [ { "type": "url", "name": "Steam", "url": "https://store.steampowered.com/" },
                { "type": "url", "name": "bad", "url": "javascript:alert(1)" }, { "type": "url", "name": "file", "url": "file:///C:/x" } ] } ] },
            "other": { "children": [] } } });
        let l = chromium_items(&v);
        assert_eq!(l.len(), 2);
        assert_eq!(l[1]["folder"], json!(["Bookmarks bar", "Games"]));
    }
    #[test]
    fn html_file() {
        let t = r#"<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p>
            <DT><H3>Bookmarks Toolbar</H3><DL><p>
              <DT><A HREF="https://www.reddit.com/" ADD_DATE="1">Reddit &amp; co</A>
              <DT><H3>Dev</H3><DL><p><DT><A HREF="https://doc.rust-lang.org/">Rust</A></DL><p>
              <DT><A HREF="https://news.ycombinator.com/">HN</A>
            </DL><p>
            <DT><A HREF="javascript:void(0)">no</A>
            <DT><A HREF="https://example.org/">Top</A></DL>"#;
        let l = parse_html(t);
        assert_eq!(l.len(), 4);
        assert_eq!(l[0]["name"], "Reddit & co");
        assert_eq!(l[0]["folder"], json!(["Bookmarks Toolbar"]));
        assert_eq!(l[1]["folder"], json!(["Bookmarks Toolbar", "Dev"]));
        assert_eq!(l[2]["folder"], json!(["Bookmarks Toolbar"]));
        assert_eq!(l[3]["folder"], json!([]));
    }
    #[test]
    fn only_web_links() {
        assert!(web("https://a.b/c"));
        assert!(!web("https://user:pw@a.b/"));
        assert!(!web("chrome://settings"));
        assert!(!web("ftp://a.b"));
    }
}
