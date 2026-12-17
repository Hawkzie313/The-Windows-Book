/* =========================================================
   The Start logo and the Desktop / App button (desk.rs does the work)
   App:      the book is a normal window.
   Desktop:  the book and its background are the desktop, the taskbar is
             gone. The title bar shows the open programs, the clock and
             Windows' own panels. The book can be put away: it closes and
             becomes one big logo in the middle. Nothing moves after that.
   ========================================================= */
(function () {
  const $ = (id) => document.getElementById(id), root = document.documentElement;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const keep = (v) => { try { if (v) localStorage.setItem('twb-desk', '1'); else localStorage.removeItem('twb-desk'); } catch {} };
  const hk = window.hawkzy, D = hk && hk.desk;
  const btn = $('btnDesk'), start = $('btnStart'), bar = document.querySelector('.titlebar');
  let on = false, away = false, busy = false, last = -1, tick = 0, wins = [];
  const icons = new Map();                            // program → its picture ('' = none)

  // the logo's lower left corner in real pixels
  const spot = (el) => { const r = el.getBoundingClientRect(), k = window.devicePixelRatio || 1; return r.width ? [r.left * k, (r.bottom + 6) * k] : [20 * k, 60 * k]; };
  const openStart = (el) => { if (hk && hk.start) hk.start(...spot(el)); };
  start.addEventListener('click', () => openStart(start));
  // in desktop mode the small logo in the title bar does the same: it is there when the book is put away too
  const small = document.querySelector('.tb-left');
  small.addEventListener('click', () => { if (on) openStart(small); });
  // the Windows key and the taskbar's Start button open Start at the logo too: the book tells Windows where the logo is
  let aimed = '';
  const aim = () => { if (!hk || !hk.startAim || document.hidden) return; const el = (on && away) || !start.getBoundingClientRect().width ? small : start, p = spot(el).map(Math.round), s = p.join(','); if (s !== aimed) { aimed = s; hk.startAim(p[0], p[1]); } };
  setInterval(aim, 1200); window.addEventListener('resize', () => setTimeout(aim, 300)); setTimeout(aim, 800);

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

  /* ---------- the book put away: one big logo ---------- */
  const big = document.createElement('button');
  big.className = 'dk-big'; big.hidden = true; big.title = 'Open the book'; big.setAttribute('aria-label', 'Open the book');
  big.innerHTML = '<span class="dk-logo"><svg viewBox="40 20 566 586" aria-hidden="true"><use href="#book-logo"/></svg></span><b>The Windows Book</b>';
  document.querySelector('.body').appendChild(big);
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const play = (el, frames, ms, easing) => (calm() ? Promise.resolve() : el.animate(frames, { duration: ms, easing, fill: 'both' }).finished.catch(() => {}));
  const clear = (...els) => els.forEach((x) => x.getAnimations().forEach((a) => a.cancel()));
  const side = $('sidebar'), stage = $('stage');
  async function putAway() {
    if (away || busy || !on) return; busy = true; away = true;
    const wait = window.TwbBook0.close();             // the cover falls shut first
    last = wait.page;
    await new Promise((r) => setTimeout(r, wait.ms));
    await Promise.all([play(stage, [{ transform: 'none', opacity: 1 }, { transform: 'scale(.28) rotateZ(-5deg)', opacity: 0 }], 380, 'cubic-bezier(.6,0,.8,.3)'), play(side, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-110%)', opacity: 0 }], 340, 'cubic-bezier(.5,0,.8,.4)')]);
    root.classList.add('desk-away'); big.hidden = false; clear(stage, side); window.TwbBook0.empty(); sync();
    await play(big, [{ transform: 'translate(-50%,-50%) perspective(1200px) scale(.3) rotateY(-150deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) perspective(1200px) scale(1.08) rotateY(12deg)', opacity: 1, offset: .7 }, { transform: 'translate(-50%,-50%) perspective(1200px) scale(1) rotateY(0)', opacity: 1 }], 720, 'cubic-bezier(.2,.7,.2,1)');
    clear(big); busy = false;
  }
  async function takeOut(quick) {
    if (!away || busy) return; busy = true;
    if (!quick) await play(big, [{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.5)', opacity: 0 }], 240, 'ease-in');
    root.classList.remove('desk-away'); big.hidden = true; clear(big); away = false; sync();
    if (!quick) play(side, [{ transform: 'translateX(-110%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 320, 'cubic-bezier(.2,.7,.2,1)').then(() => clear(side));
    if (!quick) await play(stage, [{ transform: 'scale(.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], 320, 'cubic-bezier(.2,.8,.2,1)');
    clear(stage); busy = false;
    window.HawkzyGo(last >= 0 ? last : 0);
  }
  big.addEventListener('click', () => takeOut());

  /* ---------- switching ---------- */
  const min = $('btnMin');
  function sync() {
    small.title = on ? 'Start: open the Windows Start menu' : ''; root.classList.toggle('desk', on); btn.classList.toggle('on', on); dk.hidden = !on;
    btn.title = on ? 'App mode: the book as a window, and the taskbar back' : 'Desktop mode: the book becomes your desktop and the taskbar disappears';
    min.title = !on ? 'Minimize' : away ? 'Open the book' : 'Put the book away: it becomes one big logo';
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
  window.TwbDesk = { on: () => on, away: () => away };
})();
