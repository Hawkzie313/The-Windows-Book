/* =========================================================
   Media › Video › Local: the films and series on this PC, and the player
   Left page:  the library, in the look you choose (shelves, poster wall, list) and the colours you choose
   Right page: what you picked, its episodes, and the film when it plays. "Big screen" puts both over the whole book.
   The files, pictures and streams come from video.rs.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const time = (s) => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
  const long = (s) => (s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min`);
  const many = (n, w, p) => `${Number(n || 0).toLocaleString('en-GB')} ${n === 1 ? w : p || w + 's'}`, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), errT = (e) => String((e && e.message) || e);
  const size = (b) => (b > 1e9 ? (b / 1073741824).toFixed(1) + ' GB' : Math.round(b / 1048576) + ' MB');
  const H = window.hawkzy || {}, live = !!H.films;
  const I = { play: '<path d="M8 5.200v13.600L19 12z" class="f"/>', pause: '<path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" class="f"/>', next: '<path d="M6 5.500v13l9-6.500z" class="f"/><path d="M17.500 5.500v13"/>', b10: '<path d="M5 12a7.500 7.500 0 1 0 2.600-5.700M8 3v4h4"/><text x="12.500" y="15.300" text-anchor="middle" font-size="7" class="f" stroke="none">10</text>', f10: '<path d="M19 12a7.500 7.500 0 1 1-2.600-5.700M16 3v4h-4"/><text x="11.500" y="15.300" text-anchor="middle" font-size="7" class="f" stroke="none">10</text>',
    vol: '<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" class="f"/><path d="M15 9a4 4 0 0 1 0 6M17.500 6.500a8 8 0 0 1 0 11"/>', mute: '<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" class="f"/><path d="M15.500 9.500l5 5M20.500 9.500l-5 5"/>', cc: '<rect x="3" y="5.500" width="18" height="13" rx="2.500"/><path d="M10.300 10.600a2 2 0 1 0 0 2.900M17 10.600a2 2 0 1 0 0 2.900"/>', ear: '<path d="M4 12h2l2-5 3 11 3-13 2.500 9 1.500-2h2"/>', fast: '<path d="M12 20a8 8 0 1 1 8-8M12 12l4-4"/>',
    big: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', small: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>', wide: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M12 6v12"/>', back: '<path d="M14.500 5.500L8 12l6.500 6.500"/>', plus: '<path d="M12 5v14M5 12h14"/>', eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>', look: '<rect x="4" y="4" width="7" height="9" rx="1.500"/><rect x="13" y="4" width="7" height="5" rx="1.500"/><rect x="4" y="15" width="7" height="5" rx="1.500"/><rect x="13" y="11" width="7" height="9" rx="1.500"/>', film: '<rect x="3.500" y="5" width="17" height="14" rx="2"/><path d="M8 5v14M16 5v14M3.500 9.700H8M3.500 14.300H8M16 9.700h4.500M16 14.300h4.500"/>', gear: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>', dir: '<path d="M3.500 7.500A1.500 1.500 0 0 1 5 6h4.500l2 2H19a1.500 1.500 0 0 1 1.500 1.500V17a1.500 1.500 0 0 1-1.500 1.500H5A1.500 1.500 0 0 1 3.500 17z"/>', tick: '<path d="M5 12.500l4.500 4.500L19 7.500"/>' };
  const ic = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

  /* ---------- a preview without the app core: made-up films ---------- */
  const demo = live ? null : (() => {
    const F = ['The Long Night', 'Blue Harbour', 'Paper Moons', 'North Station', 'A Quiet Orbit', 'Salt and Ember', 'The Glass Mile', 'Winter Radio', 'Two Suns', 'Ferris', 'Low Tide', 'Copper Sky'], E = ['Low Tide', 'The Storm', 'Letters', 'Home', 'Fog Signal', 'The Keeper'], items = [], shows = {};
    F.forEach((t, i) => items.push({ id: 'f' + i, kind: 'film', title: t, year: 1994 + i * 2 % 30, show: '', season: 0, ep: 0, dur: 5400 + i * 311, w: i % 3 ? 1920 : 3840, h: i % 3 ? 1080 : 2160, v: 'h264', a: 'aac', size: 3e9 + i * 4e8, added: i * 1e6, ext: 'mkv', plot: 'Made up for this little preview: someone finds a letter that was never sent, and follows it along the coast to where it was meant to go.', rate: 6.4 + i % 4 * .7, genres: ['Drama', ['Adventure', 'Mystery', 'Comedy'][i % 3]], pos: i === 2 ? 2200 : 0, at: i === 2 ? 9e9 : 0, done: i === 4 }));
    ['Night Ferry', 'The Lighthouse Files', 'Orchard Street', 'Signal Hill'].forEach((t, s) => { shows['s' + s] = { title: t, year: 2015 + s * 2, plot: 'Made up for this little preview: a small crew keeps the last ferry running, and every crossing brings a stranger with a story.', rate: 7.8, genres: ['Drama', 'Mystery'] }; for (let n = 1; n <= 2; n++) for (let e = 1; e <= 6; e++) items.push({ id: `e${s}${n}${e}`, kind: 'ep', title: E[e - 1], show: 's' + s, season: n, ep: e, dur: 2600 + e * 60, h: 1080, w: 1920, v: 'h264', a: 'aac', size: 9e8, added: 2e7 + s, ext: 'mp4', plot: 'The fog comes in early, and one passenger is missing from the list.', rate: 0, genres: [], pos: s === 0 && n === 1 && e === 3 ? 900 : 0, at: s === 0 && n === 1 && e < 4 ? 8e9 + e : 0, done: s === 0 && n === 1 && e < 3 }); });
    ['Ferris 2', 'Ferris 3', 'The Glass Mile Returns'].forEach((t, i) => items.push({ id: 'g' + i, kind: 'film', title: t, year: 2016 + i * 3, show: '', season: 0, ep: 0, dur: 6000, w: 1920, h: 1080, v: 'h264', a: 'aac', size: 3e9, added: 100 + i, ext: 'mkv', plot: 'Made up for this little preview.', rate: 6.9, genres: ['Drama'], pos: 0, at: 0, done: false })); items.forEach((x) => { if (x.kind === 'film') { x.grp = true; x.set = ''; } });
    ['Summer holiday', 'Birthday 2025', 'Drone over the fjord'].forEach((t, i) => items.push({ id: 'c' + i, kind: 'clip', title: t, year: 0, show: '', dur: 95 + i * 60, h: 1080, w: 1920, v: 'h264', a: 'aac', size: 2e8, added: 5e6 * i, ext: 'mp4', plot: '', rate: 0, genres: [], pos: 0, at: 0, done: false }));
    const st = { items, shows, folders: [{ path: 'D:\\Films', ok: true, sets: true, skip: ['D:\\Films\\Kids'] }, { path: 'E:\\Series', ok: true, sets: false, skip: [] }], kodi: true, sources: true, busy: false };
    return { state: async () => st, add: async () => 0, unfolder: async (p) => { st.folders = st.folders.filter((f) => f.path !== p); return st; }, pick: async (w) => (w ? [w + '\\Old', w + '\\Kids'] : ['F:\\More films']), folder: async (p, o) => { const f = st.folders.find((x) => x.path === p); if (f) Object.assign(f, o); else st.folders.push({ path: p, ok: true, ...o }); return st; }, rescan: async () => {}, clear: async () => Object.assign(st, { items: [], shows: {}, folders: [] }), do: async () => {}, seen: async () => {}, keep: async () => {}, here: async () => {}, kodi: async () => {}, web: async () => 0, webAgain: async () => {}, info: async () => ({ audio: [{ n: 0, lang: 'eng', name: 'Surround', ch: '5.1', on: true }, { n: 1, lang: 'nor', name: '', ch: 'stereo' }], subs: [{ n: 0, lang: 'eng', name: '', text: true }, { n: 1, lang: 'nor', name: '', text: true }], files: ['Film.en.srt'], ext: 'mkv', v: 'h264', a: 'ac3' }), subs: async () => ({ text: 'WEBVTT\n\n00:00.000 --> 99:00.000\n<i>The subtitles stand here</i>' }), open: async () => { throw new Error('The film plays in the app'); }, shut: async () => {} };
  })();
  const A = live ? H.films : demo;
  const LOOKS = { shelves: ['Shelves', 'Rows to browse, like the streaming sites'], wall: ['Poster wall', 'Everything at once, cover by cover'], list: ['List', 'Names, years and lengths'] };
  const SKINS = { book: ['The book', 'var(--night)', 'var(--gold)'], cinema: ['Cinema', '#111', '#e5262f'], kodi: ['Kodi', '#0d2733', '#17b2e7'], midnight: ['Midnight', '#0b0f22', '#8f7bff'], paper: ['Daylight', '#f4f1ea', '#b8442f'] };
  const TABS = [['home', 'Home'], ['films', 'Films'], ['shows', 'Series'], ['clips', 'Videos']];
  const O = Object.assign({ look: 'shelves', skin: 'book', tab: 'home', sort: 'name', vol: .8, mute: false, rate: 1, subSize: 1, sub: 'auto', next: true, nextSet: false, nextClip: false, sorts: {}, split: 46, noset: [] }, load('twb-vd', {})), keepO = () => save('twb-vd', O);
  if (!LOOKS[O.look]) O.look = 'shelves'; if (!SKINS[O.skin]) O.skin = 'book';

  const sortOf = (t) => Object.assign({ by: 'name', down: false }, O.sorts[t]);
  let sets = {}, setOf = {};

  let lib = { items: [], shows: {}, folders: [] }, by = {}, eps = {}, L = null, R = null, lp = null, rp = null, sel = null, season = 0, filter = '', scan = null, web = null, big = null, shownN = 90, first = true;
  const say = (t, bad) => { const e = rp && rp.querySelector('.vd-msg'); if (!e) return; clearTimeout(say.t); e.textContent = t || ''; e.hidden = !t; e.classList.toggle('bad', !!bad); if (t) say.t = setTimeout(() => say(''), bad ? 9000 : 5000); }, fail = (e) => say(errT(e), true);

  /* ---------- the library ---------- */
  function take(s) {
    if (!s || !s.items) return; lib = s; by = {}; eps = {};
    for (const i of s.items) { by[i.id] = i; if (i.kind === 'ep') (eps[i.show] = eps[i.show] || []).push(i); }
    group();
    for (const k in eps) eps[k].sort((a, b) => (a.season || 99) - (b.season || 99) || a.ep - b.ep);
  }
  /* ---------- films that belong together: what Kodi's file or the folder says, otherwise by their names ---------- */
  const SMALL = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'on', 'at', 'to', 'for', 'with', 'from', 'by', 'my', 'de', 'la', 'le', 'og', 'i']), bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), NUM = /^(?:\d{1,2}|i{1,3}|iv|vi{0,3}|ix|x|one|two|three|four|five|six)$/, PART = /^(?:part|episode|chapter|vol|volume|del|kapittel)$/;
  const words = (t) => String(t).split(/\s+/).filter((w) => bare(w)), tidy = (w) => { w = [...w]; while (w.length && (SMALL.has(bare(w[w.length - 1])) || PART.test(bare(w[w.length - 1])))) w.pop(); return w.join(' ').replace(/[\s:,–-]+$/, ''); };
  /// the name two films share, or ''
  function shared(a, b) {
    const x = words(a), y = words(b); let n = 0; while (n < x.length && n < y.length && bare(x[n]) === bare(y[n])) n++;
    const head = x.slice(0, n), real = head.filter((w) => !SMALL.has(bare(w)) && !PART.test(bare(w))).length; if (!real) return '';
    const num = (w) => { const r = w.slice(n); return !r.length || NUM.test(bare(r[0])) || (PART.test(bare(r[0])) && r[1] && NUM.test(bare(r[1]))); }, mark = (t) => / - |: /.test(t);
    if (num(x) && num(y)) return tidy(head);                                                 // "Ferris", "Ferris 2", "Ferris Part 3"
    if (n === x.length || n === y.length) return n >= 2 ? tidy(head) : '';                     // "The Matrix", "The Matrix Reloaded" (never one word: "Up", "Up in the Air")
    if (real >= 2 && (n >= 3 || mark(a) && mark(b))) return tidy(head);                        // "Harry Potter and the …", "The Lord of the Rings …"
    return '';
  }
  function group() {
    sets = {}; setOf = {}; const by2 = {}, loose = [], put = (name, x) => { const k = name.toLowerCase(); (by2[k] = by2[k] || { name, l: [] }).l.push(x); };
    for (const x of lib.items) if (x.kind === 'film' && x.grp) { if (x.set) put(x.set, x); else loose.push(x); }
    loose.sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' }));
    for (let i = 0; i < loose.length;) {
      let name = '', j = i + 1; for (; j < loose.length; j++) { const s = shared(name || loose[i].title, loose[j].title); if (!s || (name && words(s).length < Math.min(2, words(name).length))) break; if (!name || s.length < name.length) name = s; }
      if (name && j - i > 1) for (const x of loose.slice(i, j)) put(name, x); i = Math.max(j, i + 1);
    }
    for (const [k, g] of Object.entries(by2)) { if (g.l.length < 2 || O.noset.includes(k)) continue; g.l.sort((a, b) => (a.year || 9999) - (b.year || 9999) || SORTS.name[1](a, b)); const id = 'set:' + k; sets[id] = g; g.l.forEach((x) => (setOf[x.id] = id)); }
  }
  const setThing = (id) => { const g = sets[id], l = g.l, r = l.filter((x) => x.rate); return { id, kind: 'set', title: g.name, year: l[0].year, last: l[l.length - 1].year, n: l.length, left: l.filter((x) => !x.done).length, done: l.every((x) => x.done), rate: r.length ? r.reduce((a, x) => a + x.rate, 0) / r.length : 0, genres: l[0].genres || [], added: Math.max(...l.map((x) => x.added)), at: Math.max(...l.map((x) => x.at)), dur: l.reduce((a, x) => a + x.dur, 0), size: l.reduce((a, x) => a + x.size, 0), face: l.find((x) => x.poster) || l[0] }; };
  /// the films as they stand on the shelf: a set takes the place of its films
  const shelfFilms = () => { const seen = new Set(), o = []; for (const x of films()) { const s = setOf[x.id]; if (!s) o.push(x); else if (!seen.has(s)) { seen.add(s); o.push(setThing(s)); } } return o; };
  const members = (x) => (x.kind === 'show' ? eps[x.id] : x.kind === 'set' ? sets[x.id].l : [x]);
  // a thing on the shelf: a film or video, or a whole series
  const showOf = (k) => { const s = lib.shows[k] || {}, e = eps[k] || []; return { id: k, kind: 'show', title: s.title || 'Series', year: s.year, plot: s.plot, rate: s.rate, genres: s.genres || [], poster: s.poster, fan: s.fan, web: s.web, n: e.length, left: e.filter((x) => !x.done).length, added: Math.max(0, ...e.map((x) => x.added)), at: Math.max(0, ...e.map((x) => x.at)), done: e.length > 0 && e.every((x) => x.done), dur: e.reduce((a, x) => a + x.dur, 0), size: e.reduce((a, x) => a + x.size, 0) }; };
  const upNext = (k) => { const e = eps[k] || [], last = e.reduce((a, x) => (x.at > (a ? a.at : 0) ? x : a), null); if (!last) return e[0]; if (!last.done) return last; const i = e.indexOf(last); return e.slice(i + 1).find((x) => !x.done) || null; };
  const thing = (id) => (id == null ? null : by[id] || (eps[id] ? showOf(id) : sets[id] ? setThing(id) : null));
  const films = () => lib.items.filter((i) => i.kind === 'film'), clips = () => lib.items.filter((i) => i.kind === 'clip'), shows = () => Object.keys(eps).map(showOf);
  const SORTS = { name: ['Name', (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' }), 'A to Z', 'Z to A'], added: ['Added', (a, b) => b.added - a.added, 'Newest in the library first', 'Oldest in the library first'], year: ['Year', (a, b) => (b.year || 0) - (a.year || 0), 'Newest first', 'Oldest first'], rate: ['Rating', (a, b) => (b.rate || 0) - (a.rate || 0), 'Best first', 'Lowest first'], seen: ['Last watched', (a, b) => b.at - a.at, 'Latest first', 'Longest ago first'], unseen: ['Not seen', (a, b) => a.done - b.done, 'Not seen first', 'Seen first'], length: ['Length', (a, b) => b.dur - a.dur, 'Longest first', 'Shortest first'], size: ['File size', (a, b) => b.size - a.size, 'Largest first', 'Smallest first'] };
  const sortsFor = (t) => Object.keys(SORTS).filter((k) => t !== 'clips' || (k !== 'rate' && k !== 'year'));
  const sorted = (l, t = 'films') => { const o = sortOf(t), f = SORTS[sortsFor(t).includes(o.by) ? o.by : 'name'][1], d = o.down ? -1 : 1; return l.sort((a, b) => f(a, b) * d || SORTS.name[1](a, b)); };
  function going() {
    const l = lib.items.filter((i) => i.kind !== 'ep' && i.pos > 20).map((i) => ({ it: i, at: i.at }));
    for (const k in eps) { const at = Math.max(0, ...eps[k].map((x) => x.at)); if (!at) continue; const n = upNext(k); if (n) l.push({ it: n, at }); }
    return l.sort((a, b) => b.at - a.at).slice(0, 20).map((x) => x.it);
  }
  const hue = (s) => { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const pic = (kind, x, own) => (live ? `<img src="${esc(A.url(kind, x.id))}${own ? '' : ''}" alt="" loading="lazy" draggable="false" onerror="this.remove()">` : '');
  const named = (x) => (x.kind === 'ep' ? (lib.shows[x.show] || {}).title : x.title);
  const epNo = (x) => `S${x.season} E${x.ep}`;
  function card(x, wide) {
    const name = named(x), sub = x.kind === 'ep' ? `${epNo(x)}${x.title ? ' · ' + x.title : ''}` : x.kind === 'show' ? many(x.n, 'episode') : x.kind === 'set' ? many(x.n, 'film') : x.kind === 'clip' ? long(x.dur) : x.year || long(x.dur), own = !wide && (x.face || x).poster;
    return `<div class="vd-card ${wide ? 'w' : ''} ${x.kind === 'set' ? 'set' : ''} ${sel && sel.id === (x.kind === 'ep' ? x.show : x.id) ? 'on' : ''}" tabindex="0" role="button" data-id="${esc(x.id)}" aria-label="${esc(name)}"><div class="vd-pic" style="--h:${hue(name)}">${own ? '' : `<span class="vd-ph">${esc(name)}</span>`}${own ? pic('poster', x.face || x) : pic('shot', x.face || x)}${own ? '' : `<span class="vd-cap">${esc(name)}</span>`}
      <button class="vd-go" data-play="${esc(x.id)}" title="Play" aria-label="Play ${esc(name)}" tabindex="-1">${ic('play')}</button>${x.done ? `<i class="vd-seen" title="Seen">${ic('tick')}</i>` : (x.kind === 'show' || x.kind === 'set') && x.left < x.n ? `<i class="vd-left" title="Not seen yet">${x.left}</i>` : ''}${x.pos > 0 && x.dur ? `<u style="width:${clamp(x.pos / x.dur * 100, 2, 100)}%"></u>` : ''}</div><b>${esc(name)}</b><small>${esc(sub)}</small></div>`;
  }
  const line = (x) => `<div class="vd-line ${sel && sel.id === x.id ? 'on' : ''}" tabindex="0" role="button" data-id="${esc(x.id)}"><div class="vd-pic" style="--h:${hue(named(x))}">${pic((x.face || x).poster ? 'poster' : 'shot', x.face || x)}</div><span><b>${esc(named(x))}</b><small>${esc([x.year || '', x.kind === 'show' ? many(x.n, 'episode') : x.kind === 'set' ? many(x.n, 'film') : long(x.dur), (x.genres || []).slice(0, 2).join(', ')].filter(Boolean).join(' · '))}</small></span>${x.rate ? `<em>${x.rate.toFixed(1)}</em>` : ''}${x.done ? ic('tick') : ''}<button class="vd-go" data-play="${esc(x.id)}" title="Play" aria-label="Play ${esc(named(x))}" tabindex="-1">${ic('play')}</button></div>`;
  const row = (t, l, wide, tab) => (l.length ? `<section class="vd-row"><h4>${t}${tab ? `<button data-tab="${tab}">All ${l.all || l.length}</button>` : ''}</h4><div class="vd-strip">${l.map((x) => card(x, wide)).join('')}</div></section>` : '');
  const grid = (l, wide) => { const c = l.slice(0, shownN); return O.look === 'list' ? `<div class="vd-lines">${c.map(line).join('')}</div>` : `<div class="vd-grid ${wide ? 'w' : ''}">${c.map((x) => card(x, wide)).join('')}</div>`; };
  const cut = (l, n) => { const c = l.slice(0, n); c.all = l.length; return c; };
  function shelf() {
    if (!lib.items.length) return `<div class="mu-empty big">${ic('film')}<b>${lib.folders.length ? (scan || lib.busy ? 'Looking through your folders…' : 'No films found in your folders') : 'Your own cinema'}</b><p>${lib.folders.length ? 'Add another folder, or drop videos on the book.' : 'Choose the folders your films and series are in. The book sorts them by name, and reads the covers and stories Kodi keeps beside them. Your files stay as they are.'}</p>
      <div><button class="gold-btn sm" data-do="folder">Add a folder</button>${lib.sources && !lib.folders.length ? '<button class="chip" data-do="kodi">Use Kodi’s folders</button>' : ''}</div></div>`;
    const q = filter.trim().toLowerCase();
    if (q) { const hit = (x) => `${x.title} ${x.year || ''} ${(x.genres || []).join(' ')}`.toLowerCase().includes(q), l = [...Object.keys(sets).map(setThing).filter(hit), ...shows().filter(hit), ...films().filter(hit), ...clips().filter(hit)], e = lib.items.filter((x) => x.kind === 'ep' && x.title && x.title.toLowerCase().includes(q)).slice(0, 30); return l.length || e.length ? `${l.length ? grid(sorted(l)) : ''}${e.length ? row('Episodes', e, true) : ''}` : '<p class="mu-wait">Nothing with that name</p>'; }
    if (O.tab === 'home') {
      const g = going(), nw = [...films(), ...shows(), ...clips()].sort((a, b) => b.added - a.added).slice(0, 20), best = [...films(), ...shows()].filter((x) => x.rate >= 7 && !x.done).sort((a, b) => b.rate - a.rate).slice(0, 20);
      return row('Continue watching', g, true) + row('New in the library', nw) + row('Films', cut(sorted(shelfFilms()), 24), false, 'films') + row('Series', cut(sorted(shows(), 'shows'), 24), false, 'shows') + (best.length > 3 ? row('Well rated, not seen', best) : '') + row('Videos', cut(sorted(clips(), 'clips'), 24), true, 'clips');
    }
    const l = sorted(O.tab === 'films' ? shelfFilms() : O.tab === 'shows' ? shows() : clips(), O.tab);
    if (!l.length) return `<p class="mu-wait">${{ films: 'No films yet. A film is recognised by a year in its name, like “Blue Harbour (1998)”, or by its length.', shows: 'No series yet. Episodes are recognised by names like “S01E02”.', clips: 'No other videos.' }[O.tab]}</p>`;
    if (O.look === 'shelves' && O.tab !== 'clips' && l.length > 12) { const G = {}; l.forEach((x) => (x.genres || []).forEach((g) => (G[g] = G[g] || []).push(x))); const gs = Object.entries(G).filter(([, v]) => v.length > 2).sort((a, b) => b[1].length - a[1].length).slice(0, 8); if (gs.length > 1) return gs.map(([g, v]) => row(esc(g), cut(v, 24))).join('') + `<section class="vd-row"><h4>Everything</h4>${grid(l)}</section>`; }
    return grid(l, O.tab === 'clips');
  }
  const sw = (k, t, title) => `<label class="vd-sw" title="${esc(title)}"><span>${t}</span><span class="sw ${O[k] ? 'on' : ''}"><input type="checkbox" data-sw="${k}" ${O[k] ? 'checked' : ''}><i></i></span></label>`;
  const NEXT = { shows: ['next', 'Play the next episode'], films: ['nextSet', 'Play the next film of a set'], clips: ['nextClip', 'Play the next video'] };
  function sortBar() {
    const o = sortOf(O.tab), by2 = sortsFor(O.tab).includes(o.by) ? o.by : 'name', s = SORTS[by2], n = O.tab === 'films' && !Object.keys(sets).length ? null : NEXT[O.tab];
    return `<div class="vd-sort"><label>Sort <select data-sort aria-label="Sort by">${sortsFor(O.tab).map((k) => `<option value="${k}" ${k === by2 ? 'selected' : ''}>${SORTS[k][0]}</option>`).join('')}</select></label><button class="chip" data-do="turn" title="Turn the order around">${s[o.down ? 3 : 2]}</button><span class="mu-gap"></span>${n ? sw(n[0], n[1], 'When one ends the next starts by itself after ten seconds') : ''}</div>`;
  }
  function paintL(keepTop = true) {
    if (!L || !L.isConnected) return; const b = L.querySelector('.vd-body'), top = b && keepTop ? b.scrollTop : 0, strips = b && keepTop ? [...b.querySelectorAll('.vd-strip')].map((s) => s.scrollLeft) : [], f = document.activeElement, fid = f && L.contains(f) && f.dataset.id, typing = f && L.contains(f) && f.matches('input');
    L.dataset.skin = R.dataset.skin = O.skin; L.dataset.look = O.look;
    L.innerHTML = `<div class="vd-top"><div class="vd-tabs" role="tablist">${TABS.map(([k, t]) => `<button role="tab" data-tab="${k}" class="${O.tab === k && !filter ? 'on' : ''}">${t}</button>`).join('')}</div><input type="text" class="vd-find" placeholder="Search" aria-label="Search the library" value="${esc(filter)}"><button class="mu-b" data-do="look" title="Look and colours" aria-label="Look and colours">${ic('look')}</button><button class="mu-b" data-do="add" title="Folders and covers" aria-label="Folders and covers">${ic('dir')}</button><button class="mu-b" data-do="big" title="${big ? 'Back to the pages' : 'Big screen: over the whole book'}" aria-label="Big screen">${ic(big ? 'small' : 'big')}</button></div>
      ${scan ? `<div class="mu-scan"><i style="width:${scan.done / Math.max(1, scan.all) * 100}%"></i><span>Reading your videos · ${scan.done} of ${scan.all}</span></div>` : ''}${web ? `<div class="mu-scan"><i style="width:${web.done / Math.max(1, web.all) * 100}%"></i><span>Finding covers and stories · ${web.done} of ${web.all}</span><button class="chip" data-do="webstop">Stop</button></div>` : ''}
      ${O.tab !== 'home' && !filter && lib.items.length ? sortBar() : ''}<div class="vd-body">${shelf()}</div>`;
    const n = L.querySelector('.vd-body'); n.scrollTop = top; n.querySelectorAll('.vd-strip').forEach((s, i) => { if (strips[i]) s.scrollLeft = strips[i]; });
    n.addEventListener('scroll', () => { if (n.scrollTop + n.clientHeight > n.scrollHeight - 600) { const all = O.tab === 'films' ? shelfFilms().length : O.tab === 'shows' ? shows().length : clips().length; if (O.tab !== 'home' && shownN < all) { shownN += 90; paintL(); } } }, { passive: true });
    if (fid) { const c = L.querySelector(`[data-id="${CSS.escape(fid)}"]`); if (c) c.focus({ preventScroll: true }); } else if (typing) { const i = L.querySelector('.vd-find'); i.focus(); i.setSelectionRange(filter.length, filter.length); }
  }
  const mark = () => L.querySelectorAll('.vd-card, .vd-line').forEach((c) => { const x = by[c.dataset.id]; c.classList.toggle('on', !!sel && (x && x.kind === 'ep' ? x.show : c.dataset.id) === sel.id); });
  const quality = (x) => [x.h >= 2000 || x.w >= 3800 ? '4K' : x.h >= 1000 || x.w >= 1900 ? '1080p' : x.h >= 700 ? '720p' : x.h ? 'SD' : '', x.hdr ? 'HDR' : ''].filter(Boolean).map((t) => `<i>${t}</i>`).join('');
  function paintR() {
    if (!R || !R.isConnected || (P && !P.small)) return; const x = sel = sel && thing(sel.id);
    if (!x) { putR(`<div class="st-none vd-none">${ic('film')}<b>${lib.items.length ? 'Choose something to watch' : 'The film plays here'}</b><p>${lib.items.length ? 'A cover opens its story, seasons and episodes. The round button on it plays it.' : 'Films, series and your own videos from this PC.'}</p>${lib.kodi ? '<button class="chip" data-do="openkodi">Open Kodi itself</button>' : ''}</div>`); return; }
    if (x.kind === 'set') return paintSet(x); const show = x.kind === 'show', n = show ? upNext(x.id) || eps[x.id][0] : x, inSet = setOf[x.id], all = show ? eps[x.id] : [], seasons = [...new Set(all.map((e) => e.season))]; if (show && !seasons.includes(season)) season = n.season;
    const list = all.filter((e) => e.season === season), going = n.pos > 20, one = show ? null : x, from = (x.web && x.web !== '-' ? x.web : '');
    putR(`<div class="vd-info"><div class="vd-fan" style="--h:${hue(x.title)}">${pic('fan', x)}</div><div class="vd-head"><div class="vd-pic" style="--h:${hue(x.title)}">${x.poster ? pic('poster', x) : `<span class="vd-ph">${esc(x.title)}</span>${pic('shot', x)}`}</div>
      <div class="vd-what"><h3>${esc(x.title)}</h3><p class="vd-meta">${[x.year || '', show ? `${many(seasons.length, 'season')}, ${many(x.n, 'episode')}` : long(x.dur), x.rate ? `★ ${x.rate.toFixed(1)}` : ''].filter(Boolean).map(esc).join(' · ')} ${one ? quality(one) : ''}</p>${(x.genres || []).length ? `<p class="vd-meta">${esc(x.genres.join(', '))}</p>` : ''}${inSet ? `<p class="vd-meta"><button class="chip vd-inset" data-id="${esc(inSet)}">Part of ${esc(sets[inSet].name)}</button></p>` : ''}
      <div class="vd-acts"><button class="gold-btn" data-play="${esc(n.id)}">${ic('play')}${going ? `Go on${show ? ' · ' + epNo(n) : ''} at ${time(n.pos)}` : show ? `Play ${epNo(n)}` : 'Play'}</button>${going ? `<button class="chip" data-start="${esc(n.id)}">From the start</button>` : ''}<button class="chip" data-mark="${x.done ? 'unseen' : 'seen'}">${x.done ? 'Seen ✓' : 'Mark as seen'}</button><button class="mu-b" data-do="more" title="More" aria-label="More">${'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.500" cy="12" r="1.700" class="f"/><circle cx="12" cy="12" r="1.700" class="f"/><circle cx="18.500" cy="12" r="1.700" class="f"/></svg>'}</button></div></div></div>
      <div class="vd-more">${x.plot ? `<p class="vd-plot">${esc(x.plot)}${from ? ` <small>From ${esc(from)}</small>` : ''}</p>` : ''}${show ? `<div class="vd-auto">${sw('next', 'Play the next episode by itself', 'After an episode the next one starts after ten seconds')}</div>${seasons.length > 1 ? `<div class="vd-seasons">${seasons.map((s) => `<button class="chip ${s === season ? 'on' : ''}" data-season="${s}">${s ? 'Season ' + s : 'Extras'}</button>`).join('')}</div>` : ''}
        <div class="vd-eps">${list.map((e) => `<div class="vd-ep ${e.id === n.id ? 'on' : ''}" data-ep="${esc(e.id)}" tabindex="0" role="button" title="Play"><div class="vd-pic" style="--h:${hue(e.title + e.ep)}">${pic('shot', e)}<i class="vd-epgo">${ic('play')}</i>${e.pos && e.dur ? `<u style="width:${e.pos / e.dur * 100}%"></u>` : ''}</div><span><b>${e.ep}. ${esc(e.title || 'Episode ' + e.ep)}</b><small>${long(e.dur)}${e.plot ? ' · ' + esc(e.plot) : ''}</small></span>${e.done ? ic('tick') : ''}</div>`).join('')}</div>` : ''}</div></div><p class="mu-msg vd-msg" hidden role="status"></p>`);
  }
  function paintSet(x) {
    const l = members(x), n = l.find((f) => f.pos > 20) || l.find((f) => !f.done) || l[0], f = x.face;
    putR(`<div class="vd-info"><div class="vd-fan" style="--h:${hue(x.title)}">${pic('fan', l.find((i) => i.fan) || f)}</div><div class="vd-head"><div class="vd-pic" style="--h:${hue(x.title)}">${f.poster ? pic('poster', f) : `<span class="vd-ph">${esc(x.title)}</span>${pic('shot', f)}`}</div>
      <div class="vd-what"><h3>${esc(x.title)}</h3><p class="vd-meta">${[x.year ? (x.last && x.last !== x.year ? `${x.year} to ${x.last}` : x.year) : '', many(x.n, 'film'), long(x.dur), x.rate ? `★ ${x.rate.toFixed(1)}` : ''].filter(Boolean).map(esc).join(' · ')}</p>${x.genres.length ? `<p class="vd-meta">${esc(x.genres.join(', '))}</p>` : ''}
      <div class="vd-acts"><button class="gold-btn" data-play="${esc(n.id)}">${ic('play')}${n.pos > 20 ? `Go on at ${time(n.pos)}` : n === l[0] ? 'Play the first' : 'Play the next one'}</button><button class="chip" data-mark="${x.done ? 'unseen' : 'seen'}">${x.done ? 'Seen ✓' : 'Mark as seen'}</button><button class="chip" data-do="unset" title="Show these films one by one again">Not a set</button></div></div></div>
      <div class="vd-more"><div class="vd-auto">${sw('nextSet', 'Play the next film by itself', 'After a film the next one of the set starts after ten seconds')}</div><div class="vd-eps">${l.map((e) => `<div class="vd-ep ${e === n ? 'on' : ''}" data-ep="${esc(e.id)}" tabindex="0" role="button" aria-label="Play ${esc(e.title)}" title="Play"><div class="vd-pic" style="--h:${hue(e.title)}">${pic('shot', e)}<i class="vd-epgo">${ic('play')}</i>${e.pos && e.dur ? `<u style="width:${e.pos / e.dur * 100}%"></u>` : ''}</div><span><b>${esc(e.title)}</b><small>${[e.year || '', long(e.dur)].filter(Boolean).join(' · ')}${e.plot ? ' · ' + esc(e.plot) : ''}</small></span>${e.done ? ic('tick') : ''}<button class="mu-b" data-id="${esc(e.id)}" title="About this film" aria-label="About ${esc(e.title)}">${ic('film')}</button></div>`).join('')}</div></div></div><p class="mu-msg vd-msg" hidden role="status"></p>`);
  }
  const choose = (id, now) => { const x = by[id], k = x && x.kind === 'ep' ? x.show : id; if (x && x.kind === 'ep') season = x.season; sel = thing(k); if (P && !now) { mark(); return P.shrink(true); } mark(); paintR(); };
  /// what you picked; a film that is playing stays, small in the corner
  function putR(html) { if (!P) { R.innerHTML = html; return; } for (const c of [...R.children]) if (c !== P.box) c.remove(); R.insertAdjacentHTML('afterbegin', html); }
  async function refresh(fresh) { try { take(await A.state(!!fresh)); if (lib.busy && !scan && first) scan = null; first = false; paintL(); if (!P || P.small) paintR(); } catch (e) { fail(e); } }

  /* ---------- small menus ---------- */
  let pop = null; const shut = () => { if (pop) { pop.remove(); pop = null; } };
  function menu(at, html, pick) {
    shut(); pop = document.createElement('div'); pop.className = 'mu-pop vd-pop'; pop.innerHTML = html; (document.fullscreenElement || document.body).append(pop); const r = at.getBoundingClientRect(), b = pop.getBoundingClientRect();
    pop.style.left = clamp(r.right - b.width, 8, innerWidth - b.width - 8) + 'px'; pop.style.top = (r.bottom + b.height + 8 < innerHeight ? r.bottom + 5 : Math.max(8, r.top - b.height - 5)) + 'px';
    pop.addEventListener('click', (e) => { const t = e.target.closest('[data-v]'); if (t) { const stay = pick(t.dataset.v, t); if (!stay) shut(); } }); pop.addEventListener('change', (e) => { const t = e.target.closest('[data-c]'); if (t) pick(t.dataset.c, t); });
  }
  document.addEventListener('pointerdown', (e) => { if (pop && !pop.contains(e.target)) shut(); }, true);
  const it = (v, t, on, sub) => `<button role="menuitem" data-v="${esc(v)}" class="${on ? 'on' : ''}"><span>${on ? '✓ ' : ''}${t}${sub ? `<small>${sub}</small>` : ''}</span></button>`, head = (t) => `<b class="vd-ph2">${t}</b>`;
  function lookMenu(at) {
    menu(at, head('Look') + Object.entries(LOOKS).map(([k, [t, s]]) => it('l:' + k, t, O.look === k, s)).join('') + head('Colours') + `<div class="vd-skins">${Object.entries(SKINS).map(([k, [t, a, b]]) => `<button data-v="s:${k}" class="${O.skin === k ? 'on' : ''}" title="${t}"><i style="background:linear-gradient(135deg,${a} 55%,${b} 56%)"></i>${t}</button>`).join('')}</div>` + head('When one ends') + Object.values(NEXT).map(([k, t]) => it('n:' + k, t, O[k])).join(''),
      (v) => { const [a, b] = v.split(':'); if (a === 'n') { O[b] = !O[b]; if (!P || P.small) paintR(); } else O[{ l: 'look', s: 'skin' }[a]] = b; keepO(); paintL(); lookMenu(L.querySelector('[data-do="look"]')); return true; });
  }
  function addMenu(at) {
    const miss = [...films().filter((f) => !f.poster || !f.plot), ...shows().filter((s) => !s.poster || !s.plot)].length;
    menu(at, (lib.folders.length ? head('Your folders') + lib.folders.map((f) => { const n = [f.ok ? '' : 'Not plugged in now', f.sets ? 'Film sets together' : '', (f.skip || []).length ? many(f.skip.length, 'folder') + ' left out' : ''].filter(Boolean).join(' · '); return `<div class="vd-fold"><span title="${esc(f.path)}">${esc(f.path)}${n ? `<small>${n}</small>` : ''}</span><button data-v="e:${esc(f.path)}" title="Folders to leave out, and film sets" aria-label="Choices for this folder">${ic('gear')}</button><button data-v="x:${esc(f.path)}" title="Take it out of the library (the files stay)" aria-label="Take out">×</button></div>`; }).join('') : '') + it('folder', 'Add a folder…') + it('files', 'Add single videos…') + (lib.sources ? it('kodi', 'Add Kodi’s folders', false, 'The video folders your Kodi uses') : '')
      + (lib.items.length ? head('Covers and stories') + it('web', 'Find them online', false, `${miss ? many(miss, 'title') + ' without. ' : ''}Sends only the names to TVmaze and Wikipedia`) : '')
      + (lib.folders.length || lib.items.length ? head('The library') + it('again', 'Look for new videos', false, 'Only what is new or gone') + it('rescan', 'Rescan the library', false, 'Reads every file, cover and Kodi file again') + it('clear', Date.now() - sure < 5000 ? 'Sure? Clear it all' : 'Clear the entire library', false, 'Folders, covers and what you have seen. Your files stay') : ''),
      (v) => {
        if (v.startsWith('x:')) { A.unfolder(v.slice(2)).then((s) => { take(s); paintL(); paintR(); addMenu(L.querySelector('[data-do="add"]')); }).catch(fail); return true; }
        if (v.startsWith('e:')) { const f = lib.folders.find((x) => x.path === v.slice(2)); if (f) ask([f], false); return; }
        if (v === 'clear') { if (Date.now() - sure > 5000) { sure = Date.now(); addMenu(at); return true; } sure = 0; A.clear().then((s) => { sel = null; scan = web = null; O.noset = []; keepO(); take(s); paintL(false); paintR(); say('The library is empty. Your files are where they were.'); }).catch(fail); return; }
        act(v);
      });
  }
  let sure = 0;
  /* ---------- how a folder comes into the library: film sets, and folders that stay out ---------- */
  function ask(list, fresh) {
    shut(); const l = list.map((f) => ({ path: f.path, sets: fresh ? !!O.sets : !!f.sets, skip: [...(f.skip || [])], out: fresh ? false : (f.skip || []).length > 0 })), d = document.createElement('div'); d.className = 'vd-ask';
    const draw = (msg) => { d.innerHTML = `<div class="vd-askbox" role="dialog" aria-modal="true" aria-label="${fresh ? 'New in the library' : 'Choices for this folder'}"><h3>${fresh ? (l.length > 1 ? `${l.length} new folders` : 'New folder') : 'This folder'}</h3><div class="vd-asks">${l.map((f, i) => `<section data-i="${i}"><b class="vd-askp" title="${esc(f.path)}">${esc(f.path)}</b>
        <label class="st-opt"><span><b>Group film sets</b><small>Films that belong together stand as one on the shelf, in the order they were made</small></span><span class="sw ${f.sets ? 'on' : ''}"><input type="checkbox" data-a="sets" ${f.sets ? 'checked' : ''}><i></i></span></label>
        <label class="st-opt"><span><b>Leave folders out</b><small>The library never looks in the ones you choose</small></span><span class="sw ${f.out ? 'on' : ''}"><input type="checkbox" data-a="out" ${f.out ? 'checked' : ''}><i></i></span></label>
        ${f.out ? `<div class="vd-skips">${f.skip.map((s, n) => `<span title="${esc(s)}">${esc(s.slice(f.path.replace(/\\$/, '').length + 1) || s)}<button data-a="un" data-n="${n}" title="Look in it again" aria-label="Look in it again">×</button></span>`).join('')}<button class="chip" data-a="pick">Choose folders…</button></div>` : ''}</section>`).join('')}</div><p class="mu-msg bad" ${msg ? '' : 'hidden'} role="alert">${esc(msg || '')}</p><div class="vd-askend"><button class="chip" data-a="no">Cancel</button><button class="gold-btn sm" data-a="yes">${fresh ? 'Add to the library' : 'Save'}</button></div></div>`; };
    const end = () => { d.remove(); document.removeEventListener('keydown', esc2, true); }, esc2 = (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(); } };
    const read = (e) => { const t = e.target.closest('[data-a]'), s = t && t.closest('[data-i]'); return [t && t.dataset.a, s && l[+s.dataset.i], t]; };
    d.addEventListener('change', (e) => { const [k, f, t] = read(e); if (k === 'sets' || k === 'out') { f[k] = t.checked; draw(); } });
    d.addEventListener('click', async (e) => {
      if (e.target === d) return end(); const [k, f, t] = read(e); if (!k || k === 'sets' || k === 'out') return;
      try {
        if (k === 'un') { f.skip.splice(+t.dataset.n, 1); draw(); } else if (k === 'pick') { for (const p of await A.pick(f.path)) if (!f.skip.includes(p)) f.skip.push(p); draw(); }
        else if (k === 'no') end(); else if (k === 'yes') { if (fresh) { O.sets = l[0].sets; keepO(); } let s; for (const f of l) s = await A.folder(f.path, { sets: f.sets, skip: f.out ? f.skip : [] }); end(); take(s); paintL(); if (!P || P.small) paintR(); }
      } catch (x) { draw(errT(x)); }
    });
    draw(); (big || document.body).append(d); document.addEventListener('keydown', esc2, true); d.querySelector('[data-a="yes"]').focus();
  }
  function moreMenu(at) {
    const x = sel; if (!x) return; const ids = members(x).map((e) => e.id);
    menu(at, it('show', 'Show in its folder') + it('hide', 'Take out of the library', false, 'The file stays on the disk') + (x.kind === 'show' ? '' : `<p class="vd-file">${esc(`${x.v || '?'} ${x.w || '?'}×${x.h || '?'} · ${x.a || 'no sound'} · ${size(x.size)}`)}</p>`), (v) => { A.do(v === 'show' ? ids.slice(0, 1) : ids, v).then(() => { if (v === 'hide') { sel = null; refresh(); } }).catch(fail); });
  }
  async function act(k, at) {
    if (k === 'look') return pop ? shut() : lookMenu(at); if (k === 'add') return pop ? shut() : addMenu(at); if (k === 'more') return moreMenu(at); if (k === 'big') return big ? small() : grow();
    try {
      if (k === 'folder') { const l = await A.pick(); if (l.length) ask(l.map((path) => ({ path })), true); else if (!live || lib.folders.length) say('No new folder was chosen'); return; }
      if (k === 'turn') { const o = sortOf(O.tab); o.down = !o.down; O.sorts[O.tab] = o; keepO(); return paintL(false); }
      if (k === 'unset') { O.noset.push(sel.id.slice(4)); keepO(); const f = sets[sel.id].l[0].id; group(); choose(f); paintL(); return; }
      if (k === 'rescan') { await A.rescan(true); say('Reading every video again…'); return; }
      if (k === 'files' || k === 'kodi') { const n = await A.add(k); if (n) refresh(); else if (k === 'kodi') say('Kodi’s folders are in the library already'); }
      else if (k === 'again') { await refresh(true); say('Looking for new videos…'); } else if (k === 'openkodi') await A.kodi();
      else if (k === 'web') { web = { done: 0, all: 1 }; paintL(); await A.webAgain(); const n = await A.web(); web = null; await refresh(); say(n ? `Found ${many(n, 'title')}` : 'Nothing new was found'); } else if (k === 'webstop') await A.web(true);
    } catch (e) { web = null; paintL(); fail(e); }
  }

  /* ---------- big screen: the library and what you picked, over the whole book ---------- */
  function place() { if (!big) return; if (document.fullscreenElement === big) { big.style.cssText = `--split:${O.split}`; return; } const r = (document.querySelector('.book') || document.body).getBoundingClientRect(); big.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;--split:${O.split}`; }
  function grow() { if (big || !L) return; if (P) P.on = !P.v.paused; big = document.createElement('div'); big.className = 'vd-big'; big.dataset.skin = O.skin; const bar = document.createElement('div'); bar.className = 'vd-split'; bar.tabIndex = 0; bar.setAttribute('role', 'separator'); bar.setAttribute('aria-orientation', 'horizontal'); bar.setAttribute('aria-label', 'Room for what you picked and for the shelves'); bar.title = 'Drag: more room for the episodes, or for the shelves (double-click: as it was)'; big.append(R, bar, L); splitter(bar); document.body.append(big); place(); big.classList.toggle('plays', !!P && !P.small); if (P && P.small && P.on) P.v.play().catch(() => {}); if (!sel && !P) { const x = going()[0] || films()[0] || shows()[0]; if (x) choose(x.id); } paintL(); const c = L.querySelector('.vd-card, .vd-line'); if (c && !P) c.focus({ preventScroll: true }); }
  const split = (v) => { O.split = clamp(Math.round(v * 10) / 10, 18, 82); if (big) big.style.setProperty('--split', O.split); const b = big && big.querySelector('.vd-split'); if (b) { b.setAttribute('aria-valuenow', Math.round(O.split)); b.setAttribute('aria-valuemin', 18); b.setAttribute('aria-valuemax', 82); } };
  function splitter(b) {
    let drag = null; split(O.split || 46);
    b.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); drag = { y: e.clientY, at: O.split }; b.setPointerCapture(e.pointerId); b.classList.add('on'); });
    b.addEventListener('pointermove', (e) => { if (drag) split(drag.at + (e.clientY - drag.y) / Math.max(1, L.offsetHeight + R.offsetHeight + 14) * 100); });
    const end = () => { if (drag) { drag = null; b.classList.remove('on'); keepO(); } }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
    b.addEventListener('dblclick', () => { split(46); keepO(); }); b.addEventListener('keydown', (e) => { const d = { ArrowUp: -4, ArrowDown: 4 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); split(O.split + d); keepO(); } });
  }
  function small() { if (!big) return; if (document.fullscreenElement === big) document.exitFullscreen().catch(() => {}); lp.append(L); rp.append(R); big.remove(); big = null; paintL(); if (!P || P.small) paintR(); }
  addEventListener('resize', place); document.addEventListener('fullscreenchange', () => { place(); if (P) P.ui(); });

  /* =================== the player =================== */
  let P = null;
  const can = (() => { const T = { h264: 'avc1.640033', hevc: 'hvc1.1.6.L153.B0', hevc10: 'hvc1.2.4.L153.B0', av1: 'av01.0.12M.08', vp9: 'vp09.00.51.08' }; const M = window.MediaSource; return { T, list: () => (M ? Object.keys(T).filter((k) => M.isTypeSupported(`video/mp4; codecs="${T[k]}"`)) : []) }; })();
  /// the film comes from ffmpeg piece by piece; a jump to somewhere else starts it there
  function stream(v, x, audio, onErr) {
    const ms = new MediaSource(), url = URL.createObjectURL(ms); let sb = null, n = 0, dead = false, trip = 0, over = false, at0 = 0;
    const ready = (b) => new Promise((ok, no) => { if (!b.updating) return ok(); b.addEventListener('updateend', ok, { once: true }); b.addEventListener('error', () => no(new Error('The picture could not be read')), { once: true }); });
    const ahead = () => { const t = v.currentTime; for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= t + .6 && v.buffered.end(i) > t) return v.buffered.end(i) - t; return 0; };
    const wait = (t) => new Promise((r) => setTimeout(r, t));
    async function run(at) {
      const me = ++trip; over = false; at0 = at;
      try {
        const o = await A.open(x.id, at, audio, can.list()); if (dead || me !== trip) return; n = o.n;
        if (!sb) { const k = o.copy ? (x.v === 'hevc' && x.pix.includes('10') ? 'hevc10' : x.v) : 'h264'; sb = ms.addSourceBuffer(`video/mp4; codecs="${can.T[k]}${x.a ? ', mp4a.40.2' : ''}"`); }
        else { if (ms.readyState === 'open') sb.abort(); await ready(sb); if (sb.buffered.length) { sb.remove(0, Infinity); await ready(sb); } }
        while (!dead && me === trip) {
          if (ahead() > 40) { await wait(250); const old = v.currentTime - 60; if (sb.buffered.length && sb.buffered.start(0) < old - 30) { sb.remove(0, old); await ready(sb); } continue; }
          const r = await fetch(A.url('stream', n)), b = r.ok ? await r.arrayBuffer() : null; if (dead || me !== trip) return;
          if (!b || !b.byteLength) { if (!sb.buffered.length) throw new Error('This video can’t be played'); over = true; if (ms.readyState === 'open' && sb.buffered.end(sb.buffered.length - 1) > ms.duration - 5) ms.endOfStream(); return; }
          for (;;) { try { sb.appendBuffer(b); await ready(sb); break; } catch (e) { if (e.name !== 'QuotaExceededError' || dead || me !== trip) throw e; const old = Math.max(0, v.currentTime - 8); if (sb.buffered.length && sb.buffered.start(0) < old) { sb.remove(0, old); await ready(sb); } else await wait(400); } }
          if (dead || me !== trip) return;
          // the picture may begin a little after the spot: step onto it
          if (v.buffered.length && !ahead()) { const s = v.buffered.start(0); if (s > v.currentTime && s - v.currentTime < 12) v.currentTime = s + .02; }
        }
      } catch (e) { if (!dead && me === trip) onErr(e); }
    }
    let wake = 0; const seeking = () => { clearTimeout(wake); wake = setTimeout(() => { if (dead || ahead() > .2 || (over && v.currentTime > ms.duration - 1)) return; if (Math.abs(v.currentTime - at0) < .5 && !over) return; run(v.currentTime); }, 180); };
    return { start(at) { v.src = url; ms.addEventListener('sourceopen', () => { ms.duration = x.dur || 36000; v.currentTime = at; run(at); v.addEventListener('seeking', seeking); }, { once: true }); }, end() { dead = true; trip++; clearTimeout(wake); v.removeEventListener('seeking', seeking); URL.revokeObjectURL(url); A.shut().catch(() => {}); } };
  }
  /// SRT or WebVTT → [from, to, text]
  function cues(t) {
    const sec = (s) => { const p = s.replace(',', '.').split(':').map(Number); return p.reduce((a, b) => a * 60 + b, 0); }, out = [];
    for (const b of String(t).replace(/\r/g, '').split(/\n\n+/)) { const l = b.split('\n'), i = l.findIndex((x) => x.includes('-->')); if (i < 0) continue; const m = /([\d:.,]+)\s*-->\s*([\d:.,]+)/.exec(l[i]); if (!m) continue; const text = l.slice(i + 1).join('\n').replace(/\{\\[^}]*\}/g, '').trim(); if (text) out.push([sec(m[1]), sec(m[2]), esc(text.replace(/<(?!\/?[ibu]>)[^>]*>/g, '')).replace(/&lt;(\/?[ibu])&gt;/g, '<$1>').replace(/\n/g, '<br>')]); }
    return out.filter((c) => c[1] > c[0]).sort((a, b) => a[0] - b[0]);
  }
  const LANG = (() => { const two = { eng: 'en', nor: 'no', nob: 'nb', nno: 'nn', swe: 'sv', dan: 'da', fin: 'fi', ger: 'de', deu: 'de', fre: 'fr', fra: 'fr', spa: 'es', ita: 'it', por: 'pt', dut: 'nl', nld: 'nl', pol: 'pl', rus: 'ru', jpn: 'ja', chi: 'zh', zho: 'zh', kor: 'ko', ara: 'ar', tur: 'tr', ice: 'is', isl: 'is', cze: 'cs', ces: 'cs', hun: 'hu', gre: 'el', ell: 'el', heb: 'he', hin: 'hi', ukr: 'uk', rum: 'ro', ron: 'ro' }, d = new Intl.DisplayNames(['en'], { type: 'language' }); return (l) => { try { return l ? d.of(two[l] || l) : ''; } catch { return l; } }; })();

  async function play(id, fresh) {
    let x = by[id]; if (!x) { const g = sets[id] && sets[id].l, n = g ? g.find((f) => f.pos > 20) || g.find((f) => !f.done) || g[0] : eps[id] && (upNext(id) || eps[id][0]); if (!n) return; x = n; }
    if (P) P.end(true); shut(); choose(x.id, true); if (window.TwbMu) { try { window.TwbMu.pause(); } catch {} }
    const list = x.kind === 'ep' ? eps[x.show] : setOf[x.id] ? sets[setOf[x.id]].l : x.kind === 'clip' ? sorted(clips(), 'clips') : null, nextEp = list ? list[list.indexOf(x) + 1] : null, auto = x.kind === 'ep' ? 'next' : x.kind === 'clip' ? 'nextClip' : 'nextSet', nextName = nextEp ? (x.kind === 'ep' ? epNo(nextEp) + (nextEp.title ? ' · ' + nextEp.title : '') : nextEp.title) : '', what = { ep: 'episode', clip: 'video', film: 'film' }[x.kind], name = x.kind === 'ep' ? `${named(x)} · ${epNo(x)}${x.title ? ' · ' + x.title : ''}` : x.title;
    R.innerHTML = `<div class="vd-player" tabindex="0"><video></video><div class="vd-sub" style="--s:${O.subSize}"></div><div class="vd-wait"><i></i></div><div class="vd-note" hidden></div><div class="vd-nextup" hidden></div>
      <div class="vd-ctop"><button class="mu-b" data-p="end" title="Back (Esc)" aria-label="Back">${ic('back')}</button><b>${esc(name)}</b></div>
      <div class="vd-ctl"><div class="vd-time"><span class="vd-now">0:00</span><div class="vd-seek" role="slider" aria-label="Where you are" aria-valuemin="0" aria-valuemax="${Math.round(x.dur)}" aria-valuenow="0"><u></u><i></i><div class="vd-peek" hidden><img alt=""><span></span></div></div><span class="vd-len">${time(x.dur)}</span></div>
        <div class="vd-btns"><button class="mu-b" data-p="b10" title="10 seconds back (←)" aria-label="10 seconds back">${ic('b10')}</button><button class="mu-b main" data-p="toggle" title="Play or pause (Space)" aria-label="Play or pause">${ic('play')}</button><button class="mu-b" data-p="f10" title="10 seconds on (→)" aria-label="10 seconds on">${ic('f10')}</button>${nextEp ? `<button class="mu-b" data-p="next" title="Next: ${esc(nextName)} (N)" aria-label="Next ${what}">${ic('next')}</button><button class="vd-auton" data-p="auto" aria-pressed="false">Auto</button>` : ''}
        <button class="mu-b" data-p="mute" title="Sound on or off (M)" aria-label="Sound">${ic('vol')}</button><input type="range" class="mu-vol" min="0" max="1" step=".01" value="${O.vol}" aria-label="Volume"><span class="mu-gap"></span>
        <button class="mu-b" data-p="subs" title="Subtitles (C)" aria-label="Subtitles">${ic('cc')}</button><button class="mu-b" data-p="audio" title="Sound track" aria-label="Sound track">${ic('ear')}</button><button class="mu-b" data-p="rate" title="Speed" aria-label="Speed">${ic('fast')}</button><button class="mu-b vd-wide" data-p="wide" title="Over both pages (W)" aria-label="Over both pages">${ic('wide')}</button><button class="mu-b" data-p="full" title="Full screen (F)" aria-label="Full screen">${ic('big')}</button></div></div></div>`;
    if (big) big.classList.add('plays');
    const box = R.querySelector('.vd-player'), v = box.querySelector('video'), $ = (q) => box.querySelector(q), wasBig = !!big;
    let eng = null, info = { audio: [], subs: [], files: [] }, track = 0, subs = [], subId = '', delay = 0, hideT = 0, saveT = 0, direct = false, over = false, count = 0, peekT = 0, dragging = false, tried = false;
    const dur = () => x.dur || (isFinite(v.duration) ? v.duration : 0), at = () => v.currentTime;
    const note = (t, bad) => { const e = $('.vd-note'); clearTimeout(note.t); e.textContent = t; e.hidden = !t; e.classList.toggle('bad', !!bad); if (t) note.t = setTimeout(() => note(''), bad ? 9000 : 2200); };
    const store = (now) => { const t = at(); if (!dur() || over || t < 1) return; x.pos = t; x.at = Date.now(); A.seen(x.id, t, dur()); if (now) A.keep().catch(() => {}); };
    const wake = () => { box.classList.add('live'); clearTimeout(hideT); hideT = setTimeout(() => { if (!v.paused && !pop && !dragging) box.classList.remove('live'); }, 2800); };
    const ui = () => { const b = $('[data-p="toggle"]'); b.innerHTML = ic(v.paused ? 'play' : 'pause'); $('[data-p="mute"]').innerHTML = ic(O.mute || !O.vol ? 'mute' : 'vol'); $('.mu-vol').style.setProperty('--v', O.vol * 100 + '%'); const f = $('[data-p="full"]'); f.innerHTML = ic(document.fullscreenElement ? 'small' : 'big'); $('.vd-wide').classList.toggle('on', !!big); $('[data-p="subs"]').classList.toggle('on', !!subId); $('[data-p="rate"]').classList.toggle('on', O.rate !== 1); const a = $('[data-p="auto"]'); if (a) { a.classList.toggle('on', !!O[auto]); a.setAttribute('aria-pressed', !!O[auto]); a.title = O[auto] ? `The next ${what} plays by itself: on` : `The next ${what} plays by itself: off`; } };
    const clock = () => { const d = dur() || 1, t = at(); if (!dragging) { $('.vd-seek > i').style.width = t / d * 100 + '%'; $('.vd-now').textContent = time(t); } $('.vd-seek').setAttribute('aria-valuenow', Math.round(t)); let b = 0; for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= t + 1) b = Math.max(b, v.buffered.end(i)); $('.vd-seek > u').style.width = clamp(b / d * 100, 0, 100) + '%'; };
    const words = () => { const t = at() - delay, h = subs.filter((c) => c[0] <= t && c[1] > t).map((c) => c[2]).join('<br>'), e = $('.vd-sub'); if (e.dataset.h !== h) { e.dataset.h = h; e.innerHTML = h ? `<span>${h}</span>` : ''; } };
    const seek = (t) => { t = clamp(t, 0, Math.max(0, dur() - .5)); v.currentTime = t; $('.vd-nextup').hidden = true; clearInterval(count); clock(); wake(); };
    const go = () => v.play().catch((e) => { if (e.name === 'NotAllowedError') ui(); });
    function begin(t, forced) {
      if (eng) eng.end(); eng = null; $('.vd-wait').hidden = false;
      const plain = ['mp4', 'm4v', 'mov', 'webm'].includes(x.ext) && !track && !forced && (['h264', 'vp8', 'vp9', 'av1'].includes(x.v) && !/10|12|422|444/.test(x.pix || '')) && ['aac', 'mp3', 'opus', 'vorbis', 'flac', ''].includes(x.a);
      direct = plain; if (!live) { $('.vd-wait').hidden = true; return; }
      if (plain) { v.src = A.url('file', x.id); v.currentTime = t; } else { eng = stream(v, x, track, (e) => { $('.vd-wait').hidden = true; note(errT(e), true); }); eng.start(t); }
      v.playbackRate = O.rate; go();
    }
    async function setSub(k) {
      subId = ''; subs = []; words(); if (!k) { O.sub = 'off'; keepO(); return ui(); }
      try { const slow = setTimeout(() => note('Getting the subtitles…'), 600), s = await A.subs(x.id, k); clearTimeout(slow); note(''); if (!s || P !== me) return ui(); subs = cues(s.text); if (!subs.length) throw new Error('There is nothing in those subtitles'); subId = k === 'pick' ? 'pick' : k; const a = k[0] === 't' && info.subs[+k.slice(1)]; O.sub = a ? a.lang || 'on' : 'on'; keepO(); } catch (e) { note(errT(e), true); } ui(); words();
    }
    const subName = (s) => [LANG(s.lang), s.name].filter(Boolean).join(' · ') || `Track ${s.n + 1}`;
    const M = {
      subs: (at) => menu(at, head('Subtitles') + it('', 'Off', !subId) + info.subs.map((s) => (s.text ? it('t' + s.n, esc(subName(s)), subId === 't' + s.n) : `<button disabled><span>${esc(subName(s))}<small>Pictures, not text: these can’t be shown</small></span></button>`)).join('') + info.files.map((f, i) => it('f' + i, esc(f), subId === 'f' + i)).join('') + it('pick', 'Choose a file…') + head('Size') + `<div class="vd-skins">${[[.8, 'Small'], [1, 'Normal'], [1.35, 'Large'], [1.8, 'Huge']].map(([n, t]) => `<button data-v="z${n}" class="${O.subSize === n ? 'on' : ''}">${t}</button>`).join('')}</div>` + head(`Timing ${delay ? (delay > 0 ? '+' : '') + delay.toFixed(1) + ' s' : ''}`) + '<div class="vd-skins"><button data-v="d-">Earlier</button><button data-v="d0">0</button><button data-v="d+">Later</button></div>',
        (k) => { if (k[0] === 'z') { O.subSize = +k.slice(1); keepO(); $('.vd-sub').style.setProperty('--s', O.subSize); M.subs(at); return true; } if (k[0] === 'd') { delay = k === 'd0' ? 0 : Math.round((delay + (k === 'd+' ? .5 : -.5)) * 10) / 10; M.subs(at); words(); return true; } setSub(k); }),
      audio: (at) => menu(at, head('Sound track') + (info.audio.length ? info.audio.map((a) => it(String(a.n), esc([LANG(a.lang), a.name, a.ch].filter(Boolean).join(' · ') || `Track ${a.n + 1}`), track === a.n)).join('') : '<p class="vd-file">This video has one sound track, or none</p>'), (k) => { if (+k !== track) { const t = v.currentTime; track = +k; begin(t); } }),
      rate: (at) => menu(at, head('Speed') + [.5, .75, 1, 1.25, 1.5, 1.75, 2].map((r) => it(String(r), r === 1 ? 'Normal' : r + '×', O.rate === r)).join(''), (k) => { O.rate = +k; v.playbackRate = O.rate; keepO(); ui(); })
    };
    const does = {
      toggle: () => { if (v.paused) go(); else v.pause(); }, b10: () => seek(at() - 10), f10: () => seek(at() + 10), next: () => nextEp && play(nextEp.id), auto: () => { O[auto] = !O[auto]; keepO(); ui(); note(O[auto] ? `The next ${what} plays by itself` : `It stops after this ${what}`); }, end: () => me.end(), mute: () => { O.mute = !O.mute; v.muted = O.mute; keepO(); ui(); }, subs: () => M.subs($('[data-p="subs"]')), audio: () => M.audio($('[data-p="audio"]')), rate: () => M.rate($('[data-p="rate"]')),
      wide: () => { if (me.small) return me.shrink(false); const go = !v.paused; if (big) small(); else grow(); if (go) v.play().catch(() => {}); ui(); box.focus(); }, full: () => { shut(); if (document.fullscreenElement) document.exitFullscreen(); else box.requestFullscreen().catch((e) => note(errT(e), true)); }
    };
    const me = P = { ui, does, seek, at, box, v, small: false, shrink(on) { me.small = on; box.classList.toggle('mini', on); if (big) big.classList.toggle('plays', !on); if (on) paintR(); else { for (const c of [...R.children]) if (c !== box) c.remove(); box.focus({ preventScroll: true }); } }, test: () => ({ direct, subs: subs.length, info, track, at: at(), buffered: v.buffered.length ? [v.buffered.start(0), v.buffered.end(v.buffered.length - 1)] : null, err: v.error && v.error.message }),
      end(swap) { if (P !== me) return; store(true); P = null; clearInterval(saveT); clearInterval(count); clearTimeout(hideT); v.pause(); if (eng) eng.end(); v.removeAttribute('src'); v.load(); shut(); if (big) big.classList.remove('plays'); if (swap) return; if (document.fullscreenElement === box) document.exitFullscreen().catch(() => {}); if (big && !wasBig) small(); refresh(); } };
    v.volume = O.vol; v.muted = O.mute;
    v.addEventListener('play', () => { ui(); wake(); }); v.addEventListener('pause', () => { ui(); box.classList.add('live'); store(); }); v.addEventListener('timeupdate', () => { clock(); words(); }); v.addEventListener('waiting', () => ($('.vd-wait').hidden = false)); v.addEventListener('playing', () => ($('.vd-wait').hidden = true)); v.addEventListener('canplay', () => ($('.vd-wait').hidden = true));
    v.addEventListener('error', () => { if (P !== me || !v.error || !v.getAttribute('src')) return; if (!tried) { tried = true; begin(v.currentTime || x.pos || 0, true); return; } $('.vd-wait').hidden = true; note('This video can’t be played', true); });
    v.addEventListener('ended', () => { A.seen(x.id, dur(), dur()); A.keep().catch(() => {}); x.done = true; x.pos = 0; over = true; if (!nextEp || !O[auto] || me.small) { if (document.fullscreenElement === box) document.exitFullscreen().catch(() => {}); me.end(); return; } let s = 10; const e = $('.vd-nextup'), t = () => { e.innerHTML = `<small>Next ${what} in ${s} s</small><b>${esc(nextName)}</b><div><button class="gold-btn sm" data-p="next">Play now</button><button class="chip" data-p="end">Stop here</button></div>`; if (s-- <= 0) { clearInterval(count); play(nextEp.id, x.kind !== 'ep' && nextEp.done); } }; e.hidden = false; t(); count = setInterval(t, 1000); });
    box.addEventListener('pointermove', wake); box.addEventListener('pointerleave', () => { if (!v.paused && !pop) box.classList.remove('live'); });
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); box.focus({ preventScroll: true }); if (b) { e.stopPropagation(); return does[b.dataset.p](); } if (me.small) return me.shrink(false); if (e.target === v || e.target.closest('.vd-sub')) does.toggle(); }); v.addEventListener('dblclick', () => does.full());
    $('.mu-vol').addEventListener('input', (e) => { O.vol = +e.target.value; O.mute = false; v.volume = O.vol; v.muted = false; keepO(); ui(); });
    const bar = $('.vd-seek'), spot = (e) => { const r = bar.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * dur(); };
    bar.addEventListener('pointerdown', (e) => { dragging = true; bar.setPointerCapture(e.pointerId); const t = spot(e); $('.vd-seek > i').style.width = t / dur() * 100 + '%'; });
    bar.addEventListener('pointermove', (e) => { const t = spot(e), p = $('.vd-peek'), r = bar.getBoundingClientRect(); p.hidden = false; p.style.left = clamp(e.clientX - r.left, 62, r.width - 62) + 'px'; p.querySelector('span').textContent = time(t); if (dragging) { $('.vd-seek > i').style.width = t / dur() * 100 + '%'; $('.vd-now').textContent = time(t); } clearTimeout(peekT); if (live) peekT = setTimeout(() => { const im = p.querySelector('img'); im.onload = () => im.classList.add('ok'); im.onerror = () => im.classList.remove('ok'); im.src = `${A.url('frame', x.id)}/${Math.round(t)}`; }, 140); });
    bar.addEventListener('pointerup', (e) => { if (!dragging) return; dragging = false; seek(spot(e)); }); bar.addEventListener('pointercancel', () => (dragging = false)); bar.addEventListener('pointerleave', () => { $('.vd-peek').hidden = true; clearTimeout(peekT); });
    saveT = setInterval(() => { if (!v.paused) store(); words(); }, 5000); wake(); ui(); box.focus({ preventScroll: true });
    try { info = await A.info(x.id); } catch (e) { if (P === me) { $('.vd-wait').hidden = true; note(errT(e), true); } return; }
    if (P !== me) return;
    const first = info.audio.findIndex((a) => a.on); track = first > 0 ? first : 0; begin(!fresh && x.pos > 20 ? x.pos : 0);
    // the subtitles you used last time, or a file that lies beside the film
    if (O.sub !== 'off') { const t = info.subs.findIndex((s) => s.text && (O.sub === 'auto' ? s.name === 'Forced' : s.lang && s.lang === O.sub)); if (t >= 0) setSub('t' + t); else if (info.files.length) setSub('f0'); else if (O.sub === 'on') { const a = info.subs.findIndex((s) => s.text); if (a >= 0) setSub('t' + a); } }
  }

  /* ---------- the keys ---------- */
  function keys(e) {
    if (!L || !L.isConnected || e.ctrlKey || e.altKey || e.metaKey || document.querySelector('.aps-open')) return; const t = e.target, inp = t.matches('input[type=text], textarea, select');
    if (e.key === 'Escape') { if (pop) return shut(); if (P && !P.small) { if (!document.fullscreenElement) P.does.end(); } else if (big && !document.fullscreenElement) small(); else if (inp && filter) { filter = ''; paintL(false); } return; }
    if (inp) { if (e.key === 'ArrowDown') { const c = L.querySelector('.vd-card, .vd-line'); if (c) { e.preventDefault(); c.focus(); } } return; }
    if (P && !(P.small && !P.box.contains(t))) {
      const vol = (d) => { O.vol = clamp(Math.round((O.vol + d) * 20) / 20, 0, 1); O.mute = false; P.v.volume = O.vol; P.v.muted = false; P.box.querySelector('.mu-vol').value = O.vol; keepO(); P.ui(); };
      const K = { ' ': 'toggle', k: 'toggle', m: 'mute', f: 'full', w: 'wide', n: 'next', c: 'subs' }, f = K[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (e.key === ' ' && t.matches('button') && P.box.contains(t)) return;
      if (f) P.does[f](); else if (e.key === 'ArrowLeft') P.seek(P.at() - 10); else if (e.key === 'ArrowRight') P.seek(P.at() + 10); else if (e.key === 'ArrowUp') vol(.05); else if (e.key === 'ArrowDown') vol(-.05); else return; e.preventDefault(); e.stopPropagation(); return;
    }
    if (t.matches('button, select, input')) return; const c = t.closest && t.closest('.vd-card, .vd-line, .vd-ep'); if (!c) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (c.dataset.ep) play(c.dataset.ep); else { clearTimeout(keys.t); choose(c.dataset.id); const b = R.querySelector('.vd-acts [data-play]'); if (b && e.key === 'Enter') b.focus({ preventScroll: true }); } return; }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation();
    const a = c.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, bd = 1e9;
    for (const o of (c.closest('.vd-l') || R).querySelectorAll('.vd-card, .vd-line, .vd-ep')) { if (o === c) continue; const r = o.getBoundingClientRect(), dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay; if (d[0] ? dx * d[0] < 4 || Math.abs(dy) > a.height * .5 : dy * d[1] < a.height * .4) continue; const q = Math.abs(dx) * (d[0] ? 1 : .6) + Math.abs(dy) * (d[1] ? 1 : 3); if (q < bd) { bd = q; best = o; } }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); if (best.dataset.id) { clearTimeout(keys.t); keys.t = setTimeout(() => choose(best.dataset.id), 140); } }
  }

  /* ---------- the pages ---------- */
  function wire() {
    const main = (e) => {
      const p = e.target.closest('[data-play]'); if (p) { e.stopPropagation(); return play(p.dataset.play); } const s = e.target.closest('[data-start]'); if (s) return play(s.dataset.start, true);
      const t = e.target.closest('[data-tab]'); if (t) { O.tab = t.dataset.tab; filter = ''; shownN = 90; keepO(); return paintL(false); } const d = e.target.closest('[data-do]'); if (d) return act(d.dataset.do, d);
      const m = e.target.closest('[data-mark]'); if (m) { const x = sel, ids = members(x).map((i) => i.id); return A.do(ids, m.dataset.mark).then(() => { ids.forEach((i) => { by[i].done = m.dataset.mark === 'seen'; by[i].pos = 0; }); return refresh(); }).catch(fail); }
      const q = e.target.closest('[data-season]'); if (q) { season = +q.dataset.season; return paintR(); } const c = e.target.closest('[data-id]'), ep = e.target.closest('[data-ep]'); if (ep && !(c && ep.contains(c))) return play(ep.dataset.ep); if (c) choose(c.dataset.id);
    };
    L.addEventListener('click', main); R.addEventListener('click', main);
    for (const s of [L, R]) s.addEventListener('change', (e) => { const k = e.target.dataset.sw; if (k) { O[k] = e.target.checked; keepO(); paintL(); if (!P || P.small) paintR(); } else if (e.target.matches('[data-sort]')) { O.sorts[O.tab] = { by: e.target.value, down: false }; keepO(); paintL(false); } });
    L.addEventListener('input', (e) => { if (e.target.matches('.vd-find')) { filter = e.target.value; shownN = 90; paintL(false); } });
    // the wheel moves a shelf sideways only with Shift, so the page itself always scrolls
  }
  window.TwbVideo = {
    left: () => '<div class="mu vd-l"></div>', right: () => '<div class="mu vd-r"></div>',
    mount(l, r, signal) {
      lp = l; rp = r; L = l.querySelector('.vd-l'); R = r.querySelector('.vd-r'); wire(); paintL(); paintR(); refresh(); A.here(true).catch(() => {});
      document.addEventListener('keydown', keys, { capture: true, signal });
      signal.addEventListener('abort', () => { shut(); if (P) { const p = P; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); p.end(true); } if (big) { big.remove(); big = null; } A.here(false).catch(() => {}); L = R = null; });
    },
    test: { shared, sets: () => sets, ask, O, lib: () => lib, P: () => P, play, cues }
  };
  if (live) {
    A.onScan((s) => { scan = s.end ? null : s; if (s.end) refresh(); else if (s.done === 0) paintL(); else { const i = L && L.querySelector('.mu-scan i'); if (i) { i.style.width = s.done / s.all * 100 + '%'; i.nextElementSibling.textContent = `Reading your videos · ${s.done} of ${s.all}`; } if (s.done % 24 === 0) refresh(); } });
    A.onWeb((s) => { if (s.end) { web = null; refresh(); return; } web = s; const i = L && L.querySelectorAll('.mu-scan i'); if (i && i.length) { const k = i[i.length - 1]; k.style.width = s.done / Math.max(1, s.all) * 100 + '%'; k.nextElementSibling.textContent = `Finding covers and stories · ${s.done} of ${s.all}`; } if (s.done % 6 === 0) refresh(); });
    A.onDropped((n) => { refresh(); say(n ? `${many(n, 'addition')} to the library` : 'That is in the library already'); });
  }
})();
