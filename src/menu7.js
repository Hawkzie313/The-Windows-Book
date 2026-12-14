/* =========================================================
   HANDY LINKS — links to official sites of software, and your own links
   (was the Software chapter until 0.6.17; the saved links are the same)
   Left page:  table of contents + search + platform filter
   Right page: the chosen chapter as cards
   Platforms: win mac linux android ios xbox pi
   ========================================================= */
(function () {
  const DEFAULTS = [
    ['Gaming', [
      ['Steam', 'https://store.steampowered.com/about/', 'win mac linux'],
      ['Epic Games Store', 'https://store.epicgames.com/download', 'win mac android'],
      ['Ubisoft Connect', 'https://www.ubisoft.com/en-us/ubisoft-connect', 'win xbox android ios mac'],
      ['EA App', 'https://www.ea.com/ea-app', 'win mac'],
      ['Legacy Games Launcher', 'https://legacygames.com/', 'win'],
      ['Amazon Games', 'https://gaming.amazon.com/amazon-games-app', 'win'],
      ['GOG Galaxy 2', 'https://www.gog.com/galaxy', 'win mac'],
      ['Game Pass Ultimate', 'https://www.xbox.com/xbox-game-pass', 'win android ios xbox'],
      ['Battle.net', 'https://download.battle.net/', 'win mac android ios']
    ]],
    ['Games Modding', [
      ['Nexus Mods Vortex', 'https://www.nexusmods.com/site/mods/1', 'win mac android ios'],
      ['CurseForge', 'https://www.curseforge.com/download/app', 'win mac']
    ]],
    ['Emulators', [
      ['BlueStacks', 'https://www.bluestacks.com/', 'win mac', 'Android'],
      ['Wine', 'https://www.winehq.org/', 'mac linux', 'Windows apps'],
      ['FS-UAE', 'https://fs-uae.net/', 'win mac linux', 'Amiga'],
      ['PCSX2', 'https://pcsx2.net/', 'win mac', 'PlayStation 2'],
      ['ePSXe', 'https://www.epsxe.com/', 'win mac linux android', 'PlayStation 1'],
      ['Ryujinx', 'https://ryujinx.app/', 'win mac linux', 'Nintendo Switch'],
      ['Xenia', 'https://xenia.jp/', 'win', 'Xbox 360'],
      ['xemu', 'https://xemu.app/', 'win mac linux', 'Original Xbox'],
      ['DuckStation', 'https://www.duckstation.org/', 'win mac linux android', 'PlayStation 1'],
      ['Waydroid', 'https://waydro.id/', 'linux', 'Android on Linux']
    ]],
    ['Streaming', [
      ['Streamlabs Desktop', 'https://streamlabs.com/streamlabs-live-streaming-software', 'win mac'],
      ['OBS Studio', 'https://obsproject.com/', 'win mac linux']
    ]],
    ['Screenshots', [
      ['Greenshot', 'https://getgreenshot.org/', 'win mac'],
      ['Flameshot', 'https://flameshot.org/', 'win mac linux']
    ]],
    ['DNS Server', [
      ['BIND 9', 'https://www.isc.org/bind/', 'win mac linux android ios', 'Windows needs Docker'],
      ['AdGuard Home', 'https://adguard.com/en/adguard-home/overview.html', 'win mac linux']
    ]],
    ['Notetaking', [
      ['Logseq', 'https://logseq.com/', 'win mac linux android ios'],
      ['Obsidian', 'https://obsidian.md/', 'win mac linux android ios'],
      ['Joplin', 'https://joplinapp.org/', 'win mac linux android ios']
    ]],
    ['Monitoring', [
      ['NetLimiter', 'https://www.netlimiter.com/', 'win'],
      ['AIDA64', 'https://www.aida64.com/', 'win linux android ios'],
      ['HWMonitor', 'https://www.cpuid.com/softwares/hwmonitor.html', 'win'],
      ['CPU-Z', 'https://www.cpuid.com/softwares/cpu-z.html', 'win android'],
      ['Wireshark', 'https://www.wireshark.org/', 'win mac linux'],
      ['htop', 'https://htop.dev/', 'mac linux'],
      ['Process Explorer', 'https://learn.microsoft.com/en-us/sysinternals/downloads/process-explorer', 'win'],
      ['ProcDump', 'https://learn.microsoft.com/en-us/sysinternals/downloads/procdump', 'win mac linux'],
      ['Portmon', 'https://learn.microsoft.com/en-us/sysinternals/downloads/portmon', 'win'],
      ['Process Monitor', 'https://learn.microsoft.com/en-us/sysinternals/downloads/procmon', 'win'],
      ['Safing Portmaster', 'https://safing.io/', 'win mac linux', 'Android & iOS upcoming'],
      ['Prometheus', 'https://prometheus.io/', 'win mac linux', 'Metrics & alerts'],
      ['Grafana', 'https://grafana.com/', 'win mac linux', 'Dashboards'],
      ['Zabbix', 'https://www.zabbix.com/', 'linux win mac', 'Server on Linux, agents for Windows & macOS'],
      ['CrystalDiskInfo', 'https://crystalmark.info/en/software/crystaldiskinfo/', 'win', 'Disk health (S.M.A.R.T.)'],
      ['HDDScan', 'https://hddscan.com/', 'win', 'Disk tests & S.M.A.R.T.'],
      ['CrystalDiskMark', 'https://crystalmark.info/en/software/crystaldiskmark/', 'win', 'Disk speed test'],
      ['GPU-Z', 'https://www.techpowerup.com/gpuz/', 'win', 'Graphics card info'],
      ['TCPView', 'https://learn.microsoft.com/en-us/sysinternals/downloads/tcpview', 'win', 'Live network connections'],
      ['CurrPorts', 'https://www.nirsoft.net/utils/cports.html', 'win', 'Open ports & connections'],
      ['RAMMap', 'https://learn.microsoft.com/en-us/sysinternals/downloads/rammap', 'win', 'What uses your RAM'],
      ['BlueScreenView', 'https://www.nirsoft.net/utils/blue_screen_view.html', 'win', 'Reads blue screen crash files'],
      ['ELK Stack', 'https://www.elastic.co/elastic-stack', 'win mac linux', 'Elasticsearch, Logstash & Kibana']
    ]],
    ['Designing', [
      ['3ds Max', 'https://www.autodesk.com/products/3ds-max/overview', 'win'],
      ['Blender', 'https://www.blender.org/', 'win mac linux'],
      ['AutoCAD', 'https://www.autodesk.com/products/autocad/overview', 'win mac android ios'],
      ['Maya', 'https://www.autodesk.com/products/maya/overview', 'win mac linux'],
      ['Draw.io', 'https://www.drawio.com/', 'win mac linux', 'Diagrams · also in the browser']
    ]],
    ['Editing', [
      ['Photoshop', 'https://www.adobe.com/products/photoshop.html', 'win mac android ios'],
      ['GIMP', 'https://www.gimp.org/', 'win mac linux'],
      ['Adobe Audition', 'https://www.adobe.com/products/audition.html', 'win mac'],
      ['Kdenlive', 'https://kdenlive.org/', 'win mac linux'],
      ['Audacity', 'https://www.audacityteam.org/', 'win mac linux']
    ]],
    ['Coding', [
      ['VSCodium', 'https://vscodium.com/', 'win mac linux'],
      ['CodeLite', 'https://codelite.org/', 'win mac linux'],
      ['Neovim', 'https://neovim.io/', 'win mac linux'],
      ['Sublime Text', 'https://www.sublimetext.com/', 'win mac linux'],
      ['Notepad++', 'https://notepad-plus-plus.org/', 'win'],
      ['Zed', 'https://zed.dev/', 'win mac linux'],
      ['Git', 'https://git-scm.com/', 'win mac linux', 'Version control']
    ]],
    ['Local Media', [
      ['AIMP', 'https://www.aimp.ru/', 'win android'],
      ['Winamp', 'https://www.winamp.com/', 'win android ios'],
      ['Jellyfin', 'https://jellyfin.org/', 'win mac linux android ios'],
      ['Kodi', 'https://kodi.tv/', 'win android mac pi'],
      ['VLC', 'https://www.videolan.org/vlc/', 'win android ios mac linux']
    ]],
    ['AI Picture', [
      ['SwarmUI', 'https://github.com/mcmonkeyprojects/SwarmUI', 'win mac linux'],
      ['AUTOMATIC1111', 'https://github.com/AUTOMATIC1111/stable-diffusion-webui', 'win mac linux', 'Stable Diffusion web UI'],
      ['ComfyUI', 'https://www.comfy.org/', 'win mac linux']
    ]],
    ['AI Chat', [
      ['Ollama', 'https://ollama.com/', 'win mac linux'],
      ['LM Studio', 'https://lmstudio.ai/', 'win mac linux']
    ]],
    ['AI Checkpoints & LoRAs', [
      ['Civitai', 'https://civitai.com/', 'win mac linux'],
      ['Hugging Face', 'https://huggingface.co/', 'win mac linux']
    ]],
    ['Misc', [
      ['WinRAR', 'https://www.win-rar.com/', 'win mac linux android'],
      ['Foxit PDF Reader', 'https://www.foxit.com/pdf-reader/', 'win mac linux android ios'],
      ['CCleaner', 'https://www.ccleaner.com/', 'win mac android ios'],
      ['DisplayFusion', 'https://www.displayfusion.com/', 'win'],
      ['Vivaldi', 'https://vivaldi.com/', 'win mac linux android ios'],
      ['Chrome', 'https://www.google.com/chrome/', 'win mac linux android ios'],
      ['Discord', 'https://discord.com/download', 'win mac linux android ios'],
      ['qBittorrent', 'https://www.qbittorrent.org/', 'win mac linux'],
      ['7-Zip', 'https://www.7-zip.org/', 'win mac linux', 'macOS & Linux: command line']
    ]],
    ['Drivers', [
      ['NVIDIA App', 'https://www.nvidia.com/en-us/software/nvidia-app/', 'win'],
      ['NVIDIA Drivers', 'https://www.nvidia.com/en-us/drivers/', 'win linux'],
      ['Logitech G HUB', 'https://www.logitechg.com/en-us/innovation/g-hub.html', 'win mac'],
      ['HyperX NGENUITY', 'https://hyperx.com/pages/ngenuity', 'win'],
      ['ASUS Drivers', 'https://www.asus.com/support/download-center/', 'win'],
      ['ASUS Armoury Crate', 'https://www.asus.com/supportonly/armoury%20crate/helpdesk_download/', 'win'],
      ['DDU', 'https://www.wagnardsoft.com/display-driver-uninstaller-ddu', 'win', 'Display Driver Uninstaller']
    ]],
    ['Bootable USB', [
      ['Ventoy', 'https://www.ventoy.net/', 'win mac linux'],
      ['Rufus', 'https://rufus.ie/', 'win']
    ]],
    ['Remote Desktop', [
      ['TeamViewer', 'https://www.teamviewer.com/', 'win mac linux android ios'],
      ['RustDesk', 'https://rustdesk.com/', 'win mac linux android ios'],
      ['AnyDesk', 'https://anydesk.com/', 'win mac linux android ios pi']
    ]],
    ['Office', [
      ['Microsoft Office', 'https://www.microsoft.com/microsoft-365', 'win mac android ios'],
      ['LibreOffice', 'https://www.libreoffice.org/', 'win mac linux android ios']
    ]],
    ['Operating Systems', [
      ['Windows 10', 'https://www.microsoft.com/software-download/windows10', 'win'],
      ['Windows 11', 'https://www.microsoft.com/software-download/windows11', 'win'],
      ['macOS', 'https://www.apple.com/macos/', 'mac'],
      ['Arch Linux', 'https://archlinux.org/', 'linux'],
      ['Debian', 'https://www.debian.org/', 'linux'],
      ['Red Hat', 'https://www.redhat.com/en/technologies/linux-platforms/enterprise-linux', 'linux'],
      ['Linux Mint', 'https://linuxmint.com/', 'linux'],
      ['Ubuntu', 'https://ubuntu.com/', 'linux'],
      ['Garuda Linux', 'https://garudalinux.org/', 'linux']
    ]],
    ['Windows Themes', [
      ['StartAllBack', 'https://www.startallback.com/', 'win'],
      ['UltraUXThemePatcher', 'https://mhoefs.eu/software_uxtheme.php', 'win'],
      ['7tsp', 'https://www.deviantart.com/devillnside/art/7TSP-GUI-2019-Edition-804769422', 'win', 'Theme Source Patcher'],
      ['VSThemes', 'https://vsthemes.org/en/', 'win']
    ]]
  ];

  const PLAT = { win: 'Windows', mac: 'macOS', linux: 'Linux', android: 'Android', ios: 'iOS', xbox: 'Xbox', pi: 'Raspberry Pi', web: 'Web' };
  const PSHORT = { win: 'WIN', mac: 'MAC', linux: 'LINUX', android: 'ANDROID', ios: 'iOS', xbox: 'XBOX', pi: 'PI', web: 'WEB' };
  const ROMAN = (n) => { const r = [['M', 1000], ['CM', 900], ['D', 500], ['CD', 400], ['C', 100], ['XC', 90], ['L', 50], ['XL', 40], ['X', 10], ['IX', 9], ['V', 5], ['IV', 4], ['I', 1]]; let s = ''; for (const [k, v] of r) while (n >= v) { s += k; n -= v; } return s; };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  const fromDefaults = () => DEFAULTS.map(([name, apps]) => ({ id: uid(), name, apps: apps.map(([n, url, p, note]) => ({ id: uid(), name: n, url, plat: p.split(' '), note: note || '' })) }));
  let lib = load('hawkzy-lib', null) || fromDefaults();
  // every change to the links can be undone, one step at a time (the last 30, kept while the book is open)
  let lastSaved = JSON.stringify(lib); const undoStack = [];
  const undoBtn = () => { try { const b = L && L.querySelector('.hl-undo'); if (b) b.disabled = !undoStack.length; } catch {} };   // (L is set up further down)
  const saveLib = () => { const now = JSON.stringify(lib); if (now !== lastSaved) { undoStack.push(lastSaved); if (undoStack.length > 30) undoStack.shift(); lastSaved = now; } save('hawkzy-lib', lib); undoBtn(); };
  const undoLib = () => { if (!undoStack.length) return; lastSaved = undoStack.pop(); lib = JSON.parse(lastSaved); save('hawkzy-lib', lib); undoBtn(); renderToc(); renderRight(); };
  // books that already have a saved library get each update once: new apps are added to the
  // chapter with the same name (never twice), and moved apps leave their old chapter.
  // What you added or edited yourself is left alone.
  const LIB_UPDATES = [
    { v: 1, move: [['Waydroid', 'Misc', 'Emulators']],
      add: { 'Emulators': ['DuckStation'], 'Notetaking': ['Joplin'],
        'Monitoring': ['Prometheus', 'Grafana', 'Zabbix', 'CrystalDiskInfo', 'HDDScan', 'CrystalDiskMark', 'GPU-Z', 'TCPView', 'CurrPorts', 'RAMMap', 'BlueScreenView', 'ELK Stack'],
        'Designing': ['Draw.io'], 'Coding': ['Notepad++', 'Zed', 'Git'], 'Misc': ['7-Zip'] } }
  ];
  (function updateLib() {
    const have = +load('hawkzy-lib-v', 0) || 0;
    const todo = LIB_UPDATES.filter((u) => u.v > have);
    if (!todo.length) return;
    if (localStorage.getItem('hawkzy-lib')) {
      const low = (x) => String(x).toLowerCase();
      const chap = (n) => lib.find((c) => low(c.name) === low(n));
      for (const u of todo) {
        for (const [app, from, to] of u.move || []) {
          const f = chap(from), t = chap(to);
          if (!f || !t) continue;
          const i = f.apps.findIndex((a) => low(a.name) === low(app));
          if (i >= 0 && !t.apps.some((a) => low(a.name) === low(app))) t.apps.push(f.apps.splice(i, 1)[0]);
        }
        for (const [cname, names] of Object.entries(u.add || {})) {
          const def = DEFAULTS.find(([n]) => n === cname);
          if (!def) continue;
          let c = chap(cname);
          if (!c) { c = { id: uid(), name: cname, apps: [] }; lib.push(c); }
          for (const n of names) {
            if (lib.some((x) => x.apps.some((a) => low(a.name) === low(n)))) continue;
            const d = def[1].find(([an]) => an === n);
            if (d) c.apps.push({ id: uid(), name: d[0], url: d[1], plat: d[2].split(' '), note: d[3] || '' });
          }
        }
      }
      saveLib();
    }
    save('hawkzy-lib-v', LIB_UPDATES[LIB_UPDATES.length - 1].v);
  })();
  undoStack.length = 0;   // the book's own link updates are not something to undo
  let st = load('hawkzy-lib-st', { chap: null, plat: '', q: '' });
  if (!lib.some((c) => c.id === st.chap)) st.chap = lib[0] && lib[0].id;
  let editing = null;        // app id being edited, or 'new'
  let L = null, R = null;

  const chapOf = (a) => lib.find((c) => c.apps.includes(a));
  const match = (a) => (!st.plat || a.plat.includes(st.plat)) &&
    (!st.q || st.q.toLowerCase().split(/\s+/).every((w) => [a.name, a.note, host(a.url), (chapOf(a) || {}).name, ...a.plat.map((p) => PLAT[p])].join(' ').toLowerCase().includes(w)));

  /* ---------- page HTML ---------- */
  function left() {
    return `
    <div class="planner lib">
      <div class="pl-head"><span class="chap-num">Chapter VII</span><h2 class="chap-title small">Handy Links</h2></div>
      <div class="hl-top"><input class="lib-search" placeholder="Search all links…"><button class="chip hl-imp" title="Import the bookmarks of your browsers (Chrome, Edge, Brave, Vivaldi, Opera — or a file from Firefox)">⇩ Import</button><span class="hl-newcol"><button class="gold-btn hl-new" title="Add a link of your own">+ New link</button><button class="chip hl-undo" title="Undo the last change to your links (adding, editing, moving, deleting, importing)" disabled>↶ Undo</button></span></div>
      <div class="lib-plats"><button class="chip lp" data-p="">All</button>${Object.keys(PLAT).map((p) => `<button class="chip lp" data-p="${p}" title="${PLAT[p]}">${PSHORT[p]}</button>`).join('')}</div>
      <section class="pane grow">
        <div class="pane-head"><h3>Contents</h3><span class="muted-s lib-total"></span></div>
        <div class="pane-body"><ol class="toc"></ol></div>
      </section>
    </div>`;
  }
  function right() {
    return `<div class="planner lib"><div class="lib-right"></div></div>`;
  }

  /* ---------- rendering ---------- */
  function renderToc() {
    if (!L || !L.querySelector('.toc')) return;
    const total = lib.reduce((a, c) => a + c.apps.filter(match).length, 0);
    L.querySelector('.lib-total').textContent = `${total} links`;
    L.querySelectorAll('.lp').forEach((b) => b.classList.toggle('on', b.dataset.p === st.plat));
    L.querySelector('.toc').innerHTML = lib.map((c, i) => {
      const n = c.apps.filter(match).length;
      return `<li class="toc-row ${c.id === st.chap && !st.q ? 'on' : ''} ${n ? '' : 'empty'}" data-id="${c.id}">
        <span class="toc-num">${ROMAN(i + 1)}</span><span class="toc-name">${esc(c.name)}</span><span class="toc-dots"></span><span class="toc-n">${n}</span></li>`;
    }).join('');
  }

  function card(a) {
    const h = host(a.url);
    return `<div class="sw-card" data-id="${a.id}" title="Open ${esc(h)}">
      <span class="sw-ico"><span class="sw-mono">${esc(a.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2) || '?')}</span>
        ${h ? `<img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(h)}&sz=64" alt="" class="fav">` : ''}</span>
      <span class="sw-main">
        <b>${esc(a.name)}</b>
        ${a.note ? `<small class="sw-note">${esc(a.note)}</small>` : ''}
        <span class="sw-plats">${a.plat.filter((p) => PLAT[p]).map((p) => `<i class="pl ${p === st.plat ? 'hit' : ''}" title="${PLAT[p]}">${PSHORT[p]}</i>`).join('')}</span>
        <small class="sw-host">${esc(h)} ↗</small>
      </span>
      <span class="sw-tools"><button class="sw-edit" title="Edit">✎</button></span>
    </div>`;
  }

  function editor(a, chapId) {
    return `<div class="sw-form">
      <div class="frm two">
        <label>Name<input class="ef-name" value="${esc(a ? a.name : '')}"></label>
        <label>Chapter<select class="ef-chap">${lib.map((c) => `<option value="${c.id}" ${c.id === chapId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label class="span2">Official website<input class="ef-url" value="${esc(a ? a.url : 'https://')}"></label>
        <label class="span2">Note<input class="ef-note" value="${esc(a ? a.note : '')}" placeholder="Optional"></label>
      </div>
      <div class="ef-plats">${Object.keys(PLAT).map((p) => `<label class="ef-p"><input type="checkbox" value="${p}" ${a && a.plat.includes(p) ? 'checked' : ''}> ${PLAT[p]}</label>`).join('')}</div>
      <div class="ef-btns">${a ? '<button class="chip ef-del">Delete</button>' : '<span></span>'}<span><button class="chip ef-cancel">Cancel</button> <button class="gold-btn ef-save">Save</button></span></div>
    </div>`;
  }

  function renderRight() {
    if (!R || !R.querySelector('.lib-right')) return;
    const box = R.querySelector('.lib-right');
    let title, sub, groups;
    if (st.q) {
      groups = lib.map((c) => ({ c, apps: c.apps.filter(match) })).filter((g) => g.apps.length);
      title = 'Search'; sub = `“${esc(st.q)}” · ${groups.reduce((a, g) => a + g.apps.length, 0)} found`;
    } else {
      const c = lib.find((x) => x.id === st.chap) || lib[0];
      const i = lib.indexOf(c);
      groups = [{ c, apps: c.apps.filter(match) }];
      title = esc(c.name); sub = `Section ${ROMAN(i + 1)}${st.plat ? ' · ' + PLAT[st.plat] : ''}`;
    }
    const chapId = st.q ? (groups[0] ? groups[0].c.id : lib[0].id) : groups[0].c.id;
    box.innerHTML = `
      <div class="lib-head"><span class="chap-num">${sub}</span><h2 class="chap-title small">${title}</h2><svg class="page-div"><use href="#divider"/></svg></div>
      <section class="pane grow"><div class="pane-body">
        ${editing === 'new' ? editor(null, chapId) : ''}
        ${groups.map((g) => `${st.q ? `<div class="sub-h">${esc(g.c.name)}</div>` : ''}
          <div class="sw-grid">${g.apps.map((a) => (editing === a.id ? editor(a, g.c.id) : card(a))).join('')}</div>`).join('') ||
          '<div class="note">Nothing here for this filter.</div>'}
      </div>
      <div class="ar-foot"><span class="muted-s">Opens the link in your browser · right page ✎ to change one</span><button class="chip lib-add">+ New link</button></div></section>`;
  }

  /* ---------- New link / change a link: the book's own window ---------- */
  function linkWin(a, chapId) {
    document.querySelectorAll('.hl-win').forEach((x) => x.remove());
    const el = document.createElement('div');
    el.className = 'twb-ask hl-win';
    const sel = new Set(a ? a.plat.filter((p) => PLAT[p]) : ['win']);
    el.innerHTML = `<div class="twb-ask-card hl-card" role="dialog" aria-modal="true" aria-label="${a ? 'Change link' : 'New link'}">
      <div class="fx-phead"><span class="hl-ico">🔗</span><h3>${a ? 'Change link' : 'New link'}</h3><button class="ico hl-x" title="Close (Esc)">×</button></div>
      <div class="frm hl-frm">
        <label>Name<input class="hl-name" maxlength="80" value="${esc(a ? a.name : '')}" placeholder="e.g. Discord"></label>
        <div class="hl-platf"><span class="hl-lbl">Platforms <small>— pick one or more</small></span>
          <div class="hl-plats" role="group" aria-label="Platforms">${Object.entries(PLAT).map(([k, n]) => `<button type="button" class="chip hl-p ${sel.has(k) ? 'on' : ''}" data-p="${k}" aria-pressed="${sel.has(k)}">${n}</button>`).join('')}<button type="button" class="chip hl-pall">All</button></div></div>
        <label>Link<input class="hl-url" maxlength="600" value="${esc(a ? a.url : '')}" placeholder="https://…" spellcheck="false"></label>
        <label>Notes<textarea class="hl-note" maxlength="300" rows="3" placeholder="Optional — what it is, a login hint, anything">${esc(a ? a.note : '')}</textarea></label>
        <label>Section<select class="hl-chap">${lib.map((c) => `<option value="${c.id}" ${c.id === chapId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__new">+ New section…</option></select></label>
        <label class="hl-newsec" hidden>Name of the new section<input class="hl-secname" maxlength="40" placeholder="e.g. My favourites"></label>
      </div>
      <div class="fx-pfoot hl-foot">${a ? '<button class="chip hl-del">Delete</button>' : '<span></span>'}<span class="hl-msg"></span><span><button class="chip hl-cancel">Cancel</button> <button class="gold-btn sm hl-save">${a ? 'Save' : 'Add link'}</button></span></div></div>`;
    const close = () => { document.removeEventListener('keydown', key, true); el.remove(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); saveIt(); } e.stopPropagation(); };
    const q = (c) => el.querySelector(c);
    const msg = (m) => { q('.hl-msg').textContent = m; };
    function saveIt() {
      const name = q('.hl-name').value.trim();
      let url = q('.hl-url').value.trim();
      if (url && !/^[a-z][a-z0-9+.-]*:/i.test(url)) url = 'https://' + url;
      if (!name) return msg('Give it a name'), q('.hl-name').focus();
      if (!/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(url)) return msg('The link must be a web address (https://…)'), q('.hl-url').focus();
      const plat = Object.keys(PLAT).filter((p) => sel.has(p));
      if (!plat.length) return msg('Pick at least one platform');
      let target;
      if (q('.hl-chap').value === '__new') {
        const sn = q('.hl-secname').value.trim(); if (!sn) return msg('Name the new section'), q('.hl-secname').focus();
        target = lib.find((c) => c.name.toLowerCase() === sn.toLowerCase()) || (lib.push({ id: uid(), name: sn, apps: [] }), lib[lib.length - 1]);
      } else target = lib.find((c) => c.id === q('.hl-chap').value) || lib[0];
      const data = { name, url, note: q('.hl-note').value.trim(), plat };
      if (!a) target.apps.push({ id: uid(), ...data });
      else {
        const { a: cur, c } = findApp(a.id); Object.assign(cur, data);
        if (c !== target) { c.apps = c.apps.filter((x) => x !== cur); target.apps.push(cur); }
      }
      st.chap = target.id; st.q = ''; save('hawkzy-lib-st', st);
      if (L && L.querySelector('.lib-search')) L.querySelector('.lib-search').value = '';
      saveLib(); renderToc(); renderRight(); close();
    }
    el.addEventListener('mousedown', (e) => { if (e.target === el) close(); });
    const paint = () => { el.querySelectorAll('.hl-p').forEach((b) => { const on = sel.has(b.dataset.p); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); q('.hl-pall').textContent = sel.size === Object.keys(PLAT).length ? 'None' : 'All'; };
    el.querySelectorAll('.hl-p').forEach((b) => (b.onclick = () => { sel.has(b.dataset.p) ? sel.delete(b.dataset.p) : sel.add(b.dataset.p); paint(); msg(''); }));
    q('.hl-pall').onclick = () => { if (sel.size === Object.keys(PLAT).length) sel.clear(); else Object.keys(PLAT).forEach((p) => sel.add(p)); paint(); };
    paint();
    q('.hl-x').onclick = close; q('.hl-cancel').onclick = close; q('.hl-save').onclick = saveIt;
    q('.hl-chap').onchange = () => { q('.hl-newsec').hidden = q('.hl-chap').value !== '__new'; if (!q('.hl-newsec').hidden) q('.hl-secname').focus(); };
    if (a) q('.hl-del').onclick = (e) => {
      const b = e.target;
      if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Sure? Delete'; return; }
      const { c } = findApp(a.id); if (c) c.apps = c.apps.filter((x) => x.id !== a.id);
      saveLib(); renderToc(); renderRight(); close();
    };
    document.addEventListener('keydown', key, true);
    document.body.appendChild(el);
    setTimeout(() => q('.hl-name').focus(), 30);
  }

  /* ---------- Import bookmarks: from the browsers on this PC (or an exported file), sorted into sections ---------- */
  // what a link is, from its address (and name): [section, test]. The first that fits wins.
  const SORT = [
    ['Games Modding', /nexusmods|curseforge|moddb|thunderstore|modrinth|overwolf|mod\.io/],
    ['Emulators', /emulat|retroarch|libretro|pcsx2|rpcs3|ryujinx|dolphin-emu|cemu|ppsspp|duckstation|bluestacks/],
    ['Gaming', /steampowered|steamcommunity|steamdb|epicgames|gog\.com|battle\.net|blizzard|\bea\.com|ubisoft|xbox\.com|playstation|nintendo|itch\.io|humblebundle|fanatical|greenmangaming|robertsspaceindustries|starcitizen|ign\.com|pcgamer|gamespot|polygon\.com|eurogamer|rockpapershotgun|kotaku|howlongtobeat|isthereanydeal|gg\.deals|protondb|wowhead|icy-veins|raider\.io|warcraftlogs|gamerpower|game/],
    ['AI Chat', /chatgpt|openai|claude\.ai|anthropic|gemini\.google|copilot\.microsoft|perplexity|poe\.com|mistral\.ai|deepseek|character\.ai|grok/],
    ['AI Checkpoints & LoRAs', /civitai|huggingface/],
    ['AI Picture', /midjourney|leonardo\.ai|stability\.ai|dreamstudio|ideogram|playgroundai|runwayml|krea\.ai|nightcafe|comfy/],
    ['Coding', /github|gitlab|bitbucket|codeberg|stackoverflow|stackexchange|npmjs|crates\.io|rust-lang|python\.org|pypi|developer\.mozilla|w3schools|codepen|jsfiddle|replit|vercel|netlify|docker|devdocs|leetcode|learn\.microsoft|visualstudio|jetbrains/],
    ['Designing', /figma|canva|adobe\.com|behance|dribbble|unsplash|pexels|freepik|fonts\.google|dafont|coolors|blender\.org/],
    ['Editing', /blackmagicdesign|davinci|capcut|audacity|handbrake|kdenlive|shotcut|gimp\.org|photopea|remove\.bg/],
    ['Notetaking', /notion\.|evernote|obsidian|onenote|keep\.google|joplin|trello|todoist/],
    ['Office', /office\.com|microsoft365|outlook|docs\.google|drive\.google|onedrive|dropbox|libreoffice|zoho|gmail|mail\.google|proton\.me/],
    ['Drivers', /nvidia|amd\.com|intel\.com|realtek|driver/],
    ['Monitoring', /hwinfo|cpuid|techpowerup|speedtest|downdetector|3dmark|userbenchmark/],
    ['Remote Desktop', /teamviewer|anydesk|parsec|rustdesk|remotedesktop|moonlight-stream|lizardbyte/],
    ['Operating Systems', /ubuntu|debian|fedora|archlinux|linuxmint|manjaro|pop\.system76|kali\.org|microsoft\.com\/.*windows/],
    ['Bootable USB', /rufus|ventoy|balena|etcher/],
    ['Local Media', /plex\.tv|jellyfin|emby\.media|kodi\.tv|videolan/],
    ['DNS Server', /nextdns|adguard|quad9|pi-hole|1\.1\.1\.1/],
    ['Streaming', /obsproject|streamlabs|streamelements|restream/],
    ['Watch & listen', /youtube|youtu\.be|netflix|twitch|spotify|soundcloud|disneyplus|hbomax|\bmax\.com|primevideo|viaplay|crunchyroll|deezer|tidal\.com|vimeo|kick\.com|nrk\.no\/tv|tv\.nrk/],
    ['Social & chat', /facebook|instagram|reddit|twitter|\bx\.com|discord|tiktok|linkedin|snapchat|whatsapp|telegram|messenger|threads\.net|bsky|mastodon|pinterest|tumblr/],
    ['Shopping', /amazon\.|ebay\.|aliexpress|temu|etsy|komplett|elkjop|power\.no|proshop|prisjakt|pricerunner|finn\.no|blocket|newegg|bestbuy|ikea|zalando|shein|webhallen|inet\.se|netonnet|dustin|cdon|multicom|tradera|kjell|clasohlson|jula|biltema/],
    ['Money', /bank|dnb\.no|nordea|paypal|revolut|klarna|vipps|sparebank|coinbase|binance/],
    ['News', /vg\.no|dagbladet|aftenposten|nrk\.no|bbc\.|cnn\.com|nytimes|theguardian|reuters|e24\.no|tek\.no|theverge|arstechnica|wired\.com|engadget|techcrunch|tomshardware|anandtech|news/],
    ['Learn & look up', /wikipedia|wikihow|khanacademy|coursera|udemy|duolingo|edx\.org|translate\.google|wolframalpha/]
  ];
  const ROOTS = /^(bookmarks bar|other bookmarks|mobile bookmarks|bookmarks toolbar|bookmarks menu|favorites bar|favourites bar|other favorites|speed dials?|bookmarks|trash)$/i;
  // the same link however it was saved: http or https, www or not, a trailing / or index.html, #parts and tracking codes don't count
  const TRACK = /^(utm_\w+|fbclid|gclid|dclid|msclkid|mc_[ce]id|igshid|ref|ref_src|si|spm|_ga|yclid)$/i;
  const normUrl = (u) => {
    try {
      const x = new URL(u);
      [...x.searchParams.keys()].forEach((k) => { if (TRACK.test(k)) x.searchParams.delete(k); });
      x.searchParams.sort();
      const path = x.pathname.replace(/\/(index|default)\.(html?|php|aspx?)$/i, '/').replace(/\/+$/, '');
      return (x.hostname.replace(/^(www|m)\./, '') + (x.port ? ':' + x.port : '') + path + (x.searchParams.toString() ? '?' + x.searchParams : '')).toLowerCase();
    } catch { return String(u).trim().toLowerCase(); }
  };
  const NEEDS = 'Needs attention';
  const tidyName = (n, h) => {
    n = String(n || '').replace(/\s+/g, ' ').trim();
    if (n.length > 40) { const p = n.split(/\s[|–—-]\s/); if (p[0].length >= 3) n = p[0]; }
    return (n || h || 'Link').slice(0, 80);
  };
  // one of your own categories with this name (or very close to it: "Game" → "Gaming", "Shops" → "Shopping")
  function ownCat(name) {
    const clean = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9æøå]+/g, ' ').trim();
    const stem = (x) => clean(x).split(' ').map((w) => w.length >= 4 ? w.replace(/(ing|ers|er|es|e|s)$/, '') : w).join(' ');
    const n = clean(name), ns = stem(name); if (!n) return null;
    const cats = lib.filter((c) => c.name !== NEEDS);
    return cats.find((c) => clean(c.name) === n) || cats.find((c) => stem(c.name) === ns)
      || (ns.length >= 4 ? cats.find((c) => { const m = stem(c.name); return m.length >= 4 && (m.startsWith(ns) || ns.startsWith(m)); }) : null) || null;
  }
  // where an imported link goes: next to a link of the same site, else by what it is, else its browser folder
  // mine = only your own categories — whatever fits none waits in "Needs attention"
  function sortLink(b, byKind, mine) {
    if (mine) {
      const h = host(b.url);
      const shared = /(^|\.)(github\.com|github\.io|gitlab\.com|sourceforge\.net|google\.com|microsoft\.com|apple\.com|huggingface\.co|codeberg\.org|itch\.io|reddit\.com|youtube\.com)$/.test(h);
      if (!shared) for (const c of lib) {
        if (c.name === NEEDS) continue;
        const same = c.apps.find((a) => host(a.url) === h);
        if (same) return { sec: c.name, plat: same.plat.slice() };
      }
      if (byKind) {
        const txt = h + ' ' + (b.url || '').toLowerCase().slice(0, 200) + ' ' + String(b.name || '').toLowerCase();
        for (const [sec, re] of SORT) if (re.test(h) || re.test(txt)) { const c = ownCat(sec); if (c) return { sec: c.name, plat: ['web'] }; }
      }
      const f = (b.folder || []).filter((x) => x && !ROOTS.test(x));
      for (let i = f.length - 1; i >= 0; i--) { const c = ownCat(f[i]); if (c) return { sec: c.name, plat: ['web'] }; }
      return { sec: NEEDS, plat: ['web'] };
    }
    const h = host(b.url);
    // sites that host many different projects say nothing about the link (github.com/x is not github.com/y)
    const shared = /(^|\.)(github\.com|github\.io|gitlab\.com|sourceforge\.net|google\.com|microsoft\.com|apple\.com|huggingface\.co|codeberg\.org|itch\.io|reddit\.com|youtube\.com)$/.test(h);
    if (!shared) for (const c of lib) {
      const same = c.apps.find((a) => host(a.url) === h);
      if (same) return { sec: c.name, plat: same.plat.slice() };
    }
    if (byKind) {
      const txt = h + ' ' + (b.url || '').toLowerCase().slice(0, 200) + ' ' + String(b.name || '').toLowerCase();
      const hit = SORT.find(([, re]) => re.test(h) || re.test(txt));
      if (hit) return { sec: hit[0], plat: ['web'] };
    }
    const f = (b.folder || []).filter((x) => x && !ROOTS.test(x));
    return { sec: f.length ? f[f.length - 1].slice(0, 40) : 'Bookmarks', plat: ['web'] };
  }
  const DEMO_BM = { browsers: [{ id: 'Vivaldi|', browser: 'Vivaldi', profile: '', items: [
    { name: 'GitHub', url: 'https://github.com/', folder: ['Bookmarks bar'] }, { name: 'YouTube', url: 'https://www.youtube.com/', folder: ['Bookmarks bar'] },
    { name: 'Reddit - Dive into anything', url: 'https://www.reddit.com/', folder: ['Bookmarks bar', 'Social'] }, { name: 'Komplett', url: 'https://www.komplett.no/', folder: ['Bookmarks bar'] },
    { name: 'Wowhead', url: 'https://www.wowhead.com/', folder: ['Bookmarks bar', 'WoW'] }, { name: 'My router', url: 'http://192.168.1.1/', folder: ['Bookmarks bar', 'Home'] },
    { name: 'Steam', url: 'https://store.steampowered.com/about/', folder: ['Bookmarks bar'] }] }] };

  async function importWin() {
    document.querySelectorAll('.hl-win').forEach((x) => x.remove());
    const api = window.hawkzy && window.hawkzy.bookmarks;
    const el = document.createElement('div');
    el.className = 'twb-ask hl-win';
    el.innerHTML = `<div class="twb-ask-card hl-card hl-imp-card" role="dialog" aria-modal="true" aria-label="Import bookmarks">
      <div class="fx-phead"><span class="hl-ico">⇩</span><h3>Import bookmarks</h3><button class="ico hl-x" title="Close (Esc)">×</button></div>
      <div class="hl-imp-body"><div class="note">Looking for your browsers…</div></div>
      <div class="fx-pfoot hl-foot"><button class="chip hl-ifile" title="Firefox and other browsers: export your bookmarks as an HTML file first">From a file…</button><span class="hl-msg"></span><span><button class="chip hl-cancel">Cancel</button> <button class="gold-btn sm hl-go" disabled>Import</button></span></div></div>`;
    const q = (c) => el.querySelector(c);
    const close = () => { document.removeEventListener('keydown', key, true); el.remove(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const msg = (m) => { q('.hl-msg').textContent = m; };
    let sources = [], on = new Set(), byKind = load('twb-hl-imp-kind', true), mine = load('twb-hl-imp-mine', true), plan = null;

    function makePlan() {
      const have = new Set(lib.flatMap((c) => c.apps.map((a) => normUrl(a.url))));
      const groups = new Map(); let skipped = 0;
      for (const s of sources) {
        if (!on.has(s.id)) continue;
        for (const b of s.items) {
          const k = normUrl(b.url);
          if (have.has(k)) { skipped++; continue; }
          have.add(k);
          const { sec, plat } = sortLink(b, byKind, mine), h = host(b.url);
          const where = (b.folder || []).filter((x) => x && !ROOTS.test(x)).join(' › ');
          const item = { id: uid(), name: tidyName(b.name, h), url: b.url, plat, note: `From ${s.browser}${s.profile ? ' (' + s.profile + ')' : ''}${where ? ' · ' + where : ''}`.slice(0, 300) };
          if (!groups.has(sec)) groups.set(sec, []);
          groups.get(sec).push(item);
        }
      }
      return { groups, skipped, total: [...groups.values()].reduce((a, l) => a + l.length, 0) };
    }
    function paint() {
      plan = makePlan();
      const low = (x) => x.toLowerCase();
      const rows = [...plan.groups.entries()].sort((a, b) => b[1].length - a[1].length);
      q('.hl-imp-body').innerHTML = (sources.length ? `<div class="hl-lbl">Your browsers <small>— choose which to import</small></div>
        <div class="hl-srcs">${sources.map((s) => `<label class="hl-src"><input type="checkbox" data-id="${esc(s.id)}" ${on.has(s.id) ? 'checked' : ''}><b>${esc(s.browser)}</b>${s.profile ? `<small>${esc(s.profile)}</small>` : ''}<span class="muted-s">${s.items.length} link${s.items.length === 1 ? '' : 's'}</span></label>`).join('')}</div>`
        : '<div class="note">No bookmarks found in Chrome, Edge, Brave, Vivaldi or Opera on this PC. Firefox and other browsers: export your bookmarks as an HTML file and choose <b>From a file…</b></div>') +
        `<label class="hl-kind hl-mine"><input type="checkbox" class="hl-bymine" ${mine ? 'checked' : ''}> Put them in my own categories <small>— links that fit none wait in “${NEEDS}” for you; no new sections are made</small></label>
        <label class="hl-kind"><input type="checkbox" class="hl-bykind" ${byKind ? 'checked' : ''}> Sort them by what they are <small>(Gaming, Coding, Shopping…)${mine ? '' : ' — off: keep your browser’s folders as sections'}</small></label>
        ${rows.length ? `<div class="hl-lbl">Where they go <small>— ${plan.total} new${plan.skipped ? ` · ${plan.skipped} you already have are skipped` : ''}</small></div>
        <div class="hl-plan">${rows.map(([sec, l]) => `<div class="hl-prow ${sec === NEEDS ? 'hl-need' : ''}"><span>${esc(sec)}${sec === NEEDS ? ' <i class="hl-newtag">check these</i>' : lib.some((c) => low(c.name) === low(sec)) ? '' : ' <i class="hl-newtag">new section</i>'}</span><small>${l.slice(0, 3).map((a) => esc(a.name)).join(', ')}${l.length > 3 ? '…' : ''}</small><b>+${l.length}</b></div>`).join('')}</div>`
          : (on.size ? `<div class="note">Nothing new to add${plan.skipped ? ` — you already have all ${plan.skipped}` : ''}.</div>` : '')}`;
      q('.hl-go').disabled = !plan.total;
      q('.hl-go').textContent = plan.total ? `Import ${plan.total}` : 'Import';
    }
    el.addEventListener('change', (e) => {
      const c = e.target.closest('.hl-src input'); if (c) { c.checked ? on.add(c.dataset.id) : on.delete(c.dataset.id); paint(); return; }
      if (e.target.closest('.hl-bykind')) { byKind = e.target.checked; save('twb-hl-imp-kind', byKind); paint(); }
      if (e.target.closest('.hl-bymine')) { mine = e.target.checked; save('twb-hl-imp-mine', mine); paint(); }
    });
    q('.hl-ifile').onclick = async () => {
      if (!api) return msg('Works in the app');
      try {
        const f = await api.file(); if (!f) return;
        f.id = 'file:' + Date.now(); sources.push(f); on.add(f.id); msg(''); paint();
      } catch (e) { msg(String(e.message || e)); }
    };
    q('.hl-go').onclick = () => {
      if (!plan || !plan.total) return;
      const low = (x) => x.toLowerCase();
      let first = null;
      const need = plan.groups.has(NEEDS);
      for (const [sec, l] of plan.groups) {
        let c = lib.find((x) => low(x.name) === low(sec));
        if (!c) { c = { id: uid(), name: sec, apps: [] }; lib.push(c); }
        c.apps.push(...l);
        if (!first || (need && sec === NEEDS)) first = c;
      }
      saveLib();
      if (first) { st.chap = first.id; st.q = ''; save('hawkzy-lib-st', st); if (L && L.querySelector('.lib-search')) L.querySelector('.lib-search').value = ''; }
      renderToc(); renderRight(); close();
    };
    el.addEventListener('mousedown', (e) => { if (e.target === el) close(); });
    q('.hl-x').onclick = close; q('.hl-cancel').onclick = close;
    document.addEventListener('keydown', key, true);
    document.body.appendChild(el);
    try {
      const r = api ? await api.scan() : DEMO_BM;
      sources = (r && r.browsers) || [];
      sources.forEach((s) => on.add(s.id));
    } catch (e) { msg(String(e.message || e)); }
    if (el.isConnected) paint();
  }
  const curChap = () => (lib.find((c) => c.id === st.chap) || lib[0] || {}).id;

  function findApp(id) { for (const c of lib) { const a = c.apps.find((x) => x.id === id); if (a) return { a, c }; } return {}; }

  /* ---------- mount ---------- */
  function mount(l, r) {
    L = l; R = r; editing = null;
    L.querySelector('.hl-new').onclick = () => linkWin(null, curChap());
    L.querySelector('.hl-undo').onclick = undoLib; undoBtn();
    L.querySelector('.hl-imp').onclick = () => importWin();
    const q = L.querySelector('.lib-search');
    q.value = st.q;
    q.oninput = () => { st.q = q.value.trim(); save('hawkzy-lib-st', st); renderToc(); renderRight(); };
    L.querySelectorAll('.lp').forEach((b) => (b.onclick = () => { st.plat = b.dataset.p; save('hawkzy-lib-st', st); renderToc(); renderRight(); }));
    L.querySelector('.toc').addEventListener('click', (e) => {
      const row = e.target.closest('.toc-row'); if (!row) return;
      st.chap = row.dataset.id; st.q = ''; q.value = ''; editing = null; save('hawkzy-lib-st', st);
      renderToc(); renderRight();
    });
    R.querySelector('.lib-right').addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('.lib-add')) return linkWin(null, curChap());
      if (t.closest('.sw-edit')) { const { a, c } = findApp(t.closest('.sw-card').dataset.id); return a && linkWin(a, c.id); }
      if (t.closest('.ef-cancel')) { editing = null; return renderRight(); }
      if (t.closest('.ef-del')) {
        const b = t.closest('.ef-del');
        if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Sure?'; return; }
        const { c } = findApp(editing); if (c) c.apps = c.apps.filter((x) => x.id !== editing);
        editing = null; saveLib(); renderToc(); return renderRight();
      }
      if (t.closest('.ef-save')) {
        const f = t.closest('.sw-form');
        const data = {
          name: f.querySelector('.ef-name').value.trim(), url: f.querySelector('.ef-url').value.trim(),
          note: f.querySelector('.ef-note').value.trim(), plat: [...f.querySelectorAll('.ef-p input:checked')].map((i) => i.value)
        };
        if (!data.name || !/^https?:\/\/\S+\.\S+/.test(data.url)) { f.classList.add('bad'); return; }
        const target = lib.find((c) => c.id === f.querySelector('.ef-chap').value);
        if (editing === 'new') target.apps.push({ id: uid(), ...data });
        else {
          const { a, c } = findApp(editing); Object.assign(a, data);
          if (c !== target) { c.apps = c.apps.filter((x) => x !== a); target.apps.push(a); }
        }
        editing = null; saveLib(); renderToc(); return renderRight();
      }
      const cardEl = t.closest('.sw-card');
      if (cardEl && !editing) {
        const { a } = findApp(cardEl.dataset.id);
        if (a) window.open(a.url, '_blank');      // the app sends https links to your default browser
      }
    });
    // logo pictures: show when loaded, remove if they fail (no inline handlers — CSP)
    R.querySelector('.lib-right').addEventListener('load', (e) => { if (e.target.classList && e.target.classList.contains('fav')) e.target.classList.add('ok'); }, true);
    R.querySelector('.lib-right').addEventListener('error', (e) => { if (e.target.classList && e.target.classList.contains('fav')) e.target.remove(); }, true);
    renderToc(); renderRight();
  }

  window.MenuSeven = { left, right, mount };
})();
