/* =========================================================
   SETTINGS (chapter II) — the PC's own Windows settings.
   The book's own settings open with ⚙ (appsettings.js).
   Every switch here changes the real Windows setting
   (engine: winsettings.js in the app core).
   ========================================================= */
(function () {
  const GROUPS = [
    { title: 'PC', items: [
      { id: 'system',  icon: '◈', name: 'System',  desc: 'Every part of your PC, with live readings' },
      { id: 'boot',    icon: '⏻', name: 'Advanced startup', desc: 'F8 menu, recovery and BIOS' },
      { id: 'display', icon: '◐', name: 'Display', desc: 'Resolution, scale, HDR and night light' },
      { id: 'sound',   icon: '♫', name: 'Sound',   desc: 'Speakers, microphone and volume mixer' },
      { id: 'power',   icon: '⚡', name: 'Power',   desc: 'Power plan, sleep and battery' },
      { id: 'network', icon: '⌁', name: 'Network', desc: 'Wi-Fi, ethernet and internet' },
      { id: 'devices', icon: '⌨', name: 'Devices', desc: 'Bluetooth and everything plugged in' },
      { id: 'pagefile', icon: '▤', name: 'Virtual memory', desc: 'Page file size and drive' }
    ]},
    { title: 'Security', items: [
      { id: 'security',  icon: '⛨︎', name: 'Windows Security', desc: 'Threats found, SmartScreen and core isolation' },
      { id: 'firewall',  icon: '▦', name: 'Firewall', desc: 'On or off, allow programs and open ports' },
      { id: 'bitlocker', icon: '⚿', name: 'BitLocker', desc: 'Encrypt your drives' }
    ]},
    { title: 'Windows', items: [
      { id: 'personal', icon: '✦', name: 'Personalization', desc: 'Theme, wallpaper, slideshow and tray icons' },
      { id: 'looks',    icon: '❀', name: 'Windows looks', desc: 'Taskbar, icons, pointers and fancy frames' },
      { id: 'startup',  icon: '▶', name: 'Startup', desc: 'What starts with Windows' },
      { id: 'apps',     icon: '▣', name: 'Installed apps', desc: 'Uninstall apps and see where they live' },
      { id: 'features', icon: '⊞', name: 'Windows features', desc: 'WSL, Hyper-V, Sandbox, .NET 3.5 and more' },
      { id: 'ctxmenu',  icon: '☰', name: 'Right-click menu', desc: 'Add programs to the right-click menu' },
      { id: 'update',   icon: '↻', name: 'Updates',        desc: 'Windows Update' },
      { id: 'privacy',  icon: '◉', name: 'Privacy',        desc: 'Permissions and security' }
    ]}
  ];

  // the painted icons (art.js)
  const ico = (it) => (window.TwbArt && TwbArt.setting(it.id)) || it.icon;
  const ALL = GROUPS.flatMap((g) => g.items);
  window.HawkzySettingsList = ALL;   // for Search the book
  let live = null, liveOn = false;
  let selected = (() => { try { return localStorage.getItem('hawkzy-settings-sel') || 'system'; } catch { return 'system'; } })();

  function left() {
    return `
    <div class="planner">
      <div class="pl-head">
        <span class="chap-num">Chapter II</span>
        <h2 class="chap-title small">Settings</h2>
        <div class="set-ed" title="Settings marked Pro need Windows Pro, Enterprise or Education">Your Windows: <b>…</b></div>
      </div>
      <div class="set-list">
        ${GROUPS.map((g) => `
          <section class="set-cat" data-cat="${g.title.toLowerCase()}" data-n="${g.items.length}"><h3 class="set-plate">${window.TwbArt ? window.TwbArt.setting({ PC: 'system', Security: 'security', Windows: 'features' }[g.title]) : ''}<span>${g.title}</span></h3><div class="set-grid" data-n="${g.items.length}">
          ${g.items.map((it) => `
            <button class="set-item set-tile" data-id="${it.id}" title="${it.desc}">
              <span class="set-ico">${ico(it)}</span>
              <span class="set-txt"><b>${it.name}</b><small>${it.desc}</small></span>
            </button>`).join('')}</div></section>`).join('')}
      </div>
    </div>`;
  }

  function right() {
    return `<div class="planner"><div class="set-detail"></div></div>`;
  }
  // a section opened from elsewhere (e.g. "Advanced startup")
  function open(id) { selected = id; try { localStorage.setItem('hawkzy-settings-sel', id); } catch {} }

  function mount(L, R) {
    const detail = R.querySelector('.set-detail');
    const show = () => {
      const it = ALL.find((x) => x.id === selected) || ALL[0];
      L.querySelectorAll('.set-item').forEach((b) => b.classList.toggle('on', b.dataset.id === it.id));
      showCat(it);
    };

    /* ---- Windows settings sections (System, Display, Sound, …) ---- */
    const ws = () => window.hawkzy && window.hawkzy.winset;
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const head = (it) => `<div class="set-head"><span class="set-ico big">${ico(it)}</span>
        <div><h2 class="cm-name">${it.name}</h2><div class="cm-meta">${it.desc}</div></div></div>
      <svg class="page-div"><use href="#divider"/></svg>`;
    const msgs = {};                                            // row id -> { ok, msg }
    let busy = '', armed = '', armT = null;
    let edition = '', editionName = '';
    const edB = (ed) => ed === 'pro' ? '<span class="tw-b ed pro" title="Needs Windows Pro, Enterprise or Education">Pro</span>' : '';
    const proLock = (x) => x.ed === 'pro' && edition === 'home';
    const badges = (r) => `${edB(r.ed)}${r.admin ? '<span class="tw-b">Admin</span>' : ''}${r.restart ? '<span class="tw-b">Restart</span>' : ''}${proLock(r) ? '<span class="tw-b neg">Not on Home</span>' : ''}`;
    const formVals = {};                                       // form id -> { field: value } (kept while the page redraws)
    const msgHtml = (id) => msgs[id] ? `<div class="ws-msg ${msgs[id].ok ? 'ok' : 'bad'}">${msgs[id].ok ? '✓' : '✕'} ${esc(msgs[id].msg)}</div>` : '';
    function rowHtml(r) {
      const dis = r.disabled || busy || proLock(r) ? 'disabled' : '';
      const lab = `<span class="ws-lab"><b>${esc(r.label)}</b>${badges(r)}${r.desc ? `<small>${esc(r.desc)}</small>` : ''}</span>`;
      switch (r.k) {
        case 'infos': return `<div class="ws-infos">${r.items.filter((x) => x[1]).map(([l, v]) => `<span>${esc(l)}</span><b title="${esc(v)}">${esc(v)}</b>`).join('')}</div>`;
        case 'info': return `<div class="ws-row"><span class="ws-lab"><b>${esc(r.label)}</b></span><span class="ws-val">${esc(r.value)}</span></div>`;
        case 'note': return `<p class="ws-note">${esc(r.text)}</p>`;
        case 'toggle': return `<div class="ws-row" data-id="${esc(r.id)}">${lab}<label class="sw ${r.value ? 'on' : ''}"><input type="checkbox" class="ws-tg" ${r.value ? 'checked' : ''} ${dis}><i></i></label></div>${msgHtml(r.id)}`;
        case 'select': return `<div class="ws-row" data-id="${esc(r.id)}">${lab}<select class="ws-sel" ${dis}>${r.options.map(([v, n]) => `<option value="${esc(v)}" ${String(v) === String(r.value) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>${msgHtml(r.id)}`;
        case 'slider': return `<div class="ws-row" data-id="${esc(r.id)}">${lab}<span class="ws-slide"><input type="range" class="ws-rng" min="${r.min}" max="${r.max}" value="${r.value}" ${dis}><output>${r.value}${esc(r.unit || '')}</output>${r.muteId ? `<button class="chip ws-mute ${r.muted ? 'on' : ''}" data-m="${esc(r.muteId)}" data-v="${r.muted ? 1 : 0}" ${busy ? 'disabled' : ''}>${r.muted ? 'Muted' : 'Mute'}</button>` : ''}</span></div>${msgHtml(r.id)}${r.muteId ? msgHtml(r.muteId) : ''}`;
        case 'sub': return `<h4 class="ws-sub">${esc(r.text)}</h4>`;
        case 'action': return `<div class="ws-row" data-id="${esc(r.id)}">${lab}<button class="${r.danger ? 'gold-btn ws-danger' : 'chip'} ws-act" data-danger="${r.danger ? 1 : ''}" ${busy ? 'disabled' : ''}>${armed === r.id ? 'Click again to confirm' : esc(r.button)}</button></div>${msgHtml(r.id)}`;
        case 'text': return `<div class="ws-row" data-id="${esc(r.id)}">${lab}<span class="ws-text"><input type="text" class="ws-in" value="${esc(r.value)}" maxlength="15" spellcheck="false"><button class="chip ws-go" ${busy ? 'disabled' : ''}>${esc(r.button)}</button></span></div>${msgHtml(r.id)}`;
        case 'form': {
          const fv = formVals[r.id] || {};
          const fields = (r.fields || []).map((f) => f.kind === 'select'
            ? `<label><small>${esc(f.label)}</small><select class="ws-ff" data-f="${esc(f.name)}" ${dis}>${f.options.map(([v, n]) => `<option value="${esc(v)}" ${String(fv[f.name] ?? f.options[0][0]) === String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`
            : `<label><small>${esc(f.label)}</small><input class="ws-ff" data-f="${esc(f.name)}" type="${f.kind === 'number' ? 'number' : 'text'}" ${f.kind === 'number' ? 'min="1" max="1024"' : ''} maxlength="${f.max || 40}" placeholder="${esc(f.placeholder || '')}" value="${esc(fv[f.name] ?? '')}" spellcheck="false" ${dis}></label>`).join('');
          return `<div class="ws-row ws-form" data-id="${esc(r.id)}">${lab}<span class="ws-fields">${fields}<button class="${r.danger ? 'gold-btn ws-danger' : 'chip'} ws-fgo" ${dis}>${busy === r.id ? 'Working…' : esc(r.button)}</button></span></div>${msgHtml(r.id)}`;
        }
        case 'opens': return `<div class="ws-opens">${r.items.map(([k, n]) => `<button class="chip ws-open" data-k="${esc(k)}">${esc(n)} ↗</button>`).join('')}</div>`;
        case 'status': return `<div class="ws-status">${r.items.map(([s, t]) => `<span class="ws-st ${s}"><i></i>${esc(t)}</span>`).join('')}</div>`;
        case 'list': return `${r.find ? `<input class="ws-find" type="search" placeholder="${esc(r.find)}" value="${esc(findText)}" spellcheck="false">` : ''}<div class="ws-list">${r.items.map(liHtml).join('')}</div>`;
      }
      return '';
    }
    // one line of a list: an optional switch, button and install-folder link
    function liHtml(x) {
      const lock = busy || x.disabled || proLock(x) ? 'disabled' : '';
      const bid = x.btnId || x.id;
      const sw = x.value === undefined || x.value === null ? '' : `<label class="sw ${x.value ? 'on' : ''}"><input type="checkbox" class="ws-tg" ${x.value ? 'checked' : ''} ${lock}><i></i></label>`;
      const btn = x.btn ? `<button class="${x.btn.danger ? 'gold-btn ws-danger' : 'chip'} ws-act" data-act="${esc(x.btnId || '')}" data-danger="${x.btn.danger ? 1 : ''}" ${busy ? 'disabled' : ''}>${busy === bid ? 'Working…' : armed === bid ? 'Click again to confirm' : esc(x.btn.text)}</button>` : '';
      const interactive = sw || btn;
      const loc = x.loc ? `<button class="ws-loc" data-act="${esc(x.locId)}" title="Open this folder">▸ ${esc(x.loc)}</button>` : (x.locId ? '<small class="ws-noloc">Install folder not known to Windows</small>' : '');
      const q = `${x.title} ${x.sub || ''} ${x.loc || ''}`.toLowerCase();
      return `<div class="ws-row ws-li${x.icon !== undefined ? ' has-ico' : ''}" data-id="${esc(x.id)}" data-q="${esc(q)}">${x.icon !== undefined && window.HawkzyIcon ? window.HawkzyIcon(x.icon, x.title) : ''}<span class="ws-lab"><b>${esc(x.title)}</b>${x.tag ? `<span class="tw-b">${esc(x.tag)}</span>` : ''}${interactive ? edB(x.ed) : ''}${x.admin ? '<span class="tw-b">Admin</span>' : ''}${proLock(x) ? '<span class="tw-b neg">Not on Home</span>' : ''}${x.sub ? `<small title="${esc(x.sub)}">${esc(x.sub)}</small>` : ''}${loc}</span>${sw}${btn}</div>${msgHtml(x.id)}${x.btnId ? msgHtml(x.btnId) : ''}${x.locId ? msgHtml(x.locId) : ''}`;
    }
    let findText = '';
    function applyFind() {
      const q = findText.trim().toLowerCase();
      detail.querySelectorAll('.ws-li[data-q]').forEach((r) => { r.hidden = !!q && !r.dataset.q.includes(q); });
    }
    let cur = null, curData = null;
    const showEdition = () => { const e = L.querySelector('.set-ed b'); if (e) e.textContent = editionName || (edition === 'home' ? 'Home' : edition === 'pro' ? 'Pro' : 'unknown'); };
    async function showCat(it, keepScroll) {
      const scroll = keepScroll && detail.querySelector('.ws-body') ? detail.querySelector('.ws-body').scrollTop : 0;
      if (!keepScroll) { detail.innerHTML = head(it) + `<div class="ws-body"><div class="adv-note">Reading your Windows settings…</div></div>`; Object.keys(msgs).forEach((k) => delete msgs[k]); findText = ''; }
      cur = it;
      if (it.id === 'looks' && window.TwbLooks) { detail.innerHTML = head(it) + '<div class="ws-body lk-body"></div>'; return window.TwbLooks.open(detail.querySelector('.ws-body')); }
      const a = ws();
      if (!a) { detail.querySelector('.ws-body').innerHTML = '<div class="adv-note">These settings work in the Windows app.</div>'; return; }
      let r; try { r = await a.read(it.id); } catch (e) { r = { error: String(e.message || e) }; }
      if (selected !== it.id) return;
      curData = r; if (r.edition) { edition = r.edition; editionName = r.editionName || ''; showEdition(); } draw(it, scroll);
    }
    function draw(it, scroll) {
      const r = curData || {};
      detail.innerHTML = head(it) + `<div class="ws-body">${r.error ? `<div class="adv-note bad">${esc(r.error)}</div>` : (r.sections || []).map((s) => `
        <section class="pane ws-sec"><div class="pane-head"><h3>${esc(s.title)}</h3></div><div class="pane-body">${s.rows.map(rowHtml).join('')}</div></section>`).join('')}</div>`;
      applyFind();
      const f = detail.querySelector('.ws-find');
      if (f && findText && document.activeElement === document.body) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
      detail.querySelector('.ws-body').scrollTop = scroll || 0;
    }
    async function change(id, value, reread = true) {
      if (!cur || busy) return;
      busy = id; draw(cur, detail.querySelector('.ws-body').scrollTop);
      let r; try { r = await ws().set(cur.id, id, value); } catch (e) { r = { ok: false, msg: String(e.message || e) }; }
      busy = '';
      if (!r.cancelled) msgs[id] = { ok: r.ok, msg: r.msg || (r.ok ? 'Changed' : 'Failed') };
      if (r.ok && formVals[id]) delete formVals[id];
      if (reread) await showCat(cur, true); else draw(cur, detail.querySelector('.ws-body').scrollTop);
    }
    async function act(id) {
      if (!cur || busy) return;
      const row = detail.querySelector(`.ws-row[data-id="${CSS.escape(id)}"] .ws-act`);
      if (row && row.dataset.danger && armed !== id) { armed = id; draw(cur, detail.querySelector('.ws-body').scrollTop); clearTimeout(armT); armT = setTimeout(() => { armed = ''; cur && draw(cur, detail.querySelector('.ws-body').scrollTop); }, 4000); return; }
      armed = ''; busy = id; draw(cur, detail.querySelector('.ws-body').scrollTop);
      let r; try { r = await ws().act(cur.id, id); } catch (e) { r = { ok: false, msg: String(e.message || e) }; }
      busy = '';
      if (!r.cancelled) msgs[id] = { ok: r.ok, msg: r.msg || (r.ok ? 'Done' : 'Failed') };
      await showCat(cur, true);
    }
    detail.addEventListener('change', (e) => {
      if (!cur || cur.id === 'book') return;
      const row = e.target.closest('.ws-row'); if (!row) return;
      const id = row.dataset.id;
      if (e.target.classList.contains('ws-ff')) { (formVals[id] = formVals[id] || {})[e.target.dataset.f] = e.target.value; return; }
      if (e.target.classList.contains('ws-tg')) change(id, e.target.checked);
      else if (e.target.classList.contains('ws-sel')) change(id, e.target.value);
      else if (e.target.classList.contains('ws-rng')) change(id, +e.target.value, false);
    });
    detail.addEventListener('input', (e) => {
      if (e.target.classList.contains('ws-rng')) e.target.nextElementSibling.textContent = e.target.value + '%';
      if (e.target.classList.contains('ws-find')) { findText = e.target.value; applyFind(); }
      if (e.target.classList.contains('ws-ff')) { const id = e.target.closest('.ws-row').dataset.id; (formVals[id] = formVals[id] || {})[e.target.dataset.f] = e.target.value; }
    });
    detail.addEventListener('click', (e) => {
      if (!cur || cur.id === 'book') return;
      const op = e.target.closest('.ws-open'); if (op) { ws() && ws().open(op.dataset.k); return; }
      const lc = e.target.closest('.ws-loc'); if (lc) return act(lc.dataset.act);
      const mu = e.target.closest('.ws-mute'); if (mu) return change(mu.dataset.m, mu.dataset.v !== '1');
      const ac = e.target.closest('.ws-act'); if (ac) return act(ac.dataset.act || ac.closest('.ws-row').dataset.id);
      const fg = e.target.closest('.ws-fgo'); if (fg) {
        const row = fg.closest('.ws-row'), v = {};
        row.querySelectorAll('.ws-ff').forEach((f) => { v[f.dataset.f] = f.value; });
        formVals[row.dataset.id] = v;
        return change(row.dataset.id, JSON.stringify(v));
      }
      const go = e.target.closest('.ws-go'); if (go) { const row = go.closest('.ws-row'); return change(row.dataset.id, row.querySelector('.ws-in').value); }
    });

    // Windows changed something by itself (e.g. a resolution went back): read the open section again
    live = (c) => { if (cur && cur.id === c && !busy && document.contains(detail)) showCat(cur, true); };
    if (!liveOn) window.addEventListener('twb-fresh', (e) => { if (e.detail.cmd === 'ws_read' && live) live(e.detail.arg); });
    if (!liveOn && ws() && ws().onChanged) { liveOn = true; ws().onChanged((c) => live && live(c)); }
    L.querySelectorAll('.set-item').forEach((b) => b.onclick = () => {
      selected = b.dataset.id;
      try { localStorage.setItem('hawkzy-settings-sel', selected); } catch {}
      show();
    });
    show();
  }

  window.SettingsPage = { left, right, mount };
})();
