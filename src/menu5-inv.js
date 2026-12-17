/* =========================================================
   Gaming Tools › My Inventory — your items in games, found by the book itself.
   Steam: every game of yours that keeps items in Steam's inventory (ginv.rs asks Steam which ones).
   Guild Wars 2: the official API with your own key. Read only: nothing is traded or sold from here.
   ========================================================= */
(function () {
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const big = (n) => (+n || 0).toLocaleString('en-GB').replace(/,/g, ' ');
  const why = (e) => String((e && e.message) || e);
  const toast = (m, i) => window.TwbSoft && window.TwbSoft.toast(m, i);
  const DEMO = {
    games: async () => ({ games: [{ id: '730/2', name: 'Counter-Strike 2', icon: '', count: 219 }, { id: '440/2', name: 'Team Fortress 2', icon: '', count: 84 }, { id: '753/6', name: 'Steam · Community', icon: '', count: 1009 }], note: '', gw2: false }),
    items: async () => ({ items: [['AK-47 | Redline (Field-Tested)', 'Rifle', 'Classified', 'd32ce6', 1], ['Sticker | Howling Dawn', 'Sticker', 'Exotic', 'd32ce6', 2], ['Revolution Case', 'Container', 'Base Grade', 'b0c3d9', 14], ['Glove Case Key', 'Key', 'Base Grade', 'b0c3d9', 3]].map(([name, group, rare, color, count], i) => ({ k: i + '', name, type: rare + ' ' + group, group, rare, color, count, trade: i !== 1, market: i !== 1, hash: name, icon: '' })), total: 20, part: false, at: Date.now(), market: true }),
    price: async () => ({ low: '12,40 kr', mid: '12,90 kr', sold: '341' }), open: async () => true, gw2Key: async () => 'Demo.1234'
  };
  const api = () => (window.hawkzy && window.hawkzy.ginv) || DEMO;
  const fav = load('twb-ginv-fav', {});         // game id -> [item keys]
  const prices = {}, data = {};
  let L = null, R = null, games = null, note = '', gw2 = false, cur = load('twb-ginv-cur', ''), busy = '', err = '', q = '', grp = '', sort = load('twb-ginv-sort', 'rare'), lim = 120, asked = false;

  const left = () => `<section class="pane grow"><div class="pane-head"><h3>Games with items</h3><button class="chip iv2-again">Check again</button></div>
    <div class="pane-body"><div class="iv2-games"></div><div class="iv2-more"></div></div></section>`;
  const right = () => '<section class="pane grow"><div class="pane-body iv2-page"></div></section>';

  function paintLeft() {
    const list = [...(games || []), ...(gw2 ? [{ id: 'gw2', name: 'Guild Wars 2', icon: '', count: data.gw2 ? data.gw2.total : 0 }] : [])];
    L.querySelector('.iv2-games').innerHTML = !games ? '<p class="sw-empty">Asking Steam which of your games have items…</p>'
      : (note ? `<div class="note warn">${esc(note)}${/Public/.test(note) ? ' <button class="chip sm" data-ivopen="privacy">Open that page</button>' : ''}</div>` : '') +
        list.map((g) => `<button class="iv2-g ${g.id === cur ? 'on' : ''}" data-ivg="${esc(g.id)}">${g.icon ? `<img src="${esc(g.icon)}" alt="">` : `<span class="iv2-i">${esc(g.name[0])}</span>`}<b>${esc(g.name)}</b><small>${g.count ? big(g.count) : ''}</small></button>`).join('') +
        (!list.length && !note ? '<p class="sw-empty">None of your Steam games keep items right now.</p>' : '');
    L.querySelector('.iv2-more').innerHTML = `<div class="sub-h">Guild Wars 2</div>${gw2 ? '<button class="chip" data-ivkey="off">Forget my key</button>'
      : `<p class="tw-plain">Make a key on ArenaNet’s site with <b>account, inventories, characters</b> and <b>wallet</b> ticked, then paste it here. It only lets the book read, and stays on this PC.</p>
        <div class="iv2-key"><input class="wd-in" type="password" placeholder="Paste your key" maxlength="80" autocomplete="off"><button class="chip on" data-ivkey="add">Add</button><button class="chip" data-ivopen="gw2key">Make a key</button></div>`}
      <div class="note">Works by itself with every game that keeps its items in Steam: Counter-Strike 2, Dota 2, Team Fortress 2, Rust, PUBG, trading cards and more. Battlefield, Call of Duty, Diablo, Star Citizen and World of Warcraft don’t let other programs see your items. Last Epoch’s offline stash is on its page under Gaming › Game stats.</div>`;
  }
  // the rarest word found in an item's type decides its place
  const RARE = ['contraband', 'extraordinary', 'covert', 'arcana', 'immortal', 'legendary', 'ascended', 'classified', 'unusual', 'exotic', 'mythical', 'restricted', 'strange', 'remarkable', 'mil-spec', 'masterwork', 'uncommon', 'rare', 'fine', 'high grade', 'industrial', 'consumer', 'common', 'basic', 'base'];
  const rr = (i) => { const t = (i.rare + ' ' + i.type).toLowerCase(), n = RARE.findIndex((r) => t.includes(r)); return n < 0 ? 99 : n; };
  function shown() {
    const d = data[cur]; if (!d) return [];
    const f = fav[cur] || [], t = q.trim().toLowerCase();
    const l = d.items.filter((i) => (!grp || (grp === '★' ? f.includes(i.k) : (i.group || 'Other') === grp)) && (!t || (i.name + ' ' + i.type).toLowerCase().includes(t)));
    const by = { rare: (a, b) => rr(a) - rr(b) || a.name.localeCompare(b.name), name: (a, b) => a.name.localeCompare(b.name), qty: (a, b) => b.count - a.count }[sort];
    return l.sort((a, b) => (f.includes(b.k) - f.includes(a.k)) || by(a, b));
  }
  function listHTML() {
    const d = data[cur], l = shown(), f = fav[cur] || [];
    const sell = (i) => { const p = prices[cur + i.hash]; return !d.market ? '' : i.market ? (p ? `<i>${esc(p)}</i>` : '<button class="iv2-price">What is it worth?</button>') : i.trade ? '<i>can be traded</i>' : '<i>yours to keep</i>'; };
    return (l.slice(0, lim).map((i) => `<div class="iv2-it" data-k="${esc(i.k)}" style="--ic:${i.color ? '#' + esc(i.color) : 'var(--gold)'}">
        <div class="iv2-pic">${i.icon ? `<img src="${esc(i.icon)}" alt="" loading="lazy">` : esc(i.name[0] || '?')}${i.count > 1 ? `<em>×${big(i.count)}</em>` : ''}</div>
        <div class="iv2-t"><b title="${esc(i.name)}">${esc(i.name)}</b><small title="${esc(i.type)}">${esc(i.type || i.rare)}</small><span>${sell(i)}</span></div>
        <button class="iv2-star" title="${f.includes(i.k) ? 'Take off Favourites' : 'Keep at the top'}">${f.includes(i.k) ? '★' : '☆'}</button></div>`).join('') +
      (l.length > lim ? `<button class="chip iv2-next">Show more · ${big(l.length - lim)} left</button>` : '')) || '<p class="sw-empty">Nothing matches.</p>';
  }
  const relist = () => { const el = R.querySelector('.iv2-list'); if (el) el.innerHTML = listHTML(); };
  function paintRight() {
    const el = R.querySelector('.iv2-page'), g = (games || []).find((x) => x.id === cur) || (cur === 'gw2' ? { name: 'Guild Wars 2' } : null), d = data[cur];
    if (!g) { el.innerHTML = '<p class="sw-empty">Choose a game on the left to see your items.</p>'; return; }
    if (!d) { el.innerHTML = `<div class="iv2-head"><h3>${esc(g.name)}</h3></div>${err ? `<div class="note warn">${esc(err)}</div>` : '<p class="sw-empty">Getting your items… a big inventory takes a little while.</p>'}`; return; }
    const groups = {}; d.items.forEach((i) => { const k = i.group || 'Other'; groups[k] = (groups[k] || 0) + i.count; });
    const top = Object.entries(groups).sort((a, b) => b[1] - a[1]).slice(0, 9);
    const stat = (l, v) => `<div class="stat"><label>${l}</label><b title="${esc(v)}">${esc(v)}</b></div>`;
    el.innerHTML = `<div class="iv2-head"><h3>${esc(g.name)}</h3><button class="chip iv2-fresh" ${busy === cur ? 'disabled' : ''}>${busy === cur ? 'Getting…' : 'Refresh'}</button>${cur !== 'gw2' ? `<button class="chip" data-ivopen="${esc(cur)}">Open in browser</button>` : ''}</div>
      <div class="gs-tiles">${stat('Items', big(d.total))}${stat('Different', big(d.items.length))}${d.market ? stat('Can be sold', big(d.items.filter((i) => i.market).reduce((a, i) => a + i.count, 0))) : ''}${d.money ? stat('Wallet', d.money) : ''}</div>
      ${d.part ? '<div class="note">This inventory is very big or only partly open, so the book shows what it got.</div>' : ''}${err ? `<div class="note warn">${esc(err)}</div>` : ''}
      <div class="iv2-bar"><input class="wd-in iv2-q" placeholder="Search your items…" value="${esc(q)}"><select class="iv2-sort"><option value="rare">Rarest first</option><option value="name">Name A–Z</option><option value="qty">Most first</option></select></div>
      <div class="iv2-grps"><button class="chip ${!grp ? 'on' : ''}" data-ivgrp="">All</button><button class="chip ${grp === '★' ? 'on' : ''}" data-ivgrp="★">★ Favourites</button>${top.length > 1 ? top.map(([k, n]) => `<button class="chip ${grp === k ? 'on' : ''}" data-ivgrp="${esc(k)}">${esc(k)} <small>${big(n)}</small></button>`).join('') : ''}</div>
      <div class="iv2-list">${listHTML()}</div>`;
    el.querySelector('.iv2-sort').value = sort;
  }
  const paint = () => { if (L) { paintLeft(); paintRight(); } };
  async function pick(id, fresh) {
    if (id !== cur) { q = ''; grp = ''; lim = 120; }
    cur = id; save('twb-ginv-cur', id); err = '';
    if ((data[id] && !fresh) || busy === id) return paint();
    busy = id; paint();
    try { data[id] = await api().items(id, fresh); } catch (e) { if (cur === id) err = why(e); }
    if (busy === id) busy = '';
    paint();
  }
  async function find(fresh) {
    games = null; asked = true; paint();
    try { const v = await api().games(fresh); games = v.games || []; note = v.note || ''; gw2 = !!v.gw2; } catch (e) { games = []; note = why(e); }
    if (!cur || ![...games.map((g) => g.id), gw2 ? 'gw2' : ''].includes(cur)) cur = games[0] ? games[0].id : gw2 ? 'gw2' : '';
    if (cur) pick(cur, fresh); else paint();
  }
  async function key(b, add) {
    const i = L.querySelector('.iv2-key input'); b.disabled = true;
    try {
      const n = await api().gw2Key(add ? i.value : ''); gw2 = add; delete data.gw2;
      toast(add ? `Connected to ${n}` : 'Key forgotten', '✓');
      if (add) return pick('gw2');
      if (cur === 'gw2') cur = games && games[0] ? games[0].id : '';
      paint();
    } catch (x) { b.disabled = false; toast(why(x), '!'); }
  }
  async function click(e) {
    const t = e.target, g = t.closest('[data-ivg]'), o = t.closest('[data-ivopen]'), gr = t.closest('[data-ivgrp]'), k = t.closest('[data-ivkey]');
    if (g) return pick(g.dataset.ivg);
    if (o) return api().open(o.dataset.ivopen);
    if (gr) { grp = gr.dataset.ivgrp; lim = 120; return paintRight(); }
    if (k) return key(k, k.dataset.ivkey === 'add');
    if (t.closest('.iv2-again')) return find(true);
    if (t.closest('.iv2-fresh')) return pick(cur, true);
    if (t.closest('.iv2-next')) { lim += 200; return relist(); }
    const row = t.closest('.iv2-it'), it = row && data[cur] && data[cur].items.find((i) => i.k === row.dataset.k); if (!it) return;
    if (t.closest('.iv2-star')) { const f = (fav[cur] = fav[cur] || []), n = f.indexOf(it.k); if (n < 0) f.push(it.k); else f.splice(n, 1); save('twb-ginv-fav', fav); relist(); }
    else if (t.closest('.iv2-price')) {
      const c = cur; let p; t.textContent = '…';
      try { const v = await api().price(c, it.hash); p = prices[c + it.hash] = v.low || v.mid; } catch (x) { p = why(x); }
      const s = row.querySelector('.iv2-t span'); if (s) s.innerHTML = `<i>${esc(p)}</i>`;
    }
  }
  function init(l, r) {
    L = l.querySelector('.gt-sec[data-t="inv"]'); R = r.querySelector('.gt-sec[data-t="inv"]'); if (!L || !R) return;
    L.addEventListener('click', click); R.addEventListener('click', click);
    R.addEventListener('input', (e) => { if (e.target.matches('.iv2-q')) { q = e.target.value; lim = 120; relist(); } });
    R.addEventListener('change', (e) => { if (e.target.matches('.iv2-sort')) { sort = e.target.value; save('twb-ginv-sort', sort); relist(); } });
    paint();
  }
  // Steam is asked only when the tab is opened
  window.GtInv = [left, right, init, () => { if (!asked) find(false); }];
})();
