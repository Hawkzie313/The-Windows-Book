/* =========================================================
   THE WINDOWS BOOK — the 3D icons
   One set for the chapters (menu), the Settings tiles and My files: small models of metal, glass, paper and
   plastic, lit and photographed once (scripts/icons3d), so they cost nothing to show. Every icon is a <symbol>
   used by name, so a list of a thousand files draws the same picture once.
   ========================================================= */
(function () {
  // every icon is a photograph of a small 3D model (scripts/icons3d), 256 pixels wide
  const A = new Set('a-debloat a-files a-gpu a-interface a-maintenance a-memory a-performance a-privacy a-registry a-router a-startapps about advanced ai book-shut f-3d f-app f-apps f-aud f-backup f-bin f-camera f-cloud f-code f-code2 f-desktop f-dir f-doc f-documents f-downloads f-drive f-file f-font f-games f-heart f-home f-img f-music f-network f-pc f-pdf f-phone f-pictures f-search f-sheet f-shots f-slide f-start f-usb f-users f-vid f-videos f-windows f-work f-zip gaming gaming-tools handy-links handy-tools hardware keybinds main my-files notifications pc-monitor music rainmeter remote s-apps s-bitlocker s-boot s-bug s-ctxmenu s-deskapp s-devices s-display s-features s-firewall s-gear s-looks s-network s-pagefile s-personal s-power s-privacy s-security s-sound s-startup s-system s-update settings software torrent trophies d-blue d-purple d-teal d-orange d-pink d-green d-red d-sky ds-sys ds-nvme ds-ssd ds-hdd ds-cd ds-net'.split(' '));
  // a folder with a name everybody knows gets its own picture
  const NAMED = [[/^(downloads?|nedlastinger)$/i, 'f-downloads'], [/^(documents?|documentz|dokumenter|my documents)$/i, 'f-documents'], [/^(pictures?|images?|photos?|wallpapers?)$|bilder$/i, 'f-pictures'], [/^(music|musikk|songs|audio|sounds?)$/i, 'f-music'],
    [/^(videos?|movies|films?|clips|dc clips|captures|recordings)$/i, 'f-videos'], [/^(games?|gaming|saved games|steam|steamapps|steamlibrary|epic games|gog games|xboxgames|\.?minecraft)$/i, 'f-games'], [/^(samsung|iphone|phone|mobile|android)\b|galaxy/i, 'f-phone'],
    [/^(dcim|camera( roll)?|kamerarull|\d{3}(canon|media|apple|photo))$/i, 'f-camera'], [/^screen ?shot|^skjermbilder$/i, 'f-shots'], [/^(work|arbeid|jobb|office|projects?)$/i, 'f-work'], [/^(src|source|code|dev|git|github|repos|scripts|node_modules|\.git|\.vscode)$/i, 'f-code'],
    [/^windows(\.old)?$/i, 'f-windows'], [/^(program files( \(x86\))?|programdata|apps?|appdata)$/i, 'f-apps'], [/^(users|brukere|people|family|familie)$/i, 'f-users'], [/^onedrive|^dropbox$|^google drive$|^icloud/i, 'f-cloud'], [/^(backups?|archive|arkiv(et)?)$/i, 'f-backup'],
    [/^(favou?rites?|favoritter)$/i, 'f-heart'], [/^(desktop|skrivebord)$/i, 'f-desktop']];
  const FILE = { pc: 'f-pc', drive: 'f-drive', usb: 'f-usb', network: 'f-network', bin: 'f-bin', desktop: 'f-desktop', downloads: 'f-downloads', documents: 'f-documents', pictures: 'f-pictures', music: 'f-music', videos: 'f-videos', home: 'f-home', start: 'f-start', search: 'f-search', cloud: 'f-cloud',
    img: 'f-img', vid: 'f-vid', aud: 'f-aud', doc: 'f-doc', sheet: 'f-sheet', slide: 'f-slide', code: 'f-code2', zip: 'f-zip', app: 'f-app', font: 'f-font', '3d': 'f-3d', file: 'f-file' };
  // drives: a slab in the colour of its letter, and a sign for what it is (Windows' drive, NVMe, SSD, disk, network, disc)
  const HUES = ['blue', 'purple', 'teal', 'orange', 'pink', 'green', 'red', 'sky'];
  function drive(kind, letter, cls) {
    if (kind === 'usb') return use('f-usb', cls);
    const h = HUES[Math.max(0, String(letter || 'C').toUpperCase().charCodeAt(0) - 67) % HUES.length], s = /^(sys|nvme|ssd|hdd|cd|net)$/.test(kind) ? kind : 'ssd';
    return svg(`<use href="#art-d-${h}"/><use href="#art-ds-${s}"/>`, cls);
  }
  const svg = (inner, cls) => `<svg class="art ${cls || ''}" viewBox="0 0 48 48" aria-hidden="true">${inner}</svg>`;
  const use = (n, cls) => svg(`<use href="#art-${n}"/>`, cls);
  function file(kind, label, cls) {
    if (kind === 'dir') { const m = label && NAMED.find(([re]) => re.test(label)); return use(m ? m[1] : 'f-dir', cls); }
    const t = String(label || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase(), n = t === 'PDF' ? 'f-pdf' : FILE[kind] || 'f-file';
    if (!t || !/^(img|vid|aud|doc|sheet|slide|code|zip|app|font|3d|file)$/.test(kind)) return use(n, cls);
    const w = t.length * 5.4 + 5;   // the file's type on a little tag in the corner
    return svg(`<use href="#art-${n}"/><g class="art-tag"><rect x="3" y="36" width="${w}" height="9.500" rx="2.500" fill="#1b2230"/><text x="${3 + w / 2}" y="43.200" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-size="7.600" font-weight="700" fill="#fff">${t}</text></g>`, cls);
  }
  const key = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.id = 'twb-art'; s.setAttribute('width', 0); s.setAttribute('height', 0); s.setAttribute('aria-hidden', 'true'); s.style.position = 'absolute';
  s.innerHTML = [...A].map((k) => `<symbol id="art-${k}" viewBox="0 0 48 48"><image href="icons3d/${k}.webp" width="48" height="48"/></symbol>`).join('');
  document.body.prepend(s);
  window.TwbArt = Object.freeze({ has: (n) => A.has(key(n)), chapter: (n, cls) => use(key(n), cls), drive, setting: (id, cls) => (A.has('s-' + id) ? use('s-' + id, cls) : ''), file, use, names: [...A] });
})();
