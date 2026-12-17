/* =========================================================
   THE WINDOWS BOOK — every page remembers its place
   Where you had scrolled to in each chapter and tab is kept: when a page redraws itself after a click (a patch
   note opened, an update started), when you come back to the chapter, and when the book is started again.
   A place belongs to a chapter + the tabs that are picked + the title of the box, so another tab or another
   game starts at its own place and not at the last one's.
   ========================================================= */
(() => {
  const KEY = 'twb-place', MAX = 60;                      // boxes remembered per chapter
  let all = {}; try { all = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  let chap = '', L = null, R = null, saveT = 0, raf = 0, later = 0, lastScroll = 0, lastMut = 0, lastKey = 0, held = false, since = new WeakMap();
  const write = () => { clearTimeout(saveT); saveT = 0; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {} };
  const soon = () => { if (!saveT) saveT = setTimeout(write, 900); };
  const mine = () => (all[chap] = all[chap] || {});

  const tidy = (t) => String(t || '').replace(/[\d().,:%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  const TABS = '.seg .on, [role="tab"].on, [role="tab"][aria-selected="true"], [class*="tabs"] > .on, [class*="tabs"] > * > .on';
  function tabs() {
    const out = [];
    for (const root of [L, R]) root && root.querySelectorAll(TABS).forEach((b) => { if (out.length < 14 && !b.closest('.leaf, .still, [hidden]')) out.push(Object.values(b.dataset)[0] || tidy(b.textContent)); });
    return out.join('~').slice(0, 200);
  }
  function title(el) {
    const root = R && R.contains(el) ? R : L, t = [];
    const own = el.closest('[data-place]'); if (own) t.push(own.dataset.place);
    const pane = el.closest('.pane'), h = pane && pane.querySelector('.pane-head h3, .gd-name'); if (h) t.push(h.value || h.textContent);
    const h2 = root && root.querySelector('h2'); if (h2) t.push(h2.textContent);
    return t.map(tidy).join('/').slice(0, 90);
  }
  function path(el) {
    const root = R && R.contains(el) ? R : L && L.contains(el) ? L : null; if (!root) return '';
    const p = [];
    for (let x = el; x && x !== root; x = x.parentElement) p.unshift([...x.parentElement.children].indexOf(x) + 1);
    return (root === L ? 'L' : 'R') + p.join('.');
  }
  function find(p) {
    let x = p[0] === 'L' ? L : R; if (!x) return null;
    if (p.length > 1) for (const n of p.slice(1).split('.')) { x = x.children[+n - 1]; if (!x) return null; }
    return x;
  }
  const skip = (el) => !(el instanceof HTMLElement) || /^(TEXTAREA|INPUT)$/.test(el.tagName) || el.isContentEditable || !!el.closest('[data-noplace], .leaf, .still');
  function keep(el, top) {
    const p = path(el); if (!p) return;
    const m = mine(), k = [p, tabs(), title(el)].join('|');
    delete m[k];
    if (top > 2) m[k] = Math.round(top);
    const ks = Object.keys(m); if (ks.length > MAX) ks.slice(0, ks.length - MAX).forEach((x) => delete m[x]);
    soon();
  }
  const typing = () => Date.now() - lastKey < 1200;
  const scrolling = () => held || Date.now() - lastScroll < 260;

  addEventListener('scroll', (e) => {
    const el = e.target; if (!L || !el || el.nodeType !== 1 || skip(el)) return;
    const p = path(el); if (!p) return;
    // not moved by you, right after the page was redrawn, and higher than it was: that is a jump, not a choice
    if (!scrolling() && !typing() && Date.now() - lastMut < 600) {
      const was = mine()[[p, tabs(), title(el)].join('|')];
      if (was && el.scrollTop < was) return pass();
    }
    keep(el, el.scrollTop);
  }, true);
  const moved = () => { lastScroll = Date.now(); };
  addEventListener('wheel', moved, { capture: true, passive: true }); addEventListener('touchmove', moved, { capture: true, passive: true });
  addEventListener('pointerdown', (e) => { const t = e.target; held = !!(t && t.nodeType === 1 && t.scrollHeight > t.clientHeight + 2 && e.offsetX >= t.clientWidth); if (held) moved(); }, true);
  addEventListener('pointerup', () => { if (held) { held = false; moved(); } }, true);
  addEventListener('keydown', (e) => {
    if (e.target && e.target.matches && e.target.matches('input, textarea, [contenteditable="true"]')) lastKey = Date.now();
    else if (/^(Page|Home|End|Arrow| )/.test(e.key)) moved();
  }, true);

  // puts every box back that is higher than it was left
  function pass() {
    raf = 0; if (!L || !L.isConnected) return;
    if (scrolling()) { clearTimeout(later); later = setTimeout(pass, 280); return; }
    if (typing()) return;
    const m = mine(); let t = null, changed = false;
    for (const k of Object.keys(m)) {
      const a = k.indexOf('|'), z = k.lastIndexOf('|'), el = find(k.slice(0, a)); if (!el || skip(el)) continue;
      if (t === null) t = tabs();
      if (k.slice(a + 1, z) !== t || el.scrollTop >= m[k] || title(el) !== k.slice(z + 1)) continue;
      const max = el.scrollHeight - el.clientHeight;
      if (max >= m[k] - 1) { el.scrollTop = m[k]; since.delete(el); }
      else {                                              // still being filled in: as far as it goes, and on when there is more
        if (max > 0) el.scrollTop = max;
        const s = since.get(el); if (!s) since.set(el, Date.now()); else if (Date.now() - s > 8000) { m[k] = Math.max(0, max); changed = true; }
      }
    }
    if (changed) soon();
  }
  new MutationObserver((ms) => {
    if (!L) return;
    if (!ms.some((x) => [...x.addedNodes].some((n) => n.nodeType === 1 && !(n.matches && n.matches('.leaf, .still, .cast'))))) return;
    lastMut = Date.now();
    if (!raf) raf = requestAnimationFrame(pass);          // before the picture is drawn, so nothing is seen to jump
  }).observe(document.getElementById('book'), { childList: true, subtree: true });
  addEventListener('pagehide', write); addEventListener('beforeunload', write);
  document.addEventListener('visibilitychange', () => { if (document.hidden) write(); });

  window.TwbPlace = {
    enter: (name, l, r) => { chap = name; L = l; R = r; since = new WeakMap(); lastMut = Date.now(); pass(); },
    flush: write
  };
})();
