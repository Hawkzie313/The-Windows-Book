/* =========================================================
   Hardware → Drivers
   For every part in My PC and My rig: the driver Windows uses,
   the maker's own software, and newer versions —
   - Windows Update's driver search (install with one click)
   - NVIDIA's newest GeForce driver
   - the makers' software (G HUB, iCUE, Synapse…) via winget
   Checked in the background twice a day; new updates show as a
   number on the Hardware button and pop up a note.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const api = () => window.hawkzy && window.hawkzy.drivers;
  const DAY = 864e5;

  /* ---------- the makers: their software and where their drivers are ---------- */
  const q = (s) => encodeURIComponent(String(s || '').trim());
  const SW = {
    ghub: ['Logitech G HUB', /g hub/i, 'https://www.logitechg.com/innovation/g-hub.html'],
    options: ['Logi Options+', /logi options/i, 'https://www.logitech.com/software/logi-options-plus.html'],
    synapse: ['Razer Synapse', /razer synapse/i, 'https://www.razer.com/synapse-4'],
    icue: ['Corsair iCUE', /icue/i, 'https://www.corsair.com/us/en/s/downloads'],
    gg: ['SteelSeries GG', /steelseries gg|steelseries engine/i, 'https://steelseries.com/gg'],
    ngenuity: ['HyperX NGENUITY', /ngenuity/i, 'https://hyperx.com/pages/ngenuity'],
    armoury: ['ASUS Armoury Crate', /armoury crate/i, 'https://rog.asus.com/armoury-crate/'],
    msicenter: ['MSI Center', /msi center/i, 'https://www.msi.com/Landing/MSI-Center'],
    gcc: ['GIGABYTE Control Center', /gigabyte control center/i, 'https://www.gigabyte.com/Support/Consumer/Download'],
    glorious: ['Glorious Core', /glorious core/i, 'https://www.gloriousgaming.com/pages/glorious-core'],
    swarm: ['Turtle Beach Swarm II', /swarm/i, 'https://www.turtlebeach.com/swarm-ii'],
    wootility: ['Wootility', /wootility/i, 'https://wooting.io/wootility'],
    cam: ['NZXT CAM', /nzxt cam/i, 'https://nzxt.com/software/cam'],
    lconnect: ['L-Connect 3', /l-connect/i, 'https://lian-li.com/l-connect3/'],
    elgato: ['Elgato Camera Hub', /camera hub|elgato/i, 'https://www.elgato.com/us/en/s/downloads'],
    magician: ['Samsung Magician', /samsung magician/i, 'https://semiconductor.samsung.com/consumer-storage/support/tools/'],
    wddash: ['WD Dashboard', /wd dashboard|western digital dashboard/i, 'https://www.westerndigital.com/support/wd/software/wd-dashboard'],
    crucial: ['Crucial Storage Executive', /storage executive/i, 'https://www.crucial.com/support/storage-executive'],
    seatools: ['Seagate SeaTools', /seatools/i, 'https://www.seagate.com/support/downloads/seatools/'],
    kssd: ['Kingston SSD Manager', /kingston ssd manager/i, 'https://www.kingston.com/en/support/technical/ssdmanager'],
    fury: ['Kingston FURY CTRL', /fury ctrl/i, 'https://www.kingston.com/en/kingston-fury-ctrl'],
    masterplus: ['Cooler Master MasterPlus+', /masterplus/i, 'https://www.coolermaster.com/en-global/masterplus/'],
    deepcool: ['DeepCool Digital', /deepcool/i, 'https://www.deepcool.com/downloadpage/'],
    ttrgb: ['Thermaltake TT RGB Plus', /tt rgb plus/i, 'https://www.thermaltake.com/downloads'],
    creative: ['Creative App', /creative app|sound blaster command/i, 'https://www.creative.com/support/'],
    epos: ['EPOS Gaming Suite', /epos gaming suite/i, 'https://www.epos.com/en/us/gaming-suite'],
    jabra: ['Jabra Direct', /jabra direct/i, 'https://www.jabra.com/software-and-services/jabra-direct'],
    lgosc: ['LG OnScreen Control', /onscreen control/i, 'https://www.lg.com/us/support/software-firmware'],
    ddm: ['Dell Display Manager', /dell display manager/i, 'https://www.dell.com/support/home'],
    thrust: ['Thrustmaster drivers', /thrustmaster/i, 'https://support.thrustmaster.com/en/'],
    fanatec: ['Fanatec App', /fanatec/i, 'https://www.fanatec.com/eu-en/'],
    keychron: ['Keychron Launcher (in the browser)', null, 'https://launcher.keychron.com/'],
    nvapp: ['NVIDIA App', /nvidia app|geforce experience/i, 'https://www.nvidia.com/en-us/software/nvidia-app/'],
    amdsw: ['AMD Software: Adrenalin Edition', /amd software|adrenalin|radeon software/i, 'https://www.amd.com/en/support/download/drivers.html'],
    realtek: ['Realtek Audio Console', /realtek audio console/i, 'https://apps.microsoft.com/detail/9p2b8mcsvpln'],
    xboxacc: ['Xbox Accessories', /xbox accessories/i, 'https://apps.microsoft.com/detail/9nblggh30xj3'],
    psfw: ['PlayStation controller updater', /wireless controller firmware updater|dualsense/i, 'https://controller.dl.playstation.net/controller/lang/en/fwupdater.html'],
    bitdo: ['8BitDo Ultimate Software', /8bitdo/i, 'https://www.8bitdo.com/software/'],
    focusrite: ['Focusrite Control 2', /focusrite control/i, 'https://downloads.focusrite.com/'],
    rode: ['RØDE Central', /r(ø|o)de central/i, 'https://rode.com/en/apps/rode-central'],
    shure: ['Shure MOTIV Mix', /motiv/i, 'https://www.shure.com/en-US/products/software/motiv_desktop'],
    intelda: ['Intel Driver & Support Assistant', /driver & support assistant|driver and support assistant/i, 'https://www.intel.com/content/www/us/en/support/detect.html']
  };
  // brand in the part's name → its software (per kind of part)
  const BRANDS = [
    [/logitech|logi\b/i, (k) => (/mouse|keyboard|headset|speaker|webcam|wheel|receiver|mic|input|controller|lighting/.test(k) ? 'ghub' : 'options')],
    [/\bblue\b|yeti/i, (k) => (/mic|sound/.test(k) ? 'ghub' : null)], [/realtek/i, (k) => (k === 'sound' ? 'realtek' : null)],
    [/xbox|microsoft/i, (k) => (k === 'controller' ? 'xboxacc' : null)], [/sony|dualsense|playstation/i, (k) => (k === 'controller' ? 'psfw' : null)],
    [/8bitdo/i, () => 'bitdo'], [/focusrite|scarlett/i, () => 'focusrite'], [/r(ø|o)de\b/i, (k) => (/mic|sound/.test(k) ? 'rode' : null)], [/shure/i, (k) => (/mic|sound/.test(k) ? 'shure' : null)],
    [/razer/i, () => 'synapse'], [/corsair/i, () => 'icue'], [/steelseries|arctis/i, () => 'gg'], [/hyperx/i, () => 'ngenuity'],
    [/\basus\b|\brog\b|tuf gaming/i, () => 'armoury'], [/\bmsi\b/i, () => 'msicenter'], [/gigabyte|aorus/i, () => 'gcc'],
    [/glorious/i, () => 'glorious'], [/turtle beach|roccat/i, () => 'swarm'], [/wooting/i, () => 'wootility'], [/nzxt/i, () => 'cam'],
    [/lian ?li/i, () => 'lconnect'], [/elgato/i, () => 'elgato'], [/kingston fury|\bfury\b/i, (k) => (k === 'ram' ? 'fury' : null)],
    [/cooler ?master/i, () => 'masterplus'], [/deepcool/i, () => 'deepcool'], [/thermaltake/i, () => 'ttrgb'], [/creative|sound ?blaster/i, () => 'creative'],
    [/epos|sennheiser/i, () => 'epos'], [/jabra/i, () => 'jabra'], [/thrustmaster/i, () => 'thrust'], [/fanatec/i, () => 'fanatec'], [/keychron/i, () => 'keychron'],
    [/samsung/i, (k) => (k === 'disk' ? 'magician' : null)], [/\bwd\b|western digital|wd_black/i, (k) => (k === 'disk' ? 'wddash' : null)],
    [/crucial|micron/i, (k) => (k === 'disk' ? 'crucial' : null)], [/seagate|^st\d/i, (k) => (k === 'disk' ? 'seatools' : null)],
    [/kingston/i, (k) => (k === 'disk' ? 'kssd' : k === 'ram' ? 'fury' : null)], [/\blg\b/i, (k) => (k === 'monitor' ? 'lgosc' : null)], [/\bdell\b|alienware/i, (k) => (k === 'monitor' ? 'ddm' : null)]
  ];
  function boardPage(maker, model) {
    const m = `${maker} ${model}`;
    if (/asus/i.test(m)) return `https://www.asus.com/support/searchresult/?searchType=support&searchKey=${q(model)}`;
    if (/\bmsi\b|micro-star/i.test(m)) return `https://www.msi.com/search/${q(model)}`;
    if (/gigabyte|aorus/i.test(m)) return `https://www.gigabyte.com/Search?kw=${q(model)}`;
    if (/asrock/i.test(m)) return 'https://www.asrock.com/support/index.asp';
    return '';
  }
  const verNum = (v) => String(v || '').split(/[^\d]+/).filter(Boolean).map(Number);
  const newer = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; } return false; };
  // Windows' NVIDIA driver version 32.0.15.6094 is NVIDIA's 560.94
  const nvVer = (v) => { const p = String(v || '').split('.'); if (p.length < 4) return ''; const d = (p[2] + p[3]).replace(/\D/g, '').slice(-5); return d.length === 5 ? `${d.slice(0, 3)}.${d.slice(3)}` : ''; };

  /* ---------- what we know (kept between runs) ---------- */
  const D = Object.assign({ devices: null, wu: null, nv: null, apps: null, at: 0, wuAt: 0, err: {} }, load('twb-drv', {}));
  // programs you pointed the book to yourself (Locate software): { softwareKey: { path, ver, ok } }
  let located = load('twb-drv-located', {});
  let busy = {}, seen = new Set(load('twb-drv-seen', [])), sel = load('twb-drv-sel', ''), picked = new Set(), msg = '';
  const subs = new Set();
  const changed = () => { save('twb-drv', { devices: D.devices, wu: D.wu, nv: D.nv, apps: D.apps, at: D.at, wuAt: D.wuAt, err: D.err }); badge(); subs.forEach((f) => f()); };
  let periphAsked = false;
  const DEMO = {
    devices: { list: [
      { n: 'NVIDIA GeForce RTX 3060', c: 'DISPLAY', m: 'NVIDIA', p: 'NVIDIA', v: '32.0.15.6094', d: '2026-08-14' },
      { n: 'NVIDIA High Definition Audio', c: 'MEDIA', m: 'NVIDIA', p: 'NVIDIA Corporation', v: '1.4.6.6', d: '2026-08-25' },
      { n: 'Realtek High Definition Audio', c: 'MEDIA', m: 'Realtek', p: 'Realtek Semiconductor Corp.', v: '6.0.9888.1', d: '2025-09-16' },
      { n: 'Realtek Gaming 2.5GbE Family Controller', c: 'NET', m: 'Realtek', p: 'Realtek', v: '10.68.815.2024', d: '2024-08-15' },
      { n: 'AMD SMBus', c: 'SYSTEM', m: 'Advanced Micro Devices, Inc', p: 'Advanced Micro Devices, Inc', v: '5.12.0.44', d: '2024-11-05' },
      { n: 'AMD GPIO Controller', c: 'SYSTEM', m: 'Advanced Micro Devices, Inc', p: 'Advanced Micro Devices, Inc', v: '2.2.0.130', d: '2023-04-12' },
      { n: 'Samsung Odyssey G5', c: 'MONITOR', m: 'Samsung', p: 'Samsung', v: '3.1.0.0', d: '2021-06-01' },
      { n: 'Standard NVM Express Controller', c: 'SCSIADAPTER', m: 'Standard NVM Express Controller', p: 'Microsoft', v: '10.0.26100.1', d: '2006-06-21' }] },
    periph: [{ kind: 'keyboard', label: 'Keyboard', name: 'Logitech G815 RGB MECHANICAL GAMING KEYBOARD', maker: 'Logitech', vid: '046D', pid: 'C33F' },
      { kind: 'receiver', label: 'Wireless mouse', name: 'Logitech LIGHTSPEED Receiver', maker: 'Logitech', vid: '046D', pid: 'C547' },
      { kind: 'mic', label: 'Microphone', name: 'HyperX QuadCast S', maker: 'HyperX', vid: '03F0', pid: '028C' },
      { kind: 'webcam', label: 'Webcam', name: 'Trust QHD Webcam', maker: 'Trust', vid: '145F', pid: '02E7' },
      { kind: 'controller', label: 'Controller', name: 'ASUS ROG RAIKIRI PRO', maker: 'ASUS', vid: '0B05', pid: '1A3C' },
      { kind: 'sound', label: 'Sound card', name: 'Realtek(R) Audio', maker: 'Realtek', vid: '', pid: '' }],
    wu: { list: [{ id: '00000000-0000-0000-0000-000000000001', t: 'Realtek Semiconductor Corp. - Net - 10.72.1007.2025', m: 'Realtek Semiconductor Corp.', model: 'Realtek Gaming 2.5GbE Family Controller', c: 'Net', d: '2025-10-07', size: 2.4e6 }], at: Date.now() },
    nv: { version: '621.47', date: 'Tue Dec 01, 2026', name: 'GeForce Game Ready Driver', size: '1.04 GB', url: 'https://us.download.nvidia.com/', details: 'https://www.nvidia.com/' },
    apps: { apps: [{ name: 'Logitech G HUB', ver: '2025.3.680000', pub: 'Logitech' }, { name: 'Corsair iCUE5 Software', ver: '5.20.89', pub: 'Corsair' }],
      winget: { list: [{ name: 'Logitech G HUB', id: 'Logitech.GHUB', have: '2025.3.680000', avail: '2026.11.7' }], at: Date.now() } }
  };

  async function run(key, fn) {
    if (busy[key]) return; busy[key] = true; delete D.err[key]; subs.forEach((f) => f());
    try { await fn(); } catch (e) { D.err[key] = String((e && e.message) || e); }
    busy[key] = false; changed();
  }
  async function check(full) {
    const a = api();
    if (!a) { Object.assign(D, { devices: DEMO.devices.list, periph: DEMO.periph, wu: DEMO.wu, nv: DEMO.nv, apps: DEMO.apps, at: Date.now(), wuAt: Date.now() }); return changed(); }
    await Promise.all([
      run('devices', async () => { D.devices = (await a.devices()).list; }),
      run('periph', async () => { D.periph = a.peripherals ? (await a.peripherals()).list : []; }),
      run('nv', async () => { D.nv = await a.nvidia(); }),
      run('apps', async () => { D.apps = await a.apps(locPaths()); fromLocated(); })
    ]);
    D.at = Date.now(); changed();
    if (full !== false) await run('wu', async () => { D.wu = await a.wu(); D.wuAt = Date.now(); });
  }

  /* ---------- parts → what each needs ---------- */
  const devs = () => D.devices || [];
  const locPaths = () => Object.values(located).map((x) => x.path).filter(Boolean);
  // keep the versions of the programs you located up to date (and notice when one was removed)
  function fromLocated() {
    ((D.apps && D.apps.located) || []).forEach((r) => Object.values(located).forEach((x) => { if (x.path === r.path) { x.ok = r.ok; if (r.ver) x.ver = r.ver; } }));
    save('twb-drv-located', located);
  }
  const appOf = (sw) => {
    const s = SW[sw]; if (!s || !s[1]) return null;
    const found = D.apps && (D.apps.apps || []).find((x) => s[1].test(x.name));
    if (found) return found;
    const l = located[sw];
    return l && l.ok !== false ? { name: s[0], ver: l.ver || '', located: true, path: l.path } : null;
  };
  const wingetOf = (sw) => { const s = SW[sw]; if (!s || !s[1] || !D.apps || !D.apps.winget || !D.apps.winget.list) return null; return D.apps.winget.list.find((x) => s[1].test(x.name)) || null; };
  function softwareFor(p) {
    const name = `${p.maker || ''} ${p.name || ''}`;
    for (const [re, f] of BRANDS) { if (re.test(name)) { const k = f(p.kind); if (k) return k; } }
    return null;
  }
  // which Windows devices belong to a part
  function devicesFor(p) {
    const L = devs(), n = `${p.maker || ''} ${p.name || ''}`.toLowerCase();
    if (p.vid) return L.filter((d) => (d.hw || '').toUpperCase().includes(`VID_${p.vid}&PID_${p.pid}`));
    if (p.group === 'found' && p.kind === 'sound') return L.filter((d) => d.c === 'MEDIA' && d.n.toLowerCase() === p.name.toLowerCase());
    if (p.kind === 'gpu') return L.filter((d) => d.c === 'DISPLAY' && (/nvidia/i.test(n) ? /nvidia/i.test(d.n) : /amd|radeon/i.test(n) ? /amd|radeon/i.test(d.n) : /intel/i.test(n) ? /intel/i.test(d.n) : true));
    if (p.kind === 'cpu') return L.filter((d) => d.c === 'SYSTEM');
    if (p.kind === 'board') return L.filter((d) => /^(NET|MEDIA|BLUETOOTH)$/.test(d.c) && !/nvidia|virtual|voicemod|usb audio/i.test(d.n));
    if (p.kind === 'monitor') return L.filter((d) => d.c === 'MONITOR').slice(0, 1);
    if (p.kind === 'disk') return L.filter((d) => /^(SCSIADAPTER|HDC)$/.test(d.c)).slice(0, 2);
    if (p.kind === 'webcam') return L.filter((d) => /^(CAMERA|IMAGE)$/.test(d.c));
    const brand = (p.name || '').split(/\s+/)[0].toLowerCase();
    return brand.length > 2 ? L.filter((d) => (d.n + ' ' + d.p + ' ' + d.m).toLowerCase().includes(brand)) : [];
  }
  function wuFor(p) {
    const list = (D.wu && D.wu.list) || [];
    const ds = devicesFor(p);
    return list.filter((u) => ds.some((d) => d.n && (u.model || '').toLowerCase() === d.n.toLowerCase()) || (p.kind === 'gpu' && /display/i.test(u.c) && /nvidia|amd|intel/i.test(u.m) && new RegExp(u.m.split(/\s/)[0], 'i').test(p.name)));
  }
  function nvFor(p) {
    if (p.kind !== 'gpu' || !/nvidia|geforce|rtx|gtx/i.test(p.name) || !D.nv) return null;
    const d = devicesFor(p)[0], have = d ? nvVer(d.v) : '';
    return { have, latest: D.nv.version, newer: !!(have && newer(D.nv.version, have)), info: D.nv };
  }
  // what a part needs, in one word: update · get · ok · windows (Windows' own driver is all it needs) · check (see the maker's page)
  function status(p) {
    const nv = nvFor(p), wu = wuFor(p), sw = softwareFor(p), app = sw ? appOf(sw) : null, wg = sw ? wingetOf(sw) : null;
    if ((nv && nv.newer) || wu.length || wg) return 'update';
    if (sw && SW[sw][1] && !app) return 'get';
    if (nv || app || devicesFor(p).length) return p.kind === 'gpu' && !nv && /amd|radeon|intel/i.test(p.name) ? 'check' : 'ok';
    if (p.kind === 'board' || p.kind === 'cpu') return 'check';
    return /desk|chair|pad|stand|mount|case|psu|fan|cooler|light/i.test(p.kind) && !sw ? 'none' : 'windows';
  }
  const ST = { update: ['Update', 'A newer version is ready'], get: ['Get software', 'The maker’s app adds settings, lighting and updates'], ok: ['Up to date', 'Nothing newer found'],
    windows: ['Windows driver', 'Works with the driver built into Windows'], check: ['Check site', 'See the maker’s page for the newest driver'], none: ['No driver', 'This part needs no driver'] };

  /* ---------- all updates in one list (for the button count) ---------- */
  function updates(parts) {
    const out = [];
    ((D.wu && D.wu.list) || []).forEach((u) => out.push({ key: 'wu:' + u.id, kind: 'wu', title: u.model || u.t, sub: `${u.m} · driver from ${u.d || '?'}`, u }));
    const gpu = (parts || []).find((p) => p.kind === 'gpu' && /nvidia|geforce|rtx|gtx/i.test(p.name));
    const nv = gpu && nvFor(gpu);
    if (nv && nv.newer) out.push({ key: 'nv:' + nv.latest, kind: 'nv', title: `NVIDIA ${nv.info.name || 'driver'} ${nv.latest}`, sub: `You have ${nv.have} · ${nv.info.size || ''}`, nv });
    const sws = new Set((parts || []).map(softwareFor).filter(Boolean).concat(gpu ? ['nvapp'] : []));
    sws.forEach((k) => { const w = wingetOf(k); if (w) out.push({ key: `sw:${w.id}@${w.avail}`, kind: 'sw', title: `${SW[k][0]} ${w.avail}`, sub: `You have ${w.have}`, w, sw: k }); });
    return out;
  }
  let lastParts = load('twb-drv-parts', []);
  const unseen = () => updates(lastParts).filter((x) => !seen.has(x.key)).length;
  function markSeen() { updates(lastParts).forEach((x) => seen.add(x.key)); save('twb-drv-seen', [...seen].slice(-300)); badge(); }
  function badge() {
    const li = document.querySelector('#menu li[data-chapter="Hardware"]'); if (!li) return;
    const n = unseen();
    let b = li.querySelector('.menu-badge');
    if (!n) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'menu-badge'; li.appendChild(b); }
    b.textContent = n > 99 ? '99+' : n; b.title = `${n} driver update${n === 1 ? '' : 's'}`;
  }
  function toast(list) {
    const box = document.getElementById('app'); if (!box || !list.length) return;
    let wrap = box.querySelector('.hz-toasts');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'hz-toasts'; box.appendChild(wrap); }
    const el = document.createElement('div');
    el.className = 'hz-toast fg-toast';
    el.innerHTML = `<span class="nt-ico" style="--c:#6aa8ff">⟳</span><div><small>Driver update</small><b>${esc(list.length > 1 ? `${list[0].title} + ${list.length - 1} more` : list[0].title)}</b><span>${esc(list[0].sub || '')}</span></div>`;
    el.onclick = () => { save('twb-hw-tab', 'drv'); window.HawkzyGo && window.HawkzyGo((window.HawkzyMenus || []).findIndex((m) => m.name === 'Hardware')); el.remove(); };
    wrap.appendChild(el);
    setTimeout(() => el.classList.add('out'), 7000); setTimeout(() => el.remove(), 7600);
    if (window.HawkzyFx && window.HawkzyFx.chime) window.HawkzyFx.chime();
  }
  // in the background: twice a day (Windows Update's search takes a minute, so not more often)
  async function background() {
    if (!api() || Object.values(busy).some(Boolean)) return;
    if (Date.now() - (D.wuAt || 0) < DAY / 2) return;
    const before = new Set(updates(lastParts).map((x) => x.key));
    await check(true);
    const fresh = updates(lastParts).filter((x) => !before.has(x.key) && !seen.has(x.key));
    if (fresh.length && !document.querySelector('.hw-drv-on')) toast(fresh);
  }
  setTimeout(() => { badge(); background(); }, 3 * 60e3);
  setInterval(background, 60 * 60e3);
  setTimeout(badge, 2500);

  /* ---------- the pages ---------- */
  const fmtDate = (s) => { const t = Date.parse(s); return isNaN(t) || t < Date.parse('1990-01-01') ? '' : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const ago = (t) => { if (!t) return 'never'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
  // what Windows found plugged in, except what My rig already lists
  function withFound(parts) {
    const words = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
    const found = (D.periph || []).filter((d) => !parts.some((p) => {
      const pw = words(p.name), dw = words(d.name);
      return dw.filter((w) => pw.includes(w)).length >= 2 || (p.name || '').toLowerCase() === d.name.toLowerCase();
    })).map((d) => ({ key: `found:${d.vid || 'pci'}:${d.pid || ''}:${d.name}`.slice(0, 120), group: 'found', kind: d.kind, label: d.label, name: d.name, maker: d.maker || '', vid: d.vid, pid: d.pid }));
    return parts.concat(found);
  }
  function left(parts) {
    parts = withFound(parts);
    lastParts = parts.map((p) => ({ key: p.key, kind: p.kind, label: p.label, name: p.name, maker: p.maker }));
    save('twb-drv-parts', lastParts);
    if (!D.at && !busy.devices) setTimeout(() => check(true), 0);
    // what is plugged in is read on every visit (it changes more often than drivers do)
    if (!periphAsked && !busy.periph) { periphAsked = true; setTimeout(() => { const a = api(); if (!a) { D.periph = DEMO.periph; changed(); } else run('periph', async () => { D.periph = (await a.peripherals()).list; }); }, 0); }
    if (!sel || !parts.some((p) => p.key === sel)) sel = parts[0] ? parts[0].key : '';
    const groups = [['pc', 'In the PC'], ['rig', 'At the desk'], ['found', 'Plugged in — found by Windows']];
    const n = (s) => parts.filter((p) => status(p) === s).length;
    return `<section class="pane grow"><div class="pane-head"><h3>Drivers</h3><span class="muted-s">${D.at ? `checked ${ago(D.at)}` : busy.devices ? 'reading…' : ''}</span></div>
      <div class="drv-sum"><span class="drv-pill s-update">${n('update')} to update</span><span class="drv-pill s-get">${n('get')} without its software</span><span class="drv-pill s-ok">${n('ok') + n('windows') + n('none')} fine</span></div>
      <div class="pane-body"><ul class="list hw-plist drv-list">${groups.map(([g, t]) => {
        const ps = parts.filter((p) => p.group === g); if (!ps.length) return '';
        return `<li class="drv-gh">${t}</li>` + ps.map((p) => { const s = status(p); return `<li class="hw-myrow drv-row ${p.key === sel ? 'on' : ''}" data-drv="${esc(p.key)}">
          <span class="hw-k">${esc(p.label)}</span><span class="hw-n"><b>${esc(p.name)}</b><small>${esc(subline(p))}</small></span><span class="drv-st s-${s}" title="${esc(ST[s][1])}">${ST[s][0]}</span></li>`; }).join('');
      }).join('') || '<li class="empty">Your parts show here once My PC has read them.</li>'}</ul></div></section>`;
  }
  function subline(p) {
    const nv = nvFor(p); if (nv && nv.have) return `NVIDIA driver ${nv.have}${nv.newer ? ` → ${nv.latest}` : ''}`;
    const ds = devicesFor(p); const sw = softwareFor(p); const app = sw ? appOf(sw) : null;
    if (app) return `${SW[sw][0]} ${app.ver || ''}`.trim();
    if (ds[0]) return `${ds[0].p || ds[0].m} ${ds[0].v}${ds.length > 1 ? ` · ${ds.length} drivers` : ''}`;
    return sw ? SW[sw][0] : '';
  }
  function right(parts) {
    parts = withFound(parts);
    const p = parts.find((x) => x.key === sel), ups = updates(parts);
    const wuBusy = busy.wu, anyBusy = Object.values(busy).some(Boolean);
    const upRows = ups.map((x) => `<li class="drv-up">
        ${x.kind === 'wu' ? `<input type="checkbox" class="drv-pick" data-id="${esc(x.u.id)}" ${picked.has(x.u.id) ? 'checked' : ''}>` : '<i class="drv-dot"></i>'}
        <span class="drv-upn"><b>${esc(x.title)}</b><small>${esc(x.sub)}</small></span>
        ${x.kind === 'wu' ? '<span class="drv-src">Windows Update</span>' : x.kind === 'nv' ? `<button class="gold-btn sm" data-dl="${esc(x.nv.info.url)}">Download</button>` : `<button class="gold-btn sm" data-up="${esc(x.w.id)}">Update</button>`}</li>`).join('');
    const detail = p ? partDetail(p) : '<p class="muted-s">Pick a part on the left page.</p>';
    return `<section class="pane drv-detail"><div class="pane-head"><h3>${esc(p ? p.name : 'Drivers')}</h3>${p ? `<span class="drv-st s-${status(p)}">${ST[status(p)][0]}</span>` : ''}</div><div class="pane-body">${detail}</div></section>
      <section class="pane grow drv-ups"><div class="pane-head"><h3>Updates</h3><span class="muted-s">${wuBusy ? 'Windows Update is looking…' : `Windows Update checked ${ago(D.wuAt)}`}</span>
        <button class="chip drv-check" ${anyBusy ? 'disabled' : ''}>${anyBusy ? 'Checking…' : 'Check now'}</button></div>
        <div class="pane-body">${ups.length ? `<ul class="drv-uplist">${upRows}</ul>
          ${ups.some((x) => x.kind === 'wu') ? `<div class="drv-btns"><button class="gold-btn sm drv-install" ${busy.install ? 'disabled' : ''}>${busy.install ? 'Installing…' : picked.size ? `Install ${picked.size} chosen` : 'Install all from Windows Update'}</button><span class="muted-s">Windows asks for permission; a restart may be needed.</span></div>` : ''}`
          : `<p class="muted-s">${wuBusy ? 'Looking for newer drivers… (about a minute)' : D.wuAt ? 'Everything is up to date.' : 'Press Check now to look for newer drivers.'}</p>`}
        ${D.err.wu ? `<p class="bad">Windows Update: ${esc(D.err.wu)}</p>` : ''}${D.err.install ? `<p class="bad">${esc(D.err.install)}</p>` : ''}${msg ? `<p class="ok drv-msg">${esc(msg)}</p>` : ''}
        <p class="muted-s drv-note">The book looks twice a day and shows new ones as a number on the Hardware button.</p></div></section>`;
  }
  function partDetail(p) {
    const ds = devicesFor(p), sw = softwareFor(p), app = sw ? appOf(sw) : null, wg = sw ? wingetOf(sw) : null, nv = nvFor(p), wu = wuFor(p);
    const links = [];
    if (p.kind === 'gpu') {
      if (/nvidia|geforce|rtx|gtx/i.test(p.name)) links.push(['NVIDIA drivers', 'https://www.nvidia.com/en-us/drivers/'], [SW.nvapp[0], SW.nvapp[2]]);
      else if (/amd|radeon/i.test(p.name)) links.push(['AMD Adrenalin driver', SW.amdsw[2]]);
      else if (/intel|arc|iris|uhd/i.test(p.name)) links.push(['Intel graphics driver', SW.intelda[2]]);
    }
    if (p.kind === 'cpu') links.push(/amd|ryzen/i.test(p.name) ? ['AMD chipset driver', 'https://www.amd.com/en/support/download/drivers.html'] : ['Intel Driver & Support Assistant', SW.intelda[2]]);
    if (p.kind === 'board') { const u = boardPage(p.maker, p.model || p.name); if (u) links.push(['Drivers & BIOS for this board', u]); }
    if (sw && SW[sw][2] && (app || !SW[sw][1])) links.push([app ? `${SW[sw][0]} website` : `Open ${SW[sw][0]}`, SW[sw][2]]);
    // no driver of its own and no known app: look for the maker's driver or software for exactly this model
    if (!sw && (p.group !== 'pc' || p.kind === 'part') && !/desk|chair|pad|stand|mount|case|fan|cooler/i.test(p.kind)) links.push([`Find the driver or app for ${p.name.length > 34 ? p.name.slice(0, 32) + '…' : p.name}`, `https://duckduckgo.com/?q=${q(p.name + ' driver software download')}`]);
    return `${nv ? `<div class="drv-nv ${nv.newer ? 'new' : ''}"><b>NVIDIA ${esc(nv.info.name || 'driver')}</b>
        <span>${nv.have ? `You have <b>${esc(nv.have)}</b> · ` : ''}newest <b>${esc(nv.latest)}</b>${nv.info.date ? ` (${esc(nv.info.date)})` : ''}</span>
        ${nv.newer && nv.info.url ? `<button class="gold-btn sm" data-dl="${esc(nv.info.url)}">Download ${esc(nv.latest)} · ${esc(nv.info.size || '')}</button>` : nv.have ? '<span class="ok">Up to date</span>' : ''}</div>` : ''}
      ${sw ? `<div class="drv-sw"><b>${esc(SW[sw][0])}</b><span>${app ? `${app.located ? 'Located by you' : 'Installed'}${app.ver ? ' · ' + esc(app.ver) : ''}` : SW[sw][1] ? (located[sw] && located[sw].ok === false ? 'The program you located is gone' : 'Not found on this PC') : 'Works in the browser'}${wg ? ` · <b class="gold">${esc(wg.avail)} is out</b>` : ''}</span>
        <span class="drv-swb">${wg ? `<button class="gold-btn sm" data-up="${esc(wg.id)}">Update</button>` : ''}
        ${!app && SW[sw][1] ? `<button class="gold-btn sm" data-open="${esc(SW[sw][2])}">Get ${esc(SW[sw][0])} ↗</button><button class="chip" data-locate="${esc(sw)}" title="It is on this PC but the book doesn't see it? Choose its program (.exe)">Locate software</button>` : ''}
        ${app && app.located ? `<button class="chip" data-run="${esc(sw)}">Open</button><button class="chip" data-locate="${esc(sw)}" title="Choose another program">Change</button><button class="chip" data-forget="${esc(sw)}" title="Forget the program you located">Forget</button>` : ''}</span>
        ${app && app.located ? `<small class="drv-loc" title="${esc(app.path)}">${esc(app.path)}</small>` : ''}</div>` : ''}
      ${ds.length ? `<table class="drv-tbl"><tr><th>Driver in Windows</th><th>Version</th><th>Date</th></tr>${ds.slice(0, 12).map((d) => `<tr><td title="${esc(d.n)}">${esc(d.n)}<small>${esc(d.p || d.m)}</small></td><td>${esc(d.v)}</td><td>${esc(fmtDate(d.d))}</td></tr>`).join('')}</table>${ds.length > 12 ? `<small class="muted-s">+ ${ds.length - 12} more</small>` : ''}`
        : `<p class="muted-s">${status(p) === 'none' ? 'This part needs no driver.' : 'Windows uses its own built-in driver for this — nothing to install.'}</p>`}
      ${wu.length ? `<p class="gold">Windows Update has ${wu.length} newer driver${wu.length === 1 ? '' : 's'} for this — see Updates below.</p>` : ''}
      ${links.length ? `<div class="drv-btns">${links.map(([t, u]) => `<button class="chip" data-open="${esc(u)}">${esc(t)} ↗</button>`).join('')}</div>` : ''}`;
  }
  // clicks on either page; true when handled
  async function click(e) {
    const t = e.target;
    const row = t.closest('[data-drv]'); if (row) { sel = row.dataset.drv; save('twb-drv-sel', sel); subs.forEach((f) => f()); return true; }
    const lc = t.closest('[data-locate]');
    if (lc) {
      const k = lc.dataset.locate, a = api();
      if (!a) { located[k] = { path: 'C:\\Program Files\\' + SW[k][0] + '\\' + SW[k][0].replace(/\W/g, '') + '.exe', ver: '1.0.0', ok: true }; save('twb-drv-located', located); changed(); return true; }
      try {
        const r = await a.locate(SW[k][0]);
        if (r && r.path) { located[k] = { path: r.path, ver: r.ver || '', ok: true }; save('twb-drv-located', located); msg = `${SW[k][0]} located`; changed(); }
      } catch (err) { msg = String((err && err.message) || err); subs.forEach((f) => f()); }
      return true;
    }
    const rn = t.closest('[data-run]'); if (rn) { const l = located[rn.dataset.run]; if (l && api()) api().run(l.path); return true; }
    const fg = t.closest('[data-forget]'); if (fg) { delete located[fg.dataset.forget]; save('twb-drv-located', located); changed(); return true; }
    const o = t.closest('[data-open]'); if (o) { api() && api().open(o.dataset.open); return true; }
    const dl = t.closest('[data-dl]'); if (dl) { if (api() && dl.dataset.dl) { api().open(dl.dataset.dl); msg = 'The download started in your browser — run it when it is done.'; subs.forEach((f) => f()); } return true; }
    const up = t.closest('[data-up]');
    if (up) {
      if (!api()) return true;
      up.disabled = true; up.textContent = 'Updating…';
      const r = await api().upgrade(up.dataset.up);
      msg = r && r.ok ? 'Updated' : (r && r.error) || 'The update did not finish';
      await run('apps', async () => { D.apps = await api().apps(locPaths()); fromLocated(); });
      return true;
    }
    if (t.closest('.drv-check')) { check(true); return true; }
    const pk = t.closest('.drv-pick'); if (pk) { if (pk.checked) picked.add(pk.dataset.id); else picked.delete(pk.dataset.id); subs.forEach((f) => f()); return true; }
    if (t.closest('.drv-install')) {
      const ids = picked.size ? [...picked] : ((D.wu && D.wu.list) || []).map((u) => u.id);
      if (!ids.length || !api()) return true;
      msg = '';
      await run('install', async () => {
        const r = await api().wuInstall(ids);
        msg = `${r.done || 0} of ${r.total || ids.length} installed${r.reboot ? ' — restart the PC to finish' : ''}${r.msg ? ' · ' + r.msg : ''}`;
        picked.clear();
      });
      await run('wu', async () => { D.wu = await api().wu(); D.wuAt = Date.now(); });
      await run('devices', async () => { D.devices = (await api().devices()).list; });
      return true;
    }
    return false;
  }
  window.TwbDrivers = { left, right, click, check, markSeen, badge, on: (f) => { subs.add(f); return () => subs.delete(f); } };
})();
