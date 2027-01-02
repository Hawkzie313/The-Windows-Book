/* =========================================================
   Software › Video edit
   Open (or drop) clips, mark parts and join them with transitions; give it a look
   (the same sliders and looks as Photo edit), speed, turn / flip, text, fades and
   volume; save as MP4, MKV, MOV, WebM or GIF. The look is previewed live; the work
   is done by the app core (videocut.rs / videoedit.rs). Originals are never changed.
   ========================================================= */
(() => {
  const api = () => (window.hawkzy && window.hawkzy.video) || null;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  // 75.4 -> "1:15.4"
  const fmt = (s) => { s = Math.max(0, s || 0); const m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`; };
  // "1:15.4" / "75.4" / "1:02:03" -> seconds
  const parse = (t) => {
    const parts = String(t).trim().replace(',', '.').split(':').map(Number);
    if (!parts.length || parts.some((x) => !Number.isFinite(x) || x < 0)) return null;
    return parts.reduce((a, x) => a * 60 + x, 0);
  };
  // the same sliders and looks as Photo edit
  const ADJ = [
    ['Light', [['exposure', 'Exposure', -100, 100], ['bright', 'Brightness', -100, 100], ['contrast', 'Contrast', -100, 100], ['fade', 'Fade', 0, 100]]],
    ['Colour', [['sat', 'Saturation', -100, 100], ['temp', 'Temperature', -100, 100], ['tint', 'Tint', -100, 100], ['hue', 'Hue', -180, 180]]],
    ['Effects', [['vignette', 'Vignette', 0, 100], ['blur', 'Blur', 0, 100], ['sharpen', 'Sharpen', 0, 100], ['grain', 'Grain', 0, 100], ['sepia', 'Sepia', 0, 100], ['gray', 'Black & white', 0, 100]]],
  ];
  const ZERO = Object.fromEntries(ADJ.flatMap(([, l]) => l.map(([k]) => [k, 0])));
  const LOOKS = [
    ['none', 'Original', {}], ['gold', 'Golden', { temp: 35, sat: 12, contrast: 8, vignette: 25 }], ['royal', 'Royal', { tint: 30, temp: -12, contrast: 14, vignette: 35, sat: 8 }],
    ['mono', 'Mono', { gray: 100, contrast: 12 }], ['noir', 'Noir', { gray: 100, contrast: 45, exposure: -10, vignette: 45, grain: 18 }], ['sepia', 'Sepia', { sepia: 80, fade: 10, vignette: 20 }],
    ['vintage', 'Vintage', { fade: 30, sat: -25, temp: 25, grain: 25, vignette: 30 }], ['vivid', 'Vivid', { sat: 40, contrast: 18, sharpen: 25 }], ['cool', 'Cool', { temp: -40, sat: 5 }],
    ['warm', 'Warm', { temp: 45, exposure: 5 }], ['dream', 'Dream', { blur: 6, fade: 25, tint: 20, exposure: 10 }], ['night', 'Night', { exposure: -25, temp: -45, contrast: 20, sat: -20 }],
  ];
  const TRANS = [['cut', 'Straight cut'], ['fade', 'Fade'], ['fadeblack', 'Fade through black'], ['fadewhite', 'Fade through white'], ['dissolve', 'Dissolve'], ['wipeleft', 'Wipe left'], ['wiperight', 'Wipe right'],
    ['slideleft', 'Slide left'], ['slideright', 'Slide right'], ['circleopen', 'Circle open'], ['circleclose', 'Circle close'], ['radial', 'Clock wipe'], ['pixelize', 'Pixelate'], ['zoomin', 'Zoom in']];
  const FORMATS = [['mp4', 'MP4', 'Plays everywhere'], ['mkv', 'MKV', 'For editing'], ['mov', 'MOV', 'For Apple'], ['webm', 'WebM', 'Small, for the web'], ['gif', 'GIF', 'No sound, loops']];
  const SPEEDS = [0.25, 0.5, 1, 1.5, 2, 4];
  // the edit: parts to join and everything done to them
  const E = load('twb-vedit', {});
  const ed = Object.assign({ look: 'none', a: { ...ZERO }, trans: 'cut', tsecs: 1, speed: 1, rotate: 0, flipH: false, flipV: false, fadeIn: 0, fadeOut: 0, volume: 100,
    text: '', tpos: 'bottom', tsize: 'm', tcolor: 'gold', tsecs2: 0, format: 'mp4', size: '', panel: 'parts' }, E, { a: { ...ZERO, ...(E.a || {}) } });
  const keepEd = () => { const { text, ...rest } = ed; save('twb-vedit', rest); };
  let parts = [];                               // [{ ticket, name, start, end }]
  const plain = () => parts.length <= 1 && ed.look === 'none' && Object.values(ed.a).every((x) => !x) && ed.speed === 1 && !ed.rotate && !ed.flipH && !ed.flipV
    && !ed.fadeIn && !ed.fadeOut && ed.volume === 100 && !ed.text.trim() && !ed.size && ed.format === ((clip && (clip.name.match(/\.([^.]+)$/) || [])[1] || 'mp4').toLowerCase().replace('m4v', 'mp4'));
  let L, R, V;                                  // pages + the <video>
  let clip = null, inT = 0, outT = 0, dur = 0, busy = false, previewing = false;
  const opts = load('twb-vcut', { mode: 'precise', sound: true });

  const left = () => `
    <section class="pane cv-main only-cut">
      <div class="pane-head"><h3>Video edit</h3><button class="chip vc-open">Open clip…</button></div>
      <div class="pane-body vc-body">
        <div class="vc-stage">
          <div class="ve-frame"><video class="vc-video" preload="auto" playsinline hidden></video><i class="ve-vig"></i><b class="ve-text"></b></div>
          <svg class="ve-svg" width="0" height="0" aria-hidden="true"><filter id="ve-tt" color-interpolation-filters="sRGB"><feColorMatrix class="ve-cm" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"/><feComponentTransfer class="ve-ct"><feFuncR type="linear" slope="1" intercept="0"/><feFuncG type="linear" slope="1" intercept="0"/><feFuncB type="linear" slope="1" intercept="0"/></feComponentTransfer></filter></svg>
          <div class="vc-drop"><b>✂</b><span>Drop a clip here</span><small>or press “Open clip…” — mp4, mov, webm, mkv</small></div>
        </div>
        <div class="vc-info"><span class="vc-name"></span><span class="vc-now">0:00.0 / 0:00.0</span></div>
        <div class="vc-track" tabindex="0" aria-label="Timeline">
          <div class="vc-sel"></div><div class="vc-head"></div>
          <div class="vc-h vc-h-in" title="Start — drag, or press I"></div><div class="vc-h vc-h-out" title="End — drag, or press O"></div>
        </div>
        <div class="vc-ctrls">
          <button class="ico vc-b" data-a="toIn" title="Go to start">⇤</button>
          <button class="ico vc-b" data-a="back" title="Back 1 s (Shift+←)">−1s</button>
          <button class="ico vc-b vc-play" data-a="play" title="Play / pause (Space)">▶</button>
          <button class="ico vc-b" data-a="fwd" title="Forward 1 s (Shift+→)">+1s</button>
          <button class="ico vc-b" data-a="toOut" title="Go to end">⇥</button>
          <span class="vc-gap"></span>
          <button class="chip vc-b" data-a="setIn" title="Start here (I)">[ Start here</button>
          <button class="chip vc-b" data-a="setOut" title="End here (O)">End here ]</button>
          <button class="chip vc-b" data-a="preview" title="Play only the cut part (P)">▶ Preview cut</button>
        </div>
        <div class="ve-strip"><span class="muted-s">Parts</span><div class="ve-parts"></div><button class="chip ve-add" title="Add the part between Start and End (A)">＋ Add this part</button></div>
        <small class="vc-keys">Space play · I start · O end · P preview · A add part · ← → 0.1 s · Shift 1 s</small>
      </div>
    </section>`;

  const right = () => `
    <div class="panes only-cut" data-split="cut">
      <section class="pane">
        <div class="pane-head"><div class="seg ve-tabs"><button class="chip" data-p="parts">Parts</button><button class="chip" data-p="look">Look</button><button class="chip" data-p="fx">Effects</button><button class="chip" data-p="save">Save</button></div><span class="vc-len"></span></div>
        <div class="pane-body ve-body">
          <div class="ve-p" data-p="parts">
            <div class="frm two">
              <label>Start<input class="vc-in" type="text" inputmode="decimal" spellcheck="false" placeholder="0:00.0"></label>
              <label>End<input class="vc-out" type="text" inputmode="decimal" spellcheck="false" placeholder="0:00.0"></label>
            </div>
            <button class="chip ve-add2">＋ Add this part</button>
            <div class="sub-h">Between the parts</div>
            <div class="rc-line"><select class="ve-trans">${TRANS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></div>
            <div class="rc-line"><span class="muted-s">Length</span><div class="seg ve-tsecs">${[0.5, 1, 2].map((x) => `<button class="chip" data-v="${x}">${x} s</button>`).join('')}</div></div>
            <p class="tool-note ve-pnote"></p>
          </div>
          <div class="ve-p" data-p="look">
            <div class="ve-looks">${LOOKS.map(([k, n]) => `<button class="ve-look" data-look="${k}"><span>${n}</span></button>`).join('')}</div>
            ${ADJ.map(([h, l]) => `<div class="sub-h">${h}</div>${l.map(([k, n, lo, hi]) => `<div class="aps-vol ve-adj"><span class="muted-s">${n}</span><input type="range" min="${lo}" max="${hi}" step="1" data-k="${k}"><output></output></div>`).join('')}`).join('')}
            <button class="chip ve-reset">Reset the look</button>
          </div>
          <div class="ve-p" data-p="fx">
            <div class="sub-h">Speed</div>
            <div class="seg ve-speed">${SPEEDS.map((x) => `<button class="chip" data-v="${x}">${x}×</button>`).join('')}</div>
            <div class="sub-h">Turn &amp; flip</div>
            <div class="seg ve-turn"><button class="chip" data-t="l" title="Turn left">⟲ Left</button><button class="chip" data-t="r" title="Turn right">⟳ Right</button><button class="chip" data-t="h" title="Mirror">⇋ Mirror</button><button class="chip" data-t="v" title="Upside down">⇅ Flip</button></div>
            <div class="sub-h">Fade</div>
            <div class="rc-line"><span class="muted-s">In</span><div class="seg ve-fin">${[0, 0.5, 1, 2].map((x) => `<button class="chip" data-v="${x}">${x ? x + ' s' : 'None'}</button>`).join('')}</div></div>
            <div class="rc-line"><span class="muted-s">Out</span><div class="seg ve-fout">${[0, 0.5, 1, 2].map((x) => `<button class="chip" data-v="${x}">${x ? x + ' s' : 'None'}</button>`).join('')}</div></div>
            <div class="sub-h">Sound</div>
            <label class="tg-row"><span>Keep the sound</span><label class="sw"><input type="checkbox" class="vc-sound"><i></i></label></label>
            <div class="aps-vol ve-volw"><span class="muted-s">Volume</span><input type="range" min="0" max="200" step="5" class="ve-vol"><output></output></div>
            <div class="sub-h">Text</div>
            <input class="ve-text-in" type="text" maxlength="200" spellcheck="true" placeholder="A title, a name, a score…">
            <div class="rc-line"><span class="muted-s">Where</span><div class="seg ve-tpos"><button class="chip" data-v="top">Top</button><button class="chip" data-v="middle">Middle</button><button class="chip" data-v="bottom">Bottom</button></div></div>
            <div class="rc-line"><span class="muted-s">Size</span><div class="seg ve-tsize"><button class="chip" data-v="s">S</button><button class="chip" data-v="m">M</button><button class="chip" data-v="l">L</button></div>
              <span class="muted-s">Colour</span><div class="seg ve-tcol"><button class="chip" data-v="gold">Gold</button><button class="chip" data-v="white">White</button><button class="chip" data-v="black">Black</button></div></div>
            <div class="rc-line"><span class="muted-s">Shown</span><div class="seg ve-tsecs2">${[[0, 'All the time'], [3, 'First 3 s'], [5, 'First 5 s'], [10, 'First 10 s']].map(([v, n]) => `<button class="chip" data-v="${v}">${n}</button>`).join('')}</div></div>
          </div>
          <div class="ve-p" data-p="save">
            <div class="frm"><label>Name<input class="vc-fname" type="text" maxlength="120" spellcheck="false" placeholder="Name of the new video"><small class="vc-ext">.mp4</small></label></div>
            <div class="vc-dest"><span>Save to: <b class="vc-dir">the clip’s folder</b></span>
              <button class="chip vc-dirpick" title="Choose the folder new videos are saved in">Choose folder…</button>
              <button class="chip vc-dirsame" hidden title="Save next to the original clip">Same as clip</button></div>
            <div class="sub-h">Format</div>
            <div class="vc-modes ve-fmt">${FORMATS.map(([k, t, d]) => `<button class="vc-mode" data-f="${k}"><b>${t}</b><small>${d}</small></button>`).join('')}</div>
            <div class="rc-line"><span class="muted-s">Size</span><div class="seg ve-size">${[['', 'Original'], ['1080', '1080p'], ['720', '720p'], ['480', '480p']].map(([v, n]) => `<button class="chip" data-v="${v}">${n}</button>`).join('')}</div></div>
            <div class="vc-modes">
              <button class="vc-mode" data-m="precise"><b>Precise</b><small>Exact to the frame · re-made</small></button>
              <button class="vc-mode" data-m="fast"><b>Fast</b><small>Instant · only a plain cut</small></button>
            </div>
          </div>
          <button class="gold-btn vc-save" disabled>✂ Save video</button>
          <div class="ab-prog vc-prog" hidden><i style="width:0%"></i><span></span></div>
          <div class="vc-result" hidden></div>
          <p class="tool-note">Always saved as a new file — if the name is taken, a number is added. The originals are never changed.</p>
        </div>
      </section>
      <div class="splitter"><svg><use href="#divider"/></svg></div>
      <section class="pane">
        <div class="pane-head"><div class="seg vc-lists"><button class="chip on" data-l="rec">Recordings</button><button class="chip" data-l="cuts">Recent cuts</button></div></div>
        <div class="pane-body"><ul class="list vc-recs"><li class="empty">Recordings from the Recorder tab show up here</li></ul><ul class="list vc-recent" hidden><li class="empty">Your cuts show up here</li></ul></div>
      </section>
    </div>`;

  /* ---------- painting ---------- */
  const pct = (t) => (dur ? (t / dur) * 100 : 0);
  function paint() {
    if (!L) return;
    const t = V && !V.hidden ? V.currentTime : 0;
    L.querySelector('.vc-now').textContent = `${fmt(t)} / ${fmt(dur)}`;
    L.querySelector('.vc-head').style.left = pct(t) + '%';
    const sel = L.querySelector('.vc-sel');
    sel.style.left = pct(inT) + '%'; sel.style.width = Math.max(0, pct(outT) - pct(inT)) + '%';
    L.querySelector('.vc-h-in').style.left = pct(inT) + '%';
    L.querySelector('.vc-h-out').style.left = pct(outT) + '%';
    L.querySelector('.vc-play').textContent = V && !V.paused ? '❚❚' : '▶';
    L.querySelector('.vc-track').classList.toggle('off', !clip);
    const inI = R.querySelector('.vc-in'), outI = R.querySelector('.vc-out');
    if (document.activeElement !== inI) inI.value = clip ? fmt(inT) : '';
    if (document.activeElement !== outI) outI.value = clip ? fmt(outT) : '';
    R.querySelector('.vc-len').textContent = clip ? `${(outT - inT).toFixed(1)} s` : '';
    const fast = opts.mode === 'fast' && plain();
    R.querySelectorAll('.vc-mode[data-m]').forEach((b) => { b.classList.toggle('on', b.dataset.m === (plain() ? opts.mode : 'precise')); if (b.dataset.m === 'fast') b.disabled = !plain(); });
    const snd = R.querySelector('.vc-sound'); snd.checked = opts.sound; snd.parentElement.classList.toggle('on', opts.sound);
    const ready = parts.length > 0 || (clip && outT - inT >= 0.1);
    R.querySelector('.vc-save').disabled = !clip || busy || !ready || clip.canCut === false;
    R.querySelector('.vc-save').textContent = busy ? 'Saving…' : parts.length > 1 ? `✂ Save video (${parts.length} parts)` : '✂ Save video';
    R.querySelector('.vc-ext').textContent = fast && clip ? (clip.name.match(/\.[^.]+$/) || ['.mp4'])[0].toLowerCase() : '.' + ed.format;
    paintEdit();
    R.querySelector('.vc-dir').textContent = dest.saveName || 'the clip’s folder';
    R.querySelector('.vc-dir').title = dest.saveDir || '';
    R.querySelector('.vc-dirsame').hidden = !dest.saveDir;
  }
  let dest = { saveDir: '', saveName: '' };

  /* ---------- the edit: tabs, parts, look and effects ---------- */
  const segOn = (sel, v) => R.querySelectorAll(sel + ' .chip').forEach((b) => b.classList.toggle('on', String(b.dataset.v) === String(v)));
  function paintEdit() {
    if (!R) return;
    R.querySelectorAll('.ve-tabs .chip').forEach((b) => b.classList.toggle('on', b.dataset.p === ed.panel));
    R.querySelectorAll('.ve-p').forEach((p) => { p.hidden = p.dataset.p !== ed.panel; });
    // parts
    const strip = L.querySelector('.ve-parts');
    strip.innerHTML = parts.length ? parts.map((p, i) => `${i ? `<i class="ve-tr" title="${esc((TRANS.find((t) => t[0] === ed.trans) || [])[1] || '')}">${ed.trans === 'cut' ? '|' : '⟿'}</i>` : ''}<span class="ve-part" data-i="${i}" title="${esc(p.name)}"><b>${i + 1}</b>${fmt(p.start)}–${fmt(p.end)}
      <button class="ve-pmv" data-i="${i}" data-d="-1" title="Earlier" ${i ? '' : 'disabled'}>‹</button><button class="ve-pmv" data-i="${i}" data-d="1" title="Later" ${i < parts.length - 1 ? '' : 'disabled'}>›</button><button class="ve-pdel" data-i="${i}" title="Remove">✕</button></span>`).join('')
      : '<small class="muted-s">None yet — the part between Start and End is used. Add parts to join several.</small>';
    L.querySelector('.ve-add').disabled = !clip || outT - inT < 0.1;
    R.querySelector('.ve-add2').disabled = !clip || outT - inT < 0.1;
    R.querySelector('.ve-trans').value = ed.trans;
    segOn('.ve-tsecs', ed.tsecs);
    const total = parts.reduce((a, p) => a + p.end - p.start, 0);
    R.querySelector('.ve-pnote').textContent = parts.length > 1 ? `${parts.length} parts, ${(Math.max(0, total - (ed.trans === 'cut' ? 0 : ed.tsecs * (parts.length - 1))) / ed.speed).toFixed(1)} s in all. Parts can come from different clips — open another and add from it.` : 'Mark Start and End, then “Add this part”. Repeat for more parts, from this clip or others.';
    // look
    R.querySelectorAll('.ve-look').forEach((b) => b.classList.toggle('on', b.dataset.look === ed.look));
    R.querySelectorAll('.ve-adj input').forEach((r) => { if (document.activeElement !== r) r.value = ed.a[r.dataset.k] || 0; r.nextElementSibling.textContent = r.value; });
    // effects
    segOn('.ve-speed', ed.speed); segOn('.ve-fin', ed.fadeIn); segOn('.ve-fout', ed.fadeOut);
    R.querySelectorAll('.ve-turn .chip').forEach((b) => b.classList.toggle('on', (b.dataset.t === 'h' && ed.flipH) || (b.dataset.t === 'v' && ed.flipV)));
    const vol = R.querySelector('.ve-vol'); if (document.activeElement !== vol) vol.value = ed.volume; vol.nextElementSibling.textContent = vol.value + ' %'; vol.disabled = !opts.sound || ed.format === 'gif';
    const ti = R.querySelector('.ve-text-in'); if (document.activeElement !== ti) ti.value = ed.text;
    segOn('.ve-tpos', ed.tpos); segOn('.ve-tsize', ed.tsize); segOn('.ve-tcol', ed.tcolor); segOn('.ve-tsecs2', ed.tsecs2);
    // save
    R.querySelectorAll('.ve-fmt .vc-mode').forEach((b) => b.classList.toggle('on', b.dataset.f === ed.format));
    segOn('.ve-size', ed.size);
    preview();
  }
  // the live preview of the look, speed, turn / flip, volume and text
  function preview() {
    if (!L || !V) return;
    const a = ed.a, br = ((100 + a.bright) / 100) * Math.pow(2, a.exposure / 60);
    V.style.filter = `url(#ve-tt) brightness(${br}) contrast(${(100 + a.contrast) / 100}) saturate(${(100 + a.sat) / 100}) hue-rotate(${a.hue}deg) sepia(${a.sepia}%) grayscale(${a.gray}%)${a.blur ? ` blur(${(a.blur / 100) * 6}px)` : ''}`;
    const r = 1 + a.temp * 0.0012, g = 1 - a.tint * 0.001, b = 1 - a.temp * 0.0012;
    L.querySelector('.ve-cm').setAttribute('values', `${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0`);
    const f = a.fade / 100 * 0.35;
    L.querySelectorAll('.ve-ct > *').forEach((x) => { x.setAttribute('slope', 1 - f); x.setAttribute('intercept', f); });
    L.querySelector('.ve-vig').style.opacity = a.vignette / 100;
    const fr = L.querySelector('.ve-frame');
    fr.style.transform = `rotate(${ed.rotate}deg) scale(${ed.flipH ? -1 : 1}, ${ed.flipV ? -1 : 1})${ed.rotate % 180 ? ' scale(.56)' : ''}`;
    V.playbackRate = ed.speed; V.volume = Math.min(1, ed.volume / 100); V.muted = !opts.sound;
    const t = L.querySelector('.ve-text');
    t.textContent = ed.text; t.hidden = !ed.text.trim();
    t.dataset.pos = ed.tpos; t.dataset.size = ed.tsize; t.dataset.col = ed.tcolor;
  }
  function addPart() {
    if (!clip || outT - inT < 0.1 || parts.length >= 30) return;
    parts.push({ ticket: clip.ticket, name: clip.name, start: +inT.toFixed(3), end: +outT.toFixed(3) });
    paint();
  }
  function setEd(k, v) { ed[k] = v; keepEd(); paint(); }
  // a start past the end moves the end to the clip's end (and the other way round), so the next part is easy to mark
  function setIn(t) { if (t > outT - 0.1 && dur - t >= 0.1) outT = dur; inT = Math.max(0, Math.min(t, outT - 0.1)); paint(); }
  function setOut(t) { if (t < inT + 0.1 && t >= 0.1) inT = 0; outT = Math.min(dur, Math.max(t, inT + 0.1)); paint(); }
  function seek(t) { if (!V || V.hidden) return; V.currentTime = Math.max(0, Math.min(dur, t)); paint(); }

  async function show(c) {
    if (!c) return;
    if (c.error) return result(c.error, true);
    clip = c; previewing = false;
    V.hidden = false; L.querySelector('.vc-drop').hidden = true;
    L.querySelector('.vc-name').textContent = `${c.name} · ${c.mb} MB`;
    if (!parts.length || !R.querySelector('.vc-fname').value) R.querySelector('.vc-fname').value = c.name.replace(/\.[^.]+$/, '') + ' edit';   // suggested name — type your own
    V.src = c.url; V.load();
    result(c.canCut === false ? 'The cutting tool (ffmpeg) is missing — reinstall the book' : '', c.canCut === false);
  }
  function result(msg, bad, extra = '') {
    const r = R.querySelector('.vc-result');
    r.hidden = !msg; r.classList.toggle('bad', !!bad);
    r.innerHTML = msg ? `<span>${esc(msg)}</span>${extra}` : '';
  }
  async function renderRecent() {
    const a = api(); if (!a) return;
    const list = await a.recent().catch(() => []);
    const ul = R.querySelector('.vc-recent');
    if (!list.length) { ul.innerHTML = '<li class="empty">Your cuts show up here</li>'; return; }
    ul.innerHTML = list.map((r) => `<li><span class="txt">${esc(r.name)}<small>${esc(r.from)} → ${esc(r.to)} · ${esc(String(r.secs))} s · ${esc(String(r.mb))} MB${r.folder ? ` · ${esc(r.folder)}` : ''}</small></span>
      <button class="chip vc-showf" data-i="${r.i}" title="Show in folder">Folder</button></li>`).join('');
  }

  // recordings made with the Recorder tab: newest first, one click opens it here
  let lastRecs = null;
  async function renderRecs() {
    const r = window.hawkzy && window.hawkzy.rec; if (!r || !R) return;
    const list = await r.list().catch(() => []);
    const fresh = lastRecs && list[0] && !lastRecs.includes(list[0].name) ? list[0].name : '';
    lastRecs = list.map((x) => x.name);
    const ul = R.querySelector('.vc-recs');
    ul.innerHTML = list.length ? list.slice(0, 40).map((x) => `<li class="${clip && clip.name === x.name ? 'on' : ''}"><span class="txt">${esc(x.name)}${x.name === fresh ? ' <span class="badge live">New</span>' : ''}<small>${new Date(x.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${x.mb} MB</small></span>
      <button class="chip vc-recopen" data-n="${esc(x.name)}" title="Open it here to cut">Open</button></li>`).join('')
      : '<li class="empty">Recordings from the Recorder tab show up here</li>';
  }
  function showList(which) {
    R.querySelectorAll('.vc-lists .chip').forEach((b) => b.classList.toggle('on', b.dataset.l === which));
    R.querySelector('.vc-recs').hidden = which !== 'rec';
    R.querySelector('.vc-recent').hidden = which !== 'cuts';
    save('twb-vcut-list', which);
  }

  async function doCut() {
    const a = api(); if (!a || !clip || busy) return;
    if (V && !V.paused) V.pause();
    busy = true; paint();
    const prog = R.querySelector('.vc-prog'); prog.hidden = false; prog.classList.remove('bad');
    prog.querySelector('i').style.width = '2%'; prog.querySelector('span').textContent = 'Saving… (Esc cancels)';
    result('');
    const name = R.querySelector('.vc-fname').value;
    const list = parts.length ? parts : [{ ticket: clip.ticket, start: inT, end: outT }];
    const r = await (opts.mode === 'fast' && plain()
      ? a.cut({ ticket: list[0].ticket, start: list[0].start, end: list[0].end, mode: 'fast', sound: opts.sound, name })
      : a.render({ parts: list.map(({ ticket, start, end }) => ({ ticket, start, end })), look: ed.a, transition: { kind: ed.trans, secs: ed.tsecs }, speed: ed.speed, rotate: ed.rotate, flipH: ed.flipH, flipV: ed.flipV,
        fadeIn: ed.fadeIn, fadeOut: ed.fadeOut, volume: ed.volume, sound: opts.sound, text: { t: ed.text, pos: ed.tpos, size: ed.tsize, color: ed.tcolor, secs: ed.tsecs2 }, format: ed.format, size: ed.size, name })
    ).catch((e) => ({ error: String(e.message || e) }));
    busy = false;
    if (r.ok) {
      prog.querySelector('i').style.width = '100%'; prog.querySelector('span').textContent = 'Saved';
      result(`Saved “${r.name}” in ${r.folder} (${r.secs} s, ${r.mb} MB)`, false, ` <button class="chip vc-showf" data-i="0">Show in folder</button>`);
      renderRecent();
    } else {
      prog.hidden = true;
      result(r.cancelled ? 'Cancelled' : r.error + (r.log ? ' — ' + r.log.split('\n').pop() : ''), !r.cancelled);
    }
    paint();
  }

  /* ---------- timeline dragging ---------- */
  function bindTrack() {
    const tr = L.querySelector('.vc-track');
    const timeAt = (x) => { const b = tr.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - b.left) / b.width)) * dur; };
    let drag = null;
    tr.addEventListener('pointerdown', (e) => {
      if (!clip || !dur) return;
      drag = e.target.classList.contains('vc-h-in') ? 'in' : e.target.classList.contains('vc-h-out') ? 'out' : 'head';
      tr.setPointerCapture(e.pointerId);
      move(e);
    });
    const move = (e) => {
      if (!drag) return;
      const t = timeAt(e.clientX);
      if (drag === 'in') { setIn(t); seek(inT); } else if (drag === 'out') { setOut(t); seek(outT); } else seek(t);
    };
    tr.addEventListener('pointermove', move);
    tr.addEventListener('pointerup', () => { drag = null; });
    tr.addEventListener('pointercancel', () => { drag = null; });
  }

  function act(a) {
    if (!clip || !V) return;
    const t = V.currentTime;
    if (a === 'play') { previewing = false; V.paused ? V.play() : V.pause(); }
    else if (a === 'back') seek(t - 1); else if (a === 'fwd') seek(t + 1);
    else if (a === 'toIn') seek(inT); else if (a === 'toOut') seek(outT);
    else if (a === 'setIn') setIn(t); else if (a === 'setOut') setOut(t);
    else if (a === 'preview') { previewing = true; V.currentTime = inT; V.play(); }
    paint();
  }

  // what the app core tells: asked for once (the page itself is made again at every visit)
  let wired = false;
  function wire(a) {
    if (wired) return; wired = true;
    a.onDropped((c) => { if (window.hawkzy.second && !(L && L.isConnected)) return; const b = L && L.querySelector('.vc-body'); if (b) b.classList.remove('drag'); show(c); });
    a.onProgress((p) => {
      const prog = R && R.querySelector('.vc-prog'); if (!prog || prog.hidden) return;
      prog.querySelector('i').style.width = Math.max(2, p.pct) + '%';
      if (p.pct < 100) prog.querySelector('span').textContent = `Saving… ${p.pct}% (Esc cancels)`;
    });
  }
  function mount(left, rightEl) {
    L = left; R = rightEl;
    V = L.querySelector('.vc-video');
    const a = api();
    R.querySelectorAll('.panes[data-split="cut"]').forEach((p) => window.HawkzySplit && window.HawkzySplit(p));
    if (!a) { L.querySelector('.vc-drop small').textContent = 'Only available in the Windows app'; }
    V.addEventListener('loadedmetadata', () => { dur = V.duration || 0; inT = 0; outT = dur; paint(); });
    V.addEventListener('timeupdate', () => {
      if (previewing && V.currentTime >= outT) { V.pause(); previewing = false; V.currentTime = outT; }
      paint();
    });
    V.addEventListener('play', paint); V.addEventListener('pause', paint);
    V.addEventListener('error', () => { if (clip) result('This video can’t be played here — it can still be cut', false); });
    bindTrack();
    L.querySelector('.vc-open').onclick = () => a && a.pick().then(show).catch(() => {});
    L.querySelector('.vc-drop').onclick = () => a && a.pick().then(show).catch(() => {});
    L.querySelector('.vc-ctrls').addEventListener('click', (e) => { const b = e.target.closest('.vc-b'); if (b) act(b.dataset.a); });
    // drag a file from Explorer / Discord's folder onto the page
    const stage = L.querySelector('.vc-body');
    stage.addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('drag'); });
    stage.addEventListener('dragleave', () => stage.classList.remove('drag'));
    stage.addEventListener('drop', (e) => {
      e.preventDefault(); stage.classList.remove('drag');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f && a && !a.dropsNative) a.openDropped(f).then(show).catch(() => {});
    });
    // in the Rust app the window itself receives dropped files and opens the clip
    if (a && a.onDropped) wire(a);
    const typed = (cls, fn) => {
      const i = R.querySelector(cls);
      const apply = () => { const t = parse(i.value); if (t !== null && clip) fn(Math.min(t, dur)); else paint(); };
      i.onchange = apply; i.onkeydown = (e) => { if (e.key === 'Enter') { apply(); i.blur(); } };
    };
    typed('.vc-in', (t) => { setIn(t); seek(inT); }); typed('.vc-out', (t) => { setOut(t); seek(outT); });
    R.querySelectorAll('.vc-modes').forEach((m) => { m.onclick = (e) => { const b = e.target.closest('.vc-mode'); if (!b) return;
      if (b.dataset.m) { opts.mode = b.dataset.m; save('twb-vcut', opts); paint(); } else if (b.dataset.f) setEd('format', b.dataset.f); }; });
    // the edit
    R.querySelector('.ve-tabs').onclick = (e) => { const b = e.target.closest('.chip'); if (b) setEd('panel', b.dataset.p); };
    L.querySelector('.ve-add').onclick = addPart; R.querySelector('.ve-add2').onclick = addPart;
    L.querySelector('.ve-parts').onclick = (e) => {
      const d = e.target.closest('.ve-pdel'), m = e.target.closest('.ve-pmv'), p = e.target.closest('.ve-part');
      if (d) { parts.splice(+d.dataset.i, 1); return paint(); }
      if (m) { const i = +m.dataset.i, j = i + +m.dataset.d; [parts[i], parts[j]] = [parts[j], parts[i]]; return paint(); }
      if (p) { const x = parts[+p.dataset.i]; if (clip && x.ticket === clip.ticket) { inT = x.start; outT = x.end; seek(inT); paint(); } }
    };
    R.querySelector('.ve-trans').onchange = (e) => setEd('trans', e.target.value);
    const seg = (sel, k, num = true) => { R.querySelector(sel).onclick = (e) => { const b = e.target.closest('.chip'); if (b) setEd(k, num ? +b.dataset.v : b.dataset.v); }; };
    seg('.ve-tsecs', 'tsecs'); seg('.ve-speed', 'speed'); seg('.ve-fin', 'fadeIn'); seg('.ve-fout', 'fadeOut'); seg('.ve-tsecs2', 'tsecs2');
    seg('.ve-tpos', 'tpos', false); seg('.ve-tsize', 'tsize', false); seg('.ve-tcol', 'tcolor', false); seg('.ve-size', 'size', false);
    R.querySelector('.ve-looks').onclick = (e) => { const b = e.target.closest('.ve-look'); if (!b) return; ed.look = b.dataset.look; ed.a = { ...ZERO, ...LOOKS.find((l) => l[0] === ed.look)[2] }; keepEd(); paint(); };
    R.querySelectorAll('.ve-adj input').forEach((r) => { r.oninput = () => { ed.a[r.dataset.k] = +r.value; ed.look = 'custom'; r.nextElementSibling.textContent = r.value; preview(); }; r.onchange = () => { keepEd(); paint(); }; });
    R.querySelector('.ve-reset').onclick = () => { ed.look = 'none'; ed.a = { ...ZERO }; keepEd(); paint(); };
    R.querySelector('.ve-turn').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; const t = b.dataset.t;
      if (t === 'l') ed.rotate = (ed.rotate + 270) % 360; else if (t === 'r') ed.rotate = (ed.rotate + 90) % 360; else if (t === 'h') ed.flipH = !ed.flipH; else ed.flipV = !ed.flipV;
      keepEd(); paint(); };
    const vol = R.querySelector('.ve-vol'); vol.oninput = () => { ed.volume = +vol.value; vol.nextElementSibling.textContent = vol.value + ' %'; preview(); }; vol.onchange = () => { keepEd(); paint(); };
    const ti = R.querySelector('.ve-text-in'); ti.oninput = () => { ed.text = ti.value; preview(); paint(); };
    R.querySelector('.vc-sound').onchange = (e) => { opts.sound = e.target.checked; save('twb-vcut', opts); paint(); };
    R.querySelector('.vc-save').onclick = doCut;
    R.querySelector('.vc-fname').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); doCut(); } };
    R.querySelector('.vc-dirpick').onclick = () => a && a.pickSaveDir().then((d) => { if (d) { dest = d; paint(); } }).catch(() => {});
    R.querySelector('.vc-dirsame').onclick = () => a && a.sameFolder().then((d) => { dest = d; paint(); }).catch(() => {});
    if (a && a.prefs) a.prefs().then((d) => { dest = d; paint(); }).catch(() => {});
    R.addEventListener('click', (e) => { const b = e.target.closest('.vc-showf'); if (b && a) a.show(+b.dataset.i); });
    renderRecent();
    renderRecs();
    showList(load('twb-vcut-list', 'rec'));
    R.querySelector('.vc-lists').onclick = (e) => { const b = e.target.closest('.chip'); if (b) showList(b.dataset.l); };
    R.querySelector('.vc-recs').addEventListener('click', async (e) => {
      const b = e.target.closest('.vc-recopen'); if (!b) return;
      const c = await window.hawkzy.rec.cut(b.dataset.n).catch((er) => ({ error: er.message || String(er) }));
      await show(c); renderRecs();
    });
    paint();
  }

  // keyboard: only while the Video edit tab is showing and you're not typing in a box
  document.addEventListener('keydown', (e) => {
    if (!L || !L.isConnected || !L.querySelector('.conv[data-tool="cut"]')) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) return;
    if (e.key === 'Escape' && busy) { const a = api(); if (a) a.cancel(); return; }
    if (!clip) return;
    const k = e.key.toLowerCase(), step = e.shiftKey ? 1 : 0.1;
    if (k === ' ') act('play'); else if (k === 'i') act('setIn'); else if (k === 'o') act('setOut'); else if (k === 'p') act('preview'); else if (k === 'a') addPart();
    else if (k === 'arrowleft') seek(V.currentTime - step); else if (k === 'arrowright') seek(V.currentTime + step);
    else return;
    e.preventDefault();
  });

  window.HandyVideo = { left, right, mount, _parse: parse, _fmt: fmt, open: (c) => show(c).then(renderRecs), recordings: () => { if (R && R.isConnected) { renderRecs(); showList('rec'); } } };
})();
