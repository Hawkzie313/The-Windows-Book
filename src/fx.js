/* =========================================================
   THE WINDOWS BOOK — little things that make the book feel alive
   - Soft sounds (made here with Web Audio, no sound files): a paper
     rustle when a page turns, a quiet tick on clicks, and a soft
     two-note chime for notifications. Each is turned on/off and made
     louder/softer in ⚙ → Look.
   - A small gold ripple where you press a button.
   ========================================================= */
(() => {
  let ctx = null, noise = null, master = null, bell = null, alarmG = null;
  const pref = { on: true, vol: 0.5, nOn: true, nVol: 0.6, aOn: true, aVol: 0.8, aKind: 'bells' };

  function audio(forBell) {
    if (forBell === 'alarm' ? (!pref.aOn || pref.aVol <= 0) : forBell ? (!pref.nOn || pref.nVol <= 0) : (!pref.on || pref.vol <= 0)) return null;
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.connect(ctx.destination);
        bell = ctx.createGain(); bell.connect(ctx.destination);
        alarmG = ctx.createGain(); alarmG.connect(ctx.destination);
        // one second of soft "pink-ish" noise for the paper sounds
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noise.getChannelData(0); let b = 0;
        for (let i = 0; i < d.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 6; }
      }
      if (ctx.state === 'suspended') ctx.resume();
      master.gain.value = pref.vol * 0.9;
      bell.gain.value = pref.nVol;
      alarmG.gain.value = pref.aVol;
      return ctx;
    } catch { return null; }
  }
  const env = (g, t, peak, a, r) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + r); };

  // paper sliding over paper: band-passed noise that sweeps up and fades
  function page(ms = 700) {
    const c = audio(); if (!c) return;
    const t = c.currentTime, dur = Math.min(0.9, ms / 1000 * 0.85);
    const src = c.createBufferSource(); src.buffer = noise; src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(900, t); bp.frequency.exponentialRampToValueAtTime(2600, t + dur * 0.55); bp.frequency.exponentialRampToValueAtTime(1300, t + dur);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.05, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(lp).connect(g).connect(master);
    src.start(t, Math.random() * 0.1, dur + 0.05);
  }
  // the page settling: a very soft low "thup"
  function land() {
    const c = audio(); if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    const g = c.createGain(); env(g, t, 0.06, 0.006, 0.14);
    const src = c.createBufferSource(); src.buffer = noise;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
    const g2 = c.createGain(); env(g2, t, 0.035, 0.004, 0.08);
    o.connect(g).connect(master); src.connect(lp).connect(g2).connect(master);
    o.start(t); o.stop(t + 0.2); src.start(t, 0.3, 0.12);
  }
  // a soft wooden tick for buttons
  function click(kind) {
    const c = audio(); if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator(); o.type = 'triangle';
    const f = kind === 'toggle' ? 760 : kind === 'menu' ? 520 : 640;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.62, t + 0.05);
    const g = c.createGain(); env(g, t, kind === 'menu' ? 0.05 : 0.04, 0.003, 0.06);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    o.connect(lp).connect(g).connect(master); o.start(t); o.stop(t + 0.09);
  }

  // notifications: two soft bell notes going up (a fifth), each with a quiet overtone
  function chime() {
    const c = audio(true); if (!c) return;
    const t = c.currentTime;
    [[784, 0], [1175, 0.13]].forEach(([f, at]) => {
      [[f, 0.16], [f * 2.01, 0.035]].forEach(([fr, peak]) => {
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = fr;
        const g = c.createGain(); env(g, t + at, peak, 0.008, 0.9);
        o.connect(g).connect(bell); o.start(t + at); o.stop(t + at + 1);
      });
    });
  }

  // reminders: an alarm that plays for about 8 seconds (3 rounds) — Bells, Digital or Harp
  let alarmNodes = [];
  function stopAlarm() { alarmNodes.forEach((o) => { try { o.stop(); } catch {} }); alarmNodes = []; }
  function alarm(kind) {
    const c = audio('alarm'); if (!c) return;
    stopAlarm();
    const k = kind || pref.aKind, t0 = c.currentTime + 0.05;
    const note = (f, at, len, peak, type) => {
      const o = c.createOscillator(); o.type = type || 'sine'; o.frequency.value = f;
      const g = c.createGain(); env(g, t0 + at, peak, 0.01, len);
      o.connect(g).connect(alarmG); o.start(t0 + at); o.stop(t0 + at + len + 0.05); alarmNodes.push(o);
    };
    for (let r = 0; r < 3; r++) {
      const at = r * 2.7;
      if (k === 'digital') [0, 0.18, 0.36, 0.54].forEach((d) => note(1760, at + d, 0.12, 0.22, 'square'));
      else if (k === 'harp') [523, 659, 784, 1047, 1319].forEach((f, i) => { note(f, at + i * 0.12, 1.4, 0.2, 'triangle'); note(f * 2, at + i * 0.12, 0.6, 0.04); });
      else [[1047, 0], [784, 0.35], [880, 0.7], [659, 1.05]].forEach(([f, d]) => { note(f, at + d, 1.3, 0.24); note(f * 2.01, at + d, 0.5, 0.05); note(f * 3.02, at + d, 0.25, 0.02); });
    }
  }

  /* ---------- where clicks happen ---------- */
  const TARGET = 'button, .menu li, label.sw, .chip, a[href], select, summary, [role="button"], [role="tab"], .ck, .aps-theme, .aps-font';
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const el = e.target.closest(TARGET);
    if (!el || el.disabled || el.closest('[disabled]')) return;
    click(el.matches('label.sw') ? 'toggle' : el.closest('.menu') ? 'menu' : '');
    ripple(el, e);
  }, true);

  // a small gold ripple from the point you pressed (buttons and chips only)
  function ripple(el, e) {
    if (document.documentElement.classList.contains('calm')) return;
    if (!el.matches('button, .chip, .menu li, .aps-theme, .aps-font') || el.matches('.wc')) return;
    const r = el.getBoundingClientRect(); if (r.width < 8 || r.width > 900) return;
    const cs = getComputedStyle(el);
    if (cs.position === 'static') el.style.position = 'relative';
    if (cs.overflow !== 'hidden') el.classList.add('fx-clip');
    const s = document.createElement('i');
    const size = Math.max(r.width, r.height) * 1.6, z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
    s.className = 'fx-ripple';
    s.style.width = s.style.height = size + 'px';
    s.style.left = (e.clientX / z - r.left / z - size / 2) + 'px';
    s.style.top = (e.clientY / z - r.top / z - size / 2) + 'px';
    el.appendChild(s);
    setTimeout(() => s.remove(), 600);
  }

  function set(p) {
    if (typeof p.on === 'boolean') pref.on = p.on;
    if (typeof p.vol === 'number') pref.vol = Math.max(0, Math.min(1, p.vol));
    if (typeof p.nOn === 'boolean') pref.nOn = p.nOn;
    if (typeof p.nVol === 'number') pref.nVol = Math.max(0, Math.min(1, p.nVol));
    if (typeof p.aOn === 'boolean') pref.aOn = p.aOn;
    if (typeof p.aVol === 'number') pref.aVol = Math.max(0, Math.min(1, p.aVol));
    if (['bells', 'digital', 'harp'].includes(p.aKind)) pref.aKind = p.aKind;
    if (alarmG) alarmG.gain.value = pref.aVol;
    if (master) master.gain.value = pref.vol * 0.9;
    if (bell) bell.gain.value = pref.nVol;
  }
  window.HawkzyFx = Object.freeze({ page, land, click, chime, alarm, stopAlarm, set, test: () => { click(); setTimeout(() => page(700), 180); } });
  try { const L = window.HawkzyApp && window.HawkzyApp.look(); if (L) set({ on: L.sound !== false, vol: L.vol ?? 0.5, nOn: L.nsound !== false, nVol: L.nvol ?? 0.6, aOn: L.asound !== false, aVol: L.avol ?? 0.8, aKind: L.akind || 'bells' }); } catch {}
})();
