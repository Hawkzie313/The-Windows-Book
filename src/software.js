/* =========================================================
   CHAPTER — Software: the book's own programs
   Recorder and Video edit (moved here from Handy Tools, unchanged), Coding,
   Photo edit, Screenshots, Reader, Writy, Mathy and Torrent.
   Left page: the tabs and each tool's panel (files, tools, settings).
   Right page: the work itself. "⤢ Full page" spreads the work over both pages.
   Each tool registers itself in window.SoftTools[id] = { left, right, mount, shown }.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  /* ---------- shared helpers for the tools ---------- */
  const T = window.TwbSoft = {
    esc, load, save,
    api: () => (window.hawkzy && window.hawkzy.soft) || null,
    snip: () => (window.hawkzy && window.hawkzy.snip) || null,
    toast(msg, icon, from) {
      const box = document.getElementById('app'); if (!box) return;
      let w = box.querySelector('.hz-toasts'); if (!w) { w = document.createElement('div'); w.className = 'hz-toasts'; box.appendChild(w); }
      const el = document.createElement('div'); el.className = 'hz-toast';
      el.innerHTML = `<span class="nt-ico" style="--c:#d4a640">${esc(icon || '✓')}</span><div><small>${esc(from || 'Software')}</small><b>${esc(msg)}</b></div>`;
      w.appendChild(el); setTimeout(() => el.classList.add('out'), 3800); setTimeout(() => el.remove(), 4400);
    },
    // a right-click / drop-down menu in the book's style: items [label, fn, {disabled, kbd}] or '-' for a line
    menu(x, y, items) {
      document.querySelectorAll('.sw-ctx').forEach((m) => m.remove());
      const m = document.createElement('div'); m.className = 'fx-menu sw-ctx';
      m.innerHTML = items.map((it, i) => (it === '-' ? '<hr>' : `<button data-i="${i}" ${it[2] && it[2].disabled ? 'disabled' : ''}>${esc(it[0])}${it[2] && it[2].kbd ? `<kbd>${esc(it[2].kbd)}</kbd>` : ''}</button>`)).join('');
      document.body.appendChild(m);
      const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1, r = m.getBoundingClientRect();
      m.style.left = Math.max(4, Math.min(x / z, innerWidth / z - r.width / z - 8)) + 'px';
      m.style.top = Math.max(4, Math.min(y / z, innerHeight / z - r.height / z - 8)) + 'px';
      const off = (ev) => { if (ev.type === 'keydown' || !m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', off, true); } };
      setTimeout(() => { document.addEventListener('pointerdown', off, true); document.addEventListener('keydown', off, true); });
      m.onclick = (ev) => { const b = ev.target.closest('[data-i]'); if (!b || b.disabled) return; m.remove(); const it = items[+b.dataset.i]; it[1] && it[1](); };
      return m;
    },
    // a small window in the book's style (prompt / confirm): fields [{key,label,value,type,options}]
    ask(title, fields, okText) {
      return new Promise((res) => {
        const el = document.createElement('div'); el.className = 'twb-ask sw-ask';
        el.innerHTML = `<div class="twb-ask-card"><div class="fx-phead"><h3>${esc(title)}</h3><button class="ico sw-askx" title="Close (Esc)">×</button></div>
          <div class="frm">${(fields || []).map((f) => `<label>${esc(f.label)}${f.options ? `<select data-k="${esc(f.key)}">${f.options.map((o) => `<option value="${esc(o[0])}" ${String(o[0]) === String(f.value) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`
            : `<input data-k="${esc(f.key)}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} spellcheck="false">`}</label>`).join('')}</div>
          <div class="fx-pfoot"><span></span><span><button class="chip sw-askc">Cancel</button> <button class="gold-btn sm sw-asko">${esc(okText || 'OK')}</button></span></div></div>`;
        const done = (v) => { document.removeEventListener('keydown', key, true); el.remove(); res(v); };
        const val = () => { const o = {}; el.querySelectorAll('[data-k]').forEach((i) => { o[i.dataset.k] = i.value; }); return o; };
        const key = (e) => { e.stopPropagation(); if (e.key === 'Escape') done(null); if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); done(val()); } };
        el.querySelector('.sw-askx').onclick = () => done(null); el.querySelector('.sw-askc').onclick = () => done(null); el.querySelector('.sw-asko').onclick = () => done(val());
        el.addEventListener('mousedown', (e) => { if (e.target === el) done(null); });
        document.addEventListener('keydown', key, true); document.body.appendChild(el);
        setTimeout(() => { const f = el.querySelector('[data-k]'); if (f) { f.focus(); f.select && f.select(); } else el.querySelector('.sw-asko').focus(); }, 30);
      });
    },
    b64ToBytes(b) { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; },
    bytesToB64(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); },
    // Open… (or, outside the app, the browser's own file picker so the tools can be tried)
    async open(kind, accept) {
      const a = T.api();
      if (a) return a.open(kind);
      return new Promise((res) => {
        const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept;
        i.onchange = async () => {
          const f = i.files[0]; if (!f) return res(null);
          const ext = (f.name.split('.').pop() || '').toLowerCase();
          const text = kind === 'code' || ['txt', 'html', 'htm', 'md', 'csv', 'tsv'].includes(ext);
          res(text ? { name: f.name, ext, text: await f.text(), enc: 'UTF-8', size: f.size } : { name: f.name, ext, b64: T.bytesToB64(new Uint8Array(await f.arrayBuffer())), size: f.size });
        };
        i.click();
      });
    },
    // Save / Save as; outside the app it downloads the file instead
    async saveFile(o) {
      const a = T.api();
      if (a) return a.save(o);
      const blob = o.b64 != null ? new Blob([T.b64ToBytes(o.b64)]) : new Blob([o.text || '']);
      const u = URL.createObjectURL(blob), x = document.createElement('a'); x.href = u; x.download = o.name || 'file'; x.click(); setTimeout(() => URL.revokeObjectURL(u), 4000);
      return { name: o.name, path: '' };
    },
    // spread a tool's work over both pages (and back): the panel moves out of the page while it is spread
    full(el, on) {
      if (!el) return;
      if (on === undefined) on = !el.classList.contains('sw-full');
      if (on === el.classList.contains('sw-full')) return;
      const host = document.getElementById('app') || document.body;
      if (on) {
        const ph = document.createComment('sw-full'); el.parentNode.insertBefore(ph, el); el._ph = ph;
        el.classList.add('sw-full'); host.appendChild(el);
        const place = () => {
          if (!ph.isConnected) { stop(); el.remove(); return; }   // the chapter was closed meanwhile
          const bk = document.getElementById('book'), z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
          const r = (bk || host).getBoundingClientRect();
          Object.assign(el.style, { left: r.left / z + 10 + 'px', top: r.top / z + 8 + 'px', width: r.width / z - 20 + 'px', height: r.height / z - 16 + 'px' });
        };
        const tick = setInterval(() => { if (!ph.isConnected) place(); }, 400);
        const key = (e) => { if (e.key === 'Escape' && !document.querySelector('.twb-ask')) { e.stopPropagation(); T.full(el, false); } };
        const stop = () => { clearInterval(tick); removeEventListener('resize', place); document.removeEventListener('keydown', key, true); };
        el._stop = stop; place(); addEventListener('resize', place); document.addEventListener('keydown', key, true);
        const b = el.querySelector('.sw-fullbtn'); if (b) { b.textContent = '⤡'; b.title = 'Back to the book (Esc)'; }
      } else {
        el._stop && el._stop(); el.classList.remove('sw-full'); el.style.cssText = '';
        if (el._ph && el._ph.isConnected) el._ph.replaceWith(el); else el.remove();
        const b = el.querySelector('.sw-fullbtn'); if (b) { b.textContent = '⤢'; b.title = 'Full page — use both pages'; }
      }
      document.body.classList.toggle('sw-full-on', !!document.querySelector('.sw-full'));
      el.dispatchEvent(new CustomEvent('sw-resize'));
    },
    // hand a file from one tool to another (Screenshots → Photo edit)
    go(tool, payload) { pending[tool] = payload; pick(tool); const i = (window.HawkzyMenus || []).findIndex((m) => m.name === 'Software'); if (i >= 0 && window.HawkzyGo) window.HawkzyGo(i); else if (L) setTool(tool); }
  };
  /* ---------- ZIP (for .docx and .xlsx): read and write, deflate by the browser itself ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u) => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const pipe = async (u, stream) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(stream)).arrayBuffer());
  T.zip = {
    // → Map of name → bytes
    async read(u) {
      const dv = new DataView(u.buffer, u.byteOffset, u.byteLength), out = new Map();
      let e = u.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
      if (e < 0) throw new Error('Not a ZIP file (the file may be damaged)');
      const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
      for (let i = 0; i < n; i++) {
        if (dv.getUint32(p, true) !== 0x02014b50) break;
        const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
        const name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
        const lo = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
        const data = u.subarray(lo, lo + csize);
        if (!name.endsWith('/')) out.set(name, method === 0 ? data.slice() : method === 8 ? await pipe(data, new DecompressionStream('deflate-raw')) : new Uint8Array());
        p += 46 + nl + xl + cl;
      }
      return out;
    },
    // files: [[name, string | bytes]] → bytes
    async write(files) {
      const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
      const d = new Date(), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
      for (const [name, v] of files) {
        const raw = typeof v === 'string' ? enc.encode(v) : v, nm = enc.encode(name), crc = crc32(raw);
        const z = raw.length > 64 ? await pipe(raw, new CompressionStream('deflate-raw')) : raw, method = z === raw ? 0 : 8;
        const h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, method, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true);
        h.setUint32(14, crc, true); h.setUint32(18, z.length, true); h.setUint32(22, raw.length, true); h.setUint16(26, nm.length, true);
        parts.push(new Uint8Array(h.buffer), nm, z);
        const c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, method, true); c.setUint16(12, tm, true); c.setUint16(14, dt, true);
        c.setUint32(16, crc, true); c.setUint32(20, z.length, true); c.setUint32(24, raw.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
        cen.push(new Uint8Array(c.buffer), nm);
        off += 30 + nm.length + z.length;
      }
      const clen = cen.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22));
      e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, clen, true); e.setUint32(16, off, true);
      const all = [...parts, ...cen, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((a, x) => a + x.length, 0));
      let p = 0; for (const x of all) { out.set(x, p); p += x.length; }
      return out;
    },
  };
  T.xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
  T.xesc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

  /* ---------- printing: what is in `host`, nothing else, through Windows' print window ---------- */
  window.TwbPrint = (host) => {
    document.querySelectorAll('.twb-print').forEach((x) => x !== host && x.remove());
    host.classList.add('twb-print'); document.body.appendChild(host); document.body.classList.add('twb-printing');
    const done = () => { document.body.classList.remove('twb-printing'); host.remove(); removeEventListener('afterprint', done); };
    addEventListener('afterprint', done);
    Promise.all([...host.querySelectorAll('img')].map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })))).then(() => setTimeout(() => { window.print(); setTimeout(() => document.body.classList.contains('twb-printing') && done(), 1500); }, 60));
  };

  const pending = {};
  T.take = (tool) => { const p = pending[tool]; delete pending[tool]; return p; };

  /* ---------- the chapter ---------- */
  const TABS = [['rec', '●', 'Recorder'], ['cut', '✂', 'Video edit'], ['code', '⌨', 'Coding'], ['photo', '◐', 'Photo edit'],
    ['pdf', '▤', 'Reader'], ['word', '¶', 'Writy'], ['excel', '▦', 'Mathy'], ['tor', '⇣', 'Torrent'], ['ddu', '⌫', 'DDU'], ['rain', '❖', 'Rainmeter']];
  const tools = () => window.SoftTools || {};
  let tool = load('twb-soft-tool', 'code'), L = null, R = null;
  if (!TABS.some((t) => t[0] === tool)) tool = 'code';
  const mod = (t) => (t === 'rec' ? window.HandyRec : t === 'cut' ? window.HandyVideo : tools()[t]);

  function left() {
    return `<div class="planner conv soft" data-tool="${tool}">
      <div class="pl-head"><span class="chap-num">Chapter VIII</span><h2 class="chap-title small">Software</h2></div>
      <div class="tool-tabs soft-tabs">${TABS.map(([k, i, n]) => `<button class="tool-tab" data-t="${k}"><span>${i}</span> ${n}</button>`).join('')}</div>
      ${TABS.map(([k]) => (mod(k) && mod(k).left ? mod(k).left() : '')).join('')}
    </div>`;
  }
  function right() {
    return `<div class="planner conv soft" data-tool="${tool}">${TABS.map(([k]) => (mod(k) && mod(k).right ? mod(k).right() : '')).join('')}</div>`;
  }
  function setTool(t) {
    if (!TABS.some((x) => x[0] === t)) t = 'code';
    const was = tool;
    tool = t; save('twb-soft-tool', t);
    if (!L) return;
    [L, R].forEach((p) => { const c = p.querySelector('.conv'); if (c) c.dataset.tool = t; });
    L.querySelectorAll('.soft-tabs .tool-tab').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    document.querySelectorAll('.sw-full').forEach((el) => T.full(el, false));
    if (was !== t && mod(was) && mod(was).shown) mod(was).shown(false);
    if (mod(t) && mod(t).shown) mod(t).shown(true, T.take(t));
  }
  function mount(l, r) {
    L = l; R = r;
    document.querySelectorAll('.sw-full').forEach((el) => T.full(el, false));
    L.querySelectorAll('.soft-tabs .tool-tab').forEach((b) => (b.onclick = () => setTool(b.dataset.t)));
    TABS.forEach(([k]) => { try { const m = mod(k); if (m && m.mount) m.mount(L, R); } catch (e) { console.error('Software', k, e); } });
    R.querySelectorAll('.panes[data-split]').forEach((p) => window.HawkzySplit && window.HawkzySplit(p));
    setTool(tool);
  }
  // open a tool from outside (tray, keybinds): shown now if the chapter is open, else when it opens
  function pick(t) { tool = t; save('twb-soft-tool', t); if (L && L.isConnected) setTool(t); }
  window.MenuSoftware = { left, right, mount, pick, tabs: TABS };
})();
