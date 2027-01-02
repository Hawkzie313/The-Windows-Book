/* =========================================================
   THE WINDOWS BOOK — app logic
   ---------------------------------------------------------
   Rename the 11 menus here. Later each one can get its own
   real content (notes, links, tools, etc.).
   ========================================================= */
const MENUS = [
  { name: 'Main',       intro: 'Clock, calendar, events and things to do.', ...window.MenuOne },
  { name: 'PC Monitor', intro: 'Temperatures, usage, memory and drives.', ...window.MenuThree },
  { name: 'Gaming',     intro: 'Your games, hours played and every achievement.', ...window.MenuSix },
  { name: 'Gaming Tools', intro: 'Profit split, dice, armoury, names, DPS, maps, game wikis, mods and game repair.', ...window.MenuFive },
  { name: 'Keybinds',   intro: 'Every shortcut key on your PC — what is taken, what it does, what is free — and your own.', ...window.MenuKeys },
  { name: 'Handy Tools', intro: 'Converters and everyday computing helpers.', ...window.MenuFour },
  { name: 'My files',   intro: 'Your folders and drives, in tabs — copy, move, search and preview.', ...window.MenuFiles },
  { name: 'Software',   intro: 'The book’s own programs: recorder, video editor, coding, photo edit, reader, Writy, Mathy, Torrent and Rainmeter.', ...window.MenuSoftware },
  { name: 'Hardware',   intro: 'Your computers and their parts, the best upgrade for your money, and your dream build.', ...window.MenuHW },
  { name: 'AI',         intro: 'ChatGPT, Copilot, Claude, Gemini and Grok — chat, pictures, music and video.', ...window.MenuAI },
  { name: 'Handy Links', intro: 'Links to the official sites of software — and your own links.', ...window.MenuSeven },
  { name: 'Settings',   intro: 'General PC and Windows settings.', ...window.SettingsPage },
  { name: 'Advanced',   intro: 'Debloat, optimise and clean Windows.', ...window.MenuEight },
  { name: 'Remote',     intro: 'Control another PC, or play your games from the couch.', ...window.MenuRemote },
  { name: 'Media',      intro: 'Your own music and films with a player for each, and Spotify, Netflix, YouTube and the other streaming sites.', ...window.MenuMedia },
  { name: 'SoMe',       intro: 'Facebook, Instagram, X, TikTok, YouTube, Snapchat and Discord, each on its own page in the book.', ...window.MenuSoMe },
  { name: 'Notifications', intro: 'Messages and patch notes.', ...window.MenuNine },
  { name: 'About',      intro: 'The app, the maker and updates.', ...window.MenuTen }
];

// the chapters' order is this list: every chapter's number follows its place, and other code finds a chapter by its name
const PAGES = MENUS;

const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII'];

/* ---------- page content builders ---------- */
function leftPageHTML(i) {
  const m = PAGES[i];
  // a chapter's number follows its place in the book (chapters can be added in between)
  if (m.left) return m.left(i).replace(/(<span class="chap-num">)Chapter [IVXL]+(<\/span>)/, `$1Chapter ${ROMAN[i]}$2`);
  return `
    <div class="chap-num">Chapter ${ROMAN[i]}</div>
    <h2 class="chap-title">${m.name}</h2>
    <svg class="page-div"><use href="#divider"/></svg>
    <div class="big-num">${ROMAN[i]}</div>
    <div class="folio">— ${i * 2 + 1} —</div>`;
}

function rightPageHTML(i) {
  const m = PAGES[i];
  if (m.right) return m.right(i);
  return `
    <p class="drop">${m.intro} Everything that belongs to this menu will live on these pages — the content comes later, once we decide what this chapter should do.</p>
    <div class="card"><h3>Section A</h3><p>Placeholder for a tool, list or feature.</p></div>
    <div class="card"><h3>Section B</h3><p>Placeholder for a tool, list or feature.</p></div>
    <div class="card"><h3>Section C</h3><p>Placeholder for a tool, list or feature.</p></div>
    <div class="folio">— ${i * 2 + 2} —</div>`;
}

/* ---------- elements ---------- */
const $ = (id) => document.getElementById(id);
const book = $('book'), cover = $('cover');
let leftInner = $('leftInner'), rightInner = $('rightInner');
const coverBackInner = $('coverBackInner');
const menuEl = $('menu'), closeBtn = $('closeBook');

let current = -1;   // which menu is open (-1 = book closed)

// each chapter's own colour: a hue, blended with the theme's colour in themes.css
const HUE = { 'Main': 250, 'PC Monitor': 160, 'Gaming': 25, 'Gaming Tools': 300, 'Keybinds': 75, 'Handy Tools': 200, 'My files': 95, 'Software': 340,
    'Hardware': 130, 'AI': 275, 'Handy Links': 220, 'Settings': 50, 'Advanced': 0, 'Remote': 180, 'Media': 322, 'SoMe': 232, 'Notifications': 110, 'About': 315 };

/* ---------- build menu ---------- */
MENUS.forEach((m, i) => {
  const li = document.createElement('li');
  li.dataset.chapter = m.name;   // badges find their chapter by name, not by position
  // each chapter's symbol has its own soft colour (a hue, blended with the theme's colour in themes.css)
  if (HUE[m.name] != null) li.style.setProperty('--ci-hue', HUE[m.name]);
  // the chapter's icon in the theme's own frame (themes.js); the chapter number shows on hover
  const ico = window.TwbThemes ? window.TwbThemes.iconId(m.name) : '';
  li.title = `${m.name} · Chapter ${ROMAN[i]}`;
  // the painted icon (art.js), or the plain line icon when ⚙ Look › Coloured chapter icons is off
  li.innerHTML = `<span class="num">${window.TwbArt && TwbArt.has(m.name) ? TwbArt.chapter(m.name, 'ci-art') : ''}${ico ? `<svg class="ci" aria-hidden="true"><use href="#${ico}"/></svg>` : ROMAN[i]}</span><span class="label">${m.name}</span>`;
  li.addEventListener('click', () => go(i));
  menuEl.appendChild(li);
});

