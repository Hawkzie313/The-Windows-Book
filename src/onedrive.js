/* =========================================================
   My files › OneDrive: a window with three pages
   Favourites   only the folders you choose (up to 5), in the book and in File Explorer
   Sort photos  pictures by year, then trip, people, camera month, screenshots … : plan first, then move, with Undo
   Phone        what the phone uploads goes to a folder with the phone's name
   ========================================================= */
(function () {
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const big = (n) => (+n || 0).toLocaleString('en-GB').replace(/,/g, ' ');
  const gb = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB');
  const base = (p) => String(p).replace(/[\\/]+$/, '').split(/[\\/]/).pop();
  const why = (e) => String((e && e.message) || e);
  const toast = (m, i) => window.TwbSoft && window.TwbSoft.toast(m, i);
  const H = () => window.hawkzy || {};
  const R0 = 'C:\\Users\\You\\OneDrive';
  const DEMO_OD = { state: async () => ({ root: R0, folders: ['Desktop', 'Documents', 'Pictures', 'Music', 'Work', 'Gaming', 'Holiday', 'Scans'].map((x) => R0 + '\\' + x), favs: [R0 + '\\Pictures', R0 + '\\Work'], shown: true, pictures: R0 + '\\Pictures', phone: { on: false, name: 'Samsung Galaxy A55', moved: 0, last: null, dest: R0 + '\\Pictures\\Samsung Galaxy A55', from: [], waiting: 0 } }), favs: async () => ({ bad: [] }), phone: async () => 0 };
  const DEMO_PH = {
    folders: async () => ({ folders: [['Pictures', 4210, 3900], ['Phone', 2307, 2307], ['Holiday', 640, 610], ['Work', 88, 3]].map(([name, n, cam]) => ({ name, path: R0 + '\\' + name, n, cam })), countries: ['Denmark', 'Norway', 'Philippines', 'Sweden'], home: 'NO' }),
    scan: async () => ({ dest: R0 + '\\Pictures', total: 812, unsure: 12, cloud: 0, trips: 2, groups: [[2025, 'Trip - Philippines (12 Jan – 3 Feb)', 'trip', 412], [2025, 'People\\06 June', 'people', 64], [2025, 'Camera\\06 June', 'camera', 120], [2025, 'Screenshots', 'shots', 61], [2024, 'Trip - Bergen (3–6 Jul)', 'trip', 88], [2024, 'Annas bursdag', 'own', 40], [0, 'Exact copies', 'copies', 27]].map(([year, name, kind, n], i) => ({ i, year, name, kind, n, bytes: n * 3.4e6, from: '2025-01-12', to: '2025-02-03', some: [] })) }),
    stop: async () => {}, go: async () => ({ moved: 812, bad: [], dest: R0 }), logs: async () => [], undo: async () => ({ back: 0, left: 0 }), onProgress: () => {}
  };
  const od = () => H().onedrive || DEMO_OD, ph = () => H().photos || DEMO_PH;
  let S = null;                                   // the last state of OneDrive
  const subs = [];
  async function state() { try { S = await od().state(); } catch { S = { root: null }; } subs.forEach((f) => f()); return S; }

  let el = null, page = 'fav';
  const ui = { favs: [], shown: false, busy: false, msg: '' };
  const so = { list: null, on: new Set(), people: true, country: '', plan: null, off: new Set(), names: {}, run: '', step: '', done: 0, all: 0, msg: '', logs: [], open: new Set() };
  const KIND = { trip: ['✈', 'Trips'], people: ['☺', 'People'], camera: ['◉', 'Camera'], own: ['❖', 'Your own folders'], shots: ['▣', 'Screenshots'], chats: ['✉', 'From chats'], videos: ['▶', 'Videos'], scans: ['▤', 'Scans'], other: ['◇', 'Other'], copies: ['⧉', 'Exact copies'] };

  function favPage() {
    return `<p>Choose up to five folders. They are pinned in File Explorer and shown in the book’s My files, and the long list of all OneDrive folders can be hidden. Nothing is moved or deleted, and syncing goes on as before.</p>
      <div class="od-favs">${(S.folders || []).map((f) => { const on = ui.favs.includes(f); return `<button class="od-f ${on ? 'on' : ''}" data-odf="${esc(f)}" ${!on && ui.favs.length >= 5 ? 'disabled' : ''}>${window.TwbArt ? window.TwbArt.file('dir', base(f), 'fx-i') : ''}<b>${esc(base(f))}</b><i>${on ? '★' : '☆'}</i></button>`; }).join('')}</div>
      <label class="od-sw"><input type="checkbox" class="od-hide" ${ui.shown ? '' : 'checked'}> Show only my favourites in File Explorer’s side bar (hide the full OneDrive list)</label>
      <div class="od-foot"><span>${ui.favs.length} of 5 chosen${ui.msg ? ' · ' + esc(ui.msg) : ''}</span><button class="gold-btn od-savef" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Saving…' : 'Save'}</button></div>`;
  }
  function phonePage() {
    const p = S.phone || {};
    return `<p>The OneDrive app on a phone always uploads to <b>Pictures › Camera Roll</b>; it has no setting for another folder. With this on, the book moves each new picture and video to the phone’s own folder while it runs.</p>
      <div class="od-row"><label>Name of the phone<input class="wd-in od-pname" maxlength="60" value="${esc(p.name)}"></label><button class="${p.on ? 'chip' : 'gold-btn'} od-pgo">${p.on ? 'Turn off' : 'Turn on'}</button>${p.on ? '<button class="chip od-pren">Save the name</button>' : ''}</div>
      <p class="od-path">Goes to <b>${esc(p.dest)}</b><br>${p.on ? `On · ${big(p.moved)} moved so far${p.last ? ', last ' + new Date(p.last).toLocaleString('en-GB') : ''}` : 'Off'}${p.waiting ? ` · ${big(p.waiting)} waiting in Camera Roll` : ''}${(p.from || []).length ? '' : ' · there is no Camera Roll folder yet: it comes with the phone’s first upload'}${ui.msg ? '<br>' + esc(ui.msg) : ''}</p>
      <div class="sub-h">On the phone, once</div>
      <div class="note warn">Samsung’s own Gallery sync with OneDrive ended on 30 September 2026. If you used it, your new phone pictures are no longer backed up until you do this.</div>
      <ol class="od-steps"><li>Install or open the <b>OneDrive</b> app and sign in with the same account as on this PC.</li><li>Tap your picture at the top › <b>Settings</b> › <b>Camera backup</b>, and turn it on.</li><li>Under <b>Back up device folders</b>, tick the others you want, like Screenshots and WhatsApp Images.</li><li>Choose <b>Wi-Fi only</b> if you want to save mobile data, and turn on <b>Include videos</b>.</li></ol>`;
  }
  function sortPage() {
    if (so.run) return `<div class="od-prog"><div class="sub-h">${esc(so.step || 'Starting')}…</div><div class="fx-use"><i style="width:${so.all ? Math.round(so.done / so.all * 100) : 4}%"></i></div><p>${so.all ? `${big(so.done)} of ${big(so.all)}` : 'This can take some minutes with many pictures.'}${so.run === 'scan' ? ' Nothing is changed while the plan is made.' : ''}</p><button class="chip od-stop">Stop</button></div>`;
    const logs = so.logs.length ? `<div class="sub-h">Sorted before</div>${so.logs.slice(0, 5).map((l) => `<div class="od-log"><span>${new Date(l.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} · ${big(l.n)} files</span><button class="chip sm" data-odundo="${esc(l.id)}">↺ Put them all back</button></div>`).join('')}` : '';
    const msg = so.msg ? `<div class="note">${esc(so.msg)}</div>` : '';
    if (!so.plan) {
      const n = so.list ? so.list.folders.filter((f) => so.on.has(f.path)).reduce((a, f) => a + f.n, 0) : 0;
      return `<p>Puts pictures and videos in a folder for each year, and in each year by <b>trip</b>, <b>people</b>, camera month, screenshots, chats and videos. Folders you named yourself (like “Wedding”) keep their name. You see the whole plan before anything moves, and you can put it all back.</p>${msg}
        <div class="sub-h">Which folders?</div>
        ${!so.list ? '<p class="sw-empty">Counting the pictures in each folder…</p>' : `<div class="od-src">${so.list.folders.map((f) => `<label class="od-s"><input type="checkbox" data-ods="${esc(f.path)}" ${so.on.has(f.path) ? 'checked' : ''}><b>${esc(f.name)}</b><small>${big(f.n)} files${f.cam ? ` · about ${big(f.cam)} from a phone or camera` : ''}</small></label>`).join('')}</div>
        <div class="od-row"><label>I live in<select class="od-ctry">${so.list.countries.map((c) => `<option ${c === so.country ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label><label class="od-sw"><input type="checkbox" class="od-ppl" ${so.people ? 'checked' : ''}> Find photos with people in them (takes longer, stays on this PC)</label></div>
        <p class="od-path">They are sorted into <b>${esc(S.pictures)}</b>. The book can see that there are people in a photo, but not yet who they are.</p>`}
        <div class="od-foot"><span>${n ? big(n) + ' files chosen' : ''}</span><button class="gold-btn od-scan" ${n ? '' : 'disabled'}>Make a plan</button></div>${logs}`;
    }
    const P = so.plan, years = {};
    P.groups.forEach((g) => { (years[g.kind === 'copies' ? 'Exact copies' : g.year || 'No date'] = years[g.kind === 'copies' ? 'Exact copies' : g.year || 'No date'] || []).push(g); });
    const order = Object.keys(KIND), keep = P.groups.filter((g) => !so.off.has(g.i)), n = keep.reduce((a, g) => a + g.n, 0);
    return `<p><b>${big(P.total)}</b> pictures and videos · <b>${P.trips}</b> trips found${P.unsure ? ` · ${big(P.unsure)} have no sure date, so the file’s own date is used` : ''}${P.cloud ? ` · ${big(P.cloud)} are only in the cloud and are sorted by name and date` : ''}. Untick what should stay where it is; click a name to change it. Nothing has moved yet.</p>${msg}
      <div class="od-plan">${Object.keys(years).sort((a, b) => (parseInt(b) || -1) - (parseInt(a) || -1)).map((y) => { const gs = years[y].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.from.localeCompare(b.from)), on = gs.filter((g) => !so.off.has(g.i)).length, open = so.open.has(y); return `<div class="od-y"><div class="od-yh"><input type="checkbox" data-ody="${esc(y)}" ${on === gs.length ? 'checked' : ''}><button data-odopen="${esc(y)}"><b>${esc(y)}</b><span>${big(gs.reduce((a, g) => a + g.n, 0))} files · ${gs.length} folders</span><i>${[...new Set(gs.map((g) => g.kind))].map((k) => `<em title="${KIND[k][1]}">${KIND[k][0]}</em>`).join('')} ${open ? '▾' : '▸'}</i></button></div>
        ${open ? gs.map((g) => `<div class="od-g ${so.off.has(g.i) ? 'off' : ''}"><input type="checkbox" data-odg="${g.i}" ${so.off.has(g.i) ? '' : 'checked'}><em title="${KIND[g.kind][1]}">${KIND[g.kind][0]}</em><input class="od-gn" data-odn="${g.i}" value="${esc((so.names[g.i] ?? g.name).replace(/\\/g, ' › '))}" maxlength="120" spellcheck="false"><small>${big(g.n)} · ${gb(g.bytes)}</small></div>`).join('') : ''}</div>`; }).join('')}</div>
      <div class="od-foot"><button class="chip od-back">‹ Back</button><span>${big(n)} files into ${keep.length} folders</span><button class="gold-btn od-go" ${n ? '' : 'disabled'}>Sort them now</button></div>`;
  }
  function paint() {
    if (!el) return;
    const b = el.querySelector('.od-body'), top = b.scrollTop, inner = el.querySelector('.od-plan'), it = inner ? inner.scrollTop : 0;
    el.querySelectorAll('[data-odp]').forEach((x) => x.classList.toggle('on', x.dataset.odp === page));
    b.innerHTML = !S ? '<p class="sw-empty">Looking at OneDrive…</p>' : !S.root ? '<div class="note">OneDrive isn’t set up on this PC. Sign in to the OneDrive app in Windows first.</div>' : page === 'fav' ? favPage() : page === 'phone' ? phonePage() : sortPage();
    b.scrollTop = top; const n2 = el.querySelector('.od-plan'); if (n2) n2.scrollTop = it;
  }
  async function sortInit() {
    try { so.logs = await ph().logs(); } catch { so.logs = []; }
    if (so.list || !S || !S.root) return paint();
    try {
      so.list = await ph().folders(S.root);
      const old = load('twb-od-src', null);
      // first time: the folders where most files look like phone or camera pictures
      so.list.folders.forEach((f) => { if (old ? old.includes(f.path) : f.cam > 50 && f.cam / f.n > 0.6) so.on.add(f.path); });
      let c = load('twb-od-home', ''); if (!c) { try { c = new Intl.DisplayNames(['en'], { type: 'region' }).of(so.list.home); } catch { c = ''; } }
      so.country = so.list.countries.includes(c) ? c : so.list.countries.includes('Norway') ? 'Norway' : so.list.countries[0];
    } catch (e) { so.list = { folders: [], countries: [] }; so.msg = why(e); }
    paint();
  }
  const go = (p) => { page = p; ui.msg = ''; paint(); if (p === 'sort') sortInit(); };
  async function work(kind, f) { so.run = kind; so.step = ''; so.done = so.all = 0; so.msg = ''; paint(); try { await f(); } catch (e) { so.msg = why(e); } so.run = ''; try { so.logs = await ph().logs(); } catch {} paint(); }

  async function click(e) {
    const t = e.target, q = (s) => t.closest(s);
    if (t === el || q('.od-x')) return close();
    if (q('[data-odp]')) return go(q('[data-odp]').dataset.odp);
    if (q('[data-odf]')) { const f = q('[data-odf]').dataset.odf, i = ui.favs.indexOf(f); if (i < 0) ui.favs.push(f); else ui.favs.splice(i, 1); ui.msg = ''; return paint(); }
    if (q('.od-savef')) {
      ui.busy = true; paint();
      try { const r = await od().favs(ui.favs, ui.shown); ui.msg = r.bad.length ? `Explorer didn’t pin ${r.bad.map(base).join(', ')}` : 'Saved. New Explorer windows show it.'; } catch (x) { ui.msg = why(x); }
      ui.busy = false; await state(); return paint();
    }
    if (q('.od-pgo') || q('.od-pren')) {
      const on = q('.od-pren') ? true : !S.phone.on;
      try { const n = await od().phone(on, el.querySelector('.od-pname').value.trim()); ui.msg = n ? `Moved ${big(n)} now` : ''; } catch (x) { ui.msg = why(x); }
      await state(); return paint();
    }
    if (q('.od-stop')) { t.disabled = true; return ph().stop(); }
    if (q('.od-scan')) return work('scan', async () => { save('twb-od-src', [...so.on]); save('twb-od-home', so.country); const p = await ph().scan([...so.on], S.pictures, so.people, so.country); so.plan = p; so.off = new Set(); so.names = {}; so.open = new Set([String(Math.max(...p.groups.map((g) => g.year)) || '')]); if (!p.total) { so.plan = null; so.msg = 'Everything in these folders is sorted already.'; } });
    if (q('.od-back')) { so.plan = null; return paint(); }
    if (q('[data-odopen]')) { const y = q('[data-odopen]').dataset.odopen; so.open.has(y) ? so.open.delete(y) : so.open.add(y); return paint(); }
    if (q('.od-go')) {
      const b = q('.od-go'); if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Sure? Click again to move them'; return; }
      const gs = so.plan.groups.filter((g) => !so.off.has(g.i)).map((g) => ({ i: g.i, name: (so.names[g.i] || '').trim() || g.name }));
      return work('go', async () => { const r = await ph().go(gs); so.plan = null; so.list = null; so.on = new Set(); so.msg = `Moved ${big(r.moved)} files${r.stopped ? ' before you stopped it' : ''}.${r.bad.length ? ` ${r.bad.length} couldn’t be moved and are where they were: ${r.bad.slice(0, 3).join(' · ')}` : ''} OneDrive shows the new places on your other devices after it has synced.`; toast('Your photos are sorted', '✓'); setTimeout(sortInit, 50); });
    }
    const un = q('[data-odundo]');
    if (un) { if (!un.classList.contains('armed')) { un.classList.add('armed'); un.textContent = 'Sure?'; return; } return work('undo', async () => { const r = await ph().undo(un.dataset.odundo); so.list = null; so.on = new Set(); so.msg = `${big(r.back)} files are back where they were${r.left ? `, ${r.left} couldn’t be put back (moved, renamed or deleted since)` : ''}.`; setTimeout(sortInit, 50); }); }
  }
  function change(e) {
    const t = e.target, d = t.dataset;
    if (t.matches('.od-hide')) ui.shown = !t.checked;
    else if (d.ods) { t.checked ? so.on.add(d.ods) : so.on.delete(d.ods); paint(); }
    else if (t.matches('.od-ppl')) so.people = t.checked;
    else if (t.matches('.od-ctry')) so.country = t.value;
    else if (d.odg) { t.checked ? so.off.delete(+d.odg) : so.off.add(+d.odg); paint(); }
    else if (d.ody) { so.plan.groups.filter((g) => String(g.kind === 'copies' ? 'Exact copies' : g.year || 'No date') === d.ody).forEach((g) => (t.checked ? so.off.delete(g.i) : so.off.add(g.i))); paint(); }
    else if (d.odn) so.names[d.odn] = t.value.replace(/\s*›\s*/g, '\\');
  }
  const key = (e) => { if (e.key === 'Escape' && el) { e.stopPropagation(); close(); } };
  function close() { if (el) el.remove(); el = null; document.removeEventListener('keydown', key, true); }
  async function open(p) {
    close(); page = p || 'fav';
    el = document.createElement('div'); el.className = 'twb-ask od-win';
    el.innerHTML = `<div class="twb-ask-card od-card" role="dialog" aria-modal="true" aria-label="OneDrive"><div class="fx-phead">${window.TwbArt ? window.TwbArt.file('cloud', '', 'fx-i') : ''}<h3>OneDrive</h3><button class="ico od-x" title="Close (Esc)">×</button></div>
      <div class="od-tabs"><button class="chip" data-odp="fav">★ Favourites</button><button class="chip" data-odp="sort">◉ Sort my photos</button><button class="chip" data-odp="phone">▯ Phone folder</button></div><div class="od-body"></div></div>`;
    document.body.appendChild(el); document.addEventListener('keydown', key, true);
    el.addEventListener('click', click); el.addEventListener('change', change);
    paint(); await state(); ui.favs = [...(S.favs || [])].filter((f) => (S.folders || []).includes(f)); ui.shown = S.favs && S.favs.length ? S.shown : false; ui.msg = '';
    paint(); if (page === 'sort') sortInit();
  }
  if (H().photos) H().photos.onProgress((p) => { so.step = p.step; so.done = p.done; so.all = p.all; if (page === 'sort' && so.run) paint(); });
  if (H().onedrive) H().onedrive.onPhone(() => { if (el && page === 'phone') state().then(paint); });
  window.TwbOneDrive = { open, state, get: () => S, sub: (f) => subs.push(f) };
})();
