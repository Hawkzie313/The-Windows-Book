/* =========================================================
   THE WINDOWS BOOK — Windows snapshot for backups
   ---------------------------------------------------------
   Export: reads which Advanced tweaks are on and how the
   Settings chapter's switches are set, and keeps that list
   in the backup.
   Import: after the book restarts, asks once whether to put
   all of it on this Windows, then does the work by itself:
   restore point → tweaks → settings → restart if needed.
   ========================================================= */
(function () {
  const api = () => window.hawkzy || null;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SNAP = 'twb-win-snap', ASK = 'twb-win-snap-ask', RUN = 'twb-win-snap-run';

  // Settings sections worth carrying to another Windows (screens, sound devices, network adapters and
  // drives differ between PCs and are left out)
  const CATS = ['personal', 'privacy', 'power', 'update', 'display', 'sound', 'boot', 'security', 'firewall', 'features'];
  const SKIP = /^(res|hz|scale|hdr|dns|cat|wifioff|tray|fwrule|fwport|pf\w*):|^(out|inp|mute|micmute|vol|micvol|pause|pfsize|pfdrive|slidetime|shuffle|rename|wall|slideshow)$/;

  // every switch and choice a Settings section shows: id → { v, label, options, disabled }
  function rowsOf(r) {
    const out = {};
    (r && r.sections || []).forEach((s) => (s.rows || []).forEach((row) => {
      if ((row.k === 'toggle' || row.k === 'select') && row.id) out[row.id] = { v: row.value, label: row.label, options: row.options, disabled: !!row.disabled };
      if (row.k === 'list') (row.items || []).forEach((it) => { if (it.id && typeof it.value === 'boolean') out[it.id] = { v: it.value, label: it.title || it.id, disabled: !!it.disabled }; });
    }));
    return out;
  }
  const readCat = (c) => api().winset.read(c).then(rowsOf).catch(() => ({}));

  async function take() {
    const a = api(); if (!a || !a.tweaks || !a.winset) return null;
    const look = () => Promise.all([a.tweaks.state().catch(() => null), ...CATS.map(readCat)]);
    const [tw, ...cats] = await (a.cache ? a.cache.live(look) : look());      // a backup holds what Windows says now
    const defs = (window.HawkzyTweaks && window.HawkzyTweaks.TWEAKS) || [];
    const tweaks = {};
    const st = (tw && tw.state) || {};
    defs.forEach((d) => { if (d.kind !== 'action' && (st[d.id] === 'on' || st[d.id] === 'off')) tweaks[d.id] = st[d.id]; });
    const settings = [];
    CATS.forEach((c, i) => Object.entries(cats[i]).forEach(([id, r]) => {
      if (SKIP.test(id) || r.disabled || r.v === undefined || r.v === null) return;
      settings.push([c, id, r.v, r.label || id]);
    }));
    return { at: Date.now(), tweaks, settings };
  }

  /* ---------- what would change on this Windows ---------- */
  async function plan(snap, a) {
    const defs = (window.HawkzyTweaks && window.HawkzyTweaks.TWEAKS) || [];
    const byId = Object.fromEntries(defs.map((d) => [d.id, d]));
    const tw = await a.tweaks.state().catch(() => null);
    const st = (tw && tw.state) || {};
    const tweaks = {};
    Object.entries(snap.tweaks || {}).forEach(([id, want]) => {
      const d = byId[id], cur = st[id];
      if (!d || d.kind === 'action' || !cur || cur === 'na' || cur === want) return;
      if (want === 'off' && (d.kind === 'appx' || d.oneway)) return;   // a removed app can't be put back from here
      tweaks[id] = want === 'on';
    });
    const cats = [...new Set((snap.settings || []).map((x) => x[0]))];
    const now = Object.fromEntries(await Promise.all(cats.map(async (c) => [c, await readCat(c)])));
    const settings = [];
    (snap.settings || []).forEach(([c, id, v, label]) => {
      const r = now[c] && now[c][id];
      if (!r || r.disabled || r.v === v) return;
      if (r.options && !r.options.some((o) => String(o[0]) === String(v))) return;   // e.g. a power plan this PC doesn't have
      settings.push([c, id, v, label]);
    });
    return { tweaks, settings, byId };
  }

  /* ---------- the dialog: ask, then show the work as it happens ---------- */
  let open = false;
  function dialog(snap, auto, go) {   // go: the user already chose this (a restore of book and Windows, a profile switch) — start at once
    if (open || !snap) return; open = true;
    const a = api();
    const nT = Object.values(snap.tweaks || {}).filter((v) => v === 'on').length, nS = (snap.settings || []).length;
    const el = document.createElement('div');
    el.className = 'twb-ask ws-snap';
    const when = new Date(snap.at).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    el.innerHTML = `<div class="twb-ask-card" role="dialog" aria-modal="true" aria-label="Put your Windows settings back">
      <h3>${go === 'profile' ? 'Setting Windows up for this profile' : go ? 'Setting Windows up like your backup' : 'Put your Windows settings back?'}</h3>
      <p>Your backup from <b>${esc(when)}</b> also remembers how Windows was set up: <b>${nT} Advanced tweaks</b> that were on and <b>${nS} settings</b>
        (dark mode, taskbar, privacy, power, updates, security, Windows features…).</p>
      <p>Press <b>Yes, do it all</b> and the book makes a restore point, then switches everything to how it was. Windows will ask for admin permission a few times — press <b>Yes</b> each time.</p>
      <ul class="ws-steps"></ul>
      <div class="twb-ask-btns"><button class="chip twb-ask-no">${auto ? 'Not now' : 'Cancel'}</button><button class="gold-btn twb-ask-yes">Yes, do it all</button></div></div>`;
    document.body.appendChild(el);
    const steps = el.querySelector('.ws-steps'), btns = el.querySelector('.twb-ask-btns');
    const close = () => { el.remove(); open = false; };
    const step = (txt, cls = 'busy') => { const li = document.createElement('li'); li.className = cls; li.innerHTML = txt; steps.appendChild(li); return li; };
    const fin = (li, txt, cls = 'ok') => { li.className = cls; li.innerHTML = txt; };
    el.querySelector('.twb-ask-no').onclick = () => { localStorage.removeItem(ASK); close(); };
    el.querySelector('.twb-ask-yes').onclick = async () => {
      localStorage.removeItem(ASK);
      btns.innerHTML = '<span class="tool-note">Working — this can take a few minutes…</span>';
      el.querySelectorAll('p').forEach((p) => p.remove());
      let restart = 'none';
      const rank = { none: 0, explorer: 1, signout: 2, reboot: 3 };
      const need = (r) => { if (r && rank[r] > rank[restart]) restart = r; };
      try {
        let li;
        if (go !== 'profile') {
          li = step('Making a restore point…');
          const rp = await a.tweaks.run('restorepoint').catch((e) => ({ ok: false, msg: String(e.message || e) }));
          fin(li, rp && rp.ok ? 'Restore point made' : `Restore point skipped <small>${esc((rp && rp.msg) || '')}</small>`, rp && rp.ok ? 'ok' : 'warn');
        }

        li = step('Comparing with this Windows…');
        const p = await plan(snap, a);
        const nt = Object.keys(p.tweaks).length;
        fin(li, `${nt} tweak${nt === 1 ? '' : 's'} and ${p.settings.length} setting${p.settings.length === 1 ? '' : 's'} to change`);

        let failed = [];
        if (nt) {
          li = step(`Switching ${nt} Advanced tweak${nt === 1 ? '' : 's'}…`);
          const r = await a.tweaks.apply(p.tweaks).catch((e) => ({ results: Object.keys(p.tweaks).map((id) => ({ id, ok: false, msg: String(e.message || e) })) }));
          const res = (r && r.results) || [];
          const bad = res.filter((x) => !x.ok);
          res.filter((x) => x.ok).forEach((x) => need((p.byId[x.id] || {}).restart));
          failed = failed.concat(bad.map((x) => `${(p.byId[x.id] || {}).name || x.id}: ${x.msg || 'refused'}`));
          fin(li, `${res.length - bad.length} of ${nt} tweaks switched`, bad.length ? 'warn' : 'ok');
        }
        if (p.settings.length) {
          li = step(`Changing ${p.settings.length} Windows setting${p.settings.length === 1 ? '' : 's'}…`);
          const r = await a.winset.batch(p.settings.map((x) => [x[0], x[1], x[2]])).catch((e) => ({ results: p.settings.map((x) => ({ cat: x[0], id: x[1], ok: false, msg: String(e.message || e) })) }));
          const res = (r && r.results) || [];
          const bad = res.filter((x) => !x.ok);
          const lab = (x) => (p.settings.find((s) => s[0] === x.cat && s[1] === x.id) || [])[3] || x.id;
          if (res.some((x) => x.ok && (x.cat === 'features' || x.cat === 'security'))) need('reboot');
          if (res.some((x) => x.ok && x.cat === 'personal')) need('explorer');
          failed = failed.concat(bad.map((x) => `${lab(x)}: ${x.msg || 'refused'}`));
          fin(li, `${res.length - bad.length} of ${p.settings.length} settings changed`, bad.length ? 'warn' : 'ok');
        }
        if (failed.length) step(`<details><summary>${failed.length} could not be changed</summary>${failed.slice(0, 40).map((f) => `<div>${esc(f)}</div>`).join('')}</details>`, 'warn');
        const what = go === 'profile' ? 'this profile' : 'your backup';
        step(nt + p.settings.length ? `Done — Windows is set up like ${what}` : `Nothing to do — this Windows already matches ${what}`, 'ok');
      } catch (e) { step(esc(String(e.message || e)), 'bad'); }
      const txt = { reboot: 'Restart the PC now', signout: 'Sign out now', explorer: 'Restart Explorer now' }[restart];
      btns.innerHTML = `${txt ? `<span class="tool-note">Some changes finish after a ${restart === 'reboot' ? 'restart' : restart === 'signout' ? 'sign-out' : 'Explorer restart'}.</span>` : ''}
        <button class="chip ws-close">${txt ? 'Later' : 'Close'}</button>${txt ? `<button class="gold-btn ws-restart">${txt}</button>` : ''}`;
      btns.querySelector('.ws-close').onclick = close;
      const rb = btns.querySelector('.ws-restart');
      if (rb) rb.onclick = () => { a.tweaks.restart(restart).catch(() => {}); close(); };
    };
    if (go) el.querySelector('.twb-ask-yes').click();
  }

  function saved() { try { return JSON.parse(localStorage.getItem(SNAP) || 'null'); } catch { return null; } }

  window.TwbWinSnap = {
    take,
    saved,
    show: () => dialog(saved(), false),
    // after a restore the book restarts: ask once, as soon as the book is up
    check: () => {
      const a = api(); if (!a || !a.winset) return;
      // a profile switch: put back only what is different, and say nothing when Windows already matches
      const run = localStorage.getItem(RUN);
      if (run) {
        localStorage.removeItem(RUN);
        let snap = null; try { snap = JSON.parse(run); } catch {}
        if (snap) setTimeout(async () => { try { const p = await plan(snap, a); if (Object.keys(p.tweaks).length || p.settings.length) dialog(snap, true, 'profile'); } catch {} }, 1500);
        return;
      }
      const ask = localStorage.getItem(ASK);
      if (ask && saved()) setTimeout(() => dialog(saved(), true, ask === 'go'), 1200);
    }
  };
  if (document.readyState === 'complete') window.TwbWinSnap.check();
  else window.addEventListener('load', () => window.TwbWinSnap.check());
})();
