/* The Windows Book — remote viewer.
   Shows the other PC (H.264 decoded on this PC's graphics card with WebCodecs), plays its sound,
   and sends this PC's mouse, keyboard and controller to it. */
(() => {
  const T = window.__TAURI__;
  const $ = (id) => document.getElementById(id);
  const mode = new URLSearchParams(location.search).get('mode') === 'games' ? 'games' : 'desk';
  document.body.classList.add(mode);
  const canvas = $('screen'), ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const wait = (t, s, btn) => {
    $('wait').hidden = false; $('waitT').textContent = t; $('waitS').textContent = s || '';
    const old = $('wait').querySelector('button'); if (old) old.remove();
    if (btn) { const b = document.createElement('button'); b.className = 'chip'; b.textContent = btn; b.onclick = close; $('wait').appendChild(b); }
  };
  let noteT = 0;
  const note = (msg, ms = 4000) => { const n = $('note'); n.textContent = msg; n.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => n.hidden = true, ms); };
  if (!T || !T.core) { wait('Only works in the app'); return; }
  const call = (c, a) => T.core.invoke(c, a || {});

  /* ---------- options (shared with the book's pages) ---------- */
  const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k)) }; } catch { return d; } };
  const opts = load('twb-rm-view-' + mode, { screen: 0, q: mode === 'games' ? '1080' : 'auto', fps: 60, audio: true });
  const fit = mode === 'games' && load('twb-rm-couch', { fit: false }).fit;
  const save = () => { try { localStorage.setItem('twb-rm-view-' + mode, JSON.stringify(opts)); } catch {} };
  const Q = { best: [0, 0, 35000], 1080: [1920, 1080, 15000], 720: [1280, 720, 6000], low: [1280, 720, 2500] };
  function wanted() {
    let [w, h, kbps] = Q[opts.q] || [0, 0, 0];
    if (opts.q === 'auto') {
      // this window's screen in real pixels, and a bitrate for it
      w = Math.round(screen.width * devicePixelRatio); h = Math.round(screen.height * devicePixelRatio);
      kbps = Math.min(40000, Math.max(8000, Math.round(w * h * opts.fps / 1e6 * 110)));
    }
    if (fit) { w = Math.round(screen.width * devicePixelRatio); h = Math.round(screen.height * devicePixelRatio); }
    return { screen: +opts.screen || 0, fps: +opts.fps || 60, kbps, maxW: w, maxH: h, audio: !!opts.audio, fit: !!fit };
  }

  /* ---------- video ---------- */
  let dec = null, codec = '', ts = 0, frames = 0, gotKey = false, lastFrame = 0;
  const hex = (n) => n.toString(16).padStart(2, '0');
  function spsCodec(b) {
    for (let i = 0; i + 7 < b.length; i++) {
      if (b[i] === 0 && b[i + 1] === 0 && b[i + 2] === 1 && (b[i + 3] & 0x1f) === 7) return `avc1.${hex(b[i + 4])}${hex(b[i + 5])}${hex(b[i + 6])}`;
    }
    return '';
  }
  function newDecoder(c) {
    if (dec) try { dec.close(); } catch {}
    codec = c;
    dec = new VideoDecoder({
      output: (f) => {
        if (canvas.width !== f.displayWidth || canvas.height !== f.displayHeight) { canvas.width = f.displayWidth; canvas.height = f.displayHeight; }
        ctx.drawImage(f, 0, 0);
        f.close();
        frames++; lastFrame = performance.now();
        if (!$('wait').hidden) $('wait').hidden = true;
      },
      error: (e) => { console.warn('decoder', e); gotKey = false; dec = null; }
    });
    dec.configure({ codec: c, optimizeForLatency: true, hardwareAcceleration: 'prefer-hardware' });
  }
  function video(b) {
    const key = b[0] === 1, data = b.subarray(1);
    if (key) {
      const c = spsCodec(data);
      if (c && (c !== codec || !dec || dec.state === 'closed')) newDecoder(c);
      gotKey = true;
    }
    if (!dec || !gotKey) return;
    // falling behind: skip to the next key frame
    if (dec.decodeQueueSize > 4 && !key) return;
    try { dec.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: (ts += 16666), data })); }
    catch (e) { gotKey = false; }
  }

  /* ---------- sound ---------- */
  let ac = null, rate = 48000, playAt = 0;
  function audio(b) {
    if (!opts.audio) return;
    if (!ac) { try { ac = new AudioContext({ sampleRate: rate, latencyHint: 'interactive' }); } catch { ac = new AudioContext({ latencyHint: 'interactive' }); } }
    if (ac.state === 'suspended') ac.resume();
    const n = b.length >> 2; if (!n) return;
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const buf = ac.createBuffer(2, n, rate), L = buf.getChannelData(0), R = buf.getChannelData(1);
    for (let i = 0; i < n; i++) { L[i] = dv.getInt16(i * 4, true) / 32768; R[i] = dv.getInt16(i * 4 + 2, true) / 32768; }
    const now = ac.currentTime;
    // keep 40–150 ms of sound queued: enough to play smoothly, little enough to stay in sync
    if (playAt < now + 0.02 || playAt > now + 0.25) playAt = now + 0.06;
    const src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); src.start(playAt);
    playAt += buf.duration;
  }

  /* ---------- messages from the other PC ---------- */
  let rtt = 0, screens = [];
  function ctl(m) {
    switch (m.t) {
      case 'started': screens = m.screens || screens; fillScreens(); break;
      case 'audio': rate = m.rate || 48000; if (ac && ac.sampleRate !== rate) { ac.close(); ac = null; } break;
      case 'pong': rtt = Math.round(performance.now() - m.at); break;
      case 'note': note(m.msg, 8000); break;
      case 'error': wait('The other PC could not share its screen', m.msg, 'Close'); break;
      case 'launched': note(m.ok ? 'Game starting on the other PC…' : 'The other PC could not start that game', 5000); break;
      case 'end': ended(); break;
    }
  }
  const td = new TextDecoder();
  const ch = new T.core.Channel();
  ch.onmessage = (d) => {
    const b = d instanceof ArrayBuffer ? new Uint8Array(d) : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : Array.isArray(d) ? Uint8Array.from(d) : null;
    if (!b || !b.length) return;
    const t = b[0], body = b.subarray(1);
    if (t === 2) video(body);
    else if (t === 3) audio(body);
    else if (t === 1) { try { ctl(JSON.parse(td.decode(body))); } catch {} }
  };
  let over = false;
  function ended() {
    if (over) return; over = true;
    releaseAll(); if (document.pointerLockElement) document.exitPointerLock();
    wait('Disconnected', 'The connection to the other PC ended.', 'Close');
  }
  const close = () => call('rv_close').catch(() => window.close());

  call('rv_attach', { channel: ch, opts: wanted() }).then((r) => {
    if (r.error) return wait('Not connected', r.error, 'Close');
    $('host').textContent = r.name; document.title = `${r.name} — The Windows Book`;
    screens = r.screens || []; fillScreens();
    wait(mode === 'games' ? 'Starting the stream…' : 'Waiting for the picture…', `Connected to ${r.name}${r.enc ? ' · ' + r.enc : ''}`);
  }).catch((e) => wait('Not connected', String(e), 'Close'));

  /* ---------- the bar ---------- */
  function fillScreens() {
    const s = $('scr');
    s.innerHTML = (screens.length ? screens : [{ idx: 0, name: 'Screen 1' }]).map((x) => `<option value="${x.idx}">${String(x.name).replace(/[<>&]/g, '')}</option>`).join('');
    s.value = String(opts.screen); if (s.selectedIndex < 0) { s.selectedIndex = 0; opts.screen = +s.value; }
    s.parentElement.hidden = screens.length < 2;
  }
  const restart = () => { save(); gotKey = false; call('rv_options', { opts: wanted() }); };
  $('scr').onchange = (e) => { opts.screen = +e.target.value; restart(); };
  $('q').value = opts.q; $('q').onchange = (e) => { opts.q = e.target.value; restart(); };
  $('fps').value = String(opts.fps); $('fps').onchange = (e) => { opts.fps = +e.target.value; restart(); };
  const paintSnd = () => $('snd').classList.toggle('on', !!opts.audio);
  paintSnd();
  $('snd').onclick = () => { opts.audio = !opts.audio; paintSnd(); if (!opts.audio && ac) { ac.close(); ac = null; } restart(); };
  $('lock').onclick = () => canvas.requestPointerLock();
  $('full').onclick = () => call('rv_fullscreen', { on: !full }).then(() => full = !full);
  let full = mode === 'games';
  $('bye').onclick = close;
  // show the bar near the top edge (always when there's no picture yet)
  let barT = 0;
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement) return;
    if (e.clientY < 40) { $('bar').classList.add('show'); clearTimeout(barT); }
    else if (!$('bar').matches(':hover')) { clearTimeout(barT); barT = setTimeout(() => $('bar').classList.remove('show'), 600); }
  });
  setInterval(() => {
    if (over) return;
    call('rv_ctl', { v: { t: 'ping', at: performance.now() } }).catch(() => {});
    const stale = lastFrame && performance.now() - lastFrame > 1500;
    $('stat').textContent = `${frames / 2 | 0} fps · ${rtt} ms${stale ? ' · picture paused' : ''}`;
    frames = 0;
  }, 2000);

  /* ---------- mouse + keyboard → the other PC ---------- */
  let queue = [], sendT = 0;
  const push = (e) => { queue.push(e); if (!sendT) sendT = setTimeout(flush, 8); };
  function flush() {
    sendT = 0; if (!queue.length || over) return;
    const ev = queue; queue = [];
    call('rv_input', { ev }).catch(() => {});
  }
  const inPic = () => canvas.width > 0 && $('wait').hidden;
  let pendingMove = null;
  function pos(e) {
    const r = canvas.getBoundingClientRect();
    // the picture inside the canvas box (object-fit: contain in game mode)
    const k = Math.min(r.width / canvas.width, r.height / canvas.height);
    const w = canvas.width * k, h = canvas.height * k, x0 = r.left + (r.width - w) / 2, y0 = r.top + (r.height - h) / 2;
    return { x: (e.clientX - x0) / w, y: (e.clientY - y0) / h };
  }
  canvas.addEventListener('mousemove', (e) => {
    if (!inPic()) return;
    if (document.pointerLockElement === canvas) { push({ k: 'mr', dx: e.movementX, dy: e.movementY }); return; }
    const p = pos(e); if (p.x < 0 || p.y < 0 || p.x > 1 || p.y > 1) return;
    // one absolute move per send is enough
    if (pendingMove) { pendingMove.x = p.x; pendingMove.y = p.y; return; }
    pendingMove = { k: 'mm', x: p.x, y: p.y }; push(pendingMove);
    setTimeout(() => pendingMove = null, 8);
  });
  const btn = (b) => (b === 0 ? 0 : b === 1 ? 1 : b === 2 ? 2 : b === 3 ? 3 : 4);
  const down = new Set();
  canvas.addEventListener('mousedown', (e) => {
    if (!inPic()) return; e.preventDefault(); canvas.focus();
    if (mode === 'games' && !document.pointerLockElement && autoLock) { canvas.requestPointerLock(); }
    if (!document.pointerLockElement) { const p = pos(e); push({ k: 'mm', x: p.x, y: p.y }); }
    down.add('m' + e.button); push({ k: 'md', b: btn(e.button) });
  });
  window.addEventListener('mouseup', (e) => { if (!down.delete('m' + e.button)) return; push({ k: 'mu', b: btn(e.button) }); });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('auxclick', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    if (!inPic()) return; e.preventDefault();
    const k = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1;
    // Windows: 120 per notch; the browser gives ~100 px per notch
    push({ k: 'wh', dy: Math.round(e.deltaY * k * 1.2), dx: Math.round(e.deltaX * k * 1.2) });
  }, { passive: false });
  let autoLock = mode === 'games';
  const keyOk = () => inPic() && !(document.activeElement && /SELECT|INPUT/.test(document.activeElement.tagName));
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.altKey && e.code === 'KeyQ') { e.preventDefault(); return close(); }
    if (e.code === 'F11' && !e.ctrlKey && !e.altKey) { e.preventDefault(); return $('full').click(); }
    if (!keyOk()) return;
    e.preventDefault();
    if (e.repeat && down.has(e.code)) { push({ k: 'kd', c: e.code }); return; }
    down.add(e.code); push({ k: 'kd', c: e.code });
  });
  window.addEventListener('keyup', (e) => {
    if (!down.delete(e.code)) return;
    e.preventDefault(); push({ k: 'ku', c: e.code });
  });
  function releaseAll() {
    for (const d of down) push(d[0] === 'm' && /^m\d$/.test(d) ? { k: 'mu', b: btn(+d[1]) } : { k: 'ku', c: d });
    down.clear(); flush();
  }
  window.addEventListener('blur', releaseAll);
  document.addEventListener('pointerlockchange', () => {
    $('lock').classList.toggle('on', document.pointerLockElement === canvas);
    if (!document.pointerLockElement && mode === 'games') { autoLock = false; note('Mouse released — click the picture to catch it again', 3000); setTimeout(() => autoLock = true, 400); }
  });

  /* ---------- controller → a virtual Xbox controller on the other PC ---------- */
  const BTN = [0x1000, 0x2000, 0x4000, 0x8000, 0x0100, 0x0200, 0, 0, 0x0020, 0x0010, 0x0040, 0x0080, 0x0001, 0x0002, 0x0004, 0x0008, 0x0400];
  let lastPad = '', lastPadT = 0, padSeen = false;
  const ax = (v, inv) => { const d = Math.abs(v) < 0.08 ? 0 : v; return Math.max(-32768, Math.min(32767, Math.round((inv ? -d : d) * 32767))); };
  function pollPad() {
    requestAnimationFrame(pollPad);
    if (over) return;
    const p = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((g) => g && g.connected);
    if (!p) return;
    if (!padSeen) { padSeen = true; note(`Controller found: ${p.id.replace(/\(.*\)/, '').trim() || 'gamepad'}`, 3000); }
    let bits = 0;
    p.buttons.forEach((b, i) => { if (b.pressed && BTN[i]) bits |= BTN[i]; });
    const lt = Math.round(((p.buttons[6] && p.buttons[6].value) || 0) * 255), rt = Math.round(((p.buttons[7] && p.buttons[7].value) || 0) * 255);
    const a = p.axes;
    const s = [bits & 255, bits >> 8, lt, rt];
    for (const [v, inv] of [[a[0] || 0, false], [a[1] || 0, true], [a[2] || 0, false], [a[3] || 0, true]]) { const n = ax(v, inv) & 0xffff; s.push(n & 255, n >> 8); }
    s.push(p.index & 255);
    const key = s.join(','), now = performance.now();
    if (key === lastPad && now - lastPadT < 500) return;
    lastPad = key; lastPadT = now;
    call('rv_pad', { s }).catch(() => {});
  }
  requestAnimationFrame(pollPad);
  canvas.tabIndex = 0;
  canvas.focus();
})();
