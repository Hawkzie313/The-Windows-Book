/* =========================================================
   Software › Screenshots — the book's own snipping tool
   An area, the screen under the mouse, or all screens; a delay; saved as PNG
   and copied to the clipboard. The history is the folder itself. Its keybind
   is set on the Keybinds page ("Set keybind" goes there, ready to fill in).
   ========================================================= */
(function () {
  const T = () => window.TwbSoft;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ACTION = 'snip:area';

  /* ---------- outside the app: a pretend history so the page can be tried ---------- */
  const DEMO = (() => {
    const art = (seed) => {
      const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 640, 360); gr.addColorStop(0, ['#1d0f2c', '#3b1a5c', '#100818'][seed % 3]); gr.addColorStop(1, ['#6b34a3', '#d4a640', '#3b1a5c'][seed % 3]);
      g.fillStyle = gr; g.fillRect(0, 0, 640, 360);
      g.fillStyle = 'rgba(245,220,133,.85)'; g.font = '28px Georgia'; g.fillText(['Desktop', 'A game', 'A web page', 'Settings'][seed % 4], 30, 60);
      for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(255,255,255,${0.05 + i * 0.03})`; g.fillRect(30 + i * 95, 110 + (i % 2) * 40, 80, 180 - (i % 3) * 30); }
      return c.toDataURL('image/png');
    };
    const now = Date.now();
    const st = { folder: 'C:\\Users\\you\\Pictures\\Screenshots\\The Windows Book', copy: true, delay: 0, mode: 'area', items: [0, 1, 2, 3].map((i) => ({ name: `Screenshot 2026-12-1${3 - (i >> 1)} 1${i}-0${i}-2${i}.png`, size: 180000 + i * 41000, t: now - i * 5.4e6, url: art(i) })) };
    return {
      state: async () => st, set: async (k, v) => { st[k] = v; return st; },
      take: async () => { await new Promise((r) => setTimeout(r, 400)); const it = { name: `Screenshot ${new Date().toISOString().slice(0, 19).replace('T', ' ').replace(/:/g, '-')}.png`, size: 210000, t: Date.now(), url: art(st.items.length), w: 1920, h: 1080, copied: st.copy }; st.items.unshift(it); return it; },
      pickFolder: async () => st, openFolder: async () => {}, copy: async () => true, saveAs: async () => true, reveal: async () => {},
      del: async (n) => { st.items = st.items.filter((x) => x.name !== n); return st; },
      data: async (n) => { const it = st.items.find((x) => x.name === n); return { name: n, b64: it.url.split(',')[1] }; }, onNew: null,
    };
  })();
  const api = () => T().snip() || DEMO;
  const src = (it, thumb) => it.url || `http://twbimg.localhost/${thumb ? 'snipt' : 'snip'}/${encodeURIComponent(it.name)}?t=${it.t || ''}`;
  const S = { st: null, view: '', busy: false, keys: [], delArm: '', wins: [], win: '', winTitle: (() => { try { return localStorage.getItem('twb-snip-win') || ''; } catch { return ''; } })() };

  function left() {
    return `<section class="pane only-snip sw-side sn-side">
      <button class="gold-btn sn-take"><span>⛶</span> Take a screenshot</button>
      <h4 class="sw-h">What to take</h4>
      <div class="sn-modes">${[['area', '⬚', 'An area', 'Drag a box around what you want'], ['screen', '▭', 'This screen', 'The screen the mouse is on'], ['all', '▭▭', 'All screens', 'Every screen as one picture'], ['window', '▣', 'A window', 'Only one window or game — no title bar, nothing around it']].map(([k, i, n, d]) => `<button class="sn-mode" data-m="${k}" title="${d}"><b>${i}</b><span>${n}</span></button>`).join('')}</div>
      <div class="sn-card sn-wincard" hidden>
        <div class="sn-card-h"><b>▣ Which window</b><button class="chip sn-wrefresh" title="Look again">⟳</button></div>
        <select class="sn-win"></select>
        <span class="sn-hint">Only the inside of the window is taken — perfect for a game. It is brought to the front first.</span>
      </div>
      <div class="sn-card">
        <div class="sn-card-h"><b>⏱ Timing</b></div>
        <div class="sn-delays">${[0, 3, 5, 10].map((s) => `<button class="sn-dl" data-d="${s}">${s ? s + ' s' : 'Now'}</button>`).join('')}</div>
        <label class="sw-check"><input type="checkbox" class="sn-copy"> Copy it to the clipboard too</label>
        <span class="sn-hint">The book hides itself while it takes it.</span>
      </div>
      <div class="sn-card">
        <div class="sn-card-h"><b>⌨ Keybind</b></div>
        <div class="sn-key"><span class="sn-keys">…</span><button class="chip sn-setkey" title="Opens the Keybinds page with a new keybind for screenshots, ready to fill in">Set keybind</button></div>
        <span class="sn-hint">The keybind takes an area screenshot wherever you are — in a game, on the desktop, with the book in the tray.</span>
      </div>
      <div class="sn-card">
        <div class="sn-card-h"><b>📁 Saved in</b></div>
        <div class="sn-folder" title=""></div>
        <div class="sw-btnrow"><button class="chip sn-chfolder">Change folder…</button><button class="chip sn-openfolder">Open folder</button></div>
      </div>
    </section>`;
  }
  // the windows to pick from (the game you are playing, a browser, an app)
  async function loadWins() {
    const a = api();
    S.wins = a.windows ? await a.windows().catch(() => []) : [{ id: '1', title: 'Your game', exe: 'game.exe' }, { id: '2', title: 'A browser window', exe: 'msedge.exe' }];
    if (!S.wins.some((w) => w.id === S.win)) { const pick = S.wins.find((w) => w.title === S.winTitle) || S.wins[0]; S.win = pick ? pick.id : ''; }
    paintSide();
  }
  function right() {
    return `<section class="pane grow only-snip sw-work sn-box">
      <div class="sw-bar"><h3 class="sw-title">History</h3><span class="sn-count"></span></div>
      <div class="sn-grid"></div>
      <div class="sn-view" hidden></div>
    </section>`;
  }
  let side = null, box = null;
  const fmtSize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  const when = (t) => { const d = new Date(t), td = new Date(); const same = d.toDateString() === td.toDateString(); return (same ? 'Today ' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ') + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); };
  function paintSide() {
    if (!side || !S.st) return;
    side.querySelectorAll('.sn-mode').forEach((b) => b.classList.toggle('on', b.dataset.m === S.st.mode));
    side.querySelectorAll('.sn-dl').forEach((b) => b.classList.toggle('on', +b.dataset.d === +(S.st.delay || 0)));
    side.querySelector('.sn-copy').checked = S.st.copy !== false;
    const wc = side.querySelector('.sn-wincard'); wc.hidden = S.st.mode !== 'window';
    if (!wc.hidden) {
      const sel = side.querySelector('.sn-win');
      sel.innerHTML = S.wins.length ? S.wins.map((w) => `<option value="${esc(w.id)}" ${w.id === S.win ? 'selected' : ''}>${esc(w.title.length > 60 ? w.title.slice(0, 58) + '…' : w.title)}${w.exe ? ' — ' + esc(w.exe.replace(/\.exe$/i, '')) : ''}${w.min ? ' (minimised)' : ''}</option>`).join('') : '<option value="">No windows open</option>';
    }
    const f = side.querySelector('.sn-folder'); f.textContent = S.st.folder; f.title = S.st.folder;
    side.querySelector('.sn-keys').innerHTML = S.keys.length ? S.keys.map((k) => `<kbd>${esc(k)}</kbd>`).join(' ') : '<em>No keybind yet</em>';
    const tk = side.querySelector('.sn-take'); tk.disabled = S.busy; tk.lastElementChild ? 0 : 0;
    tk.innerHTML = S.busy ? '<span>⏳</span> Taking it…' : '<span>⛶</span> Take a screenshot';
  }
  function paintGrid() {
    if (!box || !S.st) return;
    const items = S.st.items || [];
    box.querySelector('.sn-count').textContent = items.length ? `${items.length} ${items.length === 1 ? 'picture' : 'pictures'}` : '';
    box.querySelector('.sn-grid').innerHTML = items.length ? items.map((it) => `<button class="sn-it" data-n="${esc(it.name)}" title="${esc(it.name)}"><img src="${esc(src(it, true))}" alt="" loading="lazy" draggable="false"><span><b>${esc(when(it.t))}</b><small>${fmtSize(it.size)}</small></span></button>`).join('')
      : `<div class="sw-emptybig"><b>⛶</b><p>No screenshots yet.</p><p>Press <em>Take a screenshot</em>, or set a keybind and press it anywhere.</p></div>`;
  }
  function paintView() {
    const v = box.querySelector('.sn-view');
    const it = S.st && (S.st.items || []).find((x) => x.name === S.view);
    v.hidden = !it; if (!it) return;
    v.innerHTML = `<div class="sw-bar"><button class="chip sn-back">← History</button><span class="sn-vname" title="${esc(it.name)}">${esc(it.name)}</span></div>
      <div class="sn-big"><img src="${esc(src(it, false))}" alt="${esc(it.name)}" draggable="false"></div>
      <div class="sw-btnrow sn-acts"><button class="gold-btn sm sn-copyit">⧉ Copy</button><button class="chip sn-edit">◐ Edit in Photo edit</button><button class="chip sn-saveas">Save as…</button><button class="chip sn-reveal">Show in folder</button><button class="chip sn-del ${S.delArm === it.name ? 'armed' : ''}">${S.delArm === it.name ? 'Sure? To the Recycle Bin' : '🗑 Delete'}</button></div>`;
  }
  async function refresh() { try { S.st = await api().state(); } catch (e) { T().toast(String(e.message || e), '!'); } paintSide(); paintGrid(); paintView(); }
  async function keys() { S.keys = window.TwbKeysOf ? await window.TwbKeysOf(ACTION) : []; paintSide(); }
  async function take() {
    if (S.busy) return; S.busy = true; paintSide();
    try {
      if (S.st.mode === 'window' && !S.win) throw new Error('Pick a window first');
      const r = await api().take(S.st.mode || 'area', +(S.st.delay || 0), S.st.mode === 'window' ? S.win : null);
      if (r && r.name) { T().toast(r.copied ? 'Saved and copied — paste it anywhere' : 'Saved', '⛶'); S.view = r.name; }
    } catch (e) { T().toast(String(e.message || e), '!'); }
    S.busy = false; await refresh();
  }
  async function act(fn, ok) { try { const r = await fn(); if (ok) T().toast(ok, '✓'); return r; } catch (e) { T().toast(String(e.message || e), '!'); } }

  function mount(L, R) {
    side = L.querySelector('.sn-side'); box = R.querySelector('.sn-box'); if (!side || !box) return;
    side.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.closest('.sn-take')) return take();
      const m = t.closest('.sn-mode'); if (m) { S.st = await api().set('mode', m.dataset.m); if (m.dataset.m === 'window') loadWins(); return paintSide(); }
      const dl = t.closest('.sn-dl'); if (dl) { S.st = await api().set('delay', +dl.dataset.d); return paintSide(); }
      if (t.closest('.sn-wrefresh')) return loadWins();
      if (t.closest('.sn-setkey')) return window.TwbKeysFor && window.TwbKeysFor(ACTION);
      if (t.closest('.sn-chfolder')) { S.st = await act(() => api().pickFolder()) || S.st; return refresh(); }
      if (t.closest('.sn-openfolder')) return act(() => api().openFolder());
    });
    side.addEventListener('change', async (e) => {
      if (e.target.classList.contains('sn-win')) { S.win = e.target.value; const w = S.wins.find((x) => x.id === S.win); S.winTitle = w ? w.title : ''; try { localStorage.setItem('twb-snip-win', S.winTitle); } catch {} }
      if (e.target.classList.contains('sn-copy')) S.st = await api().set('copy', e.target.checked);
      paintSide();
    });
    box.addEventListener('click', async (e) => {
      const t = e.target;
      const it = t.closest('.sn-it'); if (it) { S.view = it.dataset.n; S.delArm = ''; return paintView(); }
      if (t.closest('.sn-back')) { S.view = ''; return paintView(); }
      const name = S.view; if (!name) return;
      if (t.closest('.sn-copyit')) return act(() => api().copy(name), 'Copied — paste it anywhere');
      if (t.closest('.sn-saveas')) { const r = await act(() => api().saveAs(name)); if (r) T().toast('Saved', '✓'); return; }
      if (t.closest('.sn-reveal')) return act(() => api().reveal(name));
      if (t.closest('.sn-edit')) { const d = await act(() => api().data(name)); if (d) T().go('photo', { name: d.name, b64: d.b64, path: d.path || '' }); return; }
      if (t.closest('.sn-del')) {
        if (S.delArm !== name) { S.delArm = name; paintView(); return setTimeout(() => { if (S.delArm === name) { S.delArm = ''; paintView(); } }, 3500); }
        S.delArm = ''; const st = await act(() => api().del(name)); if (st) { S.st = st; S.view = ''; paintGrid(); paintView(); T().toast('Moved to the Recycle Bin', '🗑'); }
      }
    });
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.view) { S.view = ''; paintView(); } });
    if (api().onNew && !window.__twbSnipNew) { window.__twbSnipNew = true; api().onNew(() => { if (box && box.isConnected) refresh(); }); }
    refresh().then(() => { if (S.st && S.st.mode === 'window') loadWins(); }); keys();
  }
  function shown(on) { if (on && box) { refresh(); keys(); } }
  (window.SoftTools = window.SoftTools || {}).snip = { left, right, mount, shown };
})();
