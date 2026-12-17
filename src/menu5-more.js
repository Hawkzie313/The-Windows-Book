/* =========================================================
   THE WINDOWS BOOK — Gaming Tools › Map and Wiki
   ---------------------------------------------------------
   Map:  your own interactive map for a game. A picture of the
         map (a file, or a picture link from the map site), pins
         in categories, show all / hide all, tick off what you
         have collected (crossed out), zoom and drag. The map
         site's link sits next to it to open in the browser.
   Wiki: paste a page link from a game's wiki (Fandom, wiki.gg,
         starcitizen.tools, poe2wiki … any MediaWiki site); the
         article is read through the wiki's own API and shown in
         the book's own style. Links inside it stay in the book.
   ========================================================= */
(function () {
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const hz = () => window.hawkzy && window.hawkzy.gtools;
  const httpsUrl = (u) => { try { const x = new URL(String(u).trim()); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
  const openOut = (u) => { const x = httpsUrl(u); if (!x) return; if (hz()) hz().open(x); else window.open(x, '_blank', 'noopener'); };
  let L = null, R = null;

  /* =======================================================
     MAP
     ======================================================= */
  const COLORS = ['#f3c14b', '#e2574c', '#4cb6e2', '#6fd36a', '#c77dff', '#ff9a3c', '#f2f2f2', '#ff6fb5'];
  const STARTER = ['Collectibles', 'Chests & loot', 'Bosses', 'Quests', 'Resources', 'Points of interest'];
  // ready-made interactive map sites: one click adds the game, its site shows inside the book (add more here)
  const MAP_SITES = [
    { name: 'Conan Exiles', game: 'Conan Exiles', site: 'https://mapgenie.io/conan-exiles/maps/exiled-lands', about: 'Map Genie: The Exiled Lands and Isle of Siptah — resources, ores, thralls, dungeons, chests, with its own filters and ticks',
      sites: [{ name: 'The Exiled Lands', url: 'https://mapgenie.io/conan-exiles/maps/exiled-lands' }, { name: 'Isle of Siptah', url: 'https://mapgenie.io/conan-exiles/maps/isle-of-siptah' }] },
    { name: 'Conan Exiles (TH.GL)', game: 'Conan Exiles', site: 'https://conanexiles.th.gl/', about: 'TH.GL: The Exiled Lands and Isle of Siptah — nearly 20,000 locations' }
  ];
  const newMap = () => ({ id: uid(), name: 'New map', game: '', site: '', img: '', hideDone: false, show: 'pic',
    cats: STARTER.map((n, i) => ({ id: uid(), name: n, color: COLORS[i], on: true })), pins: [] });
  let mp = load('hawkzy-maps', null) || { sel: '', maps: [] };
  let view = { z: 1, x: 0, y: 0 }, placing = false, curCat = '', selPin = '';
  const curMap = () => mp.maps.find((m) => m.id === mp.sel) || mp.maps[0];
  const mpSave = () => save('hawkzy-maps', mp);

  const mapLeft = () => `
    <section class="pane">
      <div class="pane-head"><h3>Maps</h3><button class="chip mp-new" title="Add a map: an interactive map site, your own picture with pins, or both">+ Add map</button></div>
      <div class="pane-body"><div class="mp-list"></div>
        <div class="mp-presets"><span class="muted-s">Ready-made:</span>${MAP_SITES.map((x, i) => `<button class="chip mp-pre" data-pre="${i}" title="${esc(x.about)}">+ ${esc(x.name)}</button>`).join('')}</div></div>
    </section>
    <section class="pane mp-set">
      <div class="pane-head"><h3>Map</h3><button class="chip mp-del" title="Delete this map">Delete</button></div>
      <div class="pane-body">
        <div class="frm two"><label>Game<input class="mp-game" placeholder="Conan Exiles, Palworld, Elden Ring…"></label><label>Name<input class="mp-name" placeholder="the game's name"></label></div>
        <div class="mp-findrow"><button class="gold-btn sm mp-find" title="Opens the game's detailed interactive map (resources, collectibles, filters) inside the book">🔎 Find its map</button><span class="muted-s">Map Genie, TH.GL or a web search — click the map you want and the book keeps it</span></div>
        <label class="frm-row">Interactive map site<span class="mp-row"><input class="mp-site" placeholder="https://… the game's interactive map site — it shows right in the book"><button class="chip mp-open" title="Open the map site in your own browser">In browser</button></span></label>
        <div class="mp-sites"></div>
        <label class="frm-row">Map picture<span class="mp-row"><input class="mp-img" placeholder="https://… a picture link, or choose a file"><button class="chip mp-pick">Choose…</button></span></label>
        <div class="note">The site shows on the right page with everything it has (resources, filters, its own ticks). Want your own pins too? Add a picture of the map and switch to “My picture”.</div>
      </div>
    </section>
    <section class="pane grow">
      <div class="pane-head"><h3>Categories</h3><span class="mp-prog muted-s"></span></div>
      <div class="pane-body">
        <div class="mp-allbtns"><button class="chip mp-all">Show all</button><button class="chip mp-none">Hide all</button><label class="chk"><input type="checkbox" class="mp-hidedone"> Hide collected</label><button class="chip mp-reset" title="Mark every pin as not collected">Reset ticks</button></div>
        <div class="mp-cats"></div>
        <div class="mp-row"><input class="mp-newcat" placeholder="New category"><button class="chip mp-addcat">+ Add</button></div>
      </div>
    </section>`;

  const mapRight = () => `
    <section class="pane grow mp-pane">
      <div class="pane-head"><h3 class="mp-title">Map</h3>
        <label class="mp-slide" hidden><span class="mp-s0"></span><span class="sw"><input type="checkbox" class="mp-sw"><i></i></span><span class="mp-s1"></span></label>
        <span class="seg mp-show"><button class="chip" data-show="web">Interactive site</button><button class="chip" data-show="pic">My picture</button></span>
        <select class="mp-pickmap" hidden title="This game's maps"></select>
        <span class="mp-webtools"><button class="chip mp-keep" title="Keep the page that's showing as one of this game's maps">📌 Keep this map</button><button class="ico mp-wback" title="Back">←</button><button class="ico mp-wre" title="Reload">⟳</button><button class="chip mp-whome" title="Back to the map's start page">Home</button></span>
        <span class="mp-tools"><button class="chip mp-place" title="Click on the map to put pins of the chosen category">+ Place pins</button><button class="ico mp-zin" title="Zoom in">+</button><button class="ico mp-zout" title="Zoom out">−</button><button class="chip mp-fit">Fit</button></span></div>
      <div class="pane-body mp-body">
        <div class="mp-view"><div class="mp-stage"><img class="mp-pic" alt="" draggable="false"><div class="mp-pins"></div></div><div class="mp-empty note">Choose a map picture on the left to start.</div></div>
        <div class="mp-pin"></div>
        <div class="mp-finder" hidden><span>Pick the map you want — the book keeps it for this game.</span>
          <span class="mp-fsrc"><button class="chip" data-src="mg">Map Genie</button><button class="chip" data-src="th">TH.GL</button><button class="chip" data-src="web">Search the web</button><button class="chip mp-fdone">Cancel</button></span></div>
        <div class="mp-web"><div class="mp-webwait"></div></div>
      </div>
    </section>`;

  function mpRenderList() {
    const m = curMap();
    L.querySelector('.mp-list').innerHTML = mp.maps.map((x) => {
      const done = x.pins.filter((p) => p.done).length;
      return `<button class="mp-item ${x === m ? 'on' : ''}" data-id="${x.id}"><b>${esc(x.name || 'Map')}</b><small>${esc(x.game || '')}${x.pins.length ? ` · ${done}/${x.pins.length}` : ''}</small></button>`;
    }).join('') || '<div class="note">No maps yet.</div>';
    L.querySelector('.mp-set').style.display = m ? '' : 'none';
    if (!m) return;
    L.querySelector('.mp-name').value = m.name; L.querySelector('.mp-game').value = m.game;
    L.querySelector('.mp-site').value = m.site; const own = !/^https:/.test(m.img); L.querySelector('.mp-img').value = own ? '' : m.img; L.querySelector('.mp-img').placeholder = own && m.img ? 'A picture from a file is in use (or paste a picture link)' : 'https://… a picture link, or choose a file';
    L.querySelector('.mp-hidedone').checked = !!m.hideDone;
    L.querySelector('.mp-sites').innerHTML = (m.sites || []).map((x, i) => `<span class="mp-sitechip ${x.url === m.site ? 'on' : ''}"><button class="mp-sgo" data-i="${i}" title="${esc(x.url)}">${esc(x.name)}</button><button class="mp-sren" data-i="${i}" title="Rename this map">✎</button><button class="mp-sdel" data-i="${i}" title="Remove this map">×</button></span>`).join('');
  }
  function mpRenderCats() {
    const m = curMap(); const box = L.querySelector('.mp-cats');
    if (!m) { box.innerHTML = ''; L.querySelector('.mp-prog').textContent = ''; return; }
    if (!m.cats.some((c) => c.id === curCat)) curCat = (m.cats[0] || {}).id || '';
    box.innerHTML = m.cats.map((c) => {
      const all = m.pins.filter((p) => p.cat === c.id), done = all.filter((p) => p.done).length;
      return `<div class="mp-cat ${c.on ? '' : 'off'} ${c.id === curCat ? 'cur' : ''}" data-id="${c.id}">
        <button class="mp-eye" title="${c.on ? 'Hide' : 'Show'} on the map">${c.on ? '◉' : '○'}</button>
        <input type="color" class="mp-col" value="${c.color}" title="Colour">
        <button class="mp-cname" title="Pins you place get this category">${esc(c.name)}</button>
        <span class="muted-s">${done}/${all.length}</span>
        <button class="del show mp-cdel" title="Delete category and its pins">×</button></div>`;
    }).join('');
    const done = m.pins.filter((p) => p.done).length;
    L.querySelector('.mp-prog').textContent = m.pins.length ? `${done} of ${m.pins.length} collected` : '';
  }
  function mpApply() {
    const st = R.querySelector('.mp-stage');
    st.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.z})`;
    R.querySelectorAll('.mp-dot').forEach((d) => (d.style.transform = `translate(-50%, -50%) scale(${1 / view.z})`));
  }
  function mpRenderPins() {
    const m = curMap(); const box = R.querySelector('.mp-pins');
    if (!m) { box.innerHTML = ''; return; }
    const cats = Object.fromEntries(m.cats.map((c) => [c.id, c]));
    box.innerHTML = m.pins.filter((p) => cats[p.cat] && cats[p.cat].on && !(m.hideDone && p.done)).map((p) =>
      `<button class="mp-dot ${p.done ? 'done' : ''} ${p.id === selPin ? 'sel' : ''}" data-id="${p.id}" style="left:${p.x}%;top:${p.y}%;--c:${cats[p.cat].color}" title="${esc(p.label || cats[p.cat].name)}${p.done ? ' (collected)' : ''}"></button>`).join('');
    mpApply();
    const p = m.pins.find((x) => x.id === selPin), pb = R.querySelector('.mp-pin');
    pb.innerHTML = p ? `<input class="mp-plabel" value="${esc(p.label)}" placeholder="Name of this pin">
      <select class="mp-pcat">${m.cats.map((c) => `<option value="${c.id}" ${c.id === p.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <label class="chk"><input type="checkbox" class="mp-pdone" ${p.done ? 'checked' : ''}> Collected</label>
      <button class="chip mp-pdel">Delete pin</button>` : `<span class="muted-s">${placing ? 'Click on the map to place a pin. Click "Place pins" again when you are done.' : 'Click a pin to tick it off as collected. Scroll to zoom, drag to move.'}</span>`;
  }
  // which side shows: the map site inside the book, or your own picture with pins
  const showWeb = (m) => !!(m && (m.finding || (httpsUrl(m.site) && (m.show === 'web' || !m.img))));
  const webUrl = (m) => (m.finding ? httpsUrl(m.finder) : httpsUrl(m.site));
  // finding a game's map: its page on Map Genie, on TH.GL, or a web search — shown inside the book
  const slug = (g) => String(g || '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const FINDERS = {
    mg: (g) => `https://mapgenie.io/${slug(g)}`,
    th: (g) => `https://${slug(g).replace(/-/g, '')}.th.gl/`,
    web: (g) => `https://www.bing.com/search?q=${encodeURIComponent(g + ' interactive map')}`
  };
  const title = (t) => t.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  // a page that is a game's map: Map Genie's /<game>/maps/<map>, a TH.GL map, Gamer Guides' /maps/ …
  function mapOf(url) {
    let u; try { u = new URL(url); } catch { return null; }
    if (u.protocol !== 'https:') return null;
    const h = u.hostname.replace(/^www\./, '');
    let m = h === 'mapgenie.io' && u.pathname.match(/^\/([^/]+)\/maps\/([^/?#]+)/);
    if (m) return { name: title(m[2]), url: `https://mapgenie.io/${m[1]}/maps/${m[2]}` };
    if (h.endsWith('.th.gl') && h !== 'www.th.gl' && h !== 'th.gl') return { name: 'TH.GL' + (u.pathname.length > 1 ? ' · ' + title(u.pathname.split('/').filter(Boolean)[0] || '') : ''), url: u.origin + u.pathname };
    m = /gamerguides\.com$/.test(h) && u.pathname.match(/\/maps\/([^/?#]+)/);
    if (m) return { name: title(m[1]), url: u.origin + u.pathname };
    return null;
  }
  function keepMap(url, byHand) {
    const m = curMap(); if (!m) return false;
    let k = mapOf(url);
    if (!k && byHand && httpsUrl(url) && !/bing\.com\/search|google\.[a-z.]+\/search|duckduckgo/.test(url)) { let h = ''; try { h = new URL(url).hostname.replace(/^www\./, ''); } catch {} k = { name: h, url: httpsUrl(url) }; }
    if (!k) return false;
    m.sites = m.sites || [];
    const have = m.sites.find((x) => x.url === k.url);
    if (!have) m.sites.push(k);
    const was = m.site;
    m.site = k.url; m.show = 'web';
    if (m.finding) { m.finding = false; m.finder = ''; }
    if (!byHand && webShown) webShown = { ...webShown, url: k.url };   // it is already showing: don't load it again
    mpSave(); mpRenderList(); mpRenderShow();
    return !have || was !== k.url;
  }
  function mpRenderShow() {
    const m = curMap(), web = showWeb(m), site = !!(m && httpsUrl(m.site));
    R.querySelector('.mp-show').hidden = !site || (m && m.finding);
    R.querySelectorAll('.mp-show [data-show]').forEach((b) => { b.classList.toggle('on', (b.dataset.show === 'web') === web); b.disabled = b.dataset.show === 'pic' ? false : !site; });
    R.querySelector('.mp-webtools').hidden = !web;
    R.querySelector('.mp-finder').hidden = !(m && m.finding);
    R.querySelector('.mp-keep').hidden = !(m && (m.finding || !(m.sites || []).some((x) => x.url === m.site)));
    // three or more maps for a game: a list to pick from
    const many = web && !m.finding && m.sites && m.sites.length > 2, pm = R.querySelector('.mp-pickmap');
    pm.hidden = !many;
    if (many) pm.innerHTML = m.sites.map((x) => `<option value="${esc(x.url)}" ${x.url === m.site ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
    // a game with two maps (Conan Exiles: The Exiled Lands / Isle of Siptah): a slide switch between them
    const two = web && !m.finding && m.sites && m.sites.length === 2, sl = R.querySelector('.mp-slide');
    sl.hidden = !two;
    if (two) {
      const i = Math.max(0, m.sites.findIndex((x) => x.url === m.site));
      sl.querySelector('.mp-s0').textContent = m.sites[0].name; sl.querySelector('.mp-s1').textContent = m.sites[1].name;
      sl.querySelector('.mp-sw').checked = i === 1; sl.querySelector('.sw').classList.toggle('on', i === 1);
      sl.querySelector('.mp-s0').classList.toggle('on', i === 0); sl.querySelector('.mp-s1').classList.toggle('on', i === 1);
    }
    R.querySelector('.mp-tools').hidden = web;
    R.querySelector('.mp-web').hidden = !web;
    R.querySelector('.mp-view').hidden = web; R.querySelector('.mp-pin').hidden = web;
    const catPane = L.querySelector('.mp-cats').closest('.pane'); if (catPane) catPane.hidden = web;   // the site has its own filters and ticks
    R.querySelector('.mp-webwait').innerHTML = hz() ? `Opening <b>${esc(m && m.name || 'the map')}</b>…<small>If nothing shows, press ⟳ or “In browser”.</small>` : `<b>${esc(m && m.name || 'The map site')}</b> shows here in the app.<small>(This is the browser preview.)</small>`;
    webSync(true);
  }
  /* keep the site exactly over the right page (a view of its own, like the AI chapter) */
  let webShown = null, webBusy = false, webWant = null, webTimer = null;
  function webSpot() {
    const box = R && R.isConnected && R.querySelector('.mp-web');
    if (!box || box.hidden || document.hidden) return null;
    const r = box.getBoundingClientRect();
    if (r.width < 60 || r.height < 60) return null;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);   // a menu or dialog on top: step aside
    if (!hit || !box.contains(hit)) return null;
    const k = window.devicePixelRatio || 1;
    return { x: (r.left + 1) * k, y: (r.top + 1) * k, w: (r.width - 2) * k, h: (r.height - 2) * k };
  }
  async function webSync(force) {
    const api = hz() && hz().web; if (!api || webBusy) return;
    const m = curMap(), url = m && showWeb(m) ? webUrl(m) : '';
    const p = url ? webSpot() : null;
    webBusy = true;
    try {
      if (!p) { if (webShown) { webShown = null; await api.hide(!R || !R.isConnected || !R.querySelector('.mp-web')); } }
      else if (!webShown || webShown.url !== url || webWant || force) { const go = webWant; webWant = null; await api.view(url, p, go); webShown = { url, ...p }; }
      else if (Math.abs(webShown.x - p.x) + Math.abs(webShown.y - p.y) + Math.abs(webShown.w - p.w) + Math.abs(webShown.h - p.h) > 1) { await api.move(p); webShown = { url, ...p }; }
    } catch { webShown = null; }
    webBusy = false;
  }
  function mpRenderPic() {
    const m = curMap(), img = R.querySelector('.mp-pic');
    R.querySelector('.mp-title').textContent = m ? (m.name || 'Map') : 'Map';
    const src = m && m.img ? m.img : '';
    if (img.getAttribute('src') !== src) { if (src) img.src = src; else img.removeAttribute('src'); }
    R.querySelector('.mp-empty').style.display = src ? 'none' : '';
    R.querySelector('.mp-stage').style.display = src ? '' : 'none';
  }
  function mpFit() {
    const v = R.querySelector('.mp-view'), img = R.querySelector('.mp-pic');
    if (!img.naturalWidth || !v.clientWidth) return;
    const z = Math.min(v.clientWidth / img.naturalWidth, v.clientHeight / img.naturalHeight);
    view = { z, x: (v.clientWidth - img.naturalWidth * z) / 2, y: (v.clientHeight - img.naturalHeight * z) / 2 };
    mpApply();
  }
  function mpZoom(f, cx, cy) {
    const v = R.querySelector('.mp-view');
    if (cx == null) { cx = v.clientWidth / 2; cy = v.clientHeight / 2; }
    const z = Math.min(12, Math.max(.05, view.z * f)); const k = z / view.z;
    view = { z, x: cx - (cx - view.x) * k, y: cy - (cy - view.y) * k }; mpApply();
  }
  const mpAll = () => { mpRenderList(); mpRenderCats(); mpRenderPic(); mpRenderPins(); mpRenderShow(); };

  function mapInit() {
    stopWikiWeb();
    if (!mp.maps.length) { mp.maps.push(newMap()); mp.sel = mp.maps[0].id; }
    // a map added from a ready-made one before it had more than one map: give it the others too
    mp.maps.forEach((m) => { const x = MAP_SITES.find((q) => q.sites && q.sites.some((y) => y.url === m.site)); if (x && !m.sites) m.sites = x.sites; });
    const m0 = () => curMap();
    L.querySelector('.mp-new').onclick = () => { const m = newMap(); mp.maps.push(m); mp.sel = m.id; selPin = ''; mpSave(); mpAll(); L.querySelector('.mp-game').focus(); };
    L.querySelector('.mp-list').onclick = (e) => { const b = e.target.closest('.mp-item'); if (!b) return; mp.sel = b.dataset.id; selPin = ''; mpSave(); mpAll(); setTimeout(mpFit, 60); };
    L.querySelector('.mp-del').onclick = (e) => {
      const b = e.target; if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Sure?'; setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Delete'; }, 2500); return; }
      const m = m0(); if (!m) return; if (hz() && m.img.startsWith('http://twbimg.localhost/map/')) hz().mapForget(m.img).catch(() => {});
      mp.maps = mp.maps.filter((x) => x !== m); mp.sel = (mp.maps[0] || {}).id || ''; selPin = ''; mpSave(); mpAll();
    };
    const bind = (cls, key, after) => (L.querySelector(cls).oninput = (e) => { const m = m0(); if (!m) return; m[key] = e.target.value; mpSave(); after && after(); });
    bind('.mp-name', 'name', () => { mpRenderPic(); L.querySelector(`.mp-item[data-id="${mp.sel}"] b`).textContent = m0().name || 'Map'; });
    bind('.mp-game', 'game', () => { const m = m0(); if (m && (!m.name || m.name === 'New map' || m.name === m._autoName)) { m.name = m.game; m._autoName = m.game; L.querySelector('.mp-name').value = m.name; mpRenderPic(); const it = L.querySelector(`.mp-item[data-id="${mp.sel}"] b`); if (it) it.textContent = m.name || 'Map'; mpSave(); } });
    L.querySelector('.mp-game').onkeydown = (e) => { if (e.key === 'Enter') L.querySelector('.mp-find').click(); };
    bind('.mp-site', 'site', () => { const m = m0(); if (m && httpsUrl(m.site) && !m.img) m.show = 'web'; mpRenderShow(); });
    L.querySelector('.mp-presets').onclick = (e) => {
      const b = e.target.closest('.mp-pre'); if (!b) return;
      const x = MAP_SITES[+b.dataset.pre];
      const have = mp.maps.find((q) => q.site === x.site);
      const have2 = have || mp.maps.find((q) => x.sites && x.sites.some((y) => y.url === q.site));
      if (have2) { mp.sel = have2.id; if (x.sites) have2.sites = x.sites; } else { const m = { ...newMap(), name: x.name, game: x.game, site: x.site, show: 'web', sites: x.sites }; mp.maps.push(m); mp.sel = m.id; }
      selPin = ''; mpSave(); mpAll();
    };
    R.querySelector('.mp-show').onclick = (e) => { const b = e.target.closest('[data-show]'); const m = m0(); if (!b || !m || b.disabled) return; m.show = b.dataset.show; mpSave(); mpRenderShow(); if (m.show === 'pic') setTimeout(mpFit, 60); };
    const find = (src) => { const m = m0(); if (!m) return; const g = (m.game || m.name || '').trim(); if (!g || g === 'New map') { L.querySelector('.mp-game').focus(); L.querySelector('.mp-game').classList.add('need'); setTimeout(() => L.querySelector('.mp-game').classList.remove('need'), 1500); return; }
      if (!m.name || m.name === 'New map') m.name = g;
      m.finding = true; m.finder = FINDERS[src](g); m.show = 'web'; mpSave(); mpRenderList(); mpRenderShow(); };
    L.querySelector('.mp-find').onclick = () => find('mg');
    R.querySelector('.mp-finder').onclick = (e) => { const b = e.target.closest('[data-src]'); if (b) return find(b.dataset.src); if (e.target.closest('.mp-fdone')) { const m = m0(); if (m) { m.finding = false; mpSave(); mpRenderShow(); } } };
    R.querySelector('.mp-keep').onclick = async () => { const a = hz() && hz().web; const u = a ? await a.url().catch(() => '') : (m0() && m0().finder); if (u && !keepMap(u, true)) { const m = m0(); if (m && m.finding) { m.finding = false; mpSave(); mpRenderShow(); } } };
    R.querySelector('.mp-pickmap').onchange = (e) => { const m = m0(); if (!m) return; m.site = e.target.value; mpSave(); mpRenderList(); mpRenderShow(); };
    L.querySelector('.mp-sites').onclick = (e) => {
      const m = m0(); if (!m || !m.sites) return;
      const g = e.target.closest('.mp-sgo'), d = e.target.closest('.mp-sdel'), rn = e.target.closest('.mp-sren');
      if (rn) {   // rename one of this game's maps in place
        const chip = rn.closest('.mp-sitechip'), x = m.sites[+rn.dataset.i];
        chip.innerHTML = `<input class="mp-sname" maxlength="60" spellcheck="false">`; const inp = chip.querySelector('input'); inp.value = x.name; inp.focus(); inp.select();
        const done = (keep) => { if (keep && inp.value.trim()) x.name = inp.value.trim(); mpSave(); mpRenderList(); mpRenderShow(); };
        inp.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') done(true); if (ev.key === 'Escape') done(false); };
        inp.onblur = () => done(true);
        return;
      }
      if (g) { m.site = m.sites[+g.dataset.i].url; m.show = 'web'; m.finding = false; }
      if (d) { const x = m.sites.splice(+d.dataset.i, 1)[0]; if (x && m.site === x.url) m.site = (m.sites[0] || {}).url || ''; }
      mpSave(); mpRenderList(); mpRenderShow();
    };
    // the site went to another page: a map page is kept for this game by itself
    if (!window.__twbMapUrl && hz() && hz().web && hz().web.onUrl) { window.__twbMapUrl = true; hz().web.onUrl((p) => { const m = curMap(); if (R && R.isConnected && R.querySelector('.mp-web') && m && showWeb(m) && p && p.url) keepMap(p.url, false); }); }
    R.querySelector('.mp-sw').onchange = (e) => { const m = m0(); if (!m || !m.sites) return; m.site = m.sites[e.target.checked ? 1 : 0].url; mpSave(); mpRenderList(); mpRenderShow(); };
    R.querySelector('.mp-wback').onclick = () => { webWant = 'back'; webSync(); };
    R.querySelector('.mp-wre').onclick = () => { webWant = 'reload'; webSync(); };
    R.querySelector('.mp-whome').onclick = () => { webWant = 'home'; webSync(); };
    clearInterval(webTimer);
    webTimer = setInterval(() => { if (!R || !R.isConnected || !R.querySelector('.mp-web')) { clearInterval(webTimer); webTimer = null; webSync(); return; } webSync(); }, 250);
    if (!window.__twbMapWeb) { window.__twbMapWeb = true; document.addEventListener('click', (e) => { if (e.target.closest('#menu, .close-book, .sb-close') && hz() && hz().web) { webShown = null; hz().web.hide(true).catch(() => {}); } }, true); }
    L.querySelector('.mp-img').onchange = (e) => { const m = m0(); const u = httpsUrl(e.target.value); if (!m || (e.target.value && !u)) return; m.img = u; mpSave(); mpRenderPic(); };
    L.querySelector('.mp-open').onclick = () => { const m = m0(); m && openOut(m.site); };
    L.querySelector('.mp-pick').onclick = async () => {
      const m = m0(); if (!m) return;
      if (hz()) { try { const src = await hz().mapPick(); if (src) { m.img = src; mpSave(); mpRenderList(); mpRenderPic(); } } catch {} return; }
      const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*';
      f.onchange = () => { if (f.files[0]) { m.img = URL.createObjectURL(f.files[0]); mpRenderPic(); } }; f.click();
    };
    L.querySelector('.mp-all').onclick = () => { const m = m0(); m && m.cats.forEach((c) => (c.on = true)); mpSave(); mpRenderCats(); mpRenderPins(); };
    L.querySelector('.mp-none').onclick = () => { const m = m0(); m && m.cats.forEach((c) => (c.on = false)); mpSave(); mpRenderCats(); mpRenderPins(); };
    L.querySelector('.mp-hidedone').onchange = (e) => { const m = m0(); if (!m) return; m.hideDone = e.target.checked; mpSave(); mpRenderPins(); };
    L.querySelector('.mp-reset').onclick = (e) => {
      const b = e.target; if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Sure?'; setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Reset ticks'; }, 2500); return; }
      const m = m0(); m && m.pins.forEach((p) => (p.done = false)); mpSave(); mpAll();
    };
    const addCat = () => { const m = m0(), i = L.querySelector('.mp-newcat'); if (!m || !i.value.trim()) return; const c = { id: uid(), name: i.value.trim(), color: COLORS[m.cats.length % COLORS.length], on: true }; m.cats.push(c); curCat = c.id; i.value = ''; mpSave(); mpRenderCats(); };
    L.querySelector('.mp-addcat').onclick = addCat;
    L.querySelector('.mp-newcat').onkeydown = (e) => { if (e.key === 'Enter') addCat(); };
    const cats = L.querySelector('.mp-cats');
    cats.onclick = (e) => {
      const row = e.target.closest('.mp-cat'); const m = m0(); if (!row || !m) return;
      const c = m.cats.find((x) => x.id === row.dataset.id);
      if (e.target.closest('.mp-eye')) { c.on = !c.on; mpSave(); mpRenderCats(); mpRenderPins(); }
      else if (e.target.closest('.mp-cdel')) {
        const b = e.target; if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = '?'; setTimeout(() => { b.classList.remove('sure'); b.textContent = '×'; }, 2500); return; }
        m.cats = m.cats.filter((x) => x !== c); m.pins = m.pins.filter((p) => p.cat !== c.id); mpSave(); mpRenderCats(); mpRenderPins();
      } else if (e.target.closest('.mp-cname')) {
        if (curCat === c.id) { c.on = true; m.cats.forEach((x) => (x.on = x.id === c.id)); mpSave(); mpRenderPins(); }   // a second click shows only this category
        curCat = c.id; mpRenderCats();
      }
    };
    cats.oninput = (e) => { if (!e.target.classList.contains('mp-col')) return; const m = m0(); const c = m.cats.find((x) => x.id === e.target.closest('.mp-cat').dataset.id); c.color = e.target.value; mpSave(); mpRenderPins(); };

    // the map view: drag to move, scroll to zoom, click a pin to tick it, click the map to place a pin
    const v = R.querySelector('.mp-view'), img = R.querySelector('.mp-pic');
    img.onload = () => mpFit();
    let drag = null;
    v.onpointerdown = (e) => { if (e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }; v.setPointerCapture(e.pointerId); };
    v.onpointermove = (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true; if (drag.moved) { view.x = drag.vx + dx; view.y = drag.vy + dy; mpApply(); v.classList.add('dragging'); } };
    v.onpointerup = (e) => {
      const d = drag; drag = null; v.classList.remove('dragging'); if (!d || d.moved) return;
      const m = m0(); if (!m || !m.img) return;
      const hit = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el.classList && el.classList.contains('mp-dot'));
      if (hit) {
        const p = m.pins.find((x) => x.id === hit.dataset.id);
        if (selPin === p.id || !placing) p.done = !p.done;
        selPin = p.id; mpSave(); mpRenderPins(); mpRenderCats(); mpRenderList(); return;
      }
      if (placing && curCat) {
        const r = img.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 100;
        if (x < 0 || y < 0 || x > 100 || y > 100) return;
        const c = m.cats.find((q) => q.id === curCat); c.on = true;
        const p = { id: uid(), x: +x.toFixed(3), y: +y.toFixed(3), cat: curCat, label: '', done: false }; m.pins.push(p); selPin = p.id;
        mpSave(); mpRenderPins(); mpRenderCats(); mpRenderList(); return;
      }
      selPin = ''; mpRenderPins();
    };
    v.onwheel = (e) => { e.preventDefault(); const r = v.getBoundingClientRect(); mpZoom(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX - r.left, e.clientY - r.top); };
    R.querySelector('.mp-zin').onclick = () => mpZoom(1.3);
    R.querySelector('.mp-zout').onclick = () => mpZoom(1 / 1.3);
    R.querySelector('.mp-fit').onclick = mpFit;
    R.querySelector('.mp-place').onclick = (e) => { placing = !placing; e.target.classList.toggle('on', placing); v.classList.toggle('placing', placing); mpRenderPins(); };
    const pb = R.querySelector('.mp-pin');
    pb.oninput = (e) => { const m = m0(), p = m && m.pins.find((x) => x.id === selPin); if (!p) return;
      if (e.target.classList.contains('mp-plabel')) { p.label = e.target.value; mpSave(); } };
    pb.onchange = (e) => { const m = m0(), p = m && m.pins.find((x) => x.id === selPin); if (!p) return;
      if (e.target.classList.contains('mp-pcat')) p.cat = e.target.value;
      if (e.target.classList.contains('mp-pdone')) p.done = e.target.checked;
      mpSave(); mpRenderPins(); mpRenderCats(); mpRenderList(); };
    pb.onclick = (e) => { if (!e.target.classList.contains('mp-pdel')) return; const m = m0(); m.pins = m.pins.filter((x) => x.id !== selPin); selPin = ''; mpSave(); mpRenderPins(); mpRenderCats(); mpRenderList(); };
    new ResizeObserver(() => { if (!view.fitted && img.naturalWidth && v.clientWidth) { view.fitted = true; mpFit(); } }).observe(v);
    mpAll();
  }

  /* =======================================================
     WIKI — like the maps: the wiki's own website shows on the right page (a view of its own),
     so every wiki works, not only the ones the book could read. Keep as many as you like, each with your own name.
     ======================================================= */
  const WIKI_TIPS = [['Star Citizen', 'https://starcitizen.tools/Main_Page'], ['World of Warcraft', 'https://warcraft.wiki.gg/wiki/Warcraft_Wiki'], ['Path of Exile 2', 'https://www.poe2wiki.net/wiki/Path_of_Exile_2_Wiki'],
    ['Diablo', 'https://diablo.fandom.com/wiki/Diablo_Wiki'], ["Baldur's Gate 3", 'https://bg3.wiki/wiki/Main_Page'], ['Terraria', 'https://terraria.wiki.gg/wiki/Terraria_Wiki'], ['Minecraft', 'https://minecraft.wiki/w/Minecraft_Wiki']];
  const wkOld = load('hawkzy-wikis', null);
  let wq = load('hawkzy-wiki-sites', null);
  if (!wq) {   // from the reader the book had before: your links and kept wikis become wikis of their own
    wq = { sel: '', list: [] };
    if (wkOld) {
      (wkOld.links || []).forEach((x) => x && httpsUrl(x.url) && wq.list.push({ id: uid(), name: x.name || '', game: x.game || '', url: x.url }));
      (wkOld.list || []).forEach((x) => x && httpsUrl(x.url) && !wq.list.some((y) => y.url === x.url) && wq.list.push({ id: uid(), name: x.name || '', game: '', url: x.url }));
    }
    save('hawkzy-wiki-sites', wq);
  }
  const wqSave = () => save('hawkzy-wiki-sites', wq);
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const curWiki = () => wq.list.find((w) => w.id === wq.sel) || wq.list[0];
  const wName = (w) => w.name || w.game || hostOf(w.url) || 'Wiki';

  const wikiLeft = () => `
    <section class="pane">
      <div class="pane-head"><h3>My wikis</h3><button class="chip wk-new" title="Add a wiki: give it a name and paste its link">+ Add wiki</button></div>
      <div class="pane-body">
        <div class="wk-add" hidden>
          <div class="frm two"><label>Name<input class="wk-an" maxlength="60" placeholder="e.g. SC ships, WoW quests" spellcheck="false"></label><label>Game<input class="wk-ag" maxlength="60" placeholder="optional" spellcheck="false" list="wk-games"></label></div>
          <label class="frm-row">Link<input class="wk-au" maxlength="600" placeholder="https://… any wiki page — it opens right in the book" spellcheck="false"></label>
          <div class="wk-abtns"><button class="gold-btn sm wk-asave">Add</button><button class="chip wk-acancel">Cancel</button><span class="muted-s wk-amsg"></span></div>
        </div>
        <datalist id="wk-games"></datalist>
        <div class="wk-list"></div>
        <div class="wk-tipsrow"><span class="muted-s">Ready-made:</span><span class="wk-tips"></span></div>
      </div>
    </section>
    <section class="pane wk-set">
      <div class="pane-head"><h3>Wiki</h3><button class="chip wk-del" title="Remove this wiki from the list">Delete</button></div>
      <div class="pane-body">
        <div class="frm two"><label>Name<input class="wk-name" maxlength="60" placeholder="Your name for it" spellcheck="false"></label><label>Game<input class="wk-game" maxlength="60" placeholder="optional" spellcheck="false" list="wk-games"></label></div>
        <label class="frm-row">Start page<span class="mp-row"><input class="wk-link" maxlength="600" placeholder="https://…" spellcheck="false"><button class="chip wk-out" title="Open it in your own browser">In browser</button></span></label>
        <div class="note">The wiki’s own website shows on the right page: search it, follow its links. Found a page you want to start on? Press “📌 Start here”.</div>
      </div>
    </section>`;
  const wikiRight = () => `
    <section class="pane grow mp-pane wk-pane">
      <div class="pane-head"><h3 class="wk-title">Wiki</h3>
        <span class="mp-webtools wk-tools"><button class="chip wk-start" title="Make the page that's showing this wiki's start page">📌 Start here</button><button class="ico wk-wback" title="Back">←</button><button class="ico wk-wre" title="Reload">⟳</button><button class="chip wk-whome" title="Back to this wiki's start page">Home</button></span>
      </div>
      <div class="pane-body mp-body"><div class="mp-web wk-web"><div class="mp-webwait wk-wait"></div></div></div>
    </section>`;

  function wkRender() {
    const w = curWiki();
    L.querySelector('.wk-list').innerHTML = wq.list.map((x) => `<div class="wk-item ${x === w ? 'on' : ''}" data-id="${x.id}">
        <img class="wk-fav" alt="" src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostOf(x.url))}&sz=32">
        <button class="wk-pick" title="${esc(x.url)}"><b>${esc(wName(x))}</b><small>${esc([x.game, hostOf(x.url)].filter(Boolean).join(' · '))}</small></button></div>`).join('')
      || '<div class="note">No wikis yet — press “+ Add wiki” or pick a ready-made one.</div>';
    const have = new Set(wq.list.map((x) => hostOf(x.url)));
    L.querySelector('.wk-tips').innerHTML = WIKI_TIPS.filter(([, u]) => !have.has(hostOf(u))).map(([n, u]) => `<button class="chip wk-tip" data-n="${esc(n)}" data-u="${esc(u)}">+ ${esc(n)}</button>`).join(' ') || '<span class="muted-s">all added</span>';
    L.querySelector('#wk-games').innerHTML = [...new Set([...wq.list.map((x) => x.game).filter(Boolean), ...WIKI_TIPS.map(([n]) => n)])].map((g) => `<option value="${esc(g)}">`).join('');
    const set = L.querySelector('.wk-set'); set.style.display = w ? '' : 'none';
    if (w) {
      const f = (c, v) => { const i = L.querySelector(c); if (document.activeElement !== i) i.value = v; };
      f('.wk-name', w.name || ''); f('.wk-game', w.game || ''); f('.wk-link', w.url || '');
    }
    R.querySelector('.wk-title').textContent = w ? wName(w) : 'Wiki';
    R.querySelector('.wk-tools').hidden = !w;
    R.querySelector('.wk-wait').innerHTML = !w ? 'Add a wiki on the left page.' : hz() ? `Opening <b>${esc(wName(w))}</b>…<small>If nothing shows, press ⟳ or “In browser”.</small>` : `<b>${esc(wName(w))}</b> shows here in the app.<small>(This is the browser preview.)</small>`;
  }
  /* keep the wiki site exactly over the right page (the same view the maps use) */
  let wkShown = null, wkBusy = false, wkWant = null, wkTimer = null;
  function wkSpot() {
    const box = R && R.isConnected && R.querySelector('.wk-web');
    if (!box || document.hidden) return null;
    const r = box.getBoundingClientRect();
    if (r.width < 60 || r.height < 60) return null;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!hit || !box.contains(hit)) return null;
    const k = window.devicePixelRatio || 1;
    return { x: (r.left + 1) * k, y: (r.top + 1) * k, w: (r.width - 2) * k, h: (r.height - 2) * k };
  }
  async function wkSync(force) {
    const api = hz() && hz().web; if (!api || wkBusy) return;
    const w = curWiki(), url = w ? httpsUrl(w.url) : '';
    const p = url ? wkSpot() : null;
    wkBusy = true;
    try {
      if (!p) { if (wkShown) { wkShown = null; await api.hide(!R || !R.isConnected || !R.querySelector('.wk-web')); } }
      else if (!wkShown || wkShown.url !== url || wkWant || force) { const go = wkWant; wkWant = null; await api.view(url, p, go); wkShown = { url, ...p }; }
      else if (Math.abs(wkShown.x - p.x) + Math.abs(wkShown.y - p.y) + Math.abs(wkShown.w - p.w) + Math.abs(wkShown.h - p.h) > 1) { await api.move(p); wkShown = { url, ...p }; }
    } catch { wkShown = null; }
    wkBusy = false;
  }
  function wikiInit() {
    stopMapWeb();
    if (!wq.sel && wq.list[0]) wq.sel = wq.list[0].id;
    const addBox = L.querySelector('.wk-add'), aq = (c) => addBox.querySelector(c);
    const showAdd = (on) => { addBox.hidden = !on; aq('.wk-amsg').textContent = ''; if (on) { aq('.wk-an').value = ''; aq('.wk-ag').value = ''; aq('.wk-au').value = ''; aq('.wk-an').focus(); } };
    L.querySelector('.wk-new').onclick = () => showAdd(addBox.hidden);
    aq('.wk-acancel').onclick = () => showAdd(false);
    const pick = (id) => { wq.sel = id; wqSave(); wkRender(); wkSync(true); };
    const addIt = () => {
      const v = aq('.wk-au').value.trim(), u = httpsUrl(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : 'https://' + v);
      if (!v || !u) { aq('.wk-amsg').textContent = 'Paste the wiki’s link (https://…)'; return aq('.wk-au').focus(); }
      const x = { id: uid(), name: aq('.wk-an').value.trim(), game: aq('.wk-ag').value.trim(), url: u };
      wq.list.push(x); showAdd(false); pick(x.id);
    };
    aq('.wk-asave').onclick = addIt;
    addBox.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') addIt(); if (e.key === 'Escape') showAdd(false); });
    L.querySelector('.wk-list').onclick = (e) => { const row = e.target.closest('.wk-item'); if (row) pick(row.dataset.id); };
    L.querySelector('.wk-list').addEventListener('error', (e) => { if (e.target.classList && e.target.classList.contains('wk-fav')) e.target.style.visibility = 'hidden'; }, true);
    L.querySelector('.wk-tips').onclick = (e) => { const b = e.target.closest('.wk-tip'); if (!b) return; const x = { id: uid(), name: b.dataset.n, game: b.dataset.n, url: b.dataset.u }; wq.list.push(x); pick(x.id); };
    // rename, game and start page: saved as you type
    const bindW = (c, k) => { L.querySelector(c).oninput = (e) => { const w = curWiki(); if (!w) return; w[k] = e.target.value.trim(); wqSave();
      wkRender(); }; };
    bindW('.wk-name', 'name'); bindW('.wk-game', 'game');
    L.querySelector('.wk-link').onchange = (e) => { const w = curWiki(), v = e.target.value.trim(), u = httpsUrl(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : 'https://' + v); if (!w || !u) return; w.url = u; wqSave(); wkRender(); wkSync(true); };
    L.querySelector('.wk-out').onclick = () => { const w = curWiki(); w && openOut(w.url); };
    L.querySelector('.wk-del').onclick = (e) => {
      const b = e.target; if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Sure?'; setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Delete'; }, 2500); return; }
      const w = curWiki(); wq.list = wq.list.filter((x) => x !== w); wq.sel = (wq.list[0] || {}).id || ''; wqSave(); wkRender(); wkSync(true);
    };
    R.querySelector('.wk-start').onclick = async () => { const w = curWiki(), a = hz() && hz().web; if (!w || !a) return; const u = await a.url().catch(() => ''); if (httpsUrl(u)) { w.url = u; wkShown = { ...(wkShown || {}), url: u }; wqSave(); wkRender(); } };
    R.querySelector('.wk-wback').onclick = () => { wkWant = 'back'; wkSync(); };
    R.querySelector('.wk-wre').onclick = () => { wkWant = 'reload'; wkSync(); };
    R.querySelector('.wk-whome').onclick = () => { wkWant = 'home'; wkSync(); };
    clearInterval(wkTimer);
    wkTimer = setInterval(() => { if (!R || !R.isConnected || !R.querySelector('.wk-web')) { clearInterval(wkTimer); wkTimer = null; wkSync(); return; } wkSync(); }, 250);
    wkShown = null; wkRender(); wkSync(true);
  }
  function stopWikiWeb() { clearInterval(wkTimer); wkTimer = null; wkShown = null; }
  function stopMapWeb() { clearInterval(webTimer); webTimer = null; webShown = null; }

  /* ---------- handed to Gaming Tools (menu5.js) ---------- */
  window.GtMore = Object.assign(window.GtMore || {}, {
    map: [mapLeft, mapRight, (l, r) => { L = l; R = r; mapInit(); }],
    wiki: [wikiLeft, wikiRight, (l, r) => { L = l; R = r; wikiInit(); }]
  });
})();
