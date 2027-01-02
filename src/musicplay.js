/* =========================================================
   Music (chapter XVI): the player itself. It has no page of its own, so the music plays on in every chapter.
   Local:     songs on this PC (music.rs), through an equaliser, with crossfade and volume levelling
   Streaming: Spotify, in the book (spotify.rs, Spotify's own Web Playback SDK) or in Spotify's own player ('web')
   Only one of them plays at a time. music.js draws the pages and listens to 'twb-mu'.
   ========================================================= */
(function () {
  const H = window.hawkzy || {}, load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return { ...d }; } };
  const HZ = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const PRESETS = { Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], Rock: [5, 4, 2, -1, -2, -1, 1, 3, 4, 5], Pop: [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2], Dance: [6, 5, 3, 0, -1, -2, 0, 2, 4, 4], 'Hip-hop': [6, 5, 2, 2, -1, -1, 1, 0, 2, 3], Metal: [4, 3, 1, 2, -2, -1, 1, 3, 4, 4], Classical: [3, 2, 1, 1, 0, 0, 0, 1, 2, 3], Jazz: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3], 'More bass': [7, 6, 5, 2, 0, 0, 0, 0, 0, 0], 'More treble': [0, 0, 0, 0, 0, 1, 3, 5, 6, 7], Voices: [-3, -2, 0, 2, 4, 4, 3, 2, 0, -1], Night: [-4, -2, 0, 2, 3, 3, 2, 0, -2, -4] };
  const S = load('twb-mu', { vol: .8, mute: false, shuffle: false, repeat: 'off', eqOn: false, eq: PRESETS.Flat.slice(), preset: 'Flat', fade: 0, level: true, web: true, last: null });
  let saveT = 0; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem('twb-mu', JSON.stringify(S)); } catch {} }, 250); };
  // what plays: side = local | spot (Spotify in the book) | web (Spotify's own player)
  const P = { side: '', song: null, list: null, q: [], at: -1, playing: false, wait: '', pos: 0, dur: 0, next: [] };
  const tell = (what) => document.dispatchEvent(new CustomEvent('twb-mu', { detail: what || 'state' }));
  const say = (t) => document.dispatchEvent(new CustomEvent('twb-mu-say', { detail: String((t && t.message) || t) }));

  /* ---------- Local: two decks, so one song can start while the other ends ---------- */
  let C = null, decks = [], on = 0, pre, bands = [], an, out, token = 0, bad = 0, fading = false;
  function rig() {
    if (C) { if (C.state === 'suspended') C.resume(); return; }
    C = new AudioContext({ latencyHint: 'playback' });
    pre = C.createGain(); an = C.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = .72; an.minDecibels = -85; an.maxDecibels = -15; out = C.createGain();
    bands = HZ.map((f, i) => { const b = C.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking'; b.frequency.value = f; b.Q.value = 1.1; return b; });
    [pre, ...bands, an, out, C.destination].reduce((a, b) => (a.connect(b), b));
    decks = [0, 1].map((n) => {
      const el = new Audio(); el.crossOrigin = 'anonymous'; el.preload = 'auto';
      const g = C.createGain(); C.createMediaElementSource(el).connect(g); g.connect(pre);
      const d = { el, g, id: '', song: null };
      el.addEventListener('ended', () => { if (n === on && !fading) after(); });
      el.addEventListener('error', () => { if (n === on && el.src && P.side === 'local') broken(d); });
      el.addEventListener('pause', () => { if (n === on && P.side === 'local' && !el.ended && !d.hold) { P.playing = false; tell(); } });
      el.addEventListener('playing', () => { d.hold = false; if (n === on && P.side === 'local') { bad = 0; P.playing = true; P.wait = ''; tell(); } });
      el.addEventListener('durationchange', () => { if (n === on && P.side === 'local' && !d.hold && isFinite(el.duration)) { P.dur = el.duration; tell('time'); } });
      el.addEventListener('timeupdate', () => { if (n === on && P.side === 'local') watch(d); });
      return d;
    });
    tone(); loud();
  }
  function tone() {
    if (!C) return; const t = C.currentTime, top = Math.max(0, ...S.eq);
    bands.forEach((b, i) => b.gain.setTargetAtTime(S.eqOn ? S.eq[i] : 0, t, .03));
    pre.gain.setTargetAtTime(S.eqOn ? Math.pow(10, -top / 20) : 1, t, .03);                 // what is made louder gets its room first, so nothing crackles
  }
  const curve = (v) => v * v;                                                              // the ear hears in steps, not in a straight line
  function loud() { const v = S.mute ? 0 : S.vol; if (C) out.gain.setTargetAtTime(curve(v), C.currentTime, .02); if (spotOn && H.spotify) H.spotify.do('vol', curve(v)).catch(() => {}); }
  const level = (s) => (S.level && s && s.gain != null ? Math.min(2, Math.pow(10, s.gain / 20)) : 1);
  const addr = async (s, made) => { if (s.odd || made) { await H.music.make(s.id); return H.music.url('made', s.id); } return H.music.url('song', s.id); };
  async function put(d, s, made) { const u = await addr(s, made); d.id = s.id; d.song = s; d.made = !!made || s.odd; d.el.src = u; }
  async function broken(d) {
    const s = d.song; if (!s) return;
    if (!d.made) { const t = ++token; P.wait = 'Getting it ready…'; tell(); try { await put(d, s, true); if (t !== token) return; await d.el.play(); return; } catch (e) { if (t !== token) return; say(`${s.title}: ${e.message || e}`); } }
    if (++bad > 4 || P.q.length < 2) { P.playing = false; P.wait = ''; return tell(); }
    setTimeout(() => step(1), 400);
  }
  function watch(d) {
    if (d.hold || !P.song || d.id !== P.song.id) return;          // still the song before
    P.pos = d.el.currentTime; tell('time');
    const left = d.el.duration - d.el.currentTime; if (!isFinite(left) || fading) return;
    const other = decks[1 - on], n = peek(); if (!n) return;
    if (left < S.fade + 12 && other.id !== n.id && !n.odd) { put(other, n).catch(() => {}); other.g.gain.value = 0; }        // the next one waits, so there is no gap
    if (S.fade > 0 && left <= S.fade && d.el.duration > S.fade * 2.5 && other.id === n.id) cross(d, other);
  }
  function cross(a, b) {
    fading = true; const t = C.currentTime, f = S.fade, n = 24, up = Float32Array.from({ length: n }, (_, i) => Math.sin(i / (n - 1) * Math.PI / 2) * level(b.song)), down = Float32Array.from({ length: n }, (_, i) => Math.cos(i / (n - 1) * Math.PI / 2) * level(a.song));
    a.g.gain.cancelScheduledValues(t); b.g.gain.cancelScheduledValues(t); a.g.gain.setValueCurveAtTime(down, t, f); b.g.gain.setValueCurveAtTime(up, t, f);
    b.el.currentTime = 0; b.el.play().catch(() => {}); move(1); on = 1 - on; P.song = b.song; P.pos = 0; P.dur = b.el.duration || b.song.dur; remember(); tell('song');
    setTimeout(() => { a.el.pause(); a.id = ''; fading = false; }, f * 1000 + 60);
  }
  function quiet() { token++; fading = false; decks.forEach((d) => { d.el.pause(); d.g.gain.cancelScheduledValues(0); d.id = ''; }); }
  async function start(s, from) {
    await others('local'); rig(); const t = ++token; fading = false;
    const ready = decks[1 - on].id === s.id && !from; decks[on].el.pause();
    if (ready) { decks[on].id = ''; on = 1 - on; }
    const d = decks[on]; d.hold = true; decks[1 - on].el.pause();
    Object.assign(P, { side: 'local', song: s, pos: from || 0, dur: s.dur || 0, playing: true, wait: s.odd ? 'Getting it ready…' : '' }); remember(); tell('song');
    d.g.gain.cancelScheduledValues(0); d.g.gain.value = level(s);
    try { if (!ready) await put(d, s); if (t !== token) return; if (from) d.el.currentTime = from; else if (ready) d.el.currentTime = 0; await d.el.play(); }
    catch (e) { if (t !== token || e.name === 'AbortError' || d.el.error) return; P.wait = ''; if (s.odd) { say(`${s.title}: ${e.message || e}`); if (++bad < 5 && P.q.length > 1) return step(1); } d.hold = false; P.playing = false; tell(); }
  }

  /* ---------- the order: as listed, shuffled, repeated, and what you put next ---------- */
  let order = [], own = null;          // own: the order on the page when you sorted it
  function mix() { order = own ? own.slice() : P.q.map((_, i) => i); if (S.shuffle) { for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } const k = order.indexOf(P.at); if (k > 0) { order.splice(k, 1); order.unshift(P.at); } } }
  const good = (i) => P.q[i] && !P.q[i].miss;
  function find(dir) {
    let k = order.indexOf(P.at);
    for (let n = 0; n < order.length; n++) { k += dir; if (k < 0 || k >= order.length) { if (S.repeat !== 'all' && dir > 0) return -1; k = (k + order.length) % order.length; } if (good(order[k])) return order[k]; }
    return -1;
  }
  const peek = () => (S.repeat === 'one' ? P.song : P.next[0] || P.q[find(1)] || null);
  function move(dir) { if (dir > 0 && S.repeat !== 'one') { if (P.next.length) { P.next.shift(); return; } const i = find(1); if (i >= 0) P.at = i; } }
  function after() { const n = peek(); if (!n) { P.playing = false; P.pos = 0; return tell(); } move(1); start(n); }
  function step(dir) {
    if (P.side === 'web') return H.music.webPress(dir > 0 ? 'next' : 'prev').catch(say);
    if (P.side === 'spot') return H.spotify.do(dir > 0 ? 'next' : 'prev').catch(say);
    if (!P.song) return;
    if (dir < 0 && P.pos > 4) return seek(0);
    if (dir > 0 && P.next.length) return start(P.next.shift());
    const i = find(dir); if (i < 0) { if (dir < 0) return seek(0); quiet(); P.playing = false; P.pos = 0; return tell(); }
    P.at = i; start(P.q[i]);
  }

  /* ---------- Spotify in the book ---------- */
  let device = '', spotOn = false, asked = 0, tick = 0, seen = { at: 0, pos: 0 }, want = [];
  const wake = () => new Promise((ok, no) => {
    if (device) return ok(device);
    want.push([ok, no]); if (want.length > 1) return;
    H.spotify.page(true).then(() => setTimeout(() => { if (!device) { want.splice(0).forEach((w) => w[1](new Error('Spotify’s player didn’t start. Check the connection and try again'))); H.spotify.page(false).catch(() => {}); } }, 20000), (e) => want.splice(0).forEach((w) => w[1](e)));
  });
  async function spot(o) {            // { list, songs, at, context }
    const s = o.songs[o.at]; if (!s) return; const me = ++asked;
    await others('spot'); Object.assign(P, { side: 'spot', list: o.list, q: o.songs, at: o.at, song: s, pos: 0, dur: s.dur, playing: true, wait: 'Starting Spotify…', next: [] }); spotOn = true; tell('song');
    try { const d = await wake(); if (me !== asked || P.side !== 'spot') return; loud(); await H.spotify.play({ device: d, context: o.context, uris: o.context ? null : o.songs.slice(o.at, o.at + 100).filter(Boolean).map((x) => x.id), at: s.id }); if (S.shuffle || S.repeat !== 'off') H.spotify.mode(d, { shuffle: S.shuffle, repeat: REP[S.repeat] }).catch(() => {}); }
    catch (e) { if (me !== asked) return; P.wait = ''; P.playing = false; say(e); tell(); }
  }
  const REP = { off: 'off', all: 'context', one: 'track' };
  function spotEv({ t, v }) {
    if (t === 'ready') { device = v; loud(); want.splice(0).forEach((w) => w[0](v)); }
    else if (t === 'away') device = '';
    else if (t === 'free') { drop('Playing in the book needs Spotify Premium. Spotify’s own player works with a free account: choose it in the Streaming box'); }
    else if (t === 'auth' || t === 'bad') drop(t === 'auth' ? 'Spotify wants you to sign in again' : 'Spotify’s player can’t start: ' + v);
    else if (t === 'err') say('Spotify: ' + v);
    else if (t === 'state' && P.side === 'spot') {
      if (!v) { P.playing = false; return tell(); }
      const k = v.track, was = P.song && P.song.id, i = P.q.findIndex((x) => x && x.id === k.uri);
      if (was !== k.uri || !P.song) { P.song = i >= 0 ? P.q[i] : { id: k.uri, title: k.name, artist: k.artists.join(', '), album: k.album, dur: v.dur / 1000, pic: (k.pics[0] || {}).url, thumb: (k.pics[k.pics.length - 1] || {}).url }; if (i >= 0) P.at = i; }
      P.playing = !v.paused; P.wait = v.loading ? 'Loading…' : ''; P.dur = v.dur / 1000; seen = { at: performance.now(), pos: v.pos / 1000 }; P.pos = seen.pos;
      tell(was !== k.uri ? 'song' : 'state');
    }
  }
  function drop(m) { want.splice(0).forEach((w) => w[1](new Error(m))); if (!want.length && P.side === 'spot' && P.wait === '') say(m); device = ''; H.spotify.page(false).catch(() => {}); P.playing = false; P.wait = ''; tell(); }

  /* ---------- Spotify's own player: its title says what plays ---------- */
  function webTitle(t) {
    const m = /^(.+?)\s+[•·]\s+(.+)$/.exec(t || '');
    if (!m) { if (P.side === 'web' && P.playing) { P.playing = false; tell(); } return; }
    const was = P.side === 'web' && P.song && P.song.title === m[1] && P.song.artist === m[2];
    if (P.side !== 'web') { if (decks.length) quiet(); if (P.side === 'spot') H.spotify.do('pause').catch(() => {}); }
    Object.assign(P, { side: 'web', playing: true, wait: '', list: null, q: [], at: -1, next: [] });
    if (!was) { P.song = { id: 'web:' + t, title: m[1], artist: m[2], album: '', dur: 0 }; P.pos = P.dur = 0; }
    tell(was ? 'state' : 'song');
  }
  async function others(side) {
    if (side !== 'local' && decks.length) quiet();
    if (P.side === 'spot' && side !== 'spot' && P.playing) await H.spotify.do('pause').catch(() => {});
    if (P.side === 'web' && side !== 'web' && P.playing) await H.music.webPress('toggle').catch(() => {});
  }

  /* ---------- the buttons ---------- */
  function toggle() {
    if (!P.song) return; if (P.side === 'web') return H.music.webPress('toggle').catch(say);
    if (P.side === 'spot') return device ? H.spotify.do('toggle').catch(say) : spot({ list: P.list, songs: P.q, at: P.at, context: P.list && P.list.uri });
    rig(); const d = decks[on];
    if (P.playing && d.hold) { token++; d.hold = false; d.el.pause(); d.id = ''; P.playing = false; P.wait = ''; return tell(); }          // still getting ready
    if (d.id !== P.song.id) return start(P.song, P.pos);
    if (d.el.paused) d.el.play().catch(say); else { if (fading) { decks[1 - on].el.pause(); } d.el.pause(); }
  }
  function pause() { if (P.playing) toggle(); }
  function seek(s) { s = Math.max(0, Math.min(P.dur || 0, s)); P.pos = s; if (P.side === 'spot') { seen = { at: performance.now(), pos: s }; H.spotify.do('seek', Math.round(s * 1000)).catch(say); } else if (P.side === 'local') { if (decks.length && decks[on].id === (P.song || {}).id) decks[on].el.currentTime = s; } tell('time'); }
  function play(list, songs, at, ord) { own = ord || null; P.list = list; P.q = songs; P.at = at; P.next = []; mix(); if (S.shuffle) { const k = order.indexOf(at); if (k > 0) { order.splice(k, 1); order.unshift(at); } } bad = 0; start(songs[at]); }
  const remember = () => { if (P.side === 'local' && P.song) { S.last = { list: P.list, id: P.song.id }; save(); } };
  function set(k, v) {
    S[k] = v; save();
    if (k === 'eq' || k === 'eqOn') tone(); if (k === 'vol' || k === 'mute') loud();
    if (k === 'level' && C && P.song) decks[on].g.gain.setTargetAtTime(level(P.song), C.currentTime, .1);
    if (k === 'shuffle') mix();
    if ((k === 'shuffle' || k === 'repeat') && P.side === 'spot' && device) H.spotify.mode(device, k === 'shuffle' ? { shuffle: v } : { repeat: REP[v] }).catch(say);
    if ((k === 'shuffle' || k === 'repeat') && decks.length) decks[1 - on].id = fading ? decks[1 - on].id : '';                 // another song comes next now
    tell();
  }
  function soon(s) { if (P.side === 'spot') return device && H.spotify.mode(device, { queue: s.id }).then(() => say(`${s.title} comes next`), say); if (!P.song || P.side !== 'local') return play(P.list, [s], 0); P.next.push(s); if (decks.length && !fading) decks[1 - on].id = ''; say(`${s.title} comes next`); }
  // the playlist on the page changed (another order, a song gone): the order of playing follows it
  function relist(id, songs) { if (!P.list || P.list.id !== id || P.side !== 'local') return; own = null; P.q = songs; const i = songs.findIndex((x) => P.song && x.id === P.song.id); P.at = i; mix(); if (decks.length && !fading) decks[1 - on].id = ''; }

  /* ---------- a timer to fall asleep with ---------- */
  let sleepT = 0, sleepAt = 0;
  function sleep(min) { clearTimeout(sleepT); sleepAt = min ? Date.now() + min * 60000 : 0; if (min) sleepT = setTimeout(() => { sleepAt = 0; pause(); tell(); }, min * 60000); tell(); }

  /* ---------- the sound as a picture: [64 bands 0–255, a wave -1…1] ---------- */
  const F = new Uint8Array(2048), W = new Float32Array(1024), B = new Float32Array(64); let ear = null, earOn = '';
  const edge = Array.from({ length: 65 }, (_, i) => 40 * Math.pow(400, i / 64));
  function look(want) {
    const need = want && P.playing && ((P.side === 'spot' && !!device) || P.side === 'web');
    if ((need ? P.side : '') !== earOn && H.music) { earOn = need ? P.side : ''; H.music.ear(need, P.side).catch(() => {}); if (!need) ear = null; }
    if (!want) return null;
    if (P.side === 'local' && an) { an.getByteFrequencyData(F); an.getFloatTimeDomainData(W); const hz = C.sampleRate / an.fftSize; for (let i = 0; i < 64; i++) { const a = Math.floor(edge[i] / hz), b = Math.max(a + 1, Math.floor(edge[i + 1] / hz)); let m = 0; for (let k = a; k < b && k < 2048; k++) if (F[k] > m) m = F[k]; B[i] = m; } return { bands: B, wave: W }; }
    return ear && P.playing ? ear : null;
  }
  if (H.music) { H.music.onEar(([b, w]) => { ear = { bands: b, wave: w.map((x) => x / 127) }; }); H.music.onWeb((e) => { if (e.kind === 'spotify') webTitle(e.title); }); }
  if (H.spotify) H.spotify.onEv(spotEv);

  /* ---------- Windows: the media keys, and the little window with what plays ---------- */
  const ms = navigator.mediaSession;
  if (ms) Object.entries({ play: toggle, pause, nexttrack: () => step(1), previoustrack: () => step(-1), seekto: (d) => seek(d.seekTime) }).forEach(([k, f]) => { try { ms.setActionHandler(k, (d) => { if (P.side === 'local') f(d); }); } catch {} });
  document.addEventListener('twb-mu', (e) => {
    if (e.detail === 'time') return;
    const li = [...document.querySelectorAll('#menu li')].find((l) => l.dataset.chapter === 'Music'); if (li) { li.classList.toggle('mu-on', P.playing); li.title = P.song && P.playing ? `Music · ${P.song.title}${P.song.artist ? ' · ' + P.song.artist : ''}` : 'Music'; }
    clearInterval(tick); if (P.playing && P.side === 'spot') tick = setInterval(() => { P.pos = Math.min(P.dur, seen.pos + (performance.now() - seen.at) / 1000); tell('time'); }, 250);
    if (!ms || P.side !== 'local' || !P.song) return;
    ms.playbackState = P.playing ? 'playing' : 'paused';
    if (e.detail === 'song') { try { ms.metadata = new MediaMetadata({ title: P.song.title, artist: P.song.artist, album: P.song.album, artwork: P.song.cover ? [{ src: H.music.url('art', P.song.id), type: 'image/jpeg' }] : [] }); } catch {} }
  });
  window.TwbMu = { P, S, HZ, PRESETS, play, spot, toggle, pause, step, seek, set, soon, relist, sleep, sleepAt: () => sleepAt, look, say, tell, webTitle, device: () => device, test: { decks: () => decks, ctx: () => C } };
})();
