/* =========================================================
   Gaming Tools › Game repair (repair.rs does the work)
   Left:  the parts games need (DirectX, Visual C++, .NET, XNA), with
          Fix everything missing, and the caches to reset.
   Right: one game: check its files, its own installers, anti-cheat,
          cache, settings, admin / fullscreen / firewall, last crashes.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const api = () => window.hawkzy && window.hawkzy.repair;
  const size = (b) => (b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : Math.round(b / 1048576) + ' MB');
  const msg = (e) => String((e && e.message) || e);
  const PLAT = { steam: 'Steam', epic: 'Epic', bnet: 'Battle.net', gog: 'GOG', legacy: 'Legacy', xbox: 'Xbox', ubi: 'Ubisoft', ea: 'EA', rockstar: 'Rockstar', riot: 'Riot', amazon: 'Amazon', itch: 'itch.io', fav: 'Your own', other: 'Other' };
  // what the browser preview shows
  const DEMO_PARTS = { fw: '4.8.1', parts: [['dx', 'DirectX 9, 10 and 11 parts', 1], ['vc14', 'Visual C++ 2015 to now', 1], ['vc08', 'Visual C++ 2008', 0], ['net10', '.NET 10 Desktop', 0]].map(([id, name, ok]) => ({ id, name, why: 'older games', ok: !!ok })) };

  let L = null, R = null, parts = null, caches = null, games = null, game = null, crashes = null, sel = load('twb-rep-game', '');
  let busy = '', note = null, rNote = null, off = new Set(), started = false, find = '';
  const state = {};                                   // part id → text while it is being installed

  function drawLeft() {
    const el = L && L.querySelector('.rp-l'); if (!el) return;
    const keep = [...el.querySelectorAll('.pane-body')].map((x) => x.scrollTop);
    const miss = parts ? parts.parts.filter((p) => !p.ok) : [], total = caches ? caches.filter((c) => !off.has(c.id)).reduce((a, c) => a + c.size, 0) : 0;
    el.innerHTML = `<section class="pane grow rp-parts"><div class="pane-head"><h3>What games need</h3><button class="chip" data-rp="look" ${busy ? 'disabled' : ''}>⟳ Look again</button></div><div class="pane-body">
        ${!parts ? '<p class="muted-s">Looking at what is installed…</p>' : `<div class="rp-sum ${miss.length ? 'bad' : 'good'}"><b>${miss.length ? `${miss.length} missing` : 'Everything is there'}</b><button class="gold-btn sm" data-rp="fix" ${busy || !miss.length ? 'disabled' : ''}>Fix everything missing</button></div>
        <ul class="rp-list">${parts.parts.map((p) => `<li class="${p.ok ? 'ok' : 'no'}"><i>${p.ok ? '✓' : '✕'}</i><span><b>${esc(p.name)}</b><small>${esc(state[p.id] || p.why)}</small></span><button class="chip sm" data-part="${esc(p.id)}" data-again="${p.ok ? 1 : ''}" ${busy || (p.ok && p.id === 'net35') ? 'disabled' : ''} title="${p.ok ? 'Put it in again over the old one' : 'Get it from Microsoft and install it'}">${state[p.id] ? '…' : p.ok ? 'Reinstall' : 'Install'}</button></li>`).join('')}
          <li class="ok"><i>✓</i><span><b>.NET Framework ${esc(parts.fw || '4')} and DirectX 12</b><small>${esc(state.win || 'Part of Windows: the check repairs Windows’ own files (10 to 30 minutes)')}</small></span><button class="chip sm" data-rp="win" ${busy ? 'disabled' : ''}>${state.win ? '…' : 'Check and repair'}</button></li></ul>`}
        ${note ? `<p class="rp-note ${note[0]}">${esc(note[1])}</p>` : ''}</div></section>
      <section class="pane rp-caches"><div class="pane-head"><h3>Reset caches</h3><button class="gold-btn sm" data-rp="clear" ${busy || !total ? 'disabled' : ''}>Reset${total ? ' ' + size(total) : ''}</button></div><div class="pane-body">
        ${!caches ? '<p class="muted-s">Measuring…</p>' : caches.map((c) => `<label class="rp-cache ${c.open ? 'held' : ''}" title="${esc(c.why)}"><input type="checkbox" data-cache="${esc(c.id)}" ${off.has(c.id) || c.open ? '' : 'checked'} ${c.open ? 'disabled' : ''}><span><b>${esc(c.name)}</b><small>${c.open ? 'Close the launcher first (also next to the clock)' : esc(c.why)}</small></span><em>${size(c.size)}</em></label>`).join('')}
        <button class="chip" data-do="steamcache" title="For Steam downloads that stop or stay at 0">Clear Steam’s download cache…</button></div></section>`;
    el.querySelectorAll('.pane-body').forEach((x, i) => { x.scrollTop = keep[i] || 0; });
  }
  const sw = (k, t, why) => `<label class="rp-sw"><input type="checkbox" data-sw="${k}" ${game[k] ? 'checked' : ''} ${busy ? 'disabled' : ''}><span><b>${t}</b><small>${why}</small></span></label>`;
  const act = (k, ic, t, why, dis, gold) => `<button class="rp-act ${gold ? 'main' : ''}" data-do="${k}" ${dis || busy ? 'disabled' : ''}><i>${ic}</i><span><b>${t}</b><small>${why}</small></span></button>`;
  function drawRight() {
    const el = R && R.querySelector('.rp-r'); if (!el) return;
    if (!el.querySelector('.rp-find')) {
      el.innerHTML = `<section class="pane grow rp-game"><div class="pane-head"><h3>Repair a game</h3></div><div class="pane-body"><div class="rp-pick"><input class="rp-find" placeholder="Find a game…" aria-label="Find a game"><select class="rp-sel" aria-label="Game"></select></div><div class="rp-body"></div></div></section>
        <section class="pane rp-crash"><div class="pane-head"><h3>Last crashes</h3><span class="muted-s rp-cw"></span></div><div class="pane-body"></div></section>`;
    }
    const s = el.querySelector('.rp-sel'), l = (games || []).filter((g) => !find || g.name.toLowerCase().includes(find.toLowerCase()));
    s.innerHTML = `<option value="">${games ? (l.length ? `Choose a game (${l.length})` : 'No game with that name') : 'Looking for your games…'}</option>` + l.map((g) => `<option value="${esc(g.plat + ':' + g.id)}">${esc(g.name)} · ${esc(PLAT[g.plat] || g.plat)}</option>`).join('');
    s.value = sel;
    el.querySelector('.rp-body').innerHTML = !game ? `<p class="muted-s">${sel && games && !rNote ? 'Looking at the game…' : 'Choose a game above. Start with “Check its files”: that solves most problems.'}</p>${rNote ? `<p class="rp-note ${rNote[0]}">${esc(rNote[1])}</p>` : ''}` : `
      ${game.running.length ? `<div class="rp-sum bad"><b>${esc(game.name)} is running</b><button class="chip" data-do="stop" ${busy ? 'disabled' : ''}>Close it for good</button></div>` : ''}
      ${rNote ? `<p class="rp-note ${rNote[0]}">${esc(rNote[1])}</p>` : ''}
      <div class="rp-acts">
        ${act('verify', '✓', 'Check its files', esc(game.steps), !game.can, true)}
        ${act('redist', '⚙', 'Run its own installers', game.redist.length ? `${game.redist.length} came with it (DirectX, Visual C++ …)` : 'It brought none: use the list on the left', !game.redist.length)}
        ${act('cache', '⟲', 'Reset its cache', game.hasCache ? `${size(game.cache)}: shaders and web pages of this game` : 'It keeps no cache of its own', !game.hasCache)}
        ${act('cheat', '⛨', 'Repair anti-cheat', game.cheat ? esc(game.cheat) : 'None found in this game', !game.cheat)}
        ${act('conf', '↺', 'Standard settings', game.conf ? 'For a game that stops after a settings change; your old ones are kept' : 'This game keeps them somewhere the book doesn’t know', !game.conf)}
        ${act('firewall', '⇄', 'Let it through the firewall', 'For “can’t connect” and friends who can’t join', !game.exe)}
      </div>
      <div class="rp-sws">${sw('admin', 'Always run as administrator', 'Saves that fail, “access denied”')}${sw('nofs', 'No fullscreen optimisations', 'Stutter, black screen on Alt+Tab')}${sw('dpi', 'Own high-DPI scaling', 'A blurry or wrongly sized window')}</div>
      <p class="muted-s rp-dir">${esc(game.dir)}${game.free ? ` · ${size(game.free)} free${game.free < 5e9 ? ' (too little: games fail on a full drive)' : ''}` : ''} <button class="linkish" data-do="folder">Open folder</button></p>`;
    el.querySelector('.rp-cw').textContent = game ? game.name : 'of all your games · 90 days';
    el.querySelector('.rp-crash .pane-body').innerHTML = !crashes ? '<p class="muted-s">Reading Windows’ log…</p>' : crashes.err ? `<p class="muted-s">${esc(crashes.err)}</p>` : crashes.slice(0, 12).map((c) => `<div class="rp-c"><b>${esc(c.exe)}</b><em>${new Date(c.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</em><small>${esc(c.words)}</small><small class="muted-s">${esc([c.mod, c.code === 'hang' ? 'stopped answering' : c.code].filter(Boolean).join(' · '))}</small></div>`).join('') || '<p class="muted-s">No crashes in Windows’ log ✓</p>';
  }
  const draw = () => { drawLeft(); drawRight(); };

  async function look() { parts = null; drawLeft(); try { parts = api() ? await api().parts() : DEMO_PARTS; } catch (e) { note = ['bad', msg(e)]; } drawLeft(); }
  async function lookCaches() { try { caches = api() ? await api().caches() : [{ id: 'gpu', name: 'Graphics card (shaders)', why: 'Flicker and stutter', size: 2.1e9 }, { id: 'epic', name: 'Epic Games’ pages', why: '', size: 6e8, open: true }]; } catch { caches = []; } drawLeft(); }
  let turn = 0;
  async function openGame() {
    const n = ++turn, g = (games || []).find((x) => x.plat + ':' + x.id === sel);
    game = null; crashes = null; drawRight();
    if (!api()) { crashes = []; if (g) game = { ...g, running: [], redist: ['dxsetup.exe'], steps: 'Steam checks every file of the game and downloads what is wrong.', can: true, cache: 3e8, hasCache: true, cheat: 'Easy Anti-Cheat', conf: true, exe: 'game.exe', dir: 'D:\\Games\\' + g.name, free: 9e10 }; return drawRight(); }
    if (g) { try { const r = await api().game(g.plat, g.id); if (n === turn) game = r; } catch (e) { if (n === turn) rNote = ['bad', msg(e)]; } if (n !== turn) return; drawRight(); }
    let c; try { c = await api().crashes(g ? g.plat : '', g ? g.id : ''); } catch (e) { c = { err: msg(e) }; }
    if (n === turn) { crashes = c; drawRight(); }
  }
  async function part(id, again) {
    state[id] = 'Starting the installer… Windows may ask for permission'; drawLeft();
    try { return ['good', await api().part(id, again)]; } catch (e) { return ['bad', msg(e)]; } finally { delete state[id]; }
  }
  async function click(e) {
    const b = e.target.closest('button'); if (!b || b.disabled || busy) return;
    if (!api()) { note = ['bad', 'This works in the app']; return draw(); }
    const p = b.dataset.part, w = b.dataset.rp, d = b.dataset.do;
    if (p) { busy = p; note = null; note = await part(p, !!b.dataset.again); busy = ''; return look(); }
    if (w === 'look') { note = null; look(); return lookCaches(); }
    if (w === 'fix') {
      busy = 'fix'; note = null; const bad = [], miss = parts.parts.filter((x) => !x.ok);
      for (const x of miss) { const r = await part(x.id, false); if (r[0] === 'bad') bad.push(r[1]); }
      busy = ''; note = bad.length ? ['bad', bad.join('\n')] : ['good', `${miss.length} installed. Start the game again.`]; return look();
    }
    if (w === 'win') { busy = 'win'; note = null; state.win = 'Windows is checking its files. You can keep using the PC'; drawLeft(); try { note = ['good', await api().windows()]; } catch (x) { note = ['bad', msg(x)]; } delete state.win; busy = ''; return drawLeft(); }
    if (w === 'clear') {
      busy = 'clear'; note = null; b.textContent = 'Resetting…';
      try { const r = await api().cacheClear(caches.filter((c) => !off.has(c.id) && !c.open).map((c) => c.id)); note = ['good', `${size(r.gone)} cleared${r.left ? `, ${r.left} files are in use and stay` : ''}${r.held.length ? `. Still open: ${r.held.join(', ')}` : ''}`]; } catch (x) { note = ['bad', msg(x)]; }
      busy = ''; return lookCaches();
    }
    if (d) {
      if (d === 'conf' && !b.classList.contains('sure')) { b.classList.add('sure'); b.querySelector('b').textContent = 'Sure? Press again'; setTimeout(() => { if (b.isConnected && !busy) drawRight(); }, 3000); return; }
      const g = game || { plat: '', id: '' }; busy = d; if (d !== 'steamcache') { rNote = ['', 'Working on it…']; drawRight(); }
      let r; try { const t = await api().run(g.plat, g.id, d, true); r = t ? ['good', t] : null; } catch (x) { r = ['bad', msg(x)]; }
      busy = '';
      if (d === 'steamcache') { note = r; return drawLeft(); }
      rNote = r; if (['stop', 'cache', 'conf'].includes(d)) { const k = turn; try { const n = await api().game(g.plat, g.id); if (k === turn) game = n; } catch {} }
      drawRight();
    }
  }
  function mount(l, r) {
    L = l; R = r; started = false;
    L.querySelector('.rp-l').addEventListener('click', click);
    L.querySelector('.rp-l').addEventListener('change', (e) => { const c = e.target.dataset.cache; if (c) { if (e.target.checked) off.delete(c); else off.add(c); drawLeft(); } });
    const x = R.querySelector('.rp-r');
    x.addEventListener('click', click);
    x.addEventListener('input', (e) => { if (e.target.classList.contains('rp-find')) { find = e.target.value; drawRight(); } });
    x.addEventListener('change', async (e) => {
      if (e.target.classList.contains('rp-sel')) { sel = e.target.value; save('twb-rep-game', sel); rNote = null; return openGame(); }
      const k = e.target.dataset.sw; if (!k || !game || !api()) return;
      const on = e.target.checked, g = game;
      try { rNote = ['good', await api().run(g.plat, g.id, k, on)]; g[k] = on; } catch (err) { rNote = ['bad', msg(err)]; }
      drawRight();
    });
  }
  // only when the tab is looked at
  async function show() {
    if (started) return; started = true;
    if (!window.__twbRep && api()) { window.__twbRep = true; api().onStep((s) => { state[s.id] = s.text; drawLeft(); }); }
    draw(); look(); lookCaches();
    try { games = api() ? await api().games() : [{ plat: 'steam', id: '1', name: 'Hades II' }, { plat: 'epic', id: '2', name: 'Chivalry 2' }]; } catch { games = []; }
    openGame();
  }
  /** the Mods page can send a game here */
  window.GtMore = Object.assign(window.GtMore || {}, { repair: [() => '<div class="rp-l rp"></div>', () => '<div class="rp-r rp"></div>', mount, show] });
})();
