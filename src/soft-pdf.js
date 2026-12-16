/* =========================================================
   Software › PDF reader — read PDF files and fill in PDF forms
   Pages, zoom, rotate, search, the document's own contents list, and forms:
   type in the fields, tick the boxes, then Save (or Save as) keeps what you
   filled in inside the PDF. Print prints the pages as they look now.
   Drawn by pdf.js (Mozilla, Apache 2.0), kept in the book: nothing goes online.
   ========================================================= */
(function () {
  const T = () => window.TwbSoft;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const V = 'vendor/pdfjs/';
  const abs = (p) => new URL(V + p, location.href).href;   // the worker reads these, from its own folder
  let lib = null, vw = null, loading = null;
  async function libs() {
    if (lib) return;
    if (!loading) loading = (async () => {
      if (!document.querySelector('link[data-pdfcss]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = V + 'pdf_viewer.css'; l.dataset.pdfcss = '1'; document.head.appendChild(l); }
      lib = await import('./' + V + 'pdf.min.mjs');
      lib.GlobalWorkerOptions.workerSrc = V + 'pdf.worker.min.mjs';
      globalThis.pdfjsLib = lib;
      vw = await import('./' + V + 'pdf_viewer.mjs');
    })();
    await loading;
  }

  const opt = Object.assign({ scroll: 0, spread: 0, look: '', dzoom: 'auto', color: '#1a3fbf', size: 3 }, (() => { try { return JSON.parse(localStorage.getItem('twb-pdf-opt') || '{}'); } catch { return {}; } })());
  const saveOpt = () => { try { localStorage.setItem('twb-pdf-opt', JSON.stringify(opt)); } catch {} };
  let ui = null, edMode = 0;
  const S = { doc: null, name: '', path: '', pages: 0, page: 1, scale: 'auto', fields: 0, outline: null, changed: false, q: '', count: '', rot: 0 };
  let box, side, cont, viewer, bus, links, finder;
  const q = (c) => box.querySelector(c);

  function left() {
    return `<section class="pane only-pdf sw-side pdf-side">
      <div class="sw-btnrow"><button class="gold-btn sm pdf-open">Open…</button><button class="chip pdf-save" title="Save what you filled in (Ctrl+S)">Save</button><button class="chip pdf-saveas">Save as…</button><button class="chip pdf-print" title="Print (Ctrl+P)">⎙ Print</button></div>
      <div class="pdf-info"></div>
      <h4 class="sw-h">Mark up</h4>
      <div class="pdf-tools">${[['0', '⬚', 'Select', 'Pick, move or delete what you added'], ['3', 'T', 'Text', 'Click on a page and type'], ['15', '✎', 'Draw', 'Draw with the mouse or a pen'], ['9', '▮', 'Highlight', 'Mark text like a highlighter'], ['13', '🖼', 'Picture', 'Click a page, then pick a picture']].map(([m, i, n, d]) => `<button class="pdf-tool" data-ed="${m}" title="${d}"><b>${i}</b><span>${n}</span></button>`).join('')}</div>
      <div class="pdf-edopts">
        <label class="pdf-col">Colour<input type="color" class="pdf-color" value="#1a3fbf"></label>
        <label class="pdf-thick">Size<input type="range" class="pdf-size" min="1" max="20" value="3"><output>3</output></label>
        <button class="chip sm pdf-undo" title="Undo (Ctrl+Z)">↶ Undo</button>
      </div>
      <h4 class="sw-h">Signatures</h4>
      <div class="pdf-signs"></div>
      <h4 class="sw-h">Pages</h4>
      <div class="pdf-pgtools">${[['del', '🗑 Delete this page'], ['delr', 'Delete pages…'], ['up', '↑ Move page up'], ['down', '↓ Move page down'], ['ext', '⇪ Pages to a new PDF…'], ['merge', '＋ Add another PDF'], ['dup', '⧉ Copy this page']].map(([k, n]) => `<button class="chip pdf-pt" data-pt="${k}">${n}</button>`).join('')}</div>
      <h4 class="sw-h">Settings</h4>
      <div class="frm two pdf-set">
        <label>Scrolling<select class="pdf-scroll"><option value="0">Down</option><option value="1">Sideways</option><option value="2">Rows</option><option value="3">One page at a time</option></select></label>
        <label>Pages side by side<select class="pdf-spread"><option value="0">One</option><option value="1">Two (book, odd)</option><option value="2">Two (even)</option></select></label>
        <label>Page look<select class="pdf-look"><option value="">As printed</option><option value="dark">Dark</option><option value="sepia">Warm paper</option><option value="gray">Grey</option></select></label>
        <label>Start at<select class="pdf-dzoom"><option value="auto">Automatic</option><option value="page-fit">Whole page</option><option value="page-width">Page width</option><option value="1">100 %</option></select></label>
      </div>
      <h4 class="sw-h">Contents</h4><div class="pdf-outline sw-list"></div>
      <h4 class="sw-h">Recent</h4><div class="pdf-recent sw-list"></div>
    </section>`;
  }
  function right() {
    return `<section class="pane grow only-pdf sw-work pdf-box">
      <div class="sw-bar pdf-bar">
        <button class="ico pdf-prev" title="Previous page">‹</button><input class="pdf-pg" value="1" title="Page"><span class="pdf-of">/ 0</span><button class="ico pdf-next" title="Next page">›</button>
        <span class="ph-sep"></span>
        <button class="ico pdf-zout" title="Smaller (Ctrl −)">−</button><select class="pdf-zoom"><option value="auto">Automatic</option><option value="page-fit">Whole page</option><option value="page-width">Page width</option>${[50, 75, 100, 125, 150, 200, 300].map((z) => `<option value="${z / 100}">${z} %</option>`).join('')}<option value="custom" hidden></option></select><button class="ico pdf-zin" title="Bigger (Ctrl +)">＋</button>
        <button class="ico pdf-rot" title="Turn the pages">⟳</button>
        <span class="ph-grow"></span>
        <input class="pdf-q" placeholder="Search in the PDF" spellcheck="false"><span class="pdf-count"></span><button class="ico pdf-qprev" title="Previous">↑</button><button class="ico pdf-qnext" title="Next">↓</button>
        <button class="ico sw-fullbtn" title="Full page — use both pages">⤢</button>
      </div>
      <div class="pdf-formbar" hidden>✎ <span></span></div>
      <div class="pdf-wrap"><div class="pdf-cont" tabindex="0"><div class="pdfViewer"></div></div>
        <div class="pdf-empty sw-emptybig"><b>▤</b><p>Open a PDF to read it or fill in its form.</p><p><button class="gold-btn sm pdf-open">Open a PDF…</button></p></div></div>
    </section>`;
  }

  function info() {
    if (!side) return;
    side.querySelector('.pdf-info').innerHTML = S.doc ? `<div class="pdf-meta"><div class="pdf-mh"><b title="${esc(S.path || S.name)}">${esc(S.name)}${S.changed ? ' ●' : ''}</b><button class="ico sm pdf-ren" title="Rename${S.path ? ' the file' : ''}">✎</button><button class="ico sm pdf-close" title="Close this PDF">×</button></div><small>${S.pages} ${S.pages === 1 ? 'page' : 'pages'}${S.title ? ' · ' + esc(S.title) : ''}</small>${S.fields ? `<small class="pdf-form">✎ A form with ${S.fields} ${S.fields === 1 ? 'field' : 'fields'} — click one to fill it in</small>` : ''}</div>` : '<p class="sw-empty">No PDF open.</p>';
    const ol = side.querySelector('.pdf-outline');
    const walk = (items, d) => items.map((it, i) => `<div class="sw-li pdf-ol" style="padding-left:${6 + d * 12}px" data-ol="${esc(JSON.stringify(it.dest || null))}" title="${esc(it.title)}"><span class="sw-lin">${esc(it.title)}</span></div>${it.items && it.items.length && d < 3 ? walk(it.items, d + 1) : ''}`).join('');
    ol.innerHTML = S.outline && S.outline.length ? walk(S.outline, 0) : S.doc ? Array.from({ length: Math.min(S.pages, 300) }, (_, i) => `<div class="sw-li pdf-pgli ${i + 1 === S.page ? 'on' : ''}" data-pg="${i + 1}"><span class="sw-lin">Page ${i + 1}</span></div>`).join('') : '';
    box.classList.toggle('pdf-has', !!S.doc);
    side.querySelectorAll('.pdf-tool').forEach((b) => { b.classList.toggle('on', +b.dataset.ed === edMode); b.disabled = !S.doc; });
    ptState();
    side.querySelector('.pdf-edopts').hidden = !S.doc || !edMode || edMode === 13;
    signs();
    const fb = q('.pdf-formbar'); fb.hidden = !S.fields; fb.querySelector('span').textContent = S.changed ? 'You filled in the form — Save keeps it in the PDF.' : 'This PDF has a form: click a field to type in it.';
    q('.pdf-of').textContent = '/ ' + S.pages; q('.pdf-pg').value = S.page;
  }
  async function recent() {
    if (!side) return; const el = side.querySelector('.pdf-recent'), a = T().api();
    const list = a ? await a.recent('pdf').catch(() => []) : [];
    el.innerHTML = list.length ? list.slice(0, 8).map((f) => `<div class="sw-li ${f.exists ? '' : 'gone'}" data-path="${esc(f.path)}" title="${esc(f.path)}"><span class="sw-lin">${esc(f.name)}</span><button class="ico sm" data-forget="${esc(f.path)}" title="Remove from the list">×</button></div>`).join('') : '<p class="sw-empty">PDFs you open show here.</p>';
  }

  async function setup() {
    await libs();
    if (viewer) return;
    bus = new vw.EventBus();
    links = new vw.PDFLinkService({ eventBus: bus, externalLinkTarget: vw.LinkTarget.BLANK });
    finder = new vw.PDFFindController({ eventBus: bus, linkService: links });
    viewer = new vw.PDFViewer({ container: cont, viewer: cont.querySelector('.pdfViewer'), eventBus: bus, linkService: links, findController: finder, annotationMode: lib.AnnotationMode.ENABLE_FORMS, textLayerMode: 1, removePageBorders: false });
    links.setViewer(viewer);
    bus.on('pagesinit', () => { viewer.currentScaleValue = S.scale; applyView(); });
    bus.on('annotationeditoruimanager', (e) => { ui = e.uiManager; });
    bus.on('annotationeditormodechanged', (e) => { edMode = e.mode; info(); });
    bus.on('pagechanging', (e) => { S.page = e.pageNumber; q('.pdf-pg').value = S.page; side && side.querySelectorAll('.pdf-pgli').forEach((x) => x.classList.toggle('on', +x.dataset.pg === S.page)); ptState(); });
    bus.on('scalechanging', (e) => { const z = q('.pdf-zoom'); const v = String(e.presetValue || e.scale); if ([...z.options].some((o) => o.value === v)) z.value = v; else { const c = z.querySelector('[value="custom"]'); c.textContent = Math.round(e.scale * 100) + ' %'; z.value = 'custom'; } });
    bus.on('updatefindmatchescount', (e) => { const m = e.matchesCount; q('.pdf-count').textContent = S.q ? (m.total ? `${m.current} of ${m.total}` : 'No results') : ''; });
    bus.on('updatefindcontrolstate', (e) => { if (e.matchesCount) { const m = e.matchesCount; q('.pdf-count').textContent = S.q ? (m.total ? `${m.current} of ${m.total}` : 'No results') : ''; } });
  }
  async function openBytes(bytes, name, path, keepPage) {
    if (S.changed && !keepPage) { const r = await T().ask('Open another PDF?', [{ key: 'w', label: `You filled in ${S.name} but did not save it`, value: 'drop', options: [['drop', 'Open it and drop what I filled in'], ['keep', 'Keep this one']] }], 'OK'); if (!r || r.w === 'keep') return; }
    try {
      await setup();
      const task = lib.getDocument({ data: bytes, cMapUrl: abs('cmaps/'), cMapPacked: true, standardFontDataUrl: abs('standard_fonts/'), wasmUrl: abs('wasm/'), isEvalSupported: false, enableXfa: true, useWorkerFetch: true });
      task.onPassword = async (give, why) => {
        const r = await T().ask(why === 2 ? 'Wrong password — try again' : 'This PDF has a password', [{ key: 'p', label: 'Password', type: 'password', value: '' }], 'Open');
        if (r) give(r.p); else task.destroy();
      };
      const doc = await task.promise;
      if (S.doc) { try { await S.doc.destroy(); } catch {} }
      S.doc = doc; S.name = name || 'Document.pdf'; S.path = path || ''; S.pages = doc.numPages; S.page = keepPage ? Math.min(keepPage, doc.numPages) : 1; S.changed = !!keepPage; S.rot = 0; edMode = 0;
      if (!keepPage) S.scale = opt.dzoom;
      viewer.setDocument(doc); links.setDocument(doc, null);
      const meta = await doc.getMetadata().catch(() => null); S.title = meta && meta.info && meta.info.Title && meta.info.Title !== S.name ? String(meta.info.Title).slice(0, 80) : '';
      S.outline = await doc.getOutline().catch(() => null);
      const fo = await doc.getFieldObjects().catch(() => null); S.fields = fo ? Object.keys(fo).length : 0;
      if (!S.fields) for (let i = 1; i <= Math.min(doc.numPages, 30); i++) { const an = await (await doc.getPage(i)).getAnnotations().catch(() => []); S.fields += an.filter((a) => a.fieldType).length; }
      doc.annotationStorage.onSetModified = () => { S.changed = true; info(); };
      doc.annotationStorage.onResetModified = () => { S.changed = false; info(); };
      if (keepPage) { const go = () => { viewer.currentPageNumber = S.page; bus.off('pagesloaded', go); }; bus.on('pagesloaded', go); }
      info(); recent();
    } catch (e) { T().toast(/password/i.test(String(e && e.name)) ? 'Not opened' : 'Could not open that PDF: ' + (e.message || e), '!'); }
  }
  async function openPdf() {
    let f; try { f = await T().open('pdf', 'application/pdf'); } catch (e) { return T().toast(String(e.message || e), '!'); }
    if (f) openBytes(T().b64ToBytes(f.b64), f.name, f.path);
  }
  async function savePdf(as) {
    if (!S.doc) return;
    let bytes; try { bytes = await S.doc.saveDocument(); } catch (e) { return T().toast('Could not make the PDF: ' + (e.message || e), '!'); }
    let r; try { r = await T().saveFile({ kind: 'pdf', path: as ? null : S.path, name: S.name, b64: T().bytesToB64(bytes), ext: ['pdf'] }); } catch (e) { return T().toast('Could not save: ' + (e.message || e), '!'); }
    if (!r) return;
    S.path = r.path || S.path; S.name = r.name || S.name; S.changed = false; S.doc.annotationStorage.resetModified && S.doc.annotationStorage.resetModified(); info(); recent(); T().toast(`Saved ${S.name}`, '✓');
  }
  // print: each page drawn as a picture (with what you filled in), then Windows' print window
  async function printPdf() {
    if (!S.doc) return;
    T().toast(`Getting ${S.pages} ${S.pages === 1 ? 'page' : 'pages'} ready to print…`, '⎙');
    const host = document.createElement('div'); host.className = 'twb-print';
    for (let i = 1; i <= S.pages; i++) {
      const pg = await S.doc.getPage(i), vp = pg.getViewport({ scale: 2, rotation: (pg.rotate + S.rot) % 360 });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      await pg.render({ canvasContext: c.getContext('2d'), viewport: vp, annotationMode: lib.AnnotationMode.ENABLE_STORAGE, printAnnotationStorage: S.doc.annotationStorage }).promise;
      const img = new Image(); img.src = c.toDataURL('image/jpeg', 0.92); host.appendChild(img);
    }
    window.TwbPrint(host);
  }
  function find(prev) {
    if (!viewer || !S.q) { q('.pdf-count').textContent = ''; return; }
    bus.dispatch('find', { source: null, type: prev === undefined ? '' : 'again', query: S.q, caseSensitive: false, entireWord: false, highlightAll: true, findPrevious: !!prev, matchDiacritics: false });
  }

  function ptState() { side && side.querySelectorAll('.pdf-pt').forEach((b) => { b.disabled = !S.doc || (b.dataset.pt === 'del' && S.pages < 2) || (b.dataset.pt === 'up' && S.page < 2) || (b.dataset.pt === 'down' && S.page >= S.pages); }); }
  /* ---------- view settings ---------- */
  function applyView() {
    if (!box) return;
    box.dataset.look = opt.look;
    if (!viewer || !S.doc) return;
    try { viewer.scrollMode = +opt.scroll; viewer.spreadMode = +opt.spread; } catch {}
  }
  /* ---------- close and rename ---------- */
  async function closeDoc(ask = true) {
    if (!S.doc) return;
    if (ask && S.changed) { const r = await T().ask('Close this PDF?', [{ key: 'w', label: `${S.name} has changes that are not saved`, value: 'save', options: [['save', 'Save, then close'], ['drop', 'Close without saving']] }], 'Close'); if (!r) return; if (r.w === 'save') { await savePdf(false); if (S.changed) return; } }
    const d = S.doc; S.doc = null; S.name = ''; S.path = ''; S.pages = 0; S.page = 1; S.changed = false; S.fields = 0; S.outline = null; S.title = ''; edMode = 0;
    try { viewer.setDocument(null); links.setDocument(null, null); } catch {}
    try { await d.destroy(); } catch {}
    q('.pdf-q').value = ''; S.q = ''; q('.pdf-count').textContent = '';
    info();
  }
  async function renameDoc() {
    if (!S.doc) return;
    const base = S.name.replace(/\.pdf$/i, '');
    const r = await T().ask(S.path ? 'Rename the file' : 'Name this PDF', [{ key: 'n', label: S.path ? 'New name (the file on your PC is renamed too)' : 'Name', value: base }], 'Rename');
    if (!r || !String(r.n).trim()) return;
    const nn = String(r.n).trim().replace(/\.pdf$/i, '') + '.pdf';
    if (S.path && T().api() && T().api().rename) {
      try { const x = await T().api().rename('pdf', S.path, nn); S.path = x.path; S.name = x.name; } catch (e) { return T().toast(String(e.message || e), '!'); }
    } else S.name = nn;
    info(); recent(); T().toast(`Renamed to ${S.name}`, '✎');
  }
  /* ---------- mark up: text, drawing, highlights, pictures (kept in the PDF when you save) ---------- */
  function setEd(mode) {
    if (!viewer || !S.doc) return;
    try { viewer.annotationEditorMode = { mode: +mode }; edMode = +mode; } catch (e) { T().toast('Mark up is not ready yet — try again', '!'); }
    setTimeout(applyEdOpts, 60); info();
  }
  function applyEdOpts() {
    if (!bus || !lib) return;
    const P = lib.AnnotationEditorParamsType, c = opt.color, z = +opt.size;
    const send = (type, value) => bus.dispatch('switchannotationeditorparams', { source: null, type, value });
    if (edMode === 15) { send(P.INK_COLOR, c); send(P.INK_THICKNESS, z); }
    if (edMode === 3) { send(P.FREETEXT_COLOR, c); send(P.FREETEXT_SIZE, 8 + z * 2); }
    if (edMode === 9) { send(P.HIGHLIGHT_COLOR, c); send(P.HIGHLIGHT_THICKNESS, 6 + z * 2); }
  }
  /* ---------- signatures: draw or type one, keep it, put it on any page ---------- */
  const SKEY = 'twb-pdf-signs';
  const signList = () => { try { return JSON.parse(localStorage.getItem(SKEY) || '[]'); } catch { return []; } };
  function signs() {
    const el = side && side.querySelector('.pdf-signs'); if (!el) return;
    const l = signList();
    el.innerHTML = l.map((g, i) => `<div class="pdf-sg" data-sg="${i}" title="Put it on page ${S.page}"><img src="${g.png}" alt="${esc(g.name)}"><small>${esc(g.name)}</small><button class="ico sm" data-sgx="${i}" title="Remove">×</button></div>`).join('')
      + '<button class="chip pdf-sgnew">＋ New signature</button>' + (l.length ? '<span class="sn-hint">Click a signature to put it on the page you are on, then drag it into place.</span>' : '');
    el.querySelectorAll('.pdf-sg').forEach((d) => d.classList.toggle('off', !S.doc));
  }
  function signMaker() {
    const ov = document.createElement('div'); ov.className = 'twb-modal pdf-sgm';
    ov.innerHTML = `<div class="pdf-sgbox"><h3>New signature</h3>
      <div class="seg pdf-sgtabs"><button class="chip on" data-k="draw">✎ Draw</button><button class="chip" data-k="type">Aa Type</button></div>
      <canvas class="pdf-sgc" width="1040" height="340"></canvas>
      <div class="pdf-sgtype" hidden><input class="pdf-sgt" placeholder="Your name" maxlength="60"><select class="pdf-sgf">${['Segoe Script', 'Lucida Handwriting', 'Ink Free', 'Brush Script MT', 'Gabriola', 'Mistral'].map((f) => `<option style="font-family:'${f}'">${f}</option>`).join('')}</select></div>
      <div class="pdf-sgrow"><label>Ink<input type="color" class="pdf-sgcol" value="#14286e"></label><label>Name<input class="pdf-sgname" value="My signature" maxlength="40"></label><button class="chip pdf-sgclr">Clear</button></div>
      <div class="pdf-sgrow end"><button class="chip pdf-sgno">Cancel</button><button class="gold-btn sm pdf-sgok">Keep it</button></div></div>`;
    document.body.appendChild(ov);
    const cv = ov.querySelector('canvas'), cx = cv.getContext('2d'); let mode = 'draw', drawn = false, last = null;
    const col = () => ov.querySelector('.pdf-sgcol').value;
    const typed = () => {
      cx.clearRect(0, 0, cv.width, cv.height);
      const t = ov.querySelector('.pdf-sgt').value.trim(); if (!t) return;
      cx.fillStyle = col(); let fs = 150; cx.font = `${fs}px "${ov.querySelector('.pdf-sgf').value}"`;
      while (cx.measureText(t).width > cv.width - 60 && fs > 30) { fs -= 6; cx.font = `${fs}px "${ov.querySelector('.pdf-sgf').value}"`; }
      cx.textBaseline = 'middle'; cx.fillText(t, 30, cv.height / 2); drawn = true;
    };
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.addEventListener('pointerdown', (e) => { if (mode !== 'draw') return; cv.setPointerCapture(e.pointerId); last = pt(e); });
    cv.addEventListener('pointermove', (e) => {
      if (!last || mode !== 'draw') return; const p = pt(e);
      cx.strokeStyle = col(); cx.lineCap = cx.lineJoin = 'round'; cx.lineWidth = 5 + (e.pressure && e.pointerType === 'pen' ? e.pressure * 6 : 1);
      cx.beginPath(); cx.moveTo(last[0], last[1]); cx.lineTo(p[0], p[1]); cx.stroke(); last = p; drawn = true;
    });
    const up = () => { last = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    const close = () => ov.remove();
    ov.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
    ov.addEventListener('input', (e) => { if (mode === 'type') typed(); });
    ov.addEventListener('change', (e) => { if (mode === 'type') typed(); });
    ov.addEventListener('click', (e) => {
      const t = e.target;
      const tb = t.closest('.pdf-sgtabs .chip'); if (tb) { mode = tb.dataset.k; ov.querySelectorAll('.pdf-sgtabs .chip').forEach((b) => b.classList.toggle('on', b === tb)); ov.querySelector('.pdf-sgtype').hidden = mode !== 'type'; cx.clearRect(0, 0, cv.width, cv.height); drawn = false; if (mode === 'type') { typed(); ov.querySelector('.pdf-sgt').focus(); } return; }
      if (t.closest('.pdf-sgclr')) { cx.clearRect(0, 0, cv.width, cv.height); drawn = false; if (mode === 'type') ov.querySelector('.pdf-sgt').value = ''; return; }
      if (t.closest('.pdf-sgno') || t === ov) return close();
      if (t.closest('.pdf-sgok')) {
        if (!drawn) return T().toast('Draw or type your signature first', '!');
        // cut away the empty space around it
        const d = cx.getImageData(0, 0, cv.width, cv.height).data; let x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0;
        for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (d[(y * cv.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        const pad = 10, w = Math.min(cv.width, x1 - x0 + pad * 2), h = Math.min(cv.height, y1 - y0 + pad * 2);
        const o = document.createElement('canvas'); o.width = w; o.height = h; o.getContext('2d').drawImage(cv, Math.max(0, x0 - pad), Math.max(0, y0 - pad), w, h, 0, 0, w, h);
        const l = signList(); l.push({ name: ov.querySelector('.pdf-sgname').value.trim() || 'Signature', png: o.toDataURL('image/png') });
        try { localStorage.setItem(SKEY, JSON.stringify(l.slice(-8))); } catch { return T().toast('Too many signatures — remove one first', '!'); }
        close(); signs(); T().toast('Signature kept — click it to put it on a page', '✍');
      }
    });
    setTimeout(() => ov.querySelector('.pdf-sgname').focus(), 30);
  }
  async function placeSign(i) {
    if (!S.doc || !viewer) return T().toast('Open a PDF first', '!');
    const g = signList()[i]; if (!g) return;
    const file = new File([T().b64ToBytes(g.png.split(',')[1])], 'signature.png', { type: 'image/png' });
    const M = lib.AnnotationEditorType.STAMP;
    if (edMode !== M) { await new Promise((res) => { const on = (e) => { if (e.mode === M) { bus.off('annotationeditormodechanged', on); res(); } }; bus.on('annotationeditormodechanged', on); setEd(M); setTimeout(res, 1200); }); }
    try { await ui.currentLayer.pasteEditor({ mode: M }, { bitmapFile: file }); S.changed = true; info(); }
    catch (e) { T().toast('Could not put it on the page: ' + (e.message || e), '!'); }
  }
  /* ---------- pages: delete, move, copy, extract, add another PDF ---------- */
  const range = (txt, max) => { const out = new Set(); for (const p of String(txt).split(',')) { const m = p.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/); if (!m) continue; let a = +m[1], b = +(m[2] || m[1]); if (a > b) [a, b] = [b, a]; for (let n = Math.max(1, a); n <= Math.min(max, b); n++) out.add(n); } return [...out].sort((x, y) => x - y); };
  async function rebuild(order, extra, keep, msg) {
    // order: page numbers (1-based) in the new order; extra: bytes of a PDF to add at the end
    try {
      const infos = order.map((n) => ({ document: null, includePages: [n - 1] }));
      if (extra) infos.push({ document: extra });
      const bytes = await S.doc.extractPages(infos);
      await openBytes(bytes, S.name, S.path, Math.max(1, keep));
      T().toast(msg + ' — Save keeps it', '✓');
    } catch (e) { T().toast('Could not change the pages: ' + (e.message || e), '!'); }
  }
  async function pageTool(k) {
    if (!S.doc) return;
    const all = Array.from({ length: S.pages }, (_, i) => i + 1), p = S.page;
    if (k === 'del') return rebuild(all.filter((n) => n !== p), null, Math.min(p, S.pages - 1), `Page ${p} deleted`);
    if (k === 'up' && p > 1) { const o = all.slice(); [o[p - 2], o[p - 1]] = [o[p - 1], o[p - 2]]; return rebuild(o, null, p - 1, `Page ${p} moved up`); }
    if (k === 'down' && p < S.pages) { const o = all.slice(); [o[p - 1], o[p]] = [o[p], o[p - 1]]; return rebuild(o, null, p + 1, `Page ${p} moved down`); }
    if (k === 'dup') { const o = all.slice(); o.splice(p, 0, p); return rebuild(o, null, p + 1, `Page ${p} copied`); }
    if (k === 'delr') {
      const r = await T().ask('Delete pages', [{ key: 'r', label: `Pages to delete (like 2, 5-8) — of ${S.pages}`, value: String(p) }], 'Delete'); if (!r) return;
      const gone = range(r.r, S.pages); if (!gone.length) return T().toast('No pages picked', '!'); if (gone.length >= S.pages) return T().toast('A PDF needs at least one page', '!');
      return rebuild(all.filter((n) => !gone.includes(n)), null, 1, `${gone.length} ${gone.length === 1 ? 'page' : 'pages'} deleted`);
    }
    if (k === 'ext') {
      const r = await T().ask('Pages to a new PDF', [{ key: 'r', label: `Pages to keep (like 1-3, 7) — of ${S.pages}`, value: `1-${S.pages}` }], 'Make it'); if (!r) return;
      const keep = range(r.r, S.pages); if (!keep.length) return T().toast('No pages picked', '!');
      try {
        const bytes = await S.doc.extractPages(keep.map((n) => ({ document: null, includePages: [n - 1] })));
        const x = await T().saveFile({ kind: 'pdf', path: null, name: S.name.replace(/\.pdf$/i, '') + ' (pages).pdf', b64: T().bytesToB64(bytes), ext: ['pdf'] });
        if (x) { T().toast(`Saved ${x.name || 'the new PDF'}`, '✓'); recent(); }
      } catch (e) { T().toast('Could not make it: ' + (e.message || e), '!'); }
      return;
    }
    if (k === 'merge') {
      let f; try { f = await T().open('pdf', 'application/pdf'); } catch (e) { return T().toast(String(e.message || e), '!'); }
      if (!f) return;
      return rebuild(all, T().b64ToBytes(f.b64), S.pages + 1, `${f.name} added at the end`);
    }
  }

  function mount(L, R) {
    box = R.querySelector('.pdf-box'); side = L.querySelector('.pdf-side'); if (!box) return;
    cont = q('.pdf-cont'); viewer = null;
    if (S.doc) { const d = S.doc; S.doc = null; S.changed = false; setup().then(() => { S.doc = d; viewer.setDocument(d); links.setDocument(d, null); info(); }); }
    const click = (e) => {
      const t = e.target;
      if (t.closest('.pdf-open')) return openPdf();
      if (t.closest('.pdf-close')) return closeDoc(true);
      if (t.closest('.pdf-ren')) return renameDoc();
      if (t.closest('.pdf-sgnew')) return signMaker();
      const sgx = t.closest('[data-sgx]'); if (sgx) { e.stopPropagation(); const l = signList(); l.splice(+sgx.dataset.sgx, 1); try { localStorage.setItem(SKEY, JSON.stringify(l)); } catch {} return signs(); }
      const sg = t.closest('.pdf-sg'); if (sg) return placeSign(+sg.dataset.sg);
      const tl = t.closest('.pdf-tool'); if (tl) return setEd(+tl.dataset.ed === edMode ? 0 : tl.dataset.ed);
      const pt = t.closest('.pdf-pt'); if (pt) return pageTool(pt.dataset.pt);
      if (t.closest('.pdf-undo')) { try { ui && ui.undo(); } catch {} return; }
      if (t.closest('.pdf-saveas')) return savePdf(true);
      if (t.closest('.pdf-save')) return savePdf(false);
      if (t.closest('.pdf-print')) return printPdf();
      if (t.closest('.sw-fullbtn')) return T().full(box);
      if (!viewer || !S.doc) {
        const rc = t.closest('.pdf-recent .sw-li'); if (rc && !t.closest('[data-forget]')) return T().api().reopen('pdf', rc.dataset.path).then((f) => openBytes(T().b64ToBytes(f.b64), f.name, f.path)).catch((er) => T().toast(String(er.message || er), '!'));
        const fg = t.closest('[data-forget]'); if (fg) return T().api().forget('pdf', fg.dataset.forget).then(recent);
        return;
      }
      // taking the open PDF off the recent list closes it too
      const fg0 = t.closest('[data-forget]'); if (fg0 && S.path && fg0.dataset.forget.toLowerCase() === S.path.toLowerCase()) { return closeDoc(true).then(() => { if (!S.doc) T().api().forget('pdf', fg0.dataset.forget).then(recent); }); }
      if (t.closest('.pdf-prev')) return viewer.previousPage();
      if (t.closest('.pdf-next')) return viewer.nextPage();
      if (t.closest('.pdf-zin')) return viewer.increaseScale();
      if (t.closest('.pdf-zout')) return viewer.decreaseScale();
      if (t.closest('.pdf-rot')) { S.rot = (S.rot + 90) % 360; viewer.pagesRotation = S.rot; return; }
      if (t.closest('.pdf-qnext')) return find(false);
      if (t.closest('.pdf-qprev')) return find(true);
      const pg = t.closest('[data-pg]'); if (pg) { viewer.currentPageNumber = +pg.dataset.pg; return; }
      const ol = t.closest('[data-ol]'); if (ol) { try { const d = JSON.parse(ol.dataset.ol); if (d) links.goToDestination(d); } catch {} return; }
      const fg = t.closest('[data-forget]'); if (fg) return T().api().forget('pdf', fg.dataset.forget).then(recent);
      const rc = t.closest('.pdf-recent .sw-li'); if (rc) return T().api().reopen('pdf', rc.dataset.path).then((f) => openBytes(T().b64ToBytes(f.b64), f.name, f.path)).catch((er) => T().toast(String(er.message || er), '!'));
    };
    box.addEventListener('click', click); side && side.addEventListener('click', click);
    // links inside the PDF open in your browser, never inside the book
    cont.addEventListener('click', (e) => { const a = e.target.closest('a[href]'); if (!a) return; const h = a.getAttribute('href'); if (/^https?:/i.test(h)) { e.preventDefault(); e.stopPropagation(); window.open(h, '_blank'); } else if (!h.startsWith('#')) e.preventDefault(); }, true);
    q('.pdf-pg').addEventListener('change', (e) => { if (viewer && S.doc) viewer.currentPageNumber = Math.max(1, Math.min(S.pages, parseInt(e.target.value, 10) || 1)); });
    q('.pdf-zoom').addEventListener('change', (e) => { if (!viewer || e.target.value === 'custom') return; S.scale = e.target.value; viewer.currentScaleValue = S.scale; });
    q('.pdf-q').addEventListener('input', (e) => { S.q = e.target.value; find(); });
    q('.pdf-q').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); find(e.shiftKey); } });
    box.addEventListener('keydown', (e) => {
      const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (ctrl && k === 's') { e.preventDefault(); savePdf(e.shiftKey); }
      else if (ctrl && k === 'o') { e.preventDefault(); openPdf(); }
      else if (ctrl && k === 'p') { e.preventDefault(); printPdf(); }
      else if (ctrl && k === 'f') { e.preventDefault(); q('.pdf-q').focus(); q('.pdf-q').select(); }
      else if (ctrl && (k === '+' || k === '=')) { e.preventDefault(); viewer && viewer.increaseScale(); }
      else if (ctrl && k === '-') { e.preventDefault(); viewer && viewer.decreaseScale(); }
      else if (k === 'escape' && edMode) { setEd(0); }
    });
    cont.addEventListener('wheel', (e) => { if (!e.ctrlKey || !viewer) return; e.preventDefault(); e.deltaY < 0 ? viewer.increaseScale() : viewer.decreaseScale(); }, { passive: false });
    box.addEventListener('sw-resize', () => { if (viewer && S.doc) setTimeout(() => { viewer.currentScaleValue = viewer.currentScaleValue; }, 30); });
    new ResizeObserver(() => { if (viewer && S.doc && /auto|page/.test(String(viewer.currentScaleValue))) viewer.currentScaleValue = viewer.currentScaleValue; }).observe(cont);
    box.addEventListener('dragover', (e) => e.preventDefault());
    box.addEventListener('drop', async (e) => { e.preventDefault(); const f = [...(e.dataTransfer.files || [])].find((x) => /\.pdf$/i.test(x.name)); if (f) openBytes(new Uint8Array(await f.arrayBuffer()), f.name, ''); });
    if (side) {
      side.querySelector('.pdf-scroll').value = opt.scroll; side.querySelector('.pdf-spread').value = opt.spread; side.querySelector('.pdf-look').value = opt.look; side.querySelector('.pdf-dzoom').value = opt.dzoom;
      side.querySelector('.pdf-color').value = opt.color; side.querySelector('.pdf-size').value = opt.size; side.querySelector('.pdf-thick output').textContent = opt.size;
      side.addEventListener('change', (e) => {
        const t = e.target, k = ['scroll', 'spread', 'look', 'dzoom'].find((x) => t.classList.contains('pdf-' + x));
        if (k) { opt[k] = t.value; saveOpt(); applyView(); }
        if (t.classList.contains('pdf-color')) { opt.color = t.value; saveOpt(); applyEdOpts(); }
      });
      side.addEventListener('input', (e) => { if (e.target.classList.contains('pdf-size')) { opt.size = +e.target.value; e.target.nextElementSibling.textContent = opt.size; saveOpt(); applyEdOpts(); } });
    }
    applyView(); info(); recent();
  }
  function shown(on) { if (on && !lib) libs().catch(() => {}); }
  (window.SoftTools = window.SoftTools || {}).pdf = { left, right, mount, shown, _bytes: () => S.doc && S.doc.saveDocument() };
})();
