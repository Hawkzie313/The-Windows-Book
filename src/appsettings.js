/* =========================================================
   THE WINDOWS BOOK — settings for the book itself (⚙ in the title bar)
   Look (theme, light/dark, font, size, motion), background & startup,
   and up to 3 profiles. Each profile keeps its own look, its own
   choices on the Settings, Advanced and Notifications pages, and can
   save + re-apply the PC's Windows settings and Advanced tweaks.
   Loaded right after bridge.js so the look is set before the page draws.
   ========================================================= */
(() => {
  const KEY = 'twb-app';
  const MAX_PROFILES = 3;
  // page choices that belong to a profile (swapped when you switch)
  const PAGE_KEYS = { ntf: ['hawkzy-ntf'], set: ['hawkzy-settings-sel'], adv: ['hawkzy-tw-cat', 'twb-clean-sel', 'twb-reg-cats'] };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sw = (cls, on, dis) => `<label class="sw ${on ? 'on' : ''}"><input type="checkbox" class="${cls}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}><i></i></label>`;

  /* ---------- themes: dark colours; light mode is worked out from them ---------- */
  const GOLD = { gold: '#d4a640', goldHi: '#f5dc85', goldLo: '#8a6420', orn: ['#f7e08a', '#d4a640', '#9c7322', '#f0cf6e'] };
  const SILVER = { gold: '#c9d1dc', goldHi: '#f3f6fa', goldLo: '#7b8698', orn: ['#f4f7fb', '#c9d1dc', '#808ca0', '#e2e8f0'] };
  const THEMES = {
    royal:    { name: 'Royal',    note: 'Purple & gold', ...GOLD, black: '#07040b', night: '#100818', plum: '#1d0f2c', purple: '#3b1a5c', violet: '#6b34a3', purpleHi: '#4a2172', glow1: '#2a1342', glow2: '#1a0b28', text: '#eadfc8', muted: '#a593b8', accent: '#b77be8' },
    emerald:  { name: 'Emerald',  note: 'Forest green & gold', ...GOLD, black: '#030806', night: '#08140f', plum: '#0e2219', purple: '#16422e', violet: '#227a54', purpleHi: '#1c5a3f', glow1: '#0f3324', glow2: '#0a2118', text: '#e6e2cc', muted: '#9cb8a8', accent: '#6fd6a2' },
    crimson:  { name: 'Crimson',  note: 'Deep red & gold', ...GOLD, black: '#0a0405', night: '#160709', plum: '#2a0d12', purple: '#5a1622', violet: '#9e2a3c', purpleHi: '#74202e', glow1: '#3a0f18', glow2: '#240a10', text: '#efe0d6', muted: '#c09aa2', accent: '#f07a8c' },
    sapphire: { name: 'Sapphire', note: 'Midnight blue & silver', ...SILVER, black: '#04060c', night: '#080d1a', plum: '#0f1830', purple: '#1a2d5c', violet: '#2f56a8', purpleHi: '#213a72', glow1: '#13234a', glow2: '#0b1630', text: '#e3e8f0', muted: '#98a6bf', accent: '#7fb2ff' },
    cyberpunk: { name: 'Cyberpunk', note: 'Black, neon yellow & cyan', gold: '#f3e600', goldHi: '#fff78a', goldLo: '#8f8700', orn: ['#fff78a', '#f3e600', '#00e5ff', '#fcee4a'], black: '#040405', night: '#0a0b0e', plum: '#121419', purple: '#1d2129', violet: '#00a6bd', purpleHi: '#16323a', glow1: '#0d2a30', glow2: '#0b1216', text: '#e9f3f5', muted: '#8fa6ab', accent: '#00e5ff' },
    rose:     { name: 'Rose',     note: 'Plum & rose gold', gold: '#e0a88c', goldHi: '#f8dccb', goldLo: '#9a6450', orn: ['#f8dccb', '#e0a88c', '#a86a55', '#f0c2ac'], black: '#0a0507', night: '#170a10', plum: '#2a1220', purple: '#522540', violet: '#8e406b', purpleHi: '#6a2f52', glow1: '#3a1830', glow2: '#241020', text: '#f0e2dc', muted: '#c0a0b2', accent: '#f09cc4' },
    gunmetal: { name: 'Gunmetal', note: 'Steel grey & copper', gold: '#c98a52', goldHi: '#f0c8a0', goldLo: '#7d4c26', orn: ['#f0c8a0', '#c98a52', '#85532c', '#e2ac7c'], black: '#050607', night: '#0b0e11', plum: '#151a1f', purple: '#262e37', violet: '#4a5a6b', purpleHi: '#323d49', glow1: '#1a2129', glow2: '#11161b', text: '#e3e6e9', muted: '#9ba5af', accent: '#e8955a' },
    blossom:  { name: 'Blossom',  note: 'Lilac & pearl pink', gold: '#f0b4cf', goldHi: '#fde3ef', goldLo: '#a86f8a', orn: ['#fde3ef', '#f0b4cf', '#b07890', '#f7cde0'], black: '#0b060b', night: '#170c18', plum: '#271529', purple: '#4a2a52', violet: '#9560a6', purpleHi: '#683d75', glow1: '#381d40', glow2: '#231226', text: '#f5e8f1', muted: '#c9a9c6', accent: '#ff9fd0' },
    synthwave: { name: 'Synthwave ’84', note: 'Deep purple, hot pink & cyan', gold: '#ff7edb', goldHi: '#ffd1f3', goldLo: '#a0407f', orn: ['#ffd1f3', '#ff7edb', '#36f9f6', '#fede5d'], black: '#0d0618', night: '#170d29', plum: '#241b2f', purple: '#34294f', violet: '#7a3fd0', purpleHi: '#4a2f78', glow1: '#3a1c5c', glow2: '#1f1233', text: '#f5ecff', muted: '#b6a2d6', accent: '#36f9f6' },
    ocean:    { name: 'Ocean',    note: 'Deep teal & sand', gold: '#e0c08a', goldHi: '#f6e6c2', goldLo: '#9a7c48', orn: ['#f6e6c2', '#e0c08a', '#9a7c48', '#ecd4a6'], black: '#030809', night: '#071316', plum: '#0c2226', purple: '#12434a', violet: '#1d7c86', purpleHi: '#175a62', glow1: '#0e3338', glow2: '#092226', text: '#e8e2d4', muted: '#9fbcbf', accent: '#6fd4dc' }
  };
  const FONTS = {
    classic: { name: 'Classic', note: 'Engraved titles, book text', serif: '"Cinzel", "Trajan Pro", "Palatino Linotype", "Book Antiqua", Georgia, serif', body: '"Cormorant Garamond", "Palatino Linotype", "Book Antiqua", Georgia, serif' },
    synthwave: { name: 'Synthwave ’84', note: 'Audiowide titles, Saira text', serif: '"TWB Audiowide", "Segoe UI", sans-serif', body: '"TWB Saira", "Segoe UI", sans-serif' },
    scifi: { name: 'Sci-fi', note: 'Oxanium Bold titles, Exo 2 text', serif: '"TWB Oxanium Bold", "Segoe UI Semibold", sans-serif', body: '"TWB Exo 2", "Segoe UI", sans-serif' },
    modern: { name: 'Modern', note: 'Segoe UI, like Windows', serif: '"Segoe UI Semibold", "Segoe UI", system-ui, sans-serif', body: '"Segoe UI", system-ui, sans-serif' },
    cyberpunk: { name: 'Cyberpunk', note: 'Orbitron titles, Rajdhani text', serif: '"TWB Orbitron", "Segoe UI Semibold", sans-serif', body: '"TWB Rajdhani", "Segoe UI", sans-serif' },
    // Samsung's Choco Cooky when it is installed on this PC (it can't be shipped with the book); otherwise Windows' own handwritten Segoe Print
    choco: { name: 'Choco Cooky', note: 'Rounded & Playful', serif: '"Choco cooky", "ChocoCooky", "Segoe Print", "Comic Sans MS", cursive', body: '"Choco cooky", "ChocoCooky", "Segoe Print", "Comic Sans MS", cursive' }
  };
  // is a font really on this PC? (measure it against a fallback)
  const hasFont = (fam) => {
    try {
      const c = document.createElement('canvas').getContext('2d'), t = 'mmmmmmmmmlli The Windows Book';
      return ['monospace', 'serif'].some((b) => { c.font = `40px ${b}`; const w0 = c.measureText(t).width; c.font = `40px "${fam}", ${b}`; return c.measureText(t).width !== w0; });
    } catch { return false; }
  };
  if (!hasFont('Choco cooky') && !hasFont('ChocoCooky')) FONTS.choco.title = 'Choco Cooky isn’t installed on this PC, so this uses Segoe Print';
  const sizeOf = (v) => Math.min(200, Math.max(10, Math.round(+v / 5) * 5 || 100));   // Size: 10–200 %
  const DEF_LOOK = { theme: 'royal', mode: 'dark', font: 'classic', size: 100, text: 100, motion: true, sound: true, vol: 0.5, nsound: true, nvol: 0.6, asound: true, avol: 0.8, akind: 'bells' };

  /* ---------- Text Scale: every font size in the style sheets is multiplied by --ts ----------
     Done once: each rule's font-size (px, clamp(), calc() with px) becomes calc(<size> * var(--ts, 1)).
     Sizes in em / % follow their parent by themselves, so they are left alone. */
  let textReady = false;
  function prepText() {
    if (textReady) return; textReady = true;
    const walk = (rules) => {
      for (const r of rules || []) {
        if (r.cssRules && !(r instanceof CSSStyleRule)) { walk(r.cssRules); continue; }
        if (!r.style) continue;
        const fs = r.style.getPropertyValue('font-size');
        if (fs && /px/.test(fs) && !/--ts/.test(fs)) r.style.setProperty('font-size', `calc(${fs} * var(--ts, 1))`, r.style.getPropertyPriority('font-size'));
        if (r.cssRules && r.cssRules.length) walk(r.cssRules);
      }
    };
    for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch {} }
  }

  /* ---------- colour maths for light mode ---------- */
  const hex = (h) => { h = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const toHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
  const rgb = (h) => hex(h).join(',');

  function palette(look) {
    const t = THEMES[look.theme] || THEMES.royal;
    const light = resolvedMode(look) === 'light';
    if (!light) return { ...t, ink: t.black, deep: mix(t.plum, t.black, 0.3), onGold: t.night };
    const paper = '#fbf6ec';
    return {
      black: mix(t.violet, paper, 0.93), night: mix(t.violet, paper, 0.88), plum: mix(t.violet, paper, 0.8),
      purple: mix(t.violet, paper, 0.62), violet: mix(t.violet, '#000000', 0.05), purpleHi: mix(t.violet, paper, 0.5),
      glow1: mix(t.violet, paper, 0.78), glow2: mix(t.violet, paper, 0.9),
      ink: mix(t.violet, '#ffffff', 0.94), deep: mix(t.violet, '#ffffff', 0.86),
      gold: mix(t.gold, '#000000', 0.42), goldHi: mix(t.gold, '#000000', 0.6), goldLo: mix(t.gold, '#000000', 0.18),
      orn: [mix(t.orn[0], '#000000', 0.3), mix(t.orn[1], '#000000', 0.42), mix(t.orn[2], '#000000', 0.45), mix(t.orn[3], '#000000', 0.35)],
      text: mix(t.violet, '#1d1610', 0.82), muted: mix(t.violet, '#4a4048', 0.55), accent: mix(t.accent, '#000000', 0.38), onGold: '#fffaf0'
    };
  }
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  const resolvedMode = (look) => (look.mode === 'auto' ? (mq && mq.matches ? 'light' : 'dark') : look.mode === 'light' ? 'light' : 'dark');

  function applyLook(look) {
    look = { ...DEF_LOOK, ...look };
    const p = palette(look), f = FONTS[look.font] || FONTS.classic, r = document.documentElement;
    const set = (k, v) => r.style.setProperty(k, v);
    set('--black', p.black); set('--night', p.night); set('--plum', p.plum); set('--purple', p.purple); set('--violet', p.violet);
    set('--purple-hi', p.purpleHi); set('--glow1', p.glow1); set('--glow2', p.glow2);
    set('--gold', p.gold); set('--gold-hi', p.goldHi); set('--gold-lo', p.goldLo); set('--text', p.text); set('--muted', p.muted);
    set('--accent', p.accent); set('--on-gold', p.onGold);
    p.orn.forEach((c, i) => set(`--orn${i + 1}`, c));
    set('--gold-rgb', rgb(p.gold)); set('--goldhi-rgb', rgb(p.goldHi)); set('--goldlo-rgb', rgb(p.goldLo));
    set('--ink-rgb', rgb(p.ink)); set('--violet-rgb', rgb(p.violet)); set('--purple-rgb', rgb(p.purple)); set('--deep-rgb', rgb(p.deep));
    set('--muted-rgb', rgb(p.muted)); set('--text-rgb', rgb(p.text)); set('--accent-rgb', rgb(p.accent));
    set('--serif', f.serif); set('--body', f.body);
    r.dataset.twbMode = resolvedMode(look);
    r.dataset.twbTheme = look.theme;
    r.classList.toggle('calm', !look.motion);
    // Size zooms the whole page like Ctrl + / −. The app window zooms itself down to 25 %; below that (and in a
    // plain browser) the page is zoomed too, and made bigger by the same amount so it still fills the window.
    const size = sizeOf(look.size), own = window.hawkzy && window.hawkzy.uiFit;
    if (own) window.hawkzy.uiFit(Math.max(25, size));
    const k = own ? size / Math.max(25, size) : size / 100;
    r.style.zoom = k !== 1 ? String(k) : '';
    r.style.width = k !== 1 ? `calc(100vw / ${k})` : '';
    r.style.height = k !== 1 ? `calc(100vh / ${k})` : '';
    const ts = sizeOf(look.text) / 100;
    if (ts !== 1 || textReady) { prepText(); r.style.setProperty('--ts', String(ts)); }
    if (window.HawkzyFx) window.HawkzyFx.set({ on: look.sound !== false, vol: +look.vol, nOn: look.nsound !== false, nVol: +look.nvol, aOn: look.asound !== false, aVol: look.avol ?? 0.8, aKind: look.akind || 'bells' });
  }

  /* ---------- profiles ---------- */
  const readLS = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const writeLS = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} };
  const newId = () => 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
  const blankProfile = (name, look) => ({ id: newId(), name, pic: '', look: { ...DEF_LOOK, ...(look || {}) }, keep: { ntf: true, set: true, adv: true }, opts: { applyOnSwitch: false, tray: '' }, data: {}, snap: {} });
  let S = (() => {
    let s = null; try { s = JSON.parse(readLS(KEY)); } catch {}
    if (!s || !Array.isArray(s.profiles) || !s.profiles.length) {
      s = { profiles: [blankProfile('Profile 1')], active: '' };
      s.active = s.profiles[0].id;
    }
    // 0.6.2: Obsidian became Cyberpunk, Walnut became Synthwave ’84; Storybook, Clean and Palatino became Sci-fi, Cyberpunk and Synthwave ’84
    const OLD_THEME = { obsidian: 'cyberpunk', walnut: 'synthwave' }, OLD_FONT = { georgia: 'scifi', clean: 'cyberpunk', palatino: 'synthwave' };
    s.profiles.forEach((p) => { if (p.look) { p.look.theme = OLD_THEME[p.look.theme] || p.look.theme; p.look.font = OLD_FONT[p.look.font] || p.look.font; } });
    s.profiles = s.profiles.slice(0, MAX_PROFILES).map((p) => ({ ...blankProfile(p.name || 'Profile'), ...p, look: { ...DEF_LOOK, ...(p.look || {}) }, keep: { ntf: true, set: true, adv: true, ...(p.keep || {}) }, opts: { applyOnSwitch: false, tray: '', ...(p.opts || {}) }, data: p.data || {}, snap: p.snap || {} }));
    if (!s.profiles.some((p) => p.id === s.active)) s.active = s.profiles[0].id;
    return s;
  })();
  const save = () => { if (window.__twbRestoring) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { msg('Could not save — the picture may be too big', true); } pushTray(); };
  // the tray icon lists the profiles too (right-click → Profiles ▸)
  let traySent = '';
  function pushTray() {
    const a = window.hawkzy && window.hawkzy.app; if (!a || !a.trayProfiles) return;
    const list = S.profiles.map((p) => ({ id: p.id, name: p.name }));
    const sig = JSON.stringify([list, S.active]); if (sig === traySent) return;
    traySent = sig; a.trayProfiles(list, S.active);
  }
  const active = () => S.profiles.find((p) => p.id === S.active) || S.profiles[0];
  const keysOf = (p) => Object.entries(PAGE_KEYS).filter(([k]) => p.keep[k] !== false).flatMap(([, ks]) => ks);
  function captureKeys(p) { keysOf(p).forEach((k) => { p.data[k] = readLS(k); }); }

  function switchTo(id, fromTray) {
    const from = active(), to = S.profiles.find((p) => p.id === id);
    if (!to || to.id === from.id) return;
    captureKeys(from);
    // the new profile's page choices replace the old ones (a page it never used starts fresh)
    new Set([...keysOf(from), ...keysOf(to)]).forEach((k) => writeLS(k, keysOf(to).includes(k) ? (to.data[k] ?? null) : readLS(k)));
    S.active = to.id; save();
    if (to.opts.applyOnSwitch && (to.snap.win || to.snap.adv)) writeLS('twb-app-ask', to.id);
    if (!fromTray) writeLS('twb-app-open', 'profiles');
    location.reload();
  }

  /* ---------- avatar ---------- */
  const initials = (n) => (String(n || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2) || '?').toUpperCase();
  const themeVars = (p) => { const t = THEMES[(p.look || {}).theme] || THEMES.royal; return `--gold:${t.gold};--gold-hi:${t.goldHi};--gold-rgb:${rgb(t.gold)};--violet:${t.violet};--purple:${t.purple};--night:${t.night}`; };
  const avatar = (p, size, cls = '') => `<span class="pf-av ${cls}" style="--s:${size}px;${themeVars(p)}">${p.pic ? `<img src="${esc(p.pic)}" alt="">` : `<b>${esc(initials(p.name))}</b>`}</span>`;
  function pickPicture(p) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp,image/gif,image/bmp';
    inp.onchange = () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      if (f.size > 25 * 1024 * 1024) return msg('That picture is too big (max 25 MB)', true);
      const url = URL.createObjectURL(f), img = new Image();
      img.onload = () => {
        const N = 192, c = document.createElement('canvas'); c.width = c.height = N;
        const s = Math.min(img.width, img.height);       // centre square, cut to a circle by the ring
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, N, N);
        p.pic = c.toDataURL('image/jpeg', 0.88); URL.revokeObjectURL(url); save(); paint(); paintBar();
      };
      img.onerror = () => { URL.revokeObjectURL(url); msg('Could not read that picture', true); };
      img.src = url;
    };
    inp.click();
  }

  /* ---------- PC settings saved in a profile (Settings + Advanced chapters) ---------- */
  const SET_CATS = ['system', 'boot', 'display', 'sound', 'power', 'network', 'personal', 'apps', 'update', 'privacy'];
  const KEEP_KINDS = ['toggle', 'select', 'slider'];
  const hz = () => window.hawkzy || {};
  const errText = (e) => {
    const t = String((e && e.message) || e || '').replace(/^Error:\s*/, '');
    return /being rebuilt in Rust/i.test(t) ? 'this part of the book is still being moved to the new core. It will work in a coming version' : t;
  };
  async function readWin() {
    const a = hz().winset; if (!a) throw new Error('Works in the Windows app');
    const cats = {}; let n = 0, first = '';
    for (const cat of SET_CATS) {
      let r; try { r = await a.read(cat); } catch (e) { first = first || errText(e); continue; }
      if (!r || r.error) { first = first || (r && r.error) || ''; continue; }
      for (const s of r.sections || []) for (const row of s.rows || []) {
        if (!KEEP_KINDS.includes(row.k) || !row.id || row.disabled) continue;
        (cats[cat] = cats[cat] || {})[row.id] = row.value; n++;
      }
    }
    if (!n) throw new Error(first || 'No settings could be read');
    return { cats, n };
  }
  async function readAdv() {
    const a = hz().tweaks; if (!a) throw new Error('Works in the Windows app');
    const r = await a.state();
    if (!r || r.error || r.unsupported) throw new Error((r && r.error) || 'Not available');
    const st = {}; Object.entries(r.state || {}).forEach(([id, v]) => { if (v === 'on' || v === 'off') st[id] = v === 'on'; });
    return st;
  }
  async function saveSnap(kind) {
    const p = active(); busy = kind; paint();
    try {
      if (kind === 'win') { const w = await readWin(); p.snap.win = { at: Date.now(), cats: w.cats, n: w.n }; }
      else { const st = await readAdv(); p.snap.adv = { at: Date.now(), state: st, n: Object.keys(st).length }; }
      save(); msg(kind === 'win' ? `Saved ${p.snap.win.n} Windows settings in “${p.name}”` : `Saved ${p.snap.adv.n} Advanced tweaks in “${p.name}”`);
    } catch (e) { msg('Could not read them: ' + errText(e), true); }
    busy = ''; paint();
  }
  // what would change if the saved values were put back
  async function diff(kind) {
    const p = active();
    if (kind === 'win') {
      const now = (await readWin()).cats, out = [];
      Object.entries(p.snap.win.cats || {}).forEach(([cat, rows]) => Object.entries(rows).forEach(([id, v]) => {
        if (now[cat] && id in now[cat] && String(now[cat][id]) !== String(v)) out.push([cat, id, v]);
      }));
      return out;
    }
    const now = await readAdv(), ch = {};
    Object.entries(p.snap.adv.state || {}).forEach(([id, v]) => { if (id in now && now[id] !== v) ch[id] = v; });
    return ch;
  }
  let armed = null;          // { kind, changes } waiting for "click again"
  async function applySnap(kind) {
    if (busy) return;
    if (armed && armed.kind === kind) {
      const ch = armed.changes; armed = null; busy = kind; paint();
      let ok = 0, fail = 0;
      try {
        if (kind === 'win') {
          for (const [cat, id, v] of ch) { const r = await hz().winset.set(cat, id, v).catch((e) => ({ ok: false, msg: errText(e) })); r && r.ok ? ok++ : fail++; }
        } else {
          const r = await hz().tweaks.apply(ch);
          (r && r.results || []).forEach((x) => (x.ok ? ok++ : fail++));
        }
        msg(fail ? `${ok} changed, ${fail} could not be changed` : `${ok} changed — this PC now matches “${active().name}”`, !!fail);
      } catch (e) { msg('Could not apply: ' + errText(e), true); }
      busy = ''; return paint();
    }
    busy = kind; paint();
    try {
      const ch = await diff(kind);
      const n = Array.isArray(ch) ? ch.length : Object.keys(ch).length;
      if (!n) msg('Nothing to change — this PC already matches the profile');
      else { armed = { kind, changes: ch }; msg(`${n} ${kind === 'win' ? 'Windows settings' : 'tweaks'} would change. Press Apply again to change them.`); setTimeout(() => { if (armed && armed.kind === kind) { armed = null; paint(); } }, 8000); }
    } catch (e) { msg('Could not check: ' + errText(e), true); }
    busy = ''; paint();
  }

  /* ---------- the panel ---------- */
  let root = null, tab = 'look', note = { text: '', bad: false }, busy = '', app = null, delArm = '';
  function msg(text, bad) { note = { text, bad: !!bad }; const m = root && root.querySelector('.aps-msg'); if (m) { m.textContent = text; m.classList.toggle('bad', !!bad); } }

  function lookHtml(L) {
    return `
      <div class="aps-sec"><h4>Theme</h4>
        <div class="aps-themes">${Object.entries(THEMES).map(([k, t]) => `
          <button class="aps-theme ${L.theme === k ? 'on' : ''}" data-theme="${k}" title="${esc(t.note)}">
            <span class="aps-sw" style="background: radial-gradient(circle at 30% 25%, ${t.violet}, ${t.purple} 45%, ${t.black}); border-color:${t.gold}"><i style="background:${t.gold}"></i><i style="background:${t.accent}"></i></span>
            <b>${esc(t.name)}</b><small>${esc(t.note)}</small></button>`).join('')}</div></div>
      <div class="aps-sec"><h4>Light or dark</h4>
        <div class="aps-chips">${[['dark', '☾ Dark'], ['light', '☀ Light'], ['auto', '◐ Like Windows']].map(([k, n]) => `<button class="chip ${L.mode === k ? 'on' : ''}" data-mode="${k}">${n}</button>`).join('')}</div></div>
      <div class="aps-sec"><h4>Font</h4>
        <div class="aps-fonts">${Object.entries(FONTS).map(([k, f]) => `
          <button class="aps-font ${L.font === k ? 'on' : ''}" data-font="${k}" ${f.title ? `title="${esc(f.title)}"` : ''}><b style="font-family:${esc(f.serif)}">The Windows Book</b><span style="font-family:${esc(f.body)}">${esc(f.name)} · ${esc(f.note)}</span></button>`).join('')}</div></div>
      <div class="aps-sec aps-two">
        <div><h4>UI Scale</h4><div class="aps-vol"><input type="range" class="aps-sizer" min="10" max="200" step="5" value="${sizeOf(L.size)}" title="The whole book: pages, buttons and text. Ctrl + 0 puts it back to 100 %"><output>${sizeOf(L.size)} %</output><button class="chip aps-size100" ${sizeOf(L.size) === 100 ? 'disabled' : ''}>100 %</button></div></div>
        <div><h4>Text Scale</h4><div class="aps-vol"><input type="range" class="aps-texter" min="10" max="200" step="5" value="${sizeOf(L.text)}" title="Only the text, everything else stays the same size"><output>${sizeOf(L.text)} %</output><button class="chip aps-text100" ${sizeOf(L.text) === 100 ? 'disabled' : ''}>100 %</button></div></div>
      </div>
      <div class="aps-sec aps-two">
        <div><h4>Animations</h4><label class="tg-row aps-tg"><span>Page turns, glows and button effects</span>${sw('aps-motion', L.motion)}</label></div>
        <div></div>
      </div>
      <div class="aps-sec aps-two">
        <div><h4>Sounds</h4><label class="tg-row aps-tg"><span>Soft page and click sounds</span>${sw('aps-sound', L.sound !== false)}</label></div>
        <div><h4>Volume</h4><div class="aps-vol"><input type="range" class="aps-volr" min="0" max="100" step="5" value="${Math.round((L.vol ?? .5) * 100)}" ${L.sound === false ? 'disabled' : ''}><output>${Math.round((L.vol ?? .5) * 100)} %</output><button class="chip aps-test" ${L.sound === false ? 'disabled' : ''}>Test</button></div></div>
      </div>
      <div class="aps-sec aps-two">
        <div><h4>Notification sound</h4><label class="tg-row aps-tg"><span>A soft chime for new messages, patch notes and book updates</span>${sw('aps-nsound', L.nsound !== false)}</label></div>
        <div><h4>Volume</h4><div class="aps-vol"><input type="range" class="aps-nvolr" min="0" max="100" step="5" value="${Math.round((L.nvol ?? .6) * 100)}" ${L.nsound === false ? 'disabled' : ''}><output>${Math.round((L.nvol ?? .6) * 100)} %</output><button class="chip aps-ntest" ${L.nsound === false ? 'disabled' : ''}>Test</button></div></div>
      </div>
      <div class="aps-sec aps-two">
        <div><h4>Alarm sound</h4><label class="tg-row aps-tg"><span>Rings for reminders in your calendar (Major sales and events)</span>${sw('aps-asound', L.asound !== false)}</label>
          <select class="aps-akind" ${L.asound === false ? 'disabled' : ''}>${[['bells', 'Bells'], ['digital', 'Digital'], ['harp', 'Harp']].map(([k, n]) => `<option value="${k}" ${(L.akind || 'bells') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div><h4>Volume</h4><div class="aps-vol"><input type="range" class="aps-avolr" min="0" max="100" step="5" value="${Math.round((L.avol ?? .8) * 100)}" ${L.asound === false ? 'disabled' : ''}><output>${Math.round((L.avol ?? .8) * 100)} %</output><button class="chip aps-atest" ${L.asound === false ? 'disabled' : ''}>Test</button></div></div>
      </div>
      <p class="tool-note">The look belongs to the profile you are using, “${esc(active().name)}”.</p>`;
  }

  function startHtml() {
    const st = app || { keepInTray: true, startWithWindows: false, startHidden: true, canAutostart: false };
    return `
      <div class="aps-sec">
        <label class="tg-row"><span><b>Keep running in the background</b><small>Closing the book only hides it to the small icon by the clock, so game hours keep being counted. Right-click the icon → Quit to really close it. Turn off to close the book completely with ✕.</small></span>${sw('st-tray', st.keepInTray)}</label>
        <label class="tg-row"><span><b>Start with Windows</b><small>${st.canAutostart ? 'Opens the book when you sign in to Windows, so hours are counted from the start.' : 'Works in the installed app (from the Setup .exe).'}</small></span>${sw('st-auto', st.startWithWindows, !st.canAutostart)}</label>
        <label class="tg-row"><span><b>Windows notification for new versions</b><small>The book always tells you inside itself (About gets “New” and a small note pops up). Turn this on to also get a notification from Windows when the book is hidden.</small></span>${sw('st-updtoast', !!st.updateToast)}</label>
        <label class="tg-row"><span><b>Start quietly in the tray</b><small>When it starts with Windows, don't open the window, just the tray icon.</small></span>${sw('st-hidden', st.startHidden, !st.canAutostart || !st.startWithWindows || !st.keepInTray)}</label>
      </div>
      <p class="tool-note">The book looks for the game's own programs every 30 seconds; the exact start and end times come from Windows, so no minutes are lost. These switches are for the whole PC, not per profile.</p>`;
  }

  /* ---------- Backup: the whole book in one file (export / import) ---------- */
  let picked = null, bkBusy = false;
  const BK_SKIP = /^(__|twb-app-open$|twb-app-ask$)/;   // one-off notes and test helpers are not part of a backup
  function backupHtml() {
    const own = !!(hz().backup);
    const p = picked;
    return `
      <div class="aps-sec"><h4>Save a backup</h4>
        <p class="tool-note">One file with everything in the book: profiles and their look, games and hours played, the planner, notes,
          notifications, tools and page settings. Keep it somewhere safe (a USB stick or cloud folder), for example before you reinstall Windows.</p>
        <button class="gold-btn bk-export" ${!own || bkBusy ? 'disabled' : ''}>Export backup…</button></div>
      <div class="aps-sec"><h4>Restore from a backup</h4>
        <p class="tool-note">Puts the book back exactly as it was when the backup was made. Everything in the book now is replaced, then the book starts again.</p>
        ${p ? `<div class="bk-pick"><b>Backup from ${esc(new Date(p.created).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }))}</b>
            <small>Made with version ${esc(p.version)}${p.pc ? ' on ' + esc(p.pc) : ''} · ${p.files} files · ${p.keys} saved choices</small>
            <div class="bk-btns"><button class="gold-btn bk-restore" ${bkBusy ? 'disabled' : ''}>Restore and restart</button><button class="chip bk-cancel">Cancel</button></div></div>`
          : `<button class="chip bk-import" ${!own || bkBusy ? 'disabled' : ''}>Choose backup file…</button>`}
        <p class="tool-note">The backup also remembers how Windows was set up (Advanced tweaks, dark mode, taskbar, privacy, power, updates, security, Windows features). After a restore the book asks once if it should put all of that on this Windows for you.</p>
        ${hasSnap() ? '<button class="chip bk-winsnap">Put Windows settings from the backup on this PC…</button>' : ''}
        <p class="tool-note">Saved passwords and AI keys are locked to your Windows account, so after a new Windows you type them in once more.</p></div>
      ${own ? '' : '<p class="tool-note">Backups work in the Windows app.</p>'}`;
  }
  const hasSnap = () => { try { return !!JSON.parse(localStorage.getItem('twb-win-snap') || 'null'); } catch { return false; } };
  async function backupExport() {
    const b = hz().backup; if (!b || bkBusy) return;
    captureKeys(active()); save();
    bkBusy = true; paint(); msg('Reading how Windows is set up (Advanced tweaks and settings)…');
    try { const snap = window.TwbWinSnap && await window.TwbWinSnap.take(); if (snap) localStorage.setItem('twb-win-snap', JSON.stringify(snap)); } catch {}
    bkBusy = false;
    const storage = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && !BK_SKIP.test(k)) storage[k] = localStorage.getItem(k); }
    bkBusy = true; paint(); msg('Saving the backup…');
    try {
      const r = await b.export(storage);
      if (r && r.ok) msg(`Backup saved: ${r.path} (${(r.bytes / 1048576).toFixed(1)} MB)`);
      else msg('');
    } catch (e) { msg(errText(e), true); }
    bkBusy = false; paint();
  }
  async function backupPick() {
    const b = hz().backup; if (!b || bkBusy) return;
    try { const r = await b.pick(); if (r && !r.cancelled) { picked = r; msg('Check the date, then press Restore and restart'); } }
    catch (e) { picked = null; msg(errText(e), true); }
    paint();
  }
  async function backupRestore() {
    const b = hz().backup; if (!b || !picked || bkBusy) return;
    bkBusy = true; paint(); msg('Restoring…');
    try {
      const r = await b.restore();
      const keep = {};
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && BK_SKIP.test(k)) keep[k] = localStorage.getItem(k); }
      localStorage.clear();
      Object.entries(keep).forEach(([k, v]) => writeLS(k, v));
      Object.entries((r && r.storage) || {}).forEach(([k, v]) => { if (typeof v === 'string' && !BK_SKIP.test(k)) writeLS(k, v); });
      if ((r && r.storage || {})['twb-win-snap']) writeLS('twb-win-snap-ask', '1');   // asked once the book is back up
      window.__twbRestoring = true;   // nothing may save over the restored choices before the restart
      msg('Restored — starting the book again…');
      setTimeout(() => b.restart(), 400);
    } catch (e) { bkBusy = false; picked = null; msg(errText(e), true); paint(); }
  }

  const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  /* ---------- tray icon double-click: open a chosen page or tool ---------- */
  const TRAY_TOOLS = [['calc', 'Calculator'], ['units', 'Unit converter'], ['cur', 'Currency'], ['data', 'Data sizes'], ['dl', 'Download time'],
    ['ocr', 'OCR translator'], ['clk', 'Autoclicker']];
  const TRAY_SOFT = [['rec', 'Recorder'], ['cut', 'Video editing'], ['code', 'Coding'], ['photo', 'Photo edit'], ['snip', 'Screenshots'], ['pdf', 'PDF reader'], ['word', 'Word'], ['excel', 'Excel']];
  function trayOptions(sel) {
    const menus = window.HawkzyMenus || [];
    const o = (v, n) => `<option value="${v}" ${sel === v ? 'selected' : ''}>${esc(n)}</option>`;
    return o('', 'Just open the book (where I left it)')
      + `<optgroup label="Handy Tools">${TRAY_TOOLS.map(([k, n]) => o('tool:' + k, n)).join('')}</optgroup>`
      + `<optgroup label="Software">${TRAY_SOFT.map(([k, n]) => o('tool:' + k, n)).join('')}</optgroup>`
      + `<optgroup label="Chapters">${menus.map((m) => o('page:' + m.name, m.name)).join('')}</optgroup>`
      + '<optgroup label="The book’s own"><option value="app:profiles" ' + (sel === 'app:profiles' ? 'selected' : '') + '>Profiles</option></optgroup>';
  }
  // chapters were saved by number before 0.5.9 (when there were 12); now by name, so a new chapter moves nothing
  const OLD_ORDER = ['Main', 'Settings', 'PC Monitor', 'Handy Tools', 'Gaming Tools', 'Gaming', 'Software', 'Advanced', 'Remote', 'AI', 'Notifications', 'About'];
  const trayTarget = (t) => (/^page:\d+$/.test(t || '') ? 'page:' + (OLD_ORDER[+t.slice(5)] || '') : t || '');
  let trayTries = 0;
  function trayGo() { goTarget(trayTarget(active().opts.tray)); }
  /** open a place in the book: '' · page:<chapter name> · tool:<handy tool> · app:profiles (tray icon and keybinds) */
  function goTarget(t) {
    if (!t) return;
    const go = window.HawkzyGo, menus = window.HawkzyMenus || [];
    const page = (i) => {
      if (!go || i < 0 || i >= menus.length) return;
      if (root) close();
      go(i);
      // the book may still be turning a page: try again shortly until the page is there
      if (document.querySelector('.menu li.active') !== document.querySelectorAll('.menu li')[i] && trayTries++ < 12) setTimeout(() => page(i), 250);
      else trayTries = 0;
    };
    if (t.startsWith('tool:') && window.MenuSoftware && window.MenuSoftware.tabs.some((x) => x[0] === t.slice(5))) { window.MenuSoftware.pick(t.slice(5)); page(menus.findIndex((m) => m.name === 'Software')); }
    else if (t.startsWith('tool:')) { window.MenuFour && window.MenuFour.pick(t.slice(5)); page(menus.findIndex((m) => m.name === 'Handy Tools')); }
    else if (t.startsWith('page:')) page(menus.findIndex((m) => m.name === t.slice(5)));
    else if (t === 'app:profiles') open('profiles');
  }

  function profilesHtml() {
    const p = active();
    const row = (kind, title, what) => {
      const sn = p.snap[kind];
      return `<div class="pf-keep">
        <span><b>${title}</b><small>${sn ? `${sn.n} saved · ${when(sn.at)}` : what}</small></span>
        <span class="pf-btns"><button class="chip" data-snap="${kind}" ${busy ? 'disabled' : ''}>${busy === kind ? 'Reading…' : sn ? 'Save again' : 'Save from this PC'}</button>
        ${sn ? `<button class="chip ${armed && armed.kind === kind ? 'armed' : ''}" data-apply="${kind}" ${busy ? 'disabled' : ''}>${armed && armed.kind === kind ? 'Apply again to confirm' : 'Apply to this PC'}</button>` : ''}</span></div>`;
    };
    return `
      <div class="pf-list">${S.profiles.map((q) => `
        <div class="pf-card ${q.id === p.id ? 'on' : ''}" data-id="${q.id}" style="${themeVars(q)}">
          ${avatar(q, 58)}
          <div class="pf-name"><b>${esc(q.name)}</b><small>${q.id === p.id ? 'In use' : esc((THEMES[q.look.theme] || THEMES.royal).name) + ' · ' + (q.look.mode === 'light' ? 'Light' : q.look.mode === 'auto' ? 'Like Windows' : 'Dark')}</small></div>
          ${q.id === p.id ? '<span class="pf-use">✓</span>' : `<button class="chip pf-switch" data-switch="${q.id}">Use</button>`}
        </div>`).join('')}
        ${S.profiles.length < MAX_PROFILES ? `<button class="pf-card pf-add"><span class="pf-plus">+</span><div class="pf-name"><b>New profile</b><small>${S.profiles.length} of ${MAX_PROFILES}</small></div></button>` : ''}
      </div>
      <svg class="page-div"><use href="#divider"/></svg>
      <div class="pf-edit">
        <button class="pf-pic" title="Choose a picture">${avatar(p, 96, 'big')}<span>Change picture</span></button>
        <div class="pf-fields">
          <label class="aps-lab">Name<input class="pf-in" maxlength="24" value="${esc(p.name)}" spellcheck="false"></label>
          <div class="pf-actions">${p.pic ? '<button class="chip pf-nopic">Remove picture</button>' : ''}
            ${S.profiles.length > 1 ? `<button class="chip ${delArm === p.id ? 'armed' : ''} pf-del">${delArm === p.id ? 'Click again to delete' : 'Delete profile'}</button>` : ''}</div>
        </div>
      </div>
      <div class="aps-sec"><h4>What “${esc(p.name)}” keeps</h4>
        <div class="pf-keep"><span><b>Look</b><small>Theme, light/dark, font, size and animations</small></span><span class="pf-always">Always</span></div>
        <label class="pf-keep tg-row"><span><b>Notifications page</b><small>Which apps may show messages, highlight and mute words</small></span>${sw('pf-k-ntf', p.keep.ntf)}</label>
        <label class="pf-keep tg-row"><span><b>Settings & Advanced pages</b><small>What you last had open and selected there</small></span>${sw('pf-k-page', p.keep.set && p.keep.adv)}</label>
        ${row('win', 'Windows settings (Settings chapter)', 'Save the PC\'s switches, choices and sliders, and put them back later')}
        ${row('adv', 'Advanced tweaks (Advanced chapter)', 'Save which tweaks are on, and put them back later')}
        <label class="pf-keep tg-row"><span><b>Offer to apply them when I switch to this profile</b><small>Asks first, and only changes what is different</small></span>${sw('pf-o-apply', p.opts.applyOnSwitch)}</label>
      </div>
      <div class="aps-sec"><h4>Tray icon shortcut</h4>
        <div class="pf-keep"><span><b>Double-click the tray icon to open</b><small>A single click just shows the book. Each profile has its own.</small></span>
          <select class="pf-tray">${trayOptions(trayTarget(p.opts.tray))}</select></div>
        <div class="pf-keep"><span><b>Keyboard shortcuts</b><small>Your own keys for the book, and every key Windows and your apps use, are in the Keybinds chapter</small></span>
          <button class="chip pf-kb">Open Keybinds</button></div>
      </div>`;
  }

  function paint() {
    if (!root) return;
    const L = active().look;
    root.querySelectorAll('.aps-nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    root.querySelector('.aps-body').innerHTML = tab === 'look' ? lookHtml(L) : tab === 'start' ? startHtml() : tab === 'backup' ? backupHtml() : profilesHtml();
    root.querySelector('.aps-who').innerHTML = `${avatar(active(), 34)}<span>${esc(active().name)}</span><i class="aps-caret">▾</i>
      ${whoOpen ? `<div class="aps-whomenu" role="menu">${S.profiles.map((q) => `<button class="aps-whoi ${q.id === active().id ? 'on' : ''}" data-switch="${q.id}" role="menuitem">${avatar(q, 26)}<span>${esc(q.name)}</span>${q.id === active().id ? '<b>✓</b>' : ''}</button>`).join('')}
        <button class="aps-whoi aps-whoall">All profiles…</button></div>` : ''}`;
    msg(note.text, note.bad);
  }

  function setLook(k, v) { const p = active(); p.look[k] = v; save(); applyLook(p.look); paint(); }

  let whoOpen = false;
  function onClick(e) {
    const t = e.target;
    if (t.closest('.aps-close') || t === root) return close();
    // the profile at the top: a quick list to switch to another
    if (t.closest('.aps-whoall')) { whoOpen = false; tab = 'profiles'; return paint(); }
    if (t.closest('.aps-whoi.on')) { whoOpen = false; return paint(); }
    if (t.closest('.aps-who') && !t.closest('[data-switch]')) { whoOpen = !whoOpen; return paint(); }
    if (whoOpen && !t.closest('[data-switch]')) { whoOpen = false; paint(); }
    const nav = t.closest('.aps-nav button'); if (nav) { tab = nav.dataset.tab; note = { text: '', bad: false }; delArm = ''; armed = null; return paint(); }
    const th = t.closest('[data-theme]'); if (th) return setLook('theme', th.dataset.theme);
    const md = t.closest('[data-mode]'); if (md) return setLook('mode', md.dataset.mode);
    const fo = t.closest('[data-font]'); if (fo) return setLook('font', fo.dataset.font);
    if (t.closest('.aps-size100')) return setLook('size', 100);
    if (t.closest('.aps-text100')) return setLook('text', 100);
    if (t.closest('.aps-ntest')) return window.HawkzyFx && window.HawkzyFx.chime();
    if (t.closest('.aps-atest')) return window.HawkzyFx && window.HawkzyFx.alarm();
    if (t.closest('.bk-export')) return backupExport();
    if (t.closest('.bk-import')) return backupPick();
    if (t.closest('.bk-restore')) return backupRestore();
    if (t.closest('.bk-winsnap')) return window.TwbWinSnap && window.TwbWinSnap.show();
    if (t.closest('.bk-cancel')) { picked = null; return paint(); }
    const swb = t.closest('[data-switch]'); if (swb) return switchTo(swb.dataset.switch);
    if (t.closest('.pf-add')) {
      if (S.profiles.length >= MAX_PROFILES) return;
      captureKeys(active());
      const p = blankProfile(`Profile ${S.profiles.length + 1}`, active().look);
      S.profiles.push(p); save(); msg(`Made “${p.name}”. Press Use to switch to it.`); return paint();
    }
    if (t.closest('.aps-test')) return window.HawkzyFx && window.HawkzyFx.test();
    if (t.closest('.pf-pic')) return pickPicture(active());
    if (t.closest('.pf-nopic')) { active().pic = ''; save(); paintBar(); return paint(); }
    if (t.closest('.pf-kb')) { goTarget('page:Keybinds'); return; }
    if (t.closest('.pf-del')) {
      const p = active();
      if (delArm !== p.id) { delArm = p.id; paint(); setTimeout(() => { if (delArm === p.id) { delArm = ''; paint(); } }, 4000); return; }
      delArm = '';
      S.profiles = S.profiles.filter((q) => q.id !== p.id);
      const next = S.profiles[0];
      keysOf(next).forEach((k) => writeLS(k, next.data[k] ?? null));
      S.active = next.id; save(); writeLS('twb-app-open', 'profiles'); return location.reload();
    }
    const sn = t.closest('[data-snap]'); if (sn) return saveSnap(sn.dataset.snap);
    const ap = t.closest('[data-apply]'); if (ap) return applySnap(ap.dataset.apply);
    const ask = t.closest('[data-ask]');
    if (ask) {
      const kinds = ['win', 'adv'].filter((k) => active().snap[k]);
      root.querySelector('.pf-ask') && root.querySelector('.pf-ask').remove();
      if (ask.dataset.ask === 'yes') kinds.forEach((k) => applySnap(k));
    }
  }
  async function onChange(e) {
    const t = e.target, p = active();
    if (t.classList.contains('aps-motion')) return setLook('motion', t.checked);
    if (t.classList.contains('aps-sound')) return setLook('sound', t.checked);
    if (t.classList.contains('aps-sizer')) return setLook('size', sizeOf(t.value));
    if (t.classList.contains('aps-texter')) return setLook('text', sizeOf(t.value));
    if (t.classList.contains('aps-nsound')) return setLook('nsound', t.checked);
    if (t.classList.contains('aps-asound')) { if (!t.checked && window.HawkzyFx) window.HawkzyFx.stopAlarm(); return setLook('asound', t.checked); }
    if (t.classList.contains('aps-akind')) { setLook('akind', t.value); return window.HawkzyFx && window.HawkzyFx.alarm(); }
    if (t.classList.contains('aps-avolr')) { setLook('avol', +t.value / 100); return window.HawkzyFx && window.HawkzyFx.alarm(); }
    if (t.classList.contains('aps-nvolr')) { setLook('nvol', +t.value / 100); return window.HawkzyFx && window.HawkzyFx.chime(); }
    if (t.classList.contains('aps-volr')) { setLook('vol', +t.value / 100); return window.HawkzyFx && window.HawkzyFx.page(700); }
    if (t.classList.contains('pf-k-ntf')) { p.keep.ntf = t.checked; if (t.checked) captureKeys(p); save(); return paint(); }
    if (t.classList.contains('pf-k-page')) { p.keep.set = p.keep.adv = t.checked; if (t.checked) captureKeys(p); save(); return paint(); }
    if (t.classList.contains('pf-o-apply')) { p.opts.applyOnSwitch = t.checked; save(); return paint(); }
    if (t.classList.contains('pf-tray')) { p.opts.tray = t.value; save(); return msg(t.value ? `Double-clicking the tray icon now opens ${t.selectedOptions[0].textContent}` : 'Double-clicking the tray icon just opens the book'); }
    const map = { 'st-tray': 'keepInTray', 'st-auto': 'startWithWindows', 'st-hidden': 'startHidden', 'st-updtoast': 'updateToast' };
    const k = Object.keys(map).find((c) => t.classList.contains(c));
    if (k) {
      const a = hz().app;
      try { if (a) app = await a.setSettings({ [map[k]]: t.checked }); else msg('Works in the Windows app', true); } catch (e2) { msg(errText(e2), true); }
      paint();
    }
  }
  function onInput(e) {
    if (['aps-volr', 'aps-sizer', 'aps-texter', 'aps-nvolr', 'aps-avolr'].some((c) => e.target.classList.contains(c))) { e.target.nextElementSibling.textContent = e.target.value + ' %'; return; }
    if (!e.target.classList.contains('pf-in')) return;
    const p = active(); p.name = e.target.value.trim().slice(0, 24) || 'Profile'; save();
    const c = root.querySelector(`.pf-card[data-id="${p.id}"] .pf-name b`); if (c) c.textContent = p.name;
    root.querySelector('.aps-who span').textContent = p.name; paintBar();
  }
  function onKey(e) {
    if (!root) return;
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); if (whoOpen) { whoOpen = false; return paint(); } return close(); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation();   // the book must not turn pages behind the panel
  }

  async function open(which) {
    if (which) tab = which;
    if (!root) {
      root = document.createElement('div');
      root.className = 'aps-back';
      root.innerHTML = `
        <div class="aps" role="dialog" aria-label="The Windows Book settings">
          <div class="aps-head"><div><span class="chap-num">The Windows Book</span><h2 class="chap-title small">Settings</h2></div>
            <div class="aps-who"></div><button class="wc aps-close" title="Close (Esc)"><svg viewBox="0 0 12 12"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg></button></div>
          <div class="aps-main">
            <nav class="aps-nav"><button data-tab="look"><span>✦</span> Look</button><button data-tab="start"><span>⏻</span> Background & startup</button><button data-tab="profiles"><span>☺</span> Profiles</button><button data-tab="backup"><span>⇅</span> Backup</button></nav>
            <div class="aps-page"><div class="aps-body"></div><div class="aps-msg"></div></div>
          </div>
        </div>`;
      (document.querySelector('.app') || document.body).appendChild(root);
      movable(root.querySelector('.aps'));
      root.addEventListener('click', onClick);
      root.addEventListener('change', onChange);
      root.addEventListener('input', onInput);
      document.addEventListener('keydown', onKey, true);
      requestAnimationFrame(() => root && root.classList.add('show'));
    }
    note = { text: '', bad: false };
    paint();
    try { const a = hz().app; if (a) { app = await a.settings(); if (tab === 'start') paint(); } } catch {}
  }
  /* the panel can be dragged by its top bar and resized from its corner; it remembers where you left it */
  function movable(box) {
    const KEY = 'twb-aps-box';
    let st = {}; try { st = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
    const host = box.parentElement;
    const clamp = () => {
      // keep at least the top bar (and 120 px of the panel) on screen
      const W = host.clientWidth, H = host.clientHeight, w = box.offsetWidth, h = box.offsetHeight, l0 = (W - w) / 2, t0 = (H - h) / 2;
      st.x = Math.max(-(l0 + w - 120), Math.min(W - 120 - l0, st.x || 0)); st.y = Math.max(-t0, Math.min(H - 60 - t0, st.y || 0));
      box.style.translate = `${Math.round(st.x)}px ${Math.round(st.y)}px`;
    };
    if (st.w > 300 && st.h > 240) { box.style.width = Math.min(st.w, host.clientWidth - 8) + 'px'; box.style.height = Math.min(st.h, host.clientHeight - 8) + 'px'; }
    requestAnimationFrame(clamp);
    const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
    const head = box.querySelector('.aps-head');
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button, input, select, .aps-who')) return;
      e.preventDefault();
      const sx = e.clientX - (st.x || 0), sy = e.clientY - (st.y || 0);
      head.setPointerCapture(e.pointerId); head.classList.add('dragging');
      const mv = (ev) => { st.x = ev.clientX - sx; st.y = ev.clientY - sy; clamp(); };
      const up = () => { head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up); head.classList.remove('dragging'); keep(); };
      head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
    });
    head.addEventListener('dblclick', (e) => { if (e.target.closest('button, .aps-who')) return; st = {}; box.style.width = ''; box.style.height = ''; box.style.translate = ''; keep(); });
    // resizing: the corner grip
    const grip = document.createElement('div'); grip.className = 'aps-grip'; grip.title = 'Drag to resize'; box.appendChild(grip);
    grip.addEventListener('pointerdown', (e) => {
      e.preventDefault(); grip.setPointerCapture(e.pointerId);
      const r = box.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, ox = st.x || 0, oy = st.y || 0;
      const mv = (ev) => {
        const w = Math.max(560, Math.min(host.clientWidth - 8, r.width + ev.clientX - sx)), h = Math.max(380, Math.min(host.clientHeight - 8, r.height + ev.clientY - sy));
        // the panel is centred: move it by half the growth, so the top-left corner stays put
        st.x = ox + (w - r.width) / 2; st.y = oy + (h - r.height) / 2; st.w = w; st.h = h;
        box.style.width = w + 'px'; box.style.height = h + 'px'; box.style.translate = `${Math.round(st.x)}px ${Math.round(st.y)}px`;
      };
      const up = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); keep(); };
      grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    });
  }
  function close() {
    if (!root) return;
    whoOpen = false;
    document.removeEventListener('keydown', onKey, true);
    const r = root; root = null; armed = null; delArm = '';
    r.classList.remove('show'); setTimeout(() => r.remove(), 220);
    const b = document.getElementById('btnSettings'); if (b) b.classList.remove('on');
  }

  /* ---------- the round profile button in the title bar ---------- */
  function paintBar() {
    const b = document.getElementById('btnProfile'); if (!b) return;
    b.innerHTML = avatar(active(), 24);
    b.title = `Profile: ${active().name}`;
  }
  function init() {
    const gear = document.getElementById('btnSettings');
    if (gear) {
      gear.title = 'Settings for the book';
      const pb = document.createElement('button');
      pb.className = 'wc pf-bar'; pb.id = 'btnProfile';
      gear.parentNode.insertBefore(pb, gear);
      pb.addEventListener('click', () => open('profiles'));
      paintBar();
    }
    pushTray();
    const a = window.hawkzy && window.hawkzy.app;
    if (a && a.onTrayProfile) {
      a.onTrayProfile((id) => { if (typeof id === 'string') switchTo(id, true); });
      a.onTrayManage(() => open('profiles'));
      if (a.onTrayDouble) a.onTrayDouble(() => trayGo());
    }
    // a keybind of the user's that opens a chapter or tool (the app core already showed the book)
    if (window.hawkzy && window.hawkzy.keys) window.hawkzy.keys.onGo((t) => { if (typeof t === 'string') goTarget(t); });
    const go = readLS('twb-app-open'); writeLS('twb-app-open', null);
    const ask = readLS('twb-app-ask'); writeLS('twb-app-ask', null);
    if (go || ask) setTimeout(() => {
      open(go || 'profiles');
      if (ask && ask === active().id && root) {
        const box = document.createElement('div');
        box.className = 'pf-ask';
        box.innerHTML = `<span>Put back the Windows settings and tweaks saved in “${esc(active().name)}”?</span><button class="chip" data-ask="yes">Check what changes</button><button class="chip" data-ask="no">Not now</button>`;
        root.querySelector('.aps-page').prepend(box);
      }
    }, 600);
  }

  if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (active().look.mode === 'auto') applyLook(active().look); });
  applyLook(active().look);
  // Ctrl + 0 puts the Size back to 100 % from anywhere (handy if it was set too small to read); Ctrl + / − step it
  document.addEventListener('keydown', (e) => {
    if (!e.ctrlKey || e.altKey || e.shiftKey && e.key !== '+') return;
    const cur = sizeOf(active().look.size);
    const v = e.key === '0' ? 100 : (e.key === '+' || e.key === '=') ? cur + 10 : e.key === '-' ? cur - 10 : null;
    if (v == null) return;
    e.preventDefault(); setLook('size', sizeOf(v));
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  window.HawkzyApp = { open, close, look: () => ({ ...active().look }), active: () => ({ name: active().name, id: active().id }), applyLook, THEMES, FONTS, _palette: palette, trayGo, goTarget, trayOptions };
})();
