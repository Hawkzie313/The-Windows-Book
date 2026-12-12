/* =========================================================
   CHAPTER VIII — Advanced: Startup apps
   The same switches as Task Manager → Startup apps: programs in
   the Run keys and Startup folders, and Store apps' startup tasks.
   (engine: the Settings engine, category "startup")
   ========================================================= */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SECTIONS = [['startapps', 'Startup apps', 'Choose which programs start with Windows — like Task Manager.']];

  /* ---------- the app's engine, or a harmless preview ---------- */
  const demo = (() => {
    const it = (id, title, pub, sub, value, extra = {}) => ({ id: 'startup:' + id, title, pub, sub, value, admin: false, tag: '', store: false, ...extra });
    const items = [it('a1', 'Discord', 'Discord Inc.', '"C:\\Users\\You\\AppData\\Local\\Discord\\Update.exe" --processStart Discord.exe', true),
      it('a2', 'Steam', 'Valve Corporation', '"C:\\Program Files (x86)\\Steam\\steam.exe" -silent', true),
      it('a3', 'Microsoft Teams', '', 'Store app · MSTeams_8wekyb3d8bbwe', true, { store: true }),
      it('a4', 'Spotify', 'Spotify Ltd', '"C:\\Users\\You\\AppData\\Roaming\\Spotify\\Spotify.exe" --autostart', false),
      it('a5', 'SecurityHealth', 'Microsoft Corporation', '%windir%\\system32\\SecurityHealthSystray.exe', true, { admin: true, tag: 'all users' }),
      it('a6', 'Windows Terminal', '', 'Store app · Microsoft.WindowsTerminal_8wekyb3d8bbwe', false, { store: true })];
    return {
      demo: true,
      read: async () => { await new Promise((r) => setTimeout(r, 400)); return { sections: [{ title: 'Startup apps', rows: [{ k: 'list', items: items.map((x) => ({ ...x })) }] }] }; },
      set: async (cat, id, v) => { const x = items.find((i) => i.id === id); if (x) x.value = v; return { ok: true, msg: v ? 'Starts with Windows' : 'Won’t start with Windows' }; },
      open: async () => {}
    };
  })();
  const api = () => (window.hawkzy && window.hawkzy.winset) || demo;

  const S = { items: null, err: '', loading: false, busy: '', msgs: {}, find: '', show: 'all' };
  let rerender = () => {};

  async function load(quiet) {
    if (S.loading) return;
    S.loading = true; if (!quiet) { S.err = ''; rerender(); }
    try {
      const r = await api().read('startup');
      const list = (r.sections || []).flatMap((s) => s.rows || []).find((x) => x.k === 'list');
      S.items = list ? list.items : [];
      S.err = '';
    } catch (e) { S.err = String(e.message || e); }
    S.loading = false; rerender();
  }
  async function toggle(id, on) {
    if (S.busy) return;
    S.busy = id; rerender();
    let r; try { r = await api().set('startup', id, on); } catch (e) { r = { ok: false, msg: String(e.message || e) }; }
    S.busy = '';
    if (!r.cancelled) S.msgs[id] = { ok: r.ok, msg: r.msg || (r.ok ? (on ? 'Starts with Windows' : 'Won’t start with Windows') : 'Failed') };
    if (r.ok) { const x = (S.items || []).find((i) => i.id === id); if (x) x.value = on; }
    rerender();
    load(true);                                     // read back what Windows now has
  }

  function rowHtml(x) {
    const m = S.msgs[x.id];
    const where = x.store ? 'Store app' : x.tag === 'all users' ? 'For all users' : 'Your account';
    return `<div class="sa-row ${x.value ? 'on' : ''}" data-id="${esc(x.id)}">
      ${window.HawkzyIcon ? window.HawkzyIcon(x.icon, x.title) : ''}<div class="rt-main"><b>${esc(x.title)}</b>${x.admin ? '<span class="tw-b">Admin</span>' : ''}${x.disabled ? '<span class="tw-b neg">Set by your organisation</span>' : ''}
        <small>${esc([x.pub || (x.store ? '' : 'Publisher unknown'), where].filter(Boolean).join(' · '))}</small>
        <small class="sa-cmd" title="${esc(x.sub)}">${esc(x.sub)}</small>
        ${m ? `<small class="sa-msg ${m.ok ? 'ok' : 'bad'}">${m.ok ? '✓' : '✕'} ${esc(m.msg)}</small>` : ''}</div>
      <span class="sa-state">${S.busy === x.id ? 'Working…' : x.value ? 'On' : 'Off'}</span>
      <label class="sw ${x.value ? 'on' : ''}"><input type="checkbox" class="sa-tg" ${x.value ? 'checked' : ''} ${S.busy || x.disabled ? 'disabled' : ''}><i></i></label>
    </div>`;
  }

  function renderRight(box) {
    if (!S.items && !S.loading && !S.err) load();
    const scroll = box.querySelector('.sa-body') ? box.querySelector('.sa-body').scrollTop : 0;
    const all = S.items || [];
    const q = S.find.trim().toLowerCase();
    const shown = all.filter((x) => (S.show === 'all' || (S.show === 'on') === !!x.value) && (!q || `${x.title} ${x.pub || ''} ${x.sub || ''}`.toLowerCase().includes(q)));
    const on = all.filter((x) => x.value).length;
    box.innerHTML = `<div class="lib-head"><span class="chap-num">Startup</span><h2 class="chap-title small">Startup apps</h2><div class="adv-sub">${esc(SECTIONS[0][2])}</div>
        <div class="adv-ed"><span class="tw-b ed">Home + Pro</span> Works on Windows Home and Pro · admin only for apps set up for all users</div></div>
      ${api().demo ? '<div class="adv-note">Preview — made-up apps.</div>' : ''}
      ${S.err ? `<div class="adv-note bad">${esc(S.err)}</div>` : ''}
      <div class="sa-tools">
        <input class="sa-find" type="search" placeholder="Find an app" value="${esc(S.find)}" spellcheck="false">
        ${[['all', `All (${all.length})`], ['on', `On (${on})`], ['off', `Off (${all.length - on})`]].map(([k, n]) => `<button class="rt-tab sa-show ${S.show === k ? 'on' : ''}" data-s="${k}">${n}</button>`).join('')}
      </div>
      <section class="pane grow"><div class="pane-body sa-body">
        ${!S.items ? '<div class="adv-note">Reading startup apps…</div>' : !shown.length ? `<div class="adv-note">${all.length ? 'Nothing matches.' : 'No startup apps found.'}</div>` : `<div class="rt-list">${shown.map(rowHtml).join('')}</div>`}
        <p class="ws-note">Turning one off doesn’t uninstall it — the app just won’t start by itself when you sign in. You can still open it yourself, and turn it back on here or in Task Manager. The Windows Book’s own “Start with Windows” is in ⚙ → Background &amp; startup.</p>
      </div></section>`;
    const b = box.querySelector('.sa-body'); if (b) b.scrollTop = scroll;
  }
  function renderBar(pend, go, quick) {
    const all = S.items || [];
    const on = all.filter((x) => x.value).length;
    pend.innerHTML = S.items ? `<b>${on} of ${all.length} start with Windows</b><small>Fewer means a faster start after sign-in</small>` : '<b>Reading startup apps…</b><small>A moment</small>';
    go.innerHTML = `<button class="gold-btn sa-reload" ${S.loading ? 'disabled' : ''}>${S.loading ? 'Reading…' : 'Refresh'}</button>`;
    quick.innerHTML = '<button class="chip sa-open">Startup apps in Windows Settings</button><button class="chip sa-delay">Speed up startup</button>';
  }

  function onClick(e) {
    const t = e.target;
    if (t.closest('.sa-reload')) { S.msgs = {}; return load(); }
    if (t.closest('.sa-open')) { api().open('startup').catch(() => {}); return; }
    if (t.closest('.sa-delay')) { try { localStorage.setItem('hawkzy-tw-cat', '"performance"'); } catch {} window.HawkzyAdvancedGo && window.HawkzyAdvancedGo('performance'); return; }
    const sh = t.closest('.sa-show'); if (sh) { S.show = sh.dataset.s; return rerender(); }
  }
  function onChange(e) {
    const tg = e.target.closest('.sa-tg');
    if (tg) toggle(tg.closest('.sa-row').dataset.id, tg.checked);
  }
  document.addEventListener('input', (e) => {
    if (!e.target.classList || !e.target.classList.contains('sa-find')) return;
    S.find = e.target.value;
    const pos = e.target.selectionStart;
    rerender();
    const f = document.querySelector('.sa-find'); if (f) { f.focus(); try { f.setSelectionRange(pos, pos); } catch {} }
  });

  window.HawkzyStartup = { SECTIONS, renderRight, renderBar, onClick, onChange, setRerender: (fn) => { rerender = fn; } };
})();
