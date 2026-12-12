/* =========================================================
   MENU SEVEN — Software library (links to official sites)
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

  const PLAT = { win: 'Windows', mac: 'macOS', linux: 'Linux', android: 'Android', ios: 'iOS', xbox: 'Xbox', pi: 'Raspberry Pi' };
  const PSHORT = { win: 'WIN', mac: 'MAC', linux: 'LINUX', android: 'ANDROID', ios: 'iOS', xbox: 'XBOX', pi: 'PI' };
  const ROMAN = (n) => { const r = [['M', 1000], ['CM', 900], ['D', 500], ['CD', 400], ['C', 100], ['XC', 90], ['L', 50], ['XL', 40], ['X', 10], ['IX', 9], ['V', 5], ['IV', 4], ['I', 1]]; let s = ''; for (const [k, v] of r) while (n >= v) { s += k; n -= v; } return s; };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  const fromDefaults = () => DEFAULTS.map(([name, apps]) => ({ id: uid(), name, apps: apps.map(([n, url, p, note]) => ({ id: uid(), name: n, url, plat: p.split(' '), note: note || '' })) }));
  let lib = load('hawkzy-lib', null) || fromDefaults();
  const saveLib = () => save('hawkzy-lib', lib);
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
      <div class="pl-head"><span class="chap-num">Chapter VII</span><h2 class="chap-title small">Software Library</h2></div>
      <input class="lib-search" placeholder="Search all software…">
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
    L.querySelector('.lib-total').textContent = `${total} programs`;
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
      <div class="ar-foot"><span class="muted-s">Opens the official site in your browser</span><button class="chip lib-add">+ Add software</button></div></section>`;
  }

  function findApp(id) { for (const c of lib) { const a = c.apps.find((x) => x.id === id); if (a) return { a, c }; } return {}; }

  /* ---------- mount ---------- */
  function mount(l, r) {
    L = l; R = r; editing = null;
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
      if (t.closest('.lib-add')) { editing = 'new'; return renderRight(); }
      if (t.closest('.sw-edit')) { editing = t.closest('.sw-card').dataset.id; return renderRight(); }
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