/* ---------- every chapter's title has a look of its own ----------
   its own colour (the chapter's hue, blended with the theme), one of the theme family's typefaces and a finish.
   A typeface you chose yourself in ⚙ Look is kept; then only the colour and finish change. */
const TITLE_FONTS = {
  classic: ['Cinzel Decorative', 'Marcellus', 'Cormorant Unicase', 'Playfair', 'Cinzel', 'DM Serif Display', 'Almendra', 'IM Fell SC', 'Cormorant'],
  tech: ['Orbitron', 'Audiowide', 'Oxanium Bold', 'Michroma', 'Rajdhani', 'Exo 2', 'Syncopate', 'Saira', 'Jura', 'Share Tech Mono'],
  soft: ['Pacifico', 'Comfortaa', 'Dancing Script', 'Playfair', 'Quicksand', 'Great Vibes', 'Josefin Sans', 'Sacramento', 'Nunito'],
  old: ['Almendra', 'MedievalSharp', 'Uncial', 'Pirata One', 'IM Fell SC', 'Grenze', 'Rye', 'Cinzel Decorative', 'Metal Mania']
};
const TITLE_FAMILY = { cyberpunk: 'tech', synthwave: 'tech', scifi: 'tech', space: 'tech', terminal: 'tech', tactical: 'tech', gunmetal: 'tech', modern: 'tech',
  rose: 'soft', blossom: 'soft', sakura: 'soft', mermaid: 'soft', nordic: 'soft', western: 'old', fantasy: 'old', medieval: 'old', pirate: 'old', dracula: 'old', devil: 'old' };
// these font files state a wrong height for their letters: matched by size they came out three times as big
const ODD_FONT = { Rye: 1, MedievalSharp: 1 };
function titleLook(n) {
  const b = document.getElementById('book'), i = typeof n === 'number' ? n : current; if (!b || i < 0 || !MENUS[i]) return;
  const fam = TITLE_FONTS[TITLE_FAMILY[document.documentElement.dataset.twbTheme] || 'classic'];
  const own = (() => { try { return HawkzyApp.look().font; } catch { return 'theme'; } })();
  b.style.setProperty('--ct-h', HUE[MENUS[i].name] ?? 80);
  if (own && own !== 'theme') b.style.removeProperty('--ct-font'); else b.style.setProperty('--ct-font', `"TWB ${fam[i % fam.length]}"`);
  b.style.setProperty('--ct-adj', ODD_FONT[fam[i % fam.length]] && (!own || own === 'theme') ? 'none' : '.5');
  b.dataset.finish = i % 4;
}
// the chapter menu wears the same typefaces as the titles: each name its chapter's own, or the one picked in ⚙ Look
let menuFont = '';
function menuLook() {
  const th = document.documentElement.dataset.twbTheme, fam = TITLE_FONTS[TITLE_FAMILY[th] || 'classic'];
  const own = (() => { try { return HawkzyApp.look().font; } catch { return 'theme'; } })(), key = `${th}|${own}`;
  if (key === menuFont) return; menuFont = key;
  [...menuEl.children].forEach((li, i) => {
    const f = fam[i % fam.length], mine = own && own !== 'theme';
    li.style.setProperty('--ml-font', mine ? 'var(--display)' : `"TWB ${f}"`);
    li.style.setProperty('--ml-adj', !mine && ODD_FONT[f] ? 'none' : 'cap-height .7');
  });
  if (window.__twbSbFit && document.fonts) setTimeout(() => document.fonts.ready.then(window.__twbSbFit), 60);
}
setTimeout(menuLook, 0);
new MutationObserver(() => { titleLook(); menuLook(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-twb-theme', 'style'] });

function setActive(i) {
  [...menuEl.children].forEach((li, n) => li.classList.toggle('active', n === i));
  const li = menuEl.children[i]; if (li) { const a = menuEl.getBoundingClientRect(), b = li.getBoundingClientRect(); if (b.top < a.top || b.bottom > a.bottom) menuEl.scrollTop += b.top < a.top ? b.top - a.top - 8 : b.bottom - a.bottom + 8; }          // the chapter you open is always in sight in the menu
  closeBtn.classList.toggle('show', i >= 0);
  document.dispatchEvent(new CustomEvent('twb-book', { detail: i }));
}

/* ---------- open / turn / close ---------- */
// every chapter gets two clean page elements, so the clicks a chapter listened for on an earlier visit
// (or another chapter's) don't fire again — one click, one action
function freshPage(el) { const c = el.cloneNode(false); el.replaceWith(c); return c; }
// what a page listens for outside itself (the whole window) ends with the page: addEventListener(…, TwbPage.life())
let pageLife = new AbortController();
const newLife = () => { pageLife.abort(); pageLife = new AbortController(); };
window.TwbPage = { life: () => ({ signal: pageLife.signal }) };
function emptyPages() { newLife(); leftInner = freshPage(leftInner); rightInner = freshPage(rightInner); }
function mountMenu(i) {
  const m = PAGES[i];
  newLife();
  titleLook(i);
  leftInner.innerHTML = leftPageHTML(i); rightInner.innerHTML = rightPageHTML(i);
  try { if (m.mount) m.mount(leftInner, rightInner); } catch (e) { console.error(e); }
  if (window.TwbPlace) window.TwbPlace.enter(m.name, leftInner, rightInner);
}

function go(i) {
  if (!PAGES[i]) return;
  if (moving) moving.finish();             // a click while a page still turns: that page lands at once, the next one starts
  if (i === current) return;
  if (window.TwbMini && TwbMini.on()) { TwbMini.grow().then(() => { if (current < 0) openBook(i); else go(i); }); return; }      // the small shut book grows back first
  if (current < 0) openBook(i);
  else turnTo(i);
}

/* How the pages stay smooth:
   – the movement is worked out beforehand and handed to the graphics card (Web Animations on transform and opacity),
     so it keeps its pace even while the new chapter is being filled in;
   – the turning page is a light picture of what you can see — nothing outside the view is copied;
   – the new chapter starts at the click, under the turning page, instead of after it. */
const TURN_MS = 360, COVER_MS = 400;
let moving = null;                          // the turn that is going on now: { finish }
const html = document.documentElement, stage = $('stage');
const isCalm = () => html.classList.contains('calm');
const isStack = () => stage.classList.contains('stack');      // pages on top of each other (tall or small window)
const rot = (deg) => (isStack() ? `rotateX(${(-deg).toFixed(2)}deg)` : `rotateY(${deg.toFixed(2)}deg)`);
function castEl(side) {
  const c = document.createElement('div');
  c.className = 'cast ' + side;
  book.appendChild(c);
  return c;
}
/* the theme's own effect while a page turns (glitch, bats, dust, warp… — see themes.css):
   a class on the stage for as long as the turn lasts, then it is gone (nothing keeps moving) */
let fxT = 0;
function themeFx(ms) {
  stage.classList.remove('turning'); void stage.offsetWidth;
  stage.style.setProperty('--turn-ms', ms + 'ms');
  stage.classList.add('turning');
  clearTimeout(fxT); fxT = setTimeout(() => stage.classList.remove('turning'), ms + 120);
}
// after the next picture is on the screen
const afterPaint = (fn) => requestAnimationFrame(() => setTimeout(fn, 0));
const clamp1 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x);
const softEase = (t) => t * t * t * (t * (t * 6 - 15) + 10);                 // no jolt at the start or the end
// the page lifts the moment you click, and only the landing is soft (a slow start feels like a delay)
const pageEase = (t) => { const a = softEase(.22), x = softEase(clamp1(.22 + .78 * (1 - Math.pow(1 - t, 1.5)))); return (x - a) / (1 - a); };
const STEPS = 22;
const frames = (fn) => Array.from({ length: STEPS + 1 }, (_, k) => fn(k / STEPS));
// the side you see changes in an instant, at the moment the strip stands on its edge
function sides(a, b, at, o) {
  const t = Math.min(.995, Math.max(.005, at));
  return [a.animate([{ opacity: 1, offset: 0 }, { opacity: 1, offset: t }, { opacity: 0, offset: t }, { opacity: 0, offset: 1 }], o),
    b.animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: t }, { opacity: 1, offset: t }, { opacity: 1, offset: 1 }], o)];
}
// runs the animations and calls done exactly once: when they are over, or when finish() ends them early
function run(list, ms, done) {
  let over = false;
  const me = { finish: () => { if (over) return; over = true; clearTimeout(t); if (moving === me) moving = null; done(); list.forEach((a) => a.cancel()); } };
  const t = setTimeout(me.finish, ms + 10);
  moving = me;
  return me;
}

