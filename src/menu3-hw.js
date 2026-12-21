/* =========================================================
   PC Monitor › HW Checker  (window.MonHw)
   Well-known test tools in one place: what each one checks, how long it takes,
   how to read its result — and Install / Start right here. All optional:
   nothing is installed until you press Install (Windows' own installer, the makers' packages).
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const api = () => (window.hawkzy && window.hawkzy.hwcheck) || null;

  const ICON = {
    board: '<path d="M3 3h18v18H3z"/><path d="M7 7h6v6H7zM16 6v8M18.5 6v8M7 17h10M6 3v2M9 3v2"/>',
    mem: '<path d="M3 8h18v8H3z"/><path d="M6 16v3M10 16v3M14 16v3M18 16v3M6 11h2v2H6zM11 11h2v2h-2zM16 11h2v2h-2z"/>',
    cpu: '<path d="M7 7h10v10H7z"/><path d="M10 10h4v4h-4zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    gpu: '<path d="M2 7h20v10H2z"/><circle cx="9" cy="12" r="3"/><circle cx="16.5" cy="12" r="2"/><path d="M5 17v3"/>',
    all: '<path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"/><path d="M8.5 12l2.5 2.5L16 9.5"/>',
    power: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>',
    health: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M9 13.5c0-1 1.5-1.8 3 0 1.5-1.8 3-1 3 0 0 1.4-3 3.3-3 3.3s-3-1.9-3-3.3z"/>',
    speed: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/><circle cx="12" cy="17" r="1.3"/>'
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

  // every tool: what it is for, said plainly
  const TOOLS = [
    { id: 'memtest', icon: 'mem', area: 'Memory (RAM)', name: 'Memory test', sub: 'Windows Memory Diagnostic · MemTest86',
      what: 'Checks every part of your RAM for errors. Bad RAM causes random crashes, blue screens and corrupted files.',
      when: 'Random crashes or blue screens, after adding or changing RAM, after turning on XMP/EXPO.',
      time: 'about 20 min – a few hours', risk: 'Safe — your PC restarts into the test',
      steps: ['Press “Run Windows’ test” and choose “Restart now and check for problems”.', 'The PC restarts and tests the memory before Windows starts (press F1 there for the Extended test).', 'Windows shows the result after it starts again (also in Event Viewer › MemoryDiagnostics-Results).'],
      read: 'Any error at all means a problem: test one RAM stick at a time to find the bad one, or turn XMP/EXPO off.',
      more: 'MemTest86 is the thorough one: it starts from a USB stick and tests outside Windows. Get it from its site.',
      builtin: true },
    { id: 'prime95', icon: 'cpu', area: 'Processor (CPU)', name: 'Prime95', sub: 'CPU stability and heat',
      what: 'Gives the processor the heaviest maths there is and checks every answer. If a single answer is wrong, the CPU is not stable.',
      when: 'After overclocking or undervolting, a new cooler, or crashes under load.',
      time: '30 min for a quick check, 6+ hours to be sure', risk: 'Very hot — watch the temperature',
      steps: ['Start it and choose “Just stress testing”.', 'Pick “Small FFTs” for the most heat, or “Blend” to include memory.', 'Keep PC Monitor open to watch the temperature; stop with Test › Stop.'],
      read: 'Each worker should keep running. “FATAL ERROR” or “Rounding was …, expected less than 0.4” means unstable. Over ~95 °C: stop and check the cooling.' },
    { id: 'furmark', icon: 'gpu', area: 'Graphics card (GPU)', name: 'FurMark 2', sub: 'GPU heat and stability',
      what: 'Draws the famous furry donut to push the graphics card to full load and full heat.',
      when: 'Checking the GPU’s cooling, after a GPU overclock or undervolt, artifacts or crashes in games.',
      time: '15–30 minutes', risk: 'Very hot — the hardest GPU load there is',
      steps: ['Start it, choose your resolution (or full screen).', 'Press “GPU stress test”.', 'Watch the temperature graph at the bottom; close the window to stop.'],
      read: 'The temperature should flatten out (most cards: under ~85 °C). Flickering, coloured dots, a black screen or a driver crash mean a problem.' },
    { id: 'board', own: 1, icon: 'board', area: 'Motherboard', name: 'Motherboard check', sub: 'Heat, battery, slots and errors',
      what: 'Looks over the whole board: its temperatures, the clock battery, the memory slots, the graphics card’s slot, parts with a problem and the hardware errors Windows noted.',
      when: 'Random crashes, a clock that is wrong, a USB port or slot that doesn’t work, or after building a PC.',
      time: 'a few seconds', risk: 'Safe: it only reads',
      steps: ['Turn on extra sensors in Monitor › Health once, for temperatures and the battery.', 'Press “Check the motherboard”.'],
      read: 'Green is fine. An exclamation mark is worth a look, a red cross needs attention.' },
    { id: 'hwinfo', icon: 'board', area: 'Motherboard', name: 'HWiNFO', sub: 'Every sensor and part, in detail',
      what: 'Shows every sensor the motherboard has: voltages, power stages, temperatures and fans, and every part with its details.',
      when: 'You want more than the book shows, or a second opinion on a voltage.',
      time: 'as long as you like', risk: 'Safe: it only reads',
      steps: ['Start it and choose “Sensors-only”.', 'Find your motherboard’s name in the list.', 'Watch the minimum and maximum while you play or run a test.'],
      read: '+12V should stay between 11.4 and 12.6, +5V between 4.75 and 5.25, +3.3V between 3.14 and 3.47. VRM or MOS above about 100 °C is too hot.' },
    { id: 'cpuz', icon: 'cpu', area: 'Motherboard · CPU · memory', name: 'CPU-Z', sub: 'What is really in your PC',
      what: 'Names the motherboard, chipset, BIOS, processor and every memory stick, with the speeds they run at right now.',
      when: 'Looking for a new BIOS, buying memory, or checking that XMP or EXPO is on.',
      time: 'a few seconds', risk: 'Safe: it only reads',
      steps: ['Start it.', '“Mainboard” shows the board and BIOS version.', '“Memory” and “SPD” show the memory’s speed now and what it can do.'],
      read: 'Memory shows half of the speed on the box: 3200 MHz is DDR 6400.' },
    { id: 'psu', own: 1, icon: 'power', area: 'Power supply (PSU)', name: 'Power supply test', sub: 'Full load with the voltages watched',
      what: 'Loads the processor and graphics card together, first without a break, then in sudden jumps, and watches the 12, 5 and 3.3 volt lines. If the PC goes off, the book tells you when it starts again.',
      when: 'The PC goes off or restarts in games, after a new graphics card, or with an old power supply.',
      time: '5 minutes to 1 hour', risk: 'Hot and heavy. Save your work first: a weak supply can switch the PC off',
      steps: ['Save your work and close your games.', 'Choose how long and press “Start the test”.', 'Stay on this page: the graphics part stops when you leave it.'],
      read: 'Voltages should stay within 5%. A PC that goes off means the supply or its cables can’t keep up. The voltages come from the motherboard’s sensors, so a multimeter is more exact.' },
    { id: 'occt', icon: 'all', area: 'CPU · memory · GPU', name: 'OCCT', sub: 'All-in-one stability test',
      what: 'One program with tests for the CPU, the memory, the graphics card (with error checking) and everything at once. It finds errors faster than most.',
      when: 'A full check of a new or changed PC, or hunting a crash you can’t pin down.',
      time: '1 hour per test is a good check', risk: 'Hot — it stops by itself at its limits',
      steps: ['Start it (the free version is for personal use).', 'Pick a test on the left: CPU, Memory, 3D Adaptive or VRAM.', 'Press the big start button; it shows errors and graphs as it runs.'],
      read: 'Any error it reports means unstable. A green finish with no errors is a pass.' },
    { id: 'occtpower', tool: 'occt', icon: 'power', area: 'Power supply (PSU)', name: 'OCCT Power test', sub: 'The whole PC at full power',
      what: 'Loads the CPU and graphics card at the same time, so the power supply gives as much as it can. Shows if the PSU and its cables keep up.',
      when: 'A new graphics card or PSU, shutdowns or restarts under load in games.',
      time: '30–60 minutes', risk: 'The heaviest load of all — only with a good PSU',
      steps: ['Start OCCT.', 'Choose the “Power” test on the left.', 'Start it and watch the power draw, temperatures and errors.'],
      read: 'If the PC switches off or restarts, the power supply (or its cables) can’t keep up. A finish with no errors is a pass.' },
    { id: 'cdi', icon: 'health', area: 'Disks — health', name: 'CrystalDiskInfo', sub: 'Disk health (S.M.A.R.T.)',
      what: 'Reads every disk’s own health record: Good, Caution or Bad, its temperature, hours used and, for SSDs, how much life is left.',
      when: 'Anytime — it takes a second. Do it now and then, and if a disk gets slow or makes noise.',
      time: 'a few seconds', risk: 'Safe — it only reads',
      steps: ['Start it.', 'Pick each disk at the top.', 'Read the coloured Health Status box.'],
      read: 'Good (blue) is fine. Caution (yellow): back up and keep an eye on it. Bad (red): back up now and replace the disk.' },
    { id: 'cdm', icon: 'speed', area: 'Disks — speed', name: 'CrystalDiskMark', sub: 'Disk read and write speed',
      what: 'Measures how fast each disk reads and writes, big files and small ones.',
      when: 'A new disk, a PC that feels slow, checking an SSD gives its rated speed.',
      time: '1–5 minutes', risk: 'Safe — it writes a test file and deletes it',
      steps: ['Start it and pick a disk at the top.', 'Press “All”.', 'Compare the numbers with the speeds the maker gives.'],
      read: 'The top row (SEQ1M) is big files: compare it with the disk’s rated speed. The lower rows (RND4K) are small files — what makes Windows feel quick.' }
  ];
  const toolOf = (t) => t.tool || t.id;

  const HW = { sel: load('twb-hw-sel', 'memtest'), st: null, busy: {}, msg: {}, demo: {} };
  let hL = null, hR = null;

  function left() {
    return `<section class="pane hw-pane"><div class="pane-head"><h3>HW Checker</h3><button class="chip hw-refresh" title="Look again for installed tools">⟳</button></div>
      <div class="pane-body"><div class="hw-intro">Trusted tools to check your hardware. All optional — nothing is installed until you press <b>Install</b>.</div><div class="hw-list"></div></div></section>`;
  }
  function right() {
    return `<section class="pane hw-pane"><div class="pane-head"><h3 class="hw-title">Tool</h3><span class="hw-area"></span></div><div class="pane-body hw-info"></div></section>`;
  }

  /* ---------- the book's own checks: motherboard and power supply ---------- */
  const rowsHtml = (rows) => `<ul class="hwk">${rows.map(([lv, t, s]) => `<li class="${lv}"><i>${{ ok: '✓', warn: '!', bad: '✕', none: '–' }[lv]}</i><span><b>${esc(t)}</b><small>${esc(s)}</small></span></li>`).join('')}</ul>`;
  const verdict = (lv, t, s) => `<div class="hwk-v ${lv}"><b>${esc(t)}</b><span>${esc(s)}</span></div>`;
  const n1 = (v, d = 1) => (v == null ? '—' : (+v).toFixed(d));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const volts = (d, re) => { for (const h of (d && d.sensors) || []) if (h.kind === 'board') for (const s of h.sensors) if (s.t === 'Voltage' && re.test(s.n.trim())) return s.v; return null; };
  const CODE = { 1: 'has no driver set up', 10: 'can’t start', 12: 'can’t find free resources', 14: 'needs a restart', 18: 'needs its driver installed again', 28: 'has no driver', 31: 'isn’t working', 39: 'has a damaged driver', 43: 'reported a problem and was stopped', 52: 'has a driver Windows doesn’t trust' };

  const BD = { busy: false, rows: null, at: 0, head: null };
  async function boardCheck() {
    if (BD.busy) return; BD.busy = true; paintInfo();
    let f = null, d = null;
    try {
      const a = api();
      f = a && a.board ? await a.board() : { bad: [], ram: [0, 1, 2, 3].map((i) => ({ slot: 'DIMM ' + i, gb: 16, rated: 6400, now: 4200 })), ramSlots: 4, link: { width: 16, maxWidth: 16, name: 'NVIDIA GeForce RTX 4090' } };
      d = await window.MonData(); for (let i = 0; i < 12 && !(d && d.static && d.health); i++) { if (d && d.demo) break; await sleep(800); d = await window.MonData(); }
    } catch {}
    const st = (d && d.static) || {}, b = st.board || {}, bios = st.bios || {}, sens = d && d.board, rows = [];
    BD.head = { name: [b.maker, b.model].filter(Boolean).join(' '), sub: `BIOS ${bios.version || '?'}${bios.date ? ' · ' + bios.date : ''}` };
    const T = (sens && sens.temps) || [], hot = T.slice().sort((x, y) => y.v - x.v)[0];
    rows.push(!T.length ? ['none', 'Board temperatures', 'No readings. Turn on extra sensors: Monitor › Health.']
      : [hot.v >= 95 ? 'bad' : hot.v >= 80 ? 'warn' : 'ok', 'Board temperatures', T.map((x) => `${x.name} ${Math.round(x.v)} °C`).join(' · ') + (hot.v >= 80 ? '. Give the board more air' : '')]);
    const bat = volts(d, /cmos|vbat|battery/i);
    rows.push(bat == null ? ['none', 'Clock battery', 'This board doesn’t tell its battery’s voltage. A clock that is wrong after unplugging the PC means: replace it.']
      : bat < 2 || bat > 4 ? ['none', 'Clock battery', 'The reading makes no sense on this board, so it isn’t counted.']
      : [bat < 2.6 ? 'bad' : bat < 2.85 ? 'warn' : 'ok', 'Clock battery', `${n1(bat, 2)} V${bat < 2.85 ? '. Replace the CR2032 coin cell on the board' : ' (new: about 3 V)'}`]);
    const h = d && d.health, w = h && h.whea;
    rows.push(!h ? ['none', 'Hardware errors', 'Windows’ record couldn’t be read'] : !w || !w.total ? ['ok', 'Hardware errors', 'None in the last 30 days']
      : [w.fatal || w.pcie > 20 ? 'bad' : 'warn', 'Hardware errors', `${w.total} in 30 days: ${[['CPU', w.cpu], ['memory', w.memory], ['PCI Express slots', w.pcie], ['fatal', w.fatal]].filter((x) => x[1]).map((x) => `${x[1]} ${x[0]}`).join(', ') || 'other'}. Details: Monitor › Health`]);
    const bad = ((f && f.bad) || []).filter((x, i, l) => l.findIndex((y) => y.name === x.name && y.code === x.code) === i);
    rows.push(!f ? ['none', 'Parts on the board', 'Windows’ device list couldn’t be read'] : !bad.length ? ['ok', 'Parts on the board', 'Windows runs every part without a problem']
      : [bad.some((x) => [10, 12, 43].includes(x.code)) ? 'bad' : 'warn', 'Parts on the board', bad.slice(0, 5).map((x) => `${x.name || 'Unknown part'} ${CODE[x.code] || 'has a problem (code ' + x.code + ')'}`).join(' · ') + (bad.length > 5 ? ` · and ${bad.length - 5} more` : '')]);
    const ram = (f && f.ram) || [], slow = ram.filter((r) => r.rated && r.now && r.now < r.rated * .95);
    if (ram.length) rows.push([ram.length === 1 && f.ramSlots > 1 ? 'warn' : 'ok', 'Memory slots', `${ram.length} of ${f.ramSlots || ram.length} filled · ${Math.round(ram.reduce((s, r) => s + r.gb, 0))} GB at ${ram[0].now || '?'} MT/s`
      + (ram.length === 1 && f.ramSlots > 1 ? '. One stick uses half the speed: two are faster' : slow.length ? `. The sticks can do ${slow[0].rated}: XMP or EXPO in the BIOS may give more` : '')]);
    const L = f && f.link;
    if (L) rows.push([L.width < L.maxWidth ? 'warn' : 'ok', 'Graphics card slot', `×${L.width} of ×${L.maxWidth} lanes${L.width < L.maxWidth ? '. Use the top slot and press the card in well; some boards share lanes with an M.2 slot' : ''}`]);
    const age = bios.date ? (Date.now() - Date.parse(bios.date)) / 31557600000 : null;
    if (age != null && age >= 0) rows.push([age > 3 ? 'warn' : 'ok', 'BIOS', `From ${bios.date}${age > 3 ? `, ${Math.floor(age)} years old. Look at the maker’s site for a newer one` : ''}`]);
    BD.rows = rows; BD.at = Date.now(); BD.busy = false; paintInfo();
  }
  function boardHtml() {
    if (!BD.rows) return '';
    const bad = BD.rows.filter((r) => r[0] === 'bad').length, warn = BD.rows.filter((r) => r[0] === 'warn').length;
    return verdict(bad ? 'bad' : warn ? 'warn' : 'ok', bad ? `${bad} thing${bad > 1 ? 's' : ''} need${bad > 1 ? '' : 's'} attention` : warn ? `Works, with ${warn} thing${warn > 1 ? 's' : ''} to look at` : 'The motherboard looks healthy', `${BD.head.name || 'Motherboard'} · ${BD.head.sub}`) + rowsHtml(BD.rows);
  }

  const PS = { min: load('twb-psu-min', 10), rated: load('twb-psu-rated', 0), s: null, sm: [], total: 0, t: 0, res: load('twb-psu-res', null), err: '' };
  const L = () => window.MonMore.load;
  function psuJudge(s, sm) {
    const rows = [], idle = sm.filter((x) => x.t < 3000), run = sm.filter((x) => x.t > 8000 && !x.rest);
    const peak = Math.max(0, ...sm.map((x) => x.watts || 0)), done = /^Finished/.test(s.reason);
    rows.push([done ? 'ok' : 'none', 'Stayed on', done ? 'Full load and sudden jumps in load, without a restart' : s.reason]);
    for (const [k, v, n] of [['v12', 12, '12 V'], ['v5', 5, '5 V'], ['v33', 3.3, '3.3 V']]) {
      const xs = run.map((x) => x[k]).filter((x) => x != null); if (!xs.length) continue;
      const lo = Math.min(...xs), hi = Math.max(...xs), i0 = idle.map((x) => x[k]).find((x) => x != null), off = Math.max(v - lo, hi - v) / v;
      rows.push([off > .05 ? 'bad' : off > .035 ? 'warn' : 'ok', `${n} line`, `${n1(lo, 2)} – ${n1(hi, 2)} V under load${i0 != null ? `, ${n1(i0, 2)} V before` : ''} (allowed: ${n1(v * .95, 2)} – ${n1(v * 1.05, 2)} V)`]);
    }
    if (rows.length === 1) rows.push(['none', 'Voltages', 'This board’s sensors don’t show them. Turn on extra sensors (Monitor › Health) if they are off.']);
    if (peak) { const all = Math.round(peak + 60), pct = PS.rated ? all / PS.rated : 0;
      rows.push([pct > .9 ? 'warn' : 'ok', 'Most power used', `About ${all} W: CPU and graphics card ${Math.round(peak)} W, the rest about 60 W${pct ? ` · ${Math.round(pct * 100)}% of your ${PS.rated} W supply` : ''}`]); }
    if ((s.errors || []).length) rows.push(['warn', 'Wrong answers', `${s.errors.length} from the ${[...new Set(s.errors.map((e) => (e.test === 'gpu' ? 'graphics card' : 'CPU')))].join(' and ')}. That is usually an overclock or that part itself, not the supply`]);
    const bad = rows.some((r) => r[0] === 'bad'), warn = rows.some((r) => r[0] === 'warn');
    return { at: Date.now(), lv: bad ? 'bad' : !done ? 'none' : warn ? 'warn' : 'ok', t: bad ? 'A voltage left its limits' : !done ? 'The test didn’t finish' : warn ? 'Passed, with something to look at' : 'The power supply passed',
      s: bad ? 'Motherboard sensors can be off: check once more with a multimeter or another supply before you replace it' : done ? `${PS.min} minutes of full load` : s.reason, rows };
  }
  function psuEnd() { clearInterval(PS.t); PS.t = 0; L().stop(); }
  async function psuTick() {
    if (!hR || !hR.isConnected || HW.sel !== 'psu' || !hR.querySelector('.psu-live')) { if (PS.s && PS.s.running) { L().api().stop().catch(() => {}); } psuEnd(); PS.s = null; return; }
    let s; try { s = await L().api().state(PS.total); } catch { return; }
    PS.sm.push(...s.samples); PS.total = s.total; PS.s = s; L().rest(!!s.rest);
    if (!s.running) { psuEnd(); PS.res = psuJudge(s, PS.sm); save('twb-psu-res', PS.res); paintInfo(); return; }
    psuLive();
  }
  function psuLive() {
    const box = hR.querySelector('.psu-live'); if (!box || !PS.s) return;
    const x = PS.sm[PS.sm.length - 1] || {}, left = Math.max(0, PS.min * 60000 - PS.s.elapsed), W = PS.sm.slice(-600);
    const line = (k, lo, hi) => W.map((p, i) => (p[k] == null ? '' : `${(i / Math.max(1, W.length - 1) * 400).toFixed(1)},${(70 - (Math.min(hi, Math.max(lo, p[k])) - lo) / (hi - lo) * 66 - 2).toFixed(1)}`)).filter(Boolean).join(' ');
    const top = Math.max(200, ...W.map((p) => p.watts || 0)) * 1.05, stat = (l, v, s) => `<div class="stat"><label>${l}</label><b>${v}</b><small>${s}</small></div>`;
    box.innerHTML = `<div class="stats four">${stat('Power', x.watts != null ? Math.round(x.watts) + ' W' : '—', 'CPU + graphics')}${stat('12 V line', n1(x.v12, 2), 'ok: 11.40 – 12.60')}${stat('5 V line', n1(x.v5, 2), 'ok: 4.75 – 5.25')}${stat('Left', `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`, PS.s.rest ? 'load off' : PS.s.elapsed > PS.min * 36000 ? 'jumping load' : 'full load')}</div>
      <div class="psu-ch"><small>Power, 0 – ${Math.round(top)} W</small><svg viewBox="0 0 400 70" preserveAspectRatio="none"><polyline class="h-cpu" points="${line('watts', 0, top)}"/></svg></div>
      ${x.v12 != null ? `<div class="psu-ch"><small>12 V line, 11.4 – 12.6 V</small><svg viewBox="0 0 400 70" preserveAspectRatio="none"><line x1="0" x2="400" y1="35" y2="35" class="mid"/><polyline class="h-ram" points="${line('v12', 11.4, 12.6)}"/></svg></div>` : ''}
      <p class="psu-t">CPU ${x.cpuTemp != null ? Math.round(x.cpuTemp) + ' °C' : '—'} · Graphics ${x.gpuTemp != null ? Math.round(x.gpuTemp) + ' °C' : '—'}</p>`;
  }
  async function psuStart() {
    const api2 = L().api(); PS.err = '';
    try {
      const s0 = await api2.state(0); if (s0.running) throw new Error('A stress test is running. Stop it first.');
      Object.assign(PS, { sm: [], total: 0 });
      const n = L().threads();
      PS.s = await api2.start({ tests: ['cpu', 'fpu', 'gpu'], threads: Array.from({ length: n }, (_, i) => i), minutes: PS.min, temp: 100, gpuTemp: 90, stopOnError: false, memPct: 25, psu: true });
      paintInfo(); L().start(hR.querySelector('.hw-info')); clearInterval(PS.t); PS.t = setInterval(psuTick, 1000);
    } catch (er) { PS.err = er.message || String(er); PS.s = null; paintInfo(); }
  }
  // the PC went off in the middle of the last test
  async function psuLast() {
    let r = null; try { r = await L().api().psuLast(); } catch {} if (!r) return;
    PS.res = r.cut ? { at: Date.now(), lv: 'bad', t: 'The PC went off during the test', s: `At about ${r.watts ? Math.round(r.watts) + ' W for CPU and graphics card' : 'full load'}, ${Math.max(0, Math.round((r.at - r.started) / 1000))} seconds in. Windows noted a power cut`, rows: [['bad', 'Stayed on', 'No: most often the power supply is too weak or worn, or a cable isn’t in all the way'], ['none', 'What to do', 'Check the graphics card’s and CPU’s power plugs, undo overclocks, then try another supply']] }
      : { at: Date.now(), lv: 'none', t: 'The last test didn’t finish', s: 'The book closed during it. Windows noted no power cut', rows: [] };
    save('twb-psu-res', PS.res); HW.sel = 'psu'; paint();
  }
  function psuHtml() {
    if (PS.s && PS.s.running) return `<div class="psu-live"></div><div class="st-gpu" hidden><canvas width="1280" height="720"></canvas><span class="st-fps"></span></div>`;
    const sel = (cls, list, cur) => `<select class="${cls}">${list.map(([v, n]) => `<option value="${v}" ${+cur === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    return `<div class="frm two psu-opt"><label>How long${sel('psu-min', [[5, '5 minutes'], [10, '10 minutes'], [30, '30 minutes'], [60, '1 hour']], PS.min)}</label>
      <label>Your power supply${sel('psu-rated', [[0, 'I don’t know'], ...[450, 550, 650, 750, 850, 1000, 1200, 1300, 1500, 1600].map((w) => [w, w + ' W'])], PS.rated)}</label></div>
      ${PS.err ? `<div class="hw-msg bad">${esc(PS.err)}</div>` : ''}${PS.res ? verdict(PS.res.lv, PS.res.t, `${PS.res.s} · ${new Date(PS.res.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`) + rowsHtml(PS.res.rows) : ''}`;
  }

  const state = (t) => {
    if (t.own) return 'own';
    if (t.builtin) return 'builtin';
    const x = HW.st && HW.st.tools && HW.st.tools[toolOf(t)];
    return x && x.installed ? 'yes' : 'no';
  };
  function buttons(t, card) {
    const id = toolOf(t), b = HW.busy[id], s = state(t);
    if (t.own) { const on = t.id === 'psu' && PS.s && PS.s.running;
      return `<button class="gold-btn sm hw-own" data-own="${t.id}" ${t.id === 'board' && BD.busy ? 'disabled' : ''}>${card ? 'Open' : t.id === 'board' ? (BD.busy ? 'Checking…' : 'Check the motherboard') : on ? 'Stop the test' : 'Start the test'}</button>`; }
    if (t.builtin) return `<button class="gold-btn sm hw-run" data-run="mdsched" title="Windows Memory Diagnostic: tests the RAM when the PC restarts">${card ? 'Run test' : 'Run Windows’ test'}</button><button class="chip hw-site" data-site="memtest" title="MemTest86: the thorough test from a USB stick">${card ? 'MemTest86' : 'MemTest86 site'}</button>`;
    if (b) return `<button class="gold-btn sm" disabled>Installing…</button>`;
    return (s === 'yes' ? `<button class="gold-btn sm hw-run" data-run="${id}">Start</button>` : `<button class="gold-btn sm hw-inst" data-inst="${id}">Install</button>`) + `<button class="chip hw-site" data-site="${id}">Site</button>`;
  }
  const badge = (t) => ({ own: '<span class="hw-badge in">Part of the book</span>', builtin: '<span class="hw-badge in">Built into Windows</span>', yes: '<span class="hw-badge ok">Installed</span>', no: '<span class="hw-badge">Not installed</span>' })[state(t)];

  function paintList() {
    const box = hL && hL.querySelector('.hw-list'); if (!box) return;
    box.innerHTML = TOOLS.map((t) => `<div class="hw-card ${t.id === HW.sel ? 'on' : ''}" data-id="${t.id}">
      <span class="hw-ico i-${t.icon}">${svg(t.icon)}</span>
      <span class="hw-txt"><span class="hw-area-s">${esc(t.area)}</span><b>${esc(t.name)}</b><small>${esc(t.sub)}</small></span>
      <span class="hw-side">${badge(t)}<span class="hw-btns">${buttons(t, true)}</span></span>
      ${HW.msg[toolOf(t)] ? `<div class="hw-msg ${HW.msg[toolOf(t)].bad ? 'bad' : ''}">${esc(HW.msg[toolOf(t)].t)}</div>` : ''}</div>`).join('');
  }
  function paintInfo() {
    if (!hR) return;
    const t = TOOLS.find((x) => x.id === HW.sel) || TOOLS[0];
    hR.querySelector('.hw-title').textContent = t.name;
    hR.querySelector('.hw-area').textContent = t.area;
    const x = HW.st && HW.st.tools && HW.st.tools[toolOf(t)];
    if (t.id === 'psu' && PS.s && PS.s.running && hR.querySelector('.psu-live')) return psuLive();     // its picture stays as it is
    hR.querySelector('.hw-info').innerHTML = `
      <div class="hw-hero"><span class="hw-ico big i-${t.icon}">${svg(t.icon)}</span><p>${esc(t.what)}</p></div>
      <div class="hw-facts">
        <div><span>When to use it</span>${esc(t.when)}</div>
        <div><span>How long</span>${esc(t.time)}</div>
        <div><span>Heat &amp; safety</span>${esc(t.risk)}</div>
      </div>
      ${t.own ? `<div class="hw-do">${buttons(t)}</div>${t.id === 'board' ? boardHtml() : psuHtml()}` : ''}
      <h4>How to use it</h4><ol class="hw-steps">${t.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <h4>Reading the result</h4><p class="hw-read">${esc(t.read)}</p>
      ${t.more ? `<p class="hw-more">${esc(t.more)}</p>` : ''}
      ${t.own ? '' : `<div class="hw-do">${badge(t)}${buttons(t)}</div>`}
      ${x && x.path ? `<div class="hw-path" title="${esc(x.path)}">${esc(x.path)}</div>` : ''}
      ${/very hot|heaviest|hot —/i.test(t.risk) ? '<div class="note">Tip: keep <b>PC Monitor › Monitor</b> open beside it to watch temperatures, or use the book’s own <b>Stress test</b> for a quick check.</div>' : ''}`;
  }
  async function own(id, card) {
    if (card && HW.sel !== id) { if (PS.s && PS.s.running) return; HW.sel = id; save('twb-hw-sel', id); paint(); }
    if (id === 'board') return boardCheck();
    if (card) return;
    if (PS.s && PS.s.running) { try { await L().api().stop(); } catch {} return psuTick(); }
    return psuStart();
  }
  const paint = () => { paintList(); paintInfo(); };

  async function refresh() {
    const a = api();
    HW.st = a ? await a.tools().catch(() => null) : { tools: Object.fromEntries(['prime95', 'furmark', 'occt', 'hwinfo', 'cpuz', 'cdi', 'cdm'].map((k) => [k, { installed: !!HW.demo[k] }])), winget: true };
    paint();
  }
  async function act(kind, id) {
    const a = api();
    if (kind === 'site') { if (a) a.site(id); return; }
    if (kind === 'run') {
      const k = id === 'mdsched' ? 'memtest' : id;
      try { if (a) await a.run(id); HW.msg[k] = { t: id === 'mdsched' ? 'Windows’ memory test opened — choose when to restart.' : 'Started — it opens in its own window.' }; }
      catch (er) { HW.msg[k] = { t: er.message || String(er), bad: true }; }
      paint(); setTimeout(() => { HW.msg[k] = null; paint(); }, 6000);
      return;
    }
    if (kind === 'inst') {
      HW.busy[id] = true; HW.msg[id] = { t: 'Installing through Windows’ installer — accept the Windows prompt if one shows.' }; paint();
      try {
        if (a) await a.install(id); else { await new Promise((r) => setTimeout(r, 1500)); HW.demo[id] = true; }
        HW.msg[id] = { t: 'Installed — press Start.' };
      } catch (er) { HW.msg[id] = { t: er.message || String(er), bad: true }; }
      HW.busy[id] = false; await refresh();
    }
  }

  function mount(L, R) {
    hL = L; hR = R;
    L.addEventListener('click', (e) => {
      if (!L.querySelector('.hw-list')) return;
      const run = e.target.closest('[data-run]'), inst = e.target.closest('[data-inst]'), site = e.target.closest('[data-site]');
      const ow = e.target.closest('[data-own]'); if (ow) return own(ow.dataset.own, true);
      if (run) return act('run', run.dataset.run);
      if (inst) return act('inst', inst.dataset.inst);
      if (site) return act('site', site.dataset.site);
      if (e.target.closest('.hw-refresh')) return refresh();
      const c = e.target.closest('.hw-card');
      if (c && c.dataset.id !== HW.sel) {
        if (PS.s && PS.s.running) { hR.querySelector('.hw-do').animate([{ transform: 'scale(1.06)' }, { transform: 'none' }], 300); return; }   /* stop the power supply test first */
        HW.sel = c.dataset.id; save('twb-hw-sel', HW.sel); paint(); }
    });
    R.addEventListener('click', (e) => {
      if (!R.querySelector('.hw-info')) return;
      const run = e.target.closest('[data-run]'), inst = e.target.closest('[data-inst]'), site = e.target.closest('[data-site]');
      const ow = e.target.closest('[data-own]'); if (ow) return own(ow.dataset.own);
      if (run) act('run', run.dataset.run); else if (inst) act('inst', inst.dataset.inst); else if (site) act('site', site.dataset.site);
    });
    R.addEventListener('change', (e) => { const c = e.target.classList; if (c.contains('psu-min')) { PS.min = +e.target.value; save('twb-psu-min', PS.min); } else if (c.contains('psu-rated')) { PS.rated = +e.target.value; save('twb-psu-rated', PS.rated); } });
    paint();
  }
  let asked = false;
  function show(on) {
    if (!on) { if (PS.s && PS.s.running) { L().api().stop().catch(() => {}); psuEnd(); PS.s = null; paintInfo(); } return; }
    refresh(); if (!asked) { asked = true; psuLast(); }
  }

  window.MonHw = { left, right, mount, show };
})();
