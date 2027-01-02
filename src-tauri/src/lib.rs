/* =========================================================
   THE WINDOWS BOOK — app core (Rust / Tauri)

   Security (port of security.js):
   1. The page runs in WebView2's sandboxed renderer with no Node.js
      and no file access; it can only call the named commands below.
   2. Every command is checked for sender, size and speed (gatekeeper).
   3. The page cannot navigate away (on_navigation in shell.rs).
   4. The page's Content Security Policy blocks all web requests from
      the page; the app core makes the few online calls itself.
   5. Remote-debugging switches are refused in the release build,
      and only one copy of the app can run.
   ========================================================= */

mod about;
mod achieve;
mod mods;
mod repair;
mod backup;
mod bookmarks;
mod covers;
mod pcgames;
mod wish;
mod quiet;
mod looks;
mod frames;
mod gamefacts;
mod scstats;
mod gamestats;
mod gameprof;
mod onedrive;
mod photos;
mod hardware;
mod ai;
mod keybinds;
mod gamekeys;
mod sensors;
mod winsec;
mod router;
mod capture;
mod audiosrc;
mod videoedit;
mod peripherals;
mod cleaner;
mod files;
mod bars;
mod find;
mod freegames;
mod drivers;
mod games;
mod gfx;
mod gtools;
mod monitor;
mod procs;
mod stress;
mod hwcheck;
mod notify;
mod ps;
mod rates;
mod recorder;
mod chat;
mod remote;
mod torrent;
mod music;
mod sites;
mod video;
mod spotify;
mod desk;
mod tray;
mod dress;
mod rain;
mod shell;
mod shoplook;
mod snip;
mod webtune;
mod softfiles;
mod tools;
mod tweaks;
mod uninst;
mod update;
mod util;
mod videocut;
mod winx;
mod wincache;
mod thumbs;
mod weather;
mod winset;

use once_cell::sync::Lazy;
use std::collections::{HashMap, VecDeque};
use std::sync::atomic::Ordering;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::ipc::{Invoke, InvokeBody};
use tauri::{RunEvent, Wry};

const MAX_ARG: usize = 3 * 1024 * 1024; // 3 MB (a cover picture fits)
const MAX_BACKUP_ARG: usize = 24 * 1024 * 1024; // Settings › Backup sends all the page's saved choices at once
static RATE: Lazy<Mutex<HashMap<String, VecDeque<Instant>>>> = Lazy::new(|| Mutex::new(HashMap::new()));

/// >120 calls in 10 s on one command (mouse/keyboard/controller from the remote viewer: 4000)
fn too_fast(cmd: &str) -> bool {
    let max = if cmd == "rv_input" || cmd == "rv_pad" { 4000 } else if cmd == "ai_view_move" || cmd == "rt_view_move" { 1200 } else { 120 };
    let Ok(mut r) = RATE.lock() else { return true };
    let list = r.entry(cmd.to_string()).or_default();
    let now = Instant::now();
    while list.front().is_some_and(|t| now.duration_since(*t) > Duration::from_secs(10)) {
        list.pop_front();
    }
    list.push_back(now);
    list.len() > max
}

/// only the book's own page, in the main window, may call the app core
fn trusted(invoke: &Invoke<Wry>) -> bool {
    let wv = invoke.message.webview();
    let cmd = invoke.message.command();
    let picker = wv.label().starts_with("twb-pick-");
    let viewer = wv.label() == "twb-view";
    let finder = wv.label() == find::WIN;
    // the area/point picker may only report its result; the overlay may call nothing; sel_* only from the picker;
    // the remote viewer only its own rv_* commands (and nobody else may use those)
    let bar = wv.label().starts_with(bars::PREFIX);
    if !shell::is_book(wv.label()) && !picker && !viewer && !finder && !bar { return false; }
    if bar != cmd.starts_with("bar_") { return false; }                    // the taskbars on the other displays: their own commands only
    if finder != cmd.starts_with("find_") { return false; }                // the search window: its own commands only
    if picker != (cmd == "sel_done" || cmd == "sel_cancel") { return false; }
    if viewer != cmd.starts_with("rv_") { return false; }
    let own_page = wv
        .url()
        .map(|u| (u.scheme() == "http" || u.scheme() == "https") && u.host_str() == Some("tauri.localhost") || u.scheme() == "tauri")
        .unwrap_or(false);
    let size = match invoke.message.payload() {
        InvokeBody::Json(v) => serde_json::to_string(v).map(|s| s.len()).unwrap_or(usize::MAX),
        InvokeBody::Raw(b) => b.len(),
    };
    own_page && size <= if matches!(cmd, "backup_export" | "chat_paste" | "keep_save" | "profile_switch") { MAX_BACKUP_ARG } else { MAX_ARG } && !too_fast(invoke.message.command())
}

