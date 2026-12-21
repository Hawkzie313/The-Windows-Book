/* =========================================================
   The Start logo and the Desktop / App button (desk.rs does the work)
   App:      the book is a normal window.
   Desktop:  the book and its background are the desktop, the taskbar is
             gone. The title bar shows the open programs, the clock and
             Windows' own panels. The book can be put away: it shuts and
             becomes a small one in the middle (mini.js).
   ========================================================= */
(function () {
  const $ = (id) => document.getElementById(id), root = document.documentElement;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const keep = (v) => { try { if (v) localStorage.setItem('twb-desk', '1'); else localStorage.removeItem('twb-desk'); } catch {} };
  const hk = window.hawkzy, D = hk && hk.desk;
  const btn = $('btnDesk'), start = $('btnStart'), bar = document.querySelector('.titlebar');
  let on = false, away = false, busy = false, tick = 0, wins = [];
  const icons = new Map();                            // program → its picture ('' = none)

  // where Start opens, in real pixels: beside the logo in the menu, its top as high as the logo's; under the small one in the title bar
  const spot = (el) => { const r = el.getBoundingClientRect(), k = window.devicePixelRatio || 1; return !r.width ? [20 * k, 60 * k] : el === start ? [(r.right + 14) * k, r.top * k] : [r.left * k, (r.bottom + 6) * k]; };
  const openStart = (el) => { if (hk && hk.start) hk.start(...spot(el)); };
  start.addEventListener('click', () => openStart(start));
  // in desktop mode the small logo in the title bar does the same: it is there when the book is put away too
  const small = document.querySelector('.tb-left');
  small.addEventListener('click', () => { if (on) openStart(small); });

  /* ---------- what stands in the title bar in desktop mode ---------- */
  const dk = document.createElement('div');
  dk.className = 'dk-bar'; dk.hidden = true;
  dk.innerHTML = `<div class="dk-wins" role="toolbar" aria-label="Open programs"></div>
    <button class="dk-b" data-dk="quick" title="Sound, network, Bluetooth and battery"><svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/></svg></button>
    <button class="dk-b dk-time" data-dk="news" title="Messages and the calendar"><b></b><small></small></button>`;
  bar.insertBefore(dk, bar.querySelector('.tb-controls'));
  const clock = () => {
    const n = new Date();
    dk.querySelector('.dk-time b').textContent = n.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    dk.querySelector('.dk-time small').textContent = n.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    tick = setTimeout(clock, 60000 - Date.now() % 60000 + 50);            // once a minute
  };
  function drawWins() {
    const h = wins.map((w) => `<button class="dk-w ${w.front ? 'on' : ''} ${w.min ? 'min' : ''}" data-win="${esc(w.id)}" title="${esc(w.title)}${w.min ? ' (minimised)' : ''}\nClick: show or minimise · middle click: close">${icons.get(w.exe) ? `<img src="${esc(icons.get(w.exe))}" alt="">` : `<i>${esc((w.title || '?')[0].toUpperCase())}</i>`}</button>`).join('');
    const el = dk.querySelector('.dk-wins'); if (el._h !== h) { el.innerHTML = h; el._h = h; }
  }
  async function setWins(l) {
    wins = l || []; drawWins();
    const want = [...new Set(wins.map((w) => w.exe).filter((x) => x && !icons.has(x)))];
    if (!want.length) return;
    want.forEach((x) => icons.set(x, ''));
    try { const r = await hk.desk.icons(want); Object.entries(r || {}).forEach(([k, v]) => icons.set(k, v || '')); drawWins(); } catch {}
  }
  let frontAt = '';                                   // pressing the button takes the focus: which one was in front before?
  dk.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-win]'); frontAt = b && (wins.find((w) => w.front) || {}).id || ''; });
  dk.addEventListener('click', (e) => {
    const p = e.target.closest('[data-dk]'), b = e.target.closest('[data-win]');
    if (p && D) D.panel(p.dataset.dk);
    if (b && D) D.win(b.dataset.win, frontAt === b.dataset.win ? 'min' : 'show').catch(() => {});
  });
  dk.addEventListener('auxclick', (e) => { const b = e.target.closest('[data-win]'); if (b && e.button === 1 && D) D.win(b.dataset.win, 'close').catch(() => {}); });

  /* ---------- the book put away: the menu leaves too, and only the small shut book stays (mini.js) ---------- */
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const play = (el, frames, ms, easing) => (calm() ? Promise.resolve() : el.animate(frames, { duration: ms, easing, fill: 'both' }).finished.catch(() => {}));
  const clear = (el) => el.getAnimations().forEach((a) => a.cancel());
  const side = $('sidebar'), OUT = { transform: 'translateX(-110%)', opacity: 0 }, IN = { transform: 'none', opacity: 1 };
  async function putAway() {
    if (away || busy || !on) return; busy = true; away = true;
    const wait = window.TwbBook0.close();             // the cover falls shut first
    await new Promise((r) => setTimeout(r, wait.ms));
    await Promise.all([window.TwbMini.shrink(wait.page), play(side, [IN, OUT], 340, 'ease-in')]);
    root.classList.add('desk-away'); clear(side); sync(); busy = false;
  }
  async function takeOut(quick) {
    if (!away || busy) return; busy = true;
    root.classList.remove('desk-away'); away = false; sync();
    if (!quick) play(side, [OUT, IN], 320, 'cubic-bezier(.2,.7,.2,1)').then(() => clear(side));
    await window.TwbMini.grow(quick); busy = false;
    window.HawkzyGo(Math.max(0, window.TwbMini.page()));
  }

  /* ---------- switching ---------- */
  const min = $('btnMin');
  function sync() {
    small.title = on ? 'Start: open the Windows Start menu' : ''; root.classList.toggle('desk', on); btn.classList.toggle('on', on); dk.hidden = !on;
    btn.title = on ? 'App mode: the book as a window, and the taskbar back' : 'Desktop mode: the book becomes your desktop and the taskbar disappears';
    min.title = !on ? 'Minimize' : away ? 'Open the book' : 'Put the book away: only the small shut book stays';
    $('btnClose').title = on ? 'Back to app mode and close' : 'Close';
    document.dispatchEvent(new CustomEvent('twb-desk', { detail: { on, away } }));
  }
  function state(v) {
    if (on === v) return; on = v; keep(v); clearTimeout(tick);
    if (v) { clock(); if (D) D.wins().then(setWins).catch(() => {}); } else { if (away) { busy = false; takeOut(true); } setWins([]); }
    sync();
  }
  async function flip(v) {
    btn.disabled = true;
    try { if (D) state(await D.set(v, ...spot(start))); else state(v); }                  // without the app core: only the look (preview)
    catch (e) { const m = String((e && e.message) || e); if (window.TwbSoft && window.TwbSoft.toast) window.TwbSoft.toast(m, '⚠'); else btn.title = m; }
    btn.disabled = false;
  }
  btn.addEventListener('click', () => flip(!on));
  min.onclick = () => { if (!on) { if (hk) hk.minimize(); } else if (away) takeOut(); else putAway(); };
  if (D) { D.onState(state); D.onWins((l) => { if (on) setWins(l); }); }
  sync();
  // it was the desktop when the PC went off: it is the desktop again
  if (D && localStorage.getItem('twb-desk')) setTimeout(() => flip(true), 900);
  window.TwbDesk = { on: () => on, away: () => away, open: () => takeOut() };
})();
