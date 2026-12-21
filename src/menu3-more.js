/* =========================================================
   PC Monitor › Processes and › Stress test  (window.MonMore)
   Processes: like Task Manager — every program running, sorted any way,
              End task / End process tree / priority / its folder / search online.
   Stress test: load the CPU, FPU (AVX), cache, memory, a disk and the graphics card,
              check every answer, stop at a temperature or time limit.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const hz = () => window.hawkzy || null;
  const mb = (b) => { const m = (b || 0) / 1048576; return m >= 1024 ? (m / 1024).toFixed(m >= 10240 ? 1 : 2) + ' GB' : m.toFixed(1) + ' MB'; };
  const rate = (b) => { const m = (b || 0) / 1048576; return m < 0.05 ? '0 MB/s' : m.toFixed(m < 10 ? 1 : 0) + ' MB/s'; };
  const dur = (ms) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const longDur = (s) => { const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`; };

  /* ================= PROCESSES ================= */
  const PR = { list: [], threads: 0, cpu: 0, sel: null, info: null, sort: load('twb-pr-sort', { k: 'cpu', d: -1 }), filter: load('twb-pr-filter', 'all'),
    group: load('twb-pr-group', true), speed: load('twb-pr-speed', 1000), paused: false, q: '', open: new Set(), icons: {}, iconWant: new Set(), msg: '', bad: false, arm: '' };
  let pL = null, pR = null, pTimer = null, pBusy = false;

  // demo processes for the browser preview
  const pDemo = (() => {
    const base = [['chrome.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'app', 'YouTube — Google Chrome', 14, 820], ['chrome.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'bg', null, 3, 210],
      ['chrome.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'bg', null, 1, 160], ['Discord.exe', 'C:\\Users\\you\\AppData\\Local\\Discord\\app-1.0\\Discord.exe', 'app', 'Discord', 2, 410],
      ['steam.exe', 'C:\\Program Files (x86)\\Steam\\steam.exe', 'app', 'Steam', 1, 260], ['steamwebhelper.exe', 'C:\\Program Files (x86)\\Steam\\bin\\cef\\steamwebhelper.exe', 'bg', null, 1, 180],
      ['explorer.exe', 'C:\\Windows\\explorer.exe', 'app', 'File Explorer', 1, 150], ['svchost.exe', 'C:\\Windows\\System32\\svchost.exe', 'win', null, 0, 40], ['svchost.exe', 'C:\\Windows\\System32\\svchost.exe', 'win', null, 0, 22],
      ['dwm.exe', 'C:\\Windows\\System32\\dwm.exe', 'win', null, 2, 120], ['csrss.exe', 'C:\\Windows\\System32\\csrss.exe', 'win', null, 0, 6], ['the-windows-book.exe', 'C:\\Program Files\\The Windows Book\\the-windows-book.exe', 'app', 'The Windows Book', 2, 190],
      ['MsMpEng.exe', 'C:\\ProgramData\\Microsoft\\Windows Defender\\MsMpEng.exe', 'bg', null, 0, 230], ['nvcontainer.exe', 'C:\\Program Files\\NVIDIA Corporation\\NvContainer\\nvcontainer.exe', 'bg', null, 0, 35],
      ['Spotify.exe', 'C:\\Users\\you\\AppData\\Roaming\\Spotify\\Spotify.exe', 'app', 'Spotify Premium', 1, 330], ['System', '', 'win', null, 1, 0.1]];
    return () => ({ procs: base.map(([name, exe, kind, title, c, m], i) => ({ pid: 1000 + i * 52, ppid: 4, name, exe, kind, title, cpu: Math.max(0, +(c + (Math.random() - .5) * c).toFixed(1)),
      mem: (m + Math.random() * 10) * 1048576, disk: Math.random() < .3 ? Math.random() * 3e6 : 0, th: 8 + i * 3, start: Date.now() / 1000 - 3600 * (i + 1), lock: /csrss|System|dwm|windows-book/.test(name), book: /windows-book/.test(name) })),
      threads: 3120, cpu: 21 });
  })();

  const rows = () => {
    const q = PR.q.trim().toLowerCase();
    let list = PR.list.filter((p) => (PR.filter === 'all' || p.kind === PR.filter) && (!q || p.name.toLowerCase().includes(q) || String(p.pid) === q || (p.title || '').toLowerCase().includes(q)));
    let out;
    if (PR.group) {
      const g = new Map();
      for (const p of list) {
        const k = 'g:' + p.name.toLowerCase();
        let r = g.get(k);
        if (!r) { r = { key: k, name: p.name, exe: p.exe, kids: [], cpu: 0, mem: 0, disk: 0, th: 0, kind: p.kind, title: null, lock: true }; g.set(k, r); }
        r.kids.push(p); r.cpu += p.cpu; r.mem += p.mem; r.disk += p.disk; r.th += p.th;
        if (p.kind === 'app' || (p.kind === 'bg' && r.kind === 'win')) r.kind = p.kind;
        if (p.title && !r.title) r.title = p.title;
        if (!p.lock) r.lock = false;
        if (!r.exe && p.exe) r.exe = p.exe;
      }
      out = [...g.values()].map((r) => (r.kids.length === 1 ? { ...r.kids[0], key: 'p:' + r.kids[0].pid } : r));
    } else out = list.map((p) => ({ ...p, key: 'p:' + p.pid }));
    const { k, d } = PR.sort;
    out.sort((a, b) => (k === 'name' ? a.name.localeCompare(b.name) * -d : ((a[k] || 0) - (b[k] || 0)) * d) || a.name.localeCompare(b.name));
    for (const r of out) if (r.kids) r.kids.sort((a, b) => (k === 'name' ? a.pid - b.pid : ((a[k] || 0) - (b[k] || 0)) * d));
    return out;
  };
  const icon = (exe) => {
    const u = exe && PR.icons[exe];
    if (exe && u === undefined) PR.iconWant.add(exe);
    return u ? `<img class="pr-ic" src="${esc(u)}" alt="">` : '<i class="pr-ic none"></i>';
  };
  async function fetchIcons() {
    const a = hz() && hz().winset && hz().winset.icons;
    const want = [...PR.iconWant].filter((p) => PR.icons[p] === undefined).slice(0, 80);
    PR.iconWant.clear();
    if (!want.length || !a) return;
    want.forEach((p) => { PR.icons[p] = ''; });          // asked for; don't ask again while it loads
    try { const r = await a(want); Object.assign(PR.icons, r || {}); paintList(); paintSide(); } catch {}
  }
  // columns: their order and width can be changed (drag a heading to move it, drag its edge to resize)
  const COLDEF = { name: ['Name', 230], cpu: ['CPU', 66], mem: ['Memory', 90], disk: ['Disk', 80], title: ['Description', 0] };
  let cols = load('twb-pr-cols', null);
  if (!Array.isArray(cols) || cols.length !== 5 || !Object.keys(COLDEF).every((k) => cols.some((c) => c.k === k))) cols = Object.entries(COLDEF).map(([k, [, w]]) => ({ k, w }));
  // the set widths are the most a column takes; on a narrow page they shrink (name first), the description goes last
  const colTpl = () => cols.map((c) => (c.k === 'title' ? 'minmax(0, 1fr)' : c.k === 'name' ? `minmax(110px, ${Math.max(120, c.w)}px)` : `minmax(${Math.min(c.w, 62)}px, ${Math.max(52, c.w)}px)`)).join(' ');
  const applyCols = () => { const p = pL && pL.querySelector('.pr-pane'); if (p) p.style.setProperty('--pr-cols', colTpl()); };
  const heat = (v, max) => Math.max(0, Math.min(1, (v || 0) / max)).toFixed(2);
  function rowHtml(r, sub) {
    const isGrp = !!r.kids, open = isGrp && PR.open.has(r.key);
    const cell = {
      name: `<span class="pr-n">${isGrp ? `<i class="pr-tw ${open ? 'open' : ''}" data-tw="${esc(r.key)}">›</i>` : '<i class="pr-tw none"></i>'}${icon(r.exe)}<b title="${esc(r.name)}">${esc(r.name)}</b>${isGrp ? `<em>(${r.kids.length})</em>` : ''}</span>`,
      cpu: `<span class="pr-c" style="--h:${heat(r.cpu, 30)}">${r.cpu.toFixed(1)}%</span>`,
      mem: `<span class="pr-m" style="--h:${heat(r.mem, 2147483648)}">${mb(r.mem)}</span>`,
      disk: `<span class="pr-d" style="--h:${heat(r.disk, 20971520)}">${rate(r.disk)}</span>`,
      title: `<span class="pr-t" title="${esc(r.title || '')}">${r.title && !sub ? esc(r.title) : ''}</span>`,
    };
    return `<div class="pr-row ${sub ? 'sub' : ''} ${PR.sel === r.key ? 'sel' : ''} ${r.lock ? 'lock' : ''}" data-k="${esc(r.key)}" tabindex="-1">${cols.map((c) => cell[c.k]).join('')}</div>`;
  }
  function paintList() {
    const box = pL && pL.querySelector('.pr-body'); if (!box) return;
    const all = rows();
    let html = '';
    for (const r of all) { html += rowHtml(r); if (r.kids && PR.open.has(r.key)) html += r.kids.map((p) => rowHtml({ ...p, key: 'p:' + p.pid }, true)).join(''); }
    // update in place: rows that did not change are left alone (no flicker, the icons don't reload)
    const t = document.createElement('div'); t.innerHTML = html;
    const old = new Map([...box.children].map((el) => [el.dataset.k, el]));
    let prev = null;
    for (const n of [...t.children]) {
      let el = old.get(n.dataset.k);
      if (el) { old.delete(n.dataset.k); if (el.outerHTML !== n.outerHTML) { el.className = n.className; if (el.innerHTML !== n.innerHTML) patch(el, n); } }
      else el = n;
      const want = prev ? prev.nextSibling : box.firstChild;
      if (want !== el) box.insertBefore(el, want);
      prev = el;
    }
    old.forEach((el) => el.remove());
    if (!all.length) box.innerHTML = `<div class="pr-empty">${PR.list.length ? 'Nothing matches' : 'Reading the processes…'}</div>`;
    const head = pL.querySelector('.pr-head');
    head.querySelectorAll('[data-sort]').forEach((b) => { b.classList.toggle('on', b.dataset.sort === PR.sort.k); b.dataset.dir = b.dataset.sort === PR.sort.k ? (PR.sort.d > 0 ? '▲' : '▼') : ''; });
    const tot = PR.list.reduce((a, p) => ({ m: a.m + p.mem, d: a.d + p.disk }), { m: 0, d: 0 });
    head.querySelector('.pr-tc').textContent = PR.cpu.toFixed(0) + '%';
    head.querySelector('.pr-tm').textContent = mb(tot.m);
    head.querySelector('.pr-td').textContent = rate(tot.d);
    pL.querySelector('.pr-meta').textContent = PR.list.length ? `${PR.list.length} processes · ${PR.threads.toLocaleString()} threads` : '';
    fetchIcons();
  }
  function patch(el, n) {
    const a = [...el.children], b = [...n.children];
    b.forEach((y, i) => { const x = a[i]; if (!x) el.appendChild(y); else if (x.outerHTML !== y.outerHTML) { if (x.tagName === 'SPAN' && y.tagName === 'SPAN' && x.className === y.className && !x.querySelector('img')) { x.innerHTML = y.innerHTML; x.style.cssText = y.style.cssText; } else el.replaceChild(y, x); } });
    for (let i = b.length; i < a.length; i++) a[i].remove();
  }
  const selected = () => {
    if (!PR.sel) return null;
    if (PR.sel.startsWith('p:')) { const pid = +PR.sel.slice(2); return PR.list.find((p) => p.pid === pid) || null; }
    const all = rows(); return all.find((r) => r.key === PR.sel) || null;
  };
  const PRI = [['high', 'High'], ['above', 'Above normal'], ['normal', 'Normal'], ['below', 'Below normal'], ['low', 'Low']];
  function paintSide() {
    const box = pR && pR.querySelector('.pr-side'); if (!box) return;
    const s = selected();
    if (!s) {
      // nothing picked: what uses the most right now
      const top = (k) => [...PR.list].sort((a, b) => b[k] - a[k]).slice(0, 5);
      const li = (p, v) => `<li data-pick="p:${p.pid}">${icon(p.exe)}<span>${esc(p.name)}</span><b>${v}</b></li>`;
      box.innerHTML = `<div class="pr-hint">Click a program to see it here. Right-click for End task and more.</div>
        <h4 class="sw-h">Using the most CPU</h4><ul class="pr-top">${top('cpu').map((p) => li(p, p.cpu.toFixed(1) + '%')).join('')}</ul>
        <h4 class="sw-h">Using the most memory</h4><ul class="pr-top">${top('mem').map((p) => li(p, mb(p.mem))).join('')}</ul>`;
      return;
    }
    const grp = !!s.kids, i = !grp && PR.info && PR.info.pid === s.pid ? PR.info : null;
    const lockWhy = s.book ? 'This is The Windows Book itself' : 'Windows needs this one to run — ending it would crash Windows';
    const kindName = { app: 'App with a window', bg: 'Background program', win: 'Part of Windows' }[s.kind] || '';
    const arm = PR.arm === s.key;
    box.innerHTML = `
      <div class="pr-who">${icon(s.exe).replace('pr-ic', 'pr-ic big')}<div><h3>${esc(s.name)}${grp ? ` <small>${s.kids.length} processes</small>` : ''}</h3>
        <p>${esc(s.title || kindName)}</p></div></div>
      <div class="stats four pr-stats">
        <div class="stat"><label>CPU</label><b>${s.cpu.toFixed(1)}%</b></div><div class="stat"><label>Memory</label><b>${mb(s.mem)}</b></div>
        <div class="stat"><label>Disk</label><b>${rate(s.disk)}</b></div><div class="stat"><label>Threads</label><b>${s.th}</b></div></div>
      <div class="sw-btnrow pr-acts">
        <button class="gold-btn sm pr-end ${arm ? 'armed' : ''}" ${s.lock ? `disabled title="${esc(lockWhy)}"` : ''}>${arm ? 'Sure? End it' : grp ? 'End all ' + s.kids.length : 'End task'}</button>
        ${!grp ? `<button class="chip pr-tree" ${s.lock ? 'disabled' : ''} title="End it and every program it started">End process tree</button>` : ''}
        ${/^explorer\.exe$/i.test(s.name) ? '<button class="chip pr-restart" title="Restart Windows Explorer (the taskbar and desktop come back by themselves)">Restart</button>' : ''}
        <button class="chip pr-folder" ${s.exe ? '' : 'disabled'}>Open file location</button>
        <button class="chip pr-search">Search online</button>
        <button class="chip pr-props" ${s.exe ? '' : 'disabled'}>Properties</button>
      </div>
      ${s.lock ? `<p class="pr-lock">🔒 ${esc(lockWhy)}.</p>` : ''}
      <div class="rm-msg ${PR.bad ? 'bad' : ''}" ${PR.msg ? '' : 'hidden'}>${esc(PR.msg)}</div>
      ${grp ? `<h4 class="sw-h">Its processes</h4><div class="pr-kids">${s.kids.map((p) => `<div class="pr-kid" data-pick="p:${p.pid}"><span>PID ${p.pid}${p.title ? ' · ' + esc(p.title) : ''}</span><b>${p.cpu.toFixed(1)}%</b><b>${mb(p.mem)}</b></div>`).join('')}</div>`
        : `<div class="pr-info">
        <div><span>PID</span><b>${s.pid}</b></div>
        <div><span>Started by</span><b>${i && i.parent ? `<a data-pick="p:${i.parent.pid}">${esc(i.parent.name)} (${i.parent.pid})</a>` : '—'}</b></div>
        <div><span>Priority</span><b>${s.lock ? esc(PRI.find((x) => x[0] === (i && i.priority))?.[1] || '—') : `<select class="pr-pri">${(i && i.priority === 'realtime' ? [['realtime', 'Realtime']] : []).concat(PRI).map(([k, n]) => `<option value="${k}" ${i && i.priority === k ? 'selected' : ''}>${n}</option>`).join('')}${i && i.priority ? '' : '<option selected disabled>—</option>'}</select>`}</b></div>
        <div><span>Running for</span><b>${i ? longDur(i.run) : s.start ? longDur(Date.now() / 1000 - s.start) : '—'}</b></div>
        <div><span>Read / written</span><b>${i ? mb(i.readTotal) + ' / ' + mb(i.writeTotal) : '—'}</b></div>
        <div class="wide"><span>Where</span><b class="pr-path">${esc(s.exe || 'Windows doesn’t say')}</b></div>
        ${i && i.cmd && i.cmd !== s.exe ? `<div class="wide"><span>Started with</span><b class="pr-path">${esc(i.cmd)}</b></div>` : ''}
      </div>`}`;
  }
  async function pTick(force) {
    if (!pL || !pL.isConnected) { clearInterval(pTimer); closeMenu(); return; }
    if (pL.querySelector('.mon-pane[data-m="procs"]').hidden) return;
    if ((PR.paused && !force) || pBusy || document.hidden) return;
    pBusy = true;
    try {
      const a = hz() && hz().procs;
      const r = a ? await a.list() : pDemo();
      PR.list = r.procs || []; PR.threads = r.threads || 0; PR.cpu = r.cpu || 0;
      if (PR.sel && !selected()) PR.sel = null;
      paintList(); if (!document.activeElement || !document.activeElement.classList.contains('pr-pri')) paintSide();
    } catch (e) { PR.msg = e.message || String(e); PR.bad = true; paintSide(); }
    pBusy = false;
  }
  async function loadInfo() {
    const s = selected(); const a = hz() && hz().procs;
    if (!s || s.kids) return;
    if (!a) { PR.info = { pid: s.pid, cmd: `"${s.exe}"`, parent: { pid: 900, name: 'explorer.exe' }, priority: 'normal', run: 5400, readTotal: 9.2e7, writeTotal: 3.1e7 }; return paintSide(); }
    try { PR.info = await a.info(s.pid); paintSide(); } catch {}
  }
  function setTimer() { clearInterval(pTimer); pTimer = setInterval(() => pTick(), PR.speed); }
  const say = (m, bad) => { PR.msg = m || ''; PR.bad = !!bad; paintSide(); clearTimeout(say.t); if (m) say.t = setTimeout(() => { PR.msg = ''; paintSide(); }, 6000); };

  async function endIt(s, tree) {
    const a = hz() && hz().procs;
    const pids = s.kids ? s.kids.filter((p) => !p.lock).map((p) => p.pid) : [s.pid];
    if (!a) { PR.list = PR.list.filter((p) => !pids.includes(p.pid)); PR.sel = null; say(`Ended ${s.name}.`); return paintList(); }
    try {
      const r = await a.end(pids, tree);
      const extra = (r.refused || []).length ? ` ${r.refused.length} protected one${r.refused.length > 1 ? 's were' : ' was'} left running.` : '';
      say(r.failed && r.failed.length ? `Windows wouldn't end ${r.failed.length} of them (it may need admin rights).${extra}` : `Ended ${s.name}${r.ended > 1 ? ` (${r.ended} processes)` : ''}.${extra}`, !!(r.failed && r.failed.length));
      PR.sel = null; pTick(true);
    } catch (e) { say(e.message || String(e), true); }
  }
  async function doAct(what, s) {
    const a = hz() && hz().procs;
    if (what === 'props') { if (hz() && hz().files && s.exe) hz().files.props(s.exe).catch((e) => say(e.message || String(e), true)); return; }
    if (what === 'copyname') return navigator.clipboard.writeText(s.name).then(() => say('Name copied.'));
    if (what === 'copypath') return navigator.clipboard.writeText(s.exe || '').then(() => say('Path copied.'));
    if (!a) return say('That works in the app.');
    try { await a.act(what, s.exe, s.name); if (what === 'explorer') say('Windows Explorer restarted.'); } catch (e) { say(e.message || String(e), true); }
  }
  async function setPri(s, level) {
    const a = hz() && hz().procs;
    if (!a) { PR.info = { ...(PR.info || {}), priority: level }; return paintSide(); }
    try { await a.priority(s.pid, level); say(`Priority set to ${PRI.find((x) => x[0] === level)[1]}.`); loadInfo(); } catch (e) { say(e.message || String(e), true); loadInfo(); }
  }

  /* right-click menu (the same look as My files) */
  let menuEl = null;
  const closeMenu = () => { if (menuEl) { menuEl.remove(); menuEl = null; } };
  function menu(x, y, items, onPick) {
    closeMenu();
    menuEl = document.createElement('div'); menuEl.className = 'fx-menu pr-menu';
    menuEl.innerHTML = items.map((it) => it === '-' ? '<hr>' : `<button data-m="${it[0]}" ${it[2] ? 'disabled' : ''}>${it[1]}</button>`).join('');
    document.body.appendChild(menuEl);
    menuEl.style.left = Math.min(x, innerWidth - menuEl.offsetWidth - 6) + 'px'; menuEl.style.top = Math.min(y, innerHeight - menuEl.offsetHeight - 6) + 'px';
    menuEl.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b && !b.disabled) onPick(b.dataset.m, e); });
  }
  function rowMenu(e, s) {
    const x = e.clientX, y = e.clientY, single = !s.kids;
    const pri = PR.info && PR.info.pid === s.pid ? PR.info.priority : null;
    menu(x, y, [['end', s.kids ? `End task (all ${s.kids.length})` : 'End task', s.lock], single ? ['tree', 'End process tree', s.lock] : null,
      /^explorer\.exe$/i.test(s.name) ? ['explorer', 'Restart'] : null, '-',
      single ? ['pri', 'Set priority  ›', s.lock] : null, s.kids ? ['expand', PR.open.has(s.key) ? 'Fold away' : 'Show its processes'] : null, '-',
      ['folder', 'Open file location', !s.exe], ['search', 'Search online'], ['props', 'Properties', !s.exe], '-',
      ['copyname', 'Copy name'], ['copypath', 'Copy path', !s.exe]].filter(Boolean), (m) => {
      if (m === 'pri') return menu(x, y, PRI.map(([k, n]) => [k, (pri === k ? '✓ ' : '\u2003') + n]), (lv) => { closeMenu(); setPri(s, lv); });
      closeMenu();
      if (m === 'end' || m === 'tree') return endIt(s, m === 'tree');
      if (m === 'expand') { if (PR.open.has(s.key)) PR.open.delete(s.key); else PR.open.add(s.key); return paintList(); }
      doAct(m, s);
    });
  }
  function pick(key) { if (PR.sel !== key) { PR.sel = key; PR.info = null; PR.arm = ''; PR.msg = ''; } paintList(); paintSide(); loadInfo(); }

  const procsLeft = () => `
    <section class="pane grow pr-pane">
      <div class="pane-head"><h3>Processes</h3><span class="pr-meta"></span></div>
      <div class="pr-tools">
        <input class="pr-q" placeholder="Search by name or PID" spellcheck="false">
        <div class="seg pr-filter">${[['all', 'All'], ['app', 'Apps'], ['bg', 'Background'], ['win', 'Windows']].map(([k, n]) => `<button class="chip ${PR.filter === k ? 'on' : ''}" data-f="${k}">${n}</button>`).join('')}</div>
      </div>
      <div class="pr-tools">
        <label class="sw-check"><input type="checkbox" class="pr-group" ${PR.group ? 'checked' : ''}> Group by name</label>
        <div class="seg pr-speed" title="How often the list updates">${[[500, '0.5 s'], [1000, '1 s'], [2000, '2 s'], [0, '❚❚ Pause']].map(([v, n]) => `<button class="chip ${(v ? !PR.paused && PR.speed === v : PR.paused) ? 'on' : ''}" data-sp="${v}">${n}</button>`).join('')}</div>
      </div>
      <div class="pr-head"></div>
      <div class="pr-body" tabindex="0"></div>
    </section>`;
  const procsRight = () => `<section class="pane grow pr-pane"><div class="pane-head"><h3>Details</h3></div><div class="pane-body pr-side"></div></section>`;

  function headHtml() {
    const inner = { name: '<em class="pr-lab">Name</em>', cpu: '<span class="pr-tc"></span><em class="pr-lab">CPU</em>', mem: '<span class="pr-tm"></span><em class="pr-lab">Memory</em>', disk: '<span class="pr-td"></span><em class="pr-lab">Disk</em>', title: 'Description' };
    const cls = { name: 'n', cpu: 'c', mem: 'm', disk: 'd', title: 't' };
    return cols.map((c) => `<button class="pr-col ${cls[c.k]}" ${c.k === 'title' ? '' : `data-sort="${c.k}"`} data-col="${c.k}" draggable="true" title="Click to sort · drag to move · drag the edge to resize">${inner[c.k]}${c.k === 'title' ? '' : '<i class="pr-grip" title="Drag to resize"></i>'}</button>`).join('');
  }
  function paintHead() { const h = pL.querySelector('.pr-head'); h.innerHTML = headHtml(); applyCols(); }
  function procsMount(L, R) {
    pL = L; pR = R;
    paintHead();
    const head = L.querySelector('.pr-head');
    // resize: drag the edge of a heading
    head.addEventListener('pointerdown', (e) => {
      const g = e.target.closest('.pr-grip'); if (!g) return;
      e.preventDefault(); e.stopPropagation();
      const c = cols.find((x) => x.k === g.parentElement.dataset.col), x0 = e.clientX, w0 = g.parentElement.getBoundingClientRect().width;
      g.setPointerCapture(e.pointerId); head.classList.add('sizing');
      const mv = (ev) => { c.w = Math.round(Math.min(700, Math.max(c.k === 'name' ? 120 : 52, w0 + ev.clientX - x0))); applyCols(); };
      const up = () => { g.removeEventListener('pointermove', mv); head.classList.remove('sizing'); save('twb-pr-cols', cols); setTimeout(() => (head._noClick = false), 0); };
      head._noClick = true;
      g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up, { once: true });
    });
    head.addEventListener('click', (e) => { if (head._noClick || e.target.closest('.pr-grip')) { e.stopPropagation(); } }, true);
    head.addEventListener('dblclick', (e) => { if (!e.target.closest('.pr-grip')) return; const k = e.target.closest('[data-col]').dataset.col; cols.find((x) => x.k === k).w = COLDEF[k][1]; save('twb-pr-cols', cols); applyCols(); });
    // move: drag a heading onto another
    let dragK = '';
    head.addEventListener('dragstart', (e) => { const b = e.target.closest('[data-col]'); if (!b || head.classList.contains('sizing')) return e.preventDefault(); dragK = b.dataset.col; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragK); b.classList.add('dragging'); });
    head.addEventListener('dragover', (e) => { const b = e.target.closest('[data-col]'); if (!dragK || !b) return; e.preventDefault(); head.querySelectorAll('.drop').forEach((x) => x.classList.remove('drop')); if (b.dataset.col !== dragK) b.classList.add('drop'); });
    head.addEventListener('dragleave', (e) => { const b = e.target.closest('[data-col]'); if (b && !b.contains(e.relatedTarget)) b.classList.remove('drop'); });
    head.addEventListener('drop', (e) => {
      e.preventDefault(); const b = e.target.closest('[data-col]'); if (!dragK || !b || b.dataset.col === dragK) return;
      const from = cols.findIndex((x) => x.k === dragK), to = cols.findIndex((x) => x.k === b.dataset.col);
      const [m] = cols.splice(from, 1); cols.splice(to, 0, m); save('twb-pr-cols', cols);
      paintHead(); L.querySelector('.pr-body').innerHTML = ''; paintList();
    });
    head.addEventListener('dragend', () => { dragK = ''; head.querySelectorAll('.drop, .dragging').forEach((x) => x.classList.remove('drop', 'dragging')); });
    const list = L.querySelector('.pr-body');
    L.querySelector('.pr-q').addEventListener('input', (e) => { PR.q = e.target.value; paintList(); });
    L.querySelector('.pr-q').addEventListener('keydown', (e) => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) e.stopPropagation(); });
    L.querySelector('.pr-group').addEventListener('change', (e) => { PR.group = e.target.checked; save('twb-pr-group', PR.group); paintList(); });
    L.querySelector('.pr-pane').addEventListener('click', (e) => {
      const f = e.target.closest('[data-f]'); if (f) { PR.filter = f.dataset.f; save('twb-pr-filter', PR.filter); f.parentElement.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === f)); return paintList(); }
      const sp = e.target.closest('[data-sp]');
      if (sp) { const v = +sp.dataset.sp; PR.paused = !v; if (v) { PR.speed = v; save('twb-pr-speed', v); setTimer(); } sp.parentElement.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === sp)); return; }
      const so = e.target.closest('[data-sort]');
      if (so) { const k = so.dataset.sort; PR.sort = { k, d: PR.sort.k === k ? -PR.sort.d : (k === 'name' ? -1 : -1) }; if (k === 'name' && PR.sort.k === k && PR.sort.d === -1 && so.dataset.dir === '') PR.sort.d = -1; save('twb-pr-sort', PR.sort); return paintList(); }
      const tw = e.target.closest('[data-tw]'); if (tw) { const k = tw.dataset.tw; if (PR.open.has(k)) PR.open.delete(k); else PR.open.add(k); return paintList(); }
      const row = e.target.closest('.pr-row'); if (row) pick(row.dataset.k);
    });
    list.addEventListener('dblclick', (e) => { const row = e.target.closest('.pr-row'); if (row && row.dataset.k.startsWith('g:')) { const k = row.dataset.k; if (PR.open.has(k)) PR.open.delete(k); else PR.open.add(k); paintList(); } });
    list.addEventListener('contextmenu', (e) => { const row = e.target.closest('.pr-row'); if (!row) return; e.preventDefault(); pick(row.dataset.k); const s = selected(); if (s) rowMenu(e, s); });
    list.addEventListener('keydown', (e) => {
      if (e.key === 'Delete' && PR.sel) { e.preventDefault(); const s = selected(); if (s && !s.lock) { if (PR.arm === s.key) { PR.arm = ''; endIt(s, false); } else { PR.arm = s.key; paintSide(); setTimeout(() => { if (PR.arm === s.key) { PR.arm = ''; paintSide(); } }, 3500); } } }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation();
        const els = [...list.querySelectorAll('.pr-row')], i = els.findIndex((x) => x.dataset.k === PR.sel);
        const n = els[Math.max(0, Math.min(els.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) { pick(n.dataset.k); n.scrollIntoView({ block: 'nearest' }); }
      }
    });
    R.querySelector('.pr-side').addEventListener('click', (e) => {
      const pk = e.target.closest('[data-pick]'); if (pk) { const k = pk.dataset.pick; if (k.startsWith('p:') && PR.group) { const p = PR.list.find((x) => x.pid === +k.slice(2)); if (p) { const g = 'g:' + p.name.toLowerCase(); if (PR.list.filter((x) => x.name.toLowerCase() === p.name.toLowerCase()).length > 1) PR.open.add(g); } } return pick(k); }
      const s = selected(); if (!s) return;
      if (e.target.closest('.pr-end')) {
        if (PR.arm !== s.key) { PR.arm = s.key; paintSide(); return setTimeout(() => { if (PR.arm === s.key) { PR.arm = ''; paintSide(); } }, 3500); }
        PR.arm = ''; return endIt(s, false);
      }
      if (e.target.closest('.pr-tree')) return endIt(s, true);
      if (e.target.closest('.pr-restart')) return doAct('explorer', s);
      if (e.target.closest('.pr-folder')) return doAct('folder', s);
      if (e.target.closest('.pr-search')) return doAct('search', s);
      if (e.target.closest('.pr-props')) return doAct('props', s);
    });
    R.querySelector('.pr-side').addEventListener('change', (e) => { if (e.target.classList.contains('pr-pri')) { const s = selected(); if (s) setPri(s, e.target.value); } });
    if (!window.__twbPrDoc) { window.__twbPrDoc = true; document.addEventListener('mousedown', (e) => { if (menuEl && !menuEl.contains(e.target)) closeMenu(); }, true); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); }); }
    paintList(); paintSide();
  }
  function procsShow(on) { clearInterval(pTimer); closeMenu(); if (on) { pTick(true); setTimer(); } }

  /* ================= STRESS TEST ================= */
  const TESTS = [
    ['cpu', 'CPU', 'Whole-number maths on every thread you tick'],
    ['fpu', 'FPU', 'Floating-point maths with AVX — the hottest load there is'],
    ['cache', 'Cache', 'Each core’s own fast memory, read and written'],
    ['mem', 'Memory', 'A big part of your free RAM, written and checked'],
    ['disk', 'Disk', 'A 512 MB file on the temp drive, written and read back'],
    ['gpu', 'Graphics', 'A heavy 3D scene on the graphics card (while this page is open)']
  ];
  // what the PC is used for: which parts to test, how long, and what matters most in the score
  const USES = [
    ['game', '🎮', 'Gaming', ['cpu', 'cache', 'gpu', 'mem'], 20, 'Games lean on the graphics card and a few fast CPU cores. Steady clocks and a cool graphics card keep frame rates even.', { gpu: 1.4, clock: 1.2 }],
    ['stream', '📡', 'Gaming + streaming', ['cpu', 'fpu', 'gpu', 'mem'], 30, 'Playing and encoding at once: every core and the graphics card are busy for hours, so heat and power limits matter most.', { heat: 1.3, gpu: 1.2 }],
    ['create', '🎬', 'Video, photo & 3D', ['fpu', 'cache', 'mem', 'disk', 'gpu'], 30, 'Rendering and exports use AVX maths, lots of memory and fast drives for a long time.', { heat: 1.3, mem: 1.3 }],
    ['code', '⌨', 'Programming & compiling', ['cpu', 'cache', 'mem', 'disk'], 15, 'Builds use every thread in bursts and read many small files. Memory errors here mean broken builds.', { mem: 1.4 }],
    ['office', '📄', 'Office, web & school', ['cpu', 'mem'], 5, 'Light, short loads. A quick check that nothing is wrong is enough.', {}],
    ['oc', '⚡', 'Overclock / new build check', ['cpu', 'fpu', 'cache', 'mem', 'disk', 'gpu'], 60, 'Everything at once for an hour: the hardest test. Any single error means the settings are not stable.', { err: 1.5, heat: 1.2 }],
  ];
  const ST = { opt: load('twb-st-opt', { tests: ['cpu', 'fpu', 'cache', 'mem'], threads: null, minutes: 15, temp: 95, gpuTemp: 88, stopOnError: true, memPct: 50 }),
    s: null, samples: [], total: 0, hover: null, hist: load('twb-st-hist', []), seen: 0 };
  if (ST.opt.use === undefined) ST.opt.use = '';
  let sL = null, sR = null, sTimer = null;
  const nThreads = () => (ST.s && ST.s.threadsAll) || navigator.hardwareConcurrency || 8;
  const threadsOn = () => ST.opt.threads || Array.from({ length: nThreads() }, (_, i) => i);
  const saveOpt = () => save('twb-st-opt', ST.opt);

  // demo engine for the browser preview
  const sDemo = (() => {
    let run = null;
    const st = () => {
      const now = Date.now();
      if (run && run.running) {
        while (run.samples.length * 1000 < now - run.started) {
          const k = run.samples.length, heat = Math.min(1, k / 40);
          run.samples.push({ t: k * 1000, cpuTemp: 38 + heat * 48 + Math.random() * 3, gpuTemp: run.tests.includes('gpu') ? 36 + heat * 34 + Math.random() * 2 : 40, cpu: 99 + Math.random(), gpu: run.tests.includes('gpu') ? 97 + Math.random() * 3 : 3, watts: 260 + heat * 420, v12: 12.09 - heat * .11 + Math.random() * .02, v5: 5.03 - heat * .02, v33: 3.33 - heat * .01, clock: 5600 - heat * 500 + Math.random() * 60, power: 140 + heat * 110 });
        }
        if (run.minutes && now - run.started > run.minutes * 60000) { run.running = false; run.reason = 'Finished: ' + run.minutes + ' minutes'; run.ended = now; }
      }
      const r = run || { running: false, samples: [], log: [], errors: [] };
      const sm = r.samples || [], mx = (k) => sm.length ? Math.max(...sm.map((x) => x[k])) : null;
      return { running: r.running, started: r.started || 0, elapsed: r.started ? (r.running ? now : r.ended) - r.started : 0, tests: r.tests || [], threads: r.threads || [], reason: r.reason || '',
        errors: r.errors || [], throttle: 0, memMB: 16384, log: r.log || [], samples: sm, total: sm.length, threadsAll: 32, avx: true,
        peak: { cpuTemp: mx('cpuTemp'), gpuTemp: mx('gpuTemp'), clock: mx('clock'), minClock: sm.length ? Math.min(...sm.map((x) => x.clock)) : null, power: mx('power') },
        work: { cpu: sm.length * 12, fpu: sm.length * 12, cache: sm.length * 30, mem: sm.length * 3, disk: 0 } };
    };
    return {
      start: async (o) => { run = { running: true, started: Date.now(), tests: o.tests, threads: o.threads.map((t) => t + 1), minutes: o.minutes, samples: [], errors: [], log: [{ at: Date.now(), msg: 'Started (preview — no real load)' }] }; return st(); },
      stop: async () => { if (run && run.running) { run.running = false; run.ended = Date.now(); run.reason = 'Stopped by you'; run.log.push({ at: Date.now(), msg: 'Stopped by you' }); } return st(); },
      psuLast: async () => null, state: async (since) => { const x = st(); return { ...x, samples: x.samples.slice(since || 0) }; }, gpuError: async () => {}
    };
  })();
  const sApi = () => (hz() && hz().stress) || sDemo;

  const stressLeft = () => `
    <section class="pane st-pane">
      <div class="pane-head"><h3>What to test</h3><span class="st-avx"></span></div>
      <div class="pane-body">
        <label class="st-uselbl">What do you use this PC for?
          <select class="st-use"><option value="">Choose my own tests</option>${USES.map(([k, i, n]) => `<option value="${k}">${i} ${n}</option>`).join('')}</select></label>
        <p class="st-usewhy sn-hint"></p>
        <div class="st-tests">${TESTS.map(([k, n, d]) => `<button class="st-test" data-test="${k}" title="${esc(d)}"><i class="st-ico st-${k}"></i><b>${n}</b><small>${esc(d)}</small></button>`).join('')}</div>
        <div class="st-memrow"><label>Memory to use<select class="st-mempct">${[25, 50, 70, 85].map((p) => `<option value="${p}">${p}% of the free memory</option>`).join('')}</select></label></div>
      </div>
    </section>
    <div class="splitter"><svg><use href="#divider"/></svg></div>
    <section class="pane st-pane grow">
      <div class="pane-head"><h3>Threads</h3><span class="st-thmeta"></span></div>
      <div class="pane-body">
        <div class="st-threads"></div>
        <div class="sw-btnrow"><button class="chip st-all">All</button><button class="chip st-none">None</button><button class="chip st-even">Every other</button></div>
        <h4 class="sw-h">Stop by itself</h4>
        <div class="frm two st-limits">
          <label>When the CPU reaches<select class="st-temp">${[80, 85, 90, 95, 100].map((t) => `<option value="${t}">${t} °C</option>`).join('')}</select></label>
          <label>When the graphics card reaches<select class="st-gtemp">${[80, 84, 88, 92].map((t) => `<option value="${t}">${t} °C</option>`).join('')}</select></label>
          <label>After<select class="st-min">${[[5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [120, '2 hours'], [0, 'Until I stop it']].map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>
          <label class="sw-check st-errstop"><input type="checkbox" class="st-onerr"> At the first error</label>
        </div>
        <button class="gold-btn st-go">Start the stress test</button>
        <p class="st-warn">Runs your PC at full power. Save your work first: an unstable PC can freeze or restart during the test — that is what the test is for.</p>
      </div>
    </section>`;
  const stressRight = () => `
    <section class="pane st-pane">
      <div class="pane-head"><h3>Temperatures</h3><span class="st-clock"></span></div>
      <div class="pane-body">
        <div class="st-live"></div>
        <div class="st-chart" data-c="temp"><svg viewBox="0 0 400 110" preserveAspectRatio="none"></svg><div class="st-tip" hidden></div></div>
        <div class="st-legend"><span class="lg-cpu">CPU °C</span><span class="lg-gpu">Graphics °C</span><span class="st-lim">your limit</span><span class="st-span"></span></div>
        <div class="st-chart" data-c="load"><svg viewBox="0 0 400 70" preserveAspectRatio="none"></svg><div class="st-tip" hidden></div></div>
        <div class="st-legend"><span class="lg-cpu">CPU use %</span><span class="lg-gpu">Graphics use %</span></div>
        <div class="stats four st-stats"></div>
      </div>
    </section>
    <div class="splitter"><svg><use href="#divider"/></svg></div>
    <section class="pane st-pane grow">
      <div class="pane-head"><h3>Results</h3><span class="st-res-meta"></span></div>
      <div class="pane-body">
        <div class="st-gpu" hidden><canvas width="1280" height="720"></canvas><span class="st-fps"></span></div>
        <div class="st-verdict"></div>
        <details class="st-logbox"><summary>What happened, second by second</summary><ul class="st-log"></ul></details>
        <div class="st-histh"><h4 class="sw-h">Earlier tests</h4><button class="chip sm st-histclr" title="Forget every earlier result">Clear</button></div>
        <div class="st-hist"></div>
      </div>
    </section>`;

  function paintOpts() {
    if (!sL || !sL.isConnected || !sL.querySelector('.st-memrow')) return;   // the page is not showing the stress test
    const o = ST.opt, run = ST.s && ST.s.running;
    sL.querySelectorAll('.st-test').forEach((b) => { b.classList.toggle('on', o.tests.includes(b.dataset.test)); b.disabled = !!run; });
    sL.querySelector('.st-memrow').hidden = !o.tests.includes('mem');
    sL.querySelector('.st-mempct').value = o.memPct; sL.querySelector('.st-temp').value = o.temp; sL.querySelector('.st-gtemp').value = o.gpuTemp;
    sL.querySelector('.st-min').value = o.minutes; sL.querySelector('.st-onerr').checked = o.stopOnError;
    const u = USES.find((x) => x[0] === o.use); sL.querySelector('.st-use').value = o.use || ''; sL.querySelector('.st-use').disabled = !!run;
    sL.querySelector('.st-usewhy').textContent = u ? `${u[5]} Tests: ${u[3].map((k) => TESTS.find((t) => t[0] === k)[1]).join(', ')} · ${u[4]} minutes.` : 'Or pick a use above and the book chooses the tests and how long.';
    sL.querySelectorAll('.st-limits select, .st-onerr, .st-mempct').forEach((x) => { x.disabled = !!run; });
    const on = new Set(threadsOn()), n = nThreads();
    const bad = new Map(); ((ST.s && ST.s.errors) || []).forEach((e) => { if (e.thread) bad.set(e.thread - 1, (bad.get(e.thread - 1) || 0) + 1); });
    sL.querySelector('.st-threads').innerHTML = Array.from({ length: n }, (_, i) => `<button class="st-th ${on.has(i) ? 'on' : ''} ${bad.has(i) ? 'bad' : ''}" data-th="${i}" ${run ? 'disabled' : ''} title="Thread ${i + 1}${bad.has(i) ? ` — ${bad.get(i)} error(s)` : ''}">${i + 1}</button>`).join('');
    sL.querySelector('.st-thmeta').textContent = `${on.size} of ${n} ticked`;
    sL.querySelectorAll('.st-all, .st-none, .st-even').forEach((b) => { b.disabled = !!run; });
    const go = sL.querySelector('.st-go');
    go.textContent = run ? '■ Stop the test' : 'Start the stress test'; go.classList.toggle('stop', !!run);
    sL.querySelector('.st-avx').textContent = ST.s ? (ST.s.avx ? 'AVX2 + FMA' : 'no AVX2') : '';
  }
  function chart(kind) {
    const el = sR && sR.querySelector(`.st-chart[data-c="${kind}"] svg`); if (!el) return;
    const sm = ST.samples, W = 400, H = kind === 'temp' ? 110 : 70;
    const span = Math.max(60000, sm.length ? sm[sm.length - 1].t : 0), t0 = Math.max(0, span - 600000), win = Math.min(600000, span);  // the last 10 minutes
    const lo = kind === 'temp' ? 20 : 0, hi = kind === 'temp' ? 110 : 100;
    const y = (v) => (H - 4 - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (H - 8)).toFixed(1);
    const x = (t) => (((t - t0) / win) * W).toFixed(1);
    const line = (k) => sm.filter((s) => s.t >= t0 && s[k] != null).map((s) => `${x(s.t)},${y(s[k])}`).join(' ');
    const grid = (kind === 'temp' ? [40, 60, 80, 100] : [25, 50, 75]).map((v) => `<line class="st-grid" x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="st-ax" x="3" y="${+y(v) - 2}">${v}${kind === 'temp' ? '°' : '%'}</text>`).join('');
    const lim = kind === 'temp' ? `<line class="st-limline" x1="0" x2="${W}" y1="${y(ST.opt.temp)}" y2="${y(ST.opt.temp)}"/>` : '';
    const [a, b] = kind === 'temp' ? ['cpuTemp', 'gpuTemp'] : ['cpu', 'gpu'];
    const hv = ST.hover != null ? `<line class="st-cross" x1="${(ST.hover * W).toFixed(1)}" x2="${(ST.hover * W).toFixed(1)}" y1="0" y2="${H}"/>` : '';
    el.innerHTML = `${grid}${lim}<polyline class="h-gpu" points="${line(b)}"/><polyline class="h-cpu" points="${line(a)}"/>${hv}`;
    sR.querySelector('.st-span').textContent = sm.length ? `last ${Math.round(win / 60000) || 1} min` : '';
  }
  function tip(kind, fx) {
    const box = sR.querySelector(`.st-chart[data-c="${kind}"] .st-tip`);
    const sm = ST.samples; if (!sm.length || fx == null) { box.hidden = true; return; }
    const span = Math.max(60000, sm[sm.length - 1].t), t0 = Math.max(0, span - 600000), win = Math.min(600000, span), t = t0 + fx * win;
    let best = sm[0]; for (const s of sm) if (Math.abs(s.t - t) < Math.abs(best.t - t)) best = s;
    const f = (v, u) => (v == null ? '—' : Math.round(v) + u);
    box.innerHTML = kind === 'temp' ? `<b>${dur(best.t)}</b> CPU ${f(best.cpuTemp, ' °C')} · Graphics ${f(best.gpuTemp, ' °C')}` : `<b>${dur(best.t)}</b> CPU ${f(best.cpu, '%')} · Graphics ${f(best.gpu, '%')}${best.clock ? ' · ' + (best.clock / 1000).toFixed(2) + ' GHz' : ''}`;
    box.hidden = false; box.style.left = Math.min(70, Math.max(0, fx * 100 - 15)) + '%';
  }
  /* the score: out of 100, from stability, heat, held clocks, throttling and how long it ran — weighted by the use */
  function score(s) {
    const p = s.peak || {}, errs = s.errors || [], tests = s.tests || [], u = USES.find((x) => x[0] === ST.opt.use), w = (u && u[6]) || {};
    const mins = (s.elapsed || 0) / 60000, want = (u && u[4]) || ST.opt.minutes || 15;
    const heatPts = (t, r) => (t == null ? 0.7 : t <= r[0] ? 1 : t <= r[1] ? .8 : t <= r[2] ? .45 : .1);
    const parts = [];
    const add = (k, label, got, max, note) => parts.push({ k, label, got: Math.round(got * max), max: Math.round(max), note, ok: got >= .75 });
    const eW = 34 * (w.err || 1);
    add('err', 'Stable — no wrong answers', errs.length ? 0 : 1, eW, errs.length ? `${errs.length} error(s): ${[...new Set(errs.map((e) => e.thread ? 'thread ' + e.thread : e.test))].slice(0, 6).join(', ')}` : 'Every result came out right');
    add('heat', 'CPU temperature', heatPts(p.cpuTemp, [75, 85, 95]), 20 * (w.heat || 1), p.cpuTemp == null ? 'No temperature reading — turn on sensors in PC Monitor' : `Peaked at ${Math.round(p.cpuTemp)} °C (${p.cpuTemp <= 75 ? 'cool' : p.cpuTemp <= 85 ? 'normal under full load' : p.cpuTemp <= 95 ? 'hot — better cooling helps' : 'too hot'})`);
    if (tests.includes('gpu')) add('gpu', 'Graphics card temperature', heatPts(p.gpuTemp, [70, 80, 87]), 14 * (w.gpu || 1), p.gpuTemp == null ? 'No reading' : `Peaked at ${Math.round(p.gpuTemp)} °C (${p.gpuTemp <= 70 ? 'cool' : p.gpuTemp <= 80 ? 'normal' : p.gpuTemp <= 87 ? 'warm' : 'too hot'})`);
    const held = p.clock && p.minClock ? p.minClock / p.clock : null;
    add('clock', 'Speed held under load', held == null ? .7 : Math.max(0, Math.min(1, (held - .7) / .25)), 16 * (w.clock || 1), held == null ? 'No clock reading' : `Lowest ${(p.minClock / 1000).toFixed(2)} GHz of the top ${(p.clock / 1000).toFixed(2)} GHz (${Math.round(held * 100)}%)`);
    add('thr', 'No throttling', s.throttle ? Math.max(0, 1 - s.throttle / 6) : 1, 8, s.throttle ? `Slowed itself down ${s.throttle}× (heat or power limit)` : 'Never slowed itself down');
    if (tests.includes('mem')) add('mem', 'Memory', errs.some((e) => e.test === 'mem') ? 0 : 1, 6 * (w.mem || 1), errs.some((e) => e.test === 'mem') ? 'Memory gave wrong data' : 'All memory checks matched');
    add('time', 'Long enough to trust', Math.min(1, mins / want), 8, `${dur(s.elapsed || 0)} of the ${want} minutes ${u ? 'your use needs' : 'you set'}`);
    const max = parts.reduce((a, x) => a + x.max, 0), got = parts.reduce((a, x) => a + x.got, 0);
    let sc = errs.length ? Math.min(39, Math.round(got / max * 100)) : Math.round(got / max * 100);
    if (!errs.length && mins < want * .5) sc = Math.min(sc, 60 + Math.round(mins / want * 28));   // too short to call it stable
    const grade = sc >= 90 ? ['Excellent', 'ex'] : sc >= 75 ? ['Good', 'good'] : sc >= 60 ? ['OK', 'ok'] : sc >= 40 ? ['Weak', 'weak'] : ['Not stable', 'bad'];
    const tips = [];
    if (errs.length) tips.push('Wrong answers mean a part cannot keep up at these settings: undo overclocks and XMP/EXPO, update the BIOS, and test again. The same thread failing again and again points to that core.');
    if (p.cpuTemp > 90) tips.push('The CPU runs very hot: check the cooler sits well and its fans spin up, renew the thermal paste, or lower the power limit in the BIOS.');
    if (p.gpuTemp > 85) tips.push('The graphics card runs hot: clean the dust out, give the case more airflow, or set a gentler fan curve / power limit.');
    if (held != null && held < .85) tips.push('The CPU lost a lot of speed under load — it hits a heat or power limit. Better cooling lets it keep its full speed.');
    if (mins < want * .9) tips.push(`It ran ${dur(s.elapsed || 0)}. Let it run the full ${want} minutes to be sure.`);
    if (!tips.length) tips.push(u ? `This PC is ready for ${u[2].toLowerCase()}.` : 'Nothing to fix — this PC handled the load well.');
    const work = s.work || {};
    const did = tests.map((k) => { const t = TESTS.find((x) => x[0] === k); return t ? `${t[1]}${work[k] ? ' — ' + Math.round(work[k]).toLocaleString() + ' rounds' : ''}` : k; });
    return { sc, grade, parts, tips, did, use: u ? u[2] : 'Own tests', at: s.started, dur: s.elapsed || 0, reason: s.reason || '', peak: p, errors: errs.length };
  }
  function resultHtml(r, open) {
    return `<details class="st-res g-${r.grade[1]}" ${open ? 'open' : ''}>
      <summary><span class="st-score"><b>${r.sc}</b><small>/100</small></span><span class="st-rt"><b>${r.grade[0]}${r.errors ? '' : ' ✓'}</b><small>${esc(r.use)} · ${dur(r.dur)} · ${new Date(r.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></span></summary>
      <div class="st-parts">${r.parts.map((x) => `<div class="st-part ${x.ok ? 'ok' : 'no'}"><span>${x.ok ? '✓' : '!'}</span><div><b>${esc(x.label)}</b><small>${esc(x.note)}</small></div><em>${x.got}/${x.max}</em><i style="--w:${x.max ? x.got / x.max * 100 : 0}%"></i></div>`).join('')}</div>
      <div class="st-tips">${r.tips.map((t) => `<p>💡 ${esc(t)}</p>`).join('')}</div>
      <p class="st-did">Tested: ${esc(r.did.join(' · '))}${r.reason ? ' · ' + esc(r.reason) : ''}</p>
    </details>`;
  }
  function keepResult(s, r) {
    if (!s.started || (s.elapsed || 0) < 20000 || ST.hist.some((h) => h.at === r.at)) return;
    ST.hist.unshift(r); ST.hist = ST.hist.slice(0, 30); save('twb-st-hist', ST.hist);
  }
  function paintHist() {
    const h = sR.querySelector('.st-hist'), cur = ST.s && !ST.s.running ? ST.s.started : null;
    const list = ST.hist.filter((x) => x.at !== cur);
    sR.querySelector('.st-histh').hidden = !list.length;
    const html = list.map((r) => resultHtml(r, false)).join('');
    if (h.dataset.n !== String(list.length)) { h.innerHTML = html; h.dataset.n = list.length; }
  }
  function paintRun() {
    if (!sR || !sR.isConnected) return;
    const s = ST.s || {}, last = ST.samples[ST.samples.length - 1] || {}, p = s.peak || {};
    chart('temp'); chart('load');
    const f = (v, u, d = 0) => (v == null ? '—' : (+v).toFixed(d) + u);
    sR.querySelector('.st-clock').textContent = s.started ? (s.running ? '● ' : '') + dur(s.elapsed || 0) + (s.running && ST.opt.minutes ? ' of ' + ST.opt.minutes + ' min' : '') : '';
    sR.querySelector('.st-stats').innerHTML = `
      <div class="stat ${last.cpuTemp >= ST.opt.temp - 5 ? 'hot' : ''}"><label>CPU temp</label><b>${f(last.cpuTemp, ' °C')}</b><small>highest ${f(p.cpuTemp, ' °C')}</small></div>
      <div class="stat"><label>Clock</label><b>${last.clock ? (last.clock / 1000).toFixed(2) + ' GHz' : '—'}</b><small>${p.minClock ? 'lowest ' + (p.minClock / 1000).toFixed(2) + ' GHz' : 'under load'}</small></div>
      <div class="stat"><label>Power</label><b>${f(last.power, ' W')}</b><small>highest ${f(p.power, ' W')}</small></div>
      <div class="stat ${(s.errors || []).length ? 'hot' : ''}"><label>Errors</label><b>${(s.errors || []).length}</b><small>${s.throttle ? 'throttled ' + s.throttle + '×' : 'no throttling'}</small></div>`;
    // live numbers, big
    const hc = (t, k) => (t == null ? '' : t < (k === 'g' ? 80 : 80) ? 'ok' : t < (k === 'g' ? 87 : 90) ? 'warm' : 'hot');
    sR.querySelector('.st-live').innerHTML = `
      <div class="st-lv ${hc(last.cpuTemp)}"><label>CPU</label><b>${f(last.cpuTemp, '°')}</b><small>${f(last.cpu, '% busy')}</small></div>
      <div class="st-lv ${hc(last.gpuTemp, 'g')}"><label>Graphics</label><b>${f(last.gpuTemp, '°')}</b><small>${f(last.gpu, '% busy')}</small></div>
      <div class="st-lv"><label>Clock</label><b>${last.clock ? (last.clock / 1000).toFixed(2) : '—'}</b><small>GHz</small></div>
      <div class="st-lv"><label>Power</label><b>${f(last.power, '')}</b><small>watts</small></div>`;
    const v = sR.querySelector('.st-verdict');
    const errs = s.errors || [];
    if (!s.started || s.running) v.dataset.at = '';
    if (!s.started) v.innerHTML = `<div class="st-v idle"><b>Ready</b><small>Pick what you use the PC for (or your own tests) and press Start. The numbers here update every second and it stops by itself at your limits.</small></div>`;
    else if (s.running) v.innerHTML = `<div class="st-v run"><b>Testing…</b><small>${errs.length ? `${errs.length} error(s) so far` : 'No errors so far'}${s.memMB ? ` · memory test uses ${(s.memMB / 1024).toFixed(1)} GB` : ''}</small></div>`;
    else {
      const r = score(s);
      if (s.started && ST.seen !== s.started) { ST.seen = s.started; keepResult(s, r); }
      if (v.dataset.at !== String(s.started)) { v.innerHTML = resultHtml(r, true); v.dataset.at = s.started; }
    }
    paintHist();
    sR.querySelector('.st-res-meta').textContent = s.reason || '';
    const lg = sR.querySelector('.st-log');
    lg.innerHTML = (s.log || []).slice().reverse().map((l) => `<li class="${/error|stopped: the|throttl/i.test(l.msg) ? 'warn' : ''}"><span>${new Date(l.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>${esc(l.msg)}</li>`).join('');
  }
  async function sTick() {
    if (!sR || !sR.isConnected) { gpuStop(); return stopTimer(); }   // you turned to another page: the CPU test goes on, the graphics part stops
    try {
      let st = await sApi().state(ST.total);
      if (!ST.s || st.started !== ST.s.started) { st = await sApi().state(0); ST.samples = (st.samples || []).slice(); }   // a new run (or just opened): all of it
      else ST.samples.push(...(st.samples || []));                                                                     // else only the new ones
      ST.total = st.total; ST.s = st;
      if (ST.samples.length > 7200) ST.samples.splice(0, ST.samples.length - 7200);
      const wasGpu = gpu.on;
      if (st.running && st.tests.includes('gpu')) gpuStart(); else if (wasGpu) gpuStop();
      paintOpts(); paintRun();
    } catch (e) { console.error(e); }
  }
  const stopTimer = () => { clearInterval(sTimer); sTimer = null; };

  /* the graphics load: a heavy WebGL scene drawn as fast as the card can, with a check picture now and then */
  const gpu = { on: false, gl: null, prog: null, raf: 0, iters: 120, frames: 0, fpsAt: 0, fps: 0, ref: null, lastCheck: 0 };
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;uniform vec2 r;uniform float t;uniform int n;uniform vec3 ca;uniform vec3 cb;
    void main(){vec2 uv=(gl_FragCoord.xy*2.-r)/r.y;vec3 col=vec3(0.);float a=0.;vec2 z=uv*1.6;
    for(int i=0;i<4000;i++){if(i>=n)break;float fi=float(i);z=vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y)*.5+vec2(sin(t*.31+fi*.013),cos(t*.27-fi*.011))*.75;
    float d=length(z);a+=exp(-d*3.);z=z/max(dot(z,z),.35)+vec2(.11*sin(fi*.07+t),.09*cos(fi*.05-t));}
    a=a/float(n)*9.;col=mix(cb,ca,clamp(a,0.,1.))*(.35+.65*smoothstep(0.,1.,a));gl_FragColor=vec4(col,1.);}`;
  const cssRgb = (v) => { const m = getComputedStyle(document.documentElement).getPropertyValue(v).trim().match(/\d+(\.\d+)?/g) || [212, 175, 55]; return m.slice(0, 3).map((x) => +x / 255); };
  function gpuStart(where) {      // where: the HW Checker's power supply test has its own picture
    const host = where || sR; if (gpu.on || !host) return; gpu.host = host;
    const box = host.querySelector('.st-gpu'), cv = box && box.querySelector('canvas'); if (!cv) return;
    box.hidden = false;
    const gl = cv.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, powerPreference: 'high-performance' });
    if (!gl) { sApi().gpuError('WebGL is not available'); return; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pg = gl.createProgram(); gl.attachShader(pg, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pg, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pg); gl.useProgram(pg);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pg, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (gpu.on) sApi().gpuError('the graphics card dropped the picture (driver reset)'); gpuStop(); }, { once: true });
    Object.assign(gpu, { on: true, gl, prog: pg, frames: 0, fpsAt: performance.now(), ref: null, lastCheck: performance.now(), t0: performance.now(), iters: 120 });
    const U = (nm) => gl.getUniformLocation(pg, nm);
    const draw = (t, w, h, n) => { gl.viewport(0, 0, w, h); gl.uniform2f(U('r'), w, h); gl.uniform1f(U('t'), t); gl.uniform1i(U('n'), n); gl.uniform3fv(U('ca'), cssRgb('--gold-rgb')); gl.uniform3fv(U('cb'), cssRgb('--purple-rgb')); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const check = () => {   // the same picture must come out the same every time
      draw(1.234, 64, 64, 200); const px = new Uint8Array(64 * 64 * 4); gl.readPixels(0, 0, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let h = 0; for (let i = 0; i < px.length; i++) h = (h * 31 + px[i]) >>> 0;
      if (gpu.ref == null) gpu.ref = h; else if (h !== gpu.ref) sApi().gpuError('a check picture came out different (artefacts)');
    };
    check();
    const loop = (now) => {
      if (!gpu.on) return;
      if (gpu.rest) { gpu.fpsAt = now; gpu.frames = 0; gpu.raf = requestAnimationFrame(loop); return; }
      draw((now - gpu.t0) / 1000, cv.width, cv.height, gpu.iters);
      gpu.frames++;
      if (now - gpu.fpsAt >= 1000) {
        gpu.fps = gpu.frames * 1000 / (now - gpu.fpsAt); gpu.frames = 0; gpu.fpsAt = now;
        // as heavy as keeps about 30 pictures a second: the card works flat out, the book stays smooth
        if (gpu.fps > 40) gpu.iters = Math.min(4000, Math.round(gpu.iters * 1.25)); else if (gpu.fps < 25) gpu.iters = Math.max(40, Math.round(gpu.iters * .8));
        const f = gpu.host.querySelector('.st-fps'); if (f) f.textContent = `${Math.round(gpu.fps)} fps · ${gpu.iters} steps`;
      }
      if (now - gpu.lastCheck > 10000) { gpu.lastCheck = now; check(); }
      gpu.raf = requestAnimationFrame(loop);
    };
    gpu.raf = requestAnimationFrame(loop);
  }
  function gpuStop() {
    gpu.on = false; gpu.rest = false; cancelAnimationFrame(gpu.raf);
    const box = gpu.host && gpu.host.querySelector('.st-gpu'); if (box) box.hidden = true;
    try { gpu.gl && gpu.gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
    gpu.gl = null;
  }

  function stressMount(L, R) {
    gpuStop();                     // a drawing left over from the last visit (its canvas is gone)
    sL = L; sR = R;
    window.HawkzySplit && L.querySelector('.st-split') && window.HawkzySplit(L.querySelector('.st-split'));
    L.addEventListener('click', async (e) => {
      if (!L.querySelector('.mon-pane[data-m="stress"]') || L.querySelector('.mon-pane[data-m="stress"]').hidden) return;
      const run = ST.s && ST.s.running;
      const t = e.target.closest('.st-test');
      if (t && !run) { const k = t.dataset.test, o = ST.opt; o.use = ''; o.tests = o.tests.includes(k) ? o.tests.filter((x) => x !== k) : [...o.tests, k]; saveOpt(); return paintOpts(); }
      const th = e.target.closest('.st-th');
      if (th && !run) { const i = +th.dataset.th, on = new Set(threadsOn()); if (on.has(i)) on.delete(i); else on.add(i); ST.opt.threads = [...on].sort((a, b) => a - b); saveOpt(); return paintOpts(); }
      if (e.target.closest('.st-all') && !run) { ST.opt.threads = null; saveOpt(); return paintOpts(); }
      if (e.target.closest('.st-none') && !run) { ST.opt.threads = []; saveOpt(); return paintOpts(); }
      if (e.target.closest('.st-even') && !run) { ST.opt.threads = Array.from({ length: nThreads() }, (_, i) => i).filter((i) => i % 2 === 0); saveOpt(); return paintOpts(); }
      const go = e.target.closest('.st-go');
      if (go) {
        go.disabled = true;
        try {
          if (run) { ST.s = await sApi().stop(); gpuStop(); }
          else { ST.samples = []; ST.total = 0; ST.s = await sApi().start({ ...ST.opt, threads: threadsOn() }); }
        } catch (er) { ST.s = { ...(ST.s || {}), log: [{ at: Date.now(), msg: er.message || String(er) }, ...((ST.s && ST.s.log) || [])] }; }
        go.disabled = false; sTick();
      }
    });
    L.addEventListener('change', (e) => {
      const c = e.target.classList, o = ST.opt;
      if (c.contains('st-temp')) o.temp = +e.target.value; else if (c.contains('st-gtemp')) o.gpuTemp = +e.target.value; else if (c.contains('st-min')) o.minutes = +e.target.value;
      else if (c.contains('st-onerr')) o.stopOnError = e.target.checked; else if (c.contains('st-mempct')) o.memPct = +e.target.value;
      else if (c.contains('st-use')) { o.use = e.target.value; const u = USES.find((x) => x[0] === o.use); if (u) { o.tests = u[3].slice(); o.minutes = u[4]; } paintOpts(); }
      else return;
      saveOpt(); paintRun();
    });
    R.addEventListener('click', (e) => { if (e.target.closest('.st-histclr')) { ST.hist = []; save('twb-st-hist', []); const h = R.querySelector('.st-hist'); h.innerHTML = ''; h.dataset.n = '0'; paintHist(); } });
    R.querySelectorAll('.st-chart').forEach((ch) => {
      ch.addEventListener('mousemove', (e) => { const r = ch.getBoundingClientRect(); ST.hover = (e.clientX - r.left) / r.width; chart('temp'); chart('load'); tip(ch.dataset.c, ST.hover); });
      ch.addEventListener('mouseleave', () => { ST.hover = null; chart('temp'); chart('load'); tip(ch.dataset.c, null); });
    });
    paintOpts(); paintRun();
  }
  function stressShow(on) { stopTimer(); if (on) { sTick(); sTimer = setInterval(sTick, 1000); } else if (gpu.host === sR) gpuStop(); }

  window.MonMore = {
    load: { api: sApi, threads: () => nThreads(), start: gpuStart, stop: gpuStop, rest: (on) => { gpu.rest = on; } },
    procs: { left: procsLeft, right: procsRight, mount: procsMount, show: procsShow },
    stress: { left: stressLeft, right: stressRight, mount: stressMount, show: stressShow }
  };
})();
