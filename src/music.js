/* =========================================================
   Music (Media chapter, see media.js)
   Left page:  two boxes: Local (your playlists on this PC) and Streaming (your Spotify)
   Right page: what plays, and under it the playlist, the lyrics, the visuals, the music video and the sound
   The playing is done by musicplay.js, the files by music.rs, Spotify by spotify.rs.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const mmss = (s) => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
  const long = (s) => (s < 60 ? '' : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min`);
  const many = (n, w) => `${Number(n || 0).toLocaleString('en-GB')} ${w}${n === 1 ? '' : 's'}`;
  const H = window.hawkzy || {}, live = !!H.music, M = window.TwbMu, P = M.P, S = M.S;
  const I = { play: '<path d="M8 5.200v13.600L19 12z" class="f"/>', pause: '<path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" class="f"/>', next: '<path d="M6 5.500v13l9-6.500z" class="f"/><path d="M17.500 5.500v13"/>', prev: '<path d="M18 5.500v13L9 12z" class="f"/><path d="M6.500 5.500v13"/>',
    mix: '<path d="M3 7h3.500c5 0 6 10 11 10H21M3 17h3.500c2 0 3.300-1.600 4.400-3.500M13 10.500C14 8.600 15.400 7 17.500 7H21M18.500 4.500L21 7l-2.500 2.500M18.500 14.500L21 17l-2.500 2.500"/>', rep: '<path d="M4 11V9.500A2.500 2.500 0 0 1 6.500 7H19M16.500 4.500L19 7l-2.500 2.500M20 13v1.500a2.500 2.500 0 0 1-2.500 2.500H5M7.500 19.500L5 17l2.500-2.500"/>',
    vol: '<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" class="f"/><path d="M15 9a4 4 0 0 1 0 6M17.500 6.500a8 8 0 0 1 0 11"/>', mute: '<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" class="f"/><path d="M15.500 9.500l5 5M20.500 9.500l-5 5"/>', vid: '<rect x="3" y="5.500" width="18" height="13" rx="2.500"/><path d="M10 9.200v5.600l4.800-2.800z" class="f"/>', heart: '<path d="M12 19.500C5 15 3.500 11.500 3.500 9A4.400 4.400 0 0 1 12 7.500 4.400 4.400 0 0 1 20.500 9c0 2.500-1.500 6-8.500 10.500z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', dots: '<circle cx="5.500" cy="12" r="1.700" class="f"/><circle cx="12" cy="12" r="1.700" class="f"/><circle cx="18.500" cy="12" r="1.700" class="f"/>', note: '<path d="M9 17.500V6l10-2v11.500"/><ellipse cx="6.700" cy="17.500" rx="2.500" ry="2.100" class="f"/><ellipse cx="16.700" cy="15.500" rx="2.500" ry="2.100" class="f"/>', big: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', find: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/>', again: '<path d="M19 12a7 7 0 1 1-2.200-5.100M19 4v4h-4"/>' };
  const ic = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

  /* ---------- a preview without the app core: made-up songs, nothing sounds ---------- */
  const demo = live ? null : (() => {
    const A = ['Paper Lanterns', 'The Night Ferry', 'Amber Coast', 'Hollow Pines', 'Velvet Static', 'North of June'], T = ['Glass Harbour', 'Slow Comet', 'Letters in the Rain', 'Ninety Lights', 'Golden Hour Drive', 'Static Bloom', 'Winter Radio', 'Two Suns', 'Ferris Wheel', 'Low Tide', 'Copper Sky', 'Homebound'];
    const song = (i) => ({ id: 's' + i, title: T[i % 12], artist: A[i % 6], album: ['Tides', 'Neon Garden', 'Postcards'][i % 3], dur: 150 + (i * 37) % 160, ext: ['mp3', 'flac', 'mp3', 'ogg'][i % 4], kbps: 320, rate: 44100, cover: false, year: '202' + i % 6, path: 'C:\\Music\\' + T[i % 12] + '.mp3', miss: i === 9, hue: i * 47 });
    const L = [['Road trip', 48], ['Late night coding', 132], ['Gym', 36], ['Old favourites', 214], ['Rainy Sunday', 27], ['Party 2026', 88]].map(([name, n], i) => ({ id: 'l' + i, name, n, dur: n * 221, covers: [], unread: 0 })), list = (n) => Array.from({ length: n }, (_, i) => song(i));
    const sp = { client: false, signed: false, me: { name: 'Player One', product: 'premium' }, redirect: 'http://127.0.0.1:8899/callback' };
    return { sp, music: { state: async () => ({ lists: L }), list: async (id) => list((L.find((l) => l.id === id) || L[0]).n), add: async () => null, create: async (name) => { L.push({ id: 'n' + Date.now(), name, n: 0, dur: 0, covers: [] }); return { id: L[L.length - 1].id }; }, copy: async () => ({ n: 1 }), edit: async (id, p) => { const x = L.find((l) => l.id === id); if (x && p.name) x.name = p.name; return L; }, del: async (id) => { L.splice(L.findIndex((l) => l.id === id), 1); return L; }, again: async () => 0, save: async () => '', show: async () => {}, here: async () => {}, video: async () => false,
      lyrics: async () => ({ timed: true, from: 'the preview', text: Array.from({ length: 40 }, (_, i) => `[${String(Math.floor(i * 5 / 60)).padStart(2, '0')}:${String(i * 5 % 60).padStart(2, '0')}.00]${['This is where the words will stand', 'one line lights up at a time', 'made up for this little preview', 'and it follows along in gold'][i % 4]}`).join('\n') }), web: async () => {}, webMove: async () => {}, webHide: async () => {}, webUrl: async () => '', webForget: async () => {}, url: () => '', onScan() {}, onChanged() {}, onDropped() {} },
      spotify: { state: async () => ({ ...sp }), client: async () => { sp.client = true; return { ...sp }; }, login: async () => { sp.signed = true; return { ...sp }; }, loginStop: async () => {}, logout: async () => { sp.signed = false; return { ...sp }; }, open: async () => {}, lists: async () => [{ id: 'liked', name: 'Liked Songs', n: 612, mine: true }, ...['Discover', 'Focus Flow', 'Indie Mix', 'Summer 26', 'Deep House', 'Acoustic Mornings', 'Throwback'].map((name, i) => ({ id: 'p' + i, name, n: 30 + i * 17, uri: 'spotify:playlist:p' + i, mine: i < 4, owner: 'Player One' }))], list: async (id, at) => ({ total: 120, items: list(120).slice(at, at + 50).map((s, i) => ({ ...s, miss: false, at: at + i })), more: at < 70 }), search: async () => list(20), like: async (u, s) => s ?? true, put: async () => {} } };
  })();
  const A = live ? H.music : demo.music, Z = live ? H.spotify : demo.spotify;

  let L = null, R = null, lists = [], sp = {}, spLists = null, open = load('twb-mu-open', { side: 'local', id: '' }), mode = load('twb-mu-stream', ''), tab = 'list', songs = [], total = 0, filter = '', sort = 'own', picked = new Set(), lastPick = -1, scan = null, setup = false, found = null, ownId = '';
  const errT = (e) => String((e && e.message) || e);
  let msgT = 0; const say = (t, bad) => { clearTimeout(msgT); const el = R && R.querySelector('.mu-msg'); if (!el) return; el.textContent = t || ''; el.hidden = !t; el.classList.toggle('bad', !!bad); if (t) msgT = setTimeout(() => say(''), bad ? 9000 : 4500); };
  const fail = (e) => say(errT(e), true);
  document.addEventListener('twb-mu-say', (e) => say(e.detail, / can|wrong|problem|missing|needs|doesn|wait|No |sign/i.test(e.detail)));
  const openList = () => (open.side === 'local' ? lists : spLists || []).find((x) => x.id === open.id);
  const webbed = () => open.side === 'stream' && mode === 'web';

  /* ---------- covers: the song's own picture, or a small drawing in a colour of its own ---------- */
  const hueOf = (s) => { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const blank = (name) => `<span class="mu-no" style="--h:${hueOf(name)}">${ic('note')}</span>`;
  const pic = (s, big) => { const u = s && (s.pic || s.thumb ? (big ? s.pic || s.thumb : s.thumb || s.pic) : s.cover && live ? A.url(big ? 'art' : 'cover', s.id) : ''); return u ? `<img src="${esc(u)}" alt="" loading="lazy" draggable="false">` : blank(s ? s.album || s.title : ''); };
  const tilePic = (x) => (x.id === 'liked' ? `<span class="mu-no liked">${ic('heart')}</span>` : x.pic ? `<img src="${esc(x.pic)}" alt="" loading="lazy" draggable="false">` : x.covers && x.covers.length && live ? (x.covers.length > 3 ? `<span class="mu-four">${x.covers.map((c) => `<img src="${A.url('cover', c)}" alt="" loading="lazy" draggable="false">`).join('')}</span>` : `<img src="${A.url('art', x.covers[0])}" alt="" loading="lazy" draggable="false">`) : blank(x.name));

  /* ---------- the pages ---------- */
  function left() {
    return `<div class="mu mu-l"><div class="mu-two"><section class="pane grow mu-local"></section><section class="pane grow mu-stream"></section></div></div>`;
  }
  const TABS = [['list', 'Playlist'], ['words', 'Lyrics'], ['vis', 'Visuals'], ['video', 'Video'], ['sound', 'Sound']];
  function right() {
    return `<div class="mu mu-r"><section class="mu-now"></section><p class="mu-msg" hidden role="status"></p>
      <div class="tool-tabs mu-tabs" role="tablist">${TABS.map(([k, t]) => `<button class="tool-tab" role="tab" data-tab="${k}">${t}</button>`).join('')}</div><div class="mu-view"></div></div>`;
  }
  const tile = (x, side) => `<div class="mu-tile ${open.side === side && open.id === x.id ? 'on' : ''} ${P.list && P.list.id === x.id && P.playing ? 'plays' : ''}" data-open="${esc(x.id)}" data-side="${side}" tabindex="0" role="button" title="${esc(x.name)}\n${many(x.n, 'song')}${x.dur ? ' · ' + long(x.dur) : ''}${x.owner && !x.mine ? '\nBy ' + esc(x.owner) : ''}">
      <div class="mu-pic">${tilePic(x)}<button class="mu-go" data-playlist="${esc(x.id)}" data-side="${side}" title="Play" aria-label="Play ${esc(x.name)}">${ic('play')}</button></div><b>${esc(x.name)}</b><small>${many(x.n, 'song')}</small></div>`;
  function paintLocal() {
    const el = L && L.querySelector('.mu-local'); if (!el) return; const top = (el.querySelector('.pane-body') || {}).scrollTop || 0;
    el.classList.toggle('sel', open.side === 'local');
    el.innerHTML = `<div class="pane-head"><h3>Local</h3><small class="mu-sub">${lists.length ? `${many(lists.length, 'playlist')} · ${many(lists.reduce((a, x) => a + x.n, 0), 'song')}` : 'Music on this PC'}</small><button class="chip" data-do="add">${ic('plus')}Add music</button></div>
      <div class="pane-body">${scan ? `<div class="mu-scan"><i style="width:${scan.done / scan.all * 100}%"></i><span>Reading the songs’ names and covers · ${scan.done.toLocaleString('en-GB')} of ${scan.all.toLocaleString('en-GB')}</span></div>` : ''}
      ${lists.length ? `<div class="mu-grid">${lists.map((x) => tile(x, 'local')).join('')}</div>` : `<div class="mu-empty">${ic('note')}<b>Bring your music in</b><p>Open a playlist from Winamp, AIMP or another player, or choose a folder. You can also drop songs on the book.</p>
        <div><button class="gold-btn sm" data-do="list">Open a playlist</button><button class="chip" data-do="folder">Add a folder</button></div></div>`}</div>`;
    el.querySelector('.pane-body').scrollTop = top;
  }
  function paintStream() {
    const el = L && L.querySelector('.mu-stream'); if (!el) return; const top = (el.querySelector('.pane-body') || {}).scrollTop || 0;
    el.classList.toggle('sel', open.side === 'stream');
    const own = mode === 'api' && sp.signed; let sub = 'Spotify', body = '', btn = '';
    if (own) {
      sub = `Spotify${sp.me && sp.me.name ? ' · ' + esc(sp.me.name) : ''}`; btn = `<button class="chip" data-do="search" title="Search Spotify">${ic('find')}Search</button><button class="mu-b" data-do="spmenu" title="More" aria-label="More">${ic('dots')}</button>`;
      body = !spLists ? '<p class="mu-wait">Getting your playlists…</p>' : spLists.err ? `<div class="mu-empty"><p>${esc(spLists.err)}</p><div><button class="chip" data-do="spagain">Try again</button></div></div>` : `<div class="mu-grid">${spLists.map((x) => tile(x, 'stream')).join('')}</div>`;
    } else if (mode === 'web') {
      btn = `<button class="mu-b" data-do="webmenu" title="More" aria-label="More">${ic('dots')}</button>`;
      body = `<div class="mu-empty"><b>Spotify’s own player</b><p>${P.side === 'web' && P.playing ? `Playing ${esc(P.song.title)}` : 'Your playlists, search and library are on the right page. Sign in there once; the book remembers it.'}</p><div><button class="gold-btn sm" data-do="${open.side === 'stream' ? 'wide' : 'web'}">${open.side === 'stream' ? 'Over both pages' : 'Show it'}</button><button class="chip" data-do="setup">Connect it to the book instead</button></div></div>`;
    } else body = `<div class="mu-ways"><div class="mu-way"><b>Spotify’s own player</b><p>Sign in and your playlists are there at once, in Spotify’s look. Free and Premium.</p><button class="gold-btn sm" data-do="web">Open Spotify</button></div>
      <div class="mu-way"><b>In the book’s look</b><p>Your playlists as tiles here, played by the book. Needs Premium and a one-time setup of a few minutes.</p><button class="chip" data-do="setup">${sp.client ? 'Sign in' : 'Connect'}</button></div></div>`;
    el.innerHTML = `<div class="pane-head"><h3>Streaming</h3><small class="mu-sub">${sub}</small>${btn}</div><div class="pane-body">${body}</div>`;
    el.querySelector('.pane-body').scrollTop = top;
  }

  /* ---------- what plays ---------- */
  function paintNow() {
    const el = R && R.querySelector('.mu-now'); if (!el) return; const s = P.song, web = P.side === 'web';
    const key = s ? s.id + P.side : '-';
    if (el.dataset.key !== key) {
      el.dataset.key = key;
      el.innerHTML = `<div class="mu-art">${s ? pic(s, true) : blank('')}</div><div class="mu-what"><b title="${esc(s ? s.title : '')}">${esc(s ? s.title : 'Nothing is playing')}</b><span class="mu-by">${s ? esc([s.artist, s.album].filter(Boolean).join(' · ')) || '&nbsp;' : 'Choose a playlist on the left page'}</span>
        <div class="mu-line"><span class="mu-t0">0:00</span><div class="mu-bar" role="slider" tabindex="0" aria-label="Place in the song"><i></i></div><span class="mu-t1">0:00</span></div>
        <div class="mu-ctl"><button class="mu-b" data-p="shuffle" aria-label="Shuffle">${ic('mix')}</button><button class="mu-b" data-p="prev" title="The song before" aria-label="The song before">${ic('prev')}</button><button class="mu-b main" data-p="toggle"></button><button class="mu-b" data-p="next" title="The next song" aria-label="The next song">${ic('next')}</button><button class="mu-b" data-p="repeat" aria-label="Repeat">${ic('rep')}<em></em></button>
          <span class="mu-gap"></span>${P.side === 'spot' ? `<button class="mu-b" data-p="like" aria-label="Like">${ic('heart')}</button>` : ''}<button class="mu-b" data-p="video" aria-label="Music video">${ic('vid')}</button><button class="mu-b" data-p="mute" aria-label="Sound off"></button><input type="range" class="mu-vol" min="0" max="100" aria-label="Loudness" title="Loudness"></div></div>`;
      if (P.side === 'spot' && s) Z.like(s.id).then((v) => { s.liked = v; const b = R && R.querySelector('[data-p="like"]'); if (b && P.song === s) { b.classList.toggle('on', v); b.title = v ? 'In your Liked Songs' : 'Add to your Liked Songs'; } }).catch(() => {});
    }
    const q = (k) => el.querySelector(`[data-p="${k}"]`), st = (k, on, t) => { const b = q(k); if (b) { b.classList.toggle('on', on); b.title = t; b.setAttribute('aria-pressed', on); } };
    const t = q('toggle'), pl = P.playing ? 'pause' : 'play'; if (t.dataset.i !== pl) { t.dataset.i = pl; t.innerHTML = ic(pl); t.title = P.playing ? 'Pause' : 'Play'; t.setAttribute('aria-label', t.title); } t.disabled = !s;
    st('shuffle', S.shuffle, S.shuffle ? 'Shuffle is on' : 'Shuffle'); st('repeat', S.repeat !== 'off', { off: 'Repeat', all: 'The playlist repeats', one: 'This song repeats' }[S.repeat]); q('repeat').querySelector('em').textContent = S.repeat === 'one' ? '1' : '';
    st('video', tab === 'video', tab === 'video' ? 'Back to the song' : 'Show the music video'); st('mute', S.mute, S.mute ? 'Sound on' : 'Sound off'); q('mute').innerHTML = ic(S.mute ? 'mute' : 'vol');
    ['shuffle', 'repeat'].forEach((k) => { q(k).disabled = web; }); q('mute').disabled = web; const v = el.querySelector('.mu-vol'); v.disabled = web; if (document.activeElement !== v) v.value = Math.round(S.vol * 100); v.style.setProperty('--v', S.mute ? 0 : S.vol * 100 + '%');
    el.classList.toggle('web', web); el.classList.toggle('plays', P.playing); if (P.wait) el.querySelector('.mu-by').textContent = P.wait; else if (s) el.querySelector('.mu-by').textContent = [s.artist, s.album].filter(Boolean).join(' · ') || '\u00a0';
    paintTime();
  }
  let dragT = null;
  function paintTime() {
    const el = R && R.querySelector('.mu-now'); if (!el || !el.querySelector('.mu-bar')) return; const at = dragT == null ? P.pos : dragT, b = el.querySelector('.mu-bar');
    b.firstChild.style.width = (P.dur ? Math.min(100, at / P.dur * 100) : 0) + '%'; const a = mmss(at), z = mmss(P.dur), t0 = el.querySelector('.mu-t0'), t1 = el.querySelector('.mu-t1');
    if (t0.textContent !== a) { t0.textContent = a; b.setAttribute('aria-valuetext', `${a} of ${z}`); } if (t1.textContent !== z) t1.textContent = z;
    wordsAt();
  }

  /* ---------- the playlist ---------- */
  const ROW = 42;
  let sorted = {};          // the whole list in the chosen order
  let shown = [];           // the rows after the filter and the sorting: places in `songs`
  function sift() {
    const f = filter.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const by = { title: (s) => s.title, artist: (s) => s.artist + '\u0001' + s.album + '\u0001' + String(s.no || 0).padStart(4, '0'), album: (s) => s.album + '\u0001' + String(s.no || 0).padStart(4, '0') }[sort];
    // a list can hold 150,000 songs: it is sorted once, and finding only goes through the sorted one
    if (sorted.of !== songs || sorted.by !== sort || sorted.n !== songs.length) {
      const o = songs.map((_, i) => i);
      if (by) { const C = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }), k = Array.from(songs, (s) => (s ? by(s) : '\uffff')); o.sort((a, b) => C.compare(k[a], k[b])); }
      else if (sort === 'dur') o.sort((a, b) => ((songs[a] || {}).dur || 0) - ((songs[b] || {}).dur || 0));
      sorted = { of: songs, by: sort, n: songs.length, o };
    }
    shown = f.length ? sorted.o.filter((i) => { const s = songs[i]; if (!s) return false; const t = `${s.title} ${s.artist} ${s.album}`.toLowerCase(); return f.every((w) => t.includes(w)); }) : sorted.o.slice();
  }
  const canMove = () => open.side === 'local' && sort === 'own' && !filter.trim() && !found;
  function paintList() {
    const v = R.querySelector('.mu-view'), x = found ? { name: `Search: ${found}`, id: '?' } : openList();
    if (!x) { v.innerHTML = `<div class="mu-empty big">${ic('note')}<b>${open.side === 'local' ? 'No playlist is open' : 'Choose a playlist'}</b><p>${lists.length || spLists ? 'Click one on the left page.' : 'Add your music on the left page, or open Spotify.'}</p></div>`; return; }
    const dur = songs.reduce((a, s) => a + ((s && s.dur) || 0), 0), full = songs.length && songs.every(Boolean), gone = songs.filter((s) => s && s.miss).length;
    v.innerHTML = `<div class="mu-lhead"><div class="mu-lpic">${found ? `<span class="mu-no" style="--h:200">${ic('find')}</span>` : tilePic(x)}</div><div class="mu-lname"><b title="${esc(x.name)}">${esc(x.name)}</b><small>${many(total, 'song')}${full && dur ? ' · ' + long(dur) : ''}${gone ? ` · <span class="bad">${gone} not found</span>` : ''}</small></div>
        <button class="gold-btn sm" data-l="play" ${total ? '' : 'disabled'}>Play</button>${found ? '' : `<button class="mu-b" data-l="menu" title="More" aria-label="More">${ic('dots')}</button>`}</div>
      <div class="mu-lbar"><input type="text" class="mu-find" placeholder="Find in this playlist" value="${esc(filter)}" spellcheck="false" aria-label="Find in this playlist"><select class="mu-sort" aria-label="Sort" title="Sort">${[['own', 'Playlist order'], ['title', 'Title'], ['artist', 'Artist'], ['album', 'Album'], ['dur', 'Length']].map(([k, t]) => `<option value="${k}" ${sort === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="mu-rows" tabindex="0" role="listbox" aria-label="Songs"><div class="mu-sp"></div></div>`;
    const box = v.querySelector('.mu-rows'); box.addEventListener('scroll', rows, { passive: true }); sift(); sigR = ''; rows(); toNow(false);
  }
  const toNow = (soft) => { const box = R && R.querySelector('.mu-rows'); if (!box || !P.song || !P.list || P.list.id !== open.id) return; const k = shown.indexOf(P.at); if (k < 0) return; const y = k * ROW; if (y < box.scrollTop || y > box.scrollTop + box.clientHeight - ROW) box.scrollTo({ top: Math.max(0, y - box.clientHeight / 2), behavior: soft ? 'smooth' : 'auto' }); };
  let sigR = '';
  function rows() {
    const box = R && R.querySelector('.mu-rows'); if (!box) return; const sp0 = box.firstChild, a = Math.max(0, Math.floor(box.scrollTop / ROW) - 6), z = Math.min(shown.length, Math.ceil((box.scrollTop + box.clientHeight) / ROW) + 6);
    sp0.style.height = shown.length * ROW + 'px'; sp0.style.setProperty('--mu-nw', Math.max(34, String(songs.length).length * 7.6 + 6) + 'px');      // room for the numbers of a long list
    const now = P.song && P.list && P.list.id === (found ? '?' : open.id) ? P.at : -1, s = [a, z, now, P.playing, shown.length, sort, filter, shown.slice(a, z).map((i) => (picked.has(i) ? 1 : 0)).join(''), songs.slice(a, z).map((x) => (x ? 1 : 0)).join('')].join('|'); if (s === sigR) return; sigR = s;
    sp0.innerHTML = shown.slice(a, z).map((i, k) => { const t = songs[i], top = (a + k) * ROW; if (!t) return `<div class="mu-row empty" style="top:${top}px"><span class="mu-n">${i + 1}</span><span class="mu-th"></span><span class="mu-tt"><b>…</b></span></div>`;
      const on = i === now; return `<div class="mu-row ${on ? 'now' : ''} ${picked.has(i) ? 'pick' : ''} ${t.miss || t.off ? 'miss' : ''}" style="top:${top}px" data-i="${i}" role="option" aria-selected="${picked.has(i)}" ${t.miss ? 'title="This file is not there any more"' : ''}><span class="mu-n"><i>${on ? `<span class="mu-eq ${P.playing ? '' : 'still'}"><u></u><u></u><u></u></span>` : i + 1}</i><button data-row="play" tabindex="-1" aria-label="Play ${esc(t.title)}">${ic(on && P.playing ? 'pause' : 'play')}</button></span><span class="mu-th">${pic(t)}</span><span class="mu-tt"><b>${esc(t.title)}</b><small>${esc(t.artist || (t.ext ? t.ext.toUpperCase() : ''))}</small></span><span class="mu-al">${esc(t.album)}</span><span class="mu-du">${t.dur ? mmss(t.dur) : ''}</span><button class="mu-b sm" data-row="menu" tabindex="-1" title="More" aria-label="More for ${esc(t.title)}">${ic('dots')}</button></div>`; }).join('');
    if (open.side === 'stream' && !found) need(shown.slice(a, z));
  }
  // a Spotify playlist comes in parts of 50, when you get there
  let getting = new Set();
  async function need(idx) {
    const id = open.id, x = openList(); if (!x) return;
    for (const part of new Set(idx.filter((i) => !songs[i]).map((i) => Math.floor(i / 50) * 50))) {
      if (getting.has(part)) continue; getting.add(part);
      try { const r = await Z.list(id, part, x.snap); if (open.id !== id || found) return; put(r, part); } catch (e) { fail(e); return; }
    }
  }
  function put(r, part) { if (r.total !== total) { total = r.total; songs.length = total; } for (let i = part; i < Math.min(total, part + 50); i++) if (!songs[i]) songs[i] = { id: '', title: 'Not playable here', artist: '', album: '', dur: 0, off: true }; r.items.forEach((s) => { songs[s.at] = s; }); songs = Array.from({ length: total }, (_, i) => songs[i]); sift(); sigR = ''; rows(); if (P.list && P.list.id === open.id) P.q = songs; }
  async function all() { if (open.side !== 'stream' || found) return; const miss = []; for (let i = 0; i < Math.min(total, 3000); i += 50) if (!songs[i]) miss.push(i); if (miss.length) { say('Getting the whole playlist…'); await need(miss); say(''); } }
  async function openOne(side, id, then) {
    found = null; filter = ''; sort = 'own'; picked.clear(); getting = new Set(); setup = false; open = { side, id }; save('twb-mu-open', open); songs = []; total = 0; A.here(side === 'local' ? id : '').catch(() => {});
    if (tab !== 'vis' && tab !== 'words') setTab('list'); paintLocal(); paintStream(); if (!openList()) return show();
    try {
      if (side === 'local') { const v = await A.list(id); if (open.id !== id) return; songs = v; total = v.length; } else { const x = openList(); total = x.n || 0; songs = Array.from({ length: total }); getting.add(0); const r = await Z.list(id, 0, x.snap); if (open.id !== id) return; put(r, 0); }
      if (then) then(); show();
    } catch (e) { fail(e); show(); }
  }
  async function playAt(i) {
    const s = songs[i]; if (!s) return; if (s.miss) return say('This file is not there any more', true); if (s.off) return say('Spotify can’t play this one here', true);
    const x = found ? { id: '?', name: found } : openList(); stopVideo(true);
    if (!live) return fake(x, i);
    if (open.side === 'local') M.play({ id: x.id, name: x.name }, songs, i, sort === 'own' ? null : shown.slice());          // a sorted list plays as you see it
    else M.spot({ list: { id: x.id, name: x.name, uri: found ? '' : x.uri }, songs, at: i, context: found || sort !== 'own' ? '' : x.uri });
  }
  function fake(x, i) { Object.assign(P, { side: open.side === 'local' ? 'local' : 'spot', list: { id: x.id, name: x.name }, q: songs, at: i, song: songs[i], playing: true, pos: 42, dur: songs[i].dur, wait: '' }); M.tell('song'); }
  function playAll() { const ok = shown.filter((i) => songs[i] && !songs[i].miss && !songs[i].off); if (!ok.length) return; playAt(S.shuffle ? ok[Math.floor(Math.random() * ok.length)] : ok[0]); }
  async function keepOrder(ids) { songs = ids.map((i) => songs[i]); total = songs.length; picked.clear(); M.relist(open.id, songs); paintList(); lists = await A.edit(open.id, { ids: songs.map((s) => s.id) }); paintLocal(); }
  const chosen = (i) => (picked.has(i) ? [...picked].sort((a, b) => a - b) : [i]);

  /* ---------- small menus ---------- */
  let popEl = null; const shut = () => { if (popEl) { popEl.remove(); popEl = null; } };
  function pop(at, items) {
    shut(); const d = popEl = document.createElement('div'); d.className = 'mu-pop'; d.setAttribute('role', 'menu');
    items = items.filter(Boolean); d.innerHTML = items.map((x, i) => (x === '-' ? '<hr>' : x.input != null ? `<form data-k="${i}"><input type="text" maxlength="80" value="${esc(x.input)}" placeholder="${esc(x.hint || 'Name')}" spellcheck="false"><button class="gold-btn sm">${esc(x.t)}</button></form>` : x.head ? `<small>${esc(x.head)}</small>` : `<button role="menuitem" data-k="${i}" ${x.off ? 'disabled' : ''} class="${x.warn ? 'warn' : ''}">${esc(x.t)}</button>`)).join('');
    document.body.append(d); const r = at instanceof Element ? at.getBoundingClientRect() : { left: at.x, bottom: at.y, top: at.y, right: at.x }, w = d.offsetWidth, h = d.offsetHeight;
    d.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px'; d.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4) + 'px';
    d.addEventListener('click', (e) => { const b = e.target.closest('button[role]'); if (!b) return; const x = items[+b.dataset.k]; if (x.sure && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = x.sure; return; } const keep = x.go(d); if (keep !== 'stay') shut(); });
    d.addEventListener('submit', (e) => { e.preventDefault(); const x = items[+e.target.dataset.k], v = e.target.querySelector('input').value.trim(); if (v) { shut(); x.go(v); } });
    const f = d.querySelector('input'); if (f) { f.focus(); f.select(); }
  }
  document.addEventListener('pointerdown', (e) => { if (popEl && !popEl.contains(e.target)) shut(); }, true); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { shut(); bigOff(); wideOff(); } });
  const redo = async () => { lists = (await A.state()).lists; paintLocal(); };
  const full = (r) => (r.full ? `. The playlist is full: it holds ${(r.max || 150000).toLocaleString('en-GB')} songs` : '');
  async function add(what, to) { try { const r = await A.add(what, to); if (!r) return; await redo(); await openOne('local', r.id); say(`${many(r.n, 'song')} added${r.left ? `. ${r.left} left out (web radio or files the book can’t play)` : ''}${full(r)}`); } catch (e) { fail(e); } }
  const addMenu = (at) => pop(at, [{ t: 'Open a playlist…', go: () => add('list') }, { t: 'Add a folder…', go: () => add('folder') }, { t: 'Choose songs…', go: () => add('files') }, '-', { head: 'A new, empty playlist' }, { input: '', t: 'Make', go: async (n) => { try { const r = await A.create(n); await redo(); openOne('local', r.id); } catch (e) { fail(e); } } }]);
  const listMenu = (at, side, x) => pop(at, side === 'local' ? [{ t: 'Add a folder to it…', go: () => add('folder', x.id) }, { t: 'Add songs to it…', go: () => add('files', x.id) }, { t: 'Look again for new songs and names', go: async () => { try { const n = await A.again(x.id); say(n ? `${many(n, 'new song')} found` : 'Reading the songs again'); } catch (e) { fail(e); } } }, { t: 'Save as a playlist file…', go: async () => { try { const p = await A.save(x.id); if (p) say('Saved: ' + p); } catch (e) { fail(e); } } }, '-', { input: x.name, t: 'Rename', go: async (n) => { lists = await A.edit(x.id, { name: n }); paintLocal(); if (open.id === x.id && tab === 'list') show(); } }, '-',
      { t: 'Remove this playlist', warn: 1, sure: 'Sure? The songs stay on your PC', go: async () => { lists = await A.del(x.id); if (open.id === x.id) openOne('local', lists[0] ? lists[0].id : ''); else paintLocal(); } }]
    : [x.link && { t: 'Open in Spotify', go: () => Z.open(x.link) }, { t: 'Get your playlists again', go: () => getSp(true) }]);
  function rowMenu(at, i) {
    const s = songs[i], v = chosen(i), n = v.length; if (!s) return; const loc = open.side === 'local';
    pop(at, [{ t: 'Play', go: () => playAt(i) }, { t: 'Play next', go: () => M.soon(s), off: !loc && !M.device() }, '-',
      ...(loc ? lists : spLists || []).filter((x) => x.id !== open.id && x.id !== 'liked' && (loc || x.mine)).length ? [{ t: n > 1 ? `Add ${n} songs to…` : 'Add to a playlist…', go: () => { toList(at, v); return 'stay'; } }] : [],
      loc && { t: 'New playlist from ' + (n > 1 ? `these ${n}` : 'this song'), go: async () => { const r = await A.create(n > 1 ? 'New playlist' : s.title, v.map((k) => songs[k].id)); await redo(); openOne('local', r.id); } },
      loc ? { t: 'Show it in its folder', go: () => A.show(s.id).catch(fail) } : s.link && { t: 'Open in Spotify', go: () => Z.open(s.link) }, loc && '-', loc && !found && { t: n > 1 ? `Take ${n} songs off the playlist` : 'Take it off the playlist', warn: 1, go: () => drop(v) }]);
  }
  const toList = (at, v) => setTimeout(() => pop(at, [{ head: 'Add to' }, ...(open.side === 'local' ? lists : spLists).filter((x) => x.id !== open.id && x.id !== 'liked' && (open.side === 'local' || x.mine)).slice(0, 40).map((x) => ({ t: x.name, go: async () => { try { if (open.side === 'local') { const r = await A.copy(x.id, v.map((k) => songs[k].id)); await redo(); say(r.n ? `${many(r.n, 'song')} added to ${x.name}` : `Already on ${x.name}`); } else { for (const k of v) await Z.put(x.id, songs[k].id); say(`Added to ${x.name}`); } } catch (e) { fail(e); } } }))]), 0);
  const drop = (v) => { const g = new Set(v); keepOrder(songs.map((_, k) => k).filter((k) => !g.has(k))).catch(fail); };

  /* ---------- lyrics ---------- */
  let W = { id: '', lines: [], at: -1, busy: false };
  const shifts = load('twb-mu-shift', {}), keyOf = (s) => `${s.artist}|${s.title}`.toLowerCase();
  function parse(v) {
    if (!v) return []; if (!v.timed) return v.text.split('\n').map((t) => ({ t: null, s: t }));
    const o = []; v.text.split('\n').forEach((l) => { const tt = [...l.matchAll(/\[(\d{1,3}):(\d\d(?:[.:]\d+)?)\]/g)]; const s = l.replace(/\[[^\]]*\]|<\d+:\d\d(?:\.\d+)?>/g, '').trim(); tt.forEach((m) => o.push({ t: +m[1] * 60 + parseFloat(m[2].replace(':', '.')), s })); }); return o.sort((a, b) => a.t - b.t);
  }
  async function words(fresh) {
    const s = P.song; if (!s) { W = { id: '', lines: [] }; return paintWords(); } if (W.id === s.id && !fresh) return paintWords();
    W = { id: s.id, lines: [], at: -1, busy: true }; paintWords(); let v = null, err = '';
    try { v = await A.lyrics({ id: P.side === 'local' ? s.id : '', artist: s.artist, title: s.title, album: s.album, dur: s.dur || P.dur, web: S.web, fresh }); } catch (e) { err = errT(e); }
    if (W.id !== s.id) return; const timed = !!(v && v.timed) && P.side !== 'web'; W = { id: s.id, lines: parse(v).map((l) => (timed ? l : { t: null, s: l.s })), at: -1, timed, from: v && v.from, err }; paintWords();
  }
  function paintWords() {
    if (tab !== 'words' || !R) return; const v = R.querySelector('.mu-view'), s = P.song, sh = s ? shifts[keyOf(s)] || 0 : 0;
    v.innerHTML = `<div class="mu-words ${W.timed ? 'timed' : ''}" tabindex="0">${!s ? '<p class="mu-wait">Play a song to see its words.</p>' : W.busy ? '<p class="mu-wait">Looking for the words…</p>' : W.lines.length ? W.lines.map((l, i) => `<p data-w="${i}">${esc(l.s) || '♪'}</p>`).join('') : `<p class="mu-wait">${W.err ? esc(W.err) : S.web ? 'No words found for this song.' : 'No words beside this song. Turn on the search below to look on the internet.'}</p>`}</div>
      <div class="mu-foot">${W.timed ? `<span class="mu-shift" title="When the words come too early or too late"><button class="chip" data-sh="-0.5" aria-label="Words later">−</button><small>${sh ? (sh > 0 ? '+' : '') + sh.toFixed(1) + ' s' : 'In time'}</small><button class="chip" data-sh="0.5" aria-label="Words earlier">+</button></span>` : ''}<small>${W.from ? 'From ' + esc(W.from) : ''}</small><label class="mu-sw" title="Sends the song’s name, artist and length to lrclib.net"><input type="checkbox" data-set="web" ${S.web ? 'checked' : ''}> Look them up on LRCLIB</label><button class="mu-b sm" data-do="wordsagain" title="Look again" aria-label="Look again">${ic('again')}</button></div>`;
    W.at = -1; wordsAt();
  }
  function wordsAt() {
    const big = document.querySelector('.mu-full .mu-fl'); if (!W.timed || !P.song || W.id !== P.song.id) { if (big) big.textContent = ''; return; }
    const t = P.pos + (shifts[keyOf(P.song)] || 0) + .15; let k = -1; for (let i = 0; i < W.lines.length && W.lines[i].t <= t; i++) k = i;
    if (k === W.at) return; W.at = k; if (big) big.textContent = k >= 0 ? W.lines[k].s : ''; if (tab !== 'words' || !R) return;
    const box = R.querySelector('.mu-words'); if (!box) return; box.querySelectorAll('.at').forEach((e) => e.classList.remove('at')); const el = box.querySelector(`[data-w="${k}"]`);
    if (el) { el.classList.add('at'); box.scrollTo({ top: el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2, behavior: document.documentElement.classList.contains('calm') ? 'auto' : 'smooth' }); } else if (k < 0) box.scrollTop = 0;
  }

  /* ---------- visuals ---------- */
  const VIS = [['bars', 'Bars'], ['ring', 'Ring'], ['wave', 'Wave'], ['hills', 'Hills'], ['stars', 'Stars'], ['fire', 'Glow']];
  let vis = load('twb-mu-vis', 'bars'), raf = 0, soft = new Float32Array(64), peaks = new Float32Array(64), stars = [], hist = [], beat = 0, lastT = 0;
  const colours = () => { const c = getComputedStyle(document.documentElement), g = (k) => c.getPropertyValue(k).trim(); return { gold: g('--gold-rgb') || '214,175,95', vio: g('--violet-rgb') || '120,80,200', hi: g('--gold-hi') || '#ffe9a8', light: document.documentElement.dataset.twbMode === 'light' }; };
  function bigOff() { const f = document.querySelector('.mu-full'); if (f) { f.remove(); setTimeout(run, 0); } }
  function bigOn() {
    bigOff(); const d = document.createElement('div'); d.className = 'mu-full'; d.innerHTML = `<canvas class="mu-cv"></canvas><div class="mu-fs"><b></b><span></span></div><p class="mu-fl"></p><button class="mu-b" title="Close (Esc)" aria-label="Close">${ic('big')}</button>`; document.body.append(d);
    d.querySelector('button').addEventListener('click', bigOff); d.querySelector('canvas').addEventListener('dblclick', bigOff); bigText(); words(); run();
  }
  const bigText = () => { const f = document.querySelector('.mu-fs'); if (f) { f.querySelector('b').textContent = P.song ? P.song.title : ''; f.querySelector('span').textContent = P.song ? P.song.artist : ''; } };
  function paintVis() {
    R.querySelector('.mu-view').innerHTML = `<div class="mu-stage"><canvas class="mu-cv"></canvas>${P.song ? '' : '<p class="mu-wait">Play a song and it moves with the sound.</p>'}</div><div class="mu-foot"><div class="seg">${VIS.map(([k, t]) => `<button class="chip ${vis === k ? 'on' : ''}" data-vis="${k}">${t}</button>`).join('')}</div><button class="mu-b sm" data-do="big" title="Over the whole book" aria-label="Over the whole book">${ic('big')}</button></div>`; run();
  }
  const canvasNow = () => document.querySelector('.mu-full .mu-cv') || (tab === 'vis' && R && R.isConnected && R.querySelector('.mu-cv')) || null;
  function run() { cancelAnimationFrame(raf); const c = canvasNow(); if (!c) { M.look(false); return; } raf = requestAnimationFrame(frame); }
  function frame(now) {
    const c = canvasNow(); if (!c || document.hidden) { M.look(false); if (c) raf = requestAnimationFrame(frame); return; }
    raf = requestAnimationFrame(frame); const dt = Math.min(.05, (now - lastT) / 1000 || .016); lastT = now;
    const k = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (!w || !h) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; c._c = null; }
    let d = live ? M.look(true) : P.playing ? { bands: Array.from({ length: 64 }, (_, i) => Math.max(0, 235 - i * 2.300 - 70 * Math.abs(Math.sin(now / 400 + i * .55) * Math.cos(now / 900 + i * .21)))), wave: Array.from({ length: 128 }, (_, i) => .5 * Math.sin(i * .2 + now / 160) * Math.sin(i * .049)) } : null;
    let low = 0, busy = 0; for (let i = 0; i < 64; i++) { const v = d ? d.bands[i] / 255 : 0; soft[i] = v > soft[i] ? soft[i] + (v - soft[i]) * Math.min(1, dt * 28) : Math.max(0, soft[i] - dt * 1.5); peaks[i] = Math.max(soft[i], peaks[i] - dt * .32); if (i < 14) low += soft[i] / 14; busy += soft[i]; }
    beat += (low - beat) * Math.min(1, dt * 14); if (!d && busy < .01 && c._still) return; c._still = !d && busy < .01;
    const o = c._c || (c._c = colours()), g = c.getContext('2d'), calm = document.documentElement.classList.contains('calm'); if (now - (c._at || 0) > 1000) { c._c = null; c._at = now; } draw(g, w, h, o, d, dt, now / 1000, k, calm);
  }
  function draw(g, w, h, o, d, dt, t, k, calm) {
    const gold = (a) => `rgba(${o.gold},${a})`, vio = (a) => `rgba(${o.vio},${a})`; if (vis !== 'fire') g.clearRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    if (vis === 'bars') {
      const n = 48, gap = w / n * .24, bw = w / n - gap, base = h * .8, L2 = g.createLinearGradient(0, base - h * .72, 0, base); L2.addColorStop(0, gold(1)); L2.addColorStop(1, vio(.9));
      for (let i = 0; i < n; i++) { const j = i / n * 63, a = Math.floor(j), v = soft[a] + (soft[Math.min(63, a + 1)] - soft[a]) * (j - a), y = Math.max(2 * k, v * h * .72), x = i * (bw + gap) + gap / 2; g.fillStyle = L2; g.beginPath(); g.roundRect(x, base - y, bw, y, [bw * .25, bw * .25, 0, 0]); g.fill(); g.fillStyle = gold(.95); g.fillRect(x, base - Math.max(2 * k, peaks[a] * h * .72) - 5 * k, bw, 2 * k); g.globalAlpha = .18; g.fillStyle = L2; g.fillRect(x, base + 3 * k, bw, y * .22); g.globalAlpha = 1; }
    } else if (vis === 'ring') {
      const r = Math.min(w, h) * (.2 + beat * .05), n = 128; g.save(); g.translate(w / 2, h / 2); if (!calm) g.rotate(t * .12); const G = g.createRadialGradient(0, 0, r * .2, 0, 0, r * 2); G.addColorStop(0, vio(.35 + beat * .4)); G.addColorStop(1, vio(0)); g.fillStyle = G; g.fillRect(-w, -h, 2 * w, 2 * h); g.lineCap = 'round'; g.lineWidth = Math.max(2, r * .035);
      for (let i = 0; i < n; i++) { const m = i < n / 2 ? i : n - 1 - i, v = soft[m], a = i / n * Math.PI * 2 - Math.PI / 2, l = r * (.06 + v * .95); g.strokeStyle = gold(.35 + v * .65); g.beginPath(); g.moveTo(Math.cos(a) * r * 1.06, Math.sin(a) * r * 1.06); g.lineTo(Math.cos(a) * (r * 1.06 + l), Math.sin(a) * (r * 1.06 + l)); g.stroke(); } g.strokeStyle = gold(.8); g.lineWidth = 1.5 * k; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.restore();
    } else if (vis === 'wave') {
      const wv = d ? d.wave : [0, 0]; g.lineJoin = 'round'; [[vio(.55), 3.2, 1.25, 7], [gold(.35), 7, .9, 0], [gold(1), 2.2, 1, 0]].forEach(([c, lw, am, sh]) => { g.strokeStyle = c; g.lineWidth = lw * k; g.beginPath(); const n = Math.min(256, wv.length); for (let i = 0; i < n; i++) { const x = i / (n - 1) * w, e = Math.sin(i / (n - 1) * Math.PI), y = h / 2 + (wv[Math.floor((i + sh) % n / n * wv.length)] || 0) * h * .42 * am * e; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); });
    } else if (vis === 'hills') {
      if (!calm || !hist.length) { hist.unshift(Float32Array.from(soft)); if (hist.length > 90) hist.length = 90; } else hist[0] = Float32Array.from(soft);
      for (let r = 14; r >= 0; r--) { const q = hist[Math.min(hist.length - 1, r * 5)] || soft, z = r / 14, y0 = h * (.92 - z * .55), ww = w * (1 - z * .45); g.beginPath(); g.moveTo((w - ww) / 2, y0); for (let i = 0; i < 64; i++) { const m = Math.abs(i - 31.5) * 2 | 0; g.lineTo((w - ww) / 2 + i / 63 * ww, y0 - q[Math.min(63, m)] * h * .3 * (1 - z * .5)); } g.lineTo((w + ww) / 2, y0); g.closePath(); g.fillStyle = o.light ? `rgba(255,255,255,.55)` : `rgba(10,6,18,.75)`; g.fill(); g.strokeStyle = r % 2 ? vio(1 - z * .7) : gold(1 - z * .75); g.lineWidth = (1.8 - z) * k; g.stroke(); }
    } else if (vis === 'stars') {
      while (stars.length < 260) stars.push({ a: Math.random() * 6.283, r: Math.random(), v: .05 + Math.random() * .2, c: Math.random() < .6 }); const R0 = Math.hypot(w, h) / 2, G = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, R0 * (.25 + beat * .35)); G.addColorStop(0, gold(.25 + beat * .5)); G.addColorStop(1, gold(0)); g.fillStyle = G; g.fillRect(0, 0, w, h);
      stars.forEach((s, i) => { const sp2 = s.v * (calm ? .05 : .25 + beat * 3.2) * dt, b = s.r; s.r += sp2 * (.3 + s.r * 2); if (s.r > 1) { s.r = Math.random() * .1; s.a = Math.random() * 6.283; return; } const e = soft[i % 64]; g.strokeStyle = s.c ? gold(.3 + e * .7) : vio(.45 + e * .55); g.lineWidth = (.8 + s.r * 2.4 + e * 2) * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(w / 2 + Math.cos(s.a) * b * R0, h / 2 + Math.sin(s.a) * b * R0); g.lineTo(w / 2 + Math.cos(s.a) * (s.r + .004) * R0, h / 2 + Math.sin(s.a) * (s.r + .004) * R0); g.stroke(); });
    } else {
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 3.5)})`; g.fillRect(0, 0, w, h); g.globalCompositeOperation = o.light ? 'source-over' : 'lighter';
      for (let i = 0; i < 7; i++) { const e = soft[i * 9] || 0, a = (calm ? 0 : t * (.13 + i * .035)) + i * .9, x = w / 2 + Math.cos(a) * w * (.12 + i * .045), y = h / 2 + Math.sin(a * 1.3) * h * (.1 + i * .04), r = Math.min(w, h) * (.08 + e * .32), G = g.createRadialGradient(x, y, 0, x, y, r); G.addColorStop(0, (i % 2 ? gold : vio)(e * .28)); G.addColorStop(1, (i % 2 ? gold : vio)(0)); g.fillStyle = G; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    }
  }

  /* ---------- the music video ---------- */
  const vids = load('twb-mu-vids', {}); let V = null;         // { song, was, here (a file on this PC), yt }
  const clip = (s) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${s.artist} ${s.title} official music video`.trim())}`;
  async function startVideo() {
    const s = P.song; if (!s) { V = null; return paintVideo(); } const was = P.playing; if (was) M.pause(); let here = false;
    V = { song: s, side: P.side, was }; if (P.side === 'local') here = await A.video(s.id).catch(() => false); if (!V || V.song !== s || tab !== 'video') return; V.here = here; paintVideo();
  }
  function stopVideo(quiet) { if (!V) return; const was = V.was && !quiet && P.song === V.song && !P.playing; V = null; A.webHide('video', true).catch(() => {}); shownW.video = null; if (tab === 'video') { tab = 'list'; if (R && R.isConnected) show(); } if (was) M.toggle(); }
  function paintVideo() {
    if (tab !== 'video' || !R) return; const v = R.querySelector('.mu-view'); if (!V) { v.innerHTML = `<div class="mu-empty big">${ic('vid')}<b>Play a song first</b><p>Then this button swaps it for its music video, and back.</p></div>`; return; }
    const s = V.song, id = vids[keyOf(s)], file = V.here && !V.yt;
    v.innerHTML = `<div class="mu-vbar"><button class="gold-btn sm" data-do="song">Back to the song</button><small>${file ? 'The video on this PC' : id ? 'YouTube · the book remembers this video' : 'YouTube · pick a video, and the book remembers it'}</small>${V.here ? `<button class="chip" data-do="${V.yt ? 'vfile' : 'vyt'}">${V.yt ? 'On this PC' : 'YouTube'}</button>` : ''}${!file ? `<button class="chip" data-do="vsearch" title="Look for another video">Search</button><button class="mu-b sm" data-do="wide" title="Over both pages" aria-label="Over both pages">${ic('big')}</button>` : ''}${V.side === 'local' ? '<button class="chip" data-do="vpick" title="Choose a video file on this PC for this song">File…</button>' : ''}</div>
      ${file ? `<video class="mu-video" src="${A.url('video', s.id)}" controls autoplay></video>` : `<div class="mu-site" data-kind="video" data-url="${esc(id ? 'https://www.youtube.com/watch?v=' + id : clip(s))}">${live ? '<p class="mu-wait">Opening YouTube…</p>' : '<p class="mu-wait">YouTube opens here</p>'}</div>`}`;
    const el = v.querySelector('video'); if (el) { el.volume = S.mute ? 0 : S.vol; el.addEventListener('error', () => { V && (V.yt = true); say('That video can’t be played here, so YouTube opens', true); paintVideo(); }); }
  }

  /* ---------- a site on the page: it lies above the book, so it follows its box and steps aside for menus ---------- */
  const shownW = { video: null, spotify: null }; let siteBusy = false, goNext = {};
  function spot(box) { const r = box.getBoundingClientRect(); if (r.width < 60 || r.height < 60 || document.hidden) return null; const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!hit || !box.contains(hit)) return null; const k = devicePixelRatio || 1; return { x: (r.left + 1) * k, y: (r.top + 1) * k, w: (r.width - 2) * k, h: (r.height - 2) * k }; }
  // larger: the site over both pages
  let wide = null; const wideOff = () => { if (wide) { wide.remove(); wide = null; setTimeout(sites, 0); } };
  function fitWide() { if (!R || !R.isConnected || !L.isConnected) return wideOff(); const a = L.getBoundingClientRect(), b = R.getBoundingClientRect(), x = Math.min(a.left, b.left), y = Math.min(a.top, b.top), s = `left:${x}px;top:${y}px;width:${Math.max(a.right, b.right) - x}px;height:${Math.max(a.bottom, b.bottom) - y}px`; if (wide.dataset.s !== s) { wide.dataset.s = s; wide.style.cssText = s; } }
  function wideOn() {
    const from = R.querySelector('.mu-site'); if (!from) return; wideOff(); wide = document.createElement('div'); wide.className = 'mu mu-wide';
    wide.innerHTML = `<div class="mu-vbar"><button class="gold-btn sm">Back to the pages</button><small>${from.dataset.kind === 'video' && V ? esc(`${V.song.title}${V.song.artist ? ' · ' + V.song.artist : ''}`) : 'Spotify'}</small></div><div class="mu-site" data-kind="${from.dataset.kind}" data-url="${esc(from.dataset.url)}"></div>`;
    document.body.append(wide); fitWide(); wide.querySelector('button').addEventListener('click', wideOff); sites();
  }
  async function sites() {
    if (!live || siteBusy) return; siteBusy = true; if (wide) fitWide(); const box = R && R.isConnected && !popEl && !document.querySelector('.mu-full') ? (wide || R).querySelector('.mu-site') : null;
    try {
      for (const k of ['video', 'spotify']) {
        const p = box && box.dataset.kind === k ? spot(box) : null, old = shownW[k];
        if (!p) { if (old) { shownW[k] = null; await A.webHide(k); } continue; }
        if (!old || goNext[k]) { const go = goNext[k]; goNext[k] = null; shownW[k] = p; await A.web(k, box.dataset.url, p, go); } else if (Math.abs(old.x - p.x) + Math.abs(old.y - p.y) + Math.abs(old.w - p.w) + Math.abs(old.h - p.h) > 1) { shownW[k] = p; await A.webMove(k, p); }
      }
      // the video you picked on YouTube belongs to this song from now on
      if (V && shownW.video && (sites.n = (sites.n || 0) + 1) % 5 === 0) { const u = await A.webUrl('video'), m = /[?&]v=([\w-]{11})/.exec(u || ''); if (V && m && /youtube\.com\/watch/.test(u) && vids[keyOf(V.song)] !== m[1]) { vids[keyOf(V.song)] = m[1]; const ks = Object.keys(vids); if (ks.length > 2000) delete vids[ks[0]]; save('twb-mu-vids', vids); const t = R.querySelector('.mu-view .mu-vbar small'); if (t) t.textContent = 'YouTube · the book remembers this video'; } }
    } catch (e) { if (errT(e) !== 'Nothing showing') fail(e); shownW.video = shownW.spotify = null; } siteBusy = false;
  }

  /* ---------- the sound ---------- */
  function paintSound() {
    const loc = P.side !== 'spot' && P.side !== 'web', at = M.sleepAt(), left = at ? Math.max(1, Math.round((at - Date.now()) / 60000)) : 0;
    R.querySelector('.mu-view').innerHTML = `<div class="mu-sound"><section class="pane"><div class="pane-head"><h3>Equaliser</h3><label class="mu-sw"><input type="checkbox" data-set="eqOn" ${S.eqOn ? 'checked' : ''}> On</label><select class="mu-pre" aria-label="Ready-made sounds">${[...Object.keys(M.PRESETS), ...(M.PRESETS[S.preset] ? [] : ['My own'])].map((p) => `<option ${p === (M.PRESETS[S.preset] ? S.preset : 'My own') ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
        <div class="mu-eqs ${S.eqOn ? '' : 'off'}">${M.HZ.map((f, i) => `<label><output>${S.eq[i] > 0 ? '+' : ''}${S.eq[i]}</output><input type="range" min="-12" max="12" step="1" value="${S.eq[i]}" data-eq="${i}" aria-label="${f} Hz"><small>${f < 1000 ? f : f / 1000 + 'k'}</small></label>`).join('')}</div>
        ${loc ? '' : '<p class="tool-note">Spotify’s sound is protected, so the equaliser, crossfade and even loudness work for Local only. Spotify has its own in its settings.</p>'}</section>
      <section class="pane"><div class="pane-head"><h3>Playing</h3></div><div class="pane-body"><label class="mu-opt"><span><b>Crossfade</b><small>${S.fade ? `The songs flow into each other for ${S.fade} seconds` : 'Off: the next song starts without a gap'}</small></span><input type="range" min="0" max="12" value="${S.fade}" data-fade aria-label="Crossfade"></label>
        <label class="mu-opt"><span><b>Even loudness</b><small>Plays quiet and loud songs alike, when the files say how loud they are (ReplayGain)</small></span><input type="checkbox" data-set="level" ${S.level ? 'checked' : ''}></label>
        <label class="mu-opt"><span><b>Sleep timer</b><small>${left ? `The music stops in ${many(left, 'minute')}` : 'Stops the music after a while'}</small></span><select data-sleep aria-label="Sleep timer">${[[0, 'Off'], [15, '15 minutes'], [30, '30 minutes'], [45, '45 minutes'], [60, '1 hour'], [120, '2 hours']].map(([v, t]) => `<option value="${v}">${v === 0 && left ? `${left} min left` : t}</option>`).join('')}${left ? '<option value="-1">Turn off</option>' : ''}</select></label></div></section></div>`;
  }

  /* ---------- connecting Spotify ---------- */
  let signing = false;
  function paintSetup() {
    R.querySelector('.mu-view').innerHTML = `<div class="mu-setup pane-body"><h3>Connect Spotify to the book</h3><p>Spotify lets a program show your playlists only with an app registration of your own. It is free and you do it once. You need Spotify Premium.</p>
      <ol><li class="${sp.client ? 'done' : ''}"><b>Make the registration</b><p>Sign in on Spotify’s developer page and press Create app. Any name and description will do. The name must not begin with “Spot”, and Website can stay empty.</p><button class="chip" data-do="dev">Open Spotify’s page</button></li>
      <li class="${sp.client ? 'done' : ''}"><b>Put this in the Redirect URI box</b><p class="mu-copy"><code>${esc(sp.redirect || '')}</code><button class="chip" data-do="copy">Copy</button></p><p>Press Add, then Save.</p></li>
      <li class="${sp.client ? 'done' : ''}"><b>Paste the Client ID here</b><p>It stands on the app’s page. The book never needs the Client secret.</p><form class="mu-cid"><input type="text" maxlength="64" spellcheck="false" autocomplete="off" placeholder="${sp.client ? 'Saved. Paste another one to change it' : '32 letters and digits'}" aria-label="Client ID"><button class="chip">Save</button></form></li>
      <li><b>Sign in</b><p>Spotify’s own sign-in page opens in your browser. The book never sees your password.</p><button class="gold-btn sm" data-do="${signing ? 'nosign' : 'sign'}" ${sp.client ? '' : 'disabled'}>${signing ? 'Waiting for your browser… Stop' : 'Sign in with Spotify'}</button></li></ol></div>`;
  }
  async function getSp(fresh) { spLists = null; paintStream(); try { spLists = await Z.lists(fresh); } catch (e) { spLists = Object.assign([], { err: errT(e) }); if (/sign in/i.test(spLists.err)) sp = await Z.state(); } paintStream(); }
  function setMode(m) { mode = m; save('twb-mu-stream', m); }

  /* ---------- what is under the tabs ---------- */
  function setTab(t) { if (tab === 'video' && t !== 'video') { const v = V; V = null; if (v) { A.webHide('video', true).catch(() => {}); shownW.video = null; if (v.was && P.song === v.song && !P.playing) M.toggle(); } } tab = t; }
  function show() {
    wideOff(); if (!R || !R.isConnected) return; R.querySelectorAll('.mu-tabs [data-tab]').forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); if (b.dataset.tab === 'list') b.textContent = setup ? 'Connect' : webbed() ? 'Spotify' : 'Playlist'; });
    R.querySelector('.mu-view').className = 'mu-view v-' + tab; paintNow();
    if (tab === 'words') { paintWords(); words(); } else if (tab === 'vis') paintVis(); else if (tab === 'sound') paintSound(); else if (tab === 'video') paintVideo();
    else if (setup) paintSetup(); else if (webbed()) R.querySelector('.mu-view').innerHTML = `<div class="mu-site" data-kind="spotify" data-url="https://open.spotify.com/"><p class="mu-wait">${live ? 'Opening Spotify…' : 'Spotify’s player opens here'}</p></div>`; else paintList();
    if (tab !== 'vis') run(); setTimeout(sites, 0);
  }
  const showWeb = () => { setMode('web'); setup = false; found = null; open = { side: 'stream', id: '' }; save('twb-mu-open', open); setTab('list'); paintLocal(); paintStream(); show(); };
  const DO = {
    add: (b) => addMenu(b), list: () => add('list'), folder: () => add('folder'), web: showWeb, setup: () => { setup = true; open = { side: 'stream', id: '' }; setTab('list'); paintLocal(); paintStream(); show(); },
    spagain: () => getSp(true), dev: () => Z.open('make'), copy: async (b) => { try { await navigator.clipboard.writeText(sp.redirect); b.textContent = 'Copied'; } catch { say('Select the address and press Ctrl+C', true); } },
    sign: async () => { signing = true; paintSetup(); try { sp = await Z.login(); setMode('api'); setup = false; signing = false; say('Signed in to Spotify'); await getSp(true); openOne('stream', 'liked'); } catch (e) { signing = false; if (errT(e) !== 'Stopped') fail(e); if (setup && R.isConnected) show(); } }, nosign: () => Z.loginStop(),
    spmenu: (b) => pop(b, [{ t: 'Get your playlists again', go: () => getSp(true) }, { t: 'Use Spotify’s own player', go: showWeb }, { t: 'Your registrations on Spotify', go: () => Z.open('app') }, '-', { t: 'Sign out', warn: 1, sure: 'Sign out of Spotify in the book?', go: async () => { if (P.side === 'spot' && P.playing) M.toggle(); sp = await Z.logout(); spLists = null; setMode(''); found = null; openOne('local', lists[0] ? lists[0].id : ''); } }]),
    webmenu: (b) => pop(b, [{ t: 'Spotify’s start page', go: () => { goNext.spotify = 'home'; showWeb(); } }, { t: 'Load it again', go: () => { goNext.spotify = 'reload'; showWeb(); } }, { t: 'Show your playlists in the book instead', go: () => (sp.signed ? (setMode('api'), getSp(), openOne('stream', 'liked')) : DO.setup()) }, '-', { t: 'Sign out', warn: 1, sure: 'Sign out of Spotify here?', go: async () => { try { await A.webForget('spotify'); shownW.spotify = null; setMode(''); openOne('local', lists[0] ? lists[0].id : ''); } catch (e) { fail(e); } } }]),
    search: (b) => pop(b, [{ head: 'Search Spotify' }, { input: '', hint: 'A song or an artist', t: 'Search', go: async (q) => { try { say('Searching…'); const r = await Z.search(q); found = q; open = { side: 'stream', id: '' }; songs = r; total = r.length; filter = ''; sort = 'own'; picked.clear(); setup = false; setTab('list'); say(''); paintLocal(); paintStream(); show(); } catch (e) { fail(e); } } }]),
    wordsagain: () => words(true), big: bigOn, wide: () => { if (webbed() && (tab !== 'list' || setup)) showWeb(); wideOn(); }, song: () => { setTab('list'); show(); }, vyt: () => { V.yt = true; paintVideo(); }, vfile: () => { V.yt = false; paintVideo(); }, vsearch: () => { delete vids[keyOf(V.song)]; save('twb-mu-vids', vids); goNext.video = 'home'; paintVideo(); }, vpick: async () => { try { if (await A.video(V.song.id, 'pick')) { V.here = true; V.yt = false; } paintVideo(); } catch (e) { fail(e); } }
  };

  /* ---------- hands ---------- */
  function wireLeft() {
    L.addEventListener('click', (e) => { const g = e.target.closest('[data-playlist]'), d = e.target.closest('[data-do]'), o = e.target.closest('[data-open]'); if (g) return openOne(g.dataset.side, g.dataset.playlist, () => { sift(); playAll(); }); if (d) return DO[d.dataset.do](d); if (o) openOne(o.dataset.side, o.dataset.open); });
    L.addEventListener('contextmenu', (e) => { const o = e.target.closest('[data-open]'); if (!o) return; e.preventDefault(); const x = (o.dataset.side === 'local' ? lists : spLists).find((y) => y.id === o.dataset.open); if (x) listMenu({ x: e.clientX, y: e.clientY }, o.dataset.side, x); });
    L.addEventListener('keydown', (e) => { const o = e.target.closest('[data-open]'); if (o && e.target === o && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); openOne(o.dataset.side, o.dataset.open); } });
  }
  function pressP(k) {
    if (k === 'toggle') return live ? M.toggle() : ((P.playing = !P.playing), M.tell()); if (k === 'next' || k === 'prev') return live ? M.step(k === 'next' ? 1 : -1) : null;
    if (k === 'shuffle') return M.set('shuffle', !S.shuffle); if (k === 'repeat') return M.set('repeat', { off: 'all', all: 'one', one: 'off' }[S.repeat]); if (k === 'mute') return M.set('mute', !S.mute);
    if (k === 'video') { if (tab === 'video') { setTab('list'); return show(); } tab = 'video'; show(); return startVideo(); }
    if (k === 'like') { const s = P.song; Z.like(s.id, !s.liked).then((v) => { s.liked = v; const b = R.querySelector('[data-p="like"]'); if (b) b.classList.toggle('on', v); say(v ? 'Added to your Liked Songs' : 'Taken out of your Liked Songs'); }, fail); }
  }
  function wireRight() {
    R.addEventListener('click', (e) => {
      const q = (s) => e.target.closest(s), p = q('[data-p]'), t = q('[data-tab]'), d = q('[data-do]'), l = q('[data-l]'), r = q('[data-row]'), row = q('.mu-row[data-i]'), v = q('[data-vis]'), sh = q('[data-sh]'), w = q('.mu-words.timed [data-w]');
      if (p) return pressP(p.dataset.p); if (t) { if (t.dataset.tab === 'video') { if (tab !== 'video') { tab = 'video'; show(); startVideo(); } return; } setTab(t.dataset.tab); return show(); } if (d) return DO[d.dataset.do](d);
      if (l) return l.dataset.l === 'play' ? playAll() : listMenu(l, open.side, openList());
      if (v) { vis = v.dataset.vis; save('twb-mu-vis', vis); hist = []; return paintVis(); }
      if (sh) { const k = keyOf(P.song); shifts[k] = Math.round(((shifts[k] || 0) + +sh.dataset.sh) * 10) / 10; if (!shifts[k]) delete shifts[k]; save('twb-mu-shift', shifts); return paintWords(); }
      if (w) { const x = W.lines[+w.dataset.w]; if (x) M.seek(Math.max(0, x.t - (shifts[keyOf(P.song)] || 0))); return; }
      if (row) { const i = +row.dataset.i; if (r && r.dataset.row === 'play') return P.list && P.list.id === (found ? '?' : open.id) && P.at === i ? pressP('toggle') : playAt(i); if (r) return rowMenu(r, i);
        if (moved) { moved = false; return; } if (e.shiftKey && lastPick >= 0) { const a = shown.indexOf(lastPick), b = shown.indexOf(i); picked = new Set(shown.slice(Math.min(a, b), Math.max(a, b) + 1)); } else if (e.ctrlKey) { if (picked.has(i)) picked.delete(i); else picked.add(i); lastPick = i; } else { picked = new Set([i]); lastPick = i; } rows(); }
    });
    R.addEventListener('dblclick', (e) => { const row = e.target.closest('.mu-row[data-i]'); if (row && !e.target.closest('button')) playAt(+row.dataset.i); });
    R.addEventListener('contextmenu', (e) => { const row = e.target.closest('.mu-row[data-i]'); if (!row) return; e.preventDefault(); const i = +row.dataset.i; if (!picked.has(i)) { picked = new Set([i]); lastPick = i; rows(); } rowMenu({ x: e.clientX, y: e.clientY }, i); });
    R.addEventListener('submit', async (e) => { if (!e.target.matches('.mu-cid')) return; e.preventDefault(); try { sp = await Z.client(e.target.querySelector('input').value); paintSetup(); paintStream(); say('Saved. Now sign in'); } catch (x) { fail(x); } });
    let ft = 0; R.addEventListener('input', (e) => {
      const t = e.target; if (t.matches('.mu-vol')) { if (S.mute) M.set('mute', false); return M.set('vol', +t.value / 100); } if (t.matches('.mu-find')) { clearTimeout(ft); ft = setTimeout(async () => { filter = t.value; if (filter.trim()) await all(); const b = R.querySelector('.mu-rows'); if (!b) return; b.scrollTop = 0; sift(); sigR = ''; rows(); }, 140); return; }
      if (t.dataset.eq != null) { const eq = S.eq.slice(); eq[+t.dataset.eq] = +t.value; S.preset = 'My own'; M.set('eq', eq); if (!S.eqOn) M.set('eqOn', true); t.previousElementSibling.textContent = (+t.value > 0 ? '+' : '') + t.value; R.querySelector('.mu-eqs').classList.remove('off'); R.querySelector('[data-set="eqOn"]').checked = true; const p = R.querySelector('.mu-pre'); if (![...p.options].some((o) => o.value === 'My own')) p.add(new Option('My own')); p.value = 'My own'; }
      if (t.dataset.fade != null) { M.set('fade', +t.value); t.parentNode.querySelector('small').textContent = S.fade ? `The songs flow into each other for ${S.fade} seconds` : 'Off: the next song starts without a gap'; }
    });
    R.addEventListener('change', async (e) => {
      const t = e.target; if (t.dataset.set) { M.set(t.dataset.set, t.checked); if (t.dataset.set === 'web') { W.id = ''; words(); } if (t.dataset.set === 'eqOn') R.querySelector('.mu-eqs').classList.toggle('off', !t.checked); }
      if (t.matches('.mu-sort')) { sort = t.value; if (sort !== 'own') await all(); picked.clear(); sift(); sigR = ''; rows(); } if (t.matches('.mu-pre') && M.PRESETS[t.value]) { S.preset = t.value; M.set('eq', M.PRESETS[t.value].slice()); M.set('eqOn', true); paintSound(); } if (t.dataset.sleep != null) { M.sleep(Math.max(0, +t.value)); paintSound(); }
    });
    R.addEventListener('wheel', (e) => { const v = e.target.closest('.mu-vol'); if (!v || v.disabled) return; e.preventDefault(); M.set('vol', Math.max(0, Math.min(1, Math.round((S.vol + (e.deltaY < 0 ? .04 : -.04)) * 100) / 100))); }, { passive: false });
    // the line of the song, and a row you drag to another place
    let drag = null; R.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.mu-bar'); if (b && P.dur && e.button === 0) { const at = (x) => { const r = b.getBoundingClientRect(); return Math.max(0, Math.min(1, (x.clientX - r.left) / r.width)) * P.dur; }; b.setPointerCapture(e.pointerId); dragT = at(e); paintTime(); const mv = (x) => { dragT = at(x); paintTime(); }, up = () => { b.removeEventListener('pointermove', mv); const t = dragT; dragT = null; M.seek(t); }; b.addEventListener('pointermove', mv); b.addEventListener('pointerup', up, { once: true }); return; }
      const row = e.target.closest('.mu-row[data-i]'); if (row && e.button === 0 && !e.target.closest('button') && canMove()) drag = { i: +row.dataset.i, y: e.clientY, id: e.pointerId, on: false };
    });
    R.addEventListener('pointermove', (e) => {
      if (!drag) return; const box = R.querySelector('.mu-rows'); if (!box) return void (drag = null); if (!drag.on) { if (Math.abs(e.clientY - drag.y) < 6) return; drag.on = true; box.setPointerCapture(e.pointerId); if (!picked.has(drag.i)) { picked = new Set([drag.i]); rows(); } box.insertAdjacentHTML('beforeend', '<div class="mu-mark"></div>'); }
      const r = box.getBoundingClientRect(); if (e.clientY < r.top + 24) box.scrollTop -= 14; else if (e.clientY > r.bottom - 24) box.scrollTop += 14; drag.to = Math.max(0, Math.min(songs.length, Math.round((e.clientY - r.top + box.scrollTop) / ROW))); box.querySelector('.mu-mark').style.top = drag.to * ROW - 1 + 'px';
    });
    const end = () => { if (!drag) return; const d = drag; drag = null; if (!d.on) return; moved = true; setTimeout(() => { moved = false; }, 50); const m = R.querySelector('.mu-mark'); if (m) m.remove(); const g = new Set(picked), rest = songs.map((_, k) => k), at = d.to; keepOrder([...rest.filter((k) => k < at && !g.has(k)), ...rest.filter((k) => g.has(k)), ...rest.filter((k) => k >= at && !g.has(k))]).catch(fail); };
    R.addEventListener('pointerup', end); R.addEventListener('pointercancel', () => { drag = null; const m = R.querySelector('.mu-mark'); if (m) m.remove(); });
  }
  let moved = false;
  function keys(e) {
    if (!R || !R.isConnected || e.altKey || e.target.closest('input[type=text], textarea, select, .mu-pop, .aps, [contenteditable]') || document.querySelector('.aps-open')) return; const rng = e.target.matches('input[type=range]');
    if (e.ctrlKey) { if (e.key === 'a' && tab === 'list' && e.target.closest('.mu-rows')) { e.preventDefault(); picked = new Set(shown); rows(); } return; }
    if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); pressP('toggle'); } else if (!rng && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && P.song && P.dur) { e.preventDefault(); M.seek(P.pos + (e.key === 'ArrowLeft' ? -5 : 5)); }
    else if (e.target.closest('.mu-rows') && e.key === 'Enter' && lastPick >= 0) playAt(lastPick); else if (e.target.closest('.mu-rows') && e.key === 'Delete' && picked.size && open.side === 'local') drop([...picked]);
    else if (e.target.closest('.mu-rows') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); const k = Math.max(0, Math.min(shown.length - 1, shown.indexOf(lastPick) + (e.key === 'ArrowDown' ? 1 : -1))); lastPick = shown[k]; picked = new Set([lastPick]); const box = R.querySelector('.mu-rows'), y = k * ROW; if (y < box.scrollTop) box.scrollTop = y; else if (y + ROW > box.scrollTop + box.clientHeight) box.scrollTop = y + ROW - box.clientHeight; rows(); }
  }
  document.addEventListener('twb-mu', (e) => {
    if (!R || !R.isConnected) { if (e.detail === 'time') wordsAt(); else bigText(); return; } if (e.detail === 'time') return paintTime();
    paintNow(); rows(); bigText(); if (P.side === 'web') paintStream(); L.querySelectorAll('.mu-tile').forEach((t) => t.classList.toggle('plays', !!(P.list && P.playing && P.list.id === t.dataset.open)));
    if (e.detail === 'song') { toNow(true); if (tab === 'words' || document.querySelector('.mu-full')) words(); if (tab === 'vis') { const w = R.querySelector('.mu-stage .mu-wait'); if (w) w.remove(); } if (tab === 'video' && V && V.song !== P.song) { V = null; setTab('list'); show(); } }
  });
  if (live) {
    A.onScan((s) => { scan = s.done < s.all ? s : null; if (!L || !L.isConnected) return; const i = L.querySelector('.mu-scan'); if (i && scan) { i.firstChild.style.width = s.done / s.all * 100 + '%'; i.lastChild.textContent = `Reading the songs’ names and covers · ${s.done.toLocaleString('en-GB')} of ${s.all.toLocaleString('en-GB')}`; } else paintLocal(); });
    A.onChanged(async () => { scan = null; if (!L || !L.isConnected) return; await redo(); if (open.side === 'local' && open.id && !found) { const v = await A.list(open.id).catch(() => null); if (v) { songs = v; total = v.length; if (P.list && P.list.id === open.id) { M.relist(open.id, songs); const n = songs.find((x) => P.song && x.id === P.song.id); if (n) { Object.assign(P.song, n); R.querySelector('.mu-now').dataset.key = ''; paintNow(); } } if (tab === 'list' && !setup) { const b = R.querySelector('.mu-rows'), y = b ? b.scrollTop : 0; paintList(); const c = R.querySelector('.mu-rows'); if (c) c.scrollTop = y; } } } });
    A.onDropped(async (r) => { if (r && r.error) { if (L && L.isConnected) fail(r.error); return; } const i = (window.HawkzyMenus || []).findIndex((m) => m.name === 'Media'); if (!L || !L.isConnected) { if (window.TwbMedia) window.TwbMedia.pick('music', 'local'); open = { side: 'local', id: r.id }; save('twb-mu-open', open); return window.HawkzyGo && window.HawkzyGo(i); } await redo(); openOne('local', r.id, () => say(`${many(r.n, 'song')} added${full(r)}`)); });
  }
  let timer = 0;
  async function mount(l, r, signal) {
    L = l; R = r; tab = tab === 'video' ? 'list' : tab; V = null; setup = false; found = null; wireLeft(); wireRight(); document.addEventListener('keydown', keys, { signal }); paintLocal(); paintStream(); show();
    clearInterval(timer); timer = setInterval(() => { if (!l.isConnected) { clearInterval(timer); A.here(null).catch(() => {}); } sites(); }, 200);
    signal.addEventListener('abort', () => { shut(); wideOff(); if (V) { const v = V; V = null; A.webHide('video', true).catch(() => {}); shownW.video = null; if (v.was && P.song === v.song && !P.playing && live) M.toggle(); } setTimeout(() => { sites(); run(); if (!canvasNow()) M.look(false); }, 0); });
    try { const [a, b] = await Promise.all([A.state(), Z.state()]); if (L !== l) return; lists = a.lists; sp = b; } catch (e) { return fail(e); }
    if (mode === 'api' && !sp.signed) mode = ''; if (open.side === 'local' && !lists.some((x) => x.id === open.id)) open.id = lists[0] ? lists[0].id : ''; if (open.side === 'stream' && !mode) open = { side: 'local', id: lists[0] ? lists[0].id : '' };
    paintLocal(); paintStream(); if (mode === 'api') { if (!spLists || spLists.err) await getSp(); if (L !== l) return; }
    if (webbed()) show(); else await openOne(open.side, open.id);
    // the song you heard last stands ready
    if (!P.song && S.last && S.last.list && live && open.side === 'local' && open.id === S.last.list.id) { const i = songs.findIndex((x) => x.id === S.last.id); if (i >= 0 && !P.song) { Object.assign(P, { side: 'local', list: { id: open.id, name: (openList() || {}).name }, q: songs, at: i, song: songs[i], dur: songs[i].dur, pos: 0 }); M.relist(open.id, songs); M.tell('song'); } }
  }
  window.MenuMusic = { left, right, mount };
  window.TwbMusicPage = { test: { demo, state: () => ({ open, tab, songs, lists, mode, sp, V, W, shownW }) } };
})();
