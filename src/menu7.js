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
  // the four parts of Handy Links. App links: the book's list and the ones you add there. My bookmarks: your own links and
  // what comes in from your browsers. The two never mix: a link can be in both. Misc is apart,
  // and Favorites are the links you starred, wherever they are
  const KINDS = { fav: 'Favorites', bm: 'My bookmarks', app: 'App links', misc: 'Misc' };
  const KICO = { fav: 'M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3L2.8 9.5l6.4-.9z', bm: 'M6 3h12v18l-6-4.2L6 21z',
    app: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z', misc: 'M3 7.5l9-4.5 9 4.5-9 4.5z M3 7.5v9l9 4.5 9-4.5v-9 M12 12v9' };
  const DEF_NAMES = new Set(DEFAULTS.map(([n]) => n.toLowerCase()));
  const guessKind = (a, c) => (/^From /.test(a.note || '') || !DEF_NAMES.has(String(c.name).toLowerCase())) ? 'bm' : /^misc$/i.test(c.name) ? 'misc' : 'app';
  { let moved = false; lib.forEach((c) => c.apps.forEach((a) => { if (!KINDS[a.kind] || a.kind === 'fav') { a.kind = guessKind(a, c); moved = true; } })); if (moved && localStorage.getItem('hawkzy-lib')) save('hawkzy-lib', lib); }
  // a link that came in with “Import bookmarks” (it says which browser it came from)
  const isImported = (a) => a.kind === 'bm' && /^From /.test(a.note || '');
  const imported = () => lib.flatMap((c) => c.apps.filter(isImported));
  function removeImported() {
    lib.forEach((c) => { c.apps = c.apps.filter((a) => !isImported(a)); });
    // sections the import made (browser folders, “Needs attention”) go too once they are empty
    lib = lib.filter((c) => c.apps.length || DEF_NAMES.has(String(c.name).toLowerCase()) || c.mine);
  }
  const addedAt = (a) => a.added || parseInt(String(a.id).slice(0, -4), 36) || 0;
  const SORTS = { mine: 'Your order', used: 'Most used', rated: 'Best rated', recent: 'Recently opened', newest: 'Newest', az: 'A – Z' };
  const SHOWS = { all: 'All links', off: 'Only official', unoff: 'Only unofficial', top: 'Rated ★★★★ and up', rated: 'Rated', used: 'Opened before', unused: 'Never opened' };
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
            if (d) c.apps.push({ id: uid(), name: d[0], url: d[1], plat: d[2].split(' '), note: d[3] || '', kind: /^misc$/i.test(c.name) ? 'misc' : 'app' });
          }
        }
      }
      saveLib();
    }
    save('hawkzy-lib-v', LIB_UPDATES[LIB_UPDATES.length - 1].v);
  })();
  undoStack.length = 0;   // the book's own link updates are not something to undo
  let st = { chap: '*', tab: 'app', sort: 'mine', show: 'all', q: '', ...load('hawkzy-lib-st', {}) };
  delete st.plat;
  if (!KINDS[st.tab]) st.tab = 'app'; if (!SORTS[st.sort]) st.sort = 'mine'; if (!SHOWS[st.show]) st.show = 'all';
  if (st.chap !== '*' && !lib.some((c) => c.id === st.chap)) st.chap = '*';
  let editing = null;        // app id being edited, or 'new'
  let L = null, R = null;

  /* ---------- official or not ----------
     Official: the maker's own site, from the book's list. Unofficial: fan sites, wikis, mirrors and forums the book knows.
     Anything else is "not checked" until you click its mark and say which it is. */
  const SHARED = /(^|\.)(github\.com|github\.io|gitlab\.com|sourceforge\.net|civitai\.com|huggingface\.co)$/;   // many makers on one site: only the exact page counts
  const site = (h) => { const p = h.split('.'); return p.slice(p.length > 2 && /^(co|com|org|net|gov|ac)$/.test(p[p.length - 2]) ? -3 : -2).join('.'); };
  const OFF_HOST = new Set(), OFF_PAGE = [];
  DEFAULTS.forEach(([, apps]) => apps.forEach(([, u]) => { const h = host(u); if (SHARED.test(h)) OFF_PAGE.push(u.toLowerCase().replace(/\/+$/, '')); else OFF_HOST.add(site(h)); }));
  ('google.com youtube.com gmail.com facebook.com instagram.com whatsapp.com messenger.com x.com twitter.com reddit.com tiktok.com snapchat.com linkedin.com pinterest.com twitch.tv kick.com netflix.com hbomax.com max.com disneyplus.com primevideo.com viaplay.no viaplay.com spotify.com tidal.com soundcloud.com ' +
    'apple.com icloud.com microsoft.com live.com office.com outlook.com xbox.com bing.com amazon.com amazon.co.uk amazon.de amazon.se ebay.com aliexpress.com temu.com paypal.com klarna.com revolut.com wise.com stripe.com github.com gitlab.com stackoverflow.com wikipedia.org wikimedia.org ' +
    'openai.com chatgpt.com claude.ai anthropic.com perplexity.ai deepseek.com qwen.ai x.ai grok.com mistral.ai ollama.com huggingface.co civitai.com midjourney.com steampowered.com steamcommunity.com epicgames.com ea.com ubisoft.com gog.com battle.net blizzard.com rockstargames.com riotgames.com playvalorant.com leagueoflegends.com playstation.com nintendo.com ' +
    'robertsspaceindustries.com callofduty.com activision.com minecraft.net mojang.com roblox.com bungie.net pathofexile.com lastepoch.com warframe.com guildwars2.com arena.net eveonline.com runescape.com albiononline.com larian.com cdprojektred.com bethesda.net funcom.com valvesoftware.com counter-strike.net dota2.com fortnite.com ' +
    'nvidia.com amd.com intel.com asus.com msi.com gigabyte.com asrock.com corsair.com razer.com logitech.com logitechg.com steelseries.com hyperx.com hp.com dell.com lenovo.com acer.com samsung.com lg.com sony.com kingston.com crucial.com seagate.com westerndigital.com nzxt.com bequiet.com noctua.at coolermaster.com tp-link.com netgear.com ui.com elgato.com ' +
    'adobe.com canva.com figma.com notion.so dropbox.com mega.io proton.me protonvpn.com nordvpn.com mullvad.net bitwarden.com 1password.com mozilla.org brave.com vivaldi.com opera.com python.org nodejs.org rust-lang.org docker.com unity.com unrealengine.com blender.org autodesk.com jetbrains.com cloudflare.com digitalocean.com discord.com telegram.org signal.org zoom.us slack.com ' +
    'vg.no nrk.no dagbladet.no aftenposten.no tv2.no finn.no dnb.no nordea.no sparebank1.no sbanken.no vipps.no altinn.no nav.no skatteetaten.no helsenorge.no posten.no postnord.no bring.no yr.no telenor.no telia.no ice.no komplett.no elkjop.no power.no netonnet.no proshop.no multicom.no prisjakt.no ikea.com clasohlson.com kjell.com vy.no ruter.no entur.no sas.no norwegian.com wikihow.com imdb.com')
    .split(' ').forEach((d) => OFF_HOST.add(d));
  const UNOFF = /(^|\.)(fandom\.com|wiki\.gg|fextralife\.com|gamepedia\.com|nexusmods\.com|moddb\.com|softonic\.com|filehippo\.com|uptodown\.com|softpedia\.com|majorgeeks\.com|download\.cnet\.com|techspot\.com|fileplanet\.com|filehorse\.com|portableapps\.com|apkmirror\.com|apkpure\.com|oceanofgames\.com|steamunlocked\.\w+|fitgirl-repacks\.\w+|dodi-repacks\.\w+|igg-games\.com|archive\.org|steamdb\.info|steamgriddb\.com|protondb\.com|pcgamingwiki\.com|tracker\.gg|wowhead\.com|maxroll\.gg|mobalytics\.gg|icy-veins\.com|erkul\.games|uexcorp\.space|starcitizen\.tools|sc-trade\.tools|scunpacked\.com|lastepochtools\.com|d4builds\.gg|poedb\.tw|g2a\.com|kinguin\.net|cdkeys\.com|eneba\.com|instant-gaming\.com|isthereanydeal\.com|howlongtobeat\.com|gamepressure\.com|ign\.com|gamefaqs\.gamespot\.com)$/i;
  // true = official, false = unofficial, null = the book doesn't know
  function isOff(a) {
    if (typeof a.off === 'boolean') return a.off;
    const h = host(a.url); if (!h) return null;
    if (UNOFF.test(h) && !DEFAULTS.some(([, l]) => l.some((d) => host(d[1]) === h))) return false;
    if (/(^|\.)reddit\.com$/.test(h) && /^\/(r|u|user)\//.test(new URL(a.url).pathname)) return false;
    if (SHARED.test(h)) { const u = a.url.toLowerCase().replace(/\/+$/, ''); return OFF_PAGE.some((p) => u === p || u.startsWith(p + '/')) || (new URL(a.url).pathname === '/' && OFF_HOST.has(site(h))) ? true : null; }
    return OFF_HOST.has(site(h)) && !/^(sites|docs|drive|forms)\.google\.com$/.test(h) ? true : null;
  }
  const offMark = (a) => { const o = isOff(a); return `<button class="sw-off ${o === true ? 'yes' : o === false ? 'no' : 'q'}" title="${o === true ? 'Official: the maker’s own site' : o === false ? 'Unofficial: not the maker’s own site' : 'The book doesn’t know this site'}${typeof a.off === 'boolean' ? ' (you marked it)' : ''}. Click to change the mark.">${o === true ? '✔ Official' : o === false ? '◇ Unofficial' : '? Not checked'}</button>`; };

  /* ---------- the same link is kept once ---------- */
  // same address, or same name on the same site, inside one part (bookmarks with bookmarks, app links with app links). Stars, ratings, counts and your own notes are put together
  function mergeSame() {
    const by = new Map(), gone = new Set(), all = lib.flatMap((c) => c.apps), imp = (x) => /^From /.test(x.note || '');
    const keys = (a) => { const h = host(a.url).replace(/^m\./, ''); return ['u:' + normUrl(a.url), ...(h ? ['n:' + h + '|' + a.name.trim().toLowerCase()] : [])].map((k) => `${a.kind}:${k}`); };      // only within the same part
    const newer = (a, b) => addedAt(a) > addedAt(b);
    [...all.filter((a) => a.kind === 'app'), ...all.filter((a) => a.kind !== 'app' && !imp(a)), ...all.filter((a) => a.kind !== 'app' && imp(a))].forEach((a) => {
      const ks = keys(a), t = ks.map((k) => by.get(k)).find(Boolean);
      if (!t) { ks.forEach((k) => by.set(k, a)); return; }
      const def = DEFAULTS.flatMap(([, l]) => l).find((d) => d[0].toLowerCase() === t.name.toLowerCase() && host(d[1]) === host(t.url));
      if (t.kind !== 'app' && newer(a, t) && !imp(a)) { t.name = a.name; t.url = a.url; }            // two of your own: the newest name and address
      t.plat = [...new Set([...t.plat, ...a.plat, ...(def ? def[2].split(' ') : [])])];
      const notes = [t.note, a.note].filter((x) => x && !/^From /.test(x));
      t.note = [...new Set(notes)].join(' · ').slice(0, 300) || (def && def[3]) || (t.kind === 'app' ? '' : t.note || '');
      if (a.fav) t.fav = true; if (a.rate > (t.rate || 0)) t.rate = a.rate; if (a.uses) t.uses = (t.uses || 0) + a.uses; if (a.last > (t.last || 0)) t.last = a.last;
      if (typeof t.off !== 'boolean' && typeof a.off === 'boolean') t.off = a.off;
      ks.forEach((k) => by.has(k) || by.set(k, t)); gone.add(a);
    });
    if (gone.size) lib.forEach((c) => { c.apps = c.apps.filter((a) => !gone.has(a)); });
    return gone.size;
  }

  const chapOf = (a) => lib.find((c) => c.apps.includes(a));
  const inTab = (a, t = st.tab) => t === 'fav' ? !!a.fav : a.kind === t;
  const shown = (a) => { const r = a.rate || 0, u = a.uses || 0;
    if (st.show === 'off' || st.show === 'unoff') return isOff(a) === (st.show === 'off');
    return st.show === 'top' ? r >= 4 : st.show === 'rated' ? r > 0 : st.show === 'used' ? u > 0 : st.show === 'unused' ? !u : true; };
  const match = (a) => (st.q
    ? st.q.toLowerCase().split(/\s+/).every((w) => [a.name, a.note, host(a.url), (chapOf(a) || {}).name, KINDS[a.kind], ...a.plat.map((p) => PLAT[p])].join(' ').toLowerCase().includes(w))
    : inTab(a)) && shown(a);
  const sorted = (list) => { const l = list.slice(), s = st.sort;
    if (s === 'used') l.sort((x, y) => (y.uses || 0) - (x.uses || 0) || (y.last || 0) - (x.last || 0));
    else if (s === 'rated') l.sort((x, y) => (y.rate || 0) - (x.rate || 0) || (y.uses || 0) - (x.uses || 0));
    else if (s === 'recent') l.sort((x, y) => (y.last || 0) - (x.last || 0));
    else if (s === 'newest') l.sort((x, y) => addedAt(y) - addedAt(x));
    else if (s === 'az') l.sort((x, y) => x.name.localeCompare(y.name));
    return l; };
  // the sections shown in the current part: those with links in it (and your empty ones, so you can fill them)
  const tabCats = () => lib.filter((c) => c.apps.some((a) => inTab(a)) || (!c.apps.length && st.tab !== 'fav'));
  const saveQuiet = () => { lastSaved = JSON.stringify(lib); save('hawkzy-lib', lib); };   // opening a link counts it, but that is nothing to undo

  /* ---------- page HTML ---------- */
  function left() {
    return `
    <div class="planner lib">
      <div class="pl-head"><span class="chap-num">Chapter VII</span><h2 class="chap-title small">Handy Links</h2></div>
      <div class="hl-top"><input class="lib-search" placeholder="Search all links…"><button class="chip hl-imp" title="Import the bookmarks of your browsers (Chrome, Edge, Brave, Vivaldi, Opera — or a file from Firefox)">⇩ Import</button><button class="chip hl-mgr-btn" title="Link manager: move, sort, rename and tidy all your links in one window">🗂 Manage</button><span class="hl-newcol"><button class="gold-btn hl-new" title="Add a link of your own">+ New link</button><button class="chip hl-undo" title="Undo the last change to your links (adding, editing, moving, deleting, importing)" disabled>↶ Undo</button></span></div>
      <div class="lib-tabs" role="tablist">${Object.entries(KINDS).map(([k, n]) => `<button class="lt lt-${k}" data-k="${k}" role="tab"><svg viewBox="0 0 24 24"><path d="${KICO[k]}"/></svg><b>${n}</b><small class="lt-n"></small></button>`).join('')}</div>
      <div class="lib-sort"><label>Sort<select class="ls-sort">${Object.entries(SORTS).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
        <label>Show<select class="ls-show">${Object.entries(SHOWS).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label></div>
      <section class="pane grow">
        <div class="pane-head"><h3>Contents</h3><span class="muted-s lib-total"></span><button class="ico hl-tocmgr" title="Link manager — move, sort, rename and tidy everything in one window">🗂</button></div>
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
    const cats = st.q ? lib : tabCats();
    if (st.chap !== '*' && !cats.some((c) => c.id === st.chap)) st.chap = '*';
    const total = cats.reduce((a, c) => a + c.apps.filter(match).length, 0);
    L.querySelector('.lib-total').textContent = `${total} links`;
    L.querySelectorAll('.lt').forEach((b) => { const k = b.dataset.k, on = k === st.tab && !st.q; b.classList.toggle('on', on); b.setAttribute('aria-selected', on);
      b.querySelector('.lt-n').textContent = lib.reduce((n, c) => n + c.apps.filter((a) => inTab(a, k)).length, 0); });
    L.querySelector('.ls-sort').value = st.sort; L.querySelector('.ls-show').value = st.show;
    L.querySelector('.toc').innerHTML = (st.q ? '' : `<li class="toc-row toc-all ${st.chap === '*' ? 'on' : ''}" data-id="*"><span class="toc-num">✦</span><span class="toc-name">All ${esc(KINDS[st.tab].toLowerCase())}</span><span class="toc-dots"></span><span class="toc-n">${total}</span></li>`) +
      cats.map((c, i) => {
        const n = c.apps.filter(match).length;
        return `<li class="toc-row ${c.id === st.chap && !st.q ? 'on' : ''} ${n ? '' : 'empty'}" data-id="${c.id}" title="${st.q ? '' : 'Drag to move this section · drop links here to move them · double-click to rename'}">
          <span class="toc-num">${ROMAN(i + 1)}</span><span class="toc-name">${esc(c.name)}</span><span class="toc-dots"></span><span class="toc-n">${n}</span></li>`;
      }).join('') || '<li class="note">Nothing here yet.</li>';
    if (!st.q && cats.length) L.querySelector('.toc').insertAdjacentHTML('beforeend', '<li class="toc-hint">⠿ Drag sections to sort them · drop a link on a section to move it</li>');
  }

  function card(a) {
    const h = host(a.url);
    return `<div class="sw-card" data-id="${a.id}" title="Open ${esc(h)}">
      <span class="sw-ico"><span class="sw-mono">${esc(a.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2) || '?')}</span>
        ${h ? `<img loading="lazy" decoding="async" src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(h)}&sz=64" alt="" class="fav">` : ''}</span>
      <span class="sw-main">
        <b>${esc(a.name)}</b>${offMark(a)}
        ${a.note ? `<small class="sw-note">${esc(a.note)}</small>` : ''}
        ${a.kind === 'app' ? `<span class="sw-plats">${a.plat.filter((p) => PLAT[p]).map((p) => `<i class="pl" title="${PLAT[p]}">${PSHORT[p]}</i>`).join('')}</span>` : ''}
        <span class="sw-meta"><span class="sw-rate" title="Your rating — click a star (click it again to clear)">${[1, 2, 3, 4, 5].map((n) => `<i data-r="${n}" class="${n <= (a.rate || 0) ? 'on' : ''}">★</i>`).join('')}</span>${a.uses ? `<small class="sw-used" title="How often you opened it from the book">${a.uses}×</small>` : ''}</span>
        <small class="sw-host">${esc(h)} ↗</small>
      </span>
      <span class="sw-tools"><button class="sw-fav ${a.fav ? 'on' : ''}" title="${a.fav ? 'Remove from Favorites' : 'Add to Favorites'}" aria-pressed="${!!a.fav}">${a.fav ? '★' : '☆'}</button><button class="sw-edit" title="Edit">✎</button></span>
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
    } else if (st.chap === '*') {
      const cats = tabCats();
      const n = cats.reduce((a, c) => a + c.apps.filter(match).length, 0);
      title = esc(KINDS[st.tab]); sub = `${n} link${n === 1 ? '' : 's'}${st.sort !== 'mine' ? ' · ' + SORTS[st.sort] : ''}`;
      groups = st.sort === 'mine' ? cats.map((c) => ({ c, apps: c.apps.filter(match) })).filter((g) => g.apps.length)
        : [{ c: cats[0] || lib[0], apps: sorted(cats.flatMap((c) => c.apps.filter(match))), flat: true }];
    } else {
      const cats = tabCats(), c = lib.find((x) => x.id === st.chap) || cats[0] || lib[0];
      groups = [{ c, apps: sorted(c.apps.filter(match)) }];
      title = esc(c.name); sub = `${KINDS[st.tab]} · Section ${ROMAN(cats.indexOf(c) + 1)}${st.sort !== 'mine' ? ' · ' + SORTS[st.sort] : ''}`;
    }
    const chapId = (groups[0] && groups[0].c || lib[0]).id;
    const multi = st.q || (st.chap === '*' && st.sort === 'mine');
    box.innerHTML = `
      <div class="lib-head"><span class="chap-num">${sub}</span><h2 class="chap-title small">${title}</h2><svg class="page-div"><use href="#divider"/></svg></div>
      <section class="pane grow"><div class="pane-body">
        ${editing === 'new' ? editor(null, chapId) : ''}
        ${groups.map((g) => `${multi ? `<div class="sub-h">${esc(g.c.name)}</div>` : ''}
          <div class="sw-grid">${g.apps.map((a) => (editing === a.id ? editor(a, g.c.id) : card(a))).join('')}</div>`).join('') ||
          `<div class="note">${st.tab === 'fav' && !st.q ? 'No favourites yet — press ☆ on any link to keep it here.' : 'Nothing here for this filter.'}</div>`}
      </div>
      <div class="ar-foot"><span class="muted-s">Opens the link in your browser · right page ✎ to change one</span><button class="chip lib-add">+ New link</button></div></section>`;
  }

  /* ---------- New link / change a link: the book's own window ---------- */
  function linkWin(a, chapId) {
    document.querySelectorAll('.hl-win').forEach((x) => x.remove());
    const el = document.createElement('div');
    el.className = 'twb-ask hl-win';
    const sel = new Set(a ? a.plat.filter((p) => PLAT[p]) : ['win']);
    let kind = a ? (a.kind || 'bm') : (st.tab === 'fav' ? 'bm' : st.tab), fav = a ? !!a.fav : st.tab === 'fav';
    el.innerHTML = `<div class="twb-ask-card hl-card" role="dialog" aria-modal="true" aria-label="${a ? 'Change link' : 'New link'}">
      <div class="fx-phead"><span class="hl-ico">🔗</span><h3>${a ? 'Change link' : 'New link'}</h3><button class="ico hl-x" title="Close (Esc)">×</button></div>
      <div class="frm hl-frm">
        <label>Name<input class="hl-name" maxlength="80" value="${esc(a ? a.name : '')}" placeholder="e.g. Discord"></label>
        <div class="hl-platf"><span class="hl-lbl">Platforms <small>— pick one or more</small></span>
          <div class="hl-plats" role="group" aria-label="Platforms">${Object.entries(PLAT).map(([k, n]) => `<button type="button" class="chip hl-p ${sel.has(k) ? 'on' : ''}" data-p="${k}" aria-pressed="${sel.has(k)}">${n}</button>`).join('')}<button type="button" class="chip hl-pall">All</button></div></div>
        <label>Link<input class="hl-url" maxlength="600" value="${esc(a ? a.url : '')}" placeholder="https://…" spellcheck="false"></label>
        <div class="hl-kindf"><span class="hl-lbl">Goes in</span><div class="hl-kinds" role="group" aria-label="Part of Handy Links">${['bm', 'app', 'misc'].map((k) => [k, KINDS[k]]).map(([k, n]) => `<button type="button" class="chip hl-k ${k === kind ? 'on' : ''}" data-k="${k}">${n}</button>`).join('')}<button type="button" class="chip hl-fav ${fav ? 'on' : ''}" aria-pressed="${fav}">${fav ? '★' : '☆'} Favorite</button></div></div>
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
        target = lib.find((c) => c.name.toLowerCase() === sn.toLowerCase()) || (lib.push({ id: uid(), name: sn, apps: [], mine: true }), lib[lib.length - 1]);
      } else target = lib.find((c) => c.id === q('.hl-chap').value) || lib[0];
      const data = { name, url, note: q('.hl-note').value.trim(), plat, kind, fav };
      if (!a) target.apps.push({ id: uid(), added: Date.now(), ...data });
      else {
        const { a: cur, c } = findApp(a.id); Object.assign(cur, data);
        if (c !== target) { c.apps = c.apps.filter((x) => x !== cur); target.apps.push(cur); }
      }
      if (!(st.tab === 'fav' && fav)) st.tab = kind;
      const both = mergeSame(); if (both && window.TwbSoft) window.TwbSoft.toast('You had this link already, so the two were put together', '✓');
      st.chap = target.id; st.q = ''; save('hawkzy-lib-st', st);
      if (L && L.querySelector('.lib-search')) L.querySelector('.lib-search').value = '';
      saveLib(); renderToc(); renderRight(); close();
    }
    el.addEventListener('mousedown', (e) => { if (e.target === el) close(); });
    const paint = () => { el.querySelectorAll('.hl-p').forEach((b) => { const on = sel.has(b.dataset.p); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); q('.hl-pall').textContent = sel.size === Object.keys(PLAT).length ? 'None' : 'All'; };
    el.querySelectorAll('.hl-p').forEach((b) => (b.onclick = () => { sel.has(b.dataset.p) ? sel.delete(b.dataset.p) : sel.add(b.dataset.p); paint(); msg(''); }));
    q('.hl-pall').onclick = () => { if (sel.size === Object.keys(PLAT).length) sel.clear(); else Object.keys(PLAT).forEach((p) => sel.add(p)); paint(); };
    paint();
    el.querySelectorAll('.hl-k').forEach((b) => (b.onclick = () => { kind = b.dataset.k; el.querySelectorAll('.hl-k').forEach((x) => x.classList.toggle('on', x === b)); }));
    q('.hl-fav').onclick = () => { fav = !fav; q('.hl-fav').classList.toggle('on', fav); q('.hl-fav').setAttribute('aria-pressed', fav); q('.hl-fav').textContent = (fav ? '★' : '☆') + ' Favorite'; };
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
    // kept as they were: each browser folder becomes a section of its own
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
    // asked every time: move them into the book's own system, or keep them as the browser has them
    let sources = [], on = new Set(), byKind = load('twb-hl-imp-kind', true), mine = null, plan = null;

    function makePlan() {
      const have = new Set(lib.flatMap((c) => c.apps.filter((a) => a.kind === 'bm').map((a) => normUrl(a.url))));
      const groups = new Map(); let skipped = 0;
      for (const s of sources) {
        if (!on.has(s.id)) continue;
        for (const b of s.items) {
          const k = normUrl(b.url);
          if (have.has(k)) { skipped++; continue; }
          have.add(k);
          const { sec, plat } = sortLink(b, byKind, mine), h = host(b.url);
          const where = (b.folder || []).filter((x) => x && !ROOTS.test(x)).join(' › ');
          const item = { id: uid(), added: Date.now(), kind: 'bm', name: tidyName(b.name, h), url: b.url, plat, note: `From ${s.browser}${s.profile ? ' (' + s.profile + ')' : ''}${where ? ' · ' + where : ''}`.slice(0, 300) };
          if (!groups.has(sec)) groups.set(sec, []);
          groups.get(sec).push(item);
        }
      }
      return { groups, skipped, total: [...groups.values()].reduce((a, l) => a + l.length, 0) };
    }
    function paint() {
      if (mine === null && sources.length) {
        q('.hl-imp-body').innerHTML = `<div class="hl-ask">
          <svg class="hl-ask-ico"><use href="#emblem"/></svg>
          <h4>Move your bookmarks into the book’s system?</h4>
          <p>Found <b>${sources.reduce((a, s) => a + s.items.length, 0)}</b> bookmarks in ${sources.map((s) => esc(s.browser)).join(', ')}.</p>
          <div class="hl-ask-opts">
            <button class="hl-opt hl-yes"><b>Yes — sort them in</b><small>Each link goes into one of your own categories. Links that fit none wait in “${NEEDS}”. Links you already have are skipped.</small></button>
            <button class="hl-opt hl-no"><b>No — keep them as they are</b><small>Your browser’s folders come in as sections of their own, just like in the browser. Links you already have are skipped.</small></button>
          </div></div>`;
        q('.hl-go').disabled = true; q('.hl-go').textContent = 'Import';
        return;
      }
      plan = makePlan();
      const low = (x) => x.toLowerCase();
      const rows = [...plan.groups.entries()].sort((a, b) => b[1].length - a[1].length);
      q('.hl-imp-body').innerHTML = (sources.length ? `<div class="hl-lbl">Your browsers <small>— choose which to import</small></div>
        <div class="hl-srcs">${sources.map((s) => `<label class="hl-src"><input type="checkbox" data-id="${esc(s.id)}" ${on.has(s.id) ? 'checked' : ''}><b>${esc(s.browser)}</b>${s.profile ? `<small>${esc(s.profile)}</small>` : ''}<span class="muted-s">${s.items.length} link${s.items.length === 1 ? '' : 's'}</span></label>`).join('')}</div>`
        : '<div class="note">No bookmarks found in Chrome, Edge, Brave, Vivaldi or Opera on this PC. Firefox and other browsers: export your bookmarks as an HTML file and choose <b>From a file…</b></div>') +
        `<div class="hl-chosen">${mine ? `<b>Into the book’s system</b> — your categories, the rest in “${NEEDS}”` : '<b>Kept as they are</b> — your browser’s folders as sections'} <button class="chip hl-change">Change</button></div>
        ${mine ? `<label class="hl-kind"><input type="checkbox" class="hl-bykind" ${byKind ? 'checked' : ''}> Also sort them by what they are <small>(Gaming, Coding, Shopping…)</small></label>` : ''}
        ${rows.length ? `<div class="hl-lbl">Where they go <small>— ${plan.total} new${plan.skipped ? ` · ${plan.skipped} you already have are skipped` : ''}</small></div>
        <div class="hl-plan">${rows.map(([sec, l]) => `<div class="hl-prow ${sec === NEEDS ? 'hl-need' : ''}"><span>${esc(sec)}${sec === NEEDS ? ' <i class="hl-newtag">check these</i>' : lib.some((c) => low(c.name) === low(sec)) ? '' : ' <i class="hl-newtag">new section</i>'}</span><small>${l.slice(0, 3).map((a) => esc(a.name)).join(', ')}${l.length > 3 ? '…' : ''}</small><b>+${l.length}</b></div>`).join('')}</div>`
          : (on.size ? `<div class="note">Nothing new to add${plan.skipped ? ` — you already have all ${plan.skipped}` : ''}.</div>` : '')}`;
      q('.hl-go').disabled = !plan.total;
      q('.hl-go').textContent = plan.total ? `Import ${plan.total}` : 'Import';
    }
    el.addEventListener('change', (e) => {
      const c = e.target.closest('.hl-src input'); if (c) { c.checked ? on.add(c.dataset.id) : on.delete(c.dataset.id); paint(); return; }
      if (e.target.closest('.hl-bykind')) { byKind = e.target.checked; save('twb-hl-imp-kind', byKind); paint(); }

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
      mergeSame(); saveLib();
      if (first) { st.tab = 'bm'; st.chap = first.id; st.q = ''; save('hawkzy-lib-st', st); if (L && L.querySelector('.lib-search')) L.querySelector('.lib-search').value = ''; }
      renderToc(); renderRight(); close();
    };
    el.addEventListener('click', (e) => {
      if (e.target.closest('.hl-yes')) { mine = true; paint(); }
      else if (e.target.closest('.hl-no')) { mine = false; paint(); }
      else if (e.target.closest('.hl-change')) { mine = null; paint(); }
    });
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
  /* ---------- Link manager: every category and link in one window — move, sort, rename, tidy up ----------
     Drag links (one, or all you ticked) onto a category on the left, or up and down the list;
     drag categories to reorder them. Everything can be undone with ↶ Undo. */
  function manageWin(startId) {
    document.querySelectorAll('.hl-win').forEach((x) => x.remove());
    let cat = startId || curChap(), pick = new Set(), last = null, find = '', ren = null;
    const el = document.createElement('div');
    el.className = 'twb-ask hl-win hl-mgr-win';
    el.innerHTML = `<div class="twb-ask-card hl-card hl-mgr" role="dialog" aria-modal="true" aria-label="Link manager">
      <div class="fx-phead"><span class="hl-ico">🗂</span><h3>Link manager</h3><button class="ico hl-x" title="Close (Esc)">×</button></div>
      <div class="hl-mbar"><input class="hl-mfind" placeholder="Find a link in every category…"><button class="chip hl-mnewc" title="A new category">+ Category</button><button class="chip hl-mundo" title="Undo the last change">↶ Undo</button><span class="hl-mimp"></span></div>
      <div class="hl-mbody">
        <div class="hl-mcats"></div>
        <div class="hl-mright"><div class="hl-mtools"></div><div class="hl-mlinks"></div></div>
      </div>
      <div class="fx-pfoot hl-foot"><span class="hl-msg muted-s">Drag links onto a category to move them · drag to reorder · double-click a name to rename</span><button class="gold-btn sm hl-mdone">Done</button></div></div>`;
    const q = (c) => el.querySelector(c);
    const low = (x) => String(x || '').toLowerCase();
    const curC = () => lib.find((c) => c.id === cat) || lib[0];
    const changed = () => { saveLib(); renderToc(); renderRight(); paint(); };
    const shown = () => {
      if (find) { const f = low(find); return lib.flatMap((c) => c.apps.filter((a) => low(a.name).includes(f) || low(a.url).includes(f) || low(a.note).includes(f)).map((a) => ({ a, c }))); }
      const c = curC(); return c ? c.apps.map((a) => ({ a, c })) : [];
    };
    const take = (ids) => { const out = []; for (const c of lib) c.apps = c.apps.filter((a) => (ids.has(a.id) ? (out.push(a), false) : true)); return out; };
    function paint() {
      if (!lib.some((c) => c.id === cat)) cat = (lib[0] || {}).id;
      q('.hl-mcats').innerHTML = lib.map((c) => `<div class="hl-mcat ${c.id === cat && !find ? 'on' : ''} ${c.name === NEEDS ? 'need' : ''}" data-cat="${c.id}">
        <span class="hl-grip" title="Drag to reorder">⠿</span>${ren === c.id ? `<input class="hl-mren" value="${esc(c.name)}">` : `<span class="hl-mcn">${esc(c.name)}</span>`}<b>${c.apps.length}</b>
        <button class="hl-mdel" title="${c.apps.length ? 'Delete this category and its links' : 'Delete this empty category'}">×</button></div>`).join('');
      const list = shown(), c = curC();
      for (const id of [...pick]) if (!list.some((x) => x.a.id === id)) pick.delete(id);
      q('.hl-mtools').innerHTML = `<label class="hl-mall"><input type="checkbox" ${list.length && pick.size === list.length ? 'checked' : ''}> ${pick.size ? `<b>${pick.size}</b> picked` : find ? `${list.length} found` : esc(c ? c.name : '')}</label>
        <span class="hl-mact">${pick.size ? `<select class="hl-mmove"><option value="">Move to…</option>${lib.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select><button class="chip hl-mdelsel">Delete ${pick.size}</button>` : ''}
        ${!find && c && c.apps.length > 1 ? '<button class="chip hl-msort" title="Sort this category A–Z">A–Z</button>' : ''}${!find ? '<button class="chip hl-mdup" title="Links you have twice become one, with the stars, ratings and notes of both">Merge doubles</button>' : ''}</span>`;
      q('.hl-mlinks').innerHTML = list.length ? list.map(({ a, c: in_ }) => { const h = host(a.url); return `<div class="hl-mlink ${pick.has(a.id) ? 'on' : ''}" data-id="${a.id}">
        <input type="checkbox" class="hl-mpick" ${pick.has(a.id) ? 'checked' : ''}><span class="hl-grip" title="Drag to move">⠿</span>
        <span class="hl-mfav">${h ? `<img loading="lazy" decoding="async" src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(h)}&sz=32" alt="">` : ''}</span>
        <span class="hl-mtxt">${ren === a.id ? `<input class="hl-mren" value="${esc(a.name)}">` : `<b class="hl-mln">${esc(a.name)}</b>`}<small>${esc(h || a.url)}${find ? ` · <i>${esc(in_.name)}</i>` : ''}</small></span>
        <button class="ico hl-medit" title="Edit everything about this link">✎</button><button class="ico hl-mopen" title="Open ${esc(h)}">↗</button></div>`; }).join('')
        : `<div class="note">${find ? 'Nothing found.' : 'No links here yet — drag some in from another category.'}</div>`;
      q('.hl-mundo').disabled = !undoStack.length;
      // the links that came in with “Import bookmarks”: take them all out, or put them back
      const ni = imported().length, bak = load('twb-hl-before-rm', null);
      q('.hl-mimp').innerHTML = (ni ? `<button class="chip hl-mrmimp" title="Take out every link that came in from your browsers’ bookmarks — the book’s own links and the ones you added yourself stay">Remove imported (${ni})</button>` : '')
        + (bak && bak.n ? `<button class="chip hl-mputback" title="Put back the ${bak.n} imported links you removed">↺ Put back ${bak.n} imported</button>` : '');
      const r = el.querySelector('.hl-mren'); if (r) { r.focus(); r.select(); }
    }
    function rename(v) {
      if (!ren) return; const id = ren; ren = null; v = String(v || '').trim().slice(0, 80);
      const c = lib.find((x) => x.id === id), a = c ? null : findApp(id).a;
      if (v && c && c.name !== v) { c.name = v; return changed(); }
      if (v && a && a.name !== v) { a.name = v; return changed(); }
      paint();
    }
    // dragging with the mouse (works the same everywhere in the app)
    let drag = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('input, select, button')) return;
      const lk = e.target.closest('.hl-mlink'), ct = e.target.closest('.hl-mcat');
      if (!lk && !(ct && e.target.closest('.hl-grip'))) return;
      drag = { x: e.clientX, y: e.clientY, link: lk && lk.dataset.id, cat: !lk && ct.dataset.cat, on: false };
    });
    const over = (x, y) => { const t = document.elementFromPoint(x, y); return { c: t && t.closest('.hl-mcat'), l: t && t.closest('.hl-mlink') }; };
    const onMove = (e) => {
      if (!drag) return;
      if (!drag.on) {
        if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 6) return;
        drag.on = true;
        if (drag.link && !pick.has(drag.link)) { pick = new Set([drag.link]); paint(); }
        const n = drag.link ? pick.size : 1, nm = drag.link ? (findApp(drag.link).a || {}).name : (lib.find((c) => c.id === drag.cat) || {}).name;
        drag.ghost = document.createElement('div'); drag.ghost.className = 'hl-ghost';
        drag.ghost.textContent = drag.link && n > 1 ? `${n} links` : nm || '';
        document.body.appendChild(drag.ghost); el.classList.add('dragging');
      }
      drag.ghost.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 10}px)`;
      el.querySelectorAll('.drop, .drop-a, .drop-b').forEach((x) => x.classList.remove('drop', 'drop-a', 'drop-b'));
      const { c, l } = over(e.clientX, e.clientY);
      if (drag.link && c && !find) c.classList.add('drop');
      else if (drag.link && c && find) c.classList.add('drop');
      else if (drag.link && l && !find && !pick.has(l.dataset.id)) { const r = l.getBoundingClientRect(); l.classList.add(e.clientY < r.top + r.height / 2 ? 'drop-a' : 'drop-b'); }
      else if (drag.cat && c && c.dataset.cat !== drag.cat) { const r = c.getBoundingClientRect(); c.classList.add(e.clientY < r.top + r.height / 2 ? 'drop-a' : 'drop-b'); }
    };
    const onUp = (e) => {
      if (!drag) return; const d = drag; drag = null;
      if (!d.on) return;
      el.__noClick = Date.now();                            // the click that ends a drag picks nothing
      d.ghost.remove(); el.classList.remove('dragging');
      el.querySelectorAll('.drop, .drop-a, .drop-b').forEach((x) => x.classList.remove('drop', 'drop-a', 'drop-b'));
      const { c, l } = over(e.clientX, e.clientY);
      if (d.link && c) {                                    // onto a category: move them there
        const to = lib.find((x) => x.id === c.dataset.cat); if (!to) return;
        const moving = take(new Set(pick)); to.apps.push(...moving);
        q('.hl-msg').textContent = `Moved ${moving.length} to ${to.name}`; pick.clear(); return changed();
      }
      if (d.link && l && !find && !pick.has(l.dataset.id)) {     // up or down the list
        const r = l.getBoundingClientRect(), after = e.clientY >= r.top + r.height / 2, cc = curC();
        const moving = cc.apps.filter((a) => pick.has(a.id)); cc.apps = cc.apps.filter((a) => !pick.has(a.id));
        let i = cc.apps.findIndex((a) => a.id === l.dataset.id); if (after) i++;
        cc.apps.splice(i, 0, ...moving); return changed();
      }
      if (d.cat && c && c.dataset.cat !== d.cat) {           // categories in a new order
        const r = c.getBoundingClientRect(), after = e.clientY >= r.top + r.height / 2;
        const from = lib.findIndex((x) => x.id === d.cat), it = lib.splice(from, 1)[0];
        let i = lib.findIndex((x) => x.id === c.dataset.cat); if (after) i++;
        lib.splice(i, 0, it); return changed();
      }
    };
    addEventListener('pointermove', onMove); addEventListener('pointerup', onUp);
    el.addEventListener('click', (e) => {
      const t = e.target;
      if (Date.now() - (el.__noClick || 0) < 120) return;
      if (t.closest('.hl-mdel')) {
        const b = t.closest('.hl-mdel'), id = b.closest('.hl-mcat').dataset.cat, c = lib.find((x) => x.id === id);
        if (c.apps.length && !b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Sure?'; return; }
        lib = lib.filter((x) => x.id !== id); if (cat === id) cat = (lib[0] || {}).id; return changed();
      }
      const ct = t.closest('.hl-mcat');
      if (ct && !t.closest('input')) { if (cat !== ct.dataset.cat || find) { cat = ct.dataset.cat; find = ''; q('.hl-mfind').value = ''; pick.clear(); last = null; paint(); } return; }
      const lk = t.closest('.hl-mlink');
      if (t.closest('.hl-mopen')) { const { a } = findApp(lk.dataset.id); if (a) window.open(a.url, '_blank'); return; }
      if (t.closest('.hl-medit')) { const { a, c } = findApp(lk.dataset.id); if (a) { close(); linkWin(a, c.id); } return; }
      if (t.closest('.hl-mall input')) { const list = shown(); pick = t.checked ? new Set(list.map((x) => x.a.id)) : new Set(); return paint(); }
      if (lk && !t.closest('.hl-mren')) {
        const id = lk.dataset.id, ids = shown().map((x) => x.a.id);
        if (e.shiftKey && last && ids.includes(last)) { const [i, j] = [ids.indexOf(last), ids.indexOf(id)].sort((x, y) => x - y); ids.slice(i, j + 1).forEach((x) => pick.add(x)); }
        else if (t.closest('.hl-mpick') || e.ctrlKey) { pick.has(id) ? pick.delete(id) : pick.add(id); }
        else pick = pick.size === 1 && pick.has(id) ? new Set() : new Set([id]);
        last = id; return paint();
      }
      if (t.closest('.hl-mdelsel')) {
        const b = t.closest('.hl-mdelsel'); if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Sure?'; return; }
        const gone = take(new Set(pick)); pick.clear(); q('.hl-msg').textContent = `Deleted ${gone.length} — ↶ Undo brings them back`; return changed();
      }
      if (t.closest('.hl-msort')) { const c = curC(); c.apps.sort((x, y) => x.name.localeCompare(y.name, undefined, { sensitivity: 'base' })); return changed(); }
      if (t.closest('.hl-mdup')) {
        const n = mergeSame();
        q('.hl-msg').textContent = n ? `Put ${n} double${n === 1 ? '' : 's'} together` : 'No doubles found'; return n ? changed() : paint();
      }
      if (t.closest('.hl-mnewc')) {
        let name = 'New category', i = 2; while (lib.some((c) => c.name === name)) name = `New category ${i++}`;
        const c = { id: uid(), name, apps: [], mine: true }; lib.push(c); cat = c.id; ren = c.id; find = ''; saveLib(); renderToc(); return paint();
      }
      if (t.closest('.hl-mundo')) { undoLib(); return paint(); }
      const rmi = t.closest('.hl-mrmimp');
      if (rmi) {
        if (!rmi.classList.contains('armed')) { rmi.classList.add('armed'); rmi.textContent = `Sure? Remove ${imported().length} links`; return; }
        const n = imported().length;
        save('twb-hl-before-rm', { n, lib: JSON.parse(JSON.stringify(lib)), at: Date.now() });   // kept, so they can be put back later
        removeImported();
        q('.hl-msg').textContent = `Removed ${n} imported link${n === 1 ? '' : 's'} — only the links from before are left (↺ Put back brings them back)`;
        return changed();
      }
      if (t.closest('.hl-mputback')) {
        const bak = load('twb-hl-before-rm', null); if (!bak || !bak.lib) return;
        // the links that were removed come back where they were; what you changed since stays
        const have = new Set(lib.flatMap((c) => c.apps.map((a) => a.id)));
        for (const oc of bak.lib) {
          const back = oc.apps.filter((a) => isImported(a) && !have.has(a.id)); if (!back.length) continue;
          let c = lib.find((x) => x.id === oc.id || x.name === oc.name);
          if (!c) { c = { ...oc, apps: [] }; lib.push(c); }
          c.apps.push(...back);
        }
        save('twb-hl-before-rm', null); q('.hl-msg').textContent = `Put back ${bak.n} imported links`; return changed();
      }
      if (t.closest('.hl-mdone') || t.closest('.hl-x')) return close();
    });
    el.addEventListener('change', (e) => {
      if (e.target.closest('.hl-mmove') && e.target.value) {
        const to = lib.find((x) => x.id === e.target.value); const moving = take(new Set(pick)); to.apps.push(...moving);
        q('.hl-msg').textContent = `Moved ${moving.length} to ${to.name}`; pick.clear(); changed();
      }
    });
    el.addEventListener('dblclick', (e) => {
      const n = e.target.closest('.hl-mcn, .hl-mln'); if (!n) return;
      ren = n.closest('[data-cat]') ? n.closest('[data-cat]').dataset.cat : n.closest('.hl-mlink').dataset.id; paint();
    });
    el.addEventListener('focusout', (e) => { if (e.target.classList.contains('hl-mren')) rename(e.target.value); });
    q('.hl-mfind').addEventListener('input', (e) => { find = e.target.value.trim(); pick.clear(); paint(); });
    el.addEventListener('mousedown', (e) => { if (e.target === el) close(); });
    el.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);
    function close() { document.removeEventListener('keydown', key, true); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); if (drag && drag.ghost) drag.ghost.remove(); el.remove(); }
    const key = (e) => {
      if (e.target.classList && e.target.classList.contains('hl-mren')) {
        if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } else if (e.key === 'Escape') { ren = null; paint(); }
        e.stopPropagation(); return;
      }
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key === 'Delete' && pick.size && e.target.tagName !== 'INPUT') { const b = q('.hl-mdelsel'); if (b) b.click(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && e.target.tagName !== 'INPUT') { e.preventDefault(); undoLib(); paint(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && e.target.tagName !== 'INPUT') { e.preventDefault(); pick = new Set(shown().map((x) => x.a.id)); paint(); }
      e.stopPropagation();
    };
    document.addEventListener('keydown', key, true);
    document.body.appendChild(el);
    paint();
  }
  const curChap = () => (lib.find((c) => c.id === st.chap) || tabCats()[0] || lib[0] || {}).id;

  function findApp(id) { for (const c of lib) { const a = c.apps.find((x) => x.id === id); if (a) return { a, c }; } return {}; }

  /* ---------- mount ---------- */
  /* ---------- drag and drop right in the page: sections in Contents, and link cards onto a section or between cards ---------- */
  let pd = null, justDragged = false;
  const clearDrop = () => document.querySelectorAll('.lib .drop, .lib .drop-a, .lib .drop-b, .lib .drop-l, .lib .drop-r').forEach((x) => x.classList.remove('drop', 'drop-a', 'drop-b', 'drop-l', 'drop-r'));
  function pdDown(e) {
    if (e.button !== 0 || st.q || e.target.closest('input, select, button, .sw-rate, .sw-tools, .sw-form')) return;
    const row = e.target.closest('.toc-row'), cardEl = e.target.closest('.sw-card');
    if (row && row.dataset.id !== '*') pd = { x: e.clientX, y: e.clientY, sec: row.dataset.id, on: false };
    else if (cardEl && !editing) pd = { x: e.clientX, y: e.clientY, link: cardEl.dataset.id, on: false };
  }
  function pdMove(e) {
    if (!pd) return;
    if (!pd.on) {
      if (Math.abs(e.clientX - pd.x) + Math.abs(e.clientY - pd.y) < 7) return;
      pd.on = true;
      const name = pd.sec ? (lib.find((c) => c.id === pd.sec) || {}).name : (findApp(pd.link).a || {}).name;
      pd.ghost = document.createElement('div'); pd.ghost.className = 'hl-ghost'; pd.ghost.textContent = name || '';
      document.body.appendChild(pd.ghost); document.body.classList.add('hl-pdrag');
    }
    pd.ghost.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 10}px)`;
    clearDrop();
    const t = document.elementFromPoint(e.clientX, e.clientY), row = t && t.closest('.lib .toc-row'), cardEl = t && t.closest('.lib .sw-card');
    if (row && row.dataset.id !== '*') {
      if (pd.sec && row.dataset.id !== pd.sec) { const r = row.getBoundingClientRect(); row.classList.add(e.clientY < r.top + r.height / 2 ? 'drop-a' : 'drop-b'); }
      else if (pd.link && findApp(pd.link).c && findApp(pd.link).c.id !== row.dataset.id) row.classList.add('drop');
    } else if (pd.link && cardEl && cardEl.dataset.id !== pd.link && st.sort === 'mine') { const r = cardEl.getBoundingClientRect(); cardEl.classList.add(e.clientX < r.left + r.width / 2 ? 'drop-l' : 'drop-r'); }
  }
  function pdUp() {
    if (!pd) return;
    const d = pd; pd = null;
    if (!d.on) return;
    justDragged = true; setTimeout(() => { justDragged = false; }, 0);
    d.ghost.remove(); document.body.classList.remove('hl-pdrag');
    const tgt = document.querySelector('.lib .drop, .lib .drop-a, .lib .drop-b, .lib .drop-l, .lib .drop-r');
    if (!tgt) return clearDrop();
    const after = tgt.classList.contains('drop-b') || tgt.classList.contains('drop-r');
    clearDrop();
    if (d.sec && tgt.classList.contains('toc-row')) {
      const from = lib.findIndex((c) => c.id === d.sec); if (from < 0) return;
      const [c] = lib.splice(from, 1); let to = lib.findIndex((x) => x.id === tgt.dataset.id); if (to < 0) { lib.splice(from, 0, c); return; }
      lib.splice(to + (after ? 1 : 0), 0, c);
    } else if (d.link && tgt.classList.contains('toc-row')) {
      const { a, c } = findApp(d.link), to = lib.find((x) => x.id === tgt.dataset.id); if (!a || !to || c === to) return;
      c.apps = c.apps.filter((x) => x !== a); to.apps.push(a);
    } else if (d.link && tgt.classList.contains('sw-card')) {
      const { a, c } = findApp(d.link), o = findApp(tgt.dataset.id); if (!a || !o.a) return;
      c.apps = c.apps.filter((x) => x !== a); const i = o.c.apps.indexOf(o.a); o.c.apps.splice(i + (after ? 1 : 0), 0, a);
    } else return;
    saveLib(); renderToc(); renderRight();
    const fl = L && L.querySelector(`.toc-row[data-id="${d.sec || tgt.dataset.id}"]`); if (fl && tgt.classList.contains('toc-row')) { fl.classList.add('flash'); setTimeout(() => fl.classList.remove('flash'), 700); }
  }
  let pdBound = false;
  // double-click a section in Contents to rename it
  function renameRow(row) {
    const c = lib.find((x) => x.id === row.dataset.id); if (!c) return;
    const nm = row.querySelector('.toc-name'); if (!nm) return;
    nm.innerHTML = `<input class="toc-ren" maxlength="60" value="${esc(c.name)}">`;
    const inp = nm.querySelector('input'); inp.focus(); inp.select();
    let done = false;
    const end = (ok) => { if (done) return; done = true; const v = inp.value.trim(); if (ok && v && v !== c.name) { c.name = v; saveLib(); } renderToc(); renderRight(); };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); });
    inp.addEventListener('blur', () => end(true));
    inp.addEventListener('click', (e) => e.stopPropagation());
  }

  function mount(l, r) {
    L = l; R = r; editing = null;
    if (!pdBound) { pdBound = true; document.addEventListener('pointermove', pdMove); document.addEventListener('pointerup', pdUp); document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pd && pd.on) { pd.ghost.remove(); document.body.classList.remove('hl-pdrag'); clearDrop(); pd = null; } }); }
    L.addEventListener('pointerdown', pdDown); R.addEventListener('pointerdown', pdDown);
    L.querySelector('.hl-tocmgr').onclick = () => manageWin();
    L.querySelector('.toc').addEventListener('dblclick', (e) => { const row = e.target.closest('.toc-row'); if (row && row.dataset.id !== '*' && !st.q) renameRow(row); });
    L.querySelector('.hl-new').onclick = () => linkWin(null, curChap());
    L.querySelector('.hl-undo').onclick = undoLib; undoBtn();
    L.querySelector('.hl-imp').onclick = () => importWin();
    L.querySelector('.hl-mgr-btn').onclick = () => manageWin();
    const q = L.querySelector('.lib-search');
    q.value = st.q;
    q.oninput = () => { st.q = q.value.trim(); save('hawkzy-lib-st', st); renderToc(); renderRight(); };
    L.querySelectorAll('.lt').forEach((b) => (b.onclick = () => { st.tab = b.dataset.k; st.chap = '*'; st.q = ''; q.value = ''; save('hawkzy-lib-st', st); renderToc(); renderRight(); }));
    L.querySelector('.ls-sort').onchange = (e) => { st.sort = e.target.value; save('hawkzy-lib-st', st); renderToc(); renderRight(); };
    L.querySelector('.ls-show').onchange = (e) => { st.show = e.target.value; save('hawkzy-lib-st', st); renderToc(); renderRight(); };
    L.querySelector('.toc').addEventListener('click', (e) => {
      if (justDragged || e.target.closest('.toc-ren')) return;
      const row = e.target.closest('.toc-row'); if (!row) return;
      st.chap = row.dataset.id; st.q = ''; q.value = ''; editing = null; save('hawkzy-lib-st', st);
      renderToc(); renderRight();
    });
    R.querySelector('.lib-right').addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('.lib-add')) return linkWin(null, curChap());
      if (t.closest('.sw-fav')) { const { a } = findApp(t.closest('.sw-card').dataset.id); if (a) { a.fav = !a.fav; saveLib(); renderToc(); renderRight(); } return; }
      if (t.closest('.sw-off')) { const { a } = findApp(t.closest('.sw-card').dataset.id); if (a) { a.off = isOff(a) !== true; saveLib(); renderToc(); renderRight(); } return; }
      if (t.closest('.sw-rate i')) { const { a } = findApp(t.closest('.sw-card').dataset.id), n = +t.closest('.sw-rate i').dataset.r; if (a) { a.rate = a.rate === n ? 0 : n; saveLib(); renderToc(); renderRight(); } return; }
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
      if (cardEl && !editing && !justDragged) {
        const { a } = findApp(cardEl.dataset.id);
        if (a) { a.uses = (a.uses || 0) + 1; a.last = Date.now(); saveQuiet(); window.open(a.url, '_blank'); if (st.sort !== 'mine' || st.show !== 'all') { renderToc(); renderRight(); } }      // the app sends https links to your default browser
      }
    });
    // logo pictures: show when loaded, remove if they fail (no inline handlers — CSP)
    R.querySelector('.lib-right').addEventListener('load', (e) => { if (e.target.classList && e.target.classList.contains('fav')) e.target.classList.add('ok'); }, true);
    R.querySelector('.lib-right').addEventListener('error', (e) => { if (e.target.classList && e.target.classList.contains('fav')) e.target.remove(); }, true);
    renderToc(); renderRight();
  }

  // 0.7.17 put bookmarks and app links together in one list. Now they are apart again: the bookmarks that went into
  // an app link then come back, from the list that was kept (twb-hl-before-merge)
  if (localStorage.getItem('hawkzy-lib') && load('twb-hl-merged', 0) !== 2) {
    const old = load('twb-hl-before-merge', null);
    if (Array.isArray(old)) {
      const id = (a) => host(a.url).replace(/^m\./, '') + '|' + String(a.name).trim().toLowerCase();
      const all = lib.flatMap((c) => c.apps), bm = new Set(all.filter((a) => a.kind === 'bm').map((a) => normUrl(a.url)));
      const apps = new Set(all.filter((a) => a.kind === 'app').flatMap((a) => [normUrl(a.url), id(a)]));
      for (const c of old) for (const a of c.apps || []) {
        if (a.kind !== 'bm' || bm.has(normUrl(a.url)) || !(apps.has(normUrl(a.url)) || apps.has(id(a)))) continue;
        let to = lib.find((x) => x.id === c.id) || lib.find((x) => x.name.toLowerCase() === String(c.name).toLowerCase());
        if (!to) { to = { ...c, apps: [] }; lib.push(to); }
        to.apps.push(a); bm.add(normUrl(a.url));
      }
    }
    mergeSame(); saveQuiet(); save('twb-hl-merged', 2);
  }

  window.MenuSeven = { left, right, mount };
})();
