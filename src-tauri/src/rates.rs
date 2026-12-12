//! Exchange rates (base EUR), cached so they work offline. (Rust port of the "rates" handler in main.js)

use crate::util;
use serde_json::{json, Map, Value};
use std::time::Duration;

fn clean_rates(r: Option<&Value>) -> Map<String, Value> {
    let mut out = Map::new();
    if let Some(Value::Object(m)) = r {
        for (k, n) in m {
            let ok_key = k.len() == 3 && k.bytes().all(|c| c.is_ascii_uppercase());
            if let Some(f) = n.as_f64() {
                if ok_key && f.is_finite() && f > 0.0 {
                    out.insert(k.clone(), n.clone());
                }
            }
        }
    }
    out
}

/// "2026-12-09" -> ms since 1970 at midnight UTC (what Date.parse gives for a date-only string)
fn parse_date(s: &str) -> Option<i64> {
    let mut it = s.get(..10)?.split('-');
    let (y, m, d): (i64, i64, i64) = (it.next()?.parse().ok()?, it.next()?.parse().ok()?, it.next()?.parse().ok()?);
    // days from civil (Howard Hinnant)
    let y2 = if m <= 2 { y - 1 } else { y };
    let era = if y2 >= 0 { y2 } else { y2 - 399 } / 400;
    let yoe = y2 - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    Some((era * 146097 + doe - 719468) * 86_400_000)
}

async fn get(client: &reqwest::Client, url: &str) -> Result<Value, String> {
    client.get(url).send().await.map_err(|e| e.to_string())?.json().await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn rates(force: Option<bool>) -> Result<Value, String> {
    let _g = util::single("rates")?;
    let cache = util::data_file("rates.json");
    let old: Option<Value> = std::fs::read_to_string(&cache).ok().and_then(|s| serde_json::from_str(&s).ok());
    if let Some(o) = &old {
        let fetched = o.get("fetched").and_then(Value::as_f64).unwrap_or(0.0);
        if force != Some(true) && (util::now_ms() as f64 - fetched) < 3.0 * 3600.0 * 1000.0 {
            return Ok(o.clone());
        }
    }
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .build()
        .map_err(|e| e.to_string())?;
    let fresh: Result<Value, String> = async {
        let er = async {
            let j = get(&client, "https://open.er-api.com/v6/latest/EUR").await?;
            if j.get("result").and_then(Value::as_str) != Some("success") {
                return Err("er-api".to_string());
            }
            let t = j.get("time_last_update_unix").and_then(Value::as_f64).unwrap_or(f64::NAN);
            Ok(json!({ "rates": clean_rates(j.get("rates")), "date": t * 1000.0,
                       "source": "ExchangeRate-API", "url": "https://www.exchangerate-api.com" }))
        }
        .await;
        match er {
            Ok(v) => Ok(v),
            Err(_) => {
                let j = get(&client, "https://api.frankfurter.dev/v1/latest?base=EUR").await?;
                let mut r = Map::new();
                r.insert("EUR".into(), json!(1));
                r.extend(clean_rates(j.get("rates")));
                let date = j.get("date").and_then(Value::as_str).and_then(parse_date);
                Ok(json!({ "rates": r, "date": date, "source": "European Central Bank (Frankfurter)", "url": "https://frankfurter.dev" }))
            }
        }
    }
    .await;
    match fresh {
        Ok(mut out) => {
            out["fetched"] = json!(util::now_ms());
            let _ = std::fs::write(&cache, out.to_string());
            Ok(out)
        }
        Err(e) => match old {
            Some(mut o) => {
                o["offline"] = json!(true);
                Ok(o)
            }
            None => Err(e),
        },
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn date() {
        assert_eq!(super::parse_date("1970-01-01"), Some(0));
        assert_eq!(super::parse_date("2026-12-09"), Some(1_796_774_400_000));
    }
}
