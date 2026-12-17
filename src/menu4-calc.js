/* =========================================================
   CHAPTER IV — Handy Tools: Data units, Calculator, Download time
   Everything here runs in the page (no Rust needed). No eval:
   the calculator has its own small parser.
   ========================================================= */
(() => {
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sw = (cls, on) => `<label class="sw ${on ? 'on' : ''}"><input type="checkbox" class="${cls}" ${on ? 'checked' : ''}><i></i></label>`;
  let L, R;

  function fmt(n, sig = 8) {
    if (!isFinite(n)) return '—';
    const a = Math.abs(n);
    if (a !== 0 && (a >= 1e15 || a < 1e-6)) return n.toExponential(4).replace('e+', ' × 10^').replace('e-', ' × 10^-');
    return n.toLocaleString('en-GB', { maximumSignificantDigits: sig });
  }
  // same safe number reader as Units: accepts 1,5 and small sums like 2*512
  function num(s) {
    s = String(s ?? '').trim().replace(/\s/g, '').replace(/,/g, '.');
    if (!s || s.length > 60) return NaN;
    const r = evaluate(s, true);
    return isFinite(r) ? r : NaN;
  }
  function copyFrom(el, text) {
    if (!navigator.clipboard || !text || text === '—') return;
    navigator.clipboard.writeText(text).then(() => { el.classList.add('copied'); setTimeout(() => el.classList.remove('copied'), 900); }).catch(() => {});
  }

  /* =====================================================
     DATA UNITS — sizes (base: bit) and speeds (base: bit/s)
     group: b = bits, d = bytes, decimal (drive makers, networks), i = bytes, binary (Windows)
     ===================================================== */
  const K = 1024;
  // every unit: [id, name, group, bits]. Groups: yi = bytes counted in 1024s (Windows, RAM — the usual meaning of KB/MB/GB),
  // yd = bytes in 1000s (drive boxes), bi = bits in 1024s, bd = bits in 1000s (internet, networks)
  const PRE = [['K', 'Kilo'], ['M', 'Mega'], ['G', 'Giga'], ['T', 'Tera'], ['P', 'Peta'], ['E', 'Exa'], ['Z', 'Zetta'], ['Y', 'Yotta']];
  const mk = (per) => {
    const sp = per ? '/s' : '', ps = per ? ' per second' : '';
    const u = [[per ? 'bps' : 'bit', 'Bit' + ps, 'bd', 1]];
    if (!per) u.push(['nibble', 'Nibble (4 bits)', 'bd', 4]);
    u.push(['B' + sp, 'Byte' + ps, 'yi', 8]);
    PRE.forEach(([p, n], i) => {
      u.push([`${p}B${sp}`, `${n}byte${ps}`, 'yi', 8 * K ** (i + 1)]);
      u.push([`${p}B${sp}·1000`, `${n}byte${ps} (1000)`, 'yd', 8 * 1000 ** (i + 1)]);
      u.push([per ? `${p}bps·1024` : `${p}b·1024`, `${n}bit${ps} (1024)`, 'bi', K ** (i + 1)]);
      u.push([per ? `${p}bps` : `${p}bit`, `${n}bit${ps}`, 'bd', 1000 ** (i + 1)]);
    });
    return u;
  };
  const SIZE = mk(false), SPEED = mk(true);
  // the short label shown next to a number (the "·1000" / "·1024" marks only tell the two counts apart)
  const lab = (id) => String(id).replace('·1000', '').replace('·1024', '');
  const GROUPS = {
    size: { yi: 'Bytes · 1024 (Windows, RAM, files)', yd: 'Bytes · 1000 (printed on drive boxes)', bd: 'Bits · 1000 (networks)', bi: 'Bits · 1024' },
    speed: { bd: 'Bits per second (internet plans)', yi: 'Bytes per second · 1024 (Steam, browsers)', yd: 'Bytes per second · 1000', bi: 'Bits per second · 1024' }
  };
  // the dropdown between From and To: which family the lists show
  const FAM = [['bytes', 'Bytes', ['yi', 'yd']], ['bits', 'Bits', ['bd', 'bi']], ['all', 'Bits + bytes', ['yi', 'yd', 'bd', 'bi']]];
  const DT_DEF = { size: ['TB·1000', 'GB'], speed: ['Mbps', 'MB/s'] };
  // things people know the size of: [name, number, unit, shown as]. Typical sizes, also used by Download time
  const THINGS = [['Photo', '5', 'MB', 'KB'], ['Song', '10', 'MB', 'KB'], ['Album', '150', 'MB', 'GB'], ['Phone clip', '400', 'MB', 'GB'], ['TV episode', '1.5', 'GB', 'MB'],
    ['HD movie', '4', 'GB', 'MB'], ['4K movie', '25', 'GB', 'MB'], ['4K Blu-ray', '80', 'GB', 'TB'], ['Small game', '10', 'GB', 'MB'], ['Game', '60', 'GB', 'MB'], ['Big game', '150', 'GB', 'TB'], ['Windows ISO', '6', 'GB', 'MB']];
  const DT_QUICK = {
    things: THINGS,
    stream: [['Music stream', '320', 'Kbps', 'MB/s'], ['HD stream', '5', 'Mbps', 'MB/s'], ['4K stream', '25', 'Mbps', 'MB/s'], ['Game stream', '50', 'Mbps', 'MB/s'], ['Video call', '4', 'Mbps', 'MB/s']],
    size: [['1 TB drive', '1', 'TB·1000', 'GB'], ['2 TB drive', '2', 'TB·1000', 'GB'], ['500 GB drive', '500', 'GB·1000', 'GB'], ['16 GB RAM', '16', 'GB', 'MB'],
      ['1 GB → MB', '1', 'GB', 'MB'], ['1024 MB → GB', '1024', 'MB', 'GB'], ['1 byte → bits', '1', 'B', 'bit']],
    speed: [['100 Mbps', '100', 'Mbps', 'MB/s'], ['500 Mbps', '500', 'Mbps', 'MB/s'], ['1 Gbps', '1', 'Gbps', 'MB/s'], ['2.5 Gbps', '2.5', 'Gbps', 'MB/s'],
      ['10 MB/s', '10', 'MB/s', 'Mbps'], ['USB 3 · 5 Gbps', '5', 'Gbps', 'MB/s']]
  };
  let dt = load('twb-data', { mode: 'size', value: '1', from: 'TB·1000', to: 'GB', fam: 'all' });
  if (!dt.v2) { dt = { mode: dt.mode || 'size', value: dt.value || '1', from: DT_DEF.size[0], to: DT_DEF.size[1], fam: 'all', v2: 1 }; if (dt.mode === 'speed') [dt.from, dt.to] = DT_DEF.speed; }
  const dUnits = () => (dt.mode === 'speed' ? SPEED : SIZE);
  const dUnit = (id) => dUnits().find((u) => u[0] === id);
  const dConv = (v, from, to) => v * dUnit(from)[3] / dUnit(to)[3];
  // how Windows Explorer would print an amount of bits (binary maths, "KB/MB/GB/TB" labels)
  function windowsShows(bits) {
    if (!isFinite(bits) || bits < 0) return '';
    let v = bits / 8, i = 0; const lab = ['bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB'];
    while (v >= 1024 && i < lab.length - 1) { v /= 1024; i++; }
    return `${v.toLocaleString('en-GB', { maximumFractionDigits: v < 10 ? 2 : v < 100 ? 1 : 0 })} ${lab[i]}`;
  }

  function leftData() {
    return `
      <section class="pane cv-main only-data">
        <div class="pane-head"><h3>Data units</h3>
          <div class="dt-modes"><button class="chip" data-m="size">Size</button><button class="chip" data-m="speed">Speed</button></div></div>
        <div class="pane-body">
          <div class="dt-quick"></div>
          <div class="tl-hero dt-hero">
            <div class="dt-rack" title="How big it is: each step is 1000 times the one below"></div>
            <div class="tl-side"><small class="tl-k dt-hfrom"></small><b class="tl-big dt-hto"></b><small class="tl-sub dt-hsub"></small></div>
          </div>
          <div class="cv-box">
            <label>From</label>
            <div class="cv-row"><input class="cv-in dt-in" inputmode="decimal" spellcheck="false" autocomplete="off"><select class="dt-from"></select></div>
            <div class="dt-mid"><button class="cv-swap dt-swap" title="Swap units">⇅</button>
              <label class="dt-fam" title="Which units the lists show"><select class="dt-famsel">${FAM.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label></div>
            <label>To</label>
            <div class="cv-row"><div class="cv-out dt-out" title="Click to copy"></div><select class="dt-to"></select></div>
            <div class="cv-extra dt-win"></div>
            <svg class="page-div"><use href="#divider"/></svg>
            <div class="cv-formula dt-formula"></div>
          </div>
        </div>
      </section>`;
  }
  function rightData() {
    return `
      <div class="panes only-data" data-split="data">
        <section class="pane">
          <div class="pane-head"><h3>Every unit</h3><span class="dt-all-sub"></span></div>
          <div class="pane-body"><div class="dt-all"></div></div>
        </section>
        <div class="splitter"><svg><use href="#divider"/></svg></div>
        <section class="pane">
          <div class="pane-head"><h3>Good to know</h3></div>
          <div class="pane-body"><ul class="list dt-facts">
            <li><span class="badge">Bit · Byte</span><span class="txt">1 byte = 8 bits. Small <b>b</b> is bits, big <b>B</b> is bytes.</span></li>
            <li><span class="badge">Windows</span><span class="txt">Windows counts in 1024s but writes “GB”. That is why a 1 TB drive shows as 931 GB.<small>1 GB on the box = 0.93 GB in Windows</small></span></li>
            <li><span class="badge">Internet</span><span class="txt">Plans are sold in megabits (Mbps). Divide by 8 for megabytes: 100 Mbps ≈ 12.5 MB/s.</span></li>
            <li><span class="badge">1024</span><span class="txt">Computers count in powers of two: 1 2 4 8 16 32 64 128 256 512 <b>1024</b>. So 1 GB = 1024 MB, 1 MB = 1024 KB. Drive makers print 1000s — those units are marked “(1000)”.<small>1 GB = 1024 MB = 1,073,741,824 bytes</small></span></li>
          </ul></div>
        </section>
      </div>`;
  }
  function fillData() {
    const fam = (FAM.find((x) => x[0] === dt.fam) || FAM[2])[2];
    // a unit in use always stays in its list, even when the family doesn't show it
    const opts = (sel) => Object.entries(GROUPS[dt.mode]).filter(([g]) => fam.includes(g) || dUnit(sel)?.[2] === g).map(([g, name]) => `<optgroup label="${esc(name)}">` +
      dUnits().filter((u) => u[2] === g && (fam.includes(g) || u[0] === sel)).map((u) => `<option value="${esc(u[0])}" ${u[0] === sel ? 'selected' : ''}>${esc(u[1])} (${esc(lab(u[0]))})</option>`).join('') + '</optgroup>').join('');
    L.querySelector('.dt-famsel').value = dt.fam || 'all';
    L.querySelector('.dt-from').innerHTML = opts(dt.from);
    L.querySelector('.dt-to').innerHTML = opts(dt.to);
    L.querySelectorAll('.dt-modes .chip').forEach((b) => b.classList.toggle('on', b.dataset.m === dt.mode));
    const chips = (k) => DT_QUICK[k].map((q, i) => `<button class="chip dt-q ${dt.value === q[1] && dt.from === q[2] ? 'on' : ''}" data-k="${k}" data-i="${i}" title="${esc(q[1])} ${esc(lab(q[2]))}">${esc(q[0])}</button>`).join('');
    L.querySelector('.dt-quick').innerHTML = (dt.mode === 'size' ? [['Games, movies and files', 'things'], ['Drives and memory', 'size']] : [['Streaming', 'stream'], ['Internet and cables', 'speed']])
      .map(([t, k]) => `<small class="dt-qh">${t}</small><div class="dt-qrow">${chips(k)}</div>`).join('');
  }
  function renderData() {
    if (!L || !L.querySelector('.dt-out')) return;
    if (!dUnit(dt.from) || !dUnit(dt.to)) [dt.from, dt.to] = DT_DEF[dt.mode];
    const v = num(dt.value), out = dConv(v, dt.from, dt.to);
    const o = L.querySelector('.dt-out');
    o.textContent = fmt(out, 10); o.classList.toggle('bad', !isFinite(out));
    L.querySelector('.dt-in').classList.toggle('bad', dt.value.trim() !== '' && !isFinite(v));
    const bits = v * dUnit(dt.from)[3];
    L.querySelector('.dt-win').textContent = dt.mode === 'size' && isFinite(bits) ? `Windows shows this as ${windowsShows(bits)}` :
      (dt.mode === 'speed' && isFinite(bits) ? `= ${fmt(bits / 8e6, 6)} MB/s · ${fmt(bits / 1e6, 6)} Mbps` : '');
    // the rack: one lit step per thousand (B, KB, MB … or bps, Kbps, Mbps …), the top lit one glows
    const steps = dt.mode === 'size' ? ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB'] : ['bps', 'Kbps', 'Mbps', 'Gbps', 'Tbps'];
    const base = dt.mode === 'size' ? bits / 8 : bits, lvl = isFinite(base) && base >= 1 ? Math.min(steps.length - 1, Math.floor(Math.log(base) / Math.log(dt.mode === 'size' ? 1024 : 1000) + 1e-9)) : -1;
    L.querySelector('.dt-rack').innerHTML = steps.map((n, i) => `<span class="dt-u ${i <= lvl ? 'lit' : ''} ${i === lvl ? 'top' : ''}"><i></i><i></i><i></i><b>${n}</b></span>`).reverse().join('');
    const F_ = lab(dt.from) + (dt.from.includes('·1000') ? ' (1000)' : ''), T_ = lab(dt.to) + (dt.to.includes('·1000') ? ' (1000)' : '');
    L.querySelector('.dt-hfrom').textContent = isFinite(v) ? `${fmt(v)} ${F_} =` : '';
    L.querySelector('.dt-hto').innerHTML = isFinite(out) ? `${esc(fmt(out, 10))} <i>${esc(lab(dt.to))}</i>` : '—';
    L.querySelector('.dt-hsub').textContent = L.querySelector('.dt-win').textContent;
    const one = dConv(1, dt.from, dt.to);
    L.querySelector('.dt-formula').textContent = `1 ${F_} = ${fmt(one, 10)} ${T_}   ·   1 ${T_} = ${fmt(1 / one, 10)} ${F_}`;
    R.querySelector('.dt-all-sub').textContent = isFinite(v) ? `${fmt(v)} ${F_}` : '';
    R.querySelector('.dt-all').innerHTML = Object.entries(GROUPS[dt.mode]).map(([g, name]) => `<div class="sub-h">${esc(name)}</div>` +
      dUnits().filter((u) => u[2] === g).map((u) => `<div class="cv-unit ${u[0] === dt.to ? 'on' : ''} ${u[0] === dt.from ? 'src' : ''}" data-u="${esc(u[0])}" title="Show as ${esc(u[1])}">
        <span class="cu-name">${esc(u[1])}</span><span class="cu-val">${fmt(dConv(v, dt.from, u[0]))}</span><span class="cu-id">${esc(lab(u[0]))}</span></div>`).join('')).join('');
    L.querySelectorAll('.dt-q').forEach((b) => { const q = DT_QUICK[b.dataset.k][+b.dataset.i]; b.classList.toggle('on', q[1] === dt.value.trim() && q[2] === dt.from); });
    save('twb-data', dt);
  }
  function mountData() {
    const inp = L.querySelector('.dt-in');
    if (!['size', 'speed'].includes(dt.mode)) dt = { mode: 'size', value: '1', from: DT_DEF.size[0], to: DT_DEF.size[1], fam: 'all', v2: 1 };
    L.querySelector('.dt-famsel').onchange = (e) => { dt.fam = e.target.value; fillData(); renderData(); };
    inp.value = dt.value;
    fillData(); renderData();
    inp.addEventListener('input', () => { dt.value = inp.value; renderData(); });
    L.querySelector('.dt-from').onchange = (e) => { dt.from = e.target.value; renderData(); };
    L.querySelector('.dt-to').onchange = (e) => { dt.to = e.target.value; renderData(); };
    L.querySelector('.dt-swap').onclick = () => {
      const out = dConv(num(dt.value), dt.from, dt.to);
      [dt.from, dt.to] = [dt.to, dt.from];
      if (isFinite(out)) { dt.value = String(+out.toPrecision(10)); inp.value = dt.value; }
      fillData(); renderData();
    };
    L.querySelector('.dt-modes').onclick = (e) => {
      const b = e.target.closest('.chip'); if (!b || b.dataset.m === dt.mode) return;
      dt.mode = b.dataset.m; [dt.from, dt.to] = DT_DEF[dt.mode]; fillData(); renderData();
    };
    L.querySelector('.dt-quick').onclick = (e) => {
      const b = e.target.closest('.dt-q'); if (!b) return;
      const q = DT_QUICK[b.dataset.k][+b.dataset.i];
      dt.value = q[1]; dt.from = q[2]; dt.to = q[3]; inp.value = q[1]; fillData(); renderData();
    };
    const o = L.querySelector('.dt-out');
    o.onclick = () => copyFrom(o, o.textContent.replace(/,/g, ''));
    R.querySelector('.dt-all').addEventListener('click', (e) => {
      const row = e.target.closest('.cv-unit'); if (!row || row.dataset.u === dt.from) return;
      dt.to = row.dataset.u; fillData(); renderData();
    });
  }

  /* =====================================================
     CALCULATOR — normal + advanced (scientific)
     ===================================================== */
  let cs = load('twb-calc', { mode: 'normal', deg: true, mem: 0, ans: 0, expr: '' });
  let hist = load('twb-calc-hist', []);
  const FN = {
    sin: (x, d) => trig('sin', x, d), cos: (x, d) => trig('cos', x, d), tan: (x, d) => trig('tan', x, d),
    asin: (x, d) => Math.asin(x) * (d ? 180 / Math.PI : 1), acos: (x, d) => Math.acos(x) * (d ? 180 / Math.PI : 1), atan: (x, d) => Math.atan(x) * (d ? 180 / Math.PI : 1),
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    ln: Math.log, log: Math.log10, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp
  };
  function trig(f, x, deg) {
    if (deg) {
      const m = ((x % 360) + 360) % 360;
      if (f === 'sin' && m % 180 === 0) return 0;
      if (f === 'cos' && m % 180 === 90) return 0;
      if (f === 'tan' && m % 180 === 0) return 0;
      if (f === 'tan' && m % 180 === 90) return NaN;
      x = x * Math.PI / 180;
    }
    return Math[f](x);
  }
  function fact(n) {
    if (n < 0 || n > 170 || Math.floor(n) !== n) return NaN;
    let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
  }
  // tokens: numbers, names, and the operators below. Pretty signs are turned into plain ones first.
  function tokens(s) {
    s = s.replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/π/g, ' pi ').replace(/√/g, ' sqrt ').replace(/∛/g, ' cbrt ');
    const re = /\s*(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|[a-z]+|[-+*/^()!%])/giy;
    const out = []; let m; re.lastIndex = 0;
    while (re.lastIndex < s.length) {
      if (/^\s*$/.test(s.slice(re.lastIndex))) break;
      m = re.exec(s); if (!m) return null;
      out.push(m[1]);
    }
    return out;
  }
  // grammar: sum → prod (± prod)* · prod → unary ((*|/|mod|nothing) unary)* · unary → ±unary | pow
  //          pow → post (^ unary)? · post → prim (! | %)* · prim → number | name | name(arg) | name arg | (sum)
  function evaluate(src, plain) {
    const t = tokens(String(src)); if (!t || !t.length) return NaN;
    let i = 0; const deg = !!cs.deg;
    const peek = () => t[i], next = () => t[i++];
    const lower = (k) => (k || '').toLowerCase();
    const startsPrim = (k) => k !== undefined && (/^[\d.]/.test(k) || k === '(' || (/^[a-z]/i.test(k) && lower(k) !== 'mod'));
    const prim = () => {
      const k = next(); if (k === undefined) throw 0;
      if (k === '(') { const v = sum(); if (peek() === ')') next(); else if (peek() !== undefined) throw 0; return v; }
      if (/^[\d.]/.test(k)) { const n = parseFloat(k); if (!isFinite(n)) throw 0; return n; }
      const w = lower(k);
      if (plain) throw 0;                       // number boxes elsewhere only take plain maths
      if (w === 'pi') return Math.PI;
      if (w === 'e') return Math.E;
      if (w === 'ans') return +cs.ans || 0;
      if (FN[w]) return FN[w](peek() === '(' ? prim() : post(), deg);
      throw 0;
    };
    const post = () => {
      let v = prim();
      while (peek() === '!' || peek() === '%') v = next() === '!' ? fact(v) : v / 100;
      return v;
    };
    const pow = () => { const b = post(); if (peek() === '^') { next(); return Math.pow(b, unary()); } return b; };
    const unary = () => { if (peek() === '-') { next(); return -unary(); } if (peek() === '+') { next(); return unary(); } return pow(); };
    const prod = () => {
      let v = unary();
      for (;;) {
        const k = peek();
        if (k === '*') { next(); v *= unary(); }
        else if (k === '/') { next(); v /= unary(); }
        else if (lower(k) === 'mod') { next(); const d = unary(); v = ((v % d) + d) % d; }
        else if (!plain && startsPrim(k)) v *= unary();     // 2π, 3(4+1), 2sin30
        else return v;
      }
    };
    const sum = () => {
      let v = prod();
      while (peek() === '+' || peek() === '-') {
        const op = next(), r = prod();
        const pct = t[i - 1] === '%';                     // 200 + 10% = 220, like a desk calculator
        const d = pct ? v * r : r;
        v = op === '+' ? v + d : v - d;
      }
      return v;
    };
    try { const r = sum(); return i === t.length ? r : NaN; } catch { return NaN; }
  }
  const tidy = (r) => (typeof r !== 'number' ? NaN : Math.abs(r) < 1e-15 ? 0 : isFinite(r) ? +r.toPrecision(12) : r);
  function calcText(r) {
    if (r === Infinity || r === -Infinity) return 'Too big';
    if (!isFinite(r)) return 'Error';
    r = tidy(r);
    const a = Math.abs(r);
    if (a !== 0 && (a >= 1e15 || a < 1e-9)) return r.toExponential(9).replace(/\.?0+e/, 'e');
    return r.toLocaleString('en-GB', { maximumFractionDigits: 11 });
  }
  const rawText = (r) => String(tidy(r));

  const NORMAL_KEYS = [
    ['(', '(', 'fn'], [')', ')', 'fn'], ['x²', '^2', 'fn'], ['√', '√(', 'fn'],
    ['C', '@clear', 'op clr'], ['⌫', '@back', 'op'], ['%', '%', 'op'], ['÷', '÷', 'op'],
    ['7', '7'], ['8', '8'], ['9', '9'], ['×', '×', 'op'],
    ['4', '4'], ['5', '5'], ['6', '6'], ['−', '−', 'op'],
    ['1', '1'], ['2', '2'], ['3', '3'], ['+', '+', 'op'],
    ['±', '@neg', 'op'], ['0', '0'], ['.', '.'], ['=', '@eval', 'eq']
  ];
  const ADV_KEYS = [
    ['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['π', 'π'],
    ['sin⁻¹', 'asin('], ['cos⁻¹', 'acos('], ['tan⁻¹', 'atan('], ['e', 'e'],
    ['xʸ', '^'], ['x³', '^3'], ['∛', '∛('], ['n!', '!'],
    ['ln', 'ln('], ['log', 'log('], ['eˣ', 'e^('], ['10ˣ', '10^('],
    ['1/x', '@inv'], ['|x|', 'abs('], ['mod', ' mod '], ['Ans', 'Ans'],
    ['sinh', 'sinh('], ['cosh', 'cosh('], ['tanh', 'tanh('], ['EXP', 'E']
  ];
  const keyBtn = ([lab, act, cls]) => `<button class="ck ${cls || ''}" data-a="${esc(act)}">${esc(lab)}</button>`;

  // shortcuts next to the keys: the most used calculator steps, one click each
  const SHORTS = [
    ['x²', '@sq', 'Square what is in the sum'], ['√x', '@sqrt', 'Square root of the sum'], ['1/x', '@inv', 'One divided by the sum'], ['x³', '@cube', 'Cube'],
    ['+25 %', '@pct:1.25', 'Add 25 % (VAT)'], ['−20 %', '@pct:0.8', 'Take 20 % off'], ['+15 %', '@pct:1.15', 'Add a 15 % tip'], ['% of', '@pctof', 'x % of y: type x, press this, type y'],
    ['½', '@half', 'Half'], ['×2', '@dbl', 'Double'], ['Round', '@round', 'Round to 2 decimals'], ['Ans', 'Ans', 'The last answer'],
    ['π', 'π', 'Pi'], ['( )', '@wrap', 'Put the sum in brackets'], ['±', '@neg', 'Plus / minus'], ['mod', ' mod ', 'Remainder after dividing']
  ];
  const TIPS = [
    ['Keyboard', 'Type straight in: Enter is =, Esc clears, * and / work too.'],
    ['Order', 'Brackets first, then powers, then × ÷, then + − — the working window shows every step.'],
    ['Percent', '200 + 10% = 220 and 200 − 10% = 180, like a desk calculator. 10% alone is 0.1.'],
    ['No × needed', '2π, 3(4+1) and 2sin30 multiply by themselves.'],
    ['Ans', 'Ans is the last answer — 5 × Ans keeps going from where you were.'],
    ['Big & small', '2e6 is 2 000 000 and 3e-3 is 0.003.'],
    ['Advanced', 'sin, cos, tan in degrees or radians · ln, log, n!, mod, |x|, ∛, eˣ, 10ˣ and memory M+ M− MR MC.'],
    ['Copy', 'Click the answer, a base or a history line to copy or reuse it.']
  ];
  function leftCalc() {
    return `
      <section class="pane cv-main only-calc">
        <div class="pane-head"><h3>Calculator</h3>
          <div class="dt-modes calc-modes"><button class="chip" data-m="normal">Normal</button><button class="chip" data-m="adv">Advanced</button></div></div>
        <div class="pane-body calc-body calc-v2">
          <div class="calc-row">
            <div class="calc-dev">
              <div class="calc-disp">
                <div class="calc-top"><span class="calc-flags"></span><span class="calc-last"></span></div>
                <input class="calc-in" spellcheck="false" autocomplete="off" placeholder="0" aria-label="Sum">
                <div class="calc-prev" title="Click to copy"></div>
              </div>
              <div class="calc-advbar">
                <div class="calc-angle"><button class="chip" data-d="1">Deg</button><button class="chip" data-d="0">Rad</button></div>
                <div class="calc-mem"><button class="chip" data-a="@mc" title="Clear memory">MC</button><button class="chip" data-a="@mr" title="Put memory in the sum">MR</button>
                  <button class="chip" data-a="@mp" title="Add the answer to memory">M+</button><button class="chip" data-a="@mm" title="Take the answer from memory">M−</button></div>
              </div>
              <div class="calc-pad">
                <div class="calc-adv">${ADV_KEYS.map((k) => keyBtn([k[0], k[1], 'fn'])).join('')}</div>
                <div class="calc-keys">${NORMAL_KEYS.map(keyBtn).join('')}</div>
              </div>
            </div>
            <div class="calc-side">
              <div class="calc-sh-h">Shortcuts</div>
              <div class="calc-shorts">${SHORTS.map(([l, a, t]) => `<button class="ck cs-k" data-a="${esc(a)}" title="${esc(t)}">${esc(l)}</button>`).join('')}</div>
              <div class="calc-sh-h">Memory <span class="calc-memv"></span></div>
              <div class="calc-bases"></div>
            </div>
          </div>
          <div class="calc-box calc-histbox">
            <div class="calc-box-h"><b>History</b><button class="chip calc-hclear">Clear</button></div>
            <ul class="list calc-hist"></ul>
          </div>
          <div class="calc-box calc-tipbox">
            <div class="calc-box-h"><b>Tips &amp; advanced</b></div>
            <div class="calc-tips">${TIPS.map(([k, t]) => `<div class="calc-tip"><span class="badge">${esc(k)}</span><span>${esc(t)}</span></div>`).join('')}</div>
          </div>
        </div>
      </section>`;
  }
  function rightCalc() {
    return `
      <div class="panes only-calc calc-right">
        <section class="pane calc-workpane">
          <div class="pane-head"><h3>The working</h3><button class="chip calc-wreplay" title="Write it out again">↻ Replay</button></div>
          <div class="pane-body"><div class="calc-work" aria-live="polite"><div class="cw-paper"></div></div></div>
        </section>
      </div>`;
  }

  /* ---------- the working: the sum as a tree, solved one step at a time ---------- */
  // nodes: {n:number} {cn:'π'|'e'|'Ans', v} {u:'-', a} {b:op, a, c} {f:name, a} {p:'!'|'%', a}
  function tree(src) {
    const t = tokens(String(src)); if (!t || !t.length) return null;
    let i = 0;
    const peek = () => t[i], next = () => t[i++], lower = (k) => (k || '').toLowerCase();
    const startsPrim = (k) => k !== undefined && (/^[\d.]/.test(k) || k === '(' || (/^[a-z]/i.test(k) && lower(k) !== 'mod'));
    const prim = () => {
      const k = next(); if (k === undefined) throw 0;
      if (k === '(') { const v = sum(); if (peek() === ')') next(); else if (peek() !== undefined) throw 0; return { g: v }; }
      if (/^[\d.]/.test(k)) { const n = parseFloat(k); if (!isFinite(n)) throw 0; return { n }; }
      const w = lower(k);
      if (w === 'pi') return { cn: 'π', v: Math.PI };
      if (w === 'e') return { cn: 'e', v: Math.E };
      if (w === 'ans') return { cn: 'Ans', v: +cs.ans || 0 };
      if (FN[w]) return { f: w, a: peek() === '(' ? prim() : post() };
      throw 0;
    };
    const post = () => { let v = prim(); while (peek() === '!' || peek() === '%') v = { p: next(), a: v }; return v; };
    const pow = () => { const b = post(); if (peek() === '^') { next(); return { b: '^', a: b, c: unary() }; } return b; };
    const unary = () => { if (peek() === '-') { next(); return { u: '-', a: unary() }; } if (peek() === '+') { next(); return unary(); } return pow(); };
    const prod = () => {
      let v = unary();
      for (;;) {
        const k = peek();
        if (k === '*') { next(); v = { b: '×', a: v, c: unary() }; }
        else if (k === '/') { next(); v = { b: '÷', a: v, c: unary() }; }
        else if (lower(k) === 'mod') { next(); v = { b: 'mod', a: v, c: unary() }; }
        else if (startsPrim(k)) v = { b: '×', a: v, c: unary() };
        else return v;
      }
    };
    const sum = () => {
      let v = prod();
      while (peek() === '+' || peek() === '-') {
        const op = next(), r = prod();
        v = { b: t[i - 1] === '%' && r.p === '%' ? (op === '+' ? '+%' : '−%') : (op === '+' ? '+' : '−'), a: v, c: r };
      }
      return v;
    };
    try { const r = sum(); return i === t.length ? r : null; } catch { return null; }
  }
  const PREC = { '+': 1, '−': 1, '+%': 1, '−%': 1, '×': 2, '÷': 2, mod: 2, '^': 4 };
  const isNum = (x) => 'n' in x;
  const nt = (v) => { const s = calcText(v); return s; };
  function show(x, parent, right) {
    if ('n' in x) return x.n < 0 ? `(−${nt(-x.n)})` : nt(x.n);
    if ('cn' in x) return x.cn;
    if ('g' in x) return `(${show(x.g)})`;
    if ('u' in x) return `−${show(x.a, 3)}`;
    if ('f' in x) { const inner = show(x.a); return `${x.f}${'g' in x.a ? inner : `(${inner})`}`; }
    if ('p' in x) return `${show(x.a, 5)}${x.p}`;
    const op = x.b, p = PREC[op];
    const txt = op === '^' ? `${show(x.a, 4.5)}^${show(x.c, 4, true)}` : `${show(x.a, p)} ${op === '+%' ? '+' : op === '−%' ? '−' : op} ${show(x.c, p, true)}`;
    return parent !== undefined && (p < parent || (right && p === parent && /[−÷^]|mod/.test(op))) ? `(${txt})` : txt;
  }
  // value of one step whose parts are all numbers
  function one(x) {
    const deg = !!cs.deg;
    if ('cn' in x) return { v: x.v, why: `${x.cn} = ${nt(x.v)}` };
    if ('g' in x) return { v: x.g.n, why: 'brackets done' };
    if ('u' in x) return { v: -x.a.n, why: `−${nt(x.a.n)}` };
    if ('f' in x) { const v = FN[x.f](x.a.n, deg); return { v, why: `${x.f}(${nt(x.a.n)})${/^(a?sin|a?cos|a?tan)$/.test(x.f) ? (deg ? ' in degrees' : ' in radians') : ''} = ${nt(v)}` }; }
    if ('p' in x) { const v = x.p === '!' ? fact(x.a.n) : x.a.n / 100; return { v, why: x.p === '!' ? `${nt(x.a.n)}! = ${nt(v)}` : `${nt(x.a.n)}% = ${nt(v)}` }; }
    const a = x.a.n, c = 'p' in x.c ? x.c.a.n / 100 : x.c.n;
    switch (x.b) {
      case '+': return { v: a + c, why: `${nt(a)} + ${nt(c)} = ${nt(a + c)}` };
      case '−': return { v: a - c, why: `${nt(a)} − ${nt(c)} = ${nt(a - c)}` };
      case '×': return { v: a * c, why: `${nt(a)} × ${nt(c)} = ${nt(a * c)}` };
      case '÷': return { v: a / c, why: c === 0 ? 'dividing by 0 has no answer' : `${nt(a)} ÷ ${nt(c)} = ${nt(a / c)}` };
      case 'mod': { const v = ((a % c) + c) % c; return { v, why: `${nt(a)} mod ${nt(c)} = ${nt(v)} (what is left after dividing)` }; }
      case '^': { const v = Math.pow(a, c); return { v, why: `${nt(a)}^${nt(c)} = ${nt(v)}` }; }
      case '+%': { const v = a + a * c; return { v, why: `${nt(c * 100)}% of ${nt(a)} is ${nt(a * c)}, added: ${nt(v)}` }; }
      case '−%': { const v = a - a * c; return { v, why: `${nt(c * 100)}% of ${nt(a)} is ${nt(a * c)}, taken off: ${nt(v)}` }; }
    }
    return { v: NaN, why: '' };
  }
  const kids = (x) => ('g' in x ? [x.g] : 'u' in x || 'f' in x || 'p' in x ? [x.a] : 'b' in x ? [x.a, x.c] : []);
  // the first part (left to right, deepest first) that can be worked out now
  function reduce(x) {
    if (isNum(x)) return null;
    for (const k of kids(x)) {
      if ((x.b === '+%' || x.b === '−%') && k === x.c && 'p' in k && isNum(k.a)) continue;   // "200 + 10%" stays as it is written
      const r = reduce(k);
      if (r) { if ('g' in x) x.g = r.node; else if ('u' in x || 'f' in x || 'p' in x) x.a = r.node; else if (k === x.a) x.a = r.node; else x.c = r.node; return { node: x, why: r.why, kind: r.kind }; }
    }
    if ('g' in x && !isNum(x.g)) return null;
    const o = one(x);
    const kind = 'g' in x ? 'Brackets' : 'cn' in x ? 'Value' : 'f' in x ? 'Function' : 'p' in x ? (x.p === '!' ? 'Factorial' : 'Percent') : 'u' in x ? 'Sign' : x.b === '^' ? 'Power' : /[×÷]|mod/.test(x.b) ? 'Multiply / divide' : 'Add / subtract';
    return { node: { n: tidy(o.v) }, why: o.why, kind };
  }
  function working(src) {
    let x = tree(src); if (!x) return null;
    const lines = [{ k: 'Sum', t: show(x) }];
    for (let n = 0; n < 60 && !isNum(x); n++) {
      const r = reduce(x); if (!r) break;
      x = r.node;
      if (r.kind === 'Brackets') continue;                         // "(5)" → "5" is not worth a line
      lines.push({ k: r.kind, t: show(x), why: r.why });
      if (!isFinite(x.n) && isNum(x)) break;
    }
    return { lines, v: isNum(x) ? x.n : NaN };
  }
  // the typewriter: writes the working out smoothly, quick but readable
  let typeJob = 0, lastWork = '', workT = null;
  function writeWork(force) {
    const paper = R && R.querySelector('.cw-paper'); if (!paper) return;
    const e = cs.expr.trim() || (hist[0] ? hist[0].e : '');
    if (!force && e === lastWork) return;
    lastWork = e;
    const job = ++typeJob;
    if (!e) { paper.innerHTML = '<div class="cw-empty">Type a sum — every step of how the answer is found is written out here.</div>'; return; }
    const w = working(e);
    if (!w) { paper.innerHTML = `<div class="cw-line"><span class="cw-k">Sum</span><span class="cw-t">${esc(e)}</span></div><div class="cw-empty">Keep typing…</div>`; return; }
    const parts = w.lines.map((l, i) => ({ k: i ? `Step ${i} · ${l.k}` : 'Sum', t: l.t, why: l.why || '' }));
    if (parts.length > 1 || isFinite(w.v)) parts.push({ k: 'Answer', t: isFinite(w.v) ? calcText(w.v) : (w.v === Infinity || w.v === -Infinity ? 'Too big' : 'No answer'), why: '', ans: true });
    paper.innerHTML = parts.map((p) => `<div class="cw-line ${p.ans ? 'ans' : ''}"><span class="cw-k">${esc(p.k)}</span><span class="cw-t"></span>${p.why ? '<span class="cw-why"></span>' : ''}</div>`).join('');
    const rows = [...paper.querySelectorAll('.cw-line')];
    const cps = 140;                                               // characters per second
    let li = 0, field = 'cw-t', pos = 0, last = performance.now();
    const step = (now) => {
      if (job !== typeJob) return;
      let n = Math.max(1, Math.round((now - last) * cps / 1000)); last = now;
      while (n > 0 && li < parts.length) {
        const txt = field === 'cw-t' ? parts[li].t : parts[li].why, el = rows[li].querySelector('.' + field);
        const take = Math.min(n, txt.length - pos); pos += take; n -= take;
        if (el) { el.textContent = txt.slice(0, pos); rows[li].classList.add('on'); }
        if (pos >= txt.length) { pos = 0; if (field === 'cw-t' && parts[li].why) field = 'cw-why'; else { field = 'cw-t'; li++; } }
      }
      paper.parentElement.scrollTop = paper.parentElement.scrollHeight;
      if (li < parts.length) requestAnimationFrame(step); else rows.forEach((r) => r.classList.add('on'));
    };
    requestAnimationFrame(step);
  }
  const workSoon = () => { clearTimeout(workT); workT = setTimeout(() => writeWork(false), 380); };
  let calcIn = null;
  function renderCalc() {
    if (!L || !calcIn) return;
    const body = L.querySelector('.calc-body');
    body.dataset.mode = cs.mode;
    L.querySelectorAll('.calc-modes .chip').forEach((b) => b.classList.toggle('on', b.dataset.m === cs.mode));
    L.querySelectorAll('.calc-angle .chip').forEach((b) => b.classList.toggle('on', (b.dataset.d === '1') === !!cs.deg));
    const r = evaluate(cs.expr);
    const prev = L.querySelector('.calc-prev');
    prev.textContent = cs.expr.trim() === '' ? '0' : (isFinite(r) ? '= ' + calcText(r) : (r === Infinity || r === -Infinity ? 'Too big' : '…'));
    prev.classList.toggle('bad', cs.expr.trim() !== '' && !isFinite(r));
    L.querySelector('.calc-flags').textContent = (cs.mode === 'adv' ? (cs.deg ? 'DEG' : 'RAD') : '') + (cs.mem ? '   M' : '');
    L.querySelector('.calc-memv').textContent = cs.mem ? calcText(cs.mem) : 'empty';
    workSoon();
    // bases for whole-number answers
    const v = isFinite(r) && cs.expr.trim() ? tidy(r) : tidy(+cs.ans || 0);
    const bx = L.querySelector('.calc-bases');
    if (Number.isInteger(v) && Math.abs(v) <= Number.MAX_SAFE_INTEGER) {
      const sign = v < 0 ? '−' : '', a = Math.abs(v);
      const grp = (s, n) => s.replace(new RegExp(`\\B(?=(.{${n}})+$)`, 'g'), ' ');
      bx.innerHTML = [['DEC', a.toLocaleString('en-GB')], ['HEX', grp(a.toString(16).toUpperCase(), 4)], ['OCT', a.toString(8)], ['BIN', grp(a.toString(2), 4)]]
        .map(([n, s]) => `<div class="cv-unit calc-base" title="Click to copy"><span class="cu-name">${n}</span><span class="cu-val">${sign}${esc(s)}</span><span class="cu-id"></span></div>`).join('');
    } else bx.innerHTML = '<div class="note">Shown for whole-number answers</div>';
    save('twb-calc', cs);
  }
  function renderHist() {
    const ul = L && L.querySelector('.calc-hist'); if (!ul) return;
    ul.innerHTML = hist.length ? hist.map((h, i) => `<li data-i="${i}" title="Use this sum again"><span class="txt"><small>${esc(h.e)} =</small>${esc(h.r)}</span><button class="del" title="Remove">×</button></li>`).join('')
      : '<li class="empty">Your sums show up here</li>';
  }
  function insert(text) {
    const el = calcIn, a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? el.value.length;
    el.value = el.value.slice(0, a) + text + el.value.slice(b);
    const p = a + text.length; el.setSelectionRange(p, p);
    cs.expr = el.value;
  }
  function setExpr(s) { calcIn.value = s; cs.expr = s; calcIn.setSelectionRange(s.length, s.length); }
  function calcEval() {
    if (!cs.expr.trim()) return;
    const r = evaluate(cs.expr);
    if (!isFinite(r)) { const p = L.querySelector('.calc-prev'); p.classList.add('shake'); setTimeout(() => p.classList.remove('shake'), 400); return; }
    const e = cs.expr.trim();
    L.querySelector('.calc-last').textContent = e + ' =';
    cs.ans = tidy(r);
    hist = [{ e, r: calcText(r) }, ...hist.filter((h) => h.e !== e)].slice(0, 40);
    save('twb-calc-hist', hist); renderHist();
    setExpr(rawText(r).replace(/^-/, '−'));
    clearTimeout(workT); lastWork = ''; cs.expr = e; writeWork(true); cs.expr = calcIn.value; lastWork = cs.expr.trim();
  }
  function act(a) {
    const r = () => { const v = evaluate(cs.expr); return isFinite(v) ? v : (+cs.ans || 0); };
    switch (a) {
      case '@clear': setExpr(''); L.querySelector('.calc-last').textContent = ''; break;
      case '@back': {
        const el = calcIn, p = el.selectionStart, q = el.selectionEnd;
        if (p !== q) insert('');
        else if (p > 0) {
          // remove a whole word (sin, Ans, mod) at once
          const before = el.value.slice(0, p), m = before.match(/(?:asin\(|acos\(|atan\(|sinh\(|cosh\(|tanh\(|sin\(|cos\(|tan\(|log\(|ln\(|abs\(| mod |Ans|10\^\()$/);
          const n = m ? m[0].length : 1;
          el.value = before.slice(0, -n) + el.value.slice(p); el.setSelectionRange(p - n, p - n); cs.expr = el.value;
        }
        break;
      }
      case '@neg': {
        const s = cs.expr.trim();
        if (!s) setExpr('−');
        else if (/^−\(.*\)$/.test(s)) setExpr(s.slice(2, -1));
        else if (/^[\d.]+$/.test(s)) setExpr('−' + s);
        else if (/^−[\d.]+$/.test(s)) setExpr(s.slice(1));
        else setExpr('−(' + s + ')');
        break;
      }
      case '@inv': setExpr(cs.expr.trim() ? '1÷(' + cs.expr.trim() + ')' : '1÷'); break;
      case '@sq': case '@cube': { const s = cs.expr.trim() || 'Ans'; setExpr((/^[\d.]+$|^Ans$/.test(s) ? s : '(' + s + ')') + (a === '@sq' ? '^2' : '^3')); break; }
      case '@sqrt': setExpr('√(' + (cs.expr.trim() || 'Ans') + ')'); break;
      case '@half': setExpr('(' + (cs.expr.trim() || 'Ans') + ')÷2'); break;
      case '@dbl': setExpr('(' + (cs.expr.trim() || 'Ans') + ')×2'); break;
      case '@wrap': setExpr('(' + cs.expr.trim() + ')'); break;
      case '@round': { const v = r(); setExpr(String(Math.round(v * 100) / 100).replace(/^-/, '−')); break; }
      case '@pctof': setExpr((cs.expr.trim() || '0') + '%×'); break;
      case '@eval': calcEval(); break;
      case '@mc': cs.mem = 0; break;
      case '@mr': insert(rawText(cs.mem).replace(/^-/, '−')); break;
      case '@mp': cs.mem = tidy((+cs.mem || 0) + r()); break;
      case '@mm': cs.mem = tidy((+cs.mem || 0) - r()); break;
      default:
        if (a.startsWith('@pct:')) { setExpr('(' + (cs.expr.trim() || 'Ans') + ')×' + a.slice(5)); break; }
        insert(a);
    }
    renderCalc();
  }
  function mountCalc() {
    calcIn = L.querySelector('.calc-in');
    if (!['normal', 'adv'].includes(cs.mode)) cs.mode = 'normal';
    cs.expr = String(cs.expr || '');
    calcIn.value = cs.expr;
    renderCalc(); renderHist();
    const body = L.querySelector('.calc-body');
    // keep the caret in the sum while pressing keys
    body.addEventListener('mousedown', (e) => { if (e.target.closest('.ck, .calc-mem .chip')) e.preventDefault(); });
    body.addEventListener('click', (e) => {
      const k = e.target.closest('.ck, .calc-mem .chip'); if (!k) return;
      if (k.closest('.calc-hist, .calc-hclear')) return;
      k.classList.remove('hit'); void k.offsetWidth; k.classList.add('hit');
      if (document.activeElement !== calcIn) { calcIn.focus(); calcIn.setSelectionRange(calcIn.value.length, calcIn.value.length); }
      act(k.dataset.a);
    });
    calcIn.addEventListener('input', () => {
      // show nicer signs while typing; same length, so the caret stays put
      const p = calcIn.selectionStart, nice = calcIn.value.replace(/\*/g, '×').replace(/\//g, '÷').replace(/(^|[^eE])-/g, '$1−');
      if (nice !== calcIn.value) { calcIn.value = nice; calcIn.setSelectionRange(p, p); }
      cs.expr = calcIn.value; renderCalc();
    });
    calcIn.addEventListener('keydown', (e) => {
      // Esc and ←/→ belong to the sum here, not to the book (close / turn page)
      if (['Escape', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.stopPropagation();
      if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); act('@eval'); flashKey('@eval'); }
      else if (e.key === 'Escape') { e.preventDefault(); act('@clear'); flashKey('@clear'); }
      else if (e.key.length === 1) flashKey({ '*': '×', '/': '÷', '-': '−' }[e.key] || e.key);
    });
    function flashKey(a) {
      const k = [...L.querySelectorAll('.ck')].find((b) => b.dataset.a === a);
      if (k) { k.classList.remove('hit'); void k.offsetWidth; k.classList.add('hit'); }
    }
    L.querySelector('.calc-modes').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; cs.mode = b.dataset.m; renderCalc(); calcIn.focus(); };
    L.querySelector('.calc-angle').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; cs.deg = b.dataset.d === '1'; renderCalc(); calcIn.focus(); };
    const prev = L.querySelector('.calc-prev');
    prev.onclick = () => { const v = evaluate(cs.expr); if (isFinite(v)) copyFrom(prev, rawText(v)); };
    R.querySelector('.calc-wreplay').onclick = () => { lastWork = ''; writeWork(true); };
    lastWork = ''; writeWork(true);
    L.querySelector('.calc-hist').addEventListener('click', (e) => {
      const li = e.target.closest('li[data-i]'); if (!li) return;
      if (e.target.classList.contains('del')) { hist.splice(+li.dataset.i, 1); save('twb-calc-hist', hist); return renderHist(); }
      setExpr(hist[+li.dataset.i].e); renderCalc(); calcIn.focus();
    });
    L.querySelector('.calc-hclear').onclick = () => { hist = []; save('twb-calc-hist', hist); renderHist(); };
    L.querySelector('.calc-bases').addEventListener('click', (e) => {
      const row = e.target.closest('.calc-base'); if (row) copyFrom(row, row.querySelector('.cu-val').textContent.replace(/[ ,]/g, '').replace('−', '-'));
    });
  }

  /* =====================================================
     DOWNLOAD TIME
     ===================================================== */
  const SZ_UNITS = [['KB', 1], ['MB', 2], ['GB', 3], ['TB', 4]];
  const SP_UNITS = [['kbps', 1e3, 'b'], ['Mbps', 1e6, 'b'], ['Gbps', 1e9, 'b'], ['KB/s', 1, 'B'], ['MB/s', 2, 'B'], ['GB/s', 3, 'B']];
  const DL_SIZES = THINGS;
  const DL_SPEEDS = [1, 10, 25, 50, 100, 250, 500, 1000, 2500, 10000];
  let dl = load('twb-dl', { size: '100', sunit: 'GB', have: '', speed: '100', punit: 'Mbps', eff: 90, win: true });
  const base = () => (dl.win ? 1024 : 1000);
  const sizeBytes = (v, u) => v * base() ** (SZ_UNITS.find((x) => x[0] === u) || SZ_UNITS[2])[1];
  function speedBps(v, u) {           // bytes per second
    const s = SP_UNITS.find((x) => x[0] === u) || SP_UNITS[1];
    return s[2] === 'b' ? v * s[1] / 8 : v * base() ** s[1];
  }
  function bytesText(b) {
    if (!isFinite(b)) return '—';
    const k = base(); let i = 0; const lab = ['bytes', 'KB', 'MB', 'GB', 'TB', 'PB'];
    while (b >= k && i < lab.length - 1) { b /= k; i++; }
    return `${b.toLocaleString('en-GB', { maximumFractionDigits: b < 10 ? 2 : b < 100 ? 1 : 0 })} ${lab[i]}`;
  }
  function dur(s, long) {
    if (!isFinite(s) || s < 0) return '—';
    if (s < 1) return 'under a second';
    s = Math.round(s);
    const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    const parts = [[d, long ? (d === 1 ? ' day' : ' days') : ' d'], [h, ' h'], [m, ' min'], [sec, ' s']].filter((p) => p[0] > 0);
    if (d >= 365) return `${(s / 31557600).toLocaleString('en-GB', { maximumFractionDigits: 1 })} years`;
    return parts.slice(0, 3).map((p) => p[0] + p[1]).join(' ');
  }
  function finishAt(sec) {
    if (!isFinite(sec) || sec > 86400 * 60) return '';
    const t = new Date(Date.now() + sec * 1000), now = new Date();
    const clock = t.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const days = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
    if (days === 0) return `Done at ${clock} today`;
    if (days === 1) return `Done at ${clock} tomorrow`;
    return `Done ${t.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })} at ${clock}`;
  }

  function leftDl() {
    const opt = (list, sel) => list.map((u) => `<option value="${u[0]}" ${u[0] === sel ? 'selected' : ''}>${u[0]}</option>`).join('');
    return `
      <section class="pane cv-main only-dl">
        <div class="pane-head"><h3>Download time</h3><span class="dl-sub"></span></div>
        <div class="pane-body dl-body">
          <div class="dt-quick dl-quick">${DL_SIZES.map((q, i) => `<button class="chip dl-q" data-i="${i}" title="${q[1]} ${q[2]}">${esc(q[0])}</button>`).join('')}</div>
          <div class="cv-box">
            <label>File size</label>
            <div class="cv-row"><input class="cv-in dl-size" inputmode="decimal" spellcheck="false" autocomplete="off"><select class="dl-sunit">${opt(SZ_UNITS, dl.sunit)}</select></div>
            <label>Download speed</label>
            <div class="cv-row"><input class="cv-in dl-speed" inputmode="decimal" spellcheck="false" autocomplete="off">
              <select class="dl-punit"><optgroup label="Internet plan (bits)">${opt(SP_UNITS.filter((u) => u[2] === 'b'), dl.punit)}</optgroup>
                <optgroup label="Download window (bytes)">${opt(SP_UNITS.filter((u) => u[2] === 'B'), dl.punit)}</optgroup></select></div>
            <div class="dl-more">
              <label>Already downloaded<span class="dl-have-box"><input class="dl-have" inputmode="decimal" spellcheck="false" autocomplete="off" placeholder="0"><span class="dl-have-u"></span></span></label>
              <label>Real speed <span class="ocr-v dl-eff-v"></span><input class="dl-eff" type="range" min="50" max="100" step="5"></label>
            </div>
          </div>
          <div class="dl-result">
            <small>It will take about</small>
            <b class="dl-time" title="Click to copy">—</b>
            <span class="dl-done"></span>
            <div class="dl-bar" hidden><i></i><span></span></div>
            <span class="dl-ideal"></span>
          </div>
        </div>
      </section>`;
  }
  function rightDl() {
    return `
      <div class="panes only-dl" data-split="dl">
        <section class="pane">
          <div class="pane-head"><h3>At other speeds</h3><span class="dl-all-sub"></span></div>
          <div class="pane-body"><div class="dl-speeds"></div></div>
        </section>
        <div class="splitter"><svg><use href="#divider"/></svg></div>
        <section class="pane">
          <div class="pane-head"><h3>At your speed you get</h3></div>
          <div class="pane-body"><div class="dl-per"></div>
            <div class="tg-row dl-winrow"><span title="Turn off for sizes printed on drive boxes (1 GB = 1000 MB)"><b>Sizes as Windows counts them</b><small>1 GB = 1024 MB, like Explorer and Steam</small></span>${sw('dl-win', dl.win)}</div>
            <p class="tool-note">Internet plans are sold in Mbps (bits). Download windows show MB/s (bytes): 100 Mbps ≈ 12 MB/s. “Real speed” allows for Wi-Fi, busy servers and other traffic. 90 % is typical on a cable.</p></div>
        </section>
      </div>`;
  }
  function renderDl() {
    if (!L || !L.querySelector('.dl-time')) return;
    const size = num(dl.size), have = dl.have.trim() ? num(dl.have) : 0, sp = num(dl.speed);
    const total = sizeBytes(size, dl.sunit), done = Math.min(sizeBytes(have || 0, dl.sunit), total);
    const left = Math.max(0, total - (isFinite(done) ? done : 0));
    const bps = speedBps(sp, dl.punit), eff = (+dl.eff || 100) / 100;
    const ok = isFinite(total) && total > 0 && isFinite(bps) && bps > 0;
    const sec = ok ? left / (bps * eff) : NaN, ideal = ok ? left / bps : NaN;
    L.querySelector('.dl-size').classList.toggle('bad', dl.size.trim() !== '' && !isFinite(size));
    L.querySelector('.dl-speed').classList.toggle('bad', dl.speed.trim() !== '' && !isFinite(sp));
    L.querySelector('.dl-have').classList.toggle('bad', dl.have.trim() !== '' && (!isFinite(have) || have > size));
    L.querySelector('.dl-have-u').textContent = dl.sunit;
    L.querySelector('.dl-eff').value = dl.eff;
    L.querySelector('.dl-eff-v').textContent = dl.eff + ' %';
    L.querySelector('.dl-time').textContent = ok ? (left === 0 ? 'Done' : dur(sec, true)) : '—';
    L.querySelector('.dl-done').textContent = ok && left > 0 ? finishAt(sec) : '';
    L.querySelector('.dl-ideal').textContent = ok && left > 0 ? (eff < 1 ? `${dur(ideal)} at full speed · ` : '') + `${bytesText(bps * eff)}/s` : '';
    L.querySelector('.dl-sub').textContent = ok ? `${bytesText(left)} to go` : '';
    const bar = L.querySelector('.dl-bar');
    bar.hidden = !(ok && done > 0);
    if (!bar.hidden) { const p = done / total * 100; bar.querySelector('i').style.width = p + '%'; bar.querySelector('span').textContent = `${p.toLocaleString('en-GB', { maximumFractionDigits: 1 })} % downloaded`; }
    L.querySelectorAll('.dl-q').forEach((b) => { const q = DL_SIZES[+b.dataset.i]; b.classList.toggle('on', q[1] === dl.size.trim() && q[2] === dl.sunit); });

    // right page: the same file at common speeds, your speed marked
    const mine = bps * 8 / 1e6;
    const list = [...new Set([...DL_SPEEDS, ...(isFinite(mine) && mine > 0 ? [+mine.toPrecision(6)] : [])])].sort((a, b) => a - b);
    const times = list.map((m) => (ok || isFinite(total) ? left / (m * 1e6 / 8 * eff) : NaN));
    const lo = Math.log10(Math.max(1, Math.min(...times.filter(isFinite)))), hi = Math.log10(Math.max(2, ...times.filter(isFinite)));
    R.querySelector('.dl-all-sub').textContent = isFinite(total) && total > 0 ? bytesText(left) : '';
    R.querySelector('.dl-speeds').innerHTML = isFinite(total) && total > 0 ? list.map((m, i) => {
      const t = times[i], w = isFinite(t) ? 8 + 92 * (Math.log10(Math.max(1, t)) - lo) / Math.max(0.0001, hi - lo) : 0;
      const name = m >= 1000 ? `${fmt(m / 1000, 4)} Gbps` : `${fmt(m, 4)} Mbps`;
      const isMine = isFinite(mine) && Math.abs(m - mine) < 1e-9 * Math.max(1, m);
      return `<div class="dl-sp ${isMine ? 'on' : ''}" data-m="${m}" title="Use ${esc(name)}">
        <span class="cu-name">${esc(name)}<small>${bytesText(m * 1e6 / 8)}/s${isMine ? ' · yours' : ''}</small></span>
        <span class="dl-sp-bar"><i style="width:${w}%"></i></span><span class="cu-val">${esc(dur(t))}</span></div>`;
    }).join('') : '<div class="note">Type a file size</div>';
    R.querySelector('.dl-per').innerHTML = isFinite(bps) && bps > 0 ? [['1 minute', 60], ['10 minutes', 600], ['1 hour', 3600], ['1 day', 86400]]
      .map(([n, s]) => `<div class="cv-unit"><span class="cu-name">${n}</span><span class="cu-val">${bytesText(bps * eff * s)}</span><span class="cu-id"></span></div>`).join('')
      : '<div class="note">Type your speed</div>';
    save('twb-dl', dl);
  }
  let dlTimer = null;
  function mountDl() {
    const q = (s) => L.querySelector(s);
    q('.dl-size').value = dl.size; q('.dl-speed').value = dl.speed; q('.dl-have').value = dl.have;
    const bind = (sel, key) => q(sel).addEventListener('input', (e) => { dl[key] = e.target.value; renderDl(); });
    bind('.dl-size', 'size'); bind('.dl-speed', 'speed'); bind('.dl-have', 'have');
    q('.dl-eff').addEventListener('input', (e) => { dl.eff = +e.target.value; renderDl(); });
    q('.dl-sunit').onchange = (e) => { dl.sunit = e.target.value; renderDl(); };
    q('.dl-punit').onchange = (e) => { dl.punit = e.target.value; renderDl(); };
    R.querySelector('.dl-win').onchange = (e) => { dl.win = e.target.checked; e.target.closest('.sw').classList.toggle('on', dl.win); renderDl(); };
    q('.dl-quick').onclick = (e) => {
      const b = e.target.closest('.dl-q'); if (!b) return;
      const s = DL_SIZES[+b.dataset.i]; dl.size = s[1]; dl.sunit = s[2]; dl.have = '';
      q('.dl-size').value = s[1]; q('.dl-sunit').value = s[2]; q('.dl-have').value = ''; renderDl();
    };
    const t = q('.dl-time'); t.onclick = () => copyFrom(t, t.textContent);
    R.querySelector('.dl-speeds').addEventListener('click', (e) => {
      const row = e.target.closest('.dl-sp'); if (!row) return;
      const m = +row.dataset.m;
      if (m >= 1000 && m % 100 === 0) { dl.speed = String(m / 1000); dl.punit = 'Gbps'; } else { dl.speed = String(m); dl.punit = 'Mbps'; }
      q('.dl-speed').value = dl.speed; q('.dl-punit').value = dl.punit; renderDl();
    });
    renderDl();
    // keep "Done at …" current while the page is open
    clearInterval(dlTimer);
    dlTimer = setInterval(() => { if (!L || !document.contains(L)) return clearInterval(dlTimer); if (L.querySelector('.conv[data-tool="dl"]')) renderDl(); }, 30000);
  }

  window.HandyCalc = {
    left: () => leftData() + leftCalc() + leftDl(),
    right: () => rightData() + rightCalc() + rightDl(),
    mount(left, right) {
      L = left; R = right;
      R.querySelectorAll('.panes[data-split="data"], .panes[data-split="calc"], .panes[data-split="dl"]').forEach((p) => window.HawkzySplit && window.HawkzySplit(p));
      mountData(); mountCalc(); mountDl();
      // ←/→ move the caret in these boxes instead of turning the page
      L.querySelectorAll('.dt-in, .dl-size, .dl-speed, .dl-have').forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation(); }));
    },
    // called by menu4 when a tab opens
    shown(t) { if (t === 'calc' && calcIn) setTimeout(() => { calcIn.focus(); calcIn.setSelectionRange(calcIn.value.length, calcIn.value.length); }, 60); },
    // exposed for the tests
    _eval: evaluate, _calcText: calcText, _dur: dur, _windowsShows: windowsShows
  };
})();
