/* =========================================================
   Free games — checks for new free games in the background
   (on start, then every 30 minutes), counts the ones you have
   not seen on the Gaming chapter button and pops up a note.
   The Gaming chapter's Free games tab shows the list.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const day = 864e5, now = Date.now();
  const DEMO = [
    { id: 'd1', title: 'Starfall Tactics', worth: '$24.99', store: 'Epic Games Store', plats: 'PC, Epic Games Store', kind: 'keep', end: new Date(now + 5 * day).toISOString().slice(0, 19).replace('T', ' '), at: new Date(now - 3600e3).toISOString().slice(0, 19).replace('T', ' '), desc: 'A turn-based space strategy game. Claim it on the Epic Games Store and it is yours to keep.', how: '1. Click Get it.\n2. Log in to your Epic Games account.\n3. Press Get.', img: '', thumb: '', users: 81234 },
    { id: 'd2', title: 'Hollow Pines', worth: '$14.99', store: 'Steam', plats: 'PC, Steam', kind: 'keep', end: new Date(now + 2 * day).toISOString().slice(0, 19).replace('T', ' '), at: new Date(now - 2 * day).toISOString().slice(0, 19).replace('T', ' '), desc: 'A cosy horror adventure in the woods.', how: '1. Click Get it.\n2. Add it to your Steam account.', img: '', thumb: '', users: 40211 },
    { id: 'd3', title: 'Arena Rush — free weekend', worth: '$29.99', store: 'Steam', plats: 'PC, Steam', kind: 'timed', end: new Date(now + day).toISOString().slice(0, 19).replace('T', ' '), at: new Date(now - 5 * day).toISOString().slice(0, 19).replace('T', ' '), desc: 'Play for free this weekend.', how: '1. Install from Steam and play until Monday.', img: '', thumb: '', users: 9100 }
  ];
  const api = () => window.hawkzy && window.hawkzy.freeGames;
  let items = load('twb-free-cache', []);
  let seen = new Set(load('twb-free-seen', []));
  let err = '', busy = false, checked = load('twb-free-at', 0);
  const subs = new Set();
  const when = (s) => { const t = Date.parse(String(s || '').replace(' ', 'T')); return isNaN(t) ? 0 : t; };
  const live = () => items.filter((g) => !g.end || when(g.end) > Date.now());
  const unseenFree = () => live().filter((g) => !seen.has(g.id)).length;

  /* ---------- major sales: built-in dates, newer ones from the book's GitHub repository ---------- */
  const BUILT = window.TwbSalesData || { updated: '', sales: [] };
  let salesData = load('twb-sales-remote', null);
  if (!salesData || !salesData.updated || salesData.updated < BUILT.updated) salesData = BUILT;
  let salesSeen = new Set(load('twb-sales-seen', []));
  const t = (x) => { const v = Date.parse(x || ''); return isNaN(v) ? 0 : v; };
  const sales = () => salesData.sales.filter((x) => !x.end || t(x.end) > Date.now()).sort((a, b) => t(a.start) - t(b.start));
  const running = () => sales().filter((x) => t(x.start) <= Date.now());
  const unseenSales = () => running().filter((x) => !salesSeen.has(x.id)).length;
  const unseen = () => unseenFree() + unseenSales();
  function markSalesSeen() {
    let ch = false;
    running().forEach((x) => { if (!salesSeen.has(x.id)) { salesSeen.add(x.id); ch = true; } });
    if (ch) { if (salesSeen.size > 300) salesSeen = new Set([...salesSeen].slice(-200)); save('twb-sales-seen', [...salesSeen]); badge(); }
  }
  async function loadSales() {
    const a = api(); if (!a || !a.sales) return;
    try {
      const r = await a.sales();
      if (r && r.sales && r.updated && r.updated >= BUILT.updated) { salesData = r; save('twb-sales-remote', r); badge(); subs.forEach((f) => f()); }
    } catch {}
  }
  // a sale that begins while the book is open: pop-up + chime, once
  let toldStart = new Set(load('twb-sales-told', []));
  function salesTick() {
    const fresh = running().filter((x) => !salesSeen.has(x.id) && !toldStart.has(x.id));
    if (!fresh.length) return;
    fresh.forEach((x) => toldStart.add(x.id)); save('twb-sales-told', [...toldStart].slice(-200));
    if (!document.querySelector('.gm-sales-on')) {
      const box = document.getElementById('app'); if (!box) return;
      let wrap = box.querySelector('.hz-toasts');
      if (!wrap) { wrap = document.createElement('div'); wrap.className = 'hz-toasts'; box.appendChild(wrap); }
      const x = fresh[0], el = document.createElement('div');
      el.className = 'hz-toast fg-toast';
      el.innerHTML = `<span class="nt-ico" style="--c:#e0a040">%</span><div><small>Sale started · ${esc(x.store)}</small><b>${esc(fresh.length > 1 ? `${x.name} + ${fresh.length - 1} more` : x.name)}</b><span>${x.end ? 'Until ' + new Date(t(x.end)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''}</span></div>`;
      el.onclick = () => { save('hawkzy-gm-panel', 'sales'); window.HawkzyGo && window.HawkzyGo((window.HawkzyMenus || []).findIndex((m) => m.name === 'Gaming')); el.remove(); };
      wrap.appendChild(el);
      setTimeout(() => el.classList.add('out'), 7000); setTimeout(() => el.remove(), 7600);
      if (window.HawkzyFx && window.HawkzyFx.chime) window.HawkzyFx.chime();
    }
    badge(); subs.forEach((f) => f());
  }

  function badge() {
    const li = document.querySelector('#menu li[data-chapter="Gaming"]'); if (!li) return;
    const w = window.TwbWish ? window.TwbWish.unseen() : 0, n = unseen() + w;
    let b = li.querySelector('.menu-badge');
    if (!n) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'menu-badge'; li.appendChild(b); }
    b.textContent = n > 99 ? '99+' : n;
    const f = unseenFree(), sl = unseenSales();
    b.title = [f ? `${f} new free game${f === 1 ? '' : 's'}` : '', sl ? `${sl} sale${sl === 1 ? '' : 's'} started` : '', w ? `news about ${w} game${w === 1 ? '' : 's'} on your wishlist` : ''].filter(Boolean).join(' · ');
  }
  function toast(list) {
    const box = document.getElementById('app'); if (!box || !list.length) return;
    let wrap = box.querySelector('.hz-toasts');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'hz-toasts'; box.appendChild(wrap); }
    const g = list[0];
    const el = document.createElement('div');
    el.className = 'hz-toast fg-toast';
    el.innerHTML = `<span class="nt-ico" style="--c:#3fbf7f">★</span><div><small>Free ${g.kind === 'timed' ? 'to play' : 'to keep'} · ${esc(g.store)}</small><b>${esc(list.length > 1 ? `${g.title} + ${list.length - 1} more` : g.title)}</b><span>${esc(g.worth && g.worth !== 'N/A' ? 'Worth ' + g.worth : 'Free game')}</span></div>`;
    el.onclick = () => { save('hawkzy-gm-panel', 'free'); window.HawkzyGo && window.HawkzyGo((window.HawkzyMenus || []).findIndex((m) => m.name === 'Gaming')); el.remove(); };
    wrap.appendChild(el);
    setTimeout(() => el.classList.add('out'), 7000); setTimeout(() => el.remove(), 7600);
  }
  async function check(force) {
    if (busy) return; busy = true; err = '';
    const first = !load('twb-free-at', 0);
    try {
      const r = api() ? await api().list(force) : { items: DEMO };
      const before = new Set(items.map((g) => g.id));
      items = (r.items || []).slice(0, 200);
      save('twb-free-cache', items); checked = Date.now(); save('twb-free-at', checked);
      const fresh = items.filter((g) => !before.has(g.id) && !seen.has(g.id) && (!g.end || when(g.end) > Date.now()));
      if (fresh.length && !first && !document.querySelector('.gm-free-on')) { toast(fresh); if (window.HawkzyFx && window.HawkzyFx.chime) window.HawkzyFx.chime(); }
      // forget seen ids that are long gone
      const ids = new Set(items.map((g) => g.id));
      if (seen.size > 400) { seen = new Set([...seen].filter((id) => ids.has(id))); save('twb-free-seen', [...seen]); }
    } catch (e) { err = String((e && e.message) || e); }
    busy = false; badge(); subs.forEach((f) => f());
  }
  function markSeen() {
    let ch = false;
    live().forEach((g) => { if (!seen.has(g.id)) { seen.add(g.id); ch = true; } });
    if (ch) { save('twb-free-seen', [...seen]); badge(); }
  }
  // box covers arrive a moment later (looked up in the background): take them in without a new look at the list
  if (window.hawkzy && window.hawkzy.games && window.hawkzy.games.onCovers) window.hawkzy.games.onCovers(async () => {
    try {
      const r = await api().list(false), by = new Map((r.items || []).map((g) => [g.id, g.cover]));
      let ch = false; items.forEach((g) => { const c = by.get(g.id); if (c && c !== g.cover) { g.cover = c; ch = true; } });
      if (ch) { save('twb-free-cache', items); subs.forEach((f) => f()); }
    } catch {}
  });
  // the store apps installed on this PC (for "Get it" in the app instead of the browser)
  let storeApps = null;
  async function loadApps() {
    const a = api();
    try { storeApps = a && a.apps ? await a.apps() : ['Steam', 'Epic Games Store', 'Battle.net', 'Microsoft Store']; } catch { storeApps = []; }
    subs.forEach((f) => f());
  }
  // how "Get it" works for a store, and what to do there
  const IN_APP = {
    'Steam': ['the Steam app', 'Get it opens the game’s page in the Steam app. Press “Add to Account” (free to keep) or “Play Game” (free to play) — it goes straight into your Steam library.'],
    'Epic Games Store': ['the Epic Games Launcher', 'Get it opens the game’s page in the Epic Games Launcher. Press “Get”, then “Place Order” (it costs nothing) — it stays in your Library for good.'],
    'Microsoft Store': ['the Microsoft Store', 'Get it opens the game in the Microsoft Store app. Press “Get” or “Free” — it installs from there.'],
    'Battle.net': ['Battle.net', 'Get it opens the Battle.net app. Find the game in the Shop and press “Get” (signed in to your Blizzard account).']
  };
  const WEB_THEN_APP = { 'GOG': 'GOG Galaxy', 'EA app': 'the EA app', 'Ubisoft Connect': 'Ubisoft Connect' };
  // more about a game (genre, features, reviews and 4 screenshots — from Steam), loaded when it is opened
  const infos = {};
  const DEMO_INFO = {
    appid: '1086940', keySite: '', genres: ['Adventure', 'RPG', 'Strategy'], tags: ['Single-player', 'Online Co-op', 'Steam Achievements', 'Full controller support', 'Steam Cloud'], released: 'Aug 3, 2023', dev: 'Larian Studios', pub: 'Larian Studios', metacritic: 96,
    about: 'Gather your party and return to the Forgotten Realms in a tale of fellowship and betrayal, sacrifice and survival, and the lure of absolute power.',
    reviews: { desc: 'Overwhelmingly Positive', pct: 96, pos: 640000, total: 667000 },
    shots: ['ss_c73bc54415178c07fef85f54ee26621728c77504'].map((h) => ({ t: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1086940/${h}.600x338.jpg`, f: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1086940/${h}.1920x1080.jpg` })),
  };
  function infoOf(g) {
    if (infos[g.id]) return infos[g.id];
    infos[g.id] = { loading: true };
    const a = api();
    (a && a.info ? a.info(g.id) : new Promise((r) => setTimeout(() => r(DEMO_INFO), 400)))
      .then((v) => { infos[g.id] = v || {}; }).catch((e) => { infos[g.id] = { err: String((e && e.message) || e) }; })
      .finally(() => subs.forEach((f) => f({ info: g.id })));
    return infos[g.id];
  }
  function howTo(g) {
    const has = storeApps && storeApps.includes(g.store), inf = infos[g.id] || {};
    // a key handed out on another site: get the key there, then activate it in the app
    if (inf.keySite) return { app: has && IN_APP[g.store] ? IN_APP[g.store][0] : '', key: inf.keySite,
      text: g.store === 'Steam' ? `This is a free Steam key handed out on ${inf.keySite}. Press Get the key, sign in there and copy your key — then in Steam choose Games › Activate a Product on Steam and paste it.${has ? ' Get it in the Steam app shows the game’s page.' : ''}`
        : `This is a free key handed out on ${inf.keySite}. Press Get the key, sign in there and copy your key — then add it in ${g.store}.` };
    if (has && IN_APP[g.store]) return { app: IN_APP[g.store][0], text: IN_APP[g.store][1] };
    if (has && WEB_THEN_APP[g.store]) return { app: '', text: `${g.store} gives these away on its website: Get it opens the page in your browser — sign in and claim it there. It then shows up in ${WEB_THEN_APP[g.store]} on this PC.` };
    return { app: '', text: '' };
  }

  window.TwbFree = {
    list: live, unseen, unseenFree, isNew: (id) => !seen.has(id),
    sales, running, unseenSales, markSalesSeen, isNewSale: (id) => !salesSeen.has(id), salesUpdated: () => salesData.updated,
    openSale: (x) => { const a = api(); if (a && a.openSale && x.url) a.openSale(x.url); },
    markSeen, check, badge,
    state: () => ({ err, busy, checked }), on: (f) => { subs.add(f); return () => subs.delete(f); },
    storeApps: () => storeApps || [], howTo, infoOf,
    steamPage: (g) => { const a = api(); return a && a.steamPage ? a.steamPage(g.id) : Promise.resolve(false); },
    keySite: (g) => { const a = api(); return a && a.keySite ? a.keySite(g.id) : Promise.resolve(false); },
    // Get it: in the store's own app when it is on this PC, else the browser; returns how it was opened
    claim: async (g) => { const a = api(); if (!a) return { how: IN_APP[g.store] ? 'app' : 'web', store: g.store }; return a.claim ? a.claim(g.id) : (a.open(g.id, false), { how: 'web' }); },
    open: (g, page) => {
      if (api()) return api().open(g.id, page);
      // preview: nothing to open
    },
    demo: () => !api()
  };
  // first time ever: sales that are already on don't count as news
  if (!load('twb-sales-at', 0)) { running().forEach((x) => { salesSeen.add(x.id); toldStart.add(x.id); }); save('twb-sales-seen', [...salesSeen]); save('twb-sales-at', Date.now()); }
  // how often free games and sales are looked up while the book runs: ⚙ › Background & startup › Work in the background
  const work = () => { let w = {}; try { w = JSON.parse(localStorage.getItem('twb-bgwork') || '{}') || {}; } catch {} return { free: 60, sales: 360, ...w }; };
  let tFree = 0, tSales = 0;
  const second = !!(window.hawkzy && window.hawkzy.second);      // the first book looks and tells
  const plan = () => { clearInterval(tFree); clearInterval(tSales); if (second) return; const w = work();
    if (+w.free > 0) tFree = setInterval(() => check(false), Math.max(10, +w.free) * 60e3);
    if (+w.sales > 0) tSales = setInterval(loadSales, Math.max(60, +w.sales) * 60e3); };
  setTimeout(() => { badge(); if (second) return loadApps(); if (+work().sales > 0) loadSales(); loadApps(); if (+work().free > 0 && Date.now() - checked > Math.max(10, +work().free) * 60e3) check(false); }, 4000);
  plan(); window.addEventListener('twb-bgwork', plan);
  setInterval(loadApps, 10 * 60e3);
  if (!second) setInterval(salesTick, 60e3);
})();
