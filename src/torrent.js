/* =========================================================
   Torrent — the book's own torrent downloader (Software › Torrent)
   Left page:  add a link or a .torrent file, and your list
   Right page: a new torrent's files before it starts, the one you picked, or the settings
   The work is done by the app core (src-tauri/src/torrent.rs, on librqbit). No ads, no other program.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const size = (b) => { b = +b || 0; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1000 && i < 4) { b /= 1024; i++; } return (i < 2 ? Math.round(b) : b < 10 ? b.toFixed(2) : b < 100 ? b.toFixed(1) : Math.round(b)) + ' ' + u[i]; };
  const speed = (b) => size(b) + '/s';
  const time = (s) => (s == null ? '' : s < 60 ? `${Math.max(1, Math.round(s))} s` : s < 3600 ? `${Math.round(s / 60)} min` : s < 86400 ? `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min` : s < 86400 * 30 ? `${Math.round(s / 86400)} days` : 'very long');
  const pct = (i) => (i.size ? Math.min(100, (i.have || 0) / i.size * 100) : 0);
  /** how long something ran: 2 d 4 h, 3 h 12 min, 45 s */
  const lasted = (ms) => { const s = Math.floor((ms || 0) / 1000); if (!s) return '—'; const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : m ? `${m} min` : `${s} s`; };
  /** how much of it another PC has: dark red → red → yellow → green */
  const RAMP = [[0, 138, 0, 20], [28, 255, 28, 38], [60, 255, 212, 0], [100, 16, 222, 96]];
  function heat(p) { p = Math.max(0, Math.min(100, p)); const i = Math.max(1, RAMP.findIndex((r) => p <= r[0])), a = RAMP[i - 1], b = RAMP[i], t = (p - a[0]) / (b[0] - a[0]); return `rgb(${[1, 2, 3].map((k) => Math.round(a[k] + (b[k] - a[k]) * t)).join(',')})`; }
  /** the bar's colour says what the torrent does: green runs (or is ready), yellow is paused, red is stopped or has an error */
  const LAMP = { go: '23,201,100', pause: '255,204,0', stop: '238,44,60' };
  const pctT = (p) => (p >= 100 ? '100%' : p >= 99.95 ? '99.9%' : p.toFixed(1) + '%');

  /* ---------- a preview without the app core: made-up torrents that move ---------- */
  const demo = (() => {
    const GB = 1073741824, now = Date.now();
    const files = [['Aurora Linux 42/aurora-42-desktop.iso', 3.1 * GB], ['Aurora Linux 42/SHA256SUMS', 412], ['Aurora Linux 42/readme.txt', 2300]];
    const cfg = { dir: 'C:\\Users\\You\\Downloads', down: 0, up: 0, after: 'stop', max: 3, maxup: 0, total: 0, downU: 'KB', upU: 'KB', port: false, portno: 0, ask: true, awake: true };
    const items = [
      { h: 'a1', name: 'Aurora Linux 42', size: 3.1 * GB, have: 1.2 * GB, dir: cfg.dir + '\\Aurora Linux 42', files: 3, added: now - 6e5, run: true, state: 'down', down: 21e6, up: 4e5, peers: 38, seeds: 31, seen: 214, shared: 3e7, pos: 1, active: 54e4, seeded: 0 },
      { h: 'a2', name: 'Open Movie Collection', size: 5.4 * GB, have: 5.4 * GB, dir: cfg.dir + '\\Open Movie Collection', files: 12, added: now - 9e7, run: false, state: 'done', down: 0, up: 0, peers: 0, seen: 0, shared: 2.1 * GB, doneAt: now - 8e7, active: 2.1e7, seeded: 1.7e7 },
      { h: 'a4', name: 'Museum Scans', size: 1.9 * GB, have: 1.9 * GB, dir: cfg.dir, files: 40, added: now - 3e8, run: true, state: 'seed', down: 0, up: 9e5, peers: 3, seen: 20, shared: 6 * GB, doneAt: now - 2.9e8, active: 2.9e8, seeded: 2.88e8 },
      { h: 'a5', name: 'City Maps 2026', size: 2.2 * GB, have: 1.7 * GB, dir: cfg.dir, files: 9, added: now - 3e6, run: true, state: 'queue', down: 0, up: 0, peers: 0, seen: 0, shared: 0, pos: 3, active: 2e5 },
      { h: 'a3', name: 'field-recordings-2026.zip', size: 0.7 * GB, have: 0.2 * GB, dir: cfg.dir, files: 1, added: now - 2e7, run: false, state: 'pause', down: 0, up: 0, peers: 0, seen: 0, shared: 0, pos: 2, active: 9e5 }];
    const cb = {}; let links = false;
    setInterval(() => items.forEach((i) => { if (i.state === 'down') { i.down = 18e6 + Math.random() * 8e6; i.have = Math.min(i.size, i.have + i.down); i.eta = (i.size - i.have) / i.down; if (i.have >= i.size) { i.state = 'done'; i.run = false; i.doneAt = Date.now(); i.down = 0; if (cb.done) cb.done({ h: i.h, name: i.name }); } } }), 1000);
    return {
      state: async () => ({ cfg: { ...cfg }, items: items.map((i) => ({ ...i })), on: true, gone: { down: 21 * GB, up: 17.4 * GB }, port: { state: cfg.port ? 'open' : 'off', port: 51413, router: 'Home router' }, free: 412 * GB }),
      look: async (src) => { await new Promise((r) => setTimeout(r, 1200)); if (!/^magnet:|^https?:|\.torrent$|^[0-9a-f]{40}$/i.test(src.trim())) throw new Error('That is not a magnet link or a .torrent'); return { h: 'n' + Date.now(), name: 'Aurora Linux 42 Server', size: files.reduce((a, f) => a + f[1], 0), peers: 21, have: false, files: files.map(([n, s], i) => ({ i, n, s, p: false })), dir: cfg.dir, free: 412 * GB }; },
      lookStop: async () => {}, add: async (h) => { items.unshift({ ...items[0], h, name: 'Aurora Linux 42 Server', have: 0, added: Date.now(), state: 'down', run: true }); return { h }; },
      arrived: async () => [], run: async (h, on, stop) => { items.forEach((i) => { if (h !== 'all' && i.h !== h) return; if (!on && !i.run && !stop) return; i.run = on; i.off = on ? '' : stop ? 'stop' : 'pause'; i.state = on ? (i.doneAt ? 'seed' : 'down') : i.doneAt ? 'done' : 'pause'; if (!on) i.down = i.up = i.peers = 0; }); let n = 0; items.filter((i) => !i.doneAt).sort((a, b) => (a.pos || 1e9) - (b.pos || 1e9)).forEach((i) => { i.pos = i.off === 'stop' ? null : ++n; }); return true; },
      remove: async (h) => { items.splice(items.findIndex((i) => i.h === h), 1); return true; },
      files: async (h) => { const it = items.find((i) => i.h === h) || items[0]; return { dir: it.dir, trackers: ['tracker.example.org'], files: files.map(([n, s], i) => ({ i, n: n.split('/').pop(), s, have: s * pct(it) / 100, on: true, p: false })) }; },
      queue: async (h, to) => { const q = items.filter((i) => !i.doneAt).sort((a, b) => a.pos - b.pos), at = q.findIndex((i) => i.h === h), x = q.splice(at, 1)[0]; q.splice(to === 'top' ? 0 : to === 'up' ? Math.max(0, at - 1) : at + 1, 0, x); q.forEach((i, n) => { i.pos = n + 1; }); return true; },
      peers: async (h) => { const t = Date.now() / 1000, on = ['down', 'seed'].includes((items.find((i) => i.h === h) || {}).state); return { trying: 12, gone: 9, seen: 214, list: !on ? [] : [['198.51.100.23', 'qBittorrent/5.1.2', h !== 'a4', 1, 31e5, 0], ['203.0.113.8', 'Transmission 4.0.6', h !== 'a4', 1, 12e5, 0], ['192.0.2.77', 'Deluge 2.1.1', false, 0.63, 4e5, 9e4], ['2001:db8::5', '', false, 0.08, 0, 2e5]].map(([ip, name, seed, has, d, u], i) => ({ a: ip, ip, port: 51000 + i, name, seed, has, down: h === 'a4' ? 0 : d * (t % 1e5), up: u * (t % 1e5), came: i === 3, wants: u > 0 })) }; },
      choose: async () => true, open: async () => true, magnet: async (h) => 'magnet:?xt=urn:btih:' + h, set: async (p) => Object.assign(cfg, p), pick: async (w) => (w === 'file' ? 'C:\\x.torrent' : 'D:\\Downloads'),
      free: async () => 900 * GB, links: async (on) => { if (on != null) links = on; return links; }, onDone: (f) => { cb.done = f; }, onArrived: () => {}, onCount: () => {}
    };
  })();
  const api = () => (window.hawkzy && window.hawkzy.torrent) || demo;

  let L = null, R = null, st = { cfg: {}, items: [], free: null }, sel = load('twb-tor-sel', ''), show = 'all', tab = 'one', tick = 0;
  let sub = 'files', who = null, sort = load('twb-tor-sort', { k: 'num', up: true });      // the lower part of a torrent's page (files | peers), its connections, the list's order
  let look = null;                 // { busy, src, at } while looking · { ...answer, on:Set, dir } when the files are known
  let queue = [], msg = '', bad = false, detail = null, detailAt = 0, armed = '', linksOn = null, fq = '';
  const say = (t, b) => { msg = t || ''; bad = !!b; const el = L && L.querySelector('.tor-msg'); if (el) { el.textContent = msg; el.className = 'tor-msg' + (bad ? ' bad' : ''); el.hidden = !msg; } };
  const errT = (e) => String((e && e.message) || e);
  const find = (h) => st.items.find((i) => i.h === h);

  /* ---------- the pages ---------- */
  function left() {
    return `<div class="only-tor tor tor-l">
      <div class="tor-add"><input class="tor-src" type="text" spellcheck="false" autocomplete="off" placeholder="Paste a magnet link or the address of a .torrent" aria-label="Magnet link or address">
        <button class="gold-btn sm tor-go">Add</button><button class="chip tor-file" title="Choose a .torrent file on this PC — or drop one on the book">.torrent file…</button></div>
      <p class="tor-msg" hidden></p>
      <div class="tor-sum"></div>
      <section class="pane grow"><div class="pane-head"><h3>Your torrents</h3><span class="tor-all"></span></div>
        <div class="tor-bar1"><div class="seg tor-filt"></div><div class="tor-sort"><select aria-label="Sort the list" title="Sort the list">${Object.entries(SORTS).map(([k, [t]]) => `<option value="${k}" ${sort.k === k ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="tor-ic tor-dirn" aria-label="Turn the order around"></button></div></div>
        <div class="pane-body tor-list"></div></section>
    </div>`;
  }
  function right() { return '<div class="only-tor tor tor-r"><div class="tor-right"></div></div>'; }

  // what each one is doing, as a sign with a word
  const LABEL = { down: 'Downloading', seed: 'Seeding', done: 'Stopped', stop: 'Stopped', pause: 'Paused', check: 'Checking', error: 'Error', queue: 'Waiting' };
  const SIGN = { down: '<path d="M8 2.500v8M4.500 7.500L8 11l3.500-3.500M3.500 13.500h9"/>', seed: '<path d="M8 11V3M4.500 6.500L8 3l3.500 3.500M3.500 13.500h9"/>', done: '<rect x="4" y="4" width="8" height="8" rx="1.500" class="f"/>', pause: '<path d="M5.500 3.500v9M10.500 3.500v9"/>',
    check: '<path d="M13 8a5 5 0 1 1-1.600-3.700M13 2.500v2.500h-2.500"/>', error: '<path d="M8 3v6M8 12.200v.3"/>', queue: '<circle cx="8" cy="8" r="5.500"/><path d="M8 5v3.300l2.200 1.400"/>' };
  SIGN.stop = SIGN.done;
  const fin = (i) => !!i.doneAt || ['done', 'seed'].includes(i.state);
  // paused and stopped are two things: a paused one keeps its place in the queue, a stopped one gives it up
  const how = (i) => (i.state === 'pause' && i.off === 'stop' ? 'stop' : i.state === 'done' && i.off === 'pause' ? 'pause' : i.state);
  const stateTag = (i) => `<span class="tor-st s-${how(i)}"><svg viewBox="0 0 16 16" aria-hidden="true">${SIGN[how(i)] || ''}</svg>${LABEL[how(i)] || ''}</span>`;
  const kind = (i) => (fin(i) ? 'done' : ['down', 'check', 'queue'].includes(i.state) ? 'down' : 'pause');
  const runs = (i) => ['down', 'check', 'queue', 'seed'].includes(i.state);
  const canStop = (i) => runs(i) || how(i) === 'pause' || i.state === 'error';
  const startT = (i) => (fin(i) ? 'Seed it: let others download it from you' : i.state === 'error' ? 'Try again' : 'Start');
  // the number in the queue: the ones still to finish first, then the finished ones, the newest on top
  const byNum = (a, b) => (fin(a) ? 1 : 0) - (fin(b) ? 1 : 0) || (fin(a) ? (b.doneAt || 0) - (a.doneAt || 0) : (a.pos || 1e9) - (b.pos || 1e9));
  const inOrder = (l) => { const s = SORTS[sort.k] || SORTS.num; return [...l].sort((a, b) => (sort.up ? 1 : -1) * s[1](a, b) || byNum(a, b)); };
  function line(i) {
    if (i.state === 'error') return i.err || 'Something went wrong';
    if (i.state === 'check') return i.size && i.checked ? `Checking what is on the disk · ${pctT(Math.min(100, i.checked / i.size * 100))}` : 'Getting ready…';
    if (i.state === 'down') return i.down > 1024 ? `${speed(i.down)}${i.eta != null ? ` · ${time(i.eta)} left` : ''} · ${i.peers} ${i.peers === 1 ? 'person' : 'people'}` : i.peers ? `Connected to ${i.peers} — waiting for the first pieces…` : 'Looking for people who share it…';
    if (i.state === 'queue' && fin(i)) return st.on === false ? 'Starting in a moment…' : 'Waiting for its turn to seed';
    if (i.state === 'queue') return st.on === false ? 'Starting in a moment…' : `Waiting for its turn · number ${i.pos || ''} in the queue`;
    if (i.state === 'seed') return `Seeding ${speed(i.up || 0)} · ${i.peers} ${i.peers === 1 ? 'person' : 'people'}`;
    if (i.state === 'done') return `Finished${i.doneAt ? ' ' + new Date(i.doneAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}`;
    return how(i) === 'stop' ? 'Stopped · start it to put it back in the queue' : 'Paused';
  }
  const bar = (i) => (i.state === 'check' && i.size ? Math.min(100, (i.checked || 0) / i.size * 100) : pct(i));
  const lamp = (i) => LAMP[i.state === 'error' ? 'stop' : i.run || i.state === 'check' ? 'go' : i.off === 'stop' ? 'stop' : i.state === 'pause' || i.off === 'pause' ? 'pause' : 'go'];
  const barHtml = (i) => `<i style="width:${bar(i)}%"></i>`;   // (drawn at its real length, so it never runs up from nothing)
  const fill = (b, i) => { b.style.width = bar(i) + '%'; b.parentNode.style.setProperty('--lamp', lamp(i)); };
  const ratioOf = (up, down) => (down > 0 ? (up / down).toFixed(2) : '—');
  const SORTS = { num: ['Number', byNum], name: ['Name', (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })], size: ['Size', (a, b) => b.size - a.size], seeded: ['Seeded longest', (a, b) => (b.seeded || 0) - (a.seeded || 0)],
    active: ['Active longest', (a, b) => (b.active || 0) - (a.active || 0)], pct: ['Progress', (a, b) => pct(b) - pct(a)], ratio: ['Shared most', (a, b) => (b.shared || 0) - (a.shared || 0)], added: ['Newest', (a, b) => b.added - a.added] };
  const IC = { stop: '<svg viewBox="0 0 16 16"><rect x="3.500" y="3.500" width="9" height="9" rx="1.200"/></svg>', play: '<svg viewBox="0 0 16 16"><path d="M4.500 2.800v10.400L13 8z"/></svg>', pause: '<svg viewBox="0 0 16 16"><path d="M4 3h3v10H4zM9 3h3v10H9z"/></svg>', folder: '<svg viewBox="0 0 16 16"><path d="M1.500 3.500h4.700l1.500 1.700h6.800v8.300h-13z"/></svg>' };
  let sig = '';
  function paintList() {
    if (!L || !L.isConnected) return;
    const n = { all: st.items.length, down: 0, done: 0, pause: 0 }; st.items.forEach((i) => { n[kind(i)]++; });
    const sum = st.items.reduce((a, i) => [a[0] + (i.down || 0), a[1] + (i.up || 0)], [0, 0]);
    const gone = st.gone || {}, all = st.items.reduce((a, i) => [a[0] + (i.have || 0), a[1] + (i.shared || 0)], [gone.down || 0, gone.up || 0]);
    L.querySelector('.tor-sum').innerHTML = `<div class="stat"><label>Download</label><b class="${sum[0] > 1024 ? 'live' : ''}">${speed(sum[0])}</b></div><div class="stat"><label>Upload</label><b>${speed(sum[1])}</b></div><div class="stat"><label>Free on the drive</label><b>${st.free == null ? '—' : size(st.free)}</b></div>
      <div class="stat" title="Everything the book has downloaded, also torrents you took off the list"><label>Total downloaded</label><b>${size(all[0])}</b></div><div class="stat" title="Everything you have shared, also torrents you took off the list"><label>Total uploaded</label><b>${size(all[1])}</b></div><div class="stat" title="Uploaded for every part downloaded: 1.00 means you gave back as much as you took"><label>Average ratio</label><b class="${all[0] && all[1] >= all[0] ? 'live' : ''}">${ratioOf(all[1], all[0])}</b></div>`;
    const list = inOrder(st.items.filter((i) => show === 'all' || kind(i) === show));
    const wait = st.items.filter((i) => !fin(i) && i.pos).length, move = sort.k === 'num' && wait > 1;
    const s = JSON.stringify([show, sel, tab, n, armed, sort, move, list.map((i) => [i.h, i.name, i.state, i.run, i.pos, i.off]), st.items.map((i) => [runs(i), canStop(i)])]);
    const box = L.querySelector('.tor-list');
    if (s !== sig) {
      sig = s;
      L.querySelector('.tor-filt').innerHTML = [['all', 'All'], ['down', 'Downloading'], ['done', 'Finished'], ['pause', 'Paused']].map(([k, t]) => `<button class="chip ${show === k ? 'on' : ''}" data-show="${k}">${t} <i>${n[k]}</i></button>`).join('');
      L.querySelector('.tor-all').innerHTML = st.items.length ? `<button class="chip" data-all="1" title="Start everything: unfinished ones download, finished ones seed" ${st.items.every(runs) ? 'disabled' : ''}>${IC.play}Start all</button><button class="chip" data-all="0" title="Stop everything" ${st.items.some(canStop) ? '' : 'disabled'}>${IC.stop}Stop all</button>` : '';
      const dn = L.querySelector('.tor-dirn'); dn.innerHTML = `<svg viewBox="0 0 16 16"><path d="${sort.up ? 'M8 3l4.500 5h-3v5h-3V8h-3z' : 'M8 13l4.500-5h-3V3h-3v5h-3z'}"/></svg>`; dn.title = sort.up ? 'In this order — click to turn it around' : 'Turned around — click to turn it back';
      const top = box.scrollTop, kb = document.activeElement && box.contains(document.activeElement) && (document.activeElement.closest('.tor-row') || {}).dataset, kq = kb && document.activeElement.dataset.q;
      // a row whose signs and buttons are the same stays as it is: nothing blinks or starts again
      const had = new Map([...box.querySelectorAll('.tor-row')].map((e) => [e.dataset.h, e])), rows = list.map((i) => { const run = runs(i), h = `
          <div class="tor-num">${fin(i) ? '<span class="tor-ok" title="Finished"><svg viewBox="0 0 16 16"><path d="M4 8.400l2.800 2.800L12.200 5"/></svg></span>'
            : `${move && i.pos > 1 ? `<button class="tor-mv" data-q="up" title="Earlier in the queue" aria-label="Move ${esc(i.name)} up">▲</button>` : '<i></i>'}<b title="${i.pos ? `Number ${i.pos} in the queue` : 'Not in the queue'}">${i.pos || '–'}</b>${move && i.pos && i.pos < wait ? `<button class="tor-mv" data-q="down" title="Later in the queue" aria-label="Move ${esc(i.name)} down">▼</button>` : '<i></i>'}`}</div>
          <div class="tor-r1"><b title="${esc(i.name)}">${esc(i.name)}</b>${stateTag(i)}<span class="tor-pct"></span></div>
          <div class="tor-bar"></div>
          <div class="tor-r2"><span class="tor-line"></span><span class="tor-size"></span></div>
          <div class="tor-act"><button class="tor-ic ${run ? '' : 'go'}" data-run="${run ? 0 : 1}" title="${run ? 'Pause' : startT(i)}" aria-label="${run ? 'Pause' : 'Start'} ${esc(i.name)}">${run ? IC.pause : IC.play}</button><button class="tor-ic" data-stop title="Stop" aria-label="Stop ${esc(i.name)}" ${canStop(i) ? '' : 'disabled'}>${IC.stop}</button><button class="tor-ic" data-open title="Open its folder" aria-label="Open the folder of ${esc(i.name)}">${IC.folder}</button></div>`;
        const el = had.get(i.h) || Object.assign(document.createElement('div'), { tabIndex: 0 }); el.dataset.h = i.h; el.className = `tor-row k-${i.state} ${i.h === sel && tab === 'one' ? 'on' : ''}`;
        if (el._h !== h) { const old = el.querySelector('.tor-bar'); el.innerHTML = h; el._h = h; const b = el.querySelector('.tor-bar'); if (old) b.replaceWith(old); else b.innerHTML = barHtml(i); }
        return el; });
      if (rows.length) { rows.forEach((e, n) => { if (box.children[n] !== e) box.insertBefore(e, box.children[n] || null); }); while (box.children.length > rows.length) box.lastChild.remove(); [...box.childNodes].forEach((x) => { if (x.nodeType !== 1) x.remove(); }); }
      else box.innerHTML = `<div class="tor-empty"><p>${st.items.length ? 'None of this kind.' : 'Nothing here yet. Paste a magnet link above, drop a .torrent file on the book, or press Ctrl+V anywhere on this page.'}</p></div>`;
      box.scrollTop = top;
      if (kb && kb.h) { const r = box.querySelector(`[data-h="${CSS.escape(kb.h)}"]`); if (r) ((kq && r.querySelector(`[data-q="${kq}"]`)) || r).focus({ preventScroll: true }); }
    }
    list.forEach((i) => {
      const el = box.querySelector(`[data-h="${CSS.escape(i.h)}"]`); if (!el) return;
      const set = (c, t) => { const x = el.querySelector(c); if (x.textContent !== t) x.textContent = t; };
      set('.tor-pct', pctT(bar(i))); set('.tor-line', line(i)); set('.tor-size', fin(i) ? size(i.size) : `${size(i.have)} of ${size(i.size)}`);
      fill(el.querySelector('.tor-bar i'), i);
    });
  }

  /* ---------- right: files as a list with boxes ---------- */
  const TICKS = 400;
  function fileList(files, on, prog) {
    const w = fq.trim().toLowerCase(), l = files.filter((f) => !w || f.n.toLowerCase().includes(w));
    return `${files.length > 12 ? `<input class="tor-fq" type="search" placeholder="Search ${files.length} files" value="${esc(fq)}" spellcheck="false">` : ''}
      <ul class="list tor-files">${l.slice(0, TICKS).map((f) => { const cut = Math.max(f.n.lastIndexOf('\\'), f.n.lastIndexOf('/')); return `<li><label><input type="checkbox" data-f="${f.i}" ${on.has(f.i) ? 'checked' : ''}><span class="txt">${esc(f.n.slice(cut + 1))}${cut > 0 ? `<small>${esc(f.n.slice(0, cut))}</small>` : ''}</span></label>
        ${f.p ? '<span class="tor-prog" title="This is a program or script: only open it when you trust where it came from">program</span>' : ''}${prog ? `<span class="tor-fp" data-fp="${f.i}">${f.s ? pctT(Math.min(100, f.have / f.s * 100)) : ''}</span><button class="chip tor-fo" data-fo="${f.i}" title="${f.p ? 'Show it in its folder' : 'Open the file'}" ${f.have >= f.s ? '' : 'disabled'}>${f.p ? 'Show' : 'Open'}</button>` : ''}<span class="tor-fs">${size(f.s)}</span></li>`; }).join('')}
        ${l.length > TICKS ? `<li class="empty">+ ${l.length - TICKS} more — search to find them</li>` : l.length ? '' : '<li class="empty">Nothing matches</li>'}</ul>`;
  }
  const picked = () => look.files.filter((f) => look.on.has(f.i)).reduce((a, f) => a + f.s, 0);
  const allBtns = '<button class="chip" data-tick="all">All</button><button class="chip" data-tick="none">None</button>';
  function paintLook() {
    if (look.busy) {
      R.querySelector('.tor-right').innerHTML = `<section class="pane grow"><div class="pane-head"><h3>New torrent</h3></div><div class="pane-body tor-wait"><span class="tor-spin"></span><b>${/^\s*(magnet:|[0-9a-z]{32,40}\s*$)/i.test(look.src) ? 'Asking the people who share it for the file list…' : 'Reading the torrent…'}</b><small class="muted-s tor-waitt"></small><button class="chip tor-lookx">Cancel</button></div></section>`;
      return;
    }
    const s = picked(), full = look.free != null && s > look.free, n = look.on.size;
    R.querySelector('.tor-right').innerHTML = `<section class="pane grow tor-new"><div class="pane-head"><h3 title="${esc(look.name)}">${esc(look.name)}</h3></div>
      <div class="tor-pick"><span class="tor-picked">${n} of ${look.files.length} ${look.files.length === 1 ? 'file' : 'files'} · <b>${size(s)}</b></span>${look.files.length > 1 ? allBtns : ''}</div>
      <div class="pane-body">${fileList(look.files, look.on)}</div>
      <div class="tor-foot"><div class="tor-dir"><span>Save in</span><b title="${esc(look.dir)}">${esc(look.dir)}</b><button class="chip tor-dirb">Change…</button></div>
        <p class="muted-s ${full ? 'bad' : ''} tor-free">${look.have ? 'This torrent is already on your list.' : full ? `Not enough room: ${size(look.free)} free there` : look.free != null ? `${size(look.free)} free there` : ''}${look.files.some((f) => f.p) ? ' · It holds programs: Windows checks them before they run' : ''}</p>
        <div class="tor-btns"><button class="gold-btn tor-start" ${n && !look.have ? '' : 'disabled'}>Download</button><button class="chip tor-later" ${n && !look.have ? '' : 'disabled'}>Add paused</button><button class="chip tor-lookx">Cancel</button></div></div></section>`;
  }
  async function getDetail() {
    const h = sel; if (!find(h)) return;
    try { const d = await api().files(h); if (h !== sel) return; const was = find(h), same = detail && detail.h === h && detail.files.length === d.files.length; detail = { h, state: was && was.state, ...d }; detailAt = Date.now(); if (!same) paintRight(); else paintProgress(); } catch (e) { if (h === sel) { detail = { h, err: errT(e), files: [], trackers: [] }; paintRight(); } }
  }
  function paintProgress() {
    const i = find(sel); if (!R || !i || look || tab !== 'one') return;
    const pn = R.querySelector('.tor-pn'); if (pn) pn.textContent = i.peers || '';
    const D = R.querySelector('.tor-dl'); if (D) D.innerHTML = facts(i);
    const b = R.querySelector('.tor-big i'); if (b) fill(b, i);
    const t = R.querySelector('.tor-bigt'); if (t) t.innerHTML = `<b>${pctT(bar(i))}</b><span>${esc(line(i))}</span>`;
    if (detail && detail.h === sel) detail.files.forEach((f) => { const e = R.querySelector(`[data-fp="${f.i}"]`); if (e && f.s) { e.textContent = pctT(Math.min(100, f.have / f.s * 100)); const o = R.querySelector(`[data-fo="${f.i}"]`); if (o) o.disabled = f.have < f.s; } });
  }
  // the connections: who they are, and how fast each one is (from how much came since the last look)
  const past = new Map();
  async function getPeers() {
    const h = sel; if (!find(h)) return;
    let d; try { d = await api().peers(h); } catch { return; }
    if (h !== sel) return;
    const now = Date.now(), old = past.get(h) || {}, nw = {};
    d.list.forEach((p) => { const o = old[p.a], s = o ? (now - o.at) / 1000 : 0; p.ds = o && s > 0.3 ? Math.max(0, (p.down - o.down) / s) : o ? o.ds : 0; p.us = o && s > 0.3 ? Math.max(0, (p.up - o.up) / s) : o ? o.us : 0; nw[p.a] = o && s <= 0.3 ? o : { at: now, down: p.down, up: p.up, ds: p.ds, us: p.us }; });
    past.clear(); past.set(h, nw);
    who = { h, at: now, ...d }; paintPeers();
  }
  function paintPeers() {
    const box = R && R.querySelector('.tor-peers'); if (!box) return;
    const i = find(sel), d = who && who.h === sel ? who : null;
    const n = R.querySelector('.tor-pn'); if (n) n.textContent = i && i.peers ? i.peers : '';
    if (!d) { box.innerHTML = '<p class="muted-s">Reading…</p>'; return; }
    if (!d.list.length) { box.innerHTML = `<p class="muted-s tor-none">${i && ['down', 'seed'].includes(i.state) ? `Nobody is connected right now${d.trying ? ` — trying ${d.trying} ${d.trying === 1 ? 'address' : 'addresses'}` : ''}. ${i.state === 'seed' ? 'People show up here when they take it from you.' : 'The book keeps looking.'}` : 'Connections show here while the torrent is downloading or seeding.'}</p>`; return; }
    const row = (p) => `<tr><td class="ip" title="${esc(p.ip)}${p.came ? ' — came to you' : ''}">${esc(p.ip)}${p.came ? '<small>came to you</small>' : ''}</td><td class="pn" title="${esc(p.name)}">${esc(p.name || 'Not told')}</td><td><span class="tor-has" title="Has ${pctT(p.has * 100)} of it"><i style="width:${p.has * 100}%;background:${heat(p.has * 100)}"></i></span>${Math.floor(p.has * 100)}%</td><td class="${p.ds > 1024 ? 'go' : ''}">${p.ds > 1 ? speed(p.ds) : '—'}<small>${p.down ? size(p.down) : ''}</small></td><td class="${p.us > 1024 ? 'go' : ''}">${p.us > 1 ? speed(p.us) : '—'}<small>${p.up ? size(p.up) : ''}</small></td></tr>`;
    const part = (t, why, l) => (l.length ? `<h4 class="ws-sub">${t} <small>${l.length} · ${why}</small></h4><table class="tor-pt"><thead><tr><th>Address</th><th>Program</th><th>Has</th><th>Down</th><th>Up</th></tr></thead><tbody>${l.sort((a, b) => b.ds + b.us - a.ds - a.us || b.down + b.up - a.down - a.up).map(row).join('')}</tbody></table>` : '');
    box.innerHTML = part('Seeds', 'have all of it', d.list.filter((p) => p.seed)) + part('Peers', 'still downloading it', d.list.filter((p) => !p.seed))
      + `<p class="muted-s tor-none">${d.seen} ${d.seen === 1 ? 'address' : 'addresses'} found in all${d.trying ? ` · ${d.trying} waiting to be tried` : ''}${d.gone ? ` · ${d.gone} did not answer` : ''}</p>`;
  }
  const facts = (i) => [['Size', size(i.size)], ['Downloaded', size(i.have)], ['Shared', `${size(i.shared || 0)}${i.size ? ` <small>(${((i.shared || 0) / i.size).toFixed(2)}×)</small>` : ''}`], ['Download', speed(i.down || 0)], ['Upload', speed(i.up || 0)], ['Connected', `${i.peers || 0}${i.peers ? ` <small>${i.seeds || 0} ${i.seeds === 1 ? 'seed' : 'seeds'} · ${i.peers - (i.seeds || 0)} ${i.peers - (i.seeds || 0) === 1 ? 'peer' : 'peers'}</small>` : ''}`],
    ['Active for', lasted(i.active)], ['Seeded for', lasted(i.seeded)], ['Added', new Date(i.added).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  let rsig = '';
  function paintRight(force) {
    if (!R || !R.isConnected) return;
    const box = R.querySelector('.tor-right');
    if (look) { rsig = ''; return paintLook(); }
    const i = find(sel);
    if (tab === 'set' || !i) return paintSet(force);
    const d = detail && detail.h === sel ? detail : null;
    const s = JSON.stringify([sel, i.state, i.name, !!d, d && d.err, d && d.files.length, fq, armed, sub, i.pos, i.off]);
    if (s === rsig && !force) return paintProgress();
    rsig = s;
    const run = runs(i), top = (box.querySelector('.pane-body') || {}).scrollTop || 0;
    box.innerHTML = `<section class="pane grow"><div class="pane-head"><h3 title="${esc(i.name)}">${esc(i.name)}</h3>${stateTag(i)}</div>
      <div class="pane-body">
        <div class="tor-bigt"></div><div class="tor-bar tor-big k-${i.state}" style="--lamp:${lamp(i)}">${barHtml(i)}</div>
        <dl class="tor-dl"></dl>
        <div class="tor-btns"><button class="gold-btn sm" data-run="${run ? 0 : 1}" title="${run ? 'Pause' : startT(i)}">${run ? 'Pause' : i.state === 'error' ? 'Try again' : fin(i) ? 'Seed' : 'Start'}</button><button class="chip" data-stop ${canStop(i) ? '' : 'disabled'}>Stop</button><button class="chip" data-open>Open folder</button><button class="chip" data-copy>Copy link</button>
          ${!fin(i) && i.pos > 1 ? '<button class="chip" data-q="top" title="Number 1 in the queue">First in the queue</button>' : ''}<button class="chip ${armed === 'list' ? 'armed' : ''}" data-rm="list">${armed === 'list' ? 'Take it off the list?' : 'Remove'}</button><button class="chip ${armed === 'files' ? 'armed' : ''}" data-rm="files" title="Its files go to the Recycle Bin">${armed === 'files' ? 'Files to the Recycle Bin?' : 'Remove with files'}</button></div>
        <div class="tor-subs"><button class="chip ${sub === 'files' ? 'on' : ''}" data-sub="files">Files ${d && d.files.length ? `<i>${d.files.length}</i>` : ''}</button><button class="chip ${sub === 'peers' ? 'on' : ''}" data-sub="peers">Seeds and peers <i class="tor-pn"></i></button>${sub === 'files' && d && d.files.length > 1 ? `<span class="tor-fh">${allBtns}</span>` : ''}</div>
        ${sub === 'peers' ? '<div class="tor-peers"></div>' : d ? d.err ? `<p class="muted-s bad">${esc(d.err)}</p>` : fileList(d.files, new Set(d.files.filter((f) => f.on).map((f) => f.i)), true) : '<p class="muted-s">Reading…</p>'}
        <p class="muted-s tor-where">In <b>${esc(i.dir)}</b>${d && d.trackers.length ? ` · ${d.trackers.length} tracker${d.trackers.length === 1 ? '' : 's'}: ${esc(d.trackers.slice(0, 4).join(', '))}${d.trackers.length > 4 ? '…' : ''}` : ''}</p>
      </div></section><div class="tor-tabs"><button class="chip" data-tab="set">⚙ Torrent settings</button></div>`;
    box.querySelector('.pane-body').scrollTop = top;
    paintProgress();
    if (sub === 'peers') { paintPeers(); getPeers(); }
    if (!d) getDetail();
  }
  const portLine = () => { const p = st.port || {}, r = p.router ? ` by ${esc(p.router)}` : ''; return { ask: ['', `Asking your router to open port ${p.port}…`], open: ['ok', `Port ${p.port} is open${r}`], shared: ['bad', `Port ${p.port} is open${r}, but your internet provider shares one address between homes, so others still can’t reach you`],
    norouter: ['bad', `No router answered. Turn on UPnP in your router’s settings (port ${p.port})`], refused: ['bad', `${esc(p.router || 'Your router')} did not open port ${p.port}. Turn on UPnP in its settings`] }[p.state] || ['', 'The port opens when a torrent runs']; };
  const sw = (k, on) => `<label class="sw ${on ? 'on' : ''}"><input type="checkbox" data-set="${k}" ${on ? 'checked' : ''}><i></i></label>`;
  // a limit is kept in KB/s; you see and type it in the unit you like
  const UNIT = { KB: ['KB/s', 1], MB: ['MB/s', 1024], Kbit: ['Kbit/s', 1000 / 8 / 1024], Mbit: ['Mbit/s', 1e6 / 8 / 1024] };
  const unitOf = (k) => UNIT[st.cfg[k + 'U']] || UNIT.KB;
  const shown = (k) => { const v = +st.cfg[k] || 0; return v ? +(v / unitOf(k)[1]).toFixed(2) : ''; };
  function paintSet(force) {
    const c = st.cfg, s = 'set' + JSON.stringify([c, linksOn, !!find(sel), c.port && st.port]);
    if (s === rsig && !force) return; rsig = s;
    if (!c.dir) return;
    const box = R.querySelector('.tor-right'), lim = (k) => `<span class="tor-lim"><input type="number" min="0" step="any" data-lim="${k}" value="${shown(k)}" placeholder="no limit" aria-label="${k === 'down' ? 'Download' : 'Upload'} limit"><select data-unit="${k}" aria-label="Unit">${Object.entries(UNIT).map(([u, [t]]) => `<option value="${u}" ${(c[k + 'U'] || 'KB') === u ? 'selected' : ''}>${t}</option>`).join('')}</select></span>`;
    const inBytes = (k) => (c[k] && /bit/.test(c[k + 'U'] || '') ? ` Now ${speed(c[k] * 1024)}.` : '');
    const many = (k, t) => `<span class="tor-lim"><input type="number" min="0" max="999" step="1" data-many="${k}" value="${+c[k] || ''}" placeholder="no limit" aria-label="${t}"></span>`;
    box.innerHTML = `<section class="pane grow"><div class="pane-head"><h3>Torrent settings</h3></div><div class="pane-body tor-set">
        <div class="tg-row"><span><b>Download to</b><small title="${esc(c.dir)}">${esc(c.dir)}</small></span><button class="chip" data-dir>Change…</button></div>
        <div class="tg-row"><span><b>Choose the files first</b><small>Off: a new torrent starts at once with all its files.</small></span>${sw('ask', c.ask)}</div>
        <div class="tg-row"><span><b>When a download is finished</b><small>Sharing it for a while keeps torrents alive for others.</small></span><select data-after><option value="stop" ${c.after === 'stop' ? 'selected' : ''}>Stop at once</option><option value="ratio" ${c.after === 'ratio' ? 'selected' : ''}>Share as much as I took</option><option value="keep" ${c.after === 'keep' ? 'selected' : ''}>Keep sharing</option></select></div>
        <div class="tg-row"><span><b>Download limit</b><small>Leave some of your line for games and video.${inBytes('down')}</small></span>${lim('down')}</div>
        <div class="tg-row"><span><b>Upload limit</b><small>While downloading you also share the pieces you have.${inBytes('up')}</small></span>${lim('up')}</div>
        <div class="tg-row"><span><b>Active torrents in all</b><small>Downloading and seeding together. Downloads go first. Empty: no limit.</small></span>${many('total', 'Active torrents in all')}</div>
        <div class="tg-row"><span><b>Active downloads</b><small>The rest wait in the queue, by their number. One that gets nothing for a minute lets the next one start too.</small></span>${many('max', 'Active downloads')}</div>
        <div class="tg-row"><span><b>Active uploads (seeding)</b><small>Finished torrents that are shared at the same time. The rest wait.</small></span>${many('maxup', 'Active uploads')}</div>
        <div class="tg-row"><span><b>UPnP port mapping</b><small>Asks your router to open a port while torrents run, so others can connect to you: more people to download from and share with. The port closes again by itself. Windows’ firewall may ask once. Off: the book only connects outwards.</small>${c.port ? `<small class="tor-port ${portLine()[0]}">${portLine()[1]}</small>` : ''}</span>${sw('port', c.port)}</div>
        <div class="tg-row"><span><b>Port to use</b><small>Type your own (1024–65535) and press Enter, or leave it empty for a free one each time.${c.port ? '' : ' It is used when UPnP port mapping is on.'}</small></span><span class="tor-lim"><input type="number" min="1024" max="65535" data-portno value="${c.portno || ''}" placeholder="automatic" aria-label="Port to use"></span></div>
        <div class="tg-row"><span><b>Keep the PC awake while downloading</b><small>The screen may still turn off.</small></span>${sw('awake', c.awake)}</div>
        <div class="tg-row"><span><b>Open magnet links with the book</b><small>Click a magnet link in your browser or open a .torrent file and it lands here. Windows then asks you to choose The Windows Book once.</small></span>${linksOn == null ? '' : sw('links', linksOn)}</div>
        <p class="muted-s tor-note">Others in the same torrent can see your IP address: that is how torrents work, in every program. Only download what you have the right to.</p>
      </div></section>${find(sel) ? '<div class="tor-tabs"><button class="chip" data-tab="one">‹ Back to the torrent</button></div>' : ''}`;
    if (linksOn == null) api().links().then((v) => { linksOn = !!v; paintRight(); }).catch(() => {});
  }

  /* ---------- doing things ---------- */
  async function refresh() {
    try { st = await api().state(); } catch { return; }
    if (sel && !find(sel) && !look) { sel = ''; }
    paintList(); if (!look) paintRight();
  }
  async function lookAt(src) {
    src = String(src || '').trim(); if (!src) return;
    if (look && look.busy) { queue.push(src); return say(`${queue.length} more waiting`); }
    if (look && !look.busy) { queue.push(src); return say('Finish the one on the right first — this one comes next'); }
    say(''); fq = '';
    const mine = look = { busy: true, src, at: Date.now() };
    paintRight();
    try {
      const r = await api().look(src);
      if (look !== mine) return;
      look = { ...r, on: new Set(r.files.map((f) => f.i)) };
      const inp = L && L.querySelector('.tor-src'); if (inp && inp.value.trim() === src) inp.value = '';
      if (st.cfg.ask === false && !r.have && !(r.free != null && r.size > r.free)) return start(false);
      paintRight();
    } catch (e) {
      if (look !== mine) return;
      look = null; const t = errT(e); if (t !== 'stopped') say(t, true); paintRight(true); next();
    }
  }
  function next() { const n = queue.shift(); if (n) lookAt(n); }
  function dropLook() { if (look && look.busy) api().lookStop(); look = null; fq = ''; say(''); rsig = ''; paintRight(true); next(); }
  async function start(paused) {
    const x = look; if (!x || x.busy || !x.on.size) return;
    const b = R && R.querySelector('.tor-start'); if (b) { b.disabled = true; b.textContent = 'Starting…'; }
    try {
      await api().add(x.h, x.on.size === x.files.length ? null : [...x.on], x.dir, !!paused);
      look = null; sel = x.h; tab = 'one'; detail = null; fq = ''; save('twb-tor-sel', sel); say(''); await refresh(); next();
    } catch (e) { say(errT(e), true); if (look === x) paintRight(true); }
  }
  const act = async (f) => { try { await f(); say(''); } catch (e) { say(errT(e), true); } refresh(); };
  let armT = 0;
  function arm(k) { armed = k; clearTimeout(armT); armT = setTimeout(() => { armed = ''; paintRight(); }, 4000); paintRight(); }

  function mount(l, r) {
    L = l = l.querySelector('.tor-l'); R = r = r.querySelector('.tor-r'); if (!L || !R) return; sig = rsig = ''; armed = ''; onTab();
    const ip = L.querySelector('.tor-src');
    L.querySelector('.tor-go').onclick = () => (ip.value.trim() ? lookAt(ip.value) : ip.focus());
    ip.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') lookAt(ip.value); };
    ip.onpaste = () => setTimeout(() => { if (/^\s*magnet:\?/i.test(ip.value)) lookAt(ip.value); }, 0);   // a pasted magnet link needs no button
    L.querySelector('.tor-file').onclick = async () => { try { const p = await api().pick('file'); if (p) lookAt(p); } catch (e) { say(errT(e), true); } };
    L.addEventListener('click', (e) => {
      const f = e.target.closest('[data-show]'); if (f) { show = f.dataset.show; return paintList(); }
      const a = e.target.closest('[data-all]'); if (a) return act(() => api().run('all', a.dataset.all === '1', a.dataset.all === '0'));
      if (e.target.closest('.tor-dirn')) { sort.up = !sort.up; save('twb-tor-sort', sort); return paintList(); }
      const row = e.target.closest('.tor-row'); if (!row) return;
      const mv = e.target.closest('[data-q]'); if (mv) return act(() => api().queue(row.dataset.h, mv.dataset.q));
      const h = row.dataset.h, b = e.target.closest('[data-run]');
      if (b) return act(() => api().run(h, b.dataset.run === '1'));
      if (e.target.closest('[data-stop]')) return act(() => api().run(h, false, true));
      if (e.target.closest('.tor-act')) return;   // (beside a button: not a click on the torrent)
      if (e.target.closest('[data-open]')) return act(() => api().open(h));
      if (look && !look.busy) dropLook();
      sel = h; tab = 'one'; detail = null; fq = ''; armed = ''; save('twb-tor-sel', sel); paintList(); paintRight();
    });
    L.querySelector('.tor-sort select').onchange = (e) => { sort = { k: e.target.value, up: true }; save('twb-tor-sort', sort); paintList(); };
    L.addEventListener('dblclick', (e) => { const row = e.target.closest('.tor-row'); if (row && !e.target.closest('button')) act(() => api().open(row.dataset.h)); });
    L.addEventListener('keydown', (e) => { const row = e.target.closest('.tor-row'); if (row && e.key === 'Enter' && e.target === row) row.click(); });
    R.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.closest('.tor-lookx')) return dropLook();
      if (t.closest('.tor-start')) return start(false);
      if (t.closest('.tor-later')) return start(true);
      if (t.closest('.tor-dirb')) { const p = await api().pick('dir').catch(() => null); if (p && look) { look.dir = p; look.free = await api().free(p).catch(() => null); paintRight(true); } return; }
      const tk = t.closest('[data-tick]');
      if (tk) {
        if (look) { look.on = new Set(tk.dataset.tick === 'all' ? look.files.map((f) => f.i) : []); return paintRight(true); }
        if (detail && tk.dataset.tick === 'all') { detail.files.forEach((f) => { f.on = true; }); act(() => api().choose(sel, detail.files.map((f) => f.i))); return paintRight(true); }
        if (detail) { const keep = detail.files.filter((f) => f.s && f.have >= f.s).map((f) => f.i); if (!keep.length) return say('One file has to stay chosen — tick the ones you want first', true); detail.files.forEach((f) => { f.on = keep.includes(f.i); }); act(() => api().choose(sel, keep)); return paintRight(true); }
      }
      const tb = t.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; rsig = ''; paintRight(true); return paintList(); }
      if (t.closest('[data-dir]')) { const p = await api().pick('dir').catch(() => null); if (p) act(() => api().set({ dir: p })); return; }
      const sb = t.closest('[data-sub]'); if (sb) { sub = sb.dataset.sub; return paintRight(true); }
      const q1 = t.closest('[data-q]'); if (q1) return act(() => api().queue(sel, q1.dataset.q));
      const run = t.closest('[data-run]'); if (run) return act(() => api().run(sel, run.dataset.run === '1'));
      if (t.closest('[data-stop]')) return act(() => api().run(sel, false, true));
      if (t.closest('[data-open]')) return act(() => api().open(sel));
      const c = t.closest('[data-copy]');
      if (c) { try { await navigator.clipboard.writeText(await api().magnet(sel)); c.textContent = 'Copied'; setTimeout(() => { c.textContent = 'Copy link'; }, 1500); } catch (x) { say(errT(x), true); } return; }
      const rm = t.closest('[data-rm]');
      if (rm) { const k = rm.dataset.rm; if (armed !== k) return arm(k); armed = ''; const h = sel; sel = ''; detail = null; return act(() => api().remove(h, k === 'files')); }
      const fo = t.closest('[data-fo]'); if (fo) return act(() => api().open(sel, +fo.dataset.fo));
    });
    R.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.f != null) {
        if (look) { if (t.checked) look.on.add(+t.dataset.f); else look.on.delete(+t.dataset.f); const p = R.querySelector('.pane-body').scrollTop; paintRight(true); R.querySelector('.pane-body').scrollTop = p; return; }
        const f = detail.files.find((x) => x.i === +t.dataset.f); f.on = t.checked; const on = detail.files.filter((x) => x.on).map((x) => x.i);
        if (!on.length) { f.on = t.checked = true; return say('One file has to stay chosen', true); }
        return act(() => api().choose(sel, on));
      }
      if (t.dataset.set === 'links') { const on = t.checked; return api().links(on).then((v) => { linksOn = !!v; }).catch((x) => say(errT(x), true)).finally(() => paintRight(true)); }
      if (t.dataset.set) return act(() => api().set({ [t.dataset.set]: t.checked }));
      if (t.dataset.lim) return act(() => api().set({ [t.dataset.lim]: Math.max(0, +t.value || 0) * unitOf(t.dataset.lim)[1] }));
      // another unit: the number you typed stays, it only means something else (50 KB/s → 50 Mbit/s)
      if (t.dataset.unit) { const k = t.dataset.unit, v = Math.max(0, +R.querySelector(`[data-lim="${k}"]`).value || 0); return act(() => api().set({ [k + 'U']: t.value, [k]: v * UNIT[t.value][1] })); }
      if (t.dataset.many) { const v = Math.round(+t.value || 0); if (v < 0 || v > 999) { t.value = st.cfg[t.dataset.many] || ''; return say('Type a number from 1 to 999, or leave it empty', true); } return act(() => api().set({ [t.dataset.many]: v })); }
      if (t.dataset.portno != null) { const v = Math.round(+t.value || 0); if (v && (v < 1024 || v > 65535)) { t.value = st.cfg.portno || ''; return say('A port is a number from 1024 to 65535', true); } return act(() => api().set({ portno: v })); }
      if (t.dataset.after != null) return act(() => api().set({ after: t.value }));
    });
    R.addEventListener('input', (e) => { if (e.target.classList.contains('tor-fq')) { fq = e.target.value; paintRight(true); const q = R.querySelector('.tor-fq'); if (q) { q.focus(); q.setSelectionRange(fq.length, fq.length); } } });
    R.addEventListener('keydown', (e) => { if (e.target.matches('input')) e.stopPropagation(); });
    refresh();
    clearInterval(tick);
    tick = setInterval(() => {
      if (!l.isConnected) { clearInterval(tick); return; }
      if (document.hidden || !here()) return;
      const w = look && look.busy && R.querySelector('.tor-waitt'); if (w) { const s = Math.round((Date.now() - look.at) / 1000); w.textContent = s < 8 ? 'Usually a few seconds' : `${s} s · nobody has answered yet`; }
      refresh();
      if (!look && tab === 'one' && sub === 'peers' && find(sel) && (!who || who.h !== sel || Date.now() - who.at > 1800)) getPeers();
      const i = find(sel); if (!look && tab === 'one' && i && detail && detail.h === sel && (['down', 'check'].includes(i.state) ? Date.now() - detailAt > 2500 : detail.state !== i.state)) getDetail();
    }, 1000);
    if (queue.length && !look) next(); else if (look) paintRight(true);
  }
  // Ctrl+V anywhere on this page
  document.addEventListener('paste', (e) => {
    if (!here() || e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
    const t = (e.clipboardData && e.clipboardData.getData('text') || '').trim();
    if (/^magnet:\?|^https?:\/\/\S+$|^[0-9a-f]{40}$/i.test(t)) { e.preventDefault(); lookAt(t); }
  });

  /* ---------- from outside: a link clicked in the browser, a dropped file, a finished download ---------- */
  const index = () => (window.HawkzyMenus || []).findIndex((m) => m.name === 'Software');
  const here = () => !!(L && L.isConnected && L.offsetParent);          // this tab is on screen
  async function take() {
    const l = await api().arrived().catch(() => []); if (!l.length) return;
    queue.push(...l);
    if (here()) { if (!look) next(); } else if (window.HawkzyGo && index() >= 0) { window.MenuSoftware.pick('tor'); if (L && L.isConnected) next(); else window.HawkzyGo(index()); }
  }
  function done(d) {
    const box = document.getElementById('app'); if (!box) return;
    let wrap = box.querySelector('.hz-toasts');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'hz-toasts'; box.appendChild(wrap); }
    const el = document.createElement('div'); el.className = 'hz-toast tor-toast';
    el.innerHTML = `<span class="nt-ico" style="--c:#3fbf7f">✓</span><div><small>Download finished</small><b>${esc(d.name)}</b><span>Click to open its folder</span></div>`;
    el.onclick = () => { api().open(d.h).catch(() => {}); el.remove(); };
    wrap.appendChild(el); setTimeout(() => el.classList.add('out'), 8000); setTimeout(() => el.remove(), 8600);
    if (window.HawkzyFx && window.HawkzyFx.chime) window.HawkzyFx.chime();
    if (here()) refresh();
  }
  // how many are downloading, on the chapter's button and on the tab
  let running = 0;
  function onTab() { const t = document.querySelector('.soft-tabs [data-t="tor"]'); if (!t) return; let i = t.querySelector('i'); if (!running) { if (i) i.remove(); return; } if (!i) { i = document.createElement('i'); t.append(i); } i.textContent = running; i.title = `${running} downloading`; }
  function badge(n) {
    const li = document.querySelector('#menu li[data-chapter="Software"]'); if (!li) return; running = n; onTab();
    let b = li.querySelector('.menu-badge');
    if (!n) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'menu-badge'; li.appendChild(b); }
    b.textContent = n; b.title = `${n} downloading`;
  }
  const a = api();
  a.onDone(done); a.onArrived(take); a.onCount(badge);
  if (window.hawkzy) window.addEventListener('load', () => setTimeout(take, 1200));   // the book was started by a link

  (window.SoftTools = window.SoftTools || {}).tor = { left, right, mount, shown: (on) => { if (on && L) refresh(); } };
})();
