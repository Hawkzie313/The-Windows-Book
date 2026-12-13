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

  const S = { doc: null, name: '', path: '', pages: 0, page: 1, scale: 'auto', fields: 0, outline: null, changed: false, q: '', count: '', rot: 0 };
  let box, side, cont, viewer, bus, links, finder;
  const q = (c) => box.querySelector(c);

  function left() {
    return `<section class="pane only-pdf sw-side pdf-side">
      <div class="sw-btnrow"><button class="gold-btn sm pdf-open">Open…</button><button class="chip pdf-save" title="Save what you filled in (Ctrl+S)">Save</button><button class="chip pdf-saveas">Save as…</button><button class="chip pdf-print" title="Print (Ctrl+P)">⎙ Print</button></div>
      <div class="pdf-info"></div>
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
    side.querySelector('.pdf-info').innerHTML = S.doc ? `<div class="pdf-meta"><b title="${esc(S.path || S.name)}">${esc(S.name)}${S.changed ? ' ●' : ''}</b><small>${S.pages} ${S.pages === 1 ? 'page' : 'pages'}${S.title ? ' · ' + esc(S.title) : ''}</small>${S.fields ? `<small class="pdf-form">✎ A form with ${S.fields} ${S.fields === 1 ? 'field' : 'fields'} — click one to fill it in</small>` : ''}</div>` : '<p class="sw-empty">No PDF open.</p>';
    const ol = side.querySelector('.pdf-outline');
    const walk = (items, d) => items.map((it, i) => `<div class="sw-li pdf-ol" style="padding-left:${6 + d * 12}px" data-ol="${esc(JSON.stringify(it.dest || null))}" title="${esc(it.title)}"><span class="sw-lin">${esc(it.title)}</span></div>${it.items && it.items.length && d < 3 ? walk(it.items, d + 1) : ''}`).join('');
    ol.innerHTML = S.outline && S.outline.length ? walk(S.outline, 0) : S.doc ? Array.from({ length: Math.min(S.pages, 300) }, (_, i) => `<div class="sw-li pdf-pgli ${i + 1 === S.page ? 'on' : ''}" data-pg="${i + 1}"><span class="sw-lin">Page ${i + 1}</span></div>`).join('') : '';
    box.classList.toggle('pdf-has', !!S.doc);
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
    bus.on('pagesinit', () => { viewer.currentScaleValue = S.scale; });
    bus.on('pagechanging', (e) => { S.page = e.pageNumber; q('.pdf-pg').value = S.page; side && side.querySelectorAll('.pdf-pgli').forEach((x) => x.classList.toggle('on', +x.dataset.pg === S.page)); });
    bus.on('scalechanging', (e) => { const z = q('.pdf-zoom'); const v = String(e.presetValue || e.scale); if ([...z.options].some((o) => o.value === v)) z.value = v; else { const c = z.querySelector('[value="custom"]'); c.textContent = Math.round(e.scale * 100) + ' %'; z.value = 'custom'; } });
    bus.on('updatefindmatchescount', (e) => { const m = e.matchesCount; q('.pdf-count').textContent = S.q ? (m.total ? `${m.current} of ${m.total}` : 'No results') : ''; });
    bus.on('updatefindcontrolstate', (e) => { if (e.matchesCount) { const m = e.matchesCount; q('.pdf-count').textContent = S.q ? (m.total ? `${m.current} of ${m.total}` : 'No results') : ''; } });
  }
  async function openBytes(bytes, name, path) {
    if (S.changed) { const r = await T().ask('Open another PDF?', [{ key: 'w', label: `You filled in ${S.name} but did not save it`, value: 'drop', options: [['drop', 'Open it and drop what I filled in'], ['keep', 'Keep this one']] }], 'OK'); if (!r || r.w === 'keep') return; }
    try {
      await setup();
      const task = lib.getDocument({ data: bytes, cMapUrl: abs('cmaps/'), cMapPacked: true, standardFontDataUrl: abs('standard_fonts/'), wasmUrl: abs('wasm/'), isEvalSupported: false, enableXfa: true, useWorkerFetch: true });
      task.onPassword = async (give, why) => {
        const r = await T().ask(why === 2 ? 'Wrong password — try again' : 'This PDF has a password', [{ key: 'p', label: 'Password', type: 'password', value: '' }], 'Open');
        if (r) give(r.p); else task.destroy();
      };
      const doc = await task.promise;
      if (S.doc) { try { await S.doc.destroy(); } catch {} }
      S.doc = doc; S.name = name || 'Document.pdf'; S.path = path || ''; S.pages = doc.numPages; S.page = 1; S.changed = false; S.rot = 0;
      viewer.setDocument(doc); links.setDocument(doc, null);
      const meta = await doc.getMetadata().catch(() => null); S.title = meta && meta.info && meta.info.Title && meta.info.Title !== S.name ? String(meta.info.Title).slice(0, 80) : '';
      S.outline = await doc.getOutline().catch(() => null);
      const fo = await doc.getFieldObjects().catch(() => null); S.fields = fo ? Object.keys(fo).length : 0;
      if (!S.fields) for (let i = 1; i <= Math.min(doc.numPages, 30); i++) { const an = await (await doc.getPage(i)).getAnnotations().catch(() => []); S.fields += an.filter((a) => a.fieldType).length; }
      doc.annotationStorage.onSetModified = () => { S.changed = true; info(); };
      doc.annotationStorage.onResetModified = () => { S.changed = false; info(); };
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

  function mount(L, R) {
    box = R.querySelector('.pdf-box'); side = L.querySelector('.pdf-side'); if (!box) return;
    cont = q('.pdf-cont'); viewer = null;
    if (S.doc) { const d = S.doc; S.doc = null; S.changed = false; setup().then(() => { S.doc = d; viewer.setDocument(d); links.setDocument(d, null); info(); }); }
    const click = (e) => {
      const t = e.target;
      if (t.closest('.pdf-open')) return openPdf();
      if (t.closest('.pdf-saveas')) return savePdf(true);
      if (t.closest('.pdf-save')) return savePdf(false);
      if (t.closest('.pdf-print')) return printPdf();
      if (t.closest('.sw-fullbtn')) return T().full(box);
      if (!viewer || !S.doc) {
        const rc = t.closest('.pdf-recent .sw-li'); if (rc && !t.closest('[data-forget]')) return T().api().reopen('pdf', rc.dataset.path).then((f) => openBytes(T().b64ToBytes(f.b64), f.name, f.path)).catch((er) => T().toast(String(er.message || er), '!'));
        const fg = t.closest('[data-forget]'); if (fg) return T().api().forget('pdf', fg.dataset.forget).then(recent);
        return;
      }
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
    });
    cont.addEventListener('wheel', (e) => { if (!e.ctrlKey || !viewer) return; e.preventDefault(); e.deltaY < 0 ? viewer.increaseScale() : viewer.decreaseScale(); }, { passive: false });
    box.addEventListener('sw-resize', () => { if (viewer && S.doc) setTimeout(() => { viewer.currentScaleValue = viewer.currentScaleValue; }, 30); });
    new ResizeObserver(() => { if (viewer && S.doc && /auto|page/.test(String(viewer.currentScaleValue))) viewer.currentScaleValue = viewer.currentScaleValue; }).observe(cont);
    box.addEventListener('dragover', (e) => e.preventDefault());
    box.addEventListener('drop', async (e) => { e.preventDefault(); const f = [...(e.dataTransfer.files || [])].find((x) => /\.pdf$/i.test(x.name)); if (f) openBytes(new Uint8Array(await f.arrayBuffer()), f.name, ''); });
    info(); recent();
  }
  function shown(on) { if (on && !lib) libs().catch(() => {}); }
  (window.SoftTools = window.SoftTools || {}).pdf = { left, right, mount, shown, _bytes: () => S.doc && S.doc.saveDocument() };
})();
