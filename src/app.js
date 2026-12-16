/* =========================================================
   THE WINDOWS BOOK — app logic
   ---------------------------------------------------------
   Rename the 11 menus here. Later each one can get its own
   real content (notes, links, tools, etc.).
   ========================================================= */
const MENUS = [
  { name: 'Main',       intro: 'Clock, calendar, events and things to do.', ...window.MenuOne },
  { name: 'PC Monitor', intro: 'Temperatures, usage, memory and drives.', ...window.MenuThree },
  { name: 'Gaming',     intro: 'Your favourite games and hours played.', ...window.MenuSix },
  { name: 'Gaming Tools', intro: 'Profit split, dice, armoury, names, DPS, maps and game wikis.', ...window.MenuFive },
  { name: 'Keybinds',   intro: 'Every shortcut key on your PC — what is taken, what it does, what is free — and your own.', ...window.MenuKeys },
  { name: 'Handy Tools', intro: 'Converters and everyday computing helpers.', ...window.MenuFour },
  { name: 'My files',   intro: 'Your folders and drives, in tabs — copy, move, search and preview.', ...window.MenuFiles },
  { name: 'Software',   intro: 'The book’s own programs: recorder, video editor, coding, photo edit, screenshots, PDF, Writy and Mathy.', ...window.MenuSoftware },
  { name: 'Hardware',   intro: 'Your PC in 3D, the best upgrade for your money, and your dream build.', ...window.MenuHW },
  { name: 'AI',         intro: 'ChatGPT, Copilot, Claude, Gemini and Grok — chat, pictures, music and video.', ...window.MenuAI },
  { name: 'Handy Links', intro: 'Links to the official sites of software — and your own links.', ...window.MenuSeven },
  { name: 'Settings',   intro: 'General PC and Windows settings.', ...window.SettingsPage },
  { name: 'Advanced',   intro: 'Debloat, optimise and clean Windows.', ...window.MenuEight },
  { name: 'Remote',     intro: 'Control another PC, or play your games from the couch.', ...window.MenuRemote },
  { name: 'Notifications', intro: 'Messages and patch notes.', ...window.MenuNine },
  { name: 'About',      intro: 'The app, the maker and updates.', ...window.MenuTen }
];

// the chapters' order is this list: every chapter's number follows its place, and other code finds a chapter by its name
const PAGES = MENUS;

const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI'];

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
let busy = false;   // prevents clicks during animations

/* ---------- build menu ---------- */
MENUS.forEach((m, i) => {
  const li = document.createElement('li');
  li.dataset.chapter = m.name;   // badges find their chapter by name, not by position
  // each chapter's symbol has its own soft colour (a hue, blended with the theme's colour in themes.css)
  const HUE = { 'Main': 250, 'PC Monitor': 160, 'Gaming': 25, 'Gaming Tools': 300, 'Keybinds': 75, 'Handy Tools': 200, 'My files': 95, 'Software': 340,
    'Hardware': 130, 'AI': 275, 'Handy Links': 220, 'Settings': 50, 'Advanced': 0, 'Remote': 180, 'Notifications': 110, 'About': 315 };
  if (HUE[m.name] != null) li.style.setProperty('--ci-hue', HUE[m.name]);
  // the chapter's icon in the theme's own frame (themes.js); the chapter number shows on hover
  const ico = window.TwbThemes ? window.TwbThemes.iconId(m.name) : '';
  li.title = `${m.name} · Chapter ${ROMAN[i]}`;
  li.innerHTML = `<span class="num">${ico ? `<svg class="ci-fr" aria-hidden="true"><use href="#ci-frame"/></svg><svg class="ci" aria-hidden="true"><use href="#${ico}"/></svg>` : ROMAN[i]}</span><span class="label">${m.name}</span>`;
  li.addEventListener('click', () => go(i));
  menuEl.appendChild(li);
});

function setActive(i) {
  [...menuEl.children].forEach((li, n) => li.classList.toggle('active', n === i));
  closeBtn.classList.toggle('show', i >= 0);
}

/* ---------- open / turn / close ---------- */
// the two pages are reused for every chapter: give each chapter clean copies, so the clicks a chapter
// listened for on an earlier visit (or another chapter's) don't fire again — one click, one action
function freshPage(el) { const c = el.cloneNode(true); el.replaceWith(c); return c; }
function mountMenu(i) {
  const m = PAGES[i];
  leftInner = freshPage(leftInner); rightInner = freshPage(rightInner);
  if (m.mount) m.mount(leftInner, rightInner);
}

function go(i) {
  if (busy || i === current) return;
  if (current < 0) openBook(i);
  else turnTo(i);
}

