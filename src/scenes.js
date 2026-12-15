/* =========================================================
   THE WINDOWS BOOK — the detailed scenes behind the book
   ---------------------------------------------------------
   Each scene is one vector picture (1600 × 600, drawn along
   the bottom of the window) made from the theme's colours.
   SVG filters give the texture (flames, planet surfaces,
   nebulae, steam). The browser draws the picture once and
   keeps it; it never animates, so it costs nothing while
   the book is in use. Plain data: easy to port later.
   ========================================================= */
(function () {
  const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const hex = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c).trim()); const n = m ? parseInt(m[1], 16) : 0x808080; return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
  const f3 = (v) => (+v).toFixed(1);
  const stars = (n, x0, x1, y0, y1, seed, bright = .8) => {
    const r = rnd(seed); let o = '';
    for (let i = 0; i < n; i++) {
      const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0), s = r();
      o += `<circle cx="${f3(x)}" cy="${f3(y)}" r="${(s * s * 1.5 + .35).toFixed(2)}" opacity="${(.25 + r() * bright).toFixed(2)}"/>`;
      if (s > .965) o += `<path d="M${f3(x - 5)} ${f3(y)}H${f3(x + 5)}M${f3(x)} ${f3(y - 5)}V${f3(y + 5)}" stroke="#fff" stroke-width=".5" opacity=".6"/>`;
    }
    return `<g fill="#fff">${o}</g>`;
  };
  // a planet: a noise texture mapped onto the theme's colours, then shaded as a sphere with an atmosphere
  const planet = (id, cx, cy, r, cols, freq, oct, seed, atmo, region) => {
    const ch = [0, 1, 2].map((i) => cols.map((c) => hex(c)[i].toFixed(3)).join(' '));
    const [rx, ry, rw, rh] = region || [cx - r, cy - r, 2 * r, 2 * r];
    return `<defs><clipPath id="${id}c"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
      <filter id="${id}f" filterUnits="userSpaceOnUse" x="${rx}" y="${ry}" width="${rw}" height="${rh}"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${oct}" seed="${seed}"/>
        <feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="table" tableValues="${ch[0]}"/><feFuncG type="table" tableValues="${ch[1]}"/><feFuncB type="table" tableValues="${ch[2]}"/><feFuncA type="table" tableValues="1 1"/></feComponentTransfer></filter>
      <radialGradient id="${id}s" cx=".3" cy=".28" r=".95"><stop offset=".3" stop-color="#000" stop-opacity="0"/><stop offset=".72" stop-color="#000" stop-opacity=".62"/><stop offset="1" stop-color="#000" stop-opacity=".94"/></radialGradient>
      <radialGradient id="${id}h" cx=".3" cy=".26" r=".45"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}a" cx=".5" cy=".5" r=".5"><stop offset=".88" stop-color="${atmo}" stop-opacity="0"/><stop offset=".94" stop-color="${atmo}" stop-opacity=".45"/><stop offset="1" stop-color="${atmo}" stop-opacity="0"/></radialGradient></defs>
      <circle cx="${cx}" cy="${cy}" r="${f3(r * 1.12)}" fill="url(#${id}a)"/>
      <g clip-path="url(#${id}c)"><rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" filter="url(#${id}f)"/>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}s)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}h)"/></g>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${atmo}" stroke-width="1.2" opacity=".35"/>`;
  };
  // rings: drawn as bands; the half behind the planet goes first, the front half after it
  const rings = (cx, cy, rx, ry, rot, cols, front) => {
    const band = (k, w, c, o) => front
      ? `<path d="M${f3(cx - rx * k)} ${cy}A${f3(rx * k)} ${f3(ry * k)} 0 0 0 ${f3(cx + rx * k)} ${cy}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`
      : `<path d="M${f3(cx - rx * k)} ${cy}A${f3(rx * k)} ${f3(ry * k)} 0 0 1 ${f3(cx + rx * k)} ${cy}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o * .75}"/>`;
    return `<g transform="rotate(${rot} ${cx} ${cy})">${band(1, 7, cols[0], .55)}${band(.93, 4, cols[1], .7)}${band(.87, 2, cols[2], .45)}${band(1.07, 2.5, cols[1], .35)}${band(1.12, 1, cols[0], .3)}</g>`;
  };
  // a flame tongue: wide at the base, a leaning S-curve up to the tip
  const tongue = (x, base, h, w, lean) => `M${f3(x - w)} ${base}C${f3(x - w)} ${f3(base - h * .35)} ${f3(x - w * .25 + lean * .3)} ${f3(base - h * .55)} ${f3(x + lean * .45)} ${f3(base - h * .78)}C${f3(x + lean * .8)} ${f3(base - h * .9)} ${f3(x + lean)} ${f3(base - h * .96)} ${f3(x + lean)} ${f3(base - h)}C${f3(x + lean * .9 + w * .3)} ${f3(base - h * .8)} ${f3(x + w * .85)} ${f3(base - h * .55)} ${f3(x + w)} ${f3(base - h * .3)}C${f3(x + w * 1.05)} ${f3(base - h * .12)} ${f3(x + w)} ${base} ${f3(x + w)} ${base}Z`;

  const S = {};

  /* ---------- Devil: a wall of fire, embers and smoke behind black rocks ---------- */
  S.devil = (C) => {
    const r = rnd(29);
    const layer = (n, hMin, hMax, wMin, wMax) => { let d = ''; for (let i = 0; i < n; i++) { const x = (i + r() * .8) * (1640 / n) - 20; d += tongue(x, 610, hMin + r() * (hMax - hMin), wMin + r() * (wMax - wMin), (r() - .5) * 60); } return d; };
    let em = ''; for (let i = 0; i < 110; i++) { const x = r() * 1600, y = 120 + r() * 420, s = r() * 2.2 + .5; em += `<circle cx="${f3(x)}" cy="${f3(y)}" r="${s.toFixed(2)}" opacity="${(.35 + r() * .65).toFixed(2)}"/>`; }
    let smoke = ''; for (let i = 0; i < 14; i++) smoke += `<ellipse cx="${f3(r() * 1600)}" cy="${f3(60 + r() * 160)}" rx="${f3(120 + r() * 160)}" ry="${f3(40 + r() * 50)}"/>`;
    let cracks = ''; for (let i = 0; i < 26; i++) { let x = 20 + r() * 1560, y = 596; cracks += `M${f3(x)} ${y}`; for (let k = 0; k < 3 + (r() * 3 | 0); k++) { x += (r() - .5) * 34; y -= 6 + r() * 12; cracks += `L${f3(x)} ${f3(y)}`; } }
    const rock = 'M0 600V548L60 530L110 556L170 512L240 544L300 520L350 560L430 528L520 566L600 540L690 572L780 548L860 576L940 550L1010 568L1090 530L1160 560L1240 522L1300 552L1370 516L1440 548L1520 524L1600 546V600Z';
    return `<defs>
      <linearGradient id="fb" gradientUnits="userSpaceOnUse" x1="0" y1="610" x2="0" y2="250"><stop offset="0" stop-color="#ff4a12"/><stop offset=".45" stop-color="#c41a08"/><stop offset=".8" stop-color="#6e0a05" stop-opacity=".7"/><stop offset="1" stop-color="#3a0504" stop-opacity="0"/></linearGradient>
      <linearGradient id="fm" gradientUnits="userSpaceOnUse" x1="0" y1="610" x2="0" y2="360"><stop offset="0" stop-color="#ffb02e"/><stop offset=".5" stop-color="#ff6a16"/><stop offset="1" stop-color="#e2340c" stop-opacity="0"/></linearGradient>
      <linearGradient id="fc" gradientUnits="userSpaceOnUse" x1="0" y1="610" x2="0" y2="470"><stop offset="0" stop-color="#fffbe0"/><stop offset=".45" stop-color="#ffe27a"/><stop offset="1" stop-color="#ffb02e" stop-opacity="0"/></linearGradient>
      <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb347"/><stop offset=".12" stop-color="#ff5a1a" stop-opacity=".35"/><stop offset=".3" stop-color="#000" stop-opacity="0"/></linearGradient>
      <radialGradient id="hg" cx=".5" cy="1" r=".75"><stop offset="0" stop-color="${C.accent}" stop-opacity=".55"/><stop offset=".55" stop-color="#7a0c06" stop-opacity=".25"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
      <filter id="heat" x="-5%" y="-20%" width="110%" height="130%"><feTurbulence type="fractalNoise" baseFrequency=".011 .032" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="34" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="1.4"/></filter>
      <filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="6"/></filter>
      <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <filter id="smk"><feGaussianBlur stdDeviation="22"/></filter>
      <linearGradient id="lava" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe58a"/><stop offset=".35" stop-color="#ff8a1a"/><stop offset="1" stop-color="#b8300a"/></linearGradient></defs>
      <rect width="1600" height="600" fill="url(#hg)"/>
      <g fill="#1a0505" opacity=".55" filter="url(#smk)">${smoke}</g>
      <g filter="url(#heat)"><path d="${layer(30, 190, 360, 38, 70)}" fill="url(#fb)"/><path d="${layer(36, 120, 250, 30, 52)}" fill="url(#fm)"/><path d="${layer(42, 55, 140, 18, 34)}" fill="url(#fc)"/></g>
      <path d="${layer(14, 260, 380, 50, 80)}" fill="#ff5a1a" opacity=".12" filter="url(#soft)"/>
      <g fill="#ffd27a" filter="url(#glow)">${em}</g>
      <path d="${rock}" fill="#050101"/><path d="${rock}" fill="url(#rim)" opacity=".9"/>
      <g fill="none" stroke-linecap="round" stroke-linejoin="round" filter="url(#glow)"><path d="${cracks}" stroke="#ff7a1a" stroke-width="2.6" opacity=".85"/><path d="${cracks}" stroke="#ffe58a" stroke-width=".9"/></g>
      <path d="M0 600V584C140 578 260 590 420 583S700 576 860 586S1180 590 1320 580S1520 584 1600 579V600Z" fill="url(#lava)"/>
      <path d="M0 584C140 578 260 590 420 583S700 576 860 586S1180 590 1320 580S1520 584 1600 579" fill="none" stroke="#fff1a8" stroke-width="1.4" opacity=".8" filter="url(#glow)"/>`;
  };

  /* ---------- Dracula: a blood moon over a gothic castle, bats, a dead tree and blood mist ---------- */
  S.dracula = (C) => {
    const r = rnd(41);
    const bat = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0 -4L2 -7L3 -3C6 -6 12 -7 17 -4C14 -3 13 0 14 3C11 1 8 1 7 4C5 2 3 2 2 5L0 3L-2 5C-3 2 -5 2 -7 4C-8 1 -11 1 -14 3C-13 0 -14 -3 -17 -4C-12 -7 -6 -6 -3 -3L-2 -7Z"/>`;
    let bats = ''; [[520, 110, 2.2], [600, 160, 1.4], [455, 200, 1.1], [690, 95, 1], [1090, 140, 1.6], [1160, 90, .9], [380, 130, .8]].forEach(([x, y, k]) => { bats += bat(x, y, k); });
    const tower = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/><path d="M${x - 7} ${y}L${x + w / 2} ${y - w * 1.9}L${x + w + 7} ${y}Z"/><path d="M${x + w / 2} ${y - w * 1.9}v-16"  stroke="#000" stroke-width="2"/>`;
    let fence = ''; for (let x = 0; x < 1600; x += 22) fence += `<rect x="${x}" y="532" width="3" height="50"/><path d="M${x - 3} 534L${x + 1.5} 522L${x + 6} 534Z"/>`;
    let drops = ''; for (let i = 0; i < 40; i++) drops += `<circle cx="${f3(r() * 1600)}" cy="${f3(80 + r() * 380)}" r="${(r() * 1.2 + .4).toFixed(2)}" opacity="${(.2 + r() * .5).toFixed(2)}"/>`;
    const tree = 'M210 600L222 470C200 440 170 420 140 414C170 412 196 424 214 440C212 410 196 380 172 362C200 372 218 398 226 426C236 396 246 370 270 350C256 380 246 410 240 444C256 430 282 420 308 420C280 430 258 446 244 470L252 600Z';
    return `<defs><radialGradient id="sky" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#7a0614" stop-opacity=".75"/><stop offset=".45" stop-color="#3a020a" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
        <radialGradient id="halo"><stop offset=".55" stop-color="#ff2440" stop-opacity=".35"/><stop offset="1" stop-color="#ff2440" stop-opacity="0"/></radialGradient>
        <linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8c0718" stop-opacity="0"/><stop offset="1" stop-color="#8c0718" stop-opacity=".55"/></linearGradient>
        <filter id="blur"><feGaussianBlur stdDeviation="10"/></filter></defs>
      <rect width="1600" height="600" fill="url(#sky)"/>${stars(70, 0, 1600, 0, 380, 23, .35)}
      <circle cx="600" cy="230" r="190" fill="url(#halo)"/>
      ${planet('bm', 600, 230, 118, ['#2a0004', '#6e0812', '#b0141f', '#e2303f', '#ff7f88'], '.012', 5, 8, '#ff3048')}
      <g fill="#000">${bats}</g>
      <g fill="#050002"><path d="M0 600V505C220 470 420 440 640 452C820 462 960 500 1160 470C1340 444 1460 490 1600 476V600Z"/>
        <g transform="translate(560 30)">${tower(560, 290, 52, 180)}${tower(632, 230, 44, 240)}${tower(694, 310, 62, 160)}${tower(774, 262, 40, 208)}${tower(830, 330, 34, 140)}<rect x="540" y="390" width="340" height="90"/></g>
        <path d="${tree}"/></g>
      <g fill="#ff3a4e" opacity=".85" transform="translate(560 30)"><rect x="650" y="292" width="9" height="15" rx="4"/><rect x="584" y="346" width="8" height="13" rx="4"/><rect x="719" y="352" width="9" height="14" rx="4"/><rect x="788" y="318" width="8" height="13" rx="4"/><rect x="842" y="372" width="7" height="12" rx="3"/></g>
      <g fill="#ff2440">${drops}</g>
      <rect y="430" width="1600" height="170" fill="url(#mist)" filter="url(#blur)"/>
      <g fill="#020001">${fence}<rect x="0" y="550" width="1600" height="4"/><rect x="0" y="574" width="1600" height="26"/></g>`;
  };

  /* ---------- Cyberpunk: a wall of steam pipes, valves, gauges, steam and neon ---------- */
  S.cyberpunk = (C) => {
    // a pipe drawn as a shaded tube: dark edge, body, a lighter middle and a highlight
    const pipe = (d, w) => `<path d="${d}" stroke="#03060a" stroke-width="${w + 4}"/><path d="${d}" stroke="#1e2831" stroke-width="${w}"/><path d="${d}" stroke="#34444f" stroke-width="${f3(w * .55)}"/><path d="${d}" stroke="#8ea2ae" stroke-width="${f3(w * .14)}" opacity=".55" transform="translate(${f3(-w * .12)} ${f3(-w * .2)})"/>`;
    const flange = (x, y, w, vert) => vert ? `<rect x="${f3(x - w / 2 - 5)}" y="${y - 3}" width="${w + 10}" height="6" rx="1.5"/>` : `<rect x="${x - 3}" y="${f3(y - w / 2 - 5)}" width="6" height="${w + 10}" rx="1.5"/>`;
    const valve = (x, y, rr) => `<g><circle cx="${x}" cy="${y}" r="${rr}" fill="none" stroke="${C.accent}" stroke-width="3"/><path d="M${x - rr} ${y}H${x + rr}M${x} ${y - rr}V${y + rr}" stroke="${C.accent}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="3" fill="${C.gold}"/></g>`;
    const gauge = (x, y, rr, a) => `<g><circle cx="${x}" cy="${y}" r="${rr + 3}" fill="#2a343c" stroke="#05080b" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${rr}" fill="#d9dccf"/><path d="M${x} ${y}L${f3(x + rr * .8 * Math.cos(a))} ${f3(y + rr * .8 * Math.sin(a))}" stroke="#c0141a" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="1.6" fill="#111"/></g>`;
    const P = [
      ['M-20 560H1620', 26], ['M-20 515H1620', 14], ['M-20 470H330Q360 470 360 440V230Q360 200 390 200H520', 18],
      ['M90 600V330Q90 300 120 300H250', 16], ['M200 600V400Q200 380 220 380H420', 10], ['M470 600V350Q470 320 440 320H300', 12],
      ['M1620 470H1270Q1240 470 1240 440V220Q1240 190 1210 190H1080', 18], ['M1510 600V320Q1510 290 1480 290H1350', 16],
      ['M1400 600V410Q1400 390 1380 390H1180', 10], ['M1130 600V340Q1130 310 1160 310H1300', 12], ['M560 600V420Q560 400 580 400H1020Q1040 400 1040 420V600', 9]
    ];
    const r = rnd(5);
    let fl = ''; P.forEach(([d, w], i) => { if (i === 0 || i === 1) for (let x = 40; x < 1600; x += 140 + (i * 30)) fl += flange(x, i ? 515 : 560, w, false); });
    fl += flange(90, 420, 16, true) + flange(470, 440, 12, true) + flange(1510, 420, 16, true) + flange(1130, 450, 12, true) + flange(360, 330, 18, true) + flange(1240, 330, 18, true);
    let steam = ''; [[360, 200], [1240, 190], [520, 200], [1080, 190], [250, 300], [1350, 290], [700, 545], [960, 500]].forEach(([x, y]) => { for (let k = 0; k < 4; k++) steam += `<ellipse cx="${f3(x + (r() - .5) * 50)}" cy="${f3(y - 20 - k * 28 - r() * 14)}" rx="${f3(24 + k * 14 + r() * 10)}" ry="${f3(14 + k * 8)}" opacity="${(.32 - k * .06).toFixed(2)}"/>`; });
    let rivets = ''; for (let x = 20; x < 1600; x += 40) rivets += `<circle cx="${x}" cy="586" r="1.4"/>`;
    let panels = ''; for (let x = 0; x < 1600; x += 160) panels += `<path d="M${x} 140V600"/>`; for (let y = 140; y < 600; y += 115) panels += `<path d="M0 ${y}H1600"/>`;
    return `<defs><linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".25" stop-color="#05090d" stop-opacity=".85"/><stop offset="1" stop-color="#0a1218"/></linearGradient>
        <filter id="stm" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
        <filter id="neon" x="-10%" y="-200%" width="120%" height="500%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
      <rect y="120" width="1600" height="480" fill="url(#wall)"/>
      <g stroke="#16222b" stroke-width="1.2" opacity=".8">${panels}</g>
      <g fill="none" stroke-linecap="butt" stroke-linejoin="round">${P.map(([d, w]) => pipe(d, w)).join('')}</g>
      <g fill="#46555f" stroke="#05080b" stroke-width="1">${fl}</g>
      ${valve(360, 300, 14)}${valve(1240, 290, 14)}${valve(700, 560, 12)}${valve(200, 460, 9)}${valve(1400, 470, 9)}
      ${gauge(250, 345, 11, -.6)}${gauge(1350, 340, 11, -2.2)}${gauge(800, 400, 9, -1.2)}
      <g filter="url(#neon)" stroke-linecap="round" fill="none"><path d="M560 380H1040" stroke="${C.accent}" stroke-width="2.5"/><path d="M-20 495H330 M1270 495H1620" stroke="${C.gold}" stroke-width="2"/><path d="M60 250V170 M1540 250V170" stroke="${C.accent}" stroke-width="2.5"/></g>
      <g fill="#cfe3ea" filter="url(#stm)">${steam}</g>
      <g fill="#5d6c76">${rivets}</g>`;
  };

  /* ---------- Space: a nebula, many stars, a ringed gas giant and a cratered moon ---------- */
  S.space = (C) => {
    const a = hex(C.accent), v = hex(C.violet);
    const neb = (id, c, seed, fx) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="1600" height="600"><feTurbulence type="fractalNoise" baseFrequency="${fx}" numOctaves="4" seed="${seed}"/><feColorMatrix type="matrix" values="0 0 0 0 ${c[0].toFixed(3)} 0 0 0 0 ${c[1].toFixed(3)} 0 0 0 0 ${c[2].toFixed(3)} 2.2 0 0 0 -1.05"/></filter>`;
    return `<defs>${neb('n1', a, 3, '.0021 .0042')}${neb('n2', v, 11, '.003 .005')}
        <radialGradient id="nm" cx=".45" cy=".55" r=".7"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
        <mask id="nk"><rect width="1600" height="600" fill="url(#nm)"/></mask></defs>
      <g mask="url(#nk)"><rect width="1600" height="600" filter="url(#n2)" opacity=".8"/><rect width="1600" height="600" filter="url(#n1)" opacity=".7"/></g>
      ${stars(260, 0, 1600, 0, 600, 5, .75)}
      ${rings(1450, 330, 190, 42, -16, [C.gold, C.goldHi, C.accent], false)}
      ${planet('gg', 1450, 330, 100, ['#2a1408', C.goldLo || '#7a5a2a', C.gold, '#e8d3a8', C.accent, '#3a1d10'], '.0015 .055', 3, 4, C.goldHi)}
      ${rings(1450, 330, 190, 42, -16, [C.gold, C.goldHi, C.accent], true)}
      ${planet('mo', 1330, 500, 26, ['#1c1c22', '#5a5a64', '#9a9aa6', '#cfd0d8'], '.06', 4, 9, '#cfd0d8')}
      ${planet('pb', 600, 470, 52, ['#06132a', '#0f3a78', '#2f7fd0', '#e9f3ff', '#ffffff'], '.012', 5, 2, '#7fc4ff')}`;
  };

  /* ---------- Sci-fi: the curve of a living planet below, a station in orbit ---------- */
  S.scifi = (C) => {
    const st = (x, y) => `<g transform="translate(${x} ${y})"><ellipse rx="58" ry="14" fill="none" stroke="#9fb3c2" stroke-width="5"/><ellipse rx="58" ry="14" fill="none" stroke="#2a3540" stroke-width="2"/>
      <rect x="-6" y="-36" width="12" height="72" fill="#7d8f9c"/><rect x="-24" y="-8" width="48" height="16" rx="4" fill="#5f707c"/><rect x="-80" y="-4" width="28" height="8" fill="#2c4f7a"/><rect x="52" y="-4" width="28" height="8" fill="#2c4f7a"/>
      <g fill="${C.accent}"><circle cx="0" cy="-36" r="2"/><circle cx="-58" cy="0" r="1.6"/><circle cx="58" cy="0" r="1.6"/><circle cx="0" cy="36" r="2"/></g></g>`;
    return `${stars(180, 0, 1600, 0, 470, 21, .7)}
      ${planet('hp', 800, 1560, 1100, ['#02060f', '#0a2a52', '#1d5d9a', '#3b8f6a', '#c8b48a', '#f2f6ff', '#ffffff'], '.0042', 5, 6, C.accent, [0, 440, 1600, 160])}
      <path d="M0 520Q800 420 1600 520" fill="none" stroke="${C.accent}" stroke-width="3" opacity=".35"/>
      ${st(1320, 150)}${stars(30, 1150, 1500, 80, 260, 4, .4)}
      <g fill="#aab8c4"><path d="M300 210l34 6l-34 6l6-6z"/><path d="M420 120l22 4l-22 4l4-4z"/></g>`;
  };

  /* ---------- Western: a frontier town at sunset ---------- */
  S.western = (C) => {
    const B = 560, planks = (x, w, top) => { let d = ''; for (let px = x + 5; px < x + w; px += 7) d += `M${px} ${top}V${B}`; return d; };
    const win = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffc86b" opacity=".85"/><path d="M${x + w / 2} ${y}V${y + h}M${x} ${y + h / 2}H${x + w}" stroke="#3a2412" stroke-width="2"/><rect x="${x - 2}" y="${y - 2}" width="${w + 4}" height="${h + 4}" fill="none" stroke="#2a180c" stroke-width="2"/>`;
    // a false-front building: tall flat front with a sign, windows, a door, a porch roof and posts
    const house = (x, w, h, col, sign, top = 'flat') => {
      const y = B - h, front = top === 'step' ? `M${x} ${B}V${y + 18}H${x + 14}V${y + 8}H${x + w / 2 - 20}V${y}H${x + w / 2 + 20}V${y + 8}H${x + w - 14}V${y + 18}H${x + w}V${B}Z`
        : top === 'arch' ? `M${x} ${B}V${y + 16}Q${x + w / 2} ${y - 14} ${x + w} ${y + 16}V${B}Z` : `M${x} ${B}V${y}H${x + w}V${B}Z`;
      return `<path d="${front}" fill="${col}"/><path d="${planks(x, w, y)}" stroke="#000" stroke-width="1" opacity=".22"/>
        <rect x="${x + w / 2 - w * .32}" y="${y + 22}" width="${w * .64}" height="22" fill="#e9d6a8"/><text x="${x + w / 2}" y="${y + 38}" text-anchor="middle" font-family="Rockwell, Georgia, serif" font-weight="700" font-size="14" fill="#3a1d0c" letter-spacing="1.5">${sign}</text>
        ${win(x + 14, y + 60, 22, 26)}${win(x + w - 36, y + 60, 22, 26)}
        <path d="M${x - 8} ${B - 62}L${x + w + 8} ${B - 62}L${x + w + 2} ${B - 48}H${x - 2}Z" fill="#2a170b"/>
        <rect x="${x + w / 2 - 13}" y="${B - 40}" width="26" height="40" fill="#1a0e06"/><path d="M${x + w / 2} ${B - 40}V${B}" stroke="#4a2a14" stroke-width="1.5"/>
        <g fill="#24140a"><rect x="${x - 4}" y="${B - 48}" width="4" height="48"/><rect x="${x + w}" y="${B - 48}" width="4" height="48"/><rect x="${x + w / 2 - 30}" y="${B - 48}" width="4" height="48"/><rect x="${x + w / 2 + 26}" y="${B - 48}" width="4" height="48"/></g>
        ${win(x + 12, B - 38, 16, 18)}${win(x + w - 28, B - 38, 16, 18)}`;
    };
    const cac = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M-6 0 V-70 a6 6 0 0 1 12 0 V0Z M-6 -30 H-18 V-50 a5 5 0 0 1 10 0 V-38 H-6Z M6 -40 H18 V-58 a5 5 0 0 1 10 0 V-30 H6Z" fill="#1a0f07"/>`;
    const tower = (x) => `<g fill="#1e1209"><path d="M${x} ${B}L${x + 10} ${B - 120}H${x + 14}L${x + 6} ${B}Z M${x + 70} ${B}L${x + 60} ${B - 120}H${x + 56}L${x + 64} ${B}Z"/><path d="M${x + 8} ${B - 60}L${x + 62} ${B - 100} M${x + 62} ${B - 60}L${x + 8} ${B - 100}" stroke="#1e1209" stroke-width="3"/>
      <rect x="${x - 2}" y="${B - 186}" width="74" height="70" rx="6"/><path d="M${x - 6} ${B - 186}L${x + 35} ${B - 212}L${x + 76} ${B - 186}Z"/></g><path d="M${x + 4} ${B - 176}H${x + 66}M${x + 4} ${B - 150}H${x + 66}" stroke="#4a2c16" stroke-width="2"/>`;
    return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".45" stop-color="#7a2e10" stop-opacity=".55"/><stop offset=".8" stop-color="#e0702a" stop-opacity=".55"/><stop offset="1" stop-color="#ffb35a" stop-opacity=".6"/></linearGradient>
        <radialGradient id="sun"><stop offset="0" stop-color="#fff1c4"/><stop offset=".5" stop-color="#ffb347"/><stop offset="1" stop-color="#ff7a2a" stop-opacity="0"/></radialGradient>
        <linearGradient id="mesa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a3e1c"/><stop offset="1" stop-color="#3a1a0c"/></linearGradient>
        <linearGradient id="dirt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b3e1e"/><stop offset="1" stop-color="#2a170b"/></linearGradient></defs>
      <rect width="1600" height="600" fill="url(#sky)"/><circle cx="800" cy="470" r="200" fill="url(#sun)" opacity=".9"/>
      <path d="M0 520V430H120L150 380H300L330 440H560L600 520Z M980 520L1030 450H1200L1230 370H1380L1410 430H1600V520Z" fill="url(#mesa)" opacity=".9"/>
      <path d="M0 600V540C300 528 600 548 900 536S1400 530 1600 540V600Z" fill="url(#dirt)"/>
      ${house(20, 120, 140, '#4c301b', 'BARBER', 'arch')}${house(160, 110, 150, '#4a2e1a', 'BANK', 'flat')}${tower(290)}
      ${house(430, 135, 175, '#5c3820', 'SALOON', 'step')}${house(585, 125, 155, '#634026', 'HOTEL', 'arch')}
      ${house(1300, 115, 150, '#5a3a22', 'SHERIFF', 'flat')}${house(1435, 140, 170, '#654128', 'GENERAL', 'step')}
      <path d="M0 ${B}H720 M1290 ${B}H1600" stroke="#2a170b" stroke-width="6"/>
      <g fill="#1a0e06"><rect x="725" y="534" width="14" height="26" rx="6"/><rect x="1272" y="530" width="16" height="30" rx="7"/><path d="M745 560V540H790V560M745 546H790" stroke="#1a0e06" stroke-width="4" fill="none"/></g>
      ${cac(830, 585, 1.1)}${cac(1585, 585, .8)}`;
  };

  /* ---------- Fantasy: an elven castle, misty mountains, and spells flying across the night ---------- */
  S.fantasy = (C) => {
    const r = rnd(17);
    // a spell: a glowing curved trail that fades out behind its bright head, with sparkles along it
    const spell = (i, x0, y0, x1, y1, bend, col) => {
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 - bend;
      let sp = ''; for (let k = 0; k < 7; k++) { const t = .2 + k * .11, x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1; sp += `<circle cx="${f3(x + (r() - .5) * 18)}" cy="${f3(y + (r() - .5) * 18)}" r="${(r() * 1.6 + .5).toFixed(2)}"/>`; }
      return `<linearGradient id="sp${i}" gradientUnits="userSpaceOnUse" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"><stop offset="0" stop-color="${col}" stop-opacity="0"/><stop offset=".7" stop-color="${col}" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity=".95"/></linearGradient>
        <path d="M${x0} ${y0}Q${f3(mx)} ${f3(my)} ${x1} ${y1}" fill="none" stroke="url(#sp${i})" stroke-width="5" stroke-linecap="round" filter="url(#gl)"/>
        <path d="M${x0} ${y0}Q${f3(mx)} ${f3(my)} ${x1} ${y1}" fill="none" stroke="url(#sp${i})" stroke-width="1.6" stroke-linecap="round"/>
        <circle cx="${x1}" cy="${y1}" r="14" fill="url(#orb${i})"/><circle cx="${x1}" cy="${y1}" r="3.2" fill="#fff"/>
        <radialGradient id="orb${i}"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${col}" stop-opacity=".8"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>
        <g fill="${col}" filter="url(#gl)">${sp}</g>`;
    };
    const spire = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#stone)"/><path d="M${x - 4} ${y}L${x + w / 2} ${y - w * 2.8}L${x + w + 4} ${y}Z" fill="url(#roof)"/><circle cx="${x + w / 2}" cy="${y - w * 2.8 - 3}" r="2" fill="${C.gold}"/>
      <rect x="${x + w / 2 - 2.5}" y="${y + 14}" width="5" height="10" rx="2.5" fill="${C.accent}" opacity=".9"/><path d="M${x + w / 2} ${y - w * 2.8}V${y - w * 2.8 - 22}l14 5l-14 5" fill="${C.accent}" stroke="${C.gold}" stroke-width=".8"/>`;
    let runes = ''; for (let k = 0; k < 24; k++) runes += `<path transform="rotate(${k * 15} 1320 130)" d="M1320 64v9 M1317 67l3-3l3 3" />`;
    return `<defs><filter id="gl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <filter id="mist"><feGaussianBlur stdDeviation="14"/></filter>
        <linearGradient id="m1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.violet}" stop-opacity=".75"/><stop offset="1" stop-color="${C.purple}"/></linearGradient>
        <linearGradient id="m2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.purple}"/><stop offset="1" stop-color="${C.night}"/></linearGradient>
        <linearGradient id="stone" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1a2240"/><stop offset=".5" stop-color="#2c3a66"/><stop offset="1" stop-color="#121a33"/></linearGradient>
        <linearGradient id="roof" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1e3d6e"/><stop offset=".5" stop-color="#3d6fb0"/><stop offset="1" stop-color="#16294d"/></linearGradient>
        <radialGradient id="moon"><stop offset=".6" stop-color="#f6efd8" stop-opacity=".25"/><stop offset="1" stop-color="#f6efd8" stop-opacity="0"/></radialGradient>
        ${spell(0, 120, 120, 470, 250, 90, C.accent)}${spell(1, 1580, 300, 1180, 90, 120, C.gold)}${spell(2, 40, 420, 380, 330, 40, '#c08bff')}${spell(3, 1500, 520, 1240, 380, 70, C.accent)}</defs>
      ${stars(170, 0, 1600, 0, 430, 9, .75)}
      <circle cx="560" cy="300" r="90" fill="url(#moon)"/><path d="M560 250a52 52 0 1 0 44 82a42 42 0 1 1-44-82z" fill="#f6efd8" opacity=".9"/>
      <g fill="none" stroke="${C.accent}" opacity=".35" filter="url(#gl)"><circle cx="1320" cy="130" r="66" stroke-width="1.4"/><circle cx="1320" cy="130" r="54" stroke-width=".8"/><path d="M1320 76L1367 157H1273Z M1320 184L1273 103H1367Z" stroke-width="1"/><g stroke-width="1">${runes}</g></g>
      <path d="M0 600V420L140 300L250 380L400 250L560 400L700 330L860 410L1000 290L1140 400L1300 310L1460 390L1600 330V600Z" fill="url(#m1)"/>
      <path d="M0 600V470C200 430 380 480 560 460S900 420 1100 470S1450 440 1600 460V600Z" fill="#c8d6ff" opacity=".1" filter="url(#mist)"/>
      <g transform="translate(170 0)">${spire(1180, 330, 26, 200)}${spire(1230, 260, 36, 270)}${spire(1290, 340, 24, 190)}${spire(1340, 300, 30, 230)}<rect x="1160" y="420" width="230" height="110" fill="url(#stone)"/>
        <path d="M1160 420h230" stroke="${C.gold}" stroke-width="1" opacity=".5"/><g fill="${C.accent}" opacity=".85"><rect x="1190" y="450" width="8" height="14" rx="4"/><rect x="1250" y="440" width="10" height="18" rx="5"/><rect x="1300" y="452" width="8" height="14" rx="4"/><rect x="1350" y="446" width="8" height="14" rx="4"/></g></g>
      <path d="M0 600V500C300 470 520 520 800 500S1300 470 1600 510V600Z" fill="url(#m2)"/>
      <path d="M0 600V540C300 520 600 560 900 540S1400 530 1600 550V600Z" fill="${C.black}"/>
      ${spell(0, 120, 120, 470, 250, 90, C.accent).replace(/<(linear|radial)Gradient[\s\S]*?<\/(linear|radial)Gradient>/g, '')}${spell(1, 1580, 300, 1180, 90, 120, C.gold).replace(/<(linear|radial)Gradient[\s\S]*?<\/(linear|radial)Gradient>/g, '')}
      ${spell(2, 40, 420, 380, 330, 40, '#c08bff').replace(/<(linear|radial)Gradient[\s\S]*?<\/(linear|radial)Gradient>/g, '')}${spell(3, 1500, 520, 1240, 380, 70, C.accent).replace(/<(linear|radial)Gradient[\s\S]*?<\/(linear|radial)Gradient>/g, '')}`;
  };

  /* ---------- Sakura: cherry trees in bloom under a full moon, a torii gate by still water ---------- */
  S.sakura = (C) => {
    const r = rnd(31), PINK = ['#ffd0dd', '#f7a8c0', '#ffe6ee', '#e88aaa', '#fbbcd0'];
    const cluster = (x, y, n, s) => { let o = ''; for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * s; o += `<circle cx="${f3(x + Math.cos(a) * d)}" cy="${f3(y + Math.sin(a) * d * .72)}" r="${f3(4 + r() * 8)}" fill="${PINK[i % 5]}" opacity="${(.5 + r() * .45).toFixed(2)}"/>`; } return o; };
    let petals = ''; for (let i = 0; i < 50; i++) { const x = r() * 1600, y = 60 + r() * 500, k = .6 + r(); petals += `<ellipse cx="${f3(x)}" cy="${f3(y)}" rx="${f3(4.2 * k)}" ry="${f3(2 * k)}" transform="rotate(${(r() * 180).toFixed(0)} ${f3(x)} ${f3(y)})"/>`; }
    const left = 'M0 600V330C40 312 70 292 92 252C114 212 152 186 222 168M84 274C134 266 192 276 262 248C302 232 342 230 382 236M150 194C170 150 210 120 270 104M0 420C60 410 112 380 142 330';
    const right = 'M1600 600V350C1560 322 1530 294 1500 246C1478 210 1430 186 1360 176M1518 286C1460 276 1400 290 1330 264C1290 250 1250 250 1210 256M1430 194C1410 148 1370 124 1310 110';
    return `<defs><radialGradient id="sk-m"><stop offset=".5" stop-color="#fff4f6" stop-opacity=".32"/><stop offset="1" stop-color="#ffc0d2" stop-opacity="0"/></radialGradient>
        <linearGradient id="sk-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="${C.violet}" stop-opacity=".35"/></linearGradient>
        <linearGradient id="sk-h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.violet}" stop-opacity=".6"/><stop offset="1" stop-color="${C.purple}"/></linearGradient>
        <linearGradient id="sk-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.accent}" stop-opacity=".22"/><stop offset="1" stop-color="${C.black}" stop-opacity=".92"/></linearGradient></defs>
      <rect width="1600" height="600" fill="url(#sk-sky)"/>${stars(90, 0, 1600, 0, 380, 41, .55)}
      <circle cx="800" cy="232" r="180" fill="url(#sk-m)"/><circle cx="800" cy="232" r="80" fill="#fff1f4" opacity=".92"/><circle cx="824" cy="214" r="13" fill="#f0d0da" opacity=".5"/><circle cx="778" cy="256" r="8" fill="#f0d0da" opacity=".45"/><circle cx="812" cy="270" r="5" fill="#f0d0da" opacity=".4"/>
      <path d="M0 600V470C200 430 360 452 520 470C680 490 760 440 900 446C1080 454 1220 420 1400 444C1500 456 1560 450 1600 446V600Z" fill="url(#sk-h)"/>
      <g fill="${C.night}"><path d="M672 500H928L912 486H688Z"/><rect x="694" y="499" width="212" height="8"/><rect x="716" y="506" width="15" height="62"/><rect x="869" y="506" width="15" height="62"/><rect x="704" y="520" width="192" height="8"/><rect x="794" y="507" width="12" height="13"/></g>
      <path d="M0 600V556C300 544 600 568 900 556S1400 548 1600 558V600Z" fill="url(#sk-w)"/>
      <ellipse cx="800" cy="578" rx="70" ry="5" fill="#fff1f4" opacity=".22"/><ellipse cx="800" cy="588" rx="40" ry="3" fill="#fff1f4" opacity=".14"/>
      <g fill="none" stroke-linecap="round"><path d="${left}" stroke="#14090f" stroke-width="11"/><path d="${right}" stroke="#14090f" stroke-width="11"/><path d="${left}" stroke="#2e1622" stroke-width="4"/><path d="${right}" stroke="#2e1622" stroke-width="4"/></g>
      ${cluster(222, 168, 36, 64)}${cluster(382, 236, 30, 54)}${cluster(270, 104, 32, 58)}${cluster(142, 330, 26, 50)}${cluster(92, 252, 24, 46)}
      ${cluster(1360, 176, 36, 64)}${cluster(1210, 256, 30, 54)}${cluster(1310, 110, 32, 58)}${cluster(1500, 246, 26, 50)}
      <g fill="#ffc6d6" opacity=".8">${petals}</g>`;
  };

  /* ---------- Mermaid: under the lagoon — light rays, kelp, coral, fish and bubbles ---------- */
  S.mermaid = (C) => {
    const r = rnd(53);
    let rays = ''; for (let i = 0; i < 7; i++) { const x = 160 + i * 210 + r() * 80; rays += `<path d="M${f3(x - 26)} 0L${f3(x + 26)} 0L${f3(x + 170)} 600L${f3(x - 10)} 600Z"/>`; }
    let bub = ''; for (let i = 0; i < 60; i++) bub += `<circle cx="${f3(r() * 1600)}" cy="${f3(60 + r() * 500)}" r="${f3(r() * 4 + 1.2)}"/>`;
    const weed = (x, h, lean, w) => `<path d="M${f3(x)} 600C${f3(x + lean * .3)} ${f3(600 - h * .3)} ${f3(x - lean * .4)} ${f3(600 - h * .6)} ${f3(x + lean)} ${f3(600 - h)}C${f3(x + lean + w * .3)} ${f3(600 - h * .6)} ${f3(x + w + lean * .1)} ${f3(600 - h * .3)} ${f3(x + w)} 600Z"/>`;
    let weeds = ''; for (let i = 0; i < 28; i++) weeds += weed(r() * 1600, 90 + r() * 210, (r() - .5) * 100, 8 + r() * 10);
    const coral = (x, k, col, o) => `<g transform="translate(${x} 600) scale(${k})" fill="none" stroke="${col}" stroke-linecap="round" stroke-width="9" opacity="${o}"><path d="M0 0V-60M0 -30C-20 -40 -30 -60 -28 -90M0 -50C18 -60 26 -80 24 -110M-14 -66C-30 -72 -40 -84 -44 -100M14 -78C30 -86 40 -96 46 -112"/></g>`;
    const fan = (x, k, col) => { let d = ''; for (let i = 0; i < 9; i++) { const a = (-160 + i * 17.5) * Math.PI / 180; d += `M0 0Q${f3(Math.cos(a) * 40)} ${f3(Math.sin(a) * 60)} ${f3(Math.cos(a) * 70)} ${f3(Math.sin(a) * 90)}`; } return `<g transform="translate(${x} 600) scale(${k})" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" opacity=".6"><path d="${d}"/></g>`; };
    const fish = (x, y, k, flip) => `<path transform="translate(${x} ${y}) scale(${flip ? -k : k} ${k})" d="M0 0C10 -8 26 -8 34 0C26 8 10 8 0 0ZM34 0L45 -8L42 0L45 8Z"/>`;
    return `<defs><linearGradient id="mm-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.violet}" stop-opacity=".5"/><stop offset=".6" stop-color="${C.purple}" stop-opacity=".55"/><stop offset="1" stop-color="${C.night}"/></linearGradient>
        <linearGradient id="mm-r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6fffa" stop-opacity=".16"/><stop offset="1" stop-color="#e6fffa" stop-opacity="0"/></linearGradient>
        <linearGradient id="mm-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2d2a6" stop-opacity=".6"/><stop offset="1" stop-color="#3a3424"/></linearGradient>
        <radialGradient id="mm-p" cx=".35" cy=".3"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#f4e6ee"/><stop offset="1" stop-color="#b9a9b6"/></radialGradient></defs>
      <rect width="1600" height="600" fill="url(#mm-w)"/><g fill="url(#mm-r)">${rays}</g>
      <path d="M0 600V516C200 496 420 526 640 512C860 498 1100 530 1320 514C1460 504 1540 510 1600 516V600Z" fill="${C.purple}" opacity=".75"/>
      <g fill="${C.night}" opacity=".55">${fish(300, 220, 1.1)}${fish(360, 250, .7)}${fish(1180, 160, 1.3, true)}${fish(1240, 196, .8, true)}${fish(1120, 210, .6, true)}</g>
      <g fill="#0b3a3f" opacity=".85">${weeds}</g>
      ${coral(180, 1.3, C.accent, .55)}${coral(1440, 1.1, C.accent, .5)}${coral(560, .8, C.gold, .35)}${fan(1000, 1.2, C.accent)}${fan(80, .9, C.gold)}
      <path d="M0 600V566C300 552 600 576 900 562S1400 556 1600 566V600Z" fill="url(#mm-s)"/>
      <g transform="translate(720 584) scale(1.1)"><path d="M0 0L-11 -10C-14 -16 -11 -23 -5 -24.5C-2.5 -26.5 2.5 -26.5 5 -24.5C11 -23 14 -16 11 -10Z" fill="#f7c6d4" opacity=".85"/></g>
      <circle cx="746" cy="586" r="6" fill="url(#mm-p)"/><circle cx="1260" cy="590" r="4.5" fill="url(#mm-p)"/><circle cx="1272" cy="592" r="3" fill="url(#mm-p)"/>
      <g fill="none" stroke="#e6fffa" stroke-width=".9" opacity=".45">${bub}</g>`;
  };

  /* ---------- Tactical: a night ridge — map contours, searchlights, a radio mast and pines ---------- */
  S.tactical = (C) => {
    const r = rnd(61);
    let topo = ''; for (let k = 0; k < 9; k++) { const rx = 60 + k * 48, ry = 34 + k * 26; let d = ''; for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.2832, w = 1 + .08 * Math.sin(a * 3 + k) + .05 * Math.cos(a * 5 - k); d += (i ? 'L' : 'M') + f3(1180 + Math.cos(a) * rx * w) + ' ' + f3(170 + Math.sin(a) * ry * w); } topo += `<path d="${d}Z"/>`; }
    let grid = ''; for (let x = 100; x < 1600; x += 100) grid += `M${x} 0V600`; for (let y = 100; y < 600; y += 100) grid += `M0 ${y}H1600`;
    let pines = ''; for (let x = -10; x < 1610;) { const h = 40 + r() * 80, b = 528 + r() * 18; pines += `<path d="M${f3(x)} ${f3(b - h)}L${f3(x + h * .2)} ${f3(b - h * .55)}H${f3(x + h * .1)}L${f3(x + h * .26)} ${f3(b)}H${f3(x - h * .26)}L${f3(x - h * .1)} ${f3(b - h * .55)}H${f3(x - h * .2)}Z"/>`; x += 14 + r() * 26; }
    let bags = ''; [[0, 6], [1240, 8]].forEach(([x0, n]) => { for (let row = 0; row < 3; row++) for (let i = 0; i < n - row; i++) bags += `<rect x="${x0 + i * 46 + row * 23}" y="${574 - row * 18}" width="44" height="20" rx="9"/>`; });
    let lat = ''; for (let y = 300; y < 540; y += 24) lat += `M${f3(1046 - (540 - y) * .07)} ${y}L${f3(1074 + (540 - y) * .07)} ${y + 24}M${f3(1074 + (540 - y) * .07)} ${y}L${f3(1046 - (540 - y) * .07)} ${y + 24}`;
    return `<defs><linearGradient id="tc-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".7" stop-color="${C.violet}" stop-opacity=".25"/><stop offset="1" stop-color="${C.gold}" stop-opacity=".22"/></linearGradient>
        <linearGradient id="tc-b" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff6d8" stop-opacity=".22"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></linearGradient>
        <radialGradient id="tc-l"><stop offset="0" stop-color="${C.accent}"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></radialGradient></defs>
      <rect width="1600" height="600" fill="url(#tc-s)"/>${stars(70, 0, 1600, 0, 320, 7, .45)}
      <path d="${grid}" stroke="${C.gold}" stroke-width=".6" opacity=".06"/>
      <g fill="none" stroke="${C.gold}" stroke-width="1" opacity=".14">${topo}</g>
      <path d="M260 560L40 0H170Z" fill="url(#tc-b)"/><path d="M1350 560L1580 0H1460Z" fill="url(#tc-b)"/>
      <path d="M0 600V430L180 360L300 410L470 320L640 420L780 370L920 430L1100 340L1260 420L1420 350L1600 410V600Z" fill="${C.purple}" opacity=".85"/>
      <path d="M0 600V480C200 460 420 500 640 476S1100 450 1300 482S1500 470 1600 480V600Z" fill="${C.plum}"/>
      <g stroke="#0b0e08" stroke-width="3" fill="none"><path d="M1040 540L1056 280H1064L1080 540"/><path d="${lat}" stroke-width="1.6"/><path d="M1060 280V250M1046 262H1074"/></g>
      <circle cx="1060" cy="248" r="16" fill="url(#tc-l)" opacity=".9"/><circle cx="1060" cy="248" r="3.4" fill="${C.accent}"/>
      <g fill="#0b0e08">${pines}</g>
      <path d="M0 600V548C300 538 600 556 900 546S1400 540 1600 550V600Z" fill="#090b06"/>
      <g fill="#3a3a26" stroke="#1d1e12" stroke-width="2">${bags}</g>`;
  };

  /* ---------- Nordic: a quiet fjord at dusk — misty mountains, a red cabin, birch and pine ---------- */
  S.nordic = (C) => {
    const r = rnd(73);
    const ridge = (y0, amp, seed, step) => { const q = rnd(seed); let d = `M0 600V${y0}`; for (let x = 0; x <= 1600; x += step) d += `L${x} ${f3(y0 - q() * amp)}`; return d + 'V600Z'; };
    let pines = ''; for (let x = -10; x < 1610;) { if (x > 560 && x < 1040) { x += 30; continue; } const h = 50 + r() * 90, b = 520 + r() * 14; pines += `<path d="M${f3(x)} ${f3(b - h)}L${f3(x + h * .24)} ${f3(b)}H${f3(x - h * .24)}Z"/>`; x += 12 + r() * 22; }
    let refl = ''; for (let i = 0; i < 14; i++) refl += `<rect x="${f3(760 + (r() - .5) * 120)}" y="${f3(540 + i * 4)}" width="${f3(30 + r() * 70)}" height="1.4"/>`;
    const birch = (x, h) => `<rect x="${x}" y="${600 - h}" width="9" height="${h}" fill="#e9e4d8"/><g fill="#1b1d1c">${[.15, .32, .5, .66, .8].map((k, i) => `<rect x="${x + (i % 2 ? 4 : 0)}" y="${f3(600 - h * k)}" width="${i % 2 ? 5 : 6}" height="2.4"/>`).join('')}</g>`;
    return `<defs><linearGradient id="nd-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".55" stop-color="${C.violet}" stop-opacity=".22"/><stop offset=".85" stop-color="${C.gold}" stop-opacity=".22"/><stop offset="1" stop-color="#f2c9a0" stop-opacity=".25"/></linearGradient>
        <radialGradient id="nd-sun"><stop offset="0" stop-color="#fff2dc"/><stop offset=".35" stop-color="${C.gold}" stop-opacity=".6"/><stop offset="1" stop-color="${C.gold}" stop-opacity="0"/></radialGradient>
        <linearGradient id="nd-l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.gold}" stop-opacity=".18"/><stop offset="1" stop-color="${C.black}" stop-opacity=".9"/></linearGradient>
        <filter id="nd-mist"><feGaussianBlur stdDeviation="10"/></filter></defs>
      <rect width="1600" height="600" fill="url(#nd-s)"/>${stars(40, 0, 1600, 0, 240, 13, .35)}
      <circle cx="800" cy="440" r="150" fill="url(#nd-sun)"/><circle cx="800" cy="440" r="34" fill="#fff2dc" opacity=".85"/>
      <path d="${ridge(380, 120, 3, 80)}" fill="${C.violet}" opacity=".38"/>
      <path d="M0 460C300 440 600 470 900 452S1400 440 1600 456V600H0Z" fill="#dfe8e2" opacity=".08" filter="url(#nd-mist)"/>
      <path d="${ridge(440, 90, 9, 60)}" fill="${C.purple}" opacity=".75"/>
      <path d="${ridge(492, 40, 15, 40)}" fill="${C.plum}"/>
      <path d="M0 600V520H1600V600Z" fill="url(#nd-l)"/><g fill="#fff2dc" opacity=".22">${refl}</g>
      <g fill="#0f1211">${pines}</g>
      <g transform="translate(1080 482)"><path d="M0 40V14L24 -4L48 14V40Z" fill="#7d3328"/><path d="M-6 16L24 -8L54 16" fill="none" stroke="#1d1514" stroke-width="5"/><rect x="8" y="20" width="10" height="9" fill="#ffd79a"/><rect x="30" y="22" width="9" height="18" fill="#2a1513"/><path d="M8 24.5H18M13 20V29" stroke="#7d3328" stroke-width="1"/></g>
      <path d="M0 600V560C300 552 600 566 900 558S1400 552 1600 560V600Z" fill="#0b0d0c"/>
      ${birch(120, 240)}${birch(160, 190)}${birch(1460, 260)}${birch(1500, 200)}`;
  };

  /* ---------- Pirate: a ship under the moon, the black flag flying, an island with palms ---------- */
  S.pirate = (C) => {
    const r = rnd(83);
    const wave = (y, amp, len, ph) => { let d = `M0 600V${y}`; for (let x = 0; x <= 1600 + len; x += len) d += `Q${f3(x + len / 4 - ph)} ${f3(y - amp)} ${f3(x + len / 2 - ph)} ${y}T${f3(x + len - ph)} ${y}`; return d + 'V600Z'; };
    let glints = ''; for (let i = 0; i < 40; i++) glints += `<rect x="${f3(1000 + (r() - .5) * 260)}" y="${f3(470 + r() * 110)}" width="${f3(8 + r() * 30)}" height="1.6"/>`;
    const palm = (x, y, k, lean) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 0C${lean * .3} -60 ${lean * .7} -110 ${lean} -150" fill="none" stroke="#06090c" stroke-width="9" stroke-linecap="round"/>
      <g fill="#06090c" transform="translate(${lean} -150)"><path d="M0 0C-30 -20 -70 -10 -96 18C-66 0 -36 0 0 6Z"/><path d="M0 0C30 -22 72 -12 98 14C68 -2 36 0 0 6Z"/><path d="M0 0C-12 -34 -42 -56 -74 -60C-44 -46 -20 -26 0 4Z"/><path d="M0 0C14 -34 46 -54 78 -56C48 -42 22 -24 0 4Z"/><path d="M0 0C-4 -30 2 -60 18 -84C8 -56 6 -30 0 4Z"/></g></g>`;
    // the ship: hull, three masts with billowing sails, and the black flag
    const sail = (x, top, w, h) => `<path d="M${x - w / 2} ${top}Q${x} ${top - 10} ${x + w / 2} ${top}Q${x + w / 2 + 12} ${top + h / 2} ${x + w / 2} ${top + h}Q${x} ${top + h - 12} ${x - w / 2} ${top + h}Q${x - w / 2 + 10} ${top + h / 2} ${x - w / 2} ${top}Z"/>`;
    return `<defs><radialGradient id="pr-m"><stop offset=".5" stop-color="#fff3d6" stop-opacity=".3"/><stop offset="1" stop-color="#fff3d6" stop-opacity="0"/></radialGradient>
        <linearGradient id="pr-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="${C.violet}" stop-opacity=".4"/></linearGradient>
        <linearGradient id="pr-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.violet}" stop-opacity=".7"/><stop offset="1" stop-color="${C.night}"/></linearGradient>
        <filter id="pr-cl"><feGaussianBlur stdDeviation="8"/></filter></defs>
      <rect width="1600" height="600" fill="url(#pr-sky)"/>${stars(110, 0, 1600, 0, 400, 23, .6)}
      <circle cx="1000" cy="200" r="170" fill="url(#pr-m)"/><circle cx="1000" cy="200" r="64" fill="#fff3d6" opacity=".9"/>
      <g fill="#b9c6d2" opacity=".18" filter="url(#pr-cl)"><ellipse cx="880" cy="230" rx="170" ry="16"/><ellipse cx="1150" cy="180" rx="140" ry="12"/><ellipse cx="420" cy="140" rx="200" ry="14"/></g>
      <path d="${wave(470, 6, 120, 0)}" fill="url(#pr-sea)"/><g fill="#fff3d6" opacity=".28">${glints}</g>
      <g fill="#05080b"><path d="M0 600V500C40 470 90 452 150 450C230 448 300 470 360 500V600Z"/>${palm(150, 456, 1, 40)}${palm(230, 470, .8, -36)}</g>
      <g transform="translate(560 0)"><g fill="#05080b"><path d="M0 470H270L250 506H30Z"/><path d="M-6 462H40V472H-6Z M224 456H276V472H224Z"/>
          <rect x="62" y="230" width="5" height="242"/><rect x="134" y="200" width="6" height="272"/><rect x="206" y="250" width="5" height="222"/><path d="M270 470L330 410" stroke="#05080b" stroke-width="4"/></g>
        <g fill="#d9cfb8" opacity=".85">${sail(64, 252, 74, 70)}${sail(64, 334, 88, 82)}${sail(137, 222, 86, 80)}${sail(137, 314, 102, 98)}${sail(208, 272, 70, 64)}${sail(208, 346, 84, 76)}</g>
        <path d="M140 200H186L176 212L186 224H140Z" fill="#05080b"/><g transform="translate(160 212) scale(.42)" fill="#d9cfb8"><circle r="8"/><path d="M-12 8L12 16M12 8L-12 16" stroke="#d9cfb8" stroke-width="3"/></g></g>
      <path d="${wave(540, 8, 160, 40)}" fill="${C.night}" opacity=".85"/><path d="${wave(572, 6, 110, 20)}" fill="#05080b"/>`;
  };

  /* ---------- Terminal: falling code on a green screen, a circuit board along the bottom ---------- */
  S.terminal = (C) => {
    const r = rnd(97), CH = '01アイウエオカキクケコｦｱｳｴ#$%&*+=<>{}[]ABCDEF';
    let rain = ''; for (let x = 14; x < 1600; x += 26 + Math.floor(r() * 18)) { const n = 6 + Math.floor(r() * 14), y = Math.floor(r() * 300) - 40; let t = ''; for (let i = 0; i < n; i++) t += CH[Math.floor(r() * CH.length)];
      rain += `<text x="${x}" y="${y}" style="writing-mode:vertical-rl;text-orientation:upright" font-size="${(13 + r() * 6).toFixed(0)}" opacity="${(.25 + r() * .55).toFixed(2)}">${t}</text>`; }
    let traces = ''; for (let i = 0; i < 26; i++) { const x = r() * 1600, y = 500 + r() * 90, w = 60 + r() * 200, up = (r() - .5) * 40; traces += `M${f3(x)} ${f3(y)}H${f3(x + w * .5)}L${f3(x + w * .5 + 12)} ${f3(y + up)}H${f3(x + w)}`; }
    let pads = ''; for (let i = 0; i < 40; i++) pads += `<circle cx="${f3(r() * 1600)}" cy="${f3(505 + r() * 90)}" r="${(1.6 + r() * 2).toFixed(1)}"/>`;
    return `<defs><linearGradient id="tm-f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.gold}" stop-opacity="0"/><stop offset=".75" stop-color="${C.gold}" stop-opacity=".8"/><stop offset="1" stop-color="${C.goldHi}"/></linearGradient>
        <pattern id="tm-scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1.4" fill="#000" opacity=".35"/></pattern>
        <radialGradient id="tm-g" cx=".5" cy="1"><stop offset="0" stop-color="${C.gold}" stop-opacity=".22"/><stop offset="1" stop-color="${C.gold}" stop-opacity="0"/></radialGradient></defs>
      <rect width="1600" height="600" fill="url(#tm-g)"/>
      <g fill="url(#tm-f)" font-family="Consolas, 'Share Tech Mono', monospace">${rain}</g>
      <path d="M0 600V490H1600V600Z" fill="${C.black}" opacity=".88"/><path d="M0 490H1600" stroke="${C.gold}" stroke-width="1.4" opacity=".55"/>
      <path d="${traces}" fill="none" stroke="${C.gold}" stroke-width="1.6" opacity=".3"/><g fill="${C.gold}" opacity=".5">${pads}</g>
      <g fill="${C.night}" stroke="${C.gold}" stroke-width="1" opacity=".8"><rect x="300" y="520" width="90" height="46" rx="3"/><rect x="1180" y="512" width="120" height="56" rx="3"/><rect x="760" y="530" width="60" height="34" rx="3"/></g>
      <rect width="1600" height="600" fill="url(#tm-scan)"/>`;
  };


  window.TwbScenes = S;
})();
