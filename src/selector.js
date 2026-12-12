// Area / point picker: drag a box (or click a spot). Esc or right-click cancels.
(() => {
  const mode = (window.__TWB_PICK || new URLSearchParams(location.search).get('mode')) === 'point' ? 'point' : 'area';
  const box = document.getElementById('box'), size = document.getElementById('size'), help = document.getElementById('help'), cross = document.getElementById('cross');
  if (mode === 'point') help.innerHTML = 'Click the spot the autoclicker should click · <b>Esc</b> or right-click cancels';
  let start = null, sent = false;
  const finish = (r) => { if (sent) return; sent = true; r ? window.twb.done(r) : window.twb.cancel(); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(null); });
  document.addEventListener('contextmenu', (e) => { e.preventDefault(); finish(null); });
  document.addEventListener('mousemove', (e) => {
    if (mode === 'point') { cross.hidden = false; cross.style.left = e.clientX + 'px'; cross.style.top = e.clientY + 'px'; return; }
    if (!start) return;
    const x = Math.min(start.x, e.clientX), y = Math.min(start.y, e.clientY), w = Math.abs(e.clientX - start.x), h = Math.abs(e.clientY - start.y);
    Object.assign(box.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    size.textContent = `${Math.round(w)} × ${Math.round(h)}`;
  });
  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (mode === 'point') return finish({ x: e.clientX, y: e.clientY });
    start = { x: e.clientX, y: e.clientY };
    box.hidden = false; help.hidden = true; document.body.classList.add('dragging');
    Object.assign(box.style, { left: start.x + 'px', top: start.y + 'px', width: '0px', height: '0px' });
  });
  document.addEventListener('mouseup', (e) => {
    if (mode !== 'area' || !start || e.button !== 0) return;
    const x = Math.min(start.x, e.clientX), y = Math.min(start.y, e.clientY), w = Math.abs(e.clientX - start.x), h = Math.abs(e.clientY - start.y);
    start = null;
    if (w < 8 || h < 8) { box.hidden = true; help.hidden = false; document.body.classList.remove('dragging'); return; }   // too small: try again
    finish({ x, y, w, h });
  });
})();
