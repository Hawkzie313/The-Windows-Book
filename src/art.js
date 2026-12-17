/* =========================================================
   THE WINDOWS BOOK — the painted icons
   One set for the chapters (menu), the Settings tiles and My files.
   Drawn with soft gradients in real-life colours; gold and accent parts
   follow the theme. Every icon is a <symbol> used by name, so a list of a
   thousand files draws the same picture once. Sharp at any size.
   ========================================================= */
(function () {
  const GR = {
    blue: ['#a5dcff', '#3f8ff0', '#1a4fae'], sky: ['#d4f4ff', '#6cc9f7', '#2a86c8'], teal: ['#a9fbe9', '#25c1a8', '#0c7469'], green: ['#c3f7a8', '#4fbf4b', '#1d7a33'],
    yellow: ['#fff6b0', '#ffd23e', '#e09a10'], orange: ['#ffdba3', '#ff9a3c', '#d8560f'], red: ['#ffb3a6', '#ee4b4b', '#a4152b'], pink: ['#ffd3ea', '#f77bb4', '#c02f78'],
    purple: ['#dcc4ff', '#9a63ee', '#5326ab'], steel: ['#f7fafd', '#b3bfcc', '#667483'], metal: ['#dfe5ec', '#7d8996', '#2f3842'], silver: ['#ffffff', '#dde4ec', '#a9b5c2'], dark: ['#66758a', '#333f50', '#151c27'],
    night: ['#2d4f8f', '#173062', '#0a1735'], screen: ['#6fd3ff', '#2b7fe0', '#3a3fb4'], paper: ['#ffffff', '#f1f4f8', '#cfd8e2'], brown: ['#e3b27c', '#a9713c', '#653a18']
  };
  const TH = { gold: ['--gold-hi', '--gold', '--gold-lo'], accent: ['--gold-hi', '--accent', '--violet'] };
  const grads = Object.entries(GR).map(([k, v]) => `<linearGradient id="ag-${k}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="${v[0]}"/><stop offset=".5" stop-color="${v[1]}"/><stop offset="1" stop-color="${v[2]}"/></linearGradient>`).join('')
    + Object.entries(TH).map(([k, v]) => `<linearGradient id="ag-${k}" x1="0" y1="0" x2=".35" y2="1">${v.map((x, i) => `<stop offset="${i * 0.5}" style="stop-color:var(${x})"/>`).join('')}</linearGradient>`).join('')
    + '<linearGradient id="ag-gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".65"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>';
  const f = (k) => (GR[k] || TH[k] || k === 'gloss' ? `url(#ag-${k})` : k);
  const op = (o) => (o ? ` opacity="${o}"` : '');
  const R = (x, y, w, h, r, k, o) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f(k)}"${op(o)}/>`;
  const C = (x, y, r, k, o) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f(k)}"${op(o)}/>`;
  const E = (x, y, a, b, k, o) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f(k)}"${op(o)}/>`;
  const P = (d, k, o) => `<path d="${d}" fill="${f(k)}"${op(o)}/>`;
  const L = (d, k, w, o) => `<path d="${d}" fill="none" stroke="${f(k)}" stroke-width="${w || 2}" stroke-linecap="round" stroke-linejoin="round"${op(o)}/>`;
  const T = (a, b) => `<g transform="${a}">${b}</g>`;
  const ring = (x, y, r, k, w) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${f(k)}" stroke-width="${w}"/>`;
  const each = (a, g) => a.map(g).join('');
  const gear = (cx, cy, r, k) => each([0, 1, 2, 3, 4, 5, 6, 7], (i) => `<rect x="${cx - r * .2}" y="${cy - r * 1.28}" width="${r * .4}" height="${r * .5}" rx="${r * .1}" fill="${f(k)}" transform="rotate(${i * 45} ${cx} ${cy})"/>`) + C(cx, cy, r, k) + C(cx, cy, r * .45, '#1b2230') + C(cx, cy, r * .26, 'steel');
  const spark = (x, y, r, k) => P(`M${x} ${y - r}Q${x + r * .16} ${y - r * .16} ${x + r} ${y}Q${x + r * .16} ${y + r * .16} ${x} ${y + r}Q${x - r * .16} ${y + r * .16} ${x - r} ${y}Q${x - r * .16} ${y - r * .16} ${x} ${y - r}z`, k);
  // a small friendly face, for the folders and drives that have no picture of their own
  const face = (x, y, s, k = 'rgba(70,35,10,.8)') => T(`translate(${x} ${y}) scale(${s})`, C(-4.5, 0, 1.35, k) + C(4.5, 0, 1.35, k) + L('M-2.4 2.6Q0 5 2.4 2.6', k, 1.3) + E(-7.4, 2.4, 1.6, 1, '#ff7f9c', '.55') + E(7.4, 2.4, 1.6, 1, '#ff7f9c', '.55'));
  const monitor = (inside) => R(4, 7, 40, 28, 3.5, 'dark') + R(6.5, 9.5, 35, 23, 2, 'screen') + (inside || '') + P('M6.5 9.5h35L20 32.5H6.5z', '#fff', '.1') + P('M20 35h8l1.5 6h-11z', 'steel') + R(14, 40, 20, 3, 1.5, 'silver');
  const back = 'M4 12.5a3.5 3.5 0 0 1 3.500-3.500h10.200a3 3 0 0 1 2.200 1l3 3.300H40a3.500 3.500 0 0 1 3.500 3.500V24H4z';
  const folder = (k, mark) => P(back, k) + P(back, '#000', '.22') + R(8, 14.5, 32, 12, 1.5, 'paper')
    + P('M3.200 20.800A2.500 2.500 0 0 1 5.700 18h36.600a2.500 2.500 0 0 1 2.500 2.800l-1.900 16.700a3 3 0 0 1-3 2.700H8.100a3 3 0 0 1-3-2.700z', k)
    + P('M3.200 20.800A2.500 2.500 0 0 1 5.700 18h36.600a2.500 2.500 0 0 1 2.500 2.800l-.5 4.200H3.700z', '#fff', '.24') + (mark || '');
  const page = (k, mark) => P('M10 5.500A2.500 2.500 0 0 1 12.500 3H29l10 10v29.500a2.500 2.500 0 0 1-2.500 2.500h-24a2.500 2.500 0 0 1-2.500-2.500z', 'paper')
    + L('M10.600 5.500A2 2 0 0 1 12.500 3.600H28.800l9.600 9.600v29.300a2 2 0 0 1-2 1.900H12.500a2 2 0 0 1-1.900-1.900z', k, 1.2) + P('M29 3l10 10h-7.500A2.500 2.500 0 0 1 29 10.500z', k) + (mark || '');
  const note = (x, y, s, k) => T(`translate(${x} ${y}) scale(${s})`, L('M6 18V4l12-3v14', k, 2.6) + P('M6 4l12-3v4L6 8z', k) + E(3, 18.5, 3.6, 2.8, k) + E(15, 15.5, 3.6, 2.8, k));
  const shieldOut = 'M24 3l17 6v13c0 11.500-7.200 18.800-17 23C14.200 40.800 7 33.500 7 22V9z', shieldIn = 'M24 6.400l14 5V22c0 9.600-5.800 15.900-14 19.500C15.800 37.900 10 31.600 10 22V11.400z';
  const bolt = 'M28 2L8 27h13l-3.500 19L40 19H26.500z', cal = [11, 18.5, 26, 33.5];

  const A = {
    /* ---- chapters ---- */
    main: R(5, 8, 38, 35, 5, 'silver') + P('M5 13a5 5 0 0 1 5-5h28a5 5 0 0 1 5 5v6H5z', 'red') + R(12, 4, 4, 9, 2, 'steel') + R(32, 4, 4, 9, 2, 'steel') + each(cal, (x) => R(x, 23, 4.5, 4.5, 1, '#9fb0c4'))
      + each(cal, (x, i) => R(x, 30.5, 4.5, 4.5, 1, i === 1 ? 'red' : '#9fb0c4')) + P('M5 13a5 5 0 0 1 5-5h28a5 5 0 0 1 5 5v1H5z', '#fff', '.25'),
    'pc-monitor': monitor(L('M8.5 23h6l3-7.500 5 13 4-9 2.500 3.500h10.500', '#8dffb0', 2.4)),
    gaming: P('M14 13h20c7 0 10.500 7 11.500 17.500C46.200 38 41 41 37 36.500L32.500 32h-17L11 36.500C7 41 1.800 38 2.500 30.500 3.500 20 7 13 14 13z', 'dark') + P('M14 13h20c5 0 8.200 3.500 10 9-6-4.500-34-4.500-40 0 1.800-5.500 5-9 10-9z', '#fff', '.22')
      + P('M12 19h4v3.500h3.500v4H16V30h-4v-3.500H8.500v-4H12z', 'silver') + C(34.5, 19.5, 2.4, 'yellow') + C(39, 24, 2.4, 'red') + C(30, 24, 2.4, 'blue') + C(34.5, 28.5, 2.4, 'green') + R(22, 18, 4, 2.5, 1.2, 'accent'),
    'gaming-tools': P('M24 3l18 10.500v21L24 45 6 34.500v-21z', 'accent') + P('M24 3l18 10.500L24 24 6 13.500z', '#fff', '.28') + P('M24 24l18-10.500v21L24 45z', '#000', '.22') + C(24, 13.5, 2.6, '#fff') + C(15, 24, 2.2, '#fff') + C(15, 33, 2.2, '#fff') + C(33, 22, 2.2, '#fff') + C(37, 29, 2.2, '#fff') + C(30, 35, 2.2, '#fff'),
    keybinds: R(2.5, 12, 43, 26, 5, 'dark') + R(2.5, 12, 43, 22.5, 5, '#4d5a6c') + each([0, 1, 2, 3, 4], (i) => R(6 + i * 7.4, 15, 6, 5.6, 1.4, i === 0 ? 'red' : 'silver')) + each([0, 1, 2, 3, 4], (i) => R(6 + i * 7.4, 21.8, 6, 5.6, 1.4, i === 2 ? 'gold' : 'silver'))
      + R(6, 28.6, 6, 4.6, 1.4, 'silver') + R(13.4, 28.6, 20.8, 4.6, 1.4, 'silver') + R(35.6, 28.6, 6, 4.6, 1.4, 'blue'),
    'handy-tools': T('rotate(45 24 24)', R(20.5, 15, 7, 30, 3.5, 'red') + R(22, 20, 2, 23, 1, '#fff', '.35') + P('M15 3v8l4 6h10l4-6V3l-4 1.500V10h-10V4.500z', 'steel')) + T('rotate(-45 24 24)', R(22.2, 2, 3.6, 22, 1.2, 'silver') + R(19.5, 23, 9, 22, 4, 'gold') + R(21.5, 25, 2, 18, 1, '#fff', '.4')),
    'my-files': folder('gold', R(14, 25, 20, 10, 2, '#fff', '.32') + L('M18 30h12', 'rgba(60,30,5,.6)', 2)),
    software: R(3, 7, 42, 34, 4, 'dark') + R(5, 14, 38, 25, 2, 'night') + P('M3 11a4 4 0 0 1 4-4h34a4 4 0 0 1 4 4v3H3z', 'silver') + C(8, 10.5, 1.5, 'red') + C(12.5, 10.5, 1.5, 'yellow') + C(17, 10.5, 1.5, 'green')
      + L('M17 20l-6 6.500 6 6.500M31 20l6 6.500-6 6.500', '#7fe0ff', 2.8) + L('M26.5 18.500l-5 16', 'gold', 2.6),
    hardware: each([14, 22.3, 30.6], (x) => R(x, 2, 3.4, 44, 1.2, 'gold') + R(2, x, 44, 3.4, 1.2, 'gold')) + R(8, 8, 32, 32, 4, 'green') + R(8, 8, 32, 14, 4, 'gloss', '.35') + R(14, 14, 20, 20, 2.5, 'steel') + R(16, 16, 16, 16, 1.5, 'silver') + L('M20 28v-8M24 28v-8M28 28v-8', '#5b6877', 2) + C(12, 36, 1.3, 'gold'),
    ai: R(9, 15, 30, 24, 8, 'silver') + R(12, 19, 24, 14, 6, 'night') + C(18.5, 25.5, 2.7, '#6ff3ff') + C(29.5, 25.5, 2.7, '#6ff3ff') + L('M21 29.500q3 2 6 0', '#6ff3ff', 1.6) + L('M24 15V8', '#b3bfcc', 2.5) + C(24, 6.5, 3.2, 'accent') + R(4.5, 22, 4, 10, 2, 'accent') + R(39.5, 22, 4, 10, 2, 'accent') + R(17, 40, 14, 4, 2, 'steel') + spark(40, 9, 5, 'gold'),
    'handy-links': T('rotate(-40 24 24)', `<rect x="1.500" y="16" width="26" height="16" rx="8" fill="none" stroke="${f('steel')}" stroke-width="5.500"/><rect x="20.500" y="16" width="26" height="16" rx="8" fill="none" stroke="${f('blue')}" stroke-width="5.500"/>` + L('M20.500 15h-11M39 15h-11', '#fff', 1.4, '.75')),
    settings: gear(20, 21, 13, 'steel') + gear(36.5, 36.5, 6.8, 'gold'),
    advanced: P(bolt, 'yellow') + P('M28 2L8 27h6L28.500 7z', '#fff', '.45') + L(bolt, '#b56a06', 1.2, '.7'),
    rainmeter: R(2, 8, 34, 25, 3, 'dark') + R(4.5, 10.5, 29, 20, 1.5, 'night') + L('M11.5 25.5a7.5 7.5 0 1 1 11-4.5', 'sky', 2.6) + L('M17 21l3.5-4', '#fff', 1.6, '.9') + C(17, 21, 1.6, '#fff') + L('M26 14h4.5M26 17.5h3', 'silver', 1.5, '.8') + P('M15 33h8l1.5 4.5h-11z', 'steel') + R(10, 37, 18, 2.6, 1.3, 'silver')
      + P('M37.5 15.5c4.6 6 7.6 10.3 7.6 14.2a7.6 7.6 0 0 1-15.2 0c0-3.9 3-8.2 7.6-14.2z', 'blue') + E(34.6, 29.5, 1.6, 3, '#fff', '.55'),
    remote: R(2, 7, 32, 22, 3, 'dark') + R(4.5, 9.5, 27, 17, 1.5, 'screen') + P('M14 29h8l1 5h-10z', 'steel') + R(9, 33.5, 18, 2.6, 1.3, 'silver') + R(29, 16, 16, 28, 3.5, 'dark') + R(31, 19.5, 12, 19, 1.5, 'teal') + C(37, 41.2, 1.4, 'silver') + L('M10 21a8 8 0 0 1 8-7M13 22.500a5 5 0 0 1 5-4.500', '#fff', 2, '.85') + C(18, 22, 1.7, '#fff'),
    notifications: P('M24 4c8.500 0 13 6.500 13 14.500 0 9 3 12 5.500 15.500H5.500C8 30.500 11 27.500 11 18.500 11 10.500 15.500 4 24 4z', 'yellow') + P('M17 8c-3 3-3.500 8-3.500 12 0 5-1 8-2.500 11h5c1-6 .5-15 1-23z', '#fff', '.4') + R(4, 33, 40, 4.5, 2.2, 'orange') + P('M18.500 38.500h11a5.500 5.500 0 0 1-11 0z', 'orange') + C(24, 4.5, 2.6, 'orange') + C(37, 10.5, 6.5, 'red') + R(36, 7, 2.2, 7, 1, '#fff'),
    trophies: L('M12 10H5.500c0 8 2.500 12.500 9 13.500M36 10h6.500c0 8-2.500 12.500-9 13.500', 'gold', 3.4) + P('M11 5h26v12c0 8.500-5.500 14-13 14s-13-5.500-13-14z', 'gold') + P('M14 5h5v23c-3-2-5-6-5-11z', '#fff', '.45') + P('M21.500 30h5l1.500 7h-8z', 'orange') + R(13, 37, 22, 7, 2, 'brown') + R(18, 39, 12, 3, 1, 'yellow') + spark(25.5, 16, 6, '#fff'),
    about: P('M7 9a5 5 0 0 1 5-5h29v34H12a5 5 0 0 0-5 5z', 'accent') + P('M7 9a5 5 0 0 1 5-5h2v34h-2a5 5 0 0 0-5 5z', '#000', '.28') + P('M12 38h29v6H12a3 3 0 0 1 0-6z', 'paper') + L('M13 40h27M13 42h27', '#b7c2cf', .8)
      + `<rect x="17.500" y="8" width="20" height="26" rx="2" fill="none" stroke="${f('gold')}" stroke-width="1.400"/>` + C(27.5, 21, 6.5, 'gold') + R(26.3, 20, 2.4, 5, 1, '#2a1840') + C(27.5, 17.6, 1.4, '#2a1840'),
    /* ---- Settings tiles ---- */
    's-deskapp': monitor(R(6.5, 27.5, 35, 5, 0, 'dark', '.75') + R(9, 29, 2.4, 2.2, .5, 'gold') + R(12.6, 29, 2.4, 2.2, .5, '#fff', '.8') + P('M13 13.200Q19 12.500 23.600 15V25.800Q19 23.400 13 24.200z', 'gold') + P('M35 13.200Q29 12.500 24.400 15V25.800Q29 23.400 35 24.200z', 'gold') + L('M15.500 16.500q3-.2 5.500.9M15.500 19.500q3-.2 5.500.9M32.500 16.500q-3-.2-5.500.9M32.500 19.500q-3-.2-5.500.9', 'rgba(60,30,5,.6)', 1)),
    's-system': R(26, 5, 17, 38, 3, 'dark') + R(29, 9, 11, 2.5, 1, 'steel') + R(29, 13.5, 11, 2.5, 1, 'steel') + C(34.5, 35, 3, 'sky') + ring(34.5, 24, 4.5, 'teal', 2) + R(2, 12, 28, 20, 2.5, 'dark') + R(4, 14, 24, 16, 1.5, 'screen') + P('M4 14h24L14 30H4z', '#fff', '.15') + P('M13 32h6l1 5h-8z', 'steel') + R(8, 36.5, 16, 2.8, 1.4, 'silver'),
    's-boot': C(24, 24, 20, 'green') + C(24, 24, 16.5, '#0f4d26', '.45') + E(24, 14, 13, 8, 'gloss', '.6') + L('M16.500 17.500a10.500 10.500 0 1 0 15 0M24 12v11', '#fff', 3.8),
    's-display': monitor(C(24, 21, 5.5, 'yellow') + each([0, 45, 90, 135, 180, 225, 270, 315], (a) => `<path d="M24 12.800v-1.800" stroke="#ffe27a" stroke-width="2" stroke-linecap="round" transform="rotate(${a} 24 21)"/>`)),
    's-sound': P('M4 17.500a2 2 0 0 1 2-2h7.500L25 5.500v37l-11.500-10H6a2 2 0 0 1-2-2z', 'steel') + P('M25 5.500l-4 3.500v30l4 3.500z', '#000', '.2') + L('M31 17a10 10 0 0 1 0 14', 'sky', 3.6) + L('M35.500 11.500a17.500 17.500 0 0 1 0 25', 'blue', 3.6) + L('M6 18h8', '#fff', 1.4, '.8'),
    's-power': R(5, 13, 35, 23, 5, 'dark') + R(40, 20, 4, 9, 1.8, 'steel') + R(8, 16, 22, 17, 2.5, 'green') + R(8, 16, 22, 7, 2.5, 'gloss', '.55') + P('M25 9L13 26h8l-3 14 14-18h-8.500z', 'yellow') + L('M25 9L13 26h8l-3 14 14-18h-8.500z', '#8d5a00', .9, '.7'),
    's-network': L('M4 18.500a28 28 0 0 1 40 0', 'sky', 4.6) + L('M10.500 25.500a19 19 0 0 1 27 0M17 32.500a10 10 0 0 1 14 0', 'blue', 4.6) + C(24, 39, 3.7, 'gold'),
    's-devices': P('M22 4c8 0 12 5.500 12 13.500V31c0 7-4.500 12-12 12s-12-5-12-12V17.500C10 9.500 14 4 22 4z', 'silver') + P('M22 4c-8 0-12 5.500-12 13.500V20h12z', '#fff', '.7') + L('M22 4v16M10 20h24', '#8593a4', 1.4) + R(20.2, 9, 3.6, 8, 1.8, 'blue') + C(37, 35, 9.5, 'blue') + L('M33.500 31.500l7 7-3.500 3.200V28.300l3.500 3.200-7 7', '#fff', 1.8),
    's-pagefile': R(3, 14, 42, 18, 2.5, 'green') + each([6.5, 14.2, 21.9, 29.6, 37.3], (x) => R(x, 18, 5.6, 9.5, 1, 'dark')) + R(5, 32, 38, 5, 1, 'gold') + L('M8.500 33v3.500M12 33v3.500M15.500 33v3.500M19 33v3.500M28 33v3.500M31.500 33v3.500M35 33v3.500M38.500 33v3.500', '#8a5d10', 1.2) + R(3, 14, 42, 5, 2.5, '#fff', '.25'),
    's-security': P(shieldOut, 'silver') + P(shieldIn, 'blue') + P('M24 6.400l-14 5V22c0 9.600 5.800 15.900 14 19.500z', '#fff', '.2') + L('M16 23l6 6.500L33 17', '#fff', 4),
    's-firewall': each([[4, 24, 12], [18, 24, 12], [32, 24, 12], [4, 31, 5], [11, 31, 12], [25, 31, 12], [39, 31, 5], [4, 38, 12], [18, 38, 12], [32, 38, 12]], ([x, y, w]) => R(x, y, w, 5.5, 1, 'red'))
      + P('M24 2c2 6 9 8.500 9 16a9 9 0 0 1-18 0c0-4 2.500-5.500 3-9 2 1 3 2.500 3.500 4.500C23 10.500 24.500 7 24 2z', 'orange') + P('M24.500 13c1 3 4 4 4 7.500a4.300 4.300 0 0 1-8.600 0c0-2.500 1.600-3.200 2-5 .8.500 1.200 1 1.500 2 .7-1.200 1.300-2.800 1.100-4.500z', 'yellow'),
    's-bitlocker': L('M15 22v-7a9 9 0 0 1 18 0v7', 'steel', 5) + R(8, 21, 32, 23, 4.5, 'gold') + R(8, 21, 32, 9, 4.5, '#fff', '.28') + C(24, 30.5, 3.6, '#3a2408') + P('M22.500 31h3l1.200 7.500h-5.400z', '#3a2408'),
    's-gear': gear(24, 24, 15.5, 'metal') + `<circle cx="24" cy="24" r="15.5" fill="none" stroke="#1b2230" stroke-opacity=".35" stroke-width="1"/>` + E(19.5, 17.5, 7.5, 4, '#fff', '.22') + C(24, 24, 7, 'gold') + C(24, 24, 3.4, '#1b2230'),
    's-bug': L('M24 3.5v3.5M9.5 9.5l2.5 2.5M38.5 9.5 36 12M4 24h3.5M40.5 24H44', 'gold', 2.4) + P('M24 9.5c-7.6 0-13 5.6-13 12.6 0 4.6 2.4 7.6 4.6 9.8 1.6 1.6 2.4 3.2 2.4 5.1h12c0-1.9.8-3.5 2.4-5.1 2.2-2.2 4.6-5.2 4.6-9.8 0-7-5.4-12.6-13-12.6z', 'yellow') + E(19.5, 17.5, 4.5, 3.2, '#fff', '.55') + L('M20.5 36.5v-6.5l3.5-3 3.5 3v6.5', '#a8600c', 1.6, '.8') + R(17.5, 37, 13, 3.4, 1.4, 'metal') + R(18.5, 40.6, 11, 3, 1.3, 'steel') + R(21, 43.6, 6, 2.2, 1.1, 'metal'),
    's-looks': R(4, 8, 40, 32, 6, 'pink') + R(7.5, 14, 33, 22.5, 3, 'paper') + P('M24 27C18 18 9 17 8.500 20.500s-1 9.500 1 11.500S19 32 24 27zM24 27C30 18 39 17 39.500 20.500s1 9.500-1 11.500S29 32 24 27z', 'red') + R(20.5, 22.5, 7, 8.5, 3, 'yellow') + C(8.5, 11, 1.2, '#fff') + C(12.5, 11, 1.2, '#fff'),
    's-personal': P('M24 5C12 5 3 13 3 24s9 19 20 19c3.500 0 5-2 4.500-4.500-.6-3 0-6 4.500-6h6c4.500 0 7-3 7-8C45 13 36 5 24 5z', 'brown') + P('M24 5C12 5 3 13 3 24c3-9 11-15 21-15s18 5 21 12C43.500 11.500 35 5 24 5z', '#fff', '.3') + C(13, 24, 3.8, 'red') + C(17.5, 14.5, 3.8, 'yellow') + C(28, 12.5, 3.8, 'green') + C(37, 19.5, 3.8, 'blue') + C(15.5, 33.5, 3.8, 'purple'),
    's-startup': P('M19 34h10c0 5-3 7-5 12-2-5-5-7-5-12z', 'orange') + P('M21.500 34h5c0 3-1.500 4-2.500 7-1-3-2.500-4-2.500-7z', 'yellow') + P('M14.500 24L7 33v6l8.500-5zM33.500 24l7.500 9v6l-8.500-5z', 'red') + P('M24 2c8 5 11 13 9.500 24l-4 8h-11l-4-8C13 15 16 7 24 2z', 'silver') + P('M24 2c-8 5-11 13-9.500 24l4 8H24z', '#fff', '.6')
      + P('M24 2c3.500 2.200 6 5 7.500 8.500h-15C18 7 20.500 4.200 24 2z', 'red') + C(24, 18.5, 4.6, 'dark') + C(24, 18.5, 3.2, 'sky'),
    's-apps': R(4, 4, 18.5, 18.5, 5, 'blue') + R(25.5, 4, 18.5, 18.5, 5, 'orange') + R(4, 25.5, 18.5, 18.5, 5, 'green') + R(25.5, 25.5, 18.5, 18.5, 5, 'purple') + P('M10.500 9l8 4.200-8 4.200z', '#fff') + note(29.5, 7.5, .55, '#fff') + L('M9 35l3.500 3.500L18 31', '#fff', 3) + spark(34.8, 34.8, 6, '#fff'),
    's-features': P('M4 8.500L21.500 6v17H4z', 'sky') + P('M24 5.600L44 2.800V23H24z', 'blue') + P('M4 25.500h17.500v17L4 40z', 'blue') + P('M24 25.500h20v20.200L24 42.900z', 'blue') + C(36.5, 36.5, 9, 'dark') + L('M36.500 32v9M32 36.500h9', 'gold', 3) + L('M36.500 32v9M32 36.500h9', '#ffd23e', 2.6),
    's-ctxmenu': R(16, 4, 28, 36, 3.5, 'silver') + R(19, 8, 22, 6, 1.5, 'blue') + L('M20 19h16M20 25h19M20 31h13', '#8a98a9', 2.4) + P('M4 14l17 13-7.600 1.200 4.500 9.300-4.200 2-4.400-9.300L4 35.500z', '#10161f') + P('M6 18.300l10.200 7.900-5.700.9 4.800 10-1 .5-4.700-10L6 31.500z', '#fff'),
    's-update': L('M8 20a17 17 0 0 1 30-5.500', 'sky', 6) + P('M44 5v15H29z', 'sky') + L('M40 28a17 17 0 0 1-30 5.500', 'blue', 6) + P('M4 43V28h15z', 'blue'),
    's-privacy': P('M24 11c11 0 18.500 8 22 13-3.500 5-11 13-22 13S5.500 29 2 24c3.500-5 11-13 22-13z', 'paper') + L('M24 11c11 0 18.500 8 22 13-3.500 5-11 13-22 13S5.500 29 2 24c3.500-5 11-13 22-13z', 'steel', 1.6) + C(24, 24, 11, 'teal') + C(24, 24, 5.5, '#0b1420') + C(27.5, 20.2, 2.6, '#fff') + L('M6 15q8-9 18-9t18 9', 'gold', 2.6),
    /* ---- places in My files ---- */
    'f-dir': folder('gold', face(24, 28, 1.05)),
    'f-pc': monitor(face(24, 19.5, 1.2, '#fff')), 'f-desktop': monitor(R(10, 13, 5, 5, 1, 'yellow') + R(10, 21, 5, 5, 1, 'pink') + R(6.5, 29, 35, 3.5, 0, 'dark')),
    'f-drive': R(4, 12, 40, 24, 5, 'steel') + R(4, 12, 40, 15, 5, 'silver') + R(8, 16, 22, 2.4, 1.2, '#9aa8b8') + R(8, 21, 15, 2.4, 1.2, '#9aa8b8') + C(37, 31.5, 2, 'green') + R(8, 30.3, 18, 2.4, 1.2, 'dark'),
    'f-usb': R(17, 3, 14, 12, 1.5, 'silver') + R(20, 7, 3, 3.5, .5, 'dark') + R(25, 7, 3, 3.5, .5, 'dark') + R(12.5, 14, 23, 31, 5, 'blue') + R(12.5, 14, 23, 10, 5, '#fff', '.25') + face(24, 30, 1, '#fff'),
    'f-network': C(24, 24, 20, 'blue') + P('M10 12c5-5 12-6 15-4-1 5-6 4-7 8s-6 2-8 6-5-4 0-10zM30 18c5-2 12 0 13 6-1 8-5 12-8 13-4-2-1-7-4-9s-5-7-1-10zM15 30c4-1 8 2 7 6s-4 5-5 6c-4-2-5-8-2-12z', 'green') + E(19, 13, 12, 7, 'gloss', '.6'),
    'f-bin': P('M10 15h28l-3 27a3.500 3.500 0 0 1-3.500 3h-15a3.500 3.500 0 0 1-3.500-3z', 'teal') + R(7, 9.5, 34, 6, 3, 'silver') + R(18.5, 5, 11, 5.5, 2.5, 'steel') + face(24, 28, 1.15, '#fff'),
    'f-downloads': folder('blue', P('M21 22h6v7h5.500L24 37.500 15.500 29H21z', '#fff')), 'f-documents': folder('sky', R(17, 21, 14, 16, 1.5, '#fff') + L('M20 25.500h8M20 29h8M20 32.500h5', '#2a86c8', 1.6)),
    'f-pictures': folder('purple', R(14, 21.5, 20, 15, 2, '#fff') + R(15.5, 23, 17, 12, 1, 'sky') + P('M15.500 35l6-7 4 4 2.500-2.500 4.500 5.500z', 'green') + C(28.5, 26, 1.8, 'yellow')),
    'f-music': folder('pink', note(16.5, 20, .78, '#fff')), 'f-videos': folder('red', C(24, 29, 8, '#fff') + P('M21.500 24.800l7 4.200-7 4.200z', '#d63b45')),
    'f-games': folder('green', P('M18 24h12c3.500 0 5 3.500 5.500 7.500.4 3.500-2.500 4.500-4.300 2.500L29 32H19l-2.200 2c-1.800 2-4.700 1-4.300-2.500C13 27.500 14.500 24 18 24z', '#fff') + R(17, 27, 5, 1.6, .6, 'dark') + R(18.7, 25.3, 1.6, 5, .6, 'dark') + C(28, 26.8, 1.2, 'red') + C(30.5, 29, 1.2, 'blue')),
    'f-phone': folder('teal', R(18.5, 20, 11, 17.5, 2.2, 'dark') + R(20, 22, 8, 12.3, .8, 'sky') + C(24, 36, .8, '#fff')), 'f-camera': folder('orange', R(13, 23, 22, 13.5, 2.5, '#fff') + R(19.5, 20.5, 9, 4, 1.2, '#fff') + C(24, 29.8, 5, 'dark') + C(24, 29.8, 3, 'sky')),
    'f-shots': folder('teal', L('M15 25v-3h4M33 25v-3h-4M15 33v3h4M33 33v3h-4', '#fff', 2.2) + C(24, 29, 3.2, '#fff')), 'f-work': folder('brown', R(14.5, 25, 19, 11, 2, '#fff') + L('M20.500 25v-2.500h7V25', '#fff', 2) + R(22.5, 29, 3, 3, .6, 'brown')),
    'f-code': folder('dark', L('M20 24.500l-4.500 4.500 4.500 4.500M28 24.500l4.500 4.500-4.500 4.500', '#7fe0ff', 2.4)), 'f-windows': folder('blue', P('M15.500 23l7.500-1v6.500h-7.500zM24.500 21.800l8.500-1.200v7.900h-8.500zM15.500 30H23v6.500l-7.500-1zM24.500 30H33v7.900l-8.500-1.200z', '#fff')),
    'f-apps': folder('steel', gear(24, 29, 5.4, 'blue')), 'f-users': folder('gold', C(24, 25, 3.6, '#fff') + P('M16.500 37c0-5 3-7.500 7.500-7.500s7.500 2.500 7.500 7.500z', '#fff')), 'f-cloud': folder('sky', P('M18 36a4.500 4.500 0 0 1-.4-9 6.500 6.500 0 0 1 12.400-1 5 5 0 0 1 .5 10z', '#fff')),
    'f-backup': folder('green', L('M17 29a7 7 0 1 1 2 5M17 34.500V29.500', '#fff', 2.4) + L('M24 25.500V29l2.500 1.800', '#fff', 1.8)), 'f-heart': folder('pink', P('M24 37c-8-5.500-9.500-9-8.500-12 1.200-3.500 6.500-3.800 8.500.3 2-4.100 7.300-3.800 8.500-.3 1 3-.5 6.500-8.500 12z', '#fff')),
    'f-home': P('M9.500 24L24 11.500 38.500 24v17a2.500 2.500 0 0 1-2.500 2.500H12A2.500 2.500 0 0 1 9.500 41z', 'paper') + P('M24 5L3 23.500l3 3.300L24 11l18 15.800 3-3.300z', 'red') + R(20, 30, 8, 13.5, 1, 'brown') + R(12.5, 26, 5.5, 5.5, .8, 'sky') + R(30, 26, 5.5, 5.5, .8, 'sky'),
    'f-start': spark(24, 24, 21, 'gold') + spark(24, 24, 10, '#fff'), 'f-search': T('rotate(45 30 30)', R(30, 26.5, 18, 7, 3.5, 'brown')) + C(20, 20, 14, 'steel') + C(20, 20, 10.5, 'sky') + E(17, 15.5, 6, 4, '#fff', '.6'),
    /* ---- files ---- */
    'f-img': page('purple', R(14, 18, 21, 17, 1.5, 'sky') + P('M14 35v-5l6-7 6 6.500 3-3 6 6V35z', 'green') + C(29.5, 22.3, 2.3, 'yellow')),
    'f-vid': page('red', R(13.5, 18, 22, 17, 2, 'dark') + each([15, 19.3, 23.6, 27.9, 32.2], (x) => R(x, 19, 2, 2, .4, '#fff') + R(x, 32, 2, 2, .4, '#fff')) + P('M21.500 22.500l7.500 4-7.500 4z', '#fff')),
    'f-aud': page('blue', note(14.5, 15, .95, '#2f7de0')), 'f-doc': page('blue', L('M15.500 19.500h18M15.500 24.500h18M15.500 29.500h18M15.500 34.500h10', '#7b9cc9', 2.2)),
    'f-sheet': page('green', R(14, 18, 21, 17, 1.5, 'green') + each([22.8, 28.8], (y) => R(15.5, y, 5.3, 4.5, 0, '#fff') + R(22, y, 5.3, 4.5, 0, '#fff') + R(28.5, y, 5, 4.5, 0, '#fff'))),
    'f-slide': page('orange', C(24.5, 26.5, 9, 'orange') + P('M24.500 26.500v-9a9 9 0 0 1 9 9z', 'yellow')), 'f-code2': page('dark', L('M20 20l-6 6.500 6 6.500M29 20l6 6.500-6 6.500', '#2f7de0', 2.8) + L('M26.500 18.500l-4 16', '#e0559a', 2.4)),
    'f-zip': page('yellow', R(21.5, 3, 6, 20, 0, 'yellow') + each([4, 8, 12, 16], (y) => R(21.5, y, 3, 2, .3, 'dark') + R(24.5, y + 2, 3, 2, .3, 'dark')) + R(20, 22, 9, 12, 2.5, 'steel') + R(22.7, 27, 3.6, 4.5, 1.5, 'dark')),
    'f-app': page('purple', gear(24.5, 26.5, 7.6, 'purple')), 'f-font': page('gold', '<text x="24.500" y="36" text-anchor="middle" font-family="Georgia,serif" font-size="24" font-weight="700" fill="#7d4a1e">A</text>'),
    'f-3d': page('teal', P('M24.500 16l9 5v10.500l-9 5-9-5V21z', 'teal') + P('M24.500 16l9 5-9 5-9-5z', '#fff', '.5') + P('M24.500 26l9-5v10.500l-9 5z', '#000', '.2')), 'f-file': page('steel', face(24.5, 27, 1.2, '#667483')),
    'f-pdf': page('red', L('M16.500 35c4-2 8-9.500 7.800-16.500 1.700 8 5.700 12 9.700 12.500-6-.5-12.500.5-17.500 4z', '#dc3b42', 2.4))
  };
  // a folder with a name everybody knows gets its own picture
  const NAMED = [[/^(downloads?|nedlastinger)$/i, 'f-downloads'], [/^(documents?|documentz|dokumenter|my documents)$/i, 'f-documents'], [/^(pictures?|images?|photos?|wallpapers?)$|bilder$/i, 'f-pictures'], [/^(music|musikk|songs|audio|sounds?)$/i, 'f-music'],
    [/^(videos?|movies|films?|clips|dc clips|captures|recordings)$/i, 'f-videos'], [/^(games?|gaming|saved games|steam|steamapps|steamlibrary|epic games|gog games|xboxgames|\.?minecraft)$/i, 'f-games'], [/^(samsung|iphone|phone|mobile|android)\b|galaxy/i, 'f-phone'],
    [/^(dcim|camera( roll)?|kamerarull|\d{3}(canon|media|apple|photo))$/i, 'f-camera'], [/^screen ?shot|^skjermbilder$/i, 'f-shots'], [/^(work|arbeid|jobb|office|projects?)$/i, 'f-work'], [/^(src|source|code|dev|git|github|repos|scripts|node_modules|\.git|\.vscode)$/i, 'f-code'],
    [/^windows(\.old)?$/i, 'f-windows'], [/^(program files( \(x86\))?|programdata|apps?|appdata)$/i, 'f-apps'], [/^(users|brukere|people|family|familie)$/i, 'f-users'], [/^onedrive|^dropbox$|^google drive$|^icloud/i, 'f-cloud'], [/^(backups?|archive|arkiv(et)?)$/i, 'f-backup'],
    [/^(favou?rites?|favoritter)$/i, 'f-heart'], [/^(desktop|skrivebord)$/i, 'f-desktop']];
  const FILE = { pc: 'f-pc', drive: 'f-drive', usb: 'f-usb', network: 'f-network', bin: 'f-bin', desktop: 'f-desktop', downloads: 'f-downloads', documents: 'f-documents', pictures: 'f-pictures', music: 'f-music', videos: 'f-videos', home: 'f-home', start: 'f-start', search: 'f-search', cloud: 'f-cloud',
    img: 'f-img', vid: 'f-vid', aud: 'f-aud', doc: 'f-doc', sheet: 'f-sheet', slide: 'f-slide', code: 'f-code2', zip: 'f-zip', app: 'f-app', font: 'f-font', '3d': 'f-3d', file: 'f-file' };
  // drives: a dark slab with a lit glass window; the sign on it says what it is (Windows' drive, NVMe, SSD, disk, network, disc)
  const HUES = ['blue', 'purple', 'teal', 'orange', 'pink', 'green', 'red', 'sky'];
  const DSIGN = {
    sys: (h) => each([[17.6, 13.4], [24.6, 13.4], [17.6, 20.4], [24.6, 20.4]], ([x, y]) => R(x, y, 5.8, 5.8, 1.1, '#fff')),
    nvme: () => P('M26 12.500L17.500 21.500h5.300L21.500 28.500 30.500 19h-5.700z', '#fff'),
    ssd: (h) => R(17.5, 14, 13, 12.6, 2.6, '#fff') + R(20.6, 17, 6.8, 6.6, 1.4, h) + L('M20.500 14v-1.800M24 14v-1.800M27.500 14v-1.800M20.500 26.600v1.800M24 26.600v1.800M27.500 26.600v1.800', '#fff', 1.3),
    hdd: (h) => C(22.5, 20.4, 7.6, '#fff') + `<circle cx="22.500" cy="20.400" r="4.900" fill="none" stroke="${f(h)}" stroke-width="1.100"/>` + C(22.5, 20.4, 2.1, h) + L('M34.500 26.500L27 21.500', '#fff', 2.4) + C(34.8, 26.4, 1.9, '#fff'),
    cd: (h) => C(24, 20.4, 7.8, '#fff') + P('M24 20.400L31 17a7.800 7.800 0 0 1-.2 7.200z', h, '.55') + P('M24 20.400L17 23.800a7.800 7.800 0 0 1 .2-7.200z', h, '.55') + C(24, 20.4, 2.5, h) + C(24, 20.4, 1.1, '#fff'),
    net: () => L('M24 17v4.500M15.500 25.500v-4h17v4', '#fff', 1.8) + R(20.7, 11.8, 6.6, 5.4, 1.5, '#fff') + R(12.4, 23.6, 6.2, 5, 1.4, '#fff') + R(29.4, 23.6, 6.2, 5, 1.4, '#fff') + R(20.9, 23.6, 6.2, 5, 1.4, '#fff')
  };
  function drive(kind, letter, cls) {
    const i = Math.max(0, String(letter || 'C').toUpperCase().charCodeAt(0) - 67), h = HUES[i % HUES.length];
    if (kind === 'usb') return svg(T('rotate(38 24 24)', R(17.5, 1.5, 13, 13, 2.2, 'silver') + R(20.3, 5, 2.8, 4, .7, 'dark') + R(24.9, 5, 2.8, 4, .7, 'dark') + R(13.5, 12.5, 21, 33, 7.5, 'dark') + `<rect x="14.100" y="13.100" width="19.800" height="31.800" rx="6.900" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.200"/>` + R(17, 16.5, 14, 17.5, 4, h) + R(17, 16.5, 14, 8, 4, 'gloss', '.55') + L('M24 30.500v-9.500M21.700 23l2.300-2.500 2.300 2.500M24 28l-3-2.200M24 26.600l3-2', '#fff', 1.4) + C(24, 39.3, 2.3, '#0d131c') + C(24, 39.3, 1.1, '#5dffb0')), cls);
    const s = DSIGN[kind] ? kind : 'ssd';
    return svg(R(3.5, 7, 41, 35, 8.5, 'dark') + `<rect x="4.200" y="7.700" width="39.600" height="33.600" rx="7.800" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="1.300"/>` + R(7.5, 10.5, 33, 20, 5, h) + R(7.5, 10.5, 33, 9, 5, 'gloss', '.5') + DSIGN[s](h)
      + R(9, 34.6, 17, 2.7, 1.35, h) + C(33, 36, 1.5, '#fff', '.35') + C(37.6, 36, 1.9, '#5dffb0'), cls);
  }
  const svg = (inner, cls) => `<svg class="art ${cls || ''}" viewBox="0 0 48 48" aria-hidden="true">${inner}</svg>`;
  const use = (n, cls) => svg(`<use href="#art-${n}"/>`, cls);
  function file(kind, label, cls) {
    if (kind === 'dir') { const m = label && NAMED.find(([re]) => re.test(label)); return use(m ? m[1] : 'f-dir', cls); }
    const t = String(label || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase(), n = t === 'PDF' ? 'f-pdf' : FILE[kind] || 'f-file';
    if (!t || !/^(img|vid|aud|doc|sheet|slide|code|zip|app|font|3d|file)$/.test(kind)) return use(n, cls);
    const w = t.length * 5.4 + 5;   // the file's type on a little tag in the corner
    return svg(`<use href="#art-${n}"/><g class="art-tag"><rect x="3" y="36" width="${w}" height="9.500" rx="2.500" fill="#1b2230"/><text x="${3 + w / 2}" y="43.200" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-size="7.600" font-weight="700" fill="#fff">${t}</text></g>`, cls);
  }
  const key = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.id = 'twb-art'; s.setAttribute('width', 0); s.setAttribute('height', 0); s.setAttribute('aria-hidden', 'true'); s.style.position = 'absolute';
  s.innerHTML = `<defs>${grads}</defs>` + Object.entries(A).map(([k, v]) => `<symbol id="art-${k}" viewBox="0 0 48 48">${v}</symbol>`).join('');
  document.body.prepend(s);
  window.TwbArt = Object.freeze({ has: (n) => !!A[key(n)], chapter: (n, cls) => use(key(n), cls), drive, setting: (id, cls) => (A['s-' + id] ? use('s-' + id, cls) : ''), file, use, names: Object.keys(A) });
})();
