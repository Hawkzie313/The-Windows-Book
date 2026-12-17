/* =========================================================
   Gaming Tools › Mods (mods.rs does the work)
   Browse:     pick a game, search, filter and sort its mods on Nexus
               Mods, Thunderstore, Modrinth, the Steam Workshop and
               CurseForge; Install puts them in the game.
   Installed:  every mod on this PC, by game, with on / off and remove.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const api = () => window.hawkzy && window.hawkzy.mods;
  const msg = (e) => String((e && e.message) || e);
  const big = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(Math.round(n || 0)));
  const size = (b) => (!b ? '' : b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(b < 1e7 ? 1 : 0) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  const ago = (t) => { if (!t) return ''; const d = Math.floor((Date.now() - t) / 864e5); return d < 1 ? 'today' : d < 31 ? `${d} d ago` : d < 365 ? `${Math.round(d / 30.4)} mo ago` : `${(d / 365).toFixed(1).replace('.0', '')} y ago`; };
  const pic = (u, c) => `<span class="md-pic ${c || ''}"><i>❖</i>${/^https:\/\//.test(u || '') ? `<img data-hide src="${esc(u)}" alt="" loading="lazy">` : ''}</span>`;
  const SRC = { nexus: 'Nexus Mods', thunder: 'Thunderstore', modrinth: 'Modrinth', workshop: 'Steam Workshop', curse: 'CurseForge', file: 'A file' };
  const SORT = { best: 'Best liked', down: 'Most downloaded', new: 'Newest', upd: 'Last updated', name: 'Name' };
  const MOD = (i) => ({ src: 'nexus', id: String(i), name: ['SkyUI', 'Immersive Armors', 'A Quality World Map', 'Realistic Water'][i % 4], by: 'someone', text: 'A short line that says what this mod does in the game.', pic: '', down: 2.6e7 / (i + 1), likes: 9e5 / (i + 1), size: 2.7e6, at: Date.now() - i * 9e8, ver: '6.1', cat: 'User Interface', url: '' });
  const DEMO = {
    games: async () => [{ plat: 'steam', id: '489830', name: 'Skyrim Special Edition', src: { nexus: 'skyrimspecialedition', nexusId: 1704, workshop: '489830' }, own: 'Main menu › Creations' }, { plat: 'mc', id: 'java', name: 'Minecraft', src: { modrinth: 'minecraft', curse: 'minecraft' } }],
    browse: async () => ({ total: 127169, per: 20, mods: Array.from({ length: 12 }, (_, i) => MOD(i)) }), cats: async () => [['User Interface', 'User Interface'], ['Armour', 'Armour']], info: async () => ({ text: 'The longer text about the mod.', needs: ['Skyrim Script Extender'], ver: '6.1', file: 'SkyUI' }),
    installed: async () => [{ plat: 'steam', id: '489830', name: 'Skyrim Special Edition', folder: 'D:\\Games\\Skyrim\\Data', own: [{ ...MOD(0), id: 'm1', on: true, n: 3 }], workshop: [], vortex: ['USSEP'], found: [] }], find: async () => [], onState: () => {}
  };
  const A = () => api() || DEMO;

  let L = null, R = null, started = false;
  let view = load('twb-md-view', 'browse'), games = null, extra = load('twb-md-extra', []), gk = load('twb-md-game', ''), src = load('twb-md-src', ''), sort = load('twb-md-sort', 'best');
  let q = '', cat = '', page = 1, res = null, err = '', cats = [], sel = null, info = null, turn = 0, timer = 0;
  let job = null;                                     // what is going on: { step, name, pct, text … }
  let inst = null, ig = load('twb-md-igame', ''), iErr = '', iFind = '', found = null;
  const key = (g) => g.plat + ':' + g.id;
  const allGames = () => [...(games || []), ...extra.filter((x) => !(games || []).some((g) => key(g) === key(x)))];
  const game = () => allGames().find((g) => key(g) === gk);
  const sources = (g) => ['workshop', 'nexus', 'thunder', 'modrinth', 'curse'].filter((s) => g && g.src[s]);
  const isIn = (m) => { const g = inst && inst.find((x) => key(x) === gk); return g && (m.src === 'workshop' ? g.workshop.some((x) => x.id === m.id) : g.own.some((x) => x.sid === m.id && x.src === m.src)); };

  /* ---------- browse: left ---------- */
  function drawTop() {
    const el = L && L.querySelector('.md-l'); if (!el) return;
    if (!el.querySelector('.md-view')) el.innerHTML = `<div class="md-view seg"><button class="chip" data-mview="browse">Browse mods</button><button class="chip" data-mview="inst">Installed mods</button></div><div class="md-page"></div>`;
    el.querySelectorAll('[data-mview]').forEach((b) => b.classList.toggle('on', b.dataset.mview === view));
    if (view === 'inst') return drawInst();
    const p = el.querySelector('.md-page');
    if (!p.querySelector('.md-game')) p.innerHTML = `<section class="pane md-pickp"><div class="pane-body">
        <div class="md-row"><select class="md-game" aria-label="Game"></select><input class="md-other" placeholder="Another game…" title="Mods of a game that isn’t on this PC" aria-label="Another game"></div><div class="md-found"></div>
        <div class="md-srcs"></div>
        <div class="md-row md-filters"><input class="md-q" placeholder="Search mods…" aria-label="Search mods"><select class="md-cat" aria-label="Kind"></select><select class="md-sort" aria-label="Sort">${Object.entries(SORT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div></div></section>
      <section class="pane grow"><div class="pane-body md-list"></div><div class="md-foot"></div></section>`;
    const g = game(), s = p.querySelector('.md-game'), used = allGames().filter((x) => sources(x).length);
    s.innerHTML = `<option value="">${games ? 'Choose a game' : 'Looking for your games…'}</option>` + used.map((x) => `<option value="${esc(key(x))}">${esc(x.name)}${x.plat ? '' : ' (not on this PC)'}</option>`).join('');
    s.value = gk;
    p.querySelector('.md-found').innerHTML = found ? found.map((f, i) => `<button class="chip" data-mfound="${i}">${esc(f.name)}</button>`).join('') || '<span class="muted-s">No site has mods for that name.</span>' : '';
    p.querySelector('.md-srcs').innerHTML = g ? sources(g).map((x) => `<button class="chip md-s-${x} ${x === src ? 'on' : ''}" data-msrc="${x}">${SRC[x]}</button>`).join('') + (g.own ? `<span class="md-own" title="${esc(g.own)}">This game has its own mods page: <b>${esc(g.own)}</b>${g.plat && g.plat !== 'mc' ? ' <button class="linkish" data-mplay>Start the game</button>' : ''}</span>` : '') : '';
    p.querySelector('.md-sort').value = sort;
    if (document.activeElement !== p.querySelector('.md-q')) p.querySelector('.md-q').value = q;
    const c = p.querySelector('.md-cat'); c.hidden = !cats.length; c.innerHTML = '<option value="">All kinds</option>' + cats.map((x) => `<option value="${esc(x[0])}">${esc(x[1])}</option>`).join(''); c.value = cat;
    drawList();
  }
  function drawList() {
    const p = L && L.querySelector('.md-list'); if (!p) return;
    const g = game(), f = L.querySelector('.md-foot');
    if (!g || src === 'curse') {
      p.innerHTML = !g ? `<p class="muted-s">Choose a game to see its mods. ${games ? `${games.filter((x) => sources(x).length).length} of your games have a place with mods.` : ''}</p>` : `<div class="md-curse"><h4>CurseForge</h4><p>CurseForge shows its mods only on its own site. The book opens it, waits for the file you download and installs it in ${esc(g.name)}.</p><button class="gold-btn" data-mcurse ${g.plat ? '' : 'disabled'}>Open CurseForge and wait for the file</button></div>`;
      f.innerHTML = ''; return;
    }
    p.innerHTML = err ? `<p class="muted-s">${esc(err)} <button class="chip sm" data-mretry>Try again</button></p>` : !res ? '<p class="muted-s">Looking for mods…</p>' : res.mods.map((m) => `
      <button class="md-card ${sel && sel.id === m.id ? 'on' : ''}" data-mod="${esc(m.id)}">${pic(m.pic)}<span class="md-main"><b>${esc(m.name)}</b><small class="md-text">${esc(m.text)}</small>
        <small class="md-st"><span title="Downloads">⤓ ${big(m.down)}</span><span title="Likes">♥ ${big(m.likes)}</span>${m.size ? `<span>${size(m.size)}</span>` : ''}<span title="Last updated">${ago(m.at)}</span>${m.cat ? `<span class="md-c">${esc(m.cat)}</span>` : ''}</small></span>${isIn(m) ? '<em class="md-in">✓ Installed</em>' : ''}</button>`).join('') || '<p class="muted-s">No mods found here.</p>';
    const pages = res ? Math.max(1, Math.ceil(res.total / res.per)) : 1;
    f.innerHTML = res && res.total ? `<button class="chip sm" data-mpage="-1" ${page < 2 ? 'disabled' : ''}>‹ Back</button><span class="muted-s">${Number(res.total).toLocaleString('en-GB')} mods · page ${page} of ${pages.toLocaleString('en-GB')}</span><button class="chip sm" data-mpage="1" ${page >= pages ? 'disabled' : ''}>Next ›</button>` : '';
  }
  async function browse(reset) {
    const g = game(); if (!g) { res = null; sel = null; return draw(); }
    if (!sources(g).length) { res = { total: 0, per: 20, mods: [] }; src = ''; return draw(); }
    if (!sources(g).includes(src)) { src = sources(g)[0] || ''; cats = []; cat = ''; loadCats(); }
    if (reset) page = 1;
    const n = ++turn; res = null; err = ''; draw();
    if (!src || src === 'curse') return;
    try { const r = await A().browse(src, String(g.src[src]), q, sort, cat, page); if (n === turn) res = r; } catch (e) { if (n === turn) err = msg(e); }
    if (n !== turn) return;
    // a Steam game without a Workshop: take that button away and go to the next site
    if (src === 'workshop' && res && !res.mods.length && !q && !cat && page === 1) { delete g.src.workshop; if (sources(g).length) return browse(true); }
    const l = L && L.querySelector('.md-list'); if (l) l.scrollTop = 0;
    if (src === 'workshop' && res) { const t = new Set([...cats.map((c) => c[0]), ...res.mods.flatMap((m) => m.tags || [])]); cats = [...t].filter((x) => x && !/^\d/.test(x)).sort().slice(0, 60).map((x) => [x, x]); }
    draw();
  }
  async function loadCats() { const g = game(), s = src; if (!g || !s || s === 'workshop' || s === 'curse') return; try { const c = await A().cats(s, String(g.src[s]), g.src.nexusId || 0); if (s === src && game() === g) { cats = c; drawTop(); } } catch {} }
  async function pickMod(id) {
    const m = res && res.mods.find((x) => x.id === id); if (!m) return;
    sel = m; info = null; draw();
    try { const i = await A().info(m.src, String((game() || { src: {} }).src[m.src] || ''), m.id, m.gid || 0); if (sel === m) { info = i; drawRight(); } } catch (e) { if (sel === m) { info = { text: msg(e), needs: [] }; drawRight(); } }
  }

  /* ---------- the right page ---------- */
  const jobHTML = () => {
    if (!job) return '';
    const t = { look: 'Looking up what it needs…', down: `Downloading ${esc(job.name || '')}${job.pct ? ` · ${job.pct}%` : job.got ? ` · ${size(job.got)}` : '…'}`, put: `Putting ${esc(job.name || 'the files')} in the game…`,
      done: `<b>✓ ${esc(job.name || 'The mod')} is installed.</b> ${esc(job.note || '')}`, error: esc(job.text || ''), wait: `<b>The page is open in your browser.</b> Press the download button there (Nexus: Manual download, Slow download is free). The book waits for the file and installs it by itself.`,
      ask: job.run ? `<b>${esc(job.file)}</b> is an installer of its own. Start it? Windows checks it first.` : `<b>${esc(job.file)}</b> came in. Is this the mod?` }[job.step];
    return `<div class="md-job ${job.step}"><span>${t}</span>${job.step === 'down' ? `<i class="md-bar"><u style="width:${job.pct || 3}%"></u></i>` : ''}${job.step === 'ask' ? `<button class="gold-btn sm" data-mtake>${job.run ? 'Start it' : 'Yes, install it'}</button>` : ''}${['wait', 'ask'].includes(job.step) ? '<button class="chip sm" data-mstop>Stop waiting</button>' : ''}${['done', 'error'].includes(job.step) ? '<button class="chip sm" data-mclose>OK</button>' : ''}</div>`;
  };
  const working = () => job && ['look', 'down', 'put'].includes(job.step);
  function drawRight() {
    const el = R && R.querySelector('.md-r'); if (!el) return;
    if (view === 'inst') return drawInstRight(el);
    const g = game(), m = sel;
    if (!m) {
      el.innerHTML = `<section class="pane grow"><div class="pane-head"><h3>${g ? esc(g.name) : 'Mods'}</h3></div><div class="pane-body">${jobHTML()}<p class="muted-s">Pick a mod on the left to read about it and install it.</p>
        ${g && g.plat ? '<div class="sub-h">Already have a file?</div><p class="muted-s">A .zip, .7z, .rar, .jar or .pak you downloaded yourself goes in the same way.</p><button class="chip" data-mfile>Install a mod from a file…</button>' : ''}
        <div class="sub-h">Good to know</div><ul class="md-tips"><li>A file of the game that a mod replaces is kept, and comes back when you turn the mod off.</li><li>Thunderstore and Modrinth mods come with the mods they need.</li><li>Online games with an anti-cheat can ban mods: read the game’s rules first.</li></ul></div></section>`;
      return;
    }
    const i = info || { needs: [] }, done = isIn(m), here = g && g.plat;
    const how = m.src === 'workshop' ? ['Open in Steam to subscribe', 'Steam adds it and keeps it up to date.'] : m.src === 'nexus' ? [done ? 'Install again' : 'Install', 'Nexus Mods gives files only to people: its page opens, you press download, the book does the rest. A free account is needed there.'] : [done ? 'Update or install again' : 'Install', 'Downloads it and puts it in the game, with the mods it needs.'];
    el.innerHTML = `<section class="pane grow md-det"><div class="pane-head"><h3>${esc(m.name)}</h3><i class="gm-pgplat">${SRC[m.src]}</i></div><div class="pane-body">
      <div class="md-hero">${pic(m.pic, 'big')}<dl class="gm-fgdl">${m.by ? `<dt>Made by</dt><dd>${esc(m.by)}</dd>` : ''}${m.cat ? `<dt>Kind</dt><dd>${esc(m.cat)}</dd>` : ''}${i.ver || m.ver ? `<dt>Version</dt><dd>${esc(i.ver || m.ver)}</dd>` : ''}${i.size || m.size ? `<dt>Size</dt><dd>${size(i.size || m.size)}</dd>` : ''}<dt>Updated</dt><dd>${ago(m.at)}</dd><dt>Downloads</dt><dd>${big(m.down)}</dd><dt>Likes</dt><dd>${big(m.likes)}</dd></dl></div>
      <div class="gm-fgbtns"><button class="gold-btn" data-minst ${!here || working() ? 'disabled' : ''}>${how[0]}</button><button class="chip" data-mopen="${esc(m.url)}">Its page ↗</button>${done ? '<span class="md-in">✓ Installed</span>' : ''}</div>
      <p class="muted-s">${here ? how[1] : 'This game isn’t on this PC, so there is nothing to install it in.'}</p>${jobHTML()}
      ${i.needs && i.needs.length ? `<div class="sub-h">Needs</div><p class="md-needs">${i.needs.map((n) => `<span>${esc(n)}</span>`).join('')}</p>${m.src === 'nexus' ? '<p class="muted-s">Install these too: search their names on the left.</p>' : ''}` : ''}
      <div class="sub-h">About</div><p class="md-long">${info ? esc(i.text || m.text) : esc(m.text)}</p></div></section>`;
  }
  async function install() {
    const g = game(), m = sel; if (!g || !m || !api()) { job = { step: 'error', text: 'Installing works in the app' }; return drawRight(); }
    if (m.src === 'workshop') return api().open(m.id, true).catch((e) => { job = { step: 'error', text: msg(e) }; drawRight(); });
    const i = { name: m.name, ver: (info && info.ver) || m.ver || '', by: m.by, pic: m.pic, url: m.url };
    try {
      if (m.src === 'nexus') { await api().fetch(g.plat, g.id, 'nexus', String(g.src.nexus), m.id, i); job = { step: 'wait' }; return drawRight(); }
      job = { step: 'look' }; drawRight();
      const r = await api().install(g.plat, g.id, m.src, m.id, i);
      job = { step: 'done', name: r.names.length > 1 ? `${m.name} (with ${r.names.length - 1} it needs)` : m.name, note: r.note };
    } catch (e) { job = { step: 'error', text: msg(e) }; }
    drawRight(); loadInst();
  }

  /* ---------- installed ---------- */
  const count = (g) => g.own.length + g.workshop.length + g.vortex.length + g.found.length;
  async function loadInst() { try { inst = await A().installed(); iErr = ''; } catch (e) { iErr = msg(e); } draw(); }
  function drawInst() {
    const p = L.querySelector('.md-page');
    if (!p.querySelector('.md-ifind')) p.innerHTML = '<section class="pane grow"><div class="pane-head"><h3>Games with mods</h3><button class="chip" data-mlook>⟳ Look again</button></div><div class="pane-body"><input class="md-ifind" placeholder="Find a game or a mod…" aria-label="Find a game or a mod"><div class="md-igames"></div></div></section>';
    const k = iFind.toLowerCase(), names = (g) => [...g.own, ...g.workshop, ...g.found].map((x) => x.name).concat(g.vortex).join(' ');
    const l = (inst || []).filter((g) => (count(g) || (k && g.name.toLowerCase().includes(k))) && (!k || (g.name + ' ' + names(g)).toLowerCase().includes(k))).sort((a, b) => count(b) - count(a));
    if (l.length && !l.some((g) => key(g) === ig)) ig = key(l[0]);
    p.querySelector('.md-igames').innerHTML = iErr ? `<p class="muted-s">${esc(iErr)}</p>` : !inst ? '<p class="muted-s">Looking in your games’ mod folders…</p>' : l.map((g) => `<button class="ac-row ${key(g) === ig ? 'on' : ''}" data-mig="${esc(key(g))}"><span class="ac-main"><b>${esc(g.name)}</b><small>${[g.own.length && `${g.own.length} by the book`, g.workshop.length && `${g.workshop.length} Workshop`, g.vortex.length && `${g.vortex.length} Vortex`, g.found.length && `${g.found.length} in its folder`].filter(Boolean).join(' · ') || 'No mods'}</small></span><span class="ac-num"><b>${count(g)}</b></span></button>`).join('') || '<p class="muted-s">No mods yet. Browse mods finds some; type a game’s name here to choose its mods folder.</p>';
  }
  function drawInstRight(el) {
    const g = inst && inst.find((x) => key(x) === ig), old = el.querySelector('.md-ilist'), keep = old && old.dataset.g === ig ? old.scrollTop : 0;
    if (!g) { el.innerHTML = `<section class="pane grow"><div class="pane-body">${jobHTML()}<p class="muted-s">${inst ? 'The mods of a game show here.' : 'Looking…'}</p></div></section>`; return; }
    const part = (t, l, f) => (l.length ? `<div class="sub-h">${t} <small class="muted-s">· ${l.length}</small></div>${l.map(f).join('')}` : '');
    const line = (x, sub, btn, cls) => `<div class="md-i ${cls || ''}">${pic(x.pic)}<span class="md-main"><b>${esc(x.name)}</b><small>${sub}</small></span>${btn}</div>`;
    el.innerHTML = `<section class="pane grow"><div class="pane-head"><h3>${esc(g.name)}</h3><span class="muted-s">${count(g)} mods</span></div><div class="pane-body md-ilist" data-g="${esc(ig)}">${jobHTML()}
      <div class="gm-fgbtns"><button class="gold-btn sm" data-mfind>Find more mods</button><button class="chip" data-mfile>Install from a file…</button></div>
      ${part('Installed by the book', g.own, (x) => line(x, `${SRC[x.src] || ''}${x.ver ? ' · ' + esc(x.ver) : ''}${x.size ? ' · ' + size(x.size) : ''} · ${x.n} files · ${ago(x.at)}`, `<label class="md-on" title="Turn it on or off"><input type="checkbox" data-mon="${esc(x.id)}" ${x.on ? 'checked' : ''} aria-label="${esc(x.name)} on or off"><i></i></label><button class="chip sm" data-mdel="${esc(x.id)}">Remove</button>`, x.on ? '' : 'off'))}
      ${part('From the Steam Workshop', g.workshop, (x) => line(x, `${size(x.size)}${x.at ? ' · updated ' + ago(x.at) : ''}`, `<button class="chip sm" data-mws="${esc(x.id)}" title="Unsubscribe is on its page in Steam">In Steam</button>`))}
      ${part('Put there by Vortex', g.vortex.map((n) => ({ name: n })), (x) => line(x, 'Change it in Vortex', ''))}
      ${part('Also in the mods folder', g.found, (x) => line(x, x.at ? ago(x.at) : '', `<button class="chip sm" data-mbin="${esc(x.path)}" title="To the Recycle Bin">Remove</button>`))}
      ${g.menu ? `<p class="muted-s">This game also has its own mods page: ${esc(g.menu)}</p>` : ''}
      <div class="sub-h">Mods folder</div><p class="muted-s rp-dir">${g.folder ? esc(g.folder) : 'The book doesn’t know where this game reads its mods.'}</p>
      <div class="gm-fgbtns"><button class="chip" data-mfold="open">Open</button><button class="chip" data-mfold="pick">Choose another…</button>${g.chosen ? '<button class="chip" data-mfold="auto">Back to the book’s choice</button>' : ''}</div></div></section>`;
    el.querySelector('.md-ilist').scrollTop = keep;
  }
  const draw = () => { if (!L || !L.isConnected) return; drawTop(); drawRight(); };
  const fail = (e) => { job = { step: 'error', text: msg(e) }; drawRight(); };
  const sure = (b, t) => { if (b.classList.contains('sure')) return true; b.classList.add('sure'); b.textContent = 'Sure?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('sure'); b.textContent = t; } }, 2500); return false; };

  async function click(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.mview) { view = d.mview; save('twb-md-view', view); L.querySelector('.md-page').innerHTML = ''; if (view === 'inst') loadInst(); return draw(); }
    if (d.msrc) { src = d.msrc; save('twb-md-src', src); cats = []; cat = ''; sel = null; loadCats(); return browse(true); }
    if (d.mfound) { const g = found[+d.mfound]; extra = [g, ...extra.filter((x) => key(x) !== key(g))].slice(0, 12); save('twb-md-extra', extra); found = null; L.querySelector('.md-other').value = ''; return setGame(key(g)); }
    if (d.mod) return pickMod(d.mod);
    if (d.mpage) { page += +d.mpage; return browse(); }
    if ('mretry' in d) return browse();
    if ('minst' in d) return install();
    if (d.mopen && api()) return api().open(d.mopen, false).catch(fail);
    if ('mclose' in d) { job = null; return drawRight(); }
    if (d.mig) { ig = d.mig; save('twb-md-igame', ig); return draw(); }
    if ('mlook' in d) { inst = null; draw(); return loadInst(); }
    if ('mfind' in d) { view = 'browse'; save('twb-md-view', view); L.querySelector('.md-page').innerHTML = ''; return setGame(ig); }
    if (!api()) return fail('This works in the app');
    if ('mplay' in d) { const g = game(); if (g.plat === 'fav') window.hawkzy.games.launch(g.id); else window.hawkzy.games.platPlay(g.plat, g.id); return; }
    if ('mcurse' in d) { const g = game(); try { await api().fetch(g.plat, g.id, 'curse', g.src.curse, '', { name: '', q }); job = { step: 'wait' }; drawRight(); } catch (x) { fail(x); } return; }
    if ('mtake' in d) { job = { step: 'put' }; drawRight(); try { const r = await api().take(); job = { step: 'done', ...r }; } catch (x) { job = { step: 'error', text: msg(x) }; } drawRight(); return loadInst(); }
    if ('mstop' in d) { api().fetchStop(); job = null; return drawRight(); }
    if (d.mws) return api().open(d.mws, true).catch(fail);
    const g = view === 'inst' ? inst.find((x) => key(x) === ig) : game();
    if ('mfile' in d) { try { const r = await api().fromFile(g.plat, g.id); if (r) { job = { step: 'done', ...r }; loadInst(); } } catch (x) { fail(x); } return drawRight(); }
    if (d.mfold) { try { await api().folder(g.plat, g.id, d.mfold); if (d.mfold !== 'open') loadInst(); } catch (x) { fail(x); } return; }
    if (d.mdel) { if (!sure(b, 'Remove')) return; try { await api().remove(d.mdel); } catch (x) { fail(x); } return loadInst(); }
    if (d.mbin) { if (!sure(b, 'Remove')) return; try { await window.hawkzy.files.remove([d.mbin], false); } catch (x) { fail(x); } return loadInst(); }
  }
  function setGame(k) { gk = k; save('twb-md-game', k); sel = null; info = null; cat = ''; cats = []; q = ''; const i = L.querySelector('.md-q'); if (i) i.value = ''; const g = game(); if (g && !sources(g).includes(src)) src = sources(g)[0] || ''; loadCats(); browse(true); }
  function input(e) {
    const t = e.target, c = t.classList;
    if (c.contains('md-game') && e.type === 'change') return setGame(t.value);
    if (c.contains('md-sort') && e.type === 'change') { sort = t.value; save('twb-md-sort', sort); return browse(true); }
    if (c.contains('md-cat') && e.type === 'change') { cat = t.value; return browse(true); }
    if (c.contains('md-q') && e.type === 'input') { q = t.value.trim(); clearTimeout(timer); timer = setTimeout(() => browse(true), 450); return; }
    if (c.contains('md-ifind') && e.type === 'input') { iFind = t.value.trim(); drawInst(); return drawRight(); }
    if (c.contains('md-other') && e.type === 'input') { const k = t.value.trim(); clearTimeout(timer); if (k.length < 2) { found = null; return drawTop(); } timer = setTimeout(async () => { let r = []; try { r = await A().find(k); } catch {} if (t.value.trim() === k) { found = r.slice(0, 10); drawTop(); } }, 350); return; }
    if (t.dataset.mon && e.type === 'change') { const on = t.checked; t.disabled = true; (api() ? api().toggle(t.dataset.mon, on) : Promise.resolve()).catch(fail).then(loadInst); }
  }
  function mount(l, r) {
    L = l; R = r; started = false;
    [L.querySelector('.md-l'), R.querySelector('.md-r')].forEach((x) => { x.addEventListener('click', click); x.addEventListener('input', input); x.addEventListener('change', input); });
  }
  async function show() {
    if (started) return; started = true;
    if (!window.__twbMods) { window.__twbMods = true; A().onState((s) => { job = s; if (R && R.isConnected) drawRight(); if (s.step === 'done') loadInst(); }); }
    draw(); loadInst();
    if (!games) { try { games = await A().games(); } catch { games = []; } }
    if (!game()) gk = '';
    draw(); if (gk) { loadCats(); browse(true); }
  }
  window.GtMore = Object.assign(window.GtMore || {}, { mods: [() => '<div class="md-l md"></div>', () => '<div class="md-r md"></div>', mount, show] });
})();
