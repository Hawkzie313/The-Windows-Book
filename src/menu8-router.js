/* =========================================================
   CHAPTER VIII — Advanced: Router & devices
   (engine: router.rs in the app core)
   Left page bar: the router · Scan network · Router page
   Right page:    Devices · Port forwarding · Router page (inside the book)
   ========================================================= */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const SECTIONS = [['router', 'Router & devices', 'Who is on your network, port forwarding and your router’s own page.']];

  /* ---------- the app's engine, or a harmless preview ---------- */
  const demo = (() => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const dev = (ip, mac, auto, maker, kind, ms, extra = {}) => ({ ip, mac, key: mac, name: '', auto, maker, model: '', kind, ms, private: false, new: false, me: false, router: false, ...extra });
    const devices = [dev('192.168.1.1', 'A4:91:B1:00:00:01', 'router', 'Zyxel', 'router', 1, { router: true }), dev('192.168.1.20', 'E8:9C:25:00:00:02', 'MY-PC', 'ASUSTek', 'this', null, { me: true }),
      dev('192.168.1.31', 'C6:B7:B8:00:00:03', 'Galaxy S24', '', 'phone', 12, { private: true }), dev('192.168.1.40', '00:D9:D1:00:00:04', 'PS5', 'Sony Interactive Entertainment', 'console', 3),
      dev('192.168.1.52', '7C:F6:66:00:00:05', '', 'Tuya Smart', 'smart', 40, { new: true }), dev('192.168.1.60', 'F4:F5:D8:00:00:06', 'Living room TV', 'Google', 'tv', 6)];
    const maps = [{ ext: 25565, proto: 'TCP', int: 25565, to: '192.168.1.20', on: true, desc: 'Minecraft (The Windows Book)', lease: 0 }];
    return {
      demo: true,
      info: async () => { await wait(300); return { band: 'wired', gw: '192.168.1.1', ip: '192.168.1.20', prefix: 24, adapter: 'Ethernet', net: 'Home', upnp: true, name: 'Home Router', maker: 'Zyxel', model: 'VMG8825', ext: '84.212.10.5', cgnat: false, page: 'http://192.168.1.1/', hasLogin: false }; },
      devices: async () => { await wait(900); return { devices, net: 'Home', subnet: '192.168.1.20/24' }; },
      maps: async () => ({ maps }),
      add: async (p) => { await wait(400); maps.push({ ext: parseInt(p.ports, 10), proto: p.proto === 'Both' ? 'TCP' : p.proto, int: parseInt(p.ports, 10), to: p.to, on: true, desc: (p.name || 'The Windows Book') + ' (The Windows Book)', lease: 0 }); return { ok: true }; },
      del: async (ext, proto) => { const i = maps.findIndex((m) => m.ext === ext && m.proto === proto); if (i >= 0) maps.splice(i, 1); return { ok: true }; },
      rename: async () => true, login: async (u, p) => !!(u || p), browser: async () => true,
      view: async () => ({}), move: async () => {}, hide: async () => {}
    };
  })();
  const api = () => (window.hawkzy && window.hawkzy.router) || demo;

  const S = { info: null, infoErr: '', loading: false, devices: null, scanned: 0, scanning: false, scanErr: '', maps: null, mapsErr: '', tab: load('twb-rt-tab', 'devices'),
    msg: '', bad: false, renaming: '', armed: '', busy: '', login: false, form: { name: '', ports: '', proto: 'TCP', to: '', inner: '', range: false, from: '', till: '', manual: '' },
    bands: load('twb-rt-bands', {}), bandF: load('twb-rt-bandf', 'all'), upnpAsk: false, fwAsk: null };
  // Wi-Fi band of a device: this PC is read from Windows, the router is "router", others are what you set (routers don't tell other programs)
  const BANDS = [['2.4', '2.4 GHz'], ['5', '5 GHz'], ['6', '6 GHz'], ['wired', 'Wired'], ['', 'Not set']];
  const bandOf = (d) => d.router ? 'router' : d.me && S.info && S.info.band ? S.info.band : (S.bands[d.key] || '');
  let rerender = () => {};
  const say = (m, isBad) => { S.msg = m || ''; S.bad = !!isBad; rerender(); };

  async function loadInfo() {
    if (S.loading) return;
    S.loading = true; S.infoErr = ''; rerender();
    try { S.info = await api().info(); } catch (e) { S.infoErr = String(e.message || e); }
    S.loading = false; rerender();
    if (S.info && S.info.upnp) loadMaps();
    if (S.info && !S.devices) scan();
  }
  async function scan() {
    if (S.scanning) return;
    S.scanning = true; S.scanErr = ''; rerender();
    try { const r = await api().devices(); S.devices = r.devices || []; S.net = r; S.scanned = Date.now(); } catch (e) { S.scanErr = String(e.message || e); }
    S.scanning = false; rerender();
  }
  async function loadMaps() {
    try { S.maps = (await api().maps()).maps || []; S.mapsErr = ''; } catch (e) { S.mapsErr = String(e.message || e); S.maps = null; }
    rerender();
  }

  /* ---------- drawing ---------- */
  const ICON = { router: '⌂', this: '◆', computer: '▣', phone: '▯', tablet: '▭', tv: '▢', console: '◎', printer: '⎙', speaker: '♫', nas: '▤', camera: '◉', smart: '✦', network: '⌁', device: '•' };
  const KIND = { router: 'Router', this: 'This PC', computer: 'Computer', phone: 'Phone', tablet: 'Tablet', tv: 'TV / streaming', console: 'Game console', printer: 'Printer', speaker: 'Speaker', nas: 'Network storage', camera: 'Camera', smart: 'Smart home', network: 'Network gear', device: 'Device' };
  const nameOf = (d) => d.name || d.auto || (d.router ? 'Router' : d.me ? 'This PC' : d.maker ? `${d.maker} device` : 'Unknown device');
  const edLine = '<div class="adv-ed">No admin needed</div>';

  function devicesHtml() {
    if (S.scanErr) return `<div class="adv-note bad">${esc(S.scanErr)}</div>`;
    if (!S.devices) return `<div class="adv-note">${S.scanning ? 'Looking for devices on your network… (about 10 seconds)' : 'Press <b>Scan network</b>.'}</div>`;
    const t = new Date(S.scanned);
    const cnt = (b) => S.devices.filter((d) => !d.router && bandOf(d) === b).length;
    const order = { '6': 0, '5': 1, '2.4': 2, wired: 3, '': 4 };
    const list = S.devices.filter((d) => S.bandF === 'all' || d.router || bandOf(d) === S.bandF)
      .slice().sort((a, b) => (a.router ? -1 : b.router ? 1 : (order[bandOf(a)] ?? 5) - (order[bandOf(b)] ?? 5)));
    const chips = `<div class="rt-bands"><button class="rt-bf ${S.bandF === 'all' ? 'on' : ''}" data-b="all">All <b>${S.devices.length}</b></button>${BANDS.map(([k, n]) => `<button class="rt-bf b-${k ? k.replace('.', '') : 'none'} ${S.bandF === k ? 'on' : ''}" data-b="${k}">${n} <b>${cnt(k)}</b></button>`).join('')}</div>`;
    return `${chips}<div class="rt-sum">${esc(S.net.net || 'Network')} · ${esc(S.net.subnet || '')} · <b>${S.devices.length}</b> devices · scanned ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}${S.scanning ? ' · scanning…' : ''}</div>
      <div class="rt-list">${list.map((d) => `
        <div class="rt-dev k-${esc(d.kind)}" data-key="${esc(d.key)}">
          <span class="rt-ico" title="${esc(KIND[d.kind] || 'Device')}">${ICON[d.kind] || '•'}</span>
          <div class="rt-main">
            ${S.renaming === d.key
              ? `<span class="rt-ren"><input class="rt-ren-in" value="${esc(d.name || d.auto || '')}" maxlength="40" placeholder="${esc(d.auto || 'Name')}" spellcheck="false"><button class="chip rt-ren-ok">Save</button></span>`
              : `<b>${esc(nameOf(d))}</b>${d.router ? '<span class="tw-b rec">Router</span>' : ''}${d.me ? '<span class="tw-b rec">This PC</span>' : ''}${d.new ? '<span class="tw-b risk-moderate" title="First seen in this scan">New</span>' : ''}${d.private ? '<span class="tw-b" title="This device uses a made-up (private) Wi-Fi address — usual for phones, tablets and new laptops">Private address</span>' : ''}<button class="rt-pen" title="Give it a name">✎</button>`}
            <small>${esc([KIND[d.kind], d.maker, d.model && d.model !== d.maker ? d.model : '', d.name && d.auto && d.name !== d.auto ? `called “${d.auto}” on the network` : ''].filter(Boolean).join(' · '))}</small>
          </div>
          ${d.router ? '' : d.me && S.info && S.info.band ? `<span class="rt-band b-${esc(S.info.band.replace('.', ''))}" title="Read from Windows">${esc((BANDS.find((x) => x[0] === S.info.band) || [, S.info.band])[1])}</span>`
            : `<select class="rt-band rt-bsel b-${(S.bands[d.key] || 'none').replace('.', '')}" title="Which band is it on? Your router’s page or the device’s Wi-Fi settings show it">${BANDS.map(([k, n]) => `<option value="${k}" ${(S.bands[d.key] || '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`}
          <div class="rt-addr"><b>${esc(d.ip)}</b><small>${esc(d.mac || '')}</small>${d.ms != null ? `<small>${d.ms} ms</small>` : ''}</div>
        </div>`).join('')}</div>
      <p class="ws-note">Bands: this PC’s band is read from Windows; routers don’t tell other programs which band a device uses, so pick it once per device (your router page lists it) and the list sorts by 6 → 5 → 2.4 GHz → wired. Devices that are asleep or block network checks may be missing — scan again later. Names come from your router, the devices themselves and their makers; ✎ gives one your own name.</p>`;
  }

  function portsHtml() {
    const i = S.info;
    if (!i) return '';
    const me = i.ip;
    const devs = (S.devices || []).filter((d) => !d.router);
    const cg = i.cgnat ? `<div class="adv-note bad">Your internet provider shares one public address between customers (CGNAT: ${esc(i.ext)}). Forwarded ports can’t be reached from the internet — ask your provider for a public IP address.</div>` : '';
    if (!i.upnp) {
      return `${cg}<div class="rt-card">
        <b>Your router doesn’t let programs set up port forwarding</b>
        <p>UPnP is turned off or not supported on ${esc(i.name || i.maker || 'your router')}. You can either turn on <b>UPnP</b> on the router page, or add the forward there yourself:</p>
        <div class="ws-infos"><span>Forward to</span><b>${esc(me)} (this PC)</b><span>Look for</span><b>Port forwarding, Virtual server, NAT or Applications &amp; Gaming</b><span>Router page</span><b>${esc(i.page)}</b></div>
        <div class="rt-btns"><button class="gold-btn rt-tab" data-t="page">Open router page</button><button class="chip rt-web">In browser</button></div>
      </div>
      <p class="ws-note">Programs on this PC also need an opening in Windows Firewall: Settings → Firewall → Open a port.</p>`;
    }
    const maps = S.maps;
    const nameFor = (ip) => { const d = (S.devices || []).find((x) => x.ip === ip); return d ? nameOf(d) : ip; };
    return `${cg}
      <div class="rt-sum">UPnP is on · public address <b>${esc(i.ext || 'unknown')}</b></div>
      ${S.mapsErr ? `<div class="adv-note bad">${esc(S.mapsErr)}</div>` : !maps ? '<div class="adv-note">Reading port forwards…</div>'
        : !maps.length ? '<div class="adv-note">No ports are forwarded yet.</div>'
          : `<div class="rt-list">${maps.map((m) => {
            const id = `${m.ext}/${m.proto}`;
            return `<div class="rt-map" data-ext="${m.ext}" data-proto="${esc(m.proto)}">
              <div class="rt-main"><b>${esc(m.desc || 'Port forward')}</b><small>${m.proto} ${m.ext}${m.int !== m.ext ? ` → ${m.int}` : ''} · to ${esc(nameFor(m.to))} (${esc(m.to)})${m.lease ? ' · temporary' : ''}${m.on ? '' : ' · off'}</small></div>
              <button class="${S.armed === id ? 'gold-btn ws-danger' : 'chip'} rt-del">${S.busy === id ? '…' : S.armed === id ? 'Click again to remove' : 'Remove'}</button></div>`;
          }).join('')}</div>`}
      <div class="rt-btns"><button class="gold-btn rt-tab" data-t="new">＋ New port forwarding</button></div>
      <p class="ws-note">Forwarded ports let people on the internet reach that device — only open what a game or server tells you to. On this PC, Windows Firewall needs the same port open (Settings → Firewall).</p>`;
  }

  function newHtml() {
    const i = S.info;
    if (!i) return '';
    const me = i.ip, f = S.form;
    const devs = (S.devices || []).filter((d) => !d.router && d.ip !== me);
    const upnpOff = !i.upnp;
    const toIp = f.to === 'manual' ? f.manual.trim() : (f.to || me);
    const isMe = toIp === me;
    return `${upnpOff ? `<div class="rt-prompt">
        <b>⚠ UPnP is off on ${esc(i.name || i.maker || 'your router')}</b>
        <p>Programs can only add port forwards when UPnP is on. Turn on <b>UPnP</b> on the router page (often under Advanced, NAT or Network), then press <b>Check again</b>. Or add the forward on the router page yourself with the values below.</p>
        <div class="rt-btns"><button class="gold-btn rt-tab" data-t="page">Open router page</button><button class="chip rt-retry">Check again</button></div>
      </div>` : ''}
      <div class="rt-new">
        <label class="rt-nf"><small>Name</small><input class="rt-f" data-f="name" maxlength="40" placeholder="Minecraft server" value="${esc(f.name)}" spellcheck="false"></label>
        <label class="rt-nf"><small>Device</small><select class="rt-f" data-f="to">
          <option value="${esc(me)}" ${!f.to || f.to === me ? 'selected' : ''}>This PC · ${esc(me)}</option>
          ${devs.map((d) => `<option value="${esc(d.ip)}" ${f.to === d.ip ? 'selected' : ''}>${esc(nameOf(d))} · ${esc(d.ip)}</option>`).join('')}
          <option value="manual" ${f.to === 'manual' ? 'selected' : ''}>Type an IP address…</option></select></label>
        ${f.to === 'manual' ? `<label class="rt-nf"><small>IP address</small><input class="rt-f" data-f="manual" maxlength="15" placeholder="192.168.1.50" value="${esc(f.manual)}" spellcheck="false"></label>` : ''}
        <div class="rt-nf"><small>Ports</small>
          <div class="rt-pmode"><label class="rt-tick"><input type="checkbox" class="rt-f rt-range" data-f="range" ${f.range ? 'checked' : ''}><span></span>Range</label>
          ${f.range ? `<input class="rt-f rt-pn" data-f="from" maxlength="5" placeholder="from" value="${esc(f.from)}"><span class="rt-dash">–</span><input class="rt-f rt-pn" data-f="till" maxlength="5" placeholder="to" value="${esc(f.till)}">`
            : `<input class="rt-f" data-f="ports" maxlength="80" placeholder="25565 or 80, 443, 3074" value="${esc(f.ports)}" spellcheck="false">`}</div></div>
        <label class="rt-nf"><small>Protocol</small><select class="rt-f" data-f="proto">${[['TCP', 'TCP'], ['UDP', 'UDP'], ['Both', 'TCP / UDP']].map(([v, n]) => `<option value="${v}" ${f.proto === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        ${!f.range ? `<label class="rt-nf"><small>Inside port (optional)</small><input class="rt-f" data-f="inner" maxlength="5" placeholder="same" value="${esc(f.inner)}" spellcheck="false"></label>` : ''}
        <div class="rt-nsum">${esc(f.proto === 'Both' ? 'TCP + UDP' : f.proto)} ${esc(f.range ? `${f.from || '?'}–${f.till || '?'}` : f.ports || '…')} → ${esc(isMe ? 'this PC' : toIp || '?')}</div>
        <button class="gold-btn rt-add" ${S.busy === 'add' ? 'disabled' : ''}>${S.busy === 'add' ? 'Adding…' : upnpOff ? 'Check UPnP and forward' : 'Forward'}</button>
      </div>
      ${S.fwAsk ? `<div class="rt-prompt ok">
        <b>Open the same ports in Windows Firewall?</b>
        <p>${esc(S.fwAsk.label)} is forwarded to this PC. Windows Firewall blocks it until a rule lets it in. This adds an inbound rule (private and public networks) named “${esc(S.fwAsk.name)}”.</p>
        <div class="rt-btns"><button class="gold-btn rt-fwyes">Yes, add the firewall rule</button><button class="chip rt-fwno">No thanks</button></div>
      </div>` : ''}
      <p class="ws-note">Only open what a game or server tells you to: anyone on the internet can reach a forwarded port.</p>`;
  }

  function pageHtml() {
    const i = S.info || {};
    return `<div class="ai-bar rt-bar">
        <button class="chip rt-go" data-go="back" title="Back">←</button>
        <button class="chip rt-go" data-go="reload" title="Reload">⟳</button>
        <button class="chip rt-go" data-go="home" title="Router start page">⌂</button>
        <span class="rt-login">${i.hasLogin ? `Saved login${i.login ? `: <b>${esc(i.login)}</b>` : ''} ✓` : 'No login saved'}</span>
        <button class="chip rt-login-edit">${i.hasLogin ? 'Change' : 'Save login'}</button>
        ${i.hasLogin ? '<button class="chip rt-go" data-go="fill" title="Fill the saved login into the page">Fill in</button>' : ''}
        <button class="chip rt-web">In browser</button>
      </div>
      ${S.login ? `<div class="ws-fields rt-loginf">
        <label><small>Router user name</small><input class="rt-lu" maxlength="80" autocomplete="off" spellcheck="false" value="${esc(i.login || '')}" placeholder="often admin"></label>
        <label><small>Router password</small><input class="rt-lp" type="password" maxlength="200" autocomplete="new-password" placeholder="${i.hasLogin ? 'unchanged if empty' : ''}"></label>
        <button class="gold-btn rt-lsave">Save</button>${i.hasLogin ? '<button class="chip rt-lforget">Forget</button>' : ''}<button class="chip rt-lcancel">Cancel</button>
        <small class="rt-lnote">Kept encrypted for your Windows account on this PC only, and filled in on the router’s sign-in page. Often printed on a sticker under the router.</small>
      </div>` : ''}
      <div class="ai-view rt-view"><div class="ai-wait">${api().demo ? '<b>Your router’s page</b> shows here in the app.<small>(This is the browser preview.)</small>' : `Opening <b>${esc(i.page || 'the router')}</b>…<small>If nothing shows, press ⟳ or “In browser”.</small>`}</div></div>`;
  }

  function renderRight(box) {
    if (!S.info && !S.loading && !S.infoErr) loadInfo();
    const scroll = box.querySelector('.rt-body') ? box.querySelector('.rt-body').scrollTop : 0;
    const tabs = [['devices', `Devices${S.devices ? ` (${S.devices.length})` : ''}`], ['ports', 'Port forwarding'], ['new', '＋ New port forwarding'], ['page', 'Router page']];
    box.innerHTML = `<div class="lib-head"><span class="chap-num">Network</span><h2 class="chap-title small">Router &amp; devices</h2><div class="adv-sub">${esc(SECTIONS[0][2])}</div>${edLine}</div>
      ${api().demo ? '<div class="adv-note">Preview — made-up devices.</div>' : ''}
      ${S.infoErr ? `<div class="adv-note bad">${esc(S.infoErr)} <button class="chip rt-retry">Try again</button></div>` : ''}
      <div class="rt-tabs">${tabs.map(([k, n]) => `<button class="rt-tab ${S.tab === k ? 'on' : ''}" data-t="${k}">${esc(n)}</button>`).join('')}</div>
      ${S.msg ? `<div class="ws-msg ${S.bad ? 'bad' : 'ok'}">${S.bad ? '✕' : '✓'} ${esc(S.msg)}</div>` : ''}
      ${S.tab === 'page' ? pageHtml() : `<section class="pane grow"><div class="pane-body rt-body">${!S.info && !S.infoErr ? '<div class="adv-note">Finding your router…</div>' : S.tab === 'ports' ? portsHtml() : S.tab === 'new' ? newHtml() : devicesHtml()}</div></section>`}`;
    const b = box.querySelector('.rt-body'); if (b) b.scrollTop = scroll;
    const ri = box.querySelector('.rt-ren-in'); if (ri) { ri.focus(); ri.select(); }
    ensureSync();
  }
  function renderBar(pend, go, quick) {
    const i = S.info;
    pend.innerHTML = S.loading ? '<b>Finding your router…</b><small>A few seconds</small>'
      : i ? `<b>${esc(i.name || [i.maker, i.model].filter(Boolean).join(' ') || 'Your router')}</b><small>${esc(i.gw)}${i.maker && i.name ? ' · ' + esc(i.maker) : ''} · UPnP ${i.upnp ? 'on' : 'off'}</small>`
        : `<b>No router found</b><small>${esc(S.infoErr || '')}</small>`;
    go.innerHTML = `<button class="gold-btn rt-scan" ${S.scanning ? 'disabled' : ''}>${S.scanning ? 'Scanning…' : 'Scan network'}</button>`;
    quick.innerHTML = '<button class="chip rt-tab" data-t="page">Router page</button><button class="chip rt-web">Open in browser</button><button class="chip rt-retry">Refresh</button>';
  }

  /* ---------- the router page over the right page ---------- */
  let shown = null, wantGo = null, syncing = false;
  function spot() {
    const box = document.querySelector('.rt-view');
    if (!box || !box.isConnected || document.hidden) return null;
    const r = box.getBoundingClientRect();
    if (r.width < 60 || r.height < 60) return null;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!hit || !box.contains(hit)) return null;
    const k = window.devicePixelRatio || 1;
    return { x: (r.left + 1) * k, y: (r.top + 1) * k, w: (r.width - 2) * k, h: (r.height - 2) * k };
  }
  async function sync() {
    if (syncing || api().demo) return;
    const p = spot();
    syncing = true;
    try {
      if (!p) { if (shown) { shown = null; await api().hide(); } }
      else if (!shown || wantGo) { const g = wantGo; wantGo = null; await api().view(p, g); shown = p; }
      else if (Math.abs(shown.x - p.x) + Math.abs(shown.y - p.y) + Math.abs(shown.w - p.w) + Math.abs(shown.h - p.h) > 1) { await api().move(p); shown = p; }
    } catch (e) { shown = null; say(e.message || String(e), true); }
    syncing = false;
  }
  const hideNow = () => { if (shown) { shown = null; api().hide().catch(() => {}); } };
  function ensureSync() {
    if (window.__twbRtSync) return;
    // follows the router page while it is on screen; stops when you leave the page
    window.__twbRtSync = setInterval(() => {
      if (!document.querySelector('.rt-view')) { clearInterval(window.__twbRtSync); window.__twbRtSync = null; hideNow(); return; }
      sync();
    }, 250);
    if (!window.__twbRtClick) { window.__twbRtClick = true; document.addEventListener('click', (e) => { if (e.target.closest('#menu, .close-book, .sb-close')) hideNow(); }, true); }
  }

  /* ---------- clicks ---------- */
  function setTab(t) { S.tab = t; save('twb-rt-tab', t); S.msg = ''; if (t === 'ports' && S.info && S.info.upnp && !S.maps) loadMaps(); rerender(); }
  async function onClick(e) {
    const t = e.target;
    const tab = t.closest('.rt-tab'); if (tab) return setTab(tab.dataset.t);
    if (t.closest('.rt-scan')) return scan();
    if (t.closest('.rt-retry')) { S.info = null; S.infoErr = ''; return loadInfo(); }
    if (t.closest('.rt-web')) { try { await api().browser(); } catch (err) { say(err.message || String(err), true); } return; }
    const go = t.closest('.rt-go'); if (go) { wantGo = go.dataset.go; return sync(); }
    if (t.closest('.rt-pen')) { S.renaming = t.closest('.rt-dev').dataset.key; return rerender(); }
    if (t.closest('.rt-ren-ok')) return rename(t.closest('.rt-dev'));
    if (t.closest('.rt-login-edit')) { S.login = true; return rerender(); }
    if (t.closest('.rt-lcancel')) { S.login = false; return rerender(); }
    if (t.closest('.rt-lsave') || t.closest('.rt-lforget')) {
      const forget = !!t.closest('.rt-lforget');
      const u = forget ? '' : (document.querySelector('.rt-lu') || {}).value || '';
      const p = forget ? '' : (document.querySelector('.rt-lp') || {}).value || '';
      if (!forget && !p && S.info && S.info.hasLogin) { say('Type the password too (it is never shown again once saved)', true); return; }
      try { await api().login(u.trim(), p); S.login = false; S.info = { ...S.info, hasLogin: !forget, login: forget ? null : u.trim() }; say(forget ? 'Router login forgotten' : 'Saved — it is filled in on the router page'); if (!forget) { wantGo = 'fill'; sync(); } }
      catch (err) { say(err.message || String(err), true); }
      return;
    }
    const del = t.closest('.rt-del');
    if (del) {
      const m = del.closest('.rt-map'), id = `${m.dataset.ext}/${m.dataset.proto}`;
      if (S.armed !== id) { S.armed = id; rerender(); setTimeout(() => { if (S.armed === id) { S.armed = ''; rerender(); } }, 4000); return; }
      S.armed = ''; S.busy = id; rerender();
      try { await api().del(+m.dataset.ext, m.dataset.proto); say('Port forward removed'); } catch (err) { say(err.message || String(err), true); }
      S.busy = ''; return loadMaps();
    }
    const bf = t.closest('.rt-bf'); if (bf) { S.bandF = bf.dataset.b; save('twb-rt-bandf', S.bandF); return rerender(); }
    if (t.closest('.rt-fwno')) { S.fwAsk = null; return rerender(); }
    if (t.closest('.rt-fwyes')) {
      const a = S.fwAsk; S.fwAsk = null; S.busy = 'fw'; rerender();
      const ws = window.hawkzy && window.hawkzy.winset;
      try {
        if (!ws) throw new Error('Firewall rules are made in the Windows app');
        const r = await ws.set('firewall', 'fwport', JSON.stringify({ name: a.name, ports: a.ports, proto: a.proto, dir: 'Inbound', prof: 'Any' }));
        if (r && r.ok === false) throw new Error(r.msg || 'Not added');
        say(`Windows Firewall: ${(r && r.msg) || 'rule added'}`);
      } catch (err) { say(err.message || String(err), true); }
      S.busy = ''; return rerender();
    }
    if (t.closest('.rt-add')) {
      const f = S.form;
      const ports = f.range ? `${String(f.from).trim()}-${String(f.till).trim()}` : f.ports.trim();
      if (f.range ? !(+f.from && +f.till) : !ports) return say('Type the port number(s) first', true);
      if (f.range && +f.till < +f.from) return say('The range ends before it starts', true);
      const to = f.to === 'manual' ? f.manual.trim() : (f.to || (S.info && S.info.ip));
      if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(to || '')) return say('Type a valid IP address, like 192.168.1.50', true);
      if (S.info && !S.info.upnp) {                 // look again: maybe UPnP was just turned on
        S.busy = 'add'; rerender();
        try { S.info = await api().info(); } catch {}
        S.busy = '';
        if (!S.info || !S.info.upnp) { S.upnpAsk = true; say('UPnP is still off on the router — turn it on there first, or add the forward on the router page', true); return; }
      }
      S.busy = 'add'; rerender();
      const label = `${f.proto === 'Both' ? 'TCP + UDP' : f.proto} ${ports}`;
      try {
        await api().add({ name: f.name, ports, proto: f.proto, to, inner: f.range ? '' : f.inner });
        say(`Forwarded ${label}`);
        if (S.info && to === S.info.ip) S.fwAsk = { label, ports, proto: f.proto, name: f.name.trim() || `Port forward ${ports}` };
        S.form = { ...S.form, name: '', ports: '', inner: '', from: '', till: '' };
      } catch (err) { say(err.message || String(err), true); }
      S.busy = ''; return loadMaps();
    }
  }
  async function rename(row) {
    const key = row.dataset.key, v = row.querySelector('.rt-ren-in').value.trim();
    try { await api().rename(key, v); const d = S.devices.find((x) => x.key === key); if (d) d.name = v; } catch (err) { say(err.message || String(err), true); }
    S.renaming = ''; rerender();
  }
  function onChange(e) {
    const bs = e.target.closest('.rt-bsel');
    if (bs) { const k = bs.closest('.rt-dev').dataset.key; if (bs.value) S.bands[k] = bs.value; else delete S.bands[k]; save('twb-rt-bands', S.bands); return rerender(); }
    const f = e.target.closest('.rt-f'); if (!f) return;
    S.form[f.dataset.f] = f.type === 'checkbox' ? f.checked : f.value;
    if (f.tagName === 'SELECT' || f.type === 'checkbox') rerender();
  }
  document.addEventListener('input', (e) => { const f = e.target.closest && e.target.closest('.rt-f'); if (f && f.type !== 'checkbox') { S.form[f.dataset.f] = f.value; const n = document.querySelector('.rt-nsum'); if (n) { const g = S.form; n.textContent = `${g.proto === 'Both' ? 'TCP + UDP' : g.proto} ${g.range ? `${g.from || '?'}–${g.till || '?'}` : g.ports || '…'} → ${(g.to === 'manual' ? g.manual : g.to) || 'this PC'}`; } } });
  document.addEventListener('keydown', (e) => {
    if (e.target.classList && e.target.classList.contains('rt-ren-in')) {
      if (e.key === 'Enter') { e.preventDefault(); rename(e.target.closest('.rt-dev')); }
      if (e.key === 'Escape') { S.renaming = ''; rerender(); }
    }
  });

  window.HawkzyRouter = { group: 'Network', SECTIONS, icon: () => '⌁', isMine: (k) => k === 'router', renderRight, renderBar, onClick, onChange, setRerender: (fn) => { rerender = fn; } };
})();
