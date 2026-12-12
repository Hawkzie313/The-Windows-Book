/* =========================================================
   MENU NINE — Notifications
   Messages: Discord, Messenger, TeamSpeak… (from Windows).
             The app list is every app Windows lets send
             notifications; new apps show up by themselves.
   Updates:  patch notes for games & apps, plus "On your PC":
             apps installed / updated / removed and new versions
             of installed apps (winget).
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
  const ago = (t) => {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'now'; if (m < 60) return m + ' min'; if (m < 1440) return Math.round(m / 60) + ' h';
    if (m < 10080) return Math.round(m / 1440) + ' d';
    return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };

  /* ---------- which app sent it ---------- */
  const APPS = [
    [/discord/i, 'Discord', '#5865F2', 'discord://'], [/messenger|facebook/i, 'Messenger', '#A334FA'], [/teamspeak/i, 'TeamSpeak', '#2580C3'],
    [/whatsapp/i, 'WhatsApp', '#25D366', 'whatsapp://'], [/telegram/i, 'Telegram', '#2AABEE', 'tg://'], [/signal/i, 'Signal', '#3A76F0'],
    [/valve\.steam|steam/i, 'Steam', '#66C0F4', 'steam://open/main'], [/msteams|teams/i, 'Teams', '#6264A7'], [/slack/i, 'Slack', '#E01E5A'],
    [/skype/i, 'Skype', '#00AFF0'], [/guilded/i, 'Guilded', '#F5C400'], [/battle\.?net|blizzard/i, 'Battle.net', '#148EFF'],
    [/epicgames|epic games/i, 'Epic Games', '#BBBBBB'], [/xbox|gamingapp|gamingoverlay/i, 'Xbox', '#107C10'], [/spotify/i, 'Spotify', '#1DB954'],
    [/outlook|windowscommunicationsapps/i, 'Mail', '#0A64D2'], [/chrome/i, 'Chrome', '#4285F4'], [/msedge|edge/i, 'Edge', '#0C88D6'],
    [/firefox/i, 'Firefox', '#FF7139'], [/vivaldi/i, 'Vivaldi', '#EF3939'], [/windows\.defender|securityhealth/i, 'Windows Security', '#3FA34D'],
    [/windowsupdate|windows\.systemtoast|explorer/i, 'Windows', '#4CC2FF']
  ];
  const WANTED = ['Discord', 'Messenger', 'TeamSpeak', 'WhatsApp', 'Telegram', 'Signal', 'Steam', 'Teams', 'Slack', 'Skype', 'Guilded'];
  let names = {};                                  // Windows app id -> Start-menu name
  function appOf(id, given) {
    for (const [re, name, color, open] of APPS) if (re.test(id || '')) return { name, color, open };
    const nm = names[id] || given; if (nm) return { name: String(nm).slice(0, 60), color: '#9C7BC4' };
    const base = String(id || 'App').split('!')[0].replace(/_[0-9a-z]{13}$/i, '').replace(/\.exe$/i, '');
    const raw = base.split(/[.\\/]/).filter((x) => x && !/^(app|exe|desktop|client|microsoft|com|squirrel|windows)$/i.test(x)).pop() || base || 'App';
    return { name: raw.replace(/([a-z])([A-Z])/g, '$1 $2'), color: '#9C7BC4' };
  }

  /* ---------- data source ---------- */
  const demo = (() => {
    const now = Date.now(), M = 60000;
    const msgs = [
      ['com.squirrel.Discord.Discord', 'Mia (#raid-night)', '@Hawkzy are you on tonight? Server restarts 20:00', 3],
      ['FACEBOOK.MessengerDesktop!App', 'Ola Nordmann', 'Sent you a photo', 14],
      ['TeamSpeakSystems.TeamSpeak', 'TeamSpeak', 'Kari joined your channel "Bunker"', 32],
      ['com.squirrel.Discord.Discord', 'Thor (#trading)', 'Laranite is selling for 3k at Area 18 right now', 75],
      ['Valve.Steam', 'Steam', 'Your friend Mia is now playing Star Citizen', 140],
      ['Microsoft.WindowsStore_8wekyb3d8bbwe!App', 'Microsoft Store', 'Apps were updated', 200]
    ].map(([appId, title, body, m], i) => ({ kind: 'msg', id: 'dm' + i, appId, title, body, t: now - m * M }));
    const updates = [
      { source: 'Star Citizen', type: 'rss', title: 'Alpha 4.3.2 Patch Notes', text: 'Server meshing stability, cargo fixes and new mining balance.', url: 'https://robertsspaceindustries.com/', t: now - 2 * 3600e3, patch: true },
      { source: 'Elden Ring', type: 'installed', title: 'Elden Ring was updated on your PC', text: 'Steam build 18734921', url: 'https://store.steampowered.com/news/app/1245620', t: now - 5 * 3600e3, patch: true },
      { source: 'OBS Studio', type: 'github', title: 'OBS Studio 32.1', version: '32.1.0', installed: '31.0.2', behind: true, text: 'New audio mixer, NVENC fixes and plugin API changes.', url: 'https://github.com/obsproject/obs-studio/releases', t: now - 26 * 3600e3, patch: true },
      { source: 'Baldur’s Gate 3', type: 'steam', title: 'Hotfix #34', text: 'Fixes a crash when loading saves with modded items.', url: 'https://store.steampowered.com/news/', t: now - 50 * 3600e3, patch: true },
      { source: 'Ollama', type: 'github', title: 'v0.13.2', version: 'v0.13.2', installed: '0.13.2', text: 'Faster model loading on AMD GPUs.', url: 'https://github.com/ollama/ollama/releases', t: now - 80 * 3600e3, patch: true },
      { source: 'Valheim', type: 'steam', title: 'Midsummer event is live!', text: 'Celebrate with new cosmetic items.', url: 'https://store.steampowered.com/news/', t: now - 96 * 3600e3, patch: false }
    ].map((u, i) => ({ kind: 'update', id: 'du' + i, sourceId: 'x' + i, ...u }));
    const sources = [
      { id: 'steam:1245620', type: 'steam', name: 'Elden Ring', on: true, auto: true }, { id: 'steam:1086940', type: 'steam', name: 'Baldur’s Gate 3', on: true, auto: true },
      { id: 'github:obsproject/obs-studio', type: 'github', name: 'OBS Studio', ref: 'obsproject/obs-studio', on: true },
      { id: 'github:ollama/ollama', type: 'github', name: 'Ollama', ref: 'ollama/ollama', on: true },
      { id: 'rss:sc', type: 'rss', name: 'Star Citizen', ref: 'https://robertsspaceindustries.com/comm-link/rss', on: true }
    ];
    const H = 3600e3;
    updates.unshift(
      { kind: 'update', id: 'dp0', sourceId: 'pc', source: 'Discord', type: 'pc-avail', wid: 'Discord.Discord', title: 'New version of Discord', installed: '1.0.9170', version: '1.0.9175', behind: true, patch: true, t: now - 20 * M },
      { kind: 'update', id: 'dp1', sourceId: 'pc', source: 'SteelSeries GG', type: 'pc-new', title: 'SteelSeries GG was installed', installed: '78.0.0', text: 'From SteelSeries ApS', patch: true, t: now - 50 * M },
      { kind: 'update', id: 'dp2', sourceId: 'pc', source: 'NVIDIA App', type: 'pc-upd', title: 'NVIDIA App was updated', installed: '11.0.2.312', from: '11.0.1.189', patch: true, t: now - 3 * H },
      { kind: 'update', id: 'dp3', sourceId: 'pc', source: 'WinRAR', type: 'pc-gone', title: 'WinRAR was removed', text: 'No longer on this PC', patch: true, t: now - 30 * H });
    const pc = { count: 143, lastScan: now - 4 * M, ready: true, windows: true, winget: 'ok', wingetAt: now - 40 * M, upgrading: [], available: [
      { name: 'Discord', id: 'Discord.Discord', have: '1.0.9170', avail: '1.0.9175' }, { name: 'OBS Studio', id: 'OBSProject.OBSStudio', have: '31.0.2', avail: '32.1.0' },
      { name: 'Microsoft Visual C++ 2015-2022 Re…', id: 'Microsoft.VCRedist.2015+.x64', have: '14.40.33810.0', avail: '14.42.34433.0' }, { name: 'Spotify', id: 'Spotify.Spotify', have: 'Unknown', avail: '1.2.52' }] };
    const apps = [['com.squirrel.Discord.Discord', 'Discord'], ['FACEBOOK.MessengerDesktop!App', 'Messenger'], ['TeamSpeakSystems.TeamSpeak', 'TeamSpeak'], ['Valve.Steam', 'Steam'],
      ['Microsoft.WindowsStore_8wekyb3d8bbwe!App', 'Microsoft Store'], ['SteelSeries.GG', 'SteelSeries GG', true], ['NVIDIA.App', 'NVIDIA App'], ['Windows.SystemToast.Calling', '']]
      .map(([id, name, isNew]) => ({ id, name, first: isNew ? now - 50 * M : now - 900 * H, base: !isNew }));
    return {
      demo: true,
      list: async () => ({ msgs, updates, sources, status: { listener: 'demo' }, lastCheck: now - 40 * M, apps, pc }),
      scanPc: async () => ({ pc: { ...pc, lastScan: Date.now() }, sources }),
      upgrade: async (id) => { await new Promise((r) => setTimeout(r, 900)); pc.available = pc.available.filter((a) => a.id !== id); return { ok: true, msg: 'Updated' }; },
      onApps: () => {}, onPc: () => {},
      check: async () => ({ updates, sources, lastCheck: Date.now() }),
      setSource: async (id, on) => { sources.find((s) => s.id === id).on = on; return sources; },
      addSource: async (s) => { sources.push({ id: s.type + ':' + s.ref, ...s, name: s.name || s.ref, on: true }); return { sources }; },
      removeSource: async (id) => { sources.splice(sources.findIndex((s) => s.id === id), 1); return sources; },
      clear: async () => true, openApp: async () => {}, onNew: () => {}, onStatus: () => {}
    };
  })();
  const api = () => (window.hawkzy && window.hawkzy.notify) || demo;

  let data = { msgs: [], updates: [], sources: [], status: {}, lastCheck: 0, apps: [], pc: {} }, loaded = false;
  let pref = load('hawkzy-ntf', { apps: {}, highlight: '', mute: '', popup: true, onlyPatch: true, tab: 'msgs', seen: { msgs: 0, updates: 0 } });
  if (pref.autoNew === undefined) pref.autoNew = true;      // apps found later are switched on
  if (pref.showPc === undefined) pref.showPc = true;        // installs / updates / removals in the Updates feed
  const upMsg = {};                                         // winget id -> result text
  const NEW_DAYS = 7 * 864e5;
  function setApps(list) {
    data.apps = Array.isArray(list) ? list : [];
    names = {}; data.apps.forEach((a) => { if (a.name) names[a.id] = a.name; });
  }
  // the apps for the "Show notifications from" list, one row per name
  function appRows() {
    const rows = {};
    const add = (name, a) => { const r = rows[name] || (rows[name] = { name, isNew: false, first: Infinity }); if (a && !a.base) { r.isNew = true; r.first = Math.min(r.first, a.first || 0); } };
    data.apps.forEach((a) => { const x = appOf(a.id); if (a.name || APPS.some((y) => y[0].test(a.id))) add(x.name, a); });
    data.msgs.forEach((m) => add(appOf(m.appId, m.appName).name));
    if (!data.apps.length) WANTED.forEach((n) => add(n));   // demo / not read yet
    return Object.values(rows);
  }
  const newApps = () => appRows().filter((r) => r.isNew).map((r) => r.name);
  const savePref = () => save('hawkzy-ntf', pref);
  let q = '', L = null, R = null;

  const words = (s) => String(s || '').split(',').map((w) => w.trim().toLowerCase()).filter(Boolean);
  const appAllowed = (name) => (name in pref.apps ? pref.apps[name] : WANTED.includes(name) || (pref.autoNew && newApps().includes(name)));
  function showMsg(m) {
    if (!appAllowed(appOf(m.appId, m.appName).name)) return false;
    const txt = (m.title + ' ' + m.body).toLowerCase();
    return !words(pref.mute).some((w) => txt.includes(w));
  }
  const isHi = (m) => { const txt = ((m.title || '') + ' ' + (m.body || '')).toLowerCase(); return words(pref.highlight).some((w) => txt.includes(w)); };
  const showUpd = (u) => (!pref.onlyPatch || u.patch) && (pref.showPc || !String(u.type).startsWith('pc-'));
  const unseen = (kind) => (kind === 'msgs' ? data.msgs.filter(showMsg) : data.updates.filter(showUpd)).filter((x) => !x.old && x.t > (pref.seen[kind] || 0)).length;

  /* ---------- menu badge + pop-ups (work on every page) ---------- */
  function badge() {
    const li = document.querySelector('#menu li[data-chapter="Notifications"]'); if (!li) return;
    const n = unseen('msgs') + unseen('updates');
    let b = li.querySelector('.menu-badge');
    if (!n) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'menu-badge'; li.appendChild(b); }
    b.textContent = n > 99 ? '99+' : n;
  }
  function popup(item) {
    if (!pref.popup) return;
    const a = item.kind === 'msg' ? appOf(item.appId, item.appName) : null;
    const box = document.getElementById('app'); if (!box) return;
    let wrap = box.querySelector('.hz-toasts');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'hz-toasts'; box.appendChild(wrap); }
    const el = document.createElement('div');
    el.className = 'hz-toast' + (item.kind === 'msg' && isHi(item) ? ' hi' : '');
    el.innerHTML = `<span class="nt-ico" style="--c:${a ? a.color : '#d4a640'}">${esc((a ? a.name : item.source || '?').slice(0, 1))}</span>
      <div><small>${esc(a ? a.name : item.source)}</small><b>${esc(item.title)}</b><span>${esc(item.kind === 'msg' ? item.body : item.version || '')}</span></div>`;
    el.onclick = () => { pref.tab = item.kind === 'msg' ? 'msgs' : 'updates'; savePref(); window.HawkzyGo && window.HawkzyGo((window.HawkzyMenus || []).findIndex((m) => m.name === 'Notifications')); el.remove(); };
    wrap.appendChild(el);
    setTimeout(() => el.classList.add('out'), 6000); setTimeout(() => el.remove(), 6600);
  }
  let inited = false;
  async function init() {
    if (inited) return; inited = true;
    try { const d = await api().list(); data = { ...data, ...d }; setApps(d.apps); data.pc = d.pc || {}; loaded = true; } catch {}
    badge(); renderAll();
    api().onNew((item) => {
      if (item.kind === 'msg') data.msgs.unshift(item); else data.updates.unshift(item);
      const ok = item.kind === 'msg' ? showMsg(item) : showUpd(item);
      const visible = L && L.querySelector('.nt-feed') && pref.tab === (item.kind === 'msg' ? 'msgs' : 'updates');
      if (ok && !visible) popup(item);
      if (ok && window.HawkzyFx && window.HawkzyFx.chime) window.HawkzyFx.chime();
      if (visible) markSeen();
      badge(); renderAll();
    });
    api().onStatus((s) => { data.status = s; renderRight(); });
    if (api().onApps) api().onApps((list) => { setApps(list); renderAll(); });
    if (api().onPc) api().onPc((p) => { data.pc = p || {}; if (pref.tab === 'updates') renderAll(); });
  }
  setTimeout(init, 800);

  /* ---------- page HTML ---------- */
  function left() {
    return `
    <div class="planner ntf">
      <div class="pl-head"><span class="chap-num">Chapter XIII</span><h2 class="chap-title small">Notifications</h2></div>
      <div class="tool-tabs nt-tabs">
        <button class="tool-tab" data-t="msgs"><span>✉︎</span> Messages <i class="nt-n"></i></button>
        <button class="tool-tab" data-t="updates"><span>⟳</span> Updates <i class="nt-n"></i></button>
      </div>
      <input class="lib-search nt-q" placeholder="Search…">
      <section class="pane grow"><div class="pane-body nt-feed"></div></section>
    </div>`;
  }
  function right() { return `<div class="planner ntf"><div class="nt-right"></div></div>`; }

  /* ---------- rendering ---------- */
  function msgCard(m) {
    const a = appOf(m.appId, m.appName);
    return `<div class="nt-card ${isHi(m) ? 'hi' : ''} ${!m.old && m.t > (pref.seen.msgs || 0) ? 'new' : ''}" data-id="${esc(m.id)}">
      <span class="nt-ico" style="--c:${a.color}">${esc(a.name.slice(0, 1))}</span>
      <div class="nt-main">
        <div class="nt-meta"><b>${esc(a.name)}</b><span>${ago(m.t)}</span></div>
        <div class="nt-title">${esc(m.title)}</div>
        ${m.body ? `<div class="nt-body">${esc(m.body)}</div>` : ''}
      </div>
      ${a.open ? `<button class="chip nt-open" data-open="${esc(a.open)}" title="Open ${esc(a.name)}">Open</button>` : ''}
    </div>`;
  }
  const TYPE = { steam: 'Steam', github: 'GitHub', rss: 'Feed', installed: 'On your PC', 'pc-new': 'Installed', 'pc-upd': 'Updated', 'pc-gone': 'Removed', 'pc-avail': 'New version' };
  const upBtn = (id) => {
    if (!id || !data.pc.windows) return '';
    const busy = (data.pc.upgrading || []).includes(id);
    return `<button class="gold-btn nt-notes nt-up" data-up="${esc(id)}" ${busy ? 'disabled' : ''}>${busy ? 'Updating…' : 'Update'}</button>`;
  };
  function pcCard(u) {
    const ico = { 'pc-new': ['new', '+'], 'pc-upd': ['ok', '✓'], 'pc-gone': ['gone', '–'], 'pc-avail': ['avail', '↑'] }[u.type];
    const still = u.type === 'pc-avail' && (data.pc.available || []).some((a) => a.id === u.wid);
    let ver = '';
    if (u.type === 'pc-upd') ver = `${u.from ? `<b>${esc(u.from)}</b> → ` : ''}<b>${esc(u.installed)}</b>`;
    else if (u.type === 'pc-new' && u.installed) ver = `Version <b>${esc(u.installed)}</b>`;
    else if (u.type === 'pc-avail') ver = `${u.installed ? `You have <b>${esc(u.installed)}</b> · ` : ''}Latest <b>${esc(u.version)}</b>${still ? ' <span class="nt-upd">Update available</span>' : ' <span class="nt-ok">Done</span>'}`;
    return `<div class="nt-card upd ${still ? 'behind' : ''} ${!u.old && u.t > (pref.seen.updates || 0) ? 'new' : ''}">
      <span class="nt-ico ${ico[0]}">${ico[1]}</span>
      <div class="nt-main">
        <div class="nt-meta"><b>${esc(u.source)}</b><i class="pl">${TYPE[u.type]}</i><span>${ago(u.t)}</span></div>
        <div class="nt-title">${esc(u.title)}</div>
        ${ver ? `<div class="nt-ver">${ver}</div>` : ''}
        ${u.text ? `<div class="nt-body">${esc(u.text)}</div>` : ''}
        ${u.wid && upMsg[u.wid] ? `<div class="nt-ver">${esc(upMsg[u.wid])}</div>` : ''}
      </div>
      ${still ? upBtn(u.wid) : ''}
    </div>`;
  }
  function updCard(u) {
    if (String(u.type).startsWith('pc-')) return pcCard(u);
    return `<div class="nt-card upd ${u.behind ? 'behind' : ''} ${!u.old && u.t > (pref.seen.updates || 0) ? 'new' : ''}">
      <span class="nt-ico" style="--c:${u.type === 'installed' ? '#7ee0a8' : u.type === 'steam' ? '#66C0F4' : u.type === 'github' ? '#d4a640' : '#b77be8'}">${u.type === 'installed' ? '✓' : esc((u.source || '?').slice(0, 1))}</span>
      <div class="nt-main">
        <div class="nt-meta"><b>${esc(u.source)}</b><i class="pl">${TYPE[u.type] || ''}</i><span>${ago(u.t)}</span></div>
        <div class="nt-title">${esc(u.title)}</div>
        ${u.installed || u.version ? `<div class="nt-ver">${u.installed ? `You have <b>${esc(u.installed)}</b>` : ''}${u.installed && u.version ? ' · ' : ''}${u.version ? `Latest <b>${esc(u.version)}</b>` : ''}${u.behind ? ' <span class="nt-upd">Update available</span>' : u.installed ? ' <span class="nt-ok">Up to date</span>' : ''}</div>` : ''}
        ${u.text ? `<div class="nt-body">${esc(u.text)}</div>` : ''}
      </div>
      ${safeUrl(u.url) ? `<a class="gold-btn nt-notes" href="${esc(safeUrl(u.url))}" target="_blank" rel="noopener noreferrer">Patch notes ↗</a>` : ''}
    </div>`;
  }

  function renderLeft() {
    if (!L || !L.querySelector('.nt-feed')) return;
    L.querySelectorAll('.nt-tabs .tool-tab').forEach((b) => {
      b.classList.toggle('on', b.dataset.t === pref.tab);
      const n = unseen(b.dataset.t); b.querySelector('.nt-n').textContent = n ? n : '';
    });
    const ql = q.toLowerCase();
    const feed = L.querySelector('.nt-feed');
    if (pref.tab === 'msgs') {
      const list = data.msgs.filter(showMsg).filter((m) => !ql || (appOf(m.appId, m.appName).name + ' ' + m.title + ' ' + m.body).toLowerCase().includes(ql)).slice(0, 150);
      feed.innerHTML = list.map(msgCard).join('') || `<div class="note">${loaded ? 'No messages yet from the apps you picked.' : 'Loading…'}</div>`;
    } else {
      const list = data.updates.filter(showUpd).filter((u) => !ql || (u.source + ' ' + u.title + ' ' + u.text).toLowerCase().includes(ql)).slice(0, 150);
      feed.innerHTML = list.map(updCard).join('') || `<div class="note">${loaded ? 'No updates yet — press "Check now".' : 'Loading…'}</div>`;
    }
  }

  function renderRight() {
    if (!R || !R.querySelector('.nt-right')) return;
    const box = R.querySelector('.nt-right');
    const sc = box.querySelector('.pane-body') ? box.querySelector('.pane-body').scrollTop : 0;
    if (pref.tab === 'msgs') {
      const st = data.status || {};
      const stTxt = { running: ['live', 'Reading Windows notifications'], starting: ['', 'Starting…'], demo: ['', 'Demo messages — your own show in the app'],
        unsupported: ['bad', 'Only works on Windows'], error: ['bad', 'Problem: ' + (st.msg || '')] }[st.listener] || ['', '…'];
      const rows = appRows(), fresh = (r) => r.isNew && Date.now() - r.first < NEW_DAYS;
      const counts = {}; data.msgs.forEach((m) => { const n = appOf(m.appId, m.appName).name; counts[n] = (counts[n] || 0) + 1; });
      rows.sort((a, b) => fresh(b) - fresh(a) || (counts[b.name] || 0) - (counts[a.name] || 0) || a.name.localeCompare(b.name));
      const seen = rows.map((r) => r.name), isFresh = new Set(rows.filter(fresh).map((r) => r.name));
      box.innerHTML = `
        <div class="lib-head"><span class="chap-num">Messages</span><h2 class="chap-title small">Only what you want</h2></div>
        <section class="pane grow"><div class="pane-body">
          <div class="nt-status ${stTxt[0]}"><i></i>${esc(stTxt[1])}</div>
          <div class="sub-h">Show notifications from <small class="muted-s">· ${data.apps.length ? `${seen.length} apps on this PC` : 'apps on this PC'}</small></div>
          <div class="nt-apps">${seen.map((n) => {
            const a = APPS.find((x) => x[1] === n); const c = a ? a[2] : '#9C7BC4';
            return `<label class="nt-app"><span class="nt-ico sm" style="--c:${c}">${esc(n.slice(0, 1))}</span><span class="nt-an">${esc(n)}${isFresh.has(n) ? '<i class="nt-tag">New</i>' : ''}${counts[n] ? ` <small>${counts[n]}</small>` : ''}</span>
              <span class="sw ${appAllowed(n) ? 'on' : ''}"><input type="checkbox" data-app="${esc(n)}" ${appAllowed(n) ? 'checked' : ''}><i></i></span></label>`;
          }).join('')}</div>
          <div class="frm">
            <label>Highlight when it contains<input class="nt-hi" value="${esc(pref.highlight)}" placeholder="your name, raid, @here"></label>
            <label>Hide when it contains<input class="nt-mute" value="${esc(pref.mute)}" placeholder="is now playing, joined the server"></label>
          </div>
          <label class="nt-app"><span class="nt-an">Switch on apps found later</span><span class="sw ${pref.autoNew ? 'on' : ''}"><input type="checkbox" class="nt-auto" ${pref.autoNew ? 'checked' : ''}><i></i></span></label>
          <label class="nt-app"><span class="nt-an">Pop-up inside the book for new ones</span><span class="sw ${pref.popup ? 'on' : ''}"><input type="checkbox" class="nt-pop" ${pref.popup ? 'checked' : ''}><i></i></span></label>
          <div class="note">The list is every app Windows lets send notifications, so newly installed apps appear by themselves (marked New). Apps must have Windows notifications turned on (Settings ▸ System ▸ Notifications). The Windows Book reads them from Windows' notification centre — nothing is sent anywhere.</div>
        </div>
        <div class="ar-foot"><span class="muted-s">${data.msgs.length} saved</span><button class="chip nt-clear" data-k="msgs">Clear messages</button></div></section>`;
    } else {
      const groups = [['steam', 'Steam games', 'From your Gaming page'], ['github', 'Apps', 'Official GitHub releases'], ['rss', 'Feeds', 'Any RSS or Atom feed']];
      box.innerHTML = `
        <div class="lib-head"><span class="chap-num">Updates</span><h2 class="chap-title small">Patch notes</h2></div>
        <section class="pane grow"><div class="pane-body">
          <div class="nt-checkrow"><button class="gold-btn nt-check">${data.status && data.status.checking ? 'Checking…' : 'Check now'}</button>
            <span class="muted-s">${data.lastCheck ? 'Last checked ' + ago(data.lastCheck) + (ago(data.lastCheck) === 'now' ? '' : ' ago') : 'Not checked yet'} · every 3 h</span></div>
          ${pcPanel()}
          <label class="nt-app"><span class="nt-an">Only patch notes <small>(hide sales & events)</small></span><span class="sw ${pref.onlyPatch ? 'on' : ''}"><input type="checkbox" class="nt-only" ${pref.onlyPatch ? 'checked' : ''}><i></i></span></label>
          ${groups.map(([t, title, sub]) => {
            const list = data.sources.filter((s) => s.type === t && !s.missing);
            return `<div class="sub-h">${title} <small class="muted-s">· ${sub}</small></div>` + (list.length ? list.map((s) => `
              <label class="nt-app src"><span class="nt-an">${esc(s.name)}${s.error ? ` <small class="neg" title="${esc(s.error)}">⚠ ${esc(s.error)}</small>` : ''}</span>
                ${!s.auto ? `<button class="sw-edit nt-rm" data-id="${esc(s.id)}" title="Remove">×</button>` : ''}
                <span class="sw ${s.on ? 'on' : ''}"><input type="checkbox" data-src="${esc(s.id)}" ${s.on ? 'checked' : ''}><i></i></span></label>`).join('')
              : `<div class="note">${t === 'steam' ? 'Add Steam games on the Gaming page.' : 'None yet.'}</div>`);
          }).join('')}
          <div class="sub-h">Add a source</div>
          <div class="frm two nt-add">
            <label>Type<select class="na-type"><option value="github">GitHub app</option><option value="rss">RSS / Atom feed</option><option value="steam">Steam game</option></select></label>
            <label>Name<input class="na-name" placeholder="e.g. Star Citizen"></label>
            <label class="span2">Link<input class="na-ref" placeholder="owner/repo, feed URL or Steam store link"></label>
            <label class="span2">Installed program name <small>(optional, to compare versions)</small><input class="na-match" placeholder="as shown in Windows Apps list"></label>
          </div>
          <div class="nt-addrow"><span class="muted-s na-msg"></span><button class="chip na-go">+ Add</button></div>
        </div>
        <div class="ar-foot"><span class="muted-s">${data.updates.length} saved</span><button class="chip nt-clear" data-k="updates">Clear updates</button></div></section>`;
    }
    box.querySelector('.pane-body').scrollTop = sc;
  }
  function pcPanel() {
    const pc = data.pc || {};
    if (pc.windows === false) return `<div class="sub-h">On your PC</div><div class="note">Only works on Windows.</div>`;
    const av = pc.available || [], up = pc.upgrading || [];
    const wg = pc.winget === 'missing' ? `<div class="note">winget is missing — install “App Installer” from the Microsoft Store to see new versions.</div>`
      : pc.winget === 'error' ? `<div class="note neg">winget: ${esc(pc.wingetMsg || 'did not answer')}</div>` : '';
    return `<div class="sub-h">On your PC</div>
      <div class="nt-checkrow"><button class="chip nt-scan">Scan apps</button>
        <span class="muted-s">${pc.ready ? `Watching ${pc.count} installed apps · scanned ${ago(pc.lastScan)}${ago(pc.lastScan) === 'now' ? '' : ' ago'} · every 30 min` : 'First scan starts shortly…'}</span></div>
      <label class="nt-app"><span class="nt-an">Show installed, updated and removed apps</span><span class="sw ${pref.showPc ? 'on' : ''}"><input type="checkbox" class="nt-showpc" ${pref.showPc ? 'checked' : ''}><i></i></span></label>
      <div class="sub-h">New versions <small class="muted-s">· ${pc.winget === 'ok' ? `${av.length} · checked ${ago(pc.wingetAt)}${ago(pc.wingetAt) === 'now' ? '' : ' ago'}` : 'from winget'}</small></div>
      ${wg}
      ${av.length ? `<div class="nt-avail">${av.map((a) => `
        <div class="nt-av"><div class="nt-main"><div class="nt-an">${esc(a.name)}</div>
          <div class="nt-ver">${a.have && a.have !== 'Unknown' ? `<b>${esc(a.have)}</b> → ` : ''}<b>${esc(a.avail)}</b>${upMsg[a.id] ? ` · ${esc(upMsg[a.id])}` : ''}</div></div>
          <button class="chip nt-up" data-up="${esc(a.id)}" ${up.includes(a.id) ? 'disabled' : ''}>${up.includes(a.id) ? 'Updating…' : 'Update'}</button></div>`).join('')}</div>`
        : pc.winget === 'ok' ? `<div class="note">Everything winget knows is up to date.</div>` : ''}`;
  }
  async function upgrade(id, btn) {
    if (!api().upgrade) return;
    data.pc.upgrading = [...(data.pc.upgrading || []), id]; upMsg[id] = ''; renderAll();
    let r; try { r = await api().upgrade(id); } catch (e) { r = { error: String(e.message || e) }; }
    upMsg[id] = r.ok ? 'Updated ✓' : r.error || 'Failed';
    data.pc.upgrading = (data.pc.upgrading || []).filter((x) => x !== id);
    if (r.ok) data.pc.available = (data.pc.available || []).filter((a) => a.id !== id);
    renderAll();
  }
  function renderAll() { renderLeft(); renderRight(); badge(); }
  function markSeen() { pref.seen[pref.tab] = Date.now(); savePref(); }

  /* ---------- mount ---------- */
  function mount(l, r) {
    L = l; R = r;
    L.querySelectorAll('.nt-tabs .tool-tab').forEach((b) => (b.onclick = () => { markSeen(); pref.tab = b.dataset.t; savePref(); renderAll(); setTimeout(markSeen, 1500); }));
    const qi = L.querySelector('.nt-q'); qi.value = q; qi.oninput = () => { q = qi.value; renderLeft(); };
    L.querySelector('.nt-feed').addEventListener('click', (e) => {
      const o = e.target.closest('.nt-open'); if (o) api().openApp(o.dataset.open);
      const u = e.target.closest('.nt-up'); if (u && !u.disabled) upgrade(u.dataset.up, u);
    });
    const box = R.querySelector('.nt-right');
    box.addEventListener('change', async (e) => {
      const t = e.target;
      if (t.dataset.app) { pref.apps[t.dataset.app] = t.checked; savePref(); return renderAll(); }
      if (t.dataset.src) { data.sources = await api().setSource(t.dataset.src, t.checked); return renderRight(); }
      if (t.classList.contains('nt-pop')) { pref.popup = t.checked; savePref(); return renderRight(); }
      if (t.classList.contains('nt-auto')) { pref.autoNew = t.checked; savePref(); return renderAll(); }
      if (t.classList.contains('nt-showpc')) { pref.showPc = t.checked; savePref(); return renderAll(); }
      if (t.classList.contains('nt-only')) { pref.onlyPatch = t.checked; savePref(); return renderAll(); }
      if (t.classList.contains('nt-hi')) { pref.highlight = t.value; savePref(); return renderLeft(); }
      if (t.classList.contains('nt-mute')) { pref.mute = t.value; savePref(); return renderAll(); }
    });
    box.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.closest('.nt-check')) {
        data.status = { ...data.status, checking: true }; renderRight();
        const r2 = await api().check(); Object.assign(data, r2); data.status = { ...data.status, checking: false }; renderAll();
      }
      if (t.closest('.nt-up') && !t.closest('.nt-up').disabled) upgrade(t.closest('.nt-up').dataset.up);
      if (t.closest('.nt-scan') && api().scanPc) {
        const b = t.closest('.nt-scan'); b.disabled = true; b.textContent = 'Scanning…';
        try { const r2 = await api().scanPc(); data.pc = r2.pc || data.pc; data.sources = r2.sources || data.sources; } catch {}
        renderAll();
      }
      if (t.closest('.nt-clear')) {
        const k = t.closest('.nt-clear').dataset.k;
        if (!t.classList.contains('armed')) { t.classList.add('armed'); t.textContent = 'Sure?'; return; }
        await api().clear(k); data[k] = []; renderAll();
      }
      if (t.closest('.nt-rm')) { e.preventDefault(); data.sources = await api().removeSource(t.closest('.nt-rm').dataset.id); renderRight(); }
      if (t.closest('.na-go')) {
        const v = (c) => box.querySelector(c).value.trim();
        const res = await api().addSource({ type: v('.na-type'), name: v('.na-name'), ref: v('.na-ref'), match: v('.na-match') });
        if (res.error) box.querySelector('.na-msg').textContent = res.error;
        else { data.sources = res.sources; renderRight(); box.querySelector('.na-msg').textContent = 'Added — checking…'; }
      }
    });
    renderAll();
    if (!loaded) init();
    setTimeout(() => { markSeen(); badge(); }, 2000);
  }

  window.MenuNine = { left, right, mount };
})();
