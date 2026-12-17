/* =========================================================
   Hardware → Drivers
   For every part in My PC and My rig: the driver Windows uses,
   the maker's own software, and newer versions —
   - Windows Update's driver search (install with one click)
   - NVIDIA's newest GeForce driver
   - the makers' software (G HUB, iCUE, Synapse…) via winget
   Checked when you open the tab; new updates show as a
   number on the Hardware button and pop up a note.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const api = () => window.hawkzy && window.hawkzy.drivers;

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
    streamdeck: ['Elgato Stream Deck', /stream deck/i, 'https://www.elgato.com/us/en/s/downloads'],
    adata: ['ADATA SSD ToolBox', /adata ssd toolbox/i, 'https://www.adata.com/en/support/downloads/'],
    hpsa: ['HP Support Assistant', /hp support assistant/i, 'https://support.hp.com/us-en/help/hp-support-assistant'],
    lenovo: ['Lenovo Vantage', /lenovo (commercial )?vantage/i, 'https://www.lenovo.com/us/en/software/vantage/'],
    predator: ['Acer Predator / Nitro Sense', /predatorsense|nitrosense/i, 'https://www.acer.com/us-en/support'],
    wacom: ['Wacom Center', /wacom (tablet|center)/i, 'https://www.wacom.com/en-us/support/product-support/drivers'],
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
  // programs Windows' own installer (winget) has from the maker: one click installs them (the list is checked in drivers.rs too)
  const INSTALL = { ghub: 'Logitech.GHUB', options: 'Logitech.OptionsPlus', synapse: 'RazerInc.RazerInstaller.Synapse4', icue: 'Corsair.iCUE.5', gg: 'SteelSeries.GG', armoury: 'Asus.ArmouryCrate',
    intelda: 'Intel.IntelDriverAndSupportAssistant', cam: 'NZXT.CAM', elgato: 'Elgato.CameraHub', streamdeck: 'Elgato.StreamDeck', jabra: 'Jabra.Direct', lconnect: 'LianLi.LConnect3' };
  // every known maker: [id, name, site for its logo, group, its programs, driver pages, how Windows names it, what it makes]
  const MAKERS = [
    ['nvidia', 'NVIDIA', 'nvidia.com', 'gpu', ['nvapp'], [['GeForce drivers', 'https://www.nvidia.com/en-us/drivers/']], /nvidia|geforce/i, 'Graphics cards'],
    ['amd', 'AMD', 'amd.com', 'gpu', ['amdsw'], [['Radeon & chipset drivers', 'https://www.amd.com/en/support/download/drivers.html']], /\bamd\b|advanced micro|radeon|ryzen/i, 'Processors, chipsets and Radeon graphics'],
    ['intel', 'Intel', 'intel.com', 'gpu', ['intelda'], [['Intel driver downloads', 'https://www.intel.com/content/www/us/en/download-center/home.html']], /intel/i, 'Processors, Arc graphics, Wi-Fi and Bluetooth'],
    ['logitech', 'Logitech', 'logitech.com', 'gear', ['ghub', 'options'], [['Logitech support', 'https://support.logi.com/hc/en-us']], /logitech|logi\b/i, 'Mice, keyboards, headsets, wheels, webcams'],
    ['razer', 'Razer', 'razer.com', 'gear', ['synapse'], [['Razer support', 'https://mysupport.razer.com/']], /razer/i, 'Mice, keyboards, headsets, laptops'],
    ['hyperx', 'HyperX', 'hyperx.com', 'gear', ['ngenuity'], [['HyperX support', 'https://hyperx.com/pages/support']], /hyperx|quadcast/i, 'Headsets, microphones, keyboards'],
    ['corsair', 'Corsair', 'corsair.com', 'gear', ['icue'], [['Corsair downloads', 'https://www.corsair.com/us/en/s/downloads']], /corsair/i, 'Keyboards, memory, cooling, power supplies'],
    ['steelseries', 'SteelSeries', 'steelseries.com', 'gear', ['gg'], [], /steelseries|arctis/i, 'Headsets, mice, keyboards'],
    ['asus', 'ASUS ROG', 'asus.com', 'gear', ['armoury'], [['ASUS download center', 'https://www.asus.com/support/download-center/']], /\basus\b|\brog\b/i, 'Motherboards, graphics cards, monitors, gear'],
    ['msi', 'MSI', 'msi.com', 'gear', ['msicenter'], [['MSI downloads', 'https://www.msi.com/support/download']], /\bmsi\b|micro-star/i, 'Motherboards, graphics cards, laptops'],
    ['gigabyte', 'GIGABYTE / AORUS', 'gigabyte.com', 'gear', ['gcc'], [], /gigabyte|aorus/i, 'Motherboards, graphics cards, monitors'],
    ['glorious', 'Glorious', 'gloriousgaming.com', 'gear', ['glorious'], [], /glorious/i, 'Mice and keyboards'],
    ['turtle', 'Turtle Beach / ROCCAT', 'turtlebeach.com', 'gear', ['swarm'], [], /turtle beach|roccat/i, 'Headsets, controllers, mice'],
    ['wooting', 'Wooting', 'wooting.io', 'gear', ['wootility'], [], /wooting/i, 'Hall-effect keyboards'],
    ['keychron', 'Keychron', 'keychron.com', 'gear', ['keychron'], [], /keychron/i, 'Keyboards'],
    ['akko', 'Akko', 'akkogear.com', 'gear', [], [['Akko drivers', 'https://en.akkogear.com/download/']], /\bakko\b/i, 'Keyboards'],
    ['xtrfy', 'CHERRY XTRFY', 'cherryxtrfy.com', 'gear', [], [['CHERRY XTRFY downloads', 'https://cherryxtrfy.com/pages/downloads']], /xtrfy|\bcherry\b/i, 'Mice and keyboards'],
    ['zowie', 'ZOWIE', 'zowie.benq.com', 'gear', [], [['ZOWIE support', 'https://zowie.benq.com/en-us/support.html']], /zowie/i, 'Esports mice and monitors'],
    ['xbox', 'Xbox', 'xbox.com', 'gear', ['xboxacc'], [], /xbox/i, 'Controllers'],
    ['sony', 'PlayStation', 'playstation.com', 'gear', ['psfw'], [], /dualsense|playstation|\bsony\b/i, 'DualSense controllers'],
    ['8bitdo', '8BitDo', '8bitdo.com', 'gear', ['bitdo'], [], /8bitdo/i, 'Controllers'],
    ['thrust', 'Thrustmaster', 'thrustmaster.com', 'gear', ['thrust'], [], /thrustmaster/i, 'Wheels and joysticks'],
    ['fanatec', 'Fanatec', 'fanatec.com', 'gear', ['fanatec'], [], /fanatec/i, 'Wheels and pedals'],
    ['wacom', 'Wacom', 'wacom.com', 'gear', ['wacom'], [], /wacom/i, 'Drawing tablets'],
    ['realtek', 'Realtek', 'realtek.com', 'sound', ['realtek'], [['Realtek downloads', 'https://www.realtek.com/Download/Index']], /realtek/i, 'Sound and network chips'],
    ['creative', 'Creative', 'creative.com', 'sound', ['creative'], [], /creative|sound ?blaster/i, 'Sound Blaster cards and speakers'],
    ['elgato', 'Elgato', 'elgato.com', 'sound', ['elgato', 'streamdeck'], [], /elgato/i, 'Stream Deck, cameras, microphones'],
    ['focusrite', 'Focusrite', 'focusrite.com', 'sound', ['focusrite'], [], /focusrite|scarlett/i, 'Audio interfaces'],
    ['rode', 'RØDE', 'rode.com', 'sound', ['rode'], [], /r(ø|o)de\b/i, 'Microphones'], ['shure', 'Shure', 'shure.com', 'sound', ['shure'], [], /shure/i, 'Microphones'],
    ['epos', 'EPOS', 'epos.com', 'sound', ['epos'], [], /\bepos\b|sennheiser/i, 'Headsets'], ['jabra', 'Jabra', 'jabra.com', 'sound', ['jabra'], [], /jabra/i, 'Headsets'],
    ['samsung', 'Samsung', 'samsung.com', 'disk', ['magician'], [], /samsung/i, 'SSDs and monitors'], ['wd', 'Western Digital', 'westerndigital.com', 'disk', ['wddash'], [], /\bwd|western digital/i, 'SSDs and hard drives'],
    ['crucial', 'Crucial', 'crucial.com', 'disk', ['crucial'], [], /crucial|micron|^ct\d/i, 'SSDs and memory'], ['seagate', 'Seagate', 'seagate.com', 'disk', ['seatools'], [], /seagate|^st\d/i, 'Hard drives and SSDs'],
    ['kingston', 'Kingston', 'kingston.com', 'disk', ['kssd', 'fury'], [], /kingston/i, 'SSDs and FURY memory'], ['adata', 'ADATA / XPG', 'adata.com', 'disk', ['adata'], [], /adata|\bxpg\b/i, 'SSDs and memory'],
    ['nzxt', 'NZXT', 'nzxt.com', 'cool', ['cam'], [], /nzxt|kraken/i, 'Cases and coolers'], ['lianli', 'Lian Li', 'lian-li.com', 'cool', ['lconnect'], [], /lian ?li/i, 'Cases and fans'],
    ['cooler', 'Cooler Master', 'coolermaster.com', 'cool', ['masterplus'], [], /cooler ?master/i, 'Coolers, cases, gear'], ['deepcool', 'DeepCool', 'deepcool.com', 'cool', ['deepcool'], [], /deepcool/i, 'Coolers with a screen'],
    ['thermaltake', 'Thermaltake', 'thermaltake.com', 'cool', ['ttrgb'], [], /thermaltake/i, 'Cases, coolers, power supplies'],
    ['lg', 'LG', 'lg.com', 'screen', ['lgosc'], [], /\blg\b/i, 'Monitors'], ['dell', 'Dell / Alienware', 'dell.com', 'screen', ['ddm'], [['Dell drivers', 'https://www.dell.com/support/home']], /\bdell\b|alienware/i, 'PCs and monitors'],
    ['hp', 'HP', 'hp.com', 'screen', ['hpsa'], [['HP drivers', 'https://support.hp.com/us-en/drivers']], /\bhp\b|hewlett/i, 'PCs, printers, OMEN'], ['lenovo', 'Lenovo', 'lenovo.com', 'screen', ['lenovo'], [['Lenovo drivers', 'https://pcsupport.lenovo.com/']], /lenovo/i, 'PCs and Legion laptops'],
    ['acer', 'Acer', 'acer.com', 'screen', ['predator'], [['Acer drivers', 'https://www.acer.com/us-en/support/drivers-and-manuals']], /\bacer\b/i, 'PCs and Predator monitors'],
    ['tplink', 'TP-Link', 'tp-link.com', 'net', [], [['TP-Link drivers', 'https://www.tp-link.com/en/support/download/']], /tp-?link/i, 'Wi-Fi and network'], ['netgear', 'NETGEAR', 'netgear.com', 'net', [], [['NETGEAR drivers', 'https://www.netgear.com/support/download/']], /netgear/i, 'Wi-Fi and network'],
    ['canon', 'Canon', 'canon.com', 'net', [], [['Canon drivers', 'https://www.canon-europe.com/support/']], /canon/i, 'Printers, scanners, cameras'], ['epson', 'Epson', 'epson.com', 'net', [], [['Epson drivers', 'https://epson.com/Support/sl/s']], /epson/i, 'Printers and scanners'], ['brother', 'Brother', 'brother.com', 'net', [], [['Brother drivers', 'https://support.brother.com/']], /brother/i, 'Printers']
  ];
  const MGROUPS = [['gpu', 'Graphics & processors'], ['gear', 'Gaming gear'], ['sound', 'Sound'], ['disk', 'Drives & memory'], ['cool', 'Cooling & cases'], ['screen', 'PCs & monitors'], ['net', 'Network & printers']];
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
  let busy = {}, seen = new Set(load('twb-drv-seen', [])), sel = load('twb-drv-sel', ''), picked = new Set(), msg = '', msgBad = false;
  let doing = {};                     // updates running now: { 'nv' | 'wu:<id>' | 'sw:<winget id>': { step, pct } }
  let openAfter = load('twb-drv-open', true);   // open the maker's app when its update is done
  const subs = new Set();
  const changed = () => { save('twb-drv', { devices: D.devices, wu: D.wu, nv: D.nv, apps: D.apps, at: D.at, wuAt: D.wuAt, err: D.err }); badge(); subs.forEach((f) => f()); };
  let periphAsked = false, openedAt = 0;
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

  // the button of one update: Update → how far it is → gone from the list when it is done
  function upBtn(key, attr, label) {
    const d = doing[key];
    if (!d) return `<button class="gold-btn sm" ${attr} ${Object.keys(doing).length ? 'disabled title="Another update is running"' : ''}>${esc(label || 'Update')}</button>`;
    const t = d.step === 'download' ? `Downloading ${d.pct || 0} %` : 'Installing…';
    return `<span class="drv-prog" data-prog="${esc(key)}"><i style="width:${d.step === 'download' ? d.pct || 0 : 100}%" class="${d.step === 'download' ? '' : 'go'}"></i><b>${t}</b></span>`;
  }
  async function update(key, work, after) {
    if (Object.keys(doing).length) return;
    doing[key] = { step: 'install', pct: 0 }; msg = ''; msgBad = false; subs.forEach((f) => f());
    try { msg = await work(); } catch (e) { msg = String((e && e.message) || e); msgBad = true; }
    delete doing[key];
    subs.forEach((f) => f());
    if (!msgBad && after) await after().catch(() => {});
  }
  // the maker's app, opened after the update (when it is on this PC and you want that)
  async function openMaker(sw) {
    if (!openAfter || !api().openApp) return;
    const a = appOf(sw); if (!a) return;
    if (a.located) return api().run(a.path);
    await api().openApp(SW[sw][0]);
  }
  const reread = () => Promise.all([run('devices', async () => { D.devices = (await api().devices()).list; }), run('apps', async () => { D.apps = await api().apps(locPaths()); fromLocated(); })]);
  if (api() && api().onProgress) api().onProgress((p) => {
    if (!p || !doing[p.key]) return;
    const was = doing[p.key].step; doing[p.key] = { step: p.step, pct: p.pct };
    const el = [...document.querySelectorAll(`[data-prog="${p.key}"]`)];
    if (was !== p.step || !el.length) return subs.forEach((f) => f());
    el.forEach((x) => { x.querySelector('i').style.width = (p.pct || 0) + '%'; x.querySelector('b').textContent = `Downloading ${p.pct || 0} %`; });
  });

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
  // NVIDIA's desktop package fits RTX and GTX 16 cards; laptop chips have their own, so those get NVIDIA's page instead
  const NV_PAGE = 'https://www.nvidia.com/en-us/drivers/';
  const nvFits = () => { const n = devs().filter((d) => d.c === 'DISPLAY' && /nvidia/i.test(d.n)).map((d) => d.n); return n.length > 0 && n.every((x) => /\b(RTX|GTX 16\d\d)\b/i.test(x) && !/laptop|notebook|mobile|max-q|quadro|rtx a?\d{4} ada|rtx pro/i.test(x)); };
  const nvBtn = (label) => (nvFits() ? upBtn('nv', 'data-nv="1" title="Downloads it from NVIDIA, checks NVIDIA’s signature and installs it. The screen can go black for a few seconds."', label) : `<button class="chip" data-open="${NV_PAGE}" title="Laptop and older graphics chips need their own driver">NVIDIA’s driver page</button>`);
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
  /* ---------- All makers: what you have from each, its program and its driver pages ---------- */
  let view = load('twb-drv-view', 'parts'), maker = load('twb-drv-maker', 'nvidia');
  const viewTabs = () => `<div class="seg drv-views"><button class="chip ${view === 'parts' ? 'on' : ''}" data-drvview="parts">My parts</button><button class="chip ${view === 'makers' ? 'on' : ''}" data-drvview="makers">All makers</button></div>`;
  // a logo that can't be fetched: the maker's first letter shows instead
  document.addEventListener('error', (e) => { if (e.target.matches && e.target.matches('.drv-mlogo img')) e.target.remove(); }, true);
  const logoOf = (m) => `<span class="drv-mlogo"><b>${esc(m[1][0])}</b><img src="https://www.google.com/s2/favicons?domain=${m[2]}&sz=64" alt=""></span>`;
  const mine = (m, parts) => parts.filter((p) => m[6].test(`${p.maker || ''} ${p.name || ''}`));
  const mDevs = (m) => devs().filter((x) => m[6].test(`${x.n} ${x.m} ${x.p}`));
  function makersLeft(parts) {
    return `<section class="pane grow"><div class="pane-head"><h3>Drivers</h3>${viewTabs()}</div><div class="pane-body">${MGROUPS.map(([g, t]) => `<div class="sub-h">${t}</div><div class="drv-makers">${MAKERS.filter((m) => m[3] === g).map((m) => {
      const own = mine(m, parts).length || mDevs(m).length, inst = m[4].filter((k) => appOf(k)).length, up = m[4].some((k) => wingetOf(k));
      return `<button class="drv-mk ${m[0] === maker ? 'on' : ''}" data-drvmaker="${m[0]}" title="${esc(m[7])}">${logoOf(m)}<span><b>${esc(m[1])}</b><small>${up ? 'Update ready' : inst ? 'Installed' : own ? 'In your PC' : esc(m[7])}</small></span>${up ? '<i class="drv-mdot up"></i>' : own || inst ? '<i class="drv-mdot"></i>' : ''}</button>`;
    }).join('')}</div>`).join('')}</div></section>`;
  }
  function makerRight(parts) {
    const m = MAKERS.find((x) => x[0] === maker) || MAKERS[0], own = mine(m, parts), ds = mDevs(m), nvp = m[0] === 'nvidia' ? own.find((p) => p.kind === 'gpu') : null, nv = nvp && nvFor(nvp);
    return `<section class="pane grow"><div class="pane-head"><h3>${esc(m[1])}</h3><span class="muted-s">${esc(m[7])}</span></div><div class="pane-body drv-maker">
      ${own.length ? `<div class="sub-h">You have</div><ul class="list">${own.map((p) => `<li class="hw-myrow"><span class="hw-k">${esc(p.label)}</span><span class="hw-n"><b>${esc(p.name)}</b><small>${esc(subline(p))}</small></span><span class="drv-st s-${status(p)}" title="${esc(ST[status(p)][1])}">${ST[status(p)][0]}</span></li>`).join('')}</ul>` : '<p class="muted-s">The book found nothing from this maker in this PC.</p>'}
      ${nv && nv.newer ? `<div class="drv-nv new"><b>NVIDIA driver ${esc(nv.latest)}</b><span>You have <b>${esc(nv.have)}</b></span>${nvBtn(`Update to ${nv.latest}`)}</div>` : ''}
      ${m[4].length ? `<div class="sub-h">Its programs</div>${m[4].map(swCard).join('')}` : ''}
      ${m[5].length ? `<div class="sub-h">Drivers</div><div class="drv-btns">${m[5].map(([t, u]) => `<button class="chip" data-open="${esc(u)}">${esc(t)} ↗</button>`).join('')}</div>` : ''}
      ${ds.length ? `<div class="sub-h">Its drivers in Windows</div><table class="drv-tbl"><tr><th>Driver</th><th>Version</th><th>Date</th></tr>${ds.slice(0, 14).map((x) => `<tr><td title="${esc(x.n)}">${esc(x.n)}</td><td>${esc(x.v)}</td><td>${esc(fmtDate(x.d))}</td></tr>`).join('')}</table>${ds.length > 14 ? `<small class="muted-s">+ ${ds.length - 14} more</small>` : ''}` : ''}
      ${msg ? `<p class="${msgBad ? 'bad' : 'ok'} drv-msg">${esc(msg)}</p>` : ''}</div></section>`;
  }
  // a maker's program: installed or not, its version, and one button that does the next useful thing
  function swCard(k) {
    const s = SW[k], app = appOf(k), wg = wingetOf(k);
    return `<div class="drv-sw"><b>${esc(s[0])}</b><span>${app ? `Installed${app.ver ? ' · ' + esc(app.ver) : ''}` : s[1] ? 'Not found on this PC' : 'Works in the browser'}${wg ? ` · <b class="gold">${esc(wg.avail)} is out</b>` : ''}</span><span class="drv-swb">
      ${wg ? upBtn('sw:' + wg.id, `data-up="${esc(wg.id)}" data-sw="${esc(k)}"`) : !app && INSTALL[k] ? upBtn('in:' + k, `data-drvinstall="${k}" title="Windows’ own installer downloads it from the maker and installs it"`, 'Install') : ''}
      <button class="chip" data-open="${esc(s[2])}">${app ? 'Website' : 'Get it from the maker'} ↗</button>
      ${!app && s[1] ? `<button class="chip" data-locate="${esc(k)}" title="It is on this PC but the book doesn't see it? Choose its program (.exe)">Locate</button>` : ''}</span></div>`;
  }
  function left(parts) {
    parts = withFound(parts);
    lastParts = parts.map((p) => ({ key: p.key, kind: p.kind, label: p.label, name: p.name, maker: p.maker }));
    save('twb-drv-parts', lastParts);
    // looked up when you open the tab (not again within 10 minutes)
    if (!busy.devices && !busy.wu && Date.now() - openedAt > 10 * 60e3) { openedAt = Date.now(); setTimeout(() => check(true), 0); }
    // what is plugged in is read on every visit (it changes more often than drivers do)
    if (!periphAsked && !busy.periph) { periphAsked = true; setTimeout(() => { const a = api(); if (!a) { D.periph = DEMO.periph; changed(); } else run('periph', async () => { D.periph = (await a.peripherals()).list; }); }, 0); }
    if (!sel || !parts.some((p) => p.key === sel)) sel = parts[0] ? parts[0].key : '';
    if (view === 'makers') return makersLeft(parts);
    const groups = [['pc', 'In the PC'], ['rig', 'At the desk'], ['found', 'Plugged in — found by Windows']];
    const n = (s) => parts.filter((p) => status(p) === s).length;
    return `<section class="pane grow"><div class="pane-head"><h3>Drivers</h3>${viewTabs()}<span class="muted-s">${D.at ? `checked ${ago(D.at)}` : busy.devices ? 'reading…' : ''}</span></div>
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
    if (view === 'makers') return makerRight(parts);
    const p = parts.find((x) => x.key === sel), ups = updates(parts);
    const wuBusy = busy.wu, anyBusy = Object.values(busy).some(Boolean);
    const upRows = ups.map((x) => `<li class="drv-up">
        ${x.kind === 'wu' ? `<input type="checkbox" class="drv-pick" data-id="${esc(x.u.id)}" ${picked.has(x.u.id) ? 'checked' : ''}>` : '<i class="drv-dot"></i>'}
        <span class="drv-upn"><b>${esc(x.title)}</b><small>${esc(x.sub)}</small></span>
        ${x.kind === 'wu' ? '<span class="drv-src">Windows Update</span>' + upBtn('wu:' + x.u.id, `data-wu="${esc(x.u.id)}"`) : x.kind === 'nv' ? nvBtn() : upBtn('sw:' + x.w.id, `data-up="${esc(x.w.id)}" data-sw="${esc(x.sw)}"`)}</li>`).join('');
    const detail = p ? partDetail(p) : '<p class="muted-s">Pick a part on the left page.</p>';
    return `<section class="pane drv-detail"><div class="pane-head"><h3>${esc(p ? p.name : 'Drivers')}</h3>${p ? `<span class="drv-st s-${status(p)}">${ST[status(p)][0]}</span>` : ''}</div><div class="pane-body">${detail}</div></section>
      <section class="pane grow drv-ups"><div class="pane-head"><h3 class="h-full">Updates</h3><span class="muted-s">${wuBusy ? 'Windows Update is looking…' : `Checked ${ago(D.wuAt)}`}</span>
        <button class="chip drv-check" ${anyBusy ? 'disabled' : ''}>${anyBusy ? 'Checking…' : 'Check now'}</button></div>
        <div class="pane-body">${ups.length ? `<ul class="drv-uplist">${upRows}</ul>
          <label class="drv-openaf"><input type="checkbox" class="drv-open" ${openAfter ? 'checked' : ''}> Open the maker’s app when its update is done</label>
          ${ups.filter((x) => x.kind === 'wu').length > 1 ? `<div class="drv-btns"><button class="gold-btn sm drv-install" ${busy.install ? 'disabled' : ''}>${busy.install ? 'Installing…' : picked.size ? `Install ${picked.size} chosen` : 'Install all from Windows Update'}</button><span class="muted-s">Windows asks for permission; a restart may be needed.</span></div>` : ''}`
          : `<p class="muted-s">${wuBusy ? 'Looking for newer drivers… (about a minute)' : D.wuAt ? 'Everything is up to date.' : 'Press Check now to look for newer drivers.'}</p>`}
        ${D.err.wu ? `<p class="bad">Windows Update: ${esc(D.err.wu)}</p>` : ''}${D.err.install ? `<p class="bad">${esc(D.err.install)}</p>` : ''}${msg ? `<p class="${msgBad ? 'bad' : 'ok'} drv-msg">${esc(msg)}</p>` : ''}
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
        ${nv.newer && nv.info.url ? nvBtn(`Update to ${nv.latest} · ${nv.info.size || ''}`) : nv.have ? '<span class="ok">Up to date</span>' : ''}</div>` : ''}
      ${sw ? `<div class="drv-sw"><b>${esc(SW[sw][0])}</b><span>${app ? `${app.located ? 'Located by you' : 'Installed'}${app.ver ? ' · ' + esc(app.ver) : ''}` : SW[sw][1] ? (located[sw] && located[sw].ok === false ? 'The program you located is gone' : 'Not found on this PC') : 'Works in the browser'}${wg ? ` · <b class="gold">${esc(wg.avail)} is out</b>` : ''}</span>
        <span class="drv-swb">${wg ? upBtn('sw:' + wg.id, `data-up="${esc(wg.id)}" data-sw="${esc(sw)}"`) : ''}
        ${!app && SW[sw][1] ? `<button class="gold-btn sm" data-open="${esc(SW[sw][2])}">Get ${esc(SW[sw][0])} ↗</button><button class="chip" data-locate="${esc(sw)}" title="It is on this PC but the book doesn't see it? Choose its program (.exe)">Locate software</button>` : ''}
        ${app && app.located ? `<button class="chip" data-run="${esc(sw)}">Open</button><button class="chip" data-locate="${esc(sw)}" title="Choose another program">Change</button><button class="chip" data-forget="${esc(sw)}" title="Forget the program you located">Forget</button>` : ''}</span>
        ${app && app.located ? `<small class="drv-loc" title="${esc(app.path)}">${esc(app.path)}</small>` : ''}</div>` : ''}
      ${ds.length ? `<table class="drv-tbl"><tr><th>Driver in Windows</th><th>Version</th><th>Date</th></tr>${ds.slice(0, 12).map((d) => `<tr><td title="${esc(d.n)}">${esc(d.n)}<small>${esc(d.p || d.m)}</small></td><td>${esc(d.v)}</td><td>${esc(fmtDate(d.d))}</td></tr>`).join('')}</table>${ds.length > 12 ? `<small class="muted-s">+ ${ds.length - 12} more</small>` : ''}`
        : `<p class="muted-s">${status(p) === 'none' ? 'This part needs no driver.' : 'Windows uses its own built-in driver for this — nothing to install.'}</p>`}
      ${wu.map((u) => `<div class="drv-nv new"><b>${esc(u.model || u.t)}</b><span>Newer driver from Windows Update${u.d ? ` (${esc(fmtDate(u.d))})` : ''}</span>${upBtn('wu:' + u.id, `data-wu="${esc(u.id)}"`)}</div>`).join('')}
      ${links.length ? `<div class="drv-btns">${links.map(([t, u]) => `<button class="chip" data-open="${esc(u)}">${esc(t)} ↗</button>`).join('')}</div>` : ''}`;
  }
  // clicks on either page; true when handled
  async function click(e) {
    const t = e.target;
    const vw = t.closest('[data-drvview]'); if (vw) { view = vw.dataset.drvview; save('twb-drv-view', view); msg = ''; subs.forEach((f) => f()); return true; }
    const mk = t.closest('[data-drvmaker]'); if (mk) { maker = mk.dataset.drvmaker; save('twb-drv-maker', maker); msg = ''; subs.forEach((f) => f()); return true; }
    const ins = t.closest('[data-drvinstall]');
    if (ins) {
      const k = ins.dataset.drvinstall, a = api();
      if (!a) { msg = 'Installing works in the app — this is the preview.'; msgBad = false; subs.forEach((f) => f()); return true; }
      await update('in:' + k, async () => { await a.install(INSTALL[k]); return `${SW[k][0]} is installed.`; }, reread);
      return true;
    }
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
    if (t.closest('.drv-open')) { openAfter = t.closest('.drv-open').checked; save('twb-drv-open', openAfter); return true; }
    const ub = t.closest('[data-nv], [data-wu], [data-up]');
    if (ub) {
      const a = api();
      if (!a) { msg = 'Updating works in the app — this is the preview.'; msgBad = false; subs.forEach((f) => f()); return true; }
      if (ub.dataset.nv) {
        await update('nv', async () => {
          const r = await a.nvInstall();
          const now = nvVer(r.now);
          return now === r.version ? `NVIDIA driver ${r.version} is installed${r.reboot ? ' — restart the PC to finish' : ''}.` : `NVIDIA's installer finished — restart the PC to finish the change to ${r.version}.`;
        }, async () => { await reread(); await openMaker('nvapp'); });
      } else if (ub.dataset.wu) {
        const id = ub.dataset.wu;
        await update('wu:' + id, async () => {
          const r = await a.wuInstall([id]);
          if (r.error) throw new Error(r.error);
          if (!r.done && r.msg !== 'Already installed') throw new Error(r.msg || 'Windows Update did not install it');
          picked.delete(id); if (D.wu && D.wu.list) D.wu.list = D.wu.list.filter((u) => u.id !== id);
          return `The driver is installed${r.reboot ? ' — restart the PC to finish' : ''}.`;
        }, reread);
      } else {
        const k = ub.dataset.sw;
        await update('sw:' + ub.dataset.up, async () => {
          const r = await a.upgrade(ub.dataset.up);
          if (!r || !r.ok) throw new Error((r && r.error) || 'The update did not finish');
          return `${SW[k] ? SW[k][0] : 'The app'} is updated.`;
        }, async () => { await reread(); if (SW[k]) await openMaker(k); });
      }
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
        if (r.error) throw new Error(r.error);
        msgBad = !r.done && r.msg !== 'Already installed';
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
