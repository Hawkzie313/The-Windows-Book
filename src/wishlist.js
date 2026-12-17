/* =========================================================
   Gaming › Wishlist — games you want, from Steam and the other
   PC stores. The book looks each game up in the background and
   when you open the page, and tells you when it is released,
   on sale, cheaper elsewhere, or has news or a patch.
   The list is kept on this PC (localStorage 'twb-wish').
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const day = 864e5;

  /* ---------- the core, or made-up games in a browser preview ---------- */
  const DEMO = [
    { appid: '1145350', cs: '285827', name: 'Hades II', img: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1145350/capsule_231x87.jpg', stores: 'Steam and others', price: { final: 335, initial: 335, cur: 'NOK' } },
    { appid: '1030300', cs: '', name: 'Hollow Knight: Silksong', img: '', stores: 'Steam', price: { final: 99, initial: 199, cur: 'NOK' } },
    { appid: '2000001', cs: '', name: 'Starfall Tactics 2', img: '', stores: 'Steam', price: null },
    { appid: '', cs: '612', name: 'LEGO Batman', img: '', stores: 'Other stores', price: { final: 3, initial: 3, cur: 'USD', from: true } }];
  const demo = {
    search: async (q) => DEMO.filter((g) => g.name.toLowerCase().includes(q.toLowerCase())),
    info: async (appid, cs) => {
      const g = DEMO.find((x) => (appid && x.appid === appid) || (cs && x.cs === cs)) || DEMO[0], p = g.price;
      return { cs: g.cs, low: { usd: 20.99, at: Date.now() - 90 * day }, thumb: '', name: g.name,
        steam: g.appid ? { name: g.name, coming: !p, date: p ? '25 Sep, 2025' : 'Q1 2027', free: false, img: g.img, about: 'A made-up text for the preview: in the app this comes from the store.', genres: 'Action, Indie, RPG', dev: 'Demo Studio', price: p ? { ...p, pct: Math.round(100 - p.final * 100 / p.initial) } : null } : null,
        deals: p ? [{ store: 'Epic Games Store', deal: 'a', usd: 20.99, was: 29.99, pct: 30 }, { store: 'Steam', deal: 'b', usd: 29.99, was: 29.99, pct: 0 }, { store: 'GOG', deal: 'c', usd: 29.99, was: 29.99, pct: 0 }] : [],
        news: g.appid ? [{ id: 'n1' + g.appid, title: 'Patch 2 — Hotfix 5', date: Date.now() - 2 * day, text: '- Fixed a few things\n- Better controller support', url: '' }, { id: 'n0', title: 'An announcement', date: Date.now() - 20 * day, text: 'Some words.', url: '' }] : [] };
    },
    open: async () => true
  };
  const api = () => (window.hawkzy && window.hawkzy.wish) || (window.hawkzy ? null : demo);

  let items = load('twb-wish', []), sel = load('twb-wish-sel', ''), sort = load('twb-wish-sort', 'news'), q = '', found = null, looking = false, busy = false, at = load('twb-wish-at', 0), err = '', asked = 0;
  if (!Array.isArray(items)) items = [];
  const subs = new Set(), tell = (what) => subs.forEach((f) => f(what));
  const keep = () => save('twb-wish', items);
  const key = (g) => (g.appid ? 's' + g.appid : 'c' + g.cs);
  const get = (k) => items.find((x) => x.k === k);
  const money = (v, cur) => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur || 'USD', maximumFractionDigits: v % 1 ? 2 : 0 }).format(v); } catch { return `${v} ${cur || ''}`; } };
  const date = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const unseen = () => items.filter((x) => (x.ev || []).some((e) => !e.seen)).length;
  const best = (x) => (x.deals || [])[0];
  const pct = (x) => Math.max((x.price && x.price.pct) || 0, (best(x) && best(x).pct) || 0);

  /* ---------- looking a game up, and what is new since last time ---------- */
  function take(x, r) {
    const s = r.steam, first = !x.at, ev = [], add = (kind, text) => ev.push({ t: Date.now(), kind, text });
    if (r.cs) x.cs = r.cs;
    if (s) {
      if (!first && x.coming && !s.coming) add('out', 'It is out now');
      else if (!first && s.coming && x.date && s.date && s.date !== x.date) add('date', `Release date: ${s.date} (was ${x.date})`);
      if (!first && s.price && s.price.pct > ((x.price && x.price.pct) || 0)) add('sale', `${s.price.pct}% off on Steam — ${money(s.price.final, s.price.cur)}`);
      Object.assign(x, { name: s.name || x.name, coming: s.coming, date: s.date, free: s.free, early: s.early, about: s.about, genres: s.genres, dev: s.dev, head: s.img, price: s.price });
    } else if (r.name) x.name = x.name || r.name;
    if (r.thumb && !x.img) x.img = r.thumb;
    if (r.deals) {
      const b = r.deals[0], o = best(x);
      // a better offer somewhere else than Steam (Steam's own sale is told above)
      if (!first && b && b.pct > 0 && b.store !== 'Steam' && (!o || b.usd < o.usd - 0.009)) add('sale', `${b.pct}% off on ${b.store} — ${money(b.usd, 'USD')}${r.low && b.usd <= r.low.usd + 0.009 ? ', the lowest price ever' : ''}`);
      x.deals = r.deals.slice(0, 12);
    }
    if (r.low) x.low = r.low;
    if (r.news && r.news.length) {
      const was = new Set((x.news || []).map((n) => n.id)), latest = Math.max(0, ...(x.news || []).map((n) => n.date));
      if (!first) r.news.filter((n) => !was.has(n.id) && n.date > latest).slice(0, 3).forEach((n) => add(/patch|update|hotfix|notes|version|v\d/i.test(n.title) ? 'patch' : 'news', n.title));
      x.news = r.news.slice(0, 5).map((n) => ({ ...n, text: String(n.text || '').slice(0, 420) }));
    }
    x.at = Date.now(); delete x.err;
    x.ev = [...ev, ...(x.ev || [])].slice(0, 20);
    return ev;
  }
  async function look(x) {
    const a = api(); if (!a) return [];
    try { const r = await a.info(x.appid || '', x.cs || ''); return get(x.k) ? take(x, r) : []; }
    catch (e) { x.err = String((e && e.message) || e); return []; }
  }
  const age = () => Date.now() - at;
  async function check(force) {
    if (busy || !items.length || !api() || (!force && age() < 10 * 60e3)) return;
    busy = true; err = ''; tell('state');
    const news = [];
    for (const x of [...items]) {
      const ev = await look(x);
      if (ev.length) news.push([x, ev]);
      if (x.err) err = x.err;
      keep(); tell('item');
      await new Promise((r) => setTimeout(r, window.hawkzy ? 900 : 60));      // the stores are asked slowly, one game at a time
    }
    busy = false; at = Date.now(); save('twb-wish-at', at);
    if (news.length) told(news);
    if (window.TwbFree) window.TwbFree.badge();
    tell('state');
  }
  const ICON = { out: ['▶', '#7ee0a8', 'Out now'], sale: ['%', '#ffd166', 'On sale'], date: ['◷', '#9cc4ff', 'New release date'], patch: ['⟳', '#c9a3ff', 'Patch'], news: ['✉', '#9cc4ff', 'News'] };
  function told(news) {
    const [x, ev] = news[0], e = ev[0], n = news.length - 1;
    const title = `${x.name}${n ? ` + ${n} more` : ''}`;
    if (!document.hasFocus()) { const a = api(); if (a && a.tell) a.tell(`Wishlist: ${title}`, e.text); }
    const box = document.getElementById('app'); if (!box) return;
    let w = box.querySelector('.hz-toasts'); if (!w) { w = document.createElement('div'); w.className = 'hz-toasts'; box.appendChild(w); }
    const el = document.createElement('div'); el.className = 'hz-toast fg-toast';
    el.innerHTML = `<span class="nt-ico" style="--c:${ICON[e.kind][1]}">${ICON[e.kind][0]}</span><div><small>Wishlist · ${esc(ICON[e.kind][2])}</small><b>${esc(title)}</b><span>${esc(e.text)}</span></div>`;
    el.onclick = () => { sel = x.k; save('twb-wish-sel', sel); save('hawkzy-gm-view', 'wish'); window.HawkzyGo && window.HawkzyGo((window.HawkzyMenus || []).findIndex((m) => m.name === 'Gaming')); el.remove(); };
    w.appendChild(el); setTimeout(() => el.classList.add('out'), 8000); setTimeout(() => el.remove(), 8600);
    if (window.HawkzyFx && window.HawkzyFx.chime) window.HawkzyFx.chime();
  }

  /* ---------- the list ---------- */
  function addGame(g) {
    const k = key(g); if (!g.appid && !g.cs) return;
    if (!get(k)) {
      if (items.length >= 150) { if (window.TwbSoft) window.TwbSoft.toast('The wishlist holds 150 games'); return; }
      const x = { k, appid: g.appid || '', cs: g.cs || '', name: g.name, img: g.img || '', price: g.price && !g.price.from ? { ...g.price, pct: g.price.initial ? Math.round(100 - g.price.final * 100 / g.price.initial) : 0 } : null, added: Date.now() };
      items.unshift(x); keep(); look(x).then(() => { keep(); tell('item'); });
    }
    sel = k; save('twb-wish-sel', sel); tell('list');
  }
  function removeGame(k) {
    const i = items.findIndex((x) => x.k === k); if (i < 0) return;
    items.splice(i, 1); keep(); if (sel === k) { sel = (items[Math.min(i, items.length - 1)] || {}).k || ''; save('twb-wish-sel', sel); }
    if (window.TwbFree) window.TwbFree.badge(); tell('list');
  }
  function seen(k) {
    const x = get(k); if (!x || !(x.ev || []).some((e) => !e.seen)) return;
    x.ev.forEach((e) => { e.seen = true; }); keep(); if (window.TwbFree) window.TwbFree.badge();
  }
  async function search() {
    const a = api(), n = ++asked, term = q.trim();
    if (term.length < 2 || !a) { found = null; looking = false; tell('find'); return; }
    looking = true; tell('find');
    let l; try { l = await a.search(term); } catch (e) { l = { err: String((e && e.message) || e) }; }
    if (n !== asked) return;
    looking = false; found = l; tell('find');
  }
  function list() {
    const l = [...items], n = (x) => (x.ev || []).filter((e) => !e.seen).length, when = (x) => ((x.ev || [])[0] || {}).t || 0;
    if (sort === 'az') l.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'sale') l.sort((a, b) => pct(b) - pct(a) || a.name.localeCompare(b.name));
    else if (sort === 'soon') l.sort((a, b) => (b.coming ? 1 : 0) - (a.coming ? 1 : 0) || a.name.localeCompare(b.name));
    else if (sort === 'news') l.sort((a, b) => (n(b) ? 1 : 0) - (n(a) ? 1 : 0) || when(b) - when(a) || b.added - a.added);
    return l;
  }

  /* ---------- the pages (menu6.js draws them into Gaming) ---------- */
  const cover = (x) => ({ name: x.name, cover: x.appid ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${x.appid}/library_600x900.jpg` : x.img, coverWeb: x.head || x.img || '' });
  function priceTag(x) {
    const p = x.price, b = best(x);
    if (x.coming) return `<span class="wl-soon">${esc(x.date || 'Coming soon')}</span>`;
    if (x.free) return '<b class="gold">Free</b>';
    if (p) return `${p.pct ? `<s>${esc(money(p.initial, p.cur))}</s> ` : ''}<b class="${p.pct ? 'gold' : ''}">${esc(money(p.final, p.cur))}</b>`;
    return b ? `from <b>${esc(money(b.usd, 'USD'))}</b>` : '<span class="muted-s">No price yet</span>';
  }
  function results() {
    if (q.trim().length < 2) return '';
    if (looking && !found) return '<p class="muted-s wl-none">Looking in the stores…</p>';
    if (!found) return '';
    if (found.err) return `<p class="muted-s wl-none">${esc(found.err)}</p>`;
    if (!found.length) return `<p class="muted-s wl-none">No game called “${esc(q.trim())}” in the stores.</p>`;
    return found.map((g, i) => { const have = get(key(g)); return `<button class="wl-res ${have ? 'have' : ''}" data-wladd="${i}" title="${have ? 'On your wishlist' : `Add ${esc(g.name)}`}">
      ${g.img ? `<img src="${esc(g.img)}" alt="" loading="lazy" draggable="false">` : '<i class="wl-noimg"></i>'}<span><b>${esc(g.name)}</b><small>${esc(g.stores)}${g.price ? ` · ${g.price.from ? 'from ' : ''}${esc(money(g.price.final, g.price.cur))}` : ''}</small></span><i class="wl-plus">${have ? '✓' : '+'}</i></button>`; }).join('');
  }
  function left(L, morph, coverHTML, wire) {
    const on = items.filter((x) => !x.coming && pct(x) > 0).length, soon = items.filter((x) => x.coming).length;
    morph(L.querySelector('.gm-sum'), `<div class="stat"><label>On your wishlist</label><b class="gold">${items.length}</b></div>
      <div class="stat"><label>On sale now</label><b class="${on ? 'live' : ''}">${on}</b></div><div class="stat"><label>Not out yet</label><b>${soon}</b></div>`);
    const note = L.querySelector('.gm-note');
    if (!note.querySelector('.wl-q')) {
      note.innerHTML = `<span class="wl-find"><input class="wl-q" type="search" maxlength="80" spellcheck="false" placeholder="Add a game from Steam, Epic, GOG…" aria-label="Find a game to add"></span>
        <select class="wl-sort" title="Sort the wishlist">${[['news', 'Newest news first'], ['sale', 'Biggest sale'], ['soon', 'Not out yet first'], ['az', 'A–Z'], ['mine', 'Last added']].map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>`;
      const i = note.querySelector('.wl-q'); i.value = q;
      note.querySelector('.wl-sort').value = sort;
    }
    const grid = L.querySelector('.gm-grid');
    const res = results(), l = list();
    if (!get(sel) && l.length) sel = l[0].k;
    morph(grid, `${res ? `<div class="wl-results" data-place="wlres">${res}</div>` : ''}${l.map((x) => { const n = (x.ev || []).filter((e) => !e.seen); return `
      <button class="gm-box wl-box ${x.k === sel ? 'on' : ''}" data-id="${esc(x.k)}" data-wl="${esc(x.k)}" title="${esc(x.name)}">
        <div class="gm-cover">${coverHTML(cover(x))}${n.length ? `<i class="gm-fgnew">${esc(ICON[n[0].kind][2])}</i>` : ''}${pct(x) ? `<i class="wl-pct">−${pct(x)}%</i>` : ''}</div>
        <div class="gm-cap"><b>${esc(x.name)}</b><span>${priceTag(x)}</span></div></button>`; }).join('')}
      ${!l.length && !res ? '<p class="muted-s gm-fgempty">Nothing on your wishlist yet. Type a game’s name above and press + — the book tells you when it comes out, goes on sale or gets news.</p>' : ''}`);
    wire(grid);
  }
  function right(box, morph, coverHTML, wire) {
    const x = get(sel), mins = at ? Math.round(age() / 60e3) : null;
    const foot = `<div class="gm-fgfoot"><span class="muted-s">${busy ? 'Looking through the stores…' : err ? esc(err) : mins == null ? '' : mins < 1 ? 'Checked just now' : mins < 90 ? `Checked ${mins} min ago` : `Checked ${Math.round(mins / 60)} h ago`}</span>
      <button class="chip" data-wlgo="check" ${busy || !items.length ? 'disabled' : ''}>${busy ? 'Checking…' : 'Check now'}</button></div>
      <p class="muted-s gm-fgcredit">Prices and news from Steam${items.some((i) => (i.deals || []).length) ? ', prices in other stores from <b>CheapShark.com</b> in US dollars' : ''}${window.hawkzy ? '' : ' · preview: made-up numbers'}</p>`;
    if (!x) { morph(box, `<section class="pane grow"><div class="pane-head"><h3>Wishlist</h3></div><div class="pane-body"><p class="muted-s">The games you add show here with their price in every store, release date and news. The book looks them up by itself while it runs and tells you when something happens.</p></div></section>${foot}`); return; }
    const p = x.price, ev = (x.ev || []).slice(0, 6);
    morph(box, `<section class="pane grow wl-pane" data-id="${esc(x.k)}"><div class="pane-head"><h3>${esc(x.name)}</h3>${x.coming ? '<i class="gm-fgkind timed">Not out yet</i>' : pct(x) ? `<i class="gm-fgkind">−${pct(x)}%</i>` : ''}</div>
      <div class="pane-body" data-place="wl-${esc(x.k)}">
        <div class="gm-pghero"><div class="gm-cover">${coverHTML(cover(x), true)}</div>
          <dl class="gm-fgdl"><dt>Price</dt><dd>${x.coming ? (p ? esc(money(p.final, p.cur)) : 'Not set yet') : priceTag(x)}${p && !x.coming ? ' <small class="muted-s">on Steam</small>' : ''}</dd>
            ${x.date || x.coming ? `<dt>${x.coming ? 'Comes out' : 'Released'}</dt><dd>${esc(x.date || 'Not announced')}${x.early ? ' · Early Access' : ''}</dd>` : ''}
            ${x.low && x.low.usd ? `<dt>Lowest ever</dt><dd>${esc(money(x.low.usd, 'USD'))} <small class="muted-s">${date(x.low.at)}</small></dd>` : ''}
            ${x.genres ? `<dt>Genre</dt><dd>${esc(x.genres)}</dd>` : ''}${x.dev ? `<dt>Made by</dt><dd>${esc(x.dev)}</dd>` : ''}</dl></div>
        <div class="gm-fgbtns">${x.appid ? '<button class="gold-btn" data-wlgo="steam">Open on Steam</button>' : ''}<button class="chip" data-wlgo="remove">Remove from wishlist</button></div>
        ${x.err ? `<p class="muted-s">${esc(x.err)}</p>` : ''}
        ${ev.length ? `<div class="sub-h">What’s new</div><ul class="wl-ev">${ev.map((e) => `<li><i style="--c:${ICON[e.kind][1]}">${ICON[e.kind][0]}</i><span>${esc(e.text)}</span><small>${date(e.t)}</small></li>`).join('')}</ul>` : ''}
        ${(x.deals || []).length ? `<div class="sub-h">In the stores</div><div class="wl-deals">${x.deals.map((d, i) => `<button class="wl-deal ${i ? '' : 'best'}" data-wldeal="${i}" title="Open the offer in your browser"><span>${esc(d.store)}</span>${d.pct > 0 ? `<i>−${d.pct}%</i>` : ''}<b>${esc(money(d.usd, 'USD'))}</b></button>`).join('')}</div>` : ''}
        ${x.about ? `<div class="sub-h">About</div><p class="gm-fgdesc">${esc(x.about)}</p>` : ''}
        ${(x.news || []).length ? `<div class="sub-h">News and patches</div>${x.news.map((n, i) => `<button class="wl-news" data-wlnews="${i}" title="Read it in your browser"><b>${esc(n.title)}</b><small>${date(n.date)}</small><span>${esc(n.text)}</span></button>`).join('')}` : ''}
        ${!x.at && !x.err ? '<p class="muted-s">Looking it up in the stores…</p>' : ''}
      </div></section>${foot}`);
    wire(box);
  }
  // a click on either page; true when it was for the wishlist
  function click(e) {
    const t = (s) => e.target.closest(s), a = api();
    const add = t('[data-wladd]'); if (add) { const g = found && found[+add.dataset.wladd]; if (g) { if (get(key(g))) { sel = key(g); save('twb-wish-sel', sel); tell('list'); } else addGame(g); } return true; }
    const b = t('[data-wl]'); if (b) { sel = b.dataset.wl; save('twb-wish-sel', sel); tell('list'); seen(sel); return true; }
    const x = get(sel), d = t('[data-wldeal]'), n = t('[data-wlnews]'), go = t('[data-wlgo]');
    if (d && x && a) { a.open('deal', x.deals[+d.dataset.wldeal].deal); return true; }
    if (n && x && a) { const u = x.news[+n.dataset.wlnews].url; if (u) a.open('news', u); return true; }
    if (go) {
      if (go.dataset.wlgo === 'check') check(true);
      else if (go.dataset.wlgo === 'steam' && x && a) a.open('steam', x.appid);
      else if (go.dataset.wlgo === 'remove' && x) removeGame(x.k);
      return true;
    }
    return false;
  }
  let tq = 0;
  function input(e) {
    if (e.target.classList.contains('wl-q')) { q = e.target.value; clearTimeout(tq); if (q.trim().length < 2) { asked++; found = null; looking = false; tell('find'); } else tq = setTimeout(search, 350); }
    else if (e.target.classList.contains('wl-sort')) { sort = e.target.value; save('twb-wish-sort', sort); tell('find'); }
  }

  window.TwbWish = { on: (f) => { subs.add(f); return () => subs.delete(f); }, unseen, left, right, click, input, check, add: addGame, has: (g) => !!get(key(g)), count: () => items.length,
    // opening the page looks everything up again
    open: () => { check(age() > 60e3); } };
  // in the background: ⚙ › Background & startup › Work in the background
  const every = () => { const w = load('twb-bgwork', {}) || {}; return w.wish == null ? 120 : +w.wish; };
  let timer = 0;
  const plan = () => { clearInterval(timer); if (every() > 0) timer = setInterval(() => check(false), Math.max(30, every()) * 60e3); };
  plan(); window.addEventListener('twb-bgwork', plan);
  setTimeout(() => { if (every() > 0 && age() > Math.max(30, every()) * 60e3) check(false); }, 15000);
})();
