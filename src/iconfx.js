/* =========================================================
   Icons that come alive under the mouse. Every 3D icon has a short film of its own model at work (scripts/icons3d):
   the gears turn tooth by tooth, the bell swings with its clapper, the dice roll, the folder opens.
   A film is one picture with 24 moments (icons3d/m-<name>.webp), fetched the first time the mouse is there and played once
   on a small canvas in the icon's own place; then the still picture is back. Off with ⚙ › Look › Animations,
   or when Windows asks for less motion. Icons without a film (signs, logos, line icons) make one small movement.
   ========================================================= */
(function () {
  const root = document.documentElement, less = matchMedia('(prefers-reduced-motion: reduce)');
  const off = () => less.matches || root.classList.contains('calm') || document.hidden;
  const N = 24, CELL = 144, PAD = 1.25, NS = 'http://www.w3.org/2000/svg';
  // how long each one takes (ms): heavy things slowly, quick things quickly
  const MS = { settings: 1900, 's-gear': 1700, 'f-app': 1500, 'f-apps': 1500, notifications: 1700, 'pc-monitor': 1500, 'f-network': 2000, 's-update': 1400, 'gaming-tools': 1100, keybinds: 1100, advanced: 900, main: 1200, 's-privacy': 1700, 's-startup': 1400, 's-power': 1500, 's-system': 1400, ai: 1600, about: 1400, 'f-heart': 1000, 'f-phone': 800, 's-firewall': 1500, 'ds-hdd': 1500, 'ds-cd': 1400, 'book-shut': 1100, 's-bug': 1300, 'f-home': 1600 };
  const films = new Map(), busy = new WeakSet();
  const film = (n) => {
    if (!films.has(n)) { const i = new Image(); i.src = `icons3d/m-${n}.webp`; films.set(n, i.decode().then(() => i)); if (films.size > 40) films.delete(films.keys().next().value); }
    return films.get(n);
  };
  async function roll(svg, use, n) {
    busy.add(svg); let img, fo;
    try { img = await film(n); } catch { films.delete(n); busy.delete(svg); return nudge(svg); }
    if (!svg.isConnected || off()) return busy.delete(svg);
    fo = document.createElementNS(NS, 'foreignObject'); const c = document.createElement('canvas'), g = c.getContext('2d'), m = 24 * (PAD - 1), s = 48 * PAD;
    for (const [k, v] of [['x', -m], ['y', -m], ['width', s], ['height', s]]) fo.setAttribute(k, v);
    c.width = c.height = CELL; c.style.cssText = 'display:block;width:100%;height:100%'; fo.style.pointerEvents = 'none'; fo.append(c);
    const draw = (i, a) => { g.globalAlpha = a; g.drawImage(img, (i % 6) * CELL, Math.floor(i / 6) * CELL, CELL, CELL, 0, 0, CELL, CELL); };
    const ms = MS[n] || 1200; let from = 0;
    const step = (now) => {
      from = from || now; const p = (now - from) / ms * N;
      if (p >= N || !svg.isConnected || off()) { use.style.opacity = ''; fo.remove(); return busy.delete(svg); }
      // between two moments both are drawn, each for its part: as smooth as the screen can show it
      const i = Math.floor(p), f = p - i; g.globalCompositeOperation = 'copy'; draw(i, 1 - f); g.globalCompositeOperation = 'lighter'; draw((i + 1) % N, f);
      if (!fo.parentNode) { use.after(fo); use.style.opacity = '0'; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function nudge(el) {
    if (!el || busy.has(el)) return; busy.add(el);
    const a = el.animate([{ transform: 'scale(.92)', offset: .25 }, { transform: 'scale(1.16)', offset: .6 }, { transform: 'scale(1.04)', offset: .85 }], { duration: 420, easing: 'cubic-bezier(.45,0,.4,1)' });
    a.onfinish = a.oncancel = () => busy.delete(el);
  }
  function play(h) {
    if (off()) return;
    const art = [...h.querySelectorAll('svg.art')].find((x) => x.getClientRects().length);
    if (art) {
      if (busy.has(art)) return;
      const u = [...art.querySelectorAll(':scope > use')].pop(), n = u ? u.getAttribute('href').replace('#art-', '') : '';
      return n && !/^(d-|rainmeter$)/.test(n) ? roll(art, u, n) : nudge(art);
    }
    nudge(h.matches('.menu li') ? h.querySelector('.num .ci') : h.matches('.tool-tab') ? h.querySelector(':scope > span:first-child, :scope > svg') : h.querySelector('svg, img, .pf-av'));
  }
  const HOST = '.menu li, .set-item, .sb-tools .wc, .sb-foot .sb-report, .close-book, .fx-tile, .fx-place, .tool-tab, .ai-rb';
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch' || !e.target.closest) return;
    const h = e.target.closest(HOST); if (h && !h.disabled && !(e.relatedTarget && h.contains(e.relatedTarget))) play(h);
  }, { passive: true });
  window.TwbIconFx = { play };
})();
