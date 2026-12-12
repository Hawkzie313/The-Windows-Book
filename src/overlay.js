// Translation overlay: only shows what it is sent; text is always set with textContent (never as HTML).
(() => {
  const ovl = document.getElementById('ovl'), box = document.getElementById('lines'), hdr = document.getElementById('hdr');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let last = null;
  function render(d) {
    last = d;
    ovl.style.setProperty('--a', String(Math.max(0.3, Math.min(1, Number(d.opacity) || 0.9))));
    ovl.style.setProperty('--fs', Math.max(9, Math.min(28, Number(d.fontSize) || 14)) + 'px');
    hdr.textContent = String(d.header || '');
    ovl.classList.toggle('compact', window.innerHeight < 70);
    box.replaceChildren();
    const lines = Array.isArray(d.lines) ? d.lines : [];
    if (!lines.length) { box.append(el('div', 'ovl-wait', 'Venter på tekst…')); return; }
    for (const l of lines) {
      const row = el('div', 'ovl-line');
      const lang = l.failed ? '!' : String(l.lang || '?').slice(0, 3).toUpperCase();
      row.append(el('span', 'ovl-tag' + (l.failed ? ' fail' : l.same ? ' same' : ''), lang));
      const t = el('span', 'ovl-txt' + (l.same ? ' same' : ''), String(l.text || ''));
      if (d.showOriginal && !l.same && !l.failed) t.append(el('span', 'ovl-orig', String(l.orig || '')));
      row.append(t);
      box.append(row);
    }
    // never overflow the box: drop the oldest lines, then shrink the text a little if one line is still too tall
    let fs = Math.max(9, Math.min(28, Number(d.fontSize) || 14));
    while (box.scrollHeight > box.clientHeight + 1 && box.children.length > 1) box.firstElementChild.remove();
    while (box.scrollHeight > box.clientHeight + 1 && fs > 9) { fs -= 1; ovl.style.setProperty('--fs', fs + 'px'); }
  }
  window.twb.onData(render);
  window.addEventListener('resize', () => last && render(last));
})();
