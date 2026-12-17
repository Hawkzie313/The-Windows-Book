/* =========================================================
   Gaming › This PC › Suggested games
   A list made for each person: what they play the most on this PC
   (hours per game → that game's Steam tags) plus the 5 genres they
   pick, from AAA to indie. Lists from SteamSpy (public), pictures
   from the Steam store. Games you already have are left out.
   ========================================================= */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const hz = () => window.hawkzy && window.hawkzy.games;
  const GENRES = ['Action', 'Adventure', 'RPG', 'Open World', 'Strategy', 'Simulation', 'Survival', 'Shooter', 'FPS', 'Racing', 'Sports', 'Puzzle', 'Horror',
    'Platformer', 'Roguelike', 'Souls-like', 'MMORPG', 'Sandbox', 'Building', 'City Builder', 'Space', 'Sci-fi', 'Fantasy', 'Co-op', 'Story Rich',
    'Turn-Based Strategy', 'Card Game', 'Fighting', 'Stealth', 'Farming Sim', 'Management', 'Battle Royale', 'Metroidvania', 'Exploration', 'Crafting', 'Tactical'];
  const TIERS = [['aaa', 'AAA', 'Big studios — $40 and up'], ['mid', 'Mid', '$15–40'], ['indie', 'Indie', 'Small studios — under $15'], ['free', 'Free to play', 'Costs nothing to start']];
  const MODES = [['best', 'Best match'], ['gems', 'Hidden gems'], ['popular', 'Most played']];
  let st = load('twb-sug', null) || {};
  st = { genres: [], tiers: { aaa: true, mid: true, indie: true, free: true }, mode: 'best', min: 75, hide: [], ...st };
  const keep = () => save('twb-sug', st);

  let taste = null, tasteBusy = false, lists = {}, failed = {}, busy = 0, err = '', sel = null, picked = null, L = null, played = () => [], ready = () => true, onChange = () => {};

  /* ---------- demo in a browser ---------- */
  const DEMO = (() => {
    const g = (id, name, pos, neg, owners, price, dev) => ({ id, name, dev, pub: dev, pos, neg, owners, price, now: price, hours: 20 });
    const pool = [g(1145360, 'Hades', 250000, 3000, 5e6, 2499, 'Supergiant Games'), g(892970, 'Valheim', 400000, 25000, 1e7, 1999, 'Iron Gate AB'), g(1086940, 'Baldur’s Gate 3', 600000, 20000, 2e7, 5999, 'Larian Studios'),
      g(632470, 'Disco Elysium', 120000, 7000, 5e6, 3999, 'ZA/UM'), g(1174180, 'Red Dead Redemption 2', 600000, 50000, 2e7, 5999, 'Rockstar Games'), g(367520, 'Hollow Knight', 350000, 9000, 1e7, 1499, 'Team Cherry'),
      g(526870, 'Satisfactory', 200000, 6000, 5e6, 3999, 'Coffee Stain Studios'), g(1966720, 'Lethal Company', 400000, 10000, 1e7, 999, 'Zeekerss'), g(230410, 'Warframe', 600000, 80000, 5e7, 0, 'Digital Extremes'),
      g(1623730, 'Palworld', 300000, 15000, 2e7, 2999, 'Pocketpair'), g(294100, 'RimWorld', 180000, 3000, 5e6, 3499, 'Ludeon Studios'), g(1062090, 'Timberborn', 50000, 2000, 1e6, 3499, 'Mechanistry')];
    return {
      sugTag: async (tag) => { await new Promise((r) => setTimeout(r, 250)); const h = [...tag].reduce((a, c) => a + c.charCodeAt(0), 0); return { tag, games: pool.filter((_, i) => (i + h) % 3 !== 0) }; },
      sugApp: async (id, name) => ({ id: id || '1', name, tags: /elden/i.test(name) ? ['Souls-like', 'Open World', 'RPG', 'Fantasy', 'Action'] : /stardew/i.test(name) ? ['Farming Sim', 'Simulation', 'Co-op', 'Crafting'] : ['Open World', 'RPG', 'Story Rich', 'Sci-fi'] })
    };
  })();
  const api = () => (hz() && hz().sugTag ? hz() : DEMO);
  const openUrl = (u) => { if (window.hawkzy && window.hawkzy.open) window.hawkzy.open(u); else window.open(u, '_blank', 'noopener'); };

  /* ---------- what you like: from the games you play the most ---------- */
  async function learn() {
    if (tasteBusy) return; tasteBusy = true;
    const top = played().filter((g) => g.hours > 0.5).sort((a, b) => b.hours - a.hours).slice(0, 8);
    const score = {}, from = {};
    for (const g of top) {
      try {
        const r = await api().sugApp(g.appid ? String(g.appid) : null, g.name);
        const w = Math.log10(1 + g.hours);
        (r.tags || []).slice(0, 10).forEach((t, i) => { if (['Singleplayer', 'Multiplayer', 'Great Soundtrack', 'Atmospheric', 'Indie', 'Free to Play', 'Early Access'].includes(t)) return; score[t] = (score[t] || 0) + w * (1 - i * 0.07); (from[t] = from[t] || []).push(g.name); });
      } catch {}
    }
    const tags = Object.entries(score).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t);
    taste = { tags, from, games: top.map((g) => g.name) };
    if (!st.genres.length) { st.genres = tags.filter((t) => GENRES.includes(t)).slice(0, 5); keep(); }
    tasteBusy = false; fetchLists();
  }
  async function fetchLists() {
    const want = [...new Set([...st.genres, ...(taste ? taste.tags.slice(0, 3) : [])])];
    const miss = want.filter((t) => !lists[t] && !(failed[t] > Date.now() - 5 * 60e3));   // a list that failed is tried again after 5 minutes
    if (!miss.length || busy) return;               // drawing the page asks for the lists: only new ones lead to another draw
    busy += miss.length; err = ''; onChange();
    await Promise.all(miss.map(async (t) => { try { lists[t] = (await api().sugTag(t)).games || []; } catch (e) { err = String(e && e.message || e); lists[t] = null; failed[t] = Date.now(); } finally { busy--; } }));
    for (const t of miss) if (lists[t] === null) delete lists[t];
    onChange();
  }

  /* ---------- the list ---------- */
  const tierOf = (g) => (g.price === 0 ? 'free' : g.price < 1500 ? 'indie' : g.price < 4000 ? 'mid' : 'aaa');
  const pct = (g) => Math.round(g.pos / Math.max(1, g.pos + g.neg) * 100);
  function ranked() {
    const own = new Set(played().map((g) => String(g.name).toLowerCase().replace(/[^a-z0-9]/g, '')));
    const ownId = new Set(played().map((g) => String(g.appid || '')).filter(Boolean));
    const hidden = new Set(st.hide.map(String));
    const map = new Map();
    const add = (t, w, why) => (lists[t] || []).forEach((g) => {
      const x = map.get(g.id) || { ...g, m: 0, tags: [], why: new Set() };
      x.m += w; x.tags.push(t); if (why) why.forEach((n) => x.why.add(n)); map.set(g.id, x);
    });
    st.genres.forEach((t, i) => add(t, 1 - i * 0.1));
    if (taste) taste.tags.slice(0, 3).forEach((t) => add(t, 0.5, (taste.from[t] || []).slice(0, 2)));
    const out = [];
    for (const x of map.values()) {
      if (ownId.has(String(x.id)) || own.has(x.name.toLowerCase().replace(/[^a-z0-9]/g, '')) || hidden.has(String(x.id))) continue;
      const tier = tierOf(x); if (!st.tiers[tier]) continue;
      const p = pct(x); if (p < st.min) continue;
      const conf = Math.log10(10 + x.pos + x.neg);
      let s = x.m * (p / 100) ** 3 * conf;
      if (st.mode === 'gems') { if (x.owners > 2e6) continue; s = x.m * (p / 100) ** 6 * Math.log10(10 + x.pos); }
      if (st.mode === 'popular') s = x.m * (p / 100) * Math.log10(10 + x.owners) ** 2;
      out.push({ ...x, tier, p, s, why: [...x.why] });
    }
    return out.sort((a, b) => b.s - a.s).slice(0, 60);
  }
  const money = (c) => (c ? '$' + (c / 100).toFixed(2).replace(/\.00$/, '') : 'Free');
  const img = (id, kind = 'capsule_231x87') => `https://cdn.akamai.steamstatic.com/steam/apps/${id}/${kind}.jpg`;

  function left(Lp, morph) {
    L = Lp;
    if (!taste && !tasteBusy) { if (ready()) learn(); else setTimeout(onChange, 1500); }
    else if (taste) fetchLists();
    const list = ranked();
    if (!sel || !list.some((g) => g.id === sel)) { sel = list[0] ? list[0].id : null; }
    picked = list.find((g) => g.id === sel) || null;
    morph(L.querySelector('.gm-sum'), `
      <div class="stat"><label>Suggested for you</label><b class="gold">${list.length}</b></div>
      <div class="stat"><label>Your top genre</label><b>${esc(st.genres[0] || (taste && taste.tags[0]) || '—')}</b></div>
      <div class="stat"><label>Based on</label><b>${taste ? taste.games.length + ' of your games' : 'reading…'}</b></div>`);
    L.querySelector('.gm-note').innerHTML = `<span class="sg-modes">${MODES.map(([k, n]) => `<button class="chip ${st.mode === k ? 'on' : ''}" data-sgmode="${k}">${n}</button>`).join('')}</span>`;
    const grid = L.querySelector('.gm-grid');
    grid.classList.add('sg-on');
    if (!grid._sg) {
      grid._sg = true;
      grid.addEventListener('click', (e) => { if (!grid.classList.contains('sg-on')) return; const b = e.target.closest('[data-sg]'); if (b) { sel = +b.dataset.sg; onChange(); } });
      L.querySelector('.gm-note').addEventListener('click', (e) => { const b = e.target.closest('[data-sgmode]'); if (b) { st.mode = b.dataset.sgmode; keep(); onChange(); } });
    }
    if (!list.length) {
      grid.innerHTML = `<p class="muted-s sg-empty">${tasteBusy ? 'Looking at what you play the most…' : busy ? 'Finding games for you…' : err ? 'Could not reach the games list (' + esc(err) + ')' : st.genres.length ? 'Nothing matches — let in more kinds of games or lower the lowest rating on the right page.' : 'Pick up to 5 genres you like on the right page.'}</p>`;
      return;
    }
    morph(grid, list.map((g, i) => `<button class="sg-row ${g.id === sel ? 'on' : ''}" data-sg="${g.id}" data-id="sg${g.id}" title="${esc(g.name)}">
        <span class="sg-n">${i + 1}</span><img class="sg-img" src="${img(g.id)}" alt="" loading="lazy" draggable="false">
        <span class="sg-mid"><b>${esc(g.name)}</b><small>${g.why.length ? `Because you play ${esc(g.why.join(' and '))}` : esc(g.tags.slice(0, 3).join(' · '))}</small></span>
        <span class="sg-r"><i class="sg-tier ${g.tier}">${TIERS.find(([k]) => k === g.tier)[1]}</i><b class="sg-p ${g.p >= 90 ? 'hi' : ''}">${g.p}%</b></span></button>`).join(''));
  }
  function right(box) {
    const g = picked;
    const genreChips = GENRES.map((t) => { const i = st.genres.indexOf(t); return `<button class="chip sg-g ${i >= 0 ? 'on' : ''} ${taste && taste.tags.includes(t) ? 'yours' : ''}" data-sgg="${esc(t)}" title="${taste && taste.tags.includes(t) ? 'You play a lot of this' : ''}">${i >= 0 ? `<i>${i + 1}</i>` : ''}${esc(t)}</button>`; }).join('');
    box.innerHTML = `${g ? `<section class="pane sg-det">
        <img class="sg-hero" src="${img(g.id, 'header')}" alt="">
        <div class="pane-body">
          <h3 class="sg-title">${esc(g.name)}</h3>
          <p class="muted-s">${esc(g.dev)}${g.pub && g.pub !== g.dev ? ' · ' + esc(g.pub) : ''}</p>
          <div class="sg-facts">
            <span><b class="${g.p >= 90 ? 'pos' : ''}">${g.p}%</b><small>of ${(g.pos + g.neg).toLocaleString()} reviews are positive</small></span>
            <span><b>${money(g.now)}</b><small>${g.now < g.price ? `on sale (was ${money(g.price)})` : TIERS.find(([k]) => k === g.tier)[2]}</small></span>
            <span><b>${g.owners >= 1e6 ? Math.round(g.owners / 1e6) + 'M+' : Math.round(g.owners / 1e3) + 'k+'}</b><small>players own it</small></span>
            ${g.hours ? `<span><b>${g.hours} h</b><small>people usually play</small></span>` : ''}
          </div>
          <p class="sg-why">${g.why.length ? `Because you play <b>${esc(g.why.join(' and '))}</b> · ` : ''}Matches ${g.tags.map((t) => `<i>${esc(t)}</i>`).join(' ')}</p>
          <div class="sg-btns"><button class="gold-btn sm" data-sgopen="steam">Open in Steam</button><button class="chip" data-sgwish>${window.TwbWish && window.TwbWish.onList({ name: g.name, appid: g.id }) ? '♥ On your wishlist' : '♡ Add to wishlist'}</button><button class="chip" data-sgopen="web">Store page ↗</button><button class="chip" data-sghide title="Don’t suggest this one again">Not for me</button></div>
        </div></section>` : ''}
      <section class="pane grow sg-taste">
        <div class="pane-head"><h3>What you like</h3><span class="muted-s">${st.genres.length}/5 genres</span></div>
        <div class="pane-body">
          ${taste && taste.tags.length ? `<p class="sg-learn">From what you play the most (${esc(taste.games.slice(0, 3).join(', '))}${taste.games.length > 3 ? '…' : ''}): <b>${esc(taste.tags.slice(0, 5).join(' · '))}</b></p>` : tasteBusy ? '<p class="muted-s">Looking at what you play the most…</p>' : '<p class="muted-s">Play some games on this PC and the list learns what you like.</p>'}
          <div class="sub-h">Your top 5 genres <small class="muted-s">· in the order you pick them</small></div>
          <div class="sg-genres">${genreChips}</div>
          <div class="sub-h">Kinds of games</div>
          <div class="sg-tiers">${TIERS.map(([k, n, t]) => `<label class="sg-tierc ${st.tiers[k] ? 'on' : ''}" title="${t}"><input type="checkbox" data-sgt="${k}" ${st.tiers[k] ? 'checked' : ''}><b>${n}</b><small>${t}</small></label>`).join('')}</div>
          <label class="sg-min">Lowest rating<input type="range" min="50" max="95" step="5" value="${st.min}" class="sg-minr"><b>${st.min}% positive</b></label>
          ${st.hide.length ? `<button class="linkish sg-unhide">Show the ${st.hide.length} you said no to again</button>` : ''}
          <p class="note">Games from Steam’s lists (via SteamSpy) — AAA, mid-sized and indie. The ones you already have are left out.</p>
        </div></section>`;
    if (!box._sg) {
      box._sg = true;
      box.addEventListener('click', (e) => {
        if (!box.querySelector('.sg-taste')) return;
        const gb = e.target.closest('[data-sgg]');
        if (gb) { const t = gb.dataset.sgg, i = st.genres.indexOf(t); if (i >= 0) st.genres.splice(i, 1); else if (st.genres.length < 5) st.genres.push(t); else { st.genres.pop(); st.genres.push(t); } keep(); fetchLists(); return onChange(); }
        const o = e.target.closest('[data-sgopen]');
        if (o && picked) return openUrl(o.dataset.sgopen === 'steam' ? `steam://store/${picked.id}` : `https://store.steampowered.com/app/${picked.id}/`);
        if (e.target.closest('[data-sgwish]') && picked && window.TwbWish) return window.TwbWish.ask({ name: picked.name, appid: String(picked.id) });
        if (e.target.closest('[data-sghide]') && picked) { st.hide = [...st.hide, picked.id].slice(-300); keep(); sel = null; return onChange(); }
        if (e.target.closest('.sg-unhide')) { st.hide = []; keep(); return onChange(); }
      });
      box.addEventListener('change', (e) => {
        if (!box.querySelector('.sg-taste')) return;
        const t = e.target.closest('[data-sgt]'); if (t) { st.tiers[t.dataset.sgt] = t.checked; keep(); return onChange(); }
        if (e.target.classList.contains('sg-minr')) { st.min = +e.target.value; keep(); onChange(); }
      });
      box.addEventListener('input', (e) => { if (e.target.classList.contains('sg-minr')) e.target.nextElementSibling.textContent = e.target.value + '% positive'; });
    }
  }

  window.GmSuggest = {
    setup(o) { played = o.played; ready = o.ready || ready; onChange = o.changed; },
    left, right, picked: () => picked,
    leave() { const g = L && L.querySelector('.gm-grid'); if (g) g.classList.remove('sg-on'); }
  };
})();
