/* =========================================================
   Software › Excel — spreadsheets in the book
   Cells with formulas (=SUM(A1:A5), IF, VLOOKUP, SUMIF … 50 functions),
   references to other sheets, bold / italic / underline, colours, alignment,
   number formats (number, money, percent, date), column widths, several
   sheets, sort, insert and delete rows and columns, fill down / right, undo.
   Opens and saves Excel workbooks (.xlsx) — read and written by the book —
   and .csv / .tsv. Print, or print to PDF.
   ========================================================= */
(function () {
  const T = () => window.TwbSoft;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const colName = (c) => { let s = ''; c++; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = ((c - 1) / 26) | 0; } return s; };
  const colNum = (s) => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const addr = (r, c) => colName(c) + (r + 1);
  const parseAddr = (a) => { const m = /^\$?([A-Za-z]{1,3})\$?(\d{1,7})$/.exec(a); return m ? { r: +m[2] - 1, c: colNum(m[1]) } : null; };

  /* ---------- the workbook ---------- */
  const blankSheet = (name) => ({ name, cells: {}, colW: {}, rowH: {}, rows: 100, cols: 26 });
  const RH = (sh) => sh.rowH || (sh.rowH = {});
  const S = { book: { sheets: [blankSheet('Sheet1')] }, si: 0, sel: { r: 0, c: 0, r2: 0, c2: 0 }, edit: null, name: 'Workbook.xlsx', path: '', dirty: false, undo: [], redo: [], clip: null };
  const sheet = () => S.book.sheets[S.si];
  const cell = (sh, r, c) => sh.cells[addr(r, c)];

  /* ---------- formulas ---------- */
  const ERR = (e) => ({ err: e });
  const isErr = (v) => v && typeof v === 'object' && 'err' in v;
  function tokenize(s) {
    const out = []; let i = 0;
    const re = /\s+|("(?:[^"]|"")*")|((?:'[^']+'|[A-Za-z_][\w.]*)!\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?)|(\$?[A-Za-z]{1,3}\$?\d+:\$?[A-Za-z]{1,3}\$?\d+)|(\$?[A-Za-z]{1,3}\$?\d+(?![\w(]))|(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?%?|\.\d+%?)|([A-Za-z_][\w.]*)(?=\s*\()|(TRUE|FALSE)\b|(<>|<=|>=|[-+*/^&=<>(),:;%])|([A-Za-z_][\w.]*)/iy;
    while (i < s.length) {
      re.lastIndex = i; const m = re.exec(s); if (!m) throw ERR('#VALUE!');
      i = re.lastIndex;
      if (m[1]) out.push({ t: 'str', v: m[1].slice(1, -1).replace(/""/g, '"') });
      else if (m[2]) out.push({ t: 'xref', v: m[2] });
      else if (m[3]) out.push({ t: 'range', v: m[3] });
      else if (m[4]) out.push({ t: 'ref', v: m[4] });
      else if (m[5]) out.push({ t: 'num', v: m[5].endsWith('%') ? parseFloat(m[5]) / 100 : parseFloat(m[5]) });
      else if (m[6]) out.push({ t: 'fn', v: m[6].toUpperCase() });
      else if (m[7]) out.push({ t: 'bool', v: m[7].toUpperCase() === 'TRUE' });
      else if (m[8]) out.push({ t: 'op', v: m[8] === ';' ? ',' : m[8] });
      else if (m[9]) out.push({ t: 'name', v: m[9] });
    }
    return out;
  }
  // a small parser: comparison < & < + - < * / < ^ < unary < % < atoms
  function parse(tokens) {
    let p = 0;
    const peek = () => tokens[p], next = () => tokens[p++];
    const isOp = (v) => peek() && peek().t === 'op' && peek().v === v;
    function cmp() { let a = cat(); while (peek() && peek().t === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes(peek().v)) { const o = next().v; a = { op: o, a, b: cat() }; } return a; }
    function cat() { let a = add(); while (isOp('&')) { next(); a = { op: '&', a, b: add() }; } return a; }
    function add() { let a = mul(); while (isOp('+') || isOp('-')) { const o = next().v; a = { op: o, a, b: mul() }; } return a; }
    function mul() { let a = pow(); while (isOp('*') || isOp('/')) { const o = next().v; a = { op: o, a, b: pow() }; } return a; }
    function pow() { let a = un(); while (isOp('^')) { next(); a = { op: '^', a, b: un() }; } return a; }
    function un() { if (isOp('-')) { next(); return { op: 'neg', a: un() }; } if (isOp('+')) { next(); return un(); } return pct(); }
    function pct() { let a = atom(); while (isOp('%')) { next(); a = { op: '%', a }; } return a; }
    function atom() {
      const t = next(); if (!t) throw ERR('#VALUE!');
      if (t.t === 'num' || t.t === 'str' || t.t === 'bool') return { v: t.v };
      if (t.t === 'ref' || t.t === 'range' || t.t === 'xref') return { ref: t.v };
      if (t.t === 'name') return { name: t.v };
      if (t.t === 'fn') { next(); const args = []; if (!isOp(')')) { do { args.push(isOp(',') || isOp(')') ? { v: null } : cmp()); } while (isOp(',') && next()); } if (!isOp(')')) throw ERR('#VALUE!'); next(); return { fn: t.v, args }; }
      if (t.t === 'op' && t.v === '(') { const e = cmp(); if (!isOp(')')) throw ERR('#VALUE!'); next(); return e; }
      throw ERR('#VALUE!');
    }
    const e = cmp(); if (p < tokens.length) throw ERR('#VALUE!'); return e;
  }
  const PARSED = new Map();
  let cache = new Map(), stack = new Set();
  function value(si, r, c) {
    const key = si + ':' + r + ':' + c;
    if (cache.has(key)) return cache.get(key);
    const sh = S.book.sheets[si], ce = sh && sh.cells[addr(r, c)];
    let v = null;
    if (ce && ce.v !== '' && ce.v != null) {
      const raw = String(ce.v);
      if (raw[0] === '=' && raw.length > 1) {
        if (stack.has(key)) return ERR('#CYCLE!');
        stack.add(key);
        try { let tree = PARSED.get(raw); if (!tree) { tree = parse(tokenize(raw.slice(1))); PARSED.set(raw, tree); } v = ev(tree, si); if (Array.isArray(v)) v = v[0] ?? null; }
        catch (e) { v = isErr(e) ? e : ERR('#VALUE!'); }
        stack.delete(key);
      } else v = literal(raw);
    }
    cache.set(key, v); return v;
  }
  function literal(raw) {
    const t = raw.trim();
    if (/^[-+]?(\d+[.,]?\d*|\d*[.,]\d+)([eE][-+]?\d+)?%?$/.test(t)) { const n = parseFloat(t.replace(',', '.')); return t.endsWith('%') ? n / 100 : n; }
    if (/^(true|false)$/i.test(t)) return /^true$/i.test(t);
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t); if (d) return toSerial(new Date(+d[1], +d[2] - 1, +d[3]));
    return raw;
  }
  const toSerial = (d) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5) + (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400;
  const fromSerial = (n) => new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5 + Math.round((n % 1) * 864e5));
  function rangeOf(ref, si) {
    let s = si, r = ref;
    const bang = ref.lastIndexOf('!');
    if (bang > 0) { const nm = ref.slice(0, bang).replace(/^'|'$/g, ''); s = S.book.sheets.findIndex((x) => x.name.toLowerCase() === nm.toLowerCase()); if (s < 0) throw ERR('#REF!'); r = ref.slice(bang + 1); }
    const [a, b] = r.split(':'); const A = parseAddr(a), B = b ? parseAddr(b) : A; if (!A || !B) throw ERR('#REF!');
    return { s, r1: Math.min(A.r, B.r), c1: Math.min(A.c, B.c), r2: Math.max(A.r, B.r), c2: Math.max(A.c, B.c), multi: !!b };
  }
  function vals(node, si) { // every value in a range or list, flat
    if (node.ref) { const g = rangeOf(node.ref, si); const out = []; const sh = S.book.sheets[g.s]; const r2 = Math.min(g.r2, sh.rows + 500), c2 = Math.min(g.c2, sh.cols + 100); for (let r = g.r1; r <= r2; r++) for (let c = g.c1; c <= c2; c++) out.push(value(g.s, r, c)); return out; }
    const v = ev(node, si); return Array.isArray(v) ? v : [v];
  }
  const num = (v) => { if (isErr(v)) throw v; if (v == null || v === '') return 0; if (typeof v === 'boolean') return +v; if (typeof v === 'number') return v; const n = parseFloat(String(v).replace(',', '.')); if (isNaN(n)) throw ERR('#VALUE!'); return n; };
  const str = (v) => { if (isErr(v)) throw v; if (v == null) return ''; if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; if (typeof v === 'number') return String(+v.toPrecision(15)); return String(v); };
  const truthy = (v) => { if (isErr(v)) throw v; if (typeof v === 'string') { if (/^true$/i.test(v)) return true; if (/^false$/i.test(v) || v === '') return false; throw ERR('#VALUE!'); } return !!v; };
  const nums = (list) => list.filter((v) => typeof v === 'number' || isErr(v)).map((v) => { if (isErr(v)) throw v; return v; });
  function crit(c) { // "<5", ">=10", "apple", "a*"
    const m = /^(<>|<=|>=|<|>|=)?(.*)$/.exec(str(c)); const op = m[1] || '=', rhs = m[2];
    const n = parseFloat(rhs), isN = rhs !== '' && !isNaN(n);
    const re = !isN && /[*?]/.test(rhs) ? new RegExp('^' + rhs.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i') : null;
    return (v) => {
      if (isN && typeof v === 'number') return { '=': v === n, '<>': v !== n, '<': v < n, '>': v > n, '<=': v <= n, '>=': v >= n }[op];
      const s = str(v).toLowerCase(), t = rhs.toLowerCase();
      if (re) return op === '<>' ? !re.test(s) : re.test(s);
      return { '=': s === t, '<>': s !== t, '<': s < t, '>': s > t, '<=': s <= t, '>=': s >= t }[op];
    };
  }
  const round = (n, d) => { const f = Math.pow(10, d); return Math.round(n * f + (n >= 0 ? 1e-9 : -1e-9)) / f; };
  const FN = {
    SUM: (a, si) => a.reduce((t, x) => t + nums(vals(x, si)).reduce((p, q) => p + q, 0), 0),
    AVERAGE: (a, si) => { const l = a.flatMap((x) => nums(vals(x, si))); if (!l.length) throw ERR('#DIV/0!'); return l.reduce((p, q) => p + q, 0) / l.length; },
    MIN: (a, si) => { const l = a.flatMap((x) => nums(vals(x, si))); return l.length ? Math.min(...l) : 0; },
    MAX: (a, si) => { const l = a.flatMap((x) => nums(vals(x, si))); return l.length ? Math.max(...l) : 0; },
    MEDIAN: (a, si) => { const l = a.flatMap((x) => nums(vals(x, si))).sort((p, q) => p - q); if (!l.length) throw ERR('#NUM!'); const m = l.length >> 1; return l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2; },
    PRODUCT: (a, si) => a.flatMap((x) => nums(vals(x, si))).reduce((p, q) => p * q, 1),
    COUNT: (a, si) => a.flatMap((x) => vals(x, si)).filter((v) => typeof v === 'number').length,
    COUNTA: (a, si) => a.flatMap((x) => vals(x, si)).filter((v) => v != null && v !== '').length,
    COUNTBLANK: (a, si) => a.flatMap((x) => vals(x, si)).filter((v) => v == null || v === '').length,
    IF: (a, si) => (truthy(ev(a[0], si)) ? (a[1] ? ev(a[1], si) : true) : a[2] ? ev(a[2], si) : false),
    IFERROR: (a, si) => { try { const v = ev(a[0], si); return isErr(v) ? ev(a[1], si) : v; } catch { return ev(a[1], si); } },
    AND: (a, si) => a.flatMap((x) => vals(x, si)).filter((v) => v !== null && v !== '').every(truthy),
    OR: (a, si) => a.flatMap((x) => vals(x, si)).filter((v) => v !== null && v !== '').some(truthy),
    NOT: (a, si) => !truthy(ev(a[0], si)),
    ROUND: (a, si) => round(num(ev(a[0], si)), a[1] ? num(ev(a[1], si)) : 0),
    ROUNDUP: (a, si) => { const n = num(ev(a[0], si)), f = Math.pow(10, a[1] ? num(ev(a[1], si)) : 0); return Math.sign(n) * Math.ceil(Math.abs(n) * f - 1e-9) / f; },
    ROUNDDOWN: (a, si) => { const n = num(ev(a[0], si)), f = Math.pow(10, a[1] ? num(ev(a[1], si)) : 0); return Math.sign(n) * Math.floor(Math.abs(n) * f + 1e-9) / f; },
    INT: (a, si) => Math.floor(num(ev(a[0], si))), ABS: (a, si) => Math.abs(num(ev(a[0], si))),
    SQRT: (a, si) => { const n = num(ev(a[0], si)); if (n < 0) throw ERR('#NUM!'); return Math.sqrt(n); },
    POWER: (a, si) => Math.pow(num(ev(a[0], si)), num(ev(a[1], si))),
    MOD: (a, si) => { const n = num(ev(a[0], si)), d = num(ev(a[1], si)); if (!d) throw ERR('#DIV/0!'); return n - d * Math.floor(n / d); },
    PI: () => Math.PI, RAND: () => Math.random(), RANDBETWEEN: (a, si) => { const lo = Math.ceil(num(ev(a[0], si))), hi = Math.floor(num(ev(a[1], si))); return lo + Math.floor(Math.random() * (hi - lo + 1)); },
    LEN: (a, si) => str(ev(a[0], si)).length, UPPER: (a, si) => str(ev(a[0], si)).toUpperCase(), LOWER: (a, si) => str(ev(a[0], si)).toLowerCase(),
    PROPER: (a, si) => str(ev(a[0], si)).toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (m, p, l) => p + l.toUpperCase()),
    TRIM: (a, si) => str(ev(a[0], si)).trim().replace(/\s+/g, ' '),
    LEFT: (a, si) => str(ev(a[0], si)).slice(0, a[1] ? num(ev(a[1], si)) : 1), RIGHT: (a, si) => { const s = str(ev(a[0], si)), n = a[1] ? num(ev(a[1], si)) : 1; return n ? s.slice(-n) : ''; },
    MID: (a, si) => str(ev(a[0], si)).substr(num(ev(a[1], si)) - 1, num(ev(a[2], si))),
    CONCAT: (a, si) => a.flatMap((x) => vals(x, si)).map(str).join(''), CONCATENATE: (a, si) => FN.CONCAT(a, si),
    TEXTJOIN: (a, si) => { const d = str(ev(a[0], si)), skip = truthy(ev(a[1], si)); return a.slice(2).flatMap((x) => vals(x, si)).map(str).filter((s) => !skip || s !== '').join(d); },
    SUBSTITUTE: (a, si) => str(ev(a[0], si)).split(str(ev(a[1], si))).join(str(ev(a[2], si))),
    FIND: (a, si) => { const i = str(ev(a[1], si)).indexOf(str(ev(a[0], si))); if (i < 0) throw ERR('#VALUE!'); return i + 1; },
    SEARCH: (a, si) => { const i = str(ev(a[1], si)).toLowerCase().indexOf(str(ev(a[0], si)).toLowerCase()); if (i < 0) throw ERR('#VALUE!'); return i + 1; },
    VALUE: (a, si) => num(ev(a[0], si)), TEXT: (a, si) => fmtNum(num(ev(a[0], si)), str(ev(a[1], si))),
    SUMIF: (a, si) => { const r = vals(a[0], si), t = crit(ev(a[1], si)), s = a[2] ? vals(a[2], si) : r; return r.reduce((p, v, i) => p + (t(v) && typeof s[i] === 'number' ? s[i] : 0), 0); },
    COUNTIF: (a, si) => { const t = crit(ev(a[1], si)); return vals(a[0], si).filter((v) => v != null && v !== '' ? t(v) : t('')).length; },
    AVERAGEIF: (a, si) => { const r = vals(a[0], si), t = crit(ev(a[1], si)), s = a[2] ? vals(a[2], si) : r; const l = r.map((v, i) => (t(v) && typeof s[i] === 'number' ? s[i] : null)).filter((v) => v !== null); if (!l.length) throw ERR('#DIV/0!'); return l.reduce((p, q) => p + q, 0) / l.length; },
    VLOOKUP: (a, si) => {
      const key = ev(a[0], si), g = rangeOf(a[1].ref || '', si), col = num(ev(a[2], si)), exact = a[3] ? !truthy(ev(a[3], si)) : false;
      if (col < 1 || col > g.c2 - g.c1 + 1) throw ERR('#REF!');
      let hit = -1;
      for (let r = g.r1; r <= g.r2; r++) { const v = value(g.s, r, g.c1); if (v === null) continue; if (exact || typeof key !== 'number') { if (str(v).toLowerCase() === str(key).toLowerCase()) { hit = r; break; } } else if (typeof v === 'number' && v <= key) hit = r; else if (typeof v === 'number' && v > key) break; }
      if (hit < 0) throw ERR('#N/A'); return value(g.s, hit, g.c1 + col - 1);
    },
    INDEX: (a, si) => { const g = rangeOf(a[0].ref || '', si), r = num(ev(a[1], si)), c = a[2] ? num(ev(a[2], si)) : 1; if (r < 1 || c < 1 || g.r1 + r - 1 > g.r2 || g.c1 + c - 1 > g.c2) throw ERR('#REF!'); return value(g.s, g.r1 + r - 1, g.c1 + c - 1); },
    MATCH: (a, si) => { const key = str(ev(a[0], si)).toLowerCase(), l = vals(a[1], si); const i = l.findIndex((v) => str(v).toLowerCase() === key); if (i < 0) throw ERR('#N/A'); return i + 1; },
    TODAY: () => Math.floor(toSerial(new Date())), NOW: () => toSerial(new Date()),
    DATE: (a, si) => toSerial(new Date(num(ev(a[0], si)), num(ev(a[1], si)) - 1, num(ev(a[2], si)))),
    YEAR: (a, si) => fromSerial(num(ev(a[0], si))).getUTCFullYear(), MONTH: (a, si) => fromSerial(num(ev(a[0], si))).getUTCMonth() + 1, DAY: (a, si) => fromSerial(num(ev(a[0], si))).getUTCDate(),
    WEEKDAY: (a, si) => fromSerial(num(ev(a[0], si))).getUTCDay() + 1,
    ISBLANK: (a, si) => { const v = ev(a[0], si); return v == null || v === ''; }, ISNUMBER: (a, si) => typeof ev(a[0], si) === 'number', ISTEXT: (a, si) => typeof ev(a[0], si) === 'string',
    ISERROR: (a, si) => { try { return isErr(ev(a[0], si)); } catch { return true; } },
  };
  function ev(n, si) {
    if ('v' in n) return n.v;
    if (n.ref) { const g = rangeOf(n.ref, si); if (!g.multi) return value(g.s, g.r1, g.c1); return vals(n, si); }
    if (n.name) throw ERR('#NAME?');
    if (n.fn) { const f = FN[n.fn]; if (!f) throw ERR('#NAME?'); const v = f(n.args, si); if (typeof v === 'number' && !isFinite(v)) throw ERR('#NUM!'); return v; }
    const A = () => { const v = ev(n.a, si); return Array.isArray(v) ? v[0] : v; }, B = () => { const v = ev(n.b, si); return Array.isArray(v) ? v[0] : v; };
    switch (n.op) {
      case 'neg': return -num(A());
      case '%': return num(A()) / 100;
      case '+': return num(A()) + num(B());
      case '-': return num(A()) - num(B());
      case '*': return num(A()) * num(B());
      case '/': { const d = num(B()); if (!d) throw ERR('#DIV/0!'); return num(A()) / d; }
      case '^': return Math.pow(num(A()), num(B()));
      case '&': return str(A()) + str(B());
      default: {
        let a = A(), b = B(); if (isErr(a)) throw a; if (isErr(b)) throw b;
        if (a == null) a = typeof b === 'number' ? 0 : ''; if (b == null) b = typeof a === 'number' ? 0 : '';
        if (typeof a === 'string' && typeof b === 'string') { a = a.toLowerCase(); b = b.toLowerCase(); }
        return { '=': a === b, '<>': a !== b, '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b }[n.op];
      }
    }
  }
  // refs move when a formula is copied: =A1 one row down becomes =A2 ($ keeps them)
  function shift(raw, dr, dc) {
    if (!raw || raw[0] !== '=') return raw;
    return raw.replace(/("(?:[^"]|"")*")|((?:'[^']+'|[A-Za-z_][\w.]*)!)?(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?![\w(])/g, (m, q, sh, d1, col, d2, row) => {
      if (q) return q;
      const c = d1 ? colNum(col) : colNum(col) + dc, r = d2 ? +row : +row + dr;
      if (c < 0 || r < 1) return '#REF!';
      return (sh || '') + d1 + colName(c) + d2 + r;
    });
  }

  /* ---------- showing values ---------- */
  const NF = [['', 'General'], ['0', 'Number'], ['0.00', 'Number, 2 decimals'], ['#,##0.00', 'Thousands, 2 decimals'], ['money', 'Money'], ['0%', 'Percent'], ['0.00%', 'Percent, 2 decimals'], ['date', 'Date'], ['time', 'Time'], ['text', 'Text']];
  function fmtNum(v, f) {
    if (f === '0') return Math.round(v).toLocaleString(undefined, { useGrouping: false });
    if (f === '0.00') return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
    if (f === '#,##0.00') return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (f === 'money') { try { return v.toLocaleString(undefined, { style: 'currency', currency: T().load('twb-excel-cur', 'NOK') }); } catch { return v.toFixed(2); } }
    if (f === '0%') return Math.round(v * 100) + ' %';
    if (f === '0.00%') return (v * 100).toFixed(2) + ' %';
    if (f === 'date') return fromSerial(v).toLocaleDateString(undefined, { timeZone: 'UTC' });
    if (f === 'time') return fromSerial(v).toLocaleTimeString(undefined, { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' });
    if (/0\.(0+)/.test(f)) return v.toFixed(f.split('.')[1].length);
    return +v.toPrecision(12) + '';
  }
  function shown(si, r, c) {
    const ce = cell(S.book.sheets[si], r, c); if (!ce) return { t: '', k: '' };
    const v = value(si, r, c);
    if (isErr(v)) return { t: v.err, k: 'err' };
    if (v === null) return { t: '', k: '' };
    if (typeof v === 'boolean') return { t: v ? 'TRUE' : 'FALSE', k: 'bool' };
    if (typeof v === 'number') return { t: ce.s && ce.s.f && ce.s.f !== 'text' ? fmtNum(v, ce.s.f) : +v.toPrecision(12) + '', k: 'num' };
    return { t: String(v), k: 'str' };
  }

  /* ---------- panels ---------- */
  function left() {
    return `<section class="pane only-excel sw-side xl-side">
      <div class="sw-btnrow"><button class="chip xl-new">＋ New</button><button class="chip xl-open">Open…</button><button class="gold-btn sm xl-save" title="Save (Ctrl+S)">Save</button><button class="chip xl-saveas">Save as…</button><button class="chip xl-print" title="Print (Ctrl+P)">⎙ Print</button></div>
      <div class="frm two"><label>Save as<select class="xl-fmt"><option value="xlsx">Excel (.xlsx)</option><option value="csv">CSV (.csv)</option><option value="tsv">Tab separated (.tsv)</option></select></label><label>Money in<select class="xl-cur">${['NOK', 'SEK', 'DKK', 'EUR', 'USD', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'PLN'].map((c) => `<option>${c}</option>`).join('')}</select></label></div>
      <h4 class="sw-h">Rows & columns</h4>
      <div class="sw-btnrow"><button class="chip sm xl-ins" data-w="row">＋ Row above</button><button class="chip sm xl-ins" data-w="col">＋ Column left</button><button class="chip sm xl-delrc" data-w="row">− Row</button><button class="chip sm xl-delrc" data-w="col">− Column</button></div>
      <div class="sw-btnrow"><button class="chip sm xl-sort" data-d="1">Sort A → Z</button><button class="chip sm xl-sort" data-d="-1">Sort Z → A</button><button class="chip sm xl-filld" title="Ctrl+D">Fill down</button><button class="chip sm xl-fillr" title="Ctrl+R">Fill right</button></div>
      <h4 class="sw-h">Selection</h4><div class="xl-stats"></div>
      <h4 class="sw-h">Functions</h4>
      <p class="sw-tip xl-fns">SUM · AVERAGE · MIN · MAX · MEDIAN · COUNT · COUNTA · COUNTIF · SUMIF · AVERAGEIF · IF · IFERROR · AND · OR · NOT · ROUND · ROUNDUP · ROUNDDOWN · INT · ABS · SQRT · POWER · MOD · PRODUCT · VLOOKUP · INDEX · MATCH · LEN · LEFT · RIGHT · MID · UPPER · LOWER · PROPER · TRIM · CONCAT · TEXTJOIN · SUBSTITUTE · FIND · SEARCH · TEXT · VALUE · TODAY · NOW · DATE · YEAR · MONTH · DAY · WEEKDAY · ISBLANK · ISNUMBER · ISTEXT · ISERROR · PI · RAND · RANDBETWEEN</p>
      <h4 class="sw-h">Recent</h4><div class="xl-recent sw-list"></div>
    </section>`;
  }
  const b = (k, ico, t) => `<button class="ico xl-b" data-k="${k}" title="${t}">${ico}</button>`;
  function right() {
    return `<section class="pane grow only-excel sw-work xl-box">
      <div class="sw-bar xl-bar">${b('undo', '↶', 'Undo (Ctrl+Z)')}${b('redo', '↷', 'Redo (Ctrl+Y)')}<span class="ph-sep"></span>
        ${b('b', '<b>B</b>', 'Bold (Ctrl+B)')}${b('i', '<i>I</i>', 'Italic (Ctrl+I)')}${b('u', '<u>U</u>', 'Underline (Ctrl+U)')}<span class="ph-sep"></span>
        ${b('al', '⯇', 'Left')}${b('ac', '≡', 'Centre')}${b('ar', '⯈', 'Right')}<span class="ph-sep"></span>
        <label class="wd-col" title="Text colour"><span>A</span><input type="color" class="xl-fg" value="#c0392b"></label><label class="wd-col wd-hil" title="Fill colour"><span>▮</span><input type="color" class="xl-bg" value="#ffe066"></label>${b('nofill', '⌫', 'Clear colours and formatting')}<span class="ph-sep"></span>
        <select class="xl-nf" title="Number format">${NF.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>${b('sum', 'Σ', 'Sum (AutoSum)')}
        <span class="ph-grow"></span><button class="ico sw-fullbtn" title="Full page — use both pages">⤢</button></div>
      <div class="xl-fbar"><span class="xl-addr">A1</span><span class="xl-fx">fx</span><input class="xl-formula" spellcheck="false" placeholder="Type a value or =formula"></div>
      <div class="xl-scroll" tabindex="0"><table class="xl-grid"></table><textarea class="xl-in" spellcheck="false" hidden></textarea></div>
      <div class="xl-sheets"></div>
    </section>`;
  }

  /* ---------- the grid ---------- */
  let box, side, grid, scroll, input, fbar;
  const q = (c) => box.querySelector(c);
  const selRange = () => ({ r1: Math.min(S.sel.r, S.sel.r2), r2: Math.max(S.sel.r, S.sel.r2), c1: Math.min(S.sel.c, S.sel.c2), c2: Math.max(S.sel.c, S.sel.c2) });
  function recalc() { cache = new Map(); stack = new Set(); }
  function draw() {
    if (!grid) return;
    recalc();
    const sh = sheet();
    let maxR = 0, maxC = 0; Object.keys(sh.cells).forEach((k) => { const a = parseAddr(k); if (a) { maxR = Math.max(maxR, a.r); maxC = Math.max(maxC, a.c); } });
    sh.rows = Math.max(sh.rows, maxR + 30, S.sel.r2 + 20); sh.cols = Math.max(sh.cols, maxC + 5, S.sel.c2 + 3);
    let h = '<colgroup><col class="xl-hcol">' + Array.from({ length: sh.cols }, (_, c) => `<col style="width:${sh.colW[c] || 90}px">`).join('') + '</colgroup>';
    h += '<thead><tr><th class="xl-corner"></th>' + Array.from({ length: sh.cols }, (_, c) => `<th data-ch="${c}">${colName(c)}<i class="xl-rs" data-rs="${c}"></i></th>`).join('') + '</tr></thead><tbody>';
    for (let r = 0; r < sh.rows; r++) {
      const rh = RH(sh)[r];
      h += `<tr${rh ? ` style="height:${rh}px"` : ''}><th data-rh="${r}"${rh ? ` style="height:${rh}px"` : ''}>${r + 1}<i class="xl-rrs" data-rrs="${r}"></i></th>`;
      for (let c = 0; c < sh.cols; c++) {
        const ce = sh.cells[addr(r, c)], s = (ce && ce.s) || {}, v = ce ? shown(S.si, r, c) : { t: '', k: '' };
        const st = [s.b && 'font-weight:700', s.i && 'font-style:italic', s.u && 'text-decoration:underline', s.fg && 'color:' + s.fg, s.bg && 'background:' + s.bg, s.a && 'text-align:' + s.a].filter(Boolean).join(';');
        h += `<td data-r="${r}" data-c="${c}" class="${v.k ? 'xl-' + v.k : ''}"${st ? ` style="${st}"` : ''}>${esc(v.t)}</td>`;
      }
      h += '</tr>';
    }
    grid.innerHTML = h + '</tbody>';
    fitWidth();
    paintSel(); tabsBar();
  }
  function td(r, c) { return grid.querySelector(`td[data-r="${r}"][data-c="${c}"]`); }
  function paintSel() {
    grid.querySelectorAll('.xl-on, .xl-act, .xl-hon').forEach((x) => x.classList.remove('xl-on', 'xl-act', 'xl-hon'));
    const g = selRange();
    for (let r = g.r1; r <= Math.min(g.r2, g.r1 + 400); r++) for (let c = g.c1; c <= Math.min(g.c2, g.c1 + 100); c++) { const t = td(r, c); t && t.classList.add('xl-on'); }
    const a = td(S.sel.r, S.sel.c); a && a.classList.add('xl-act');
    for (let c = g.c1; c <= g.c2; c++) { const h = grid.querySelector(`th[data-ch="${c}"]`); h && h.classList.add('xl-hon'); }
    for (let r = g.r1; r <= g.r2; r++) { const h = grid.querySelector(`th[data-rh="${r}"]`); h && h.classList.add('xl-hon'); }
    const ce = cell(sheet(), S.sel.r, S.sel.c);
    q('.xl-addr').textContent = g.r1 === g.r2 && g.c1 === g.c2 ? addr(S.sel.r, S.sel.c) : `${addr(g.r1, g.c1)}:${addr(g.r2, g.c2)}`;
    if (document.activeElement !== fbar) fbar.value = ce ? ce.v : '';
    const s = (ce && ce.s) || {};
    box.querySelectorAll('.xl-b').forEach((x) => x.classList.toggle('on', (x.dataset.k === 'b' && !!s.b) || (x.dataset.k === 'i' && !!s.i) || (x.dataset.k === 'u' && !!s.u) || (x.dataset.k === 'a' + (s.a || '')[0])));
    q('.xl-nf').value = s.f || '';
    stats();
  }
  function stats() {
    if (!side) return;
    const g = selRange(); let n = 0, cnt = 0, sum = 0, mn = Infinity, mx = -Infinity;
    for (let r = g.r1; r <= Math.min(g.r2, g.r1 + 5000); r++) for (let c = g.c1; c <= Math.min(g.c2, g.c1 + 200); c++) { const v = value(S.si, r, c); if (v != null && v !== '') cnt++; if (typeof v === 'number') { n++; sum += v; mn = Math.min(mn, v); mx = Math.max(mx, v); } }
    side.querySelector('.xl-stats').innerHTML = n ? `<div class="xl-stat"><span>Sum</span><b>${+sum.toPrecision(12)}</b></div><div class="xl-stat"><span>Average</span><b>${+(sum / n).toPrecision(10)}</b></div><div class="xl-stat"><span>Min / max</span><b>${+mn.toPrecision(10)} / ${+mx.toPrecision(10)}</b></div><div class="xl-stat"><span>Count</span><b>${cnt}</b></div>` : `<p class="sw-empty">${cnt ? cnt + ' filled ' + (cnt === 1 ? 'cell' : 'cells') : 'Select cells with numbers to see their sum.'}</p>`;
  }
  function tabsBar() {
    q('.xl-sheets').innerHTML = S.book.sheets.map((s, i) => `<button class="xl-tab ${i === S.si ? 'on' : ''}" data-si="${i}" title="Double-click to rename · right-click for more">${esc(s.name)}</button>`).join('') + '<button class="ico xl-addsheet" title="New sheet">＋</button>' + `<span class="xl-name">${esc(S.name)}${S.dirty ? ' ●' : ''}</span>`;
  }
  function scrollTo(r, c) {
    const t = td(r, c); if (!t) return;
    const sr = scroll.getBoundingClientRect(), tr = t.getBoundingClientRect(), z = 1;
    const hh = 26, hw = 46;
    if (tr.top < sr.top + hh) scroll.scrollTop -= sr.top + hh - tr.top; else if (tr.bottom > sr.bottom - 12) scroll.scrollTop += tr.bottom - sr.bottom + 12;
    if (tr.left < sr.left + hw) scroll.scrollLeft -= sr.left + hw - tr.left; else if (tr.right > sr.right - 12) scroll.scrollLeft += tr.right - sr.right + 12;
  }
  function go(r, c, extend) {
    r = Math.max(0, r); c = Math.max(0, c);
    if (extend) { S.sel.r2 = r; S.sel.c2 = c; } else S.sel = { r, c, r2: r, c2: c };
    const sh = sheet(); if (r >= sh.rows - 5 || c >= sh.cols - 2) draw(); else paintSel();
    scrollTo(extend ? S.sel.r2 : r, extend ? S.sel.c2 : c);
  }

  /* ---------- changes (with undo) ---------- */
  function change(list, label) { // list: [[si, key, newCell|null]]
    const before = list.map(([si, k]) => [si, k, S.book.sheets[si].cells[k] ? JSON.parse(JSON.stringify(S.book.sheets[si].cells[k])) : null]);
    list.forEach(([si, k, ce]) => { if (ce && (ce.v !== '' || (ce.s && Object.keys(ce.s).length))) S.book.sheets[si].cells[k] = ce; else delete S.book.sheets[si].cells[k]; });
    S.undo.push({ list: before, label }); if (S.undo.length > 200) S.undo.shift(); S.redo = [];
    dirty(); draw();
  }
  function undoRedo(from, to) {
    const st = from.pop(); if (!st) return;
    if (st.whole) { to.push({ whole: JSON.stringify(S.book) }); S.book = JSON.parse(st.whole); S.si = Math.min(S.si, S.book.sheets.length - 1); dirty(); return draw(); }
    to.push({ list: st.list.map(([si, k]) => [si, k, S.book.sheets[si] && S.book.sheets[si].cells[k] ? JSON.parse(JSON.stringify(S.book.sheets[si].cells[k])) : null]) });
    st.list.forEach(([si, k, ce]) => { if (!S.book.sheets[si]) return; if (ce) S.book.sheets[si].cells[k] = ce; else delete S.book.sheets[si].cells[k]; });
    dirty(); draw();
  }
  const whole = () => { S.undo.push({ whole: JSON.stringify(S.book) }); S.redo = []; };
  let sT = 0;
  // a fixed-layout table needs its full width, or the browser squeezes the columns to fit the page
  function fitWidth() { const sh = sheet(); let w = 46; for (let c = 0; c < sh.cols; c++) w += sh.colW[c] || 90; grid.style.width = w + 'px'; }
  function dirty() { S.dirty = true; clearTimeout(sT); sT = setTimeout(() => { const j = JSON.stringify({ book: S.book, name: S.name, path: S.path }); if (j.length < 4e6) T().save('twb-excel-draft', JSON.parse(j)); }, 700); }
  function setValue(r, c, v) { const k = addr(r, c), old = sheet().cells[k]; change([[S.si, k, { ...(old || {}), v }]]); }
  function styleSel(fn) {
    const g = selRange(), list = [];
    for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) { const k = addr(r, c), o = sheet().cells[k] || { v: '' }; const s = { ...(o.s || {}) }; fn(s); list.push([S.si, k, { ...o, s }]); }
    change(list);
  }

  /* ---------- typing in a cell ---------- */
  function startEdit(text, keep) {
    const t = td(S.sel.r, S.sel.c); if (!t) return;
    S.edit = { r: S.sel.r, c: S.sel.c };
    const sr = scroll.getBoundingClientRect(), tr = t.getBoundingClientRect(), z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
    Object.assign(input.style, { left: (tr.left - sr.left) / z + scroll.scrollLeft + 'px', top: (tr.top - sr.top) / z + scroll.scrollTop + 'px', minWidth: tr.width / z + 'px', height: tr.height / z + 'px' });
    const ce = cell(sheet(), S.sel.r, S.sel.c);
    input.value = keep ? (ce ? ce.v : '') : text; input.hidden = false; input.focus(); input.setSelectionRange(input.value.length, input.value.length);
  }
  function endEdit(save, move) {
    if (!S.edit) return;
    const { r, c } = S.edit; S.edit = null; input.hidden = true;
    if (save) { const old = cell(sheet(), r, c); if ((old ? old.v : '') !== input.value) setValue(r, c, input.value); }
    scroll.focus({ preventScroll: true });
    if (move) go(r + move[0], c + move[1]);
  }

  /* ---------- clipboard: tab-separated, so it pastes into other programs too ---------- */
  function copy(cut) {
    const g = selRange(), rows = [];
    for (let r = g.r1; r <= g.r2; r++) { const row = []; for (let c = g.c1; c <= g.c2; c++) row.push(shown(S.si, r, c).t); rows.push(row.join('\t')); }
    const raw = []; for (let r = g.r1; r <= g.r2; r++) { const row = []; for (let c = g.c1; c <= g.c2; c++) { const ce = cell(sheet(), r, c); row.push(ce ? JSON.parse(JSON.stringify(ce)) : null); } raw.push(row); }
    const text = rows.join('\r\n');
    S.clip = { text, raw, r: g.r1, c: g.c1, cut };
    navigator.clipboard && navigator.clipboard.writeText(text).catch(() => {});
    if (cut) T().toast('Cut — paste it somewhere', '✂');
  }
  async function paste() {
    let text = ''; try { text = await navigator.clipboard.readText(); } catch {}
    const list = [], { r, c } = S.sel;
    if (S.clip && (!text || text.replace(/\r/g, '') === S.clip.text.replace(/\r/g, ''))) {
      S.clip.raw.forEach((row, i) => row.forEach((ce, j) => list.push([S.si, addr(r + i, c + j), ce ? { ...ce, v: shift(ce.v, r - S.clip.r + i - i, c - S.clip.c + j - j) } : null])));
      if (S.clip.cut) { S.clip.raw.forEach((row, i) => row.forEach((_, j) => { const k = addr(S.clip.r + i, S.clip.c + j); if (!list.some((x) => x[1] === k)) list.push([S.si, k, null]); })); S.clip = null; }
    } else if (text) {
      text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').forEach((line, i) => line.split('\t').forEach((v, j) => { const k = addr(r + i, c + j), o = sheet().cells[k]; list.push([S.si, k, { ...(o || {}), v }]); }));
    }
    if (list.length) { change(list); const rows = Math.max(...list.map((x) => parseAddr(x[1]).r)), cols = Math.max(...list.map((x) => parseAddr(x[1]).c)); S.sel = { r, c, r2: rows, c2: cols }; paintSel(); }
  }
  function fill(down) {
    const g = selRange(), list = [];
    if (down) { const from = g.r1 === g.r2 ? g.r1 - 1 : g.r1; if (from < 0) return; for (let c = g.c1; c <= g.c2; c++) { const src = cell(sheet(), from, c); for (let r = from + 1; r <= g.r2; r++) list.push([S.si, addr(r, c), src ? { ...JSON.parse(JSON.stringify(src)), v: shift(src.v, r - from, 0) } : null]); } }
    else { const from = g.c1 === g.c2 ? g.c1 - 1 : g.c1; if (from < 0) return; for (let r = g.r1; r <= g.r2; r++) { const src = cell(sheet(), r, from); for (let c = from + 1; c <= g.c2; c++) list.push([S.si, addr(r, c), src ? { ...JSON.parse(JSON.stringify(src)), v: shift(src.v, 0, c - from) } : null]); } }
    if (list.length) change(list);
  }
  function autosum() {
    const { r, c } = S.sel; let top = r - 1; while (top >= 0 && typeof value(S.si, top, c) === 'number') top--;
    if (top === r - 1) { let lft = c - 1; while (lft >= 0 && typeof value(S.si, r, lft) === 'number') lft--; if (lft === c - 1) return startEdit('=SUM()', false); return setValue(r, c, `=SUM(${addr(r, lft + 1)}:${addr(r, c - 1)})`); }
    setValue(r, c, `=SUM(${addr(top + 1, c)}:${addr(r - 1, c)})`);
  }
  // insert / delete a row or column: every formula pointing past it moves along
  function insDel(what, del) {
    whole();
    const g = selRange(), at = what === 'row' ? g.r1 : g.c1, n = del ? -((what === 'row' ? g.r2 - g.r1 : g.c2 - g.c1) + 1) : 1;
    S.book.sheets.forEach((sh, si) => {
      const next = {};
      Object.entries(sh.cells).forEach(([k, ce]) => {
        const a = parseAddr(k); let { r, c } = a;
        if (si === S.si) {
          if (what === 'row') { if (del && r >= at && r < at - n) return; if (r >= at) r += n; } else { if (del && c >= at && c < at - n) return; if (c >= at) c += n; }
        }
        const v = typeof ce.v === 'string' && ce.v[0] === '=' ? ce.v.replace(/("(?:[^"]|"")*")|((?:'[^']+'|[A-Za-z_][\w.]*)!)?(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?![\w(])/g, (m, qq, shn, d1, col, d2, row) => {
          if (qq) return qq;
          const target = shn ? S.book.sheets.findIndex((x) => x.name.toLowerCase() === shn.slice(0, -1).replace(/^'|'$/g, '').toLowerCase()) : si;
          if (target !== S.si) return m;
          let cc = colNum(col), rr = +row - 1;
          if (what === 'row') { if (del && rr >= at && rr < at - n) return '#REF!'; if (rr >= at) rr += n; } else { if (del && cc >= at && cc < at - n) return '#REF!'; if (cc >= at) cc += n; }
          return (shn || '') + d1 + colName(cc) + d2 + (rr + 1);
        }) : ce.v;
        next[addr(r, c)] = { ...ce, v };
      });
      sh.cells = next;
    });
    if (what === 'row') { const h2 = {}; Object.entries(RH(sheet())).forEach(([r, v]) => { r = +r; if (del && r >= at && r < at - n) return; h2[r >= at ? r + n : r] = v; }); sheet().rowH = h2; }
    if (what === 'col') { const w = {}; Object.entries(sheet().colW).forEach(([c, v]) => { c = +c; if (del && c >= at && c < at - n) return; w[c >= at ? c + n : c] = v; }); sheet().colW = w; }
    PARSED.clear(); dirty(); draw();
  }
  function sortSel(dir) {
    const g = selRange(); let { r1, r2 } = g; const c1 = g.c1, c2 = g.c2;
    if (r1 === r2) { r1 = 0; r2 = Math.max(0, ...Object.keys(sheet().cells).map((k) => parseAddr(k).r)); }
    const head = typeof value(S.si, r1, S.sel.c) === 'string' && typeof value(S.si, r1 + 1, S.sel.c) === 'number' ? 1 : 0;
    const rows = []; for (let r = r1 + head; r <= r2; r++) rows.push({ r, key: value(S.si, r, S.sel.c), cells: Array.from({ length: c2 - c1 + 1 }, (_, j) => cell(sheet(), r, c1 + j) || null) });
    rows.sort((a, b2) => { const A = a.key, B = b2.key; if (A == null || A === '') return 1; if (B == null || B === '') return -1; if (typeof A === 'number' && typeof B === 'number') return (A - B) * dir; return String(A).localeCompare(String(B), undefined, { numeric: true }) * dir; });
    const list = []; rows.forEach((row, i) => row.cells.forEach((ce, j) => list.push([S.si, addr(r1 + head + i, c1 + j), ce ? JSON.parse(JSON.stringify(ce)) : null])));
    change(list); T().toast(`Sorted by column ${colName(S.sel.c)}${head ? ' (the top row stays as the heading)' : ''}`, '⇅');
  }

  /* ---------- files: .xlsx ---------- */
  async function readXlsx(bytes) {
    const z = await T().zip.read(bytes), td2 = new TextDecoder(), get = (n) => (z.has(n) ? td2.decode(z.get(n)) : '');
    const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const wb = T().xml(get('xl/workbook.xml')); if (!wb.documentElement || wb.querySelector('parsererror')) throw new Error('This is not an Excel workbook the book can read');
    const rels = {}; [...T().xml(get('xl/_rels/workbook.xml.rels') || '<r/>').getElementsByTagName('Relationship')].forEach((r) => { rels[r.getAttribute('Id')] = r.getAttribute('Target'); });
    const ss = [...T().xml(get('xl/sharedStrings.xml') || '<s/>').getElementsByTagNameNS(NS, 'si')].map((si) => [...si.getElementsByTagNameNS(NS, 't')].map((t) => t.textContent).join(''));
    // styles: bold / italic / underline / colour / fill / number format per style index
    const st = T().xml(get('xl/styles.xml') || '<s/>'); const fonts = [...st.getElementsByTagNameNS(NS, 'font')], fills = [...st.getElementsByTagNameNS(NS, 'fill')];
    const custom = {}; [...st.getElementsByTagNameNS(NS, 'numFmt')].forEach((n) => { custom[n.getAttribute('numFmtId')] = n.getAttribute('formatCode'); });
    const rgb = (el) => { const v = el && el.getAttribute('rgb'); return v && v.length >= 6 ? '#' + v.slice(-6) : ''; };
    const xfsEl = st.getElementsByTagNameNS(NS, 'cellXfs')[0];
    const xfs = xfsEl ? [...xfsEl.getElementsByTagNameNS(NS, 'xf')].map((x) => {
      const s = {}; const f = fonts[+x.getAttribute('fontId') || 0];
      if (f) { if (f.getElementsByTagNameNS(NS, 'b')[0]) s.b = 1; if (f.getElementsByTagNameNS(NS, 'i')[0]) s.i = 1; if (f.getElementsByTagNameNS(NS, 'u')[0]) s.u = 1; const col = rgb(f.getElementsByTagNameNS(NS, 'color')[0]); if (col && col !== '#000000') s.fg = col; }
      const fl = fills[+x.getAttribute('fillId') || 0]; const fg = fl && rgb(fl.getElementsByTagNameNS(NS, 'fgColor')[0]); if (fg && fl.getElementsByTagNameNS(NS, 'patternFill')[0] && fl.getElementsByTagNameNS(NS, 'patternFill')[0].getAttribute('patternType') === 'solid') s.bg = fg;
      const al = x.getElementsByTagNameNS(NS, 'alignment')[0]; const h = al && al.getAttribute('horizontal'); if (h && ['left', 'center', 'right'].includes(h)) s.a = h;
      const id = +x.getAttribute('numFmtId') || 0, code = custom[id] || '';
      s.f = [1].includes(id) ? '0' : [2].includes(id) ? '0.00' : [3, 4].includes(id) ? '#,##0.00' : id === 9 ? '0%' : id === 10 ? '0.00%' : [14, 15, 16, 17, 22].includes(id) || /[dy]/i.test(code.replace(/"[^"]*"/g, '')) && !/h/i.test(code) ? 'date' : [18, 19, 20, 21].includes(id) || /h+:m/i.test(code) ? 'time' : /[$€£¥]|kr|\[\$/.test(code) || [5, 6, 7, 8, 44].includes(id) ? 'money' : /%/.test(code) ? '0%' : id === 49 ? 'text' : '';
      if (!s.f) delete s.f;
      return s;
    }) : [];
    const sheets = [];
    for (const s of wb.getElementsByTagNameNS(NS, 'sheet')) {
      const rid = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'); let p = rels[rid] || ''; p = p.startsWith('/') ? p.slice(1) : 'xl/' + p;
      const sx = T().xml(get(p) || '<w/>'); const sh = blankSheet(s.getAttribute('name') || 'Sheet' + (sheets.length + 1));
      for (const col of sx.getElementsByTagNameNS(NS, 'col')) { const w = Math.round(+col.getAttribute('width') * 7 + 5); for (let c = +col.getAttribute('min') - 1; c < Math.min(+col.getAttribute('max'), 200); c++) sh.colW[c] = Math.max(24, Math.min(600, w)); }
      for (const rw of sx.getElementsByTagNameNS(NS, 'row')) { const ht = +rw.getAttribute('ht'), r = +rw.getAttribute('r') - 1; if (ht && rw.getAttribute('customHeight') === '1' && r >= 0 && r < 100000) sh.rowH[r] = Math.max(14, Math.min(400, Math.round(ht / 0.75))); }
      for (const c of sx.getElementsByTagNameNS(NS, 'c')) {
        const a = c.getAttribute('r'), t = c.getAttribute('t'), f = c.getElementsByTagNameNS(NS, 'f')[0], v = c.getElementsByTagNameNS(NS, 'v')[0], sIdx = c.getAttribute('s');
        let raw = '';
        if (f && f.textContent) raw = '=' + f.textContent;
        else if (t === 's') raw = ss[+(v && v.textContent)] ?? '';
        else if (t === 'inlineStr') raw = [...c.getElementsByTagNameNS(NS, 't')].map((x) => x.textContent).join('');
        else if (t === 'b') raw = v && v.textContent === '1' ? 'TRUE' : 'FALSE';
        else if (v) raw = v.textContent;
        const style = sIdx != null && xfs[+sIdx] && Object.keys(xfs[+sIdx]).length ? { ...xfs[+sIdx] } : null;
        if (t === 's' || t === 'inlineStr' || t === 'str') { if (/^[-+]?\d|^=|^(true|false)$/i.test(raw) && !(f && f.textContent)) { /* text that looks like a number stays text */ } }
        if (raw !== '' || style) sh.cells[a] = style ? { v: raw, s: style } : { v: raw };
        if ((t === 's' || t === 'inlineStr') && /^[-+]?(\d|\.\d)/.test(raw)) sh.cells[a].s = { ...(sh.cells[a].s || {}), f: 'text' };
      }
      sheets.push(sh);
    }
    return { sheets: sheets.length ? sheets : [blankSheet('Sheet1')] };
  }
  async function writeXlsx() {
    const X = T().xesc;
    const fonts = ['<font><sz val="11"/><name val="Calibri"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], xmap = new Map(), numFmts = [];
    const fmtId = (f) => ({ '': 0, '0': 1, '0.00': 2, '#,##0.00': 4, '0%': 9, '0.00%': 10, date: 14, time: 20, text: 49 }[f] ?? (f === 'money' ? (numFmts.length || numFmts.push(`<numFmt numFmtId="164" formatCode="${X('#,##0.00 "' + T().load('twb-excel-cur', 'NOK') + '"')}"/>`), 164) : 0));
    const styleId = (s) => {
      if (!s || !Object.keys(s).length) return 0;
      const key = JSON.stringify(s); if (xmap.has(key)) return xmap.get(key);
      let fontId = 0; if (s.b || s.i || s.u || s.fg) { fonts.push(`<font>${s.b ? '<b/>' : ''}${s.i ? '<i/>' : ''}${s.u ? '<u/>' : ''}<sz val="11"/>${s.fg ? `<color rgb="FF${s.fg.slice(1).toUpperCase()}"/>` : ''}<name val="Calibri"/></font>`); fontId = fonts.length - 1; }
      let fillId = 0; if (s.bg) { fills.push(`<fill><patternFill patternType="solid"><fgColor rgb="FF${s.bg.slice(1).toUpperCase()}"/><bgColor indexed="64"/></patternFill></fill>`); fillId = fills.length - 1; }
      const nf = fmtId(s.f || '');
      xfs.push(`<xf numFmtId="${nf}" fontId="${fontId}" fillId="${fillId}" borderId="0" xfId="0"${fontId ? ' applyFont="1"' : ''}${fillId ? ' applyFill="1"' : ''}${nf ? ' applyNumberFormat="1"' : ''}${s.a ? ` applyAlignment="1"><alignment horizontal="${s.a}"/></xf>` : '/>'}`);
      xmap.set(key, xfs.length - 1); return xfs.length - 1;
    };
    recalc();
    const sheetXml = S.book.sheets.map((sh, si) => {
      const rows = {};
      Object.entries(sh.cells).forEach(([k, ce]) => { const a = parseAddr(k); if (a) (rows[a.r] = rows[a.r] || []).push([a.c, k, ce]); });
      Object.keys(RH(sh)).forEach((r) => { rows[r] = rows[r] || []; });
      const cols = Object.entries(sh.colW).map(([c, w]) => `<col min="${+c + 1}" max="${+c + 1}" width="${((w - 5) / 7).toFixed(2)}" customWidth="1"/>`).join('');
      const data = Object.keys(rows).map(Number).sort((a, b2) => a - b2).map((r) => `<row r="${r + 1}"${RH(sh)[r] ? ` ht="${(RH(sh)[r] * 0.75).toFixed(2)}" customHeight="1"` : ''}>${rows[r].sort((a, b2) => a[0] - b2[0]).map(([c, k, ce]) => {
        const sId = styleId(ce.s), sa = sId ? ` s="${sId}"` : '', raw = String(ce.v ?? '');
        if (raw[0] === '=' && raw.length > 1) { const v = value(si, r, c); const cached = isErr(v) ? `<v>${X(v.err)}</v>` : typeof v === 'number' ? `<v>${v}</v>` : typeof v === 'boolean' ? `<v>${+v}</v>` : v == null ? '' : `<v>${X(v)}</v>`; const t = isErr(v) ? ' t="e"' : typeof v === 'string' ? ' t="str"' : typeof v === 'boolean' ? ' t="b"' : ''; return `<c r="${k}"${sa}${t}><f>${X(raw.slice(1))}</f>${cached}</c>`; }
        if (raw === '') return `<c r="${k}"${sa}/>`;
        const lit = ce.s && ce.s.f === 'text' ? raw : literal(raw);
        if (typeof lit === 'number') return `<c r="${k}"${sa}><v>${lit}</v></c>`;
        if (typeof lit === 'boolean') return `<c r="${k}"${sa} t="b"><v>${+lit}</v></c>`;
        return `<c r="${k}"${sa} t="inlineStr"><is><t xml:space="preserve">${X(raw)}</t></is></c>`;
      }).join('')}</row>`).join('');
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${si === S.si ? '<sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews>' : ''}<sheetFormatPr defaultRowHeight="15"/>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${data}</sheetData></worksheet>`;
    });
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.join('')}</numFmts>` : ''}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    const names = S.book.sheets.map((s) => s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet');
    const files = [
      ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`],
      ['docProps/app.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>The Windows Book</Application></Properties>`],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="${S.si}"/></bookViews><sheets>${names.map((n, i) => `<sheet name="${X(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
      ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ...sheetXml.map((x, i) => [`xl/worksheets/sheet${i + 1}.xml`, x]),
    ];
    files.splice(4, 0, ['xl/styles.xml', stylesXml]); // styles after the sheets were walked (styleId fills the lists)
    return T().zip.write(files);
  }
  // .csv / .tsv
  function readDelimited(text, ext) {
    const sep = ext === 'tsv' ? '\t' : (() => { const l = text.split('\n')[0] || ''; return (l.match(/;/g) || []).length > (l.match(/,/g) || []).length ? ';' : ','; })();
    const sh = blankSheet('Sheet1'); let r = 0, c = 0, cur = '', q2 = false;
    const put = () => { if (cur !== '') sh.cells[addr(r, c)] = { v: cur }; cur = ''; };
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q2) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q2 = false; } else cur += ch; continue; }
      if (ch === '"' && cur === '') q2 = true;
      else if (ch === sep) { put(); c++; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; put(); r++; c = 0; }
      else cur += ch;
    }
    put();
    return { sheets: [sh] };
  }
  function writeDelimited(sep) {
    recalc(); const sh = sheet(); let mr = -1, mc = -1;
    Object.keys(sh.cells).forEach((k) => { const a = parseAddr(k); mr = Math.max(mr, a.r); mc = Math.max(mc, a.c); });
    const rows = [];
    for (let r = 0; r <= mr; r++) { const row = []; for (let c = 0; c <= mc; c++) { const v = value(S.si, r, c); let s = v == null ? '' : isErr(v) ? v.err : typeof v === 'number' ? String(+v.toPrecision(15)) : String(v); if (s.includes(sep) || /["\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"'; row.push(s); } rows.push(row.join(sep)); }
    return rows.join('\r\n') + '\r\n';
  }

  async function confirmDrop() {
    if (!S.dirty || !Object.keys(sheet().cells).length) return true;
    const r = await T().ask('Leave this workbook?', [{ key: 'w', label: `${S.name} has changes that are not saved`, value: 'save', options: [['save', 'Save it first'], ['drop', 'Drop the changes'], ['keep', 'Keep working']] }], 'OK');
    if (!r || r.w === 'keep') return false;
    if (r.w === 'save') { await saveBook(false); return !S.dirty; }
    return true;
  }
  async function load(f) {
    try {
      const bk = f.b64 ? await readXlsx(T().b64ToBytes(f.b64)) : readDelimited(f.text, f.ext);
      Object.assign(S, { book: bk, si: 0, sel: { r: 0, c: 0, r2: 0, c2: 0 }, name: f.name, path: f.path || '', dirty: false, undo: [], redo: [] });
      PARSED.clear(); side.querySelector('.xl-fmt').value = f.ext === 'csv' || f.ext === 'tsv' ? f.ext : 'xlsx';
      T().save('twb-excel-draft', null); draw(); recent(); scroll.scrollTop = scroll.scrollLeft = 0;
    } catch (e) { T().toast('Could not open it: ' + (e.message || e), '!'); }
  }
  async function openBook() { if (!(await confirmDrop())) return; let f; try { f = await T().open('excel', '.xlsx,.csv,.tsv'); } catch (e) { return T().toast(String(e.message || e), '!'); } if (f) load(f); }
  async function newBook() { if (!(await confirmDrop())) return; Object.assign(S, { book: { sheets: [blankSheet('Sheet1')] }, si: 0, sel: { r: 0, c: 0, r2: 0, c2: 0 }, name: 'Workbook.xlsx', path: '', dirty: false, undo: [], redo: [] }); T().save('twb-excel-draft', null); draw(); }
  async function saveBook(as) {
    endEdit(true);
    const fmt = side.querySelector('.xl-fmt').value, base = S.name.replace(/\.[^.]+$/, '') || 'Workbook', name = `${base}.${fmt}`, same = S.path && S.path.toLowerCase().endsWith('.' + fmt);
    if (fmt !== 'xlsx' && S.book.sheets.length > 1) T().toast(`Only “${sheet().name}” goes into a .${fmt} file`, 'i');
    const o = { kind: 'excel', path: as || !same ? null : S.path, name, ext: [fmt] };
    try { if (fmt === 'xlsx') o.b64 = T().bytesToB64(await writeXlsx()); else o.text = '﻿' + writeDelimited(fmt === 'tsv' ? '\t' : ','); } catch (e) { return T().toast('Could not make the file: ' + (e.message || e), '!'); }
    let r; try { r = await T().saveFile(o); } catch (e) { return T().toast('Could not save: ' + (e.message || e), '!'); }
    if (!r) return;
    S.path = r.path || ''; S.name = r.name || name; S.dirty = false; T().save('twb-excel-draft', { book: S.book, name: S.name, path: S.path }); tabsBar(); recent(); T().toast(`Saved ${S.name}`, '✓');
  }
  function printBook() {
    recalc(); const sh = sheet(); let mr = 0, mc = 0;
    Object.keys(sh.cells).forEach((k) => { const a = parseAddr(k); mr = Math.max(mr, a.r); mc = Math.max(mc, a.c); });
    const host = document.createElement('div'); host.className = 'xl-printdoc';
    host.innerHTML = `<h3>${esc(S.name.replace(/\.[^.]+$/, ''))} — ${esc(sh.name)}</h3><table>${Array.from({ length: mr + 1 }, (_, r) => `<tr>${Array.from({ length: mc + 1 }, (_, c) => { const ce = cell(sh, r, c), s = (ce && ce.s) || {}, v = shown(S.si, r, c); return `<td style="${[s.b && 'font-weight:700', s.i && 'font-style:italic', s.u && 'text-decoration:underline', s.fg && 'color:' + s.fg, s.bg && 'background:' + s.bg, 'text-align:' + (s.a || (v.k === 'num' ? 'right' : 'left'))].filter(Boolean).join(';')}">${esc(v.t)}</td>`; }).join('')}</tr>`).join('')}</table>`;
    window.TwbPrint(host);
  }
  async function recent() {
    if (!side) return; const el = side.querySelector('.xl-recent'), a = T().api();
    const list = a ? await a.recent('excel').catch(() => []) : [];
    el.innerHTML = list.length ? list.slice(0, 8).map((f) => `<div class="sw-li ${f.exists ? '' : 'gone'}" data-path="${esc(f.path)}" title="${esc(f.path)}"><span class="sw-lin">${esc(f.name)}</span><button class="ico sm" data-forget="${esc(f.path)}" title="Remove from the list">×</button></div>`).join('') : '<p class="sw-empty">Workbooks you open show here.</p>';
  }

  function mount(L, R) {
    box = R.querySelector('.xl-box'); side = L.querySelector('.xl-side'); if (!box || !side) return;
    grid = q('.xl-grid'); scroll = q('.xl-scroll'); input = q('.xl-in'); fbar = q('.xl-formula');
    const d = T().load('twb-excel-draft', null);
    if (d && d.book && d.book.sheets && !S.dirty && S.name === 'Workbook.xlsx' && !Object.keys(sheet().cells).length) { S.book = d.book; S.name = d.name || S.name; S.path = d.path || ''; S.dirty = true; S.si = 0; }
    side.querySelector('.xl-cur').value = T().load('twb-excel-cur', 'NOK');
    let dragging = false;
    scroll.addEventListener('mousedown', (e) => {
      const t = e.target.closest('td'), ch = e.target.closest('th[data-ch]'), rh = e.target.closest('th[data-rh]'), rs = e.target.closest('[data-rs]'), rr = e.target.closest('[data-rrs]');
      if (rr) { // drag a row taller or shorter
        e.preventDefault(); const r = +rr.dataset.rrs, y0 = e.clientY, tr = rr.closest('tr'), h0 = RH(sheet())[r] || tr.getBoundingClientRect().height / (parseFloat(getComputedStyle(document.documentElement).zoom) || 1);
        const mv = (ev) => { const v = Math.round(Math.max(14, Math.min(400, h0 + (ev.clientY - y0)))); RH(sheet())[r] = v; tr.style.height = v + 'px'; tr.firstElementChild.style.height = v + 'px'; };
        const upf = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', upf); dirty(); }; addEventListener('mousemove', mv); addEventListener('mouseup', upf); return;
      }
      if (rs) { e.preventDefault(); const c = +rs.dataset.rs, x0 = e.clientX, w0 = sheet().colW[c] || 90; const mv = (ev) => { sheet().colW[c] = Math.max(24, w0 + (ev.clientX - x0)); grid.querySelectorAll('col')[c + 1].style.width = sheet().colW[c] + 'px'; fitWidth(); }; const upf = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', upf); dirty(); }; addEventListener('mousemove', mv); addEventListener('mouseup', upf); return; }
      if (S.edit && fbar.value.startsWith('=') === false && input.value.startsWith('=') && t) { // click a cell while typing a formula: put its address in
        e.preventDefault(); const a = addr(+t.dataset.r, +t.dataset.c); input.setRangeText(a, input.selectionStart, input.selectionEnd, 'end'); return;
      }
      if (S.edit) endEdit(true);
      if (t) { e.preventDefault(); scroll.focus({ preventScroll: true }); go(+t.dataset.r, +t.dataset.c, e.shiftKey); dragging = true; }
      else if (ch) { e.preventDefault(); const c = +ch.dataset.ch; S.sel = { r: 0, c, r2: sheet().rows - 1, c2: c }; paintSel(); }
      else if (rh) { e.preventDefault(); const r = +rh.dataset.rh; S.sel = { r, c: 0, r2: r, c2: sheet().cols - 1 }; paintSel(); }
    });
    scroll.addEventListener('mouseover', (e) => { if (!dragging || !(e.buttons & 1)) return (dragging = false); const t = e.target.closest('td'); if (t) { S.sel.r2 = +t.dataset.r; S.sel.c2 = +t.dataset.c; paintSel(); } });
    addEventListener('mouseup', () => { dragging = false; }, window.TwbPage.life());
    scroll.addEventListener('dblclick', (e) => { if (e.target.closest('td')) startEdit('', true); });
    scroll.addEventListener('scroll', () => { const sh = sheet(); if (scroll.scrollTop + scroll.clientHeight > scroll.scrollHeight - 60) { sh.rows += 100; draw(); } if (scroll.scrollLeft + scroll.clientWidth > scroll.scrollWidth - 60 && sh.cols < 702) { sh.cols += 10; draw(); } });
    scroll.addEventListener('keydown', (e) => {
      if (e.target === input) return;
      const k = e.key, ctrl = e.ctrlKey || e.metaKey, { r, c } = S.sel, ext = e.shiftKey;
      const er = ext ? S.sel.r2 : r, ec = ext ? S.sel.c2 : c;
      const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
      if (mv) { e.preventDefault(); return go(er + mv[0] * (ctrl ? 20 : 1), ec + mv[1] * (ctrl ? 10 : 1), ext); }
      if (k === 'Enter') { e.preventDefault(); return go(r + (e.shiftKey ? -1 : 1), c); }
      if (k === 'Tab') { e.preventDefault(); return go(r, c + (e.shiftKey ? -1 : 1)); }
      if (k === 'PageDown' || k === 'PageUp') { e.preventDefault(); return go(r + (k === 'PageDown' ? 25 : -25), c, ext); }
      if (k === 'Home') { e.preventDefault(); return go(ctrl ? 0 : r, 0, ext); }
      if (k === 'F2') { e.preventDefault(); return startEdit('', true); }
      if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); const g = selRange(), list = []; for (let rr = g.r1; rr <= g.r2; rr++) for (let cc = g.c1; cc <= g.c2; cc++) { const ce = cell(sheet(), rr, cc); if (ce) list.push([S.si, addr(rr, cc), ce.s ? { ...ce, v: '' } : null]); } return list.length && change(list); }
      if (ctrl) {
        const kk = k.toLowerCase(), map = { z: () => undoRedo(S.undo, S.redo), y: () => undoRedo(S.redo, S.undo), c: () => copy(false), x: () => copy(true), v: paste, b: () => styleSel((s) => { s.b = s.b ? 0 : 1; }), i: () => styleSel((s) => { s.i = s.i ? 0 : 1; }), u: () => styleSel((s) => { s.u = s.u ? 0 : 1; }), d: () => fill(true), r: () => fill(false), a: () => { S.sel = { r: 0, c: 0, r2: sheet().rows - 1, c2: sheet().cols - 1 }; paintSel(); }, s: () => saveBook(e.shiftKey), o: openBook, p: printBook };
        if (map[kk]) { e.preventDefault(); e.stopPropagation(); map[kk](); }
        return;
      }
      if (k.length === 1 && !e.altKey) { e.preventDefault(); startEdit(k, false); }
    });
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.altKey) { e.preventDefault(); endEdit(true, [e.shiftKey ? -1 : 1, 0]); }
      else if (e.key === 'Enter' && e.altKey) { e.preventDefault(); input.setRangeText('\n', input.selectionStart, input.selectionEnd, 'end'); }
      else if (e.key === 'Tab') { e.preventDefault(); endEdit(true, [0, e.shiftKey ? -1 : 1]); }
      else if (e.key === 'Escape') { e.preventDefault(); endEdit(false); }
    });
    input.addEventListener('input', () => { fbar.value = input.value; });
    input.addEventListener('blur', () => setTimeout(() => { if (S.edit && document.activeElement !== input && document.activeElement !== fbar) endEdit(true); }, 120));
    fbar.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); setValue(S.sel.r, S.sel.c, fbar.value); scroll.focus({ preventScroll: true }); go(S.sel.r + 1, S.sel.c); } if (e.key === 'Escape') { fbar.value = (cell(sheet(), S.sel.r, S.sel.c) || {}).v || ''; scroll.focus(); } });
    fbar.addEventListener('input', () => { if (S.edit) input.value = fbar.value; });
    box.addEventListener('click', (e) => {
      const t = e.target, bb = t.closest('.xl-b');
      if (bb) {
        const k = bb.dataset.k;
        if (k === 'undo') return undoRedo(S.undo, S.redo); if (k === 'redo') return undoRedo(S.redo, S.undo);
        if (k === 'sum') return autosum();
        if (k === 'nofill') return styleSel((s) => { Object.keys(s).forEach((x) => delete s[x]); });
        if (['b', 'i', 'u'].includes(k)) { const on = !((cell(sheet(), S.sel.r, S.sel.c) || {}).s || {})[k]; return styleSel((s) => { s[k] = on ? 1 : 0; }); }
        if (k[0] === 'a') return styleSel((s) => { s.a = { l: 'left', c: 'center', r: 'right' }[k[1]]; });
      }
      if (t.closest('.sw-fullbtn')) return T().full(box);
      const tab = t.closest('.xl-tab'); if (tab) { endEdit(true); S.si = +tab.dataset.si; S.sel = { r: 0, c: 0, r2: 0, c2: 0 }; return draw(); }
      if (t.closest('.xl-addsheet')) { whole(); let n = S.book.sheets.length + 1; while (S.book.sheets.some((s) => s.name === 'Sheet' + n)) n++; S.book.sheets.push(blankSheet('Sheet' + n)); S.si = S.book.sheets.length - 1; dirty(); return draw(); }
    });
    box.addEventListener('dblclick', async (e) => { const tab = e.target.closest('.xl-tab'); if (!tab) return; const sh = S.book.sheets[+tab.dataset.si]; const r = await T().ask('Rename the sheet', [{ key: 'n', label: 'Name', value: sh.name }], 'Rename'); if (r && r.n.trim()) { whole(); sh.name = r.n.trim().slice(0, 31); dirty(); tabsBar(); } });
    box.addEventListener('contextmenu', (e) => {
      const tab = e.target.closest('.xl-tab');
      if (tab) {
        e.preventDefault(); const i = +tab.dataset.si;
        return T().menu(e.clientX, e.clientY, [['Rename…', () => tab.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))], ['Copy this sheet', () => { whole(); const c = JSON.parse(JSON.stringify(S.book.sheets[i])); c.name = (c.name + ' (2)').slice(0, 31); S.book.sheets.splice(i + 1, 0, c); S.si = i + 1; dirty(); draw(); }],
          ['Move left', () => { if (!i) return; whole(); const [s] = S.book.sheets.splice(i, 1); S.book.sheets.splice(i - 1, 0, s); S.si = i - 1; dirty(); draw(); }, { disabled: !i }],
          ['Move right', () => { if (i >= S.book.sheets.length - 1) return; whole(); const [s] = S.book.sheets.splice(i, 1); S.book.sheets.splice(i + 1, 0, s); S.si = i + 1; dirty(); draw(); }, { disabled: i >= S.book.sheets.length - 1 }], '-',
          ['Delete this sheet', () => { if (S.book.sheets.length < 2) return; whole(); S.book.sheets.splice(i, 1); S.si = Math.max(0, Math.min(S.si, S.book.sheets.length - 1)); dirty(); draw(); T().toast('Sheet deleted — Ctrl+Z brings it back', '🗑'); }, { disabled: S.book.sheets.length < 2 }]]);
      }
      const t = e.target.closest('td'); if (!t) return;
      e.preventDefault();
      const r = +t.dataset.r, c = +t.dataset.c, g = selRange();
      if (r < g.r1 || r > g.r2 || c < g.c1 || c > g.c2) go(r, c);
      T().menu(e.clientX, e.clientY, [['Cut', () => copy(true), { kbd: 'Ctrl+X' }], ['Copy', () => copy(false), { kbd: 'Ctrl+C' }], ['Paste', paste, { kbd: 'Ctrl+V' }], '-',
        ['Insert a row above', () => insDel('row', false)], ['Insert a column to the left', () => insDel('col', false)], ['Delete the row', () => insDel('row', true)], ['Delete the column', () => insDel('col', true)], '-',
        ['Sort A → Z', () => sortSel(1)], ['Sort Z → A', () => sortSel(-1)], '-', ['Clear', () => scroll.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))]]);
    });
    box.addEventListener('input', (e) => {
      if (e.target.classList.contains('xl-fg')) styleSel((s) => { s.fg = e.target.value; });
      if (e.target.classList.contains('xl-bg')) styleSel((s) => { s.bg = e.target.value; });
    });
    box.addEventListener('change', (e) => { if (e.target.classList.contains('xl-nf')) { const v = e.target.value; styleSel((s) => { if (v) s.f = v; else delete s.f; }); scroll.focus({ preventScroll: true }); } });
    side.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.closest('.xl-new')) return newBook();
      if (t.closest('.xl-open')) return openBook();
      if (t.closest('.xl-saveas')) return saveBook(true);
      if (t.closest('.xl-save')) return saveBook(false);
      if (t.closest('.xl-print')) return printBook();
      const ins = t.closest('.xl-ins'); if (ins) return insDel(ins.dataset.w, false);
      const del = t.closest('.xl-delrc'); if (del) return insDel(del.dataset.w, true);
      const so = t.closest('.xl-sort'); if (so) return sortSel(+so.dataset.d);
      if (t.closest('.xl-filld')) return fill(true);
      if (t.closest('.xl-fillr')) return fill(false);
      const fg = t.closest('[data-forget]'); if (fg) return T().api().forget('excel', fg.dataset.forget).then(recent);
      const rc = t.closest('.xl-recent .sw-li'); if (rc) { if (!(await confirmDrop())) return; return T().api().reopen('excel', rc.dataset.path).then(load).catch((er) => T().toast(String(er.message || er), '!')); }
    });
    side.addEventListener('change', (e) => { if (e.target.classList.contains('xl-cur')) { T().save('twb-excel-cur', e.target.value); draw(); } });
    box.addEventListener('dragover', (e) => e.preventDefault());
    box.addEventListener('drop', async (e) => { e.preventDefault(); const f = [...(e.dataTransfer.files || [])][0]; if (!f || !(await confirmDrop())) return; const ext = (f.name.split('.').pop() || '').toLowerCase(); load(ext === 'xlsx' ? { name: f.name, ext, b64: T().bytesToB64(new Uint8Array(await f.arrayBuffer())) } : { name: f.name, ext, text: await f.text() }); });
    draw(); recent();
  }
  function shownFn(on) { if (on && scroll) setTimeout(() => scroll.focus({ preventScroll: true }), 60); }
  (window.SoftTools = window.SoftTools || {}).excel = { left, right, mount, shown: shownFn, _eval: (f) => { recalc(); try { return ev(parse(tokenize(f)), S.si); } catch (e) { return e; } }, _write: () => writeXlsx(), _read: (b) => readXlsx(b) };
})();
