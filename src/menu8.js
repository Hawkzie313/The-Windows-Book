/* =========================================================
   MENU EIGHT — Advanced: debloat, optimise, clean
   Left page:  safety, categories, apply bar
   Right page: every tweak with a switch + explanation
   ========================================================= */
(function () {
  const { CATS, TWEAKS } = window.HawkzyTweaks;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const byId = Object.fromEntries(TWEAKS.map((t) => [t.id, t]));
  const RESTART = { explorer: 'Restart Explorer', signout: 'Sign out', reboot: 'Restart PC' };
  // own pages in the list: File + Registry cleaner (menu8-cleaner.js), Router & devices (menu8-router.js)
  const CL = window.HawkzyCleaner, RT = window.HawkzyRouter, SU = window.HawkzyStartup;
  const EXTRA = [CL, SU, RT].filter(Boolean);
  const ext = (k) => EXTRA.find((x) => x.SECTIONS.some((s) => s[0] === k));
  const isCl = (k) => !!ext(k);

  /* ---------- the sections: three framed parts with a picture each, like Settings ---------- */
  const GROUPS = [{ id: 'tune', title: 'Tune', icon: 'performance', items: ['performance', 'gpu', 'memory', 'interface'] }, { id: 'clean', title: 'Clean', icon: 'files', items: ['files', 'registry', 'debloat'] }, { id: 'care', title: 'Privacy and care', icon: 'privacy', items: ['privacy', 'startapps', 'router', 'maintenance'] }];
  const INFO = Object.fromEntries([...CATS, ...EXTRA.flatMap((x) => x.SECTIONS)].map(([k, n, d]) => [k, [n, d]]));
  GROUPS.forEach((g) => { g.items = g.items.filter((k) => INFO[k]); });
  const SHORT = { memory: 'Memory & Storage', debloat: 'Debloat apps' };
  const art = (k) => (window.TwbArt && window.TwbArt.use('a-' + k)) || '';
  // the top of the right page, the same for every section (the cleaner, Startup apps and the router use it too)
  window.HawkzyAdvancedHead = (k, more) => `<div class="set-head"><span class="set-ico big">${art(k)}</span><div><h2 class="cm-name">${esc(INFO[k][0])}</h2><div class="cm-meta">${esc(INFO[k][1])}</div>${more || ''}</div></div><svg class="page-div"><use href="#divider"/></svg>`;

  /* ---------- the app's engine, or a harmless preview ---------- */
  const preview = (() => {
    const st = {}; TWEAKS.forEach((t) => { if (t.kind !== 'action') st[t.id] = 'off'; });
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    return {
      preview: true,
      state: async () => ({ state: { ...st } }),
      apply: async (ch) => { await wait(400); Object.entries(ch).forEach(([id, on]) => { st[id] = on ? 'on' : 'off'; }); return { results: Object.keys(ch).map((id) => ({ id, ok: true })), state: { ...st } }; },
      run: async (id) => { await wait(500); return { ok: true, msg: 'Preview — nothing was changed' }; },
      restart: async () => { await wait(300); return { ok: true }; },
      store: async () => {}
    };
  })();
  const api = () => (window.hawkzy && window.hawkzy.tweaks) || preview;

  let state = {}, loaded = false, loadErr = '';
  let pending = {};                         // id -> true/false
  let results = {};                         // id -> { ok, msg, t }
  let cat = load('hawkzy-tw-cat', 'privacy');
  let open = {};                            // expanded rows
  let busy = '';                            // '', 'apply', or action id
  let lastApply = null;
  let L = null, R = null;

  window.addEventListener('twb-fresh', (e) => { if (e.detail.cmd === 'tw_state' && !busy && L && L.isConnected) loadState(); });
  const isOn = (id) => (id in pending ? pending[id] : state[id] === 'on');
  const nPending = () => Object.keys(pending).length;

  async function loadState() {
    loadErr = '';
    try {
      const r = await api().state();
      if (r.unsupported) loadErr = 'These tools only work on Windows.';
      else if (r.error) loadErr = r.error;
      else { state = r.state || {}; loaded = true; }
    } catch (e) { loadErr = String(e.message || e); }
    renderAll();
  }

  /* ---------- page HTML ---------- */
  function left() {
    return `
    <div class="planner adv">
      <div class="pl-head"><span class="chap-num">Chapter IX</span><h2 class="chap-title small">Advanced</h2></div>
      <div class="set-list adv-cats">${GROUPS.map((g) => `
        <section class="set-cat" data-cat="${g.id}" data-n="${g.items.length}"><h3 class="set-plate">${art(g.icon)}<span>${g.title}</span></h3><div class="set-grid" data-n="${g.items.length}">
          ${g.items.map((k) => `<button class="set-item set-tile adv-cat" data-c="${k}" title="${esc(INFO[k][1])}"><span class="set-ico">${art(k)}</span><span class="set-txt"><b>${esc(SHORT[k] || INFO[k][0])}</b><small>${esc(INFO[k][1])}</small></span><i class="ac-count"></i><i class="ac-pend" hidden></i></button>`).join('')}</div></section>`).join('')}
      </div>
      <div class="adv-warn">
        <span class="adv-shield">⛨︎</span>
        <div><b>These change real Windows settings.</b><small>Every switch can be turned back off. Removed apps come back from the Store.</small></div>
        <button class="gold-btn adv-rp" title="Windows’ own snapshot, to go back to if something goes wrong">Restore point</button>
      </div>
      <div class="adv-quick">
        <button class="chip adv-rec" title="Select all tweaks marked Recommended">★ Select recommended</button>
        <button class="chip adv-clear">Clear selection</button>
      </div>
      <div class="adv-apply">
        <div class="adv-pend"></div>
        <div class="adv-go-wrap"><button class="gold-btn adv-go">Apply</button></div>
      </div>
    </div>`;
  }
  function right() { return `<div class="planner adv"><div class="adv-right"></div></div>`; }

  /* ---------- rendering ---------- */
  function renderLeft() {
    if (!L || !L.querySelector('.adv-cats')) return;
    L.querySelectorAll('.adv-cat').forEach((b) => {
      const k = b.dataset.c, list = TWEAKS.filter((t) => t.cat === k), tg = list.filter((t) => t.kind !== 'action'), pend = list.filter((t) => t.id in pending).length;
      b.classList.toggle('on', k === cat);
      const n = b.querySelector('.ac-count'), p = b.querySelector('.ac-pend');
      n.textContent = tg.length && loaded && k !== 'debloat' ? `${tg.filter((t) => state[t.id] === 'on').length}/${tg.length}` : ''; n.title = 'Switched on';
      p.hidden = !pend; p.textContent = pend; p.title = 'Ready to apply';
    });
    if (isCl(cat)) {                                        // the cleaner draws its own buttons in the bar
      L.querySelector('.adv-apply').classList.add('cl-bar'); L.querySelector('.adv-quick').classList.add('cl-q');
      return ext(cat).renderBar(L.querySelector('.adv-pend'), L.querySelector('.adv-go-wrap'), L.querySelector('.adv-quick'), cat);
    }
    L.querySelector('.adv-apply').classList.remove('cl-bar'); L.querySelector('.adv-quick').classList.remove('cl-q');
    if (!L.querySelector('.adv-go')) {
      L.querySelector('.adv-go-wrap').innerHTML = '<button class="gold-btn adv-go">Apply</button>';
      L.querySelector('.adv-quick').innerHTML = '<button class="chip adv-rec" title="Select all tweaks marked Recommended">★ Select recommended</button><button class="chip adv-clear">Clear selection</button>';
    }
    const n = nPending();
    const ons = Object.values(pending).filter(Boolean).length;
    const restarts = [...new Set(Object.keys(pending).map((id) => byId[id].restart).filter((r) => RESTART[r]))];
    const admin = Object.keys(pending).some((id) => byId[id].admin);
    L.querySelector('.adv-pend').innerHTML = busy === 'apply' ? '<b>Applying…</b><small>Accept the Windows admin prompt if it appears</small>'
      : n ? `<b>${n} change${n > 1 ? 's' : ''} ready</b><small>${ons} on · ${n - ons} off${admin ? ' · needs admin' : ''}${restarts.length ? ' · then ' + restarts.map((r) => RESTART[r]).join(' / ') : ''}</small>`
        : lastApply ? `<b>${lastApply.ok} applied${lastApply.fail ? ` · <span class="neg">${lastApply.fail} failed</span>` : ''}</b><small>${lastApply.restart ? (/…$/.test(lastApply.restart) ? lastApply.restart : 'To finish: ' + lastApply.restart) : (lastApply.done || 'Done')}</small>`
          : `<b>No changes</b><small>Flip switches, then press Apply</small>`;
    const go = L.querySelector('.adv-go');
    go.disabled = !n || !!busy; go.classList.toggle('dim', go.disabled);
  }

  function badge(t) {
    const isApp = t.kind === 'appx' || t.oneway;
    const risk = (isApp ? { safe: '✓ Safe to remove', moderate: 'Safe, if you don’t use it', advanced: '! Better keep it' } : { safe: 'Safe', moderate: 'Moderate', advanced: 'Advanced' })[t.risk];
    return `<span class="tw-b risk-${t.risk}">${risk}</span>${t.rec ? '<span class="tw-b rec">★ Recommended</span>' : ''}${t.ed === 'pro' ? '<span class="tw-b ed pro" title="Needs Windows Pro, Enterprise or Education">Pro</span>' : ''}${t.admin ? '<span class="tw-b">Admin</span>' : ''}${RESTART[t.restart] ? `<span class="tw-b">${RESTART[t.restart]}</span>` : ''}`;
  }

  function row(t) {
    const res = results[t.id];
    const st = state[t.id];
    const isApp = t.kind === 'appx' || t.oneway;
    const action = t.kind === 'action';
    const on = isOn(t.id), pend = t.id in pending;
    const locked = !loaded || !!busy || st === 'na' || (isApp && st === 'on' && !pend);
    let control;
    if (action) control = `<button class="chip tw-run" ${busy || loadErr.includes('only work') ? 'disabled' : ''}>${busy === t.id ? '…' : esc(t.button || 'Run')}</button>`;
    else control = `<label class="sw ${on ? 'on' : ''} ${pend ? 'pend' : ''} ${locked ? 'lock' : ''}" title="${isApp ? 'Remove' : 'On / off'}"><input type="checkbox" ${on ? 'checked' : ''} ${locked ? 'disabled' : ''}><i></i></label>`;
    const status = action ? '' : st === 'na' ? '<span class="tw-st na">Not available</span>'
      : isApp ? (st === 'on' ? `<span class="tw-st">${pend ? 'Will be removed' : 'Not on this PC'}</span>` : `<span class="tw-st">${pend ? '<b>Will be removed</b>' : 'Installed'}</span>`)
        : pend ? `<span class="tw-st pend">Will turn ${on ? 'on' : 'off'}</span>` : '';
    return `
      <div class="tw-row ${open[t.id] ? 'open' : ''} ${pend ? 'pending' : ''}" data-id="${t.id}">
        <div class="tw-top">
          ${control}
          <div class="tw-title"><b>${esc(t.name)}</b><div class="tw-badges">${badge(t)}${status}</div></div>
          <button class="tw-more" title="Explain">${open[t.id] ? '−' : '?'}</button>
        </div>
        ${isApp ? `<p class="tw-what">${esc(t.desc)}${t.risk === 'advanced' ? ` <b>${esc(t.affects)}</b>` : ''}</p>` : ''}
        <div class="tw-info">
          <p><span>What it does</span>${esc(t.desc)}</p>
          <p><span>What it affects</span>${esc(t.affects)}</p>
          ${isApp && st === 'on' && !pend ? `<button class="chip tw-store">Get it back</button>` : ''}
        </div>
        ${res ? `<div class="tw-res ${res.ok ? 'ok' : 'bad'}">${res.ok ? '✓' : '✕'} ${esc(res.msg || (res.ok ? 'Done' : 'Failed'))}</div>` : ''}
      </div>`;
  }

  // Debloat: what is on this PC first (safe ones on top), the rest in a folded list
  let showGone = false;
  function rows(list) {
    if (cat !== 'debloat' || !loaded) return list.map(row).join('');
    const R = { safe: 0, moderate: 1, advanced: 2 }, gone = list.filter((t) => state[t.id] === 'on' && !(t.id in pending) && !results[t.id]), here = list.filter((t) => !gone.includes(t)).sort((a, b) => R[a.risk] - R[b.risk]);
    return `<div class="sub-h">On this PC · ${here.length}</div>${here.map(row).join('') || '<p class="muted-s">None of these apps are installed.</p>'}
      ${gone.length ? `<button class="chip tw-gone">${showGone ? '▾' : '▸'} Not on this PC · ${gone.length}</button>${showGone ? gone.map(row).join('') : ''}` : ''}`;
  }

  function renderRight() {
    if (!R || !R.querySelector('.adv-right')) return;
    const box = R.querySelector('.adv-right');
    if (isCl(cat)) return ext(cat).renderRight(box, cat);
    const c = CATS.find((x) => x[0] === cat) || CATS[0];
    const list = TWEAKS.filter((t) => t.cat === c[0]);
    const scroll = box.querySelector('.pane-body') ? box.querySelector('.pane-body').scrollTop : 0;
    box.innerHTML = `
      ${window.HawkzyAdvancedHead(c[0])}
      ${api().preview ? '<div class="adv-note">Preview — switches only change Windows inside the app.</div>' : ''}
      ${loadErr ? `<div class="adv-note bad">${esc(loadErr)} <button class="chip adv-reload">Try again</button></div>` : !loaded ? '<div class="adv-note">Reading your Windows settings…</div>' : ''}
      <section class="pane grow"><div class="pane-body">${rows(list)}</div></section>`;
    box.querySelector('.pane-body').scrollTop = scroll;
  }
  function renderAll() { renderLeft(); renderRight(); }
  // other pages can open a section (e.g. Startup apps → Speed up startup)
  window.HawkzyAdvancedGo = (k) => { cat = k; save('hawkzy-tw-cat', cat); if (L && L.isConnected) renderAll(); };

  /* ---------- "finish now or later?" (a book-styled question over the page) ---------- */
  function ask({ title, text, yes, no }) {
    return new Promise((done) => {
      const el = document.createElement('div');
      el.className = 'twb-ask';
      el.innerHTML = `<div class="twb-ask-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <h3>${esc(title)}</h3><p>${text}</p>
        <div class="twb-ask-btns"><button class="chip twb-ask-no">${esc(no)}</button><button class="gold-btn twb-ask-yes">${esc(yes)}</button></div></div>`;
      const close = (v) => { document.removeEventListener('keydown', key, true); el.remove(); done(v); };
      const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(false); } };
      el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.twb-ask-no')) close(false); else if (e.target.closest('.twb-ask-yes')) close(true); });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(el);
      el.querySelector('.twb-ask-yes').focus();
    });
  }
  const FINISH = {
    explorer: { title: 'Restart Explorer now?', yes: 'Restart Explorer now', later: 'restart Explorer (Task Manager → Windows Explorer → Restart), sign out, or restart the PC',
      text: (names) => `${names} take${names.includes(' and ') ? '' : 's'} effect once Explorer restarts. Your taskbar, Start menu and open folder windows close and come back in a few seconds — your programs keep running.` },
    signout: { title: 'Sign out now?', yes: 'Sign out now', later: 'sign out and back in, or restart the PC',
      text: (names) => `${names} take${names.includes(' and ') ? '' : 's'} effect after you sign out and back in. <b>Save your work first</b> — every program closes.` },
    reboot: { title: 'Restart the PC now?', yes: 'Restart in 10 seconds', later: 'restart the PC',
      text: (names) => `${names} take${names.includes(' and ') ? '' : 's'} effect after a restart. <b>Save your work first</b> — every program closes.` }
  };
  async function offerFinish(kind, ids) {
    const f = FINISH[kind]; if (!f) return;
    const list = ids.map((id) => '“' + esc(byId[id].name) + '”');
    const names = list.length > 2 ? list.slice(0, 2).join(', ') + ` and ${list.length - 2} more` : list.join(' and ');
    const yes = await ask({ title: f.title, text: f.text(names), yes: f.yes, no: 'Later' });
    if (!yes) { lastApply.restart = f.later.charAt(0).toUpperCase() + f.later.slice(1); return renderAll(); }
    lastApply.restart = kind === 'explorer' ? 'Restarting Explorer…' : kind === 'signout' ? 'Signing out…' : 'Restarting in 10 seconds…';
    renderAll();
    let r; try { r = await api().restart(kind); } catch (e) { r = { ok: false, msg: String(e.message || e) }; }
    lastApply.restart = r && r.ok ? (kind === 'explorer' ? '' : lastApply.restart) : `Couldn’t do it (${(r && r.msg) || 'error'}) — please ${f.later}`;
    if (r && r.ok && kind === 'explorer') lastApply.done = 'Explorer restarted — all done';
    renderAll();
  }

  /* ---------- doing things ---------- */
  async function applyNow() {
    if (!nPending() || busy) return;
    busy = 'apply'; renderAll();
    const changes = { ...pending };
    let r;
    try { r = await api().apply(changes); } catch (e) { r = { results: Object.keys(changes).map((id) => ({ id, ok: false, msg: String(e.message || e) })) }; }
    busy = '';
    if (r.unsupported) { loadErr = 'These tools only work on Windows.'; return renderAll(); }
    if (r.state) state = r.state;
    let ok = 0, fail = 0; const rs = new Set(), need = {};
    (r.results || []).forEach((x) => {
      const t = byId[x.id]; if (!t) return;
      // trust Windows: check that the setting really is what we asked for
      const want = changes[x.id] ? 'on' : 'off';
      const stuck = r.state && r.state[x.id] && r.state[x.id] !== 'na' && r.state[x.id] !== want;
      const good = x.ok && !stuck;
      results[x.id] = { ok: good, msg: !x.ok ? x.msg : stuck ? 'Windows did not keep this change' : (t.kind === 'appx' || t.oneway) ? 'Removed' : `Turned ${want}${RESTART[t.restart] ? ' — ' + RESTART[t.restart].toLowerCase() + ' to finish' : ''}` };
      if (good) { ok++; if (RESTART[t.restart]) { rs.add(t.restart); (need[t.restart] = need[t.restart] || []).push(x.id); } } else fail++;
    });
    // the biggest one covers the smaller ones (a restart also restarts Explorer)
    const kind = ['reboot', 'signout', 'explorer'].find((x) => rs.has(x));
    lastApply = { ok, fail, restart: kind ? RESTART[kind] : '' };
    pending = {};
    renderAll();
    if (kind) offerFinish(kind, Object.values(need).flat());
  }

  async function runJob(id) {
    if (busy) return;
    busy = id; renderAll();
    let r; try { r = await api().run(id); } catch (e) { r = { ok: false, msg: String(e.message || e) }; }
    busy = '';
    results[id] = r.unsupported ? { ok: false, msg: 'Only works on Windows' } : { ok: !!r.ok, msg: r.msg };
    renderAll();
  }

  /* ---------- mount ---------- */
  function mount(l, r) {
    L = l; R = r;
    L.querySelector('.adv-cats').addEventListener('click', (e) => {
      const b = e.target.closest('.adv-cat'); if (!b) return;
      cat = b.dataset.c; save('hawkzy-tw-cat', cat); renderAll();
    });
    L.querySelector('.adv-rp').onclick = () => { cat = 'maintenance'; renderAll(); runJob('restorepoint'); };
    EXTRA.forEach((x) => x.setRerender(() => renderAll()));
    L.querySelector('.planner').addEventListener('click', (e) => {
      if (isCl(cat) && e.target.closest('.adv-apply, .adv-quick')) return ext(cat).onClick(e, cat);
      if (e.target.closest('.adv-rec')) { TWEAKS.filter((t) => t.rec && t.kind !== 'action' && state[t.id] === 'off').forEach((t) => (pending[t.id] = true)); return renderAll(); }
      if (e.target.closest('.adv-clear')) { pending = {}; return renderAll(); }
      if (e.target.closest('.adv-go')) return applyNow();
    });
    R.querySelector('.adv-right').addEventListener('click', (e) => { if (isCl(cat)) return ext(cat).onClick(e, cat); });
    R.querySelector('.adv-right').addEventListener('change', (e) => { if (isCl(cat)) ext(cat).onChange(e, cat); });
    R.querySelector('.adv-right').addEventListener('click', (e) => {
      if (isCl(cat)) return;
      const rowEl = e.target.closest('.tw-row');
      if (e.target.closest('.adv-reload')) return loadState();
      if (!rowEl) return;
      const id = rowEl.dataset.id;
      if (e.target.closest('.tw-run')) return runJob(id);
      if (e.target.closest('.tw-store')) return api().store(id);
      if (e.target.closest('.tw-more') || e.target.closest('.tw-title')) { open[id] = !open[id]; return renderRight(); }
    });
    R.querySelector('.adv-right').addEventListener('change', (e) => {
      if (isCl(cat)) return;
      const inp = e.target.closest('.sw input'); if (!inp) return;
      const id = inp.closest('.tw-row').dataset.id;
      const want = inp.checked, now = state[id] === 'on';
      if (want === now) delete pending[id]; else pending[id] = want;
      delete results[id];
      renderAll();
    });
    renderAll();
    if (!loaded) loadState();
  }

  window.MenuEight = { left, right, mount };
})();
