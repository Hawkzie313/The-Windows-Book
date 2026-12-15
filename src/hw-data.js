/* =========================================================
   Hardware chapter — the numbers behind the advice.
   Relative speeds are rough averages from public reviews (games at 1440p for graphics cards; the RTX 4060 = 100).
   They are for comparing, not exact frame rates.
   ========================================================= */
(function () {
  // graphics chips → relative speed in games
  const GPU = [
    ['RTX 5090', 380], ['RTX 4090', 330], ['RTX 5080', 262], ['RTX 4080 SUPER', 247], ['RTX 4080', 240], ['RX 7900 XTX', 236], ['RTX 5070 Ti', 226],
    ['RX 9070 XT', 218], ['RTX 4070 Ti SUPER', 206], ['RX 7900 XT', 200], ['RX 9070', 193], ['RX 9070 GRE', 180], ['RTX 4070 Ti', 190], ['RTX 3090 Ti', 186], ['RTX 5070', 176],
    ['RTX 4070 SUPER', 175], ['RX 7900 GRE', 170], ['RTX 3090', 166], ['RX 6950 XT', 165], ['RTX 3080 Ti', 160], ['RX 7800 XT', 156], ['RX 6900 XT', 155],
    ['RTX 3080 12GB', 152], ['RTX 4070', 150], ['RTX 3080', 147], ['RX 6800 XT', 145], ['RX 7700 XT', 134], ['RX 9060 XT', 130], ['RTX 5060 Ti', 127],
    ['RX 6800', 125], ['RTX 3070 Ti', 125], ['RTX 4060 Ti', 118], ['RTX 3070', 117], ['RTX 2080 Ti', 115], ['RX 6750 XT', 112], ['RTX 5060', 110],
    ['RX 6700 XT', 108], ['ARC B580', 105], ['RTX 3060 Ti', 104], ['RTX 2080 SUPER', 100], ['RTX 4060', 100], ['RX 6700', 100], ['RX 7600 XT', 98],
    ['RTX 2080', 96], ['RX 7600', 95], ['ARC A770', 95], ['RX 6650 XT', 92], ['ARC B570', 90], ['RTX 2070 SUPER', 89], ['RX 6600 XT', 88], ['ARC A750', 87],
    ['GTX 1080 TI', 85], ['RTX 3060', 82], ['RTX 2070', 80], ['RX 6600', 78], ['RX 5700 XT', 78], ['ARC A580', 75], ['RTX 2060 SUPER', 75],
    ['RADEON VII', 72], ['RX 5700', 70], ['GTX 1080', 68], ['RTX 2060', 66], ['GTX 1070 TI', 62], ['RX VEGA 64', 60], ['RX 5600 XT', 60], ['GTX 1660 TI', 55],
    ['GTX 1660 SUPER', 55], ['GTX 1070', 55], ['RX VEGA 56', 54], ['RTX 3050', 52], ['GTX 980 TI', 50], ['GTX 1660', 48], ['RX 590', 45], ['RX 580', 42],
    ['GTX 1650 SUPER', 42], ['GTX 1060', 41], ['GTX 980', 40], ['RX 570', 37], ['RX 6500 XT', 37], ['GTX 970', 34], ['GTX 1650', 33], ['ARC A380', 30],
    ['RX 6400', 28], ['RX 9060', 115], ['RTX 5050', 85], ['RX 480', 40], ['RX 5500 XT', 45], ['RX 470', 37], ['RX 460', 25], ['ARC A310', 22], ['RX 550', 12], ['GTX 1050 TI', 24], ['RX 560', 20], ['GTX 1050', 18], ['GT 1030', 10],
    ['RADEON 890M', 34], ['RADEON 780M', 30], ['RADEON 760M', 24], ['ARC 140V', 28], ['IRIS XE', 12], ['RADEON GRAPHICS', 12], ['UHD GRAPHICS', 7], ['HD GRAPHICS', 5]
  ].map(([k, v]) => [k.toUpperCase(), v]).sort((a, b) => b[0].length - a[0].length);   // the longest name wins ("RTX 4070 Ti SUPER" before "RTX 4070")
  const norm = (s) => String(s || '').toUpperCase().replace(/(\d) GB\b/g, '$1GB').replace(/\(R\)|\(TM\)|NVIDIA|GEFORCE|AMD|INTEL|RADEON(?= RX)|\bGB\b/g, ' ').replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  /** speed of a graphics chip by name (e.g. "NVIDIA GeForce RTX 4090", "GeForce RTX 3060 12GB") — null when unknown */
  function gpuScore(name) {
    const n = norm(name);
    if (!n) return null;
    const hit = GPU.find(([k]) => (' ' + n + ' ').includes(' ' + k + ' '));
    if (!hit) return null;
    return Math.round(hit[1] * (/LAPTOP|MOBILE|MAX Q/.test(n) ? 0.78 : 1));
  }
  const gpuKey = (name) => { const n = norm(name); const hit = GPU.find(([k]) => (' ' + n + ' ').includes(' ' + k + ' ')); return hit ? hit[0] : ''; };

  // processor families: speed per clock (Zen 3 = 1), the socket, and the year
  const ARCH = {
    'Zen 6': [1.45, 'AM5', 2026], 'Zen 5': [1.30, 'AM5', 2024], 'Zen 4': [1.15, 'AM5', 2022], 'Zen 3': [1.0, 'AM4', 2020], 'Zen 3+': [1.02, 'AM4', 2022], 'Zen 2': [0.85, 'AM4', 2019],
    'Zen+': [0.75, 'AM4', 2018], 'Zen': [0.70, 'AM4', 2017], 'Nova Lake': [1.35, 'LGA 1954', 2026], 'Arrow Lake Refresh': [1.24, 'LGA 1851', 2026], 'Arrow Lake': [1.20, 'LGA 1851', 2024],
    'Raptor Lake Refresh': [1.18, 'LGA 1700', 2023], 'Raptor Lake': [1.17, 'LGA 1700', 2022], 'Alder Lake': [1.12, 'LGA 1700', 2021], 'Rocket Lake': [1.0, 'LGA 1200', 2021],
    'Comet Lake': [0.86, 'LGA 1200', 2020], 'Coffee Lake Refresh': [0.85, 'LGA 1151', 2018], 'Coffee Lake': [0.84, 'LGA 1151', 2017], 'Kaby Lake': [0.80, 'LGA 1151', 2017],
    'Skylake': [0.79, 'LGA 1151', 2015], 'Broadwell': [0.72, 'LGA 1150', 2015], 'Haswell Refresh': [0.71, 'LGA 1150', 2014], 'Haswell': [0.71, 'LGA 1150', 2013],
    'Ivy Bridge': [0.62, 'LGA 1155', 2012], 'Sandy Bridge': [0.58, 'LGA 1155', 2011], 'Excavator': [0.55, 'AM4', 2016], 'Steamroller': [0.5, 'FM2+', 2014], 'Piledriver': [0.48, 'AM3+', 2012],
    'Meteor Lake': [1.10, '', 2023], 'Lunar Lake': [1.15, '', 2024]
  };
  // a processor name → its family when the parts list doesn't know it (your own PC)
  function guessArch(name) {
    const n = String(name || '');
    let m;
    if ((m = /Ryzen \d+ (\d)(\d)\d\d/i.exec(n))) {
      const g = +m[1];
      return { 9: 'Zen 5', 7: 'Zen 4', 5: 'Zen 3', 3: 'Zen 2', 2: 'Zen+', 1: 'Zen', 8: 'Zen 4', 6: 'Zen 3+' }[g] || '';
    }
    if (/Core\(?T?M?\)? Ultra \d+ 2\d\d/i.test(n)) return 'Arrow Lake';
    if (/Ultra \d+ 1\d\d/i.test(n)) return 'Meteor Lake';
    if ((m = /i\d-(\d{4,5})/i.exec(n))) {
      const v = m[1], gen = v.length === 5 ? +v.slice(0, 2) : +v[0];
      return { 14: 'Raptor Lake Refresh', 13: 'Raptor Lake', 12: 'Alder Lake', 11: 'Rocket Lake', 10: 'Comet Lake', 9: 'Coffee Lake Refresh', 8: 'Coffee Lake',
        7: 'Kaby Lake', 6: 'Skylake', 5: 'Broadwell', 4: 'Haswell', 3: 'Ivy Bridge', 2: 'Sandy Bridge' }[gen] || '';
    }
    return '';
  }
  // a family the table doesn't know yet: new ones (from this year or last) are as fast as the newest known
  const archGuessIpc = (c) => (c.yr && c.yr >= new Date().getFullYear() - 1 ? 1.35 : /zen|lake/i.test(c.arch || '') ? 1.1 : 0.8);
  // games: clock × speed per clock, 6–8 fast cores help, X3D cache helps a lot; Ryzen 5 5600X ≈ 100
  function cpuGame(c) {
    const a = ARCH[c.arch] || [archGuessIpc(c)];
    const boost = c.boost || c.clock || 3.5, cores = c.cores || 4;
    const s = a[0] * boost * (1 + Math.min(cores, 8) / 8 * 0.6) * (/X3D/i.test(c.name) ? 1.22 : 1);
    return Math.round(Math.pow(s / (1.0 * 4.6 * 1.45), 0.75) * 100);   // games stop scaling at the top end
  }
  // work that uses every core (coding builds, rendering, many apps); Ryzen 5 5600X ≈ 100
  function cpuWork(c) {
    const a = ARCH[c.arch] || [archGuessIpc(c)];
    const boost = c.boost || c.clock || 3.5, cores = c.cores || 4;
    const s = a[0] * boost * 0.85 * Math.pow(cores, 0.9) * (c.smt === false ? 1 : 1.2);
    return Math.round(s / (1.0 * 4.6 * 0.85 * Math.pow(6, 0.9) * 1.2) * 100);
  }

  const USES = [
    ['gaming', 'Gaming'], ['office', 'Office & everyday'], ['coding', 'Coding'], ['designing', 'Designing (photo, video, 3D)'], ['multitasker', 'Multitasking'], ['server', 'Server / home lab'], ['ai', 'AI (run models on your PC)']
  ];
  // how much each part matters for a use, and how much RAM it wants
  const NEED = {
    gaming: { gpu: 1.0, cpu: 0.55, ram: 0.35, ssd: 0.25, ramGb: 32, cpuKind: 'game' },
    office: { gpu: 0.05, cpu: 0.4, ram: 0.8, ssd: 0.9, ramGb: 16, cpuKind: 'work' },
    coding: { gpu: 0.1, cpu: 0.9, ram: 0.8, ssd: 0.6, ramGb: 32, cpuKind: 'work' },
    designing: { gpu: 0.8, cpu: 0.7, ram: 0.8, ssd: 0.5, ramGb: 64, cpuKind: 'work' },
    multitasker: { gpu: 0.3, cpu: 0.8, ram: 1.0, ssd: 0.5, ramGb: 64, cpuKind: 'work' },
    server: { gpu: 0.0, cpu: 0.7, ram: 0.9, ssd: 0.9, ramGb: 64, cpuKind: 'work' },
    // local AI (chat models, image generation): video memory decides what runs at all, then GPU speed and system memory
    ai: { gpu: 0.9, vram: 1.2, cpu: 0.3, ram: 0.6, ssd: 0.5, ramGb: 64, cpuKind: 'work' }
  };
  const BUDGETS = [5, 10, 25, 50, 75, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 4000, 5000, 7000, 9000];
  // roughly what a graphics card of that speed needs from the power supply (whole PC)
  // small things that help, for any budget: [name, typical US price, why, shop search words]
  const COMMON = [
    ['Thermal paste', 8, 'Fresh paste under the cooler lowers the processor’s temperature by several degrees on an older PC', 'thermal paste Arctic MX-6'],
    ['Compressed air or an electric duster', 10, 'Dust-free fans and filters keep the PC cool and quiet', 'electric air duster PC'],
    ['Velcro cable ties', 6, 'Tidy cables let air flow through the case', 'velcro cable ties'],
    ['Surge protector power strip', 20, 'Protects the PC from power spikes in storms', 'surge protector power strip'],
    ['Isopropyl alcohol and cotton swabs', 5, 'Cleans old thermal paste, sticky fan blades and dirty contacts safely', 'isopropyl alcohol 99 electronics'],
    ['Microfibre cloths', 4, 'Clean the screen and glass side panel without scratches', 'microfiber cleaning cloth'],
    ['Zip ties', 3, 'Bundle loose cables behind the motherboard tray', 'zip ties small']
  ];
  const ACCESSORIES = {
    gaming: [['Cat 6 network cable', 8, 'A cable instead of Wi-Fi gives steadier ping in online games', 'cat6 ethernet cable'],
      ['DisplayPort 1.4 cable', 12, 'Needed for high refresh rates (144 Hz and up) on most gaming monitors', 'displayport 1.4 cable vesa certified'],
      ['Large desk mouse pad', 12, 'Room for low-sensitivity aiming', 'xxl desk mouse pad'],
      ['120 mm case fan', 12, 'More fresh air for the graphics card means higher, steadier clocks', '120mm case fan pwm'],
      ['Headset stand', 15, 'Keeps the headset safe and the desk tidy', 'headset stand'],
      ['Wireless controller', 45, 'Many games play better from the couch', 'xbox wireless controller pc'],
      ['Gaming mouse', 30, 'A light mouse with a good sensor is the cheapest aim upgrade', 'lightweight gaming mouse'],
      ['Gaming headset', 60, 'Hear footsteps and where they come from — and your team hears you clearly', 'gaming headset'],
      ['USB microphone', 50, 'Clear voice in team chat and streams, without the headset mic’s hiss', 'usb microphone'],
      ['1 TB NVMe SSD for games', 60, 'Games load much faster from an NVMe drive than from a hard disk', 'nvme ssd 1tb']],
    office: [['Ergonomic mouse', 25, 'A vertical or shaped mouse is easier on the wrist all day', 'ergonomic vertical mouse'],
      ['Wrist rest', 12, 'Less strain when typing a lot', 'keyboard wrist rest'],
      ['Monitor riser', 20, 'The screen at eye height saves your neck', 'monitor stand riser'],
      ['USB-C hub', 25, 'More ports for sticks, card readers and screens', 'usb c hub'],
      ['Webcam with cover', 30, 'Clearer video calls than a laptop camera', '1080p webcam privacy cover'],
      ['Quiet keyboard', 30, 'Comfortable typing without the noise', 'quiet keyboard']],
    coding: [['Mechanical keyboard', 50, 'Typing all day is nicer on good switches', 'mechanical keyboard'],
      ['Monitor arm', 35, 'Turn a screen to portrait for long files', 'monitor arm'],
      ['External SSD for backups', 60, 'Back up your projects — a lost drive costs more than any upgrade', 'external ssd 1tb'],
      ['USB-C hub', 25, 'Phones, test devices and sticks all at once', 'usb c hub'],
      ['Blue light-free desk lamp', 25, 'A screen bar lamp lights the desk without glare', 'monitor light bar']],
    designing: [['Drawing tablet', 40, 'Much more precise than a mouse for retouching and drawing', 'drawing tablet small'],
      ['SD card reader', 12, 'Fast import from cameras', 'usb 3 sd card reader'],
      ['External SSD for projects', 60, 'Fast space for big photo and video files', 'external ssd 1tb'],
      ['Screen bar lamp', 25, 'Even light without reflections on the screen', 'monitor light bar']],
    multitasker: [['Second monitor', 100, 'More screen space is the biggest multitasking upgrade', '24 inch monitor ips'],
      ['Monitor arm', 35, 'Arrange two screens freely', 'dual monitor arm'],
      ['USB-C hub', 25, 'Everything plugged in at once', 'usb c hub'],
      ['KVM switch', 30, 'One keyboard and mouse for two computers', 'kvm switch usb']],
    server: [['UPS (battery backup)', 60, 'Keeps the server running through short power cuts and shuts it down safely', 'ups battery backup 600va'],
      ['Gigabit network switch', 20, 'More wired ports for the server and devices', 'gigabit network switch 8 port'],
      ['Cat 6 network cable', 8, 'Wired is faster and steadier than Wi-Fi', 'cat6 ethernet cable'],
      ['2.5 GbE USB network adapter', 20, 'Faster file transfers to the server', '2.5gbe usb adapter'],
      ['External drive for backups', 70, 'A server needs a backup somewhere else', 'external hard drive 4tb']],
    ai: [['External SSD for models', 60, 'AI models are big (5–50 GB each) — keep them on fast storage', 'external ssd 1tb'],
      ['120 mm case fans', 12, 'AI keeps the graphics card at full load for a long time — more airflow keeps it fast', '120mm case fan pwm'],
      ['Cat 6 network cable', 8, 'Downloading big models over a cable is faster', 'cat6 ethernet cable']]
  };
  const accessories = (use) => [...(ACCESSORIES[use] || []), ...COMMON];
  const psuFor = (score) => score >= 300 ? 1000 : score >= 220 ? 850 : score >= 160 ? 750 : score >= 110 ? 650 : 550;
  // graphics cards and processors from about the last five years (older ones are still in the full list)
  // "last five years": by year when the database knows it, otherwise by the chip's family
  const thisYear = new Date().getFullYear();
  const OLD_GPU = /\b(GTX|GT \d|RX \d{3}\b|RX 5\d{3}|VEGA|RADEON VII|RTX 20\d0|TITAN RTX|QUADRO)/i;
  const OLD_ARCH = /bridge|haswell|broadwell|skylake|kaby|coffee|cascade|piledriver|steamroller|excavator|bulldozer|vishera|^zen\+?$|^zen 2$/i;
  const OLD_SOCKET = /^(AM[123]|AM3\+|FM\d|LGA (775|115\d|1366|2011)|LGA 1151|TR4|sTRX4|G34|Integrated)/i;
  function recent(kind, p) {
    if (p.yr) return p.yr >= thisYear - 5;
    if (kind === 'gpu') return !OLD_GPU.test(p.chip || p.n);
    if (kind === 'cpu') return !OLD_ARCH.test(p.arch || '') && !OLD_SOCKET.test(p.sock || '');
    if (kind === 'board') return !OLD_SOCKET.test(p.sock || '') && p.ddr !== 'DDR3';
    if (kind === 'ram') return p.ddr === 'DDR4' || p.ddr === 'DDR5' || p.ddr === 'DDR6';
    if (kind === 'storage') return p.type !== 'HDD' || (p.cap || 0) >= 4000;
    return true;
  }
  // workstation cards are left out of the upgrade advice (they cost far more for the same games)
  const PRO_GPU = /quadro|\bRTX [A]\d{4}|ada|\bpro\b|blackwell|firepro|radeon pro|titan/i;

  /* ---------- prices: the parts database has none, so these are typical US street prices (estimates) ---------- */
  const GPU_PRICE = [['RTX 5090', 2200], ['RTX 4090', 1900], ['RTX 5080', 1050], ['RTX 4080 SUPER', 1000], ['RTX 4080', 1000], ['RX 7900 XTX', 850], ['RTX 5070 TI', 780],
    ['RX 9070 XT', 650], ['RTX 4070 TI SUPER', 800], ['RX 7900 XT', 650], ['RX 9070 GRE', 520], ['RX 9070', 580], ['RTX 4070 TI', 700], ['RTX 5070', 570],
    ['RTX 4070 SUPER', 600], ['RX 7900 GRE', 550], ['RX 7800 XT', 480], ['RTX 4070', 520], ['RX 7700 XT', 400], ['RX 9060 XT 16GB', 370], ['RX 9060 XT', 320],
    ['RTX 5060 TI 16GB', 450], ['RTX 5060 TI', 390], ['RTX 4060 TI', 400], ['RTX 5060', 300], ['ARC B580', 260], ['RX 7600 XT', 320], ['RTX 4060', 290],
    ['RX 7600', 260], ['ARC B570', 220], ['RX 9060', 280], ['RTX 5050', 250], ['ARC A770', 270], ['ARC A750', 200], ['RX 6650 XT', 240], ['RX 6600', 200],
    ['RTX 3060', 280], ['RTX 3050', 190], ['ARC A580', 170], ['RX 6500 XT', 150], ['ARC A380', 120], ['RX 6400', 120]].map(([k, v]) => [k.toUpperCase(), v]).sort((a, b) => b[0].length - a[0].length);
  // a card the list doesn't know: priced from its speed (about $3.3 per point, more at the top)
  function gpuPrice(chip) {
    const n = norm(chip), hit = GPU_PRICE.find(([k]) => (' ' + n + ' ').includes(' ' + k + ' '));
    if (hit) return hit[1];
    const sc = gpuScore(chip);
    return sc ? Math.round(sc * (sc > 200 ? 4.5 : 3.0) / 10) * 10 : null;
  }
  // processors: from speed, family and cores
  // a processor from the parts database → what the speed sums need
  const cpuSpec = (p) => ({ name: p.n, arch: p.arch, boost: p.boost || p.base, cores: p.c, smt: p.smt, yr: p.yr, sock: p.sock });
  // typical street prices of popular processors; others are worked out from speed
  const CPU_PRICE = { '5600': 110, '5600X': 130, '5600X3D': 230, '5700X': 150, '5700X3D': 220, '5800X': 180, '5800X3D': 330, '5900X': 250, '5950X': 330, '5500': 85, '5700G': 170,
    '7600': 190, '7600X': 200, '7700': 270, '7700X': 260, '7800X3D': 400, '7900': 340, '7900X': 330, '7950X': 480, '7950X3D': 560, '7900X3D': 380, '8600G': 200, '8700G': 290,
    '9600': 210, '9600X': 220, '9700X': 300, '9800X3D': 480, '9900X': 380, '9900X3D': 560, '9950X': 560, '9950X3D': 690,
    'I3-12100F': 75, 'I5-12400F': 110, 'I5-12400': 140, 'I5-12600K': 160, 'I7-12700K': 220, 'I9-12900K': 280, 'I5-13400F': 160, 'I5-13600K': 230, 'I7-13700K': 300, 'I9-13900K': 400,
    'I5-14400F': 170, 'I5-14600K': 250, 'I5-14600KF': 230, 'I7-14700K': 330, 'I7-14700KF': 310, 'I9-14900K': 430, 'I9-14900KF': 410,
    'ULTRA 5 225F': 180, 'ULTRA 5 245K': 230, 'ULTRA 7 265K': 290, 'ULTRA 7 265KF': 270, 'ULTRA 9 285K': 550 };
  function cpuPrice(p) {
    const nm = norm(p.n || p.name).replace(/\bI([3579])[- ](\d{4,5})/, 'I$1-$2').replace(/^.*RYZEN \d /, '');
    const tok = (/(I[3579]-\d{4,5}[A-Z]*|ULTRA \d \d{3}[A-Z]*|\b\d{4}X3D|\b\d{4}[A-Z]?\b)/.exec(nm) || [])[0];
    if (tok && CPU_PRICE[tok] && !/THREADRIPPER|PRO /.test(norm(p.n))) return CPU_PRICE[tok];
    const c = cpuSpec(p), g = cpuGame(c), w = cpuWork(c);
    let p2 = 40 + Math.max(g * 1.8, w * 0.9) + (/X3D/i.test(c.name || '') ? 120 : 0);
    const year = c.yr || (ARCH[c.arch] || [])[2] || 2020;
    if (year < thisYear - 6) p2 *= 0.6;     // old ones are sold off cheap
    return Math.round(p2 / 5) * 5;
  }
  const RAM_PER_GB = { DDR3: 2, DDR4: 3, DDR5: 4.5, DDR6: 7 };
  const ramPrice = (r) => Math.round(((RAM_PER_GB[r.ddr] || 4) * (r.cap || (r.q || 1) * (r.gb || 8)) * (r.spd >= 7000 ? 1.25 : 1) + 10) / 5) * 5;
  function storagePrice(s) {
    const tb = (s.cap || 500) / 1000;
    if (s.type === 'HDD') return Math.round(25 + tb * 16);
    return Math.round(20 + tb * (s.nvme ? (/5\.0/.test(s.if || '') ? 95 : 65) : 60));
  }
  const boardPrice = (b) => Math.round((/(X870|X670|Z890|Z790|X570|Z690)/i.test(b.chip || '') ? 230 : /(B850|B650|B860|B760|B550)/i.test(b.chip || '') ? 150 : 100) * (/ITX/i.test(b.ff || '') ? 1.25 : 1));
  const psuPrice = (p) => Math.round((p.w || 650) * (/titanium|platinum/i.test(p.eff || '') ? 0.22 : /gold/i.test(p.eff || '') ? 0.15 : 0.11) / 5) * 5;
  const coolerPrice = (c) => c.water ? Math.round(((c.rad || 240) / 120) * 40 + 20) : (c.h >= 150 ? 45 : 25);
  const casePrice = (c) => (c.glass ? 95 : 75) + (/full/i.test(c.ff || '') ? 60 : 0);
  // desk gear: the database has no prices — typical ones from size, speed and features
  function monitorPrice(p) {
    const px = p.res ? p.res[0] * p.res[1] : 2073600, hz = p.hz || 60, inch = p.in || 24;
    let v = 90 + (px / 2073600 - 1) * 110 + Math.max(0, hz - 75) * 0.9 + Math.max(0, inch - 24) * 14;
    if (/oled/i.test(p.panel || p.n)) v = v * 1.9 + 150;
    return Math.round(Math.max(70, Math.min(2000, v)) / 5) * 5;
  }
  const keyboardPrice = (p) => Math.round((/wireless|bluetooth|2\.4/i.test(p.conn || p.n) ? 80 : 50) + (/mechanical|optical|magnetic|hall/i.test([p.swt, p.sw, p.n].join(' ')) ? 30 : 0) + (/rgb/i.test(p.light || '') ? 10 : 0));
  const mousePrice = (p) => Math.round((/wireless|bluetooth|2\.4/i.test(p.conn || p.n) ? 70 : 35) + ((p.dpi || 0) >= 25000 ? 30 : 0) + ((p.g && p.g < 65) ? 20 : 0));
  const OTHER_PRICE = { Chair: 250, Desk: 220, Headphones: 90, Speakers: 80, Webcam: 70, Microphone: 90, 'Mouse pad': 20, Lighting: 30, 'Capture card': 150, 'Sound card': 90,
    'Network card': 45, Stand: 40, 'Thermal paste': 9, 'VR headset': 450, 'Game console': 450, 'Wall mount': 35, Accessory: 25 };
  function price(kind, p) {
    const k = String(kind).split(':')[0];
    const f = { gpu: () => gpuPrice(p.chip), cpu: () => cpuPrice(p), ram: () => ramPrice(p), storage: () => storagePrice(p), board: () => boardPrice(p),
      psu: () => psuPrice(p), cooler: () => coolerPrice(p), case: () => casePrice(p), monitor: () => monitorPrice(p), keyboard: () => keyboardPrice(p), mouse: () => mousePrice(p),
      fan: () => 15 * (p.q || 1), other: () => p.free ? 0 : (p.p || OTHER_PRICE[p.t] || 30) }[k];
    return f ? f() : 0;
  }

  window.HawkzyHWData = { gpuScore, gpuKey, ARCH, guessArch, cpuGame, cpuWork, USES, NEED, BUDGETS, psuFor, accessories, recent, PRO_GPU, price, norm, cpuSpec };
})();
