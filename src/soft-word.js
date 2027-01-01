/* =========================================================
   Software › Word — write documents in the book
   Headings, fonts, sizes, bold / italic / underline / strike, colours, marker,
   alignment, lists, indents, links, pictures, tables, page breaks, find &
   replace, word count. Opens and saves Word documents (.docx) — read and
   written by the book itself — and also .html, .txt and .md. Print, or print to
   PDF. Your draft is kept in the book until you save it.
   ========================================================= */
(function () {
  const T = () => window.TwbSoft;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const FONTS = ['Calibri', 'Cambria', 'Georgia', 'Garamond', 'Palatino Linotype', 'Times New Roman', 'Arial', 'Segoe UI', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Consolas', 'Courier New', 'Comic Sans MS'];
  const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72];
  const STYLES = [['p', 'Normal text'], ['title', 'Title'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'], ['h4', 'Heading 4'], ['blockquote', 'Quote'], ['pre', 'Code']];
  const FMTS = [['docx', 'Word', 'Microsoft Word document'], ['odt', 'OpenDocument', 'LibreOffice / OpenOffice Writer'], ['rtf', 'Rich text', 'Opens in WordPad, Word and almost everything'], ['pdf', 'PDF', 'Print to PDF — pick “Microsoft Print to PDF”'], ['html', 'Web page', 'Opens in any browser'], ['md', 'Markdown', 'For notes apps, GitHub and wikis'], ['txt', 'Plain text', 'Only the words, no styling']];
  // px at 96 dpi and twips (1/1440 inch) for Word
  const PAGES = { a4: { n: 'A4', w: 794, h: 1123, tw: 11906, th: 16838 }, letter: { n: 'Letter', w: 816, h: 1056, tw: 12240, th: 15840 }, legal: { n: 'Legal', w: 816, h: 1344, tw: 12240, th: 20160 }, a5: { n: 'A5', w: 559, h: 794, tw: 8391, th: 11906 }, a3: { n: 'A3', w: 1123, h: 1587, tw: 16838, th: 23811 }, b5: { n: 'B5', w: 665, h: 944, tw: 9979, th: 14175 }, exec: { n: 'Executive', w: 696, h: 1008, tw: 10440, th: 15120 } };
  const MARG = { normal: { n: 'Normal (2.5 cm)', in: 1 }, narrow: { n: 'Narrow (1.27 cm)', in: 0.5 }, moderate: { n: 'Moderate (1.9 cm)', in: 0.75 }, wide: { n: 'Wide (3.8 cm)', in: 1.5 } };
  const PCOL = { cream: { n: 'Book cream', c: '#fbf7ee', w: 'FBF7EE' }, white: { n: 'White', c: '#ffffff', w: '' }, ivory: { n: 'Ivory', c: '#fffff0', w: 'FFFFF0' }, blue: { n: 'Soft blue', c: '#eef4fb', w: 'EEF4FB' }, green: { n: 'Soft green', c: '#eef7ef', w: 'EEF7EF' }, rose: { n: 'Soft rose', c: '#fbeff1', w: 'FBEFF1' }, grey: { n: 'Light grey', c: '#f2f2f2', w: 'F2F2F2' } };
  const PG = Object.assign({ size: 'a4', marg: 'normal', line: '1.15', pcol: 'cream', orient: 'p', pnum: false }, (() => { try { return JSON.parse(localStorage.getItem('twb-word-page') || '{}'); } catch { return {}; } })());
  const S = { name: 'Document.docx', path: '', dirty: false, zoom: 100, fq: '', fr: '' };

  function left() {
    return `<section class="pane only-word sw-side wd-side">
      <div class="sw-btnrow"><button class="chip wd-new">＋ New</button><button class="chip wd-open">Open…</button><button class="gold-btn sm wd-save" title="Save (Ctrl+S)">Save</button><button class="chip wd-saveas">Save as…</button><button class="chip wd-print" title="Print or save as PDF (Ctrl+P)">⎙ Print</button></div>
      <div class="sn-card"><div class="sn-card-h"><b>💾 Save as</b></div>
        <div class="wd-fmts">${FMTS.map(([k, n, d]) => `<button class="wd-fm" data-fm="${k}" title="${d}"><b>.${k}</b><span>${n}</span></button>`).join('')}</div>
        <select class="wd-fmt" hidden>${FMTS.map(([k]) => `<option value="${k}">${k}</option>`).join('')}</select>
      </div>
      <div class="sn-card"><div class="sn-card-h"><b>📄 Page</b></div>
        <div class="frm two wd-pgset">
          <label>Size<select class="wd-page">${Object.entries(PAGES).map(([k, p]) => `<option value="${k}">${p.n}</option>`).join('')}</select></label>
          <label>Margins<select class="wd-marg">${Object.entries(MARG).map(([k, m]) => `<option value="${k}">${m.n}</option>`).join('')}</select></label>
          <label>Line spacing<select class="wd-line">${[['1', 'Single'], ['1.15', '1.15'], ['1.5', '1.5'], ['2', 'Double']].map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>
          <label>Paper colour<select class="wd-pcol">${Object.entries(PCOL).map(([k, c]) => `<option value="${k}">${c.n}</option>`).join('')}</select></label>
        </div>
        <div class="seg wd-orient"><button class="chip" data-o="p">▯ Upright</button><button class="chip" data-o="l">▭ Sideways</button></div>
        <label class="sw-check"><input type="checkbox" class="wd-pnum"> Page numbers (print, Word, OpenDocument)</label>
      </div>
      <div class="sn-card"><div class="sn-card-h"><b>🔍 Find & replace</b><span class="wd-fcount"></span></div>
        <input class="wd-fq wd-in" spellcheck="false" placeholder="Find…"><input class="wd-fr wd-in" spellcheck="false" placeholder="Replace with…">
        <div class="sw-btnrow"><button class="chip sm wd-fnext">Find next</button><button class="chip sm wd-rone">Replace</button><button class="chip sm wd-rall">Replace all</button></div>
      </div>
      <h4 class="sw-h">Headings in this document</h4><div class="wd-nav sw-list"></div>
      <h4 class="sw-h">Recent</h4><div class="wd-recent sw-list"></div>
      <p class="sw-tip">Ctrl+B bold · Ctrl+I italic · Ctrl+U underline · Ctrl+K link · Ctrl+Z undo · Ctrl+Enter page break</p>
    </section>`;
  }
  const btn = (cmd, ico, title, extra) => `<button class="ico wd-b" data-c="${cmd}" title="${title}" ${extra || ''}>${ico}</button>`;
  function right() {
    return `<section class="pane grow only-word sw-work wd-box">
      <div class="sw-bar wd-bar">
        ${btn('undo', '↶', 'Undo (Ctrl+Z)')}${btn('redo', '↷', 'Redo (Ctrl+Y)')}<span class="ph-sep"></span>
        <select class="wd-style" title="Style">${STYLES.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
        <select class="wd-font" title="Font">${FONTS.map((f) => `<option style="font-family:'${f}'">${f}</option>`).join('')}</select>
        <select class="wd-size" title="Size">${SIZES.map((s) => `<option>${s}</option>`).join('')}</select><span class="ph-sep"></span>
        ${btn('bold', '<b>B</b>', 'Bold (Ctrl+B)')}${btn('italic', '<i>I</i>', 'Italic (Ctrl+I)')}${btn('underline', '<u>U</u>', 'Underline (Ctrl+U)')}${btn('strikeThrough', '<s>S</s>', 'Strike through')}
        ${btn('superscript', 'x²', 'Raised')}${btn('subscript', 'x₂', 'Lowered')}
        <label class="wd-col" title="Text colour"><span>A</span><input type="color" class="wd-fore" value="#c0392b"></label><label class="wd-col wd-hil" title="Marker"><span>▮</span><input type="color" class="wd-back" value="#ffe066"></label>${btn('removeFormat', '⌫', 'Clear formatting')}<span class="ph-sep"></span>
        ${btn('justifyLeft', '⯇', 'Left')}${btn('justifyCenter', '≡', 'Centre')}${btn('justifyRight', '⯈', 'Right')}${btn('justifyFull', '☰', 'Both edges')}<span class="ph-sep"></span>
        ${btn('insertUnorderedList', '•≡', 'Bullet list')}${btn('insertOrderedList', '1≡', 'Numbered list')}${btn('outdent', '⇤', 'Less indent')}${btn('indent', '⇥', 'More indent')}<span class="ph-sep"></span>
        ${btn('link', '🔗', 'Link (Ctrl+K)')}${btn('image', '🖼', 'Picture')}${btn('table', '▦', 'Table')}${btn('hr', '⤓', 'Page break (Ctrl+Enter)')}
        <span class="ph-grow"></span>
        <button class="ico wd-zout" title="Smaller">−</button><span class="wd-zv">100 %</span><button class="ico wd-zin" title="Bigger">＋</button>
        <button class="ico sw-fullbtn" title="Full page — use both pages">⤢</button>
      </div>
      <div class="wd-scroll"><div class="wd-paper"><div class="wd-ed" contenteditable="true" spellcheck="true"></div></div></div>
      <div class="sw-status wd-status"></div>
    </section>`;
  }

  /* ---------- editing ---------- */
  let box, side, ed;
  const q = (c) => box.querySelector(c);
  const exec = (c, v) => { ed.focus({ preventScroll: true }); document.execCommand('styleWithCSS', false, c === 'hiliteColor' || c === 'foreColor'); document.execCommand(c, false, v ?? null); changed(); };
  let sT = 0;
  function changed() {
    S.dirty = true; clearTimeout(sT);
    sT = setTimeout(() => { T().save('twb-word-draft', { html: ed.innerHTML.length < 4e6 ? ed.innerHTML : '', name: S.name, path: S.path, dirty: S.dirty }); nav(); }, 600);
    status();
  }
  function status() {
    const t = ed.innerText || '', words = (t.match(/[\p{L}\p{N}’'-]+/gu) || []).length;
    q('.wd-status').innerHTML = `<span>${esc(S.name)}${S.dirty ? ' ●' : ''}</span><span>${words.toLocaleString()} ${words === 1 ? 'word' : 'words'}</span><span>${t.replace(/\s/g, '').length.toLocaleString()} letters</span><span>${(ed.querySelectorAll('hr.wd-pb').length + 1)} ${ed.querySelectorAll('hr.wd-pb').length ? 'pages' : 'page'}</span>${S.path ? `<span class="cd-path" title="${esc(S.path)}">${esc(S.path)}</span>` : ''}`;
  }
  function nav() {
    if (!side) return;
    const hs = [...ed.querySelectorAll('h1, h2, h3, h4, .wd-title')];
    side.querySelector('.wd-nav').innerHTML = hs.length ? hs.map((h, i) => `<div class="sw-li" data-h="${i}" style="padding-left:${6 + (h.classList.contains('wd-title') ? 0 : (+h.tagName[1] - 1) * 12)}px"><span class="sw-lin">${esc(h.textContent.trim() || '—')}</span></div>`).join('') : '<p class="sw-empty">Headings you write show here.</p>';
  }
  function syncBar() {
    if (!box || !ed.contains(document.getSelection().anchorNode)) return;
    const n = document.getSelection().anchorNode, el = n && (n.nodeType === 1 ? n : n.parentElement);
    const blk = el && el.closest('h1,h2,h3,h4,blockquote,pre,p,div,li');
    q('.wd-style').value = !blk ? 'p' : blk.classList.contains('wd-title') ? 'title' : /^(H[1-4]|BLOCKQUOTE|PRE)$/.test(blk.tagName) ? blk.tagName.toLowerCase() : 'p';
    if (el) { const cs = getComputedStyle(el); const f = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(); if (FONTS.includes(f)) q('.wd-font').value = f; const pt = Math.round(parseFloat(cs.fontSize) * 0.75); q('.wd-size').value = SIZES.includes(pt) ? pt : ''; }
    box.querySelectorAll('.wd-b').forEach((b) => { try { b.classList.toggle('on', ['bold', 'italic', 'underline', 'strikeThrough', 'superscript', 'subscript', 'insertUnorderedList', 'insertOrderedList', 'justifyCenter', 'justifyRight', 'justifyFull'].includes(b.dataset.c) && document.queryCommandState(b.dataset.c)); } catch {} });
  }
  function setStyle(v) {
    if (v === 'title') { exec('formatBlock', 'h1'); const n = document.getSelection().anchorNode; const h = n && (n.nodeType === 1 ? n : n.parentElement).closest('h1'); if (h) h.classList.add('wd-title'); }
    else { exec('formatBlock', v); const n = document.getSelection().anchorNode; const h = n && (n.nodeType === 1 ? n : n.parentElement).closest('h1'); if (h) h.classList.remove('wd-title'); }
    changed(); nav();
  }
  // font size in points: the browser only knows sizes 1–7, so mark with 7 and turn those into real sizes
  function setSize(pt) {
    exec('fontSize', 7);
    ed.querySelectorAll('font[size="7"]').forEach((f) => { const s = document.createElement('span'); s.style.fontSize = pt + 'pt'; s.innerHTML = f.innerHTML; f.replaceWith(s); });
    changed();
  }
  function setFont(f) { exec('fontName', f); ed.querySelectorAll('font[face]').forEach((x) => { const s = document.createElement('span'); s.style.fontFamily = x.getAttribute('face'); s.innerHTML = x.innerHTML; x.replaceWith(s); }); changed(); }
  async function link() {
    const sel = document.getSelection(), range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
    const r = await T().ask('Link', [{ key: 'u', label: 'Web address', value: 'https://' }, ...(range && range.collapsed ? [{ key: 't', label: 'Text to show', value: '' }] : [])], 'Add link');
    if (!r || !/^https?:\/\/\S+\.\S+/i.test(r.u)) return;
    ed.focus(); if (range) { sel.removeAllRanges(); sel.addRange(range); }
    if (range && range.collapsed) document.execCommand('insertHTML', false, `<a href="${esc(r.u)}">${esc(r.t || r.u)}</a>`); else document.execCommand('createLink', false, r.u);
    changed();
  }
  async function picture() {
    const f = await T().open('photo', 'image/*').catch(() => null); if (!f) return;
    const mime = /\.png$/i.test(f.name) ? 'image/png' : /\.gif$/i.test(f.name) ? 'image/gif' : /\.webp$/i.test(f.name) ? 'image/webp' : 'image/jpeg';
    ed.focus(); document.execCommand('insertHTML', false, `<img src="data:${mime};base64,${f.b64}" alt="${esc(f.name)}" style="max-width:100%">`); changed();
  }
  async function table() {
    const r = await T().ask('Table', [{ key: 'c', label: 'Columns', value: 3, type: 'number', min: 1, max: 12 }, { key: 'r', label: 'Rows', value: 3, type: 'number', min: 1, max: 60 }], 'Add table');
    if (!r) return;
    const c = Math.max(1, Math.min(12, +r.c || 3)), n = Math.max(1, Math.min(60, +r.r || 3));
    ed.focus(); document.execCommand('insertHTML', false, `<table class="wd-tbl"><tbody>${Array.from({ length: n }, () => `<tr>${'<td><br></td>'.repeat(c)}</tr>`).join('')}</tbody></table><p><br></p>`); changed();
  }
  const pageBreak = () => { ed.focus(); document.execCommand('insertHTML', false, '<hr class="wd-pb"><p><br></p>'); changed(); };

  /* ---------- find & replace (in the text, keeping the formatting around it) ---------- */
  function textNodes() { const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); const a = []; let n; while ((n = w.nextNode())) a.push(n); return a; }
  function findAll() {
    const fq = S.fq; if (!fq) return [];
    const out = [], lo = fq.toLowerCase();
    textNodes().forEach((n) => { const t = n.data.toLowerCase(); let i = t.indexOf(lo); while (i >= 0) { out.push([n, i]); i = t.indexOf(lo, i + lo.length); } });
    return out;
  }
  function findNext() {
    const all = findAll(); side.querySelector('.wd-fcount').textContent = S.fq ? (all.length ? `${all.length} found` : 'Not found') : '';
    if (!all.length) return false;
    const sel = document.getSelection(), cur = sel.rangeCount && ed.contains(sel.anchorNode) ? sel.getRangeAt(0) : null;
    let pick = all[0];
    if (cur) { const nx = all.find(([n, i]) => { const r = document.createRange(); r.setStart(n, i); return r.compareBoundaryPoints(Range.START_TO_END, cur) > 0 && !(n === cur.startContainer && i === cur.startOffset); }); if (nx) pick = nx; }
    const r = document.createRange(); r.setStart(pick[0], pick[1]); r.setEnd(pick[0], pick[1] + S.fq.length);
    sel.removeAllRanges(); sel.addRange(r); (pick[0].parentElement || ed).scrollIntoView({ block: 'center', behavior: 'smooth' });
    return true;
  }
  function replaceOne() {
    const sel = document.getSelection();
    if (sel.rangeCount && ed.contains(sel.anchorNode) && sel.toString().toLowerCase() === S.fq.toLowerCase() && S.fq) { ed.focus(); document.execCommand('insertText', false, S.fr); changed(); }
    findNext();
  }
  function replaceAll() {
    const all = findAll(); if (!all.length) return findNext();
    for (let i = all.length - 1; i >= 0; i--) { const [n, at] = all[i]; n.replaceData(at, S.fq.length, S.fr); }
    changed(); T().toast(`Replaced ${all.length} ${all.length === 1 ? 'time' : 'times'}`, '⇄'); side.querySelector('.wd-fcount').textContent = '';
  }

  /* ---------- .docx → html ---------- */
  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const kids = (el, name) => [...(el ? el.children : [])].filter((c) => c.localName === name);
  const kid = (el, name) => kids(el, name)[0] || null;
  const wv = (el) => (el ? el.getAttributeNS(W_NS, 'val') ?? el.getAttribute('w:val') : null);
  async function docxToHtml(bytes) {
    const z = await T().zip.read(bytes), td = new TextDecoder();
    const get = (n) => (z.has(n) ? td.decode(z.get(n)) : '');
    const doc = T().xml(get('word/document.xml'));
    if (!doc.documentElement || doc.querySelector('parsererror')) throw new Error('This is not a Word document the book can read');
    const rels = {}; const rx = T().xml(get('word/_rels/document.xml.rels') || '<r/>');
    [...rx.getElementsByTagName('Relationship')].forEach((r) => { rels[r.getAttribute('Id')] = { t: r.getAttribute('Target'), ext: r.getAttribute('TargetMode') === 'External' }; });
    // lists: which numId is bullets
    const bullet = {}; const nx = T().xml(get('word/numbering.xml') || '<n/>'); const abs = {};
    [...nx.getElementsByTagNameNS(W_NS, 'abstractNum')].forEach((a) => { const lv = kid(a, 'lvl'); abs[a.getAttributeNS(W_NS, 'abstractNumId')] = wv(kid(lv, 'numFmt')) === 'bullet'; });
    [...nx.getElementsByTagNameNS(W_NS, 'num')].forEach((n) => { bullet[n.getAttributeNS(W_NS, 'numId')] = !!abs[wv(kid(n, 'abstractNumId'))]; });
    // heading names in styles.xml
    const sty = {}; const sx = T().xml(get('word/styles.xml') || '<s/>');
    [...sx.getElementsByTagNameNS(W_NS, 'style')].forEach((s) => { sty[s.getAttributeNS(W_NS, 'styleId')] = (wv(kid(s, 'name')) || '').toLowerCase(); });
    const media = (id) => { const r = rels[id]; if (!r) return ''; const p = 'word/' + r.t.replace(/^\/?word\//, '').replace(/^\.\//, ''); const b = z.get(p); if (!b) return ''; const ext = p.split('.').pop().toLowerCase(); const mime = { png: 'image/png', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml' }[ext] || 'image/jpeg'; return `data:${mime};base64,${T().bytesToB64(b)}`; };
    const run = (r) => {
      const pr = kid(r, 'rPr'); let html = '';
      for (const c of r.children) {
        if (c.localName === 't') html += esc(c.textContent);
        else if (c.localName === 'tab') html += '&emsp;';
        else if (c.localName === 'br') html += c.getAttributeNS(W_NS, 'type') === 'page' ? '\u0000PB\u0000' : '<br>';
        else if (c.localName === 'drawing' || c.localName === 'pict') {
          const blip = c.getElementsByTagNameNS('*', 'blip')[0] || c.getElementsByTagNameNS('*', 'imagedata')[0];
          const id = blip && (blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') || blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
          const ext = c.getElementsByTagNameNS('*', 'extent')[0]; const w = ext ? Math.round(+ext.getAttribute('cx') / 9525) : 0;
          const src = id && media(id); if (src) html += `<img src="${src}" ${w ? `style="width:${w}px;max-width:100%"` : 'style="max-width:100%"'}>`;
        }
      }
      if (!html || !pr) return html;
      const st = [];
      const col = wv(kid(pr, 'color')); if (col && col !== 'auto') st.push('color:#' + col);
      const sz = wv(kid(pr, 'sz')); if (sz) st.push(`font-size:${+sz / 2}pt`);
      const hl = wv(kid(pr, 'highlight')); if (hl && hl !== 'none') st.push('background-color:' + ({ yellow: '#ffe066', green: '#8ce99a', cyan: '#99e9f2', magenta: '#f783ac', blue: '#74c0fc', red: '#ff8787', darkYellow: '#e6c200', lightGray: '#ddd', darkGray: '#999', black: '#000' }[hl] || hl));
      const shd = kid(pr, 'shd'); const fill = shd && shd.getAttributeNS(W_NS, 'fill'); if (fill && fill !== 'auto' && !hl) st.push('background-color:#' + fill);
      const fnt = kid(pr, 'rFonts'); const fa = fnt && (fnt.getAttributeNS(W_NS, 'ascii') || fnt.getAttributeNS(W_NS, 'hAnsi')); if (fa) st.push(`font-family:'${fa.replace(/'/g, '')}'`);
      const on = (n) => { const e = kid(pr, n); return e && !['0', 'false'].includes(wv(e)); };
      if (st.length) html = `<span style="${esc(st.join(';'))}">${html}</span>`;
      if (on('b')) html = `<b>${html}</b>`; if (on('i')) html = `<i>${html}</i>`;
      if (kid(pr, 'u') && wv(kid(pr, 'u')) !== 'none') html = `<u>${html}</u>`; if (on('strike') || on('dstrike')) html = `<s>${html}</s>`;
      const va = wv(kid(pr, 'vertAlign')); if (va === 'superscript') html = `<sup>${html}</sup>`; if (va === 'subscript') html = `<sub>${html}</sub>`;
      return html;
    };
    const inline = (p) => [...p.children].map((c) => {
      if (c.localName === 'r') return run(c);
      if (c.localName === 'hyperlink') { const r = rels[c.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')]; const inner = kids(c, 'r').map(run).join(''); return r && /^https?:/i.test(r.t) ? `<a href="${esc(r.t)}">${inner}</a>` : inner; }
      if (['ins', 'smartTag', 'fldSimple', 'customXml', 'sdt'].includes(c.localName)) return inline(c.localName === 'sdt' ? kid(c, 'sdtContent') || c : c);
      return '';
    }).join('');
    const out = []; let list = null;
    const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
    const para = (p) => {
      const pr = kid(p, 'pPr'), sid = wv(kid(pr, 'pStyle')) || '', sname = sty[sid] || sid.toLowerCase();
      let body = inline(p) || '<br>';
      const st = []; const jc = wv(kid(pr, 'jc')); if (jc) st.push('text-align:' + ({ both: 'justify', center: 'center', right: 'right', end: 'right' }[jc] || 'left'));
      const ind = kid(pr, 'ind'); const il = ind && +(ind.getAttributeNS(W_NS, 'left') || ind.getAttributeNS(W_NS, 'start') || 0); if (il && !kid(pr, 'numPr')) st.push(`margin-left:${Math.round(il / 15)}px`);
      const sa = st.length ? ` style="${st.join(';')}"` : '';
      const np = kid(pr, 'numPr');
      if (np) { const tag = bullet[wv(kid(np, 'numId'))] ? 'ul' : 'ol'; if (list !== tag) { closeList(); out.push(`<${tag}>`); list = tag; } out.push(`<li${sa}>${body}</li>`); return; }
      closeList();
      const parts = body.split('\u0000PB\u0000');
      parts.forEach((b, i) => {
        if (i) out.push('<hr class="wd-pb">');
        const h = sname.match(/^heading (\d)/);
        if (sname === 'title') out.push(`<h1 class="wd-title"${sa}>${b}</h1>`);
        else if (h) out.push(`<h${Math.min(4, +h[1])}${sa}>${b}</h${Math.min(4, +h[1])}>`);
        else if (/quote/.test(sname)) out.push(`<blockquote${sa}>${b}</blockquote>`);
        else out.push(`<p${sa}>${b || '<br>'}</p>`);
      });
    };
    const block = (el) => {
      for (const c of el.children) {
        if (c.localName === 'p') para(c);
        else if (c.localName === 'tbl') { closeList(); out.push('<table class="wd-tbl"><tbody>' + kids(c, 'tr').map((tr) => '<tr>' + kids(tr, 'tc').map((tc) => { const span = wv(kid(kid(tc, 'tcPr'), 'gridSpan')); const sub = []; const keep = out.length; block(tc); closeList(); const inner = out.splice(keep).join(''); return `<td${span ? ` colspan="${+span}"` : ''}>${inner || '<br>'}</td>`; }).join('') + '</tr>').join('') + '</tbody></table>'); }
        else if (c.localName === 'sdt') block(kid(c, 'sdtContent') || c);
      }
    };
    block(kid(doc.documentElement, 'body'));
    closeList();
    return out.join('');
  }

  /* ---------- html → .docx ---------- */
  async function htmlToDocx() {
    const X = T().xesc, rels = [], media = [];
    let rid = 10, nimg = 0;
    const relId = (type, target, ext) => { const id = 'rId' + rid++; rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${X(target)}"${ext ? ' TargetMode="External"' : ''}/>`); return id; };
    const runs = (node, f, out) => {
      for (const c of node.childNodes) {
        if (c.nodeType === 3) { if (c.data) out.push(run(c.data, f)); continue; }
        if (c.nodeType !== 1) continue;
        const t = c.tagName, cs = c.style, g = { ...f };
        if (t === 'BR') { out.push('<w:r><w:br/></w:r>'); continue; }
        if (t === 'IMG') { out.push(img(c)); continue; }
        if (t === 'B' || t === 'STRONG' || +cs.fontWeight >= 600 || cs.fontWeight === 'bold') g.b = 1;
        if (t === 'I' || t === 'EM' || cs.fontStyle === 'italic') g.i = 1;
        if (t === 'U' || /underline/.test(cs.textDecoration)) g.u = 1;
        if (t === 'S' || t === 'STRIKE' || t === 'DEL' || /line-through/.test(cs.textDecoration)) g.s = 1;
        if (t === 'SUP') g.va = 'superscript'; if (t === 'SUB') g.va = 'subscript';
        if (cs.color) g.color = hex(cs.color); if (c.getAttribute && c.getAttribute('color')) g.color = hex(c.getAttribute('color'));
        if (cs.backgroundColor) g.bg = hex(cs.backgroundColor);
        if (cs.fontSize && /pt|px/.test(cs.fontSize)) g.sz = Math.round((parseFloat(cs.fontSize) * (/px/.test(cs.fontSize) ? 0.75 : 1)) * 2);
        if (cs.fontFamily) g.font = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
        if (t === 'A' && /^https?:/i.test(c.getAttribute('href') || '')) { const inner = []; runs(c, { ...g, link: 1 }, inner); out.push(`<w:hyperlink r:id="${relId('hyperlink', c.getAttribute('href'), true)}">${inner.join('')}</w:hyperlink>`); continue; }
        runs(c, g, out);
      }
    };
    const hex = (c) => { const m = String(c).match(/\d+(\.\d+)?/g); if (/^#/.test(c)) return c.slice(1, 7).padEnd(6, '0'); if (!m || (m[3] !== undefined && +m[3] === 0)) return ''; return m.slice(0, 3).map((v) => (+v | 0).toString(16).padStart(2, '0')).join(''); };
    const run = (text, f) => {
      const pr = [f.font && `<w:rFonts w:ascii="${X(f.font)}" w:hAnsi="${X(f.font)}" w:cs="${X(f.font)}"/>`, f.b && '<w:b/>', f.i && '<w:i/>', f.s && '<w:strike/>', f.color && `<w:color w:val="${f.color}"/>`, f.sz && `<w:sz w:val="${f.sz}"/><w:szCs w:val="${f.sz}"/>`,
        f.bg && `<w:shd w:val="clear" w:color="auto" w:fill="${f.bg}"/>`, (f.u || f.link) && '<w:u w:val="single"/>', f.link && !f.color && '<w:color w:val="0563C1"/>', f.va && `<w:vertAlign w:val="${f.va}"/>`].filter(Boolean).join('');
      return text.split(/ |\t/).map((part, i) => (i ? '<w:r><w:tab/></w:r>' : '') + (part ? `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${X(part.replace(/ /g, ' '))}</w:t></w:r>` : '')).join('');
    };
    const img = (el) => {
      const m = (el.getAttribute('src') || '').match(/^data:image\/(png|jpe?g|gif|bmp|webp);base64,(.+)$/i); if (!m) return '';
      const ext = m[1].toLowerCase().replace('jpeg', 'jpg'), name = `image${++nimg}.${ext}`; media.push([`word/media/${name}`, T().b64ToBytes(m[2])]);
      const id = relId('image', 'media/' + name);
      const w = el.width || el.naturalWidth || 400, h = el.height || el.naturalHeight || 300, cx = Math.round(Math.min(w, 624) * 9525), cy = Math.round(h * (Math.min(w, 624) / w) * 9525);
      return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${nimg}" name="Picture ${nimg}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${nimg}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
    };
    const pPr = (el, extra) => { const al = { center: 'center', right: 'right', justify: 'both' }[el.style.textAlign || el.getAttribute('align') || '']; const ml = parseInt(el.style.marginLeft, 10) || parseInt(el.style.paddingLeft, 10) || 0; const s = [extra, al && `<w:jc w:val="${al}"/>`, ml && `<w:ind w:left="${ml * 15}"/>`].filter(Boolean).join(''); return s ? `<w:pPr>${s}</w:pPr>` : ''; };
    const P = (el, style, extra) => { const r = []; runs(el, {}, r); return `<w:p>${pPr(el, (style ? `<w:pStyle w:val="${style}"/>` : '') + (extra || ''))}${r.join('')}</w:p>`; };
    const body = [];
    const walk = (parent, depth) => {
      let loose = null; // inline content straight in a block (text typed without a paragraph)
      const flush = () => { if (loose) { body.push(P(loose)); loose = null; } };
      for (const el of parent.childNodes) {
        if (el.nodeType === 3 || (el.nodeType === 1 && /^(B|I|U|S|SPAN|A|STRONG|EM|FONT|SUP|SUB|IMG|BR|STRIKE|DEL)$/.test(el.tagName))) { if (el.nodeType === 3 && !el.data.trim() && !loose) continue; loose = loose || document.createElement('p'); loose.appendChild(el.cloneNode(true)); continue; }
        flush(); if (el.nodeType !== 1) continue;
        const t = el.tagName;
        if (t === 'P' || t === 'DIV') { if ([...el.children].some((c) => /^(P|DIV|TABLE|UL|OL|H\d|BLOCKQUOTE)$/.test(c.tagName))) walk(el, depth); else body.push(P(el)); }
        else if (/^H[1-6]$/.test(t)) body.push(P(el, el.classList.contains('wd-title') ? 'Title' : 'Heading' + Math.min(4, +t[1])));
        else if (t === 'BLOCKQUOTE') body.push(P(el, 'Quote'));
        else if (t === 'PRE') el.textContent.split('\n').forEach((ln) => { const d = document.createElement('p'); d.textContent = ln; d.style.fontFamily = 'Consolas'; const r = []; runs(d, { font: 'Consolas' }, r); body.push(`<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr>${r.join('')}</w:p>`); });
        else if (t === 'UL' || t === 'OL') [...el.children].forEach((li) => {
          if (li.tagName === 'UL' || li.tagName === 'OL') return walk(li.parentElement === el ? wrapList(li) : li, depth + 1);
          const sub = [...li.children].filter((c) => c.tagName === 'UL' || c.tagName === 'OL'); const own = li.cloneNode(true); own.querySelectorAll('ul,ol').forEach((x) => x.remove());
          body.push(P(own, 'ListParagraph', `<w:numPr><w:ilvl w:val="${Math.min(8, depth)}"/><w:numId w:val="${t === 'UL' ? 1 : 2}"/></w:numPr>`));
          sub.forEach((s) => walk(wrapList(s), depth + 1));
        });
        else if (t === 'HR') body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
        else if (t === 'TABLE') {
          const rows = [...el.querySelectorAll(':scope > tbody > tr, :scope > tr, :scope > thead > tr')];
          const cols = Math.max(1, ...rows.map((r) => [...r.children].reduce((a, c) => a + (+c.getAttribute('colspan') || 1), 0)));
          const tw = Math.floor(9360 / cols);
          body.push(`<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="8A6420"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${tw}"/>`.repeat(cols)}</w:tblGrid>`
            + rows.map((r) => '<w:tr>' + [...r.children].map((c) => { const keep = body.length; walk(c, depth); const inner = body.splice(keep).join('') || '<w:p/>'; const sp = +c.getAttribute('colspan') || 1; return `<w:tc><w:tcPr><w:tcW w:w="${tw * sp}" w:type="dxa"/>${sp > 1 ? `<w:gridSpan w:val="${sp}"/>` : ''}</w:tcPr>${inner}</w:tc>`; }).join('') + '</w:tr>').join('') + '</w:tbl>');
        } else walk(el, depth);
      }
      flush();
    };
    const wrapList = (l) => { const d = document.createElement('div'); d.appendChild(l.cloneNode(true)); return d; };
    walk(ed, 0);
    const P0 = PAGES[PG.size] || PAGES.a4, land = PG.orient === 'l', mg = Math.round((MARG[PG.marg] || MARG.normal).in * 1440);
    const pg = land ? `w:w="${P0.th}" w:h="${P0.tw}" w:orient="landscape"` : `w:w="${P0.tw}" w:h="${P0.th}"`;
    const bgc = PCOL[PG.pcol] && PCOL[PG.pcol].w;
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${NS}>${bgc ? `<w:background w:color="${bgc}"/>` : ''}<w:body>${body.join('') || '<w:p/>'}<w:sectPr>${PG.pnum ? '<w:footerReference w:type="default" r:id="rIdF1"/>' : ''}<w:pgSz ${pg}/><w:pgMar w:top="${mg}" w:right="${mg}" w:bottom="${mg}" w:left="${mg}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    const hd = (id, name, sz, color, extra) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/>${extra || ''}</w:pPr><w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:b/><w:color w:val="${color}"/><w:sz w:val="${sz}"/></w:rPr></w:style>`;
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="${Math.round(240 * (+PG.line || 1.15))}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${hd('Title', 'Title', 56, '3B1A5C')}${hd('Heading1', 'heading 1', 36, '3B1A5C')}${hd('Heading2', 'heading 2', 30, '6B34A3')}${hd('Heading3', 'heading 3', 26, '8A6420')}${hd('Heading4', 'heading 4', 24, '8A6420')}
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:left="720" w:right="720"/></w:pPr><w:rPr><w:i/><w:color w:val="595959"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="20"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="40"/><w:ind w:left="720"/></w:pPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;
    const lvl = (bul) => Array.from({ length: 9 }, (_, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${bul ? 'bullet' : ['decimal', 'lowerLetter', 'lowerRoman'][i % 3]}"/><w:lvlText w:val="${bul ? ['•', '◦', '▪'][i % 3] : `%${i + 1}.`}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + i * 360}" w:hanging="360"/></w:pPr></w:lvl>`).join('');
    const numXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${lvl(true)}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${lvl(false)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`;
    const exts = [...new Set(media.map(([n]) => n.split('.').pop()))];
    const files = [
      ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${exts.map((e) => `<Default Extension="${e}" ContentType="image/${e === 'jpg' ? 'jpeg' : e}"/>`).join('')}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>${PG.pnum ? '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : ''}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`],
      ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${X(S.name.replace(/\.[^.]+$/, ''))}</dc:title><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:modified></cp:coreProperties>`],
      ['docProps/app.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>The Windows Book</Application></Properties>`],
      ['word/document.xml', documentXml], ['word/styles.xml', stylesXml], ['word/numbering.xml', numXml],
      ['word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>${PG.pnum ? '<Relationship Id="rIdF1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' : ''}<Relationship Id="rIdS1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>${rels.join('')}</Relationships>`],
      ['word/settings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${bgc ? '<w:displayBackgroundShape/>' : ''}</w:settings>`],
      ...(PG.pnum ? [['word/footer1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`]] : []),
      ...media,
    ];
    return T().zip.write(files);
  }

  /* ---------- files ---------- */
  // only harmless markup from files: no scripts, no events, no outside pictures
  function clean(html) {
    const d = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    d.querySelectorAll('script, style, link, meta, iframe, object, embed, form, input, button, textarea, select, base, svg, math, video, audio, noscript, template').forEach((x) => x.remove());
    d.querySelectorAll('*').forEach((el) => {
      [...el.attributes].forEach((a) => {
        const n = a.name.toLowerCase();
        if (n.startsWith('on') || !['href', 'src', 'style', 'class', 'colspan', 'rowspan', 'align', 'alt', 'width', 'height', 'color', 'face', 'size'].includes(n)) el.removeAttribute(a.name);
        else if (n === 'href' && !/^(https?:|mailto:|#)/i.test(a.value)) el.removeAttribute(a.name);
        else if (n === 'src' && !/^data:image\/(png|jpe?g|gif|webp|bmp);/i.test(a.value)) el.removeAttribute(a.name);
        else if (n === 'style' && /url\(|expression|@import/i.test(a.value)) el.removeAttribute(a.name);
      });
    });
    return d.body.innerHTML;
  }
  const mdToHtml = (t) => esc(t).split(/\n{2,}/).map((b) => { const h = b.match(/^(#{1,4})\s+(.*)/); if (h) return `<h${h[1].length}>${h[2]}</h${h[1].length}>`; if (/^\s*[-*]\s/.test(b)) return '<ul>' + b.split('\n').map((l) => `<li>${l.replace(/^\s*[-*]\s+/, '')}</li>`).join('') + '</ul>'; return `<p>${b.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/\n/g, '<br>')}</p>`; }).join('');
  async function confirmDrop() {
    if (!S.dirty || !(ed.innerText || '').trim()) return true;
    const r = await T().ask('Leave this document?', [{ key: 'w', label: `${S.name} has changes that are not saved`, value: 'save', options: [['save', 'Save it first'], ['drop', 'Drop the changes'], ['keep', 'Keep writing']] }], 'OK');
    if (!r || r.w === 'keep') return false;
    if (r.w === 'save') { await saveDoc(false); return !S.dirty; }
    return true;
  }
  async function load(f) {
    try {
      let html;
      if (f.b64) html = await docxToHtml(T().b64ToBytes(f.b64));
      else if (/^html?$/.test(f.ext)) html = (f.text.match(/<body[^>]*>([\s\S]*)<\/body>/i) || [, f.text])[1];
      else if (f.ext === 'md') html = mdToHtml(f.text);
      else html = f.text.split(/\r?\n/).map((l) => `<p>${esc(l) || '<br>'}</p>`).join('');
      ed.innerHTML = clean(html) || '<p><br></p>';
      S.name = f.name; S.path = f.path || ''; S.dirty = false;
      setFmt(/^html?$/.test(f.ext) ? 'html' : ['txt', 'md'].includes(f.ext) ? f.ext : 'docx');
      T().save('twb-word-draft', { html: ed.innerHTML.length < 4e6 ? ed.innerHTML : '', name: S.name, path: S.path, dirty: false });
      status(); nav(); recent(); box.querySelector('.wd-scroll').scrollTop = 0;
    } catch (e) { T().toast('Could not open it: ' + (e.message || e), '!'); }
  }
  async function openDoc() {
    if (!(await confirmDrop())) return;
    let f; try { f = await T().open('word', '.docx,.txt,.html,.htm,.md'); } catch (e) { return T().toast(String(e.message || e), '!'); }
    if (f) load(f);
  }
  async function newDoc() {
    if (!(await confirmDrop())) return;
    ed.innerHTML = '<p><br></p>'; S.name = 'Document.docx'; S.path = ''; S.dirty = false; setFmt('docx');
    T().save('twb-word-draft', null); status(); nav(); ed.focus();
  }
  async function saveDoc(as) {
    const fmt = side.querySelector('.wd-fmt').value;
    if (fmt === 'pdf') { T().toast('Pick “Microsoft Print to PDF” as the printer to save a PDF', '⎙'); return printDoc(); }
    const base = S.name.replace(/\.[^.]+$/, '') || 'Document', name = `${base}.${fmt}`;
    const same = S.path && S.path.toLowerCase().endsWith('.' + fmt);
    const o = { kind: 'word', path: as || !same ? null : S.path, name, ext: [fmt] };
    try {
      if (fmt === 'docx') o.b64 = T().bytesToB64(await htmlToDocx());
      else if (fmt === 'html') o.text = `<!DOCTYPE html>\n<html><head><meta charset="utf-8"><title>${esc(base)}</title><style>body{font-family:Calibri,Arial,sans-serif;max-width:46em;margin:2em auto;line-height:1.5}table{border-collapse:collapse}td{border:1px solid #8a6420;padding:4px 8px}.wd-title{font-size:2.2em}hr.wd-pb{page-break-after:always;border:0}</style></head><body>\n${ed.innerHTML}\n</body></html>`;
      else if (fmt === 'md') o.text = htmlToMd(ed);
      else if (fmt === 'rtf') o.text = htmlToRtf(ed);
      else if (fmt === 'odt') o.b64 = T().bytesToB64(await htmlToOdt(ed, base));
      else o.text = ed.innerText.replace(/\n{3,}/g, '\n\n');
    } catch (e) { return T().toast('Could not make the file: ' + (e.message || e), '!'); }
    let r; try { r = await T().saveFile(o); } catch (e) { return T().toast('Could not save: ' + (e.message || e), '!'); }
    if (!r) return;
    S.path = r.path || ''; S.name = r.name || name; S.dirty = false;
    T().save('twb-word-draft', { html: ed.innerHTML.length < 4e6 ? ed.innerHTML : '', name: S.name, path: S.path, dirty: false });
    status(); recent(); T().toast(`Saved ${S.name}`, '✓');
  }
  function printDoc() {
    const host = document.createElement('div'); host.className = 'wd-printdoc'; host.innerHTML = ed.innerHTML;
    const P0 = PAGES[PG.size] || PAGES.a4, mg = (MARG[PG.marg] || MARG.normal).in, land = PG.orient === 'l';
    let st = document.getElementById('wd-pagecss'); if (!st) { st = document.createElement('style'); st.id = 'wd-pagecss'; document.head.appendChild(st); }
    st.textContent = `@page { size: ${((land ? P0.h : P0.w) / 96).toFixed(2)}in ${((land ? P0.w : P0.h) / 96).toFixed(2)}in; margin: ${mg}in; ${PG.pnum ? '@bottom-center { content: counter(page); font: 10pt Calibri, sans-serif; }' : ''} } .wd-printdoc { line-height: ${PG.line}; }`;
    window.TwbPrint(host);
  }
  async function recent() {
    if (!side) return; const el = side.querySelector('.wd-recent'), a = T().api();
    const list = a ? await a.recent('word').catch(() => []) : [];
    el.innerHTML = list.length ? list.slice(0, 8).map((f) => `<div class="sw-li ${f.exists ? '' : 'gone'}" data-path="${esc(f.path)}" title="${esc(f.path)}"><span class="sw-lin">${esc(f.name)}</span><button class="ico sm" data-forget="${esc(f.path)}" title="Remove from the list">×</button></div>`).join('') : '<p class="sw-empty">Documents you open show here.</p>';
  }

  /* ---------- the page: size, sideways, margins, line spacing, paper ---------- */
  function setFmt(k) { if (!side) return; side.querySelector('.wd-fmt').value = k; side.querySelectorAll('.wd-fm').forEach((b) => b.classList.toggle('on', b.dataset.fm === k)); }
  function applyPage() {
    if (!box) return;
    const P0 = PAGES[PG.size] || PAGES.a4, land = PG.orient === 'l', mg = (MARG[PG.marg] || MARG.normal).in * 96;
    const paper = q('.wd-paper');
    paper.style.width = (land ? P0.h : P0.w) + 'px'; paper.style.minHeight = (land ? P0.w : P0.h) + 'px';
    paper.style.padding = `${mg}px`; paper.style.background = (PCOL[PG.pcol] || PCOL.cream).c;
    ed.style.lineHeight = PG.line;
    try { localStorage.setItem('twb-word-page', JSON.stringify(PG)); } catch {}
    if (side) {
      side.querySelector('.wd-page').value = PG.size; side.querySelector('.wd-marg').value = PG.marg; side.querySelector('.wd-line').value = PG.line; side.querySelector('.wd-pcol').value = PG.pcol;
      side.querySelector('.wd-pnum').checked = !!PG.pnum; side.querySelectorAll('.wd-orient .chip').forEach((b) => b.classList.toggle('on', b.dataset.o === PG.orient));
    }
  }
  const hasBlocks = (c) => [...c.children].some((x) => /^(P|H\d|UL|OL|TABLE|DIV|BLOCKQUOTE|PRE)$/.test(x.tagName));

  /* ---------- more kinds of file: Markdown, RTF, OpenDocument ---------- */
  function htmlToMd(root) {
    const inl = (n) => [...n.childNodes].map((c) => {
      if (c.nodeType === 3) return c.textContent.replace(/([*_`[\]])/g, '\\$1');
      if (c.nodeType !== 1) return '';
      const t = c.tagName, x = inl(c);
      if (t === 'B' || t === 'STRONG') return x.trim() ? `**${x}**` : x;
      if (t === 'I' || t === 'EM') return x.trim() ? `*${x}*` : x;
      if (t === 'S' || t === 'STRIKE' || t === 'DEL') return `~~${x}~~`;
      if (t === 'CODE') return '`' + c.textContent + '`';
      if (t === 'A') return `[${x}](${c.getAttribute('href') || ''})`;
      if (t === 'IMG') { const src = c.getAttribute('src') || ''; return src.startsWith('data:') ? '' : `![](${src})`; }
      if (t === 'BR') return '  \n';
      return x;
    }).join('');
    const out = [];
    const block = (el, depth) => {
      for (const c of el.children) {
        const t = c.tagName;
        if (/^H[1-4]$/.test(t)) out.push('#'.repeat(+t[1]) + ' ' + inl(c).trim());
        else if (c.classList.contains('wd-title')) out.push('# ' + inl(c).trim());
        else if (t === 'UL' || t === 'OL') {
          let i = 1; const lines = [];
          for (const li of c.children) {
            const own = li.cloneNode(true); own.querySelectorAll('ul,ol').forEach((x) => x.remove());
            lines.push('  '.repeat(depth) + (t === 'OL' ? `${i++}. ` : '- ') + inl(own).trim());
            li.querySelectorAll(':scope > ul, :scope > ol').forEach((sub) => { const d = document.createElement('div'); d.appendChild(sub.cloneNode(true)); const keep = out.length; block(d, depth + 1); lines.push(...out.splice(keep)); });
          }
          out.push(lines.join('\n'));
        }
        else if (t === 'BLOCKQUOTE') out.push(inl(c).trim().split('\n').map((l) => '> ' + l).join('\n'));
        else if (t === 'PRE') out.push('```\n' + c.textContent + '\n```');
        else if (t === 'HR') out.push('---');
        else if (t === 'TABLE') {
          const rows = [...c.querySelectorAll('tr')].map((r) => [...r.children].map((td) => inl(td).trim().replace(/\|/g, '\\|')));
          if (rows.length) out.push(['| ' + rows[0].join(' | ') + ' |', '|' + rows[0].map(() => ' --- |').join(''), ...rows.slice(1).map((r) => '| ' + r.join(' | ') + ' |')].join('\n'));
        }
        else if (t === 'DIV' && hasBlocks(c)) block(c, depth);
        else out.push(inl(c).trim());
      }
    };
    block(root, 0);
    return out.filter((x) => x !== '').join('\n\n').trim() + '\n';
  }
  function htmlToRtf(root) {
    const u = (s) => s.replace(/[\\{}]/g, (m) => '\\' + m).replace(/[^\x00-\x7f]/g, (ch) => { const n = ch.charCodeAt(0); return `\\u${n > 32767 ? n - 65536 : n}?`; }).replace(/\r?\n/g, ' ');
    const colors = ['1f5fbf'];
    const col = (css) => {
      const m = String(css || '').match(/rgb\((\d+),\s*(\d+),\s*(\d+)/);
      const hx = m ? m.slice(1, 4).map((v) => (+v).toString(16).padStart(2, '0')).join('') : (String(css || '').match(/#([0-9a-f]{6})/i) || [])[1];
      if (!hx) return 0;
      let i = colors.indexOf(hx.toLowerCase()); if (i < 0) { colors.push(hx.toLowerCase()); i = colors.length - 1; }
      return i + 1;
    };
    const inl = (n) => [...n.childNodes].map((c) => {
      if (c.nodeType === 3) return u(c.textContent);
      if (c.nodeType !== 1) return '';
      const t = c.tagName, x = inl(c);
      if (t === 'B' || t === 'STRONG') return `{\\b ${x}}`;
      if (t === 'I' || t === 'EM') return `{\\i ${x}}`;
      if (t === 'U') return `{\\ul ${x}}`;
      if (t === 'S' || t === 'STRIKE' || t === 'DEL') return `{\\strike ${x}}`;
      if (t === 'SUP') return `{\\super ${x}}`;
      if (t === 'SUB') return `{\\sub ${x}}`;
      if (t === 'BR') return '\\line ';
      if (t === 'A') return `{\\field{\\*\\fldinst HYPERLINK "${u(c.getAttribute('href') || '')}"}{\\fldrslt{\\ul\\cf1 ${x}}}}`;
      const fc = c.style && c.style.color ? col(c.style.color) : 0;
      return fc ? `{\\cf${fc} ${x}}` : x;
    }).join('');
    const out = [];
    const SZ = { H1: 36, H2: 30, H3: 26, H4: 24 };
    const block = (el) => {
      for (const c of el.children) {
        const t = c.tagName, al = ({ center: '\\qc', right: '\\qr', justify: '\\qj' })[c.style && c.style.textAlign] || '';
        if (SZ[t] || c.classList.contains('wd-title')) out.push(`{\\pard${al}\\sb240\\sa80\\b\\f1\\fs${c.classList.contains('wd-title') ? 56 : SZ[t]} ${inl(c)}\\par}`);
        else if (t === 'UL' || t === 'OL') { let i = 1; for (const li of c.children) out.push(`{\\pard\\fi-360\\li720 ${t === 'OL' ? `${i++}.` : '\\bullet'}\\tab ${inl(li)}\\par}`); }
        else if (t === 'BLOCKQUOTE') out.push(`{\\pard\\li720\\ri720\\i ${inl(c)}\\par}`);
        else if (t === 'PRE') out.push(`{\\pard\\f2\\fs20 ${c.textContent.split('\n').map(u).join('\\line ')}\\par}`);
        else if (t === 'HR') out.push('\\page ');
        else if (t === 'TABLE') for (const r of c.querySelectorAll('tr')) { const cells = [...r.children]; out.push('\\trowd\\trgaph108' + cells.map((_, i) => `\\clbrdrt\\brdrs\\clbrdrl\\brdrs\\clbrdrb\\brdrs\\clbrdrr\\brdrs\\cellx${(i + 1) * Math.floor(9000 / cells.length)}`).join('') + cells.map((td) => `\\pard\\intbl ${inl(td)}\\cell`).join('') + '\\row'); }
        else if (t === 'DIV' && hasBlocks(c)) block(c);
        else out.push(`{\\pard${al}\\sa160 ${inl(c)}\\par}`);
      }
    };
    block(root);
    const P0 = PAGES[PG.size] || PAGES.a4, land = PG.orient === 'l', mg = Math.round((MARG[PG.marg] || MARG.normal).in * 1440);
    const ctbl = colors.map((h) => `\\red${parseInt(h.slice(0, 2), 16)}\\green${parseInt(h.slice(2, 4), 16)}\\blue${parseInt(h.slice(4), 16)};`).join('');
    return `{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0 Calibri;}{\\f1 Cambria;}{\\f2 Consolas;}}{\\colortbl;${ctbl}}\n\\paperw${land ? P0.th : P0.tw}\\paperh${land ? P0.tw : P0.th}${land ? '\\landscape' : ''}\\margl${mg}\\margr${mg}\\margt${mg}\\margb${mg}\\f0\\fs22\\sl${Math.round(240 * (+PG.line || 1.15))}\\slmult1\n${out.join('\n')}\n}`;
  }
  async function htmlToOdt(root, title) {
    const X = T().xesc;
    const span = (n) => [...n.childNodes].map((c) => {
      if (c.nodeType === 3) return X(c.textContent);
      if (c.nodeType !== 1) return '';
      const t = c.tagName, x = span(c);
      const st = { B: 'Tb', STRONG: 'Tb', I: 'Ti', EM: 'Ti', U: 'Tu', S: 'Ts', STRIKE: 'Ts', DEL: 'Ts', SUP: 'Tsup', SUB: 'Tsub' }[t];
      if (st) return `<text:span text:style-name="${st}">${x}</text:span>`;
      if (t === 'BR') return '<text:line-break/>';
      if (t === 'A') return `<text:a xlink:type="simple" xlink:href="${X(c.getAttribute('href') || '')}">${x}</text:a>`;
      return x;
    }).join('');
    const out = [];
    const block = (el) => {
      for (const c of el.children) {
        const t = c.tagName;
        if (/^H[1-4]$/.test(t)) out.push(`<text:h text:style-name="Heading_20_${t[1]}" text:outline-level="${t[1]}">${span(c)}</text:h>`);
        else if (c.classList.contains('wd-title')) out.push(`<text:p text:style-name="Title">${span(c)}</text:p>`);
        else if (t === 'UL' || t === 'OL') out.push(`<text:list text:style-name="${t === 'OL' ? 'LNum' : 'LBul'}">${[...c.children].map((li) => `<text:list-item><text:p text:style-name="Standard">${span(li)}</text:p></text:list-item>`).join('')}</text:list>`);
        else if (t === 'BLOCKQUOTE') out.push(`<text:p text:style-name="Quotations">${span(c)}</text:p>`);
        else if (t === 'PRE') out.push(...c.textContent.split('\n').map((l) => `<text:p text:style-name="Preformatted_20_Text">${X(l)}</text:p>`));
        else if (t === 'HR') out.push('<text:p text:style-name="PBreak"/>');
        else if (t === 'TABLE') { const rows = [...c.querySelectorAll('tr')], n = Math.max(1, ...rows.map((r) => r.children.length)); out.push(`<table:table table:name="Table${out.length + 1}"><table:table-column table:number-columns-repeated="${n}"/>${rows.map((r) => `<table:table-row>${[...r.children].map((td) => `<table:table-cell office:value-type="string" table:style-name="Cell"><text:p>${span(td)}</text:p></table:table-cell>`).join('')}</table:table-row>`).join('')}</table:table>`); }
        else if (t === 'DIV' && hasBlocks(c)) block(c);
        else out.push(`<text:p text:style-name="Standard">${span(c)}</text:p>`);
      }
    };
    block(root);
    const P0 = PAGES[PG.size] || PAGES.a4, land = PG.orient === 'l', mg = ((MARG[PG.marg] || MARG.normal).in * 2.54).toFixed(2) + 'cm';
    const cm = (px) => (px / 96 * 2.54).toFixed(2) + 'cm';
    const NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.3"';
    const content = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS}><office:automatic-styles>
<style:style style:name="Tb" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
<style:style style:name="Ti" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>
<style:style style:name="Tu" style:family="text"><style:text-properties style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"/></style:style>
<style:style style:name="Ts" style:family="text"><style:text-properties style:text-line-through-style="solid"/></style:style>
<style:style style:name="Tsup" style:family="text"><style:text-properties style:text-position="super 58%"/></style:style>
<style:style style:name="Tsub" style:family="text"><style:text-properties style:text-position="sub 58%"/></style:style>
<style:style style:name="PBreak" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:break-after="page"/></style:style>
<style:style style:name="Cell" style:family="table-cell"><style:table-cell-properties fo:border="0.5pt solid #8a6420" fo:padding="0.1cm"/></style:style>
<text:list-style style:name="LBul"><text:list-level-style-bullet text:level="1" text:bullet-char="•"><style:list-level-properties text:space-before="0.6cm" text:min-label-width="0.6cm"/></text:list-level-style-bullet></text:list-style>
<text:list-style style:name="LNum"><text:list-level-style-number text:level="1" style:num-format="1" style:num-suffix="."><style:list-level-properties text:space-before="0.6cm" text:min-label-width="0.6cm"/></text:list-level-style-number></text:list-style>
</office:automatic-styles><office:body><office:text>${out.join('') || '<text:p/>'}</office:text></office:body></office:document-content>`;
    const hs = (n, sz, c) => `<style:style style:name="Heading_20_${n}" style:display-name="Heading ${n}" style:family="paragraph" style:parent-style-name="Standard" style:next-style-name="Standard" style:default-outline-level="${n}"><style:paragraph-properties fo:margin-top="0.42cm" fo:margin-bottom="0.14cm"/><style:text-properties fo:font-family="Cambria" fo:font-size="${sz}pt" fo:font-weight="bold" fo:color="${c}"/></style:style>`;
    const bg = PCOL[PG.pcol] && PCOL[PG.pcol].w ? ` fo:background-color="${PCOL[PG.pcol].c}"` : '';
    const styles = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles ${NS}><office:styles>
<style:default-style style:family="paragraph"><style:paragraph-properties fo:line-height="${Math.round((+PG.line || 1.15) * 100)}%"/><style:text-properties fo:font-family="Calibri" fo:font-size="11pt"/></style:default-style>
<style:style style:name="Standard" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.28cm"/></style:style>
<style:style style:name="Title" style:family="paragraph" style:parent-style-name="Standard"><style:text-properties fo:font-family="Cambria" fo:font-size="28pt" fo:color="#3b1a5c"/></style:style>
${hs(1, 18, '#3b1a5c')}${hs(2, 15, '#6b34a3')}${hs(3, 13, '#8a6420')}${hs(4, 12, '#8a6420')}
<style:style style:name="Quotations" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:margin-left="1cm" fo:margin-right="1cm"/><style:text-properties fo:font-style="italic" fo:color="#595959"/></style:style>
<style:style style:name="Preformatted_20_Text" style:display-name="Preformatted Text" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0cm"/><style:text-properties fo:font-family="Consolas" fo:font-size="10pt"/></style:style>
</office:styles><office:automatic-styles><style:page-layout style:name="PL"><style:page-layout-properties fo:page-width="${cm(land ? P0.h : P0.w)}" fo:page-height="${cm(land ? P0.w : P0.h)}" style:print-orientation="${land ? 'landscape' : 'portrait'}" fo:margin-top="${mg}" fo:margin-bottom="${mg}" fo:margin-left="${mg}" fo:margin-right="${mg}"${bg}/></style:page-layout></office:automatic-styles>
<office:master-styles><style:master-page style:name="Standard" style:page-layout-name="PL">${PG.pnum ? '<style:footer><text:p><text:page-number text:select-page="current">1</text:page-number></text:p></style:footer>' : ''}</style:master-page></office:master-styles></office:document-styles>`;
    const meta = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta ${NS}><office:meta><dc:title>${X(title)}</dc:title><meta:generator>The Windows Book</meta:generator></office:meta></office:document-meta>`;
    const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3"><manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/></manifest:manifest>`;
    return T().zip.write([['mimetype', 'application/vnd.oasis.opendocument.text'], ['content.xml', content], ['styles.xml', styles], ['meta.xml', meta], ['META-INF/manifest.xml', manifest]]);
  }

  function mount(L, R) {
    box = R.querySelector('.wd-box'); side = L.querySelector('.wd-side'); if (!box || !side) return;
    ed = q('.wd-ed');
    const d = T().load('twb-word-draft', null);
    if (d && d.html) { ed.innerHTML = clean(d.html); S.name = d.name || S.name; S.path = d.path || ''; S.dirty = !!d.dirty; } else ed.innerHTML = '<p><br></p>';
    const zoom = () => { q('.wd-paper').style.zoom = S.zoom / 100; q('.wd-zv').textContent = S.zoom + ' %'; };
    box.addEventListener('mousedown', (e) => { if (e.target.closest('.wd-b')) e.preventDefault(); }); // keep the selection in the text
    box.addEventListener('click', (e) => {
      const t = e.target;
      const b = t.closest('.wd-b');
      if (b) { const c = b.dataset.c; if (c === 'link') return link(); if (c === 'image') return picture(); if (c === 'table') return table(); if (c === 'hr') return pageBreak(); exec(c); return syncBar(); }
      if (t.closest('.wd-zin')) { S.zoom = Math.min(200, S.zoom + 10); return zoom(); }
      if (t.closest('.wd-zout')) { S.zoom = Math.max(50, S.zoom - 10); return zoom(); }
      if (t.closest('.sw-fullbtn')) return T().full(box);
      const a = t.closest('.wd-ed a[href]'); if (a && (e.ctrlKey || e.metaKey)) { e.preventDefault(); window.open(a.href, '_blank'); }
    });
    box.addEventListener('change', (e) => {
      const t = e.target;
      if (t.classList.contains('wd-style')) setStyle(t.value);
      if (t.classList.contains('wd-font')) setFont(t.value);
      if (t.classList.contains('wd-size')) setSize(+t.value);
    });
    box.addEventListener('input', (e) => {
      if (e.target.classList.contains('wd-fore')) exec('foreColor', e.target.value);
      if (e.target.classList.contains('wd-back')) exec('hiliteColor', e.target.value);
    });
    ed.addEventListener('input', changed);
    ed.addEventListener('paste', (e) => {
      const cd = e.clipboardData, img = [...(cd.items || [])].find((x) => x.type.startsWith('image/'));
      if (img) { e.preventDefault(); const r = new FileReader(); r.onload = () => { document.execCommand('insertHTML', false, `<img src="${r.result}" style="max-width:100%">`); changed(); }; r.readAsDataURL(img.getAsFile()); return; }
      const h = cd.getData('text/html'); if (h) { e.preventDefault(); document.execCommand('insertHTML', false, clean((h.match(/<!--StartFragment-->([\s\S]*)<!--EndFragment-->/) || [, h])[1])); changed(); }
    });
    ed.addEventListener('keydown', (e) => {
      const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (ctrl && k === 'enter') { e.preventDefault(); pageBreak(); }
      else if (ctrl && k === 'k') { e.preventDefault(); link(); }
      else if (e.key === 'Tab') { e.preventDefault(); const li = document.getSelection().anchorNode; if (li && (li.nodeType === 1 ? li : li.parentElement).closest('li')) exec(e.shiftKey ? 'outdent' : 'indent'); else exec('insertText', ' '); }
    });
    box.addEventListener('keydown', (e) => {
      const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (ctrl && k === 's') { e.preventDefault(); saveDoc(e.shiftKey); }
      else if (ctrl && k === 'o') { e.preventDefault(); openDoc(); }
      else if (ctrl && k === 'p') { e.preventDefault(); printDoc(); }
      else if (ctrl && (k === 'f' || k === 'h')) { e.preventDefault(); const i = side.querySelector(k === 'f' ? '.wd-fq' : '.wd-fr'); i.focus(); i.select(); }
    });
    document.addEventListener('selectionchange', () => { if (box.isConnected) syncBar(); }, window.TwbPage.life());
    side.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.closest('.wd-new')) return newDoc();
      const fm = t.closest('.wd-fm'); if (fm) return setFmt(fm.dataset.fm);
      const or = t.closest('.wd-orient .chip'); if (or) { PG.orient = or.dataset.o; return applyPage(); }
      if (t.closest('.wd-open')) return openDoc();
      if (t.closest('.wd-saveas')) return saveDoc(true);
      if (t.closest('.wd-save')) return saveDoc(false);
      if (t.closest('.wd-print')) return printDoc();
      if (t.closest('.wd-fnext')) return findNext();
      if (t.closest('.wd-rone')) return replaceOne();
      if (t.closest('.wd-rall')) return replaceAll();
      const h = t.closest('[data-h]'); if (h) { const el = ed.querySelectorAll('h1, h2, h3, h4, .wd-title')[+h.dataset.h]; if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
      const fg = t.closest('[data-forget]'); if (fg) return T().api().forget('word', fg.dataset.forget).then(recent);
      const rc = t.closest('.wd-recent .sw-li'); if (rc) { if (!(await confirmDrop())) return; return T().api().reopen('word', rc.dataset.path).then(load).catch((er) => T().toast(String(er.message || er), '!')); }
    });
    side.addEventListener('change', (e) => {
      const t = e.target, c = [...t.classList].find((x) => /^wd-(page|marg|line|pcol)$/.test(x)), k = c && { 'wd-page': 'size', 'wd-marg': 'marg', 'wd-line': 'line', 'wd-pcol': 'pcol' }[c];
      if (k) { PG[k] = t.value; applyPage(); }
      if (t.classList.contains('wd-pnum')) { PG.pnum = t.checked; applyPage(); }
    });
    side.addEventListener('input', (e) => { if (e.target.classList.contains('wd-fq')) { S.fq = e.target.value; side.querySelector('.wd-fcount').textContent = ''; } if (e.target.classList.contains('wd-fr')) S.fr = e.target.value; });
    side.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.wd-fq, .wd-fr')) { e.preventDefault(); e.target.classList.contains('wd-fr') ? replaceOne() : findNext(); } });
    box.addEventListener('dragover', (e) => { if ([...e.dataTransfer.items].some((x) => x.kind === 'file')) e.preventDefault(); });
    box.addEventListener('drop', async (e) => {
      const f = [...(e.dataTransfer.files || [])][0]; if (!f) return; e.preventDefault();
      if (f.type.startsWith('image/')) { const r = new FileReader(); r.onload = () => { ed.focus(); document.execCommand('insertHTML', false, `<img src="${r.result}" style="max-width:100%">`); changed(); }; return r.readAsDataURL(f); }
      if (!(await confirmDrop())) return;
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      load(ext === 'docx' ? { name: f.name, ext, b64: T().bytesToB64(new Uint8Array(await f.arrayBuffer())) } : { name: f.name, ext, text: await f.text() });
    });
    const ex = (S.name.split('.').pop() || '').toLowerCase();
    setFmt(FMTS.some(([k]) => k === ex) ? ex : 'docx');
    applyPage(); zoom(); status(); nav(); recent();
  }
  function shown(on) { if (on && ed) setTimeout(() => ed.focus({ preventScroll: true }), 60); }
  (window.SoftTools = window.SoftTools || {}).word = { left, right, mount, shown, _toDocx: () => htmlToDocx(), _fromDocx: (b) => docxToHtml(b) };
})();
