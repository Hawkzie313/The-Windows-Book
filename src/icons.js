/* =========================================================
   THE WINDOWS BOOK — program icons in lists
   Any <span class="app-ico" data-icon="C:\…\app.exe"> on any page gets
   that program's icon. The app core reads them in one quick batch and
   remembers them; until then (or without one) the first letter shows.
   ========================================================= */
(() => {
  const cache = new Map();          // path → data URL ('' = this file has no icon)
  let timer = 0, busy = false;

  function paint(el) {
    const url = cache.get(el.dataset.icon);
    if (url === undefined) return false;
    el.classList.add('done');
    if (url) { el.style.backgroundImage = `url("${url}")`; el.classList.add('has'); }
    return true;
  }
  async function run() {
    timer = 0;
    if (busy) { timer = setTimeout(run, 150); return; }
    const api = window.hawkzy && window.hawkzy.winset && window.hawkzy.winset.icons;
    const els = [...document.querySelectorAll('.app-ico[data-icon]:not(.done)')];
    const want = [...new Set(els.filter((el) => !paint(el)).map((el) => el.dataset.icon).filter(Boolean))];
    if (!want.length || !api) { els.forEach((el) => el.classList.add('done')); return; }
    busy = true;
    try { const got = await api(want); want.forEach((p) => cache.set(p, (got && got[p]) || '')); }
    catch { want.forEach((p) => cache.set(p, '')); }
    busy = false;
    document.querySelectorAll('.app-ico[data-icon]:not(.done)').forEach(paint);
  }
  const later = () => { if (!timer) timer = setTimeout(run, 60); };
  new MutationObserver((list) => {
    for (const m of list) for (const n of m.addedNodes) {
      if (n.nodeType === 1 && (n.matches('.app-ico[data-icon]') || n.querySelector('.app-ico[data-icon]'))) return later();
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** the icon box for a list row: the program's icon, or its first letter */
  window.HawkzyIcon = (path, name) => `<span class="app-ico" ${path ? `data-icon="${esc(path)}"` : ''}><b>${esc((String(name || '?').trim()[0] || '?').toUpperCase())}</b></span>`;
})();