/* Turn something (a page or the cover) in ONE smooth motion, frame by frame.
   The visible side is swapped exactly at 90° (we don't rely on the browser hiding
   the back side, which fails on some PCs). While it turns the leaf lifts a little,
   bends, catches light and shadow, and casts a shadow on the page below. */
const TURN_MS = 700, COVER_MS = 880;
const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) * .82 + (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2) * .18;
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
  const st = document.getElementById('stage'); if (!st) return;
  st.classList.remove('turning'); void st.offsetWidth;
  st.style.setProperty('--turn-ms', ms + 'ms');
  st.classList.add('turning');
  clearTimeout(fxT); fxT = setTimeout(() => st.classList.remove('turning'), ms + 120);
}
function flip(el, showA, showB, from, to, done, ms = TURN_MS) {
  const calm = document.documentElement.classList.contains('calm');
  el.style.transition = 'none';
  showA();
  if (calm) { showB(); el.style.transform = `rotateY(${to}deg)`; return setTimeout(done, 30); }
  window.HawkzyFx && window.HawkzyFx.page(ms); themeFx(ms);
  // the leaf turns around its spine edge: falling to the left reveals the right half, and the other way round
  const dir = to < from ? -1 : 1;
  const leftward = to < from;                               // which half it leaves and which it lands on
  const src = castEl(leftward ? 'right' : 'left'), dst = castEl(leftward ? 'left' : 'right');
  const shades = el.querySelectorAll(':scope > * > .shade');
  let swapped = false, t0 = 0;
  const step = (now) => {
    if (!t0) t0 = now;
    const t = Math.min(1, (now - t0) / ms), e = ease(t);
    const a = from + (to - from) * e;
    const lift = Math.sin(Math.PI * e);                       // 0 → 1 → 0
    const bend = lift * 3.2 * dir;                            // a page is not a stiff board
    el.style.transform = `translateZ(${(lift * 26).toFixed(1)}px) rotateY(${a.toFixed(2)}deg) skewY(${(bend * (Math.abs(a) < 90 ? 1 : -1)).toFixed(2)}deg)`;
    const r = Math.abs(a - from) / 180;                       // 0 → 1 over the turn
    if (!swapped && r >= .5) { swapped = true; showB(); }
    const lightA = Math.sin(Math.PI * Math.min(r, .5));      // darker as it stands up
    shades.forEach((s) => s.style.opacity = (Math.sin(Math.PI * r) * .55).toFixed(3));
    src.style.opacity = (Math.max(0, 1 - r * 2) * .5 * Math.min(1, t * 6)).toFixed(3);
    dst.style.opacity = (Math.max(0, r * 2 - 1) * .6 * (1 - Math.max(0, (t - .9) * 10))).toFixed(3);
    el.style.setProperty('--lift', lightA.toFixed(3));
    if (t < 1) return requestAnimationFrame(step);
    el.style.transform = `rotateY(${to}deg)`;
    shades.forEach((s) => s.style.opacity = 0);
    src.remove(); dst.remove();
    if (!swapped) showB();
    window.HawkzyFx && window.HawkzyFx.land();
    done();
  };
  requestAnimationFrame(step);
}
const coverFront = cover.querySelector('.cover-front'), coverBack = cover.querySelector('.cover-back');
[coverFront, coverBack].forEach((f) => { const i = document.createElement('i'); i.className = 'shade'; f.appendChild(i); });
const show = (on, off) => () => { on.style.visibility = 'visible'; off.style.visibility = 'hidden'; };

function openBook(i) {
  busy = true;
  leftInner.innerHTML = coverBackInner.innerHTML = leftPageHTML(i);
  rightInner.innerHTML = rightPageHTML(i);
  mountMenu(i);
  cover.classList.remove('gone');
  setActive(i);
  requestAnimationFrame(() => {
    book.classList.remove('closed');
    book.classList.add('open');
    // cover lifts from the right and lands on the left
    flip(cover, show(coverFront, coverBack), show(coverBack, coverFront), 0, -180, () => { cover.classList.add('gone'); busy = false; }, COVER_MS);
  });
  current = i;
}

function closeBook() {
  if (busy || current < 0) return;
  busy = true;
  coverBackInner.innerHTML = leftInner.innerHTML;
  cover.classList.remove('gone');
  requestAnimationFrame(() => {
    book.classList.remove('open');
    book.classList.add('closed');
    flip(cover, show(coverBack, coverFront), show(coverFront, coverBack), -180, 0, () => { busy = false; }, COVER_MS);
  });
  setActive(-1);
  current = -1;
}

function makePage(side, html) {
  const p = document.createElement('section');
  p.className = `page ${side}`;
  const corners = side === 'left' ? ['tl', 'bl'] : ['tr', 'br'];
  p.innerHTML = corners.map(c => `<svg class="corner ${c}"><use href="#corner"/></svg>`).join('') +
                `<div class="page-inner">${html}</div><i class="shade"></i>`;
  return p;
}