/* ---- a light picture of a page: what is out of view becomes an empty box of the same size ---- */
function still(inner) {
  const view = inner.getBoundingClientRect(), scrolls = [];
  const copy = (el, box) => {
    if (el.nodeType !== 1) return el.nodeType === 3 ? el.cloneNode() : null;
    const tag = el.tagName;
    if (tag === 'IFRAME' || tag === 'VIDEO' || tag === 'AUDIO' || tag === 'SCRIPT') { const d = document.createElement('div'); d.className = el.className; d.style.cssText = `${el.style.cssText};width:${el.offsetWidth}px;height:${el.offsetHeight}px;background:#000`; return d; }
    if (!(el instanceof HTMLElement)) return el.cloneNode(true);             // drawings
    const c = el.cloneNode(false); c.removeAttribute('id');
    if (tag === 'CANVAS') { try { if (el.width * el.height < 4e6) c.getContext('2d').drawImage(el, 0, 0); } catch {} return c; }
    if (tag === 'SELECT') { [...el.selectedOptions].slice(0, 1).forEach((o) => c.appendChild(o.cloneNode(true))); return c; }
    if (tag === 'TEXTAREA' || tag === 'INPUT') { c.value = el.value; return c; }
    if (el.firstElementChild || el.childNodes.length) {
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) { if (getComputedStyle(el).display !== 'contents') return c; }
      else {
        if (r.bottom < box.top - 4 || r.top > box.bottom + 4 || r.right < box.left - 4 || r.left > box.right + 4) {
          if (getComputedStyle(el).display !== 'inline') { c.style.cssText += `;width:${el.offsetWidth}px;height:${el.offsetHeight}px;min-width:0;min-height:0;flex:none;visibility:hidden`; return c; }
        }
        if (el.scrollTop || el.scrollLeft) { c.dataset.st = el.scrollTop; c.dataset.sl = el.scrollLeft; scrolls.push(1); }
        // a list that scrolls shows only its own window of rows
        if (el.scrollHeight > el.clientHeight + 4 && el.clientHeight) box = { top: Math.max(box.top, r.top), bottom: Math.min(box.bottom, r.bottom), left: box.left, right: box.right };
      }
    }
    for (const k of el.childNodes) { const x = copy(k, box); if (x) c.appendChild(x); }
    return c;
  };
  const c = copy(inner, view);
  c.dataset.n = c.getElementsByTagName('*').length;
  return c;
}
function again(st) {                         // one more copy of a still (drawings on a canvas are not copied by themselves)
  const c = st.cloneNode(true), from = st.getElementsByTagName('canvas'), to = c.getElementsByTagName('canvas');
  for (let k = 0; k < from.length; k++) { try { to[k].getContext('2d').drawImage(from[k], 0, 0); } catch {} }
  return c;
}
const scrollStills = (box) => box.querySelectorAll('[data-st]').forEach((e) => { e.scrollTop = +e.dataset.st; e.scrollLeft = +e.dataset.sl; });
function makePage(side, inner) {
  const p = document.createElement('section');
  p.className = `page ${side}`;
  const corners = side === 'left' ? ['tl', 'bl'] : ['tr', 'br'];
  p.innerHTML = corners.map((c) => `<svg class="corner ${c}"><use href="#corner"/></svg>`).join('');
  if (inner) p.appendChild(inner);
  return p;
}

