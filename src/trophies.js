/* =========================================================
   TROPHIES — the book's own achievements, and how you use the book
   Left page:  your book in numbers (time, days, favourite chapters, what you did)
   Right page: the trophies, in four levels
   Counted only on this PC (localStorage 'twb-book'), only while you use the book,
   and an action counts when it really worked on the PC (bridge.js tells it).
   Medium, hard and extreme trophies ask for days, weeks and months, never only for
   many clicks — so nobody finishes them in a day.
   ========================================================= */
(function () {
  const KEY = 'twb-book', TICK = 15000, GB = 1024 ** 3;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fresh = () => ({ v: 1, since: Date.now(), days: {}, dn: 0, run: 0, best: 0, last: '', mon: [0, ''], secs: 0, opens: 0, turns: 0,
    ch: {}, act: {}, hr: Array(24).fill(0), th: {}, bytes: 0, nights: [0, ''], early: [0, ''], got: {}, seen: 0, off: false });
  let S = fresh();
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object' && o.days) S = Object.assign(S, o); } catch {}

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const back = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n);
  const menus = () => window.HawkzyMenus || [];
  const num = (n) => Math.round(n).toLocaleString('en-GB');

  /* ---------- saving: seldom, so the disk has nothing to do ---------- */
  let dirty = false, saveT = 0, due = 0;
  const write = () => { clearTimeout(saveT); saveT = 0; if (!dirty || window.__twbRestoring) return; dirty = false; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  const soon = (ms = 60000) => { dirty = true; const at = Date.now() + ms; if (saveT && due <= at) return; clearTimeout(saveT); due = at; saveT = setTimeout(write, ms); };

  /* ---------- counting ---------- */
  let last = Date.now(), chap = '', input = Date.now(), order = -1, stay = 0, L = null, R = null;
  const active = () => !document.hidden && (document.hasFocus() ? Date.now() - input < 300000 : Date.now() - input < 120000);
  ['pointerdown', 'pointermove', 'keydown', 'wheel'].forEach((e) => addEventListener(e, () => { input = Date.now(); }, { capture: true, passive: true }));
  const today = (d) => {
    const k = iso(d || new Date());
    if (!S.days[k]) { S.days[k] = [0, 0, 0]; const ks = Object.keys(S.days); if (ks.length > 800) ks.sort().slice(0, ks.length - 800).forEach((x) => delete S.days[x]); }
    return S.days[k];                                    // [seconds, pages turned, things done]
  };
  const once = (p, k) => { if (p[1] !== k) { p[0]++; p[1] = k; } };      // counts a day (or month) one time
  // the time since the last look goes to today, this hour, this chapter and this theme
  function mark() {
    const now = Date.now(), dt = Math.min(now - last, TICK + 5000) / 1000; last = now;
    if (S.off || dt <= 0 || !active()) return;
    const d = new Date(), k = iso(d), day = today(d), h = d.getHours(), was = day[0];
    day[0] += dt; S.secs += dt; S.hr[h] += dt;
    if (chap && S.ch[chap]) S.ch[chap].s += dt;
    const th = document.documentElement.dataset.twbTheme; if (th) S.th[th] = (S.th[th] || 0) + dt;
    if (was < 60 && day[0] >= 60 && S.last !== k) {                        // a day counts after one minute in the book
      S.dn++; S.run = S.last === iso(back(d, 1)) ? S.run + 1 : 1; S.best = Math.max(S.best, S.run); S.last = k;
      once(S.mon, k.slice(0, 7));
      if (k.slice(5) === '01-01') S.ny = 1;
      if (d.getDay() === 5 && d.getDate() === 13) S.f13 = 1;
    }
    if (h < 5) once(S.nights, k); else if (h < 8) once(S.early, k);
    soon(); check();
  }
  function page(name, i) {
    mark(); clearTimeout(stay); chap = name || ''; if (!name || S.off) return;
    const c = S.ch[name] = S.ch[name] || { n: 0, s: 0, d: 0, l: '' };
    c.n++; S.turns++; today()[1]++;
    order = i === 0 ? 0 : i === order + 1 ? i : -1;
    if (order > 0 && order === menus().length - 1) S.through = 1;          // read from the first page to the last
    stay = setTimeout(() => { const k = iso(new Date()); if (c.l !== k) { c.l = k; c.d++; soon(); check(); } }, 5000);      // a day in a chapter: you stayed 5 seconds
    soon(); check();
  }
  function act(id, n) {
    if (S.off) return;
    const a = S.act[id] = S.act[id] || { n: 0, d: 0, l: '', t: 0 }, now = Date.now(), k = iso(new Date());
    if (id === 'ai' && now - (a.t || 0) < 600000) return;                  // one AI visit, not every time its window moves
    a.n += n || 1; a.t = now; if (a.l !== k) { a.l = k; a.d++; }
    today()[2] += 1;
    soon(5000); check(); paintSoon();
  }

  /* ---------- what really happened on the PC (called by the bridge with the app core's answer) ---------- */
  const DO = {
    games_launch: 'game', games_plat_play: 'game', clean_run: 'clean', reg_fix: 'clean', ws_set: 'win', tw_apply: 'win',
    notify_upgrade: 'upd', drv_wu_install: 'upd', drv_nv_install: 'upd', games_update_game: 'upd',
    sw_save: 'make', vcut_cut: 'make', vedit_render: 'make',
    fx_transfer: 'files', fx_rename: 'files', fx_new: 'files', fx_delete: 'files', fx_zip: 'files', fx_unzip: 'files',
    ai_open: 'ai', ai_view: 'ai', kb_set: 'keys', kb_macros_set: 'keys', fg_claim: 'claim', backup_export: 'backup',
    ocr_start: 'tools', clk_start: 'tools', rm_connect: 'remote', rm_play: 'remote', un_app_run: 'uninst', un_clean: 'uninst', un_driver_remove: 'uninst'
  };
  function did(cmd, args, r) {
    const id = DO[cmd]; if (!id) return;
    if (r === false || (r && typeof r === 'object' && (r.error || r.ok === false || r.cancelled || r.canceled))) return;
    if (cmd === 'sw_save' && !r) return;                                   // the save window was closed
    if (cmd === 'backup_export' && !r) return;
    if (cmd === 'reg_fix' && !(r && r.fixed)) return;
    if (cmd === 'drv_wu_install' && !(r && r.done)) return;
    if (cmd === 'tw_apply' && r && Array.isArray(r.results) && !r.results.some((x) => x.ok !== false)) return;
    if (cmd === 'clean_run') {
      const rs = Object.values((r && r.results) || {}), b = rs.reduce((t, x) => t + (+x.bytes || 0), 0);
      if (!b && !rs.some((x) => x.done)) return;
      S.bytes += b;
    }
    act(id);
  }
  window.__twbDid = (cmd, args, r) => { try { did(cmd, args, r); } catch (e) { console.error(e); } };
  const hz = window.hawkzy;
  if (hz && hz.snip && hz.snip.onNew) hz.snip.onNew(() => act('shot'));      // also the ones taken with a keybind
  if (hz && hz.rec && hz.rec.onSaved) hz.rec.onSaved(() => act('rec'));

  /* ---------- the trophies ---------- */
  const A = (id) => S.act[id] || { n: 0, d: 0 };
  const chapters = () => menus().filter((m) => m.name !== 'Trophies').map((m) => S.ch[m.name] || { n: 0, d: 0, s: 0 });
  const KINDS = {
    game: ['Games started', 'Gaming'], clean: ['Clean-ups', 'Advanced'], win: ['Windows settings changed', 'Settings'], upd: ['Apps and drivers updated', 'Notifications'],
    shot: ['Screenshots', 'Software'], rec: ['Recordings', 'Software'], make: ['Files saved from the book’s programs', 'Software'], files: ['Files moved, copied or tidied', 'My files'],
    ai: ['AI visits', 'AI'], keys: ['Keybinds and macros set', 'Keybinds'], claim: ['Free games claimed', 'Gaming'], backup: ['Backups of the book', 'Settings'],
    tools: ['Autoclicker and translator runs', 'Handy Tools'], remote: ['Remote connections', 'Remote'], uninst: ['Programs and drivers removed', 'Software'],
    search: ['Searches in the book', 'Main'], dice: ['Dice rolled', 'Gaming Tools']
  };
  const wishes = () => { try { return (JSON.parse(localStorage.getItem('twb-wish') || '[]') || []).length; } catch { return 0; } };
  const themes = (secs) => Object.values(S.th).filter((x) => x >= secs).length;
  const days = (id, of) => () => [[A(id).d, of, 'days']];
  // level, id, icon, name, what to do, where you are: [have, need, unit]…
  const T = [
    ['e', 'first', 'About', 'First page', 'Open a chapter', () => [[S.turns, 1, '']]],
    ['e', 'toc', 'Main', 'Table of contents', 'Visit every chapter once', () => [[chapters().filter((c) => c.n).length, chapters().length, 'chapters']]],
    ['e', 'days3', 'Main', 'Coming back', 'Use the book on 3 different days', () => [[S.dn, 3, 'days']]],
    ['e', 'look', 'look', 'Dressing room', 'Wear 3 different themes for a minute each', () => [[themes(60), 3, 'themes']]],
    ['e', 'play', 'Gaming', 'Press start', 'Start a game from the book', () => [[A('game').n, 1, '']]],
    ['e', 'shot', 'Software', 'Say cheese', 'Take a screenshot with the book', () => [[A('shot').n, 1, '']]],
    ['e', 'clean', 'Advanced', 'Spring cleaning', 'Clean something with the Windows cleaner', () => [[A('clean').n, 1, '']]],
    ['e', 'find', 'find', 'Seek and find', 'Open 5 things with Search the book', () => [[A('search').n, 5, '']]],
    ['e', 'dice', 'Gaming Tools', 'Let it roll', 'Roll the dice 10 times', () => [[A('dice').n, 10, 'rolls']]],
    ['e', 'win', 'Settings', 'Under the hood', 'Change a Windows setting from the book', () => [[A('win').n, 1, '']]],
    ['e', 'wish', 'Gaming', 'Dear Santa', 'Put a game on your wishlist', () => [[wishes(), 1, '']]],
    ['e', 'backup', 'My files', 'Safety net', 'Save a backup of the book', () => [[A('backup').n, 1, '']]],

    ['m', 'days20', 'Main', 'Regular reader', 'Use the book on 20 different days', () => [[S.dn, 20, 'days']]],
    ['m', 'week', 'fire', 'A full week', 'Use the book 7 days in a row', () => [[S.best, 7, 'days in a row']]],
    ['m', 'h25', 'clock', 'Page-turner', 'Spend 25 hours in the book', () => [[S.secs / 3600, 25, 'hours']]],
    ['m', 'read5', 'About', 'Well read', 'Read every chapter on 5 different days', () => [[chapters().filter((c) => c.d >= 5).length, chapters().length, 'chapters']]],
    ['m', 'play15', 'Gaming', 'Game night', 'Start games from the book on 15 days', days('game', 15)],
    ['m', 'shot10', 'Software', 'Photographer', 'Take screenshots on 10 days', days('shot', 10)],
    ['m', 'rec5', 'rec', 'Director', 'Record your screen on 5 days', days('rec', 5)],
    ['m', 'make10', 'pen', 'Writer’s desk', 'Save your own work on 10 days', days('make', 10)],
    ['m', 'files10', 'My files', 'Filing clerk', 'Move, copy or tidy files on 10 days', days('files', 10)],
    ['m', 'clean8', 'Advanced', 'Housekeeper', 'Clean on 8 days and free 20 GB in all', () => [[A('clean').d, 8, 'days'], [S.bytes / GB, 20, 'GB']]],
    ['m', 'upd6', 'Notifications', 'Always fresh', 'Update apps or drivers on 6 days', days('upd', 6)],
    ['m', 'ai10', 'AI', 'Good company', 'Visit an AI on 10 days', days('ai', 10)],
    ['m', 'look8', 'look', 'Full wardrobe', 'Wear 8 different themes for an hour each, over at least 14 days', () => [[themes(3600), 8, 'themes'], [S.dn, 14, 'days']]],
    ['m', 'owl', 'moon', 'Night owl', 'Read between midnight and 5 on 7 nights', () => [[S.nights[0], 7, 'nights']]],
    ['m', 'lark', 'sun', 'Early bird', 'Read between 5 and 8 in the morning on 7 days', () => [[S.early[0], 7, 'mornings']]],

    ['h', 'days100', 'Main', 'Bookworm', 'Use the book on 100 different days', () => [[S.dn, 100, 'days']]],
    ['h', 'run30', 'fire', 'Unbroken month', 'Use the book 30 days in a row', () => [[S.best, 30, 'days in a row']]],
    ['h', 'h150', 'clock', 'Lost in the pages', 'Spend 150 hours in the book', () => [[S.secs / 3600, 150, 'hours']]],
    ['h', 'read25', 'About', 'Knows it by heart', 'Read every chapter on 25 different days', () => [[chapters().filter((c) => c.d >= 25).length, chapters().length, 'chapters']]],
    ['h', 'play100', 'Gaming', 'Home launcher', 'Start games from the book on 100 days', days('game', 100)],
    ['h', 'jack', 'Handy Tools', 'Jack of all trades', 'Do 10 kinds of things, each on 20 days', () => [[Object.values(S.act).filter((a) => a.d >= 20).length, 10, 'kinds']]],
    ['h', 'make60', 'pen', 'Life’s work', 'Save your own work on 60 days', days('make', 60)],
    ['h', 'clean200', 'Advanced', 'Spotless', 'Clean on 26 days and free 150 GB in all', () => [[A('clean').d, 26, 'days'], [S.bytes / GB, 150, 'GB']]],
    ['h', 'turn', 'turn', 'Worn corners', 'Turn 5,000 pages over at least 60 days', () => [[S.turns, 5000, 'pages'], [S.dn, 60, 'days']]],

    ['x', 'year', 'sun', 'A year in the book', 'Use the book on 365 different days', () => [[S.dn, 365, 'days']]],
    ['x', 'run100', 'fire', 'The unbroken spine', 'Use the book 100 days in a row', () => [[S.best, 100, 'days in a row']]],
    ['x', 'all', 'cup', 'The whole library', 'Earn every other trophy', () => [[T.filter((t) => t[1] !== 'all' && S.got[t[1]]).length, T.length - 1, 'trophies']]],

    // surprises: what to do is told when they are earned
    ['e', 'through', 'About', 'Cover to cover', 'Turn from the first chapter to the last, one by one', () => [[S.through || 0, 1, '']], true],
    ['m', 'ny', 'sun', 'New year, new chapter', 'Open the book on 1 January', () => [[S.ny || 0, 1, '']], true],
    ['m', 'f13', 'moon', 'Not superstitious', 'Open the book on a Friday the 13th', () => [[S.f13 || 0, 1, '']], true]
  ];
  const LEVEL = { e: ['Easy', 'e'], m: ['Medium', 'm'], h: ['Hard', 'h'], x: ['Extreme', 'x'] };
  const part = (t) => Math.min(...t[5]().map(([a, b]) => Math.min(1, b ? a / b : 0)));

  function check() {
    if (menus().length < 2) return;                                        // the chapters are not there yet
    const won = [];
    for (const t of T) if (!S.got[t[1]] && part(t) >= 1) { S.got[t[1]] = Date.now(); won.push(t); }
    if (!won.length) return;
    if (chap === 'Trophies') S.seen = Object.keys(S.got).length;
    soon(1500); badge(); tell(won); paintSoon();
  }
  function badge() {
    const li = document.querySelector('#menu li[data-chapter="Trophies"]'); if (!li) return;
    const n = Object.keys(S.got).length - (S.seen || 0); let b = li.querySelector('.menu-badge');
    if (n > 0) { if (!b) { b = document.createElement('span'); b.className = 'menu-badge'; li.appendChild(b); } b.textContent = n; } else if (b) b.remove();
  }
  function tell(won) {
    const box = document.getElementById('app'); if (!box) return;
    let w = box.querySelector('.hz-toasts'); if (!w) { w = document.createElement('div'); w.className = 'hz-toasts'; box.appendChild(w); }
    const top = won.slice().sort((a, b) => 'emhx'.indexOf(b[0]) - 'emhx'.indexOf(a[0]))[0], el = document.createElement('div');
    el.className = 'hz-toast hi tr-toast';
    el.innerHTML = `${medal(top, true)}<div><small>Trophy earned · ${LEVEL[top[0]][0]}</small><b>${esc(top[3])}${won.length > 1 ? ` + ${won.length - 1} more` : ''}</b><span>${esc(top[4])}</span></div>`;
    el.onclick = () => { const i = menus().findIndex((m) => m.name === 'Trophies'); if (i >= 0 && window.HawkzyGo) window.HawkzyGo(i); el.remove(); };
    w.appendChild(el); setTimeout(() => el.classList.add('out'), 8000); setTimeout(() => el.remove(), 8600);
    if (window.HawkzyFx && window.HawkzyFx.chime) window.HawkzyFx.chime();
  }

  /* ---------- drawings ---------- */
  const OWN = {
    look: 'M12 3a9 9 0 1 0 0 18c1.6 0 2-1 1.6-2.2-.5-1.5.4-2.8 2-2.8H18a3 3 0 0 0 3-3.2C20.6 7 16.8 3 12 3z M7.5 12h.01 M9.5 8h.01 M14.5 8h.01',
    find: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z M15.5 15.5L21 21', fire: 'M12 21c4 0 6.5-2.6 6.5-6.2 0-4-3-5.8-3.5-9.8-2.5 1-4 3-4 5.5-1-.5-1.6-1.4-1.8-2.5C7 9.8 5.5 12 5.5 14.8 5.5 18.4 8 21 12 21z',
    clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 7v5l3.5 2', rec: 'M3 7h12v10H3z M15 10.5l6-3v9l-6-3', pen: 'M4 20l1-4L16 5l3 3L8 19z M14 7l3 3', moon: 'M19 14.5A8 8 0 1 1 9.5 5a6.5 6.5 0 0 0 9.5 9.5z',
    sun: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M12 2.5v2.5 M12 19v2.5 M2.5 12H5 M19 12h2.5 M5.3 5.3L7 7 M17 17l1.7 1.7 M5.3 18.7L7 17 M17 7l1.7-1.7',
    turn: 'M4 5h7v14H4z M11 5c4 0 7 1 9 3v13c-2-2-5-2-9-2', cup: 'M7 4h10v5a5 5 0 0 1-10 0z M7 6H4c0 3 1 4.5 3.5 5 M17 6h3c0 3-1 4.5-3.5 5 M12 14v4 M8 20h8'
  };
  const glyph = (k) => (OWN[k] ? `<path d="${OWN[k]}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<use href="#${window.TwbThemes ? window.TwbThemes.iconId(k) : ''}"/>`);
  // every level has its own shape, so it is told apart without colours too: coin, shield, star, gem
  const SHAPE = { e: 'M24 3a21 21 0 1 0 0 42a21 21 0 1 0 0-42z', m: 'M24 3l18 6v14c0 11-8 18-18 22C14 41 6 34 6 23V9z',
    h: 'M24 2l6.3 6.7 9-1.7 1.2 9.1 8.2 4-4.2 8.2 2.8 8.7-9 1.7L34 47l-10-4-10 4-4.3-8.3-9-1.7 2.8-8.7-4.2-8.2 8.2-4L8.7 7l9 1.7z', x: 'M14 4h20l12 15-22 26L2 19z' };
  const medal = (t, on) => `<span class="tr-medal l-${t[0]} ${on ? 'on' : ''}"><svg viewBox="-2 0 52 50" aria-hidden="true"><path class="tr-sh" d="${SHAPE[t[0]]}"/></svg><svg class="tr-gl" viewBox="0 0 24 24" aria-hidden="true">${glyph(on || !t[6] ? t[2] : 'find')}</svg></span>`;
  const time = (s) => (s >= 36000 ? `${num(s / 3600)} h` : s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min` : s >= 1 ? 'under a minute' : '—');
  const size = (b) => (b >= 1024 * GB ? (b / GB / 1024).toFixed(1) + ' TB' : b >= GB ? (b / GB).toFixed(1) + ' GB' : b >= 1048576 ? num(b / 1048576) + ' MB' : b > 0 ? 'under 1 MB' : '—');
  const date = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  /* ---------- left page: how you use the book ---------- */
  function left() {
    return `<div class="planner trophies">
      <div class="pl-head"><span class="chap-num">Chapter XVI</span><h2 class="chap-title small">Trophies</h2></div>
      <section class="pane grow"><div class="pane-head"><h3>Your book in numbers</h3></div>
        <div class="pane-body tr-stats"></div></section>
    </div>`;
  }
  function streakNow() { const d = new Date(); return S.last === iso(d) || S.last === iso(back(d, 1)) ? S.run : 0; }
  function stats() {
    const tile = (v, n, t) => `<div class="tr-tile" title="${esc(t || '')}"><b>${v}</b><small>${n}</small></div>`;
    const done = Object.entries(S.act).filter(([k]) => KINDS[k] && k !== 'search' && k !== 'dice').reduce((n, [, a]) => n + a.n, 0);
    const now = new Date(), weeks = 26, start = back(now, (now.getDay() + 6) % 7 + (weeks - 1) * 7);
    let grid = '', months = '', lastM = -1;
    for (let w = 0; w < weeks; w++) {
      const m = back(start, -w * 7);
      if (m.getMonth() !== lastM) { if (w < weeks - 1) months += `<text x="${w * 14}" y="9">${m.toLocaleDateString('en-GB', { month: 'short' })}</text>`; lastM = m.getMonth(); }
      for (let d = 0; d < 7; d++) {
        const x = back(start, -(w * 7 + d)); if (x > now) break;
        const v = S.days[iso(x)] || [0, 0, 0], lv = v[0] < 60 ? 0 : v[0] < 600 ? 1 : v[0] < 1800 ? 2 : v[0] < 5400 ? 3 : 4;
        grid += `<rect class="d${lv}" x="${w * 14}" y="${14 + d * 14}" width="11" height="11" rx="2.5"><title>${x.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}: ${v[0] >= 1 ? `${time(v[0])} · ${num(v[1])} pages · ${num(v[2])} things done` : 'not opened'}</title></rect>`;
      }
    }
    const ch = menus().map((m) => [m.name, S.ch[m.name] || { n: 0, s: 0, d: 0 }]), top = ch.filter(([, c]) => c.n).sort((a, b) => b[1].s - a[1].s || b[1].n - a[1].n), max = Math.max(1, ...top.map(([, c]) => c.s));
    const never = ch.filter(([, c]) => !c.n).map(([n]) => n), hm = Math.max(1, ...S.hr), peak = S.hr.indexOf(Math.max(...S.hr));
    const acts = Object.entries(KINDS).map(([k, [n, ic]]) => [n, ic, A(k)]).filter(([, , a]) => a.n).sort((a, b) => b[2].n - a[2].n);
    const th = Object.entries(S.th).sort((a, b) => b[1] - a[1])[0];
    return `
      <div class="tr-tiles">
        ${tile(time(S.secs), 'Time in the book', 'Only while you are using it, not while it waits in the tray')}
        ${tile(num(S.dn), S.dn === 1 ? 'Day used' : 'Days used', 'A day counts after one minute')}
        ${tile(num(streakNow()), `Days in a row · best ${num(S.best)}`)}
        ${tile(num(S.turns), 'Pages turned')}
        ${tile(num(done), 'Things done on the PC', 'Games started, files moved, settings changed and so on, counted when they worked')}
        ${tile(size(S.bytes), 'Cleaned away')}
      </div>
      <div class="sub-h">The last half year</div>
      <svg class="tr-cal" viewBox="0 0 ${weeks * 14} 112" role="img" aria-label="Days you used the book">${months}${grid}</svg>
      <div class="tr-key">Less ${[0, 1, 2, 3, 4].map((i) => `<i class="d${i}"></i>`).join('')} More</div>
      <div class="sub-h">Your chapters</div>
      ${top.length ? `<ul class="tr-bars">${top.map(([n, c]) => `<li title="${num(c.n)} visits on ${num(c.d)} ${c.d === 1 ? 'day' : 'days'}"><svg viewBox="0 0 24 24">${glyph(n)}</svg><span>${esc(n)}</span><i><b style="width:${Math.max(1.5, c.s / max * 100).toFixed(1)}%"></b></i><em>${time(c.s)}</em><small>${num(c.n)}×</small></li>`).join('')}</ul>` : '<p class="muted-s">Turn a few pages first.</p>'}
      ${never.length ? `<p class="tr-never">Not opened yet: ${never.map((n) => `<button class="chip" data-go="${esc(n)}">${esc(n)}</button>`).join(' ')}</p>` : ''}
      <div class="sub-h">When you read</div>
      <div class="tr-hours">${S.hr.map((v, h) => `<i title="${pad(h)}:00–${pad((h + 1) % 24)}:00 · ${time(v)}"><b style="height:${v ? Math.max(3, v / hm * 100).toFixed(1) : 0}%"></b></i>`).join('')}</div>
      <div class="tr-hk"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
      ${S.secs >= 600 ? `<p class="muted-s tr-c">Mostly around ${pad(peak)}:00${th ? ` · favourite theme: ${esc((window.TwbThemes && window.TwbThemes.name && window.TwbThemes.name(th[0])) || th[0][0].toUpperCase() + th[0].slice(1))}` : ''}</p>` : ''}
      <div class="sub-h">What you did</div>
      ${acts.length ? `<ul class="tr-acts">${acts.map(([n, ic, a]) => `<li><svg viewBox="0 0 24 24">${glyph(ic)}</svg><span>${esc(n)}</span><b>${num(a.n)}</b><small>${num(a.d)} ${a.d === 1 ? 'day' : 'days'}</small></li>`).join('')}</ul>` : '<p class="muted-s">Start a game, take a screenshot or clean Windows, and it is counted here.</p>'}
      <div class="tr-foot"><span class="muted-s">Counted since ${date(S.since)}, only on this PC.</span><button class="chip tr-off ${S.off ? 'on' : ''}">${S.off ? 'Count again' : 'Pause counting'}</button><button class="chip tr-zero">Start over</button></div>`;
  }

  /* ---------- right page: the trophies ---------- */
  let view = 'all'; try { view = localStorage.getItem('twb-trophy-view') || 'all'; } catch {}
  function right() {
    return `<div class="planner trophies"><section class="pane grow"><div class="pane-head"><h3>Trophy shelf</h3></div><div class="pane-body tr-shelf"></div></section></div>`;
  }
  function card(t) {
    const got = S.got[t[1]], hide = t[6] && !got, steps = t[5](), p = got ? 1 : part(t), r = (v) => (v < 10 && v % 1 ? (Math.floor(v * 10) / 10).toFixed(1) : num(Math.floor(v)));
    return `<li class="tr-card l-${t[0]} ${got ? 'got' : ''}">${medal(t, !!got)}<div><b>${hide ? 'A surprise' : esc(t[3])}</b><span>${hide ? 'You will know when you find it' : esc(t[4])}</span>
      ${got ? `<small class="tr-on">✓ Earned ${date(got)}</small>` : hide ? '' : `<i class="tr-prog"><b style="width:${(p * 100).toFixed(1)}%"></b></i><small>${steps.map(([a, b, u]) => `${r(Math.min(a, b))} of ${num(b)}${u ? ' ' + u : ''}`).join(' · ')}</small>`}</div></li>`;
  }
  function shelf() {
    const of = (l) => T.filter((t) => t[0] === l), got = (l) => of(l).filter((t) => S.got[t[1]]).length, n = T.filter((t) => S.got[t[1]]).length;
    const sort = (l) => l.slice().sort((a, b) => !!S.got[b[1]] - !!S.got[a[1]] || !!a[6] - !!b[6]);
    const tab = (k, name) => `<button class="chip ${view === k ? 'on' : ''}" data-v="${k}">${name}</button>`;
    let body;
    if (view === 'next') { const l = T.filter((t) => !S.got[t[1]] && !t[6] && t[1] !== 'all').sort((a, b) => part(b) - part(a)).slice(0, 8); body = `<ul class="tr-cards">${l.map(card).join('')}</ul>${l.length ? '' : '<p class="muted-s">Nothing left. Well done!</p>'}`; }
    else if (view === 'got') { const l = T.filter((t) => S.got[t[1]]).sort((a, b) => S.got[b[1]] - S.got[a[1]]); body = l.length ? `<ul class="tr-cards">${l.map(card).join('')}</ul>` : '<p class="muted-s">No trophies yet. The easy ones come first.</p>'; }
    else body = Object.entries(LEVEL).map(([k, [name]]) => `<div class="sub-h">${name} <small>${got(k)} of ${of(k).length}</small></div><ul class="tr-cards">${sort(of(k)).map(card).join('')}</ul>`).join('');
    return `<div class="tr-top"><div class="tr-sum"><b>${n}</b><span>of ${T.length} trophies</span></div>
        <div class="tr-lv">${Object.entries(LEVEL).map(([k, [name]]) => `<div class="l-${k}">${medal([k, '', 'cup'], got(k) > 0)}<b>${got(k)}/${of(k).length}</b><small>${name}</small></div>`).join('')}</div></div>
      <div class="seg tr-seg">${tab('all', 'All')}${tab('next', 'Closest')}${tab('got', 'Earned')}</div>${body}`;
  }

  let paintT = 0;
  const here = () => L && L.isConnected && chap === 'Trophies' && L.querySelector('.tr-stats');
  function paint() { paintT = 0; if (!here()) return; const a = L.querySelector('.tr-stats'), b = R.querySelector('.tr-shelf'); if (!a.querySelector('.armed')) a.innerHTML = stats(); b.innerHTML = shelf(); }
  function paintSoon() { if (!paintT && here()) paintT = setTimeout(paint, 300); }
  function mount(l, r) {
    L = l; R = r; chap = 'Trophies'; S.seen = Object.keys(S.got).length; soon(5000); badge(); paint();
    L.addEventListener('click', (e) => {
      const go = e.target.closest('[data-go]'), z = e.target.closest('.tr-zero');
      if (go) { const i = menus().findIndex((m) => m.name === go.dataset.go); if (i >= 0) window.HawkzyGo(i); }
      else if (e.target.closest('.tr-off')) { mark(); S.off = !S.off; last = Date.now(); dirty = true; write(); paint(); }
      else if (z) {
        if (!z.classList.contains('armed')) { z.classList.add('armed'); z.textContent = 'Erase numbers and trophies?'; setTimeout(() => { if (z.isConnected) { z.classList.remove('armed'); z.textContent = 'Start over'; } }, 4000); return; }
        S = fresh(); last = Date.now(); dirty = true; write(); badge(); z.classList.remove('armed'); paint();
      }
    });
    R.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) { view = b.dataset.v; try { localStorage.setItem('twb-trophy-view', view); } catch {} paint(); } });
  }

  /* ---------- running ---------- */
  let beat = 0;
  setInterval(() => { mark(); if (++beat % 4 === 0) paintSoon(); }, TICK);
  document.addEventListener('visibilitychange', () => { mark(); last = Date.now(); if (document.hidden) write(); else input = Date.now(); });
  addEventListener('focus', () => { last = Date.now(); input = Date.now(); }); addEventListener('blur', mark);
  addEventListener('pagehide', () => { mark(); write(); });
  addEventListener('load', () => { if (!S.off) { S.opens++; soon(5000); } badge(); });

  window.TwbBook = { page, act };
  window.MenuTrophies = { left, right, mount };
})();
