//! Hardware › Your shop: what a shop sells for a part, with prices, inside the book.
//! Shops turn away plain downloads of their pages, so a hidden browser view of the book's own opens the
//! shop's search page like any browser would, reads the products and prices on it (shoplook.js) and closes.
//! Only the shops the book lists are opened, only for the search you click, nothing is signed in or bought.
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

const LABEL: &str = "shoplook";
const JS: &str = include_str!("shoplook.js");
const RESULT_HOST: &str = "twb-shop-result.invalid";
static WAIT: once_cell::sync::Lazy<Mutex<Option<tokio::sync::oneshot::Sender<String>>>> = once_cell::sync::Lazy::new(|| Mutex::new(None));

/// the shops in Hardware's list (and their country sites)
fn shop_ok(u: &url::Url) -> bool {
    if u.scheme() != "https" { return false; }
    let h = u.host_str().unwrap_or("").trim_start_matches("www.").to_ascii_lowercase();
    const HOSTS: &[&str] = &["komplett.no", "komplett.se", "komplett.dk", "prisjakt.no", "prisjakt.nu", "proshop.no", "proshop.dk", "proshop.se", "elkjop.no", "power.no",
        "inet.se", "webhallen.com", "pricerunner.dk", "pricerunner.se", "hintaopas.fi", "verkkokauppa.com", "jimms.fi", "pcpartpicker.com", "uk.pcpartpicker.com", "ca.pcpartpicker.com",
        "au.pcpartpicker.com", "scan.co.uk", "overclockers.co.uk", "amazon.co.uk", "amazon.com", "amazon.ca", "amazon.de", "amazon.nl", "amazon.fr", "amazon.com.au", "newegg.com", "newegg.ca",
        "bestbuy.com", "geizhals.de", "geizhals.at", "mindfactory.de", "tweakers.net", "ldlc.com", "staticice.com.au"];
    HOSTS.iter().any(|x| h == *x)
}
fn data_dir() -> std::path::PathBuf { crate::util::data_dir().join("shopview") }

/// open the shop's search page hidden, read up to 30 products with prices, close it
#[tauri::command]
pub async fn hw_shop_look(app: AppHandle, url: String) -> Result<Value, String> {
    let u: url::Url = url.parse().map_err(|_| "Not a shop address")?;
    if !shop_ok(&u) { return Err("The book only reads the shops in its list".into()); }
    let _g = crate::util::single("shoplook")?;
    if let Some(w) = app.get_webview_window(LABEL) { let _ = w.close(); }
    let (tx, rx) = tokio::sync::oneshot::channel::<String>();
    if let Ok(mut w) = WAIT.lock() { *w = Some(tx); }
    let w = WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::External(u.clone()))
        .visible(false).focused(false).skip_taskbar(true).inner_size(1280.0, 900.0)
        .data_directory(data_dir())
        .initialization_script(JS)
        .on_navigation(|n| {
            if n.host_str() == Some(RESULT_HOST) {
                let data = n.fragment().map(|f| percent_decode(f)).unwrap_or_default();
                if let Some(tx) = WAIT.lock().ok().and_then(|mut w| w.take()) { let _ = tx.send(data); }
                return false;
            }
            // the shop's own pages (a consent step, a redirect to its country site) — nothing else
            n.scheme() == "https" || n.scheme() == "about"
        })
        .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
        .on_download(|_, _| false)
        .build().map_err(|e| e.to_string())?;
    let got = tokio::time::timeout(Duration::from_secs(25), rx).await;
    let _ = w.close();
    let raw = match got { Ok(Ok(s)) => s, _ => return Err("The shop did not answer in time — open it instead".into()) };
    let v: Value = serde_json::from_str(&raw).unwrap_or(json!({ "items": [] }));
    // keep it tidy: names and prices only, links to the same shop
    let items: Vec<Value> = v["items"].as_array().cloned().unwrap_or_default().into_iter().filter_map(|it| {
        let n: String = it["n"].as_str()?.trim().chars().filter(|c| !c.is_control()).take(160).collect();
        let p = it["p"].as_f64().filter(|p| *p > 0.0 && *p < 10_000_000.0)?;
        let link = it["u"].as_str().and_then(|s| s.parse::<url::Url>().ok()).filter(|l| l.scheme() == "https" && l.host_str().map(|h| h.trim_start_matches("www.")) == u.host_str().map(|h| h.trim_start_matches("www."))).map(|l| l.to_string()).unwrap_or_default();
        (n.len() >= 4).then(|| json!({ "n": n, "p": p, "c": it["c"].as_str().unwrap_or("").chars().take(6).collect::<String>(), "u": link, "s": it["s"].as_str().unwrap_or("").chars().take(40).collect::<String>() }))
    }).take(30).collect();
    Ok(json!({ "items": items, "url": u.to_string(), "title": v["title"].as_str().unwrap_or("") }))
}
fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(x) = u8::from_str_radix(&s[i + 1..i + 3], 16) { out.push(x); i += 3; continue; }
        }
        out.push(b[i]); i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn shops() {
        assert!(shop_ok(&"https://www.komplett.no/search?q=x".parse().unwrap()));
        assert!(!shop_ok(&"https://evil.example/search?q=x".parse().unwrap()));
        assert!(!shop_ok(&"http://www.komplett.no/".parse().unwrap()));
        assert_eq!(percent_decode("%7B%22a%22%3A1%7D"), "{\"a\":1}");
    }
}
