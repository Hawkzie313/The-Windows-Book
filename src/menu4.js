/* =========================================================
   MENU FOUR — Handy Tools
   Units, data units, currency, calculator, download time, OCR, autoclicker, timer
   Each unit: [id, label, system, factor to base unit]
   system: 'm' = metric, 'i' = imperial / US customary
   ========================================================= */
(function () {
  const C = {
    length: { name: 'Length', icon: '↔', base: 'm', units: [
      ['mm', 'Millimetre', 'm', 0.001], ['cm', 'Centimetre', 'm', 0.01], ['m', 'Metre', 'm', 1], ['km', 'Kilometre', 'm', 1000],
      ['in', 'Inch', 'i', 0.0254], ['ft', 'Foot', 'i', 0.3048], ['yd', 'Yard', 'i', 0.9144], ['mi', 'Mile', 'i', 1609.344],
      ['nmi', 'Nautical mile', 'i', 1852]
    ], def: ['ft', 'm'] },
    area: { name: 'Area', icon: '▢', units: [
      ['mm²', 'Square millimetre', 'm', 1e-6], ['cm²', 'Square centimetre', 'm', 1e-4], ['m²', 'Square metre', 'm', 1],
      ['ha', 'Hectare', 'm', 1e4], ['km²', 'Square kilometre', 'm', 1e6],
      ['in²', 'Square inch', 'i', 0.00064516], ['ft²', 'Square foot', 'i', 0.09290304], ['yd²', 'Square yard', 'i', 0.83612736],
      ['acre', 'Acre', 'i', 4046.8564224], ['mi²', 'Square mile', 'i', 2589988.110336]
    ], def: ['ft²', 'm²'] },
    volume: { name: 'Volume', icon: '⚱', units: [
      ['ml', 'Millilitre', 'm', 0.001], ['cl', 'Centilitre', 'm', 0.01], ['dl', 'Decilitre', 'm', 0.1], ['L', 'Litre', 'm', 1],
      ['m³', 'Cubic metre', 'm', 1000],
      ['fl oz', 'Fluid ounce (US)', 'i', 0.0295735295625], ['pt', 'Pint (US)', 'i', 0.473176473], ['qt', 'Quart (US)', 'i', 0.946352946],
      ['gal', 'Gallon (US)', 'i', 3.785411784], ['fl oz UK', 'Fluid ounce (UK)', 'i', 0.0284130625], ['pt UK', 'Pint (UK)', 'i', 0.56826125],
      ['gal UK', 'Gallon (UK)', 'i', 4.54609], ['in³', 'Cubic inch', 'i', 0.016387064], ['ft³', 'Cubic foot', 'i', 28.316846592],
      ['yd³', 'Cubic yard', 'i', 764.554857984]
    ], def: ['gal', 'L'] },
    cooking: { name: 'Cooking', icon: '♨\uFE0E', units: [
      ['ml', 'Millilitre', 'm', 0.001], ['dl', 'Decilitre', 'm', 0.1], ['L', 'Litre', 'm', 1],
      ['cup m', 'Cup (metric, 250 ml)', 'm', 0.25], ['tsp', 'Teaspoon (US)', 'i', 0.00492892159375],
      ['tbsp', 'Tablespoon (US)', 'i', 0.01478676478125], ['fl oz', 'Fluid ounce (US)', 'i', 0.0295735295625],
      ['cup', 'Cup (US)', 'i', 0.2365882365], ['pt', 'Pint (US)', 'i', 0.473176473], ['qt', 'Quart (US)', 'i', 0.946352946]
    ], def: ['cup', 'dl'] },
    weight: { name: 'Weight', icon: '⚖', units: [
      ['mg', 'Milligram', 'm', 1e-6], ['g', 'Gram', 'm', 0.001], ['kg', 'Kilogram', 'm', 1], ['t', 'Tonne', 'm', 1000],
      ['gr', 'Grain', 'i', 0.00006479891], ['oz', 'Ounce', 'i', 0.028349523125], ['lb', 'Pound', 'i', 0.45359237],
      ['st', 'Stone', 'i', 6.35029318], ['ton US', 'Short ton (US)', 'i', 907.18474], ['ton UK', 'Long ton (UK)', 'i', 1016.0469088]
    ], def: ['lb', 'kg'] },
    temp: { name: 'Temperature', icon: '℃', units: [
      ['°C', 'Celsius', 'm', null], ['K', 'Kelvin', 'm', null], ['°F', 'Fahrenheit', 'i', null]
    ], def: ['°F', '°C'],
      toBase: { '°C': (v) => v, 'K': (v) => v - 273.15, '°F': (v) => (v - 32) * 5 / 9 },
      fromBase: { '°C': (v) => v, 'K': (v) => v + 273.15, '°F': (v) => v * 9 / 5 + 32 } },
    speed: { name: 'Speed', icon: '➤', units: [
      ['m/s', 'Metres per second', 'm', 1], ['km/h', 'Kilometres per hour', 'm', 1 / 3.6],
      ['mph', 'Miles per hour', 'i', 0.44704], ['ft/s', 'Feet per second', 'i', 0.3048], ['kn', 'Knot', 'i', 1852 / 3600]
    ], def: ['mph', 'km/h'] },
    pressure: { name: 'Pressure', icon: '◎', units: [
      ['Pa', 'Pascal', 'm', 1], ['hPa', 'Hectopascal / mbar', 'm', 100], ['kPa', 'Kilopascal', 'm', 1000], ['bar', 'Bar', 'm', 1e5],
      ['atm', 'Atmosphere', 'm', 101325], ['mmHg', 'Millimetre of mercury', 'm', 133.322387415],
      ['psi', 'Pound per sq. inch', 'i', 6894.757293168], ['inHg', 'Inch of mercury', 'i', 3386.389]
    ], def: ['psi', 'bar'] },
    energy: { name: 'Energy', icon: 'ϟ', units: [
      ['J', 'Joule', 'm', 1], ['kJ', 'Kilojoule', 'm', 1000], ['cal', 'Calorie', 'm', 4.184], ['kcal', 'Kilocalorie', 'm', 4184],
      ['Wh', 'Watt-hour', 'm', 3600], ['kWh', 'Kilowatt-hour', 'm', 3.6e6],
      ['BTU', 'British thermal unit', 'i', 1055.05585262], ['ft·lbf', 'Foot-pound', 'i', 1.3558179483314004],
      ['therm', 'Therm (US)', 'i', 105480400]
    ], def: ['BTU', 'kWh'] },
    power: { name: 'Power', icon: '⚙', units: [
      ['W', 'Watt', 'm', 1], ['kW', 'Kilowatt', 'm', 1000], ['PS', 'Metric horsepower', 'm', 735.49875],
      ['hp', 'Horsepower (mechanical)', 'i', 745.69987158227022], ['BTU/h', 'BTU per hour', 'i', 0.29307107017],
      ['ft·lbf/s', 'Foot-pound per second', 'i', 1.3558179483314004]
    ], def: ['hp', 'kW'] },
    torque: { name: 'Torque', icon: '↻', units: [
      ['N·m', 'Newton-metre', 'm', 1], ['kgf·m', 'Kilogram-force metre', 'm', 9.80665],
      ['lbf·ft', 'Pound-foot', 'i', 1.3558179483314004], ['lbf·in', 'Pound-inch', 'i', 0.1129848290276167]
    ], def: ['lbf·ft', 'N·m'] },
    fuel: { name: 'Fuel economy', icon: '⛽\uFE0E', units: [
      ['L/100km', 'Litres per 100 km', 'm', null], ['km/L', 'Kilometres per litre', 'm', null],
      ['mpg', 'Miles per gallon (US)', 'i', null], ['mpg UK', 'Miles per gallon (UK)', 'i', null]
    ], def: ['mpg', 'L/100km'],
      // base = km per litre
      toBase: { 'L/100km': (v) => 100 / v, 'km/L': (v) => v, 'mpg': (v) => v * 0.425143707, 'mpg UK': (v) => v * 0.354006189 },
      fromBase: { 'L/100km': (v) => 100 / v, 'km/L': (v) => v, 'mpg': (v) => v / 0.425143707, 'mpg UK': (v) => v / 0.354006189 } }
  };
  const ORDER = Object.keys(C);

  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let st = load('hawkzy-conv', { cat: 'length', from: 'ft', to: 'm', value: '1' });
  let recent = load('hawkzy-conv-recent', []);
  let L = null, R = null, saveTimer = null;

  /* ---------- maths ---------- */
  const unit = (cat, id) => C[cat].units.find((u) => u[0] === id);
  function convert(cat, v, from, to) {
    const c = C[cat];
    if (!isFinite(v)) return NaN;
    const base = c.toBase ? c.toBase[from](v) : v * unit(cat, from)[3];
    return c.fromBase ? c.fromBase[to](base) : base / unit(cat, to)[3];
  }
  // small, safe calculator for inputs like 6*12 or (3+4)/2 — no eval
  function calc(expr) {
    const t = expr.match(/\d*\.?\d+(?:e[+-]?\d+)?|[-+*/()]/gi);
    if (!t || t.join('') !== expr) return NaN;
    let i = 0;
    const peek = () => t[i], next = () => t[i++];
    const factor = () => {
      const k = next();
      if (k === '-') return -factor();
      if (k === '+') return factor();
      if (k === '(') { const v = sum(); if (next() !== ')') throw 0; return v; }
      const n = parseFloat(k); if (!isFinite(n)) throw 0; return n;
    };
    const prod = () => { let v = factor(); while (peek() === '*' || peek() === '/') v = next() === '*' ? v * factor() : v / factor(); return v; };
    const sum = () => { let v = prod(); while (peek() === '+' || peek() === '-') v = next() === '+' ? v + prod() : v - prod(); return v; };
    try { const r = sum(); return i === t.length ? r : NaN; } catch { return NaN; }
  }
  function parse(s) {
    s = String(s).trim().replace(/\s/g, '').replace(/,/g, '.');
    if (!s || s.length > 60) return NaN;
    return calc(s);
  }
  function fmt(n) {
    if (!isFinite(n)) return '—';
    const a = Math.abs(n);
    if (a !== 0 && (a >= 1e12 || a < 1e-6)) return n.toExponential(4).replace('e', ' × 10^');
    return n.toLocaleString('en-GB', { maximumSignificantDigits: 8, maximumFractionDigits: 8 });
  }
  // extra friendly forms: 5′ 10.9″ and 12 lb 4.3 oz
  function extra(cat, id, v) {
    if (!isFinite(v) || v < 0) return '';
    if (cat === 'length' && id === 'ft' && v < 100000) {
      let f = Math.floor(v), i = Math.round((v - f) * 12 * 10) / 10;
      if (i >= 12) { f++; i = 0; }
      return `${f}′ ${i}″`;
    }
    if (cat === 'weight' && id === 'lb' && v < 100000) {
      let lb = Math.floor(v), oz = Math.round((v - lb) * 16 * 10) / 10;
      if (oz >= 16) { lb++; oz = 0; }
      return `${lb} lb ${oz} oz`;
    }
    if (cat === 'weight' && id === 'st' && v < 10000) {
      let s = Math.floor(v), lb = Math.round((v - s) * 14 * 10) / 10;
      if (lb >= 14) { s++; lb = 0; }
      return `${s} st ${lb} lb`;
    }
    return '';
  }

  // the screenshots tool (soft-snip.js) lives here
  const SNIP = () => (window.SoftTools || {}).snip;

  /* ---------- page HTML ---------- */
  function left() {
    return `
    <div class="planner conv" data-tool="units">
      <div class="pl-head"><span class="chap-num">Chapter IV</span><h2 class="chap-title small">Handy Tools</h2></div>
      <div class="tool-tabs">
        <button class="tool-tab" data-t="units"><span>⇄</span> Units</button>
        <button class="tool-tab" data-t="data"><span>▤</span> Data</button>
        <button class="tool-tab" data-t="cur"><span>¤</span> Currency</button>
        <button class="tool-tab" data-t="calc"><span>±</span> Calculator</button>
        <button class="tool-tab" data-t="dl"><span>⇣</span> Download time</button>
        <button class="tool-tab" data-t="ocr"><span>文</span> OCR translator</button>
        <button class="tool-tab" data-t="clk"><span>⊙</span> Autoclicker</button>
        <button class="tool-tab" data-t="timer"><span>⧗</span> Timer</button>
        <button class="tool-tab" data-t="snip"><span>⛶</span> Screenshots</button>
      </div>
      <section class="pane cv-main only-units">
        <div class="pane-head"><h3>Imperial ⇄ Metric</h3><span class="cv-catname"></span></div>
        <div class="pane-body">
          <div class="cats">${ORDER.map((k, i) => `<button class="cat" data-c="${k}" title="${C[k].name}" style="--uh:${(i * 29 + 170) % 360}"><span>${C[k].icon}</span><small>${C[k].name}</small></button>`).join('')}</div>
          <div class="tl-hero un-hero">
            <div class="tl-dial un-dial" title="How many of the new unit make one of the old">
              <svg viewBox="0 0 120 120"><circle class="tl-r0" cx="60" cy="60" r="50"/><path class="tl-arc" d="M16.7 85A50 50 0 1 1 103.3 85" pathLength="100"/><g class="tl-ticks">${Array.from({ length: 25 }, (_, i) => `<line x1="60" y1="9" x2="60" y2="${i % 6 ? 14 : 18}" transform="rotate(${-120 + i * 10} 60 60)"/>`).join('')}</g>
                <g class="un-needle"><path d="M60 60L57.5 56L60 22L62.5 56Z"/><circle cx="60" cy="60" r="5"/></g></svg>
              <span class="un-ico"></span><span class="un-x"></span>
            </div>
            <div class="tl-side"><small class="tl-k un-from"></small><b class="tl-big un-to"></b><small class="tl-sub un-names"></small></div>
          </div>
          <div class="cv-box">
            <label>From</label>
            <div class="cv-row">
              <input class="cv-in" inputmode="decimal" spellcheck="false" autocomplete="off">
              <select class="cv-from"></select>
            </div>
            <button class="cv-swap" title="Swap units">⇅</button>
            <label>To</label>
            <div class="cv-row">
              <div class="cv-out" title="Click to copy"></div>
              <select class="cv-to"></select>
            </div>
            <div class="cv-extra"></div>
            <svg class="page-div"><use href="#divider"/></svg>
            <div class="cv-formula"></div>
          </div>
        </div>
      </section>
      <section class="pane cv-main only-cur">
        <div class="pane-head"><h3>Currency</h3><span class="cur-date"></span></div>
        <div class="pane-body">
          <div class="cur-quick"></div>
          <div class="tl-hero cur-hero">
            <div class="cur-coins"><span class="cur-coin c1"><b></b><small></small></span><span class="cur-coin c2"><b></b><small></small></span></div>
            <div class="tl-side"><small class="tl-k cur-hfrom"></small><b class="tl-big cur-hto"></b><small class="tl-sub cur-hrate"></small></div>
          </div>
          <div class="cv-box">
            <label>Amount</label>
            <div class="cv-row">
              <input class="cv-in cur-in" inputmode="decimal" spellcheck="false" autocomplete="off">
              <select class="cur-from"></select>
            </div>
            <button class="cv-swap cur-swap" title="Swap currencies">⇅</button>
            <label>Converted</label>
            <div class="cv-row">
              <div class="cv-out cur-out" title="Click to copy"></div>
              <select class="cur-to"></select>
            </div>
            <svg class="page-div"><use href="#divider"/></svg>
            <div class="cv-formula cur-rate"></div>
            <div class="cur-foot"><span class="cur-src"></span><button class="chip cur-refresh">Refresh</button></div>
          </div>
        </div>
      </section>
      ${window.HandyCalc ? window.HandyCalc.left() : ''}
      ${window.HandyExtra ? window.HandyExtra.left() : ''}
      ${window.HandyTimer ? window.HandyTimer.left() : ''}
      ${SNIP() ? SNIP().left() : ''}
    </div>`;
  }

  function right() {
    return `
    <div class="planner conv" data-tool="units">
      <div class="panes only-conv" data-split="conv">
        <section class="pane">
          <div class="pane-head only-units"><h3>Every unit</h3><span class="cv-all-sub"></span></div>
          <div class="pane-body only-units"><div class="cv-all"></div></div>
          <div class="pane-head only-cur"><h3>Other currencies</h3><span class="cur-all-sub"></span></div>
          <div class="only-cur cur-filter-row"><input class="cur-filter" placeholder="Search currency…"></div>
          <div class="pane-body only-cur"><div class="cur-all"></div></div>
        </section>
        <div class="splitter"><svg><use href="#divider"/></svg></div>
        <section class="pane">
          <div class="pane-head"><h3>Recent</h3><button class="chip cv-clear">Clear</button></div>
          <div class="pane-body"><ul class="list cv-recent"></ul></div>
        </section>
      </div>
      ${window.HandyCalc ? window.HandyCalc.right() : ''}
      ${window.HandyExtra ? window.HandyExtra.right() : ''}
      ${window.HandyTimer ? window.HandyTimer.right() : ''}
      ${SNIP() ? SNIP().right() : ''}
    </div>`;
  }

  /* ---------- rendering ---------- */
  function fillSelects() {
    const c = C[st.cat];
    const opts = (sel) => ['m', 'i'].map((sys) => `<optgroup label="${sys === 'm' ? 'Metric' : 'Imperial / US'}">` +
      c.units.filter((u) => u[2] === sys).map((u) => `<option value="${esc(u[0])}" ${u[0] === sel ? 'selected' : ''}>${esc(u[1])} (${esc(u[0])})</option>`).join('') + '</optgroup>').join('');
    L.querySelector('.cv-from').innerHTML = opts(st.from);
    L.querySelector('.cv-to').innerHTML = opts(st.to);
    L.querySelectorAll('.cat').forEach((b) => b.classList.toggle('on', b.dataset.c === st.cat));
    L.querySelector('.cv-catname').textContent = c.name;
  }

  function update(remember = true) {
    const v = parse(st.value);
    const out = convert(st.cat, v, st.from, st.to);
    const outEl = L.querySelector('.cv-out');
    outEl.textContent = fmt(out);
    outEl.classList.toggle('bad', !isFinite(out));
    L.querySelector('.cv-in').classList.toggle('bad', st.value.trim() !== '' && !isFinite(v));
    const ex = extra(st.cat, st.to, out) || extra(st.cat, st.from, v);
    L.querySelector('.cv-extra').textContent = ex ? '= ' + ex : '';

    // formula line: 1 from = x to
    const one = convert(st.cat, 1, st.from, st.to);
    const f = C[st.cat].toBase ? (st.cat === 'temp' ? tempFormula() : `1 ${st.from} = ${fmt(one)} ${st.to}`) : `1 ${st.from} = ${fmt(one)} ${st.to}   ·   1 ${st.to} = ${fmt(1 / one)} ${st.from}`;
    L.querySelector('.cv-formula').textContent = f;
    // the dial: how many of the new unit make one of the old (a needle from ×0.000001 to ×1,000,000)
    const uName = (id) => (C[st.cat].units.find((u) => u[0] === id) || [])[1] || id;
    L.querySelector('.un-ico').textContent = C[st.cat].icon;
    L.querySelector('.un-from').textContent = isFinite(v) ? `${fmt(v)} ${st.from} =` : '';
    L.querySelector('.un-to').innerHTML = isFinite(out) ? `${esc(fmt(out))} <i>${esc(st.to)}</i>` : '—';
    L.querySelector('.un-names').textContent = `${uName(st.from)} → ${uName(st.to)}`;
    const lg = st.cat === 'temp' ? 0 : Math.max(-6, Math.min(6, Math.log10(Math.abs(one) || 1)));
    L.querySelector('.un-needle').style.transform = `rotate(${lg * 20}deg)`;
    L.querySelector('.un-x').textContent = st.cat === 'temp' ? '' : `×${fmt(one)}`;
    const catOn = L.querySelector('.cat.on'); L.querySelector('.cv-main.only-units').style.setProperty('--uh', catOn ? catOn.style.getPropertyValue('--uh') : 190);

    // every unit list
    const c = C[st.cat];
    R.querySelector('.cv-all-sub').textContent = isFinite(v) ? `${fmt(v)} ${st.from}` : '';
    R.querySelector('.cv-all').innerHTML = ['m', 'i'].map((sys) => `<div class="sub-h">${sys === 'm' ? 'Metric' : 'Imperial / US'}</div>` +
      c.units.filter((u) => u[2] === sys).map((u) => {
        const r = convert(st.cat, v, st.from, u[0]);
        const e = extra(st.cat, u[0], r);
        return `<div class="cv-unit ${u[0] === st.to ? 'on' : ''} ${u[0] === st.from ? 'src' : ''}" data-u="${esc(u[0])}" title="Show as ${esc(u[1])}">
          <span class="cu-name">${esc(u[1])}</span>
          <span class="cu-val">${fmt(r)}${e ? `<small>${e}</small>` : ''}</span>
          <span class="cu-id">${esc(u[0])}</span></div>`;
      }).join('')).join('');

    save('hawkzy-conv', st);
    if (remember) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => addRecent(v, out), 1400);
    }
  }

  function tempFormula() {
    const m = { '°C>°F': '°F = °C × 9/5 + 32', '°F>°C': '°C = (°F − 32) × 5/9', '°C>K': 'K = °C + 273.15', 'K>°C': '°C = K − 273.15',
      '°F>K': 'K = (°F − 32) × 5/9 + 273.15', 'K>°F': '°F = (K − 273.15) × 9/5 + 32' };
    return m[st.from + '>' + st.to] || 'Same unit';
  }

  function addRecent(v, out) {
    if (!isFinite(v) || !isFinite(out) || st.from === st.to) return;
    const item = { cat: st.cat, from: st.from, to: st.to, value: st.value, text: `${fmt(v)} ${st.from} = ${fmt(out)} ${st.to}` };
    recent = [item, ...recent.filter((r) => r.text !== item.text)].slice(0, 20);
    save('hawkzy-conv-recent', recent); renderRecent();
  }
  function renderRecent() {
    const ul = R && R.querySelector('.cv-recent');
    if (!ul) return;                      // page already turned away
    ul.innerHTML = recent.length ? recent.map((r, i) => `
      <li data-i="${i}"><span class="badge">${esc(r.cat === 'currency' ? 'Currency' : C[r.cat] ? C[r.cat].name : '')}</span><span class="txt">${esc(r.text)}</span><button class="del" title="Remove">×</button></li>`).join('')
      : '<li class="empty">Your conversions show up here</li>';
  }

  /* ---------- currency ---------- */
  const QUICK = ['NOK', 'USD', 'EUR', 'GBP', 'SEK', 'DKK'];
  let cur = load('hawkzy-cur', { from: 'USD', to: 'NOK', value: '100', tool: 'units' });
  let pinned = load('hawkzy-cur-pins', ['NOK', 'USD', 'EUR', 'GBP', 'SEK', 'DKK', 'CHF', 'JPY']);
  let rates = null, ratesInfo = null, ratesLoading = false, ratesErr = '', curTimer = null, curFilter = '';
  let names; try { names = new Intl.DisplayNames(['en'], { type: 'currency' }); } catch { names = null; }
  const cname = (c) => { try { return names ? names.of(c) : c; } catch { return c; } };
  const money = (n) => !isFinite(n) ? '—' : n.toLocaleString('en-GB', { minimumFractionDigits: Math.abs(n) >= 1 ? 2 : 0, maximumFractionDigits: Math.abs(n) >= 1 ? 2 : 6, maximumSignificantDigits: Math.abs(n) < 1 && n !== 0 ? 4 : undefined });
  const fx = (amt, from, to) => (rates && rates[from] && rates[to]) ? amt / rates[from] * rates[to] : NaN;

  async function loadRates(force) {
    if (ratesLoading) return;
    ratesLoading = true; ratesErr = ''; renderCur();
    try {
      if (window.hawkzy && window.hawkzy.rates) ratesInfo = await window.hawkzy.rates(force);
      else {
        const j = await (await fetch('https://open.er-api.com/v6/latest/EUR')).json();
        ratesInfo = { rates: j.rates, date: j.time_last_update_unix * 1000, source: 'ExchangeRate-API', url: 'https://www.exchangerate-api.com' };
      }
      rates = ratesInfo.rates;
    } catch { ratesErr = 'Could not load exchange rates — check your internet.'; }
    ratesLoading = false;
    fillCurSelects(); renderCur();
  }

  function fillCurSelects() {
    if (!L || !L.querySelector('.cur-from')) return;
    const codes = rates ? Object.keys(rates).sort() : [cur.from, cur.to];
    const top = QUICK.filter((c) => codes.includes(c));
    const opt = (sel) => `<optgroup label="Common">${top.map((c) => `<option value="${c}" ${c === sel ? 'selected' : ''}>${c} · ${esc(cname(c))}</option>`).join('')}</optgroup>` +
      `<optgroup label="All currencies">${codes.map((c) => `<option value="${c}" ${c === sel && !top.includes(c) ? 'selected' : ''}>${c} · ${esc(cname(c))}</option>`).join('')}</optgroup>`;
    L.querySelector('.cur-from').innerHTML = opt(cur.from);
    L.querySelector('.cur-to').innerHTML = opt(cur.to);
    L.querySelector('.cur-quick').innerHTML = QUICK.map((c) => `<button class="chip qk" data-c="${c}" title="${esc(cname(c))}">${c}</button>`).join('');
  }

  function renderCur(remember) {
    if (!L || !L.querySelector('.cur-out') || !R.querySelector('.cur-all')) return;
    const amt = parse(cur.value), out = fx(amt, cur.from, cur.to);
    const outEl = L.querySelector('.cur-out');
    outEl.textContent = rates ? `${money(out)} ${cur.to}` : (ratesLoading ? 'Loading rates…' : '—');
    outEl.classList.toggle('bad', !isFinite(out));
    L.querySelector('.cur-in').classList.toggle('bad', cur.value.trim() !== '' && !isFinite(amt));
    L.querySelectorAll('.qk').forEach((b) => b.classList.toggle('on', b.dataset.c === cur.to));
    const r = fx(1, cur.from, cur.to);
    // the two coins: each currency's own sign, and the amount in big letters beside them
    const sym = (c) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency').value; } catch { return c; } };
    [[cur.from, '.c1'], [cur.to, '.c2']].forEach(([c, k]) => { const el = L.querySelector('.cur-coin' + k); if (el.dataset.c !== c) { el.dataset.c = c; el.querySelector('b').textContent = sym(c); el.querySelector('small').textContent = c; el.classList.remove('flip'); void el.offsetWidth; el.classList.add('flip'); } });
    L.querySelector('.cur-hfrom').textContent = isFinite(amt) ? `${money(amt)} ${cname(cur.from)} =` : '';
    L.querySelector('.cur-hto').innerHTML = rates && isFinite(out) ? `${esc(money(out))} <i>${esc(cur.to)}</i>` : (ratesLoading ? 'Loading…' : '—');
    L.querySelector('.cur-hrate').textContent = rates ? `1 ${cur.from} = ${money(r)} ${cur.to}` : '';
    L.querySelector('.cur-rate').textContent = rates ? `1 ${cur.from} = ${money(r)} ${cur.to}   ·   1 ${cur.to} = ${money(1 / r)} ${cur.from}` : (ratesErr || '');
    const d = ratesInfo && ratesInfo.date ? new Date(ratesInfo.date) : null;
    L.querySelector('.cur-date').textContent = d ? 'Rates of ' + d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    L.querySelector('.cur-src').innerHTML = ratesInfo ? `Rates by <a href="${esc(ratesInfo.url)}" target="_blank">${esc(ratesInfo.source)}</a>${ratesInfo.offline ? ' · offline copy' : ''}` : (ratesErr ? esc(ratesErr) : 'Loading…');
    L.querySelector('.cur-refresh').classList.toggle('spin', ratesLoading);

    // right page list: pinned first, then the rest
    R.querySelector('.cur-all-sub').textContent = isFinite(amt) ? `${money(amt)} ${cur.from}` : '';
    const q = curFilter.toLowerCase();
    const codes = rates ? Object.keys(rates).filter((c) => c !== cur.from) : [];
    const match = (c) => !q || c.toLowerCase().includes(q) || cname(c).toLowerCase().includes(q);
    const row = (c) => `<div class="cv-unit cur-row ${c === cur.to ? 'on' : ''}" data-c="${c}">
        <span class="cu-name"><button class="pin ${pinned.includes(c) ? 'on' : ''}" title="Pin to top">★</button>${esc(cname(c))}</span>
        <span class="cu-val">${money(fx(amt, cur.from, c))}</span><span class="cu-id">${c}</span></div>`;
    const pins = codes.filter((c) => pinned.includes(c) && match(c));
    const rest = codes.filter((c) => !pinned.includes(c) && match(c)).sort();
    R.querySelector('.cur-all').innerHTML = !rates ? `<div class="note">${ratesLoading ? 'Loading rates…' : esc(ratesErr)}</div>` :
      (pins.length ? '<div class="sub-h">Pinned</div>' + pins.map(row).join('') : '') +
      (rest.length ? '<div class="sub-h">All currencies</div>' + rest.map(row).join('') : '');

    save('hawkzy-cur', cur);
    if (remember) {
      clearTimeout(curTimer);
      curTimer = setTimeout(() => {
        if (!isFinite(out) || cur.from === cur.to) return;
        const item = { cat: 'currency', from: cur.from, to: cur.to, value: cur.value, text: `${money(amt)} ${cur.from} = ${money(out)} ${cur.to}` };
        recent = [item, ...recent.filter((x) => x.text !== item.text)].slice(0, 20);
        save('hawkzy-conv-recent', recent); renderRecent();
      }, 1400);
    }
  }

  function setTool(t) {
    if (!['units', 'data', 'cur', 'calc', 'dl', 'ocr', 'clk', 'timer', 'snip'].includes(t)) t = 'units';
    cur.tool = t; save('hawkzy-cur', cur);
    [L, R].forEach((p) => p.querySelector('.conv').dataset.tool = t);
    L.querySelectorAll('.tool-tab').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    window.HandyCalc && window.HandyCalc.shown(t);
    window.HandyTimer && window.HandyTimer.shown(t);
    if (t === 'snip' && SNIP()) SNIP().shown(true);
    if (t === 'cur' && (!rates || Date.now() - (ratesInfo.fetched || 0) > 3 * 3600 * 1000)) loadRates(false);
  }

  /* ---------- mount ---------- */
  function mount(left, right) {
    L = left; R = right;
    window.HawkzySplit && window.HawkzySplit(R.querySelector('.panes'));
    if (!C[st.cat]) st = { cat: 'length', from: 'ft', to: 'm', value: '1' };
    const inp = L.querySelector('.cv-in');
    inp.value = st.value;
    fillSelects(); update(false); renderRecent();

    inp.addEventListener('input', () => { st.value = inp.value; update(); });
    L.querySelector('.cv-from').onchange = (e) => { st.from = e.target.value; update(); };
    L.querySelector('.cv-to').onchange = (e) => { st.to = e.target.value; update(); };
    L.querySelector('.cv-swap').onclick = () => {
      const out = convert(st.cat, parse(st.value), st.from, st.to);
      [st.from, st.to] = [st.to, st.from];
      if (isFinite(out)) { st.value = String(+out.toPrecision(10)); inp.value = st.value; }
      fillSelects(); update();
    };
    L.querySelectorAll('.cat').forEach((b) => b.onclick = () => {
      if (b.dataset.c === st.cat) return;
      st.cat = b.dataset.c; [st.from, st.to] = C[st.cat].def;
      fillSelects(); update(false); inp.focus(); inp.select();
    });
    const outEl = L.querySelector('.cv-out');
    outEl.onclick = () => {
      const t = outEl.textContent; if (t === '—') return;
      navigator.clipboard && navigator.clipboard.writeText(t.replace(/,/g, '')).then(() => {
        outEl.classList.add('copied'); setTimeout(() => outEl.classList.remove('copied'), 900);
      }).catch(() => {});
    };
    R.querySelector('.cv-all').addEventListener('click', (e) => {
      const row = e.target.closest('.cv-unit'); if (!row || row.dataset.u === st.from) return;
      st.to = row.dataset.u; fillSelects(); update();
    });
    R.querySelector('.cv-recent').addEventListener('click', (e) => {
      const li = e.target.closest('li[data-i]'); if (!li) return;
      const r = recent[+li.dataset.i];
      if (e.target.classList.contains('del')) { recent.splice(+li.dataset.i, 1); save('hawkzy-conv-recent', recent); return renderRecent(); }
      if (r.cat === 'currency') {
        cur.from = r.from; cur.to = r.to; cur.value = r.value; L.querySelector('.cur-in').value = r.value;
        setTool('cur'); fillCurSelects(); renderCur(false); return;
      }
      st = { cat: r.cat, from: r.from, to: r.to, value: r.value }; inp.value = r.value; fillSelects(); update(false); setTool('units');
    });
    R.querySelector('.cv-clear').onclick = () => { recent = []; save('hawkzy-conv-recent', recent); renderRecent(); };

    // tools
    L.querySelectorAll('.tool-tab').forEach((b) => b.onclick = () => setTool(b.dataset.t));
    // currency
    const cin = L.querySelector('.cur-in');
    cin.value = cur.value;
    cin.addEventListener('input', () => { cur.value = cin.value; renderCur(true); });
    L.querySelector('.cur-from').onchange = (e) => { cur.from = e.target.value; fillCurSelects(); renderCur(true); };
    L.querySelector('.cur-to').onchange = (e) => { cur.to = e.target.value; fillCurSelects(); renderCur(true); };
    L.querySelector('.cur-swap').onclick = () => { [cur.from, cur.to] = [cur.to, cur.from]; fillCurSelects(); renderCur(true); };
    L.querySelector('.cur-quick').addEventListener('click', (e) => {
      const b = e.target.closest('.qk'); if (!b) return;
      if (b.dataset.c === cur.from) [cur.from, cur.to] = [cur.to, cur.from]; else cur.to = b.dataset.c;
      fillCurSelects(); renderCur(true);
    });
    L.querySelector('.cur-refresh').onclick = () => loadRates(true);
    const cout = L.querySelector('.cur-out');
    cout.onclick = () => {
      const v = fx(parse(cur.value), cur.from, cur.to); if (!isFinite(v)) return;
      navigator.clipboard && navigator.clipboard.writeText(v.toFixed(2)).then(() => {
        cout.classList.add('copied'); setTimeout(() => cout.classList.remove('copied'), 900);
      }).catch(() => {});
    };
    R.querySelector('.cur-filter').value = curFilter;
    R.querySelector('.cur-filter').addEventListener('input', (e) => { curFilter = e.target.value; renderCur(false); });
    R.querySelector('.cur-all').addEventListener('click', (e) => {
      const rowEl = e.target.closest('.cur-row'); if (!rowEl) return;
      const c = rowEl.dataset.c;
      if (e.target.classList.contains('pin')) {
        pinned = pinned.includes(c) ? pinned.filter((x) => x !== c) : [...pinned, c];
        save('hawkzy-cur-pins', pinned);
      } else cur.to = c;
      fillCurSelects(); renderCur(!e.target.classList.contains('pin'));
    });
    // right-click a currency: pin it to the top, or unpin it
    R.querySelector('.cur-all').addEventListener('contextmenu', (e) => {
      const rowEl = e.target.closest('.cur-row'); if (!rowEl) return;
      e.preventDefault();
      const c = rowEl.dataset.c, on = pinned.includes(c);
      document.querySelectorAll('.cur-ctx').forEach((m) => m.remove());
      const m = document.createElement('div');
      m.className = 'fx-menu cur-ctx';
      m.innerHTML = `<button data-a="pin">${on ? '☆ Unpin' : '★ Pin to the top'} <kbd>${c}</kbd></button><button data-a="use">⇄ Convert to ${c}</button>`;
      document.body.appendChild(m);
      const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1, r = m.getBoundingClientRect();
      m.style.left = Math.min(e.clientX / z, innerWidth / z - r.width / z - 8) + 'px';
      m.style.top = Math.min(e.clientY / z, innerHeight / z - r.height / z - 8) + 'px';
      const off = (ev) => { if (ev.type === 'keydown' || !m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', off, true); } };
      setTimeout(() => { document.addEventListener('pointerdown', off, true); document.addEventListener('keydown', off, true); });
      m.onclick = (ev) => {
        const a = ev.target.closest('[data-a]'); if (!a) return;
        m.remove();
        if (a.dataset.a === 'pin') { pinned = on ? pinned.filter((x) => x !== c) : [...pinned, c]; save('hawkzy-cur-pins', pinned); fillCurSelects(); renderCur(false); }
        else { cur.to = c; fillCurSelects(); renderCur(true); }
      };
    });
    fillCurSelects(); renderCur(false);
    window.HandyCalc && window.HandyCalc.mount(L, R);
    window.HandyExtra && window.HandyExtra.mount(L, R);
    window.HandyTimer && window.HandyTimer.mount(L, R);
    SNIP() && SNIP().mount(L, R);
    setTool(cur.tool || 'units');
  }

  // open a tool from outside (tray double-click): shown now if the page is open, else when it opens
  function pick(t) { cur.tool = t; save('hawkzy-cur', cur); if (L && L.isConnected) setTool(t); }
  window.MenuFour = { left, right, mount, pick };
})();