/* ---- the cover: a stiff board, one sweep ---- */
const coverFront = cover.querySelector('.cover-front'), coverBack = cover.querySelector('.cover-back');
[coverFront, coverBack].forEach((f) => { const i = document.createElement('i'); i.className = 'shade'; f.appendChild(i); });
function coverRest(open) {
  coverFront.style.visibility = open ? 'hidden' : 'visible'; coverBack.style.visibility = open ? 'visible' : 'hidden';
  cover.style.transform = rot(open ? -180 : 0);
  cover.classList.toggle('gone', open);
}
function swingCover(opening, done) {
  const ms = COVER_MS, o = { duration: ms, fill: 'both', easing: 'linear' };
  const wasW = book.offsetWidth, wasH = book.offsetHeight;
  cover.classList.remove('gone');
  book.classList.toggle('closed', !opening); book.classList.toggle('open', opening);
  if (isCalm()) { coverRest(opening); done(); return; }
  if (window.HawkzyFx) window.HawkzyFx.page(ms);
  themeFx(ms);
  coverFront.style.visibility = coverBack.style.visibility = 'visible';
  const st = isStack(), nowW = book.offsetWidth, nowH = book.offsetHeight;
  // the closed book is narrower than the open one: the difference is played as a scale, so nothing is laid out again on the way
  const cw = opening ? wasW / nowW : 1, at = (w, h, s) => (st ? `translateY(${(-.25 * h).toFixed(1)}px) scaleX(${s})` : `translateX(${(-.25 * w).toFixed(1)}px) scaleX(${s})`);
  const closedT = opening ? at(wasW, wasH, cw.toFixed(4)) : at(nowW, nowH, 1);
  const openT = opening ? 'translateX(0px) scaleX(1)' : st ? `translateY(0px) scaleX(${(wasW / nowW).toFixed(4)})` : `translateX(0px) scaleX(${(wasW / nowW).toFixed(4)})`;
  const list = [book.animate([{ transform: opening ? closedT : openT }, { transform: opening ? openT : closedT }], { ...o, easing: 'cubic-bezier(.5,.05,.25,1)' })];
  const A = (t) => { const e = pageEase(t); return -180 * (opening ? e : 1 - e); };
  list.push(cover.animate(frames((t) => ({ transform: `translateZ(${(Math.sin(Math.PI * Math.abs(A(t)) / 180) * 24).toFixed(1)}px) ${rot(A(t))}` })), o));
  let half = .5; for (let k = 0; k <= 200; k++) if (Math.abs(A(k / 200)) >= 90 === opening) { half = k / 200; break; }
  list.push(...(opening ? sides(coverFront, coverBack, half, o) : sides(coverBack, coverFront, half, o)));
  cover.querySelectorAll(':scope > * > .shade').forEach((s) => list.push(s.animate(frames((t) => ({ opacity: Math.sin(Math.PI * Math.abs(A(t)) / 180) * .55 })), o)));
  return run(list, ms, () => { coverRest(opening); if (window.HawkzyFx) window.HawkzyFx.land(); done(); });
}
function openBook(i) {
  current = i; setActive(i);
  emptyPages(); coverBackInner.innerHTML = '';
  const t0 = performance.now();
  const me = swingCover(true, () => { coverBackInner.innerHTML = ''; });
  const fill = () => {
    if (current !== i) return;
    mountMenu(i);
    if (me) setTimeout(() => { if (moving !== me) return; const s = still(leftInner); s.className = 'page-inner'; coverBackInner.replaceChildren(...s.childNodes); scrollStills(coverBackInner); }, Math.max(0, COVER_MS * .28 - (performance.now() - t0)));
  };
  if (me) afterPaint(fill); else fill();
}
function closeBook() {
  if (moving) moving.finish();
  if (current < 0) return;
  const s = still(leftInner);
  coverBackInner.replaceChildren(...s.childNodes);
  setActive(-1);
  current = -1;
  swingCover(false, () => { coverBackInner.innerHTML = ''; });
  scrollStills(coverBackInner);
}

/* ---- a soft paper page: thin strips hinged together, so it can bend.
   The free edge leads while the page lifts, then trails behind and settles last, like paper does. ---- */
