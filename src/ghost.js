/* The small shut book on its way to another display (mini.js makes the look, desk.rs moves the window with the mouse). */
(() => {
  const k = window.__twbLook || {}, root = document.documentElement;
  root.setAttribute('style', k.style || ''); ['width', 'height'].forEach((x) => root.style.removeProperty(x));
  root.dataset.twbTheme = k.theme || ''; root.dataset.twbMode = k.mode || 'dark';
  document.getElementById('defs').innerHTML = k.defs || '';
  const d = document.createElement('div'); d.className = 'mb'; d.innerHTML = k.html || '';
  document.getElementById('app').replaceWith(d);
})();
