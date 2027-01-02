/* =========================================================
   THE WINDOWS BOOK — Search the book + the Guide
   Search: every chapter, Settings section, Advanced tweak and tool,
   found by name, description or everyday words ("wifi", "antivirus").
   Picking a result turns to that chapter and opens the exact spot.
   Guide: a short tour of each chapter, only when the Guide button is pressed.
   ========================================================= */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const chapter = (name) => (window.HawkzyMenus || []).findIndex((m) => m.name === name);

  // everyday words people type, per spot
  const EXTRA = { looks: 'theme skin pink girly cute frame lace bow taskbar start menu icons folders cursor mouse pointer wallpaper sounds accent colour',
    network: 'wifi wi-fi internet ethernet ip dns lan', security: 'antivirus defender virus malware protection smartscreen',
    firewall: 'ports port open block', display: 'screen monitor resolution hdr refresh rate hz night light',
    sound: 'audio speakers headset microphone mic volume', power: 'battery sleep plan', devices: 'bluetooth mouse keyboard usb printer',
    personal: 'wallpaper theme tray icons taskbar dark mode', startup: 'boot autostart programs start with windows',
    apps: 'uninstall programs remove software', update: 'windows update patch', privacy: 'camera location permissions',
    system: 'cpu gpu ram motherboard specs pc info', boot: 'bios uefi safe mode recovery f8', pagefile: 'page file swap ram',
    features: 'wsl hyper-v sandbox .net', ctxmenu: 'context menu right click', bitlocker: 'encrypt encryption drive'
  };

  function index() {
    const items = [];
    const add = (title, where, words, ch, click) => items.push({ title, where, words: (title + ' ' + where + ' ' + (words || '')).toLowerCase(), ch, click });
    (window.HawkzyMenus || []).forEach((m, i) => add(m.name, 'Chapter ' + (i + 1), m.intro, i, null));
    const main = chapter('Main');
    add('Clock', 'Main', 'time world clock city time zone tokyo new york london utc gmt', main); add('Calendar', 'Main', 'date month', main);
    add('Events', 'Main', 'appointments reminders alarm history past', main); add('Things to do', 'Main', 'todo tasks list history done', main);
    add('Jump to a date', 'Main', 'calendar year month day back in time', main, '.cal-title');
    const set = chapter('Settings');
    (window.HawkzySettingsList || []).forEach((it) => add(it.name, 'Settings', it.desc + ' ' + (EXTRA[it.id] || ''), set, `.set-item[data-id="${it.id}"]`));
    const ht = chapter('Handy Tools');
    [['units', 'Units', 'convert length weight temperature'], ['data', 'Data', 'bytes megabytes gigabytes'], ['cur', 'Currency', 'money exchange rates nok usd eur'],
      ['calc', 'Calculator', 'math'], ['dl', 'Download time', 'speed mbps'],
      ['ocr', 'OCR translator', 'read text from screen translate'], ['clk', 'Autoclicker', 'auto click mouse'], ['snip', 'Screenshots', 'snipping tool screenshot print screen capture area clipboard history keybind']]
      .forEach(([k, t, w]) => add(t, 'Handy Tools', w, ht, `.tool-tab[data-t="${k}"]`));
    const sw = chapter('Software');
    [['rec', 'Recorder', 'record screen video capture'], ['cut', 'Video edit', 'video cutter trim clip edit filters transitions join speed text gif'],
      ['code', 'Coding', 'code editor notepad++ text editor programming syntax highlight find replace html css javascript python rust json'],
      ['photo', 'Photo edit', 'picture image editor photoshop paint filters adjust brightness contrast saturation crop rotate resize'],
      ['pdf', 'Reader', 'pdf reader read fill form print document'], ['word', 'Writy', 'word processor document docx write letter print'],
      ['excel', 'Mathy', 'excel spreadsheet sheet xlsx csv formulas sum table cells'],
      ['rain', 'Rainmeter', 'widgets desktop elements clock weather music meter skins visualskins rmskin gadgets'], ['tor', 'Torrent', 'torrents magnet link download bittorrent qbittorrent utorrent seed seeds peers queue sort tracker .torrent file']]
      .forEach(([k, t, w]) => add(t, 'Software', w, sw, `.soft-tabs .tool-tab[data-t="${k}"]`));
    add('New link', 'Handy Links', 'add link website bookmark url notes platform', chapter('Handy Links'), '.hl-new');
    const mo = chapter('PC Monitor');
    add('HW Checker', 'PC Monitor', 'hardware check test memory ram memtest prime95 furmark occt disk', mo, '.mon-modes [data-mode="hw"]');
    add('Motherboard check', 'PC Monitor', 'mainboard board bios voltage chipset age errors whea hwinfo cpu-z', mo, '.mon-modes [data-mode="hw"]');
    add('Power supply test', 'PC Monitor', 'psu tester 12v rails watt load switches off shuts down', mo, '.mon-modes [data-mode="hw"]');
    add('Stress test', 'PC Monitor', 'cpu gpu load score heat benchmark', mo, '.mon-modes [data-mode="stress"]');
    const gt = chapter('Gaming Tools');
    [['profit', 'Profit split', 'share money players'], ['dice', 'Dice', 'roll random'], ['armoury', 'Armoury', 'weapons armor loadout'],
      ['names', 'Names', 'name generator'], ['dps', 'DPS', 'damage per second'], ['map', 'Map', 'interactive maps pins'], ['wiki', 'Wiki', 'game wikis fandom'], ['mods', 'Mods', 'mod nexus vortex curseforge thunderstore steam workshop modrinth install addon'],
      ['repair', 'Game repair', 'fix crash directx visual c++ .net verify files cache reset dll missing anti-cheat']]
      .forEach(([k, t, w]) => add(t, 'Gaming Tools', w, gt, `.tool-tab[data-t="${k}"]`));
    add('Timer', 'Handy Tools', 'countdown stopwatch alarm lap', chapter('Handy Tools'), '.tool-tab[data-t="timer"]');
    const gm = chapter('Gaming');
    add('Hall of Fame', 'Gaming', 'best games favourite podium rating my own stars wall', gm, '.gm-hoftab');
    add('Wishlist', 'Gaming', 'wish games sale update news price', gm, '.gm-wishtab');
    add('Game stats', 'Gaming', 'kills deaths missions achievements characters k/d star citizen steam wow', gm, '.gm-statstab');
    add('Player profiles (Battlefield 6, Overwatch, Dota, chess …)', 'Gaming', 'battlefield bf6 bf2042 overwatch dota wow runescape osrs chess lichess tetrio albion call of duty warzone stats player name k/d', gm, '.gm-statstab');
    add('Stream from a PC', 'Gaming', 'couch gaming play remote', gm, '.gm-libadd');
    add('Add a game', 'Gaming', 'hours played library', gm, '.gm-add');
    add('Free games', 'Gaming', 'free game giveaway epic steam gog keep forever free to play freestuff', gm, '.gm-freetab');
    add('Game launchers', 'Gaming', 'steam epic games store battle.net blizzard gog galaxy legacy games launcher library favorites installed games game folders scan folder sort right click duplicates trailer screenshots review score genre', gm, '.gm-plats');
    add('Major sales', 'Gaming', 'steam sale summer winter spring autumn black friday epic mega sale gog discount when next sale calendar reminder alarm', gm, '.gm-salestab');
    const mus = chapter('Media'), MU = '[data-md="what:music"]', VL = ['[data-md="what:video"]', '[data-md="video:local"]'], VS = ['[data-md="what:video"]', '[data-md="video:stream"]'];
    add('Music player', 'Media', 'songs mp3 flac winamp aimp player playlist local playlists m3u pls audio folder', mus, MU); add('Open a playlist', 'Media', 'm3u m3u8 pls xspf wpl aimp winamp playlist file import', mus, [MU, '.mu-local [data-do="add"]']);
    add('Spotify', 'Media', 'streaming spotify sign in log in playlists liked songs premium web player', mus, [MU, '.mu-stream']); add('Lyrics', 'Media', 'song text words karaoke lrc', mus, [MU, '.mu-tabs [data-tab="words"]']);
    add('Music video', 'Media', 'youtube clip video toggle song', mus, [MU, '.mu-tabs [data-tab="video"]']); add('Visualisations', 'Media', 'visualizer spectrum bars waves visuals', mus, [MU, '.mu-tabs [data-tab="vis"]']); add('Equaliser', 'Media', 'equalizer eq bass treble crossfade sleep timer volume levelling replaygain sound', mus, [MU, '.mu-tabs [data-tab="sound"]']);
    add('Films and series', 'Media', 'video movies tv shows kodi library netflix local mkv mp4 player watch cinema poster folder subtitles', mus, VL); add('Big screen', 'Media', 'films full screen kodi couch backdrop poster wall', mus, [...VL, '.vd-top [data-do="big"]']);
    add('Film sets', 'Media', 'collection trilogy saga franchise group movies together', mus, [...VL, '.vd-tabs [data-tab="films"]']); add('Sort films and series', 'Media', 'sorting order by year rating added length size not seen', mus, [...VL, '.vd-tabs [data-tab="films"]']);
    add('Play the next episode by itself', 'Media', 'autoplay auto next binge series on off', mus, [...VL, '.vd-tabs [data-tab="shows"]']); add('Video folders', 'Media', 'library rescan clear exclude leave out folders sources covers', mus, [...VL, '.vd-top [data-do="add"]']);
    Object.entries(window.TwbSites ? window.TwbSites.S : {}).forEach(([k, [n]]) => { const some = window.TwbSites.some.ids.includes(k); if (!some || k === 'youtube') add(n, 'Media', `streaming watch films series tv sign in log in ${k}`, mus, [...VS, `.st-tile[data-site="${k}"]`]); if (some) add(n, 'SoMe', `social media some chat messages feed sign in log in ${k}${k === 'x' ? ' twitter' : k === 'facebook' ? ' messenger' : ''}`, chapter('SoMe'), `.st-tile[data-site="${k}"]`); });
    add('Update apps automatically', 'Notifications', 'auto update upgrade winget switch new versions apps programs by itself', chapter('Notifications'), '.nt-tabs [data-t="updates"]');
    add('Remote chat', 'Notifications', 'chat message write send file picture transfer between computers pcs paired group share network lan', chapter('Notifications'), '.nt-tabs [data-t="chat"]');
    add('Torrent settings', 'Software', 'download folder speed limit mbit kbit active torrents upload seeding port forwarding upnp port mapping downloads at the same time magnet links default program', sw, ['.soft-tabs [data-t="tor"]', '.tor-tabs [data-tab="set"]']);
    const hwc = chapter('Hardware');
    add('Drivers', 'Hardware', 'driver update nvidia geforce amd intel chipset windows update realtek audio network bluetooth g hub icue synapse armoury crate', hwc, '.hw-tabs [data-tab="drv"]');
    [['pc', 'My Computers', 'my pc case components parts specs hardware computer laptop server mini add another computer sound card lock'], ['rig', 'My rig', 'desk chair recliner gaming chair keyboard mouse monitor headset speakers webcam setup setups second desk all computers overview refresh rate hz resolution'], ['up', 'Recommended upgrade', 'upgrade budget gaming office coding graphics card processor memory'],
      ['dream', 'Dream build', 'build pc parts list compatible cpu gpu motherboard case power supply']].forEach(([k, t, w]) => add(t, 'Hardware', w, hwc, `.hw-tabs [data-tab="${k}"]`));
    add('Build my own desk', 'Hardware', 'custom desk size l-shaped u-shaped corner wing standing height cm', hwc, '.hw-tabs [data-tab="rig"]');
    const fx = chapter('My files');
    add('My files', 'My files', 'file explorer folders drives files tabs copy move delete rename zip unzip recycle bin search documents downloads desktop pictures', fx);
    add('OneDrive favourites', 'My files', 'onedrive folders hide side bar explorer pin cloud', fx, '[data-odopenwin=fav]');
    add('Sort my photos', 'My files', 'onedrive pictures photos sort year trip people camera screenshots duplicates copies', fx, '[data-odopenwin=sort]');
    add('Phone folder (Samsung Galaxy)', 'My files', 'onedrive phone samsung galaxy camera roll backup sync pictures', fx, '[data-odopenwin=fav]');
    add('Recycle Bin', 'My files', 'deleted files restore put back empty trash', fx);
    add('Network', 'My files', 'network shares nas other pcs', fx);
    add('Properties', 'My files', 'file properties size on disk read only hidden unblock attributes drive label rename drive disk cleanup check disk', fx);
    add('Mount an ISO', 'My files', 'mount iso img vhd vhdx disk image virtual drive eject unmount', fx);
    const adv = chapter('Advanced');
    const T = window.HawkzyTweaks;
    [window.HawkzyCleaner, window.HawkzyStartup, window.HawkzyRouter].forEach((P) => P && P.SECTIONS.forEach(([k, n, d]) => add(n, 'Advanced', d, adv, `.adv-cat[data-c="${k}"]`)));
    if (T) {
      T.CATS.forEach(([k, n, d]) => add(n, 'Advanced', d, adv, `.adv-cat[data-c="${k}"]`));
      T.TWEAKS.forEach((t) => add(t.name, 'Advanced › ' + ((T.CATS.find((c) => c[0] === t.cat) || [])[1] || ''), t.desc, adv, `.adv-cat[data-c="${t.cat}"]`));
    }
    const look = (t, w, tab) => items.push({ title: t, where: 'Book settings', words: (t + ' book settings ' + w).toLowerCase(), book: tab });
    look('Taskbar & Windows button in desktop mode', 'start logo left middle center centre top bottom right side', 'look'); look('Fancy frames', 'frame border edge ornaments decorated outline where desktop mode app window side menu pages boxes', 'look');
    look('The book on another screen, and a second book', 'move drag two books multi monitor multimonitor display desktop mode', 'look'); look('Taskbars on your other displays', 'multi monitor second screen multimonitor display desktop mode', 'look'); look('Double-click the book’s name', 'taskbar shortcut desktop mode title text', 'look');
    look('Themes & colours', 'theme colour color dark light cyberpunk synthwave', 'look'); look('Fonts', 'font text style', 'look');
    look('UI Scale & Text Scale', 'size bigger smaller zoom', 'look'); look('Notification sound', 'chime volume', 'look');
    look('Profiles', 'profile picture user', 'profiles'); look('Backup & restore', 'export import move new pc', 'backup');
    look('Start with Windows', 'background tray startup update notification', 'start');
    return items;
  }

  // the list is made once for a round of typing, not again for every letter
  let kept = null, keptAt = 0;
  const list = () => { const n = Date.now(); if (!kept || n - keptAt > 15000) kept = index(); keptAt = n; return kept; };
  /** from: a list made earlier (the search window of desktop mode has its own copy) */
  function find(q, from) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return (from || list()).map((it) => {
      let score = 0;
      for (const w of words) {
        if (!it.words.includes(w)) return null;
        if (it.title.toLowerCase().startsWith(w)) score += 5; else if (it.title.toLowerCase().includes(w)) score += 3; else score += 1;
      }
      return { it, score };
    }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 12).map((x) => x.it);
  }

  /** turn to the chapter, then open the spot when it is there */
  function open(it) {
    if (it.book) { window.HawkzyApp && window.HawkzyApp.open(it.book); return; }
    const here = (window.HawkzyMenus || [])[it.ch] && document.querySelector('.chap-title') && [...document.querySelectorAll('.chap-title')].some((h) => h.textContent.trim() === window.HawkzyMenus[it.ch].name);
    if (window.HawkzyGo) window.HawkzyGo(it.ch);
    if (!it.click) return;
    const steps = [].concat(it.click);
    // wait until the page has turned and is live (during the turn a picture of it is shown)
    const t0 = Date.now() + (here ? 0 : 1100);
    const tick = () => {
      const el = document.querySelector(steps[0]);
      if (el) { el.click(); el.scrollIntoView && el.scrollIntoView({ block: 'nearest' }); steps.shift(); if (steps.length) setTimeout(tick, 120); return; }
      if (Date.now() - t0 < 4000) setTimeout(tick, 120);
    };
    setTimeout(tick, here ? 0 : 1100);
  }

  /** the search box on the Main page */
  function mountSearch(box) {
    const inp = box.querySelector('.bs-in'), out = box.querySelector('.bs-out');
    let hits = [], pos = 0;
    const draw = () => {
      const q = inp.value.trim();
      hits = q ? find(q) : [];
      pos = 0;
      out.hidden = !q;
      out.innerHTML = hits.length ? hits.map((h, i) => `<li class="bs-hit ${i === pos ? 'on' : ''}" data-i="${i}"><span class="txt">${esc(h.title)}</span><span class="badge">${esc(h.where)}</span></li>`).join('')
        : `<li class="empty">Nothing found for “${esc(q)}”</li>`;
    };
    const mark = () => out.querySelectorAll('.bs-hit').forEach((li, i) => li.classList.toggle('on', i === pos));
    inp.addEventListener('input', draw);
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && hits.length) { pos = (pos + 1) % hits.length; mark(); e.preventDefault(); }
      else if (e.key === 'ArrowUp' && hits.length) { pos = (pos - 1 + hits.length) % hits.length; mark(); e.preventDefault(); }
      else if (e.key === 'Enter' && hits[pos]) { e.preventDefault(); open(hits[pos]); }
      else if (e.key === 'Escape') { inp.value = ''; draw(); }
    });
    out.addEventListener('click', (e) => { const li = e.target.closest('.bs-hit'); if (li) open(hits[+li.dataset.i]); });
  }

  /* ---------- the Guide ---------- */
  const GUIDE = [
    ['Main', 'Your home page: clocks, a calendar, events and things to do.', ['Click a day in the calendar to see its events; add one at the bottom of Events.', 'Use Search the book to jump straight to any setting, tool or tweak.', 'Drag the line between two boxes to make one bigger.']],
    ['Settings', 'The Windows settings people actually use, in one place — and they really change your PC.', ['Pick a section on the left; the right page shows its switches.', 'Anything marked admin asks Windows for permission first.', 'Windows Security has one switch that turns all protection on or off.']],
    ['PC Monitor', 'Live temperatures, usage, memory and drives.', ['Watch temperatures while gaming to spot overheating.', 'Drive health warns you before a disk fails.']],
    ['Handy Tools', 'Everyday helpers: units, currency, calculator, data, downloads, OCR and clocks.', ['Tabs at the top switch tools.', 'Right-click a currency to pin it to the top.']],
    ['Gaming Tools', 'Profit split, dice, armoury, names, DPS, maps, mods and game repair for your gaming sessions.', ['Profit split shares a reward fairly after costs.', 'Mods: pick a game, browse its mods and press Install; Installed mods turns them on and off.', 'Game repair: Fix everything missing puts in DirectX, Visual C++ and .NET; pick a game to check its files.']],
    ['Gaming', 'Your games, hours played and each game’s own stats.', ['Add a game with the + box; the book counts its hours while it runs.', 'The Achievements tab keeps every achievement of every game: what is left, which is easiest and how rare each one is.', 'The Game stats tab shows kills, missions, achievements and more that the game keeps — checked again each time you close the game.', 'Hours found in a game’s own files count as playtime from before the book.']],
    ['Software', 'The book’s own programs: recorder, video edit, coding, photo edit, reader, Writy, Mathy, Torrent and Rainmeter.', ['Torrent: paste a magnet link or drop a .torrent file on the book, choose the files and press Download. The numbers are the queue.', 'Rainmeter: choose an element and a look, then press Put it on my desktop. In desktop mode it lies behind the open book and shows when you put the book away.', 'Rainmeter packs: get one from VisualSkins or open a .rmskin file, then switch on only the parts you want.', 'The recorder and video editor work together: record, then trim.', 'Screenshots: pick a keybind for it on the Keybinds page (Set keybind takes you there).', '⤢ Full page spreads Coding, Photo edit, PDF, Word and Excel over both pages.']],
    ['Handy Links', 'Links to the official sites of software — and your own links.', ['+ New link adds your own: name, platform, link and notes.', 'Every built-in link goes to the maker’s own page.']],
    ['Hardware', 'Your computers, upgrades and dream builds.', ['My Computers: this PC and up to nine more, each with its parts, what it is for and its brand and model.', 'This PC: choose your case, cooler, power supply and fans in the list — the 3D view uses their real sizes. Point at a part for its specs.', 'Add a part (sound card, an extra drive…) and press Lock PC when the list is right.', 'My rig: up to three setups, each with its desk, screens, gear and the computers that stand there. Press Computers to see them all.', 'Recommended upgrade: pick what the PC is for and a budget — the main parts inside the PC come first.', 'Dream build: every part from an online database that updates itself once a month; the book checks that the parts fit together.']],
    ['Advanced', 'Debloat, optimise and clean Windows.', ['Make a restore point first — the button is at the top.', 'Each tweak says how safe it is and what it changes; most can be turned back off.', 'Startup apps shows what slows down your PC’s start.']],
    ['My files', 'Your folders and drives, the book’s own way.', ['Ctrl+T opens a tab; middle-click a folder to open it in a new one.', 'Click the address bar to type a path; type in Search to look inside the folder you are in.', 'Right-click for everything else: open with, ZIP, pin to Quick access, properties, a terminal here; double-click an ISO to mount it.', 'Delete goes to the Recycle Bin; Shift+Delete deletes for good (it asks first).']],
    ['Remote', 'Control another PC, or play your games from the couch.', ['Pair two PCs once with a code; after that they find each other.', 'Paired PCs can also write and send files: Notifications › Remote chat.']],
    ['Media', 'Your own music and films, each with a player of its own, and the streaming sites.', ['Music and Video are the two halves; the switch is at the top of the left page.', 'Video › Local: add the folders with your films. A cover opens its story, seasons and episodes, and the round button in its corner plays it. The small square button puts the library over the whole book.', 'The folder button adds folders, leaves some out, groups film sets and rescans or clears the library.', 'Video › Streaming: pick a service and sign in there with your own account.', 'Local: open a playlist (M3U, PLS, XSPF, WPL, AIMP), add a folder or drop songs on the book. Taking a song off a playlist never deletes the file.', 'Streaming: sign in to Spotify’s own player, or connect it once with a Client ID to see your playlists in the book’s own look (Premium).', 'Double-click a song to play it; drag it to move it; right-click for more.', 'The music plays on when you go to another chapter. Your keyboard’s media keys work too.', 'The ▣ button swaps the song for its music video and back.']],
    ['SoMe', 'Facebook, Instagram, X, TikTok, YouTube, Snapchat and Discord in the book.', ['Pick one and sign in on its own page. Each keeps its sign-in apart from the others.', 'Keep it open when I leave: messages keep coming while you read another chapter, and the number shows in the side menu.']],
    ['AI', 'ChatGPT, Copilot, Claude, Gemini and Grok side by side — plus your own local AI.', ['Sign in once per service; the book remembers it.', 'Signed in on Claude, ChatGPT, Grok, Perplexity or Gemini, the meter shows your own account’s limits. For Gemini: click the meter, then Read mine from Gemini.', 'Add your local AI (Open WebUI, LM Studio, Jan, ComfyUI…): its address on this PC or your home network, and/or its program.']],
    ['Keybinds', 'Every shortcut on your PC — what is taken and what is free.', ['Search a key to see which program uses it.']],
    ['Notifications', 'Messages, updates that install themselves, patch notes, and a chat between your own PCs.', ['Updates: turn on the switch of an app and the book keeps it up to date by itself.', 'The number in the side menu counts Messages only. Choose there what may tell you something; updates and patch notes come through it with a link.', 'Remote chat: press New chat, choose the paired PCs and confirm. Then write, paste a picture or drop files; the other PC presses Download to get them.', 'A soft chime plays for new items; turn it off in the book’s settings.']],
    ['About', 'The app, updates and support.', ['New versions arrive by themselves; About shows when one is ready.']],
  ];
  function guide() {
    const el = document.createElement('div');
    el.className = 'twb-ask bs-guide';
    el.innerHTML = `<div class="twb-ask-card bs-guide-card" role="dialog" aria-modal="true" aria-label="Guide">
      <div class="bs-guide-head"><div><span class="chap-num">The Windows Book</span><h3>Guide</h3></div><button class="wc bs-guide-x" title="Close (Esc)"><svg viewBox="0 0 12 12"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg></button></div>
      <div class="bs-guide-intro">
        <p><b>How the book works.</b> The chapters are on the left: click one and the book turns to it. The left page usually has the choices, the right page shows what you picked. Everything here changes your real PC, not only the app.</p>
        <ul><li>The ⚙ gear at the foot of the menu holds the book’s own settings: themes, fonts, size, profiles and backup.</li>
        <li>Your profile picture switches between profiles — each has its own look.</li>
        <li>Lost? Type in <b>Search the book</b> on the Main page.</li></ul>
      </div>
      <div class="bs-guide-list">${GUIDE.map(([n, what, tips]) => `
        <section class="bs-guide-ch"><button class="bs-guide-go" data-ch="${esc(n)}"><b>${esc(n)}</b><span>Open ›</span></button>
          <p>${esc(what)}</p><ul>${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>`).join('')}</div>
    </div>`;
    const close = () => { document.removeEventListener('keydown', key, true); el.remove(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } };
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('.bs-guide-x')) return close();
      const go = e.target.closest('.bs-guide-go'); if (go) { close(); const i = chapter(go.dataset.ch); if (i >= 0 && window.HawkzyGo) window.HawkzyGo(i); }
    });
    document.addEventListener('keydown', key, true);
    document.body.appendChild(el);
    el.querySelector('.bs-guide-x').focus();
  }

  window.HawkzyBookSearch = Object.freeze({ find, index, open, mountSearch, guide });
})();
