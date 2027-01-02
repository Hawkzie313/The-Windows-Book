/* =========================================================
   CHAPTER XI — Keybinds
   Left page:  your own keybinds for the book (they work anywhere, also from the tray),
               and the book's own keys.
   Right page: every shortcut key on this PC — Windows', your apps' (read from their
               settings where they keep them, otherwise their known defaults), keys on
               Start-menu and desktop icons, and a live check of ~900 combinations
               (Windows says if something holds a key right now, but not WHO).
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- what a keybind can do ---------- */
  const TOOLS = [['calc', 'Calculator'], ['units', 'Unit converter'], ['cur', 'Currency'], ['data', 'Data sizes'], ['dl', 'Download time'],
    ['ocr', 'OCR translator'], ['clk', 'Autoclicker'], ['snip', 'Screenshots']];
  const SOFT = [['rec', 'Recorder'], ['cut', 'Video edit'], ['code', 'Coding'], ['photo', 'Photo edit'], ['pdf', 'Reader'], ['word', 'Writy'], ['excel', 'Mathy'], ['tor', 'Torrent'], ['ddu', 'DDU'], ['rain', 'Rainmeter']];
  const DO = [['book:toggle', 'Show / hide the book'], ['book:show', 'Show the book'], ['app:profiles', 'Open Profiles'],
    ['ocr:start', 'OCR translator: start'], ['ocr:stop', 'OCR translator: stop'], ['ocr:area', 'OCR translator: pick an area'],
    ['rec:toggle', 'Recorder: start / stop'], ['clk:toggle', 'Autoclicker: start / stop'], ['snip:area', 'Screenshots: take a screenshot']];
  const chapters = () => (window.HawkzyMenus || []).map((m) => m.name);
  const fileName = (p) => String(p).replace(/^shell:AppsFolder\\/, '').split('\\').pop().replace(/\.(lnk|exe|url)$/i, '');
  const MOVED = { 'page:Torrent': 'tool:tor', 'page:Music': 'page:Media' };      // chapters that moved in 0.9.10
  function actionName(a) {
    a = MOVED[a] || a;
    const d = DO.find(([k]) => k === a); if (d) return d[1];
    if (a.startsWith('open:')) { const p = a.slice(5); const x = (S.apps || []).find((y) => y.path === p); return 'Open ' + (x ? x.name : fileName(p)); }
    if (a.startsWith('game:')) { const g = (S.bookGames || []).find((y) => y.id === a.slice(5)); return 'Start ' + (g ? g.name : 'a game'); }
    if (a.startsWith('page:')) return 'Open chapter ' + a.slice(5);
    if (a.startsWith('macro:')) { const m = (S.macros || []).find((x) => x.id === a.slice(6)); return 'Macro: ' + (m ? m.name : '(gone)'); }
    const t = TOOLS.concat(SOFT).find(([k]) => 'tool:' + k === a); if (t) return 'Open ' + t[1];
    return a;
  }
  function actionOptions(sel) {
    sel = MOVED[sel] || sel;
    const o = (v, n) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(n)}</option>`;
    return `<option value="" ${sel ? '' : 'selected'} disabled>What should it do?</option>`
      + `<optgroup label="The book">${DO.slice(0, 3).map(([k, n]) => o(k, n)).join('')}</optgroup>`
      + `<optgroup label="Do it at once (even in a game)">${DO.slice(3).map(([k, n]) => o(k, n)).join('')}</optgroup>`
      + `<optgroup label="Open a chapter">${chapters().map((c) => o('page:' + c, c)).join('')}</optgroup>`
      + `<optgroup label="Open a Handy Tool">${TOOLS.map(([k, n]) => o('tool:' + k, n)).join('')}</optgroup>`
      + `<optgroup label="Open a Software tool">${SOFT.map(([k, n]) => o('tool:' + k, n)).join('')}</optgroup>`
      + ((S.macros || []).length ? `<optgroup label="Play a macro">${S.macros.map((m) => o('macro:' + m.id, 'Macro: ' + m.name)).join('')}</optgroup>` : '')
      + appOptions(sel, o);
  }
  // open an app, a game in the book, or any file you choose
  function appOptions(sel, o) {
    const apps = S.apps || [], games = S.bookGames || [];
    const top = apps.filter((a) => a.top), rest = apps.filter((a) => !a.top);
    const own = sel && sel.startsWith('open:') && !apps.some((a) => 'open:' + a.path === sel) ? o(sel, 'Open ' + fileName(sel.slice(5))) : '';
    return `<optgroup label="Open an app or a file">${own}<option value="__custom">Custom — choose a file…</option></optgroup>`
      + (games.length ? `<optgroup label="Start a game (from Gaming)">${games.map((g) => o('game:' + g.id, g.name)).join('')}</optgroup>` : '')
      + (top.length ? `<optgroup label="Your most used apps">${top.map((a) => o('open:' + a.path, a.name)).join('')}</optgroup>` : '')
      + (rest.length ? `<optgroup label="All apps (Start menu)">${rest.map((a) => o('open:' + a.path, a.name)).join('')}</optgroup>` : '')
      + (S.apps ? '' : '<optgroup label="Finding your apps…"></optgroup>');
  }
  async function loadApps() {
    if (S.appsLoading || S.apps) return;
    S.appsLoading = true;
    try { S.apps = await (api().apps ? api().apps() : []); } catch { S.apps = []; }
    try {
      const g = window.hawkzy && window.hawkzy.games ? await window.hawkzy.games.list() : { games: [{ id: 'g1', name: 'Star Citizen' }, { id: 'g2', name: 'World of Warcraft' }] };
      S.bookGames = (g.games || []).map((x) => ({ id: x.id, name: x.name }));
    } catch { S.bookGames = []; }
    S.appsLoading = false; paintLeft();
  }

  /* ---------- the keyboard drawing: 5 sizes, regional layouts ---------- */
  // physical keys (KeyboardEvent.code) → the book's key name on a US keyboard. The book names keys by what Windows
  // sends (the "virtual key"), so on other layouts the same physical key can be another name — see REGIONS.
  const BASE = { Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'",
    Comma: ',', Period: '.', Slash: '/', IntlBackslash: 'Oem102' };
  for (let c = 65; c <= 90; c++) BASE['Key' + String.fromCharCode(c)] = String.fromCharCode(c);
  for (let d = 0; d <= 9; d++) BASE['Digit' + d] = String(d);
  // code → [label printed on the key, key name Windows sends]  (from Windows' own keyboard layouts)
  const NORDIC = { Minus: ['+', '='], BracketLeft: ['Å', ']'], BracketRight: ['¨', ';'], Backslash: ["'", '/'], IntlBackslash: ['<', 'Oem102'], Slash: ['-', '-'] };
  const REGIONS = [
    ['us', 'ANSI · US', false, {}],
    ['uk', 'ISO · UK', true, { Backquote: ['`', 'Oem8'], Quote: ["'", '`'], Backslash: ['#', "'"], IntlBackslash: ['\\', '\\'] }],
    ['no', 'Nordic · Norwegian', true, { ...NORDIC, Backquote: ['|', '\\'], Equal: ['\\', '['], Semicolon: ['Ø', '`'], Quote: ['Æ', "'"] }],
    ['se', 'Nordic · Swedish / Finnish', true, { ...NORDIC, Backquote: ['§', '\\'], Equal: ['´', '['], Semicolon: ['Ö', '`'], Quote: ['Ä', "'"] }],
    ['dk', 'Nordic · Danish', true, { ...NORDIC, Backquote: ['½', '\\'], Equal: ['´', '['], Semicolon: ['Æ', '`'], Quote: ['Ø', "'"] }],
    ['de', 'German · QWERTZ', true, { Backquote: ['^', '\\'], Minus: ['ß', '['], Equal: ['´', ']'], BracketLeft: ['Ü', ';'], BracketRight: ['+', '='], Semicolon: ['Ö', '`'],
      Quote: ['Ä', "'"], Backslash: ['#', '/'], IntlBackslash: ['<', 'Oem102'], Slash: ['-', '-'], KeyY: ['Z', 'Z'], KeyZ: ['Y', 'Y'] }],
    ['fr', 'French · AZERTY', true, { Backquote: ['²', "'"], Digit1: ['&', '1'], Digit2: ['é', '2'], Digit3: ['"', '3'], Digit4: ["'", '4'], Digit5: ['(', '5'], Digit6: ['-', '6'],
      Digit7: ['è', '7'], Digit8: ['_', '8'], Digit9: ['ç', '9'], Digit0: ['à', '0'], Minus: [')', '['], Equal: ['=', '='], KeyQ: ['A', 'A'], KeyW: ['Z', 'Z'], KeyA: ['Q', 'Q'], KeyZ: ['W', 'W'],
      BracketLeft: ['^', ']'], BracketRight: ['$', ';'], Semicolon: ['M', 'M'], Quote: ['ù', '`'], Backslash: ['*', '\\'], IntlBackslash: ['<', 'Oem102'], KeyM: [',', ','],
      Comma: [';', '.'], Period: [':', '/'], Slash: ['!', 'Oem8'] }]
  ];
  const SIZES = [['100', '100% · full size'], ['80', '80% · TKL'], ['75', '75%'], ['65', '65%'], ['60', '60%']];
  const KB = { size: localStorage.getItem('twb-kb-size') || '100', region: localStorage.getItem('twb-kb-region') || '' };
  const region = () => REGIONS.find((r) => r[0] === KB.region) || REGIONS[0];
  const phys = (code) => { const r = region()[3][code]; return r ? r : BASE[code] != null ? [BASE[code] === 'Oem102' ? '\\' : BASE[code], BASE[code]] : null; };
  // the key name → what is printed on that key in this region
  function regLabel(name) {
    const r = region()[3];
    for (const c in r) if (r[c][1] === name) return r[c][0];
    for (const c in BASE) if (BASE[c] === name && !r[c]) return name === 'Oem102' ? 'ISO \\' : name;
    return null;
  }
  // Windows picks the layout: guess the region once from it (you can change it)
  (async () => {
    if (KB.region) return;
    let id = 'us';
    try {
      const m = navigator.keyboard && await navigator.keyboard.getLayoutMap();
      if (m) {
        const g = (c) => (m.get(c) || '').toLowerCase();
        id = g('KeyQ') === 'a' ? 'fr' : g('KeyY') === 'z' ? 'de' : g('Semicolon') === 'ø' ? 'no' : g('Semicolon') === 'æ' ? 'dk' : g('Semicolon') === 'ö' ? 'se' : g('Backslash') === '#' ? 'uk' : 'us';
      }
    } catch {}
    KB.region = id;
    if (typeof paintRight === 'function') paintRight();
  })();

  const LABEL = { PrintScreen: 'PrtSc', ScrollLock: 'ScrLk', Backspace: '⌫', PageUp: 'PgUp', PageDown: 'PgDn', Insert: 'Ins', Delete: 'Del',
    Up: '↑', Down: '↓', Left: '←', Right: '→', Enter: 'Enter', Space: 'Space', Tab: 'Tab', Esc: 'Esc', Pause: 'Pause', Home: 'Home', End: 'End',
    NumLock: 'Num Lock', NumDiv: 'Num /', NumMul: 'Num *', NumSub: 'Num −', NumAdd: 'Num +', NumDot: 'Num .', NumEnter: 'Num Enter', Oem8: 'Oem8', Oem102: 'ISO \\' };
  // how a key name is shown in a chip
  const disp = (k) => regLabel(k) ?? LABEL[k] ?? (/^Num\d$/.test(k) ? 'Num ' + k.slice(3) : k);
  // on the drawn keyboard
  const PADLBL = { NumLock: 'Num', NumDiv: '/', NumMul: '*', NumSub: '−', NumAdd: '+', NumDot: '.', NumEnter: 'Enter' };
  const MODS = [['', 'No modifier'], ['Shift+', 'Shift'], ['Ctrl+', 'Ctrl'], ['Alt+', 'Alt'], ['Ctrl+Alt+', 'Ctrl+Alt'], ['Ctrl+Shift+', 'Ctrl+Shift'],
    ['Alt+Shift+', 'Alt+Shift'], ['Ctrl+Alt+Shift+', 'Ctrl+Alt+Shift'], ['Win+', 'Win'], ['Win+Shift+', 'Win+Shift'], ['Win+Ctrl+', 'Win+Ctrl'],
    ['Win+Alt+', 'Win+Alt'], ['Win+Ctrl+Shift+', 'Win+Ctrl+Shift']];
  // keys that are fine on their own / with just Shift (anything else alone would stop you typing it)
  const BARE = /^(F\d+|PrintScreen|Pause|ScrollLock|Insert|Home|End|PageUp|PageDown|Num\d)$/;
  const keyOf = (combo) => { const i = combo.lastIndexOf('+', combo.length - 2); return i < 0 ? combo : combo.slice(i + 1); };
  const modOf = (combo) => combo.slice(0, combo.length - keyOf(combo).length);

  /* rows of [key, width]: key = a physical code (Backquote, KeyQ …), a key name (F1, Home …), '~' a gap,
     '#…' a key that is drawn but not a shortcut key (Shift, Ctrl …), '^name' / 'v name' the two halves of a tall key */
  function layout() {
    const size = KB.size, iso = region()[2], alt = iso ? 'AltGr' : 'Alt';
    const small = size === '65' || size === '60', col = size === '75' || size === '65';
    const frow = size === '75'
      ? [['Esc', 1], ['~', .25], ...[1, 2, 3, 4].map((i) => ['F' + i, 1]), ['~', .25], ...[5, 6, 7, 8].map((i) => ['F' + i, 1]), ['~', .25], ...[9, 10, 11, 12].map((i) => ['F' + i, 1]), ['~', .25], ['PrintScreen', 1], ['Delete', 1]]
      : [['Esc', 1], ['~', 1], ...[1, 2, 3, 4].map((i) => ['F' + i, 1]), ['~', .5], ...[5, 6, 7, 8].map((i) => ['F' + i, 1]), ['~', .5], ...[9, 10, 11, 12].map((i) => ['F' + i, 1])];
    const digits = [small ? ['Esc', 1] : ['Backquote', 1], ...'1234567890'.split('').map((d) => ['Digit' + d, 1]), ['Minus', 1], ['Equal', 1], ['Backspace', 2]];
    const top = [['Tab', 1.5], ...'QWERTYUIOP'.split('').map((c) => ['Key' + c, 1]), ['BracketLeft', 1], ['BracketRight', 1], iso ? ['^Enter', 1.5] : ['Backslash', 1.5]];
    const home = [['#Caps', 1.75], ...'ASDFGHJKL'.split('').map((c) => ['Key' + c, 1]), ['Semicolon', 1], ['Quote', 1], ...(iso ? [['Backslash', 1], ['vEnter', 1.25]] : [['Enter', 2.25]])];
    const low = [iso ? ['#Shift', 1.25] : ['#Shift', 2.25], ...(iso ? [['IntlBackslash', 1]] : []), ...'ZXCVBNM'.split('').map((c) => ['Key' + c, 1]), ['Comma', 1], ['Period', 1], ['Slash', 1]];
    const lowEnd = col ? [['#Shift', 1.75], ['Up', 1], ['End', 1]] : [['#Shift', 2.75]];
    const bottom = [['#Ctrl', 1.25], ['#Win', 1.25], ['#Alt', 1.25], ['Space', 6.25], ...(col ? [['#' + alt, 1], ['#Fn', 1], ['#Ctrl', 1], ['Left', 1], ['Down', 1], ['Right', 1]]
      : [['#' + alt, 1.25], ['#' + (size === '60' ? 'Fn' : 'Win'), 1.25], ['#Menu', 1.25], ['#Ctrl', 1.25]])];
    const main = [
      ...(small ? [] : [frow]),
      [...digits, ...(col ? [['Home', 1]] : [])],
      [...top, ...(col ? [['PageUp', 1]] : [])],
      [...home, ...(col ? [['PageDown', 1]] : [])],
      [...low, ...lowEnd],
      bottom
    ];
    const blocks = [main];
    // macro keys down the left (G1–G5 on a G815 …): drawn, but set in the maker's app, not shortcut keys
    if (KB.macro) {
      const mk = Array.from({ length: Math.min(KB.macro, 9) }, (_, i) => [['#G' + (i + 1), 1]]);
      const rows = main.length, col = [];
      for (let r = 0; r < rows; r++) col.push(mk[r - (rows - Math.min(mk.length, rows))] || [['~', 1]]);
      blocks.unshift(col);
    }
    if (size === '100' || size === '80') {
      blocks.push([[['PrintScreen', 1], ['ScrollLock', 1], ['Pause', 1]], [['Insert', 1], ['Home', 1], ['PageUp', 1]], [['Delete', 1], ['End', 1], ['PageDown', 1]],
        [['~', 3]], [['~', 1], ['Up', 1], ['~', 1]], [['Left', 1], ['Down', 1], ['Right', 1]]]);
    }
    if (size === '100') {
      blocks.push([[['~', 4]], [['NumLock', 1], ['NumDiv', 1], ['NumMul', 1], ['NumSub', 1]], [['Num7', 1], ['Num8', 1], ['Num9', 1], ['^NumAdd', 1]],
        [['Num4', 1], ['Num5', 1], ['Num6', 1], ['vNumAdd', 1]], [['Num1', 1], ['Num2', 1], ['Num3', 1], ['^NumEnter', 1]], [['Num0', 2], ['NumDot', 1], ['vNumEnter', 1]]]);
    }
    const hidden = { '100': '', '80': 'No number pad — Num keys are in the Full list.', '75': 'Insert, Scroll Lock, Pause and the number pad are on the Fn layer — they are in the Full list.',
      '65': 'F1–F12, ` and the keys around them are on the Fn layer — they are in the Full list and under Free keys.',
      '60': 'F1–F12, the arrows, Insert, Delete, Home, End and Page Up/Down are on the Fn layer — they are in the Full list and under Free keys.' }[size];
    return { blocks, hidden };
  }
  /* draw it: cell(combo, label, extraClass, style) returns one key's HTML */
  function drawBoard(mod, cell) {
    const { blocks, hidden } = layout();
    let total = 15;
    const w = (x) => `flex:0 0 ${(x / total * 100).toFixed(4)}%`;
    const one = ([k, x]) => {
      if (k === '~') return `<span class="kb-c" style="${w(x)}"></span>`;
      if (k[0] === '#') return `<span class="kb-c" style="${w(x)}"><span class="kb-k deco">${esc(k.slice(1))}</span></span>`;
      let part = '';
      if (k[0] === '^' || k[0] === 'v') { part = k[0] === '^' ? 'tall-top' : 'tall-bot'; k = k.slice(1); }
      let name = k, label;
      const p = phys(k);
      if (p) { [label, name] = p; }
      else if (k === 'NumEnter') { name = 'Enter'; label = 'Enter'; }
      else label = PADLBL[k] || (/^Num\d$/.test(k) ? k.slice(3) : LABEL[k] || k);
      if (part === 'tall-bot') label = '';
      return `<span class="kb-c" style="${w(x)}">${cell(mod + name, label, part, '')}</span>`;
    };
    const units = (b) => b[b.length - 1].reduce((a, [, x]) => a + x, 0);
    // keys stay keyboard-shaped at any width: one key unit = the board's width / all units across (CSS: --u)
    const across = blocks.reduce((a, b) => a + units(b), 0);
    return `<div class="kb-board s${KB.size}" style="--units:${across};--blocks:${blocks.length}">${blocks.map((b, i) => { total = units(b); return `<div class="kb-blk b${i}" style="flex:${total} 1 0">${b.map((row) => `<div class="kb-row">${row.map(one).join('')}</div>`).join('')}</div>`; }).join('')}</div>
      ${hidden ? `<small class="kb-hidden">${esc(hidden)}</small>` : ''}`;
  }
  /* the keyboard plugged into this PC (Windows tells its name) or the one chosen in Hardware › My rig:
     its real shape (size, macro keys) comes from what is known about that model */
  // model → [size, macro keys down the left, what is special]   (the makers' own spec sheets)
  const KB_MODELS = [
    [/g915\s*x?\s*tkl|g pro x tkl|g ?pro\b.*keyboard|g413 tkl|g715|g713|k835/i, '80'], [/g915|g815/i, '100', 5, 'G1–G5 macro keys'], [/g910/i, '100', 9, 'G1–G9 macro keys'],
    [/g613/i, '100', 6, 'G1–G6 macro keys'], [/g513|g512|g413|g213|g810|k845|k120|k270|mx keys(?! mini)/i, '100'], [/mx keys mini|pop keys/i, '75'],
    [/huntsman mini|blackwidow v3 mini|deathstalker v2 pro tkl/i, '60'], [/blackwidow v4 75/i, '75'], [/huntsman (v[23] )?(te|tournament)|blackwidow .*(te|tkl)|huntsman v3 pro tkl|deathstalker v2 pro tkl/i, '80'],
    [/blackwidow v4 pro/i, '100', 8, '8 macro keys'], [/blackwidow v3 pro|blackwidow elite/i, '100'], [/huntsman|blackwidow|ornata|cynosa|deathstalker/i, '100'],
    [/k65 plus/i, '75'], [/k65|k70 pro mini/i, '60'], [/k70 (rgb )?tkl|k60 pro tkl|k70 core tkl/i, '80'], [/k95|k100/i, '100', 6, 'G1–G6 macro keys'], [/k70|k60|k55|k57|k68/i, '100'],
    [/apex (pro|9) mini/i, '60'], [/apex (pro|9|7) tkl/i, '80'], [/apex/i, '100'],
    [/alloy origins 60/i, '60'], [/alloy origins 65/i, '65'], [/alloy origins core|alloy fps pro|alloy rise 75/i, '80'], [/alloy/i, '100'],
    [/falchion/i, '65'], [/azoth/i, '75'], [/strix scope (nx |rx |ii )?(tkl|96)/i, '80'], [/strix scope|claymore|strix flare/i, '100'],
    [/wooting 60|60he/i, '60'], [/80he/i, '75'], [/wooting two|two he|wooting one/i, '100'],
    [/keychron (k2|q1|v1|k3|c1)\b/i, '75'], [/keychron (k6|q2|v2|k7)\b/i, '65'], [/keychron (k8|q3|v3|c1)\b/i, '80'], [/keychron (k4|k10|q6|v6|c2|k5)\b/i, '100'], [/keychron (k12|q4|v4)\b/i, '60'],
    [/ducky .*mini|one ?[23] mini/i, '60'], [/ducky .*sf\b/i, '65'], [/ducky .*tkl/i, '80'], [/ducky/i, '100'],
    [/glorious gmmk ?(pro|2 65)|gmmk 2 compact/i, '75'], [/gmmk compact/i, '60'], [/gmmk tkl/i, '80'], [/gmmk/i, '100'],
    [/magic keyboard with numeric|surface keyboard/i, '100'], [/magic keyboard/i, '75'],
  ];
  function modelOf(name) {
    const m = KB_MODELS.find(([re]) => re.test(name || ''));
    return m ? { sz: m[1], macro: m[2] || 0, note: m[3] || '' } : null;
  }
  // the keyboard Windows sees (read once a visit; kept for a day so the page opens fast)
  let foundKb = (() => { try { const x = JSON.parse(localStorage.getItem('twb-kb-found') || 'null'); return x && Date.now() - x.at < 864e5 ? x.kb : null; } catch { return null; } })();
  let foundAsked = false;
  function askFound() {
    if (foundAsked) return; foundAsked = true;
    const d = window.hawkzy && window.hawkzy.drivers;
    if (!d || !d.peripherals) return;
    d.peripherals().then((r) => {
      const kbs = (r.list || []).filter((x) => x.kind === 'keyboard' || x.kind === 'input');
      // the one with a real model name wins over "USB keyboard"
      const kb = kbs.find((x) => modelOf(x.name)) || kbs.find((x) => !/^usb /i.test(x.name)) || kbs[0] || null;
      const was = foundKb && foundKb.name;
      foundKb = kb ? { name: kb.name, maker: kb.maker } : null;
      try { localStorage.setItem('twb-kb-found', JSON.stringify({ at: Date.now(), kb: foundKb })); } catch {}
      if ((foundKb && foundKb.name) !== was && typeof paintRight === 'function') paintRight();
    }).catch(() => {});
  }
  function rigKb() { try { const k = (JSON.parse(localStorage.getItem('twb-hw-mypick') || '{}') || {}).keyboard; return k && k.n ? k : null; } catch { return null; } }
  function rigKbSize(k) {
    const t = `${k.size || ''} ${k.n}`.toLowerCase();
    return /\b60\s?%|\b60 percent|\bmini\b|\b6[01]-?key/.test(t) ? '60' : /\b65\s?%|\b6[5-8]-?key/.test(t) ? '65' : /\b75\s?%|\b8[0-4]-?key/.test(t) ? '75'
      : /tkl|tenkeyless|\b80\s?%|\b87-?key|\b88-?key/.test(t) ? '80' : /full|\b100\s?%|\b96\s?%|\b1800|\b10[4-9]-?key|\b98-?key/.test(t) ? '100' : '';
  }
  function useRigKb() {
    askFound();
    // the plugged-in keyboard first (it is the one on your desk), else the one chosen in My rig
    const k = foundKb ? { n: foundKb.name, found: true } : rigKb(); if (!k) return null;
    const mod = modelOf(k.n);
    const sz = (mod && mod.sz) || rigKbSize(k);
    KB.macro = mod ? mod.macro : 0;
    if (localStorage.getItem('twb-kb-rig') !== k.n) {          // a new keyboard in My rig: follow it once (you can still change it here)
      localStorage.setItem('twb-kb-rig', k.n);
      if (sz) { KB.size = sz; localStorage.setItem('twb-kb-size', sz); }
      const iso = region()[2];
      if (k.layout === 'ANSI' && iso) { KB.region = 'us'; localStorage.setItem('twb-kb-region', 'us'); }
      else if (k.layout === 'ISO' && !iso) { KB.region = 'uk'; localStorage.setItem('twb-kb-region', 'uk'); }
    }
    return { k, sz, mod };
  }
  function kbSetup() {
    const rk = useRigKb();
    return `${rk ? `<div class="kb-rig"><small>Your keyboard (${rk.k.found ? 'plugged into this PC' : 'from Hardware › My rig'}): <b>${esc(rk.k.n)}</b>${rk.sz ? ` · ${esc((SIZES.find((x) => x[0] === rk.sz) || [, ''])[1])}` : ' · size not known — pick it below'}${rk.mod && rk.mod.note ? ` · ${esc(rk.mod.note)}` : ''}${rk.k.layout ? ` · ${esc(rk.k.layout)}` : ''}</small>
      <button class="chip kb-lookup" data-q="${esc(rk.k.n)}" title="See this keyboard online to check its size and layout">Look it up ↗</button></div>` : ''}<div class="kb-setup"><label>Keyboard <select class="kb-size">${SIZES.map(([v, n]) => `<option value="${v}" ${KB.size === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <label>Layout <select class="kb-region">${REGIONS.map(([v, n]) => `<option value="${v}" ${region()[0] === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>`;
  }
  // every key name drawn on this keyboard
  function allKeys() {
    const out = new Set();
    for (const b of layout().blocks) for (const row of b) for (const [k] of row) {
      if (k === '~' || k[0] === '#' || k[0] === 'v') continue;
      const kk = k[0] === '^' ? k.slice(1) : k; const p = phys(kk);
      out.add(p ? p[1] : kk === 'NumEnter' ? 'Enter' : kk);
    }
    return [...out];
  }

  // a pressed key (KeyboardEvent.code) → the book's key name (on this region's layout)
  function codeName(code) {
    let m;
    const p = phys(code); if (p) return p[1];
    if ((m = /^Numpad(\d)$/.exec(code))) return 'Num' + m[1];
    if (/^F\d{1,2}$/.test(code)) return code;
    return { Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', PageUp: 'PageUp', PageDown: 'PageDown',
      Home: 'Home', End: 'End', Insert: 'Insert', Delete: 'Delete', PrintScreen: 'PrintScreen', Pause: 'Pause', ScrollLock: 'ScrollLock',
      Tab: 'Tab', Enter: 'Enter', NumpadEnter: 'Enter', Backspace: 'Backspace', Escape: 'Esc', NumLock: 'NumLock', NumpadDivide: 'NumDiv',
      NumpadMultiply: 'NumMul', NumpadSubtract: 'NumSub', NumpadAdd: 'NumAdd', NumpadDecimal: 'NumDot' }[code] || '';
  }

  /* ---------- demo data in a browser ---------- */
  const demo = (() => {
    let binds = [{ id: 'd1', keys: 'Ctrl+Alt+B', action: 'book:toggle', on: true, error: null }, { id: 'd2', keys: 'Ctrl+Alt+C', action: 'tool:calc', on: true, error: null }];
    const own = [{ keys: 'Alt+Shift+A', what: 'OCR translator: start (or pick an area first)' }, { keys: 'Alt+Shift+S', what: 'OCR translator: stop' },
      { keys: 'Alt+Shift+R', what: 'OCR translator: pick a new area' }, { keys: 'F7', what: 'Autoclicker: start / stop' }, { keys: 'ScrollLock', what: 'Recorder: start / stop recording' }];
    const st = () => ({ binds: binds.map((b) => ({ ...b })), own });
    const I = (keys, who, what, kind, scope, src, live) => ({ keys, who, what, kind, scope, src, live });
    return {
      demo: true, state: async () => st(), onGo: () => {}, pause: async () => {},
      apps: async () => [{ name: 'Discord', path: 'C:\\Users\\you\\AppData\\Local\\Discord\\Update.exe', top: true }, { name: 'Vivaldi', path: 'C:\\Program Files\\Vivaldi\\vivaldi.exe', top: true },
        { name: 'Notepad', path: 'shell:AppsFolder\\Microsoft.WindowsNotepad_8wekyb3d8bbwe!App', top: true }, { name: '3DMark', path: 'C:\\ProgramData\\x\\3DMark.lnk', top: false }, { name: 'OBS Studio', path: 'C:\\ProgramData\\x\\OBS Studio.lnk', top: false }],
      pickFile: async () => 'C:\\Tools\\My script.bat',
      set: async (b) => { binds = b.map((x, i) => ({ id: x.id || 'n' + i, keys: x.keys, action: x.action, on: x.on !== false, error: x.keys === 'Ctrl+Alt+Space' ? 'Another program already uses this key — pick another' : null })); return st(); },
      scan: async () => {
        await new Promise((r) => setTimeout(r, 700));
        const items = [...own.map((o) => I(o.keys, 'The Windows Book', o.what, 'book', 'g', 'settings', 'taken')),
          ...binds.map((b) => I(b.keys, 'You (The Windows Book)', b.action, 'mine', 'g', 'settings', 'taken')),
          I('Win+E', 'Windows', 'File Explorer', 'windows', 'g', 'windows', 'taken'), I('Win+Shift+S', 'Windows', 'Screenshot of an area (Snipping Tool)', 'windows', 'g', 'windows', 'taken'),
          I('Win+G', 'Windows', 'Xbox Game Bar', 'windows', 'g', 'windows', 'taken'), I('Win+V', 'Windows', 'Clipboard history', 'windows', 'g', 'windows', 'taken'),
          I('Win+D', 'Windows', 'Show / hide the desktop', 'windows', 'g', 'windows', 'taken'), I('Alt+Tab', 'Windows', 'Switch between apps', 'windows', 'g', 'windows', 'free'),
          I('Ctrl+Shift+Esc', 'Windows', 'Task Manager', 'windows', 'g', 'windows', 'taken'), I('PrintScreen', 'Windows', 'Snipping Tool (screenshot of an area)', 'windows', 'g', 'windows', 'free'),
          I('Ctrl+C', 'Most apps', 'Copy', 'apps', 'app', 'windows', 'free'), I('Ctrl+V', 'Most apps', 'Paste', 'apps', 'app', 'windows', 'free'), I('Ctrl+Z', 'Most apps', 'Undo', 'apps', 'app', 'windows', 'free'),
          I('Alt+Z', 'NVIDIA overlay', 'Open the NVIDIA overlay', 'app', 'g', 'default', 'free'), I('Alt+F9', 'NVIDIA overlay', 'Start / stop recording', 'app', 'g', 'default', 'free'),
          I('Shift+Tab', 'Steam', 'Steam overlay', 'app', 'games', 'default', 'free'), I('F12', 'Steam', 'Steam screenshot', 'app', 'games', 'default', 'taken'),
          I('F12', 'Probably Steam', 'Taken right now — most likely Steam: Steam screenshot', 'unknown', 'g', 'live', 'taken'),
          I('Ctrl+Shift+M', 'Discord', 'Mute (inside Discord)', 'app', 'app', 'default', 'free'), I('Ctrl+Alt+Space', 'A program running now', 'Taken right now — Windows does not say which program', 'unknown', 'g', 'live', 'taken'),
          I('Win+Shift+T', 'Windows (or a program)', 'Taken — most Win keys are kept by Windows itself, even ones it does not document', 'unknown', 'g', 'live', 'taken'),
          I('Ctrl+Alt+R', 'OBS Studio', 'Start recording', 'app', 'g', 'settings', 'taken'), I('Ctrl+Alt+N', 'Notepad', 'Opens Notepad (shortcut key on its icon)', 'lnk', 'g', 'settings', 'taken')];
        const taken = new Set(items.filter((i) => i.scope === 'g').map((i) => i.keys));
        const free = [];
        MODS.forEach(([m]) => allKeys().forEach((k) => { if ((m || BARE.test(k)) && !(m === 'Shift+' && !BARE.test(k)) && !taken.has(m + k)) free.push(m + k); }));
        return { items, free, tested: 887, unknown: 2, apps: [{ name: 'NVIDIA overlay', src: 'default' }, { name: 'Steam', src: 'default', running: true }, { name: 'Discord', src: 'default', running: true }, { name: 'OBS Studio', src: 'settings' }], at: Date.now(), icons: 1, readOk: true };
      }
    };
  })();
  // games in the browser preview
  demo.games = (() => {
    const B = (keys, label, group, dev, combo, changed) => ({ action: label, label, group, dev, keys, combo: combo === undefined ? (dev === 'kb' ? keys : null) : combo, changed: !!changed });
    const sc = { name: 'Star Citizen', kind: 'Star Citizen', files: ['C:\\Program Files\\Roberts Space Industries\\StarCitizen\\LIVE\\Data.p4k', 'C:\\Program Files\\Roberts Space Industries\\StarCitizen\\LIVE\\user\\client\\0\\Profiles\\default\\actionmaps.xml'], other: [], notes: [],
      sets: [{ name: 'LIVE', note: '', binds: [B('W', 'Throttle forward', 'Flight - Movement', 'kb'), B('S', 'Throttle back', 'Flight - Movement', 'kb'), B('Space', 'Strafe up', 'Flight - Movement', 'kb'),
        B('Left Ctrl', 'Strafe down', 'Flight - Movement', 'kb', null), B('Left Shift', 'Boost', 'Flight - Movement', 'kb', null), B('N', 'Landing gear', 'Flight - Movement', 'kb'), B('Alt+N', 'Autoland', 'Flight - Movement', 'kb', 'Alt+N', true),
        B('F', 'Interact', 'On foot', 'kb'), B('Alt+Z', 'Toggle look-ahead', 'Flight - View', 'kb', 'Alt+Z', true), B('B', 'Quantum travel', 'Flight - Quantum', 'kb'), B('Mouse 1 (left)', 'Fire weapons', 'Flight - Weapons', 'mouse'),
        B('Mouse 2 (right)', 'Fire missiles', 'Flight - Weapons', 'mouse'), B('Tab', 'Scanning mode', 'Flight - Targeting', 'kb'), B('Joystick 1 · Button 1', 'Fire weapons', 'Flight - Weapons', 'joy', null, true),
        B('Ctrl+Alt+B', 'Toggle power', 'Power', 'kb', 'Ctrl+Alt+B'), B('F1', 'mobiGlas', 'General', 'kb'), B('Alt+Tab', 'Free cursor', 'General', 'kb', 'Alt+Tab', true)] },
        { name: 'PTU', note: 'You have not changed any keys in this version yet (no actionmaps.xml) — these are the game’s defaults.', binds: [B('W', 'Throttle forward', 'Flight - Movement', 'kb')] }] };
    let list = [{ id: 'g1', name: 'Star Citizen', folder: 'C:\\Program Files\\Roberts Space Industries\\StarCitizen', kind: 'Star Citizen' }];
    return {
      list: async () => list.slice(),
      read: async (id) => { await new Promise((r) => setTimeout(r, 300)); return { id, ...sc }; },
      add: async () => ({ id: 'g1', result: { id: 'g1', ...sc }, again: true }),
      remove: async (id) => { list = list.filter((g) => g.id !== id); return list.slice(); }
    };
  })();
  const api = () => (window.hawkzy && window.hawkzy.keys) || demo;
  const gapi = () => (window.hawkzy && window.hawkzy.keys && window.hawkzy.keys.games) || demo.games;

  /* ---------- state ---------- */
  const S = { st: null, scan: null, scanning: false, err: '', view: localStorage.getItem('twb-kb-view') || 'board', mod: localStorage.getItem('twb-kb-mod') ?? 'Ctrl+Alt+',
    macros: [], mdraft: null,
    pick: '', find: '', who: 'all', draft: null, capture: false, msg: '', bad: false, delArm: '', saving: false,
    // games and apps
    src: localStorage.getItem('twb-kb-src') || 'pc', games: [], gres: {}, gload: {}, gerr: {}, gview: 'board', gset: {}, gmod: '', gpick: '', gfind: '', gdev: 'all', gdelArm: '', adding: false };
  let L = null, R = null;

  async function loadState() {
    try { S.st = await api().state(); } catch (e) { S.st = { binds: [], own: [] }; }
    // sent here by another page ("Set keybind" in Screenshots): edit its keybind, or start a new one for that action
    const want = sessionStorage.getItem('twb-kb-want'); sessionStorage.removeItem('twb-kb-want');
    if (want) {
      const b = (S.st.binds || []).find((x) => x.action === want);
      if (b) startDraft('', b.id); else { startDraft(); if (S.draft) S.draft.action = want; }
    }
    paintLeft();
  }
  window.TwbKeysFor = (action) => {
    sessionStorage.setItem('twb-kb-want', action);
    const i = (window.HawkzyMenus || []).findIndex((m) => m.name === 'Keybinds');
    if (i >= 0 && window.HawkzyGo) window.HawkzyGo(i);
  };
  window.TwbKeysOf = async (action) => { try { const st = await api().state(); return (st.binds || []).filter((b) => b.action === action && b.on !== false).map((b) => b.keys); } catch { return []; } };
  async function scan() {
    if (S.scanning) return;
    S.scanning = true; S.err = ''; paintRight();
    try { S.scan = await api().scan(); } catch (e) { S.err = String(e.message || e); }
    S.scanning = false; paintRight(); paintLeft();
  }
  async function saveBinds(list, okMsg) {
    S.saving = true;
    try {
      S.st = await api().set(list.map((b) => ({ id: b.id, keys: b.keys, action: b.action, on: b.on !== false })));
      const broken = S.st.binds.find((b) => b.error);
      say(broken ? `${broken.keys}: ${broken.error}` : okMsg, !!broken);
      S.saving = false;
      scan();                                         // the list on the right changes too
      return true;
    } catch (e) { S.saving = false; say(String(e.message || e), true); return false; }
  }
  const say = (m, bad) => { S.msg = m || ''; S.bad = !!bad; paintLeft(); };

  /* what we know about one combination */
  function about(combo) {
    const sc = S.scan; if (!sc) return { items: [], state: 'unknown' };
    const items = sc.items.filter((i) => i.keys === combo);
    const g = items.filter((i) => i.scope === 'g');
    let state = 'free';
    if (g.some((i) => i.kind === 'mine')) state = 'mine';
    else if (g.some((i) => i.kind === 'book')) state = 'book';
    else if (g.some((i) => i.kind === 'windows')) state = 'windows';
    else if (g.some((i) => i.kind === 'app' || i.kind === 'lnk')) state = 'app';
    else if (g.some((i) => i.kind === 'unknown')) state = 'unknown';
    else if (items.length) state = 'local';                 // only inside some apps / games
    else if (!sc.free.includes(combo)) state = 'untested';
    return { items, state };
  }
  const STATE_TXT = { free: 'Free', mine: 'Your keybind', book: 'The book', windows: 'Windows', app: 'An app', unknown: 'Taken (unknown)', local: 'Free · used inside apps', untested: 'Not checked' };

  /* ---------- page HTML ---------- */
  function left() {
    return `
    <div class="planner kb">
      <div class="pl-head"><span class="chap-num">Chapter XII</span><h2 class="chap-title small">Keybinds</h2></div>
      <p class="rm-lead">Your own keys for the book. They work <b>anywhere</b> — in a game, or while the book sits in the tray.</p>
      <div class="kb-sum"></div>
      <section class="pane grow">
        <div class="pane-head"><h3 class="h-full">My keybinds</h3><span class="kb-headbtns"><button class="chip sm kb-addmacro" title="A key that types text, presses keys and waits — in any program">⌨ Add macro</button><button class="gold-btn sm kb-add">+ Add keybind</button></span></div>
        <div class="pane-body kb-mine"></div>
      </section>
      <section class="pane kb-own-pane">
        <div class="pane-head"><h3>The book’s own keys</h3></div>
        <div class="pane-body kb-own"></div>
      </section>
      <div class="rm-msg kb-msg" hidden></div>
    </div>`;
  }
  function right() {
    return `
    <div class="planner kb">
      <section class="pane grow kb-pane">
        <div class="kb-srcs"></div>
        <div class="pane-head kb-head">
          <div class="seg kb-views"></div>
          <span class="kb-head-btns"></span>
        </div>
        <div class="pane-body kb-body"></div>
      </section>
    </div>`;
  }

  /* ---------- left page ---------- */
  function paintLeft() {
    if (!L || !L.isConnected) return;
    const sc = S.scan, st = S.st;
    const sum = L.querySelector('.kb-sum');
    if (sum) {
      const taken = sc ? new Set(sc.items.filter((i) => i.scope === 'g').map((i) => i.keys)).size : null;
      sum.innerHTML = `<div class="stat"><label>Taken</label><b>${taken ?? '…'}</b><small>work anywhere</small></div>
        <div class="stat cool"><label>Free</label><b>${sc ? sc.free.length : '…'}</b><small>of ${sc ? sc.tested : '…'} checked</small></div>
        <div class="stat"><label>Apps found</label><b>${sc ? sc.apps.length : '…'}</b><small title="${esc(sc ? sc.apps.map((a) => a.name).join(', ') : '')}">${sc && sc.apps.length ? esc(sc.apps.map((a) => a.name).join(', ')) : 'with known keys'}</small></div>`;
    }
    const mine = L.querySelector('.kb-mine');
    if (mine) {
      const list = st ? st.binds : [];
      const rows = list.map((b) => `<div class="kb-bind ${b.on ? '' : 'off'} ${b.error ? 'bad' : ''}" data-id="${esc(b.id)}">
          <span class="kb-keys">${keysHtml(b.keys)}</span>
          <span class="kb-what"><b>${esc(actionName(b.action))}</b>${b.error ? `<small class="bad">${esc(b.error)}</small>` : `<small>${b.on ? 'Works anywhere' : 'Switched off'}</small>`}</span>
          <label class="sw ${b.on ? 'on' : ''}" title="${b.on ? 'Switch off' : 'Switch on'}"><input type="checkbox" class="kb-on" ${b.on ? 'checked' : ''}><i></i></label>
          <button class="chip kb-edit" title="Change the keys or what it does">Change</button>
          <button class="chip kb-del ${S.delArm === b.id ? 'armed' : ''}">${S.delArm === b.id ? 'Sure?' : 'Remove'}</button>
        </div>`).join('');
      mine.innerHTML = (S.mdraft ? macroHtml() : '') + (S.draft ? draftHtml() : '') + (rows || (S.draft || S.mdraft ? '' : `<div class="kb-empty">No keybinds yet.<small>Press <b>+ Add keybind</b>, or click a free key on the right page.</small></div>`)) + macrosList();
      if (S.draft && S.capture) { const c = mine.querySelector('.kb-cap'); if (c) c.focus(); }
    }
    const own = L.querySelector('.kb-own');
    if (own && st) {
      own.innerHTML = `<ul class="kb-ownlist">${st.own.map((o) => `<li><span class="kb-keys">${keysHtml(o.keys)}</span><span>${esc(o.what)}</span><i class="kb-tag">anywhere</i></li>`).join('')}
        <li><span class="kb-keys">${keysHtml('Left')} ${keysHtml('Right')}</span><span>Turn the pages</span><i class="kb-tag local">in the book</i></li>
        <li><span class="kb-keys">${keysHtml('Esc')}</span><span>Close the book</span><i class="kb-tag local">in the book</i></li>
        <li><span class="kb-keys">${keysHtml('Space')} ${keysHtml('I')} ${keysHtml('O')} ${keysHtml('P')}</span><span>Video edit: play, set start, set end, preview</span><i class="kb-tag local">in the cutter</i></li></ul>
        <small class="kb-own-note">The OCR keys can be switched off in Handy Tools → OCR, the autoclicker key is chosen there too.</small>`;
    }
    const m = L.querySelector('.kb-msg');
    if (m) { m.hidden = !S.msg; m.textContent = S.msg; m.classList.toggle('bad', S.bad); }
  }
  const keysTxt = (combo) => [...modOf(combo).split('+').filter(Boolean), disp(keyOf(combo))].join('+');
  function keysHtml(combo) {
    return [...modOf(combo).split('+').filter(Boolean), keyOf(combo)].map((k) => `<kbd>${esc(disp(k))}</kbd>`).join('<span class="kb-plus">+</span>');
  }
  /* ---------- macros: text, keys and waits played into the program in front ---------- */
  const STEP_T = [['text', 'Type text'], ['keys', 'Press keys'], ['wait', 'Wait (ms)']];
  function macroHtml() {
    const d = S.mdraft;
    return `<div class="kb-draft kb-mdraft">
      <div class="kb-draft-row"><input class="wd-in kb-mname" value="${esc(d.name)}" placeholder="Name of the macro (e.g. GG message)" maxlength="40"></div>
      <ol class="kb-steps">${d.steps.map((st, i) => `<li data-i="${i}"><select class="kb-st">${STEP_T.map(([k, n]) => `<option value="${k}" ${st.t === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <input class="wd-in kb-sv" value="${esc(st.v)}" placeholder="${st.t === 'text' ? 'Text to type' : st.t === 'keys' ? 'e.g. Ctrl+V or Enter' : '500'}" ${st.t === 'wait' ? 'type="number" min="0" max="10000"' : ''}>
        <button class="kb-sb" data-mv="-1" title="Up">↑</button><button class="kb-sb" data-mv="1" title="Down">↓</button><button class="kb-sb kb-sx" title="Remove">×</button></li>`).join('')}</ol>
      <div class="kb-draft-row"><span class="kb-addsteps"><button class="chip sm" data-add="text">+ Text</button><button class="chip sm" data-add="keys">+ Keys</button><button class="chip sm" data-add="wait">+ Wait</button></span>
        <span class="kb-draft-btns"><button class="chip kb-mtest" ${d.id ? '' : 'disabled'} title="Plays it 3 seconds after you click — click into the program first">▶ Try it</button><button class="chip kb-mcancel">Cancel</button><button class="gold-btn sm kb-msave">Save &amp; pick keys</button></span></div>
      <small class="kb-mhelp">Played in the program in front — a chat box, a game, Word… Text is typed letter by letter; keys are pressed together (Ctrl+V, Alt+Tab, Enter).</small>
    </div>`;
  }
  function macrosList() {
    if (!(S.macros || []).length) return '';
    const used = (id) => (S.st ? S.st.binds : []).filter((b) => b.action === 'macro:' + id).map((b) => b.keys);
    return `<div class="kb-mlist"><h4 class="sw-h">My macros</h4>${S.macros.map((m) => `<div class="kb-mrow" data-mid="${esc(m.id)}"><b>⌨ ${esc(m.name)}</b>
      <small>${esc(m.steps.map((x) => x.t === 'text' ? '“' + String(x.v).slice(0, 18) + (String(x.v).length > 18 ? '…' : '') + '”' : x.t === 'keys' ? x.v : x.v + ' ms').join(' → '))}</small>
      <span class="kb-mkeys">${used(m.id).map(keysHtml).join(' ') || '<i>no keys yet</i>'}</span>
      <button class="chip sm kb-mkey">Set keys</button><button class="chip sm kb-medit">Edit</button><button class="chip sm kb-mdel">Remove</button></div>`).join('')}</div>`;
  }
  async function loadMacros() { try { S.macros = api().macros ? await api().macros() : S.macros; } catch {} paintLeft(); }
  async function saveMacros(list) {
    try { S.macros = await api().setMacros(list); S.st = await api().state(); return true; } catch (e) { say(String(e.message || e), true); return false; }
  }

  function draftHtml() {
    const d = S.draft;
    const info = d.keys ? about(d.keys) : null;
    const warn = info && !['free', 'local', 'mine', 'untested'].includes(info.state) && !(info.state === 'mine' && d.id && S.st.binds.some((b) => b.id === d.id && b.keys === d.keys))
      ? `<small class="bad">Already used: ${esc(info.items.filter((i) => i.scope === 'g').map((i) => i.who + ' — ' + (i.kind === 'mine' ? actionName(i.what) : i.what)).join(' · '))}</small>`
      : info && info.state === 'local' ? `<small>Free — but also used inside: ${esc([...new Set(info.items.map((i) => i.who))].join(', '))}. A keybind wins over those while it is on.</small>`
      : d.keys ? '<small class="ok">Free</small>' : '<small>Click the box and press the keys together</small>';
    return `<div class="kb-draft">
      <div class="kb-draft-row">
        <button class="kb-cap ${S.capture ? 'on' : ''}" title="Click, then press your keys">${S.capture ? 'Press your keys…' : d.keys ? keysHtml(d.keys) : 'Click to set keys'}</button>
        <select class="kb-act">${actionOptions(d.action)}</select>
      </div>
      <div class="kb-draft-row">${warn}<span class="kb-draft-btns"><button class="chip kb-cancel">Cancel</button><button class="gold-btn sm kb-save" ${d.keys && d.action && !S.saving ? '' : 'disabled'}>${S.saving ? 'Saving…' : 'Save'}</button></span></div>
    </div>`;
  }

  /* ---------- right page ---------- */
  function paintRight() {
    if (!R || !R.isConnected) return;
    useRigKb();
    if (S.src !== 'pc' && S.gamesLoaded && !S.games.some((g) => g.id === S.src)) S.src = 'pc';
    if (S.src !== 'pc' && !S.gamesLoaded) return;   // the list is on its way
    R.querySelector('.kb-srcs').innerHTML = `<button class="kb-src ${S.src === 'pc' ? 'on' : ''}" data-src="pc" title="Windows, your apps and the book">🖥 This PC</button>`
      + S.games.map((g) => `<button class="kb-src ${S.src === g.id ? 'on' : ''}" data-src="${esc(g.id)}" title="${esc(g.folder)}">${esc(g.name)}</button>`).join('')
      + `<button class="kb-src kb-src-add" ${S.adding ? 'disabled' : ''} title="Choose a game's or app's folder — the book finds its keybinds">${S.adding ? 'Reading…' : '+ Add game or app'}</button>`;
    if (S.src !== 'pc') return paintGame();
    R.querySelector('.kb-views').innerHTML = [['board', 'Keyboard'], ['list', 'Full list'], ['free', 'Free keys'], ['helper', '✦ Keybind helper']].map(([v, n]) => `<button class="chip ${S.view === v ? 'on' : ''}" data-v="${v}">${n}</button>`).join('');
    R.querySelector('.kb-head-btns').innerHTML = `<button class="chip kb-rescan" title="Check every key again" ${S.scanning ? 'disabled' : ''}>${S.scanning ? 'Checking…' : 'Check again'}</button>`;
    const body = R.querySelector('.kb-body');
    if (!S.scan) { body.innerHTML = `<div class="kb-wait">${S.err ? `<span class="bad">${esc(S.err)}</span>` : 'Checking every key on this PC…<small>Windows’ own keys, your apps’ keys, shortcut keys on icons — and a live check of every combination.</small>'}</div>`; return; }
    if (S.view === 'helper') { body.innerHTML = helperHtml(); if (!S.hp.checked) checkPlaying(); return; }
    body.innerHTML = (S.view === 'list' ? listHtml() : S.view === 'free' ? freeHtml() : boardHtml()) + footHtml();
    if (S.view === 'list') { const f = body.querySelector('.kb-find'); if (f && document.activeElement !== f && S.focusFind) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }
  }
  function legendHtml() {
    return `<div class="kb-legend">${['free', 'local', 'windows', 'app', 'unknown', 'book', 'mine'].map((s) => `<span><i class="kb-dot s-${s}"></i>${STATE_TXT[s]}</span>`).join('')}</div>`;
  }
  function boardHtml() {
    const m = S.mod;
    const keys = drawBoard(m, (combo, label, part, style) => {
      const k = keyOf(combo);
      const typing = (!m || m === 'Shift+') && !BARE.test(k);   // you type these: not shortcuts
      const a = typing ? { state: 'typing', items: [] } : about(combo);
      const tip = typing ? 'You type this key — pick Ctrl, Alt or Win above' : `${keysTxt(combo)} — ${STATE_TXT[a.state]}${a.items.length ? ': ' + a.items.map((i) => i.who).join(', ') : ''}`;
      return `<button class="kb-k s-${a.state} ${part} ${S.pick === combo ? 'sel' : ''}" style="${style}" data-k="${esc(combo)}" title="${esc(tip)}" ${typing ? 'disabled' : ''}>${esc(label)}</button>`;
    });
    return `<div class="seg kb-mods">${MODS.map(([v, n]) => `<button class="chip ${v === m ? 'on' : ''}" data-m="${esc(v)}">${esc(n)}</button>`).join('')}</div>
      ${kbSetup()}${keys}${legendHtml()}${detailHtml()}`;
  }
  function itemRow(i) {
    const scope = i.scope === 'g' ? 'anywhere' : i.scope === 'games' ? 'in games' : 'inside the app';
    const src = i.src === 'settings' ? 'read from its settings' : i.src === 'default' ? 'its default — may be changed in the app' : i.src === 'live' ? 'live check' : 'Windows';
    const what = i.kind === 'mine' ? actionName(i.what) : i.what;
    return `<li class="kb-it s-${i.kind}"><span class="kb-keys">${keysHtml(i.keys)}</span><span class="kb-it-txt"><b>${esc(what)}</b><small>${esc(i.who)} · ${scope} · ${src}${i.live === 'taken' && i.kind !== 'unknown' ? ' · <span class="kb-live">held now</span>' : ''}</small></span></li>`;
  }
  function detailHtml() {
    if (!S.pick) return '<div class="kb-detail"><small>Click a key to see what it does — click a free one to use it.</small></div>';
    const a = about(S.pick);
    const canUse = ['free', 'local', 'untested'].includes(a.state);
    return `<div class="kb-detail"><div class="kb-detail-head"><span class="kb-keys">${keysHtml(S.pick)}</span><span class="kb-st s-${a.state}">${STATE_TXT[a.state]}</span>
        ${canUse ? `<button class="gold-btn sm kb-use" data-k="${esc(S.pick)}">Use for the book</button>` : ''}</div>
      ${a.items.length ? `<ul class="kb-items">${a.items.map(itemRow).join('')}</ul>` : `<small>${a.state === 'free' ? 'Nothing on this PC uses it right now.' : 'Not checked.'}</small>`}</div>`;
  }
  const WHO = [['all', 'All'], ['windows', 'Windows'], ['app', 'Apps'], ['unknown', 'Unknown'], ['book', 'The book'], ['apps', 'Inside apps']];
  function listHtml() {
    const q = S.find.trim().toLowerCase();
    let items = S.scan.items.filter((i) => S.who === 'all' || i.kind === S.who || (S.who === 'app' && i.kind === 'lnk') || (S.who === 'book' && i.kind === 'mine'));
    if (q) items = items.filter((i) => (i.keys + ' ' + i.who + ' ' + (i.kind === 'mine' ? actionName(i.what) : i.what)).toLowerCase().includes(q));
    const order = { mine: 0, book: 1, windows: 2, app: 3, lnk: 3, unknown: 4, apps: 5 };
    items = items.slice().sort((a, b) => (order[a.kind] - order[b.kind]) || a.keys.localeCompare(b.keys));
    return `<div class="kb-tools"><input class="kb-find" placeholder="Search a key, app or action…" value="${esc(S.find)}" spellcheck="false">
        <div class="seg kb-who">${WHO.map(([k, n]) => `<button class="chip ${S.who === k ? 'on' : ''}" data-w="${k}">${n}</button>`).join('')}</div></div>
      <ul class="kb-items kb-all">${items.length ? items.slice(0, 600).map(itemRow).join('') : '<li class="empty">Nothing matches</li>'}</ul>`;
  }
  const BARE_T = 'On their own / with Shift';
  function freeHtml() {
    const groups = MODS.filter(([m]) => m && m !== 'Shift+').map(([m, n]) => [n, S.scan.free.filter((c) => modOf(c) === m && !about(c).items.length)]).filter(([, l]) => l.length);
    const bare = S.scan.free.filter((c) => (!modOf(c) || modOf(c) === 'Shift+') && !about(c).items.length);
    return `<p class="kb-free-lead">Not used by Windows, by any app we know, or by anything running now. Click one to use it for the book.</p>
      ${[[BARE_T, bare], ...groups].filter(([, l]) => l.length).map(([n, l]) => `<div class="kb-free-g"><h4>${esc(n)} <small>${l.length} free</small></h4>
        <div class="kb-free">${l.map((c) => `<button class="kb-fk" data-use="${esc(c)}" title="Use ${esc(c)} for the book">${esc((n === BARE_T ? modOf(c) : '') + disp(keyOf(c)))}</button>`).join('')}</div></div>`).join('')}`;
  }
  function footHtml() {
    const sc = S.scan;
    const t = new Date(sc.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return `<p class="kb-foot">Checked ${sc.tested} combinations at ${t}${sc.icons ? ` · ${sc.icons} icon shortcut key${sc.icons === 1 ? '' : 's'}` : ''}.
      Windows tells if a key is held right now, but not by which program. Games and some apps (like Discord’s own keybinds or AutoHotkey) read keys directly and never tell Windows — their defaults are listed when the app is installed, but your own changes in them can’t be seen.</p>`;
  }

  /* ---------- games and apps ---------- */
  const GMODS = [['', 'No modifier'], ['Shift+', 'Shift'], ['Ctrl+', 'Ctrl'], ['Alt+', 'Alt'], ['Ctrl+Shift+', 'Ctrl+Shift'], ['Ctrl+Alt+', 'Ctrl+Alt'], ['Alt+Shift+', 'Alt+Shift']];
  const DEVS = [['all', 'All'], ['kb', 'Keyboard'], ['mouse', 'Mouse'], ['pad', 'Controller'], ['joy', 'Joystick / HOTAS'], ['changed', 'Changed by you'], ['clash', 'Clashes']];
  async function loadGames() { try { S.games = await gapi().list(); } catch { S.games = []; } S.gamesLoaded = true; paintRight(); }
  async function readGame(id, force) {
    if (S.gload[id] || (S.gres[id] && !force)) return;
    S.gload[id] = true; S.gerr[id] = ''; paintRight();
    try { S.gres[id] = await gapi().read(id); } catch (e) { S.gerr[id] = String(e.message || e); }
    S.gload[id] = false; paintRight();
  }
  async function addGame() {
    if (S.adding) return;
    S.adding = true; paintRight();
    try {
      const r = await gapi().add();
      if (r && r.id) {
        S.gres[r.id] = r.result; await loadGames(); S.src = r.id; localStorage.setItem('twb-kb-src', r.id); S.gview = 'board'; S.gpick = '';
        const n = (r.result.sets || []).reduce((a, x) => a + x.binds.length, 0);
        say(r.again ? `${r.result.name} is already in the list — read again` : n ? `Added ${r.result.name}: ${n} keys found` : `Added ${r.result.name} — no keys the book can read (see the note on the right)`, !n);
      }
    } catch (e) { say(String(e.message || e), true); }
    S.adding = false; paintRight();
  }
  const curGame = () => S.gres[S.src];
  const curSet = () => { const g = curGame(); if (!g || !g.sets.length) return null; return g.sets[Math.min(S.gset[S.src] || 0, g.sets.length - 1)]; };
  /* what else on the PC grabs a key the game uses: Windows, apps, the book, overlays inside games */
  function grabbers(combo) {
    if (!combo || !S.scan) return [];
    return S.scan.items.filter((i) => i.keys === combo && (i.scope === 'g' || i.scope === 'games') && !(i.kind === 'windows' && /^Alt\+F4$/.test(combo) && false));
  }
  function gameState(combo) {
    const set = curSet();
    const uses = set ? set.binds.filter((b) => b.combo === combo) : [];
    const g = grabbers(combo);
    const state = uses.length && g.length ? 'clash' : uses.length ? 'game' : g.length ? 'other' : 'free';
    return { uses, g, state };
  }
  function paintGame() {
    const g = S.games.find((x) => x.id === S.src), res = curGame(), set = curSet();
    R.querySelector('.kb-views').innerHTML = [['board', 'Keyboard'], ['list', 'Keys'], ['clash', 'Clashes']].map(([v, n]) => `<button class="chip ${S.gview === v ? 'on' : ''}" data-gv="${v}">${n}</button>`).join('');
    R.querySelector('.kb-head-btns').innerHTML = `<button class="chip kb-gread" ${S.gload[S.src] ? 'disabled' : ''} title="Read the game's files again (after you changed keys in the game)">${S.gload[S.src] ? 'Reading…' : 'Read again'}</button>
      <button class="chip kb-gdel ${S.gdelArm === S.src ? 'armed' : ''}" title="Take it off this list (nothing in the game changes)">${S.gdelArm === S.src ? 'Sure?' : 'Remove'}</button>`;
    const body = R.querySelector('.kb-body');
    if (!res) { readGame(S.src); body.innerHTML = `<div class="kb-wait">${S.gerr[S.src] ? `<span class="bad">${esc(S.gerr[S.src])}</span>` : `Reading ${esc(g ? g.name : '')}’s keybinds…`}</div>`; return; }
    const head = `<div class="kb-ghead"><b>${esc(g ? g.name : res.name)}</b><small>${esc(res.kind === 'unknown' ? 'Format not recognised' : res.kind)}${set ? ` · ${set.binds.length} bindings` : ''}</small>
      ${res.sets.length > 1 ? `<div class="seg kb-gsets">${res.sets.map((x, i) => `<button class="chip ${x === set ? 'on' : ''}" data-gs="${i}">${esc(x.name)}</button>`).join('')}</div>` : ''}</div>
      ${set && set.note ? `<p class="kb-gnote">${esc(set.note)}</p>` : ''}`;
    let main;
    if (!set) main = `<div class="kb-wait"><span>${esc((res.notes || []).join(' ') || 'No keys found.')}</span>${res.other && res.other.length ? `<small>Files that look like keybinds, in a format the book can’t read yet:</small><ul class="kb-files">${res.other.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}</div>`;
    else main = S.gview === 'list' ? gameListHtml(set) : S.gview === 'clash' ? gameClashHtml(set) : gameBoardHtml(set);
    body.innerHTML = head + main + gameFootHtml(res);
    if (S.gview === 'list') { const f = body.querySelector('.kb-gfind'); if (f && S.focusFind) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }
  }
  function gameBoardHtml(set) {
    const m = S.gmod;
    const keys = drawBoard(m, (combo, label, part, style) => {
      const a = gameState(combo);
      const tip = `${keysTxt(combo)} — ${a.uses.length ? a.uses.map((b) => b.label).join(', ') : 'not used by the game'}${a.g.length ? ' · also: ' + a.g.map((i) => i.who).join(', ') : ''}`;
      return `<button class="kb-k g-${a.state} ${part} ${S.gpick === combo ? 'sel' : ''}" style="${style}" data-gk="${esc(combo)}" title="${esc(tip)}">${esc(label)}</button>`;
    });
    const counts = set.binds.reduce((a, b) => (a[b.dev] = (a[b.dev] || 0) + 1, a), {});
    const other = ['mouse', 'pad', 'joy'].filter((d) => counts[d]).map((d) => `${counts[d]} ${{ mouse: 'mouse', pad: 'controller', joy: 'joystick' }[d]}`).join(' · ');
    return `<div class="seg kb-mods">${GMODS.map(([v, n]) => `<button class="chip ${v === m ? 'on' : ''}" data-gm="${esc(v)}">${esc(n)}</button>`).join('')}</div>
      ${kbSetup()}${keys}
      <div class="kb-legend"><span><i class="kb-dot g-game"></i>Used by the game</span><span><i class="kb-dot g-clash"></i>Clash — something else grabs it too</span><span><i class="kb-dot g-other"></i>Not in the game, but taken on the PC</span><span><i class="kb-dot s-free"></i>Free</span>${other ? `<span class="kb-also">+ ${other} bindings in “Keys”</span>` : ''}</div>
      ${gameDetailHtml()}`;
  }
  function gameDetailHtml() {
    if (!S.gpick) return '<div class="kb-detail"><small>Click a key to see what it does in the game — and what else on the PC uses it.</small></div>';
    const a = gameState(S.gpick);
    return `<div class="kb-detail"><div class="kb-detail-head"><span class="kb-keys">${keysHtml(S.gpick)}</span><span class="kb-st g-${a.state}">${{ clash: 'Clash', game: 'Used by the game', other: 'Taken on the PC', free: 'Free' }[a.state]}</span></div>
      ${a.uses.length ? `<ul class="kb-items">${a.uses.map(gameRow).join('')}</ul>` : '<small>The game does not use this key.</small>'}
      ${a.g.length ? `<p class="kb-alsoh">Also used on this PC:</p><ul class="kb-items">${a.g.map(itemRow).join('')}</ul>` : ''}</div>`;
  }
  function gameRow(b) {
    const g = grabbers(b.combo);
    return `<li class="kb-it g-${g.length ? 'clash' : 'game'}"><span class="kb-keys">${keysHtml(b.keys)}</span><span class="kb-it-txt"><b>${esc(b.label)}${b.changed ? '<i class="kb-chg">your change</i>' : ''}</b>
      <small>${esc(b.group)}${g.length ? ` · <span class="kb-live">also ${esc(g.map((i) => i.who + ': ' + (i.kind === 'mine' ? actionName(i.what) : i.what)).join(' · '))}</span>` : ''}</small></span></li>`;
  }
  function gameListHtml(set) {
    const q = S.gfind.trim().toLowerCase();
    let l = set.binds.filter((b) => S.gdev === 'all' || b.dev === S.gdev || (S.gdev === 'changed' && b.changed) || (S.gdev === 'clash' && grabbers(b.combo).length));
    if (q) l = l.filter((b) => (b.keys + ' ' + b.label + ' ' + b.group).toLowerCase().includes(q));
    const groups = {};
    l.forEach((b) => { (groups[b.group] = groups[b.group] || []).push(b); });
    const n = Object.keys(groups);
    return `<div class="kb-tools"><input class="kb-find kb-gfind" placeholder="Search a key or action…" value="${esc(S.gfind)}" spellcheck="false">
        <div class="seg kb-gdevs">${DEVS.map(([k, t]) => `<button class="chip ${S.gdev === k ? 'on' : ''}" data-gd="${k}">${t}</button>`).join('')}</div></div>
      ${n.length ? n.slice(0, 80).map((gname) => `<div class="kb-ggrp"><h4>${esc(gname)} <small>${groups[gname].length}</small></h4><ul class="kb-items">${groups[gname].slice(0, 300).map(gameRow).join('')}</ul></div>`).join('') : '<p class="kb-free-lead">Nothing matches.</p>'}`;
  }
  function gameClashHtml(set) {
    const l = set.binds.filter((b) => b.dev === 'kb' && grabbers(b.combo).length);
    if (!S.scan) return '<p class="kb-free-lead">Checking the PC’s keys first…</p>';
    return `<p class="kb-free-lead">${l.length ? `${l.length} of the game’s keys are also grabbed by something else on this PC. Overlays and Windows usually win — the game never gets the key.` : 'No clashes: nothing else on this PC grabs the keys this game uses.'}</p>
      ${l.length ? `<ul class="kb-items">${l.map(gameRow).join('')}</ul>` : ''}`;
  }
  function gameFootHtml(res) {
    const t = new Date(res.at || Date.now()).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return `<div class="kb-foot">Read at ${t} from: ${res.files.length ? res.files.map((f) => `<code title="${esc(f)}">${esc(f.split('\\').slice(-3).join('\\'))}</code>`).join(' ') : 'no files'}.
      ${(res.notes || []).filter(Boolean).map((n) => `<br>${esc(n)}`).join('')}
      ${res.other && res.other.length && res.sets.length ? `<br>Also found, but can’t read: ${res.other.map((f) => `<code title="${esc(f)}">${esc(f.split('\\').pop())}</code>`).join(' ')}` : ''}
      <br>The book only reads these files — it never changes the game.</div>`;
  }

  /* ---------- Keybind helper: the book's own picks, and the AI for the rest ---------- */
  S.hp = { checked: false, playing: [], game: localStorage.getItem('twb-kb-hgame') || '', goal: '', where: 'anywhere', hand: 'wasd', ai: localStorage.getItem('twb-ai-pick') || 'chatgpt' };
  const GOALS = ['Push to talk', 'Mute my microphone', 'Take a screenshot', 'Start / stop recording', 'Show / hide the book', 'Open Discord', 'Skip song', 'Type a message (macro)', 'Toggle the overlay'];
  const AIS = [['chatgpt', 'ChatGPT'], ['copilot', 'Copilot'], ['claude', 'Claude'], ['gemini', 'Gemini'], ['grok', 'Grok'], ['perplexity', 'Perplexity'], ['deepseek', 'DeepSeek'], ['qwen', 'Qwen'], ['local', 'Local AI'], ['local2', 'Local AI 2']];
  async function checkPlaying() {
    S.hp.checked = true;
    try { S.hp.playing = api().playing ? await api().playing() : []; } catch { S.hp.playing = []; }
    const p = S.hp.playing[0];
    if (p && !S.hp.game) { S.hp.game = p.gk || p.name; }
    if (S.hp.game && S.games.some((g) => g.id === S.hp.game)) readGame(S.hp.game);
    if (S.view === 'helper') paintRight();
  }
  // every key the chosen game already uses (from its own settings files, read by the book)
  function gameKeys() {
    const g = S.games.find((x) => x.id === S.hp.game), r = g && S.gres[g.id];
    if (!r) return null;
    const set = new Set();
    (r.sets || []).forEach((st) => (st.binds || []).forEach((b) => (b.keys || []).forEach((k) => set.add(String(k)))));
    return set;
  }
  // the book's own picks: free everywhere in Windows and your apps, not used by the game, easy to reach
  function suggest() {
    if (!S.scan) return [];
    const used = gameKeys() || new Set();
    const key = (c) => keyOf(c), mod = (c) => modOf(c);
    const reach = S.hp.hand === 'wasd' ? 'QERTFGZXCVB12345' : S.hp.hand === 'num' ? '' : 'QWERTYUIOPASDFGHJKLZXCVBNM1234567890';
    const score = (c) => {
      const k = key(c), m = mod(c); let p = 0;
      if (reach.includes(k)) p += 6; if (/^Num/.test(k) && S.hp.hand === 'num') p += 7; if (/^F([1-9]|1[0-2])$/.test(k)) p += 3;
      if (m === 'Ctrl+Shift+' || m === 'Alt+Shift+' || m === 'Ctrl+Alt+') p += 2; if (m.includes('Win+')) p -= 4; if (!m) p += S.hp.where === 'game' ? 4 : -2;
      if (used.has(c) || used.has(k) && !m) p -= 50;
      if (S.hp.where === 'game' && m.includes('Alt+') && /Tab|F4/.test(k)) p -= 50;
      return p;
    };
    return S.scan.free.filter((c) => !used.has(c)).map((c) => [c, score(c)]).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([c]) => c);
  }
  function helperHtml() {
    const H = S.hp, gname = (S.games.find((g) => g.id === H.game) || {}).name || H.game;
    const used = gameKeys(), sug = suggest();
    const playing = H.playing.length ? `🎮 Playing now: <b>${esc(H.playing.map((p) => p.name).join(', '))}</b>` : 'No game running right now — pick the game below';
    return `<div class="kh">
      <div class="kh-now">${playing} <button class="chip sm kh-check" title="Look again">⟳</button></div>
      <div class="kh-grid">
        <label>Game<select class="kh-game"><option value="">— none / just Windows —</option>${S.games.map((g) => `<option value="${esc(g.id)}" ${H.game === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}${H.game && !S.games.some((g) => g.id === H.game) ? `<option value="${esc(H.game)}" selected>${esc(H.game)} (not added here)</option>` : ''}</select></label>
        <label>Where it should work<select class="kh-where"><option value="anywhere" ${H.where === 'anywhere' ? 'selected' : ''}>Anywhere (also while gaming)</option><option value="game" ${H.where === 'game' ? 'selected' : ''}>Inside the game</option></select></label>
        <label>Your hands<select class="kh-hand"><option value="wasd" ${H.hand === 'wasd' ? 'selected' : ''}>Left hand on WASD</option><option value="num" ${H.hand === 'num' ? 'selected' : ''}>Right hand on the numpad</option><option value="any" ${H.hand === 'any' ? 'selected' : ''}>Doesn't matter</option></select></label>
      </div>
      <label class="kh-goal">What do you want a key for?<input class="wd-in kh-goalin" list="kh-goals" value="${esc(H.goal)}" placeholder="e.g. push to talk, mute mic, open the map…"><datalist id="kh-goals">${GOALS.map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label>
      <h4 class="sw-h">The book's picks${gname ? ` — free in Windows, your apps and ${esc(gname)}` : ' — free in Windows and your apps'}</h4>
      ${H.game && S.games.some((g) => g.id === H.game) && !used ? '<p class="kh-note">Reading the game’s keys…</p>' : !H.game ? '<p class="kh-note">Pick your game too, so the picks don’t clash with its keys. Add a game with “+ Add game or app” above.</p>' : ''}
      <div class="kh-sug">${sug.length ? sug.map((c) => `<button class="kh-k" data-use="${esc(c)}" title="Use ${esc(keysTxt(c))}">${keysHtml(c)}</button>`).join('') : '<p class="kh-note">Checking which keys are free…</p>'}</div>
      <small class="kh-note">Click one to make it a keybind. ${used ? `${esc(gname)} uses ${used.size} keys — none of these.` : ''}</small>
      <div class="kh-ai"><h4 class="sw-h">Ask the AI</h4>
        <p class="kh-note">The book writes the question for you — your game, its keys, the keys Windows and your apps use, and what you want — and opens it in the AI chapter.</p>
        <div class="kh-airow"><select class="kh-aisel">${AIS.map(([k, n]) => `<option value="${k}" ${H.ai === k ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="gold-btn sm kh-ask">✦ Ask for suggestions</button></div></div>
    </div>`;
  }
  function helperPrompt() {
    const H = S.hp, g = S.games.find((x) => x.id === H.game), gname = g ? g.name : H.game;
    const used = gameKeys(), taken = S.scan ? [...new Set(S.scan.items.filter((i) => i.scope === 'g').map((i) => i.keys))] : [];
    const mine = (S.st ? S.st.binds : []).map((b) => `${b.keys} = ${actionName(b.action)}`);
    return [`Help me pick a keyboard shortcut on my Windows PC${H.goal ? ' for: ' + H.goal : ''}.`,
      gname ? `I am playing ${gname}. It must not clash with the game's own keys${used ? ': ' + [...used].slice(0, 120).join(', ') : ''}.` : '',
      `It should work ${H.where === 'game' ? 'inside the game' : 'anywhere, also while a game is in front'}. ${H.hand === 'wasd' ? 'My left hand stays on WASD and my right hand on the mouse.' : H.hand === 'num' ? 'My right hand can use the numpad.' : ''}`,
      taken.length ? `Already taken system-wide (Windows and my apps): ${taken.slice(0, 120).join(', ')}.` : '',
      mine.length ? `My own keybinds: ${mine.join('; ')}.` : '',
      S.scan && S.scan.free.length ? `Free combinations the PC reported include: ${suggest().join(', ')}.` : '',
      'Suggest 5 good options, easy to reach in the middle of a fight, explain why for each, and warn me about any that games often use. Keep it short.'].filter(Boolean).join(' ');
  }
  function askHelper() {
    const q = helperPrompt(), i = (window.HawkzyMenus || []).findIndex((m) => m.name === 'AI');
    localStorage.setItem('twb-ai-pick', S.hp.ai);
    if (i < 0 || !window.HawkzyGo) { const a = window.hawkzy && window.hawkzy.ai; if (a) a.open(S.hp.ai, q).catch(() => {}); return; }
    window.__twbAiAsk = { id: S.hp.ai, q, at: Date.now() };
    window.HawkzyGo(i);
  }

  /* ---------- actions ---------- */
  function startDraft(keys, id) {
    const b = id && S.st.binds.find((x) => x.id === id);
    S.draft = { id: id || '', keys: keys || (b && b.keys) || '', action: (b && b.action) || '' };
    loadApps();
    setCapture(!keys && !b);
  }
  /* catching keys: the whole window listens (not only the box), so nothing is lost when the page redraws;
     the book's own global keys are let go meanwhile, so keys it already holds reach the page too */
  function setCapture(on) {
    on = !!on;
    if (S.capture !== on) { try { const p = api().pause && api().pause(on); if (p && p.catch) p.catch(() => {}); } catch {} }
    S.capture = on; paintLeft();
  }
  function onCapKey(e) {
    if (!S.capture || !S.draft || !L || !L.isConnected) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    if (e.type === 'keyup') {
      if (e.code !== 'PrintScreen') return;              // Print Screen only arrives as "key up" in a page
      S.draft.keys = (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + 'PrintScreen'; say(''); return setCapture(false);
    }
    if (e.repeat) return;
    if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) return setCapture(false);
    const k = codeName(e.code); if (!k) return;                // only a modifier so far: wait for the key
    const mod = (e.metaKey ? 'Win+' : '') + (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '');
    if ((!mod || mod === 'Shift+') && !BARE.test(k)) { say(`${mod}${keysTxt(k)} alone is how you type — hold Ctrl, Alt or Win too`, true); return; }
    S.draft.keys = mod + k; say(''); setCapture(false);
  }
  window.addEventListener('keydown', onCapKey, true);
  window.addEventListener('keyup', onCapKey, true);
  // a click anywhere else stops catching
  window.addEventListener('mousedown', (e) => { if (S.capture && !(e.target.closest && e.target.closest('.kb-cap'))) setCapture(false); }, true);
  window.addEventListener('blur', () => { if (S.capture) setCapture(false); });
  async function saveDraft() {
    const d = S.draft; if (!d || !d.keys || !d.action) return;
    const list = S.st.binds.map((b) => ({ ...b }));
    const i = list.findIndex((b) => b.id === d.id);
    if (i >= 0) list[i] = { ...list[i], keys: d.keys, action: d.action, on: true };
    else list.push({ id: '', keys: d.keys, action: d.action, on: true });
    if (await saveBinds(list, `${d.keys} now: ${actionName(d.action)}`)) { S.draft = null; setCapture(false); }
  }

  function mount(l, r) {
    L = l; R = r;
    L.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.closest('.kb-add')) return startDraft();
      if (t.closest('.kb-addmacro')) { S.mdraft = { id: '', name: '', steps: [{ t: 'text', v: '' }] }; S.draft = null; paintLeft(); const n = L.querySelector('.kb-mname'); if (n) n.focus(); return; }
      if (S.mdraft) {
        const ad = t.closest('[data-add]'); if (ad) { S.mdraft.steps.push({ t: ad.dataset.add, v: ad.dataset.add === 'wait' ? '500' : '' }); return paintLeft(); }
        const li = t.closest('.kb-steps li');
        if (li && t.closest('.kb-sx')) { S.mdraft.steps.splice(+li.dataset.i, 1); return paintLeft(); }
        const mv = li && t.closest('[data-mv]'); if (mv) { const i = +li.dataset.i, j = i + +mv.dataset.mv, a = S.mdraft.steps; if (j >= 0 && j < a.length) { [a[i], a[j]] = [a[j], a[i]]; } return paintLeft(); }
        if (t.closest('.kb-mcancel')) { S.mdraft = null; return paintLeft(); }
        if (t.closest('.kb-mtest')) { try { await api().testMacro(S.mdraft.id); say('Click into the program now — the macro plays in 3 seconds'); } catch (er) { say(String(er.message || er), true); } return; }
        if (t.closest('.kb-msave')) {
          const d = S.mdraft, steps = d.steps.filter((x) => String(x.v).trim() !== '').map((x) => ({ t: x.t, v: x.t === 'wait' ? Math.max(0, Math.min(10000, +x.v || 0)) : x.v }));
          if (!steps.length) return say('Add at least one step with something in it', true);
          const id = d.id || 'm' + Date.now().toString(36);
          const list = (S.macros || []).filter((m) => m.id !== id).concat([{ id, name: d.name.trim() || 'Macro', steps }]);
          if (!(await saveMacros(list))) return;
          S.mdraft = null;
          const has = S.st.binds.find((b) => b.action === 'macro:' + id);
          if (has) { say(`Saved “${d.name || 'Macro'}” — ${has.keys} plays it`); return paintLeft(); }
          startDraft(); if (S.draft) S.draft.action = 'macro:' + id; say('Saved — now press the keys that should play it'); return;
        }
      }
      const mr = t.closest('.kb-mrow');
      if (mr) {
        const m = S.macros.find((x) => x.id === mr.dataset.mid); if (!m) return;
        if (t.closest('.kb-medit')) { S.mdraft = { id: m.id, name: m.name, steps: m.steps.map((x) => ({ ...x, v: String(x.v) })) }; S.draft = null; return paintLeft(); }
        if (t.closest('.kb-mkey')) { startDraft(); if (S.draft) S.draft.action = 'macro:' + m.id; return paintLeft(); }
        if (t.closest('.kb-mdel')) { if (await saveMacros(S.macros.filter((x) => x.id !== m.id))) say(`Removed the macro “${m.name}”`); return; }
      }
      if (t.closest('.kb-cap')) return setCapture(!S.capture);
      if (t.closest('.kb-cancel')) { S.draft = null; return setCapture(false); }
      if (t.closest('.kb-save')) return saveDraft();
      const row = t.closest('.kb-bind'); if (!row) return;
      const id = row.dataset.id;
      if (t.closest('.kb-edit')) return startDraft('', id);
      if (t.closest('.kb-del')) {
        if (S.delArm !== id) { S.delArm = id; paintLeft(); return setTimeout(() => { if (S.delArm === id) { S.delArm = ''; paintLeft(); } }, 3500); }
        S.delArm = '';
        const b = S.st.binds.find((x) => x.id === id);
        return saveBinds(S.st.binds.filter((x) => x.id !== id), `Removed ${b ? b.keys : 'the keybind'}`);
      }
    });
    L.addEventListener('input', (e) => {
      if (!S.mdraft) return;
      if (e.target.classList.contains('kb-mname')) S.mdraft.name = e.target.value;
      const li = e.target.closest('.kb-steps li'); if (li && e.target.classList.contains('kb-sv')) S.mdraft.steps[+li.dataset.i].v = e.target.value;
    });
    L.addEventListener('keydown', (e) => { if (e.target.closest && e.target.closest('.kb-mdraft')) e.stopPropagation(); });   // typing ← → must not turn the page
    L.addEventListener('change', (e) => {
      if (e.target.classList.contains('kb-st') && S.mdraft) { const i = +e.target.closest('li').dataset.i; S.mdraft.steps[i] = { t: e.target.value, v: e.target.value === 'wait' ? '500' : '' }; return paintLeft(); }
      if (e.target.classList.contains('kb-act')) {
        if (e.target.value !== '__custom') { S.draft.action = e.target.value; return paintLeft(); }
        const before = S.draft.action;
        e.target.value = before || '';
        return Promise.resolve(api().pickFile ? api().pickFile() : null).then((p) => { if (p && S.draft) { S.draft.action = 'open:' + p; } paintLeft(); })
          .catch((err) => { if (S.draft) S.draft.action = before; say(String(err.message || err), true); });
      }
      if (e.target.classList.contains('kb-on')) {
        const id = e.target.closest('.kb-bind').dataset.id;
        const list = S.st.binds.map((b) => (b.id === id ? { ...b, on: e.target.checked } : b));
        const b = list.find((x) => x.id === id);
        saveBinds(list, `${b.keys} ${b.on ? 'is on' : 'is off'}`);
      }
    });
    R.addEventListener('click', (e) => {
      const t = e.target;
      const lk = t.closest('.kb-lookup');
      if (lk) { const d = window.hawkzy && window.hawkzy.drivers; const u = 'https://duckduckgo.com/?q=' + encodeURIComponent(lk.dataset.q + ' keyboard layout size'); if (d && d.open) d.open(u); else window.open(u, '_blank', 'noopener'); return; }
      const src = t.closest('.kb-src');
      if (src) { if (src.classList.contains('kb-src-add')) return addGame(); S.src = src.dataset.src; localStorage.setItem('twb-kb-src', S.src); S.gpick = ''; S.gdelArm = ''; return paintRight(); }
      if (S.src !== 'pc') {
        const gv = t.closest('[data-gv]'); if (gv) { S.gview = gv.dataset.gv; return paintRight(); }
        const gs = t.closest('[data-gs]'); if (gs) { S.gset[S.src] = +gs.dataset.gs; S.gpick = ''; return paintRight(); }
        const gm = t.closest('[data-gm]'); if (gm) { S.gmod = gm.dataset.gm; S.gpick = ''; return paintRight(); }
        const gk = t.closest('[data-gk]'); if (gk) { S.gpick = S.gpick === gk.dataset.gk ? '' : gk.dataset.gk; return paintRight(); }
        const gd = t.closest('[data-gd]'); if (gd) { S.gdev = gd.dataset.gd; S.focusFind = false; return paintRight(); }
        if (t.closest('.kb-gread')) return readGame(S.src, true);
        if (t.closest('.kb-gdel')) {
          const id = S.src;
          if (S.gdelArm !== id) { S.gdelArm = id; paintRight(); return setTimeout(() => { if (S.gdelArm === id) { S.gdelArm = ''; paintRight(); } }, 3500); }
          S.gdelArm = '';
          return gapi().remove(id).then((l) => { S.games = l; delete S.gres[id]; S.src = 'pc'; localStorage.setItem('twb-kb-src', 'pc'); paintRight(); });
        }
        return;
      }
      if (S.view === 'helper') {
        if (t.closest('.kh-check')) { S.hp.checked = false; return paintRight(); }
        if (t.closest('.kh-ask')) return askHelper();
      }
      const v = t.closest('.kb-views .chip'); if (v) { S.view = v.dataset.v; localStorage.setItem('twb-kb-view', S.view); return paintRight(); }
      if (t.closest('.kb-rescan')) return scan();
      const m = t.closest('.kb-mods .chip'); if (m) { S.mod = m.dataset.m; S.pick = ''; localStorage.setItem('twb-kb-mod', S.mod); return paintRight(); }
      const k = t.closest('.kb-k'); if (k && k.dataset.k) { S.pick = S.pick === k.dataset.k ? '' : k.dataset.k; return paintRight(); }
      const w = t.closest('.kb-who .chip'); if (w) { S.who = w.dataset.w; S.focusFind = false; return paintRight(); }
      const u = t.closest('.kb-use, .kb-fk, .kh-k'); if (u) { startDraft(u.dataset.k || u.dataset.use); say(`Now pick what ${u.dataset.k || u.dataset.use} should do`); }
    });
    R.addEventListener('change', (e) => {
      const c = e.target.classList;
      if (c.contains('kh-game')) { S.hp.game = e.target.value; localStorage.setItem('twb-kb-hgame', S.hp.game); if (S.games.some((g) => g.id === S.hp.game)) readGame(S.hp.game); return paintRight(); }
      if (c.contains('kh-where')) { S.hp.where = e.target.value; return paintRight(); }
      if (c.contains('kh-hand')) { S.hp.hand = e.target.value; return paintRight(); }
      if (c.contains('kh-aisel')) { S.hp.ai = e.target.value; return; }
      if (c.contains('kh-goalin')) { S.hp.goal = e.target.value; return; }
      if (e.target.classList.contains('kb-size')) { KB.size = e.target.value; localStorage.setItem('twb-kb-size', KB.size); return paintRight(); }
      if (e.target.classList.contains('kb-region')) { KB.region = e.target.value; localStorage.setItem('twb-kb-region', KB.region); return paintRight(); }
    });
    R.addEventListener('input', (e) => {
      if (e.target.classList.contains('kh-goalin')) { S.hp.goal = e.target.value; return; }
      if (e.target.classList.contains('kb-gfind')) { S.gfind = e.target.value; S.focusFind = true; return paintRight(); }
      if (e.target.classList.contains('kb-find')) { S.find = e.target.value; S.focusFind = true; paintRight(); }
    });
    R.addEventListener('keydown', (e) => { if (e.target.classList.contains('kb-find') || e.target.classList.contains('kh-goalin')) e.stopPropagation(); });   // typing ← → must not turn the page

    paintLeft(); paintRight();
    loadState();
    loadMacros();
    loadGames();
    loadApps();
    if (!S.scan || Date.now() - S.scan.at > 60000) scan();
  }

  window.MenuKeys = { left, right, mount, _codeName: codeName };
})();
