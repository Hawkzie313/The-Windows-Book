/* =========================================================
   CHAPTER IV — Handy Tools: Timer (stopwatch + countdown)
   Moved here from Gaming Tools. The countdown's alarm lives in the app core,
   so it rings on time even while the book is in the tray.
   ========================================================= */
(() => {
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const num = (v) => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
  let L = null, R = null, tool = '';
  /* =======================================================
     TIMER — stopwatch + countdown (keeps running while you
     look at other pages)
     ======================================================= */
  const sw = { running: false, start: 0, acc: 0, laps: [] };
  const cd = load('hawkzy-cd', { dur: 300000, label: '', sound: true });
  cd.running = false; cd.end = 0; cd.left = cd.dur; cd.done = false;
  const swTime = () => sw.acc + (sw.running ? performance.now() - sw.start : 0);
  const clock = (ms, cs = true) => {
    ms = Math.max(0, ms); const h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000), c = Math.floor(ms % 1000 / 10);
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(s).padStart(2, '0') + (cs ? '.' + String(c).padStart(2, '0') : '');
  };
  const cdLeft = () => (cd.running ? cd.end - Date.now() : cd.left);

  function beep() {
    if (!cd.sound) return;
    try {
      const A = new (window.AudioContext || window.webkitAudioContext)();
      [0, .35, .7, 1.4, 1.75, 2.1].forEach((t) => {
        const o = A.createOscillator(), g = A.createGain();
        o.type = 'triangle'; o.frequency.value = 880; o.connect(g); g.connect(A.destination);
        g.gain.setValueAtTime(0.0001, A.currentTime + t); g.gain.exponentialRampToValueAtTime(0.35, A.currentTime + t + .02);
        g.gain.exponentialRampToValueAtTime(0.0001, A.currentTime + t + .28);
        o.start(A.currentTime + t); o.stop(A.currentTime + t + .3);
      });
      setTimeout(() => A.close(), 3000);
    } catch {}
  }
  // The alarm itself lives in the app core, so it rings on time even when the book is hidden in the tray
  // (Windows slows down timers in hidden windows). The page only shows the time.
  const alarm = () => window.hawkzy && window.hawkzy.alarm;
  let armed = '';
  function armAlarm() {
    const a = alarm(); if (!a) return;
    const key = cd.running ? String(cd.end) : '';
    if (key === armed) return;
    armed = key;
    if (cd.running) a.set(cd.end, cd.label || 'Countdown'); else a.clear();
  }
  function cdDone(fromCore) {
    if (!cd.running) return;
    cd.running = false; cd.left = 0; cd.done = true; armed = '';
    if (cd.sound !== false) beep();
    if (!fromCore) { if (alarm()) alarm().clear(); try { new Notification('The Windows Book — timer', { body: (cd.label || 'Countdown') + ' is done!' }); } catch {} }
    tmRender();
  }
  if (alarm()) alarm().onRing(() => cdDone(true));
  setInterval(() => { if (cd.running && Date.now() >= cd.end + (alarm() ? 1500 : 0)) cdDone(false); }, 1000);   // backup only

  const tmLeft = () => `
    <section class="pane grow">
      <div class="pane-head"><h3>Stopwatch</h3></div>
      <div class="pane-body tm-body">
        <div class="tm-face"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="94" class="tm-ring"/><circle cx="100" cy="100" r="86" class="tm-ring thin"/>
          <circle cx="100" cy="100" r="80" class="tm-sweep sw-sweep" transform="rotate(-90 100 100)"/></svg>
          <div class="tm-digits sw-time">00:00.00</div></div>
        <div class="tm-btns"><button class="gold-btn sw-go">Start</button><button class="chip sw-lap">Lap</button><button class="chip sw-reset">Reset</button></div>
        <ul class="list tm-laps sw-laps"></ul>
      </div>
    </section>`;
  const tmRight = () => `
    <section class="pane grow">
      <div class="pane-head"><h3>Countdown</h3><label class="tm-snd"><input type="checkbox" class="cd-sound"> Sound</label></div>
      <div class="pane-body tm-body">
        <input class="cd-label" placeholder="What is it for? (e.g. respawn, oven)">
        <div class="tm-face cd-face"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="94" class="tm-ring"/><circle cx="100" cy="100" r="86" class="tm-ring thin"/>
          <circle cx="100" cy="100" r="80" class="tm-sweep cd-sweep" transform="rotate(-90 100 100)"/></svg>
          <div class="tm-digits cd-time">05:00</div></div>
        <div class="cd-set">
          <label>h<input class="cd-h" type="number" min="0" max="99"></label>
          <label>min<input class="cd-m" type="number" min="0" max="59"></label>
          <label>sec<input class="cd-s" type="number" min="0" max="59"></label>
        </div>
        <div class="cd-presets">${[1, 3, 5, 10, 15, 30, 60].map((m) => `<button class="chip cd-p" data-m="${m}">${m < 60 ? m + ' min' : '1 h'}</button>`).join('')}</div>
        <div class="tm-btns"><button class="gold-btn cd-go">Start</button><button class="chip cd-reset">Reset</button></div>
      </div>
    </section>`;

  let tmTimer = null;
  function tmRender() {
    armAlarm();
    if (!L || !L.querySelector('.sw-time')) return;
    const t = swTime();
    L.querySelector('.sw-time').textContent = clock(t);
    L.querySelector('.sw-sweep').style.strokeDasharray = `${((t % 60000) / 60000) * 502.65} 600`;
    L.querySelector('.sw-go').textContent = sw.running ? 'Pause' : (t ? 'Resume' : 'Start');
    const left = cdLeft();
    R.querySelector('.cd-time').textContent = clock(Math.ceil(left / 1000) * 1000, false);
    R.querySelector('.cd-sweep').style.strokeDasharray = `${(cd.dur ? left / cd.dur : 0) * 502.65} 600`;
    R.querySelector('.cd-go').textContent = cd.running ? 'Pause' : (left < cd.dur && left > 0 ? 'Resume' : 'Start');
    R.querySelector('.cd-face').classList.toggle('done', cd.done);
    R.querySelector('.cd-face').classList.toggle('low', cd.running && left < 10000);
  }
  function tmRenderLaps() {
    L.querySelector('.sw-laps').innerHTML = sw.laps.map((l, i) => `<li><span class="badge">Lap ${sw.laps.length - i}</span><span class="txt">${clock(l.split)}</span><span class="muted-s">${clock(l.total)}</span></li>`).join('');
  }
  function cdFields() {
    const d = cd.dur; R.querySelector('.cd-h').value = Math.floor(d / 3600000); R.querySelector('.cd-m').value = Math.floor(d % 3600000 / 60000); R.querySelector('.cd-s').value = Math.floor(d % 60000 / 1000);
  }
  function tmInit() {
    L.querySelector('.sw-go').onclick = () => {
      if (sw.running) { sw.acc += performance.now() - sw.start; sw.running = false; } else { sw.start = performance.now(); sw.running = true; }
      tmRender();
    };
    L.querySelector('.sw-lap').onclick = () => {
      const t = swTime(); if (!t) return;
      const prev = sw.laps[0] ? sw.laps[0].total : 0; sw.laps.unshift({ total: t, split: t - prev }); tmRenderLaps();
    };
    L.querySelector('.sw-reset').onclick = () => { sw.running = false; sw.acc = 0; sw.laps = []; tmRenderLaps(); tmRender(); };
    const setDur = () => {
      if (cd.running) return;
      cd.dur = (num(R.querySelector('.cd-h').value) * 3600 + num(R.querySelector('.cd-m').value) * 60 + num(R.querySelector('.cd-s').value)) * 1000;
      cd.left = cd.dur; cd.done = false; save('hawkzy-cd', { dur: cd.dur, label: cd.label, sound: cd.sound }); tmRender();
    };
    R.querySelectorAll('.cd-h,.cd-m,.cd-s').forEach((i) => (i.oninput = setDur));
    R.querySelectorAll('.cd-p').forEach((b) => b.onclick = () => {
      cd.running = false; cd.dur = cd.left = +b.dataset.m * 60000; cd.done = false; cdFields();
      save('hawkzy-cd', { dur: cd.dur, label: cd.label, sound: cd.sound }); tmRender();
    });
    R.querySelector('.cd-go').onclick = () => {
      if (cd.running) { cd.left = cd.end - Date.now(); cd.running = false; }
      else {
        if (cd.left <= 0) cd.left = cd.dur;
        if (cd.left <= 0) return;
        cd.end = Date.now() + cd.left; cd.running = true; cd.done = false;
        try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch {}
      }
      tmRender();
    };
    R.querySelector('.cd-reset').onclick = () => { cd.running = false; cd.left = cd.dur; cd.done = false; tmRender(); };
    const lbl = R.querySelector('.cd-label'); lbl.value = cd.label;
    lbl.oninput = () => { cd.label = lbl.value; save('hawkzy-cd', { dur: cd.dur, label: cd.label, sound: cd.sound }); };
    const snd = R.querySelector('.cd-sound'); snd.checked = cd.sound;
    snd.onchange = () => { cd.sound = snd.checked; save('hawkzy-cd', { dur: cd.dur, label: cd.label, sound: cd.sound }); };
    cdFields(); tmRenderLaps(); tmRender();
    clearInterval(tmTimer);
    // the digits are drawn only while something runs: 10 times a second for the stopwatch, 4 for the countdown
    let n = 0;
    tmTimer = setInterval(() => {
      if (!L.querySelector('.sw-time')) return clearInterval(tmTimer);
      if (tool !== 'timer' || document.hidden) return;
      n++;
      if (sw.running || (cd.running && n % 2 === 0)) tmRender();
    }, 125);
  }

  window.HandyTimer = {
    left: () => `<div class="only-tm">${tmLeft()}</div>`,
    right: () => `<div class="only-tm">${tmRight()}</div>`,
    mount(l, r) { L = l; R = r; tmInit(); },
    shown(t) { tool = t; if (t === 'timer') tmRender(); }
  };
})();
