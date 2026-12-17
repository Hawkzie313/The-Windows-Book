/* =========================================================
   CHAPTER VI — Gaming › Updates and Patch notes
   Updates:      every game installed with a launcher — which need an update, an Update
                 button on each and Update all. Steam updates are started by Steam itself
                 (it checks the game and downloads what is new); GOG GALAXY and Battle.net
                 open on the game; Epic keeps its games up to date by itself.
   Patch notes:  the newest patch notes of every installed game (Steam news, GOG changelogs).
   menu6 calls left(L) / right(box) for its panels 'gupd' and 'gnotes'.
   ========================================================= */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const api = () => (window.hawkzy && window.hawkzy.games && window.hawkzy.games.updates ? window.hawkzy.games : DEMO);
  const PLAT = { steam: 'Steam', epic: 'Epic', bnet: 'Battle.net', gog: 'GOG', legacy: 'Legacy', local: 'Game', xbox: 'Xbox', ubi: 'Ubisoft', ea: 'EA', rockstar: 'Rockstar', riot: 'Riot', amazon: 'Amazon', itch: 'itch.io', other: 'Other', pirated: 'Pirated' };
  const ago = (t) => {
    if (!t) return '';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 60) return m < 1 ? 'now' : m + ' min ago'; if (m < 1440) return Math.round(m / 60) + ' h ago';
    if (m < 43200) return Math.round(m / 1440) + ' d ago';
    return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  const gb = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : b ? Math.round(b / 1e3) + ' KB' : '');
  const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };

  /* ---------- preview data (outside the app) ---------- */
  const now = Date.now(), H = 36e5;
  const DEMO = {
    demo: true,
    updates: async () => { await new Promise((r) => setTimeout(r, 400)); return { at: Date.now(), games: [
      { plat: 'steam', id: '1245620', name: 'Elden Ring', status: 'update', ver: 'Build 18734921', size: 52e9, left: 1.4e9, updated: now - 30 * 24 * H },
      { plat: 'steam', id: '1091500', name: 'Cyberpunk 2077', status: 'ok', ver: 'Build 17611207', size: 71e9, updated: now - 5 * 24 * H },
      { plat: 'steam', id: '413150', name: 'Stardew Valley', status: 'update', ver: 'Build 16880102', size: 0.6e9, left: 0.05e9, updated: now - 60 * 24 * H },
      { plat: 'gog', id: '1207664663', name: 'The Witcher 3', status: 'update', ver: '4.04', latest: '4.05' },
      { plat: 'epic', id: 'Fortnite', name: 'Fortnite', status: 'launcher', ver: '++Fortnite+Release-33.10' },
      { plat: 'bnet', id: 'wow', name: 'World of Warcraft', status: 'launcher' }] }; },
    update: async (plat) => { await new Promise((r) => setTimeout(r, 300)); return { how: plat === 'steam' ? 'Steam is checking the game and downloading its update' : 'Opened in the launcher' }; },
    notesList: async () => { await new Promise((r) => setTimeout(r, 400)); return { games: [
      { plat: 'steam', id: '1245620', name: 'Elden Ring', title: 'Patch Notes Version 1.17', date: now - 3 * 24 * H },
      { plat: 'steam', id: '1091500', name: 'Cyberpunk 2077', title: 'Hotfix 2.31', date: now - 9 * 24 * H },
      { plat: 'steam', id: '413150', name: 'Stardew Valley', title: '1.6.15 Patch Notes', date: now - 40 * 24 * H },
      { plat: 'bnet', id: 'wow', name: 'World of Warcraft', link: 'https://worldofwarcraft.blizzard.com/en-us/news' },
      { plat: 'epic', id: 'Fortnite', name: 'Fortnite' }] }; },
    notes: async (plat, id) => ({ notes: id === '1245620' ? [
      { title: 'Patch Notes Version 1.17', date: now - 3 * 24 * H, url: 'https://store.steampowered.com/news/app/1245620', text: '# Main update additions\n- Support for the Tarnished Pack DLC\n- New sorcery: Night Comet Shard\n\n# Balance\n- Greatswords: stamina use down 5%\n- Colossal weapons: recovery after a charged attack is faster\n\n# Fixes\n- A crash when summoning in some areas\n- Rare save corruption after a disconnect' },
      { title: 'Patch Notes Version 1.16.1', date: now - 50 * 24 * H, url: 'https://store.steampowered.com/news/app/1245620', text: '- Fixed a bug where some enemies stopped moving\n- Online stability' }]
      : plat === 'bnet' ? [] : [{ title: 'Patch notes', date: now - 9 * 24 * H, text: '- Performance fixes\n- Better controller support' }], link: plat === 'bnet' ? 'https://worldofwarcraft.blizzard.com/en-us/news' : undefined })
  };

  /* ---------- state ---------- */
  let upd = null, updBusy = false, updErr = '', updSel = load('twb-gu-sel', ''), updShow = load('twb-gu-show', 'need'), updMsg = {};
  let nl = null, nlBusy = false, nlSel = load('twb-gn-sel', ''), nlQ = '', notes = {}, open = {};
  let rerender = () => {}, poll = 0;

  const needs = (g) => g.status === 'update' || g.status === 'paused';
  async function loadUpd(force) {
    if (updBusy || (!force && upd && Date.now() - upd.at < 120000)) return;
    updBusy = true; updErr = ''; rerender();
    try { upd = await api().updates(); } catch (e) { updErr = String((e && e.message) || e); }
    updBusy = false; rerender();
    // while Steam is updating something, look again every 20 s
    clearTimeout(poll);
    if (upd && upd.games.some((g) => g.status === 'updating' || updMsg[g.plat + ':' + g.id])) poll = setTimeout(() => { if (rerender.alive()) loadUpd(true); }, 20000);
  }
  async function loadNotesList(force) {
    if (nlBusy || (!force && nl)) return;
    nlBusy = true; rerender();
    try {
      nl = await api().notesList();
      // a game with a newer patch than the one that is kept here: its notes are read again
      nl.games.forEach((g) => { const k = g.plat + ':' + g.id, old = notes[k]; if (g.title && old && !old.loading && !(old.notes || []).some((n) => n.title === g.title)) delete notes[k]; });
      nl.at = Date.now();
    } catch { nl = nl || { games: [] }; }
    nlBusy = false; rerender();
  }
  function loadNotes(g) {
    const k = g.plat + ':' + g.id;
    if (notes[k]) return notes[k];
    notes[k] = { loading: true };
    api().notes(g.plat, g.id).then((r) => { notes[k] = r || { notes: [] }; }).catch((e) => { notes[k] = { notes: [], error: String((e && e.message) || e) }; }).finally(rerender);
    return notes[k];
  }
  function notesHtml(t) {
    const link = (x) => esc(x).replace(/https:\/\/[^\s<>"')\]]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u.length > 60 ? u.slice(0, 57) + '…' : u}</a>`);
    return String(t || '').split('\n').map((l) => {
      const x = l.trim();
      if (!x) return '<div class="pn-gap"></div>';
      if (/^#\s/.test(x)) return `<h4>${link(x.slice(2))}</h4>`;
      if (/^[-*•]\s+/.test(x)) return `<li>${link(x.replace(/^[-*•]\s+/, ''))}</li>`;
      return `<p>${link(x)}</p>`;
    }).join('');
  }

  /* ---------- Updates ---------- */
  function updList() {
    const l = upd ? upd.games : [];
    const order = { update: 0, paused: 1, updating: 2, ok: 3, launcher: 4, none: 5 };
    return l.filter((g) => updShow === 'all' || needs(g) || g.status === 'updating' || updMsg[g.plat + ':' + g.id])
      .sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || a.name.localeCompare(b.name));
  }
  const bar = (g) => g.status === 'updating' && g.todo ? `<i class="gu-bar"><i style="width:${Math.min(100, Math.round((g.done || 0) / g.todo * 100))}%"></i></i>` : '';
  const STATUS = { update: ['need', 'Update ready'], paused: ['need', 'Update paused'], updating: ['busy', 'Updating…'], ok: ['ok', 'Up to date'], launcher: ['soft', 'Kept up to date by its launcher'], none: ['soft', 'No updates'] };
  function updBtn(g) {
    if (!['steam', 'gog', 'bnet', 'epic'].includes(g.plat)) return '';
    const k = g.plat + ':' + g.id;
    if (needs(g)) return `<button class="gold-btn sm gu-go" data-gu="${esc(k)}">Update</button>`;
    if (g.status === 'launcher') return `<button class="chip gu-go" data-gu="${esc(k)}" title="${esc(PLAT[g.plat])} updates its games by itself while it runs. This starts it in the background.">Update in the background</button>`;
    return '';
  }
  function leftUpd(L, morph) {
    const all = upd ? upd.games : [], need = all.filter(needs);
    morph(L.querySelector('.gm-sum'), `
      <div class="stat"><label>Need an update</label><b class="${need.length ? 'gold' : ''}">${upd ? need.length : '…'}</b></div>
      <div class="stat"><label>Up to date</label><b>${upd ? all.filter((g) => g.status === 'ok').length : '…'}</b></div>
      <div class="stat"><label>Launcher updates</label><b>${upd ? all.filter((g) => g.status === 'launcher').length : '…'}</b></div>`);
    L.querySelector('.gm-note').innerHTML = `<span class="seg gm-fgseg"><button class="chip ${updShow === 'need' ? 'on' : ''}" data-gushow="need">Need an update</button><button class="chip ${updShow === 'all' ? 'on' : ''}" data-gushow="all">All games</button></span>
      <button class="chip gu-check" title="Look again">${updBusy ? 'Checking…' : '⟳ Check'}</button>`;
    const grid = L.querySelector('.gm-grid'), l = updList();
    if (!upd) { grid.innerHTML = `<p class="muted-s gm-fgempty">${updErr ? esc(updErr) : 'Looking at your games…'}</p>`; return; }
    if (!updSel || !all.some((g) => g.plat + ':' + g.id === updSel)) updSel = l[0] ? l[0].plat + ':' + l[0].id : '';
    const n = need.length;
    morph(grid, `<div class="gm-sl gu-list">${l.map((g) => {
      const k = g.plat + ':' + g.id, s = STATUS[g.status] || STATUS.none;
      return `<div class="gm-slrow gu-row ${k === updSel ? 'on' : ''}" data-gusel="${esc(k)}">
        <span class="gu-plat p-${esc(g.plat)}">${esc(PLAT[g.plat] || g.plat)}</span>
        <span class="gu-main"><b>${esc(g.name)}</b><small>${updMsg[k] ? esc(updMsg[k]) : esc([g.ver, g.latest ? '→ ' + g.latest : '', g.status === 'updating' && g.todo ? `${gb(g.done || 0)} of ${gb(g.todo)}` : g.left ? gb(g.left) + ' to download' : ''].filter(Boolean).join(' · '))}</small>${bar(g)}</span>
        <span class="gu-st ${s[0]}">${s[1]}</span>${updBtn(g)}</div>`;
    }).join('') || `<p class="muted-s gm-fgempty">${updShow === 'need' ? 'Every game is up to date ✓' : 'No games found.'}</p>`}</div>
    <div class="gu-foot"><span class="muted-s">${upd.at ? 'Checked ' + ago(upd.at) : ''}</span><button class="gold-btn gu-all" ${n ? '' : 'disabled'}>Update all${n ? ` (${n})` : ''}</button></div>`);
  }
  function rightUpd(box) {
    const g = upd && upd.games.find((x) => x.plat + ':' + x.id === updSel);
    const foot = '<div class="ar-foot"><span class="muted-s">Steam, Epic and Battle.net do the work in the background · GOG GALAXY opens on the game, its Update button is there</span></div>';
    if (!g) {
      box.innerHTML = `<div class="lib-head"><span class="chap-num">Gaming</span><h2 class="chap-title small">Updates</h2></div>
        <section class="pane grow"><div class="pane-body"><div class="note">${upd ? 'Pick a game on the left.' : 'Looking at your games…'} Every game installed with Steam, Epic, GOG GALAXY, Battle.net or Legacy Games is here; Update all updates every game that needs it.</div></div>${foot}</section>`;
      return;
    }
    const k = g.plat + ':' + g.id, s = STATUS[g.status] || STATUS.none;
    box.innerHTML = `<div class="lib-head"><span class="chap-num">${esc(PLAT[g.plat] || g.plat)}</span><h2 class="chap-title small">${esc(g.name)}</h2></div>
      <section class="pane grow"><div class="pane-body">
        <dl class="gm-fgdl gu-dl"><dt>Status</dt><dd><span class="gu-st ${s[0]}">${s[1]}</span></dd>
          ${g.ver ? `<dt>Installed</dt><dd>${esc(g.ver)}</dd>` : ''}${g.latest ? `<dt>Newest</dt><dd>${esc(g.latest)}</dd>` : ''}
          ${g.left ? `<dt>To download</dt><dd>${gb(g.left)}</dd>` : ''}${g.size ? `<dt>Size</dt><dd>${gb(g.size)}</dd>` : ''}
          ${g.updated ? `<dt>Last updated</dt><dd>${ago(g.updated)}</dd>` : ''}</dl>
        ${bar(g)}${updMsg[k] ? `<p class="muted-s">${esc(updMsg[k])}</p>` : ''}
        <p class="muted-s">${g.plat === 'steam' ? 'Update asks Steam to check the game’s files and download what is new. Steam stays in the background and the progress shows here.' : g.plat === 'gog' ? 'Update opens GOG GALAXY on the game; it installs the newest version there.' : g.plat === 'bnet' ? 'Battle.net updates its games by itself while it runs. The button starts it in the background; its window stays on the taskbar.' : g.plat === 'epic' ? 'Epic updates its games by itself while it runs. The button starts it in the background.' : 'This launcher has no updates the book can start.'}</p>
        <div class="gm-fgbtns">${updBtn(g)}<button class="chip gu-play" data-guplay="${esc(k)}">▶ Play</button><button class="chip gu-notes" data-gunotes="${esc(k)}">Patch notes →</button></div>
      </div>${foot}</section>`;
  }
  async function doUpdate(k) {
    const g = upd && upd.games.find((x) => x.plat + ':' + x.id === k); if (!g) return;
    updMsg[k] = 'Starting…'; rerender();
    try { const r = await api().update(g.plat, g.id); updMsg[k] = r.how || 'Started'; if (g.plat === 'steam') g.status = 'updating'; }
    catch (e) { updMsg[k] = String((e && e.message) || e); }
    rerender();
    setTimeout(() => { delete updMsg[k]; }, 120000);
    if (g.plat === 'steam') watch(4000);
  }
  // while Steam downloads: how far it is, read from Steam's own files every few seconds (only while this page is open)
  let quiet = 0;
  function watch(ms) {
    clearTimeout(poll); poll = setTimeout(async () => {
      if (!rerender.alive() || !upd) return;
      let l = null; try { l = api().progress ? await api().progress() : null; } catch {}
      if (!l) return loadUpd(true);
      const now = upd.games.filter((g) => g.plat === 'steam' && g.status === 'updating');
      for (const g of now) { const p = l.find((x) => x.id === g.id); if (p) Object.assign(g, { done: p.done, todo: p.todo, left: p.left }); }
      quiet = now.some((g) => { const p = l.find((x) => x.id === g.id); return p && (p.status === 'updating' || p.done < p.todo); }) ? 0 : quiet + 1;
      rerender();
      if (quiet > 4) { quiet = 0; loadUpd(true); } else watch(4000);
    }, ms);
  }
  async function updateAll() {
    const l = (upd ? upd.games : []).filter(needs);
    for (const g of l) { await doUpdate(g.plat + ':' + g.id); await new Promise((r) => setTimeout(r, 1200)); }
  }

  /* ---------- Patch notes ---------- */
  function nlList() {
    const q = nlQ.toLowerCase();
    return (nl ? nl.games : []).filter((g) => !q || (g.name + ' ' + (g.title || '')).toLowerCase().includes(q))
      .sort((a, b) => (b.date || 0) - (a.date || 0) || a.name.localeCompare(b.name));
  }
  function leftNotes(L, morph) {
    const all = nl ? nl.games : [], withN = all.filter((g) => g.title), newest = [...withN].sort((a, b) => (b.date || 0) - (a.date || 0))[0];
    morph(L.querySelector('.gm-sum'), `
      <div class="stat"><label>Games</label><b>${nl ? all.length : '…'}</b></div>
      <div class="stat"><label>With patch notes</label><b>${nl ? withN.length : '…'}</b></div>
      <div class="stat"><label>Newest</label><b class="gold">${newest ? esc(newest.name) : '—'}</b></div>`);
    const note = L.querySelector('.gm-note');
    if (!note.querySelector('.gn-q')) note.innerHTML = '<input class="lib-search gn-q" placeholder="Search games or patches…"><button class="chip gn-check" title="Look again">⟳</button>';
    note.querySelector('.gn-check').textContent = nlBusy ? 'Checking…' : '⟳';
    note.querySelector('.gn-q').value = nlQ;
    const grid = L.querySelector('.gm-grid'), l = nlList();
    if (!nl) { grid.innerHTML = '<p class="muted-s gm-fgempty">Reading the newest patch notes of your games…</p>'; return; }
    if (!nlSel || !all.some((g) => g.plat + ':' + g.id === nlSel)) nlSel = l[0] ? l[0].plat + ':' + l[0].id : '';
    morph(grid, `<div class="gm-sl gu-list">${l.map((g) => {
      const k = g.plat + ':' + g.id;
      return `<div class="gm-slrow gu-row ${k === nlSel ? 'on' : ''}" data-gnsel="${esc(k)}">
        <span class="gu-plat p-${esc(g.plat)}">${esc(PLAT[g.plat] || g.plat)}</span>
        <span class="gu-main"><b>${esc(g.name)}</b><small>${g.title ? esc(g.title) : g.link ? 'Patch notes on the maker’s website' : 'No patch notes from this launcher'}</small></span>
        <span class="gu-when">${g.date ? ago(g.date) : ''}</span></div>`;
    }).join('') || '<p class="muted-s gm-fgempty">Nothing found.</p>'}</div>`);
  }
  function rightNotes(box) {
    const g = nl && nl.games.find((x) => x.plat + ':' + x.id === nlSel);
    if (!g) {
      box.innerHTML = `<div class="lib-head"><span class="chap-num">Gaming</span><h2 class="chap-title small">Patch notes</h2></div>
        <section class="pane grow"><div class="pane-body"><div class="note">${nl ? 'Pick a game on the left.' : 'Reading the newest patch notes of your games…'} Steam games: the developers’ patch notes on Steam. GOG: the game’s changelog. Battle.net: Blizzard’s news page.</div></div></section>`;
      return;
    }
    const k = g.plat + ':' + g.id, r = loadNotes(g), list = r.notes || [];
    const link = safeUrl(r.link || g.link || '');
    box.innerHTML = `<div class="lib-head"><span class="chap-num">${esc(PLAT[g.plat] || g.plat)} · patch notes</span><h2 class="chap-title small">${esc(g.name)}</h2></div>
      <section class="pane grow"><div class="pane-body gn-body">
        ${r.loading ? '<p class="muted-s">Getting the patch notes…</p>' : ''}
        ${list.map((n, i) => {
          const on = open[k + i] ?? i === 0;
          return `<div class="gn-patch ${on ? 'open' : ''}"><button class="gn-head" data-gnopen="${esc(k + i)}" data-gni="${i}"><b>${esc(n.title)}</b><span>${n.date ? ago(n.date) : ''}</span><i>${on ? '▾' : '▸'}</i></button>
            ${on ? `<div class="pn-text">${notesHtml(n.text)}</div>${safeUrl(n.url) ? `<a class="chip gn-web" href="${esc(safeUrl(n.url))}" target="_blank" rel="noopener noreferrer">Read it on ${g.plat === 'gog' ? 'GOG' : 'Steam'} ↗</a>` : ''}` : ''}</div>`;
        }).join('')}
        ${!r.loading && !list.length ? `<div class="note">${r.error ? esc(r.error) + ' — ' : ''}${link ? 'The patch notes for this game are on the maker’s website.' : g.plat === 'epic' ? 'Epic doesn’t share patch notes with other apps — open the game’s page in Epic.' : 'No patch notes found for this game.'}</div>` : ''}
        ${link ? `<div class="gm-fgbtns"><a class="gold-btn" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Patch notes on the web ↗</a></div>` : ''}
      </div></section>`;
  }

  /* ---------- clicks (menu6 passes them on while a panel is shown) ---------- */
  function click(e, which, play) {
    const t = e.target;
    if (which === 'gupd') {
      const sh = t.closest('[data-gushow]'); if (sh) { updShow = sh.dataset.gushow; save('twb-gu-show', updShow); return rerender(); }
      if (t.closest('.gu-check')) return loadUpd(true);
      const go = t.closest('[data-gu]'); if (go) { e.stopPropagation(); return doUpdate(go.dataset.gu); }
      if (t.closest('.gu-all')) return updateAll();
      const pl = t.closest('[data-guplay]'); if (pl) { const [p, ...id] = pl.dataset.guplay.split(':'); return play(p, id.join(':')); }
      const nt = t.closest('[data-gunotes]'); if (nt) { nlSel = nt.dataset.gunotes; save('twb-gn-sel', nlSel); return 'gnotes'; }
      const row = t.closest('[data-gusel]'); if (row) { updSel = row.dataset.gusel; save('twb-gu-sel', updSel); return rerender(); }
    } else {
      if (t.closest('.gn-check')) { notes = {}; return loadNotesList(true); }
      const op = t.closest('[data-gnopen]'); if (op) { const k = op.dataset.gnopen; open[k] = !(open[k] ?? op.dataset.gni === '0'); return rerender(); }
      const row = t.closest('[data-gnsel]'); if (row) { nlSel = row.dataset.gnsel; save('twb-gn-sel', nlSel); return rerender(); }
    }
  }
  function input(e) { if (e.target.classList.contains('gn-q')) { nlQ = e.target.value; rerender(true); } }

  window.TwbGameTabs = {
    // menu6 hands over how to redraw, and whether its page is still open
    bind: (fn, alive) => { rerender = (leftOnly) => fn(leftOnly); rerender.alive = alive; },
    // opening the page looks again every time (what was found last stays on the page meanwhile)
    open: (which) => { const last = which === 'gupd' ? upd : nl, fresh = last && Date.now() - last.at < 15000; return which === 'gupd' ? loadUpd(!fresh) : loadNotesList(!fresh); },
    peek: () => loadUpd(false),
    left: (which, L, morph) => (which === 'gupd' ? leftUpd(L, morph) : leftNotes(L, morph)),
    right: (which, box) => (which === 'gupd' ? rightUpd(box) : rightNotes(box)),
    click, input,
    needCount: () => (upd ? upd.games.filter(needs).length : 0)
  };
})();
