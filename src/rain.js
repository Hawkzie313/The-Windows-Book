/* =========================================================
   Software › Rainmeter (rain.rs runs Rainmeter, rain-kit.js draws)
   Left:  Elements: choose one at a time, in any look  ·  My desktop: where
          they stand, switched on or off  ·  Packs: VisualSkins and your own
          .rmskin files, one element of a pack at a time.
   Right: the chosen element: a live preview and every option.
   ========================================================= */
(function () {
  const K = () => window.TwbRainKit;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const msg = (e) => String((e && e.message) || e);
  const api = () => window.hawkzy && window.hawkzy.rain;
  const toast = (t, ic) => { if (window.TwbSoft && window.TwbSoft.toast) window.TwbSoft.toast(t, ic || '✓'); };
  const FALLBACK_FONTS = ['Arial', 'Arial Black', 'Bahnschrift', 'Candara', 'Cascadia Mono', 'Comic Sans MS', 'Consolas', 'Constantia', 'Corbel', 'Franklin Gothic Medium', 'Gabriola', 'Georgia', 'Impact', 'Ink Free', 'Lucida Console', 'Palatino Linotype', 'Segoe Print', 'Segoe Script', 'Segoe UI', 'Segoe UI Light', 'Segoe UI Semibold', 'Sylfaen', 'Trebuchet MS'];
  const WIN0 = { z: -2, lock: 0, click: 0, snap: 1, keep: 1, hover: 0, alpha: 255, fade: 250 };
  const DEMO = { have: true, running: false, power: false, mode: 'desk', book: 'behind', boot: false, items: [], env: { threads: 16, drives: ['C:', 'D:'], vram: 8e9 }, screens: [{ x: 0, y: 0, w: 2560, h: 1440, wx: 0, wy: 0, ww: 2560, wh: 1392, main: true, k: 1 }] };
  const SHOP = [['clock', 'Clocks'], ['weather', 'Weather'], ['visualizer', 'Music waves'], ['music', 'Music'], ['system', 'PC meters'], ['launcher', 'Launchers'], ['calendar', 'Calendars'], ['minimal', 'Minimal'], ['themes', 'Whole themes'], ['anime', 'Anime'], ['steampunk', 'Steampunk'], ['note', 'Notes'], ['search', 'Search'], ['volume', 'Volume'], ['effects', 'Effects']];

  let L = null, R = null, st = null, fonts = null, tab = load('twb-rn-tab', 'el'), cat = load('twb-rn-cat', 'time'), gLook = load('twb-rn-look', 'clean');
  let cur = null, dirty = 0, saving = false, note = null, timer = 0, open = load('twb-rn-open', { what: 1, look: 1 });
  let shopTag = 'clock', shopPg = 1, shop = null, shopMore = false, pick = null, info = null, packs = null, packBusy = '', placeQ = '', places = null;

  /* ---------- the state ---------- */
  async function refresh() {
    try { st = api() ? await api().state() : st || JSON.parse(JSON.stringify(DEMO)); } catch (e) { note = ['bad', msg(e)]; }
    if (cur && cur.id) { const s = st.items.find((i) => i.id === cur.id); if (s && !dirty) { cur.x = s.x; cur.y = s.y; } }
    return st;
  }
  const env = () => (st && st.env) || DEMO.env;
  const item = (it) => ({ kind: it.kind, look: it.look, o: { ...(it.o || {}) }, win: { ...WIN0, ...(it.win || {}) }, on: it.on !== false, id: it.id, name: it.name, w: it.w, h: it.h, x: it.x, y: it.y });
  const draft = (kind) => item({ kind, look: gLook, o: kind === 'weather' ? { place: load('twb-rn-place', null) } : {}, on: true });

  /* ---------- left: header and tabs ---------- */
  function left() {
    return `<div class="only-rain rn rn-l">
      <div class="rn-top"></div>
      <div class="tool-tabs gt-tabs rn-tabs">${[['el', '✦', 'Elements'], ['me', '▣', 'My desktop'], ['pk', '⬇', 'Packs']].map(([k, i, t]) => `<button class="tool-tab ${tab === k ? 'on' : ''}" data-tab="${k}"><span>${i}</span> ${t}</button>`).join('')}</div>
      <section class="pane grow rn-list"><div class="pane-body"></div></section>
    </div>`;
  }
  function right() { return '<div class="only-rain rn rn-r"></div>'; }

  function drawTop() {
    const el = L && L.querySelector('.rn-top'); if (!el || !st) return;
    if (!st.have) { el.innerHTML = `<div class="rn-get"><svg viewBox="0 0 24 24"><path d="M12 2.500c4.300 5.700 7 9.700 7 13.200a7 7 0 0 1-14 0c0-3.500 2.700-7.500 7-13.200z"/></svg><span><b>Rainmeter puts the elements on your desktop</b><small>It is free and small (2 MB), from rainmeter.net. The book installs it with Windows’ own installer and runs it for you.</small></span><button class="gold-btn" data-do="install" ${packBusy ? 'disabled' : ''}>${packBusy === 'install' ? 'Installing…' : 'Get Rainmeter'}</button></div>${note ? `<p class="rn-note ${note[0]}">${esc(note[1])}</p>` : ''}`; return; }
    const on = st.power, mode = st.mode === 'always' ? 'always, until you switch it off' : 'only in desktop mode', live = on && (st.mode === 'always' || st.desk);
    el.innerHTML = `<div class="rn-power ${on ? 'on' : ''}"><label class="sw ${on ? 'on' : ''}"><input type="checkbox" data-do="power" ${on ? 'checked' : ''}><i></i></label>
      <span><b>${on ? (live ? 'On your desktop now' : 'On, waiting for desktop mode') : 'Off'}</b><small>${on ? `Shown ${mode}. ` : 'Switch it on to show your elements. '}Change this under ⚙ › Background & startup.</small></span>
      <button class="chip" data-do="manage" title="Rainmeter’s own window, with every skin you have">Rainmeter</button></div>${note ? `<p class="rn-note ${note[0]}">${esc(note[1])}</p>` : ''}`;
  }

  const scaled = (r, w, h) => { const k = Math.min(w / r.w, h / r.h, 1.4); return `<div class="rn-fit" style="width:${Math.round(r.w * k)}px;height:${Math.round(r.h * k)}px"><div style="transform:scale(${k});transform-origin:0 0">${r.html}</div></div>`; };
  function drawList() {
    const el = L && L.querySelector('.rn-list .pane-body'); if (!el || !st) return;
    L.querySelectorAll('.rn-tabs .tool-tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    const top = el.scrollTop;
    if (tab === 'el') {
      const k = K(), list = Object.entries(k.E).filter(([, e]) => e.cat === cat);
      el.innerHTML = `<div class="rn-cats">${k.CATS.map(([c, n]) => `<button class="chip ${c === cat ? 'on' : ''}" data-cat="${c}">${n}</button>`).join('')}</div>
        <div class="rn-looks" role="listbox" aria-label="Looks">${[{ id: 'book', name: 'Like the book' }, ...k.LOOKS].map((l) => { const x = k.look(l.id); return `<button class="rn-look ${l.id === gLook ? 'on' : ''}" data-look="${l.id}" title="${esc(x.name)}"><i style="background:${x.plate === 'none' ? '#5b6270' : x.bg};color:${x.c1};font-family:'${esc(x.font)}'">Aa<em style="background:${x.c2}"></em></i><small>${esc(x.name)}</small></button>`; }).join('')}</div>
        <div class="rn-grid">${list.map(([kind, e]) => { const r = k.html(draft(kind), env()); return `<button class="rn-card ${cur && !cur.id && cur.kind === kind ? 'on' : ''}" data-new="${kind}"><span class="rn-stage">${scaled(r, 196, 112)}</span><b>${esc(e.name)}</b></button>`; }).join('')}</div>`;
    } else if (tab === 'me') {
      const items = st.items || [];
      el.innerHTML = `${map()}<div class="rn-mine">${items.length ? items.map((it) => { const e = K().E[it.kind]; if (!e) return ''; const r = K().html(item(it), env()); return `<div class="rn-row ${cur && cur.id === it.id ? 'on' : ''}" data-id="${it.id}"><span class="rn-stage sm">${scaled(r, 74, 44)}</span><span><b>${esc(it.name || e.name)}</b><small>${esc(K().look(it.look).name)}${it.on ? '' : ' · switched off'}</small></span><label class="sw ${it.on ? 'on' : ''}" title="Show it on the desktop"><input type="checkbox" data-on="${it.id}" ${it.on ? 'checked' : ''}><i></i></label></div>`; }).join('') : '<p class="muted-s">Nothing yet. Choose an element under Elements and press “Put it on my desktop”.</p>'}</div>`;
    } else {
      el.innerHTML = `<div class="rn-shophead"><span class="muted-s">From <button class="linkish" data-do="vs">VisualSkins</button>: free packs by their makers. Get one, then switch on only the parts you want.</span><button class="chip" data-do="packfile" ${packBusy ? 'disabled' : ''}>Open a pack (.rmskin)…</button></div>
        ${packs && packs.length ? `<h4 class="rn-h">Your packs</h4><div class="rn-packs">${packs.map((p) => `<button class="rn-pack ${pick && pick.root === p.root ? 'on' : ''}" data-root="${esc(p.root)}"><b>${esc(p.root)}</b><small>${p.parts.filter((x) => x.on).length} of ${p.parts.length} on</small></button>`).join('')}</div>` : ''}
        <h4 class="rn-h">Find more</h4><div class="rn-cats">${SHOP.map(([t, n]) => `<button class="chip ${t === shopTag ? 'on' : ''}" data-tag="${t}">${n}</button>`).join('')}</div>
        <div class="rn-shop">${shop === null ? '<p class="muted-s">Looking…</p>' : shop.err ? `<p class="muted-s">${esc(shop.err)}</p>` : shop.map((s) => `<button class="rn-sk ${pick && pick.slug === s.slug ? 'on' : ''}" data-slug="${esc(s.slug)}" title="${esc(s.name)}"><img src="${esc(s.pic)}" alt="" loading="lazy"><b>${esc(s.name)}</b></button>`).join('')}</div>
        ${shop && !shop.err ? `<div class="rn-pages"><button class="chip" data-pg="-1" ${shopPg > 1 ? '' : 'disabled'}>‹ Back</button><span class="muted-s">Page ${shopPg}</span><button class="chip" data-pg="1" ${shopMore ? '' : 'disabled'}>Next ›</button></div>` : ''}`;
    }
    el.scrollTop = top;
  }

  /* ---------- the screens, small ---------- */
  function map() {
    const sc = st.screens && st.screens.length ? st.screens : DEMO.screens, x0 = Math.min(...sc.map((s) => s.x)), y0 = Math.min(...sc.map((s) => s.y)), W = Math.max(...sc.map((s) => s.x + s.w)) - x0, H = Math.max(...sc.map((s) => s.y + s.h)) - y0, k = 100 / W;
    const box = (it) => { if (!it.on || it.x == null || !it.w) return ''; const e = K().E[it.kind]; return `<i class="rn-box ${cur && cur.id === it.id ? 'on' : ''}" data-box="${it.id}" title="${esc(it.name || (e && e.name) || '')}: drag it"></i>`; };
    return `<div class="rn-map" data-k="${k}" data-x0="${x0}" data-y0="${y0}" style="aspect-ratio:${W}/${H}">${sc.map((s) => `<span class="rn-scr ${s.main ? 'main' : ''}" style="left:${((s.x - x0) * k).toFixed(3)}%;top:${((s.y - y0) / H * 100).toFixed(3)}%;width:${(s.w * k).toFixed(3)}%;height:${(s.h / H * 100).toFixed(3)}%"></span>`).join('')}${(st.items || []).map(box).join('')}</div>
      <p class="muted-s rn-mapnote">Drag an element on the little screen, or on your real desktop.${st.desk && st.book !== 'all' ? ' While the book is open in desktop mode, they lie behind it: put the book away to see them.' : ''}</p>`;
  }
  // the map's percentages: x by the width, y by the height
  function fixMap() {
    const m = L && L.querySelector('.rn-map'); if (!m) return;
    const sc = st.screens && st.screens.length ? st.screens : DEMO.screens, x0 = +m.dataset.x0, y0 = +m.dataset.y0, W = Math.max(...sc.map((s) => s.x + s.w)) - x0, H = Math.max(...sc.map((s) => s.y + s.h)) - y0;
    m.querySelectorAll('.rn-box').forEach((b) => { const it = st.items.find((i) => i.id === b.dataset.box); b.style.left = ((it.x - x0) / W * 100) + '%'; b.style.top = ((it.y - y0) / H * 100) + '%'; b.style.width = (it.w / W * 100) + '%'; b.style.height = (it.h / H * 100) + '%'; });
    m.dataset.w = W; m.dataset.h = H;
  }

  /* ---------- right: one element ---------- */
  const OPT = (o, k, v) => (o[k] !== undefined ? o[k] : v);
  function control(spec, o) {
    const [k, label, kind, a, b] = spec, v = OPT(o, k, ''), row = (inner, cls = '') => `<label class="rn-f ${cls}"><span>${esc(label)}</span>${inner}</label>`;
    if (kind === 'sw') return `<label class="rn-f rn-t"><span>${esc(label)}</span><span class="sw ${v ? 'on' : ''}"><input type="checkbox" data-k="${k}" ${v ? 'checked' : ''}><i></i></span></label>`;
    if (kind === 'sel') return row(`<select data-k="${k}">${a.map(([x, n]) => `<option value="${esc(x)}" ${String(v) === String(x) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`);
    if (kind === 'num') return row(`<span class="rn-num"><input type="range" data-k="${k}" min="${a}" max="${b}" step="1" value="${+v || a}"><output>${+v || a}</output></span>`);
    if (kind === 'text') return row(`<input type="text" data-k="${k}" maxlength="${a}" value="${esc(v)}">`);
    if (kind === 'area') return row(`<textarea data-k="${k}" maxlength="${a}" rows="4">${esc(v)}</textarea>`, 'wide');
    if (kind === 'datetime') return row(`<input type="datetime-local" data-k="${k}" value="${esc(v || `${new Date().getFullYear() + 1}-01-01T00:00`)}">`);
    if (kind === 'drive') return row(`<select data-k="${k}">${(env().drives || ['C:']).map((d) => `<option ${String(v || 'C:').toUpperCase() === d.toUpperCase() ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>`);
    if (kind === 'pic') return `<div class="rn-f wide"><span>${esc(label)}</span><span class="rn-pic">${v && v.data ? `<img src="${esc(v.data)}" alt="">` : ''}<button class="chip" data-pick="pic">${v ? 'Another picture…' : 'Choose a picture…'}</button></span></div>`;
    if (kind === 'place') return `<div class="rn-f wide"><span>${esc(label)}</span><span class="rn-place"><b>${v ? esc(v.name) + (v.country ? ', ' + esc(v.country) : '') : 'No place chosen'}</b><input type="search" class="rn-pq" placeholder="Find a town…" value="${esc(placeQ)}">${places ? `<span class="rn-plist">${places.length ? places.map((p, i) => `<button class="chip" data-place="${i}">${esc(p.name)}${p.region ? ', ' + esc(p.region) : ''}${p.country ? ', ' + esc(p.country) : ''}</button>`).join('') : '<small class="muted-s">No town with that name</small>'}</span>` : ''}</span></div>`;
    if (kind === 'items') { const l = v || []; return `<div class="rn-f wide"><span>${esc(label)}</span><div class="rn-items">${l.map((x, i) => `<span class="rn-it">${x.data ? `<img src="${esc(x.data)}" alt="">` : `<i>${x.url ? '🌐' : x.dir ? '📁' : '▢'}</i>`}<input type="text" data-iname="${i}" value="${esc(x.name)}" maxlength="30"><button class="ico" data-iup="${i}" title="Earlier" ${i ? '' : 'disabled'}>↑</button><button class="ico" data-idel="${i}" title="Remove">✕</button></span>`).join('')}
      <span class="rn-add"><button class="chip" data-pick="exe">+ Program or file…</button><button class="chip" data-pick="dir">+ Folder…</button><span class="rn-url"><input type="url" class="rn-urlin" placeholder="https://…"><button class="chip" data-do="addurl">+ Link</button></span></span></div></div>`; }
    return '';
  }
  const grp = (k, title, body) => `<section class="rn-g ${open[k] ? 'open' : ''}"><button class="rn-gh" data-g="${k}"><span>${title}</span><i>${open[k] ? '−' : '+'}</i></button>${open[k] ? `<div class="rn-gb">${body}</div>` : ''}</section>`;
  function drawRight() {
    const el = R && R.querySelector('.rn-r'); if (!el) return;
    if (tab === 'pk' && pick) return drawPack(el);
    if (!cur) { el.innerHTML = `<div class="rn-empty"><svg viewBox="0 0 24 24"><path d="M12 2.500c4.300 5.700 7 9.700 7 13.200a7 7 0 0 1-14 0c0-3.500 2.700-7.500 7-13.200z"/></svg><h3>Make your desktop your own</h3><p>Choose an element on the left: a clock, a meter for your PC, the music that is playing, the weather… Each one can have its own look, size and place, and you can change every part of it here.</p><p class="muted-s">The elements run in Rainmeter, a small free program that draws them on the desktop. Rainmeter needs very little: a clock uses less than a hundredth of a processor.</p></div>`; return; }
    const k = K(), e = k.E[cur.kind], o = k.opts(cur), styleSpec = e.opts.find((x) => x[0] === 'style');
    const fl = fonts || FALLBACK_FONTS, fsel = (key) => `<select data-k="${key}">${[...new Set([o[key], ...fl])].map((f) => `<option value="${esc(f)}" ${f === o[key] ? 'selected' : ''} style="font-family:'${esc(f)}'">${esc(f)}</option>`).join('')}</select>`;
    const colour = (key, n) => `<label class="rn-col"><input type="color" data-k="${key}" value="${esc(o[key])}"><small>${n}</small></label>`;
    const w = cur.win, wsel = (key, n, l) => `<label class="rn-f"><span>${n}</span><select data-w="${key}">${l.map(([x, t]) => `<option value="${x}" ${+w[key] === x ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`, wsw = (key, n, inv) => `<label class="rn-f rn-t"><span>${n}</span><span class="sw ${(inv ? !w[key] : w[key]) ? 'on' : ''}"><input type="checkbox" data-w="${key}" data-inv="${inv ? 1 : ''}" ${(inv ? !w[key] : w[key]) ? 'checked' : ''}><i></i></span></label>`;
    el.innerHTML = `<div class="rn-head"><div><h3>${esc(cur.name || e.name)}</h3><small class="muted-s">${cur.id ? (cur.on ? (st.power && (st.mode === 'always' || st.desk) ? 'On your desktop · changes show at once' : 'Saved · it shows when Rainmeter is on') : 'Saved, switched off') : 'Not on your desktop yet'}</small></div>
        <div class="rn-acts">${cur.id ? `<button class="chip" data-do="copy" title="Another one like it">Copy</button><button class="chip ${'' }" data-do="del">Delete</button>` : ''}${cur.id ? '' : `<button class="gold-btn" data-do="put" ${saving || !st.have ? 'disabled' : ''} title="${st.have ? '' : 'Get Rainmeter first (left page)'}">Put it on my desktop</button>`}</div></div>
      <div class="rn-prev ${load('twb-rn-bd', 'dark')}"><button class="rn-bd" data-do="bd" title="Light or dark background behind the preview">◐</button><div class="rn-pv"></div></div>
      ${styleSpec ? `<div class="rn-styles">${styleSpec[3].map(([v, n]) => { const r = k.html({ ...cur, o: { ...cur.o, style: v } }, env()); return `<button class="rn-st ${o.style === v ? 'on' : ''}" data-style="${esc(v)}" title="${esc(n)}"><span class="rn-stage xs">${scaled(r, 86, 52)}</span><small>${esc(n)}</small></button>`; }).join('')}</div>` : ''}
      ${note && tab !== 'pk' ? `<p class="rn-note ${note[0]}">${esc(note[1])}</p>` : ''}
      <div class="rn-opts">
        ${grp('what', 'What it shows', `<div class="rn-fs">${e.opts.filter((x) => x[0] !== 'style').map((s) => control(s, o)).join('') || '<p class="muted-s">Nothing more to choose here.</p>'}</div>`)}
        ${grp('look', 'Colours and letters', `<div class="rn-looks sm">${[{ id: 'book' }, ...k.LOOKS].map((l) => { const x = k.look(l.id); return `<button class="rn-look ${l.id === cur.look ? 'on' : ''}" data-clook="${l.id}" title="${esc(x.name)}"><i style="background:${x.plate === 'none' ? '#5b6270' : x.bg};color:${x.c1};font-family:'${esc(x.font)}'">Aa<em style="background:${x.c2}"></em></i></button>`; }).join('')}</div>
          <div class="rn-cols">${colour('c1', 'Text')}${colour('c2', 'Colour')}${colour('c3', 'Second colour')}${colour('bg', 'Plate')}</div>
          <div class="rn-fs"><label class="rn-f"><span>Letters</span>${fsel('font')}</label><label class="rn-f"><span>Small letters</span>${fsel('font2')}</label>
          ${control(['wt', 'Thickness of the letters', 'sel', [[300, 'Thin'], [400, 'Normal'], [600, 'Half bold'], [700, 'Bold'], [900, 'Heavy']]], o)}${control(['eff', 'Around the letters', 'sel', [['none', 'Nothing'], ['shadow', 'Shadow'], ['glow', 'Glow'], ['outline', 'Outline']]], o)}
          ${control(['up', 'CAPITALS', 'sw'], o)}${control(['sp', 'Space between letters', 'num', 0, 12], o)}</div>`)}
        ${grp('plate', 'Plate and size', `<div class="rn-fs">${control(['plate', 'Plate behind it', 'sel', [['none', 'None, only the element'], ['flat', 'Plain'], ['gradient', 'Shaded'], ['outline', 'Outline']]], o)}${control(['bgo', 'Strength of the plate', 'num', 5, 100], o)}${control(['r', 'Round corners', 'num', 0, 40], o)}${control(['bw', 'Border', 'num', 0, 6], o)}${control(['pad', 'Space around it', 'num', 0, 40], o)}${control(['scale', 'Size (%)', 'num', 40, 300], o)}</div>`)}
        ${grp('win', 'On the desktop', `<div class="rn-fs">${wsel('z', 'Where it lies', [[-2, 'On the desktop, under windows'], [0, 'Like a window'], [1, 'Over windows'], [2, 'Always on top']])}${wsel('hover', 'When the mouse is over it', [[0, 'Nothing'], [1, 'Hide it'], [3, 'Fade it out'], [2, 'Fade it in (hidden until then)']])}
          ${wsw('lock', 'Can be dragged', true)}${wsw('snap', 'Snaps to edges and other elements')}${wsw('keep', 'Stays inside the screen')}${wsw('click', 'Clicks go through it')}
          <label class="rn-f"><span>See-through</span><span class="rn-num"><input type="range" data-w="alpha" min="20" max="255" value="${w.alpha}"><output>${Math.round(100 - w.alpha / 2.55)} %</output></span></label>
          ${cur.id ? '<button class="chip" data-do="center" title="The middle of your main screen">Move to the middle</button>' : ''}</div>`)}
      </div>`;
    paintPrev();
  }
  function paintPrev() {
    const pv = R && R.querySelector('.rn-pv'); if (!pv || !cur) return;
    const r = K().html(cur, env()), box = pv.getBoundingClientRect(), k = Math.min(1, (box.width - 24) / r.w, (Math.max(150, box.height) - 24) / r.h);
    pv.innerHTML = `<div style="width:${Math.round(r.w * k)}px;height:${Math.round(r.h * k)}px;opacity:${cur.win.alpha / 255}"><div style="transform:scale(${k});transform-origin:0 0">${r.html}</div></div>`;
    clearTimeout(timer); if (r.live) timer = setTimeout(paintPrev, 1000 - Date.now() % 1000 + 20);
  }

  /* ---------- a pack: pictures, then its parts ---------- */
  function drawPack(el) {
    const p = pick, inst = packs && packs.find((x) => p.root ? x.root === p.root : false);
    if (p.slug && !inst) {
      el.innerHTML = `<div class="rn-head"><div><h3>${esc(p.name)}</h3><small class="muted-s">${info ? `${info.by ? 'By ' + esc(info.by) : ''}${info.size ? ' · ' + esc(info.size) : ''}` : 'Looking…'}</small></div><div class="rn-acts"><button class="chip" data-do="page">Its page</button><button class="gold-btn" data-do="get" ${packBusy || !st.have || (info && !info.file) ? 'disabled' : ''}>${packBusy === 'get' ? 'Getting it…' : 'Get the parts'}</button></div></div>
        ${note ? `<p class="rn-note ${note[0]}">${esc(note[1])}</p>` : ''}
        <div class="rn-pics">${(info ? info.pics : [p.pic]).map((u) => `<img src="${esc(u)}" alt="" loading="lazy">`).join('')}</div>
        ${info && info.about ? `<p class="rn-about">${esc(info.about)}</p>` : ''}
        <p class="muted-s">${st.have ? 'The book puts the pack in Rainmeter’s Skins folder and switches nothing on: you choose the parts you want. Add-ons (.dll) that some packs bring are left out.' : 'Get Rainmeter first (left page).'}</p>`;
      return;
    }
    if (!inst) { el.innerHTML = '<p class="muted-s">This pack is gone.</p>'; return; }
    el.innerHTML = `<div class="rn-head"><div><h3>${esc(inst.root)}</h3><small class="muted-s">${inst.parts.length} parts · switch on only what you want</small></div><div class="rn-acts"><button class="chip" data-do="packdel" title="The whole pack to the Recycle Bin">Delete the pack</button></div></div>
      ${note ? `<p class="rn-note ${note[0]}">${esc(note[1])}</p>` : ''}
      <div class="rn-parts">${inst.parts.map((x) => { const name = x.config.split('\\').slice(1).join(' › ') || x.config; return `<div class="rn-part ${x.on ? 'on' : ''}"><span><b>${esc(name)}</b><small>${x.files.length > 1 ? `${x.files.length} versions` : esc(x.files[0])}</small></span>
        ${x.files.length > 1 ? `<select data-pv="${esc(x.config)}">${x.files.map((f) => `<option ${x.on === f ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>` : ''}
        <select data-pz="${esc(x.config)}" title="Where it lies">${[[-2, 'On the desktop'], [0, 'Like a window'], [1, 'Over windows'], [2, 'Always on top']].map(([v, t]) => `<option value="${v}" ${String(x.z ?? '0').trim() === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <label class="sw ${x.on ? 'on' : ''}" title="Show it"><input type="checkbox" data-pon="${esc(x.config)}" ${x.on ? 'checked' : ''}><i></i></label></div>`; }).join('')}</div>
      <p class="muted-s">Drag a part on the desktop to place it; right-click it for Rainmeter’s own menu.</p>`;
  }

  /* ---------- saving ---------- */
  // a new element goes beside the small shut book in the middle of the main screen, where no other element stands
  const center = (mid) => {
    const s = (st.screens || DEMO.screens).find((x) => x.main) || DEMO.screens[0], r = K().ini(cur, env()), cx = s.wx + (s.ww - r.w) / 2, cy = s.wy + (s.wh - r.h) / 2;
    if (mid) return [Math.round(cx), Math.round(cy)];
    const taken = (st.items || []).filter((i) => i.on && i.x != null && i.w && i.id !== cur.id); taken.push({ x: s.x + s.w / 2 - 100, y: s.y + s.h / 2 - 125, w: 200, h: 250 }); const free = (x, y) => x >= s.wx && y >= s.wy && x + r.w <= s.wx + s.ww && y + r.h <= s.wy + s.wh && !taken.some((i) => x < i.x + i.w + 12 && x + r.w + 12 > i.x && y < i.y + i.h + 12 && y + r.h + 12 > i.y);
    for (let ring = 0; ring < 60; ring++) for (let a = 0; a < Math.max(1, ring * 8); a++) { const t = a / Math.max(1, ring * 8) * Math.PI * 2, x = Math.round(cx + Math.cos(t) * ring * 40), y = Math.round(cy + Math.sin(t) * ring * 28); if (free(x, y)) return [x, y]; }
    return [Math.round(cx), Math.round(cy)];
  };
  async function put(pos) {
    if (!api()) { note = ['bad', 'This works in the app']; return drawRight(); }
    saving = true; const r = K().ini(cur, env()), it = { kind: cur.kind, look: cur.look, o: cur.o, win: cur.win, on: cur.on, id: cur.id, name: cur.name, w: r.w, h: r.h };
    try { const a = await api().put(it, r.ini, pos || null); cur.id = a.id; cur.w = r.w; cur.h = r.h; note = null; if (!a.live && cur.on && !pos) note = null; }
    catch (e) { note = ['bad', msg(e)]; }
    saving = false; cover(); await refresh(); drawTop(); drawList(); if (tab === 'me') fixMap();
  }
  function changed(redraw) {
    dirty += 1; if (redraw) drawRight(); else paintPrev();
    if (!cur.id) return;
    clearTimeout(changed.t); changed.t = setTimeout(async () => { await put(); dirty = 0; const h = R && R.querySelector('.rn-head small'); if (h) h.textContent = 'Saved'; }, 450);
  }

  /* ---------- clicks ---------- */
  async function click(e) {
    const t = e.target, b = t.closest('button, [data-id], [data-box]'); if (!b) return;
    const d = b.dataset;
    if (d.tab) { tab = d.tab; keep('twb-rn-tab', tab); note = null; if (tab === 'pk') { pick = null; loadShop(); loadPacks(); } drawList(); if (tab === 'me') fixMap(); return drawRight(); }
    if (d.cat) { cat = d.cat; keep('twb-rn-cat', cat); return drawList(); }
    if (d.look) { gLook = d.look; keep('twb-rn-look', gLook); if (cur && !cur.id) cur.look = gLook; drawList(); return cur && !cur.id ? drawRight() : null; }
    if (d.new) { cur = draft(d.new); note = null; drawList(); return drawRight(); }
    if (d.id && !t.closest('label')) { const s = st.items.find((i) => i.id === d.id); if (s) { cur = item(s); note = null; drawList(); fixMap(); drawRight(); } return; }
    if (d.tag) { shopTag = d.tag; shopPg = 1; return loadShop(); }
    if (d.pg) { shopPg = Math.max(1, shopPg + +d.pg); return loadShop(); }
    if (d.slug) { const s = shop.find((x) => x.slug === d.slug); pick = { ...s }; info = null; note = null; drawList(); drawRight(); try { info = api() ? await api().shopInfo(s.slug) : { pics: [s.pic], about: '', file: true }; } catch (x) { note = ['bad', msg(x)]; } return pick && pick.slug === s.slug ? drawRight() : null; }
    if (d.root) { pick = { root: d.root }; note = null; drawList(); return drawRight(); }
    if (d.g) { open[d.g] = !open[d.g]; keep('twb-rn-open', open); return drawRight(); }
    if (d.style) { cur.o.style = d.style; return changed(true); }
    if (d.clook) { cur.look = d.clook; K().STYLE_KEYS.forEach((k) => delete cur.o[k]); return changed(true); }
    if (d.place) { const p = places[+d.place]; cur.o.place = { name: p.name, country: p.country, lat: p.lat, lon: p.lon }; keep('twb-rn-place', cur.o.place); places = null; placeQ = ''; return changed(true); }
    if (d.pick) { if (!api()) return; try { const r = await api().pick(d.pick); if (!r) return; if (d.pick === 'pic') cur.o.pic = r; else { cur.o.items = [...(cur.o.items || []), r].slice(0, 16); } changed(true); } catch (x) { note = ['bad', msg(x)]; drawRight(); } return; }
    if (d.idel) { cur.o.items = cur.o.items.filter((_, i) => i !== +d.idel); return changed(true); }
    if (d.iup) { const l = [...cur.o.items], i = +d.iup; [l[i - 1], l[i]] = [l[i], l[i - 1]]; cur.o.items = l; return changed(true); }
    const w = d.do; if (!w) return;
    if (w === 'install') { packBusy = 'install'; note = ['', 'Installing Rainmeter… Windows may ask for permission']; drawTop(); try { note = ['good', await api().install()]; } catch (x) { note = ['bad', msg(x)]; } packBusy = ''; await refresh(); drawTop(); return drawRight(); }
    if (w === 'manage') return api() && api().manage().catch((x) => toast(msg(x), '⚠'));
    if (w === 'put') { cur.on = true; const pos = center(); await put(pos); if (!note) { toast(st.power ? (st.mode === 'always' || st.desk ? `${K().E[cur.kind].name} is on your desktop${st.desk && !(window.TwbMini && window.TwbMini.on()) ? ', behind the book. Put the book away (–) to see it' : ''}` : 'Saved: it shows in desktop mode') : 'Saved. Switch Rainmeter on (top of the left page) to see it'); } return drawRight(); }
    if (w === 'copy') { const c = item(cur); delete c.id; cur = c; await put(center()); return drawRight(); }
    if (w === 'del') { if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Sure?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('armed'); b.textContent = 'Delete'; } }, 3000); return; } try { await api().del(cur.id); } catch (x) { note = ['bad', msg(x)]; } cur = null; await refresh(); drawList(); fixMap(); return drawRight(); }
    if (w === 'center') { const [x, y] = center(true); await api().move(cur.id, x, y).catch(() => {}); await refresh(); return drawList(); }
    if (w === 'bd') { const n = load('twb-rn-bd', 'dark') === 'dark' ? 'light' : 'dark'; keep('twb-rn-bd', n); return drawRight(); }
    if (w === 'addurl') { const i = R.querySelector('.rn-urlin'), u = (i.value || '').trim(); if (!/^https?:\/\/[^\s"'<>[\]#]+$/i.test(u)) { i.classList.add('bad'); return; } let name = u; try { name = new URL(u).hostname.replace(/^www\./, ''); } catch {} cur.o.items = [...(cur.o.items || []), { path: u, url: true, name }].slice(0, 16); return changed(true); }
    if (w === 'vs') return api() ? api().open('') : null;
    if (w === 'page') return api() ? api().open(pick.slug) : null;
    if (w === 'packfile') { packBusy = 'file'; drawList(); try { const r = await api().packFile(); if (r) { note = ['good', packSaid(r)]; await loadPacks(); if (r.added[0] || r.kept[0]) pick = { root: r.added[0] || r.kept[0] }; } } catch (x) { note = ['bad', msg(x)]; } packBusy = ''; drawList(); return drawRight(); }
    if (w === 'get') { packBusy = 'get'; note = null; drawRight(); try { const r = await api().shopGet(pick.slug); note = ['good', packSaid(r)]; await loadPacks(); if (r.added[0] || r.kept[0]) pick = { root: r.added[0] || r.kept[0] }; } catch (x) { note = ['bad', msg(x)]; } packBusy = ''; drawList(); return drawRight(); }
    if (w === 'packdel') { if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Sure? To the Recycle Bin'; setTimeout(() => { if (b.isConnected) { b.classList.remove('armed'); b.textContent = 'Delete the pack'; } }, 3000); return; } try { await api().packDel(pick.root); pick = null; note = null; } catch (x) { note = ['bad', msg(x)]; } await loadPacks(); drawList(); return drawRight(); }
  }
  const packSaid = (r) => `${r.added.length ? `Added: ${r.added.join(', ')}.` : ''}${r.kept.length ? ` Already there, kept as it was: ${r.kept.join(', ')}.` : ''}${r.plugins ? ' This pack brings add-ons (.dll); the book left them out, so a part that needs one may stay empty.' : ''} Switch on the parts you want.`;

  async function change(e) {
    const t = e.target, d = t.dataset;
    if (d.do === 'power') { if (!api()) return; try { await api().set({ power: t.checked }); note = null; } catch (x) { note = ['bad', msg(x)]; } await refresh(); drawTop(); drawRight(); return window.TwbRain && window.TwbRain.cover(); }
    if (d.on) { const it = st.items.find((i) => i.id === d.on); const c = item(it); c.on = t.checked; const was = cur; cur = c; await put(); cur = was && was.id === c.id ? { ...was, on: t.checked } : was; return drawRight(); }
    if (d.pon || d.pv || d.pz) { const c = d.pon || d.pv || d.pz, p = packs.flatMap((x) => x.parts).find((x) => x.config === c); const row = t.closest('.rn-part'), v = row.querySelector('[data-pv]'), on = row.querySelector('[data-pon]').checked, z = +row.querySelector('[data-pz]').value;
      try { await api().packOn(c, on ? (v ? v.value : p.files[0]) : null, d.pz ? { z } : null); note = null; } catch (x) { note = [/^Saved/.test(msg(x)) ? '' : 'bad', msg(x)]; } await loadPacks(); return drawRight(); }
    if (d.k) {
      const spec = [...K().E[cur.kind].opts, ['wt', '', 'sel'], ['eff', '', 'sel'], ['plate', '', 'sel'], ['up', '', 'sw']].find((x) => x[0] === d.k), kind = spec ? spec[2] : (t.type === 'range' ? 'num' : t.type === 'checkbox' ? 'sw' : 'text');
      cur.o[d.k] = kind === 'sw' || t.type === 'checkbox' ? t.checked : t.type === 'range' || kind === 'num' ? +t.value : d.k === 'wt' ? +t.value : t.value;
      return changed(t.type === 'checkbox' || t.tagName === 'SELECT');
    }
    if (d.w) { cur.win[d.w] = t.type === 'checkbox' ? (d.inv ? (t.checked ? 0 : 1) : (t.checked ? 1 : 0)) : +t.value; return changed(t.tagName === 'SELECT' || t.type === 'checkbox'); }
    if (d.iname !== undefined) { cur.o.items[+d.iname].name = t.value.slice(0, 30); return changed(false); }
  }
  function input(e) {
    const t = e.target, d = t.dataset;
    if (t.type === 'range') { const o = t.nextElementSibling; if (o) o.textContent = d.w === 'alpha' ? Math.round(100 - t.value / 2.55) + ' %' : t.value; if (d.k) { cur.o[d.k] = +t.value; dirty += 1; paintPrev(); } if (d.w) { cur.win[d.w] = +t.value; paintPrev(); } return; }
    if (d.k && (t.tagName === 'TEXTAREA' || t.type === 'text')) { cur.o[d.k] = t.value; paintPrev(); return; }
    if (t.classList.contains('rn-pq')) { placeQ = t.value; clearTimeout(input.t); input.t = setTimeout(async () => { if (placeQ.trim().length < 2) { places = null; return drawRight(); } const w = window.hawkzy && window.hawkzy.weather; try { const r = w ? await w.search(placeQ) : [{ name: placeQ, country: 'Demo', lat: 60, lon: 10 }]; places = Array.isArray(r) ? r : []; } catch { places = []; } const keepFocus = R.querySelector('.rn-pq') === document.activeElement; drawRight(); if (keepFocus) { const i = R.querySelector('.rn-pq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 350); }
  }

  /* ---------- dragging on the little screens ---------- */
  function drag(e) {
    const b = e.target.closest('.rn-box'); if (!b || e.button !== 0) return;
    const m = b.parentElement, r = m.getBoundingClientRect(), it = st.items.find((i) => i.id === b.dataset.box), W = +m.dataset.w, H = +m.dataset.h, x0 = +m.dataset.x0, y0 = +m.dataset.y0, sx = e.clientX, sy = e.clientY, ox = it.x, oy = it.y;
    e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('drag');
    const mv = (ev) => { it.x = Math.round(ox + (ev.clientX - sx) / r.width * W); it.y = Math.round(oy + (ev.clientY - sy) / r.height * H); b.style.left = ((it.x - x0) / W * 100) + '%'; b.style.top = ((it.y - y0) / H * 100) + '%'; };
    const up = async () => { b.removeEventListener('pointermove', mv); b.classList.remove('drag'); if (it.x !== ox || it.y !== oy) { try { await api().move(it.id, it.x, it.y); } catch (x) { toast(msg(x), '⚠'); } } else { cur = item(it); drawList(); fixMap(); drawRight(); } };
    b.addEventListener('pointermove', mv); b.addEventListener('pointerup', up, { once: true });
  }

  async function loadShop() {
    shop = null; drawList();
    try { const r = api() ? await api().shop(shopTag, shopPg) : { list: [], more: false }; shop = r.list; shopMore = r.more; } catch (e) { shop = { err: msg(e) }; }
    drawList();
  }
  async function loadPacks() { try { packs = api() ? await api().packs() : []; } catch { packs = []; } }

  function mount(l, r) {
    L = l; R = r;
    const lp = L.querySelector('.rn'), rp = R.querySelector('.rn-r');
    [lp, rp].forEach((x) => { x.addEventListener('click', click); x.addEventListener('change', change); x.addEventListener('input', input); });
    lp.addEventListener('pointerdown', drag);
  }
  // the tab is opened or left: nothing is read while another tool is open
  function shown(on) {
    clearInterval(shown.t); if (!on || !L) return;
    (async () => {
      await refresh(); drawTop(); drawList(); fixMap(); drawRight();
      if (tab === 'pk') { loadPacks().then(drawList); loadShop(); }
      if (!fonts && api()) { try { fonts = await api().fonts(); if (cur) drawRight(); } catch {} }
    })();
    // positions change when an element is dragged on the real desktop
    shown.t = setInterval(async () => { if (!L || !L.isConnected) return clearInterval(shown.t); if (document.hidden || tab !== 'me') return; await refresh(); const m = L.querySelector('.rn-map'); if (m && !m.querySelector('.drag')) fixMap(); }, 2500);
  }

  /* ---------- desktop mode: the open book lies in front of the elements, the book put away lies behind them ----------
     desk.rs does it with the windows themselves, so packs and brand-new elements go along at once.
     'beside' leaves the ones next to the book in sight, and only those the book covers fade away */
  let hidden = new Set();
  let inFront = 'behind';                             // the setting as it was last read: the book does not wait for it
  async function cover() {
    const a = api(); if (!a) return;
    const D = window.TwbDesk, is = () => !!(D && D.on() && !D.away()), front = () => window.hawkzy.desk.front(is() && inFront === 'behind').catch(() => {});
    front();
    let s; try { s = await a.state(); } catch { return; }
    if (s.book !== inFront) { inFront = s.book; front(); }
    if (!s.power || s.book !== 'beside' || !is()) { if (hidden.size) { await a.hide([], [...hidden]); hidden.clear(); } return; }
    const bk = document.getElementById('book'), z = (r) => ({ l: r.left + window.screenX, t: r.top + window.screenY, r: r.right + window.screenX, b: r.bottom + window.screenY });
    // what the book really covers: its open pages (or its shut cover, or the small one) and the menu
    const boxes = [(bk.classList.contains('closed') ? document.getElementById('cover') : bk).getBoundingClientRect(), document.getElementById('sidebar').getBoundingClientRect()].filter((r) => r.width > 0).map(z);
    const want = new Set(s.items.filter((it) => it.on && it.x != null && it.w && boxes.some((b) => it.x < b.r && it.x + it.w > b.l && it.y < b.b && it.y + it.h > b.t)).map((it) => it.id));
    const hide = [...want].filter((x) => !hidden.has(x)), show = [...hidden].filter((x) => !want.has(x));
    if (hide.length || show.length) { await a.hide(hide, show); hidden = want; }
  }
  for (const ev of ['twb-desk', 'twb-mini', 'twb-book']) document.addEventListener(ev, () => { clearTimeout(cover.t); cover.t = setTimeout(cover, 700); if (ev !== 'twb-book') cover(); });
  window.addEventListener('resize', () => { clearTimeout(cover.t); cover.t = setTimeout(cover, 900); });

  (window.SoftTools = window.SoftTools || {}).rain = { left, right, mount, shown };
  window.TwbRain = { cover };
})();
