/* =========================================================
   CHAPTER XI — AI: ChatGPT, Copilot, Claude, Gemini, Grok — and a local AI you add yourself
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
    { id: 'chatgpt', best: 'Everyday questions, writing, brainstorming, pictures', free: 'Chat with a daily limit on the newest model, a few pictures', paid: 'Plus about $20 a month — more of the best model, video', about: 'OpenAI’s assistant: answers, writing, ideas, pictures and voice chat — the best-known all-rounder.', name: 'ChatGPT', by: 'OpenAI', mono: 'G', site: 'chatgpt.com', account: 'Chat works without an account',
      can: [['Chat', 'free'], ['Pictures', 'free', 'a few a day free'], ['Voice', 'free'], ['Video', 'paid', 'Sora, on paid plans']] },
    { id: 'copilot', best: 'Quick answers with sources from the web, Windows and Office help', free: 'Chat, pictures and voice — generous', paid: 'Microsoft 365 / Copilot Pro adds it inside Word, Excel and Outlook', about: 'Microsoft’s assistant with Bing search built in: quick answers with sources, pictures and voice.', name: 'Copilot', by: 'Microsoft', mono: 'Co', site: 'copilot.microsoft.com', account: 'Chat works without an account',
      can: [['Chat', 'free'], ['Pictures', 'free'], ['Voice', 'free']] },
    { id: 'claude', best: 'Long texts and files, careful writing, code', free: 'Chat with a daily message limit', paid: 'Pro about $20 a month — many more messages, projects', about: 'Anthropic’s assistant: careful writing, long documents and files, and code — calm and thorough.', name: 'Claude', by: 'Anthropic', mono: 'C', site: 'claude.ai', account: 'Needs a free account',
      can: [['Chat', 'free'], ['Voice', 'free'], ['Files & code', 'free']] },
    { id: 'gemini', best: 'Search-like answers, Google apps, music and video', free: 'Chat, pictures and short music tracks', paid: 'Google AI Pro about $20 a month — longer music, video, 2 TB storage', about: 'Google’s assistant, close to Search, Gmail and YouTube: answers, pictures, music and video.', name: 'Gemini', by: 'Google', mono: 'Ge', site: 'gemini.google.com', account: 'Chat works without an account',
      can: [['Chat', 'free'], ['Pictures', 'free'], ['Voice', 'free'], ['Music', 'free', 'free: 30-second tracks · paid: up to 3 minutes'], ['Video', 'paid', 'Veo, mostly on paid plans']] },
    { id: 'grok', best: 'Breaking news and trends from X, a looser tone', free: 'Chat with limits, a few pictures a day', paid: 'SuperGrok or X Premium — more use, video', about: 'xAI’s assistant with live posts from X: news as it happens, pictures and short videos.', name: 'Grok', by: 'xAI', mono: 'Gk', site: 'grok.com', account: 'Needs a free account (xAI or X)',
      can: [['Chat', 'free'], ['Pictures', 'free', 'Grok Imagine, a few a day free'], ['Voice', 'free'], ['Video', 'paid', 'Grok Imagine video, mostly on paid plans']] },
    { id: 'perplexity', best: 'Research with sources: every answer shows where it came from', free: 'Unlimited quick searches, a few Pro searches a day', paid: 'Pro about $20 a month — many Pro searches, newer models, files', about: 'An answer engine: it searches the web for you and writes the answer with numbered sources you can check.', name: 'Perplexity', by: 'Perplexity AI', mono: 'Px', site: 'perplexity.ai', account: 'Search works without an account',
      can: [['Search', 'free', 'answers with sources from the web'], ['Chat', 'free'], ['Files', 'paid', 'reading your own files, mostly on Pro'], ['Pictures', 'paid']] },
    { id: 'deepseek', best: 'Maths, code and step-by-step reasoning without paying', free: 'Everything in the chat — DeepThink reasoning, web search and reading files', paid: 'Nothing to buy in the chat (only developers pay, for the API)', about: 'A strong open-model assistant from China. DeepThink shows its reasoning before it answers. Your chats are stored on servers in China, so keep private things out of it.', name: 'DeepSeek', by: 'DeepSeek', mono: 'Ds', site: 'deepseek.com', account: 'Needs a free account (e-mail or Google)',
      can: [['Chat', 'free'], ['Reasoning', 'free', 'DeepThink: shows how it got to the answer'], ['Web search', 'free'], ['Files', 'free', 'reads the text in your files']] },
    { id: 'qwen', best: 'Many languages, code, long texts and pictures for free', free: 'Chat, pictures, web search and files with fair-use limits', paid: 'Nothing to buy in the chat (only developers pay, for the API)', about: 'Alibaba’s assistant. Pick the model at the top of its page. Qwen 2.5 is also an open model: with Ollama you can run it on this PC (“ollama run qwen2.5”) and add it here as your Local AI. Run by a Chinese company, so keep private things out of it.', name: 'Qwen', by: 'Alibaba Cloud', mono: 'Qw', site: 'qwen.ai', account: 'Try it without an account; a free account keeps your chats',
      can: [['Chat', 'free'], ['Pictures', 'free'], ['Web search', 'free'], ['Files & code', 'free'], ['Video', 'free', 'short clips, when it is not too busy']] },
    { id: 'local', best: 'Privacy, working offline, no limits', free: 'Everything — it runs on your own hardware', paid: 'None — only your PC’s power (a good graphics card helps)', about: 'An AI that runs on your own PC or home network — private, and it works without internet.', name: 'Local AI', by: 'Your own', mono: 'L', account: 'Runs on your PC — nothing leaves it', local: true,
      can: [['Chat', 'free'], ['Private', 'free', 'runs on your own PC or home network'], ['Offline', 'free', 'works without internet once the model is downloaded']] },
    { id: 'local2', best: 'A second model of your own, e.g. one for pictures', free: 'Everything — it runs on your own hardware', paid: 'None — only your PC’s power', about: 'A second AI of your own on this PC or your home network — for example one for chat and one for pictures.', name: 'Local AI 2', by: 'Your own', mono: 'L2', account: 'Runs on your PC — nothing leaves it', local: true,
      can: [['Chat', 'free'], ['Private', 'free', 'runs on your own PC or home network'], ['Offline', 'free', 'works without internet once the model is downloaded']] }
  ];
  const LOCALS = ['local', 'local2'];   // up to two AIs of your own, each with its own place in the row
  // how each AI looks in the row: its own colour, what it is for, and what is free / paid (short)
  const TILE = {
    chatgpt: ['16,163,127', 'Text, ideas and pictures', 'Daily limit', '≈ $20/mo'],
    copilot: ['70,150,255', 'Web answers, Windows, Office', 'Basic chat', 'MS 365'],
    claude: ['217,119,87', 'Long texts, files and code', 'Daily limit', '≈ $20/mo'],
    gemini: ['150,120,255', 'Google, music and video', 'Basic chat', '≈ $20/mo'],
    grok: ['176,188,204', 'News and trends from X', 'Small limit', 'SuperGrok'],
    perplexity: ['32,184,205', 'Research with its sources', 'Basic search', '≈ $20/mo'],
    deepseek: ['77,107,254', 'Maths, code, reasoning', 'Everything', 'Nothing'],
    qwen: ['140,90,245', 'Languages, code, pictures', 'Fair use', 'Nothing'],
    local: ['232,190,90', 'Your own, private', 'Everything', 'Nothing'],
    local2: ['230,120,180', 'A second AI of your own', 'Everything', 'Nothing']
  };
  // well-known local AIs: a web page on this PC, or a program
  const LOCAL_PRESETS = [['Qwen 2.5 (Ollama + Open WebUI)', 'http://localhost:3000'], ['DeepSeek-R1 (Ollama + Open WebUI)', 'http://localhost:3000'], ['Open WebUI (Ollama)', 'http://localhost:3000'], ['text-generation-webui', 'http://127.0.0.1:7860'], ['ComfyUI (pictures)', 'http://127.0.0.1:8188'],
    ['AnythingLLM', 'http://localhost:3001'], ['LocalAI', 'http://localhost:8080']];
  // each AI's own logo (its site's icon, the same way the Software chapter shows them); the letter if it can't load
  const badLogo = new Set();
  const logo = (s) => {
    const mark = !s.local && window.TwbAiLogos && window.TwbAiLogos[s.id];
    if (mark) return `<span class="ai-mono mark">${mark}</span>`;
    const src = s.local ? local(s.id).logo : s.site ? `https://www.google.com/s2/favicons?domain=${s.site}&sz=128` : '';
    return src && !badLogo.has(src) ? `<span class="ai-mono logo"><img class="ai-logo" src="${esc(src)}" alt="" data-mono="${esc(s.mono)}"></span>` : `<span class="ai-mono">${esc(s.mono)}</span>`;
  };
  const KIND = { image: '🖼', audio: '🎵', video: '🎬', file: '📄' };

  /* ---------- demo data in a browser ---------- */
  const demo = (() => {
    const now = Date.now();
    let st = { open: [], folder: 'C:\\Users\\you\\Downloads\\The Windows Book AI', signedIn: true, signed: { chatgpt: true, claude: true, grok: true },
      files: [{ name: 'Lo-fi rain beat.mp3', bytes: 1153434, time: now - 6e5, kind: 'audio', opens: true },
        { name: 'castle at dusk.png', bytes: 2411724, time: now - 36e5 * 5, kind: 'image', opens: true }] };
    const j = () => JSON.parse(JSON.stringify(st));
    return {
      demo: true, state: async () => j(), open: async () => ({}), browser: async () => true, file: async () => true,
      view: async () => ({}), move: async () => {}, hide: async () => {},
      localLogo: async (clear, id = 'local') => { st[id] = { ...st[id], logo: clear ? null : 'https://www.google.com/s2/favicons?domain=openwebui.com&sz=128' }; return st[id]; },
      localFind: async () => [{ name: 'Open WebUI', url: 'http://127.0.0.1:3000', exe: '' }, { name: 'LM Studio', url: '', exe: 'C:\\Users\\you\\AppData\\Local\\Programs\\LM Studio\\LM Studio.exe' }],
      localSet: async (name, url, exe, id = 'local') => { st[id] = url || exe ? { name: name || 'Local AI', url, exe } : {}; return st[id]; }, localPick: async () => 'C:\\Program Files\\LM Studio\\LM Studio.exe', localRun: async () => {},
      forget: async () => { st.signedIn = false; st.signed = {}; return { done: true }; }, onChanged: () => {},
      signout: async (id) => { st.signed = { ...st.signed, [id]: false }; return { signed: st.signed }; },
      limits: async () => ({ claude: { t: now - 12e4, l: [{ n: '5 hours', p: 38, at: now + 84e5 }, { n: 'This week', p: 74, at: now + 2.2e8 }] }, grok: { t: now, l: [{ n: '2 h', left: 24, max: 25 }] }, chatgpt: { t: now, l: [{ n: 'Deep research', left: 20, at: now + 9e8 }] } }), limitsAsk: async () => {},
      usage: async () => ({ chatgpt: [now - 4 * 36e5, now - 3 * 36e5, now - 2 * 36e5, now - 36e5, now - 6e5, now - 3e5, now - 1e5], claude: [now - 2 * 36e5, now - 9e5] }),
      usageReset: async () => ({})
    };
  })();
  const api = () => (window.hawkzy && window.hawkzy.ai) || demo;

  let st = null, L = null, R = null, timer = null, msg = '', bad = false;
  let pick = localStorage.getItem('twb-ai-pick') || 'chatgpt';
  if (!SERVICES.some((s) => s.id === pick)) pick = 'chatgpt';
  let shown = null;   // { id, x, y, w, h } of what the app core is showing now
  let editLocal = null;   // the local AI form while open: { id, name, url, exe } (id: local or local2)
  const local = (id = 'local') => (st && st[id]) || {};
  const localSet = (id = 'local') => !!(local(id).url || local(id).exe);
  const nameOf = (s) => s.local ? (local(s.id).name || s.name) : s.name;
  let foundAi = null;     // local AIs seen on this PC (null = still looking)
  async function findLocal() {
    foundAi = null;
    try { foundAi = (await api().localFind()) || []; } catch { foundAi = []; }
    if (editLocal && L && L.isConnected) { readForm(); renderCards(); }
  }
  function openForm(id) { const l = local(id); editLocal = { id, name: l.name || '', url: l.url || '', exe: l.exe || '' }; exp = ''; hideNow(); renderCards(); findLocal(); const c = L.querySelector('.ai-fold .ai-card'); if (c) c.scrollIntoView({ block: 'start' }); }
  let wantGo = null;  // a one-off action for the next update: home / signin / back / reload

  /* ---------- page HTML ---------- */
  function left() {
    return `
    <div class="planner ai">
      <div class="pl-head"><span class="chap-num">Chapter XI</span><h2 class="chap-title small">AI</h2></div>
      <p class="rm-lead">Pick an AI: it opens on the right page, and its details here. Click it again to fold them away.</p>
      <div class="panes ai-split" data-split="ai2">
      <div class="ai-grid"></div>
      <div class="splitter" title="Drag up or down"><svg><use href="#divider"/></svg></div>
      <section class="pane grow">
        <div class="pane-head"><h3>Made with AI</h3><button class="chip ai-folder" title="Open Downloads\\The Windows Book AI">Open folder</button></div>
        <div class="pane-body ai-files"></div>
      </section>
      </div>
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
  // the AIs as two rows of clean logos with the name under them. Free / paid and what you used are in the details.
  // A click shows that AI on the right page and its details under the rows (click it again to fold them away)
  let exp = '';
  function renderCards() {
    const el = L && L.querySelector('.ai-grid'); if (!el) return;
    const icon = (s) => {
      const add = s.local && !localSet(s.id), [rgb, what, free, paid] = TILE[s.id];
      const lim = add || s.local ? null : limitOf(s.id), n = lim ? usedOf(s.id, lim) : 0;
      const tip = add ? 'Add a local AI of your choice' : `${nameOf(s)}: ${what}\nFree: ${free} · Paid: ${paid}${ownOf(s.id) ? `\nYour limits: ${ownOf(s.id).l.slice(0, 3).map((x) => `${x.n} ${ownSaid(x)}`).join(' · ')}` : lim ? `\nUsed: ${n} of about ${lim[0]} messages in ${lim[1]} h` : ''}${signedTo(s.id) ? '\nSigned in' : ''}`;
      return `<button class="ai-rb ${s.id === pick && !add ? 'showing' : ''} ${add ? 'ai-new' : ''} ${(s.id === exp && !editLocal) || (editLocal && editLocal.id === s.id) ? 'on' : ''}" data-ai="${s.id}" style="--ac:${rgb}" title="${esc(tip)}">
        ${add ? '<span class="ai-mono">+</span>' : logo(s)}<b class="ai-tn">${esc(add ? (s.id === 'local2' ? 'Add another' : 'Add yours') : nameOf(s))}</b></button>`;
    };
    const s = SERVICES.find((x) => x.id === exp);
    const lid = editLocal ? editLocal.id : s && s.local ? s.id : '';
    // only what changed is redrawn: the logos are not loaded again and the card does not blink
    // the second place for a local AI shows once the first one is in use
    const icons = SERVICES.filter((x) => x.id !== 'local2' || localSet('local') || localSet('local2')).map(icon).join(''), fold = (s && !(s.local && !localSet(s.id))) || editLocal ? (lid ? localCard(lid) : cardOf(s)) : '';
    if (!el.querySelector('.ai-icons')) el.innerHTML = '<div class="ai-icons"></div><div class="ai-fold"></div>';
    const ic = el.querySelector('.ai-icons'), fo = el.querySelector('.ai-fold');
    if (ic._h !== icons) {
      const tmp = document.createElement('div'); tmp.innerHTML = icons;
      const now = [...ic.children], next = [...tmp.children];
      if (now.length === next.length && now.every((b, i) => b.dataset.ai === next[i].dataset.ai)) now.forEach((b, i) => { b.className = next[i].className; if (b._h !== next[i].innerHTML) { const h = next[i].innerHTML; b.innerHTML = h; b._h = h; } });
      else ic.innerHTML = icons;
      ic._h = icons;
    }
    if (fo._h !== fold) {
      const keepFocus = fo.contains(document.activeElement) && document.activeElement.matches('input');
      if (!keepFocus) { fo.innerHTML = fold; fo._h = fold; }
    }
    fo.hidden = !fold;
  }
  /* ---------- how close you are to each AI's limit ----------
     Signed in on Claude, ChatGPT, Grok, Perplexity or Gemini: what the site itself says about your account (ai.rs reads it).
     Otherwise the book counts the messages you send (the app core sees each send) against the free plan's usual limit —
     a guide you can change to your own plan's numbers. */
  const LIMITS = { chatgpt: [10, 5], copilot: [50, 24], claude: [15, 5], gemini: [50, 24], grok: [15, 2], perplexity: [5, 24], deepseek: [50, 24], qwen: [50, 24] };   // [messages, hours]
  let usage = {}, mine = {}, limEdit = '';
  const OWN = ['claude', 'chatgpt', 'grok', 'perplexity', 'gemini'];
  // your account's own numbers: n name, p percent used or left (of max), at when it starts again
  const ownOf = (id) => {
    const m = mine[id]; if (!m || !signedTo(id) || Date.now() - m.t > 7 * 864e5) return null;
    const l = (m.l || []).map((x) => { const over = x.at && x.at < Date.now(); return over ? { ...x, p: x.p != null ? 0 : null, left: x.max || null, at: 0 } : x; }).map((x) => ({ ...x, p: x.p != null ? x.p : x.max ? Math.round(100 - 100 * x.left / x.max) : null })).filter((x) => x.p != null || x.left != null);
    return l.length ? { t: m.t, l } : null;
  };
  const ownSaid = (x) => (x.p != null && x.left == null ? `${x.p}% used` : x.max ? `${x.left} of ${x.max} left` : `${x.left} left`);
  const myLimits = () => { try { return JSON.parse(localStorage.getItem('twb-ai-limits') || '{}') || {}; } catch { return {}; } };
  const limitOf = (id) => { const m = myLimits()[id]; return m && m[0] > 0 && m[1] > 0 ? [+m[0], +m[1], true] : LIMITS[id] ? [...LIMITS[id], false] : null; };
  async function loadUsage() { try { usage = (await api().usage()) || {}; } catch { usage = {}; } try { mine = (await api().limits()) || {}; } catch { mine = {}; } if (L && L.isConnected && !editLocal) renderCards(); }
  const hm = (ms) => { const m = Math.max(1, Math.ceil(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim() : `${m} min`; };
  const usedOf = (id, lim) => (usage[id] || []).filter((t) => Date.now() - t < lim[1] * 36e5).length;
  function meterOf(s) {
    const own0 = ownOf(s.id), main = own0 && (own0.l.find((x) => x.p != null) || (s.id === 'chatgpt' ? null : own0.l[0]));
    if (main && limEdit !== s.id) {
      const C = 2 * Math.PI * 22, p = main.p, lvl = p == null ? (main.left ? 'ok' : 'red') : p >= 90 ? 'red' : p >= 70 ? 'amber' : 'ok';
      return `<div class="ai-meter own ${lvl}" data-id="${s.id}" title="Your own account’s limits, as ${esc(s.name)} gives them. Read ${new Date(own0.t).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}. Click to read them again.">
        <svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="22" class="ai-mt"/><circle cx="27" cy="27" r="22" class="ai-mv" style="stroke-dasharray:${((p == null ? (main.left ? 100 : 0) : p) / 100 * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 27 27)"/></svg>
        <span class="ai-mn"><b>${p == null ? main.left : p}</b><small>${p == null ? 'left' : '%'}</small></span>
        <span class="ai-ml">${own0.l.slice(0, 4).map((x) => `<span><b>${esc(x.n)}</b><small>${ownSaid(x)}${x.at ? ` · new in ${hm(x.at - Date.now())}` : ''}</small></span>`).join('')}<i>your account</i></span></div>`;
    }
    const lim = limitOf(s.id); if (!lim) return '';
    const [max, hrs, own] = lim, win = hrs * 36e5, now = Date.now();
    const sent = (usage[s.id] || []).filter((t) => now - t < win).sort((a, b) => a - b);
    const n = sent.length, pct = Math.min(1, n / max), lvl = pct >= 0.9 ? 'red' : pct >= 0.7 ? 'amber' : 'ok';
    const C = 2 * Math.PI * 22, free = sent.length ? hm(sent[0] + win - now) : '';
    if (limEdit === s.id) return `<div class="ai-meter edit" data-id="${s.id}"><b>Your limit</b>
      <label><input class="ai-lim-n" type="number" min="1" max="9999" value="${max}"> messages</label>
      <label>every <input class="ai-lim-h" type="number" min="1" max="720" value="${hrs}"> h</label>
      <span><button class="chip ai-lim-save">Save</button><button class="chip ai-lim-def" title="The free plan's usual limit">Usual</button><button class="chip ai-lim-zero" title="Start counting from zero">Reset count</button></span>${s.id === 'gemini' && signedTo('gemini') ? '<button class="chip ai-lim-read" title="Opens Gemini’s own usage page on the right and reads your numbers there">Read mine from Gemini</button>' : ''}</div>`;
    const extra = own0 ? own0.l.filter((x) => x !== main).slice(0, 3).map((x) => `<small>${esc(x.n)}: ${ownSaid(x)}</small>`).join('') : '';
    return `<div class="ai-meter ${lvl}" data-id="${s.id}" title="Messages you sent on ${esc(s.name)} in the book in the last ${hrs} h. ${signedTo(s.id) ? (OWN.includes(s.id) ? 'Your account’s own limit has not come in yet' : `${esc(s.name)} doesn’t tell what’s left`) : OWN.includes(s.id) ? 'Sign in to see your own limit here' : `${esc(s.name)} doesn’t tell what’s left`}, so this is a guide: ${own ? 'your own limit' : 'the free plan’s usual limit'}. Click to change it.">
      <svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="22" class="ai-mt"/><circle cx="27" cy="27" r="22" class="ai-mv" style="stroke-dasharray:${(pct * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 27 27)"/></svg>
      <span class="ai-mn"><b>${n}</b><small>/ ${max}</small></span>
      <span class="ai-ml"><b>${n >= max ? 'Limit reached' : `${max - n} left`}</b><small>in ${hrs} h${free && n ? ` · 1 back in ${free}` : ''}</small>${extra}<i>${own ? 'your limit' : 'usual free limit'} ✎</i></span></div>`;
  }
  function cardOf(s) {
    return `<div class="ai-card ${s.id === pick ? 'open' : ''}" data-id="${s.id}" tabindex="0" title="Show ${esc(s.name)} on the right page">
        ${logo(s)}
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
        <p class="ai-about">${esc(s.about || '')}</p>
        <dl class="ai-more"><dt>Best for</dt><dd>${esc(s.best || '')}</dd><dt>Free</dt><dd>${esc(s.free || '')}</dd><dt>Paid</dt><dd>${esc(s.paid || '')}</dd>${s.account ? `<dt>Account</dt><dd>${esc(s.account)}</dd>` : ''}${s.site ? `<dt>Website</dt><dd>${esc(s.site)}</dd>` : ''}</dl>
        ${meterOf(s)}
      </div>`;
  }
  // after the sites: your own AI. Not added yet → a button; open form → name, address and/or program
  function localCard(id) {
    const s = SERVICES.find((x) => x.id === id), l = local(id), e = editLocal, isSet = localSet(id);
    if (e) return `<div class="ai-card ai-localform open" data-id="${id}">
        ${logo(s)}
        <div class="ai-mid">
          <div class="ai-name">Local AI ${id === 'local2' ? 2 : 1} — your choice<small>An AI that runs on this PC or your home network — Ollama with Open WebUI, LM Studio, Jan, ComfyUI…</small></div>
          <div class="frm two ai-lf">
            <label>Name<input class="ai-l-name" value="${esc(e.name)}" placeholder="Local AI" maxlength="40" spellcheck="false"></label>
            <label>Web address (shows in the book)<input class="ai-l-url" value="${esc(e.url)}" placeholder="http://localhost:3000" spellcheck="false"></label>
            <label class="span2">Program (starts it)<span class="ai-l-exe">${e.exe ? esc(e.exe) : '<i>none</i>'}</span></label>
          </div>
          <div class="ai-l-found"><b>On this PC now</b>${foundAi === null ? '<small>Looking…</small>' : foundAi.length ? foundAi.map((x, i) => `<button class="chip ai-l-fnd" data-i="${i}" title="${esc(x.url || x.exe)}">${esc(x.name)}</button>`).join('') : '<small>None seen running or installed. Pick one below, or choose its program.</small>'}</div>
          <div class="seg ai-l-presets"><small>Usual addresses</small>${LOCAL_PRESETS.map(([n, u]) => `<button class="chip ai-l-pre" data-n="${esc(n)}" data-u="${esc(u)}" title="${esc(u)}">${esc(n)}</button>`).join('')}</div>
        </div>
        <div class="ai-btns">
          <button class="gold-btn sm ai-l-save">Save</button>
          <button class="chip ai-l-pick">Choose program…</button>
          ${isSet ? `<button class="chip ai-l-logo" title="A picture for its card (PNG, JPEG, GIF, WebP, BMP or ICO, up to 512 KB)">${l.logo ? 'Change logo…' : 'Choose logo…'}</button>${l.logo ? '<button class="chip ai-l-nologo">No logo</button>' : ''}` : ''}
          ${e.exe ? '<button class="chip ai-l-noexe">No program</button>' : ''}
          ${isSet ? '<button class="chip ai-l-del">Remove</button>' : ''}
          <button class="chip ai-l-cancel">Cancel</button>
        </div>
      </div>`;
    if (!isSet) return `<div class="ai-card ai-localadd" data-id="${id}">
        <span class="ai-mono">+</span>
        <div class="ai-mid"><div class="ai-name">Add your own local AI<small>An AI that runs on your own PC — private, and it works offline. Open WebUI, LM Studio, Jan, ComfyUI…</small></div></div>
        <div class="ai-btns"><button class="gold-btn sm ai-l-add">Add</button></div>
      </div>`;
    const where = l.url ? l.url : 'Program: ' + (l.exe || '').split('\\').pop();
    return `<div class="ai-card ${pick === id ? 'open' : ''}" data-id="${id}" tabindex="0" title="${l.url ? 'Show it on the right page' : 'Start it'}">
        ${logo(s)}
        <div class="ai-mid">
          <div class="ai-name">${esc(l.name || s.name)}${pick === id && l.url ? '<span class="ai-live"><i></i>showing</span>' : ''}<small>${esc(where)}</small></div>
          <ul class="ai-can">${s.can.map(([what, plan, tip]) => `<li title="${esc(tip || '')}">${esc(what)}<i class="ai-tag ${plan}">${plan === 'free' ? 'yours' : plan}</i></li>`).join('')}</ul>
        </div>
        <div class="ai-btns">
          ${l.exe ? '<button class="gold-btn sm ai-l-run">Start</button>' : ''}
          <button class="chip ai-l-edit">Edit</button>
          ${l.url ? `<button class="chip ai-web" data-id="${id}" title="Open it in your own web browser">In browser</button>` : ''}
        </div>
      </div>`;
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
  const themed = () => localStorage.getItem('twb-ai-theme') !== '0';
  function renderBar() {
    const el = R && R.querySelector('.ai-bar'); if (!el) return;
    const s0 = SERVICES.find((x) => x.id === pick);
    const s = { ...s0, name: nameOf(s0) };
    el.innerHTML = `<span class="ai-tools">
        <button class="chip ai-go" data-go="back" title="Back">←</button>
        <button class="chip ai-go" data-go="reload" title="Reload">⟳</button>
        <button class="chip ai-go" data-go="home" title="Start a new chat">New chat</button>
        ${!s0.local && !signedTo(pick) ? `<button class="chip ai-signbar" title="Sign in to use your own account and paid plan">Sign in</button>` : ''}
        <button class="chip ai-pop" title="Open ${esc(s.name)} in its own window">Pop out</button>
        <button class="chip ai-theme ${themed() ? 'on' : ''}" title="Show the AI in the book's colours (black, purple and gold) — or as its own site looks">Book colours</button>
      </span>`;
    const w = R.querySelector('.ai-wait');
    if (s0.local && !local(pick).url) {
      w.innerHTML = localSet(pick) ? `<b>${esc(s.name)}</b> is a program of its own.<small>Press Start — it opens in its own window. Add its web address (if it has one) to show it here.</small><button class="gold-btn sm ai-l-run">Start ${esc(s.name)}</button>`
        : '<b>Add your local AI</b> on the left page.';
      return;
    }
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
    const p = LOCALS.includes(pick) && !local(pick).url ? null : spot();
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
    } catch (e) { const m = e.message || String(e); if (m !== 'Nothing showing') say(m, true); shown = null; }   // closed while the book was in the tray: it opens again
    busy = false;
  }
  // leaving the chapter: hide it now, and the app core frees it if you don't come back within 20 s
  const hideNow = () => { shown = null; if (!api().demo) api().hide(true).catch(() => {}); };

  async function refresh() {
    try { st = await api().state(); } catch { return; }
    if (!L || !L.isConnected) return;
    renderBar();
    if (!editLocal) renderCards();      // not while you type in the local AI form
    renderFiles(); renderSigns();
  }
  function readForm() {
    if (!editLocal || !L) return;
    const v = (c) => (L.querySelector(c) || {}).value;
    editLocal.name = (v('.ai-l-name') ?? editLocal.name).trim(); editLocal.url = (v('.ai-l-url') ?? editLocal.url).trim();
  }
  function choose(id, go) {
    if (id !== pick) { pick = id; localStorage.setItem('twb-ai-pick', pick); renderCards(); renderBar(); }
    if (go) wantGo = go;
    sync();
  }

  /* ---------- mount ---------- */
  function mount(l, r) {
    L = l; R = r; window.HawkzySplit && window.HawkzySplit(L.querySelector('.ai-split'), 0); shown = null;
    loadUsage();
    exp = '';            // details only when you ask for them
    L.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      const a = api();
      const mt = e.target.closest('.ai-meter');
      if (mt) {
        e.stopPropagation();
        const id = mt.dataset.id;
        if (mt.classList.contains('own')) { if (id !== pick) { choose(id); renderCards(); return sync(); } return a.limitsAsk(id, id === 'gemini').catch(() => {}); }
        if (!mt.classList.contains('edit')) { limEdit = id; return renderCards(); }
        if (!b) return;
        if (b.classList.contains('ai-lim-read')) { limEdit = ''; if (id !== pick) { choose(id); sync(); } renderCards(); return setTimeout(() => a.limitsAsk(id, true).catch(() => {}), id === pick ? 0 : 1500); }
        const all = myLimits();
        if (b.classList.contains('ai-lim-save')) { const n = Math.round(+mt.querySelector('.ai-lim-n').value), h = Math.round(+mt.querySelector('.ai-lim-h').value); if (n > 0 && h > 0) all[id] = [n, h]; }
        if (b.classList.contains('ai-lim-def')) delete all[id];
        if (b.classList.contains('ai-lim-zero')) { try { usage = (await a.usageReset(id)) || {}; } catch {} delete usage[id]; }
        localStorage.setItem('twb-ai-limits', JSON.stringify(all)); limEdit = ''; return renderCards();
      }
      if (b && b.classList.contains('ai-rb')) {
        const id = b.dataset.ai, was = editLocal && editLocal.id;
        if (editLocal) { editLocal = null; shown = null; }
        if (LOCALS.includes(id) && !localSet(id)) { if (was === id) { renderCards(); return sync(); } return openForm(id); }
        exp = exp === id && !was ? '' : id;
        choose(id); renderCards(); return sync();
      }
      if (b && b.classList.contains('ai-l-fnd')) { readForm(); const x = (foundAi || [])[+b.dataset.i]; if (x) { if (x.url) editLocal.url = x.url; if (x.exe) editLocal.exe = x.exe; if (!editLocal.name) editLocal.name = x.name; } return renderCards(); }
      const slot = (b && b.closest('.ai-card') && LOCALS.includes(b.closest('.ai-card').dataset.id) && b.closest('.ai-card').dataset.id) || (editLocal && editLocal.id) || 'local';
      if (b && b.classList.contains('ai-l-add')) return openForm(slot);
      if (b && b.classList.contains('ai-l-edit')) return openForm(slot);
      if (b && b.classList.contains('ai-l-cancel')) { editLocal = null; renderCards(); return sync(); }
      if (b && b.classList.contains('ai-l-pre')) { readForm(); editLocal.url = b.dataset.u; if (!editLocal.name) editLocal.name = b.dataset.n.replace(/ \(.*\)$/, ''); return renderCards(); }
      if (b && b.classList.contains('ai-l-pick')) { readForm(); const f = await a.localPick().catch(() => null); if (f) { editLocal.exe = f; if (!editLocal.name) editLocal.name = f.split('\\').pop().replace(/\.(exe|lnk|bat|cmd)$/i, ''); } return renderCards(); }
      if (b && (b.classList.contains('ai-l-logo') || b.classList.contains('ai-l-nologo'))) {
        readForm();
        try { const r2 = await a.localLogo(b.classList.contains('ai-l-nologo'), slot); if (r2) st = { ...st, [slot]: r2 }; } catch (err) { say(err.message || String(err), true); }
        return renderCards();
      }
      if (b && b.classList.contains('ai-l-noexe')) { readForm(); editLocal.exe = ''; return renderCards(); }
      if (b && (b.classList.contains('ai-l-save') || b.classList.contains('ai-l-del'))) {
        if (b.classList.contains('ai-l-save')) readForm(); else editLocal = { id: slot, name: '', url: '', exe: '' };
        try {
          const r2 = await a.localSet(editLocal.name, editLocal.url, editLocal.exe, slot);
          st = { ...st, [slot]: r2 }; editLocal = null; shown = null;
          say(r2 && (r2.url || r2.exe) ? `${r2.name} is saved.` : 'Local AI removed.');
          if (r2 && (r2.url || r2.exe)) pick = slot; else if (pick === slot) pick = 'chatgpt';
          exp = ''; localStorage.setItem('twb-ai-pick', pick);
          renderCards(); renderBar(); sync();
        } catch (err) { say(err.message || String(err), true); }
        return;
      }
      if (b && b.classList.contains('ai-l-run')) { try { await a.localRun(slot); say(`Starting ${local(slot).name || 'your local AI'}…`); } catch (err) { say(err.message || String(err), true); } return; }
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
          b.classList.add('sure', 'armed'); b.textContent = 'Sure? All of them';
          return setTimeout(() => renderSigns(), 3500);
        }
        b.disabled = true; b.textContent = 'Signing out…';
        shown = null;
        const res = await a.forget().catch(() => ({ done: false }));
        say(res.done ? 'Signed out of all of them.' : 'Signed out — the rest is cleaned up next time the book starts.');
        refresh(); sync();
        return;
      }
      const card = e.target.closest('.ai-card');
      if (card && !b && !e.target.closest('input') && !card.classList.contains('ai-localadd') && !card.classList.contains('ai-localform')) choose(card.dataset.id);
    });
    // a logo that can't load (offline): the letter instead
    L.addEventListener('error', (e) => { const i = e.target; if (i && i.classList && i.classList.contains('ai-logo')) { badLogo.add(i.getAttribute('src')); const m = i.parentElement; m.classList.remove('logo'); m.textContent = i.dataset.mono || ''; } }, true);
    L.addEventListener('keydown', (e) => { if (e.target.matches('input')) { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation(); if (e.key === 'Enter') L.querySelector('.ai-l-save')?.click(); return; } const c = e.target.closest('.ai-card'); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); choose(c.dataset.id); } });
    R.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('ai-l-run')) { api().localRun(pick).then(() => say(`Starting ${local(pick).name || 'your local AI'}…`)).catch((err) => say(err.message || String(err), true)); return; }
      if (b.classList.contains('ai-signbar')) { wantGo = 'signin'; return sync(); }
      if (b.classList.contains('ai-go')) { wantGo = b.dataset.go; sync(); }
      if (b.classList.contains('ai-theme')) { localStorage.setItem('twb-ai-theme', themed() ? '0' : '1'); renderBar(); shown = null; sync(); }
      else if (b.classList.contains('ai-pop')) { hideNow(); api().open(pick, '').catch((err) => say(err.message || String(err), true)); }
    });
    if (!window.__twbAiEvents) {
      window.__twbAiEvents = true;
      const a = api();
      a.onChanged && a.onChanged(() => refresh());
      a.onUsage && a.onUsage(() => loadUsage());
      setInterval(() => { if (L && L.isConnected && !editLocal && !limEdit) renderCards(); }, 60000);   // a message drops out of the window
      // leaving the chapter: step aside at once, before the page turns
      document.addEventListener('click', (e) => { if (e.target.closest('#menu, .close-book, .sb-close')) hideNow(); }, true);
    }
    // a question sent from another chapter (Hardware's "Ask an AI"): show that AI with the question typed in
    const ask = window.__twbAiAsk; window.__twbAiAsk = null;
    if (ask && Date.now() - ask.at < 15000 && SERVICES.some((s) => s.id === ask.id)) {
      pick = ask.id; localStorage.setItem('twb-ai-pick', pick); wantGo = 'ask:' + ask.q;
      if (api().demo) say('In the app, ' + (SERVICES.find((s) => s.id === pick) || {}).name + ' opens here with your question typed in.');
    }
    render();
    refresh();
    clearInterval(timer);
    timer = setInterval(() => {
      if (!L.isConnected) { clearInterval(timer); hideNow(); return; }
      sync();
    }, 250);
    const slow = setInterval(() => { if (!L.isConnected) return clearInterval(slow); if (!document.hidden) refresh(); }, 30000);
  }

  window.MenuAI = { left, right, mount };
})();
