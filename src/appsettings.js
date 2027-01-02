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
  /* 0.7.11: what a profile keeps for itself. Each part is "Own" (the profile has its own) or "Shared"
     (it carries on with whatever is in use when you switch to it). keys: the page's saved choices; files: the app core's files */
  const KEEP_CATS = [
    { id: 'look', name: 'Look', what: 'Theme, light/dark, fonts, sizes, sounds and the picture behind the book', keys: /^twb-bgpic$/, files: [] },
    { id: 'games', name: 'Games & hours', what: 'Your games, hours played, game stats, covers, free games, sales and Suggested games', keys: /^(hawkzy-gm-|twb-free-|twb-sales?-|twb-sug$|twb-gn-|twb-gu-|twb-rm-)/, files: ['games.json', 'game-stats.json', 'game-folders.json', 'gamekeys.json', 'cover-misses.json'] },
    { id: 'gtools', name: 'Gaming tools', what: 'Profit splits, armoury, dice, maps, wikis and Star Citizen stats', keys: /^(hawkzy-pf|hawkzy-armoury|hawkzy-dice|hawkzy-dps|hawkzy-gt-|hawkzy-names|hawkzy-maps|hawkzy-wikis)/, files: ['sc-stats.json', 'sc-keys-cache.json'] },
    { id: 'planner', name: 'Calendar & to-do', what: 'Events, reminders, the to-do list, clocks and the weather place', keys: /^(hawkzy-events|hawkzy-todos|twb-ev-fired|hawkzy-tm-zones|hawkzy-tm-until)/, files: ['weather.json'] },
    { id: 'ntf', name: 'Notifications', what: 'Patch notes, updates and messages — what is read, starred and cleared', keys: /^hawkzy-ntf/, files: ['notify.json'] },
    { id: 'links', name: 'Handy Links', what: 'Your links, sections, favourites and ratings', keys: /^(hawkzy-lib|twb-hl-)/, files: [] },
    { id: 'tools', name: 'Handy tools & software', what: 'Calculators, converters, timers, the autoclicker, recorder, video cuts, Writy, Mathy and code', keys: /^(hawkzy-cd|hawkzy-conv|hawkzy-cur|twb-calc|twb-data$|twb-dl$|twb-clk|twb-vcut|twb-vedit|twb-word-|twb-excel-|twb-code-|twb-soft-)/, files: ['tools.json', 'clk-total.json', 'recorder.json', 'video-cuts.json', 'video-cut-prefs.json', 'rates.json', 'soft-recent.json', 'torrents.json', 'rainmeter.json', 'snip.json'] },
    { id: 'media', name: 'Media & SoMe', what: 'Playlists, your film library and what you have seen, and the choices for the sites. Their sign-ins are the same for every profile', keys: /^(twb-mu|twb-vd$|twb-media$|twb-st-(some|watch)$)/, files: ['music.json', 'video.json', 'spotify.json'] },
    { id: 'hw', name: 'Hardware & keybinds', what: 'Dream builds, budgets, parts you picked, drivers and your keyboard', keys: /^(twb-hw-|twb-kb-|twb-drv)/, files: ['keybinds.json', 'macros.json'] },
    { id: 'pages', name: 'Pages & layout', what: 'Everything else: which tab each page shows, sort orders, column widths, the menu width and background work', keys: null, files: [] }
  ];
  const catOf = (k) => (KEEP_CATS.find((c) => c.keys && c.keys.test(k)) || KEEP_CATS[KEEP_CATS.length - 1]).id;
  const ownsAll = () => Object.fromEntries(KEEP_CATS.map((c) => [c.id, true]));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const WEAR = [['colors', 'Colours and Start', 'The Start menu with its frame, title bars, Windows’ panels and accent colour, and light or dark programs to match'], ['icons', 'Icons', 'This PC, Recycle Bin, Network, your drives, and Downloads, Documents, Pictures and the others'],
    ['cursors', 'Mouse pointers', 'Eleven pointers in your theme’s colours'], ['sounds', 'Sounds', 'A page that turns and a small bell, for messages, warnings and devices'], ['frame', 'A frame around the window you use', 'Golden, on every program except full screen ones. Clicks go through it'], ['wallpaper', 'Your other screens', 'The wallpaper there gets your theme’s sky, border and logo']];
  const sw = (cls, on, dis) => `<label class="sw ${on ? 'on' : ''}"><input type="checkbox" class="${cls}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}><i></i></label>`;

  /* ---------- themes: dark colours; light mode is worked out from them ---------- */
  const GOLD = { gold: '#d4a640', goldHi: '#f5dc85', goldLo: '#8a6420', orn: ['#f7e08a', '#d4a640', '#9c7322', '#f0cf6e'] };
  const SILVER = { gold: '#c9d1dc', goldHi: '#f3f6fa', goldLo: '#7b8698', orn: ['#f4f7fb', '#c9d1dc', '#808ca0', '#e2e8f0'] };
  const THEMES = {
    royal:    { name: 'Royal',    note: 'Purple & gold', ...GOLD, black: '#07040b', night: '#100818', plum: '#1d0f2c', purple: '#3b1a5c', violet: '#6b34a3', purpleHi: '#4a2172', glow1: '#2a1342', glow2: '#1a0b28', text: '#eadfc8', muted: '#a593b8', accent: '#b77be8' },
    emerald:  { name: 'Emerald',  note: 'Forest green & gold', ...GOLD, black: '#030806', night: '#08140f', plum: '#0e2219', purple: '#16422e', violet: '#227a54', purpleHi: '#1c5a3f', glow1: '#0f3324', glow2: '#0a2118', text: '#e6e2cc', muted: '#9cb8a8', accent: '#6fd6a2' },
    cyberpunk: { name: 'Cyberpunk', note: 'Black, neon yellow & cyan', gold: '#f3e600', goldHi: '#fff78a', goldLo: '#8f8700', orn: ['#fff78a', '#f3e600', '#00e5ff', '#fcee4a'], black: '#040405', night: '#0a0b0e', plum: '#121419', purple: '#1d2129', violet: '#00a6bd', purpleHi: '#16323a', glow1: '#0d2a30', glow2: '#0b1216', text: '#e9f3f5', muted: '#8fa6ab', accent: '#00e5ff' },
    terminal: { name: 'Terminal', note: 'A black screen & phosphor green', gold: '#46ff86', goldHi: '#c2ffd6', goldLo: '#178a43', orn: ['#d6ffe3', '#46ff86', '#1a9c4c', '#9dffbf'], black: '#020403', night: '#050a07', plum: '#08120c', purple: '#0e2216', violet: '#1d6b3c', purpleHi: '#123020', glow1: '#0a1f12', glow2: '#06140b', text: '#c8f5d6', muted: '#6fae86', accent: '#38e0ff' },
    rose:     { name: 'Rose',     note: 'Plum & rose gold', gold: '#e0a88c', goldHi: '#f8dccb', goldLo: '#9a6450', orn: ['#f8dccb', '#e0a88c', '#a86a55', '#f0c2ac'], black: '#0a0507', night: '#170a10', plum: '#2a1220', purple: '#522540', violet: '#8e406b', purpleHi: '#6a2f52', glow1: '#3a1830', glow2: '#241020', text: '#f0e2dc', muted: '#c0a0b2', accent: '#f09cc4' },
    gunmetal: { name: 'Gunmetal', note: 'Steel grey & copper', gold: '#c98a52', goldHi: '#f0c8a0', goldLo: '#7d4c26', orn: ['#f0c8a0', '#c98a52', '#85532c', '#e2ac7c'], black: '#050607', night: '#0b0e11', plum: '#151a1f', purple: '#262e37', violet: '#4a5a6b', purpleHi: '#323d49', glow1: '#1a2129', glow2: '#11161b', text: '#e3e6e9', muted: '#9ba5af', accent: '#e8955a' },
    tactical: { name: 'Tactical', note: 'Olive drab, khaki & blaze orange', gold: '#c9b57e', goldHi: '#eee2b6', goldLo: '#77683c', orn: ['#efe4bd', '#c9b57e', '#7d6d40', '#ddcb95'], black: '#060704', night: '#0e110b', plum: '#181d13', purple: '#29321f', violet: '#56683b', purpleHi: '#36422a', glow1: '#222b19', glow2: '#151a10', text: '#e7e3cf', muted: '#a3a78a', accent: '#ff7a2f' },
    blossom:  { name: 'Blossom',  note: 'Lilac & pearl pink', gold: '#f0b4cf', goldHi: '#fde3ef', goldLo: '#a86f8a', orn: ['#fde3ef', '#f0b4cf', '#b07890', '#f7cde0'], black: '#0b060b', night: '#170c18', plum: '#271529', purple: '#4a2a52', violet: '#9560a6', purpleHi: '#683d75', glow1: '#381d40', glow2: '#231226', text: '#f5e8f1', muted: '#c9a9c6', accent: '#ff9fd0' },
    sakura:   { name: 'Sakura',   note: 'Cherry blossom, blush pink & moonlight', gold: '#f4b6c8', goldHi: '#ffe4ec', goldLo: '#a8687c', orn: ['#fff0f4', '#f7bccd', '#d98aa2', '#ffd6e2'], black: '#0b0609', night: '#170c12', plum: '#25131d', purple: '#45223a', violet: '#9c4f78', purpleHi: '#5a2c4a', glow1: '#3a1a2e', glow2: '#200f1a', text: '#f6e6ec', muted: '#bf9aab', accent: '#ff8db4' },
    mermaid:  { name: 'Mermaid',  note: 'Lagoon teal, pearl & coral', gold: '#9fe8dc', goldHi: '#e6fffa', goldLo: '#4f8f88', orn: ['#f2fffd', '#a6eee2', '#f7b6c9', '#c9f4ff'], black: '#03080b', night: '#071318', plum: '#0c2028', purple: '#123845', violet: '#1f7a86', purpleHi: '#16505c', glow1: '#0f3340', glow2: '#0a222b', text: '#e4f6f4', muted: '#8fb8b9', accent: '#ff9eb8' },
    synthwave: { name: 'Synthwave ’84', note: 'Deep purple, hot pink & cyan', gold: '#ff7edb', goldHi: '#ffd1f3', goldLo: '#a0407f', orn: ['#ffd1f3', '#ff7edb', '#36f9f6', '#fede5d'], black: '#0d0618', night: '#170d29', plum: '#241b2f', purple: '#34294f', violet: '#7a3fd0', purpleHi: '#4a2f78', glow1: '#3a1c5c', glow2: '#1f1233', text: '#f5ecff', muted: '#b6a2d6', accent: '#36f9f6' },
    dracula:  { name: 'Dracula',  note: 'Black velvet, fresh blood & a blood moon', gold: '#e0243c', goldHi: '#ff6b7a', goldLo: '#6e0814', orn: ['#ff8a96', '#d01830', '#5a0610', '#f0364c'], black: '#040001', night: '#0c0103', plum: '#1a0206', purple: '#36040c', violet: '#8c0718', purpleHi: '#4a0610', glow1: '#280309', glow2: '#140104', text: '#f3e6e6', muted: '#b38f93', accent: '#ff2440' },
    scifi:    { name: 'Sci-fi',   note: 'Holographic chrome & pearl', gold: '#bfeef0', goldHi: '#f4ffff', goldLo: '#5a8a96', orn: ['#f6ffff', '#a2f2e2', '#b4bfff', '#f0c8ff'], black: '#03070a', night: '#071117', plum: '#0d1b23', purple: '#152c38', violet: '#2c8a96', purpleHi: '#1a3a48', glow1: '#0e2a34', glow2: '#091820', text: '#e8f8fa', muted: '#93b2ba', accent: '#7af7dc' },
    space:    { name: 'Space',    note: 'Deep space in pearl & opal', gold: '#dccdff', goldHi: '#fdf8ff', goldLo: '#7f72b4', orn: ['#fff4fb', '#c9b6ff', '#9fd6ff', '#ffc6e6'], black: '#03020c', night: '#08071c', plum: '#110f30', purple: '#211c58', violet: '#5a4ac2', purpleHi: '#2c2672', glow1: '#1a1650', glow2: '#0d0b2a', text: '#f1eeff', muted: '#aba6d4', accent: '#ff9fd6' },
    western:  { name: 'Western',  note: 'Saddle leather, brass & dust', gold: '#d9a55a', goldHi: '#f6dcaa', goldLo: '#8a5e28', orn: ['#f6dcaa', '#d9a55a', '#8a5e28', '#ecc283'], black: '#0b0704', night: '#170f08', plum: '#26180c', purple: '#4a2e16', violet: '#8a5a2b', purpleHi: '#5e3b1c', glow1: '#33200f', glow2: '#1e1309', text: '#f1e4cc', muted: '#bca383', accent: '#e2703a' },
    pirate:   { name: 'Pirate',   note: 'Night sea, doubloons & a black flag', gold: '#e3b65a', goldHi: '#fbe2a0', goldLo: '#8f6624', orn: ['#fde7a8', '#e3b65a', '#9a6b26', '#f2cd7c'], black: '#05070a', night: '#0b1117', plum: '#121d27', purple: '#1d3142', violet: '#36607e', purpleHi: '#244056', glow1: '#162a3a', glow2: '#0f1d29', text: '#efe4cc', muted: '#a3a99f', accent: '#d9483b' },
    fantasy:  { name: 'Fantasy',  note: 'Moonstone, opal & elven light', gold: '#f0dcc8', goldHi: '#fffaf2', goldLo: '#9a8272', orn: ['#fffaf0', '#f6d0e4', '#c4f0e0', '#dcd0ff'], black: '#05050e', night: '#0c0d22', plum: '#15173a', purple: '#252a5e', violet: '#6a5cc0', purpleHi: '#30357a', glow1: '#1c1f52', glow2: '#10122e', text: '#f3f0fa', muted: '#b1abcc', accent: '#a6f2dc' },
    modern:   { name: 'Modern',   note: 'Graphite, white & a clear blue', gold: '#e9ebef', goldHi: '#ffffff', goldLo: '#7c8290', orn: ['#ffffff', '#e9ebef', '#9aa1ae', '#f4f5f7'], black: '#09090b', night: '#111214', plum: '#18191c', purple: '#24262b', violet: '#3d7bfd', purpleHi: '#2a2d34', glow1: '#1a1c22', glow2: '#131417', text: '#eceef2', muted: '#9a9fab', accent: '#3d7bfd' },
    nordic:   { name: 'Nordic',   note: 'Oat, birch, sage & soft charcoal', gold: '#dacdb2', goldHi: '#f7f1e4', goldLo: '#8d8268', orn: ['#faf6ec', '#dacdb2', '#9fbca3', '#ebe2cf'], black: '#0a0b0b', night: '#131515', plum: '#1c201f', purple: '#2c3331', violet: '#5f7468', purpleHi: '#38423f', glow1: '#252b29', glow2: '#181c1b', text: '#ece8de', muted: '#a8aaa2', accent: '#9fc2a6' },
    medieval: { name: 'Medieval', note: 'Castle stone, iron & a wax seal', gold: '#cfae6a', goldHi: '#f0dcae', goldLo: '#7d6233', orn: ['#f0dcae', '#cfae6a', '#7d6233', '#e2c68a'], black: '#0a0806', night: '#15110c', plum: '#221b13', purple: '#3a2e20', violet: '#6e5638', purpleHi: '#4a3b28', glow1: '#2b2216', glow2: '#1a140d', text: '#efe4cf', muted: '#b6a487', accent: '#b8392c' },
    devil:    { name: 'Devil', note: 'Hellfire, lava & brimstone', gold: '#ff9426', goldHi: '#ffe48a', goldLo: '#9c3606', orn: ['#fff3b0', '#ffab2e', '#e8460c', '#ffd35a'], black: '#0b0502', night: '#170a04', plum: '#271108', purple: '#4a1d0a', violet: '#c4430c', purpleHi: '#62260e', glow1: '#3f1808', glow2: '#210c04', text: '#fdebd6', muted: '#d2a384', accent: '#ff6a12' }
  };
  const FONTS = {
    theme: { name: 'Theme’s own', note: 'Changes with the theme', serif: 'var(--theme-serif)', body: 'var(--theme-body)' },
    classic: { name: 'Classic', note: 'Engraved titles, book text', serif: '"TWB Cinzel", "Cinzel", "Trajan Pro", "Palatino Linotype", "Book Antiqua", Georgia, serif', body: '"TWB Cormorant", "Cormorant Garamond", "Palatino Linotype", "Book Antiqua", Georgia, serif' },
    synthwave: { name: 'Synthwave ’84', note: 'Audiowide titles, Saira text', serif: '"TWB Audiowide", "Segoe UI", sans-serif', body: '"TWB Saira", "Segoe UI", sans-serif' },
    scifi: { name: 'Sci-fi', note: 'Oxanium Bold titles, Jura text', serif: '"TWB Oxanium Bold", "Segoe UI Semibold", sans-serif', body: '"TWB Jura", "TWB Exo 2", "Segoe UI", sans-serif' },
    modern: { name: 'Modern', note: 'Segoe UI, like Windows', serif: '"Segoe UI Semibold", "Segoe UI", system-ui, sans-serif', body: '"Segoe UI", system-ui, sans-serif' },
    cyberpunk: { name: 'Cyberpunk', note: 'Orbitron titles, Rajdhani text', serif: '"TWB Orbitron", "Segoe UI Semibold", sans-serif', body: '"TWB Rajdhani", "Segoe UI", sans-serif' },
    // Samsung's Choco Cooky when it is installed on this PC (it can't be shipped with the book); otherwise Windows' own handwritten Segoe Print
    choco: { name: 'Choco Cooky', note: 'Rounded & Playful', serif: '"Choco cooky", "ChocoCooky", "Segoe Print", "Comic Sans MS", cursive', body: '"Choco cooky", "ChocoCooky", "Segoe Print", "Comic Sans MS", cursive' }
  };
  // every theme's fonts can also be picked on their own, with any theme (labels, text and big titles)
  if (window.TwbThemes) [['royal', 'Royal', 'Cinzel titles, Cormorant text'], ['emerald', 'Emerald', 'Marcellus, Cormorant text'], ['rose', 'Rose', 'Great Vibes titles, Playfair'],
    ['gunmetal', 'Gunmetal', 'Black Ops One titles, Teko'], ['blossom', 'Blossom', 'Pacifico titles, Comfortaa'], ['dracula', 'Dracula', 'Dripping Nosifer titles, IM Fell'],
    ['space', 'Space', 'Syncopate titles, Space Grotesk'], ['western', 'Western', 'Rye titles, Special Elite'], ['fantasy', 'Fantasy', 'Cormorant Unicase, Cormorant text'],
    ['medieval', 'Medieval', 'MedievalSharp titles, IM Fell'], ['devil', 'Devil', 'Burning Eater titles, Grenze text'],
    ['sakura', 'Sakura', 'Dancing Script titles, Italiana'], ['mermaid', 'Mermaid', 'Sacramento titles, Josefin Sans'], ['tactical', 'Tactical', 'Stencil titles, Barlow'],
    ['nordic', 'Nordic', 'DM Serif titles, Work Sans'], ['pirate', 'Pirate', 'Pirata One titles, Almendra'], ['terminal', 'Terminal', 'VT323 titles, Share Tech Mono']].forEach(([k, name, note]) => {
    const f = window.TwbThemes.font(k); if (f && !FONTS['t-' + k]) FONTS['t-' + k] = { name, note, serif: f[0], body: f[1], display: f[2] || f[0] };
  });
  FONTS.synthwave.display = '"TWB Audiowide", sans-serif'; FONTS.modern.display = '"TWB Montserrat", "Segoe UI Semibold", sans-serif';
  FONTS.modern.serif = '"TWB Montserrat", "Segoe UI Semibold", sans-serif'; FONTS.modern.body = '"TWB Inter", "Segoe UI", sans-serif'; FONTS.modern.note = 'Montserrat titles, Inter text';
  // is a font really on this PC? (measure it against a fallback)
  const hasFont = (fam) => {
    try {
      const c = document.createElement('canvas').getContext('2d'), t = 'mmmmmmmmmlli The Windows Book';
      return ['monospace', 'serif'].some((b) => { c.font = `40px ${b}`; const w0 = c.measureText(t).width; c.font = `40px "${fam}", ${b}`; return c.measureText(t).width !== w0; });
    } catch { return false; }
  };
  if (!hasFont('Choco cooky') && !hasFont('ChocoCooky')) FONTS.choco.title = 'Choco Cooky isn’t installed on this PC, so this uses Segoe Print';
  const sizeOf = (v) => Math.min(200, Math.max(10, Math.round(+v / 5) * 5 || 100));   // Size: 10–200 %
  const STARTS = [['left', 'On the left', '<circle cx="7" cy="7" r="2.200"/><path class="dim" d="M13 5.500h3v3h-3zM17.500 5.500h3v3h-3z"/>'], ['mid', 'In the middle', '<circle cx="11.500" cy="7" r="2.200"/><path class="dim" d="M15 5.500h3v3h-3zM19.500 5.500h3v3h-3z"/>']];
  const DEF_LOOK = { theme: 'royal', mode: 'dark', font: 'theme', size: 100, text: 100, motion: true, frames: true, icols: true, sound: true, vol: 0.5, nsound: true, nvol: 0.6, asound: true, avol: 0.8, akind: 'bells', bar: 'top', startAt: 'left', bars: 'all', barsAt: 'same' };
  const OTHERS = [['all', 'The same', 'Every open program and your pinned ones, as on the book’s own'], ['own', 'Its own programs', 'Your pinned programs and only what is open on that display'], ['split', 'Each its own', 'Also the book’s own taskbar shows only what is open on its display'],
    ['slim', 'No programs', 'Only the Windows button, the book’s name, search, sound and the clock'], ['none', 'No taskbar', 'Those displays are left free']];
  const BARS = [['top', 'Top', '<path d="M4 5h24v4H4z"/>'], ['left', 'Left', '<path d="M4 5h4v18H4z"/>'], ['right', 'Right', '<path d="M24 5h4v18h-4z"/>'], ['bottom', 'Bottom', '<path d="M4 19h24v4H4z"/>']];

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

  // how strong the theme's frames show, 0–100 (older books had only on/off)
  const frameOp = (L) => { const v = L && L.frameOp; return v == null || isNaN(+v) ? (L && L.frames === false ? 0 : 100) : Math.max(0, Math.min(100, Math.round(+v))); };
  // where the fancy frames show, apart for the book as an app and as the desktop (there the edge of the screen has none unless you want it)
  const FR_AT = [['win', 'Edge of the window or screen'], ['menu', 'Side menu'], ['page', 'Pages of the book'], ['box', 'Boxes on the pages'], ['pop', 'Settings, messages and menus']];
  const frHide = (L, m) => (L && L.frHide && Array.isArray(L.frHide[m]) ? L.frHide[m] : m === 'desk' ? ['win'] : []);
  let frLook = null;
  const framesAt = () => { const r = document.documentElement, off = frHide(frLook, r.classList.contains('desk') ? 'desk' : 'app'); FR_AT.forEach(([k]) => r.classList.toggle('frx-' + k, off.includes(k))); };
  document.addEventListener('twb-desk', framesAt);
  // the letter height a title typeface is asked for (font-size-adjust): .7, but Nosifer's and Rye's files state far too low letters, and Syncopate is very wide
  const DISP_ADJ = { Nosifer: .285, Rye: .153, Syncopate: .535, Sacramento: 1.1, 'Great Vibes': 1.01, 'Dancing Script': .9, Pacifico: .92, 'Pirata One': .95 };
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
    // fonts: the theme's own pair, or the one picked in Look
    const tf = window.TwbThemes ? window.TwbThemes.font(look.theme) : [FONTS.classic.serif, FONTS.classic.body];
    set('--theme-serif', tf[0]); set('--theme-body', tf[1]);
    set('--display', look.font === 'theme' || !FONTS[look.font] ? (tf[2] || tf[0]) : (f.display || f.serif));   // the big titles
    // titles and menu keep one height whatever the typeface; the menu also makes up for handwriting, whose small letters are tiny
    const face = (/^"TWB ([^"]+)"/.exec(r.style.getPropertyValue('--display')) || [])[1], adj = DISP_ADJ[face] || .7;
    set('--disp-adj', 'cap-height ' + Math.min(adj, .7)); set('--menu-adj', 'cap-height ' + adj);
    set('--serif', look.font === 'theme' || !FONTS[look.font] ? tf[0] : f.serif); set('--body', look.font === 'theme' || !FONTS[look.font] ? tf[1] : f.body);
    r.dataset.twbMode = resolvedMode(look);
    r.dataset.twbTheme = look.theme;
    r.dataset.twbBar = BARS.some((b) => b[0] === look.bar) ? look.bar : 'top';     // the taskbar's side in desktop mode
    r.dataset.twbBars = OTHERS.some((b) => b[0] === look.bars) ? look.bars : 'all'; r.dataset.twbBarsAt = BARS.some((b) => b[0] === look.barsAt) ? look.barsAt : 'same';      // the taskbars on the other displays (desk.js, bars.rs)
    r.dataset.twbStart = look.startAt === 'mid' ? 'mid' : 'left';                  // the Windows button there: at the book's name, or first in the middle (desk.js)
    r.classList.toggle('calm', !look.motion);
    r.classList.toggle('twb-noframes', !frameOp(look));          // the theme's fancy frames, or the plain thin outlines
    frLook = look; framesAt();
    r.style.setProperty('--fr-op', String(frameOp(look) / 100));    // ⚙ Look › Fancy frames: how strong they show
    r.classList.toggle('twb-plainicons', look.icols === false);  // each chapter icon in its own soft colour, or all in the theme's
    r.classList.toggle('twb-noscene', look.scene === false);     // the theme's picture behind the book, or only its colours
    applyBg(look);
    if (window.__twbSbFit) window.__twbSbFit();                       // the menu's narrowest width follows the text size and font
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
  const blankProfile = (name, look) => ({ id: newId(), name, pic: '', look: { ...DEF_LOOK, ...(look || {}) }, keep: { ntf: true, set: true, adv: true, ...ownsAll() }, opts: { applyOnSwitch: false, tray: '', open: 'last', startSound: false }, data: {}, snap: {} });
  let S = (() => {
    let s = null; try { s = JSON.parse(readLS(KEY)); } catch {}
    if (!s || !Array.isArray(s.profiles) || !s.profiles.length) {
      s = { profiles: [blankProfile('Profile 1')], active: '' };
      s.active = s.profiles[0].id;
    }
    // 0.6.2: Obsidian became Cyberpunk, Walnut became Synthwave ’84; Storybook, Clean and Palatino became Sci-fi, Cyberpunk and Synthwave ’84
    const OLD_THEME = { obsidian: 'cyberpunk', walnut: 'synthwave', sapphire: 'fantasy', crimson: 'medieval', ocean: 'modern' }, /* 0.7.0: three themes were replaced */ OLD_FONT = { georgia: 'scifi', clean: 'cyberpunk', palatino: 'synthwave' };
    s.profiles.forEach((p) => { if (p.look) { p.look.theme = OLD_THEME[p.look.theme] || p.look.theme; p.look.font = OLD_FONT[p.look.font] || p.look.font; } });
    // 0.7.0: every theme brings its own fonts — profiles start on the theme's own (another font can still be picked)
    if (!s.v070) { s.profiles.forEach((p) => { if (p.look) p.look.font = 'theme'; }); s.v070 = true; }
    // 0.7.15: the book opens where you left off (the closed cover can still be picked)
    if (!s.v0715) { s.profiles.forEach((p) => { if (p.opts && !p.opts.open) p.opts.open = 'last'; }); s.v0715 = true; }
    s.profiles = s.profiles.slice(0, MAX_PROFILES).map((p) => ({ ...blankProfile(p.name || 'Profile'), ...p, look: { ...DEF_LOOK, ...(p.look || {}) }, keep: { ntf: true, set: true, adv: true, ...ownsAll(), ...(p.keep || {}) }, opts: { applyOnSwitch: false, tray: '', ...(p.opts || {}) }, data: p.data || {}, snap: p.snap || {} }));
    if (!s.profiles.some((p) => p.id === s.active)) s.active = s.profiles[0].id;
    return s;
  })();
  const save = () => { if (window.__twbRestoring) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { msg('Could not save — the picture may be too big', true); } pushTray(); };
  // the tray icon lists the profiles too (right-click → Profiles ▸)
  let traySent = '';
  function pushTray() {
    const a = window.hawkzy && !window.hawkzy.second && window.hawkzy.app; if (!a || !a.trayProfiles) return;
    const list = S.profiles.map((p) => ({ id: p.id, name: p.name }));
    const sig = JSON.stringify([list, S.active]); if (sig === traySent) return;
    traySent = sig; a.trayProfiles(list, S.active);
  }
  const active = () => S.profiles.find((p) => p.id === S.active) || S.profiles[0];
  const keysOf = (p) => Object.entries(PAGE_KEYS).filter(([k]) => p.keep[k] !== false).flatMap(([, ks]) => ks);
  function captureKeys(p) { keysOf(p).forEach((k) => { p.data[k] = readLS(k); }); }

  // keys that belong to the app, not to one profile's book
  const GLOBAL = /^(twb-app|twb-book|twb-keep-seq|twb-win-snap(-ask|-run)?|twb-app-open|twb-app-ask|__.*)$/;
  const bookStorage = () => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && !GLOBAL.test(k)) o[k] = localStorage.getItem(k); } return o; };
  let switching = false;
  async function switchTo(id, fromTray) {
    const from = active(), to = S.profiles.find((p) => p.id === id);
    if (!to || to.id === from.id || switching) return;
    const pf = hz().profiles;
    if (pf) {
      // the whole book follows the profile: games, hours, planner, notes, tools, every page — and how Windows was set up
      switching = true;
      try {
        msg(`Saving “${from.name}” — the book and how Windows is set up…`); paint();
        try { const snap = window.TwbWinSnap && await Promise.race([window.TwbWinSnap.take(), new Promise((r) => setTimeout(() => r(null), 45000))]); if (snap) from.snap.full = snap; } catch {}
        captureKeys(from);
        // what the new profile shares (does not keep for itself) carries on as it is now
        const shared = KEEP_CATS.filter((c) => to.keep[c.id] === false).map((c) => c.id);
        if (shared.includes('look')) to.look = { ...from.look };
        const now = bookStorage(), carry = Object.fromEntries(Object.entries(now).filter(([k]) => shared.includes(catOf(k))));
        S.active = to.id; save();
        const r = await pf.swap(from.id, now, to.id, KEEP_CATS.filter((c) => shared.includes(c.id)).flatMap((c) => c.files));
        if (r && r.storage) {
          for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && !GLOBAL.test(k)) localStorage.removeItem(k); }
          Object.entries(r.storage).forEach(([k, v]) => { if (typeof v === 'string' && !GLOBAL.test(k) && !shared.includes(catOf(k))) writeLS(k, v); });
          Object.entries(carry).forEach(([k, v]) => writeLS(k, v));
        }
        if (to.snap.full && to.opts.windows !== false) writeLS('twb-win-snap-run', JSON.stringify(to.snap.full));
        if (!fromTray) writeLS('twb-app-open', 'profiles');
        msg(`Opening “${to.name}”…`);
        if (r && r.storage && hz().backup) { window.__twbRestoring = true; hz().backup.restart(); } else location.reload();
      } catch (e) { S.active = from.id; save(); switching = false; msg(errText(e), true); paint(); }
      return;
    }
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
      <div class="aps-part"><h3>Colours and letters</h3><small>The theme, light or dark, and the font</small></div>
      <div class="aps-sec"><h4>Theme</h4>
        <div class="aps-themes">${Object.entries(THEMES).map(([k, t]) => `
          <button class="aps-theme ${L.theme === k ? 'on' : ''}" data-theme="${k}" title="${esc(t.note)}">
            <span class="aps-sw" style="background: radial-gradient(circle at 30% 25%, ${t.violet}, ${t.purple} 45%, ${t.black}); border-color:${t.gold}"><i style="background:${t.gold}"></i><i style="background:${t.accent}"></i></span>
            <b>${esc(t.name)}</b><small>${esc(t.note)}</small></button>`).join('')}</div></div>
      <div class="aps-sec"><h4>Light or dark</h4>
        <div class="aps-chips">${[['dark', '☾ Dark'], ['light', '☀ Light'], ['auto', '◐ Like Windows']].map(([k, n]) => `<button class="chip ${L.mode === k ? 'on' : ''}" data-mode="${k}">${n}</button>`).join('')}</div></div>
      <div class="aps-sec"><h4>Font</h4>
        <div class="aps-themes aps-fonts">${Object.entries(FONTS).map(([k, f]) => `
          <button class="aps-theme aps-font ${L.font === k ? 'on' : ''}" data-font="${k}" title="${esc(f.title || f.note)}">
            <span class="aps-fsw" style="font-family:${esc(k === 'theme' ? 'var(--display)' : (f.display || f.serif))}">WB</span>
            <b style="font-family:${esc(f.serif)}">${esc(f.name)}</b><small style="font-family:${esc(f.body)}">${esc(f.note)}</small></button>`).join('')}</div></div>
      <div class="aps-part"><h3>Size and effects</h3><small>How large and how lively the book is</small></div>
      <div class="aps-sec aps-two">
        <div><h4>UI Scale</h4><div class="aps-vol"><input type="range" class="aps-sizer" min="10" max="200" step="5" value="${sizeOf(L.size)}" title="The whole book: pages, buttons and text. Ctrl + 0 puts it back to 100 %"><output>${sizeOf(L.size)} %</output><button class="chip aps-size100" ${sizeOf(L.size) === 100 ? 'disabled' : ''}>100 %</button></div></div>
        <div><h4>Text Scale</h4><div class="aps-vol"><input type="range" class="aps-texter" min="10" max="200" step="5" value="${sizeOf(L.text)}" title="Only the text, everything else stays the same size"><output>${sizeOf(L.text)} %</output><button class="chip aps-text100" ${sizeOf(L.text) === 100 ? 'disabled' : ''}>100 %</button></div></div>
      </div>
      <div class="aps-sec aps-two">
        <div><h4>Animations</h4><label class="tg-row aps-tg"><span>Page turns, glows and button effects</span>${sw('aps-motion', L.motion)}</label></div>
        <div><h4>Fancy frames</h4><div class="aps-vol" title="The theme's own decorated frames around the window, menu, pages and boxes. 0 %: plain thin outlines instead"><input type="range" class="aps-framer" min="0" max="100" step="5" value="${frameOp(L)}"><output>${frameOp(L) ? frameOp(L) + ' %' : 'Off'}</output></div><small class="muted-s aps-frnote">The theme's decorated frames — how strong they show (0 % = plain outlines)</small></div>
        <div><h4>Coloured chapter icons</h4><label class="tg-row aps-tg"><span>Each chapter's symbol in the menu gets its own soft colour, blended with the theme</span>${sw('aps-icols', L.icols !== false)}</label></div>
      </div>
      <div class="aps-sec"><h4>Where the fancy frames show</h4>
        <div class="aps-frw" role="table" aria-label="Where the fancy frames show">
          <div role="row"><span role="columnheader"></span><b role="columnheader">As an app</b><b role="columnheader">In desktop mode</b></div>
          ${FR_AT.map(([k, n]) => `<div role="row"><span role="rowheader">${n}</span>${[['app', 'as an app'], ['desk', 'in desktop mode']].map(([m, mn]) => `<span role="cell">${sw('aps-frat', !frHide(L, m).includes(k), !frameOp(L)).replace('<input', `<input data-frm="${m}" data-frk="${k}" aria-label="${n}, ${mn}"`)}</span>`).join('')}</div>`).join('')}
        </div>
        <p class="tool-note">A place that is off gets a plain thin outline. In desktop mode the edge of the screen then has no frame at all.</p></div>
      <div class="aps-part"><h3>Desktop mode</h3><small>The book’s taskbars when it is your desktop</small></div>
      <div class="aps-sec"><h4>Taskbar in desktop mode</h4>
        <div class="aps-bars" role="group" aria-label="Side of the screen">${BARS.map(([k, n, p]) => `<button class="aps-bar ${(L.bar || 'top') === k ? 'on' : ''}" data-bar="${k}" aria-pressed="${(L.bar || 'top') === k}"><svg viewBox="0 0 32 28" aria-hidden="true"><rect x="3" y="4" width="26" height="20" rx="2.500"/>${p}</svg><b>${n}</b></button>`).join('')}</div>
        <p class="tool-note">The side of the screen where the book's taskbar stands. Start and search open beside it, and programs use the rest of the screen.</p></div>
      <div class="aps-sec"><h4>Windows button in desktop mode</h4>
        <div class="aps-bars aps-starts" role="group" aria-label="Where the Windows button stands">${STARTS.map(([k, n, p]) => `<button class="aps-bar ${(L.startAt || 'left') === k ? 'on' : ''}" data-startat="${k}" aria-pressed="${(L.startAt || 'left') === k}"><svg viewBox="0 0 32 28" aria-hidden="true"><rect x="3" y="4" width="26" height="20" rx="2.500"/><path class="line" d="M3 10h26"/>${p}</svg><b>${n}</b></button>`).join('')}</div>
        <p class="tool-note">On the left it stands beside the book's name. In the middle it is the first one of your programs, and the name stays where it is. With the taskbar on the left or right side of the screen, "on the left" means at the top.</p></div>
      <div class="aps-sec"><h4>Taskbars on your other displays</h4>
        <div class="aps-others" role="group" aria-label="Taskbars on the other displays in desktop mode">${OTHERS.map(([k, n, d]) => `<button class="aps-other ${(L.bars || 'all') === k ? 'on' : ''}" data-others="${k}" aria-pressed="${(L.bars || 'all') === k}"><b>${n}</b><small>${d}</small></button>`).join('')}</div>
        <div class="tg-row"><span><b>Their side of the screen</b><small>Only matters when you have more than one display.</small></span><select class="aps-barsat" ${L.bars === 'none' ? 'disabled' : ''}><option value="same">The same as the book’s own</option>${BARS.map(([k, n]) => `<option value="${k}" ${L.barsAt === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <p class="tool-note">The book itself can go to another display too: shut it, then drag the small book there. Right-click the small book for a second one on another display.</p></div>
      <div class="aps-sec"><h4>The book’s name on the taskbar</h4>
        <div class="tg-row"><span><b>Double-click the name to open</b><small>One click always brings you to the book itself. The tray icon has a shortcut of its own, under Profiles.</small></span><select class="aps-name">${trayOptions(trayTarget(active().opts.name))}</select></div></div>
      <div class="aps-part"><h3>Sounds</h3><small>The book’s own sounds, messages and alarms</small></div>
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
    const st = app || { keepInTray: true, startWithWindows: false, startHidden: true, canAutostart: false }, p = active(), L = p.look, work = bgWork();
    const menus = window.HawkzyMenus || [], o = MOVED[p.opts.open] || (p.opts.open ?? 'last');
    const pic = readLS('twb-bgpic');
    const opt = (v, n, cur) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${esc(n)}</option>`;
    return `
      <div class="aps-sec"><h4>Starting the book <small class="muted-s">· for the whole PC</small></h4>
        <label class="tg-row"><span><b>Start with Windows</b><small>${st.canAutostart ? 'Opens the book when you sign in to Windows, so game hours are counted from the start.' : 'Works in the installed app (from the Setup .exe).'}</small></span>${sw('st-auto', st.startWithWindows, !st.canAutostart)}</label>
        <label class="tg-row"><span><b>Start quietly in the tray</b><small>When it starts with Windows, don’t open the window — just the small icon by the clock.</small></span>${sw('st-hidden', st.startHidden, !st.canAutostart || !st.startWithWindows || !st.keepInTray)}</label>
        <label class="tg-row"><span><b>Keep running in the background</b><small>Closing the window only hides the book to the tray, so game hours, reminders and patch notes keep coming. Right-click the tray icon → Quit to really close it.</small></span>${sw('st-tray', st.keepInTray)}</label>
        <label class="tg-row"><span><b>Windows notification for a new version</b><small>The book always shows new versions inside itself; this also pops up a Windows notification.</small></span>${sw('st-updtoast', !!st.updateToast)}</label>
      </div>
      <div class="aps-sec"><h4>When the book opens <small class="muted-s">· “${esc(p.name)}”</small></h4>
        <div class="tg-row"><span><b>Open at</b><small>Start on the closed cover, carry on where you left off, or always open one chapter.</small></span>
          <select class="st-open">${opt('', 'The closed cover', o)}${opt('last', 'Where I left off', o)}<optgroup label="Always this chapter">${menus.map((m) => opt('page:' + m.name, m.name, o)).join('')}</optgroup></select></div>
        <div class="tg-row"><span><b>Pages in a tall or small window</b><small>One page on top and one at the bottom, like a book turned on its side — or always side by side.</small></span>
          <select class="st-pages">${opt('auto', 'By itself', localStorage.getItem('twb-pages') || 'auto')}${opt('side', 'Always side by side', localStorage.getItem('twb-pages') || 'auto')}${opt('stack', 'Always on top of each other', localStorage.getItem('twb-pages') || 'auto')}</select></div>
        <label class="tg-row"><span><b>Play the theme’s chime when the book starts</b><small>A short welcome sound in the sound of your theme (uses the sound volume from Look).</small></span>${sw('st-ssound', !!p.opts.startSound)}</label>
      </div>
      <div class="aps-sec"><h4>Behind the book <small class="muted-s">· “${esc(p.name)}”</small></h4>
        <label class="tg-row"><span><b>The theme’s scene</b><small>The picture each theme draws behind the book (a cherry tree, a ship, a town…). Off: just the theme’s colours.</small></span>${sw('st-scene', L.scene !== false)}</label>
        <div class="tg-row st-picrow"><span><b>Your own picture</b><small>${pic ? 'Shown behind the book, over the theme’s scene.' : 'Put a picture of your own behind the book (it is made smaller and kept in this profile).'}</small></span>
          <span class="st-picbtns">${pic ? `<img class="st-thumb" src="${pic}" alt=""><button class="chip st-nopic">Remove</button>` : ''}<button class="chip st-pic">${pic ? 'Change…' : 'Choose picture…'}</button></span></div>
        <div class="aps-two st-sliders">
          <div><h4>Darken the background</h4><div class="aps-vol"><input type="range" class="st-dim" min="0" max="85" step="5" value="${L.bgDim || 0}"><output>${L.bgDim || 0} %</output></div></div>
          <div><h4>Blur your picture</h4><div class="aps-vol"><input type="range" class="st-blur" min="0" max="20" step="1" value="${L.bgBlur || 0}" ${pic ? '' : 'disabled'}><output>${L.bgBlur || 0} px</output></div></div>
        </div>
      </div>
      <div class="aps-sec"><h4>Work in the background <small class="muted-s">· “${esc(p.name)}”</small></h4>
        <div class="tg-row"><span><b>Look for free games</b><small>How often the book checks the stores for new free games while it runs.</small></span>
          <select class="st-wfree">${[[10, 'Every 10 minutes'], [30, 'Every 30 minutes'], [60, 'Every hour'], [360, 'Every 6 hours'], [0, 'Only when I open Free games']].map(([v, n]) => opt(String(v), n, String(work.free))).join('')}</select></div>
        <div class="tg-row"><span><b>Look for game sales</b><small>Big store sales (Steam, Epic and more) and the reminders you set for them.</small></span>
          <select class="st-wsales">${[[60, 'Every hour'], [360, 'Every 6 hours'], [1440, 'Once a day'], [0, 'Only when I open Major sales']].map(([v, n]) => opt(String(v), n, String(work.sales))).join('')}</select></div>
        <div class="tg-row"><span><b>Look after your wishlist</b><small>Releases, prices and news of the games on your wishlist.</small></span>
          <select class="st-wwish">${[[60, 'Every hour'], [120, 'Every 2 hours'], [360, 'Every 6 hours'], [1440, 'Once a day'], [0, 'Only when I open Wishlist']].map(([v, n]) => opt(String(v), n, String(work.wish))).join('')}</select></div>
        <label class="tg-row"><span><b>Quiet while a game runs</b><small>No page, click or notification sounds from the book while you play (alarms for your reminders still ring).</small></span>${sw('st-gquiet', !!work.gameQuiet)}</label>
      </div>
      <div class="aps-sec"><h4>Windows settings, kept ready <small class="muted-s">· for the whole PC</small></h4>
        <div class="tg-row"><span><b>Pages open at once</b><small>The book keeps what Windows said in small files. It looks again once a day in the background, and right after you change something here. Changed something in Windows itself? Press the button.</small></span><button class="chip st-wincache" ${hz().cache && hz().cache.busy() ? 'disabled' : ''}>${hz().cache && hz().cache.busy() ? 'Looking…' : 'Look at Windows now'}</button></div></div>
      <div class="aps-sec"><h4>Desktop mode <small class="muted-s">· for the whole PC</small></h4>
        <label class="tg-row"><span><b>Windows in the book’s theme</b><small>In desktop mode all of Windows wears your theme. In app mode everything is as you had it, also after a crash.</small></span>${sw('st-dress', !window.TwbDress || window.TwbDress.on())}</label>
        ${window.TwbWear && window.TwbDress.on() ? WEAR.map(([k, n, d]) => `<label class="tg-row"><span><b>${n}</b><small>${d}</small></span>${sw('st-wear st-wear-' + k, window.TwbWear.has(k))}</label>`).join('') : ''}
      </div>
      ${rainHtml()}
      <p class="tool-note">The first part is for the whole PC; the rest belongs to the profile you are using, “${esc(p.name)}”.</p>`;
  }
  /* ---------- Rainmeter (Software › Rainmeter): when its elements are on the desktop ---------- */
  let rn = null;
  function rainHtml() {
    if (!rn) return '';
    const opt = (v, n, cur) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${esc(n)}</option>`;
    if (!rn.have) return `<div class="aps-sec"><h4>Rainmeter <small class="muted-s">· for the whole PC</small></h4><p class="tool-note">Rainmeter isn’t on this PC yet: get it under Software › Rainmeter.</p></div>`;
    return `<div class="aps-sec"><h4>Rainmeter <small class="muted-s">· for the whole PC</small></h4>
        <label class="tg-row"><span><b>Rainmeter is on</b><small>The book starts and stops Rainmeter with your elements on it.</small></span>${sw('st-rnpower', !!rn.power)}</label>
        <div class="tg-row"><span><b>When the elements are on the desktop</b><small>Only in desktop mode: Rainmeter starts when the book becomes your desktop and closes in app mode, so it uses nothing then. Always: it keeps running, also when the book is closed, until you switch it off.</small></span>
          <select class="st-rnmode" ${rn.power ? '' : 'disabled'}>${opt('desk', 'Only in desktop mode', rn.mode)}${opt('always', 'Always, until I switch it off', rn.mode)}</select></div>
        <label class="tg-row"><span><b>Rainmeter starts with Windows</b><small>${rn.mode === 'always' ? 'Your elements are there from the moment you sign in, also before the book starts.' : 'Only for “Always”: in desktop mode the book starts Rainmeter itself.'}</small></span>${sw('st-rnboot', !!rn.boot, !rn.power || rn.mode !== 'always')}</label>
        <div class="tg-row"><span><b>While the book is open in desktop mode</b><small>The book lies in front, and every element shows again when you put it away. Elements you set to always on top stay on top. In app mode they are on your normal desktop.</small></span>
          <select class="st-rnbook" ${rn.power ? '' : 'disabled'}>${opt('behind', 'Behind the book', rn.book)}${opt('beside', 'Show the ones beside the book', rn.book)}${opt('all', 'Always in front of the book', rn.book)}</select></div>
      </div>`;
  }
  async function rnSet(o) {
    const r = hz().rain; if (!r) return msg('Works in the Windows app', true);
    try { await r.set(o); rn = await r.state(); if (window.TwbRain) window.TwbRain.cover(); msg('Saved'); } catch (e) { msg(errText(e), true); }
    paint();
  }
  /* ---------- background work and the picture behind the book ---------- */
  const bgWork = () => { let w = {}; try { w = JSON.parse(readLS('twb-bgwork') || '{}') || {}; } catch {} return { free: 60, sales: 360, wish: 120, gameQuiet: false, ...w }; };
  const setWork = (k, v) => { const w = bgWork(); w[k] = v; writeLS('twb-bgwork', JSON.stringify(w)); window.dispatchEvent(new CustomEvent('twb-bgwork', { detail: w })); };
  function applyBg(look) {
    const app = document.querySelector('.app'); if (!app) return;
    const pic = readLS('twb-bgpic'), dim = Math.max(0, Math.min(85, +look.bgDim || 0)), blur = Math.max(0, Math.min(20, +look.bgBlur || 0));
    let el = app.querySelector(':scope > .twb-bg');
    if (!pic && !dim) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.className = 'twb-bg'; el.innerHTML = '<i></i>'; app.prepend(el); }
    const i = el.firstChild;
    i.style.backgroundImage = pic ? `url("${pic}")` : 'none'; i.style.filter = pic && blur ? `blur(${blur}px)` : '';
    el.style.setProperty('--bg-dim', String(dim / 100));
  }
  function pickBg() {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp,image/gif,image/bmp';
    inp.onchange = () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      if (f.size > 60 * 1024 * 1024) return msg('That picture is too big (max 60 MB)', true);
      const url = URL.createObjectURL(f), img = new Image();
      img.onload = () => {
        // made smaller to fit the screen: sharp enough behind the book, light enough to keep
        const k = Math.min(1, 1920 / img.width, 1200 / img.height), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        try { localStorage.setItem('twb-bgpic', c.toDataURL('image/jpeg', 0.86)); } catch { return msg('Could not keep that picture — try a smaller one', true); }
        applyBg(active().look); msg('Your picture is behind the book now'); paint();
      };
      img.onerror = () => { URL.revokeObjectURL(url); msg('Could not read that picture', true); };
      img.src = url;
    };
    inp.click();
  }

  /* ---------- Backup: the whole book in one file (export / import) ---------- */
  let picked = null, bkBusy = false;
  const BK_SKIP = /^(__|twb-app-open$|twb-app-ask$)/;   // one-off notes and test helpers are not part of a backup
  function backupHtml() {
    const own = !!(hz().backup);
    const p = picked;
    return `
      <div class="aps-sec"><h4>Save a backup</h4>
        <p class="tool-note">One file with the whole book: every profile with its own book and look, games and hours played with their covers, your film library and <b>what you have seen</b>, playlists, downloads, the planner, notes,
          notifications, SoMe and streaming choices, desktop mode, widgets, tools, every page’s settings, and how Windows is set up. Sign-ins and passwords are left out. Keep it somewhere safe (a USB stick or cloud folder), for example before you reinstall Windows.</p>
        <button class="gold-btn bk-export" ${!own || bkBusy ? 'disabled' : ''}>Export backup…</button></div>
      <div class="aps-sec"><h4>Restore from a backup</h4>
        <p class="tool-note">Puts the book back exactly as it was when the backup was made. Everything in the book now is replaced, then the book starts again.</p>
        ${p ? `<div class="bk-pick"><b>Backup from ${esc(new Date(p.created).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }))}</b>
            <small>Made with version ${esc(p.version)}${p.pc ? ' on ' + esc(p.pc) : ''} <br>${inIt(p)}</small>
            <div class="bk-btns"><button class="gold-btn bk-restore" data-win="1" ${bkBusy ? 'disabled' : ''}>Restore the book and Windows</button><button class="chip bk-restore" ${bkBusy ? 'disabled' : ''}>Only the book</button><button class="chip bk-cancel">Cancel</button></div></div>`
          : `<button class="chip bk-import" ${!own || bkBusy ? 'disabled' : ''}>Choose backup file…</button>`}
        <p class="tool-note">The backup is a snapshot of everything: every profile with its own book, and how Windows was set up (Advanced tweaks, dark mode, taskbar, privacy, power, updates, security, Windows features). <b>Restore the book and Windows</b> puts both back: after the restart the book makes a restore point and sets Windows up like the backup by itself. <b>Only the book</b> asks once afterwards whether to set Windows up too.</p>
        ${hasSnap() ? '<button class="chip bk-winsnap">Put Windows settings from the backup on this PC…</button>' : ''}
        <p class="tool-note">Sign-ins are never in a backup: sites, Spotify, the router, paired PCs and keys. The ones on this PC stay as they are; on a new PC you sign in once more. If your films lie on another drive there, the book knows them again by name and size.</p></div>
      ${own ? '' : '<p class="tool-note">Backups work in the Windows app.</p>'}`;
  }
  const hasSnap = () => { try { return !!JSON.parse(localStorage.getItem('twb-win-snap') || 'null'); } catch { return false; } };
  const inIt = (r) => [[r.profiles, 'other profile'], [r.games, 'game'], [r.films, 'film and episode', 'films and episodes'], [r.seen, 'seen', 'seen'], [r.lists, 'playlist'], [r.torrents, 'download'], [r.keys, 'saved choice']].filter((x) => x[0]).map(([n, a, b]) => `${n.toLocaleString('en')} ${n === 1 ? a : b || a + 's'}`).join(' · ');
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
      if (r && r.ok) msg(`Backup saved and checked: ${r.path} (${(r.bytes / 1048576).toFixed(1)} MB). In it: ${inIt(r)}`);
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
  async function backupRestore(win) {
    const b = hz().backup; if (!b || !picked || bkBusy) return;
    bkBusy = true; paint(); msg('Restoring…');
    try {
      const r = await b.restore();
      const keep = {};
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && BK_SKIP.test(k)) keep[k] = localStorage.getItem(k); }
      localStorage.clear();
      Object.entries(keep).forEach(([k, v]) => writeLS(k, v));
      Object.entries((r && r.storage) || {}).forEach(([k, v]) => { if (typeof v === 'string' && !BK_SKIP.test(k)) writeLS(k, v); });
      if ((r && r.storage || {})['twb-win-snap']) writeLS('twb-win-snap-ask', win ? 'go' : '1');   // 'go': Windows is set up by itself once the book is back up; otherwise asked once
      window.__twbRestoring = true;   // nothing may save over the restored choices before the restart
      msg('Restored — starting the book again…');
      setTimeout(() => b.restart(), 400);
    } catch (e) { bkBusy = false; picked = null; msg(errText(e), true); paint(); }
  }

  const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  /* ---------- tray icon double-click: open a chosen page or tool ---------- */
  const TRAY_TOOLS = [['calc', 'Calculator'], ['units', 'Unit converter'], ['cur', 'Currency'], ['data', 'Data sizes'], ['dl', 'Download time'],
    ['ocr', 'OCR translator'], ['clk', 'Autoclicker'], ['snip', 'Screenshots']];
  const TRAY_SOFT = [['rec', 'Recorder'], ['cut', 'Video edit'], ['code', 'Coding'], ['photo', 'Photo edit'], ['pdf', 'Reader'], ['word', 'Writy'], ['excel', 'Mathy'], ['tor', 'Torrent'], ['ddu', 'DDU'], ['rain', 'Rainmeter']];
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
  // 0.9.10: Torrent became a tab of Software, and Music is a part of Media
  const MOVED = { 'page:Torrent': 'tool:tor', 'page:Music': 'page:Media' };
  const trayTarget = (t) => { const x = /^page:\d+$/.test(t || '') ? 'page:' + (OLD_ORDER[+t.slice(5)] || '') : t || ''; return MOVED[x] || x; };
  let trayTries = 0;
  function trayGo() { goTarget(trayTarget(active().opts.tray)); }
  // the book's name on the taskbar in desktop mode has a target of its own
  window.TwbNameGo = () => goTarget(trayTarget(active().opts.name));
  window.TwbNameSays = () => { const t = trayTarget(active().opts.name); return !t ? 'just the book' : 'open ' + (t.startsWith('page:') ? t.slice(5) : t === 'app:profiles' ? 'Profiles' : ([...TRAY_TOOLS, ...TRAY_SOFT].find((x) => 'tool:' + x[0] === t) || ['', 'your choice'])[1]); };
  /** open a place in the book: '' · page:<chapter name> · tool:<handy tool> · app:profiles (tray icon and keybinds) */
  function goTarget(t) {
    t = MOVED[t] || t; if (!t) return;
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
        <p class="tool-note pf-kintro">Everything you change in the book is saved in the profile you are using. Choose for each part: <b>Own</b> — “${esc(p.name)}” keeps its own; <b>Shared</b> — it carries on with what is in use when you switch to it.</p>
        <div class="pf-kgrid">${KEEP_CATS.map((c) => { const own = p.keep[c.id] !== false; return `<div class="pf-kc ${own ? '' : 'shared'}"><span><b>${c.name}</b><small>${c.what}</small></span>
          <span class="pf-kseg" role="group" aria-label="${esc(c.name)}"><button class="${own ? 'on' : ''}" data-kc="${c.id}" data-kv="1">Own</button><button class="${own ? '' : 'on'}" data-kc="${c.id}" data-kv="0">Shared</button></span></div>`; }).join('')}</div>
        <div class="pf-kall"><button class="chip" data-kall="1">All own</button><button class="chip" data-kall="0">All shared</button></div>
        <label class="pf-keep tg-row"><span><b>Windows follows this profile</b><small>${p.snap.full ? `Saved ${when(p.snap.full.at || Date.now())} · ` : ''}When you leave this profile the book remembers how Windows is set up (Advanced tweaks, dark mode, taskbar, privacy, power, updates, security, Windows features); when you come back it puts back what is different. Windows asks for admin permission.</small></span>${sw('pf-o-win', p.opts.windows !== false)}</label>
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
    const th = t.closest('[data-theme]'); if (th) { active().look.font = 'theme'; return setLook('theme', th.dataset.theme); }   // a theme comes with its own fonts
    if (t.closest('.st-wincache')) { const c = hz().cache; if (!c || c.busy()) return; const p = c.all(); msg('Looking at Windows. You can keep using the book'); if (tab === 'start') paint(); p.then(() => { msg('Everything is up to date'); if (root && tab === 'start') paint(); }); return; }
    const md = t.closest('[data-mode]'); if (md) return setLook('mode', md.dataset.mode);
    const br = t.closest('[data-bar]'); if (br) return setLook('bar', br.dataset.bar);
    const ot = t.closest('[data-others]'); if (ot) return setLook('bars', ot.dataset.others);
    const sa = t.closest('[data-startat]'); if (sa) return setLook('startAt', sa.dataset.startat);
    const fo = t.closest('[data-font]'); if (fo) return setLook('font', fo.dataset.font);
    if (t.closest('.aps-size100')) return setLook('size', 100);
    if (t.closest('.aps-text100')) return setLook('text', 100);
    if (t.closest('.aps-ntest')) return window.HawkzyFx && window.HawkzyFx.chime();
    if (t.closest('.aps-atest')) return window.HawkzyFx && window.HawkzyFx.alarm();
    if (t.closest('.bk-export')) return backupExport();
    if (t.closest('.bk-import')) return backupPick();
    if (t.closest('.bk-restore')) return backupRestore(!!t.closest('.bk-restore').dataset.win);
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
    const kc = t.closest('[data-kc]'); if (kc) { const p = active(); p.keep[kc.dataset.kc] = kc.dataset.kv === '1'; save(); msg(`${KEEP_CATS.find((c) => c.id === kc.dataset.kc).name}: ${kc.dataset.kv === '1' ? `“${p.name}” keeps its own` : 'shared — it carries on from the profile you come from'}`); return paint(); }
    const ka = t.closest('[data-kall]'); if (ka) { const p = active(); KEEP_CATS.forEach((c) => { p.keep[c.id] = ka.dataset.kall === '1'; }); save(); return paint(); }
    if (t.closest('.st-pic')) return pickBg();
    if (t.closest('.st-nopic')) { writeLS('twb-bgpic', null); applyBg(active().look); return paint(); }
    if (t.closest('.pf-del')) {
      const p = active();
      if (delArm !== p.id) { delArm = p.id; paint(); setTimeout(() => { if (delArm === p.id) { delArm = ''; paint(); } }, 4000); return; }
      delArm = '';
      S.profiles = S.profiles.filter((q) => q.id !== p.id); if (hz().profiles) hz().profiles.forget(p.id).catch(() => {});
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
    if (t.classList.contains('aps-framer')) { const p0 = active(); p0.look.frameOp = +t.value; p0.look.frames = +t.value > 0; save(); applyLook(p0.look); return; }
    if (t.classList.contains('aps-frat')) {
      const q = active(), m = t.dataset.frm, k = t.dataset.frk, off = frHide(q.look, m).filter((x) => x !== k);
      return setLook('frHide', { ...(q.look.frHide || {}), [m]: t.checked ? off : [...off, k] });
    }
    if (t.classList.contains('aps-icols')) return setLook('icols', t.checked);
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
    if (t.classList.contains('pf-o-win')) { p.opts.windows = t.checked; save(); return paint(); }
    if (t.classList.contains('aps-barsat')) return setLook('barsAt', t.value);
    if (t.classList.contains('aps-name')) { p.opts.name = t.value; save(); return msg(t.value ? `Double-clicking the book’s name now opens ${t.selectedOptions[0].textContent}` : 'Double-clicking the book’s name just goes to the book'); }
    if (t.classList.contains('pf-tray')) { p.opts.tray = t.value; save(); return msg(t.value ? `Double-clicking the tray icon now opens ${t.selectedOptions[0].textContent}` : 'Double-clicking the tray icon just opens the book'); }
    if (t.classList.contains('st-pages')) { if (window.__twbPages) window.__twbPages(t.value); return msg('Saved'); }
    if (t.classList.contains('st-open')) { p.opts.open = t.value; save(); return msg(t.value === '' ? 'The book starts on its closed cover' : t.value === 'last' ? 'The book opens where you left off' : `The book opens at ${t.value.slice(5)}`); }
    if (t.classList.contains('st-rnpower')) return rnSet({ power: t.checked });
    if (t.classList.contains('st-rnmode')) return rnSet({ mode: t.value });
    if (t.classList.contains('st-rnboot')) return rnSet({ boot: t.checked });
    if (t.classList.contains('st-rnbook')) return rnSet({ book: t.value });
    if (t.classList.contains('st-ssound')) { p.opts.startSound = t.checked; save(); if (t.checked && window.HawkzyFx) window.HawkzyFx.chime(); return paint(); }
    if (t.classList.contains('st-scene')) return setLook('scene', t.checked);
    if (t.classList.contains('st-dim')) return setLook('bgDim', +t.value);
    if (t.classList.contains('st-blur')) return setLook('bgBlur', +t.value);
    if (t.classList.contains('st-wfree')) { setWork('free', +t.value); return msg(+t.value ? 'Free games: checked ' + t.selectedOptions[0].textContent.toLowerCase() : 'Free games are looked up when you open their tab'); }
    if (t.classList.contains('st-wsales')) { setWork('sales', +t.value); return msg(+t.value ? 'Sales: checked ' + t.selectedOptions[0].textContent.toLowerCase() : 'Sales are looked up when you open Major sales'); }
    if (t.classList.contains('st-wwish')) { setWork('wish', +t.value); return msg(+t.value ? 'Wishlist: checked ' + t.selectedOptions[0].textContent.toLowerCase() : 'The wishlist is looked up when you open it'); }
    if (t.classList.contains('st-wear')) { window.TwbWear.set(t.className.match(/st-wear-(\w+)/)[1], t.checked); return paint(); }
    if (t.classList.contains('st-dress')) { if (window.TwbDress) window.TwbDress.set(t.checked); return paint(); }
    if (t.classList.contains('st-gquiet')) { setWork('gameQuiet', t.checked); return paint(); }
    const map = { 'st-tray': 'keepInTray', 'st-auto': 'startWithWindows', 'st-hidden': 'startHidden', 'st-updtoast': 'updateToast' };
    const k = Object.keys(map).find((c) => t.classList.contains(c));
    if (k) {
      const a = hz().app;
      try { if (a) app = await a.setSettings({ [map[k]]: t.checked }); else msg('Works in the Windows app', true); } catch (e2) { msg(errText(e2), true); }
      paint();
    }
  }
  function onInput(e) {
    if (e.target.classList.contains('aps-framer')) { const v = +e.target.value; e.target.nextElementSibling.textContent = v ? v + ' %' : 'Off'; applyLook({ ...active().look, frameOp: v }); return; }
    if (['aps-volr', 'aps-sizer', 'aps-texter', 'aps-nvolr', 'aps-avolr'].some((c) => e.target.classList.contains(c))) { e.target.nextElementSibling.textContent = e.target.value + ' %'; return; }
    if (e.target.classList.contains('st-dim') || e.target.classList.contains('st-blur')) {
      const blur = e.target.classList.contains('st-blur'); e.target.nextElementSibling.textContent = e.target.value + (blur ? ' px' : ' %');
      applyBg({ ...active().look, [blur ? 'bgBlur' : 'bgDim']: +e.target.value }); return;
    }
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
    try { const r = hz().rain; if (r) { rn = await r.state(); if (tab === 'start') paint(); } } catch {}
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
    b.innerHTML = avatar(active(), 40);
    b.title = `Profile: ${active().name}`;
  }
  function init() {
    const gear = document.getElementById('btnSettings');
    if (gear) {
      gear.title = 'Settings for the book';
      if (window.TwbArt) { gear.innerHTML = window.TwbArt.setting('gear'); const bug = document.getElementById('btnReport'); if (bug) bug.innerHTML = window.TwbArt.setting('bug'); const dk = document.getElementById('btnDesk'); if (dk) dk.innerHTML = window.TwbArt.setting('deskapp'); }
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
    // remember the chapter in use (for "Open at: Where I left off")
    const menuEl = document.querySelector('.menu');
    if (menuEl) new MutationObserver(() => { const li = menuEl.querySelector('li.active'); const i = [...menuEl.querySelectorAll('li')].indexOf(li); const m = (window.HawkzyMenus || [])[i]; if (m) writeLS('twb-last-chapter', m.name); }).observe(menuEl, { subtree: true, attributes: true, attributeFilter: ['class'] });
    if (window.hawkzy && window.hawkzy.second) { const c = readLS('twb-last-chapter'); if (c) setTimeout(() => { if (!document.querySelector('.menu li.active')) goTarget('page:' + c); }, 700); return; }      // the second book: its own page again
    const again = readLS('twb-reopen'); if (again) writeLS('twb-reopen', null);   // after an update: always back to the page you left
    const startAt = again ? 'last' : active().opts.open ?? 'last';   // unless you chose otherwise the book opens where you were
    if (!readLS('twb-app-open') && startAt) setTimeout(() => { if (document.querySelector('.menu li.active')) return; const t = startAt === 'last' ? (readLS('twb-last-chapter') ? 'page:' + readLS('twb-last-chapter') : '') : startAt; goTarget(t); }, 700);
    if (active().opts.startSound && window.HawkzyFx) setTimeout(() => { try { window.HawkzyFx.chime(); } catch {} }, 900);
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

  // the other book (desktop mode, two displays) changed the look or a choice: this one follows. Another profile: it opens again with that one's pages
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue || e.storageArea !== localStorage || window.__twbRestoring) return;
    let n; try { n = JSON.parse(e.newValue); } catch { return; }
    if (!n || !Array.isArray(n.profiles)) return;
    if (n.active !== S.active) { if (window.hawkzy && window.hawkzy.second) { window.__twbRestoring = true; setTimeout(() => location.reload(), 600); } return; }
    const was = JSON.stringify(active().look);
    Object.keys(S).forEach((k) => delete S[k]); Object.assign(S, n);
    if (JSON.stringify(active().look) !== was) { applyLook(active().look); applyBg(active().look); }
    pushTray(); paintBar(); if (root && root.isConnected) paint();
  });
  if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (active().look.mode === 'auto') applyLook(active().look); });
  applyLook(active().look);
  document.addEventListener('DOMContentLoaded', () => applyBg(active().look));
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
