/* =========================================================
   PC Monitor › Processes  (window.MonProcs)
   Task Manager's Processes page: Apps, Background processes and Windows processes, each program with its windows and
   processes folded under it, sortable columns with the totals on top, heat colours, and the same right-click menu.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const hz = () => window.hawkzy || null, api = () => hz() && hz().procs, errT = (e) => String((e && e.message) || e);
  const big = (b) => { const m = (b || 0) / 1048576; return m >= 1024 ? (m / 1024).toFixed(m >= 10240 ? 1 : 2) + ' GB' : m.toFixed(1) + ' MB'; };
  const N1 = new Intl.NumberFormat('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const longDur = (s) => { const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`; };
  const pct = (v) => (v > 0 && v < .05 ? '0.1' : v >= 99.95 ? '100' : v ? v.toFixed(1) : '0') + '%';
  const POWER = ['Very low', 'Low', 'Moderate', 'High', 'Very high'];

  /* ---------- the columns: [heading, width, numbers?, shown from the start, why] ---------- */
  const COLS = {
    name: ['Name', 250, 0, 1], type: ['Type', 120, 0, 0, 'App, background or part of Windows'], status: ['Status', 78, 0, 1, 'Suspended, efficiency mode or not responding'], by: ['Publisher', 150, 0, 0, 'Who made it'], pid: ['PID', 64, 1, 0, 'Its number'], file: ['Process name', 150, 0, 0, 'The file it runs from'],
    cpu: ['CPU', 58, 1, 1, 'Share of the whole processor'], mem: ['Memory', 88, 1, 1, 'Memory only it uses'], disk: ['Disk', 76, 1, 1, 'Reading and writing'], net: ['Network', 82, 1, 1, 'Sent and received'],
    gpu: ['GPU', 62, 1, 0, 'Its busiest part of the graphics card'], eng: ['GPU engine', 140, 0, 0, 'Which part that is'], power: ['Power usage', 100, 0, 0, 'Worked out from CPU, GPU and disk']
  };
  const KEYS = Object.keys(COLS);
  let cols = load('twb-pr-columns', null);
  if (!Array.isArray(cols) || !cols.every((c) => c && COLS[c.k] && c.w > 0) || !cols.some((c) => c.k === 'name')) cols = KEYS.filter((k) => COLS[k][3]).map((k) => ({ k, w: COLS[k][1] }));
  const has = (k) => cols.some((c) => c.k === k), keepCols = () => save('twb-pr-columns', cols);

  const S = { st: new Map(), rows: [], wins: [], svc: {}, tot: {}, seq: 0, sort: load('twb-pr-order', { k: 'name', d: 1 }), type: load('twb-pr-type', true), speed: load('twb-pr-speed', 1000), paused: false, memPct: load('twb-pr-mempct', false), q: '',
    open: new Set(), shut: new Set(load('twb-pr-shut', [])), sel: '', info: null, msg: '', bad: false, arm: '', icons: {}, want: new Set() };
  if (![500, 1000, 4000].includes(S.speed)) S.speed = 1000;
  if (!COLS[S.sort.k]) S.sort = { k: 'name', d: 1 };
  let pL = null, pR = null, pane = null, wide = null, timer = 0, busy = false, tree = [], shown = [], els = new Map(), headK = '';

  /* ---------- made-up programs for the preview in a browser ---------- */
  const demo = (() => {
    const P = 'C:\\Program Files\\', W = 'C:\\Windows\\System32\\', G = 'Google LLC', M = 'Microsoft Corporation';
    const base = [[100, 100, 'chrome.exe', 'Google Chrome', P + 'Google\\Chrome\\chrome.exe', G, 0, 3, 320, 'A quiet evening playlist - Google Chrome'], [101, 100, 'chrome.exe', 'Google Chrome', P + 'Google\\Chrome\\chrome.exe', G, 0, 6.2, 410], [102, 100, 'chrome.exe', 'Google Chrome', P + 'Google\\Chrome\\chrome.exe', G, 0, .4, 96, '', 2], [103, 100, 'chrome.exe', 'Google Chrome', P + 'Google\\Chrome\\chrome.exe', G, 0, 0, 62, '', 2],
      [200, 200, 'Spotify.exe', 'Spotify', P + 'Spotify\\Spotify.exe', 'Spotify AB', 0, .8, 240, 'Spotify Premium'], [210, 210, 'steam.exe', 'Steam', P + 'Steam\\steam.exe', 'Valve Corporation', 0, .3, 180, 'Steam'], [211, 210, 'steamwebhelper.exe', 'Steam Client WebHelper', P + 'Steam\\steamwebhelper.exe', 'Valve Corporation', 0, 1.1, 260],
      [220, 220, 'Taskmgr.exe', 'Task Manager', W + 'Taskmgr.exe', M, 0, .6, 64, 'Task Manager'], [230, 230, 'the-windows-book.exe', 'The Windows Book', P + 'The Windows Book\\TheWindowsBook.exe', 'Hawkzy', 0, .9, 88, 'The Windows Book', 0, 1], [240, 240, 'explorer.exe', 'Windows Explorer', 'C:\\Windows\\explorer.exe', M, 1, .5, 120, 'Pictures - File Explorer'], [250, 250, 'notepad.exe', 'Notepad', P + 'WindowsApps\\Notepad.exe', M, 0, 0, 34, 'Shopping list - Notepad'],
      [300, 300, 'MsMpEng.exe', 'Antimalware Service Executable', P + 'Defender\\MsMpEng.exe', M, 0, .7, 210], [310, 310, 'nvcontainer.exe', 'NVIDIA Container', P + 'NVIDIA\\nvcontainer.exe', 'NVIDIA Corporation', 0, .1, 32], [320, 320, 'SearchHost.exe', 'Search', 'C:\\Windows\\SystemApps\\SearchHost.exe', M, 0, 0, 91, '', 1], [330, 330, 'RuntimeBroker.exe', 'Runtime Broker', W + 'RuntimeBroker.exe', M, 0, 0, 7], [340, 340, 'ctfmon.exe', 'CTF Loader', W + 'ctfmon.exe', M, 0, .1, 9], [350, 350, 'OneDrive.exe', 'Microsoft OneDrive', P + 'OneDrive\\OneDrive.exe', M, 0, .2, 71],
      [4, 4, 'System', '', '', '', 1, .6, .1], [500, 500, 'dwm.exe', 'Desktop Window Manager', W + 'dwm.exe', M, 1, 1.4, 130], [510, 510, 'csrss.exe', 'Client Server Runtime Process', W + 'csrss.exe', M, 1, 0, 2], [520, 520, 'lsass.exe', 'Local Security Authority Process', W + 'lsass.exe', M, 1, 0, 12], [530, 530, 'svchost.exe', 'Host Process for Windows Services', W + 'svchost.exe', M, 1, .1, 14], [540, 540, 'svchost.exe', 'Host Process for Windows Services', W + 'svchost.exe', M, 1, 0, 9]];
    const now = Date.now() / 1000, j = (v) => Math.max(0, v + (Math.random() - .5) * v * .8);
    return (since) => ({ seq: 1, threads: 3120, cpu: j(18), mem: 14.2e9, memTotal: 34.2e9, disk: j(3), net: j(4e5), gpu: j(12),
      new: since ? [] : base.map((b, i) => ({ pid: b[0], ppid: b[1] === b[0] ? 10 : b[1], start: now - 900 * (i + 2), name: b[2], desc: b[3], exe: b[4], by: b[5], sys: !!b[6], lock: b[0] === 4 || /csrss|lsass|dwm|book/.test(b[2]), book: !!b[11] })),
      rows: base.map((b) => [b[0], b[1], +j(b[7]).toFixed(1), b[8] * 1048576 * (1 + Math.random() * .004), b[7] > .5 ? j(2e5) : 0, b[7] > .5 ? j(3e4) : 0, [101, 500, 200].includes(b[0]) ? +j(4).toFixed(1) : 0, [101, 500, 200].includes(b[0]) ? 'GPU 0 · 3D' : '', b[10] || 0, 12]),
      wins: base.filter((b) => b[9]).map((b) => ({ h: b[0] * 10, pid: b[0], title: b[9], hung: false })), svc: { 530: ['DCOM Server Process Launcher', 'Plug and Play', 'Power'], 540: ['Windows Audio'] } });
  })();

  /* ---------- from processes to what you see ---------- */
  const neat = (p) => { const d = p.desc; return d && !/^[\s.]*$/.test(d) ? d : p.name.replace(/\.exe$/i, ''); };
  const sum = (l) => { const o = { cpu: 0, mem: 0, disk: 0, net: 0, gpu: 0, eng: '', th: 0 }; for (const p of l) { o.cpu += p.cpu; o.mem += p.mem; o.disk += p.disk; o.net += p.net; o.th += p.th; if (p.gpu > o.gpu) { o.gpu = p.gpu; o.eng = p.eng; } } return o; };
  const power = (r) => { const v = r.cpu + r.gpu * .6 + r.disk / 1048576 / 40; return v < 1 ? 0 : v < 6 ? 1 : v < 18 ? 2 : v < 40 ? 3 : 4; };
  function build() {
    const by = new Map(), wins = new Map(); for (const w of S.wins) { if (!wins.has(w.pid)) wins.set(w.pid, []); wins.get(w.pid).push(w); }
    for (const a of S.rows) { const s = S.st.get(a[0]); if (!s) continue; const p = { ...s, cpu: a[2], mem: a[3], disk: a[4], net: a[5], gpu: a[6], eng: a[7], asleep: !!(a[8] & 1), eco: !!(a[8] & 2), th: a[9], wins: wins.get(a[0]) || [] }; if (!by.has(a[1])) by.set(a[1], []); by.get(a[1]).push(p); }
    tree = [];
    for (const [root, l] of by) {
      const top = l.find((p) => p.pid === root) || l[0], w = l.flatMap((p) => p.wins), svc = S.svc[top.pid] || null, face = top.wins.length || !w.length ? top : l.find((p) => p.wins.length);
      const g = { key: 'g:' + root, pid: top.pid, exe: face.exe || top.exe, file: top.name, by: top.by, list: l, wins: w, svc, ...sum(l), kind: w.length ? 'app' : top.sys ? 'win' : 'bg', lock: l.every((p) => p.lock), book: top.book, hung: w.some((x) => x.hung), asleep: l.every((p) => p.asleep), eco: l.every((p) => p.eco), some: l.some((p) => p.eco), start: top.start };
      g.name = svc && svc.length ? 'Service Host: ' + svc[0] : neat(face); g.n = svc ? svc.length : l.length; g.more = w.length > 0 || l.length > 1 || !!(svc && svc.length);
      tree.push(g);
    }
  }
  const KIND = { app: 'App', bg: 'Background process', win: 'Windows process' }, GROUPS = [['app', 'Apps'], ['bg', 'Background processes'], ['win', 'Windows processes']];
  const val = (r, k) => (k === 'name' ? r.name : k === 'type' ? KIND[r.kind] || '' : k === 'status' ? status(r) : k === 'by' ? r.by || '' : k === 'file' ? r.file || '' : k === 'eng' ? r.eng || '' : k === 'power' ? power(r) : r[k] || 0);
  const status = (r) => (r.hung ? 'Not responding' : r.asleep ? 'Suspended' : r.eco ? 'Efficiency mode' : '');
  const coll = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
  const order = (a, b) => { const { k, d } = S.sort, x = val(a, k), y = val(b, k); return (typeof x === 'string' ? coll.compare(x, y) : x - y) * d || coll.compare(a.name, b.name) || a.pid - b.pid; };
  const kid = (p) => ({ ...p, key: 'p:' + p.pid, file: p.name, name: neat(p), hung: p.wins.some((w) => w.hung), list: [p], sub: true });
  function visible() {
    const q = S.q.trim().toLowerCase(), hit = (r) => !q || [r.name, r.file, r.by, String(r.pid), ...r.wins.map((w) => w.title), ...(r.svc || [])].some((t) => t && t.toLowerCase().includes(q)) || r.list.some((p) => p.name.toLowerCase().includes(q) || String(p.pid) === q);
    const out = [], put = (g) => {
      out.push(g); if (!S.open.has(g.key)) return;
      if (g.svc) for (const s of [...g.svc].sort(coll.compare)) out.push({ key: `s:${g.pid}:${s}`, name: s, leaf: 'svc', of: g });
      for (const w of g.wins) out.push({ key: 'w:' + w.h, name: w.title, leaf: 'win', h: w.h, of: g, hung: w.hung });
      if (g.list.length > 1) out.push(...g.list.map(kid).sort(order));
    };
    const l = tree.filter(hit).sort(order);
    if (!S.type) l.forEach(put); else for (const [k, t] of GROUPS) { const m = l.filter((g) => g.kind === k); if (!m.length) continue; out.push({ key: 'h:' + k, head: `${t} (${m.length})`, k, shut: S.shut.has(k) }); if (!S.shut.has(k) || q) m.forEach(put); }
    return out;
  }

  /* ---------- drawing: only what changed is touched ---------- */
  const LEAF = '<svg class="tm-leaf" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19C4 10 9 5 20 4c0 11-5 16-13 15M5 20c2-6 5-9 9-11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const WIN = '<svg class="pr-ic tm-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM4 9h16" fill="none" stroke="currentColor" stroke-width="1.600"/></svg>', GEAR = '<svg class="pr-ic tm-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"/></svg>';
  const icon = (exe) => { const u = exe && S.icons[exe]; if (exe && u === undefined) S.want.add(exe); return u ? `<img class="pr-ic" src="${esc(u)}" alt="">` : '<i class="pr-ic none"></i>'; };
  async function icons() {
    const a = hz() && hz().winset && hz().winset.icons, want = [...S.want].filter((p) => S.icons[p] === undefined).slice(0, 80); S.want.clear(); if (!want.length || !a) return; want.forEach((p) => (S.icons[p] = ''));
    try { Object.assign(S.icons, (await a(want)) || {}); paint(); side(); } catch {}
  }
  const heat = (v, top) => { const x = Math.min(1, (v || 0) / top); return (x ? .12 + Math.round(Math.sqrt(x) * 12) / 12 * .88 : 0).toFixed(2); };
  function cell(r, k) {
    switch (k) {
      case 'type': return [KIND[r.kind] || '', '']; case 'status': return [r.hung ? '<em class="tm-hung">Not responding</em>' : r.asleep ? 'Suspended' : r.eco || r.some ? LEAF + (r.eco ? '<i class="tm-et">Efficiency mode</i>' : '') : '', ''];
      case 'by': return [esc(r.by || ''), '']; case 'pid': return [r.list && r.list.length > 1 && !r.sub ? '' : String(r.pid), '']; case 'file': return [esc(r.file || ''), ''];
      case 'cpu': return [pct(r.cpu), heat(r.cpu, 40)]; case 'mem': return [S.memPct && S.tot.memTotal ? pct(r.mem / S.tot.memTotal * 100) : N1.format(r.mem / 1048576) + ' MB', heat(r.mem, 4e9)];
      case 'disk': return [(r.disk >= 52429 ? N1.format(r.disk / 1048576) : r.disk > 1000 ? '0.1' : '0') + ' MB/s', heat(r.disk > 1000 ? r.disk : 0, 6e7)]; case 'net': return [(r.net * 8 >= 5e4 ? N1.format(r.net * 8 / 1e6) : r.net > 120 ? '0.1' : '0') + ' Mbps', heat(r.net > 120 ? r.net : 0, 1e7)];
      case 'gpu': return [pct(r.gpu), heat(r.gpu, 50)]; case 'eng': return [esc(r.eng || ''), '']; case 'power': { const p = power(r); return [POWER[p], [0, .2, .45, .7, 1][p].toFixed(2)]; }
    } return ['', ''];
  }
  function nameCell(r) {
    const open = S.open.has(r.key); if (r.leaf) return `<i class="tm-tw none"></i>${r.leaf === 'win' ? WIN : GEAR}<b>${esc(r.name)}</b>${r.hung ? '<em class="tm-hung">Not responding</em>' : ''}`;
    return `<i class="tm-tw ${r.more ? (open ? 'open' : '') : 'none'}" ${r.more ? 'data-tw' : ''}>›</i>${icon(r.exe)}<b>${esc(r.name)}</b>${!r.sub && r.n > 1 ? `<em>(${r.n})</em>` : ''}`;
  }
  function paint() {
    if (!pane) return; const box = pane.querySelector('.tm-rows'), head = cols.map((c) => c.k).join(); if (headK !== head) { headK = head; box.textContent = ''; els.clear(); }
    shown = visible(); let at = box.firstChild; const keep = new Set();
    for (const r of shown) {
      keep.add(r.key); let e = els.get(r.key);
      if (!e) {
        const n = document.createElement('div'); n.dataset.k = r.key; n.setAttribute('role', 'row');
        if (r.head) n.innerHTML = '<span class="tm-gh"></span>'; else n.innerHTML = cols.map((c) => `<span class="${c.k === 'name' ? 'tm-n' : COLS[c.k][2] ? 'tm-v' : 'tm-t'}" role="cell"></span>`).join('');
        e = { n, c: [...n.children], t: [], h: [] }; els.set(r.key, e);
      }
      if (r.head) { const t = `<i class="tm-tw ${r.shut ? '' : 'open'}" data-tw>›</i>${esc(r.head)}`; if (e.t[0] !== t) { e.t[0] = t; e.c[0].innerHTML = t; } }
      else cols.forEach((c, i) => { const [t, h] = c.k === 'name' ? [nameCell(r), ''] : r.leaf ? ['', ''] : cell(r, c.k); if (e.t[i] !== t) { e.t[i] = t; e.c[i].innerHTML = t; if (c.k === 'name') e.c[i].title = r.name; else if (!COLS[c.k][2]) e.c[i].title = e.c[i].textContent; } if (e.h[i] !== h) { e.h[i] = h; if (h) e.c[i].style.setProperty('--h', h); } });
      const cls = r.head ? 'tm-row tm-g' : `tm-row${r.sub || r.leaf ? ' sub' : ''}${r.leaf ? ' tm-leaf' : ''}${S.sel === r.key ? ' sel' : ''}`; if (e.cls !== cls) { e.cls = cls; e.n.className = cls; }
      if (at === e.n) at = at.nextSibling; else box.insertBefore(e.n, at);
    }
    for (const [k, e] of els) if (!keep.has(k)) { e.n.remove(); els.delete(k); }
    const none = pane.querySelector('.tm-none'); none.hidden = shown.length > 0; none.textContent = tree.length ? 'Nothing with that name' : 'Reading the processes…';
    const t = S.tot, T = { cpu: t.cpu != null ? Math.round(t.cpu) + '%' : '', mem: t.memTotal ? Math.round(t.mem / t.memTotal * 100) + '%' : '', disk: t.disk != null ? Math.round(t.disk) + '%' : '', net: t.net != null ? N1.format(t.net * 8 / 1e6) + ' Mbps' : '', gpu: t.gpu != null ? Math.round(t.gpu) + '%' : '' };
    pane.querySelectorAll('.tm-head [data-col]').forEach((b) => { const k = b.dataset.col, v = T[k] || '', s = b.querySelector('.tm-sum'); if (s.textContent !== v) s.textContent = v; const on = S.sort.k === k; b.classList.toggle('on', on); b.setAttribute('aria-sort', on ? (S.sort.d > 0 ? 'ascending' : 'descending') : 'none'); b.querySelector('.tm-arr').textContent = on ? (S.sort.d > 0 ? '▲' : '▼') : ''; });
    if (fontK !== fonts().map((x) => x[0] + x[2]).join('|')) widths();
    pane.querySelector('.pr-meta').textContent = S.rows.length ? `${S.rows.length} processes · ${(t.threads || 0).toLocaleString('en')} threads` : ''; acts(); icons();
  }
  const sel = () => { const k = S.sel; if (!k) return null; if (k[0] === 'g') return tree.find((g) => g.key === k) || null; if (k[0] === 'p') { const id = +k.slice(2); for (const g of tree) { const p = g.list.find((x) => x.pid === id); if (p) return kid(p); } return null; } const e = shown.find((r) => r.key === k); return e ? { ...e.of, key: k, leaf: e.leaf, h: e.h, name: e.name } : null; };
  function acts() {
    const r = sel(), e = pane.querySelector('[data-a="end"]'), c = pane.querySelector('[data-a="eco"]'); e.disabled = !r || r.lock; e.title = r && r.lock ? why(r) : 'End task (Delete)'; c.disabled = !r || r.lock || !!r.leaf; c.classList.toggle('on', !!(r && r.eco)); e.textContent = r && S.arm === r.key ? 'Sure? End it' : 'End task';
  }
  const why = (r) => (r.book ? 'This is The Windows Book itself' : 'Windows needs this one: ending it would crash Windows');

  /* ---------- the right page: what you picked ---------- */
  const PRI = [['high', 'High'], ['above', 'Above normal'], ['normal', 'Normal'], ['below', 'Below normal'], ['low', 'Low']];
  function side() {
    const box = pR && pR.isConnected && pR.querySelector('.pr-side'); if (!box || document.activeElement?.classList.contains('pr-pri')) return; const s = sel(); let html;
    if (!s) {
      const top = (k) => [...tree].sort((a, b) => b[k] - a[k]).slice(0, 6), li = (g, v) => `<li data-pick="${g.key}">${icon(g.exe)}<span>${esc(g.name)}</span><b>${v}</b></li>`;
      html = `<div class="pr-hint">Click a program to see it here. Right-click for everything you can do with it.</div><h4 class="sw-h">Using the most CPU</h4><ul class="pr-top">${top('cpu').map((g) => li(g, pct(g.cpu))).join('')}</ul><h4 class="sw-h">Using the most memory</h4><ul class="pr-top">${top('mem').map((g) => li(g, big(g.mem))).join('')}</ul>`;
    } else {
      const one = s.list.length === 1, i = one && S.info && S.info.pid === s.pid ? S.info : null, arm = S.arm === s.key, st = status(s);
      html = `<div class="pr-who">${icon(s.exe).replace('pr-ic', 'pr-ic big')}<div><h3>${esc(s.name)}${one ? '' : ` <small>${s.list.length} processes</small>`}</h3><p>${esc([s.sub ? 'One of its processes' : KIND[s.kind], st, s.by].filter(Boolean).join(' · '))}</p></div></div>
      <div class="stats four pr-stats"><div class="stat"><label>CPU</label><b>${pct(s.cpu)}</b></div><div class="stat"><label>Memory</label><b>${big(s.mem)}</b></div><div class="stat"><label>Disk</label><b>${cell(s, 'disk')[0]}</b></div><div class="stat"><label>Network</label><b>${cell(s, 'net')[0]}</b></div></div>
      <div class="sw-btnrow pr-acts"><button class="gold-btn sm ${arm ? 'armed' : ''}" data-do="end" ${s.lock ? `disabled title="${esc(why(s))}"` : ''}>${arm ? 'Sure? End it' : one ? 'End task' : 'End all ' + s.list.length}</button>${s.h ? '<button class="chip" data-do="switch">Go to the window</button>' : ''}${one ? `<button class="chip" data-do="tree" ${s.lock ? 'disabled' : ''} title="End it and everything it started">End process tree</button>` : ''}<button class="chip ${s.eco ? 'on' : ''}" data-do="eco" ${s.lock ? 'disabled' : ''} title="Lowest priority, on the frugal cores">Efficiency mode</button>
        ${/^explorer\.exe$/i.test(s.file) ? '<button class="chip" data-do="explorer" title="The taskbar and desktop come back by themselves">Restart</button>' : ''}<button class="chip" data-do="folder" ${s.exe ? '' : 'disabled'}>Open file location</button><button class="chip" data-do="search">Search online</button><button class="chip" data-do="props" ${s.exe ? '' : 'disabled'}>Properties</button></div>
      ${s.lock ? `<p class="pr-lock">${esc(why(s))}.</p>` : ''}<div class="rm-msg ${S.bad ? 'bad' : ''}" role="status" ${S.msg ? '' : 'hidden'}>${esc(S.msg)}</div>
      ${s.svc && s.svc.length ? `<h4 class="sw-h">The services in it</h4><p class="tm-svc">${s.svc.map(esc).join(' · ')}</p>` : ''}
      ${one ? `<div class="pr-info"><div><span>PID</span><b>${s.pid}</b></div><div><span>Started by</span><b>${i && i.parent ? `<a data-pick="p:${i.parent.pid}">${esc(i.parent.name)} (${i.parent.pid})</a>` : 'Not known'}</b></div>
        <div><span>Priority</span><b>${s.lock ? esc(PRI.find((x) => x[0] === (i && i.priority))?.[1] || 'Not known') : `<select class="pr-pri">${(i && i.priority === 'realtime' ? [['realtime', 'Realtime']] : []).concat(PRI).map(([k, n]) => `<option value="${k}" ${i && i.priority === k ? 'selected' : ''}>${n}</option>`).join('')}${i && i.priority ? '' : '<option selected disabled>…</option>'}</select>`}</b></div>
        <div><span>Running for</span><b>${s.start ? longDur(Math.max(0, Date.now() / 1000 - s.start)) : 'Not known'}</b></div><div><span>Read / written</span><b>${i ? big(i.readTotal) + ' / ' + big(i.writeTotal) : '…'}</b></div><div><span>Threads</span><b>${s.th}</b></div>
        <div class="wide"><span>Where</span><b class="pr-path">${esc(s.exe || 'Windows doesn’t say')}</b></div>${i && i.cmd && i.cmd !== s.exe ? `<div class="wide"><span>Started with</span><b class="pr-path">${esc(i.cmd)}</b></div>` : ''}</div>`
        : `<h4 class="sw-h">Its processes</h4><div class="pr-kids">${[...s.list].sort((a, b) => b.mem - a.mem).map((p) => `<div class="pr-kid" data-pick="p:${p.pid}"><span>${esc(neat(p))} · ${p.pid}</span><b>${pct(p.cpu)}</b><b>${big(p.mem)}</b></div>`).join('')}</div>`}`;
    }
    if (side.h !== html || !box.firstChild) { side.h = html; box.innerHTML = html; }
  }
  const say = (m, bad) => { S.msg = m || ''; S.bad = !!bad; side(); const n = pane && pane.querySelector('.tm-say'); if (n) { n.textContent = S.msg; n.hidden = !S.msg || !wide; n.classList.toggle('bad', S.bad); } clearTimeout(say.t); if (m) say.t = setTimeout(() => say(''), 6000); };

  /* ---------- looking, once a second while the page is open ---------- */
  async function tick(force) {
    if (!pL || !pL.isConnected) { clearInterval(timer); narrow(); shutMenu(); return; }
    if (pL.querySelector('.mon-pane[data-m="procs"]').hidden || ((S.paused || document.hidden) && !force) || busy) return; busy = true;
    try {
      const a = api(), r = a ? await a.list(S.seq, has('gpu') || has('eng') || has('power')) : demo(S.seq); if (r.seq < S.seq) { S.seq = 0; S.st.clear(); busy = false; return tick(force); }
      for (const n of r.new) S.st.set(n.pid, n); S.seq = r.seq; S.rows = r.rows; S.wins = r.wins; S.svc = r.svc || {}; S.tot = r; const live = new Set(r.rows.map((x) => x[0])); for (const k of S.st.keys()) if (!live.has(k)) S.st.delete(k);
      build(); if (S.sel && !sel()) S.sel = ''; paint(); side();
    } catch (e) { say(errT(e), true); }
    busy = false;
  }
  const pace = () => { clearInterval(timer); timer = setInterval(tick, S.speed); };
  async function info() { const s = sel(), a = api(); if (!s || s.list.length !== 1) return; if (!a) { S.info = { pid: s.pid, cmd: `"${s.exe}"`, parent: { pid: 900, name: 'explorer.exe' }, priority: 'normal', readTotal: 9.2e7, writeTotal: 3.1e7 }; return side(); } try { S.info = await a.info(s.pid); side(); } catch {} }
  function pick(k) { if (S.sel !== k) { S.sel = k; S.arm = ''; S.msg = ''; } paint(); side(); info(); }
  const many = (n, w) => `${n} ${w}${n === 1 ? '' : 'es'}`;

  /* ---------- doing ---------- */
  async function act(what, r) {
    const a = api(); if (!r) return; const mine = r.list.filter((p) => !p.lock);
    try {
      if (what === 'end' || what === 'tree') {
        if (r.lock) return say(why(r) + '.', true);
        if ((r.kind === 'win' || r.sys) && S.arm !== r.key) { S.arm = r.key; paint(); side(); setTimeout(() => { if (S.arm === r.key) { S.arm = ''; paint(); side(); } }, 3500); return; } S.arm = '';   // a part of Windows: asked twice
        if (!a) { S.rows = S.rows.filter((x) => !mine.some((p) => p.pid === x[0])); S.sel = ''; build(); paint(); return say(`Ended ${r.name}.`); }
        const o = await a.end(mine.map((p) => p.pid), mine.map((p) => p.start), what === 'tree'), left = (o.refused || []).length ? ` ${many(o.refused.length, 'protected process')} left running.` : '';
        S.sel = ''; say(o.failed.length ? `Windows wouldn’t end ${many(o.failed.length, 'process')}: that takes administrator rights.${left}` : `Ended ${r.name}${o.ended > 1 ? ` (${many(o.ended, 'process')})` : ''}.${left}`, o.failed.length > 0); return tick(true);
      }
      if (what === 'eco') { const on = !r.eco; if (!a) { S.rows.forEach((x) => { if (mine.some((p) => p.pid === x[0])) x[8] = on ? 2 : 0; }); build(); paint(); return side(); } const o = await a.eco(mine.map((p) => p.pid), on); say(o.failed && !o.done ? 'Windows doesn’t allow that here: it takes administrator rights.' : on ? `${r.name} now runs in efficiency mode.` : `${r.name} runs as usual again.`, o.failed && !o.done); S.info = null; info(); return tick(true); }
      if (what === 'switch' || what === 'min' || what === 'max') { const w = r.h || (r.wins[0] || {}).h; if (w && a) await a.window(w, what); return; }
      if (what === 'props') { if (hz() && hz().files && r.exe) await hz().files.props(r.exe); return; }
      if (what === 'copyname') { await navigator.clipboard.writeText(r.file || r.name); return say('Name copied.'); } if (what === 'copypath') { await navigator.clipboard.writeText(r.exe); return say('Path copied.'); }
      if (!a) return say('That works in the app.'); await a.act(what, r.exe || '', r.file || r.name || ''); if (what === 'explorer') say('Windows Explorer restarted.');
    } catch (e) { say(errT(e), true); }
  }
  async function setPri(s, level) { const a = api(); if (!a) { S.info = { ...S.info, priority: level }; return side(); } try { await a.priority(s.pid, level); say(`Priority: ${PRI.find((x) => x[0] === level)[1]}.`); } catch (e) { say(errT(e), true); } info(); }

  /* ---------- menus (the same look as My files) ---------- */
  let menuEl = null; const shutMenu = () => { if (menuEl) { menuEl.remove(); menuEl = null; } };
  function menu(x, y, items, go) {
    shutMenu(); menuEl = document.createElement('div'); menuEl.className = 'fx-menu pr-menu'; menuEl.setAttribute('role', 'menu');
    menuEl.innerHTML = items.filter(Boolean).map((i) => (i === '-' ? '<hr>' : i.length === 1 ? `<b class="tm-mh">${i[0]}</b>` : `<button role="menuitem" data-m="${i[0]}" ${i[2] ? 'disabled' : ''}>${i[1]}</button>`)).join('').replace(/^(<hr>)+|(<hr>)+$/g, '').replace(/(<hr>){2,}/g, '<hr>');
    document.body.append(menuEl); menuEl.style.left = Math.max(6, Math.min(x, innerWidth - menuEl.offsetWidth - 6)) + 'px'; menuEl.style.top = Math.max(6, Math.min(y, innerHeight - menuEl.offsetHeight - 6)) + 'px';
    menuEl.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b && !b.disabled) go(b.dataset.m); });
  }
  const mark = (on, t) => (on ? '✓ ' : '\u2003') + t;
  function rowMenu(x, y, r) {
    const pri = S.info && S.info.pid === r.pid ? S.info.priority : '', one = r.list.length === 1, w = r.h || (!r.sub && r.wins.length === 1);
    menu(x, y, [!r.leaf && !r.sub && r.more ? ['fold', S.open.has(r.key) ? 'Collapse' : 'Expand'] : 0, w ? ['switch', 'Switch to'] : 0, r.h ? ['min', 'Minimise'] : 0, r.h ? ['max', 'Maximise'] : 0, '-', ['end', 'End task', r.lock], one ? ['tree', 'End process tree', r.lock] : 0, /^explorer\.exe$/i.test(r.file) ? ['explorer', 'Restart'] : 0, r.leaf === 'svc' ? 0 : ['eco', mark(r.eco, 'Efficiency mode'), r.lock], one ? ['pri', 'Set priority  ›', r.lock] : 0, '-', ['res', 'Resource values  ›'], ['run', 'Run new task'], '-',
      !r.sub && !one ? ['detail', 'Go to details'] : 0, ['folder', 'Open file location', !r.exe], ['search', 'Search online'], ['props', 'Properties', !r.exe], '-', ['copyname', 'Copy name'], ['copypath', 'Copy path', !r.exe]], (m) => {
      if (m === 'pri') return menu(x, y, PRI.map(([k, n]) => [k, mark(pri === k, n)]), (lv) => { shutMenu(); setPri(r, lv); });
      if (m === 'res') return menu(x, y, [['Memory'], ['v', mark(!S.memPct, 'Values')], ['p', mark(S.memPct, 'Percents')]], (v) => { shutMenu(); S.memPct = v === 'p'; save('twb-pr-mempct', S.memPct); paint(); });
      shutMenu(); if (m === 'fold') return fold(r.key); if (m === 'detail') { S.open.add(r.key); return pick('p:' + r.pid); } act(m, r);
    });
  }
  function viewMenu(b) {
    const r = b.getBoundingClientRect(), again = () => viewMenu(pane.querySelector('[data-a="view"]'));
    menu(r.right - 240, r.bottom + 4, [['type', mark(S.type, 'Group by type')], ['all', 'Expand all'], ['none', 'Collapse all'], '-', ['How often it looks'], ...[[500, 'High'], [1000, 'Normal'], [4000, 'Low'], [0, 'Paused']].map(([v, n]) => ['s' + v, mark(v ? !S.paused && S.speed === v : S.paused, n)]), '-', ['Columns'], ...KEYS.slice(1).map((k) => ['c' + k, mark(has(k), COLS[k][0])]), ['reset', 'As they were']], (m) => {
      if (m === 'type') { S.type = !S.type; save('twb-pr-type', S.type); paint(); return again(); }
      if (m === 'all') { tree.forEach((g) => g.more && S.open.add(g.key)); S.shut.clear(); } else if (m === 'none') S.open.clear();
      else if (m[0] === 's' && m !== 'status') { const v = +m.slice(1); S.paused = !v; if (v) { S.speed = v; save('twb-pr-speed', v); pace(); tick(true); } return again(); }
      else if (m === 'reset') { cols = KEYS.filter((k) => COLS[k][3]).map((k) => ({ k, w: COLS[k][1] })); keepCols(); head(); } else if (m[0] === 'c') { toggle(m.slice(1)); return again(); }
      shutMenu(); paint();
    });
  }
  function toggle(k) { if (k === 'name') return; const i = cols.findIndex((c) => c.k === k); if (i >= 0) cols.splice(i, 1); else { const at = cols.findIndex((c) => KEYS.indexOf(c.k) > KEYS.indexOf(k)); cols.splice(at < 0 ? cols.length : at, 0, { k, w: COLS[k][1] }); } if (!has(S.sort.k)) S.sort = { k: 'name', d: 1 }; keepCols(); head(); tick(true); }
  const fold = (k) => { if (k.startsWith('h:')) { const g = k.slice(2); if (!S.shut.delete(g)) S.shut.add(g); save('twb-pr-shut', [...S.shut]); } else if (!S.open.delete(k)) S.open.add(k); paint(); };

  /* ---------- over both pages ---------- */
  function fit() { if (!wide) return; if (!pL || !pL.isConnected) return narrow(); const r = (document.querySelector('.book') || document.body).getBoundingClientRect(); wide.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`; }
  function widen() { if (wide) return narrow(); wide = document.createElement('div'); wide.className = 'st-wide tm-wide'; const at = pane.querySelector('.tm-box').scrollTop; wide.append(pane); document.body.append(wide); fit(); pane.querySelector('.tm-box').scrollTop = at; widthBtn(); }
  function narrow() { if (!wide) return; const home = pL && pL.isConnected && pL.querySelector('.mon-pane[data-m="procs"]'); if (home) home.append(pane); wide.remove(); wide = null; if (home) widthBtn(); say(''); }
  const widthBtn = () => { const b = pane.querySelector('[data-a="wide"]'); b.title = wide ? 'Back to the page' : 'Over both pages'; b.setAttribute('aria-label', b.title); b.classList.toggle('on', !!wide); };
  addEventListener('resize', fit);

  /* ---------- the page ---------- */
  const left = () => `<section class="pane grow pr-pane tm"><div class="pane-head"><h3>Processes</h3><span class="pr-meta"></span></div>
      <div class="tm-tools"><input class="pr-q" placeholder="Name, publisher or PID" aria-label="Search the processes" spellcheck="false"><button class="chip" data-a="run">Run new task</button><button class="chip" data-a="end" disabled>End task</button><button class="chip" data-a="eco" disabled>Efficiency mode</button><button class="chip" data-a="view" aria-haspopup="menu">View</button><button class="tm-wb" data-a="wide" title="Over both pages" aria-label="Over both pages"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
      <div class="tm-box" tabindex="0" role="table" aria-label="Processes"><div class="tm-in"><div class="tm-head" role="row"></div><div class="tm-rows"></div></div><i class="tm-probe" aria-hidden="true"></i><p class="tm-none"></p></div><p class="rm-msg tm-say" role="status" hidden></p></section>`;
  const right = () => '<section class="pane grow pr-pane"><div class="pane-head"><h3>Details</h3></div><div class="pane-body pr-side"></div></section>';
  // the name takes what is left over, and never less than about half its own width: then the list moves sideways
  // on a narrow page the status is its sign alone, and the name gets the room
  // by itself a column is as wide as its heading and its longest number in your theme's letters, and the room that is left is shared.
  // once you drag one, every column keeps its width in pixels: one set on the page (n), one over both pages (x)
  const MOST = { cpu: '88.8%', mem: '8,888.8 MB', disk: '888.8 MB/s', net: '888.8 Mbps', gpu: '88.8%', pid: '888888', power: 'Very high', type: 'Windows process', status: 'Suspended' }, TOP = { cpu: '100%', mem: '100%', disk: '100%', net: '888.8 Mbps', gpu: '100%' };
  const slim = () => pane.clientWidth < 760, set = () => (wide ? 'x' : 'n'), pen = document.createElement('canvas').getContext('2d'); let fontK = '', need = {};
  const fonts = () => [['.tm-probe', MOST], ['.tm-sum', TOP], ['.tm-lab', 0]].map(([q, t]) => { const e = pane.querySelector(q), s = e && getComputedStyle(e); return [s ? `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}` : '14px serif', t, s ? parseFloat(s.letterSpacing) || 0 : 0]; });
  function measure() {
    const f = fonts(), k = f.map((x) => x[0] + x[2]).join('|'); if (k === fontK) return false; fontK = k; need = {};
    for (const c of KEYS) need[c] = Math.ceil(Math.max(...f.map(([font, t, gap]) => { const s = t ? t[c] || '' : COLS[c][0] + ' ▲'; pen.font = font; return pen.measureText(s).width + s.length * gap + (t ? 0 : 5); })));
    return true;
  }
  const least = (c) => (c.k === 'name' ? (slim() ? 132 : 200) : c.k === 'status' && slim() ? 56 : Math.max((need[c.k] || 0) + (slim() ? 13 : 21), ['by', 'file', 'eng', 'type'].includes(c.k) ? COLS[c.k][1] : 0));
  const widths = () => {
    if (!pane) return; measure(); pane.classList.toggle('slim', slim()); const own = cols.some((c) => c[set()] > 0), w = (c) => c[set()] || least(c);
    pane.style.setProperty('--tm-c', own ? cols.map((c) => `${w(c)}px`).join(' ') : cols.map((c) => `minmax(${least(c)}px, ${c.k === 'name' ? 4 : 1}fr)`).join(' ')); pane.style.setProperty('--tm-w', cols.reduce((a, c) => a + w(c), 0) + 'px');
  };
  // every column as it stands now, in pixels
  const freeze = () => { for (const b of pane.querySelectorAll('.tm-head [data-col]')) { const c = cols.find((x) => x.k === b.dataset.col); if (!(c[set()] > 0)) c[set()] = Math.round(b.getBoundingClientRect().width); } };
  function head() { const h = pane.querySelector('.tm-head'); h.innerHTML = cols.map(({ k }) => `<button class="tm-col ${k === 'name' ? 'n' : COLS[k][2] ? 'v' : ''}" role="columnheader" data-col="${k}" draggable="${k !== 'name'}" title="${esc(COLS[k][4] || 'Click to sort')}"><span class="tm-sum"></span><span class="tm-lab">${COLS[k][0]}<i class="tm-arr"></i></span><i class="pr-grip" title="Drag: as wide as you like\nDouble-click: as wide as it needs"></i></button>`).join(''); headK = ''; widths(); if (tree.length) paint(); }
  function mount(L, R) {
    pL = L; pR = R; pane = L.querySelector('.tm'); els.clear(); headK = ''; fontK = ''; side.h = ''; head(); new ResizeObserver(widths).observe(pane); if (document.fonts) document.fonts.ready.then(() => { fontK = ''; widths(); }); const box = pane.querySelector('.tm-box'), h = pane.querySelector('.tm-head'); let drag = '', quiet = false;
    h.addEventListener('pointerdown', (e) => {
      const g = e.target.closest('.pr-grip'); if (!g) return; e.preventDefault(); e.stopPropagation(); const b = g.parentElement, c = cols.find((x) => x.k === b.dataset.col), x0 = e.clientX, w0 = b.getBoundingClientRect().width; g.setPointerCapture(e.pointerId); quiet = true; pane.classList.add('sizing'); let moved = false; b.draggable = false;
      const mv = (ev) => { if (!moved && Math.abs(ev.clientX - x0) < 2) return; if (!moved) { moved = true; freeze(); } c[set()] = Math.round(Math.min(900, Math.max(c.k === 'name' ? 90 : 36, w0 + ev.clientX - x0))); widths(); }, up = () => { g.removeEventListener('pointermove', mv); pane.classList.remove('sizing'); if (moved) keepCols(); b.draggable = c.k !== 'name'; setTimeout(() => (quiet = false), 0); }; g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up, { once: true }); g.addEventListener('pointercancel', up, { once: true });
    });
    h.addEventListener('dblclick', (e) => { const g = e.target.closest('.pr-grip'); if (!g) return; const c = cols.find((x) => x.k === g.parentElement.dataset.col), i = cols.indexOf(c); freeze();
      let w = least(c); for (const r of pane.querySelectorAll('.tm-rows > .tm-row:not(.tm-g):not(.tm-leaf)')) { const e2 = r.children[i]; if (!e2) continue; const t = document.createRange(); t.selectNodeContents(e2); w = Math.max(w, Math.ceil(t.getBoundingClientRect().width) + 22); }
      c[set()] = Math.min(900, w); keepCols(); widths(); });
    h.addEventListener('click', (e) => { const b = e.target.closest('[data-col]'); if (!b || quiet || e.target.closest('.pr-grip')) return; const k = b.dataset.col, num = COLS[k][2] || k === 'power'; S.sort = { k, d: S.sort.k === k ? -S.sort.d : num ? -1 : 1 }; save('twb-pr-order', S.sort); box.scrollTop = 0; paint(); });
    h.addEventListener('contextmenu', (e) => { e.preventDefault(); const x = e.clientX, y = e.clientY, show = () => menu(x, y, KEYS.slice(1).map((k) => [k, mark(has(k), COLS[k][0])]), (k) => { toggle(k); show(); }); show(); });
    h.addEventListener('dragstart', (e) => { const b = e.target.closest('[data-col]'); if (!b || quiet || b.dataset.col === 'name') return e.preventDefault(); drag = b.dataset.col; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', drag); });
    h.addEventListener('dragover', (e) => { const b = e.target.closest('[data-col]'); if (!drag || !b) return; e.preventDefault(); h.querySelectorAll('.drop').forEach((x) => x.classList.remove('drop')); if (b.dataset.col !== drag && b.dataset.col !== 'name') b.classList.add('drop'); });
    h.addEventListener('drop', (e) => { e.preventDefault(); const b = e.target.closest('[data-col]'); if (!drag || !b || b.dataset.col === drag || b.dataset.col === 'name') return; const f = cols.findIndex((x) => x.k === drag), t = cols.findIndex((x) => x.k === b.dataset.col), [m] = cols.splice(f, 1); cols.splice(t, 0, m); keepCols(); head(); });
    h.addEventListener('dragend', () => { drag = ''; h.querySelectorAll('.drop').forEach((x) => x.classList.remove('drop')); });
    const q = pane.querySelector('.pr-q'); q.value = S.q; q.addEventListener('input', () => { S.q = q.value; paint(); }); q.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return e.stopPropagation(); if (q.value) { e.stopPropagation(); q.value = S.q = ''; paint(); } });
    pane.querySelector('.tm-tools').addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b) return; const k = b.dataset.a; if (k === 'view') return viewMenu(b); if (k === 'wide') return widen(); if (k === 'run') { const a = api(); return a ? a.act('run', '', '').catch((x) => say(errT(x), true)) : say('That works in the app.'); } act(k, sel()); });
    const rows = pane.querySelector('.tm-rows');
    rows.addEventListener('click', (e) => { const r = e.target.closest('.tm-row'); if (!r) return; const k = r.dataset.k; if (k[0] === 'h' || e.target.closest('[data-tw]')) return fold(k); pick(k); });
    rows.addEventListener('dblclick', (e) => { const r = e.target.closest('.tm-row'); if (!r || e.target.closest('[data-tw]')) return; const k = r.dataset.k, s = sel(); if (k[0] === 'w') act('switch', s); else if (k[0] === 'g' && s && s.more) fold(k); });
    rows.addEventListener('contextmenu', (e) => { const r = e.target.closest('.tm-row'); if (!r) return; e.preventDefault(); if (r.dataset.k[0] === 'h') return; pick(r.dataset.k); const s = sel(); if (s) rowMenu(e.clientX, e.clientY, s); });
    box.addEventListener('keydown', (e) => {
      const i = shown.findIndex((r) => r.key === S.sel), r = shown[i], K = e.key; if (e.target.closest('.tm-head')) return;
      if (K === 'Delete' && r) { e.preventDefault(); return act('end', sel()); } if (K === 'ArrowRight' && r && r.more && !S.open.has(r.key)) { e.preventDefault(); e.stopPropagation(); return fold(r.key); } if (K === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); if (r && S.open.has(r.key)) return fold(r.key); const g = r && (r.of ? r.of.key : tree.find((t) => t.list.some((p) => 'p:' + p.pid === r.key))?.key); if (g) pick(g); return; }
      if (K === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); return; } if (K !== 'ArrowDown' && K !== 'ArrowUp') return; e.preventDefault(); e.stopPropagation(); const d = K === 'ArrowDown' ? 1 : -1; let n = i + d; if (i < 0) n = 0; while (shown[n] && shown[n].head) n += d; if (shown[n]) { pick(shown[n].key); els.get(S.sel)?.n.scrollIntoView({ block: 'nearest' }); }
    });
    const sd = R.querySelector('.pr-side'); sd.addEventListener('click', (e) => { const p = e.target.closest('[data-pick]'); if (p) { const k = p.dataset.pick; if (k[0] === 'p') { const g = tree.find((t) => t.list.some((x) => 'p:' + x.pid === k)); if (!g) return say('That one has closed.'); if (g.list.length === 1) return pick(g.key); S.open.add(g.key); } pick(k); return els.get(S.sel)?.n.scrollIntoView({ block: 'nearest' }); } const b = e.target.closest('[data-do]'); if (b) act(b.dataset.do, sel()); });
    sd.addEventListener('change', (e) => { if (e.target.classList.contains('pr-pri')) { const s = sel(), v = e.target.value; e.target.blur(); if (s) setPri(s, v); } });
    if (!mount.doc) { mount.doc = true; document.addEventListener('pointerdown', (e) => { if (menuEl && !menuEl.contains(e.target)) shutMenu(); }, true); document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (menuEl) { e.stopPropagation(); shutMenu(); } else if (wide && !(e.target.matches && e.target.matches('.pr-q'))) { e.stopPropagation(); narrow(); } }, true); }
    if (tree.length) paint(); side();
  }
  function show(on) { clearInterval(timer); shutMenu(); if (!on) return narrow(); tick(true); pace(); }
  window.MonProcs = { left, right, mount, show, test: { S, tree: () => tree, shown: () => shown, act, sel, pick, tick, cols: () => cols, toggle } };
})();
