/* =========================================================
   CHAPTER VIII — Hardware
   My PC:               every part Windows reports plus the ones you pick (case, cooler, fans, sound card…), in 3D — lock it when it is right.
   My rig:              everything at the desk: screens (found by Windows), keyboard, mouse, desk, chair, headset, speakers, webcam.
   Recommended upgrade: what to buy for your use and budget for the most gain per dollar, a personal tip, or ask an AI.
   Dream build:         a list for every part, from the parts database (new parts arrive by themselves), checked to fit together.
   Parts: BuildCores OpenDB (CC BY-NC-SA 4.0), downloaded once a month by the app core (hardware.rs).
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const D = () => window.HawkzyHWData;
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const gb = (b) => b > 0 ? (b >= 1099511627776 ? (b / 1099511627776).toFixed(1) + ' TB' : Math.round(b / 1073741824) + ' GB') : '';
  const money = (n) => n == null ? '—' : '$' + Math.round(n).toLocaleString('en-US');
  const sockKey = (s) => String(s || '').toUpperCase().replace(/\s+/g, '');
  const ffKey = (s) => String(s || '').toUpperCase().replace(/[-\s]/g, '').replace('MICROATX', 'MATX').replace('EATX', 'EATX');

  /* ---------- the app core, or a stand-in in a browser ---------- */
  const DEMO_MINE = {
    cpu: { name: 'AMD Ryzen 5 5600X 6-Core Processor', cores: 6, threads: 12, maxGhz: 3.7, socket: 'AM4' },
    ram: [{ slot: 'DIMM 1', size: 8589934592, type: 'DDR4', mhz: 3200, maker: 'Corsair' }, { slot: 'DIMM 2', size: 8589934592, type: 'DDR4', mhz: 3200, maker: 'Corsair' }],
    gpus: [{ model: 'NVIDIA GeForce RTX 3060', vram: 12288, vendor: 'NVIDIA' }], board: { maker: 'ASUSTeK COMPUTER INC.', model: 'TUF GAMING B550-PLUS' },
    disks: [{ name: 'Samsung SSD 970 EVO Plus 1TB', type: 'SSD', iface: 'NVMe', size: 1000204886016 }, { name: 'ST2000DM008-2FR102', type: 'HD', iface: 'SATA', size: 2000398934016 }],
    mem: { total: 17179869184 }, psu: {}, cpuTemp: 62,
    monitors: [{ name: 'LC34G55T', maker: 'SAM', mode: { w: 3440, h: 1440, hz: 165, primary: true } }, { name: 'LC27G5xT', maker: 'SAM', mode: { w: 2560, h: 1440, hz: 144, primary: false } }]
  };
  const api = () => (window.hawkzy && window.hawkzy.hw) || {
    demo: true,
    mine: async () => DEMO_MINE,
    // in a browser: test data a developer put in window.__HWDEMO, else nothing
    parts: async (kind) => ({ items: (window.__HWDEMO && window.__HWDEMO[kind]) || [], at: window.__HWDEMO ? Date.now() : 0, counts: {} }),
    update: async () => ({ at: Date.now() })
  };

  const TABS = [['pc', 'My PC'], ['rig', 'My rig'], ['up', 'Recommended upgrade'], ['dream', 'Dream build']];
  const S = {
    tab: load('twb-hw-tab', 'pc'), mine: null, parts: {}, loading: {}, err: {}, meta: null,
    myCase: load('twb-hw-case', null), caseQ: '', use: load('twb-hw-use', 'gaming'), budget: load('twb-hw-budget', 300),
    dream: load('twb-hw-dream', {}), slot: '', slotQ: '', recentOnly: load('twb-hw-recent', true), fitOnly: load('twb-hw-fit', true),
    msg: '', updating: false, sub: '',
    photos: null, photoOn: load('twb-hw-photoon', true), crop: null, photoMsg: '', aiFill: false, aiAns: '',     // pictures of your PC (kept in IndexedDB)
    screens: null, fixMsg: '', fixKeep: false,                                                                     // your screens as Windows' display settings see them
    pick: load('twb-hw-mypick', {}), my: '', myQ: ''     // parts Windows can't see (cooler, power supply), chosen by you
  };
  if (!TABS.some(([k]) => k === S.tab)) S.tab = 'pc';
  // the case used to have its own search box: it is a pick in the parts list now
  if (S.myCase && !S.pick.case) { S.pick.case = S.myCase; save('twb-hw-mypick', S.pick); }
  S.pick.fanQ = S.pick.fanQ || {};
  S.pick.monitors = Array.isArray(S.pick.monitors) ? S.pick.monitors : [];
  S.pick.other = Array.isArray(S.pick.other) ? S.pick.other : [];
  S.pick.gear = Array.isArray(S.pick.gear) ? S.pick.gear : [];
  // what each pick in the list searches
  const FANS = [['fanFront', 'front', 'Front fans', 3], ['fanTop', 'top', 'Top fans', 0], ['fanRear', 'rear', 'Rear fan', 1]];
  const PC_KINDS = ['case', 'cpu', 'gpu', 'ram', 'storage', 'board', 'psu', 'cooler', 'fan'];          // "Add a part" in My PC: what goes inside the case
  const PC_TYPES = ['Sound card', 'Network card', 'Capture card', 'Lighting', 'Thermal paste', 'Accessory'];
  const GEAR_KINDS = ['monitor', 'keyboard', 'mouse'];                                                   // "Add more" in My rig: what sits on or by the desk
  const GEAR_TYPES = ['Headphones', 'Speakers', 'Webcam', 'Chair', 'Desk', 'Microphone', 'Mouse pad', 'Stand', 'Wall mount', 'Game console', 'VR headset', 'Lighting', 'Accessory'];
  const RIG_PICK = { desk: 'other:Desk', chair: 'other:Chair', headset: 'other:Headphones', speaker: 'other:Speakers', webcam: 'other:Webcam' };
  // desk things added in My PC by an older book belong in My rig now
  {
    const isGear = (o) => GEAR_KINDS.includes(o.k) || (o.k === 'other' && GEAR_TYPES.includes(o.t) && !PC_TYPES.includes(o.t));
    const mv = S.pick.other.filter(isGear);
    if (mv.length) { S.pick.gear.push(...mv); S.pick.other = S.pick.other.filter((o) => !isGear(o)); save('twb-hw-mypick', S.pick); }
  }
  const KIND_NAME = { case: 'Case', cpu: 'Processor', gpu: 'Graphics card', ram: 'Memory', storage: 'Drive', board: 'Motherboard', psu: 'Power supply', cooler: 'CPU cooler', fan: 'Case fan', monitor: 'Monitor', keyboard: 'Keyboard', mouse: 'Mouse' };
  const pickKind = (k) => k.startsWith('fan') ? 'fan' : k.startsWith('monitor') ? 'monitor' : RIG_PICK[k] || k;
  const HINT = { case: 'cases — e.g. Lian Li O11, NZXT H5, Meshify', psu: 'power supplies — e.g. Corsair RM850x', cooler: 'coolers — e.g. Noctua NH-D15, Arctic Liquid Freezer 360',
    fan: 'fans — e.g. Noctua NF-A14, Lian Li Uni Fan, 200 mm', monitor: 'monitors — e.g. Samsung Odyssey G5, LG 27GP850', keyboard: 'keyboards — e.g. Logitech G915, Keychron', mouse: 'mice — e.g. Logitech G502, Razer Viper',
    other: 'parts inside the PC — sound card, network card, drive, memory, fans…', gear: 'anything at the desk — microphone, mouse pad, lights, console…',
    'other:Desk': 'desks — gaming, office, L-shaped, standing', 'other:Chair': 'chairs — gaming, office, ergonomic, recliner', 'other:Headphones': 'headsets — e.g. HyperX Cloud, SteelSeries Arctis',
    'other:Speakers': 'speakers — e.g. Logitech Z407, Edifier', 'other:Webcam': 'webcams — e.g. Logitech C920, Razer Kiyo' };
  // chairs and desks come in types; the database is mostly gaming gear, so every type can also be picked as "any make"
  const SUBS = {
    Chair: { def: 'Gaming', list: [['Recliner', /reclin|lounge|sofa|couch|bean ?bag|floor chair|rocker/], ['Ergonomic', /ergonom|mesh|herman|steelcase|aeron|embody|leap|gesture|sihoo|branch|hbada|humanscale/],
      ['Office', /office|task|executive|ikea|staples|conference|drafting|stool|monobloc/], ['Gaming', /gaming|racing|game/]] },
    Desk: { def: 'Gaming', list: [['L-shaped', /\bl[- ]?shape|corner|\bl desk|\bl-desk/], ['Standing', /standing|sit[- ]?stand|electric|height|adjustable|flexispot|elevate|uplift|\be[5-9] (pro|frame)?/],
      ['Office', /office|writing|ikea|computer desk|workstation|study|alex|micke|lagkapten/], ['Gaming', /gaming|game|arozzi|platform|blacklyte|eureka/]] }
  };
  const subOf = (x) => { const t = SUBS[x && x.t]; if (!t) return ''; if (x.sub) return x.sub; const n = x._l || String(x.n || '').toLowerCase(); return (t.list.find(([, re]) => re.test(n)) || [t.def])[0]; };
  const GENERIC = Object.fromEntries(Object.entries({
    Chair: [['Gaming chair', 'Gaming', 250], ['Office chair', 'Office', 150], ['Ergonomic office chair', 'Ergonomic', 450], ['Recliner', 'Recliner', 400], ['Gaming recliner', 'Recliner', 350], ['Bean bag gaming chair', 'Recliner', 90], ['Stool', 'Office', 50]],
    Desk: [['Gaming desk', 'Gaming', 220], ['Office desk', 'Office', 150], ['Computer desk', 'Office', 120], ['L-shaped desk', 'L-shaped', 250], ['L-shaped gaming desk', 'L-shaped', 300], ['Corner desk', 'L-shaped', 180],
      ['Standing desk (electric)', 'Standing', 350], ['L-shaped standing desk', 'L-shaped', 550]]
  }).map(([t, l]) => [t, l.map(([n, sub, pr]) => ({ n, t, sub, p: pr, generic: true, _l: (n + ' ' + sub).toLowerCase() }))]));
  // the choices for one kind ("other:Chair" = the database's chairs): "any make" types first, then the database; ref "g:3" or "1234"
  function typedItems(kind, words, sub, extra) {
    const bk = kind.split(':')[0], type = kind.split(':')[1] || '', all = S.parts[bk] || [];
    const ok = (x) => words.every((w) => x._l.includes(w)) && (!sub || subOf(x) === sub);
    const out = (GENERIC[type] || []).map((x, i) => ['g:' + i, x]).filter(([, x]) => ok(x));
    for (let i = 0; i < all.length; i++) { const x = all[i]; if ((!type || x.t === type) && ok(x) && (!extra || extra(x))) out.push([String(i), x]); }
    return out;
  }
  const itemOf = (kind, ref) => { const r = String(ref); const x = r.startsWith('g:') ? GENERIC[kind.split(':')[1]][+r.slice(2)] : S.parts[kind.split(':')[0]][+r]; const { _l, ...o } = x; return o; };
  const subChips = (type) => SUBS[type] ? `<div class="seg hw-subs"><button class="chip ${!S.sub ? 'on' : ''}" data-sub="">All</button>${SUBS[type].list.map(([n]) => n).sort().map((n) => `<button class="chip ${S.sub === n ? 'on' : ''}" data-sub="${n}">${n}</button>`).join('')}</div>` : '';
  const locked = () => !!(S.tab === 'rig' ? S.pick.rigLocked : S.pick.locked);
  const getPick = (k) => { const v = k.startsWith('monitor:') ? S.pick.monitors[+k.slice(8)] : k === 'other' || k === 'gear' ? null : S.pick[k]; return v && !v.none ? v : null; };
  function setPick(k, v) {
    if (k.startsWith('monitor:')) { const i = +k.slice(8); if (v) S.pick.monitors[i] = v; else S.pick.monitors.splice(i, 1); }
    else if (k === 'other' || k === 'gear') { if (v) S.pick[k].push(v); }
    else if (v) S.pick[k] = v; else delete S.pick[k];
    save('twb-hw-mypick', S.pick);
  }
  let L = null, R = null, viewer = null, viewerFor = '', hw3d = null;

  async function loadMine() {
    if (S.mine) return;
    try { S.mine = await api().mine(); } catch { S.mine = {}; }
    paint();
  }
  async function loadParts(kind) {
    if (S.parts[kind] || S.loading[kind]) return S.parts[kind];
    S.loading[kind] = true; S.err[kind] = ''; paintSrc();
    try {
      const r = await api().parts(kind);
      // the type counts too: "sound card" finds every sound card
      S.parts[kind] = (r.items || []).map((p) => (p._l = ((p.n || '') + (p.t ? ' ' + p.t : '')).toLowerCase(), p));
      S.meta = { at: r.at, counts: r.counts, stale: r.stale, err: r.err };
    } catch (e) { S.err[kind] = String(e.message || e); }
    S.loading[kind] = false;
    paint();
    if (S.my) showCombo();
    return S.parts[kind];
  }
  const need = (...kinds) => kinds.forEach((k) => loadParts(k));
  const loadingAny = () => Object.values(S.loading).some(Boolean);

  /* ---------- this PC → a 3D model ---------- */
  const cleanCpu = (s) => String(s || '').replace(/\((R|TM)\)/gi, '').replace(/\s+CPU\s*@.*$/i, '').replace(/\d+-Core Processor/i, '').replace(/\s+/g, ' ').trim();
  function guessBoard(model) {
    const m = String(model || '');
    if (/itx/i.test(m)) return 'Mini ITX';
    if (/m-?atx|micro|[0-9]m\b|-m\b|\bm-/i.test(m)) return 'Micro ATX';
    if (/e-?atx|extreme/i.test(m)) return 'E-ATX';
    return 'ATX';
  }
  // the processor in this PC, matched to the parts database when it is there
  function myCpu() {
    const c = (S.mine && S.mine.cpu) || {}, name = cleanCpu(c.name);
    const tok = (/(i[3579]-\d{4,5}[A-Z]*|Ultra \d+ \d{3}[A-Z]*|Ryzen \d+ (PRO )?\d{4}[A-Z0-9]*|Ryzen Threadripper (PRO )?\d{4}[A-Z0-9]*)/i.exec(name) || [])[0];
    const hit = tok && (S.parts.cpu || []).find((p) => p._l.includes(tok.toLowerCase()) && (p._l.endsWith(tok.toLowerCase()) || !/[a-z0-9]/i.test(p._l[p._l.indexOf(tok.toLowerCase()) + tok.length] || ' ')));
    const arch = (hit && hit.arch) || D().guessArch(name);
    return {
      name, arch, boost: (hit && hit.boost) || (c.maxGhz ? c.maxGhz * 1.25 : 4), cores: (hit && hit.c) || c.cores || 4, smt: hit ? hit.smt : (c.threads || 0) > (c.cores || 0),
      sock: (hit && hit.sock) || ((D().ARCH[arch] || [])[1]) || c.socket || '', tdp: hit && hit.tdp, threads: c.threads, db: hit
    };
  }
  function myGpu() {
    const list = ((S.mine && S.mine.gpus) || []).filter((g) => g.model);
    const best = list.map((g) => ({ g, s: D().gpuScore(g.model) ?? 8 })).sort((a, b) => b.s - a.s)[0];
    if (!best) return null;
    const key = D().gpuKey(best.g.model);
    const same = key ? (S.parts.gpu || []).filter((p) => D().gpuKey(p.chip) === key && p.len) : [];
    const len = same.length ? Math.round(same.reduce((a, p) => a + p.len, 0) / same.length) : best.s >= 200 ? 320 : best.s >= 110 ? 285 : best.s > 30 ? 240 : 0;
    return { name: best.g.model, score: best.s, vram: best.g.vram, len, integrated: best.s <= 34 && !/RTX|GTX|RX \d|ARC [AB]/i.test(best.g.model) };
  }
  function myRam() {
    const st = (S.mine && S.mine.ram) || [];
    const total = (S.mine && S.mine.mem && S.mine.mem.total) || st.reduce((a, x) => a + (x.size || 0), 0);
    const first = st[0] || {};
    const ddr = /DDR(\d)/i.exec(first.type || '');
    return { sticks: st.length, total, gb: Math.round(total / 1073741824), ddr: ddr ? +ddr[1] : 0, type: first.type || '', mhz: first.mhz || 0, list: st };
  }
  function myDisks() {
    return ((S.mine && S.mine.disks) || []).map((d) => {
      const nvme = /nvme/i.test(d.iface || ''), hdd = d.type === 'HD';
      const m2 = nvme || /nvme|\bm\.2\b|\bmp[5-7]\d0\b|\b9[789]0 (evo|pro)|\bsn[5-8]\d0\b|\bkc3000\b|\bfury renegade\b|\bp[35] plus\b|\bt[57]00\b|\bfirecuda 5\d0\b/i.test(d.name || '');
      return { name: d.name, size: d.size, kind: m2 && !hdd ? 'nvme' : hdd ? 'hdd' : 'ssd', label: m2 && !hdd ? 'NVMe SSD' : hdd ? 'Hard disk (HDD)' : d.type === 'SSD' ? 'SATA SSD' : (d.type || 'Drive') };
    });
  }
  const fanSize = (f) => { const m = f && /(\d{2,3})\s*mm/i.exec(f.n || ''); return m ? +m[1] : 0; };
  const caseModel = (c) => c ? { name: c.n, type: c.ff, panel: c.glass === false ? (c.panel || 'Solid') : (c.panel || 'Tempered Glass'), volume: c.vol, color: c.col, dim: c.dim,
    note: [c.gpuMax ? `Graphics cards up to ${c.gpuMax} mm` : '', c.coolMax ? `CPU coolers up to ${c.coolMax} mm` : ''].filter(Boolean).join(' · ') }
    : { name: 'Your case — search for it on the left', type: 'ATX Mid Tower', panel: 'Tempered Glass', note: 'A standard mid tower until you pick yours' };
  const coolerModel = (c, temp) => ({ name: c.n, aio: !!c.water, size: c.rad, h: c.h, lines: [c.water ? `${c.rad || ''} mm water cooler (AIO)` : `Air cooler · ${c.h || '?'} mm tall`, c.noise ? `From ${c.noise} dB` : '', temp ? `Processor at ${Math.round(temp)} °C now` : ''] });
  const psuModel = (p) => ({ name: p.n, w: p.w, lines: [p.w ? `${p.w} W` : '', p.eff, p.mod, p.ff] });
  function myModel() {
    const m = S.mine || {}, cpu = myCpu(), g = myGpu(), ram = myRam(), b = m.board || {};
    const ps = m.psu && m.psu.sensor;
    return {
      case: { ...caseModel(S.pick.case), photos: S.photoOn && S.photos && S.photos.length ? Object.fromEntries(S.photos.map((p) => [p.side, p.tex])) : null },
      board: { name: [b.maker && b.maker.replace(/COMPUTER INC\.?|Co\.,? ?Ltd\.?|Corporation/gi, '').trim(), b.model].filter(Boolean).join(' ') || 'Motherboard', ff: guessBoard(b.model), socket: cpu.sock,
        info: m.bios && m.bios.version ? `BIOS ${m.bios.version}${m.bios.date ? ' · ' + m.bios.date : ''}` : '' },
      cpu: { name: cpu.name || 'Processor', lines: [cpu.cores ? `${cpu.cores} cores${cpu.threads ? ` · ${cpu.threads} threads` : ''}` : '', cpu.boost ? `Up to ${(+cpu.boost).toFixed(1)} GHz` : '', cpu.arch, cpu.sock ? `Socket ${cpu.sock}` : '', m.cpuTemp ? `${Math.round(m.cpuTemp)} °C now` : ''] },
      cooler: S.pick.cooler ? coolerModel(S.pick.cooler, m.cpuTemp) : { name: 'CPU cooler', lines: ['Choose yours in the list on the left — Windows does not report it', m.cpuTemp ? `Processor at ${Math.round(m.cpuTemp)} °C now` : ''] },
      ram: { name: `${ram.gb} GB ${ram.type}`.trim(), count: ram.sticks, slots: ram.sticks > 2 ? 4 : (/itx/i.test(b.model || '') ? 2 : 4),
        lines: [ram.mhz ? `${ram.mhz} MT/s` : '', `${ram.sticks} stick${ram.sticks === 1 ? '' : 's'}`, ...ram.list.slice(0, 4).map((x) => [gb(x.size), x.maker, (x.part || '').trim()].filter(Boolean).join(' · '))] },
      gpu: g && !g.integrated ? { name: g.name, length: g.len, lines: [g.vram ? `${Math.round(g.vram / 1024)} GB video memory` : '', `Speed in games: ${g.score} (RTX 4060 = 100)`] } : null,
      drives: [...myDisks().map((d) => ({ kind: d.kind, name: d.name, lines: [gb(d.size), d.label] })),
        ...S.pick.other.filter((o) => o.k === 'storage').map((o) => ({ kind: /m\.2|nvme/i.test([o.ff, o.if].join(' ')) ? 'nvme' : /^hdd|\b(7200|5400)\b/i.test(o.type || '') ? 'hdd' : 'ssd', name: o.n, lines: [specLine('storage', o), 'Added by you'] }))],
      psu: S.pick.psu ? psuModel(S.pick.psu) : { name: (ps && ps.name) || 'Power supply (PSU)', lines: ps ? [ps.power ? `${Math.round(ps.power)} W now` : ''] : ['Choose yours in the list on the left — the model is on the sticker on its side'] },
      fans: Object.fromEntries(FANS.map(([k, pos, , def]) => { const f = S.pick[k], q = S.pick.fanQ[pos] != null ? S.pick.fanQ[pos] : def; return [pos, { size: (f && f.size) || fanSize(f), q, name: f ? f.n : '' }]; }))
    };
  }

  /* ---------- the 3D view ---------- */
  async function mount3d(host, model, key) {
    if (!host) return;
    try { hw3d = hw3d || await import('./hw3d.js'); } catch (e) { host.innerHTML = `<div class="hw-wait bad">The 3D view could not start: ${esc(e.message || e)}</div>`; return; }
    if (!host.isConnected) return;
    if (!viewer || viewerFor !== key || !host.contains(viewer.el)) {
      if (viewer) viewer.dispose();
      host.innerHTML = '';
      viewer = hw3d.createViewer(host); viewer.el = host.querySelector('canvas'); viewerFor = key;
      host.addEventListener('hw-hover', (e) => { L && L.querySelectorAll('[data-part]').forEach((r) => r.classList.toggle('hl', r.dataset.part === e.detail)); });
    }
    const r = viewer.set(model);
    const sb = R && R.querySelector('.hw-side');
    if (sb && r) sb.textContent = r.open ? 'Close side panel' : 'Open side panel';
  }

  /* ---------- recommendations ---------- */
  function recommend() {
    const d = D(), need = d.NEED[S.use], B = +S.budget;
    const cpu = myCpu(), g = myGpu(), ram = myRam(), disks = myDisks();
    const cs = { name: cpu.name, arch: cpu.arch, boost: cpu.boost, cores: cpu.cores, smt: cpu.smt };
    const cur = { cpuS: need.cpuKind === 'game' ? d.cpuGame(cs) : d.cpuWork(cs), gpuS: g ? g.score : 8, ram, ssd: disks.some((x) => x.kind !== 'hdd'), nvme: disks.some((x) => x.kind === 'nvme'), sock: sockKey(cpu.sock) };
    const cand = [];
    const cpuScore = (p) => need.cpuKind === 'game' ? d.cpuGame(d.cpuSpec(p)) : d.cpuWork(d.cpuSpec(p));
    // graphics card: one per chip, the speed gain per dollar
    if (need.gpu > 0.04 && S.parts.gpu) {
      const chips = new Map();
      S.parts.gpu.forEach((p) => { if (!p.chip || d.PRO_GPU.test(p.chip) || !d.recent('gpu', p)) return; const k = d.gpuKey(p.chip); if (!k) return; const o = chips.get(k); if (!o || p.n.length < o.n.length) chips.set(k, p); });
      for (const p of chips.values()) {
        const sc = d.gpuScore(p.chip), price = d.price('gpu', p);
        if (!sc || !price || sc < cur.gpuS * 1.2) continue;
        const vNow = g && g.vram ? g.vram / 1024 : 2, vNew = p.mem || vNow;
        if (S.use === 'ai' && vNew < Math.max(8, vNow)) continue;     // AI: never less video memory
        const gain = need.gpu * Math.log2(sc / cur.gpuS) + (S.use === 'designing' && p.mem >= 16 ? 0.15 : 0)
          + (need.vram ? need.vram * Math.log2(vNew / vNow) + (/NVIDIA/i.test(p.cmf || p.chip) ? 0.4 : 0) : 0);
        const wantW = d.psuFor(sc), psu = S.pick.psu;
        const psuNew = psu && psu.w && psu.w < wantW ? (S.parts.psu || []).filter((x) => x.w >= wantW && x.w <= wantW + 150 && /gold/i.test(x.eff || '')).sort((a, b) => d.price('psu', a) - d.price('psu', b))[0] : null;
        const extraPrice = psuNew ? d.price('psu', psuNew) : 0;
        cand.push({ cat: 'gpu', title: p.chip.replace(/^GeForce |^Radeon /, '') + (psuNew ? ` + ${psuNew.w} W power supply` : ''), example: p.n, price: price + extraPrice, gain, pct: Math.round((sc / cur.gpuS - 1) * 100),
          parts: psuNew ? [[p.n, price], [psuNew.n, extraPrice]] : null,
          why: `${Math.round(sc / cur.gpuS * 10) / 10}× the speed of your ${g ? g.name.replace(/NVIDIA |AMD |Intel\(R\) /g, '') : 'graphics'}${S.use === 'ai' ? '' : ' in games'}${p.mem ? ` · ${p.mem} GB video memory` : ''}${S.use === 'ai' && p.mem > vNow ? ` (you have ${Math.round(vNow)} GB — bigger models fit)` : ''}`,
          extra: psuNew ? `Your ${psu.w} W power supply is too small for it — this card wants about ${wantW} W` : psu && psu.w ? `Your ${psu.w} W power supply is enough (it wants about ${wantW} W)` : `Your power supply should give about ${wantW} W` });
      }
    }
    // processor for the same socket (no new motherboard)
    if (S.parts.cpu && cur.sock) {
      const seen = new Set();
      S.parts.cpu.forEach((p) => {
        if (sockKey(p.sock) !== cur.sock || seen.has(p.n) || !p.boost) return; seen.add(p.n);
        const sc = cpuScore(p), price = d.price('cpu', p);
        if (!price || sc < cur.cpuS * 1.15) return;
        cand.push({ cat: 'cpu', title: p.n.replace(/^(AMD|Intel) /, ''), example: p.n, price, gain: need.cpu * Math.log2(sc / cur.cpuS), pct: Math.round((sc / cur.cpuS - 1) * 100),
          why: `Fits your motherboard (socket ${p.sock}) · ${p.c} cores · up to ${p.boost} GHz${/X3D/i.test(p.n) ? ' · big game cache (X3D)' : ''}`,
          extra: cur.sock === 'AM4' ? 'Update the motherboard’s BIOS first' : '' });
      });
    }
    // new platform: processor + motherboard + DDR5
    if (S.parts.cpu && S.parts.board && S.parts.ram && B >= 300 && need.cpu >= 0.4) {
      const best = [];
      S.parts.cpu.forEach((p) => {
        if (!/^(AM5|LGA1851)$/.test(sockKey(p.sock)) || !p.boost || sockKey(p.sock) === cur.sock) return;
        const sc = cpuScore(p), price = d.price('cpu', p);
        if (sc >= cur.cpuS * 1.3 && price) best.push({ p, sc, price });
      });
      const ramKit = S.parts.ram.filter((r) => r.ddr === 'DDR5' && r.cap === Math.max(32, need.ramGb === 64 ? 64 : 32) && r.q === 2 && r.spd >= 5600 && r.spd <= 6400)[0];
      best.forEach(({ p, sc, price }) => {
        const board = S.parts.board.find((b) => sockKey(b.sock) === sockKey(p.sock) && b.ddr === 'DDR5' && /^(ATX|Micro ATX)$/.test(b.ff) && /(B650|B850|B860|B760)/.test(b.chip || ''));
        if (!board || !ramKit) return;
        const total = price + d.price('board', board) + d.price('ram', ramKit);
        cand.push({ cat: 'platform', title: `${p.n.replace(/^(AMD|Intel) /, '')} + motherboard + ${ramKit.cap} GB DDR5`, example: `${p.n} · ${board.n} · ${ramKit.n}`, price: total,
          gain: need.cpu * Math.log2(sc / cur.cpuS) + (ram.ddr < 5 ? need.ram * 0.3 : 0) + (ram.gb < ramKit.cap ? need.ram * Math.log2(ramKit.cap / Math.max(4, ram.gb)) : 0),
          pct: Math.round((sc / cur.cpuS - 1) * 100), why: `A new base for years: ${p.c} cores, DDR5 memory and a ${board.chip} board`,
          parts: [[p.n, d.price('cpu', p)], [board.n, d.price('board', board)], [ramKit.n, d.price('ram', ramKit)]], extra: 'Windows usually keeps working after a board change — have your Microsoft account ready' });
      });
    }
    // memory: enough of it, and two sticks (dual channel)
    if (S.parts.ram && ram.ddr >= 4) {
      const ddr = 'DDR' + ram.ddr, want = need.ramGb;
      if (ram.gb && ram.gb < want * 0.95) {
        const kit = S.parts.ram.filter((r) => r.ddr === ddr && r.cap >= want && r.cap <= want * 1.5 && r.q === 2 && (ram.ddr === 4 ? r.spd >= 3200 && r.spd <= 3600 : r.spd >= 5600 && r.spd <= 6400))
          .sort((a, b) => d.price('ram', a) - d.price('ram', b))[0];
        if (kit) cand.push({ cat: 'ram', title: `${kit.cap} GB ${ddr} (${kit.q}×${kit.gb} GB)`, example: kit.n, price: d.price('ram', kit), gain: need.ram * Math.log2(kit.cap / ram.gb) * 1.2,
          why: `You have ${ram.gb} GB — ${S.use === 'gaming' ? 'new games use 16 GB or more on their own' : 'more programs and tabs stay fast at once'}`, extra: 'Replace your sticks with the kit (two matching sticks run fastest)' });
      }
      if (ram.sticks === 1) {
        const one = S.parts.ram.find((r) => r.ddr === ddr && r.q === 1 && r.gb === Math.round(ram.total / 1073741824));
        if (one) cand.push({ cat: 'ram2', title: `A second ${one.gb} GB ${ddr} stick`, example: one.n, price: d.price('ram', one), gain: need.ram * 0.6 + need.cpu * 0.25,
          why: 'One stick runs on half the memory speed (single channel) — two sticks double it', extra: 'Pick the same speed as your stick' });
      }
    }
    // storage
    if (S.parts.storage) {
      const ssd = (cap) => S.parts.storage.filter((s) => s.type === 'SSD' && s.cap === cap && (cur.nvme || !cur.ssd ? s.nvme : !s.nvme)).sort((a, b) => d.price('storage', a) - d.price('storage', b))[0];
      if (!cur.ssd) {
        const s = ssd(1000);
        if (s) cand.push({ cat: 'ssd', title: `1 TB ${s.nvme ? 'NVMe' : 'SATA'} SSD for Windows`, example: s.n, price: d.price('storage', s), gain: 0.5 + need.ssd * 1.4,
          why: 'Windows and your programs start several times faster than from a hard disk', extra: s.nvme ? 'Needs an M.2 slot on the motherboard (most from 2017 on have one)' : '' });
      } else {
        const sys = ((S.mine && S.mine.drives) || []).find((x) => /^C:?/i.test(x.mount || ''));
        const free = sys && sys.size ? (sys.size - (sys.used || 0)) / sys.size : 1;
        if (free < 0.15 || disks.filter((x) => x.kind !== 'hdd').reduce((a, x) => a + x.size, 0) < 600e9) {
          const s = ssd(2000);
          if (s) cand.push({ cat: 'ssd', title: '2 TB SSD', example: s.n, price: d.price('storage', s), gain: need.ssd * 0.6, why: 'Your SSD is small or nearly full — full drives slow down' });
        }
      }
    }
    // pick: the set of upgrades (one of each kind) with the most gain inside the budget; cheaper wins a tie
    cand.forEach((c) => (c.value = c.gain / c.price));
    const kinds = (c) => c.cat === 'platform' ? ['platform', 'cpu', 'ram', 'ram2'] : c.cat === 'ram' ? ['ram', 'ram2'] : c.cat === 'ram2' ? ['ram2', 'ram'] : [c.cat];
    const groups = {};
    cand.filter((c) => c.price <= B).forEach((c) => (groups[c.cat] = groups[c.cat] || []).push(c));
    const lists = Object.values(groups).map((l) => {
      // keep the strongest few and the best value few of each kind
      const top = [...l].sort((a, b) => b.gain - a.gain).slice(0, 5), val = [...l].sort((a, b) => b.value - a.value).slice(0, 5);
      return [...new Set([...top, ...val])];
    });
    let best = { gain: 0, price: 0, set: [] };
    (function walk(i, set, used, price, gain) {
      if (gain > best.gain + 1e-9 || (Math.abs(gain - best.gain) < 1e-9 && price < best.price)) best = { gain, price, set: [...set] };
      if (i >= lists.length) return;
      walk(i + 1, set, used, price, gain);
      for (const c of lists[i]) {
        const k = kinds(c);
        if (price + c.price > B || k.some((x) => used.has(x))) continue;
        k.forEach((x) => used.add(x)); set.push(c);
        walk(i + 1, set, used, price + c.price, gain + c.gain);
        set.pop(); k.forEach((x) => used.delete(x));
      }
    })(0, [], new Set(), 0, 0);
    const picks = best.set.sort((a, b) => b.gain - a.gain);
    const left = B - best.price;
    // the single biggest jump the budget allows
    const biggest = cand.filter((c) => c.price <= B).sort((a, b) => b.gain - a.gain)[0];
    return { cur, cpu, g, ram, picks, biggest, left, all: cand, tips: freeTips(cpu, ram, g, disks) };
  }
  function freeTips(cpu, ram, g, disks) {
    const t = [];
    if ((ram.ddr === 4 && ram.mhz && ram.mhz <= 2666) || (ram.ddr === 5 && ram.mhz && ram.mhz <= 4800))
      t.push(['Free', `Your memory runs at ${ram.mhz} MT/s. Turn on XMP (Intel) or EXPO / DOCP (AMD) in the BIOS — most sticks are made for more.`, null]);
    if (ram.sticks === 1) t.push(['Cheap', 'You have one memory stick. A second, matching stick doubles the memory speed.', null]);
    if (S.mine && S.mine.cpuTemp >= 80) t.push(['$5–10', `The processor is at ${Math.round(S.mine.cpuTemp)} °C. Clean the dust and give the cooler new thermal paste.`, null]);
    else t.push(['Free', 'Blow the dust out of the fans and filters twice a year — a hot PC slows itself down.', null]);
    t.push(['Free', 'Turn off programs that start with Windows and you don’t need.', 'Advanced']);
    t.push(['Free', 'Update the graphics driver and Windows — new drivers often add speed in new games.', null]);
    if (disks.some((x) => x.kind === 'hdd') && !disks.some((x) => x.kind !== 'hdd')) t.push(['Biggest gain', 'Windows is on a hard disk. An SSD is the upgrade you will notice most, for little money.', null]);
    return t;
  }
  const USE_TXT = { gaming: 'gaming', office: 'office work', coding: 'coding', designing: 'design work', multitasker: 'multitasking', server: 'a server', ai: 'running AI on my PC' };
  function personalNote(r) {
    const u = S.use, top = r.picks[0];
    const gName = r.g ? r.g.name.replace(/NVIDIA |AMD |Intel\(R\) |GeForce |Radeon /g, '') : 'built-in graphics';
    const lines = {
      gaming: r.cur.gpuS >= 230 ? `Your ${gName} is already one of the fastest cards there is — for games, the processor and memory are where more speed comes from now.`
        : r.cur.gpuS < 60 ? `For games, the graphics card does most of the work, and your ${gName} is what holds you back the most.`
        : `For games, the graphics card matters most. Your ${gName} is fine for 1080p; a faster card lifts every game at once.`,
      office: r.cur.ssd ? 'Office work lives on fast storage and enough memory — the processor is rarely the problem.' : 'Office work feels slow mostly because of the hard disk: an SSD changes everything.',
      coding: 'Building code uses every processor core and lots of memory — and a fast SSD makes big projects open quickly.',
      designing: 'Photo, video and 3D work want lots of memory, a strong graphics card with plenty of video memory, and many cores.',
      multitasker: 'With many things open at once, memory runs out first — then the processor’s cores.',
      server: 'A server wants lots of memory, reliable storage and many cores; graphics don’t matter (and save power).',
      ai: `Running AI on your own PC (chat models, image generation) is all about video memory: it decides which models fit at all. ${r.g && r.g.vram ? `Your ${gName} has ${Math.round(r.g.vram / 1024)} GB — ` + (r.g.vram >= 16000 ? 'enough for mid-size models.' : r.g.vram >= 11000 ? 'fine for small models and image generation.' : 'tight for most models.') : ''} NVIDIA cards work with the most AI tools.`
    }[u];
    const buy = top ? ` With ${money(S.budget)}, start with ${top.cat === 'platform' ? 'a new processor, motherboard and memory' : top.title}${top.pct > 0 ? ` (about ${top.pct}% faster where it counts)` : ''}.`
      : ` ${money(S.budget)} doesn’t buy a bigger part yet — the small buys and free tips below still help${r.biggest ? `, and saving up for ${r.biggest.title} gives the most` : ''}.`;
    return lines + buy;
  }
  function aiPrompt(r) {
    const disks = myDisks().map((d) => `${d.label} ${gb(d.size)}`).join(', ');
    return `I want to upgrade my PC for ${USE_TXT[S.use]} with a budget of ${money(S.budget)} (US dollars). My PC: processor ${r.cpu.name || 'unknown'}; graphics card ${r.g ? r.g.name : 'built-in graphics'}; `
      + `memory ${r.ram.gb} GB ${r.ram.type} in ${r.ram.sticks} stick(s) at ${r.ram.mhz || '?'} MT/s; motherboard ${(S.mine && S.mine.board && S.mine.board.model) || 'unknown'}; storage ${disks || 'unknown'}`
      + `${S.pick.psu ? `; power supply ${S.pick.psu.n}` : ''}${S.pick.cooler ? `; CPU cooler ${S.pick.cooler.n}` : ''}. `
      + 'What should I upgrade to get the biggest gain for the least money? Name specific parts that fit my PC, today’s typical prices, and a short reason for each.';
  }

  /* ---------- dream build ---------- */
  const SLOTS = [['case', 'case', 'Case'], ['cpu', 'cpu', 'Processor (CPU)'], ['cooler', 'cooler', 'CPU cooler'], ['board', 'board', 'Motherboard'], ['ram', 'ram', 'Memory (RAM)'],
    ['gpu', 'gpu', 'Graphics card'], ['storage', 'storage', 'Storage'], ['storage2', 'storage', 'Second drive'], ['psu', 'psu', 'Power supply'],
    // at the desk: the database's own lists, or one type from its "other parts"
    ['monitor', 'monitor', 'Monitor'], ['monitor2', 'monitor', 'Second monitor'], ['keyboard', 'keyboard', 'Keyboard'], ['mouse', 'mouse', 'Mouse'],
    ['headset', 'other:Headphones', 'Headset'], ['speaker', 'other:Speakers', 'Speakers'], ['webcam', 'other:Webcam', 'Webcam'], ['chair', 'other:Chair', 'Chair'], ['desk', 'other:Desk', 'Desk'], ['extra', 'other', 'Other']];
  const DESK = 'monitor';                                       // the first slot of the desk group
  const kindOf = (slot) => (SLOTS.find((x) => x[0] === slot) || [])[1];
  const baseKind = (kind) => String(kind || '').split(':')[0];
  const typeOf = (kind) => String(kind || '').split(':')[1] || '';
  const dr = S.dream;
  function fits(kind, p) {
    const cpu = dr.cpu, board = dr.board, cs = dr.case, ram = dr.ram;
    const mb = (c) => (c.mb || []).map(ffKey);
    switch (kind) {
      case 'cpu': return !board || sockKey(p.sock) === sockKey(board.sock);
      case 'board': return (!cpu || sockKey(p.sock) === sockKey(cpu.sock)) && (!ram || p.ddr === ram.ddr) && (!cs || !cs.mb || mb(cs).includes(ffKey(p.ff)));
      case 'ram': return (!board || !board.ddr || p.ddr === board.ddr) && (!board || !board.slots || (p.q || 1) <= board.slots);
      case 'case': return (!board || !p.mb || mb(p).includes(ffKey(board.ff))) && (!dr.gpu || !p.gpuMax || !dr.gpu.len || dr.gpu.len <= p.gpuMax)
        && (!dr.cooler || dr.cooler.water || !p.coolMax || !dr.cooler.h || dr.cooler.h <= p.coolMax);
      case 'gpu': return !cs || !cs.gpuMax || !p.len || p.len <= cs.gpuMax;
      case 'cooler': return (!cpu || !p.socks || !p.socks.length || p.socks.map(sockKey).includes(sockKey(cpu.sock))) && (!cs || p.water || !cs.coolMax || !p.h || p.h <= cs.coolMax);
      case 'psu': return !dr.gpu || !p.w || p.w >= powerNeed() * 1.25;
      default: return true;
    }
  }
  function powerNeed() {
    const c = dr.cpu, g = dr.gpu;
    return Math.round((c && c.tdp ? c.tdp * 1.5 : 125) + (g && g.tdp ? g.tdp : g ? 220 : 30) + 75);
  }
  function checks() {
    const out = [], ok = (t) => out.push(['ok', t]), bad = (t) => out.push(['bad', t]), warn = (t) => out.push(['warn', t]);
    const { cpu, board, ram, gpu, case: cs, cooler, psu } = dr;
    if (cpu && board) (sockKey(cpu.sock) === sockKey(board.sock) ? ok : bad)(`Processor and motherboard: socket ${cpu.sock}${sockKey(cpu.sock) === sockKey(board.sock) ? '' : ' ≠ ' + board.sock}`);
    if (board && ram) (ram.ddr === board.ddr ? ok : bad)(`Memory type: the board takes ${board.ddr || '?'}, the kit is ${ram.ddr}`);
    if (board && ram && board.slots && ram.q > board.slots) bad(`The kit has ${ram.q} sticks, the board has ${board.slots} slots`);
    if (board && cs && cs.mb && cs.mb.length) (cs.mb.map(ffKey).includes(ffKey(board.ff)) ? ok : bad)(`${board.ff} board in the case: ${cs.mb.map(ffKey).includes(ffKey(board.ff)) ? 'fits' : 'does not fit'}`);
    if (gpu && cs && gpu.len && cs.gpuMax) (gpu.len <= cs.gpuMax ? ok : bad)(`Graphics card ${gpu.len} mm — the case takes up to ${cs.gpuMax} mm`);
    if (cooler && cs && !cooler.water && cooler.h && cs.coolMax) (cooler.h <= cs.coolMax ? ok : bad)(`Cooler ${cooler.h} mm tall — the case takes up to ${cs.coolMax} mm`);
    if (cooler && cpu && cooler.socks && cooler.socks.length) (cooler.socks.map(sockKey).includes(sockKey(cpu.sock)) ? ok : bad)(`Cooler mount for ${cpu.sock}`);
    if (cpu && !cooler && cpu.cooler !== true) warn('The processor comes without a cooler — pick one');
    if (psu && (cpu || gpu)) { const n = powerNeed(); (psu.w >= n * 1.25 ? ok : psu.w >= n ? warn : bad)(`Power: the parts use about ${n} W, the power supply gives ${psu.w} W${psu.w < n * 1.25 ? ' (aim for ' + Math.ceil(n * 1.3 / 50) * 50 + ' W)' : ''}`); }
    if (cpu && !gpu && (!cpu.igpu || /none/i.test(cpu.igpu))) bad('This processor has no graphics of its own — add a graphics card');
    if (!dr.storage) warn('Add a drive for Windows');
    return out;
  }
  function dreamModel() {
    const { gpu, board, ram, cooler, psu, cpu } = dr;
    const drv = ['storage', 'storage2'].map((k) => dr[k]).filter(Boolean).map((s) => ({ kind: s.nvme ? 'nvme' : s.type === 'HDD' ? 'hdd' : 'ssd', name: s.n, lines: [s.cap >= 1000 ? s.cap / 1000 + ' TB' : s.cap + ' GB', s.if] }));
    return {
      case: dr.case ? caseModel(dr.case) : { name: 'Pick a case', type: 'ATX Mid Tower', panel: 'Tempered Glass' },
      board: board ? { name: board.n, ff: board.ff, socket: board.sock, info: [board.chip, board.ddr, board.slots ? board.slots + ' memory slots' : ''].filter(Boolean).join(' · ') } : { name: 'Pick a motherboard', ff: 'ATX' },
      cpu: cpu ? { name: cpu.n, lines: [`${cpu.c} cores · ${cpu.t || ''} threads`, cpu.boost ? `Up to ${cpu.boost} GHz` : '', cpu.arch, cpu.tdp ? `${cpu.tdp} W` : ''] } : { name: 'Pick a processor' },
      cooler: cooler ? { name: cooler.n, aio: !!cooler.water, size: cooler.rad, h: cooler.h, lines: [cooler.water ? `${cooler.rad || ''} mm water cooler` : `${cooler.h || '?'} mm tall air cooler`, cooler.noise ? `From ${cooler.noise} dB` : ''] } : { name: 'Pick a cooler' },
      ram: ram ? { name: ram.n, count: ram.q || 2, slots: (board && board.slots) || 4, lines: [`${ram.cap} GB ${ram.ddr}`, ram.spd ? `${ram.spd} MT/s` : '', ram.cl ? `CL${ram.cl}` : ''] } : { count: 0 },
      gpu: gpu ? { name: gpu.n, length: gpu.len, slots: gpu.slots, lines: [gpu.chip, gpu.mem ? `${gpu.mem} GB ${gpu.mt || ''}` : '', gpu.tdp ? `${gpu.tdp} W` : '', gpu.len ? `${gpu.len} mm long` : ''] } : null,
      drives: drv,
      psu: psu ? { name: psu.n, lines: [`${psu.w} W`, psu.eff, psu.mod] } : { name: 'Pick a power supply' },
      fans: null, keepSide: false
    };
  }
  const total = () => SLOTS.reduce((a, [slot, kind]) => a + (dr[slot] ? D().price(kind, dr[slot]) || 0 : 0), 0);
  const priceLink = (name) => `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(name)}`;

  /* ---------- page HTML ---------- */
  function left() {
    return `<div class="planner hw">
      <div class="pl-head"><span class="chap-num">Chapter VIII</span><h2 class="chap-title small">Hardware</h2></div>
      <div class="seg hw-tabs"></div>
      <div class="hw-left"></div>
      <div class="hw-src"></div>
    </div>`;
  }
  function right() { return `<div class="planner hw"><div class="hw-right"></div></div>`; }

  function paint() { paintTabs(); paintLeft(); paintRight(); paintSrc(); }
  function paintTabs() {
    const t = L && L.querySelector('.hw-tabs'); if (!t) return;
    t.innerHTML = TABS.map(([k, n]) => `<button class="chip ${S.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('');
  }
  function paintSrc() {
    const el = L && L.querySelector('.hw-src'); if (!el) return;
    const m = S.meta, busy = loadingAny() || S.updating;
    const when = m && m.at ? new Date(m.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    const err = Object.values(S.err).find(Boolean) || (m && m.err) || '';
    const acts = !S.mine ? '' : S.tab === 'pc'
      ? `<button class="gold-btn sm hw-lock" data-which="pc">${S.pick.locked ? 'Unlock' : 'Lock PC'}</button><button class="chip hw-photo-up" title="2 to 5 pictures of your PC — the 3D model wears them">Upload pictures</button>`
      : S.tab === 'rig' ? `<button class="gold-btn sm hw-lock" data-which="rig">${S.pick.rigLocked ? 'Unlock' : 'Lock rig'}</button>` : '';
    el.innerHTML = `${acts ? `<span class="hw-acts">${acts}</span>` : ''}<span class="hw-srcinfo"><span>${busy ? (S.meta ? 'Reading the parts list…' : 'Downloading the parts database (once a month, ~16 MB)…') : when ? `Parts database from ${esc(when)}${m.stale ? ' (the monthly update failed — using the saved copy)' : ''}` : 'Parts database: not downloaded yet'}
      ${err ? `<b class="bad"> · ${esc(err)}</b>` : ''}</span>
      <span>Parts: <a href="https://github.com/buildcores/buildcores-open-db" target="_blank">BuildCores OpenDB</a> · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank">CC BY-NC-SA 4.0</a>
      <button class="chip hw-upd" ${busy ? 'disabled' : ''} title="Download the newest parts now">Update now</button></span></span>`;
  }

  function paintLeft() {
    const el = L && L.querySelector('.hw-left'); if (!el) return;
    const keep = document.activeElement && el.contains(document.activeElement) && document.activeElement.matches('input') ? document.activeElement.className : '';
    const pos = keep ? document.activeElement.selectionStart : 0;
    // keep where each list was scrolled to (redrawing would jump back to the top)
    const scrolls = [...el.querySelectorAll('.pane-body, .hw-opts')].map((x) => [x.closest('section') ? [...el.querySelectorAll('section')].indexOf(x.closest('section')) : -1, x.classList.contains('hw-opts'), x.scrollTop]);
    el.innerHTML = S.tab === 'pc' ? pcLeft() : S.tab === 'rig' ? rigLeft() : S.tab === 'up' ? upLeft() : dreamLeft();
    const secs = [...el.querySelectorAll('section')];
    for (const [si, opts, top] of scrolls) { const sec = secs[si]; const x = sec && sec.querySelector(opts ? '.hw-opts' : '.pane-body'); if (x && top) x.scrollTop = top; }
    if (keep) { const i = el.querySelector('input.' + keep.split(' ').join('.')); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch {} } }
  }
  function paintRight() {
    const el = R && R.querySelector('.hw-right'); if (!el) return;
    if (S.tab === 'pc') {
      if (!el.querySelector('.hw-3d[data-for="pc"]')) el.innerHTML = view3dPane('pc', 'My PC in 3D') + '<div class="hw-photoslot"></div>';
      el.querySelector('.hw-photoslot').innerHTML = photoStrip();
      paintCrop(el);
      if (!S.mine) { el.querySelector('.hw-3d').innerHTML = '<div class="hw-wait">Reading the parts in this PC…</div>'; return; }
      mount3d(el.querySelector('.hw-3d'), myModel(), 'pc');
    } else if (S.tab === 'up') {
      viewerFor = ''; el.innerHTML = upRight();
    } else if (S.tab === 'rig') {
      viewerFor = ''; el.innerHTML = rigRight();
      if (!S.screens) loadScreens();
    } else {
      if (!el.querySelector('.hw-3d[data-for="dream"]')) el.innerHTML = view3dPane('dream', 'In 3D') + '<section class="pane hw-sum"></section>';
      el.querySelector('.hw-sum').innerHTML = dreamSum();
      mount3d(el.querySelector('.hw-3d'), dreamModel(), 'dream');
    }
  }
  const view3dPane = (key, title) => `<section class="pane grow hw-3dpane">
      <div class="pane-head"><h3>${title}</h3><span class="hw-3dbtns"><button class="chip hw-side">Open side panel</button><button class="chip hw-spin">Spin</button><button class="chip hw-reset">Reset view</button></span></div>
      <div class="hw-3d" data-for="${key}"></div>
      <div class="hw-hint">Drag to turn · scroll to zoom · right-drag to move · point at a part for its name and specs</div>
    </section>`;

  /* ---- My PC ---- */
  function pcLeft() {
    const model = S.mine ? myModel() : null;
    const row = (id, k, n, sub) => `<li data-part="${esc(id)}"><span class="hw-k">${esc(k)}</span><span class="hw-n"><b>${esc(n)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></li>`;
    // parts you added sit with their own kind: a second drive under the drives, a sound card at the end
    let drv = myDisks().length;
    const added = (test) => S.pick.other.map((o, i) => [o, i]).filter(([o]) => test(o)).map(([o, i]) => addedRow(o, i, 'other', o.k === 'storage' ? 'drive-' + (drv++) : 'other-' + i)).join('');
    const same = (k) => added((o) => o.k === k);
    const parts = model ? [
      myPickRow('case', 'Case', 'Choose your case — the 3D view uses its real size'), same('case'),
      row('cpu', 'Processor', model.cpu.name, model.cpu.lines.filter(Boolean).slice(0, 2).join(' · ')), same('cpu'),
      row('gpu', 'Graphics card', model.gpu ? model.gpu.name : 'Built-in graphics', model.gpu ? model.gpu.lines.filter(Boolean)[0] : ''), same('gpu'),
      row('ram', 'Memory', model.ram.name, model.ram.lines.filter(Boolean).slice(0, 2).join(' · ')), same('ram'),
      row('board', 'Motherboard', model.board.name, model.board.ff + ' (guessed from the name)'), same('board'),
      ...myDisks().map((d, i) => row('drive-' + i, 'Drive', d.name, [gb(d.size), d.label].join(' · '))), same('storage'),
      myPickRow('psu', 'Power supply'), same('psu'), myPickRow('cooler', 'CPU cooler'), same('cooler'),
      ...FANS.map(([k, pos, label, def]) => myPickRow(k, label, 'Not reported to Windows — choose yours (or 120 mm)…', pos, def)), same('fan'),
      added((o) => !PC_KINDS.includes(o.k)),
      myPickRow('other', 'Add a part', '+ Add another part — sound card, network card, drive, memory…')
    ].join('') : '<li class="empty">Reading the parts…</li>';
    return `<section class="pane grow"><div class="pane-head"><h3>Parts in this PC</h3><span class="muted-s">${S.pick.locked ? 'locked' : 'from Windows + your picks'}</span></div>
        <div class="pane-body"><ul class="list hw-plist">${parts}</ul></div></section>`;
  }
  // a part you added yourself (in My PC: "other", in My rig: "gear")
  function addedRow(o, i, list, part) {
    const lk = list === 'gear' ? S.pick.rigLocked : S.pick.locked;
    return `<li data-part="${esc(part)}" class="hw-myrow"><span class="hw-k">${esc(KIND_NAME[o.k] || o.t || 'Other')}</span>
      <span class="hw-n"><b>${esc(o.n)}</b><small>${esc(o.free ? 'Added by you' : specShort(o.k, o))}</small></span>
      ${lk ? '' : `<button class="del show hw-ox" data-list="${list}" data-i="${i}" title="Remove">×</button>`}</li>`;
  }
  /* ---- My rig: the desk around the PC ---- */
  function rigLeft() {
    const m = S.mine, g = m ? myGpu() : null, ram = m ? myRam() : null;
    const pcRow = m ? `<li data-tab="pc" class="hw-myrow hw-pcrow" title="Open My PC"><span class="hw-k">Computer</span>
        <span class="hw-n"><b>${esc(myCpu().name || 'This PC')}</b><small>${esc([g ? g.name : 'built-in graphics', ram.gb ? ram.gb + ' GB memory' : ''].filter(Boolean).join(' · '))}</small></span><span class="chip">My PC ›</span></li>` : '<li class="empty">Reading…</li>';
    const rows = [
      pcRow, m ? perRows() : '',
      myPickRow('keyboard', 'Keyboard', 'Choose your keyboard…'), myPickRow('mouse', 'Mouse', 'Choose your mouse…'),
      myPickRow('desk', 'Desk', 'Choose your desk — gaming, office, L-shaped, standing…'), myPickRow('chair', 'Chair', 'Choose your chair — gaming, office, ergonomic, recliner…'),
      myPickRow('headset', 'Headset', 'Choose your headset…'), myPickRow('speaker', 'Speakers', 'Choose your speakers…'), myPickRow('webcam', 'Webcam', 'Choose your webcam…'),
      S.pick.gear.map((o, i) => addedRow(o, i, 'gear', 'gear-' + i)).join(''),
      myPickRow('gear', 'Add more', '+ Add more — microphone, mouse pad, lights, console…')
    ].join('');
    return `<section class="pane grow"><div class="pane-head"><h3>My rig</h3><span class="muted-s">${S.pick.rigLocked ? 'locked' : 'everything at your desk'}</span></div>
        <div class="pane-body"><ul class="list hw-plist">${rows}</ul></div></section>`;
  }
  const RIG_ONE = [['keyboard', 'Keyboard'], ['mouse', 'Mouse'], ['desk', 'Desk'], ['chair', 'Chair'], ['headset', 'Headset'], ['speaker', 'Speakers'], ['webcam', 'Webcam']];
  function rigItems() {
    const out = [];
    S.pick.monitors.forEach((x, i) => { if (x && !x.none) out.push([`Monitor ${i + 1}`, 'monitor', x]); });
    RIG_ONE.forEach(([id, label]) => { if (S.pick[id]) out.push([label, pickKind(id), S.pick[id]]); });
    S.pick.gear.forEach((o) => out.push([KIND_NAME[o.k] || o.t || 'Other', o.k === 'free' ? 'other' : o.k, o]));
    return out;
  }
  function rigRight() {
    const it = rigItems(), d = D(), sum = it.reduce((a, [, k, p]) => a + (d.price(k, p) || 0), 0);
    const checks = S.lastChecks = rigChecks();
    return `<section class="pane grow hw-desk"><div class="pane-head"><h3>Your desk</h3><span class="muted-s">drawn to scale · point at anything</span></div>
      <div class="hw-deskview">${rigSvg()}</div>
      <div class="pane-body hw-deskbody">
        <ul class="hw-checks hw-rchecks">${checks.map(([k, t, a], i) => `<li class="${k}"><i>${k === 'ok' ? '✓' : k === 'warn' ? '!' : '•'}</i><span>${esc(t)}${a && window.hawkzy ? ` <button class="chip hw-fix" data-i="${i}">${esc(a.txt)}</button>` : ''}</span></li>`).join('')}</ul>
        ${S.fixMsg ? `<div class="hw-fixmsg">${esc(S.fixMsg)}${S.fixKeep ? ' <button class="gold-btn sm hw-keep">Keep</button><button class="chip hw-undo">Undo</button>' : ''}</div>` : ''}
        <div class="hw-rfoot"><span>${it.length ? `Your rig is worth about <b>${money(sum)}</b> new` : 'Choose your gear on the left'}</span>
          ${it.length ? `<span class="seg"><button class="chip hw-rcopy">Copy the list</button>${[['chatgpt', 'ChatGPT'], ['claude', 'Claude'], ['copilot', 'Copilot'], ['grok', 'Grok']].map(([k, nm]) => `<button class="chip hw-rai" data-ai="${k}" title="Ask ${nm} how to make your rig better">Ask ${nm}</button>`).join('')}</span>` : ''}</div>
      </div></section>`;
  }
  /* your screens as Windows' display settings see them (what they can do, and what they run at now) */
  async function loadScreens() {
    const ws = window.hawkzy && window.hawkzy.winset;
    S.screens = [];
    if (!ws) return;
    try { const r = await ws.read('display'); S.screens = (r && r.screens) || []; } catch {}
    if (S.tab === 'rig') paintRight();
  }
  function winScreen(s) {
    const l = S.screens || [], nm = String((s.w && s.w.name) || '').toLowerCase();
    return (nm && l.find((x) => String(x.name || '').toLowerCase() === nm))
      || (s.w && s.w.mode && l.find((x) => x.w === s.w.mode.w && x.h === s.w.mode.h && !!x.primary === !!s.w.mode.primary)) || null;
  }
  // every screen: from the parts database when you chose (or the book matched) its model, else what Windows says
  function rigScreens() {
    const seen = (S.mine && S.mine.monitors) || [];
    const n = Math.max(seen.length, S.pick.monitors.length), out = [];
    for (let i = 0; i < n; i++) {
      const p = getPick('monitor:' + i), w = seen[i];
      if (!p && !w) continue;
      const res = (p && p.res && p.res.length === 2) ? p.res : (w && w.mode ? [w.mode.w, w.mode.h] : [2560, 1440]);
      const inch = (p && p.in) || 27, diag = Math.hypot(res[0], res[1]);
      out.push({ i, name: p ? p.n : (w && w.name) || 'Monitor', inch, res, maxHz: p && p.hz, w, cmW: inch * 2.54 * res[0] / diag, cmH: inch * 2.54 * res[1] / diag,
        ppi: diag / inch, curved: /curved/i.test((p && p.n) || ''), guess: !(p && p.in), primary: !!(w && w.mode && w.mode.primary) });
    }
    return out;
  }
  const DESK_W = { 'L-shaped': 160, Standing: 140, Gaming: 140, Office: 120 };
  function deskSize(d) {
    if (!d) return { w: 140, type: '', guess: true };
    const sub = subOf(d) || '', n = String(d.n || '');
    let w = 0, m = /(\d{2,3}(?:\.\d)?)\s*cm\b/i.exec(n);
    if (m) w = +m[1];
    else if ((m = /\b(\d{2})(?:\.\d)?\s*(?:[x×]|\uFFFD)\s*\d{2}(?:\.\d)?\s*(?:in\b|")/i.exec(n) || /\b(\d{2,3})\s*(?:"|″|-?inch|in\b)/i.exec(n))) w = Math.round(+m[1] * 2.54);
    if (w < 60 || w > 320) w = 0;
    return { w: w || DESK_W[sub] || 140, type: sub, guess: !w };
  }
  function rigChecks() {
    const out = [], sc = rigScreens(), ds = deskSize(S.pick.desk);
    for (const s of sc) {
      const ws = winScreen(s), label = sc.length > 1 ? `Monitor ${s.i + 1}` : 'Your monitor';
      if (ws && ws.modes && ws.modes.length) {
        const best = ws.modes[0], atRes = (ws.modes.find((m) => m[0] === ws.w && m[1] === ws.h) || [0, 0, []])[2] || [];
        const top = Math.max(0, ...atRes);
        if (best[0] * best[1] > ws.w * ws.h) out.push(['warn', `${label} shows ${ws.w}×${ws.h}, but it is a ${best[0]}×${best[1]} screen — text and games look softer than they should`, { act: 'res', gdi: ws.gdi, v: `${best[0]}x${best[1]}`, txt: `Use ${best[0]}×${best[1]}` }]);
        else if (top > ws.hz + 1) out.push(['warn', `${label} runs at ${ws.hz} Hz, but it can do ${top} Hz — the mouse and games move smoother at ${top}`, { act: 'hz', gdi: ws.gdi, v: String(top), txt: `Set to ${top} Hz` }]);
        else out.push(['ok', `${label} runs at ${ws.w}×${ws.h}, ${ws.hz} Hz — the best it offers`]);
      } else if (s.w && s.w.mode && s.maxHz && s.w.mode.hz + 1 < s.maxHz) out.push(['warn', `${label} runs at ${s.w.mode.hz} Hz, but it is a ${s.maxHz} Hz screen — change it in Windows' display settings`]);
      const far = Math.max(3438 / s.ppi * 2.54, (s.cmW / 2) / Math.tan(25 * Math.PI / 180));
      out.push(['tip', `${label}: ${Math.round(s.ppi)} pixels per inch — sit about ${Math.round(far / 5) * 5} cm away${s.guess ? ' (size guessed — choose its model on the left)' : ''}`]);
    }
    if (sc.length) {
      const px = sc.reduce((a, s) => a + s.res[0] * s.res[1], 0);
      out.push(['tip', `${(px / 1e6).toFixed(1)} million pixels in all — ${(px / 2073600).toFixed(1)}× one Full HD screen`]);
      const wide = sc.reduce((a, s) => a + s.cmW, 0) + 3 * (sc.length - 1) + (S.pick.speaker ? 28 : 0);
      const fits = wide <= ds.w - 10;
      out.push([fits ? 'ok' : 'warn', `The screens${S.pick.speaker ? ' and speakers' : ''} take ${Math.round(wide)} cm of the ${ds.w} cm desk${ds.guess ? ' (its width guessed from the type)' : ''}${fits ? '' : ' — tight: a monitor arm or a wider desk helps'}`]);
    }
    const TIPS = { Recliner: 'Recliners lean back — raise the screens a little and pull the keyboard onto a lap tray, so your neck stays straight',
      Gaming: 'Gaming chair: use the lower-back cushion and set the height so your elbows rest at desk level',
      Ergonomic: 'Set the seat so your feet are flat and your eyes are level with the top of the screen', Office: 'Set the seat so your feet are flat and your eyes are level with the top of the screen' };
    const ch = S.pick.chair ? subOf(S.pick.chair) : '';
    if (TIPS[ch]) out.push(['tip', TIPS[ch]]);
    if (ds.type === 'Standing') out.push(['tip', 'Standing desk: switch between sitting and standing every 30–60 minutes, keyboard at elbow height']);
    return out;
  }
  /* the desk from the front, in centimetres: screens at their real size, your gear, the chair you sit on */
  function rigSvg() {
    const ds = deskSize(S.pick.desk), dw = ds.w, top = 75, isL = ds.type === 'L-shaped', stand = ds.type === 'Standing';
    let sc = rigScreens();
    const pri = sc.find((x) => x.primary) || sc[0], rest = sc.filter((x) => x !== pri);
    if (pri) { rest.splice(Math.floor(rest.length / 2), 0, pri); sc = rest; }
    const gap = 3, total = sc.reduce((a, x) => a + x.cmW, 0) + gap * Math.max(0, sc.length - 1);
    const maxH = Math.max(40, ...sc.map((x) => x.cmH));
    const cs = S.pick.case, dim = cs && Array.isArray(cs.dim) ? cs.dim.map(Number).filter(Boolean).sort((a, b) => b - a) : null;
    const th = dim ? dim[0] / 10 : 47, tw = dim ? dim[2] / 10 : 23;
    const towerX = dw + (isL ? 26 : 10);
    const W = Math.max(towerX + tw + 12, dw + 30), H = top + 13 + maxH + 18, B = 16;
    const Y = (y) => (H - y).toFixed(1);
    const out = [], labels = [];
    const t = (s) => `<title>${esc(s)}</title>`;
    const rect = (x, y, w, h, cls, rx, title) => `<rect x="${x.toFixed(1)}" y="${Y(y + h)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx || 0}" class="${cls}">${title ? t(title) : ''}</rect>`;
    const has = (id) => !!S.pick[id];
    // floor and the desk
    out.push(`<line x1="-14" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" class="dk-floor"/>`);
    const deskName = S.pick.desk ? S.pick.desk.n : 'Your desk — choose it on the left';
    if (isL) out.push(`<polygon class="dk-desk dk-ret" points="${dw - 64},${Y(top)} ${dw},${Y(top)} ${dw + 20},${Y(top - 7)} ${dw - 44},${Y(top - 7)}">${t(deskName + ' (the return of the L)')}</polygon>`, rect(dw + 16, 0, 4, top - 7, 'dk-leg'));
    out.push(rect(0, top - 3, dw, 3, 'dk-desk' + (S.pick.desk ? '' : ' ghost'), 1, deskName));
    if (stand) out.push(rect(8, 0, 6, top - 3, 'dk-leg'), rect(dw - 14, 0, 6, top - 3, 'dk-leg'), rect(2, 0, 18, 2, 'dk-leg'), rect(dw - 20, 0, 18, 2, 'dk-leg'), rect(9, 28, 4, 1, 'dk-glow'), rect(dw - 13, 28, 4, 1, 'dk-glow'));
    else out.push(rect(3, 0, 4, top - 3, 'dk-leg'), rect(dw - 7, 0, 4, top - 3, 'dk-leg'));
    // the PC beside the desk
    const pcName = (cs && cs.n) || 'Your PC';
    out.push(rect(towerX, 1, tw, th, 'dk-tower', 1.5, pcName), rect(towerX + tw - 3, 6, 1.2, th - 10, 'dk-glow'), rect(towerX + 3, th - 4, 4, 1.2, 'dk-glow'));
    // speakers either side of the screens
    let x = dw / 2 - total / 2;
    if (has('speaker')) [x - 16, x + total + 4].forEach((sx) => out.push(rect(sx, top, 12, 19, 'dk-gear', 1.5, S.pick.speaker.n), `<circle cx="${(sx + 6).toFixed(1)}" cy="${Y(top + 6)}" r="3.6" class="dk-cone"/><circle cx="${(sx + 6).toFixed(1)}" cy="${Y(top + 14)}" r="1.8" class="dk-cone"/>`));
    // the screens: real width and height from their size and shape
    for (const s of sc) {
      const sy = top + 13, w = s.cmW, h = s.cmH;
      out.push(rect(x + w / 2 - 2, top, 4, 13, 'dk-stand'), rect(x + w / 2 - 11, top, 22, 1.4, 'dk-stand', 0.7));
      const tip = `${s.name}\n${s.inch}″ · ${s.res.join('×')}${s.maxHz ? ' · ' + s.maxHz + ' Hz' : ''}${s.w && s.w.mode ? `\nNow ${s.w.mode.w}×${s.w.mode.h} at ${s.w.mode.hz} Hz` : ''}`;
      if (s.curved) out.push(`<path class="dk-screen" d="M${x.toFixed(1)},${Y(sy + h)} Q${(x + w / 2).toFixed(1)},${Y(sy + h - 2.2)} ${(x + w).toFixed(1)},${Y(sy + h)} L${(x + w).toFixed(1)},${Y(sy)} Q${(x + w / 2).toFixed(1)},${Y(sy + 2.2)} ${x.toFixed(1)},${Y(sy)} Z">${t(tip)}</path>`);
      else out.push(rect(x, sy, w, h, 'dk-screen', 1.2, tip));
      const short = s.name.replace(/\s*\d{2}(\.\d)?["″].*$/, '').split(/\s+/).slice(0, 3).join(' ');
      labels.push(`<text x="${(x + w / 2).toFixed(1)}" y="${Y(sy + h - 5)}" class="dk-t1">${esc(short)}</text><text x="${(x + w / 2).toFixed(1)}" y="${Y(sy + h - 9)}" class="dk-t2">${s.inch}″ · ${s.res.join('×')}${s.maxHz ? ' · ' + s.maxHz + ' Hz' : ''}</text>`);
      if (s === pri && has('webcam')) out.push(rect(x + w / 2 - 4.5, sy + h, 9, 3, 'dk-gear', 1.2, S.pick.webcam.n), `<circle cx="${(x + w / 2).toFixed(1)}" cy="${Y(sy + h + 1.5)}" r="1" class="dk-lens"/>`);
      x += w + gap;
    }
    if (!sc.length) out.push(rect(dw / 2 - 30, top + 13, 60, 34, 'dk-screen ghost', 1.2, 'Your monitor'));
    // keyboard and mouse at the front edge
    const kb = S.pick.keyboard, kbW = !kb ? 44 : /60%|\b60\b|compact|mini/i.test(kb.size || kb.n) ? 30 : /65|75/.test(kb.size || '') ? 33 : /tkl|tenkeyless|80/i.test(kb.size || kb.n) ? 36 : 44;
    const kx = dw / 2 - kbW / 2 - 5;
    const pad = S.pick.gear.find((o) => o.t === 'Mouse pad');
    if (pad) out.push(rect(kx - 4, top, Math.min(dw - kx, kbW + 24), 0.6, 'dk-pad', 0.3, pad.n));
    out.push(rect(kx, top, kbW, 2.6, 'dk-gear' + (kb ? '' : ' ghost'), 0.8, kb ? kb.n : 'Keyboard — choose it on the left'));
    out.push(`<ellipse cx="${(kx + kbW + 9).toFixed(1)}" cy="${Y(top + 1.8)}" rx="3.4" ry="1.8" class="dk-gear${S.pick.mouse ? '' : ' ghost'}">${t(S.pick.mouse ? S.pick.mouse.n : 'Mouse — choose it on the left')}</ellipse>`);
    // a headset on a hook at the side of the desk
    if (has('headset')) out.push(`<g class="dk-gear dk-hs">${t(S.pick.headset.n)}<path d="M-4,${Y(top - 8)} A7,8 0 0 1 10,${Y(top - 8)}" class="dk-band"/><rect x="-6" y="${Y(top - 6)}" width="5" height="8" rx="2"/><rect x="7" y="${Y(top - 6)}" width="5" height="8" rx="2"/></g>`);
    // the chair, in front of it all
    const chair = S.pick.chair, ct = chair ? subOf(chair) : 'Gaming', cx = dw / 2, cls = 'dk-chair' + (chair ? '' : ' ghost'), ctitle = chair ? chair.n : 'Chair — choose it on the left';
    const base = `<line x1="${cx - 26}" x2="${cx + 26}" y1="${Y(3)}" y2="${Y(3)}" class="dk-base"/><rect x="${cx - 2.5}" y="${Y(42)}" width="5" height="39" class="dk-base"/>`;
    if (ct === 'Recliner') out.push(`<g class="${cls}">${t(ctitle)}<rect x="${cx - 36}" y="${Y(112)}" width="72" height="72" rx="14"/><rect x="${cx - 40}" y="${Y(60)}" width="16" height="38" rx="6"/><rect x="${cx + 24}" y="${Y(60)}" width="16" height="38" rx="6"/><rect x="${cx - 26}" y="${Y(48)}" width="52" height="26" rx="6"/><rect x="${cx - 32}" y="${Y(22)}" width="6" height="20"/><rect x="${cx + 26}" y="${Y(22)}" width="6" height="20"/></g>`);
    else if (ct === 'Gaming') out.push(`<g class="${cls}">${t(ctitle)}${base}<path d="M${cx - 24},${Y(52)} L${cx - 27},${Y(108)} Q${cx - 26},${Y(132)} ${cx - 12},${Y(134)} L${cx + 12},${Y(134)} Q${cx + 26},${Y(132)} ${cx + 27},${Y(108)} L${cx + 24},${Y(52)} Z"/><rect x="${cx - 10}" y="${Y(126)}" width="20" height="7" rx="3" class="dk-pillow"/><rect x="${cx - 28}" y="${Y(53)}" width="56" height="10" rx="4"/><rect x="${cx - 33}" y="${Y(66)}" width="7" height="14" rx="2"/><rect x="${cx + 26}" y="${Y(66)}" width="7" height="14" rx="2"/></g>`);
    else out.push(`<g class="${cls}">${t(ctitle)}${base}<rect x="${cx - 22}" y="${Y(112)}" width="44" height="54" rx="12" class="${ct === 'Office' ? '' : 'dk-mesh'}"/><rect x="${cx - 26}" y="${Y(53)}" width="52" height="9" rx="4"/><rect x="${cx - 31}" y="${Y(66)}" width="6" height="13" rx="2"/><rect x="${cx + 25}" y="${Y(66)}" width="6" height="13" rx="2"/></g>`);
    out.push(...labels);       // the screens' names stay readable over the chair
    // measures
    out.push(`<line x1="0" x2="${dw}" y1="${Y(-8)}" y2="${Y(-8)}" class="dk-dim"/><line x1="0" x2="0" y1="${Y(-5)}" y2="${Y(-11)}" class="dk-dim"/><line x1="${dw}" x2="${dw}" y1="${Y(-5)}" y2="${Y(-11)}" class="dk-dim"/>
      <text x="${dw / 2}" y="${Y(-13.5)}" class="dk-t3">${ds.type ? ds.type.toLowerCase() + ' desk · ' : 'desk · '}${dw} cm${ds.guess ? ' (guessed)' : ''}${sc.length ? ` · screens ${Math.round(total)} cm` : ''}</text>`);
    return `<svg class="dk" viewBox="-18 0 ${(W + 18).toFixed(0)} ${(H + B).toFixed(0)}" preserveAspectRatio="xMidYMid meet">
      <defs><linearGradient id="dkScr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a1640"/><stop offset=".55" stop-color="#0d0a14"/><stop offset="1" stop-color="#1b1208"/></linearGradient>
      <pattern id="dkMesh" width="2.4" height="2.4" patternUnits="userSpaceOnUse"><path d="M0,0 L2.4,2.4 M2.4,0 L0,2.4" class="dk-meshp"/></pattern></defs>
      <g transform="translate(0 ${B / 2})">${out.join('')}</g></svg>`;
  }
  const rigText = () => {
    const c = myCpu(), g = myGpu();
    return [`Computer: ${c.name || 'PC'}${g ? ', ' + g.name : ''}`, ...rigItems().map(([label, k, p]) => { const pr = D().price(k, p); return `${label}: ${p.n}${pr ? ` (≈ ${money(pr)})` : ''}`; })].join('\n');
  };
  // screens Windows sees (with their exact model when the database has it), plus any you add
  function perRows() {
    const seen = (S.mine && S.mine.monitors) || [];
    const n = Math.max(seen.length, S.pick.monitors.length);
    const out = [];
    for (let i = 0; i < n; i++) {
      const w = seen[i], key = 'monitor:' + i;
      if (S.pick.monitors[i] == null && w && S.parts.monitor) { const hit = matchMonitor(w.name); if (hit) S.pick.monitors[i] = { ...hit, auto: true }; }
      const mode = w && w.mode ? `${w.mode.w}×${w.mode.h} at ${w.mode.hz} Hz now${w.mode.primary ? ' · main screen' : ''}` : '';
      const label = n > 1 ? `Monitor ${i + 1}` : 'Monitor';
      if (locked() && !getPick(key)) { if (w) out.push(`<li class="hw-myrow"><span class="hw-k">${label}</span><span class="hw-n"><b>${esc(w.name)}</b><small>${esc(mode)}</small></span></li>`); continue; }
      out.push(myPickRow(key, label, w ? `${w.name} — choose the exact model…` : 'Choose a monitor…', null, null, mode ? mode + ' (from Windows)' : '', !w));
    }
    out.push(myPickRow('monitor:' + n, n ? 'Add monitor' : 'Monitor', '+ Add a monitor…'));
    return out.join('');
  }
  // Windows gives a screen's model code ("LC34G55T"): find it in the database names
  function matchMonitor(name) {
    const code = String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (code.length < 5 || /^screen\d/.test(code)) return null;
    // Samsung adds an L in front ("LC34G55T" is sold as "C34G55T"); an x in the code stands for any letter or number
    const res = [code, code.replace(/^l(?=[a-z]\d)/, '')].map((c) => new RegExp(c.replace(/x/g, '[a-z0-9]')));
    for (const re of res) { const hit = (S.parts.monitor || []).find((m) => re.test(m._l.replace(/[^a-z0-9]/g, ''))); if (hit) return hit; }
    return null;
  }

  // a part Windows can't see: a button that opens a searchable list from the parts database
  function myPickRow(id, label, empty, fanPos, fanDef, extra, removable) {
    const kind = pickKind(id), p = getPick(id), lk = locked(), open = S.my === id && !lk, sock = myCpu().sock;
    const qn = fanPos ? (S.pick.fanQ[fanPos] != null ? S.pick.fanQ[fanPos] : fanDef) : 0;
    const part = id.startsWith('fan') ? 'fans' : id.startsWith('monitor') || id === 'other' || id === 'gear' || RIG_PICK[id] ? '' : id;
    const sub = [p ? specShort(kind, p) : '', extra, p && p.auto ? 'matched from Windows' : ''].filter(Boolean).join(' · ');
    // locked: a plain row like the parts Windows reports, and nothing to search
    if (lk) {
      if (fanPos && !qn) return '';
      const name = p ? (fanPos ? `${qn}× ` : '') + p.n : fanPos ? `${qn}× case fan${qn === 1 ? '' : 's'}` : '';
      if (!name) return '';
      const small = p ? sub : 'size not chosen';
      return `<li ${part ? `data-part="${part}"` : ''} class="hw-myrow"><span class="hw-k">${esc(label)}</span><span class="hw-n"><b>${esc(name)}</b>${small ? `<small>${esc(small)}</small>` : ''}</span></li>`;
    }
    let list = '';
    if (open) {
      const words = S.myQ.trim().toLowerCase().split(/\s+/).filter(Boolean);
      if (kind === 'other' || kind === 'gear') {
        // My PC: parts that go inside; My rig: things at the desk — plus what you type as it is
        const kinds = kind === 'other' ? PC_KINDS : GEAR_KINDS, types = kind === 'other' ? PC_TYPES : GEAR_TYPES;
        const got = ['other', ...kinds].filter((k) => S.parts[k]);
        const l = [];
        if (words.length) for (const k of ['other', ...kinds]) { for (const x of S.parts[k] || []) { if ((k !== 'other' || types.includes(x.t)) && words.every((w) => x._l.includes(w))) { l.push([k, x]); if (l.length >= 80) break; } } if (l.length >= 80) break; }
        list = `<div class="hw-combo my"><input class="hw-myq" type="search" placeholder="Search ${HINT[kind]}" value="${esc(S.myQ)}" spellcheck="false">
          <ul class="list hw-opts">${words.length ? `<li data-myfree="1"><b>Add “${esc(S.myQ.trim())}”</b><small>as you typed it</small></li>` : ''}${l.map(([k, x]) => `<li data-myother="${k}:${S.parts[k].indexOf(x)}"><b>${esc(x.n)}</b><small>${esc(k === 'other' ? x.t : KIND_NAME[k] + ' · ' + specLine(k, x))}</small></li>`).join('')
            || `<li class="empty">${got.length < kinds.length + 1 ? 'Getting the lists…' : words.length ? 'Nothing in the lists — add it as you typed it' : 'Type to search'}</li>`}</ul></div>`;
      } else {
        const bk = kind.split(':')[0], all = S.parts[bk];
        if (!all) list = `<div class="hw-combo my"><small>${S.err[bk] ? esc(S.err[bk]) : 'Getting the list…'}</small></div>`;
        else {
          const l = typedItems(kind, words, S.sub, (x) => kind !== 'cooler' || !sock || !x.socks || !x.socks.length || x.socks.map(sockKey).includes(sockKey(sock)));
          list = `<div class="hw-combo my">${subChips(kind.split(':')[1])}<input class="hw-myq" type="search" placeholder="Search ${HINT[kind] || kind} (${l.length.toLocaleString('en-US')})" value="${esc(S.myQ)}" spellcheck="false">
            <ul class="list hw-opts">${l.slice(0, 80).map(([ref, x]) => `<li data-mypick="${ref}"><b>${esc(x.n)}</b><small>${esc(specShort(kind, x))}</small></li>`).join('') || '<li class="empty">Nothing matches</li>'}</ul></div>`;
        }
      }
    }
    const count = fanPos ? `<select class="hw-fanq" data-pos="${fanPos}" title="How many">${[0, 1, 2, 3, 4].map((n) => `<option value="${n}" ${qn === n ? 'selected' : ''}>${n}×</option>`).join('')}</select>` : '';
    return `<li ${part ? `data-part="${part}"` : ''} class="hw-myrow"><span class="hw-k">${esc(label)}</span>
      <button class="hw-pick hw-mypick" data-k="${id}">${p ? `<b>${esc(p.n)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}` : `<span class="muted-s">${esc(empty || 'Not reported to Windows — choose yours…')}</span>${extra ? `<small>${esc(extra)}</small>` : ''}`}</button>
      ${count}${p || removable ? `<button class="del show hw-myx" data-k="${id}" title="${p && !removable ? 'Forget' : 'Remove'}">×</button>` : ''}</li>${open ? `<li class="hw-comborow">${list}</li>` : ''}`;
  }

  /* ---- pictures of your PC: the 3D model wears them; an AI can tell which parts they show ---- */
  const SIDES = [['front', 'Front'], ['glass', 'Glass side'], ['top', 'Top'], ['back', 'Back'], ['other', 'Other side']];
  const sideName = (k) => (SIDES.find(([x]) => x === k) || [, 'Picture'])[1];
  const pdb = () => new Promise((ok, no) => { const r = indexedDB.open('twb-hw', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function photosLoad() {
    try { const db = await pdb(); S.photos = await new Promise((ok) => { const q = db.transaction('photos').objectStore('photos').get('pc'); q.onsuccess = () => ok(Array.isArray(q.result) ? q.result : []); q.onerror = () => ok([]); }); db.close(); }
    catch { S.photos = []; }
  }
  async function photosSave() {
    try { const db = await pdb(); await new Promise((ok) => { const t = db.transaction('photos', 'readwrite'); t.objectStore('photos').put(S.photos, 'pc'); t.oncomplete = ok; t.onerror = ok; }); db.close(); } catch {}
  }
  const imgOf = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('not a picture')); i.src = src; });
  // a phone picture is big: keep 1600 px on the long side
  async function shrink(file, max) {
    const url = URL.createObjectURL(file);
    try {
      const i = await imgOf(url), k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.88);
    } catch { return null; } finally { URL.revokeObjectURL(url); }
  }
  // the unit square → the four corners you placed (a perspective map), so a picture taken at an angle comes out straight
  function quadMap(p) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p;
    const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
    let g = 0, h = 0;
    if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) { const den = dx1 * dy2 - dx2 * dy1 || 1e-9; g = (sx * dy2 - dx2 * sy) / den; h = (dx1 * sy - sx * dy1) / den; }
    const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
    return (u, v) => { const w = g * u + h * v + 1; return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w]; };
  }
  async function rectify(p) {
    const i = await imgOf(p.src), w = i.naturalWidth, h = i.naturalHeight;
    const sc = document.createElement('canvas'); sc.width = w; sc.height = h;
    const sx = sc.getContext('2d', { willReadFrequently: true }); sx.drawImage(i, 0, 0);
    const sd = sx.getImageData(0, 0, w, h).data;
    const N = 1024, oc = document.createElement('canvas'); oc.width = oc.height = N;
    const ox = oc.getContext('2d'), od = ox.createImageData(N, N), o = od.data;
    const map = quadMap(p.c.map(([x, y]) => [x * (w - 1), y * (h - 1)]));
    for (let y = 0; y < N; y++) {
      const v = (y + 0.5) / N;
      for (let x = 0; x < N; x++) {
        const u = (x + 0.5) / N, [fx, fy] = map(p.mirror ? 1 - u : u, v);
        const x0 = Math.max(0, Math.min(w - 2, Math.floor(fx))), y0 = Math.max(0, Math.min(h - 2, Math.floor(fy)));
        const ax = Math.min(1, Math.max(0, fx - x0)), ay = Math.min(1, Math.max(0, fy - y0));
        const a = (y0 * w + x0) * 4, b = a + 4, c = a + w * 4, dd = c + 4, k = (y * N + x) * 4;
        o[k] = (sd[a] * (1 - ax) + sd[b] * ax) * (1 - ay) + (sd[c] * (1 - ax) + sd[dd] * ax) * ay;
        o[k + 1] = (sd[a + 1] * (1 - ax) + sd[b + 1] * ax) * (1 - ay) + (sd[c + 1] * (1 - ax) + sd[dd + 1] * ax) * ay;
        o[k + 2] = (sd[a + 2] * (1 - ax) + sd[b + 2] * ax) * (1 - ay) + (sd[c + 2] * (1 - ax) + sd[dd + 2] * ax) * ay;
        o[k + 3] = 255;
      }
    }
    ox.putImageData(od, 0, 0);
    return oc.toDataURL('image/jpeg', 0.86);
  }
  function pickPhotos() {
    S.photos = S.photos || [];
    const have = S.photos.length;
    if (have >= 5) { S.photoMsg = 'You have 5 pictures — remove one before adding another.'; return paintRight(); }
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/jpeg,image/png,image/webp,image/bmp'; inp.multiple = true;
    inp.onchange = async () => {
      const files = [...inp.files].slice(0, 5 - have);
      if (!files.length) return;
      S.photoMsg = 'Reading the pictures…'; paintRight();
      const used = new Set(S.photos.map((x) => x.side));
      let added = 0;
      for (const f of files) {
        const src = await shrink(f, 1600); if (!src) continue;
        const side = (SIDES.find(([k]) => !used.has(k)) || SIDES[0])[0]; used.add(side);
        const p = { id: Date.now() + '-' + added, side, src, c: [[0.12, 0.1], [0.88, 0.1], [0.88, 0.9], [0.12, 0.9]], mirror: false };
        p.tex = await rectify(p);
        S.photos.push(p); added++;
      }
      S.photoMsg = !added ? 'Those files could not be read as pictures.' : S.photos.length < 2 ? 'Tip: 2 to 5 pictures work best — the front, the glass side and the top.' : '';
      await photosSave();
      S.photoOn = true; save('twb-hw-photoon', true);
      S.crop = added ? S.photos.length - added : null;
      paintRight();
    };
    inp.click();
  }
  function photoStrip() {
    const ph = S.photos || [];
    if (!ph.length && !S.photoMsg) return '';
    return `<section class="pane hw-photos"><div class="pane-head"><h3>Pictures of your PC</h3>${ph.length ? `<button class="chip hw-photo-on ${S.photoOn ? 'on' : ''}" title="Show your pictures on the 3D model, or the plain model">${S.photoOn ? 'On the model' : 'Not on the model'}</button>` : ''}</div>
      <div class="pane-body">
      ${ph.length ? `<div class="hw-thumbs">${ph.map((p, i) => `<div class="hw-thumb"><img src="${p.tex}" alt="" class="hw-pcrop" data-i="${i}" title="Place its corners again">
        <span><select class="hw-pside" data-i="${i}">${SIDES.map(([k, n]) => `<option value="${k}" ${p.side === k ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="del show hw-pdel" data-i="${i}" title="Remove this picture">×</button></span></div>`).join('')}</div>
        <div class="hw-aiask"><span class="muted-s">Which case, cooler, fans and power supply are these? Ask</span>${[['chatgpt', 'ChatGPT'], ['claude', 'Claude'], ['copilot', 'Copilot'], ['grok', 'Grok']].map(([k, n]) => `<button class="chip hw-pai" data-ai="${k}">${n}</button>`).join('')}</div>` : ''}
      ${S.aiFill && ph.length ? `<div class="hw-aifill"><small class="muted-s">Your pictures were copied as one image — press <b>Ctrl+V</b> in the AI's chat to add them, and send. Then copy its answer, paste it here, and the book fills in your parts:</small>
        <textarea class="hw-aians" rows="3" spellcheck="false" placeholder="Case: …&#10;CPU cooler: …&#10;Front fans: 3 × …">${esc(S.aiAns)}</textarea>
        <span class="hw-aibtns"><button class="gold-btn sm hw-aido">Fill in my parts</button><button class="chip hw-aino">Close</button></span></div>` : ''}
      ${S.photoMsg ? `<small class="hw-pmsg">${esc(S.photoMsg)}</small>` : ''}</div></section>`;
  }
  // placing the corners: the picture with four gold handles over the right page
  function paintCrop(el) {
    const old = el.querySelector('.hw-crop'); if (old) old.remove();
    const p = S.crop != null && S.photos && S.photos[S.crop]; if (!p) { S.crop = null; return; }
    const i = S.crop;
    el.insertAdjacentHTML('beforeend', `<div class="hw-crop"><div class="hw-crophead"><b>Picture ${i + 1} of ${S.photos.length}</b>
        <select class="hw-pside" data-i="${i}">${SIDES.map(([k, n]) => `<option value="${k}" ${p.side === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <small class="muted-s">Drag the four gold corners onto the corners of the ${esc(sideName(p.side).toLowerCase())} of your case</small></div>
      <div class="hw-cropimg"><div class="hw-cropbox"><img src="${p.src}" alt="" draggable="false">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${p.c.map(([x, y]) => (x * 100).toFixed(2) + ',' + (y * 100).toFixed(2)).join(' ')}"/></svg>
        ${p.c.map(([x, y], k) => `<i class="hw-h" data-k="${k}" style="left:${x * 100}%;top:${y * 100}%"></i>`).join('')}</div></div>
      <div class="hw-cropbtns"><button class="chip hw-pmirror ${p.mirror ? 'on' : ''}" title="For a picture taken in a mirror, or a case with the glass on the other side">Mirror</button>
        <button class="chip hw-pfull">Whole picture</button><span class="hw-gap"></span>${i > 0 ? '<button class="chip hw-pprev">‹ Back</button>' : ''}
        <button class="gold-btn sm hw-pdone">${i < S.photos.length - 1 ? 'Next picture ›' : 'Done'}</button></div></div>`);
    const wrap = el.querySelector('.hw-cropimg'), box = wrap.querySelector('.hw-cropbox'), img = box.querySelector('img');
    const fit = () => { const r = wrap.getBoundingClientRect(), k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight); box.style.width = img.naturalWidth * k + 'px'; box.style.height = img.naturalHeight * k + 'px'; };
    if (img.complete && img.naturalWidth) fit(); else img.onload = fit;
  }
  async function cropGo(step) {
    const p = S.photos && S.photos[S.crop]; if (!p) return;
    const b = R.querySelector('.hw-pdone'); if (b) { b.disabled = true; b.textContent = 'Straightening…'; }
    p.tex = await rectify(p); await photosSave();
    const n = S.crop + step;
    S.crop = step && n >= 0 && n < S.photos.length ? n : null;
    paintRight();
  }
  // all pictures in one image (a chat takes one paste), and the question, in the AI chapter
  async function photosToAi(id) {
    const ph = S.photos || []; if (!ph.length) return;
    const blob = (async () => {
      const imgs = await Promise.all(ph.map((p) => imgOf(p.src)));
      const cols = imgs.length <= 2 ? imgs.length : imgs.length <= 4 ? 2 : 3, rows = Math.ceil(imgs.length / cols), cw = 900, chh = 700;
      const c = document.createElement('canvas'); c.width = cols * cw; c.height = rows * chh;
      const x = c.getContext('2d'); x.fillStyle = '#101014'; x.fillRect(0, 0, c.width, c.height);
      imgs.forEach((im, i) => { const k = Math.min(cw / im.naturalWidth, chh / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; x.drawImage(im, (i % cols) * cw + (cw - w) / 2, Math.floor(i / cols) * chh + (chh - h) / 2, w, h); });
      return await new Promise((ok) => c.toBlob(ok, 'image/png'));
    })();
    let copied = false;
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); copied = true; } catch {}
    S.aiFill = true;
    S.photoMsg = copied ? '' : 'The pictures could not be copied — drag them into the chat from where you saved them.';
    const m = myModel();
    const q = `I will paste pictures of my own PC. When I do, tell me which exact parts you can see. Answer only with these lines, and write "unknown" where you can't tell:
Case: brand and model
CPU cooler: brand and model
Front fans: how many × brand and model (size in mm)
Top fans: how many × brand and model (size in mm)
Rear fan: how many × brand and model (size in mm)
Power supply: brand and model
Other parts: anything else you can see, comma-separated
Windows already tells me: processor ${m.cpu.name}, graphics ${m.gpu ? m.gpu.name : 'built in'}, motherboard ${m.board.name}, memory ${m.ram.name}.`;
    return askAi(id, q, true);
  }
  // the parts database entry that best matches what the AI wrote
  const toks = (t) => String(t).toLowerCase().replace(/[()[\],/]/g, ' ').split(/[^a-z0-9.+-]+/).map((w) => w.replace(/^[.+-]+|[.+-]+$/g, '')).filter((w) => w.length > 1);
  const FILLER = /^(the|and|with|mm|fan|fans|case|cooler|cpu|power|supply|pack|edition|series|of|x|aio|liquid|air|psu|in)$/, COLOUR = /^(black|white|grey|gray|silver|pink|red|blue|green|purple|rgb|argb|snow)$/;
  const MOD = /^(g\d|xl|xxl|mini|micro|pro|plus|max|lite|ultra|se|elite|compact|slim|chroma|v\d|ii|iii|iv|\d+v|e-?atx|white|snow|pink|red|blue|green|purple|silver|rgb|argb)$/;
  // whole words count ("II" is not "III"); a number may carry a unit ("360" = "360mm"); colours only break ties; fewer extra words wins
  function bestMatch(kind, text) {
    const q = toks(text).filter((w) => !FILLER.test(w));
    const key = q.filter((w) => !COLOUR.test(w));
    if (!key.length) return null;
    // a model number ("rm850x", "nf-a12x25") must be there; a year only helps
    const year = (w) => /^(19|20)\d\d$/.test(w), model = (w) => /[a-z]/.test(w) && /\d/.test(w);
    const wt = (w) => COLOUR.test(w) || year(w) ? 0.5 : /\d/.test(w) ? 2 : 1;
    const models = key.filter(model);
    const need = Math.max(2, Math.ceil(key.reduce((a, w) => a + wt(w), 0) * 0.6));
    let best = null, bs = -1e9;
    for (const x of S.parts[kind] || []) {
      const nt = x._t || (x._t = new Set(toks(x.n)));
      let hit = 0, keyHit = 0, n = 0;
      for (const w of q) {
        if (nt.has(w) || (/\d/.test(w) && [...nt].some((v) => v.startsWith(w) && !/\d/.test(v[w.length] || '')))) { hit += wt(w); n++; if (!COLOUR.test(w)) keyHit += wt(w); }
      }
      if (keyHit < need || (models.length && !models.some((w) => nt.has(w)))) continue;
      // words the answer didn't have: a variant (XL, Pro, 5V…) counts against much more than a plain word (tower, glass)
      let extra = 0; for (const v of nt) if (!q.includes(v) && !q.some((w) => /\d/.test(w) && v.startsWith(w))) extra += MOD.test(v) ? 0.6 : 0.12;
      const sc = hit - extra;
      if (sc > bs) { bs = sc; best = x; }
    }
    return best;
  }
  async function fillFromAi(txt) {
    if (S.pick.locked) { S.photoMsg = 'My PC is locked — press Unlock at the bottom first.'; return paintRight(); }
    if (!String(txt || '').trim()) { S.photoMsg = 'Paste the AI’s answer in the box first.'; return paintRight(); }
    S.photoMsg = 'Matching the answer with the parts database…'; paintRight();
    const kinds = ['case', 'cooler', 'fan', 'psu', 'storage', 'other'];
    kinds.forEach((k) => loadParts(k));
    for (let n = 0; n < 150 && kinds.some((k) => S.loading[k]); n++) await new Promise((r) => setTimeout(r, 200));
    const ROWS = [[/^case$/, 'case', 'case', 'case'], [/^(cpu )?cooler$/, 'cooler', 'cooler', 'CPU cooler'], [/^front fans?$/, 'fanFront', 'fan', 'front fans', 'front'],
      [/^top fans?$/, 'fanTop', 'fan', 'top fans', 'top'], [/^rear fans?$/, 'fanRear', 'fan', 'rear fan', 'rear'], [/^(power supply|psu)$/, 'psu', 'psu', 'power supply']];
    const done = [], miss = [];
    for (const raw of String(txt).split(/\r?\n/)) {
      const m = /^[-•\s]*([a-z ]+?)\s*:\s*(.+)$/i.exec(raw.replace(/[*_`#>]/g, '').trim()); if (!m) continue;
      const key = m[1].toLowerCase().trim(); let val = m[2].trim();
      if (/^(unknown|not (visible|sure|shown|clear)|can.?t|cannot|n\/?a|none|no |-)/i.test(val)) continue;
      if (key === 'other parts') {
        for (const one of val.split(/[,;]/)) for (const k of ['storage', 'other']) {
          const hit = bestMatch(k, one);
          if (hit && (k !== 'other' || PC_TYPES.includes(hit.t))) { if (!S.pick.other.some((o) => o.n === hit.n)) { const { _l, ...x } = hit; S.pick.other.push({ ...x, k }); done.push(hit.n); } break; }
        }
        continue;
      }
      const row = ROWS.find(([re]) => re.test(key)); if (!row) continue;
      const [, id, kind, label, pos] = row;
      if (pos) { const q = /\b([0-4])\s*[×x*]/i.exec(val) || /^([0-4])\b/.exec(val); if (q) { S.pick.fanQ[pos] = +q[1]; val = val.replace(q[0], ' '); } }
      const hit = bestMatch(kind, val);
      if (hit) { const { _l, ...x } = hit; setPick(id, x); done.push(label); } else miss.push(`${label} “${val.trim()}”`);
    }
    save('twb-hw-mypick', S.pick);
    S.photoMsg = done.length || miss.length
      ? [done.length ? `Filled in: ${done.join(', ')}.` : '', miss.length ? `Not in the parts database — search for ${miss.join('; ')} in the list.` : ''].filter(Boolean).join(' ')
      : 'No parts in that answer — it should have lines like “Case: Lian Li O11 Dynamic”.';
    if (done.length) { S.aiFill = false; S.aiAns = ''; }
    paint();
  }

  /* ---- Recommended upgrade ---- */
  function upLeft() {
    const d = D();
    return `<section class="pane"><div class="pane-head"><h3>What is the PC for?</h3></div><div class="pane-body">
        <div class="frm two"><label>Use<select class="hw-use">${d.USES.map(([k, n]) => `<option value="${k}" ${S.use === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        <label>Budget<select class="hw-budget">${d.BUDGETS.map((b) => `<option value="${b}" ${+S.budget === b ? 'selected' : ''}>${money(b)}</option>`).join('')}</select></label></div>
      </div></section>
      <section class="pane grow"><div class="pane-head"><h3>Your PC now</h3></div><div class="pane-body hw-now">${nowHtml()}</div></section>
      <section class="pane"><div class="pane-head"><h3>Ask an AI</h3></div><div class="pane-body">
        <p class="muted-s">Sends your PC, use and budget to the AI, with the question typed in for you.</p>
        <div class="seg">${[['chatgpt', 'ChatGPT'], ['claude', 'Claude'], ['copilot', 'Copilot'], ['grok', 'Grok']].map(([k, n]) => `<button class="chip hw-ai" data-ai="${k}">${n}</button>`).join('')}</div>
      </div></section>`;
  }
  function nowHtml() {
    if (!S.mine) return '<small>Reading the parts…</small>';
    const cpu = myCpu(), g = myGpu(), ram = myRam(), dk = myDisks(), d = D();
    const cs = { name: cpu.name, arch: cpu.arch, boost: cpu.boost, cores: cpu.cores, smt: cpu.smt };
    const bar = (v, max) => `<i class="hw-bar"><i style="width:${Math.min(100, v / max * 100)}%"></i></i>`;
    return `<div class="hw-nowgrid">
      <span>Processor</span><b>${esc(cpu.name)}</b><span class="hw-sc">games ${d.cpuGame(cs)} · work ${d.cpuWork(cs)}${bar(d.cpuGame(cs), 200)}</span>
      <span>Graphics</span><b>${esc(g ? g.name : 'Built-in')}</b><span class="hw-sc">games ${g ? g.score : '—'}${bar(g ? g.score : 0, 380)}</span>
      <span>Memory</span><b>${ram.gb} GB ${esc(ram.type)}</b><span class="hw-sc">${ram.sticks} stick${ram.sticks === 1 ? '' : 's'}${ram.mhz ? ' · ' + ram.mhz + ' MT/s' : ''}</span>
      <span>Storage</span><b>${esc(dk.map((x) => x.label).join(', ') || '—')}</b><span class="hw-sc">${esc(dk.map((x) => gb(x.size)).join(' + '))}</span>
    </div><small class="muted-s">Scores: Ryzen 5 5600X = 100 (processors), RTX 4060 = 100 (graphics).</small>`;
  }
  function upRight() {
    if (!S.mine || !S.parts.gpu || !S.parts.cpu || !S.parts.ram || !S.parts.storage || !S.parts.board) {
      const err = Object.values(S.err).find(Boolean);
      return `<section class="pane grow"><div class="hw-wait">${err ? `<span class="bad">${esc(err)}</span>` : 'Comparing your PC with today’s parts…'}</div></section>`;
    }
    const r = recommend();
    const item = (c, i) => `<li class="hw-rec"><span class="hw-rn">${i + 1}</span><span class="hw-rt"><b>${esc(c.title)}</b><small>${esc(c.why)}</small>
        ${c.parts ? `<small>${c.parts.map(([n, p]) => `${esc(n)} ≈ ${money(p)}`).join('<br>')}</small>` : `<small class="muted-s">e.g. ${esc(c.example)}</small>`}${c.extra ? `<small class="hw-x">${esc(c.extra)}</small>` : ''}</span>
        <span class="hw-rp"><b>≈ ${money(c.price)}</b>${c.pct > 0 ? `<small>+${c.pct}%</small>` : ''}<a href="${esc(priceLink(c.example.split(' · ')[0]))}" target="_blank" class="chip">Prices ↗</a></span></li>`;
    const spent = r.picks.reduce((a, c) => a + c.price, 0);
    const others = r.all.filter((c) => !r.picks.includes(c) && c.price <= S.budget).sort((a, b) => b.value - a.value).slice(0, 3);
    return `<section class="pane grow"><div class="pane-head"><h3>For ${esc(USE_TXT[S.use])} · ${money(S.budget)}</h3><span class="muted-s">${r.picks.length ? `≈ ${money(spent)} of ${money(S.budget)}` : ''}</span></div>
      <div class="pane-body">
        <div class="hw-note"><b>A tip for you</b><p>${esc(personalNote(r))}</p></div>
        ${r.picks.length ? `<h4 class="ws-sub">Best value for your budget</h4><ul class="hw-recs">${r.picks.map(item).join('')}</ul>` : ''}
        ${others.length ? `<h4 class="ws-sub">Also worth a look</h4><ul class="hw-recs alt">${others.map(item).join('')}</ul>` : ''}
        ${(() => {
          const acc = D().accessories(S.use).filter((a) => a[1] <= S.budget).sort((a, b) => S.budget <= 100 ? b[1] - a[1] : a[1] - b[1]).slice(0, S.budget <= 150 || !r.picks.length ? 6 : 3);
          return acc.length ? `<h4 class="ws-sub">${r.picks.length ? 'Small buys that help too' : `Small buys for ${money(S.budget)}`}</h4><ul class="hw-recs alt hw-acc">${acc.map(([n, p, why, q]) => `<li class="hw-rec"><span class="hw-rn">+</span><span class="hw-rt"><b>${esc(n)}</b><small>${esc(why)}</small></span>
            <span class="hw-rp"><b>≈ ${money(p)}</b><a href="${esc(priceLink(q))}" target="_blank" class="chip">Prices ↗</a></span></li>`).join('')}</ul>` : '';
        })()}
        <h4 class="ws-sub">Free and cheap first</h4>
        <ul class="hw-tips">${r.tips.map(([k, t, go]) => `<li><i>${esc(k)}</i><span>${esc(t)}${go ? ` <button class="chip hw-go" data-go="${esc(go)}">Open ${esc(go)} ›</button>` : ''}</span></li>`).join('')}</ul>
        <p class="muted-s hw-fine">Prices are typical US prices worked out by the book (the parts database has none) — press Prices ↗ for today’s price in shops. Speeds are averages from public reviews.</p>
      </div></section>`;
  }

  /* ---- Dream build ---- */
  function dreamLeft() {
    return `<section class="pane grow"><div class="pane-head"><h3>Pick your parts</h3><button class="chip hw-dclear">Clear all</button></div>
      <div class="hw-filt"><label class="tg-row"><input type="checkbox" class="hw-recent" ${S.recentOnly ? 'checked' : ''}> Last 5 years only</label>
        <label class="tg-row"><input type="checkbox" class="hw-fit" ${S.fitOnly ? 'checked' : ''}> Only parts that fit</label></div>
      <div class="pane-body hw-slots">${SLOTS.map(([slot, kind, label]) => (slot === DESK ? '<h4 class="ws-sub hw-deskh">At the desk</h4>' : '') + slotHtml(slot, kind, label)).join('')}</div></section>`;
  }
  function slotHtml(slot, kind, label) {
    const p = dr[slot], open = S.slot === slot;
    const price = p ? D().price(kind, p) : null;
    let list = '';
    if (open) {
      const bk = baseKind(kind), type = typeOf(kind), all = S.parts[bk];
      if (!all) list = `<div class="hw-combo"><small>${S.err[bk] ? esc(S.err[bk]) : 'Getting the list…'}</small></div>`;
      else {
        const words = S.slotQ.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const l = typedItems(kind, words, S.sub, (x) => (!S.recentOnly || D().recent(bk, x)) && (!S.fitOnly || fits(bk, x)));
        const free = bk === 'other' && words.length ? `<li data-free="1"><b>Add “${esc(S.slotQ.trim())}”</b><small>as you typed it</small></li>` : '';
        list = `<div class="hw-combo">${subChips(type)}<input class="hw-q" type="search" placeholder="Search ${esc(label.toLowerCase())} — ${l.length.toLocaleString('en-US')} to choose from" value="${esc(S.slotQ)}" spellcheck="false">
          <ul class="list hw-opts">${free}${l.slice(0, 80).map(([ref, x]) => `<li data-pick="${ref}"><b>${esc(x.n)}</b><small>${esc([specLine(kind, x), '≈ ' + money(D().price(kind, x))].filter(Boolean).join(' · '))}</small></li>`).join('') || (free ? '' : '<li class="empty">Nothing matches</li>')}
          ${l.length > 80 ? `<li class="empty">${(l.length - 80).toLocaleString('en-US')} more — type to narrow it down</li>` : ''}</ul></div>`;
      }
    }
    return `<div class="hw-slot ${open ? 'open' : ''}" data-slot="${slot}">
      <span class="hw-sl">${esc(label)}</span>
      <button class="hw-pick" title="${p ? esc(p.n) : 'Choose'}">${p ? `<b>${esc(p.n)}</b><small>${esc(specLine(kind, p))}</small>` : '<span class="muted-s">Choose…</span>'}</button>
      <span class="hw-pr">${price ? '≈ ' + money(price) : p && p.free ? 'your own' : ''}</span>
      ${p ? '<button class="del show hw-unpick" title="Remove">×</button>' : ''}
    </div>${list}`;
  }
  const specShort = (kind, x) => baseKind(kind) === 'other' && !x.free ? [SUBS[x.t] ? subOf(x) : '', x.generic ? 'any make' : ''].filter(Boolean).join(' · ') : specLine(kind, x);
  function specLine(kind, x) {
    const j = (...a) => a.filter(Boolean).join(' · ');
    if (x && x.free) return 'Added by you';
    switch (baseKind(kind)) {
      case 'case': return j(x.ff, x.glass ? 'glass side' : x.panel, x.gpuMax ? `GPU ≤ ${x.gpuMax} mm` : '', x.vol ? Math.round(x.vol) + ' L' : '');
      case 'cpu': return j(x.sock, x.c ? x.c + ' cores' : '', x.boost ? x.boost + ' GHz' : '', x.tdp ? x.tdp + ' W' : '', x.yr);
      case 'gpu': return j(x.chip, x.mem ? x.mem + ' GB' : '', x.len ? x.len + ' mm' : '', x.tdp ? x.tdp + ' W' : '');
      case 'ram': return j(x.ddr, x.spd ? x.spd + ' MT/s' : '', x.q && x.gb ? `${x.q}×${x.gb} GB` : '', x.cl ? 'CL' + x.cl : '');
      case 'storage': return j(x.type, x.cap ? (x.cap >= 1000 ? x.cap / 1000 + ' TB' : x.cap + ' GB') : '', x.if);
      case 'board': return j(x.sock, x.ff, x.chip, x.ddr);
      case 'psu': return j(x.w ? x.w + ' W' : '', x.eff, x.mod);
      case 'cooler': return j(x.water ? `water ${x.rad || ''} mm` : x.h ? `air · ${x.h} mm tall` : 'air', x.noise ? x.noise + ' dB' : '');
      case 'fan': return j(x.size ? x.size + ' mm' : '', x.q > 1 ? `pack of ${x.q}` : '', x.cfm ? Math.round(x.cfm) + ' CFM' : '', x.db ? x.db + ' dB' : '', x.light || x.led, x.col);
      case 'monitor': return j(x.in ? x.in + '″' : '', x.res ? x.res.join('×') : '', x.hz ? x.hz + ' Hz' : '', x.panel, x.ms ? x.ms + ' ms' : '');
      case 'keyboard': return j(x.size, x.swt || x.sw, x.conn, x.light);
      case 'mouse': return j(x.conn, x.dpi ? x.dpi.toLocaleString('en-US') + ' DPI' : '', x.g ? x.g + ' g' : '', x.sensor);
      case 'other': return [x.t, SUBS[x.t] ? subOf(x) : '', x.generic ? 'any make' : ''].filter(Boolean).join(' · ');
    }
    return '';
  }
  function dreamSum() {
    const c = checks(), t = total(), n = SLOTS.filter(([s]) => dr[s]).length;
    return `<div class="pane-head"><h3>Your build</h3><span class="hw-total">${n ? `≈ ${money(t)}` : ''}</span></div>
      <div class="pane-body"><ul class="hw-checks">${c.length ? c.map(([k, t2]) => `<li class="${k}"><i>${k === 'ok' ? '✓' : k === 'bad' ? '✕' : '!'}</i>${esc(t2)}</li>`).join('') : '<li class="warn"><i>!</i>Pick parts on the left — the book checks that they fit together.</li>'}</ul>
      ${n ? `<div class="seg hw-dbtns"><button class="chip hw-copy">Copy the list</button>${[['chatgpt', 'ChatGPT'], ['claude', 'Claude'], ['grok', 'Grok']].map(([k, nm]) => `<button class="chip hw-dai" data-ai="${k}">Ask ${nm} about it</button>`).join('')}</div>` : ''}
      <small class="muted-s">Prices are estimates — the parts database has none.</small></div>`;
  }
  const buildText = () => SLOTS.filter(([s]) => dr[s]).map(([s, k, label]) => { const p = D().price(k, dr[s]); return `${label}: ${dr[s].n}${p ? ` (≈ ${money(p)})` : ''}`; }).join('\n') + `\nTotal ≈ ${money(total())}`;

  /* ---------- events ---------- */
  function setTab(t) {
    S.tab = t; save('twb-hw-tab', t); S.slot = ''; S.crop = null; S.fixMsg = '';
    if (viewer) { viewer.dispose(); viewer = null; viewerFor = ''; }
    R.querySelector('.hw-right').innerHTML = '';
    needFor(); paint();
  }
  function needFor() {
    loadMine();
    if (S.tab === 'pc') need('gpu', 'cpu');
    if (S.tab === 'rig') need('gpu', 'cpu', 'monitor');
    if (S.tab === 'up') need('gpu', 'cpu', 'ram', 'storage', 'board', 'psu');
  }
  function say(t) { S.msg = t; }

  function mount(l, r) {
    L = l; R = r;
    viewer = null; viewerFor = '';
    L.addEventListener('click', (e) => {
      const t = e.target;
      const tab = t.closest('[data-tab]'); if (tab) return setTab(tab.dataset.tab);
      if (t.closest('.hw-upd')) {
        S.updating = true; paintSrc();
        return api().update().then(() => { S.parts = {}; S.meta = null; }).catch((err) => { S.err.update = String(err.message || err); })
          .finally(() => { S.updating = false; needFor(); paint(); });
      }
      const mp = t.closest('.hw-mypick');
      if (mp) {
        const k = mp.dataset.k; S.my = S.my === k ? '' : k; S.myQ = ''; S.sub = '';
        if (S.my) { const pk = pickKind(k); if (pk === 'other') ['other', ...PC_KINDS].forEach((x) => loadParts(x)); else if (pk === 'gear') ['other', ...GEAR_KINDS].forEach((x) => loadParts(x)); else loadParts(pk.split(':')[0]); }
        paintLeft(); const q = L.querySelector('.hw-myq'); if (q) { q.focus({ preventScroll: true }); showCombo(); } return;
      }
      const mx = t.closest('.hw-myx');
      if (mx) {
        const k = mx.dataset.k;
        // a screen Windows sees: forget the model only (and don't match it again)
        if (k.startsWith('monitor:') && ((S.mine && S.mine.monitors) || [])[+k.slice(8)]) { S.pick.monitors[+k.slice(8)] = { none: true }; save('twb-hw-mypick', S.pick); }
        else setPick(k, null);
        paintLeft(); return paintRight();
      }
      const ox = t.closest('.hw-ox');
      if (ox) { S.pick[ox.dataset.list === 'gear' ? 'gear' : 'other'].splice(+ox.dataset.i, 1); save('twb-hw-mypick', S.pick); paintLeft(); return paintRight(); }
      const lock = t.closest('.hw-lock');
      if (lock) { const f = lock.dataset.which === 'rig' ? 'rigLocked' : 'locked'; S.pick[f] = !S.pick[f]; save('twb-hw-mypick', S.pick); S.my = ''; S.slot = ''; paintLeft(); paintSrc(); return paintRight(); }
      if (t.closest('.hw-photo-up')) return pickPhotos();
      const sb = t.closest('[data-sub]');
      if (sb && (S.my || S.slot)) { S.sub = sb.dataset.sub; paintLeft(); const q = L.querySelector('.hw-myq, .hw-q'); if (q) q.focus({ preventScroll: true }); return showCombo(); }
      const myp = t.closest('[data-mypick]');
      if (myp && S.my) { setPick(S.my, itemOf(pickKind(S.my), myp.dataset.mypick)); S.my = ''; S.myQ = ''; paintLeft(); return paintRight(); }
      const myo = t.closest('[data-myother]');
      if (myo && (S.my === 'other' || S.my === 'gear')) { const [k, i] = myo.dataset.myother.split(':'); const { _l, ...x } = S.parts[k][+i]; setPick(S.my, { ...x, k }); S.my = ''; S.myQ = ''; paintLeft(); return paintRight(); }
      if (t.closest('[data-myfree]') && (S.my === 'other' || S.my === 'gear') && S.myQ.trim()) { setPick(S.my, { n: S.myQ.trim().slice(0, 120), k: 'free', free: true }); S.my = ''; S.myQ = ''; paintLeft(); return paintRight(); }
      const ai = t.closest('.hw-ai');
      if (ai && S.mine) return askAi(ai.dataset.ai, aiPrompt(recommendSafe()));
      // dream build
      const slot = t.closest('.hw-slot');
      if (t.closest('.hw-unpick') && slot) { delete dr[slot.dataset.slot]; save('twb-hw-dream', dr); paintLeft(); return paintRight(); }
      if (t.closest('.hw-pick') && slot) {
        const s = slot.dataset.slot;
        S.slot = S.slot === s ? '' : s; S.slotQ = ''; S.sub = '';
        if (S.slot) loadParts(baseKind(kindOf(s)));
        paintLeft();
        const q = L.querySelector('.hw-q'); if (q) q.focus();
        return;
      }
      const pick = t.closest('[data-pick]');
      if (pick && S.slot) {
        dr[S.slot] = itemOf(kindOf(S.slot), pick.dataset.pick); save('twb-hw-dream', dr);
        S.slot = ''; S.slotQ = ''; paintLeft(); return paintRight();
      }
      if (t.closest('[data-free]') && S.slot && S.slotQ.trim()) { dr[S.slot] = { n: S.slotQ.trim().slice(0, 120), free: true }; save('twb-hw-dream', dr); S.slot = ''; S.slotQ = ''; paintLeft(); return paintRight(); }
      if (t.closest('.hw-dclear')) { SLOTS.forEach(([s]) => delete dr[s]); save('twb-hw-dream', dr); paintLeft(); return paintRight(); }
    });
    L.addEventListener('input', (e) => {
      if (e.target.classList.contains('hw-q')) { S.slotQ = e.target.value; return paintLeft(); }
      // the results open under the box: keep them in sight (the add row is often the last in the list)
      if (e.target.classList.contains('hw-myq')) { S.myQ = e.target.value; paintLeft(); return showCombo(); }
    });
    L.addEventListener('change', (e) => {
      const t = e.target;
      if (t.classList.contains('hw-use')) { S.use = t.value; save('twb-hw-use', S.use); return paint(); }
      if (t.classList.contains('hw-budget')) { S.budget = +t.value; save('twb-hw-budget', S.budget); return paint(); }
      if (t.classList.contains('hw-recent')) { S.recentOnly = t.checked; save('twb-hw-recent', S.recentOnly); return paintLeft(); }
      if (t.classList.contains('hw-fit')) { S.fitOnly = t.checked; save('twb-hw-fit', S.fitOnly); return paintLeft(); }
      if (t.classList.contains('hw-fanq')) { S.pick.fanQ[t.dataset.pos] = +t.value; save('twb-hw-mypick', S.pick); paintLeft(); return paintRight(); }
    });
    // typing ← → in a search box must not turn the page
    L.addEventListener('keydown', (e) => {
      if (!e.target.matches('input')) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation();
      if (e.key === 'Enter' && e.target.classList.contains('hw-q')) { const f = L.querySelector('.hw-opts [data-pick]') || L.querySelector('.hw-opts [data-free]'); if (f) f.click(); }
      if (e.key === 'Enter' && e.target.classList.contains('hw-myq')) { const f = L.querySelector('[data-mypick], [data-myother], [data-myfree]'); if (f) f.click(); }
      if (e.key === 'Escape' && (S.slot || S.my)) { e.stopPropagation(); S.slot = ''; S.my = ''; paintLeft(); }
    });
    // pointing at a part in the list lights it up in 3D
    L.addEventListener('mouseover', (e) => { const p = e.target.closest('[data-part]'); if (p && viewer) viewer.highlight(p.dataset.part); });
    L.addEventListener('mouseout', (e) => { const p = e.target.closest('[data-part]'); if (p && viewer && !p.contains(e.relatedTarget)) viewer.highlight(null); });

    R.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('.hw-reset') && viewer) return viewer.reset();
      if (t.closest('.hw-spin') && viewer) { const b = t.closest('.hw-spin'); b.classList.toggle('on'); return viewer.spin(b.classList.contains('on')); }
      if (t.closest('.hw-side') && viewer) { const b = t.closest('.hw-side'); const open = b.textContent.startsWith('Open'); viewer.side(open); b.textContent = open ? 'Close side panel' : 'Open side panel'; return; }
      const go = t.closest('.hw-go');
      if (go) { const i = (window.HawkzyMenus || []).findIndex((m) => m.name === go.dataset.go); if (i >= 0) window.HawkzyGo(i); return; }
      if (t.closest('.hw-copy')) { navigator.clipboard && navigator.clipboard.writeText(buildText()); t.closest('.hw-copy').textContent = 'Copied'; return; }
      if (t.closest('.hw-rcopy')) { navigator.clipboard && navigator.clipboard.writeText(rigText()); t.closest('.hw-rcopy').textContent = 'Copied'; return; }
      const rai = t.closest('.hw-rai');
      if (rai && S.mine) return askAi(rai.dataset.ai, `This is my desk setup for ${USE_TXT[S.use] || 'gaming'}:\n${rigText()}\nWhat would improve it the most — for comfort, for my eyes and posture, and for ${USE_TXT[S.use] || 'gaming'}? Suggest upgrades with today’s typical prices (US dollars), most worthwhile first.`);
      // pictures
      const pc = t.closest('.hw-pcrop'); if (pc) { S.crop = +pc.dataset.i; return paintRight(); }
      const pd = t.closest('.hw-pdel'); if (pd) { S.photos.splice(+pd.dataset.i, 1); photosSave(); S.photoMsg = ''; return paintRight(); }
      if (t.closest('.hw-photo-on')) { S.photoOn = !S.photoOn; save('twb-hw-photoon', S.photoOn); return paintRight(); }
      const pai = t.closest('.hw-pai'); if (pai) return photosToAi(pai.dataset.ai);
      if (t.closest('.hw-aido')) return fillFromAi(S.aiAns);
      if (t.closest('.hw-aino')) { S.aiFill = false; S.aiAns = ''; return paintRight(); }
      if (t.closest('.hw-pmirror')) { const p = S.photos[S.crop]; p.mirror = !p.mirror; t.closest('.hw-pmirror').classList.toggle('on', p.mirror); return; }
      if (t.closest('.hw-pfull')) { S.photos[S.crop].c = [[0, 0], [1, 0], [1, 1], [0, 1]]; return paintCrop(R.querySelector('.hw-right')); }
      if (t.closest('.hw-pprev')) return cropGo(-1);
      if (t.closest('.hw-pdone')) return cropGo(1);
      // My rig: put a screen right (Windows' own display change, which goes back by itself unless kept)
      const fx = t.closest('.hw-fix');
      if (fx && window.hawkzy && window.hawkzy.winset) {
        const a = (S.lastChecks[+fx.dataset.i] || [])[2]; if (!a) return;
        fx.disabled = true;
        return window.hawkzy.winset.set('display', a.act + ':' + a.gdi, a.v).then((r) => {
          S.fixMsg = (r && r.msg) || ''; S.fixKeep = !!(r && r.ok);
          if (S.fixKeep) setTimeout(() => { if (S.fixKeep) { S.fixKeep = false; S.fixMsg = 'It went back to how it was.'; loadScreens(); } }, 15500);
        }).catch((e) => { S.fixMsg = String(e.message || e); }).finally(() => loadScreens());
      }
      if (t.closest('.hw-keep') || t.closest('.hw-undo')) {
        const keep = !!t.closest('.hw-keep'); S.fixKeep = false;
        return window.hawkzy.winset.act('display', keep ? 'keepres' : 'undores').then((r) => { S.fixMsg = (r && r.msg) || ''; }).catch(() => {}).finally(() => loadScreens());
      }
      const dai = t.closest('.hw-dai');
      if (dai) return askAi(dai.dataset.ai, `I am planning this PC build:\n${buildText()}\nDoes everything fit and work together? What would you change for better value or speed? Today’s typical prices please.`);
    });
    R.addEventListener('change', (e) => {
      const t = e.target;
      if (t.classList.contains('hw-pside')) {
        // two pictures can't be the same side: they swap
        const p = S.photos[+t.dataset.i], other = S.photos.find((x) => x !== p && x.side === t.value);
        if (other) other.side = p.side;
        p.side = t.value; photosSave(); paintRight();
      }
    });
    R.addEventListener('input', (e) => { if (e.target.classList.contains('hw-aians')) S.aiAns = e.target.value; });
    // dragging a corner
    R.addEventListener('pointerdown', (e) => {
      const h = e.target.closest('.hw-h'); if (!h) return;
      e.preventDefault();
      const box = h.closest('.hw-cropbox'), k = +h.dataset.k, p = S.photos[S.crop], poly = box.querySelector('polygon');
      h.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const r = box.getBoundingClientRect();
        p.c[k] = [Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height))];
        h.style.left = p.c[k][0] * 100 + '%'; h.style.top = p.c[k][1] * 100 + '%';
        poly.setAttribute('points', p.c.map(([x, y]) => (x * 100).toFixed(2) + ',' + (y * 100).toFixed(2)).join(' '));
      };
      const up = () => { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); };
      h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    });
    if (S.photos == null) photosLoad().then(() => { if (S.photos.length) paintRight(); });
    paint(); needFor();
    // leaving the chapter: let go of the parts lists (several MB) after a minute away; they load again when needed
    const away = setInterval(() => {
      if (l.isConnected) return;
      clearInterval(away);
      setTimeout(() => { if (!L || !L.isConnected) { S.parts = {}; S.loading = {}; } }, 60000);
    }, 2000);
  }
  // the list that just opened: scroll its pane so all of it shows
  function showCombo() {
    const row = L && L.querySelector('.hw-comborow'), box = row && row.closest('.pane-body');
    if (!row || !box) return;
    const r = row.getBoundingClientRect(), b = box.getBoundingClientRect(), head = row.previousElementSibling ? row.previousElementSibling.offsetHeight : 0;
    if (r.bottom > b.bottom) box.scrollTop += Math.min(r.bottom - b.bottom + 6, r.top - b.top - head);
    else if (r.top - head < b.top) box.scrollTop -= b.top - (r.top - head);
  }
  function recommendSafe() { try { return recommend(); } catch { return { cpu: myCpu(), g: myGpu(), ram: myRam() }; } }
  /* ---------- the AI question in your own country: its currency and its shops ---------- */
  const EURO = 'AT BE CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES HR'.split(' ');
  const CUR = Object.assign(Object.fromEntries(EURO.map((c) => [c, 'EUR'])), {
    US: 'USD', GB: 'GBP', NO: 'NOK', SE: 'SEK', DK: 'DKK', IS: 'ISK', CH: 'CHF', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', BG: 'BGN', RS: 'RSD', UA: 'UAH', TR: 'TRY',
    CA: 'CAD', MX: 'MXN', BR: 'BRL', AR: 'ARS', CL: 'CLP', CO: 'COP', PE: 'PEN', AU: 'AUD', NZ: 'NZD', JP: 'JPY', CN: 'CNY', HK: 'HKD', TW: 'TWD', KR: 'KRW', SG: 'SGD',
    MY: 'MYR', TH: 'THB', ID: 'IDR', PH: 'PHP', VN: 'VND', IN: 'INR', PK: 'PKR', BD: 'BDT', LK: 'LKR', AE: 'AED', SA: 'SAR', QA: 'QAR', KW: 'KWD', IL: 'ILS', EG: 'EGP',
    ZA: 'ZAR', NG: 'NGN', KE: 'KES', MA: 'MAD', RU: 'RUB', BA: 'BAM', MK: 'MKD', AL: 'ALL', GE: 'GEL', KZ: 'KZT'
  });
  // "Norway" (as the weather search names it) → NO
  function countryCode(name) {
    try {
      const dn = new Intl.DisplayNames(['en'], { type: 'region' }), n = String(name || '').toLowerCase();
      return Object.keys(CUR).find((c) => (dn.of(c) || '').toLowerCase() === n) || '';
    } catch { return ''; }
  }
  // where you are: the town set for the weather on the Main chapter, else Windows' region
  async function myPlace() {
    let place = null;
    try { const w = window.hawkzy && window.hawkzy.weather && await window.hawkzy.weather.get(false); place = w && w.place; } catch {}
    let code = place ? countryCode(place.country) : '';
    if (!place) { const m = /-([A-Z]{2})\b/.exec(navigator.language || ''); code = m ? m[1] : ''; }
    let country = place ? place.country : '';
    if (!country && code) { try { country = new Intl.DisplayNames(['en'], { type: 'region' }).of(code); } catch {} }
    return { town: place ? [place.name, place.region].filter(Boolean).join(', ') : '', country, code, cur: CUR[code] || '' };
  }
  async function localize(q) {
    const p = await myPlace();
    if (!p.country) return q;
    let out = q;
    if (p.cur && p.cur !== 'USD') {
      let rate = 0;
      try { const r = window.hawkzy && window.hawkzy.rates && await window.hawkzy.rates(false); const x = r && r.rates; if (x && x[p.cur] && x.USD) rate = x[p.cur] / x.USD; } catch {}
      const fmt = (n) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: p.cur, maximumFractionDigits: 0 }).format(n); } catch { return Math.round(n) + ' ' + p.cur; } };
      if (rate) {
        out = out.replace(/\$(\d[\d,]*(?:\.\d+)?)/g, (_, n) => fmt(+n.replace(/,/g, '') * rate));
      }
    }
    out = out.replace(/\s*\(US dollars\)/g, '');
    const curName = p.cur ? (() => { try { return new Intl.DisplayNames(['en'], { type: 'currency' }).of(p.cur) + ` (${p.cur})`; } catch { return p.cur; } })() : 'my local currency';
    return out + ` I live in ${p.town ? p.town + ', ' : ''}${p.country}. Please give every price in ${curName} and suggest shops that sell to ${p.country} (local stores and online shops that deliver here), with their usual prices there today.`;
  }
  // the question goes to the book's own AI chapter: it opens there with the question typed in
  async function askAi(id, q, plain) {
    if (!plain) q = await localize(q);
    const i = (window.HawkzyMenus || []).findIndex((m) => m.name === 'AI');
    if (i < 0 || !window.HawkzyGo) { const a = window.hawkzy && window.hawkzy.ai; if (a) a.open(id, q).catch(() => {}); return; }
    window.__twbAiAsk = { id, q, at: Date.now() };
    window.HawkzyGo(i);
  }

  window.MenuHW = { left, right, mount };
})();
