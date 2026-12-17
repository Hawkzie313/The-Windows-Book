/* =========================================================
   Rainmeter › the elements
   Every element is described once (text, shapes, rings, bars, graphs …).
   ini()  turns that into the file Rainmeter runs,
   html() turns the same thing into the preview, so both look alike.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const R2 = (n) => Math.round(n * 100) / 100;
  const ICO = 'Segoe MDL2 Assets';

  /* ---------- colours ---------- */
  const rgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const n = parseInt(m ? m[1] : 'ffffff', 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const col = (h, a = 1) => [...rgb(h), Math.round(Math.max(0, Math.min(1, a)) * 255)];
  const iniC = (c) => c.join(','), cssC = (c) => `rgba(${c[0]},${c[1]},${c[2]},${R2(c[3] / 255)})`;

  /* ---------- looks: a starting point; every part can be changed afterwards ---------- */
  // id, name, text, accent, second, plate colour, plate, plate strength, corners, border, font, second font, weight, effect, letter spacing, capitals
  const LOOKS = [
    ['clean', 'Clean', '#ffffff', '#ffffff', '#b9c2cf', '#101418', 'none', 60, 14, 0, 'Segoe UI Light', 'Segoe UI', 400, 'shadow', 0, 0],
    ['ink', 'Ink', '#15171b', '#15171b', '#5a616c', '#ffffff', 'none', 70, 14, 0, 'Segoe UI Light', 'Segoe UI', 400, 'none', 0, 0],
    ['card', 'Dark card', '#f2f5f9', '#5cc8ff', '#8a97a8', '#12161d', 'flat', 78, 18, 0, 'Segoe UI', 'Segoe UI', 400, 'none', 0, 0],
    ['frost', 'Frost', '#ffffff', '#bfe6ff', '#dfe9f2', '#dfefff', 'flat', 22, 20, 1, 'Segoe UI', 'Segoe UI', 400, 'shadow', 0, 0],
    ['paper', 'Paper', '#3a2f23', '#a4512f', '#85715a', '#f6ecd6', 'flat', 94, 6, 1, 'Georgia', 'Georgia', 400, 'none', 0, 0],
    ['neon', 'Neon', '#ff5fd2', '#37e6ff', '#b06bff', '#0b0616', 'none', 70, 12, 0, 'Bahnschrift', 'Bahnschrift', 400, 'glow', 2, 0],
    ['synth', 'Synthwave', '#ffd1f5', '#ff4fa3', '#ffb347', '#1c0b34', 'gradient', 86, 10, 1, 'Impact', 'Bahnschrift', 400, 'glow', 2, 1],
    ['hud', 'Space HUD', '#c9f3ff', '#25d0ff', '#5f93ab', '#021018', 'outline', 55, 2, 1, 'Bahnschrift', 'Consolas', 400, 'glow', 3, 1],
    ['matrix', 'Terminal', '#46ff7a', '#46ff7a', '#1f9a45', '#020a04', 'flat', 82, 2, 1, 'Consolas', 'Consolas', 400, 'none', 0, 0],
    ['waste', 'Wasteland', '#ffbf47', '#ffbf47', '#a8782a', '#1b1304', 'outline', 60, 4, 2, 'Lucida Console', 'Lucida Console', 400, 'glow', 0, 1],
    ['brass', 'Steampunk', '#f3dca6', '#d08b3a', '#9c7a4b', '#2a1a0e', 'gradient', 92, 8, 2, 'Constantia', 'Palatino Linotype', 700, 'shadow', 1, 0],
    ['gold', 'Royal gold', '#f5e3b3', '#d9ab45', '#9d7fc0', '#1d1030', 'gradient', 88, 12, 1, 'Palatino Linotype', 'Palatino Linotype', 400, 'shadow', 1, 0],
    ['sakura', 'Cherry blossom', '#7b2f4f', '#ef6f9f', '#b98297', '#fff0f5', 'flat', 88, 24, 1, 'Candara', 'Candara', 400, 'none', 0, 0],
    ['fairy', 'Fairy dust', '#fff1ff', '#ffb0ea', '#c8b4ff', '#5a3b86', 'gradient', 62, 26, 0, 'Segoe Print', 'Candara', 400, 'glow', 0, 0],
    ['ocean', 'Deep ocean', '#e3fbff', '#34c6c0', '#7fb0c4', '#052633', 'gradient', 82, 18, 0, 'Corbel', 'Corbel', 400, 'none', 0, 0],
    ['ember', 'Ember', '#ffe7d6', '#ff6a2b', '#b9806a', '#1d0b07', 'gradient', 84, 8, 0, 'Franklin Gothic Medium', 'Franklin Gothic Medium', 400, 'none', 0, 0],
    ['forest', 'Forest', '#eaf5dc', '#8ecb5a', '#93a883', '#122015', 'flat', 84, 14, 0, 'Trebuchet MS', 'Trebuchet MS', 400, 'none', 0, 0],
    ['gothic', 'Gothic', '#efe6e6', '#b3122a', '#8d7a7c', '#0d0709', 'outline', 80, 0, 1, 'Sylfaen', 'Sylfaen', 400, 'shadow', 1, 0],
    ['type', 'Big type', '#ffffff', '#ffd400', '#e8e8e8', '#000000', 'none', 60, 0, 0, 'Arial Black', 'Arial', 400, 'none', 0, 1],
    ['hand', 'Handwritten', '#ffffff', '#ffe28a', '#e6e6e6', '#20242b', 'none', 60, 16, 0, 'Segoe Script', 'Ink Free', 400, 'shadow', 0, 0],
    ['comic', 'Comic', '#111111', '#ff3d3d', '#2b62ff', '#ffe94a', 'flat', 100, 10, 3, 'Comic Sans MS', 'Comic Sans MS', 700, 'none', 0, 0],
    ['candy', 'Candy', '#4b2b6b', '#ff7ab8', '#49c5d8', '#fdf3ff', 'gradient', 92, 28, 0, 'Segoe UI Semibold', 'Segoe UI', 600, 'none', 0, 0]
  ].map((a) => ({ id: a[0], name: a[1], c1: a[2], c2: a[3], c3: a[4], bg: a[5], plate: a[6], bgo: a[7], r: a[8], bw: a[9], font: a[10], font2: a[11], wt: a[12], eff: a[13], sp: a[14], up: a[15] }));
  /** the colours of the book's own theme, as a look */
  function bookLook() {
    const s = getComputedStyle(document.documentElement), light = document.documentElement.dataset.twbMode === 'light';
    const probe = document.createElement('canvas').getContext('2d');
    const hex = (v, d) => { const x = s.getPropertyValue(v).trim(); if (!x) return d; probe.fillStyle = d; probe.fillStyle = x; return /^#[0-9a-f]{6}$/i.test(probe.fillStyle) ? probe.fillStyle : d; };
    return { id: 'book', name: 'Like the book', c1: hex('--text', '#eadfc8'), c2: hex('--gold', '#d4a640'), c3: hex('--accent', '#b77be8'), bg: light ? '#f4ecf6' : hex('--glow2', '#1a0b28'), plate: 'flat', bgo: 88, r: 12, bw: 1, font: 'Palatino Linotype', font2: 'Palatino Linotype', wt: 400, eff: 'none', sp: 0, up: 0 };
  }
  const look = (id) => (id === 'book' ? bookLook() : LOOKS.find((l) => l.id === id) || LOOKS[0]);

  /* ---------- time, for the preview ---------- */
  const p2 = (n) => String(n).padStart(2, '0');
  function strf(f, lang, d = new Date()) {
    const L = lang === 'local' ? undefined : 'en-GB', n = (o) => d.toLocaleDateString(L, o), h12 = d.getHours() % 12 || 12;
    const v = { H: d.getHours(), I: h12, M: d.getMinutes(), S: d.getSeconds(), d: d.getDate(), m: d.getMonth() + 1 };
    return f.replace(/%(#?)([A-Za-z])/g, (_, s, c) => (c in v ? (s ? String(v[c]) : p2(v[c])) : c === 'p' ? (d.getHours() < 12 ? 'AM' : 'PM') : c === 'A' ? n({ weekday: 'long' }) : c === 'a' ? n({ weekday: 'short' })
      : c === 'B' ? n({ month: 'long' }) : c === 'b' ? n({ month: 'short' }) : c === 'Y' ? String(d.getFullYear()) : c === 'y' ? p2(d.getFullYear() % 100) : c === 'w' ? String(d.getDay()) : ''));
  }
  const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];
  const word = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''));
  const minWord = (n) => (n === 0 ? 'o’clock' : n < 10 ? 'oh ' + ONES[n] : word(n));
  const subst = (l) => l.map(([a, b]) => `"${a}":"${b}"`).join(',');

  /* ---------- the drawing board ---------- */
  function board(o, env) {
    const b = { ms: new Map(), els: [], w: 0, h: 0, o, env, upd: 1000 };
    b.m = (name, opt) => { if (!b.ms.has(name)) b.ms.set(name, opt); return name; };
    const add = (e) => { b.els.push(e); return e; };
    const tone = (c, a) => (Array.isArray(c) ? c : col(o[c] || c, a));
    /** text. a: l|c|r + t|c (left/centre/right, hung from its top or its middle) */
    b.text = (x, y, px, s, opt = {}) => add({ k: 'text', x, y, px, s, a: 'lt', f: o.font, wt: o.wt, ...opt, c: tone(opt.c || 'c1', opt.al) });
    b.icon = (x, y, px, ch, opt = {}) => b.text(x, y, px, ch, { f: ICO, wt: 400, a: 'cc', plain: 1, ...opt });
    b.rect = (x, y, w, h, opt = {}) => add({ k: 'rect', x, y, w, h, r: 0, ...opt, c: opt.c === null ? null : tone(opt.c || 'c2', opt.al), sc: opt.sc ? tone(opt.sc, opt.sal) : null });
    b.circ = (cx, cy, r, opt = {}) => add({ k: 'circ', cx, cy, r, ...opt, c: opt.c === null ? null : tone(opt.c || 'c2', opt.al), sc: opt.sc ? tone(opt.sc, opt.sal) : null });
    b.line = (x1, y1, x2, y2, opt = {}) => add({ k: 'line', x1, y1, x2, y2, w: 1, ...opt, c: tone(opt.c || 'c2', opt.al) });
    b.ring = (cx, cy, r, w, m, opt = {}) => { if (opt.track !== 0) b.circ(cx, cy, r, { c: null, sc: opt.tc || 'c3', sal: opt.track || .22, sw: w, from: opt.from, sweep: opt.sweep }); return add({ k: 'ring', cx, cy, r, w, m, from: -90, sweep: 360, demo: .4, ...opt, c: tone(opt.c || 'c2') }); };
    b.hand = (cx, cy, len, w, m, rem, opt = {}) => add({ k: 'hand', cx, cy, len, w, m, rem, back: 0, ...opt, c: tone(opt.c || 'c1') });
    b.bar = (x, y, w, h, m, opt = {}) => { if (opt.track !== 0) b.rect(x, y, w, h, { c: 'c3', al: .22, r: opt.r ?? h / 2 }); return add({ k: 'bar', x, y, w, h, m, r: h / 2, demo: .4, ...opt, c: tone(opt.c || 'c2') }); };
    b.graph = (x, y, w, h, m, opt = {}) => add({ k: 'graph', x, y, w, h, m, ...opt, c: tone(opt.c || 'c2', opt.al) });
    b.img = (x, y, w, h, opt = {}) => add({ k: 'img', x, y, w, h, ...opt });
    b.raw = (o2) => add({ k: 'raw', ...o2 });
    b.size = (w, h) => { b.w = w; b.h = h; };
    return b;
  }

  /* ---------- what can be measured ---------- */
  const auto = { dec: 1, auto: '1' };
  const SRC = {
    cpu: { name: 'Processor', tag: 'CPU', ic: '\uE950', demo: .34, m: { Measure: 'CPU' } },
    ram: { name: 'Memory', tag: 'RAM', ic: '\uE964', demo: .52, m: { Measure: 'PhysicalMemory' }, sub: { s: '%1B', demo: '16.6 GB', ...auto } },
    gpu: { name: 'Graphics card', tag: 'GPU', ic: '\uE7F4', demo: .61, m: { Measure: 'UsageMonitor', Alias: 'GPU', MinValue: 0, MaxValue: 100 } },
    vram: { name: 'Video memory', tag: 'VRAM', ic: '\uE7F4', demo: .43, m: (o, e) => ({ Measure: 'UsageMonitor', Alias: 'VRAM', MinValue: 0, MaxValue: Math.max(1, Math.round(e.vram || 8589934592)) }), sub: { s: '%1B', demo: '6.9 GB', ...auto } },
    disk: { name: 'Drive', tag: (o) => (o.drive || 'C:').toUpperCase(), ic: '\uEDA2', demo: .71, m: (o) => ({ Measure: 'FreeDiskSpace', Drive: o.drive || 'C:', InvertMeasure: 1, IgnoreRemovable: 0, UpdateDivider: 30 }), sub: { m: 'Free', mo: (o) => ({ Measure: 'FreeDiskSpace', Drive: o.drive || 'C:', IgnoreRemovable: 0, UpdateDivider: 30 }), s: '%1B free', demo: '412.6 GB free', ...auto } },
    battery: { name: 'Battery', tag: 'BATTERY', ic: '\uE83F', demo: .82, m: { Measure: 'Power', PowerState: 'Percent', MinValue: 0, MaxValue: 100, UpdateDivider: 10 } },
    volume: { name: 'Volume', tag: 'VOLUME', ic: '\uE767', demo: .48, m: { Measure: 'Audio', MinValue: 0, MaxValue: 100 }, act: { MouseScrollUpAction: '[!Audio:SetVolume Src +4]', MouseScrollDownAction: '[!Audio:SetVolume Src -4]', LeftMouseUpAction: '[!Audio:ToggleMute Src]' }, tip: 'Scroll to change · click to mute' },
    wifi: { name: 'Wi-Fi', tag: 'WI-FI', ic: '\uE701', demo: .88, m: { Measure: 'WiFiStatus', WiFiInfoType: 'Quality', MinValue: 0, MaxValue: 100, UpdateDivider: 5 } }
  };
  const srcM = (k, o, e) => (typeof SRC[k].m === 'function' ? SRC[k].m(o, e) : SRC[k].m);
  const tagOf = (k, o) => (o.label || (typeof SRC[k].tag === 'function' ? SRC[k].tag(o) : SRC[k].tag));

  /* ---------- the options an element can have: key → [text, kind, choices / limits] ---------- */
  const sel = (...l) => l.map((x) => (Array.isArray(x) ? x : [x, x]));
  const MSTYLE = ['style', 'Shape', 'sel', sel(['ring', 'Ring'], ['bar', 'Bar'], ['gauge', 'Half gauge'], ['blocks', 'Blocks'], ['number', 'Big number'], ['graph', 'Graph'], ['mini', 'One line'])];
  const LABEL = ['label', 'Own name', 'text', 24], LANG = ['lang', 'Language of the days', 'sel', sel(['en', 'English'], ['local', 'The same as Windows'])];
  const H12 = ['h12', '12 hours (AM / PM)', 'sw'], SECS = ['secs', 'Show seconds', 'sw'];

  function meter(kind, b, o) {
    const S = SRC[kind], m = b.m('Src', srcM(kind, o, b.env)), tag = tagOf(kind, o), act = { act: S.act, tip: S.tip };
    const pct = { m: [m], pct: 1, dec: 0, demo: Math.round(S.demo * 100) + '%' };
    const sub = S.sub && o.detail !== false ? (x, y, px, opt) => b.text(x, y, px, S.sub.s, { m: [S.sub.m ? b.m(S.sub.m, S.sub.mo(o)) : m], dec: S.sub.dec, auto: S.sub.auto, demo: S.sub.demo, c: 'c3', f: o.font2, ...opt }) : null;
    const st = o.style || 'ring';
    if (st === 'ring') {
      b.size(150, 150); b.ring(75, 75, 64, o.thick || 9, m, { demo: S.demo, ...act });
      b.text(75, sub ? 70 : 72, 34, '%1%', { a: 'cc', ...pct, ...act }); b.text(75, sub ? 99 : 101, 11, tag, { a: 'cc', c: 'c3', f: o.font2 });
      if (sub) sub(75, 43, 10, { a: 'cc' });
    } else if (st === 'gauge') {
      b.size(170, 108); b.ring(85, 88, 72, o.thick || 9, m, { from: -180, sweep: 180, demo: S.demo, ...act });
      b.text(85, 68, 32, '%1%', { a: 'cc', ...pct, ...act }); b.text(85, 97, 11, tag, { a: 'cc', c: 'c3', f: o.font2 });
    } else if (st === 'bar') {
      b.size(260, 48); b.text(0, 0, 15, tag, {}); b.text(260, 0, 15, '%1%', { a: 'rt', c: 'c2', ...pct });
      if (sub) sub(180, 3, 11, { a: 'rt' }); b.bar(0, 30, 260, o.thick || 9, m, { demo: S.demo, ...act });
    } else if (st === 'blocks') {
      const n = 20, w = 260 / n; b.size(260, 48); b.text(0, 0, 15, tag, {}); b.text(260, 0, 15, '%1%', { a: 'rt', c: 'c2', ...pct });
      b.raw({ meter: { Meter: 'Shape', X: 0, Y: 28, DynamicVariables: 1 }, shapes: (k) => Array.from({ length: n }, (_, i) => `Rectangle ${R2(i * w * k)},0,${R2((w - 3) * k)},${R2(16 * k)},${R2(2 * k)} | StrokeWidth 0 | Fill Color ${iniC(col(o.c2)).replace(/,\d+$/, '')},([Src:%]>${i * 5}?255:50)`),
        svg: Array.from({ length: n }, (_, i) => `<rect x="${R2(i * w)}" y="28" width="${R2(w - 3)}" height="16" rx="2" fill="${cssC(col(o.c2, S.demo * 20 > i ? 1 : .2))}"/>`).join('') });
    } else if (st === 'number') {
      b.size(170, 98); b.text(0, 0, 60, '%1%', { ...pct, ...act }); b.text(2, 76, 14, tag, { c: 'c2', f: o.font2 });
    } else if (st === 'graph') {
      b.size(260, 104); b.text(0, 0, 15, tag, {}); b.text(260, 0, 15, '%1%', { a: 'rt', c: 'c2', ...pct });
      b.rect(0, 28, 260, 76, { c: 'c3', al: .1, r: 4 }); b.graph(0, 28, 260, 76, m, { seed: S.demo, fill: 1 });
    } else {
      b.size(190, 26); b.icon(13, 13, 17, S.ic, { c: 'c2' }); b.text(34, 13, 15, tag, { a: 'lc' }); b.text(190, 13, 15, '%1%', { a: 'rc', c: 'c2', ...pct, ...act });
    }
  }
  const meterOf = (k, extra = []) => ({ name: SRC[k].name, cat: 'pc', opts: [MSTYLE, LABEL, ['thick', 'Thickness', 'num', 2, 22], ...(SRC[k].sub ? [['detail', 'Show the amount', 'sw']] : []), ...extra], def: { style: 'ring', detail: true, thick: 9 }, build: (b, o) => meter(k, b, o) });

  const timeF = (o, sec) => (o.h12 ? '%#I:%M' : '%H:%M') + (sec ? ':%S' : '');
  const tm = (b, name, f, o) => ({ m: [b.m(name, { Measure: 'Time', Format: f, ...(o.lang === 'local' ? { FormatLocale: 'Local' } : {}) })], demo: () => strf(f, o.lang) });

  const WX = [[0, 'Clear sky', '☀'], [1, 'Mostly clear', '☀'], [2, 'Some clouds', '⛅'], [3, 'Cloudy', '☁'], [45, 'Fog', '🌫'], [48, 'Icy fog', '🌫'], [51, 'Light drizzle', '☂'], [53, 'Drizzle', '☂'], [55, 'Heavy drizzle', '☂'], [56, 'Icy drizzle', '☂'], [57, 'Icy drizzle', '☂'], [61, 'Light rain', '☂'], [63, 'Rain', '☔'], [65, 'Heavy rain', '☔'],
    [66, 'Icy rain', '☔'], [67, 'Icy rain', '☔'], [71, 'Light snow', '❄'], [73, 'Snow', '❄'], [75, 'Heavy snow', '❄'], [77, 'Snow grains', '❄'], [80, 'Showers', '☔'], [81, 'Showers', '☔'], [82, 'Heavy showers', '☔'], [85, 'Snow showers', '❄'], [86, 'Snow showers', '❄'], [95, 'Thunder', '⚡'], [96, 'Thunder and hail', '⚡'], [99, 'Thunder and hail', '⚡']];
  const WXG = (g) => (g === '⛅' ? '☁' : g === '🌫' ? '≋' : g);           // signs Windows' symbol font has
  const wxSub = (i) => WX.map((w) => `"^${w[0]}$":"${i === 2 ? WXG(w[2]) : w[1]}"`).join(',');

  const FEEDS = [['https://feeds.bbci.co.uk/news/world/rss.xml', 'BBC World'], ['https://www.nrk.no/toppsaker.rss', 'NRK Toppsaker'], ['https://www.theguardian.com/world/rss', 'The Guardian'], ['https://www.theverge.com/rss/index.xml', 'The Verge (Atom)'], ['https://feeds.arstechnica.com/arstechnica/index', 'Ars Technica'], ['https://www.pcgamer.com/rss/', 'PC Gamer'], ['https://feeds.feedburner.com/ign/all', 'IGN'], ['own', 'My own address…']];
  const SAYINGS = ['Slow and steady wins the race.', 'A journey of a thousand miles begins with a single step.', 'Little strokes fell great oaks.', 'Fortune favours the bold.', 'The best time to plant a tree was twenty years ago. The second best is now.', 'Many hands make light work.', 'After rain comes sunshine.', 'Still waters run deep.', 'Practice makes perfect.', 'Where there is a will, there is a way.', 'Fall seven times, stand up eight.', 'Well begun is half done.', 'Rome was not built in a day.', 'Every cloud has a silver lining.'];
  const ENGINES = { google: ['Google', 'https://www.google.com/search?q='], bing: ['Bing', 'https://www.bing.com/search?q='], duck: ['DuckDuckGo', 'https://duckduckgo.com/?q='], youtube: ['YouTube', 'https://www.youtube.com/results?search_query='], wiki: ['Wikipedia', 'https://en.wikipedia.org/w/index.php?search='] };
  const safeUrl = (u) => (/^https?:\/\/[^\s"'<>[\]#]+$/i.test(u || '') ? u : '');
  const safePath = (p) => (/["[\]#\r\n]/.test(p || '') ? '' : p || '');

  /* ---------- the elements ---------- */
  const E = {
    digital: { name: 'Digital clock', cat: 'time', opts: [['style', 'Shape', 'sel', sel(['line', 'One line'], ['date', 'With the date'], ['stack', 'Hours above minutes'], ['side', 'Date beside it'])], H12, SECS, LANG], def: { style: 'date' }, build(b, o) {
      const t = tm(b, 'Clock', timeF(o, o.secs), o);
      if (o.style === 'stack') { b.size(190, 214); b.text(95, 52, 112, '%1', { a: 'cc', ...tm(b, 'Hour', o.h12 ? '%I' : '%H', o) }); b.text(95, 156, 112, '%1', { a: 'cc', c: 'c2', ...tm(b, 'Min', '%M', o) }); return; }
      const w = (o.secs ? 300 : 210) + (o.h12 ? 44 : 0);
      if (o.style === 'side') { b.size(w + 150, 84); b.text(0, 42, 72, '%1', { a: 'lc', ...t }); b.rect(w + 6, 14, 2, 56, { r: 1 }); b.text(w + 22, 30, 20, '%1', { a: 'lc', c: 'c2', f: o.font2, ...tm(b, 'Day', '%A', o) }); b.text(w + 22, 56, 15, '%1', { a: 'lc', c: 'c3', f: o.font2, ...tm(b, 'Date', '%#d %B', o) }); return; }
      const d = o.style === 'date'; b.size(w + 20, d ? 112 : 84); b.text((w + 20) / 2, 42, 72, '%1' + (o.h12 ? ' %2' : ''), { a: 'cc', m: [...t.m, ...(o.h12 ? [b.m('AP', { Measure: 'Time', Format: '%p' })] : [])], demo: () => strf(timeF(o, o.secs) + (o.h12 ? ' %p' : ''), o.lang), ...(o.h12 ? { px: 54 } : {}) });
      if (d) b.text((w + 20) / 2, 97, 17, '%1', { a: 'cc', c: 'c2', f: o.font2, ...tm(b, 'Date', '%A, %#d %B', o) });
    } },
    analog: { name: 'Clock with hands', cat: 'time', opts: [['style', 'Face', 'sel', sel(['ticks', 'Lines'], ['num', 'Numbers'], ['roman', 'Roman numbers'], ['dots', 'Dots'], ['bare', 'Only the hands'])], ['secs', 'Second hand', 'sw'], ['rim', 'Rim', 'sw']], def: { style: 'ticks', secs: true, rim: true }, build(b, o) {
      b.size(220, 220); const c = 110, s = o.style, RN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
      if (o.rim) b.circ(c, c, 106, { c: null, sc: 'c2', sw: 3 });
      for (let i = 0; i < 12; i++) {
        const a = (i * 30 - 90) * Math.PI / 180, x = Math.cos(a), y = Math.sin(a);
        if (s === 'ticks') b.line(c + x * (i % 3 ? 90 : 84), c + y * (i % 3 ? 90 : 84), c + x * 98, c + y * 98, { w: i % 3 ? 2 : 4, c: i % 3 ? 'c3' : 'c1' });
        if (s === 'dots') b.circ(c + x * 92, c + y * 92, i % 3 ? 2.5 : 4.5, { c: i % 3 ? 'c3' : 'c2' });
        if (s === 'num' || s === 'roman') b.text(c + x * 86, c + y * 86, s === 'num' ? 20 : 16, s === 'num' ? String(i || 12) : RN[i], { a: 'cc', plain: 1 });
      }
      const t = b.m('Now', { Measure: 'Time' });
      b.hand(c, c, 54, 6, t, 43200, {}); b.hand(c, c, 78, 4, t, 3600, {});
      if (o.secs) b.hand(c, c, 86, 2, t, 60, { c: 'c2', back: 16 }); b.circ(c, c, 5, { c: 'c2' });
    } },
    rings: { name: 'Ring clock', cat: 'time', opts: [H12, SECS, ['thick', 'Thickness', 'num', 3, 20], LANG], def: { secs: true, thick: 8 }, build(b, o) {
      b.size(230, 230); const c = 115, T = (n, f, mx) => b.m(n, { Measure: 'Time', Format: f, MinValue: 0, MaxValue: mx }), d = new Date(), w = o.thick;
      b.ring(c, c, 106, w, b.m('HourF', { Measure: 'Calc', Formula: `((${T('H24', '%H', 23)}%12)+${T('Mi', '%M', 59)}/60)/12`, MinValue: 0, MaxValue: 1 }), { c: 'c1', demo: () => ((new Date().getHours() % 12) + new Date().getMinutes() / 60) / 12 });
      b.ring(c, c, 106 - w - 5, w, b.m('MinF', { Measure: 'Calc', Formula: 'Mi/60', MinValue: 0, MaxValue: 1 }), { c: 'c2', demo: () => new Date().getMinutes() / 60 });
      if (o.secs) { T('Se', '%S', 59); b.ring(c, c, 106 - 2 * (w + 5), w, b.m('SecF', { Measure: 'Calc', Formula: 'Se/60', MinValue: 0, MaxValue: 1 }), { c: 'c3', demo: () => new Date().getSeconds() / 60 }); }
      b.text(c, c - 8, 46, '%1', { a: 'cc', ...tm(b, 'Clock', timeF(o), o) }); b.text(c, c + 28, 13, '%1', { a: 'cc', c: 'c3', f: o.font2, ...tm(b, 'Date', '%a %#d %b', o) });
    } },
    words: { name: 'Clock in words', cat: 'time', opts: [['style', 'Side', 'sel', sel(['l', 'Left'], ['c', 'Middle'], ['r', 'Right'])], ['date', 'Show the date', 'sw'], LANG], def: { style: 'l', date: true }, build(b, o) {
      const h = b.m('HourW', { Measure: 'Time', Format: '%I', Substitute: subst(ONES.slice(1, 13).map((w, i) => [p2(i + 1), w])) }), m = b.m('MinW', { Measure: 'Time', Format: '%M', Substitute: subst(Array.from({ length: 60 }, (_, i) => [p2(i), minWord(i)])) });
      const w = 400, x = { l: 0, c: w / 2, r: w }[o.style]; b.size(w, o.date ? 160 : 130);
      b.text(x, 0, 60, '%1', { a: o.style + 't', m: [h], demo: () => word(new Date().getHours() % 12 || 12) }); b.text(x, 66, 44, '%1', { a: o.style + 't', c: 'c2', m: [m], demo: () => minWord(new Date().getMinutes()) });
      if (o.date) b.text(x, 132, 15, '%1', { a: o.style + 't', c: 'c3', f: o.font2, ...tm(b, 'Date', '%A, %#d %B', o) });
    } },
    date: { name: 'Date', cat: 'time', opts: [['style', 'Shape', 'sel', sel(['big', 'Big number'], ['leaf', 'Calendar leaf'], ['line', 'One line'], ['tall', 'Big weekday'])], LANG], def: { style: 'big' }, build(b, o) {
      const D = (n, f) => tm(b, n, f, o), s = o.style;
      if (s === 'line') { b.size(340, 34); b.text(170, 17, 24, '%1', { a: 'cc', ...D('Date', '%A, %#d %B %Y') }); }
      else if (s === 'leaf') { b.size(130, 140); b.rect(0, 0, 130, 34, { r: 8 }); b.text(65, 17, 16, '%1', { a: 'cc', c: o.bg, f: o.font2, plain: 1, ...D('Mon', '%B') }); b.text(65, 78, 68, '%1', { a: 'cc', ...D('D', '%#d') }); b.text(65, 126, 14, '%1', { a: 'cc', c: 'c3', f: o.font2, ...D('Day', '%A') }); }
      else if (s === 'tall') { b.size(420, 118); b.text(0, 0, 70, '%1', D('Day', '%A')); b.text(4, 88, 20, '%1', { c: 'c2', f: o.font2, ...D('Date', '%#d %B %Y') }); }
      else { b.size(230, 92); b.text(88, 46, 84, '%1', { a: 'rc', ...D('D', '%d') }); b.text(104, 30, 24, '%1', { a: 'lc', c: 'c2', f: o.font2, ...D('Day', '%A') }); b.text(104, 60, 18, '%1', { a: 'lc', c: 'c3', f: o.font2, ...D('Mon', '%B') }); }
    } },
    calendar: { name: 'Month calendar', cat: 'time', opts: [['mon', 'The week starts on Monday', 'sw'], LANG], def: { mon: true }, build(b, o) {
      const cw = 34, ch = 28, top = 62; b.size(cw * 7, top + ch * 6); b.text(cw * 3.5, 14, 20, '%1', { a: 'cc', ...tm(b, 'Head', '%B %Y', o) });
      const n = (k, f) => b.m(k, { Measure: 'Time', Format: f, UpdateDivider: 10 }); n('Dd', '%#d'); n('Ww', '%w'); n('Mm', '%#m'); n('Yy', '%Y');
      const calc = (k, f, x = {}) => b.m(k, { Measure: 'Calc', Formula: f, UpdateDivider: 10, ...x });
      calc('Off', `(Ww-(Dd-1)%7+${o.mon ? 13 : 14})%7`); calc('Len', '(Mm=2)?((((Yy%4=0)&&(Yy%100<>0))||(Yy%400=0))?29:28):(((Mm=4)||(Mm=6)||(Mm=9)||(Mm=11))?30:31)'); calc('Pos', 'Off+Dd-1');
      const t = new Date(), off = (new Date(t.getFullYear(), t.getMonth(), 1).getDay() + (o.mon ? 6 : 0)) % 7, len = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(), pos = off + t.getDate() - 1;
      b.raw({ meter: { Meter: 'Shape', DynamicVariables: 1, X: 0, Y: 0 }, shapes: (k) => [`Ellipse (([Pos:0]%7)*${R2(cw * k)}+${R2(cw * k / 2)}),(Floor([Pos:0]/7)*${R2(ch * k)}+${R2((top + ch / 2) * k)}),${R2(13.5 * k)} | StrokeWidth 0 | Fill Color ${iniC(col(o.c2))}`], svg: `<circle cx="${(pos % 7) * cw + cw / 2}" cy="${Math.floor(pos / 7) * ch + top + ch / 2}" r="13.5" fill="${o.c2}"/>` });
      const L = o.lang === 'local' ? undefined : 'en-GB';
      for (let i = 0; i < 7; i++) b.text(i * cw + cw / 2, 46, 11, new Date(2024, 0, (o.mon ? 1 : 7) + i).toLocaleDateString(L, { weekday: 'short' }).slice(0, 3), { a: 'cc', c: 'c3', f: o.font2, plain: 1 });
      for (let i = 0; i < 42; i++) {
        const name = 'D' + i, x = (i % 7) * cw + cw / 2, y = top + Math.floor(i / 7) * ch + ch / 2, v = i - off + 1, id = 'Day' + i;
        const el = b.text(x, y, 14, '%1', { a: 'cc', id, f: o.font2, m: [name], dec: 0, plain: 1, demo: v > 0 && v <= len ? String(v) : '', c: v === t.getDate() ? o.bg : 'c1' });
        el.c = col(o.c1); el.demoC = v === t.getDate() ? col(o.bg) : null;
        calc(name, `${i}-Off+1`, { IfCondition: `(${name}<1)||(${name}>Len)`, IfTrueAction: `[!HideMeter ${id}]`, IfFalseAction: `[!ShowMeter ${id}]`, IfCondition2: `${name}=Dd`, IfTrueAction2: `[!SetOption ${id} FontColor "${iniC(col(o.bg))}"]`, IfFalseAction2: `[!SetOption ${id} FontColor "${iniC(col(o.c1))}"]` });
      }
    } },
    countdown: { name: 'Countdown', cat: 'time', opts: [['what', 'Counting down to', 'text', 40], ['to', 'Day and time', 'datetime'], ['style', 'Shape', 'sel', sel(['days', 'Only the days'], ['full', 'Days, hours, minutes, seconds'])]], def: { style: 'full', what: 'New Year', to: '' }, build(b, o) {
      const to = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(o.to || '') ? o.to : `${new Date().getFullYear() + 1}-01-01T00:00`;
      b.m('Now', { Measure: 'Time' }); b.m('Goal', { Measure: 'Time', TimeStamp: to.replace('T', ' ') + ':00', TimeStampFormat: '%Y-%m-%d %H:%M:%S' }); b.m('Left', { Measure: 'Calc', Formula: 'Max(0,Goal-Now)' });
      const left = () => Math.max(0, (new Date(to) - Date.now()) / 1000), P = [['Days', 'Floor(Left/86400)', (l) => l / 86400], ['Hours', 'Floor(Left/3600)%24', (l) => (l / 3600) % 24], ['Minutes', 'Floor(Left/60)%60', (l) => (l / 60) % 60], ['Seconds', 'Floor(Left)%60', (l) => l % 60]];
      if (o.style === 'days') { b.size(220, 126); b.text(110, 44, 80, '%1', { a: 'cc', c: 'c2', dec: 0, m: [b.m('Days', { Measure: 'Calc', Formula: P[0][1] })], demo: () => String(Math.floor(left() / 86400)) }); b.text(110, 108, 17, 'days to ' + (o.what || ''), { a: 'cc', f: o.font2, user: 1 }); return; }
      b.size(320, 96); b.text(160, 12, 17, o.what || '', { a: 'cc', f: o.font2, user: 1 });
      P.forEach((p, i) => { const x = 40 + i * 80; b.text(x, 52, 42, '%1', { a: 'cc', c: i ? 'c1' : 'c2', dec: 0, m: [b.m(p[0], { Measure: 'Calc', Formula: p[1] })], demo: () => String(Math.floor(p[2](left()))) }); b.text(x, 86, 11, p[0], { a: 'cc', c: 'c3', f: o.font2 }); });
    } },

    cpu: meterOf('cpu'), ram: meterOf('ram'), gpu: meterOf('gpu'), vram: meterOf('vram'), disk: meterOf('disk', [['drive', 'Drive', 'drive']]), battery: meterOf('battery'), volume: meterOf('volume'), wifi: meterOf('wifi'),
    cores: { name: 'Processor threads', cat: 'pc', opts: [['style', 'Shape', 'sel', sel(['up', 'Standing bars'], ['side', 'Lying bars'])], ['gap', 'Space between', 'num', 1, 8]], def: { style: 'up', gap: 3 }, build(b, o) {
      const n = Math.max(1, Math.min(64, b.env.threads || 16)), dm = (i) => .15 + .7 * Math.abs(Math.sin(i * 2.3 + 1));
      if (o.style === 'up') { const w = Math.max(5, Math.min(16, 260 / n - o.gap)), W = n * (w + o.gap) - o.gap; b.size(W, 104); b.text(0, 0, 14, 'Threads', { c: 'c3', f: o.font2 }); for (let i = 0; i < n; i++) b.bar(i * (w + o.gap), 24, w, 80, b.m('Core' + i, { Measure: 'CPU', Processor: i + 1 }), { up: 1, r: Math.min(3, w / 2), demo: dm(i) }); } else { b.size(220, n * (6 + o.gap)); for (let i = 0; i < n; i++) b.bar(0, i * (6 + o.gap), 220, 6, b.m('Core' + i, { Measure: 'CPU', Processor: i + 1 }), { r: 3, demo: dm(i) }); }
    } },
    network: { name: 'Internet speed', cat: 'pc', opts: [['style', 'Shape', 'sel', sel(['text', 'Down and up'], ['graph', 'With a graph'], ['mini', 'One line'])], ['bits', 'In megabits', 'sw'], ['top', 'Top of the graph (Mbit/s)', 'num', 10, 2500]], def: { style: 'graph', bits: false, top: 100 }, build(b, o) {
      const mx = (o.top || 100) * 1e6 / (o.bits ? 1 : 8), N = (n, k) => b.m(n, { Measure: k, UseBits: o.bits ? 1 : 0, MinValue: 0, MaxValue: mx }), d = N('Down', 'NetIn'), u = N('Up', 'NetOut'), unit = o.bits ? 'bit/s' : 'B/s', v = { dec: 1, auto: '2k' };
      const D = { m: [d], demo: o.bits ? '42.3 Mbit/s' : '5.3 MB/s', ...v }, U = { m: [u], demo: o.bits ? '6.1 Mbit/s' : '764.0 kB/s', ...v };
      if (o.style === 'mini') { b.size(260, 24); b.icon(9, 12, 13, '\uE74B', { c: 'c2' }); b.text(24, 12, 14, '%1' + unit, { a: 'lc', ...D }); b.icon(141, 12, 13, '\uE74A', { c: 'c3' }); b.text(156, 12, 14, '%1' + unit, { a: 'lc', ...U }); return; }
      const g = o.style === 'graph'; b.size(260, g ? 122 : 52); b.icon(12, 24, 18, '\uE74B', { c: 'c2' }); b.text(30, 24, 18, '%1' + unit, { a: 'lc', ...D }); b.icon(146, 24, 18, '\uE74A', { c: 'c3' }); b.text(164, 24, 14, '%1' + unit, { a: 'lc', ...U });
      if (g) { b.rect(0, 46, 260, 76, { c: 'c3', al: .1, r: 4 }); b.graph(0, 46, 260, 76, d, { seed: .3, fill: 1 }); b.graph(0, 46, 260, 76, u, { seed: .12, c: 'c3' }); }
    } },
    system: { name: 'PC at a glance', cat: 'pc', opts: [['cpu', 'Processor', 'sw'], ['ram', 'Memory', 'sw'], ['gpu', 'Graphics card', 'sw'], ['vram', 'Video memory', 'sw'], ['disk', 'Drive', 'sw'], ['drive', 'Which drive', 'drive'], ['style', 'Shape', 'sel', sel(['bars', 'Bars'], ['rings', 'Rings'])]], def: { cpu: true, ram: true, gpu: true, vram: false, disk: true, style: 'bars' }, build(b, o) {
      const l = ['cpu', 'ram', 'gpu', 'vram', 'disk'].filter((k) => o[k]), M = (k) => b.m('S' + k, srcM(k, o, b.env)), pct = (k) => ({ m: [M(k)], pct: 1, dec: 0, demo: Math.round(SRC[k].demo * 100) + '%' }), tag = (k) => tagOf(k, { drive: o.drive });
      if (o.style === 'rings') { b.size(Math.max(1, l.length) * 100 - 12, 106); l.forEach((k, i) => { const x = 44 + i * 100; b.ring(x, 44, 38, 6, M(k), { demo: SRC[k].demo }); b.text(x, 44, 19, '%1%', { a: 'cc', ...pct(k) }); b.text(x, 97, 12, tag(k), { a: 'cc', c: 'c3', f: o.font2 }); }); return; }
      b.size(270, Math.max(1, l.length) * 34 - 8); l.forEach((k, i) => { const y = i * 34; b.text(0, y, 14, tag(k), { f: o.font2 }); b.text(270, y, 14, '%1%', { a: 'rt', c: 'c2', ...pct(k) }); b.bar(0, y + 20, 270, 6, M(k), { demo: SRC[k].demo }); });
    } },
    drives: { name: 'All drives', cat: 'pc', opts: [['free', 'Show what is free', 'sw']], def: { free: true }, build(b, o) {
      const l = (b.env.drives && b.env.drives.length ? b.env.drives : ['C:', 'D:']).slice(0, 12); b.size(270, l.length * 34 - 8);
      l.forEach((d, i) => { const y = i * 34, u = b.m('Used' + i, { Measure: 'FreeDiskSpace', Drive: d, InvertMeasure: 1, IgnoreRemovable: 0, UpdateDivider: 30 }), dm = .2 + .7 * Math.abs(Math.sin(i + 1)); b.text(0, y, 14, d, { f: o.font2, act: { LeftMouseUpAction: `["${d}\\"]` }, tip: 'Open ' + d });
        b.text(270, y, 13, o.free ? '%1B free' : '%1%', o.free ? { a: 'rt', c: 'c2', m: [b.m('Free' + i, { Measure: 'FreeDiskSpace', Drive: d, IgnoreRemovable: 0, UpdateDivider: 30 })], dec: 0, auto: '1', demo: Math.round(900 * (1 - dm)) + ' GB free' } : { a: 'rt', c: 'c2', m: [u], pct: 1, dec: 0, demo: Math.round(dm * 100) + '%' }); b.bar(0, y + 20, 270, 6, u, { demo: dm }); });
    } },
    top: { name: 'Busiest programs', cat: 'pc', opts: [['by', 'Busy with', 'sel', sel(['CPU', 'Processor'], ['RAM', 'Memory'], ['GPU', 'Graphics card'])], ['n', 'How many', 'num', 3, 10]], def: { by: 'CPU', n: 5 }, build(b, o) {
      const demo = ['chrome', 'Discord', 'steam', 'explorer', 'Spotify', 'Code', 'obs64', 'dwm', 'audiodg', 'msedge'], n = Math.max(3, Math.min(10, o.n)); b.size(250, n * 24 + 22); b.text(0, 0, 12, { CPU: 'Processor', RAM: 'Memory', GPU: 'Graphics card' }[o.by] || o.by, { c: 'c3', f: o.font2 });
      for (let i = 0; i < n; i++) { const m = b.m('Top' + i, { Measure: 'UsageMonitor', Alias: o.by, Index: i + 1, UpdateDivider: 2 }); b.text(0, 22 + i * 24, 14, '%1', { m: [m], demo: demo[i], clip: [170, 20] }); b.text(250, 22 + i * 24, 14, o.by === 'RAM' ? `[Top${i}:/1048576,0] MB` : `[Top${i}:1]%`, { a: 'rt', c: 'c2', dyn: 1, demo: o.by === 'RAM' ? 900 - i * 120 + ' MB' : (14 / (i + 1)).toFixed(1) + '%' }); }
    } },
    uptime: { name: 'How long it has been on', cat: 'pc', opts: [LABEL], def: {}, build(b, o) { b.size(220, 52); b.text(0, 0, 12, o.label || 'PC on for', { c: 'c3', f: o.font2, user: 1 }); b.text(0, 18, 25, '%1', { m: [b.m('Up', { Measure: 'Uptime', Format: '%4!i!d %3!i!h %2!i!m' })], demo: '1d 4h 27m' }); } },

    music: { name: 'Now playing', cat: 'music', opts: [['style', 'Shape', 'sel', sel(['card', 'Card'], ['wide', 'One line'], ['cover', 'Big cover'])], ['btns', 'Buttons', 'sw'], ['prog', 'Progress', 'sw']], def: { style: 'card', btns: true, prog: true }, build(b, o) {
      const M = (n, t, x) => b.m(n, { Measure: 'NowPlaying', PlayerName: n === 'Track' ? 'Windows' : '[Track]', PlayerType: t, ...x }); const T = { m: [M('Track', 'Title', { Substitute: '"":"Nothing is playing"' })], demo: 'Moonlight Sonata' }, A = { m: [M('Artist', 'Artist')], demo: 'Beethoven' };
      const btn = (x, y, px, ch, cmd, tip) => b.icon(x, y, px, ch, { act: { LeftMouseUpAction: `[!NowPlaying:${cmd} Track]` }, hover: 'c2', tip });
      const three = (x, y, px) => { if (!o.btns) return; btn(x - px * 2.2, y, px, '\uE892', 'Previous', 'Previous'); M('State', 'State', { Substitute: '"0":"\uE768","1":"\uE769","2":"\uE768"' }); b.icon(x, y, px * 1.3, '%1', { m: ['State'], demo: '\uE769', c: 'c2', act: { LeftMouseUpAction: '[!NowPlaying:TogglePlay Track]' }, tip: 'Play / pause' }); btn(x + px * 2.2, y, px, '\uE893', 'Next', 'Next'); };
      const cov = (x, y, s) => { b.rect(x, y, s, s, { c: 'c3', al: .2, r: Math.min(o.r, 14) }); b.icon(x + s / 2, y + s / 2, s * .4, '\uE8D6', { c: 'c3' }); b.img(x, y, s, s, { m: M('Cover', 'Cover'), r: Math.min(o.r, 14) }); }, prog = (x, y, w) => { if (o.prog) b.bar(x, y, w, 4, M('Prog', 'Progress', { MinValue: 0, MaxValue: 100 }), { demo: .37 }); };
      if (o.style === 'wide') { b.size(420, 44); cov(0, 0, 44); b.text(56, 2, 15, '%1', { ...T, clip: [230, 20] }); b.text(56, 23, 12, '%1', { ...A, c: 'c3', f: o.font2, clip: [230, 18] }); three(362, 22, 14); return; }
      if (o.style === 'cover') { b.size(230, o.btns ? 326 : 288); cov(0, 0, 230); b.text(115, 254, 18, '%1', { a: 'cc', ...T, clip: [230, 24] }); b.text(115, 278, 13, '%1', { a: 'cc', ...A, c: 'c3', f: o.font2, clip: [230, 18] }); prog(0, 236, 230); three(115, 310, 16); return; }
      b.size(340, 108); cov(0, 0, 108); b.text(122, 2, 18, '%1', { ...T, clip: [218, 24] }); b.text(122, 28, 13, '%1', { ...A, c: 'c3', f: o.font2, clip: [218, 18] }); prog(122, 56, 218); three(231, 86, 16);
    } },
    visual: { name: 'Sound waves', cat: 'music', opts: [['style', 'Shape', 'sel', sel(['bars', 'Bars'], ['mirror', 'Up and down'], ['round', 'Around a circle'], ['dots', 'Dots'])], ['bands', 'How many', 'num', 8, 64], ['wide', 'Width', 'num', 160, 1600], ['high', 'Height', 'num', 40, 500], ['sens', 'Sensitivity', 'num', 10, 80], ['port', 'Listen to', 'sel', sel(['Output', 'What the PC plays'], ['Input', 'The microphone'])], ['fps', 'Smoothness', 'sel', sel(['50', 'Light (20 a second)'], ['33', 'Normal (30)'], ['16', 'Very smooth (60)'])]], def: { style: 'bars', bands: 32, wide: 420, high: 120, sens: 35, port: 'Output', fps: '33' }, build(b, o) {
      const n = Math.max(8, Math.min(64, o.bands)), W = o.wide, H = o.high; b.upd = `${+o.fps || 33} | Invisible 1000`; b.still = 1;
      b.m('Audio', { Measure: 'AudioLevel', Port: o.port === 'Input' ? 'Input' : 'Output', FFTSize: 2048, FFTOverlap: 1024, FFTAttack: 20, FFTDecay: 180, Bands: n + 1, FreqMin: 30, FreqMax: 14000, Sensitivity: o.sens });
      for (let i = 0; i < n; i++) b.m('B' + i, { Measure: 'AudioLevel', Parent: 'Audio', Type: 'Band', BandIdx: i + 1 });
      const dm = (i) => .12 + .8 * Math.abs(Math.sin(i * .55 + 1)) * (1 - i / n * .6), c = iniC(col(o.c2)), mix = (i) => { const a = rgb(o.c2), z = rgb(o.c3), t = i / (n - 1); return a.map((v, j) => Math.round(v + (z[j] - v) * t)); }, ci = (i) => [...mix(i), 255];
      const w = W / n, bw = Math.max(1, w * .66), v = (i) => `[B${i}:4]`; let sh, sv;
      if (o.style === 'round') {
        const D = Math.min(W, 520), r0 = D * .26, len = D * .23, c0 = D / 2; b.size(D, D); const at = (i) => { const a = (i / n * 360 - 90) * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; }, lw = Math.max(1.5, r0 * 6.28 / n * .55);
        sh = (k) => Array.from({ length: n }, (_, i) => { const [x, y] = at(i); return `Line ${R2((c0 + x * r0) * k)},${R2((c0 + y * r0) * k)},(${R2((c0 + x * (r0 + 2)) * k)}+${R2(x * len * k)}*${v(i)}),(${R2((c0 + y * (r0 + 2)) * k)}+${R2(y * len * k)}*${v(i)}) | StrokeWidth ${R2(lw * k)} | Stroke Color ${iniC(ci(i))} | StrokeStartCap Round | StrokeEndCap Round`; });
        sv = Array.from({ length: n }, (_, i) => { const [x, y] = at(i), l = r0 + 2 + len * dm(i); return `<line x1="${R2(c0 + x * r0)}" y1="${R2(c0 + y * r0)}" x2="${R2(c0 + x * l)}" y2="${R2(c0 + y * l)}" stroke="${cssC(ci(i))}" stroke-width="${R2(lw)}" stroke-linecap="round"/>`; }).join('');
      } else {
        b.size(W, H); const mir = o.style === 'mirror', dots = o.style === 'dots', mid = H / 2;
        sh = (k) => Array.from({ length: n }, (_, i) => { const x = R2((i * w + (w - bw) / 2) * k), bk = R2(bw * k), hk = H * k; return (dots ? `Ellipse ${R2((i * w + w / 2) * k)},(${R2(hk - bw * k / 2)}-${R2(hk - bw * k)}*${v(i)}),${R2(bk / 2)}` : mir ? `Rectangle ${x},(${R2(mid * k - 1)}-${R2(mid * k - 1)}*${v(i)}),${bk},(2+${R2(hk - 2)}*${v(i)}),${R2(bk / 2)}` : `Rectangle ${x},(${R2(hk - 2)}-${R2(hk - 2)}*${v(i)}),${bk},(2+${R2(hk - 2)}*${v(i)}),${R2(Math.min(bk / 2, 4))}`) + ` | StrokeWidth 0 | Fill Color ${iniC(ci(i))}`; });
        sv = Array.from({ length: n }, (_, i) => { const x = R2(i * w + (w - bw) / 2), h = dm(i) * (H - 2) + 2; return dots ? `<circle cx="${R2(i * w + w / 2)}" cy="${R2(H - bw / 2 - (H - bw) * dm(i))}" r="${R2(bw / 2)}" fill="${cssC(ci(i))}"/>` : `<rect x="${x}" y="${R2(mir ? mid - h / 2 : H - h)}" width="${R2(bw)}" height="${R2(h)}" rx="${R2(mir ? bw / 2 : Math.min(bw / 2, 4))}" fill="${cssC(ci(i))}"/>`; }).join('');
      }
      void c; b.raw({ meter: { Meter: 'Shape', X: 0, Y: 0, DynamicVariables: 1 }, shapes: sh, svg: sv });
    } },

    weather: { name: 'Weather', cat: 'world', opts: [['place', 'Place', 'place'], ['style', 'Shape', 'sel', sel(['now', 'Now'], ['days', 'Now and the next days'], ['mini', 'One line'])], ['f', 'Fahrenheit', 'sw']], def: { style: 'days', place: null }, build(b, o) {
      const p = o.place && isFinite(o.place.lat) && isFinite(o.place.lon) ? o.place : { name: 'Choose a place', lat: 59.91, lon: 10.75 }, u = o.f ? '°F' : '°';
      b.m('Wx', { Measure: 'WebParser', URL: `https://api.open-meteo.com/v1/forecast?latitude=${(+p.lat).toFixed(3)}&longitude=${(+p.lon).toFixed(3)}&current=temperature_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&wind_speed_unit=ms&timezone=auto&forecast_days=4${o.f ? '&temperature_unit=fahrenheit' : ''}`, UpdateRate: 1200, JsonPointer: 1, LogSubstringErrors: 0 });
      const J = (n, ptr, x) => b.m(n, { Measure: 'WebParser', URL: '[Wx]', JsonPointer: ptr, ...x }), sub = (i) => ({ RegExpSubstitute: 1, Substitute: wxSub(i) });
      const T = { m: [J('Temp', '/current/temperature_2m')], dec: 0, num: 1, demo: '14' + u }, G = (n, ptr, d) => ({ f: 'Segoe UI Symbol', wt: 400, plain: 1, c: 'c2', m: [J(n, ptr, sub(2))], demo: d }), W = { m: [J('Txt', '/current/weather_code', sub(1))], demo: 'Some clouds' };
      if (o.style === 'mini') { b.size(250, 30); b.text(14, 15, 22, '%1', { a: 'cc', ...G('Ico', '/current/weather_code', '☁') }); b.text(34, 15, 20, '%1' + u, { a: 'lc', ...T }); b.text(90, 15, 13, '%1', { a: 'lc', c: 'c3', f: o.font2, ...W }); return; }
      const d = o.style === 'days'; b.size(270, d ? 186 : 104); b.text(42, 48, 62, '%1', { a: 'cc', ...G('Ico', '/current/weather_code', '☁') }); b.text(96, 0, 52, '%1' + u, T); b.text(98, 60, 15, '%1', W); b.text(98, 81, 12, p.name, { c: 'c3', f: o.font2, user: 1 }); b.text(270, 81, 12, '%1 m/s', { a: 'rt', c: 'c3', f: o.font2, m: [J('Wind', '/current/wind_speed_10m')], dec: 0, num: 1, demo: '4 m/s' });
      if (d) { b.rect(0, 108, 270, 1, { c: 'c3', al: .4 }); for (let i = 1; i < 4; i++) { const x = 45 + (i - 1) * 90, dd = new Date(Date.now() + i * 864e5); b.text(x, 124, 12, '%1', { a: 'cc', c: 'c3', f: o.font2, m: [b.m('N' + i, { Measure: 'Time', TimeStamp: `([Base:Timestamp]+${i * 86400})`, DynamicVariables: 1, Format: '%a' })], demo: dd.toLocaleDateString('en-GB', { weekday: 'short' }) }); b.text(x, 148, 24, '%1', { a: 'cc', ...G('I' + i, `/daily/weather_code/${i}`, ['☀', '☂', '☁'][i - 1]) }); b.text(x, 174, 13, '%1° / %2°', { a: 'cc', f: o.font2, m: [J('Hi' + i, `/daily/temperature_2m_max/${i}`), J('Lo' + i, `/daily/temperature_2m_min/${i}`)], dec: 0, num: 1, demo: `${15 + i}° / ${7 + i}°` }); } b.ms = new Map([['Base', { Measure: 'Time', Format: '%a' }], ...b.ms]); }
    } },
    news: { name: 'News headlines', cat: 'world', opts: [['feed', 'From', 'sel', FEEDS], ['url', 'My own address (RSS)', 'text', 300], ['n', 'How many', 'num', 3, 10], ['wide', 'Width', 'num', 240, 700]], def: { feed: FEEDS[0][0], n: 5, wide: 400 }, build(b, o) {
      const u = safeUrl(o.feed === 'own' ? o.url : o.feed) || FEEDS[0][0], n = Math.max(3, Math.min(10, o.n)), name = o.feed === 'own' ? 'Headlines' : (FEEDS.find((f) => f[0] === o.feed) || FEEDS[0])[1].replace(' (Atom)', '');
      // <item> (RSS) and <entry> (Atom); a link is only taken when it holds nothing but an address
      const one = '(?(?=.*<(?:item|entry)[ >]).*<(?:item|entry)[ >].*<title[^>]*>\\s*(?:<!\\[CDATA\\[)?\\s*(.*)\\s*(?:\\]\\]>)?\\s*</title>.*<link[^>h]*(?:href="|>)\\s*(?:<!\\[CDATA\\[)?\\s*(https?://[^\\s<>"\\[\\]]+)[\\s<>"\\]])';
      b.m('Feed', { Measure: 'WebParser', URL: u, RegExp: '(?siU)' + one.repeat(n), UpdateRate: 900, LogSubstringErrors: 0, DecodeCharacterReference: 1 });
      b.size(o.wide, 26 + n * 26); b.text(0, 0, 13, name, { c: 'c2', f: o.font2 }); const D = ['A quiet morning at the harbour', 'New space telescope sends its first pictures', 'Old library opens its doors again', 'Scientists find a new kind of frog', 'City plants ten thousand trees', 'The longest night of the year', 'A bridge turns one hundred', 'Snow in the mountains', 'Chess final ends in a draw', 'A whale visits the fjord'];
      for (let i = 0; i < n; i++) { const l = b.m('L' + i, { Measure: 'WebParser', URL: '[Feed]', StringIndex: i * 2 + 2 }); b.text(0, 26 + i * 26, 15, '%1', { m: [b.m('H' + i, { Measure: 'WebParser', URL: '[Feed]', StringIndex: i * 2 + 1, DecodeCharacterReference: 1, Substitute: '"<![CDATA[":"","]]>":""' })], demo: D[i], clip: [o.wide, 21], hover: 'c2', dyn: 1, act: { LeftMouseUpAction: `["[${l}]"]` }, tip: 'Read it' }); }
    } },
    quote: { name: 'A saying a day', cat: 'world', opts: [['own', 'My own lines (one saying on each line)', 'area', 1500], ['wide', 'Width', 'num', 200, 900], ['style', 'Side', 'sel', sel(['c', 'Middle'], ['l', 'Left'], ['r', 'Right'])]], def: { wide: 420, style: 'c', own: '' }, build(b, o) {
      const l = (o.own || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 31), list = l.length ? l : SAYINGS, day = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 864e5), x = { l: 0, c: o.wide / 2, r: o.wide }[o.style];
      b.m('Nr', { Measure: 'Time', Format: '%j', UpdateDivider: 60 }); b.m('Pick', { Measure: 'Calc', Formula: `Nr%${list.length}`, UpdateDivider: 60 });
      b.size(o.wide, 84); list.forEach((t, i) => { const id = 'Say' + i; b.text(x, 42, 20, t, { a: o.style + 'c', id, user: 1, wrap: [o.wide, 84], hidden: 1, skip: i !== day % list.length }); }); const pick = b.ms.get('Pick'); list.forEach((_, i) => { const s = i ? String(i + 1) : ''; pick['IfCondition' + s] = `Pick=${i}`; pick['IfTrueAction' + s] = `[!ShowMeter Say${i}]`; pick['IfFalseAction' + s] = `[!HideMeter Say${i}]`; });
    } },
    hello: { name: 'Greeting', cat: 'world', opts: [['who', 'Your name', 'text', 30], ['date', 'Show the date', 'sw'], LANG], def: { who: '', date: true }, build(b, o) {
      const g = (h) => (h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'); b.size(440, o.date ? 78 : 50);
      b.text(220, 24, 36, '%1' + (o.who ? ', ' + o.who : ''), { a: 'cc', user: 1, m: [b.m('Hello', { Measure: 'Time', Format: '%H', Substitute: subst(Array.from({ length: 24 }, (_, i) => [p2(i), g(i)])) })], demo: () => g(new Date().getHours()) + (o.who ? ', ' + o.who : '') });
      if (o.date) b.text(220, 64, 16, '%1', { a: 'cc', c: 'c2', f: o.font2, ...tm(b, 'Date', 'It is %A, %#d %B', o) });
    } },

    launcher: { name: 'Program shortcuts', cat: 'tools', opts: [['items', 'Shortcuts', 'items'], ['style', 'Shape', 'sel', sel(['row', 'In a row'], ['col', 'In a column'], ['grid', 'Grid, four wide'], ['list', 'List with names'])], ['px', 'Icon size', 'num', 24, 96], ['names', 'Names under the icons', 'sw']], def: { style: 'row', px: 48, names: false, items: [] }, build(b, o) {
      const real = (o.items || []).filter((i) => (i.url ? safeUrl(i.path) : safePath(i.path))), l = real.length ? real : [{ name: 'Games', ic: '\uE7FC' }, { name: 'Music', ic: '\uE8D6' }, { name: 'Files', ic: '\uE8B7' }, { name: 'Web', ic: '\uE774' }], s = o.px, list = o.style === 'list', g = s * .34, cell = s + g + (o.names && !list ? 18 : 0), low = o.names && !list ? 20 : 0, n = l.length;
      const cols = o.style === 'col' || list ? 1 : o.style === 'grid' ? Math.min(4, n) : n, rows = Math.ceil(n / cols); b.size(list ? s + 160 : cols * cell - (cell - s) + (o.names ? 18 : 0), rows * (s + low + g) - g);
      l.forEach((it, i) => { const x = (i % cols) * cell + (o.names && !list ? 9 : 0), y = Math.floor(i / cols) * (s + low + g), act = it.path ? { act: { LeftMouseUpAction: `["${it.url ? safeUrl(it.path) : safePath(it.path)}"]` }, tip: it.name } : {};
        if (it.png) b.img(x, y, s, s, { file: it.png, src: it.data, ...act, hoverA: 1 }); else b.icon(x + s / 2, y + s / 2, s * .72, it.ic || (it.url ? '\uE774' : it.dir ? '\uE8B7' : '\uE756'), { c: 'c2', hover: 'c1', ...act });
        if (list) b.text(s + 12, y + s / 2, 16, it.name, { a: 'lc', user: 1, clip: [148, 22], ...act }); else if (o.names) b.text(x + s / 2, y + s + 12, 11, it.name, { a: 'cc', f: o.font2, user: 1, clip: [cell - 4, 16] }); });
    } },
    search: { name: 'Search box', cat: 'tools', opts: [['eng', 'Search with', 'sel', Object.entries(ENGINES).map(([k, v]) => [k, v[0]])], ['wide', 'Width', 'num', 180, 700]], def: { eng: 'google', wide: 320 }, build(b, o) {
      const e = ENGINES[o.eng] || ENGINES.google, W = o.wide; b.size(W, 40); b.rect(0, 0, W, 40, { c: 'c3', al: .16, r: 20, sc: 'c2', sal: .7, sw: 1 }); b.icon(22, 20, 15, '\uE721', { c: 'c2' });
      const act = { LeftMouseUpAction: '[!CommandMeasure Box "ExecuteBatch 1"]' }; b.text(42, 20, 15, 'Search ' + e[0] + '…', { a: 'lc', c: 'c3', f: o.font2, plain: 1, act, tip: 'Type, then press Enter', clip: [W - 60, 22] });
      b.box = (k, pad) => ({ Measure: 'InputText', X: R2((42 + pad) * k), Y: R2((9 + pad) * k), W: R2((W - 62) * k), H: R2(22 * k), FontFace: o.font2, FontSize: R2(15 * k * .75), FontColor: iniC(col(o.c1)), SolidColor: iniC(col(o.bg)), FocusDismiss: 1, Command1: `["${e[1]}$UserInput$"]` });
    } },
    power: { name: 'Lock, sleep, shut down', cat: 'tools', opts: [['px', 'Size', 'num', 16, 60], ['lock', 'Lock', 'sw'], ['sleep', 'Sleep', 'sw'], ['again', 'Restart', 'sw'], ['off', 'Shut down', 'sw'], ['col', 'In a column', 'sw']], def: { px: 26, lock: true, sleep: true, again: true, off: true }, build(b, o) {
      const l = [['lock', '\uE72E', 'Lock', '["rundll32.exe" "user32.dll,LockWorkStation"]'], ['sleep', '\uE708', 'Sleep', '["rundll32.exe" "powrprof.dll,SetSuspendState 0,1,0"]'], ['again', '\uE777', 'Restart', '["shutdown.exe" "/r /t 0"]'], ['off', '\uE7E8', 'Shut down', '["shutdown.exe" "/s /t 0"]']].filter((x) => o[x[0]]), s = o.px, st = s * 1.8, n = Math.max(1, l.length), long = n * st - st + s * 1.2; b.size(o.col ? s * 1.2 : long, o.col ? long : s * 1.2);
      l.forEach((x, i) => { const a = s * .6 + i * st, sure = x[0] !== 'lock'; b.icon(o.col ? s * .6 : a, o.col ? a : s * .6, s, x[1], { hover: 'c2', act: { [sure ? 'LeftMouseDoubleClickAction' : 'LeftMouseUpAction']: x[3] }, tip: x[2] + (sure ? ' (double-click)' : '') }); });
    } },
    bin: { name: 'Recycle Bin', cat: 'tools', opts: [['style', 'Shape', 'sel', sel(['full', 'Icon and amount'], ['icon', 'Only the icon'])], ['px', 'Icon size', 'num', 24, 90]], def: { style: 'full', px: 44 }, build(b, o) {
      const s = o.px, act = { act: { LeftMouseUpAction: '[!RecycleManager:OpenBin Bin]', MiddleMouseUpAction: '[!RecycleManager:EmptyBin Bin]' }, tip: 'Click: open · middle click: empty (Windows asks first)' }; b.m('Bin', { Measure: 'RecycleManager', RecycleType: 'Count', UpdateDivider: 5 });
      if (o.style === 'icon') { b.size(s, s); b.icon(s / 2, s / 2, s * .86, '\uE74D', { c: 'c2', ...act }); return; }
      b.size(s + 130, Math.max(s, 40)); const y = Math.max(s, 40) / 2; b.icon(s / 2, y, s * .86, '\uE74D', { c: 'c2', ...act }); b.text(s + 12, y - 9, 16, '%1 items', { a: 'lc', m: ['Bin'], dec: 0, num: 1, demo: '12 items' }); b.text(s + 12, y + 11, 12, '%1B', { a: 'lc', c: 'c3', f: o.font2, m: [b.m('BinSize', { Measure: 'RecycleManager', RecycleType: 'Size', UpdateDivider: 5 })], dec: 1, auto: '1', num: 1, demo: '84.2 MB' });
    } },
    note: { name: 'Note', cat: 'deco', opts: [['text', 'Text', 'area', 2000], ['px', 'Text size', 'num', 9, 120], ['wide', 'Width', 'num', 80, 1200], ['high', 'Height', 'num', 30, 900], ['style', 'Side', 'sel', sel(['l', 'Left'], ['c', 'Middle'], ['r', 'Right'])]], def: { text: 'Write something here', px: 20, wide: 260, high: 120, style: 'l' }, build(b, o) { b.size(o.wide, o.high); b.text({ l: 0, c: o.wide / 2, r: o.wide }[o.style], 0, o.px, o.text || '', { a: o.style + 't', user: 1, wrap: [o.wide, o.high] }); } },
    picture: { name: 'Picture', cat: 'deco', opts: [['pic', 'Picture', 'pic'], ['wide', 'Width', 'num', 40, 1600], ['high', 'Height', 'num', 40, 1200], ['rim', 'Frame', 'sw']], def: { wide: 260, high: 180, rim: true, pic: null }, build(b, o) {
      const W = o.wide, H = o.high; b.size(W, H); const ok = o.pic && safePath(o.pic.path); if (!ok) { b.rect(0, 0, W, H, { c: 'c3', al: .18, r: o.r }); b.icon(W / 2, H / 2, Math.min(W, H) * .34, '\uE91B', { c: 'c3' }); } else b.img(0, 0, W, H, { file: o.pic.png, src: o.pic.data, r: o.r }); if (o.rim) b.rect(0, 0, W, H, { c: null, sc: 'c2', sw: 2, r: o.r });
    } },
    shape: { name: 'Line, frame or circle', cat: 'deco', opts: [['style', 'Shape', 'sel', sel(['line', 'Line'], ['frame', 'Frame'], ['panel', 'Filled panel'], ['circle', 'Circle'], ['corners', 'Four corners'], ['rule', 'Line with a diamond'])], ['wide', 'Width', 'num', 4, 3000], ['high', 'Height', 'num', 2, 1600], ['thick', 'Thickness', 'num', 1, 20]], def: { style: 'rule', wide: 300, high: 100, thick: 2 }, build(b, o) {
      const W = o.wide, H = o.high, t = o.thick, s = o.style; if (s === 'line') { b.size(W, t); b.rect(0, 0, W, t, { r: t / 2 }); return; } if (s === 'rule') { b.size(W, 16); b.rect(0, 8 - t / 2, W / 2 - 14, t, {}); b.rect(W / 2 + 14, 8 - t / 2, W / 2 - 14, t, {}); b.text(W / 2, 8, 14, '◆', { a: 'cc', f: 'Segoe UI Symbol', c: 'c2', plain: 1 }); return; }
      b.size(W, H); if (s === 'frame') b.rect(0, 0, W, H, { c: null, sc: 'c2', sw: t, r: o.r }); else if (s === 'panel') b.rect(0, 0, W, H, { c: 'bg', al: o.bgo / 100, r: o.r }); else if (s === 'circle') { const r = Math.min(W, H) / 2; b.circ(W / 2, H / 2, r - t / 2, { c: null, sc: 'c2', sw: t }); } else { const l = Math.min(W, H) * .25; [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]].forEach(([x, y, a, c]) => { b.rect(a > 0 ? x : x - l, c > 0 ? y : y - t, l, t, {}); b.rect(a > 0 ? x : x - t, c > 0 ? y : y - l, t, l, {}); }); }
    } }
  };
  const CATS = [['time', 'Time'], ['pc', 'My PC'], ['music', 'Music'], ['world', 'World'], ['tools', 'Buttons'], ['deco', 'Text & pictures']];

  /* ---------- one element with everything filled in ---------- */
  const STYLE_KEYS = ['c1', 'c2', 'c3', 'bg', 'plate', 'bgo', 'r', 'bw', 'font', 'font2', 'wt', 'eff', 'sp', 'up'];
  const opts = (it) => { const l = look(it.look), o = { pad: l.plate === 'none' ? 4 : 18, scale: 100, ...E[it.kind].def }; STYLE_KEYS.forEach((k) => { o[k] = l[k]; }); Object.entries(it.o || {}).forEach(([k, v]) => { if (v !== undefined) o[k] = v; }); return o; };
  function make(it, env) { const o = opts(it), b = board(o, env || {}); E[it.kind].build(b, o); return b; }

  /* ---------- → Rainmeter ---------- */
  const clean = (s) => String(s ?? '').replace(/\r/g, '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '');
  // what somebody types is only ever text: signs with a meaning in Rainmeter go in by their number
  const lit = (s) => clean(s).replace(/[#[\]%"$]/g, (c) => `[\\${c.charCodeAt(0)}]`).replace(/\n/g, '#CRLF#');
  const ALIGN = { lt: 'LeftTop', ct: 'CenterTop', rt: 'RightTop', lc: 'LeftCenter', cc: 'CenterCenter', rc: 'RightCenter' };
  const rad = (d) => R2(d * 100 * Math.PI / 180) / 100;
  function ini(it, env) {
    const b = make(it, env), o = b.o, k = Math.max(.3, Math.min(5, o.scale / 100)), pad = o.pad, n = (v) => R2(v * k), at = (v) => R2((v + pad) * k), W = Math.ceil((b.w + pad * 2) * k), H = Math.ceil((b.h + pad * 2) * k);
    const out = [], sec = (name, obj) => { out.push(`[${name}]`); Object.entries(obj).forEach(([a, v]) => { if (v !== undefined && v !== null && v !== '') out.push(`${a}=${v}`); }); out.push(''); };
    sec('Rainmeter', { Update: b.upd, SyntaxVersion: 2, SkinWidth: W, SkinHeight: H });
    sec('Metadata', { Name: E[it.kind].name, Author: 'The Windows Book', Information: 'Made in The Windows Book. Change it there: the book writes this file again.' });
    if (o.sp || o.up) b.els.forEach((e) => { if (e.k === 'text' && !e.plain) { e.sp = o.sp; e.up = o.up; } });
    b.ms.forEach((v, name) => sec(name, v));
    if (b.box) sec('Box', b.box(k, pad));
    let i = 0; const meter = (obj, e = {}) => { const id = e.id || 'M' + ++i, act = { ...(e.act || {}) };
      if (e.hover) { const c = iniC(col(o[e.hover])); act.MouseOverAction = `[!SetOption ${id} FontColor "${c}"][!UpdateMeter ${id}][!Redraw]`; act.MouseLeaveAction = `[!SetOption ${id} FontColor "${iniC(e.c)}"][!UpdateMeter ${id}][!Redraw]`; }
      if (e.hoverA) { act.MouseOverAction = `[!SetOption ${id} ImageAlpha 190][!UpdateMeter ${id}][!Redraw]`; act.MouseLeaveAction = `[!SetOption ${id} ImageAlpha 255][!UpdateMeter ${id}][!Redraw]`; }
      sec(id, { ...obj, ...act, ToolTipText: e.tip ? lit(e.tip) : undefined }); };
    const shape = (s, x) => ({ Meter: 'Shape', X: 0, Y: 0, Shape: s, ...x });
    /* the plate; with no plate a see-through one still takes the mouse, so the element can be dragged */
    if (o.plate === 'none') meter({ Meter: 'Image', X: 0, Y: 0, W, H, SolidColor: '0,0,0,1' }); else {
      const bw = o.bw * k, a = o.bgo / 100, fill = o.plate === 'outline' ? iniC(col(o.bg, a * .35)) : iniC(col(o.bg, a)), box = `Rectangle ${R2(bw / 2)},${R2(bw / 2)},${R2(W - bw)},${R2(H - bw)},${R2(o.r * k)}`, stroke = bw ? `StrokeWidth ${R2(bw)} | Stroke Color ${iniC(col(o.c2, o.plate === 'outline' ? .95 : .45))}` : 'StrokeWidth 0';
      meter(o.plate === 'gradient' ? shape(`${box} | Fill LinearGradient Grad | ${stroke}`, { Grad: `270 | ${iniC(col(o.bg, a))} ; 0.0 | ${iniC([...shade(o.bg, o.c2), Math.round(a * 255)])} ; 1.0` }) : shape(`${box} | Fill Color ${fill} | ${stroke}`)); }
    const arc = (e, r) => { const a0 = e.from * Math.PI / 180, a1 = (e.from + e.sweep) * Math.PI / 180; return `Arc ${at(e.cx + Math.cos(a0) * r)},${at(e.cy + Math.sin(a0) * r)},${at(e.cx + Math.cos(a1) * r)},${at(e.cy + Math.sin(a1) * r)},${n(r)},${n(r)},0,0,${e.sweep > 180 ? 1 : 0}`; };
    b.els.forEach((e) => {
      if (e.k === 'text') {
        const v = { Meter: 'String', X: at(e.x), Y: at(e.y), StringAlign: ALIGN[e.a], FontFace: e.f, FontSize: R2(e.px * k * .75), FontColor: iniC(e.c), FontWeight: e.wt, AntiAlias: 1, StringCase: e.up ? 'Upper' : undefined };
        (e.m || []).forEach((m, j) => { v['MeasureName' + (j ? j + 1 : '')] = m; });
        v.Text = e.user ? (e.m && e.s.startsWith('%1') ? '%1' + lit(e.s.slice(2)) : lit(e.s)) : clean(e.s);
        if (e.pct) { v.Text = `[${e.m[0]}:%,0]%`; delete v.MeasureName; v.DynamicVariables = 1; } if (e.dec !== undefined) v.NumOfDecimals = e.dec;
        // a number read from the web is text to Rainmeter: round it with [Measure:decimals]
        if (e.num && e.dec !== undefined && !e.auto && (e.m || []).length && e.m.every((m) => (b.ms.get(m) || {}).Measure === 'WebParser')) { v.Text = v.Text.replace(/%(\d)/g, (x, j) => `[${e.m[j - 1]}:${e.dec}]`); e.m.forEach((m, j) => delete v['MeasureName' + (j ? j + 1 : '')]); v.DynamicVariables = 1; }
        if (e.auto) v.AutoScale = e.auto; if (e.dyn || e.user) v.DynamicVariables = 1;
        if (e.clip) { const [w, h] = e.clip; v.ClipString = 1; v.W = n(w); v.H = n(h); } if (e.wrap) { v.ClipString = 2; v.W = n(e.wrap[0]); v.ClipStringW = n(e.wrap[0]); v.ClipStringH = n(e.wrap[1]); }
        if (e.hidden) v.Hidden = 1;
        let s = 0; const inl = (x) => { s += 1; v['InlineSetting' + (s > 1 ? s : '')] = x; };
        if (e.sp) inl(`CharacterSpacing | 0 | ${n(e.sp)}`);
        if (o.eff === 'glow' && e.f !== ICO) inl(`Shadow | 0 | 0 | ${n(6)} | ${iniC([e.c[0], e.c[1], e.c[2], 235])}`);
        if (o.eff === 'shadow') inl(`Shadow | ${n(1)} | ${n(1)} | ${n(2.5)} | 0,0,0,190`);
        if (o.eff === 'outline') { v.StringEffect = 'Border'; v.FontEffectColor = iniC(col(o.bg)); }
        meter(v, e);
      } else if (e.k === 'rect') {
        const sw = e.sc ? e.sw * k : 0; meter(shape(`Rectangle ${R2(at(e.x) + sw / 2)},${R2(at(e.y) + sw / 2)},${R2(n(e.w) - sw)},${R2(n(e.h) - sw)},${n(e.r)} | Fill Color ${e.c ? iniC(e.c) : '0,0,0,0'} | StrokeWidth ${R2(sw)}${sw ? ` | Stroke Color ${iniC(e.sc)}` : ''}`), e);
      } else if (e.k === 'circ') {
        const st = e.sc ? `StrokeWidth ${n(e.sw)} | Stroke Color ${iniC(e.sc)}` : 'StrokeWidth 0', f = `Fill Color ${e.c ? iniC(e.c) : '0,0,0,0'}`;
        meter(shape(e.sweep && e.sweep < 360 ? `${arc(e, e.r)} | ${f} | ${st}` : `Ellipse ${at(e.cx)},${at(e.cy)},${n(e.r)} | ${f} | ${st}`), e);
      } else if (e.k === 'line') meter(shape(`Line ${at(e.x1)},${at(e.y1)},${at(e.x2)},${at(e.y2)} | StrokeWidth ${n(e.w)} | Stroke Color ${iniC(e.c)} | StrokeStartCap Round | StrokeEndCap Round`), e);
      else if (e.k === 'ring') meter({ Meter: 'Roundline', MeasureName: e.m, X: at(e.cx - e.r - e.w), Y: at(e.cy - e.r - e.w), W: n((e.r + e.w) * 2), H: n((e.r + e.w) * 2), StartAngle: rad(e.from), RotationAngle: rad(e.sweep), LineStart: n(e.r - e.w / 2), LineLength: n(e.r + e.w / 2), LineColor: iniC(e.c), Solid: 1, AntiAlias: 1 }, e);
      else if (e.k === 'hand') meter({ Meter: 'Roundline', MeasureName: e.m, X: at(0), Y: at(0), W: n(e.cx * 2), H: n(e.cy * 2), StartAngle: rad(-90), RotationAngle: 6.2832, ValueRemainder: e.rem, LineStart: n(-e.back), LineLength: n(e.len), LineWidth: n(e.w), LineColor: iniC(e.c), Solid: 0, AntiAlias: 1 }, e);
      else if (e.k === 'bar') { const L = `[${e.m}:%]/100`; meter(shape(e.up ? `Rectangle ${at(e.x)},(${R2(at(e.y) + n(e.h))}-${n(e.h)}*${L}),${n(e.w)},(${n(e.h)}*${L}),${n(e.r)}` + ` | StrokeWidth 0 | Fill Color ${iniC(e.c)}` : `Rectangle ${at(e.x)},${at(e.y)},(${n(e.w)}*${L}),${n(e.h)},${n(e.r)} | StrokeWidth 0 | Fill Color ${iniC(e.c)}`, { DynamicVariables: 1 }), e); }
      else if (e.k === 'graph') { const box = { X: at(e.x), Y: at(e.y), W: n(e.w), H: n(e.h) }; if (e.fill) meter({ Meter: 'Histogram', MeasureName: e.m, ...box, PrimaryColor: iniC([e.c[0], e.c[1], e.c[2], 70]), AntiAlias: 1 }); meter({ Meter: 'Line', MeasureName: e.m, ...box, LineWidth: R2(1.6 * k), LineColor: iniC(e.c), AntiAlias: 1 }, e); }
      else if (e.k === 'img') {
        const box = { X: at(e.x), Y: at(e.y), W: n(e.w), H: n(e.h) }, v = { Meter: 'Image', ...box, AntiAlias: 1, PreserveAspectRatio: 2 };
        if (e.m) v.MeasureName = e.m; else v.ImageName = `#@#pics\\${e.file}`;
        if (e.r) { const id = 'Mask' + ++i; sec(id, { Meter: 'Shape', ...box, Shape: `Rectangle 0,0,${n(e.w)},${n(e.h)},${n(e.r)} | StrokeWidth 0 | Fill Color 255,255,255,255` }); v.X = 0; v.Y = 0; v.Container = id; }
        meter(v, e);
      } else if (e.k === 'raw') { const v = { ...e.meter, X: at(e.meter.X || 0), Y: at(e.meter.Y || 0) }; e.shapes(k).forEach((s, j) => { v['Shape' + (j ? j + 1 : '')] = s; }); meter(v, e); }
    });
    return { ini: out.join('\r\n'), w: W, h: H };
  }
  const shade = (a, z) => { const x = rgb(a), y = rgb(z); return x.map((v, i) => Math.round(v + (y[i] - v) * .22)); };

  /* ---------- → the preview ---------- */
  const val = (d) => (typeof d === 'function' ? d() : d);
  function html(it, env) {
    const b = make(it, env), o = b.o, pad = o.pad, W = b.w + pad * 2, H = b.h + pad * 2; let svg = '', top = ''; const gid = 'rg' + Math.random().toString(36).slice(2, 8);
    const flush = () => { if (svg) { top += `<svg width="${R2(W)}" height="${R2(H)}" viewBox="${-pad} ${-pad} ${R2(W)} ${R2(H)}">${svg}</svg>`; svg = ''; } };
    const P = (cx, cy, r, a) => `${R2(cx + Math.cos(a * Math.PI / 180) * r)} ${R2(cy + Math.sin(a * Math.PI / 180) * r)}`, arc = (cx, cy, r, from, sw) => (sw >= 359.9 ? `M${P(cx, cy, r, from)}A${r} ${r} 0 1 1 ${P(cx, cy, r, from + 180)}A${r} ${r} 0 1 1 ${P(cx, cy, r, from)}` : `M${P(cx, cy, r, from)}A${r} ${r} 0 ${sw > 180 ? 1 : 0} 1 ${P(cx, cy, r, from + sw)}`);
    if (o.plate !== 'none') { const bw = o.bw, a = o.bgo / 100, f = o.plate === 'outline' ? cssC(col(o.bg, a * .35)) : o.plate === 'gradient' ? `url(#${gid})` : cssC(col(o.bg, a)); svg += (o.plate === 'gradient' ? `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cssC(col(o.bg, a))}"/><stop offset="1" stop-color="${cssC([...shade(o.bg, o.c2), a * 255])}"/></linearGradient></defs>` : '') + `<rect x="${bw / 2 - pad}" y="${bw / 2 - pad}" width="${W - bw}" height="${H - bw}" rx="${o.r}" fill="${f}" ${bw ? `stroke="${cssC(col(o.c2, o.plate === 'outline' ? .95 : .45))}" stroke-width="${bw}"` : ''}/>`; }
    b.els.forEach((e) => {
      const c = e.c && cssC(e.c);
      if (e.k === 'text') {
        if (e.skip) return; flush(); const t = e.m || e.demo !== undefined ? val(e.demo) : e.s, up = o.up && !e.plain, w = e.clip || e.wrap, ax = e.a[0], x = e.x + pad - (w && ax !== 'l' ? (ax === 'c' ? w[0] / 2 : w[0]) : 0), cc = e.demoC ? cssC(e.demoC) : c;
        const eff = o.eff === 'glow' && e.f !== ICO ? `text-shadow:0 0 9px ${cc}` : o.eff === 'shadow' ? 'text-shadow:1px 1px 3px rgba(0,0,0,.75)' : o.eff === 'outline' ? `text-shadow:-1px 0 ${o.bg},1px 0 ${o.bg},0 -1px ${o.bg},0 1px ${o.bg}` : '';
        top += `<span style="left:${R2(x)}px;top:${R2(e.y + pad)}px;font:${e.wt} ${R2(e.px)}px '${esc(e.f)}';line-height:normal;color:${cc};${w ? `width:${w[0]}px;text-align:${{ l: 'left', c: 'center', r: 'right' }[ax]};${e.clip ? 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' : `max-height:${w[1]}px;overflow:hidden;white-space:pre-wrap`}` : 'white-space:pre'};transform:translate(${w || ax === 'l' ? 0 : ax === 'c' ? '-50%' : '-100%'},${e.a[1] === 'c' ? '-50%' : 0});${o.sp && !e.plain ? `letter-spacing:${o.sp}px;` : ''}${up ? 'text-transform:uppercase;' : ''}${eff}">${esc(t)}</span>`;
      } else if (e.k === 'rect') { const s = e.sc ? e.sw : 0; svg += `<rect x="${R2(e.x + s / 2)}" y="${R2(e.y + s / 2)}" width="${R2(Math.max(0, e.w - s))}" height="${R2(Math.max(0, e.h - s))}" rx="${R2(Math.min(e.r, e.h / 2, e.w / 2))}" fill="${c || 'none'}" ${s ? `stroke="${cssC(e.sc)}" stroke-width="${s}"` : ''}/>`; } else if (e.k === 'circ') svg += e.sweep && e.sweep < 360 ? `<path d="${arc(e.cx, e.cy, e.r, e.from, e.sweep)}" fill="none" stroke="${cssC(e.sc)}" stroke-width="${e.sw}"/>` : `<circle cx="${R2(e.cx)}" cy="${R2(e.cy)}" r="${R2(e.r)}" fill="${c || 'none'}" ${e.sc ? `stroke="${cssC(e.sc)}" stroke-width="${e.sw}"` : ''}/>`;
      else if (e.k === 'line') svg += `<line x1="${R2(e.x1)}" y1="${R2(e.y1)}" x2="${R2(e.x2)}" y2="${R2(e.y2)}" stroke="${c}" stroke-width="${e.w}" stroke-linecap="round"/>`;
      else if (e.k === 'ring') { const v = val(e.demo); if (v > 0) svg += `<path d="${arc(e.cx, e.cy, e.r, e.from, e.sweep * Math.min(1, v))}" fill="none" stroke="${c}" stroke-width="${e.w}"/>`; }
      else if (e.k === 'hand') { const d = new Date(), s = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(), a = (s % e.rem) / e.rem * 360 - 90; svg += `<path d="M${P(e.cx, e.cy, -e.back, a)}L${P(e.cx, e.cy, e.len, a)}" stroke="${c}" stroke-width="${e.w}"/>`; }
      else if (e.k === 'bar') { const v = val(e.demo); svg += e.up ? `<rect x="${R2(e.x)}" y="${R2(e.y + e.h * (1 - v))}" width="${R2(e.w)}" height="${R2(e.h * v)}" rx="${e.r}" fill="${c}"/>` : `<rect x="${R2(e.x)}" y="${R2(e.y)}" width="${R2(e.w * v)}" height="${R2(e.h)}" rx="${e.r}" fill="${c}"/>`; }
      else if (e.k === 'graph') { const s = e.seed || .4, p = Array.from({ length: 40 }, (_, i) => `${R2(e.x + e.w * i / 39)} ${R2(e.y + e.h * (1 - Math.max(.03, Math.min(.97, s + .22 * s * Math.sin(i * .9) + .3 * s * Math.sin(i * .31 + 2)))))}`); if (e.fill) svg += `<path d="M${e.x} ${e.y + e.h}L${p.join('L')}L${e.x + e.w} ${e.y + e.h}z" fill="${cssC([e.c[0], e.c[1], e.c[2], 70])}"/>`; svg += `<path d="M${p.join('L')}" fill="none" stroke="${c}" stroke-width="1.6"/>`; }
      else if (e.k === 'img') { if (e.src) { flush(); top += `<img src="${esc(e.src)}" alt="" style="left:${R2(e.x + pad)}px;top:${R2(e.y + pad)}px;width:${R2(e.w)}px;height:${R2(e.h)}px;border-radius:${e.r || 0}px">`; } } else if (e.k === 'raw') svg += e.svg;
    });
    flush();
    return { html: `<div class="rw" style="width:${R2(W)}px;height:${R2(H)}px">${top}</div>`, w: W, h: H, live: /Clock|Hour|Now|Min/.test([...b.ms.keys()].join()) };
  }
  window.TwbRainKit = { LOOKS, look, E, CATS, STYLE_KEYS, opts, ini, html };
})();
