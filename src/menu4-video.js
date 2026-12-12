/* =========================================================
   CHAPTER IV — Handy Tools: Video cutter
   Open (or drop) a clip, mark start and end, save the cut.
   Cutting runs in the app core (videocut.js).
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
  let L, R, V;                                  // pages + the <video>
  let clip = null, inT = 0, outT = 0, dur = 0, busy = false, previewing = false;
  const opts = load('twb-vcut', { mode: 'precise', sound: true });

  const left = () => `
    <section class="pane cv-main only-cut">
      <div class="pane-head"><h3>Video cutter</h3><button class="chip vc-open">Open clip…</button></div>
      <div class="pane-body vc-body">
        <div class="vc-stage">
          <video class="vc-video" preload="auto" playsinline hidden></video>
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
        <small class="vc-keys">Space play · I start · O end · P preview · ← → 0.1 s · Shift 1 s</small>
      </div>
    </section>`;

  const right = () => `
    <div class="panes only-cut" data-split="cut">
      <section class="pane">
        <div class="pane-head"><h3>Cut</h3><span class="vc-len"></span></div>
        <div class="pane-body">
          <div class="frm two">
            <label>Start<input class="vc-in" type="text" inputmode="decimal" spellcheck="false" placeholder="0:00.0"></label>
            <label>End<input class="vc-out" type="text" inputmode="decimal" spellcheck="false" placeholder="0:00.0"></label>
            <label class="span2">Name<input class="vc-fname" type="text" maxlength="120" spellcheck="false" placeholder="Name of the cut clip"><small class="vc-ext">.mp4</small></label>
          </div>
          <div class="vc-dest"><span>Save to: <b class="vc-dir">the clip’s folder</b></span>
            <button class="chip vc-dirpick" title="Choose the folder cuts are saved in">Choose folder…</button>
            <button class="chip vc-dirsame" hidden title="Save next to the original clip">Same as clip</button></div>
          <div class="vc-modes">
            <button class="vc-mode" data-m="precise"><b>Precise</b><small>Exact to the frame · a few seconds</small></button>
            <button class="vc-mode" data-m="fast"><b>Fast</b><small>Instant · may start up to ~1 s early</small></button>
          </div>
          <label class="tg-row"><span>Keep the sound</span><label class="sw"><input type="checkbox" class="vc-sound"><i></i></label></label>
          <button class="gold-btn vc-save" disabled>✂ Save cut</button>
          <div class="ab-prog vc-prog" hidden><i style="width:0%"></i><span></span></div>
          <div class="vc-result" hidden></div>
          <p class="tool-note">Always saved as a new file — if the name is taken, a number is added. The original is never changed.</p>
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
    R.querySelectorAll('.vc-mode').forEach((b) => b.classList.toggle('on', b.dataset.m === opts.mode));
    const snd = R.querySelector('.vc-sound'); snd.checked = opts.sound; snd.parentElement.classList.toggle('on', opts.sound);
    R.querySelector('.vc-save').disabled = !clip || busy || outT - inT < 0.1 || clip.canCut === false;
    R.querySelector('.vc-save').textContent = busy ? 'Cutting…' : '✂ Save cut';
    R.querySelector('.vc-ext').textContent = opts.mode === 'fast' && clip ? (clip.name.match(/\.[^.]+$/) || ['.mp4'])[0].toLowerCase() : '.mp4';
    R.querySelector('.vc-dir').textContent = dest.saveName || 'the clip’s folder';
    R.querySelector('.vc-dir').title = dest.saveDir || '';
    R.querySelector('.vc-dirsame').hidden = !dest.saveDir;
  }
  let dest = { saveDir: '', saveName: '' };
  function setIn(t) { inT = Math.max(0, Math.min(t, outT - 0.1)); paint(); }
  function setOut(t) { outT = Math.min(dur, Math.max(t, inT + 0.1)); paint(); }
  function seek(t) { if (!V || V.hidden) return; V.currentTime = Math.max(0, Math.min(dur, t)); paint(); }

  async function show(c) {
    if (!c) return;
    if (c.error) return result(c.error, true);
    clip = c; previewing = false;
    V.hidden = false; L.querySelector('.vc-drop').hidden = true;
    L.querySelector('.vc-name').textContent = `${c.name} · ${c.mb} MB`;
    R.querySelector('.vc-fname').value = c.name.replace(/\.[^.]+$/, '') + ' cut';            // suggested name — type your own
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
    prog.querySelector('i').style.width = '2%'; prog.querySelector('span').textContent = 'Cutting… (Esc cancels)';
    result('');
    const r = await a.cut({ ticket: clip.ticket, start: inT, end: outT, mode: opts.mode, sound: opts.sound, name: R.querySelector('.vc-fname').value }).catch((e) => ({ error: String(e.message || e) }));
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
    if (a && a.onDropped) a.onDropped((c) => { stage.classList.remove('drag'); show(c); });
    const typed = (cls, fn) => {
      const i = R.querySelector(cls);
      const apply = () => { const t = parse(i.value); if (t !== null && clip) fn(Math.min(t, dur)); else paint(); };
      i.onchange = apply; i.onkeydown = (e) => { if (e.key === 'Enter') { apply(); i.blur(); } };
    };
    typed('.vc-in', (t) => { setIn(t); seek(inT); }); typed('.vc-out', (t) => { setOut(t); seek(outT); });
    R.querySelector('.vc-modes').onclick = (e) => { const b = e.target.closest('.vc-mode'); if (!b) return; opts.mode = b.dataset.m; save('twb-vcut', opts); paint(); };
    R.querySelector('.vc-sound').onchange = (e) => { opts.sound = e.target.checked; save('twb-vcut', opts); paint(); };
    R.querySelector('.vc-save').onclick = doCut;
    R.querySelector('.vc-fname').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); doCut(); } };
    R.querySelector('.vc-dirpick').onclick = () => a && a.pickSaveDir().then((d) => { if (d) { dest = d; paint(); } }).catch(() => {});
    R.querySelector('.vc-dirsame').onclick = () => a && a.sameFolder().then((d) => { dest = d; paint(); }).catch(() => {});
    if (a && a.prefs) a.prefs().then((d) => { dest = d; paint(); }).catch(() => {});
    R.addEventListener('click', (e) => { const b = e.target.closest('.vc-showf'); if (b && a) a.show(+b.dataset.i); });
    if (a) a.onProgress((p) => {
      const prog = R.querySelector('.vc-prog'); if (!prog || prog.hidden) return;
      prog.querySelector('i').style.width = Math.max(2, p.pct) + '%';
      if (p.pct < 100) prog.querySelector('span').textContent = `Cutting… ${p.pct}% (Esc cancels)`;
    });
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

  // keyboard: only while the Video cutter tab is showing and you're not typing in a box
  document.addEventListener('keydown', (e) => {
    if (!L || !L.isConnected || !L.querySelector('.conv[data-tool="cut"]')) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) return;
    if (e.key === 'Escape' && busy) { const a = api(); if (a) a.cancel(); return; }
    if (!clip) return;
    const k = e.key.toLowerCase(), step = e.shiftKey ? 1 : 0.1;
    if (k === ' ') act('play'); else if (k === 'i') act('setIn'); else if (k === 'o') act('setOut'); else if (k === 'p') act('preview');
    else if (k === 'arrowleft') seek(V.currentTime - step); else if (k === 'arrowright') seek(V.currentTime + step);
    else return;
    e.preventDefault();
  });

  window.HandyVideo = { left, right, mount, _parse: parse, _fmt: fmt, open: (c) => show(c).then(renderRecs), recordings: () => { if (R && R.isConnected) { renderRecs(); showList('rec'); } } };
})();
