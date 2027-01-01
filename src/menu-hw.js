/* =========================================================
   CHAPTER VIII — Hardware
   My PC:               every part Windows reports plus the ones you pick (case, cooler, fans, sound card…), drawn through the side panel — lock it when it is right.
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
  // prices: the book's estimates are US dollars; shown in your own currency (the country of the town on the Main page) at today's rate
  const LOC = { cur: 'USD', rate: 1, country: '', code: '', ready: false };
  const money = (n) => {
    if (n == null) return '—';
    if (LOC.cur !== 'USD' && LOC.rate) { try { return new Intl.NumberFormat('en', { style: 'currency', currency: LOC.cur, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(n * LOC.rate); } catch {} }
    return '$' + Math.round(n).toLocaleString('en-US');
  };
  // your shop: the price list every "Prices ↗" opens. {q} is where the search words go
  const SHOPS = {
    NO: [['Komplett', 'https://www.komplett.no/search?q={q}'], ['Prisjakt', 'https://www.prisjakt.no/search?search={q}'], ['Proshop', 'https://www.proshop.no/?s={q}'], ['Elkjøp', 'https://www.elkjop.no/search?q={q}'], ['Power', 'https://www.power.no/sok/?q={q}']],
    SE: [['Prisjakt', 'https://www.prisjakt.nu/search?search={q}'], ['Komplett', 'https://www.komplett.se/search?q={q}'], ['Inet', 'https://www.inet.se/hitta?q={q}'], ['Webhallen', 'https://www.webhallen.com/se/search?searchString={q}']],
    DK: [['PriceRunner', 'https://www.pricerunner.dk/results?q={q}'], ['Proshop', 'https://www.proshop.dk/?s={q}'], ['Komplett', 'https://www.komplett.dk/search?q={q}']],
    FI: [['Hintaopas', 'https://hintaopas.fi/search?search={q}'], ['Verkkokauppa', 'https://www.verkkokauppa.com/fi/search?query={q}'], ['Jimm’s', 'https://www.jimms.fi/fi/Product/Search?q={q}']],
    GB: [['PCPartPicker UK', 'https://uk.pcpartpicker.com/search/?q={q}'], ['Scan', 'https://www.scan.co.uk/search?q={q}'], ['Overclockers UK', 'https://www.overclockers.co.uk/search?sSearch={q}'], ['Amazon UK', 'https://www.amazon.co.uk/s?k={q}']],
    US: [['PCPartPicker', 'https://pcpartpicker.com/search/?q={q}'], ['Newegg', 'https://www.newegg.com/p/pl?d={q}'], ['Amazon', 'https://www.amazon.com/s?k={q}'], ['Best Buy', 'https://www.bestbuy.com/site/searchpage.jsp?st={q}']],
    CA: [['PCPartPicker CA', 'https://ca.pcpartpicker.com/search/?q={q}'], ['Newegg CA', 'https://www.newegg.ca/p/pl?d={q}'], ['Amazon CA', 'https://www.amazon.ca/s?k={q}']],
    DE: [['Geizhals', 'https://geizhals.de/?fs={q}'], ['Mindfactory', 'https://www.mindfactory.de/search_result.php?search_query={q}'], ['Amazon DE', 'https://www.amazon.de/s?k={q}']],
    AT: [['Geizhals', 'https://geizhals.at/?fs={q}'], ['Amazon DE', 'https://www.amazon.de/s?k={q}']],
    NL: [['Tweakers Pricewatch', 'https://tweakers.net/zoeken/?keyword={q}'], ['Amazon NL', 'https://www.amazon.nl/s?k={q}']],
    FR: [['LDLC', 'https://www.ldlc.com/recherche/{q}/'], ['Amazon FR', 'https://www.amazon.fr/s?k={q}']],
    AU: [['PCPartPicker AU', 'https://au.pcpartpicker.com/search/?q={q}'], ['StaticICE', 'https://www.staticice.com.au/cgi-bin/search.cgi?q={q}'], ['Amazon AU', 'https://www.amazon.com.au/s?k={q}']]
  };
  const GOOGLE_SHOP = ['Google Shopping', 'https://www.google.com/search?tbm=shop&q={q}'];
  const shopList = () => [...(SHOPS[LOC.code] || []), GOOGLE_SHOP];
  const myShop = () => { const s = load('twb-hw-shop', null); if (s && s.tpl) return s; const l = shopList(); return { name: l[0][0], tpl: l[0][1], auto: true }; };
  // a link you paste (the results page of a search on your shop): find where the search words are and put {q} there
  function shopTemplate(link) {
    let u; try { u = new URL(/^https?:/i.test(link) ? link : 'https://' + link); } catch { return null; }
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
    const KEYS = ['q', 'query', 'search', 'searchstring', 's', 'k', 'keyword', 'keywords', 'text', 'searchterm', 'term', 'st', 'd', 'fs', 'sSearch', 'search_query', 'w', 'kw'];
    for (const [k] of u.searchParams) if (KEYS.includes(k) || KEYS.includes(k.toLowerCase())) { u.searchParams.set(k, '__Q__'); return u.href.replace('__Q__', '{q}'); }
    const m = /^(.*\/(?:search|sok|søk|soek|recherche|suche|hitta|zoeken|results?)\/)[^/]+(\/?.*)$/i.exec(u.pathname);
    if (m) { u.pathname = m[1] + '__Q__' + m[2]; return u.href.replace('__Q__', '{q}'); }
    return `https://www.google.com/search?q=site%3A${encodeURIComponent(u.hostname)}+{q}`;      // any other shop: search it through Google
  }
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

  const TABS = [['pc', 'My Computers'], ['rig', 'My rig'], ['drv', 'Drivers'], ['up', 'Recommended upgrade'], ['dream', 'Dream build']];
  const S = {
    lim: 80, tab: load('twb-hw-tab', 'pc'), mine: null, parts: {}, loading: {}, err: {}, meta: null,
    myCase: load('twb-hw-case', null), caseQ: '', use: load('twb-hw-use', 'gaming'), budget: load('twb-hw-budget', 300),
    dream: load('twb-hw-dream', {}), slot: '', slotQ: '', recentOnly: load('twb-hw-recent2', false), proOnly: false, fitOnly: load('twb-hw-fit', true),
    msg: '', updating: false, sub: '',
    screens: null, fixMsg: '', fixKeep: false,                                                                     // your screens as Windows' display settings see them
    pick: load('twb-hw-mypick', {}), my: '', myQ: ''     // parts Windows can't see (cooler, power supply), chosen by you
  };
  if (!TABS.some(([k]) => k === S.tab)) S.tab = 'pc';
  // the case used to have its own search box: it is a pick in the parts list now
  if (S.myCase && !S.pick.case) { S.pick.case = S.myCase; save('twb-hw-mypick', S.pick); }
  S.pick.fanQ = S.pick.fanQ || {};
  S.pick.monitors = Array.isArray(S.pick.monitors) ? S.pick.monitors : [];
  S.pick.other = Array.isArray(S.pick.other) ? S.pick.other : [];
  S.pick.ramSets = Array.isArray(S.pick.ramSets) ? S.pick.ramSets : [];         // memory kits you chose (several kinds of sticks can mix)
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
  const pickKind = (k) => k.startsWith('fan') ? 'fan' : k.startsWith('monitor') ? 'monitor' : k.startsWith('ramset') ? 'ram' : RIG_PICK[k] || k;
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
  // the bottom of a long search list: show the next ones
  const moreLi = (n) => (n > S.lim ? `<li class="hw-more" data-more="1">▾ Show ${Math.min(80, n - S.lim)} more <small>(${S.lim.toLocaleString('en-US')} of ${n.toLocaleString('en-US')} shown)</small></li>` : '');
  const itemOf = (kind, ref) => { const r = String(ref); const x = r.startsWith('g:') ? GENERIC[kind.split(':')[1]][+r.slice(2)] : S.parts[kind.split(':')[0]][+r]; const { _l, ...o } = x; return o; };
  const subChips = (type) => SUBS[type] ? `<div class="seg hw-subs"><button class="chip ${!S.sub ? 'on' : ''}" data-sub="">All</button>${SUBS[type].list.map(([n]) => n).sort().map((n) => `<button class="chip ${S.sub === n ? 'on' : ''}" data-sub="${n}">${n}</button>`).join('')}</div>` : '';
  /* My rig has up to three setups (desks). The first is where this PC stands and keeps its gear with the parts of this PC;
     the other two are kept apart. Every computer of My Computers stands at one of them (c.rig; the first when nothing is chosen). */
  const RIG_KEYS = /^(monitor:|gear$|keyboard$|mouse$|desk$|chair$|headset$|speaker$|webcam$)/;
  const RIGS = (() => { const r = load('twb-hw-rigs', {}) || {}; return { sel: [0, 1, 2].includes(r.sel) ? r.sel : 0, view: r.view === 'all' ? 'all' : 'desk', names: [0, 1, 2].map((i) => String((r.names || [])[i] || '')),
    sets: [null, 1, 2].map((i) => { if (!i) return null; const x = (r.sets || [])[i]; return x ? { ...x, monitors: Array.isArray(x.monitors) ? x.monitors : [], gear: Array.isArray(x.gear) ? x.gear : [] } : null; }) }; })();
  const rigAt = (i) => (i ? RIGS.sets[i] || { monitors: [], gear: [] } : S.pick);
  const RP = () => { if (!RIGS.sel) return S.pick; return RIGS.sets[RIGS.sel] || (RIGS.sets[RIGS.sel] = { monitors: [], gear: [] }); };
  const saveRigs = () => save('twb-hw-rigs', RIGS);
  const saveRig = () => { save('twb-hw-mypick', S.pick); saveRigs(); };
  const seenMon = () => (RIGS.sel ? [] : (S.mine && S.mine.monitors) || []);        // the screens Windows sees are at the first one
  const holder = (k) => (S.tab === 'rig' && RIG_KEYS.test(k) ? RP() : S.pick);
  const locked = () => !!(S.tab === 'rig' ? RP().rigLocked : S.pick.locked);
  const getPick = (k) => { const v = k.startsWith('monitor:') ? holder(k).monitors[+k.slice(8)] : k.startsWith('ramset:') ? S.pick.ramSets[+k.slice(7)] : k === 'other' || k === 'gear' ? null : holder(k)[k]; return v && !v.none ? v : null; };
  function setPick(k, v) {
    if (k.startsWith('monitor:')) { const i = +k.slice(8); if (v) holder(k).monitors[i] = v; else holder(k).monitors.splice(i, 1); }
    else if (k.startsWith('ramset:')) { const i = +k.slice(7); if (v) S.pick.ramSets[i] = { ...v, kits: (S.pick.ramSets[i] && S.pick.ramSets[i].kits) || 1 }; else S.pick.ramSets.splice(i, 1); }
    else if (k === 'other' || k === 'gear') { if (v) holder(k)[k].push(v); }
    else if (v) holder(k)[k] = v; else delete holder(k)[k];
    saveRig();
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
    if (L && L.querySelector('.hw-shopurl') && S.shopQ) { const i = L.querySelector('.hw-shopurl'); if (!i.value) { i.value = S.shopQ; if (S.shopFocus) { i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); } } shopResults(); }
    if (S.my) showCombo();
    return S.parts[kind];
  }
  const need = (...kinds) => kinds.forEach((k) => loadParts(k));
  const loadingAny = () => Object.values(S.loading).some(Boolean);

  /* ---------- this PC → a model (drawn flat in My PC, in 3D in Dream build) ---------- */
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
      case: caseModel(S.pick.case),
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

  /* ---------- My PC, drawn flat ---------- */
  function mount2d(host, model, key = 'pc') {
    if (!host || !window.HwPc2d) return;
    if (viewer && viewerFor !== key) { viewer.dispose(); viewer = null; }
    if (!viewer || viewerFor !== key || !host.contains(viewer.el)) {
      if (viewer) viewer.dispose();
      viewer = window.HwPc2d.create(host); viewer.el = host.querySelector('.pc2d-wrap'); viewerFor = key;
      host.addEventListener('hw-hover', (e) => { L && L.querySelectorAll('[data-part]').forEach((r) => r.classList.toggle('hl', r.dataset.part === e.detail)); });
    }
    viewer.set(model);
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
      const room = S.pick.case && +S.pick.case.gpuMax;                // your case: only cards that fit in it
      S.parts.gpu.forEach((p) => { if (!p.chip || d.PRO_GPU.test(p.chip) || !d.recent('gpu', p) || (room && p.len && p.len > room)) return; const k = d.gpuKey(p.chip); if (!k) return; const o = chips.get(k); if (!o || p.n.length < o.n.length) chips.set(k, p); });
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
          extra: (room && p.len ? `${p.len} mm long — fits your case (room for ${room} mm). ` : '') + (psuNew ? `Your ${psu.w} W power supply is too small for it — this card wants about ${wantW} W` : psu && psu.w ? `Your ${psu.w} W power supply is enough (it wants about ${wantW} W)` : `Your power supply should give about ${wantW} W`) });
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
          pct: Math.round((sc / cur.cpuS - 1) * 100), why: `A new base for years: ${p.c} cores, DDR5 memory and a ${String(board.chip || '').replace(/^(AMD|Intel) /, '')} board`,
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
    // the other main parts: power supply, fans, cooler, motherboard, case
    const PK = S.pick, one = (kind, ok, good) => (S.parts[kind] || []).filter((x) => ok(x) && d.recent(kind, x)).sort((a, b) => Math.abs(d.price(kind, a) - good) - Math.abs(d.price(kind, b) - good))[0];
    const wattNow = d.psuFor(cur.gpuS), oldPsu = PK.psu && +PK.psu.w;
    if (oldPsu && oldPsu < wattNow) {
      const p = (S.parts.psu || []).filter((x) => x.w >= wattNow && x.w <= wattNow + 150 && /gold/i.test(x.eff || '')).sort((a, b) => d.price('psu', a) - d.price('psu', b))[0];
      if (p) cand.push({ cat: 'psu', title: `${p.w} W power supply`, example: p.n, price: d.price('psu', p), gain: 0.3, why: `Yours gives ${oldPsu} W; your graphics card wants about ${wattNow} W for the whole PC`, extra: 'Too little power makes a PC restart in the middle of a game' });
    }
    const fanN = (pos) => { const f = FANS.find((x) => x[1] === pos); return PK.fanQ[pos] != null ? +PK.fanQ[pos] : f[3]; }, fanKnown = ['front', 'rear', 'top'].some((x) => PK.fanQ[x] != null);
    const inN = fanN('front'), outN = fanN('rear') + fanN('top'), wantF = Math.max(0, 2 - inN) + (outN ? 0 : 1);
    if (fanKnown && wantF) {
      const size = Number((PK.case && PK.case.fan) || 0) === 140 ? 140 : 120, p = one('fan', (x) => x.size === size && (x.q || 1) === 1, 15) || { n: `${size} mm PWM case fan` };
      cand.push({ cat: 'fan', title: `${wantF > 1 ? wantF + '× ' : ''}${size} mm case fan${wantF > 1 ? 's' : ''}`, example: p.n, price: 15 * wantF, gain: 0.06, why: inN < 2 ? `You have ${inN || 'no'} fan${inN === 1 ? '' : 's'} blowing in — two keep the graphics card and processor cooler, so they hold their speed` : 'Nothing blows the warm air out — one fan at the back does', extra: 'Front fans blow in, the rear fan blows out' });
    }
    const hot = S.mine && S.mine.cpuTemp >= 80, tdp = +cpu.tdp || 0, cl = PK.cooler, weak = cl && !cl.water && cl.h && cl.h < 130 && tdp >= 105;
    if (hot || weak) {
      const room = PK.case && +PK.case.coolMax, p = one('cooler', (x) => !x.water && x.h >= 140 && (!room || x.h <= room) && (!x.socks || !x.socks.length || !cur.sock || x.socks.map(sockKey).includes(cur.sock)), 45);
      if (p) cand.push({ cat: 'cooler', title: 'A bigger CPU cooler', example: p.n, price: d.price('cooler', p), gain: 0.12, why: hot ? `The processor is at ${Math.round(S.mine.cpuTemp)} °C — a better cooler lets it keep its top speed` : `Yours is ${cl.h} mm tall; a ${tdp} W processor does better with a big one`, extra: room ? `${p.h} mm tall — fits your case (room for ${room} mm)` : 'Check how tall a cooler your case takes' });
    }
    const chip = String((S.mine && S.mine.board && S.mine.board.model) || '');
    if (/\b(A320|A520|A620|H[3-8]10)/i.test(chip) && cpu.cores >= 8 && cur.sock) {
      const ddr = 'DDR' + (ram.ddr || 4), p = one('board', (x) => sockKey(x.sock) === cur.sock && x.ddr === ddr && /^(ATX|Micro ATX)$/.test(x.ff) && /\b[BXZ]\d{3}/.test(x.chip || ''), 140);
      if (p) cand.push({ cat: 'board', title: `${p.chip} motherboard`, example: p.n, price: d.price('board', p), gain: 0.05, why: `Yours is a budget board; ${cpu.cores} cores run steadier with stronger power parts`, extra: `Same socket (${p.sock}) and ${ddr}, so your processor and memory move over` });
    }
    const myLen = g && !g.integrated ? g.len : 0;
    if (PK.case && +PK.case.gpuMax && +PK.case.gpuMax < Math.max(290, myLen)) {
      const p = one('case', (x) => +x.gpuMax >= 350 && /mid tower/i.test(x.ff || ''), 90);
      if (p) cand.push({ cat: 'case', idea: +PK.case.gpuMax >= Math.max(260, myLen), title: 'A roomier case', example: p.n, price: d.price('case', p), gain: 0.03, why: `Yours takes graphics cards up to ${PK.case.gpuMax} mm — many fast cards are longer`, extra: `Room for ${p.gpuMax} mm` });
    }
    // pick: first the main parts, then what is left goes to storage — the set of upgrades (one of each kind) with the most gain inside the budget; cheaper wins a tie
    cand.forEach((c) => (c.value = c.gain / c.price));
    const kinds = (c) => c.cat === 'platform' ? ['platform', 'cpu', 'board', 'ram', 'ram2'] : c.cat === 'gpu' && c.parts ? ['gpu', 'psu'] : c.cat === 'ram' ? ['ram', 'ram2'] : c.cat === 'ram2' ? ['ram2', 'ram'] : [c.cat];
    const groups = {};
    cand.filter((c) => c.price <= B && c.cat !== 'ssd' && !c.idea).forEach((c) => (groups[c.cat] = groups[c.cat] || []).push(c));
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
    const drive = cand.filter((c) => c.cat === 'ssd' && c.price <= B - best.price).sort((a, b) => b.gain - a.gain)[0];
    if (drive) { best.set.push(drive); best.price += drive.price; }
    const picks = best.set.sort(mainFirst);
    const left = B - best.price;
    // the single biggest jump the budget allows
    const biggest = cand.filter((c) => c.price <= B).sort((a, b) => b.gain - a.gain)[0];
    const main = mainParts({ cpu, g, ram, disks, cur, need, picks, cand, wattNow, oldPsu, inN, outN, fanKnown, hot });
    return { cur, cpu, g, ram, main, picks, biggest, left, all: cand, tips: freeTips(cpu, ram, g, disks) };
  }
  /* what is inside the PC always comes first, in this order; drives after it, then everything outside */
  const MAIN = [['cpu', 'Processor', ['cpu', 'platform']], ['gpu', 'Graphics card', ['gpu']], ['ram', 'Memory', ['ram', 'ram2', 'platform']], ['board', 'Motherboard', ['board', 'platform']], ['psu', 'Power supply', ['psu']], ['fan', 'Case fans', ['fan']], ['cooler', 'CPU cooler', ['cooler']], ['case', 'Case', ['case']], ['ssd', 'Storage', ['ssd']]];
  const mainAt = (c) => { const i = MAIN.findIndex((m) => m[2].includes(c.cat)); return i < 0 ? 99 : i; };
  const mainFirst = (a, b) => mainAt(a) - mainAt(b) || b.gain - a.gain;
  // every main part in a line: an upgrade for this budget, fine as it is, worth saving for, or not told yet
  function mainParts(x) {
    const PK = S.pick, d = D(), has = { cpu: x.cpu.name, gpu: x.g ? x.g.name : 'Built-in graphics', ram: x.ram.gb ? `${x.ram.gb} GB ${x.ram.type} · ${many(x.ram.sticks, 'stick')}` : '', board: S.mine && S.mine.board && S.mine.board.model, psu: PK.psu && PK.psu.n, fan: x.fanKnown ? `${x.inN} blowing in, ${x.outN} blowing out` : '', cooler: PK.cooler && PK.cooler.n, case: PK.case && PK.case.n, ssd: x.disks.map((y) => `${gb(y.size)} ${y.label}`).join(' + ') };
    const fine = { cpu: x.cur.cpuS < 105 && x.need.cpu >= 0.4 ? 'No faster one fits your motherboard: a new one means a new board and memory too' : 'Fast enough for this use', gpu: x.need.gpu < 0.2 ? 'Hardly matters for this use' : 'Among the fast ones already', ram: x.ram.gb && x.ram.gb < x.need.ramGb * 0.95 ? `${x.need.ramGb} GB would be better for this use` : `Enough for this use (${x.need.ramGb} GB wanted)`, board: 'Fits your processor — no speed to win here', psu: x.oldPsu ? `Enough: about ${x.wattNow} W is wanted` : '', fan: 'Air goes in and out', cooler: x.hot ? '' : S.mine && S.mine.cpuTemp ? `Processor at ${Math.round(S.mine.cpuTemp)} °C now` : 'No sign of trouble', case: 'Your parts fit', ssd: 'Fast, with room left' };
    return MAIN.map(([k, name, cats]) => {
      const pick = x.picks.find((c) => cats.includes(c.cat)) || (k === 'psu' && x.picks.filter((c) => c.cat === 'gpu' && c.parts).map((c) => ({ title: `${c.parts[1][0]}, together with the graphics card` }))[0]), later = pick || (k === 'gpu' && x.need.gpu < 0.2) ? null : x.cand.filter((c) => cats.includes(c.cat) && c.cat !== 'platform').sort((a, b) => a.price - b.price)[0];
      if (pick) return { k, name, has: has[k], st: 'up', txt: pick.title };
      if (!has[k]) return { k, name, has: '', st: 'ask', txt: 'Choose yours in My Computers, then the book can judge it' };
      if (later) return { k, name, has: has[k], st: 'save', txt: later.price > +S.budget ? `Next step: ${later.title}, from ≈ ${money(later.price)}` : `Could be better (${later.title}), but the money does more elsewhere` };
      return { k, name, has: has[k], st: 'ok', txt: fine[k] };
    });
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
    const u = S.use, top = [...r.picks].sort((a, b) => b.gain - a.gain)[0];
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
    const buy = top ? ` With ${money(S.budget)}, the biggest step is ${top.cat === 'platform' ? 'a new processor, motherboard and memory' : top.title}${top.pct > 0 ? ` (about ${top.pct}% faster where it counts)` : ''}.`
      : ` ${money(S.budget)} doesn’t buy a bigger part yet — the small buys and free tips below still help${r.biggest ? `, and saving up for ${r.biggest.title} gives the most` : ''}.`;
    return lines + buy;
  }
  // everything set up in My PC, as short [label, text] lines: the case, cooler, fans, memory kits and added parts too
  function myPcLines() {
    const out = [], fans = FANS.map(([k, pos, label, def]) => { const q = S.pick.fanQ[pos] != null ? S.pick.fanQ[pos] : def; return q ? `${q}× ${S.pick[k] ? S.pick[k].n : 'case fan'} (${pos})` : ''; }).filter(Boolean);
    if (S.mine && S.mine.board && S.mine.board.model) out.push(['Motherboard', [S.mine.board.maker, S.mine.board.model].filter(Boolean).join(' ')]);
    if (S.pick.ramSets.length) out.push(['Memory kits', S.pick.ramSets.map((x) => `${(x.kits || 1) > 1 ? x.kits + '× ' : ''}${x.n}`).join(', ')]);
    if (S.pick.case) out.push(['Case', S.pick.case.n]);
    if (S.pick.psu) out.push(['Power supply', S.pick.psu.n]);
    if (S.pick.cooler) out.push(['CPU cooler', S.pick.cooler.n]);
    if (fans.length) out.push(['Case fans', fans.join(', ')]);
    S.pick.other.forEach((o) => out.push([KIND_NAME[o.k] || o.t || 'Other part', o.n]));
    return out;
  }
  function aiPrompt(r) {
    const disks = myDisks().map((d) => `${d.label} ${gb(d.size)}`).join(', ');
    const more = myPcLines().filter(([k]) => k !== 'Motherboard' && k !== 'Power supply' && k !== 'CPU cooler').map(([k, v]) => `${k.toLowerCase()} ${v}`).join('; ');
    return `I want to upgrade my PC for ${USE_TXT[S.use]} with a budget of ${money(S.budget)} (US dollars). My PC: processor ${r.cpu.name || 'unknown'}; graphics card ${r.g ? r.g.name : 'built-in graphics'}; `
      + `memory ${r.ram.gb} GB ${r.ram.type} in ${r.ram.sticks} stick(s) at ${r.ram.mhz || '?'} MT/s; motherboard ${(S.mine && S.mine.board && S.mine.board.model) || 'unknown'}; storage ${disks || 'unknown'}`
      + `${S.pick.psu ? `; power supply ${S.pick.psu.n}` : ''}${S.pick.cooler ? `; CPU cooler ${S.pick.cooler.n}` : ''}${more ? '; ' + more : ''}. `
      + 'Count all of these parts in: check that what you suggest fits my case, motherboard, power supply and cooler. '
      + 'Put the main parts inside the PC first, in this order: processor, graphics card, memory, motherboard, power supply, fans, coolers, case; only after them storage, then peripherals and accessories outside the PC. '
      + 'What should I upgrade to get the biggest gain for the least money? Name specific parts that fit my PC, today’s typical prices, and a short reason for each.';
  }

  /* ---------- Drivers: every part of My PC and My rig ---------- */
  function drvParts() {
    const out = [], m = S.mine || {};
    const add = (group, kind, label, name, maker, extra) => { if (name) out.push({ key: `${kind}:${out.length}:${name}`.slice(0, 120), group, kind, label, name, maker: maker || '', ...(extra || {}) }); };
    ((m.gpus) || []).filter((g) => g.model).forEach((g) => add('pc', 'gpu', 'Graphics', g.model, g.vendor));
    if (m.cpu && m.cpu.name) add('pc', 'cpu', 'Chipset', myCpu().name, '');
    if (m.board && m.board.model) add('pc', 'board', 'Motherboard', [m.board.maker, m.board.model].filter(Boolean).join(' '), m.board.maker, { model: m.board.model });
    myDisks().forEach((d) => add('pc', 'disk', 'Drive', d.name, ''));
    if (S.pick.ramSets.length) S.pick.ramSets.forEach((x) => add('pc', 'ram', 'Memory', x.n, ''));
    else if (m.ram && m.ram[0] && m.ram[0].maker) add('pc', 'ram', 'Memory', `${m.ram[0].maker} ${m.ram[0].type || ''} memory`.trim(), m.ram[0].maker);
    if (S.pick.cooler) add('pc', 'cooler', 'CPU cooler', S.pick.cooler.n, '');
    if (S.pick.case) add('pc', 'case', 'Case', S.pick.case.n, '');
    FANS.forEach(([k]) => { if (S.pick[k]) add('pc', 'fan', 'Fans', S.pick[k].n, ''); });
    if (S.pick.psu) add('pc', 'psu', 'Power supply', S.pick.psu.n, '');
    S.pick.other.forEach((o) => add('pc', o.k === 'free' ? 'part' : String(o.k || 'part').split(':').pop().toLowerCase(), KIND_NAME[o.k] || o.t || 'Part', o.n, ''));
    const seenMon = (m.monitors) || [];
    for (let i = 0; i < Math.max(seenMon.length, S.pick.monitors.length); i++) { const pk = S.pick.monitors[i], w = seenMon[i]; add('rig', 'monitor', 'Monitor', pk && !pk.none ? pk.n : w ? w.name : '', ''); }
    [['keyboard', 'keyboard', 'Keyboard'], ['mouse', 'mouse', 'Mouse'], ['headset', 'headset', 'Headset'], ['speaker', 'speaker', 'Speakers'], ['webcam', 'webcam', 'Webcam']]
      .forEach(([k, kind, label]) => { if (S.pick[k] && !S.pick[k].none) add('rig', kind, label, S.pick[k].n, ''); });
    S.pick.gear.forEach((o) => { const t = KIND_NAME[o.k] || o.t || 'Gear'; if (!/desk|chair|pad|stand|mount/i.test(t)) add('rig', t.toLowerCase(), t, o.n, ''); });
    return out;
  }
  function drvLeft() { return window.TwbDrivers ? window.TwbDrivers.left(drvParts()) : '<p class="muted-s">Drivers are not available.</p>'; }

  /* ---------- dream build ---------- */
  const SLOTS = [['case', 'case', 'Case'], ['cpu', 'cpu', 'Processor (CPU)'], ['cooler', 'cooler', 'CPU cooler'], ['board', 'board', 'Motherboard'], ['ram', 'ram', 'Memory (RAM)'],
    ['gpu', 'gpu', 'Graphics card'], ['storage', 'storage', 'Storage'], ['storage2', 'storage', 'Second drive'], ['psu', 'psu', 'Power supply'],
    // at the desk: the database's own lists, or one type from its "other parts"
    ['monitor', 'monitor', 'Monitor'], ['monitor2', 'monitor', 'Second monitor'], ['keyboard', 'keyboard', 'Keyboard'], ['mouse', 'mouse', 'Mouse'],
    ['headset', 'other:Headphones', 'Headset'], ['speaker', 'other:Speakers', 'Speakers'], ['webcam', 'other:Webcam', 'Webcam'], ['chair', 'other:Chair', 'Chair'], ['desk', 'other:Desk', 'Desk']];
  const DESK = 'monitor';                                       // the first slot of the desk group
  const kindOf = (slot) => (SLOTS.find((x) => x[0] === slot) || [])[1];
  const baseKind = (kind) => String(kind || '').split(':')[0];
  const typeOf = (kind) => String(kind || '').split(':')[1] || '';
  let dr = S.dream;
  // Hardware › My Computers: another computer's parts are chosen with the same lists as a dream build
  const C = () => window.TwbComputers;
  const other = () => (S.tab === 'pc' && C() ? C().get(C().data.sel) : null);
  const useBuild = () => { const c = other(); dr = c ? c.parts : S.dream; };
  const saveDr = () => { if (dr === S.dream) save('twb-hw-dream', S.dream); else C().save(); };
  // more parts, as many as you like: inside the PC (sound card, extra fans, more memory…) and at the desk (microphone, lights…)
  dr.parts = Array.isArray(dr.parts) ? dr.parts : []; dr.gear = Array.isArray(dr.gear) ? dr.gear : [];
  if (dr.extra) { dr.gear.push({ ...dr.extra, k: dr.extra.k || 'other' }); delete dr.extra; saveDr(); }
  const extraPrice = (o) => o.free ? 0 : (D().price(o.k === 'free' ? 'other' : o.k, o) || 0) * (o.q2 || 1);
  const extrasTotal = () => [...dr.parts, ...dr.gear].reduce((a, o) => a + extraPrice(o), 0);
  // the search list for "Add a part" (inside the PC) or "Add more" (at the desk)
  function multiList(which, q, attrPick, attrFree) {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const kinds = which === 'gear' ? GEAR_KINDS : PC_KINDS, types = which === 'gear' ? GEAR_TYPES : PC_TYPES;
    const got = ['other', ...kinds].filter((k) => S.parts[k]);
    const l = [];
    if (words.length) for (const k of ['other', ...kinds]) { for (const x of S.parts[k] || []) { if ((k !== 'other' || types.includes(x.t)) && words.every((w) => x._l.includes(w))) l.push([k, x]); } }
    const total = l.length; l.length = Math.min(l.length, S.lim);
    return `<ul class="list hw-opts">${words.length ? `<li ${attrFree}="1"><b>Add “${esc(q.trim())}”</b><small>as you typed it</small></li>` : ''}${l.map(([k, x]) => `<li ${attrPick}="${k}:${S.parts[k].indexOf(x)}"><b>${esc(x.n)}</b><small>${esc((k === 'other' ? x.t : KIND_NAME[k]) + (attrPick === 'data-dother' ? ' · ≈ ' + money(D().price(k, x)) : ''))}</small></li>`).join('')
      || `<li class="empty">${got.length < kinds.length + 1 ? 'Getting the lists…' : words.length ? 'Nothing in the lists — add it as you typed it' : 'Type to search'}</li>`}${moreLi(total)}</ul>`;
  }
  function dreamExtras(which) {
    const list = dr[which], slot = 'd' + which, open = S.slot === slot;
    const rows = list.map((o, i) => `<div class="hw-slot" data-ex="${which}:${i}"><span class="hw-sl">${esc(KIND_NAME[o.k] || o.t || 'Other')}</span>
      <span class="hw-pick hw-exn"><b>${esc(o.n)}</b><small>${esc(o.free ? 'your own' : specLine(o.k, o))}</small></span>
      <select class="hw-fanq hw-exq" data-ex="${which}:${i}" title="How many">${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${(o.q2 || 1) === n ? 'selected' : ''}>${n}×</option>`).join('')}</select>
      <span class="hw-pr">${S.tab === 'pc' ? '' : extraPrice(o) ? '≈ ' + money(extraPrice(o)) : o.free ? 'your own' : ''}</span>
      <button class="del show hw-exdel" data-ex="${which}:${i}" title="Remove">×</button></div>`).join('');
    const label = which === 'gear' ? 'Add more' : 'Add a part', hint = which === 'gear' ? 'microphone, mouse pad, lights, console…' : 'sound card, network card, fans, more memory…';
    return rows + `<div class="hw-slot ${open ? 'open' : ''}" data-slot="${slot}"><span class="hw-sl">${label}</span>
      <button class="hw-pick"><span class="muted-s">+ ${hint}</span></button><span class="hw-pr"></span></div>
      ${open ? `<div class="hw-combo"><input class="hw-q" type="search" placeholder="Search ${which === 'gear' ? HINT.gear : HINT.other}" value="${esc(S.slotQ)}" spellcheck="false">${multiList(which, S.slotQ, 'data-dother', 'data-dfree')}</div>` : ''}`;
  }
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
    const drv = ['storage', 'storage2'].map((k) => dr[k]).filter(Boolean).map((s) => ({ kind: s.nvme ? 'nvme' : s.type === 'HDD' ? 'hdd' : 'ssd', name: s.n, lines: s.free ? [] : [s.cap >= 1000 ? s.cap / 1000 + ' TB' : s.cap + ' GB', s.if] })).map((d, i) => { const s = [dr.storage, dr.storage2].filter(Boolean)[i]; return s.free ? { ...d, kind: /nvme|m\.2/i.test(s.n) ? 'nvme' : /hdd|hard/i.test(s.n) ? 'hdd' : 'ssd' } : d; });
    return {
      case: dr.case ? caseModel(dr.case) : { name: 'Pick a case', type: 'ATX Mid Tower', panel: 'Tempered Glass' },
      board: board ? { name: board.n, ff: board.ff, socket: board.sock, info: [board.chip, board.ddr, board.slots ? board.slots + ' memory slots' : ''].filter(Boolean).join(' · ') } : { name: 'Pick a motherboard', ff: 'ATX' },
      cpu: cpu ? { name: cpu.n, lines: cpu.free ? [] : [`${cpu.c} cores · ${cpu.t || ''} threads`, cpu.boost ? `Up to ${cpu.boost} GHz` : '', cpu.arch, cpu.tdp ? `${cpu.tdp} W` : ''] } : { name: 'Pick a processor' },
      cooler: cooler ? { name: cooler.n, aio: !!cooler.water, size: cooler.rad, h: cooler.h, lines: cooler.free ? [] : [cooler.water ? `${cooler.rad || ''} mm water cooler` : `${cooler.h || '?'} mm tall air cooler`, cooler.noise ? `From ${cooler.noise} dB` : ''] } : { name: 'Pick a cooler' },
      ram: ram ? { name: ram.n, count: ram.q || 2, slots: (board && board.slots) || 4, lines: ram.free ? [] : [`${ram.cap} GB ${ram.ddr}`, ram.spd ? `${ram.spd} MT/s` : '', ram.cl ? `CL${ram.cl}` : ''] } : { count: 0 },
      gpu: gpu ? { name: gpu.n, length: gpu.len, slots: gpu.slots, lines: [gpu.chip, gpu.mem ? `${gpu.mem} GB ${gpu.mt || ''}` : '', gpu.tdp ? `${gpu.tdp} W` : '', gpu.len ? `${gpu.len} mm long` : ''] } : null,
      drives: drv,
      psu: psu ? { name: psu.n, lines: psu.free ? [] : [`${psu.w} W`, psu.eff, psu.mod] } : { name: 'Pick a power supply' },
      fans: null, keepSide: false
    };
  }
  const total = () => SLOTS.reduce((a, [slot, kind]) => a + (dr[slot] ? D().price(kind, dr[slot]) || 0 : 0), 0) + extrasTotal();
  const priceLink = (name) => myShop().tpl.replace('{q}', encodeURIComponent(name));
  const shopPane = () => { const sh = myShop(), l = shopList();
    return `<section class="pane hw-shop"><div class="pane-head"><h3>Your shop</h3><span class="muted-s">${LOC.country ? `${esc(LOC.country)} · prices in ${esc(LOC.cur)}` : 'prices in US dollars'}</span></div><div class="pane-body">
      <div class="frm two"><label>Prices from<select class="hw-shopsel">${l.map(([n, t]) => `<option value="${esc(t)}" ${t === sh.tpl ? 'selected' : ''}>${esc(n)}</option>`).join('')}${l.some(([, t]) => t === sh.tpl) ? '' : `<option value="${esc(sh.tpl)}" selected>${esc(sh.name)}</option>`}</select></label>
        <label>Or your own shop<span class="hw-shoprow"><input class="hw-shopurl" placeholder="Type a part (Ryzen 9 9950X, RTX 5080…) or paste a shop link" spellcheck="false" autocomplete="off"><button class="chip hw-shopset">Use</button></span><div class="hw-shopres" hidden></div></label></div>
      <small class="muted-s hw-shopmsg">${LOC.country ? `From the town on the Main page (${esc(LOC.country)}). ` : 'Set your town on the Main page to get prices in your currency and your country’s shops. '}Every “Prices ↗” opens ${esc(sh.name)}.</small></div></section>`; };

  /* ---------- the shop box: type a part → a short list of matching parts with prices, and a button for each of your shops ---------- */
  const SHOP_KINDS = ['cpu', 'gpu', 'ram', 'storage', 'board', 'psu', 'cooler', 'case', 'fan'];
  const SHOP_KN = { cpu: 'Processor', gpu: 'Graphics card', ram: 'Memory', storage: 'Drive', board: 'Motherboard', psu: 'Power supply', cooler: 'Cooler', case: 'Case', fan: 'Fan' };
  // short ways people write parts: r9 → ryzen 9, 4080s → 4080 super, ti → ti
  const shopWords = (q) => String(q || '').toLowerCase()
    .replace(/\br([3579])\b/g, 'ryzen $1').replace(/\bi([3579])\s+(?=\d)/g, 'i$1-').replace(/\b(\d{4})s\b/g, '$1 super').replace(/\b(\d{4})ti\b/g, '$1 ti')
    .split(/[\s,]+/).filter(Boolean);
  function shopFind(q) {
    const w = shopWords(q); if (!w.length) return [];
    const out = [];
    for (const k of SHOP_KINDS) for (const x of S.parts[k] || []) {
      const l = x._l || '';
      // every word must be in the name (a number may start a longer one: 9950 finds 9950X and 9950X3D)
      if (!w.every((t) => (/^\d/.test(t) ? new RegExp('(^|[^0-9])' + t.replace(/[^0-9a-z]/g, '')).test(l) : l.includes(t)))) continue;
      const exact = w.every((t) => new RegExp('(^|[^a-z0-9])' + t.replace(/[^0-9a-z-]/g, '') + '($|[^a-z0-9])').test(l));
      out.push({ k, x, score: (exact ? 0 : 1) + l.length / 400 + (x.y ? (2026 - x.y) / 50 : 0.2) });
    }
    return out.sort((a, b) => a.score - b.score);
  }
  function shopResults() {
    const box = L && L.querySelector('.hw-shopres'), inp = L && L.querySelector('.hw-shopurl'); if (!box || !inp) return;
    const q = inp.value.trim();
    if (q.length < 2 || /^https?:|\.[a-z]{2,}(\/|$)/i.test(q)) { box.hidden = true; box.innerHTML = ''; return; }
    const missing = SHOP_KINDS.filter((k) => !S.parts[k]);
    missing.forEach((k) => loadParts(k));
    const all = shopFind(q), list = all.slice(0, S.shopLim || 8), shops = shopList(), mine = myShop();
    const btns = (name) => shops.map(([n, t]) => `<a class="hw-sbtn ${t === mine.tpl ? 'on' : ''} ${S.look && S.look.shop === n && S.look.q === name ? 'cur' : ''}" data-look="${esc(n)}" data-q="${esc(name)}" data-go="${esc(t.replace('{q}', encodeURIComponent(name)))}" title="See what ${esc(n)} sells for ${esc(name)}, with prices">${esc(n)}</a>`).join('');
    box.hidden = false;
    // right under the box, across the whole “Your shop” pane
    let y = inp.offsetHeight, n = inp; const body = box.offsetParent;
    while (n && n !== body) { y += n.offsetTop; n = n.offsetParent; }
    box.style.top = (y + 4) + 'px';
    box.innerHTML = (list.length ? list.map(({ k, x }) => { const pr = D().price(k, x), spec = specLine(k, x);
      return `<div class="hw-sr" data-go="${esc(mine.tpl.replace('{q}', encodeURIComponent(x.n)))}" title="Open ${esc(x.n)} in ${esc(mine.name)}">
        <span class="hw-srk">${SHOP_KN[k] || k}</span><span class="hw-srn"><b>${esc(x.n)}</b>${spec ? `<small>${esc(spec)}</small>` : ''}</span>${pr ? `<span class="hw-srp">≈ ${money(pr)}</span>` : ''}
        <span class="hw-srb">${btns(x.n)}</span></div>`; }).join('') + (all.length > list.length ? `<div class="hw-sr0 hw-more" data-shopmore="1">▾ Show ${Math.min(8, all.length - list.length)} more <small>(${list.length} of ${all.length})</small></div>` : '')
      : `<div class="hw-sr0">${missing.length ? 'Looking through the parts list…' : `No part called “${esc(q)}” in the book’s list — search your shops for it:`}</div>`)
      + lookHtml()
      + `<div class="hw-srall"><span>Search every shop for “${esc(q)}”:</span>${btns(q)}</div>
      <small class="hw-srnote">≈ prices are typical prices in ${esc(LOC.cur || 'USD')} from the book’s parts list; the shop shows today’s price.</small>`;
  }

  // what one shop sells for a part, read by the book: price-comparison sites show the 5 cheapest, shops their 5 best matches
  const PRO = /xeon|epyc|threadripper|opteron|\b(w[3579]-\d|w790|wrx\d+|trx\d+|c[67]\d\d|sp[356]|str5|lga ?(2066|3647|4189|4677)|s?trx4|tr[45])\b|radeon pro|quadro|\brtx (pro )?[a-z]?\d{4} (ada|blackwell)|\brtx a\d{3,4}|\brtx pro|arc pro|tesla|\b(h|l|a)\d{2,3}\b.*(gb|pcie)|\becc\b|registered|rdimm|lrdimm|\bu\.[23]\b|enterprise|data ?center|\bdc p|\bpm\d{4}|micron 7[45]\d0|kioxia cm|server|workstation|\bws\b|rack|\b[1-4]u\b|supermicro|tyan|sage|redundant/i;
  const PRICE_SITES = /prisjakt|pricerunner|hintaopas|geizhals|tweakers|pcpartpicker|staticice/i;
  function lookHtml() {
    const L0 = S.look; if (!L0) return '';
    if (L0.busy) return `<div class="hw-look"><div class="hw-lookh"><b>${esc(L0.shop)}</b><span>Reading ${esc(L0.shop)} for “${esc(L0.q)}”…</span></div><div class="hw-lookbar"><i></i></div></div>`;
    const cheap = PRICE_SITES.test(L0.shop);
    const words = shopWords(L0.q);
    let items = (L0.items || []).filter((x) => words.filter((w) => w.length > 1).every((w) => x.n.toLowerCase().includes(w.replace(/-/g, ' ')) || x.n.toLowerCase().includes(w)));
    if (items.length < 3) items = L0.items || [];
    items = cheap ? [...items].sort((a, b) => a.p - b.p).slice(0, 5) : items.slice(0, 5);
    const pr = (x) => `${x.p.toLocaleString(undefined, { maximumFractionDigits: 2 })}${x.c ? ' ' + x.c : ''}`;
    return `<div class="hw-look"><div class="hw-lookh"><b>${esc(L0.shop)}</b><span>${cheap ? 'The 5 cheapest' : `${items.length} it sells`} for “${esc(L0.q)}”</span><a class="hw-lookx" title="Close">×</a></div>
      ${L0.err ? `<p class="hw-lookerr">${esc(L0.err)}</p>` : items.length ? items.map((x, i) => `<div class="hw-li" ${x.u ? `data-go="${esc(x.u)}"` : ''} title="${x.u ? 'Open it in ' + esc(L0.shop) : ''}"><span class="hw-lin">${i + 1}</span><span class="hw-lit">${esc(x.n)}</span><b class="hw-lip">${esc(pr(x))}</b></div>`).join('') : '<p class="hw-lookerr">No prices could be read from the page — open the shop instead.</p>'}
      <a class="hw-lookopen" data-go="${esc(L0.url)}">Open the search in ${esc(L0.shop)} ↗</a></div>`;
  }
  async function look(shop, q, url, slot) {
    const a = api();
    if (!a || !a.shopLook) { window.open(url, '_blank'); return; }
    const redo = () => (slot ? paintLeft() : shopResults());
    S.look = { shop, q, url, slot, busy: true }; redo();
    try { const r = await a.shopLook(url); if (S.look && S.look.url === url) S.look = { shop, q, url, slot, items: r.items || [] }; }
    catch (e) { if (S.look && S.look.url === url) S.look = { shop, q, url, slot, items: [], err: String(e.message || e) }; }
    redo();
  }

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

  function paint() { useBuild(); paintTabs(); paintLeft(); paintRight(); paintSrc(); }
  function paintTabs() {
    const t = L && L.querySelector('.hw-tabs'); if (!t) return;
    t.innerHTML = TABS.map(([k, n]) => `<button class="chip ${S.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('');
  }
  function paintSrc() {
    const el = L && L.querySelector('.hw-src'); if (!el) return;
    const m = S.meta, busy = loadingAny() || S.updating;
    const when = m && m.at ? new Date(m.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    const err = Object.values(S.err).find(Boolean) || (m && m.err) || '';
    const acts = !S.mine ? '' : S.tab === 'pc' && C() && C().data.sel !== 'this' ? '' : S.tab === 'pc'
      ? `<button class="gold-btn sm hw-lock" data-which="pc">${S.pick.locked ? 'Unlock' : 'Lock PC'}</button>`
      : S.tab === 'rig' ? `<button class="gold-btn sm hw-lock" data-which="rig">${RP().rigLocked ? 'Unlock' : 'Lock rig'}</button>` : '';
    el.innerHTML = `${acts ? `<span class="hw-acts">${acts}</span>` : ''}<span class="hw-srcinfo"><span>${busy ? (S.meta ? 'Reading the parts list…' : 'Downloading the parts database (once a month, ~16 MB)…') : when ? `Parts database from ${esc(when)}${m.stale ? ' (the monthly update failed — using the saved copy)' : ''}` : 'Parts database: not downloaded yet'}
      ${err ? `<b class="bad"> · ${esc(err)}</b>` : ''}</span>
      <span>Parts: <a href="https://github.com/buildcores/buildcores-open-db" target="_blank">BuildCores OpenDB</a> · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank">CC BY-NC-SA 4.0</a>
      <button class="chip hw-upd" ${busy ? 'disabled' : ''} title="Download the newest parts now">Update now</button></span></span>`;
  }

  function paintLeft() {
    useBuild();
    const el = L && L.querySelector('.hw-left'); if (!el) return;
    const keep = document.activeElement && el.contains(document.activeElement) && document.activeElement.matches('input') ? document.activeElement.className : '';
    const pos = keep ? document.activeElement.selectionStart : 0;
    // keep where each list was scrolled to (redrawing would jump back to the top)
    const scrolls = [...el.querySelectorAll('.pane-body, .hw-opts')].map((x) => [x.closest('section') ? [...el.querySelectorAll('section')].indexOf(x.closest('section')) : -1, x.classList.contains('hw-opts'), x.scrollTop]);
    el.innerHTML = S.tab === 'pc' ? pcLeft() : S.tab === 'rig' ? rigLeft() : S.tab === 'drv' ? drvLeft() : S.tab === 'up' ? upLeft() : dreamLeft();
    L.querySelector('.planner').classList.toggle('hw-drv-on', S.tab === 'drv');
    const secs = [...el.querySelectorAll('section')];
    for (const [si, opts, top] of scrolls) { const sec = secs[si]; const x = sec && sec.querySelector(opts ? '.hw-opts' : '.pane-body'); if (x && top) x.scrollTop = top; }
    if (keep) { const i = el.querySelector('input.' + keep.split(' ').join('.')); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch {} } }
  }
  function paintRight() {
    useBuild();
    const el = R && R.querySelector('.hw-right'); if (!el) return;
    if (S.tab === 'pc' && C() && C().F) {
      // redrawn when the parts list arrives: keep the cursor where you are typing
      const a = el.contains(document.activeElement) && document.activeElement.matches('.mc-in') ? document.activeElement : null, q = a && (a.dataset.fs ? `[data-fs="${a.dataset.fs}"]` : `[data-fi="${a.dataset.fi}"]`), at = a && a.selectionStart;
      viewerFor = ''; el.innerHTML = C().form();
      if (q) { const i = el.querySelector(q); if (i) { i.focus({ preventScroll: true }); i.setSelectionRange(at, at); if (i.dataset.fs) compSuggest(i); } }
      return;
    }
    if (S.tab === 'pc' && other()) return paintOther(el);
    if (S.tab === 'pc') {
      // My PC is drawn flat, like My rig: the side panel view, to scale, with zoom (no 3D: far lighter on the PC)
      if (!el.querySelector('.hw-2d[data-for="pc"]')) el.innerHTML = view2dPane();
      if (!S.mine) { el.querySelector('.hw-2d').innerHTML = '<div class="hw-wait">Reading the parts in this PC…</div>'; return; }
      mount2d(el.querySelector('.hw-2d'), myModel());
    } else if (S.tab === 'up') {
      viewerFor = ''; el.innerHTML = upRight();
    } else if (S.tab === 'drv') {
      viewerFor = ''; el.innerHTML = window.TwbDrivers ? window.TwbDrivers.right(drvParts()) : '';
      if (window.TwbDrivers) window.TwbDrivers.markSeen();
    } else if (S.tab === 'rig') {
      viewerFor = ''; el.innerHTML = rigRight();
      if (!S.screens) loadScreens();
    } else {
      // drawn flat like My PC and My rig: through the side panel, to scale
      if (!el.querySelector('.hw-2d[data-for="dream"]')) el.innerHTML = view2dPane('dream', 'Dream build') + '<section class="pane hw-sum"></section>';
      el.querySelector('.hw-sum').innerHTML = dreamSum();
      mount2d(el.querySelector('.hw-2d'), dreamModel(), 'dream');
    }
  }
  // another computer: a desktop you gave parts is drawn like this PC, the rest as a picture of its type
  let delArmed = false;
  function compFacts(c) {
    const out = [['Type', c.type]];
    if (c.brand || c.model) out.push(['Brand and model', [c.brand, c.model].filter(Boolean).join(' ')]);
    SLOTS.slice(0, SLOTS.findIndex(([s]) => s === DESK)).forEach(([slot, kind, label]) => { const p = c.parts[slot]; if (p) out.push([label, p.n, p.free ? '' : specLine(kind, p)]); });
    c.parts.parts.forEach((o) => out.push([KIND_NAME[o.k] || o.t || 'Part', ((o.q2 || 1) > 1 ? o.q2 + '× ' : '') + o.n]));
    return out;
  }
  function paintOther(el) {
    const c = other(), drawn = c.type === 'Desktop' && ['case', 'cpu', 'gpu', 'board', 'cooler', 'psu'].filter((k) => c.parts[k]).length > 1;
    viewerFor = ''; el.innerHTML = C().view(c, compFacts(c), drawn, delArmed);
    if (!drawn) return;
    const m = dreamModel(), NAMES = { case: 'Case', board: 'Motherboard', cpu: 'Processor', cooler: 'CPU cooler', psu: 'Power supply' };
    for (const [k, n] of Object.entries(NAMES)) if (m[k] && /^Pick a /.test(m[k].name || '')) m[k] = { ...m[k], name: n };
    mount2d(el.querySelector('.hw-2d'), m, 'comp-' + c.id);
  }
  function otherLeft(c) {
    const n = SLOTS.findIndex(([s]) => s === DESK);
    return `<section class="pane grow"><div class="pane-head"><h3>Parts in ${esc(C().nameOf(c))}</h3><span class="muted-s">pick from the list, or type your own</span></div>
      <div class="pane-body hw-slots">${SLOTS.slice(0, n).map(([slot, kind, label]) => slotHtml(slot, kind, label)).join('')}${dreamExtras('parts')}</div></section>`;
  }
  // a typed name → the part in the database, when it is clearly one of them
  // (a processor is one product; a graphics card's chip is sold by many makers, so there only the full name counts)
  const partFrom = (kind, t) => { if (kind !== 'cpu' && kind !== 'gpu') return null; const hit = shopFind(t).filter((r) => r.k === kind), full = hit.find((r) => r.x._l === t.toLowerCase());
    const x = full ? full.x : kind === 'cpu' && /\d{3}/.test(t) && hit[0] && hit[0].score < 1 ? hit[0].x : null; if (!x) return null; const { _l, ...o } = x; return o; };
  function compSuggest(inp) {
    const ul = R.querySelector('.mc-sug'), k = inp.dataset.fs; if (!ul) return;
    if ((k === 'cpu' || k === 'gpu') && !S.parts[k] && !S.err[k]) loadParts(k);   // its redraw shows the suggestions
    const l = (k === 'cpu' || k === 'gpu') && inp.value.trim().length > 1 ? shopFind(inp.value).filter((r) => r.k === k).slice(0, 6) : [];
    ul.hidden = !l.length; ul.innerHTML = l.map(({ x }) => `<li data-sug="${esc(x.n)}" data-k="${k}"><b>${esc(x.n)}</b><small>${esc(specLine(k, x))}</small></li>`).join('');
    if (l.length) inp.closest('.mc-specs').insertBefore(ul, inp.closest('label').nextSibling);
  }
  // clicks and typing in My Computers, on either page; true when it was one of them
  function compClick(e) {
    const t = e.target, K = C(); if (S.tab !== 'pc' || !K) return false;
    const all = () => { S.slot = S.my = ''; S.slotQ = ''; delArmed = false; if (viewer) { viewer.dispose(); viewer = null; } viewerFor = ''; R.querySelector('.hw-right').innerHTML = ''; paint(); };
    const formed = () => ['cpu', 'gpu'].forEach((k) => loadParts(k));   // for the suggestions while you type
    const mine = compMine(), pen = t.closest('[data-edit]');
    if (pen) { K.open(pen.dataset.edit, mine); all(); formed(); return true; }
    if (t.closest('.mc-add')) { K.open('new', mine); all(); formed(); const i = R.querySelector('.mc-in'); if (i) i.focus({ preventScroll: true }); return true; }
    const card = t.closest('[data-comp]');
    if (card) { K.cancel(); K.data.sel = card.dataset.comp; K.save(); all(); return true; }
    const fk = t.closest('[data-fk]');
    if (fk && K.F) { K.F[fk.dataset.fk] = fk.dataset.v; K.F.err = ''; const y = R.querySelector('.pane-body').scrollTop; paintRight(); R.querySelector('.pane-body').scrollTop = y; return true; }
    const sg = t.closest('[data-sug]');
    if (sg && K.F) { K.F.spec[sg.dataset.k] = sg.dataset.sug; R.querySelector(`[data-fs="${sg.dataset.k}"]`).value = sg.dataset.sug; R.querySelector('.mc-sug').hidden = true; return true; }
    if (t.closest('.mc-save')) { if (K.done(partFrom)) all(); else paintRight(); return true; }
    if (t.closest('.mc-cancel')) { K.cancel(); all(); return true; }
    const c = other(); if (!c) return false;
    if (t.closest('.mc-del')) { if (!delArmed) { delArmed = true; paintRight(); setTimeout(() => { if (delArmed) { delArmed = false; if (other()) paintRight(); } }, 4000); } else { K.remove(c.id); all(); } return true; }
    if (t.closest('.mc-copy')) { if (navigator.clipboard) navigator.clipboard.writeText([`${K.nameOf(c)} (${c.use})`, ...compFacts(c).map(([k, v, s]) => `${k}: ${v}${s ? ` (${s})` : ''}`)].join('\n')); t.closest('.mc-copy').textContent = 'Copied'; return true; }
    return false;
  }
  const compMine = () => (S.mine ? { cpu: myCpu().name, host: S.mine.host || '' } : null);
  const view2dPane = (key = 'pc', title = 'This PC') => `<section class="pane grow hw-3dpane">
      <div class="pane-head"><h3>${title}</h3><span class="muted-s hw-desk-sub">seen through the side panel · drawn to scale · point at anything</span></div>
      <div class="hw-2d" data-for="${key}"></div>
      <div class="hw-hint">Scroll or + / − to zoom · drag to move when zoomed in · double-click to see all of it</div>
    </section>`;
  const view3dPane = (key, title) => `<section class="pane grow hw-3dpane">
      <div class="pane-head"><h3>${title}</h3><span class="hw-3dbtns"><button class="chip hw-side">Open side panel</button><button class="chip hw-spin">Spin</button><button class="chip hw-reset">Reset view</button></span></div>
      <div class="hw-3d" data-for="${key}"></div>
      <div class="hw-hint">Drag to turn · scroll to zoom · right-drag to move · point at a part for its name and specs</div>
    </section>`;

  /* ---- My PC ---- */
  function pcLeft() {
    if (!C()) return thisLeft();
    const c = other();
    return C().grid(compMine()) + (C().data.sel === 'new' ? '' : c ? otherLeft(c) : thisLeft());
  }
  function thisLeft() {
    const model = S.mine ? myModel() : null;
    const row = (id, k, n, sub) => `<li data-part="${esc(id)}"><span class="hw-k">${esc(k)}</span><span class="hw-n"><b>${esc(n)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></li>`;
    // parts you added sit with their own kind: a second drive under the drives, a sound card at the end
    let drv = myDisks().length;
    const added = (test) => S.pick.other.map((o, i) => [o, i]).filter(([o]) => test(o)).map(([o, i]) => addedRow(o, i, 'other', o.k === 'storage' ? 'drive-' + (drv++) : 'other-' + i)).join('');
    const same = (k) => added((o) => o.k === k);
    const parts = model ? [
      myPickRow('case', 'Case', 'Choose your case — the drawing uses its real size'), same('case'),
      row('cpu', 'Processor', model.cpu.name, model.cpu.lines.filter(Boolean).slice(0, 2).join(' · ')), same('cpu'),
      row('gpu', 'Graphics card', model.gpu ? model.gpu.name : 'Built-in graphics', model.gpu ? model.gpu.lines.filter(Boolean)[0] : ''), same('gpu'),
      row('ram', 'Memory', model.ram.name, model.ram.lines.filter(Boolean).slice(0, 2).join(' · ')), ramRows(), same('ram'),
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
  // the memory kits in the PC: each kind of stick its own row, with how many kits of it
  function ramRows() {
    const r = myRam(), sets = S.pick.ramSets, n = sets.length;
    const rows = sets.map((x, i) => myPickRow('ramset:' + i, n > 1 ? `Memory kit ${i + 1}` : 'Memory kit', '', null, null, '', true));
    rows.push(myPickRow('ramset:' + n, n ? 'Add memory' : 'Memory kit', n ? '+ Add another kind of memory stick…' : `Choose the exact memory${r.sticks ? ` (${r.sticks} stick${r.sticks === 1 ? '' : 's'} found)` : ''}…`));
    if (n) {
      const sticks = sets.reduce((a, x) => a + (x.q || 1) * (x.kits || 1), 0), gbs = sets.reduce((a, x) => a + (x.cap || (x.q || 1) * (x.gb || 0)) * (x.kits || 1), 0);
      const off = r.sticks && (sticks !== r.sticks || (r.gb && gbs && Math.abs(gbs - r.gb) > 2));
      rows.push(`<li class="hw-myrow hw-ramsum ${off ? 'warn' : ''}"><span class="hw-k"></span><span class="hw-n"><small>${sticks} stick${sticks === 1 ? '' : 's'}, ${gbs} GB chosen${r.sticks ? ` · Windows sees ${r.sticks} stick${r.sticks === 1 ? '' : 's'}, ${r.gb} GB` : ''}${off ? ' — check the amounts' : ''}</small></span></li>`);
    }
    return rows.join('');
  }
  // a part you added yourself (in My PC: "other", in My rig: "gear")
  function addedRow(o, i, list, part) {
    const lk = list === 'gear' ? RP().rigLocked : S.pick.locked;
    return `<li data-part="${esc(part)}" class="hw-myrow"><span class="hw-k">${esc(KIND_NAME[o.k] || o.t || 'Other')}</span>
      <span class="hw-n"><b>${esc(o.n)}</b><small>${esc(o.free ? 'Added by you' : specShort(o.k, o))}</small></span>
      ${lk ? '' : `<button class="del show hw-ox" data-list="${list}" data-i="${i}" title="Remove">×</button>`}</li>`;
  }
  /* ---- My rig: the desk around the PC ---- */
  function rigLeft() {
    const m = S.mine;
    const pcs = rigComps(RIGS.sel), pcRow = m || RIGS.sel ? pcs.map((x) => `<li class="hw-myrow hw-pcrow" data-opencomp="${esc(x.id)}" title="Open it in My Computers">${C() ? C().art(x.c.type, 'sm') : ''}
        <span class="hw-n"><b>${esc(x.name)}</b><small>${esc([x.cpu, x.gpu, x.ram].filter(Boolean).join(' · ') || `${x.c.use} · ${x.c.type}`)}</small></span>${whereSel(x)}</li>`).join('') || '<li class="empty">No computer here yet — press All computers above to move one to this setup</li>' : '<li class="empty">Reading…</li>';
    const rows = [
      pcRow, m ? perRows() : '',
      myPickRow('keyboard', 'Keyboard', 'Choose your keyboard…'), myPickRow('mouse', 'Mouse', 'Choose your mouse…'),
      myPickRow('desk', 'Desk', 'Choose your desk — gaming, office, L-shaped, standing…'), myPickRow('chair', 'Chair', 'Choose your chair — gaming, office, ergonomic, recliner…'),
      myPickRow('headset', 'Headset', 'Choose your headset…'), myPickRow('speaker', 'Speakers', 'Choose your speakers…'), myPickRow('webcam', 'Webcam', 'Choose your webcam…'),
      RP().gear.map((o, i) => addedRow(o, i, 'gear', 'gear-' + i)).join(''),
      myPickRow('gear', 'Add more', '+ Add more — microphone, mouse pad, lights, console…')
    ].join('');
    return rigGrid() + `<section class="pane grow"><div class="pane-head">${S.rigName != null ? `<input class="mc-in hw-rigname" maxlength="40" value="${esc(S.rigName)}" placeholder="${RIG_DEF[RIGS.sel]}" aria-label="Name of this setup" spellcheck="false"><button class="chip hw-rigok">Save</button>`
      : `<h3>${esc(rigName(RIGS.sel))}</h3><span class="hw-righ"><button class="chip hw-rigren">Rename</button>${RIGS.sel && rigUsed(RIGS.sel) ? `<button class="chip hw-rigclr ${S.rigArm ? 'armed' : ''}">${S.rigArm ? 'Empty this setup?' : 'Empty it'}</button>` : ''}</span>`}</div>
        <div class="pane-body"><ul class="list hw-plist">${rows}</ul></div></section>`;
  }
  /* ---- the setups, and every computer with the place it stands ---- */
  const RIG_DEF = ['Main desk', 'Second setup', 'Third setup'];
  const rigName = (i) => RIGS.names[i] || RIG_DEF[i];
  // every computer of My Computers, in one shape: this PC (read from Windows) first
  function allComps() {
    const K = C(), out = [];
    if (S.mine) { const g = myGpu(), r = myRam(), dk = myDisks(), c = K ? K.me(compMine()) : { type: 'Desktop', use: 'Main PC' };
      out.push({ id: 'this', c, rig: 0, name: K ? K.nameOf(c) : 'This PC', cpu: myCpu().name, gpu: g ? g.name.replace(/NVIDIA |AMD (?=Radeon)|Intel\(R\) /g, '') : 'Built-in graphics', ram: r.gb ? `${r.gb} GB ${r.type}`.trim() : '', disk: dk.length ? gb(dk.reduce((a, x) => a + (x.size || 0), 0)) : '', worth: thisWorth() }); }
    if (K) K.data.list.forEach((c) => { const p = c.parts, P = (k, s) => (p[s || k] && !p[s || k].free ? D().price(k, p[s || k]) || 0 : 0);
      out.push({ id: c.id, c, rig: [0, 1, 2].includes(c.rig) ? c.rig : 0, name: K.nameOf(c), cpu: p.cpu ? p.cpu.n : '', gpu: p.gpu ? p.gpu.n : '', ram: p.ram ? p.ram.n : '', disk: [p.storage, p.storage2].filter(Boolean).map((x) => x.n).join(' + '),
        worth: ['case', 'cpu', 'gpu', 'ram', 'board', 'cooler', 'psu'].reduce((a, k) => a + P(k), P('storage') + P('storage', 'storage2')) + p.parts.reduce((a, o) => a + extraPrice(o), 0) }); });
    return out;
  }
  const rigComps = (i) => allComps().filter((x) => x.rig === i);
  function thisWorth() {
    const d = D(), cpu = myCpu(), g = myGpu(), ram = myRam(), key = g && d.gpuKey(g.name), card = key && (S.parts.gpu || []).find((p) => d.gpuKey(p.chip) === key);
    return (cpu.db ? d.price('cpu', cpu.db) || 0 : 0) + (card && !g.integrated ? d.price('gpu', card) || 0 : 0)
      + (S.pick.ramSets.length ? S.pick.ramSets.reduce((a, x) => a + (d.price('ram', x) || 0) * (x.kits || 1), 0) : ram.gb ? d.price('ram', { ddr: 'DDR' + (ram.ddr || 4), cap: ram.gb, q: ram.sticks || 1, gb: ram.gb / (ram.sticks || 1), spd: ram.mhz }) || 0 : 0)
      + ['case', 'psu', 'cooler'].reduce((a, k) => a + (S.pick[k] ? d.price(k, S.pick[k]) || 0 : 0), 0)
      + S.pick.other.reduce((a, o) => a + (o.free ? 0 : d.price(o.k, o) || 0), 0);
  }
  const gearWorth = (r) => [...r.monitors.filter((x) => x && !x.none).map((x) => ['monitor', x]), ...RIG_ONE.filter(([id]) => r[id]).map(([id]) => [pickKind(id), r[id]]), ...r.gear.map((o) => [o.k === 'free' ? 'other' : o.k, o])].reduce((a, [k, p]) => a + (D().price(k, p) || 0), 0);
  const screensAt = (i) => (i ? rigAt(i).monitors.filter((x) => x && !x.none).length : Math.max(((S.mine && S.mine.monitors) || []).length, S.pick.monitors.filter((x) => x && !x.none).length));
  const gearAt = (i) => { const r = rigAt(i); return RIG_ONE.filter(([id]) => r[id]).length + r.gear.length; };
  const rigUsed = (i) => !i || !!RIGS.names[i] || screensAt(i) + gearAt(i) > 0 || rigComps(i).length > 0;
  const many = (n, a, b) => `${n} ${n === 1 ? a : b || a + 's'}`;
  // where a computer stands: this PC is always at the first setup (Windows reads the screens there)
  const whereSel = (x) => (x.id === 'this' ? `<span class="muted-s hw-where" title="The screens Windows sees are at this one">${esc(rigName(0))}</span>`
    : `<select class="hw-where" data-comp-rig="${esc(x.id)}" title="Where it stands" aria-label="Where ${esc(x.name)} stands">${[0, 1, 2].map((i) => `<option value="${i}" ${x.rig === i ? 'selected' : ''}>${esc(rigName(i))}</option>`).join('')}</select>`);
  // a small desk with what stands on it
  function miniDesk(i) {
    const n = Math.min(3, screensAt(i)), pcs = rigComps(i), tower = pcs.some((x) => x.c.type === 'Desktop' || x.c.type === 'Gaming'), lap = pcs.some((x) => x.c.type === 'Laptop'), w = n > 2 ? 24 : 30, x0 = 56 - (n * (w + 3) - 3) / 2;
    return `<svg class="mc-art sm hw-minid" viewBox="0 0 120 100" aria-hidden="true">${[...Array(n)].map((_, k) => `<rect x="${x0 + k * (w + 3)}" y="${n > 2 ? 30 : 26}" width="${w}" height="${n > 2 ? 17 : 21}" rx="2" class="g"/>`).join('')}${n ? '<path d="M56 47v10M46 57h20" class="l"/>' : ''}
      ${lap ? '<path d="M8 40h20v14H8z" class="g"/><path d="M5 56h26" class="l"/>' : ''}<rect x="4" y="58" width="${tower ? 94 : 112}" height="6" rx="2" class="b"/><path d="M12 64v28M${tower ? 90 : 108} 64v28" class="l"/>${tower ? '<rect x="100" y="54" width="18" height="38" rx="2" class="b"/><circle cx="109" cy="64" r="3" class="f"/>' : ''}</svg>`;
  }
  function rigGrid() {
    const all = allComps(), K = C(), sc = [0, 1, 2].reduce((a, i) => a + screensAt(i), 0), worth = all.reduce((a, x) => a + x.worth, 0) + [0, 1, 2].reduce((a, i) => a + gearWorth(rigAt(i)), 0);
    return `<section class="pane mc-pane hw-rigs"><div class="pane-head"><h3>My rig</h3><span class="muted-s">${all.length} of ${K ? K.MAX : 10} computers</span></div><div class="pane-body">
      <div class="hw-rstat"><button class="stat ${RIGS.view === 'all' ? 'on' : ''}" data-rigview="all" title="See all your computers side by side"><label>Computers</label><b>${all.length}</b></button><div class="stat"><label>Screens</label><b>${sc}</b></div><div class="stat"><label>Worth, new</label><b>${worth ? '≈ ' + money(worth) : '—'}</b></div></div>
      <div class="pf-list mc-list hw-riggrid">${[0, 1, 2].map((i) => { const used = rigUsed(i), pcs = all.filter((x) => x.rig === i), on = RIGS.sel === i && RIGS.view === 'desk';
        return used ? `<div class="pf-card mc-card ${on ? 'on' : ''}" data-rig="${i}" role="button" tabindex="0" title="${esc(pcs.map((x) => x.name).join(', ') || rigName(i))}">${miniDesk(i)}<div class="pf-name"><b>${esc(rigName(i))}</b><small class="mc-use">${many(pcs.length, 'computer')} · ${many(screensAt(i), 'screen')}</small><small class="mc-sub">${esc(pcs.map((x) => x.name).join(', ') || (gearAt(i) ? many(gearAt(i), 'thing') + ' at the desk' : 'Nothing here yet'))}</small></div></div>`
          : `<button class="pf-card pf-add mc-add ${on ? 'on' : ''}" data-rig="${i}"><span class="pf-plus">+</span><div class="pf-name"><b>${RIG_DEF[i]}</b><small>${on ? 'Choose its gear below' : 'Another desk, or work'}</small></div></button>`; }).join('')}</div></div></section>`;
  }
  /** the right page: all computers side by side */
  function rigAll() {
    const all = allComps(), sum = all.reduce((a, x) => a + x.worth, 0);
    return `<section class="pane grow"><div class="pane-head"><h3>All computers</h3><span class="muted-s">${sum ? `together ≈ ${money(sum)} new` : ''}</span></div><div class="pane-body hw-rall">
      ${[0, 1, 2].map((i) => { const l = all.filter((x) => x.rig === i); return l.length ? `<h4 class="ws-sub">${esc(rigName(i))} <small>${many(l.length, 'computer')}</small></h4>${l.map((x) => `<article class="hw-rc">${C() ? C().art(x.c.type) : ''}<div class="hw-rcb"><div class="hw-rch"><b title="${esc(x.name)}">${esc(x.name)}</b><span class="tor-tag">${esc(x.c.use)}</span></div>
          <dl>${[['Processor', x.cpu], ['Graphics', x.gpu], ['Memory', x.ram], ['Storage', x.disk]].map(([k, v]) => `<div><dt>${k}</dt><dd title="${esc(v)}">${esc(v || '—')}</dd></div>`).join('')}</dl>
          <div class="hw-rcf"><span class="muted-s">${esc([x.c.brand, x.c.model].filter(Boolean).join(' ') || x.c.type)}${x.worth ? ` · ≈ ${money(x.worth)}` : ''}</span>${whereSel(x)}<button class="chip" data-opencomp="${esc(x.id)}">Parts ›</button></div></div></article>`).join('')}` : ''; }).join('')}
      ${all.length < (C() ? C().MAX : 10) ? '<div class="tor-btns hw-rcadd"><button class="gold-btn sm" data-opencomp="new">Add a computer</button></div>' : ''}</div></section>`;
  }
  /** clicks in My rig, on either page; true when it was one of them */
  function rigClick(e) {
    if (S.tab !== 'rig') return false;
    const t = e.target, again = () => { S.my = ''; paintLeft(); paintSrc(); paintRight(); };
    if (t.closest('select, .hw-rigname')) return true;
    const v = t.closest('[data-rigview]'); if (v) { RIGS.view = RIGS.view === 'all' ? 'desk' : 'all'; saveRigs(); again(); return true; }
    const r = t.closest('[data-rig]'); if (r) { RIGS.sel = +r.dataset.rig; RIGS.view = 'desk'; S.rigName = null; S.rigArm = S.deskEdit = false; S.fixMsg = ''; saveRigs(); again(); return true; }
    if (t.closest('.hw-rigren')) { S.rigName = RIGS.names[RIGS.sel]; paintLeft(); const i = L.querySelector('.hw-rigname'); i.focus({ preventScroll: true }); i.select(); return true; }
    if (t.closest('.hw-rigok')) { RIGS.names[RIGS.sel] = (L.querySelector('.hw-rigname').value || '').trim(); S.rigName = null; saveRigs(); again(); return true; }
    if (t.closest('.hw-rigclr')) {
      if (!S.rigArm) { S.rigArm = true; paintLeft(); setTimeout(() => { if (S.rigArm) { S.rigArm = false; if (S.tab === 'rig') paintLeft(); } }, 4000); return true; }
      S.rigArm = false; const i = RIGS.sel; RIGS.sets[i] = null; RIGS.names[i] = ''; if (C()) { C().data.list.forEach((c) => { if (c.rig === i) c.rig = 0; }); C().save(); } RIGS.sel = 0; saveRigs(); again(); return true;
    }
    const o = t.closest('[data-opencomp]');
    if (o && C()) { const id = o.dataset.opencomp; setTab('pc'); if (id === 'new') { C().open('new', compMine()); need('cpu', 'gpu'); } else { C().data.sel = id; C().save(); } paint(); return true; }
    return false;
  }
  const RIG_ONE = [['keyboard', 'Keyboard'], ['mouse', 'Mouse'], ['desk', 'Desk'], ['chair', 'Chair'], ['headset', 'Headset'], ['speaker', 'Speakers'], ['webcam', 'Webcam']];
  function rigItems() {
    const out = [];
    RP().monitors.forEach((x, i) => { if (x && !x.none) out.push([`Monitor ${i + 1}`, 'monitor', x]); });
    RIG_ONE.forEach(([id, label]) => { if (RP()[id]) out.push([label, pickKind(id), RP()[id]]); });
    RP().gear.forEach((o) => out.push([KIND_NAME[o.k] || o.t || 'Other', o.k === 'free' ? 'other' : o.k, o]));
    return out;
  }
  function rigRight() {
    if (RIGS.view === 'all') return rigAll();
    const it = rigItems(), d = D(), pcSum = rigComps(RIGS.sel).reduce((a, x) => a + x.worth, 0), sum = it.reduce((a, [, k, p]) => a + (d.price(k, p) || 0), 0) + pcSum;
    const checks = S.lastChecks = rigChecks();
    const lk = RP().rigLocked;
    return `<section class="pane grow hw-desk"><div class="pane-head"><h3 class="hw-desk-h">${esc(rigName(RIGS.sel))}</h3><span class="muted-s hw-desk-sub">drawn to scale · point at anything</span>
        ${lk ? '' : `<button class="chip hw-dkbuild ${S.deskEdit ? 'on' : ''}">${RP().desk && RP().desk.custom ? 'Change my desk' : 'Build my own desk'}</button>`}</div>
      ${S.deskEdit && !lk ? deskEditor() : ''}
      <div class="hw-deskview">${rigSvg()}</div>
      <div class="pane-body hw-deskbody">
        <ul class="hw-checks hw-rchecks">${checks.map(([k, t, a], i) => `<li class="${k}"><i>${k === 'ok' ? '✓' : k === 'warn' ? '!' : '•'}</i><span>${esc(t)}${a && window.hawkzy ? ` <button class="chip hw-fix" data-i="${i}">${esc(a.txt)}</button>` : ''}</span></li>`).join('')}</ul>
        ${S.fixMsg ? `<div class="hw-fixmsg">${esc(S.fixMsg)}${S.fixKeep ? ' <button class="gold-btn sm hw-keep">Keep</button><button class="chip hw-undo">Undo</button>' : ''}</div>` : ''}
        <div class="hw-rfoot"><span>${sum ? `This setup is worth about <b>${money(sum)}</b> new` : 'Choose your gear on the left'}</span>
          ${it.length ? `<span class="seg"><button class="chip hw-rcopy">Copy the list</button>${[['chatgpt', 'ChatGPT'], ['claude', 'Claude'], ['copilot', 'Copilot'], ['grok', 'Grok']].map(([k, nm]) => `<button class="chip hw-rai" data-ai="${k}" title="Ask ${nm} how to make your rig better">Ask ${nm}</button>`).join('')}</span>` : ''}</div>
      </div></section>`;
  }
  /* build your own desk from pieces, seen from above */
  function deskTop(c) {
    const W = c.w + (c.left ? 0 : 0), dep = c.d + Math.max(c.left ? c.lw : 0, c.right ? c.rw : 0);
    const r = (x, y, w, h, cls, lab) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" class="${cls}"/>${lab ? `<text x="${x + w / 2}" y="${y + h / 2 + 3}" class="dk-t3">${lab}</text>` : ''}`;
    const out = [r(0, 0, c.w, c.d, 'dk-desk', `${c.w} × ${c.d}`)];
    if (c.left) out.push(r(0, c.d + 1, c.ld, c.lw, 'dk-desk dk-ret', ''), `<text x="${c.ld / 2}" y="${c.d + c.lw / 2}" class="dk-t3" transform="rotate(-90 ${c.ld / 2} ${c.d + c.lw / 2})">${c.lw} × ${c.ld}</text>`);
    if (c.right) out.push(r(c.w - c.rd, c.d + 1, c.rd, c.rw, 'dk-desk dk-ret', ''), `<text x="${c.w - c.rd / 2}" y="${c.d + c.rw / 2}" class="dk-t3" transform="rotate(-90 ${c.w - c.rd / 2} ${c.d + c.rw / 2})">${c.rw} × ${c.rd}</text>`);
    out.push(`<circle cx="${c.w / 2}" cy="${c.d + 28}" r="16" class="dk-chair"/>`);
    return `<svg class="dk dk-top" viewBox="-6 -6 ${W + 12} ${Math.max(dep, c.d + 46) + 12}" preserveAspectRatio="xMidYMid meet">${out.join('')}</svg>`;
  }
  function deskEditor() {
    const c = { ...DK_DEF, ...((RP().desk && RP().desk.custom) || {}) };
    const num = (k, lab, min, max, dis) => `<label class="${dis ? 'off' : ''}">${lab}<span><input type="number" class="hw-dk" data-dk="${k}" value="${c[k]}" min="${min}" max="${max}" step="1" ${dis ? 'disabled' : ''}> cm</span></label>`;
    const shape = c.left && c.right ? 'u' : c.left ? 'l' : c.right ? 'r' : 's';
    return `<div class="hw-deskedit">
      <div class="seg hw-dkshape">${[['s', 'Straight'], ['l', 'L — wing left'], ['r', 'L — wing right'], ['u', 'U-shaped']].map(([k, n]) => `<button class="chip ${shape === k ? 'on' : ''}" data-shape="${k}">${n}</button>`).join('')}</div>
      <div class="hw-dkwrap"><div class="hw-dkform">
        <b>Main top</b>${num('w', 'Width', 60, 400)}${num('d', 'Depth', 40, 150)}
        <b><label class="hw-dkchk"><input type="checkbox" class="hw-dk" data-dk="left" ${c.left ? 'checked' : ''}> Left wing</label></b>${num('lw', 'Length', 30, 300, !c.left)}${num('ld', 'Depth', 30, 150, !c.left)}
        <b><label class="hw-dkchk"><input type="checkbox" class="hw-dk" data-dk="right" ${c.right ? 'checked' : ''}> Right wing</label></b>${num('rw', 'Length', 30, 300, !c.right)}${num('rd', 'Depth', 30, 150, !c.right)}
        <b>Height</b>${num('h', 'Top at', 50, 130)}<label class="hw-dkchk"><input type="checkbox" class="hw-dk" data-dk="standing" ${c.standing ? 'checked' : ''}> Standing (moves up and down)</label>
      </div>${deskTop(c)}</div>
      <div class="hw-dkbtns"><small class="muted-s">Seen from above, you sit at the circle. A wing is measured from the back edge of the main top.</small><button class="gold-btn sm hw-dkdone">Done</button></div></div>`;
  }
  function deskSet(k, v) {
    const c = { ...DK_DEF, ...((RP().desk && RP().desk.custom) || {}) };
    if (k === 'shape') { c.left = v === 'l' || v === 'u'; c.right = v === 'r' || v === 'u'; }
    else if (typeof v === 'boolean') c[k] = v;
    else { const lim = { w: [60, 400], d: [40, 150], lw: [30, 300], ld: [30, 150], rw: [30, 300], rd: [30, 150], h: [50, 130] }[k]; const n = Math.round(+v); if (!lim || !isFinite(n)) return; c[k] = Math.min(lim[1], Math.max(lim[0], n)); }
    RP().desk = { n: dkName(c), t: 'Desk', sub: c.left || c.right ? 'L-shaped' : c.standing ? 'Standing' : 'Custom', custom: c, p: (RP().desk && RP().desk.custom && RP().desk.p) || 0, free: true };
    saveRig();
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
    const seen = seenMon();
    const n = Math.max(seen.length, RP().monitors.length), out = [];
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
  // your own desk, built from pieces: a main top and a wing on either side (L- or U-shaped), any size
  const DK_DEF = { w: 160, d: 80, left: false, lw: 100, ld: 60, right: false, rw: 100, rd: 60, h: 75, standing: false };
  const dkName = (c) => `Custom ${c.left && c.right ? 'U-shaped' : c.left || c.right ? 'L-shaped' : ''} ${c.standing ? 'standing ' : ''}desk ${c.w} × ${c.d} cm`.replace(/\s+/g, ' ');
  function deskSize(d) {
    if (d && d.custom) {
      const c = { ...DK_DEF, ...d.custom };
      return { w: c.w, h: c.h, type: c.left || c.right ? 'L-shaped' : c.standing ? 'Standing' : '', standing: c.standing, left: c.left ? c.ld : 0, right: c.right ? c.rd : 0, custom: c };
    }
    if (!d) return { w: 140, h: 75, type: '', guess: true };
    const sub = subOf(d) || '', n = String(d.n || '');
    let w = 0, m = /(\d{2,3}(?:\.\d)?)\s*cm\b/i.exec(n);
    if (m) w = +m[1];
    else if ((m = /\b(\d{2})(?:\.\d)?\s*(?:[x×]|\uFFFD)\s*\d{2}(?:\.\d)?\s*(?:in\b|")/i.exec(n) || /\b(\d{2,3})\s*(?:"|″|-?inch|in\b)/i.exec(n))) w = Math.round(+m[1] * 2.54);
    if (w < 60 || w > 320) w = 0;
    return { w: w || DESK_W[sub] || 140, h: 75, type: sub, standing: sub === 'Standing', right: sub === 'L-shaped' ? 60 : 0, left: 0, guess: !w };
  }
  function rigChecks() {
    const out = [], sc = rigScreens(), ds = deskSize(RP().desk);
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
      const wide = sc.reduce((a, s) => a + s.cmW, 0) + 3 * (sc.length - 1) + (RP().speaker ? 28 : 0);
      const fits = wide <= ds.w - 10;
      out.push([fits ? 'ok' : 'warn', `The screens${RP().speaker ? ' and speakers' : ''} take ${Math.round(wide)} cm of the ${ds.w} cm desk${ds.guess ? ' (its width guessed from the type)' : ''}${fits ? '' : ' — tight: a monitor arm or a wider desk helps'}`]);
    }
    const TIPS = { Recliner: 'Recliners lean back — raise the screens a little and pull the keyboard onto a lap tray, so your neck stays straight',
      Gaming: 'Gaming chair: use the lower-back cushion and set the height so your elbows rest at desk level',
      Ergonomic: 'Set the seat so your feet are flat and your eyes are level with the top of the screen', Office: 'Set the seat so your feet are flat and your eyes are level with the top of the screen' };
    const ch = RP().chair ? subOf(RP().chair) : '';
    if (TIPS[ch]) out.push(['tip', TIPS[ch]]);
    if (ds.standing) out.push(['tip', 'Standing desk: switch between sitting and standing every 30–60 minutes, keyboard at elbow height']);
    return out;
  }
  /* the desk from the front, in centimetres: screens at their real size, your gear, the chair you sit on */
  function rigSvg() {
    const ds = deskSize(RP().desk), dw = ds.w, top = ds.h || 75, stand = ds.standing, retL = ds.left, retR = ds.right;
    let sc = rigScreens();
    const pri = sc.find((x) => x.primary) || sc[0], rest = sc.filter((x) => x !== pri);
    if (pri) { rest.splice(Math.floor(rest.length / 2), 0, pri); sc = rest; }
    const gap = 3, total = sc.reduce((a, x) => a + x.cmW, 0) + gap * Math.max(0, sc.length - 1);
    const maxH = Math.max(40, ...sc.map((x) => x.cmH));
    const cs = S.pick.case, dim = cs && Array.isArray(cs.dim) ? cs.dim.map(Number).filter(Boolean).sort((a, b) => b - a) : null;
    const th = dim ? dim[0] / 10 : 47, tw = dim ? dim[2] / 10 : 23;
    const here = rigComps(RIGS.sel), towers = here.filter((x) => x.c.type === 'Desktop' || x.c.type === 'Gaming').map((x) => { const c = x.id === 'this' ? cs : x.c.parts.case, m = c && Array.isArray(c.dim) ? c.dim.map(Number).filter(Boolean).sort((a, b) => b - a) : null; return { name: x.name, h: x.id === 'this' ? th : m && m.length > 2 ? m[0] / 10 : 47, w: x.id === 'this' ? tw : m && m.length > 2 ? m[2] / 10 : 23 }; });
    const towerX = dw + (retR ? 26 : 10), X0 = retL ? -42 : -18, towW = towers.reduce((a, t) => a + t.w + 5, 0);
    const W = Math.max(towerX + towW + 7, dw + 30), H = top + 13 + maxH + 18, B = 16;
    const Y = (y) => (H - y).toFixed(1);
    const out = [], labels = [];
    const t = (s) => `<title>${esc(s)}</title>`;
    const rect = (x, y, w, h, cls, rx, title) => `<rect x="${x.toFixed(1)}" y="${Y(y + h)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx || 0}" class="${cls}">${title ? t(title) : ''}</rect>`;
    const has = (id) => !!RP()[id];
    // floor and the desk
    out.push(`<line x1="${X0 + 4}" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" class="dk-floor"/>`);
    const deskName = RP().desk ? RP().desk.n : 'Your desk — choose it on the left';
    if (retR) out.push(`<polygon class="dk-desk dk-ret" points="${dw - 64},${Y(top)} ${dw},${Y(top)} ${dw + 20},${Y(top - 7)} ${dw - 44},${Y(top - 7)}">${t(deskName + ' (right wing)')}</polygon>`, rect(dw + 16, 0, 4, top - 7, 'dk-leg'));
    if (retL) out.push(`<polygon class="dk-desk dk-ret" points="64,${Y(top)} 0,${Y(top)} -20,${Y(top - 7)} 44,${Y(top - 7)}">${t(deskName + ' (left wing)')}</polygon>`, rect(-20, 0, 4, top - 7, 'dk-leg'));
    out.push(rect(0, top - 3, dw, 3, 'dk-desk' + (RP().desk ? '' : ' ghost'), 1, deskName));
    if (stand) out.push(rect(8, 0, 6, top - 3, 'dk-leg'), rect(dw - 14, 0, 6, top - 3, 'dk-leg'), rect(2, 0, 18, 2, 'dk-leg'), rect(dw - 20, 0, 18, 2, 'dk-leg'), rect(9, 28, 4, 1, 'dk-glow'), rect(dw - 13, 28, 4, 1, 'dk-glow'));
    else out.push(rect(3, 0, 4, top - 3, 'dk-leg'), rect(dw - 7, 0, 4, top - 3, 'dk-leg'));
    // the PC beside the desk
    let tx = towerX;
    for (const c of towers) { out.push(rect(tx, 1, c.w, c.h, 'dk-tower', 1.5, c.name), rect(tx + c.w - 3, 6, 1.2, c.h - 10, 'dk-glow'), rect(tx + 3, c.h - 4, 4, 1.2, 'dk-glow')); tx += c.w + 5; }
    // speakers either side of the screens
    let x = dw / 2 - total / 2;
    if (has('speaker')) [x - 16, x + total + 4].forEach((sx) => out.push(rect(sx, top, 12, 19, 'dk-gear', 1.5, RP().speaker.n), `<circle cx="${(sx + 6).toFixed(1)}" cy="${Y(top + 6)}" r="3.6" class="dk-cone"/><circle cx="${(sx + 6).toFixed(1)}" cy="${Y(top + 14)}" r="1.8" class="dk-cone"/>`));
    // the screens: real width and height from their size and shape
    for (const s of sc) {
      const sy = top + 13, w = s.cmW, h = s.cmH;
      out.push(rect(x + w / 2 - 2, top, 4, 13, 'dk-stand'), rect(x + w / 2 - 11, top, 22, 1.4, 'dk-stand', 0.7));
      const tip = `${s.name}\n${s.inch}″ · ${s.res.join('×')}${s.maxHz ? ' · ' + s.maxHz + ' Hz' : ''}${s.w && s.w.mode ? `\nNow ${s.w.mode.w}×${s.w.mode.h} at ${s.w.mode.hz} Hz` : ''}`;
      if (s.curved) out.push(`<path class="dk-screen" d="M${x.toFixed(1)},${Y(sy + h)} Q${(x + w / 2).toFixed(1)},${Y(sy + h - 2.2)} ${(x + w).toFixed(1)},${Y(sy + h)} L${(x + w).toFixed(1)},${Y(sy)} Q${(x + w / 2).toFixed(1)},${Y(sy + 2.2)} ${x.toFixed(1)},${Y(sy)} Z">${t(tip)}</path>`);
      else out.push(rect(x, sy, w, h, 'dk-screen', 1.2, tip));
      const short = s.name.replace(/\s*\d{2}(\.\d)?["″].*$/, '').split(/\s+/).slice(0, 3).join(' ');
      labels.push(`<text x="${(x + w / 2).toFixed(1)}" y="${Y(sy + h - 5)}" class="dk-t1">${esc(short)}</text><text x="${(x + w / 2).toFixed(1)}" y="${Y(sy + h - 9)}" class="dk-t2">${s.inch}″ · ${s.res.join('×')}${s.maxHz ? ' · ' + s.maxHz + ' Hz' : ''}</text>`);
      if (s === pri && has('webcam')) out.push(rect(x + w / 2 - 4.5, sy + h, 9, 3, 'dk-gear', 1.2, RP().webcam.n), `<circle cx="${(x + w / 2).toFixed(1)}" cy="${Y(sy + h + 1.5)}" r="1" class="dk-lens"/>`);
      x += w + gap;
    }
    // laptops and small computers stand on the desk: a laptop alone in the middle, else at the ends
    const laps = here.filter((x) => x.c.type === 'Laptop'), minis = here.filter((x) => x.c.type === 'Mini');
    const lapScreen = !sc.length && laps.length > 0;
    laps.forEach((c, i) => { const w = 35, lx = lapScreen && !i ? dw / 2 - w / 2 : (i + (lapScreen ? 1 : 0)) % 2 ? dw - w - 4 - 9 * Math.floor(i / 2) : 4 + 9 * Math.floor(i / 2), up = lapScreen && !i ? 0 : 0;
      out.push(rect(lx, top + 1.6 + up, w, 22, 'dk-screen', 1, c.name), rect(lx - 1.5, top, w + 3, 1.8, 'dk-gear', 0.8, c.name)); labels.push(`<text x="${(lx + w / 2).toFixed(1)}" y="${Y(top + 12)}" class="dk-t2">${esc(c.name.slice(0, 20))}</text>`); });
    minis.forEach((c, i) => out.push(rect(dw - 24, top + i * 5.4, 18, 5, 'dk-tower', 1, c.name), rect(dw - 9.5, top + i * 5.4 + 2, 1.4, 1.2, 'dk-glow')));
    if (!sc.length && !lapScreen) out.push(rect(dw / 2 - 30, top + 13, 60, 34, 'dk-screen ghost', 1.2, 'Your monitor'));
    // keyboard and mouse at the front edge
    const kb = RP().keyboard, kbW = !kb ? 44 : /60%|\b60\b|compact|mini/i.test(kb.size || kb.n) ? 30 : /65|75/.test(kb.size || '') ? 33 : /tkl|tenkeyless|80/i.test(kb.size || kb.n) ? 36 : 44;
    const kx = dw / 2 - kbW / 2 - 5;
    const pad = RP().gear.find((o) => o.t === 'Mouse pad');
    if (pad) out.push(rect(kx - 4, top, Math.min(dw - kx, kbW + 24), 0.6, 'dk-pad', 0.3, pad.n));
    out.push(rect(kx, top, kbW, 2.6, 'dk-gear' + (kb ? '' : ' ghost'), 0.8, kb ? kb.n : 'Keyboard — choose it on the left'));
    out.push(`<ellipse cx="${(kx + kbW + 9).toFixed(1)}" cy="${Y(top + 1.8)}" rx="3.4" ry="1.8" class="dk-gear${RP().mouse ? '' : ' ghost'}">${t(RP().mouse ? RP().mouse.n : 'Mouse — choose it on the left')}</ellipse>`);
    // a headset on a hook at the side of the desk
    if (has('headset')) out.push(`<g class="dk-gear dk-hs">${t(RP().headset.n)}<path d="M-4,${Y(top - 8)} A7,8 0 0 1 10,${Y(top - 8)}" class="dk-band"/><rect x="-6" y="${Y(top - 6)}" width="5" height="8" rx="2"/><rect x="7" y="${Y(top - 6)}" width="5" height="8" rx="2"/></g>`);
    // the chair, in front of it all
    const chair = RP().chair, ct = chair ? subOf(chair) : 'Gaming', cx = dw / 2, cls = 'dk-chair' + (chair ? '' : ' ghost'), ctitle = chair ? chair.n : 'Chair — choose it on the left';
    const base = `<line x1="${cx - 26}" x2="${cx + 26}" y1="${Y(3)}" y2="${Y(3)}" class="dk-base"/><rect x="${cx - 2.5}" y="${Y(42)}" width="5" height="39" class="dk-base"/>`;
    if (ct === 'Recliner') out.push(`<g class="${cls}">${t(ctitle)}<rect x="${cx - 36}" y="${Y(112)}" width="72" height="72" rx="14"/><rect x="${cx - 40}" y="${Y(60)}" width="16" height="38" rx="6"/><rect x="${cx + 24}" y="${Y(60)}" width="16" height="38" rx="6"/><rect x="${cx - 26}" y="${Y(48)}" width="52" height="26" rx="6"/><rect x="${cx - 32}" y="${Y(22)}" width="6" height="20"/><rect x="${cx + 26}" y="${Y(22)}" width="6" height="20"/></g>`);
    else if (ct === 'Gaming') out.push(`<g class="${cls}">${t(ctitle)}${base}<path d="M${cx - 24},${Y(52)} L${cx - 27},${Y(108)} Q${cx - 26},${Y(132)} ${cx - 12},${Y(134)} L${cx + 12},${Y(134)} Q${cx + 26},${Y(132)} ${cx + 27},${Y(108)} L${cx + 24},${Y(52)} Z"/><rect x="${cx - 10}" y="${Y(126)}" width="20" height="7" rx="3" class="dk-pillow"/><rect x="${cx - 28}" y="${Y(53)}" width="56" height="10" rx="4"/><rect x="${cx - 33}" y="${Y(66)}" width="7" height="14" rx="2"/><rect x="${cx + 26}" y="${Y(66)}" width="7" height="14" rx="2"/></g>`);
    else out.push(`<g class="${cls}">${t(ctitle)}${base}<rect x="${cx - 22}" y="${Y(112)}" width="44" height="54" rx="12" class="${ct === 'Office' ? '' : 'dk-mesh'}"/><rect x="${cx - 26}" y="${Y(53)}" width="52" height="9" rx="4"/><rect x="${cx - 31}" y="${Y(66)}" width="6" height="13" rx="2"/><rect x="${cx + 25}" y="${Y(66)}" width="6" height="13" rx="2"/></g>`);
    out.push(...labels);       // the screens' names stay readable over the chair
    // measures
    out.push(`<line x1="0" x2="${dw}" y1="${Y(-8)}" y2="${Y(-8)}" class="dk-dim"/><line x1="0" x2="0" y1="${Y(-5)}" y2="${Y(-11)}" class="dk-dim"/><line x1="${dw}" x2="${dw}" y1="${Y(-5)}" y2="${Y(-11)}" class="dk-dim"/>
      <text x="${dw / 2}" y="${Y(-13.5)}" class="dk-t3">${ds.custom ? 'your desk · ' : ds.type ? ds.type.toLowerCase() + ' desk · ' : 'desk · '}${dw} cm${ds.guess ? ' (guessed)' : ''}${ds.custom && top !== 75 ? ` · ${top} cm high` : ''}${sc.length ? ` · screens ${Math.round(total)} cm` : ''}</text>`);
    return `<svg class="dk" viewBox="${X0} 0 ${(W - X0).toFixed(0)} ${(H + B).toFixed(0)}" preserveAspectRatio="xMidYMid meet">
      <defs><linearGradient id="dkScr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a1640"/><stop offset=".55" stop-color="#0d0a14"/><stop offset="1" stop-color="#1b1208"/></linearGradient>
      <pattern id="dkMesh" width="2.4" height="2.4" patternUnits="userSpaceOnUse"><path d="M0,0 L2.4,2.4 M2.4,0 L0,2.4" class="dk-meshp"/></pattern></defs>
      <g transform="translate(0 ${B / 2})">${out.join('')}</g></svg>`;
  }
  const rigText = () => {
    return [...rigComps(RIGS.sel).map((x) => `Computer (${x.c.use}, ${x.c.type}): ${[x.name, x.cpu, x.gpu, x.ram].filter(Boolean).join(', ')}`), ...rigItems().map(([label, k, p]) => { const pr = D().price(k, p); return `${label}: ${p.n}${pr ? ` (≈ ${money(pr)})` : ''}`; })].join('\n');
  };
  // screens Windows sees (with their exact model when the database has it), plus any you add
  function perRows() {
    const seen = seenMon();
    const n = Math.max(seen.length, RP().monitors.length);
    const out = [];
    for (let i = 0; i < n; i++) {
      const w = seen[i], key = 'monitor:' + i;
      if (RP().monitors[i] == null && w && S.parts.monitor) { const hit = matchMonitor(w.name); if (hit) RP().monitors[i] = { ...hit, auto: true }; }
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
    const kits = id.startsWith('ramset:') && p ? (p.kits || 1) : 0;
    const part = id.startsWith('fan') ? 'fans' : id.startsWith('monitor') || id === 'other' || id === 'gear' || RIG_PICK[id] ? '' : id;
    const sub = [p ? specShort(kind, p) : '', extra, p && p.auto ? 'matched from Windows' : ''].filter(Boolean).join(' · ');
    // locked: a plain row like the parts Windows reports, and nothing to search
    if (lk) {
      if (fanPos && !qn) return '';
      const many = fanPos ? qn : kits;
      const name = p ? p.n : fanPos ? `case fan${qn === 1 ? '' : 's'}` : '';
      if (!name) return '';
      const small = p ? sub : 'size not chosen';
      return `<li ${part ? `data-part="${part}"` : ''} class="hw-myrow"><span class="hw-k">${esc(label)}</span><span class="hw-n"><b>${esc(name)}</b>${small ? `<small>${esc(small)}</small>` : ''}</span>${many ? `<span class="hw-qty" title="How many">${many}×</span>` : ''}</li>`;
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
            <ul class="list hw-opts">${l.slice(0, S.lim).map(([ref, x]) => `<li data-mypick="${ref}"><b>${esc(x.n)}</b><small>${esc(specShort(kind, x))}</small></li>`).join('') || '<li class="empty">Nothing matches</li>'}${moreLi(l.length)}</ul></div>`;
        }
      }
    }
    const count = fanPos ? `<select class="hw-fanq" data-pos="${fanPos}" title="How many">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${qn === n ? 'selected' : ''}>${n}×</option>`).join('')}</select>`
      : kits ? `<select class="hw-fanq hw-ramq" data-i="${id.slice(7)}" title="How many of this kit">${[1, 2, 3, 4].map((n) => `<option value="${n}" ${kits === n ? 'selected' : ''}>${n}×</option>`).join('')}</select>` : '';
    return `<li ${part ? `data-part="${part}"` : ''} class="hw-myrow"><span class="hw-k">${esc(label)}</span>
      <button class="hw-pick hw-mypick" data-k="${id}">${p ? `<b>${esc(p.n)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}` : `<span class="muted-s">${esc(empty || 'Not reported to Windows — choose yours…')}</span>${extra ? `<small>${esc(extra)}</small>` : ''}`}</button>
      ${count}${p || removable ? `<button class="del show hw-myx" data-k="${id}" title="${p && !removable ? 'Forget' : 'Remove'}">×</button>` : ''}</li>${open ? `<li class="hw-comborow">${list}</li>` : ''}`;
  }

  /* ---- Recommended upgrade ---- */
  const ACC_GROUPS = [['inside', 'Small things inside the PC'], ['desk', '2 · Outside the PC: on the desk'], ['audio', 'Headset and microphone'], ['small', 'Cables, care and the small stuff']];
  const accGroup = (n) => /headset|microphone|\bmic\b|pop filter|boom arm/i.test(n) ? 'audio'
    : /cable|tie|duster|air\b|alcohol|swab|cloth|surge|power strip/i.test(n) ? 'small'
    : /case fan|thermal|ssd(?!.*(external|backup|project|model))|nvme|memory|wi-?fi card|cooler/i.test(n) && !/external/i.test(n) ? 'inside' : 'desk';
  function upLeft() {
    const d = D();
    return shopPane() + `<section class="pane"><div class="pane-head"><h3>What is the PC for?</h3></div><div class="pane-body">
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
      ${myPcLines().map(([k, v]) => `<span>${esc(k)}</span><b class="hw-nowl">${esc(v)}</b><span></span>`).join('')}
    </div>${S.pick.case && S.pick.psu ? '' : '<small class="muted-s">Add your case, power supply and cooler in My Computers — the advice checks they fit.</small>'}<small class="muted-s">Scores: Ryzen 5 5600X = 100 (processors), RTX 4060 = 100 (graphics).</small>`;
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
    const others = r.all.filter((c) => !r.picks.includes(c) && c.price <= S.budget).sort((a, b) => b.value - a.value).slice(0, 3).sort(mainFirst);
    return `<section class="pane grow"><div class="pane-head"><h3>For ${esc(USE_TXT[S.use])} · ${money(S.budget)}</h3><span class="muted-s">${r.picks.length ? `≈ ${money(spent)} of ${money(S.budget)}` : ''}</span></div>
      <div class="pane-body">
        <div class="hw-note"><b>A tip for you</b><p>${esc(personalNote(r))}</p></div>
        <h4 class="ws-sub">1 · Inside the PC first</h4>${r.picks.length ? `<ul class="hw-recs">${r.picks.map(item).join('')}</ul>` : `<p class="muted-s hw-nopick">${money(S.budget)} does not buy a better main part yet.</p>`}
        <h4 class="ws-sub">Your main parts, one by one</h4><ul class="hw-main">${r.main.map((m) => `<li class="m-${m.st}"><i title="${{ up: 'Upgrade', ok: 'Fine', save: 'Later', ask: 'Not told yet' }[m.st]}">${{ up: '▲', ok: '✓', save: '…', ask: '?' }[m.st]}</i><span class="hw-mk">${m.name}</span><span class="hw-mn"><b title="${esc(m.has || '')}">${esc(m.has || 'Not told yet')}</b><small>${m.st === 'up' ? 'Upgrade: ' : ''}${esc(m.txt)}</small></span></li>`).join('')}</ul>
        ${others.length ? `<h4 class="ws-sub">Also worth a look, inside the PC</h4><ul class="hw-recs alt">${others.map(item).join('')}</ul>` : ''}
        ${(() => {
          // the small buys in order: inside the PC first, then the things on the desk, then headset and microphone, cables and the like last
          const acc = D().accessories(S.use).filter((a) => a[1] <= S.budget);
          const per = S.budget <= 150 || !r.picks.length ? 4 : 2;
          return ACC_GROUPS.map(([g, title]) => { const l = acc.filter((a) => accGroup(a[0]) === g).sort((a, b) => S.budget <= 100 ? b[1] - a[1] : a[1] - b[1]).slice(0, per);
            return l.length ? `<h4 class="ws-sub">${title}</h4><ul class="hw-recs alt hw-acc">${l.map(([n, p, why, q]) => `<li class="hw-rec"><span class="hw-rn">+</span><span class="hw-rt"><b>${esc(n)}</b><small>${esc(why)}</small></span>
            <span class="hw-rp"><b>≈ ${money(p)}</b><a href="${esc(priceLink(q))}" target="_blank" class="chip">Prices ↗</a></span></li>`).join('')}</ul>` : ''; }).join('');
        })()}
        <h4 class="ws-sub">Free and cheap first</h4>
        <ul class="hw-tips">${r.tips.map(([k, t, go]) => `<li><i>${esc(k)}</i><span>${esc(t)}${go ? ` <button class="chip hw-go" data-go="${esc(go)}">Open ${esc(go)} ›</button>` : ''}</span></li>`).join('')}</ul>
        <p class="muted-s hw-fine">Prices are the book’s estimates${LOC.cur !== 'USD' && LOC.rate ? ` from US prices, in ${esc(LOC.cur)} at today’s rate` : ' (US prices)'} — press Prices ↗ for today’s price at ${esc(myShop().name)}. Speeds are averages from public reviews.</p>
      </div></section>`;
  }

  /* ---- Dream build ---- */
  function dreamLeft() {
    return shopPane() + `<section class="pane grow"><div class="pane-head"><h3>Pick your parts</h3><button class="chip hw-dclear">Clear all</button></div>
      <div class="hw-filt"><label class="tg-row"><input type="checkbox" class="hw-recent" ${S.recentOnly ? 'checked' : ''}> Last 5 years only</label>
        <label class="tg-row"><input type="checkbox" class="hw-fit" ${S.fitOnly ? 'checked' : ''}> Only parts that fit</label>
        <label class="tg-row" title="Xeon, EPYC, Threadripper, workstation graphics, ECC / registered memory, U.2 and enterprise drives, server boards and cases"><input type="checkbox" class="hw-pro" ${S.proOnly ? 'checked' : ''}> Server &amp; workstation only</label></div>
      <div class="pane-body hw-slots">${SLOTS.map(([slot, kind, label]) => (slot === DESK ? dreamExtras('parts') + '<h4 class="ws-sub hw-deskh">At the desk</h4>' : '') + slotHtml(slot, kind, label)).join('')}${dreamExtras('gear')}</div></section>`;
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
        const l = typedItems(kind, words, S.sub, (x) => S.tab === 'pc' || (!S.recentOnly || D().recent(bk, x)) && (!S.fitOnly || fits(bk, x)) && (!S.proOnly || PRO.test(x.n + ' ' + (x.chip || '') + ' ' + (x.sock || '') + ' ' + (x.ddr || ''))));
        const free = (bk === 'other' || S.tab === 'pc') && words.length ? `<li data-free="1"><b>Add “${esc(S.slotQ.trim())}”</b><small>as you typed it</small></li>` : '';
        list = `<div class="hw-combo">${subChips(type)}<input class="hw-q" type="search" placeholder="Search ${esc(label.toLowerCase())} — ${l.length.toLocaleString('en-US')} to choose from" value="${esc(S.slotQ)}" spellcheck="false">
          <ul class="list hw-opts">${free}${l.slice(0, S.lim).map(([ref, x]) => `<li data-pick="${ref}"><b>${esc(x.n)}</b><small>${esc([specLine(kind, x), S.tab === 'pc' ? '' : '≈ ' + money(D().price(kind, x))].filter(Boolean).join(' · '))}</small></li>`).join('') || (free ? '' : '<li class="empty">Nothing matches</li>')}${moreLi(l.length)}
</ul>
          ${S.tab === 'pc' ? '' : `<div class="hw-slotshop"><button class="chip hw-slook" data-q="${esc(S.slotQ.trim() || (p && !p.free ? p.n : label))}">🛒 What ${esc(myShop().name)} sells${S.slotQ.trim() ? ` for “${esc(S.slotQ.trim())}”` : p && !p.free ? ' for this part' : ''}</button></div>`}
          ${S.look && S.look.slot === slot ? lookHtml() : ''}</div>`;
      }
    }
    return `<div class="hw-slot ${open ? 'open' : ''}" data-slot="${slot}">
      <span class="hw-sl">${esc(label)}</span>
      <button class="hw-pick" title="${p ? esc(p.n) : 'Choose'}">${p ? `<b>${esc(p.n)}</b><small>${esc(specLine(kind, p))}</small>` : '<span class="muted-s">Choose…</span>'}</button>
      <span class="hw-pr">${S.tab === 'pc' ? '' : price ? '≈ ' + money(price) : p && p.free ? 'your own' : ''}</span>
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
    const c = checks(), t = total(), n = SLOTS.filter(([s]) => dr[s]).length + dr.parts.length + dr.gear.length;
    return `<div class="pane-head"><h3>Your build</h3><span class="hw-total">${n ? `≈ ${money(t)}` : ''}</span></div>
      <div class="pane-body"><ul class="hw-checks">${c.length ? c.map(([k, t2]) => `<li class="${k}"><i>${k === 'ok' ? '✓' : k === 'bad' ? '✕' : '!'}</i>${esc(t2)}</li>`).join('') : '<li class="warn"><i>!</i>Pick parts on the left — the book checks that they fit together.</li>'}</ul>
      ${n ? `<div class="seg hw-dbtns"><button class="chip hw-copy">Copy the list</button>${[['chatgpt', 'ChatGPT'], ['claude', 'Claude'], ['grok', 'Grok']].map(([k, nm]) => `<button class="chip hw-dai" data-ai="${k}">Ask ${nm} about it</button>`).join('')}</div>` : ''}
      ${n ? `<h4 class="ws-sub">Shop the list at ${esc(myShop().name)}</h4><ul class="hw-shoplist">${[...SLOTS.filter(([s]) => dr[s] && !dr[s].free).map(([s, k, label]) => [label, dr[s].n, D().price(k, dr[s])]), ...[...dr.parts, ...dr.gear].map((o) => [KIND_NAME[o.k] || 'Other', o.n, extraPrice(o)])]
        .map(([k, nm, pr]) => `<li><span>${esc(k)}</span><b>${esc(nm)}</b><i>${pr ? '≈ ' + money(pr) : ''}</i><a href="${esc(priceLink(nm))}" target="_blank" class="chip">Prices ↗</a></li>`).join('')}</ul>` : ''}
      <small class="muted-s">Prices are estimates${LOC.cur !== 'USD' && LOC.rate ? ` (from US prices, in ${esc(LOC.cur)} at today’s rate)` : ''} — the parts database has none. Prices ↗ opens ${esc(myShop().name)}.</small></div>`;
  }
  const buildText = () => [...SLOTS.filter(([s]) => dr[s]).map(([s, k, label]) => { const p = D().price(k, dr[s]); return `${label}: ${dr[s].n}${p ? ` (≈ ${money(p)})` : ''}`; }),
    ...[...dr.parts, ...dr.gear].map((o) => `${KIND_NAME[o.k] || o.t || 'Other'}: ${(o.q2 || 1) > 1 ? o.q2 + '× ' : ''}${o.n}${extraPrice(o) ? ` (≈ ${money(extraPrice(o))})` : ''}`)].join('\n') + `\nTotal ≈ ${money(total())}`;

  /* ---------- events ---------- */
  function setTab(t) {
    if (C()) C().cancel(); delArmed = false;
    S.tab = t; save('twb-hw-tab', t); S.slot = ''; S.fixMsg = ''; S.rigName = null; S.rigArm = false;
    if (viewer) { viewer.dispose(); viewer = null; viewerFor = ''; }
    R.querySelector('.hw-right').innerHTML = '';
    needFor(); paint();
  }
  function needFor() {
    loadMine();
    if (S.tab === 'pc') need('gpu', 'cpu');
    if (S.tab === 'rig') need('gpu', 'cpu', 'monitor');
    if (S.tab === 'drv') need('monitor');
    if (S.tab === 'up') need('gpu', 'cpu', 'ram', 'storage', 'board', 'psu', 'fan', 'cooler', 'case');
  }
  function say(t) { S.msg = t; }

  let unsubDrv = null;
  function mount(l, r) {
    L = l; R = r;
    if (unsubDrv) unsubDrv();
    { const t = load('twb-hw-tab', S.tab); if (TABS.some(([k]) => k === t)) S.tab = t; }   // a note that opens Drivers
    unsubDrv = window.TwbDrivers ? window.TwbDrivers.on(() => { if (S.tab === 'drv' && L && L.isConnected) { paintLeft(); paintRight(); } }) : null;
    viewer = null; viewerFor = '';
    if (!LOC.ready) {
      LOC.ready = true;
      myPlace().then(async (p) => {
        LOC.country = p.country; LOC.code = p.code; LOC.cur = p.cur || 'USD';
        if (LOC.cur !== 'USD') { LOC.rate = 0; try { const r = window.hawkzy && window.hawkzy.rates && await window.hawkzy.rates(false); const x = r && r.rates; if (x && x[LOC.cur] && x.USD) LOC.rate = x[LOC.cur] / x.USD; } catch {} if (!LOC.rate) LOC.cur = 'USD', LOC.rate = 1; }
        if (L && L.isConnected && (S.tab === 'up' || S.tab === 'dream')) paint();
      }).catch(() => {});
    }
    L.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-shopmore]')) { e.stopPropagation(); S.shopLim = (S.shopLim || 8) + 8; return shopResults(); }
      if (t.closest('[data-more]')) { const ul = t.closest('ul'), sc = ul ? ul.scrollTop : 0; S.lim += 80; paintLeft(); paintRight(); const u2 = L.querySelector('.hw-opts'); if (u2) u2.scrollTop = sc; return; }
      const tab = t.closest('[data-tab]'); if (tab) return setTab(tab.dataset.tab);
      if (S.tab === 'drv' && window.TwbDrivers && t.closest('.hw-left') && t.closest('[data-drv], [data-drvview], [data-drvmaker], [data-open], [data-nv], [data-wu], [data-up], [data-locate], [data-run], [data-forget]')) return window.TwbDrivers.click(e);
      if (compClick(e) || rigClick(e)) return;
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
        if (k.startsWith('monitor:') && seenMon()[+k.slice(8)]) { S.pick.monitors[+k.slice(8)] = { none: true }; save('twb-hw-mypick', S.pick); }
        else setPick(k, null);
        paintLeft(); return paintRight();
      }
      const ox = t.closest('.hw-ox');
      if (ox) { (ox.dataset.list === 'gear' ? RP().gear : S.pick.other).splice(+ox.dataset.i, 1); saveRig(); paintLeft(); return paintRight(); }
      const lock = t.closest('.hw-lock');
      if (lock) { const f = lock.dataset.which === 'rig' ? 'rigLocked' : 'locked'; const o = f === 'rigLocked' ? RP() : S.pick; o[f] = !o[f]; saveRig(); S.my = ''; S.slot = ''; paintLeft(); paintSrc(); return paintRight(); }
      const sb = t.closest('[data-sub]');
      if (sb && (S.my || S.slot)) { S.sub = sb.dataset.sub; paintLeft(); const q = L.querySelector('.hw-myq, .hw-q'); if (q) q.focus({ preventScroll: true }); return showCombo(); }
      const myp = t.closest('[data-mypick]');
      if (myp && S.my) { setPick(S.my, itemOf(pickKind(S.my), myp.dataset.mypick)); S.my = ''; S.myQ = ''; paintLeft(); return paintRight(); }
      const myo = t.closest('[data-myother]');
      if (myo && (S.my === 'other' || S.my === 'gear')) { const [k, i] = myo.dataset.myother.split(':'); const { _l, ...x } = S.parts[k][+i]; setPick(S.my, { ...x, k }); S.my = ''; S.myQ = ''; paintLeft(); return paintRight(); }
      if (t.closest('[data-myfree]') && (S.my === 'other' || S.my === 'gear') && S.myQ.trim()) { setPick(S.my, { n: S.myQ.trim().slice(0, 120), k: 'free', free: true }); S.my = ''; S.myQ = ''; paintLeft(); return paintRight(); }
      if (!t.closest('.hw-shop')) { const b = L.querySelector('.hw-shopres'); if (b && !b.hidden) { b.hidden = true; S.shopFocus = false; } }
      const sl = t.closest('.hw-slook');
      if (sl && S.slot) { const sh = myShop(); return look(sh.name, sl.dataset.q, sh.tpl.replace('{q}', encodeURIComponent(sl.dataset.q)), S.slot); }
      if (t.closest('.hw-slots .hw-lookx')) { S.look = null; return paintLeft(); }
      const sgo = t.closest('.hw-slots .hw-look [data-go]');
      if (sgo) { window.open(sgo.dataset.go, '_blank'); return; }
      const lk = t.closest('.hw-shopres [data-look]');
      if (lk) { e.stopPropagation(); e.preventDefault(); return look(lk.dataset.look, lk.dataset.q, lk.dataset.go); }
      if (t.closest('.hw-lookx')) { e.stopPropagation(); S.look = null; return shopResults(); }
      const go = t.closest('.hw-shopres [data-go]');
      if (go) { e.stopPropagation(); window.open(go.dataset.go, '_blank'); return; }
      if (t.closest('.hw-shopset')) {
        const inp = L.querySelector('.hw-shopurl'), tpl = shopTemplate(inp.value.trim()), msg = L.querySelector('.hw-shopmsg');
        if (!tpl || !/^https?:|\.[a-z]{2,}(\/|$)/i.test(inp.value.trim())) { if (inp.value.trim()) shopResults(); else if (msg) msg.textContent = 'Type a part to see it in your shops, or paste the address of a search on your own shop to use that shop.'; return; }
        let name = ''; try { name = new URL(tpl.replace('{q}', 'x')).hostname.replace(/^www\./, ''); if (/google\.com$/.test(name)) name = decodeURIComponent((/site%3A([^+&]+)/.exec(tpl) || [])[1] || name); } catch {}
        save('twb-hw-shop', { name, tpl }); return paint();
      }
      const ai = t.closest('.hw-ai');
      if (ai && S.mine) return askAi(ai.dataset.ai, aiPrompt(recommendSafe()));
      // dream build
      const slot = t.closest('.hw-slot');
      if (t.closest('.hw-unpick') && slot) { delete dr[slot.dataset.slot]; saveDr(); paintLeft(); return paintRight(); }
      if (t.closest('.hw-pick') && slot && slot.dataset.slot) {
        const s = slot.dataset.slot;
        S.slot = S.slot === s ? '' : s; S.slotQ = ''; S.sub = '';
        if (S.slot === 'dparts' || S.slot === 'dgear') ['other', ...(S.slot === 'dgear' ? GEAR_KINDS : PC_KINDS)].forEach((x) => loadParts(x));
        else if (S.slot) loadParts(baseKind(kindOf(s)));
        paintLeft();
        const q = L.querySelector('.hw-q'); if (q) q.focus();
        return;
      }
      const dox = t.closest('[data-dother]');
      if (dox && (S.slot === 'dparts' || S.slot === 'dgear')) { const [k, i] = dox.dataset.dother.split(':'); const { _l, ...x } = S.parts[k][+i]; dr[S.slot.slice(1)].push({ ...x, k }); saveDr(); S.slot = ''; S.slotQ = ''; paintLeft(); return paintRight(); }
      if (t.closest('[data-dfree]') && (S.slot === 'dparts' || S.slot === 'dgear') && S.slotQ.trim()) { dr[S.slot.slice(1)].push({ n: S.slotQ.trim().slice(0, 120), k: 'free', free: true }); saveDr(); S.slot = ''; S.slotQ = ''; paintLeft(); return paintRight(); }
      const exd = t.closest('.hw-exdel'); if (exd) { const [w, i] = exd.dataset.ex.split(':'); dr[w].splice(+i, 1); saveDr(); paintLeft(); return paintRight(); }
      const pick = t.closest('[data-pick]');
      if (pick && S.slot) {
        dr[S.slot] = itemOf(kindOf(S.slot), pick.dataset.pick); saveDr();
        S.slot = ''; S.slotQ = ''; paintLeft(); return paintRight();
      }
      if (t.closest('[data-free]') && S.slot && S.slotQ.trim()) { dr[S.slot] = { n: S.slotQ.trim().slice(0, 120), free: true }; saveDr(); S.slot = ''; S.slotQ = ''; paintLeft(); return paintRight(); }
      if (t.closest('.hw-dclear')) { SLOTS.forEach(([s]) => delete dr[s]); dr.parts = []; dr.gear = []; saveDr(); paintLeft(); return paintRight(); }
    });
    L.addEventListener('input', (e) => {
      if (e.target.classList.contains('hw-rigname')) { S.rigName = e.target.value; return; }
      if (e.target.classList.contains('hw-shopurl')) { S.shopQ = e.target.value; S.shopLim = 8; S.shopFocus = true; clearTimeout(S.shopT); S.shopT = setTimeout(shopResults, 160); return; }
      if (e.target.classList.contains('hw-q')) { S.slotQ = e.target.value; S.lim = 80; return paintLeft(); }
      // the results open under the box: keep them in sight (the add row is often the last in the list)
      if (e.target.classList.contains('hw-myq')) { S.myQ = e.target.value; S.lim = 80; paintLeft(); return showCombo(); }
    });
    const move = (e) => { const t = e.target; if (!t.dataset.compRig || !C()) return false; const c = C().get(t.dataset.compRig); if (c) { c.rig = +t.value; C().save(); } paintLeft(); paintRight(); return true; };
    L.addEventListener('change', (e) => {
      const t = e.target;
      if (move(e)) return;
      if (t.classList.contains('hw-shopsel')) { const o = t.selectedOptions[0]; save('twb-hw-shop', { name: o.textContent, tpl: t.value }); return paint(); }
      if (t.classList.contains('hw-use')) { S.use = t.value; save('twb-hw-use', S.use); return paint(); }
      if (t.classList.contains('hw-budget')) { S.budget = +t.value; save('twb-hw-budget', S.budget); return paint(); }
      if (t.classList.contains('hw-pro')) { S.proOnly = t.checked; S.lim = 80; return paintLeft(); }
      if (t.classList.contains('hw-recent')) { S.recentOnly = t.checked; save('twb-hw-recent2', S.recentOnly); return paintLeft(); }
      if (t.classList.contains('hw-fit')) { S.fitOnly = t.checked; save('twb-hw-fit', S.fitOnly); return paintLeft(); }
      if (t.classList.contains('hw-exq')) { const [w, i] = t.dataset.ex.split(':'); if (dr[w][+i]) dr[w][+i].q2 = +t.value; saveDr(); paintLeft(); return paintRight(); }
      if (t.classList.contains('hw-ramq')) { const x = S.pick.ramSets[+t.dataset.i]; if (x) x.kits = +t.value; save('twb-hw-mypick', S.pick); paintLeft(); return paintRight(); }
      if (t.classList.contains('hw-fanq')) { S.pick.fanQ[t.dataset.pos] = +t.value; save('twb-hw-mypick', S.pick); paintLeft(); return paintRight(); }
    });
    // typing ← → in a search box must not turn the page
    L.addEventListener('keydown', (e) => {
      if (!e.target.matches('input')) return;
      if (e.target.classList.contains('hw-rigname')) { e.stopPropagation(); if (e.key === 'Enter') L.querySelector('.hw-rigok').click(); if (e.key === 'Escape') { S.rigName = null; paintLeft(); } return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation();
      if (e.key === 'Enter' && e.target.classList.contains('hw-q')) { const f = L.querySelector('.hw-opts [data-pick]') || L.querySelector('.hw-opts [data-dother]') || L.querySelector('.hw-opts [data-free]') || L.querySelector('.hw-opts [data-dfree]'); if (f) f.click(); }
      if (e.key === 'Enter' && e.target.classList.contains('hw-shopurl')) { L.querySelector('.hw-shopset').click(); return; }
      if (e.key === 'Escape' && e.target.classList.contains('hw-shopurl')) { e.stopPropagation(); e.target.value = ''; return shopResults(); }
      if (e.key === 'Enter' && e.target.classList.contains('hw-myq')) { const f = L.querySelector('[data-mypick], [data-myother], [data-myfree]'); if (f) f.click(); }
      if (e.key === 'Escape' && (S.slot || S.my)) { e.stopPropagation(); S.slot = ''; S.my = ''; paintLeft(); }
    });
    // pointing at a part in the list lights it up in the drawing
    L.addEventListener('mouseover', (e) => { const p = e.target.closest('[data-part]'); if (p && viewer) viewer.highlight(p.dataset.part); });
    L.addEventListener('mouseout', (e) => { const p = e.target.closest('[data-part]'); if (p && viewer && !p.contains(e.relatedTarget)) viewer.highlight(null); });

    R.addEventListener('click', (e) => {
      const t = e.target;
      if (compClick(e) || rigClick(e)) return;
      if (S.tab === 'drv' && window.TwbDrivers) { window.TwbDrivers.click(e); return; }
      if (t.closest('[data-more]')) { const ul = t.closest('ul'), sc = ul ? ul.scrollTop : 0; S.lim += 80; paintLeft(); paintRight(); const u2 = R.querySelector('.hw-opts'); if (u2) u2.scrollTop = sc; return; }
      if (t.closest('.hw-reset') && viewer) return viewer.reset();
      if (t.closest('.hw-spin') && viewer) { const b = t.closest('.hw-spin'); b.classList.toggle('on'); return viewer.spin(b.classList.contains('on')); }
      if (t.closest('.hw-side') && viewer) { const b = t.closest('.hw-side'); const open = b.textContent.startsWith('Open'); viewer.side(open); b.textContent = open ? 'Close side panel' : 'Open side panel'; return; }
      const go = t.closest('.hw-go');
      if (go) { const i = (window.HawkzyMenus || []).findIndex((m) => m.name === go.dataset.go); if (i >= 0) window.HawkzyGo(i); return; }
      if (t.closest('.hw-copy')) { navigator.clipboard && navigator.clipboard.writeText(buildText()); t.closest('.hw-copy').textContent = 'Copied'; return; }
      if (t.closest('.hw-dkbuild')) { S.deskEdit = !S.deskEdit; if (S.deskEdit && !(RP().desk && RP().desk.custom)) { deskSet('w', (deskSize(RP().desk).w)); paintLeft(); } return paintRight(); }
      if (t.closest('.hw-dkdone')) { S.deskEdit = false; return paintRight(); }
      const shp = t.closest('[data-shape]'); if (shp) { deskSet('shape', shp.dataset.shape); paintLeft(); return paintRight(); }
      if (t.closest('.hw-rcopy')) { navigator.clipboard && navigator.clipboard.writeText(rigText()); t.closest('.hw-rcopy').textContent = 'Copied'; return; }
      const rai = t.closest('.hw-rai');
      if (rai && S.mine) return askAi(rai.dataset.ai, `This is my desk setup for ${USE_TXT[S.use] || 'gaming'}:\n${rigText()}\nWhat would improve it the most — for comfort, for my eyes and posture, and for ${USE_TXT[S.use] || 'gaming'}? Suggest upgrades with today’s typical prices (US dollars), most worthwhile first.`);
      // pictures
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
    R.addEventListener('input', (e) => {
      const t = e.target, f = C() && C().F; if (!f) return;
      if (t.dataset.fi) f[t.dataset.fi] = t.value;
      if (t.dataset.fs) { f.spec[t.dataset.fs] = t.value; compSuggest(t); }
      const er = R.querySelector('.mc-err'); if (er && !er.hidden) { er.hidden = true; f.err = ''; }
    });
    R.addEventListener('keydown', (e) => { if (!e.target.classList.contains('mc-in')) return; e.stopPropagation(); if (e.key === 'Enter') R.querySelector('.mc-save').click(); if (e.key === 'Escape') R.querySelector('.mc-cancel').click(); });
    L.addEventListener('keydown', (e) => { if (e.target.dataset && (e.target.dataset.comp || e.target.dataset.rig && e.target.matches('div')) && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.target.click(); } });
    R.addEventListener('change', (e) => {
      const t = e.target;
      if (move(e)) return;
      if (t.classList.contains('hw-dk')) { deskSet(t.dataset.dk, t.type === 'checkbox' ? t.checked : t.value); paintLeft(); paintRight(); }
    });
    paint(); needFor();
    // leaving the chapter: let go of the parts lists (several MB) after a minute away; they load again when needed
    const away = setInterval(() => {
      if (l.isConnected) return;
      clearInterval(away);
      setTimeout(() => { if (!L || !L.isConnected) { S.parts = {}; S.loading = {}; } }, 60000);
    }, 5000);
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