let pace = 0;                                // how well this PC kept up on the last turns: fewer strips when it is busy
const stripCount = (nodes) => {
  // every strip is the whole page drawn once more, and that is what costs time: few strips, and fewer on a big window or a full page
  const big = innerWidth * innerHeight * devicePixelRatio * devicePixelRatio > 3e6;
  let n = nodes > 800 || big ? 3 : 4;
  if (window.__twbSoftGfx) n = 2;
  return Math.max(2, n - pace);
};
// the angle of every strip at moment t (0 → 1)
function bendAt(t, n, forward) {
  const e = pageEase(t), lift = Math.sin(Math.PI * e), wave = Math.sin(2 * Math.PI * e) * (forward ? -1 : 1), out = [];
  for (let k = 0; k < n; k++) {
    const u = (k + 1) / n;
    const bend = Math.pow(u, 1.5) * 0.34 * wave + Math.pow(u, 2) * 0.08 * lift * (forward ? -1 : 1);
    const room = (bend < 0 ? e : 1 - e) * 0.7;                 // a soft limit: the edge never sticks to the book or folds
    out.push(clamp1(room > 1e-4 ? e + Math.sign(bend) * room * Math.tanh(Math.abs(bend) / room) : e));
  }
  return { e, lift, p: out };
}
function turnTo(i) {
  if (isCalm()) { current = i; setActive(i); emptyPages(); mountMenu(i); return; }
  // Hawkzy's choice: going DOWN the chapters (1 → 2) turns the page from LEFT to RIGHT,
  // going UP (2 → 1) turns it from RIGHT to LEFT. "forward" below means "right page falls to the left".
  const forward = i < current, st = isStack(), ms = TURN_MS, o = { duration: ms, fill: 'both', easing: 'linear' };
  const turn = still(forward ? rightInner : leftInner), stay = still(forward ? leftInner : rightInner);
  const W = $('pageLeft').offsetWidth, H = $('pageLeft').offsetHeight, size = st ? H : W;
  const N = stripCount(+turn.dataset.n), w = size / N;
  themeFx(ms);
  if (window.HawkzyFx) window.HawkzyFx.page(ms);
  const layer = document.createDocumentFragment();
  // the page that is still to be covered keeps showing the old chapter
  const over = makePage(forward ? 'left' : 'right', stay); over.classList.add('still');
  const leaf = document.createElement('div');
  leaf.className = 'leaf soft' + (forward ? '' : ' back-dir');
  const edge = st ? (forward ? 'top' : 'bottom') : forward ? 'left' : 'right';
  const face = (side, inner, off, back) => {
    const c = document.createElement('div');
    c.className = 'strip-face' + (back ? ' back' : '');
    const pg = makePage(side, inner);
    pg.style.cssText = st ? `height:${size}px;top:${-off}px;bottom:auto;left:0;right:0;width:auto` : `width:${size}px;left:${-off}px;right:auto`;
    const sh = document.createElement('i'); sh.className = 'sshade';
    c.append(pg, sh);
    return c;
  };
  const strips = []; let parent = leaf;
  for (let k = 0; k < N; k++) {
    const s = document.createElement('div'); s.className = 'strip';
    s.style[st ? 'height' : 'width'] = w + 'px';
    s.style[edge] = k ? '100%' : '0';
    const a = face(forward ? 'right' : 'left', k < N - 1 ? again(turn) : turn, forward ? k * w : (N - 1 - k) * w, false);
    const b = face(forward ? 'left' : 'right', null, forward ? (N - 1 - k) * w : k * w, true);
    s.append(a, b); parent.appendChild(s); parent = s;
    strips.push({ s, a, b });
  }
  layer.append(over, leaf);
  emptyPages();
  book.appendChild(layer);
  scrollStills(book);
  const src = castEl(forward ? 'right' : 'left'), dst = castEl(forward ? 'left' : 'right');

  const to = forward ? -180 : 180, K = frames((t) => bendAt(t, N, forward)), list = [];
  // a strip shows its back from the moment it passes upright
  const cross = Array(N).fill(1); for (let q = 0; q <= 120; q++) { const p = bendAt(q / 120, N, forward).p; for (let k = 0; k < N; k++) if (cross[k] === 1 && p[k] >= .5) cross[k] = q / 120; }
  strips.forEach((x, k) => {
    list.push(x.s.animate(K.map((f) => ({ transform: k ? rot(to * (f.p[k] - f.p[k - 1])) : `translateZ(${(f.lift * 22).toFixed(1)}px) ${rot(to * f.p[0])}` })), o));
    list.push(...sides(x.a, x.b, cross[k], o));
    const dark = K.map((f) => ({ opacity: ((1 - Math.abs(Math.cos(Math.PI * f.p[k]))) * .55).toFixed(3) }));
    list.push(x.a.lastChild.animate(dark, o), x.b.lastChild.animate(dark, o));
  });
  list.push(src.animate(K.map((f, k) => ({ opacity: Math.max(0, 1 - f.e * 2) * .45 * Math.min(1, k / STEPS * 6) })), o));
  list.push(dst.animate(K.map((f, k) => ({ opacity: Math.max(0, f.e * 2 - 1) * .55 * (1 - Math.max(0, (k / STEPS - .88) * 8.3)) })), o));
  const t0 = performance.now();
  let first = 0;
  const me = run(list, ms, () => { leaf.remove(); over.remove(); src.remove(); dst.remove(); if (window.HawkzyFx) window.HawkzyFx.land(); if (!mounted) fill(); });
  current = i; setActive(i);
  let mounted = false;
  const fill = () => { if (mounted || current !== i) return; mounted = true; mountMenu(i); };
  requestAnimationFrame(() => { first = performance.now() - t0; setTimeout(() => {
    fill();
    pace = first > 90 ? Math.min(2, pace + 2) : first > 45 ? Math.min(2, pace + 1) : Math.max(0, pace - 1);
    // the back of the page: a picture of the new chapter as it is now, just before it comes into view
    setTimeout(() => {
      if (moving !== me) return;
      const n = still(forward ? leftInner : rightInner);
      strips.forEach((x, k) => { x.b.firstChild.appendChild(k < N - 1 ? again(n) : n); });
      strips.forEach((x) => scrollStills(x.b));
    }, Math.max(0, ms * .22 - (performance.now() - t0)));
  }, 0); });
}

/* ---------- a tall or small window: the pages lie on top of each other, and turn over the middle ---------- */
(() => {
  const set = () => {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    const was = isStack(), want = localStorageGet('twb-pages') || 'auto';
    // a little slack both ways, so it doesn't flip to and fro while you drag the edge of the window
    const k = was ? 1.08 : 1, on = want === 'stack' || (want !== 'side' && (w < h * 1.02 * k || (w < 760 * k && w < h * 1.5 * k)));
    if (on === was) return;
    if (moving) moving.finish();
    stage.classList.toggle('stack', on); html.classList.toggle('stacked', on);
    coverRest(current >= 0);
  };
  set(); new ResizeObserver(set).observe(stage);
  window.__twbPages = (v) => { localStorageSet('twb-pages', v); set(); };
})();

