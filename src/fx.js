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

  // ⚙ › Background & startup › Quiet while a game runs: the book looks every 20 s whether one of your games is running
  let gameOn = false, gqT = 0;
  const quietOn = () => { try { return !!(JSON.parse(localStorage.getItem('twb-bgwork') || '{}') || {}).gameQuiet; } catch { return false; } };
  async function gameCheck() {
    clearTimeout(gqT);
    if (!quietOn()) { gameOn = false; return; }
    try { const g = window.hawkzy && window.hawkzy.games && await window.hawkzy.games.list(); const l = g && (g.games || g); gameOn = Array.isArray(l) && l.some((x) => x.running); } catch {}
    gqT = setTimeout(gameCheck, 20000);
  }
  window.addEventListener('twb-bgwork', gameCheck); setTimeout(gameCheck, 5000);
  let restT = 0, restAt = 0;
  const rest = () => { if (!ctx || ctx.state !== 'running') return; const n = restAt - Date.now(); if (n > 0) { restT = setTimeout(rest, n); return; } ctx.suspend(); };
  function audio(forBell) {
    if (forBell !== 'alarm' && gameOn) return null;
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
      // after the last sound the sound card is let go: a sound engine left running costs the processor all day
      restAt = Math.max(restAt, Date.now() + (forBell === 'alarm' ? 15000 : 6000)); clearTimeout(restT); restT = setTimeout(rest, 6000);
      master.gain.value = pref.vol * 0.9;
      bell.gain.value = pref.nVol;
      alarmG.gain.value = pref.aVol;
      return ctx;
    } catch { return null; }
  }
  const env = (g, t, peak, a, r) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + r); };

  // paper sliding over paper: band-passed noise that sweeps up and fades
  function paperPage(ms = 700) {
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
  function paperLand() {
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
  function woodClick(kind) {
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
  function bellChime() {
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


  /* ---------- each theme's own sounds (themes.js picks the pack) ---------- */
  let packName = 'paper';
  const now = (c) => c.currentTime;
  function tone(c, dest, f, type, at, peak, a, r, f2) {
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + a + r);
    const g = c.createGain(); env(g, at, peak, a, r); o.connect(g).connect(dest); o.start(at); o.stop(at + a + r + 0.05); return o;
  }
  function hiss(c, dest, at, dur, type, f1, f2, peak, q) {
    const src = c.createBufferSource(); src.buffer = noise; src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const bp = c.createBiquadFilter(); bp.type = type; bp.Q.value = q || 0.8;
    bp.frequency.setValueAtTime(f1, at); bp.frequency.exponentialRampToValueAtTime(f2, at + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(bp).connect(g).connect(dest); src.start(at, Math.random() * 0.2, dur + 0.05);
  }
  // a plucked string (Karplus-Strong): noise ringing in a short delay loop
  function pluck(c, dest, f, at, peak, decay) {
    const d = c.createDelay(0.05); d.delayTime.value = Math.max(1 / f, 128 / c.sampleRate + 0.0005);
    const fb = c.createGain(); fb.gain.value = decay || 0.985; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    const src = c.createBufferSource(); src.buffer = noise; const g = c.createGain(); env(g, at, peak, 0.002, 1.6);
    const burst = c.createGain(); burst.gain.setValueAtTime(1, at); burst.gain.setValueAtTime(0, at + 1 / f * 2);
    src.connect(burst).connect(d); d.connect(lp).connect(fb).connect(d); lp.connect(g).connect(dest);
    src.start(at, 0, 0.05); setTimeout(() => { try { fb.disconnect(); } catch {} }, 2200);
  }
  // a bell with real (inharmonic) overtones
  function bellNote(c, dest, f, at, peak, len) { [[1, 1], [2.0, .5], [2.4, .35], [3.0, .25], [4.2, .15], [5.4, .08]].forEach(([k, v]) => tone(c, dest, f * k, 'sine', at, peak * v, 0.004, len / (1 + k * 0.4))); }
  const SOUNDS = {
    paper:   { page: paperPage, land: paperLand, click: woodClick, chime: bellChime },
    forest:  { page: paperPage, land: paperLand,
      click: (k) => { const c = audio(); if (!c) return; const t = now(c); tone(c, master, k === 'menu' ? 820 : 1040, 'sine', t, 0.06, 0.002, 0.05, 700); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c); [1568, 1976, 2349, 2637].sort(() => Math.random() - .5).slice(0, 3).forEach((f, i) => bellNote(c, bell, f, t + i * 0.11, 0.07, 1.4)); } },
    soft:    { page: (ms) => { const c = audio(); if (!c) return; hiss(c, master, now(c), Math.min(0.8, ms / 1000 * 0.8), 'bandpass', 1400, 3000, 0.05); },
      land: () => { const c = audio(); if (!c) return; tone(c, master, 1800, 'sine', now(c), 0.025, 0.003, 0.12); },
      click: (k) => { const c = audio(); if (!c) return; tone(c, master, k === 'toggle' ? 2400 : 2000, 'sine', now(c), 0.035, 0.002, 0.07); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c); [1568, 2093, 2637].forEach((f, i) => { tone(c, bell, f, 'triangle', t + i * 0.14, 0.11, 0.004, 0.7); tone(c, bell, f * 2, 'sine', t + i * 0.14, 0.02, 0.004, 0.3); }); } },
    cyber:   { page: (ms) => { const c = audio(); if (!c) return; const t = now(c), n = 4;
        for (let i = 0; i < n; i++) { const at = t + i * 0.055 + Math.random() * 0.02; tone(c, master, 200 + Math.random() * 1600, 'square', at, 0.025, 0.001, 0.03); hiss(c, master, at, 0.05, 'highpass', 3000, 6000, 0.05); }
        tone(c, master, 1400, 'sawtooth', t + 0.25, 0.02, 0.005, Math.min(0.35, ms / 2000), 120); },
      land: () => { const c = audio(); if (!c) return; const t = now(c); tone(c, master, 90, 'sine', t, 0.12, 0.003, 0.18, 40); tone(c, master, 2400, 'square', t, 0.015, 0.001, 0.02); },
      click: (k) => { const c = audio(); if (!c) return; tone(c, master, k === 'toggle' ? 2200 : k === 'menu' ? 1200 : 1700, 'square', now(c), 0.02, 0.001, 0.03); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c); [[880, 0], [1320, 0.08], [1760, 0.16]].forEach(([f, d]) => { tone(c, bell, f, 'square', t + d, 0.05, 0.002, 0.09); tone(c, bell, f * 1.005, 'sawtooth', t + d, 0.03, 0.002, 0.12); }); } },
    synth:   { page: (ms) => { const c = audio(); if (!c) return; const t = now(c), dur = Math.min(0.9, ms / 1000 * 0.9);
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 110; const o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 110.6;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 6; lp.frequency.setValueAtTime(200, t); lp.frequency.exponentialRampToValueAtTime(2600, t + dur * 0.5); lp.frequency.exponentialRampToValueAtTime(300, t + dur);
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(lp); o2.connect(lp); lp.connect(g).connect(master); o.start(t); o2.start(t); o.stop(t + dur + .05); o2.stop(t + dur + .05); },
      land: () => { const c = audio(); if (!c) return; tone(c, master, 55, 'sawtooth', now(c), 0.05, 0.004, 0.2, 50); },
      click: (k) => { const c = audio(); if (!c) return; const t = now(c), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; lp.connect(master); tone(c, lp, k === 'menu' ? 440 : 660, 'sawtooth', t, 0.05, 0.002, 0.08); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c), d = c.createDelay(1); d.delayTime.value = 0.18; const fb = c.createGain(); fb.gain.value = 0.35; d.connect(fb).connect(d); d.connect(bell);
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.connect(bell); lp.connect(d);
        [523, 659, 784, 1047].forEach((f, i) => tone(c, lp, f, 'sawtooth', t + i * 0.09, 0.07, 0.004, 0.22)); setTimeout(() => { try { fb.disconnect(); } catch {} }, 2500); } },
    scifi:   { page: (ms) => { const c = audio(); if (!c) return; const t = now(c), dur = Math.min(0.8, ms / 1000 * 0.8); tone(c, master, 380, 'sine', t, 0.05, dur * 0.4, dur * 0.6, 1500); hiss(c, master, t, dur, 'highpass', 4000, 8000, 0.015); },
      land: () => { const c = audio(); if (!c) return; tone(c, master, 240, 'sine', now(c), 0.06, 0.003, 0.12, 120); },
      click: (k) => { const c = audio(); if (!c) return; tone(c, master, k === 'toggle' ? 1600 : k === 'menu' ? 980 : 1250, 'sine', now(c), 0.05, 0.002, 0.05); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c); [660, 880, 1100].forEach((f, i) => tone(c, bell, f, 'sine', t + i * 0.1, 0.12, 0.005, 0.25)); } },
    space:   { page: (ms) => { const c = audio(); if (!c) return; const t = now(c), dur = Math.min(1.1, ms / 1000 * 1.1); hiss(c, master, t, dur, 'lowpass', 300, 1200, 0.12, 0.5); tone(c, master, 48, 'sine', t, 0.06, dur * 0.4, dur * 0.6, 40); },
      land: () => { const c = audio(); if (!c) return; tone(c, master, 70, 'sine', now(c), 0.08, 0.01, 0.35, 35); },
      click: (k) => { const c = audio(); if (!c) return; const t = now(c), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.connect(master); tone(c, lp, k === 'menu' ? 1100 : 1500, 'sine', t, 0.05, 0.002, 0.25); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c); [[1320, 0], [1320, 0.32], [990, 0.7]].forEach(([f, d], i) => tone(c, bell, f, 'sine', t + d, i === 1 ? 0.04 : 0.12, 0.004, 0.8)); } },
    gothic:  { page: (ms) => { paperPage(ms); const c = audio(); if (!c) return; const t = now(c), dur = Math.min(0.9, ms / 1000); [55, 82.4, 110].forEach((f) => tone(c, master, f, 'sine', t, 0.025, dur * 0.5, dur * 0.5)); },
      land: () => { const c = audio(); if (!c) return; tone(c, master, 60, 'sine', now(c), 0.1, 0.004, 0.25, 40); hiss(c, master, now(c), 0.15, 'lowpass', 500, 200, 0.05); },
      click: (k) => { const c = audio(); if (!c) return; const t = now(c), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700; hp.connect(master); const f = k === 'menu' ? 330 : 440; tone(c, hp, f, 'sawtooth', t, 0.05, 0.001, 0.12); tone(c, hp, f * 1.003, 'sawtooth', t, 0.03, 0.001, 0.1); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c); bellNote(c, bell, 294, t, 0.12, 2.4); bellNote(c, bell, 349, t + 0.45, 0.1, 2.4); } },
    western: { page: (ms) => { const c = audio(); if (!c) return; hiss(c, master, now(c), Math.min(0.8, ms / 1000 * 0.8), 'bandpass', 600, 1800, 0.08); },
      land: () => { const c = audio(); if (!c) return; const t = now(c); tone(c, master, 110, 'sine', t, 0.09, 0.003, 0.14, 60); hiss(c, master, t, 0.12, 'lowpass', 900, 300, 0.06); },
      click: (k) => { const c = audio(); if (!c) return; const t = now(c); tone(c, master, k === 'menu' ? 700 : 900, 'triangle', t, 0.06, 0.001, 0.05, 500); if (k === 'toggle') [4200, 5300].forEach((f, i) => tone(c, master, f, 'sine', t + 0.03 + i * 0.03, 0.012, 0.002, 0.15)); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c); pluck(c, bell, 196, t, 0.5); pluck(c, bell, 294, t + 0.12, 0.45); pluck(c, bell, 247, t + 0.24, 0.4); } },
    ocean:   { page: (ms) => { const c = audio(); if (!c) return; hiss(c, master, now(c), Math.min(1, ms / 1000), 'lowpass', 400, 1600, 0.12, 0.6); },
      land: () => { const c = audio(); if (!c) return; tone(c, master, 640, 'sine', now(c), 0.05, 0.002, 0.12, 180); },
      click: (k) => { const c = audio(); if (!c) return; tone(c, master, k === 'menu' ? 900 : 1200, 'sine', now(c), 0.05, 0.002, 0.06, k === 'menu' ? 1800 : 2400); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c); [[659, 0], [988, 0.16], [1319, 0.32]].forEach(([f, d]) => { tone(c, bell, f, 'sine', t + d, 0.12, 0.004, 1.1); tone(c, bell, f * 4, 'sine', t + d, 0.015, 0.002, 0.15); }); } },
    metal:   { page: (ms) => { const c = audio(); if (!c) return; hiss(c, master, now(c), Math.min(0.7, ms / 1000 * 0.7), 'bandpass', 2400, 3600, 0.05, 6); },
      land: () => { const c = audio(); if (!c) return; const t = now(c); [[180, .08], [431, .04], [1013, .02]].forEach(([f, v]) => tone(c, master, f, 'sine', t, v, 0.002, 0.2)); },
      click: (k) => { const c = audio(); if (!c) return; const t = now(c); hiss(c, master, t, 0.03, 'highpass', 3000, 5000, 0.08); tone(c, master, k === 'menu' ? 220 : 300, 'square', t, 0.02, 0.001, 0.03); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c); [[1000, .12], [2760, .05], [5400, .02]].forEach(([f, v]) => tone(c, bell, f, 'sine', t, v, 0.002, 1.2)); [[1000, .08], [2760, .03]].forEach(([f, v]) => tone(c, bell, f * 1.335, 'sine', t + 0.2, v, 0.002, 1)); } }
