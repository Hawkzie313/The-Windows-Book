/* =========================================================
   SETTINGS › WINDOWS LOOKS — a whole look for Windows itself:
   taskbar and Start colours, wallpaper, desktop and folder icons,
   mouse pointers, soft sounds, a frame around the window you use
   and lace along the taskbar. Everything is drawn here (no
   downloads) and can be put back as it was.
   Engine: looks.rs and frames.rs.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const api = () => window.hawkzy && window.hawkzy.looks;

  // hi: light · main: the colour itself · deep: its shade · soft: paper · rib: the ribbon · gold: lines · sky: wallpaper top and bottom
  // bar: taskbar and Start (three shades, dark enough for Windows' white text)
  const SETS = [
    { id: 'blossom', name: 'Cherry blossom', say: 'Pink petals, white lace and gold thread', motif: 'flower', hi: '#ffd3e2', main: '#f08bb0', deep: '#b8467a', soft: '#fff4f8', rib: '#e0558c', gold: '#d9a441', sky: ['#ffe9f1', '#f7b4cd'], light: ['#ffe3ee', '#fbc3d8', '#f5a3c3'], bar: ['#b94a7c', '#a23e6c', '#7f2c53'] },
    { id: 'ribbon', name: 'Bows and hearts', say: 'Strawberry milk with satin bows', motif: 'bow', hi: '#ffd9dc', main: '#f4808f', deep: '#b63a52', soft: '#fff7f3', rib: '#d93a5c', gold: '#e0a46a', sky: ['#fff3ec', '#fbbfc4'], light: ['#ffe4e4', '#fcc4c8', '#f8a2ab'], bar: ['#b83c55', '#a03148', '#7c2336'] },
    { id: 'lilac', name: 'Lilac dream', say: 'Lavender, butterflies and silver', motif: 'fly', hi: '#e8dafc', main: '#b48be0', deep: '#6d45a3', soft: '#faf6ff', rib: '#8f5fc9', gold: '#b7a7d6', sky: ['#f4ecff', '#cbaeee'], light: ['#f0e6fd', '#d9c3f5', '#c5a6ea'], bar: ['#7a51b0', '#69439b', '#4f3079'] },
    { id: 'rosegold', name: 'Rose gold', say: 'Warm roses on cream, with fine gold lines', motif: 'rose', hi: '#f8dccf', main: '#dd9a88', deep: '#96503f', soft: '#fffaf5', rib: '#b9604e', gold: '#cf9a52', sky: ['#fff6ee', '#eec3b2'], light: ['#fae5dc', '#f0c9bb', '#e6b1a0'], bar: ['#9d5444', '#874636', '#663226'] },
    { id: 'mermaid', name: 'Mermaid', say: 'Sea green, pearls and shells', motif: 'shell', hi: '#c9f3ec', main: '#57c1b5', deep: '#1d7a78', soft: '#f5fffc', rib: '#f08fb5', gold: '#dcb56a', sky: ['#e2fbf5', '#8fd6d2'], light: ['#daf6f1', '#aee6de', '#84d3ca'], bar: ['#1f7b78', '#196865', '#114d4c'] },
    { id: 'fairy', name: 'Midnight fairy', say: 'Dark plum with moon, stars and gold', motif: 'moon', dark: true, hi: '#cfb2f5', main: '#8e62c9', deep: '#3d2366', soft: '#2a1a45', rib: '#e58ac0', gold: '#f2cd74', sky: ['#1b1136', '#5a2f78'], light: ['#e0ccfa', '#c3a1ee', '#a67fdc'], bar: ['#4a2c78', '#3b2262', '#291647'] }
  ];
  const byId = (id) => SETS.find((s) => s.id === id) || SETS[0];

  /* ---------- drawing ---------- */
  const grad = (id, a, b, c, v) => `<linearGradient id="${id}" x1="0" y1="0" x2="${v ? 0 : .4}" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c || b}"/></linearGradient>`;
  const defs = (p) => `<defs>${grad('m', p.hi, p.main, p.main)}${grad('d', p.main, p.deep)}${grad('r', p.hi, p.rib)}${grad('g', '#fff3cf', p.gold, p.gold)}${grad('w', '#fff', p.dark ? '#e9dcfb' : p.soft, p.hi)}${grad('x', '#ffffff99', '#ffffff00', '#ffffff00', 1)}</defs>`;
  const doc = (p, inner, vb, w, h) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${w}" height="${h}">${defs(p)}${inner}</svg>`;
  const at = (x, y, s, r, g) => `<g transform="translate(${x} ${y}) scale(${s}) rotate(${r || 0})">${g}</g>`;
  // each is drawn around 0,0 and about 20 wide
  const M = {
    flower: () => [0, 72, 144, 216, 288].map((a) => `<path d="M0 0C-5.500-3-5-9.500-1.600-10.300L0-8.900l1.600-1.400C5-9.500 5.500-3 0 0z" fill="url(#m)" stroke="#fff" stroke-width=".5" transform="rotate(${a})"/>`).join('') + [0, 72, 144, 216, 288].map((a) => `<path d="M0 0V-4" stroke="url(#r)" stroke-width=".7" transform="rotate(${a + 36})"/><circle cx="0" cy="-4.500" r=".8" fill="url(#g)" transform="rotate(${a + 36})"/>`).join('') + '<circle r="1.500" fill="url(#g)"/>',
    bow: () => '<path d="M-1.500 2C-4 7-6.500 9-8 10l4.500-.4L-2 13C0 9 .5 5 0 2zM1.500 2C4 7 6.500 9 8 10l-4.500-.4L2 13C0 9-.5 5 0 2z" fill="url(#r)"/><path d="M0 0C-4-6.500-10-7.500-11-5s-1 7.500.5 9S-4 4 0 0zM0 0C4-6.500 10-7.500 11-5s1 7.500-.5 9S4 4 0 0z" fill="url(#r)" stroke="#fff" stroke-width=".6"/><path d="M-2.500-.6C-6-2.500-8-2.500-9.500-1.500M2.500-.6C6-2.500 8-2.500 9.500-1.500" stroke="#fff" stroke-opacity=".7" stroke-width=".8" fill="none" stroke-linecap="round"/><rect x="-2.300" y="-2.700" width="4.600" height="5.400" rx="2" fill="url(#g)"/>',
    heart: () => '<path d="M0 8C-11 .5-9-7-4.500-7-2-7-.5-5.500 0-4c.5-1.500 2-3 4.500-3C9-7 11 .5 0 8z" fill="url(#r)" stroke="#fff" stroke-width=".7"/><path d="M-6-2.500C-6-4.500-5-5.200-4-5.200" stroke="#fff" stroke-width="1.200" fill="none" stroke-linecap="round"/>',
    fly: () => '<path d="M0 0C-3-9-11-10-11-5S-5 1 0 1zM0 0C3-9 11-10 11-5S5 1 0 1z" fill="url(#m)" stroke="#fff" stroke-width=".6"/><path d="M0 1C-6 1-9 4-7.500 7.500S-1 7 0 2zM0 1C6 1 9 4 7.500 7.500S1 7 0 2z" fill="url(#r)" stroke="#fff" stroke-width=".6"/><circle cx="-7.500" cy="-5" r="1.200" fill="#fff" opacity=".8"/><circle cx="7.500" cy="-5" r="1.200" fill="#fff" opacity=".8"/><path d="M0-3.500V6M0-3.500c-1-2.500-2-3-3-3.300M0-3.500c1-2.500 2-3 3-3.300" stroke="url(#g)" stroke-width="1.300" fill="none" stroke-linecap="round"/>',
    rose: () => '<path d="M-7 5c-4 0-5 2-5 4 4 1 6-1 7-3zM7 5c4 0 5 2 5 4-4 1-6-1-7-3z" fill="#8fae7c"/><circle r="8.500" fill="url(#m)"/><path d="M-8-2C-4 4 4 4 8-2 8 5 4 8.500 0 8.500S-8 5-8-2z" fill="url(#r)" opacity=".75"/><path d="M-5-4.500C-1-9 5-6 4.500-1.500S-3 3-3-1 2-4 2-1" fill="none" stroke="#fff" stroke-width="1.100" stroke-linecap="round" opacity=".9"/><path d="M-8-1.500C-5 3.500 5 3.500 8-1.500" fill="none" stroke="#fff" stroke-width=".8" opacity=".7"/>',
    shell: () => '<path d="M0 8L-3 8.500-3.500 6.500C-9 3-11-2-9-5c2-2.500 4-1.500 4.500-1C-4-9-1.500-9.500 0-8.500 1.500-9.500 4-9 4.500-6c.5-.5 2.500-1.500 4.500 1 2 3 0 8-5.500 11.500L3 8.500z" fill="url(#r)" stroke="#fff" stroke-width=".7"/><path d="M0 7V-6M-1.500 6L-5-4M1.500 6L5-4M-2.500 6L-8-1.500M2.500 6L8-1.500" stroke="#fff" stroke-width=".7" opacity=".75"/><circle cy="7.500" r="2.200" fill="url(#w)"/>',
    moon: () => '<path d="M3-9A9.500 9.500 0 1 0 9 4 7.500 7.500 0 0 1 3-9z" fill="url(#g)"/><path d="M6-5l.9 2 2.100.3-1.500 1.500.4 2.200L6 0 4.100 1l.4-2.200L3-2.700 5.100-3z" fill="#fff"/>',
    star: () => '<path d="M0-8Q1-1 8 0 1 1 0 8-1 1-8 0-1-1 0-8z" fill="url(#g)"/>',
    pearl: () => '<circle r="6" fill="url(#w)"/><circle cx="-2" cy="-2.200" r="1.600" fill="#fff"/>'
  };
  // the book itself: two pages, a spine and a star of light
  M.book = () => '<path d="M-.400 8.500C-4 5.800-8 5.200-11.500 5.400V-6.600C-8-6.900-4-6.200-.400-3.600zM.400 8.500C4 5.800 8 5.200 11.500 5.400V-6.600C8-6.900 4-6.200.400-3.600z" fill="url(#w)" stroke="url(#g)" stroke-width="1.100" stroke-linejoin="round"/><path d="M-9-3.400C-7-3.500-4.500-3-2.600-1.800M-9-.300C-7-.400-4.500.100-2.600 1.300M9-3.400C7-3.500 4.500-3 2.600-1.800M9-.300C7-.400 4.500.100 2.600 1.300" stroke="url(#d)" stroke-width="1" stroke-linecap="round" fill="none" opacity=".7"/><path d="M0-11.500Q.700-7.200 5-6.500.700-5.800 0-1.500-.700-5.800-5-6.500-.700-7.200 0-11.500z" fill="url(#g)"/>';
  const mo = (p) => M[p.motif]();
  let bare = false;                                   // the book's own theme (wear.js): no lace, bows or hearts
  const lace = (x0, x1, y, n, d) => { if (bare) return ''; const w = (x1 - x0) / n; let s = `M${x0} ${y}`; for (let i = 0; i < n; i++) s += `q${w / 2} ${d * 2} ${w} 0`; let h = ''; for (let i = 0; i < n; i++) h += `<circle cx="${x0 + w * (i + .5)}" cy="${y + d * .42}" r="${Math.min(w, Math.abs(d)) * .17}" fill="#fff" fill-opacity=".01" stroke="#fff" stroke-width=".01"/>`; return `<path d="${s}z" fill="#fff" opacity=".95"/>${h}`; };

  /* ---------- icons (48 × 48) ---------- */
  const folder = (p, g, open) => `<path d="M4 12a4 4 0 0 1 4-4h10l4.500 5H40a4 4 0 0 1 4 4v4H4z" fill="url(#d)"/>${open ? '<path d="M7 15h34v10H7z" fill="#fff"/>' : ''}<path d="${open ? 'M2 20h44l-4 20a4 4 0 0 1-4 3H10a4 4 0 0 1-4-3z' : 'M4 18h40v21a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z'}" fill="url(#m)"/>
    ${lace(open ? 3 : 4, open ? 45 : 44, open ? 20 : 18, 10, 2.1)}<path d="M4 ${open ? 20 : 18}h40" stroke="url(#g)" stroke-width="1"/>${bare ? (open ? '<path d="M5 35.500l5.500 6.500M43 35.500l-5.500 6.500" stroke="url(#g)" stroke-width="1.600" stroke-linecap="round"/>' : '<path d="M5 35.500L12.500 42.500M43 35.500L35.500 42.500" stroke="url(#g)" stroke-width="1.600" stroke-linecap="round"/>') : ''}${at(24, g ? 32 : 31, g ? 1 : .82, 0, g || mo(p))}`;
  const gl = (d) => `<g fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round">${d}</g>`;
  const ICONS = {
    folder: (p) => folder(p), folderopen: (p) => folder(p, '', true),
    downloads: (p) => folder(p, gl('<path d="M0-7V4M-5-.5L0 4.500 5-.5M-6 8H6"/>')), documents: (p) => folder(p, gl('<path d="M-6-6H6M-6-.5H6M-6 5H2"/>')),
    pictures: (p) => folder(p, gl('<path d="M-8 6l5-7 4 5 2.500-3L8 6z"/><circle cx="4" cy="-5" r="1.500"/>')), music: (p) => folder(p, gl('<path d="M-4 5V-6L6-8V3"/><circle cx="-6" cy="5" r="2"/><circle cx="4" cy="3" r="2"/>')),
    videos: (p) => folder(p, gl('<path d="M-4-6.500L7 0-4 6.500z"/>')), desktop: (p) => folder(p, gl('<path d="M-8-6H8V4H-8zM0 4V8M-4 8H4"/>')),
    pc: (p) => `<rect x="3" y="5" width="42" height="29" rx="5" fill="url(#m)"/><rect x="6.500" y="8.500" width="35" height="22" rx="2.500" fill="${p.dark ? p.deep : p.soft}"/><path d="M6.500 27c8-7 13 1 20-4s11-3 15-1v6a2.500 2.500 0 0 1-2.500 2.500H9A2.500 2.500 0 0 1 6.500 28z" fill="url(#m)" opacity=".75"/>${at(24, 18.5, .78, 0, mo(p))}<path d="M20 34h8l1.500 6h-11z" fill="url(#d)"/><rect x="12" y="39.500" width="24" height="4" rx="2" fill="url(#g)"/>${at(42, 7, .5, 14, bow())}`,
    bin: (p) => `<path d="M9 14h30l-3 27a4 4 0 0 1-4 3.500H16a4 4 0 0 1-4-3.500z" fill="url(#m)"/><path d="M17 20l1.300 18M24 20v18M31 20l-1.300 18" stroke="#fff" stroke-width="1.800" stroke-linecap="round" opacity=".7"/>${lace(8, 40, 14, 8, 2.3)}<rect x="6.500" y="9" width="35" height="5.500" rx="2.700" fill="url(#g)"/>${at(24, 8, .7, 0, bow())}`,
    binfull: (p) => `<circle cx="15" cy="10" r="6" fill="url(#w)"/><circle cx="24" cy="7.500" r="6" fill="url(#m)"/><circle cx="33" cy="10" r="6" fill="url(#w)"/><path d="M9 14h30l-3 27a4 4 0 0 1-4 3.500H16a4 4 0 0 1-4-3.500z" fill="url(#m)"/><path d="M17 20l1.300 18M24 20v18M31 20l-1.300 18" stroke="#fff" stroke-width="1.800" stroke-linecap="round" opacity=".7"/>${lace(8, 40, 14, 8, 2.3)}<rect x="6.500" y="12" width="35" height="4" rx="2" fill="url(#g)"/>`,
    user: (p) => folder(p, '<circle cy="-4.500" r="4.200" fill="#fff"/><path d="M-8 8c0-5.500 3.500-7.500 8-7.500S8 2.500 8 8z" fill="#fff"/>'),
    network: (p) => `<circle cx="24" cy="24" r="20" fill="url(#m)"/><g fill="none" stroke="#fff" stroke-width="1.700"><ellipse cx="24" cy="24" rx="9" ry="20"/><path d="M5 18h38M5 30h38"/></g><circle cx="24" cy="24" r="20" fill="none" stroke="url(#g)" stroke-width="1.800"/>${at(36, 37, .85, 0, mo(p))}`,
    drive: (p) => `<rect x="4" y="9" width="40" height="30" rx="8" fill="url(#m)"/><rect x="8" y="13" width="32" height="15" rx="4.500" fill="${p.dark ? p.deep : p.soft}"/>${at(24, 20.5, .62, 0, mo(p))}<rect x="9" y="32" width="18" height="2.600" rx="1.300" fill="#fff"/><circle cx="37" cy="33.300" r="1.900" fill="url(#g)"/><rect x="4.600" y="9.600" width="38.800" height="28.800" rx="7.400" fill="none" stroke="url(#g)" stroke-width="1.200"/>`
  };

  /* ---------- mouse pointers (32 × 32; hot: the point that clicks) ---------- */
  const line = (d, p) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${p.deep}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${p.main}" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/>`;
  const ARROW = 'M2 2L3.500 21.500 8.700 17 12 24.500 15.800 22.800 12.500 15.500 19.500 14.500z';
  const arrow = (p) => `<path d="${ARROW}" fill="url(#m)" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="${ARROW}" fill="url(#m)" stroke="${p.deep}" stroke-width="1.300" stroke-linejoin="round"/>`;
  const both = (a) => `<g transform="rotate(${a} 16 16)">`;
  const bow = () => (bare ? '' : M.bow()), heart = () => (bare ? M.star() : M.heart());
  const CUR = {
    arrow: [[2 / 32, 2 / 32], (p) => arrow(p) + at(21.5, 23.5, .58, 0, bow())],
    hand: [[11 / 32, 3 / 32], (p) => { const d = 'M9 15V5a2.300 2.300 0 0 1 4.600 0v7.500a2.200 2.200 0 0 1 4.200 0 2.200 2.200 0 0 1 4.200.9 2.100 2.100 0 0 1 4 1V20c0 5-3 8.500-8 8.500-4 0-6-1.500-8-5L6.200 17.600C5.500 15.500 8 14.500 9 15z'; return `<path d="${d}" fill="none" stroke="#fff" stroke-width="3.400" stroke-linejoin="round"/><path d="${d}" fill="url(#w)" stroke="${p.deep}" stroke-width="1.400" stroke-linejoin="round"/><path d="M13.600 12.500V17M17.800 13.500V17M22 14.500V17.500" stroke="${p.deep}" stroke-width="1.200" stroke-linecap="round"/>${at(17, 23.5, .42, 0, heart())}`; }],
    wait: [[.5, .5], (p) => `<circle cx="16" cy="16" r="13" fill="url(#w)" stroke="${p.deep}" stroke-width="1.300"/><circle cx="16" cy="16" r="10.700" fill="none" stroke="url(#g)" stroke-width="1.200"/>${at(16, 16, .95, 0, mo(p))}`],
    busy: [[2 / 32, 2 / 32], (p) => arrow(p) + `<circle cx="23.500" cy="9" r="7" fill="url(#w)" stroke="${p.deep}" stroke-width="1"/>${at(23.5, 9, .5, 0, mo(p))}`],
    help: [[2 / 32, 2 / 32], (p) => arrow(p) + `<circle cx="24" cy="9" r="7" fill="url(#w)" stroke="${p.deep}" stroke-width="1"/><path d="M21.800 7.200c.2-3.600 4.800-3 4.400 0-.2 1.500-2.200 1.600-2.200 3.400" fill="none" stroke="${p.rib}" stroke-width="1.700" stroke-linecap="round"/><circle cx="24" cy="13" r="1" fill="${p.rib}"/>`],
    no: [[.5, .5], (p) => `<circle cx="16" cy="16" r="11.500" fill="#fff" fill-opacity=".75" stroke="#fff" stroke-width="6"/><circle cx="16" cy="16" r="11.500" fill="none" stroke="${p.rib}" stroke-width="3.400"/><path d="M8 8l16 16" stroke="${p.rib}" stroke-width="3.400"/>`],
    move: [[.5, .5], (p) => line('M16 4v24M4 16h24M12.500 7.500L16 4l3.500 3.500M12.500 24.500L16 28l3.500-3.500M7.500 12.500L4 16l3.500 3.500M24.500 12.500L28 16l-3.500 3.500', p)],
    ns: [[.5, .5], (p) => line('M16 4v24M11.500 8.500L16 4l4.500 4.500M11.500 23.500L16 28l4.500-4.500', p) + at(16, 16, .4, 0, heart())],
    we: [[.5, .5], (p) => `${both(90)}${line('M16 4v24M11.500 8.500L16 4l4.500 4.500M11.500 23.500L16 28l4.500-4.500', p)}</g>` + at(16, 16, .4, 0, heart())],
    nwse: [[.5, .5], (p) => `${both(-45)}${line('M16 4v24M11.500 8.500L16 4l4.500 4.500M11.500 23.500L16 28l4.500-4.500', p)}</g>` + at(16, 16, .4, 0, heart())],
    nesw: [[.5, .5], (p) => `${both(45)}${line('M16 4v24M11.500 8.500L16 4l4.500 4.500M11.500 23.500L16 28l4.500-4.500', p)}</g>` + at(16, 16, .4, 0, heart())]
  };

  /* ---------- the frame: 3 × 3 squares of 84; the window's edge lies 22 in from the outside ---------- */
  const side = (p, a) => `<g transform="rotate(${a} 126 126)"><rect x="83" y="16.500" width="86" height="5" fill="${p.gold}"/><rect x="83" y="17.700" width="86" height="1.200" fill="#fff" opacity=".6"/>${lace(84, 168, 16.5, 7, -4.2)}<g fill="url(#r)">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<circle cx="${90 + i * 12}" cy="14.300" r="1.300"/>`).join('')}</g></g>`;
  const corner = (p, a, up) => `<g transform="rotate(${a} 126 126)"><path d="M84.500 19H31Q19 19 19 31V84.500" fill="none" stroke="${p.gold}" stroke-width="5"/><path d="M84.500 18.300H30.500Q18.300 18.300 18.300 30.500V84.500" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.200"/>
      ${lace(36, 84, 16.5, 4, -4.2)}<g transform="matrix(0 1 1 0 0 0)">${lace(36, 84, 16.5, 4, -4.2)}</g>
      <g fill="url(#r)">${[42, 54, 66, 78].map((x) => `<circle cx="${x}" cy="14.300" r="1.300"/><circle cy="${x}" cx="14.300" r="1.300"/>`).join('')}</g>
      ${at(35, 11, .52, 0, M[p.motif === 'bow' ? 'heart' : p.motif === 'moon' ? 'star' : 'pearl']())}${at(11, 35, .52, 0, M[p.motif === 'bow' ? 'heart' : p.motif === 'moon' ? 'star' : 'pearl']())}${at(17, 17, 1.18, -a, up ? (p.motif === 'bow' ? M.bow() : mo(p)) : mo(p))}</g>`;
  const frameSvg = (p, px) => doc(p, [0, 90, 180, 270].map((a) => side(p, a)).join('') + [0, 90, 180, 270].map((a, i) => corner(p, a, i < 2)).join(''), '0 0 252 252', px, px);
  const trimSvg = (p, w, h) => doc(p, `${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${i * 20} 18.500q0-11 10-11t10 11z" fill="#fff" opacity=".95"/><circle cx="${i * 20 + 10}" cy="14" r="2.200" fill="url(#r)"/><circle cx="${i * 20 + 5}" cy="16" r="1" fill="url(#m)"/><circle cx="${i * 20 + 15}" cy="16" r="1" fill="url(#m)"/>`).join('')}<rect y="17.600" width="120" height="2.400" fill="url(#g)"/>${at(60, 9, .8, 0, mo(p))}${at(0, 12, .55, 0, M.pearl())}${at(120, 12, .55, 0, M.pearl())}`, '0 0 120 20', w, h);

  /* ---------- wallpaper ---------- */
  function wallSvg(p, w, h, small) {
    let seed = 7; for (const c of p.id) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
    const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const W = 1600, H = W * h / w, o = [], n = small ? .5 : 1;
    o.push(`<defs><linearGradient id="sky" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="${p.sky[0]}"/><stop offset="1" stop-color="${p.sky[1]}"/></linearGradient><radialGradient id="glow"><stop offset="0" stop-color="${p.dark ? p.main : '#fff'}" stop-opacity="${p.dark ? .55 : .9}"/><stop offset="1" stop-color="${p.dark ? p.main : '#fff'}" stop-opacity="0"/></radialGradient><symbol id="a" viewBox="-14 -14 28 28" overflow="visible">${mo(p)}</symbol><symbol id="b" viewBox="-14 -14 28 28" overflow="visible">${M[p.motif === 'moon' ? 'star' : p.motif === 'shell' ? 'pearl' : p.motif === 'bow' ? 'heart' : 'flower']()}</symbol></defs>`);
    o.push(`<rect width="${W}" height="${H}" fill="url(#sky)"/><ellipse cx="${W * .62}" cy="${H * .34}" rx="${W * .42}" ry="${H * .6}" fill="url(#glow)"/>`);
    for (let i = 0; i < 26 * n; i++) { const s = 20 + r() * 90; o.push(`<circle cx="${r() * W}" cy="${r() * H}" r="${s}" fill="${r() < .5 ? p.hi : '#fff'}" opacity="${(p.dark ? .03 : .10) + r() * .08}"/>`); }
    // soft hills or waves low down
    for (let i = 0; i < 3; i++) { const y = H * (.8 + i * .07); o.push(`<path d="M0 ${y}C${W * .2} ${y - 50 + i * 30} ${W * .35} ${y + 45} ${W * .55} ${y}S${W * .85} ${y - 55} ${W} ${y + 10}V${H}H0z" fill="${i % 2 ? p.main : p.hi}" opacity="${.28 + i * .12}"/>`); }
    // two branches from the top corners with what belongs to the look on them
    const use = (id, x, y, s, a, op) => `<use href="#${id}" x="-14" y="-14" width="28" height="28" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a | 0}) scale(${s.toFixed(2)})" opacity="${op || 1}"/>`;
    const bloom = [];
    const branch = (x, y, a, len, wd, d) => {
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len, bx = (x + x2) / 2 + (r() - .5) * len * .3, by = (y + y2) / 2 + (r() - .5) * len * .3;
      o.push(`<path d="M${x} ${y}Q${bx} ${by} ${x2} ${y2}" stroke="${p.dark ? p.gold : p.deep}" stroke-opacity="${p.dark ? .6 : .55}" stroke-width="${wd}" fill="none" stroke-linecap="round"/>`);
      for (let i = 0; i < 2 + d; i++) { const t = r(); bloom.push([x + (x2 - x) * t + (r() - .5) * 34, y + (y2 - y) * t + (r() - .5) * 34]); }
      if (d > 0) { branch(x2, y2, a + .25 + r() * .4, len * .72, wd * .66, d - 1); branch(x2, y2, a - .25 - r() * .4, len * .66, wd * .6, d - 1); } else bloom.push([x2, y2]);
    };
    branch(-20, H * .06, .28, W * .13, 9, 3); branch(W + 20, H * .1, Math.PI - .42, W * .11, 8, 3);
    bloom.forEach(([x, y]) => o.push(use(r() < .62 ? 'a' : 'b', x, y, 1.1 + r() * 1.5, r() * 360 * (p.motif === 'flower' || p.motif === 'rose' ? 1 : .12) - (p.motif === 'flower' ? 0 : 20), .95)));
    // and some in the air, small, so icons on the desktop stay easy to read
    for (let i = 0; i < 46 * n; i++) o.push(use(r() < .4 ? 'a' : 'b', r() * W, H * (.15 + r() * .85), .35 + r() * .6, r() * 360, .35 + r() * .4));
    if (p.dark) for (let i = 0; i < 160 * n; i++) o.push(`<circle cx="${r() * W}" cy="${r() * H * .85}" r="${.5 + r() * 1.4}" fill="#fff" opacity="${.3 + r() * .6}"/>`);
    return doc(p, o.join(''), `0 0 ${W} ${H}`, w, h);
  }

  const uri = (svg) => 'data:image/svg+xml,' + encodeURIComponent(svg);
  async function png(svg, w, h, jpg) {
    const i = new Image(); i.src = uri(svg); await i.decode();
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, w, h);
    return new Promise((ok, no) => c.toBlob((b) => { if (!b) return no(new Error('Couldn’t draw it')); const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1]); f.onerror = () => no(f.error); f.readAsDataURL(b); }, jpg ? 'image/jpeg' : 'image/png', jpg));
  }

  // as a picture of at most about 2 MB: the app takes no bigger messages from the page
  async function wallpaper(p, w, h) { let b = ''; for (const q of [.95, .9, .82, .7]) { b = await png(wallSvg(p, w, h), w, h, q); if (b.length < 1.9 * 1048576) break; } return b; }

  /* ---------- the page ---------- */
  const PARTS = [['colors', 'Taskbar, Start and window colours', 'Windows’ accent colour in every shade, on the taskbar, in Start and around your windows'], ['wallpaper', 'Wallpaper', 'Drawn at the size of your largest screen'],
    ['icons', 'Desktop and folder icons', 'This PC, Recycle Bin, Network, your drives, and Downloads, Documents, Pictures and the others'], ['folders', 'Every other folder too', 'All plain folders in File Explorer. Windows asks for admin rights, and Explorer has to restart to show it'],
    ['cursors', 'Mouse pointers', 'Eleven pointers in the same colours'], ['sounds', 'Soft sounds', 'Small bells in place of Windows’ own sounds'],
    ['frame', 'A frame around the window you use', 'Works on every program. It follows the window while the book runs, and stays away from games and films in full screen'], ['bar', 'Lace along the taskbar', 'A thin strip that lies over the bottom edge of maximised windows; clicks go through it. Shows while the book runs']];
  let pick = load('twb-looks-pick', 'blossom'), want = load('twb-looks-want', { colors: true, wallpaper: true, icons: true, folders: false, cursors: true, sounds: false, frame: true, bar: true }), opt = load('twb-looks-opt', { dark: null, titles: true, glass: true });
  let st = null, busy = '', res = {}, box = null;
  const dark = (p) => opt.dark == null ? !!p.dark : opt.dark;

  function desk(p) {
    const ic = ['pc', 'binfull', 'folder', 'downloads'].map((k) => `<span><img src="${uri(doc(p, ICONS[k](p), '0 0 48 48', 96, 96))}" alt=""><i>${{ pc: 'This PC', binfull: 'Bin', folder: 'Folder', downloads: 'Downloads' }[k]}</i></span>`).join('');
    const d = dark(p);
    return `<div class="lk-desk" style="--bar:${p.bar[0]};--bar2:${p.bar[1]};--win:${d ? '#2b2430' : '#fffafc'};--ink2:${d ? '#f3e9f5' : '#3b2a35'};--tit:${opt.titles ? p.main : d ? '#3a323f' : '#f3ecef'};--main:${p.main}">
      <img class="lk-wall" src="${uri(wallSvg(p, 960, 440, true))}" alt="The wallpaper of ${esc(p.name)}"><div class="lk-ics">${ic}</div>
      <div class="lk-win">${want.frame ? `<i class="lk-frame" style="border-image-source:url(&quot;${uri(frameSvg(p, 504))}&quot;)"></i>` : ''}<b><s></s>Pictures<em>— ▢ ✕</em></b><div>${['folder', 'pictures', 'music', 'videos', 'documents'].map((k) => `<img src="${uri(doc(p, ICONS[k](p), '0 0 48 48', 96, 96))}" alt="">`).join('')}</div></div>
      <div class="lk-bar">${want.bar ? `<i style="background-image:url(&quot;${uri(trimSvg(p, 240, 40))}&quot;)"></i>` : ''}<span class="lk-start">${'<u></u>'.repeat(4)}</span><span>Search</span><img src="${uri(doc(p, ICONS.folder(p), '0 0 48 48', 64, 64))}" alt=""></div>
      <img class="lk-cur" src="${uri(doc(p, CUR.arrow[1](p), '0 0 32 32', 64, 64))}" alt=""><img class="lk-cur two" src="${uri(doc(p, CUR.hand[1](p), '0 0 32 32', 64, 64))}" alt=""></div>`;
  }
  function paint() {
    if (!box || !box.isConnected) return;
    const p = byId(pick), on = (st && st.on) || {}, can = (st && st.can) || [], fr = (st && st.frame) || {}, any = can.length || fr.frame || fr.bar;
    const top = box.scrollTop;
    box.innerHTML = `<div class="lk">
      <div class="lk-sets" role="radiogroup" aria-label="Looks">${SETS.map((s) => `<button class="lk-set ${s.id === pick ? 'on' : ''}" role="radio" aria-checked="${s.id === pick}" data-lk="${s.id}"><img src="${uri(wallSvg(s, 240, 120, true))}" alt=""><b>${esc(s.name)}</b><small>${esc(s.say)}</small></button>`).join('')}</div>
      ${desk(p)}
      <section class="pane ws-sec"><div class="pane-head"><h3>What to change</h3></div><div class="pane-body lk-parts">
        ${PARTS.map(([k, n, d]) => { const now = k === 'frame' || k === 'bar' ? (fr[k] ? fr.set : '') : on[k]; return `<label class="lk-part"><input type="checkbox" data-lkp="${k}" ${want[k] ? 'checked' : ''}><span><b>${n}</b><small>${d}</small>${res[k] ? `<em class="${res[k] === true ? 'ok' : 'bad'}">${res[k] === true ? 'Done' : esc(res[k])}</em>` : now ? `<em>Now: ${esc(byId(now).name)}</em>` : ''}</span></label>`; }).join('')}
        <div class="lk-opts"><label><input type="checkbox" data-lko="dark" ${dark(p) ? 'checked' : ''}> Dark windows</label><label><input type="checkbox" data-lko="titles" ${opt.titles ? 'checked' : ''}> Colour on title bars</label><label><input type="checkbox" data-lko="glass" ${opt.glass ? 'checked' : ''}> See-through taskbar and Start</label></div>
        ${st && st.kind > 1 && want.wallpaper && !on.wallpaper ? `<p class="lk-note">You have ${st.kind === 2 ? 'a slideshow' : 'Windows spotlight'} as wallpaper now. Putting things back brings the picture back; ${st.kind === 2 ? 'the slideshow' : 'spotlight'} itself is turned on again under Personalization.</p>` : ''}
      </div></section>
      <div class="lk-go"><button class="gold-btn" data-lka="go" ${busy || !Object.values(want).some(Boolean) ? 'disabled' : ''}>${busy || `Put ${esc(p.name)} on Windows`}</button><button class="chip" data-lka="undo" ${busy || !any ? 'disabled' : ''}>Put Windows back as it was</button>${(res.folders === true || res.colors === true) ? '<button class="chip" data-lka="explorer" title="Closes and opens the taskbar and File Explorer. Programs stay open">Restart Explorer</button>' : ''}</div>
      <p class="lk-note">Only Windows’ own settings are used, and the book keeps what you had, so every part can go back. Icons inside Store apps, the Start menu’s layout and the taskbar’s own small symbols can’t be changed this way.</p></div>`;
    box.scrollTop = top;
  }
  async function put(p) {
    const a = api(), say = (t) => { busy = t; paint(); };
    if (want.icons || want.folders) {
      say('Drawing the icons…');
      for (const k of Object.keys(ICONS)) { const s = ICONS[k](p), l = []; for (const n of [16, 24, 32, 48, 64, 256]) l.push(await png(doc(p, s, '0 0 48 48', n, n), n, n)); await a.put(p.id, 'icon', k, l); }
    }
    if (want.cursors) { say('Drawing the pointers…'); for (const [k, [hot, f]] of Object.entries(CUR)) { const l = []; for (const n of [32, 48, 64, 96]) l.push(await png(doc(p, f(p), '0 0 32 32', n, n), n, n)); await a.put(p.id, 'cursor', k, l, hot); } }
    if (want.wallpaper) { say('Painting the wallpaper…'); const w = Math.min(5120, (st && st.w) || 1920), h = Math.round(w * ((st && st.h) || 1080) / ((st && st.w) || 1920)); await a.put(p.id, 'picture', 'wallpaper', [await wallpaper(p, w, h)]); }
    if (want.frame) await a.put(p.id, 'picture', 'frame', [await png(frameSvg(p, 756), 756, 756)]);
    if (want.bar) await a.put(p.id, 'picture', 'trim', [await png(trimSvg(p, 360, 60), 360, 60)]);
    say('Putting it on Windows…');
    const palette = [...p.light, p.main, ...p.bar, p.gold];
    const r = await a.apply(p.id, ['colors', 'wallpaper', 'cursors', 'icons', 'folders', 'sounds'].filter((k) => want[k]), { palette, dark: dark(p), titles: opt.titles, glass: opt.glass, bar: true });
    if (want.frame || want.bar) { try { await a.frame(p.id, !!want.frame, !!want.bar); if (want.frame) r.frame = true; if (want.bar) r.bar = true; } catch (e) { r.frame = String((e && e.message) || e); } }
    return r;
  }
  async function act(what) {
    if (busy) return;
    res = {};
    const a = api();
    if (!a) { res = { colors: 'This works in the Windows app' }; return paint(); }
    try {
      if (what === 'go') res = await put(byId(pick));
      if (what === 'undo') { busy = 'Putting it back…'; paint(); const r = await a.undo((st && st.can) || []); if (st && st.frame && (st.frame.frame || st.frame.bar)) await a.frame(st.frame.set || pick, false, false); Object.entries(r).forEach(([k, v]) => { if (v !== true) res[k] = v; }); if (window.TwbSoft && !Object.keys(res).length) window.TwbSoft.toast('Windows is as it was before'); if (r.folders === true) res.folders = true; }
      if (what === 'explorer') await a.explorer();
    } catch (e) { res.colors = String((e && e.message) || e); }
    busy = '';
    try { st = await a.state(); } catch {}
    paint();
  }
  // Settings shows this page for "Windows looks"
  async function open(el) {
    box = el;
    if (!box.dataset.lkOn) {
      box.dataset.lkOn = '1';
      box.addEventListener('click', (e) => { const s = e.target.closest('[data-lk]'), b = e.target.closest('[data-lka]'); if (s && !busy) { pick = s.dataset.lk; save('twb-looks-pick', pick); res = {}; paint(); } else if (b) act(b.dataset.lka); });
      box.addEventListener('change', (e) => { const t = e.target; if (t.dataset.lkp) { want[t.dataset.lkp] = t.checked; save('twb-looks-want', want); } else if (t.dataset.lko) { opt[t.dataset.lko] = t.checked; save('twb-looks-opt', opt); } else return; e.stopPropagation(); paint(); });
    }
    paint();
    if (api()) { try { st = await api().state(); } catch {} paint(); }
  }
  window.TwbLooks = { open, sets: SETS, test: { png, doc, ICONS, CUR, frameSvg, trimSvg, wallSvg, byId, wallpaper, uri, plain: (f) => { bare = true; try { return f(); } finally { bare = false; } } } };
})();
