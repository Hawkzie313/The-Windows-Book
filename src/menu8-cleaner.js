/* =========================================================
   CHAPTER VIII — Advanced: File cleaner + Registry cleaner
   (engine: cleaner.js in the app core)
   Left page bar: Analyze / Run (files) · Scan / Fix (registry)
   Right page:    the items with sizes · the issues found
   ========================================================= */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const fmtB = (n) => { n = +n || 0; if (n < 1024) return n + ' B'; const u = ['KB', 'MB', 'GB', 'TB']; let i = -1; do { n /= 1024; i++; } while (n >= 1024 && i < 3); return n.toFixed(n < 10 ? 1 : 0) + ' ' + u[i]; };
  const procName = (p) => ({ 'chrome.exe': 'Chrome', 'msedge.exe': 'Edge', 'brave.exe': 'Brave', 'vivaldi.exe': 'Vivaldi', 'opera.exe': 'Opera', 'firefox.exe': 'Firefox',
    'discord.exe': 'Discord', 'steam.exe': 'Steam', 'steamwebhelper.exe': 'Steam', 'battle.net.exe': 'Battle.net', 'epicgameslauncher.exe': 'Epic', 'spotify.exe': 'Spotify', 'code.exe': 'VS Code' }[p] || p);
  const api = () => (window.hawkzy && window.hawkzy.cleaner) || null;

  const SECTIONS = [['files', 'Windows cleaner', 'Windows’ own leftovers, and the caches of the apps installed on this PC.'],
    ['registry', 'Registry cleaner', 'Leftovers pointing to files that are gone. Always backed up first.']];
  let rerender = () => {};

  /* ================= FILE CLEANER ================= */
  const F = { rules: [], groups: [], sel: null, res: {}, mode: '', busy: '', prog: null, open: {}, summary: '', err: '', tab: load('twb-clean-tab', 'windows'), sized: {} };
  const inTab = (r) => (r.tab || (r.group === 'Windows' || r.group === 'System' ? 'windows' : 'apps')) === F.tab && r.present !== false;
  const tabRules = () => F.rules.filter(inTab);
  const tabSel = () => [...F.sel].filter((id) => { const r = F.rules.find((x) => x.id === id); return r && inTab(r); });
  // sizes of every item in the tab, without deleting anything, as soon as the tab opens
  async function sizeTab() {
    const a = api(); if (!a || F.busy || F.sized[F.tab]) return;
    F.sized[F.tab] = true; F.busy = 'size'; F.prog = { pct: 0 }; rerender();
    try { const r = await a.analyze(tabRules().map((x) => x.id)); Object.assign(F.res, r.results || {}); F.mode = F.mode || 'analyze'; } catch {}
    F.busy = ''; F.prog = null; rerender();
  }
  async function loadRules() {
    const a = api(); if (!a) { F.err = 'The cleaner only works in the Windows app.'; return rerender(); }
    try {
      const r = await a.rules(); F.rules = r.rules; F.groups = r.groups;
      const saved = load('twb-clean-sel', null);
      F.sel = new Set(saved ? saved.filter((id) => F.rules.some((x) => x.id === id)) : F.rules.filter((x) => x.def).map((x) => x.id));
      if (!r.windows) F.err = 'The cleaner only works on Windows.';
    } catch (e) { F.err = String(e.message || e); }
    rerender();
  }
  const keepSel = () => save('twb-clean-sel', [...F.sel]);
  const groupsShown = () => [...new Set(tabRules().map((r) => r.group))];

  function filesRight() {
    if (!F.rules.length) return `<div class="adv-note">${esc(F.err || 'Loading…')}</div>`;
    if (!F.sized[F.tab]) setTimeout(sizeTab, 0);
    const all = tabRules();
    const tot = all.reduce((a, r) => { const x = F.res[r.id]; if (x) { a.b += +x.bytes || 0; a.f += +x.files || 0; } return a; }, { b: 0, f: 0 });
    const head = F.summary ? `<div class="cl-sum ${F.mode}">${F.summary}</div>`
      : `<div class="cl-sum">${F.tab === 'apps' ? 'Only apps that are installed on this PC are shown. ' : ''}Tick what to clean and press <b>Run Cleaner</b>. Sizes show what each item takes now.</div>`;
    const tabs = `<div class="cl-tabs"><button class="cl-tab ${F.tab === 'windows' ? 'on' : ''}" data-t="windows"><b>⊞ Windows</b><small>Windows itself</small></button><button class="cl-tab ${F.tab === 'apps' ? 'on' : ''}" data-t="apps"><b>▣ Apps</b><small>${new Set(F.rules.filter((r) => r.tab === 'apps' && r.present !== false).map((r) => r.group)).size} installed apps</small></button>
      <span class="cl-tot">${F.busy === 'size' ? 'Measuring…' : tot.b ? `<b>${fmtB(tot.b)}</b><small>${tot.f.toLocaleString()} files in this tab</small>` : ''}</span></div>`;
    if (!all.length) return tabs + `<div class="cl-empty">${F.tab === 'apps' ? 'No apps with something to clean were found.' : 'Nothing to show.'}</div>`;
    return `${tabs}${head}
      <section class="pane grow"><div class="pane-body cl-list">${groupsShown().map((g) => {
        const rs = tabRules().filter((r) => r.group === g);
        const on = rs.filter((r) => F.sel.has(r.id)).length;
        const gb = rs.reduce((s, r) => s + (F.res[r.id] ? +F.res[r.id].bytes || 0 : 0), 0);
        const gf = rs.reduce((s, r) => s + (F.res[r.id] ? +F.res[r.id].files || 0 : 0), 0);
        return `<div class="cl-group">
          <label class="cl-gh"><input type="checkbox" class="cl-gcb" data-g="${esc(g)}" ${on === rs.length ? 'checked' : ''}><span class="cl-box ${on && on < rs.length ? 'part' : ''}"></span>
            <b>${esc(g)}</b>${g === 'System' ? '<span class="tw-b">Admin</span>' : ''}<span class="cl-size">${gb ? fmtB(gb) + `<small>${gf.toLocaleString()} files</small>` : ''}</span></label>
          ${rs.map((r) => {
            const x = F.res[r.id];
            const blocked = x && x.blocked && x.blocked.length ? `Close ${[...new Set(x.blocked.map(procName))].join(', ')} first` : '';
            const size = !x ? '' : blocked ? `<span class="cl-blk">${esc(blocked)}</span>`
              : x.error ? '<span class="cl-blk">Failed</span>' : x.unknown ? '<span class="cl-q">—</span>' : x.done && !x.bytes ? '<span class="cl-ok">✓</span>'
                : `${fmtB(x.bytes)}${x.files ? `<small>${x.files.toLocaleString()} files${x.skipped ? ` · ${x.skipped} in use` : ''}</small>` : ''}`;
            return `<div class="cl-row ${F.open[r.id] ? 'open' : ''} ${F.sel.has(r.id) ? '' : 'off'}" data-id="${esc(r.id)}">
              <label class="cl-rl"><input type="checkbox" class="cl-cb" ${F.sel.has(r.id) ? 'checked' : ''}><span class="cl-box"></span>
                <span class="cl-name">${esc(r.name)}${r.warn ? ' <i class="cl-warn" title="' + esc(r.warn) + '">!</i>' : ''}</span></label>
              <span class="cl-size">${size}</span>
              <button class="tw-more cl-more" title="Explain">${F.open[r.id] ? '−' : '?'}</button>
              <div class="cl-info">${esc(r.desc)}${r.warn ? `<br><b>Note:</b> ${esc(r.warn)}` : ''}${r.closes.length ? `<br><small>Needs ${esc([...new Set(r.closes.map(procName))].join(', '))} closed.</small>` : ''}</div>
            </div>`;
          }).join('')}
        </div>`;
      }).join('')}</div></section>
      ${F.mode && total ? '' : ''}`;
  }
  function filesBar() {
    const n = F.sel ? tabSel().length : 0;
    const admin = F.rules.some((r) => r.admin && F.sel && F.sel.has(r.id) && inTab(r));
    const msg = F.busy ? `<b>${F.busy === 'run' ? 'Cleaning…' : F.busy === 'size' ? 'Measuring…' : 'Analyzing…'}</b><small>${esc((F.prog && F.prog.name) || '')}</small>`
      : `<b>${n} item${n === 1 ? '' : 's'} ticked</b><small>${admin ? 'System items ask for admin once' : 'Nothing is deleted until you press Run Cleaner'}</small>`;
    return { msg, buttons: `<button class="chip cl-an" ${F.busy || !n ? 'disabled' : ''}>Analyze</button><button class="gold-btn cl-go" ${F.busy || !n ? 'disabled' : ''}>${F.armed ? 'Click again to clean' : 'Run Cleaner'}</button>`,
      quick: `<button class="chip cl-def">Default items</button><button class="chip cl-none">Tick none</button>`, prog: F.busy && F.prog ? F.prog.pct : null };
  }
  async function filesDo(kind) {
    const a = api(); if (!a || F.busy) return;
    if (kind === 'run' && !F.armed) { F.armed = true; rerender(); clearTimeout(F.armT); F.armT = setTimeout(() => { F.armed = false; rerender(); }, 4000); return; }
    F.armed = false; F.busy = kind; F.prog = { pct: 0 }; rerender();
    let r; try { r = await (kind === 'run' ? a.run(tabSel()) : a.analyze(tabSel())); } catch (e) { r = { error: String(e.message || e) }; }
    F.busy = ''; F.prog = null;
    if (r.error) { F.summary = `<span class="neg">${esc(r.error)}</span>`; return rerender(); }
    Object.assign(F.res, r.results || {}); F.mode = kind;
    const vals = Object.values(r.results || {});
    const bytes = vals.reduce((s, x) => s + (+x.bytes || 0), 0);
    const blocked = [...new Set(vals.flatMap((x) => x.blocked || []).map(procName))];
    const failed = vals.filter((x) => x.error).length;
    F.summary = kind === 'run'
      ? `<b>Cleaned ${fmtB(bytes)}</b>${blocked.length ? ` · skipped while open: ${esc(blocked.join(', '))}` : ''}${failed ? ` · <span class="neg">${failed} failed</span>` : ''}`
      : `<b>${fmtB(bytes)} can be freed</b>${blocked.length ? ` · close ${esc(blocked.join(', '))} to clean those too` : ''}`;
    if (kind === 'run') { F.sized[F.tab] = false; return sizeTab(); }
    rerender();
  }

  /* ================= REGISTRY CLEANER ================= */
  const G = { cats: [], on: null, issues: null, sel: new Set(), busy: '', summary: '', backups: [], err: '', showBk: false };
  async function loadReg() {
    const a = api(); if (!a) { G.err = 'The registry cleaner only works in the Windows app.'; return rerender(); }
    try { G.cats = (await a.regCats()).cats; G.on = new Set(load('twb-reg-cats', G.cats.map((c) => c[0]))); G.backups = await a.regBackups(); } catch (e) { G.err = String(e.message || e); }
    rerender();
  }
  function regRight() {
    if (!G.cats.length) return `<div class="adv-note">${esc(G.err || 'Loading…')}</div>`;
    const byCat = {}; (G.issues || []).forEach((i) => (byCat[i.cat] ||= []).push(i));
    return `
      <div class="cl-sum ${G.issues ? 'analyze' : ''}">${G.summary || 'Choose what to look for, then press <b>Scan for issues</b>. Nothing changes until you press Fix — and a backup is always made first.'}</div>
      <div class="rg-cats">${G.cats.map(([k, name, d]) => `<button class="rg-cat ${G.on.has(k) ? 'on' : ''}" data-k="${k}" title="${esc(d)}">${esc(name)}${byCat[k] ? ` <b>${byCat[k].length}</b>` : ''}</button>`).join('')}</div>
      <section class="pane grow"><div class="pane-body cl-list">${
        G.issues === null ? '<div class="cl-empty">No scan yet.</div>'
          : !G.issues.length ? '<div class="cl-empty">✓ No issues found.</div>'
            : G.cats.filter(([k]) => byCat[k]).map(([k, name]) => {
              const list = byCat[k], on = list.filter((i) => G.sel.has(i.id)).length;
              return `<div class="cl-group">
                <label class="cl-gh"><input type="checkbox" class="rg-gcb" data-k="${k}" ${on === list.length ? 'checked' : ''}><span class="cl-box ${on && on < list.length ? 'part' : ''}"></span><b>${esc(name)}</b><span class="cl-size">${list.length}</span></label>
                ${list.map((i) => `<div class="cl-row rg-row" data-id="${i.id}">
                  <label class="cl-rl"><input type="checkbox" class="rg-cb" ${G.sel.has(i.id) ? 'checked' : ''}><span class="cl-box"></span>
                    <span class="cl-name">${esc(i.what)}<small>${esc(i.why)}</small><small class="rg-where">${esc(i.where)}</small></span></label>
                  ${i.root === 'HKLM' ? '<span class="tw-b">Admin</span>' : ''}<button class="chip rg-ign" title="Never show this one again">Ignore</button>
                </div>`).join('')}
              </div>`;
            }).join('')}</div></section>
      <div class="rg-bk">
        <button class="chip rg-bkt">${G.showBk ? '▾' : '▸'} Backups (${G.backups.length})</button>
        <button class="chip rg-bko">Open folder</button>
        ${G.showBk ? `<ul class="list rg-bkl">${G.backups.length ? G.backups.map((b) => `<li><span class="txt">${esc(b.name.replace(/\.reg$/i, ''))}<small>${b.kb} KB</small></span><button class="chip rg-res" data-n="${esc(b.name)}">${G.restoreArm === b.name ? 'Click again' : 'Restore'}</button></li>`).join('') : '<li class="empty">No backups yet</li>'}</ul>` : ''}
      </div>`;
  }
  function regBar() {
    const n = G.sel.size, admin = (G.issues || []).some((i) => i.root === 'HKLM' && G.sel.has(i.id));
    const msg = G.busy ? `<b>${G.busy === 'fix' ? 'Backing up and fixing…' : 'Scanning the registry…'}</b><small>${G.busy === 'fix' && admin ? 'Accept the Windows admin prompt' : 'This takes a few seconds'}</small>`
      : G.issues ? `<b>${n} of ${G.issues.length} selected</b><small>${admin ? 'Some need admin · ' : ''}A .reg backup is made first</small>` : `<b>Not scanned yet</b><small>Scanning changes nothing</small>`;
    return { msg, buttons: `<button class="chip rg-scan" ${G.busy || !G.on || !G.on.size ? 'disabled' : ''}>Scan for issues</button><button class="gold-btn rg-fix" ${G.busy || !n ? 'disabled' : ''}>${G.armed ? 'Click again to fix' : `Fix selected${n ? ` (${n})` : ''}`}</button>`,
      quick: `<button class="chip rg-all" ${G.issues && G.issues.length ? '' : 'disabled'}>Select all</button><button class="chip rg-none">Select none</button>` };
  }
  async function regDo(kind) {
    const a = api(); if (!a || G.busy) return;
    if (kind === 'fix' && !G.armed) { G.armed = true; rerender(); clearTimeout(G.armT); G.armT = setTimeout(() => { G.armed = false; rerender(); }, 4000); return; }
    G.armed = false; G.busy = kind; rerender();
    try {
      if (kind === 'scan') {
        const r = await a.regScan([...G.on]);
        if (r.error) G.summary = `<span class="neg">${esc(r.error)}</span>`;
        else { G.issues = r.issues; G.sel = new Set(r.issues.map((i) => i.id)); G.summary = r.issues.length ? `<b>${r.issues.length} issue${r.issues.length > 1 ? 's' : ''} found</b> · tick what to fix` : '<b>No issues found</b> · your registry is tidy'; }
      } else {
        const r = await a.regFix([...G.sel]);
        if (r.error) G.summary = `<span class="neg">${esc(r.error)}</span>`;
        else {
          const ok = new Set((r.results || []).filter((x) => x.ok).map((x) => x.id));
          G.issues = (G.issues || []).filter((i) => !ok.has(i.id)); G.sel = new Set([...G.sel].filter((id) => !ok.has(id)));
          G.summary = `<b>Fixed ${r.fixed}</b>${r.failed ? ` · <span class="neg">${r.failed} could not be fixed</span>` : ''} · backup saved: ${esc(r.backup)}`;
          G.backups = await a.regBackups();
        }
      }
    } catch (e) { G.summary = `<span class="neg">${esc(String(e.message || e))}</span>`; }
    G.busy = ''; rerender();
  }

  /* ================= hooks used by menu8 ================= */
  function renderRight(box, sec) {
    if (sec === 'files' && !F.rules.length && !F.err && !F.loading) { F.loading = true; loadRules(); }
    if (sec === 'registry' && !G.cats.length && !G.err && !G.loading) { G.loading = true; loadReg(); }
    const s = SECTIONS.find((x) => x[0] === sec);
    const scroll = box.querySelector('.cl-list') ? box.querySelector('.cl-list').scrollTop : 0;
    box.innerHTML = `<div class="lib-head"><span class="chap-num">Cleaner</span><h2 class="chap-title small">${esc(s[1])}</h2><div class="adv-sub">${esc(s[2])}</div>${sec === 'registry' ? '' : '<div class="adv-ed">Admin only for Windows’ own folders</div>'}</div>
      ${sec === 'files' ? filesRight() : regRight()}`;
    if (box.querySelector('.cl-list')) box.querySelector('.cl-list').scrollTop = scroll;
  }
  function renderBar(pend, go, quick, sec) {
    const b = sec === 'files' ? filesBar() : regBar();
    pend.innerHTML = b.msg + (b.prog != null ? `<div class="cl-prog"><i style="width:${Math.max(3, b.prog)}%"></i></div>` : '');
    go.innerHTML = b.buttons;
    quick.innerHTML = b.quick;
  }
  function onClick(e, sec) {
    const t = e.target;
    if (sec === 'files') {
      if (t.closest('.cl-an')) return filesDo('analyze');
      if (t.closest('.cl-go')) return filesDo('run');
      const tb = t.closest('.cl-tab'); if (tb && !F.busy) { F.tab = tb.dataset.t; save('twb-clean-tab', F.tab); F.summary = ''; return rerender(); }
      if (t.closest('.cl-def')) { tabRules().forEach((r) => (r.def ? F.sel.add(r.id) : F.sel.delete(r.id))); keepSel(); return rerender(); }
      if (t.closest('.cl-none')) { tabRules().forEach((r) => F.sel.delete(r.id)); keepSel(); return rerender(); }
      const more = t.closest('.cl-more'); if (more) { const id = more.closest('.cl-row').dataset.id; F.open[id] = !F.open[id]; return rerender(); }
    } else {
      if (t.closest('.rg-scan')) return regDo('scan');
      if (t.closest('.rg-fix')) return regDo('fix');
      if (t.closest('.rg-all')) { G.sel = new Set((G.issues || []).map((i) => i.id)); return rerender(); }
      if (t.closest('.rg-none')) { G.sel = new Set(); return rerender(); }
      const c = t.closest('.rg-cat'); if (c && !G.busy) { const k = c.dataset.k; G.on.has(k) ? G.on.delete(k) : G.on.add(k); save('twb-reg-cats', [...G.on]); return rerender(); }
      const ig = t.closest('.rg-ign'); if (ig) { const id = ig.closest('.rg-row').dataset.id; api() && api().regIgnore(id); G.issues = G.issues.filter((i) => i.id !== id); G.sel.delete(id); return rerender(); }
      if (t.closest('.rg-bkt')) { G.showBk = !G.showBk; return rerender(); }
      if (t.closest('.rg-bko')) return api() && api().regOpenBackups();
      const rs = t.closest('.rg-res');
      if (rs) {
        const n = rs.dataset.n;
        if (G.restoreArm !== n) { G.restoreArm = n; rerender(); setTimeout(() => { if (G.restoreArm === n) { G.restoreArm = ''; rerender(); } }, 4000); return; }
        G.restoreArm = ''; G.busy = 'restore'; rerender();
        api().regRestore(n).then((r) => { G.summary = r.ok ? `<b>Restored</b> ${esc(n)}` : `<span class="neg">${esc(r.error)}</span>`; }).catch(() => {}).finally(() => { G.busy = ''; rerender(); });
      }
    }
  }
  function onChange(e, sec) {
    const t = e.target;
    if (sec === 'files') {
      if (t.classList.contains('cl-cb')) { const id = t.closest('.cl-row').dataset.id; t.checked ? F.sel.add(id) : F.sel.delete(id); keepSel(); return rerender(); }
      if (t.classList.contains('cl-gcb')) { tabRules().filter((r) => r.group === t.dataset.g).forEach((r) => (t.checked ? F.sel.add(r.id) : F.sel.delete(r.id))); keepSel(); return rerender(); }
    } else {
      if (t.classList.contains('rg-cb')) { const id = t.closest('.rg-row').dataset.id; t.checked ? G.sel.add(id) : G.sel.delete(id); return rerender(); }
      if (t.classList.contains('rg-gcb')) { (G.issues || []).filter((i) => i.cat === t.dataset.k).forEach((i) => (t.checked ? G.sel.add(i.id) : G.sel.delete(i.id))); return rerender(); }
    }
  }
  const a0 = () => window.hawkzy && window.hawkzy.cleaner;
  if (a0()) { a0().onProgress((p) => { if (F.busy) { F.prog = p; rerender(); } }); }

  window.HawkzyCleaner = { SECTIONS, isCleaner: (k) => SECTIONS.some((s) => s[0] === k), renderRight, renderBar, onClick, onChange, setRerender: (fn) => { rerender = fn; } };
})();
