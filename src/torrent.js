/* =========================================================
   Torrent — the book's own torrent downloader (between Rainmeter and Remote)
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
  const pctT = (p) => (p >= 100 ? '100%' : p >= 99.95 ? '99.9%' : p.toFixed(1) + '%');

  /* ---------- a preview without the app core: made-up torrents that move ---------- */
  const demo = (() => {
    const GB = 1073741824, now = Date.now();
    const files = [['Aurora Linux 42/aurora-42-desktop.iso', 3.1 * GB], ['Aurora Linux 42/SHA256SUMS', 412], ['Aurora Linux 42/readme.txt', 2300]];
    const cfg = { dir: 'C:\\Users\\You\\Downloads', down: 0, up: 0, after: 'stop', port: false, ask: true, awake: true };
    const items = [
      { h: 'a1', name: 'Aurora Linux 42', size: 3.1 * GB, have: 1.2 * GB, dir: cfg.dir + '\\Aurora Linux 42', files: 3, added: now - 6e5, run: true, state: 'down', down: 21e6, up: 4e5, peers: 38, seen: 214, shared: 3e7 },
      { h: 'a2', name: 'Open Movie Collection', size: 5.4 * GB, have: 5.4 * GB, dir: cfg.dir + '\\Open Movie Collection', files: 12, added: now - 9e7, run: false, state: 'done', down: 0, up: 0, peers: 0, seen: 0, shared: 2.1 * GB, doneAt: now - 8e7 },
      { h: 'a3', name: 'field-recordings-2026.zip', size: 0.7 * GB, have: 0.2 * GB, dir: cfg.dir, files: 1, added: now - 2e7, run: false, state: 'pause', down: 0, up: 0, peers: 0, seen: 0, shared: 0 }];
    const cb = {}; let links = false;
    setInterval(() => items.forEach((i) => { if (i.state === 'down') { i.down = 18e6 + Math.random() * 8e6; i.have = Math.min(i.size, i.have + i.down); i.eta = (i.size - i.have) / i.down; if (i.have >= i.size) { i.state = 'done'; i.run = false; i.doneAt = Date.now(); i.down = 0; if (cb.done) cb.done({ h: i.h, name: i.name }); } } }), 1000);
    return {
      state: async () => ({ cfg: { ...cfg }, items: items.map((i) => ({ ...i })), on: true, free: 412 * GB }),
      look: async (src) => { await new Promise((r) => setTimeout(r, 1200)); if (!/^magnet:|^https?:|\.torrent$|^[0-9a-f]{40}$/i.test(src.trim())) throw new Error('That is not a magnet link or a .torrent'); return { h: 'n' + Date.now(), name: 'Aurora Linux 42 Server', size: files.reduce((a, f) => a + f[1], 0), peers: 21, have: false, files: files.map(([n, s], i) => ({ i, n, s, p: false })), dir: cfg.dir, free: 412 * GB }; },
      lookStop: async () => {}, add: async (h) => { items.unshift({ ...items[0], h, name: 'Aurora Linux 42 Server', have: 0, added: Date.now(), state: 'down', run: true }); return { h }; },
      arrived: async () => [], run: async (h, on) => { items.forEach((i) => { if ((h === 'all' || i.h === h) && i.state !== 'done') { i.state = on ? 'down' : 'pause'; i.run = on; if (!on) i.down = i.peers = 0; } }); return true; },
      remove: async (h) => { items.splice(items.findIndex((i) => i.h === h), 1); return true; },
      files: async (h) => { const it = items.find((i) => i.h === h) || items[0]; return { dir: it.dir, trackers: ['tracker.example.org'], files: files.map(([n, s], i) => ({ i, n: n.split('/').pop(), s, have: s * pct(it) / 100, on: true, p: false })) }; },
      choose: async () => true, open: async () => true, magnet: async (h) => 'magnet:?xt=urn:btih:' + h, set: async (p) => Object.assign(cfg, p), pick: async (w) => (w === 'file' ? 'C:\\x.torrent' : 'D:\\Downloads'),
      free: async () => 900 * GB, links: async (on) => { if (on != null) links = on; return links; }, onDone: (f) => { cb.done = f; }, onArrived: () => {}, onCount: () => {}
    };
  })();
  const api = () => (window.hawkzy && window.hawkzy.torrent) || demo;

  let L = null, R = null, st = { cfg: {}, items: [], free: null }, sel = load('twb-tor-sel', ''), show = 'all', tab = 'one', tick = 0;
  let look = null;                 // { busy, src, at } while looking · { ...answer, on:Set, dir } when the files are known
  let queue = [], msg = '', bad = false, detail = null, detailAt = 0, armed = '', linksOn = null, fq = '';
  const say = (t, b) => { msg = t || ''; bad = !!b; const el = L && L.querySelector('.tor-msg'); if (el) { el.textContent = msg; el.className = 'tor-msg' + (bad ? ' bad' : ''); el.hidden = !msg; } };
  const errT = (e) => String((e && e.message) || e);
  const find = (h) => st.items.find((i) => i.h === h);

  /* ---------- the pages ---------- */
  function left() {
    return `<div class="planner tor">
      <div class="pl-head"><span class="chap-num">Chapter XV</span><h2 class="chap-title small">Torrent</h2></div>
      <div class="tor-add"><input class="tor-src" type="text" spellcheck="false" autocomplete="off" placeholder="Paste a magnet link or the address of a .torrent" aria-label="Magnet link or address">
        <button class="gold-btn sm tor-go">Add</button><button class="chip tor-file" title="Choose a .torrent file on this PC — or drop one on the book">.torrent file…</button></div>
      <p class="tor-msg" hidden></p>
      <div class="tor-sum"></div>
      <section class="pane grow"><div class="pane-head"><h3>Your torrents</h3></div>
        <div class="seg tor-filt"></div>
        <div class="pane-body tor-list"></div></section>
    </div>`;
  }
  function right() { return '<div class="planner tor"><div class="tor-right"></div></div>'; }

  const LABEL = { down: 'Downloading', seed: 'Sharing', done: 'Finished', pause: 'Paused', check: 'Checking', error: 'Stopped' };
  const kind = (i) => (['done', 'seed'].includes(i.state) ? 'done' : ['down', 'check'].includes(i.state) ? 'down' : 'pause');
  function line(i) {
    if (i.state === 'error') return i.err || 'Something went wrong';
    if (i.state === 'check') return i.size && i.checked ? `Checking what is on the disk · ${pctT(Math.min(100, i.checked / i.size * 100))}` : 'Getting ready…';
    if (i.state === 'down') return i.down > 1024 ? `${speed(i.down)}${i.eta != null ? ` · ${time(i.eta)} left` : ''} · ${i.peers} ${i.peers === 1 ? 'person' : 'people'}` : i.peers ? `Connected to ${i.peers} — waiting for the first pieces…` : 'Looking for people who share it…';
    if (i.state === 'seed') return `Sharing ${speed(i.up || 0)} · ${i.peers} ${i.peers === 1 ? 'person' : 'people'}`;
    if (i.state === 'done') return `Finished${i.doneAt ? ' ' + new Date(i.doneAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}`;
    return 'Paused';
  }
  const bar = (i) => (i.state === 'check' && i.size ? Math.min(100, (i.checked || 0) / i.size * 100) : pct(i));
  const IC = { play: '<svg viewBox="0 0 16 16"><path d="M4.500 2.800v10.400L13 8z"/></svg>', pause: '<svg viewBox="0 0 16 16"><path d="M4 3h3v10H4zM9 3h3v10H9z"/></svg>', folder: '<svg viewBox="0 0 16 16"><path d="M1.500 3.500h4.700l1.500 1.700h6.800v8.300h-13z"/></svg>' };
  let sig = '';
  function paintList() {
    if (!L || !L.isConnected) return;
    const n = { all: st.items.length, down: 0, done: 0, pause: 0 }; st.items.forEach((i) => { n[kind(i)]++; });
    const sum = st.items.reduce((a, i) => [a[0] + (i.down || 0), a[1] + (i.up || 0)], [0, 0]);
    L.querySelector('.tor-sum').innerHTML = `<div class="stat"><label>Download</label><b class="${sum[0] > 1024 ? 'live' : ''}">${speed(sum[0])}</b></div><div class="stat"><label>Upload</label><b>${speed(sum[1])}</b></div><div class="stat"><label>Free on the drive</label><b>${st.free == null ? '—' : size(st.free)}</b></div>`;
    const list = st.items.filter((i) => show === 'all' || kind(i) === show);
    const s = JSON.stringify([show, sel, n, armed, list.map((i) => [i.h, i.name, i.state, i.run])]);
    const box = L.querySelector('.tor-list');
    if (s !== sig) {
      sig = s;
      L.querySelector('.tor-filt').innerHTML = [['all', 'All'], ['down', 'Downloading'], ['done', 'Finished'], ['pause', 'Paused']].map(([k, t]) => `<button class="chip ${show === k ? 'on' : ''}" data-show="${k}">${t} <i>${n[k]}</i></button>`).join('')
        + (st.items.length > 1 ? `<span class="tor-all">${n.down ? '<button class="chip" data-all="0">Pause all</button>' : ''}${n.pause ? '<button class="chip" data-all="1">Start all</button>' : ''}</span>` : '');
      const top = box.scrollTop;
      box.innerHTML = list.map((i) => { const run = kind(i) === 'down' || i.state === 'seed'; return `<div class="tor-row k-${i.state} ${i.h === sel && tab === 'one' ? 'on' : ''}" data-h="${esc(i.h)}" tabindex="0">
          <div class="tor-r1"><b title="${esc(i.name)}">${esc(i.name)}</b><span class="tor-pct"></span></div>
          <div class="tor-bar"><i></i></div>
          <div class="tor-r2"><span class="tor-line"></span><span class="tor-size"></span></div>
          <div class="tor-act">${i.state === 'done' ? '' : `<button class="tor-ic" data-run="${run ? 0 : 1}" title="${run ? 'Pause' : 'Start'}">${run ? IC.pause : IC.play}</button>`}<button class="tor-ic" data-open title="Open its folder">${IC.folder}</button></div></div>`; }).join('')
        || `<div class="tor-empty"><p>${st.items.length ? 'None of this kind.' : 'Nothing here yet. Paste a magnet link above, drop a .torrent file on the book, or press Ctrl+V anywhere on this page.'}</p></div>`;
      box.scrollTop = top;
    }
    list.forEach((i) => {
      const el = box.querySelector(`[data-h="${CSS.escape(i.h)}"]`); if (!el) return;
      const set = (c, t) => { const x = el.querySelector(c); if (x.textContent !== t) x.textContent = t; };
      set('.tor-pct', pctT(bar(i))); set('.tor-line', line(i)); set('.tor-size', i.state === 'done' || i.state === 'seed' ? size(i.size) : `${size(i.have)} of ${size(i.size)}`);
      el.querySelector('.tor-bar i').style.width = bar(i) + '%';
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
    const D = R.querySelector('.tor-dl'); if (D) D.innerHTML = facts(i);
    const b = R.querySelector('.tor-big i'); if (b) b.style.width = bar(i) + '%';
    const t = R.querySelector('.tor-bigt'); if (t) t.innerHTML = `<b>${pctT(bar(i))}</b><span>${esc(line(i))}</span>`;
    if (detail && detail.h === sel) detail.files.forEach((f) => { const e = R.querySelector(`[data-fp="${f.i}"]`); if (e && f.s) { e.textContent = pctT(Math.min(100, f.have / f.s * 100)); const o = R.querySelector(`[data-fo="${f.i}"]`); if (o) o.disabled = f.have < f.s; } });
  }
  const facts = (i) => [['Size', size(i.size)], ['Downloaded', size(i.have)], ['Shared', `${size(i.shared || 0)}${i.size ? ` <small>(${((i.shared || 0) / i.size).toFixed(2)}×)</small>` : ''}`], ['Connected', `${i.peers || 0}${i.seen ? ` <small>of ${i.seen} found</small>` : ''}`], ['Upload', speed(i.up || 0)], ['Added', new Date(i.added).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  let rsig = '';
  function paintRight(force) {
    if (!R || !R.isConnected) return;
    const box = R.querySelector('.tor-right');
    if (look) { rsig = ''; return paintLook(); }
    const i = find(sel);
    if (tab === 'set' || !i) return paintSet(force);
    const d = detail && detail.h === sel ? detail : null;
    const s = JSON.stringify([sel, i.state, i.name, !!d, d && d.err, d && d.files.length, fq, armed]);
    if (s === rsig && !force) return paintProgress();
    rsig = s;
    const run = kind(i) === 'down' || i.state === 'seed', top = (box.querySelector('.pane-body') || {}).scrollTop || 0;
    box.innerHTML = `<section class="pane grow"><div class="pane-head"><h3 title="${esc(i.name)}">${esc(i.name)}</h3><span class="tor-tag k-${i.state}">${LABEL[i.state] || ''}</span></div>
      <div class="pane-body">
        <div class="tor-bigt"></div><div class="tor-bar tor-big k-${i.state}"><i></i></div>
        <dl class="tor-dl"></dl>
        <div class="tor-btns">${i.state === 'done' ? `<button class="chip" data-run="1" title="Let others download it from you">Share it</button>` : `<button class="gold-btn sm" data-run="${run ? 0 : 1}">${run ? 'Pause' : i.state === 'error' ? 'Try again' : 'Start'}</button>`}<button class="chip" data-open>Open folder</button><button class="chip" data-copy>Copy link</button>
          <button class="chip ${armed === 'list' ? 'armed' : ''}" data-rm="list">${armed === 'list' ? 'Take it off the list?' : 'Remove'}</button><button class="chip ${armed === 'files' ? 'armed' : ''}" data-rm="files" title="Its files go to the Recycle Bin">${armed === 'files' ? 'Files to the Recycle Bin?' : 'Remove with files'}</button></div>
        <h4 class="ws-sub">Files ${d && d.files.length > 1 ? `<span class="tor-fh">${allBtns}</span>` : ''}</h4>
        ${d ? d.err ? `<p class="muted-s bad">${esc(d.err)}</p>` : fileList(d.files, new Set(d.files.filter((f) => f.on).map((f) => f.i)), true) : '<p class="muted-s">Reading…</p>'}
        <p class="muted-s tor-where">In <b>${esc(i.dir)}</b>${d && d.trackers.length ? ` · ${d.trackers.length} tracker${d.trackers.length === 1 ? '' : 's'}: ${esc(d.trackers.slice(0, 4).join(', '))}${d.trackers.length > 4 ? '…' : ''}` : ''}</p>
      </div></section><div class="tor-tabs"><button class="chip" data-tab="set">⚙ Torrent settings</button></div>`;
    box.querySelector('.pane-body').scrollTop = top;
    paintProgress();
    if (!d) getDetail();
  }
  const sw = (k, on) => `<label class="sw ${on ? 'on' : ''}"><input type="checkbox" data-set="${k}" ${on ? 'checked' : ''}><i></i></label>`;
  function paintSet(force) {
    const c = st.cfg, s = 'set' + JSON.stringify([c, linksOn, !!find(sel)]);
    if (s === rsig && !force) return; rsig = s;
    if (!c.dir) return;
    const box = R.querySelector('.tor-right'), lim = (k) => `<span class="tor-lim"><input type="number" min="0" step="100" data-lim="${k}" value="${c[k] || ''}" placeholder="no limit"><i>KB/s</i></span>`;
    box.innerHTML = `<section class="pane grow"><div class="pane-head"><h3>Torrent settings</h3></div><div class="pane-body tor-set">
        <div class="tg-row"><span><b>Download to</b><small title="${esc(c.dir)}">${esc(c.dir)}</small></span><button class="chip" data-dir>Change…</button></div>
        <div class="tg-row"><span><b>Choose the files first</b><small>Off: a new torrent starts at once with all its files.</small></span>${sw('ask', c.ask)}</div>
        <div class="tg-row"><span><b>When a download is finished</b><small>Sharing it for a while keeps torrents alive for others.</small></span><select data-after><option value="stop" ${c.after === 'stop' ? 'selected' : ''}>Stop at once</option><option value="ratio" ${c.after === 'ratio' ? 'selected' : ''}>Share as much as I took</option><option value="keep" ${c.after === 'keep' ? 'selected' : ''}>Keep sharing</option></select></div>
        <div class="tg-row"><span><b>Download limit</b><small>Leave some of your line for games and video.</small></span>${lim('down')}</div>
        <div class="tg-row"><span><b>Upload limit</b><small>While downloading you also share the pieces you have.</small></span>${lim('up')}</div>
        <div class="tg-row"><span><b>Let others reach this PC</b><small>Opens a port in your router (UPnP) while torrents run: more people to download from. Windows may ask once. Off: the book only connects outwards.</small></span>${sw('port', c.port)}</div>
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
    L = l; R = r; sig = rsig = ''; armed = '';
    const ip = L.querySelector('.tor-src');
    L.querySelector('.tor-go').onclick = () => (ip.value.trim() ? lookAt(ip.value) : ip.focus());
    ip.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') lookAt(ip.value); };
    ip.onpaste = () => setTimeout(() => { if (/^\s*magnet:\?/i.test(ip.value)) lookAt(ip.value); }, 0);   // a pasted magnet link needs no button
    L.querySelector('.tor-file').onclick = async () => { try { const p = await api().pick('file'); if (p) lookAt(p); } catch (e) { say(errT(e), true); } };
    L.addEventListener('click', (e) => {
      const f = e.target.closest('[data-show]'); if (f) { show = f.dataset.show; return paintList(); }
      const a = e.target.closest('[data-all]'); if (a) return act(() => api().run('all', a.dataset.all === '1'));
      const row = e.target.closest('.tor-row'); if (!row) return;
      const h = row.dataset.h, b = e.target.closest('[data-run]');
      if (b) return act(() => api().run(h, b.dataset.run === '1'));
      if (e.target.closest('[data-open]')) return act(() => api().open(h));
      if (look && !look.busy) dropLook();
      sel = h; tab = 'one'; detail = null; fq = ''; armed = ''; save('twb-tor-sel', sel); paintList(); paintRight();
    });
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
      const run = t.closest('[data-run]'); if (run) return act(() => api().run(sel, run.dataset.run === '1'));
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
      if (t.dataset.lim) return act(() => api().set({ [t.dataset.lim]: Math.max(0, +t.value || 0) }));
      if (t.dataset.after != null) return act(() => api().set({ after: t.value }));
    });
    R.addEventListener('input', (e) => { if (e.target.classList.contains('tor-fq')) { fq = e.target.value; paintRight(true); const q = R.querySelector('.tor-fq'); if (q) { q.focus(); q.setSelectionRange(fq.length, fq.length); } } });
    R.addEventListener('keydown', (e) => { if (e.target.matches('input')) e.stopPropagation(); });
    refresh();
    clearInterval(tick);
    tick = setInterval(() => {
      if (!l.isConnected) { clearInterval(tick); return; }
      if (document.hidden) return;
      const w = look && look.busy && R.querySelector('.tor-waitt'); if (w) { const s = Math.round((Date.now() - look.at) / 1000); w.textContent = s < 8 ? 'Usually a few seconds' : `${s} s · nobody has answered yet`; }
      refresh();
      const i = find(sel); if (!look && tab === 'one' && i && detail && detail.h === sel && (['down', 'check'].includes(i.state) ? Date.now() - detailAt > 2500 : detail.state !== i.state)) getDetail();
    }, 1000);
    if (queue.length && !look) next(); else if (look) paintRight(true);
  }
  // Ctrl+V anywhere on this page
  document.addEventListener('paste', (e) => {
    if (!L || !L.isConnected || e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
    const t = (e.clipboardData && e.clipboardData.getData('text') || '').trim();
    if (/^magnet:\?|^https?:\/\/\S+$|^[0-9a-f]{40}$/i.test(t)) { e.preventDefault(); lookAt(t); }
  });

  /* ---------- from outside: a link clicked in the browser, a dropped file, a finished download ---------- */
  const index = () => (window.HawkzyMenus || []).findIndex((m) => m.name === 'Torrent');
  const here = () => L && L.isConnected;
  async function take() {
    const l = await api().arrived().catch(() => []); if (!l.length) return;
    queue.push(...l);
    if (here()) { if (!look) next(); } else if (window.HawkzyGo && index() >= 0) window.HawkzyGo(index());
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
  // how many are downloading, on the chapter's button
  function badge(n) {
    const li = document.querySelector('#menu li[data-chapter="Torrent"]'); if (!li) return;
    let b = li.querySelector('.menu-badge');
    if (!n) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'menu-badge'; li.appendChild(b); }
    b.textContent = n; b.title = `${n} downloading`;
  }
  const a = api();
  a.onDone(done); a.onArrived(take); a.onCount(badge);
  if (window.hawkzy) window.addEventListener('load', () => setTimeout(take, 1200));   // the book was started by a link

  window.MenuTorrent = { left, right, mount };
})();
