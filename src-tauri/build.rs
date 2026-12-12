// The Advanced tweaks list lives in ../src/tweaks-def.js (the page shows it too).
// It is turned into JSON here and compiled into the app core, so the core always runs
// its own copy of the definitions: the page can only send a tweak's id and on/off.
use std::path::Path;
use std::process::Command;

fn main() {
    println!("cargo:rerun-if-changed=../src/tweaks-def.js");
    println!("cargo:rerun-if-changed=ps");
    let out = Path::new(&std::env::var("OUT_DIR").unwrap()).join("tweaks.json");
    let js = "const d=require(process.argv[1]);process.stdout.write(JSON.stringify(d.TWEAKS))";
    let made = Command::new("node")
        .args(["-e", js, "../src/tweaks-def.js"])
        .output()
        .ok()
        .filter(|o| o.status.success() && o.stdout.starts_with(b"["));
    match made {
        Some(o) => {
            std::fs::write(&out, &o.stdout).unwrap();
            // copy for building without Node.js — only when it changed, or `tauri dev` sees a new file and rebuilds forever
            if std::fs::read("ps/tweaks.json").ok().as_deref() != Some(&o.stdout[..]) {
                let _ = std::fs::write("ps/tweaks.json", &o.stdout);
            }
        }
        None => {
            println!("cargo:warning=Node.js not found: using ps/tweaks.json for the tweaks list");
            std::fs::copy("ps/tweaks.json", &out).expect("ps/tweaks.json is missing");
        }
    }
    // the video cutter's ffmpeg: its fingerprint is compiled in, and checked before every run
    println!("cargo:rerun-if-changed=bin/ffmpeg.exe");
    let hash = std::fs::read("bin/ffmpeg.exe").map(|b| {
        use sha2::Digest;
        sha2::Sha256::digest(&b).iter().map(|x| format!("{x:02x}")).collect::<String>()
    }).unwrap_or_default();
    println!("cargo:rustc-env=TWB_FFMPEG_SHA256={hash}");
    tauri_build::build()
}
