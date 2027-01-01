/* =========================================================
   The search at the taskbar in desktop mode: the book's own things
   first, then programs, Windows' settings and your files (find.rs).
   ========================================================= */
(() => {
  const T = window.__TAURI__, call = (c, a) => T.core.invoke(c, a), $ = (i) => document.getElementById(i);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const box = $('box'), inp = $('q'), out = $('out'), root = document.documentElement;
  const COG = '<svg class="ln" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100"/><circle cx="12" cy="12" r="6"/></svg>';
  let data = { book: null, apps: [], pages: [] }, hits = [], pos = 0, files = [], fq = '', timer = 0, pics = {}, logo = '';

  const words = (q) => q.toLowerCase().split(/\s+/).filter(Boolean);
  // names that start with what you typed first, then words inside that do, then the rest
  const rank = (q, list, name, more) => {
    const w = words(q); if (!w.length) return [];
    return list.map((x) => {
      const n = name(x).toLowerCase(), m = more ? more(x).toLowerCase() : ''; let s = 0;
      for (const y of w) { const at = n.indexOf(y); if (at === 0) s += 8; else if (at > 0 && /[^\p{L}\d]/u.test(n[at - 1])) s += 5; else if (at > 0) s += 2; else if (m.split(' ').some((z) => z.startsWith(y))) s += 1; else return null; }
      if (/uninstall|readme|website|help|documentation/.test(n)) s -= 4;
      return { x, s: s - n.length / 200 };
    }).filter(Boolean).sort((a, b) => b.s - a.s).map((r) => r.x);
  };
  function look(q) {
    const B = data.book && data.book.items || [], g = [];
    if (!q) { g.push(['The Windows Book', B.filter((b) => b.where.startsWith('Chapter')).map((b) => ({ kind: 'book', id: b.i, t: b.title, s: b.where, ic: logo }))]); return g; }
    // the book first. Only when nothing in the book is called that, and a program is, the program goes before what the book says about it
    const all = window.HawkzyBookSearch.find(q, B), w = words(q), named = all.filter((b) => w.some((x) => b.title.toLowerCase().includes(x))), told = all.filter((b) => !named.includes(b));
    const progs = rank(q, data.apps, (a) => a[0]), P = ['Programs', progs.slice(0, 6).map((a) => ({ kind: 'app', id: a[1], t: a[0], s: 'Program' }))];
    const K = ['The Windows Book', [...named, ...told.slice(0, 3)].slice(0, 6).map((b) => ({ kind: 'book', id: b.i, t: b.title, s: b.where, ic: logo }))];
    g.push(...(!named.length && progs[0] && progs[0][0].toLowerCase().startsWith(w[0]) ? [P, K] : [K, P]));
    g.push(['Windows settings', rank(q, data.pages, (p) => p[0], (p) => p[2]).slice(0, 5).map((p) => ({ kind: 'page', id: p[1], t: p[0], s: 'Windows', ic: COG }))]);
    g.push(['Your files', (fq === q ? files : []).map((f) => ({ kind: 'file', id: f.p, t: f.n, s: f.d, folder: true }))]);
    return g;
  }
  function draw(keep) {
    const q = inp.value.trim(), was = keep && hits[pos] && hits[pos].kind + hits[pos].id, g = look(q).filter((x) => x[1].length);
    hits = g.flatMap((x) => x[1]); pos = Math.max(0, was ? hits.findIndex((h) => h.kind + h.id === was) : 0);
    let n = 0;
    out.innerHTML = g.map(([t, l]) => `<h3>${t}</h3>` + l.map((h) => { const i = n++; return `<div class="fnd-hit" role="option" id="h${i}" data-i="${i}"><span class="fnd-ic" data-ic="${esc(h.id)}">${h.ic || (pics[h.id] ? `<img src="${pics[h.id]}" alt="">` : '')}</span><span class="fnd-tx"><b>${esc(h.t)}</b><small>${esc(h.s)}</small></span>${h.folder ? '<button data-dir tabindex="-1">Show in folder</button>' : ''}</div>`; }).join('')).join('')
      || `<p class="fnd-none">${fq === q || q.length < 2 ? `Nothing found for “${esc(q)}”.` : 'Searching your files…'}</p>`;
    mark(!keep);
    const need = hits.filter((h) => !h.ic && pics[h.id] === undefined).map((h) => h.id);
    if (need.length) { need.forEach((i) => (pics[i] = '')); call('find_icons', { ids: need }).then((r) => { Object.assign(pics, r); out.querySelectorAll('[data-ic]').forEach((e) => { const u = r[e.dataset.ic]; if (u) e.innerHTML = `<img src="${u}" alt="">`; }); }).catch(() => need.forEach((i) => delete pics[i])); }
  }
  function mark(top) {
    out.querySelectorAll('.fnd-hit').forEach((e, i) => { e.classList.toggle('on', i === pos); e.setAttribute('aria-selected', i === pos); });
    const e = out.querySelector('.on'); inp.setAttribute('aria-activedescendant', e ? e.id : '');
    if (top) out.scrollTop = 0; else if (e) e.scrollIntoView({ block: 'nearest' });
  }
  const open = (h, dir) => h && call('find_open', { kind: dir ? 'folder' : h.kind, id: String(h.id) }).catch((e) => { out.insertAdjacentHTML('afterbegin', `<p class="fnd-none" role="alert">${esc((e && e.message) || e)}</p>`); });
  const typed = () => {
    const q = inp.value.trim(); draw(); clearTimeout(timer);
    if (q.length < 2) return;
    timer = setTimeout(async () => { const r = await call('find_files', { q }).catch(() => []); if (!r || inp.value.trim() !== q) return; files = r; fq = q; draw(true); }, 160);
  };
  inp.addEventListener('input', typed);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); if (inp.value) { inp.value = ''; typed(); } else call('find_hide'); }
    else if (hits.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); pos = (pos + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; mark(); }
    else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); open(hits[pos], e.ctrlKey && hits[pos] && hits[pos].folder); }
    else if (e.key === 'Tab') e.preventDefault();
  });
  out.addEventListener('click', (e) => { const h = e.target.closest('.fnd-hit'); if (h) open(hits[+h.dataset.i], !!e.target.closest('[data-dir]')); });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('blur', () => call('find_hide'));             // you clicked somewhere else
  async function start() {
    inp.value = ''; fq = ''; files = []; pos = 0;
    data = await call('find_list');
    const b = data.book || {};
    if (b.style != null) { root.setAttribute('style', b.style); ['zoom', 'width', 'height'].forEach((k) => root.style.removeProperty(k)); root.dataset.twbTheme = b.theme; root.dataset.twbMode = b.mode; }
    logo = b.logo || ''; $('defs').innerHTML = b.defs || ''; box.hidden = false; draw(); inp.focus();
  }
  T.event.listen('find:open', start); start();
})();
