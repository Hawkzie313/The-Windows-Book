/* =========================================================
   THE WINDOWS BOOK — the book shut and small
   The close-the-book button shuts the book; it spins, shrinks and stays as a small book in the middle of the
   screen, a little larger than an icon, with room around it for Rainmeter. A click opens it at the same page.
   It is a real box of six sides (CSS 3D, drawn at twice its size so it stays sharp) in the theme's own colours, and it stands still when it has arrived.
   ========================================================= */
(function () {
  const root = document.documentElement, box = document.createElement('button');
  box.className = 'mb'; box.hidden = true; box.title = 'Click: open the book\nDrag: to another place or screen\nRight click: a second book and more'; box.setAttribute('aria-label', 'Open the book');
  const logo = '<svg viewBox="40 20 566 586" aria-hidden="true"><use href="#book-logo"/></svg>';
  box.innerHTML = `<span class="mb-h"><span class="mb-3d"><i class="mb-f">${logo}</i><i class="mb-k"></i><i class="mb-s"></i><i class="mb-e"></i><i class="mb-t"></i><i class="mb-b"></i></span></span><b>The Windows Book</b>`;
  document.querySelector('.body').appendChild(box);
  const book = box.querySelector('.mb-3d'), name = box.querySelector('b'), REST = 'translate(0px, 0px) scale(.5) rotateX(7deg) rotateY(-748deg)';
  let on = false, last = -1, busy = null;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.classList.contains('calm');
  // where the big shut book lies, seen from the small one
  const from = () => {
    const z = parseFloat(getComputedStyle(root).zoom) || 1, c = document.getElementById('cover').getBoundingClientRect(), b = book.getBoundingClientRect(), h = book.offsetHeight || 332;
    if (!c.width) return 'translate(0px, 0px) scale(1.5) rotateX(0deg) rotateY(0deg)';
    return `translate(${((c.left + c.width / 2 - b.left - b.width / 2) / z).toFixed(1)}px, ${((c.top + c.height / 2 - b.top - b.height / 2) / z).toFixed(1)}px) scale(${(c.height / z / h).toFixed(3)}) rotateX(0deg) rotateY(0deg)`;
  };
  const tell = () => document.dispatchEvent(new CustomEvent('twb-mini', { detail: on }));
  const show = (v) => { on = v; root.classList.toggle('mb-on', v); };
  const mid = (a, k, s, y) => { const [, x, yy, z] = a.match(/translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([\d.]+)\)/).map(Number); return `translate(${x * k}px, ${yy * k - 14}px) scale(${.5 + (z - .5) * s}) rotateX(${y / 60}deg) rotateY(${y}deg)`; };

  async function shrink(page) {
    if (on || busy) return busy; if (page != null && page >= 0) last = page;
    box.hidden = false; book.style.transform = 'none'; const a = from(); book.style.transform = '';
    show(true);
    const go = async () => {
      if (!calm()) {
        name.animate([{ opacity: 0 }, { opacity: 0, offset: .75 }, { opacity: 1 }], { duration: 1150 });
        await book.animate([{ transform: a, easing: 'cubic-bezier(.5,0,.7,.6)' }, { transform: mid(a, .45, .42, -330), offset: .42, easing: 'cubic-bezier(.3,.4,.4,1)' }, { transform: 'translate(0px, 0px) scale(.57) rotateX(9deg) rotateY(-764deg)', offset: .82, easing: 'ease-in-out' }, { transform: REST }], { duration: 1150 }).finished.catch(() => {});
      }
      window.TwbBook0.empty(); busy = null; tell();
    };
    return (busy = go());
  }
  // the way back: it grows into the big shut book again
  async function grow(quick) {
    if (busy) await busy; if (!on) return;
    book.style.transform = 'none'; const a = from(); book.style.transform = '';
    const go = async () => {
      if (!quick && !calm()) { name.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }); await book.animate([{ transform: 'translate(0px, 0px) scale(.5) rotateX(7deg) rotateY(-28deg)' }, { transform: a }], { duration: 300, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' }).finished.catch(() => {}); }
      show(false); box.hidden = true; [book, name].forEach((x) => x.getAnimations().forEach((y) => y.cancel())); busy = null; tell();
    };
    return (busy = go());
  }
  /* ---------- where it stands: carry it with the mouse, also to another display (desktop mode) ---------- */
  const desk = () => (window.TwbDesk && window.TwbDesk.on() && window.TwbDesk.away() && window.hawkzy && window.hawkzy.desk) || null;
  const KEY = 'twb-mini-at'; let at = null, drag = null, skip = 0;
  const place = (p) => {
    at = p; if (p) { box.style.left = `clamp(100px, ${(p.x * 100).toFixed(2)}%, calc(100% - 100px))`; box.style.top = `clamp(130px, ${(p.y * 100).toFixed(2)}%, calc(100% - 130px))`; } else box.style.left = box.style.top = '';
    try { if (p) localStorage.setItem(KEY, JSON.stringify(p)); else localStorage.removeItem(KEY); } catch {}
  };
  try { const p = JSON.parse(localStorage.getItem(KEY)); if (p && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) place(p); } catch {}
  const look = () => ({ style: root.getAttribute('style') || '', theme: root.dataset.twbTheme, mode: root.dataset.twbMode, defs: document.getElementById('book-logo').outerHTML + (window.TwbDress && window.TwbDress.kit ? window.TwbDress.kit.gather().defs : ''), html: box.innerHTML });
  const say = (e) => { const m = String((e && e.message) || e); if (window.TwbSoft && window.TwbSoft.toast) window.TwbSoft.toast(m, '⚠'); };
  async function moveTo(to) {
    const D = desk(); if (!D) return;
    try { const r = await D.move(to); if (r.moved) window.TwbDesk.moved(r.at); return r; } catch (e) { say(e); }
  }
  box.addEventListener('pointerdown', (e) => { if (e.button !== 0 || !on || busy || !desk()) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId, go: false }; });
  box.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.go) { if (Math.hypot(dx, dy) < 7) return; drag.go = true; box.setPointerCapture(drag.id); box.classList.add('carry'); shut(); const D = desk(); if (D) D.ghost(true, look()).catch(() => {}); }
    box.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const drop = async (e, keep) => {
    if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (!d.go) return;
    skip = Date.now(); const D = desk(); let r = null; if (keep) r = await moveTo();
    if (r) place({ x: r.x, y: Math.min(1, r.y + .02) });
    box.style.transform = ''; box.classList.remove('carry'); if (D) D.ghost(false).catch(() => {});
  };
  box.addEventListener('pointerup', (e) => drop(e, true)); box.addEventListener('pointercancel', (e) => drop(e, false)); box.addEventListener('lostpointercapture', (e) => drop(e, true));
  /* ---------- right click: another display, a second book ---------- */
  let pop = null;
  const shut = () => { if (!pop) return; pop.remove(); pop = null; };
  const where = (l, d) => { const s = [...l].sort((a, b) => a.x - b.x || a.y - b.y), n = s.indexOf(d); return s.length === 2 && s[0].x !== s[1].x ? (n ? 'the right screen' : 'the left screen') : `screen ${n + 1}`; };
  async function menu(x, y) {
    shut(); const D = desk(), deskOn = window.TwbDesk && window.TwbDesk.on(), items = [['Open the book', openIt]];
    if (D) {
      const i = await D.displays().catch(() => null), l = (i && i.list) || [], me2 = window.hawkzy.second;
      l.filter((d) => !d.here).forEach((d) => items.push([`${d.other ? 'Change places with the book on' : 'Move to'} ${where(l, d)}`, async () => { await moveTo(d.id); }]));
      if (me2) items.push(['Close this second book', () => D.second(false).catch(say)]);
      else if (i && i.second) items.push(['Close the second book', () => D.second(false).catch(say)]);
      else if (l.length > 1) l.filter((d) => !d.here).forEach((d) => items.push([`Open a second book on ${where(l, d)}`, () => D.second(true, d.id).catch(say)]));
      else items.push(['A second book needs a second screen', null]);
      if (at) items.push(['Back to the middle', () => place(null)]);
    } else if (!deskOn && window.hawkzy && window.hawkzy.desk) items.push(['Desktop mode (for a second book)', () => window.TwbDesk.flip(true)]);
    pop = document.createElement('div'); pop.className = 'mb-menu'; pop.setAttribute('role', 'menu');
    items.forEach(([t, f]) => { const b = document.createElement('button'); b.textContent = t; b.setAttribute('role', 'menuitem'); b.disabled = !f; b.onclick = () => { shut(); if (f) f(); }; pop.append(b); });
    document.body.append(pop); const r = pop.getBoundingClientRect();
    pop.style.left = Math.max(6, Math.min(x, innerWidth - r.width - 6)) + 'px'; pop.style.top = Math.max(6, Math.min(y, innerHeight - r.height - 6)) + 'px';
    pop.querySelector('button').focus({ preventScroll: true });
    pop.addEventListener('keydown', (e) => { const l = [...pop.querySelectorAll('button:enabled')], n = l.indexOf(document.activeElement), k = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (k) { e.preventDefault(); l[(n + k + l.length) % l.length].focus(); } else if (e.key === 'Escape') { e.stopPropagation(); shut(); box.focus(); } });
  }
  box.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); if (!on || busy) return; const r = book.getBoundingClientRect(); menu(e.clientX || r.right, e.clientY || r.top + r.height / 2); });
  addEventListener('pointerdown', (e) => { if (pop && !pop.contains(e.target)) shut(); }, true); addEventListener('blur', () => shut());
  async function openIt() { if (busy) await busy; if (!on) return; if (window.TwbDesk && window.TwbDesk.away()) return window.TwbDesk.open(); await grow(); window.HawkzyGo(last >= 0 ? last : 0); }
  box.addEventListener('click', () => { if (Date.now() - skip < 400) return; openIt(); });
  window.TwbMini = { on: () => on, shrink, grow, page: () => last, place, menu, moveTo, box: () => book.getBoundingClientRect() };
})();
