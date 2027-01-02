/* =========================================================
   CHAPTER IV — Handy Tools: Time
   Left page:  Stopwatch (counts UP) and Countdown (counts DOWN)
               side by side, each in its own colour.
               The countdown can run focus / break cycles.
   Right page: World clock and "Time until" (days to a date).
   The countdown's alarm lives in the app core, so it rings on
   time even while the book is in the tray.
   ========================================================= */
(() => {
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
  let L = null, R = null, tool = '';

  /* ---------- state ---------- */
  const sw = { running: false, start: 0, acc: 0, laps: [] };
  const cd = load('hawkzy-cd', { dur: 300000, label: '', sound: true });
  cd.running = false; cd.end = 0; cd.left = cd.dur; cd.done = false;
  cd.cycle = !!cd.cycle; cd.focus = cd.focus || 25; cd.rest = cd.rest || 5; cd.phase = 'focus'; cd.rounds = 0;
  const cdKeep = () => save('hawkzy-cd', { dur: cd.dur, label: cd.label, sound: cd.sound, cycle: cd.cycle, focus: cd.focus, rest: cd.rest });
  let zones = load('hawkzy-tm-zones', null) || ['America/New_York', 'Europe/London', 'Asia/Tokyo'];
  let until = load('hawkzy-tm-until', null) || [{ id: 'ny', name: 'New Year', at: `${new Date().getFullYear() + 1}-01-01T00:00` }];

  const swTime = () => sw.acc + (sw.running ? performance.now() - sw.start : 0);
  const clock = (ms, cs = true) => {
    ms = Math.max(0, ms); const h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000), c = Math.floor(ms % 1000 / 10);
    return '<span>' + (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(s).padStart(2, '0') + (cs ? '<small>.' + String(c).padStart(2, '0') + '</small>' : '') + '</span>';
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
  const alarm = () => window.hawkzy && window.hawkzy.alarm;
  let armed = '';
  const cdName = () => (cd.cycle ? (cd.phase === 'focus' ? 'Focus' : 'Break') + (cd.label ? ' — ' + cd.label : '') : cd.label || 'Countdown');
  function armAlarm() {
    const a = alarm(); if (!a) return;
    const key = cd.running ? String(cd.end) : '';
    if (key === armed) return;
    armed = key;
    if (cd.running) a.set(cd.end, cdName()); else a.clear();
  }
  function cdStart() { if (cd.left <= 0) cd.left = cd.dur; if (cd.left <= 0) return; cd.end = Date.now() + cd.left; cd.running = true; cd.done = false; }
  function cdDone(fromCore) {
    if (!cd.running) return;
    const name = cdName();
    cd.running = false; cd.left = 0; cd.done = true; armed = '';
    if (cd.sound !== false) beep();
    if (!fromCore) { if (alarm()) alarm().clear(); try { new Notification('The Windows Book — timer', { body: name + ' is done!' }); } catch {} }
    // focus / break cycle: the next part starts by itself
    if (cd.cycle) {
      if (cd.phase === 'focus') cd.rounds++;
      cd.phase = cd.phase === 'focus' ? 'rest' : 'focus';
      cd.dur = cd.left = (cd.phase === 'focus' ? cd.focus : cd.rest) * 60000;
      cdStart(); if (R) cdFields();
    }
    tmRender();
  }
  if (alarm()) alarm().onRing(() => cdDone(true));
  if (!(window.hawkzy && window.hawkzy.second)) setInterval(() => { if (cd.running && Date.now() >= cd.end + (alarm() ? 1500 : 0)) cdDone(false); }, 1000);   // backup only

  /* ---------- the left page ---------- */
  // two different clock faces: a chronograph with a sweeping hand for the stopwatch, a ring of lit segments for the countdown
  const P = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return [(100 + r * Math.cos(a)).toFixed(2), (100 + r * Math.sin(a)).toFixed(2)]; };
  const swFace = () => `<div class="tm-face tt-face tt-chrono sw-face"><svg viewBox="0 0 200 200">
      <circle cx="100" cy="100" r="97" class="tt-bez"/><circle cx="100" cy="100" r="88" class="tt-dial"/>
      ${Array.from({ length: 60 }, (_, i) => { const [x1, y1] = P(i % 5 ? 84 : 80, i * 6), [x2, y2] = P(88, i * 6); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="tt-tick ${i % 5 ? '' : 'big'}"/>`; }).join('')}
      ${Array.from({ length: 12 }, (_, i) => { const [x, y] = P(70, i * 30); return `<text x="${x}" y="${y}" class="tt-num">${i ? i * 5 : 60}</text>`; }).join('')}
      <g class="tt-subd"><circle cx="100" cy="62" r="17"/>${Array.from({ length: 6 }, (_, i) => `<line x1="100" y1="46" x2="100" y2="49.5" transform="rotate(${i * 60} 100 62)"/>`).join('')}<text x="100" y="72.5">MIN</text>
        <line x1="100" y1="62" x2="100" y2="49" class="tt-subh"/><circle cx="100" cy="62" r="1.8" class="tt-cap"/></g>
      <g class="tt-hand"><line x1="100" y1="116" x2="100" y2="16"/><circle cx="100" cy="100" r="5" class="tt-cap"/><circle cx="100" cy="100" r="2" class="tt-capi"/></g></svg>
      <div class="tt-digits"></div><div class="tt-under"></div></div>`;
  const cdFace = () => `<div class="tm-face tt-face tt-ring cd-face"><svg viewBox="0 0 200 200">
      <circle cx="100" cy="100" r="97" class="tt-bez"/>
      ${Array.from({ length: 60 }, (_, i) => { const [x1, y1] = P(76, i * 6 + 3), [x2, y2] = P(92, i * 6 + 3); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="tt-seg"/>`; }).join('')}
      <circle cx="100" cy="100" r="68" class="tt-dial"/>
      ${Array.from({ length: 12 }, (_, i) => { const [x, y] = P(62, i * 30); return `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1 : 1.8}" class="tt-dot"/>`; }).join('')}</svg>
      <div class="tt-digits"></div><div class="tt-under"></div></div>`;
  const tmLeft = () => `
    <section class="pane grow tt-left">
      <div class="pane-head"><h3>Stopwatch &amp; countdown</h3></div>
      <div class="pane-body tt-two">
        <div class="tt-card tt-up">
          ${swFace()}
          <div class="tt-side">
            <div class="tt-ch"><i>▲</i><span><b>Stopwatch</b><small>Counts <em>up</em> from zero — how long something takes</small></span></div>
            <div class="tm-btns"><button class="gold-btn sw-go">Start</button><button class="chip sw-lap">Lap</button><button class="chip sw-reset">Reset</button></div>
            <ul class="tt-laps sw-laps"></ul>
          </div>
        </div>
        <div class="tt-card tt-down">
          ${cdFace()}
          <div class="tt-side">
            <div class="tt-ch"><i>▼</i><span><b>Countdown</b><small>Counts <em>down</em> to zero — then it rings</small></span><label class="tm-snd" title="Ring when it is done"><input type="checkbox" class="cd-sound"> 🔔</label></div>
            <input class="cd-label tt-label" maxlength="60" placeholder="What is it for? (respawn, oven…)">
            <div class="cd-set tt-set">
              <label>h<input class="cd-h" type="number" min="0" max="99"></label>
              <label>min<input class="cd-m" type="number" min="0" max="59"></label>
              <label>sec<input class="cd-s" type="number" min="0" max="59"></label>
            </div>
            <div class="cd-presets">${[1, 3, 5, 10, 15, 30, 60].map((m) => `<button class="chip cd-p" data-m="${m}">${m < 60 ? m + 'm' : '1h'}</button>`).join('')}</div>
            <label class="tt-cyc"><input type="checkbox" class="cd-cycle"><span>Focus cycle</span><input class="cd-fo" type="number" min="1" max="180" title="Focus minutes"><small>min work</small><input class="cd-re" type="number" min="1" max="60" title="Break minutes"><small>min break</small></label>
            <div class="tm-btns"><button class="gold-btn cd-go">Start</button><button class="chip cd-reset">Reset</button></div>
          </div>
        </div>
      </div>
    </section>`;

  /* ---------- the right page ---------- */
  const tmRight = () => `
    <section class="pane tt-wc">
      <div class="pane-head"><h3>World clock</h3><span class="muted-s tt-here"></span></div>
      <div class="pane-body">
        <div class="tt-zones"></div>
        <div class="tt-addz"><input class="tt-zin" list="tt-zl" placeholder="Add a city or time zone (e.g. Sydney, Los Angeles)" spellcheck="false"><datalist id="tt-zl"></datalist><button class="chip tt-zadd">+ Add</button></div>
      </div>
    </section>
    <section class="pane grow tt-un">
      <div class="pane-head"><h3>Time until</h3><span class="muted-s">days to a date</span></div>
      <div class="pane-body">
        <div class="tt-list"></div>
        <div class="tt-addu"><input class="tt-un-n" maxlength="50" placeholder="What (a game launch, a trip…)"><input class="tt-un-d" type="datetime-local"><button class="chip tt-uadd">+ Add</button></div>
        <div class="note">Handy for game launches, season ends, sales and birthdays. Your own time zone: the world clock shows the rest of the world.</div>
      </div>
    </section>`;

  const ZONES = (() => { try { return Intl.supportedValuesOf('timeZone'); } catch { return ['UTC', 'Europe/London', 'Europe/Oslo', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Asia/Tokyo', 'Asia/Shanghai', 'Australia/Sydney']; } })();
  const city = (z) => z.split('/').pop().replace(/_/g, ' ');
  const offMin = (z, d = new Date()) => { try { const p = new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(d); const g = (t) => +p.find((x) => x.type === t).value; return Math.round((Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - d.getTime()) / 60000); } catch { return 0; } };
  function paintZones() {
    const box = R.querySelector('.tt-zones'); if (!box) return;
    const now = new Date(), mine = -now.getTimezoneOffset();
    R.querySelector('.tt-here').textContent = `You: ${now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · ${Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ')}`;
    box.innerHTML = zones.map((z, i) => {
      const o = offMin(z, now), d = new Date(now.getTime() + (o - mine) * 60000), h = d.getHours(), diff = (o - mine) / 60;
      const day = d.getDate() !== now.getDate() ? (d > now ? ' · tomorrow' : ' · yesterday') : '';
      const sun = h >= 6 && h < 18, ang = ((h % 12) + d.getMinutes() / 60) * 30, mAng = d.getMinutes() * 6;
      return `<div class="tt-z ${sun ? 'day' : 'night'}">
        <svg class="tt-an" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18"/><line x1="20" y1="20" x2="20" y2="10" transform="rotate(${ang} 20 20)" class="hh"/><line x1="20" y1="20" x2="20" y2="6" transform="rotate(${mAng} 20 20)" class="mm"/><circle cx="20" cy="20" r="1.8" class="c"/></svg>
        <span class="tt-zn"><b>${esc(city(z))}</b><small>${sun ? '☀' : '☾'} ${diff === 0 ? 'same time as you' : (diff > 0 ? '+' : '−') + Math.abs(diff) + ' h'}${day}</small></span>
        <b class="tt-zt">${String(h).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</b>
        <button class="del show tt-zrm" data-i="${i}" title="Remove">×</button></div>`;
    }).join('') || '<div class="note">Add the cities of your friends, game servers or work.</div>';
  }
  function paintUntil() {
    const box = R.querySelector('.tt-list'); if (!box) return;
    const now = Date.now();
    const rows = until.map((u) => ({ ...u, t: new Date(u.at).getTime() })).filter((u) => isFinite(u.t)).sort((a, b) => a.t - b.t);
    box.innerHTML = rows.map((u) => {
      const left = u.t - now, past = left <= 0, a = Math.abs(left);
      const d = Math.floor(a / 864e5), h = Math.floor(a % 864e5 / 36e5), m = Math.floor(a % 36e5 / 6e4);
      const pct = u.added && !past ? Math.max(2, Math.min(100, (now - u.added) / (u.t - u.added) * 100)) : past ? 100 : 0;
      return `<div class="tt-u ${past ? 'past' : d < 7 ? 'soon' : ''}">
        <div class="tt-ud"><b>${d}</b><small>${d === 1 ? 'day' : 'days'}</small></div>
        <div class="tt-um"><b>${esc(u.name)}</b><small>${past ? 'was ' : ''}${new Date(u.t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} · ${past ? `${d} d ${h} h ago` : `${h} h ${m} min left`}</small>
          ${pct ? `<i class="tt-ubar"><i style="width:${pct.toFixed(1)}%"></i></i>` : ''}</div>
        <button class="del show tt-urm" data-id="${esc(u.id)}" title="Remove">×</button></div>`;
    }).join('') || '<div class="note">Nothing yet — add a date below.</div>';
  }

  /* ---------- drawing ---------- */
  let tmTimer = null;
  function tmRender() {
    armAlarm();
    if (!L || !L.querySelector('.sw-face')) return;
    const t = swTime();
    L.querySelector('.sw-face .tt-digits').innerHTML = clock(t);
    L.querySelector('.sw-face .tt-under').textContent = sw.running ? 'running ▲' : t ? 'paused' : 'ready';
    L.querySelector('.sw-face .tt-hand').setAttribute('transform', `rotate(${((t % 60000) / 60000 * 360).toFixed(2)} 100 100)`);
    L.querySelector('.sw-face .tt-subh').setAttribute('transform', `rotate(${((t % 1800000) / 1800000 * 360).toFixed(2)} 100 62)`);
    L.querySelector('.sw-face').classList.toggle('run', sw.running);
    L.querySelector('.sw-go').textContent = sw.running ? 'Pause' : (t ? 'Resume' : 'Start');
    const left = cdLeft();
    L.querySelector('.cd-face .tt-digits').innerHTML = clock(Math.ceil(left / 1000) * 1000, false);
    L.querySelector('.cd-face .tt-under').textContent = cd.done && !cd.cycle ? 'done!' : cd.cycle ? `${cd.phase === 'focus' ? 'focus' : 'break'} · round ${cd.rounds + (cd.phase === 'focus' ? 1 : 0)}` : cd.running ? 'running ▼' : left < cd.dur && left > 0 ? 'paused' : 'ready';
    const lit = cd.dur ? Math.ceil(left / cd.dur * 60) : 0;
    L.querySelectorAll('.cd-face .tt-seg').forEach((g, i) => g.classList.toggle('on', i < lit));
    L.querySelector('.cd-go').textContent = cd.running ? 'Pause' : (left < cd.dur && left > 0 ? 'Resume' : 'Start');
    const f = L.querySelector('.cd-face');
    f.classList.toggle('done', cd.done && !cd.running); f.classList.toggle('low', cd.running && left < 10000); f.classList.toggle('run', cd.running); f.classList.toggle('rest', cd.cycle && cd.phase === 'rest');
  }
  function tmRenderLaps() {
    const best = sw.laps.length > 1 ? Math.min(...sw.laps.map((l) => l.split)) : -1;
    L.querySelector('.sw-laps').innerHTML = sw.laps.map((l, i) => `<li class="${l.split === best ? 'best' : ''}"><span>Lap ${sw.laps.length - i}</span><b>${clock(l.split)}</b><small>${clock(l.total)}</small></li>`).join('');
  }
  function cdFields() {
    const d = cd.dur; L.querySelector('.cd-h').value = Math.floor(d / 3600000); L.querySelector('.cd-m').value = Math.floor(d % 3600000 / 60000); L.querySelector('.cd-s').value = Math.floor(d % 60000 / 1000);
    L.querySelector('.cd-cycle').checked = cd.cycle; L.querySelector('.cd-fo').value = cd.focus; L.querySelector('.cd-re').value = cd.rest;
    L.querySelector('.tt-cyc').classList.toggle('on', cd.cycle);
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
      cd.dur = (num(L.querySelector('.cd-h').value) * 3600 + num(L.querySelector('.cd-m').value) * 60 + num(L.querySelector('.cd-s').value)) * 1000;
      cd.left = cd.dur; cd.done = false; cdKeep(); tmRender();
    };
    L.querySelectorAll('.cd-h,.cd-m,.cd-s').forEach((i) => (i.oninput = setDur));
    L.querySelectorAll('.cd-p').forEach((b) => b.onclick = () => {
      cd.running = false; cd.cycle = false; cd.dur = cd.left = +b.dataset.m * 60000; cd.done = false; cdFields(); cdKeep(); tmRender();
    });
    L.querySelector('.cd-go').onclick = () => {
      if (cd.running) { cd.left = cd.end - Date.now(); cd.running = false; }
      else { cdStart(); try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch {} }
      tmRender();
    };
    L.querySelector('.cd-reset').onclick = () => { cd.running = false; cd.phase = 'focus'; cd.rounds = 0; if (cd.cycle) cd.dur = cd.focus * 60000; cd.left = cd.dur; cd.done = false; cdFields(); tmRender(); };
    const cyc = () => {
      cd.cycle = L.querySelector('.cd-cycle').checked;
      cd.focus = Math.max(1, Math.min(180, Math.round(num(L.querySelector('.cd-fo').value) || 25)));
      cd.rest = Math.max(1, Math.min(60, Math.round(num(L.querySelector('.cd-re').value) || 5)));
      if (!cd.running && cd.cycle) { cd.phase = 'focus'; cd.rounds = 0; cd.dur = cd.left = cd.focus * 60000; cd.done = false; }
      cdKeep(); cdFields(); tmRender();
    };
    L.querySelector('.cd-cycle').onchange = cyc; L.querySelector('.cd-fo').onchange = cyc; L.querySelector('.cd-re').onchange = cyc;
    const lbl = L.querySelector('.cd-label'); lbl.value = cd.label;
    lbl.oninput = () => { cd.label = lbl.value; cdKeep(); };
    const snd = L.querySelector('.cd-sound'); snd.checked = cd.sound;
    snd.onchange = () => { cd.sound = snd.checked; cdKeep(); };
    // right page
    R.querySelector('#tt-zl').innerHTML = ZONES.map((z) => `<option value="${esc(city(z))} — ${esc(z)}">`).join('');
    const addZone = () => {
      const v = R.querySelector('.tt-zin').value.trim().toLowerCase(); if (!v) return;
      const z = ZONES.find((x) => v.endsWith(x.toLowerCase())) || ZONES.find((x) => city(x).toLowerCase() === v) || ZONES.find((x) => x.toLowerCase().includes(v.replace(/ /g, '_')));
      if (!z) { R.querySelector('.tt-zin').classList.add('bad'); return; }
      if (!zones.includes(z)) zones = [...zones, z].slice(0, 12);
      save('hawkzy-tm-zones', zones); R.querySelector('.tt-zin').value = ''; R.querySelector('.tt-zin').classList.remove('bad'); paintZones();
    };
    R.querySelector('.tt-zadd').onclick = addZone;
    R.querySelector('.tt-zin').onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') addZone(); };
    R.querySelector('.tt-zones').onclick = (e) => { const b = e.target.closest('.tt-zrm'); if (!b) return; zones.splice(+b.dataset.i, 1); save('hawkzy-tm-zones', zones); paintZones(); };
    const addU = () => {
      const n = R.querySelector('.tt-un-n').value.trim(), d = R.querySelector('.tt-un-d').value;
      if (!n || !d || !isFinite(new Date(d).getTime())) { R.querySelector(!n ? '.tt-un-n' : '.tt-un-d').focus(); return; }
      until = [...until, { id: Date.now().toString(36), name: n, at: d, added: Date.now() }].slice(0, 30);
      save('hawkzy-tm-until', until); R.querySelector('.tt-un-n').value = ''; paintUntil();
    };
    R.querySelector('.tt-uadd').onclick = addU;
    R.querySelector('.tt-addu').onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') addU(); };
    R.querySelector('.tt-list').onclick = (e) => { const b = e.target.closest('.tt-urm'); if (!b) return; until = until.filter((u) => u.id !== b.dataset.id); save('hawkzy-tm-until', until); paintUntil(); };

    cdFields(); tmRenderLaps(); tmRender(); paintZones(); paintUntil();
    clearInterval(tmTimer);
    // drawn only while something runs: 8 times a second for the stopwatch, 4 for the countdown; clocks once a few seconds
    let n = 0;
    tmTimer = setInterval(() => {
      if (!L.querySelector('.sw-face')) return clearInterval(tmTimer);
      if (tool !== 'timer' || document.hidden) return;
      n++;
      if (sw.running || (cd.running && n % 2 === 0)) tmRender();
      if (n % 40 === 0) { paintZones(); paintUntil(); }
    }, 125);
  }

  window.HandyTimer = {
    left: () => `<div class="only-tm">${tmLeft()}</div>`,
    right: () => `<div class="only-tm">${tmRight()}</div>`,
    mount(l, r) { L = l; R = r; tmInit(); },
    shown(t) { tool = t; if (t === 'timer') { tmRender(); paintZones(); paintUntil(); } }
  };
})();
