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
    ['cinema', 'Cinema', { temp: 18, tint: -10, contrast: 25, sat: -10, vignette: 30, fade: 8 }], ['pastel', 'Pastel', { fade: 35, sat: -15, exposure: 12, tint: 10 }],
    ['film', 'Old film', { fade: 25, sepia: 35, grain: 40, vignette: 40, contrast: -8 }], ['polaroid', 'Instant', { temp: 20, fade: 22, contrast: -6, tint: 8, vignette: 15 }],
    ['lomo', 'Lomo', { sat: 35, contrast: 30, vignette: 60 }], ['matte', 'Matte', { fade: 40, contrast: -15, sat: -8 }],
    ['arctic', 'Arctic', { temp: -55, exposure: 12, sat: -20 }], ['sunset', 'Sunset', { temp: 60, tint: 18, sat: 20, vignette: 20 }],
    ['forest', 'Forest', { tint: -35, sat: 15, exposure: -5, vignette: 20 }], ['retro', 'Retro', { hue: -12, sat: 25, fade: 18, grain: 20 }],
    ['high', 'Bright & airy', { exposure: 30, contrast: -10, fade: 12 }], ['low', 'Moody', { exposure: -25, contrast: 30, sat: -25, vignette: 45 }],
    ['drama', 'Drama', { contrast: 50, sat: -15, sharpen: 35, vignette: 40 }], ['soft', 'Soft glow', { blur: 4, exposure: 10, fade: 15 }],
    ['sepiablue', 'Blue hour', { temp: -30, tint: 15, contrast: 10, exposure: -8 }], ['neon', 'Neon', { sat: 70, contrast: 25, tint: 25, hue: 10 }],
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
  /* ---------- the library: filters, emoji, characters, text stickers, animated GIFs ---------- */
  const EMOJI = {
    'Faces': '😀 😁 😂 🤣 😊 😍 🥰 😘 😎 🤩 🥳 😇 🤔 🤨 😏 😴 🤯 😱 😡 🥶 🥵 🤡 🤠 😈 👻 💀 👽 🤖 😺 🙈',
    'Hands': '👍 👎 👏 🙌 🤝 ✌️ 🤞 🤟 🤘 👌 👊 ✊ 🫶 💪 👋 🙏 ☝️ 👉 👈 🖐️',
    'Hearts': '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💖 💗 💓 💞 💕 💘 💝 💔 ❣️ 💯 ✨ 💫',
    'Gaming': '🎮 🕹️ 👾 🏆 🥇 🎯 🎲 ⚔️ 🛡️ 🏹 🔫 💣 🧨 💥 🔥 ⚡ 🚀 🛸 👑 💎 🗡️ 🪄 🧪 🗺️',
    'Nature': '🌸 🌹 🌻 🌷 🍀 🌿 🌵 🌲 🍁 🌈 ☀️ 🌙 ⭐ 🌟 ❄️ ☁️ 🌊 🦋 🐉 🦄 🐺 🦊 🐱 🐶 🐼',
    'Food': '🍕 🍔 🍟 🌮 🍣 🍩 🍪 🎂 🍰 🍫 🍿 🍓 🍉 🍒 ☕ 🧋 🍺 🥂 🍷 🍹',
    'Signs': '✅ ❌ ⚠️ ❓ ❗ 💤 💬 💭 🔔 📌 📍 🎵 🎶 ➡️ ⬅️ ⬆️ ⬇️ 🔴 🟢 🔵',
  };
  const CHARS = '🧙 🧙‍♀️ 🧝 🧝‍♂️ 🧛 🧛‍♀️ 🧜‍♀️ 🧜 🧚 🧞 🧟 🦸 🦸‍♀️ 🦹 🥷 💂 🕵️ 👸 🤴 🧑‍🚀 🧑‍🎤 🧑‍💻 🧑‍🎨 🧑‍🍳 🧑‍🔬 👩‍🎤 👨‍🚀 🤺 🏇 🧘 🏄 🧗 🚴 🤸 💃 🕺 👯 🧑‍🤝‍🧑 👪 🫅'.split(' ');
  const TXT = [['GG', '#2f9e44', '#fff'], ['WIN!', '#d4a640', '#2a1640'], ['LOL', '#ff6b9a', '#fff'], ['WOW', '#7048e8', '#fff'], ['EPIC', '#e8590c', '#fff'], ['NOPE', '#c92a2a', '#fff'], ['BOSS', '#212529', '#ffd43b'], ['LEVEL UP', '#1971c2', '#fff'], ['OMG', '#f08c00', '#fff'], ['NICE', '#12b886', '#fff'], ['RIP', '#495057', '#fff'], ['LOOT!', '#9c36b5', '#ffe066'], ['VICTORY', '#b8860b', '#fff'], ['DEFEAT', '#5c1a1a', '#ffc9c9'], ['BRB', '#3b5bdb', '#fff'], ['AFK', '#868e96', '#fff'], ['HELLO', '#fab005', '#2b2b2b'], ['THANK YOU', '#e64980', '#fff'], ['SALE', '#e03131', '#fff'], ['NEW', '#0ca678', '#fff']];
  const GIFFX = [['pulse', '💓', 'Pulse'], ['zoom', '🔍', 'Slow zoom'], ['shake', '📳', 'Shake'], ['sparkle', '✨', 'Sparkles'], ['rainbow', '🌈', 'Rainbow'], ['looks', '🎞', 'All filters'], ['fade', '🌅', 'Fade in'], ['snow', '❄️', 'Snow'], ['hearts', '💕', 'Hearts']];

  function left() {
    const tabs = [['looks', '🎨 Filters'], ['emoji', '😀 Emoji'], ['chars', '🧙 Characters'], ['text', '💬 Text'], ['gif', '🎞 GIF']];
    return `<section class="pane only-photo sw-side ph-side">
      <div class="sw-btnrow"><button class="chip ph-open">Open…</button><button class="chip ph-blank">＋ Blank</button><button class="gold-btn sm ph-save">Save</button><button class="chip ph-saveas">Save as…</button></div>
      <div class="frm two"><label>Save as<select class="ph-fmt"><option value="png">PNG</option><option value="jpg">JPG</option><option value="webp">WebP</option><option value="gif">GIF</option></select></label><label class="ph-qwrap">Quality <input type="range" class="ph-q" min="40" max="100"></label></div>
      <div class="sn-card ph-lib">
        <div class="seg ph-libtabs">${tabs.map(([k, n]) => `<button class="chip" data-lib="${k}">${n}</button>`).join('')}</div>
        <div class="ph-libbody" data-lb="looks"><div class="ph-looks">${LOOKS.map(([k, n]) => `<button class="ph-look" data-look="${k}"><canvas width="64" height="44"></canvas><span>${n}</span></button>`).join('')}</div></div>
        <div class="ph-libbody" data-lb="emoji" hidden>
          <div class="ph-ecats">${Object.keys(EMOJI).map((c, i) => `<button class="chip sm ${i ? '' : 'on'}" data-ecat="${c}">${c}</button>`).join('')}</div>
          <div class="ph-stk ph-emoji"></div>
        </div>
        <div class="ph-libbody" data-lb="chars" hidden><div class="ph-stk">${CHARS.map((c) => `<button class="ph-st" data-st="${c}">${c}</button>`).join('')}</div></div>
        <div class="ph-libbody" data-lb="text" hidden><div class="ph-txts">${TXT.map(([t, bg, fg], i) => `<button class="ph-tx" data-tx="${i}" style="--bg:${bg};--fg:${fg}">${t}</button>`).join('')}</div>
          <button class="chip sm ph-txown">＋ Your own words…</button></div>
        <div class="ph-libbody" data-lb="gif" hidden>
          <div class="ph-gfx">${GIFFX.map(([k, i, n]) => `<button class="ph-gf" data-gf="${k}"><b>${i}</b><span>${n}</span></button>`).join('')}</div>
          <div class="frm two"><label>Width<select class="ph-gw"><option value="320">320 px</option><option value="480" selected>480 px</option><option value="640">640 px</option></select></label><label>Speed<select class="ph-gs"><option value="12">Slow</option><option value="7" selected>Normal</option><option value="4">Fast</option></select></label></div>
          <button class="gold-btn sm ph-gmake" disabled>🎞 Make the GIF…</button>
        </div>
        <label class="ph-stsize" title="How big stickers are on the picture">Sticker size <input type="range" class="ph-ss" min="4" max="70" value="18"><output>18 %</output></label>
        <span class="sn-hint ph-libhint">Pick a sticker, then click on the picture to put it there. Undo takes it away.</span>
      </div>
      <div class="ph-cols">
        <div class="ph-acc">
          ${ADJ.map(([sec, list]) => `<h4 class="sw-h ph-sec" data-sec="${sec}">${sec}<button class="ico sm ph-resetsec" data-reset="${sec}" title="Reset ${sec.toLowerCase()}">↺</button></h4>
            <div class="ph-adj" data-body="${sec}">${list.map(([k, n, mi, ma]) => `<label class="ph-sl"><span>${n}</span><input type="range" data-a="${k}" min="${mi}" max="${ma}" value="0"><output data-o="${k}">0</output></label>`).join('')}</div>`).join('')}
        </div>
        <div class="ph-info">
          <div class="sn-card"><div class="sn-card-h"><b>🗂 Project</b></div>
            <input class="wd-in ph-pi" data-pi="title" placeholder="Title" maxlength="120">
            <input class="wd-in ph-pi" data-pi="author" placeholder="Made by" maxlength="80">
            <input class="wd-in ph-pi" data-pi="tags" placeholder="Tags (game, holiday, …)" maxlength="160">
            <textarea class="wd-in ph-pi" data-pi="notes" rows="3" placeholder="Notes" maxlength="2000"></textarea>
            <label class="sw-check"><input type="checkbox" class="ph-embed"> Put title, maker and notes inside the PNG / JPG</label>
          </div>
          <div class="sn-card"><div class="sn-card-h"><b>📐 Specs</b></div><div class="ph-specs"></div></div>
          <div class="sn-card"><div class="sn-card-h"><b>🌈 Colours</b><span class="ph-avg" title="Average colour"></span></div><canvas class="ph-histo" width="256" height="70"></canvas><div class="ph-cstats"></div></div>
        </div>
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
    if (!S.base) { status(); specs(); colours(); return; }
    const s = scale(), dpr = Math.min(2, devicePixelRatio || 1);
    const cw = Math.round(S.base.width * s), ch = Math.round(S.base.height * s);
    const rw = Math.min(S.base.width, Math.round(cw * dpr)), rh = Math.min(S.base.height, Math.round(ch * dpr));
    if (view.width !== rw || view.height !== rh) { view.width = rw; view.height = rh; }
    if (over.width !== cw || over.height !== ch) { over.width = cw; over.height = ch; }
    [view, over].forEach((c) => { c.style.width = cw + 'px'; c.style.height = ch + 'px'; });
    inner.style.width = cw + 'px'; inner.style.height = ch + 'px';
    render(view, rw / S.base.width);
    drawOver(); status(); specs(); colours();
  }
  function status() {
    const el = q('.ph-status');
    if (!S.base) { el.innerHTML = '<span>No picture</span>'; return; }
    el.innerHTML = `<span>${esc(S.name || 'Untitled')}${S.dirty ? ' ●' : ''}</span><span>${S.base.width} × ${S.base.height} px</span><span>${Math.round(scale() * 100)} %</span><span>${S.tool === 'stamp' ? 'Sticker' : (TOOLS.find((t) => t[0] === S.tool) || ['', '', ''])[2]}</span>${S.pos ? `<span>${S.pos}</span>` : ''}`;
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
    const ext = (S.name.split('.').pop() || '').toLowerCase(); S.fmt = ext === 'jpeg' || ext === 'jpg' ? 'jpg' : ext === 'webp' ? 'webp' : ext === 'gif' ? 'gif' : 'png'; S.lastSize = 0;
    if (S.tool === 'crop') setTool('move');
    syncSide(); thumbs(); projLoad(); paint();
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
    Object.assign(S, { base: c, name: 'Picture.png', path: '', a: { ...ZERO }, look: 'none', hist: [], fut: [], zoom: 0, dirty: true, fmt: 'png', lastSize: 0 });
    syncSide(); thumbs(); projLoad(); paint();
  }
  async function savePic(as) {
    if (!S.base) return;
    const out = canvas(S.base.width, S.base.height);
    if (S.fmt === 'jpg') { const g = out.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height); }
    const tmp = canvas(S.base.width, S.base.height); render(tmp, 1); out.getContext('2d').drawImage(tmp, 0, 0);
    let bytes;
    if (S.fmt === 'gif') {
      if (out.width * out.height > 2.5e7) return T().toast('Too big for a GIF — make it smaller first', '!');
      bytes = framesToGif([out], 0);
    } else {
      const mime = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[S.fmt];
      const blob = await new Promise((r) => out.toBlob(r, mime, S.q / 100));
      if (!blob) return T().toast('Could not make the picture', '!');
      bytes = withMeta(new Uint8Array(await blob.arrayBuffer()), S.fmt);
    }
    const b64 = T().bytesToB64(bytes);
    const base = (S.name || 'Picture').replace(/\.[^.]+$/, '');
    const sameFmt = S.path && new RegExp('\\.(' + (S.fmt === 'jpg' ? 'jpe?g' : S.fmt) + ')$', 'i').test(S.path);
    let r; try { r = await T().saveFile({ kind: 'photo', path: as || !sameFmt ? null : S.path, name: base + '.' + S.fmt, b64, ext: [S.fmt === 'jpg' ? 'jpg' : S.fmt] }); }
    catch (e) { return T().toast('Could not save: ' + (e.message || e), '!'); }
    if (!r) return;
    S.path = r.path || ''; S.name = r.name || S.name; S.dirty = false; S.lastSize = bytes.length; projSave(); status(); specs(); T().toast(`Saved ${S.name}`, '✓');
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
    if (t !== 'stamp') { S.stamp = null; side && side.querySelectorAll('.ph-st.on, .ph-tx.on').forEach((b) => b.classList.remove('on')); }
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
    else if (S.tool === 'stamp') { stampAt(p); return; }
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
    side.querySelector('.ph-fmt').value = S.fmt; side.querySelector('.ph-q').value = S.q; side.querySelector('.ph-qwrap').hidden = S.fmt === 'png' || S.fmt === 'gif';
    const gm = side.querySelector('.ph-gmake'); if (gm) gm.disabled = !S.base || !S.gfx;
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

  /* ---------- stickers: emoji, characters and text, put on with a click ---------- */
  const stSize = () => (S.base ? Math.max(12, Math.round(Math.min(S.base.width, S.base.height) * (S.ss || 18) / 100)) : 64);
  function pickSticker(st) {
    S.stamp = st; setTool('stamp');
    side && side.querySelectorAll('.ph-st, .ph-tx').forEach((b) => b.classList.toggle('on', (st.kind === 'emoji' && b.dataset.st === st.v) || (st.kind === 'text' && b.dataset.tx != null && TXT[+b.dataset.tx] && TXT[+b.dataset.tx][0] === st.v)));
  }
  function drawSticker(g, st, x, y, size) {
    g.save();
    if (st.kind === 'emoji') {
      g.font = `${size}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = size / 18; g.shadowOffsetY = size / 30;
      g.fillText(st.v, x, y);
    } else {
      const fs = size * 0.42; g.font = `900 ${fs}px Impact, "Arial Black", "Segoe UI", sans-serif`;
      const w = g.measureText(st.v).width + fs * 0.9, h = fs * 1.45;
      g.translate(x, y); g.rotate(-0.08);
      g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = fs / 4; g.shadowOffsetY = fs / 10;
      g.fillStyle = st.bg; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, h / 2.6); g.fill();
      g.shadowColor = 'transparent'; g.lineWidth = Math.max(2, fs / 9); g.strokeStyle = '#fff'; g.stroke();
      g.fillStyle = st.fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(st.v, 0, fs * 0.04);
    }
    g.restore();
  }
  function stampAt(p) {
    if (!S.stamp || !S.base) return;
    push(true); S.base = clone(S.base); drawSticker(S.base.getContext('2d'), S.stamp, p.x, p.y, stSize()); paint();
  }
  function emojiGrid(cat) {
    const el = side && side.querySelector('.ph-emoji'); if (!el) return;
    el.innerHTML = EMOJI[cat].split(' ').map((e) => `<button class="ph-st" data-st="${e}">${e}</button>`).join('');
    side.querySelectorAll('[data-ecat]').forEach((b) => b.classList.toggle('on', b.dataset.ecat === cat));
  }

  /* ---------- animated GIF: the picture with a moving effect ---------- */
  function medianCut(px, n) {
    // px: Uint8 rgb samples. Returns a palette of up to n colours.
    let boxes = [{ a: 0, b: px.length / 3 }];
    const idx = new Uint32Array(px.length / 3); for (let i = 0; i < idx.length; i++) idx[i] = i;
    const range = (bx) => { let lo = [255, 255, 255], hi = [0, 0, 0]; for (let i = bx.a; i < bx.b; i++) { const o = idx[i] * 3; for (let c = 0; c < 3; c++) { const v = px[o + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } } const r = hi.map((h, c) => h - lo[c]); const ch = r.indexOf(Math.max(...r)); return { ch, r: r[ch] }; };
    while (boxes.length < n) {
      let best = -1, bi = -1, bch = 0;
      boxes.forEach((bx, i) => { if (bx.b - bx.a < 2) return; const { ch, r } = range(bx); const score = r * Math.log2(bx.b - bx.a + 1); if (score > best) { best = score; bi = i; bch = ch; } });
      if (bi < 0 || best <= 0) break;
      const bx = boxes[bi], sub = Array.from(idx.subarray(bx.a, bx.b)).sort((x, y) => px[x * 3 + bch] - px[y * 3 + bch]);
      idx.set(sub, bx.a); const mid = bx.a + (sub.length >> 1);
      boxes.splice(bi, 1, { a: bx.a, b: mid }, { a: mid, b: bx.b });
    }
    const pal = new Uint8Array(768);
    boxes.forEach((bx, k) => { let r = 0, g = 0, b = 0; const c = bx.b - bx.a || 1; for (let i = bx.a; i < bx.b; i++) { const o = idx[i] * 3; r += px[o]; g += px[o + 1]; b += px[o + 2]; } pal[k * 3] = r / c; pal[k * 3 + 1] = g / c; pal[k * 3 + 2] = b / c; });
    return { pal, count: boxes.length };
  }
  function mapper(pal, count) {
    const lut = new Int16Array(32768).fill(-1);
    return (r, g, b) => {
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      let v = lut[key]; if (v >= 0) return v;
      let best = 1e9; for (let i = 0; i < count; i++) { const dr = pal[i * 3] - r, dg = pal[i * 3 + 1] - g, db = pal[i * 3 + 2] - b, d = dr * dr * 2 + dg * dg * 4 + db * db * 3; if (d < best) { best = d; v = i; } }
      lut[key] = v; return v;
    };
  }
  function lzw(idx, out) {
    const minCode = 8, clear = 256, eoi = 257; out.push(minCode);
    let codeSize = 9, next = 258, dict = new Map(), cur = 0, nbits = 0; const buf = [];
    const emit = (code) => { cur |= code << nbits; nbits += codeSize; while (nbits >= 8) { buf.push(cur & 255); cur >>>= 8; nbits -= 8; } };
    emit(clear);
    let prefix = idx[0];
    for (let i = 1; i < idx.length; i++) {
      const k = idx[i], key = (prefix << 8) | k, hit = dict.get(key);
      if (hit !== undefined) { prefix = hit; continue; }
      emit(prefix);
      if (next === 4096) { emit(clear); dict = new Map(); codeSize = 9; next = 258; }
      else { if (next >= (1 << codeSize)) codeSize++; dict.set(key, next++); }
      prefix = k;
    }
    emit(prefix); emit(eoi);
    if (nbits > 0) buf.push(cur & 255);
    for (let i = 0; i < buf.length; i += 255) { const n = Math.min(255, buf.length - i); out.push(n); for (let j = 0; j < n; j++) out.push(buf[i + j]); }
    out.push(0);
  }
  function gifBytes(frames, w, h, delayCs, pal) {
    const out = []; const b = (x) => out.push(x & 255), w16 = (x) => { b(x); b(x >> 8); }, str = (s) => { for (const c of s) b(c.charCodeAt(0)); };
    str('GIF89a'); w16(w); w16(h); b(0xF7); b(0); b(0);
    for (let i = 0; i < 768; i++) b(pal[i]);
    if (frames.length > 1) { b(0x21); b(0xFF); b(11); str('NETSCAPE2.0'); b(3); b(1); w16(0); b(0); }
    for (const f of frames) { b(0x21); b(0xF9); b(4); b(0x04); w16(delayCs); b(0); b(0); b(0x2C); w16(0); w16(0); w16(w); w16(h); b(0); lzw(f, out); }
    b(0x3B);
    return new Uint8Array(out);
  }
  function framesToGif(cans, delayCs) {
    const w = cans[0].width, h = cans[0].height, datas = cans.map((c) => c.getContext('2d').getImageData(0, 0, w, h).data);
    // sample every frame for the palette
    const step = Math.max(1, Math.floor((w * h * datas.length) / 60000)), smp = [];
    datas.forEach((d) => { for (let i = 0; i < w * h; i += step) smp.push(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); });
    const { pal, count } = medianCut(new Uint8Array(smp), 256), map = mapper(pal, count);
    const frames = datas.map((d) => { const f = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) f[i] = map(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); return f; });
    return gifBytes(frames, w, h, delayCs, pal);
  }
  async function makeGif(fx) {
    if (!S.base) return T().toast('Open a picture first', '!');
    const gw = Math.min(S.base.width, +side.querySelector('.ph-gw').value || 480), gh = Math.max(1, Math.round(S.base.height * gw / S.base.width));
    const delay = +side.querySelector('.ph-gs').value || 7;
    T().toast('Making the GIF…', '🎞');
    await new Promise((r) => setTimeout(r, 30));
    const still = canvas(gw, gh); render(still, gw / S.base.width);
    const N = fx === 'looks' ? LOOKS.length : 24, out = [];
    const rnd = (i) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
    for (let i = 0; i < N; i++) {
      const t = i / N, c = canvas(gw, gh), g = c.getContext('2d');
      g.fillStyle = '#000'; g.fillRect(0, 0, gw, gh);
      const drawAt = (s, dx = 0, dy = 0) => { const w = gw * s, h = gh * s; g.drawImage(still, (gw - w) / 2 + dx, (gh - h) / 2 + dy, w, h); };
      if (fx === 'pulse') drawAt(1 + 0.06 * (1 - Math.cos(t * Math.PI * 2)) / 2 * 2);
      else if (fx === 'zoom') drawAt(1 + 0.22 * t);
      else if (fx === 'shake') drawAt(1.05, (rnd(i) - 0.5) * gw * 0.04, (rnd(i + 99) - 0.5) * gh * 0.04);
      else if (fx === 'rainbow') { g.filter = `hue-rotate(${Math.round(t * 360)}deg)`; drawAt(1); g.filter = 'none'; }
      else if (fx === 'fade') { drawAt(1); g.fillStyle = `rgba(0,0,0,${Math.max(0, 1 - t * 1.6)})`; g.fillRect(0, 0, gw, gh); }
      else if (fx === 'looks') { const keep = S.a, kb = S.base; S.base = still; S.a = { ...ZERO, ...LOOKS[i][2] }; render(c, 1); S.base = kb; S.a = keep; }
      else drawAt(1);
      if (fx === 'sparkle' || fx === 'snow' || fx === 'hearts') {
        const n = fx === 'snow' ? 40 : 16;
        for (let k = 0; k < n; k++) {
          const ph = (rnd(k + 7) + t) % 1, x = rnd(k) * gw, sz = (fx === 'snow' ? 6 : 14) + rnd(k + 3) * (fx === 'snow' ? 10 : 22);
          let y = rnd(k + 5) * gh, a = 1;
          if (fx === 'sparkle') a = Math.max(0, Math.sin(ph * Math.PI * 2));
          else if (fx === 'snow') y = ((rnd(k + 5) + t) % 1) * (gh + 20) - 10;
          else { y = gh - ((rnd(k + 5) + t) % 1) * (gh + 30); a = 0.9; }
          g.globalAlpha = a; g.font = `${sz}px "Segoe UI Emoji", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(fx === 'sparkle' ? '✨' : fx === 'snow' ? '❄' : '💕', x, y); g.globalAlpha = 1;
        }
      }
      out.push(c);
    }
    const bytes = framesToGif(out, delay);
    const base = (S.name || 'Picture').replace(/\.[^.]+$/, '');
    try { const r = await T().saveFile({ kind: 'photo', path: null, name: `${base} (${fx}).gif`, b64: T().bytesToB64(bytes), ext: ['gif'] }); if (r) T().toast(`Saved ${r.name || 'the GIF'} — ${(bytes.length / 1024).toFixed(0)} KB`, '✓'); }
    catch (e) { T().toast('Could not save: ' + (e.message || e), '!'); }
  }

  /* ---------- project info, specs and colours ---------- */
  const PKEY = 'twb-photo-proj';
  const projAll = () => { try { return JSON.parse(localStorage.getItem(PKEY) || '{}'); } catch { return {}; } };
  const projKey = () => (S.path || S.name || 'Untitled').toLowerCase();
  function projLoad() {
    if (!side) return; const p = projAll()[projKey()] || {};
    side.querySelectorAll('[data-pi]').forEach((i) => { i.value = p[i.dataset.pi] || (i.dataset.pi === 'title' && S.name ? S.name.replace(/\.[^.]+$/, '') : ''); });
    side.querySelector('.ph-embed').checked = p.embed !== false;
  }
  function projSave() {
    if (!side) return; const all = projAll(), p = {};
    side.querySelectorAll('[data-pi]').forEach((i) => { p[i.dataset.pi] = i.value; }); p.embed = side.querySelector('.ph-embed').checked; p.t = Date.now();
    all[projKey()] = p; const keys = Object.keys(all).sort((a, b) => (all[b].t || 0) - (all[a].t || 0)).slice(0, 60);
    try { localStorage.setItem(PKEY, JSON.stringify(Object.fromEntries(keys.map((k) => [k, all[k]])))); } catch {}
  }
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  function specs() {
    const el = side && side.querySelector('.ph-specs'); if (!el) return;
    if (!S.base) { el.innerHTML = '<span class="sn-hint">Open a picture to see its details.</span>'; return; }
    const w = S.base.width, h = S.base.height, g = gcd(w, h), rw = w / g, rh = h / g;
    const ratio = rw <= 32 && rh <= 32 ? `${rw} : ${rh}` : `${(w / h).toFixed(2)} : 1`;
    const cm = (px, dpi) => (px / dpi * 2.54).toFixed(1);
    const changed = Object.values(S.a).filter((v) => v).length;
    const rows = [['Size', `${w} × ${h} px`], ['Megapixels', (w * h / 1e6).toFixed(2) + ' MP'], ['Shape', `${ratio} · ${w > h ? 'wide' : w < h ? 'tall' : 'square'}`], ['Print, sharp (300 dpi)', `${cm(w, 300)} × ${cm(h, 300)} cm`], ['Print, poster (150 dpi)', `${cm(w, 150)} × ${cm(h, 150)} cm`], ['Saves as', S.fmt.toUpperCase() + (S.fmt === 'png' ? '' : ` · ${S.q} %`)], ['Filter', S.look ? (LOOKS.find((l) => l[0] === S.look) || ['', 'Own'])[1] : 'Own settings'], ['Sliders moved', String(changed)], ['Undo steps', `${S.hist.length} / ${maxSteps()}`], ['Last saved size', S.lastSize ? (S.lastSize / 1024 > 1024 ? (S.lastSize / 1048576).toFixed(2) + ' MB' : Math.round(S.lastSize / 1024) + ' KB') : '—']];
    el.innerHTML = rows.map(([k, v]) => `<div class="ph-spec"><span>${k}</span><b>${esc(v)}</b></div>`).join('');
  }
  let hT = 0;
  function colours() {
    clearTimeout(hT);
    hT = setTimeout(() => {
      const cv = side && side.querySelector('.ph-histo'); if (!cv) return;
      const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height);
      const st = side.querySelector('.ph-cstats'), av = side.querySelector('.ph-avg');
      if (!S.base || !view.width) { st.textContent = ''; av.style.background = 'transparent'; return; }
      const sw = Math.min(view.width, 320), sh = Math.max(1, Math.round(view.height * sw / view.width)), sm = canvas(sw, sh), sg = sm.getContext('2d', { willReadFrequently: true });
      sg.drawImage(view, 0, 0, sw, sh); const d = sg.getImageData(0, 0, sw, sh).data;
      const H = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)]; let r = 0, gg = 0, b = 0, lum = 0, dark = 0, light = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; H[0][d[i]]++; H[1][d[i + 1]]++; H[2][d[i + 2]]++; r += d[i]; gg += d[i + 1]; b += d[i + 2]; const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; lum += l; if (l < 20) dark++; if (l > 240) light++; n++; }
      if (!n) return;
      const mx = Math.max(...H.map((x) => Math.max(...x))) || 1;
      ['rgba(255,80,80,.55)', 'rgba(80,220,120,.55)', 'rgba(90,150,255,.55)'].forEach((col, c) => { g.fillStyle = col; g.globalCompositeOperation = 'screen'; for (let x = 0; x < 256; x++) { const v = H[c][x] / mx * cv.height; g.fillRect(x, cv.height - v, 1, v); } });
      g.globalCompositeOperation = 'source-over';
      const hex = '#' + [r, gg, b].map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('');
      av.style.background = hex; av.title = 'Average colour ' + hex;
      st.innerHTML = `<span>Brightness <b>${Math.round(lum / n / 2.55)} %</b></span><span>Too dark <b>${(dark / n * 100).toFixed(1)} %</b></span><span>Too bright <b>${(light / n * 100).toFixed(1)} %</b></span>`;
    }, 250);
  }
  /* title, maker and notes inside the file: PNG text chunks, a JPG comment */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return (u) => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = t[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }; })();
  function withMeta(bytes, fmt) {
    if (!side || !side.querySelector('.ph-embed').checked) return bytes;
    const p = {}; side.querySelectorAll('[data-pi]').forEach((i) => { if (i.value.trim()) p[i.dataset.pi] = i.value.trim(); });
    const pairs = [['Title', p.title], ['Author', p.author], ['Keywords', p.tags], ['Description', p.notes], ['Software', 'The Windows Book']].filter(([, v]) => v);
    if (fmt === 'png') {
      const enc = new TextEncoder(), chunks = pairs.map(([k, v]) => {
        const data = new Uint8Array([...enc.encode(k), 0, 0, 0, 0, 0, ...enc.encode(v)]); // iTXt: keyword, no compression, no language
        const type = enc.encode('iTXt'), len = data.length, c = new Uint8Array(12 + len), dv = new DataView(c.buffer);
        dv.setUint32(0, len); c.set(type, 4); c.set(data, 8); dv.setUint32(8 + len, CRC(c.subarray(4, 8 + len))); return c;
      });
      const at = 33; // after the signature and IHDR
      const total = chunks.reduce((a, c) => a + c.length, 0), out = new Uint8Array(bytes.length + total);
      out.set(bytes.subarray(0, at)); let o = at; chunks.forEach((c) => { out.set(c, o); o += c.length; }); out.set(bytes.subarray(at), o);
      return out;
    }
    if (fmt === 'jpg') {
      const txt = new TextEncoder().encode(pairs.map(([k, v]) => `${k}: ${v}`).join('\n').slice(0, 60000));
      const seg = new Uint8Array(4 + txt.length); seg[0] = 0xFF; seg[1] = 0xFE; seg[2] = (txt.length + 2) >> 8; seg[3] = (txt.length + 2) & 255; seg.set(txt, 4);
      const out = new Uint8Array(bytes.length + seg.length); out.set(bytes.subarray(0, 2)); out.set(seg, 2); out.set(bytes.subarray(2), 2 + seg.length);
      return out;
    }
    return bytes;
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
      const lt = t.closest('[data-lib]'); if (lt) { side.querySelectorAll('[data-lib]').forEach((b) => b.classList.toggle('on', b === lt)); side.querySelectorAll('[data-lb]').forEach((b) => { b.hidden = b.dataset.lb !== lt.dataset.lib; }); side.querySelector('.ph-stsize').hidden = side.querySelector('.ph-libhint').hidden = !['emoji', 'chars', 'text'].includes(lt.dataset.lib); return; }
      const ec = t.closest('[data-ecat]'); if (ec) return emojiGrid(ec.dataset.ecat);
      const stb = t.closest('.ph-st'); if (stb) { if (!S.base) return T().toast('Open a picture first', '!'); return pickSticker({ kind: 'emoji', v: stb.dataset.st }); }
      const txb = t.closest('.ph-tx'); if (txb) { if (!S.base) return T().toast('Open a picture first', '!'); const [v, bg, fg] = TXT[+txb.dataset.tx]; return pickSticker({ kind: 'text', v, bg, fg }); }
      if (t.closest('.ph-txown')) { if (!S.base) return T().toast('Open a picture first', '!'); T().ask('Your own sticker', [{ key: 'v', label: 'Words (short works best)', value: 'Hello!' }], 'Make it').then((r) => { if (r && r.v.trim()) pickSticker({ kind: 'text', v: r.v.trim().slice(0, 30).toUpperCase(), bg: S.color, fg: '#ffffff' }); }); return; }
      const gf = t.closest('.ph-gf'); if (gf) { S.gfx = gf.dataset.gf; side.querySelectorAll('.ph-gf').forEach((b) => b.classList.toggle('on', b === gf)); syncSide(); return; }
      if (t.closest('.ph-gmake')) return makeGif(S.gfx);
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
        if (e.target.classList.contains('ph-ss')) { S.ss = +e.target.value; e.target.nextElementSibling.textContent = S.ss + ' %'; return; }
        if (e.target.dataset.pi) { projSave(); return; }
        const k = e.target.dataset.a; if (!k || !S.base) return;
        if (!pushed) { push(true); pushed = true; }
        S.a[k] = +e.target.value; S.look = ''; side.querySelector(`[data-o="${k}"]`).textContent = S.a[k];
        side.querySelectorAll('.ph-look').forEach((b) => b.classList.remove('on')); paint();
      });
      side.addEventListener('change', (e) => {
        if (e.target.dataset.a) pushed = false;
        if (e.target.classList.contains('ph-fmt')) { S.fmt = e.target.value; syncSide(); }
        if (e.target.classList.contains('ph-q')) S.q = +e.target.value;
        if (e.target.classList.contains('ph-embed')) projSave();
        specs();
      });
      side.addEventListener('dblclick', (e) => { const k = e.target.dataset && e.target.dataset.a; if (k && S.base) { push(true); S.a[k] = 0; syncSide(); paint(); } });
    }
    stage.addEventListener('pointerdown', down); addEventListener('pointermove', (e) => { if (box.isConnected) move(e); }, window.TwbPage.life()); addEventListener('pointerup', up, window.TwbPage.life());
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
    }, window.TwbPage.life());
    if (side) { emojiGrid(Object.keys(EMOJI)[0]); side.querySelector('[data-lib="looks"]').classList.add('on'); side.querySelector('.ph-stsize').hidden = side.querySelector('.ph-libhint').hidden = true; side.querySelector('.ph-ss').value = S.ss || 18; projLoad(); }
    setTool(S.tool === 'crop' || S.tool === 'stamp' ? 'move' : S.tool); syncSide(); thumbs(); paint();
  }
  function shown(on, payload) {
    if (on && payload && payload.b64) fromB64(payload.b64, payload.name, payload.path);
    else if (on) { paint(); setTimeout(() => stage && stage.focus({ preventScroll: true }), 60); }
  }
  (window.SoftTools = window.SoftTools || {}).photo = { left, right, mount, shown };
})();
