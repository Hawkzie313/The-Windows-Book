//! Small copies of game covers. A cover box is about 110–200 points wide, but Steam's covers are 600×900 and
//! downloaded ones can be 1200×1600 or more: the page would keep every one of them in memory at full size.
//! The first time a cover is shown, a copy at COVER_W wide is made and kept in the book's data folder
//! (cover-thumbs\); after that only the small copy is read. Same size on screen, a quarter of the memory or less.
use crate::util;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};

/// wide enough to stay sharp on the biggest cover box at 150 % Windows scaling
pub const COVER_W: u32 = 300;
const MAX_SOURCE: u64 = 16 * 1024 * 1024;

fn folder() -> PathBuf { let d = util::data_dir().join("cover-thumbs"); let _ = std::fs::create_dir_all(&d); d }

/// the small copy's name: from the source file's path, size and time, so a changed cover gets a new copy
fn key(src: &Path, meta: &std::fs::Metadata) -> String {
    let mut h = std::collections::hash_map::DefaultHasher::new();
    src.to_string_lossy().to_lowercase().hash(&mut h);
    meta.len().hash(&mut h);
    meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).hash(&mut h);
    COVER_W.hash(&mut h);
    format!("{:016x}", h.finish())
}

/// the small copy of this cover (made now if needed) and its type; None: show the original (already small, or not a picture)
pub fn cover(src: &Path) -> Option<(PathBuf, &'static str)> {
    let meta = std::fs::metadata(src).ok()?;
    if !meta.is_file() || meta.len() > MAX_SOURCE { return None; }
    let k = key(src, &meta);
    let dir = folder();
    for (ext, mime) in [("jpg", "image/jpeg"), ("png", "image/png")] {
        let f = dir.join(format!("{k}.{ext}"));
        if f.is_file() { return Some((f, mime)); }
    }
    let bytes = std::fs::read(src).ok()?;
    let img = image::load_from_memory(&bytes).ok()?;
    if img.width() <= COVER_W { return None; }
    let h = ((img.height() as u64 * COVER_W as u64) / img.width().max(1) as u64).max(1) as u32;
    let small = img.resize_exact(COVER_W, h, image::imageops::FilterType::CatmullRom);
    let mut out = Vec::new();
    // pictures with see-through parts stay PNG, everything else becomes a good JPEG
    let (ext, mime) = if small.color().has_alpha() {
        small.write_to(&mut std::io::Cursor::new(&mut out), image::ImageFormat::Png).ok()?;
        ("png", "image/png")
    } else {
        let rgb = small.to_rgb8();
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 88).encode_image(&rgb).ok()?;
        ("jpg", "image/jpeg")
    };
    let f = dir.join(format!("{k}.{ext}"));
    let tmp = dir.join(format!("{k}.tmp"));
    std::fs::write(&tmp, &out).ok()?;
    std::fs::rename(&tmp, &f).ok()?;
    Some((f, mime))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn makes_a_small_copy_once() {
        let dir = std::env::temp_dir().join("twb-thumb-test");
        let _ = std::fs::create_dir_all(&dir);
        let src = dir.join("big.jpg");
        let img = image::RgbImage::from_fn(600, 900, |x, y| image::Rgb([(x % 255) as u8, (y % 255) as u8, 120]));
        img.save(&src).unwrap();
        let (a, mime) = cover(&src).expect("a small copy");
        assert_eq!(mime, "image/jpeg");
        let t = image::open(&a).unwrap();
        assert_eq!((t.width(), t.height()), (300, 450));
        let (b, _) = cover(&src).unwrap();
        assert_eq!(a, b);
        // a cover that is already small is shown as it is
        let small = dir.join("small.png");
        image::RgbaImage::new(200, 300).save(&small).unwrap();
        assert!(cover(&small).is_none());
        let _ = std::fs::remove_file(a);
    }
}