// the book in the menu's corner: the book shuts, spins and becomes a small one in the middle of the screen (mini.js)
if (window.TwbArt) closeBtn.innerHTML = TwbArt.use('book-shut');
closeBtn.addEventListener('click', () => {
  if (window.TwbDesk && TwbDesk.on()) return TwbDesk.put();             // in desktop mode the menu steps aside too
  const page = current;
  closeBook();
  setTimeout(() => { if (current < 0) TwbMini.shrink(page); }, page >= 0 && !isCalm() ? COVER_MS + 40 : 0);
});
window.HawkzyGo = go;
// the other book wrote in the calendar or a list: the page here shows it, as long as you are not busy in this one
{ let t = 0; const WHERE = { 'hawkzy-events': 'Main', 'hawkzy-todos': 'Main', 'hawkzy-todos-done': 'Main', 'hawkzy-todos-notes': 'Main' };
  document.addEventListener('twb-shared', (e) => { const m = WHERE[e.detail]; if (!m) return; clearTimeout(t); t = setTimeout(() => { if (!document.hasFocus() && !moving && PAGES[current] && PAGES[current].name === m) mountMenu(current); }, 400); }); }
// the Trophies chapter is gone (0.8.0): so is what it kept
try { localStorage.removeItem('twb-book'); } catch {}
// the book put away in desktop mode (desk.js): closed, and its page emptied so nothing of it keeps working
window.TwbBook0 = { close: () => { const page = current; closeBook(); return { page, ms: page >= 0 ? COVER_MS + 60 : 0 }; }, empty: () => { if (moving) moving.finish(); if (current < 0) emptyPages(); } };
// the app core can open a page (e.g. clicking "update ready" opens About)
if (window.hawkzy && window.hawkzy.onGoto) window.hawkzy.onGoto((page) => { if (page === 'about') { const a = MENUS.findIndex((m) => m.name === 'About'); if (a >= 0) go(a); } });
window.HawkzyMenus = MENUS;
$('btnSettings').addEventListener('click', () => { if (window.HawkzyApp) { $('btnSettings').classList.add('on'); window.HawkzyApp.open(); } });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeBook();
});

/* ---------- the menu as a narrow list of icons only (the button at its top right) ---------- */
(() => {
  const b = $('sbMini'); if (!b) return;
  const set = (on) => {
    document.documentElement.classList.toggle('sb-icons', on);
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Show the chapter names' : 'Show only the icons';
  };
  // a narrow window always has the icons only, so the book gets the room; your own choice comes back when it is wider
  let slim = null;
  const fit = () => {
    const now = innerWidth / (parseFloat(getComputedStyle(document.documentElement).zoom) || 1) < 820;
    if (now === slim) return; slim = now;
    document.documentElement.classList.toggle('slim', slim);
    set(slim || localStorageGet('hawkzy-sb-mini') === '1');
  };
  fit(); addEventListener('resize', fit);
  window.__twbSbMini = (on) => { set(on); if (!slim) localStorageSet('hawkzy-sb-mini', on ? '1' : '0'); };
  b.addEventListener('click', () => window.__twbSbMini(!document.documentElement.classList.contains('sb-icons')));
})();

/* ---------- mouse wheel inside the book: the 3D pages can keep the wheel from reaching a list, so the book scrolls it itself
   (whatever uses the wheel for its own thing — map zoom, picture zoom — has already taken it and is left alone) ---------- */