,
    magic:   { page: (ms) => { paperPage(ms); const c = audio(); if (!c) return; const t = now(c); [2093, 2349, 2637, 3136, 3520].sort(() => Math.random() - .5).slice(0, 4).forEach((f, i) => tone(c, master, f, 'sine', t + 0.08 + i * 0.07, 0.012, 0.003, 0.35)); },
      land: () => { const c = audio(); if (!c) return; tone(c, master, 880, 'sine', now(c), 0.02, 0.004, 0.25); },
      click: (k) => { const c = audio(); if (!c) return; const t = now(c); tone(c, master, k === 'menu' ? 988 : 1319, 'triangle', t, 0.05, 0.002, 0.18); tone(c, master, k === 'menu' ? 2963 : 3951, 'sine', t, 0.008, 0.002, 0.12); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c); [523, 659, 784, 988, 1175, 1568].forEach((f, i) => { tone(c, bell, f, 'triangle', t + i * 0.06, 0.09, 0.003, 0.9); tone(c, bell, f * 3, 'sine', t + i * 0.06, 0.01, 0.002, 0.3); }); } },
    modern:  { page: (ms) => { const c = audio(); if (!c) return; hiss(c, master, now(c), Math.min(0.35, ms / 2000), 'bandpass', 900, 2600, 0.035, 0.9); },
      land: () => { const c = audio(); if (!c) return; tone(c, master, 180, 'sine', now(c), 0.03, 0.002, 0.06); },
      click: (k) => { const c = audio(); if (!c) return; tone(c, master, k === 'toggle' ? 1300 : k === 'menu' ? 820 : 1050, 'sine', now(c), 0.03, 0.001, 0.03); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c); [[1047, 0], [1319, 0.12]].forEach(([f, d]) => { tone(c, bell, f, 'sine', t + d, 0.13, 0.003, 0.45); tone(c, bell, f * 4, 'sine', t + d, 0.012, 0.002, 0.08); }); } },
    medieval: { page: (ms) => { const c = audio(); if (!c) return; hiss(c, master, now(c), Math.min(0.9, ms / 1000 * 0.9), 'bandpass', 500, 1400, 0.1, 0.7); },
      land: () => { const c = audio(); if (!c) return; const t = now(c); tone(c, master, 120, 'triangle', t, 0.08, 0.002, 0.12, 70); hiss(c, master, t, 0.1, 'lowpass', 700, 250, 0.05); },
      click: (k) => { const c = audio(); if (!c) return; tone(c, master, k === 'menu' ? 260 : 330, 'triangle', now(c), 0.08, 0.001, 0.07, 170); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.connect(bell);
        [[392, 0, .14], [523, .14, .14], [659, .28, .14], [784, .42, .5]].forEach(([f, d, l]) => { const o = tone(c, lp, f, 'sawtooth', t + d, 0.06, 0.02, l); const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 6; vg.gain.value = f * 0.01; v.connect(vg).connect(o.frequency); v.start(t + d); v.stop(t + d + l + 0.1); }); } },
    hell:    { page: (ms) => { const c = audio(); if (!c) return; const t = now(c), dur = Math.min(1, ms / 1000); hiss(c, master, t, dur, 'lowpass', 120, 420, 0.16, 0.6); for (let i = 0; i < 5; i++) hiss(c, master, t + Math.random() * dur * 0.8, 0.03, 'highpass', 2500, 4000, 0.04); },
      land: () => { const c = audio(); if (!c) return; tone(c, master, 48, 'sine', now(c), 0.12, 0.005, 0.4, 30); },
      click: (k) => { const c = audio(); if (!c) return; const t = now(c); tone(c, master, k === 'menu' ? 110 : 150, 'square', t, 0.03, 0.001, 0.06, 80); hiss(c, master, t, 0.03, 'highpass', 2000, 3000, 0.03); },
      chime: () => { const c = audio(true); if (!c) return; const t = now(c); bellNote(c, bell, 220, t, 0.1, 2.6); bellNote(c, bell, 311, t, 0.08, 2.6); tone(c, bell, 55, 'sawtooth', t, 0.03, 0.3, 1.4); } }
  };
  const S = () => SOUNDS[packName] || SOUNDS.paper;
  const page = (ms) => S().page(ms), land = () => S().land(), click = (k) => S().click(k), chime = () => S().chime();
  function pack(name) { if (SOUNDS[name]) packName = name; }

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
  window.HawkzyFx = Object.freeze({ page, land, click, chime, alarm, stopAlarm, set, pack, test: () => { click(); setTimeout(() => page(700), 180); } });
  try { const L = window.HawkzyApp && window.HawkzyApp.look(); if (L) set({ on: L.sound !== false, vol: L.vol ?? 0.5, nOn: L.nsound !== false, nVol: L.nvol ?? 0.6, aOn: L.asound !== false, aVol: L.avol ?? 0.8, aKind: L.akind || 'bells' }); } catch {}
  try { if (window.TwbThemes) pack(window.TwbThemes.sound(document.documentElement.dataset.twbTheme)); } catch {}
})();
