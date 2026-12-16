/* =========================================================
   CHAPTER IV — Handy Tools: Screen recorder (the tab next to the video editor)
   One key starts and stops it (Scroll Lock, or Ctrl+Alt+F9 if Scroll Lock is taken).
   Recordings show up in the video editor's list, ready to cut.
   ========================================================= */
(() => {
  const api = () => (window.hawkzy && window.hawkzy.rec) || null;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
  const keyName = (k) => (k === 'ScrollLock' ? 'Scroll Lock' : k || '');
  const FORMATS = [['mp4', 'MP4', 'Plays everywhere'], ['mkv', 'MKV', 'Safe if the PC crashes'], ['mov', 'MOV', 'For Apple & editors'], ['webm', 'WebM', 'Small, for the web']];
  const CORNERS = [['tl', '◸', 'Top left'], ['tr', '◹', 'Top right'], ['bl', '◺', 'Bottom left'], ['br', '◿', 'Bottom right']];
  // one sound source: toggle, its own volume, and a line saying what it takes
  const srcRow = (k, title, sub, vol, extra = '') => `
        <div class="rc-src" data-k="${k}">
          <label class="tg-row"><span>${title}<small class="rc-src-sub">${sub}</small></span><label class="sw"><input type="checkbox" class="rc-${k}"><i></i></label></label>
          <div class="rc-src-more">${extra}<div class="aps-vol rc-vol"><span class="muted-s">Volume</span><input type="range" min="0" max="200" step="5" class="rc-${k}v" data-v="${vol}"><output></output></div></div>
        </div>`;
  const QUAL = [['max', 'Best', 'Huge files'], ['high', 'High', 'Recommended'], ['medium', 'Medium', 'Smaller'], ['low', 'Small', 'Smallest files']];
  let L = null, R = null, v = null, tick = 0, busy = false;

  const left = () => `
    <section class="pane cv-main only-rec">
      <div class="pane-head"><h3>Screen recorder</h3><span class="rc-key muted-s"></span></div>
      <div class="pane-body rc-body">
        <div class="rc-stage">
          <button class="rc-btn" title="Start / stop recording"><i></i></button>
          <div class="rc-state"><b class="rc-title">Ready</b><span class="rc-sub"></span></div>
        </div>
        <div class="sub-h">Screen</div>
        <div class="rc-screens"></div>
        <div class="sub-h">Quality</div>
        <div class="vc-modes rc-qual">${QUAL.map(([k, t, s]) => `<button class="vc-mode" data-q="${k}"><b>${t}</b><small>${s}</small></button>`).join('')}</div>
        <div class="seg rc-fps"><button class="chip" data-f="60">60 frames/s</button><button class="chip" data-f="30">30 frames/s</button></div>
        <div class="sub-h">Sound &amp; camera</div>
        ${srcRow('sound', 'Game &amp; PC sound', 'Everything the PC plays', 'gameVol')}
        ${srcRow('voice', 'Voice chat', 'Discord, TeamSpeak and the like', 'voiceVol', '<div class="rc-line"><span class="muted-s">App</span><select class="rc-vapp"></select></div>')}
        ${srcRow('mic', 'Microphone', 'Your own voice', 'micVol')}
        <div class="rc-src" data-k="cam">
          <label class="tg-row"><span>Webcam<small class="rc-src-sub">In a corner of the video</small></span><label class="sw"><input type="checkbox" class="rc-cam"><i></i></label></label>
          <div class="rc-src-more">
            <div class="rc-line"><span class="muted-s">Camera</span><select class="rc-cdev"></select><button class="chip rc-clook" title="Look for webcams again">↻</button></div>
            <div class="rc-line"><span class="muted-s">Corner</span><div class="seg rc-cpos">${CORNERS.map(([k, g, t]) => `<button class="chip" data-p="${k}" title="${t}">${g}</button>`).join('')}</div>
              <span class="muted-s">Size</span><div class="seg rc-csize"><button class="chip" data-s="s">S</button><button class="chip" data-s="m">M</button><button class="chip" data-s="l">L</button></div></div>
          </div>
        </div>
        <div class="rc-line rc-tracks"><span class="muted-s">The sounds</span><div class="seg"><button class="chip" data-t="mix">Mixed together</button><button class="chip" data-t="separate" title="Each sound on its own track — handy when editing">Each on its own track</button></div></div>
        <p class="tool-note rc-snote"></p>
      </div>
    </section>`;

  const right = () => `
    <div class="panes only-rec">
      <section class="pane">
        <div class="pane-head"><h3>Saved in</h3><button class="chip rc-pick">Choose folder…</button></div>
        <div class="pane-body rc-folder-b">
          <div class="rc-folder"><b class="rc-fname">—</b><small class="rc-fpath"></small></div>
          <div class="gd-row"><span>Start / stop key</span><b class="rc-key2">—</b></div>
          <div class="gd-row"><span>Made by</span><b class="rc-enc">—</b></div>
          <div class="sub-h">File format</div>
          <div class="vc-modes rc-fmt">${FORMATS.map(([k, t, s]) => `<button class="vc-mode" data-fm="${k}"><b>${t}</b><small>${s}</small></button>`).join('')}</div>
          <p class="tool-note">Recorded straight on the graphics card, so games keep their frame rate. Finished recordings appear in the video editor’s list.</p>
        </div>
      </section>
      <section class="pane grow">
        <div class="pane-head"><h3>Recordings</h3><span class="rc-hbtns"><button class="chip rc-clear" title="Empty the list">Clear history</button><button class="chip rc-open">Open folder</button></span></div>
        <div class="pane-body"><ul class="list rc-list"><li class="empty">Your recordings show up here</li></ul></div>
      </section>
    </div>`;

  function paint() {
    if (!L || !v) return;
    const s = v.settings || {}, rec = v.recording;
    const btn = L.querySelector('.rc-btn');
    btn.classList.toggle('on', !!rec); btn.disabled = busy || v.canRecord === false;
    L.querySelector('.rc-title').textContent = rec ? 'Recording  ' + clock(Date.now() - rec.since) : busy ? 'Saving…' : v.canRecord === false ? 'Can’t record' : 'Ready';
    L.querySelector('.rc-sub').textContent = rec ? `Press ${keyName(v.hotkey) || 'the button'} again to stop` : v.canRecord === false ? 'The video tool (ffmpeg) is missing — reinstall the book' : v.hotkey ? `Press ${keyName(v.hotkey)} anywhere — even in a game` : 'Press the button to start';
    const key = v.hotkey ? keyName(v.hotkey) : 'none free';
    L.querySelector('.rc-key').textContent = v.hotkey ? 'Hotkey: ' + key : '';
    R.querySelector('.rc-key2').textContent = key + (v.hotkey === 'Ctrl+Alt+F9' ? ' (Scroll Lock is used by another program)' : '');
    R.querySelector('.rc-enc').textContent = v.encoder || '—';
    R.querySelector('.rc-fname').textContent = v.folderName || '—';
    R.querySelector('.rc-fpath').textContent = v.folder || '';
    const scr = v.screens || [];
    L.querySelector('.rc-screens').innerHTML = (scr.length ? scr : [{ idx: 0, name: 'Screen 1', w: 0, h: 0 }]).map((x) => `
      <button class="rc-scr ${+s.screen === x.idx ? 'on' : ''}" data-i="${x.idx}" ${rec ? 'disabled' : ''}>
        <span class="rc-mon" style="aspect-ratio:${x.w && x.h ? x.w + '/' + x.h : '16/9'}"><b>${x.idx + 1}</b></span>
        <small>${x.w ? x.w + '×' + x.h : ''}${x.primary ? ' · main' : ''}</small></button>`).join('');
    L.querySelectorAll('.rc-qual .vc-mode').forEach((b) => { b.classList.toggle('on', b.dataset.q === s.quality); b.disabled = !!rec; });
    L.querySelectorAll('.rc-fps .chip').forEach((b) => { b.classList.toggle('on', +b.dataset.f === +s.fps); b.disabled = !!rec; });
    // the sources
    const apps = v.voiceApps || [], per = v.perApp !== false;
    const want = s.voiceApp || 'auto', voiceApp = want === 'auto' ? apps[0] : apps.includes(want) ? want : '';
    const live = rec && rec.sources;
    const on = { sound: !!s.sound, voice: !!s.voice, mic: !!s.mic, cam: !!s.cam };
    const subs = {
      sound: !per ? 'Everything the PC plays' : voiceApp ? (on.voice ? `Everything except ${voiceApp} — that gets its own sound` : `Everything except ${voiceApp}`) : 'Everything the PC plays',
      voice: !per ? 'Needs Windows 10 (2004) or newer' : voiceApp ? `${voiceApp} — just the people talking` : 'No voice chat app is running right now',
      mic: v.mic === false ? 'No microphone found' : 'Your own voice',
      cam: v.webcams && !v.webcams.length ? 'No webcam found' : 'In a corner of the video',
    };
    L.querySelectorAll('.rc-src').forEach((row) => {
      const k = row.dataset.k, box = row.querySelector('.rc-' + k);
      box.checked = on[k]; box.disabled = !!rec || (k === 'voice' && !per) || (k === 'mic' && v.mic === false);
      box.parentElement.classList.toggle('on', on[k]);
      row.classList.toggle('on', on[k]);
      row.querySelector('.rc-src-sub').textContent = subs[k];
      const r = row.querySelector('input[type=range]');
      if (r) { const val = +(s[r.dataset.v] ?? 100); if (document.activeElement !== r) r.value = val; r.nextElementSibling.textContent = r.value + ' %'; r.disabled = !!rec; }
    });
    const vs = L.querySelector('.rc-vapp');
    vs.innerHTML = [`<option value="auto">Find it by itself${apps[0] ? ' (' + esc(apps[0]) + ')' : ''}</option>`].concat((v.voiceKnown || []).map((n) => `<option value="${esc(n)}">${esc(n)}${apps.includes(n) ? ' · running' : ''}</option>`)).join('');
    vs.value = want; vs.disabled = !!rec;
    const cd = L.querySelector('.rc-cdev'), cams = v.webcams;
    cd.innerHTML = cams == null ? '<option value="">Looking for webcams…</option>' : cams.length ? cams.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('') : '<option value="">No webcam found</option>';
    if (cams && cams.length) { if (!cams.includes(s.camDev)) set({ camDev: cams.find((n) => !/virtual|obs|animaze|snap|xsplit/i.test(n)) || cams[0] }); cd.value = s.camDev || ''; }
    cd.disabled = !!rec || !cams || !cams.length;
    L.querySelector('.rc-clook').disabled = !!rec;
    L.querySelectorAll('.rc-cpos .chip').forEach((b) => { b.classList.toggle('on', b.dataset.p === (s.camPos || 'br')); b.disabled = !!rec; });
    L.querySelectorAll('.rc-csize .chip').forEach((b) => { b.classList.toggle('on', b.dataset.s === (s.camSize || 'm')); b.disabled = !!rec; });
    L.querySelectorAll('.rc-tracks .chip').forEach((b) => { b.classList.toggle('on', b.dataset.t === (s.tracks || 'mix')); b.disabled = !!rec; });
    const n = (on.sound ? 1 + (per && voiceApp && on.voice ? 1 : 0) : (on.voice && per && voiceApp ? 1 : 0)) + (on.mic ? 1 : 0);
    L.querySelector('.rc-tracks').hidden = n < 2;
    L.querySelector('.rc-snote').textContent = live ? 'Recording: ' + (live.sounds.length ? live.sounds.join(' · ') : 'no sound') + (live.cam ? ' · webcam' : '')
      : !n ? 'No sound will be recorded.' : (s.tracks === 'separate' && n > 1) ? `${n} sound tracks — pick them one by one in a video editor.` : '';
    R.querySelectorAll('.rc-fmt .vc-mode').forEach((b) => { b.classList.toggle('on', b.dataset.fm === (s.format || 'mp4')); b.disabled = !!rec; });
    R.querySelector('.rc-pick').disabled = !!rec;
  }
  async function renderList() {
    const a = api(); if (!a || !R) return;
    const hid = hidden();
    const all = await a.list().catch(() => []);
    const list = all.filter((r) => !hid.includes(r.name));
    shownNames = list.map((r) => r.name);
    const ul = R.querySelector('.rc-list');
    R.querySelector('.rc-clear').disabled = !list.length;
    ul.innerHTML = list.length ? list.map((r) => `<li><span class="txt">${esc(r.name)}<small>${new Date(r.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${r.mb} MB</small></span>
      <button class="chip rc-cut" data-n="${esc(r.name)}" title="Open it in Video editing">✂ Edit</button><button class="chip rc-show" data-n="${esc(r.name)}" title="Show in folder">Folder</button><button class="ico sm rc-x" data-n="${esc(r.name)}" title="Remove from the list">×</button></li>`).join('')
      : '<li class="empty">Your recordings show up here</li>';
  }
  let shownNames = [];
  const hidden = () => { try { return JSON.parse(localStorage.getItem('twb-rec-hidden') || '[]'); } catch { return []; } };
  const hide = (names) => { const h = [...new Set([...hidden(), ...names])].slice(-2000); try { localStorage.setItem('twb-rec-hidden', JSON.stringify(h)); } catch {} };
  // the × and Clear: only off the list, or the video files too (to the Recycle Bin, so it can be undone)
  async function removeRecs(names) {
    if (!names.length) return;
    const ask = window.TwbSoft && window.TwbSoft.ask;
    const one = names.length === 1;
    const r = ask ? await ask(one ? 'Remove this recording?' : `Clear ${names.length} recordings?`, [{ key: 'w', label: one ? names[0] : 'Your recordings list', value: 'list', options: [['list', 'Only take it off the list (the file stays)'], ['bin', 'Delete the video file too (to the Recycle Bin)']] }], one ? 'Remove' : 'Clear') : { w: 'list' };
    if (!r) return;
    if (r.w === 'bin') { try { await api().remove(names); } catch (e) { return window.TwbSoft && window.TwbSoft.toast(String(e.message || e), '!'); } }
    else hide(names);
    renderList(); window.HandyVideo && window.HandyVideo.recordings && window.HandyVideo.recordings();
  }
  function set(p) { const a = api(); if (a) a.set(p).then((x) => { v = x; paint(); }).catch(() => {}); }

  function mount(left, rightEl) {
    L = left; R = rightEl;
    const a = api();
    if (!a) { L.querySelector('.rc-sub').textContent = 'Only available in the Windows app'; L.querySelector('.rc-btn').disabled = true; return; }
    L.querySelector('.rc-btn').onclick = async () => {
      busy = true; paint();
      try { v = await a.toggle(); } catch (e) { L.querySelector('.rc-sub').textContent = e.message || String(e); }
      busy = false; paint();
    };
    L.querySelector('.rc-screens').onclick = (e) => { const b = e.target.closest('.rc-scr'); if (b) set({ screen: +b.dataset.i }); };
    L.querySelector('.rc-qual').onclick = (e) => { const b = e.target.closest('.vc-mode'); if (b) set({ quality: b.dataset.q }); };
    L.querySelector('.rc-fps').onclick = (e) => { const b = e.target.closest('.chip'); if (b) set({ fps: +b.dataset.f }); };
    ['sound', 'voice', 'mic', 'cam'].forEach((k) => { L.querySelector('.rc-' + k).onchange = (e) => set({ [k]: e.target.checked }); });
    L.querySelectorAll('.rc-vol input').forEach((r) => {
      r.oninput = () => { r.nextElementSibling.textContent = r.value + ' %'; };
      r.onchange = () => set({ [r.dataset.v]: +r.value });
    });
    L.querySelector('.rc-vapp').onchange = (e) => set({ voiceApp: e.target.value });
    L.querySelector('.rc-cdev').onchange = (e) => set({ camDev: e.target.value });
    const look = () => a.cams && a.cams().then((x) => { v = x; paint(); }).catch(() => {});
    L.querySelector('.rc-clook').onclick = () => { if (v) v.webcams = null; paint(); look(); };
    L.querySelector('.rc-cpos').onclick = (e) => { const b = e.target.closest('.chip'); if (b) set({ camPos: b.dataset.p }); };
    L.querySelector('.rc-csize').onclick = (e) => { const b = e.target.closest('.chip'); if (b) set({ camSize: b.dataset.s }); };
    L.querySelector('.rc-tracks').onclick = (e) => { const b = e.target.closest('.chip'); if (b) set({ tracks: b.dataset.t }); };
    R.querySelector('.rc-fmt').onclick = (e) => { const b = e.target.closest('.vc-mode'); if (b) set({ format: b.dataset.fm }); };
    R.querySelector('.rc-pick').onclick = () => a.pickFolder().then((x) => { v = x; paint(); renderList(); }).catch(() => {});
    R.querySelector('.rc-open').onclick = () => a.show('');
    R.querySelector('.rc-clear').onclick = () => removeRecs(shownNames.slice());
    R.querySelector('.rc-list').addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('rc-show')) a.show(b.dataset.n);
      if (b.classList.contains('rc-cut')) openInCutter(b.dataset.n);
      if (b.classList.contains('rc-x')) removeRecs([b.dataset.n]);
    });
    if (!window.__twbRecEvents) {
      window.__twbRecEvents = true;
      a.onState((x) => { v = x; busy = false; if (L && L.isConnected) paint(); });
      a.onSaved(() => { renderList(); window.HandyVideo && window.HandyVideo.recordings && window.HandyVideo.recordings(); });
    }
    a.get().then((x) => { v = x; paint(); if (!x.webcams) look(); }).catch(() => {});
    renderList();
    clearInterval(tick);
    tick = setInterval(() => { if (!L.isConnected) return clearInterval(tick); if (v && v.recording) paint(); }, 1000);
  }
  /** open a recording in the video editor tab */
  async function openInCutter(name) {
    const a = api(); if (!a || !L) return;
    const tab = L.querySelector('.tool-tab[data-t="cut"]'); if (tab) tab.click();
    const c = await a.cut(name).catch((e) => ({ error: e.message || String(e) }));
    window.HandyVideo && window.HandyVideo.open && window.HandyVideo.open(c);
  }

  window.HandyRec = { left, right, mount, openInCutter };
})();
