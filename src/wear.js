/* =========================================================
   Desktop mode: all of Windows in the book's theme. This draws the
   icons, pointers, window frame and wallpaper in the theme's own
   colours (with the drawings of looks.js), once for each theme.
   dress.js says when; looks.rs puts them on Windows and everything
   back as it was in app mode.
   ========================================================= */
(function () {
  const KEY = 'twb-wear', PARTS = ['colors', 'icons', 'cursors', 'sounds', 'frame', 'wallpaper'];
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const chosen = () => { const s = load(); return PARTS.filter((p) => s[p] !== false); };
  const LK = () => window.TwbLooks && window.TwbLooks.test, K = () => window.TwbDress.kit;
  const px = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

  /** the theme as a set of looks.js: hi light · main the colour · deep its shade · soft paper · gold lines */
  function look() {
    const k = K(), c = window.TwbDress.colours(), P = c.palette, W = [255, 255, 255], m = (a, b, t) => k.hex(k.mix(px(a), b, t));
    const p = { motif: 'book', hi: P[1], main: P[2], deep: P[4], soft: m(P[0], W, .55), rib: P[3], gold: m(P[7], [212, 160, 60], k.lum(px(P[7])) < .12 ? .6 : 0), sky: c.light ? [m(P[0], W, .5), P[1]] : [P[4], P[6]], dark: !c.light };
    let h = 5; for (const x of JSON.stringify(p) + document.documentElement.dataset.twbTheme + getComputedStyle(document.documentElement).getPropertyValue('--lg-3') + 'v1') h = (h * 31 + x.charCodeAt(0)) >>> 0;
    p.id = 'book-' + h.toString(36);
    return p;
  }
  /* the frame around the window you use: 3 × 3 squares of 84, the window's edge lies 22 in from the outside */
  function frame(p) {
    const box = (o, r, w, c, op) => `<rect x="${o}" y="${o}" width="${252 - 2 * o}" height="${252 - 2 * o}" rx="${r}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${op || 1}"/>`;
    const corner = (a) => `<g transform="rotate(${a} 126 126)"><path d="M28 16H74L82 12.500V19.500L74 16M16 28V74L12.500 82H19.500L16 74" fill="url(#g)" stroke="url(#g)" stroke-width="1.400" stroke-linejoin="round"/><circle cx="36" cy="16" r="2.200" fill="url(#g)"/><circle cx="16" cy="36" r="2.200" fill="url(#g)"/>
      <circle cx="16" cy="16" r="9.500" fill="${p.deep}" stroke="url(#g)" stroke-width="1.800"/><path d="M16 8.500Q17 15 23.500 16 17 17 16 23.500 15 17 8.500 16 15 15 16 8.500z" fill="url(#g)"/></g>`;
    return LK().doc(p, box(16, 10, 9, p.deep) + box(11.5, 13, 1.4, p.gold) + box(20.5, 7, 1.6, p.gold) + box(16, 10, .8, p.main, .8) + [0, 90, 180, 270].map(corner).join(''), '0 0 252 252', 756, 756);
  }
  /** the other screens: the theme's sky, a golden border and the logo */
  function wall(p, w, h) {
    const k = K(), g = k.gather(), W = 1600, H = Math.round(W * h / w); let seed = 9, o = '';
    const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 150; i++) o += `<circle cx="${(r() * W).toFixed(1)}" cy="${(r() * H).toFixed(1)}" r="${(.5 + r() * 1.500).toFixed(2)}" fill="${p.dark ? '#fff' : p.gold}" opacity="${(.15 + r() * .5).toFixed(2)}"/>`;
    const c = 150, s = H * .36;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${W} ${H}"><defs>${g.defs}<radialGradient id="sk" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="${p.dark ? k.hex(k.mix(px(p.deep), px(p.main), .22)) : p.sky[0]}"/><stop offset=".6" stop-color="${p.dark ? p.sky[0] : p.sky[1]}"/><stop offset="1" stop-color="${p.sky[1]}"/></radialGradient></defs><style>:root{${g.vars}}${g.mark}</style>
      <rect width="${W}" height="${H}" fill="url(#sk)"/>${o}<rect x="18" y="18" width="${W - 36}" height="${H - 36}" rx="14" fill="none" stroke="url(#gold)" stroke-width="2.500"/><rect x="27" y="27" width="${W - 54}" height="${H - 54}" rx="9" fill="none" stroke="url(#gold)" stroke-width="1" opacity=".7"/>
      ${k.sym('corner', 30, 30, c, c)}${k.sym('corner', W - 30, 30, c, c, '-1 1')}${k.sym('corner', 30, H - 30, c, c, '1 -1')}${k.sym('corner', W - 30, H - 30, c, c, '-1 -1')}
      ${k.sym('book-logo', W / 2 - s * .483, H * .25, s * .966, s)}${k.sym('divider', W / 2 - 190, H * .68, 380, 44)}</svg>`;
  }
  async function draw(p, parts, say) {
    const L = LK(), a = window.hawkzy.looks, book = (f) => L.plain(f);
    for (const k of Object.keys(L.ICONS)) { const s = book(() => L.ICONS[k](p)), l = []; for (const n of [16, 24, 32, 48, 64, 256]) l.push(await L.png(L.doc(p, s, '0 0 48 48', n, n), n, n)); await a.put(p.id, 'icon', k, l); if (say()) return false; }
    for (const [k, [hot, f]] of Object.entries(L.CUR)) { const s = book(() => f(p)), l = []; for (const n of [32, 48, 64, 96]) l.push(await L.png(L.doc(p, s, '0 0 32 32', n, n), n, n)); await a.put(p.id, 'cursor', k, l, hot); if (say()) return false; }
    await a.put(p.id, 'picture', 'frame', [await L.png(frame(p), 756, 756)]);
    const st = await a.state().catch(() => ({})), w = Math.min(3840, st.w || 1920), h = Math.round(w * (st.h || 1080) / (st.w || 1920));
    let b = ''; for (const q of [.94, .88, .78]) { b = await L.png(wall(p, w, h), w, h, q); if (b.length < 1.9 * 1048576) break; }
    await a.put(p.id, 'picture', 'wallpaper', [b]);
    await a.put(p.id, 'picture', 'done', [await L.png(L.doc(p, '', '0 0 8 8', 8, 8), 8, 8)]);
    return !say();
  }

  let turn = 0, worn = false;
  /** put the theme on Windows (colours: what dress.js picked; null: everything back) */
  async function put(colours) {
    const me = ++turn, D = window.hawkzy.desk, gone = () => me !== turn;
    face.clear();
    if (!colours) { worn = false; return D.dress(null); }
    const parts = chosen(), p = look();
    if (!(await D.drawn(p.id))) {
      if (gone()) return;
      if (!worn && parts.includes('colors')) await D.dress(colours, p.id, ['colors']);       // the colours at once, the rest when it is drawn
      if (gone() || !(await draw(p, parts, gone))) return;
    }
    if (gone()) return;
    const r = await D.dress(colours, p.id, parts); worn = true;
    Object.entries(r || {}).forEach(([k, v]) => { if (v !== true) console.warn('Desktop theme', k, v); });
    window.TwbWear.said = r; if (window.TwbDesk) window.TwbDesk.draw();
    return r;
  }
  // one of the icons as a picture, for the book's own taskbar
  const face = new Map();
  const icon = (k) => { const L = LK(); if (!L || !window.TwbDress || !window.TwbDress.on() || !chosen().includes('icons')) return ''; if (!face.has(k)) { const p = look(); face.set(k, L.uri(L.doc(p, L.plain(() => L.ICONS[k](p)), '0 0 48 48', 96, 96))); } return face.get(k); };
  window.TwbWear = { put, icon, parts: chosen, has: (p) => load()[p] !== false, set: (p, v) => { const s = load(); s[p] = !!v; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} face.clear(); window.TwbDress.again(); }, test: { look, frame, wall }, said: null };
})();
