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
        steam: g.appid ? { name: g.name, coming: !p, date: p ? '25 Sep, 2025' : '20 Dec, 2026', outAt: p ? 0 : Math.ceil(Date.now() / 36e5) * 36e5 + 3 * day, saleEnd: p && p.final < p.initial ? Date.now() + 50 * 6e4 : 0, free: false, img: g.img, about: 'A made-up text for the preview: in the app this comes from the store.', genres: 'Action, Indie, RPG', dev: 'Demo Studio', price: p ? { ...p, pct: Math.round(100 - p.final * 100 / p.initial) } : null } : null,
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
  const key = (g) => (g.appid ? 's' + g.appid : g.cs ? 'c' + g.cs : 'n' + plain(g.name));
  const plain = (n) => String(n || '').toLowerCase().replace(/[™®©]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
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
      Object.assign(x, { name: s.name || x.name, coming: s.coming, date: s.date, free: s.free, early: s.early, about: s.about, genres: s.genres, dev: s.dev, head: s.img, price: s.price, outAt: s.outAt || 0, saleEnd: s.saleEnd || 0 });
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
    const a = api(); if (!a || (!x.appid && !x.cs)) return [];      // a game no store has: only its alarm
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
  const ICON = { alarm: ['⏰', '#ffd166', 'Alarm'], out: ['▶', '#7ee0a8', 'Out now'], sale: ['%', '#ffd166', 'On sale'], date: ['◷', '#9cc4ff', 'New release date'], patch: ['⟳', '#c9a3ff', 'Patch'], news: ['✉', '#9cc4ff', 'News'] };
  function told(news, alarm) {
    const [x, ev] = news[0], e = ev[0], n = news.length - 1;
    const title = `${x.name}${n ? ` + ${n} more` : ''}`;
    if (alarm || !document.hasFocus()) { const a = api(); if (a && a.tell) a.tell(`${alarm ? '⏰ ' : 'Wishlist: '}${title}`, e.text); }
    const box = document.getElementById('app'); if (!box) return;
    let w = box.querySelector('.hz-toasts'); if (!w) { w = document.createElement('div'); w.className = 'hz-toasts'; box.appendChild(w); }
    const el = document.createElement('div'); el.className = 'hz-toast fg-toast';
    el.innerHTML = `<span class="nt-ico" style="--c:${ICON[e.kind][1]}">${ICON[e.kind][0]}</span><div><small>Wishlist · ${esc(ICON[e.kind][2])}</small><b>${esc(title)}</b><span>${esc(e.text)}</span></div>`;
    el.onclick = () => { sel = x.k; save('twb-wish-sel', sel); save('hawkzy-gm-view', 'wish'); window.HawkzyGo && window.HawkzyGo((window.HawkzyMenus || []).findIndex((m) => m.name === 'Gaming')); el.remove(); };
    const stay = alarm ? 60000 : 8000;
    w.appendChild(el); setTimeout(() => el.classList.add('out'), stay); setTimeout(() => el.remove(), stay + 600);
    const F = window.HawkzyFx; if (F) { if (alarm && remOf(x).sound) F.alarm(); else if (!alarm) F.chime(); }
  }

  /* ---------- alarms: before it comes out, before an offer ends, or at a time of your own ----------
     x.rem = { out, end: minutes before (-1: no), own: { at, before, note } | null, sound }. 1 hour before is the usual. */
  const BEFORE = [[0, 'At the time'], [15, '15 minutes before'], [60, '1 hour before'], [180, '3 hours before'], [1440, '1 day before'], [-1, 'No alarm']];
  const remOf = (x) => ({ out: 60, end: 60, own: null, sound: true, ...(x.rem || {}) });
  const clock = (ms) => new Date(ms).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const endOf = (x) => { const now = Date.now(), l = [x.until, x.saleEnd].filter((v) => v > now - 36e5); return l.length ? Math.min(...l) : 0; };
  // every alarm of a game: [kind, when it happens, minutes before, what to say]
  function alarms(x) {
    const r = remOf(x), l = [];
    if (x.coming && x.outAt) l.push(['out', x.outAt, r.out, 'Comes out']);
    if (endOf(x)) l.push(['end', endOf(x), r.end, endOf(x) === x.until ? `${x.untilWhat || 'The offer'}: ends` : 'The sale on Steam ends']);
    if (r.own && r.own.at) l.push(['own', r.own.at, r.own.before, r.own.note || 'Your alarm']);
    return l.filter((a) => a[2] >= 0);
  }
  const nextAlarm = (x) => alarms(x).filter((a) => (x.rang || {})[a[0]] !== a[1] && a[1] > Date.now() - 6e4).map((a) => a[1] - a[2] * 6e4).sort((a, b) => a - b)[0] || 0;
  function ring() {
    const now = Date.now(), news = [];
    for (const x of items) for (const [kind, when, before, text] of alarms(x)) {
      if ((x.rang || {})[kind] === when || now < when - before * 6e4 || now > when + (kind === 'own' ? day : 2 * 36e5)) continue;
      x.rang = { ...(x.rang || {}), [kind]: when };
      const left = Math.round((when - now) / 6e4), e = { t: now, kind: 'alarm', text: `${text}${left > 1 ? ` in ${left < 90 ? `${left} min` : left < 2880 ? `${Math.round(left / 60)} hours` : `${Math.round(left / 1440)} days`}` : ' now'} (${clock(when)})` };
      x.ev = [e, ...(x.ev || [])].slice(0, 20); news.push([x, [e]]);
    }
    if (!news.length) return;
    keep(); news.forEach((n) => told([n], true)); if (window.TwbFree) window.TwbFree.badge(); tell('item');
  }
  const second = !!(window.hawkzy && window.hawkzy.second);      // the first book rings and looks
  if (!second) { setInterval(ring, 20000); setTimeout(ring, 6000); }

  const onList = (g) => (g.k && get(g.k)) || (g.appid && get('s' + g.appid)) || items.find((x) => plain(x.name) === plain(g.name)) || null;
  const local = (ms) => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 16); };
  // the little window: which game, and when to ring
  async function ask(g) {
    document.querySelectorAll('.wl-pop').forEach((p) => p.remove());
    const have = onList(g), x = have || g, r = remOf(x), el = document.createElement('div'); el.className = 'wl-pop';
    let hits = null, at = -1;                              // the game in the stores: looked up when we only know its name
    const sel = (name, v) => `<select data-r="${name}">${BEFORE.map(([m, n]) => `<option value="${m}" ${m === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    el.innerHTML = `<div class="wl-card" role="dialog" aria-modal="true" aria-label="Wishlist and alarm">
      <div class="wl-ph"><span class="wl-pic"></span><div><small>${have ? 'On your wishlist' : 'Add to wishlist'}</small><b>${esc(x.name)}</b><span class="wl-where"></span></div><button class="ico wl-x" title="Close (Esc)">×</button></div>
      <div class="wl-rows">
        <div class="wl-row"><i>▶</i><span><b>When it comes out</b><small data-t="out"></small></span>${sel('out', r.out)}</div>
        <div class="wl-row"><i>%</i><span><b>When an offer ends</b><small data-t="end"></small></span>${sel('end', r.end)}</div>
        <div class="wl-row own"><i>⏰</i><span><b>My own time</b><small>Release of a patch, a season, or a night with friends</small></span><input type="datetime-local" data-r="at" value="${r.own && r.own.at ? local(r.own.at) : ''}">
          ${sel('before', r.own ? r.own.before : 60)}<input type="text" maxlength="80" data-r="note" placeholder="What is it? (you choose)" value="${esc((r.own && r.own.note) || '')}"></div>
      </div>
      <label class="wl-snd"><input type="checkbox" data-r="sound" ${r.sound ? 'checked' : ''}> Play the alarm sound</label>
      <p class="wl-hint">You also hear when it goes on sale, gets a patch or has news. Alarms ring while the book runs, also from the tray.</p>
      <div class="wl-pb"><button class="gold-btn" data-p="ok">${have ? 'Save' : 'Add to wishlist'}</button>${have ? '<button class="chip" data-p="rm">Remove from wishlist</button>' : ''}<button class="chip" data-p="no">Cancel</button></div></div>`;
    const $ = (s) => el.querySelector(s), val = (n) => $(`[data-r="${n}"]`);
    const show = (y) => {
      $('[data-t="out"]').textContent = y.coming ? (y.outAt ? clock(y.outAt) : `${y.date || 'No date yet'}: the alarm is set when the day is known`) : y.at || y.date ? 'It is out already' : 'Set when the store knows the day';
      $('[data-t="end"]').textContent = endOf(y) ? clock(endOf(y)) : 'Set by itself when Steam puts it on sale';
      const pic = y.head || y.img || (y.appid ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${y.appid}/header.jpg` : ''); if (pic) $('.wl-pic').style.backgroundImage = `url("${pic.replace(/["\\]/g, '')}")`;
    };
    // what the stores know about it: the day and hour it comes out, and when its sale ends
    let turn = 0;
    const more = async (y) => {
      show(y); const me = ++turn; if (!api() || (!y.appid && !y.cs)) return;
      $('[data-t="out"]').textContent = 'Asking the store…';
      let i = {}; try { i = await api().info(y.appid || '', y.cs || ''); } catch {}
      if (el.isConnected && me === turn) show({ ...y, ...(i.steam ? { ...i.steam, head: i.steam.img, at: 1 } : {}) });
    };
    const close = () => { el.remove(); document.removeEventListener('keydown', esck, true); };
    const esck = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', esck, true);
    el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
    el.addEventListener('change', (e) => { if (e.target.matches('.wl-hit')) { at = +e.target.value; more(at < 0 ? g : { ...hits[at], until: g.until }); } });
    el.addEventListener('click', (e) => {
      if (e.target.closest('.wl-x')) return close();
      const b = e.target.closest('[data-p]'); if (!b) return;
      if (b.dataset.p === 'rm') removeGame(have.k);
      if (b.dataset.p === 'ok') {
        const own = val('at').value ? new Date(val('at').value).getTime() : 0;
        const y = have || addGame(at >= 0 ? { ...hits[at], until: g.until, untilWhat: g.untilWhat } : g);
        if (y) {
          if (g.until) { y.until = g.until; y.untilWhat = g.untilWhat; }
          y.rem = { out: +val('out').value, end: +val('end').value, own: own ? { at: own, before: +val('before').value, note: val('note').value.trim() } : null, sound: val('sound').checked };
          if (own && y.rang) delete y.rang.own;
          keep(); tell('list'); ring();
          if (window.TwbSoft) window.TwbSoft.toast(have ? 'Alarm saved' : `${y.name} is on your wishlist`, '♥', 'Wishlist');
        }
      }
      close();
    });
    (document.getElementById('app') || document.body).appendChild(el); show(x); val('at').min = local(Date.now());
    if (have || g.appid || g.cs) {
      $('.wl-where').textContent = g.appid || x.appid ? 'On Steam' : x.cs ? 'In the stores' : 'Not sold in the stores the book knows';
      if (!have) more(g);
      return;
    }
    $('.wl-where').textContent = 'Looking it up in the stores…';
    try { hits = api() ? await api().search(g.name) : []; } catch { hits = []; }
    if (!el.isConnected) return;
    const same = hits.findIndex((h) => plain(h.name) === plain(g.name)); at = same;
    $('.wl-where').innerHTML = hits.length ? `<select class="wl-hit" title="Which game is it in the stores?">${hits.slice(0, 12).map((h, i) => `<option value="${i}" ${i === at ? 'selected' : ''}>${esc(h.name)} (${esc(h.stores)})</option>`).join('')}<option value="-1" ${at < 0 ? 'selected' : ''}>None of these: only my own alarm</option></select>` : 'Not sold in the stores the book knows: your own alarm works';
    if (at >= 0) more({ ...hits[at], until: g.until });
  }

  /* ---------- the list ---------- */
  function addGame(g) {
    const k = key(g); if (!g.name) return;
    if (!get(k)) {
      if (items.length >= 150) { if (window.TwbSoft) window.TwbSoft.toast('The wishlist holds 150 games'); return; }
      const x = { k, appid: g.appid || '', cs: g.cs || '', name: g.name, img: g.img || '', price: g.price && !g.price.from ? { ...g.price, pct: g.price.initial ? Math.round(100 - g.price.final * 100 / g.price.initial) : 0 } : null, added: Date.now() };
      if (g.until) { x.until = g.until; x.untilWhat = g.untilWhat; }
      items.unshift(x); keep(); look(x).then(() => { keep(); tell('item'); });
    }
    sel = k; save('twb-wish-sel', sel); tell('list');
    return get(k);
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
    if (!x.appid && !x.cs) return '<span class="muted-s">Your own alarm</span>';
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
        <div class="gm-cover">${coverHTML(cover(x))}${n.length ? `<i class="gm-fgnew">${esc(ICON[n[0].kind][2])}</i>` : ''}${pct(x) ? `<i class="wl-pct">−${pct(x)}%</i>` : ''}${nextAlarm(x) ? `<i class="wl-bell" title="Alarm ${esc(clock(nextAlarm(x)))}">⏰</i>` : ''}</div>
        <div class="gm-cap"><b>${esc(x.name)}</b><span>${priceTag(x)}</span></div></button>`; }).join('')}
      ${!l.length && !res ? '<p class="muted-s gm-fgempty">Nothing on your wishlist yet. Type a game’s name above and press +, or right-click any game in Gaming — the book tells you when it comes out, goes on sale or gets news.</p>' : ''}`);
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
        <div class="gm-fgbtns">${x.appid ? '<button class="gold-btn" data-wlgo="steam">Open on Steam</button>' : ''}<button class="chip" data-wlgo="alarm">⏰ Alarm…</button><button class="chip" data-wlgo="remove">Remove from wishlist</button></div>
        <p class="wl-next">${nextAlarm(x) ? `⏰ Rings ${esc(clock(nextAlarm(x)))}` : x.coming && remOf(x).out >= 0 ? '⏰ Rings before it comes out, as soon as Steam has the exact day' : '⏰ No alarm waiting'}</p>
        ${x.err ? `<p class="muted-s">${esc(x.err)}</p>` : ''}
        ${ev.length ? `<div class="sub-h">What’s new</div><ul class="wl-ev">${ev.map((e) => `<li><i style="--c:${ICON[e.kind][1]}">${ICON[e.kind][0]}</i><span>${esc(e.text)}</span><small>${date(e.t)}</small></li>`).join('')}</ul>` : ''}
        ${(x.deals || []).length ? `<div class="sub-h">In the stores</div><div class="wl-deals">${x.deals.map((d, i) => `<button class="wl-deal ${i ? '' : 'best'}" data-wldeal="${i}" title="Open the offer in your browser"><span>${esc(d.store)}</span>${d.pct > 0 ? `<i>−${d.pct}%</i>` : ''}<b>${esc(money(d.usd, 'USD'))}</b></button>`).join('')}</div>` : ''}
        ${x.about ? `<div class="sub-h">About</div><p class="gm-fgdesc">${esc(x.about)}</p>` : ''}
        ${(x.news || []).length ? `<div class="sub-h">News and patches</div>${x.news.map((n, i) => `<button class="wl-news" data-wlnews="${i}" title="Read it in your browser"><b>${esc(n.title)}</b><small>${date(n.date)}</small><span>${esc(n.text)}</span></button>`).join('')}` : ''}
        ${!x.at && !x.err && (x.appid || x.cs) ? '<p class="muted-s">Looking it up in the stores…</p>' : ''}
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
      else if (go.dataset.wlgo === 'alarm' && x) ask(x);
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

  window.TwbWish = { on: (f) => { subs.add(f); return () => subs.delete(f); }, unseen, left, right, click, input, check, add: addGame, has: (g) => !!get(key(g)), get, onList, ask, drop: (x) => x && removeGame(x.k), count: () => items.length,
    // opening the page looks everything up again
    open: () => { check(age() > 60e3); } };
  // in the background: ⚙ › Background & startup › Work in the background
  const every = () => { const w = load('twb-bgwork', {}) || {}; return w.wish == null ? 120 : +w.wish; };
  let timer = 0;
  const plan = () => { clearInterval(timer); if (every() > 0) timer = setInterval(() => check(false), Math.max(30, every()) * 60e3); };
  plan(); window.addEventListener('twb-bgwork', plan);
  setTimeout(() => { if (!second && every() > 0 && age() > Math.max(30, every()) * 60e3) check(false); }, 15000);
})();
