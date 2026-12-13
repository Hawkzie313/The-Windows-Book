/* =========================================================
   Software › Photo edit — between Paint and Photoshop
   Adjust (light, colour, effects), one-click looks, crop with fixed shapes,
   rotate, flip, resize, a brush, lines, arrows, boxes, circles, text and a
   colour picker. Undo / redo. Saves PNG, JPG or WebP. Paste (Ctrl+V) or drop
   a picture to start; Screenshots can send one here.
   The picture itself is only changed by crop / rotate / resize / drawing;
   the adjustments stay changeable until you save.
   ========================================================= */
(function () {
  const T = () => window.TwbSoft;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const ADJ = [
    ['Light', [['exposure', 'Exposure', -100, 100], ['bright', 'Brightness', -100, 100], ['contrast', 'Contrast', -100, 100], ['fade', 'Fade', 0, 100]]],
    ['Colour', [['sat', 'Saturation', -100, 100], ['temp', 'Temperature', -100, 100], ['tint', 'Tint', -100, 100], ['hue', 'Hue', -180, 180]]],
    ['Effects', [['vignette', 'Vignette', -100, 100], ['blur', 'Blur', 0, 100], ['sharpen', 'Sharpen', 0, 100], ['grain', 'Grain', 0, 100], ['sepia', 'Sepia', 0, 100], ['gray', 'Black & white', 0, 100]]],
  ];
  const ZERO = Object.fromEntries(ADJ.flatMap(([, l]) => l.map(([k]) => [k, 0])));
  const LOOKS = [
    ['none', 'Original', {}], ['gold', 'Golden', { temp: 35, sat: 12, contrast: 8, vignette: 25 }], ['royal', 'Royal', { tint: 30, temp: -12, contrast: 14, vignette: 35, sat: 8 }],
    ['mono', 'Mono', { gray: 100, contrast: 12 }], ['noir', 'Noir', { gray: 100, contrast: 45, exposure: -10, vignette: 45, grain: 18 }], ['sepia', 'Sepia', { sepia: 80, fade: 10, vignette: 20 }],
    ['vintage', 'Vintage', { fade: 30, sat: -25, temp: 25, grain: 25, vignette: 30 }], ['vivid', 'Vivid', { sat: 40, contrast: 18, sharpen: 25 }], ['cool', 'Cool', { temp: -40, sat: 5 }],
    ['warm', 'Warm', { temp: 45, exposure: 5 }], ['dream', 'Dream', { blur: 6, fade: 25, tint: 20, exposure: 10 }], ['night', 'Night', { exposure: -25, temp: -45, contrast: 20, sat: -20 }],
  ];
  const TOOLS = [['move', '✥', 'Move / look'], ['crop', '⛶', 'Crop'], ['brush', '✎', 'Brush'], ['line', '╱', 'Line'], ['arrow', '➚', 'Arrow'], ['rect', '▭', 'Box'], ['ellipse', '◯', 'Circle'], ['text', 'T', 'Text'], ['pick', '⊙', 'Pick a colour']];
  const RATIOS = [['free', 'Free'], ['1', '1 : 1'], ['1.3333', '4 : 3'], ['1.5', '3 : 2'], ['1.7778', '16 : 9'], ['0.5625', '9 : 16'], ['0.75', '3 : 4']];

  const S = {
    base: null, name: '', path: '', a: { ...ZERO }, look: 'none', tool: 'move', color: '#f5dc85', size: 8, fill: false, ratio: 'free', fmt: 'png', q: 92,
    zoom: 0, hist: [], fut: [], crop: null, drag: null, dirty: false,
  };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; };
  const clone = (c) => { const n = canvas(c.width, c.height); n.getContext('2d').drawImage(c, 0, 0); return n; };

  /* ---------- the look of the picture: css filters + overlays + sharpen ---------- */
  let noise = null;
  function render(out, scale) {
    const b = S.base, a = S.a, g = out.getContext('2d', { willReadFrequently: a.sharpen > 0 });
    const w = out.width, h = out.height;
    g.clearRect(0, 0, w, h); g.save();
    const br = ((100 + a.bright) / 100) * Math.pow(2, a.exposure / 60);
    g.filter = `brightness(${br}) contrast(${(100 + a.contrast) / 100}) saturate(${(100 + a.sat) / 100}) hue-rotate(${a.hue}deg) sepia(${a.sepia}%) grayscale(${a.gray}%)${a.blur ? ` blur(${(a.blur / 100) * 12 * scale * Math.max(1, Math.min(b.width, b.height) / 1000)}px)` : ''}`;
    if (a.blur) { g.drawImage(b, -2, -2, w + 4, h + 4); } // blur would fade the edges otherwise
    g.drawImage(b, 0, 0, w, h); g.restore();
    const over = (mode, alpha, paint) => { if (!alpha) return; g.save(); g.globalCompositeOperation = mode; g.globalAlpha = Math.min(1, alpha); paint(); g.restore(); };
    over('soft-light', Math.abs(a.temp) / 100 * 0.7, () => { g.fillStyle = a.temp > 0 ? '#ff9a2e' : '#2e8cff'; g.fillRect(0, 0, w, h); });
    over('soft-light', Math.abs(a.tint) / 100 * 0.6, () => { g.fillStyle = a.tint > 0 ? '#ff3ed2' : '#3eff6a'; g.fillRect(0, 0, w, h); });
    over('screen', a.fade / 100 * 0.45, () => { g.fillStyle = '#4a3a58'; g.fillRect(0, 0, w, h); });
    if (a.vignette) {
      const v = Math.abs(a.vignette) / 100, r = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.22, w / 2, h / 2, Math.hypot(w, h) / 2);
      const col = a.vignette > 0 ? '0,0,0' : '255,255,255';
      r.addColorStop(0, `rgba(${col},0)`); r.addColorStop(1, `rgba(${col},${v})`);
      g.save(); g.fillStyle = r; g.fillRect(0, 0, w, h); g.restore();
    }
    if (a.grain) over('overlay', a.grain / 100 * 0.55, () => {
      if (!noise) { noise = canvas(160, 160); const ng = noise.getContext('2d'), d = ng.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } ng.putImageData(d, 0, 0); }
      g.fillStyle = g.createPattern(noise, 'repeat'); g.fillRect(0, 0, w, h);
    });
    if (a.sharpen) sharpen(g, w, h, a.sharpen / 100);
  }
  function sharpen(g, w, h, amt) {
    const src = g.getImageData(0, 0, w, h), s = src.data, o = new Uint8ClampedArray(s), k = amt * 1.2;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v = s[i + c] * (1 + 4 * k) - k * (s[i - 4 + c] + s[i + 4 + c] + s[i - w * 4 + c] + s[i + w * 4 + c]);
        o[i + c] = v;
      }
    }
    src.data.set(o); g.putImageData(src, 0, 0);
  }

  /* ---------- panels ---------- */
  function left() {
    return `<section class="pane only-photo sw-side ph-side">
      <div class="sw-btnrow"><button class="chip ph-open">Open…</button><button class="chip ph-blank">＋ Blank</button><button class="gold-btn sm ph-save">Save</button><button class="chip ph-saveas">Save as…</button></div>
      <div class="frm two"><label>Save as<select class="ph-fmt"><option value="png">PNG</option><option value="jpg">JPG</option><option value="webp">WebP</option></select></label><label class="ph-qwrap">Quality <input type="range" class="ph-q" min="40" max="100"></label></div>
      <div class="ph-acc">
        <h4 class="sw-h ph-sec" data-sec="looks">Looks</h4>
        <div class="ph-looks" data-body="looks">${LOOKS.map(([k, n]) => `<button class="ph-look" data-look="${k}"><canvas width="64" height="44"></canvas><span>${n}</span></button>`).join('')}</div>
        ${ADJ.map(([sec, list]) => `<h4 class="sw-h ph-sec" data-sec="${sec}">${sec}<button class="ico sm ph-resetsec" data-reset="${sec}" title="Reset ${sec.toLowerCase()}">↺</button></h4>
          <div class="ph-adj" data-body="${sec}">${list.map(([k, n, mi, ma]) => `<label class="ph-sl"><span>${n}</span><input type="range" data-a="${k}" min="${mi}" max="${ma}" value="0"><output data-o="${k}">0</output></label>`).join('')}</div>`).join('')}
      </div>
    </section>`;
  }
  function right() {
    return `<section class="pane grow only-photo sw-work ph-box">
      <div class="sw-bar ph-bar">
        <div class="ph-tools">${TOOLS.map(([k, i, n]) => `<button class="ico ph-tool" data-tool="${k}" title="${n}">${i}</button>`).join('')}</div>
        <span class="ph-sep"></span>
        <input type="color" class="ph-color" title="Colour"><label class="ph-size" title="Size"><input type="range" class="ph-sz" min="1" max="80"><output class="ph-szo"></output></label>
        <label class="ph-fillw" title="Fill boxes and circles"><input type="checkbox" class="ph-fill"> Fill</label>
        <span class="ph-sep"></span>
        <button class="ico ph-rotl" title="Rotate left">⟲</button><button class="ico ph-rotr" title="Rotate right">⟳</button><button class="ico ph-fliph" title="Flip left–right">⇋</button><button class="ico ph-flipv" title="Flip upside down">⇅</button><button class="ico ph-resize" title="Resize">⤡</button>
        <span class="ph-sep"></span>
        <button class="ico ph-undo" title="Undo (Ctrl+Z)">↶</button><button class="ico ph-redo" title="Redo (Ctrl+Y)">↷</button>
        <span class="ph-grow"></span>
        <button class="ico ph-zout" title="Smaller">−</button><button class="chip sm ph-zfit" title="Fit / 100 %">Fit</button><button class="ico ph-zin" title="Bigger">＋</button>
        <button class="ico sw-fullbtn" title="Full page — use both pages">⤢</button>
      </div>
      <div class="ph-cropbar" hidden><span>Crop shape</span>${RATIOS.map(([k, n]) => `<button class="chip sm ph-ratio" data-r="${k}">${n}</button>`).join('')}<span class="ph-grow"></span><span class="ph-cropsz"></span><button class="chip sm ph-cropno">Cancel</button><button class="gold-btn sm ph-cropok">✓ Crop</button></div>
      <div class="ph-stage" tabindex="0"><div class="ph-inner"><canvas class="ph-view"></canvas><canvas class="ph-over"></canvas></div>
        <div class="ph-empty sw-emptybig"><b>◐</b><p>Open a picture, paste one (Ctrl+V) or drop it here.</p><p><button class="gold-btn sm ph-open">Open a picture…</button> <button class="chip ph-blank">＋ Blank picture</button></p></div></div>
      <div class="sw-status ph-status"></div>
    </section>`;
  }

  /* ---------- the view ---------- */
  let box, side, stage, inner, view, over;
  const q = (c) => box.querySelector(c);
  function fitScale() { if (!S.base) return 1; const r = stage.getBoundingClientRect(), z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1; return Math.min((r.width / z - 24) / S.base.width, (r.height / z - 24) / S.base.height, 1); }
  const scale = () => (S.zoom || fitScale());
  let rq = 0;
  function paint() { cancelAnimationFrame(rq); rq = requestAnimationFrame(paintNow); }
  function paintNow() {
    if (!box) return;
    box.classList.toggle('ph-has', !!S.base);
    if (!S.base) { status(); return; }
    const s = scale(), dpr = Math.min(2, devicePixelRatio || 1);
    const cw = Math.round(S.base.width * s), ch = Math.round(S.base.height * s);
    const rw = Math.min(S.base.width, Math.round(cw * dpr)), rh = Math.min(S.base.height, Math.round(ch * dpr));
    if (view.width !== rw || view.height !== rh) { view.width = rw; view.height = rh; }
    if (over.width !== cw || over.height !== ch) { over.width = cw; over.height = ch; }
    [view, over].forEach((c) => { c.style.width = cw + 'px'; c.style.height = ch + 'px'; });
    inner.style.width = cw + 'px'; inner.style.height = ch + 'px';
    render(view, rw / S.base.width);
    drawOver(); status();
  }
  function status() {
    const el = q('.ph-status');
    if (!S.base) { el.innerHTML = '<span>No picture</span>'; return; }
    el.innerHTML = `<span>${esc(S.name || 'Untitled')}${S.dirty ? ' ●' : ''}</span><span>${S.base.width} × ${S.base.height} px</span><span>${Math.round(scale() * 100)} %</span><span>${TOOLS.find((t) => t[0] === S.tool)[2]}</span>${S.pos ? `<span>${S.pos}</span>` : ''}`;
    q('.ph-zfit').textContent = S.zoom ? 'Fit' : '100 %';
    q('.ph-undo').disabled = !S.hist.length; q('.ph-redo').disabled = !S.fut.length;
  }
  // the overlay: crop box, or the shape being drawn
  function drawOver() {
    const g = over.getContext('2d'), s = scale(); g.clearRect(0, 0, over.width, over.height);
    if (S.tool === 'crop' && S.crop) {
      const c = S.crop, x = c.x * s, y = c.y * s, w = c.w * s, h = c.h * s;
      g.fillStyle = 'rgba(7,4,11,.62)'; g.fillRect(0, 0, over.width, over.height); g.clearRect(x, y, w, h);
      g.strokeStyle = '#f5dc85'; g.lineWidth = 1.5; g.strokeRect(x + .5, y + .5, w - 1, h - 1);
      g.strokeStyle = 'rgba(245,220,133,.35)'; g.lineWidth = 1; g.beginPath();
      for (let i = 1; i < 3; i++) { g.moveTo(x + (w * i) / 3, y); g.lineTo(x + (w * i) / 3, y + h); g.moveTo(x, y + (h * i) / 3); g.lineTo(x + w, y + (h * i) / 3); } g.stroke();
      g.fillStyle = '#d4a640'; handles(c).forEach(([hx, hy]) => g.fillRect(hx * s - 5, hy * s - 5, 10, 10));
      q('.ph-cropsz').textContent = `${Math.round(c.w)} × ${Math.round(c.h)}`;
    }
    if (S.drag && S.drag.shape) { g.save(); g.scale(s, s); shape(g, S.drag.shape); g.restore(); }
  }
  const handles = (c) => [[c.x, c.y], [c.x + c.w / 2, c.y], [c.x + c.w, c.y], [c.x + c.w, c.y + c.h / 2], [c.x + c.w, c.y + c.h], [c.x + c.w / 2, c.y + c.h], [c.x, c.y + c.h], [c.x, c.y + c.h / 2]];
  function shape(g, sh) {
    g.save(); g.strokeStyle = g.fillStyle = sh.color; g.lineWidth = sh.size; g.lineCap = 'round'; g.lineJoin = 'round';
    const { x1, y1, x2, y2 } = sh;
    if (sh.kind === 'line' || sh.kind === 'arrow') {
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      if (sh.kind === 'arrow') { const an = Math.atan2(y2 - y1, x2 - x1), L = Math.max(12, sh.size * 3.2); g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - L * Math.cos(an - 0.45), y2 - L * Math.sin(an - 0.45)); g.lineTo(x2 - L * Math.cos(an + 0.45), y2 - L * Math.sin(an + 0.45)); g.closePath(); g.fill(); }
    } else if (sh.kind === 'rect') { const r = [Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)]; sh.fill ? g.fillRect(...r) : g.strokeRect(...r); }
    else if (sh.kind === 'ellipse') { g.beginPath(); g.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2); sh.fill ? g.fill() : g.stroke(); }
    g.restore();
  }

  /* ---------- history ---------- */
  const maxSteps = () => (S.base ? Math.max(3, Math.min(25, Math.floor(4e8 / (S.base.width * S.base.height * 4)))) : 25);
  function snap() { return { base: S.base, a: { ...S.a }, look: S.look }; }
  function push(keepBase) {
    const s = snap(); if (!keepBase && S.base) s.base = clone(S.base);
    S.hist.push(s); if (S.hist.length > maxSteps()) S.hist.shift(); S.fut = []; S.dirty = true;
  }
  function restoreSnap(s) { S.base = s.base; S.a = { ...s.a }; S.look = s.look; syncSide(); paint(); }
  function undo() { if (!S.hist.length) return; S.fut.push(snap()); restoreSnap(S.hist.pop()); }
  function redo() { if (!S.fut.length) return; S.hist.push(snap()); restoreSnap(S.fut.pop()); }

  /* ---------- picture in / out ---------- */
  async function loadBlob(blob, name, path) {
    let bmp;
    try { bmp = await createImageBitmap(blob); } catch { return T().toast('That picture could not be read', '!'); }
    if (S.dirty && S.base) { const r = await T().ask('Open another picture?', [{ key: 'w', label: `${S.name || 'This picture'} has changes that are not saved`, value: 'drop', options: [['drop', 'Open it and drop the changes'], ['keep', 'Keep this one']] }], 'OK'); if (!r || r.w === 'keep') return; }
    const c = canvas(bmp.width, bmp.height); c.getContext('2d').drawImage(bmp, 0, 0); bmp.close && bmp.close();
    Object.assign(S, { base: c, name: name || 'Picture.png', path: path || '', a: { ...ZERO }, look: 'none', hist: [], fut: [], crop: null, zoom: 0, dirty: false });
    const ext = (S.name.split('.').pop() || '').toLowerCase(); S.fmt = ext === 'jpeg' || ext === 'jpg' ? 'jpg' : ext === 'webp' ? 'webp' : 'png';
    if (S.tool === 'crop') setTool('move');
    syncSide(); thumbs(); paint();
  }
  const fromB64 = (b64, name, path) => loadBlob(new Blob([T().b64ToBytes(b64)]), name, path);
  async function openPic() {
    let f; try { f = await T().open('photo', 'image/*'); } catch (e) { return T().toast(String(e.message || e), '!'); }
    if (f) fromB64(f.b64, f.name, f.path);
  }
  async function blank() {
    const r = await T().ask('A blank picture', [{ key: 'w', label: 'Width (px)', value: 1920, type: 'number', min: 1, max: 12000 }, { key: 'h', label: 'Height (px)', value: 1080, type: 'number', min: 1, max: 12000 },
      { key: 'bg', label: 'Background', value: 'white', options: [['white', 'White'], ['black', 'Black'], ['#100818', 'Night purple'], ['none', 'See-through']] }], 'Make it');
    if (!r) return;
    const c = canvas(Math.min(12000, +r.w || 1920), Math.min(12000, +r.h || 1080)), g = c.getContext('2d');
    if (r.bg !== 'none') { g.fillStyle = r.bg; g.fillRect(0, 0, c.width, c.height); }
    Object.assign(S, { base: c, name: 'Picture.png', path: '', a: { ...ZERO }, look: 'none', hist: [], fut: [], zoom: 0, dirty: true, fmt: 'png' });
    syncSide(); thumbs(); paint();
  }
  async function savePic(as) {
    if (!S.base) return;
    const out = canvas(S.base.width, S.base.height);
    if (S.fmt === 'jpg') { const g = out.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height); }
    const tmp = canvas(S.base.width, S.base.height); render(tmp, 1); out.getContext('2d').drawImage(tmp, 0, 0);
    const mime = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[S.fmt];
    const blob = await new Promise((r) => out.toBlob(r, mime, S.q / 100));
    if (!blob) return T().toast('Could not make the picture', '!');
    const b64 = T().bytesToB64(new Uint8Array(await blob.arrayBuffer()));
    const base = (S.name || 'Picture').replace(/\.[^.]+$/, '');
    const sameFmt = S.path && new RegExp('\\.(' + (S.fmt === 'jpg' ? 'jpe?g' : S.fmt) + ')$', 'i').test(S.path);
    let r; try { r = await T().saveFile({ kind: 'photo', path: as || !sameFmt ? null : S.path, name: base + '.' + S.fmt, b64, ext: [S.fmt === 'jpg' ? 'jpg' : S.fmt] }); }
    catch (e) { return T().toast('Could not save: ' + (e.message || e), '!'); }
    if (!r) return;
    S.path = r.path || ''; S.name = r.name || S.name; S.dirty = false; status(); T().toast(`Saved ${S.name}`, '✓');
  }

  /* ---------- transform ---------- */
  function rotate(dir) {
    if (!S.base) return; push(true);
    const b = S.base, c = canvas(b.height, b.width), g = c.getContext('2d');
    g.translate(c.width / 2, c.height / 2); g.rotate((dir * Math.PI) / 2); g.drawImage(b, -b.width / 2, -b.height / 2);
    S.base = c; S.crop = null; paint();
  }
  function flip(h) {
    if (!S.base) return; push(true);
    const b = S.base, c = canvas(b.width, b.height), g = c.getContext('2d');
    g.translate(h ? c.width : 0, h ? 0 : c.height); g.scale(h ? -1 : 1, h ? 1 : -1); g.drawImage(b, 0, 0); S.base = c; paint();
  }
  async function resize() {
    if (!S.base) return;
    const r = await T().ask('Resize', [{ key: 'w', label: 'Width (px) — height follows', value: S.base.width, type: 'number', min: 1, max: 16000 }, { key: 'how', label: 'Or by percent', value: '', options: [['', 'Use the width'], ['25', '25 %'], ['50', '50 %'], ['75', '75 %'], ['150', '150 %'], ['200', '200 %']] }], 'Resize');
    if (!r) return;
    const f = r.how ? +r.how / 100 : Math.max(1, Math.min(16000, +r.w || S.base.width)) / S.base.width;
    const w = Math.max(1, Math.round(S.base.width * f)), h = Math.max(1, Math.round(S.base.height * f));
    if (w * h > 2.6e8) return T().toast('That would be too big', '!');
    push(true); const c = canvas(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(S.base, 0, 0, w, h); S.base = c; S.zoom = 0; paint();
  }
  function startCrop() { S.crop = { x: 0, y: 0, w: S.base.width, h: S.base.height }; setRatio(S.ratio); }
  function setRatio(r) {
    S.ratio = r; box.querySelectorAll('.ph-ratio').forEach((b) => b.classList.toggle('on', b.dataset.r === r));
    if (S.crop && r !== 'free') { const R = +r, B = S.base; let w = B.width, h = w / R; if (h > B.height) { h = B.height; w = h * R; } S.crop = { x: (B.width - w) / 2, y: (B.height - h) / 2, w, h }; }
    drawOver();
  }
  function applyCrop() {
    const c = S.crop; if (!c || c.w < 2 || c.h < 2) return;
    push(true); const n = canvas(Math.round(c.w), Math.round(c.h)); n.getContext('2d').drawImage(S.base, -Math.round(c.x), -Math.round(c.y)); S.base = n; S.crop = null; S.zoom = 0; setTool('move'); paint();
  }

  /* ---------- tools on the picture ---------- */
  function setTool(t) {
    if (S.tool === 'crop' && t !== 'crop') S.crop = null;
    S.tool = t; box.querySelectorAll('.ph-tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
    q('.ph-cropbar').hidden = t !== 'crop'; stage.dataset.tool = t;
    if (t === 'crop' && S.base) startCrop();
    drawOver(); status();
  }
  function pt(e) { const r = over.getBoundingClientRect(), s = S.base.width / r.width; return { x: (e.clientX - r.left) * s, y: (e.clientY - r.top) * s }; }
  function down(e) {
    if (!S.base || e.button !== 0 || !e.target.closest('.ph-inner')) return;
    const p = pt(e), s = scale();
    if (S.tool === 'move') { S.drag = { pan: true, sx: e.clientX, sy: e.clientY, l: stage.scrollLeft, t: stage.scrollTop }; }
    else if (S.tool === 'crop') {
      const c = S.crop, hit = 10 / s;
      const hi = handles(c).findIndex(([hx, hy]) => Math.abs(hx - p.x) < hit && Math.abs(hy - p.y) < hit);
      if (hi >= 0) S.drag = { crop: 'h' + hi, o: { ...c } };
      else if (p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h) S.drag = { crop: 'move', o: { ...c }, p };
      else S.drag = { crop: 'new', p };
    } else if (S.tool === 'brush') {
      push(true); S.base = clone(S.base); const g = S.base.getContext('2d');
      g.strokeStyle = S.color; g.lineWidth = S.size; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + 0.01, p.y); g.stroke();
      S.drag = { brush: true, last: p }; paint();
    } else if (['line', 'arrow', 'rect', 'ellipse'].includes(S.tool)) S.drag = { shape: { kind: S.tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y, color: S.color, size: S.size, fill: S.fill } };
    else if (S.tool === 'text') { addText(p); return; }
    else if (S.tool === 'pick') {
      const g = view.getContext('2d'), f = view.width / S.base.width, d = g.getImageData(Math.min(view.width - 1, p.x * f) | 0, Math.min(view.height - 1, p.y * f) | 0, 1, 1).data;
      S.color = '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join(''); q('.ph-color').value = S.color; T().toast('Colour ' + S.color, '⊙'); setTool('brush'); return;
    } else return;
    e.preventDefault(); over.setPointerCapture && over.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (S.base && e.target.closest && e.target.closest('.ph-inner')) { const p = pt(e); S.pos = `${Math.round(p.x)}, ${Math.round(p.y)}`; }
    const d = S.drag; if (!d) return;
    if (d.pan) { stage.scrollLeft = d.l - (e.clientX - d.sx); stage.scrollTop = d.t - (e.clientY - d.sy); return; }
    const p = pt(e), B = S.base;
    const cl = (v, m) => Math.max(0, Math.min(m, v));
    if (d.brush) { const g = S.base.getContext('2d'); g.beginPath(); g.moveTo(d.last.x, d.last.y); g.lineTo(p.x, p.y); g.stroke(); d.last = p; paint(); return; }
    if (d.shape) {
      d.shape.x2 = p.x; d.shape.y2 = p.y;
      if (e.shiftKey) { if (d.shape.kind === 'rect' || d.shape.kind === 'ellipse') { const m = Math.max(Math.abs(p.x - d.shape.x1), Math.abs(p.y - d.shape.y1)); d.shape.x2 = d.shape.x1 + Math.sign(p.x - d.shape.x1) * m; d.shape.y2 = d.shape.y1 + Math.sign(p.y - d.shape.y1) * m; } else { const an = Math.round(Math.atan2(p.y - d.shape.y1, p.x - d.shape.x1) / (Math.PI / 4)) * (Math.PI / 4), L = Math.hypot(p.x - d.shape.x1, p.y - d.shape.y1); d.shape.x2 = d.shape.x1 + L * Math.cos(an); d.shape.y2 = d.shape.y1 + L * Math.sin(an); } }
      drawOver(); return;
    }
    if (d.crop) {
      const R = S.ratio === 'free' ? 0 : +S.ratio; let c;
      if (d.crop === 'move') { c = { ...d.o, x: cl(d.o.x + p.x - d.p.x, B.width - d.o.w), y: cl(d.o.y + p.y - d.p.y, B.height - d.o.h) }; }
      else if (d.crop === 'new') {
        const x = cl(p.x, B.width), y = cl(p.y, B.height); let w = x - d.p.x, h = y - d.p.y;
        if (R) { h = Math.sign(h || 1) * Math.abs(w) / R; }
        c = { x: Math.min(d.p.x, d.p.x + w), y: Math.min(d.p.y, d.p.y + h), w: Math.abs(w), h: Math.abs(h) };
      } else {
        const i = +d.crop.slice(1), o = d.o; let x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h;
        if ([0, 6, 7].includes(i)) x1 = cl(p.x, x2 - 4); if ([2, 3, 4].includes(i)) x2 = cl(p.x, B.width) < x1 + 4 ? x1 + 4 : cl(p.x, B.width);
        if ([0, 1, 2].includes(i)) y1 = cl(p.y, y2 - 4); if ([4, 5, 6].includes(i)) y2 = cl(p.y, B.height) < y1 + 4 ? y1 + 4 : cl(p.y, B.height);
        if (R) { const w = x2 - x1, h = w / R; if ([0, 1, 2].includes(i)) y1 = y2 - h; else y2 = y1 + h; }
        c = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      }
      if (c.x >= 0 && c.y >= 0 && c.x + c.w <= B.width + 0.5 && c.y + c.h <= B.height + 0.5) S.crop = c;
      drawOver(); return;
    }
  }
  function up() {
    const d = S.drag; S.drag = null; if (!d) return;
    if (d.shape) { const sh = d.shape; if (Math.hypot(sh.x2 - sh.x1, sh.y2 - sh.y1) > 2) { push(true); S.base = clone(S.base); shape(S.base.getContext('2d'), sh); paint(); } else drawOver(); }
    if (d.brush || d.crop) { drawOver(); status(); }
  }
  async function addText(p) {
    const r = await T().ask('Text', [{ key: 't', label: 'What should it say?', value: '' }, { key: 's', label: 'Size (px)', value: Math.max(16, Math.round(S.base.width / 30)), type: 'number', min: 6, max: 800 },
      { key: 'f', label: 'Font', value: 'Georgia', options: [['Georgia', 'Book (Georgia)'], ['Cinzel, Georgia', 'Cinzel'], ['Segoe UI', 'Segoe UI'], ['Impact', 'Impact'], ['Consolas', 'Consolas'], ['Comic Sans MS', 'Comic Sans']] }], 'Add text');
    if (!r || !r.t.trim()) return;
    push(true); S.base = clone(S.base); const g = S.base.getContext('2d');
    g.font = `${Math.max(6, +r.s || 32)}px ${r.f}`; g.fillStyle = S.color; g.textBaseline = 'top';
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = Math.max(2, (+r.s || 32) / 14);
    r.t.split('\\n').forEach((line, i) => g.fillText(line, p.x, p.y + i * (+r.s || 32) * 1.2));
    paint();
  }

  /* ---------- the left page ---------- */
  function syncSide() {
    if (!side) return;
    side.querySelectorAll('[data-a]').forEach((i) => { i.value = S.a[i.dataset.a]; side.querySelector(`[data-o="${i.dataset.a}"]`).textContent = S.a[i.dataset.a]; });
    side.querySelectorAll('.ph-look').forEach((b) => b.classList.toggle('on', b.dataset.look === S.look));
    side.querySelector('.ph-fmt').value = S.fmt; side.querySelector('.ph-q').value = S.q; side.querySelector('.ph-qwrap').hidden = S.fmt === 'png';
  }
  function thumbs() {
    if (!side) return;
    side.querySelectorAll('.ph-look').forEach((b) => {
      const c = b.querySelector('canvas'), g = c.getContext('2d');
      if (!S.base) { g.fillStyle = '#1d0f2c'; g.fillRect(0, 0, c.width, c.height); return; }
      const keep = S.a, src = S.base, f = Math.max(c.width / src.width, c.height / src.height);
      const small = canvas(c.width, c.height); small.getContext('2d').drawImage(src, (c.width - src.width * f) / 2, (c.height - src.height * f) / 2, src.width * f, src.height * f);
      S.base = small; S.a = { ...ZERO, ...(LOOKS.find((l) => l[0] === b.dataset.look)[2]) }; render(c, c.width / src.width); S.base = src; S.a = keep;
    });
  }

  function mount(L, R) {
    box = R.querySelector('.ph-box'); side = L.querySelector('.ph-side'); if (!box) return;
    stage = q('.ph-stage'); inner = q('.ph-inner'); view = q('.ph-view'); over = q('.ph-over');
    q('.ph-color').value = S.color; q('.ph-sz').value = S.size; q('.ph-szo').textContent = S.size; q('.ph-fill').checked = S.fill;
    const onClick = (e) => {
      const t = e.target;
      if (t.closest('.ph-open')) return openPic();
      if (t.closest('.ph-blank')) return blank();
      if (t.closest('.ph-saveas')) return savePic(true);
      if (t.closest('.ph-save')) return savePic(false);
      const tl = t.closest('.ph-tool'); if (tl) return setTool(tl.dataset.tool);
      if (t.closest('.ph-rotl')) return rotate(-1);
      if (t.closest('.ph-rotr')) return rotate(1);
      if (t.closest('.ph-fliph')) return flip(true);
      if (t.closest('.ph-flipv')) return flip(false);
      if (t.closest('.ph-resize')) return resize();
      if (t.closest('.ph-undo')) return undo();
      if (t.closest('.ph-redo')) return redo();
      if (t.closest('.ph-zin')) { S.zoom = Math.min(8, scale() * 1.25); return paint(); }
      if (t.closest('.ph-zout')) { S.zoom = Math.max(0.03, scale() / 1.25); return paint(); }
      if (t.closest('.ph-zfit')) { S.zoom = S.zoom ? 0 : 1; return paint(); }
      if (t.closest('.sw-fullbtn')) return T().full(box);
      const rb = t.closest('.ph-ratio'); if (rb) return setRatio(rb.dataset.r);
      if (t.closest('.ph-cropok')) return applyCrop();
      if (t.closest('.ph-cropno')) return setTool('move');
      const lk = t.closest('.ph-look'); if (lk && S.base) { push(true); S.look = lk.dataset.look; S.a = { ...ZERO, ...(LOOKS.find((l) => l[0] === S.look)[2]) }; syncSide(); return paint(); }
      const rs = t.closest('[data-reset]'); if (rs && S.base) { e.stopPropagation(); push(true); ADJ.find(([n]) => n === rs.dataset.reset)[1].forEach(([k]) => { S.a[k] = 0; }); syncSide(); return paint(); }
      const sec = t.closest('.ph-sec'); if (sec) { const b = side.querySelector(`[data-body="${sec.dataset.sec}"]`); b.hidden = !b.hidden; sec.classList.toggle('shut', b.hidden); }
    };
    box.addEventListener('click', onClick); side && side.addEventListener('click', onClick);
    box.addEventListener('sw-resize', () => paint());
    new ResizeObserver(() => { if (!S.zoom) paint(); }).observe(stage);
    box.addEventListener('input', (e) => {
      if (e.target.classList.contains('ph-color')) S.color = e.target.value;
      if (e.target.classList.contains('ph-sz')) { S.size = +e.target.value; q('.ph-szo').textContent = S.size; }
    });
    box.addEventListener('change', (e) => { if (e.target.classList.contains('ph-fill')) S.fill = e.target.checked; });
    if (side) {
      let pushed = false;
      side.addEventListener('input', (e) => {
        const k = e.target.dataset.a; if (!k || !S.base) return;
        if (!pushed) { push(true); pushed = true; }
        S.a[k] = +e.target.value; S.look = ''; side.querySelector(`[data-o="${k}"]`).textContent = S.a[k];
        side.querySelectorAll('.ph-look').forEach((b) => b.classList.remove('on')); paint();
      });
      side.addEventListener('change', (e) => {
        if (e.target.dataset.a) pushed = false;
        if (e.target.classList.contains('ph-fmt')) { S.fmt = e.target.value; syncSide(); }
        if (e.target.classList.contains('ph-q')) S.q = +e.target.value;
      });
      side.addEventListener('dblclick', (e) => { const k = e.target.dataset && e.target.dataset.a; if (k && S.base) { push(true); S.a[k] = 0; syncSide(); paint(); } });
    }
    stage.addEventListener('pointerdown', down); addEventListener('pointermove', (e) => { if (box.isConnected) move(e); }); addEventListener('pointerup', up);
    stage.addEventListener('wheel', (e) => { if (!e.ctrlKey || !S.base) return; e.preventDefault(); S.zoom = Math.max(0.03, Math.min(8, scale() * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); paint(); }, { passive: false });
    stage.addEventListener('dblclick', (e) => { if (S.tool === 'crop' && S.crop) applyCrop(); });
    stage.addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('drop'); });
    stage.addEventListener('dragleave', () => stage.classList.remove('drop'));
    stage.addEventListener('drop', (e) => { e.preventDefault(); stage.classList.remove('drop'); const f = [...(e.dataTransfer.files || [])].find((x) => x.type.startsWith('image/')); if (f) loadBlob(f, f.name, ''); });
    box.addEventListener('keydown', (e) => {
      if (e.target.matches('input, textarea, select')) return;
      const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (ctrl && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (ctrl && k === 'y') { e.preventDefault(); redo(); }
      else if (ctrl && k === 's') { e.preventDefault(); savePic(e.shiftKey); }
      else if (ctrl && k === 'o') { e.preventDefault(); openPic(); }
      else if (k === 'enter' && S.tool === 'crop') { e.preventDefault(); applyCrop(); }
      else if (k === 'escape' && S.tool === 'crop') { e.preventDefault(); setTool('move'); }
    });
    document.addEventListener('paste', (e) => {
      if (!box.isConnected || !box.closest('.conv[data-tool="photo"], .sw-full') || e.target.matches && e.target.matches('input, textarea, [contenteditable]')) return;
      const it = [...(e.clipboardData.items || [])].find((x) => x.type.startsWith('image/')); if (!it) return;
      e.preventDefault(); loadBlob(it.getAsFile(), 'Pasted picture.png', '');
    });
    setTool(S.tool === 'crop' ? 'move' : S.tool); syncSide(); thumbs(); paint();
  }
  function shown(on, payload) {
    if (on && payload && payload.b64) fromB64(payload.b64, payload.name, payload.path);
    else if (on) { paint(); setTimeout(() => stage && stage.focus({ preventScroll: true }), 60); }
  }
  (window.SoftTools = window.SoftTools || {}).photo = { left, right, mount, shown };
})();
