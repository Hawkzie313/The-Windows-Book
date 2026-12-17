/* =========================================================
   Gaming › Achievements — every achievement of every game.
   Steam games come from Steam's own files on this PC (achieve.rs);
   a game from another store can be followed too: the book takes its
   list from Steam and you tick off what you have.
   menu6 calls left / right / click / input for its panel 'ach'.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const api = () => (window.hawkzy && window.hawkzy.ach) || DEMO;
  const pct = (a, b) => (b ? Math.floor(a / b * 100) : 0);
  const date = (t) => (t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  // made-up games for the browser preview
  const DEMO = {
    list: async () => ({ steam: true, accounts: 2, games: [
      { id: '1145350', name: 'Hades II', got: 31, total: 50, last: Date.now() - 2 * 864e5, list: true },
      { id: '413150', name: 'Stardew Valley', got: 49, total: 49, last: Date.now() - 90 * 864e5, list: true },
      { id: '1245620', name: 'ELDEN RING', got: 12, total: 42, last: Date.now() - 9 * 864e5, list: true },
      { id: '620', name: 'Portal 2', got: 0, total: 51, last: 0, list: true }],
      recent: [{ id: '1145350', game: 'Hades II', name: 'Night and Day', text: 'Reach the surface', icon: '', at: Date.now() - 2 * 864e5 }] }),
    game: async () => ({ local: true, list: Array.from({ length: 24 }, (_, i) => ({ key: 'a' + i, name: ['First Blood', 'Night and Day', 'The Long Road Home', 'Collector'][i % 4] + ' ' + (i + 1), text: 'Finish the trial without being hit', hidden: i % 7 === 3, got: i % 3 === 0, at: i % 3 === 0 ? Date.now() - i * 864e5 : 0, icon: '', gray: '', pct: Math.round(90 - i * 3.7) })) })
  };

  let data = null, err = '', busy = false, at = 0, changed = () => {};
  let sel = load('twb-ach-sel', ''), q = '', show = load('twb-ach-show', 'all'), sort = load('twb-ach-sort', 'last'), all = load('twb-ach-all', false);
  let rShow = 'all', rSort = load('twb-ach-rsort', 'got');
  const open = new Set();
  let own = load('twb-ach-own', []);                  // followed by hand: { id, name, total, done: { key: when } }
  const lists = new Map();                            // appid → { list, local } | { err } | { busy }
  let adding = false, addQ = '', addHits = null, addT = 0;

  async function fetchAll(force) {
    if (busy || (!force && data && Date.now() - at < 60000)) return;
    busy = true;
    if (force) lists.clear();
    try { data = await api().list(all); err = ''; } catch (e) { err = (e && e.message) || String(e); }
    at = Date.now(); busy = false; changed();
  }
  async function fetchGame(id) {
    if (lists.has(id)) return;
    lists.set(id, { busy: true });
    let d; try { d = await api().game(id, all); } catch (e) { d = { err: (e && e.message) || String(e) }; }
    lists.set(id, d);
    const o = own.find((x) => x.id === id);
    if (o && d.list && o.total !== d.list.length) { o.total = d.list.length; save('twb-ach-own', own); }
    changed();
  }
  const games = () => {
    const st = data ? data.games : [];
    return [...st, ...own.filter((o) => !st.some((g) => g.id === o.id)).map((o) => ({ id: o.id, name: o.name, got: Object.keys(o.done).length, total: o.total || 0, last: Math.max(0, ...Object.values(o.done)), list: true, own: true }))];
  };
  const share = (g) => g.got / (g.total || 1), fin = (g) => g.total > 0 && g.got >= g.total;
  const SORTS = {
    last: ['Newest unlocked', (a, b) => b.last - a.last || b.got - a.got],
    near: ['Closest to finished', (a, b) => fin(a) - fin(b) || share(b) - share(a)],
    got: ['Most unlocked', (a, b) => b.got - a.got],
    name: ['Name', (a, b) => a.name.localeCompare(b.name)]
  };
  const SHOWS = { all: ['All', () => true], going: ['In progress', (g) => g.got > 0 && !fin(g)], done: ['Finished', fin], none: ['Not started', (g) => !g.got] };
  if (!SORTS[sort]) sort = 'last';
  if (!SHOWS[show]) show = 'all';
  const list = () => games().filter((g) => SHOWS[show][1](g) && (!q || g.name.toLowerCase().includes(q.toLowerCase()))).sort(SORTS[sort][1]);
  const bar = (g) => `<span class="ac-bar ${fin(g) ? 'full' : ''}"><i style="width:${pct(g.got, g.total)}%"></i></span>`;
  const capsule = (id) => `<img class="ac-cap" data-hide src="https://cdn.cloudflare.steamstatic.com/steam/apps/${esc(id)}/capsule_184x69.jpg" alt="" loading="lazy">`;

  function left(L, morph) {
    fetchAll();
    const gs = games(), sum = (l, k) => l.reduce((a, g) => a + g[k], 0), begun = gs.filter((g) => g.got);
    morph(L.querySelector('.gm-sum'), `
      <div class="stat"><label>Unlocked</label><b class="gold">${data ? sum(gs, 'got').toLocaleString('en-GB') : '…'}</b></div>
      <div class="stat"><label>Games finished</label><b>${data ? gs.filter(fin).length : '…'}</b></div>
      <div class="stat"><label>In games you started</label><b>${data ? pct(sum(begun, 'got'), sum(begun, 'total')) + '%' : '…'}</b></div>`);
    const n = L.querySelector('.gm-note');
    if (!n.querySelector('.ac-tools')) n.innerHTML = `<div class="ac-tools"><input class="ac-q" placeholder="Find a game…" aria-label="Find a game"><span class="seg ac-show"></span>
      <select class="ac-sort" aria-label="Sort the games">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select>
      <button class="chip ac-add" title="Keep track of a game from Epic, Battle.net, GOG, Xbox or a disc">+ Other game</button><span class="ac-accs"></span></div>`;
    if (document.activeElement !== n.querySelector('.ac-q')) n.querySelector('.ac-q').value = q;
    n.querySelector('.ac-sort').value = sort;
    n.querySelector('.ac-show').innerHTML = Object.entries(SHOWS).map(([k, v]) => `<button class="chip ${show === k ? 'on' : ''}" data-acshow="${k}">${v[0]}</button>`).join('');
    n.querySelector('.ac-accs').innerHTML = data && data.accounts > 1 ? `<button class="chip ${all ? 'on' : ''}" data-acall title="Count the achievements of every Steam account used on this PC together">All ${data.accounts} Steam accounts</button>` : '';
    morph(L.querySelector('.gm-grid'), !data ? `<p class="muted-s gm-fgempty">${err ? esc(err) : 'Reading your achievements…'}</p>` : `<div class="gm-sl ac-list">${list().map((g) => `
      <button class="ac-row ${g.id === sel ? 'on' : ''}" data-ac="${esc(g.id)}" title="${esc(g.name)}">
        <span class="ac-pic">${capsule(g.id)}</span>
        <span class="ac-main"><b>${esc(g.name)}</b>${bar(g)}</span>
        <span class="ac-num"><b>${g.got}<small>/${g.total}</small></b><small>${fin(g) ? '★ Finished' : pct(g.got, g.total) + '%'}${g.own ? ' · by hand' : ''}</small></span></button>`).join('')
      || `<p class="muted-s gm-fgempty">${data.steam || own.length ? 'No games here.' : 'Steam isn’t on this PC. Press + Other game to follow a game by hand.'}</p>`}</div>`);
  }

  const face = (a, got) => {
    const u = got ? a.icon : (a.gray || a.icon);
    return `<span class="ac-ic ${got ? 'got' : ''}"><i>${got ? '★' : '☆'}</i>${/^https:\/\//.test(u || '') ? `<img data-hide src="${esc(u)}" alt="" loading="lazy">` : ''}</span>`;
  };
  const rare = (p) => (p == null ? '' : `<span class="ac-rare ${p < 5 ? 'r3' : p < 15 ? 'r2' : p < 40 ? 'r1' : ''}" title="${p}% of the players have this">${p < 5 ? '◆ Very rare' : p < 15 ? '◆ Rare' : p < 40 ? 'Uncommon' : 'Common'} · ${p}%</span>`);

  function rightAdd(box, morph) {
    if (!box.querySelector('.ac-addq')) box.innerHTML = `<section class="pane grow"><div class="pane-head"><h3>Follow another game</h3><button class="chip" data-acback>← Back</button></div><div class="pane-body">
      <p class="muted-s">For games outside Steam: Epic, Battle.net, GOG, Xbox, a disc. Those stores keep achievements only on their own servers, so the book takes the game’s list from Steam and you tick off what you have.</p>
      <input class="ac-addq" placeholder="Name of the game…" aria-label="Name of the game"><div class="ac-hits"></div></div></section>`;
    morph(box.querySelector('.ac-hits'), addQ.length < 2 ? '' : !addHits ? '<p class="muted-s">Looking…</p>' : addHits.map((h) => `<button class="ac-row" data-acnew="${esc(h.appid)}" data-name="${esc(h.name)}"><span class="ac-pic">${capsule(h.appid)}</span><span class="ac-main"><b>${esc(h.name)}</b></span><span class="chip">+ Follow</span></button>`).join('') || '<p class="muted-s">Steam has no game with that name, so there is no list to take.</p>');
  }
  const R_SORT = {
    got: ['Newest unlocked', (a, b) => b.got - a.got || b.at - a.at || (b.pct || 0) - (a.pct || 0)],
    easy: ['Easiest first', (a, b) => (b.pct || 0) - (a.pct || 0)],
    rare: ['Rarest first', (a, b) => (a.pct ?? 101) - (b.pct ?? 101)],
    name: ['Name', (a, b) => a.name.localeCompare(b.name)]
  };
  function right(box, morph) {
    if (adding) return rightAdd(box, morph);
    const g = games().find((x) => x.id === sel);
    if (!g) {
      const near = games().filter((x) => x.got && !fin(x)).sort(SORTS.near[1]).slice(0, 5);
      box.innerHTML = `<section class="pane"><div class="pane-head"><h3>Closest to finished</h3></div><div class="pane-body ac-near">${near.map((x) => `<button class="ac-row" data-ac="${esc(x.id)}"><span class="ac-pic">${capsule(x.id)}</span><span class="ac-main"><b>${esc(x.name)}</b>${bar(x)}</span><span class="ac-num"><b>${x.total - x.got}</b><small>to go</small></span></button>`).join('') || '<p class="muted-s">Nothing started yet.</p>'}</div></section>
        <section class="pane grow"><div class="pane-head"><h3>Newest unlocked</h3><button class="chip" data-acnow>⟳ Look again</button></div><div class="pane-body ac-recent">${((data && data.recent) || []).map((r) => `<button class="ac-a got" data-ac="${esc(r.id)}">${face(r, true)}<span class="ac-t"><b>${esc(r.name)}</b><small>${esc(r.game)}${r.text ? ' · ' + esc(r.text) : ''}</small></span><span class="ac-when">${date(r.at)}</span></button>`).join('') || '<p class="muted-s">Nothing unlocked yet.</p>'}</div></section>`;
      return;
    }
    if (!lists.has(g.id)) fetchGame(g.id);
    const d = lists.get(g.id) || {}, o = own.find((x) => x.id === g.id), hand = !!d.list && !d.local, tick = hand && o;
    const items = (d.list || []).map((a) => (tick ? { ...a, got: !!o.done[a.key], at: o.done[a.key] || 0 } : a));
    const l = items.filter((a) => rShow === 'all' || (rShow === 'got') === !!a.got).sort((R_SORT[rSort] || R_SORT.got)[1]);
    const next = items.filter((a) => !a.got && !a.hidden).sort(R_SORT.easy[1])[0];
    const old = box.querySelector('.ac-items'), keep = old && old.dataset.g === g.id ? old.scrollTop : 0, tag = tick ? 'label' : 'div';
    box.innerHTML = `<section class="pane grow ac-gpane"><div class="pane-head"><h3>${esc(g.name)}</h3><button class="chip" data-acback>← All games</button></div><div class="pane-body">
      <div class="ac-top"><b class="ac-big">${pct(g.got, g.total)}%</b><div><span>${g.got} of ${g.total} unlocked${g.last ? ` · last ${date(g.last)}` : ''}</span>${bar(g)}${next && !fin(g) ? `<small>Easiest one left: <b>${esc(next.name)}</b>${next.pct != null ? ` (${next.pct}% of players have it)` : ''}</small>` : ''}</div></div>
      <div class="ac-tools"><span class="seg">${[['all', 'All'], ['got', 'Unlocked'], ['left', 'Still to get']].map(([k, t]) => `<button class="chip ${rShow === k ? 'on' : ''}" data-acr="${k}">${t}</button>`).join('')}</span>
        <select class="ac-rsort" aria-label="Sort the achievements">${Object.entries(R_SORT).map(([k, v]) => `<option value="${k}" ${k === rSort ? 'selected' : ''}>${v[0]}</option>`).join('')}</select>
        ${o ? '<button class="chip" data-acdrop title="Stop following this game and forget the ticks">Stop following</button>' : ''}</div>
      ${hand && !o ? '<p class="muted-s">Steam keeps only the numbers of this game here. Open the game once on this PC and the list comes back with yours marked.</p>' : ''}
      <div class="ac-items" data-g="${esc(g.id)}">${d.busy || !d.list && !d.err ? '<p class="muted-s">Opening the list…</p>' : d.err ? `<p class="muted-s">${esc(d.err)}</p>` : l.map((a) => {
        const hid = a.hidden && !a.got && !open.has(g.id + a.key);
        return `<${tag} class="ac-a ${a.got ? 'got' : ''}">${tick ? `<input type="checkbox" data-actick="${esc(a.key)}" ${a.got ? 'checked' : ''} aria-label="${esc(a.name)}">` : ''}${face(a, a.got)}<span class="ac-t"><b>${esc(a.name)}</b><small>${hid ? `<button class="linkish" data-acsee="${esc(a.key)}">Hidden: show what it is</button>` : esc(a.text || (a.hidden ? 'Hidden: Steam does not tell how' : ''))}</small></span><span class="ac-when">${a.got && a.at ? date(a.at) : ''}${rare(a.pct)}</span></${tag}>`;
      }).join('') || '<p class="muted-s">Nothing here.</p>'}</div></div></section>`;
    box.querySelector('.ac-items').scrollTop = keep;
  }

  function pick(id) { sel = id; adding = false; rShow = 'all'; save('twb-ach-sel', sel); changed(); }
  function click(e) {
    const t = (s) => e.target.closest(s);
    let b;
    if ((b = t('[data-acsee]'))) { e.preventDefault(); open.add(sel + b.dataset.acsee); return changed(); }
    if ((b = t('[data-acnew]'))) {
      const id = b.dataset.acnew;
      if (!own.some((x) => x.id === id) && !(data && data.games.some((g) => g.id === id))) { own.push({ id, name: b.dataset.name, total: 0, done: {} }); save('twb-ach-own', own); }
      return pick(id);
    }
    if ((b = t('[data-ac]'))) return pick(b.dataset.ac);
    if ((b = t('[data-acshow]'))) { show = b.dataset.acshow; save('twb-ach-show', show); return changed(true); }
    if (t('[data-acall]')) { all = !all; save('twb-ach-all', all); return fetchAll(true); }
    if ((b = t('[data-acr]'))) { rShow = b.dataset.acr; return changed(); }
    if (t('.ac-add')) { adding = true; addQ = ''; addHits = null; changed(); const i = document.querySelector('.ac-addq'); if (i) i.focus(); return; }
    if (t('[data-acback]')) return pick('');
    if (t('[data-acnow]')) return fetchAll(true);
    if ((b = t('[data-acdrop]'))) {
      if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Sure?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('sure'); b.textContent = 'Stop following'; } }, 2500); return; }
      own = own.filter((x) => x.id !== sel); save('twb-ach-own', own); pick('');
    }
  }
  function input(e) {
    const t = e.target;
    if (t.classList.contains('ac-q')) { q = t.value; return changed(true); }
    if (t.classList.contains('ac-sort')) { sort = t.value; save('twb-ach-sort', sort); return changed(true); }
    if (t.classList.contains('ac-rsort')) { rSort = t.value; save('twb-ach-rsort', rSort); return changed(); }
    if (t.dataset.actick != null && e.type === 'change') {
      const o = own.find((x) => x.id === sel); if (!o) return;
      if (t.checked) o.done[t.dataset.actick] = Date.now(); else delete o.done[t.dataset.actick];
      save('twb-ach-own', own); return changed();
    }
    if (t.classList.contains('ac-addq') && e.type === 'input') {
      addQ = t.value.trim(); addHits = null; clearTimeout(addT); changed();
      const w = window.hawkzy && window.hawkzy.wish;
      if (addQ.length > 1 && w) addT = setTimeout(async () => { const k = addQ; let r = []; try { r = await w.search(k); } catch {} if (k === addQ) { addHits = (r || []).filter((x) => x.appid).slice(0, 12); changed(); } }, 400);
    }
  }
  // a picture that isn't there leaves its place to the drawing behind it
  document.addEventListener('error', (e) => { if (e.target && e.target.matches && e.target.matches('img[data-hide]')) e.target.style.visibility = 'hidden'; }, true);

  window.TwbAch = { left, right, click, input, setup(f) { changed = f; } };
})();
