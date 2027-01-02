/* =========================================================
   The sites inside the book: the SoMe chapter, and Media › Video › Streaming (media.js)
   Left page:  the platforms, and the choices for the one you picked
   Right page: the platform's own page (a view of its own that lies above the book, see sites.rs)
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const H = window.hawkzy || {}, live = !!H.sites, errT = (e) => String((e && e.message) || e);
  const A = live ? H.sites : { view: async () => {}, move: async () => {}, hide: async () => {}, close: async () => {}, forget: async () => {}, browser: async () => {}, state: async () => ({ on: ['discord'], used: ['discord', 'youtube'] }) };
  const word = (t, size, more = '') => `<svg viewBox="0 0 64 24" aria-hidden="true"><text x="32" y="17" text-anchor="middle" font-family="'Segoe UI Variable Display','Segoe UI',sans-serif" font-weight="800" font-size="${size}" fill="currentColor" ${more}>${t}</text></svg>`;
  const path = (d, more = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${d}"/>${more}</svg>`;
  /* the names and logos belong to their owners; they stand here to show which site opens */
  const LOGO = {
    netflix: path('M5.398 0v.006c3.028 8.556 5.37 15.175 8.348 23.596 2.344.058 4.85.398 4.854.398-2.8-7.924-5.923-16.747-8.487-24zm8.489 0v9.63L18.6 22.951c-.043-7.86-.004-15.913.002-22.95zM5.398 1.05V24c1.873-.225 2.81-.312 4.715-.398v-9.22z'),
    prime: `<svg viewBox="0 0 64 24" aria-hidden="true"><text x="32" y="11" text-anchor="middle" font-family="'Segoe UI',sans-serif" font-weight="700" font-size="11.500" fill="currentColor">prime video</text><path d="M14 15.500c10 6 26 6 35 .5M44.500 15l5-.2-1 4.600" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    hbomax: word('HBO Max', 14), hulu: word('hulu', 21, 'letter-spacing="-.5"'), disney: word('Disney+', 16, 'font-style="italic"'), discovery: word('discovery+', 11.5),
    twitch: path('M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z'),
    youtube: path('M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z'),
    facebook: path('M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z'),
    instagram: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.200"><rect x="2" y="2" width="20" height="20" rx="5.800"/><circle cx="12" cy="12" r="4.600"/><circle cx="17.700" cy="6.300" r="1.300" fill="currentColor" stroke="none"/></svg>',
    x: path('M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z'),
    tiktok: path('M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z'),
    snapchat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="rgba(0,0,0,.75)" stroke-width="1.100" stroke-linejoin="round" d="M12 1.800c3.500 0 5.500 2.500 5.500 5.700v2.300c.6.200 1.200 0 1.700-.1.600-.1 1 .6.600 1.100-.5.600-1.500.9-2 1.400.7 2.400 2.300 3.700 4.300 4.300.5.200.5.800.1 1-.8.500-1.800.6-2.500.9-.2.400-.2 1-.7 1.200-.7.200-1.800-.2-2.900.1-1.300.4-2.100 2.100-4.100 2.100s-2.800-1.700-4.100-2.100c-1.100-.3-2.200.1-2.900-.1-.5-.2-.5-.8-.7-1.200-.7-.3-1.700-.4-2.500-.9-.4-.2-.4-.8.100-1 2-.6 3.600-1.900 4.300-4.300-.5-.5-1.500-.8-2-1.400-.4-.5 0-1.200.6-1.100.5.100 1.100.3 1.700.1V7.500C6.500 4.300 8.500 1.800 12 1.800z"/></svg>',
    discord: path('M20.317 4.370a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.211.375-.445.865-.608 1.250-1.845-.276-3.680-.276-5.487 0-.164-.393-.406-.874-.618-1.250a.077.077 0 0 0-.079-.037 19.736 19.736 0 0 0-4.885 1.515.070.070 0 0 0-.032.028C.533 9.046-.319 13.580.099 18.058a.082.082 0 0 0 .031.056c2.053 1.508 4.041 2.423 5.993 3.029a.078.078 0 0 0 .084-.028c.462-.630.873-1.295 1.226-1.994a.076.076 0 0 0-.042-.106c-.653-.248-1.274-.550-1.872-.892a.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.011c3.928 1.793 8.180 1.793 12.061 0a.074.074 0 0 1 .079.010c.120.099.246.198.373.292a.077.077 0 0 1-.007.128 12.299 12.299 0 0 1-1.873.891.077.077 0 0 0-.041.107c.360.698.772 1.363 1.225 1.993a.076.076 0 0 0 .084.029c1.961-.607 3.950-1.522 6.002-3.029a.077.077 0 0 0 .031-.055c.500-5.177-.838-9.674-3.549-13.660a.061.061 0 0 0-.031-.029zM8.020 15.331c-1.183 0-2.157-1.086-2.157-2.419s.956-2.419 2.157-2.419c1.211 0 2.176 1.095 2.157 2.419 0 1.333-.956 2.419-2.157 2.419zm7.975 0c-1.183 0-2.157-1.086-2.157-2.419s.955-2.419 2.157-2.419c1.211 0 2.176 1.095 2.157 2.419 0 1.333-.946 2.419-2.157 2.419z')
  };
  // id: [name, tile, ink]
  const S = { netflix: ['Netflix', '#0b0b0b', '#e50914'], prime: ['Prime Video', '#0f79d0', '#fff'], hbomax: ['HBO Max', 'linear-gradient(135deg,#2a1ad8,#0a0a2c)', '#fff'], hulu: ['Hulu', '#0b1a18', '#1ce783'], disney: ['Disney+', 'linear-gradient(135deg,#113ccf,#07133f)', '#fff'],
    discovery: ['Discovery+', 'linear-gradient(135deg,#2175d9,#111b3a)', '#fff'], twitch: ['Twitch', '#9146ff', '#fff'], youtube: ['YouTube', '#fff', '#ff0000'],
    facebook: ['Facebook', '#fff', '#0866ff'], instagram: ['Instagram', 'linear-gradient(45deg,#feda75,#fa7e1e 25%,#d62976 50%,#962fbf 75%,#4f5bd5)', '#fff'], x: ['X', '#000', '#fff'], tiktok: ['TikTok', '#010101', '#fff'], snapchat: ['Snapchat', '#fffc00', '#fff'], discord: ['Discord', '#5865f2', '#fff'] };
  const logo = (id) => `<span class="st-logo" style="background:${S[id][1]};color:${S[id][2]}">${LOGO[id]}</span>`;
  const I = { back: '<path d="M14.500 5.500L8 12l6.500 6.500"/>', again: '<path d="M19 12a7 7 0 1 1-2.200-5.100M19.300 4v4h-4"/>', home: '<path d="M4 11.500L12 5l8 6.500M6.500 10v9h11v-9"/>', out: '<path d="M10 5.500H6A1.500 1.500 0 0 0 4.500 7v11A1.500 1.500 0 0 0 6 19.500h11a1.500 1.500 0 0 0 1.500-1.500v-4M13.500 4.500h6v6M19 5l-8 8"/>', big: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', small: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>' };
  const ic = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

  /* ---------- the theme's colours, for "Book colours" ---------- */
  function lookOf(themed) {
    const cs = getComputedStyle(document.documentElement), dark = document.documentElement.dataset.twbMode !== 'light';
    if (!themed) return { dark, themed: false };
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const g = (n) => { c.fillStyle = '#000'; c.fillStyle = cs.getPropertyValue(n).trim() || '#000'; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); }, mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
    const k = g('--black'), n = g('--night'), p = g('--plum'), u = g('--purple');
    return { dark, themed: true, ramp: [mix(k, n, .7), mix(n, p, .4), p, mix(p, u, .5), u, g('--purple-hi')], muted: g('--muted'), white: dark ? g('--text') : n, gold: [g('--gold-lo'), g('--gold'), g('--gold-hi')] };
  }

  /* ---------- one set of platforms on two pages ---------- */
  const counts = {}; let onRun = new Set(), all = [];
  function panel({ key, ids, keep = [], colours = false, badge = '', lead }) {
    const own = load('twb-st-' + key, {}); let cur = ids.includes(own.cur) ? own.cur : '', L = null, R = null, shown = null, busy = false, go = null, wide = null, full = false, timer = 0, ask = 0, loading = false, stop = '';
    const opt = (id, k) => ((own.opt || {})[id] || {})[k] ?? (k === 'keep' ? keep.includes(id) : colours);
    const put = () => save('twb-st-' + key, { cur, opt: own.opt });
    const say = (t, bad) => { const e = L && L.querySelector('.st-msg'); if (!e) return; clearTimeout(say.t); e.textContent = t || ''; e.hidden = !t; e.classList.toggle('bad', !!bad); if (t) say.t = setTimeout(() => say(''), bad ? 9000 : 5000); };
    const bar = (w) => `<button class="mu-b" data-st="back" title="Back" aria-label="Back">${ic('back')}</button><button class="mu-b" data-st="reload" title="Load it again" aria-label="Load it again">${ic('again')}</button><button class="mu-b" data-st="home" title="${esc(S[cur][0])}’s first page" aria-label="First page">${ic('home')}</button>
      <b class="st-name">${esc(S[cur][0])}</b>${w ? `<span class="st-mini">${ids.map((i) => `<button data-site="${i}" class="${i === cur ? 'on' : ''}" title="${esc(S[i][0])}" aria-label="${esc(S[i][0])}">${logo(i)}${num(i)}</button>`).join('')}</span>` : ''}<span class="st-gap"></span><button class="mu-b" data-st="browser" title="Open this page in your browser" aria-label="Open in your browser">${ic('out')}</button>${w ? `<button class="gold-btn sm" data-st="narrow">Back to the pages</button>` : `<button class="mu-b" data-st="wide" title="Over both pages" aria-label="Over both pages">${ic('big')}</button>`}`;
    const num = (i) => (counts[i] && badge ? `<i class="st-num" title="${counts[i]} new">${counts[i] > 99 ? '99+' : counts[i]}</i>` : '');
    function paintL() {
      if (!L || !L.isConnected) return; const box = L.querySelector('.st-box'), top = box ? box.scrollTop : 0;
      L.innerHTML = `<div class="st-box"><div class="st-tiles" role="tablist">${ids.map((i) => `<button class="st-tile ${i === cur ? 'on' : ''}" role="tab" aria-selected="${i === cur}" data-site="${i}">${logo(i)}<b>${esc(S[i][0])}</b>${num(i)}${onRun.has(i) && i !== cur ? '<em title="Open in the background">open</em>' : ''}</button>`).join('')}</div>
        ${cur ? `<section class="pane st-opts"><div class="pane-head"><h3>${esc(S[cur][0])}</h3></div><div class="pane-body">
          <label class="st-opt"><span><b>Keep it open when I leave</b><small>${opt(cur, 'keep') ? 'Goes on behind the book with its sound and messages. Takes some memory' : 'It sleeps when you turn the page and closes after two minutes, so it costs nothing'}</small></span><span class="sw ${opt(cur, 'keep') ? 'on' : ''}"><input type="checkbox" data-opt="keep" ${opt(cur, 'keep') ? 'checked' : ''}><i></i></span></label>
          <label class="st-opt"><span><b>Book colours</b><small>Gives the site the colours of your theme, where it lets itself be coloured</small></span><span class="sw ${opt(cur, 'col') ? 'on' : ''}"><input type="checkbox" data-opt="col" ${opt(cur, 'col') ? 'checked' : ''}><i></i></span></label>
          <div class="st-acts"><button class="chip" data-st="close">Close the page</button><button class="chip" data-st="forget">${Date.now() - ask < 4000 ? 'Sure? Sign out' : 'Sign out'}</button></div></div></section>` : ''}
        <p class="st-note">${cur ? `Sign in on ${esc(S[cur][0])}’s own page; the book remembers it and never sees your password. Each site keeps its sign-in apart from the others.` : lead}</p></div><p class="mu-msg st-msg" hidden role="status"></p>`;
      const b2 = L.querySelector('.st-box'); if (b2) b2.scrollTop = top;
    }
    function paintR() {
      if (!R || !R.isConnected) return;
      R.innerHTML = cur ? `<div class="st-bar">${bar(false)}</div><div class="st-site"><p class="mu-wait">${live ? `Opening ${esc(S[cur][0])}…` : `${esc(S[cur][0])} opens here`}</p></div>` : `<div class="st-none">${ids.slice(0, 8).map(logo).join('')}<b>${badge ? 'Choose a platform' : 'Choose where to watch'}</b><p>Its page opens here, and can fill both pages.</p></div>`;
      if (wide) wide.querySelector('.st-bar').innerHTML = bar(true);
    }
    /* the site's view lies above the book: it follows its box, and steps aside for menus and windows of the book */
    function spot(box) {
      const k = devicePixelRatio || 1; if (full) return { x: 0, y: 0, w: innerWidth * k, h: innerHeight * k };
      const r = box.getBoundingClientRect(); if (r.width < 60 || r.height < 60 || document.hidden) return null;
      const hit = [[.5, .5], [.12, .12], [.88, .88]].every(([a, b]) => { const e = document.elementFromPoint(r.left + r.width * a, r.top + r.height * b); return e && box.contains(e); });
      return hit ? { x: (r.left + 1) * k, y: (r.top + 1) * k, w: (r.width - 2) * k, h: (r.height - 2) * k } : null;
    }
    async function tick() {
      if (!live || busy || (document.hidden && !shown)) return; busy = true;
      try {
        if (wide) fit();
        const here = R && R.isConnected && cur && cur !== stop, p = here ? spot((wide || R).querySelector('.st-site')) : null;
        if (shown && (!p || shown.id !== cur)) { const old = shown; shown = null; await A.hide(old.id, !here || old.id !== cur, opt(old.id, 'keep')); }
        if (p) {
          if (!shown || go) { const g = go; go = null; shown = { id: cur, p }; await A.view(cur, p, g, lookOf(opt(cur, 'col'))); if (!onRun.has(cur)) { onRun.add(cur); paintL(); } }
          else { const q = shown.p; if (Math.abs(q.x - p.x) + Math.abs(q.y - p.y) + Math.abs(q.w - p.w) + Math.abs(q.h - p.h) > 1) { shown.p = p; await A.move(cur, p); } }
        }
      } catch (e) { if (errT(e) !== 'Nothing showing') { stop = cur; say(errT(e), true); const w = R && R.querySelector('.mu-wait'); if (w) w.textContent = 'It could not be opened. Press the round arrow to try again.'; } shown = null; }
      busy = false;
    }
    const narrow = () => { if (wide) { wide.remove(); wide = null; setTimeout(tick, 0); } };
    function fit() { if (!R || !R.isConnected) return narrow(); const b = document.querySelector('.book') || document.body, r = b.getBoundingClientRect(), s = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`; if (wide.dataset.s !== s) { wide.dataset.s = s; wide.style.cssText = s; } }
    function widen() { if (wide || !cur) return; wide = document.createElement('div'); wide.className = 'mu st-wide'; wide.innerHTML = `<div class="st-bar">${bar(true)}</div><div class="st-site"><p class="mu-wait">${live ? '' : `${esc(S[cur][0])} opens here`}</p></div>`; document.body.append(wide); wide.addEventListener('click', click); fit(); tick(); }
    function choose(id) { if (id === cur && stop !== id) return; cur = id; stop = ''; go = null; put(); paintL(); paintR(); tick(); }
    async function click(e) {
      const s = e.target.closest('[data-site]'); if (s) return choose(s.dataset.site);
      const b = e.target.closest('[data-st]'); if (!b) return; const k = b.dataset.st;
      if (k === 'back' || k === 'reload' || k === 'home') { stop = ''; go = k; tick(); }
      else if (k === 'wide') widen(); else if (k === 'narrow') narrow();
      else if (k === 'browser') A.browser(cur).catch((x) => say(errT(x), true));
      else if (k === 'close') { const id = cur; narrow(); cur = ''; shown = null; await A.close(id).catch(() => {}); onRun.delete(id); counts[id] = 0; put(); paintL(); paintR(); badges(); }
      else if (k === 'forget') { if (Date.now() - ask > 4000) { ask = Date.now(); paintL(); setTimeout(paintL, 4100); return; } ask = 0; const id = cur; try { await A.forget(id); narrow(); cur = ''; shown = null; onRun.delete(id); counts[id] = 0; put(); paintL(); paintR(); badges(); say(`Signed out of ${S[id][0]}. Nothing of it is left on this PC.`); } catch (x) { paintL(); say(errT(x), true); } }
    }
    function change(e) { const k = e.target.dataset.opt; if (!k) return; own.opt = own.opt || {}; (own.opt[cur] = own.opt[cur] || {})[k] = e.target.checked; put(); paintL(); if (k === 'col') { go = 'look'; tick(); } }
    const me = {
      left: () => '<div class="mu st-l"></div>', right: () => '<div class="mu st-r"></div>',
      mount(l, r, signal) {
        L = l.querySelector('.st-l'); R = r.querySelector('.st-r'); stop = ''; paintL(); paintR(); l.addEventListener('click', click); l.addEventListener('change', change); r.addEventListener('click', click);
        A.state().then((s) => { onRun = new Set(s.on); paintL(); }).catch(() => {}); clearInterval(timer); timer = setInterval(tick, 200); tick();
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !full) narrow(); }, { signal });
        signal.addEventListener('abort', () => { clearInterval(timer); narrow(); full = false; const end = () => { if (busy) return setTimeout(end, 60); if (R && R.isConnected) return; if (shown) { const o = shown; shown = null; A.hide(o.id, true, opt(o.id, 'keep')).catch(() => {}); } }; setTimeout(end, 0); });
      },
      full(id, on) { if (!R || !R.isConnected || id !== cur) return; full = on; tick(); }, closed(id) { onRun.delete(id); if (shown && shown.id === id) shown = null; paintL(); }, loaded(id, done) { if (id !== cur) return; loading = !done; for (const b of [R, wide]) if (b) b.querySelector('.st-bar')?.classList.toggle('load', loading); },
      paint() { paintL(); if (wide) wide.querySelector('.st-bar').innerHTML = bar(true); }, say: (id, t, bad) => { if (id === cur) say(t, bad); }, pick: choose, ids, badge
    };
    all.push(me); return me;
  }
  function badges() {
    for (const p of all) { if (!p.badge) continue; const li = document.querySelector(`#menu li[data-chapter="${p.badge}"]`); if (!li) continue; const n = p.ids.reduce((a, i) => a + (counts[i] || 0), 0); let b = li.querySelector('.menu-badge'); if (!n) { if (b) b.remove(); continue; } if (!b) { b = document.createElement('span'); b.className = 'menu-badge'; li.append(b); } b.textContent = n > 99 ? '99+' : n; b.title = `${n} new`; }
  }
  if (live) {
    A.onTitle(({ id, n }) => { if (counts[id] === n) return; counts[id] = n; all.forEach((p) => p.ids.includes(id) && p.paint()); badges(); });
    A.onLoad(({ id, done }) => all.forEach((p) => p.loaded(id, done))); A.onFull(({ id, on }) => all.forEach((p) => p.full(id, on)));
    A.onClosed((id) => { counts[id] = 0; all.forEach((p) => p.closed(id)); badges(); });
    A.onFile((f) => all.forEach((p) => p.say(f.id, f.ok ? `Saved in Downloads${f.name ? ': ' + f.name : ''}` : 'That file could not be saved', !f.ok)));
  }
  addEventListener('resize', () => { /* the view follows within a moment (tick) */ });

  const some = panel({ key: 'some', ids: ['facebook', 'instagram', 'x', 'tiktok', 'youtube', 'snapchat', 'discord'], colours: true, badge: 'SoMe', lead: 'Pick a platform and sign in on its own page. The book remembers it, so next time you are in at once. The book never sees your passwords.' });
  window.MenuSoMe = {
    left: () => `<div class="planner some"><div class="pl-head"><span class="chap-num">Chapter XVI</span><h2 class="chap-title small">SoMe</h2></div>${some.left()}</div>`,
    right: () => `<div class="planner some st-page">${some.right()}</div>`,
    mount: (l, r) => some.mount(l, r, window.TwbPage.life().signal)
  };
  window.TwbSites = { panel, some, S, logo, counts };
})();
