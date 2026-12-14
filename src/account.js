/* =========================================================
   Your Windows account
   The picture at the top of the menu is your Windows account
   picture. Click it for your account card — like the profile
   button in the Start menu, with a little more on it. Lock,
   Switch user and Sign out really do it.
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = () => window.hawkzy && window.hawkzy.account;
  const DEMO = { name: 'Your Name', first: 'Your', last: 'Name', email: 'you@example.com', kind: 'Microsoft account', admin: true, user: 'you', domain: 'MY-PC', pc: 'MY-PC',
    windows: 'Windows 11 Pro 25H2', build: '26200.1234', upMs: 5.2 * 3600e3, signedIn: Date.now() - 3.1 * 3600e3, profile: 'C:\\Users\\you', onedrive: 'you@example.com', pic: '' };
  let me = null, card = null, arm = '', armT = 0, gotAt = 0;

  const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const dur = (ms) => { const m = Math.round(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return d ? `${d} day${d > 1 ? 's' : ''} ${h} h` : h ? `${h} h ${m % 60} min` : `${m} min`; };
  const when = (t) => { if (!t) return '—'; const d = new Date(t), today = new Date().toDateString() === d.toDateString();
    return (today ? 'today' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })) + ' at ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };

  function face(m, cls) {
    return m && m.pic ? `<img class="${cls}" src="${m.pic}" alt="" draggable="false">` : `<b class="${cls} me-ini">${esc(initials(m && m.name))}</b>`;
  }

  function paintButton() {
    const b = document.getElementById('sbMe'); if (!b) return;
    b.classList.toggle('has-pic', !!(me && me.pic));
    let f = b.querySelector('.me-face');
    if (me && me.pic) { if (!f || f.tagName !== 'IMG') { if (f) f.remove(); b.insertAdjacentHTML('afterbegin', face(me, 'me-face')); } else if (f.getAttribute('src') !== me.pic) f.src = me.pic; }
    b.title = me ? `${me.name}${me.email ? ' · ' + me.email : ''} — your Windows account` : 'Your Windows account';
  }

  async function load(force) {
    if (!force && me && Date.now() - gotAt < 60e3) return me;
    try { me = api() ? await api().info() : DEMO; gotAt = Date.now(); } catch { me = me || DEMO; }
    paintButton();
    return me;
  }

  function row(k, v, extra) { return `<div class="me-row"><span>${k}</span><b ${extra || ''}>${v}</b></div>`; }
  function render() {
    if (!card || !me) return;
    const m = me, admin = m.admin === true ? 'Administrator' : m.admin === false ? 'Standard user' : '';
    card.innerHTML = `
      <div class="me-top">
        <div class="me-pic">${face(m, 'me-big')}</div>
        <div class="me-who">
          <h3>${esc(m.name)}</h3>
          ${m.email ? `<p class="me-mail">${esc(m.email)}</p>` : ''}
          <p class="me-tags"><span>${esc(m.kind)}</span>${admin ? `<span>${admin}</span>` : ''}</p>
        </div>
      </div>
      <div class="me-rows">
        ${row('Signed in as', esc(`${m.domain || m.pc}\\${m.user}`))}
        ${row('This PC', esc(m.pc))}
        ${row('Windows', `${esc(m.windows)} <small>build ${esc(m.build)}</small>`)}
        ${row('Signed in', esc(when(m.signedIn)))}
        ${row('PC on for', esc(m.upMs ? dur(m.upMs) : '—'))}
        ${row('OneDrive', m.onedrive ? esc(m.onedrive) : 'not set up')}
        ${row('Your folder', `<a class="me-link" data-do="profile" title="Open it">${esc(m.profile)}</a>`)}
      </div>
      <div class="me-acts">
        <button class="chip" data-do="settings">Account settings</button>
        <button class="chip" data-do="settings" title="Windows lets you pick a new picture on Your info">Change picture</button>
        <button class="chip" data-do="signin">Sign-in options</button>
        <button class="chip" data-do="others">Other users</button>
      </div>
      <div class="me-power">
        <button class="me-pw" data-do="lock" title="Lock the PC (Windows + L)"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>Lock</button>
        <button class="me-pw" data-do="switch" title="Keep everything open and let someone else sign in"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><path d="M16 7h5m0 0-2-2m2 2-2 2M21 14h-5m0 0 2-2m-2 2 2 2"/></svg>Switch user</button>
        <button class="me-pw ${arm === 'signout' ? 'armed' : ''}" data-do="signout" title="Close everything and sign out of Windows"><svg viewBox="0 0 24 24"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/></svg>${arm === 'signout' ? 'Click again to sign out' : 'Sign out'}</button>
      </div>
      <p class="me-msg" aria-live="polite"></p>`;
  }

  function place() {
    const b = document.getElementById('sbMe'); if (!b || !card) return;
    const r = b.getBoundingClientRect(), z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
    card.style.left = Math.max(8, r.left / z) + 'px';
    card.style.top = (r.bottom / z + 10) + 'px';
  }
  function close() { if (!card) return; card.classList.add('out'); const c = card; card = null; setTimeout(() => c.remove(), 180); document.getElementById('sbMe')?.setAttribute('aria-expanded', 'false'); }
  async function open() {
    if (card) return close();
    card = document.createElement('div'); card.className = 'me-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Your Windows account');
    document.getElementById('app').appendChild(card);
    document.getElementById('sbMe').setAttribute('aria-expanded', 'true');
    me = me || DEMO; render(); place();
    await load(true); render(); place();
    card.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-do]'); if (!b) return;
      const what = b.dataset.do, msg = card.querySelector('.me-msg');
      if (what === 'signout' && arm !== 'signout') { arm = 'signout'; render(); clearTimeout(armT); armT = setTimeout(() => { arm = ''; render(); }, 4000); return; }
      arm = '';
      if (!api()) { if (msg) msg.textContent = 'This works in the app'; return; }
      try { await api().act(what); if (['lock', 'switch', 'settings', 'signin', 'others'].includes(what)) close(); }
      catch (er) { if (msg) msg.textContent = String((er && er.message) || er); }
    });
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('#sbMe')) { e.preventDefault(); open(); return; }
    if (card && !e.target.closest('.me-card')) close();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && card) close(); });
  window.addEventListener('resize', () => card && place());
  // the picture can change in Windows' settings: look again when the book comes back
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - gotAt > 5 * 60e3) load(true); });
  setTimeout(() => load(true), 300);
  window.TwbAccount = { load, open, close };
})();
