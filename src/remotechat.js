/* =========================================================
   Remote chat — a tab in Notifications
   Left page:  your chats, and the PCs you paired in Remote
   Right page: the conversation (text, pictures, any file), or choosing who is in a new chat
   The work is done by the app core (src-tauri/src/chat.rs) over Remote's encrypted connection.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const size = (b) => { b = +b || 0; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1000 && i < 4) { b /= 1024; i++; } return (i < 2 ? Math.round(b) : b < 10 ? b.toFixed(2) : b < 100 ? b.toFixed(1) : Math.round(b)) + ' ' + u[i]; };
  const clock = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const day = (t) => { const d = new Date(t), n = new Date(), y = new Date(n - 864e5); return d.toDateString() === n.toDateString() ? 'Today' : d.toDateString() === y.toDateString() ? 'Yesterday' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); };
  const short = (t) => (new Date(t).toDateString() === new Date().toDateString() ? clock(t) : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
  const names = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]);

  /* ---------- a preview without the app core ---------- */
  const demo = (() => {
    const now = Date.now(), M = 6e4, me = { id: 'me', name: 'MY-PC' }, cb = {};
    const pcs = [{ id: 'b', name: 'LIVINGROOM-PC', on: true, known: true }, { id: 'c', name: 'WORK-LAPTOP', on: true, known: true }, { id: 'd', name: 'SERVER', on: false, known: true, note: 'off' }];
    const groups = [{ id: 'g1', name: 'Home', at: now - 9e6, members: [me, pcs[0], pcs[1]] }, { id: 'g2', name: 'SERVER', at: now - 9e7, members: [me, pcs[2]] }];
    let pic = '';
    try { const c = document.createElement('canvas'); c.width = 360; c.height = 220; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 360, 220); g.addColorStop(0, '#2b1055'); g.addColorStop(1, '#d4a640'); x.fillStyle = g; x.fillRect(0, 0, 360, 220); x.fillStyle = '#fff3'; for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(40 * i, 170 - i * 12, 34, 0, 7); x.fill(); } pic = c.toDataURL('image/jpeg', 0.8).split(',')[1]; } catch {}
    const msgs = { g1: [
      { id: '1', from: 'b', name: 'LIVINGROOM-PC', t: now - 80 * M, text: 'The film folder is ready to copy' },
      { id: '2', from: 'me', name: 'MY-PC', mine: true, t: now - 78 * M, text: 'Thanks! Here is the picture for the wall.', got: ['b', 'c'] },
      { id: '3', from: 'me', name: 'MY-PC', mine: true, t: now - 78 * M, text: '', got: ['b'], file: { n: 'wallpaper.jpg', s: 2.4e6, w: 2560, h: 1440, th: pic, here: true } },
      { id: '4', from: 'c', name: 'WORK-LAPTOP', t: now - 20 * M, text: '', file: { n: 'holiday-at-the-lake.jpg', s: 4.1e6, w: 4000, h: 2600, th: pic } },
      { id: '5', from: 'c', name: 'WORK-LAPTOP', t: now - 19 * M, text: '', file: { n: 'Backup of the accounts 2026.zip', s: 1.9e9 } },
      { id: '6', from: 'b', name: 'LIVINGROOM-PC', t: now - 4 * M, text: 'Got it. See https://github.com/Hawkzie313/The-Windows-Book for the new version.' }], g2: [] };
    return {
      state: async () => ({ me, enabled: true, hosting: true, pcs, groups: groups.map((g) => { const l = msgs[g.id] || [], k = l[l.length - 1]; return { ...g, t: k ? k.t : g.at, members: g.members.map((m) => ({ ...m, me: m.id === 'me', on: m.id === 'me' || pcs.find((p) => p.id === m.id).on })), last: k && { name: k.name, mine: k.mine, text: k.text || k.file.n, file: !!k.file }, in: l.filter((x) => !x.mine).map((x) => x.t) }; }).sort((a, b) => b.t - a.t) }),
      list: async (g) => JSON.parse(JSON.stringify(msgs[g] || [])), here: async () => {}, make: async (name, ids) => { const id = 'n' + Date.now(); groups.push({ id, name: name || pcs.filter((p) => ids.includes(p.id)).map((p) => p.name).join(', '), at: Date.now(), members: [me, ...pcs.filter((p) => ids.includes(p.id))] }); msgs[id] = []; return id; },
      leave: async (g) => { groups.splice(groups.findIndex((x) => x.id === g), 1); return true; },
      send: async (g, text, files) => { files.forEach((f) => msgs[g].push({ id: 'f' + Math.random(), from: 'me', name: me.name, mine: true, t: Date.now(), text: '', got: [], file: { n: f.split('\\').pop(), s: 5e5, here: true } })); if (text) msgs[g].push({ id: 'm' + Math.random(), from: 'me', name: me.name, mine: true, t: Date.now(), text, got: [] }); if (cb.msg) cb.msg({ g, mine: true }); },
      get: async (g, id) => { const m = msgs[g].find((x) => x.id === id); let n = 0; const t = setInterval(() => { n += 0.1; m.file.run = n * m.file.s; if (n >= 1) { clearInterval(t); delete m.file.run; m.file.here = true; } cb.file({ g, id, state: n >= 1 ? 'done' : 'get', have: n * m.file.s, size: m.file.s }); }, 300); },
      stop: async () => {}, open: async () => {}, pick: async () => [{ path: 'C:\\notes.pdf', n: 'notes.pdf', s: 3e5, th: '' }], paste: async () => ({ path: 'C:\\picture.png', n: 'picture.png', s: 3e5, th: pic }),
      onState: () => {}, onMsg: (f) => { cb.msg = f; }, onNew: () => {}, onGot: () => {}, onFile: (f) => { cb.file = f; }, onDrop: () => {}
    };
  })();
  const api = () => (window.hawkzy && window.hawkzy.chat) || demo;

  let st = null, L = null, R = null, sel = load('twb-chat-sel', ''), mode = 'talk', seen = load('twb-chat-seen', {}), onCount = () => {};
  let list = [], listOf = '', pick = { ids: new Set(), name: '' }, armed = '', note = '', bad = false, busy = false;
  const drafts = {};                                   // what you were writing, per chat: { text, files: [] }
  const draft = (g) => drafts[g] || (drafts[g] = { text: '', files: [] });
  const why = {};                                      // message id → why its download stopped
  const errT = (e) => String((e && e.message) || e);
  const cur = () => st && st.groups.find((g) => g.id === sel);
  const unreadOf = (g) => (g.in || []).filter((t) => t > (seen[g.id] || 0)).length;
  const unread = () => (st ? st.groups.reduce((a, g) => a + unreadOf(g), 0) : 0);
  const visible = () => !!(R && R.isConnected && R.querySelector('.rc') && !document.hidden);
  const talking = () => visible() && mode === 'talk' && !!cur();
  function say(t, b) { note = t || ''; bad = !!b; const e = R && R.querySelector('.rc-msg'); if (e) { e.textContent = note; e.hidden = !note; e.classList.toggle('bad', bad); } }
  function markSeen() { const g = cur(); if (!g || !talking() || !document.hasFocus()) return; const t = Math.max(0, ...(g.in || [])); if (t > (seen[g.id] || 0)) { seen[g.id] = t; Object.keys(seen).forEach((k) => { if (!st.groups.some((x) => x.id === k)) delete seen[k]; }); save('twb-chat-seen', seen); paintLeft(); onCount(); } }

  /* ---------- left: chats and PCs ---------- */
  const dot = (on) => `<i class="rc-dot ${on ? 'on' : ''}"></i>`;
  const PCI = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="1.500"/><path d="M9 20h6M12 16v4"/></svg>';
  const GRP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H11l-4 3.500V16H4z"/><path d="M8 9h8M8 12h5"/></svg>';
  function paintLeft() {
    if (!L || !L.isConnected) return;
    if (!st) { L.innerHTML = '<p class="muted-s">Loading…</p>'; return; }
    const top = (L.querySelector('.pane-body') || {}).scrollTop || 0;
    const others = (g) => g.members.filter((m) => !m.me);
    const state = (p) => (p.on ? 'Connected' : p.note && p.note !== 'off' ? p.note : p.known ? 'Off, or its book is closed' : st.hosting ? 'Connects by itself when its book is open' : 'Turn on “Allow connections” in Remote, so it can reach this PC');
    L.innerHTML = `<section class="pane grow"><div class="pane-head"><h3>Your chats</h3><button class="chip rc-new" ${st.pcs.length ? '' : 'disabled'}>+ New chat</button></div><div class="pane-body">
      ${st.enabled ? '' : '<div class="rc-off"><span>Remote chat is switched off on this PC.</span><button class="gold-btn sm rc-on">Turn on</button></div>'}
      <div class="rc-chats">${st.groups.map((g) => { const n = unreadOf(g), on = others(g).filter((m) => m.on).length; return `<button class="rc-chat ${g.id === sel && mode === 'talk' ? 'on' : ''}" data-g="${esc(g.id)}"><span class="rc-av">${others(g).length > 1 ? GRP : PCI}${dot(on)}</span>
        <span class="rc-c1"><b>${esc(g.name)}</b><small>${g.last ? `${g.last.mine ? 'You' : esc(g.last.name)}: ${g.last.file ? '📎 ' : ''}${esc(g.last.text)}` : others(g).length ? esc(names(others(g).map((m) => m.name))) : 'Everyone else left'}</small></span>
        <span class="rc-c2"><small>${short(g.t)}</small>${n ? `<i class="rc-n">${n > 99 ? '99+' : n}</i>` : ''}</span></button>`; }).join('')
        || `<div class="note">${st.pcs.length ? 'No chats yet. Press “New chat” and choose which of your paired PCs are in it.' : 'A chat is between PCs that are paired. Pair one in Remote first: turn on “Allow connections” there on one PC, and type its code on the other.'}</div>`}</div>
      <div class="sub-h">Paired PCs</div>
      <ul class="list rc-pcs">${st.pcs.map((p) => `<li>${dot(p.on)}<span class="txt">${esc(p.name)}<small>${esc(state(p))}</small></span><button class="chip" data-with="${esc(p.id)}">Chat</button></li>`).join('') || '<li class="empty">None yet</li>'}</ul>
      <button class="chip rc-remote">Pair a PC in Remote ›</button></div></section>`;
    L.querySelector('.pane-body').scrollTop = top;
  }

  /* ---------- right ---------- */
  function paintRight() {
    if (!R || !R.isConnected) return;
    if (!st) { R.innerHTML = '<div class="rc"></div>'; return; }
    if (mode === 'new') return paintNew();
    const g = cur();
    if (!g) { listOf = ''; R.innerHTML = `<div class="rc"><section class="pane grow"><div class="pane-head"><h3>Remote chat</h3></div><div class="pane-body rc-hint"><span class="rc-big">${GRP}</span><p>Write, and send pictures or any other file, between your own PCs. It goes straight from PC to PC, encrypted, and nothing is kept on the internet.</p>${st.pcs.length ? '<button class="gold-btn rc-new">New chat</button>' : ''}</div></section></div>`; return; }
    R.innerHTML = `<div class="rc"><section class="pane grow"><div class="pane-head"><h3 title="${esc(g.name)}">${esc(g.name)}</h3><button class="chip rc-leave"></button></div><div class="rc-who"></div>
      <div class="pane-body rc-body" tabindex="0" aria-label="Messages" aria-live="polite"></div>
      <p class="rc-msg" hidden></p><div class="rc-tray" hidden></div>
      <div class="rc-foot"><button class="tor-ic rc-clip" title="Choose files to send — or drop them here" aria-label="Choose files to send"><svg viewBox="0 0 16 16"><path d="M12.500 7.200l-5 5a2.900 2.900 0 0 1-4.100-4.100l5.300-5.300a1.900 1.900 0 0 1 2.700 2.700l-5.200 5.200a.9.9 0 0 1-1.300-1.300l4.700-4.700"/></svg></button>
        <textarea class="rc-in" rows="1" maxlength="8000" placeholder="Write a message…" aria-label="Write a message"></textarea><button class="gold-btn sm rc-send">Send</button></div></section></div>`;
    // stays at the newest message, also when a picture or the text box changes the height, unless you scrolled up
    const b = R.querySelector('.rc-body'); b._low = true;
    b.addEventListener('scroll', () => { if (b.clientHeight === b._h) b._low = b.scrollHeight - b.scrollTop - b.clientHeight < 60; }, { passive: true });
    b.addEventListener('load', () => { if (b._low) b.scrollTop = b.scrollHeight; }, true);
    new ResizeObserver(() => { b._h = b.clientHeight; if (b._low) b.scrollTop = b.scrollHeight; }).observe(b);
    listOf = ''; const i = R.querySelector('.rc-in'); i.value = draft(sel).text; grow(i);
    say(note, bad); paintWho(); paintTray(); fetchList();
  }
  function paintWho() {
    const g = cur(), w = R && R.querySelector('.rc-who'); if (!g || !w) return;
    const o = g.members.filter((m) => !m.me);
    w.innerHTML = o.length ? o.map((m) => `<span title="${m.on ? 'Connected' : 'Not connected now: gets everything later'}">${dot(m.on)}${esc(m.name)}</span>`).join('') : '<span>Everyone else left this chat</span>';
    const b = R.querySelector('.rc-leave'); b.textContent = armed === 'leave' ? 'Leave and delete it here?' : 'Leave'; b.classList.toggle('armed', armed === 'leave');
  }
  function paintNew() {
    R.innerHTML = `<div class="rc"><section class="pane grow"><div class="pane-head"><h3>New chat</h3></div><div class="pane-body"><div class="sub-h">Who is in it</div>
      <ul class="list rc-pick">${st.pcs.map((p) => `<li><label><input type="checkbox" data-pc="${esc(p.id)}" ${pick.ids.has(p.id) ? 'checked' : ''}>${dot(p.on)}<span class="txt">${esc(p.name)}<small>${p.on ? 'Connected' : 'Not connected now: it gets the chat later'}</small></span></label></li>`).join('')}</ul>
      <div class="sub-h">Name <small class="muted-s">(optional)</small></div><input class="rc-name" maxlength="60" spellcheck="false" placeholder="Home, Work, Game night…" value="${esc(pick.name)}" aria-label="Name of the chat">
      <p class="muted-s rc-exp">The chat shows up by itself on the PCs you choose. Two of them don’t have to be paired with each other: this PC passes it on while it is on.</p>
      <p class="rc-msg" hidden></p></div><div class="rc-foot"><button class="gold-btn rc-make" ${pick.ids.size ? '' : 'disabled'}>${pick.ids.size ? `Confirm · ${pick.ids.size} ${pick.ids.size === 1 ? 'PC' : 'PCs'}` : 'Choose at least one PC'}</button><button class="chip rc-back">Cancel</button></div></section></div>`;
    say(note, bad);
  }

  /* ---------- the messages ---------- */
  const linked = (t) => esc(t).replace(/https?:\/\/[^\s<>"']+[^\s<>"'.,!?:;)]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  function fileHtml(m) {
    const f = m.file, pct = f.run != null && f.s ? Math.min(100, f.run / f.s * 100) : 0, ext = (f.n.match(/\.([^.]{1,5})$/) || ['', ''])[1].toUpperCase();
    const btn = f.run != null ? `<button class="chip" data-cancel>Cancel</button>` : f.here ? `<button class="chip" data-show title="Show it in its folder">Folder</button>${f.prog ? '' : '<button class="chip" data-open>Open</button>'}` : m.mine ? '<small class="bad">Moved or removed here</small>' : '<button class="gold-btn sm" data-get>Download</button>';
    return `<div class="rc-file ${f.th ? 'pic' : ''}">${f.th ? `<button class="rc-pic" ${f.here ? 'data-open' : 'data-get'} title="${f.here ? 'Open' : 'Download'} ${esc(f.n)}"><img src="data:image/jpeg;base64,${f.th}" alt="${esc(f.n)}" ${f.w && f.h ? `style="aspect-ratio:${f.w}/${f.h}"` : ''}></button>` : `<span class="rc-ext">${esc(ext || 'FILE')}</span>`}
      <span class="rc-fn"><b title="${esc(f.n)}">${esc(f.n)}</b><small class="rc-fs">${f.run != null ? `${size(f.run)} of ${size(f.s)}` : size(f.s)}${f.w ? ` · ${f.w}×${f.h}` : ''}${f.prog ? ' · program' : ''}</small></span><span class="rc-fb">${btn}</span>
      ${f.run != null ? `<span class="rc-bar"><i style="width:${pct}%"></i></span>` : ''}${why[m.id] ? `<small class="bad rc-why">${esc(why[m.id])}</small>` : ''}</div>`;
  }
  function tick(m) {
    const g = cur(); if (!m.mine || !g) return '';
    const o = g.members.filter((x) => !x.me), no = o.filter((x) => !(m.got || []).includes(x.id));
    return !o.length ? '' : !no.length ? ' · ✓ received' : ` · waiting for ${esc(names(no.map((x) => x.name)))}`;
  }
  function paintList() {
    const b = R && R.querySelector('.rc-body'); if (!b || listOf !== sel) return;
    const first = !b.childElementCount, low = first || b._low;
    if (!list.length) { b.innerHTML = '<p class="muted-s rc-none">Nothing here yet. Write something, paste a picture or drop a file.</p>'; return; }
    const none = b.querySelector('.rc-none'); if (none) none.remove();
    // only what changed is drawn again, so pictures don't flicker and a selection stays
    const have = new Map([...b.children].map((e) => [e.dataset.k, e])); let at = b.firstChild, dy = '', from = '', last = 0;
    const put = (k, sig, cls, html) => { let e = have.get(k); if (e) have.delete(k); else { e = document.createElement('div'); e.dataset.k = k; } if (e._sig !== sig) { e._sig = sig; e.className = cls; e.innerHTML = html; } if (e === at) at = at.nextSibling; else b.insertBefore(e, at); };
    list.forEach((m) => {
      const d = day(m.t); if (d !== dy) { put('d' + d, d, 'rc-day', `<span>${esc(d)}</span>`); dy = d; from = ''; }
      const head = from !== m.from || m.t - last > 6e5; from = m.from; last = m.t;
      const t = tick(m), sig = JSON.stringify([head, t, m.text, m.file && { ...m.file, run: m.file.run != null, th: !!m.file.th }, why[m.id]]);
      put(m.id, sig, `rc-m ${m.mine ? 'mine' : ''} ${head ? 'head' : ''}`, `${head && !m.mine ? `<small class="rc-from">${esc(m.name)}</small>` : ''}<div class="rc-bub">${m.text ? `<div class="rc-text">${linked(m.text)}</div>` : ''}${m.file ? fileHtml(m) : ''}</div><small class="rc-t">${clock(m.t)}${t}</small>`);
    });
    have.forEach((e) => e.remove());
    if (low) b.scrollTop = b.scrollHeight;
  }
  async function fetchList() {
    const g = sel; if (!g || mode !== 'talk' || !R || !R.isConnected || !R.querySelector('.rc-body')) return;   // (also behind another window: it is complete when you come back)
    let l; try { l = await api().list(g); } catch { return; }
    if (g !== sel || mode !== 'talk') return;
    list = l; listOf = g; paintList(); markSeen();
  }
  function paintTray() {
    const t = R && R.querySelector('.rc-tray'); if (!t) return;
    const f = draft(sel).files; t.hidden = !f.length;
    t.innerHTML = f.map((x, i) => `<span class="rc-att ${x.dir ? 'bad' : ''}">${x.th ? `<img src="data:image/jpeg;base64,${x.th}" alt="">` : ''}<span><b title="${esc(x.n)}">${esc(x.n)}</b><small>${x.dir ? 'A folder: zip it first' : size(x.s)}</small></span><button data-drop="${i}" aria-label="Take ${esc(x.n)} away">×</button></span>`).join('');
  }
  function attach(l) { if (!sel || !l || !l.length) return; const f = draft(sel).files; l.forEach((x) => { if (f.length < 30 && !f.some((y) => y.path === x.path)) f.push(x); }); paintTray(); const i = R.querySelector('.rc-in'); if (i) i.focus(); }
  const grow = (i) => { i.style.height = 'auto'; i.style.height = Math.min(140, i.scrollHeight + 2) + 'px'; };
  async function send() {
    const d = draft(sel), i = R.querySelector('.rc-in'), g = sel; if (busy || !i) return;
    const text = i.value.trim(), files = d.files.filter((f) => !f.dir).map((f) => f.path);
    if (!text && !files.length) return i.focus();
    busy = true; const b = R.querySelector('.rc-send'); b.disabled = true;
    try { await api().send(g, text, files); drafts[g] = { text: '', files: [] }; say(''); if (sel === g) { const n = R.querySelector('.rc-in'); if (n) { n.value = ''; grow(n); } paintTray(); } await fetchList(); const y = R.querySelector('.rc-body'); if (y) y.scrollTop = y.scrollHeight; }
    catch (e) { say(errT(e), true); }
    busy = false; const c = R.querySelector('.rc-send'); if (c) c.disabled = false; const n = R.querySelector('.rc-in'); if (n) n.focus();
  }

  /* ---------- what you press ---------- */
  function go(g) { sel = g; save('twb-chat-sel', g); mode = 'talk'; armed = ''; note = ''; paintLeft(); paintRight(); api().here(true); const i = R.querySelector('.rc-in'); if (i) i.focus(); }
  async function make() { try { const id = await api().make(pick.name, [...pick.ids]); pick = { ids: new Set(), name: '' }; await refresh(); go(id); } catch (e) { say(errT(e), true); } }
  function startNew(ids) { mode = 'new'; note = ''; pick = { ids: new Set(ids || []), name: '' }; paintLeft(); paintRight(); api().here(false); }
  async function click(e) {
    const t = e.target, on = (c) => t.closest(c);
    if (on('.rc-new')) return startNew();
    const g = on('[data-g]'); if (g) return go(g.dataset.g);
    const w = on('[data-with]');
    if (w) { const id = w.dataset.with, old = st.groups.find((x) => x.members.length === 2 && x.members.some((m) => m.id === id)); return old ? go(old.id) : startNew([id]); }
    if (on('.rc-remote')) return window.HawkzyGo && window.HawkzyGo((window.HawkzyMenus || []).findIndex((m) => m.name === 'Remote'));
    if (on('.rc-on')) { try { await window.hawkzy.remote.hostSet({ chat: true }); } catch {} return refresh(); }
    if (on('.rc-make')) return make();
    if (on('.rc-back')) { mode = 'talk'; paintLeft(); return paintRight(); }
    if (on('.rc-send')) return send();
    if (on('.rc-clip')) { try { attach(await api().pick()); } catch (x) { say(errT(x), true); } return; }
    const d = on('[data-drop]'); if (d) { draft(sel).files.splice(+d.dataset.drop, 1); return paintTray(); }
    if (on('.rc-leave')) { if (armed !== 'leave') { armed = 'leave'; paintWho(); return setTimeout(() => { armed = ''; paintWho(); }, 4000); } armed = ''; const x = sel; sel = ''; delete drafts[x]; try { await api().leave(x); } catch {} return refresh().then(paintRight); }
    const m = on('.rc-m'); if (!m) return;
    const id = m.dataset.k, x = list.find((y) => y.id === id); if (!x || !x.file) return;
    try {
      if (on('[data-get]') && x.file.run == null) { delete why[id]; x.file.run = 0; paintList(); await api().get(sel, id); }
      else if (on('[data-cancel]')) await api().stop(id);
      else if (on('[data-open]')) await api().open(sel, id, false);
      else if (on('[data-show]')) await api().open(sel, id, true);
    } catch (err) { why[id] = errT(err); delete x.file.run; paintList(); fetchList(); }
  }
  function wire(el) {
    if (el._rc) return; el._rc = true;
    el.addEventListener('click', click);
    el.addEventListener('input', (e) => {
      const t = e.target;
      if (t.classList.contains('rc-in')) { draft(sel).text = t.value; grow(t); }
      if (t.classList.contains('rc-name')) pick.name = t.value;
    });
    el.addEventListener('change', (e) => { const p = e.target.dataset.pc; if (p) { if (e.target.checked) pick.ids.add(p); else pick.ids.delete(p); paintNew(); const c = R.querySelector(`[data-pc="${CSS.escape(p)}"]`); if (c) c.focus(); } });
    el.addEventListener('keydown', (e) => {
      if (!e.target.matches('textarea, input')) return;
      e.stopPropagation();
      if (e.key === 'Enter' && e.target.classList.contains('rc-in') && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
      if (e.key === 'Enter' && e.target.classList.contains('rc-name') && pick.ids.size) make();
    });
    el.addEventListener('paste', (e) => {
      if (!e.target.classList.contains('rc-in')) return;
      const f = [...((e.clipboardData || {}).files || [])].find((x) => /^image\//.test(x.type)); if (!f) return;
      e.preventDefault();
      if (f.size > 17e6) return say('That picture is too big to paste: save it and choose the file', true);
      const r = new FileReader(); r.onload = async () => { try { attach([await api().paste(String(r.result).split(',')[1])]); } catch (x) { say(errT(x), true); } }; r.readAsDataURL(f);
    });
  }
  async function refresh() { try { st = await api().state(); } catch { return; } if (sel && !cur()) sel = ''; paintLeft(); if (R && R.isConnected && R.querySelector('.rc')) { if (mode === 'talk' && cur() && R.querySelector('.rc-body')) { paintWho(); paintList(); } else if (mode !== 'new') paintRight(); } onCount(); markSeen(); }
  let soonT = 0; const soon = () => { clearTimeout(soonT); soonT = setTimeout(refresh, 120); };

  /** draw the chat in these two boxes (Notifications calls it again and again: what is there stays) */
  function show(l, r) {
    const fresh = L !== l || R !== r || !r.querySelector('.rc');
    L = l; R = r; wire(l); wire(r);
    if (fresh) { paintLeft(); paintRight(); beat(); refresh().then(() => { if (!sel && mode === 'talk' && st && st.groups.length) go(st.groups[0].id); }); }
  }
  // the app core connects faster, and takes dropped files for the chat, while this page is really open
  function beat() { if (visible()) { api().here(talking()).catch?.(() => {}); } }
  setInterval(() => { if (visible()) { beat(); markSeen(); } }, 6000);
  window.addEventListener('focus', () => { if (visible()) { beat(); markSeen(); } });
  document.addEventListener('click', () => setTimeout(() => { if (L && !visible() && L._was) { L._was = false; api().here(false); } else if (L) L._was = visible(); }, 400), true);   // another page: drops are not for the chat any more

  function toast(title, small, text, g) {
    const box = document.getElementById('app'); if (!box || load('hawkzy-ntf', {}).popup === false) return;
    let wrap = box.querySelector('.hz-toasts'); if (!wrap) { wrap = document.createElement('div'); wrap.className = 'hz-toasts'; box.appendChild(wrap); }
    const el = document.createElement('div'); el.className = 'hz-toast';
    el.innerHTML = `<span class="nt-ico rc-tico" style="--c:#8f6bff">${GRP}</span><div><small>${esc(small)}</small><b>${esc(title)}</b><span>${esc(text)}</span></div>`;
    el.onclick = () => { el.remove(); sel = g; mode = 'talk'; save('twb-chat-sel', g); if (window.TwbChat.open) window.TwbChat.open(); };
    wrap.appendChild(el); setTimeout(() => el.classList.add('out'), 7000); setTimeout(() => el.remove(), 7600);
  }
  const a = api();
  a.onState(soon);
  a.onNew((p) => { soon(); if (!window.hawkzy.second) toast(p.name, 'New remote chat', `${p.by} made this chat`, p.g); });
  a.onMsg((p) => {
    soon(); if (p.g === sel) fetchList();
    if (p.mine || p.old || window.hawkzy.second) return;
    if (!(talking() && p.g === sel && document.hasFocus())) toast(p.name, p.group || 'Remote chat', (p.file ? '📎 ' : '') + p.text, p.g);
    if (window.HawkzyFx && window.HawkzyFx.chime) window.HawkzyFx.chime();
  });
  a.onGot((p) => { if (p.g === listOf) { const m = list.find((x) => x.id === p.id); if (m) { m.got = [...(m.got || []), p.who]; paintList(); } } });
  a.onFile((p) => {
    if (p.g !== listOf) return; const m = list.find((x) => x.id === p.id); if (!m || !m.file) return;
    if (p.state === 'get') { const was = m.file.run != null; m.file.run = p.have; const e = was && R && R.querySelector(`[data-k="${CSS.escape(p.id)}"]`), i = e && e.querySelector('.rc-bar i'); if (i) { i.style.width = (p.size ? p.have / p.size * 100 : 0) + '%'; e.querySelector('.rc-fs').textContent = `${size(p.have)} of ${size(p.size)}`; } else paintList(); return; }
    delete m.file.run; if (p.state === 'done') m.file.here = true; if (p.why) why[p.id] = p.why; paintList(); if (p.state === 'done') fetchList();
  });
  a.onDrop((l) => { if (talking()) attach(l); });
  setTimeout(refresh, 1500);

  window.TwbChat = { show, unread, count: (f) => { onCount = f; }, open: null };
})();
