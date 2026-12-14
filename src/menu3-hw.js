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

  const state = (t) => {
    if (t.builtin) return 'builtin';
    const x = HW.st && HW.st.tools && HW.st.tools[toolOf(t)];
    return x && x.installed ? 'yes' : 'no';
  };
  function buttons(t, card) {
    const id = toolOf(t), b = HW.busy[id], s = state(t);
    if (t.builtin) return `<button class="gold-btn sm hw-run" data-run="mdsched" title="Windows Memory Diagnostic: tests the RAM when the PC restarts">${card ? 'Run test' : 'Run Windows’ test'}</button><button class="chip hw-site" data-site="memtest" title="MemTest86: the thorough test from a USB stick">${card ? 'MemTest86' : 'MemTest86 site'}</button>`;
    if (b) return `<button class="gold-btn sm" disabled>Installing…</button>`;
    return (s === 'yes' ? `<button class="gold-btn sm hw-run" data-run="${id}">Start</button>` : `<button class="gold-btn sm hw-inst" data-inst="${id}">Install</button>`) + `<button class="chip hw-site" data-site="${id}">Site</button>`;
  }
  const badge = (t) => ({ builtin: '<span class="hw-badge in">Built into Windows</span>', yes: '<span class="hw-badge ok">Installed</span>', no: '<span class="hw-badge">Not installed</span>' })[state(t)];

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
    hR.querySelector('.hw-info').innerHTML = `
      <div class="hw-hero"><span class="hw-ico big i-${t.icon}">${svg(t.icon)}</span><p>${esc(t.what)}</p></div>
      <div class="hw-facts">
        <div><span>When to use it</span>${esc(t.when)}</div>
        <div><span>How long</span>${esc(t.time)}</div>
        <div><span>Heat &amp; safety</span>${esc(t.risk)}</div>
      </div>
      <h4>How to use it</h4><ol class="hw-steps">${t.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <h4>Reading the result</h4><p class="hw-read">${esc(t.read)}</p>
      ${t.more ? `<p class="hw-more">${esc(t.more)}</p>` : ''}
      <div class="hw-do">${badge(t)}${buttons(t)}</div>
      ${x && x.path ? `<div class="hw-path" title="${esc(x.path)}">${esc(x.path)}</div>` : ''}
      ${/very hot|heaviest|hot —/i.test(t.risk) ? '<div class="note">Tip: keep <b>PC Monitor › Monitor</b> open beside it to watch temperatures, or use the book’s own <b>Stress test</b> for a quick check.</div>' : ''}`;
  }
  const paint = () => { paintList(); paintInfo(); };

  async function refresh() {
    const a = api();
    HW.st = a ? await a.tools().catch(() => null) : { tools: Object.fromEntries(['prime95', 'furmark', 'occt', 'cdi', 'cdm'].map((k) => [k, { installed: !!HW.demo[k] }])), winget: true };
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
      if (run) return act('run', run.dataset.run);
      if (inst) return act('inst', inst.dataset.inst);
      if (site) return act('site', site.dataset.site);
      if (e.target.closest('.hw-refresh')) return refresh();
      const c = e.target.closest('.hw-card');
      if (c && c.dataset.id !== HW.sel) { HW.sel = c.dataset.id; save('twb-hw-sel', HW.sel); paint(); }
    });
    R.addEventListener('click', (e) => {
      if (!R.querySelector('.hw-info')) return;
      const run = e.target.closest('[data-run]'), inst = e.target.closest('[data-inst]'), site = e.target.closest('[data-site]');
      if (run) act('run', run.dataset.run); else if (inst) act('inst', inst.dataset.inst); else if (site) act('site', site.dataset.site);
    });
    paint();
  }
  function show(on) { if (on) refresh(); }

  window.MonHw = { left, right, mount, show };
})();
