/* =========================================================
   Software › Coding — the book's own code editor
   Tabs for open files, line numbers, colours for 25 languages, find & replace
   (match case, whole word, regular expressions), go to line, comment lines,
   indent, word wrap, encodings and line endings kept as the file had them.
   Unsaved work is kept in the book, so nothing is lost when you close it.
   ========================================================= */
(function () {
  const T = () => window.TwbSoft;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- languages ---------- */
  const W = (s) => new Set(s.split(' '));
  const C_KW = 'if else for while do switch case default break continue return goto sizeof typedef struct union enum const static extern volatile register inline';
  const LANGS = {
    txt: { name: 'Plain text', ext: ['txt', 'log', 'nfo'] },
    js: { name: 'JavaScript', ext: ['js', 'mjs', 'cjs', 'jsx'], line: '//', block: ['/*', '*/'], str: '"\'`', kw: W('var let const function return if else for while do switch case default break continue new delete typeof instanceof in of class extends super this import export from as async await yield try catch finally throw null undefined true false void static get set'), ty: W('Object Array String Number Boolean Promise Map Set Math JSON Date RegExp Error window document console') },
    ts: { name: 'TypeScript', ext: ['ts', 'tsx', 'mts'], line: '//', block: ['/*', '*/'], str: '"\'`', kw: W('var let const function return if else for while do switch case default break continue new delete typeof instanceof in of class extends implements interface type enum namespace module declare abstract public private protected readonly super this import export from as async await yield try catch finally throw null undefined true false void static get set keyof is'), ty: W('string number boolean any unknown never object Object Array Promise Record Partial') },
    json: { name: 'JSON', ext: ['json', 'jsonc', 'webmanifest'], line: '//', block: ['/*', '*/'], str: '"', kw: W('true false null') },
    html: { name: 'HTML', ext: ['html', 'htm', 'xhtml', 'vue', 'svelte'], markup: true },
    xml: { name: 'XML', ext: ['xml', 'svg', 'xaml', 'csproj', 'props', 'plist', 'config', 'resx'], markup: true },
    css: { name: 'CSS', ext: ['css', 'scss', 'less'], line: '//', block: ['/*', '*/'], str: '"\'', css: true, kw: W('important media import supports keyframes font-face root hover focus active before after not nth-child var calc') },
    py: { name: 'Python', ext: ['py', 'pyw', 'pyi'], line: '#', str: '"\'', triple: true, kw: W('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield None True False self match case'), ty: W('int float str list dict set tuple bool bytes object print len range open') },
    rs: { name: 'Rust', ext: ['rs'], line: '//', block: ['/*', '*/'], str: '"', kw: W('as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while'), ty: W('i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str String Vec Option Result Box Some None Ok Err') },
    c: { name: 'C', ext: ['c', 'h'], line: '//', block: ['/*', '*/'], str: '"\'', pre: true, kw: W(C_KW + ' NULL true false'), ty: W('int char float double long short unsigned signed void bool size_t') },
    cpp: { name: 'C++', ext: ['cpp', 'cc', 'cxx', 'hpp', 'hh', 'hxx', 'ino'], line: '//', block: ['/*', '*/'], str: '"\'', pre: true, kw: W(C_KW + ' class public private protected virtual override template typename namespace using new delete this try catch throw nullptr true false auto constexpr operator friend explicit'), ty: W('int char float double long short unsigned signed void bool size_t std string vector map') },
    cs: { name: 'C#', ext: ['cs', 'csx'], line: '//', block: ['/*', '*/'], str: '"\'', pre: true, kw: W('abstract as base break case catch class const continue default delegate do else enum event explicit extern false finally fixed for foreach get set if implicit in interface internal is lock namespace new null operator out override params private protected public readonly ref return sealed sizeof static struct switch this throw true try typeof using virtual void volatile while async await var record init'), ty: W('int long short byte bool char double float decimal string object dynamic List Dictionary Task') },
    java: { name: 'Java', ext: ['java', 'kt', 'kts', 'gradle'], line: '//', block: ['/*', '*/'], str: '"\'', kw: W('abstract assert break case catch class const continue default do else enum extends final finally for if implements import instanceof interface native new package private protected public return static super switch synchronized this throw throws try void volatile while true false null var fun val when object'), ty: W('int long short byte boolean char double float String Object List Map') },
    go: { name: 'Go', ext: ['go'], line: '//', block: ['/*', '*/'], str: '"\'`', kw: W('break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false'), ty: W('int int8 int16 int32 int64 uint uint8 uint32 uint64 float32 float64 string bool byte rune error') },
    php: { name: 'PHP', ext: ['php'], line: '//', block: ['/*', '*/'], str: '"\'', kw: W('abstract and array as break case catch class clone const continue declare default do echo else elseif empty extends final finally fn for foreach function global if implements include interface isset list namespace new or print private protected public require return static switch throw trait try unset use var while null true false') },
    rb: { name: 'Ruby', ext: ['rb'], line: '#', str: '"\'', kw: W('alias and begin break case class def defined do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield require') },
    lua: { name: 'Lua', ext: ['lua'], line: '--', block: ['--[[', ']]'], str: '"\'', kw: W('and break do else elseif end false for function goto if in local nil not or repeat return then true until while') },
    sql: { name: 'SQL', ext: ['sql'], line: '--', block: ['/*', '*/'], str: '\'"', nocase: true, kw: W('select from where and or not insert into values update set delete create table drop alter add index view join left right inner outer on as group by order having limit offset distinct union all null is in like between case when then else end primary key foreign references default exists') },
    ps1: { name: 'PowerShell', ext: ['ps1', 'psm1', 'psd1'], line: '#', block: ['<#', '#>'], str: '"\'', nocase: true, vars: true, kw: W('begin break catch class continue data do dynamicparam else elseif end exit filter finally for foreach from function if in param process return switch throw trap try until using while $true $false $null') },
    sh: { name: 'Shell', ext: ['sh', 'bash', 'zsh'], line: '#', str: '"\'', vars: true, kw: W('if then else elif fi for while do done case esac in function return exit export local echo') },
    bat: { name: 'Batch', ext: ['bat', 'cmd'], line: '::', str: '"', nocase: true, vars: true, kw: W('echo set if else goto call exit for in do not exist defined errorlevel setlocal endlocal pause rem start cd') },
    ini: { name: 'INI / config', ext: ['ini', 'cfg', 'conf', 'inf', 'reg', 'toml', 'properties', 'env'], line: ';', ini: true },
    yaml: { name: 'YAML', ext: ['yaml', 'yml'], line: '#', str: '"\'', ini: true, kw: W('true false null yes no on off') },
    md: { name: 'Markdown', ext: ['md', 'markdown'], md: true },
    csv: { name: 'CSV', ext: ['csv', 'tsv'], str: '"' },
  };
  const langOf = (name) => { const e = (String(name).split('.').pop() || '').toLowerCase(); return Object.keys(LANGS).find((k) => LANGS[k].ext.includes(e)) || 'txt'; };

  /* ---------- colouring: html per line (no span crosses a line) ---------- */
  function highlight(src, lk) {
    const L = LANGS[lk] || LANGS.txt;
    const out = [];
    const push = (cls, s) => { if (!s) return; const e = esc(s); out.push(cls ? e.split('\n').map((p) => (p ? `<i class="c-${cls}">${p}</i>` : '')).join('\n') : e); };
    if (lk === 'txt' || src.length > 600000) { push('', src); return out.join(''); }
    if (L.markup) {
      const re = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<[!?]?\/?[\w:.-]*|>|\/>|&[#\w]+;/g;
      let i = 0, m, inTag = false;
      const attrs = (s) => { // inside a tag: names, = and "values"
        const r = /("[^"]*"?|'[^']*'?)|([\w:.-]+)|(\s+|=|[^\s\w"'=]+)/g; let x;
        while ((x = r.exec(s))) push(x[1] ? 'str' : x[2] ? 'attr' : '', x[0]);
      };
      while ((m = re.exec(src))) {
        const before = src.slice(i, m.index);
        if (inTag) attrs(before); else push('', before);
        const t = m[0];
        if (t.startsWith('<!--')) push('com', t);
        else if (t.startsWith('<![CDATA[')) push('str', t);
        else if (t.startsWith('&')) push('num', t);
        else if (t === '>' || t === '/>') { push(inTag ? 'tag' : '', t); inTag = false; }
        else { push('tag', t); inTag = true; }
        i = re.lastIndex;
      }
      if (inTag) attrs(src.slice(i)); else push('', src.slice(i));
      return out.join('');
    }
    if (L.md) {
      src.split('\n').forEach((ln, n) => {
        if (n) out.push('\n');
        if (/^#{1,6}\s/.test(ln)) return push('kw', ln);
        if (/^\s*```/.test(ln)) return push('com', ln);
        if (/^\s*>/.test(ln)) return push('com', ln);
        const lead = ln.match(/^\s*([-*+]|\d+\.)\s/); let rest = ln;
        if (lead) { push('num', lead[0]); rest = ln.slice(lead[0].length); }
        const r = /(`[^`]+`)|(\*\*[^*]+\*\*|__[^_]+__)|(\[[^\]]*\]\([^)]*\))|([^`*_[]+|.)/g; let x;
        while ((x = r.exec(rest))) push(x[1] ? 'str' : x[2] ? 'ty' : x[3] ? 'fn' : '', x[0]);
      });
      return out.join('');
    }
    let i = 0;
    const n = src.length, kw = L.kw, ty = L.ty, word = /[A-Za-z_$][\w$]*/y, num = /(?:0x[\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)[a-zA-Z]*/y;
    let lineStart = true;
    while (i < n) {
      const c = src[i];
      if (c === '\n') { out.push('\n'); i++; lineStart = true; continue; }
      if (L.ini && lineStart) {
        const end = src.indexOf('\n', i); const ln = src.slice(i, end < 0 ? n : end);
        const t = ln.trimStart();
        if (t.startsWith('[')) { push('kw', ln); i += ln.length; continue; }
        if (t.startsWith(';') || t.startsWith('#')) { push('com', ln); i += ln.length; continue; }
        const k = ln.match(/^(\s*-?\s*)([^=:#;]+?)(\s*[=:])/);
        if (k) { push('', k[1]); push('attr', k[2]); push('', k[3]); i += k[0].length; lineStart = false; continue; }
      }
      if (L.pre && lineStart && /^\s*#/.test(src.slice(i, i + 40))) { const end = src.indexOf('\n', i); const ln = src.slice(i, end < 0 ? n : end); push('pre', ln); i += ln.length; continue; }
      if (c !== ' ' && c !== '\t') lineStart = false;
      if (L.block && src.startsWith(L.block[0], i)) { const e = src.indexOf(L.block[1], i + L.block[0].length); const j = e < 0 ? n : e + L.block[1].length; push('com', src.slice(i, j)); i = j; continue; }
      if (L.line && src.startsWith(L.line, i) && !(lk === 'bat' && false)) { const e = src.indexOf('\n', i); const j = e < 0 ? n : e; push('com', src.slice(i, j)); i = j; continue; }
      if (lk === 'bat' && /^rem\b/i.test(src.slice(i, i + 4)) && /(^|\n)\s*$/.test(src.slice(Math.max(0, i - 20), i))) { const e = src.indexOf('\n', i); const j = e < 0 ? n : e; push('com', src.slice(i, j)); i = j; continue; }
      if (L.str && L.str.includes(c)) {
        if (L.triple && src.startsWith(c + c + c, i)) { const e = src.indexOf(c + c + c, i + 3); const j = e < 0 ? n : e + 3; push('str', src.slice(i, j)); i = j; continue; }
        let j = i + 1;
        while (j < n && src[j] !== c && !(src[j] === '\n' && c !== '`')) j += src[j] === '\\' && lk !== 'bat' && lk !== 'ps1' ? 2 : 1;
        if (lk === 'rs' && c === "'" && j - i > 3) { push('', c); i++; continue; } // a Rust lifetime, not a char
        j = Math.min(n, j + 1); push('str', src.slice(i, j)); i = j; continue;
      }
      if (L.vars && (c === '$' || c === '%')) { const m = /[$%][\w:{}]+%?/y; m.lastIndex = i; const x = m.exec(src); if (x && x[0].length > 1) { push('var', x[0]); i += x[0].length; continue; } }
      if (/\d/.test(c) && !/[\w$]/.test(src[i - 1] || '')) { num.lastIndex = i; const x = num.exec(src); if (x) { push('num', x[0]); i += x[0].length; continue; } }
      if (L.css && (c === '#' || c === '.') && /[\w-]/.test(src[i + 1] || '') && !/\d/.test(src[i + 1])) { const m = /[#.][\w-]+/y; m.lastIndex = i; const x = m.exec(src); push(c === '#' && /^#[\da-f]{3,8}$/i.test(x[0]) ? 'num' : 'attr', x[0]); i += x[0].length; continue; }
      if (/[A-Za-z_$@]/.test(c)) {
        word.lastIndex = c === '@' ? i + 1 : i; const x = word.exec(src);
        if (!x) { push('', c); i++; continue; }
        const w = (c === '@' ? '@' : '') + x[0], wl = L.nocase ? w.toLowerCase() : w;
        const after = src.slice(i + w.length, i + w.length + 2).trimStart()[0];
        let cls = '';
        if (kw && (kw.has(wl) || kw.has(w.replace(/^@/, '')))) cls = 'kw';
        else if (ty && ty.has(w)) cls = 'ty';
        else if (after === '(' || (lk === 'rs' && after === '!')) cls = 'fn';
        else if (L.css && after === ':') cls = 'attr';
        else if (/^[A-Z][a-z]/.test(w) && lk !== 'sql' && lk !== 'csv') cls = 'ty';
        push(cls, w); i += w.length; continue;
      }
      if (lk === 'csv' && (c === ',' || c === '\t' || c === ';')) { push('kw', c); i++; continue; }
      push(/[{}()[\];,]/.test(c) ? 'pun' : /[=+\-*/<>!&|^~?:%]/.test(c) ? 'op' : '', c); i++;
    }
    return out.join('');
  }

  /* ---------- documents ---------- */
  const save = (k, v) => T().save(k, v), load = (k, d) => T().load(k, d);
  const S = { opt: Object.assign({ fs: 14, tab: 4, spaces: true, wrap: false, hl: true, font: 'Consolas', nums: true, curl: true, pairs: true, trim: false, finalnl: false, autosave: false, look: 'book' }, load('twb-code-opt', {})), docs: [], cur: '', find: { open: false, rep: false, q: '', r: '', case: false, word: false, re: false } };
  let uidN = 0; const uid = () => 'd' + Date.now().toString(36) + (uidN++);
  function newDoc(o) {
    const n = S.docs.filter((d) => /^Untitled/.test(d.name)).length + 1;
    const d = Object.assign({ id: uid(), name: 'Untitled ' + n, path: '', text: '', saved: '', lang: 'txt', enc: 'UTF-8', eol: 'CRLF', sel: [0, 0], top: 0 }, o || {});
    S.docs.push(d); S.cur = d.id; persist(); return d;
  }
  const cur = () => S.docs.find((d) => d.id === S.cur) || S.docs[0];
  const dirty = (d) => d.text !== d.saved;
  let pT = 0;
  function persist() {
    clearTimeout(pT);
    pT = setTimeout(() => {
      let size = 0;
      const list = S.docs.map((d) => {
        const keep = dirty(d) || !d.path; size += keep ? d.text.length : 0;
        return { id: d.id, name: d.name, path: d.path, lang: d.lang, enc: d.enc, eol: d.eol, sel: d.sel, top: d.top, text: keep ? d.text : null, saved: keep ? d.saved : null };
      });
      if (size < 3.5e6) save('twb-code-docs', { cur: S.cur, list });
    }, 400);
  }
  function restore() {
    const st = load('twb-code-docs', null);
    if (st && st.list && st.list.length) {
      S.docs = st.list.map((d) => ({ ...d, text: d.text ?? '', saved: d.saved ?? '', lazy: d.text == null }));
      S.cur = st.cur;
    }
    if (!S.docs.length) newDoc();
  }

  /* ---------- the panels ---------- */
  function left() {
    return `<section class="pane only-code sw-side cd-side">
      <div class="sw-btnrow"><button class="gold-btn sm cd-new" title="New file (Ctrl+N)">＋ New</button><button class="chip cd-open" title="Open a file (Ctrl+O)">Open…</button><button class="chip cd-save" title="Save (Ctrl+S)">Save</button><button class="chip cd-saveas" title="Save as (Ctrl+Shift+S)">Save as…</button></div>
      <h4 class="sw-h">Open files</h4><div class="cd-files sw-list"></div>
      <h4 class="sw-h">This file</h4>
      <div class="frm two cd-this">
        <label>Language<select class="cd-lang">${Object.entries(LANGS).map(([k, l]) => `<option value="${k}">${l.name}</option>`).join('')}</select></label>
        <label>Encoding<select class="cd-enc">${['UTF-8', 'UTF-8 BOM', 'UTF-16 LE', 'UTF-16 BE', 'ANSI'].map((e) => `<option>${e}</option>`).join('')}</select></label>
        <label>Line endings<select class="cd-eol"><option value="CRLF">Windows (CRLF)</option><option value="LF">Unix (LF)</option></select></label>
        <label>Tab size<select class="cd-tab">${[2, 4, 8].map((t) => `<option value="${t}">${t}</option>`).join('')}</select></label>
      </div>
      <h4 class="sw-h">Editor</h4>
      <div class="frm cd-opts">
        <label>Text size <input type="range" class="cd-fs" min="10" max="24" step="1"></label>
      </div>
      <div class="frm two cd-this">
        <label>Font<select class="cd-font">${['Consolas', 'Cascadia Mono', 'Cascadia Code', 'Courier New', 'Lucida Console', 'JetBrains Mono', 'Fira Code'].map((f) => `<option>${f}</option>`).join('')}</select></label>
        <label>Look<select class="cd-look"><option value="book">The book</option><option value="dark">Dark</option><option value="light">Light</option><option value="contrast">High contrast</option></select></label>
      </div>
      <div class="cd-checks">
        <label class="sw-check"><input type="checkbox" class="cd-opt" data-o="wrap"> Word wrap</label>
        <label class="sw-check"><input type="checkbox" class="cd-opt" data-o="spaces"> Indent with spaces</label>
        <label class="sw-check"><input type="checkbox" class="cd-opt" data-o="hl"> Colours</label>
        <label class="sw-check"><input type="checkbox" class="cd-opt" data-o="nums"> Line numbers</label>
        <label class="sw-check"><input type="checkbox" class="cd-opt" data-o="curl"> Mark the line you are on</label>
        <label class="sw-check"><input type="checkbox" class="cd-opt" data-o="pairs"> Close brackets and quotes</label>
        <label class="sw-check"><input type="checkbox" class="cd-opt" data-o="trim"> Remove spaces at line ends on save</label>
        <label class="sw-check"><input type="checkbox" class="cd-opt" data-o="finalnl"> End the file with a new line</label>
        <label class="sw-check"><input type="checkbox" class="cd-opt" data-o="autosave"> Save by itself (files with a place on disk)</label>
      </div>
      <h4 class="sw-h">Tools</h4>
      <div class="cd-tools">${[['sort', 'Sort lines'], ['dedupe', 'Remove duplicate lines'], ['upper', 'UPPERCASE'], ['lower', 'lowercase'], ['title', 'Title Case'], ['json', 'Tidy JSON'], ['minjson', 'Squash JSON'], ['tabs2sp', 'Tabs → spaces'], ['sp2tabs', 'Spaces → tabs'], ['trimall', 'Trim line ends'], ['join', 'Join lines'], ['count', 'Count words']].map(([k, n]) => `<button class="chip cd-tool" data-t="${k}">${n}</button>`).join('')}</div>
      <h4 class="sw-h">History <button class="ico sm cd-snap" title="Keep a copy of this file now">📸</button></h4>
      <div class="cd-hist sw-list"></div>
      <h4 class="sw-h">Recent</h4><div class="cd-recent sw-list"></div>
      <p class="sw-tip">Ctrl+F find · Ctrl+H replace · Ctrl+G go to line · Ctrl+/ comment · Ctrl+D copy line · Tab / Shift+Tab indent</p>
    </section>`;
  }
  function right() {
    return `<section class="pane grow only-code sw-work cd-box">
      <div class="sw-bar cd-bar"><div class="cd-tabs"></div><button class="ico cd-plus" title="New file">＋</button><button class="ico sw-fullbtn" title="Full page — use both pages">⤢</button></div>
      <div class="cd-find" hidden>
        <div class="cd-frow"><input class="cd-q" placeholder="Find" spellcheck="false"><span class="cd-count"></span>
          <button class="ico cd-o" data-o="case" title="Match case">Aa</button><button class="ico cd-o" data-o="word" title="Whole word">ab</button><button class="ico cd-o" data-o="re" title="Regular expression">.*</button>
          <button class="ico cd-prev" title="Previous (Shift+F3)">↑</button><button class="ico cd-next" title="Next (F3)">↓</button><button class="ico cd-rtog" title="Replace (Ctrl+H)">⇄</button><button class="ico cd-fx" title="Close (Esc)">×</button></div>
        <div class="cd-frow cd-rrow" hidden><input class="cd-r" placeholder="Replace with" spellcheck="false"><button class="chip sm cd-rep">Replace</button><button class="chip sm cd-repall">Replace all</button></div>
      </div>
      <div class="cd-ed"><div class="cd-gut"><div class="cd-gin"></div></div><div class="cd-view"><div class="cd-cur"></div><pre class="cd-hl" aria-hidden="true"></pre><textarea class="cd-ta" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea></div></div>
      <div class="sw-status cd-status"></div>
    </section>`;
  }

  /* ---------- the editor ---------- */
  let box = null, side = null, ta, pre, gin, view, curEl, shown = false;
  const q = (c) => box.querySelector(c);
  const lineH = () => Math.round(S.opt.fs * 1.5);
  function applyOpt() {
    if (!box) return;
    box.style.setProperty('--cd-fs', S.opt.fs + 'px'); box.style.setProperty('--cd-lh', lineH() + 'px'); box.style.setProperty('--cd-tab', S.opt.tab);
    box.classList.toggle('cd-wrapon', !!S.opt.wrap); ta.wrap = S.opt.wrap ? 'soft' : 'off';
    box.style.setProperty('--cd-font', `"${S.opt.font}", Consolas, "Cascadia Mono", "Courier New", monospace`);
    box.dataset.look = S.opt.look; box.classList.toggle('cd-nonums', !S.opt.nums); box.classList.toggle('cd-nocur', !S.opt.curl);
    save('twb-code-opt', S.opt); paint();
  }
  let rq = 0;
  function paint() { cancelAnimationFrame(rq); rq = requestAnimationFrame(paintNow); }
  function paintNow() {
    const d = cur(); if (!d || !box) return;
    const lines = d.text.split('\n');
    const html = S.opt.hl ? highlight(d.text, d.lang) : esc(d.text);
    pre.innerHTML = html.split('\n').map((l) => `<div>${l || ' '}</div>`).join('') + '<div> </div>';
    if (S.opt.wrap) {
      const rows = pre.children; let g = '';
      for (let i = 0; i < lines.length; i++) g += `<div style="height:${rows[i] ? rows[i].offsetHeight : lineH()}px">${i + 1}</div>`;
      gin.innerHTML = g;
    } else gin.innerHTML = lines.map((_, i) => `<div>${i + 1}</div>`).join('');
    box.style.setProperty('--cd-gw', Math.max(3, String(lines.length).length) + 1 + 'ch');
    sync(); status();
  }
  function sync() {
    const x = ta.scrollLeft, y = ta.scrollTop;
    pre.style.transform = `translate(${-x}px, ${-y}px)`; gin.style.transform = `translateY(${-y}px)`;
    curLine();
  }
  function lineAt(pos) { const t = ta.value; let n = 1; for (let i = 0; i < pos; i++) if (t.charCodeAt(i) === 10) n++; return n; }
  function curLine() {
    const d = cur(); if (!d) return;
    const n = lineAt(ta.selectionStart), row = pre.children[n - 1];
    if (!row) return;
    curEl.style.top = row.offsetTop - ta.scrollTop + 'px'; curEl.style.height = row.offsetHeight + 'px';
    curEl.hidden = ta.selectionStart !== ta.selectionEnd;
  }
  function status() {
    const d = cur(); if (!d) return;
    const s = ta.selectionStart, e = ta.selectionEnd, before = ta.value.slice(0, s);
    const ln = before.split('\n').length, col = s - before.lastIndexOf('\n');
    q('.cd-status').innerHTML = `<span>Ln ${ln}, Col ${col}${e > s ? ` · ${e - s} selected` : ''}</span><span>${(LANGS[d.lang] || LANGS.txt).name}</span><span>${d.enc}</span><span>${d.eol}</span><span>${d.text.split('\n').length.toLocaleString()} lines</span>${d.path ? `<span class="cd-path" title="${esc(d.path)}">${esc(d.path)}</span>` : ''}`;
  }
  function tabs() {
    if (!box) return;
    q('.cd-tabs').innerHTML = S.docs.map((d) => `<button class="cd-tab ${d.id === S.cur ? 'on' : ''}" data-id="${d.id}" title="${esc(d.path || d.name)}">${dirty(d) ? '<b class="cd-dot">●</b>' : ''}${esc(d.name)}<span class="cd-x" data-x="${d.id}" title="Close (Ctrl+W)">×</span></button>`).join('');
    if (side) {
      side.querySelector('.cd-files').innerHTML = S.docs.map((d) => `<div class="sw-li ${d.id === S.cur ? 'on' : ''}" data-id="${d.id}"><span class="sw-lin">${dirty(d) ? '<b class="cd-dot">●</b> ' : ''}${esc(d.name)}</span><small>${esc(LANGS[d.lang] ? LANGS[d.lang].name : '')}</small><button class="ico sm" data-x="${d.id}" title="Close">×</button></div>`).join('');
      const d = cur();
      if (d) { side.querySelector('.cd-lang').value = d.lang; side.querySelector('.cd-enc').value = d.enc; side.querySelector('.cd-eol').value = d.eol; }
    }
  }
  async function show(id) {
    const old = cur(); if (old && ta) { old.sel = [ta.selectionStart, ta.selectionEnd]; old.top = ta.scrollTop; }
    S.cur = id; const d = cur(); if (!d) return;
    if (d.lazy) {
      d.lazy = false;
      try { const f = await T().api().reopen('code', d.path); const t = f.text.replace(/\r\n?/g, '\n'); d.text = d.saved = t; d.enc = f.enc || d.enc; }
      catch (e) { T().toast(`${d.name}: ${e.message || e}`, '!'); }
    }
    ta.value = d.text;
    ta.setSelectionRange(d.sel[0] || 0, d.sel[1] || 0);
    tabs(); paintNow(); ta.scrollTop = d.top || 0; sync(); persist();
    if (shown) ta.focus({ preventScroll: true });
  }
  function onInput() {
    const d = cur(); if (!d) return;
    const was = dirty(d); d.text = ta.value; if (was !== dirty(d)) tabs();
    paint(); persist(); autoSave(); if (S.find.open) count();
  }
  // edits through the browser's own typing, so Ctrl+Z / Ctrl+Y undo them
  function put(text, s, e) {
    ta.focus({ preventScroll: true });
    if (s != null) ta.setSelectionRange(s, e ?? s);
    if (!document.execCommand('insertText', false, text)) ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
    onInput();
  }
  const indentStr = () => (S.opt.spaces ? ' '.repeat(S.opt.tab) : '\t');
  function lineRange() {
    const v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    const a = v.lastIndexOf('\n', s - 1) + 1; let b = v.indexOf('\n', e > s && v[e - 1] === '\n' ? e - 1 : e); if (b < 0) b = v.length;
    return [a, b];
  }
  function mapLines(fn) {
    const [a, b] = lineRange(); const block = ta.value.slice(a, b); const next = block.split('\n').map(fn).join('\n');
    if (next === block) return;
    put(next, a, b); ta.setSelectionRange(a, a + next.length);
  }
  function toggleComment() {
    const d = cur(), L = LANGS[d.lang] || {};
    const [a, b] = lineRange(); const lines = ta.value.slice(a, b).split('\n');
    if (L.line) {
      const mk = L.line + ' ', all = lines.filter((l) => l.trim()).every((l) => l.trimStart().startsWith(L.line));
      mapLines((l) => (!l.trim() ? l : all ? l.replace(new RegExp('^(\\s*)' + L.line.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + ' ?'), '$1') : l.replace(/^(\s*)/, '$1' + mk)));
    } else if (L.markup || L.block || d.lang === 'css') {
      const [o, c] = L.markup ? ['<!-- ', ' -->'] : ['/* ', ' */'];
      const t = ta.value.slice(a, b);
      put(t.trimStart().startsWith(o.trim()) ? t.replace(o.trim(), '').replace(c.trim(), '').replace(/^ | $/g, '') : o + t + c, a, b);
    }
  }
  function onKey(e) {
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    if (k === 'Tab' && !ctrl) {
      e.preventDefault();
      const multi = ta.value.slice(ta.selectionStart, ta.selectionEnd).includes('\n');
      if (e.shiftKey) mapLines((l) => l.replace(new RegExp('^(\\t| {1,' + S.opt.tab + '})'), ''));
      else if (multi) mapLines((l) => (l ? indentStr() + l : l));
      else put(indentStr());
      return;
    }
    if (k === 'Enter' && !ctrl && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      const v = ta.value, s = ta.selectionStart, ls = v.lastIndexOf('\n', s - 1) + 1, ind = (v.slice(ls, s).match(/^[ \t]*/) || [''])[0];
      const prev = v.slice(ls, s).trimEnd().slice(-1), next = v[ta.selectionEnd];
      const more = /[{[(]/.test(prev) || (prev === ':' && cur().lang === 'py');
      if (more && /[}\])]/.test(next || '')) { put('\n' + ind + indentStr() + '\n' + ind); const p = s + 1 + ind.length + indentStr().length; ta.setSelectionRange(p, p); }
      else put('\n' + ind + (more ? indentStr() : ''));
      return;
    }
    if (S.opt.pairs && !ctrl && !e.altKey && k.length === 1) {
      const s0 = ta.selectionStart, e0 = ta.selectionEnd, nx = ta.value[e0];
      if (PAIRS[k] && (s0 !== e0 || !nx || /[\s)\]};,]/.test(nx)) && !(k === nx && /["'`]/.test(k))) {
        e.preventDefault(); const sel = ta.value.slice(s0, e0); put(k + sel + PAIRS[k], s0, e0); ta.setSelectionRange(s0 + 1, s0 + 1 + sel.length); return;
      }
      if (/[)\]}"'`]/.test(k) && nx === k && s0 === e0) { e.preventDefault(); ta.setSelectionRange(s0 + 1, s0 + 1); status(); curLine(); return; }
    }
    if (k === 'Escape' && S.find.open) { e.preventDefault(); findOpen(false); return; }
    if (k === 'F3') { e.preventDefault(); findNext(e.shiftKey ? -1 : 1); return; }
    if (!ctrl) return;
    const K = k.toLowerCase();
    const map = {
      s: () => (e.shiftKey ? saveDoc(true) : saveDoc(false)), o: openFile, n: () => show(newDoc().id), w: () => closeDoc(S.cur),
      f: () => findOpen(true, false), h: () => findOpen(true, true), g: goLine, '/': toggleComment,
      d: () => { const [a, b] = lineRange(); const t = ta.value.slice(a, b); put('\n' + t, b, b); },
    };
    if (map[K]) { e.preventDefault(); e.stopPropagation(); map[K](); }
  }

  /* ---------- find & replace ---------- */
  function rx() {
    const f = S.find; if (!f.q) return null;
    let src = f.re ? f.q : f.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (f.word) src = '\\b' + src + '\\b';
    try { return new RegExp(src, f.case ? 'g' : 'gi'); } catch { return null; }
  }
  function matches() { const r = rx(); if (!r) return []; const out = []; let m; const v = ta.value; while ((m = r.exec(v)) && out.length < 20000) { if (!m[0].length) { r.lastIndex++; continue; } out.push([m.index, m.index + m[0].length]); } return out; }
  function count() {
    const ms = matches(), s = ta.selectionStart, at = ms.findIndex((m) => m[0] === s && m[1] === ta.selectionEnd);
    q('.cd-count').textContent = !S.find.q ? '' : !rx() ? 'Bad pattern' : ms.length ? `${at >= 0 ? at + 1 : '–'} of ${ms.length.toLocaleString()}` : 'No results';
    q('.cd-q').classList.toggle('bad', !!S.find.q && (!rx() || !ms.length));
  }
  function findOpen(on, rep) {
    S.find.open = on; q('.cd-find').hidden = !on;
    if (!on) { ta.focus(); return; }
    if (rep !== undefined) S.find.rep = rep; q('.cd-rrow').hidden = !S.find.rep;
    const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
    if (sel && !sel.includes('\n') && sel.length < 200) { S.find.q = sel; q('.cd-q').value = sel; }
    q('.cd-q').focus(); q('.cd-q').select(); count();
  }
  function reveal(a, b) {
    ta.focus({ preventScroll: true }); ta.setSelectionRange(a, b);
    const row = pre.children[lineAt(a) - 1];
    if (row && (row.offsetTop < ta.scrollTop || row.offsetTop > ta.scrollTop + ta.clientHeight - lineH() * 2)) ta.scrollTop = row.offsetTop - ta.clientHeight / 3;
    sync(); status(); count();
  }
  function findNext(dir) {
    const ms = matches(); if (!ms.length) return count();
    const s = dir > 0 ? ta.selectionEnd : ta.selectionStart;
    const m = dir > 0 ? ms.find((x) => x[0] >= s && !(x[0] === ta.selectionStart && x[1] === ta.selectionEnd)) || ms[0] : [...ms].reverse().find((x) => x[1] <= s && !(x[0] === ta.selectionStart)) || ms[ms.length - 1];
    reveal(m[0], m[1]);
  }
  function replaceOne() {
    const ms = matches(), m = ms.find((x) => x[0] === ta.selectionStart && x[1] === ta.selectionEnd);
    if (!m) return findNext(1);
    const r = rx(); const rep = S.find.re ? ta.value.slice(m[0], m[1]).replace(new RegExp(r.source, r.flags.replace('g', '')), S.find.r) : S.find.r;
    put(rep, m[0], m[1]); findNext(1);
  }
  function replaceAll() {
    const r = rx(); if (!r) return;
    const n = matches().length; if (!n) return count();
    const next = ta.value.replace(r, S.find.re ? S.find.r : () => S.find.r);
    const top = ta.scrollTop; put(next, 0, ta.value.length); ta.scrollTop = top; sync();
    T().toast(`Replaced ${n.toLocaleString()} ${n === 1 ? 'time' : 'times'}`, '⇄'); count();
  }
  async function goLine() {
    const d = cur(); const total = d.text.split('\n').length;
    const r = await T().ask('Go to line', [{ key: 'n', label: `Line (1 – ${total.toLocaleString()})`, value: lineAt(ta.selectionStart), type: 'number', min: 1, max: total }], 'Go');
    if (!r) return ta.focus();
    const n = Math.max(1, Math.min(total, parseInt(r.n, 10) || 1));
    const pos = ta.value.split('\n').slice(0, n - 1).reduce((a, l) => a + l.length + 1, 0);
    reveal(pos, pos);
  }

  /* ---------- files ---------- */
  async function openFile() {
    let f;
    try { f = await T().open('code'); } catch (e) { return T().toast(String(e.message || e), '!'); }
    if (!f) return;
    const ex = f.path && S.docs.find((d) => d.path && d.path.toLowerCase() === f.path.toLowerCase());
    const text = f.text.replace(/\r\n?/g, '\n');
    if (ex) { if (!dirty(ex)) { ex.text = ex.saved = text; } return show(ex.id); }
    const c = cur();
    const o = { name: f.name, path: f.path || '', text, saved: text, lang: langOf(f.name), enc: f.enc || 'UTF-8', eol: /\r\n/.test(f.text) ? 'CRLF' : /\n/.test(f.text) ? 'LF' : 'CRLF' };
    if (c && !c.path && !c.text && /^Untitled/.test(c.name)) { Object.assign(c, o); show(c.id); }
    else show(newDoc(o).id);
    recent();
  }
  async function saveDoc(as) {
    const d = cur(); if (!d) return;
    if (S.opt.trim || S.opt.finalnl) {
      let t = d.text; if (S.opt.trim) t = t.replace(/[ \t]+$/gm, ''); if (S.opt.finalnl && t && !t.endsWith('\n')) t += '\n';
      if (t !== d.text) { const p = ta.selectionStart; d.text = t; ta.value = t; ta.setSelectionRange(Math.min(p, t.length), Math.min(p, t.length)); paint(); }
    }
    const ext = d.name.includes('.') ? [d.name.split('.').pop()] : (LANGS[d.lang] || LANGS.txt).ext.slice(0, 1);
    let r;
    try { r = await T().saveFile({ kind: 'code', path: as ? null : d.path, name: d.name.includes('.') ? d.name : d.name + '.' + ext[0], text: d.eol === 'CRLF' ? d.text.replace(/\n/g, '\r\n') : d.text, enc: d.enc, ext }); }
    catch (e) { return T().toast('Could not save: ' + (e.message || e), '!'); }
    if (!r) return;
    d.saved = d.text; if (r.path) d.path = r.path; if (r.name) { const was = d.lang; d.name = r.name; if (was === 'txt') d.lang = langOf(r.name); }
    tabs(); paint(); persist(); recent(); snap(d, 'saved'); T().toast(`Saved ${d.name}`, '✓');
  }
  async function closeDoc(id) {
    const d = S.docs.find((x) => x.id === id); if (!d) return;
    if (dirty(d)) {
      const r = await T().ask(`Save ${d.name} first?`, [{ key: 'w', label: 'It has changes that are not saved', value: 'save', options: [['save', 'Save, then close'], ['drop', 'Close without saving']] }], 'Close');
      if (!r) return;
      if (r.w === 'save') { S.cur = id; await saveDoc(false); if (dirty(d)) return; }
    }
    const i = S.docs.indexOf(d); S.docs.splice(i, 1);
    if (!S.docs.length) newDoc();
    if (S.cur === id) S.cur = (S.docs[Math.max(0, i - 1)] || S.docs[0]).id;
    show(S.cur);
  }
  async function recent() {
    if (!side) return;
    const el = side.querySelector('.cd-recent'), a = T().api();
    if (!a) { el.innerHTML = '<p class="sw-empty">Files you open show here.</p>'; return; }
    const list = await a.recent('code').catch(() => []);
    el.innerHTML = list.length ? list.slice(0, 10).map((f) => `<div class="sw-li ${f.exists ? '' : 'gone'}" data-path="${esc(f.path)}" title="${esc(f.path)}"><span class="sw-lin">${esc(f.name)}</span><button class="ico sm" data-forget="${esc(f.path)}" title="Remove from the list">×</button></div>`).join('') : '<p class="sw-empty">Files you open show here.</p>';
  }

  /* ---------- history: copies of your files as they were (on every save, every few minutes of work and with 📸) ---------- */
  let hist = load('twb-code-hist', []);
  function snap(d, why) {
    if (!d || !d.text.trim() || d.text.length > 400000) return;
    if (hist[0] && hist[0].name === d.name && hist[0].text === d.text) return;
    hist = [{ name: d.name, lang: d.lang, t: Date.now(), why, text: d.text }, ...hist].slice(0, 40);
    while (JSON.stringify(hist).length > 2.5e6 && hist.length > 1) hist.pop();
    save('twb-code-hist', hist); paintHist();
  }
  function paintHist() {
    const el = side && side.querySelector('.cd-hist'); if (!el) return;
    const when = (t) => { const d = new Date(t); return (d.toDateString() === new Date().toDateString() ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ') + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); };
    el.innerHTML = hist.length ? hist.slice(0, 25).map((h, i) => `<div class="sw-li cd-hli" data-h="${i}" title="Open this copy in a new tab"><span class="sw-lin">${esc(h.name)}</span><small>${when(h.t)} · ${esc(h.why)} · ${h.text.split('\n').length} lines</small><button class="ico sm" data-hx="${i}" title="Remove">×</button></div>`).join('')
      + '<button class="chip sm cd-hclear">Clear history</button>' : '<p class="sw-empty">Copies of your files show here when you save, every few minutes while you work, or when you press 📸.</p>';
  }
  setInterval(() => { const d = cur(); if (d && dirty(d)) snap(d, 'while working'); }, 180000);
  let asT = 0;
  function autoSave() { clearTimeout(asT); if (!S.opt.autosave) return; asT = setTimeout(() => { const d = cur(); if (d && d.path && dirty(d)) saveDoc(false); }, 2500); }
  function tool(k) {
    const d = cur(); if (!d) return;
    const has = ta.selectionStart !== ta.selectionEnd;
    const whole = () => { if (!has) ta.setSelectionRange(0, ta.value.length); };
    const swap = (fn) => { whole(); const a = ta.selectionStart, b = ta.selectionEnd, out = fn(ta.value.slice(a, b)); put(out, a, b); ta.setSelectionRange(a, a + out.length); };
    const lines = (fn) => swap((t) => fn(t.split('\n')).join('\n'));
    switch (k) {
      case 'sort': return lines((l) => l.slice().sort((x, y) => x.localeCompare(y, undefined, { numeric: true, sensitivity: 'base' })));
      case 'dedupe': return lines((l) => l.filter((x, i) => l.indexOf(x) === i));
      case 'upper': return swap((t) => t.toUpperCase());
      case 'lower': return swap((t) => t.toLowerCase());
      case 'title': return swap((t) => t.toLowerCase().replace(/(^|[\s_-])(\p{L})/gu, (m, a, c) => a + c.toUpperCase()));
      case 'json': case 'minjson': try { return swap((t) => JSON.stringify(JSON.parse(t), null, k === 'json' ? (S.opt.spaces ? S.opt.tab : '\t') : 0)); } catch (e) { return T().toast('Not valid JSON: ' + e.message, '!'); }
      case 'tabs2sp': return lines((l) => l.map((x) => x.replace(/\t/g, ' '.repeat(S.opt.tab))));
      case 'sp2tabs': return lines((l) => l.map((x) => x.replace(new RegExp('^(?: {' + S.opt.tab + '})+'), (m) => '\t'.repeat(m.length / S.opt.tab))));
      case 'trimall': return lines((l) => l.map((x) => x.replace(/[ \t]+$/, '')));
      case 'join': return swap((t) => t.split('\n').map((x) => x.trim()).filter(Boolean).join(' '));
      case 'count': { const t = has ? ta.value.slice(ta.selectionStart, ta.selectionEnd) : ta.value; const w = (t.match(/\S+/g) || []).length; return T().toast(`${w.toLocaleString()} words · ${t.length.toLocaleString()} characters · ${t.split('\n').length.toLocaleString()} lines${has ? ' (selection)' : ''}`, '#'); }
    }
  }
  const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };

  function mount(L, R) {
    box = R.querySelector('.cd-box'); side = L.querySelector('.cd-side'); if (!box) return;
    ta = q('.cd-ta'); pre = q('.cd-hl'); gin = q('.cd-gin'); view = q('.cd-view'); curEl = q('.cd-cur');
    if (!S.docs.length) restore();
    ta.addEventListener('input', onInput); ta.addEventListener('scroll', sync); ta.addEventListener('keydown', onKey);
    ['select', 'click', 'keyup'].forEach((ev) => ta.addEventListener(ev, () => { status(); curLine(); }));
    box.addEventListener('sw-resize', () => paint());
    new ResizeObserver(() => S.opt.wrap && paint()).observe(view);
    box.addEventListener('click', (e) => {
      const t = e.target;
      const x = t.closest('[data-x]'); if (x) { e.stopPropagation(); return closeDoc(x.dataset.x); }
      const tb = t.closest('.cd-tab'); if (tb) return show(tb.dataset.id);
      if (t.closest('.cd-plus')) return show(newDoc().id);
      if (t.closest('.sw-fullbtn')) return T().full(box);
      if (t.closest('.cd-fx')) return findOpen(false);
      if (t.closest('.cd-next')) return findNext(1);
      if (t.closest('.cd-prev')) return findNext(-1);
      if (t.closest('.cd-rtog')) { S.find.rep = !S.find.rep; q('.cd-rrow').hidden = !S.find.rep; return; }
      if (t.closest('.cd-rep')) return replaceOne();
      if (t.closest('.cd-repall')) return replaceAll();
      const o = t.closest('.cd-o'); if (o) { S.find[o.dataset.o] = !S.find[o.dataset.o]; o.classList.toggle('on', S.find[o.dataset.o]); return count(); }
    });
    box.addEventListener('auxclick', (e) => { const tb = e.target.closest('.cd-tab'); if (tb && e.button === 1) closeDoc(tb.dataset.id); });
    q('.cd-q').addEventListener('input', (e) => { S.find.q = e.target.value; count(); const ms = matches(); const m = ms.find((x) => x[0] >= ta.selectionStart) || ms[0]; if (m) { const f = document.activeElement; reveal(m[0], m[1]); f.focus(); } });
    q('.cd-r').addEventListener('input', (e) => { S.find.r = e.target.value; });
    q('.cd-find').addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') findOpen(false);
      if (e.key === 'Enter') { e.preventDefault(); if (e.target.classList.contains('cd-r')) (e.ctrlKey ? replaceAll() : replaceOne()); else findNext(e.shiftKey ? -1 : 1); }
      if (e.key === 'F3') { e.preventDefault(); findNext(e.shiftKey ? -1 : 1); }
    });
    if (side) {
      side.querySelector('.cd-fs').value = S.opt.fs; side.querySelector('.cd-tab').value = S.opt.tab;
      side.querySelectorAll('.cd-opt').forEach((c) => { c.checked = !!S.opt[c.dataset.o]; });
      side.querySelector('.cd-font').value = S.opt.font; side.querySelector('.cd-look').value = S.opt.look;
      paintHist();
      side.addEventListener('click', (e) => {
        const t = e.target;
        if (t.closest('.cd-new')) return show(newDoc().id);
        const tl = t.closest('.cd-tool'); if (tl) return tool(tl.dataset.t);
        if (t.closest('.cd-snap')) { snap(cur(), 'kept by you'); return T().toast('A copy is kept in History', '📸'); }
        if (t.closest('.cd-hclear')) { hist = []; save('twb-code-hist', hist); return paintHist(); }
        const hx = t.closest('[data-hx]'); if (hx) { e.stopPropagation(); hist.splice(+hx.dataset.hx, 1); save('twb-code-hist', hist); return paintHist(); }
        const hl = t.closest('.cd-hli'); if (hl) { const h = hist[+hl.dataset.h]; const tm = new Date(h.t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); return show(newDoc({ name: `${h.name.replace(/(\.[^.]+)?$/, ` (${tm})$1`)}`, text: h.text, saved: '', lang: h.lang }).id); }
        if (t.closest('.cd-open')) return openFile();
        if (t.closest('.cd-saveas')) return saveDoc(true);
        if (t.closest('.cd-save')) return saveDoc(false);
        const fg = t.closest('[data-forget]'); if (fg) { e.stopPropagation(); return T().api() && T().api().forget('code', fg.dataset.forget).then(recent); }
        const x = t.closest('[data-x]'); if (x) return closeDoc(x.dataset.x);
        const li = t.closest('.cd-files .sw-li'); if (li) return show(li.dataset.id);
        const rc = t.closest('.cd-recent .sw-li'); if (rc) return reopen(rc.dataset.path);
      });
      side.addEventListener('input', (e) => { if (e.target.classList.contains('cd-fs')) { S.opt.fs = +e.target.value; applyOpt(); } });
      side.addEventListener('change', (e) => {
        const t = e.target, d = cur();
        if (t.classList.contains('cd-lang')) { d.lang = t.value; paint(); tabs(); }
        if (t.classList.contains('cd-enc')) { d.enc = t.value; d.saved = d.saved + '\u0000'; tabs(); }
        if (t.classList.contains('cd-eol')) { d.eol = t.value; d.saved = d.saved + '\u0000'; tabs(); }
        if (t.classList.contains('cd-tab')) { S.opt.tab = +t.value; applyOpt(); }
        if (t.classList.contains('cd-opt')) { S.opt[t.dataset.o] = t.checked; applyOpt(); }
        if (t.classList.contains('cd-font')) { S.opt.font = t.value; applyOpt(); }
        if (t.classList.contains('cd-look')) { S.opt.look = t.value; applyOpt(); }
        persist(); status();
      });
      recent();
    }
    applyOpt(); show(cur().id);
  }
  async function reopen(path) {
    const ex = S.docs.find((d) => d.path && d.path.toLowerCase() === path.toLowerCase()); if (ex) return show(ex.id);
    try {
      const f = await T().api().reopen('code', path); const text = f.text.replace(/\r\n?/g, '\n');
      show(newDoc({ name: f.name, path: f.path, text, saved: text, lang: langOf(f.name), enc: f.enc || 'UTF-8', eol: /\r\n/.test(f.text) ? 'CRLF' : 'LF' }).id);
    } catch (e) { T().toast(String(e.message || e), '!'); }
  }
  function onShown(on) { shown = on; if (on && ta) { paint(); setTimeout(() => ta.focus({ preventScroll: true }), 50); } }
  (window.SoftTools = window.SoftTools || {}).code = { left, right, mount, shown: onShown, highlight, langOf };
})();
