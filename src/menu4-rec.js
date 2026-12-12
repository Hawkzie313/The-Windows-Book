/* =========================================================
   CHAPTER IV — Handy Tools: Screen recorder (the tab next to the video cutter)
   One key starts and stops it (Scroll Lock, or Ctrl+Alt+F9 if Scroll Lock is taken).
   Recordings show up in the video cutter's list, ready to cut.
   ========================================================= */
(() => {
  const api = () => (window.hawkzy && window.hawkzy.rec) || null;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
  const keyName = (k) => (k === 'ScrollLock' ? 'Scroll Lock' : k || '');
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
        <label class="tg-row"><span>Record the PC’s sound<small>Everything you hear (games, music, voice chat) — not the microphone.</small></span><label class="sw"><input type="checkbox" class="rc-sound"><i></i></label></label>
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
          <p class="tool-note">Recorded straight on the graphics card as .mp4, so games keep their frame rate. Finished recordings appear in the video cutter’s list.</p>
        </div>
      </section>
      <section class="pane grow">
        <div class="pane-head"><h3>Recordings</h3><button class="chip rc-open">Open folder</button></div>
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
    const snd = L.querySelector('.rc-sound'); snd.checked = !!s.sound; snd.disabled = !!rec; snd.parentElement.classList.toggle('on', !!s.sound);
    R.querySelector('.rc-pick').disabled = !!rec;
  }
  async function renderList() {
    const a = api(); if (!a || !R) return;
    const list = await a.list().catch(() => []);
    const ul = R.querySelector('.rc-list');
    ul.innerHTML = list.length ? list.map((r) => `<li><span class="txt">${esc(r.name)}<small>${new Date(r.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${r.mb} MB</small></span>
      <button class="chip rc-cut" data-n="${esc(r.name)}" title="Open it in the video cutter">✂ Cut</button><button class="chip rc-show" data-n="${esc(r.name)}" title="Show in folder">Folder</button></li>`).join('')
      : '<li class="empty">Your recordings show up here</li>';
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
    L.querySelector('.rc-sound').onchange = (e) => set({ sound: e.target.checked });
    R.querySelector('.rc-pick').onclick = () => a.pickFolder().then((x) => { v = x; paint(); renderList(); }).catch(() => {});
    R.querySelector('.rc-open').onclick = () => a.show('');
    R.querySelector('.rc-list').addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('rc-show')) a.show(b.dataset.n);
      if (b.classList.contains('rc-cut')) openInCutter(b.dataset.n);
    });
    if (!window.__twbRecEvents) {
      window.__twbRecEvents = true;
      a.onState((x) => { v = x; busy = false; if (L && L.isConnected) paint(); });
      a.onSaved(() => { renderList(); window.HandyVideo && window.HandyVideo.recordings && window.HandyVideo.recordings(); });
    }
    a.get().then((x) => { v = x; paint(); }).catch(() => {});
    renderList();
    clearInterval(tick);
    tick = setInterval(() => { if (!L.isConnected) return clearInterval(tick); if (v && v.recording) paint(); }, 1000);
  }
  /** open a recording in the video cutter tab */
  async function openInCutter(name) {
    const a = api(); if (!a || !L) return;
    const tab = L.querySelector('.tool-tab[data-t="cut"]'); if (tab) tab.click();
    const c = await a.cut(name).catch((e) => ({ error: e.message || String(e) }));
    window.HandyVideo && window.HandyVideo.open && window.HandyVideo.open(c);
  }

  window.HandyRec = { left, right, mount, openInCutter };
})();
