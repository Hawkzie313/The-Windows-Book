/* =========================================================
   GAMING — what is known about a game (genre, tags, reviews,
   who made it, its size here), your own rating of it, and
   the Hall of Fame: the games you put on the wall yourself.
   Used by menu6.js on every game's page.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const api = () => window.hawkzy && window.hawkzy.games;
  const DEMO = { src: 'Steam', appid: '1245620', genres: ['Action', 'RPG'], tags: ['Souls-like', 'Open World', 'Dark Fantasy', 'Difficult', 'Co-op', 'Exploration'], about: 'Rise, Tarnished, and be guided by grace to brandish the power of the Elden Ring and become an Elden Lord in the Lands Between.',
    dev: ['FromSoftware, Inc.'], pub: ['Bandai Namco'], date: '24 Feb, 2022', players: ['Single-player', 'Online Co-op'], review: { pct: 93, count: 712345, word: 'Very Positive' }, critics: 94, now: 41233 };
  const big = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + ' million' : n >= 1e4 ? Math.round(n / 1e3) + ' thousand' : Math.round(n).toLocaleString('en-GB');
  const gb = (b) => b >= 1073741824 ? (b / 1073741824).toFixed(b < 10737418240 ? 1 : 0) + ' GB' : Math.max(1, Math.round(b / 1048576)) + ' MB';

  /* the same game has one key everywhere: its Steam number, or its name */
  const key = (g) => g.k || (g.plat === 'steam' ? `s:${g.id}` : g.kind === 'steam' && g.appid ? `s:${g.appid}` : `n:${String(g._orig || g.name).toLowerCase().trim()}`);

  /* ---------- your rating: 1 to 10, shown as five stars ---------- */
  let rate = load('hawkzy-gm-rate', {});
  const rating = (g) => rate[key(g)] || 0;
  function setRate(g, n) { const k = key(g); if (!n || rate[k] === n) delete rate[k]; else rate[k] = n; save('hawkzy-gm-rate', rate); }
  const STAR = 'M12 2.600l2.900 6 6.600.900-4.800 4.600 1.200 6.500L12 17.500l-5.900 3.100 1.200-6.500L2.500 9.500l6.600-.900z';
  function stars(g) {
    const r = rating(g);
    return `<div class="gc-stars" role="group" aria-label="Your rating">${[1, 2, 3, 4, 5].map((i) => {
      const f = Math.max(0, Math.min(2, r - (i - 1) * 2)) * 50;
      return `<span class="gc-star"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="o" d="${STAR}"/><path class="f" d="${STAR}" style="clip-path:inset(0 ${100 - f}% 0 0)"/></svg><button data-gc="rate" data-n="${i * 2 - 1}" aria-label="${i * 2 - 1} out of 10"></button><button data-gc="rate" data-n="${i * 2}" aria-label="${i * 2} out of 10"></button></span>`;
    }).join('')}<b>${r ? `${r}<small>/10</small>` : '<small>Not rated yet</small>'}</b></div>`;
  }
  const mark = (g) => { const r = rating(g); return r ? `<i class="gc-mark" title="You gave it ${r} out of 10">★ ${r}</i>` : ''; };
  // a game of your own got another name: its rating and its place on the wall go with it
  function renamed(g, name) {
    const a = key(g), b = key({ ...g, name, _orig: undefined }); if (a === b) return;
    if (rate[a]) { rate[b] = rate[a]; delete rate[a]; save('hawkzy-gm-rate', rate); }
    const h = hof.find((x) => x.k === a); if (h) { h.k = b; h.name = name; saveHof(); }
  }

  /* ---------- facts: asked for once, when a game's page is open ---------- */
  const facts = new Map(), disk = new Map();
  let again = () => {};
  function factsOf(g) {
    const k = key(g);
    if (!facts.has(k)) {
      facts.set(k, null);
      const ask = api() && api().facts ? api().facts(k.startsWith('s:') ? k.slice(2) : null, g.name) : new Promise((r) => setTimeout(() => r(DEMO), 250));
      ask.then((v) => facts.set(k, v), (e) => { facts.set(k, { error: String((e && e.message) || e) }); setTimeout(() => facts.delete(k), 20000); }).then(() => again(k));
    }
    return facts.get(k);
  }
  function diskOf(g) {
    const p = g.plat && g.hours !== undefined && !g.kind ? g.plat : 'fav', k = p + ':' + g.id;
    if (!disk.has(k)) {
      disk.set(k, null);
      const ask = api() && api().disk ? api().disk(p, String(g.id)) : Promise.resolve({ bytes: 62.4 * 1073741824, free: 210 * 1073741824, dir: 'D:\\Games' });
      ask.then((v) => disk.set(k, v), () => disk.set(k, { none: true })).then(() => again(key(g)));
    }
    return disk.get(k);
  }
  const tile = (label, val, sub, cls) => `<div class="gc-tile ${cls || ''}"><label>${label}</label><b>${val}</b><small>${sub || ''}</small></div>`;
  const grade = (n) => n >= 80 ? 'good' : n >= 60 ? 'mid' : 'bad';
  function html(g, o) {
    const f = factsOf(g), d = g.gone ? { none: true } : diskOf(g), h = inHall(g);
    const ok = f && !f.none && !f.error;
    const dl = [];
    if (ok && f.dev && f.dev.length) dl.push(['Made by', esc(f.dev.join(', '))]);
    if (ok && f.pub && f.pub.length && f.pub.join() !== (f.dev || []).join()) dl.push(['Published by', esc(f.pub.join(', '))]);
    if (ok && f.date) dl.push([f.soon ? 'Comes out' : 'Released', esc(f.date)]);
    if (ok && f.players && f.players.length) dl.push(['Plays as', esc(f.players.join(' · '))]);
    if (!d) dl.push(['Size here', 'Counting…']); else if (d.bytes) dl.push(['Size here', `${d.partial ? 'More than ' : ''}${gb(d.bytes)}${d.free ? ` <small>· ${gb(d.free)} free on ${esc(String(d.dir || '').slice(0, 2))}</small>` : ''}`]);
    return `<div class="gc" data-id="gc-${esc(key(g))}">
      <div class="gc-mine"><div><label>Your rating</label>${stars(g)}</div>
        <button class="chip gc-hall ${h ? 'on' : ''}" data-gc="hall" title="${h ? 'Take it off the wall again' : 'Give this game a place in your Hall of Fame'}">♛ ${h ? 'In the Hall of Fame' : 'Hall of Fame'}</button></div>
      ${f === null ? '<div class="gc-tiles">' + '<div class="gc-tile wait"></div>'.repeat(3) + '</div>' : ok && (f.review || f.critics || f.now) ? `<div class="gc-tiles">
        ${f.review ? tile('Players say', f.review.pct + ' %', `${esc(f.review.word || '')} · ${big(f.review.count)} reviews`, grade(f.review.pct)) : ''}
        ${f.critics ? tile('Critics say', f.critics + '<small>/100</small>', f.src === 'Steam' ? 'Metacritic' : 'Average of reviews', grade(f.critics)) : ''}
        ${f.now ? tile('Playing now', big(f.now), 'on Steam, worldwide') : ''}</div>` : ''}
      ${ok && f.genres && f.genres.length ? `<div class="gc-row"><label>Genre</label><span>${f.genres.map((x) => `<i class="gc-tag g">${esc(x)}</i>`).join('')}</span></div>` : ''}
      ${ok && f.tags && f.tags.length ? `<div class="gc-row"><label>Tags</label><span>${f.tags.filter((x) => !(f.genres || []).includes(x)).slice(0, o && o.small ? 8 : 12).map((x) => `<i class="gc-tag">${esc(x)}</i>`).join('')}</span></div>` : ''}
      ${ok && f.about ? `<p class="gc-about">${esc(f.about)}</p>` : ''}
      ${f && f.none ? '<p class="muted-s">Neither Steam nor Wikipedia knows a game with this name. Right-click it on the left page and give it its full name, then the book looks again.</p>' : ''}
      ${f && f.error ? `<p class="muted-s">Genre, tags and reviews need the internet: ${esc(f.error)}.</p>` : ''}
      ${dl.length ? `<dl class="gm-fgdl">${dl.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>` : ''}
      ${ok ? `<p class="gc-src">From ${f.src === 'Steam' ? `Steam${key(g).startsWith('n:') ? ', where this game is sold too' : ''}${f.critics ? ' and Metacritic' : ''}` : 'Wikipedia and Wikidata'}</p>` : ''}</div>`;
  }

  // the short version, above your own numbers
  function strip(g) {
    const f = factsOf(g), ok = f && !f.none && !f.error, h = inHall(g);
    return `<div class="gc gc-strip" data-id="gs-${esc(key(g))}"><div class="gc-mine"><div><label>Your rating</label>${stars(g)}</div><button class="chip gc-hall ${h ? 'on' : ''}" data-gc="hall">♛ ${h ? 'In the Hall of Fame' : 'Hall of Fame'}</button></div>
      ${ok ? `<div class="gc-line">${f.review ? `<b class="${grade(f.review.pct)}">${f.review.pct} %</b><span>${esc(f.review.word || 'of players like it')}</span>` : f.critics ? `<b class="${grade(f.critics)}">${f.critics}/100</b><span>from critics</span>` : ''}${(f.genres || []).slice(0, 4).map((x) => `<i class="gc-tag g">${esc(x)}</i>`).join('')}</div>` : ''}</div>`;
  }
  /* ---------- Hall of Fame ---------- */
  let hof = load('hawkzy-gm-hof', []); if (!Array.isArray(hof)) hof = [];
  let hofSel = load('hawkzy-gm-hofsel', '');
  const saveHof = () => save('hawkzy-gm-hof', hof);
  const inHall = (g) => hof.some((x) => x.k === key(g));
  function toggleHall(g) {
    const k = key(g);
    if (inHall(g)) hof = hof.filter((x) => x.k !== k);
    else { hof.push({ k, name: g.name, cover: String(g.cover || '').startsWith('data:') ? '' : g.cover || '', coverWeb: g.coverWeb || '', note: '', at: Date.now() }); hofSel = k; }
    saveHof();
  }
  // the game itself as it is on the PC now; one that was uninstalled keeps its place, name and cover
  const live = (h, find) => { const g = find(h.k); return g ? Object.assign(Object.create(null), g, { k: h.k }) : { k: h.k, name: h.name, cover: h.cover, coverWeb: h.coverWeb || (h.k.startsWith('s:') ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${h.k.slice(2)}/library_600x900.jpg` : ''), icon: '', hours: 0, gone: true }; };
  function hallLeft(L, morph, coverHTML, wireImgs, find, hrs) {
    L.querySelector('.gm-sum').hidden = true;
    L.querySelector('.gm-note').innerHTML = hof.length ? `<span>${hof.length} game${hof.length === 1 ? '' : 's'} on your wall</span>` : '';
    L.querySelector('.gm-sort').hidden = true;
    const grid = L.querySelector('.gm-grid');
    if (!hof.length) { grid.innerHTML = `<div class="gc-empty"><span>♛</span><h3>Your wall is empty</h3><p>Open a game under This PC and press <b>♛ Hall of Fame</b>. The first one you choose gets the crown, and you can move them around here.</p></div>`; return; }
    if (!hof.some((x) => x.k === hofSel)) hofSel = hof[0].k;
    const box = (h, i) => { const g = live(h, find); return `<button class="gc-hof p${i + 1} ${h.k === hofSel ? 'on' : ''}" data-id="${esc(h.k)}" data-hof="${esc(h.k)}" draggable="true" title="${esc(g.name)}">
      <i class="gc-no">${i === 0 ? '♛' : i + 1}</i><div class="gm-cover">${coverHTML(g, true)}</div><b>${esc(g.name)}</b><small>${[rating(g) ? `★ ${rating(g)}/10` : '', g.hours ? hrs(g.hours) : '', g.gone ? 'not installed' : ''].filter(Boolean).join(' · ') || '&nbsp;'}</small></button>`; };
    morph(grid, `<div class="gc-podium" data-n="${Math.min(3, hof.length)}">${hof.slice(0, 3).map(box).join('')}</div>${hof.length > 3 ? `<div class="gc-wall">${hof.slice(3).map((h, i) => box(h, i + 3)).join('')}</div>` : ''}`);
    wireImgs(grid);
  }
  function hallRight(box, morph, coverHTML, wireImgs, find, hrs) {
    const i = hof.findIndex((x) => x.k === hofSel), h = hof[i];
    if (!h) { box.innerHTML = '<section class="pane grow"><div class="pane-head"><h3>Hall of Fame</h3></div><div class="pane-body"><p class="muted-s">The games you are proudest of, or love the most. Choose them yourself; nothing gets in by itself.</p></div></section>'; return; }
    const g = live(h, find);
    morph(box, `<section class="pane grow gm-pgpane gc-hallpane"><div class="pane-head"><h3>${esc(g.name)}</h3><i class="gm-pgplat">${i === 0 ? '♛ Number one' : 'Number ' + (i + 1)}</i></div>
      <div class="pane-body"><div class="gm-pghero"><div class="gm-cover">${coverHTML(g, true)}</div>
        <div class="gc-herotext">${g.hours ? `<div class="gd-hours">${hrs(g.hours)}</div><div class="muted-s">played</div>` : g.gone ? '<div class="muted-s">Not on this PC now. It keeps its place here.</div>' : ''}
          <div class="gm-fgbtns">${g.gone ? '' : '<button class="gold-btn" data-gc="hplay">▶ Play</button>'}${i > 0 ? '<button class="chip" data-gc="htop">♛ Put first</button><button class="chip" data-gc="hup">▲ Up</button>' : ''}${i < hof.length - 1 ? '<button class="chip" data-gc="hdown">▼ Down</button>' : ''}</div></div></div>
        <label class="gc-why">Why it’s here<textarea data-gc="note" data-keep="${esc(h.k)}" maxlength="600" rows="3" placeholder="The moment you remember best, who you played it with …">${esc(h.note || '')}</textarea></label>
        ${html(g)}</div></section>`);
    const ta = box.querySelector('textarea'); if (ta && document.activeElement !== ta && ta.value !== (h.note || '')) ta.value = h.note || '';
    wireImgs(box);
  }
  const move = (to) => { const i = hof.findIndex((x) => x.k === hofSel); if (i < 0) return; const [h] = hof.splice(i, 1); hof.splice(Math.max(0, Math.min(hof.length, to(i))), 0, h); saveHof(); };
  // a click on the card; returns true when something changed
  function click(e, g, play) {
    const b = e.target.closest('[data-gc]'); if (!b) return false;
    const a = b.dataset.gc;
    if (a === 'rate' && g) { setRate(g, +b.dataset.n); return true; }
    if (a === 'hall' && g) { toggleHall(g); return true; }
    if (a === 'hplay' && g) { play(g); return false; }
    if (a === 'htop') { move(() => 0); return true; }
    if (a === 'hup') { move((i) => i - 1); return true; }
    if (a === 'hdown') { move((i) => i + 1); return true; }
    return false;
  }
  function wire(L, R, shown, redraw) {
    const grid = L.querySelector('.gm-grid'); let from = '';
    grid.addEventListener('dragstart', (e) => { const b = e.target.closest('[data-hof]'); if (b) { from = b.dataset.hof; e.dataTransfer.effectAllowed = 'move'; } });
    grid.addEventListener('dragover', (e) => { if (from && e.target.closest('[data-hof]')) e.preventDefault(); });
    grid.addEventListener('drop', (e) => { const b = e.target.closest('[data-hof]'); if (!from || !b) return; e.preventDefault(); const to = hof.findIndex((x) => x.k === b.dataset.hof); hofSel = from; from = ''; move(() => to); redraw(); });
    grid.addEventListener('dragend', () => { from = ''; });
    R.addEventListener('input', (e) => { if (e.target.dataset && e.target.dataset.gc === 'note' && shown()) { const h = hof.find((x) => x.k === hofSel); if (h) { h.note = e.target.value.slice(0, 600); saveHof(); } } });
  }
  window.TwbGameCard = { html, strip, mark, rating, renamed, key, inHall, toggleHall, hallLeft, hallRight, click, wire, forget: (g) => facts.delete(key(g)),
    count: () => hof.length, pick: (k) => { hofSel = k; save('hawkzy-gm-hofsel', k); }, picked: (find) => { const h = hof.find((x) => x.k === hofSel); return h ? live(h, find) : null; }, onFacts: (cb) => { again = cb; } };
})();
