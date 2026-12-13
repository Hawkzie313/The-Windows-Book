/* =========================================================
   CHAPTER X — My files: the book's own file explorer
   Left page:  your places (Quick access, This PC with the
               folder tree, Network) + details / preview.
   Right page: tabs, address bar, tools, the file list.
   Folders are read straight from Windows; copy, move and
   delete use Windows' own file operation (progress window,
   "replace or skip", Recycle Bin), like File Explorer.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const real = () => window.hawkzy && window.hawkzy.files;

  /* ---------- a pretend PC for the browser preview ---------- */
  const DEMO = (() => {
    const now = Date.now(), H = 36e5;
    const fs = {
      'C:\\': [['Program Files', 1], ['Users', 1], ['Windows', 1], ['pagefile.sys', 0, 17e9, 1]],
      'C:\\Users': [['you', 1], ['Public', 1]],
      'C:\\Users\\you': [['Desktop', 1], ['Documents', 1], ['Downloads', 1], ['Pictures', 1], ['Music', 1], ['Videos', 1], ['AppData', 1, 0, 1]],
      'C:\\Users\\you\\Desktop': [['Projects', 1], ['notes.txt', 0, 2300], ['Game.lnk', 0, 1400]],
      'C:\\Users\\you\\Documents': [['Invoices', 1], ['CV 2026.docx', 0, 48211], ['Budget.xlsx', 0, 22100], ['readme.md', 0, 900]],
      'C:\\Users\\you\\Downloads': [['setup.exe', 0, 88e6], ['photo.jpg', 0, 3.2e6], ['clip.mp4', 0, 240e6], ['archive.zip', 0, 12e6], ['song.mp3', 0, 7e6]],
      'C:\\Users\\you\\Pictures': [['Screenshots', 1], ['holiday.png', 0, 1.8e6], ['wallpaper.jpg', 0, 4e6]],
      'D:\\': [['Streaming', 1], ['Youtube', 1], ['models', 1]], 'D:\\Streaming': [['overlay.png', 0, 3e5]], 'D:\\Youtube': [['intro.mp4', 0, 90e6]], 'D:\\models': [['case.glb', 0, 2e6]]
    };
    const list = (p) => (fs[p] || []).map(([n, d, s, h], i) => ({ n, d: !!d, s: d ? null : s || 0, m: now - (i + 1) * 7 * H, c: now - 90 * 24 * H, h: !!h, y: false, r: false, l: false }));
    const w = (ms) => new Promise((r) => setTimeout(r, ms));
    return {
      places: async () => ({ folders: [['Desktop', 'desktop'], ['Downloads', 'downloads'], ['Documents', 'documents'], ['Pictures', 'pictures'], ['Music', 'music'], ['Videos', 'videos']].map(([n, k]) => ({ name: n, path: 'C:\\Users\\you\\' + n, kind: k })).concat([{ name: 'Home', path: 'C:\\Users\\you', kind: 'home' }]),
        drives: [{ letter: 'C', path: 'C:\\', label: 'OS', kind: 'fixed', free: 210e9, total: 1e12, ready: true }, { letter: 'D', path: 'D:\\', label: 'Seriez', kind: 'fixed', free: 3e12, total: 8e12, ready: true }, { letter: 'J', path: 'J:\\', label: 'Gamez hdd', kind: 'fixed', free: 1e12, total: 4e12, ready: true }] }),
      quick: async () => { await w(300); return [{ name: 'models', path: 'D:\\models', pinned: true }, { name: 'Streaming', path: 'D:\\Streaming', pinned: true }, { name: 'Youtube', path: 'D:\\Youtube', pinned: true }]; },
      list: async (p) => { await w(60); if (!fs[p] && !/^[A-Z]:\\$/.test(p)) throw new Error('This folder doesn’t exist (any more)'); return { path: p, items: list(p) }; },
      dirs: async (p, hid) => list(p).filter((x) => x.d && (hid || !x.h)).map((x) => x.n),
      stamp: async (p) => ({ m: 0, n: (fs[p] || []).length }), open: async () => true,
      newItem: async (dir, kind) => { const n = kind === 'folder' ? 'New folder' : 'New text document.txt'; (fs[dir] = fs[dir] || []).push([n, kind === 'folder' ? 1 : 0, 0]); return { name: n }; },
      rename: async (p, name) => { const i = p.lastIndexOf('\\'), d = p.slice(0, i) || p, l = fs[d.length === 2 ? d + '\\' : d]; const it = l && l.find((x) => x[0] === p.slice(i + 1)); if (it) it[0] = name; return {}; },
      remove: async (paths) => { paths.forEach((p) => { const i = p.lastIndexOf('\\'), d = p.slice(0, i), k = d.length === 2 ? d + '\\' : d; if (fs[k]) fs[k] = fs[k].filter((x) => x[0] !== p.slice(i + 1)); }); return true; },
      transfer: async () => true, clipGet: async () => ({ paths: [] }), clipSet: async () => true,
      search: async (root, q) => { await w(200); const out = []; Object.entries(fs).forEach(([d, l]) => { if (!d.startsWith(root)) return; l.forEach(([n, dd, s]) => { if (n.toLowerCase().includes(q.toLowerCase())) out.push({ n, d: !!dd, s: dd ? null : s, m: now, p: d.replace(/\\$/, '') }); }); }); return { items: out, done: true }; },
      searchStop: async () => {}, thumb: async () => { throw new Error('no'); }, peek: async () => ({ text: 'A few lines of text\nfrom the file…' }), size: async () => ({ bytes: 123456789, files: 321, folders: 12 }),
      zip: async () => ({}), unzip: async () => ({}), bin: async () => [{ n: 'old notes.txt', id: 'C:\\$Recycle.Bin\\S\\$R1.txt', from: 'C:\\Users\\you\\Desktop', s: 1200, m: now - 2 * H, d: false }],
      binRestore: async () => ({ restored: 1 }), binEmpty: async () => true, network: async (h) => h ? [{ n: 'Media', path: '\\\\NAS\\Media' }] : [{ n: 'NAS', path: '\\\\NAS' }], pin: async () => true,
      props: async (p) => /^[A-Z]:\\$/.test(p) ? { drive: true, path: p, label: 'OS', fs: 'NTFS', serial: '1A2B-3C4D', kind: 'fixed', free: 210e9, total: 1e12, cluster: 4096 }
        : { drive: false, path: p, name: p.split('\\').pop(), where: p.slice(0, p.lastIndexOf('\\')), dir: !/\.\w+$/.test(p), ext: (p.match(/\.(\w+)$/) || [, ''])[1], size: 3.2e6, disk: 3.2e6 + 2048, created: now - 90 * 24 * H, modified: now - 7 * H, accessed: now - H,
          readonly: false, hidden: false, system: false, archive: true, compressed: false, encrypted: false, link: false, blocked: /setup|\.exe$/i.test(p), type: /exe$/i.test(p) ? 'Application' : 'JPG File', app: /exe$/i.test(p) ? '' : 'Photos', product: /exe$/.test(p) ? 'Setup' : undefined, version: /exe$/.test(p) ? '1.2.3.4' : undefined, company: /exe$/.test(p) ? 'Some Company' : undefined },
      setAttr: async () => ({ ok: true }), unblock: async () => ({ ok: true }), label: async () => ({ ok: true }), mount: async () => ({ path: 'E:\\' }), eject: async () => ({ ok: true })
    };
  })();
  const A = () => real() || DEMO;

  /* ---------- saved choices ---------- */
  const SV = load('twb-fx', {});
  const FX = {
    tabs: (Array.isArray(SV.tabs) && SV.tabs.length ? SV.tabs : [{ path: 'fx:home' }]).slice(0, 12).map((t) => ({ path: t.path || 'fx:home', hist: [t.path || 'fx:home'], idx: 0 })),
    act: SV.act || 0, view: SV.view || 'details', sort: SV.sort || { k: 'n', d: 1 }, hidden: !!SV.hidden, ext: SV.ext !== false, pane: SV.pane !== false
  };
  if (FX.act >= FX.tabs.length) FX.act = 0;
  const expanded = new Set(Array.isArray(SV.tree) ? SV.tree : []);
  const keep = () => save('twb-fx', { tabs: FX.tabs.map((t) => ({ path: t.path.startsWith('fx:search') ? (t.search && t.search.root) || 'fx:home' : t.path })), act: FX.act, view: FX.view, sort: FX.sort, hidden: FX.hidden, ext: FX.ext, pane: FX.pane, tree: [...expanded].slice(-300) });

  /* ---------- what is on screen ---------- */
  let L = null, R = null;
  let places = null, quick = null;
  const dirs = new Map();                 // tree: folder → its folders (null while reading)
  let view = { path: '', rows: [], err: '', busy: false, kind: 'folder', stamp: null };
  let sel = new Set(), anchor = -1, focusI = -1, renaming = null, cutSet = new Set(), clip = null;
  let shown = [];                          // rows after hiding, in order
  let typed = '', typedAt = 0, info = { size: null, peek: null, path: '' };
  const tab = () => FX.tabs[FX.act];

  /* ---------- paths ---------- */
  const isReal = (p) => /^([A-Za-z]:\\|\\\\)/.test(p || '');
  const join = (d, n) => d.endsWith('\\') ? d + n : d + '\\' + n;
  const isRoot = (p) => /^[A-Za-z]:\\$/.test(p) || /^\\\\[^\\]+\\[^\\]+\\?$/.test(p);
  function parentOf(p) {
    if (/^[A-Za-z]:\\$/.test(p)) return 'fx:pc';
    const unc = /^\\\\([^\\]+)\\[^\\]+\\?$/.exec(p); if (unc) return 'fx:net:' + unc[1];
    if (p.startsWith('fx:net:')) return 'fx:net';
    if (!isReal(p)) return 'fx:home';
    const i = p.replace(/\\$/, '').lastIndexOf('\\');
    const up = p.slice(0, i);
    return /^[A-Za-z]:$/.test(up) ? up + '\\' : up;
  }
  const baseName = (p) => { const t = p.replace(/\\$/, ''); return t.slice(t.lastIndexOf('\\') + 1) || t; };
  function driveOf(p) { const m = /^([A-Za-z]):/.exec(p || ''); return m && places ? places.drives.find((d) => d.letter === m[1].toUpperCase()) : null; }
  function title(p) {
    if (p === 'fx:home') return 'Start';
    if (p === 'fx:pc') return 'This PC';
    if (p === 'fx:bin') return 'Recycle Bin';
    if (p === 'fx:net') return 'Network';
    if (p.startsWith('fx:net:')) return p.slice(7);
    if (p.startsWith('fx:search')) return `Search “${(tab().search || {}).q || ''}”`;
    const d = /^[A-Za-z]:\\$/.test(p) && driveOf(p);
    if (d) return `${d.label || 'Local Disk'} (${d.letter}:)`;
    return baseName(p);
  }

  /* ---------- kinds of files ---------- */
  const TYPES = [
    ['img', 'Picture', /^(jpe?g|png|gif|webp|bmp|svg|ico|heic|heif|avif|tiff?|raw|cr2|nef|dds|tga|psd|xcf)$/],
    ['vid', 'Video', /^(mp4|mkv|avi|mov|webm|wmv|flv|m4v|mpe?g|ts|m2ts|3gp)$/],
    ['aud', 'Sound', /^(mp3|wav|flac|ogg|m4a|aac|wma|opus|mid|midi|aiff?)$/],
    ['doc', 'Document', /^(pdf|docx?|odt|rtf|txt|md|log|epub|xps)$/],
    ['sheet', 'Spreadsheet', /^(xlsx?|xlsm|csv|ods|tsv)$/],
    ['slide', 'Presentation', /^(pptx?|odp|key)$/],
    ['code', 'Code', /^(js|mjs|ts|tsx|jsx|py|rs|cs|cpp|cc|c|h|hpp|java|kt|go|rb|php|lua|json|html?|css|scss|xml|ya?ml|toml|ini|cfg|conf|ps1|psm1|bat|cmd|sh|sql|vue|svelte|reg)$/],
    ['zip', 'Archive', /^(zip|rar|7z|tar|gz|tgz|bz2|xz|zst|cab|iso|img|vhdx?)$/],
    ['app', 'Program', /^(exe|msi|msix|appx|com|scr|lnk|url|appref-ms)$/],
    ['font', 'Font', /^(ttf|otf|woff2?|fon)$/],
    ['3d', '3D model', /^(glb|gltf|obj|fbx|stl|blend|3mf|dae|ply)$/]
  ];
  const extOf = (n) => { const i = n.lastIndexOf('.'); return i > 0 ? n.slice(i + 1).toLowerCase() : ''; };
  function kindOf(r) {
    if (r.d) return 'dir';
    const e = extOf(r.n);
    return (TYPES.find(([, , re]) => re.test(e)) || ['file'])[0];
  }
  function typeName(r) {
    if (r.d) return r.l ? 'Folder link' : 'Folder';
    const e = extOf(r.n);
    if (e === 'lnk') return 'Shortcut';
    if (e === 'exe') return 'Program';
    const t = TYPES.find(([, , re]) => re.test(e));
    return e ? `${e.toUpperCase()} ${t ? t[1].toLowerCase() : 'file'}` : 'File';
  }
  const shownName = (r) => (FX.ext || r.d) ? r.n : (() => { const i = r.n.lastIndexOf('.'); return i > 0 ? r.n.slice(0, i) : r.n; })();
  const size = (b) => b == null ? '' : b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(b < 10240 ? 1 : 0) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : b < 1099511627776 ? (b / 1073741824).toFixed(2) + ' GB' : (b / 1099511627776).toFixed(2) + ' TB';
  const when = (t) => t ? new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

  /* ---------- icons, drawn in the book's colours ---------- */
  const KC = { dir: 'var(--gold)', img: '#c58cff', vid: '#ff8fa3', aud: '#7fd1ff', doc: '#e9e2d0', sheet: '#7ed59b', slide: '#ffb26b', code: '#9fb6ff', zip: '#d9b36c', app: '#b7a6ff', font: '#f0d58a', '3d': '#8fe3d2', file: '#cbbfdc' };
  function ico(kind, label) {
    if (kind === 'dir') return `<svg class="fx-i" viewBox="0 0 32 32"><path d="M3 8.5a2 2 0 0 1 2-2h7l3 3h12a2 2 0 0 1 2 2V24a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="var(--gold)" opacity=".9"/><path d="M3 12h26v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="var(--gold-hi)" opacity=".55"/></svg>`;
    const SP = {
      pc: '<rect x="4" y="6" width="24" height="15" rx="2" fill="none" stroke="var(--gold)" stroke-width="2"/><path d="M12 26h8M16 21v5" stroke="var(--gold)" stroke-width="2"/>',
      drive: '<rect x="4" y="11" width="24" height="11" rx="2.5" fill="none" stroke="var(--gold)" stroke-width="2"/><circle cx="23" cy="16.5" r="1.6" fill="var(--gold-hi)"/><path d="M8 16.5h8" stroke="var(--gold)" stroke-width="2"/>',
      usb: '<rect x="9" y="12" width="14" height="14" rx="2" fill="none" stroke="var(--gold)" stroke-width="2"/><rect x="11" y="5" width="10" height="7" fill="none" stroke="var(--gold)" stroke-width="2"/>',
      network: '<circle cx="16" cy="16" r="11" fill="none" stroke="var(--gold)" stroke-width="2"/><path d="M5 16h22M16 5c4 4 4 18 0 22M16 5c-4 4-4 18 0 22" fill="none" stroke="var(--gold)" stroke-width="1.6"/>',
      bin: '<path d="M8 10h16l-1.5 16h-13z" fill="none" stroke="var(--gold)" stroke-width="2"/><path d="M6 9h20M13 6h6" stroke="var(--gold)" stroke-width="2"/><path d="M13 14v8M19 14v8" stroke="var(--gold-hi)" stroke-width="1.5"/>',
      desktop: '<rect x="4" y="6" width="24" height="16" rx="2" fill="rgba(107,52,163,.5)" stroke="var(--gold)" stroke-width="2"/><path d="M11 26h10" stroke="var(--gold)" stroke-width="2"/>',
      downloads: '<path d="M16 5v14M10 13l6 6 6-6" fill="none" stroke="var(--gold)" stroke-width="2.4"/><path d="M6 25h20" stroke="var(--gold-hi)" stroke-width="2.4"/>',
      documents: '<path d="M8 4h11l6 6v18H8z" fill="none" stroke="var(--gold)" stroke-width="2"/><path d="M11 15h10M11 19h10M11 23h7" stroke="var(--gold-hi)" stroke-width="1.6"/>',
      pictures: '<rect x="4" y="7" width="24" height="18" rx="2" fill="none" stroke="var(--gold)" stroke-width="2"/><path d="M6 23l7-7 5 5 3-3 5 5" fill="none" stroke="var(--gold-hi)" stroke-width="1.8"/><circle cx="21" cy="12" r="2" fill="var(--gold-hi)"/>',
      music: '<path d="M12 22V8l12-3v14" fill="none" stroke="var(--gold)" stroke-width="2"/><circle cx="9.5" cy="22.5" r="3" fill="var(--gold-hi)"/><circle cx="21.5" cy="19.5" r="3" fill="var(--gold-hi)"/>',
      videos: '<rect x="4" y="8" width="18" height="16" rx="2" fill="none" stroke="var(--gold)" stroke-width="2"/><path d="M22 13l6-3v12l-6-3" fill="none" stroke="var(--gold-hi)" stroke-width="2"/>',
      home: '<path d="M5 15L16 6l11 9M8 13v13h16V13" fill="none" stroke="var(--gold)" stroke-width="2"/>',
      start: '<path d="M16 4l3.5 8.5L28 16l-8.5 3.5L16 28l-3.5-8.5L4 16l8.5-3.5z" fill="var(--gold)" opacity=".85"/>',
      search: '<circle cx="14" cy="14" r="8" fill="none" stroke="var(--gold)" stroke-width="2.4"/><path d="M20 20l7 7" stroke="var(--gold)" stroke-width="2.6"/>'
    };
    if (SP[kind]) return `<svg class="fx-i" viewBox="0 0 32 32">${SP[kind]}</svg>`;
    const c = KC[kind] || KC.file, t = esc(String(label || '').slice(0, 4).toUpperCase());
    return `<svg class="fx-i" viewBox="0 0 32 32"><path d="M7 3h12l7 7v19H7z" fill="rgba(20,9,32,.55)" stroke="${c}" stroke-width="1.6"/><path d="M19 3v7h7" fill="none" stroke="${c}" stroke-width="1.6"/>${t ? `<rect x="4" y="17" width="${Math.max(12, t.length * 5 + 5)}" height="9" rx="2" fill="${c}"/><text x="${4 + Math.max(12, t.length * 5 + 5) / 2}" y="24" text-anchor="middle" font-size="7" font-weight="700" fill="#140920" font-family="Segoe UI, sans-serif">${t}</text>` : ''}</svg>`;
  }
  // real program icons (exe) and thumbnails (pictures, videos) from Windows, cached while the book runs
  const exeIcons = new Map(), thumbs = new Map();
  let thumbQ = [], thumbBusy = 0;
  function wantThumb(p, sz) {
    if (!real() || thumbs.has(p)) return;
    thumbs.set(p, null); thumbQ.push([p, sz]); pumpThumbs();
  }
  function pumpThumbs() {
    while (thumbBusy < 3 && thumbQ.length) {
      const [p, sz] = thumbQ.shift(); thumbBusy++;
      real().thumb(p, sz).then((r) => {
        const cv = document.createElement('canvas'); cv.width = r.w; cv.height = r.h;
        const bin = atob(r.rgba), px = new Uint8ClampedArray(bin.length);
        for (let i = 0; i < bin.length; i++) px[i] = bin.charCodeAt(i);
        cv.getContext('2d').putImageData(new ImageData(px, r.w, r.h), 0, 0);
        return new Promise((ok) => cv.toBlob((b) => ok(b ? URL.createObjectURL(b) : ''), 'image/png'));
      }).then((u) => {
        thumbs.set(p, u || '');
        if (thumbs.size > 600) { const [k, v] = thumbs.entries().next().value; if (v) URL.revokeObjectURL(v); thumbs.delete(k); }
        if (u) document.querySelectorAll(`[data-thumb="${CSS.escape(p)}"]`).forEach((el) => { el.innerHTML = `<img src="${u}" alt="" draggable="false">`; el.classList.add('has'); });
      }).catch(() => thumbs.set(p, '')).finally(() => { thumbBusy--; pumpThumbs(); });
    }
  }
  function loadExeIcons(paths) {
    const ws = window.hawkzy && window.hawkzy.winset; if (!ws || !ws.icons) return;
    const want = paths.filter((p) => !exeIcons.has(p)).slice(0, 150); if (!want.length) return;
    want.forEach((p) => exeIcons.set(p, ''));
    ws.icons(want).then((m) => { Object.entries(m || {}).forEach(([p, u]) => exeIcons.set(p, u)); if (want.some((p) => exeIcons.get(p))) paintList(); }).catch(() => {});
  }
  function rowIcon(r, big) {
    const k = kindOf(r);
    if (k === 'app' && exeIcons.get(r.p)) return `<img class="fx-i" src="${exeIcons.get(r.p)}" alt="">`;
    if (big && (k === 'img' || k === 'vid' || k === 'doc' || k === '3d')) {
      const u = thumbs.get(r.p);
      if (u) return `<span class="fx-th has" data-thumb="${esc(r.p)}"><img src="${u}" alt="" draggable="false"></span>`;
      wantThumb(r.p, 160);
      return `<span class="fx-th" data-thumb="${esc(r.p)}">${ico(k, extOf(r.n))}</span>`;
    }
    return ico(k, extOf(r.n));
  }

  /* ---------- pages ---------- */
  function left() {
    return `<div class="planner fx fx-l">
      <div class="pl-head"><span class="chap-num">Chapter X</span><h2 class="chap-title small">My files</h2></div>
      <section class="pane grow fx-navpane"><div class="pane-body fx-tree" tabindex="0"></div></section>
      <section class="pane fx-info"></section>
    </div>`;
  }
  function right() {
    return `<div class="planner fx fx-r">
      <div class="fx-tabs"></div>
      <div class="fx-bar">
        <button class="ico fx-back" title="Back (Alt+Left)">‹</button><button class="ico fx-fwd" title="Forward (Alt+Right)">›</button>
        <button class="ico fx-up" title="Up one folder (Alt+Up)">↑</button><button class="ico fx-refresh" title="Refresh (F5)">⟳</button>
        <div class="fx-addr" title="Click to type a path"></div>
        <label class="fx-find"><svg viewBox="0 0 32 32"><circle cx="14" cy="14" r="8" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M20 20l7 7" stroke="currentColor" stroke-width="2.8"/></svg><input class="fx-q" type="search" placeholder="Search" spellcheck="false"></label>
      </div>
      <div class="fx-tools"></div>
      <section class="pane grow fx-listpane"><div class="fx-list" tabindex="0"></div></section>
      <div class="fx-status"></div>
    </div>`;
  }

  /* ---------- left: your places and the folder tree ---------- */
  const QUICK_KINDS = ['desktop', 'bin', 'downloads', 'documents', 'pictures'];
  function treeRow(path, label, icon, depth, canOpen, extra) {
    const open = expanded.has(path), cur = tab().path === path;
    const kids = dirs.get(path);
    const arrow = canOpen ? `<i class="fx-tw ${open ? 'open' : ''}" data-tw="${esc(path)}">${kids && kids.length === 0 && open ? '' : '›'}</i>` : '<i class="fx-tw"></i>';
    let html = `<div class="fx-node ${cur ? 'on' : ''}" data-go="${esc(path)}" style="--d:${depth}" title="${esc(isReal(path) ? path : label)}">${arrow}${icon}<span>${esc(label)}</span>${extra || ''}</div>`;
    if (canOpen && open) {
      if (!dirs.has(path)) { loadDirs(path); html += `<div class="fx-node fx-wait" style="--d:${depth + 1}"><i class="fx-tw"></i><span>…</span></div>`; }
      else if (kids) html += kids.map((n) => treeRow(join(path, n), n, ico('dir'), depth + 1, true)).join('');
    }
    return html;
  }
  async function loadDirs(p) {
    if (dirs.has(p)) return;
    dirs.set(p, null);
    try { dirs.set(p, await A().dirs(p, FX.hidden)); } catch { dirs.set(p, []); }
    paintTree();
  }
  function paintTree() {
    const el = L && L.querySelector('.fx-tree'); if (!el) return;
    const keepTop = el.scrollTop;
    const f = (k) => places && places.folders.find((x) => x.kind === k);
    const homeRows = QUICK_KINDS.map((k) => k === 'bin' ? treeRow('fx:bin', 'Recycle Bin', ico('bin'), 0, false) : f(k) ? treeRow(f(k).path, f(k).name, ico(k), 0, true) : '').join('');
    const known = new Set((places ? places.folders : []).map((x) => x.path.toLowerCase()));
    const pins = (quick || []).filter((q) => !known.has(q.path.toLowerCase())).map((q) => treeRow(q.path, q.name, ico('dir'), 0, true, '<b class="fx-pinned" title="Pinned to Quick access">⚲</b>')).join('');
    const drv = places ? places.drives.map((d) => treeRow(d.path, `${d.label || (d.kind === 'usb' ? 'USB drive' : d.kind === 'network' ? 'Network drive' : 'Local Disk')} (${d.letter}:)`, ico(d.kind === 'usb' ? 'usb' : d.kind === 'network' ? 'network' : 'drive'), 1, d.ready)).join('') : '';
    const pcOpen = expanded.has('fx:pc');
    el.innerHTML = treeRow('fx:home', 'Start', ico('start'), 0, false)
      + `<div class="fx-sep"></div>` + homeRows + pins + (quick ? '' : '<div class="fx-node fx-wait" style="--d:0"><i class="fx-tw"></i><span class="muted-s">Reading Quick access…</span></div>')
      + `<div class="fx-sep"></div><div class="fx-node ${tab().path === 'fx:pc' ? 'on' : ''}" data-go="fx:pc" style="--d:0"><i class="fx-tw ${pcOpen ? 'open' : ''}" data-tw="fx:pc">›</i>${ico('pc')}<span>This PC</span></div>`
      + (pcOpen ? drv : '')
      + `<div class="fx-node ${tab().path.startsWith('fx:net') ? 'on' : ''}" data-go="fx:net" style="--d:0"><i class="fx-tw"></i>${ico('network')}<span>Network</span></div>`;
    el.scrollTop = keepTop;
  }
  // open the tree down to the folder you are in, and show it
  async function expandTo(p) {
    if (!isReal(p) || p.startsWith('\\\\')) return;
    expanded.add('fx:pc');
    const parts = [];
    let cur = p;
    while (cur && isReal(cur)) { parts.unshift(cur); if (/^[A-Za-z]:\\$/.test(cur)) break; cur = parentOf(cur); }
    for (const a of parts.slice(0, -1)) { expanded.add(a); if (!dirs.has(a)) await loadDirs(a); }
    paintTree();
    const el = L && L.querySelector(`.fx-tree .fx-node[data-go="${CSS.escape(p)}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }

  /* ---------- left: details of what you chose ---------- */
  function paintInfo() {
    const el = L && L.querySelector('.fx-info'); if (!el) return;
    el.hidden = !FX.pane;
    if (!FX.pane) return;
    const picked = shown.filter((r) => sel.has(r.p));
    let body = '';
    if (picked.length === 1) {
      const r = picked[0], k = kindOf(r);
      if (info.path !== r.p) { info = { path: r.p, size: null, peek: null }; if (real() && isReal(r.p) && !r.d && (k === 'doc' || k === 'code') && /^(txt|md|log|json|ini|cfg|csv|xml|ya?ml|toml|js|ts|py|rs|cs|ps1|bat|cmd|html?|css|lua|reg)$/.test(extOf(r.n)) && r.s < 5e6) A().peek(r.p).then((x) => { if (info.path === r.p) { info.peek = x; paintInfo(); } }).catch(() => {}); }
      const big = (k === 'img' || k === 'vid' || k === 'doc' || k === '3d') && isReal(r.p) ? `<span class="fx-th big ${thumbs.get(r.p + '|big') ? 'has' : ''}" data-thumb="${esc(r.p + '|big')}">${thumbs.get(r.p + '|big') ? `<img src="${thumbs.get(r.p + '|big')}" alt="">` : rowIcon(r, false)}</span>` : `<span class="fx-th big">${rowIcon(r, false)}</span>`;
      if ((k === 'img' || k === 'vid' || k === 'doc' || k === '3d') && isReal(r.p) && real() && !thumbs.has(r.p + '|big')) bigThumb(r.p);
      body = `<div class="fx-card">${big}<div class="fx-meta"><b title="${esc(r.n)}">${esc(r.n)}</b><small>${esc(view.kind === 'bin' ? 'Deleted from ' + (r.from || '') : typeName(r))}</small></div></div>
        <dl class="fx-dl">${r.d ? `<dt>Size</dt><dd>${info.size ? `${size(info.size.bytes)} · ${info.size.files.toLocaleString()} files, ${info.size.folders.toLocaleString()} folders${info.size.partial ? ' (so far)' : ''}` : `<button class="chip sm fx-calc">Work it out</button>`}</dd>` : `<dt>Size</dt><dd>${size(r.s)}</dd>`}
          <dt>${view.kind === 'bin' ? 'Deleted' : 'Changed'}</dt><dd>${when(r.m)}</dd>${r.c ? `<dt>Made</dt><dd>${when(r.c)}</dd>` : ''}
          ${isReal(r.p) && view.kind !== 'bin' ? `<dt>Where</dt><dd class="fx-path" title="${esc(r.p)}">${esc(parentOf(r.p))}</dd>` : ''}
          ${r.h || r.r ? `<dt>Marked</dt><dd>${[r.h ? 'hidden' : '', r.r ? 'read-only' : ''].filter(Boolean).join(', ')}</dd>` : ''}</dl>
        ${info.peek && info.peek.text != null ? `<pre class="fx-peek">${esc(info.peek.text.slice(0, 4000))}${info.peek.more ? '\n…' : ''}</pre>` : ''}
        ${view.kind === 'bin' ? '<div class="fx-acts"><button class="gold-btn sm" data-act="restore">Put back</button></div>'
          : `<div class="fx-acts"><button class="gold-btn sm" data-act="open">Open</button>${r.d ? '' : '<button class="chip sm" data-act="with">Open with…</button>'}<button class="chip sm" data-act="copypath">Copy path</button><button class="chip sm" data-act="explorer">In File Explorer</button><button class="chip sm" data-act="props">Properties</button></div>`}`;
    } else if (picked.length > 1) {
      const files = picked.filter((r) => !r.d), total = files.reduce((a, r) => a + (r.s || 0), 0);
      body = `<div class="fx-card"><span class="fx-th big">${ico('documents')}</span><div class="fx-meta"><b>${picked.length} items chosen</b><small>${files.length} file${files.length === 1 ? '' : 's'}${files.length ? ' · ' + size(total) : ''}${picked.length - files.length ? ` · ${picked.length - files.length} folder${picked.length - files.length === 1 ? '' : 's'}` : ''}</small></div></div>
        <div class="fx-acts"><button class="chip sm" data-act="copypath">Copy paths</button><button class="chip sm" data-act="zip">Make a ZIP</button></div>`;
    } else {
      const p = tab().path, d = driveOf(p);
      body = `<div class="fx-card"><span class="fx-th big">${ico(p === 'fx:bin' ? 'bin' : p === 'fx:pc' || p === 'fx:home' ? 'pc' : p.startsWith('fx:net') ? 'network' : 'dir')}</span><div class="fx-meta"><b>${esc(title(p))}</b><small>${shown.length.toLocaleString()} item${shown.length === 1 ? '' : 's'}</small></div></div>
        ${d && d.total ? `<div class="fx-use"><i style="width:${Math.round((1 - d.free / d.total) * 100)}%"></i></div><small class="muted-s">${size(d.free)} free of ${size(d.total)} on ${esc(d.label || 'Local Disk')} (${d.letter}:)</small>` : ''}
        <small class="muted-s fx-tip">Click a file to see it here · double-click to open · right-click for more</small>`;
    }
    el.innerHTML = `<div class="pane-head"><h3>Details</h3></div><div class="pane-body">${body}</div>`;
  }
  function bigThumb(p) {
    const k = p + '|big';
    thumbs.set(k, null);
    real().thumb(p, 320).then((r) => {
      const cv = document.createElement('canvas'); cv.width = r.w; cv.height = r.h;
      const bin = atob(r.rgba), px = new Uint8ClampedArray(bin.length);
      for (let i = 0; i < bin.length; i++) px[i] = bin.charCodeAt(i);
      cv.getContext('2d').putImageData(new ImageData(px, r.w, r.h), 0, 0);
      cv.toBlob((b) => { if (!b) return; thumbs.set(k, URL.createObjectURL(b)); if (info.path === p) paintInfo(); }, 'image/png');
    }).catch(() => thumbs.set(k, ''));
  }

  /* ---------- right: tabs, address, tools ---------- */
  function paintTabs() {
    const el = R && R.querySelector('.fx-tabs'); if (!el) return;
    el.innerHTML = FX.tabs.map((t, i) => `<div class="fx-tab ${i === FX.act ? 'on' : ''}" data-tab="${i}" title="${esc(isReal(t.path) ? t.path : title(t.path))}">
        ${t.path.startsWith('fx:search') ? ico('search') : t.path === 'fx:bin' ? ico('bin') : t.path === 'fx:pc' || t.path === 'fx:home' ? ico(t.path === 'fx:home' ? 'start' : 'pc') : t.path.startsWith('fx:net') ? ico('network') : /^[A-Za-z]:\\$/.test(t.path) ? ico('drive') : ico('dir')}
        <span>${esc(i === FX.act ? title(t.path) : title(t.path))}</span>${FX.tabs.length > 1 ? `<button class="fx-tabx" data-close="${i}" title="Close tab (Ctrl+W)">×</button>` : ''}</div>`).join('')
      + `<button class="fx-tabnew" title="New tab (Ctrl+T)">+</button>`;
  }
  function crumbs(p) {
    if (!isReal(p)) {
      const base = [['fx:home', 'Start']];
      if (p === 'fx:pc') base.push(['fx:pc', 'This PC']);
      else if (p === 'fx:bin') base.push(['fx:bin', 'Recycle Bin']);
      else if (p.startsWith('fx:net')) { base.push(['fx:net', 'Network']); if (p.length > 7) base.push([p, p.slice(7)]); }
      else if (p.startsWith('fx:search')) base.push([p, title(p)]);
      return base;
    }
    if (p.startsWith('\\\\')) {
      const [, , host, ...rest] = p.split('\\');
      const out = [['fx:net', 'Network'], ['fx:net:' + host, host]];
      let acc = '\\\\' + host;
      rest.filter(Boolean).forEach((x) => { acc += '\\' + x; out.push([acc, x]); });
      return out;
    }
    const parts = p.replace(/\\$/, '').split('\\');
    const out = [['fx:pc', 'This PC']];
    let acc = '';
    parts.forEach((x, i) => { acc = i === 0 ? x + '\\' : join(acc, x); out.push([acc, i === 0 ? title(acc) : x]); });
    return out;
  }
  let addrEdit = false;
  function paintAddr() {
    const el = R && R.querySelector('.fx-addr'); if (!el) return;
    const t = tab();
    R.querySelector('.fx-back').disabled = t.idx <= 0;
    R.querySelector('.fx-fwd').disabled = t.idx >= t.hist.length - 1;
    R.querySelector('.fx-up').disabled = t.path === 'fx:home';
    if (addrEdit) {
      if (!el.querySelector('input')) { el.innerHTML = `<input class="fx-addrin" value="${esc(isReal(t.path) ? t.path : '')}" spellcheck="false" placeholder="Type a folder, e.g. C:\\Users">`; const i = el.querySelector('input'); i.focus(); i.select(); }
      return;
    }
    el.innerHTML = crumbs(t.path).map(([p, n], i, a) => `<button class="fx-crumb ${i === a.length - 1 ? 'last' : ''}" data-go="${esc(p)}">${esc(n)}</button>`).join('<i class="fx-cs">›</i>');
    el.scrollLeft = el.scrollWidth;
    const q = R.querySelector('.fx-q');
    if (document.activeElement !== q) q.value = t.path.startsWith('fx:search') ? (t.search || {}).q || '' : '';
    q.placeholder = `Search ${isReal(t.path) ? title(t.path) : t.path.startsWith('fx:search') ? title((t.search || {}).root || '') : 'This PC'}`;
  }
  let openMenu = '';
  function paintTools() {
    const el = R && R.querySelector('.fx-tools'); if (!el) return;
    const n = sel.size, can = view.kind === 'folder' || view.kind === 'search', inFolder = view.kind === 'folder';
    if (view.kind === 'bin') {
      el.innerHTML = `<button class="chip" data-act="restore" ${n ? '' : 'disabled'}>↶ Put back</button><button class="chip" data-act="empty">Empty the Recycle Bin</button><span class="fx-grow"></span>${viewBtns()}`;
      return;
    }
    el.innerHTML = `<span class="fx-dd"><button class="chip ${openMenu === 'new' ? 'on' : ''}" data-menu="new" ${inFolder ? '' : 'disabled'}>＋ New ▾</button>${openMenu === 'new' ? `<div class="fx-drop"><button data-act="newfolder">${ico('dir')} Folder <kbd>Ctrl+Shift+N</kbd></button><button data-act="newtext">${ico('doc', 'txt')} Text document</button></div>` : ''}</span>
      <i class="fx-vs"></i>
      <button class="ico" data-act="cut" title="Cut (Ctrl+X)" ${n && can ? '' : 'disabled'}>✂</button>
      <button class="ico" data-act="copy" title="Copy (Ctrl+C)" ${n && can ? '' : 'disabled'}>⧉</button>
      <button class="ico" data-act="paste" title="Paste (Ctrl+V)" ${inFolder ? '' : 'disabled'}>📋</button>
      <button class="ico" data-act="rename" title="Rename (F2)" ${n === 1 && can ? '' : 'disabled'}>✎</button>
      <button class="ico" data-act="delete" title="Delete — to the Recycle Bin (Del)" ${n && can ? '' : 'disabled'}>🗑</button>
      <i class="fx-vs"></i>
      <span class="fx-grow"></span>
      ${viewBtns()}
      <span class="fx-dd"><button class="chip ${openMenu === 'more' ? 'on' : ''}" data-menu="more" title="More">⋯</button>${openMenu === 'more' ? `<div class="fx-drop right">
        <button data-act="hidden">${FX.hidden ? '✓' : '<i></i>'} Show hidden items</button><button data-act="ext">${FX.ext ? '✓' : '<i></i>'} File name extensions</button><button data-act="pane">${FX.pane ? '✓' : '<i></i>'} Details on the left page</button>
        <hr><button data-act="selall">Select all <kbd>Ctrl+A</kbd></button><button data-act="invert">Invert selection</button>
        ${inFolder ? `<hr><button data-act="terminal">Open a terminal here</button><button data-act="folderexplorer">Open in File Explorer</button><button data-act="folderprops">Properties of this folder</button>` : ''}</div>` : ''}</span>`;
  }
  function viewBtns() {
    const s = FX.sort, sn = { n: 'Name', m: 'Date', t: 'Type', s: 'Size' }[s.k] || 'Name';
    return `<span class="fx-dd"><button class="chip ${openMenu === 'sort' ? 'on' : ''}" data-menu="sort" title="Sort">⇅ ${sn} ${s.d > 0 ? '↑' : '↓'}</button>${openMenu === 'sort' ? `<div class="fx-drop right">${[['n', 'Name'], ['m', 'Date modified'], ['t', 'Type'], ['s', 'Size']].map(([k, n]) => `<button data-sort="${k}">${s.k === k ? '✓' : '<i></i>'} ${n}</button>`).join('')}<hr><button data-dir="1">${s.d > 0 ? '✓' : '<i></i>'} Ascending</button><button data-dir="-1">${s.d < 0 ? '✓' : '<i></i>'} Descending</button></div>` : ''}</span>
      <span class="seg fx-views">${[['details', '☰', 'Details'], ['icons', '▦', 'Icons'], ['big', '▣', 'Large icons']].map(([v, g, t]) => `<button class="chip ${FX.view === v ? 'on' : ''}" data-view="${v}" title="${t}">${g}</button>`).join('')}</span>`;
  }

  /* ---------- the list ---------- */
  function order(rows) {
    const { k, d } = FX.sort;
    const key = (r) => k === 'm' ? r.m || 0 : k === 's' ? (r.s ?? -1) : k === 't' ? typeName(r).toLowerCase() : r.n.toLowerCase();
    const coll = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
    return rows.slice().sort((a, b) => {
      if (a.d !== b.d && view.kind !== 'bin') return a.d ? -1 : 1;
      const x = key(a), y = key(b);
      const c = typeof x === 'string' ? coll.compare(x, y) : x - y;
      return (c || coll.compare(a.n, b.n)) * d;
    });
  }
  const COLS = { folder: [['n', 'Name'], ['m', 'Date modified'], ['t', 'Type'], ['s', 'Size']], search: [['n', 'Name'], ['f', 'Folder'], ['m', 'Date modified'], ['s', 'Size']],
    bin: [['n', 'Name'], ['f', 'Deleted from'], ['m', 'Date deleted'], ['s', 'Size']], net: [['n', 'Name'], ['f', 'Path']] };
  const ROWH = 30;
  function geometry(el) {
    if (FX.view === 'details') return { per: 1, h: ROWH, head: 30 };
    const tw = FX.view === 'big' ? 148 : 104, th = FX.view === 'big' ? 156 : 104;
    return { per: Math.max(1, Math.floor((el.clientWidth - 12) / tw)), h: th, head: 0, tw };
  }
  function paintList(keepScroll = true) {
    const el = R && R.querySelector('.fx-list'); if (!el) return;
    if (view.kind === 'home' || view.kind === 'pc') return paintHome(el);
    if (view.err) { el.innerHTML = `<div class="fx-empty bad">${esc(view.err)}<button class="chip fx-retry">Try again</button></div>`; return; }
    if (view.busy && !view.rows.length) { el.innerHTML = '<div class="fx-empty">Opening…</div>'; return; }
    shown = order(view.rows.filter((r) => FX.hidden || !(r.h || r.y)));
    const g = geometry(el), cols = COLS[view.kind] || COLS.folder;
    const rowsN = Math.ceil(shown.length / g.per);
    let win = el.querySelector('.fx-win'), body = el.querySelector('.fx-body');
    if (!body || el.dataset.mode !== FX.view + view.kind) {
      el.dataset.mode = FX.view + view.kind;
      el.innerHTML = (FX.view === 'details' ? `<div class="fx-head">${cols.map(([k, n]) => `<button class="fx-col c-${k}" data-sortcol="${k}">${n}${FX.sort.k === k ? (FX.sort.d > 0 ? ' ▴' : ' ▾') : ''}</button>`).join('')}</div>` : '')
        + '<div class="fx-body"><div class="fx-win"></div></div>';
      body = el.querySelector('.fx-body'); win = el.querySelector('.fx-win');
      if (!keepScroll) el.scrollTop = 0;
    } else if (FX.view === 'details') {
      el.querySelector('.fx-head').innerHTML = cols.map(([k, n]) => `<button class="fx-col c-${k}" data-sortcol="${k}">${n}${FX.sort.k === k ? (FX.sort.d > 0 ? ' ▴' : ' ▾') : ''}</button>`).join('');
    }
    body.style.height = Math.max(rowsN * g.h, 1) + 'px';
    el.classList.toggle('grid', FX.view !== 'details'); el.classList.toggle('big', FX.view === 'big');
    if (!shown.length) { win.innerHTML = `<div class="fx-empty">${view.busy ? 'Opening…' : view.kind === 'search' ? (view.done ? 'Nothing found' : 'Searching…') : view.kind === 'bin' ? 'The Recycle Bin is empty' : 'This folder is empty'}</div>`; win.style.transform = ''; return; }
    const top = Math.max(0, el.scrollTop - g.head), vis = Math.ceil(el.clientHeight / g.h) + 4;
    const r0 = Math.max(0, Math.floor(top / g.h) - 2), r1 = Math.min(rowsN, r0 + vis + 2);
    win.style.transform = `translateY(${r0 * g.h}px)`;
    const slice = shown.slice(r0 * g.per, r1 * g.per), base = r0 * g.per;
    const exes = slice.filter((r) => isReal(r.p) && /\.(exe|lnk|ico)$/i.test(r.n)).map((r) => r.p);
    if (exes.length) loadExeIcons(exes);
    if (FX.view === 'details') {
      win.innerHTML = slice.map((r, j) => {
        const i = base + j, ren = renaming === r.p;
        return `<div class="fx-row ${sel.has(r.p) ? 'sel' : ''} ${focusI === i ? 'focus' : ''} ${cutSet.has(r.p) ? 'cut' : ''} ${r.h ? 'hid' : ''}" data-i="${i}" draggable="${!ren && view.kind !== 'net' && view.kind !== 'bin'}">
          <span class="c-n">${rowIcon(r, false)}${ren ? `<input class="fx-ren" value="${esc(r.n)}" spellcheck="false">` : `<span class="fx-nm">${esc(shownName(r))}</span>`}</span>
          ${cols.slice(1).map(([k]) => `<span class="c-${k}">${esc(k === 'm' ? when(r.m) : k === 't' ? typeName(r) : k === 's' ? size(r.s) : k === 'f' ? (r.from || r.p2 || r.path || '') : '')}</span>`).join('')}</div>`;
      }).join('');
    } else {
      const rows = [];
      for (let k = 0; k < slice.length; k += g.per) rows.push(slice.slice(k, k + g.per));
      win.innerHTML = rows.map((row, ri) => `<div class="fx-trow" style="height:${g.h}px">${row.map((r, j) => {
        const i = base + ri * g.per + j, ren = renaming === r.p;
        return `<div class="fx-tile ${sel.has(r.p) ? 'sel' : ''} ${focusI === i ? 'focus' : ''} ${cutSet.has(r.p) ? 'cut' : ''} ${r.h ? 'hid' : ''}" data-i="${i}" style="width:${g.tw - 8}px" draggable="${!ren && view.kind !== 'net' && view.kind !== 'bin'}" title="${esc(r.n)}">
          ${rowIcon(r, true)}${ren ? `<input class="fx-ren" value="${esc(r.n)}" spellcheck="false">` : `<span class="fx-nm">${esc(shownName(r))}</span>`}</div>`;
      }).join('')}</div>`).join('');
    }
    const ri = win.querySelector('.fx-ren');
    if (ri && document.activeElement !== ri) { ri.focus(); const dot = ri.value.lastIndexOf('.'); ri.setSelectionRange(0, dot > 0 && !shown.find((r) => r.p === renaming)?.d ? dot : ri.value.length); }
  }
  // Start and This PC: your places as tiles, drives with how full they are
  function paintHome(el) {
    shown = [];
    el.dataset.mode = 'home';
    el.classList.remove('grid', 'big');
    const pl = places || { folders: [], drives: [] };
    const tile = (p, name, ic, sub) => `<button class="fx-place" data-go="${esc(p)}" title="${esc(p)}">${ic}<span><b>${esc(name)}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
    const drv = pl.drives.map((d) => `<button class="fx-place fx-drv" data-go="${esc(d.path)}">${ico(d.kind === 'usb' ? 'usb' : d.kind === 'network' ? 'network' : 'drive')}<span><b>${esc(d.label || 'Local Disk')} (${d.letter}:)</b>
        ${d.total ? `<i class="fx-use ${d.free / d.total < 0.1 ? 'low' : ''}"><i style="width:${Math.round((1 - d.free / d.total) * 100)}%"></i></i><small>${size(d.free)} free of ${size(d.total)}</small>` : `<small>${d.ready ? '' : 'Not ready'}</small>`}</span></button>`).join('');
    const folders = pl.folders.filter((f) => f.kind !== 'home').map((f) => tile(f.path, f.name, ico(f.kind))).join('');
    const pins = (quick || []).filter((q) => !pl.folders.some((f) => f.path.toLowerCase() === q.path.toLowerCase())).map((q) => tile(q.path, q.name, ico('dir'), esc(q.path))).join('');
    el.innerHTML = `<div class="fx-home">
      ${view.kind === 'home' ? `<h4 class="ws-sub">Your folders</h4><div class="fx-places">${folders}${tile('fx:bin', 'Recycle Bin', ico('bin'))}</div>
        ${pins ? `<h4 class="ws-sub">Pinned in Quick access</h4><div class="fx-places">${pins}</div>` : ''}` : `<h4 class="ws-sub">Folders</h4><div class="fx-places">${folders}</div>`}
      <h4 class="ws-sub">Drives</h4><div class="fx-places drives">${drv || '<small class="muted-s">Reading drives…</small>'}</div></div>`;
  }

  /* ---------- going places ---------- */
  async function go(p, opts = {}) {
    const t = tab();
    if (!opts.noHist && p !== t.path) { t.hist = t.hist.slice(0, t.idx + 1); t.hist.push(p); if (t.hist.length > 60) t.hist.shift(); t.idx = t.hist.length - 1; }
    t.path = p; addrEdit = false; openMenu = ''; renaming = null;
    if (!opts.keepSel) { sel.clear(); anchor = -1; focusI = -1; }
    keep(); paintTabs(); paintAddr();
    await read(opts.keepSel);
    if (isReal(p)) expandTo(p); else paintTree();
  }
  let readGen = 0;
  async function read(keepSel) {
    const p = tab().path, my = ++readGen;
    const kind = p === 'fx:home' ? 'home' : p === 'fx:pc' ? 'pc' : p === 'fx:bin' ? 'bin' : p.startsWith('fx:net') ? 'net' : p.startsWith('fx:search') ? 'search' : 'folder';
    if (!keepSel || view.path !== p) view = { path: p, rows: [], err: '', busy: true, kind, stamp: null };
    else view.busy = true;
    paintTools(); paintList(false); paintStatus(); paintInfo();
    try {
      if (kind === 'home' || kind === 'pc') { if (!places) await loadPlaces(); view.rows = []; }
      else if (kind === 'bin') view.rows = (await A().bin()).map((r) => ({ ...r, p: r.id }));
      else if (kind === 'net') view.rows = (await A().network(p.slice(7))).map((r) => ({ n: r.n, d: true, p: r.path, path: r.path }));
      else if (kind === 'search') return runSearch(my);
      else {
        const r = await A().list(p);
        if (my !== readGen) return;
        view.rows = r.items.map((x) => ({ ...x, p: join(p, x.n) }));
        A().stamp(p).then((s) => { if (my === readGen) view.stamp = s; }).catch(() => {});
      }
      view.err = '';
    } catch (e) { if (my !== readGen) return; view.err = String((e && e.message) || e); view.rows = []; }
    if (my !== readGen) return;
    view.busy = false;
    if (keepSel) { const have = new Set(view.rows.map((r) => r.p)); sel = new Set([...sel].filter((x) => have.has(x))); }
    paintTools(); paintList(); paintStatus(); paintInfo();
  }
  async function runSearch(my) {
    const s = tab().search || {};
    view.done = false;
    try {
      const r = await A().search(s.root, s.q, FX.hidden);
      if (my !== readGen || r.stale) return;
      view.rows = r.items.map((x) => ({ ...x, p: join(x.p, x.n), p2: x.p })); view.done = true; view.err = '';
      view.partial = !r.done;
    } catch (e) { view.err = String((e && e.message) || e); }
    view.busy = false; paintTools(); paintList(); paintStatus(); paintInfo();
  }
  function search(q) {
    const t = tab();
    const root = t.path.startsWith('fx:search') ? (t.search || {}).root : isReal(t.path) ? t.path : null;
    if (!q.trim()) { if (t.path.startsWith('fx:search')) back(); return; }
    if (!root) { status('Open a folder or drive first — the search looks inside it'); return; }
    t.search = { root, q: q.trim() };
    go('fx:search:' + Date.now());
  }
  const back = () => { const t = tab(); if (t.idx > 0) { t.idx--; go(t.hist[t.idx], { noHist: true }); } };
  const fwd = () => { const t = tab(); if (t.idx < t.hist.length - 1) { t.idx++; go(t.hist[t.idx], { noHist: true }); } };
  const up = () => { const t = tab(); if (t.path.startsWith('fx:search')) return go((t.search || {}).root || 'fx:home'); go(parentOf(t.path)); };
  async function loadPlaces() {
    try { places = await A().places(); } catch { places = { folders: [], drives: [] }; }
    paintTree(); if (view.kind === 'home' || view.kind === 'pc') paintList();
    if (!quick) A().quick().then((q) => { quick = q || []; paintTree(); if (view.kind === 'home') paintList(); }).catch(() => { quick = []; paintTree(); });
  }

  /* ---------- status line ---------- */
  let statusMsg = '', statusTimer = 0;
  function status(m) { statusMsg = m; clearTimeout(statusTimer); statusTimer = setTimeout(() => { statusMsg = ''; paintStatus(); }, 5000); paintStatus(); }
  function paintStatus() {
    const el = R && R.querySelector('.fx-status'); if (!el) return;
    const picked = shown.filter((r) => sel.has(r.p)), bytes = picked.filter((r) => !r.d).reduce((a, r) => a + (r.s || 0), 0);
    const d = driveOf(tab().path);
    const n = view.kind === 'home' || view.kind === 'pc' ? '' : `${shown.length.toLocaleString()} item${shown.length === 1 ? '' : 's'}${view.partial ? ' (search stopped at 3,000 — narrow it down)' : ''}`;
    el.innerHTML = `<span>${n}${picked.length ? ` · <b>${picked.length} chosen</b>${bytes ? ' · ' + size(bytes) : ''}` : ''}</span>
      ${statusMsg ? `<span class="fx-smsg">${esc(statusMsg)}</span>` : ''}<span class="fx-grow"></span>${d && d.total ? `<span>${size(d.free)} free on ${d.letter}:</span>` : ''}${clip ? `<span class="fx-clip" title="${esc(clip.paths.join('\n'))}">${clip.cut ? '✂' : '⧉'} ${clip.paths.length} on the clipboard</span>` : ''}`;
  }

  /* ---------- doing things ---------- */
  const picked = () => shown.filter((r) => sel.has(r.p));
  const pickedPaths = () => picked().map((r) => r.p);
  function openRow(r, newTab) {
    if (!r) return;
    if (view.kind === 'bin') return;
    const host = /^\\\\([^\\]+)\\?$/.exec(r.p); if (host) return go('fx:net:' + host[1]);
    if (r.d) { if (newTab) return openTab(r.p); return go(r.p); }
    if (/\.(iso|img)$/i.test(r.n)) return doMount(r.p);
    A().open(r.p).catch((e) => status(String(e.message || e)));
  }
  function openTab(p) { FX.tabs.push({ path: p, hist: [p], idx: 0 }); FX.act = FX.tabs.length - 1; go(p, { noHist: true }); }
  function closeTab(i) {
    if (FX.tabs.length < 2) return;
    FX.tabs.splice(i, 1);
    if (FX.act >= FX.tabs.length || FX.act > i) FX.act = Math.max(0, FX.act - (FX.act > i || FX.act >= FX.tabs.length ? 1 : 0));
    go(tab().path, { noHist: true });
  }
  async function doCopy(cut) {
    const ps = pickedPaths(); if (!ps.length) return;
    clip = { paths: ps, cut }; cutSet = new Set(cut ? ps : []);
    if (real()) A().clipSet(ps, cut).catch(() => {});
    status(`${cut ? 'Cut' : 'Copied'} ${ps.length} item${ps.length === 1 ? '' : 's'} — paste with Ctrl+V (here or in File Explorer)`);
    paintList(); paintStatus();
  }
  async function doPaste(dest) {
    dest = dest || tab().path; if (!isReal(dest)) return;
    let c = clip;
    if (real()) { try { const w = await A().clipGet(); if (w && w.paths && w.paths.length && (!c || w.paths.join('|') !== c.paths.join('|'))) c = { paths: w.paths, cut: !!w.cut }; } catch {} }
    if (!c || !c.paths.length) return status('Nothing to paste — copy or cut something first');
    status(c.cut ? 'Moving…' : 'Copying…');
    try {
      await A().transfer(c.paths, dest, c.cut);
      if (c.cut) { clip = null; cutSet.clear(); }
      status(c.cut ? 'Moved' : 'Copied');
    } catch (e) { status(String(e.message || e)); }
    refresh(true);
  }
  async function doDelete(permanent) {
    const ps = pickedPaths(); if (!ps.length || (view.kind !== 'folder' && view.kind !== 'search')) return;
    if (permanent && !(await ask(`Delete ${ps.length === 1 ? `“${baseName(ps[0])}”` : ps.length + ' items'} for good?`, 'They skip the Recycle Bin and can’t be put back.', 'Delete for good'))) return;
    try { await A().remove(ps, permanent); status(permanent ? 'Deleted' : `Moved ${ps.length} item${ps.length === 1 ? '' : 's'} to the Recycle Bin`); }
    catch (e) { status(String(e.message || e)); }
    sel.clear(); refresh(true);
  }
  async function doNew(kind) {
    const d = tab().path; if (!isReal(d)) return;
    try {
      const r = await A().newItem(d, kind);
      await read(true);
      const p = join(d, r.name);
      sel = new Set([p]); focusI = shown.findIndex((x) => x.p === p); renaming = p; scrollToFocus(); paintList();
    } catch (e) { status(String(e.message || e)); }
  }
  function startRename() { const r = picked(); if (r.length !== 1 || (view.kind !== 'folder' && view.kind !== 'search')) return; renaming = r[0].p; paintList(); }
  async function finishRename(commit) {
    const inp = R && R.querySelector('.fx-ren'); const p = renaming; renaming = null;
    if (!inp || !p) return paintList();
    const name = inp.value.trim();
    if (!commit || !name || name === baseName(p)) return paintList();
    try { const r = await A().rename(p, name); sel = new Set([r.path || join(parentOf(p), name)]); status('Renamed'); }
    catch (e) { status(String(e.message || e)); }
    refresh(true);
  }
  function refresh(keepSel) { dirs.delete(tab().path); read(keepSel !== false); }
  function act(a, extra) {
    const ps = pickedPaths(), one = picked()[0];
    switch (a) {
      case 'open': return one && openRow(one);
      case 'opentab': return one && one.d && openTab(one.p);
      case 'with': return one && A().open(one.p, 'with');
      case 'admin': return one && A().open(one.p, 'admin');
      case 'edit': return one && A().open(one.p, 'edit');
      case 'props': return ps.length && showProps(ps);
      case 'mount': return one && doMount(one.p);
      case 'explorer': return one && A().open(one.p, 'explorer');
      case 'copypath': { navigator.clipboard && navigator.clipboard.writeText(ps.map((p) => `"${p}"`).join('\n')); return status(ps.length > 1 ? 'Paths copied' : 'Path copied'); }
      case 'cut': return doCopy(true);
      case 'copy': return doCopy(false);
      case 'paste': return doPaste(extra);
      case 'rename': return startRename();
      case 'delete': return doDelete(false);
      case 'nuke': return doDelete(true);
      case 'newfolder': openMenu = ''; return doNew('folder');
      case 'newtext': openMenu = ''; return doNew('text');
      case 'zip': status('Making the ZIP…'); return A().zip(ps, isReal(tab().path) ? tab().path : parentOf(ps[0])).then(() => { status('ZIP made'); refresh(true); }).catch((e) => status(String(e.message || e)));
      case 'unzip': status('Unpacking…'); return A().unzip(one.p).then((r) => { status('Unpacked'); refresh(true); if (r && r.path) sel = new Set([r.path]); }).catch((e) => status(String(e.message || e)));
      case 'pin': return A().pin(one ? one.p : tab().path, true).then(() => { status('Pinned to Quick access'); quick = null; loadPlaces(); }).catch((e) => status(String(e.message || e)));
      case 'unpin': return A().pin(extra || (one && one.p), false).then(() => { status('Taken off Quick access'); quick = null; loadPlaces(); }).catch((e) => status(String(e.message || e)));
      case 'restore': if (!ps.length) return; return A().binRestore(ps).then((r) => { status(r && r.errors && r.errors.length ? r.errors[0] : `Put back ${(r && r.restored) || ps.length}`); refresh(false); }).catch((e) => status(String(e.message || e)));
      case 'empty': return ask('Empty the Recycle Bin?', 'Everything in it is deleted for good.', 'Empty it').then((ok) => ok && A().binEmpty().then(() => { status('Recycle Bin emptied'); refresh(false); }));
      case 'selall': openMenu = ''; sel = new Set(shown.map((r) => r.p)); paintList(); paintTools(); paintStatus(); return paintInfo();
      case 'invert': openMenu = ''; sel = new Set(shown.filter((r) => !sel.has(r.p)).map((r) => r.p)); paintList(); paintTools(); paintStatus(); return paintInfo();
      case 'hidden': FX.hidden = !FX.hidden; dirs.clear(); keep(); paintTree(); paintTools(); paintList(); paintStatus(); return;
      case 'ext': FX.ext = !FX.ext; keep(); paintTools(); return paintList();
      case 'pane': FX.pane = !FX.pane; keep(); paintTools(); return paintInfo();
      case 'terminal': openMenu = ''; paintTools(); return A().open(tab().path, 'terminal');
      case 'folderexplorer': openMenu = ''; paintTools(); return A().open(tab().path, 'folder');
      case 'folderprops': openMenu = ''; paintTools(); return showProps([tab().path]);
      case 'newtab': return openTab(extra || 'fx:home');
    }
  }
  function ask(t, txt, yes) {
    return new Promise((done) => {
      const el = document.createElement('div');
      el.className = 'twb-ask';
      el.innerHTML = `<div class="twb-ask-card" role="dialog" aria-modal="true"><h3>${esc(t)}</h3><p>${esc(txt)}</p><div class="twb-ask-btns"><button class="chip twb-ask-no">Cancel</button><button class="gold-btn twb-ask-yes">${esc(yes)}</button></div></div>`;
      const close = (v) => { document.removeEventListener('keydown', key, true); el.remove(); done(v); };
      const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(false); } else if (e.key === 'Enter') { e.stopPropagation(); close(true); } };
      el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.twb-ask-no')) close(false); else if (e.target.closest('.twb-ask-yes')) close(true); });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(el); el.querySelector('.twb-ask-yes').focus();
    });
  }

  /* ---------- disk images ---------- */
  async function doMount(p) {
    status('Mounting…');
    try {
      const r = await A().mount(p);
      places = null; await loadPlaces();
      if (r && r.path) { status(`Mounted as ${r.path.slice(0, 2)} — right-click the drive to eject it`); openTab(r.path); }
      else status('Mounted');
    } catch (e) { status(String(e.message || e)); }
  }
  async function doEject(p) {
    status('Ejecting…');
    try {
      await A().eject(p.slice(0, 1));
      FX.tabs.forEach((t) => { if (t.path.toUpperCase().startsWith(p.slice(0, 2).toUpperCase())) { t.path = 'fx:pc'; t.hist = ['fx:pc']; t.idx = 0; } });
      places = null; await loadPlaces(); go(tab().path, { noHist: true });
      status(`${p.slice(0, 2)} ejected`);
    } catch (e) { status(String(e.message || e)); }
  }

  /* ---------- Properties: the book's own window ---------- */
  const fullDate = (t) => t ? new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
  const exact = (b) => `${size(b)}${b >= 1024 ? ` <small>(${Math.round(b).toLocaleString()} bytes)</small>` : ''}`;
  function propsWin(title, iconHtml) {
    const el = document.createElement('div');
    el.className = 'twb-ask fx-props';
    el.innerHTML = `<div class="twb-ask-card fx-pcard" role="dialog" aria-modal="true" aria-label="Properties"><div class="fx-phead">${iconHtml}<h3>${esc(title)}</h3><button class="ico fx-px" title="Close (Esc)">×</button></div><div class="fx-pbody"><p class="muted-s">Reading…</p></div><div class="fx-pfoot"><span class="fx-pmsg"></span><button class="gold-btn sm fx-pok">Close</button></div></div>`;
    const close = () => { document.removeEventListener('keydown', key, true); el.remove(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    el.addEventListener('mousedown', (e) => { if (e.target === el) close(); });
    el.querySelector('.fx-px').onclick = close; el.querySelector('.fx-pok').onclick = close;
    document.addEventListener('keydown', key, true);
    document.body.appendChild(el);
    return { el, body: el.querySelector('.fx-pbody'), msg: (m, bad) => { const x = el.querySelector('.fx-pmsg'); x.textContent = m; x.classList.toggle('bad', !!bad); }, close };
  }
  async function showProps(paths) {
    if (paths.length > 1) return multiProps(paths);
    const p = paths[0];
    const row = shown.find((r) => r.p === p);
    const w = propsWin(baseName(p) || p, row ? rowIcon(row, false) : ico(/^[A-Za-z]:\\$/.test(p) ? 'drive' : 'dir'));
    let x;
    try { x = await A().props(p); } catch (e) { w.body.innerHTML = `<p class="bad">${esc(String(e.message || e))}</p>`; return; }
    if (x.drive) return driveProps(w, x);
    const tabs = [['gen', 'General']].concat(x.desc || x.product || x.version || x.company ? [['det', 'Details']] : []).concat(x.target ? [['lnk', 'Shortcut']] : []);
    const paint = (t) => {
      w.body.innerHTML = `${tabs.length > 1 ? `<div class="seg fx-ptabs">${tabs.map(([k, n]) => `<button class="chip ${k === t ? 'on' : ''}" data-pt="${k}">${n}</button>`).join('')}</div>` : ''}` + (t === 'det' ? `<dl class="fx-pdl">
          ${[['File description', x.desc], ['Product', x.product], ['Version', x.version], ['Made by', x.company], ['Copyright', x.copyright]].filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
        : t === 'lnk' ? `<dl class="fx-pdl"><dt>Opens</dt><dd class="fx-psel">${esc(x.target)}</dd>${x.args ? `<dt>With</dt><dd class="fx-psel">${esc(x.args)}</dd>` : ''}${x.startIn ? `<dt>Starts in</dt><dd class="fx-psel">${esc(x.startIn)}</dd>` : ''}</dl>
          <div class="fx-pbtns"><button class="chip" data-pa="target">Show where it points</button></div>`
        : `<dl class="fx-pdl">
          <dt>Name</dt><dd class="fx-psel">${esc(x.name)}</dd>
          <dt>Type</dt><dd>${esc(x.type || (x.dir ? 'File folder' : (x.ext ? x.ext.toUpperCase() + ' file' : 'File')))}${x.ext && !x.dir ? ` <small>(.${esc(x.ext)})</small>` : ''}</dd>
          ${x.dir ? '' : `<dt>Opens with</dt><dd>${esc(x.app || 'Nothing chosen')} <button class="chip sm" data-pa="with">Change…</button></dd>`}
          <dt>Location</dt><dd class="fx-psel">${esc(x.where)}</dd>
          <dt>Size</dt><dd class="fx-psize">${x.dir ? '<button class="chip sm" data-pa="count">Work it out</button>' : exact(x.size)}</dd>
          ${x.dir ? '' : `<dt>Size on disk</dt><dd>${exact(x.disk)}</dd>`}
          <hr><dt>Made</dt><dd>${fullDate(x.created)}</dd><dt>Changed</dt><dd>${fullDate(x.modified)}</dd><dt>Opened</dt><dd>${fullDate(x.accessed)}</dd>
          <hr><dt>Marked</dt><dd class="fx-pattr">
            <label class="fx-pchk"><input type="checkbox" data-attr="readonly" ${x.readonly ? 'checked' : ''}> Read-only</label>
            <label class="fx-pchk"><input type="checkbox" data-attr="hidden" ${x.hidden ? 'checked' : ''}> Hidden</label>
            ${[x.system ? 'system file' : '', x.compressed ? 'compressed' : '', x.encrypted ? 'encrypted' : '', x.link ? 'link' : ''].filter(Boolean).map((t) => `<small class="fx-ptag">${t}</small>`).join('')}</dd>
        </dl>
        ${x.blocked ? `<div class="fx-pwarn"><b>From another computer</b><span>Windows may block this file to keep the PC safe. Only unblock it if you trust where it came from.</span><button class="chip" data-pa="unblock">Unblock</button></div>` : ''}`);
    };
    let cur = 'gen'; paint(cur);
    w.body.addEventListener('click', async (e) => {
      const t = e.target.closest('[data-pt]'); if (t) { cur = t.dataset.pt; return paint(cur); }
      const a = e.target.closest('[data-pa]'); if (!a) return;
      const what = a.dataset.pa;
      try {
        if (what === 'with') { await A().open(p, 'with'); }
        if (what === 'target') { w.close(); const tp = x.target; if (tp) { const up = parentOf(tp); if (isReal(up)) { await go(up); const hit = shown.findIndex((r) => r.p.toLowerCase() === tp.toLowerCase()); if (hit >= 0) { choose(hit); scrollToFocus(); } } } }
        if (what === 'count') { a.textContent = 'Counting…'; const s = await A().size(p); w.body.querySelector('.fx-psize').innerHTML = `${exact(s.bytes)}<br><small>${s.files.toLocaleString()} files, ${s.folders.toLocaleString()} folders${s.partial ? ' — so far (it took too long)' : ''}</small>`; }
        if (what === 'unblock') { await A().unblock(p); x.blocked = false; paint(cur); w.msg('Unblocked'); }
      } catch (er) { w.msg(String(er.message || er), true); }
    });
    w.body.addEventListener('change', async (e) => {
      const c = e.target.closest('[data-attr]'); if (!c) return;
      try { await A().setAttr(p, c.dataset.attr === 'readonly' ? c.checked : null, c.dataset.attr === 'hidden' ? c.checked : null); x[c.dataset.attr] = c.checked; w.msg('Saved'); refresh(true); }
      catch (er) { c.checked = !c.checked; w.msg(String(er.message || er), true); }
    });
  }
  function driveProps(w, x) {
    const used = x.total - x.free, pct = x.total ? used / x.total : 0;
    const L2 = x.path.slice(0, 1);
    const ring = `<svg class="fx-pring" viewBox="0 0 120 120"><circle cx="60" cy="60" r="48" fill="none" stroke="rgba(var(--ink-rgb),.6)" stroke-width="18"/>
      <circle cx="60" cy="60" r="48" fill="none" stroke="${pct > 0.9 ? '#e0605a' : 'var(--gold)'}" stroke-width="18" stroke-dasharray="${(pct * 301.6).toFixed(1)} 302" transform="rotate(-90 60 60)"/>
      <text x="60" y="66" text-anchor="middle" font-size="20" fill="var(--text)" font-family="Segoe UI">${Math.round(pct * 100)}%</text></svg>`;
    const kind = { fixed: 'Local disk', usb: 'USB drive', cd: 'Disc / mounted image', network: 'Network drive', ram: 'RAM disk' }[x.kind] || 'Drive';
    w.body.innerHTML = `<div class="fx-pdrive">${ring}<dl class="fx-pdl">
        <dt>Name</dt><dd><input class="fx-plabel" value="${esc(x.label)}" maxlength="32" placeholder="${esc(kind)}"> <button class="chip sm" data-pa="label">Rename</button></dd>
        <dt>Kind</dt><dd>${kind} · ${esc(x.fs || '?')}</dd>
        <dt>Used</dt><dd>${exact(used)}</dd><dt>Free</dt><dd>${exact(x.free)}</dd><dt>Size</dt><dd>${exact(x.total)}</dd>
        <dt>Serial</dt><dd>${esc(x.serial)}</dd></dl></div>
      <div class="fx-pbtns">${/^(cd|usb)$/.test(x.kind) ? '<button class="chip" data-pa="eject">Eject</button>' : ''}<button class="chip" data-pa="clean">Disk Cleanup</button><button class="chip" data-pa="check">Check for errors</button></div>`;
    w.body.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-pa]'); if (!a) return;
      try {
        if (a.dataset.pa === 'label') { await A().label(L2, w.body.querySelector('.fx-plabel').value); w.msg('Renamed'); places = null; loadPlaces(); paintTabs(); }
        if (a.dataset.pa === 'eject') { w.close(); doEject(x.path); }
        if (a.dataset.pa === 'clean') { await A().open(x.path, 'cleanup'); w.msg('Disk Cleanup opened'); }
        if (a.dataset.pa === 'check') { await A().open(x.path, 'checkdisk'); w.msg('Windows is checking the drive'); }
      } catch (er) { w.msg(String(er.message || er), true); }
    });
  }
  async function multiProps(paths) {
    const rows = shown.filter((r) => paths.includes(r.p)), files = rows.filter((r) => !r.d), dirsN = rows.length - files.length;
    const w = propsWin(`${paths.length} items`, ico('documents'));
    let bytes = files.reduce((a, r) => a + (r.s || 0), 0);
    const paint = (extra) => { w.body.innerHTML = `<dl class="fx-pdl"><dt>Chosen</dt><dd>${files.length} file${files.length === 1 ? '' : 's'}${dirsN ? `, ${dirsN} folder${dirsN === 1 ? '' : 's'}` : ''}</dd>
      <dt>Size</dt><dd>${exact(bytes)}${extra || ''}</dd><dt>Location</dt><dd class="fx-psel">${esc(isReal(tab().path) ? tab().path : 'several places')}</dd></dl>
      ${dirsN ? '<div class="fx-pbtns"><button class="chip" data-pa="count">Count what is in the folders</button></div>' : ''}`; };
    paint();
    w.body.addEventListener('click', async (e) => {
      if (!e.target.closest('[data-pa="count"]')) return;
      e.target.textContent = 'Counting…';
      let nf = files.length, nd = dirsN;
      for (const r of rows.filter((r) => r.d)) { try { const s = await A().size(r.p); bytes += s.bytes; nf += s.files; nd += s.folders; } catch {} }
      paint(`<br><small>${nf.toLocaleString()} files, ${nd.toLocaleString()} folders in all</small>`);
    });
  }

  /* ---------- right-click menu ---------- */
  let menuEl = null, docWired = false;
  function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } }
  function contextMenu(x, y, items) {
    closeMenu();
    menuEl = document.createElement('div');
    menuEl.className = 'fx-menu';
    menuEl.innerHTML = items.map((it) => it === '-' ? '<hr>' : `<button data-m="${it[0]}" ${it[3] ? 'disabled' : ''}>${it[1]}${it[2] ? `<kbd>${it[2]}</kbd>` : ''}</button>`).join('');
    document.body.appendChild(menuEl);
    const w = menuEl.offsetWidth, h = menuEl.offsetHeight;
    menuEl.style.left = Math.min(x, innerWidth - w - 6) + 'px'; menuEl.style.top = Math.min(y, innerHeight - h - 6) + 'px';
    return menuEl;
  }
  function rowMenu(e) {
    const ps = picked(), one = ps.length === 1 ? ps[0] : null, can = view.kind === 'folder' || view.kind === 'search';
    if (view.kind === 'bin') return contextMenu(e.clientX, e.clientY, [['restore', 'Put back'], '-', ['selall', 'Select all', 'Ctrl+A']]);
    const ext = one ? extOf(one.n) : '';
    const pinned = one && one.d && (quick || []).some((q) => q.path.toLowerCase() === one.p.toLowerCase());
    const items = [
      ['open', one && one.d ? 'Open' : 'Open', 'Enter', !ps.length],
      one && one.d ? ['opentab', 'Open in a new tab', 'Middle-click'] : null,
      one && !one.d ? ['with', 'Open with…'] : null,
      one && !one.d && /^(exe|msi|bat|cmd)$/.test(ext) ? ['admin', 'Run as administrator'] : null,
      one && !one.d && /^(txt|md|log|ini|cfg|json|xml|ya?ml|toml|ps1|bat|cmd|reg|csv)$/.test(ext) ? ['edit', 'Edit'] : null,
      '-',
      ['cut', 'Cut', 'Ctrl+X', !can], ['copy', 'Copy', 'Ctrl+C', !can],
      one && one.d && view.kind === 'folder' ? ['pastein', 'Paste into this folder'] : null,
      ['copypath', 'Copy as path', 'Ctrl+Shift+C'],
      '-',
      ['rename', 'Rename', 'F2', !(one && can)], ['delete', 'Delete', 'Del', !can], ['nuke', 'Delete for good', 'Shift+Del', !can],
      '-',
      one && /^(iso|img|vhdx?)$/.test(ext) ? ['mount', 'Mount as a drive'] : null,
      ext === 'zip' && one ? ['unzip', 'Extract here'] : null,
      ['zip', 'Compress to ZIP', '', !can],
      one && one.d ? [pinned ? 'unpin' : 'pin', pinned ? 'Unpin from Quick access' : 'Pin to Quick access'] : null,
      ['explorer', 'Show in File Explorer', '', !one], ['props', 'Properties', 'Alt+Enter', !ps.length]
    ].filter(Boolean);
    contextMenu(e.clientX, e.clientY, items).addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-m]'); if (!b) return; closeMenu();
      if (b.dataset.m === 'pastein') return doPaste(one.p);
      act(b.dataset.m);
    });
  }
  function bgMenu(e) {
    if (view.kind !== 'folder') return;
    contextMenu(e.clientX, e.clientY, [['newfolder', 'New folder', 'Ctrl+Shift+N'], ['newtext', 'New text document'], '-', ['paste', 'Paste', 'Ctrl+V'], ['selall', 'Select all', 'Ctrl+A'], ['refresh', 'Refresh', 'F5'], '-',
      ['terminal', 'Open a terminal here'], ['folderexplorer', 'Open in File Explorer'], ['pinhere', 'Pin this folder to Quick access'], ['folderprops', 'Properties']])
      .addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-m]'); if (!b) return; closeMenu();
        if (b.dataset.m === 'refresh') return refresh(true);
        if (b.dataset.m === 'pinhere') return A().pin(tab().path, true).then(() => { quick = null; loadPlaces(); status('Pinned to Quick access'); });
        act(b.dataset.m);
      });
  }
  function treeMenu(e, p) {
    const pinned = (quick || []).some((q) => q.path.toLowerCase() === p.toLowerCase());
    if (!isReal(p)) return;
    const d = /^[A-Za-z]:\\$/.test(p) && driveOf(p);
    contextMenu(e.clientX, e.clientY, [['go', 'Open'], ['tab', 'Open in a new tab'], '-', ['paste', 'Paste into it'], [pinned ? 'unpin' : 'pin', pinned ? 'Unpin from Quick access' : 'Pin to Quick access'], '-',
      d && /^(cd|usb)$/.test(d.kind) ? ['eject', 'Eject'] : null, ['explorer', 'Open in File Explorer'], ['props', 'Properties']].filter(Boolean))
      .addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-m]'); if (!b) return; closeMenu();
        const m = b.dataset.m;
        if (m === 'go') return go(p);
        if (m === 'tab') return openTab(p);
        if (m === 'paste') return doPaste(p);
        if (m === 'pin' || m === 'unpin') return A().pin(p, m === 'pin').then(() => { quick = null; loadPlaces(); status(m === 'pin' ? 'Pinned to Quick access' : 'Taken off Quick access'); }).catch((er) => status(String(er.message || er)));
        if (m === 'explorer') return A().open(p, 'folder');
        if (m === 'props') return showProps([p]);
        if (m === 'eject') return doEject(p);
      });
  }

  /* ---------- choosing with the mouse and keys ---------- */
  function choose(i, e) {
    const r = shown[i]; if (!r) return;
    if (e && e.shiftKey && anchor >= 0) {
      const [a, b] = [Math.min(anchor, i), Math.max(anchor, i)];
      if (!e.ctrlKey) sel.clear();
      for (let k = a; k <= b; k++) sel.add(shown[k].p);
    } else if (e && e.ctrlKey) { if (sel.has(r.p)) sel.delete(r.p); else sel.add(r.p); anchor = i; }
    else { sel = new Set([r.p]); anchor = i; }
    focusI = i;
    paintList(); paintTools(); paintStatus(); paintInfo();
  }
  function scrollToFocus() {
    const el = R && R.querySelector('.fx-list'); if (!el || focusI < 0) return;
    const g = geometry(el), row = Math.floor(focusI / g.per), y = g.head + row * g.h;
    if (y < el.scrollTop + g.head) el.scrollTop = y - g.head;
    else if (y + g.h > el.scrollTop + el.clientHeight) el.scrollTop = y + g.h - el.clientHeight;
  }
  function onKey(e) {
    if (e.target.classList.contains('fx-ren')) {
      if (e.key === 'Enter') { e.preventDefault(); finishRename(true); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finishRename(false); }
      e.stopPropagation(); return;
    }
    if (e.target.classList.contains('fx-addrin')) {
      e.stopPropagation();
      if (e.key === 'Enter') { let v = e.target.value.trim().replace(/^"|"$/g, ''); if (/^[A-Za-z]:$/.test(v)) v += '\\'; addrEdit = false; if (v) go(v); else paintAddr(); }
      else if (e.key === 'Escape') { addrEdit = false; paintAddr(); }
      return;
    }
    if (e.target.classList.contains('fx-q')) {
      e.stopPropagation();
      if (e.key === 'Enter') search(e.target.value);
      else if (e.key === 'Escape') { e.target.value = ''; if (tab().path.startsWith('fx:search')) back(); R.querySelector('.fx-list').focus(); }
      return;
    }
    if (e.target.matches('input, textarea, select')) return;
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    const el = R.querySelector('.fx-list'), g = geometry(el);
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.altKey && k === 'ArrowLeft') { stop(); return back(); }
    if (e.altKey && k === 'ArrowRight') { stop(); return fwd(); }
    if ((e.altKey && k === 'ArrowUp') || (k === 'Backspace' && !ctrl)) { stop(); return k === 'Backspace' ? back() : up(); }
    if (e.altKey && k === 'Enter') { stop(); return act('props'); }
    if (k === 'F5' || (ctrl && k.toLowerCase() === 'r')) { stop(); return refresh(true); }
    if (k === 'F2') { stop(); return startRename(); }
    if (k === 'F3' || (ctrl && k.toLowerCase() === 'f')) { stop(); return R.querySelector('.fx-q').focus(); }
    if (ctrl && k.toLowerCase() === 'l') { stop(); addrEdit = true; return paintAddr(); }
    if (ctrl && k.toLowerCase() === 't') { stop(); return openTab(isReal(tab().path) ? tab().path : 'fx:home'); }
    if (ctrl && k.toLowerCase() === 'w') { stop(); return closeTab(FX.act); }
    if (ctrl && k === 'Tab') { stop(); FX.act = (FX.act + (e.shiftKey ? FX.tabs.length - 1 : 1)) % FX.tabs.length; return go(tab().path, { noHist: true }); }
    if (ctrl && e.shiftKey && k.toLowerCase() === 'n') { stop(); return doNew('folder'); }
    if (ctrl && e.shiftKey && k.toLowerCase() === 'c') { stop(); return act('copypath'); }
    if (ctrl && k.toLowerCase() === 'a') { stop(); return act('selall'); }
    if (ctrl && k.toLowerCase() === 'c') { stop(); return doCopy(false); }
    if (ctrl && k.toLowerCase() === 'x') { stop(); return doCopy(true); }
    if (ctrl && k.toLowerCase() === 'v') { stop(); return doPaste(); }
    if (k === 'Delete') { stop(); return doDelete(e.shiftKey); }
    if (k === 'Enter') { stop(); const ps = picked(); if (ps.length === 1) return openRow(ps[0], ctrl); ps.filter((r) => !r.d).forEach((r) => openRow(r)); return; }
    if (k === 'Escape') { if (sel.size) { stop(); sel.clear(); paintList(); paintTools(); paintStatus(); paintInfo(); } return; }
    const moves = { ArrowDown: g.per, ArrowUp: -g.per, ArrowRight: g.per > 1 ? 1 : 0, ArrowLeft: g.per > 1 ? -1 : 0, PageDown: g.per * Math.floor(el.clientHeight / g.h), PageUp: -g.per * Math.floor(el.clientHeight / g.h), Home: -1e9, End: 1e9 };
    if (k in moves) {
      stop();
      if (!shown.length || !moves[k]) return;
      const n = Math.max(0, Math.min(shown.length - 1, (focusI < 0 ? 0 : focusI) + moves[k]));
      if (e.shiftKey) { if (anchor < 0) anchor = Math.max(0, focusI); sel = new Set(shown.slice(Math.min(anchor, n), Math.max(anchor, n) + 1).map((r) => r.p)); focusI = n; }
      else choose(n);
      scrollToFocus(); paintList(); paintTools(); paintStatus(); paintInfo();
      return;
    }
    // type the start of a name to jump to it
    if (k.length === 1 && !ctrl && !e.altKey) {
      stop();
      const now = Date.now(); typed = now - typedAt > 900 ? k.toLowerCase() : typed + k.toLowerCase(); typedAt = now;
      const from = typed.length === 1 ? focusI + 1 : Math.max(0, focusI);
      const hit = [...shown.slice(from), ...shown.slice(0, from)].find((r) => r.n.toLowerCase().startsWith(typed));
      if (hit) { choose(shown.indexOf(hit)); scrollToFocus(); paintList(); }
    }
  }

  /* ---------- drag and drop inside the book ---------- */
  let dragPaths = null;
  function dropTarget(t) {
    const row = t.closest('.fx-row, .fx-tile'); if (row) { const r = shown[+row.dataset.i]; return r && r.d && isReal(r.p) ? [row, r.p] : null; }
    const node = t.closest('.fx-node[data-go]'); if (node && isReal(node.dataset.go)) return [node, node.dataset.go];
    const crumb = t.closest('.fx-crumb'); if (crumb && isReal(crumb.dataset.go)) return [crumb, crumb.dataset.go];
    const tb = t.closest('.fx-tab'); if (tb) { const p = FX.tabs[+tb.dataset.tab].path; return isReal(p) ? [tb, p] : null; }
    if (t.closest('.fx-list') && view.kind === 'folder') return [R.querySelector('.fx-list'), tab().path];
    return null;
  }
  function wireDnD(root) {
    root.addEventListener('dragstart', (e) => {
      const row = e.target.closest('.fx-row, .fx-tile'); if (!row) return;
      const r = shown[+row.dataset.i]; if (!r) return;
      if (!sel.has(r.p)) { sel = new Set([r.p]); paintList(); paintInfo(); }
      dragPaths = pickedPaths();
      e.dataTransfer.effectAllowed = 'copyMove';
      e.dataTransfer.setData('text/plain', dragPaths.join('\n'));
    });
    root.addEventListener('dragend', () => { dragPaths = null; document.querySelectorAll('.fx-drop-on').forEach((x) => x.classList.remove('fx-drop-on')); });
    root.addEventListener('dragover', (e) => {
      if (!dragPaths) return;
      const d = dropTarget(e.target);
      document.querySelectorAll('.fx-drop-on').forEach((x) => { if (!d || x !== d[0]) x.classList.remove('fx-drop-on'); });
      if (!d || dragPaths.includes(d[1])) return;
      e.preventDefault();
      const same = (dragPaths[0] || '').slice(0, 2).toLowerCase() === d[1].slice(0, 2).toLowerCase();
      e.dataTransfer.dropEffect = e.ctrlKey ? 'copy' : e.shiftKey || same ? 'move' : 'copy';
      d[0].classList.add('fx-drop-on');
    });
    root.addEventListener('drop', (e) => {
      if (!dragPaths) return;
      const d = dropTarget(e.target); if (!d) return;
      e.preventDefault();
      const same = (dragPaths[0] || '').slice(0, 2).toLowerCase() === d[1].slice(0, 2).toLowerCase();
      const mov = !e.ctrlKey && (e.shiftKey || same);
      const ps = dragPaths; dragPaths = null;
      document.querySelectorAll('.fx-drop-on').forEach((x) => x.classList.remove('fx-drop-on'));
      status(mov ? 'Moving…' : 'Copying…');
      A().transfer(ps, d[1], mov).then(() => { status(mov ? 'Moved' : 'Copied'); dirs.delete(d[1]); refresh(true); }).catch((er) => status(String(er.message || er)));
    });
  }

  /* ---------- wiring ---------- */
  function mount(left, rightEl) {
    L = left; R = rightEl;
    const list = R.querySelector('.fx-list');
    paintTabs(); paintAddr(); paintTools(); paintTree();
    if (!places) loadPlaces();
    go(tab().path, { noHist: true });

    list.addEventListener('scroll', () => { if (view.kind !== 'home' && view.kind !== 'pc') paintList(); }, { passive: true });
    new ResizeObserver(() => { if (L && L.isConnected && view.kind !== 'home' && view.kind !== 'pc') paintList(); }).observe(list);
    list.addEventListener('mousedown', (e) => {
      if (e.button === 1) { const row = e.target.closest('.fx-row, .fx-tile'); if (row) { e.preventDefault(); const r = shown[+row.dataset.i]; if (r && r.d) openTab(r.p); } return; }
      if (e.target.closest('.fx-ren, .fx-col, .fx-retry, .fx-place')) return;
      const row = e.target.closest('.fx-row, .fx-tile');
      if (row) { const i = +row.dataset.i; if (e.button === 2 && sel.has(shown[i].p)) return; if (!(e.button === 0 && sel.has(shown[i].p) && !e.ctrlKey && !e.shiftKey)) choose(i, e); }
      else if (e.button === 0 || e.button === 2) { if (renaming) finishRename(true); sel.clear(); focusI = -1; paintList(); paintTools(); paintStatus(); paintInfo(); }
      list.focus({ preventScroll: true });
    });
    list.addEventListener('click', (e) => {
      const row = e.target.closest('.fx-row, .fx-tile');
      if (row && e.button === 0 && !e.ctrlKey && !e.shiftKey && sel.size > 1) choose(+row.dataset.i, e);
      const col = e.target.closest('[data-sortcol]'); if (col) { const k = col.dataset.sortcol === 'f' ? 'n' : col.dataset.sortcol; FX.sort = { k, d: FX.sort.k === k ? -FX.sort.d : 1 }; keep(); paintTools(); return paintList(); }
      if (e.target.closest('.fx-retry')) return refresh(false);
      const pl = e.target.closest('.fx-place'); if (pl) return go(pl.dataset.go);
    });
    list.addEventListener('dblclick', (e) => {
      const row = e.target.closest('.fx-row, .fx-tile'); if (!row || e.target.closest('.fx-ren')) return;
      openRow(shown[+row.dataset.i]);
    });
    list.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const pl = e.target.closest('.fx-place'); if (pl) return treeMenu(e, pl.dataset.go);
      if (e.target.closest('.fx-row, .fx-tile')) rowMenu(e); else bgMenu(e);
    });
    list.addEventListener('focusout', (e) => { if (e.target.classList.contains('fx-ren') && renaming) finishRename(true); });

    R.addEventListener('keydown', onKey);
    L.addEventListener('keydown', (e) => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && e.target.closest('.fx-tree')) e.stopPropagation(); });
    R.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('.fx-back')) return back();
      if (t.closest('.fx-fwd')) return fwd();
      if (t.closest('.fx-up')) return up();
      if (t.closest('.fx-refresh')) { places = null; quick = null; loadPlaces(); dirs.clear(); return refresh(true); }
      const tb = t.closest('[data-close]'); if (tb) return closeTab(+tb.dataset.close);
      if (t.closest('.fx-tabnew')) return openTab('fx:home');
      const tg = t.closest('.fx-tab'); if (tg) { FX.act = +tg.dataset.tab; return go(tab().path, { noHist: true }); }
      const cr = t.closest('.fx-crumb'); if (cr) { e.stopPropagation(); return go(cr.dataset.go); }
      if (t.closest('.fx-addr') && !t.closest('input')) { addrEdit = true; return paintAddr(); }
      const m = t.closest('[data-menu]'); if (m) { openMenu = openMenu === m.dataset.menu ? '' : m.dataset.menu; return paintTools(); }
      const so = t.closest('[data-sort]'); if (so) { FX.sort = { k: so.dataset.sort, d: FX.sort.d }; openMenu = ''; keep(); paintTools(); return paintList(); }
      const sd = t.closest('[data-dir]'); if (sd) { FX.sort = { k: FX.sort.k, d: +sd.dataset.dir }; openMenu = ''; keep(); paintTools(); return paintList(); }
      const vw = t.closest('[data-view]'); if (vw) { FX.view = vw.dataset.view; keep(); paintTools(); return paintList(false); }
      const a = t.closest('.fx-tools [data-act]'); if (a) { if (!['newfolder', 'newtext', 'selall', 'invert', 'terminal', 'folderexplorer', 'folderprops'].includes(a.dataset.act)) openMenu = ''; act(a.dataset.act); return paintTools(); }
      if (openMenu && !t.closest('.fx-dd')) { openMenu = ''; paintTools(); }
    });
    R.addEventListener('auxclick', (e) => { const tb = e.target.closest('.fx-tab'); if (tb && e.button === 1) { e.preventDefault(); closeTab(+tb.dataset.tab); } });
    R.addEventListener('focusout', (e) => { if (e.target.classList.contains('fx-addrin')) setTimeout(() => { if (addrEdit && R && !(document.activeElement && document.activeElement.classList.contains('fx-addrin'))) { addrEdit = false; paintAddr(); } }, 150); });
    let qTimer = 0;
    R.querySelector('.fx-q').addEventListener('input', (e) => { clearTimeout(qTimer); const v = e.target.value; qTimer = setTimeout(() => { if (v.trim().length >= 2) search(v); }, 500); });

    L.addEventListener('click', (e) => {
      const t = e.target;
      const tw = t.closest('[data-tw]');
      if (tw) { e.stopPropagation(); const p = tw.dataset.tw; if (expanded.has(p)) expanded.delete(p); else { expanded.add(p); if (isReal(p)) loadDirs(p); } keep(); return paintTree(); }
      const n = t.closest('.fx-node[data-go]'); if (n) return go(n.dataset.go);
      const a = t.closest('.fx-info [data-act]'); if (a) return act(a.dataset.act);
      if (t.closest('.fx-calc')) { const one = picked()[0]; if (!one) return; t.closest('.fx-calc').textContent = 'Counting…'; return A().size(one.p).then((s) => { if (info.path === one.p) { info.size = s; paintInfo(); } }).catch(() => {}); }
    });
    L.addEventListener('auxclick', (e) => { const n = e.target.closest('.fx-node[data-go]'); if (n && e.button === 1) { e.preventDefault(); openTab(n.dataset.go); } });
    L.addEventListener('contextmenu', (e) => { const n = e.target.closest('.fx-node[data-go]'); if (n) { e.preventDefault(); treeMenu(e, n.dataset.go); } });
    wireDnD(L); wireDnD(R);
    if (!docWired) {
      docWired = true;
      document.addEventListener('mousedown', (e) => { if (menuEl && !menuEl.contains(e.target)) closeMenu(); }, true);
      document.addEventListener('keydown', (e) => { if (menuEl && e.key === 'Escape') { e.stopPropagation(); closeMenu(); } }, true);
    }
    const l = L;

    // folders change while you look at them: check now and then (cheap), and when the book gets focus back
    const watch = setInterval(async () => {
      if (!l.isConnected) { clearInterval(watch); if (!L || !L.isConnected) closeMenu(); return; }
      if (document.hidden || renaming || view.kind !== 'folder' || view.busy || !view.stamp) return;
      try { const s = await A().stamp(view.path); if (view.stamp && (s.m !== view.stamp.m || s.n !== view.stamp.n)) read(true); } catch {}
    }, 2500);
    list.focus({ preventScroll: true });
  }

  window.MenuFiles = { left, right, mount };
})();