/* A soft paper page: the turning leaf is made of thin strips hinged together, so it can bend.
   The free edge leads while the page lifts, then trails behind and settles last, like paper does.
   (The cover stays stiff: it's a hardcover.) */
const SOFT_MS = 980, STRIPS = 16;
// smootherstep: starts and ends with no jolt at all
const softEase = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function softLeaf(forward, sideA, htmlA, sideB, htmlB) {
  // forward: the leaf lies on the right, its spine is its LEFT edge; otherwise the other way round
  const leaf = document.createElement('div');
  leaf.className = 'leaf soft' + (forward ? '' : ' back-dir');
  book.appendChild(leaf);
  const W = leaf.offsetWidth, w = W / STRIPS, edge = forward ? 'left' : 'right';
  const face = (side, html, off, back) => {
    const c = document.createElement('div');
    c.className = 'strip-face' + (back ? ' back' : '');
    const pg = makePage(side, html);
    pg.style.cssText = `width:${W}px;left:${-off}px;right:auto`;
    const sh = document.createElement('i'); sh.className = 'sshade';
    c.append(pg, sh);
    return c;
  };
  const strips = [];
  let parent = leaf;
  for (let k = 0; k < STRIPS; k++) {
    const st = document.createElement('div');
    st.className = 'strip';
    st.style.width = w + 'px';
    st.style[edge] = k ? '100%' : '0';
    // the part of each page this strip shows (the back side is mirrored)
    const a = face(sideA, htmlA, forward ? k * w : (STRIPS - 1 - k) * w, false);
    const b = face(sideB, htmlB, forward ? (STRIPS - 1 - k) * w : k * w, true);
    b.style.visibility = 'hidden';
    st.append(a, b);
    parent.appendChild(st);
    parent = st;
    strips.push({ st, a, b, sa: a.lastChild, sb: b.lastChild, onB: false });
  }
  return { leaf, strips };
}
const soft01 = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x;
function softFlip({ leaf, strips }, forward, done) {
  const to = forward ? -180 : 180;
  const finish = () => { leaf.remove(); done(); };
  if (document.documentElement.classList.contains('calm')) return setTimeout(finish, 30);
  window.HawkzyFx && window.HawkzyFx.page(SOFT_MS); themeFx(SOFT_MS);
  const src = castEl(forward ? 'right' : 'left'), dst = castEl(forward ? 'left' : 'right');
  let t0 = 0;
  const step = (now) => {
    if (!t0) t0 = now;
    const t = Math.min(1, (now - t0) / SOFT_MS), e = softEase(t);
    const lift = Math.sin(Math.PI * e);
    // the bend: one way while lifting, the other way while falling. Turning to the left the free edge
    // leads then trails; turning to the right (3 → 2) the page bends the other way round.
    const wave = Math.sin(2 * Math.PI * e) * (forward ? -1 : 1);
    let prev = 0;
    strips.forEach((x, k) => {
      const u = (k + 1) / STRIPS;
      const bend = Math.pow(u, 1.5) * 0.34 * wave + Math.pow(u, 2) * 0.08 * lift * (forward ? -1 : 1);
      // a soft limit instead of a hard stop, so the page never kinks where it meets the book
      // never let the edge stick to the book (or land before the rest): it always moves with the page
      // (a smooth limit, so the curve stays round instead of folding)
      const room = (bend < 0 ? e : 1 - e) * 0.7;
      const p = soft01(room > 1e-4 ? e + Math.sign(bend) * room * Math.tanh(Math.abs(bend) / room) : e);
      const ang = to * p;
      x.st.style.transform = k ? `rotateY(${(ang - prev).toFixed(2)}deg)` : `translateZ(${(lift * 22).toFixed(1)}px) rotateY(${ang.toFixed(2)}deg)`;
      prev = ang;
      const onB = p >= .5;
      if (onB !== x.onB) { x.onB = onB; x.a.style.visibility = onB ? 'hidden' : 'visible'; x.b.style.visibility = onB ? 'visible' : 'hidden'; }
      // light: bright when the strip faces you, darker as it stands up
      const dark = ((1 - Math.abs(Math.cos(ang * Math.PI / 180))) * .55).toFixed(3);
      (onB ? x.sb : x.sa).style.opacity = dark;
    });
    src.style.opacity = (Math.max(0, 1 - e * 2) * .45 * Math.min(1, t * 6)).toFixed(3);
    dst.style.opacity = (Math.max(0, e * 2 - 1) * .55 * (1 - Math.max(0, (t - .88) * 8.3))).toFixed(3);
    if (t < 1) return requestAnimationFrame(step);
    src.remove(); dst.remove();
    window.HawkzyFx && window.HawkzyFx.land();
    finish();
  };
  requestAnimationFrame(step);
}

