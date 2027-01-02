/* =========================================================
   The book's taskbar on another display in desktop mode (bars.rs).
   Its look, the programs and the pins come from the app core; what you
   click goes back there. How much stands on it is chosen in ⚙ › Look.
   ========================================================= */
(() => {
  const T = window.__TAURI__, call = (c, a) => T.core.invoke(c, a), $ = (s) => document.querySelector(s), root = document.documentElement;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const low = (x) => String(x || '').toLowerCase(), frame = /\\applicationframehost\.exe$/i, shell = /\\explorer\.exe$/i;
  let d = {}, all = [], pins = [], folder = ''; const icons = new Map(), bar = $('#bar'), start = $('.tb-start'), title = $('.tb-title');
  // the same programs everywhere, or only the ones on this display
  const wins = () => (d.how === 'slim' ? [] : d.how === 'all' ? all : all.filter((w) => w.mon === d.mon));
  const pinOf = (w) => pins.find((p) => p.exe && low(p.exe) === low(w.exe));
  const pic = (exe, name) => { const u = (shell.test(exe) && folder) || icons.get(exe); return u ? `<img src="${esc(u)}" alt="">` : `<i>${esc((name || '?')[0].toUpperCase())}</i>`; };
  const one = (w) => `<button class="dk-w ${w.front ? 'on' : ''} ${w.min ? 'min' : ''} ${w.call ? 'call' : ''}" data-win="${esc(w.id)}" title="${esc(w.title)}${w.min ? ' (minimised)' : ''}\nClick: show or minimise · middle click: close · right click: more">${pic(w.exe, w.title)}</button>`;
  function draw() {
    const l = wins(), h = pins.map((p) => l.filter((w) => pinOf(w) === p).map(one).join('') || `<button class="dk-w pin" data-pin="${esc(p.lnk)}" title="${esc(p.name)}\nClick: open">${pic(p.exe, p.name)}</button>`).join('') + l.filter((w) => !pinOf(w)).map(one).join('');
    const el = $('.dk-wins'); if (el._h !== h) { el.innerHTML = h; el._h = h; }
  }
  async function faces() {
    const want = [...new Set([...wins(), ...pins].map((w) => w.exe).filter((x) => x && !icons.has(x)))]; if (!want.length) return;
    want.forEach((x) => icons.set(x, '')); try { Object.entries(await call('bar_icons', { paths: want }) || {}).forEach(([k, v]) => icons.set(k, v || '')); draw(); } catch {}
  }
  const clock = () => {
    const n = new Date(); $('.dk-time b').textContent = n.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); $('.dk-time small').textContent = n.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    setTimeout(clock, 60000 - Date.now() % 60000 + 50);
  };
  async function hello() {
    d = await call('bar_hello'); all = d.wins || []; pins = d.pins || []; const k = d.look || {};
    root.setAttribute('style', k.style || ''); ['width', 'height'].forEach((x) => root.style.removeProperty(x));
    root.dataset.twbTheme = k.theme; root.dataset.twbMode = k.mode; root.dataset.twbBar = d.edge; folder = k.folder || '';
    const mid = k.start === 'mid'; root.classList.toggle('bar-mid', mid); root.classList.toggle('desk-mid', mid);
    document.getElementById('defs').innerHTML = k.defs || ''; start.innerHTML = `<svg class="tb-logo" viewBox="${esc(k.box || '0 0 64 64')}">${k.logo || ''}</svg>`;
    if (mid) $('.dk-mid').prepend(start); else $('.tb-left').prepend(start);
    document.getElementById('app').hidden = false; draw(); faces();
  }
  const go = (what, el) => { const r = el.getBoundingClientRect(), k = devicePixelRatio || 1, e = d.edge; let x = r.left, y = r.top;
    if (what === 'start') { if (e === 'left') x = r.right + 6; else if (e === 'right') x = innerWidth - 12; else if (e === 'bottom') y = innerHeight - 12; else y = r.bottom + 6; }
    return call('bar_go', { what, x: x * k, y: y * k, w: r.width * k, h: r.height * k }).catch(() => {}); };
  start.addEventListener('click', () => go('start', start));
  title.addEventListener('click', () => go('book', title)); title.addEventListener('dblclick', () => go('twice', title));
  let was = '';
  bar.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-win]'); was = b && (all.find((w) => w.front) || {}).id || ''; });
  bar.addEventListener('click', (e) => {
    const p = e.target.closest('[data-dk]'), b = e.target.closest('[data-win]'), n = e.target.closest('[data-pin]');
    if (p) { if (p.dataset.dk === 'search') go('search', p); else call('bar_panel', { what: p.dataset.dk }); }
    if (b) call('bar_win', { id: b.dataset.win, what: was === b.dataset.win ? 'min' : 'show' }).catch(() => {});
    if (n) call('bar_pin', { lnk: n.dataset.pin }).catch(() => {});
  });
  bar.addEventListener('auxclick', (e) => { const b = e.target.closest('[data-win]'); if (b && e.button === 1) call('bar_win', { id: b.dataset.win, what: 'close' }).catch(() => {}); });
  document.addEventListener('contextmenu', async (e) => {
    e.preventDefault(); const b = e.target.closest('.dk-w'); if (!b) return;
    const w = all.find((x) => x.id === b.dataset.win), p = w ? pinOf(w) : pins.find((x) => x.lnk === b.dataset.pin); if (!w && !p) return;
    const ids = w ? [w.id, ...wins().filter((x) => x !== w && low(x.exe) === low(w.exe) && !frame.test(x.exe)).map((x) => x.id)] : [];
    const r = await call('bar_menu', { wins: ids, lnk: p ? p.lnk : '', exe: w && !frame.test(w.exe) ? w.exe : '', dark: root.dataset.twbMode !== 'light' }).catch(() => '');
    if (r === 'open') p ? call('bar_pin', { lnk: p.lnk }).catch(() => {}) : call('bar_again', { id: w.id }).catch(() => {});
    else if (r === 'all') ids.forEach((id) => call('bar_win', { id, what: 'close' }).catch(() => {})); else if (r) call('bar_win', { id: w.id, what: r }).catch(() => {});
  });
  let wheel = 0;
  bar.querySelector('[data-dk="quick"]').addEventListener('wheel', (e) => { const n = Date.now(); if (n - wheel < 40) return; wheel = n; call('bar_panel', { what: e.deltaY < 0 ? 'up' : 'down' }); }, { passive: true });
  T.event.listen('bar:look', hello); T.event.listen('bar:wins', (e) => { all = e.payload || []; draw(); faces(); });
  clock(); hello(); setInterval(hello, 60000);          // pinned something else?
  window.TwbBar = { test: () => ({ d, all, pins }) };
})();