/// twbimg://steam/<appid> → that game's cover from Steam's own library cache (nothing else)
fn local_image(label: &str, path: &str) -> tauri::http::Response<Vec<u8>> {
    let not_found = || tauri::http::Response::builder().status(404).body(Vec::new()).unwrap();
    if !shell::is_book(label) { return not_found(); }
    // screenshots (Software › Screenshots): the picture and its small copy
    let snip = path.strip_prefix("/snip/").map(|n| (false, n)).or_else(|| path.strip_prefix("/snipt/").map(|n| (true, n)));
    let (file, mime) = if let Some((thumb, n)) = snip {
        let Some(f) = snip::image_file(thumb, n) else { return not_found() };
        (f, "image/png")
    } else {
        if let Some(n) = path.strip_prefix("/map/") {
            let Some((f, mime)) = gtools::served(n) else { return not_found() };
            return match std::fs::read(&f) {
                Ok(b) => tauri::http::Response::builder().header("Content-Type", mime).header("Cache-Control", "max-age=86400")
                    .header("X-Content-Type-Options", "nosniff").body(b).unwrap(),
                _ => not_found(),
            };
        }
        if let Some(k) = path.strip_prefix("/cover/") {
            let Some((f, mime)) = covers::served(k) else { return not_found() };
            let (f, mime) = thumbs::cover(&f).unwrap_or((f, mime));    // the small copy (same size on screen)
            return match std::fs::read(&f) {
                Ok(b) if b.len() < 8 * 1024 * 1024 => tauri::http::Response::builder().header("Content-Type", mime).header("Cache-Control", "max-age=86400")
                    .header("X-Content-Type-Options", "nosniff").body(b).unwrap(),
                _ => not_found(),
            };
        }
        let Some(appid) = path.strip_prefix("/steam/") else { return not_found() };
        let Some(file) = games::steam_cover_file(appid) else { return not_found() };
        thumbs::cover(&file).unwrap_or((file, "image/jpeg"))
    };
    match std::fs::read(&file) {
        Ok(b) if b.len() < 64 * 1024 * 1024 => tauri::http::Response::builder()
            .header("Content-Type", mime)
            .header("Cache-Control", "max-age=86400")
            .header("X-Content-Type-Options", "nosniff")
            .body(b).unwrap(),
        _ => not_found(),
    }
}

/// remote-control switches for WebView2 (the counterpart of Electron's --inspect / --remote-debugging-port)
fn check_debug_flags() {
    let re = regex::Regex::new(r"(?i)--(inspect|remote-debugging-port|remote-debugging-pipe|remote-allow-origins|js-flags|enable-logging|auto-open-devtools)").unwrap();
    let env = std::env::var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").unwrap_or_default();
    let found = re.is_match(&env) || std::env::args().any(|a| re.is_match(&a))
        || std::env::var_os("WEBVIEW2_PIPE_FOR_SCRIPT_DEBUGGER").is_some();
    if found {
        util::DEBUG_FLAGS.store(true, Ordering::Relaxed);
        if util::PACKAGED {
            std::process::exit(1); // refuse to run with remote control switches
        }
    }
}