function turnTo(i) {
  busy = true;
  // Hawkzy's choice: going DOWN the chapters (1 → 2) turns the page from LEFT to RIGHT,
  // going UP (2 → 1) turns it from RIGHT to LEFT. "forward" below means "right page falls to the left".
  const forward = i < current;
  let soft;
  if (forward) {
    // leaf lies on the right: front = old right page, back = new left page
    soft = softLeaf(true, 'right', rightInner.innerHTML, 'left', leftPageHTML(i));
    rightInner.innerHTML = rightPageHTML(i);
  } else {
    // leaf lies on the left: front = old left page, back = new right page
    soft = softLeaf(false, 'left', leftInner.innerHTML, 'right', rightPageHTML(i));
    leftInner.innerHTML = leftPageHTML(i);
  }
  setActive(i);
  softFlip(soft, forward, () => {
    if (forward) leftInner.innerHTML = leftPageHTML(i);
    else rightInner.innerHTML = rightPageHTML(i);
    mountMenu(i);
    busy = false;
  });
  current = i;
}

// the book in the menu's corner: close the book, then away to the tray
closeBtn.addEventListener('click', () => {
  const open = current >= 0;
  closeBtn.classList.add('going');
  closeBook();
  setTimeout(() => { if (window.hawkzy && window.hawkzy.tray) window.hawkzy.tray(); setTimeout(() => closeBtn.classList.remove('going'), 400); }, Math.max(open ? COVER_MS + 120 : 0, 1000));
});
window.HawkzyGo = go;
// the app core can open a page (e.g. clicking "update ready" opens About)
if (window.hawkzy && window.hawkzy.onGoto) window.hawkzy.onGoto((page) => { if (page === 'about') { const a = MENUS.findIndex((m) => m.name === 'About'); if (a >= 0) go(a); } });
window.HawkzyMenus = MENUS;
$('btnSettings').addEventListener('click', () => { if (window.HawkzyApp) { $('btnSettings').classList.add('on'); window.HawkzyApp.open(); } });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeBook();
  if (current >= 0 && e.key === 'ArrowRight' && current < MENUS.length - 1) go(current + 1);
  if (current >= 0 && e.key === 'ArrowLeft' && current > 0) go(current - 1);
});

/* ---------- the menu as a narrow list of icons only (the button at its top right) ---------- */
(() => {
  const b = $('sbMini'); if (!b) return;
  const set = (on) => {
    document.documentElement.classList.toggle('sb-icons', on);
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Show the chapter names' : 'Show only the icons';
  };
  set(localStorageGet('hawkzy-sb-mini') === '1');
  window.__twbSbMini = (on) => { set(on); localStorageSet('hawkzy-sb-mini', on ? '1' : '0'); };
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

/* ---------- Report: bugs and feedback (still being made — for now it says so) ---------- */
(() => {
  const b = $('btnReport'); if (!b) return;
  b.addEventListener('click', () => {
    const box = $('app') || document.body;
    let wrap = box.querySelector('.hz-toasts');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'hz-toasts'; box.appendChild(wrap); }
    wrap.querySelectorAll('.rp-toast').forEach((x) => x.remove());
    const el = document.createElement('div');
    el.className = 'hz-toast rp-toast';
    el.innerHTML = '<span class="rp-ico">' + b.innerHTML + '</span><div><small>Report &amp; feedback</small><b>Work in progress</b><span>Bug reports and feedback come in a later update — thank you!</span></div>';
    el.onclick = () => el.remove();
    wrap.appendChild(el);
    setTimeout(() => el.classList.add('out'), 5000); setTimeout(() => el.remove(), 5600);
    if (window.HawkzyFx && window.HawkzyFx.chime) window.HawkzyFx.chime();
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
    const i = window.hawkzy && window.hawkzy.about ? await window.hawkzy.about.info() : { version: '0.7.15' };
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
  const SEL = '.pane-head > h3, .sw-bar > .sw-title';
  const balance = (h) => {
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
  const seen = new WeakSet();
  const ro = new ResizeObserver((es) => es.forEach((e) => e.target.querySelectorAll(':scope > h3, :scope > .sw-title').forEach(balance)));
  let t = 0;
  const scan = () => { t = 0; document.querySelectorAll(SEL).forEach((h) => { const head = h.parentElement; if (!seen.has(head)) { seen.add(head); ro.observe(head); } balance(h); }); };
  new MutationObserver(() => { if (!t) t = requestAnimationFrame(scan); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  scan();
})();