addEventListener('wheel', (e) => {
  if (e.defaultPrevented || e.ctrlKey || !(e.target instanceof Element) || !e.target.closest('.book')) return;
  const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1;
  const dy = e.deltaY * unit, dx = (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * unit;
  for (let el = e.target; el && !el.classList.contains('book'); el = el.parentElement) {
    const c = getComputedStyle(el);
    // a row of tabs on one line (tall windows): the wheel rolls it sideways
    if (dy && !dx && c.overflowX === 'auto' && c.overflowY === 'hidden' && el.scrollWidth > el.clientWidth + 1 && html.classList.contains('stacked')) {
      const max = el.scrollWidth - el.clientWidth;
      if ((dy > 0 && el.scrollLeft < max - 0.5) || (dy < 0 && el.scrollLeft > 0.5)) { e.preventDefault(); el.scrollLeft += dy; return; }
    }
    if (dy && !e.shiftKey && /auto|scroll/.test(c.overflowY) && el.scrollHeight > el.clientHeight + 1) {
      const max = el.scrollHeight - el.clientHeight;
      if ((dy > 0 && el.scrollTop < max - 0.5) || (dy < 0 && el.scrollTop > 0.5)) { e.preventDefault(); el.scrollTop += dy; return; }
    }
    if (dx && /auto|scroll/.test(c.overflowX) && el.scrollWidth > el.clientWidth + 1) {
      const max = el.scrollWidth - el.clientWidth;
      if ((dx > 0 && el.scrollLeft < max - 0.5) || (dx < 0 && el.scrollLeft > 0.5)) { e.preventDefault(); el.scrollLeft += dx; return; }
    }
  }
}, { passive: false });

/* ---------- Report: bugs and feedback go to the book's Issues page on GitHub ---------- */
(() => {
  const b = $('btnReport'); if (!b) return;
  // the browser opens GitHub's own page: nothing about you or this PC is sent along
  b.addEventListener('click', () => {
    if (window.hawkzy && window.hawkzy.about) window.hawkzy.about.open('issues');
    else window.open('https://github.com/Hawkzie313/The-Windows-Book/issues', '_blank', 'noopener');
  });
})();

/* ---------- resizable menu: drag the gold grip on its right edge (or use the arrow keys on it) ---------- */
(() => {
  const handle = $('sbResizer');
  // narrowest: every chapter name and its bubble still fit (measured, so it follows the text size and the theme's font);
  // widest: a third of the window, so it can grow on big screens too
  const BASE_MIN = 210;
  const needW = () => {
    const sb = $('sidebar'), root = document.documentElement; if (!sb || root.classList.contains('sb-icons')) return BASE_MIN;
    // measured at the smallest width, with the slide animation off, so the boxes are where they will be
    const was = root.style.getPropertyValue('--sidebar'), tr = sb.style.transition;
    sb.style.transition = 'none'; root.style.setProperty('--sidebar', BASE_MIN + 'px');
    const z = parseFloat(getComputedStyle(root).zoom) || 1;
    let over = 0;
    sb.querySelectorAll('.menu li .label').forEach((l) => {
      over = Math.max(over, l.scrollWidth - l.clientWidth);        // how much of the name is hidden at this width
    });
    root.style.setProperty('--sidebar', was); void sb.offsetWidth; sb.style.transition = tr;
    return Math.max(BASE_MIN, Math.ceil(BASE_MIN + over + 10));
  };
  const minW = () => Math.max(BASE_MIN, MIN_NOW);
  let MIN_NOW = BASE_MIN;
  const maxW = () => Math.max(460, Math.round(innerWidth / (parseFloat(getComputedStyle(document.documentElement).zoom) || 1) * 0.34), MIN_NOW + 40);
  const setW = (w) => { w = Math.round(Math.max(minW(), Math.min(maxW(), w))); document.documentElement.style.setProperty('--sidebar', w + 'px'); handle.setAttribute('aria-valuenow', w); return w; };
  const saved = +localStorageGet('hawkzy-sidebar');
  if (saved) setW(saved);
  handle.setAttribute('role', 'separator'); handle.setAttribute('aria-orientation', 'vertical'); handle.setAttribute('aria-label', 'Menu width');
  handle.tabIndex = 0;
  const mini = () => document.documentElement.classList.contains('sb-icons');
  const width = () => parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sidebar')) || 270;
  // the width you chose is kept (never the narrow icons-only width)
  const keep = () => { if (!mini()) localStorageSet('hawkzy-sidebar', width()); };
  // the narrowest width is measured again when the text size, theme or font changes (and once the fonts are in)
  const fit = () => { if (mini()) return; MIN_NOW = needW(); handle.setAttribute('aria-valuemin', MIN_NOW); handle.setAttribute('aria-valuemax', maxW()); if (width() < MIN_NOW) setW(MIN_NOW); };
  window.__twbSbFit = () => requestAnimationFrame(fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(fit, 50));
  setTimeout(fit, 600); setTimeout(fit, 2500); addEventListener('resize', () => { clearTimeout(fit.t); fit.t = setTimeout(fit, 200); });
  // one slide covers both: narrower than the smallest menu → icons only; wider again → names back
  const SNAP = 150;
  const slideTo = (w) => {
    if (mini()) { if (w > SNAP) { window.__twbSbMini && window.__twbSbMini(false); setW(w); requestAnimationFrame(fit); } }
    else if (w < SNAP) window.__twbSbMini && window.__twbSbMini(true);
    else setW(w);
  };
  // the press is caught for the whole window (capture phase), by position: nothing on the page can swallow it.
  // The drag follows the mouse until the button is really let go (buttons = 0) — never ended by a lost focus
  // or a cancelled pointer, which the app's window can send right after the press.
  const onGrip = (x, y) => { const r = handle.getBoundingClientRect(); return x >= r.left - 4 && x <= r.right + 4 && y >= r.top && y <= r.bottom; };
  let drag = null, lastPress = 0, moved = false, eatClick = false;
  const startDrag = (e) => {
    if (drag || e.button !== 0 || !onGrip(e.clientX, e.clientY)) return;
    e.preventDefault(); e.stopPropagation();
    const now = Date.now();
    if (now - lastPress < 400 && !moved) { lastPress = 0; if (mini() && window.__twbSbMini) window.__twbSbMini(false); setW(270); keep(); return; }    // double-click: back to the normal width
    lastPress = now; moved = false;
    fit();                                                  // the narrowest width, measured fresh
    drag = { x: e.clientX, w: $('sidebar').getBoundingClientRect().width / (parseFloat(getComputedStyle(document.documentElement).zoom) || 1) };
    try { if (e.pointerId != null) handle.setPointerCapture(e.pointerId); } catch {}
    document.body.classList.add('sb-resizing');
  };
  const moveDrag = (e) => {
    if (!drag) return;
    if (e.buttons === 0 && e.type !== 'pointerrawupdate') return endDrag();     // the button was let go somewhere we did not hear
    const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
    if (Math.abs(e.clientX - drag.x) > 3) moved = true;
    if (moved) slideTo(drag.w + (e.clientX - drag.x) / z);
    if (e.cancelable) e.preventDefault();
  };
  const endDrag = () => { if (!drag) return; drag = null; document.body.classList.remove('sb-resizing'); if (moved) { eatClick = true; setTimeout(() => { eatClick = false; }, 0); } keep(); };
  addEventListener('pointerdown', startDrag, true); addEventListener('mousedown', startDrag, true);
  addEventListener('pointermove', moveDrag, true); addEventListener('mousemove', moveDrag, true);
  addEventListener('pointerup', endDrag, true); addEventListener('mouseup', endDrag, true);
  // a drag that ends over a chapter does not open it
  addEventListener('click', (e) => { if (eatClick) { eatClick = false; e.preventDefault(); e.stopPropagation(); } }, true);
  handle.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowLeft' ? -10 : e.key === 'ArrowRight' ? 10 : 0;
    if (!d) return; e.preventDefault(); e.stopPropagation(); slideTo(mini() ? (d > 0 ? minW() : 0) : width() + d); keep();
  });
})();

function localStorageGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function localStorageSet(k, v) { try { localStorage.setItem(k, v); } catch {} }

