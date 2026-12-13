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
    a.onStatus(ocrStatus); a.onLines(ocrLines); a.onRegion((r) => { ocrS.region = r; paintOcr(); });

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
  const DEF_T = { button: 'left', kind: 'single', rate: 10, unit: 'cps', where: 'cursor', point: null, stop: 'never', stopValue: 100 };
  const DEF_M = { steps: [], loops: 1, speed: 1 };
  let ck = load('twb-clk', { tab: 'timer', profile: 'Untitled', timer: { ...DEF_T }, macro: { ...DEF_M } });
  ck.timer = { ...DEF_T, ...ck.timer }; ck.macro = { ...DEF_M, ...ck.macro };
  let profiles = load('twb-clk-profiles', {});
  let clkSet = { hotkey: 'F7', guard: true }, clkSt = { state: 'idle', count: 0 };
  const keep = () => save('twb-clk', ck);

  function leftClk() {
    return `
      <section class="pane cv-main only-clk">
        <div class="pane-head clk-head">
          <div class="tabs clk-tabs"><button class="chip" data-m="timer">Timer</button><button class="chip" data-m="macro">Macro</button></div>
          <div class="clk-prof">
            <select class="clk-psel" title="Profile"></select>
            <button class="ico clk-psave" title="Save profile">✓</button>
            <button class="ico clk-pdel" title="Delete profile">×</button>
          </div>
        </div>
        <div class="pane-body clk-body">
          <div class="clk-timer">
            <div class="clk-line"><span>Click</span>
              <select class="clk-btn"><option value="left">Left</option><option value="right">Right</option><option value="middle">Middle</option></select>
              <select class="clk-kind"><option value="single">Single</option><option value="double">Double</option><option value="triple">Triple</option></select></div>
            <div class="clk-line"><span>at</span><input class="clk-rate" type="number" min="0.1" step="any">
              <select class="clk-unit"><option value="cps">cps</option><option value="ms">ms apart</option></select></div>
            <div class="clk-line"><span>at</span>
              <select class="clk-where"><option value="cursor">the cursor</option><option value="point">a fixed spot</option></select>
              <button class="chip clk-pickpt" hidden>⌖ <span class="clk-pt">Pick</span></button></div>
            <div class="clk-line"><span>Stop</span>
              <select class="clk-stop"><option value="never">never</option><option value="clicks">after clicks</option><option value="time">after seconds</option></select>
              <input class="clk-stopv" type="number" min="1" step="1" hidden></div>
          </div>
          <div class="clk-macro">
            <div class="clk-rec">
              <button class="chip clk-recbtn">● Record</button>
              <span class="clk-recinfo">No macro recorded</span>
            </div>
            <div class="clk-line"><span>Repeat</span><input class="clk-loops" type="number" min="0" step="1"><small>times (0 = until stopped)</small></div>
            <div class="clk-line"><span>Speed</span>
              <select class="clk-speed"><option value="0.5">0.5×</option><option value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option><option value="4">4×</option></select></div>
            <p class="tool-note">Record captures mouse clicks and keys with their timing. Stop recording with the button or your hotkey.</p>
          </div>
          <button class="gold-btn clk-go">Start <kbd class="clk-hk">F7</kbd></button>
          <div class="clk-msg"></div>
        </div>
      </section>`;
  }
  function rightClk() {
    return `
      <div class="panes only-clk" data-split="clk">
        <section class="pane">
          <div class="pane-head"><h3>Status</h3><span class="ocr-lamp clk-lamp"></span></div>
          <div class="pane-body">
            <div class="stats">
              <div class="stat"><label>State</label><b class="clk-state">Idle</b><small class="clk-why"></small></div>
              <div class="stat"><label>Clicks / steps</label><b class="clk-count">0</b><small class="clk-rate-v"></small></div>
              <div class="stat"><label>Clicks this session</label><b class="clk-sess">0</b><small>since the book started</small></div>
              <div class="stat"><label>Clicks in total</label><b class="clk-total">0</b><small>all time</small></div>
            </div>
            <div class="frm two clk-frm">
              <label>Start / stop key<select class="clk-hotkey">${['F6', 'F7', 'F8', 'F9', 'F10'].map((k) => `<option>${k}</option>`).join('')}</select></label>
            </div>
            <label class="tg-row"><span><b>Game guard</b><small>Pauses while a game from your Gaming library, a Steam / Epic / Riot / EA / Ubisoft / Xbox game, or a protected (anti-cheat) program is in front.</small></span>${sw('clk-guard', true)}</label>
            <p class="tool-note clk-fair">Made for desktop chores, idle and clicker games. Using an autoclicker in online games can break their rules and get an account banned — you are responsible for where you use it.</p>
          </div>
        </section>
        <div class="splitter"><svg><use href="#divider"/></svg></div>
        <section class="pane">
          <div class="pane-head"><h3>Macro steps</h3><button class="chip clk-clear">Clear</button></div>
          <div class="pane-body"><ul class="list clk-steps"></ul></div>
        </section>
      </div>`;
  }

  const VKN = { 1: 'Left mouse', 2: 'Right mouse', 4: 'Middle mouse', 8: 'Backspace', 9: 'Tab', 13: 'Enter', 27: 'Esc', 32: 'Space', 37: '←', 38: '↑', 39: '→', 40: '↓', 46: 'Delete',
    160: 'Shift', 161: 'Right Shift', 162: 'Ctrl', 163: 'Right Ctrl', 164: 'Alt', 165: 'Alt Gr', 91: 'Win' };
  const keyName = (vk) => VKN[vk] || (vk >= 48 && vk <= 90 ? String.fromCharCode(vk) : vk >= 112 && vk <= 123 ? 'F' + (vk - 111) : vk >= 96 && vk <= 105 ? 'Num ' + (vk - 96) : 'Key ' + vk);
  function paintSteps() {
    const s = ck.macro.steps, ul = R.querySelector('.clk-steps');
    const total = s.reduce((a, x) => a + x[4], 0);
    L.querySelector('.clk-recinfo').textContent = s.length ? `${s.length} steps · ${(total / 1000).toFixed(1)} s` : 'No macro recorded';
    if (!s.length) { ul.innerHTML = '<li class="empty">Record a macro on the Macro tab</li>'; return; }
    const shown = s.slice(0, 400);
    ul.innerHTML = shown.map((x, i) => {
      const [t, vk, px, py, d] = x, mouse = t <= 2;
      return `<li data-i="${i}"><span class="row-n">${i + 1}</span><span class="txt">${esc(keyName(vk))} ${t % 2 ? 'down' : 'up'}${mouse ? `<small>at ${px}, ${py}</small>` : ''}</span><span class="badge">+${d} ms</span><button class="del show" title="Remove step">×</button></li>`;
    }).join('') + (s.length > shown.length ? `<li class="empty">…and ${s.length - shown.length} more</li>` : '');
  }
  function paintClk() {
    L.querySelectorAll('.clk-tabs .chip').forEach((b) => b.classList.toggle('on', b.dataset.m === ck.tab));
    L.querySelector('.clk-body').dataset.m = ck.tab;
    const t = ck.timer;
    L.querySelector('.clk-btn').value = t.button; L.querySelector('.clk-kind').value = t.kind;
    L.querySelector('.clk-rate').value = t.rate; L.querySelector('.clk-unit').value = t.unit;
    L.querySelector('.clk-where').value = t.where;
    L.querySelector('.clk-pickpt').hidden = t.where !== 'point';
    L.querySelector('.clk-pt').textContent = t.point ? `${t.point.x}, ${t.point.y}` : 'Pick';
    L.querySelector('.clk-stop').value = t.stop;
    const sv = L.querySelector('.clk-stopv'); sv.hidden = t.stop === 'never'; sv.value = t.stopValue;
    L.querySelector('.clk-loops').value = ck.macro.loops; L.querySelector('.clk-speed').value = String(ck.macro.speed);
    const busy = clkSt.state !== 'idle', rec = clkSt.state === 'recording';
    const go = L.querySelector('.clk-go');
    go.innerHTML = `${busy && !rec ? 'Stop' : ck.tab === 'macro' ? 'Play' : 'Start'} <kbd>${esc(clkSet.hotkey)}</kbd>`;
    go.classList.toggle('stop', busy && !rec); go.disabled = rec;
    L.querySelector('.clk-recbtn').textContent = rec ? '■ Stop recording' : '● Record';
    L.querySelector('.clk-recbtn').classList.toggle('armed', rec);
    const sel = L.querySelector('.clk-psel'), names = Object.keys(profiles).sort();
    if (!names.includes(ck.profile)) names.unshift(ck.profile);
    sel.innerHTML = names.map((n) => `<option ${n === ck.profile ? 'selected' : ''}>${esc(n)}</option>`).join('') + '<option value="__new">+ New profile…</option>';
    R.querySelector('.clk-hotkey').value = clkSet.hotkey;
    const g = R.querySelector('.clk-guard'); g.checked = clkSet.guard; g.parentElement.classList.toggle('on', clkSet.guard);
    const names2 = { idle: 'Idle', clicking: 'Clicking', playing: 'Playing macro', recording: 'Recording' };
    const st = R.querySelector('.clk-state');
    st.textContent = clkSt.paused ? 'Paused' : names2[clkSt.state] || clkSt.state;
    st.classList.toggle('live', busy && !clkSt.paused);
    R.querySelector('.clk-why').textContent = clkSt.paused ? `Game guard: ${clkSt.why || 'a game is in front'}` : '';
    R.querySelector('.clk-count').textContent = Number(clkSt.count || 0).toLocaleString();
    R.querySelector('.clk-sess').textContent = Number(clkSt.sess || 0).toLocaleString();
    R.querySelector('.clk-total').textContent = Number(clkSt.total || 0).toLocaleString();
    R.querySelector('.clk-lamp').classList.toggle('on', busy && !clkSt.paused);
    const cps = t.unit === 'ms' ? 1000 / Math.max(10, t.rate) : t.rate;
    const real = Number(clkSt.rate) || 0;
    R.querySelector('.clk-rate-v').textContent = busy && !rec && real > 0
      ? `Actual ${real >= 100 ? Math.round(real) : real.toFixed(1)} per second`
      : ck.tab === 'timer' ? `Target ${(+cps.toFixed(2)).toLocaleString()} per second${t.kind !== 'single' ? ` · ${t.kind}` : ''}` : '';
  }
  function msg(text, bad) { const m = L.querySelector('.clk-msg'); m.textContent = text || ''; m.classList.toggle('neg', !!bad); }
  async function mountClk() {
    const a = api().clicker;
    paintSteps();
    if (a) {
      try { const g = await a.get(); clkSet = g.settings; clkSt = g.status; if (!g.windows) msg('The autoclicker only works on Windows', true); } catch {}
      a.set({ tab: ck.tab }).catch(() => {});
      a.onStatus((s) => { clkSt = s; if (s.hotkey) clkSet.hotkey = s.hotkey; if (s.error) msg(s.error, true); paintClk(); });
      a.onRecorded((steps) => { ck.macro.steps = steps; keep(); paintSteps(); msg(steps.length ? `Recorded ${steps.length} steps` : 'Nothing was recorded'); });
    } else msg('Only available in the Windows app', true);
    paintClk();

    L.querySelector('.clk-tabs').onclick = (e) => { const b = e.target.closest('.chip'); if (!b || clkSt.state !== 'idle') return; ck.tab = b.dataset.m; keep(); a && a.set({ tab: ck.tab }).catch(() => {}); msg(''); paintClk(); };
    const bind = (sel, key, conv = (x) => x, obj = () => ck.timer) => { L.querySelector(sel).onchange = (e) => { obj()[key] = conv(e.target.value); keep(); paintClk(); }; };
    bind('.clk-btn', 'button'); bind('.clk-kind', 'kind'); bind('.clk-unit', 'unit'); bind('.clk-where', 'where'); bind('.clk-stop', 'stop');
    bind('.clk-rate', 'rate', (x) => Math.max(0.1, Math.min(10000, +x || 10)));
    bind('.clk-stopv', 'stopValue', (x) => Math.max(1, Math.round(+x || 1)));
    bind('.clk-loops', 'loops', (x) => Math.max(0, Math.min(100000, Math.round(+x || 0))), () => ck.macro);
    bind('.clk-speed', 'speed', (x) => +x || 1, () => ck.macro);
    L.querySelector('.clk-pickpt').onclick = async () => { if (!a) return; const p = await a.pick().catch(() => null); if (p) { ck.timer.point = p; keep(); paintClk(); } };
    L.querySelector('.clk-go').onclick = async () => {
      if (!a) return;
      msg('');
      try {
        if (clkSt.state !== 'idle') return await a.stop();
        if (ck.tab === 'macro') await a.play(ck.macro); else await a.start(ck.timer);
      } catch (e) { msg(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true); }
    };
    L.querySelector('.clk-recbtn').onclick = async () => {
      if (!a) return;
      try {
        if (clkSt.state === 'recording') { const r = await a.stopRecord(); ck.macro.steps = r.steps || []; keep(); paintSteps(); }
        else if (clkSt.state === 'idle') { msg(`Recording… press ${clkSet.hotkey} or this button to stop`); await a.record(); }
      } catch (e) { msg(String(e.message || e), true); }
    };
    // profiles
    L.querySelector('.clk-psel').onchange = (e) => {
      let n = e.target.value;
      if (n === '__new') {
        const base = 'Profile'; let i = Object.keys(profiles).length + 1; while (profiles[`${base} ${i}`]) i++;
        n = `${base} ${i}`; profiles[n] = { timer: { ...ck.timer }, macro: { ...ck.macro } }; save('twb-clk-profiles', profiles);
        msg(`Created "${n}" — double-click the name to rename`);
      }
      ck.profile = n;
      if (profiles[n]) { ck.timer = { ...DEF_T, ...profiles[n].timer }; ck.macro = { ...DEF_M, ...profiles[n].macro }; }
      keep(); paintClk(); paintSteps();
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
      inp.onkeydown = (e) => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
      inp.onblur = () => done(true);
    };
    L.querySelector('.clk-psave').onclick = () => { profiles[ck.profile] = { timer: { ...ck.timer }, macro: { ...ck.macro } }; save('twb-clk-profiles', profiles); msg(`Saved "${ck.profile}"`); paintClk(); };
    L.querySelector('.clk-pdel').onclick = () => { if (!profiles[ck.profile]) return; delete profiles[ck.profile]; save('twb-clk-profiles', profiles); ck.profile = 'Untitled'; keep(); msg('Profile deleted'); paintClk(); };
    // right side
    R.querySelector('.clk-hotkey').onchange = (e) => a && a.set({ hotkey: e.target.value }).then((r) => { clkSet = r.settings; paintClk(); }).catch(() => {});
    R.querySelector('.clk-guard').onchange = (e) => a && a.set({ guard: e.target.checked }).then((r) => { clkSet = r.settings; paintClk(); }).catch(() => {});
    R.querySelector('.clk-clear').onclick = () => { ck.macro.steps = []; keep(); paintSteps(); };
    R.querySelector('.clk-steps').addEventListener('click', (e) => {
      const li = e.target.closest('li[data-i]'); if (!li || !e.target.classList.contains('del')) return;
      ck.macro.steps.splice(+li.dataset.i, 1); keep(); paintSteps();
    });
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
    _keyName: keyName
  };
})();
