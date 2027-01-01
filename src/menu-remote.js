/* =========================================================
   CHAPTER IX — Remote: two PCs with the book, one controls the other
   Left page:  this PC as the HOST (let another PC in)
   Right page: this PC as the CLIENT (connect to another PC)
   Couch gaming uses the same pairing, from the Gaming page's Play button.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = (t) => {
    if (!t) return 'never';
    const d = (Date.now() - t) / 864e5;
    if (d < 1 / 1440) return 'just now';
    if (d < 1 / 24) return Math.round(d * 1440) + ' min ago';
    if (d < 1) return Math.round(d * 24) + ' h ago';
    if (d < 2) return 'yesterday';
    return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };
  const since = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; };

  /* ---------- demo data in a browser ---------- */
  const demo = (() => {
    let st = { me: { name: 'MY-PC', ips: ['192.168.1.20'] }, host: { enabled: true, desk: true, games: true, chat: true, running: true, code: '482913', session: null, trusted: [{ id: 'a', name: 'LIVINGROOM-PC', added: Date.now() - 864e5 * 3 }], vigem: false, enc: 'NVIDIA graphics card' },
      known: [{ id: 'b'.repeat(32), name: 'GAMING-RIG', ip: '192.168.1.30', desk: true, games: true, last: Date.now() - 36e5, wake: true }], client: null };
    const j = () => JSON.parse(JSON.stringify(st));
    return {
      demo: true, state: async () => j(), hostSet: async (p) => { Object.assign(st.host, p); st.host.running = st.host.enabled; return j(); },
      newCode: async () => { st.host.code = String(Math.floor(Math.random() * 1e6)).padStart(6, '0'); return j(); },
      untrust: async (id) => { st.host.trusted = st.host.trusted.filter((t) => t.id !== id); return j(); }, forget: async (id) => { st.known = st.known.filter((k) => k.id !== id); return j(); },
      kick: async () => j(), scan: async () => [{ id: 'c'.repeat(32), name: 'OFFICE-PC', ip: '192.168.1.44', desk: true, games: false }], wake: async () => true,
      connect: async () => { throw new Error('Only works in the app'); }, disconnect: async () => j(), onHost: () => {}, onClient: () => {}
    };
  })();
  const api = () => (window.hawkzy && window.hawkzy.remote) || demo;
  const about = () => window.hawkzy && window.hawkzy.about;

  let st = null, found = null, scanning = false, busy = false, msg = '', bad = false, L = null, R = null, timer = null;
  let form = { ip: '', code: '' };

  /* ---------- page HTML ---------- */
  function left() {
    return `
    <div class="planner rm">
      <div class="pl-head"><span class="chap-num">Chapter X</span><h2 class="chap-title small">Remote</h2></div>
      <p class="rm-lead">Two PCs with The Windows Book can connect: one is the <b>host</b> (it is shown and controlled), the other the <b>client</b> (it shows the host and sends mouse, keyboard and controller). Use any PC as either.</p>
      <section class="pane grow">
        <div class="pane-head"><h3>This PC as host</h3><span class="rm-me muted-s"></span></div>
        <div class="pane-body rm-host"></div>
      </section>
    </div>`;
  }
  function right() {
    return `
    <div class="planner rm">
      <section class="pane grow">
        <div class="pane-head"><h3>Connect to another PC</h3><button class="chip rm-scan">Find PCs</button></div>
        <div class="pane-body rm-client"></div>
      </section>
    </div>`;
  }

  /* ---------- host side ---------- */
  function renderHost() {
    const el = L && L.querySelector('.rm-host'); if (!el || !st) return;
    const h = st.host;
    L.querySelector('.rm-me').textContent = `${st.me.name}${st.me.ips && st.me.ips[0] ? ' · ' + st.me.ips[0] : ''}`;
    const sw = (cls, on, title, sub) => `<label class="tg-row"><span>${title}<small>${sub}</small></span><label class="sw ${on ? 'on' : ''}"><input type="checkbox" class="${cls}" ${on ? 'checked' : ''}><i></i></label></label>`;
    const code = h.code ? `${h.code.slice(0, 3)} ${h.code.slice(3)}` : '— — —';
    el.innerHTML = `
      ${sw('rm-on', h.enabled, '<b>Allow connections</b>', 'Other PCs with the book can connect after typing this PC’s code. Off = nothing can connect.')}
      <div class="rm-codebox ${h.running ? '' : 'off'}">
        <div><label>Code for a new PC</label><div class="rm-code">${h.running ? esc(code) : 'off'}</div><small>${h.running ? 'Type it on the other PC. It works once; PCs you pair are remembered.' : 'Turn on “Allow connections” to get a code.'}</small></div>
        <button class="chip rm-newcode" ${h.running ? '' : 'disabled'} title="Make a new code (the old one stops working)">New code</button>
      </div>
      ${h.session ? `<div class="rm-session"><span class="dot"></span><span class="txt"><b>${esc(h.session.name)}</b> ${h.session.mode === 'desk' ? 'is controlling this PC' : 'is playing on this PC'}<small>${esc(h.session.ip)} · for ${since(h.session.since)}</small></span><button class="chip armed rm-kick">Stop</button></div>` : ''}
      <div class="sub-h">What connected PCs may do</div>
      ${sw('rm-desk', h.desk, 'Remote control', 'See this screen and use its mouse and keyboard.')}
      ${sw('rm-games', h.games, 'Couch gaming', 'See this PC’s games on their Gaming page, start them and play — with sound and controller.')}
      ${sw('rm-chat', h.chat !== false, 'Remote chat', 'Write and send files between paired PCs. It is in Notifications › Remote chat; nothing is saved on this PC until you press Download.')}
      <div class="sub-h">Paired PCs <small class="muted-s">(can connect without a code)</small></div>
      <ul class="list rm-trusted">${h.trusted.length ? h.trusted.map((t) => `<li><span class="txt">${esc(t.name)}<small>paired ${when(t.added)}</small></span><button class="chip rm-untrust" data-id="${esc(t.id)}" title="It will need a new code">Remove</button></li>`).join('') : '<li class="empty">No PCs paired yet</li>'}</ul>
      <div class="rm-facts">
        <div class="gd-row"><span>Picture made by</span><b>${esc(h.enc || '—')}</b></div>
        <div class="gd-row"><span>Controllers <small>(couch gaming)</small></span>${h.vigem ? '<b class="ok">Ready</b>' : '<button class="chip rm-vigem" title="The free ViGEmBus driver lets the book make a virtual Xbox controller">Get the driver</button>'}</div>
      </div>
      <p class="tool-note">Only PCs on the same home network can find this one. Everything sent is encrypted; a wrong code 5 times locks out new PCs for 5 minutes. The first time you turn it on, Windows asks once to let the book through its firewall.</p>`;
  }

  /* ---------- client side ---------- */
  function renderClient() {
    const el = R && R.querySelector('.rm-client'); if (!el || !st) return;
    R.querySelector('.rm-scan').textContent = scanning ? 'Looking…' : 'Find PCs';
    const known = st.known || [];
    const knownIds = new Set(known.map((k) => k.id));
    const others = (found || []).filter((f) => !knownIds.has(f.id));
    el.innerHTML = `
      ${st.client ? `<div class="rm-session client"><span class="dot"></span><span class="txt">Connected to <b>${esc(st.client.name)}</b><small>${st.client.mode === 'games' ? 'couch gaming' : 'remote control'} — the picture is in its own window</small></span><button class="chip armed rm-disc">Disconnect</button></div>` : ''}
      <div class="sub-h">Your PCs</div>
      <ul class="list rm-known">${known.length ? known.map((k) => {
        const live = (found || []).some((f) => f.id === k.id);
        return `<li><span class="rm-ico ${live ? 'live' : ''}" title="${live ? 'Found on the network now' : ''}">🖥</span><span class="txt">${esc(k.name)}<small>${esc(k.ip)} · last used ${when(k.last)}${!k.desk ? ' · remote control off there' : ''}</small></span>
          ${k.wake ? `<button class="chip rm-wake" data-id="${esc(k.id)}" title="Send a Wake-on-LAN signal (it must be on in that PC’s BIOS/network card)">Wake</button>` : ''}
          <button class="gold-btn sm rm-go" data-id="${esc(k.id)}" ${busy || !k.desk ? 'disabled' : ''}>Connect</button>
          <button class="del rm-forget" data-id="${esc(k.id)}" title="Forget this PC">×</button></li>`;
      }).join('') : '<li class="empty">PCs you pair show up here</li>'}</ul>
      ${found ? `<div class="sub-h">Found on this network</div>
      <ul class="list">${others.length ? others.map((f) => `<li><span class="rm-ico live">🖥</span><span class="txt">${esc(f.name)}${f.self ? ' <small class="inl">(this PC — for a test)</small>' : ''}<small>${esc(f.ip)}${f.desk ? '' : ' · remote control off there'}</small></span><button class="chip rm-pick" data-ip="${esc(f.ip)}">Pair…</button></li>`).join('') : `<li class="empty">${known.length ? 'No other new PCs found' : 'No PCs found — is “Allow connections” on there?'}</li>`}</ul>` : ''}
      <div class="sub-h">Pair with a code</div>
      <div class="frm two">
        <label>Address of the other PC<input class="rm-ip" spellcheck="false" placeholder="192.168.1.30" value="${esc(form.ip)}"></label>
        <label>Its code<input class="rm-code-in" inputmode="numeric" maxlength="7" spellcheck="false" placeholder="000 000" value="${esc(form.code)}"></label>
      </div>
      <button class="gold-btn rm-pair" ${busy ? 'disabled' : ''}>${busy ? 'Connecting…' : 'Pair & connect'}</button>
      <div class="rm-msg ${bad ? 'bad' : ''}" ${msg ? '' : 'hidden'}>${esc(msg)}</div>
      <p class="tool-note">On the other PC: open chapter IX, turn on <b>Allow connections</b> and read its code. Away from home? Install the free <a href="#" class="rm-ts">Tailscale</a> on both PCs and type the other PC’s Tailscale address.</p>`;
  }
  const render = () => { renderHost(); renderClient(); };

  async function refresh() {
    try { st = await api().state(); } catch { return; }
    if (!L || !L.isConnected) return;
    const typing = document.activeElement && (L.contains(document.activeElement) || R.contains(document.activeElement)) && /INPUT/.test(document.activeElement.tagName);
    renderHost(); if (!typing) renderClient();
  }
  const say = (m, isBad) => { msg = m || ''; bad = !!isBad; renderClient(); };

  async function connect(p) {
    if (busy) return;
    busy = true; say('Connecting…');
    try { st = await api().connect(p); form.code = ''; say(''); }
    catch (e) { say(e.message || String(e), true); }
    busy = false; render();
  }
  async function scan() {
    if (scanning) return;
    scanning = true; renderClient();
    try { found = await api().scan(); } catch { found = []; }
    scanning = false; renderClient();
  }

  /* ---------- mount ---------- */
  function mount(l, r) {
    L = l; R = r;
    L.addEventListener('change', async (e) => {
      const t = e.target, a = api();
      if (t.classList.contains('rm-on')) st = await a.hostSet({ enabled: t.checked }).catch(() => st);
      else if (t.classList.contains('rm-desk')) st = await a.hostSet({ desk: t.checked }).catch(() => st);
      else if (t.classList.contains('rm-games')) st = await a.hostSet({ games: t.checked }).catch(() => st);
      else if (t.classList.contains('rm-chat')) st = await a.hostSet({ chat: t.checked }).catch(() => st);
      else return;
      renderHost();
    });
    L.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const a = api();
      if (b.classList.contains('rm-newcode')) st = await a.newCode();
      else if (b.classList.contains('rm-kick')) st = await a.kick();
      else if (b.classList.contains('rm-untrust')) {
        if (!b.classList.contains('sure')) { b.classList.add('sure', 'armed'); b.textContent = 'Sure?'; return setTimeout(() => renderHost(), 2500); }
        st = await a.untrust(b.dataset.id);
      } else if (b.classList.contains('rm-vigem')) { about() && about().open('vigem'); return; }
      else return;
      renderHost();
    });
    R.querySelector('.rm-scan').onclick = scan;
    R.addEventListener('input', (e) => {
      if (e.target.classList.contains('rm-ip')) form.ip = e.target.value.trim();
      if (e.target.classList.contains('rm-code-in')) form.code = e.target.value;
    });
    R.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.closest('.frm')) R.querySelector('.rm-pair').click(); });
    R.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.classList.contains('rm-ts')) { e.preventDefault(); about() && about().open('tailscale'); return; }
      const b = t.closest('button'); if (!b) return;
      const a = api();
      if (b.classList.contains('rm-pair')) {
        const code = form.code.replace(/\D/g, '');
        if (!form.ip) return say('Type the other PC’s address (or press Find PCs)', true);
        if (code.length !== 6) return say('Type the 6-digit code shown on the other PC', true);
        connect({ ip: form.ip, code, mode: 'desk' });
      } else if (b.classList.contains('rm-go')) connect({ id: b.dataset.id, mode: 'desk' });
      else if (b.classList.contains('rm-pick')) { form.ip = b.dataset.ip; form.code = ''; renderClient(); R.querySelector('.rm-code-in').focus(); say('Now type the code shown on that PC'); }
      else if (b.classList.contains('rm-wake')) { const ok = await a.wake(b.dataset.id).catch(() => false); say(ok ? 'Wake signal sent — give it a minute to start' : 'Could not send the wake signal', !ok); }
      else if (b.classList.contains('rm-forget')) { st = await a.forget(b.dataset.id); renderClient(); }
      else if (b.classList.contains('rm-disc')) { st = await a.disconnect(); render(); }
    });
    if (!window.__twbRmEvents) {
      window.__twbRmEvents = true;
      const a = api();
      a.onHost && a.onHost((p) => { if (p && p.error) say(p.error, true); refresh(); });
      a.onClient && a.onClient(() => refresh());
    }
    st ? render() : null;
    refresh();
    clearInterval(timer);
    timer = setInterval(() => {
      if (!L.isConnected) return clearInterval(timer);
      if (!document.hidden) refresh();
    }, 5000);
    if (!found) scan();
  }

  window.MenuRemote = { left, right, mount };
})();
