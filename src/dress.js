/* =========================================================
   1. The logo moves: its pages turn when you point at it, when you
      press it, and now and then by itself.
   2. Desktop mode: Windows in the book's theme. Here the colours are
      picked and the frame around Start is drawn; wear.js draws the
      icons, pointers and the rest. dress.rs and looks.rs put them on
      Windows, and everything back as it was in app mode.
   3. The title bar's height, so Windows keeps that strip free for it.
   ========================================================= */
(function () {
  const root = document.documentElement, $ = (id) => document.getElementById(id);
  const calm = () => root.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- the logo ---------- */
  const SYM = $('book-logo'), btn = $('btnStart'), tb = document.querySelector('.tb-left');
  function alive(svg) {
    const k = [...SYM.children].map((n) => n.outerHTML);          // the cover, the left pages, the right pages, the spine, the light and its heart
    svg.setAttribute('viewBox', SYM.getAttribute('viewBox'));
    svg.innerHTML = k.slice(0, 3).join('') + [1, 2, 3].map((i) => `<g class="lg-leaf l${i}">${k[2]}</g>`).join('') + k[3] + k.slice(4).map((x) => `<g class="lg-star">${x}</g>`).join('');
  }
  const big = btn.querySelector('svg'), small = tb.querySelector('.tb-logo');
  alive(big); alive(small);
  const turn = (svg, soft) => {
    if (calm() || svg.classList.contains('turn') || svg.classList.contains('turn1')) return;
    const c = soft ? 'turn1' : 'turn';
    svg.classList.add(c); setTimeout(() => svg.classList.remove(c), soft ? 1500 : 1900);
  };
  btn.addEventListener('pointerenter', () => turn(big)); btn.addEventListener('click', () => turn(big));
  small.addEventListener('pointerenter', () => turn(small));                // also where it stands among the programs (desk.js)
  tb.addEventListener('pointerenter', () => turn(small)); tb.addEventListener('click', () => turn(small));
  setInterval(() => { if (!document.hidden && document.hasFocus()) { turn(big, true); turn(small, true); } }, 16000);

  /* ---------- the theme's colours ---------- */
  const css = (n) => getComputedStyle(root).getPropertyValue(n).trim();
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgb = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return [...cx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const hex = (a) => '#' + a.map((v) => v.toString(16).padStart(2, '0')).join('');
  const lum = (a) => { const f = a.map((v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const dim = (a, max) => { let n = 0; while (lum(a) > max && n++ < 40) a = mix(a, [0, 0, 0], .08); return a; };
  const isLight = () => root.dataset.twbMode === 'light';
  function colours() {
    const main = rgb(`rgb(${css('--violet-rgb')})`), page = rgb(`rgb(${css('--purple-rgb')})`), deep = rgb(`rgb(${css('--deep-rgb')})`), W = [255, 255, 255];
    const a = dim(main, .3), b = dim(mix(page, main, .35), .09), c = dim(page, .05), d = dim(mix(page, deep, .6), .03);      // dark enough for Windows' white words
    return { light: isLight(), palette: [mix(a, W, .72), mix(a, W, .48), mix(a, W, .24), a, b, c, d, rgb(css('--gold'))].map(hex) };
  }

  /* ---------- the frame around Start ---------- */
  // one SVG with everything the theme draws with: its corner, its divider, the logo and their colours
  // the book's name, letter by letter: some of the decorated letters have joined forms (HE, OO) that lie on top of each other, and a canvas always uses those
  const SAY = 'The Windows Book';
  async function letters({ w, m, k }) {
    const s = getComputedStyle(tb.querySelector('.tb-title')), W = (w + 2 * m) / k, g = document.createElement('canvas').getContext('2d'), font = (px) => `${s.fontWeight} ${px}px ${s.fontFamily}`;
    await document.fonts.load(font(20), SAY).catch(() => {});
    const room = W - 2 * 84 - 44;                                        // between the two corners, without the logo
    let px = 20, wide = 0;
    for (; px >= 8; px -= .5) { g.font = font(px); wide = [...SAY].reduce((n, c) => n + g.measureText(c).width + px * .1, -px * .1); if (wide <= Math.min(room, 380)) break; }
    return { px, wide, gap: px * .1, font, x: (W - wide - 42) / 2 };     // x: where the logo starts; 42: the logo and its space
  }
  function picture({ w, h, m, top, k }, L) {
    const W = w + 2 * m, H = h + m + top, q = m / k;
    const vars = varsOf();
    const light = isLight(), p1 = light ? css('--night') : `rgb(${css('--purple-rgb')})`, p2 = light ? css('--night') : `rgb(${css('--deep-rgb')})`;
    const w1 = W / k, h1 = H / k, t1 = top / k, c = Math.min(74, t1 * 1.5);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${w1} ${h1}"><defs>${DEFS}<linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p1}"/><stop offset="1" stop-color="${p2}"/></linearGradient></defs>
      <style>:root{${vars}}${MARK}</style>
      <rect x="1" y="1" width="${w1 - 2}" height="${h1 - 2}" rx="16" fill="url(#pg)" stroke="url(#gold)" stroke-width="2"/>
      <rect x="5.500" y="5.500" width="${w1 - 11}" height="${h1 - 11}" rx="12" fill="none" stroke="url(#gold)" stroke-width=".8" opacity=".7"/>
      ${sym('corner', 6, 6, c, c)}${sym('corner', w1 - 6, 6, c, c, '-1 1')}
      ${L.x - 150 > 84 ? sym('divider', L.x - 142, t1 / 2 - 7, 120, 14) + sym('divider', w1 - L.x + 22, t1 / 2 - 7, 120, 14) : ''}
      <svg x="${L.x}" y="${t1 / 2 - 15}" width="30" height="31" viewBox="${SYM.getAttribute('viewBox')}">${SYM.innerHTML}</svg>
      <rect x="${q - 1}" y="${t1 - 1}" width="${w / k + 2}" height="${h / k + 2}" rx="9" fill="${p2}" stroke="url(#gold)" stroke-width="1"/></svg>`.replace(/<text[\s\S]*?<\/text>/g, '');
  }
  let DEFS = '', MARK = '';
  const varsOf = () => [...new Set((DEFS + MARK).match(/--[\w-]+/g))].map((v) => `${v}:${css(v)}`).join(';');
  function sym(id, x, y, s, t, f) { const e = $(id), vb = e.getAttribute('viewBox'); return `<g transform="translate(${x} ${y}) scale(${f || '1 1'})"><svg width="${s}" height="${t}" viewBox="${vb}">${e.innerHTML.replace(/<text[\s\S]*?<\/text>/g, '')}</svg></g>`; }
  // the theme's gradients and the logo's colours, from the page's own style sheet
  function gather() {
    DEFS = [...SYM.ownerSVGElement.querySelectorAll(':scope > defs > linearGradient, :scope > defs > radialGradient')].map((g) => g.outerHTML).join('');
    const out = [];
    for (const s of document.styleSheets) { let l; try { l = s.cssRules; } catch { continue; } for (const r of l) if (r.selectorText && /^\.lg(\d|-[a-z]\b)/.test(r.selectorText)) out.push(r.cssText); }
    MARK = out.join('');
    // a variable made of other variables: each of them as well
  }
  async function draw(o) {
    gather();
    const L = await letters(o), svg = picture(o, L);
    const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(svg); await i.decode();
    const c = document.createElement('canvas'); c.width = o.w + 2 * o.m; c.height = o.h + o.m + o.top;
    const g = c.getContext('2d'); g.drawImage(i, 0, 0);
    // the book's name in the theme's own letters
    const k = o.k, y = o.top / 2 + k;
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = L.font(L.px * k);
    const gr = g.createLinearGradient(0, y - 10 * k, 0, y + 10 * k);
    gr.addColorStop(0, css('--gold-hi')); gr.addColorStop(1, isLight() ? css('--gold-hi') : css('--gold'));
    g.shadowColor = isLight() ? 'transparent' : 'rgba(0,0,0,.6)'; g.shadowBlur = 3 * k; g.fillStyle = gr; let x = (L.x + 42) * k; for (const c of SAY) { g.fillText(c, x, y); x += g.measureText(c).width + L.gap * k; }
    return c;
  }

  /* ---------- in desktop mode ---------- */
  const D = window.hawkzy && !window.hawkzy.second && window.hawkzy.desk;      // the first book dresses Windows
  const KEY = 'twb-dress', want = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
  let on = false, last = '', size = null, t = 0;
  const sendFrame = async () => { if (!size || !on || !want()) return; try { const c = await draw(size); await D.frame(c.toDataURL('image/png').split(',')[1]); } catch (e) { console.warn('Start frame', e); } };
  async function dress(force) {
    if (!D || !D.dress) return;
    const c = on && want() ? colours() : null, s = JSON.stringify(c) + (c ? css('--orn2') + root.dataset.twbTheme + css('--serif') : '');
    if (s === last && !force) return;
    last = s;
    try { await window.TwbWear.put(c); if (c) await sendFrame(); } catch (e) { console.warn('Desktop theme', e); }
  }
  const soon = () => { clearTimeout(t); t = setTimeout(() => { dress(); height(); }, 700); };
  const bar = document.querySelector('.titlebar');
  // which side it is on in desktop mode (⚙ › Look), and how much of the screen it takes there
  const height = () => {
    if (!D || !D.top) return;
    const r = bar.getBoundingClientRect(), e = root.dataset.twbBar || 'top', tall = root.classList.contains('desk') && (e === 'left' || e === 'right');
    D.top(Math.ceil(((tall ? r.width : r.height) + 1) * (window.devicePixelRatio || 1)), e);
  };
  if (D && D.top) {
    height(); new ResizeObserver(height).observe(bar); window.addEventListener('resize', height);
    D.onFrame((o) => { size = o; sendFrame(); });
    document.addEventListener('twb-desk', (e) => { const v = !!e.detail.on; if (v === on) return; on = v; height(); if (on) dress(true); else last = ''; });
    new MutationObserver(() => requestAnimationFrame(height)).observe(root, { attributes: true, attributeFilter: ['data-twb-bar'] });
    new MutationObserver(soon).observe(root, { attributes: true, attributeFilter: ['data-twb-theme', 'data-twb-mode', 'style'] });
  }
  window.TwbDress = { on: want, set: (v) => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch {} dress(true); }, again: () => dress(true), draw, colours, kit: { hex, mix, lum, sym, gather: () => { gather(); return { defs: DEFS, mark: MARK, vars: varsOf() }; } }, turn: () => { turn(big); turn(small); } };
})();
