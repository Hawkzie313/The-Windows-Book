/* =========================================================
   Hardware › My Computers: this PC and up to nine more (work, server, laptop, media center…)
   The cards, the form and the drawings; menu-hw.js shows the parts lists around them.
   A computer: { id, name, use, type, brand, model, parts: { cpu, gpu, ram, … } } — kept with the Hardware settings.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const MAX = 10;
  const USES = ['Main PC', 'Gaming PC', 'Workstation PC', 'Server PC', 'AI PC', 'Media Center PC', 'Backup PC'];
  const TYPES = ['Desktop', 'Laptop', 'Mini', 'Gaming'];
  const TYPE_TXT = { Desktop: 'A tower or a build of your own', Laptop: 'Folds shut', Mini: 'A small box — NUC, Mac mini…', Gaming: 'Ready-made for games — a prebuilt or a handheld' };
  const HINT = { Desktop: ['Dell, HP, home-built…', 'OptiPlex 7010'], Laptop: ['Lenovo', 'ThinkPad X1 Carbon Gen 12'], Mini: ['Intel', 'NUC 13 Pro'], Gaming: ['Alienware', 'Aurora R16'] };
  const SPECS = [['cpu', 'Processor', 'Ryzen 7 7800X3D'], ['gpu', 'Graphics', 'RTX 4070 Super'], ['ram', 'Memory', '32 GB DDR5'], ['storage', 'Storage', '1 TB NVMe']];

  const raw = load('twb-hw-comps', {}) || {};
  const D = { me: { name: '', use: 'Main PC', type: '', ...(raw.me || {}) }, list: (Array.isArray(raw.list) ? raw.list : []).filter((c) => c && c.id).slice(0, MAX - 1), sel: raw.sel || 'this' };
  D.list.forEach((c) => { c.parts = c.parts && typeof c.parts === 'object' ? c.parts : {}; c.parts.parts = Array.isArray(c.parts.parts) ? c.parts.parts : []; c.parts.gear = []; if (!USES.includes(c.use)) c.use = USES[0]; if (!TYPES.includes(c.type)) c.type = 'Desktop'; });
  const get = (id) => D.list.find((c) => c.id === id) || null;
  if (D.sel !== 'this' && !get(D.sel)) D.sel = 'this';
  const save = () => { try { localStorage.setItem('twb-hw-comps', JSON.stringify(D)); } catch {} };

  /* ---------- drawings: one per type, in the theme's colours ---------- */
  const ART = {
    Desktop: '<rect x="30" y="8" width="60" height="100" rx="6" class="b"/><rect x="36" y="16" width="36" height="84" rx="3" class="g"/><circle cx="54" cy="36" r="11" class="l"/><circle cx="54" cy="36" r="3.500" class="f"/><path d="M40 60h28v9H40z" class="f"/><path d="M40 80h28M40 86h28M40 92h18" class="l"/><circle cx="81" cy="20" r="2.600" class="f"/><path d="M78 30h6M78 36h6M78 92h6M78 98h6" class="l"/>',
    Laptop: '<rect x="26" y="20" width="68" height="50" rx="5" class="b"/><rect x="31" y="25" width="58" height="40" rx="2" class="g"/><path d="M40 55l12-14 9 9 7-7 11 12" class="l"/><path d="M14 74h92l-6 13a4 4 0 0 1-3.600 2.300H23.600A4 4 0 0 1 20 87z" class="b"/><path d="M50 74h20l-2 5H52z" class="f"/>',
    Mini: '<path d="M22 58h76v26a7 7 0 0 1-7 7H29a7 7 0 0 1-7-7z" class="b"/><path d="M31 40h58l9 18H22z" class="g"/><circle cx="84" cy="74" r="4" class="f"/><path d="M34 70h9v5h-9zM48 70h9v5h-9z" class="f"/><path d="M34 82h26" class="l"/>',
    Gaming: '<path d="M34 32h52c12 0 20 11 21 26l1 14c0 9-11 12-16 4l-8-13H36l-8 13c-5 8-16 5-16-4l1-14c1-15 9-26 21-26z" class="b"/><rect x="40" y="38" width="40" height="22" rx="3" class="g"/><path d="M26 44v10M21 49h10" class="l"/><circle cx="93" cy="45" r="2.800" class="f"/><circle cx="98" cy="51" r="2.800" class="f"/><path d="M46 54l8-9 6 6 5-5 9 8" class="l"/>'
  };
  const art = (type, cls) => `<svg class="mc-art ${cls || ''}" viewBox="0 0 120 116" aria-hidden="true">${ART[type] || ART.Desktop}</svg>`;

  const nameOf = (c) => c.name || [c.brand, c.model].filter(Boolean).join(' ') || c.use;
  const partN = (p) => (p ? p.n : '');
  /** one short line under a card's name */
  const line = (c) => [[c.brand, c.model].filter(Boolean).join(' '), partN(c.parts.cpu), partN(c.parts.gpu)].filter(Boolean).filter((x) => x !== nameOf(c)).slice(0, 2).join(' · ');

  /* ---------- the grid ---------- */
  function grid(mine) {
    const n = D.list.length + 1;
    const card = (id, c, sub, on) => `<div class="pf-card mc-card ${on ? 'on' : ''}" data-comp="${esc(id)}" role="button" tabindex="0" title="${esc(nameOf(c))}">${art(c.type, 'sm')}
      <div class="pf-name"><b>${esc(nameOf(c))}</b><small class="mc-use">${esc(c.use)} · ${esc(c.type)}</small>${sub ? `<small class="mc-sub">${esc(sub)}</small>` : ''}</div>
      <button class="mc-pen" data-edit="${esc(id)}" title="Change its name and what it is for" aria-label="Edit ${esc(nameOf(c))}"><svg viewBox="0 0 16 16"><path d="M2.500 13.500l.8-3.300 7.700-7.700 2.500 2.500-7.700 7.700zM9.700 3.800l2.500 2.500"/></svg></button></div>`;
    return `<section class="pane mc-pane"><div class="pane-head"><h3>My Computers</h3><span class="muted-s">${n} of ${MAX}</span></div><div class="pane-body"><div class="pf-list mc-list">
      ${card('this', me(mine), ['This PC', mine && mine.cpu].filter(Boolean).join(' · '), D.sel === 'this')}
      ${D.list.map((c) => card(c.id, c, line(c), D.sel === c.id)).join('')}
      ${n < MAX ? `<button class="pf-card pf-add mc-add ${D.sel === 'new' ? 'on' : ''}"><span class="pf-plus">+</span><div class="pf-name"><b>Add a computer</b><small>${n} of ${MAX}</small></div></button>` : ''}
      </div></div></section>`;
  }
  // this PC: its name in Windows, and a laptop's processor gives it away
  const me = (mine) => ({ parts: {}, ...D.me, name: D.me.name || (mine && mine.host) || 'This PC', type: D.me.type || (mine && /\d(HX|HS|H|U|P|HK)\b/.test(mine.cpu || '') ? 'Laptop' : 'Desktop') });

  /* ---------- the form ---------- */
  let F = null;
  function open(id, mine) {
    if (id === 'new') { if (D.list.length + 1 >= MAX) return; F = { id: '', name: '', use: USES.find((u) => u !== me(mine).use && !D.list.some((c) => c.use === u)) || USES[0], type: 'Desktop', brand: '', model: '', spec: {}, err: '' }; D.sel = 'new'; return; }
    const c = id === 'this' ? me(mine) : get(id); if (!c) return;
    F = { id, name: id === 'this' ? D.me.name : c.name, ph: c.name, use: c.use, type: c.type, brand: c.brand || '', model: c.model || '', spec: Object.fromEntries(SPECS.map(([k]) => [k, partN(c.parts[k])])), hit: {}, err: '' };
    D.sel = id;
  }
  /** what still has to be filled in: brand + model, or (a desktop) its specs */
  function missing(f) {
    if (f.id === 'this') return '';
    const bm = f.brand.trim() && f.model.trim(), sp = (f.spec.cpu || '').trim();
    if (bm) return '';
    if (f.type !== 'Desktop') return `Type the brand and the model of your ${f.type === 'Laptop' ? 'laptop' : f.type === 'Mini' ? 'mini PC' : 'gaming computer'}`;
    return sp ? '' : 'Type its processor (and what else you know), or its brand and model';
  }
  function form() {
    const f = F, own = f.id === 'this', need = f.type !== 'Desktop', ph = HINT[f.type];
    const chips = (k, l) => l.map((x) => `<button type="button" class="chip ${f[k] === x ? 'on' : ''}" data-fk="${k}" data-v="${x}">${x}</button>`).join('');
    return `<section class="pane grow mc-form"><div class="pane-head"><h3>${own ? 'This PC' : f.id ? 'Change this computer' : 'Add a computer'}</h3></div><div class="pane-body">
      <div class="mc-types">${TYPES.map((t) => `<button type="button" class="mc-type ${f.type === t ? 'on' : ''}" data-fk="type" data-v="${t}">${art(t)}<b>${t}</b><small>${TYPE_TXT[t]}</small></button>`).join('')}</div>
      <h4 class="ws-sub">What it is for</h4><div class="seg mc-uses">${chips('use', USES)}</div>
      <h4 class="ws-sub">Name <small>optional</small></h4><input class="mc-in" data-fi="name" maxlength="40" value="${esc(f.name)}" placeholder="${esc(own ? f.ph : f.use)}" spellcheck="false">
      ${own ? '<p class="muted-s mc-note">The book reads this PC’s parts by itself; the ones Windows can’t see are chosen in the list on the left.</p>' : `
      <h4 class="ws-sub">Brand and model ${need ? '' : '<small>optional on a desktop</small>'}</h4>
      <div class="mc-two"><input class="mc-in" data-fi="brand" maxlength="40" value="${esc(f.brand)}" placeholder="${esc(ph[0])}" aria-label="Brand" spellcheck="false"><input class="mc-in" data-fi="model" maxlength="80" value="${esc(f.model)}" placeholder="${esc(ph[1])}" aria-label="Model" spellcheck="false"></div>
      <h4 class="ws-sub">Specs ${need ? '<small>optional</small>' : ''}</h4>
      <div class="mc-specs">${SPECS.map(([k, n, p]) => `<label><span>${n}</span><input class="mc-in" data-fs="${k}" maxlength="120" value="${esc(f.spec[k] || '')}" placeholder="${esc(p)}" spellcheck="false" autocomplete="off"></label>`).join('')}</div><ul class="list mc-sug" hidden></ul>`}
      <p class="mc-err bad" ${f.err ? '' : 'hidden'}>${esc(f.err)}</p>
      <div class="tor-btns"><button class="gold-btn mc-save">${f.id ? 'Save' : 'Add it'}</button><button class="chip mc-cancel">Cancel</button></div>
    </div></section>`;
  }
  /** keep the form; find(kind, text) turns a typed name into the part from the parts database when it is one */
  function done(find) {
    const f = F, err = missing(f); if (err) { f.err = err; return false; }
    if (f.id === 'this') { D.me = { name: f.name.trim(), use: f.use, type: f.type }; F = null; save(); return true; }
    const c = f.id ? get(f.id) : { id: 'c' + Date.now().toString(36), parts: { parts: [], gear: [] } };
    Object.assign(c, { name: f.name.trim(), use: f.use, type: f.type, brand: f.brand.trim(), model: f.model.trim() });
    for (const [k] of SPECS) { const t = (f.spec[k] || '').trim(); if (!t) delete c.parts[k]; else if (partN(c.parts[k]) !== t) c.parts[k] = find(k, t) || { n: t, free: true }; }
    if (!f.id) D.list.push(c);
    D.sel = c.id; F = null; save(); return true;
  }
  function cancel() { F = null; if (D.sel === 'new') D.sel = 'this'; }
  function remove(id) { D.list = D.list.filter((c) => c.id !== id); D.sel = 'this'; F = null; save(); }

  /* ---------- one computer on the right page ---------- */
  function view(c, facts, drawn, armed) {
    return `<section class="pane grow mc-one"><div class="pane-head"><h3 title="${esc(nameOf(c))}">${esc(nameOf(c))}</h3><span class="tor-tag">${esc(c.use)}</span></div>
      ${drawn ? `<div class="hw-2d" data-for="comp-${esc(c.id)}"></div>` : `<div class="mc-big">${art(c.type)}</div>`}
      <div class="mc-facts"><dl>${facts.map(([k, v, s]) => `<div><dt>${esc(k)}</dt><dd title="${esc(v)}">${esc(v)}${s ? `<small>${esc(s)}</small>` : ''}</dd></div>`).join('')}</dl>
        <div class="tor-btns"><button class="gold-btn sm" data-edit="${esc(c.id)}">Edit</button><button class="chip mc-copy">Copy the specs</button><button class="chip mc-del ${armed ? 'armed' : ''}">${armed ? 'Remove it for good?' : 'Remove'}</button></div></div></section>`;
  }

  window.TwbComputers = { MAX, USES, TYPES, SPECS, data: D, get, save, me, grid, form, open, done, cancel, remove, view, nameOf, art, get F() { return F; } };
})();
