/* =========================================================
   The Start logo and the Desktop / App button (desk.rs does the work)
   App:      the book is a normal window.
   Desktop:  the book and its background are the desktop, the taskbar is
             gone. The title bar is the taskbar: search, all windows, the
             pinned and open programs, the small icons of programs that
             run (tray.rs), the keyboard's language, sound and network,
             the clock and the desktop. The book can be put away: it shuts and
             becomes a small one in the middle (mini.js).
   ========================================================= */
(function () {
  const $ = (id) => document.getElementById(id), root = document.documentElement;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hk = window.hawkzy, second = !!(hk && hk.second), D = hk && !second && hk.desk;      // the second book has no taskbar of its own: that is the strip of bars.rs
  const keep = (v) => { if (second) return; try { if (v) localStorage.setItem('twb-desk', '1'); else localStorage.removeItem('twb-desk'); } catch {} };
  const btn = $('btnDesk'), start = $('btnStart'), bar = document.querySelector('.titlebar');
  let on = false, away = false, busy = false, tick = 0, wins = [], pins = [], tray = [], more = false;
  const icons = new Map();                            // program → its picture ('' = none)

  // where Start opens, in real pixels: beside the logo in the menu, its top as high as the logo's; under the small one in the title bar
  const edge = () => (on && root.dataset.twbBar) || 'top';        // the side of the screen the taskbar is on
  const spot = (el) => {
    const r = el.getBoundingClientRect(), k = window.devicePixelRatio || 1, e = edge();
    if (!r.width) return [20 * k, 60 * k];
    if (el === start) return [(r.right + 14) * k, r.top * k];
    return (e === 'left' ? [r.right + 6, r.top] : e === 'right' ? [innerWidth - 12, r.top] : e === 'bottom' ? [r.left, innerHeight - 12] : [r.left, r.bottom + 6]).map((v) => v * k);      // the app core keeps it on the free part of the screen
  };
  const openStart = (el) => { if (hk && hk.start) hk.start(...spot(el)); };
  start.addEventListener('click', () => openStart(start));
  // in desktop mode the small logo in the title bar does the same: it is there when the book is put away too
  const small = document.querySelector('.tb-left');
  const name = small.querySelector('.tb-title');
  small.addEventListener('click', (e) => { if (!on) return; if (e.target === name) toBook(); else if (!mid()) openStart(small); });
  // the book's name: to the book itself, wherever it is. Twice: what you chose for it (⚙ › Look)
  // a click while the book is still on its way in or out waits for that
  const still = async () => { for (let i = 0; i < 60 && busy; i++) await new Promise((r) => setTimeout(r, 50)); };
  // after the book went to another display: Start opens there, and the other taskbars know it
  const moved = (at) => { if (D && at) try { localStorage.setItem('twb-desk-at', at); } catch {} home(); others(); };
  const again2 = () => { let at = null; try { at = localStorage.getItem('twb-second'); } catch {} if (D && at) setTimeout(() => { if (on) D.second(true, at).catch(() => {}); }, 1400); };      // the second book was open: again
  async function toBook(twice) { if (D && D.raise) D.raise().catch(() => {}); await still(); if (away) await takeOut(); await still(); if (twice && window.TwbNameGo) window.TwbNameGo(); }
  name.addEventListener('dblclick', () => { if (on) toBook(true); });
  name.addEventListener('pointerenter', () => { if (on && window.TwbNameSays) name.title = 'Click: go to the book\nDouble-click: ' + window.TwbNameSays(); });
  name.addEventListener('keydown', (e) => { if (on && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toBook(); } });
  if (hk && hk.desk && hk.desk.onAsk) hk.desk.onAsk((w) => { if (!on) return; if (w === 'search') { if (window.TwbFind) window.TwbFind.open(dk.querySelector('[data-dk="search"]')); } else toBook(w === 'twice'); });

  /* ---------- what stands in the title bar in desktop mode ---------- */
  const dk = document.createElement('div');
  dk.className = 'dk-bar'; dk.hidden = true;
  dk.innerHTML = `<button class="dk-b" data-dk="search" title="Search: the book first, then your programs, settings and files"><svg viewBox="0 0 24 24"><circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/></svg></button>
    <button class="dk-b" data-dk="tasks" title="All open windows and desktops"><svg viewBox="0 0 24 24"><rect x="3.500" y="6" width="12" height="12" rx="2"/><path d="M18.500 8v8M21 10v4"/></svg></button>
    <div class="dk-mid"><button class="dk-b dk-start" title="Start: open the Windows Start menu" aria-label="Start: open the Windows Start menu" hidden></button><div class="dk-wins" role="toolbar" aria-label="Pinned and open programs"></div></div>
    <div class="dk-tray" role="toolbar" aria-label="Small icons of running programs"></div>
    <button class="dk-b dk-lang" data-dk="lang" title="Language of the keyboard: click for the next one" hidden></button>
    <button class="dk-b" data-dk="quick" title="Network, sound, Bluetooth and battery\nTurn the wheel here: louder and softer"><svg viewBox="0 0 24 24"><path d="M3.500 9.500a12 12 0 0 1 17 0M6.500 12.800a7.800 7.800 0 0 1 11 0M9.500 16a3.600 3.600 0 0 1 5 0"/><circle cx="12" cy="18.800" r=".8" fill="currentColor"/></svg><svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/></svg></button>
    <button class="dk-b dk-time" data-dk="news" title="Messages and the calendar"><b></b><small></small></button>
    <button class="dk-b dk-show" data-dk="show" title="Show the desktop, and everything back"></button>`;
  bar.insertBefore(dk, bar.querySelector('.tb-controls'));
  /* ---------- the Windows button: at the book's name, or the first one of the programs in the middle (⚙ › Look) ---------- */
  const logo = small.querySelector('.tb-logo'), midB = dk.querySelector('.dk-start');
  function mid() { return on && root.dataset.twbStart === 'mid'; }
  midB.addEventListener('click', () => openStart(midB));
  // the Windows key opens Start at the button as well
  let homeT = 0;
  const home = () => { clearTimeout(homeT); if (on && D) homeT = setTimeout(() => { if (on) D.set(true, ...spot(mid() ? midB : start)).catch(() => {}); }, 600); };
  function seat() {
    const m = mid(), was = !midB.hidden; midB.hidden = !m; root.classList.toggle('desk-mid', m);
    if (m && logo.parentNode !== midB) midB.append(logo); else if (!m && logo.parentNode !== small) small.prepend(logo);
    logo.setAttribute('aria-hidden', 'true'); small.title = on && !m ? 'Start: open the Windows Start menu' : '';
    if (on) { name.title = 'Click: go to the book\nDouble-click: ' + (window.TwbNameSays ? window.TwbNameSays() : 'go to the book'); name.tabIndex = 0; name.setAttribute('role', 'button'); } else { name.removeAttribute('title'); name.removeAttribute('role'); name.removeAttribute('tabindex'); }
    return m !== was;
  }
  new MutationObserver(() => { if (seat() || mid()) home(); }).observe(root, { attributes: true, attributeFilter: ['data-twb-start', 'data-twb-bar'] });
  const clock = () => {
    const n = new Date();
    dk.querySelector('.dk-time b').textContent = n.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    dk.querySelector('.dk-time small').textContent = n.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    tick = setTimeout(clock, 60000 - Date.now() % 60000 + 50);            // once a minute
  };
  /* ---------- pinned and open programs, as on the taskbar: a pinned one keeps its place, its windows stand there ---------- */
  const low = (x) => String(x || '').toLowerCase(), shell = /\\explorer\.exe$/i, frame = /\\applicationframehost\.exe$/i;
  const pinOf = (w) => pins.find((p) => p.exe && low(p.exe) === low(w.exe));
  const pic = (exe, name) => { const own = shell.test(exe) && window.TwbWear && window.TwbWear.icon('folder'), u = own || icons.get(exe); return u ? `<img src="${esc(u)}" alt="">` : `<i>${esc((name || '?')[0].toUpperCase())}</i>`; };
  const winHtml = (w) => `<button class="dk-w ${w.front ? 'on' : ''} ${w.min ? 'min' : ''} ${w.call ? 'call' : ''}" data-win="${esc(w.id)}" title="${esc(w.title)}${w.min ? ' (minimised)' : ''}\nClick: show or minimise · middle click: close · right click: more">${pic(w.exe, w.title)}</button>`;
  function drawWins() {
    const h = pins.map((p) => wins.filter((w) => pinOf(w) === p).map(winHtml).join('') || `<button class="dk-w pin" data-pin="${esc(p.lnk)}" title="${esc(p.name)}\nClick: open">${pic(p.exe, p.name)}</button>`).join('')
      + wins.filter((w) => !pinOf(w)).map(winHtml).join('');
    const el = dk.querySelector('.dk-wins'); if (el._h !== h) { el.innerHTML = h; el._h = h; }
  }
  async function faces(list) {
    const want = [...new Set(list.map((w) => w.exe).filter((x) => x && !icons.has(x)))];
    if (!want.length) return;
    want.forEach((x) => icons.set(x, ''));
    try { const r = await hk.desk.icons(want); Object.entries(r || {}).forEach(([k, v]) => icons.set(k, v || '')); drawWins(); } catch {}
  }
  async function setWins(l) { lastWins = l || []; wins = root.dataset.twbBars === 'split' ? lastWins.filter((w) => w.here !== false) : lastWins; drawWins(); await faces(wins); }
  async function setPins() { try { pins = await D.pins() || []; } catch { pins = []; } drawWins(); await faces(pins); }
  let lastWins = [];
  const again = (id, exe) => (exe && !frame.test(exe) ? D.again(id) : Promise.resolve());
  const oops = (e) => { const m = String((e && e.message) || e); if (window.TwbSoft && window.TwbSoft.toast) window.TwbSoft.toast(m, '⚠'); };
  async function menu(b) {
    const w = wins.find((x) => x.id === b.dataset.win), p = w ? pinOf(w) : pins.find((x) => x.lnk === b.dataset.pin);
    if (!w && !p) return;
    const mine = w ? wins.filter((x) => low(x.exe) === low(w.exe) && !frame.test(x.exe)) : [], ids = w ? [w.id, ...mine.filter((x) => x !== w).map((x) => x.id)] : [];
    const r = await D.menu(ids, p ? p.lnk : '', w && !frame.test(w.exe) ? w.exe : '', root.dataset.twbMode !== 'light');
    if (r === 'open') return p ? D.pin(p.lnk) : again(w.id, w.exe);
    if (r === 'all') return Promise.all(ids.map((i) => D.win(i, 'close')));
    if (r) return D.win(w.id, r);
  }
  let frontAt = '';                                   // pressing the button takes the focus: which one was in front before?
  dk.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-win]'); frontAt = b && (wins.find((w) => w.front) || {}).id || ''; });
  dk.addEventListener('click', (e) => {
    const p = e.target.closest('[data-dk]'), b = e.target.closest('[data-win]'), n = e.target.closest('[data-pin]'), m = e.target.closest('.dk-more');
    if (m) { more = !more; return drawTray(); }
    if (!D) return;
    if (p && p.dataset.dk === 'search') return window.TwbFind && window.TwbFind.open(p);
    if (p) D.panel(p.dataset.dk);
    if (b) D.win(b.dataset.win, frontAt === b.dataset.win ? 'min' : 'show').catch(() => {});
    if (n) D.pin(n.dataset.pin).catch(oops);
  });
  dk.addEventListener('auxclick', (e) => { const b = e.target.closest('[data-win]'); if (b && e.button === 1 && D) D.win(b.dataset.win, 'close').catch(() => {}); });
  dk.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); const b = e.target.closest('.dk-w'); if (b && D) menu(b).catch(oops); });

  /* ---------- the small icons (tray.rs): the ones you put on the taskbar stand there, the others behind the arrow ---------- */
  const T = dk.querySelector('.dk-tray');
  function drawTray() {
    const one = (i) => `<button class="dk-i" data-tray="${i.id}"><img src="${esc(i.pic)}" alt=""></button>`, up = tray.filter((i) => i.up), rest = tray.filter((i) => !i.up);
    const shape = JSON.stringify([more, tray.map((i) => [i.id, i.up])]);
    if (T._s !== shape) { T._s = shape; T.innerHTML = (rest.length ? `<button class="dk-b dk-more ${more ? 'on' : ''}" title="${more ? 'Fewer icons' : `${rest.length} more icon${rest.length > 1 ? 's' : ''}`}" aria-expanded="${more}"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>` : '') + (more ? rest : []).map(one).join('') + up.map(one).join(''); }
    // a picture or a name that changes does not take the button away from under the mouse
    tray.forEach((i) => { const b = T.querySelector(`[data-tray="${i.id}"]`); if (!b) return; const m = b.firstChild; if (m.getAttribute('src') !== i.pic) m.src = i.pic; const t = i.tip || low(i.exe).split('\\').pop().replace('.exe', ''); if (b.title !== t) { b.title = t; b.setAttribute('aria-label', t); } });
  }
  const press = (b, what) => { const r = b.getBoundingClientRect(), k = window.devicePixelRatio || 1; return D && D.trayDo(+b.dataset.tray, what, { x: r.left * k, y: r.top * k, w: r.width * k, h: r.height * k }).catch(what === 'over' ? () => {} : oops); };
  T.addEventListener('click', (e) => { const b = e.target.closest('[data-tray]'); if (b) press(b, e.detail === 2 ? 'double' : 'left'); });
  T.addEventListener('contextmenu', (e) => { const b = e.target.closest('[data-tray]'); if (b) press(b, 'right'); });
  T.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-tray]'); if (b && !b.contains(e.relatedTarget)) press(b, 'over'); });
  let wheel = 0;
  dk.querySelector('[data-dk="quick"]').addEventListener('wheel', (e) => { const n = Date.now(); if (n - wheel < 40 || !D) return; wheel = n; D.panel(e.deltaY < 0 ? 'up' : 'down'); }, { passive: true });
  const setTray = (l) => { tray = l || []; drawTray(); };
  const setLang = (l) => { const b = dk.querySelector('.dk-lang'); b.hidden = !l; b.textContent = l || ''; };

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
  function sync() {
    root.classList.toggle('desk', on); btn.classList.toggle('on', on); dk.hidden = !on; if (seat() && on) home();
    btn.title = on ? 'Desktop mode\nClick to switch to app mode' : 'App mode\nClick to switch to desktop mode';
    document.dispatchEvent(new CustomEvent('twb-desk', { detail: { on, away } }));
    others();
  }
  /* ---------- the taskbars on the other displays (bars.rs, bar.js): how they are and the book's look ---------- */
  let othersT = 0;
  function others() {
    clearTimeout(othersT); if (!on || !D || !D.bars) return;
    othersT = setTimeout(() => {
      if (!on) return; const e = edge(), at = root.dataset.twbBarsAt || 'same', to = at === 'same' ? e : at, tall = (x) => x === 'left' || x === 'right', r = bar.getBoundingClientRect(), s = $('book-logo');
      const css = tall(to) === tall(e) ? (tall(e) ? r.width : r.height) + 1 : tall(to) ? 59 : 47;
      D.bars(root.dataset.twbBars || 'all', to, css, devicePixelRatio || 1, { style: root.getAttribute('style') || '', theme: root.dataset.twbTheme, mode: root.dataset.twbMode, start: root.dataset.twbStart || 'left',
        defs: window.TwbDress && window.TwbDress.kit ? window.TwbDress.kit.gather().defs : '', box: s.getAttribute('viewBox'), logo: s.innerHTML, folder: (window.TwbWear && window.TwbWear.icon('folder')) || '' }).catch((e) => console.warn('Taskbars', e));
    }, 500);
  }
  new MutationObserver(others).observe(root, { attributes: true, attributeFilter: ['data-twb-theme', 'data-twb-mode', 'style', 'data-twb-bar', 'data-twb-bars', 'data-twb-bars-at', 'data-twb-start'] });
  new MutationObserver(() => setWins(lastWins)).observe(root, { attributes: true, attributeFilter: ['data-twb-bars'] });
  window.addEventListener('resize', others);
  function state(v) {
    if (on === v) return; on = v; keep(v); clearTimeout(tick);
    if (v) { clock(); again2(); if (D) { D.wins().then(setWins).catch(() => {}); setPins(); D.tray().then(setTray).catch(() => {}); } } else { if (away) { busy = false; takeOut(true); } setWins([]); setTray([]); more = false; }
    sync();
  }
  async function flip(v) {
    btn.disabled = true;
    try { if (D) state(await D.set(v, ...spot(start), v ? localStorage.getItem('twb-desk-at') : null)); else state(v); }                  // without the app core: only the look (preview)
    catch (e) { const m = String((e && e.message) || e); if (window.TwbSoft && window.TwbSoft.toast) window.TwbSoft.toast(m, '⚠'); else btn.title = m; }
    btn.disabled = false;
  }
  btn.addEventListener('click', () => flip(!on));
  if (D) { D.onState(state); D.onWins((l) => { if (on) setWins(l); }); D.onTray((l) => { if (on) setTray(l); }); D.onLang(setLang); D.onSecond((at) => { try { if (at) localStorage.setItem('twb-second', at); else localStorage.removeItem('twb-second'); } catch {} });
    setInterval(() => { if (on && !document.hidden) setPins(); }, 30000); }        // pinned something else?
  if (second) { root.classList.add('second'); on = true; }
  sync();
  // it was the desktop when the PC went off: it is the desktop again
  if (D && localStorage.getItem('twb-desk')) setTimeout(() => flip(true), 900);
  window.TwbDesk = { on: () => on, away: () => away, open: () => takeOut(), put: putAway, flip, moved, draw: drawWins, test: { setWins, setTray, setLang, pins: (l) => { pins = l; drawWins(); } } };
})();
