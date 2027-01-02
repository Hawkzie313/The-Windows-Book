/* =========================================================
   THE WINDOWS BOOK — theme packs
   A theme is more than its colours. Each pack brings its own:
   - art: the corner pieces, dividers and the emblem (the logo
     on the cover and in the title bar)
   - chapter icons: one set of icons, drawn inside the theme's
     own frame (circle, cut-off square, hexagon, arch, shield…)
   - fonts: titles and text (when Look › Font is "Theme's own")
   - sounds: page turns, clicks and chimes (see fx.js)
   - motion: what happens on screen while a page turns, and the
     background, shapes and borders (see themes.css)
   Everything is drawn here as vector art, so it stays sharp at
   any size and costs almost no memory. Only the active theme's
   art is in the page.
   ========================================================= */
(function () {
  const G = 'url(#gold)';
  const HAWK = 'M100 62 c6 0 10 5 10 10 l10 -4 c18 -6 34 -2 46 8 c-16 -2 -28 2 -38 8 c10 0 20 2 28 8 c-14 0 -26 2 -34 8 l-8 26 l6 18 l-12 -8 l-8 0 l-12 8 l6 -18 l-8 -26 c-8 -6 -20 -8 -34 -8 c8 -6 18 -8 28 -8 c-10 -6 -22 -10 -38 -8 c12 -10 28 -14 46 -8 l10 4 c0 -5 4 -10 10 -10 z';
  // the hawk, centred on (100,100) and scaled
  const hawk = (k = 1, dy = 0) => `<g transform="translate(100 ${100 + dy}) scale(${k}) translate(-100 -112)"><path fill="${G}" d="${HAWK}"/><circle cx="96" cy="70" r="1.6" style="fill:var(--night)"/></g>`;
  // a 4-point sparkle and a 5-point star
  const spark = (x, y, r) => `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z`;
  const star5 = (cx, cy, R, r, rot = -90) => { let d = ''; for (let i = 0; i < 10; i++) { const a = (rot + i * 36) * Math.PI / 180, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + (cx + q * Math.cos(a)).toFixed(1) + ' ' + (cy + q * Math.sin(a)).toFixed(1); } return d + 'Z'; };
  const starN = (cx, cy, n, R, r, rot = -90) => { let d = ''; for (let i = 0; i < n * 2; i++) { const a = (rot + i * 180 / n) * Math.PI / 180, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + (cx + q * Math.cos(a)).toFixed(1) + ' ' + (cy + q * Math.sin(a)).toFixed(1); } return d + 'Z'; };
  const BAT = (x, y, k = 1) => `<path transform="translate(${x} ${y}) scale(${k})" fill="${G}" d="M0 -4 L2 -7 L3 -3 C6 -6 12 -7 17 -4 C14 -3 13 0 14 3 C11 1 8 1 7 4 C5 2 3 2 2 5 L0 3 L-2 5 C-3 2 -5 2 -7 4 C-8 1 -11 1 -14 3 C-13 0 -14 -3 -17 -4 C-12 -7 -6 -6 -3 -3 L-2 -7 Z"/>`;
  const LEAF = (x, y, rot, k = 1) => `<path transform="translate(${x} ${y}) rotate(${rot}) scale(${k})" fill="${G}" d="M0 0 C4 -6 12 -6 16 0 C12 6 4 6 0 0 Z"/>`;
  const BLOOM = (x, y, r) => { let s = ''; for (let i = 0; i < 5; i++) { const a = (i * 72 - 90) * Math.PI / 180; s += `<circle cx="${(x + Math.cos(a) * r).toFixed(1)}" cy="${(y + Math.sin(a) * r).toFixed(1)}" r="${(r * .75).toFixed(1)}"/>`; } return `<g fill="${G}" opacity=".9">${s}</g><circle cx="${x}" cy="${y}" r="${(r * .45).toFixed(1)}" style="fill:var(--night)"/>`; };
  const ROSE = (x, y, r) => `<g fill="none" stroke="${G}" stroke-width="1.2"><circle cx="${x}" cy="${y}" r="${r}"/><path d="M${x - r * .5} ${y} a${r * .5} ${r * .5} 0 1 1 ${r * .5} ${r * .5} a${r * .3} ${r * .3} 0 1 1 ${r * .1} ${-r * .55}"/></g>`;
  const FLEUR = (x, y, k = 1) => `<path transform="translate(${x} ${y}) scale(${k})" fill="${G}" d="M0 -14 C4 -9 4 -4 1 0 L5 0 C7 -6 13 -7 14 -2 C15 3 9 5 6 2 C6 5 4 7 1 7 L1 12 L-1 12 L-1 7 C-4 7 -6 5 -6 2 C-9 5 -15 3 -14 -2 C-13 -7 -7 -6 -5 0 L-1 0 C-4 -4 -4 -9 0 -14 Z M-7 8 H7 V10 H-7 Z"/>`;
  const GEAR = (cx, cy, R, n) => { let d = ''; for (let i = 0; i < n; i++) { const a0 = i * 360 / n, w = 360 / n / 4; [a0 - w, a0 - w * .6, a0 + w * .6, a0 + w].forEach((a, j) => { const q = j === 0 || j === 3 ? R : R + R * .16, rr = (a - 90) * Math.PI / 180; d += (d ? 'L' : 'M') + (cx + q * Math.cos(rr)).toFixed(1) + ' ' + (cy + q * Math.sin(rr)).toFixed(1); }); } return d + 'Z'; };

  /* ---------- the chapter icons (one set, drawn in each theme's frame) ---------- */
  const ICONS = {
    'Main': 'M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5 M8 14h2 M12 14h2 M16 14h0 M8 17h2',
    'Settings': 'M12 8.8a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 1 0 0-6.4z M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1',
    'PC Monitor': 'M3 4h18v12H3z M8 20h8 M12 16v4 M6 11h3l2-4 2 7 2-3h3',
    'Handy Tools': 'M15 3a5 5 0 0 0-4.6 6.9L3.5 16.8a2 2 0 0 0 2.8 2.8l6.9-6.9A5 5 0 0 0 21 9l-3 3-3-1-1-3z',
    'Gaming Tools': 'M12 2l9 5v10l-9 5-9-5V7z M12 7l5 8H7z M12 2v5 M3 7l4 8 M21 7l-4 8 M7 15l-4 2 M17 15l4 2',
    'Gaming': 'M6.5 8h11a4 4 0 0 1 4 4.3l-.6 4.4a2.3 2.3 0 0 1-4.1 1L15 16H9l-1.8 1.7a2.3 2.3 0 0 1-4.1-1l-.6-4.4A4 4 0 0 1 6.5 8z M8 10.5v4 M6 12.5h4 M15.5 11.5h.01 M17.5 13.5h.01',
    'Software': 'M3 4h18v16H3z M3 8h18 M10 12l-2.5 2.5L10 17 M14 12l2.5 2.5L14 17',
    'Handy Links': 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    'Hardware': 'M7 7h10v10H7z M10 10h4v4h-4z M9.5 3v4 M14.5 3v4 M9.5 17v4 M14.5 17v4 M3 9.5h4 M3 14.5h4 M17 9.5h4 M17 14.5h4',
    'Advanced': 'M13 2L4.5 13.5H11L10 22l8.5-11.5H12z',
    'My files': 'M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z M3 10h18',
    'Rainmeter': 'M12 2.5c3.6 4.7 6.2 8.2 6.2 11.3a6.2 6.2 0 0 1-12.4 0c0-3.1 2.6-6.6 6.2-11.3z M9 14.2a3 3 0 0 0 3 3',
    'Torrent': 'M12 3v11 M7.5 9.500L12 14l4.500-4.500 M4 15v3.500A1.500 1.500 0 0 0 5.500 20h13a1.500 1.500 0 0 0 1.500-1.500V15',
    'Media': 'M9 18V5.500l11-2.500v12.500 M9 9l11-2.500 M9 18a2.800 2.300 0 1 1-5.600 0a2.800 2.300 0 1 1 5.600 0z M20 15.500a2.800 2.300 0 1 1-5.600 0a2.800 2.300 0 1 1 5.600 0z',
    'SoMe': 'M4 5.500A1.500 1.500 0 0 1 5.500 4h9A1.500 1.500 0 0 1 16 5.500v6a1.500 1.500 0 0 1-1.500 1.500H9l-3 2.800V13h-.5A1.500 1.500 0 0 1 4 11.500z M18.500 9.500A1.500 1.500 0 0 1 20 11v5.500a1.500 1.500 0 0 1-1.500 1.500H18v2.500L15.200 18H11 M7.500 7.500h5M7.500 10h3',
    'Remote': 'M2 4h13v9H2z M5.5 16h6 M8.5 13v3 M17 8h5v12h-5z M19 17.5h1',
    'AI': 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z',
    'Keybinds': 'M3 6h18v12H3z M6 9.5h2 M10 9.5h2 M14 9.5h2 M18 9.5h.01 M6 12.5h2 M10 12.5h2 M14 12.5h2 M8 15.5h8',
    'Notifications': 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z M10 20.5a2 2 0 0 0 4 0',
    'About': 'M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z M4 20a2 2 0 0 1 2-2h13v3H6a2 2 0 0 1-2-1 M9 7h6 M9 10h4'
  };
  const iconId = (name) => 'ci-' + String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-');

  /* ---------- chapter icon frames (32 × 32) ---------- */
  const SH = (d) => `<path d="${d}" style="fill:var(--fr-fill,transparent);stroke:${G};stroke-width:1.3"/>`;
  const FRAMES = {
    circle: SH('M16 1a15 15 0 1 1 0 30a15 15 0 1 1 0-30z'),
    ring: SH('M16 1a15 15 0 1 1 0 30a15 15 0 1 1 0-30z') + `<circle cx="16" cy="16" r="12.6" fill="none" stroke="${G}" stroke-width=".6" opacity=".6"/>`,
    cut: SH('M1 8L8 1H31V24L24 31H1Z') + `<path d="M26 1h5v5" fill="none" stroke="${G}" stroke-width="2.2"/><path d="M1 26v5h5" fill="none" stroke="${G}" stroke-width="2.2"/>`,
    hex: SH('M16 1L29 8.5V23.5L16 31L3 23.5V8.5Z') + `<path d="M16 1v3 M16 28v3" stroke="${G}" stroke-width="1.2"/>`,
    orbit: SH('M16 2a14 14 0 1 1 0 28a14 14 0 1 1 0-28z') + `<ellipse cx="16" cy="16" rx="17" ry="5" transform="rotate(-24 16 16)" fill="none" stroke="${G}" stroke-width=".7" opacity=".7"/><circle cx="30" cy="9" r="1.4" fill="${G}"/>`,
    arch: SH('M3 31V14C3 7 9 3 16 1C23 3 29 7 29 14V31Z') + `<path d="M3 31H29" stroke="${G}" stroke-width="2"/>`,
    poster: SH('M2 2H30V30H2Z') + `<g fill="${G}"><circle cx="4.5" cy="4.5" r="1.3"/><circle cx="27.5" cy="4.5" r="1.3"/><circle cx="4.5" cy="27.5" r="1.3"/><circle cx="27.5" cy="27.5" r="1.3"/></g>`,
    neon: SH('M8 1H24A7 7 0 0 1 31 8V24A7 7 0 0 1 24 31H8A7 7 0 0 1 1 24V8A7 7 0 0 1 8 1Z') + `<path d="M5 27L27 27" stroke="${G}" stroke-width=".7" opacity=".5"/>`,
    shield: SH('M3 2H29V15C29 23 23 28 16 31C9 28 3 23 3 15Z'),
    nut: SH('M10 1H22L31 10V22L22 31H10L1 22V10Z') + `<g fill="${G}"><circle cx="16" cy="3.4" r=".9"/><circle cx="16" cy="28.6" r=".9"/><circle cx="3.4" cy="16" r=".9"/><circle cx="28.6" cy="16" r=".9"/></g>`,
    diamond: SH('M16 1L31 16L16 31L1 16Z'),
    rope: SH('M16 1a15 15 0 1 1 0 30a15 15 0 1 1 0-30z') + `<circle cx="16" cy="16" r="15" fill="none" stroke="${G}" stroke-width="2.4" stroke-dasharray="1.6 1.6" opacity=".55"/>`,
    leafy: SH('M16 1a15 15 0 1 1 0 30a15 15 0 1 1 0-30z') + LEAF(1, 22, -60, .45) + LEAF(31, 22, 240, .45),
    petal: (() => { let d = ''; for (let i = 0; i < 8; i++) { const a = (i * 45) * Math.PI / 180, b = ((i + 1) * 45) * Math.PI / 180; const x0 = 16 + 13 * Math.cos(a), y0 = 16 + 13 * Math.sin(a), x1 = 16 + 13 * Math.cos(b), y1 = 16 + 13 * Math.sin(b); d += (i ? '' : `M${x0.toFixed(1)} ${y0.toFixed(1)}`) + `A5.2 5.2 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; } return SH(d + 'Z'); })(),
    squircle: SH('M10 1H22C28 1 31 4 31 10V22C31 28 28 31 22 31H10C4 31 1 28 1 22V10C1 4 4 1 10 1Z'),
    crystal: SH('M16 1L27 9V23L16 31L5 23V9Z') + `<path d="M16 1V31 M5 9L16 16L27 9" fill="none" stroke="${G}" stroke-width=".5" opacity=".5"/>`,
    horns: SH('M16 4a13 13 0 1 1 0 26a13 13 0 1 1 0-26z') + `<path d="M7 9C4 6 4 2 6 0C7 4 9 6 12 6Z M25 9C28 6 28 2 26 0C25 4 23 6 20 6Z" fill="${G}"/>`,
    thorn: SH('M16 1a15 15 0 1 1 0 30a15 15 0 1 1 0-30z') + `<path d="M16 1l-1.5-1.5M16 1l1.5-1.5M31 16l1.5-1.5M1 16l-1.5 1.5" stroke="${G}" stroke-width="1"/>`,
    // a cherry blossom outline: five lobes with a notch at each tip
    sakura: (() => { const P2 = (r, a) => (16 + r * Math.cos(a * Math.PI / 180)).toFixed(1) + ' ' + (16 + r * Math.sin(a * Math.PI / 180)).toFixed(1); let d = '';
      for (let i = 0; i < 5; i++) { const c = -90 + i * 72; d += (i ? 'L' : 'M') + P2(10.5, c - 36) + 'C' + P2(15.5, c - 33) + ' ' + P2(16.8, c - 18) + ' ' + P2(15.4, c - 8) + 'L' + P2(13.2, c) + 'L' + P2(15.4, c + 8) + 'C' + P2(16.8, c + 18) + ' ' + P2(15.5, c + 33) + ' ' + P2(10.5, c + 36); }
      return SH(d + 'Z'); })(),
    shell: SH('M16 30L4.5 20C1.5 14 3 6.5 9 4.5C11 2 14 1.4 16 2.8C18 1.4 21 2 23 4.5C29 6.5 30.5 14 27.5 20Z') + `<path d="M16 30L6 9M16 30L11.5 4.5M16 30L20.5 4.5M16 30L26 9" stroke="${G}" stroke-width=".5" opacity=".45"/>`,
    tag: SH('M9 1.5H23A6.5 6.5 0 0 1 29.5 8V24A6.5 6.5 0 0 1 23 30.5H9A6.5 6.5 0 0 1 2.5 24V8A6.5 6.5 0 0 1 9 1.5Z') + `<circle cx="7.6" cy="6.6" r="1.5" fill="none" stroke="${G}" stroke-width=".9"/><path d="M5.5 4.5L2 1" stroke="${G}" stroke-width=".8" stroke-dasharray="1 .8"/>`,
    pebble: SH('M16 1.6C24.4 1.4 30.6 7.4 30.4 15.8C30.2 24.4 24 30.6 15.6 30.4C7.2 30.2 1.4 24.2 1.6 15.8C1.8 7.6 7.8 1.8 16 1.6Z') + `<path d="M6.5 22.5C9 26.5 13 28.2 17 28" fill="none" stroke="${G}" stroke-width=".6" opacity=".6"/>`,
    bracket: SH('M3 3H29V29H3Z') + `<path d="M1 8V1H8M24 1H31V8M31 24V31H24M8 31H1V24" fill="none" stroke="${G}" stroke-width="1.6"/>`
  };

  /* ---------- the packs ---------- */
  const P = {};

  /* Royal — the book as it was born: purple velvet, gold leaf, a hawk in a seal */
  P.royal = {
    sound: 'paper', frame: 'ring', turn: 'gilt',
    corner: `<g fill="none" stroke="${G}" stroke-linecap="round">
      <path d="M4 116 V30 Q4 4 30 4 H116" stroke-width="2.2"/><path d="M12 116 V36 Q12 12 36 12 H116" stroke-width="1"/>
      <path d="M20 70 C20 40 40 20 70 20" stroke-width="1.6"/><path d="M70 20 c10 0 14 8 8 13 c-5 4 -11 0 -8 -5" stroke-width="1.4"/>
      <path d="M20 70 c0 10 8 14 13 8 c4 -5 0 -11 -5 -8" stroke-width="1.4"/><path d="M30 30 c8 6 14 14 16 24" stroke-width="1.2"/>
      <path d="M30 30 c6 8 14 14 24 16" stroke-width="1.2"/><path d="M46 54 c4 2 6 6 3 9 c-3 3 -7 0 -5 -3" stroke-width="1.1"/>
      <path d="M54 46 c2 4 6 6 9 3 c3 -3 0 -7 -3 -5" stroke-width="1.1"/><path d="M88 12 c6 -6 14 -6 18 0" stroke-width="1"/><path d="M12 88 c-6 6 -6 14 0 18" stroke-width="1"/></g>
      <path d="M22 22 l6 -4 l6 4 l-6 4 z M22 22 l-4 6 l4 6 l4 -6 z" fill="${G}" transform="translate(2 2)"/>
      <circle cx="96" cy="20" r="2" fill="${G}"/><circle cx="20" cy="96" r="2" fill="${G}"/>`,
    divider: `<g fill="none" stroke="${G}" stroke-linecap="round"><path d="M10 12 H118" stroke-width="1"/><path d="M182 12 H290" stroke-width="1"/>
      <path d="M118 12 c8 -10 18 -10 22 -2 c3 6 -4 10 -8 6" stroke-width="1.4"/><path d="M182 12 c-8 -10 -18 -10 -22 -2 c-3 6 4 10 8 6" stroke-width="1.4"/>
      <path d="M118 12 c8 10 18 10 22 2" stroke-width="1"/><path d="M182 12 c-8 10 -18 10 -22 2" stroke-width="1"/></g>
      <path d="M150 3 l7 9 l-7 9 l-7 -9 z" fill="${G}"/><circle cx="10" cy="12" r="2" fill="${G}"/><circle cx="290" cy="12" r="2" fill="${G}"/>`,
    emblem: `<g fill="none" stroke="${G}"><circle cx="100" cy="100" r="92" stroke-width="2"/><circle cx="100" cy="100" r="84" stroke-width=".8"/>
      <circle cx="100" cy="100" r="60" stroke-width="1.2" stroke-dasharray="2 5"/>
      <path d="M100 8 L108 30 L100 40 L92 30 Z M100 192 L108 170 L100 160 L92 170 Z M8 100 L30 92 L40 100 L30 108 Z M192 100 L170 92 L160 100 L170 108 Z" stroke-width="1.2"/></g>${hawk(1)}`
  };

  /* Emerald — an old forest: oak leaves, vines and a laurel wreath */
  P.emerald = {
    sound: 'forest', frame: 'leafy', turn: 'leaves',
    corner: `<g fill="none" stroke="${G}" stroke-linecap="round"><path d="M4 116 V28 Q4 4 28 4 H116" stroke-width="1.8"/>
      <path d="M14 112 C14 70 30 40 52 28 C70 18 90 14 112 14" stroke-width="1.4"/><path d="M30 60 C38 52 44 44 46 34" stroke-width="1"/><path d="M60 30 C66 38 74 42 86 44" stroke-width="1"/></g>
      ${LEAF(14, 92, -80, 1.1)}${LEAF(18, 70, -70)}${LEAF(26, 50, -55, 1.1)}${LEAF(40, 34, -35)}${LEAF(58, 24, -15, 1.1)}${LEAF(80, 18, -5)}${LEAF(98, 15, 5, .9)}
      ${LEAF(46, 34, 60, .7)}${LEAF(86, 44, 20, .7)}<circle cx="24" cy="24" r="4" fill="${G}"/><circle cx="24" cy="24" r="8" fill="none" stroke="${G}" stroke-width=".8"/>`,
    divider: `<path d="M10 12 C60 4 100 20 140 12 M160 12 C200 4 240 20 290 12" fill="none" stroke="${G}" stroke-width="1.1"/>
      ${LEAF(40, 9, -20, .7)}${LEAF(70, 13, 160, .7)}${LEAF(100, 12, -20, .7)}${LEAF(200, 12, 20, .7)}${LEAF(230, 11, 200, .7)}${LEAF(260, 9, 20, .7)}
      ${LEAF(150, 12, -110, 1)}${LEAF(150, 12, -70, 1)}<circle cx="150" cy="14" r="2.4" fill="${G}"/>`,
    emblem: (() => { let w = ''; for (let i = 0; i < 9; i++) { const a = 200 + i * 16, r = (a * Math.PI) / 180; w += LEAF(100 + 80 * Math.cos(r), 100 + 80 * Math.sin(r), a + 60, 1.3); const b = 340 - i * 16, rb = (b * Math.PI) / 180; w += LEAF(100 + 80 * Math.cos(rb), 100 + 80 * Math.sin(rb), b + 120, 1.3); }
      return `<g fill="none" stroke="${G}"><circle cx="100" cy="100" r="92" stroke-width="1.4"/><path d="M48 160 A80 80 0 0 1 60 34 M152 160 A80 80 0 0 0 140 34" stroke-width="1.6"/></g>${w}<path d="M90 172 L100 164 L110 172 Z" fill="${G}"/>${hawk(.85, 4)}`; })()
  };

  /* Cyberpunk — a street HUD: cut corners, hazard stripes, circuit traces, glitches */
  P.cyberpunk = {
    sound: 'cyber', frame: 'cut', turn: 'glitch',
    corner: `<g fill="none" stroke="${G}" stroke-linejoin="miter"><path d="M4 116 V30 L30 4 H116" stroke-width="2.4"/><path d="M12 76 V34 L34 12 H76" stroke-width="1"/>
      <path d="M4 48 h7 M4 55 h7 M4 62 h7 M48 4 v7 M55 4 v7 M62 4 v7" stroke-width="1.4"/>
      <path d="M22 50 V40 L40 22 H50 M40 22 v-4 M22 40 h-4" stroke-width=".9"/></g>
      <path d="M30 4 H44 L18 30 H4 Z" fill="${G}" opacity=".9"/>
      <path fill="${G}" d="M80 14 h7 l-5 7 h-7z M91 14 h7 l-5 7 h-7z M102 14 h7 l-5 7 h-7z M14 80 v7 l7 -5 v-7z M14 91 v7 l7 -5 v-7z M14 102 v7 l7 -5 v-7z"/>
      <rect x="49" y="21" width="4" height="4" fill="${G}"/><rect x="21" y="49" width="4" height="4" fill="${G}"/>`,
    divider: `<g fill="none" stroke="${G}"><path d="M10 12 H112 L120 5 H180 L188 12 H290" stroke-width="1.4"/><path d="M120 19 H180" stroke-width=".8"/></g>
      <path fill="${G}" d="M128 9 h44 v6 h-44z"/><path fill="${G}" d="M60 10 h8 v4 h-8z M76 10 h4 v4 h-4z M220 10 h4 v4 h-4z M232 10 h8 v4 h-8z"/>
      <path d="M10 8 v8 M290 8 v8" stroke="${G}" stroke-width="2"/>`,
    emblem: `<g fill="none" stroke="${G}"><path d="M54 8 H146 L192 54 V146 L146 192 H54 L8 146 V54 Z" stroke-width="2.4"/><path d="M60 20 H140 L180 60 V140 L140 180 H60 L20 140 V60 Z" stroke-width=".8"/>
      <path d="M8 100 H30 L38 92 M192 100 H170 L162 108 M100 8 V24 M100 192 V176 M30 30 L44 44 M170 170 L156 156" stroke-width="1.2"/></g>
      <path fill="${G}" d="M54 8 H86 L76 18 H60 L46 32 V16 Z M146 192 H114 L124 182 H140 L154 168 V184 Z"/>
      <rect x="36" y="88" width="6" height="6" fill="${G}"/><rect x="158" y="106" width="6" height="6" fill="${G}"/><circle cx="100" cy="24" r="3" fill="${G}"/><circle cx="100" cy="176" r="3" fill="${G}"/>${hawk(.9, 2)}`
  };

  /* Rose — a rose garden: twining stems, thorns and blooms in rose gold */
  P.rose = {
    sound: 'soft', frame: 'thorn', turn: 'petals',
    corner: `<g fill="none" stroke="${G}" stroke-linecap="round"><path d="M4 116 V26 Q4 4 26 4 H116" stroke-width="1.4"/>
      <path d="M16 110 C16 80 24 56 40 40 C56 24 80 16 110 16" stroke-width="1.3"/><path d="M24 74 l-6 -3 M30 56 l-6 -4 M46 34 l-4 -6 M66 24 l-3 -6 M88 18 l-2 -6" stroke-width="1"/></g>
      ${ROSE(36, 36, 10)}${LEAF(48, 50, 30, .9)}${LEAF(52, 30, -20, .8)}${ROSE(16, 96, 5)}${ROSE(96, 16, 5)}`,
    divider: `<path d="M10 12 C50 2 90 22 135 12 M165 12 C210 2 250 22 290 12" fill="none" stroke="${G}" stroke-width="1"/>${ROSE(150, 12, 8)}${LEAF(126, 14, 170, .8)}${LEAF(174, 14, 10, .8)}`,
    emblem: (() => { let r = ''; for (let i = 0; i < 8; i++) { const a = (i * 45 - 90) * Math.PI / 180; r += ROSE(100 + 84 * Math.cos(a), 100 + 84 * Math.sin(a), 9); } return `<circle cx="100" cy="100" r="84" fill="none" stroke="${G}" stroke-width="1.2"/><circle cx="100" cy="100" r="72" fill="none" stroke="${G}" stroke-width=".6"/>${r}${hawk(.85, 4)}`; })()
  };

  /* Gunmetal — a workshop: steel plates, bolts, rivets and a big gear */
  P.gunmetal = {
    sound: 'metal', frame: 'nut', turn: 'sparks',
    corner: `<path d="M4 64 V16 L16 4 H64 L52 16 H22 L16 22 V52 Z" fill="${G}" opacity=".85"/>
      <g fill="none" stroke="${G}"><path d="M4 116 V16 L16 4 H116" stroke-width="2"/><path d="M28 116 V28 H116" stroke-width=".8" stroke-dasharray="2 6"/></g>
      <g fill="${G}"><circle cx="36" cy="36" r="5"/><circle cx="84" cy="12" r="2.6"/><circle cx="104" cy="12" r="2.6"/><circle cx="12" cy="84" r="2.6"/><circle cx="12" cy="104" r="2.6"/></g>
      <path d="M33 36 h6" stroke="var(--night)" stroke-width="1.4" style="stroke:var(--night)"/>`,
    divider: `<g fill="none" stroke="${G}"><path d="M10 9 H128 M10 15 H128 M172 9 H290 M172 15 H290" stroke-width="1"/></g>
      <path d="${GEAR(150, 12, 8, 8)}" fill="${G}"/><circle cx="150" cy="12" r="3" style="fill:var(--night)"/>
      <g fill="${G}"><circle cx="40" cy="12" r="2"/><circle cx="80" cy="12" r="2"/><circle cx="220" cy="12" r="2"/><circle cx="260" cy="12" r="2"/></g>`,
    emblem: `<path d="${GEAR(100, 100, 80, 16)}" fill="none" stroke="${G}" stroke-width="2.4"/><circle cx="100" cy="100" r="66" fill="none" stroke="${G}" stroke-width="1"/>
      <g fill="${G}">${[0, 60, 120, 180, 240, 300].map((a) => `<circle cx="${(100 + 73 * Math.cos(a * Math.PI / 180)).toFixed(1)}" cy="${(100 + 73 * Math.sin(a * Math.PI / 180)).toFixed(1)}" r="2.8"/>`).join('')}</g>${hawk(.86, 4)}`
  };

  /* Blossom — spring: cherry branches and five-petal blossoms */
  P.blossom = {
    sound: 'soft', frame: 'petal', turn: 'petals',
    corner: `<g fill="none" stroke="${G}" stroke-linecap="round"><path d="M4 116 V24 Q4 4 24 4 H116" stroke-width="1.2"/>
      <path d="M8 104 C20 70 40 44 70 26 C84 18 98 14 112 12" stroke-width="2.4"/><path d="M40 52 C48 54 56 52 62 46 M60 32 C62 22 60 16 56 10" stroke-width="1.4"/></g>
      ${BLOOM(30, 66, 6)}${BLOOM(66, 46, 5)}${BLOOM(58, 12, 4)}${BLOOM(92, 18, 5)}<circle cx="46" cy="38" r="2" fill="${G}"/><circle cx="18" cy="88" r="2.4" fill="${G}"/>`,
    divider: `<path d="M10 12 C60 18 100 6 140 12 M160 12 C200 18 240 6 290 12" fill="none" stroke="${G}" stroke-width="1.4"/>${BLOOM(150, 12, 5)}${BLOOM(110, 9, 3)}${BLOOM(190, 15, 3)}`,
    emblem: (() => { let r = ''; for (let i = 0; i < 10; i++) { const a = (i * 36 - 90) * Math.PI / 180; r += BLOOM(100 + 82 * Math.cos(a), 100 + 82 * Math.sin(a), 7); } return `<circle cx="100" cy="100" r="82" fill="none" stroke="${G}" stroke-width="1.6"/>${r}${hawk(.85, 4)}`; })()
  };

  /* Synthwave '84 — a neon sunset over a chrome grid */
  P.synthwave = {
    sound: 'synth', frame: 'neon', turn: 'neon',
    corner: `<g fill="none" stroke="${G}" stroke-linecap="round"><path d="M6 112 V18 Q6 6 18 6 H112" stroke-width="2.6"/><path d="M16 80 V22 Q16 16 22 16 H80" stroke-width="1"/>
      <path d="M28 40 L40 28 M28 52 L52 28 M28 64 L64 28" stroke-width="1.6"/></g><circle cx="96" cy="16" r="3" fill="${G}"/><circle cx="16" cy="96" r="3" fill="${G}"/>`,
    divider: `<path d="M10 12 H120 M180 12 H290" stroke="${G}" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M134 18 A16 16 0 0 1 166 18 Z" fill="${G}"/><path d="M134 13 H166 M134 16 H166" stroke="var(--night)" style="stroke:var(--night)" stroke-width="1.2"/><path d="M120 18 H180" stroke="${G}" stroke-width="1"/>`,
    emblem: (() => { let g = ''; for (let i = 0; i <= 8; i++) g += `M${30 + i * 17.5} 150 L${100 + (i - 4) * 40} 196 `; [158, 168, 182].forEach((y) => { g += `M14 ${y} H186 `; });
      return `<defs><clipPath id="sw-sun"><circle cx="100" cy="92" r="62"/></clipPath></defs>
      <g clip-path="url(#sw-sun)"><circle cx="100" cy="92" r="62" fill="${G}" opacity=".95"/>${[104, 116, 126, 135, 143].map((y, i) => `<rect x="30" y="${y}" width="140" height="${3 + i}" style="fill:var(--night)"/>`).join('')}</g>
      <path d="${g}" fill="none" stroke="${G}" stroke-width="1.2" opacity=".8"/><path d="M8 150 H192" stroke="${G}" stroke-width="2"/>${hawk(.8, -6)}`; })()
  };

  /* Dracula — a vampire's castle: gothic arches, bats, iron and blood */
  P.dracula = {
    sound: 'gothic', frame: 'arch', turn: 'bats',
    corner: `<g fill="none" stroke="${G}" stroke-linejoin="round"><path d="M4 116 V22 Q4 4 22 4 H116" stroke-width="2.2"/><path d="M12 116 V30 C12 18 18 12 30 12 H116" stroke-width=".8"/>
      <path d="M30 12 q8 10 16 0 q8 10 16 0 q8 10 16 0 q8 10 16 0 M12 30 q10 8 0 16 q10 8 0 16 q10 8 0 16 q10 8 0 16" stroke-width="1"/>
      <path d="M24 24 L40 40 M34 22 L46 34 M22 34 L34 46" stroke-width=".9"/></g>
      <path fill="${G}" d="M4 40 l-3 4 l3 4 M4 70 l-3 4 l3 4 M40 4 l4 -3 l4 3 M70 4 l4 -3 l4 3"/>
      <path fill="${G}" d="M22 16 l3 -10 l3 10 z M16 22 l-10 3 l10 3 z"/>${BAT(64, 34, .9)}<circle cx="22" cy="22" r="3" fill="${G}"/>`,
    divider: `<g fill="none" stroke="${G}"><path d="M10 12 H122 M178 12 H290" stroke-width="1"/><path d="M30 12 l4 -5 l4 5 l4 -5 l4 5 M254 12 l4 -5 l4 5 l4 -5 l4 5" stroke-width=".8"/></g>
      ${BAT(150, 12, 1.4)}<path fill="${G}" d="M122 12 l-6 -3 v6 z M178 12 l6 -3 v6 z"/>`,
    emblem: `<g fill="none" stroke="${G}"><path d="M40 192 V86 C40 46 66 20 100 6 C134 20 160 46 160 86 V192 Z" stroke-width="2.6"/>
      <path d="M50 192 V88 C50 54 72 32 100 18 C128 32 150 54 150 88 V192" stroke-width=".9"/><path d="M28 192 H172" stroke-width="3"/>
      <path d="M100 18 V6 M94 12 H106" stroke-width="2"/></g>
      ${BAT(22, 74, 1.5)}${BAT(178, 74, 1.5)}<circle cx="100" cy="64" r="16" fill="none" stroke="${G}" stroke-width="1"/>
      <path fill="${G}" d="M100 50 l3 9 l9 3 l-9 3 l-3 9 l-3 -9 l-9 -3 l9 -3 z" opacity=".8"/>${hawk(.7, 30)}`
  };

  /* Sci-fi — a starship console: hexagons, HUD brackets, readouts */
  P.scifi = {
    sound: 'scifi', frame: 'hex', turn: 'scan',
    corner: `<g fill="none" stroke="${G}" stroke-linecap="square"><path d="M6 64 V6 H64" stroke-width="2.2"/><path d="M14 40 V14 H40" stroke-width=".9"/>
      <path d="M6 74 v6 M6 86 v4 M6 96 v2 M74 6 h6 M86 6 h4 M96 6 h2" stroke-width="2.2"/>
      <circle cx="28" cy="28" r="6" stroke-width="1"/><path d="M28 18 v5 M28 33 v5 M18 28 h5 M33 28 h5" stroke-width="1"/>
      <path d="M50 20 l6 -3.5 l6 3.5 v7 l-6 3.5 l-6 -3.5 z M20 50 l6 -3.5 l6 3.5 v7 l-6 3.5 l-6 -3.5 z" stroke-width=".9"/></g>
      <rect x="44" y="40" width="20" height="2" fill="${G}" opacity=".6"/><rect x="40" y="44" width="2" height="20" fill="${G}" opacity=".6"/>`,
    divider: `<g fill="none" stroke="${G}"><path d="M10 12 H136 M164 12 H290" stroke-width="1"/><path d="M150 3 l9 5 v9 l-9 5 l-9 -5 v-9 z" stroke-width="1.4"/></g>
      <path d="M150 8 l4 2.5 v4 l-4 2.5 l-4 -2.5 v-4 z" fill="${G}"/>
      <path d="M30 9 v6 M50 10 v4 M70 9 v6 M90 10 v4 M110 9 v6 M190 9 v6 M210 10 v4 M230 9 v6 M250 10 v4 M270 9 v6" stroke="${G}" stroke-width="1"/>`,
    emblem: `<g fill="none" stroke="${G}"><path d="M100 6 L182 53 V147 L100 194 L18 147 V53 Z" stroke-width="2.4"/><path d="M100 18 L172 59 V141 L100 182 L28 141 V59 Z" stroke-width=".8"/>
      <circle cx="100" cy="100" r="58" stroke-width="1" stroke-dasharray="14 6"/>
      <path d="M100 30 V46 M100 154 V170 M30 100 H46 M154 100 H170" stroke-width="2"/></g>
      <path fill="${G}" d="M96 6 h8 v6 h-8z M96 188 h8 v6 h-8z"/>${hawk(.82, 4)}`
  };

  /* Space — deep space: planets with rings, orbits and far stars */
  P.space = {
    sound: 'space', frame: 'orbit', turn: 'warp',
    corner: `<g fill="none" stroke="${G}"><path d="M4 112 V40 Q4 4 40 4 H112" stroke-width="1.4"/><path d="M16 104 A88 88 0 0 1 104 16" stroke-width=".8" stroke-dasharray="2 4"/>
      <ellipse cx="32" cy="32" rx="19" ry="5" transform="rotate(-35 32 32)" stroke-width="1.3"/></g>
      <circle cx="32" cy="32" r="10" fill="${G}"/><path d="M22 34 a10 10 0 0 0 20 -4" style="fill:var(--night)" opacity=".35"/>
      <path fill="${G}" d="${spark(72, 16, 4)} ${spark(16, 72, 4)} ${spark(58, 52, 2.5)} ${spark(96, 34, 2)} ${spark(34, 94, 2)}"/><circle cx="74" cy="34" r="1.3" fill="${G}"/><circle cx="46" cy="70" r="1.3" fill="${G}"/>`,
    divider: `<path d="M10 12 H128 M172 12 H290" stroke="${G}" stroke-width=".8" stroke-dasharray="1 3"/>
      <ellipse cx="150" cy="12" rx="20" ry="4.5" transform="rotate(-12 150 12)" fill="none" stroke="${G}" stroke-width="1.1"/><circle cx="150" cy="12" r="7" fill="${G}"/>
      <path fill="${G}" d="${spark(110, 12, 3)} ${spark(190, 12, 3)} ${spark(60, 12, 2)} ${spark(240, 12, 2)}"/>`,
    emblem: `<g fill="none" stroke="${G}"><circle cx="100" cy="100" r="92" stroke-width="1.2" stroke-dasharray="1 4"/>
      <ellipse cx="100" cy="100" rx="94" ry="30" transform="rotate(-22 100 100)" stroke-width="1.4"/><ellipse cx="100" cy="100" rx="80" ry="22" transform="rotate(28 100 100)" stroke-width=".8"/></g>
      <circle cx="100" cy="100" r="56" style="fill:var(--night)"/><circle cx="100" cy="100" r="56" fill="none" stroke="${G}" stroke-width="1.6"/>
      <circle cx="176" cy="66" r="6" fill="${G}"/><circle cx="28" cy="138" r="4" fill="${G}"/>
      <path fill="${G}" d="${spark(40, 40, 6)} ${spark(162, 164, 5)} ${spark(170, 26, 3)} ${spark(24, 170, 3)}"/>${hawk(.62, 6)}`
  };

  /* Western — the frontier: rope, nails, tooled leather and a sheriff's star */
  P.western = {
    sound: 'western', frame: 'poster', turn: 'dust',
    corner: `<g fill="none" stroke="${G}" stroke-linecap="round"><path d="M8 116 V8 H116" stroke-width="7" stroke-dasharray="3 2.2" opacity=".7"/><path d="M8 116 V8 H116" stroke-width=".8"/>
      <path d="M22 116 V22 H116" stroke-width="1.2"/>
      <path d="M34 60 c0 -16 10 -26 26 -26 c10 0 14 8 8 12 c-5 3 -10 -1 -7 -5 M34 60 c0 10 8 14 12 8 c3 -5 -1 -10 -5 -7" stroke-width="1.4"/></g>
      <circle cx="22" cy="22" r="6" fill="${G}"/><path d="M19 22 h6 M22 19 v6" stroke-width="1" style="stroke:var(--night)"/>
      <path fill="${G}" d="${star5(86, 22, 6, 2.6)} ${star5(22, 86, 6, 2.6)}"/>`,
    divider: `<path d="M10 12 H126 M174 12 H290" stroke="${G}" stroke-width="5" stroke-dasharray="2.5 2" opacity=".65"/><path d="M10 12 H126 M174 12 H290" stroke="${G}" stroke-width=".6"/>
      <circle cx="150" cy="12" r="11" fill="none" stroke="${G}" stroke-width="1.2"/><path fill="${G}" d="${star5(150, 12.5, 9, 3.8)}"/>`,
    emblem: (() => { let balls = ''; for (let i = 0; i < 6; i++) { const a = (i * 60 - 90) * Math.PI / 180; balls += `<circle cx="${(100 + 90 * Math.cos(a)).toFixed(1)}" cy="${(100 + 90 * Math.sin(a)).toFixed(1)}" r="8"/>`; }
      return `<path d="${starN(100, 100, 6, 86, 50)}" fill="${G}"/><g fill="${G}">${balls}</g>
      <circle cx="100" cy="100" r="50" style="fill:var(--night)"/><circle cx="100" cy="100" r="50" fill="none" stroke="${G}" stroke-width="2"/><circle cx="100" cy="100" r="44" fill="none" stroke="${G}" stroke-width=".8" stroke-dasharray="2 3"/>${hawk(.5, 4)}`; })()
  };

  /* Fantasy — elven night: knotwork, runes, crystals and arcane light */
  P.fantasy = {
    sound: 'magic', frame: 'crystal', turn: 'stars',
    corner: `<g fill="none" stroke="${G}" stroke-linecap="round"><path d="M4 116 V26 Q4 4 26 4 H116" stroke-width="1.8"/><path d="M12 116 V32 Q12 12 32 12 H116" stroke-width=".7"/>
      <path d="M22 22 C40 10 54 30 40 40 C26 50 12 36 22 22 Z" stroke-width="1.3"/><path d="M40 40 C56 52 70 44 84 30 C92 22 102 20 112 22" stroke-width="1.1"/>
      <path d="M40 40 C52 56 44 70 30 84 C22 92 20 102 22 112" stroke-width="1.1"/><path d="M62 8 v7 M68 8 l4 7 M77 8 v7 l4 -4 M8 62 h7 M8 68 l7 4 M8 77 h7 l-4 4" stroke-width="1"/></g>
      <path d="M31 22 l5 9 l-5 9 l-5 -9z" fill="${G}"/><path fill="${G}" d="${spark(96, 24, 3.5)} ${spark(24, 96, 3.5)} ${spark(64, 50, 2.5)} ${spark(50, 64, 2.5)}"/>`,
    divider: `<g fill="none" stroke="${G}" stroke-width="1"><path d="M10 12 q15 -8 30 0 t30 0 t30 0 t30 0"/><path d="M10 12 q15 8 30 0 t30 0 t30 0 t30 0"/>
      <path d="M290 12 q-15 -8 -30 0 t-30 0 t-30 0 t-30 0"/><path d="M290 12 q-15 8 -30 0 t-30 0 t-30 0 t-30 0"/></g>
      <path d="M150 0 l7 12 l-7 12 l-7 -12z" fill="${G}"/><path d="M150 4 l3 8 l-3 8 l-3 -8z" style="fill:var(--night)" opacity=".5"/><path fill="${G}" d="${spark(134, 6, 2.5)} ${spark(166, 18, 2.5)}"/>`,
    emblem: (() => { let r = ''; for (let i = 0; i < 24; i++) { const k = i % 4, d = k === 0 ? 'M100 13 v10 M100 17 l4 -4' : k === 1 ? 'M98 13 l4 10 M102 13 l-4 10' : k === 2 ? 'M100 13 v10 M100 15 l4 3 l-4 3' : 'M98 13 v10 M102 13 v10 M98 18 h4';
        r += `<path transform="rotate(${i * 15} 100 100)" d="${d}"/>`; }
      return `<g fill="none" stroke="${G}"><circle cx="100" cy="100" r="94" stroke-width="1.8"/><circle cx="100" cy="100" r="78" stroke-width="1"/><g stroke-width="1.3">${r}</g></g>
      ${[0, 90, 180, 270].map((a) => `<path transform="rotate(${a} 100 100)" d="M100 0 l7 12 l-7 12 l-7 -12z" fill="${G}"/>`).join('')}
      <circle cx="100" cy="100" r="62" fill="none" stroke="${G}" stroke-width=".7" stroke-dasharray="1 4"/>${hawk(.78, 4)}`; })()
  };

  /* Modern — clean and flat: thin lines, a dot, a bold ring */
  P.modern = {
    sound: 'modern', frame: 'squircle', turn: 'gilt',
    corner: `<path d="M4 64 V12 Q4 4 12 4 H64" fill="none" stroke="${G}" stroke-width="2.2" stroke-linecap="round"/><path d="M14 30 V20 Q14 14 20 14 H30" fill="none" stroke="${G}" stroke-width="1" stroke-linecap="round" opacity=".6"/><circle cx="26" cy="26" r="2.6" fill="${G}"/>`,
    divider: `<path d="M70 12 H136 M164 12 H230" stroke="${G}" stroke-width="1.2" stroke-linecap="round"/><circle cx="150" cy="12" r="3.2" fill="${G}"/>`,
    emblem: `<circle cx="100" cy="100" r="86" fill="none" stroke="${G}" stroke-width="7"/><circle cx="100" cy="100" r="74" fill="none" stroke="${G}" stroke-width="1" opacity=".5"/>${hawk(.92, 4)}`
  };

  /* Medieval — a castle: iron straps, rivets, a sword and a heater shield */
  P.medieval = {
    sound: 'medieval', frame: 'shield', turn: 'torch',
    corner: `<path d="M4 116 V4 H116" fill="none" stroke="${G}" stroke-width=".8"/>
      <path d="M8 8 H66 L80 13 L66 18 H18 V66 L13 80 L8 66 Z" fill="${G}" opacity=".9"/>
      <g style="fill:var(--night)"><circle cx="13" cy="13" r="2.6"/><circle cx="40" cy="13" r="2"/><circle cx="60" cy="13" r="2"/><circle cx="13" cy="40" r="2"/><circle cx="13" cy="60" r="2"/></g>
      <g fill="${G}"><circle cx="96" cy="13" r="2.4"/><circle cx="13" cy="96" r="2.4"/></g>${FLEUR(34, 36, .9)}`,
    divider: `<path d="M70 10 H250 L264 12 L250 14 H70 Z" fill="${G}"/><path d="M76 12 H236" stroke="var(--night)" style="stroke:var(--night)" stroke-width="1"/>
      <path d="M62 1 C60 6 60 18 62 23 H68 C66 18 66 6 68 1 Z" fill="${G}"/><path d="M38 10 H62 V14 H38 Z" fill="${G}"/>
      <path d="M42 10 l2 4 M47 10 l2 4 M52 10 l2 4 M57 10 l2 4" stroke="var(--night)" style="stroke:var(--night)" stroke-width=".8"/><circle cx="34" cy="12" r="4.5" fill="${G}"/>`,
    emblem: `<g fill="${G}"><path transform="rotate(-40 100 100)" d="M97 6 H103 V170 L100 178 L97 170 Z M86 150 H114 V155 H86 Z M97 155 H103 V172 H97 Z"/><path transform="rotate(40 100 100)" d="M97 6 H103 V170 L100 178 L97 170 Z M86 150 H114 V155 H86 Z M97 155 H103 V172 H97 Z"/></g>
      <path d="M48 38 H152 V94 C152 140 128 166 100 184 C72 166 48 140 48 94 Z" style="fill:var(--night)"/>
      <path d="M48 38 H152 V94 C152 140 128 166 100 184 C72 166 48 140 48 94 Z" fill="none" stroke="${G}" stroke-width="3"/>
      <path d="M56 46 H144 V94 C144 134 124 156 100 172 C76 156 56 134 56 94 Z" fill="none" stroke="${G}" stroke-width="1"/>${hawk(.62, 12)}`
  };

  /* Devil — hellfire: horns, spikes, flames and an inverted pentagram */
  P.devil = {
    sound: 'hell', frame: 'horns', turn: 'embers',
    corner: `<g fill="none" stroke="${G}"><path d="M4 116 V20 L20 4 H116" stroke-width="2.2"/><path d="M12 116 V26 L26 12 H116" stroke-width=".8"/></g>
      <path d="M18 18 C22 40 40 54 66 52 C46 44 36 32 34 12 Z" fill="${G}"/>
      <path fill="${G}" d="M50 12 l4 8 l4 -8z M72 12 l4 8 l4 -8z M94 12 l4 8 l4 -8z M12 76 l8 4 l-8 4z M12 98 l8 4 l-8 4z"/>
      <path fill="${G}" opacity=".85" d="M28 92 c-7 -9 -1 -16 2 -22 c2 7 9 9 5 18 c4 -2 7 -7 7 -11 c5 9 0 18 -7 20 c-4 0 -9 -2 -7 -5z"/>`,
    divider: (() => { const pts = [0, 1, 2, 3, 4].map((k) => { const a = (90 + k * 72) * Math.PI / 180; return [150 + 10 * Math.cos(a), 12 + 10 * Math.sin(a)]; }), o = [0, 2, 4, 1, 3, 0].map((k) => pts[k].map((v) => v.toFixed(1)).join(' ')).join(' L');
      return `<g fill="none" stroke="${G}"><path d="M10 12 H134 M166 12 H290" stroke-width="1.1"/><circle cx="150" cy="12" r="11" stroke-width="1.2"/><path d="M${o}" stroke-width="1"/></g>
      <path fill="${G}" d="M30 12 l4 -5 l4 5 l-4 5z M262 12 l4 -5 l4 5 l-4 5z M120 12 l-6 -4 v8z M180 12 l6 -4 v8z"/>`; })(),
    emblem: (() => { const pts = [0, 1, 2, 3, 4].map((k) => { const a = (90 + k * 72) * Math.PI / 180; return [100 + 80 * Math.cos(a), 104 + 80 * Math.sin(a)]; }), o = [0, 2, 4, 1, 3, 0].map((k) => pts[k].map((v) => v.toFixed(1)).join(' ')).join(' L');
      return `<path d="M50 34 C30 26 22 8 30 -4 C34 14 46 22 62 24 Z M150 34 C170 26 178 8 170 -4 C166 14 154 22 138 24 Z" fill="${G}"/>
      <g fill="none" stroke="${G}"><circle cx="100" cy="104" r="88" stroke-width="2.4"/><circle cx="100" cy="104" r="80" stroke-width=".8"/><path d="M${o}" stroke-width="1.6"/></g>
      <text x="100" y="186" text-anchor="middle" font-size="15" fill="${G}" style="font-family:var(--display, var(--serif));letter-spacing:.2em">666</text>${hawk(.56, 8)}`; })()
  };

  /* ---------- 0.7.11: Sakura, Mermaid, Tactical, Nordic, Pirate and Terminal ---------- */
  const PT = (x, y, r, a) => (x + r * Math.cos(a * Math.PI / 180)).toFixed(1) + ' ' + (y + r * Math.sin(a * Math.PI / 180)).toFixed(1);
  // a cherry blossom: five petals with a notch at each tip
  const SAKURA = (x, y, r, rot = 0) => { let d = ''; for (let i = 0; i < 5; i++) { const c = rot - 90 + i * 72;
      d += `M${x} ${y}C${PT(x, y, r * .7, c - 42)} ${PT(x, y, r * 1.06, c - 22)} ${PT(x, y, r, c - 9)}L${PT(x, y, r * .78, c)}L${PT(x, y, r, c + 9)}C${PT(x, y, r * 1.06, c + 22)} ${PT(x, y, r * .7, c + 42)} ${x} ${y}Z`; }
    return `<path d="${d}" fill="${G}"/><circle cx="${x}" cy="${y}" r="${(r * .2).toFixed(1)}" style="fill:var(--night)" opacity=".55"/>`; };
  // a scallop shell (about 28 wide), its ridges cut in
  const SHELL = (x, y, k = 1, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})"><path d="M0 12L-11 2C-14 -4 -11 -11 -5 -12.5C-2.5 -14.5 2.5 -14.5 5 -12.5C11 -11 14 -4 11 2Z" fill="${G}"/>
    <path d="M0 11L-8 -9M0 11L-3 -12.5M0 11L3 -12.5M0 11L8 -9M0 11L-11.5 -2M0 11L11.5 -2" style="stroke:var(--night)" stroke-width=".9" opacity=".55"/><path d="M-4 12h8l-1.5 3h-5z" fill="${G}"/></g>`;
  // skull and crossbones
  const SKULL = (x, y, k = 1) => { const bone = (a) => `<g transform="rotate(${a})"><rect x="-17" y="-1.8" width="34" height="3.6" rx="1.8"/><circle cx="-17.5" cy="-2.3" r="2.6"/><circle cx="-17.5" cy="2.3" r="2.6"/><circle cx="17.5" cy="-2.3" r="2.6"/><circle cx="17.5" cy="2.3" r="2.6"/></g>`;
    return `<g transform="translate(${x} ${y}) scale(${k})"><g fill="${G}" transform="translate(0 4)">${bone(32)}${bone(-32)}</g><path d="M0 -15C9 -15 13 -9 13 -3C13 2 10 4 9 6V10H-9V6C-10 4 -13 2 -13 -3C-13 -9 -9 -15 0 -15Z" fill="${G}"/>
      <g style="fill:var(--night)"><ellipse cx="-5" cy="-3" rx="3.4" ry="3.8"/><ellipse cx="5" cy="-3" rx="3.4" ry="3.8"/><path d="M0 1L-1.8 4.6H1.8Z"/><rect x="-5.4" y="7" width="1.4" height="3"/><rect x="-1.7" y="7" width="1.4" height="3"/><rect x="2" y="7" width="1.4" height="3"/></g></g>`; };
  // a compass rose
  const COMPASS = (x, y, r) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="none" stroke="${G}" stroke-width="${(r / 14).toFixed(2)}"/>
    <path d="M0 ${-r * 1.3}L${r * .2} 0L0 ${r * 1.3}L${-r * .2} 0Z M${-r * 1.3} 0L0 ${r * .2}L${r * 1.3} 0L0 ${-r * .2}Z" fill="${G}"/>
    <path d="M${-r * .72} ${-r * .72}L${r * .12} ${-r * .12}L${r * .72} ${r * .72}L${-r * .12} ${r * .12}Z M${r * .72} ${-r * .72}L${r * .12} ${r * .12}L${-r * .72} ${r * .72}L${-r * .12} ${-r * .12}Z" fill="${G}" opacity=".5"/><circle r="${(r * .13).toFixed(1)}" style="fill:var(--night)"/></g>`;

  /* Sakura — a cherry tree at night: blossoms, falling petals and the moon */
  P.sakura = {
    sound: 'soft', frame: 'sakura', turn: 'petals',
    corner: `<g fill="none" stroke="${G}" stroke-linecap="round"><path d="M4 116 V24 Q4 4 24 4 H116" stroke-width="1.2"/><path d="M10 116 V28 Q10 10 28 10 H116" stroke-width=".6"/>
      <path d="M8 8 C26 20 40 36 50 58 C56 72 58 86 58 100" stroke-width="2.4"/><path d="M8 8 C30 14 52 22 72 36 C84 44 96 48 110 48" stroke-width="2"/>
      <path d="M38 34 C44 28 52 26 60 26" stroke-width="1.3"/><path d="M48 54 C40 60 36 68 34 78" stroke-width="1.3"/></g>
      ${SAKURA(60, 26, 9, 10)}${SAKURA(34, 80, 8, -14)}${SAKURA(110, 48, 7, 20)}${SAKURA(58, 100, 7.5, 6)}${SAKURA(24, 22, 6, 30)}
      <g fill="${G}" opacity=".8"><ellipse cx="88" cy="20" rx="3.4" ry="1.8" transform="rotate(30 88 20)"/><ellipse cx="20" cy="56" rx="3" ry="1.6" transform="rotate(-40 20 56)"/><ellipse cx="80" cy="70" rx="2.6" ry="1.4" transform="rotate(60 80 70)"/></g>
      <g fill="${G}"><circle cx="72" cy="36" r="2.2"/><circle cx="50" cy="58" r="2"/></g>`,
    divider: `<path d="M14 12 C60 6 100 16 130 12 M170 12 C200 16 240 6 286 12" fill="none" stroke="${G}" stroke-width="1.2" stroke-linecap="round"/>
      ${SAKURA(150, 12, 10, 0)}${SAKURA(124, 10, 4.5, 20)}${SAKURA(176, 10, 4.5, -20)}
      <g fill="${G}" opacity=".8"><ellipse cx="70" cy="9" rx="3" ry="1.5" transform="rotate(20 70 9)"/><ellipse cx="230" cy="9" rx="3" ry="1.5" transform="rotate(-20 230 9)"/></g><circle cx="14" cy="12" r="2" fill="${G}"/><circle cx="286" cy="12" r="2" fill="${G}"/>`,
    emblem: (() => { let ring = ''; for (let i = 0; i < 10; i++) { const a = (i * 36 - 90) * Math.PI / 180; ring += SAKURA(+(100 + 84 * Math.cos(a)).toFixed(1), +(100 + 84 * Math.sin(a)).toFixed(1), i % 2 ? 9 : 12.5, i * 17); }
      return `<g fill="none" stroke="${G}"><circle cx="100" cy="100" r="70" stroke-width="1.4"/><circle cx="100" cy="100" r="63" stroke-width=".6" stroke-dasharray="2 4"/></g>${ring}${hawk(.68, 4)}`; })()
  };

  /* Mermaid — a lagoon: waves, pearls, scallop shells and scales */
  P.mermaid = {
    sound: 'ocean', frame: 'shell', turn: 'bubbles',
    corner: `<g fill="none" stroke="${G}" stroke-linecap="round"><path d="M4 116 V30 Q4 4 30 4 H116" stroke-width="1.6"/><path d="M12 116 V34 Q12 12 34 12 H116" stroke-width=".7"/>
      <path d="M20 112 C20 96 30 92 38 98 C44 103 40 112 33 110" stroke-width="1.3"/><path d="M112 20 C96 20 92 30 98 38 C103 44 112 40 110 33" stroke-width="1.3"/>
      <path d="M22 74 q8 -8 16 0 t16 0 M74 22 q-8 8 0 16 t0 16" stroke-width="1"/></g>
      ${SHELL(34, 34, 1.25, -45)}
      <g fill="${G}"><circle cx="58" cy="20" r="3"/><circle cx="68" cy="19" r="2.2"/><circle cx="76" cy="18.5" r="1.6"/><circle cx="20" cy="58" r="3"/><circle cx="19" cy="68" r="2.2"/><circle cx="18.5" cy="76" r="1.6"/></g>
      <g fill="none" stroke="${G}" stroke-width=".8" opacity=".8"><circle cx="56" cy="46" r="3"/><circle cx="64" cy="54" r="1.8"/><circle cx="46" cy="58" r="2.4"/></g>`,
    divider: `<path d="M10 12 q10 -7 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 M170 12 q10 -7 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="${G}" stroke-width="1.1"/>
      ${SHELL(150, 12, .8, 0)}<g fill="${G}"><circle cx="128" cy="12" r="2.4"/><circle cx="172" cy="12" r="2.4"/></g>`,
    emblem: (() => { let pearls = ''; for (let i = 0; i < 24; i++) { const a = (i * 15) * Math.PI / 180; pearls += `<circle cx="${(100 + 88 * Math.cos(a)).toFixed(1)}" cy="${(100 + 88 * Math.sin(a)).toFixed(1)}" r="${i % 2 ? 2 : 3.2}"/>`; }
      let scales = ''; for (let r = 0; r < 3; r++) for (let i = 0; i < 10; i++) scales += `<path d="M${30 + i * 15 + (r % 2) * 7.5} ${148 + r * 9} a7.5 7.5 0 0 0 15 0"/>`;
      return `<g fill="${G}">${pearls}</g><g fill="none" stroke="${G}"><circle cx="100" cy="100" r="78" stroke-width="1.6"/><path d="M28 128 q12 -9 24 0 t24 0 t24 0 t24 0 t24 0 t24 0" stroke-width="1.2"/></g>
        <g fill="none" stroke="${G}" stroke-width=".9" opacity=".7" style="clip-path:circle(77px at 100px 100px)">${scales}</g>${SHELL(100, 36, 1.7, 0)}${hawk(.6, 8)}`; })()
  };

  /* Tactical — the field: stencil bars, a crosshair, map ticks and chevrons */
  P.tactical = {
    sound: 'metal', frame: 'tag', turn: 'radar',
    corner: `<g fill="none" stroke="${G}"><path d="M4 116 V4 H116" stroke-width="1"/><path d="M4 60 V4 H60" stroke-width="5" stroke-linejoin="miter"/>
      <circle cx="36" cy="36" r="13" stroke-width="1.4"/><circle cx="36" cy="36" r="4.5" stroke-width="1"/><path d="M36 16 V28 M36 44 V56 M16 36 H28 M44 36 H56" stroke-width="1.4"/>
      <path d="M70 12 V18 M80 12 V16 M90 12 V18 M100 12 V16 M110 12 V18 M12 70 H18 M12 80 H16 M12 90 H18 M12 100 H16 M12 110 H18" stroke-width="1"/></g>
      <path fill="${G}" d="M64 26 l8 6 l8 -6 v5 l-8 6 l-8 -6z M64 35 l8 6 l8 -6 v5 l-8 6 l-8 -6z"/>
      <path fill="${G}" opacity=".7" d="M24 66 h6 v18 h-6z M24 88 h6 v6 h-6z"/>`,
    divider: `<path d="M10 12 H124 M176 12 H290" stroke="${G}" stroke-width="1.2" stroke-dasharray="10 4"/>
      <circle cx="150" cy="12" r="10.5" fill="none" stroke="${G}" stroke-width="1.4"/><path fill="${G}" d="${star5(150, 12.8, 8, 3.2)}"/>
      <path fill="${G}" d="M127 7 l6 5 l-6 5 h-4 l6 -5 l-6 -5z M173 7 l-6 5 l6 5 h4 l-6 -5 l6 -5z"/>`,
    emblem: `<g fill="none" stroke="${G}"><circle cx="100" cy="100" r="91" stroke-width="5"/><circle cx="100" cy="100" r="81" stroke-width="1"/><circle cx="100" cy="100" r="60" stroke-width="1" stroke-dasharray="4 4"/>
      <path d="M100 2 V30 M100 170 V198 M2 100 H30 M170 100 H198" stroke-width="2"/></g>
      <g fill="${G}">${[45, 135, 225, 315].map((a) => `<path transform="rotate(${a} 100 100)" d="${star5(100, 22, 6, 2.4)}"/>`).join('')}</g>${hawk(.8, 4)}`
  };

  /* Nordic — calm and simple: pines, a low sun over the mountains, soft lines */
  P.nordic = {
    sound: 'forest', frame: 'pebble', turn: 'snow',
    corner: `<g fill="none" stroke="${G}" stroke-linecap="round"><path d="M4 92 V16 Q4 4 16 4 H92" stroke-width="1.4"/><path d="M14 42 V22 Q14 14 22 14 H42" stroke-width=".8"/></g>
      <g fill="${G}"><path d="M30 64 l9 -16 l9 16z M33 53 l6 -11 l6 11z M37.6 64 h2.8 v6 h-2.8z" opacity=".9"/><path d="M58 40 l7 -12 l7 12z M60.5 31.5 l4.5 -8 l4.5 8z M63.9 40 h2.2 v4.5 h-2.2z" opacity=".7"/></g>
      <circle cx="24" cy="24" r="2.4" fill="${G}"/><g fill="${G}" opacity=".6"><circle cx="82" cy="14" r="1.2"/><circle cx="14" cy="82" r="1.2"/></g>`,
    divider: `<path d="M20 18 H122 M178 18 H280" stroke="${G}" stroke-width="1" stroke-linecap="round"/>
      <path d="M122 18 L136 6 L144 13 L153 4 L165 15 L170 11 L178 18" fill="none" stroke="${G}" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="170" cy="4.5" r="2.2" fill="${G}"/>`,
    emblem: `<g fill="none" stroke="${G}"><circle cx="100" cy="100" r="90" stroke-width="2"/><circle cx="100" cy="100" r="80" stroke-width=".6"/></g>
      <path d="M32 150 L62 114 L80 132 L104 100 L134 138 L148 124 L170 150 Z" fill="${G}" opacity=".85"/><path d="M97 109 L104 100 L111 109 L107 106.5 L103.5 110.5 Z" style="fill:var(--night)" opacity=".55"/>
      <path d="M28 158 H172" stroke="${G}" stroke-width="1.4" stroke-linecap="round"/><circle cx="150" cy="70" r="9" fill="${G}" opacity=".5"/>${hawk(.56, -22)}`
  };

  /* Pirate — the high seas: rope, a compass rose, the black flag and a ship's wheel */
  P.pirate = {
    sound: 'ocean', frame: 'rope', turn: 'wave',
    corner: `<g fill="none" stroke="${G}" stroke-linecap="round"><path d="M8 116 V8 H116" stroke-width="6" stroke-dasharray="4 1.6" opacity=".75"/><path d="M8 116 V8 H116" stroke-width=".7"/><path d="M20 116 V20 H116" stroke-width="1"/></g>
      ${COMPASS(42, 42, 13)}<path d="M68 22 q8 6 16 0 t16 0 M22 68 q6 8 0 16 t0 16" fill="none" stroke="${G}" stroke-width="1.1"/>
      <g fill="${G}"><circle cx="106" cy="21" r="2.4"/><circle cx="21" cy="106" r="2.4"/></g>`,
    divider: `<path d="M10 12 H128 M172 12 H290" stroke="${G}" stroke-width="4.5" stroke-dasharray="3 1.4" opacity=".7"/><path d="M10 12 H128 M172 12 H290" stroke="${G}" stroke-width=".5"/>${SKULL(150, 11, .6)}`,
    emblem: (() => { let sp = ''; for (let i = 0; i < 8; i++) sp += `<g transform="rotate(${i * 45 + 22.5} 100 100)"><path d="M100 46 V10" stroke-width="5"/><circle cx="100" cy="8" r="5.5" fill="${G}"/></g>`;
      return `<g fill="none" stroke="${G}">${sp}<circle cx="100" cy="100" r="74" stroke-width="7"/><circle cx="100" cy="100" r="64" stroke-width="1.4"/><circle cx="100" cy="100" r="50" stroke-width="3"/></g>
        <circle cx="100" cy="100" r="47" style="fill:var(--night)"/>${hawk(.5, 4)}`; })()
  };

  /* Terminal — a green screen: brackets, a prompt, bits and scanlines */
  P.terminal = {
    sound: 'cyber', frame: 'bracket', turn: 'matrix',
    corner: `<g fill="none" stroke="${G}" stroke-linecap="square"><path d="M4 116 V4 H116" stroke-width="1"/><path d="M4 40 V4 H40" stroke-width="3"/><path d="M12 112 V12 H112" stroke-width=".6" stroke-dasharray="2 3"/>
      <path d="M22 24 L32 32 L22 40" stroke-width="2.4"/><path d="M36 41 H48" stroke-width="2.4"/></g>
      <g fill="${G}" opacity=".75"><rect x="60" y="20" width="3" height="6"/><rect x="66" y="20" width="6" height="6"/><rect x="75" y="20" width="3" height="6"/><rect x="81" y="20" width="3" height="6"/><rect x="87" y="20" width="6" height="6"/>
        <rect x="20" y="60" width="6" height="3"/><rect x="20" y="66" width="6" height="6"/><rect x="20" y="75" width="6" height="3"/><rect x="20" y="81" width="6" height="6"/></g>`,
    divider: `<path d="M10 12 H120 M180 12 H290" stroke="${G}" stroke-width="1" stroke-dasharray="1 3"/><path d="M128 5 L138 12 L128 19" fill="none" stroke="${G}" stroke-width="2.2"/><rect x="142" y="16" width="14" height="3" fill="${G}"/><rect x="160" y="5" width="7" height="14" fill="${G}" opacity=".85"/>`,
    emblem: (() => { let sl = ''; for (let y = 44; y < 158; y += 6) sl += `<path d="M30 ${y} H170"/>`;
      return `<rect x="14" y="20" width="172" height="146" rx="22" fill="none" stroke="${G}" stroke-width="3"/><rect x="25" y="31" width="150" height="124" rx="14" fill="none" stroke="${G}" stroke-width="1"/>
        <g stroke="${G}" stroke-width=".5" opacity=".3">${sl}</g><path d="M72 166 L64 186 H136 L128 166" fill="none" stroke="${G}" stroke-width="2"/>${hawk(.6, -8)}
        <path d="M40 132 l8 6 l-8 6" fill="none" stroke="${G}" stroke-width="2.2"/><rect x="54" y="141" width="12" height="3" fill="${G}"/>`; })()
  };

  /* ---------- each theme's typical fonts: [labels and buttons, text, big titles] — all bundled with the book ---------- */
  const SERIF = '"Palatino Linotype", "Book Antiqua", Georgia, serif', SANS = '"Segoe UI", sans-serif';
  const TYPE = {
    royal:     ['"TWB Cinzel Decorative", "TWB Cinzel", ' + SERIF, '"TWB Cormorant", ' + SERIF, '"TWB Cinzel Decorative", "TWB Cinzel", ' + SERIF],
    emerald:   ['"TWB Marcellus", ' + SERIF, '"TWB Cormorant", ' + SERIF, '"TWB Marcellus", ' + SERIF],
    cyberpunk: ['"TWB Orbitron", ' + SANS, '"TWB Rajdhani", "Bahnschrift", ' + SANS, '"TWB Orbitron", ' + SANS],
    rose:      ['"TWB Playfair", ' + SERIF, '"TWB Cormorant", ' + SERIF, '"TWB Great Vibes", "TWB Playfair", ' + SERIF],
    gunmetal:  ['"TWB Teko", "Bahnschrift SemiBold Condensed", ' + SANS, '"Bahnschrift", ' + SANS, '"TWB Black Ops One", "TWB Teko", ' + SANS],
    blossom:   ['"TWB Comfortaa", ' + SANS, '"TWB Quicksand", ' + SANS, '"TWB Pacifico", "TWB Comfortaa", ' + SANS],
    synthwave: ['"TWB Audiowide", ' + SANS, '"TWB Saira", ' + SANS, '"TWB Audiowide", ' + SANS],
    dracula:   ['"TWB Cinzel", ' + SERIF, '"TWB IM Fell", ' + SERIF, '"TWB Nosifer", "TWB Unifraktur", ' + SERIF],
    scifi:     ['"TWB Jura", "Bahnschrift", ' + SANS, '"TWB Jura", "TWB Exo 2", ' + SANS, '"TWB Oxanium Bold", ' + SANS],
    space:     ['"TWB Space Grotesk", ' + SANS, '"TWB Space Grotesk", ' + SANS, '"TWB Syncopate", "TWB Michroma", ' + SANS],
    western:   ['"TWB Special Elite", "Courier New", serif', '"Rockwell", "TWB Cormorant", ' + SERIF, '"TWB Rye", "Playbill", ' + SERIF],
    fantasy:   ['"TWB Cormorant Unicase", ' + SERIF, '"TWB Cormorant", ' + SERIF, '"TWB Cormorant Unicase", "TWB Uncial", ' + SERIF],
    modern:    ['"TWB Montserrat", ' + SANS, '"TWB Inter", ' + SANS, '"TWB Montserrat", ' + SANS],
    medieval:  ['"TWB IM Fell SC", ' + SERIF, '"TWB IM Fell", ' + SERIF, '"TWB MedievalSharp", ' + SERIF],
    devil:     ['"TWB Grenze", ' + SERIF, '"TWB Grenze", ' + SERIF, '"TWB Eater", "TWB Metal Mania", ' + SERIF],
    sakura:    ['"TWB Italiana", ' + SERIF, '"TWB Nunito", ' + SANS, '"TWB Dancing Script", "TWB Italiana", ' + SERIF],
    mermaid:   ['"TWB Josefin Sans", ' + SANS, '"TWB Nunito", ' + SANS, '"TWB Sacramento", "TWB Josefin Sans", ' + SANS],
    tactical:  ['"TWB Barlow Condensed", "Bahnschrift SemiBold Condensed", ' + SANS, '"TWB Barlow", "Bahnschrift", ' + SANS, '"TWB Stardos Stencil", "TWB Black Ops One", ' + SANS],
    nordic:    ['"TWB Work Sans", ' + SANS, '"TWB Work Sans", ' + SANS, '"TWB DM Serif Display", ' + SERIF],
    pirate:    ['"TWB Almendra", ' + SERIF, '"TWB Cormorant", ' + SERIF, '"TWB Pirata One", "TWB Almendra", ' + SERIF],
    terminal:  ['"TWB Share Tech Mono", Consolas, monospace', '"TWB Share Tech Mono", Consolas, monospace', '"TWB VT323", "TWB Share Tech Mono", monospace']
  };
  Object.keys(TYPE).forEach((k) => { if (P[k]) P[k].font = TYPE[k]; });

  /* ---------- the frame pieces (40 × 40): g = the theme's gold gradient, k = its night colour (cut-outs), a = its accent colour ---------- */
  const g = 'url(#g)', L = (d, w = 1.4) => `<path d="${d}" fill="none" stroke="${g}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`, Fp = (d, o = 1) => `<path d="${d}" fill="${g}" opacity="${o}"/>`;
  const K = (d) => `<path d="${d}" fill="var(--k)"/>`, A = (d, o = 1) => `<path d="${d}" fill="var(--a)" opacity="${o}"/>`, LA = (d, w = 1) => `<path d="${d}" fill="none" stroke="var(--a)" stroke-width="${w}" stroke-linecap="round"/>`;
  const flower = (cx, cy, r) => `<g fill="${g}">${[0, 72, 144, 216, 288].map((a) => `<circle cx="${(cx + r * Math.sin(a * Math.PI / 180)).toFixed(1)}" cy="${(cy - r * Math.cos(a * Math.PI / 180)).toFixed(1)}" r="${(r * .78).toFixed(1)}"/>`).join('')}</g><circle cx="${cx}" cy="${cy}" r="${(r * .45).toFixed(1)}" fill="var(--a)"/>`;
  const star = (cx, cy, r) => { let d = ''; for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * .42 : r; d += (i ? 'L' : 'M') + (cx + q * Math.cos(a)).toFixed(1) + ' ' + (cy + q * Math.sin(a)).toFixed(1); } return d + 'Z'; };
  const spark4 = (x, y, r) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;
  const fleur = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})" fill="${g}"><path d="M0 -7c-1.8 2.2-1.8 5 0 8c1.8-3 1.8-5.8 0-8z"/><path d="M-1 0c-1.4-2.6-4.6-2.6-4.6.2c0 1.5 1.5 2.2 2.8 1.4c-.9-.2-1.3-1.2-.6-1.8c.7-.5 1.7.1 2.4.2z"/><path d="M1 0c1.4-2.6 4.6-2.6 4.6.2c0 1.5-1.5 2.2-2.8 1.4c.9-.2 1.3-1.2.6-1.8c-.7-.5-1.7.1-2.4.2z"/><path d="M-3 1.6h6v1.2h-6z"/></g>`;
  const crown = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-7 4h14l1.2-8.5l-4 3.5l-4.2-6l-4.2 6l-4-3.5z" fill="${g}"/><path d="M-7 5.4h14v1.6h-14z" fill="${g}"/><g fill="var(--a)"><circle cx="0" cy="-7.6" r="1.3"/><circle cx="-8.2" cy="-5" r="1"/><circle cx="8.2" cy="-5" r="1"/></g><path d="M0 .4l1.4 1.6l-1.4 1.6l-1.4-1.6z" fill="var(--k)"/></g>`;
  const tongue = (x, h, w) => `M${x - w} 2C${x - w} ${2 + h * .45} ${x - w * .2} ${2 + h * .6} ${x} ${2 + h}C${x + w * .2} ${2 + h * .6} ${x + w} ${2 + h * .45} ${x + w} 2Z`;

  /* the corners (top left; mirrored for the other three) */
  const MINI = {
    royal:     L('M2 40V12Q2 2 12 2H40', 1.6) + L('M7 40V14Q7 7 14 7H40', .7) + crown(19, 18, .95) + Fp('M4.5 2.3l2.2 2.2l-2.2 2.2l-2.2-2.2z') + `<g fill="${g}"><circle cx="30" cy="4.5" r=".9"/><circle cx="4.5" cy="30" r=".9"/></g>`,
    emerald:   L('M2 38V12Q2 2 12 2H38', 1.4) + Fp('M8 8C12 2 20 2 24 8C20 14 12 14 8 8Z') + Fp('M8 8C2 12 2 20 8 24C14 20 14 12 8 8Z', .8),
    cyberpunk: L('M2 40V12L12 2H40', 1.8) + L('M6.5 40V14L14 6.5H40', .6) + Fp('M12 2H22L8 16V12Z') + LA('M11 26V19L19 11H27', .9) + `<g fill="var(--a)"><circle cx="27" cy="11" r="1.6"/><circle cx="11" cy="26" r="1.6"/></g>` + Fp('M30 9h6v1.6h-6z M9 30v6h1.6v-6z', .8),
    rose:      L('M2 40V14Q2 2 14 2H40', 1.2) + `<circle cx="13" cy="13" r="6" fill="${g}" opacity=".35"/>` + L('M13 13m-1.2 0a1.2 1.2 0 1 1 2.4 0a2.6 2.6 0 1 1-5.2 0a3.9 3.9 0 1 1 7.8 0', 1) + L('M18.5 12C24 12 28 7.5 34 8.5', .8) + L('M12 18.5C12 24 7.5 28 8.5 34', .8) + Fp('M25 9.3C27 6.6 30.5 6.8 31.6 8.8C29.4 10.4 26.8 10.6 25 9.3Z M9.3 25C6.6 27 6.8 30.5 8.8 31.6C10.4 29.4 10.6 26.8 9.3 25Z', .85),
    gunmetal:  Fp('M2 20V8L8 2H20L16 6H10L6 10V16Z') + L('M2 38V8L8 2H38', 1.4) + `<circle cx="11" cy="11" r="3" fill="${g}"/>`,
    blossom:   L('M3 40V16Q3 3 16 3H40', .8) + L('M4 38C7 26 14 15 32 6', 1.6) + flower(12, 13, 3.2) + flower(25, 8.5, 2.3) + `<g fill="${g}"><circle cx="7" cy="27" r="1.4"/><circle cx="33" cy="5" r="1.1"/></g>`,
    dracula:   L('M2 40V12Q2 2 12 2H40', 1.4) + L('M7 40V16C7 10 10 7 16 7H40', .6) + A('M12 2v7a1.9 1.9 0 1 0 3.8 0V2z M2 13h6.5a1.7 1.7 0 1 1 0 3.4H2z M22 2v3.4a1.4 1.4 0 1 0 2.8 0V2z') + Fp('M8 8l2-7l2 7z M8 8l-7 2l7 2z') + Fp('M26 13L27.5 11L28 13.5C30 12 33 11.5 35 13C33 13.5 32.5 15 33 16.5C31.5 15.5 30 15.8 29.5 17L27.5 16L25.5 17C25 15.8 23.5 15.5 22 16.5C22.5 15 22 13.5 20 13C22 11.5 25 12 27 13.5Z', .9),
    scifi:     L('M3 26V3H26', 2.2) + L('M8 32V10L10 8H32', .7) + L('M3 31v3 M31 3h3', 2.2) + L('M14 10l4.5 2.6v5.2L14 20.4l-4.5-2.6v-5.2z', 1) + `<circle cx="14" cy="15.2" r="1.6" fill="var(--a)"/><g fill="${g}"><circle cx="24" cy="12" r="1"/><circle cx="12" cy="24" r="1"/></g>` + A('M20 7h5v1.4h-5z', .9),
    space:     L('M2 36V18Q2 2 18 2H36', 1.2) + `<circle cx="12" cy="12" r="4.8" fill="${g}"/><ellipse cx="12" cy="12" rx="8.5" ry="2.2" transform="rotate(-25 12 12)" fill="none" stroke="var(--a)" stroke-width=".9"/>` + L('M4 24C8 14 15 7 25 4', .6) + Fp(spark4(29, 10, 3.2) + spark4(9, 29, 2.6)) + `<circle cx="22" cy="20" r=".8" fill="${g}"/>`,
    western:   L('M3 40V3H40', 4) + '<path d="M3 40V3H40" fill="none" stroke="var(--k)" stroke-width="1.2" stroke-dasharray="2 2"/>' + Fp(star(14, 14, 7)) + `<circle cx="14" cy="14" r="1.8" fill="var(--k)"/><g fill="${g}"><circle cx="26" cy="10" r="1.2"/><circle cx="10" cy="26" r="1.2"/></g>`,
    fantasy:   L('M2 40V12Q2 2 12 2H40', 1.3) + L('M15 15m-7.5 0a7.5 7.5 0 1 1 15 0a7.5 7.5 0 1 1-15 0', .9) + L('M15 15m-4.8 0a4.8 4.8 0 1 1 9.6 0a4.8 4.8 0 1 1-9.6 0', .5) + L('M15 8.5L20.6 18.2H9.4Z', .6)
      + `<circle cx="15" cy="15" r="3.2" fill="var(--a)" opacity=".3"/><circle cx="15" cy="15" r="1.4" fill="var(--a)"/>` + Fp(spark4(31, 7, 2.8) + spark4(7, 31, 2.8) + spark4(25, 24, 1.8)),
    modern:    L('M3 22V8Q3 3 8 3H22', 1.6) + `<circle cx="11" cy="11" r="1.8" fill="${g}"/>`,
    medieval:  Fp('M2 2H40V5H2Z M2 2V40H5V2Z', .9) + Fp('M2 2H22V22H2Z') + K('M10.5 7h3v9h-3z M7 11h10v1.6H7z') + `<g fill="var(--k)"><circle cx="5" cy="5" r=".9"/><circle cx="19" cy="5" r=".9"/><circle cx="5" cy="19" r=".9"/><circle cx="19" cy="19" r=".9"/></g>`
      + Fp('M24 5h5v4.5h-5z M33 5h5v4.5h-5z M5 24h4.5v5H5z M5 33h4.5v5H5z') + A('M25 13h8l-2 3l2 3h-8z', .95),
    devil:     L('M2 40V12L12 2H40', 1.6) + Fp('M8 8C10 18 18 24 30 22C20 19 15 13 15 4Z') + Fp(tongue(24, 12, 2.6) + tongue(33, 8, 2.2) + 'M2 24C6.5 24 7.6 27 12 26C7.6 28 6.5 31 2 31Z M2 33C5.5 33 6.5 35 10 34.5C6.5 36 5.5 38 2 38Z') + A(tongue(24, 7, 1.2) + tongue(33, 4.5, 1), .9),
    sakura:    L('M2 40V12Q2 2 12 2H40', 1) + L('M4 4C12 9 18 16 22 26', 1.6) + L('M4 4C14 6 24 9 34 15', 1.3) + flower(22, 27, 3.4) + flower(33, 15, 2.8) + flower(10, 8, 2.2),
    mermaid:   L('M2 40V14Q2 2 14 2H40', 1.2) + L('M8 34q4-5 8 0t8 0', .8) + L('M34 8q-5 4 0 8t0 8', .8) + `<g fill="${g}"><circle cx="11" cy="11" r="3"/><circle cx="19" cy="9" r="1.8"/><circle cx="9" cy="19" r="1.8"/></g>` + `<circle cx="11" cy="11" r="1" fill="var(--a)"/>`,
    tactical:  Fp('M2 2H22V6H6V22H2Z') + L('M2 40V2H40', .8) + L('M12 15h6M15 12v6', 1) + Fp('M26 9l3 2.5 3-2.5v2.2l-3 2.5-3-2.5z') + A('M9 28h3v6H9z', .9),
    nordic:    L('M2 34V10Q2 2 10 2H34', 1) + Fp('M10 22l5-9 5 9z M12 16.5l3-5.5 3 5.5z') + Fp('M20 12l3.5-6 3.5 6z', .7) + `<circle cx="8" cy="8" r="1.3" fill="var(--a)"/>`,
    pirate:    `<path d="M4 40V4H40" fill="none" stroke="${g}" stroke-width="3.5" stroke-dasharray="2.2 1" opacity=".8"/>` + L('M11 40V11H40', .7) + `<circle cx="11" cy="11" r="3" fill="${g}"/><circle cx="11" cy="11" r="1.1" fill="var(--a)"/>`,
    terminal:  Fp('M2 2H14V4.5H4.5V14H2Z') + L('M2 40V2H40', .6) + L('M9 12l4 3-4 3', 1.2) + Fp('M15 17h5v1.6h-5z') + `<g fill="${g}" opacity=".6"><rect x="24" y="4" width="2" height="3"/><rect x="28" y="4" width="3" height="3"/><rect x="4" y="24" width="3" height="2"/><rect x="4" y="28" width="3" height="3"/></g>`
  };
  /* the border lines between the corners (one 40 × 40 piece of the top edge, repeated along every side) */
  const EDGE = {
    royal:     L('M-2 2H42', 1.6) + L('M-2 7H42', .7) + fleur(20, 15, .75) + `<g fill="${g}"><circle cx="6" cy="4.5" r=".9"/><circle cx="13" cy="4.5" r=".9"/><circle cx="27" cy="4.5" r=".9"/><circle cx="34" cy="4.5" r=".9"/></g>`,
    emerald:   L('M-2 2H42', 1.4) + Fp('M13 6.5C16 3.5 22 3.5 25 6.5C22 9.5 16 9.5 13 6.5Z', .75) + L('M25 6.5H31', .6),
    cyberpunk: L('M-2 2H42', 1.8) + Fp('M3 5H13V7H3Z M15 5H18V7H15Z') + Fp('M24 5h3l-2 3h-3z M29 5h3l-2 3h-3z M34 5h3l-2 3h-3z', .9) + LA('M3 10.5H12 M20 10.5H22', .9),
    rose:      L('M-2 2H42', 1) + L('M0 3Q5 9 10 3T20 3T30 3T40 3', .8) + `<circle cx="20" cy="9" r="1.9" fill="${g}"/><g fill="${g}"><circle cx="10" cy="7.5" r=".9"/><circle cx="30" cy="7.5" r=".9"/></g>`,
    gunmetal:  L('M-2 2H42', 1.4) + Fp('M0 4H40V7.5H0Z', .35) + `<circle cx="20" cy="5.75" r="1.4" fill="${g}"/>`,
    blossom:   L('M-2 3H42', .9) + flower(20, 7.5, 1.7) + `<g fill="${g}"><circle cx="8" cy="4.6" r="1.1"/><circle cx="32" cy="4.6" r="1.1"/></g><ellipse cx="29" cy="11" rx="1.4" ry=".8" transform="rotate(30 29 11)" fill="${g}" opacity=".7"/>`,
    dracula:   L('M-2 2H42', 1.4) + A('M7 2v3.6a1.5 1.5 0 1 0 3 0V2z M21 2v7.2a1.8 1.8 0 1 0 3.6 0V2z M32 2v2a1.2 1.2 0 1 0 2.4 0V2z') + Fp('M14 2l1 3l1-3z M28 2l1 3l1-3z', .85),
    scifi:     L('M2 3h14 M22 3h6 M32 3h6', 1.8) + L('M5 6.5h11v4.5h-11z', .6) + `<circle cx="20" cy="8.5" r=".9" fill="${g}"/><g fill="var(--a)"><circle cx="26" cy="8.5" r=".9"/><circle cx="29.5" cy="8.5" r=".9" opacity=".5"/></g>` + L('M10 3v3.5', 1),
    space:     L('M-2 2H42', 1.1) + L('M0 9Q20 3 40 9', .5) + Fp(spark4(20, 9, 2.4)) + `<g fill="${g}"><circle cx="7" cy="6" r=".6"/><circle cx="32" cy="7" r=".8"/><circle cx="13" cy="11" r=".5"/></g>`,
    western:   L('M-2 3H42', 4) + '<path d="M-2 3H42" fill="none" stroke="var(--k)" stroke-width="1.2" stroke-dasharray="2 2"/>' + L('M0 10.5q2.5-2.5 5 0t5 0t5 0t5 0t5 0t5 0t5 0t5 0', 1.2),
    fantasy:   L('M-2 2H42', 1.3) + L('M7 6v7 M7 8l3-2 M7 10.5l3 2', .8) + L('M33 6v7 M30 6l6 7 M36 6l-6 7', .7) + `<circle cx="20" cy="8.5" r="3.6" fill="var(--a)" opacity=".25"/><circle cx="20" cy="8.5" r="1.6" fill="var(--a)"/>` + Fp(spark4(26, 6, 1.4) + spark4(14, 11, 1.2)),
    modern:    L('M-2 3H42', .9),
    medieval:  Fp('M-2 2H42V5H-2Z', .9) + Fp('M2 5h6v4.5h-6z M12 5h6v4.5h-6z M22 5h6v4.5h-6z M32 5h6v4.5h-6z') + K('M9.6 2.6h.8v2h-.8z M29.6 2.6h.8v2h-.8z'),
    devil:     L('M-2 2H42', 1.6) + Fp(tongue(6, 7, 2.2) + tongue(14, 11, 2.6) + tongue(22, 6, 2) + tongue(30, 12, 2.8) + tongue(37, 7, 2)) + A(tongue(14, 6, 1.1) + tongue(30, 7, 1.2) + tongue(6, 3.5, .9) + tongue(22, 3, .8) + tongue(37, 3.5, .9), .95),
    sakura:    L('M-2 3H42', .8) + flower(20, 6.5, 2) + `<g fill="${g}" opacity=".75"><ellipse cx="7" cy="6" rx="1.6" ry=".8" transform="rotate(30 7 6)"/><ellipse cx="33" cy="6" rx="1.6" ry=".8" transform="rotate(-30 33 6)"/></g>`,
    mermaid:   L('M-2 2H42', .9) + L('M0 6.5q5-4 10 0t10 0t10 0t10 0', .8) + `<circle cx="20" cy="10" r="1.5" fill="${g}"/>`,
    tactical:  L('M-2 2.5H42', 1) + Fp('M0 6h13v2.4H0z M20 6h13v2.4H20z'),
    nordic:    L('M-2 3H42', .8) + `<circle cx="20" cy="3" r="1.3" fill="${g}"/>`,
    pirate:    `<path d="M-2 4H42" stroke="${g}" stroke-width="3.5" stroke-dasharray="2.2 1" opacity=".8"/>` + L('M-2 10H42', .5),
    terminal:  `<path d="M-2 2H42" stroke="${g}" stroke-width=".8" stroke-dasharray="1 2"/>` + Fp('M18 5h4v2h-4z')
  };

  /* ---------- the scene behind the book (genre themes only; the plain colour themes keep a plain background) ---------- */
  const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const stars = (n, h, op, seed) => { const r = rnd(seed); let o = ''; for (let i = 0; i < n; i++) o += `<circle cx="${(r() * 1600).toFixed(0)}" cy="${(r() * h).toFixed(0)}" r="${(r() * 1.4 + .4).toFixed(1)}" opacity="${(r() * op + .15).toFixed(2)}"/>`; return `<g fill="#fff">${o}</g>`; };
  const SCENE = {
    cyberpunk: (C) => { const r = rnd(7); let b = '', w = ''; for (let x = -20; x < 1620;) { const bw = 50 + r() * 90, bh = 120 + r() * 330; b += `<rect x="${x.toFixed(0)}" y="${(600 - bh).toFixed(0)}" width="${bw.toFixed(0)}" height="${bh.toFixed(0)}"/>`;
        for (let wy = 600 - bh + 14; wy < 590; wy += 16) for (let wx = x + 8; wx < x + bw - 10; wx += 13) if (r() < .22) w += `<rect x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="6" height="4" fill="${r() < .5 ? C.accent : C.gold}" opacity="${(.25 + r() * .5).toFixed(2)}"/>`; x += bw + 4; }
      return `<ellipse cx="800" cy="600" rx="900" ry="260" fill="${C.accent}" opacity=".10"/><g fill="#000" opacity=".82">${b}</g>${w}<rect x="0" y="596" width="1600" height="4" fill="${C.gold}" opacity=".5"/>`; },
    synthwave: (C) => { let grid = ''; for (let i = -16; i <= 16; i++) grid += `<path d="M800 470 L${800 + i * 120} 600"/>`; for (let k = 0; k < 6; k++) { const y = 470 + Math.pow(k / 6, 1.8) * 130 + 4; grid += `<path d="M0 ${y.toFixed(0)} H1600"/>`; }
      let cut = ''; for (let k = 0; k < 6; k++) cut += `<rect x="560" y="${330 + k * 24}" width="480" height="${3 + k * 1.6}" fill="${C.black}"/>`;
      return `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.gold}"/><stop offset="1" stop-color="${C.accent2}"/></linearGradient></defs>${stars(60, 300, .5, 3)}
        <circle cx="800" cy="400" r="190" fill="url(#s)" opacity=".75"/>${cut}<path d="M0 470 L180 380 L320 440 L470 350 L640 470 Z M960 470 L1130 360 L1270 430 L1420 340 L1600 420 V470Z" fill="${C.purple}"/>
        <rect x="0" y="470" width="1600" height="130" fill="${C.black}"/><g stroke="${C.accent}" stroke-width="1.3" opacity=".55" fill="none">${grid}</g>`; },
    dracula: (C) => { let bats = ''; [[420, 130, 1], [490, 175, .7], [370, 210, .6], [560, 110, .5]].forEach(([x, y, k]) => { bats += `<path transform="translate(${x} ${y}) scale(${k * 1.6})" d="M0 0l3-4l1 3c4-3 9-3 12 0c-4 1-5 4-4 7c-3-2-6-1-7 1l-3-2l-3 2c-1-2-4-3-7-1c1-3 0-6-4-7c3-3 8-3 12 0l1-3z" fill="#000"/>`; });
      const tower = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/><path d="M${x - 6} ${y} L${x + w / 2} ${y - w * 1.4} L${x + w + 6} ${y}Z"/>`;
      return `${stars(50, 300, .4, 11)}<circle cx="330" cy="150" r="72" fill="#efe3d2" opacity=".85"/><circle cx="330" cy="150" r="120" fill="#efe3d2" opacity=".06"/>${bats}
        <g fill="#000" opacity=".92"><path d="M0 600 V520 C200 470 420 430 600 440 C760 450 900 500 1100 470 C1300 440 1450 500 1600 480 V600Z"/><g transform="translate(640 20)">${tower(560, 300, 50, 160)}${tower(630, 250, 40, 210)}${tower(690, 320, 60, 140)}${tower(770, 280, 36, 180)}<rect x="540" y="380" width="300" height="80"/></g></g>
        <g fill="${C.gold}" opacity=".75" transform="translate(640 20)"><rect x="645" y="300" width="8" height="14"/><rect x="580" y="350" width="7" height="12"/><rect x="712" y="360" width="8" height="13"/><rect x="783" y="330" width="7" height="12"/></g>`; },
    scifi: (C) => `${stars(110, 600, .6, 21)}<circle cx="800" cy="1560" r="1080" fill="${C.violet}" opacity=".35"/><circle cx="800" cy="1560" r="1080" fill="none" stroke="${C.accent}" stroke-width="2" opacity=".5"/>
      <ellipse cx="800" cy="520" rx="760" ry="40" fill="none" stroke="${C.accent}" stroke-width="1" opacity=".25"/><g fill="none" stroke="${C.accent}" opacity=".35"><circle cx="1320" cy="140" r="38" stroke-width="1.4"/><circle cx="1320" cy="140" r="56" stroke-width=".8" stroke-dasharray="4 6"/><path d="M1220 140 H1420 M1320 60 V220" stroke-width=".6"/></g>`,
    space: (C) => `<defs><radialGradient id="p" cx=".35" cy=".35"><stop offset="0" stop-color="${C.gold}"/><stop offset=".6" stop-color="${C.violet}"/><stop offset="1" stop-color="${C.black}"/></radialGradient><radialGradient id="n"><stop offset="0" stop-color="${C.accent}" stop-opacity=".35"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="380" cy="200" rx="420" ry="180" fill="url(#n)"/>${stars(180, 600, .75, 5)}<circle cx="1260" cy="190" r="95" fill="url(#p)"/>
      <ellipse cx="1260" cy="190" rx="170" ry="34" transform="rotate(-18 1260 190)" fill="none" stroke="${C.gold}" stroke-width="4" opacity=".6"/><circle cx="1080" cy="380" r="16" fill="${C.purple}" opacity=".9"/>`,
    western: (C) => { const cac = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M-6 0 V-70 a6 6 0 0 1 12 0 V0Z M-6 -30 H-18 V-50 a5 5 0 0 1 10 0 V-38 H-6Z M6 -40 H18 V-58 a5 5 0 0 1 10 0 V-30 H6Z"/>`;
      return `<circle cx="800" cy="430" r="170" fill="${C.accent}" opacity=".35"/><circle cx="800" cy="430" r="260" fill="${C.gold}" opacity=".06"/>
        <path d="M0 600 V470 H140 L170 400 H330 L360 470 H600 V600Z M1000 600 V460 L1040 380 H1250 L1280 450 H1440 L1460 410 H1600 V600Z" fill="${C.purple}" opacity=".9"/>
        <path d="M0 600 V520 C300 500 600 540 900 520 S1400 510 1600 530 V600Z" fill="#000" opacity=".8"/><g fill="#000" opacity=".9">${cac(240, 560, 1.2)}${cac(1340, 555, 1)}${cac(1460, 575, .7)}</g>`; },
    fantasy: (C) => { const spire = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/><path d="M${x - 3} ${y} L${x + w / 2} ${y - w * 2.6} L${x + w + 3} ${y}Z"/>`;
      return `${stars(120, 420, .7, 9)}<path d="M300 110 a60 60 0 1 0 50 95 a48 48 0 1 1 -50 -95z" fill="#f6efd8" opacity=".85"/>
        <path d="M0 600 V430 L160 300 L300 400 L460 250 L620 410 L760 330 L900 420 L1060 280 L1240 420 L1400 320 L1600 430 V600Z" fill="${C.purple}" opacity=".85"/>
        <g fill="${C.night}"><g transform="translate(470 0)">${spire(760, 300, 22, 200)}${spire(800, 250, 30, 250)}${spire(846, 310, 20, 190)}<rect x="740" y="420" width="140" height="80"/></g><path d="M0 600 V500 C300 470 520 520 800 500 S1300 470 1600 510 V600Z"/></g>
        <g fill="${C.accent}" opacity=".8" transform="translate(470 0)"><rect x="812" y="300" width="6" height="10"/><rect x="770" y="350" width="5" height="9"/><rect x="852" y="360" width="5" height="9"/></g>`; },
    medieval: (C) => { let cren = ''; for (let x = 0; x < 1600; x += 40) cren += `<rect x="${x}" y="452" width="24" height="20"/>`;
      const tower = (x) => { let c = ''; for (let k = 0; k < 4; k++) c += `<rect x="${x - 8 + k * 30}" y="300" width="18" height="18"/>`; return `<rect x="${x}" y="318" width="100" height="282"/>${c}<rect x="${x + 44}" y="250" width="3" height="52"/><path d="M${x + 47} 252 h34 l-8 10 l8 10 h-34z" fill="${C.accent}"/>`; };
      return `<circle cx="300" cy="140" r="54" fill="#f2e6c8" opacity=".18"/><g fill="#000" opacity=".85">${cren}<rect x="0" y="470" width="1600" height="130"/>${tower(180)}${tower(1320)}</g>
        <g fill="${C.gold}"><circle cx="420" cy="500" r="5" opacity=".9"/><circle cx="420" cy="500" r="26" opacity=".12"/><circle cx="1180" cy="500" r="5" opacity=".9"/><circle cx="1180" cy="500" r="26" opacity=".12"/></g>`; },
    devil: (C) => { const r = rnd(13); let em = ''; for (let i = 0; i < 70; i++) em += `<circle cx="${(r() * 1600).toFixed(0)}" cy="${(250 + r() * 320).toFixed(0)}" r="${(r() * 1.8 + .5).toFixed(1)}" opacity="${(r() * .6 + .2).toFixed(2)}"/>`;
      let fl = 'M0 600 V520'; for (let x = 0; x <= 1600; x += 80) { const h = 40 + r() * 110; fl += ` Q${x + 20} ${520 - h} ${x + 40} ${540 - h * .3} T${x + 80} 520`; } fl += ' V600Z';
      return `<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.goldHi}"/><stop offset=".5" stop-color="${C.gold}"/><stop offset="1" stop-color="${C.violet}"/></linearGradient></defs>
        <ellipse cx="800" cy="610" rx="900" ry="200" fill="${C.accent}" opacity=".16"/><path d="${fl}" fill="url(#f)" opacity=".55"/><g fill="${C.goldHi}">${em}</g>
        <path d="M0 600 V560 L120 520 L200 560 L340 500 L430 560 L600 540 L760 580 L900 530 L1060 570 L1200 510 L1320 560 L1460 520 L1600 560 V600Z" fill="#000"/>`; },
    modern: (C) => `<g fill="none" stroke="${C.accent}"><circle cx="1350" cy="120" r="260" stroke-width="1" opacity=".18"/><circle cx="1350" cy="120" r="190" stroke-width="1" opacity=".1"/><circle cx="160" cy="560" r="220" stroke-width="1" opacity=".12"/></g>
      <circle cx="1350" cy="120" r="140" fill="${C.accent}" opacity=".07"/><path d="M0 420 L1600 260" stroke="${C.gold}" stroke-width="1" opacity=".08"/>`
  };

  /* the inner symbol of the chapter icons: a second colour of the theme, so each icon stands apart from its frame */
  const ICON = { royal: '#e9c8ff', emerald: '#9ff0c4', cyberpunk: '#00e5ff', rose: '#ffc2dc', gunmetal: '#f0a46a', blossom: '#ffb3dc', synthwave: '#36f9f6', dracula: '#ff4d6a',
    scifi: '#a8f0e6', space: '#d9c8ff', western: '#f0b27a', fantasy: '#f5d6e8', modern: '#8fb6ff', medieval: '#e4d2a8', devil: '#ffc46b',
    sakura: '#ffd0e0', mermaid: '#ffc2d2', tactical: '#ff9a5a', nordic: '#b8d8be', pirate: '#ff8a7a', terminal: '#7ff0ff' };

  let frameKey = '';
  /* a frame is drawn once into a small picture, as sharp as this screen shows it. As a drawing it was made anew,
     blur and all, for every repeat along every edge of every box: that is what made the pages stutter. */
  function bake(name, u, key) {
    const r = document.documentElement.style; r.setProperty(name, u);
    const im = new Image(); im.src = u.slice(5, -2);
    im.decode().then(() => {
      if (key !== frameKey) return;                        // another theme was chosen meanwhile
      const c = document.createElement('canvas'); c.width = c.height = Math.round(132 * Math.max(1, devicePixelRatio));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      r.setProperty(name, `url("${c.toDataURL('image/png')}")`);
    }).catch(() => {});                                    // the drawing stays
  }
  function frames(t) {
    const cs = getComputedStyle(document.documentElement), v = (n, d) => cs.getPropertyValue(n).trim() || d;
    const c = [1, 2, 3, 4].map((i) => v('--orn' + i, '#d4a640')), k = v('--night', '#100818');
    const C = { gold: v('--gold', '#d4a640'), goldHi: v('--gold-hi', '#f3d98b'), accent: v('--accent', '#b77be8'), violet: v('--violet', '#6a2fb5'), purple: v('--purple', '#3a1466'), night: k, black: v('--black', '#000'), accent2: c[2] };
    const key = t + c.join() + JSON.stringify(C) + devicePixelRatio; if (key === frameKey) return; frameKey = key;
    const fix = (x) => x.replace(/var\(--k\)/g, k).replace(/var\(--a\)/g, C.accent), corner = fix(MINI[t] || MINI.royal), edge = fix(EDGE[t] || EDGE.royal);
    const head = `<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="40" y2="40"><stop offset="0" stop-color="${c[0]}"/><stop offset=".45" stop-color="${c[1]}"/><stop offset=".7" stop-color="${c[2]}"/><stop offset="1" stop-color="${c[3]}"/></linearGradient>`
      // soft frames: the ornaments get a gentle glow and slightly softened edges, so nothing looks sharp or spiky
      + `<filter id="soft" filterUnits="userSpaceOnUse" x="-10" y="-10" width="140" height="140" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="b"/><feComponentTransfer in="b" result="glow"><feFuncA type="linear" slope=".55"/></feComponentTransfer><feGaussianBlur in="SourceGraphic" stdDeviation=".28" result="s"/><feMerge><feMergeNode in="glow"/><feMergeNode in="s"/></feMerge></filter></defs>`;
    const soft = (b) => `<g filter="url(#soft)" opacity=".86">${b}</g>`;
    const url = (body, vb) => 'url("data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg"${vb === '0 0 120 120' ? ' width="120" height="120"' : ''} viewBox="${vb}" preserveAspectRatio="${vb === '0 0 1600 600' ? 'xMidYMax slice' : 'none'}">${body}</svg>`) + '")';
    // one 120 × 120 picture: 4 corners + 4 edges; CSS border-image keeps the corners and repeats the edges along each side
    const E = (tf) => `<g transform="${tf}"><svg width="40" height="40" viewBox="0 0 40 40" overflow="hidden">${edge}</svg></g>`;
    const edges = E('translate(40 0)') + E('translate(40 120) scale(1 -1)') + E('translate(0 40) matrix(0 1 1 0 0 0)') + E('translate(120 40) matrix(0 1 -1 0 0 0)');
    const corners = [['', 0, 0], ['translate(120 0) scale(-1 1)'], ['translate(0 120) scale(1 -1)'], ['translate(120 120) scale(-1 -1)']].map(([tf]) => `<g transform="${tf}">${corner}</g>`).join('');
    const r = document.documentElement.style;
    bake('--frb', url(head + soft(edges + corners), '0 0 120 120'), key);
    bake('--frb-e', url(head + soft(edges), '0 0 120 120'), key);
    r.setProperty('--scene', (window.TwbScenes && TwbScenes[t] || SCENE[t]) ? url((window.TwbScenes && TwbScenes[t] || SCENE[t])(C), '0 0 1600 600') : 'none');
    r.setProperty('--ci-col', ICON[t] || C.goldHi);
  }
  const DEFAULT = 'royal';
  const pack = (t) => P[t] || P[DEFAULT];

  /* ---------- the seal: The Windows Book's logo ----------
     rings with THE WINDOWS BOOK along the top and stars beneath. The standard theme (Royal) has the logo itself inside —
     eight petals, eight rays with a ring at the end, and the open book in the middle; every other theme puts its own
     emblem inside the same seal, and the words take the theme's own font. */
  const f1 = (n) => +n.toFixed(2);
  const STAR4 = (x, y, r) => `M${x} ${y - r} Q${x} ${y} ${x + r * .55} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r * .55} ${y} Q${x} ${y} ${x} ${y - r} Z`;
  const BOOK = 'M87.4 94.4 Q93.8 91.4 100 96.2 Q106.2 91.4 112.6 94.4 V105.6 Q106.2 103 100 107.6 Q93.8 103 87.4 105.6 Z';
  const FLOWER = (() => {
    let g = '';
    for (let i = 0; i < 8; i++) {
      const a = i * 45, diag = i % 2 === 1, w = diag ? 10.5 : 7.2, r1 = 18.2, r2 = diag ? 61 : 58.8, m = (r1 + r2) / 2;
      // a petal (a lens with a line down its middle), drawn pointing right, then turned
      g += `<g transform="rotate(${a} 100 100)"><path d="M${100 + r1} 100 Q${100 + m} ${100 - w * 2} ${100 + r2} 100 Q${100 + m} ${100 + w * 2} ${100 + r1} 100 Z" stroke-width="1.15"/>`
        + `<path d="M${100 + r1 + 5} 100 H${100 + r2 - 7}" stroke-width="1.3" stroke-linecap="round"/></g>`;
      const ra = (a + 22.5) * Math.PI / 180, c = Math.cos(ra), sn = Math.sin(ra);
      g += `<path d="M${f1(100 + 19 * c)} ${f1(100 + 19 * sn)} L${f1(100 + 51 * c)} ${f1(100 + 51 * sn)}" stroke-width=".55"/><circle cx="${f1(100 + 54.8 * c)}" cy="${f1(100 + 54.8 * sn)}" r="3.7" stroke-width="1.05"/>`;
    }
    return `<g fill="none" stroke="${G}">${g}<circle cx="100" cy="100" r="17.2" stroke-width="1.15"/></g><path d="${BOOK}" fill="${G}"/>`;
  })();
  function seal(t, own) {
    const inner = t === DEFAULT ? FLOWER : `<g transform="translate(100 100) scale(.56) translate(-100 -100)">${own}</g>`;
    return `<defs><path id="seal-arc-${t}" d="M21.5 100 A78.5 78.5 0 0 1 178.5 100"/></defs>
      <g fill="none" stroke="${G}"><circle cx="100" cy="100" r="92" stroke-width="1.1"/><circle cx="100" cy="100" r="71.6" stroke-width="1.1"/><circle cx="100" cy="100" r="66.6" stroke-width=".45"/></g>
      <text fill="${G}" style="font-family:var(--serif);font-size:13.2px;letter-spacing:2.6px" text-anchor="middle"><textPath href="#seal-arc-${t}" startOffset="50%">THE WINDOWS BOOK</textPath></text>
      <path fill="${G}" d="${STAR4(100, 181.3, 5.6)} ${STAR4(66.8, 174.3, 3.2)} ${STAR4(133.2, 174.3, 3.2)} ${STAR4(39.8, 155, 2.3)} ${STAR4(160.2, 155, 2.3)}"/>
      ${inner}`;
  }

  /* ---------- putting a pack in the page ---------- */
  let defs = null, current = '';
  function sym(id, viewBox, html) {
    let s = defs.querySelector('#' + id);
    if (!s) { s = document.createElementNS('http://www.w3.org/2000/svg', 'symbol'); s.id = id; defs.appendChild(s); }
    s.setAttribute('viewBox', viewBox);
    s.innerHTML = html;
  }
  function icons() {
    Object.entries(ICONS).forEach(([n, d]) => sym(iconId(n), '0 0 24 24', `<path d="${d}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" style="stroke-width:var(--ci-sw,1.6)"/>`));
  }
  function apply(theme) {
    defs = defs || document.querySelector('svg > defs');
    if (!defs) return;
    if (!defs.querySelector('#ci-main')) icons();
    const t = P[theme] ? theme : DEFAULT;
    if (t === current) return;
    current = t;
    const p = pack(t);
    sym('corner', '0 0 120 120', p.corner);
    sym('divider', '0 0 300 24', p.divider);
    sym('emblem', '0 0 200 200', seal(t, p.emblem));
    sym('ci-frame', '0 0 32 32', FRAMES[p.frame] || FRAMES.circle);
    document.documentElement.dataset.twbTurn = p.turn || 'gilt';
    frames(t);
    if (window.HawkzyFx && window.HawkzyFx.pack) window.HawkzyFx.pack(p.sound || 'paper');
  }
  // the theme is set on <html data-twb-theme> by ⚙ Look (appsettings.js): follow it
  new MutationObserver(() => apply(document.documentElement.dataset.twbTheme)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-twb-theme'] });
  let frT = 0;
  addEventListener('resize', () => { clearTimeout(frT); frT = setTimeout(() => frames(current || DEFAULT), 200); });   // another screen or zoom
  new MutationObserver(() => { clearTimeout(frT); frT = setTimeout(() => frames(current || DEFAULT), 120); }).observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-twb-mode'] });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => apply(document.documentElement.dataset.twbTheme));
  else apply(document.documentElement.dataset.twbTheme);

  window.TwbThemes = Object.freeze({
    font: (t) => pack(t).font,
    sound: (t) => pack(t).sound,
    iconId, apply,
    has: (t) => !!P[t]
  });
})();
