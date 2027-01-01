/* =========================================================
   CHAPTER IV — Handy Tools: OCR translator + Autoclicker
   (the engines run in the main process: tools.js)
   ========================================================= */
(() => {
  const api = () => window.hawkzy || {};
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sw = (cls, on) => `<label class="sw ${on ? 'on' : ''}"><input type="checkbox" class="${cls}" ${on ? 'checked' : ''}><i></i></label>`;
  // the 10 languages read most in online chats (all read at once; the best reading wins per line)
  const LANGS = [['en-US', 'EN', 'English'], ['zh-CN', 'ZH', '中文'], ['es-ES', 'ES', 'Español'], ['ru-RU', 'RU', 'Русский'], ['pt-BR', 'PT', 'Português'],
    ['de-DE', 'DE', 'Deutsch'], ['fr-FR', 'FR', 'Français'], ['ja-JP', 'JA', '日本語'], ['ko-KR', 'KO', '한국어'], ['tr-TR', 'TR', 'Türkçe']];
  let L, R;

  /* ================= OCR TRANSLATOR ================= */
  let ocrS = { region: null, target: 'en', provider: 'google', langs: LANGS.map((l) => l[0]), interval: 1000, upscale: 200, place: 'over',
    opacity: 0.9, fontSize: 14, maxLines: 8, showOriginal: false, hotkeys: true };
  let ocrRun = false, ocrAvail = null, hasKey = false;

  function leftOcr() {
    return `
      <section class="pane cv-main only-ocr">
        <div class="pane-head"><h3>OCR Translator</h3><span class="ocr-lamp" title="Status"></span></div>
        <div class="pane-body ocr-body">
          <div class="ocr-status"><b class="ocr-st">Stopped</b><small class="ocr-ms"></small></div>
          <div class="ocr-area">
            <div class="ocr-area-txt"><label>Screen area</label><span class="ocr-area-v">None selected yet</span></div>
            <button class="chip ocr-pick" title="Alt+Shift+R">▢ Select area</button>
          </div>
          <button class="gold-btn ocr-go">Start <kbd>Alt+Shift+A</kbd></button>
          <svg class="page-div"><use href="#divider"/></svg>
          <div class="ocr-sec"><label>Reads (auto-detect)</label><span class="ocr-miss"></span></div>
          <div class="ocr-langs">${LANGS.map(([t, s, n]) => `<button class="ocr-lang" data-t="${t}" title="${n}"><b>${s}</b><small>${n}</small><i></i></button>`).join('')}</div>
          <div class="ocr-install-row" hidden><button class="chip ocr-install">Install missing languages</button><small>One admin prompt · from Windows Update</small></div>
          <div class="frm two ocr-frm">
            <label>Translate to<select class="ocr-target"><option value="en">English</option></select></label>
            <label>Service<select class="ocr-prov"><option value="google">Google (free)</option><option value="deepl">DeepL (own key)</option></select></label>
            <label class="span2 ocr-keyrow" hidden>DeepL key<input class="ocr-key" type="password" placeholder="Paste your DeepL API key (free keys end with :fx)" autocomplete="off" spellcheck="false"></label>
          </div>
        </div>
      </section>`;
  }
  function rightOcr() {
    return `
      <div class="panes only-ocr" data-split="ocr">
        <section class="pane">
          <div class="pane-head"><h3>Live translation</h3><span class="ocr-count"></span></div>
          <div class="pane-body"><ul class="list ocr-lines"><li class="empty">Select an area and press Start</li></ul></div>
        </section>
        <div class="splitter"><svg><use href="#divider"/></svg></div>
        <section class="pane">
          <div class="pane-head"><h3>Overlay &amp; reading</h3></div>
          <div class="pane-body">
            <div class="frm two">
              <label>Overlay<select class="ocr-place"><option value="over">On top of the area</option><option value="below">Just below the area</option></select></label>
              <label>Max lines<input class="ocr-max" type="number" min="1" max="30"></label>
              <label>Opacity <span class="ocr-v ocr-op-v"></span><input class="ocr-op" type="range" min="30" max="100" step="5"></label>
              <label>Text size <span class="ocr-v ocr-fs-v"></span><input class="ocr-fs" type="range" min="9" max="28"></label>
              <label>Scan every <span class="ocr-v ocr-int-v"></span><input class="ocr-int" type="range" min="300" max="5000" step="100"></label>
              <label>Sharpen (upscale) <span class="ocr-v ocr-up-v"></span><input class="ocr-up" type="range" min="100" max="400" step="25"></label>
            </div>
            <label class="tg-row"><span>Show the original under each line</span>${sw('ocr-orig', false)}</label>
            <label class="tg-row"><span>Hotkeys Alt+Shift+A / S / R</span>${sw('ocr-hk', true)}</label>
            <p class="tool-note">The overlay never grows past the area you chose, lets every click pass straight through, and is hidden from screenshots, OBS and Discord streams. Only the text is sent to the translation service — never the picture.</p>
          </div>
        </section>
      </div>`;
  }

  function ocrSet(p) { const a = api().ocr; if (!a) return; a.set(p).then((r) => { if (r) { ocrS = r.settings; hasKey = r.hasKey; paintOcr(); } }).catch(() => {}); }
  function paintOcr() {
    const r = ocrS.region;
    L.querySelector('.ocr-area-v').textContent = r ? `${r.width} × ${r.height} at ${r.x}, ${r.y}` : 'None selected yet';
    const go = L.querySelector('.ocr-go');
    go.innerHTML = ocrRun ? 'Stop <kbd>Alt+Shift+S</kbd>' : 'Start <kbd>Alt+Shift+A</kbd>';
    go.classList.toggle('stop', ocrRun);
    L.querySelector('.ocr-lamp').classList.toggle('on', ocrRun);
    L.querySelectorAll('.ocr-lang').forEach((b) => {
      const t = b.dataset.t, on = ocrS.langs.includes(t);
      const inst = !ocrAvail || ocrAvail.some((a) => a.toLowerCase().split('-')[0] === t.slice(0, 2));
      b.classList.toggle('on', on); b.classList.toggle('missing', !inst);
      b.title = `${b.querySelector('small').textContent}${inst ? '' : ' — not installed in Windows yet'}`;
    });
    const missing = ocrAvail ? LANGS.filter(([t]) => ocrS.langs.includes(t) && !ocrAvail.some((a) => a.toLowerCase().split('-')[0] === t.slice(0, 2))).map((l) => l[0]) : [];
    L.querySelector('.ocr-miss').textContent = missing.length ? `${missing.length} missing` : ocrAvail ? 'all installed ✓' : '';
    L.querySelector('.ocr-miss').classList.toggle('neg', missing.length > 0);
    L.querySelector('.ocr-install-row').hidden = !missing.length;
    L.querySelector('.ocr-target').value = ocrS.target;
    L.querySelector('.ocr-prov').value = ocrS.provider;
    L.querySelector('.ocr-keyrow').hidden = ocrS.provider !== 'deepl';
    L.querySelector('.ocr-key').placeholder = hasKey ? 'Key saved (encrypted) — paste to replace' : 'Paste your DeepL API key (free keys end with :fx)';
    R.querySelector('.ocr-place').value = ocrS.place;
    R.querySelector('.ocr-max').value = ocrS.maxLines;
    R.querySelector('.ocr-op').value = Math.round(ocrS.opacity * 100); R.querySelector('.ocr-op-v').textContent = Math.round(ocrS.opacity * 100) + '%';
    R.querySelector('.ocr-fs').value = ocrS.fontSize; R.querySelector('.ocr-fs-v').textContent = ocrS.fontSize + ' px';
    R.querySelector('.ocr-int').value = ocrS.interval; R.querySelector('.ocr-int-v').textContent = (ocrS.interval / 1000).toFixed(1) + ' s';
    R.querySelector('.ocr-up').value = ocrS.upscale; R.querySelector('.ocr-up-v').textContent = ocrS.upscale + '%';
    [['.ocr-orig', ocrS.showOriginal], ['.ocr-hk', ocrS.hotkeys]].forEach(([c, on]) => { const i = R.querySelector(c); i.checked = on; i.parentElement.classList.toggle('on', on); });
  }
  function ocrStatus(s) {
    if (!L) return;
    if (typeof s.running === 'boolean') ocrRun = s.running;
    const st = L.querySelector('.ocr-st');
    st.textContent = s.status || (ocrRun ? 'Live' : 'Stopped');
    st.classList.toggle('neg', /^(problem|no ocr|ocr stopped)/i.test(s.status || ''));
    L.querySelector('.ocr-ms').textContent = ocrRun && s.ms ? `last pass ${s.ms} ms` : '';
    paintOcr();
  }
  function ocrLines(lines) {
    const ul = R.querySelector('.ocr-lines');
    R.querySelector('.ocr-count').textContent = lines.length ? `${lines.length} line${lines.length > 1 ? 's' : ''}` : '';
    if (!lines.length) { ul.innerHTML = `<li class="empty">${ocrRun ? 'No text found in the area yet' : 'Select an area and press Start'}</li>`; return; }
    ul.innerHTML = lines.map((l) => `<li><span class="badge ${l.failed ? 'neg' : l.same ? '' : 'live'}">${esc(l.failed ? '!' : String(l.lang || '?').slice(0, 3).toUpperCase())}</span>
      <span class="txt">${esc(l.text)}${l.same || l.failed ? '' : `<small>${esc(l.orig)}</small>`}</span></li>`).join('');
  }
  async function mountOcr() {
    const a = api().ocr;
    if (!a) { L.querySelector('.ocr-st').textContent = 'Only available in the Windows app'; return; }
    try {
      const g = await a.get();
      ocrS = g.settings; hasKey = g.hasKey; ocrRun = g.running; ocrAvail = g.langsAvail;
      // English for everyone, plus the language this PC's Windows is set to
      if (Array.isArray(g.targets)) L.querySelector('.ocr-target').innerHTML = g.targets.map((t) => `<option value="${esc(t.code)}">${esc(t.name)}${t.code === 'en' ? '' : ' (your Windows language)'}</option>`).join('');
      paintOcr(); ocrStatus({ status: g.windows ? g.status : 'Only works on Windows', running: g.running }); ocrLines(g.lines || []);
      if (g.windows && !ocrAvail) a.langs().then((r) => { if (r && r.tags) { ocrAvail = r.tags; paintOcr(); } }).catch(() => {});
    } catch {}
    if (!window.__twbOcrOn) { window.__twbOcrOn = true; a.onStatus(ocrStatus); a.onLines(ocrLines); a.onRegion((r) => { ocrS.region = r; if (L && L.isConnected) paintOcr(); }); }

    L.querySelector('.ocr-pick').onclick = () => a.select().then((r) => { if (r) { ocrS.region = r; paintOcr(); } }).catch(() => {});
    L.querySelector('.ocr-go').onclick = async () => {
      if (ocrRun) return a.stop();
      if (!ocrS.region) { const r = await a.select().catch(() => null); if (!r) return; ocrS.region = r; }
      const res = await a.start().catch((e) => ({ error: e.message }));
      if (res && res.error) ocrStatus({ status: res.error });
    };
    L.querySelector('.ocr-langs').addEventListener('click', (e) => {
      const b = e.target.closest('.ocr-lang'); if (!b) return;
      const t = b.dataset.t, langs = ocrS.langs.includes(t) ? ocrS.langs.filter((x) => x !== t) : [...ocrS.langs, t];
      if (!langs.length) return;                               // keep at least one
      ocrSet({ langs: LANGS.map((l) => l[0]).filter((x) => langs.includes(x)) });
    });
    L.querySelector('.ocr-install').onclick = async (e) => {
      const btn = e.target, missing = LANGS.filter(([t]) => ocrS.langs.includes(t) && !(ocrAvail || []).some((x) => x.toLowerCase().split('-')[0] === t.slice(0, 2))).map((l) => l[0]);
      btn.disabled = true; btn.textContent = 'Installing… (approve the admin prompt)';
      const r = await a.install(missing).catch((er) => ({ error: er.message }));
      btn.disabled = false; btn.textContent = 'Install missing languages';
      if (r && r.error) ocrStatus({ status: 'Problem: ' + r.error });
      const l = await a.langs().catch(() => null); if (l && l.tags) { ocrAvail = l.tags; paintOcr(); }
    };
    L.querySelector('.ocr-target').onchange = (e) => ocrSet({ target: e.target.value });
    L.querySelector('.ocr-prov').onchange = (e) => ocrSet({ provider: e.target.value });
    L.querySelector('.ocr-key').onchange = (e) => { ocrSet({ deeplKey: e.target.value.trim() }); e.target.value = ''; };
    R.querySelector('.ocr-place').onchange = (e) => ocrSet({ place: e.target.value });
    R.querySelector('.ocr-max').onchange = (e) => ocrSet({ maxLines: Math.max(1, Math.min(30, Math.round(+e.target.value || 8))) });
    const live = (sel, out, key, f, fmt) => {
      const i = R.querySelector(sel);
      i.oninput = () => { R.querySelector(out).textContent = fmt(+i.value); };
      i.onchange = () => ocrSet({ [key]: f(+i.value) });
    };
    live('.ocr-op', '.ocr-op-v', 'opacity', (x) => x / 100, (x) => x + '%');
    live('.ocr-fs', '.ocr-fs-v', 'fontSize', (x) => x, (x) => x + ' px');
    live('.ocr-int', '.ocr-int-v', 'interval', (x) => x, (x) => (x / 1000).toFixed(1) + ' s');
    live('.ocr-up', '.ocr-up-v', 'upscale', (x) => x, (x) => x + '%');
    R.querySelector('.ocr-orig').onchange = (e) => ocrSet({ showOriginal: e.target.checked });
    R.querySelector('.ocr-hk').onchange = (e) => ocrSet({ hotkeys: e.target.checked });
  }

  /* ================= AUTOCLICKER ================= */
  const DEF_T = { button: 'left', kind: 'single', rate: 10, unit: 'cps', where: 'cursor', point: null, points: [], stop: 'never', stopValue: 100, jitter: 0, spread: 0, hold: 0, delay: 0 };
  let ck = load('twb-clk', { profile: 'Untitled', timer: { ...DEF_T } });
  ck.timer = { ...DEF_T, ...ck.timer }; ck.tab = 'timer';
  if (!Array.isArray(ck.timer.points)) ck.timer.points = [];
  let profiles = load('twb-clk-profiles', {});
  let clkSet = { hotkey: 'F7', guard: true }, clkSt = { state: 'idle', count: 0 };
  // every change goes to the clicker itself too: it follows while it clicks, and the hotkey starts with what you see
  let sent = '', sendT = 0;
  const push = () => {
    const a = window.hawkzy && window.hawkzy.clicker, t = JSON.stringify(ck.timer);
    if (!a || !a.config || t === sent) return;
    a.config(ck.timer).then(() => { sent = t; if (clkErr) { clkErr = false; msg(''); } }).catch((e) => { if (clkSt.state !== 'idle') { clkErr = true; msg(String(e.message || e), true); } });
  };
  let clkErr = false;
  const keep = () => { save('twb-clk', ck); clearTimeout(sendT); sendT = setTimeout(push, 40); };
  const hist = [];                                   // the real clicks per second, last minute (the graph)
  const PRESETS = [
    ['Idle game', 'Fast clicks where the cursor is', '⚡', { kind: 'single', rate: 20, unit: 'cps', where: 'cursor', jitter: 0, spread: 0, hold: 0, stop: 'never' }],
    ['Like a person', '4 a second, uneven timing and spot', '✋', { kind: 'single', rate: 4, unit: 'cps', jitter: 30, spread: 3, hold: 0, stop: 'never' }],
    ['Hold it down', 'Keeps the button pressed until you stop', '⏬', { kind: 'hold', where: 'cursor', stop: 'never', delay: 0 }],
    ['Every second', 'One click a second, for chores', '⏱', { kind: 'single', rate: 1000, unit: 'ms', jitter: 0, spread: 0, stop: 'never' }],
    ['Double-click', 'A double-click every second', '⧉', { kind: 'double', rate: 1, unit: 'cps', jitter: 0, stop: 'never' }],
    ['100 clicks', '10 a second, then stops by itself', '💯', { kind: 'single', rate: 10, unit: 'cps', stop: 'clicks', stopValue: 100 }],
  ];
  const ICK = {
    mouse: '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="6"/><path d="M12 2.5v7M6 9.5h12"/></svg>',
    click: '<svg viewBox="0 0 24 24"><path d="M9 9l11 4-5 2-2 5z"/><path d="M5 3l1.5 3M2 7l3 1M9 2v3"/></svg>',
    speed: '<svg viewBox="0 0 24 24"><path d="M4 17a8 8 0 1116 0"/><path d="M12 17l4-6"/></svg>',
    where: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/></svg>',
    stop: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><rect x="9" y="9" width="6" height="6" rx="1"/></svg>',
    human: '<svg viewBox="0 0 24 24"><path d="M3 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0"/></svg>',
  };
  const card = (ico, title, body, cls = '') => `<div class="clk-card ${cls}"><div class="clk-ch"><i>${ICK[ico]}</i><b>${title}</b></div>${body}</div>`;
  const seg = (cls, opts) => `<div class="clk-seg ${cls}">${opts.map(([v, n, t]) => `<button class="chip" data-v="${v}" ${t ? `title="${t}"` : ''}>${n}</button>`).join('')}</div>`;
  const slide = (cls, label, min, max, step, unit) => `<label class="clk-sl"><span>${label}</span><b class="${cls}-v"></b><input type="range" class="${cls}" min="${min}" max="${max}" step="${step}"></label>`;

  function leftClk() {
    return `
      <section class="pane cv-main only-clk clk-page">
        <div class="pane-head clk-head">
          <h3>Autoclicker</h3>
          <div class="clk-prof">
            <select class="clk-psel" title="Profile — double-click to rename"></select>
            <button class="ico clk-psave" title="Save profile">✓</button>
            <button class="ico clk-pdel" title="Delete profile">×</button>
          </div>
        </div>
        <div class="pane-body clk-body">
          <div class="clk-hero">
            <div class="clk-pad">
              <svg class="clk-ring" viewBox="0 0 120 120"><defs><linearGradient id="clkg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--gold-hi)"/><stop offset="1" stop-color="var(--gold-lo)"/></linearGradient></defs>
                <circle class="clk-r0" cx="60" cy="60" r="52"/><circle class="clk-r1" cx="60" cy="60" r="52" pathLength="100"/></svg>
              <i class="clk-wave"></i><i class="clk-wave w2"></i>
              <div class="clk-pnum"><b class="clk-big">10</b><small class="clk-bigu">clicks a second</small></div>
            </div>
            <div class="clk-hside">
              <div class="clk-sum"></div>
              <button class="gold-btn clk-go">Start <kbd class="clk-hk">F7</kbd></button>
              <div class="clk-msg"></div>
            </div>
          </div>
          <div class="clk-cards">
            ${card('mouse', 'Button', `<div class="clk-mouse" role="group" aria-label="Mouse button">
                <svg viewBox="0 0 60 84"><path class="clk-mb" data-v="left" d="M30 4C15 4 6 14 6 28v4h23V4z"/><path class="clk-mb" data-v="right" d="M31 4v28h23v-4C54 14 45 4 31 4z"/>
                <rect class="clk-mb mid" data-v="middle" x="26" y="12" width="8" height="14" rx="4"/><path class="clk-mbody" d="M6 33h48v19c0 16-10 28-24 28S6 68 6 52z"/></svg>
                <span class="clk-mname"></span></div>`)}
            ${card('click', 'Click', seg('clk-kind', [['single', 'Single'], ['double', 'Double'], ['triple', 'Triple'], ['hold', 'Hold', 'Press and keep it held down until you stop']]) + `<div class="clk-hint clk-khint"></div>`)}
            ${card('speed', 'Speed', `<div class="clk-rrow"><input class="clk-rate" type="number" min="0.1" step="any"><select class="clk-unit"><option value="cps">per second</option><option value="ms">ms apart</option></select></div>
                <input type="range" class="clk-rs" min="0" max="100" step="1">
                <div class="clk-pre">${[1, 5, 10, 20, 50].map((v) => `<button class="chip" data-r="${v}">${v}/s</button>`).join('')}</div>`, 'clk-speedc')}
            ${card('where', 'Where', seg('clk-where', [['cursor', 'Cursor', 'Wherever the mouse is'], ['point', 'One spot'], ['points', 'Several spots', 'Clicks the spots one after another']]) + `
                <div class="clk-spots"></div>`)}
            ${card('stop', 'Stop', seg('clk-stop', [['never', 'When I stop it'], ['clicks', 'After clicks'], ['time', 'After time']]) + `
                <div class="clk-rrow clk-stoprow"><input class="clk-stopv" type="number" min="1" step="1"><span class="clk-stopu"></span></div>`)}
            ${card('human', 'Feel human', slide('clk-jit', 'Random timing', 0, 50, 5) + slide('clk-spr', 'Random spot', 0, 30, 1) + slide('clk-hold', 'Hold each click', 0, 200, 5) + slide('clk-del', 'Start after', 0, 10, 1), 'clk-humanc')}
          </div>
        </div>
      </section>`;
  }
  function rightClk() {
    return `
      <div class="panes only-clk clk-page" data-split="clk">
        <section class="pane">
          <div class="pane-head"><h3>Live</h3><span class="ocr-lamp clk-lamp"></span></div>
          <div class="pane-body">
            <div class="clk-graph"><svg viewBox="0 0 300 70" preserveAspectRatio="none"><defs><linearGradient id="clkf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--gold)" stop-opacity=".45"/><stop offset="1" stop-color="var(--gold)" stop-opacity="0"/></linearGradient></defs>
              <path class="clk-gfill" d=""/><path class="clk-gline" d=""/></svg><span class="clk-gmax"></span><span class="clk-glbl">clicks a second · last minute</span></div>
            <div class="stats clk-stats">
              <div class="stat"><label>State</label><b class="clk-state">Idle</b><small class="clk-why"></small></div>
              <div class="stat"><label>Clicks</label><b class="clk-count">0</b><small class="clk-rate-v"></small></div>
              <div class="stat"><label>This session</label><b class="clk-sess">0</b><small>since the book started</small></div>
              <div class="stat"><label>All time</label><b class="clk-total">0</b><small>clicks in total</small></div>
            </div>
          </div>
        </section>
        <div class="splitter"><svg><use href="#divider"/></svg></div>
        <section class="pane">
          <div class="pane-head"><h3>Quick start</h3></div>
          <div class="pane-body">
            <div class="clk-presets">${PRESETS.map(([n, d, ic], i) => `<button class="clk-preset" data-p="${i}"><i>${ic}</i><b>${n}</b><small>${d}</small></button>`).join('')}</div>
            <div class="frm two clk-frm">
              <label>Start / stop key<select class="clk-hotkey">${['F6', 'F7', 'F8', 'F9', 'F10'].map((k) => `<option>${k}</option>`).join('')}</select></label>
            </div>
            <label class="tg-row"><span><b>Game guard</b><small>Pauses while a game from your Gaming library, a Steam / Epic / Riot / EA / Ubisoft / Xbox game, or a protected (anti-cheat) program is in front.</small></span>${sw('clk-guard', true)}</label>
            <p class="tool-note clk-fair">Made for desktop chores, idle and clicker games. Using an autoclicker in online games can break their rules and get an account banned — you are responsible for where you use it.</p>
          </div>
        </section>
      </div>`;
  }

  // the speed slider: 0.5 to 100 clicks a second, more room for the slow end
  const rsTo = (p) => +(0.5 * Math.pow(200, p / 100)).toPrecision(2);
  const rsFrom = (cps) => Math.round(Math.log(Math.max(0.5, Math.min(100, cps)) / 0.5) / Math.log(200) * 100);
  const cpsOf = (t) => (t.kind === 'hold' ? 0 : t.unit === 'ms' ? 1000 / Math.max(2, t.rate) : t.rate);
  const fmtN = (n) => (n >= 100 ? Math.round(n) : +n.toFixed(n < 10 ? 1 : 0)).toLocaleString();
  function sumText(t) {
    const btn = { left: 'Left', right: 'Right', middle: 'Middle' }[t.button];
    const what = t.kind === 'hold' ? `Holds the ${btn.toLowerCase()} button down` : `${{ single: 'Single', double: 'Double', triple: 'Triple' }[t.kind]} ${btn.toLowerCase()}-clicks, ${fmtN(cpsOf(t))} a second`;
    const where = t.where === 'point' ? (t.point ? ` at ${t.point.x}, ${t.point.y}` : ' at a spot (pick it)') : t.where === 'points' ? ` on ${t.points.length} spots in turn` : ' where the cursor is';
    const stop = t.stop === 'clicks' && t.kind !== 'hold' ? `, stops after ${(+t.stopValue).toLocaleString()} clicks` : t.stop === 'time' ? `, stops after ${t.stopValue} s` : '';
    const h = [t.jitter ? `±${t.jitter}% timing` : '', t.spread ? `±${t.spread} px` : '', t.delay ? `starts after ${t.delay} s` : ''].filter(Boolean).join(' · ');
    return `<b>${what}${where}${stop}.</b>${h ? `<small>${h}</small>` : ''}`;
  }
  function paintGraph() {
    const g = R.querySelector('.clk-graph'); if (!g) return;
    const max = Math.max(5, ...hist), W = 300, H = 70, n = 60;
    const pts = hist.map((v, i) => [W - (hist.length - 1 - i) * (W / (n - 1)), H - 4 - (v / max) * (H - 10)]);
    const line = pts.length ? 'M' + pts.map((p) => p.map((x) => x.toFixed(1)).join(',')).join(' L') : '';
    g.querySelector('.clk-gline').setAttribute('d', line);
    g.querySelector('.clk-gfill').setAttribute('d', pts.length > 1 ? `${line} L${pts[pts.length - 1][0].toFixed(1)},${H} L${pts[0][0].toFixed(1)},${H} Z` : '');
    g.querySelector('.clk-gmax').textContent = fmtN(max);
  }
  function paintClk() {
    const t = ck.timer, busy = clkSt.state !== 'idle', live = busy && !clkSt.paused;
    const on = (sel, v) => L.querySelectorAll(`${sel} [data-v]`).forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    on('.clk-mouse', t.button); on('.clk-kind', t.kind); on('.clk-where', t.where); on('.clk-stop', t.stop);
    L.querySelector('.clk-mname').textContent = { left: 'Left button', right: 'Right button', middle: 'Middle (wheel)' }[t.button];
    L.querySelector('.clk-khint').textContent = t.kind === 'hold' ? 'Pressed down once and held until you stop it — for mining, charging, dragging.' : '';
    const hold = t.kind === 'hold';
    L.querySelector('.clk-speedc').classList.toggle('off', hold);
    const rate = L.querySelector('.clk-rate'); if (document.activeElement !== rate) rate.value = t.rate;
    L.querySelector('.clk-unit').value = t.unit;
    L.querySelector('.clk-rs').value = rsFrom(cpsOf(t) || 1);
    L.querySelectorAll('.clk-pre [data-r]').forEach((b) => b.classList.toggle('on', t.unit === 'cps' && +b.dataset.r === +t.rate));
    const spots = L.querySelector('.clk-spots');
    spots.innerHTML = t.where === 'cursor' ? '<div class="clk-hint">Clicks wherever the mouse pointer is.</div>'
      : t.where === 'point' ? `<button class="chip clk-pickpt">⌖ ${t.point ? `${t.point.x}, ${t.point.y} — pick again` : 'Pick the spot on the screen'}</button>`
      : `<div class="clk-plist">${t.points.map((p, i) => `<span class="clk-pt"><i>${i + 1}</i>${p.x}, ${p.y}<button data-rm="${i}" title="Remove">×</button></span>`).join('')}</div>
         <button class="chip clk-pickpt" ${t.points.length >= 20 ? 'disabled' : ''}>⌖ Add a spot</button>${t.points.length < 2 ? '<small class="clk-hint">Pick two or more — they are clicked one after another.</small>' : ''}`;
    const sv = L.querySelector('.clk-stopv'), row = L.querySelector('.clk-stoprow');
    row.hidden = t.stop === 'never'; if (document.activeElement !== sv) sv.value = t.stopValue;
    L.querySelector('.clk-stopu').textContent = t.stop === 'time' ? 'seconds' : 'clicks';
    const sl = (c, v, txt) => { L.querySelector('.' + c).value = v; L.querySelector(`.${c}-v`).textContent = txt; };
    sl('clk-jit', t.jitter, t.jitter ? `±${t.jitter} %` : 'Off'); sl('clk-spr', t.spread, t.spread ? `±${t.spread} px` : 'Off');
    sl('clk-hold', t.hold, t.hold ? `${t.hold} ms` : 'Auto'); sl('clk-del', t.delay, t.delay ? `${t.delay} s` : 'At once');
    // the pad
    const real = Number(clkSt.rate) || 0;
    L.querySelector('.clk-big').textContent = hold ? (busy ? 'Held' : 'Hold') : fmtN(busy && real > 0 ? real : cpsOf(t));
    L.querySelector('.clk-bigu').textContent = hold ? `${t.button} button` : busy && real > 0 ? 'clicks a second now' : 'clicks a second';
    L.querySelector('.clk-pad').classList.toggle('run', live);
    L.querySelector('.clk-pad').classList.toggle('paused', busy && !!clkSt.paused);
    L.querySelector('.clk-pad').style.setProperty('--clk-beat', `${Math.max(0.12, Math.min(2, 1 / Math.max(0.5, cpsOf(t) || 1)))}s`);
    L.querySelector('.clk-r1').style.strokeDasharray = `${hold ? 100 : Math.max(3, rsFrom(cpsOf(t)))} 100`;
    L.querySelector('.clk-sum').innerHTML = sumText(t);
    const go = L.querySelector('.clk-go');
    go.innerHTML = `${busy ? 'Stop' : 'Start'} <kbd>${esc(clkSet.hotkey)}</kbd>`;
    go.classList.toggle('stop', busy);
    const sel = L.querySelector('.clk-psel'), names = Object.keys(profiles).sort();
    if (!names.includes(ck.profile)) names.unshift(ck.profile);
    sel.innerHTML = names.map((n) => `<option ${n === ck.profile ? 'selected' : ''}>${esc(n)}</option>`).join('') + '<option value="__new">+ New profile…</option>';
    R.querySelector('.clk-hotkey').value = clkSet.hotkey;
    const g = R.querySelector('.clk-guard'); g.checked = clkSet.guard; g.parentElement.classList.toggle('on', clkSet.guard);
    const st = R.querySelector('.clk-state');
    st.textContent = clkSt.paused ? 'Paused' : { idle: 'Idle', clicking: hold ? 'Holding' : 'Clicking', playing: 'Playing', recording: 'Recording' }[clkSt.state] || clkSt.state;
    st.classList.toggle('live', live);
    R.querySelector('.clk-why').textContent = clkSt.paused ? `Game guard: ${clkSt.why || 'a game is in front'}` : '';
    R.querySelector('.clk-count').textContent = Number(clkSt.count || 0).toLocaleString();
    R.querySelector('.clk-sess').textContent = Number(clkSt.sess || 0).toLocaleString();
    R.querySelector('.clk-total').textContent = Number(clkSt.total || 0).toLocaleString();
    R.querySelector('.clk-lamp').classList.toggle('on', live);
    R.querySelector('.clk-rate-v').textContent = busy && real > 0 ? `${fmtN(real)} a second now` : busy ? '' : `Aim: ${hold ? 'hold' : fmtN(cpsOf(t)) + ' a second'}`;
  }
  function msg(text, bad) { const m = L.querySelector('.clk-msg'); m.textContent = text || ''; m.classList.toggle('neg', !!bad); }
  let clkTick = null;
  async function mountClk() {
    const a = api().clicker;
    if (a) {
      try { const g = await a.get(); clkSet = g.settings; clkSt = g.status; if (!g.windows) msg('The autoclicker only works on Windows', true); } catch {}
      a.set({ tab: 'timer' }).catch(() => {});
      if (!window.__twbClkOn) window.__twbClkOn = (a.onStatus((s) => { clkSt = s; if (s.hotkey) clkSet.hotkey = s.hotkey; if (s.error) msg(s.error, true); if (L.isConnected) paintClk(); }), true);      // once: the page itself is made again at every visit
    } else msg('Only available in the Windows app', true);
    paintClk(); paintGraph(); sent = ''; push();
    clearInterval(clkTick);
    clkTick = setInterval(() => {
      if (!L.isConnected || !L.querySelector('.clk-graph') && !R.querySelector('.clk-graph')) { clearInterval(clkTick); return; }
      hist.push(clkSt.state === 'clicking' && !clkSt.paused ? Number(clkSt.rate) || 0 : 0); if (hist.length > 60) hist.shift();
      paintGraph();
    }, 1000);

    const set = (k, v) => { ck.timer[k] = v; keep(); paintClk(); };
    const segOn = (sel, k) => { L.querySelector(sel).onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) set(k, b.dataset.v); }; };
    segOn('.clk-kind', 'kind'); segOn('.clk-where', 'where'); segOn('.clk-stop', 'stop');
    L.querySelector('.clk-mouse').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) set('button', b.dataset.v); };
    L.querySelector('.clk-rate').oninput = (e) => { const v = +e.target.value; if (v >= 0.1 && v <= 100000) set('rate', v); };
    L.querySelector('.clk-rate').onchange = (e) => set('rate', Math.max(0.1, Math.min(100000, +e.target.value || 10)));
    L.querySelector('.clk-unit').onchange = (e) => { const c = cpsOf(ck.timer); ck.timer.unit = e.target.value; ck.timer.rate = e.target.value === 'ms' ? Math.round(1000 / c) : +c.toFixed(2); keep(); paintClk(); };
    L.querySelector('.clk-rs').oninput = (e) => { const c = rsTo(+e.target.value); ck.timer.rate = ck.timer.unit === 'ms' ? Math.round(1000 / c) : c; if (ck.timer.kind === 'hold') ck.timer.kind = 'single'; keep(); paintClk(); };
    L.querySelector('.clk-pre').onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; ck.timer.unit = 'cps'; ck.timer.rate = +b.dataset.r; if (ck.timer.kind === 'hold') ck.timer.kind = 'single'; keep(); paintClk(); };
    L.querySelector('.clk-stopv').onchange = (e) => set('stopValue', Math.max(1, Math.round(+e.target.value || 1)));
    [['clk-jit', 'jitter'], ['clk-spr', 'spread'], ['clk-hold', 'hold'], ['clk-del', 'delay']].forEach(([c, k]) => { L.querySelector('.' + c).oninput = (e) => set(k, +e.target.value); });
    L.querySelector('.clk-spots').onclick = async (e) => {
      const rm = e.target.closest('[data-rm]');
      if (rm) { ck.timer.points.splice(+rm.dataset.rm, 1); keep(); return paintClk(); }
      if (!e.target.closest('.clk-pickpt') || !a) return;
      msg('Click the spot on the screen…');
      const p = await a.pick().catch(() => null); msg('');
      if (!p) return;
      if (ck.timer.where === 'points') ck.timer.points = [...ck.timer.points, p].slice(0, 20); else ck.timer.point = p;
      keep(); paintClk();
    };
    L.querySelector('.clk-go').onclick = async () => {
      if (!a) return;
      msg('');
      try {
        if (clkSt.state !== 'idle') return await a.stop();
        if (ck.timer.delay) msg(`Starting in ${ck.timer.delay} s — move the mouse where it should click`);
        await a.start(ck.timer);
      } catch (e) { msg(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); }
    };
    // quick start
    R.querySelector('.clk-presets').onclick = (e) => {
      const b = e.target.closest('[data-p]'); if (!b) return;
      const [n, , , p] = PRESETS[+b.dataset.p];
      ck.timer = { ...ck.timer, ...p }; keep(); paintClk(); msg(`“${n}” is set — press Start or ${clkSet.hotkey}`);
    };
    // profiles
    L.querySelector('.clk-psel').onchange = (e) => {
      let n = e.target.value;
      if (n === '__new') {
        const base = 'Profile'; let i = Object.keys(profiles).length + 1; while (profiles[`${base} ${i}`]) i++;
        n = `${base} ${i}`; profiles[n] = { timer: { ...ck.timer } }; save('twb-clk-profiles', profiles);
        msg(`Created "${n}" — double-click the name to rename`);
      }
      ck.profile = n;
      if (profiles[n]) ck.timer = { ...DEF_T, ...profiles[n].timer };
      keep(); paintClk();
    };
    L.querySelector('.clk-psel').ondblclick = () => {
      const box = L.querySelector('.clk-prof');
      if (box.querySelector('input')) return;
      const inp = document.createElement('input'); inp.className = 'clk-pname'; inp.maxLength = 40; inp.value = ck.profile;
      box.prepend(inp); inp.focus(); inp.select();
      const done = (ok) => {
        const n = inp.value.trim().slice(0, 40); inp.remove();
        if (!ok || !n || n === ck.profile) return;
        if (profiles[ck.profile]) { profiles[n] = profiles[ck.profile]; delete profiles[ck.profile]; save('twb-clk-profiles', profiles); }
        ck.profile = n; keep(); paintClk();
      };
      inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
      inp.onblur = () => done(true);
    };
    L.querySelector('.clk-psave').onclick = () => { profiles[ck.profile] = { timer: { ...ck.timer } }; save('twb-clk-profiles', profiles); msg(`Saved "${ck.profile}"`); paintClk(); };
    L.querySelector('.clk-pdel').onclick = () => { if (!profiles[ck.profile]) return; delete profiles[ck.profile]; save('twb-clk-profiles', profiles); ck.profile = 'Untitled'; keep(); msg('Profile deleted'); paintClk(); };
    R.querySelector('.clk-hotkey').onchange = (e) => a && a.set({ hotkey: e.target.value }).then((r) => { clkSet = r.settings; paintClk(); }).catch(() => {});
    R.querySelector('.clk-guard').onchange = (e) => a && a.set({ guard: e.target.checked }).then((r) => { clkSet = r.settings; paintClk(); }).catch(() => {});
  }

  window.HandyExtra = {
    left: () => leftOcr() + leftClk(),
    right: () => rightOcr() + rightClk(),
    mount(left, right) {
      L = left; R = right;
      R.querySelectorAll('.panes[data-split="ocr"], .panes[data-split="clk"]').forEach((p) => window.HawkzySplit && window.HawkzySplit(p));
      mountOcr(); mountClk();
    },
    // exposed for the tests
    _rs: { rsTo, rsFrom }
  };
})();
