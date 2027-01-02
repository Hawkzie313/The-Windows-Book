/* =========================================================
   MENU NINE — Notifications
   Messages: Discord, Messenger, TeamSpeak… (from Windows).
             The app list is every app Windows lets send
             notifications; new apps show up by themselves.
   Updates:  patch notes for games & apps, plus "On your PC":
             apps installed / updated / removed and new versions
             of installed apps (winget).
   Remote chat: between your paired PCs (remotechat.js).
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
      { source: 'Elden Ring', type: 'installed', game: true, title: 'Elden Ring was updated on your PC', text: 'Steam build 18734921', url: 'https://store.steampowered.com/news/app/1245620', t: now - 5 * 3600e3, patch: true },
      { source: 'OBS Studio', type: 'github', title: 'OBS Studio 32.1', version: '32.1.0', installed: '31.0.2', behind: true, text: 'New audio mixer, NVENC fixes and plugin API changes.', url: 'https://github.com/obsproject/obs-studio/releases', t: now - 26 * 3600e3, patch: true },
      { source: 'Baldur’s Gate 3', type: 'steam', game: true, title: 'Hotfix #34', text: 'Fixes a crash when loading saves with modded items.', url: 'https://store.steampowered.com/news/', t: now - 50 * 3600e3, patch: true },
      { source: 'Ollama', type: 'github', title: 'v0.13.2', version: 'v0.13.2', installed: '0.13.2', text: 'Faster model loading on AMD GPUs.', url: 'https://github.com/ollama/ollama/releases', t: now - 80 * 3600e3, patch: true },
      { source: 'Valheim', type: 'steam', game: true, title: 'Midsummer event is live!', text: 'Celebrate with new cosmetic items.', url: 'https://store.steampowered.com/news/', t: now - 96 * 3600e3, patch: false }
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
      { kind: 'update', id: 'dp2', sourceId: 'pc', source: 'NVIDIA App', type: 'pc-upd', title: 'NVIDIA App was updated', auto: true, installed: '11.0.2.312', from: '11.0.1.189', patch: true, t: now - 3 * H },
      { kind: 'update', id: 'dp3', sourceId: 'pc', source: 'WinRAR', type: 'pc-gone', gone: true, title: 'WinRAR was removed', text: 'No longer on this PC', patch: true, t: now - 30 * H });
    const pc = { count: 143, lastScan: now - 4 * M, ready: true, windows: true, winget: 'ok', wingetAt: now - 40 * M, upgrading: [], available: [
      { name: 'Discord', id: 'Discord.Discord', have: '1.0.9170', avail: '1.0.9175' }, { name: 'OBS Studio', id: 'OBSProject.OBSStudio', have: '31.0.2', avail: '32.1.0' },
      { name: 'Microsoft Visual C++ 2015-2022 Re…', id: 'Microsoft.VCRedist.2015+.x64', have: '14.40.33810.0', avail: '14.42.34433.0' }, { name: 'Spotify', id: 'Spotify.Spotify', have: 'Unknown', avail: '1.2.52' }],
      apps: [['7-Zip', '7zip.7zip', '25.01'], ['Discord', 'Discord.Discord', '1.0.9170'], ['Mozilla Firefox', 'Mozilla.Firefox', '148.0'], ['NVIDIA App', 'Nvidia.App', '11.0.2'], ['OBS Studio', 'OBSProject.OBSStudio', '31.0.2'], ['Spotify', 'Spotify.Spotify', 'Unknown'], ['WinRAR', 'RARLab.WinRAR', '7.12']].map(([name, id, have]) => ({ name, id, have, avail: '' })),
      auto: { 'Nvidia.App': true, 'Spotify.Spotify': true }, autoFail: { 'Spotify.Spotify': { v: '1.2.52', at: now - 3 * 3600e3, msg: 'The installer was cancelled' } } };
    const apps = [['com.squirrel.Discord.Discord', 'Discord'], ['FACEBOOK.MessengerDesktop!App', 'Messenger'], ['TeamSpeakSystems.TeamSpeak', 'TeamSpeak'], ['Valve.Steam', 'Steam'],
      ['Microsoft.WindowsStore_8wekyb3d8bbwe!App', 'Microsoft Store'], ['SteelSeries.GG', 'SteelSeries GG', true], ['NVIDIA.App', 'NVIDIA App'], ['Windows.SystemToast.Calling', '']]
      .map(([id, name, isNew]) => ({ id, name, first: isNew ? now - 50 * M : now - 900 * H, base: !isNew }));
    return {
      demo: true,
      list: async () => ({ msgs, updates, sources, status: { listener: 'demo' }, lastCheck: now - 40 * M, apps, pc }),
      scanPc: async () => ({ pc: { ...pc, lastScan: Date.now() }, sources }),
      notes: async (id, v) => { await new Promise((r) => setTimeout(r, 300)); return id === 'Discord.Discord' ? { notes: '', url: 'https://discord.com/blog', site: 'https://discord.com/' }
        : { notes: `What's new in ${v}\n- A brand new audio mixer\n- NVENC AV1 fixes for RTX 40 and 50 cards\n- Plugins can add their own docks\n\nFixed\n- Crash when a scene had more than 200 sources\n- Studio mode lost the preview after alt-tab`, url: 'https://github.com/obsproject/obs-studio/releases', site: 'https://obsproject.com/' }; },
      webNotes: async (name) => { await new Promise((r) => setTimeout(r, 400)); return { notes: '# Star Citizen Alpha 4.3.2 Patch Notes\nAlpha Patch 4.3.2 has been released!\n- Audience: All Backers\n- Long Term Persistence: Enabled\n# Bug Fixes\n- Fixed ships exploding when landing on some pads\n- Fixed cargo going missing from hangars', from: 'RSI Spectrum', url: 'https://robertsspaceindustries.com/spectrum/community/SC/forum/190048' }; },
      ghNotes: async () => ({ notes: 'Faster model loading on AMD GPUs.\n- New: vision models\n- Fixed: memory leak on long chats', url: 'https://github.com/ollama/ollama/releases' }),
      upgrade: async (id) => { await new Promise((r) => setTimeout(r, 900)); pc.available = pc.available.filter((a) => a.id !== id); return { ok: true, msg: 'Updated' }; },
      auto: async (ids, on) => { (ids === 'all' ? pc.apps.map((a) => a.id) : ids).forEach((i) => { if (on) pc.auto[i] = true; else delete pc.auto[i]; delete pc.autoFail[i]; }); return pc; },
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
  if (pref.showPc === undefined) pref.showPc = true;
  if (!Array.isArray(pref.read)) pref.read = [];             // ids marked as read one by one
  if (!pref.seen.notes) { pref.seen.notes = Date.now(); save('hawkzy-ntf', pref); }   // new tab: what is there already counts as read
  let notesSel = '', notesBox = {};                         // the patch notes shown on the right page, and those loaded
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
  // Updates: new and installed versions of apps that are on this PC — not games (they are in Gaming › Updates),
  // not apps that were removed
  const isApp = (u) => !u.game && !u.gone && !['steam', 'installed'].includes(u.type);
  const showUpd = (u) => isApp(u) && (u.type === 'pc-avail' || u.type === 'pc-upd');
  // Patch notes: one card per new version of an installed app, plus the apps' and feeds' own release notes
  function notesList() {
    const out = [], have = new Set(), widOf = {};
    data.updates.forEach((u) => { if (u.type === 'pc-avail' && u.wid) widOf[String(u.source).toLowerCase()] = u.wid; });
    for (const u of data.updates) {
      if (!isApp(u)) continue;
      if (u.type === 'pc-avail' || u.type === 'pc-upd') {
        const wid = u.wid || widOf[String(u.source).toLowerCase()], ver = u.type === 'pc-avail' ? u.version : u.installed;
        if (!ver) continue;
        const k = (wid || u.source) + '@' + ver; if (have.has(k)) continue; have.add(k);
        out.push({ id: 'n:' + k, src: u, kind: 'pc', wid, ver, name: u.source, t: u.t, at: u.at, old: u.old, done: u.type === 'pc-upd' });
      } else if ((u.type === 'github' && (u.installed || !pref.onlyMine)) || u.type === 'rss') {
        if (pref.onlyPatch && !u.patch) continue;
        out.push({ id: 'n:' + u.id, src: u, kind: u.type, ver: u.version || '', name: u.source, t: u.t, at: u.at, old: u.old });
      }
    }
    return out.sort((a, b) => b.t - a.t);
  }
  const kept = (kind) => (x) => !(x.t <= ((pref.cleared || {})[kind] || 0));        // Clear all: hide what came before it
  const listOf = (kind) => (kind === 'msgs' ? allMsgs() : kind === 'updates' ? data.updates.filter(showUpd) : notesList()).filter(kept(kind));
  const readSet = () => new Set(pref.read);
  const isNew = (x, kind) => (x.fresh ? x.fresh() : !x.old && (x.at || x.t) > (pref.seen[kind] || 0)) && !readSet().has(x.id);

  /* ---------- Updates and Patch notes also stand in Messages, without a word: no number, no pop-up, no sound. Only messages from your apps and Remote chat count ---------- */
  if (!pref.funnel) { pref.funnel = Date.now(); savePref(); }        // what was there before counts as read
  const BOOK = { 'App updates': { color: '#d4a640', ico: '⟳', say: 'An app on this PC was updated, or has a new version' }, 'Patch notes': { color: '#b77be8', ico: '☰', say: 'New patch notes were posted' }, 'Remote chat': { color: '#4f9be0', ico: '⇄', say: 'Messages from your own PCs' } };
  const bookOn = (n) => pref.apps[n] !== false;
  const who = (m) => (m.book ? { name: m.book, ...BOOK[m.book] } : appOf(m.appId, m.appName));
  const noteId = (u) => 'n:' + (u.wid || u.source) + '@' + (u.type === 'pc-avail' ? u.version : u.installed);
  function bookMsgs() {
    const out = [], pc = data.pc || {}, auto = pc.auto || {}, fail = pc.autoFail || {}, rd = readSet();
    const fresh = (x, kind) => () => !x.old && (x.at || x.t) > Math.max(pref.seen.msgs || 0, pref.seen[kind] || 0, pref.funnel) && !rd.has(x.id);
    const notes = notesList(), noteOf = (id) => notes.find((n) => n.id === id);
    const put = (m) => { if (!words(pref.mute).some((w) => (m.title + ' ' + m.body).toLowerCase().includes(w))) out.push({ kind: 'msg', ...m }); };
    const ups = bookOn('App updates');
    if (ups) for (const u of data.updates.filter(showUpd)) {
      const t = u.at || u.t, n = noteOf(noteId(u)) || notes.find((x) => x.src === u);
      const links = [['Open in Updates', 'updates', u.id]]; if (n) links.push(['Read the patch notes', 'notes', n.id]);
      if (u.type === 'pc-avail' && auto[u.wid]) {                    // the book does this one itself: word comes when it is done, or when it can't
        const f = fail[u.wid];
        if (f && f.v === u.version) put({ id: 'f:' + u.id + f.at, book: 'App updates', title: `${u.source} couldn’t be updated`, body: `${f.msg || 'The update did not finish'} · version ${u.version}. The book tries again in a day.`, t: f.at, links, fresh: fresh({ id: 'f:' + u.id + f.at, t: f.at }, 'msgs') });
        continue;
      }
      put({ id: 'u:' + u.id, of: u.id, book: 'App updates', title: u.type === 'pc-upd' ? `${u.source} was updated${u.auto ? ' automatically' : ''}` : `New version of ${u.source}`,
        body: u.type === 'pc-upd' ? `${u.from ? u.from + ' → ' : 'Now version '}${u.installed}` : `${u.installed ? u.installed + ' → ' : 'Version '}${u.version}`, t, links, fresh: fresh(u, 'updates') });
    }
    if (bookOn('Patch notes')) for (const n of notes) {
      if (n.kind === 'pc' && (ups || (auto[n.wid] && !n.done))) continue;       // already linked from the update's own message
      put({ id: 'u:' + n.id, of: n.id, book: 'Patch notes', title: n.kind === 'pc' ? `Patch notes for ${n.name} ${n.ver}` : n.src.title, body: n.kind === 'pc' ? '' : n.name, t: n.at || n.t, links: [['Read the patch notes', 'notes', n.id]], fresh: fresh(n, 'notes') });
    }
    const c = bookOn('Remote chat') ? chatN() : 0;
    if (c < (pref.chatSeen || 0)) pref.chatSeen = c;
    if (c) put({ id: 'chat', book: 'Remote chat', title: `${c} new message${c > 1 ? 's' : ''}`, body: 'From your own PCs', t: Date.now(), links: [['Open Remote chat', 'chat', '']], fresh: () => c > (pref.chatSeen || 0) });
    return out;
  }
  const allMsgs = () => [...data.msgs.filter(showMsg), ...bookMsgs()].filter(kept('msgs')).sort((a, b) => b.t - a.t);
  const silent = (x) => !!x.book && x.book !== 'Remote chat';
  const unread = (kind) => listOf(kind).some((x) => isNew(x, kind));                     // for “Mark all read”
  const unseen = (kind) => (kind === 'msgs' ? listOf(kind).filter((x) => !silent(x) && isNew(x, kind)).length : 0);
  function markRead(id) {
    if (id === 'chat') { pref.chatSeen = chatN(); savePref(); return renderAll(); }
    const m = /^u:/.test(id) ? [id, id.slice(2)] : [id];            // a message about an update: the update counts as read too
    pref.read = [...pref.read.filter((x) => !m.includes(x)), ...m].slice(-800); savePref(); renderAll(); }
  function clearAll(kind) { if (kind === 'msgs') pref.chatSeen = chatN(); pref.cleared = { ...(pref.cleared || {}), [kind]: Date.now() }; pref.seen[kind] = Date.now(); if (kind === 'notes') notesSel = ''; savePref(); renderAll(); }
  function markAllRead(kind) { pref.seen[kind] = Date.now(); if (kind === 'msgs') pref.chatSeen = chatN(); savePref(); renderAll(); }

  const chatN = () => (window.TwbChat ? window.TwbChat.unread() : 0);

  /* ---------- menu badge + pop-ups (work on every page) ---------- */
  function badge() {
    const li = document.querySelector('#menu li[data-chapter="Notifications"]'); if (!li) return;
    const n = unseen('msgs');
    let b = li.querySelector('.menu-badge');
    if (!n) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'menu-badge'; li.appendChild(b); }
    b.textContent = n > 99 ? '99+' : n;
  }
  function popup(item) {
    if (!pref.popup) return;
    const a = who(item);
    const box = document.getElementById('app'); if (!box) return;
    let wrap = box.querySelector('.hz-toasts');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'hz-toasts'; box.appendChild(wrap); }
    const el = document.createElement('div');
    el.className = 'hz-toast' + (item.kind === 'msg' && isHi(item) ? ' hi' : '');
    el.innerHTML = `<span class="nt-ico" style="--c:${a.color}">${a.ico || esc(a.name.slice(0, 1))}</span>
      <div><small>${esc(a.name)}</small><b>${esc(item.title)}</b><span>${esc(item.body)}</span></div>`;
    el.onclick = () => { if (item.links) goTo(item.links[0][1], item.links[0][2]); else { pref.tab = 'msgs'; savePref(); } window.HawkzyGo && window.HawkzyGo((window.HawkzyMenus || []).findIndex((m) => m.name === 'Notifications')); el.remove(); };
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
      const m = item.kind === 'msg' && showMsg(item) && !window.hawkzy.second ? item : null;
      const ok = !!m, visible = L && L.isConnected && L.querySelector('.nt-feed') && pref.tab === 'msgs';
      if (ok && !visible) popup(m);
      if (ok && window.HawkzyFx && window.HawkzyFx.chime) window.HawkzyFx.chime();
      badge(); feedSoon();
    });
    api().onStatus((s) => { data.status = s; renderRight(); });
    if (api().onApps) api().onApps((list) => { setApps(list); renderAll(); });
    if (api().onPc) api().onPc((p) => { data.pc = p || {}; if (pref.tab === 'updates' || pref.tab === 'msgs') keepScroll(renderAll); else badge(); });
  }
  setTimeout(init, 800);
  if (window.TwbChat) {
    window.TwbChat.count(() => { badge(); const n = L && L.querySelector('.nt-tabs [data-t="chat"] .nt-n'); if (n) n.textContent = chatN() || ''; });
    window.TwbChat.open = () => { pref.tab = 'chat'; savePref(); if (L && L.isConnected) renderAll(); else if (window.HawkzyGo) window.HawkzyGo((window.HawkzyMenus || []).findIndex((m) => m.name === 'Notifications')); };
  }

  /* ---------- page HTML ---------- */
  function left() {
    return `
    <div class="planner ntf">
      <div class="pl-head"><span class="chap-num">Chapter XIII</span><h2 class="chap-title small">Notifications</h2></div>
      <div class="tool-tabs nt-tabs">
        <button class="tool-tab" data-t="msgs"><span>✉︎</span> Messages <i class="nt-n"></i></button>
        <button class="tool-tab" data-t="updates"><span>⟳</span> Updates <i class="nt-n"></i></button>
        <button class="tool-tab" data-t="notes"><span>☰</span> Patch notes <i class="nt-n"></i></button>
        <button class="tool-tab" data-t="chat"><span>⇄</span> Remote chat <i class="nt-n"></i></button>
      </div>
      <div class="nt-qrow"><input class="lib-search nt-q" placeholder="Search…"><button class="chip nt-readall" title="Mark everything in this tab as read">✓ Mark all as read</button><button class="chip nt-clearall" title="Clear everything in this tab from the list — new ones still come in">🗑 Clear all</button></div>
      <section class="pane grow nt-fpane"><div class="pane-body nt-feed"></div></section>
      <div class="rc-left" hidden></div>
    </div>`;
  }
  function right() { return `<div class="planner ntf"><div class="nt-right"></div></div>`; }

  /* ---------- rendering ---------- */
  function msgCard(m) {
    const a = who(m);
    return `<div class="nt-card ${isHi(m) ? 'hi' : ''} ${isNew(m, 'msgs') ? 'new' : ''}" data-id="${esc(m.id)}">${readBtn(m, 'msgs')}
      <span class="nt-ico" style="--c:${a.color}">${a.ico || esc(a.name.slice(0, 1))}</span>
      <div class="nt-main">
        <div class="nt-meta"><b>${esc(a.name)}</b><span>${ago(m.t)}</span></div>
        <div class="nt-title">${esc(m.title)}</div>
        ${m.body ? `<div class="nt-body">${esc(m.body)}</div>` : ''}
        ${m.links ? `<div class="nt-links">${m.links.map(([n, tab, id]) => `<button class="linkish" data-go="${tab}" data-gid="${esc(id)}">${n} →</button>`).join('')}</div>` : ''}
      </div>
      ${a.open ? `<button class="chip nt-open" data-open="${esc(a.open)}" title="Open ${esc(a.name)}">Open</button>` : ''}
    </div>`;
  }
  const readBtn = (x, kind) => (isNew(x, kind) ? `<button class="nt-read" data-read="${esc(x.id)}" title="Mark as read">✓</button>` : '');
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
    return `<div class="nt-card upd ${still ? 'behind' : ''} ${isNew(u, 'updates') ? 'new' : ''}" data-id="${esc(u.id)}">${readBtn(u, 'updates')}
      <span class="nt-ico ${ico[0]}">${ico[1]}</span>
      <div class="nt-main">
        <div class="nt-meta"><b>${esc(u.source)}</b><i class="pl">${TYPE[u.type]}</i><span>${ago(u.t)}</span></div>
        <div class="nt-title">${esc(u.title)}</div>
        ${ver ? `<div class="nt-ver">${ver}</div>` : ''}
        ${u.text ? `<div class="nt-body">${esc(u.text)}</div>` : ''}
        ${u.wid && upMsg[u.wid] ? `<div class="nt-ver">${esc(upMsg[u.wid])}</div>` : ''}
        <button class="linkish nt-seenotes" data-notes="${esc(noteId(u))}">Patch notes for this version →</button>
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

  function noteCard(n) {
    const c = n.kind === 'pc' ? (n.done ? ['ok', '✓'] : ['avail', '↑']) : ['', esc((n.name || '?').slice(0, 1))];
    return `<div class="nt-card upd nt-nc ${notesSel === n.id ? 'sel' : ''} ${isNew(n, 'notes') ? 'new' : ''}" data-note="${esc(n.id)}" data-id="${esc(n.id)}">${readBtn(n, 'notes')}
      <span class="nt-ico ${c[0]}" ${n.kind !== 'pc' ? `style="--c:${n.kind === 'github' ? '#d4a640' : '#b77be8'}"` : ''}>${c[1]}</span>
      <div class="nt-main">
        <div class="nt-meta"><b>${esc(n.name)}</b><i class="pl">${n.kind === 'pc' ? (n.done ? 'Installed' : 'New version') : n.kind === 'github' ? 'GitHub' : 'Feed'}</i><span>${ago(n.t)}</span></div>
        <div class="nt-title">${n.kind === 'pc' ? `Version ${esc(n.ver)}` : esc(n.src.title)}</div>
        ${n.kind !== 'pc' && n.src.text ? `<div class="nt-body">${esc(n.src.text)}</div>` : ''}
      </div></div>`;
  }
  function renderLeft() {
    if (!L || !L.querySelector('.nt-feed')) return;
    L.querySelectorAll('.nt-tabs .tool-tab').forEach((b) => {
      b.classList.toggle('on', b.dataset.t === pref.tab);
      const n = b.dataset.t === 'chat' ? chatN() : unseen(b.dataset.t); b.querySelector('.nt-n').textContent = n ? n : '';
    });
    const chat = pref.tab === 'chat';
    L.querySelector('.nt-qrow').hidden = L.querySelector('.nt-fpane').hidden = chat; L.querySelector('.rc-left').hidden = !chat;
    if (chat) return;
    const ql = q.toLowerCase();
    const feed = L.querySelector('.nt-feed');
    if (pref.tab === 'msgs') {
      const list = allMsgs().filter((m) => !ql || (who(m).name + ' ' + m.title + ' ' + m.body).toLowerCase().includes(ql)).slice(0, 150);
      feed.innerHTML = list.map(msgCard).join('') || `<div class="note">${loaded ? 'No messages yet from the apps you picked.' : 'Loading…'}</div>`;
    } else if (pref.tab === 'updates') {
      const list = data.updates.filter(showUpd).filter(kept('updates')).filter((u) => !ql || (u.source + ' ' + u.title + ' ' + u.text).toLowerCase().includes(ql)).slice(0, 150);
      feed.innerHTML = list.map(updCard).join('') || `<div class="note">${loaded ? 'No updates for the apps on this PC yet — the book checks by itself (games are in Gaming › Updates).' : 'Loading…'}</div>`;
    } else {
      const list = notesList().filter(kept('notes')).filter((n) => !ql || (n.name + ' ' + n.ver + ' ' + (n.src.title || '') + ' ' + (n.src.text || '')).toLowerCase().includes(ql)).slice(0, 150);
      feed.innerHTML = list.map(noteCard).join('') || `<div class="note">${loaded ? 'No patch notes yet — when an app on this PC gets a new version, its notes show here.' : 'Loading…'}</div>`;
    }
    L.querySelector('.nt-readall').disabled = !unread(pref.tab);
    const ca = L.querySelector('.nt-clearall'); ca.disabled = !listOf(pref.tab).length; ca.classList.remove('armed'); ca.innerHTML = '🗑 Clear all';
  }

  function renderRight() {
    if (!R || !R.querySelector('.nt-right')) return;
    const box = R.querySelector('.nt-right');
    if (pref.tab === 'chat') { if (window.TwbChat && L) window.TwbChat.show(L.querySelector('.rc-left'), box); return; }
    const sc = box.querySelector('.pane-body') ? box.querySelector('.pane-body').scrollTop : 0;
    if (pref.tab === 'notes') { box.innerHTML = notesRight(); const pb = box.querySelector('.pane-body'); if (pb) pb.scrollTop = sc; return; }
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
          <div class="sub-h">From the book itself</div>
          <div class="nt-apps nt-book">${Object.entries(BOOK).map(([n, b]) => `<label class="nt-app"><span class="nt-ico sm" style="--c:${b.color}">${b.ico}</span><span class="nt-an">${n}<small class="nt-say">${b.say}</small></span>
              <span class="sw ${bookOn(n) ? 'on' : ''}"><input type="checkbox" data-app="${n}" ${bookOn(n) ? 'checked' : ''}><i></i></span></label>`).join('')}</div>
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
          <div class="note">The number in the side menu counts new messages from your apps and Remote chat only. Updates and patch notes stand here to read, without a number, pop-up or sound. Turn something off and it leaves this list.</div>
          <div class="note">The list is every app Windows lets send notifications, so newly installed apps appear by themselves (marked New). Apps must have Windows notifications turned on (Settings ▸ System ▸ Notifications). The Windows Book reads them from Windows' notification centre — nothing is sent anywhere.</div>
        </div>
        <div class="ar-foot"><span class="muted-s">${data.msgs.length} saved</span><button class="chip nt-clear" data-k="msgs">Clear messages</button></div></section>`;
    } else {
      box.innerHTML = `
        <div class="lib-head"><span class="chap-num">Updates</span><h2 class="chap-title small">Apps on this PC</h2></div>
        <section class="pane grow"><div class="pane-body">
          ${pcPanel()}
          ${autoPanel()}
          <div class="note">Only apps that are on this PC. Games have their own Updates tab in Gaming; apps you removed don’t show. What changed in each version: the Patch notes tab.</div>
        </div>
        <div class="ar-foot"><span class="muted-s">${data.updates.filter(showUpd).length} saved</span><button class="chip nt-clear" data-k="updates">Clear updates</button></div></section>`;
    }
    box.querySelector('.pane-body').scrollTop = sc;
  }
  // a patch notes text: headings, bullets and links made readable (never as HTML)
  function notesHtml(t) {
    const link = (x) => esc(x).replace(/https:\/\/[^\s<>"')\]]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u.length > 60 ? u.slice(0, 57) + '…' : u}</a>`);
    return String(t || '').replace(/\r/g, '').split('\n').map((l) => {
      const x = l.trim().replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\((https:[^)]+)\)/g, '$1 $2');
      if (!x) return '<div class="pn-gap"></div>';
      if (/^#{1,6}\s/.test(x)) return `<h4>${link(x.replace(/^#+\s*/, ''))}</h4>`;
      if (/^[-*•+]\s+/.test(x)) return `<li>${link(x.replace(/^[-*•+]\s+/, ''))}</li>`;
      if (/:$/.test(x) && x.length < 60) return `<h4>${link(x)}</h4>`;
      return `<p>${link(x)}</p>`;
    }).join('');
  }
  function loadNotes(n) {
    if (notesBox[n.id]) return;
    notesBox[n.id] = { loading: true };
    const a = api();
    let p;
    if (n.kind === 'pc' && n.wid && a.notes) p = a.notes(n.wid, n.ver);
    else if (n.kind === 'github' && a.ghNotes) p = a.ghNotes(String(n.src.sourceId || '').replace(/^github:/, ''), n.ver || '');
    else p = Promise.resolve({ notes: n.src.text || '', url: n.src.url || '' });
    // no notes in the app's record: the maker's notes on the web (Spectrum for Star Citizen, Steam, or their notes page)
    p = p.catch((e) => ({ err: String((e && e.message) || e) })).then(async (r) => {
      r = r || {};
      const len = String(r.notes || '').trim().length; if (len > (n.kind === 'rss' ? 400 : 30) || !a.webNotes) return r;
      try { const w = await a.webNotes(n.name, r.url || n.src.url || ''); if (w && w.notes) return { ...r, ...w, site: r.site, err: '' }; } catch (e) { r.webErr = String((e && e.message) || e); }
      return r;
    });
    p.then((r) => { notesBox[n.id] = r || {}; }).catch((e) => { notesBox[n.id] = { err: String((e && e.message) || e), url: n.src.url || '' }; })
      .finally(() => { if (pref.tab === 'notes') renderRight(); });
  }
  function notesRight() {
    const n = notesList().find((x) => x.id === notesSel);
    if (!n) return `<div class="lib-head"><span class="chap-num">Patch notes</span><h2 class="chap-title small">What changed</h2></div>
      <section class="pane grow"><div class="pane-body">
        <div class="note">Pick a version on the left to read what changed in it. Every new version of an app on this PC gets its notes here — from the maker, through the app’s winget record. Games are in Gaming › Patch notes.</div>
        ${sourcesHtml()}
      </div></section>`;
    const r = notesBox[n.id] || (loadNotes(n), notesBox[n.id]);
    const url = safeUrl(r.url || n.src.url || ''), site = safeUrl(r.site || '');
    return `<div class="lib-head"><span class="chap-num">${esc(n.name)}</span><h2 class="chap-title small">${n.kind === 'pc' ? 'Version ' + esc(n.ver) : esc(n.src.title)}</h2></div>
      <section class="pane grow"><div class="pane-body">
        <div class="nt-checkrow"><button class="chip nt-back">← All sources</button><span class="muted-s">${n.done ? 'Installed on this PC' : n.kind === 'pc' ? 'New version — update it in the Updates tab' : ''} · ${ago(n.t)}${ago(n.t) === 'now' ? '' : ' ago'}</span></div>
        ${r.from ? `<div class="pn-from">From ${esc(r.from)}${r.title && n.kind === 'pc' ? ' · ' + esc(r.title) : ''} — the newest notes the maker posted online</div>` : ''}
        <div class="pn-text">${r.loading ? '<p class="muted-s">Getting the patch notes…</p>' : r.notes ? notesHtml(r.notes) : `<p class="muted-s">The maker didn’t put the notes in the app’s record, and the book couldn’t read them online${r.webErr ? ' (' + esc(r.webErr) + ')' : ''}${url ? ' — open them on their website:' : '.'}</p>`}</div>
        <div class="pn-links">${url ? `<a class="gold-btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Patch notes on the web ↗</a>` : ''}${site ? `<a class="chip" href="${esc(site)}" target="_blank" rel="noopener noreferrer">Maker’s website ↗</a>` : ''}</div>
      </div></section>`;
  }
  function sourcesHtml() {
    const groups = [['github', 'Apps', 'Official GitHub releases'], ['rss', 'Feeds', 'Any RSS or Atom feed']];
    return `<div class="nt-checkrow"><button class="gold-btn nt-check">${data.status && data.status.checking ? 'Checking…' : 'Check now'}</button>
            <span class="muted-s">${data.lastCheck ? 'Last checked ' + ago(data.lastCheck) + (ago(data.lastCheck) === 'now' ? '' : ' ago') : 'Not checked yet'} · every 3 h</span></div>
          <label class="nt-app"><span class="nt-an">Only patch notes <small>(hide news & events from feeds)</small></span><span class="sw ${pref.onlyPatch ? 'on' : ''}"><input type="checkbox" class="nt-only" ${pref.onlyPatch ? 'checked' : ''}><i></i></span></label>
          ${groups.map(([t, title, sub]) => {
            const list = data.sources.filter((s) => s.type === t && !s.missing);
            return `<div class="sub-h">${title} <small class="muted-s">· ${sub}</small></div>` + (list.length ? list.map((s) => `
              <label class="nt-app src"><span class="nt-an">${esc(s.name)}${s.error ? ` <small class="neg" title="${esc(s.error)}">⚠ ${esc(s.error)}</small>` : ''}</span>
                ${!s.auto ? `<button class="sw-edit nt-rm" data-id="${esc(s.id)}" title="Remove">×</button>` : ''}
                <span class="sw ${s.on ? 'on' : ''}"><input type="checkbox" data-src="${esc(s.id)}" ${s.on ? 'checked' : ''}><i></i></span></label>`).join('')
              : '<div class="note">None yet.</div>');
          }).join('')}
          <div class="sub-h">Add a source</div>
          <div class="frm two nt-add">
            <label>Type<select class="na-type"><option value="github">GitHub app</option><option value="rss">RSS / Atom feed</option></select></label>
            <label>Name<input class="na-name" placeholder="e.g. Star Citizen"></label>
            <label class="span2">Link<input class="na-ref" placeholder="owner/repo or feed URL"></label>
            <label class="span2">Installed program name <small>(optional, to compare versions)</small><input class="na-match" placeholder="as shown in Windows Apps list"></label>
          </div>
          <div class="nt-addrow"><span class="muted-s na-msg"></span><button class="chip na-go">+ Add</button></div>`;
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
      <div class="sub-h">New versions <small class="muted-s">· ${pc.winget === 'ok' ? `${av.length} · checked ${ago(pc.wingetAt)}${ago(pc.wingetAt) === 'now' ? '' : ' ago'}` : 'from winget'}</small></div>
      ${wg}
      ${av.length ? `<div class="nt-avail">${av.map((a) => `
        <div class="nt-av"><div class="nt-main"><div class="nt-an">${esc(a.name)}</div>
          <div class="nt-ver">${a.have && a.have !== 'Unknown' ? `<b>${esc(a.have)}</b> → ` : ''}<b>${esc(a.avail)}</b>${upMsg[a.id] ? ` · ${esc(upMsg[a.id])}` : ''}</div></div>
          <label class="nt-autosw" title="The book installs new versions of this app by itself"><small>Automatic</small><span class="sw ${(pc.auto || {})[a.id] ? 'on' : ''}"><input type="checkbox" data-auto="${esc(a.id)}" ${(pc.auto || {})[a.id] ? 'checked' : ''}><i></i></span></label>
          <button class="chip nt-up" data-up="${esc(a.id)}" ${up.includes(a.id) ? 'disabled' : ''}>${up.includes(a.id) ? 'Updating…' : 'Update'}</button></div>`).join('')}</div>`
        : pc.winget === 'ok' ? `<div class="note">Everything winget knows is up to date.</div>` : ''}
      ${av.length > 1 ? `<div class="nt-checkrow nt-upall-row"><button class="gold-btn nt-upall" ${up.length ? 'disabled' : ''}>${up.length ? `Updating ${up.length}…` : `Update all (${av.length})`}</button><span class="muted-s">One after another, quietly</span></div>` : ''}`;
  }
  // a switch for every app winget can update: on = the book updates it by itself
  function autoPanel() {
    const pc = data.pc || {}, apps = pc.apps || [], auto = pc.auto || {}, fail = pc.autoFail || {}, up = pc.upgrading || [], av = pc.available || [];
    if (pc.windows === false || pc.winget === 'missing') return '';
    const on = apps.filter((a) => auto[a.id]).length;
    return `<div class="sub-h">Update automatically <small class="muted-s">· ${on} of ${apps.length} apps</small></div>
      <div class="nt-checkrow"><button class="chip nt-autoall" data-on="1" ${!apps.length || on === apps.length ? 'disabled' : ''}>All on</button><button class="chip nt-autoall" data-on="" ${on ? '' : 'disabled'}>All off</button>${autoMsg ? `<span class="neg">${esc(autoMsg)}</span>` : ''}</div>
      ${apps.length ? `<div class="nt-apps">${apps.map((a) => { const w = av.find((x) => x.id === a.id), f = auto[a.id] && fail[a.id];
        const say = up.includes(a.id) ? 'Updating now…' : f ? `<i class="neg">Couldn’t update: ${esc(f.msg || '')}</i>` : w ? `${esc(a.have)} → ${esc(w.avail)}` : a.have && a.have !== 'Unknown' ? esc(a.have) : '';
        return `<label class="nt-app" title="${esc(a.name)}${f ? ' — ' + esc(f.msg || '') : ''}"><span class="nt-ico sm" style="--c:${appOf(a.id, a.name).color}">${esc(a.name.slice(0, 1))}</span><span class="nt-an">${esc(a.name)}<small class="nt-say">${say || '&nbsp;'}</small></span>
          <span class="sw ${auto[a.id] ? 'on' : ''}"><input type="checkbox" data-auto="${esc(a.id)}" ${auto[a.id] ? 'checked' : ''}><i></i></span></label>`; }).join('')}</div>`
        : '<div class="note">The list comes with the first check.</div>'}
      <div class="note">When a switch is on, the book installs new versions of that app itself, while it runs (also from the tray) and not during a full-screen game. Messages tells you when it is done, without a sound. Some apps make Windows ask for permission first, and an app that is open may close while it updates.</div>`;
  }
  let autoMsg = '';
  async function setAuto(ids, on) {
    autoMsg = '';
    try { data.pc = (await api().auto(ids, on)) || data.pc; } catch (e) { autoMsg = String((e && e.message) || e); }
    renderAll();
  }
  // a link in a message: to the update or the patch notes it is about
  function goTo(tab, id) {
    pref.tab = tab; q = ''; if (tab === 'notes') notesSel = id; savePref();
    if (!L || !L.isConnected) return;
    const qi = L.querySelector('.nt-q'); if (qi) qi.value = '';
    renderAll();
    const c = id && L.querySelector(`.nt-feed [data-id="${CSS.escape(id)}"]`); if (c) { c.classList.add('found'); c.scrollIntoView({ block: 'center' }); }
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
  function renderAll() { drawn = Date.now(); clearTimeout(feedT); feedT = 0; renderLeft(); renderRight(); badge(); }
  // new messages: the page is drawn again at most once a minute while you look at it (the menu badge and pop-ups are at once);
  // opening the chapter, a tab or a click draws it straight away
  let drawn = 0, feedT = 0;
  function feedSoon() {
    if (!L || !L.isConnected) return;
    if (feedT) return;
    const wait = Math.max(0, drawn + 60e3 - Date.now());
    feedT = setTimeout(() => { feedT = 0; if (L && L.isConnected) keepScroll(renderAll); }, wait);
  }
  function keepScroll(fn) {
    const f = L && L.querySelector('.nt-feed'), sc = f ? f.scrollTop : 0;
    fn();
    const g = L && L.querySelector('.nt-feed'); if (g) g.scrollTop = sc;
  }
  async function upgradeAll() {
    for (const a of [...(data.pc.available || [])]) { if (L && !L.isConnected && !R.isConnected) break; await upgrade(a.id); }
  }

  /* ---------- mount ---------- */
  function mount(l, r) {
    L = l; R = r; drawn = Date.now();
    // the "5 min ago" times: once a minute while the chapter is open
    const mine = L;
    const minute = setInterval(() => {
      if (!mine.isConnected) return clearInterval(minute);
      if (!document.hidden && !feedT && Date.now() - drawn > 55e3) keepScroll(renderLeft), drawn = Date.now();
    }, 60e3);
    L.querySelectorAll('.nt-tabs .tool-tab').forEach((b) => (b.onclick = () => { pref.tab = b.dataset.t; savePref(); renderAll(); }));
    L.querySelector('.nt-readall').onclick = () => markAllRead(pref.tab);
    L.querySelector('.nt-clearall').onclick = (e) => { const b = e.currentTarget; if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Sure? Clear all'; return; } clearAll(pref.tab); };
    const qi = L.querySelector('.nt-q'); qi.value = q; qi.oninput = () => { q = qi.value; renderLeft(); };
    L.querySelector('.nt-feed').addEventListener('click', (e) => {
      const rd = e.target.closest('[data-read]'); if (rd) { e.stopPropagation(); return markRead(rd.dataset.read); }
      const go = e.target.closest('[data-go]');
      if (go) { const m = go.closest('.nt-card').dataset.id, id = go.dataset.gid, tab = go.dataset.go; if (m !== 'chat') markRead(m); return goTo(tab, id); }
      const o = e.target.closest('.nt-open'); if (o) api().openApp(o.dataset.open);
      const u = e.target.closest('.nt-up'); if (u && !u.disabled) return upgrade(u.dataset.up, u);
      const sn = e.target.closest('[data-notes]'); if (sn) { pref.tab = 'notes'; notesSel = sn.dataset.notes; savePref(); return renderAll(); }
      const nc = e.target.closest('[data-note]'); if (nc) { notesSel = nc.dataset.note; if (isNew({ id: notesSel, t: Infinity }, 'notes')) markRead(notesSel); else renderAll(); }
    });
    const box = R.querySelector('.nt-right');
    box.addEventListener('change', async (e) => {
      const t = e.target;
      if (t.dataset.app) { pref.apps[t.dataset.app] = t.checked; savePref(); return renderAll(); }
      if (t.dataset.auto) return setAuto([t.dataset.auto], t.checked);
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
      if (t.closest('.nt-upall') && !t.closest('.nt-upall').disabled) upgradeAll();
      const al = t.closest('.nt-autoall'); if (al && !al.disabled) return setAuto('all', !!al.dataset.on);
      if (t.closest('.nt-back')) { notesSel = ''; renderRight(); }
      if (t.closest('.nt-scan') && api().scanPc) {
        const b = t.closest('.nt-scan'); b.disabled = true; b.textContent = 'Scanning…';
        try { const r2 = await api().scanPc(); data.pc = r2.pc || data.pc; data.sources = r2.sources || data.sources; } catch {}
        renderAll();
      }
      if (t.closest('.nt-clear')) {
        const k = t.closest('.nt-clear').dataset.k;
        if (!t.classList.contains('armed')) { t.classList.add('armed'); t.textContent = 'Sure?'; return; }
        await api().clear(k); data[k] = []; clearAll(k);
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
    (loaded ? Promise.resolve() : init()).then(lookNow).catch(() => {});
  }
  // opening the chapter looks at everything again: the apps on this PC, their new versions, the patch notes and your sources
  let looked = 0;
  async function lookNow() {
    if (Date.now() - looked < 15000 || (data.status && data.status.checking)) return;
    looked = Date.now();
    data.status = { ...data.status, checking: true }; renderRight();
    try { Object.assign(data, await api().check()); const d = await api().list(); data.pc = d.pc || data.pc; data.msgs = d.msgs || data.msgs; setApps(d.apps); } catch {}
    data.status = { ...data.status, checking: false };
    badge(); if (L && L.isConnected) renderAll();
  }

  window.MenuNine = { left, right, mount };
})();
