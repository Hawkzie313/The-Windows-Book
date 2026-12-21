/* =========================================================
   MENU THREE — PC monitor
   Left page:  gauges (CPU · GPU · RAM · VRAM) + history,
               tabs Processor / Graphics
   Right page: tabs Health / Memory / Board & power, then Drives
   (engine: monitor.js — only runs while this page is open)
   ========================================================= */
(function () {
  const HIST = 240;                                 // points in the history graph (0.5 s each = 2 minutes)
  const hist = { cpu: [], gpu: [], ram: [] };
  let L = null, R = null, timer = null, last = null, lastStaticKey = '';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  // the chapter's three parts: the monitor, Processes (like Task Manager) and Stress test (menu3-more.js)
  const MODES = [['mon', 'Monitor'], ['procs', 'Processes'], ['stress', 'Stress test'], ['hw', 'HW Checker']];
  // small line icons: the mode buttons and the dials
  const ICO = {
    mon: 'M4 16a8 8 0 1 1 16 0 M12 16l4-5 M6.5 12.5l1 .6 M12 8v1.2 M17.5 12.5l-1 .6',
    procs: 'M4 6h16 M4 12h16 M4 18h10',
    stress: 'M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4c0 2 1 3 2 3c0-3-1-5 0-8z',
    hw: 'M5 12.5l4 4 10-10',
    cpu: 'M7 7h10v10H7z M10 3v4 M14 3v4 M10 17v4 M14 17v4 M3 10h4 M3 14h4 M17 10h4 M17 14h4',
    gpu: 'M3 7h16v10H3z M19 10h2 M19 14h2 M10 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
    ram: 'M3 8h18v8H3z M6 11v2 M9.5 11v2 M13 11v2 M16.5 11v2 M5 16v2 M19 16v2',
    vram: 'M4 6h16v12H4z M8 10h8 M8 14h5',
    pow: 'M13 2L5 13.5h6L10 22l8-11.5h-6z'
  };
  const ico = (k, cls = '') => `<svg class="m-ico ${cls}" viewBox="0 0 24 24"><path d="${ICO[k]}"/></svg>`;
  // power: what the parts draw now, and the energy used while the monitor is open (kept per day)
  const ENERGY_KEY = 'twb-mon-energy';
  const pw = { t: 0, wh: 0, peak: 0, hist: [] };
  const today = () => new Date().toISOString().slice(0, 10);
  const psuW = () => { try { const p = JSON.parse(localStorage.getItem('twb-hw-mypick') || '{}').psu; return p && +p.w || 0; } catch { return 0; } };
  let mode = load('twb-mon-mode', 'mon'); if (!MODES.some((m) => m[0] === mode)) mode = 'mon';
  const M = () => window.MonMore;
  let tabL = load('twb-mon-tabL', 'cpu'), tabR = load('twb-mon-tabR2', 'all'), lhmHelp = false, smartBusy = false, smartMsg = '';

  const GB = (b) => b / 1073741824;
  const size = (b) => { if (!b) return '—'; const g = GB(b); return g >= 1000 ? (g / 1024).toFixed(g >= 10240 ? 0 : 1) + ' TB' : (g >= 100 ? g.toFixed(0) : g.toFixed(1)) + ' GB'; };
  const mbGB = (mb) => (mb == null ? '—' : (mb / 1024).toFixed(mb >= 10240 ? 0 : 1) + ' GB');
  const speed = (b) => { if (b == null) return '—'; if (b < 1024 * 1024) return Math.round(b / 1024) + ' KB/s'; return (b / 1048576).toFixed(b < 100 * 1048576 ? 1 : 0) + ' MB/s'; };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t0 = (v) => (v == null ? '—' : Math.round(v) + ' °C');
  const tempCls = (t, warm = 70, hot = 85) => (t == null ? '' : t < warm ? 'cool' : t < hot ? 'warm' : 'hot');
  const useCls = (p) => (p < 70 ? '' : p < 90 ? 'warm' : 'hot');
  const upt = (s) => { if (!s) return ''; const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return (d ? d + 'd ' : '') + h + 'h ' + m + 'm'; };
  const ago = (t) => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };

  /* ---------- demo data for the browser preview ---------- */
  const demo = (() => {
    let c = 22, r = 0.46, g = 15;
    const walk = (v, lo, hi, s) => Math.max(lo, Math.min(hi, v + (Math.random() - .5) * s));
    return () => {
      c = walk(c, 4, 95, 18); r = walk(r, .3, .8, .03); g = walk(g, 0, 99, 20);
      const total = 64 * 1073741824;
      return {
        demo: true,
        static: {
          cpu: { name: 'Intel Core™ i9-14900KF', cores: 24, threads: 32, ghz: 3.2, maxGhz: 6 },
          ram: [0, 1, 2, 3].map((n) => ({ slot: 'BANK 0/' + n, size: 16 * 1073741824, type: 'DDR5', mhz: 4200, maker: 'G Skill Intl', part: 'F5-6400J3239G16G' })),
          disks: [{ n: 0, name: 'Corsair MP600 CORE XT', type: 'SSD', size: 1e12 }, { n: 1, name: 'ST18000NM000J-2TV103', type: 'HD', size: 18e12 }],
          gpus: [{ model: 'NVIDIA GeForce RTX 4090', vram: 24564 }], labels: { 'C:': 'OS', 'D:': 'Games' },
          board: { maker: 'ASUSTeK COMPUTER INC.', model: 'ROG STRIX Z790-E GAMING WIFI', version: 'Rev 1.xx' }, bios: { vendor: 'American Megatrends Inc.', version: '2801', date: '2025-05-20' },
          os: 'Microsoft Windows 11 Pro 10.0.26300', host: 'DEMO-PC'
        },
        cpu: c, cores: Array.from({ length: 32 }, () => Math.max(0, Math.min(100, c + (Math.random() - .5) * 40))),
        mem: { total, used: total * r }, uptime: 93784,
        drives: [{ mount: 'C:', size: 1e12, used: 6.1e11, use: 61 }, { mount: 'D:', size: 1e13, used: 9.3e12, use: 93 }],
        cpuTemp: 45 + c * .35, cpuPower: 40 + c * 2, cpuClock: 5500,
        gpu: { name: 'NVIDIA GeForce RTX 4090', driver: '591.44', load: g, temp: 38 + g * .4, hotspot: 48 + g * .4, memTemp: 56, vramUsed: 5100, vramTotal: 24564, clock: 2520, memClock: 10501, power: 60 + g * 3, powerLimit: 450, fan: 30, source: 'nvidia' },
        ramTemps: [{ name: 'DIMM #1', temp: 41 }, { name: 'DIMM #2', temp: 42 }, { name: 'DIMM #3', temp: 40 }, { name: 'DIMM #4', temp: 41 }],
        board: { temps: [{ name: 'Motherboard', v: 36 }, { name: 'Chipset', v: 48 }, { name: 'VRM', v: 52 }], fans: [{ name: 'CPU Fan', rpm: 1240 }, { name: 'Chassis Fan #1', rpm: 880 }] },
        psu: { sensor: null, cpuW: 40 + c * 2, gpuW: 60 + g * 3 },
        disks: [{ n: 0, name: 'Corsair MP600 CORE XT', type: 'SSD', size: 1e12, busy: 4, rd: 2.1e6, wr: 4.4e5, health: 'Healthy', temp: 39, wear: 6, hours: 8120, errors: 0 },
          { n: 1, name: 'ST18000NM000J-2TV103', type: 'HD', size: 18e12, busy: 1, rd: 0, wr: 1.2e5, health: 'Healthy', temp: 34, hours: 21880, errors: 0 }],
        smartAt: Date.now() - 3600e3,
        health: { whea: { total: 0, cpu: 0, memory: 0, pcie: 0, fatal: 0 }, shutdowns: 0, bsod: 0, microcode: '0x12F', at: Date.now() },
        lhm: true, lhmSrc: 'book',
        sensors: [
          { name: 'Intel Core i9-14900KF', kind: 'cpu', sensors: [['CPU Package', 'Temperature', 45 + c * .35, 31, 88], ['Core Max', 'Temperature', 47 + c * .35, 30, 92], ['P-Core #1', 'Temperature', 44 + c * .3, 29, 86], ['E-Core #1', 'Temperature', 41 + c * .3, 28, 79],
            ['CPU Package', 'Power', 40 + c * 2, 12, 253], ['CPU Cores', 'Power', 30 + c * 2, 6, 230], ['P-Core #1', 'Clock', 5500, 800, 6000], ['CPU Core', 'Voltage', 1.21, .7, 1.43], ['CPU Total', 'Load', c, 0, 100]] },
          { name: 'Nuvoton NCT6798D', kind: 'board', sensors: [['Motherboard', 'Temperature', 36, 30, 41], ['Chipset', 'Temperature', 48, 40, 53], ['VRM MOS', 'Temperature', 52, 35, 71], ['CPU Fan', 'Fan', 1240, 600, 1890], ['Chassis Fan #1', 'Fan', 880, 700, 1100],
            ['+12V', 'Voltage', 12.1, 12.0, 12.2], ['+5V', 'Voltage', 5.04, 5.0, 5.06], ['CPU Fan', 'Control', 42, 25, 80]] },
          { name: 'G.Skill F5-6400J3239G16G (#1)', kind: 'ram', sensors: [['Thermal Sensor Critical High Limit', 'Temperature', 85, 85, 85], ['Thermal Sensor High Limit', 'Temperature', 55, 55, 55], ['DIMM #1', 'Temperature', 41, 33, 47], ['Thermal Sensor Low Limit', 'Temperature', 0, 0, 0]] },
          { name: 'NVIDIA GeForce RTX 4090', kind: 'gpu', sensors: [['GPU Core', 'Temperature', 38 + g * .4, 30, 71], ['GPU Hot Spot', 'Temperature', 48 + g * .4, 37, 84], ['GPU Memory Junction', 'Temperature', 56, 44, 78], ['GPU Fan 1', 'Fan', 1100, 0, 1650], ['GPU Package', 'Power', 60 + g * 3, 18, 430], ['GPU Core', 'Clock', 2520, 210, 2790], ['GPU Core', 'Load', g, 0, 100]] },
          { name: 'Corsair MP600 CORE XT', kind: 'disk', sensors: [['Temperature', 'Temperature', 39, 31, 51], ['Percentage Used', 'Level', 6, 6, 6]] }
        ].map((h) => ({ ...h, sensors: h.sensors.map(([n, t, v, min, max]) => ({ n, t, v, min, max })) }))
      };
    };
  })();
  window.MonData = () => getData();
  async function getData() { return window.hawkzy && window.hawkzy.sys ? window.hawkzy.sys() : demo(); }

  /* ---------- pieces ---------- */
  // normal ranges for a desktop PC under load (°C): [cool below, warm from, hot from]
  const RANGE = { cpu: [50, 80, 90], gpu: [50, 80, 87], mem: [45, 70, 85], disk: [35, 50, 65] };
  const heat = (t, k) => { if (t == null) return ''; const r = RANGE[k] || RANGE.cpu; return t < r[0] ? 'cool' : t < r[1] ? 'ok' : t < r[2] ? 'warm' : 'hot'; };
  const HEAT_TXT = { cool: 'cool', ok: 'normal', warm: 'warm', hot: 'too hot' };
  const ARC = 197.9, HARC = 160.2;   // 270° of r=42 and r=34
  function gauge(cls, label, ic, temp) {
    return `
      <div class="gauge ${cls}${temp ? ' has-heat' : ''}">
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="48" class="g-ring"/>
          <circle cx="50" cy="50" r="42" class="g-track" transform="rotate(135 50 50)"/>
          <circle cx="50" cy="50" r="42" class="g-val" transform="rotate(135 50 50)"/>
          ${temp ? `<circle cx="50" cy="50" r="34" class="g-htrack" transform="rotate(135 50 50)"/><circle cx="50" cy="50" r="34" class="g-heat" transform="rotate(135 50 50)"/>` : ''}
          <g class="g-ticks">${Array.from({ length: 11 }, (_, i) => `<line x1="50" y1="5" x2="50" y2="${i % 5 ? 8 : 10}" transform="rotate(${-135 + i * 27} 50 50)"/>`).join('')}</g>
        </svg>
        <div class="g-mid">${ic ? ico(ic, 'g-ico') : ''}<b class="g-num">—</b><span>${label}</span></div>
        <div class="g-temp">—</div>
      </div>`;
  }
  // usage arc + (for CPU/GPU) a temperature arc from 20 to 105 °C; the colours follow the normal ranges
  function setGauge(el, pct, sub, subCls, temp, kind) {
    const p = pct == null ? 0 : Math.max(0, Math.min(100, pct));
    el.querySelector('.g-val').style.strokeDasharray = `${(p / 100) * ARC} 400`;
    el.querySelector('.g-num').textContent = pct == null ? '—' : Math.round(p) + '%';
    const h = kind ? heat(temp, kind) : '';
    el.classList.toggle('warm', h ? h === 'warm' : p >= 70 && p < 90); el.classList.toggle('hot', h ? h === 'hot' : p >= 90);
    el.classList.toggle('cool', h === 'cool'); el.classList.toggle('ok', h === 'ok');
    const ha = el.querySelector('.g-heat');
    if (ha) ha.style.strokeDasharray = `${temp == null ? 0 : Math.max(0, Math.min(1, (temp - 20) / 85)) * HARC} 400`;
    const t = el.querySelector('.g-temp'); t.textContent = sub; t.className = 'g-temp ' + (h || subCls || '');
    if (kind) { const r = RANGE[kind]; el.title = `${temp == null ? 'No temperature reading' : Math.round(temp) + ' °C — ' + HEAT_TXT[h]}. Normal under load: ${r[0]}–${r[1]} °C, warm ${r[1]}–${r[2]} °C, too hot above ${r[2]} °C.`; }
  }
  // the small gauges under them: watts and energy
  function mini(k, val, pct, sub, cls = '') {
    const p = Math.max(0, Math.min(100, pct || 0));
    const ic = { CPU: 'M8 8h8v8H8z M5.5 5.5h13v13h-13z M9 2.5v3 M15 2.5v3 M9 18.5v3 M15 18.5v3 M2.5 9h3 M2.5 15h3 M18.5 9h3 M18.5 15h3', GPU: 'M2.5 7h19v10h-19z M5 17v2.5 M9 17v2.5 M8.5 12m-2.6 0a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0 M16 12m-2.6 0a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0',
      Rest: 'M4 4h16v16H4z M7.5 7.5h4v4h-4z M15 7.5v5 M17.5 7.5v5 M7.5 15.5h9', Total: 'M13.5 2.5L5 13.5h6l-1 8 8.5-11h-6z', Today: 'M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M12 3v2 M12 19v2 M3 12h2 M19 12h2 M5.6 5.6l1.4 1.4 M17 17l1.4 1.4 M18.4 5.6L17 7 M7 17l-1.4 1.4', 'All time': 'M7 8.5c-5 0-5 7 0 7 4 0 6-7 10-7 5 0 5 7 0 7-4 0-6-7-10-7z' }[k] || '';
    return `<div class="mg mg-${k.toLowerCase().replace(' ', '')} ${cls}" title="${k}: ${val} — ${sub}"><div class="mg-ring"><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="24" class="mg-track" transform="rotate(135 30 30)"/><circle cx="30" cy="30" r="24" class="mg-val" transform="rotate(135 30 30)" style="stroke-dasharray:${(Math.max(0, Math.min(100, pct || 0)) * 1.131).toFixed(1)} 400"/><g class="mg-ic" transform="translate(19 19) scale(.92)"><path d="${ic}"/></g></svg></div><div class="mg-txt"><b>${val}</b><label>${k}</label></div></div>`;
  }
  const spark = (arr, max) => { if (!arr.length) return ''; const step = 300 / (HIST - 1), off = (HIST - arr.length) * step; return arr.map((v, i) => `${(off + i * step).toFixed(1)},${(60 - (Math.min(v, max) / max) * 56 - 2).toFixed(1)}`).join(' '); };
  const stat = (label, val, sub, cls = '') => `<div class="stat ${cls}"><label>${label}</label><b>${val}</b>${sub != null ? `<small>${sub}</small>` : ''}</div>`;
  const bar = (pct, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, pct || 0))}%"></i></div>`;
  const tabs = (side, list, cur) => `<div class="mon-tabs" data-side="${side}">${list.map(([k, n]) => `<button class="chip ${k === cur ? 'on' : ''}" data-t="${k}">${n}</button>`).join('')}</div>`;

  // Intel 13th/14th gen desktop CPUs: Intel's instability fix is delivered as microcode via BIOS update
  const raptor = (name) => /i[3579]-1[34]\d{3}(K|KF|KS|F|T)?\b/i.test(name || '') && !/\d(H|HX|U|P)\b/i.test(name || '');
  const MC_FIX = 0x12F;

  /* ---------- page HTML ---------- */
  function left() {
    return `
    <div class="planner mon">
      <div class="pl-head"><span class="chap-num">Chapter III</span><h2 class="chap-title small">PC Monitor</h2></div>
      <div class="seg mon-modes">${MODES.map(([k, n]) => `<button class="chip ${k === mode ? 'on' : ''}" data-mode="${k}">${ico(k)}${n}</button>`).join('')}</div>
      <div class="mon-pane" data-m="mon" ${mode === 'mon' ? '' : 'hidden'}>
      <div class="panes" data-split="mon-left">
        <section class="pane">
          <div class="pane-head"><h3>Usage &amp; temperature</h3><span class="mon-host"></span></div>
          <div class="pane-body mon-top">
            <div class="gauges five">${gauge('g-cpu', 'CPU', 'cpu', true)}${gauge('g-gpu', 'GPU', 'gpu', true)}${gauge('g-ram', 'RAM', 'ram')}${gauge('g-vram', 'VRAM', 'vram')}${gauge('g-pow', 'POWER', 'pow')}</div>
            <div class="mon-pow"></div>
            <div class="hist">
              <svg viewBox="0 0 300 60" preserveAspectRatio="none">
                <line x1="0" y1="31" x2="300" y2="31" class="h-grid"/>
                <polyline class="h-pow"/><polyline class="h-ram"/><polyline class="h-gpu"/><polyline class="h-cpu"/>
              </svg>
              <div class="h-legend"><span class="lg-cpu">CPU</span><span class="lg-gpu">GPU</span><span class="lg-ram">RAM</span><span class="lg-pow">Power</span><span>last 2 minutes</span></div>
            </div>
          </div>
        </section>
        <div class="splitter"><svg><use href="#divider"/></svg></div>
        <section class="pane">
          <div class="pane-head">${tabs('L', [['cpu', 'Processor'], ['gpu', 'Graphics']], tabL)}<span class="mon-meta-l"></span></div>
          <div class="pane-body mon-tabbody mon-l"></div>
        </section>
      </div>
      <div class="mon-foot"></div>
      </div>
      <div class="mon-pane" data-m="procs" ${mode === 'procs' ? '' : 'hidden'}>${M().procs.left()}</div>
      <div class="mon-pane" data-m="stress" ${mode === 'stress' ? '' : 'hidden'}><div class="panes st-split" data-split="st-left">${M().stress.left()}</div></div>
      <div class="mon-pane" data-m="hw" ${mode === 'hw' ? '' : 'hidden'}><div class="panes">${window.MonHw.left()}</div></div>
    </div>`;
  }
  function right() {
    return `
    <div class="planner mon">
      <div class="mon-pane" data-m="mon" ${mode === 'mon' ? '' : 'hidden'}>
      <div class="panes" data-split="mon-right">
        <section class="pane">
          <div class="pane-head">${tabs('R', [['all', 'All sensors'], ['health', 'Health'], ['mem', 'Memory'], ['board', 'Board & power']], tabR)}<span class="mon-meta-r"></span></div>
          <div class="pane-body mon-tabbody mon-r"></div>
        </section>
        <div class="splitter"><svg><use href="#divider"/></svg></div>
        <section class="pane">
          <div class="pane-head"><h3>Drives</h3><span class="drv-total"></span></div>
          <div class="pane-body"><div class="drives"></div><div class="disks"></div></div>
        </section>
      </div>
      </div>
      <div class="mon-pane" data-m="procs" ${mode === 'procs' ? '' : 'hidden'}>${M().procs.right()}</div>
      <div class="mon-pane" data-m="stress" ${mode === 'stress' ? '' : 'hidden'}><div class="panes st-rsplit" data-split="st-right">${M().stress.right()}</div></div>
      <div class="mon-pane" data-m="hw" ${mode === 'hw' ? '' : 'hidden'}><div class="panes">${window.MonHw.right()}</div></div>
    </div>`;
  }

  /* ---------- left tabs ---------- */
  function cpuTab(d) {
    const s = d.static || {}, c = s.cpu || {};
    const mc = d.health && d.health.microcode, rl = raptor(c.name);
    const mcOk = mc ? parseInt(mc, 16) >= MC_FIX : null;
    return `
      <div class="mon-name">${esc(c.name || 'Processor')}</div>
      <div class="stats four">
        ${stat('Temperature', t0(d.cpuTemp), d.cpuTemp == null ? 'needs sensors ↓' : 'package', tempCls(d.cpuTemp, 80, 95))}
        ${stat('Power', d.cpuPower != null ? Math.round(d.cpuPower) + ' W' : '—', d.cpuPower == null ? 'needs sensors' : 'package')}
        ${stat('Clock', d.cpuClock ? (d.cpuClock / 1000).toFixed(2) + ' GHz' : c.ghz ? c.ghz + ' GHz' : '—', d.cpuClock ? 'fastest core now' : 'base')}
        ${stat('Microcode', mc || '—', rl ? (mcOk ? 'has Intel’s fix ✓' : mc ? 'BIOS update advised' : 'reading…') : 'version', rl && mc && !mcOk ? 'warn' : '')}
      </div>
      <div class="cores"></div>`;
  }
  function gpuTab(d) {
    const g = d.gpu;
    if (!g) return '<div class="note">No graphics card readings yet.</div>';
    const vp = g.vramUsed != null && g.vramTotal ? (g.vramUsed / g.vramTotal) * 100 : null;
    const pp = g.power != null && g.powerLimit ? (g.power / g.powerLimit) * 100 : null;
    return `
      <div class="mon-name">${esc(g.name)}${g.driver ? ` <small>driver ${esc(g.driver)}</small>` : ''}</div>
      <div class="stats four">
        ${stat('Usage', g.load != null ? Math.round(g.load) + '%' : '—', g.source === 'windows' ? 'from Windows' : '')}
        ${stat('Temperature', t0(g.temp), 'core', tempCls(g.temp, 75, 85))}
        ${stat('Hot spot', t0(g.hotspot), g.hotspot == null ? 'needs sensors' : 'hottest point', tempCls(g.hotspot, 85, 100))}
        ${stat('VRAM temp', t0(g.memTemp), g.memTemp == null ? 'needs sensors' : 'memory', tempCls(g.memTemp, 85, 100))}
      </div>
      <div class="mon-row"><label>VRAM</label>${bar(vp, useCls(vp))}<span>${mbGB(g.vramUsed)} of ${mbGB(g.vramTotal)}</span></div>
      <div class="mon-row"><label>Power</label>${bar(pp, useCls(pp))}<span>${g.power != null ? Math.round(g.power) + ' W' : '—'}${g.powerLimit ? ` of ${Math.round(g.powerLimit)} W` : ''}</span></div>
      <div class="stats three">
        ${stat('Core clock', g.clock ? g.clock + ' MHz' : '—')}
        ${stat('Memory clock', g.memClock ? g.memClock + ' MHz' : '—')}
        ${stat('Fan', g.fan != null ? Math.round(g.fan) + '%' : '—', g.fan === 0 ? 'resting (0 RPM mode)' : null)}
      </div>`;
  }

  /* ---------- right tabs ---------- */
  function hRow(state, title, value, note, key, d) {
    if (!key) return `<div class="h-row ${state}"><i class="h-dot"></i><div class="h-main"><b>${title}</b>${note ? `<small>${note}</small>` : ''}</div><span class="h-val">${value}</span></div>`;
    const open = hOpen === key;
    return `<button class="h-row click ${state} ${open ? 'open' : ''}" data-h="${key}" aria-expanded="${open}"><i class="h-dot"></i><div class="h-main"><b>${title}</b>${note ? `<small>${note}</small>` : ''}</div><span class="h-val">${value}</span><i class="h-chev">›</i></button>`
      + (open ? `<div class="h-detail">${hDetail(key, d)}</div>` : '');
  }

  /* ---------- health details: the events behind each count ---------- */
  let hOpen = null, hEv = null, hEvBusy = false, hEvErr = '';
  const when = (iso) => { const t = new Date(iso); return isNaN(t) ? '' : t.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  const hex = (n) => '0x' + Number(n).toString(16).toUpperCase().padStart(8, '0');
  const VENDOR = { '8086': 'Intel', '10DE': 'NVIDIA', '1002': 'AMD', '1022': 'AMD', '144D': 'Samsung', '1987': 'Phison', '15B7': 'WD / SanDisk', '1E0F': 'KIOXIA', '2646': 'Kingston', '1C5C': 'SK hynix', '126F': 'Silicon Motion', '1B21': 'ASMedia', '10EC': 'Realtek', '1D97': 'Lexar', '1CC1': 'ADATA', 'C0A9': 'Crucial', '1344': 'Micron', '1E4B': 'MAXIO', '14E4': 'Broadcom', '168C': 'Qualcomm', '17CB': 'Qualcomm' };
  const pciName = (s) => { const m = /VEN_([0-9A-F]{4})&DEV_([0-9A-F]{4})/i.exec(s || ''); return m ? `${VENDOR[m[1].toUpperCase()] || 'Vendor ' + m[1]} device ${m[2].toUpperCase()}` : ''; };
  // stop codes: [name, what it means]
  const STOP = {
    0x0A: ['IRQL_NOT_LESS_OR_EQUAL', 'A driver touched memory it was not allowed to. Usually a bad or old driver, sometimes unstable RAM.'],
    0x19: ['BAD_POOL_HEADER', 'Windows’ memory bookkeeping was damaged — a driver or unstable RAM.'],
    0x1A: ['MEMORY_MANAGEMENT', 'Windows found its memory in a state that should be impossible. Very often RAM (or an XMP/EXPO overclock).'],
    0x1E: ['KMODE_EXCEPTION_NOT_HANDLED', 'Code inside Windows or a driver crashed.'],
    0x3B: ['SYSTEM_SERVICE_EXCEPTION', 'A driver crashed while Windows was running a request for an app. Often graphics, anti-cheat or antivirus drivers.'],
    0x50: ['PAGE_FAULT_IN_NONPAGED_AREA', 'Memory that must always exist was missing — a faulty driver, RAM or disk.'],
    0x7A: ['KERNEL_DATA_INPAGE_ERROR', 'Windows could not read part of itself back from the disk — check the drive and its cable.'],
    0x7E: ['SYSTEM_THREAD_EXCEPTION_NOT_HANDLED', 'A driver crashed inside a Windows system thread.'],
    0x8E: ['KERNEL_MODE_EXCEPTION_NOT_HANDLED', 'Code inside Windows or a driver crashed.'],
    0x9F: ['DRIVER_POWER_STATE_FAILURE', 'A driver did not answer when the PC went to sleep or woke up. Often Wi-Fi, USB or graphics drivers.'],
    0xA0: ['INTERNAL_POWER_ERROR', 'A problem in power management (sleep or hibernation).'],
    0xC2: ['BAD_POOL_CALLER', 'A driver used memory the wrong way.'],
    0xD1: ['DRIVER_IRQL_NOT_LESS_OR_EQUAL', 'A driver touched memory it was not allowed to. Network and Wi-Fi drivers are common causes.'],
    0xEF: ['CRITICAL_PROCESS_DIED', 'A process Windows can’t live without stopped. Can be damaged system files or a failing disk.'],
    0xFC: ['ATTEMPTED_EXECUTE_OF_NOEXECUTE_MEMORY', 'A driver tried to run data as code — a bad driver or unstable RAM.'],
    0x101: ['CLOCK_WATCHDOG_TIMEOUT', 'One CPU core stopped answering. Almost always CPU instability, overclock or too little voltage.'],
    0x109: ['CRITICAL_STRUCTURE_CORRUPTION', 'Core parts of Windows were changed in memory — a driver, cheat/anti-cheat software or bad RAM.'],
    0x116: ['VIDEO_TDR_FAILURE', 'The graphics card stopped responding and could not be reset. Graphics driver, GPU overclock or GPU power.'],
    0x119: ['VIDEO_SCHEDULER_INTERNAL_ERROR', 'The graphics system broke down — graphics driver or GPU.'],
    0x124: ['WHEA_UNCORRECTABLE_ERROR', 'The hardware itself reported an error it could not fix: CPU, RAM, motherboard or overclock.'],
    0x133: ['DPC_WATCHDOG_VIOLATION', 'A driver held the CPU for too long. Often an SSD firmware or storage/chipset driver.'],
    0x139: ['KERNEL_SECURITY_CHECK_FAILURE', 'Windows caught damaged data in a driver — a bad driver or unstable RAM.'],
    0x13A: ['KERNEL_MODE_HEAP_CORRUPTION', 'A driver damaged Windows’ memory.'],
    0x154: ['UNEXPECTED_STORE_EXCEPTION', 'A problem reading memory from the disk — check the drive.']
  };
  const EXC = { 'C0000005': 'it read or wrote memory it should not', 'C0000096': 'the CPU was told to run an instruction that is not allowed — very often a sign of CPU instability', 'C000001D': 'the CPU met an instruction it does not know — very often a sign of CPU instability', '80000003': 'it hit a debug breakpoint' };
  function stopInfo(code, args) {
    let n = parseInt(code, 16); if (!isFinite(n)) return { name: code || 'Unknown', text: '' };
    if (n > 0x10000000 && n < 0x10001000) n -= 0x10000000;                 // 0x1000007E = 0x7E
    const s = STOP[n] || [hex(n), 'Look this stop code up on Microsoft’s “Bug check code reference” page.'];
    let extra = '';
    if ([0x1E, 0x7E, 0x8E, 0x3B].includes(n)) {
      const a = String(args || '').split(',')[0].trim().replace(/^0x/i, '').replace(/^F{8}/i, '').toUpperCase().padStart(8, '0');
      if (EXC[a]) extra = ` Here ${EXC[a]}.`;
    }
    return { name: s[0], code: hex(n), text: s[1] + extra, cpu: [0x101, 0x124].includes(n) || /CPU instability/.test(extra) };
  }
  function shutdownCause(k) {
    if (k.bug) { const s = stopInfo('0x' + Number(k.bug).toString(16)); return ['A blue screen restarted the PC', `${s.name} — see Blue screens.`]; }
    if (+k.whea > 0) return ['A fatal hardware error restarted the PC', 'The hardware stopped the PC before Windows could show a blue screen — see Hardware errors.'];
    if (k.btn && k.btn !== '0' || k.long === 'true') return ['The power button was held in', 'Someone held the power button to force it off (often after a freeze).'];
    if (k.sleep === '1') return ['Lost power while going to sleep', 'Sleep or wake-up went wrong.'];
    return ['Power cut or sudden reset', 'No error was saved first: the power went, the PC froze, or it reset itself instantly — a power cut, the PSU, heat or an unstable overclock.'];
  }
  const ACT = { memtest: 'Run Windows Memory Diagnostic', dumps: 'Open crash dump folder', reliability: 'Reliability history', events: 'Show in Event Viewer' };
  // v = which health row: Event Viewer then opens filtered to just those events
  const acts = (v, ...k) => `<div class="h-acts">${k.map((x) => `<button class="chip h-act" data-a="${x}" data-v="${v}" title="${x === 'events' ? 'Opens Event Viewer showing only these events' : ''}">${ACT[x]}</button>`).join('')}</div>`;
  const fixes = (list) => `<div class="h-fix"><b>How to fix it</b><ol>${list.map((x) => `<li>${x}</li>`).join('')}</ol></div>`;
  function evList(rows) { return rows.length ? `<div class="h-evs">${rows.join('')}</div>` : ''; }
  function hDetail(key, d) {
    const ev = hEv, s = (d && d.static) || {}, intel = raptor(s.cpu && s.cpu.name);
    const status = hEvBusy && !ev ? '<div class="note">Reading Windows’ event log…</div>' : hEvErr && !ev ? `<div class="note neg">${esc(hEvErr)}</div>` : '';
    if (key === 'whea') {
      const w = (ev && ev.whea) || [], groups = new Map();
      w.forEach((e) => {
        const fatal = e.id === 1 || e.id === 18;
        const what = fatal ? 'Fatal hardware error' : /processor|cpu/i.test(e.comp) ? 'CPU core' + (e.apic ? ` (APIC id ${e.apic})` : '') : /pci/i.test(e.comp + e.src) ? 'PCIe' + (pciName(e.dev) ? ` — ${pciName(e.dev)}` : '') : /memory/i.test(e.comp) ? 'Memory' : (e.comp || 'Hardware');
        const k = what + '|' + (e.type || '');
        const g = groups.get(k) || { what, type: e.type, src: e.src, fatal, n: 0, last: e.t, bdf: e.bdf };
        g.n++; groups.set(k, g);
      });
      const gs = [...groups.values()], cpuG = gs.find((g) => g.what.startsWith('CPU core')), pcie = gs.some((g) => g.what.startsWith('PCIe')), mem = gs.some((g) => g.what === 'Memory'), fatal = gs.some((g) => g.fatal);
      const oneCore = cpuG && gs.filter((g) => g.what.startsWith('CPU core')).length === 1 && cpuG.n > 1;
      const fix = [];
      if (cpuG || fatal) {
        const mc = d && d.health && d.health.microcode, mcOk = mc && parseInt(mc, 16) >= MC_FIX;
        if (intel) fix.push(mcOk ? `Your BIOS already has Intel’s fix (microcode ${esc(mc)}) — it stops further damage but can’t repair a CPU that is already degraded, so the steps below matter.` : 'Update the motherboard BIOS — Intel 13th/14th gen CPUs need microcode 0x12F or newer against the known instability.');
        fix.push('Turn off any CPU overclock or undervolt; in the BIOS pick the maker’s default (“Intel Default Settings” / stock) power limits.');
        fix.push('Test without the RAM overclock: turn XMP / EXPO off for a few days and see if the errors stop.');
        fix.push('Check the CPU temperature under load (should stay under ~95 °C) and that the cooler is seated well.');
        fix.push('If the errors keep coming on stock settings, the CPU is likely degraded — contact the shop or the CPU maker for a replacement (RMA).');
      }
      if (pcie) fix.push('PCIe errors: reseat the graphics card / NVMe drive, try another slot, update chipset drivers and BIOS. With a riser cable, set the slot to PCIe Gen 4 (or Gen 3) in the BIOS.');
      if (mem) fix.push('Memory errors: run a memory test, turn XMP / EXPO off, reseat the RAM sticks.');
      return `${status}
        <p class="h-about">The CPU, memory and PCIe links report their own errors to Windows (this is called <b>WHEA</b>). <b>Corrected</b> errors were caught and fixed by the hardware — nothing was lost, but a steady stream of them means something is running on the edge. A <b>fatal</b> error could not be fixed, so the PC stopped or restarted.</p>
        ${oneCore ? `<p class="h-hint">All ${cpuG.n} CPU errors came from the <b>same core</b> (APIC id ${esc(cpuG.what.match(/\d+/)?.[0] || '')}). One core failing again and again points to that core being unstable at its current voltage or clock${intel ? ' — a known problem with Intel 13th/14th gen CPUs' : ''}.</p>` : ''}
        ${evList(gs.map((g) => `<div class="h-ev ${g.fatal ? 'bad' : 'warn'}"><b>${esc(g.what)}</b><span>${g.n}×</span><small>${esc([g.fatal ? 'Could not be corrected' : 'Corrected', g.type, /^corrected/i.test(g.src || '') ? '' : g.src].filter(Boolean).join(' · '))}${g.bdf ? ` · slot ${esc(g.bdf)}` : ''} · last ${esc(when(g.last))}</small></div>`))}
        ${ev && !w.length ? '<div class="note">No hardware errors in the last 30 days.</div>' : ''}
        ${fix.length ? fixes(fix) : ''}${acts('whea', 'reliability', 'events')}`;
    }
    if (key === 'memory') {
      const mt = (ev && ev.memtest) || [];
      return `${status}
        <p class="h-about">Counts memory errors the RAM or the memory controller reported to Windows. Most home PCs don’t have error-correcting (ECC) RAM, so many RAM faults are never reported here — they show up as random crashes, blue screens like MEMORY_MANAGEMENT, or corrupt files instead.</p>
        ${mt.length ? `<p class="h-hint">Last Windows Memory Diagnostic (${esc(when(mt[0].t))}): ${esc(mt[0].msg)}</p>` : '<p class="h-hint">Windows Memory Diagnostic has not been run in the last year.</p>'}
        ${fixes(['Run Windows Memory Diagnostic below — it restarts the PC and tests the RAM (about 15–30 minutes). The result shows here after.', 'For a deeper test use MemTest86 from a USB stick (several passes).', 'If errors show up: turn XMP / EXPO off, reseat the sticks, then test one stick at a time to find the bad one.'])}
        ${acts('memory', 'memtest', 'events')}`;
    }
    if (key === 'shutdowns') {
      const k = (ev && ev.shutdowns) || [];
      return `${status}
        <p class="h-about">Each time Windows starts again without having been shut down properly, it writes <b>Kernel-Power 41</b>. The book reads the extra details in that record to tell what happened.</p>
        ${evList(k.map((e) => { const [a, b] = shutdownCause(e); return `<div class="h-ev warn"><b>${esc(a)}</b><span>${esc(when(e.t))}</span><small>${esc(b)}</small></div>`; }))}
        ${ev && !k.length ? '<div class="note">No unexpected shutdowns in the last 30 days.</div>' : ''}
        ${k.length ? fixes(['Rule out power cuts — a UPS or another socket helps if the lights flicker too.', 'Check the PSU: a weak or old power supply can switch off under gaming load. Make sure the GPU power cables are fully plugged in (no shared “daisy-chain” cable for high-end cards).', 'Watch temperatures — CPU or GPU overheating can make the PC switch off.', 'Undo overclocks and undervolts (CPU, GPU and RAM) to test.', 'If the screen froze first and you held the power button, look at Blue screens and Hardware errors for the real cause.']) : ''}
        ${acts('shutdowns', 'reliability', 'events')}`;
    }
    if (key === 'bsod') {
      const b = (ev && ev.bsod) || [], infos = b.map((e) => ({ e, s: stopInfo(e.code, e.args) })), cpuHint = infos.some((x) => x.s.cpu);
      const names = new Set(infos.map((x) => x.s.name));
      return `${status}
        <p class="h-about">A blue screen (a “bug check”) is Windows stopping on purpose because continuing could damage your files. Each one has a <b>stop code</b> that says what kind of problem it was. Windows also saves a small crash dump file that tools like WinDbg or BlueScreenView can read to find the exact driver.</p>
        ${evList(infos.map(({ e, s }) => `<div class="h-ev warn"><b>${esc(s.name)}</b><span>${esc(when(e.t))}</span><small>${esc(s.code || '')} — ${esc(s.text)}${e.dump ? `<br>Dump: ${esc(e.dump)}` : ''}</small></div>`))}
        ${ev && !b.length ? '<div class="note">No blue screens in the last 30 days.</div>' : ''}
        ${cpuHint ? `<p class="h-hint">${names.size === 1 && infos.length > 1 ? 'The same stop code came back each time, and it' : 'This'} points to the <b>CPU</b> rather than a driver${intel ? ' — on Intel 13th/14th gen update the BIOS (microcode 0x12F+) and use Intel Default Settings' : ''}.</p>` : ''}
        ${b.length ? fixes(['Update the drivers the stop code points to — graphics, chipset, network, and the motherboard BIOS.', 'Undo overclocks (CPU, GPU and XMP / EXPO RAM) and see if the crashes stop.', 'Run Windows Memory Diagnostic (Memory errors above) to rule out RAM.', 'Repair Windows files: run “sfc /scannow” in an admin terminal.', 'If it started after installing something (a driver, anti-cheat, antivirus), remove or update that first.']) : ''}
        ${acts('bsod', 'dumps', 'reliability', 'events')}`;
    }
    return '';
  }
  function loadHealthEvents(force) {
    if (hEvBusy || (!force && hEv && Date.now() - hEv.at < 5 * 60e3)) return;
    if (!(window.hawkzy && window.hawkzy.sysHealthEvents)) {                  // browser preview: sample data
      const t = (h) => new Date(Date.now() - h * 3600e3).toISOString();
      hEv = { at: Date.now(), whea: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ t: t(i), id: 19, comp: 'Processor Core', src: 'Corrected Machine Check', type: 'Internal parity error', apic: '25' })).concat([{ t: t(1.2), id: 1, comp: '', type: '', src: '' }]),
        shutdowns: [{ t: t(1.3), bug: 0, whea: '1' }, { t: t(120), bug: 30 }], bsod: [{ t: t(120), code: '0x0000001e', args: '0xffffffffc0000096, 0xfffff803a28c59d1, 0x0, 0x0', dump: 'C:\\WINDOWS\\Minidump\\120426-19343-01.dmp' }], memtest: [] };
      return;
    }
    hEvBusy = true; hEvErr = '';
    window.hawkzy.sysHealthEvents().then((r) => { hEv = r; }).catch((e) => { hEvErr = 'Could not read the event log: ' + (e.message || e); })
      .finally(() => { hEvBusy = false; if (last) render(last); });
  }
  function healthTab(d) {
    const h = d.health, s = d.static || {}, rows = [];
    // CPU
    rows.push(d.cpuTemp == null ? hRow('unk', 'CPU temperature', '—', 'Windows hides it — turn on extra sensors below')
      : hRow(d.cpuTemp < 85 ? 'ok' : d.cpuTemp < 95 ? 'warn' : 'bad', 'CPU temperature', t0(d.cpuTemp), d.cpuTemp < 85 ? 'Normal' : d.cpuTemp < 95 ? 'Warm — fine under heavy load' : 'Very hot — check the cooler'));
    if (raptor(s.cpu && s.cpu.name)) {
      const mc = h && h.microcode, ok = mc && parseInt(mc, 16) >= MC_FIX;
      rows.push(hRow(!mc ? 'unk' : ok ? 'ok' : 'warn', 'Intel 13th/14th gen stability fix', mc || '—',
        !mc ? 'Reading the CPU microcode…' : ok ? 'Microcode includes Intel’s 0x12F instability fix' : 'Older than 0x12F — update your motherboard BIOS and use “Intel Default Settings”'));
    }
    // GPU
    const g = d.gpu;
    if (g && g.temp != null) rows.push(hRow(g.temp < 83 ? 'ok' : g.temp < 90 ? 'warn' : 'bad', 'GPU temperature', t0(g.temp) + (g.hotspot != null ? ` · hot spot ${t0(g.hotspot)}` : ''), g.temp < 83 ? 'Normal' : 'Hot — check airflow and fan curve'));
    // Windows' own records
    if (!h) rows.push(hRow('unk', 'Hardware error log', '…', 'Reading Windows’ records…'));
    else {
      const w = h.whea || {};
      rows.push(hRow(w.fatal ? 'bad' : w.total ? 'warn' : 'ok', 'Hardware errors (30 days)', String(w.total || 0),
        w.fatal ? `${w.fatal} serious error(s) — a part may be failing` : w.cpu ? `${w.cpu} corrected CPU error(s) — can be a sign of instability` : w.pcie ? `${w.pcie} PCIe error(s) — often a card/riser/slot` : w.total ? 'Corrected errors were logged' : 'None — Windows logged no hardware errors', 'whea', d));
      rows.push(hRow(w.memory ? 'warn' : 'ok', 'Memory errors (30 days)', String(w.memory || 0), w.memory ? 'Run a memory test (Windows Memory Diagnostic)' : 'None reported', 'memory', d));
      rows.push(hRow(h.shutdowns ? 'warn' : 'ok', 'Unexpected shutdowns (30 days)', String(h.shutdowns || 0), h.shutdowns ? 'The PC lost power or froze — can point to the PSU, heat or instability (or a power cut)' : 'None — power has been stable', 'shutdowns', d));
      rows.push(hRow(h.bsod ? 'warn' : 'ok', 'Blue screens (30 days)', String(h.bsod || 0), h.bsod ? 'Windows crashed — drivers, memory or overclock' : 'None', 'bsod', d));
    }
    // disks
    (d.disks || []).forEach((k) => {
      const bad = /unhealthy/i.test(k.health || ''), warn = /warning/i.test(k.health || '') || (k.wear != null && k.wear >= 90) || (k.errors > 0) || (k.temp != null && k.temp >= 70);
      const bits = [k.health || 'Status unknown', k.wear != null ? `${Math.round(k.wear)}% worn` : '', k.temp != null ? t0(k.temp) : '', k.errors > 0 ? `${k.errors} uncorrected errors` : ''].filter(Boolean);
      rows.push(hRow(bad ? 'bad' : warn ? 'warn' : k.health ? 'ok' : 'unk', esc(k.name || 'Disk'), esc(bits.slice(0, 2).join(' · ')), esc(bits.slice(2).join(' · '))));
    });
    return `<div class="h-list">${rows.join('')}</div>${sensorsCard(d)}
      <div class="note">${h ? `Windows records checked ${ago(h.at)}` : ''}</div>`;
  }
  /* ---------- extra sensors: built in (LibreHardwareMonitor's library + the PawnIO driver) ---------- */
  const sensApi = () => window.hawkzy && window.hawkzy.sens;
  let sens = null, sensAt = 0, sensBusy = false, sensMsg = '', sensBad = false, sensOffArm = false;
  function sensRefresh(force) {
    if (!sensApi()) { sens = { installed: true, driver: true, running: true, demo: true }; return; }
    if (!force && Date.now() - sensAt < 8000) return;
    sensAt = Date.now();
    sensApi().status().then((r) => { sens = r; if (last) render(last); }).catch(() => {});
  }
  function sensOn(driver) {
    if (sensBusy || !sensApi()) return;
    sensBusy = true; sensBad = false;
    sensMsg = driver ? 'Installing the sensor driver, then one admin prompt — choose Yes in the Windows prompts…' : 'Choose Yes in the Windows admin prompt…';
    if (last) render(last);
    sensApi().setup(driver).then((r) => {
      sensMsg = r.note ? r.note : r.driver ? 'Extra sensors are on — the first numbers arrive in a few seconds' : 'The reader is set up, but without the driver only graphics and drive sensors work';
      sensBad = !!r.note;
    }).catch((e) => { sensMsg = String(e.message || e); sensBad = true; })
      .finally(() => { sensBusy = false; sensRefresh(true); if (last) render(last); });
  }
  function sensOff() {
    if (sensBusy || !sensApi()) return;
    sensBusy = true; sensMsg = 'Choose Yes in the Windows admin prompt…'; sensBad = false; if (last) render(last);
    sensApi().remove().then(() => { sensMsg = 'Extra sensors are off — the reader and its task were removed (the PawnIO driver stays; remove it in Apps if you like)'; })
      .catch((e) => { sensMsg = String(e.message || e); sensBad = true; })
      .finally(() => { sensBusy = false; sensRefresh(true); if (last) render(last); });
  }
  function sensorsCard(d) {
    sensRefresh();
    const msg = sensMsg ? `<small class="lhm-note ${sensBad ? 'bad' : ''}">${esc(sensMsg)}</small>` : '';
    const st = sens || {};
    if (d.lhmSrc === 'book' || (d.lhm && st.running)) {
      return `<div class="lhm ok"><i class="h-dot"></i><span><b>Extra sensors on</b> · built in: ${(d.sensors || []).reduce((a, h) => a + h.sensors.length, 0)} sensors — CPU, board, RAM, graphics and drives (see “All sensors”)${st.driver === false ? '. <b>Driver missing</b> — CPU and board sensors need it' : ''}</span>
        ${st.driver === false ? `<button class="chip sens-on" data-drv="1" ${sensBusy ? 'disabled' : ''}>Install driver</button>` : `<button class="chip sens-off ${sensOffArm ? 'armed' : ''}" ${sensBusy ? 'disabled' : ''} title="Remove the sensor reader (one admin prompt)">${sensOffArm ? 'Sure?' : 'Turn off'}</button>`}${msg}</div>`;
    }
    if (d.lhmSrc === 'lhm') return `<div class="lhm ok"><i class="h-dot"></i><span><b>Extra sensors on</b> · read from LibreHardwareMonitor’s web server</span>
      ${st.installed ? '' : `<button class="chip sens-on" data-drv="${st.driver ? '' : '1'}" ${sensBusy ? 'disabled' : ''} title="Use the book’s own reader instead — LibreHardwareMonitor no longer needed">Use built-in</button>`}${msg}</div>`;
    if (st.installed && !st.error && !sensBusy) {
      return `<div class="lhm"><i class="h-dot"></i><span><b>Starting the sensor reader…</b> · the first numbers arrive in a few seconds</span><span></span>${msg}</div>`;
    }
    if (st.installed && st.error) {
      return `<div class="lhm"><i class="h-dot"></i><span><b>The sensor reader stopped</b> · ${esc(st.error)}</span><button class="chip sens-retry">Try again</button>${msg}</div>`;
    }
    const upd = st.task && st.current === false;
    return `<div class="lhm"><i class="h-dot"></i><span><b>${upd ? 'The sensor reader needs an update' : 'Extra sensors are off'}</b> · ${upd ? 'This version of the book has a newer reader.' : 'Windows hides CPU, motherboard, RAM-stick and VRAM temperatures, fans, voltages and CPU power. The book reads them like HWMonitor does.'}</span>
      <button class="gold-btn sm sens-on" data-drv="${st.driver ? '' : '1'}" ${sensBusy ? 'disabled' : ''}>${sensBusy ? 'Working…' : upd ? 'Update (admin)' : 'Turn on'}</button>
      ${upd ? '' : `<small class="lhm-note">One-time setup: ${st.driver ? '' : 'installs the free <b>PawnIO</b> sensor driver (signed — the one LibreHardwareMonitor uses) with Windows’ installer, then '}one admin prompt puts the book’s small sensor reader in Program Files. After that it starts by itself whenever PC Monitor is open, and stops when you leave — no prompts. Some strict anti-cheats dislike sensor drivers; the reader only runs while this page is open. <button class="chip lhm-how">${lhmHelp ? 'Hide' : 'Or use LibreHardwareMonitor'}</button></small>`}
      ${msg}
      ${lhmHelp ? `<ol class="lhm-steps">
        <li>Download <b>LibreHardwareMonitor</b> (free, open source) <button class="chip lhm-dl">Open download page</button></li>
        <li>Unzip it and start <b>LibreHardwareMonitor.exe</b> as administrator</li>
        <li>In its menu: <b>Options → Remote Web Server → Run</b> (port 8085)${d.lhmAuth ? ' — and turn its password off' : ''}</li>
        <li>Optional: <b>Options → Run On Windows Startup</b> and <b>Start Minimized</b></li>
      </ol><small class="lhm-note">The book only reads its numbers on this PC. LibreHardwareMonitor uses a small driver to read sensors — some strict anti-cheats dislike monitoring tools, so close it if a game complains.</small>` : ''}
    </div>`;
  }
  /* every sensor, like HWMonitor: part by part, now / lowest / highest */
  const SF = [['all', 'All'], ['Temperature', 'Temperatures'], ['Fan', 'Fans'], ['Voltage', 'Voltages'], ['Power', 'Power'], ['Clock', 'Clocks'], ['Load', 'Load'], ['other', 'Other']];
  const MAIN_T = ['Temperature', 'Fan', 'Voltage', 'Power', 'Clock', 'Load'];
  let sensFilter = load('twb-mon-sf', 'all');
  // which parts are opened up (all details); the rest show one summary reading
  const sensOpen = new Set(load('twb-mon-open', []));
  const partKey = (h) => h.kind + ':' + h.name;
  // the one reading a closed part shows: its main temperature (package / core / drive), else the first reading
  const MAIN_RE = [/package|tctl|tdie/i, /^gpu core$|^core \(?(max|average)/i, /composite|^temperature$|^drive/i, /core/i, /cpu|system|board|motherboard/i];
  function mainSensor(list) {
    // limits (RAM lists "Thermal Sensor High / Critical High Limit") are settings, not readings
    const temps = list.filter((s) => s.t === 'Temperature' && s.v != null && isFinite(s.v) && !/limit|threshold|resolution/i.test(s.n));
    if (temps.length) {
      for (const re of MAIN_RE) { const hit = temps.find((s) => re.test(s.n)); if (hit) return hit; }
      return temps.reduce((a, b) => (b.v > a.v ? b : a));
    }
    const types = [...new Set(list.map((s) => s.t))].sort((a, b) => (T_ORDER.indexOf(a) + 99) % 99 - (T_ORDER.indexOf(b) + 99) % 99);
    return list.find((s) => s.t === types[0] && s.v != null) || list[0];
  }
  const T_ORDER = ['Temperature', 'Fan', 'Control', 'Voltage', 'Current', 'Power', 'Clock', 'Load', 'Level', 'Data', 'SmallData', 'Throughput', 'Factor', 'Energy', 'Noise', 'Frequency', 'Flow', 'Humidity', 'TimeSpan', 'Conductivity'];
  const T_NAME = { Temperature: 'Temperatures', Fan: 'Fans', Control: 'Fan control', Voltage: 'Voltages', Current: 'Currents', Power: 'Power', Clock: 'Clocks', Load: 'Load', Level: 'Levels', Data: 'Data', SmallData: 'Data', Throughput: 'Throughput', Factor: 'Factors', Energy: 'Energy' };
  function unit(t, v) {
    if (v == null) return '—';
    const f = (n, d) => Number(n).toFixed(d);
    switch (t) {
      case 'Temperature': return f(v, 1) + ' °C';
      case 'Fan': return Math.round(v) + ' RPM';
      case 'Voltage': return f(v, 3) + ' V';
      case 'Current': return f(v, 2) + ' A';
      case 'Power': return f(v, 1) + ' W';
      case 'Clock': return Math.round(v) + ' MHz';
      case 'Load': case 'Control': case 'Level': return f(v, 1) + ' %';
      case 'Data': return f(v, 1) + ' GB';
      case 'SmallData': return Math.round(v) + ' MB';
      case 'Throughput': return v > 1048576 ? f(v / 1048576, 1) + ' MB/s' : f(v / 1024, 0) + ' KB/s';
      case 'Energy': return f(v, 0) + ' mWh';
      case 'Frequency': return f(v, 0) + ' Hz';
      default: return f(v, 2);
    }
  }
  const KIND_ICON = { cpu: 'CPU', gpu: 'GPU', ram: 'RAM', board: 'Board', disk: 'Drive', psu: 'PSU', other: '' };
  function allTab(d) {
    const parts = d.sensors || [];
    if (!parts.length) return `<div class="note">${d.lhm ? 'Waiting for the first readings…' : 'Every temperature, fan, voltage and power reading on this PC shows here once extra sensors are on.'}</div>${d.lhm ? '' : sensorsCard(d)}`;
    const ok = (s) => sensFilter === 'all' || s.t === sensFilter || (sensFilter === 'other' && !MAIN_T.includes(s.t));
    const order = ['cpu', 'board', 'ram', 'gpu', 'disk', 'psu', 'other'];
    const sorted = parts.slice().sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
    const body = sorted.map((h) => {
      const list = h.sensors.filter(ok);
      if (!list.length) return '';
      const types = [...new Set(list.map((s) => s.t))].sort((a, b) => (T_ORDER.indexOf(a) + 99) % 99 - (T_ORDER.indexOf(b) + 99) % 99);
      const open = sensOpen.has(partKey(h));
      const head = `<h4 class="sn-toggle" data-part="${esc(partKey(h))}" title="${open ? 'Show just the summary' : 'Show all readings'}"><span class="sn-arrow">${open ? '▾' : '▸'}</span><span class="sn-kind">${esc(KIND_ICON[h.kind] || '')}</span>${esc(h.name)}<small class="sn-count">${list.length} reading${list.length === 1 ? '' : 's'}</small></h4>`;
      if (!open) {
        const m = mainSensor(list), t = m.t, hot = t === 'Temperature' ? tempCls(m.v, 70, 85) : '';
        return `<div class="sn-part shut">${head}<div class="sn-row"><span class="sn-n">${esc(m.n)}</span><b class="sn-v ${hot}">${unit(t, m.v)}</b><span class="sn-m">${unit(t, m.min)}</span><span class="sn-m">${unit(t, m.max)}</span></div></div>`;
      }
      return `<div class="sn-part">${head}
        ${types.map((t) => `<div class="sn-type">${esc(T_NAME[t] || t)}</div>${list.filter((s) => s.t === t).map((s) => {
          const hot = t === 'Temperature' ? tempCls(s.v, 70, 85) : '';
          return `<div class="sn-row"><span class="sn-n">${esc(s.n)}</span><b class="sn-v ${hot}">${unit(t, s.v)}</b><span class="sn-m">${unit(t, s.min)}</span><span class="sn-m">${unit(t, s.max)}</span></div>`;
        }).join('')}`).join('')}</div>`;
    }).join('');
    const allOpen = sorted.every((h) => sensOpen.has(partKey(h)));
    return `<div class="sn-bar"><div class="seg sn-filter">${SF.map(([k, n]) => `<button class="chip ${sensFilter === k ? 'on' : ''}" data-sf="${k}">${n}</button>`).join('')}</div>
      <button class="chip sn-all" data-open="${allOpen ? '0' : '1'}">${allOpen ? '▴ Collapse all' : '▾ Expand all'}</button></div>
      <div class="sn-row sn-head"><span>Sensor</span><span>Now</span><span>Lowest</span><span>Highest</span></div>
      <div class="sn-list">${body || '<div class="note">No sensors of this kind.</div>'}</div>
      <div class="note">Lowest and highest since the readings started (this time PC Monitor was opened). ${d.lhmSrc === 'lhm' ? 'Read from LibreHardwareMonitor.' : 'Read by the book’s built-in sensor reader.'}</div>`;
  }
  function memTab(d) {
    const s = d.static || {}, rt = d.ramTemps || [];
    const memPct = d.mem ? (d.mem.used / d.mem.total) * 100 : 0;
    return `
      <div class="bar big ram-bar ${useCls(memPct)}"><i style="width:${memPct}%"></i></div>
      <div class="bar-cap">${d.mem ? `<span>${GB(d.mem.used).toFixed(1)} GB in use</span><span>${GB(d.mem.total - d.mem.used).toFixed(1)} GB free</span>` : ''}</div>
      <div class="sticks">${(s.ram || []).length ? s.ram.map((m, i) => {
        const t = rt[i] ? rt[i].temp : null;
        return `<div class="stick">
          <svg class="stick-art" viewBox="0 0 120 26"><rect x="1" y="1" width="118" height="18" rx="2"/>
            ${Array.from({ length: 8 }, (_, k) => `<rect class="chip" x="${6 + k * 14}" y="4" width="10" height="11" rx="1"/>`).join('')}
            ${Array.from({ length: 28 }, (_, k) => `<rect class="pin" x="${4 + k * 4}" y="20" width="2" height="5"/>`).join('')}</svg>
          <div class="stick-info"><b>${esc(m.slot || 'Slot ' + (i + 1))}</b>
            <span>${size(m.size)} · ${esc(m.type || '')}${m.mhz ? ' · ' + m.mhz + ' MHz' : ''}</span>
            <small>${esc([m.maker, m.part].filter(Boolean).join(' · ')) || '&nbsp;'}</small></div>
          <span class="stick-temp ${tempCls(t, 55, 70)}" title="Stick temperature">${t != null ? t0(t) : ''}</span>
        </div>`;
      }).join('') : '<div class="note">No memory details reported.</div>'}</div>
      <div class="note">${rt.length ? 'Temperatures from each stick’s own sensor. ' : 'Per-stick temperatures need extra sensors (Health tab). '}Windows reports usage for all memory together, not per stick.</div>`;
  }
  function boardTab(d) {
    const s = d.static || {}, b = d.board, p = d.psu || {};
    const board = s.board || {}, bios = s.bios || {};
    const est = (p.cpuW || 0) + (p.gpuW || 0);
    return `
      <div class="sub-h">Motherboard</div>
      <div class="stats">
        ${stat('Board', esc(board.model || '—'), esc([board.maker, board.version].filter(Boolean).join(' · ')), 'wide2')}
        ${stat('BIOS', esc(bios.version || '—'), esc([bios.vendor, bios.date].filter(Boolean).join(' · ')), 'wide2')}
      </div>
      ${b && b.temps.length ? `<div class="sub-h">Temperatures</div><div class="chips-list">${b.temps.map((x) => `<span class="mchip ${tempCls(x.v, 60, 80)}">${esc(x.name)} <b>${t0(x.v)}</b></span>`).join('')}</div>` : ''}
      ${b && b.fans.length ? `<div class="sub-h">Fans</div><div class="chips-list">${b.fans.map((x) => `<span class="mchip">${esc(x.name)} <b>${Math.round(x.rpm)} RPM</b></span>`).join('')}</div>` : ''}
      ${!b ? '<div class="note">Board temperatures and fan speeds need extra sensors (Health tab).</div>' : ''}
      <div class="sub-h">Power supply</div>
      ${p.sensor ? `<div class="stats three">
          ${stat('Output', p.sensor.power != null ? Math.round(p.sensor.power) + ' W' : '—', esc(p.sensor.name))}
          ${stat('Temperature', t0(p.sensor.temp), null, tempCls(p.sensor.temp, 50, 65))}
          ${stat('Fan', p.sensor.fan != null ? Math.round(p.sensor.fan) + ' RPM' : '—', p.sensor.fan === 0 ? 'resting' : null)}
        </div>`
        : `<div class="stats">
          ${stat('Estimated load', est ? '≈ ' + Math.round(est) + ' W' : '—', `CPU ${p.cpuW != null ? Math.round(p.cpuW) + ' W' : '?'} + GPU ${p.gpuW != null ? Math.round(p.gpuW) + ' W' : '?'} (rest of the PC not included)`, 'wide')}
        </div>
        <div class="note">Most power supplies have no connection to Windows, so the book can't read them. Smart PSUs (like Corsair HXi/AXi) show up here with extra sensors on. The “Unexpected shutdowns” line on the Health tab is the best health sign for a PSU.</div>`}`;
  }

  /* ---------- drives ---------- */
  function drivesHtml(d) {
    const drv = d.drives || [], labels = (d.static && d.static.labels) || {};
    R.querySelector('.drv-total').textContent = drv.length ? `${size(drv.reduce((a, x) => a + x.size - x.used, 0))} free of ${size(drv.reduce((a, x) => a + x.size, 0))}` : '';
    R.querySelector('.drives').innerHTML = drv.length ? drv.map((x) => {
      const lbl = labels[(x.mount || '').toUpperCase()];
      return `<div class="drive"><span class="drv-letter">${esc((x.mount || '').replace(/[:\\\/]+$/, '') || '?')}</span>
        <div class="drv-main"><div class="drv-top"><b>${esc(lbl || 'Local disk')}</b><span>${size(x.size - x.used)} free of ${size(x.size)}</span></div>${bar(x.use, useCls(x.use))}</div>
        <span class="drv-pct ${useCls(x.use)}">${Math.round(x.use)}%</span></div>`;
    }).join('') : '<div class="note">Reading drives…</div>';
    const ks = d.disks || [];
    R.querySelector('.disks').innerHTML = ks.length ? `
      <div class="sub-h disk-h">Physical disks <span>${d.smartAt ? `details checked ${ago(d.smartAt)}` : ''}${smartMsg ? ' · ' + esc(smartMsg) : ''}</span>
        <button class="chip smart-go" ${smartBusy ? 'disabled' : ''} title="Temperature, wear, power-on hours and errors (asks for admin once)">${smartBusy ? 'Reading…' : d.smartAt ? 'Check again' : 'Read health details'}</button></div>
      <div class="dk-head"><span></span><span>Disk</span><span>Activity</span><span>Read / write</span><span>Temp</span><span>Health</span></div>
      ${ks.map((k) => {
        const hc = /unhealthy/i.test(k.health || '') ? 'bad' : /warning/i.test(k.health || '') || k.errors > 0 ? 'warn' : k.health ? 'ok' : '';
        return `<div class="dk">
          <span class="disk-type">${esc(k.type === 'HD' ? 'HDD' : k.type || 'Disk')}</span>
          <span class="dk-name" title="${esc(k.name)}">${esc(k.name || 'Disk')}<small>${size(k.size)}${k.hours != null ? ` · ${Math.round(k.hours / 24).toLocaleString()} days on` : ''}${k.wear != null ? ` · ${Math.round(k.wear)}% worn` : ''}</small></span>
          <span class="dk-busy">${k.busy != null ? bar(k.busy, useCls(k.busy)) + `<small>${k.busy}%</small>` : '—'}</span>
          <span class="dk-rw">${k.rd != null ? `${speed(k.rd)}<small>${speed(k.wr)}</small>` : '—'}</span>
          <span class="dk-temp ${tempCls(k.temp, 50, 65)}">${k.temp != null ? t0(k.temp) : '—'}</span>
          <span class="dk-h ${hc}">${esc(k.health || '—')}</span>
        </div>`;
      }).join('')}` : '';
  }

  /* ---------- rendering ---------- */
  /* update a part of the page in place: nodes that did not change are left alone (no flashing, no replayed animations) */
  function morph(el, html) { const t = document.createElement('div'); t.innerHTML = html; patchKids(el, t); }
  const sameNode = (x, y) => x.nodeType === y.nodeType && (x.nodeType !== 1 || (x.tagName === y.tagName && (x.dataset.h || '') === (y.dataset.h || '')));
  function patchKids(a, b) {
    const an = [...a.childNodes], bn = [...b.childNodes];
    bn.forEach((y, i) => { const x = an[i]; if (!x) a.appendChild(y); else if (sameNode(x, y)) patchNode(x, y); else a.replaceChild(y, x); });
    for (let i = bn.length; i < an.length; i++) an[i].remove();
  }
  function patchNode(x, y) {
    if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; return; }
    if (x.isEqualNode(y)) return;
    for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
    for (const at of [...y.attributes]) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
    if (x.tagName === 'INPUT' || x.tagName === 'SELECT' || x.tagName === 'TEXTAREA') { if (document.activeElement !== x && x.tagName === 'INPUT') x.value = y.getAttribute('value') || ''; return; }
    patchKids(x, y);
  }
  function render(d) {
    if (!L || !L.querySelector('.mon') || !R.querySelector('.mon')) return stop();
    last = d;
    const s = d.static;
    if (s) L.querySelector('.mon-host').textContent = s.host || '';
    const memPct = d.mem ? (d.mem.used / d.mem.total) * 100 : null;
    const g = d.gpu, vp = g && g.vramUsed != null && g.vramTotal ? (g.vramUsed / g.vramTotal) * 100 : null;
    setGauge(L.querySelector('.g-cpu'), d.cpu, d.cpuTemp == null ? '— °C' : t0(d.cpuTemp), '', d.cpuTemp, 'cpu');
    setGauge(L.querySelector('.g-gpu'), g ? g.load : null, g && g.temp != null ? t0(g.temp) : '— °C', '', g && g.temp, 'gpu');
    setGauge(L.querySelector('.g-ram'), memPct, d.mem ? `${GB(d.mem.used).toFixed(1)} / ${GB(d.mem.total).toFixed(0)} GB` : '');
    setGauge(L.querySelector('.g-vram'), vp, g && g.vramTotal ? `${mbGB(g.vramUsed)} / ${mbGB(g.vramTotal)}` : '—');
    if (g && g.name) L.querySelector('.g-gpu').title = g.name;

    // power now: measured where the sensors give it, otherwise worked out from the load (marked ≈)
    const cpuEst = d.cpuPower == null, gpuEst = !g || g.power == null;
    const cpuW = !cpuEst ? d.cpuPower : 15 + (d.cpu || 0) / 100 * 110;
    const gpuW = !gpuEst ? g.power : g ? 12 + (g.load || 0) / 100 * ((g.powerLimit || 200) * .85) : 0;
    const disks = ((s || {}).disks || []).length || 1, restW = 35 + disks * 4;          // motherboard, memory, drives, fans
    const total = cpuW + gpuW + restW, est = cpuEst || gpuEst;
    const max = psuW() || Math.max(550, Math.ceil(((g && g.powerLimit || 200) + 253 + 80) / 50) * 50);
    const now = Date.now();
    if (pw.t && now - pw.t < 10000) {
      const add = total * (now - pw.t) / 3600000;
      const e = load(ENERGY_KEY, {}); const day = today();
      if (e.day !== day) { e.day = day; e.today = 0; }
      e.today = (e.today || 0) + add; e.all = (e.all || 0) + add; pw.wh += add;
      if (!pw.saved || now - pw.saved > 15000) { save(ENERGY_KEY, e); pw.saved = now; }
      pw.e = e;
    } else pw.e = pw.e || load(ENERGY_KEY, {});
    pw.t = now; pw.peak = Math.max(pw.peak, total);
    setGauge(L.querySelector('.g-pow'), total / max * 100, `${est ? '≈ ' : ''}${Math.round(total)} W`, total / max > .8 ? 'hot' : total / max > .6 ? 'warm' : '');
    L.querySelector('.g-pow').title = `${Math.round(total)} W of ${max} W ${psuW() ? '(your power supply, from Hardware › My PC)' : '(a typical power supply for these parts — set yours in Hardware › My PC)'}`;
    const kwh = (wh) => wh >= 1000 ? (wh / 1000).toFixed(2) + ' kWh' : Math.round(wh) + ' Wh';
    const cpuMax = /i[79]-1[234]|ryzen 9/i.test(((s || {}).cpu || {}).name || '') ? 253 : 180, gpuMax = (g && g.powerLimit) || 320;
    L.querySelector('.mon-pow').innerHTML =
      mini('CPU', `${cpuEst ? '≈' : ''}${Math.round(cpuW)} W`, cpuW / cpuMax * 100, cpuEst ? 'worked out from load' : 'package power', cpuW / cpuMax > .85 ? 'hot' : cpuW / cpuMax > .65 ? 'warm' : '') +
      mini('GPU', `${gpuEst ? '≈' : ''}${Math.round(gpuW)} W`, gpuW / gpuMax * 100, gpuEst ? 'worked out from load' : `limit ${Math.round(gpuMax)} W`, gpuW / gpuMax > .9 ? 'hot' : gpuW / gpuMax > .7 ? 'warm' : '') +
      mini('Rest', `≈${Math.round(restW)} W`, restW / 120 * 100, 'board, RAM, drives, fans') +
      mini('Total', `${est ? '≈' : ''}${Math.round(total)} W`, total / max * 100, `peak ${Math.round(pw.peak)} W of ${max} W`, 'tot' + (total / max > .8 ? ' hot' : total / max > .6 ? ' warm' : '')) +
      mini('Today', kwh((pw.e && pw.e.day === today() && pw.e.today) || 0), (((pw.e && pw.e.day === today() && pw.e.today) || 0) / 3000) * 100, 'while the book is open (arc: 3 kWh)', 'en') +
      mini('All time', kwh((pw.e && pw.e.all) || 0), 100, 'while the book is open', 'en');

    const push = (a, v) => { if (v != null) { a.push(v); if (a.length > HIST) a.shift(); } };
    push(hist.cpu, d.cpu); push(hist.gpu, g ? g.load : null); push(hist.ram, memPct); push(pw.hist, total / max * 100);
    L.querySelector('.h-pow').setAttribute('points', spark(pw.hist, 100));
    L.querySelector('.h-cpu').setAttribute('points', spark(hist.cpu, 100));
    L.querySelector('.h-gpu').setAttribute('points', spark(hist.gpu, 100));
    L.querySelector('.h-ram').setAttribute('points', spark(hist.ram, 100));

    // left tab
    const lb = L.querySelector('.mon-l');
    lb.innerHTML = tabL === 'gpu' ? gpuTab(d) : cpuTab(d);
    if (tabL === 'cpu') {
      const c = (s && s.cpu) || {};
      L.querySelector('.mon-meta-l').textContent = `${c.cores || '?'} cores · ${c.threads || '?'} threads`;
      lb.querySelector('.cores').innerHTML = (d.cores || []).map((v, i) => `<div class="core ${useCls(v)}" title="Thread ${i + 1}: ${Math.round(v)}%"><i style="height:${Math.max(2, v)}%"></i><span>${i + 1}</span></div>`).join('');
    } else L.querySelector('.mon-meta-l').textContent = g && g.source === 'windows' ? 'usage from Windows' : '';

    // right tab (keep scroll + open help)
    // the same tab is updated in place (only what changed), so an opened list doesn't flash every second
    const rb = R.querySelector('.mon-r'), sc = rb.scrollTop;
    const rh = tabR === 'mem' ? memTab(d) : tabR === 'board' ? boardTab(d) : tabR === 'all' ? allTab(d) : healthTab(d);
    if (rb.dataset.tab === tabR) morph(rb, rh); else { rb.innerHTML = rh; rb.dataset.tab = tabR; }
    rb.scrollTop = sc;
    R.querySelector('.mon-meta-r').textContent = tabR === 'mem' && d.mem ? size(d.mem.total) + ' total' : tabR === 'health' ? healthSummary(d) : '';
    drivesHtml(d);

    const hint = d.demo ? 'Demo data — real readings show in the app' : '';
    L.querySelector('.mon-foot').textContent = [s && s.os, d.uptime ? 'up ' + upt(d.uptime) : '', hint].filter(Boolean).join(' · ');
  }
  function healthSummary(d) {
    const h = d.health; if (!h) return '';
    const w = h.whea || {};
    const warn = (w.total || 0) + (h.shutdowns || 0) + (h.bsod || 0) + (d.disks || []).filter((k) => /warning|unhealthy/i.test(k.health || '')).length;
    return warn ? `${warn} thing${warn > 1 ? 's' : ''} to look at` : 'all good ✓';
  }

  async function tick() {
    if (!L || !L.querySelector('.gauge')) return stop();       // you turned to another page
    if (document.hidden || reading || mode !== 'mon') return;  // hidden in the tray, on another part, or the last read is still running
    reading = true;
    try { render(await getData()); } catch (e) { console.error(e); } finally { reading = false; }
  }
  let reading = false;
  function stop() { clearInterval(timer); timer = null; }

  function mount(left, right) {
    L = left; R = right; lastStaticKey = '';
    window.HawkzySplit && window.HawkzySplit(L.querySelector('.panes'));
    window.HawkzySplit && window.HawkzySplit(R.querySelector('.panes'));
    const onTabs = (root) => root.addEventListener('click', (e) => {
      const b = e.target.closest('.mon-tabs .chip');
      if (b) {
        const side = b.closest('.mon-tabs').dataset.side;
        if (side === 'L') { tabL = b.dataset.t; save('twb-mon-tabL', tabL); } else { tabR = b.dataset.t; save('twb-mon-tabR2', tabR); }
        b.parentElement.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === b));
        if (last) render(last);
        return;
      }
      const hr = e.target.closest('.h-row.click');
      if (hr) { hOpen = hOpen === hr.dataset.h ? null : hr.dataset.h; if (hOpen) loadHealthEvents(); if (last) render(last); return; }
      const ha = e.target.closest('.h-act');
      if (ha && window.hawkzy && window.hawkzy.sysHealthOpen) {
        const label = ha.textContent;
        window.hawkzy.sysHealthOpen(ha.dataset.a, ha.dataset.v).catch((er) => { ha.textContent = String(er.message || er); setTimeout(() => { ha.textContent = label; }, 4000); });
        return;
      }
      if (e.target.closest('.lhm-how')) { lhmHelp = !lhmHelp; if (last) render(last); return; }
      const so = e.target.closest('.sens-on'); if (so) { sensOn(!!so.dataset.drv); return; }
      if (e.target.closest('.sens-retry')) { sensApi() && sensApi().retry(); sensMsg = ''; sensRefresh(true); return; }
      if (e.target.closest('.sens-off')) {
        if (!sensOffArm) { sensOffArm = true; if (last) render(last); setTimeout(() => { sensOffArm = false; if (last) render(last); }, 3500); return; }
        sensOffArm = false; sensOff(); return;
      }
      const tg = e.target.closest('.sn-toggle');
      if (tg) { const k = tg.dataset.part; if (sensOpen.has(k)) sensOpen.delete(k); else sensOpen.add(k); save('twb-mon-open', [...sensOpen]); if (last) render(last); return; }
      const sa = e.target.closest('.sn-all');
      if (sa) {
        if (sa.dataset.open === '1') ((last && last.sensors) || []).forEach((h) => sensOpen.add(partKey(h))); else sensOpen.clear();
        save('twb-mon-open', [...sensOpen]); if (last) render(last); return;
      }
      const sf = e.target.closest('[data-sf]'); if (sf) { sensFilter = sf.dataset.sf; save('twb-mon-sf', sensFilter); if (last) render(last); return; }
      if (e.target.closest('.lhm-dl')) { window.hawkzy && window.hawkzy.sysLhm && window.hawkzy.sysLhm(); return; }
      if (e.target.closest('.smart-go') && window.hawkzy && window.hawkzy.sysSmart && !smartBusy) {
        smartBusy = true; smartMsg = 'accept the admin prompt'; if (last) render(last);
        window.hawkzy.sysSmart().then((r) => { smartMsg = r && r.error ? r.error : ''; }).catch((er) => { smartMsg = String(er.message || er); })
          .finally(() => { smartBusy = false; tick(); });
      }
    });
    onTabs(L); onTabs(R);
    M().procs.mount(L, R); M().stress.mount(L, R); window.MonHw.mount(L, R);
    window.HawkzySplit && window.HawkzySplit(L.querySelector('.st-split'));
    window.HawkzySplit && window.HawkzySplit(R.querySelector('.st-rsplit'));
    L.querySelector('.mon-modes').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode]'); if (!b || b.dataset.mode === mode) return;
      mode = b.dataset.mode; save('twb-mon-mode', mode);
      b.parentElement.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === b));
      showMode();
    });
    showMode();
    stop(); tick(); timer = setInterval(tick, 500);     // twice a second, only while this page is open
  }

  function showMode() {
    [L, R].forEach((p) => p.querySelectorAll('.mon-pane').forEach((x) => { x.hidden = x.dataset.m !== mode; }));
    M().procs.show(mode === 'procs'); M().stress.show(mode === 'stress'); window.MonHw.show(mode === 'hw');
    if (mode === 'mon') tick();
  }

  window.MenuThree = { left, right, mount };
})();
