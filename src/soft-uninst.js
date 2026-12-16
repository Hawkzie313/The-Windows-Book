/* =========================================================
   Software › Uninstaller — take drivers and apps off the PC properly
   Drivers: like DDU. Every driver package in Windows' driver store, by hardware,
   with the devices that use it. Remove one, or clean a graphics maker's whole
   driver (packages, services, leftover folders) — best done in Safe Mode.
   Apps: run the app's own uninstaller, then find and remove what it left
   behind: folders, Start menu shortcuts and registry keys (saved first).
   ========================================================= */
(function () {
  const T = () => window.TwbSoft;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = () => (window.hawkzy && window.hawkzy.uninst) || null;
  const size = (b) => (b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : b ? b + ' B' : '');
  const KINDS = ['Graphics', 'Sound', 'Network', 'Bluetooth', 'USB', 'Mice & keyboards', 'Screens', 'Cameras', 'Storage', 'Printers', 'System & chipset', 'Other'];
  const KICO = { Graphics: '🖥', Sound: '🔊', Network: '🌐', Bluetooth: 'ᛒ', USB: '🔌', 'Mice & keyboards': '⌨', Screens: '🖵', Cameras: '📷', Storage: '💽', Printers: '🖨', 'System & chipset': '🧩', Other: '•' };
  const GPUS = [['nvidia', 'NVIDIA', /nvidia/i, '#76b900'], ['amd', 'AMD', /^(amd|advanced micro devices|ati)/i, '#ed1c24'], ['intel', 'Intel', /^intel/i, '#0071c5']];
  const DEMO = {
    drivers: [{ inf: 'oem12.inf', class: 'Display', kind: 'Graphics', prov: 'NVIDIA', ver: '32.0.15.6094', date: '08/14/2024', used: true, devices: [{ n: 'NVIDIA GeForce RTX 4080', id: 'PCI\\VEN_10DE' }] },
      { inf: 'oem7.inf', class: 'Display', kind: 'Graphics', prov: 'NVIDIA', ver: '31.0.15.5222', date: '03/02/2024', used: false, devices: [] },
      { inf: 'oem21.inf', class: 'MEDIA', kind: 'Sound', prov: 'Realtek Semiconductor Corp.', ver: '6.0.9600.1', date: '11/20/2023', used: true, devices: [{ n: 'Realtek High Definition Audio', id: 'HDAUDIO\\X' }] },
      { inf: 'oem30.inf', class: 'Net', kind: 'Network', prov: 'Intel', ver: '23.40.0.4', date: '05/11/2024', used: true, devices: [{ n: 'Intel(R) Wi-Fi 6E AX211', id: 'PCI\\X' }] }],
    apps: [{ id: 'a1', name: 'Discord', ver: '1.0.9170', pub: 'Discord Inc.', mb: 412, loc: 'C:\\Users\\you\\AppData\\Local\\Discord' }, { id: 'a2', name: '7-Zip 24.08 (x64)', ver: '24.08', pub: 'Igor Pavlov', mb: 6, loc: 'C:\\Program Files\\7-Zip' }],
    left: [{ id: 'l1', type: 'folder', path: 'C:\\Users\\you\\AppData\\Roaming\\discord', size: 182000000, files: 2210, why: 'AppData (Roaming)', on: true }, { id: 'l2', type: 'reg', path: 'HKCU\\SOFTWARE\\Discord', why: 'Settings in the registry', on: true }],
  };
  const S = { sub: 'drv', drivers: null, kind: '', unused: false, q: '', pick: new Set(), restore: true, blockWu: false, st: { wuBlocked: false, safeMode: false },
    apps: null, aq: '', app: null, left: null, lpick: new Set(), busy: '' };

  function left() {
    return `<section class="pane only-ddu sw-side un-side">
      <div class="seg un-subs"><button class="chip" data-sub="drv">🖥 Drivers</button><button class="chip" data-sub="app">📦 Apps</button></div>
      <div class="un-l"></div>
    </section>`;
  }
  function right() {
    return `<section class="pane grow only-ddu sw-work un-box"><div class="un-r"></div></section>`;
  }

  /* ---------- drivers ---------- */
  function drvLeft() {
    const list = S.drivers || [];
    const have = GPUS.filter(([, , re]) => list.some((d) => d.kind === 'Graphics' && re.test(d.prov)));
    const counts = Object.fromEntries(KINDS.map((k) => [k, list.filter((d) => d.kind === k).length]));
    return `<div class="sn-card"><div class="sn-card-h"><b>🧹 Clean a graphics driver</b></div>
        <span class="sn-hint">Like DDU: removes all of that maker's driver packages, the devices using them, its services and leftover folders. Windows then uses its basic display driver until you install a fresh one.</span>
        <div class="un-gpus">${GPUS.map(([k, n, , c]) => `<button class="un-gpu ${have.some((h) => h[0] === k) ? 'here' : ''}" data-gpu="${k}" style="--gc:${c}"><b>${n}</b><small>${have.some((h) => h[0] === k) ? 'In this PC' : 'Not found'}</small></button>`).join('')}</div>
        <label class="sw-check"><input type="checkbox" class="un-restore" ${S.restore ? 'checked' : ''}> Make a restore point first</label>
        <label class="sw-check"><input type="checkbox" class="un-blockwu" ${S.blockWu ? 'checked' : ''}> Stop Windows Update putting a driver back by itself</label>
      </div>
      <div class="sn-card"><div class="sn-card-h"><b>🛡 Safe Mode</b><span class="un-pill ${S.st.safeMode ? 'on' : ''}">${S.st.safeMode ? 'Starts in Safe Mode' : 'Normal start'}</span></div>
        <span class="sn-hint">Removing a graphics driver works best in Safe Mode, where it isn't in use. The book opens there too.</span>
        <div class="sw-btnrow">${S.st.safeMode ? '<button class="chip un-safe" data-on="0">↩ Back to a normal start</button>' : '<button class="chip un-safe" data-on="1">Restart in Safe Mode…</button>'}</div>
      </div>
      <div class="sn-card"><div class="sn-card-h"><b>🔄 Windows Update drivers</b><span class="un-pill ${S.st.wuBlocked ? 'warn' : 'on'}">${S.st.wuBlocked ? 'Blocked' : 'Allowed'}</span></div>
        <span class="sn-hint">${S.st.wuBlocked ? 'Windows Update does not install drivers now. Allow it again when you are done.' : 'Windows Update may install drivers by itself.'}</span>
        <div class="sw-btnrow"><button class="chip un-wu">${S.st.wuBlocked ? 'Allow driver updates' : 'Block driver updates'}</button></div>
      </div>
      <h4 class="sw-h">Show</h4>
      <div class="un-kinds"><button class="chip sm ${S.kind ? '' : 'on'}" data-kind="">All <small>${list.length}</small></button>${KINDS.filter((k) => counts[k]).map((k) => `<button class="chip sm ${S.kind === k ? 'on' : ''}" data-kind="${k}">${KICO[k]} ${k} <small>${counts[k]}</small></button>`).join('')}</div>
      <label class="sw-check"><input type="checkbox" class="un-unused" ${S.unused ? 'checked' : ''}> Only old packages no device uses</label>
      <input class="wd-in un-q" placeholder="Search maker, device or file…" value="${esc(S.q)}">`;
  }
  function drvShown() {
    const q = S.q.trim().toLowerCase();
    return (S.drivers || []).filter((d) => (!S.kind || d.kind === S.kind) && (!S.unused || !d.used) && (!q || `${d.prov} ${d.inf} ${d.ver} ${d.devices.map((x) => x.n).join(' ')}`.toLowerCase().includes(q)));
  }
  function drvRight() {
    if (!S.drivers) return `<div class="sw-emptybig"><b>⏳</b><p>Reading the driver store…</p></div>`;
    const list = drvShown(), groups = KINDS.filter((k) => list.some((d) => d.kind === k));
    const old = (S.drivers || []).filter((d) => !d.used).length;
    return `<div class="sw-bar un-bar"><b class="un-title">Driver packages</b><span class="un-sub">${S.drivers.length} in Windows · ${old} old</span><span class="ph-grow"></span>
        <button class="chip sm un-reload" title="Read again">⟳</button><button class="chip sm un-tickold" ${old ? '' : 'disabled'}>Tick all old ones</button>
        <button class="gold-btn sm un-remove" ${S.pick.size ? '' : 'disabled'}>🗑 Remove ${S.pick.size || ''} ticked</button></div>
      <div class="un-list">${groups.map((k) => `<h4 class="sub-h">${KICO[k]} ${k}</h4>${list.filter((d) => d.kind === k).map((d) => `
        <label class="un-row ${d.used ? '' : 'old'}"><input type="checkbox" data-inf="${esc(d.inf)}" ${S.pick.has(d.inf) ? 'checked' : ''}>
          <span class="un-main"><b>${esc(d.prov || 'Unknown maker')}</b> <small>${esc(d.ver)}${d.date ? ' · ' + esc(d.date) : ''} · ${esc(d.inf)}</small>
          <span class="un-devs">${d.devices.length ? d.devices.map((x) => `<i>${esc(x.n)}</i>`).join('') : '<i class="un-oldtag">Not used by any device — an old version</i>'}</span></span></label>`).join('')}`).join('') || '<p class="sw-empty">Nothing matches.</p>'}</div>`;
  }
  async function loadDrivers(force) {
    if (S.drivers && !force) return;
    S.drivers = null; paint();
    const a = api();
    try { S.drivers = a ? (await a.drivers()).list : DEMO.drivers; if (a) S.st = await a.state(); }
    catch (e) { S.drivers = []; T().toast(String(e.message || e), '!'); }
    S.pick.clear(); paint();
  }
  async function removeDrivers(gpu) {
    const a = api();
    const n = gpu ? GPUS.find((g) => g[0] === gpu)[1] : `${S.pick.size} driver ${S.pick.size === 1 ? 'package' : 'packages'}`;
    const usedOnes = gpu ? [] : (S.drivers || []).filter((d) => S.pick.has(d.inf) && d.used);
    const r = await T().ask(gpu ? `Clean the ${n} graphics driver?` : `Remove ${n}?`, [{ key: 'w', label: gpu ? `All ${n} driver packages, its services and leftover folders are removed. The screen may flicker or go low-resolution until you install a driver again. Restart afterwards.` : usedOnes.length ? `${usedOnes.length} of them are in use (${usedOnes.slice(0, 3).map((d) => d.devices[0] && d.devices[0].n).filter(Boolean).join(', ')}). Those devices are removed too and Windows finds a basic driver for them after a restart.` : 'These are old versions no device uses. Nothing changes for your hardware.', value: 'go', options: [['go', gpu ? 'Yes, clean it (asks for admin)' : 'Yes, remove them (asks for admin)'], ['no', 'No, keep them']] }], gpu ? 'Clean' : 'Remove');
    if (!r || r.w !== 'go') return;
    if (!a) return T().toast('Only in the Windows app', '!');
    S.busy = 'Removing…'; paint();
    try {
      const x = await a.remove(gpu ? [] : [...S.pick], gpu, S.blockWu, S.restore);
      T().toast(`Removed ${x.infs} ${x.infs === 1 ? 'package' : 'packages'}${x.devices ? `, ${x.devices} ${x.devices === 1 ? 'device' : 'devices'}` : ''}${x.folders ? `, ${x.folders} ${x.folders === 1 ? 'folder' : 'folders'}` : ''}${x.bad && x.bad.length ? ` — ${x.bad.length} Windows kept` : ''}. Restart to finish.`, '✓');
    } catch (e) { T().toast(String(e.message || e), '!'); }
    S.busy = ''; loadDrivers(true);
  }

  /* ---------- apps ---------- */
  function appLeft() {
    const q = S.aq.trim().toLowerCase(), list = (S.apps || []).filter((x) => !q || `${x.name} ${x.pub}`.toLowerCase().includes(q));
    return `<input class="wd-in un-aq" placeholder="Search your apps…" value="${esc(S.aq)}">
      <div class="un-apps">${S.apps ? list.map((x) => `<button class="un-app ${S.app && S.app.id === x.id ? 'on' : ''}" data-app="${esc(x.id)}"><b>${esc(x.name)}</b><small>${esc(x.pub || '')}${x.mb ? ` · ${x.mb >= 1024 ? (x.mb / 1024).toFixed(1) + ' GB' : x.mb + ' MB'}` : ''}</small></button>`).join('') || '<p class="sw-empty">No apps match.</p>' : '<p class="sw-empty">Reading your apps…</p>'}</div>`;
  }
  function appRight() {
    const x = S.app;
    if (!x) return `<div class="sw-emptybig"><b>📦</b><p>Pick an app on the left.</p><p class="sn-hint">Uninstall it with its own uninstaller, then let the book find what it left behind.</p></div>`;
    const L = S.left;
    return `<div class="sw-bar un-bar"><b class="un-title">${esc(x.name)}</b><span class="un-sub">${esc([x.ver, x.pub].filter(Boolean).join(' · '))}</span><span class="ph-grow"></span><button class="chip sm un-backups" title="Registry keys are saved here before they are removed">📁 Backups</button></div>
      <div class="un-steps">
        <div class="un-step"><span class="un-n">1</span><div><b>Run its uninstaller</b><small>${x.loc ? esc(x.loc) : 'Windows does not know its folder'}</small></div><button class="chip un-run">▶ Uninstall</button></div>
        <div class="un-step"><span class="un-n">2</span><div><b>Find what it left behind</b><small>Folders, shortcuts and registry keys with its name</small></div><button class="chip un-scan">🔍 Look for leftovers</button></div>
        <div class="un-step"><span class="un-n">3</span><div><b>Remove the ticked ones</b><small>Folders go to the Recycle Bin. Registry keys are saved first.</small></div><button class="gold-btn sm un-clean" ${L && S.lpick.size ? '' : 'disabled'}>🧹 Remove ${S.lpick.size || ''}</button></div>
      </div>
      <div class="un-list">${L == null ? '' : L.length ? L.map((it) => `<label class="un-row"><input type="checkbox" data-lid="${esc(it.id)}" ${S.lpick.has(it.id) ? 'checked' : ''}>
          <span class="un-main"><b>${it.type === 'reg' ? '🔑' : it.type === 'file' ? '🔗' : '📁'} ${esc(it.path)}</b><small>${esc(it.why)}${it.size ? ' · ' + size(it.size) : ''}${it.files ? ` · ${it.files.toLocaleString()} ${it.files === 1 ? 'file' : 'files'}` : ''}</small></span></label>`).join('')
        : '<p class="sw-empty">✓ Nothing left behind — it is clean.</p>'}</div>`;
  }
  async function loadApps(force) {
    if (S.apps && !force) return;
    const a = api();
    try { S.apps = a ? await a.apps() : DEMO.apps; } catch (e) { S.apps = []; T().toast(String(e.message || e), '!'); }
    paint();
  }

  /* ---------- paint and events ---------- */
  let side, box;
  function paint() {
    if (!side) return;
    side.querySelectorAll('[data-sub]').forEach((b) => b.classList.toggle('on', b.dataset.sub === S.sub));
    const l = side.querySelector('.un-l'), keep = document.activeElement && document.activeElement.matches('.un-q, .un-aq') ? [document.activeElement.className, document.activeElement.selectionStart] : null;
    l.innerHTML = S.sub === 'drv' ? drvLeft() : appLeft();
    box.querySelector('.un-r').innerHTML = (S.busy ? `<div class="un-busy">⏳ ${esc(S.busy)}</div>` : '') + (S.sub === 'drv' ? drvRight() : appRight());
    if (keep) { const i = l.querySelector('.' + keep[0].split(' ').pop()); if (i) { i.focus(); i.setSelectionRange(keep[1], keep[1]); } }
  }
  function mount(L, R) {
    side = L.querySelector('.un-side'); box = R.querySelector('.un-box'); if (!side || !box) return;
    side.addEventListener('click', async (e) => {
      const t = e.target;
      const sb = t.closest('[data-sub]'); if (sb) { S.sub = sb.dataset.sub; paint(); return S.sub === 'drv' ? loadDrivers() : loadApps(); }
      const k = t.closest('[data-kind]'); if (k) { S.kind = k.dataset.kind; return paint(); }
      const g = t.closest('[data-gpu]'); if (g) return removeDrivers(g.dataset.gpu);
      const ap = t.closest('[data-app]'); if (ap) { S.app = S.apps.find((x) => x.id === ap.dataset.app); S.left = null; S.lpick.clear(); return paint(); }
      if (t.closest('.un-wu')) { const a = api(); if (!a) return; try { await a.wuDrivers(S.st.wuBlocked); S.st = await a.state(); paint(); T().toast(S.st.wuBlocked ? 'Windows Update will not install drivers' : 'Windows Update may install drivers again', '✓'); } catch (er) { T().toast(String(er.message || er), '!'); } return; }
      const sf = t.closest('.un-safe'); if (sf) {
        const on = sf.dataset.on === '1', a = api(); if (!a) return;
        const r = on ? await T().ask('Restart in Safe Mode?', [{ key: 'w', label: 'Save your work first. The PC restarts in Safe Mode; open the book there and clean the driver. Then press “Back to a normal start” and restart.', value: 'now', options: [['now', 'Restart now'], ['later', 'Only set it — I restart myself']] }], 'OK') : { w: 'later' };
        if (!r) return;
        try { await a.safeMode(on, r.w === 'now'); S.st = await a.state(); paint(); T().toast(on ? (r.w === 'now' ? 'Restarting in Safe Mode…' : 'The next start is in Safe Mode') : 'The next start is normal again', '✓'); } catch (er) { T().toast(String(er.message || er), '!'); }
      }
    });
    side.addEventListener('change', (e) => {
      const t = e.target;
      if (t.classList.contains('un-restore')) S.restore = t.checked;
      if (t.classList.contains('un-blockwu')) S.blockWu = t.checked;
      if (t.classList.contains('un-unused')) { S.unused = t.checked; paint(); }
    });
    side.addEventListener('input', (e) => {
      if (e.target.classList.contains('un-q')) { S.q = e.target.value; box.querySelector('.un-r').innerHTML = drvRight(); }
      if (e.target.classList.contains('un-aq')) { S.aq = e.target.value; paint(); }
    });
    box.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.inf) { t.checked ? S.pick.add(t.dataset.inf) : S.pick.delete(t.dataset.inf); const b = box.querySelector('.un-remove'); b.disabled = !S.pick.size; b.textContent = `🗑 Remove ${S.pick.size || ''} ticked`; }
      if (t.dataset.lid) { t.checked ? S.lpick.add(t.dataset.lid) : S.lpick.delete(t.dataset.lid); const b = box.querySelector('.un-clean'); b.disabled = !S.lpick.size; b.textContent = `🧹 Remove ${S.lpick.size || ''}`; }
    });
    box.addEventListener('click', async (e) => {
      const t = e.target, a = api();
      if (t.closest('.un-reload')) return loadDrivers(true);
      if (t.closest('.un-tickold')) { (S.drivers || []).filter((d) => !d.used).forEach((d) => S.pick.add(d.inf)); return paint(); }
      if (t.closest('.un-remove')) return removeDrivers(null);
      if (t.closest('.un-backups')) return a && a.backups();
      if (t.closest('.un-run')) {
        if (!a) return T().toast('Only in the Windows app', '!');
        try { await a.run(S.app.id); T().toast('Its uninstaller opened — finish it, then press “Look for leftovers”', '▶'); } catch (er) { T().toast(String(er.message || er), '!'); }
        return;
      }
      if (t.closest('.un-scan')) {
        S.busy = 'Looking for leftovers…'; paint();
        try { S.left = a ? (await a.leftovers(S.app.id)).items : DEMO.left; } catch (er) { S.left = null; T().toast(String(er.message || er), '!'); }
        S.lpick = new Set((S.left || []).filter((x) => x.on).map((x) => x.id)); S.busy = ''; return paint();
      }
      if (t.closest('.un-clean')) {
        const n = S.lpick.size;
        const r = await T().ask(`Remove ${n} ${n === 1 ? 'leftover' : 'leftovers'}?`, [{ key: 'w', label: 'Folders and shortcuts go to the Recycle Bin (or are deleted with admin when Windows will not move them). Registry keys are saved to a .reg file first — double-click it to put them back.', value: 'go', options: [['go', 'Yes, remove them'], ['no', 'No']] }], 'Remove');
        if (!r || r.w !== 'go' || !a) return;
        S.busy = 'Removing…'; paint();
        try { const x = await a.clean(S.app.id, [...S.lpick]); T().toast(`Removed ${x.files} ${x.files === 1 ? 'folder or file' : 'folders and files'} and ${x.keys} registry ${x.keys === 1 ? 'key' : 'keys'}${x.note ? ' — ' + x.note : ''}`, '🧹'); S.left = (await a.leftovers(S.app.id)).items; S.lpick = new Set(S.left.filter((y) => y.on).map((y) => y.id)); }
        catch (er) { T().toast(String(er.message || er), '!'); }
        S.busy = ''; paint();
      }
    });
    paint(); S.sub === 'drv' ? loadDrivers() : loadApps();
  }
  function shown(on) { if (on && side) { S.sub === 'drv' ? loadDrivers() : loadApps(); } }
  (window.SoftTools = window.SoftTools || {}).ddu = { left, right, mount, shown };
})();