pub fn run() {
    if desk::guard() { return; }          // the tiny second process that brings the taskbar back
    check_debug_flags();
    // a backup chosen in Settings › Backup goes into place before anything is read
    backup::apply_pending();
    gfx::setup();

    let handler: fn(Invoke<Wry>) -> bool = tauri::generate_handler![
        shell::app_ready,
        gfx::gfx_soft, gfx::gfx_ok, gfx::gfx_stuck,
        shell::tray_profiles,
        shell::win_minimize,
        shell::ui_fit,
        shell::win_maximize,
        shell::win_close, shell::win_tray, desk::win_start, wincache::cache_load, wincache::cache_save, desk::desk_set, desk::desk_displays, desk::desk_move, desk::desk_second, desk::desk_ghost, desk::desk_wins, desk::desk_win, desk::desk_panel, desk::desk_front, desk::desk_top, find::desk_find, bars::desk_bars, desk::desk_raise, bars::bar_hello, bars::bar_icons, bars::bar_win, bars::bar_pin, bars::bar_again, bars::bar_menu, bars::bar_panel, bars::bar_go, find::find_list, find::find_icons, find::find_files, find::find_open, find::find_hide, tray::desk_tray, tray::desk_tray_do, tray::desk_pins, tray::desk_pin, tray::desk_menu, tray::desk_again, dress::desk_dress, looks::desk_drawn, dress::desk_frame, rain::rn_state, rain::rn_set, rain::rn_put, rain::rn_del, rain::rn_move, rain::rn_hide, rain::rn_fonts, rain::rn_pick, rain::rn_install, rain::rn_manage, rain::rn_packs, rain::rn_pack_on, rain::rn_pack_del, rain::rn_pack_file, rain::rn_shop, rain::rn_shop_info, rain::rn_shop_get, rain::rn_open,
        achieve::ach_list, achieve::ach_game,
        repair::rep_parts, repair::rep_part, repair::rep_windows, repair::rep_caches, repair::rep_cache_clear, repair::rep_crashes, repair::rep_games, repair::rep_game, repair::rep_do,
        mods::mods_games, mods::mods_find_game, mods::mods_browse, mods::mods_cats, mods::mods_info, mods::mods_install, mods::mods_fetch, mods::mods_fetch_stop, mods::mods_take, mods::mods_from_file, mods::mods_open, mods::mods_installed, mods::mods_toggle, mods::mods_remove, mods::mods_folder,
        shell::win_drag,
        shell::app_settings,
        shell::app_set_settings,
        shell::alarm_set,
        shell::alarm_clear,
        rates::rates,
        about::app_info,
        about::app_check_update,
        about::app_open,
        about::app_security,
        about::sys_lhm_help,
        monitor::sys,
        procs::proc_list, procs::proc_info, procs::proc_end, procs::proc_priority, procs::proc_eco, procs::proc_window, procs::proc_do,
        stress::stress_start, stress::stress_psu_last, hwcheck::hw_board, stress::stress_stop, stress::stress_state, stress::stress_gpu_error,
        monitor::sys_smart,
        monitor::sys_health_events,
        about::sys_health_open,
        winset::ws_read,
        winset::ws_set,
        winset::ws_batch,
        gtools::gt_wiki, gtools::gt_wiki_page, gtools::gt_wiki_search, gtools::gt_open, gtools::gt_map_pick, gtools::gt_map_forget, gtools::gt_web_view, gtools::gt_web_move, gtools::gt_web_hide, gtools::gt_web_url, hwcheck::hw_tools, hwcheck::hw_install, hwcheck::hw_run, hwcheck::hw_site,
        pcgames::games_scan, pcgames::games_pc_move, pcgames::games_pc_unhide, looks::looks_put, looks::looks_apply, looks::looks_undo, looks::looks_state, frames::looks_frame, quiet::launchers_state, quiet::launchers_quiet, quiet::launchers_do, gamefacts::game_facts, gamefacts::game_disk, games::games_progress, games::games_uninstall, wish::wish_search, wish::wish_info, wish::wish_open, wish::wish_tell,
        freegames::fg_list, freegames::fg_open, freegames::sales_list, freegames::sales_open, freegames::fg_apps, freegames::fg_claim, freegames::fg_info, freegames::fg_steam_page, freegames::fg_key_site, games::games_platforms, games::games_plat_play, games::games_plat_fav, games::games_plat_folders, games::games_updates, games::games_update_game, snip::snip_state, snip::snip_take, snip::snip_windows, uninst::un_drivers, uninst::un_driver_remove, uninst::un_wu_drivers, uninst::un_state, uninst::un_safe_mode, uninst::un_apps, uninst::un_app_run, uninst::un_leftovers, uninst::un_clean, uninst::un_open_backups, snip::snip_set, snip::snip_pick_folder, snip::snip_open_folder, snip::snip_copy, snip::snip_delete, snip::snip_save_as, snip::snip_reveal, snip::snip_data, softfiles::sw_open, softfiles::sw_reopen, softfiles::sw_recent, softfiles::sw_forget, softfiles::sw_save, softfiles::sw_reveal, softfiles::sw_rename, games::games_notes_list, games::games_notes, games::games_plat_folder_add, games::games_plat_folder_remove,
        drivers::drv_devices,
        peripherals::drv_peripherals, drivers::drv_wu, drivers::drv_wu_install, drivers::drv_nv_install, drivers::drv_app_open, drivers::drv_nvidia, drivers::drv_apps, drivers::drv_install, drivers::drv_open, drivers::drv_locate, drivers::drv_run,
        files::fx_places,
        files::fx_quick,
        files::fx_list,
        files::fx_dirs,
        files::fx_stamp,
        files::fx_open,
        files::fx_new,
        files::fx_rename,
        files::fx_delete,
        files::fx_transfer,
        files::fx_clip_get,
        files::fx_clip_set,
        files::fx_search,
        files::fx_search_stop,
        files::fx_thumb,
        files::fx_peek,
        files::fx_size, files::fx_size_sel,
        files::fx_zip,
        files::fx_unzip,
        files::fx_bin,
        files::fx_bin_restore,
        files::fx_bin_empty,
        files::fx_network,
        files::fx_props, files::fx_set_attr, files::fx_unblock, files::fx_label, files::fx_mount, files::fx_eject, files::fx_pin,
       
        winset::ws_act,
        winset::ws_open,
        winx::ws_icons,
        tweaks::tw_state,
        tweaks::tw_apply,
        tweaks::tw_run,
        tweaks::tw_restart,
        tweaks::tw_log,
        tweaks::tw_store,
        weather::weather_get,
        weather::weather_search,
        weather::weather_set,
        games::games_list,
        games::games_steam_list,
        games::games_add_steam,
        games::games_add_exe,
        games::games_pick_name,
        games::games_set_exe,
        games::games_add_folder,
        games::games_set_folder,
        games::games_update,
        games::games_remove,
        games::games_reorder,
        games::games_launch,
        games::games_stats,
        games::games_extra, gameprof::prof_get, gameprof::prof_open,
        onedrive::od_state, onedrive::od_favs, onedrive::od_phone, photos::photos_folders, photos::photos_scan, photos::photos_stop, photos::photos_go, photos::photos_logs, photos::photos_undo,
        games::games_open_folder,
        chat::chat_state,
        chat::chat_list,
        chat::chat_here,
        chat::chat_make,
        chat::chat_leave,
        chat::chat_send,
        chat::chat_get,
        chat::chat_stop,
        chat::chat_open,
        chat::chat_pick,
        chat::chat_paste,
        remote::rm_state,
        remote::rm_host_set,
        remote::rm_new_code,
        remote::rm_untrust,
        remote::rm_forget,
        remote::rm_kick,
        remote::rm_scan,
        remote::rm_wake,
        remote::rm_connect,
        remote::rm_pair,
        remote::rm_disconnect,
        remote::rm_games,
        remote::rm_play,
        remote::rv_attach,
        remote::rv_options,
        remote::rv_input,
        remote::rv_pad,
        remote::rv_ctl,
        remote::rv_close,
        remote::rv_fullscreen,
        ai::ai_state,
        ai::ai_open,
        ai::ai_browser,
        ai::ai_close,
        ai::ai_file,
        ai::ai_forget,
        ai::ai_view,
        ai::ai_view_move,
        ai::ai_view_hide,
        ai::ai_usage,
        ai::ai_usage_reset, ai::ai_limits, ai::ai_limits_ask,
        ai::ai_signout,
        ai::ai_local_set,
        ai::ai_local_pick,
        ai::ai_local_run, ai::ai_local_find,
        ai::ai_local_logo,
        keybinds::kb_state,
        keybinds::kb_set, keybinds::kb_macros, keybinds::kb_macros_set, keybinds::kb_macro_test, keybinds::kb_playing,
        keybinds::kb_scan,
        keybinds::kb_apps,
        hardware::hw_parts,
        hardware::hw_update,
        hardware::hw_mine, shoplook::hw_shop_look,
        keybinds::kb_pick_file,
        keybinds::kb_pause,
        gamekeys::gk_list,
        gamekeys::gk_add,
        gamekeys::gk_remove,
        gamekeys::gk_rename,
        gamekeys::gk_read,
        sensors::sens_status,
        sensors::sens_setup,
        sensors::sens_remove,
        sensors::sens_retry,
        router::rt_info,
        router::rt_maps,
        router::rt_map_add,
        router::rt_map_del,
        router::rt_devices,
        router::rt_rename,
        router::rt_login,
        router::rt_browser,
        router::rt_view,
        router::rt_view_move,
        router::rt_view_hide,
        recorder::rec_get,
        recorder::rec_cams,
        recorder::rec_set,
        recorder::rec_pick_folder,
        recorder::rec_toggle,
        recorder::rec_list,
        recorder::rec_show,
        recorder::rec_cut, recorder::rec_remove,
        notify::notify_list, notify::notify_notes, notify::notify_gh_notes, notify::notify_web_notes, games::sug_tag, games::sug_app,
        notify::notify_scan_pc,
        notify::notify_check,
        notify::notify_upgrade, notify::notify_auto,
        notify::notify_set_source,
        notify::notify_add_source,
        notify::notify_remove_source,
        notify::notify_open_app,
        notify::notify_clear,
        cleaner::clean_rules,
        cleaner::clean_analyze,
        cleaner::clean_run,
        cleaner::reg_cats,
        cleaner::reg_scan,
        cleaner::reg_fix,
        cleaner::reg_ignore,
        cleaner::reg_backups,
        cleaner::reg_restore,
        cleaner::reg_open_backups,
        tools::ocr_get,
        tools::ocr_langs_cmd,
        tools::ocr_set,
        tools::ocr_select,
        tools::ocr_start,
        tools::ocr_stop,
        tools::ocr_install,
        tools::clk_get,
        tools::clk_set,
        tools::clk_start,
        music::mu_state, music::mu_list, music::mu_add, music::mu_new, music::mu_copy, music::mu_edit, music::mu_del, music::mu_again, music::mu_save, music::mu_show, music::mu_here, music::mu_make, music::mu_video,
        video::vd_state, video::vd_add, video::vd_unfolder, video::vd_pick, video::vd_folder, video::vd_rescan, video::vd_clear, video::vd_do, video::vd_seen, video::vd_keep, video::vd_here, video::vd_kodi, video::vd_web, video::vd_web_again, video::vd_info, video::vd_subs, video::vd_open, video::vd_shut,
        sites::site_view, sites::site_move, sites::site_hide, sites::site_close, sites::site_forget, sites::site_browser, sites::site_state,
        music::mu_web, music::mu_web_move, music::mu_web_hide, music::mu_web_forget, music::mu_web_url, music::mu_web_press, music::mu_lyrics, music::mu_ear,
        spotify::sp_state, spotify::sp_client, spotify::sp_login, spotify::sp_login_stop, spotify::sp_logout, spotify::sp_page, spotify::sp_lists, spotify::sp_list, spotify::sp_search, spotify::sp_play, spotify::sp_do, spotify::sp_mode, spotify::sp_like, spotify::sp_put, spotify::sp_open,
        torrent::tor_state,
        torrent::tor_look,
        torrent::tor_look_stop,
        torrent::tor_add,
        torrent::tor_arrived,
        torrent::tor_run,
        torrent::tor_remove,
        torrent::tor_queue,
        torrent::tor_peers,
        torrent::tor_files,
        torrent::tor_choose,
        torrent::tor_open,
        torrent::tor_magnet,
        torrent::tor_set,
        torrent::tor_pick,
        torrent::tor_free,
        torrent::tor_links,
        tools::clk_config,
        tools::clk_stop,
        tools::clk_record,
        tools::clk_stop_record,
        tools::clk_play,
        tools::clk_pick,
        tools::sel_done,
        tools::sel_cancel,
        videocut::vcut_pick,
        videocut::vcut_open_dropped,
        videocut::vcut_prefs,
        videocut::vcut_pick_save_dir,
        videocut::vcut_same_folder,
        videocut::vcut_cut,
        videoedit::vedit_render,
        videocut::vcut_cancel,
        videocut::vcut_recent,
        videocut::vcut_show,
        videocut::vcut_status,
        update::upd_scan,
        update::upd_pick,
        update::upd_pick_folder,
        update::upd_install,
        update::app_install_update,
        backup::backup_export,
        backup::backup_pick,
        backup::backup_restore,
        backup::backup_restart,
        backup::keep_save,
        backup::profile_switch,
        backup::profile_forget,
        bookmarks::bm_scan,
        bookmarks::bm_file,
    ];

    let app = tauri::Builder::default()
        // starting the app again (desktop icon, Start menu) just brings the running book forward
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| { torrent::arrived(args.into_iter().skip(1)); shell::show_book(app) }))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        // local pictures for the page (Steam covers). Only files the app core picks are served.
        // (answered on its own thread: the first time, a cover's small copy is made)
        .register_asynchronous_uri_scheme_protocol("twbimg", |ctx, req, responder| {
            let label = ctx.webview_label().to_string();
            let path = req.uri().path().to_string();
            std::thread::spawn(move || responder.respond(local_image(&label, &path)));
        })
        // the video editor's chosen clip, with seeking (only tickets the app core handed out)
        .register_asynchronous_uri_scheme_protocol("twbvideo", |ctx, req, responder| {
            let label = ctx.webview_label().to_string();
            let path = req.uri().path().to_string();
            let range = req.headers().get("range").and_then(|v| v.to_str().ok()).map(String::from);
            std::thread::spawn(move || responder.respond(videocut::serve(&label, &path, range.as_deref())));
        })
        // the Music chapter: the songs on your playlists and their covers, and the small page Spotify's player lives in
        .register_asynchronous_uri_scheme_protocol("twbmusic", |ctx, req, responder| {
            let label = ctx.webview_label().to_string();
            let path = req.uri().path().to_string();
            let range = req.headers().get("range").and_then(|v| v.to_str().ok()).map(String::from);
            std::thread::spawn(move || responder.respond(music::serve(&label, &path, range.as_deref())));
        })
        // Media › Video: the films and series on this PC, their pictures, and the stream of the ones that need help to play
        .register_asynchronous_uri_scheme_protocol("twbmedia", |ctx, req, responder| {
            let label = ctx.webview_label().to_string();
            let path = req.uri().path().to_string();
            let range = req.headers().get("range").and_then(|v| v.to_str().ok()).map(String::from);
            std::thread::spawn(move || responder.respond(video::serve(&label, &path, range.as_deref())));
        })
        .register_asynchronous_uri_scheme_protocol("twbspotify", |ctx, req, responder| {
            let label = ctx.webview_label().to_string();
            tauri::async_runtime::spawn(async move { responder.respond(spotify::serve(&label, req).await) });
        })
        .invoke_handler(move |invoke: Invoke<Wry>| {
            if !trusted(&invoke) {
                util::IPC_BLOCKED.fetch_add(1, Ordering::Relaxed);
                invoke.resolver.reject("Blocked by security");
                return true;
            }
            handler(invoke)
        })
        .setup(|app| {
            onedrive::watch();
            let _ = util::APP.set(app.handle().clone());
            std::thread::spawn(|| { looks::undress(); desk::bar_back(); });
            std::thread::spawn(desk::start_home);
            rain::changed();   // left over from a book that was cut off
            shell::setup(app.handle())?;
            update::clean_temp();
            // no update check in the background: it runs when you open the About page
            games::start();
            notify::start();
            tools::setup(app.handle());
            capture::start_awake_keeper();
            remote::setup();
            chat::setup();
            torrent::setup();
            ai::setup();
            frames::setup();
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("could not start The Windows Book");

    app.run(|_app, ev| match ev {
        // the window was really closed (tray mode off): quit; while in the tray, keep living
        RunEvent::ExitRequested { api, code, .. } => {
            if code.is_none() && !shell::SHELL.quitting.load(Ordering::SeqCst)
                && shell::SHELL.cfg.lock().map(|c| c.keep_in_tray).unwrap_or(true)
            {
                api.prevent_exit();
            }
        }
        RunEvent::Exit => { desk::shutdown(); rain::shutdown(); stress::shutdown(); recorder::shutdown(); chat::shutdown(); remote::shutdown(); torrent::shutdown(); music::shutdown(); video::shutdown(); tools::shutdown(); games::flush(); }
        _ => {}
    });
}
