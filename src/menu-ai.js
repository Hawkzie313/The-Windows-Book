/* =========================================================
   CHAPTER X — AI: ChatGPT, Copilot, Claude, Gemini and Grok
   Left page:  pick an AI, sign in, things you saved from them
   Right page: the AI itself, right inside the book — type there and the answer comes there.
   It is that AI's own website (free version, or your paid plan once you sign in), shown in a
   separate, locked-down view that sits exactly over the right page.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const size = (b) => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(2) + ' GB';
  const when = (t) => {
    const d = (Date.now() - t) / 864e5;
    if (d < 1 / 1440) return 'just now';
    if (d < 1 / 24) return Math.round(d * 1440) + ' min ago';
    if (d < 1) return Math.round(d * 24) + ' h ago';
    if (d < 2) return 'yesterday';
    return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };

  // what each one can make (free = on the free plan, paid = needs a paid plan for most use)
  const SERVICES = [
    { id: 'chatgpt', name: 'ChatGPT', by: 'OpenAI', mono: 'G', account: 'Chat works without an account',
      can: [['Chat', 'free'], ['Pictures', 'free', 'a few a day free'], ['Voice', 'free'], ['Video', 'paid', 'Sora, on paid plans']] },
    { id: 'copilot', name: 'Copilot', by: 'Microsoft', mono: 'Co', account: 'Chat works without an account',
      can: [['Chat', 'free'], ['Pictures', 'free'], ['Voice', 'free']] },
    { id: 'claude', name: 'Claude', by: 'Anthropic', mono: 'C', account: 'Needs a free account',
      can: [['Chat', 'free'], ['Voice', 'free'], ['Files & code', 'free']] },
    { id: 'gemini', name: 'Gemini', by: 'Google', mono: 'Ge', account: 'Chat works without an account',
      can: [['Chat', 'free'], ['Pictures', 'free'], ['Voice', 'free'], ['Music', 'free', 'free: 30-second tracks · paid: up to 3 minutes'], ['Video', 'paid', 'Veo, mostly on paid plans']] },
    { id: 'grok', name: 'Grok', by: 'xAI', mono: 'Gk', account: 'Needs a free account (xAI or X)',
      can: [['Chat', 'free'], ['Pictures', 'free', 'Grok Imagine, a few a day free'], ['Voice', 'free'], ['Video', 'paid', 'Grok Imagine video, mostly on paid plans']] }
  ];
  const KIND = { image: '🖼', audio: '🎵', video: '🎬', file: '📄' };

  /* ---------- demo data in a browser ---------- */
  const demo = (() => {
    const now = Date.now();
    let st = { open: [], folder: 'C:\\Users\\you\\Downloads\\The Windows Book AI', signedIn: true, signed: { chatgpt: true },
      files: [{ name: 'Lo-fi rain beat.mp3', bytes: 1153434, time: now - 6e5, kind: 'audio', opens: true },
        { name: 'castle at dusk.png', bytes: 2411724, time: now - 36e5 * 5, kind: 'image', opens: true }] };
    const j = () => JSON.parse(JSON.stringify(st));
    return {
      demo: true, state: async () => j(), open: async () => ({}), browser: async () => true, file: async () => true,
      view: async () => ({}), move: async () => {}, hide: async () => {},
      forget: async () => { st.signedIn = false; st.signed = {}; return { done: true }; }, onChanged: () => {},
      signout: async (id) => { st.signed = { ...st.signed, [id]: false }; return { signed: st.signed }; }
    };
  })();
  const api = () => (window.hawkzy && window.hawkzy.ai) || demo;

  let st = null, L = null, R = null, timer = null, msg = '', bad = false;
  let pick = localStorage.getItem('twb-ai-pick') || 'chatgpt';
  if (!SERVICES.some((s) => s.id === pick)) pick = 'chatgpt';
  let shown = null;   // { id, x, y, w, h } of what the app core is showing now
  let wantGo = null;  // a one-off action for the next update: home / signin / back / reload

  /* ---------- page HTML ---------- */
  function left() {
    return `
    <div class="planner ai">
      <div class="pl-head"><span class="chap-num">Chapter XI</span><h2 class="chap-title small">AI</h2></div>
      <p class="rm-lead">Pick an AI — it opens on the right page. It is <b>that AI’s own website</b>: free, or your paid plan once you sign in.</p>
      <div class="ai-grid"></div>
      <section class="pane grow">
        <div class="pane-head"><h3>Made with AI</h3><button class="chip ai-folder" title="Open Downloads\\The Windows Book AI">Open folder</button></div>
        <div class="pane-body ai-files"></div>
      </section>
      <div class="ai-signs"></div>
    </div>`;
  }
  function right() {
    return `
    <div class="planner ai">
      <section class="pane grow ai-pane">
        <div class="pane-head ai-bar"></div>
        <div class="ai-view"><div class="ai-wait"></div></div>
      </section>
    </div>`;
  }

  /* ---------- left page ---------- */
  let outArm = '';
  const signedTo = (id) => !!(st && st.signed && st.signed[id]);
  function renderCards() {
    const el = L && L.querySelector('.ai-grid'); if (!el) return;
    el.innerHTML = SERVICES.map((s) => `<div class="ai-card ${s.id === pick ? 'open' : ''}" data-id="${s.id}" tabindex="0" title="Show ${esc(s.name)} on the right page">
        <span class="ai-mono">${esc(s.mono)}</span>
        <div class="ai-mid">
          <div class="ai-name">${esc(s.name)}${s.id === pick ? '<span class="ai-live"><i></i>showing</span>' : ''}${signedTo(s.id) ? '<span class="ai-in" title="You are signed in to this AI in the book">✓ signed in</span>' : ''}<small>${esc(s.by)} · ${esc(s.account)}</small></div>
          <ul class="ai-can">${s.can.map(([what, plan, tip]) => `<li title="${esc(tip || '')}">${esc(what)}<i class="ai-tag ${plan}">${plan}</i></li>`).join('')}</ul>
        </div>
        <div class="ai-btns">
          ${signedTo(s.id)
            ? `<button class="chip ai-signout ${outArm === s.id ? 'armed' : ''}" data-id="${s.id}" title="Sign out of ${esc(s.name)} in the book">${outArm === s.id ? 'Sure? Sign out' : 'Sign out'}</button>`
            : `<button class="gold-btn sm ai-signin" data-id="${s.id}" title="Sign in to ${esc(s.name)} to use your own account and paid plan">Sign in</button>`}
          <button class="chip ai-web" data-id="${s.id}" title="Open ${esc(s.name)} in your own web browser instead">In browser</button>
        </div>
      </div>`).join('');
  }
  function renderFiles() {
    const el = L && L.querySelector('.ai-files'); if (!el || !st) return;
    const f = st.files || [];
    el.innerHTML = `<ul class="list ai-list">${f.length ? f.map((x) => `<li>
        <span class="ai-kind">${KIND[x.kind] || KIND.file}</span>
        <span class="txt">${esc(x.name)}<small>${size(x.bytes)} · ${when(x.time)}</small></span>
        ${x.opens ? `<button class="chip ai-f" data-how="open" data-name="${esc(x.name)}">Open</button>` : ''}
        <button class="chip ai-f" data-how="show" data-name="${esc(x.name)}" title="Show it in its folder">Show</button></li>`).join('')
      : '<li class="empty">Pictures, music and videos you download from the AIs land here</li>'}</ul>`;
  }
  function renderSigns() {
    const el = L && L.querySelector('.ai-signs'); if (!el || !st) return;
    el.innerHTML = `<div class="ai-row between"><span class="txt">Sign-ins are kept apart from the book.<small>Free limits change; each AI shows what your plan allows.</small></span>
      <button class="chip ai-forget" ${st.signedIn ? '' : 'disabled'}>${st.signedIn ? 'Sign out of all' : 'Signed out'}</button></div>
      <div class="rm-msg ${bad ? 'bad' : ''}" ${msg ? '' : 'hidden'}>${esc(msg)}</div>`;
  }

  /* ---------- right page: the toolbar over the AI ---------- */
  function renderBar() {
    const el = R && R.querySelector('.ai-bar'); if (!el) return;
    const s = SERVICES.find((x) => x.id === pick);
    el.innerHTML = `<span class="ai-tools">
        <button class="chip ai-go" data-go="back" title="Back">←</button>
        <button class="chip ai-go" data-go="reload" title="Reload">⟳</button>
        <button class="chip ai-go" data-go="home" title="Start a new chat">New chat</button>
        <button class="chip ai-pop" title="Open ${esc(s.name)} in its own window">Pop out</button>
      </span>`;
    const w = R.querySelector('.ai-wait');
    w.innerHTML = api().demo
      ? `<b>${esc(s.name)}</b> shows here in the app.<small>(This is the browser preview.)</small>`
      : `Opening <b>${esc(s.name)}</b>…<small>If nothing shows, press ⟳ or “In browser”.</small>`;
  }
  const render = () => { renderCards(); renderFiles(); renderSigns(); renderBar(); };
  const say = (m, isBad) => { msg = m || ''; bad = !!isBad; renderSigns(); };

  /* ---------- keep the AI exactly over the right page ---------- */
  function spot() {
    const box = R && R.isConnected && R.querySelector('.ai-view');
    if (!box || document.hidden) return null;
    const r = box.getBoundingClientRect();
    if (r.width < 60 || r.height < 60) return null;
    // something of the book's own on top (a menu, a dialog)? then step aside
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!hit || !box.contains(hit)) return null;
    const k = window.devicePixelRatio || 1;
    return { x: (r.left + 1) * k, y: (r.top + 1) * k, w: (r.width - 2) * k, h: (r.height - 2) * k };
  }
  let busy = false;
  async function sync() {
    if (busy || api().demo) return;
    const p = spot();
    busy = true;
    try {
      if (!p) {
        if (shown) { shown = null; await api().hide(); }
      } else if (!shown || shown.id !== pick || wantGo) {
        const go = wantGo; wantGo = null;
        await api().view(pick, p, go);
        shown = { id: pick, ...p };
      } else if (Math.abs(shown.x - p.x) + Math.abs(shown.y - p.y) + Math.abs(shown.w - p.w) + Math.abs(shown.h - p.h) > 1) {
        await api().move(p);
        shown = { id: pick, ...p };
      }
    } catch (e) { say(e.message || String(e), true); shown = null; }
    busy = false;
  }
  const hideNow = () => { if (shown) { shown = null; api().hide().catch(() => {}); } };

  async function refresh() {
    try { st = await api().state(); } catch { return; }
    if (!L || !L.isConnected) return;
    renderCards(); renderFiles(); renderSigns();
  }
  function choose(id, go) {
    if (id !== pick) { pick = id; localStorage.setItem('twb-ai-pick', pick); renderCards(); renderBar(); }
    if (go) wantGo = go;
    sync();
  }

  /* ---------- mount ---------- */
  function mount(l, r) {
    L = l; R = r; shown = null;
    L.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      const a = api();
      if (b && b.classList.contains('ai-signin')) return choose(b.dataset.id, 'signin');
      if (b && b.classList.contains('ai-signout')) {
        const id = b.dataset.id, name = (SERVICES.find((s) => s.id === id) || {}).name || id;
        if (outArm !== id) { outArm = id; renderCards(); return setTimeout(() => { if (outArm === id) { outArm = ''; renderCards(); } }, 3500); }
        outArm = ''; b.disabled = true; b.textContent = 'Signing out…';
        try { const r = await a.signout(id); if (r && r.signed) st = { ...st, signed: r.signed }; say(id === 'gemini' ? 'Signed out of Gemini (and Google in the book).' : `Signed out of ${name}.`); }
        catch (err) { say(err.message || String(err), true); }
        renderCards(); return;
      }
      if (b && b.classList.contains('ai-web')) return a.browser(b.dataset.id);
      if (b && b.classList.contains('ai-f')) return a.file(b.dataset.name, b.dataset.how);
      if (b && b.classList.contains('ai-folder')) return a.file('', 'show');
      if (b && b.classList.contains('ai-forget')) {
        if (!b.classList.contains('sure')) {
          b.classList.add('sure', 'armed'); b.textContent = 'Sure? All five';
          return setTimeout(() => renderSigns(), 3500);
        }
        b.disabled = true; b.textContent = 'Signing out…';
        shown = null;
        const res = await a.forget().catch(() => ({ done: false }));
        say(res.done ? 'Signed out of all five.' : 'Signed out — the rest is cleaned up next time the book starts.');
        refresh(); sync();
        return;
      }
      const card = e.target.closest('.ai-card');
      if (card && !b) choose(card.dataset.id);
    });
    L.addEventListener('keydown', (e) => { const c = e.target.closest('.ai-card'); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); choose(c.dataset.id); } });
    R.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('ai-go')) { wantGo = b.dataset.go; sync(); }
      else if (b.classList.contains('ai-pop')) { hideNow(); api().open(pick, '').catch((err) => say(err.message || String(err), true)); }
    });
    if (!window.__twbAiEvents) {
      window.__twbAiEvents = true;
      const a = api();
      a.onChanged && a.onChanged(() => refresh());
      // leaving the chapter: step aside at once, before the page turns
      document.addEventListener('click', (e) => { if (e.target.closest('#menu, .close-book, .sb-close')) hideNow(); }, true);
    }
    render();
    refresh();
    clearInterval(timer);
    timer = setInterval(() => {
      if (!L.isConnected) { clearInterval(timer); hideNow(); return; }
      sync();
    }, 150);
    let n = 0;
    const slow = setInterval(() => { if (!L.isConnected) return clearInterval(slow); if (++n % 40 === 0 && !document.hidden) refresh(); }, 250);
  }

  window.MenuAI = { left, right, mount };
})();
