/* =========================================================
   Gaming › Game stats › Player profiles
   Type your player name once; the book then asks that game's public stats service
   (gameprof.rs) and shows your numbers. Shown under the game on its own stats page,
   and for every supported game together on the "Player profiles" page.
   Games that share nothing (Call of Duty, Fortnite …) say so and open their stats page.
   ========================================================= */
(function () {
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = () => window.hawkzy && window.hawkzy.prof;
  const BF = [['pc', 'PC'], ['xbox', 'Xbox'], ['psn', 'PlayStation']];
  // id, name, which library games it belongs to, what to type, colour, badge, platforms or regions, extra field
  const GAMES = [
    { id: 'bf6', n: 'Battlefield 6', re: /battlefield.*(6|redsec)/i, ph: 'Your EA name', c: '#e8623a', s: 'BF', reg: BF },
    { id: 'bf2042', n: 'Battlefield 2042', re: /battlefield.*2042/i, ph: 'Your EA name', c: '#4fb6c9', s: '42', reg: BF },
    { id: 'bfv', n: 'Battlefield V', re: /battlefield.*(\bv\b|5)/i, ph: 'Your EA name', c: '#c9a24f', s: 'V', reg: BF },
    { id: 'bf1', n: 'Battlefield 1', re: /battlefield.*\b1\b/i, ph: 'Your EA name', c: '#b5653c', s: '1', reg: BF },
    { id: 'bf4', n: 'Battlefield 4', re: /battlefield.*4\b/i, ph: 'Your EA name', c: '#5f86b8', s: '4', reg: BF },
    { id: 'ow2', n: 'Overwatch 2', re: /overwatch/i, ph: 'BattleTag, like Name#1234', c: '#f39b2d', s: 'OW' },
    { id: 'dota2', n: 'Dota 2', re: /\bdota\b/i, ph: 'Friend ID (empty = your Steam account)', c: '#c8402c', s: 'D2', auto: true },
    { id: 'wow', n: 'World of Warcraft', re: /world of warcraft/i, ph: 'Character name', c: '#d9a520', s: 'W', reg: [['eu', 'Europe'], ['us', 'Americas'], ['kr', 'Korea'], ['tw', 'Taiwan']], extra: 'Realm, like Draenor' },
    { id: 'osrs', n: 'Old School RuneScape', re: /runescape/i, ph: 'Character name', c: '#a98a4a', s: 'RS' },
    { id: 'albion', n: 'Albion Online', re: /albion/i, ph: 'Character name', c: '#b0452f', s: 'AO', reg: [['eu', 'Europe'], ['us', 'Americas'], ['asia', 'Asia']] },
    { id: 'chess', n: 'Chess.com', re: /\bchess\b/i, ph: 'Your Chess.com name', c: '#7fa650', s: '♞' },
    { id: 'lichess', n: 'Lichess', re: /lichess/i, ph: 'Your Lichess name', c: '#8f8a80', s: '♘' },
    { id: 'tetrio', n: 'TETR.IO', re: /\btetr/i, ph: 'Your TETR.IO name', c: '#9a5fd0', s: 'T' }
  ];
  // games whose makers share nothing with other programs: said plainly, with a page to open
  const CLOSED = [
    { id: 'cod', n: 'Call of Duty', re: /call of duty|warzone|modern warfare|black ops/i, t: 'Activision closed its stats to other programs, so no app can read them for you. Your numbers are in the game under Combat Record. The book still shows your hours, and your Steam achievements if you play it on Steam.', b: 'Open callofduty.com' },
    { id: 'fortnite', n: 'Fortnite', re: /fortnite/i, t: 'Epic shares Fortnite stats only with approved sites. Tracker Network is one of them.', b: 'Open Fortnite Tracker' },
    { id: 'apex', n: 'Apex Legends', re: /apex legends/i, t: 'EA shares Apex stats only with approved sites. Tracker Network is one of them.', b: 'Open Apex Tracker' },
    { id: 'valorant', n: 'VALORANT', re: /valorant/i, t: 'Riot shares VALORANT stats only with sites you sign in to.', b: 'Open VALORANT Tracker' },
    { id: 'lol', n: 'League of Legends', re: /league of legends/i, t: 'Riot shares League stats only with approved sites, such as OP.GG.', b: 'Open OP.GG' }
  ];
  const me = load('twb-prof', {});              // id -> { name, extra, region, v (last answer) }
  const keep = () => save('twb-prof', me);
  const busy = {}, err = {};
  const of = (name) => GAMES.find((g) => g.re.test(name));
  const shut = (name) => CLOSED.find((g) => g.re.test(name));
  const big = (n) => (typeof n === 'number' ? n.toLocaleString('en-GB').replace(/,/g, ' ') : n);

  const sections = (v) => ((v && v.sections) || []).map((s) => `
    <div class="sub-h">${esc(s.title)}</div>
    ${(s.tiles || []).length ? `<div class="gs-tiles">${s.tiles.map((t) => `<div class="stat"><label>${esc(t[0])}</label><b title="${esc(t[1])}">${esc(t[1])}</b>${t[2] ? `<small>${esc(t[2])}</small>` : ''}</div>`).join('')}</div>` : ''}
    ${(s.lists || []).filter((l) => l.items.length).map((l) => `<div class="gs-lt">${esc(l.title)}</div><ul class="list gs-list">${l.items.map((i) => `<li><span class="txt">${esc(i[0])}</span><span class="badge">${esc(big(i[1]))}</span></li>`).join('')}</ul>`).join('')}
    ${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}`).join('');
  const opts = (list, v) => list.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('');

  function card(g) {
    const m = me[g.id] || {};
    const when = m.v ? `Checked ${new Date(m.v.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : g.auto ? 'Found by itself from your Steam account' : 'Type your player name once';
    return `<div class="pf-card" data-prof="${g.id}" style="--pc:${g.c}">
      <form class="pf-form"><span class="pf-badge">${g.s}</span><div class="pf-t"><b>${esc(g.n)}</b><small>${when}</small></div>
        <input class="wd-in pf-n" placeholder="${esc(g.ph)}" title="${esc(g.ph)}" maxlength="60" value="${esc(m.name || '')}" spellcheck="false">
        ${g.extra ? `<input class="wd-in pf-x" placeholder="${esc(g.extra)}" maxlength="40" value="${esc(m.extra || '')}" spellcheck="false">` : ''}
        ${g.reg ? `<select class="pf-r">${opts(g.reg, m.region || g.reg[0][0])}</select>` : ''}
        <button class="chip on pf-go" ${busy[g.id] ? 'disabled' : ''}>${busy[g.id] ? 'Asking…' : m.v ? 'Refresh' : 'Show'}</button>
        ${m.v || m.name ? '<button type="button" class="chip pf-del" title="Forget this name and its stats">×</button>' : ''}</form>
      ${err[g.id] ? `<div class="note warn">${esc(err[g.id])}</div>` : ''}${m.v ? `<div class="pf-out">${sections(m.v)}</div>` : ''}</div>`;
  }
  const closedCard = (c) => `<div class="pf-card shut" data-shut="${c.id}"><div class="pf-form"><div class="pf-t"><b>${esc(c.n)}</b><small>${esc(c.t)}</small></div><button type="button" class="chip pf-open">${esc(c.b)}</button></div></div>`;

  function wire(el, again) {
    const first = !el._prof; el._prof = again; if (!first) return;
    el.addEventListener('submit', async (e) => {
      const f = e.target.closest('.pf-form'); if (!f) return; e.preventDefault();
      const id = f.closest('[data-prof]').dataset.prof, g = GAMES.find((x) => x.id === id), v = (c) => { const i = f.querySelector(c); return i ? i.value.trim() : ''; };
      if (busy[id]) return;
      const old = me[id] || {}, now = { name: v('.pf-n'), extra: v('.pf-x'), region: v('.pf-r') };
      if (!now.name && !g.auto) { err[id] = 'Type your player name first.'; return el._prof(); }
      const same = old.name === now.name && old.extra === now.extra && old.region === now.region;
      me[id] = { ...now, v: same ? old.v : undefined }; keep();
      busy[id] = 1; delete err[id]; el._prof();
      try { if (!api()) throw 'Player profiles work in the app.'; const r = await api().get(id, now.name, now.extra, now.region); if (me[id]) { me[id].v = r; keep(); } }
      catch (x) { err[id] = String((x && x.message) || x); }
      delete busy[id]; el._prof();
    });
    el.addEventListener('click', (e) => {
      const d = e.target.closest('.pf-del'), o = e.target.closest('.pf-open');
      if (d) { const id = d.closest('[data-prof]').dataset.prof; delete me[id]; delete err[id]; keep(); el._prof(); }
      if (o && api()) api().open(o.closest('[data-shut]').dataset.shut);
    });
  }
  // under one game's own stats
  function under(el, name) {
    const g = of(name), c = !g && shut(name);
    if (!g && !c) { el.innerHTML = ''; return; }
    const draw = () => { el.innerHTML = g ? card(g) : closedCard(c); };
    wire(el, draw); draw();
  }
  // every game together
  function page(box) {
    box.innerHTML = `<section class="pane grow pf-page"><div class="pane-head"><h3>Player profiles</h3></div><div class="pane-body">
      <p class="tw-plain">Your stats from the games’ own servers or a public stats service. Only the name you type is sent, and only to that game’s service. Steam games, Last Epoch, Minecraft, Star Citizen and World of Warcraft are also read from this PC by themselves: choose the game on the left.</p><div class="pf-list"></div></div></section>`;
    const el = box.querySelector('.pf-list');
    const has = (g) => (me[g.id] && me[g.id].v ? 0 : 1), order = [...GAMES].sort((a, b) => has(a) - has(b));
    const draw = () => { el.innerHTML = order.map(card).join('') + '<div class="sub-h">Games that don’t share their stats</div>' + CLOSED.map(closedCard).join(''); };
    wire(el, draw); draw();
  }
  window.TwbProf = { under, page, of };
})();