/* ---------- "TEST VERSION" label in the title bar ---------- */
(async () => {
  try {
    const i = window.hawkzy && window.hawkzy.about ? await window.hawkzy.about.info() : { version: '0.9.11' };
    if (/test|beta|alpha/i.test(i.version)) {
      const b = document.createElement('span'); b.className = 'tb-test'; b.textContent = 'Test version ' + i.version; b.title = 'This is a test build — please report anything strange';
      document.querySelector('.tb-left').appendChild(b);
    }
  } catch {}
})();

/* ---------- window buttons (Electron) ---------- */
if (window.hawkzy) {
  $('btnMin').onclick = () => window.hawkzy.minimize();
  $('btnMax').onclick = () => window.hawkzy.maximize();
  $('btnClose').onclick = () => window.hawkzy.close();
  window.hawkzy.onState((max) => $('app').classList.toggle('maximized', max));
}

/* ---------- every box title sits in the true middle, right under the box's separator ----------
   The title grows to fill the space between the buttons beside it; padding on its emptier side
   balances what is on the other side, so the text is centred on the whole box, not on the space left.
   When the box is narrow it simply gets less room and ends with "…". */
(() => {
  const HEAD = '.pl-head > .chap-title.small', SEL = '.pane-head > h3, .sw-bar > .sw-title, ' + HEAD;
  // the chapter's own headline: as large as its style says, and only smaller when its theme's letters are too wide for the page
  const pen = document.createElement('canvas');
  const fitHead = (h) => {
    const room = h.parentElement.clientWidth - 8; if (room < 60) return;
    h.style.fontSize = ''; h.style.marginBottom = ''; const rg = document.createRange(); rg.selectNodeContents(h);
    h.style.whiteSpace = 'nowrap'; const k = h.offsetWidth ? h.getBoundingClientRect().width / h.offsetWidth : 1, w = rg.getBoundingClientRect().width / (k || 1);
    if (w > room) h.style.fontSize = Math.floor(parseFloat(getComputedStyle(h).fontSize) * room / w * 10) / 10 + 'px';
    // the chapter sign follows right under the letters themselves: every typeface keeps its own empty space below them, and that is taken away
    const s = getComputedStyle(h), x = pen.getContext('2d'), t = s.textTransform === 'uppercase' ? h.textContent.toUpperCase() : s.textTransform === 'lowercase' ? h.textContent.toLowerCase() : h.textContent;
    x.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; x.fontVariantCaps = s.fontVariantCaps;
    const m = x.measureText(t), up = m.fontBoundingBoxAscent, all = up + m.fontBoundingBoxDescent; if (!all) return;
    const real = rg.getBoundingClientRect().height / (k || 1) / (h.getClientRects().length || 1), z = real / all;      // (a typeface can be drawn larger than asked: font-size-adjust)
    const ink = h.clientHeight / 2 - real / 2 + (up + Math.max(0, m.actualBoundingBoxDescent)) * z;
    h.style.marginBottom = Math.round(Math.max(-h.clientHeight * .6, Math.min(10, ink - h.clientHeight + 2))) + 'px';
  };
  const balance = (h) => {
    if (h.isConnected && h.matches(HEAD)) return fitHead(h);
    const head = h.parentElement; if (!head || !h.isConnected || getComputedStyle(h).flexGrow === '0') return;
    const hs = getComputedStyle(head), hr = head.getBoundingClientRect(), r = h.getBoundingClientRect();
    if (!hr.width) return;
    const inL = hr.left + parseFloat(hs.paddingLeft), inR = hr.right - parseFloat(hs.paddingRight);
    let d = (inR - r.right) - (r.left - inL);              // how much more is beside it on the right than on the left
    // never so much that the words would be cut: with many buttons on one side it moves as near the middle as fits
    const rg = document.createRange(); rg.selectNodeContents(h); const textW = rg.getBoundingClientRect().width;
    const room = Math.max(0, r.width - textW - 4); d = Math.sign(d) * Math.min(Math.abs(d), room);
    const pl = Math.max(0, Math.round(d)) + 'px', pr = Math.max(0, Math.round(-d)) + 'px';
    if (h.style.paddingLeft !== pl) h.style.paddingLeft = pl;
    if (h.style.paddingRight !== pr) h.style.paddingRight = pr;
  };
  // only titles that are new or whose box changed size are measured (it used to measure every title on every change on the page)
  let todo = new Set(), t = 0;
  const work = () => { t = 0; const l = todo; todo = new Set(); l.forEach((h) => { if (h.isConnected) balance(h); }); };
  const add = (h) => { todo.add(h); if (!t) t = requestAnimationFrame(work); };
  const ro = new ResizeObserver((es) => es.forEach((e) => { const h = e.target.matches(SEL) ? e.target : e.target.querySelector(':scope > h3, :scope > .sw-title, :scope > .chap-title.small'); if (h) add(h); }));
  const seen = new WeakSet();
  const look = (h) => { if (seen.has(h) || h.closest('.leaf, .still')) return; seen.add(h); ro.observe(h.parentElement); [...h.parentElement.children].forEach((k) => { if (k !== h) ro.observe(k); }); add(h); };
  const scan = () => document.querySelectorAll(SEL).forEach(look);
  const anew = () => document.querySelectorAll(SEL).forEach(add);             // another font, theme or size: all of them once
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', anew);
  new MutationObserver(anew).observe(html, { attributes: true, attributeFilter: ['class', 'style', 'data-twb-theme'] });
  new MutationObserver((ms) => {
    for (const m of ms) {
      const at = m.target.nodeType === 1 && m.target.closest && m.target.closest('.pane-head, .sw-bar');
      if (at) { const h = at.querySelector(':scope > h3, :scope > .sw-title'); if (h) { look(h); add(h); } }
      for (const n of m.addedNodes) if (n.nodeType === 1 && n.firstElementChild && !n.matches('.leaf, .still')) n.querySelectorAll(SEL).forEach(look);
    }
  }).observe(document.body, { childList: true, subtree: true });
  scan();
})();
