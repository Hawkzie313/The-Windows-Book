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
  const newMap = () => ({ id: uid(), name: 'New map', game: '', site: '', img: '', hideDone: false,
    cats: STARTER.map((n, i) => ({ id: uid(), name: n, color: COLORS[i], on: true })), pins: [] });
  let mp = load('hawkzy-maps', null) || { sel: '', maps: [] };
  let view = { z: 1, x: 0, y: 0 }, placing = false, curCat = '', selPin = '';
  const curMap = () => mp.maps.find((m) => m.id === mp.sel) || mp.maps[0];
  const mpSave = () => save('hawkzy-maps', mp);

  const mapLeft = () => `
    <section class="pane">
      <div class="pane-head"><h3>Maps</h3><button class="chip mp-new">+ New map</button></div>
      <div class="pane-body"><div class="mp-list"></div></div>
    </section>
    <section class="pane mp-set">
      <div class="pane-head"><h3>Map</h3><button class="chip mp-del" title="Delete this map">Delete</button></div>
      <div class="pane-body">
        <div class="frm two"><label>Name<input class="mp-name" placeholder="Stanton system"></label><label>Game<input class="mp-game" placeholder="Star Citizen"></label></div>
        <label class="frm-row">Map site link<span class="mp-row"><input class="mp-site" placeholder="https://… the game's interactive map site"><button class="chip mp-open" title="Open the map site in the browser">Open</button></span></label>
        <label class="frm-row">Map picture<span class="mp-row"><input class="mp-img" placeholder="https://… a picture link, or choose a file"><button class="chip mp-pick">Choose…</button></span></label>
        <div class="note">Tip: on the map site, right-click the map picture and copy its picture link, or save a screenshot of the map and choose it here.</div>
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
        <span class="mp-tools"><button class="chip mp-place" title="Click on the map to put pins of the chosen category">+ Place pins</button><button class="ico mp-zin" title="Zoom in">+</button><button class="ico mp-zout" title="Zoom out">−</button><button class="chip mp-fit">Fit</button></span></div>
      <div class="pane-body mp-body">
        <div class="mp-view"><div class="mp-stage"><img class="mp-pic" alt="" draggable="false"><div class="mp-pins"></div></div><div class="mp-empty note">Choose a map picture on the left to start.</div></div>
        <div class="mp-pin"></div>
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
  const mpAll = () => { mpRenderList(); mpRenderCats(); mpRenderPic(); mpRenderPins(); };

  function mapInit() {
    if (!mp.maps.length) { mp.maps.push(newMap()); mp.sel = mp.maps[0].id; }
    const m0 = () => curMap();
    L.querySelector('.mp-new').onclick = () => { const m = newMap(); mp.maps.push(m); mp.sel = m.id; selPin = ''; mpSave(); mpAll(); L.querySelector('.mp-name').select(); };
    L.querySelector('.mp-list').onclick = (e) => { const b = e.target.closest('.mp-item'); if (!b) return; mp.sel = b.dataset.id; selPin = ''; mpSave(); mpAll(); setTimeout(mpFit, 60); };
    L.querySelector('.mp-del').onclick = (e) => {
      const b = e.target; if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Sure?'; setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Delete'; }, 2500); return; }
      const m = m0(); if (!m) return; if (hz() && m.img.startsWith('http://twbimg.localhost/map/')) hz().mapForget(m.img).catch(() => {});
      mp.maps = mp.maps.filter((x) => x !== m); mp.sel = (mp.maps[0] || {}).id || ''; selPin = ''; mpSave(); mpAll();
    };
    const bind = (cls, key, after) => (L.querySelector(cls).oninput = (e) => { const m = m0(); if (!m) return; m[key] = e.target.value; mpSave(); after && after(); });
    bind('.mp-name', 'name', () => { mpRenderPic(); L.querySelector(`.mp-item[data-id="${mp.sel}"] b`).textContent = m0().name || 'Map'; });
    bind('.mp-game', 'game');
    bind('.mp-site', 'site');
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
     WIKI
     ======================================================= */
  const WIKI_TIPS = [['Star Citizen', 'https://starcitizen.tools/Main_Page'], ['World of Warcraft', 'https://warcraft.wiki.gg/wiki/Warcraft_Wiki'], ['Path of Exile 2', 'https://www.poe2wiki.net/wiki/Path_of_Exile_2_Wiki'],
    ['Diablo', 'https://diablo.fandom.com/wiki/Diablo_Wiki'], ["Baldur's Gate 3", 'https://bg3.wiki/wiki/Main_Page'], ['Terraria', 'https://terraria.wiki.gg/wiki/Terraria_Wiki'], ['Minecraft', 'https://minecraft.wiki/w/Minecraft_Wiki']];
  let wk = load('hawkzy-wikis', null) || { list: [], sel: '' };
  let page = null, back = [], fwd = [], busy = 0;
  const wkSave = () => save('hawkzy-wikis', wk);

  const wikiLeft = () => `
    <section class="pane">
      <div class="pane-head"><h3>Wikis</h3></div>
      <div class="pane-body">
        <div class="wk-list"></div>
        <div class="mp-row"><input class="wk-url" placeholder="Paste a wiki page link (https://…)"><button class="chip wk-go">Open</button></div>
        <div class="wk-tips"></div>
        <div class="note">Works with game wikis built on MediaWiki: Fandom, wiki.gg, starcitizen.tools, poe2wiki and most others.</div>
      </div>
    </section>
    <section class="pane">
      <div class="pane-head"><h3>Search this wiki</h3></div>
      <div class="pane-body"><input class="wk-q" placeholder="Search…"><div class="wk-res"></div></div>
    </section>
    <section class="pane grow">
      <div class="pane-head"><h3>Contents</h3></div>
      <div class="pane-body"><div class="wk-toc"></div></div>
    </section>`;

  const wikiRight = () => `
    <section class="pane grow wk-pane">
      <div class="pane-head"><span class="wk-nav"><button class="ico wk-back" title="Back">‹</button><button class="ico wk-fwd" title="Forward">›</button></span><h3 class="wk-title">Wiki</h3>
        <span class="wk-tools"><button class="chip wk-keep" title="Keep this wiki in the list">☆ Keep</button><button class="chip wk-site" title="Open this page on the wiki's own site">Open on site</button></span></div>
      <div class="pane-body wk-body"><div class="wk-art"><div class="note">Paste a page link from a game wiki on the left, or pick a wiki below it.</div></div></div>
    </section>`;

  // the article from the wiki, cleaned: no scripts, no styles of its own, pictures made safe, links kept in the book
  function clean(html, base) {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html'), root = doc.body.firstElementChild;
    root.querySelectorAll('script,style,link,meta,iframe,object,embed,form,input,button,textarea,select,noscript,audio,video,svg,.mw-editsection,.printfooter,.mw-empty-elt,.navbox-styles,.noprint,.toc,#toc,.mw-references-wrap .mw-cite-backlink').forEach((n) => n.remove());
    root.querySelectorAll('*').forEach((el) => {
      for (const a of [...el.attributes]) {
        const n = a.name.toLowerCase();
        if (n.startsWith('on') || n === 'style' || n === 'srcset' || n === 'sizes' || n === 'id' && !/^[\w.-]+$/.test(a.value)) el.removeAttribute(a.name);
      }
      if (el.tagName === 'IMG') {
        let s = el.getAttribute('data-src') || el.getAttribute('src') || '';
        if (s.startsWith('//')) s = 'https:' + s; else if (s.startsWith('/')) s = base.origin + s;
        if (!/^https:\/\//.test(s)) { el.remove(); return; }
        el.setAttribute('src', s); el.setAttribute('loading', 'lazy'); el.removeAttribute('data-src');
        const w = +el.getAttribute('width'); if (w > 0) el.style.width = Math.min(w, 640) + 'px';
        el.removeAttribute('height');
      }
      if (el.tagName === 'A') {
        const h = el.getAttribute('href') || '';
        el.removeAttribute('target');
        if (el.classList.contains('image') || el.classList.contains('mw-file-description') || /\/(File|Image|Datei|Fichier):/i.test(h)) { el.removeAttribute('href'); return; }
        if (h.startsWith('#')) { el.dataset.anchor = h.slice(1); el.setAttribute('href', '#'); return; }
        let u; try { u = new URL(h, base); } catch { el.removeAttribute('href'); return; }
        if (u.protocol !== 'https:' && u.protocol !== 'http:') { el.removeAttribute('href'); return; }
        if (u.host === base.host && !/\/(api|index|load)\.php$/.test(u.pathname) && !u.searchParams.has('action')) {
          const t = u.searchParams.get('title') || u.pathname.replace(/^\/(wiki|w)\//, '/').replace(/^\//, '');
          el.dataset.page = decodeURIComponent(t).replace(/_/g, ' ');
          if (u.hash) el.dataset.hash = u.hash.slice(1);
        } else el.dataset.out = u.href;
        el.setAttribute('href', '#');
      }
    });
    return root.innerHTML;
  }
  const baseOf = (api) => { const u = new URL(api); return new URL(u.origin + '/'); };
  const pageUrl = (api, title) => { const u = new URL(api); const pre = u.pathname.replace(/api\.php$/, ''); const path = pre === '/' && /fandom|wiki\.gg|poe2wiki|bg3\.wiki/.test(u.host) ? '/wiki/' : pre === '/w/' ? (u.host === 'minecraft.wiki' ? '/w/' : '/wiki/') : pre; return u.origin + path + encodeURIComponent(title.replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%3A/g, ':'); };

  // without the app core (the preview in a normal browser) the wiki API is called directly; MediaWiki allows that with origin=*
  async function direct(api, params) {
    const u = new URL(api); Object.entries({ ...params, format: 'json', formatversion: '2', origin: '*' }).forEach(([k, v]) => u.searchParams.set(k, v));
    const j = await (await fetch(u)).json(); return j;
  }
  async function fetchByUrl(url) {
    if (hz()) return hz().wiki(url);
    const u = new URL(url); const t = decodeURIComponent(u.searchParams.get('title') || u.pathname.replace(/^\/(wiki|w)\//, '/').replace(/^\//, '')).replace(/_/g, ' ') || 'Main Page';
    for (const p of ['/api.php', '/w/api.php']) { try { return await fetchByTitle(u.origin + p, t); } catch (e) { var last = e; } }
    throw last;
  }
  async function fetchByTitle(api, title) {
    if (hz()) return hz().wikiPage(api, title);
    const j = await direct(api, { action: 'parse', page: title, prop: 'text|displaytitle|sections', redirects: '1', disableeditsection: '1', disabletoc: '1' });
    if (!j.parse) throw new Error((j.error && j.error.info) || 'no such page');
    return { api, title: j.parse.title, display: j.parse.displaytitle, html: j.parse.text, sections: j.parse.sections };
  }
  async function search(api, q) {
    if (hz()) return hz().wikiSearch(api, q);
    const j = await direct(api, { action: 'opensearch', search: q, limit: '12', namespace: '0' }); return j[1] || [];
  }

  function wkRenderList() {
    const cur = page && page.api;
    L.querySelector('.wk-list').innerHTML = wk.list.map((w, i) => `<div class="wk-item ${w.api === cur ? 'on' : ''}" data-i="${i}"><button class="wk-open" title="${esc(w.url)}">${esc(w.name)}</button><button class="del show wk-del" title="Remove">×</button></div>`).join('');
    const have = new Set(wk.list.map((w) => new URL(w.url).host));
    L.querySelector('.wk-tips').innerHTML = WIKI_TIPS.filter(([, u]) => !have.has(new URL(u).host)).map(([n, u]) => `<button class="chip wk-tip" data-u="${u}">${esc(n)}</button>`).join(' ');
  }
  function wkRenderPage() {
    const art = R.querySelector('.wk-art');
    R.querySelector('.wk-back').disabled = !back.length; R.querySelector('.wk-fwd').disabled = !fwd.length;
    if (!page) return;
    const tmp = document.createElement('div'); tmp.innerHTML = page.display || page.title;
    R.querySelector('.wk-title').textContent = tmp.textContent || page.title;
    art.innerHTML = `<div class="wk-host muted-s">${esc(new URL(page.api).host)}</div>` + clean(page.html, baseOf(page.api));
    R.querySelector('.wk-body').scrollTop = 0;
    L.querySelector('.wk-toc').innerHTML = (page.sections || []).filter((s) => +s.toclevel <= 2).map((s) => `<button class="wk-sec l${s.toclevel}" data-a="${esc(s.anchor)}">${esc(String(s.line).replace(/<[^>]+>/g, ''))}</button>`).join('') || '<div class="note">No sections.</div>';
    const kept = wk.list.some((w) => w.api === page.api);
    R.querySelector('.wk-keep').textContent = kept ? '★ Kept' : '☆ Keep';
    wkRenderList();
  }
  async function go(fn, push = true) {
    const art = R.querySelector('.wk-art'), my = ++busy;
    art.classList.add('loading');
    try {
      const p = await fn(); if (my !== busy) return;
      if (push && page) { back.push({ api: page.api, title: page.title }); fwd = []; }
      page = p; wk.last = { api: p.api, title: p.title }; wkSave(); wkRenderPage();
    } catch (e) {
      if (my !== busy) return;
      art.innerHTML = `<div class="note">Could not open that page: ${esc(e && e.message || e)}.</div>`;
    } finally { art.classList.remove('loading'); }
  }
  const scrollToAnchor = (a) => { const el = R.querySelector(`.wk-art [id="${CSS.escape(a)}"]`); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); };

  function wikiInit() {
    const urlIn = L.querySelector('.wk-url');
    const openUrl = (u) => { const x = httpsUrl(u); if (!x) { urlIn.focus(); return; } go(() => fetchByUrl(x)); };
    L.querySelector('.wk-go').onclick = () => openUrl(urlIn.value);
    urlIn.onkeydown = (e) => { if (e.key === 'Enter') openUrl(urlIn.value); };
    L.querySelector('.wk-tips').onclick = (e) => { const b = e.target.closest('.wk-tip'); if (b) openUrl(b.dataset.u); };
    L.querySelector('.wk-list').onclick = (e) => {
      const row = e.target.closest('.wk-item'); if (!row) return; const w = wk.list[+row.dataset.i];
      if (e.target.closest('.wk-del')) { wk.list.splice(+row.dataset.i, 1); wkSave(); wkRenderList(); if (page) wkRenderPage(); return; }
      go(() => fetchByTitle(w.api, w.home || 'Main Page').catch(() => fetchByUrl(w.url)));
    };
    let qt = 0;
    L.querySelector('.wk-q').oninput = (e) => {
      clearTimeout(qt); const q = e.target.value.trim(), box = L.querySelector('.wk-res');
      if (!page || !q) { box.innerHTML = page ? '' : '<div class="note">Open a wiki first.</div>'; return; }
      qt = setTimeout(async () => { try { const r = await search(page.api, q); box.innerHTML = r.map((t) => `<button class="wk-hit" data-t="${esc(t)}">${esc(t)}</button>`).join('') || '<div class="note">Nothing found.</div>'; } catch { box.innerHTML = '<div class="note">Search failed.</div>'; } }, 300);
    };
    L.querySelector('.wk-res').onclick = (e) => { const b = e.target.closest('.wk-hit'); if (b && page) go(() => fetchByTitle(page.api, b.dataset.t)); };
    L.querySelector('.wk-toc').onclick = (e) => { const b = e.target.closest('.wk-sec'); if (b) scrollToAnchor(b.dataset.a); };
    R.querySelector('.wk-art').onclick = (e) => {
      const a = e.target.closest('a'); if (!a) return; e.preventDefault();
      if (a.dataset.anchor) scrollToAnchor(a.dataset.anchor);
      else if (a.dataset.page && page) { const h = a.dataset.hash; go(() => fetchByTitle(page.api, a.dataset.page)).then(() => h && setTimeout(() => scrollToAnchor(h), 80)); }
      else if (a.dataset.out) openOut(a.dataset.out);
    };
    R.querySelector('.wk-back').onclick = () => { if (!back.length) return; const b = back.pop(); if (page) fwd.push({ api: page.api, title: page.title }); go(() => fetchByTitle(b.api, b.title), false); };
    R.querySelector('.wk-fwd').onclick = () => { if (!fwd.length) return; const f = fwd.pop(); if (page) back.push({ api: page.api, title: page.title }); go(() => fetchByTitle(f.api, f.title), false); };
    R.querySelector('.wk-site').onclick = () => page && openOut(pageUrl(page.api, page.title));
    R.querySelector('.wk-keep').onclick = () => {
      if (!page) return; const i = wk.list.findIndex((w) => w.api === page.api);
      if (i >= 0) wk.list.splice(i, 1);
      else wk.list.push({ name: new URL(page.api).host.replace(/^www\./, '').replace(/\.(fandom\.com|wiki\.gg)$/, (m) => ' ' + m.slice(1)), api: page.api, url: pageUrl(page.api, page.title), home: page.title });
      wkSave(); wkRenderPage();
    };
    wkRenderList(); wkRenderPage();
    if (wk.last && !page) go(() => fetchByTitle(wk.last.api, wk.last.title), false);
  }

  /* ---------- handed to Gaming Tools (menu5.js) ---------- */
  window.GtMore = {
    map: [mapLeft, mapRight, (l, r) => { L = l; R = r; mapInit(); }],
    wiki: [wikiLeft, wikiRight, (l, r) => { L = l; R = r; wikiInit(); }]
  };
})();
