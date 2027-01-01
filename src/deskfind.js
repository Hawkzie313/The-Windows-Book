/* The search button of the taskbar in desktop mode: hands the search window (find.js) the book's own list and the theme,
   and opens in the book what was chosen there. */
(() => {
  const D = window.hawkzy && window.hawkzy.desk, root = document.documentElement; let list = [];
  const pack = () => {
    list = window.HawkzyBookSearch.index();
    const s = document.getElementById('book-logo');
    return { items: list.map(({ title, where, words }, i) => ({ title, where, words, i })), style: root.getAttribute('style') || '', theme: root.dataset.twbTheme, mode: root.dataset.twbMode, defs: window.TwbDress.kit.gather().defs, logo: `<svg viewBox="${s.getAttribute('viewBox')}">${s.innerHTML}</svg>` };
  };
  const open = (btn) => { if (!D) return; const r = btn.getBoundingClientRect(), k = window.devicePixelRatio || 1; return D.find(r.left * k, r.top * k, r.width * k, r.height * k, pack()).catch((e) => console.warn('Search', e)); };
  const go = async (i) => { const it = list[i]; if (!it) return; if (window.TwbDesk.away()) await window.TwbDesk.open(); window.HawkzyBookSearch.open(it); };
  if (D && D.onFind) D.onFind(go);
  window.TwbFind = { open, test: { pack, go } };
})();
