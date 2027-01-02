/* =========================================================
   MENU SIX — Gaming: favourite games + hours played
   Left page:  your games as cover boxes (+ add box)
   Right page: the chosen game, or the "add a game" panel
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const hrs = (h) => (!h ? '0 h' : h < 1 ? Math.round(h * 60) + ' min' : h < 100 ? h.toFixed(1) + ' h' : Math.round(h).toLocaleString('en-GB') + ' h');
  const when = (t) => {
    if (!t) return 'Never';
    const d = (Date.now() - t) / 864e5;
    if (d < 1 / 24) return 'Just now';
    if (d < 1) return Math.round(d * 24) + ' hours ago';
    if (d < 2) return 'Yesterday';
    if (d < 30) return Math.round(d) + ' days ago';
    return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  const dur = (ms) => { const m = Math.round(ms / 60000); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; };

  /* ---------- data source (the app, or demo data in a browser) ---------- */
  const demoApi = (() => {
    const now = Date.now(), H = 3600e3;
    let games = [
      { id: 'd1', name: 'Star Citizen', kind: 'exe', procName: 'StarCitizen.exe', trackedHours: 412.6, manualHours: 900, running: true, lastPlayed: now - 6e4, sessions: [{ start: now - 5 * H, end: now - 2 * H }] },
      { id: 'd2', name: 'Elden Ring', kind: 'steam', appid: '1245620', steamHours: 187.3, manualHours: 0, lastPlayed: now - 3 * 864e5, sessions: [] },
      { id: 'd3', name: 'Baldur’s Gate 3', kind: 'steam', appid: '1086940', steamHours: 243.9, manualHours: 0, lastPlayed: now - 9 * 864e5, sessions: [] },
      { id: 'd4', name: 'Valheim', kind: 'steam', appid: '892970', steamHours: 96.2, manualHours: 0, lastPlayed: now - 40 * 864e5, sessions: [] },
      { id: 'd5', name: 'World of Warcraft', kind: 'exe', procName: 'Wow.exe', trackedHours: 12.4, manualHours: 2100, lastPlayed: now - 2 * 864e5, sessions: [] }
    ];
    const fix = (g) => ({ ...g, cover: '', coverWeb: '', icon: '', hours: g.manualHours + (g.kind === 'steam' ? g.steamHours : g.trackedHours) });
    return {
      demo: true,
      list: async () => ({ games: games.map(fix), steam: true, windows: true }),
      steamList: async () => [{ appid: '413150', name: 'Stardew Valley', hours: 64.1 }, { appid: '1091500', name: 'Cyberpunk 2077', hours: 88.5 }, { appid: '292030', name: 'The Witcher 3: Wild Hunt', hours: 140 }],
      addSteam: async (appid, name) => { const id = 'd' + Math.random(); games.push({ id, name, kind: 'steam', appid, steamHours: 10, manualHours: 0, sessions: [] }); return id; },
      addExe: async () => null, setExe: async () => false, addFolder: async () => null, setFolder: async () => false,
      update: async (id, p) => { Object.assign(games.find((g) => g.id === id), p); return true; },
      remove: async (id) => { games = games.filter((g) => g.id !== id); return true; },
      reorder: async () => true, launch: async () => true,
      platforms: async () => ({ launchers: { steam: true, epic: true, bnet: true, gog: false, legacy: false }, games: [
        { plat: 'steam', id: '1245620', name: 'Elden Ring', hours: 187.3, lastPlayed: now - 3 * 864e5, fav: true, cover: '', coverWeb: '' },
        { plat: 'steam', id: '413150', name: 'Stardew Valley', hours: 64.1, lastPlayed: now - 20 * 864e5, cover: '', coverWeb: '' },
        { plat: 'steam', id: '1091500', name: 'Cyberpunk 2077', hours: 88.5, lastPlayed: now - 60 * 864e5, cover: '', coverWeb: '' },
        { plat: 'xbox', id: 'mc', name: 'Minecraft for Windows', hours: 0, dir: 'D:\\XboxGames\\Minecraft' }, { plat: 'other', id: 'pc:1', name: 'Star Citizen', hours: 0, dir: 'D:\\Star Citizen\\StarCitizen\\LIVE' }, { plat: 'other', id: 'pc:2', name: 'Some Game', hours: 0, dir: 'D:\\Games\\Some.Game-RUNE', why: 'a Steam emulator (steam_emu.ini)' },
        { plat: 'epic', id: 'Fortnite', name: 'Fortnite', hours: 0, cover: '', icon: '' }, { plat: 'epic', id: 'Kinglet', name: 'Rocket League', hours: 0, cover: '', icon: '' },
        { plat: 'bnet', id: 'wow', name: 'World of Warcraft', hours: 0, fav: true }, { plat: 'bnet', id: 'fenris', name: 'Diablo IV', hours: 0 }, { plat: 'bnet', id: 'wow_classic', name: 'Cataclysm Classic', hours: 0 }] }),
      platPlay: async () => true, platFav: async () => 'd' + Math.random()
    };
  })();
  const api = () => (window.hawkzy && window.hawkzy.games) || demoApi;

  let data = { games: [], steam: false };
  let sel = load('hawkzy-gm-sel', null);
  let sortBy = load('hawkzy-gm-sort', 'mine');
  let panel = 'detail';              // detail | add | pair
  let tab = load('hawkzy-gm-tab', 'stats');   // stats | details (the right page of a game)
  let lib = load('hawkzy-gm-lib', 'local');   // 'local' = this PC, or the id of a paired PC (couch gaming)
  let remoteData = null, remoteErr = '', remoteBusy = false, statsCache = {};
  const rapi = () => window.hawkzy && window.hawkzy.remote;
  const couch = load('twb-rm-couch', { fit: false });
  let steamList = null, steamFilter = '';
  // This PC → tabs: Favorites (the games you added) and every game launcher's own games
  const PLATS = [['fav', 'Favorites'], ['steam', 'Steam'], ['epic', 'Epic Games Store'], ['bnet', 'Battle.net'], ['gog', 'GOG Galaxy'], ['legacy', 'Legacy Games'],
    ['xbox', 'Xbox'], ['ubi', 'Ubisoft Connect'], ['ea', 'EA app'], ['rockstar', 'Rockstar Games'], ['riot', 'Riot Games'], ['amazon', 'Amazon Games'], ['itch', 'itch.io'], ['other', 'Other games']];
  const MORE = ['xbox', 'ubi', 'ea', 'rockstar', 'riot', 'amazon', 'itch'];      // their tab shows when there is a game for it
  const FOUND = ['other'];                                             // games the book found on the drives
  const PLAT_NAME = Object.fromEntries(PLATS);
  ['hawkzy-gm-names', 'hawkzy-gm-platsel', 'hawkzy-gm-plat'].forEach((k) => { const v = localStorage.getItem(k); if (v && v.includes('pirated')) localStorage.setItem(k, v.replace(/"pirated:/g, '"other:').replace(/"pirated"/g, '"other"')); });
  let plat = load('hawkzy-gm-plat', 'fav'), platData = null, platAt = 0, platBusy = false, platSel = load('hawkzy-gm-platsel', {}), platMsg = '';
  let pSort = load('hawkzy-gm-psort', {}), foldOpen = false;
  // your own names for launcher games (some launchers show a wrong or odd name): 'plat:id' → name
  let myNames = load('hawkzy-gm-names', {});
  const nameKey = (g) => `${g.plat}:${g.id}`;
  function applyNames() { ((platData && platData.games) || []).forEach((g) => { if (g._orig == null) g._orig = g.name; g.name = myNames[nameKey(g)] || g._orig; }); }
  /* ---------- genres: each game's Steam genres and tags (looked up once, kept 30 days), and a filter with many ticks ---------- */
  let gTags = load('hawkzy-gm-tags', {}), gPick = load('hawkzy-gm-genres', []), gOpen = false, gBusy = false;
  const GENRE_LIST = ['Action', 'Adventure', 'RPG', 'Open World', 'Strategy', 'Simulation', 'Survival', 'Shooter', 'FPS', 'Racing', 'Sports', 'Puzzle', 'Horror',
    'Platformer', 'Roguelike', 'Souls-like', 'MMORPG', 'Sandbox', 'Building', 'City Builder', 'Space', 'Sci-fi', 'Fantasy', 'Co-op', 'Multiplayer', 'Story Rich',
    'Turn-Based Strategy', 'Card Game', 'Fighting', 'Stealth', 'Farming Sim', 'Management', 'Battle Royale', 'Metroidvania', 'Exploration', 'Crafting', 'Tactical', 'Casual', 'Indie'];
  const tagKey = (g) => g.plat === 'steam' ? `s:${g.id}` : g.kind === 'steam' && g.appid ? `s:${g.appid}` : `n:${String(g._orig || g.name).toLowerCase()}`;
  const genresOf = (g) => { const t = gTags[tagKey(g)]; return t && t.g ? t.g : null; };
  const sugApi = () => window.hawkzy && window.hawkzy.games && window.hawkzy.games.sugApp ? window.hawkzy.games : null;
  async function lookGenres(list) {
    if (gBusy) return; gBusy = true;
    const now = Date.now(), todo = list.filter((g) => { const t = gTags[tagKey(g)]; return !t || now - t.at > 30 * 864e5 && !t.g.length; });
    for (const g of todo) {
      if (!L || !L.isConnected) break;
      const k = tagKey(g), sid = k.startsWith('s:') ? k.slice(2) : null;
      let tags = [];
      try {
        const a = sugApi();
        if (a) { const r = await a.sugApp(sid, sid ? null : (g._orig || g.name)); tags = [...String(r.genre || '').split(',').map((x) => x.trim()), ...(r.tags || [])]; }
        else tags = DEMO_GENRES[[...g.name].reduce((a, c) => a + c.charCodeAt(0), 0) % DEMO_GENRES.length];
      } catch {}
      gTags[k] = { at: Date.now(), g: [...new Set(tags.filter((t) => GENRE_LIST.includes(t)))] };
      save('hawkzy-gm-tags', gTags);
      if (gOpen) renderGenreMenu();
      if (gPick.length) renderLeft();
      await new Promise((r) => setTimeout(r, sugApi() ? 1100 : 30));   // the genre list (SteamSpy) asks for about one look-up a second
    }
    gBusy = false; if (gOpen) renderGenreMenu();
  }
  const DEMO_GENRES = [['Action', 'RPG', 'Open World', 'Fantasy'], ['Shooter', 'FPS', 'Multiplayer', 'Action'], ['Survival', 'Crafting', 'Open World', 'Co-op'], ['Strategy', 'Simulation', 'Management'], ['MMORPG', 'RPG', 'Fantasy', 'Multiplayer'], ['Space', 'Sci-fi', 'Simulation', 'Exploration']];
  const byGenre = (list) => !gPick.length ? list : list.filter((g) => { const t = genresOf(g); return t && gPick.some((p) => t.includes(p)); });
  function genreBtn() {
    return `<span class="gm-gw"><button class="chip gm-gbtn ${gPick.length ? 'on' : ''}" title="Show only games of the genres you tick">Genre${gPick.length ? `: ${esc(gPick.length === 1 ? gPick[0] : gPick.length + ' picked')}` : ''} ▾</button>${gOpen ? '<div class="fx-drop gm-gdrop"></div>' : ''}</span>`;
  }
  function genreList() { return panel === 'gstats' ? ofPlat(everyGame()) : plat === 'fav' ? data.games : platGames(plat); }
  function renderGenreMenu() {
    const d = L && L.querySelector('.gm-gdrop'); if (!d) return;
    const list = genreList(), count = {};
    list.forEach((g) => (genresOf(g) || []).forEach((t) => { count[t] = (count[t] || 0) + 1; }));
    const known = list.filter((g) => genresOf(g)).length;
    const names = [...new Set([...gPick, ...Object.keys(count)])].sort((a, b) => (count[b] || 0) - (count[a] || 0) || a.localeCompare(b));
    d.innerHTML = `<div class="gm-ghead"><b>Genres</b>${gPick.length ? '<button class="chip gm-gclear">Show all</button>' : ''}</div>
      ${names.length ? `<div class="gm-glist">${names.map((t) => `<label class="gm-gopt"><input type="checkbox" data-genre="${esc(t)}" ${gPick.includes(t) ? 'checked' : ''}><span>${esc(t)}</span><small>${count[t] || 0}</small></label>`).join('')}</div>` : ''}
      <p class="muted-s gm-gnote">${known < list.length ? `Looking up genres… ${known} of ${list.length} games` : 'Tick one or more — a game shows if it has any of them'}</p>`;
  }
  function platSorted(list) {
    const k = pSort[plat] || 'az', l = [...list], az = (a, b) => a.name.localeCompare(b.name);
    if (k === 'za') l.sort((a, b) => az(b, a));
    else if (k === 'rate') l.sort(byRate);
    else if (k === 'hours') l.sort((a, b) => (b.hours || 0) - (a.hours || 0) || az(a, b));
    else if (k === 'recent') l.sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || az(a, b));
    else if (k === 'fav') l.sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || az(a, b));
    else l.sort(az);
    return l;
  }
  let L = null, R = null, timer = null, unsubFree = null, unsubWish = null;

  /* ---------- pieces ---------- */
  function coverHTML(g, big) {
    const ph = `<div class="gm-ph">${g.icon ? `<img src="${g.icon}" class="gm-ico">` : `<svg class="gm-emb"><use href="#emblem"/></svg>`}<span>${esc(g.name)}</span></div>`;
    const src = g.cover || g.coverWeb;
    if (!src) return ph;
    // try the local cover, then Steam's online cover, then the placeholder
    return `<img class="gm-img" src="${esc(src)}" data-alt="${esc(g.cover && g.coverWeb ? g.coverWeb : '')}" alt="">${ph}`;
  }
  /* ---------- update the page in place: only what changed is touched, so covers don't reload or flicker ---------- */
  function morph(el, html) {
    const t = document.createElement(el.tagName === 'UL' ? 'ul' : 'div');
    t.innerHTML = html;
    patchKids(el, t);
  }
  const sameNode = (x, y) => x.nodeType === y.nodeType && (x.nodeType !== 1 || (x.tagName === y.tagName && (x.dataset.id || '') === (y.dataset.id || '')));
  function patchKids(a, b) {
    const an = [...a.childNodes], bn = [...b.childNodes];
    bn.forEach((y, i) => {
      const x = an[i];
      if (!x) a.appendChild(y);
      else if (sameNode(x, y)) patchNode(x, y);
      else a.replaceChild(y, x);
    });
    for (let i = bn.length; i < an.length; i++) an[i].remove();
  }
  function patchNode(x, y) {
    if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; return; }
    if (x.isEqualNode(y)) return;
    if (x.tagName === 'IMG' && (x.dataset.orig || x.getAttribute('src')) === y.getAttribute('src')) return;   // a cover stays as it is (also after falling back)
    for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
    for (const at of [...y.attributes]) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
    if (x.tagName === 'INPUT') { if (document.activeElement !== x) x.value = y.getAttribute('value') || ''; return; }
    if (x.dataset.keep && x.dataset.keep === y.dataset.keep) return;                           // filled in by itself (stats)
    patchKids(x, y);
  }
  function wireImgs(root) {
    root.querySelectorAll('img.gm-img').forEach((img) => {
      if (!img.dataset.orig) img.dataset.orig = img.getAttribute('src');
      img.onerror = () => { if (img.dataset.alt) { img.src = img.dataset.alt; img.dataset.alt = ''; } else img.hidden = true; };
      img.onload = () => img.classList.add('ok');
    });
  }

  function sorted(list) {
    const g = [...(list || data.games)];
    if (sortBy === 'hours') g.sort((a, b) => b.hours - a.hours);
    if (sortBy === 'recent') g.sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
    if (sortBy === 'rate') g.sort(byRate);
    if (sortBy === 'az') g.sort((a, b) => a.name.localeCompare(b.name));
    return g;
  }

  /* ---------- page HTML ---------- */
  function left() {
    return `
    <div class="planner gm">
      <div class="pl-head"><span class="chap-num">Chapter VI</span><h2 class="chap-title small">Gaming</h2></div>
      <div class="gm-libs"></div>
      <div class="gm-sum"></div>
      <div class="gm-plats seg"></div>
      <div class="gm-bar">
        <span class="muted-s gm-note"></span>
        <select class="gm-psort" hidden title="Sort this launcher's games">
          <option value="az">A–Z</option><option value="za">Z–A</option><option value="hours">Most played</option>
          <option value="recent">Recently played</option><option value="rate">Your rating</option><option value="fav">Favorites first</option>
        </select>
        <label class="gm-size" title="Size of the game covers"><svg viewBox="0 0 24 24"><path d="M4 7h5v7H4z"/></svg><input type="range" class="gm-scale" min="80" max="220" step="4" aria-label="Size of the game covers"><svg viewBox="0 0 24 24"><path d="M3 4h9v15H3z M15 4h6v15h-6"/></svg></label>
        <select class="gm-gplat" hidden title="Which games: all of them, or the ones of one launcher" aria-label="Which launcher’s games"></select>
        <select class="gm-sort" title="Sort the games">
          <option value="mine">My order</option><option value="hours">Most played</option>
          <option value="recent">Recently played</option><option value="rate">Your rating</option><option value="az">A–Z</option>
        </select>
      </div>
      <section class="pane grow"><div class="pane-body"><div class="gm-grid"></div></div></section>
    </div>`;
  }
  function right() {
    return `<div class="planner gm"><div class="gm-right"></div><input type="file" class="gm-file" accept="image/*" hidden></div>`;
  }

  const GT = () => window.TwbGameTabs;
  // the page you were on is the page you come back to
  const SAVED = ['gstats', 'free', 'sales', 'gupd', 'gnotes', 'wish', 'hof', 'ach'];
  const keepPanel = () => save('hawkzy-gm-view', SAVED.includes(panel) ? panel : '');
  const OWN = ['gstats', 'free', 'sales', 'gupd', 'gnotes', 'wish', 'hof', 'ach'];         // tabs with a page of their own
  const WL = () => window.TwbWish;
  // a game's facts, your rating and the Hall of Fame (gamecard.js)
  const GC = () => window.TwbGameCard;
  const findKey = (k) => (data.games || []).find((g) => GC().key(g) === k) || ((platData && platData.games) || []).find((g) => GC().key(g) === k);
  const byRate = (a, b) => GC().rating(b) - GC().rating(a) || a.name.localeCompare(b.name);
  function openHall() {
    panel = 'hof';
    if (lib !== 'local') { lib = 'local'; save('hawkzy-gm-lib', lib); refresh(true); }
    loadPlats(); renderLeft(); renderRight();
  }
  const playAny = (g) => { if (g.kind || !g.plat) { api().launch(g.id); } else if (api().platPlay) api().platPlay(g.plat, g.id); toastPlay(g.name); };
  function openWish() {
    if (!WL()) return;
    panel = 'wish';
    if (lib !== 'local') { lib = 'local'; save('hawkzy-gm-lib', lib); }
    WL().open(); renderLeft(); renderRight();
  }
  const AC = () => window.TwbAch;                                                   // Achievements (achieve.js)
  function openAch() {
    panel = 'ach';
    if (lib !== 'local') { lib = 'local'; save('hawkzy-gm-lib', lib); }
    renderLeft(); renderRight();
  }
  const isGT = () => panel === 'gupd' || panel === 'gnotes';
  function openGT(which) {
    panel = which;
    if (lib !== 'local') { lib = 'local'; save('hawkzy-gm-lib', lib); }
    GT().open(which);
    renderLeft(); renderRight();
  }
  /* ---------- library: this PC or a paired PC (couch gaming) ---------- */
  let pcs = [];
  async function loadPcs() {
    const r = rapi(); if (!r) return;
    try { const st = await r.state(); pcs = (st.known || []).filter((k) => k.games); } catch { pcs = []; }
    if (lib !== 'local' && !pcs.some((p) => p.id === lib)) { lib = 'local'; save('hawkzy-gm-lib', lib); }
    renderLibs();
  }
  function renderLibs() {
    const el = L && L.querySelector('.gm-libs'); if (!el) return;
    el.hidden = false;
    // bigger tabs in the theme's style, each with its own small picture
    const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
    const ICO = { pc: I('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'), stats: I('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
      free: I('<rect x="3" y="8" width="18" height="13" rx="1.5"/><path d="M12 8v13M3 12h18M12 8c-2-5-7-4-5-1 1 1 5 1 5 1Zm0 0c2-5 7-4 5-1-1 1-5 1-5 1Z"/>'),
      sales: I('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
      upd: I('<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>'), notes: I('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6M8 13h8M8 17h6"/>'),
      hof: I('<path d="M4 18h16M4.500 15 3 7l5 3.500L12 4l4 6.500L21 7l-1.500 8z"/>'), pcs: I('<path d="M5 12h14M13 6l6 6-6 6"/>'), add: I('<path d="M12 5v14M5 12h14"/>'), ach: I('<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4.500 3.500 5M17 6h3c0 3-1 4.500-3.500 5M12 14v4M8 20h8"/>'), wish: I('<path d="M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.5 2.8c0 6.2-8.5 11.3-8.5 11.3Z"/>') };
    el.classList.add('gm-ltabs');
    el.innerHTML = `<button class="chip ${lib === 'local' && !OWN.includes(panel) ? 'on' : ''}" data-lib="local">${ICO.pc}<b>This PC</b></button>` +
      `<button class="chip gm-statstab ${panel === 'gstats' ? 'on' : ''}" title="Everything each game keeps about you: kills, missions, achievements, characters …">${ICO.stats}<b>Game stats</b></button>` +
      (AC() ? `<button class="chip gm-achtab ${panel === 'ach' ? 'on' : ''}" title="Every achievement of every game: what you have, what is left and how rare it is">${ICO.ach}<b>Achievements</b></button>` : '') +
      `<button class="chip gm-freetab ${panel === 'free' ? 'on' : ''}" title="Games that are free to keep — or free to play for a while — right now">${ICO.free}<b>Free games</b>${freeNew() ? ` <b class="gm-freen">${freeNew()}</b>` : ''}</button>` +
      `<button class="chip gm-salestab ${panel === 'sales' ? 'on' : ''}" title="When the next big sales start on Steam, Epic, GOG and the other PC stores">${ICO.sales}<b>Major sales</b>${salesNew() ? ` <b class="gm-freen">${salesNew()}</b>` : ''}</button>` +
      (GC() ? `<button class="chip gm-hoftab ${panel === 'hof' ? 'on' : ''}" title="The games you put on the wall yourself">${ICO.hof}<b>Hall of Fame</b></button>` : '') +
      (WL() ? `<button class="chip gm-wishtab ${panel === 'wish' ? 'on' : ''}" title="Games you want, on Steam and in the other stores: the book tells you when they come out, go on sale or get news">${ICO.wish}<b>Wishlist</b>${WL().unseen() ? ` <b class="gm-freen">${WL().unseen()}</b>` : ''}</button>` : '') +
      (GT() ? `<button class="chip gm-updtab ${panel === 'gupd' ? 'on' : ''}" title="Which of your games need an update — and update them">${ICO.upd}<b>Updates</b>${GT().needCount() ? ` <b class="gm-freen">${GT().needCount()}</b>` : ''}</button>` +
      `<button class="chip gm-notestab ${panel === 'gnotes' ? 'on' : ''}" title="The newest patch notes of every game on this PC">${ICO.notes}<b>Patch notes</b></button>` : '') +
      (rapi() ? pcs.map((p) => `<button class="chip ${lib === p.id && !OWN.includes(panel) ? 'on' : ''}" data-lib="${esc(p.id)}" title="Play ${esc(p.name)}'s games on this screen">${ICO.pcs}<b>${esc(p.name)}</b></button>`).join('') +
      `<button class="chip gm-libadd ${panel === 'pair' ? 'on' : ''}" title="Play the games of another PC with the book on this screen">${ICO.add}<b>Stream a PC</b></button>` : '');
    showOn(el);
  }
  async function loadRemote(force) {
    const r = rapi(); if (!r || lib === 'local') return;
    if (remoteBusy) return;
    if (!force && remoteData && remoteData.host.id === lib && Date.now() - remoteData.at < 60000) return;
    remoteBusy = true; remoteErr = ''; if (!remoteData || remoteData.host.id !== lib) remoteData = null;
    renderLeft(); renderRight();
    try { const d = await r.games(lib); remoteData = { ...d, at: Date.now() }; if (!remoteData.games.some((g) => g.id === sel)) sel = remoteData.games[0] && remoteData.games[0].id; }
    catch (e) { remoteErr = e.message || String(e); }
    remoteBusy = false; renderLeft(); renderRight();
  }
  const remote = () => lib !== 'local';
  const shown = () => (remote() ? (remoteData ? remoteData.games : []) : data.games);

  /* ---------- rendering ---------- */
  // This PC on a launcher's tab: the right page shows that launcher's game, not a favourite
  const fixPanel = () => {
    if (!remote() && plat === 'sug' && (panel === 'detail' || panel === 'plat')) panel = 'sug';
    if (!remote() && plat !== 'sug' && panel === 'sug') panel = plat === 'fav' ? 'detail' : 'plat';
    if (!remote() && plat !== 'fav' && plat !== 'sug' && panel === 'detail') panel = 'plat';
  };
  const SG = () => window.GmSuggest;
  // the games you play on this PC, with hours (for Suggested games)
  const playedHere = () => {
    const out = new Map();
    (data.games || []).forEach((g) => out.set(g.name.toLowerCase(), { name: g.name, appid: g.kind === 'steam' ? g.appid : null, hours: g.hours || 0 }));
    ((platData && platData.games) || []).forEach((g) => { const k = String(g.name).toLowerCase(), o = out.get(k); if (!o || (g.hours || 0) > o.hours) out.set(k, { name: g.name, appid: g.plat === 'steam' ? g.id : (o && o.appid), hours: Math.max(g.hours || 0, o ? o.hours : 0) }); });
    return [...out.values()];
  };
  /* ---------- how much you played: your Favorites, one launcher, or everything (each game once) ---------- */
  const hoursOf = (g) => { const f = g.kind ? null : tracked(g); return Math.max(g.hours || 0, f ? f.hours || 0 : 0); };
  function sums(list) {
    if (platBusy && !platData && (panel === 'gstats' || plat !== 'fav')) return morph(L.querySelector('.gm-sum'), '<div class="stat"><label>Total played</label><b>…</b></div><div class="stat"><label>Games</label><b>…</b></div><div class="stat"><label>Most played</label><b>Reading your games…</b></div>');
    const total = list.reduce((a, g) => a + hoursOf(g), 0), live = list.filter((g) => g.running || (!g.kind && (tracked(g) || {}).running)), top = list.reduce((a, g) => (hoursOf(g) > (a ? hoursOf(a) : 0) ? g : a), null), now = live.length > 0;
    morph(L.querySelector('.gm-sum'), `
      <div class="stat"><label>Total played</label><b class="gold">${hrs(total)}</b></div>
      <div class="stat"><label>Games</label><b>${list.length}</b></div>
      <div class="stat"><label>${now ? 'Playing now' : 'Most played'}</label><b class="${now ? 'live' : ''}">${esc(now ? live.map((g) => g.name).join(', ') : top ? top.name : '—')}</b></div>`);
  }
  // every game once: your Favorites, then the launchers' games that are not among them
  let gsPlat = load('hawkzy-gm-gsplat', 'all'), gsSel = load('hawkzy-gm-gssel', null);
  function everyGame() {
    const pl = ((platData && platData.games) || []).filter((g) => !kit(g)), home = new Map();
    for (const g of pl) { const f = tracked(g); if (f && !home.has(f.id)) home.set(f.id, g.plat); }
    const fav = (data.games || []).map((g) => ({ ...g, _k: String(g.id), _fav: true, _p: g.kind === 'steam' ? 'steam' : g.from || home.get(g.id) || 'own' }));
    return [...fav, ...pl.filter((g) => !tracked(g)).sort((a, b) => a.name.localeCompare(b.name)).map((g) => ({ ...g, _k: `@${g.plat}:${g.id}`, _p: g.plat }))];
  }
  const ofPlat = (l) => (gsPlat === 'all' ? l : gsPlat === 'fav' ? l.filter((g) => g._fav) : l.filter((g) => g._p === gsPlat));
  function renderStatsLeft() {
    if (!platData) loadPlats();
    const all = everyGame(), n = (k) => all.filter((g) => g._p === k).length, pick = L.querySelector('.gm-gplat');
    const opts = [['all', 'All games', all.length], ['fav', 'Favorites', data.games.length], ...PLATS.slice(1).map(([k, t]) => [k, t, n(k)]), ['own', 'Added by yourself', n('own')]].filter(([k, , c]) => c || k === 'all' || k === 'fav' || k === gsPlat);
    const html = opts.map(([k, t, c]) => `<option value="${k}">${esc(t)} (${c})</option>`).join(''); if (pick.dataset.h !== html) { pick.dataset.h = html; pick.innerHTML = html; } pick.value = gsPlat; pick.hidden = false;
    const mine = ofPlat(all), list = sorted(byGenre(mine)), grid = L.querySelector('.gm-grid'); sums(mine);
    L.querySelector('.gm-note').innerHTML = genreBtn() + (platBusy && !platData ? ' <span class="muted-s">Reading games…</span>' : api().demo ? ' <span>Demo games</span>' : '');
    if (gOpen) renderGenreMenu();
    L.querySelector('.gm-sort').value = sortBy; if (mine.length && (gOpen || gPick.length)) lookGenres(mine);
    if (gsSel !== '__prof' && !all.some((g) => g._k === gsSel)) gsSel = null;
    const on = gsSel || (list[0] && list[0]._k);
    morph(grid, list.map((g) => `
      <button class="gm-box ${g._k === on ? 'on' : ''} ${g.running ? 'live' : ''}" data-id="${esc(g._k)}" draggable="${!!g._fav && sortBy === 'mine' && gsPlat === 'fav'}" title="${esc(g.name)}">
        <div class="gm-cover">${coverHTML(g)}<span class="gm-quick" data-quick="${esc(g._k)}" title="Play ${esc(g.name)}">▶</span>${GC() ? GC().mark(g) : ''}</div>
        ${g.running ? '<span class="gm-live">Playing</span>' : ''}
        <div class="gm-cap"><b>${esc(g.name)}</b><span>${g.hours || g._fav || g.plat === 'steam' ? hrs(g.hours) : esc(PLAT_NAME[g._p] || '')}</span></div>
      </button>`).join('') + (list.length ? '' : `<p class="muted-s gm-fgempty">${platBusy && !platData ? 'Reading your games…' : 'No games here'}</p>`) +
      `<button class="gm-box gm-add ${gsSel === '__prof' ? 'on' : ''}" data-id="__prof" title="Your stats by player name: Battlefield, Overwatch, Dota, RuneScape, chess …"><div class="gm-cover"><span class="plus">♛</span><small>Player profiles</small></div></button>` +
      `<button class="gm-box gm-add" data-id="__add" title="Add a game"><div class="gm-cover"><span class="plus">+</span><small>Add game</small></div></button>`);
    wireImgs(grid);
  }
  function renderLeft() {
    if (!L || !L.querySelector('.gm-grid')) return;
    fixPanel();
    renderLibs();
    L.querySelector('.planner').classList.toggle('gm-free-on', panel === 'free');
    L.querySelector('.planner').classList.toggle('gm-sales-on', panel === 'sales');
    L.querySelector('.gm-sort').hidden = panel === 'free' || panel === 'sales' || panel === 'sug' || panel === 'wish' || panel === 'hof' || panel === 'ach' || isGT();
    if (panel !== 'sug' && SG()) SG().leave();
    L.querySelector('.gm-plats').hidden = remote() || ['gstats', 'free', 'sales', 'pair', 'gupd', 'gnotes', 'wish', 'hof', 'ach'].includes(panel);
    L.querySelector('.gm-psort').hidden = true; L.querySelector('.gm-gplat').hidden = true;
    L.querySelector('.gm-sum').hidden = false;
    if (isGT()) return GT().left(panel, L, morph);
    if (panel === 'ach') return AC().left(L, morph);
    if (panel === 'wish') return WL().left(L, morph, coverHTML, wireImgs);
    if (panel === 'hof') return GC().hallLeft(L, morph, coverHTML, wireImgs, findKey, hrs);
    if (panel === 'free') return renderFreeLeft();
    if (panel === 'sales') return renderSalesLeft();
    if (remote()) return renderLeftRemote();
    if (panel === 'gstats') return renderStatsLeft();
    sums(plat === 'fav' ? data.games : plat === 'sug' ? everyGame() : platGames(plat).filter((g) => !kit(g)));      // of the tab you are on
    renderPlatTabs();
    if (panel === 'sug' && SG()) { if (!platData) loadPlats(); const r = SG().left(L, morph); backBtn(L.querySelector('.gm-note'), 'gm-back-l'); return r; }
    if (plat !== 'fav') return renderPlatLeft();
    L.querySelector('.gm-note').innerHTML = genreBtn() + (api().demo ? ' <span>Demo games — your own show in the app</span>' : '');
    if (gOpen) renderGenreMenu();
    L.querySelector('.gm-sort').value = sortBy;
    const grid = L.querySelector('.gm-grid');
    if (data.games.length) lookGenres(data.games);
    morph(grid, sorted(byGenre(data.games)).map((g) => `
      <button class="gm-box ${g.id === sel && panel === 'detail' ? 'on' : ''} ${g.running ? 'live' : ''}" data-id="${g.id}" draggable="${sortBy === 'mine'}" title="${esc(g.name)}">
        <div class="gm-cover">${coverHTML(g)}<span class="gm-quick" data-quick="${g.id}" title="Play ${esc(g.name)}">▶</span>${GC() ? GC().mark(g) : ''}</div>
        ${g.running ? '<span class="gm-live">Playing</span>' : ''}
        <div class="gm-cap"><b>${esc(g.name)}</b><span>${hrs(g.hours)}</span></div>
      </button>`).join('') +
      `<button class="gm-box gm-add ${panel === 'add' ? 'on' : ''}" data-id="__add" title="Add a game"><div class="gm-cover"><span class="plus">+</span><small>Add game</small></div></button>`);
    wireImgs(grid);
  }

  function renderLeftRemote() {
    const pc = pcs.find((p) => p.id === lib) || { name: 'the other PC' };
    const games = shown();
    const total = games.reduce((a, g) => a + (g.hours || 0), 0);
    L.querySelector('.gm-sum').innerHTML = `
      <div class="stat"><label>Streaming from</label><b class="gold">${esc(pc.name)}</b></div>
      <div class="stat"><label>Games there</label><b>${remoteData ? games.length : '—'}</b></div>
      <div class="stat"><label>Played there</label><b>${remoteData ? hrs(total) : '—'}</b></div>`;
    L.querySelector('.gm-note').textContent = remoteBusy ? 'Asking ' + pc.name + '…' : 'Press a game, then Play — it starts there and shows here';
    const grid = L.querySelector('.gm-grid');
    if (remoteErr) { grid.innerHTML = `<div class="gm-off"><b>${esc(pc.name)} didn’t answer</b><small>${esc(remoteErr)}</small><div><button class="chip gm-retry">Try again</button>${pc.wake ? '<button class="chip gm-wake">Wake it</button>' : ''}</div></div>`; return; }
    if (!remoteData) { grid.innerHTML = '<div class="gm-off"><small>Connecting…</small></div>'; return; }
    grid.innerHTML = sorted(games).map((g) => `
      <button class="gm-box ${g.id === sel ? 'on' : ''} ${g.running ? 'live' : ''}" data-id="${esc(g.id)}" title="${esc(g.name)}">
        <div class="gm-cover">${coverHTML(g)}</div>
        ${g.running ? '<span class="gm-live">Running</span>' : ''}
        <div class="gm-cap"><b>${esc(g.name)}</b><span>${hrs(g.hours)}</span></div>
      </button>`).join('') || '<div class="gm-off"><small>No games in the book on that PC yet</small></div>';
    wireImgs(grid);
  }

  function renderRemoteRight(box) {
    const pc = pcs.find((p) => p.id === lib) || { name: 'the other PC' };
    const g = shown().find((x) => x.id === sel);
    if (!g) { box.innerHTML = `<section class="pane grow"><div class="pane-body"><div class="note">${remoteBusy ? 'Asking ' + esc(pc.name) + ' for its games…' : 'Choose a game on the left'}</div></div></section>`; return; }
    box.innerHTML = `
      <section class="pane grow">
        <div class="pane-body">
          <div class="gd-head">
            <div class="gd-cover">${coverHTML(g, true)}</div>
            <div class="gd-info">
              <div class="gd-name ro">${esc(g.name)}</div>
              <div class="gd-tags"><span class="badge">On ${esc(pc.name)}</span>${g.kind === 'steam' ? '<span class="badge">Steam</span>' : ''}${g.running ? '<span class="badge live">Running there</span>' : ''}</div>
              <div class="gd-hours">${hrs(g.hours)}</div>
              <div class="muted-s">played on ${esc(pc.name)}</div>
              <div class="gd-last">Last played: <b>${when(g.lastPlayed)}</b></div>
              <div class="gd-btns"><button class="gold-btn gd-rplay">▶ Play here</button></div>
            </div>
          </div>
          <div class="gd-msg" hidden></div>
          <div class="sub-h">Couch gaming</div>
          <label class="tg-row"><span>Match ${esc(pc.name)}’s screen to this one<small>While you play, ${esc(pc.name)} switches to this screen’s resolution (sharper on a TV, less to send). It switches back when you stop.</small></span><label class="sw ${couch.fit ? 'on' : ''}"><input type="checkbox" class="gd-fit" ${couch.fit ? 'checked' : ''}><i></i></label></label>
          <div class="gd-rows">
            <div class="gd-row"><span>Controller</span><b>${remoteData && remoteData.vigem === false ? 'needs the ViGEmBus driver there' : 'plug it into this PC'}</b></div>
            <div class="gd-row"><span>Stop playing</span><b>Ctrl+Alt+Q</b></div>
            <div class="gd-row"><span>Let go of the mouse</span><b>Esc</b></div>
          </div>
          <p class="tool-note">The game runs on ${esc(pc.name)} and is streamed here with its sound. Your controller, mouse and keyboard work as if they were plugged into ${esc(pc.name)}. Best over a cable or 5 GHz Wi-Fi.</p>
        </div>
      </section>`;
    wireImgs(box);
    box.querySelector('.gd-fit').onchange = (e) => { couch.fit = e.target.checked; save('twb-rm-couch', couch); e.target.parentElement.classList.toggle('on', couch.fit); };
    const playBtn = box.querySelector('.gd-rplay');
    playBtn.onclick = async () => {
      const m = box.querySelector('.gd-msg');
      playBtn.disabled = true; playBtn.textContent = 'Starting…'; m.hidden = true;
      try { await rapi().play(lib, g.id); }
      catch (e) { m.hidden = false; m.textContent = e.message || String(e); }
      playBtn.disabled = false; playBtn.textContent = '▶ Play here';
    };
  }

  async function renderPair(box) {
    box.innerHTML = `
      <section class="pane grow">
        <div class="pane-head"><h3>Stream games from another PC</h3><button class="chip gp-close">Close</button></div>
        <div class="pane-body">
          <p class="gp-lead">Play the games of your main PC on this one — on the couch, on the TV — while the game really runs on the main PC.</p>
          <ol class="gp-steps">
            <li>On the <b>main PC</b>: open chapter IX · Remote and turn on <b>Allow connections</b> (with <b>Couch gaming</b>).</li>
            <li>Here: pick it below (or type its address) and type the code it shows.</li>
          </ol>
          <div class="sub-h">Found on this network</div>
          <ul class="list gp-found"><li class="empty">Looking…</li></ul>
          <div class="frm two">
            <label>Address<input class="gp-ip" spellcheck="false" placeholder="192.168.1.20"></label>
            <label>Its code<input class="gp-code" inputmode="numeric" maxlength="7" placeholder="000 000"></label>
          </div>
          <button class="gold-btn gp-go">Pair</button>
          <div class="gd-msg" hidden></div>
        </div>
      </section>`;
    box.querySelector('.gp-close').onclick = () => { panel = 'detail'; renderLeft(); renderRight(); };
    const ip = box.querySelector('.gp-ip'), code = box.querySelector('.gp-code'), msg = box.querySelector('.gd-msg');
    const say = (t, bad) => { msg.hidden = !t; msg.textContent = t || ''; msg.classList.toggle('bad', !!bad); };
    box.querySelector('.gp-go').onclick = async () => {
      const c = code.value.replace(/\D/g, '');
      if (!ip.value.trim()) return say('Type the main PC’s address, or pick it above', true);
      if (c.length !== 6) return say('Type the 6-digit code shown on the main PC', true);
      say('Pairing…');
      try {
        const st = await rapi().pair({ ip: ip.value.trim(), code: c });
        pcs = (st.known || []).filter((k) => k.games);
        const k = (st.known || [])[0];
        if (k) { lib = k.id; save('hawkzy-gm-lib', lib); }
        panel = 'detail'; remoteData = null; loadRemote(true);
      } catch (e) { say(e.message || String(e), true); }
    };
    const list = await rapi().scan().catch(() => []);
    const ul = box.querySelector('.gp-found'); if (!ul) return;
    const mine = new Set(pcs.map((p) => p.id));
    const others = list.filter((f) => !f.self && !mine.has(f.id));
    ul.innerHTML = others.length ? others.map((f) => `<li><span class="txt">${esc(f.name)}<small>${esc(f.ip)}${f.games ? '' : ' · couch gaming is off there'}</small></span><button class="chip gp-pick" data-ip="${esc(f.ip)}">Choose</button></li>`).join('') : '<li class="empty">No PCs found — is “Allow connections” on there?</li>';
    ul.onclick = (e) => { const b = e.target.closest('.gp-pick'); if (b) { ip.value = b.dataset.ip; code.focus(); say('Now type the code shown on that PC'); } };
  }

  /* ---------- the launchers' tabs ---------- */
  // new covers arrived (looked up in the background for Epic, Battle.net, GOG… games): show them
  if (window.hawkzy && window.hawkzy.games && window.hawkzy.games.onCovers) window.hawkzy.games.onCovers(() => {
    platAt = 0;
    if (L && L.isConnected) { loadPlats(true); refresh(true); }
  });
  async function loadPlats(force) {
    if (platBusy || (!force && platData && Date.now() - platAt < 120000)) return;
    platBusy = true; renderLeft();
    try { platData = await (api().platforms ? api().platforms() : demoApi.platforms()); platAt = Date.now(); } catch { platData = platData || { games: [], launchers: {} }; }
    applyNames();
    platBusy = false; renderLeft(); renderRight();
  }
  // the search through the drives runs in the background; its result is kept, so the page never waits for it
  const scanning = () => !!(scanBusy || (platData && platData.scan && platData.scan.busy));
  let scanBusy = false;
  async function scanPC(force) {
    const a = api(); if (!a.scan || scanBusy) return;
    try { const r = await a.scan(force); scanBusy = !!(r && r.busy); } catch { scanBusy = false; }
    if (L && L.isConnected) renderLeft();
  }
  if (window.hawkzy && window.hawkzy.games && window.hawkzy.games.onScan) window.hawkzy.games.onScan(() => {
    scanBusy = false; platAt = 0;
    if (platData && platData.scan) platData.scan.busy = false;
    if (L && L.isConnected) loadPlats(true);
  });
  // tabs on one line (a tall or small window): the one you are on is always in sight
  function showOn(el) {
    const b = el.querySelector('.chip.on'), k = b && (b.dataset.plat || b.dataset.lib || b.className);
    if (!b || el._on === k) return; el._on = k;
    requestAnimationFrame(() => { if (el.scrollWidth > el.clientWidth + 2) el.scrollLeft = Math.max(0, b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2 - (el.offsetParent === b.offsetParent ? el.offsetLeft : 0)); });
  }
  const platGames = (p) => ((platData && platData.games) || []).filter((g) => g.plat === p);
  function renderPlatTabs() {
    const el = L.querySelector('.gm-plats');
    el.innerHTML = PLATS.filter(([k]) => k === 'fav' || k === 'steam' || FOUND.includes(k) || k === plat || !platData && !MORE.includes(k) || platGames(k).length || !MORE.includes(k) && (platData.launchers || {})[k]).map(([k, n]) => {
      const c = k === 'fav' ? data.games.length : platData ? platGames(k).length : null;
      return `<button class="chip ${plat === k ? 'on' : ''} ${k !== 'fav' && platData && !c ? 'dim' : ''}" data-plat="${k}">${n}${c ? ` <small>${c}</small>` : ''}</button>`;
    }).join('') + (SG() ? `<button class="chip gm-sugtab ${plat === 'sug' ? 'on' : ''}" data-plat="sug" title="Games picked for you from what you play and the genres you like">✦ Suggested games</button>` : '');
    showOn(el);
  }
  function renderPlatLeft() {
    if (!platData) loadPlats();
    // the folders this launcher's games are looked for in (+ choose more)
    const dirs = ((platData && platData.folders) || {})[plat] || [];
    L.querySelector('.gm-note').innerHTML = genreBtn() + `<span class="gm-pfold-w"><button class="chip gm-pfold ${foldOpen ? 'on' : ''}" title="Choose the folders where ${esc(PLAT_NAME[plat])} keeps its games — the book looks in them too">📁 Game folders${dirs.length ? ` <small>${dirs.length}</small>` : ''} ▾</button>
      ${foldOpen ? `<div class="fx-drop gm-pfdrop">${dirs.map((d) => `<div class="gm-pfrow"><span title="${esc(d)}">${esc(d)}</span><button class="gm-pfx" data-pfx="${esc(d)}" title="Stop looking in this folder">×</button></div>`).join('') || `<p class="muted-s">${FOUND.includes(plat) ? 'The book looks through all your drives by itself. Games it missed? Add the folder they are in.' : `The book finds ${esc(PLAT_NAME[plat])}’s own games by itself. Games somewhere else? Add their folder.`}</p>`}
        <hr><button class="gm-pfadd">+ Add a folder…</button></div>` : ''}</span><button class="chip gm-scan" ${scanning() ? 'disabled' : ''} title="Look through every drive for installed games again">${scanning() ? 'Looking through your drives…' : '⟳ Find games'}</button>${FOUND.includes(plat) && platData && platData.scan && platData.scan.hidden ? `<button class="chip gm-unhide" title="Show the games you hid again">Show hidden <small>${platData.scan.hidden}</small></button>` : ''}${platBusy ? ' <span class="muted-s">Reading games…</span>' : ''}`;
    L.querySelector('.gm-sort').hidden = true;
    if (gOpen) renderGenreMenu();
    const ps = L.querySelector('.gm-psort'); ps.hidden = false; ps.value = pSort[plat] || 'az';
    const all = platGames(plat), list = platSorted(byGenre(all)), grid = L.querySelector('.gm-grid'), ln = platData && platData.launchers || {};
    if (all.length) lookGenres(all);
    if (!list.length && all.length) { grid.innerHTML = `<p class="muted-s gm-fgempty">None of your ${esc(PLAT_NAME[plat])} games ${gPick.length > 1 ? 'have these genres' : 'has this genre'}${gBusy ? ' (still looking up genres…)' : ''}. <button class="chip gm-gclear">Show all</button></p>`; return; }
    if (!list.length) {
      grid.innerHTML = `<p class="muted-s gm-fgempty">${!platData ? 'Reading your games…' : FOUND.includes(plat) ? (scanning() ? 'Looking through your drives for games…' : 'No other games found on your drives. Have one the book missed? Add its folder above.') : ln[plat] ? `${PLAT_NAME[plat]} is on this PC, but it has no games installed.` : `${PLAT_NAME[plat]} isn’t installed on this PC (or the book can’t find its games).`}</p>`;
      return;
    }
    if (!platSel[plat] || !list.some((g) => g.id === platSel[plat])) platSel[plat] = list[0].id;
    morph(grid, list.map((g) => `
      <button class="gm-box gm-pg ${g.id === platSel[plat] && panel === 'plat' ? 'on' : ''}" data-pg="${esc(g.id)}" title="${esc(g.name)}">
        <div class="gm-cover">${coverHTML(g)}${g.fav ? '<i class="gm-pgfav" title="In Favorites">★</i>' : ''}<span class="gm-quick" data-pquick="${esc(g.id)}" title="${kit(g) ? 'Open its folder' : `Play ${esc(g.name)}`}">${kit(g) ? '📁' : '▶'}</span>${GC() ? GC().mark(g) : ''}</div>
        <div class="gm-cap"><b>${esc(g.name)}</b><span>${kit(g) ? 'Not installed yet' : g.plat === 'steam' || hoursOf(g) ? hrs(hoursOf(g)) : PLAT_NAME[g.plat]}</span></div>
      </button>`).join(''));
    wireImgs(grid);
  }
  // Play from the Updates tab (any launcher) and a short note that it is starting
  function playOn(p, id) {
    if (p !== 'fav' && PLAT_NAME[p]) { (api().platPlay ? api().platPlay(p, id) : Promise.resolve(true)); const g = platGames(p).find((x) => x.id === id); toastPlay(g ? g.name : 'the game'); }
  }
  function toastPlay(name) {
    const box = document.getElementById('app'); if (!box) return;
    let w = box.querySelector('.hz-toasts'); if (!w) { w = document.createElement('div'); w.className = 'hz-toasts'; box.appendChild(w); }
    const el = document.createElement('div'); el.className = 'hz-toast';
    el.innerHTML = `<span class="nt-ico" style="--c:#7ee0a8">▶</span><div><small>Gaming</small><b>Starting ${esc(name)}…</b></div>`;
    w.appendChild(el); setTimeout(() => el.classList.add('out'), 3500); setTimeout(() => el.remove(), 4100);
  }
  async function platPlay(g) {
    const ok = await (api().platPlay ? api().platPlay(g.plat, g.id) : true);
    platMsg = ok ? `Starting ${g.name}…` : `Couldn’t start it — open ${PLAT_NAME[g.plat]} yourself`; renderRight(); setTimeout(() => { platMsg = ''; }, 6000);
  }
  async function platAddFav(g) {
    try { await api().platFav(g.plat, g.id); g.fav = true; platMsg = `${g.name} is in your Favorites`; await refresh(true); }
    catch (err) { platMsg = String((err && err.message) || err); }
    renderLeft(); renderRight();
  }
  // a game the book found by itself: in another group, or hidden when it is no game at all
  async function pcMove(g, to) {
    try { if (api().pcMove) await api().pcMove(g.id, to); else if (to === 'hidden') platData.games = platData.games.filter((x) => x !== g); else g.plat = to; } catch {}
    if (window.TwbSoft) window.TwbSoft.toast(to === 'hidden' ? `${g.name} is hidden` : `${g.name} moved to ${PLAT_NAME[to]}`);
    if (api().pcMove) await loadPlats(true); else { renderLeft(); renderRight(); }
  }
  // the same game in Favorites (where the book keeps its playtime history)
  const tracked = (g) => (data.games || []).find((x) => (g.plat === 'steam' && x.kind === 'steam' && String(x.appid) === String(g.id)) || x.name.toLowerCase() === String(g.name).toLowerCase());
  function platOpenFav(g) {
    const f = tracked(g);
    plat = 'fav'; save('hawkzy-gm-plat', plat); panel = 'detail'; if (f) { sel = f.id; save('hawkzy-gm-sel', sel); }
    renderLeft(); renderRight();
  }
  // right-click a game on a launcher's tab
  function platMenu(e, g) {
    e.preventDefault();
    document.querySelectorAll('.gm-ctx').forEach((m) => m.remove());
    const m = document.createElement('div');
    m.className = 'fx-menu gm-ctx';
    m.innerHTML = `<button data-a="play">▶ Play</button>${g.fav ? '<button data-a="open">★ Open in Favorites</button>' : '<button data-a="fav">☆ Add to Favorites</button>'}${WL() ? `<button data-a="wish">${WL().onList(g) ? '♥ On your wishlist: alarm…' : '♡ Add to wishlist…'}</button>` : ''}<hr><button data-a="ren">✎ Rename…</button>${GC() ? `<button data-a="hof">♛ ${GC().inHall(g) ? 'Take off the Hall of Fame' : 'Put in the Hall of Fame'}</button>` : ''}${api().uninstall && !kit(g) ? '<button data-a="un">🗑 Uninstall…</button>' : ''}${String(g.id).startsWith('pc:') ? `${g.plat === 'other' ? '' : '<button data-a="other">⇄ Move to Other games</button>'}<button data-a="hidden">⊘ Not a game — hide it</button>` : ''}`;
    document.body.appendChild(m);
    const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1, r = m.getBoundingClientRect();
    m.style.left = Math.min(e.clientX / z, innerWidth / z - r.width / z - 8) + 'px';
    m.style.top = Math.min(e.clientY / z, innerHeight / z - r.height / z - 8) + 'px';
    const off = (ev) => { if (!document.body.contains(m) || !m.contains(ev.target) && ev.type !== 'keydown' || ev.type === 'keydown' && (ev.key === 'Escape' || !m.contains(ev.target))) { m.remove(); document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', off, true); } };
    setTimeout(() => { document.addEventListener('pointerdown', off, true); document.addEventListener('keydown', off, true); });
    m.onclick = (ev) => {
      const a = ev.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'ren') return renameIn(m, g._orig || g.name, g.name, (v) => {
        const k = nameKey(g); if (!v || v === g._orig) delete myNames[k]; else myNames[k] = v;
        save('hawkzy-gm-names', myNames); applyNames(); if (GC()) GC().forget(g); renderLeft(); renderRight();
      });
      m.remove();
      if (a.dataset.a === 'wish') return WL().ask(wishOf(g));
      if (['other', 'hidden'].includes(a.dataset.a)) return pcMove(g, a.dataset.a);
      if (a.dataset.a === 'hof') { GC().toggleHall(g); renderLeft(); renderRight(); return; }
      if (a.dataset.a === 'un') { platSel[plat] = g.id; panel = 'plat'; api().uninstall(g.plat, g.id).then((r) => r, (err) => String((err && err.message) || err)).then((t) => { platMsg = t; renderLeft(); renderRight(); }); return; }
      platSel[plat] = g.id; panel = 'plat'; platMsg = '';
      if (a.dataset.a === 'play') platPlay(g); else if (a.dataset.a === 'fav') platAddFav(g); else platOpenFav(g);
    };
  }
  // the menu turns into a name field: Enter or Save keeps it, "Original" puts the launcher's own name back
  function renameIn(m, orig, now, done) {
    m.classList.add('gm-renm');
    m.innerHTML = `<label class="gm-renl">New name<input class="gm-renin" maxlength="120" spellcheck="false"></label>
      <div class="gm-renb"><button class="gold-btn sm" data-r="ok">Save</button><button class="chip" data-r="orig" title="${esc(orig)}">Original</button><button class="chip" data-r="x">Cancel</button></div>`;
    const inp = m.querySelector('.gm-renin'); inp.value = now; inp.focus(); inp.select();
    const finish = (v) => { m.remove(); if (v !== null) done(v.trim()); };
    m.onclick = (ev) => { const b = ev.target.closest('[data-r]'); if (!b) return; ev.stopPropagation(); finish(b.dataset.r === 'ok' ? inp.value : b.dataset.r === 'orig' ? '' : null); };
    inp.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') finish(inp.value); if (ev.key === 'Escape') finish(null); };
  }
  // the game as the wishlist wants it: by its Steam number when there is one, else by name
  const wishOf = (g) => ({ name: g._orig || g.name, appid: g.plat === 'steam' ? String(g.id) : g.kind === 'steam' && g.appid ? String(g.appid) : '', img: g.coverWeb || '' });
  // the game under the mouse in the other lists: wishlist, free games, suggestions, Hall of Fame, updates and patch notes
  function gameAt(e) {
    const q = (s) => e.target.closest(s), name = (el) => ((el.querySelector('.gm-cap b, b') || {}).textContent || el.title || '').trim();
    const wl = q('[data-wl]'); if (wl) return WL().get(wl.dataset.wl);
    const fg = q('[data-fg]'); if (fg) { const g = (FG() ? FG().list() : []).find((x) => String(x.id) === fg.dataset.fg); return g && { name: g.title.replace(/\s*\((epic|steam|gog|itch)[^)]*\)|\s+(key )?giveaway$|\s+[-—–]\s+free (weekend|to keep).*$/gi, '').trim(), img: g.img || '', until: fgWhen(g.end), untilWhat: `Free in ${g.store || 'the store'}` }; }
    const sg = q('[data-sg]'); if (sg) return { name: sg.title || name(sg), appid: sg.dataset.sg };
    const hf = q('[data-hof]'); if (hf) return { name: hf.title || name(hf), appid: hf.dataset.hof.startsWith('s:') ? hf.dataset.hof.slice(2) : '' };
    const gt = q('[data-gusel], [data-gnsel]'); if (gt) { const [p, ...id] = (gt.dataset.gusel || gt.dataset.gnsel).split(':'); return { name: name(gt), appid: p === 'steam' ? id.join(':') : '' }; }
    return null;
  }
  function wishMenu(e, g) {
    e.preventDefault();
    document.querySelectorAll('.gm-ctx').forEach((m) => m.remove());
    const m = document.createElement('div'), on = WL().onList(g); m.className = 'fx-menu gm-ctx';
    m.innerHTML = `<button data-a="ask">${on ? '⏰ Alarm…' : '♡ Add to wishlist…'}</button>${on ? '<button data-a="off">✕ Remove from wishlist</button>' : ''}`;
    document.body.appendChild(m);
    const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1, r = m.getBoundingClientRect();
    m.style.left = Math.min(e.clientX / z, innerWidth / z - r.width / z - 8) + 'px'; m.style.top = Math.min(e.clientY / z, innerHeight / z - r.height / z - 8) + 'px';
    const off = (ev) => { if (ev.type === 'keydown' ? ev.key === 'Escape' : !m.contains(ev.target)) done(); }, done = () => { m.remove(); document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', off, true); };
    document.addEventListener('pointerdown', off, true); document.addEventListener('keydown', off, true);
    m.onclick = (ev) => { const a = ev.target.closest('[data-a]'); if (!a) return; done(); if (a.dataset.a === 'ask') WL().ask(g); else WL().drop(on); };
  }
  // right-click a game in Favorites: play or rename it
  function favMenu(e, g) {
    e.preventDefault();
    document.querySelectorAll('.gm-ctx').forEach((m) => m.remove());
    const m = document.createElement('div');
    m.className = 'fx-menu gm-ctx';
    m.innerHTML = '<button data-a="play">▶ Play</button>' + `${WL() ? `<button data-a="wish">${WL().onList(g) ? '♥ On your wishlist: alarm…' : '♡ Add to wishlist…'}</button>` : ''}` + '<button data-a="ren">✎ Rename…</button>' + (GC() ? `<button data-a="hof">♛ ${GC().inHall(g) ? 'Take off the Hall of Fame' : 'Put in the Hall of Fame'}</button>` : '');
    document.body.appendChild(m);
    const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1, r = m.getBoundingClientRect();
    m.style.left = Math.min(e.clientX / z, innerWidth / z - r.width / z - 8) + 'px';
    m.style.top = Math.min(e.clientY / z, innerHeight / z - r.height / z - 8) + 'px';
    const off = (ev) => { if (!document.body.contains(m)) return cleanup(); if (!m.contains(ev.target) || (ev.type === 'keydown' && ev.key === 'Escape')) { m.remove(); cleanup(); } };
    const cleanup = () => { document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', off, true); };
    setTimeout(() => { document.addEventListener('pointerdown', off, true); document.addEventListener('keydown', off, true); });
    m.onclick = (ev) => {
      const a = ev.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'wish') { m.remove(); cleanup(); return WL().ask(wishOf(g)); }
      if (a.dataset.a === 'hof') { m.remove(); cleanup(); GC().toggleHall(g); renderLeft(); renderRight(); return; }
      if (a.dataset.a === 'play') { m.remove(); cleanup(); api().launch(g.id); toastPlay(g.name); return; }
      renameIn(m, g.name, g.name, async (v) => { cleanup(); if (v && v !== g.name) { if (GC()) GC().renamed(g, v); await api().update(g.id, { name: v }); refresh(true); } });
    };
  }
  const sessionsHTML = (g) => (g.sessions || []).slice(0, 12).map((s) => `<li><span class="txt">${new Date(s.start).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · ${new Date(s.start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span><span class="badge">${dur(s.end - s.start)}</span></li>`).join('') || '<li class="empty">Sessions show up here once the book has seen you play</li>';
  // the launchers behind the games: running or not, and kept in the background
  let lnState = null, lnAt = 0;
  function askLaunchers(force) {
    if (!api().launchers || (!force && Date.now() - lnAt < 8000)) return;
    lnAt = Date.now();
    api().launchers().then((s) => { const same = JSON.stringify(s) === JSON.stringify(lnState); lnState = s; if (!same && panel === 'plat' && L && L.isConnected) renderRight(); }).catch(() => {});
  }
  function launcherLine(g) {
    askLaunchers();
    const s = lnState && lnState.list.find((x) => x.plat === g.plat); if (!s) return '';
    return `<div class="gm-lnch"><span class="${s.running ? 'on' : ''}"><i></i>${esc(s.name)} ${s.running ? (s.open ? 'is open' : 'runs in the background') : 'is not running'}</span>
      ${!s.running ? '<button class="chip sm" data-ln="start">Start it in the background</button>' : s.open ? '<button class="chip sm" data-ln="down">Minimize it</button>' : '<button class="chip sm" data-ln="show" title="Only needed to sign in or to buy something">Show it</button>'}
      <label title="When you press Play or Update here, the launcher’s own window goes to the taskbar instead of in front of you. A sign-in window always shows."><input type="checkbox" data-lnq ${lnState.quiet ? 'checked' : ''}> Keep launchers minimized</label></div>`;
  }
  // a download with a crack next to it that was never installed
  const kit = (g) => /^not installed yet/.test(g.why || '');
  function renderPlatRight(box) {
    const g = platGames(plat).find((x) => x.id === platSel[plat]), f = g && tracked(g);
    if (!g) { box.innerHTML = `<section class="pane grow"><div class="pane-head"><h3>${esc(PLAT_NAME[plat])}</h3></div><div class="pane-body"><p class="muted-s">Pick a game on the left page.</p></div></section>`; return; }
    morph(box, `<section class="pane grow gm-pgpane"><div class="pane-head"><h3>${esc(g.name)}</h3><i class="gm-pgplat">${esc(PLAT_NAME[g.plat])}</i></div>
      <div class="pane-body">
        <div class="gm-pghero"><div class="gm-cover">${coverHTML(g, true)}</div>
          <dl class="gm-fgdl"><dt>${FOUND.includes(g.plat) ? 'Group' : 'Launcher'}</dt><dd>${esc(PLAT_NAME[g.plat])}</dd>
            ${g.why ? `<dt>Good to know</dt><dd>${esc(g.why[0].toUpperCase() + g.why.slice(1))}</dd>` : ''}${g.dir && g.plat !== 'steam' ? `<dt>Folder</dt><dd class="gm-pgdir" title="${esc(g.dir)}">${esc(g.dir)}</dd>` : ''}
            ${g.plat === 'steam' ? `<dt>Played</dt><dd>${hrs(g.hours)}</dd><dt>Last played</dt><dd>${when(g.lastPlayed)}</dd>` : `<dt>Played</dt><dd>${g.fav ? 'Counted in Favorites' : 'Add it to Favorites and the book counts your hours'}</dd>`}
            <dt>Favorites</dt><dd>${g.fav ? '<b class="gold">★ In your Favorites</b>' : 'Not yet'}</dd></dl></div>
        <div class="gm-fgbtns"><button class="gold-btn gm-pgplay">${kit(g) ? 'Open its folder' : '▶ Play'}</button>
          ${g.fav ? `<button class="chip gm-pgopen">Open in Favorites</button>` : '<button class="chip gm-pgfav">☆ Add to Favorites</button>'}${String(g.id).startsWith('pc:') ? `${g.plat === 'other' ? '' : '<button class="chip gm-pgmove" data-to="other">Move to Other games</button>'}<button class="chip gm-pgmove" data-to="hidden" title="Not a game? Take it off the list — nothing is deleted from the PC">Hide</button>` : ''}</div>
        <p class="muted-s gm-how">${FOUND.includes(g.plat) ? 'Play starts the game’s own program' : g.lost ? 'Epic has no record of this copy any more, so Play starts the game’s own program and has Epic ready in the background. If the game asks for Epic, install it there in the same folder: Epic finds the files and only checks them.' : 'Play starts the game through'}${FOUND.includes(g.plat) ? '.' : g.lost ? '' : ` ${esc(PLAT_NAME[g.plat])}, which stays in the background.`}</p>
        ${platMsg ? `<p class="muted-s gm-fgmsg">${esc(platMsg)}</p>` : ''}
        ${launcherLine(g)}
        ${GC() ? GC().html(g) : ''}
        <div class="sub-h">Playtime history</div>
        ${f ? `<div class="gd-stats" data-keep="${esc(f.id)}"><div class="note">Counting…</div></div>
        <div class="sub-h">Recent sessions</div>
        <ul class="list gd-sessions">${sessionsHTML(f)}</ul>`
        : `<div class="note">${g.plat === 'steam' ? `Steam keeps only the total (${hrs(g.hours)}). ` : ''}Add it to Favorites and the book keeps its history from now on: hours per day, sessions, streaks and when you play.</div>`}
      </div></section>`);
    wireImgs(box);
    if (f) renderStats(box, f, true);
  }

  // Suggested games: always a way back to where you were before (the launcher or Favorites you came from)
  let prevPlat = load('hawkzy-gm-prevplat', 'fav');
  const backName = () => prevPlat === 'fav' ? 'Favorites' : PLAT_NAME[prevPlat] || 'your games';
  function backBtn(host, cls) {
    if (!host) return;
    let b = host.querySelector('.gm-back');
    if (!b) { b = document.createElement('button'); b.className = `chip gm-back ${cls}`; b.dataset.gmback = '1'; host.prepend(b); }
    b.textContent = `← Back to ${backName()}`; b.title = `Leave Suggested games and go back to ${backName()}`;
  }
  function goBack() {
    plat = prevPlat && prevPlat !== 'sug' ? prevPlat : 'fav'; save('hawkzy-gm-plat', plat); platMsg = '';
    panel = plat === 'fav' ? 'detail' : 'plat'; if (plat !== 'fav') loadPlats();
    renderLeft(); renderRight();
  }
  function renderRight() {
    if (!R || !R.querySelector('.gm-right')) return;
    const box = R.querySelector('.gm-right');
    fixPanel(); keepPanel();
    if (panel === 'sug' && !remote() && SG()) { const r = SG().right(box); backBtn(box, 'gm-back-r'); return r; }
    if (panel === 'plat' && !remote()) return renderPlatRight(box);
    if (panel === 'pair') return renderPair(box);
    if (isGT()) return GT().right(panel, box);
    if (panel === 'ach') return AC().right(box, morph);
    if (panel === 'wish') return WL().right(box, morph, coverHTML, wireImgs);
    if (panel === 'hof') return GC().hallRight(box, morph, coverHTML, wireImgs, findKey, hrs);
    if (panel === 'free') return renderFreeRight(box);
    if (panel === 'sales') return renderSalesRight(box);
    if (panel === 'gstats' && !remote()) return renderGameStats(box);
    if (remote()) return renderRemoteRight(box);
    if (panel === 'add' || !data.games.length) return renderAdd(box);
    const g = data.games.find((x) => x.id === sel) || data.games[0];
    sel = g.id; save('hawkzy-gm-sel', sel);
    const steam = g.kind === 'steam';
    // the same game again (the 10-second refresh): change only what changed
    const again = box.querySelector(`.gd-head[data-id="${CSS.escape(g.id)}"]`);
    (again ? (h) => morph(box, h) : (h) => { box.innerHTML = h; })(`
      <section class="pane grow">
        <div class="pane-body">
          <div class="gd-head" data-id="${esc(g.id)}">
            <div class="gd-cover">${coverHTML(g, true)}</div>
            <div class="gd-info">
              <input class="gd-name" value="${esc(g.name)}" title="Click to rename">
              <div class="gd-tags"><span class="badge">${steam ? 'Steam' : 'Program'}</span>${g.running ? '<span class="badge live">Playing now</span>' : ''}</div>
              <div class="gd-hours">${hrs(g.hours)}</div>
              <div class="muted-s">played in total</div>
              <div class="gd-last">Last played: <b>${when(g.lastPlayed)}</b></div>
              <div class="gd-btns">
                <button class="gold-btn gd-launch">▶ Play</button>
                <button class="chip gd-cover-btn">Change cover</button>
              </div>
            </div>
          </div>
          <div class="seg gd-tabs"><button class="chip ${tab === 'stats' ? 'on' : ''}" data-tab="stats">Stats</button><button class="chip ${tab === 'details' ? 'on' : ''}" data-tab="details">Hours &amp; settings</button>${GC() ? `<button class="chip ${tab === 'about' ? 'on' : ''}" data-tab="about">About the game</button>` : ''}</div>
          <div class="gd-about" ${tab === 'about' ? '' : 'hidden'}>${GC() && tab === 'about' ? GC().html(g) : ''}</div>
          ${GC() && tab !== 'about' ? `<div class="gd-mini">${GC().strip(g)}</div>` : ''}
          <div class="gd-stats" data-keep="${esc(g.id)}" ${tab === 'stats' ? '' : 'hidden'}><div class="note">Counting…</div></div>
          <div class="gd-details" ${tab === 'details' ? '' : 'hidden'}>
          <div class="sub-h">Where the hours come from</div>
          <div class="gd-rows">
            ${steam ? `<div class="gd-row"><span>Steam playtime</span><b>${hrs(g.steamHours)}</b></div>` : ''}
            ${!steam || g.procName ? `<div class="gd-row"><span>Counted by The Windows Book${g.procName ? ` <small>(${esc(g.procName)})</small>` : ''}</span><b>${hrs(g.trackedHours)}</b></div>` : ''}
            ${g.preBookHours > 0 ? `<div class="gd-row"><span>Before the book <small>(found in ${esc(g.preBookFrom || 'the game’s own files')})</small></span><b>${hrs(g.preBookHours)}</b></div>` : ''}
            <div class="gd-row"><span>Hours from before <small>(type your own)</small></span><input class="gd-manual" inputmode="decimal" value="${g.manualHours || ''}" placeholder="0"></div>
          </div>
          <div class="note">${steam ? 'Steam hours are read from Steam on this PC and update after you quit the game.' : 'The Windows Book counts time while this program runs — it needs to be open (minimised is fine).'}</div>
          <div class="sub-h">Recent sessions</div>
          <ul class="list gd-sessions">${sessionsHTML(g)}</ul>
          </div>
        </div>
        <div class="ar-foot">
          ${steam && !g.procName ? '<button class="chip gd-exe" title="Also count time when this .exe runs">Track .exe too</button>' : '<span></span>'}
          <button class="chip gd-remove">Remove</button>
        </div>
      </section>`);
    wireImgs(box);
    box.querySelector('.gd-tabs').onclick = (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      tab = b.dataset.tab; save('hawkzy-gm-tab', tab);
      if (GC()) { renderRight(); return; }
      box.querySelectorAll('.gd-tabs .chip').forEach((x) => x.classList.toggle('on', x === b));
      box.querySelector('.gd-stats').hidden = tab !== 'stats'; box.querySelector('.gd-details').hidden = tab !== 'details';
      if (tab === 'stats') renderStats(box, g);
    };
    if (tab === 'stats') renderStats(box, g);
    const name = box.querySelector('.gd-name');
    name.onchange = async () => { if (GC()) GC().renamed(g, name.value.trim() || g.name); await api().update(g.id, { name: name.value.trim() || g.name }); refresh(); };
    const man = box.querySelector('.gd-manual');
    man.onchange = async () => { await api().update(g.id, { manualHours: Math.max(0, parseFloat(man.value.replace(',', '.')) || 0) }); refresh(); };
    box.querySelector('.gd-launch').onclick = () => api().launch(g.id);
    box.querySelector('.gd-cover-btn').onclick = () => R.querySelector('.gm-file').click();
    const exeBtn = box.querySelector('.gd-exe'); if (exeBtn) exeBtn.onclick = async () => { if (await api().setExe(g.id)) refresh(); };
    const rm = box.querySelector('.gd-remove');
    rm.onclick = async () => {
      if (!rm.classList.contains('armed')) { rm.classList.add('armed'); rm.textContent = 'Sure?'; setTimeout(() => { rm.classList.remove('armed'); rm.textContent = 'Remove'; }, 2500); return; }
      await api().remove(g.id); sel = null; refresh();
    };
  }

  /* ---------- the game's stats (adapts to what the book knows about each game) ---------- */
  const bytes = (b) => (b >= 1e12 ? (b / 1e12).toFixed(2) + ' TB' : b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : b ? Math.round(b / 1e3) + ' KB' : '—');
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  function bars(vals, labels, tips, cls) {
    const max = Math.max(...vals, 0);
    return `<div class="gs-bars ${cls || ''}">${vals.map((v, i) => `<div class="gs-col" data-tip="${esc(tips[i])}"><i style="height:${max ? Math.max(v > 0 ? 3 : 0, v / max * 100) : 0}%"></i>${labels[i] ? `<small>${esc(labels[i])}</small>` : ''}</div>`).join('')}</div>`;
  }
  async function renderStats(box, g, offSel) {
    const el = box.querySelector('.gd-stats'); if (!el) return;
    let st = statsCache[g.id];
    if (!st || Date.now() - st.at > 60000) {
      if (!st) el.innerHTML = '<div class="note">Counting…</div>';
      try { st = { ...(await (api().stats ? api().stats(g.id) : demoStats(g))), at: Date.now() }; statsCache[g.id] = st; } catch { el.innerHTML = '<div class="note">Couldn’t read the stats</div>'; return; }
      if (!st || !st.id) { el.innerHTML = '<div class="note">No stats yet</div>'; return; }
    }
    if (!el.isConnected || (!offSel && sel !== g.id)) return;
    if (el.dataset.drawn === g.id + '|' + st.at) return;          // nothing new since it was drawn
    el.dataset.drawn = g.id + '|' + st.at;
    const ses = st.sessions || {}, any = (st.days || []).some((d) => d.h > 0);
    const tile = (label, val, sub) => `<div class="stat"><label>${label}</label><b>${val}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
    const days = st.days || [];
    morph(el, `
      <div class="gs-tiles">
        ${tile('This week', hrs(st.week))}
        ${tile('Last 30 days', hrs(st.month))}
        ${st.steam2wk != null ? tile('Steam · 2 weeks', hrs(st.steam2wk)) : tile('Sessions', ses.count || 0)}
        ${tile('Average session', ses.avgMin ? dur(ses.avgMin * 60000) : '—')}
        ${tile('Longest session', ses.longest ? dur(ses.longest.min * 60000) : '—', ses.longest ? new Date(ses.longest.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')}
        ${tile('Streak', st.streak ? st.streak + (st.streak === 1 ? ' day' : ' days') : '—', st.bestStreak ? 'best ' + st.bestStreak + ' days' : '')}
        ${tile('Rank', st.rank ? '#' + st.rank + ' of ' + st.of : '—', st.share ? st.share + '% of all your play' : '')}
        ${tile('First seen', st.firstSession ? when(st.firstSession) : st.added ? when(st.added) : '—', st.firstSession ? 'first counted session' : 'added to the book')}
      </div>
      <div class="sub-h">Last 30 days</div>
      ${any ? bars(days.map((d) => d.h), days.map((d, i) => (i % 5 === 4 || i === days.length - 1 ? new Date(d.d).getDate() + '.' : '')), days.map((d) => `${new Date(d.d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}: ${hrs(d.h)}`), 'month')
        : `<div class="note">${g.kind === 'steam' && !g.procName ? 'Day-by-day play shows up as the book sees you play (Steam only gives totals).' : 'Day-by-day play shows up as the book sees you play.'}</div>`}
      ${(ses.count || 0) >= 3 ? `
      <div class="gs-two">
        <div><div class="sub-h">By weekday</div>${bars(st.weekday, DAYS, st.weekday.map((h, i) => DAYS[i] + ': ' + hrs(h)), 'week')}</div>
        <div><div class="sub-h">Time of day</div>${bars(st.hourOfDay, st.hourOfDay.map((_, i) => (i % 6 === 0 ? String(i).padStart(2, '0') : '')), st.hourOfDay.map((h, i) => `${String(i).padStart(2, '0')}:00–${String((i + 1) % 24).padStart(2, '0')}:00: ${hrs(h)}`), 'hours')}</div>
      </div>` : ''}
      <div class="sub-h">On this PC</div>
      <div class="gd-rows">
        ${st.disk && st.disk.folder ? `<div class="gd-row"><span>Size on disk${st.disk.partial ? ' <small>(at least)</small>' : ''}</span><b>${bytes(st.disk.bytes)}</b></div>
        <div class="gd-row"><span class="gs-path" title="${esc(st.disk.folder)}">${esc(st.disk.folder)}</span><span class="gs-fbtns"><button class="chip gs-folder">Open folder</button>${g.kind !== 'steam' ? '<button class="chip gs-setfolder" title="Not the whole game? Choose its main folder">Change</button>' : ''}</span></div>` : `<div class="gd-row"><span>Game folder</span>${g.kind !== 'steam' ? '<button class="chip gs-setfolder">Choose folder</button>' : '<b>unknown</b>'}</div>`}
        ${st.disk && st.disk.updated ? `<div class="gd-row"><span>Last updated by Steam</span><b>${when(st.disk.updated)}</b></div>` : ''}
        ${st.disk && st.disk.build ? `<div class="gd-row"><span>Build</span><b>${esc(st.disk.build)}</b></div>` : ''}
      </div>`);
    const f = el.querySelector('.gs-folder'); if (f) f.onclick = () => api().openFolder && api().openFolder(g.id);
    const sf = el.querySelector('.gs-setfolder'); if (sf) sf.onclick = async () => { try { if (await api().setFolder(g.id)) { delete statsCache[g.id]; refresh(); } } catch (e) { sf.textContent = String(e.message || e); } };
    // hover: the value of each bar
    el.querySelectorAll('.gs-bars:not([data-wired])').forEach((b) => {
      b.dataset.wired = '1';
      let tip = null;
      b.addEventListener('mousemove', (e) => {
        const c = e.target.closest('.gs-col'); if (!c) { if (tip) tip.hidden = true; return; }
        if (!tip) { tip = document.createElement('div'); tip.className = 'gs-tip'; b.appendChild(tip); }
        tip.hidden = false; tip.textContent = c.dataset.tip;
        const r = b.getBoundingClientRect(), cr = c.getBoundingClientRect();
        tip.style.left = Math.min(r.width - 10, Math.max(10, cr.left - r.left + cr.width / 2)) + 'px';
        b.querySelectorAll('.gs-col.hl').forEach((x) => x.classList.remove('hl')); c.classList.add('hl');
      });
      b.addEventListener('mouseleave', () => { if (tip) tip.hidden = true; b.querySelectorAll('.gs-col.hl').forEach((x) => x.classList.remove('hl')); });
    });
  }
  /* ---------- the stats the game itself keeps on this PC (Steam, Star Citizen logs, WoW characters …) ---------- */
  const extraCache = {};
  async function gameStats(el, g, fresh) {
    if (!el) return;
    const page = el.closest('.gx-page');
    const info = (x) => { const w = page && page.querySelector('.gx-when'); if (w) w.textContent = x; };
    const draw = (x) => {
      if (!el.isConnected || gsSel !== g._k) return;
      const secs = (x && x.sections) || [];
      const html = secs.length ? secs.map((sct) => `
        <div class="sub-h">${esc(sct.title)}</div>
        ${(sct.tiles || []).length ? `<div class="gs-tiles">${sct.tiles.map((t) => `<div class="stat"><label>${esc(t[0])}</label><b title="${esc(t[1])}">${esc(t[1])}</b>${t[2] ? `<small title="${esc(t[2])}">${esc(t[2])}</small>` : ''}</div>`).join('')}</div>` : ''}
        ${(sct.lists || []).map((l) => `<div class="gs-lt">${esc(l.title)}</div><ul class="list gs-list">${l.items.map((it) => `<li><span class="txt">${esc(it[0])}</span>${it[1] !== '' && it[1] != null ? `<span class="badge">${esc(typeof it[1] === 'number' ? it[1].toLocaleString('en-GB') : it[1])}</span>` : ''}</li>`).join('')}</ul>`).join('')}
        ${sct.note ? `<div class="note">${esc(sct.note)}</div>` : ''}`).join('')
        : `<div class="note">${x ? 'This game keeps no stats on this PC, and its servers don’t share them without a sign-in. The hours are counted by the book.' : 'Couldn’t read the game’s stats.'}</div>`;
      morph(el, html);
      if (x && x.at) info(`Checked ${when(x.at)}${x.source ? ' · from ' + x.source : ''}${x.online ? ' and its servers' : ''} · checked again each time you close the game`);
    };
    const c = extraCache[g._k];
    const stale = !c || fresh || (g.statsAt && c.v && c.v.at && g.statsAt > c.v.at);
    if (c) draw(c.v);
    if (!stale) return;
    if (!c) morph(el, '<div class="note">Looking for this game’s stats on this PC and its servers… (the first time can take a little while)</div>');
    info(fresh ? 'Checking again…' : 'Checking…');
    let v = null;
    try { v = api().extra ? await api().extra(g._k, !!fresh) : demoExtra(g); } catch { v = null; }
    extraCache[g._k] = { v, at: Date.now() };
    draw(v);
  }
  function renderGameStats(box) {
    if (gsSel === '__prof' && window.TwbProf) { if (!box.querySelector('.pf-page')) window.TwbProf.page(box); return; }
    const all = sorted(byGenre(ofPlat(everyGame())));
    if (!all.length) { box.innerHTML = '<section class="pane grow"><div class="pane-body"><div class="note">No games here yet. The games of your launchers and the ones you add on the This PC tab show their stats here by themselves.</div></div></section>'; return; }
    const g = all.find((x) => x._k === gsSel) || everyGame().find((x) => x._k === gsSel) || all[0];
    gsSel = g._k;
    const html = `
      <section class="pane grow gx-page" data-id="${esc(g._k)}">
        <div class="pane-body">
          <div class="gx-head">
            <div class="gx-cover">${coverHTML(g)}</div>
            <div class="gx-info">
              <div class="sub-h">Game stats${PLAT_NAME[g._p] ? ` · ${esc(PLAT_NAME[g._p])}` : ''}</div>
              <h3 class="gx-name">${esc(g.name)}</h3>
              <div class="gx-hours">${g._fav || g.hours ? `<b>${hrs(g.hours)}</b> played` : 'Add it to Favorites on This PC and the book counts your hours'}${g.preBookHours > 0 ? ` · ${hrs(g.preBookHours)} of it before the book` : ''}</div>
              <div class="muted-s gx-when"></div>
            </div>
            <button class="chip gx-again" title="Read the game’s files and servers again now">Check again</button>
          </div>
          <div class="gs-prof" data-keep="p${esc(g._k)}"></div>
          <div class="gs-game" data-keep="${esc(g._k)}"></div>
        </div>
      </section>`;
    if (box.querySelector(`.gx-page[data-id="${CSS.escape(g._k)}"]`)) morph(box, html); else box.innerHTML = html;
    wireImgs(box);
    const el = box.querySelector('.gs-game');
    const pf = box.querySelector('.gs-prof'); if (window.TwbProf && pf && !pf.firstChild) window.TwbProf.under(pf, g.name);
    box.querySelector('.gx-again').onclick = () => gameStats(el, g, true);
    gameStats(el, g, false);
  }
  function demoExtra(g) {
    return { at: Date.now(), source: 'Steam (demo)', sections: [{ title: 'From Steam', tiles: [['Achievements', '12 of 30', '40%'], ['Latest achievement', 'First steps', '02 Dec 2026']],
      lists: [{ title: 'The game’s own counters', items: [['Enemies defeated', 1234], ['Distance travelled', 87.5]] }], note: 'Demo numbers — your own show in the app.' }] };
  }

  // a browser preview has no app core: made-up numbers, clearly from the demo games
  function demoStats(g) {
    const r = (n) => Math.abs(Math.sin(n * 9.7 + g.name.length)) ;
    const days = Array.from({ length: 30 }, (_, i) => ({ d: new Date(Date.now() - (29 - i) * 864e5).toISOString().slice(0, 10), h: r(i) > .45 ? +(r(i + 3) * 4).toFixed(1) : 0 }));
    return { id: g.id, week: 9.5, month: 31.2, steam2wk: g.kind === 'steam' ? 6.1 : null, sessions: { count: 24, avgMin: 96, longest: { start: Date.now() - 6 * 864e5, min: 312 } },
      streak: 3, bestStreak: 9, rank: 2, of: 5, share: 21.4, firstSession: Date.now() - 80 * 864e5, days,
      weekday: [1, 2, 1.5, 3, 4, 9, 7].map((x) => x * r(2)), hourOfDay: Array.from({ length: 24 }, (_, i) => (i > 17 || i < 1 ? 3 * r(i) : i > 12 ? r(i) : 0)), disk: { folder: 'C:\\Games\\' + g.name, bytes: 74e9 } };
  }

  async function renderAdd(box) {
    box.innerHTML = `
      <section class="pane grow">
        <div class="pane-head"><h3>Add a game</h3>${data.games.length ? '<button class="chip ga-cancel">Close</button>' : ''}</div>
        <div class="pane-body">
          <div class="ga-opt">
            <div><b>A game on Steam</b><small>Hours and cover come straight from Steam on this PC.</small></div>
          </div>
          <input class="ga-filter" placeholder="Search your Steam games…">
          <div class="ga-steam"><div class="note">Looking for Steam games…</div></div>
          <div class="ga-opt other">
            <div><b>Any other game</b><small>Epic, Battle.net, Riot, Star Citizen… Choose the folder the game is installed in — the book finds its program by itself and counts the hours while it runs.</small></div>
            <span class="ga-btns"><button class="gold-btn ga-folder">Choose game folder</button><button class="chip ga-exe" title="Or pick the game's .exe yourself">Choose .exe</button></span>
          </div>
          <div class="rm-msg bad ga-msg" hidden></div>
        </div>
      </section>`;
    const c = box.querySelector('.ga-cancel'); if (c) c.onclick = () => { panel = 'detail'; renderLeft(); renderRight(); };
    const added = (id) => { if (id) { sel = id; panel = 'detail'; refresh(); } };
    const fail = (e) => { const m = box.querySelector('.ga-msg'); m.textContent = String((e && e.message) || e); m.hidden = false; };
    box.querySelector('.ga-exe').onclick = () => api().addExe().then(added, fail);
    box.querySelector('.ga-folder').onclick = () => api().addFolder().then(added, fail);
    const f = box.querySelector('.ga-filter'); f.value = steamFilter;
    f.oninput = () => { steamFilter = f.value; renderSteam(box); };
    if (!steamList) { try { steamList = await api().steamList(); } catch { steamList = []; } }
    renderSteam(box);
  }
  function renderSteam(box) {
    const el = box.querySelector('.ga-steam'); if (!el) return;
    const q = steamFilter.toLowerCase();
    const list = (steamList || []).filter((s) => !q || s.name.toLowerCase().includes(q));
    el.innerHTML = !data.steam && !(steamList || []).length ? '<div class="note">Steam was not found on this PC.</div>'
      : !list.length ? '<div class="note">No more Steam games to add.</div>'
      : list.map((s) => `<div class="ga-row" data-a="${esc(s.appid)}" data-n="${esc(s.name)}"><span class="txt">${esc(s.name)}</span><span class="muted-s">${hrs(s.hours)}</span><button class="add" title="Add">+</button></div>`).join('');
    el.onclick = async (e) => {
      const row = e.target.closest('.ga-row'); if (!row || !e.target.classList.contains('add')) return;
      const id = await api().addSteam(row.dataset.a, row.dataset.n);
      steamList = steamList.filter((s) => s.appid !== row.dataset.a);
      if (id) sel = id;
      await refresh(true);
    };
  }

  /* ---------- Free games (GamerPower list, checked in the background by freegames.js) ---------- */
  const FG = () => window.TwbFree;
  const freeNew = () => (FG() ? FG().unseenFree() : 0);
  const salesNew = () => (FG() ? FG().unseenSales() : 0);
  let fgMsg = '';
  let fgSel = load('hawkzy-gm-fgsel', null), fgShow = load('hawkzy-gm-fgshow', 'all'), fgStore = load('hawkzy-gm-fgstore', ''), fgNewIds = null;
  const fgStores = (all) => { const c = {}; all.forEach((g) => { c[g.store || 'Other'] = (c[g.store || 'Other'] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
  const fgWhen = (s) => { const t = Date.parse(String(s || '').replace(' ', 'T')); return isNaN(t) ? 0 : t; };
  function fgLeft(g) {
    const t = fgWhen(g.end); if (!t) return '';
    const h = (t - Date.now()) / 36e5;
    return h < 1 ? 'ends within the hour' : h < 48 ? `ends in ${Math.round(h)} h` : `ends in ${Math.round(h / 24)} days`;
  }
  function fgList() {
    const l = FG() ? FG().list() : [];
    return l.filter((g) => (fgShow === 'all' || g.kind === fgShow) && (!fgStore || (g.store || 'Other') === fgStore));
  }
  const stIco = (store, cls) => (window.TwbStores ? window.TwbStores.icon(store, cls) : '');
  // the game's own box cover; without one, its picture whole on a soft copy of itself, so every card has the same shape
  function fgCover(g) {
    const pic = g.thumb || g.img;
    return g.cover ? `<img class="gm-fgcov" data-id="${esc(g.id)}" src="${esc(g.cover)}" alt="" loading="lazy" draggable="false">`
      : pic ? `<img class="gm-fgsoft" src="${esc(pic)}" alt="" loading="lazy" draggable="false"><img class="gm-fgwide" src="${esc(pic)}" alt="" loading="lazy" draggable="false"><span class="gm-fgname">${esc(g.title)}</span>`
        : `<div class="gm-ph"><svg class="gm-emb"><use href="#emblem"/></svg><span>${esc(g.title)}</span></div>`;
  }
  function renderFreeLeft() {
    const all = FG() ? FG().list() : [], l = fgList(), st = FG() ? FG().state() : {};
    const keep = all.filter((g) => g.kind === 'keep'), worth = keep.reduce((a, g) => a + (parseFloat(String(g.worth).replace(/[^\d.]/g, '')) || 0), 0);
    morph(L.querySelector('.gm-sum'), `
      <div class="stat"><label>Free right now</label><b class="gold">${all.length}</b></div>
      <div class="stat"><label>Yours to keep</label><b>${keep.length}</b></div>
      <div class="stat"><label>Worth together</label><b>${worth ? '$' + Math.round(worth).toLocaleString() : '—'}</b></div>`);
    L.querySelector('.gm-note').innerHTML = `<span class="seg gm-fgseg">${[['all', 'All'], ['keep', 'Free to keep'], ['timed', 'Free to play']].map(([k, n]) => `<button class="chip ${fgShow === k ? 'on' : ''}" data-fgshow="${k}">${n}</button>`).join('')}</span>
      <span class="gm-fgstores">${(() => { const ss = fgStores(all); if (fgStore && !ss.some(([x]) => x === fgStore)) fgStore = ''; return [['', 'Every store', all.length], ...ss.map(([x, n]) => [x, x, n])].map(([k, n, c]) => `<button class="chip ${fgStore === k ? 'on' : ''}" data-fgstore="${esc(k)}">${k ? stIco(k) : ''}${esc(n)} <i>${c}</i></button>`).join(''); })()}</span>`;
    const grid = L.querySelector('.gm-grid');
    if (!l.length) { grid.innerHTML = `<p class="muted-s gm-fgempty">${st.busy ? 'Looking for free games…' : st.err ? 'Could not reach the free games list (' + esc(st.err) + ')' : 'No free games of this kind right now — the book checks every 30 minutes.'}</p>`; return; }
    if (!fgSel || !l.some((g) => g.id === fgSel)) fgSel = l[0].id;
    morph(grid, l.map((g) => `<button class="gm-box gm-fg ${g.id === fgSel ? 'on' : ''}" data-fg="${esc(g.id)}" title="${esc(g.title)}">
        <div class="gm-cover">${fgCover(g)}${stIco(g.store, 'gm-fgst')}
          ${fgNewIds && fgNewIds.has(g.id) ? '<i class="gm-fgnew">New</i>' : ''}<i class="gm-fgkind ${g.kind}">${g.kind === 'timed' ? 'Free to play' : 'Free to keep'}</i></div>
        <b>${esc(g.title)}</b><small>${stIco(g.store)}${esc(g.store)}${g.worth && g.worth !== 'N/A' ? ' · <s>' + esc(g.worth) + '</s>' : ''}</small></button>`).join(''));
  }
  // genre, features, reviews and 4 screenshots (from the same game on Steam)
  function fgInfoHtml(g) {
    if (!FG().infoOf) return '';
    const i = FG().infoOf(g);
    if (i.loading) return '<p class="muted-s gm-fginfo-wait">Looking up the game…</p>';
    if (!i.appid || i.err) return '';
    const rv = i.reviews, good = rv && rv.pct >= 70 ? 'good' : rv && rv.pct >= 40 ? 'mixed' : 'bad';
    const shots = (i.shots || []).slice(0, 4);
    return `<div class="gm-fginfo">
      ${(i.genres || []).length ? `<div class="gm-fgrow"><b>Genre</b><div class="gm-fgtags">${i.genres.map((x) => `<span class="gm-fgtag">${esc(x)}</span>`).join('')}</div></div>` : ''}
      ${(i.tags || []).length ? `<div class="gm-fgrow"><b>Features</b><div class="gm-fgtags">${i.tags.map((x) => `<span class="gm-fgtag soft">${esc(x)}</span>`).join('')}</div></div>` : ''}
      <div class="gm-fgscore">${rv ? `<span class="gm-rv ${good}" title="${rv.pos.toLocaleString()} of ${rv.total.toLocaleString()} Steam reviews are positive"><b>${esc(rv.desc)}</b><small>${rv.pct}% of ${rv.total.toLocaleString()} Steam reviews</small></span>` : ''}
        ${i.metacritic ? `<span class="gm-mc" title="Metacritic score">${i.metacritic}<small>Metacritic</small></span>` : ''}</div>
      ${shots.length ? `<div class="gm-shots four">${shots.map((x, n) => `<img src="${esc(x.t)}" data-shot="${n}" alt="" loading="lazy" draggable="false">`).join('')}</div>` : ''}
      <dl class="gm-fgdl">${i.released ? `<dt>Released</dt><dd>${esc(i.released)}</dd>` : ''}${i.dev ? `<dt>Made by</dt><dd>${esc(i.dev)}${i.pub && i.pub !== i.dev ? ` · ${esc(i.pub)}` : ''}</dd>` : ''}</dl>
      ${i.about ? `<p class="gm-fgdesc">${esc(i.about)}</p>` : ''}
      <p class="muted-s gm-fgcredit">Genre, features, reviews and pictures from the Steam store · <button class="linkish gm-fgsteam">See it on Steam ↗</button></p></div>`;
  }
  // a screenshot big, on top of the book (← → to go through them, Esc or a click to close)
  function shotView(shots, n) {
    const el = document.createElement('div');
    el.className = 'gm-shotview';
    const show = () => { el.innerHTML = `<img src="${esc(shots[n].f)}" alt=""><span>${n + 1} / ${shots.length}</span>`; };
    const key = (e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') { n = (n + 1) % shots.length; show(); } if (e.key === 'ArrowLeft') { n = (n - 1 + shots.length) % shots.length; show(); } e.stopPropagation(); e.preventDefault(); };
    const close = () => { el.remove(); document.removeEventListener('keydown', key, true); };
    el.onclick = (e) => { if (e.target.tagName === 'IMG' && shots.length > 1) { n = (n + 1) % shots.length; show(); } else close(); };
    document.addEventListener('keydown', key, true);
    show(); document.body.appendChild(el);
  }

  function renderFreeRight(box) {
    const st = FG() ? FG().state() : {};
    const g = fgList().find((x) => x.id === fgSel);
    const ago = st.checked ? Math.round((Date.now() - st.checked) / 60000) : null;
    const foot = `<div class="gm-fgfoot"><span class="muted-s">${ago == null ? '' : ago < 1 ? 'Checked just now' : `Checked ${ago} min ago`} · new ones show on the Gaming button</span>
      <button class="chip gm-fgcheck" ${st.busy ? 'disabled' : ''}>${st.busy ? 'Checking…' : 'Check now'}</button></div>
      <p class="muted-s gm-fgcredit">Free games list by <b>GamerPower.com</b>${FG() && FG().demo() ? ' · preview: made-up games' : ''}</p>`;
    if (!g) { box.innerHTML = `<section class="pane grow gm-fgpane"><div class="pane-head"><h3>Free games</h3></div><div class="pane-body"><p class="muted-s">Games you can get for free right now show on the left page — click one to see it here.</p></div></section>${foot}`; return; }
    const t = fgWhen(g.end);
    box.innerHTML = `<section class="pane grow gm-fgpane"><div class="pane-head"><h3>${esc(g.title)}</h3><i class="gm-fgkind ${g.kind}">${g.kind === 'timed' ? 'Free to play' : 'Free to keep'}</i></div>
      <div class="pane-body">
        <div class="gm-fghero">${g.img ? `<img class="gm-fgback" src="${esc(g.img)}" alt="" draggable="false">` : ''}<div class="gm-cover">${fgCover(g)}</div>
        <dl class="gm-fgdl"><dt>Where</dt><dd class="gm-fgwhere">${stIco(g.store)}${esc(g.store)}${g.plats && g.plats.replace(/^PC,\s*/, '') !== g.store ? `<small>${esc(g.plats)}</small>` : ''}</dd>
          <dt>Normal price</dt><dd>${g.worth && g.worth !== 'N/A' ? `<s>${esc(g.worth)}</s> → <b class="gold">Free</b>` : '<b class="gold">Free</b>'}</dd>
          <dt>Until</dt><dd>${t ? new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' · ' + fgLeft(g) : 'No end date given'}</dd>
          ${g.users ? `<dt>Claimed</dt><dd>${g.users.toLocaleString()} people</dd>` : ''}</dl></div>
        ${fgInfoHtml(g)}
        <p class="gm-fgdesc">${esc(g.desc)}</p>
        ${(() => { const h = FG().howTo ? FG().howTo(g) : { text: '' }; const txt = h.text || g.how; return txt ? `<h4 class="ws-sub">How to get it</h4><p class="gm-fghow">${esc(txt).replace(/\n/g, '<br>')}</p>${h.app ? `<p class="muted-s gm-fgapp">✓ ${esc(h.app)} is on this PC</p>` : ''}` : ''; })()}
        <div class="gm-fgbtns">${FG().howTo && FG().howTo(g).key ? `<button class="gold-btn gm-fgkey" title="${esc(FG().howTo(g).key)}">Get the key ↗</button>` : ''}<button class="gold-btn gm-fgget">${FG().howTo && FG().howTo(g).app ? `${FG().howTo(g).key ? 'Show it' : 'Get it'} in ${esc(FG().howTo(g).app.replace(/^the /, ''))}` : 'Get it ↗'}</button>${FG().howTo && FG().howTo(g).key ? '' : '<button class="chip gm-fgweb" title="Open the giveaway in your browser instead">In the browser ↗</button>'}<button class="chip gm-fgpage">More about it ↗</button></div>
        ${fgMsg ? `<p class="muted-s gm-fgmsg">${esc(fgMsg)}</p>` : ''}
      </div></section>${foot}`;
  }
  function openFree() {
    panel = 'free';
    if (lib !== 'local') { lib = 'local'; save('hawkzy-gm-lib', lib); }
    fgNewIds = new Set((FG() ? FG().list() : []).filter((g) => FG().isNew(g.id)).map((g) => g.id));
    if (FG()) { FG().markSeen(); FG().check(false); }     // looked up now (the core keeps the list 20 min)
    renderLeft(); renderRight();
  }

  /* ---------- Major sales ---------- */
  let slSel = load('hawkzy-gm-slsel', null), slNewIds = null, slStore = load('hawkzy-gm-slstore', 'all');
  const slT = (x) => { const v = Date.parse(x || ''); return isNaN(v) ? 0 : v; };
  const SURE = { yes: ['Confirmed', 'The store announced these dates'], expected: ['Expected', 'Not announced yet — when this sale usually runs'], maybe: ['Not sure', 'Announced, but it may change'] };
  function slCount(x) {
    const now = Date.now(), s0 = slT(x.start), e = slT(x.end);
    const span = (ms) => { const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4); return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`; };
    if (s0 <= now) return { on: true, txt: e ? `On now · ends in ${span(e - now)}` : 'On now' };
    return { on: false, txt: `Starts in ${span(s0 - now)}` };
  }
  const slDate = (x) => new Date(slT(x)).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const slShort = (x) => new Date(slT(x)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  function slList() { const l = FG() ? FG().sales() : []; return l.filter((x) => slStore === 'all' || x.store === slStore); }
  function renderSalesLeft() {
    const all = FG() ? FG().sales() : [], l = slList(), on = all.filter((x) => slT(x.start) <= Date.now());
    const next = all.find((x) => slT(x.start) > Date.now());
    morph(L.querySelector('.gm-sum'), `
      <div class="stat"><label>On now</label><b class="${on.length ? 'live' : ''}">${on.length}</b></div>
      <div class="stat"><label>Next sale</label><b class="gold">${next ? esc(next.name) : '—'}</b></div>
      <div class="stat"><label>${next ? 'Starts' : 'Coming up'}</label><b>${next ? slShort(next.start) : all.length}</b></div>`);
    const stores = [...new Set(all.map((x) => x.store))];
    L.querySelector('.gm-note').innerHTML = `<span class="seg gm-fgseg"><button class="chip ${slStore === 'all' ? 'on' : ''}" data-slstore="all">All stores</button>${stores.map((n) => `<button class="chip ${slStore === n ? 'on' : ''}" data-slstore="${esc(n)}">${esc(n.replace(/ (Games )?Store$/, ''))}</button>`).join('')}</span>`;
    const grid = L.querySelector('.gm-grid');
    if (!l.length) { grid.innerHTML = '<p class="muted-s gm-fgempty">No sales on the calendar for this store yet.</p>'; return; }
    if (!slSel || !l.some((x) => x.id === slSel)) slSel = l[0].id;
    let month = '';
    morph(grid, `<div class="gm-sl">${l.map((x) => {
      const m = new Date(slT(x.start)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }), c = slCount(x);
      const head = c.on ? (month === 'on' ? '' : (month = 'on', '<h4 class="ws-sub">On now</h4>')) : m === month ? '' : (month = m, `<h4 class="ws-sub">${esc(m)}</h4>`);
      return `${head}<button class="gm-slrow ${x.id === slSel ? 'on' : ''} ${c.on ? 'live' : ''}" data-sl="${esc(x.id)}">
        <span class="gm-slstore st-${esc(x.store.toLowerCase().replace(/[^a-z]/g, ''))}" title="${esc(x.store)}">${esc(x.store.replace(/ (Games )?Store$/, ''))}</span>
        <span class="gm-slname"><b>${esc(x.name)}</b><small>${slShort(x.start)}${x.end ? ' – ' + slShort(x.end) : ''}${slNewIds && slNewIds.has(x.id) ? ' · <i class="gm-fgnew">New</i>' : ''}</small></span>
        <span class="gm-slwhen ${c.on ? 'live' : ''}">${esc(c.txt)}</span><i class="gm-slsure s-${x.sure}" title="${esc(SURE[x.sure][1])}">${SURE[x.sure][0]}</i></button>`;
    }).join('')}</div>`);
  }
  // Add to my calendar: the sale's start as an event in Main, with a reminder and the alarm sound
  const REMINDS = [[0, 'When it starts'], [15, '15 min before'], [60, '1 hour before'], [180, '3 hours before'], [1440, '1 day before'], [2880, '2 days before'], [10080, '1 week before'], [-1, 'No reminder']];
  const p2 = (n) => String(n).padStart(2, '0');
  function calBox(x) {
    const E = window.TwbEvents; if (!E || !slT(x.start)) return '';
    const ev = E.find('sale:' + x.id), started = slT(x.start) <= Date.now();
    const pref = load('twb-sale-remind', { m: 60, alarm: true });
    const m = ev ? (ev.remind == null ? -1 : ev.remind) : pref.m, alarm = ev ? ev.alarm !== false : pref.alarm !== false;
    return `<div class="gm-cal ${ev ? 'on' : ''}"><h4 class="ws-sub">${ev ? '⏰ In your calendar' : 'Add to my calendar'}</h4>
      ${started && !ev ? '<p class="muted-s">This sale has already started.</p>' : `<div class="gm-calrow">
        <label>Remind me <select class="gm-calm">${REMINDS.map(([v, t]) => `<option value="${v}" ${v === m ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="gm-calchk"><input type="checkbox" class="gm-cala" ${alarm ? 'checked' : ''} ${m === -1 ? 'disabled' : ''}> Alarm sound</label>
        ${ev ? '<button class="chip gm-caldel">Remove</button>' : '<button class="gold-btn sm gm-caladd">Add to my calendar</button>'}</div>
        <p class="muted-s">${ev ? `Shows in Main › Events on ${new Date(slT(x.start)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} at ${esc(ev.time)}${ev.remind != null ? ` · reminder ${esc(window.TwbEvents.remindLabel(ev.remind))}` : ''}.` : 'It shows in Main › Events; the alarm sound and its volume are in the gear › Look.'}</p>`}</div>`;
  }
  function calSave(x, box) {
    const t = new Date(slT(x.start));
    const m = +box.querySelector('.gm-calm').value, alarm = box.querySelector('.gm-cala').checked;
    save('twb-sale-remind', { m, alarm });
    window.TwbEvents.put({ src: 'sale:' + x.id, title: `${x.name} starts`, date: `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}`, time: `${p2(t.getHours())}:${p2(t.getMinutes())}`,
      remind: m < 0 ? null : m, alarm });
  }
  function renderSalesRight(box) {
    const x = slList().find((s) => s.id === slSel);
    const foot = `<p class="muted-s gm-fgcredit">Dates from the stores’ own announcements; “Expected” is when that sale usually runs. The list updates itself${FG() && FG().salesUpdated() ? ' · last change ' + esc(FG().salesUpdated()) : ''}.</p>`;
    if (!x) { box.innerHTML = `<section class="pane grow gm-fgpane"><div class="pane-head"><h3>Major sales</h3></div><div class="pane-body"><p class="muted-s">Pick a sale on the left page.</p></div></section>${foot}`; return; }
    const c = slCount(x);
    box.innerHTML = `<section class="pane grow gm-fgpane"><div class="pane-head"><h3>${esc(x.name)}</h3><i class="gm-slsure s-${x.sure}">${SURE[x.sure][0]}</i></div>
      <div class="pane-body">
        <div class="gm-slbig ${c.on ? 'live' : ''}"><small>${esc(x.store)}${x.kind === 'event' ? ' · event' : ''}</small><b class="gm-slcount">${esc(c.txt)}</b></div>
        <dl class="gm-fgdl"><dt>Starts</dt><dd>${slDate(x.start)}</dd>${x.end ? `<dt>Ends</dt><dd>${slDate(x.end)}</dd>` : ''}
          <dt>Dates</dt><dd>${esc(SURE[x.sure][1])}</dd></dl>
        ${x.note ? `<p class="gm-fgdesc">${esc(x.note)}</p>` : ''}
        <p class="muted-s">The Gaming button shows a number and the book pops up a note when this sale starts.</p>
        ${calBox(x)}
        ${x.url ? '<div class="gm-fgbtns"><button class="gold-btn gm-slopen">Open the store ↗</button></div>' : ''}
      </div></section>${foot}`;
  }
  function openSales() {
    panel = 'sales';
    if (lib !== 'local') { lib = 'local'; save('hawkzy-gm-lib', lib); }
    slNewIds = new Set((FG() ? FG().running() : []).filter((x) => FG().isNewSale(x.id)).map((x) => x.id));
    if (FG()) FG().markSalesSeen();
    renderLeft(); renderRight();
  }

  async function refresh(keepPanel) {
    if (remote()) { loadRemote(); return; }
    try { data = await api().list(); } catch { return; }
    if (!keepPanel && panel === 'add' && data.games.length) panel = 'detail';
    renderLeft();
    if (panel === 'detail' || panel === 'gstats' || !R.querySelector('.ga-steam')) renderRight();
    else if (keepPanel) renderSteam(R.querySelector('.gm-right'));
  }

  /* ---------- mount ---------- */
  function mount(l, r) {
    if (SG()) SG().setup({ played: playedHere, ready: () => !!platData || !platBusy && Date.now() - (window.__sgT || (window.__sgT = Date.now())) > 8000, changed: () => { renderLeft(); renderRight(); } });
    L = l; R = r; panel = 'detail';
    const view = load('hawkzy-gm-view', '');
    setTimeout(() => { if (L === l && l.isConnected) scanPC(false); }, 900);
    setTimeout(() => { if (GT() && L && L.isConnected) GT().peek(); }, 1500);   // the Updates tab shows how many need one
    if (GT()) GT().bind((leftOnly) => { if (!L || !L.isConnected) return; if (isGT()) { renderLeft(); if (!leftOnly) renderRight(); } else renderLibs(); }, () => !!(L && L.isConnected));
    if (AC()) {
      AC().setup((leftOnly) => { if (L && L.isConnected && panel === 'ach') { renderLeft(); if (!leftOnly) renderRight(); } });
      [L.querySelector('.gm-note'), L.querySelector('.gm-grid'), R.querySelector('.gm-right')].forEach((x) => {
        x.addEventListener('click', (e) => { if (panel === 'ach') { e.stopImmediatePropagation(); AC().click(e); } });
        ['input', 'change'].forEach((t) => x.addEventListener(t, (e) => { if (panel === 'ach') { e.stopImmediatePropagation(); AC().input(e); } }));
      });
    }
    L.querySelector('.gm-note').addEventListener('input', (e) => { if (isGT()) GT().input(e); else if (panel === 'wish') WL().input(e); });
    if (unsubWish) unsubWish();
    unsubWish = WL() ? WL().on((what) => {
      if (!L || !L.isConnected) return;
      if (panel !== 'wish') return renderLibs();
      renderLeft(); if (what !== 'find') renderRight();
    }) : null;
    L.querySelector('.gm-note').addEventListener('click', (e) => {
      if (isGT()) { GT().click(e, panel, playOn); return; }
      if (panel === 'wish') return;
      const st = e.target.closest('[data-slstore]');
      if (st) { slStore = st.dataset.slstore; save('hawkzy-gm-slstore', slStore); renderLeft(); renderRight(); return; }
      const fs = e.target.closest('[data-fgstore]');
      if (fs) { fgStore = fs.dataset.fgstore; save('hawkzy-gm-fgstore', fgStore); renderLeft(); renderRight(); return; }
      const b = e.target.closest('[data-fgshow]'); if (!b) return;
      fgShow = b.dataset.fgshow; save('hawkzy-gm-fgshow', fgShow); renderLeft(); renderRight();
    });
    R.querySelector('.gm-right').addEventListener('click', (e) => {
      if (isGT()) { const to = GT().click(e, panel, playOn); if (to === 'gnotes') openGT('gnotes'); return; }
      if (panel === 'sales') {
        const x = slList().find((s) => s.id === slSel); if (!x) return;
        if (e.target.closest('.gm-slopen')) FG().openSale(x);
        if (e.target.closest('.gm-caladd')) { calSave(x, R); renderRight(); }
        if (e.target.closest('.gm-caldel')) { window.TwbEvents.remove('sale:' + x.id); renderRight(); }
        return;
      }
      if (panel !== 'free') return;
      const g = fgList().find((x) => x.id === fgSel);
      if (e.target.closest('.gm-fgget') && g) {
        FG().claim(g).then((r) => { fgMsg = r && r.how === 'app' ? `Opened in ${g.store}` : r && r.how === 'app-home' ? `Opened ${g.store} — find the game there` : 'Opened in your browser'; renderRight(); setTimeout(() => { fgMsg = ''; }, 8000); }).catch(() => FG().open(g, false));
        return;
      }
      if (e.target.closest('.gm-fgweb') && g) return FG().open(g, false);
      if (e.target.closest('.gm-fgkey') && g) { FG().keySite(g); return; }
      if (e.target.closest('.gm-fgsteam') && g) { FG().steamPage(g); return; }
      const shot = e.target.closest('[data-shot]');
      if (shot && g) { const i = FG().infoOf(g); if (i.shots) shotView(i.shots.slice(0, 4), +shot.dataset.shot); return; }
      if (e.target.closest('.gm-fgpage') && g) return FG().open(g, true);
      if (e.target.closest('.gm-fgcheck')) { FG().check(true); renderRight(); }
    });
    // changing the reminder of a sale that is already in the calendar saves it at once
    R.querySelector('.gm-right').addEventListener('change', (e) => {
      if (panel !== 'sales' || !e.target.closest('.gm-cal')) return;
      const x = slList().find((s) => s.id === slSel); if (!x) return;
      const box = e.target.closest('.gm-cal');
      box.querySelector('.gm-cala').disabled = +box.querySelector('.gm-calm').value < 0;
      if (window.TwbEvents.find('sale:' + x.id)) { calSave(x, box); renderRight(); }
    });
    if (unsubFree) unsubFree();
    // a cover that is gone from the disk: show the game's own picture instead
    [L, R].forEach((p) => p.addEventListener('error', (e) => { const im = e.target; if (!im.classList || !im.classList.contains('gm-fgcov')) return; const g = FG() && FG().list().find((x) => x.id === im.dataset.id); if (g && g.cover) { g.cover = ''; if (panel === 'free') { renderLeft(); renderRight(); } } }, true));
    unsubFree = FG() ? FG().on(() => {
      if (!L || !L.isConnected) return;
      if (panel === 'free') {
        FG().list().filter((g) => FG().isNew(g.id)).forEach((g) => fgNewIds && fgNewIds.add(g.id)); FG().markSeen(); renderLeft();
        renderRight();
      }
      else if (panel === 'sales') { FG().markSalesSeen(); renderLeft(); renderRight(); }
      else renderLibs();
    }) : null;
    if (GC()) {
      GC().wire(L, R.querySelector('.gm-right'), () => panel === 'hof', () => { renderLeft(); renderRight(); });
      let t = 0;
      GC().onFacts(() => { if (L && L.isConnected && ['plat', 'detail', 'hof'].includes(panel) && !remote()) { clearTimeout(t); t = setTimeout(renderRight, 30); } });
    }
    if (!load('hawkzy-gm-panel', '') && view) {
      if (view === 'free') openFree(); else if (view === 'sales') openSales(); else if (view === 'gstats') { panel = 'gstats'; lib = 'local'; } else if (view === 'wish') openWish(); else if (view === 'ach') openAch(); else if (view === 'hof') { if (GC()) openHall(); } else if (GT()) openGT(view);
    }
    if (load('hawkzy-gm-panel', '') === 'sales') { save('hawkzy-gm-panel', ''); setTimeout(openSales, 0); }
    if (load('hawkzy-gm-panel', '') === 'free') { save('hawkzy-gm-panel', ''); setTimeout(openFree, 0); }
    { const sc = L.querySelector('.gm-scale'), grid = L.querySelector('.gm-grid'), setS = (v) => { grid.style.setProperty('--gm-cover', v + 'px'); sc.title = `Covers ${v} px wide`; };
      sc.value = load('hawkzy-gm-cover', 112); setS(sc.value);
      sc.oninput = () => setS(sc.value); sc.onchange = () => save('hawkzy-gm-cover', +sc.value); }
    L.querySelector('.gm-sort').onchange = (e) => { sortBy = e.target.value; save('hawkzy-gm-sort', sortBy); renderLeft(); };
    const grid = L.querySelector('.gm-grid');
    L.querySelector('.gm-libs').addEventListener('click', (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      if (b.classList.contains('gm-libadd')) { panel = 'pair'; renderLibs(); renderRight(); return; }
      if (b.classList.contains('gm-freetab')) return openFree();
      if (b.classList.contains('gm-salestab')) return openSales();
      if (b.classList.contains('gm-wishtab')) return openWish();
      if (b.classList.contains('gm-hoftab')) return openHall();
      if (b.classList.contains('gm-achtab')) return openAch();
      if (b.classList.contains('gm-updtab')) return openGT('gupd');
      if (b.classList.contains('gm-notestab')) return openGT('gnotes');
      if (b.classList.contains('gm-statstab')) {
        panel = 'gstats';
        if (lib !== 'local') { lib = 'local'; save('hawkzy-gm-lib', lib); sel = load('hawkzy-gm-sel', null); refresh(true); return; }
        renderLeft(); renderRight(); return;
      }
      lib = b.dataset.lib; save('hawkzy-gm-lib', lib); panel = 'detail';
      if (lib === 'local') { sel = load('hawkzy-gm-sel', null); refresh(); } else { remoteData = null; loadRemote(true); }
    });
    L.querySelector('.gm-gplat').onchange = (e) => { gsPlat = e.target.value; save('hawkzy-gm-gsplat', gsPlat); if (gsSel !== '__prof') gsSel = null; renderLeft(); renderRight(); };
    L.querySelector('.gm-psort').onchange = (e) => { pSort[plat] = e.target.value; save('hawkzy-gm-psort', pSort); renderLeft(); };
    L.querySelector('.gm-note').addEventListener('click', async (e) => {
      if (plat === 'fav' || panel === 'free' || panel === 'sales' || panel === 'wish' || panel === 'hof' || isGT()) return;
      if (e.target.closest('.gm-scan')) { scanPC(true); return; }
      if (e.target.closest('.gm-unhide')) { if (api().pcUnhide) await api().pcUnhide(); await loadPlats(true); return; }
      if (e.target.closest('.gm-pfold')) { foldOpen = !foldOpen; renderLeft(); return; }
      const x = e.target.closest('[data-pfx]');
      if (x) { if (api().platFolderRemove) { await api().platFolderRemove(plat, x.dataset.pfx); } await loadPlats(true); return; }
      if (e.target.closest('.gm-pfadd')) {
        if (!api().platFolderAdd) { platMsg = 'Choosing a folder works in the app'; renderRight(); return; }
        try { const r = await api().platFolderAdd(plat); if (r) { foldOpen = true; await loadPlats(true); } }
        catch (err) { platMsg = String((err && err.message) || err); renderRight(); }
      }
    });
    if (!window.__gmFoldOff) {   // once: a click anywhere else closes the folders list
      window.__gmFoldOff = true;
      document.addEventListener('pointerdown', (e) => { if (foldOpen && L && L.isConnected && !e.target.closest('.gm-pfold-w')) { foldOpen = false; renderLeft(); } });
    }
    grid.addEventListener('contextmenu', (e) => {
      const pg = e.target.closest('[data-pg]');
      if (pg) { const g = platGames(plat).find((x) => x.id === pg.dataset.pg); if (g) platMenu(e, g); return; }
      if (WL() && !remote()) { const o = gameAt(e); if (o) return wishMenu(e, o); }
      const fb = e.target.closest('.gm-box[data-id]'); if (!fb || fb.dataset.id === '__add' || remote()) return;
      const g = data.games.find((x) => String(x.id) === fb.dataset.id); if (g) favMenu(e, g);
    });
    // the right page: the game it is about
    R.querySelector('.gm-right').addEventListener('contextmenu', (e) => {
      if (remote() || !WL() || e.target.closest('input, textarea, a')) return;
      const g = panel === 'plat' ? platGames(plat).find((x) => x.id === platSel[plat]) : panel === 'detail' || panel === 'gstats' ? data.games.find((x) => String(x.id) === String(panel === 'gstats' ? gsSel : sel)) : null;
      const o = panel === 'sug' && SG() && SG().picked();
      if (o) return wishMenu(e, { name: o.name, appid: String(o.id) });
      if (g) (panel === 'plat' ? platMenu : favMenu)(e, g);
    });
    R.querySelector('.gm-right').addEventListener('change', (e) => { const q = e.target.closest('[data-lnq]'); if (q) api().launchersQuiet(q.checked).then(() => askLaunchers(true)); });
    // the genre filter: open / tick / show all
    L.addEventListener('click', (e) => {
      if (e.target.closest('.gm-gbtn')) { gOpen = !gOpen; renderLeft(); return; }
      if (e.target.closest('.gm-gclear')) { gPick = []; save('hawkzy-gm-genres', gPick); renderLeft(); }
    });
    L.addEventListener('change', (e) => {
      const c = e.target.closest('[data-genre]'); if (!c) return;
      const t = c.dataset.genre; gPick = c.checked ? [...new Set([...gPick, t])] : gPick.filter((x) => x !== t);
      save('hawkzy-gm-genres', gPick); renderLeft();
    });
    if (!window.__twbGmGenreOff) {
      window.__twbGmGenreOff = true;
      document.addEventListener('pointerdown', (e) => { if (gOpen && L && L.isConnected && !e.target.closest('.gm-gw')) { gOpen = false; renderLeft(); } });
    }
    L.querySelector('.gm-plats').addEventListener('click', (e) => {
      const b = e.target.closest('[data-plat]'); if (!b) return;
      if (b.dataset.plat === 'sug' && plat !== 'sug') { prevPlat = plat; save('hawkzy-gm-prevplat', prevPlat); }
      plat = b.dataset.plat; save('hawkzy-gm-plat', plat); platMsg = '';
      if (plat === 'fav') { panel = 'detail'; } else if (plat === 'sug') { panel = 'sug'; } else { panel = 'plat'; loadPlats(); }
      renderLeft(); renderRight();
    });
    L.addEventListener('click', (e) => { if (e.target.closest('[data-gmback]')) { e.stopPropagation(); goBack(); } }, true);
    R.addEventListener('click', (e) => { if (e.target.closest('[data-gmback]')) { e.stopPropagation(); goBack(); } }, true);
    R.querySelector('.gm-right').addEventListener('click', async (e) => {
      if (panel === 'wish') { WL().click(e); return; }
      if (GC() && e.target.closest('[data-gc]')) {
        const at = panel === 'hof' ? GC().picked(findKey) : panel === 'plat' ? platGames(plat).find((x) => x.id === platSel[plat]) : panel === 'detail' && !remote() ? data.games.find((x) => x.id === sel) : null;
        if (GC().click(e, at, playAny)) { renderLeft(); renderRight(); }
        return;
      }
      if (panel !== 'plat') return;
      const g = platGames(plat).find((x) => x.id === platSel[plat]); if (!g) return;
      const ln = e.target.closest('[data-ln]');
      if (ln) { try { await api().launcherDo(g.plat, ln.dataset.ln); } catch (err) { platMsg = String((err && err.message) || err); } setTimeout(() => askLaunchers(true), 1500); setTimeout(() => askLaunchers(true), 6000); renderRight(); return; }
      const mv = e.target.closest('.gm-pgmove'); if (mv) return pcMove(g, mv.dataset.to);
      // decide before waiting: the page is redrawn in place meanwhile (the same button can become another)
      const act = e.target.closest('.gm-pgplay') ? 'play' : e.target.closest('.gm-pgfav') ? 'fav' : e.target.closest('.gm-pgopen') ? 'open' : '';
      if (act === 'play') platPlay(g);
      if (act === 'fav') platAddFav(g);
      if (act === 'open') platOpenFav(g);
    });
    grid.addEventListener('click', (e) => {
      if (panel === 'wish') { WL().click(e); return; }
      if (panel === 'hof') { const h = e.target.closest('[data-hof]'); if (h) { GC().pick(h.dataset.hof); renderLeft(); renderRight(); } return; }
      // ▶ on a box: play at once
      const q = e.target.closest('[data-quick]');
      if (q) { e.stopPropagation(); const g = (panel === 'gstats' ? everyGame() : data.games).find((x) => String(x._k || x.id) === q.dataset.quick); if (g) playAny(g); return; }
      const pq = e.target.closest('[data-pquick]');
      if (pq) { e.stopPropagation(); const g = platGames(plat).find((x) => x.id === pq.dataset.pquick); if (g) { platSel[plat] = g.id; panel = 'plat'; platPlay(g); renderLeft(); } return; }
      if (isGT()) { const to = GT().click(e, panel, playOn); if (to === 'gnotes') openGT('gnotes'); return; }
      const pg = e.target.closest('[data-pg]');
      if (pg) { platSel[plat] = pg.dataset.pg; save('hawkzy-gm-platsel', platSel); panel = 'plat'; platMsg = ''; renderLeft(); renderRight(); return; }
      const sl = e.target.closest('[data-sl]');
      if (sl) { slSel = sl.dataset.sl; save('hawkzy-gm-slsel', slSel); renderLeft(); renderRight(); return; }
      const fg = e.target.closest('[data-fg]');
      if (fg) { fgSel = fg.dataset.fg; save('hawkzy-gm-fgsel', fgSel); renderLeft(); renderRight(); return; }
      if (e.target.closest('.gm-retry')) return loadRemote(true);
      if (e.target.closest('.gm-wake')) { rapi() && rapi().wake(lib); e.target.textContent = 'Signal sent'; setTimeout(() => loadRemote(true), 30000); return; }
      const b = e.target.closest('.gm-box'); if (!b) return;
      if (remote()) { sel = b.dataset.id; renderLeft(); renderRight(); return; }
      if (b.dataset.id === '__prof') gsSel = '__prof';
      else if (b.classList.contains('gm-add')) { panel = 'add'; steamList = null; }
      else if (panel === 'gstats') { gsSel = b.dataset.id; save('hawkzy-gm-gssel', gsSel); }
      else { panel = 'detail'; sel = b.dataset.id; save('hawkzy-gm-sel', sel); }
      renderLeft(); renderRight();
    });
    // drag boxes to change "My order"
    let dragId = null;
    grid.addEventListener('dragstart', (e) => { if (remote()) return e.preventDefault(); const b = e.target.closest('.gm-box'); dragId = b && b.dataset.id; });
    grid.addEventListener('dragover', (e) => { if (dragId) e.preventDefault(); });
    grid.addEventListener('drop', async (e) => {
      const b = e.target.closest('.gm-box[data-id]'); if (!dragId || !b || b.dataset.id === dragId) return;
      e.preventDefault();
      const ids = data.games.map((g) => g.id).filter((id) => id !== dragId);
      ids.splice(ids.indexOf(b.dataset.id), 0, dragId);
      data.games.sort((a, c) => ids.indexOf(a.id) - ids.indexOf(c.id));
      dragId = null; renderLeft(); await api().reorder(ids);
    });
    const file = R.querySelector('.gm-file');
    file.onchange = () => {
      const f = file.files[0]; if (!f) return;
      const img = new Image();
      img.onload = async () => {
        const w = 400, h = 600, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const k = Math.max(w / img.width, h / img.height);
        cv.getContext('2d').drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
        await api().update(sel, { cover: cv.toDataURL('image/jpeg', 0.85) }); URL.revokeObjectURL(img.src); refresh();
      };
      img.src = URL.createObjectURL(f); file.value = '';
    };
    refresh();
    clearInterval(timer);
    timer = setInterval(() => {
      if (!L.querySelector('.gm-grid')) return clearInterval(timer);
      if (document.hidden) return;
      if (document.activeElement && R.contains(document.activeElement) && /INPUT/.test(document.activeElement.tagName)) return; // don't disturb typing
      if (panel === 'detail' || panel === 'gstats') refresh();
      else if (panel === 'sales') { renderLeft(); const c = R.querySelector('.gm-slcount'), x = slList().find((s) => s.id === slSel); if (c && x) c.textContent = slCount(x).txt; }
    }, 5 * 60000);     // every 5 minutes
    loadPcs().then(() => { if (remote()) loadRemote(true); });
  }

  window.MenuSix = { left, right, mount };
})();
