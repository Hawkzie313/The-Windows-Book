//! Weather from Open-Meteo (free, no account, no key). (Rust port of weather.js)
//! You type your town once (no GPS). Only the town's coordinates are sent.
//! Cached for 30 minutes, and kept for offline use.

use crate::util::{self, cut};
use once_cell::sync::Lazy;
use serde_json::{json, Value};
use std::sync::Mutex;

static STORE: Lazy<Mutex<Value>> = Lazy::new(|| {
    let mut s = json!({ "place": null, "unit": "C", "data": null });
    if let Some(Value::Object(m)) = std::fs::read_to_string(util::data_file("weather.json")).ok().and_then(|x| serde_json::from_str(&x).ok()) {
        for (k, v) in m { s[k] = v; }
    }
    Mutex::new(s)
});
fn save(s: &Value) {
    let _ = util::write_atomic(&util::data_file("weather.json"), s.to_string().as_bytes());
}
fn num(v: &Value) -> Value {
    v.as_f64().filter(|f| f.is_finite()).map(|f| json!(f)).unwrap_or(Value::Null)
}
fn in_range(v: &Value, lo: f64, hi: f64) -> Option<f64> {
    v.as_f64().filter(|f| f.is_finite() && *f >= lo && *f <= hi)
}
fn round4(f: f64) -> f64 {
    (f * 10000.0).round() / 10000.0
}

pub fn clean_place(p: &Value) -> Option<Value> {
    let (lat, lon) = (in_range(&p["lat"], -90.0, 90.0)?, in_range(&p["lon"], -180.0, 180.0)?);
    let name = cut(&p["name"], 80).trim().to_string();
    if name.is_empty() { return None; }
    Some(json!({ "name": name, "region": cut(&p["region"], 80), "country": cut(&p["country"], 60), "lat": round4(lat), "lon": round4(lon) }))
}

async fn fetch(lat: f64, lon: f64) -> Result<Value, String> {
    let u = format!("https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}\
&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m,is_day\
&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset\
&timezone=auto&forecast_days=5&wind_speed_unit=ms");
    let j = util::get_json(&u, 256 * 1024).await?;
    let (c, d) = (&j["current"], &j["daily"]);
    let at = |k: &str, i: usize| d[k].get(i).cloned().unwrap_or(Value::Null);
    let days: Vec<Value> = d["time"].as_array().map(|a| a.iter().take(5).enumerate().map(|(i, date)| json!({
        "date": cut(date, 10), "code": num(&at("weather_code", i)), "hi": num(&at("temperature_2m_max", i)), "lo": num(&at("temperature_2m_min", i)),
        "rain": num(&at("precipitation_probability_max", i)), "sunrise": cut(&at("sunrise", i), 16), "sunset": cut(&at("sunset", i), 16)
    })).collect()).unwrap_or_default();
    Ok(json!({
        "at": util::now_ms(),
        "now": { "t": num(&c["temperature_2m"]), "feels": num(&c["apparent_temperature"]), "code": num(&c["weather_code"]), "wind": num(&c["wind_speed_10m"]),
                 "hum": num(&c["relative_humidity_2m"]), "day": c["is_day"].as_f64() != Some(0.0) },
        "days": days
    }))
}

#[tauri::command]
pub async fn weather_get(force: Option<bool>) -> Result<Value, String> {
    let _g = util::single("weather")?;
    let s = STORE.lock().map_err(|_| "Busy")?.clone();
    let Some(place) = s["place"].as_object().cloned() else { return Ok(json!({ "place": null, "unit": s["unit"] })) };
    let (lat, lon) = (place["lat"].as_f64().unwrap_or(0.0), place["lon"].as_f64().unwrap_or(0.0));
    let key = format!("{lat},{lon}");
    let same = s["data"]["key"].as_str() == Some(key.as_str());
    let age = util::now_ms() as f64 - s["data"]["at"].as_f64().unwrap_or(0.0);
    if same && age < 30.0 * 60000.0 && force != Some(true) {
        return Ok(json!({ "place": place, "unit": s["unit"], "data": s["data"] }));
    }
    match fetch(lat, lon).await {
        Ok(mut d) => {
            d["key"] = json!(key);
            let mut st = STORE.lock().map_err(|_| "Busy")?;
            st["data"] = d.clone();
            save(&st);
            Ok(json!({ "place": place, "unit": st["unit"], "data": d }))
        }
        Err(_) => Ok(json!({ "place": place, "unit": s["unit"], "data": if same { s["data"].clone() } else { Value::Null }, "offline": true, "error": "No connection to the weather service" })),
    }
}

#[tauri::command]
pub async fn weather_search(q: Value) -> Result<Value, String> {
    let q = q.as_str().filter(|x| x.chars().count() <= 80).map(str::trim).unwrap_or("");
    if q.is_empty() { return Ok(json!([])); }
    let _g = util::single("weather-search")?;
    let u = format!("https://geocoding-api.open-meteo.com/v1/search?name={}&count=6&language=en&format=json",
        url::form_urlencoded::byte_serialize(q.as_bytes()).collect::<String>());
    match util::get_json(&u, 256 * 1024).await {
        Ok(j) => Ok(Value::Array(j["results"].as_array().map(|a| a.iter().filter_map(|r| clean_place(&json!({
            "name": r["name"], "region": r["admin1"], "country": r["country"], "lat": r["latitude"], "lon": r["longitude"]
        }))).collect()).unwrap_or_default())),
        Err(_) => Ok(json!({ "error": "Could not search right now" })),
    }
}

#[tauri::command]
pub fn weather_set(p: Option<Value>, unit: Option<Value>) -> Result<Value, String> {
    let mut st = STORE.lock().map_err(|_| "Busy")?;
    if let Some(p) = p.filter(|p| !p.is_null()) {
        st["place"] = clean_place(&p).ok_or("Invalid place")?;
        st["data"] = Value::Null;
    }
    if let Some(u) = unit.as_ref().and_then(Value::as_str).filter(|u| *u == "C" || *u == "F") { st["unit"] = json!(u); }
    save(&st);
    Ok(json!({ "place": st["place"], "unit": st["unit"] }))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn places() {
        assert!(clean_place(&json!({ "name": "Oslo", "lat": 59.91, "lon": 10.75 })).is_some());
        assert!(clean_place(&json!({ "name": "", "lat": 1, "lon": 1 })).is_none());
        assert!(clean_place(&json!({ "name": "X", "lat": 91, "lon": 1 })).is_none());
        assert!(clean_place(&json!({ "name": "X", "lat": "1", "lon": 1 })).is_none());
    }
}
