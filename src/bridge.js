/* The bridge between the page and the Rust app core (replaces Electron's preload.js).
   It builds the same window.hawkzy object the menus already use, so nothing else in
   the page has to change. Opened in a normal browser (no Tauri) it does nothing,
   and the page shows its preview mode like before. */
(() => {
  const T = window.__TAURI__;
  if (!T || !T.core || !T.event) return;

  const toError = (e) => (e instanceof Error ? e : new Error(typeof e === 'string' ? e : (e && e.message) || String(e)));
  /* ---- two books at once (desktop mode, desk.rs): this page can be the second one, on another display ---- */
  const second = !!window.__twbSecond, me = second ? 'book2' : 'main';
  const other = lent();
  const raw = (cmd, args) => other(cmd, args, () => T.core.invoke(cmd, args || {}).catch((e) => { throw toError(e); }));
  /* Each site, AI and map is there once: it moves to the book that asks for it. The other book says where it went,
     and leaves it there until you click in that book again. */
  function lent() {
    const KIND = { ai_view: 'twb-aiv-', site_view: 'twb-site-', rt_view: 'twb-rtv', gt_web_view: 'twb-gtmap', mu_web: 'twb-mu' };
    const base = (c) => c.replace(/_(move|hide)$/, ''), last = {}, gone = new Map(); let box = null, press = 0;
    const named = (c, a) => (c === 'ai_view' || c === 'site_view' ? KIND[c] + a.id : c === 'mu_web' ? (a.kind === 'video' ? 'twb-muvid' : 'twb-muspot') : KIND[c]);
    const off = () => { if (box) box.remove(); box = null; };
    const say = (c) => {
      off(); const a = last[c]; if (!a) return; const k = window.devicePixelRatio || 1;
      box = document.createElement('div'); box.className = 'lent'; box.style.cssText = `left:${(a.x + a.w / 2) / k}px;top:${(a.y + a.h * .24) / k}px`;
      box.innerHTML = '<b>This is open in your other book</b><button class="gold-btn sm">Bring it here</button>';
      box.querySelector('button').onclick = () => { const v = last[c]; off(); gone.delete(named(c, v)); raw(c, v).catch(() => {}); };
      document.body.append(box);
    };
    addEventListener('pointerdown', (e) => { if (!(box && box.contains(e.target))) press = Date.now(); }, true);
    T.event.listen('view:moved', ({ payload: { view, to } }) => {
      const c = Object.keys(last).find((x) => last[x] && named(x, last[x]) === view);
      if (to !== me) { gone.set(view, 1); press = 0; if (c) say(c); return; }
      const was = gone.delete(view); if (c && was && box) { off(); raw(c, last[c]).catch(() => {}); }
    }, { target: me });
    return (cmd, args, go) => {
      const c = base(cmd); if (!KIND[c]) return go();
      if (cmd === c) {
        last[c] = { ...args }; const n = named(c, args);
        if (gone.has(n) && Date.now() - press > 3000) { say(c); return Promise.resolve(); }
        gone.delete(n); off(); return go();
      }
      if (/_move$/.test(cmd)) { if (last[c]) Object.assign(last[c], { x: args.x, y: args.y, w: args.w, h: args.h }); if (box) { say(c); return Promise.resolve(); } } else { last[c] = null; off(); }
      return go();
    };
  }

  /* ---- what Windows said, kept in files (wincache.rs): a page that reads Windows opens at once.
     Looked at again: once a day in the background (one thing at a time), after you change something in the book,
     and when you press a page's own “look again” button. What differs is redrawn (event twb-fresh).
     The few pages with readings that move by themselves are also looked at behind the page you open. ---- */
  const DAY = 864e5, MOVES = /^ws_read\|(system|network|devices|security|update)$/;
  const READS = new Set(['ws_read', 'tw_state', 'un_drivers', 'un_apps', 'drv_devices', 'drv_peripherals', 'drv_nvidia', 'rep_parts', 'rep_caches', 'hw_tools', 'hw_mine', 'kb_apps', 'kb_scan', 'rn_fonts']);
  const LIVE = new Set(['ws_read|sound']);                                      // volumes: read straight from Windows, and quick
  const WRITES = /^(ws_set|ws_act|ws_batch|tw_apply|tw_run|tw_store|un_driver_remove|un_wu_drivers|un_app_run|un_clean|drv_wu_install|drv_nv_install|drv_install|drv_run|notify_upgrade|rep_part|rep_windows|rep_cache_clear|rep_do|hw_install|kb_set|kb_macros_set|gk_add|gk_remove|looks_apply|looks_undo|looks_frame|reg_fix|reg_restore|clean_run|games_uninstall|upd_install)$/;
  const kept = new Map(), going = new Map(), read1 = new Set(), soft = new Set(), hard = new Map();   // key → { at, v } …
  const keyOf = (cmd, a) => { const x = Object.values(a || {}); return x.length ? `${cmd}|${x[0]}` : cmd; };
  let force = 0, usedAt = Date.now();
  const loaded = raw('cache_load').then((o) => { for (const [k, x] of Object.entries(o || {})) if (!kept.has(k)) kept.set(k, x); }).catch(() => {});
  // read Windows now; the same question asked twice is asked once
  function ask(cmd, args) {
    const k = keyOf(cmd, args); if (going.has(k)) return going.get(k);
    const p = raw(cmd, args).then((r) => {
      read1.add(k); soft.delete(k); if ((hard.get(k) || 0) < Date.now()) hard.delete(k);
      const v = JSON.stringify(r ?? null);
      if (r && !r.error && !r.unsupported && v.length < 5e6) {
        const was = kept.get(k), at = Date.now(); kept.set(k, { at, v });
        raw('cache_save', { key: k, at, v }).catch(() => {});
        if (was && was.v !== v) setTimeout(() => window.dispatchEvent(new CustomEvent('twb-fresh', { detail: { cmd, key: k, arg: Object.values(args || {})[0] } })), 0);
      }
      return v;
    }).finally(() => going.delete(k));
    going.set(k, p); return p;
  }
  async function call(cmd, args) {
    if (READS.has(cmd) && !LIVE.has(keyOf(cmd, args))) {
      const now = Date.now(), k = keyOf(cmd, args); usedAt = now;
      await loaded;
      const c = kept.get(k);
      if (!c || force > now || hard.has(k)) return JSON.parse(await ask(cmd, args));
      if (soft.has(k) || now - c.at > DAY || (MOVES.test(k) && now - c.at > 6e5)) ask(cmd, args).catch(() => {});
      return JSON.parse(c.v);
    }
    if (!WRITES.test(cmd)) return raw(cmd, args);
    await loaded;
    const mine = (k) => (cmd.startsWith('ws_') ? k === `ws_read|${args && args.cat}` : k.startsWith(cmd.split('_')[0] + '_'));
    await Promise.allSettled([...going].filter(([k]) => mine(k)).map(([, p]) => p));
    // the core only changes what it has read itself since it started: a page shown from the files reads once first
    const need = cmd === 'ws_batch' ? [] : cmd.startsWith('ws_') ? [['ws_read', { cat: args.cat }]] : /^un_(app_run|clean)$/.test(cmd) ? [['un_apps', {}]] : cmd === 'un_driver_remove' ? [['un_drivers', {}]] : [];
    for (const [c, a] of need) if (!read1.has(keyOf(c, a)) && !LIVE.has(keyOf(c, a))) await ask(c, a).catch(() => {});
    try { return await raw(cmd, args); } finally {
      // its own page reads Windows again (an installer can still be busy: for five minutes), the others look behind the page
      const till = Date.now() + (/^(ws_set|tw_apply|kb_set)$/.test(cmd) ? 0 : 3e5);
      for (const k of kept.keys()) (mine(k) ? hard.set(k, till) : soft.add(k));
    }
  }
  // a page's own “look again” button
  document.addEventListener('click', (e) => {
    const b = e.target instanceof Element && e.target.closest('button, [role="button"]'); if (!b) return;
    if (/⟳|↻|\b(refresh|again|rescan|scan|look for|check|re-?read)\b/i.test(`${b.textContent.slice(0, 60)} ${b.title}`)) force = Date.now() + 2500;
  }, true);
  // once a day, and at the very first start: everything that is kept, slowly, while you aren't opening pages
  const LIST = [...['system', 'display', 'power', 'network', 'devices', 'pagefile', 'security', 'firewall', 'personal', 'startup', 'apps', 'features', 'ctxmenu', 'update', 'privacy', 'boot'].map((cat) => ['ws_read', { cat }]),
    ['tw_state'], ['un_apps'], ['un_drivers'], ['drv_devices'], ['rep_parts'], ['hw_tools'], ['hw_mine'], ['kb_apps'], ['rn_fonts']];
  let daily = false;
  async function lookAll(all) {
    if (daily) return; daily = true; await loaded;
    try {
      for (const [cmd, a] of LIST) {
        const c = kept.get(keyOf(cmd, a)); if (!all && c && Date.now() - c.at < DAY) continue;
        while (!all && Date.now() - usedAt < 8000) await new Promise((r) => setTimeout(r, 4000));
        await ask(cmd, a).catch(() => {});
        await new Promise((r) => setTimeout(r, all ? 100 : 2500));
      }
      localStorage.setItem('twb-wincache-at', String(Date.now()));
    } finally { daily = false; }
  }
  if (!second) { setTimeout(lookAll, 45e3); setInterval(lookAll, 36e5); }
  const cache = { live: async (f) => { force = Date.now() + 6e4; try { return await f(); } finally { force = 0; } }, all: () => lookAll(true), count: () => kept.size, busy: () => daily };
  const fire = (cmd, args) => { call(cmd, args).catch(() => {}); };
  const on = (event) => (cb) => { T.event.listen(event, (e) => cb(e.payload), { target: me }); };      // what is meant for this book

  /* ---- a copy of the saved data, kept by the app core (see backup.rs): the page's storage is written to disk
     lazily, so a hard stop (an update, a shutdown) could lose the last changes — like a calendar event just added.
     At start anything the storage lost is put back from the copy; after every change the copy is renewed. ---- */
  const BIG = 1500000;             // drafts of big documents stay out of the copy (they have their own files)
  const SEQ = 'twb-keep-seq';      // the same number is in the storage and in the copy: the storage is only behind if its number is smaller
  let keepT = 0, rawSet = null;
  const snapshot = () => {
    const o = {}; let total = 0;
    try {
      const n = String((+localStorage.getItem(SEQ) || 0) + 1);
      (rawSet || Storage.prototype.setItem).call(localStorage, SEQ, n);
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i), v = localStorage.getItem(k);
        if (k == null || v == null || v.length > BIG || k.length > 200) continue;
        if ((total += v.length) > 6e6) break;
        o[k] = v;
      }
    } catch {}
    return o;
  };
  const keepNow = () => { clearTimeout(keepT); keepT = 0; return call('keep_save', { data: snapshot() }).catch(() => {}); };
  try {
    const K = window.__twbKeep; delete window.__twbKeep;
    // the storage lost changes the copy has (a hard stop before WebView2 wrote them): put the copy back
    if (K && typeof K === 'object' && (+K[SEQ] || 0) > (+localStorage.getItem(SEQ) || 0))
      for (const [k, v] of Object.entries(K)) if (typeof v === 'string') localStorage.setItem(k, v);
    const S = Storage.prototype, set = S.setItem, del = S.removeItem, clr = S.clear;
    rawSet = set;
    const soon = (st) => { if (!second && st === localStorage && !keepT) keepT = setTimeout(keepNow, 800); };
    S.setItem = function (k, v) { set.call(this, k, v); soon(this); };
    S.removeItem = function (k) { del.call(this, k); soon(this); };
    S.clear = function () { clr.call(this); soon(this); };
    addEventListener('pagehide', () => { if (keepT) keepNow(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && keepT) keepNow(); });
    if (!second && !localStorage.getItem(SEQ)) keepNow();      // first start with this version: make the first copy now
    addEventListener('storage', (e) => { if (e.storageArea === localStorage) soon(localStorage); });      // the second book changed something
  } catch {}
  /* ---- both books keep their things in the same place. Where each one is (its page, its drafts) is its own;
     your lists (the calendar, things to do, wishes …) are the same in both: what one writes, the other has at once ---- */
  try {
    const OWN = new Set(['twb-last-chapter', 'twb-code-docs', 'twb-word-draft', 'twb-word-page', 'twb-excel-draft', 'twb-excel-cur', 'twb-mu-open', 'twb-soft-tool', 'twb-mini-at']);
    const LISTS = ['hawkzy-events', 'hawkzy-todos', 'hawkzy-todos-done', 'twb-wish', 'twb-calc-hist', 'hawkzy-conv-recent', 'hawkzy-gm-hof', 'twb-ach-own', 'twb-ev-fired'], MAPS = ['hawkzy-gm-rate', 'hawkzy-gm-tags', 'twb-clk-profiles'];
    const SAME = new Set([...LISTS, ...MAPS, 'hawkzy-todos-notes', 'hawkzy-lib', 'hawkzy-maps', 'hawkzy-armoury', 'hawkzy-names', 'hawkzy-ntf', 'hawkzy-cur-pins', 'hawkzy-tm-zones', 'hawkzy-tm-until', 'hawkzy-cd', 'twb-hw-rigs', 'twb-fx', 'twb-bgwork']);
    const S = Storage.prototype, get = S.getItem, set = S.setItem, del = S.removeItem, parse = JSON.parse, text = JSON.stringify;
    const held = new Map(); let got = null, said = null;
    const hold = (k, o) => { const l = (held.get(k) || []).filter((r) => r.deref() && r.deref() !== o); l.push(new WeakRef(o)); held.set(k, l); };
    const own = (st, k) => (second && st === localStorage && OWN.has(k) ? k + '@2' : k);
    S.getItem = function (k) { const s = get.call(this, own(this, k)); if (s && this === localStorage && SAME.has(k)) got = { k, s }; return s; };
    S.setItem = function (k, v) { set.call(this, own(this, k), v); if (said && this === localStorage && SAME.has(k) && said.s === v) hold(k, said.v); };
    S.removeItem = function (k) { del.call(this, own(this, k)); };
    JSON.parse = function (s, f) { const o = parse(s, f); if (got && got.s === s) { if (o && typeof o === 'object') hold(got.k, o); got = null; } return o; };
    JSON.stringify = function (v, a, b) { const s = text(v, a, b); said = v && typeof v === 'object' ? { v, s } : null; return s; };
    LISTS.forEach((k) => { if (localStorage.getItem(k) == null) set.call(localStorage, k, '[]'); }); MAPS.forEach((k) => { if (localStorage.getItem(k) == null) set.call(localStorage, k, '{}'); });
    addEventListener('storage', (e) => {
      if (e.storageArea !== localStorage || !SAME.has(e.key) || !e.newValue) return;
      let n; try { n = parse(e.newValue); } catch { return; }
      for (const r of held.get(e.key) || []) {
        const o = r.deref(); if (!o || typeof n !== 'object' || !n || Array.isArray(o) !== Array.isArray(n)) continue;
        if (Array.isArray(o)) o.splice(0, o.length, ...n); else { Object.keys(o).forEach((k) => { if (!(k in n)) delete o[k]; }); Object.assign(o, n); }
      }
      document.dispatchEvent(new CustomEvent('twb-shared', { detail: e.key }));
    });
  } catch (e) { console.warn('Shared lists', e); }

  window.hawkzy = Object.freeze({
    cache, second,
    minimize: () => fire('win_minimize'),
    uiFit: (size) => fire('ui_fit', { size }),
    maximize: () => fire('win_maximize'),
    close:    () => fire('win_close'),
    tray:     () => fire('win_tray'),
    start:    (x, y) => call('win_start', { x, y }).catch(() => {}),
    desk: { set: (on, x, y, at) => call('desk_set', { on: !!on, x, y, at: at || null }), displays: () => call('desk_displays'), move: (to) => call('desk_move', { to: to || null }), second: (on, at) => call('desk_second', { on: !!on, at: at || null }), onSecond: on('desk:second'), ghost: (on, look) => call('desk_ghost', { on: !!on, look: look || null }), wins: () => call('desk_wins'), win: (id, what) => call('desk_win', { id, what }), panel: (what) => call('desk_panel', { what }), front: (on) => call('desk_front', { on: !!on }), top: (px, edge) => call('desk_top', { px, edge: edge || 'top' }), find: (x, y, w, h, data) => call('desk_find', { x, y, w, h, data }), onFind: on('find:go'), dress: (colours, set, parts) => call('desk_dress', { colours: colours || null, set: set || 'book-none', parts: parts || [] }), drawn: (set) => call('desk_drawn', { set }), frame: (png) => call('desk_frame', { png }), onFrame: on('desk:frame'),
      tray: () => call('desk_tray'), trayDo: (id, what, r) => call('desk_tray_do', { id, what, ...r }), pins: () => call('desk_pins'), pin: (lnk) => call('desk_pin', { lnk }), again: (id) => call('desk_again', { id }),
      menu: (wins, lnk, exe, dark) => call('desk_menu', { wins, lnk, exe, dark: !!dark }), onTray: on('desk:tray'), onLang: on('desk:lang'),
      icons: (paths) => call('ws_icons', { paths }), raise: () => call('desk_raise'), bars: (how, edge, css, ratio, look) => call('desk_bars', { how, edge, css, ratio, look }), onAsk: on('desk:ask'), onState: on('desk:state'), onWins: on('desk:wins') },
    sys:      () => call('sys'),
    sysSmart: () => call('sys_smart'),
    procs: {
      list: (since, gpu) => call('proc_list', { since: since || 0, gpu: !!gpu }), info: (pid) => call('proc_info', { pid }), end: (pids, born, tree) => call('proc_end', { pids, born, tree: !!tree }), eco: (pids, on) => call('proc_eco', { pids, on: !!on }), window: (h, what) => call('proc_window', { h, what }),
      priority: (pid, level) => call('proc_priority', { pid, level }), act: (what, exe, name) => call('proc_do', { what, exe: exe || '', name: name || '' })
    },
    hwcheck: { tools: () => call('hw_tools'), install: (id) => call('hw_install', { id }), run: (id) => call('hw_run', { id }), site: (id) => call('hw_site', { id }), board: () => call('hw_board') },
    stress: {
      start: (opts) => call('stress_start', { opts }), stop: () => call('stress_stop'), state: (since) => call('stress_state', { since: since || 0 }),
      gpuError: (what) => call('stress_gpu_error', { what }), psuLast: () => call('stress_psu_last')
    },
    sysLhm:   () => call('sys_lhm_help'),
    sens:     { status: () => call('sens_status'), setup: (driver) => call('sens_setup', { driver }), remove: () => call('sens_remove'), retry: () => call('sens_retry') },
    sysHealthEvents: () => call('sys_health_events'),
    sysHealthOpen:   (what, view) => call('sys_health_open', { what, view: view || null }),
    rates:    (force) => call('rates', { force: !!force }),
    weather: { get: (force) => call('weather_get', { force: force === true }), search: (q) => call('weather_search', { q }), set: (p, unit) => call('weather_set', { p: p ?? null, unit: unit ?? null }) },
    games: {
      list: () => call('games_list'), steamList: () => call('games_steam_list'),
      addSteam: (appid, name) => call('games_add_steam', { appid, name }), addExe: () => call('games_add_exe'), pickName: () => call('games_pick_name'),
      setExe: (id) => call('games_set_exe', { id }), addFolder: () => call('games_add_folder'), setFolder: (id) => call('games_set_folder', { id }), update: (id, patch) => call('games_update', { id, patch }),
      remove: (id) => call('games_remove', { id }), reorder: (ids) => call('games_reorder', { ids }), launch: (id) => call('games_launch', { id }),
      stats: (id) => call('games_stats', { id }), extra: (id, fresh) => call('games_extra', { id, fresh: !!fresh }), openFolder: (id) => call('games_open_folder', { id }),
      facts: (appid, name, fresh) => call('game_facts', { appid: appid || null, name: name || '', fresh: !!fresh }), disk: (plat, id) => call('game_disk', { plat, id }), progress: () => call('games_progress'), uninstall: (plat, id) => call('games_uninstall', { plat, id }),
      launchers: () => call('launchers_state'), launchersQuiet: (quiet) => call('launchers_quiet', { quiet: !!quiet }), launcherDo: (plat, what) => call('launchers_do', { plat, what }),
      scan: (force) => call('games_scan', { force: !!force }), onScan: on('games:scan'), pcMove: (id, group) => call('games_pc_move', { id, group }), pcUnhide: () => call('games_pc_unhide'),
      platforms: () => call('games_platforms'), onCovers: on('games:covers'), platPlay: (plat, id) => call('games_plat_play', { plat, id }), platFav: (plat, id) => call('games_plat_fav', { plat, id }),
      updates: () => call('games_updates'), update: (plat, id) => call('games_update_game', { plat, id }), notesList: () => call('games_notes_list'), sugTag: (tag) => call('sug_tag', { tag }), sugApp: (appid, name) => call('sug_app', { appid, name }), notes: (plat, id) => call('games_notes', { plat, id }),
      platFolders: () => call('games_plat_folders'), platFolderAdd: (plat) => call('games_plat_folder_add', { plat }), platFolderRemove: (plat, path) => call('games_plat_folder_remove', { plat, path })
    },
    music: {
      state: () => call('mu_state'), list: (id) => call('mu_list', { id }), add: (what, to) => call('mu_add', { what, to: to || null }), create: (name, ids) => call('mu_new', { name, ids: ids || null }), copy: (to, ids) => call('mu_copy', { to, ids }),
      edit: (id, p) => call('mu_edit', { id, name: p.name ?? null, ids: p.ids ?? null, order: p.order ?? null }), del: (id) => call('mu_del', { id }), again: (id) => call('mu_again', { id }), save: (id) => call('mu_save', { id }), show: (id) => call('mu_show', { id }),
      here: (list) => call('mu_here', { list: list ?? null }), make: (id) => call('mu_make', { id }), video: (id, what) => call('mu_video', { id, what: what || null }), ear: (on, side) => call('mu_ear', { on: !!on, side: side || null }),
      lyrics: (o) => call('mu_lyrics', { id: o.id || null, artist: o.artist || '', title: o.title || '', album: o.album || '', dur: o.dur || 0, web: !!o.web, fresh: !!o.fresh }),
      web: (kind, url, p, go) => call('mu_web', { kind, url, x: p.x, y: p.y, w: p.w, h: p.h, go: go || null }), webMove: (kind, p) => call('mu_web_move', { kind, x: p.x, y: p.y, w: p.w, h: p.h }), webHide: (kind, close) => call('mu_web_hide', { kind, close: !!close }),
      webUrl: (kind) => call('mu_web_url', { kind }), webForget: (kind) => call('mu_web_forget', { kind }), webPress: (what) => call('mu_web_press', { what }),
      url: (kind, id) => `http://twbmusic.localhost/${kind}/${id}`, onScan: on('mu:scan'), onChanged: on('mu:changed'), onDropped: on('mu:dropped'), onWeb: on('mu:web'), onEar: on('mu:ear')
    },
    films: {
      state: (fresh) => call('vd_state', { fresh: !!fresh }), add: (what) => call('vd_add', { what }), unfolder: (path) => call('vd_unfolder', { path }), pick: (within) => call('vd_pick', { within: within || null }), folder: (path, opt) => call('vd_folder', { path, opt }), rescan: (all) => call('vd_rescan', { all: !!all }), clear: () => call('vd_clear'), do: (ids, what) => call('vd_do', { ids, what }), seen: (id, pos, dur) => call('vd_seen', { id, pos, dur }), keep: () => call('vd_keep'),
      here: (on) => call('vd_here', { on: !!on }), kodi: () => call('vd_kodi'), web: (stop) => call('vd_web', { stop: !!stop }), webAgain: () => call('vd_web_again'), info: (id) => call('vd_info', { id }), subs: (id, which) => call('vd_subs', { id, which }),
      open: (id, at, audio, can) => call('vd_open', { id, at, audio, can }), shut: () => call('vd_shut'), url: (kind, id) => `http://twbmedia.localhost/${kind}/${id}`, onScan: on('vd:scan'), onWeb: on('vd:web'), onDropped: on('vd:dropped')
    },
    sites: {
      view: (id, p, go, look) => call('site_view', { id, x: p.x, y: p.y, w: p.w, h: p.h, go: go || null, look }), move: (id, p) => call('site_move', { id, x: p.x, y: p.y, w: p.w, h: p.h }), hide: (id, left, keep) => call('site_hide', { id, left: !!left, keep: !!keep }), close: (id) => call('site_close', { id }),
      forget: (id) => call('site_forget', { id }), browser: (id) => call('site_browser', { id }), state: () => call('site_state'), onTitle: on('site:title'), onLoad: on('site:load'), onFull: on('site:full'), onFile: on('site:file'), onClosed: on('site:closed')
    },
    spotify: {
      state: () => call('sp_state'), client: (id) => call('sp_client', { id }), login: () => call('sp_login'), loginStop: () => call('sp_login_stop'), logout: () => call('sp_logout'), page: (on) => call('sp_page', { on: !!on }),
      lists: (fresh) => call('sp_lists', { fresh: !!fresh }), list: (id, at, snap) => call('sp_list', { id, at, snap: snap || null }), search: (q) => call('sp_search', { q }),
      play: (o) => call('sp_play', { device: o.device, context: o.context || null, uris: o.uris || null, at: o.at || null, ms: o.ms || 0 }), do: (what, v) => call('sp_do', { what, v: v ?? null }), mode: (device, p) => call('sp_mode', { device, shuffle: p.shuffle ?? null, repeat: p.repeat ?? null, queue: p.queue ?? null }),
      like: (uri, set) => call('sp_like', { uri, set: set ?? null }), put: (list, uri) => call('sp_put', { list, uri }), open: (what) => call('sp_open', { what }), onEv: on('sp:ev')
    },
    torrent: {
      state: () => call('tor_state'), look: (src) => call('tor_look', { src }), lookStop: () => call('tor_look_stop'), add: (h, files, dir, paused) => call('tor_add', { h, files, dir, paused: !!paused }),
      arrived: () => call('tor_arrived'), run: (h, on, stop) => call('tor_run', { h, on: !!on, stop: !!stop }), remove: (h, files) => call('tor_remove', { h, files: !!files }), files: (h) => call('tor_files', { h }), queue: (h, to) => call('tor_queue', { h, to }), peers: (h) => call('tor_peers', { h }),
      choose: (h, files) => call('tor_choose', { h, files }), open: (h, file) => call('tor_open', { h, file: file == null ? null : file }), magnet: (h) => call('tor_magnet', { h }),
      set: (p) => call('tor_set', { p }), pick: (what) => call('tor_pick', { what }), free: (dir) => call('tor_free', { dir }), links: (on) => call('tor_links', { on: on == null ? null : !!on }),
      onDone: on('tor:done'), onArrived: on('tor:arrived'), onCount: on('tor:count')
    },
    chat: {
      state: () => call('chat_state'), list: (g) => call('chat_list', { g }), here: (talk) => call('chat_here', { talk: !!talk }), make: (name, ids) => call('chat_make', { name, ids }), leave: (g) => call('chat_leave', { g }),
      send: (g, text, files) => call('chat_send', { g, text, files }), get: (g, id) => call('chat_get', { g, id }), stop: (id) => call('chat_stop', { id }), open: (g, id, folder) => call('chat_open', { g, id, folder: !!folder }),
      pick: () => call('chat_pick'), paste: (data) => call('chat_paste', { data }),
      onState: on('chat:state'), onMsg: on('chat:msg'), onNew: on('chat:new'), onGot: on('chat:got'), onFile: on('chat:file'), onDrop: on('chat:drop')
    },
    remote: {
      state: () => call('rm_state'), hostSet: (p) => call('rm_host_set', { p }), newCode: () => call('rm_new_code'),
      untrust: (id) => call('rm_untrust', { id }), forget: (id) => call('rm_forget', { id }), kick: () => call('rm_kick'),
      scan: () => call('rm_scan'), wake: (id) => call('rm_wake', { id }), connect: (p) => call('rm_connect', { p }), pair: (p) => call('rm_pair', { p }),
      disconnect: () => call('rm_disconnect'), games: (id) => call('rm_games', { id }), play: (id, game) => call('rm_play', { id, game }),
      onHost: on('rm:host'), onClient: on('rm:client')
    },
    hw: { parts: (kind) => call('hw_parts', { kind }), update: () => call('hw_update'), mine: () => call('hw_mine'), shopLook: (url) => call('hw_shop_look', { url }) },
    ai: {
      state: () => call('ai_state'), open: (id, q) => call('ai_open', { id, q }), close: (id) => call('ai_close', { id }),
      browser: (id) => call('ai_browser', { id }), file: (name, how) => call('ai_file', { name, how }), forget: () => call('ai_forget'), signout: (id) => call('ai_signout', { id }),
      localSet: (name, url, exe, id) => call('ai_local_set', { name, url, exe, id: id || 'local' }), localPick: () => call('ai_local_pick'), localFind: () => call('ai_local_find'), localRun: (id) => call('ai_local_run', { id: id || 'local' }), localLogo: (clear, id) => call('ai_local_logo', { clear: !!clear, id: id || 'local' }),
      view: (id, p, go) => call('ai_view', { id, x: p.x, y: p.y, w: p.w, h: p.h, go: go || null, themed: localStorage.getItem('twb-ai-theme') !== '0' }),
      move: (p) => call('ai_view_move', { x: p.x, y: p.y, w: p.w, h: p.h }), hide: (leave) => call('ai_view_hide', { leave: !!leave }),
      usage: () => call('ai_usage'), usageReset: (id) => call('ai_usage_reset', { id }), onUsage: on('ai:usage'), limits: () => call('ai_limits'), limitsAsk: (id, page) => call('ai_limits_ask', { id, page: !!page }),
      onChanged: on('ai:changed')
    },
    router: {
      info: () => call('rt_info'), devices: () => call('rt_devices'), maps: () => call('rt_maps'),
      add: (p) => call('rt_map_add', { p }), del: (ext, proto) => call('rt_map_del', { ext, proto }),
      rename: (key, name) => call('rt_rename', { key, name }), login: (user, pass) => call('rt_login', { user, pass }), browser: () => call('rt_browser'),
      view: (p, go) => call('rt_view', { x: p.x, y: p.y, w: p.w, h: p.h, go: go || null }), move: (p) => call('rt_view_move', { x: p.x, y: p.y, w: p.w, h: p.h }), hide: () => call('rt_view_hide')
    },
    looks: {
      state: () => call('looks_state'), put: (set, kind, name, pics, hot) => call('looks_put', { set, kind, name, pics, hot: hot || null }), apply: (set, parts, colours) => call('looks_apply', { set, parts, colours }),
      undo: (parts) => call('looks_undo', { parts }), frame: (set, frame, bar) => call('looks_frame', { set, frame, bar }), explorer: () => call('proc_do', { what: 'explorer', exe: '', name: '' })
    },
    uninst: {
      drivers: () => call('un_drivers'), remove: (infs, gpu, blockWu, restore) => call('un_driver_remove', { infs, gpu: gpu || null, blockWu, restore }),
      wuDrivers: (allow) => call('un_wu_drivers', { allow }), state: () => call('un_state'), safeMode: (on, restart) => call('un_safe_mode', { on, restart }),
      apps: () => call('un_apps'), run: (id) => call('un_app_run', { id }), leftovers: (id) => call('un_leftovers', { id }), clean: (id, ids) => call('un_clean', { id, ids }), backups: () => call('un_open_backups')
    },
    rec: {
      get: () => call('rec_get'), cams: () => call('rec_cams'), set: (p) => call('rec_set', { p }), pickFolder: () => call('rec_pick_folder'), toggle: () => call('rec_toggle'),
      list: () => call('rec_list'), show: (name) => call('rec_show', { name }), cut: (name) => call('rec_cut', { name }), remove: (names) => call('rec_remove', { names }),
      onState: on('rec:state'), onSaved: on('rec:saved')
    },
    tweaks: {
      state: () => call('tw_state'),
      apply: (changes) => call('tw_apply', { changes }),
      run:   (id) => call('tw_run', { id }),
      restart: (what) => call('tw_restart', { what }),
      log:   () => call('tw_log'),
      store: (id) => call('tw_store', { id })
    },
    snip: {
      state: () => call('snip_state'), take: (mode, delay, win) => call('snip_take', { mode, delay, win: win || null }), windows: () => call('snip_windows'), set: (key, value) => call('snip_set', { key, value }),
      pickFolder: () => call('snip_pick_folder'), openFolder: () => call('snip_open_folder'), copy: (name) => call('snip_copy', { name }),
      del: (name) => call('snip_delete', { name }), saveAs: (name) => call('snip_save_as', { name }), reveal: (name) => call('snip_reveal', { name }),
      data: (name) => call('snip_data', { name }), onNew: on('snip:new')
    },
    soft: {
      open: (kind) => call('sw_open', { kind }), reopen: (kind, path) => call('sw_reopen', { kind, path }), recent: (kind) => call('sw_recent', { kind }),
      forget: (kind, path) => call('sw_forget', { kind, path }), reveal: (kind, path) => call('sw_reveal', { kind, path }), rename: (kind, path, name) => call('sw_rename', { kind, path, name }),
      save: (o) => call('sw_save', { kind: o.kind, path: o.path || null, name: o.name || '', text: o.text ?? null, b64: o.b64 ?? null, enc: o.enc || null, ext: o.ext || null })
    },
    notify: {
      list: () => call('notify_list'), check: () => call('notify_check'),
      setSource: (id, on) => call('notify_set_source', { id, on }), addSource: (src) => call('notify_add_source', { src }),
      removeSource: (id) => call('notify_remove_source', { id }), clear: (kind) => call('notify_clear', { kind }),
      openApp: (url) => call('notify_open_app', { url }), scanPc: () => call('notify_scan_pc'), upgrade: (id) => call('notify_upgrade', { id }), auto: (ids, on) => call('notify_auto', { ids, on }),
      notes: (id, version) => call('notify_notes', { id, version }), ghNotes: (repo, tag) => call('notify_gh_notes', { repo, tag }), webNotes: (name, url) => call('notify_web_notes', { name, url }),
      onNew: on('notify:new'), onStatus: on('notify:status'), onApps: on('notify:apps'), onPc: on('notify:pc')
    },
    ocr: {
      get: () => call('ocr_get'), langs: () => call('ocr_langs_cmd'), set: (p) => call('ocr_set', { p }), select: () => call('ocr_select'),
      start: () => call('ocr_start'), stop: () => call('ocr_stop'), install: (tags) => call('ocr_install', { tags }),
      onStatus: on('ocr:status'), onLines: on('ocr:lines'), onRegion: on('ocr:region')
    },
    clicker: {
      get: () => call('clk_get'), set: (p) => call('clk_set', { p }), start: (t) => call('clk_start', { t }), config: (t) => call('clk_config', { t }), stop: () => call('clk_stop'),
      record: () => call('clk_record'), stopRecord: () => call('clk_stop_record'), play: (m) => call('clk_play', { m }), pick: () => call('clk_pick'),
      onStatus: on('clk:status'), onRecorded: on('clk:recorded')
    },
    cleaner: {
      rules: () => call('clean_rules'), analyze: (ids) => call('clean_analyze', { list: ids }), run: (ids) => call('clean_run', { list: ids }),
      regCats: () => call('reg_cats'), regScan: (cats) => call('reg_scan', { cats }), regFix: (ids) => call('reg_fix', { list: ids }),
      regIgnore: (id) => call('reg_ignore', { id }), regBackups: () => call('reg_backups'), regRestore: (name) => call('reg_restore', { name }),
      regOpenBackups: () => call('reg_open_backups'),
      onProgress: on('clean:progress')
    },
    video: {
      pick: () => call('vcut_pick'), openDropped: () => call('vcut_open_dropped'), cut: (p) => call('vcut_cut', { p }), render: (p) => call('vedit_render', { p }), cancel: () => call('vcut_cancel'),
      recent: () => call('vcut_recent'), show: (i) => call('vcut_show', { i }), status: () => call('vcut_status'), prefs: () => call('vcut_prefs'),
      pickSaveDir: () => call('vcut_pick_save_dir'), sameFolder: () => call('vcut_same_folder'), onDropped: on('vcut:dropped'), dropsNative: true,
      onProgress: on('vcut:progress')
    },
    keys: {
      state: () => call('kb_state'), set: (binds) => call('kb_set', { binds }), scan: () => call('kb_scan'), onGo: on('kb:go'),
      apps: () => call('kb_apps'), pickFile: () => call('kb_pick_file'), pause: (on) => call('kb_pause', { on: !!on }),
      macros: () => call('kb_macros'), setMacros: (macros) => call('kb_macros_set', { macros }), testMacro: (id) => call('kb_macro_test', { id }), playing: () => call('kb_playing'),
      games: { list: () => call('gk_list'), add: () => call('gk_add'), remove: (id) => call('gk_remove', { id }), rename: (id, name) => call('gk_rename', { id, name }), read: (id) => call('gk_read', { id }) }
    },
    drivers: { devices: () => call('drv_devices'), peripherals: () => call('drv_peripherals'), wu: () => call('drv_wu'), wuInstall: (ids) => call('drv_wu_install', { ids }), nvInstall: () => call('drv_nv_install'), openApp: (name) => call('drv_app_open', { name }), onProgress: on('drv:progress'), nvidia: () => call('drv_nvidia'),
      apps: (located) => call('drv_apps', { located: located || [] }), open: (url) => call('drv_open', { url }),
      locate: (name) => call('drv_locate', { name }), run: (path) => call('drv_run', { path }), upgrade: (id) => call('notify_upgrade', { id }), install: (id) => call('drv_install', { id }) },
    onedrive: { state: () => call('od_state'), favs: (favs, shown) => call('od_favs', { favs, shown: !!shown }), phone: (on, name) => call('od_phone', { on: !!on, name }), onPhone: on('onedrive:phone') },
    photos: { folders: (root) => call('photos_folders', { root }), scan: (folders, dest, people, country) => call('photos_scan', { folders, dest, people: !!people, country: country || '' }), stop: () => call('photos_stop'), go: (groups) => call('photos_go', { groups }), logs: () => call('photos_logs'), undo: (id) => call('photos_undo', { id }), onProgress: on('photos:progress') },
    prof: { get: (game, name, extra, region) => call('prof_get', { game, name, extra: extra || '', region: region || '' }), open: (id) => call('prof_open', { id }) },
    ach: { list: (all) => call('ach_list', { all: !!all }), game: (appid, all) => call('ach_game', { appid: String(appid), all: !!all }) },
    repair: { parts: () => call('rep_parts'), part: (id, again) => call('rep_part', { id, again: !!again }), windows: () => call('rep_windows'), caches: () => call('rep_caches'), cacheClear: (ids) => call('rep_cache_clear', { ids }),
      crashes: (plat, id) => call('rep_crashes', { plat, id }), games: () => call('rep_games'), game: (plat, id) => call('rep_game', { plat, id }), run: (plat, id, what, on) => call('rep_do', { plat, id, what, on: !!on }), onStep: on('repair:step') },
    rain: { state: () => call('rn_state'), set: (o) => call('rn_set', { power: o.power ?? null, mode: o.mode ?? null, boot: o.boot ?? null, book: o.book ?? null }), put: (item, ini, pos) => call('rn_put', { item, ini, pos }), del: (id) => call('rn_del', { id }), move: (id, x, y) => call('rn_move', { id, x, y }),
      hide: (hide, show) => call('rn_hide', { hide, show }), fonts: () => call('rn_fonts'), pick: (kind) => call('rn_pick', { kind }), install: () => call('rn_install'), manage: () => call('rn_manage'), packs: () => call('rn_packs'),
      packOn: (config, file, win) => call('rn_pack_on', { config, file: file ?? null, win: win ?? null }), packDel: (root) => call('rn_pack_del', { root }), packFile: () => call('rn_pack_file'), shop: (tag, pg) => call('rn_shop', { tag, pg }), shopInfo: (slug) => call('rn_shop_info', { slug }), shopGet: (slug) => call('rn_shop_get', { slug }), open: (slug) => call('rn_open', { slug }) },
    mods: { games: () => call('mods_games'), find: (q) => call('mods_find_game', { q }), browse: (src, key, q, sort, cat, page) => call('mods_browse', { src, key, q, sort, cat, page }), cats: (src, key, gid) => call('mods_cats', { src, key, gid }),
      info: (src, key, id, gid) => call('mods_info', { src, key, id, gid }), install: (plat, id, src, sid, info) => call('mods_install', { plat, id, src, sid, info }), fetch: (plat, id, src, key, sid, info) => call('mods_fetch', { plat, id, src, key, sid, info }),
      fetchStop: () => call('mods_fetch_stop'), take: () => call('mods_take'), fromFile: (plat, id) => call('mods_from_file', { plat, id }), open: (url, steam) => call('mods_open', { url, steam: !!steam }), installed: () => call('mods_installed'),
      toggle: (id, on) => call('mods_toggle', { id, on: !!on }), remove: (id) => call('mods_remove', { id }), folder: (plat, id, what) => call('mods_folder', { plat, id, what }), onState: on('mods:state') },
    wish: { search: (q) => call('wish_search', { q }), info: (appid, cs) => call('wish_info', { appid, cs }), open: (kind, id) => call('wish_open', { kind, id }), tell: (title, text) => call('wish_tell', { title, text }) },
    freeGames: { list: (force) => call('fg_list', { force: !!force }), open: (id, page) => call('fg_open', { id, page: !!page }),
      apps: () => call('fg_apps'), claim: (id) => call('fg_claim', { id }),
      info: (id) => call('fg_info', { id }), steamPage: (id) => call('fg_steam_page', { id }), keySite: (id) => call('fg_key_site', { id }),
      sales: () => call('sales_list'), openSale: (url) => call('sales_open', { url }) },
    // My files (chapter X)
    files: {
      places: () => call('fx_places'), quick: () => call('fx_quick'), list: (path) => call('fx_list', { path }), dirs: (path, hidden) => call('fx_dirs', { path, hidden: !!hidden }),
      stamp: (path) => call('fx_stamp', { path }), open: (path, how) => call('fx_open', { path, how: how || '' }), newItem: (dir, kind) => call('fx_new', { dir, kind }),
      rename: (path, name) => call('fx_rename', { path, name }), remove: (paths, permanent) => call('fx_delete', { paths, permanent: !!permanent }),
      transfer: (paths, dest, mov) => call('fx_transfer', { paths, dest, mov: !!mov }), clipGet: () => call('fx_clip_get'), clipSet: (paths, cut) => call('fx_clip_set', { paths, cut: !!cut }),
      search: (root, query, hidden) => call('fx_search', { root, query, hidden: !!hidden }), searchStop: () => call('fx_search_stop'),
      thumb: (path, size) => call('fx_thumb', { path, size }), peek: (path) => call('fx_peek', { path }), size: (path) => call('fx_size', { path }), sizeSel: (path) => call('fx_size_sel', { path }),
      zip: (paths, dest) => call('fx_zip', { paths, dest }), unzip: (path) => call('fx_unzip', { path }),
      bin: () => call('fx_bin'), binRestore: (ids) => call('fx_bin_restore', { ids }), binEmpty: () => call('fx_bin_empty'),
      network: (host) => call('fx_network', { host: host || '' }), pin: (path, on) => call('fx_pin', { path, on: !!on }),
      props: (path) => call('fx_props', { path }), setAttr: (path, readonly, hidden) => call('fx_set_attr', { path, readonly: readonly ?? null, hidden: hidden ?? null }),
      unblock: (path) => call('fx_unblock', { path }), label: (letter, label) => call('fx_label', { letter, label }),
      mount: (path) => call('fx_mount', { path }), eject: (letter) => call('fx_eject', { letter })
    },
    winset: {
      read: (cat) => call('ws_read', { cat }),
      set:  (cat, id, value) => call('ws_set', { cat, id, value }),
      act:  (cat, id) => call('ws_act', { cat, id }),
      batch: (items) => call('ws_batch', { items }),
      open: (key) => call('ws_open', { key }), onChanged: on('ws:changed'),
      icons: (paths) => call('ws_icons', { paths })
    },
    alarm: {
      set:    (at, label) => call('alarm_set', { at, label }),
      clear:  () => call('alarm_clear'),
      onRing: (cb) => { T.event.listen('alarm:ring', () => cb(), { target: me }); }
    },
    app: {
      settings:    () => call('app_settings'),
      setSettings: (p) => call('app_set_settings', { p }),
      // the tray icon's Profiles ▸ menu
      trayProfiles:  (list, active) => fire('tray_profiles', { list, active }),
      onTrayProfile: on('tray:profile'),
      onTrayManage:  on('tray:profiles'),
      onTrayDouble:  on('tray:dbl')
    },
    // ⚙ Settings › Backup: the whole book in one file
    backup: {
      export:  (storage) => call('backup_export', { storage }),
      pick:    () => call('backup_pick'),
      restore: () => call('backup_restore'),
      restart: async () => { await keepNow(); fire('backup_restart'); }
    },
    profiles: {
      swap: (from, storage, to, keep) => call('profile_switch', { from, storage, to, keep: keep || [] }),
      forget: (id) => call('profile_forget', { id })
    },
    about: {
      info:          () => call('app_info'),
      checkUpdate:   () => call('app_check_update'),
      open:          (what) => call('app_open', { what }),
      security:      () => call('app_security'),
      installUpdate: async () => { await keepNow(); return call('app_install_update'); },
      onUpdateProgress: on('update:progress'),
      onUpdateFound:    on('update:found'),
      // an installer (+ .sig) waiting on this PC
      localScan:       () => call('upd_scan'),
      localPick:       () => call('upd_pick'),
      localPickFolder: () => call('upd_pick_folder'),
      localInstall:    async (token) => { await keepNow(); return call('upd_install', { token }); },
      onLocalProgress: on('upd:local'),
      onLocalFound:    on('upd:found')
    },
    bookmarks: { scan: () => call('bm_scan'), file: () => call('bm_file') },
    gtools: { wiki: (url) => call('gt_wiki', { url }), wikiPage: (api, title) => call('gt_wiki_page', { api, title }), wikiSearch: (api, q) => call('gt_wiki_search', { api, q }),
      open: (url) => call('gt_open', { url }), mapPick: () => call('gt_map_pick'), mapForget: (src) => call('gt_map_forget', { src }),
      web: { view: (url, p, go) => call('gt_web_view', { url, x: p.x, y: p.y, w: p.w, h: p.h, go: go || null }), move: (p) => call('gt_web_move', { x: p.x, y: p.y, w: p.w, h: p.h }), hide: (leave) => call('gt_web_hide', { leave: !!leave }), url: () => call('gt_web_url'), onUrl: on('gt:web-url') } },
    onState: on('win-state'),
    onGoto:  on('nav:goto')
  });

  /* ---- title bar dragging: Electron did this from the CSS (-webkit-app-region: drag) ---- */
  const NO_DRAG = 'button, a, input, select, textarea, label, [contenteditable], .tb-controls';
  const region = (el) => {
    const s = getComputedStyle(el);
    return s.getPropertyValue('-webkit-app-region') || s.getPropertyValue('app-region') || '';
  };
  const inDragArea = (target) => {
    for (let el = target; el && el.nodeType === 1; el = el.parentElement) {
      const r = region(el).trim();
      if (r === 'no-drag') return false;
      if (r === 'drag') return true;
    }
    // the engine does not report the region: fall back to the title bar itself
    return !!(target.closest && target.closest('.titlebar') && !target.closest(NO_DRAG));
  };
  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !inDragArea(e.target)) return;
    e.preventDefault();
    if (document.documentElement.classList.contains('desk')) return;   // the book is the desktop: it stays where it is
    if (e.detail === 2) fire('win_maximize');      // double-click the title bar: maximize / restore
    else fire('win_drag');
  });

  // animations wait while the book is not in front (a game or another program has the focus, or it is hidden)
  const awayNow = () => document.documentElement.classList.toggle('twb-away', document.hidden || !document.hasFocus());
  window.addEventListener('focus', awayNow); window.addEventListener('blur', awayNow);
  document.addEventListener('visibilitychange', awayNow);

  // the page has drawn itself: show the window (the old Electron version's ready-to-show)
  const ready = () => requestAnimationFrame(() => fire('app_ready'));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();

  // is the window really drawn? With a stuck graphics driver no picture ever arrives and the (see-through) window
  // stays empty. Each time the book comes on screen it looks for pictures; 7 seconds without one → gfx_stuck,
  // and the book starts again without graphics acceleration (gfx.rs)
  let watching = 0;
  function watchDraw() {
    clearInterval(watching); if (document.hidden) return;
    let drawn = 0, dry = 0;
    const frame = () => { drawn++; if (drawn < 5) requestAnimationFrame(frame); else { clearInterval(watching); fire('gfx_ok'); } };
    requestAnimationFrame(frame);
    let last = 0;
    watching = setInterval(() => {
      if (document.hidden) return clearInterval(watching);
      if (drawn !== last) { last = drawn; dry = 0; return; }
      if (++dry < 7) return;
      dry = 0; call('gfx_stuck').then((done) => { if (done) clearInterval(watching); }).catch(() => {});
    }, 1000);
  }
  document.addEventListener('visibilitychange', watchDraw); watchDraw();
  call('gfx_soft').then((soft) => { window.__twbSoftGfx = !!soft; if (soft) setTimeout(() => window.TwbSoft && window.TwbSoft.toast('The graphics driver is stuck, so the book runs without graphics acceleration. Restart the PC to fix it.', '⚠'), 2500); }).catch(() => {});
})();
