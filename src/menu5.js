/* =========================================================
   MENU FIVE — Gaming Tools
   Profit split · Dice · Armoury · Names · DPS  (the Timer moved to Handy Tools)
   ========================================================= */
(function () {
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const num = (v) => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const fmt = (n, d = 0) => (isFinite(n) ? n.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: 0 }) : '—');
  const rnd = (max) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % max; };
  const pick = (arr) => arr[rnd(arr.length)];
  const copy = (t, el) => navigator.clipboard && navigator.clipboard.writeText(t).then(() => {
    if (!el) return; el.classList.add('copied'); setTimeout(() => el.classList.remove('copied'), 900);
  }).catch(() => {});

  const TOOLS = [
    ['profit', '⚖︎', 'Profit'], ['dice', '◆', 'Dice'], ['armoury', '⛨︎', 'Armoury'],
    ['names', '✎︎', 'Names'], ['dps', '⚔︎', 'DPS'], ['map', '⌖', 'Map'], ['wiki', '❡', 'Wiki'],
    ['mods', '❖', 'Mods'], ['repair', '✚', 'Game repair']
  ];
  let tool = load('hawkzy-gt-tool', 'profit');
  let L = null, R = null;

  /* =======================================================
     PROFIT SPLIT — game presets, split modes, cuts, rounding and past splits
     ======================================================= */
  // [game, currency, usual costs, usual cuts (% off the top), split mode]
  const PF_GAMES = [
    ['Star Citizen', 'aUEC', ['Fuel', 'Repairs & rearm', 'Cargo bought', 'Refinery fee', 'Insurance claims'], ['Org cut'], 'equal'],
    ['World of Warcraft', 'gold', ['Repairs', 'Consumables', 'Enchants & gems'], ['Auction house cut', 'Guild bank'], 'equal'],
    ['Diablo IV', 'gold', ['Repairs', 'Masterworking', 'Tempering', 'Gambling'], [], 'equal'],
    ['Diablo III', 'gold', ['Repairs', 'Crafting'], [], 'equal'],
    ['Diablo II', 'runes', ['Gambling', 'Keys'], [], 'equal'],
    ['Path of Exile 2', 'Exalted Orbs', ['Waystones', 'Tablets', 'Currency used'], [], 'equal'],
    ['Path of Exile', 'Divine Orbs', ['Maps', 'Scarabs', 'Sextants'], [], 'equal'],
    ['EVE Online', 'ISK', ['Ships lost', 'Fuel', 'Ammo'], ['Corp tax', 'Sales tax', 'Broker fee'], 'shares'],
    ['Elite Dangerous', 'Cr', ['Rebuy', 'Fuel', 'Limpets'], [], 'equal'],
    ['GTA Online', 'GTA$', ['Setup costs', 'Supplies', 'Repairs'], [], 'percent'],
    ['Sea of Thieves', 'gold', ['Supplies'], [], 'equal'],
    ['Albion Online', 'silver', ['Repairs', 'Food & potions', 'Gear lost'], ['Market tax'], 'equal'],
    ['Old School RuneScape', 'gp', ['Supplies', 'Deaths'], [], 'equal'],
    ['Lost Ark', 'gold', ['Honing mats'], ['Auction house cut'], 'equal'],
    ['Final Fantasy XIV', 'gil', ['Repairs', 'Food & potions'], ['Market tax'], 'equal'],
    ['Escape from Tarkov', '₽', ['Gear lost', 'Insurance', 'Meds & ammo'], ['Flea market fee'], 'time'],
    ['Destiny 2', 'Glimmer', ['Upgrade materials'], [], 'equal'],
    ['Conan Exiles', 'gold coins', ['Food & drink', 'Repairs', 'Thrall food', 'Arrows & bombs'], ['Clan chest'], 'equal'],
    ['Other game', '', [], [], 'equal']
  ];
  // the five main games first, each with what you usually do together: [activity, costs, cuts, split mode, a tip]
  const PF_MAIN = [['Star Citizen', 'SC'], ['World of Warcraft', 'WoW'], ['Diablo IV', 'D4'], ['Path of Exile 2', 'PoE2'], ['Conan Exiles', 'Conan']];
  const PF_ACTS = {
    'Star Citizen': [
      ['Cargo hauling', ['Cargo bought', 'Fuel'], [], 'equal', 'The cargo money goes back to whoever bought it: set "Paid by" on the cargo cost.'],
      ['Mining', ['Refinery fee', 'Fuel', 'Repairs & rearm'], [], 'shares', 'Give the ship owner and the pilot a bigger share (e.g. 1.5) — miners on foot 1.'],
      ['Salvage', ['Fuel', 'Repairs & rearm'], [], 'shares', 'Scrapers and the RMC/CM sellers often get one share each.'],
      ['Bounty hunting', ['Repairs & rearm', 'Fuel', 'Insurance claims'], [], 'equal', 'Mission payouts are shared out by the one who accepted the contract.'],
      ['Org operation', ['Fuel', 'Repairs & rearm', 'Insurance claims'], [['Org cut', '10']], 'time', 'Split by time played: people join and leave during big operations.']],
    'World of Warcraft': [
      ['GDKP raid', ['Repairs', 'Consumables'], [['Organiser cut', '10']], 'equal', 'The pot is the gold paid for loot; the organiser’s cut comes off the top.'],
      ['Boost / carry sale', ['Repairs', 'Consumables'], [['Advertiser cut', '15'], ['Guild bank', '5']], 'shares', 'Boosters 1 share; the one who sold the run gets the advertiser cut.'],
      ['Gathering farm', ['Consumables', 'Enchants & gems'], [['Auction house cut', '5']], 'time', 'Herbs and ore sold on the auction house: the AH keeps 5 %.'],
      ['Mythic+ / dungeon run', ['Repairs', 'Consumables'], [], 'equal', ''],
      ['Crafting orders', ['Materials'], [], 'percent', 'The crafter usually keeps the commission; split the rest by what each put in.']],
    'Diablo IV': [
      ['Helltide farm', ['Repairs'], [], 'equal', ''],
      ['The Pit push', ['Masterworking', 'Repairs'], [], 'equal', ''],
      ['Boss carries (sold)', ['Summoning materials', 'Repairs'], [], 'shares', 'The one who brings the summoning materials gets them back on top: set "Paid by".'],
      ['Gambling & trading', ['Gambling', 'Tempering'], [], 'percent', '']],
    'Path of Exile 2': [
      ['Mapping', ['Waystones', 'Tablets', 'Currency used'], [], 'equal', ''],
      ['Juiced maps (Breach, Delirium)', ['Waystones', 'Tablets', 'Splinters', 'Currency used'], [], 'shares', 'Whoever juices the maps gets the materials back: set "Paid by".'],
      ['Boss carries (sold)', ['Boss fragments'], [], 'shares', ''],
      ['Crafting & flipping', ['Currency used'], [['Trade fee', '']], 'percent', '']],
    'Conan Exiles': [
      ['Thrall hunting', ['Food & drink', 'Thrall food', 'Repairs'], [], 'equal', 'Thralls themselves can’t be split — note who gets which, and split the coins.'],
      ['Purge', ['Repairs', 'Arrows & bombs', 'Food & drink'], [['Clan chest', '10']], 'equal', ''],
      ['Resource run', ['Food & drink', 'Repairs'], [], 'time', 'Split by time played on long farming runs.'],
      ['Dungeon run', ['Food & drink', 'Repairs', 'Arrows & bombs'], [], 'equal', ''],
      ['Trading with other clans', ['Repairs'], [['Clan chest', '']], 'percent', '']]
  };
  const PF_MODES = [['equal', 'Equal shares'], ['shares', 'By shares (1, ½ …)'], ['percent', 'By percent'], ['time', 'By time played']];
  const PF_ROUND = [['0', 'No rounding'], ['1', 'Whole numbers'], ['10', 'Tens'], ['100', 'Hundreds'], ['1000', 'Thousands'], ['10000', 'Ten thousands']];
  const PF_W = { shares: ['Shares', '1'], percent: ['%', ''], time: ['Minutes', ''] };
  const pfDefault = () => ({ game: 'Star Citizen', reward: '', unit: 'aUEC', mode: 'equal', round: '0',
    costs: [{ id: uid(), label: 'Fuel', amount: '', by: '' }], fees: [],
    players: [{ id: uid(), name: 'Player 1', w: '' }, { id: uid(), name: 'Player 2', w: '' }], hist: [] });
  let pf = { ...pfDefault(), ...(load('hawkzy-pf', null) || {}) };
  pf.fees = pf.fees || []; pf.hist = pf.hist || []; pf.mode = pf.mode || 'equal'; pf.round = pf.round || '0';

  const pfLeft = () => `
    <section class="pane">
      <div class="pane-head"><h3>Reward</h3></div>
      <div class="pane-body">
        <div class="frm two">
          <label>Game<select class="pf-game">${PF_MAIN.map(([g]) => `<option value="${esc(g)}">★ ${esc(g)}</option>`).join('')}<option disabled>──────────</option>${PF_GAMES.filter(([g]) => !PF_MAIN.some(([m]) => m === g)).map(([g]) => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select></label>
          <label>Currency<input class="pf-unit" placeholder="aUEC"></label>
        </div>
        <div class="pf-mains" role="group" aria-label="Main games">${PF_MAIN.map(([g, sh]) => `<button class="chip pf-main" data-g="${esc(g)}" title="${esc(g)}">${esc(sh)}</button>`).join('')}</div>
        <div class="pf-acts"></div>
        <div class="frm two">
          <label>Total reward<input class="pf-reward big-in" inputmode="decimal" placeholder="0"></label>
          <label>Split<select class="pf-mode">${PF_MODES.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
        </div>
        <div class="frm two">
          <label>Round payouts<select class="pf-round">${PF_ROUND.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
          <label>Time it took<span class="pf-time"><input class="pf-h num-in" inputmode="numeric" placeholder="0" title="Hours"><i>h</i><input class="pf-m num-in" inputmode="numeric" placeholder="0" title="Minutes"><i>min</i></span></label>
        </div>
        <div class="pf-tip muted-s"></div>
      </div>
    </section>
    <section class="pane">
      <div class="pane-head"><h3>Cuts off the top</h3><span class="pf-feesum muted-s"></span></div>
      <div class="pane-body"><div class="rows pf-fees"></div>
        <button class="chip add-line pf-addfee">+ Add cut</button>
        <div class="note">A percent taken from the reward before the split: an org or guild cut, a market tax, a sales fee.</div>
      </div>
    </section>
    <section class="pane grow">
      <div class="pane-head"><h3>Costs</h3><span class="pf-costsum muted-s"></span></div>
      <div class="pane-body"><div class="rows pf-costs"></div>
        <div class="pf-quick"></div>
        <button class="chip add-line pf-addcost">+ Add cost</button>
        <div class="note">Pick who paid a cost and they get it back on top of their share. "Pool" costs just come off the top.</div>
      </div>
    </section>`;

  const pfRight = () => `
    <section class="pane">
      <div class="pane-head"><h3>Crew</h3>
        <div class="stepper"><button class="ico pf-minus">−</button><b class="pf-count"></b><button class="ico pf-plus">+</button></div>
      </div>
      <div class="pane-body"><div class="rows pf-players"></div><div class="note pf-wnote"></div></div>
    </section>
    <section class="pane grow">
      <div class="pane-head"><h3>Split</h3><span class="pf-btns"><button class="chip pf-keep" title="Keep this split in Past splits">Save</button> <button class="chip pf-copy">Copy as text</button></span></div>
      <div class="pane-body">
        <div class="stats pf-stats"></div>
        <div class="sub-h">Payouts</div>
        <div class="pf-pay"></div>
        <div class="pf-total"></div>
        <div class="sub-h">Past splits <span class="pf-histsum muted-s"></span></div>
        <div class="pf-hist"></div>
      </div>
    </section>`;

  function pfCalc() {
    const reward = num(pf.reward);
    const fees = pf.fees.map((f) => ({ ...f, amt: reward * num(f.pct) / 100 }));
    const feeSum = fees.reduce((a, f) => a + f.amt, 0);
    const costs = pf.costs.reduce((a, c) => a + num(c.amount), 0);
    const n = Math.max(1, pf.players.length);
    const net = reward - feeSum - costs;
    const ws = pf.players.map((p) => (pf.mode === 'equal' ? 1 : Math.max(0, num(p.w === '' && pf.mode === 'shares' ? 1 : p.w))));
    let wsum = ws.reduce((a, b) => a + b, 0);
    const w = wsum > 0 ? ws : pf.players.map(() => 1); if (wsum <= 0) wsum = n;
    const step = +pf.round || 0;
    let pay = pf.players.map((p, i) => {
      const refund = pf.costs.filter((c) => c.by === p.id).reduce((a, c) => a + num(c.amount), 0);
      let share = net * w[i] / wsum;
      if (step && net > 0) share = Math.floor(share / step) * step;
      return { ...p, refund, share, pct: w[i] / wsum * 100 };
    });
    // what rounding left over goes to the first player (the one who runs the split)
    const left = step && net > 0 ? net - pay.reduce((a, p) => a + p.share, 0) : 0;
    if (left > 0 && pay[0]) pay[0].share += left, pay[0].extra = left;
    pay = pay.map((p) => ({ ...p, total: p.share + p.refund }));
    const pctSum = pf.mode === 'percent' ? ws.reduce((a, b) => a + b, 0) : 100;
    const hours = Math.max(0, num(pf.hours)) + Math.max(0, num(pf.mins)) / 60;
    return { reward, fees, feeSum, costs, net, share: net / n, n, pay, hours, perShare: net / wsum, wsum, sum: pay.reduce((a, p) => a + p.total, 0), pctSum };
  }

  function pfRenderRows() {
    const opts = (sel) => `<option value="">Pool</option>` + pf.players.map((p) => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name || 'Player')}</option>`).join('');
    L.querySelector('.pf-costs').innerHTML = pf.costs.map((c) => `
      <div class="row" data-id="${c.id}">
        <input class="f-label" value="${esc(c.label)}" placeholder="What">
        <input class="f-amount num-in" value="${esc(c.amount)}" placeholder="0" inputmode="decimal">
        <select class="f-by" title="Paid by">${opts(c.by)}</select>
        <button class="del show" title="Remove">×</button>
      </div>`).join('') || '<div class="note">No costs</div>';
    L.querySelector('.pf-fees').innerHTML = pf.fees.map((f) => `
      <div class="row" data-id="${f.id}">
        <input class="f-label" value="${esc(f.label)}" placeholder="Cut">
        <input class="f-pct num-in" value="${esc(f.pct)}" placeholder="0" inputmode="decimal"><span class="muted-s">%</span>
        <button class="del show" title="Remove">×</button>
      </div>`).join('');
    const g = PF_GAMES.find(([x]) => x === pf.game) || PF_GAMES[PF_GAMES.length - 1];
    const have = new Set(pf.costs.map((c) => c.label.toLowerCase()));
    L.querySelector('.pf-quick').innerHTML = g[2].filter((c) => !have.has(c.toLowerCase())).map((c) => `<button class="chip pf-q" data-c="${esc(c)}">+ ${esc(c)}</button>`).join(' ');
    const acts = PF_ACTS[pf.game] || [];
    L.querySelectorAll('.pf-main').forEach((b) => b.classList.toggle('on', b.dataset.g === pf.game));
    L.querySelector('.pf-acts').innerHTML = acts.length ? `<span class="pf-al">What did you do?</span>${acts.map(([a]) => `<button class="chip pf-act ${pf.act === a ? 'on' : ''}" data-a="${esc(a)}">${esc(a)}</button>`).join('')}${(acts.find(([a]) => a === pf.act) || [])[4] ? `<small class="pf-atip">${esc(acts.find(([a]) => a === pf.act)[4])}</small>` : ''}` : '';
    const wl = PF_W[pf.mode];
    R.querySelector('.pf-players').innerHTML = pf.players.map((p, i) => `
      <div class="row" data-id="${p.id}"><span class="row-n">${i + 1}</span>
        <input class="f-name" value="${esc(p.name)}" placeholder="Name">
        ${wl ? `<input class="f-w num-in" value="${esc(p.w)}" placeholder="${wl[1] || '0'}" inputmode="decimal" title="${wl[0]}"><span class="muted-s">${wl[0]}</span>` : ''}
        <button class="del show" title="Remove">×</button></div>`).join('');
    R.querySelector('.pf-count').textContent = pf.players.length;
    R.querySelector('.pf-wnote').textContent = { equal: 'Everyone gets the same share.', shares: 'Shares: 1 is a full share, 0.5 half a share, 0 nothing (a trial member, a helper).', percent: 'Give each player a percent; they should add up to 100.', time: 'Minutes each player was there: the reward is split by time played.' }[pf.mode];
  }

  function pfRender() {
    const r = pfCalc(), u = esc(pf.unit || '');
    save('hawkzy-pf', pf);
    L.querySelector('.pf-costsum').textContent = r.costs ? `${fmt(r.costs, 2)} ${pf.unit}` : '';
    L.querySelector('.pf-feesum').textContent = r.feeSum ? `${fmt(r.feeSum, 2)} ${pf.unit}` : '';
    L.querySelector('.pf-tip').textContent = pf.mode === 'percent' && Math.abs(r.pctSum - 100) > .01 ? `The percents add up to ${fmt(r.pctSum, 2)} %, so they are scaled to 100 %.` : '';
    const ph = (v) => (r.hours > 0 ? fmt(v / r.hours, 2) : '—'), hs = r.hours > 0 ? `${u} an hour · ${Math.floor(r.hours)} h ${Math.round((r.hours % 1) * 60)} min` : 'add the time it took';
    const shareLbl = pf.mode === 'shares' ? 'Per full share' : pf.mode === 'equal' ? `Each share (${r.n})` : `Average each (${r.n})`, shareV = pf.mode === 'shares' ? r.perShare : r.share;
    R.querySelector('.pf-stats').classList.add('six');
    R.querySelector('.pf-stats').innerHTML = `
      <div class="stat pf-s-earn"><label>Total earned</label><b class="pos">${fmt(r.reward, 2)}</b><small>${u}</small></div>
      <div class="stat pf-s-spend"><label>Total spent</label><b class="neg">${fmt(r.costs + r.feeSum, 2)}</b><small>${r.feeSum && r.costs ? `${fmt(r.costs, 2)} costs + ${fmt(r.feeSum, 2)} cuts` : u}</small></div>
      <div class="stat pf-s-net"><label>Net profit</label><b class="${r.net >= 0 ? 'pos' : 'neg'}">${fmt(r.net, 2)}</b><small>${u}${r.reward ? ` · ${fmt(r.net / r.reward * 100, 1)} % kept` : ''}</small></div>
      <div class="stat pf-s-hour"><label>Per hour</label><b class="gold">${ph(r.net)}</b><small>${hs}</small></div>
      <div class="stat pf-s-share"><label>${shareLbl}</label><b class="gold">${fmt(shareV, 2)}</b><small>${u}</small></div>
      <div class="stat pf-s-sh"><label>Each share per hour</label><b>${ph(shareV)}</b><small>${r.hours > 0 ? u + ' an hour' : '—'}</small></div>`;
    R.querySelector('.pf-pay').innerHTML = r.fees.filter((f) => f.amt).map((f) => `
      <div class="pay-row"><span class="pay-name">${esc(f.label || 'Cut')}</span><span class="pay-note">${fmt(num(f.pct), 2)} % off the top</span><b>${fmt(f.amt, 2)} <small>${u}</small></b></div>`).join('') +
      r.pay.map((p) => `
      <div class="pay-row"><span class="pay-name">${esc(p.name || 'Player')}</span>
        <span class="pay-note">${[pf.mode !== 'equal' ? `${fmt(p.pct, 1)} %` : '', p.refund ? `+ ${fmt(p.refund, 2)} costs back` : '', p.extra ? `+ ${fmt(p.extra, 2)} left from rounding` : ''].filter(Boolean).join(' · ')}</span>
        <b class="${p.total < 0 ? 'neg' : ''}">${fmt(p.total, 2)} <small>${u}</small></b></div>`).join('');
    R.querySelector('.pf-total').innerHTML = `<span>Total sum paid out</span><b>${fmt(r.sum, 2)} <small>${u}</small></b>`;
    R.querySelector('.pf-hist').innerHTML = pf.hist.map((h, i) => `
      <div class="pay-row"><span class="pay-name">${esc(h.game)}</span><span class="pay-note">${new Date(h.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · ${h.n} players · ${fmt(h.each, 2)} each${h.ph ? ` · ${fmt(h.ph, 0)} an hour` : ''}</span>
        <b>${fmt(h.net, 2)} <small>${esc(h.unit)}</small></b><button class="del show pf-hdel" data-i="${i}" title="Remove">×</button></div>`).join('') || '<div class="note">Save a split to keep it here.</div>';
    const tot = {}; pf.hist.forEach((h) => (tot[h.unit] = (tot[h.unit] || 0) + h.net));
    R.querySelector('.pf-histsum').textContent = Object.entries(tot).map(([k, v]) => `${fmt(v, 0)} ${k}`).join(' · ');
  }

  function pfSetGame(gname) {
    const g = PF_GAMES.find(([x]) => x === gname); if (!g) return;
    if (pf.game !== gname) {                     // another game: its own cuts, not the last game's
      pf.act = '';
      const old = PF_GAMES.find(([x]) => x === pf.game), oldCuts = new Set([...(old ? old[3] : []), ...(PF_ACTS[pf.game] || []).flatMap((a) => a[2].map(([l]) => l))].map((x) => x.toLowerCase()));
      pf.fees = pf.fees.filter((f) => !oldCuts.has(String(f.label).toLowerCase()) && f.label);
    }
    pf.game = gname;
    if (g[1]) pf.unit = g[1];
    pf.mode = g[4] || pf.mode;
    const haveFee = new Set(pf.fees.map((f) => f.label.toLowerCase()));
    g[3].forEach((f) => { if (!haveFee.has(f.toLowerCase())) pf.fees.push({ id: uid(), label: f, pct: '' }); });
    L.querySelector('.pf-unit').value = pf.unit; L.querySelector('.pf-mode').value = pf.mode;
    pfRenderRows(); pfRender();
  }

  function pfInit() {
    const rew = L.querySelector('.pf-reward'), unit = L.querySelector('.pf-unit'), game = L.querySelector('.pf-game'), mode = L.querySelector('.pf-mode'), round = L.querySelector('.pf-round');
    rew.value = pf.reward; unit.value = pf.unit; game.value = PF_GAMES.some(([g]) => g === pf.game) ? pf.game : 'Other game'; mode.value = pf.mode; round.value = pf.round;
    rew.oninput = () => { pf.reward = rew.value; pfRender(); };
    const ph = L.querySelector('.pf-h'), pm = L.querySelector('.pf-m');
    ph.value = pf.hours || ''; pm.value = pf.mins || '';
    ph.oninput = () => { pf.hours = ph.value.replace(/[^\d.,]/g, ''); pfRender(); };
    pm.oninput = () => { pf.mins = pm.value.replace(/[^\d]/g, ''); pfRender(); };
    unit.oninput = () => { pf.unit = unit.value; pfRender(); };
    game.onchange = () => pfSetGame(game.value);
    L.querySelector('.pf-mains').onclick = (e) => { const b = e.target.closest('.pf-main'); if (!b) return; game.value = b.dataset.g; pfSetGame(b.dataset.g); };
    // an activity fills in its usual costs and cuts (amounts stay yours) and the usual way to split
    L.querySelector('.pf-acts').onclick = (e) => {
      const b = e.target.closest('.pf-act'); if (!b) return;
      const a = (PF_ACTS[pf.game] || []).find(([x]) => x === b.dataset.a); if (!a) return;
      pf.act = a[0];
      const haveC = new Set(pf.costs.map((c) => c.label.toLowerCase()));
      pf.costs = pf.costs.filter((c) => c.label && (num(c.amount) || a[1].some((x) => x.toLowerCase() === c.label.toLowerCase())));
      a[1].forEach((c) => { if (!pf.costs.some((x) => x.label.toLowerCase() === c.toLowerCase())) pf.costs.push({ id: uid(), label: c, amount: '', by: '' }); });
      pf.fees = pf.fees.filter((f) => num(f.pct) && !a[2].some(([l]) => l.toLowerCase() === f.label.toLowerCase()) || a[2].some(([l]) => l.toLowerCase() === f.label.toLowerCase()));
      a[2].forEach(([l, pct]) => { const f = pf.fees.find((x) => x.label.toLowerCase() === l.toLowerCase()); if (f) { if (!num(f.pct)) f.pct = pct; } else pf.fees.push({ id: uid(), label: l, pct }); });
      pf.mode = a[3]; mode.value = pf.mode; void haveC;
      pfRenderRows(); pfRender();
    };
    mode.onchange = () => { pf.mode = mode.value; pfRenderRows(); pfRender(); };
    round.onchange = () => { pf.round = round.value; pfRender(); };
    L.querySelector('.pf-addcost').onclick = () => { pf.costs.push({ id: uid(), label: '', amount: '', by: '' }); pfRenderRows(); pfRender(); L.querySelector('.pf-costs .row:last-child .f-label').focus(); };
    L.querySelector('.pf-addfee').onclick = () => { pf.fees.push({ id: uid(), label: '', pct: '' }); pfRenderRows(); pfRender(); L.querySelector('.pf-fees .row:last-child .f-label').focus(); };
    L.querySelector('.pf-quick').onclick = (e) => { const b = e.target.closest('.pf-q'); if (!b) return; pf.costs.push({ id: uid(), label: b.dataset.c, amount: '', by: '' }); pfRenderRows(); pfRender(); L.querySelector('.pf-costs .row:last-child .f-amount').focus(); };
    L.querySelector('.pf-costs').addEventListener('input', (e) => {
      const row = e.target.closest('.row'); if (!row) return;
      const c = pf.costs.find((x) => x.id === row.dataset.id);
      if (e.target.classList.contains('f-label')) c.label = e.target.value;
      if (e.target.classList.contains('f-amount')) c.amount = e.target.value;
      if (e.target.classList.contains('f-by')) c.by = e.target.value;
      pfRender();
    });
    L.querySelector('.pf-costs').addEventListener('click', (e) => {
      if (!e.target.classList.contains('del')) return;
      pf.costs = pf.costs.filter((x) => x.id !== e.target.closest('.row').dataset.id); pfRenderRows(); pfRender();
    });
    L.querySelector('.pf-fees').addEventListener('input', (e) => {
      const row = e.target.closest('.row'); if (!row) return;
      const f = pf.fees.find((x) => x.id === row.dataset.id);
      if (e.target.classList.contains('f-label')) f.label = e.target.value;
      if (e.target.classList.contains('f-pct')) f.pct = e.target.value;
      pfRender();
    });
    L.querySelector('.pf-fees').addEventListener('click', (e) => {
      if (!e.target.classList.contains('del')) return;
      pf.fees = pf.fees.filter((x) => x.id !== e.target.closest('.row').dataset.id); pfRenderRows(); pfRender();
    });
    const addP = () => { pf.players.push({ id: uid(), name: 'Player ' + (pf.players.length + 1), w: '' }); pfRenderRows(); pfRender(); };
    const remP = (id) => {
      if (pf.players.length <= 1) return;
      id = id || pf.players[pf.players.length - 1].id;
      pf.players = pf.players.filter((p) => p.id !== id);
      pf.costs.forEach((c) => { if (c.by === id) c.by = ''; });
      pfRenderRows(); pfRender();
    };
    R.querySelector('.pf-plus').onclick = addP;
    R.querySelector('.pf-minus').onclick = () => remP();
    R.querySelector('.pf-players').addEventListener('input', (e) => {
      const row = e.target.closest('.row'); const p = pf.players.find((x) => x.id === row.dataset.id);
      if (e.target.classList.contains('f-w')) { p.w = e.target.value; pfRender(); return; }
      p.name = e.target.value; pfRender();
      L.querySelectorAll(`.f-by option[value="${p.id}"]`).forEach((o) => (o.textContent = p.name || 'Player'));
    });
    R.querySelector('.pf-players').addEventListener('click', (e) => { if (e.target.classList.contains('del')) remP(e.target.closest('.row').dataset.id); });
    R.querySelector('.pf-keep').onclick = (e) => {
      const r = pfCalc(); if (!r.reward) return;
      pf.hist.unshift({ t: Date.now(), game: pf.game, unit: pf.unit, net: r.net, n: r.n, each: r.share, ph: r.hours > 0 ? r.net / r.hours : 0 }); pf.hist = pf.hist.slice(0, 30);
      pfRender(); e.target.classList.add('copied'); setTimeout(() => e.target.classList.remove('copied'), 900);
    };
    R.querySelector('.pf-hist').onclick = (e) => { const b = e.target.closest('.pf-hdel'); if (!b) return; pf.hist.splice(+b.dataset.i, 1); pfRender(); };
    R.querySelector('.pf-copy').onclick = (e) => {
      const r = pfCalc(), u = pf.unit || '';
      const lines = [`${pf.game} — profit split`, `Reward ${fmt(r.reward, 2)} ${u}` + (r.feeSum ? `, cuts ${fmt(r.feeSum, 2)} ${u}` : '') + `, costs ${fmt(r.costs, 2)} ${u}, net ${fmt(r.net, 2)} ${u}`,
        ...(r.hours > 0 ? [`Time ${Math.floor(r.hours)} h ${Math.round((r.hours % 1) * 60)} min · ${fmt(r.net / r.hours, 2)} ${u} an hour · ${fmt((pf.mode === 'shares' ? r.perShare : r.share) / r.hours, 2)} ${u} an hour each share`] : []),
        `${r.n} players · ${PF_MODES.find(([k]) => k === pf.mode)[1].toLowerCase()}`,
        ...r.fees.filter((f) => f.amt).map((f) => `• ${f.label || 'Cut'} (${fmt(num(f.pct), 2)} %): ${fmt(f.amt, 2)} ${u}`),
        ...r.pay.map((p) => `• ${p.name}: ${fmt(p.total, 2)} ${u}${pf.mode !== 'equal' ? ` (${fmt(p.pct, 1)} %)` : ''}${p.refund ? ` (incl. ${fmt(p.refund, 2)} costs back)` : ''}`),
        `Total: ${fmt(r.sum, 2)} ${u}`];
      copy(lines.join('\n'), e.target);
    };
    pfRenderRows(); pfRender();
  }

  /* =======================================================
     DICE — every die its own shape and material, and loot rolls: Need · Greed · Pass
     ======================================================= */
  let dc = load('hawkzy-dice', { names: [], sides: 20, history: [] });
  dc.loot = dc.loot || []; dc.me = dc.me || ''; dc.cur = dc.cur || null;
  let rolling = false;
  const SIDES = [4, 6, 8, 10, 12, 20, 100];
  const dcSave = () => save('hawkzy-dice', dc);
  // shape and material of each die
  const DIE = {
    4: { mat: 'Ruby', shape: '<polygon class="d-out" points="50,5 95,88 5,88"/><g class="d-lines"><line x1="50" y1="5" x2="50" y2="62"/><line x1="5" y1="88" x2="50" y2="62"/><line x1="95" y1="88" x2="50" y2="62"/></g>', ny: 70 },
    6: { mat: 'Bone', shape: '<rect class="d-out" x="9" y="9" width="82" height="82" rx="14"/><rect class="d-face" x="19" y="19" width="62" height="62" rx="9"/>', ny: 50 },
    8: { mat: 'Sapphire', shape: '<polygon class="d-out" points="50,3 95,50 50,97 5,50"/><g class="d-lines"><line x1="5" y1="50" x2="95" y2="50"/><polygon class="d-face" points="50,18 80,62 20,62"/></g>', ny: 46 },
    10: { mat: 'Emerald', shape: '<polygon class="d-out" points="50,3 94,40 50,97 6,40"/><g class="d-lines"><polyline points="6,40 28,56 50,48 72,56 94,40"/><line x1="50" y1="48" x2="50" y2="97"/><line x1="28" y1="56" x2="50" y2="97"/><line x1="72" y1="56" x2="50" y2="97"/></g>', ny: 33 },
    12: { mat: 'Obsidian', shape: '<polygon class="d-out" points="50,3 95,36 78,93 22,93 5,36"/><polygon class="d-face" points="50,22 74,40 65,70 35,70 26,40"/><g class="d-lines"><line x1="50" y1="3" x2="50" y2="22"/><line x1="95" y1="36" x2="74" y2="40"/><line x1="78" y1="93" x2="65" y2="70"/><line x1="22" y1="93" x2="35" y2="70"/><line x1="5" y1="36" x2="26" y2="40"/></g>', ny: 48 },
    20: { mat: 'Royal gold', shape: '<polygon class="d-out" points="50,3 91,26.5 91,73.5 50,97 9,73.5 9,26.5"/><polygon class="d-face" points="50,22 74,64 26,64"/><g class="d-lines"><line x1="50" y1="3" x2="50" y2="22"/><line x1="91" y1="26.5" x2="74" y2="64"/><line x1="9" y1="26.5" x2="26" y2="64"/><line x1="50" y1="22" x2="91" y2="26.5"/><line x1="50" y1="22" x2="9" y2="26.5"/><line x1="74" y1="64" x2="91" y2="73.5"/><line x1="26" y1="64" x2="9" y2="73.5"/><line x1="74" y1="64" x2="50" y2="97"/><line x1="26" y1="64" x2="50" y2="97"/></g>', ny: 50 },
    100: { mat: 'Marble', shape: '<circle class="d-out" cx="50" cy="50" r="46"/><circle class="d-face" cx="50" cy="50" r="33"/><g class="d-lines"><line x1="50" y1="4" x2="50" y2="17"/><line x1="50" y1="83" x2="50" y2="96"/><line x1="4" y1="50" x2="17" y2="50"/><line x1="83" y1="50" x2="96" y2="50"/></g>', ny: 50 },
  };
  const dieDefs = `<svg class="dc-defs" width="0" height="0" aria-hidden="true"><defs>
    <radialGradient id="dm4" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#ff8fa3"/><stop offset=".45" stop-color="#c0183c"/><stop offset="1" stop-color="#4a0414"/></radialGradient>
    <radialGradient id="dm6" cx="35%" cy="30%" r="85%"><stop offset="0" stop-color="#fffaf0"/><stop offset=".6" stop-color="#eadfc6"/><stop offset="1" stop-color="#b9a983"/></radialGradient>
    <radialGradient id="dm8" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#9fd0ff"/><stop offset=".5" stop-color="#1f5fd1"/><stop offset="1" stop-color="#0a1f5c"/></radialGradient>
    <radialGradient id="dm10" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#a6f5c8"/><stop offset=".5" stop-color="#159a5b"/><stop offset="1" stop-color="#053d23"/></radialGradient>
    <radialGradient id="dm12" cx="35%" cy="25%" r="85%"><stop offset="0" stop-color="#6b5b86"/><stop offset=".45" stop-color="#231a33"/><stop offset="1" stop-color="#07040c"/></radialGradient>
    <radialGradient id="dm20" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#fff1b8"/><stop offset=".5" stop-color="#d6a93a"/><stop offset="1" stop-color="#6e4a0c"/></radialGradient>
    <radialGradient id="dm100" cx="35%" cy="30%" r="85%"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#dcdbe6"/><stop offset="1" stop-color="#9c9aae"/></radialGradient>
    <filter id="dmVein" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".035 .09" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .33  0 0 0 0 .45  0 0 0 -2.2 1.25"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <filter id="dmGrain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -1.6 .9"/><feComposite in2="SourceGraphic" operator="in"/></filter>
  </defs></svg>`;
  const dieSVG = (n, cls = '', sides = dc.sides) => {
    const d = DIE[sides] || DIE[20];
    const tex = /big/.test(cls) && (sides === 100 || sides === 12 || sides === 6) ? `<g style="mix-blend-mode:${sides === 12 ? 'screen' : 'multiply'}" opacity="${sides === 12 ? .5 : .55}" filter="url(#${sides === 6 ? 'dmGrain' : 'dmVein'})">${d.shape.replace(/class="[^"]*"/g, 'fill="#fff"')}</g>` : '';
    return `<svg class="die d${sides} ${cls}" viewBox="0 0 100 100">${d.shape}${tex}<path class="d-shine" d="M22 20 Q40 8 60 12" /><text x="50" y="${d.ny}" class="d-num">${n}</text></svg>`;
  };
  const curLoot = () => dc.loot.find((x) => x.id === dc.cur) || null;
  const PICK = [['need', 'Need', '⚔'], ['greed', 'Greed', '💰'], ['pass', 'Pass', '✋']];

  const dcLeft = () => `
    ${dieDefs}
    <section class="pane dc-loot-pane">
      <div class="pane-head"><h3>Loot available</h3><span class="muted-s dc-count"></span><button class="chip dc-lclear" title="Remove all loot">Clear</button></div>
      <form class="add-row dc-lform"><input class="dc-litem" placeholder="Add loot (e.g. Sword of Dawn)…" maxlength="60"><button class="add" title="Add">+</button></form>
      <div class="pane-body"><div class="dc-loot"></div></div>
    </section>
    <section class="pane grow dc-roll-pane">
      <div class="pane-body dc-roll">
        <div class="dc-sides">${SIDES.map((s) => `<button class="dc-s" data-s="${s}" title="${DIE[s].mat} d${s}">${dieSVG(s, 'tiny', s)}<small>d${s}</small></button>`).join('')}</div>
        <button class="dc-big" title="Roll one die"></button>
        <div class="dc-mat"></div>
      </div>
    </section>`;

  const dcRight = () => `
    <div class="panes" data-split="dice">
      <section class="pane">
        <div class="pane-head"><h3 class="dc-rtitle">Who rolls</h3><button class="gold-btn sm dc-here" title="Add your own name to this loot">✋ I'm here</button></div>
        <form class="add-row dc-form"><input class="dc-name" placeholder="Add someone else…" maxlength="30"><button class="add" title="Add">+</button></form>
        <div class="pane-body"><div class="dc-who"></div>
          <div class="sw-btnrow dc-acts"><button class="gold-btn dc-all">🎲 Roll for the loot</button><button class="chip dc-ties">Reroll ties</button></div>
          <div class="dc-results"></div></div>
      </section>
      <div class="splitter"><svg><use href="#divider"/></svg></div>
      <section class="pane">
        <div class="pane-head"><h3>History</h3><button class="chip dc-hclear">Clear</button></div>
        <div class="pane-body"><ul class="list dc-history"></ul></div>
      </section>
    </div>`;

  function dcRenderLoot() {
    const box = L.querySelector('.dc-loot');
    box.innerHTML = dc.loot.length ? dc.loot.map((x) => {
      const p = x.picks || {}, by = (k) => Object.keys(p).filter((n) => p[n] === k);
      return `<div class="dc-item ${x.id === dc.cur ? 'on' : ''} ${x.winner ? 'won' : ''}" data-id="${x.id}">
        <div class="dc-ih"><b>${esc(x.name)}</b>${x.winner ? `<span class="dc-wn">♛ ${esc(x.winner)}</span>` : ''}<button class="x" title="Remove">×</button></div>
        <div class="dc-ip">${PICK.map(([k, n, i]) => by(k).length ? `<span class="dc-pk ${k}">${i} ${by(k).map(esc).join(', ')}</span>` : '').join('') || '<small class="muted-s">Nobody has picked yet</small>'}</div>
      </div>`;
    }).join('') : '<div class="note">Add what dropped. Then everyone picks Need, Greed or Pass, and the dice decide.</div>';
    L.querySelector('.dc-count').textContent = dc.loot.length ? dc.loot.length + (dc.loot.length === 1 ? ' item' : ' items') : '';
  }
  function dcRenderWho() {
    const x = curLoot();
    R.querySelector('.dc-rtitle').textContent = x ? `Who rolls for ${x.name}` : 'Who rolls';
    const names = dc.names;
    R.querySelector('.dc-who').innerHTML = names.length ? names.map((n, i) => {
      const pk = x && x.picks ? x.picks[n] : '';
      return `<div class="dc-person ${n === dc.me ? 'me' : ''}" data-i="${i}"><span class="dc-pn">${esc(n)}${n === dc.me ? ' <small>(you)</small>' : ''}</span>
        <span class="dc-pbtns">${PICK.map(([k, nm, ic]) => `<button class="dc-pb ${k} ${pk === k ? 'on' : ''}" data-pick="${k}" ${x ? '' : 'disabled'} title="${nm}">${ic} ${nm}</button>`).join('')}</span><button class="x" title="Remove">×</button></div>`;
    }).join('') : '<div class="note">Press “I\'m here” to join, or add the others by name.</div>';
    L.querySelectorAll('.dc-s').forEach((b) => b.classList.toggle('on', +b.dataset.s === dc.sides));
    L.querySelector('.dc-mat').textContent = `${DIE[dc.sides].mat} d${dc.sides} — click it to roll`;
  }
  function dcRenderResults(spin) {
    const box = R.querySelector('.dc-results'), x = curLoot();
    if (!x || !x.rolls) { box.innerHTML = ''; return; }
    const sec = (k, n, ic) => {
      const people = Object.keys(x.picks || {}).filter((p) => x.picks[p] === k);
      if (!people.length) return '';
      const sorted = people.map((p) => ({ name: p, v: x.rolls[p] })).sort((a, b) => (b.v || 0) - (a.v || 0));
      const counts = {}; sorted.forEach((r) => r.v && (counts[r.v] = (counts[r.v] || 0) + 1));
      return `<div class="dc-sec ${k}"><h4>${ic} ${n} <small>${people.length}</small></h4>${sorted.map((r) => {
        const win = r.name === x.winner, tie = r.v && counts[r.v] > 1;
        return `<div class="roll-row ${win ? 'win' : ''}"><span class="rr-name">${esc(r.name)}${win ? ' <span class="crown">♛</span>' : ''}</span><span class="rr-tag">${k === 'pass' ? 'passed' : tie && !win ? 'TIE' : ''}</span>${k === 'pass' ? '' : dieSVG(spin ? '' : r.v, 'small ' + (spin ? 'spin' : ''), x.sides)}</div>`;
      }).join('')}</div>`;
    };
    box.innerHTML = `<div class="dc-secs">${sec('need', 'Need', '⚔')}${sec('greed', 'Greed', '💰')}${sec('pass', 'Pass', '✋')}</div>${x.winner && !spin ? `<div class="dc-winner">♛ <b>${esc(x.winner)}</b> wins <b>${esc(x.name)}</b> <small>(${x.wonBy})</small></div>` : !spin && x.rolls && !x.winner ? '<div class="dc-winner none">Everyone passed — nobody gets it.</div>' : ''}`;
    if (spin) {
      const nums = box.querySelectorAll('.d-num'); let t = 0;
      const iv = setInterval(() => { nums.forEach((n) => (n.textContent = 1 + rnd(x.sides))); if (++t > 11) { clearInterval(iv); rolling = false; dcRenderResults(false); dcRenderLoot(); } }, 60);
    }
  }
  function dcRenderHistory() {
    R.querySelector('.dc-history').innerHTML = dc.history.length ? dc.history.map((h) => `
      <li><span class="badge">d${h.sides}</span><span class="txt">${esc(h.text)}<small>${new Date(h.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</small></span></li>`).join('')
      : '<li class="empty">No rolls yet</li>';
  }
  // Need beats Greed; ties in the winning group roll again by themselves ("Reroll ties")
  function decide(x) {
    const by = (k) => Object.keys(x.picks || {}).filter((p) => x.picks[p] === k && x.rolls[p]);
    for (const [k, n] of [['need', 'Need'], ['greed', 'Greed']]) {
      const g = by(k); if (!g.length) continue;
      const top = Math.max(...g.map((p) => x.rolls[p])), best = g.filter((p) => x.rolls[p] === top);
      if (best.length > 1) { x.winner = ''; x.tied = best; x.wonBy = ''; return; }
      x.winner = best[0]; x.tied = null; x.wonBy = `${n}, rolled ${top}`; return;
    }
    x.winner = ''; x.tied = null;
  }
  function dcRollAll(only) {
    if (rolling) return;
    const x = curLoot();
    if (!x) return window.TwbSoft && TwbSoft.toast('Add or pick a piece of loot first', '!');
    x.picks = x.picks || {};
    const rollers = only || Object.keys(x.picks).filter((p) => x.picks[p] !== 'pass');
    if (!Object.keys(x.picks).length) return window.TwbSoft && TwbSoft.toast('Nobody has picked Need, Greed or Pass yet', '!');
    x.sides = dc.sides; x.rolls = only ? { ...(x.rolls || {}) } : {};
    rollers.forEach((p) => { x.rolls[p] = 1 + rnd(dc.sides); });
    decide(x);
    dc.history.unshift({ t: Date.now(), sides: dc.sides, text: `${x.name}: ${x.winner ? x.winner + ' wins (' + x.wonBy + ')' : x.tied ? 'tie between ' + x.tied.join(' & ') : 'everyone passed'}` });
    dc.history = dc.history.slice(0, 40); dcSave();
    rolling = true; dcRenderResults(true); dcRenderHistory();
  }
  function bigDie(v, cls) { L.querySelector('.dc-big').innerHTML = dieSVG(v, 'big ' + (cls || '')); }

  function dcInit() {
    window.HawkzySplit && window.HawkzySplit(R.querySelector('.gt-sec[data-t="dice"] .panes'));
    // the names list moved: old saves keep their names
    L.querySelector('.dc-lform').onsubmit = (e) => {
      e.preventDefault();
      const inp = L.querySelector('.dc-litem'), v = inp.value.trim(); if (!v) return;
      v.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean).forEach((n) => { const it = { id: uid(), name: n, picks: {} }; dc.loot.push(it); dc.cur = it.id; });
      inp.value = ''; dcSave(); dcRenderLoot(); dcRenderWho(); dcRenderResults(false);
    };
    L.querySelector('.dc-loot').addEventListener('click', (e) => {
      const it = e.target.closest('.dc-item'); if (!it) return;
      if (e.target.classList.contains('x')) { dc.loot = dc.loot.filter((x) => x.id !== it.dataset.id); if (dc.cur === it.dataset.id) dc.cur = dc.loot[0] ? dc.loot[0].id : null; }
      else dc.cur = it.dataset.id;
      dcSave(); dcRenderLoot(); dcRenderWho(); dcRenderResults(false);
    });
    L.querySelector('.dc-lclear').onclick = () => { dc.loot = []; dc.cur = null; dcSave(); dcRenderLoot(); dcRenderWho(); dcRenderResults(false); };
    R.querySelector('.dc-form').onsubmit = (e) => {
      e.preventDefault();
      const inp = R.querySelector('.dc-name'), v = inp.value.trim(); if (!v) return;
      v.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean).forEach((n) => { if (!dc.names.includes(n)) dc.names.push(n); });
      inp.value = ''; dcSave(); dcRenderWho();
    };
    R.querySelector('.dc-here').onclick = async () => {
      if (!dc.me) {
        const r = window.TwbSoft ? await TwbSoft.ask('Your name', [{ key: 'n', label: 'The name the others see', value: '' }], 'Join') : { n: prompt('Your name') };
        if (!r || !String(r.n || '').trim()) return;
        dc.me = String(r.n).trim().slice(0, 30);
      }
      if (!dc.names.includes(dc.me)) dc.names.unshift(dc.me);
      const x = curLoot(); if (x) { x.picks = x.picks || {}; if (!x.picks[dc.me]) x.picks[dc.me] = 'need'; }
      dcSave(); dcRenderWho(); dcRenderLoot();
    };
    R.querySelector('.dc-who').addEventListener('click', (e) => {
      const row = e.target.closest('.dc-person'); if (!row) return;
      const n = dc.names[+row.dataset.i];
      if (e.target.classList.contains('x')) { dc.names.splice(+row.dataset.i, 1); dc.loot.forEach((x) => x.picks && delete x.picks[n]); if (n === dc.me) dc.me = ''; }
      const b = e.target.closest('[data-pick]'), x = curLoot();
      if (b && x) { x.picks = x.picks || {}; x.picks[n] = x.picks[n] === b.dataset.pick ? undefined : b.dataset.pick; if (!x.picks[n]) delete x.picks[n]; }
      dcSave(); dcRenderWho(); dcRenderLoot();
    });
    L.querySelectorAll('.dc-s').forEach((b) => b.onclick = () => { dc.sides = +b.dataset.s; dcSave(); dcRenderWho(); bigDie('?'); });
    R.querySelector('.dc-all').onclick = () => dcRollAll();
    L.querySelector('.dc-big').onclick = () => {
      if (rolling) return;
      const v = 1 + rnd(dc.sides); rolling = true;
      bigDie('', 'spin');
      let t = 0; const iv = setInterval(() => {
        L.querySelector('.dc-big .d-num').textContent = 1 + rnd(dc.sides);
        if (++t > 11) {
          clearInterval(iv); rolling = false;
          const crit = dc.sides >= 20 && v === dc.sides, fum = dc.sides >= 20 && v === 1;
          bigDie(v, 'land ' + (crit ? 'crit' : fum ? 'fumble' : ''));
          dc.history.unshift({ t: Date.now(), sides: dc.sides, text: `Single roll: ${v}${crit ? ' — critical!' : fum ? ' — fumble' : ''}` }); dc.history = dc.history.slice(0, 40);
          dcSave(); dcRenderHistory();
        }
      }, 60);
    };
    R.querySelector('.dc-ties').onclick = () => { const x = curLoot(); if (x && x.tied && x.tied.length) dcRollAll(x.tied); };
    R.querySelector('.dc-hclear').onclick = () => { dc.history = []; dcSave(); dcRenderHistory(); };
    bigDie('?'); dcRenderLoot(); dcRenderWho(); dcRenderResults(false); dcRenderHistory();
  }



  /* =======================================================
     ARMOURY — characters, gear, export as picture
     ======================================================= */
  const newChar = () => ({ id: uid(), name: 'New character', game: '', role: '', level: '', notes: '', portrait: '',
    armor: ['Helmet', 'Chest', 'Arms', 'Legs', 'Backpack'].map((s) => ({ id: uid(), slot: s, item: '' })),
    weapons: [{ id: uid(), slot: '', item: '', note: '' }], vehicles: [{ id: uid(), slot: '', item: '', note: '' }], pets: [], other: [] });
  /* the slots each part of a loadout can have — gathered from WoW, Diablo, Star Citizen, Path of Exile 2 and other games */
  const AR_SLOTS = {
    armor: [
      ['Head & body', ['Helmet', 'Head', 'Mask / face', 'Neck', 'Amulet', 'Shoulders', 'Cloak / back', 'Chest', 'Body armour', 'Core (torso)', 'Shirt', 'Tabard',
        'Arms', 'Wrists / bracers', 'Gloves / hands', 'Belt / waist', 'Legs', 'Pants', 'Boots / feet']],
      ['Suits & packs', ['Undersuit', 'Flight suit', 'Backpack', 'Bag', 'Quiver']],
      ['Rings & trinkets', ['Ring', 'Ring 1', 'Ring 2', 'Trinket 1', 'Trinket 2', 'Charm', 'Relic', 'Talisman', 'Jewel']],
      ['Flasks', ['Life flask', 'Mana flask', 'Flask']]],
    weapons: [
      ['Hands', ['Main hand', 'Off hand', 'Two-handed', 'Shield', 'Focus', 'Weapon set 1', 'Weapon set 2']],
      ['Shooter', ['Primary', 'Secondary', 'Sidearm', 'Melee', 'Heavy / launcher', 'Throwable / grenade', 'Ammo']],
      ['Ranged', ['Bow', 'Crossbow', 'Wand', 'Staff', 'Ranged']],
      ['Ship & vehicle', ['Ship gun', 'Missiles', 'Torpedoes', 'Turret', 'Vehicle weapon']]],
    vehicles: [
      ['Space', ['Ship', 'Fighter', 'Cargo ship', 'Mining ship', 'Salvage ship', 'Exploration ship', 'Snub / small craft']],
      ['Ground & sea', ['Car', 'Bike', 'Ground vehicle', 'Tank', 'Truck', 'Boat']],
      ['Air', ['Aircraft', 'Helicopter', 'Drone']],
      ['Mounts', ['Ground mount', 'Flying mount', 'Water mount', 'Horse']]],
    pets: [
      ['Fighting', ['Combat pet', 'Hunter pet', 'Minion', 'Summon', 'Mercenary', 'Follower']],
      ['Friends', ['Companion', 'Battle pet', 'Vanity pet', 'Familiar']]],
    other: [
      ['Use', ['Consumable', 'Potion', 'Food', 'Med pen / med kit', 'Ammo pack', 'Scroll']],
      ['Tools', ['Tool', 'Multi-tool', 'Tractor beam', 'Gadget', 'Profession tool', 'Key']],
      ['Build', ['Skill gem', 'Support gem', 'Rune', 'Gem', 'Glyph', 'Talent', 'Perk', 'Paragon board', 'Enchant']],
      ['Look', ['Cosmetic / transmog', 'Paint / livery', 'Title', 'Emote']],
      ['Bag', ['Currency', 'Crafting material', 'Quest item']]]
  };
  const AR_SECTS = [['armor', 'Armour', 'Armour piece', ''], ['weapons', 'Weapons', 'Weapon', 'Attachments / note'], ['vehicles', 'Vehicles', 'Vehicle / ship / mount', 'Note'],
    ['pets', 'Pets & companions', 'Pet / companion', 'Note'], ['other', 'Other gear', 'Item', 'Note']];
  const arInList = (k, v) => AR_SLOTS[k].some(([, l]) => l.includes(v));
  let ar = load('hawkzy-armoury', null) || { chars: [], sel: null };
  if (!ar.chars.length) { const c = newChar(); ar.chars.push(c); ar.sel = c.id; }
  ar.chars.forEach((c) => AR_SECTS.forEach(([k]) => { if (!Array.isArray(c[k])) c[k] = []; c[k].forEach((r) => { if (r.slot == null) r.slot = ''; if (r.note == null) r.note = ''; }); }));
  let arGames = null, arTypeGame = false;   // the games in Gaming, for the Game list
  /* classes, roles, levels and ranks of well-known games, for the Class / role and Level / rank lists */
  const tiers = (names, n) => names.flatMap((r, i) => (n && i < names.length - (n.top || 0) ? [...Array(n.t || n)].map((_, k) => `${r} ${k + 1}`) : [r]));
  const AR_GAMES = [
    [/world of warcraft|\bwow\b/i, { roles: ['Tank', 'Healer', 'Damage'], classes: ['Death Knight', 'Demon Hunter', 'Druid', 'Evoker', 'Hunter', 'Mage', 'Monk', 'Paladin', 'Priest', 'Rogue', 'Shaman', 'Warlock', 'Warrior'], max: 80 }],
    [/diablo (iv|4)/i, { classes: ['Barbarian', 'Druid', 'Necromancer', 'Rogue', 'Sorcerer', 'Spiritborn'], max: 60, extra: ['Paragon 50', 'Paragon 100', 'Paragon 150', 'Paragon 200', 'Paragon 250', 'Paragon 300'] }],
    [/diablo (iii|3)/i, { classes: ['Barbarian', 'Crusader', 'Demon Hunter', 'Monk', 'Necromancer', 'Witch Doctor', 'Wizard'], max: 70 }],
    [/diablo (ii|2)/i, { classes: ['Amazon', 'Assassin', 'Barbarian', 'Druid', 'Necromancer', 'Paladin', 'Sorceress'], max: 99 }],
    [/path of exile (ii|2)|poe ?2/i, { classes: ['Druid', 'Huntress', 'Mercenary', 'Monk', 'Ranger', 'Sorceress', 'Warrior', 'Witch'], max: 100 }],
    [/path of exile|\bpoe\b/i, { classes: ['Duelist', 'Marauder', 'Ranger', 'Scion', 'Shadow', 'Templar', 'Witch'], max: 100 }],
    [/star citizen/i, { roles: ['Pilot', 'Fighter pilot', 'Gunner', 'Bounty hunter', 'Mercenary / FPS', 'Trader / hauler', 'Miner', 'Salvager', 'Explorer', 'Medic', 'Engineer', 'Refuel & repair', 'Data runner', 'Racer', 'Pirate', 'Org leader'],
      ranks: ['Rookie', 'Junior', 'Member', 'Senior', 'Officer', 'Commander', 'Founder'] }],
    [/final fantasy xiv|ffxiv/i, { roles: ['Tank', 'Healer', 'Melee DPS', 'Ranged DPS', 'Caster DPS', 'Crafter', 'Gatherer'], classes: ['Paladin', 'Warrior', 'Dark Knight', 'Gunbreaker', 'White Mage', 'Scholar', 'Astrologian', 'Sage', 'Monk', 'Dragoon', 'Ninja', 'Samurai', 'Reaper', 'Viper', 'Bard', 'Machinist', 'Dancer', 'Black Mage', 'Summoner', 'Red Mage', 'Pictomancer'], max: 100 }],
    [/elder scrolls online|\beso\b/i, { roles: ['Tank', 'Healer', 'Damage'], classes: ['Arcanist', 'Dragonknight', 'Necromancer', 'Nightblade', 'Sorcerer', 'Templar', 'Warden'], max: 50, extra: ['CP 160', 'CP 300', 'CP 810', 'CP 1000', 'CP 2000', 'CP 3600'] }],
    [/guild wars 2|gw2/i, { classes: ['Elementalist', 'Engineer', 'Guardian', 'Mesmer', 'Necromancer', 'Ranger', 'Revenant', 'Thief', 'Warrior'], max: 80 }],
    [/lost ark/i, { classes: ['Aeromancer', 'Arcanist', 'Artillerist', 'Artist', 'Bard', 'Berserker', 'Breaker', 'Deadeye', 'Deathblade', 'Destroyer', 'Glaivier', 'Gunlancer', 'Gunslinger', 'Machinist', 'Paladin', 'Reaper', 'Scrapper', 'Shadowhunter', 'Sharpshooter', 'Slayer', 'Sorceress', 'Soulfist', 'Souleater', 'Striker', 'Summoner', 'Wardancer', 'Wildsoul'], max: 70 }],
    [/baldur/i, { classes: ['Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Warlock', 'Wizard'], max: 12 }],
    [/elden ring/i, { classes: ['Astrologer', 'Bandit', 'Confessor', 'Hero', 'Prisoner', 'Prophet', 'Samurai', 'Vagabond', 'Warrior', 'Wretch'], levels: [10, 50, 100, 125, 150, 200, 300, 713] }],
    [/skyrim|oblivion/i, { classes: ['Warrior', 'Mage', 'Thief', 'Archer', 'Assassin', 'Battlemage', 'Spellsword', 'Nightblade', 'Paladin', 'Healer'], levels: [10, 20, 30, 40, 50, 60, 70, 81] }],
    [/destiny/i, { classes: ['Hunter', 'Titan', 'Warlock'], levels: [1800, 1900, 1950, 1990, 2000, 2010] }],
    [/overwatch/i, { roles: ['Tank', 'Damage', 'Support'], ranks: [...tiers(['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Grandmaster', 'Champion'], 5), 'Top 500'] }],
    [/valorant/i, { roles: ['Duelist', 'Initiator', 'Controller', 'Sentinel'], ranks: tiers(['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Ascendant', 'Immortal', 'Radiant'], { t: 3, top: 1 }) }],
    [/league of legends|\blol\b/i, { roles: ['Top', 'Jungle', 'Mid', 'Bot (ADC)', 'Support'], ranks: tiers(['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Emerald', 'Diamond', 'Master', 'Grandmaster', 'Challenger'], { t: 4, top: 3 }).map((r) => r.replace(/ (\d)$/, (m, d) => ' ' + ['IV', 'III', 'II', 'I'][d - 1])) }],
    [/dota/i, { roles: ['Carry', 'Mid', 'Offlane', 'Soft support', 'Hard support'], ranks: tiers(['Herald', 'Guardian', 'Crusader', 'Archon', 'Legend', 'Ancient', 'Divine', 'Immortal'], { t: 5, top: 1 }) }],
    [/counter[- ]?strike|\bcs ?2\b|cs:?go/i, { roles: ['Entry fragger', 'AWPer', 'Rifler', 'Support', 'Lurker', 'In-game leader'], ranks: ['Silver I', 'Silver II', 'Silver III', 'Silver IV', 'Silver Elite', 'Silver Elite Master', 'Gold Nova I', 'Gold Nova II', 'Gold Nova III', 'Gold Nova Master', 'Master Guardian I', 'Master Guardian II', 'Master Guardian Elite', 'Distinguished Master Guardian', 'Legendary Eagle', 'Legendary Eagle Master', 'Supreme Master First Class', 'Global Elite', 'Premier 5,000', 'Premier 10,000', 'Premier 15,000', 'Premier 20,000', 'Premier 25,000', 'Premier 30,000'] }],
    [/apex/i, { roles: ['Assault', 'Skirmisher', 'Recon', 'Support', 'Controller'], ranks: [...tiers(['Rookie', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'], { t: 4 }).map((r) => r.replace(/ (\d)$/, (m, d) => ' ' + (5 - d))), 'Master', 'Apex Predator'] }],
    [/rainbow six|siege|\br6\b/i, { roles: ['Attacker', 'Defender', 'Entry', 'Support', 'Anchor', 'Roamer', 'Hard breacher', 'Intel'], ranks: [...tiers(['Copper', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Emerald', 'Diamond'], { t: 5 }).map((r) => r.replace(/ (\d)$/, (m, d) => ' ' + ['V', 'IV', 'III', 'II', 'I'][d - 1])), 'Champion'] }],
    [/rocket league/i, { roles: ['Striker', 'Midfield', 'Goalkeeper'], ranks: [...tiers(['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Champion', 'Grand Champion'], { t: 3 }).map((r) => r.replace(/ (\d)$/, (m, d) => ' ' + ['I', 'II', 'III'][d - 1])), 'Supersonic Legend'] }],
    [/fortnite/i, { roles: ['Builder', 'Fragger', 'IGL', 'Support'], ranks: [...tiers(['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'], { t: 3 }).map((r) => r.replace(/ (\d)$/, (m, d) => ' ' + ['I', 'II', 'III'][d - 1])), 'Elite', 'Champion', 'Unreal'] }],
    [/marvel rivals/i, { roles: ['Vanguard', 'Duelist', 'Strategist'], ranks: [...tiers(['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Grandmaster', 'Celestial'], { t: 3 }).map((r) => r.replace(/ (\d)$/, (m, d) => ' ' + ['III', 'II', 'I'][d - 1])), 'Eternity', 'One Above All'] }],
    [/helldivers/i, { roles: ['Assault', 'Anti-tank', 'Support', 'Medic', 'Demolition', 'Scout'], ranks: ['Cadet', 'Space Cadet', 'Sergeant', 'Master Sergeant', 'Chief', 'Space Chief Prime', 'Death Captain', 'Marshal', 'Star Marshal', 'Admiral', 'Skull Admiral', 'Fleet Admiral', 'Admirable Admiral', 'Commander', 'Galactic Commander', 'Hell Commander', 'General', '5-Star General', '10-Star General', 'Private', 'Super Private'] }],
    [/escape from tarkov|tarkov/i, { roles: ['PMC (BEAR)', 'PMC (USEC)', 'Scav'], max: 79 }],
    [/runescape|osrs/i, { classes: ['Melee', 'Ranged', 'Magic', 'Hybrid', 'Skiller', 'Ironman', 'Pure'], levels: [3, 50, 70, 90, 100, 110, 126, 138] }]
  ];
  const AR_ANY = { roles: ['Tank', 'Healer', 'Damage / DPS', 'Support', 'Warrior', 'Mage', 'Ranger / archer', 'Rogue / assassin', 'Priest / cleric', 'Paladin', 'Pilot', 'Sniper', 'Medic', 'Engineer', 'Scout', 'Leader'],
    ranks: ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Grandmaster', 'Legend'], max: 100 };
  const arInfo = (game) => (AR_GAMES.find(([re]) => re.test(game || '')) || [, null])[1];
  let arTypePick = {};                       // Class / role or Level / rank being typed instead of picked
  function arRenderPick(f) {
    const box = L.querySelector(`.ar-pickbox[data-f="${f}"]`); if (!box) return;
    const c = curChar(), cur = c[f] || '', info = arInfo(c.game), use = info || AR_ANY;
    if (arTypePick[f]) {
      box.innerHTML = `<span class="ar-gtype"><input class="ar-ptype" data-f="${f}" value="${esc(cur)}" placeholder="${f === 'role' ? 'Type the class or role' : 'Type the level or rank'}" spellcheck="false"><button class="chip ar-plist" data-f="${f}" title="Back to the list">List</button></span>`;
      return;
    }
    const groups = [];
    if (f === 'role') {
      if (use.classes) groups.push(['Classes', use.classes]);
      if (use.roles) groups.push(['Roles', use.roles]);
    } else {
      if (use.ranks) groups.push(['Ranks', use.ranks]);
      const lv = use.levels || (use.max ? Array.from({ length: use.max }, (_, i) => i + 1) : null);
      if (lv) groups.push(['Level', lv.map((n) => 'Level ' + n)]);
      if (use.extra) groups.push(['Beyond max level', use.extra]);
    }
    const all = groups.flatMap(([, l]) => l.map(String));
    const o = (v) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(v)}</option>`;
    box.innerHTML = `<select class="ar-pick" data-f="${f}"><option value="" ${cur ? '' : 'selected'}>${f === 'role' ? 'Choose…' : 'Choose…'}</option>
      ${cur && !all.includes(cur) ? `<optgroup label="Yours">${o(cur)}</optgroup>` : ''}
      ${groups.map(([n, l]) => `<optgroup label="${esc(info ? n : n + ' (any game)')}">${l.map((v) => o(String(v))).join('')}</optgroup>`).join('')}
      <optgroup label="Custom"><option value="__type">Type your own…</option></optgroup></select>`;
  }
  const curChar = () => ar.chars.find((c) => c.id === ar.sel) || ar.chars[0];
  const arSave = () => save('hawkzy-armoury', ar);

  const arLeft = () => `
    <section class="pane ar-list-pane">
      <div class="pane-head"><h3>Characters</h3><button class="chip ar-new">+ New</button></div>
      <div class="pane-body"><div class="ar-list"></div></div>
    </section>
    <section class="pane grow">
      <div class="pane-head"><h3>Identity</h3><button class="chip ar-del">Delete</button></div>
      <div class="pane-body">
        <div class="ar-id">
          <button class="ar-portrait" title="Choose a picture"></button>
          <div class="frm">
            <label>Name<input class="ar-f" data-f="name"></label>
            <label>Game<span class="ar-gamebox"></span></label>
          </div>
        </div>
        <div class="frm two">
          <label>Class / role<span class="ar-pickbox" data-f="role"></span></label>
          <label>Level / rank<span class="ar-pickbox" data-f="level"></span></label>
        </div>
        <div class="frm"><label>Notes<textarea class="ar-f" data-f="notes" rows="3"></textarea></label></div>
        <input type="file" class="ar-file" accept="image/*" hidden>
      </div>
    </section>`;

  const arRight = () => `
    <section class="pane grow">
      <div class="pane-head"><h3>Loadout</h3><span class="muted-s ar-who"></span></div>
      <div class="pane-body ar-gear"></div>
      <div class="ar-foot"><span class="ar-msg muted-s"></span><button class="gold-btn ar-export">Export picture</button></div>
    </section>`;

  function arRenderList() {
    L.querySelector('.ar-list').innerHTML = ar.chars.map((c) => `
      <button class="ar-card ${c.id === ar.sel ? 'on' : ''}" data-id="${c.id}">
        <span class="ar-thumb" style="${c.portrait ? `background-image:url(${c.portrait})` : ''}">${c.portrait ? '' : esc((c.name || '?')[0])}</span>
        <span class="ar-ct"><b>${esc(c.name || 'Unnamed')}</b><small>${esc([c.game, c.role].filter(Boolean).join(' · ') || '—')}</small></span>
      </button>`).join('');
  }
  function arRenderId() {
    const c = curChar();
    arRenderGame(); arTypePick = {}; arRenderPick('role'); arRenderPick('level');
    L.querySelectorAll('.ar-f').forEach((f) => (f.value = c[f.dataset.f] || ''));
    const p = L.querySelector('.ar-portrait');
    p.style.backgroundImage = c.portrait ? `url(${c.portrait})` : '';
    p.innerHTML = c.portrait ? '' : '<svg><use href="#emblem"/></svg><small>Add picture</small>';
  }
  // the Game field: games in Gaming, one you picked on a disk, or a name you type
  function arRenderGame() {
    const box = L.querySelector('.ar-gamebox'); if (!box) return;
    const c = curChar(), games = arGames || [];
    if (arTypeGame) {
      box.innerHTML = `<span class="ar-gtype"><input class="ar-gname" value="${esc(c.game)}" placeholder="Type the game’s name" spellcheck="false"><button class="chip ar-glist" title="Back to the list">List</button></span>`;
      return;
    }
    const known = games.some((g) => g.name === c.game);
    const o = (v, n) => `<option value="${esc(v)}" ${v === c.game ? 'selected' : ''}>${esc(n)}</option>`;
    box.innerHTML = `<select class="ar-game">${o('', 'Any game')}
      ${c.game && !known ? `<optgroup label="Chosen">${o(c.game, c.game)}</optgroup>` : ''}
      ${games.length ? `<optgroup label="Your games (from Gaming)">${games.map((g) => o(g.name, g.name)).join('')}</optgroup>` : `<optgroup label="${arGames ? 'No games in Gaming yet' : 'Finding your games…'}"></optgroup>`}
      <optgroup label="Custom"><option value="__disk">Choose a game on a disk…</option><option value="__type">Type a name…</option></optgroup></select>`;
  }
  async function arLoadGames() {
    try {
      const g = window.hawkzy && window.hawkzy.games ? await window.hawkzy.games.list() : { games: [{ name: 'Star Citizen' }, { name: 'World of Warcraft' }, { name: 'Path of Exile 2' }, { name: 'Diablo IV' }] };
      arGames = [...new Set((g.games || []).map((x) => x.name).filter(Boolean))].map((name) => ({ name }));
    } catch { arGames = []; }
    arRenderGame();
  }
  function arSetGame(v) {
    const c = curChar(); c.game = String(v || '').slice(0, 100); arSave(); arRenderList(); arRenderGame(); arRenderPick('role'); arRenderPick('level');
  }
  function arSlotCell(k, r) {
    if (r.own || (r.slot && !arInList(k, r.slot))) return `<input class="f-slot" data-f="slot" value="${esc(r.slot)}" placeholder="Your own slot" title="Empty it to go back to the list">`;
    const o = (v) => `<option value="${esc(v)}" ${v === r.slot ? 'selected' : ''}>${esc(v)}</option>`;
    return `<select class="f-slot ar-slot" data-f="slot" title="Slot / type"><option value="" ${r.slot ? '' : 'selected'}>Slot…</option>
      ${AR_SLOTS[k].map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(o).join('')}</optgroup>`).join('')}
      <optgroup label="Custom"><option value="__own">Type your own…</option></optgroup></select>`;
  }
  function arRenderGear() {
    const c = curChar();
    R.querySelector('.ar-who').textContent = c.name;
    const sect = ([key, title, itemPh, notePh]) => `
      <div class="sub-h">${title}</div>
      <div class="rows" data-k="${key}">${c[key].map((r) => `
        <div class="row" data-id="${r.id}">
          ${arSlotCell(key, r)}
          <input data-f="item" value="${esc(r.item)}" placeholder="${itemPh}">
          ${notePh ? `<input class="f-note" data-f="note" value="${esc(r.note)}" placeholder="${notePh}">` : ''}
          <button class="del show" title="Remove">×</button></div>`).join('')}
      </div>
      <button class="chip add-line" data-add="${key}">+ Add</button>`;
    R.querySelector('.ar-gear').innerHTML = AR_SECTS.map(sect).join('');
  }

  async function arExport() {
    const c = curChar(), msg = R.querySelector('.ar-msg');
    msg.textContent = 'Drawing…';
    try {
      const blob = await drawCard(c);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${(c.name || 'character').replace(/[\\/:*?"<>|]+/g, '_')} - The Windows Book.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      msg.textContent = 'Picture saved';
    } catch (e) { console.error(e); msg.textContent = 'Could not make the picture'; }
    setTimeout(() => (msg.textContent = ''), 3000);
  }

  function arInit() {
    const c0 = curChar(); ar.sel = c0.id;
    L.querySelector('.ar-list').addEventListener('click', (e) => {
      const b = e.target.closest('.ar-card'); if (!b) return;
      ar.sel = b.dataset.id; arTypeGame = false; arSave(); arRenderList(); arRenderId(); arRenderGear();
    });
    const gbox = L.querySelector('.ar-gamebox');
    gbox.addEventListener('change', async (e) => {
      if (!e.target.classList.contains('ar-game')) return;
      const v = e.target.value;
      if (v === '__type') { arTypeGame = true; arRenderGame(); const i = gbox.querySelector('.ar-gname'); if (i) { i.focus(); i.select(); } return; }
      if (v !== '__disk') return arSetGame(v);
      e.target.value = curChar().game;
      const api = window.hawkzy && window.hawkzy.games;
      try {
        const r = api && api.pickName ? await api.pickName() : { name: 'Elden Ring' };
        if (r && r.name) arSetGame(r.name);
      } catch (err) { const m = R.querySelector('.ar-msg'); if (m) { m.textContent = String(err.message || err); setTimeout(() => (m.textContent = ''), 3000); } }
    });
    gbox.addEventListener('input', (e) => { if (e.target.classList.contains('ar-gname')) { curChar().game = e.target.value.slice(0, 100); arSave(); arRenderList(); } });
    gbox.addEventListener('keydown', (e) => { if (e.target.classList.contains('ar-gname') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) e.stopPropagation(); });
    gbox.addEventListener('click', (e) => { if (e.target.closest('.ar-glist')) { arTypeGame = false; arRenderGame(); } });
    L.querySelectorAll('.ar-pickbox').forEach((pb) => {
      const f = pb.dataset.f;
      pb.addEventListener('change', (e) => {
        if (!e.target.classList.contains('ar-pick')) return;
        if (e.target.value === '__type') { arTypePick[f] = true; arRenderPick(f); const i = pb.querySelector('.ar-ptype'); if (i) { i.focus(); i.select(); } return; }
        curChar()[f] = e.target.value; arSave(); arRenderList();
      });
      pb.addEventListener('input', (e) => { if (e.target.classList.contains('ar-ptype')) { curChar()[f] = e.target.value.slice(0, 80); arSave(); arRenderList(); } });
      pb.addEventListener('keydown', (e) => { if (e.target.classList.contains('ar-ptype') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) e.stopPropagation(); });
      pb.addEventListener('click', (e) => { if (e.target.closest('.ar-plist')) { arTypePick[f] = false; arRenderPick(f); } });
    });
    L.querySelector('.ar-new').onclick = () => { const c = newChar(); ar.chars.push(c); ar.sel = c.id; arTypeGame = false; arSave(); arRenderList(); arRenderId(); arRenderGear(); L.querySelector('.ar-f[data-f=name]').select(); };
    L.querySelector('.ar-del').onclick = () => {
      const c = curChar();
      if (!confirmDel(L.querySelector('.ar-del'))) return;
      ar.chars = ar.chars.filter((x) => x.id !== c.id);
      if (!ar.chars.length) ar.chars.push(newChar());
      ar.sel = ar.chars[0].id; arSave(); arRenderList(); arRenderId(); arRenderGear();
    };
    L.querySelectorAll('.ar-f').forEach((f) => f.oninput = () => {
      curChar()[f.dataset.f] = f.value; arSave();
      if (['name', 'game', 'role'].includes(f.dataset.f)) { arRenderList(); R.querySelector('.ar-who').textContent = curChar().name; }
    });
    const file = L.querySelector('.ar-file');
    L.querySelector('.ar-portrait').onclick = () => file.click();
    file.onchange = () => {
      const f = file.files[0]; if (!f) return;
      const img = new Image();
      img.onload = () => {          // shrink to 360px square so it saves small
        const s = 360, cv = document.createElement('canvas'); cv.width = cv.height = s;
        const k = Math.max(s / img.width, s / img.height), w = img.width * k, h = img.height * k;
        cv.getContext('2d').drawImage(img, (s - w) / 2, (s - h) / 2, w, h);
        curChar().portrait = cv.toDataURL('image/jpeg', 0.85); arSave();
        arRenderId(); arRenderList(); URL.revokeObjectURL(img.src);
      };
      img.src = URL.createObjectURL(f); file.value = '';
    };
    const gear = R.querySelector('.ar-gear');
    gear.addEventListener('input', (e) => {
      const rows = e.target.closest('.rows'), row = e.target.closest('.row'); if (!rows || !row || e.target.tagName === 'SELECT') return;
      curChar()[rows.dataset.k].find((r) => r.id === row.dataset.id)[e.target.dataset.f] = e.target.value; arSave();
    });
    gear.addEventListener('change', (e) => {
      const rows = e.target.closest('.rows'), row = e.target.closest('.row'); if (!rows || !row) return;
      const r = curChar()[rows.dataset.k].find((x) => x.id === row.dataset.id); if (!r) return;
      if (e.target.tagName === 'SELECT') {
        if (e.target.value === '__own') { r.slot = ''; r.own = true; arSave(); arRenderGear(); const i = gear.querySelector(`.row[data-id="${r.id}"] .f-slot`); if (i) i.focus(); return; }
        r.slot = e.target.value; r.own = false; arSave(); return;
      }
      // an emptied own slot goes back to the list
      if (e.target.dataset.f === 'slot' && !e.target.value.trim()) { r.slot = ''; r.own = false; arSave(); arRenderGear(); }
    });
    gear.addEventListener('click', (e) => {
      const c = curChar();
      if (e.target.dataset.add) {
        const k = e.target.dataset.add;
        c[k].push({ id: uid(), slot: '', item: '', note: '' });
        arSave(); arRenderGear();
        const last = gear.querySelector(`.rows[data-k="${k}"] .row:last-child .f-slot`); last && last.focus();
      } else if (e.target.classList.contains('del')) {
        const k = e.target.closest('.rows').dataset.k;
        c[k] = c[k].filter((r) => r.id !== e.target.closest('.row').dataset.id); arSave(); arRenderGear();
      }
    });
    R.querySelector('.ar-export').onclick = arExport;
    arRenderList(); arRenderId(); arRenderGear(); arLoadGames();
  }

  // two-click delete instead of a popup
  function confirmDel(btn) {
    if (btn.classList.contains('armed')) { btn.classList.remove('armed'); btn.textContent = 'Delete'; return true; }
    btn.classList.add('armed'); btn.textContent = 'Sure?';
    setTimeout(() => { btn.classList.remove('armed'); btn.textContent = 'Delete'; }, 2500);
    return false;
  }

  /* ---------- picture drawing (canvas) ---------- */
  function goldGrad(ctx, x, y, w, h) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#f7e08a'); g.addColorStop(.45, '#d4a640'); g.addColorStop(.7, '#9c7322'); g.addColorStop(1, '#f0cf6e');
    return g;
  }
  // draws one of the page's SVG <symbol>s (corner, divider, emblem) onto the canvas
  function drawSymbol(ctx, id, x, y, w, h, flipX, flipY) {
    const sym = document.getElementById(id); if (!sym) return;
    const vb = sym.getAttribute('viewBox').split(/\s+/).map(Number);
    ctx.save();
    ctx.translate(x + (flipX ? w : 0), y + (flipY ? h : 0));
    ctx.scale((w / vb[2]) * (flipX ? -1 : 1), (h / vb[3]) * (flipY ? -1 : 1));
    const gold = goldGrad(ctx, 0, 0, vb[2], vb[3]);
    const walk = (el, inh) => {
      const a = (n) => el.getAttribute && el.getAttribute(n);
      const st = { fill: a('fill') ?? inh.fill, stroke: a('stroke') ?? inh.stroke, sw: a('stroke-width') ?? inh.sw, dash: a('stroke-dasharray') ?? inh.dash, tf: a('transform') };
      ctx.save();
      if (st.tf) { const m = st.tf.match(/translate\(([-\d.]+)[ ,]+([-\d.]+)\)/); if (m) ctx.translate(+m[1], +m[2]); }
      let path = null;
      if (el.tagName === 'path') path = new Path2D(el.getAttribute('d'));
      if (el.tagName === 'circle') { path = new Path2D(); path.arc(+a('cx'), +a('cy'), +a('r'), 0, Math.PI * 2); }
      if (path) {
        const col = (v) => (!v || v === 'none' ? null : v.startsWith('url') ? gold : v);
        if (col(st.fill)) { ctx.fillStyle = col(st.fill); ctx.fill(path); }
        if (col(st.stroke) && st.fill === 'none') {
          ctx.strokeStyle = col(st.stroke); ctx.lineWidth = +st.sw || 1; ctx.lineCap = 'round';
          ctx.setLineDash(st.dash ? st.dash.split(/[ ,]+/).map(Number) : []); ctx.stroke(path);
        }
      }
      [...el.children].forEach((ch) => walk(ch, st));
      ctx.restore();
    };
    [...sym.children].forEach((ch) => walk(ch, { fill: null, stroke: null, sw: null, dash: null }));
    ctx.restore();
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function fitText(ctx, t, maxW) { t = String(t || ''); if (ctx.measureText(t).width <= maxW) return t; while (t && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1); return t + '…'; }

  async function drawCard(c) {
    const SERIF = '"Cinzel","Palatino Linotype","Book Antiqua",Georgia,serif', BODY = '"Palatino Linotype","Book Antiqua",Georgia,serif';
    const W = 1000, rowH = 46;
    const sections = [
      ['ARMOUR', c.armor.filter((r) => r.item || r.slot).map((r) => [r.slot, r.item])],
      ...[['WEAPONS', 'weapons'], ['VEHICLES', 'vehicles'], ['PETS', 'pets'], ['OTHER GEAR', 'other']]
        .map(([t, k]) => [t, (c[k] || []).filter((r) => r.item).map((r) => [r.item, [r.slot, r.note].filter(Boolean).join(' · ')])])
    ].filter((s) => s[1].length);
    const notesH = c.notes ? 70 : 0;
    const H = Math.max(900, 420 + notesH + sections.reduce((a, s) => a + 90 + s[1].length * rowH, 0) + 110);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');

    // background
    const bg = ctx.createRadialGradient(W * .6, H * .3, 50, W * .5, H * .5, H * .8);
    bg.addColorStop(0, '#3a1a5a'); bg.addColorStop(.5, '#1a0b29'); bg.addColorStop(1, '#07040b');
    roundRect(ctx, 0, 0, W, H, 40); ctx.fillStyle = bg; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = goldGrad(ctx, 0, 0, W, H); roundRect(ctx, 14, 14, W - 28, H - 28, 30); ctx.stroke();
    ctx.lineWidth = 1; roundRect(ctx, 26, 26, W - 52, H - 52, 22); ctx.stroke();
    const cs = 150;
    drawSymbol(ctx, 'corner', 20, 20, cs, cs); drawSymbol(ctx, 'corner', W - 20 - cs, 20, cs, cs, true);
    drawSymbol(ctx, 'corner', 20, H - 20 - cs, cs, cs, false, true); drawSymbol(ctx, 'corner', W - 20 - cs, H - 20 - cs, cs, cs, true, true);

    // portrait
    const px = 110, py = 95, ps = 210;
    ctx.save(); ctx.beginPath(); ctx.arc(px + ps / 2, py + ps / 2, ps / 2, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = '#12081c'; ctx.fill();
    if (c.portrait) {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = c.portrait; });
      ctx.clip(); ctx.drawImage(img, px, py, ps, ps);
    } else { ctx.clip(); drawSymbol(ctx, 'emblem', px + 25, py + 25, ps - 50, ps - 50); }
    ctx.restore();
    ctx.lineWidth = 5; ctx.strokeStyle = goldGrad(ctx, px, py, ps, ps);
    ctx.beginPath(); ctx.arc(px + ps / 2, py + ps / 2, ps / 2 + 4, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(px + ps / 2, py + ps / 2, ps / 2 + 13, 0, Math.PI * 2); ctx.stroke();

    // name & details
    const tx = px + ps + 50, tw = W - tx - 90;
    ctx.textBaseline = 'alphabetic'; ctx.fillStyle = goldGrad(ctx, tx, 120, 300, 80);
    ctx.font = `600 56px ${SERIF}`; ctx.fillText(fitText(ctx, c.name || 'Unnamed', tw), tx, 175);
    ctx.fillStyle = '#eadfc8'; ctx.font = `28px ${BODY}`;
    ctx.fillText(fitText(ctx, [c.role, c.level && (/^\d+$/.test(c.level) ? `Level ${c.level}` : c.level)].filter(Boolean).join('  ·  ') || ' ', tw), tx, 225);
    ctx.fillStyle = '#a593b8'; ctx.font = `22px ${SERIF}`;
    ctx.fillText(fitText(ctx, (c.game || '').toUpperCase(), tw), tx, 268);
    drawSymbol(ctx, 'divider', W / 2 - 260, 345, 520, 42);

    let y = 420;
    if (c.notes) {
      ctx.fillStyle = '#cbbfd8'; ctx.font = `italic 24px ${BODY}`; ctx.textAlign = 'center';
      ctx.fillText(fitText(ctx, c.notes.replace(/\s+/g, ' '), W - 220), W / 2, y + 10); ctx.textAlign = 'left';
      y += notesH;
    }
    for (const [title, rows] of sections) {
      ctx.fillStyle = goldGrad(ctx, 100, y - 30, 300, 40); ctx.font = `26px ${SERIF}`;
      ctx.fillText(title.split('').join(String.fromCharCode(8202)), 110, y);
      const tWidth = ctx.measureText(title.split('').join(String.fromCharCode(8202))).width;
      ctx.strokeStyle = 'rgba(212,166,64,.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(130 + tWidth, y - 9); ctx.lineTo(W - 110, y - 9); ctx.stroke();
      y += 22;
      rows.forEach(([a, b], i) => {
        if (i % 2 === 0) { ctx.fillStyle = 'rgba(107,52,163,.18)'; roundRect(ctx, 100, y, W - 200, rowH - 6, 10); ctx.fill(); }
        ctx.fillStyle = '#d4a640'; ctx.beginPath(); ctx.moveTo(122, y + 20); ctx.lineTo(128, y + 14); ctx.lineTo(134, y + 20); ctx.lineTo(128, y + 26); ctx.fill();
        const isArmor = title === 'ARMOUR';
        ctx.font = isArmor ? `20px ${SERIF}` : `25px ${BODY}`; ctx.fillStyle = isArmor ? '#a593b8' : '#f2e8d2';
        ctx.fillText(fitText(ctx, isArmor ? (a || '').toUpperCase() : a, isArmor ? 210 : 420), 150, y + 28);
        ctx.font = `25px ${BODY}`; ctx.fillStyle = isArmor ? '#f2e8d2' : '#b9a9cb';
        ctx.textAlign = isArmor ? 'left' : 'right';
        ctx.fillText(fitText(ctx, b || '', isArmor ? W - 500 : 300), isArmor ? 380 : W - 125, y + 28);
        ctx.textAlign = 'left';
        y += rowH;
      });
      y += 68;
    }
    // footer
    ctx.textAlign = 'center'; ctx.fillStyle = goldGrad(ctx, W / 2 - 100, H - 90, 200, 40);
    ctx.font = `18px ${SERIF}`; ctx.fillText('T H E   W I N D O W S   B O O K   ·   A R M O U R Y', W / 2, H - 62);
    ctx.textAlign = 'left';
    return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/png'));
  }

  /* =======================================================
     NAME GENERATOR
     ======================================================= */
  // Each style is a word bank. A field a style leaves out is borrowed from Fantasy (or the shared bank),
  // so every "For a" works with every style.
  //   m / f: first names · last: family names or epithets · adj + noun: group words (noun is plural)
  //   thing: singular objects (taverns, places, items) · beast: creatures · pet / mount / ship: names
  //   pp + ps: place-name parts · item: weapon / gear types · spell: ability words · tag: gamertag words
  const W = {
    fantasy: {
      m: ['Aelric', 'Brannor', 'Caldus', 'Dorian', 'Elric', 'Fenwick', 'Galen', 'Halric', 'Kael', 'Loras', 'Merrik', 'Oren', 'Ryndel', 'Taevin', 'Varian', 'Zarek', 'Aldren', 'Corwin', 'Theron', 'Edric'],
      f: ['Aeryn', 'Brienne', 'Calia', 'Elowen', 'Faelyn', 'Isolde', 'Kaelith', 'Lyria', 'Maelis', 'Nimara', 'Rowena', 'Seraphine', 'Talia', 'Vaela', 'Ysolde', 'Ariana', 'Celestine', 'Mirelle', 'Elara', 'Liora'],
      last: ['Stormborn', 'Ashwalker', 'Brightblade', 'Duskbane', 'Silverleaf', 'Ravencrest', 'Thornheart', 'Goldmantle', 'Nightbloom', 'Dawnspear', 'Ironveil', 'Starfall', 'Oakenshield', 'Swiftwind', 'Highmoor', 'Lightbringer'],
      adj: ['Gilded', 'Silver', 'Crimson', 'Eternal', 'Ancient', 'Radiant', 'Hollow', 'Emerald', 'Wandering', 'Sacred', 'Moonlit', 'Golden', 'Valiant', 'Verdant'],
      noun: ['Lions', 'Sentinels', 'Wardens', 'Griffins', 'Blades', 'Knights', 'Seekers', 'Guardians', 'Heralds', 'Stags', 'Dragons', 'Paladins'],
      thing: ['Crown', 'Dragon', 'Griffin', 'Stag', 'Lantern', 'Rose', 'Chalice', 'Shield', 'Unicorn', 'Tower', 'Oak', 'Harp'],
      beast: ['Wyrm', 'Drake', 'Basilisk', 'Manticore', 'Troll', 'Chimera', 'Hydra', 'Gryphon', 'Wyvern', 'Ogre', 'Cockatrice', 'Behemoth'],
      pet: ['Ember', 'Pip', 'Sir Fluffington', 'Moonpaw', 'Bramble', 'Thistle', 'Lady Whiskers', 'Acorn', 'Glimmer', 'Puck', 'Sprig', 'Wisp'],
      mount: ['Starmane', 'Galeheart', 'Silverhoof', 'Dawnrunner', 'Thunderhoof', 'Windchaser', 'Brightwing', 'Moonstride', 'Sunfire', 'Frostmane'],
      ship: ['Wind', 'Gale', 'Star', 'Dawn', 'Thorn', 'Tide', 'Song', 'Spirit', 'Comet', 'Arrow', 'Maiden', 'Crown'],
      pp: ['Ash', 'Bright', 'Elder', 'Gold', 'High', 'Raven', 'Silver', 'Stone', 'Thorn', 'Willow', 'Amber', 'Mist', 'Oak', 'Dawn'],
      ps: ['ford', 'vale', 'hold', 'haven', 'reach', 'mere', 'watch', 'crest', 'dale', 'spire', 'gate', 'wood'],
      item: ['Blade', 'Longsword', 'Staff', 'Bow', 'Warhammer', 'Shield', 'Dagger', 'Amulet', 'Tome', 'Spear', 'Ring', 'Greatsword'],
      spell: ['Bolt', 'Nova', 'Ward', 'Lance', 'Surge', 'Veil', 'Storm', 'Blessing', 'Flare', 'Barrier', 'Wrath', 'Light']
    },
    elven: {
      m: ['Aerendil', 'Caelion', 'Elaran', 'Faelar', 'Galathil', 'Ithilion', 'Laeroth', 'Myriel', 'Naeris', 'Quelenor', 'Sylvaris', 'Thalion', 'Vaerith', 'Aranel', 'Elandor', 'Ilphas'],
      f: ['Aelindra', 'Caelynn', 'Elanwe', 'Faenya', 'Galadwen', 'Ilyrana', 'Lirael', 'Mirethil', 'Naivara', 'Sariel', 'Silvanna', 'Thessaly', 'Vaelora', 'Yllanis', 'Aerwyn', 'Lethariel'],
      last: ['Moonwhisper', 'Starleaf', 'Silverbough', 'Dawnpetal', 'Windsong', 'Mistglade', 'Sunshadow', 'Duskbloom', 'Brightriver', 'Featherfall', 'Nightbreeze', 'Ashgrove'],
      adj: ['Silver', 'Moonlit', 'Starlit', 'Whispering', 'Evergreen', 'Twilight', 'Gleaming', 'Ancient', 'Sylvan', 'Dawnlit', 'Verdant', 'Pale'],
      noun: ['Leaves', 'Wardens', 'Bowmen', 'Stars', 'Willows', 'Rangers', 'Songs', 'Blossoms', 'Watchers', 'Wings', 'Groves', 'Lanterns'],
      thing: ['Leaf', 'Moon', 'Star', 'Willow', 'Harp', 'Lily', 'Lantern', 'Feather', 'Grove', 'Spring', 'Bough', 'Pearl'],
      beast: ['Moonstag', 'Treant', 'Wisp', 'Dryad', 'Silverwolf', 'Faerie Dragon', 'Owlbear', 'Pixie Swarm', 'Thornbeast', 'Sprite'],
      pet: ['Lumen', 'Fern', 'Willow', 'Starling', 'Dewdrop', 'Silvi', 'Petal', 'Nimble', 'Moss', 'Lark', 'Elowen', 'Sorrel'],
      mount: ['Moonhoof', 'Silverstag', 'Starwind', 'Dawnmist', 'Whisperhorn', 'Leafdancer', 'Glimmerhoof', 'Mistrunner'],
      ship: ['Swan', 'Willow', 'Starlight', 'Leaf', 'Moonsong', 'Pearl', 'Whisper', 'Lily'],
      pp: ['Sil', 'Ael', 'Ith', 'Lor', 'Cael', 'Mir', 'Thal', 'Ely', 'Quel', 'Nar'],
      ps: ['ondë', 'anor', 'ithil', 'aris', 'enor', 'avel', 'ilien', 'oriel', 'wen', 'dell'],
      item: ['Longbow', 'Glaive', 'Circlet', 'Cloak', 'Blade', 'Staff', 'Quiver', 'Lute', 'Bracers', 'Dagger'],
      spell: ['Moonbeam', 'Starfall', 'Whisper', 'Bloom', 'Grace', 'Mist', 'Song', 'Glimmer', 'Renewal', 'Arrow']
    },
    dwarven: {
      m: ['Thorgar', 'Balrik', 'Dorgar', 'Grimnar', 'Brakk', 'Durgan', 'Harbek', 'Kildrak', 'Morgran', 'Orsik', 'Rurik', 'Tordek', 'Ulfgar', 'Vondal', 'Baern', 'Eberk'],
      f: ['Amber', 'Bardryn', 'Dagnal', 'Eldeth', 'Gunnloda', 'Hlin', 'Kathra', 'Kristryd', 'Mardred', 'Riswynn', 'Torbera', 'Vistra', 'Helja', 'Brunhild', 'Dagna', 'Ilde'],
      last: ['Ironfist', 'Stonehammer', 'Deepdelver', 'Forgeheart', 'Goldbeard', 'Anvilborn', 'Coppervein', 'Rockjaw', 'Ale-Barrel', 'Steelbrow', 'Granitehand', 'Emberforge'],
      adj: ['Iron', 'Stone', 'Granite', 'Deep', 'Bronze', 'Mithril', 'Forgeborn', 'Unbroken', 'Mountain', 'Copper', 'Molten', 'Runed'],
      noun: ['Hammers', 'Shields', 'Axes', 'Anvils', 'Delvers', 'Beards', 'Forges', 'Halls', 'Picks', 'Brothers', 'Holds', 'Kegs'],
      thing: ['Anvil', 'Keg', 'Hammer', 'Pick', 'Forge', 'Tankard', 'Axe', 'Beard', 'Boulder', 'Hearth', 'Lantern', 'Gem'],
      beast: ['Rock Wyrm', 'Cave Troll', 'Deep Crawler', 'Magma Golem', 'Tunnel Worm', 'Stone Giant', 'Basilisk', 'Gem Drake'],
      pet: ['Pebble', 'Nugget', 'Rusty', 'Flint', 'Ingot', 'Boulder', 'Gravel', 'Bolt', 'Cinder', 'Copper', 'Tinker', 'Grit'],
      mount: ['Stoneback', 'Ironhorn', 'Hammerhoof', 'Craggy', 'Boulderbash', 'Rockram', 'Forgegoat', 'Granite'],
      ship: ['Anvil', 'Iron Keg', 'Hammerfall', 'Deepdiver', 'Stoneboat', 'Firebelly'],
      pp: ['Khar', 'Iron', 'Kar', 'Stone', 'Deep', 'Bar', 'Gund', 'Dur', 'Kel', 'Ember'],
      ps: ['dum', 'forge', 'hold', 'delve', 'mount', 'barak', 'heim', 'deep', 'gard', 'hall'],
      item: ['Warhammer', 'Battleaxe', 'Pickaxe', 'Tower Shield', 'Maul', 'Crossbow', 'Gauntlets', 'Helm', 'Rune Stone', 'Tankard'],
      spell: ['Rune', 'Smite', 'Forge', 'Bulwark', 'Quake', 'Ember', 'Stand', 'Fury', 'Rally', 'Stoneskin']
    },
    orcish: {
      m: ['Grukk', 'Mozg', 'Thrak', 'Urzog', 'Gorbak', 'Krull', 'Nargol', 'Durbash', 'Ghazrak', 'Skarn', 'Vorgul', 'Brogg', 'Zugrat', 'Ruktar', 'Drogg', 'Uglak'],
      f: ['Garra', 'Shagra', 'Urzula', 'Volka', 'Mogga', 'Sharn', 'Yazga', 'Grisha', 'Borka', 'Ruza', 'Ghora', 'Kazra', 'Ogra', 'Murka', 'Zagga', 'Tusha'],
      last: ['Skullsplitter', 'Bonecrusher', 'Bloodtusk', 'Ironjaw', 'Gutripper', 'the Loud', 'Doomhowl', 'Axebiter', 'Blacktooth', 'Warfist', 'Headtaker', 'Gorebelly'],
      adj: ['Bloody', 'Broken', 'Black', 'Red', 'Rotting', 'Screaming', 'Iron', 'Burning', 'Savage', 'Mad', 'Grim', 'Rusty'],
      noun: ['Tusks', 'Skulls', 'Fists', 'Axes', 'Teeth', 'Brutes', 'Maws', 'Bones', 'Hand', 'Hordes', 'Jaws', 'Wolves'],
      thing: ['Skull', 'Tusk', 'Axe', 'Bone', 'Fist', 'Boar', 'Maw', 'Spike', 'Cleaver', 'Totem', 'Drum', 'Club'],
      beast: ['Warg', 'Boar', 'Ogre', 'Troll', 'Cave Bear', 'Bonewolf', 'Tusker', 'Gutworm', 'Swamp Hydra'],
      pet: ['Chompa', 'Snag', 'Grub', 'Stinky', 'Biter', 'Muk', 'Gnasher', 'Grubby', 'Rotfang', 'Lumpy', 'Krunch', 'Snot'],
      mount: ['Gutripper', 'Bonebreaker', 'Bigtusk', 'Ragefang', 'Mudhoof', 'Snarl', 'Gorefang', 'Thundergut'],
      ship: ['Gutbucket', 'Skullboat', 'Bloodhull', 'Krusher', 'Rustbarge', 'Big Smasha'],
      pp: ['Grom', 'Gor', 'Skul', 'Krag', 'Dur', 'Mog', 'Ghaz', 'Urz', 'Brak', 'Zug'],
      ps: ['gash', 'rok', 'mash', 'nak', 'thul', 'gor', 'dush', 'grak', 'bad', 'zug'],
      item: ['Cleaver', 'Hack Blade', 'Spiked Club', 'War Axe', 'Bone Shield', 'Skull Helm', 'War Drum', 'Hook Blade', 'Big Hammer'],
      spell: ['Roar', 'Smash', 'Rage', 'Bloodlust', 'Charge', 'Stomp', 'Krunch', 'Howl', 'Frenzy', 'Bash']
    },
    norse: {
      m: ['Bjorn', 'Sigurd', 'Ulf', 'Ragnar', 'Halvar', 'Grim', 'Ivar', 'Sven', 'Leif', 'Torvald', 'Gunnar', 'Ketil', 'Erik', 'Harald', 'Olav', 'Knut', 'Arne', 'Vidar'],
      f: ['Thora', 'Eydis', 'Astrid', 'Freydis', 'Hilda', 'Ingrid', 'Sigrun', 'Solveig', 'Gudrun', 'Ragnhild', 'Sif', 'Runa', 'Thyra', 'Ylva', 'Brynja', 'Dagny'],
      father: ['Bjorn', 'Sigurd', 'Ulf', 'Ragnar', 'Halvar', 'Ivar', 'Sven', 'Leif', 'Torvald', 'Gunnar', 'Erik', 'Harald', 'Olav', 'Knut'],
      last: ['the Bold', 'Ironside', 'the Red', 'Wolfheart', 'Frostbeard', 'the Wise', 'Bloodaxe', 'Stormcaller', 'Ravenfeeder', 'the Fearless', 'Skullsplitter', 'Fairhair'],
      adj: ['Iron', 'Frost', 'Raven', 'Wolf', 'Storm', 'Blood', 'Thunder', 'Ash', 'Bear', 'Fjord', 'Winter', 'Rune'],
      noun: ['Jarls', 'Shieldwall', 'Huskarls', 'Wolves', 'Raiders', 'Kin', 'Axes', 'Sons', 'Ravens', 'Berserkers', 'Skalds', 'Shields'],
      thing: ['Raven', 'Wolf', 'Longship', 'Mead Horn', 'Rune', 'Axe', 'Hammer', 'Bear', 'Shield', 'Serpent', 'Hall', 'Elk'],
      beast: ['Draugr', 'Jotun', 'Lindworm', 'Troll', 'Fenris Wolf', 'Sea Serpent', 'Frost Giant', 'Root-Gnawer', 'Mara'],
      pet: ['Fenrir', 'Skoll', 'Hati', 'Huginn', 'Muninn', 'Frost', 'Ylva', 'Ulfr', 'Birna', 'Rune', 'Snorri', 'Loki'],
      mount: ['Sleet', 'Hrimfaxi', 'Gullfaxi', 'Storm-Mane', 'Fjordrunner', 'Frosthoof', 'Grani', 'Thunder-Steed'],
      ship: ['Wave-Wolf', 'Sea-Raven', 'Storm-Serpent', 'Frost-Dragon', 'Long Serpent', 'Ice-Bear', 'Fjord-Runner', 'Wind-Mare', 'Whale-Road'],
      pp: ['Frost', 'Ulf', 'Raven', 'Thor', 'Skarn', 'Hel', 'Kol', 'Grim', 'Sig', 'Vind'],
      ps: ['heim', 'gard', 'vik', 'fjord', 'by', 'stad', 'holm', 'dal', 'nes', 'havn'],
      item: ['Bearded Axe', 'Seax', 'Round Shield', 'Spear', 'Mead Horn', 'Arm Ring', 'Rune Stone', 'Warhammer', 'Helm'],
      spell: ['Rune', 'Fury', 'Howl', 'Thunder', 'Frostbite', 'Rage', 'Warcry', 'Skald Song', 'Wrath', 'Blizzard']
    },
    celtic: {
      m: ['Aedan', 'Bran', 'Cathal', 'Diarmuid', 'Eamon', 'Fionn', 'Kieran', 'Lorcan', 'Oisin', 'Ronan', 'Tadhg', 'Cormac', 'Niall', 'Declan', 'Ruairi', 'Seamus'],
      f: ['Aisling', 'Brigid', 'Caoimhe', 'Deirdre', 'Eithne', 'Fionnuala', 'Grainne', 'Maeve', 'Niamh', 'Orla', 'Saoirse', 'Siobhan', 'Roisin', 'Aoife', 'Clodagh', 'Etain'],
      last: ['of the Mists', 'MacBrannon', "O'Riordan", 'the Hound', 'Greenmantle', 'Oakheart', 'Mac Lir', 'of the Isles', 'Stonecircle', 'the Druid', 'Wolfsbane', "O'Dowd"],
      adj: ['Green', 'Misty', 'Wild', 'Old', 'Sacred', 'Hidden', 'Twilight', 'Silver', 'Thorned', 'Stone', 'Holly', 'Oaken'],
      noun: ['Druids', 'Wolfhounds', 'Bards', 'Stones', 'Oaks', 'Torcs', 'Hills', 'Clans', 'Ravens', 'Boars', 'Harps', 'Mists'],
      thing: ['Harp', 'Clover', 'Torc', 'Stag', 'Oak', 'Cauldron', 'Selkie', 'Hound', 'Thistle', 'Cairn', 'Holly', 'Salmon'],
      beast: ['Banshee', 'Kelpie', 'Selkie', 'Fomorian', 'Pooka', 'Dullahan', 'Each-Uisge', 'Cu Sith', 'Barghest'],
      pet: ['Clover', 'Bran', 'Biscuit', 'Murphy', 'Paddy', 'Heather', 'Bracken', 'Shamrock', 'Fern', 'Dougal', 'Moira', 'Toffee'],
      mount: ['Mistmane', 'Greenhoof', 'Selkiesong', 'Glenrunner', 'Cairnstrider', 'Heatherwind', 'Morning Star'],
      ship: ['Selkie', 'Curragh', 'Sea-Harp', 'Mist Wanderer', 'Wave Maiden', 'Green Isle'],
      pp: ['Kil', 'Bally', 'Glen', 'Dun', 'Inis', 'Ard', 'Ros', 'Lough', 'Carrick', 'Tir'],
      ps: ['more', 'dare', 'na', 'lin', 'beg', 'mor', 'gal', 'allen', 'ross', 'ard'],
      item: ['Claymore', 'Torc', 'Harp', 'Spear', 'Shield', 'Brooch', 'Cauldron', 'Sling', 'Staff', 'Cloak'],
      spell: ['Mist', 'Blessing', 'Curse', 'Song', 'Wildgrowth', 'Geas', 'Glamour', 'Thorns', 'Call', 'Ward']
    },
    mythic: {
      m: ['Aristos', 'Damon', 'Leander', 'Nikandros', 'Orestes', 'Theodoros', 'Lysander', 'Kallias', 'Marcus', 'Lucius', 'Cassius', 'Felix', 'Atlas', 'Castor', 'Ajax', 'Silvanus'],
      f: ['Andromeda', 'Calliope', 'Daphne', 'Helena', 'Ione', 'Kassandra', 'Lyra', 'Penelope', 'Thalia', 'Xanthe', 'Aurelia', 'Livia', 'Octavia', 'Selene', 'Phoebe', 'Iris'],
      last: ['of Sparta', 'of Athens', 'the Lionhearted', 'Aurelius', 'Maximus', 'Heliades', 'Stormborn', 'the Wise', 'of Corinth', 'Augustus', 'Valerius', 'son of Zeus'],
      adj: ['Golden', 'Olympian', 'Eternal', 'Bronze', 'Immortal', 'Laurel', 'Marble', 'Divine', 'Titan', 'Imperial', 'Sun-Crowned', 'Ivory'],
      noun: ['Legion', 'Phalanx', 'Spartans', 'Titans', 'Oracles', 'Centurions', 'Muses', 'Heroes', 'Gladiators', 'Senate', 'Eagles', 'Myrmidons'],
      thing: ['Laurel', 'Eagle', 'Lyre', 'Olive', 'Owl', 'Amphora', 'Trident', 'Column', 'Torch', 'Chariot', 'Lion', 'Aegis'],
      beast: ['Minotaur', 'Cyclops', 'Gorgon', 'Harpy', 'Cerberus', 'Hydra', 'Chimera', 'Kraken', 'Sphinx', 'Siren', 'Talos', 'Typhon'],
      pet: ['Argos', 'Pegasus', 'Nike', 'Athena', 'Zeus', 'Olive', 'Hermes', 'Apollo', 'Juno', 'Nyx', 'Echo', 'Atlas'],
      mount: ['Pegasus', 'Arion', 'Bucephalus', 'Xanthos', 'Aethon', 'Phlegon', 'Celer', 'Aurora'],
      ship: ['Argo', 'Triton', 'Poseidon', 'Odyssey', 'Andromeda', 'Nike', 'Aurora', 'Helios'],
      pp: ['Ath', 'Cor', 'Thes', 'Myk', 'Del', 'Kal', 'Ol', 'Ith', 'Lyk', 'Sar'],
      ps: ['ena', 'inth', 'alos', 'opolis', 'aion', 'ymus', 'ara', 'ium', 'ia', 'os'],
      item: ['Spear', 'Gladius', 'Aspis Shield', 'Trident', 'Bow', 'Laurel Crown', 'Helm', 'Javelin', 'Lyre', 'Sandals'],
      spell: ['Wrath', 'Blessing', 'Thunder', 'Prophecy', 'Aegis', 'Fury', 'Lightning', 'Oracle', 'Gaze', 'Favour']
    },
    japanese: {
      m: ['Haruto', 'Ren', 'Sota', 'Takeshi', 'Daiki', 'Kenji', 'Hiroshi', 'Ryuu', 'Kaito', 'Akira', 'Shin', 'Yuto', 'Jiro', 'Masaru', 'Kazuki', 'Tatsuya'],
      f: ['Sakura', 'Hana', 'Yui', 'Aoi', 'Rin', 'Mei', 'Akane', 'Hikari', 'Kaede', 'Yuki', 'Mio', 'Ayame', 'Natsuki', 'Sora', 'Emi', 'Kiyomi'],
      last: ['Takeda', 'Kurosawa', 'Hayashi', 'Matsuda', 'Shimizu', 'Fujiwara', 'Kagami', 'Tachibana', 'Arakawa', 'Mori', 'Kuroda', 'Sanada', 'Hoshino', 'Ishida'],
      adj: ['Crimson', 'Silent', 'Rising', 'Jade', 'Thunder', 'Falling', 'Hidden', 'Iron', 'Lotus', 'Moon', 'Black', 'Cherry'],
      noun: ['Ronin', 'Blossoms', 'Shogunate', 'Shadows', 'Blades', 'Cranes', 'Dragons', 'Fangs', 'Oni', 'Foxes', 'Lanterns', 'Clan'],
      thing: ['Blossom', 'Crane', 'Lantern', 'Koi', 'Fox', 'Tiger', 'Bamboo', 'Fan', 'Gate', 'Moon', 'Dragon', 'Teapot'],
      beast: ['Oni', 'Kitsune', 'Tengu', 'Kappa', 'Jorogumo', 'Nue', 'Yuki-onna', 'Gashadokuro', 'Orochi', 'Baku'],
      pet: ['Mochi', 'Kuro', 'Sushi', 'Tama', 'Hachi', 'Momo', 'Kiko', 'Pochi', 'Yuzu', 'Dango', 'Shiro', 'Kumo'],
      mount: ['Kaze', 'Raijin', 'Hayate', 'Tsuki', 'Kuroshio', 'Ikazuchi', 'Shiden', 'Akatsuki'],
      ship: ['Sakura Maru', 'Kaze Maru', 'Ryujin', 'Tsunami', 'Hoshi Maru', 'Akatsuki', 'Shiokaze'],
      pp: ['Kuro', 'Shira', 'Taka', 'Matsu', 'Kawa', 'Yama', 'Hoshi', 'Kiri', 'Tsuki', 'Ishi'],
      ps: ['mura', 'gawa', 'yama', 'saki', 'shima', 'zaka', 'hara', 'no-sato', 'oka', 'mori'],
      item: ['Katana', 'Wakizashi', 'Naginata', 'Yumi Bow', 'Kunai', 'Tanto', 'Tessen Fan', 'Kabuto', 'Shuriken', 'Odachi'],
      spell: ['Strike', 'Flash', 'Dance', 'Kiai', 'Breath', 'Shadowstep', 'Petal Storm', 'Iaido', 'Wind', 'Spirit']
    },
    eastern: {
      m: ['Wei', 'Jian', 'Long', 'Feng', 'Hao', 'Lei', 'Zhen', 'Bo', 'Yun', 'Tian', 'Kai', 'Ming', 'Shan', 'Xiao', 'Jun', 'Guang'],
      f: ['Mei', 'Lian', 'Xue', 'Ying', 'Hua', 'Lan', 'Yue', 'Jing', 'Ling', 'Qing', 'Shu', 'Yan', 'Zhi', 'Rou', 'Xia', 'Fang'],
      last: ['Li', 'Wang', 'Zhang', 'Chen', 'Liu', 'Lin', 'Zhao', 'Huang', 'Zhou', 'Wu', 'Xu', 'Sun', 'Ma', 'Hu', 'Guo', 'Feng'],
      adj: ['Jade', 'Azure', 'Golden', 'Celestial', 'Crimson', 'Silent', 'Heavenly', 'Iron', 'Lotus', 'Thousand-Year', 'White', 'Imperial'],
      noun: ['Sect', 'Lotus', 'Dragons', 'Tigers', 'Cranes', 'Pavilion', 'Swords', 'Phoenixes', 'Palms', 'Sages', 'Mountain', 'Order'],
      thing: ['Dragon', 'Phoenix', 'Lotus', 'Tiger', 'Crane', 'Pearl', 'Bamboo', 'Peony', 'Jade', 'Lantern', 'Tortoise', 'Plum'],
      beast: ['Jiangshi', 'Huli Jing', 'Taotie', 'Qilin', 'Bai Ze', 'Nian', 'Hundun', 'Jade Serpent', 'Fenghuang', 'Pixiu'],
      pet: ['Baozi', 'Panda', 'Dumpling', 'Mantou', 'Lucky', 'Xiaobai', 'Tofu', 'Lychee', 'Mao', 'Jiaozi', 'Peach', 'Lotus'],
      mount: ['Red Hare', 'Cloud Strider', 'Jade Steed', 'Thunder Qilin', 'Swift Wind', 'Golden Crane', 'Storm Dragon'],
      ship: ['Jade Junk', 'Pearl Dragon', 'Dragon Boat', 'Lotus', 'Golden Phoenix', 'Cloud Sail'],
      pp: ['Long', 'Yun', 'Tian', 'Bai', 'Qing', 'Hua', 'Jin', 'Shan', 'Ling', 'Feng'],
      ps: ['zhou', 'shan', 'jiang', 'cheng', 'an', 'he', 'gu', 'tai', 'ling', 'men'],
      item: ['Jian Sword', 'Dao Saber', 'Guandao', 'Staff', 'Fan', 'Spear', 'Jade Pendant', 'Chain Whip', 'Hook Swords', 'Talisman'],
      spell: ['Palm', 'Fist', 'Qi Burst', 'Sword Dance', 'Lotus Step', 'Dragon Breath', 'Heaven Strike', 'Meridian Seal', 'Wind Step', 'Thunder Palm']
    },
    desert: {
      m: ['Amir', 'Darius', 'Farid', 'Hakim', 'Jalal', 'Kasim', 'Malik', 'Nadir', 'Rashid', 'Samir', 'Tariq', 'Zahir', 'Khalid', 'Omar', 'Bashir', 'Idris'],
      f: ['Amira', 'Dalia', 'Farah', 'Jamila', 'Laila', 'Nadia', 'Noor', 'Samira', 'Yasmin', 'Zahra', 'Soraya', 'Layla', 'Rania', 'Safiya', 'Zara', 'Inaya'],
      last: ['al-Rashid', 'ibn Tariq', 'of the Sands', 'the Falcon', 'al-Zahir', 'Sunblade', 'ibn Malik', 'Dunewalker', 'of the Oasis', 'al-Hakim', 'Scorpionsting', 'the Wanderer'],
      adj: ['Golden', 'Burning', 'Scarlet', 'Endless', 'Hidden', 'Shifting', 'Sun-Scorched', 'Saffron', 'Brass', 'Crescent', 'Silent', 'Copper'],
      noun: ['Sands', 'Scorpions', 'Falcons', 'Djinn', 'Nomads', 'Caravans', 'Dunes', 'Blades', 'Jackals', 'Suns', 'Sultans', 'Riders'],
      thing: ['Lamp', 'Scimitar', 'Camel', 'Crescent', 'Falcon', 'Oasis', 'Carpet', 'Scorpion', 'Palm', 'Sun', 'Jackal', 'Lotus'],
      beast: ['Djinn', 'Ifrit', 'Ghoul', 'Sand Wyrm', 'Roc', 'Manticore', 'Marid', 'Scorpion King', 'Lamassu'],
      pet: ['Sultan', 'Saffron', 'Pasha', 'Simba', 'Zara', 'Dune', 'Cumin', 'Sahara', 'Jasmine', 'Mirage', 'Amber', 'Dates'],
      mount: ['Sandstorm', 'Sirocco', 'Mirage', 'Dunedancer', 'Golden Hoof', 'Sunrunner', 'Simoom', 'Desert Rose'],
      ship: ['Sand Skiff', 'Crescent', 'Golden Dhow', 'Mirage', 'Sun Barge', 'Dune Sailer'],
      pp: ['Al', 'Qas', 'Zah', 'Sar', 'Bah', 'Mar', 'Kha', 'Dar', 'Ras', 'Sha'],
      ps: ['ir', 'abad', 'ara', 'ad', 'ah', 'iyya', 'un', 'eem', 'oud', 'an'],
      item: ['Scimitar', 'Khanjar', 'Lamp', 'Turban', 'Shamshir', 'Recurve Bow', 'Spear', 'Amulet', 'Carpet', 'Round Shield'],
      spell: ['Mirage', 'Sandstorm', 'Sunfire', 'Wish', 'Heatwave', 'Whirlwind', 'Scorch', 'Veil', 'Djinn Call', 'Dust Devil']
    },
    medieval: {
      m: ['William', 'Henry', 'Geoffrey', 'Edmund', 'Roland', 'Walter', 'Godfrey', 'Hugh', 'Robert', 'Baldwin', 'Thomas', 'Richard', 'Gilbert', 'Osric', 'Percival', 'Reginald'],
      f: ['Eleanor', 'Matilda', 'Isabel', 'Alice', 'Beatrice', 'Joan', 'Agnes', 'Cecily', 'Edith', 'Margery', 'Rosamund', 'Gwendolyn', 'Philippa', 'Juliana', 'Emma', 'Maud'],
      last: ['of York', 'Ashford', 'Blackwood', 'de Montfort', 'Fairfax', 'Hawthorne', 'Longbottom', 'Mortimer', 'Thatcher', 'Fletcher', 'Ravensworth', 'Whitmore'],
      adj: ['Royal', 'Black', 'White', 'Red', 'Iron', 'Noble', 'Loyal', 'Holy', 'Free', 'Old', 'Hallowed', 'Grey'],
      noun: ['Knights', 'Lancers', 'Company', 'Guard', 'Order', 'Bannermen', 'Archers', 'Crusaders', 'Templars', 'Brotherhood', 'Watch', 'Swords'],
      thing: ['Boar', 'Lion', 'Stag', 'Crown', 'Plough', 'Swan', 'Cross', 'Bell', 'Mill', 'Goose', 'Bull', 'Horseshoe'],
      beast: ['Wolf Pack', 'Black Knight', 'Brigand King', 'Plague Rat', 'Dire Boar', 'Highwayman', 'Bandit Lord'],
      pet: ['Biscuit', 'Rufus', 'Bramble', 'Duke', 'Patch', 'Rosie', 'Barley', 'Nutmeg', 'Baron', 'Muffin', 'Tuck', 'Daisy'],
      mount: ['Valiant', 'Thunder', 'Bayard', 'Galahad', 'Old Faithful', 'Hector', 'Greymist', 'Copper'],
      ship: ['Mary Rose', 'Holy Cross', 'Golden Hind', 'Saint George', 'Grace', 'Red Lion', 'Lady Anne'],
      pp: ['Ash', 'Black', 'Kings', 'Ox', 'Thorn', 'Brook', 'Wych', 'Bram', 'Wick', 'Elm'],
      ps: ['ford', 'bury', 'ton', 'ham', 'wick', 'stead', 'ley', 'chester', 'by', 'field'],
      item: ['Longsword', 'Halberd', 'Mace', 'Lance', 'Longbow', 'Kite Shield', 'Flail', 'Crossbow', 'Morning Star', 'Arming Sword'],
      spell: ['Charge', 'Rally', 'Volley', 'Shield Wall', 'Cleave', 'Prayer', 'Valour', 'Taunt', 'Riposte', 'Oath']
    },
    pirate: {
      m: ['Jack', 'Bartholomew', 'Silas', 'Edward', 'Calico', 'Henry', 'Jonah', 'Flint', 'Barnaby', 'Ezekiel', 'Morgan', 'Rackham', 'Davy', 'Tobias', 'Ned', 'Mordecai'],
      f: ['Anne', 'Mary', 'Grace', 'Bess', 'Ching', 'Ruby', 'Scarlett', 'Jacquotte', 'Molly', 'Pearl', 'Marina', 'Coral', 'Rosa', 'Delphine', 'Kat', 'Sadie'],
      last: ['Blackheart', 'Saltbeard', 'One-Eye', 'Pegleg', 'the Kraken', 'Rumbelly', 'Cutlass', 'Stormwake', 'Deadeye', 'the Drowned', 'Goldtooth', 'Barnacle'],
      adj: ['Salty', 'Black', 'Bloody', 'Drunken', 'Rusty', 'Sunken', 'Mad', 'Cursed', 'Jolly', 'Scurvy', 'Rotten', 'Golden'],
      noun: ['Buccaneers', 'Corsairs', 'Sea Dogs', 'Cutthroats', 'Privateers', 'Scallywags', 'Mutineers', 'Krakens', 'Gulls', 'Brethren', 'Wreckers', 'Crew'],
      thing: ['Anchor', 'Parrot', 'Kraken', 'Cutlass', 'Doubloon', 'Mermaid', 'Barrel', 'Compass', 'Skull', 'Cannon', 'Gull', 'Rum Keg'],
      beast: ['Kraken', 'Leviathan', 'Sea Hag', 'Ghost Captain', 'Giant Crab', 'Siren', 'Megalodon', 'Drowned One'],
      pet: ['Polly', 'Captain Squawk', 'Barnacle', 'Bilge', 'Rumpot', 'Kipper', 'Scuttle', 'Pegleg', 'Shrimp', 'Doubloon', 'Salty', 'Biscuit'],
      mount: ['Seafoam', 'Wavebreaker', 'Saltmane', 'Tidecaller', 'Squall', 'Rumrunner'],
      ship: ['Revenge', 'Black Gull', 'Sea Wraith', 'Fortune', 'Jolly Roger', 'Kraken', 'Siren', 'Rum Runner', 'Plunder', 'Maelstrom'],
      pp: ['Skull', 'Rum', 'Bone', 'Dead', 'Shark', 'Gull', 'Black', 'Salt', 'Smuggler', 'Wreck'],
      ps: [' Cove', ' Bay', ' Isle', ' Reef', ' Harbor', ' Key', ' Point', ' Lagoon', ' Rock', ' Hollow'],
      item: ['Cutlass', 'Flintlock', 'Blunderbuss', 'Hook', 'Spyglass', 'Treasure Map', 'Boarding Axe', 'Tricorn', 'Compass', 'Musket'],
      spell: ['Broadside', 'Plunder', 'Boarding Party', 'Grog', 'Parley', 'Keelhaul', 'Volley', 'Sea Shanty', 'Davy Jones', 'Squall']
    },
    western: {
      m: ['Wyatt', 'Jesse', 'Cole', 'Hank', 'Clay', 'Boone', 'Rhett', 'Eli', 'Jebediah', 'Silas', 'Wade', 'Cash', 'Dutch', 'Amos', 'Colt', 'Levi'],
      f: ['Annie', 'Calamity', 'Belle', 'Clementine', 'Daisy', 'Josie', 'Pearl', 'Ruby', 'Sadie', 'Abigail', 'Lottie', 'Hattie', 'Dolly', 'Etta', 'Mae', 'Winnie'],
      last: ['McCoy', 'Callahan', 'Holliday', 'Black', 'the Kid', 'Two-Guns', 'Dalton', 'Hargrove', 'Masterson', 'Quickdraw', 'Rattlesnake', 'Bellamy'],
      adj: ['Dusty', 'Lone', 'Red', 'Wild', 'Outlaw', 'Rusty', 'Golden', 'Iron', 'Silver', 'Desperate', 'Thunder', 'Blackwater'],
      noun: ['Riders', 'Outlaws', 'Rangers', 'Gunslingers', 'Desperadoes', 'Posse', 'Bandits', 'Coyotes', 'Rustlers', 'Marshals', 'Mustangs', 'Spurs'],
      thing: ['Spur', 'Saloon', 'Horseshoe', 'Rattlesnake', 'Coyote', 'Cactus', 'Wagon', 'Badge', 'Lasso', 'Buffalo', 'Nugget', 'Mesa'],
      beast: ['Rattler', 'Grizzly', 'Cougar', 'Thunderbird', 'Wendigo', 'Desert Gila', 'Bandit King', 'Skinwalker'],
      pet: ['Dusty', 'Biscuit', 'Bandit', 'Buckshot', 'Pepper', 'Whiskey', 'Cactus', 'Rusty', 'Sarge', 'Nugget', 'Tumbleweed', 'Boots'],
      mount: ['Thunder', 'Dakota', 'Buckshot', 'Old Paint', 'Mesa', 'Ranger', 'Comanche', 'Scout', 'Cinnamon', 'Trigger'],
      ship: ['Iron Horse', 'Sunset Express', 'Prairie Queen', 'Gold Rush', 'Steamhorse', 'Lucky Lady'],
      pp: ['Dead', 'Tomb', 'Dry', 'Rattle', 'Gold', 'Copper', 'Silver', 'Red', 'Dust', 'Coyote'],
      ps: [' Gulch', ' Creek', ' Springs', ' Ridge', ' Junction', ' Mesa', 'ville', ' Canyon', ' Flats', ' Bend'],
      item: ['Revolver', 'Lever Rifle', 'Shotgun', 'Lasso', 'Bowie Knife', 'Sheriff Badge', 'Stetson', 'Dynamite', 'Spurs', 'Derringer'],
      spell: ['Quickdraw', 'Fan the Hammer', 'Deadeye', 'Showdown', 'Stampede', 'Lasso', 'High Noon', 'Ricochet', 'Dust Up', 'Hold Up']
    },
    steampunk: {
      m: ['Archibald', 'Cornelius', 'Ignatius', 'Bartholomew', 'Percival', 'Thaddeus', 'Ambrose', 'Erasmus', 'Horatio', 'Phineas', 'Montgomery', 'Rupert', 'Silas', 'Edison', 'Barnaby', 'Leopold'],
      f: ['Adelaide', 'Beatrix', 'Cordelia', 'Euphemia', 'Henrietta', 'Ottoline', 'Prudence', 'Theodora', 'Wilhelmina', 'Lavinia', 'Clementine', 'Ada', 'Imogen', 'Florence', 'Violet', 'Hester'],
      last: ['Cogsworth', 'Brassington', 'Gearwright', 'Steamwell', 'Copperpot', 'Fizzlewick', 'Ironclad', 'Clockwell', 'Vaporby', 'Boltsworth', 'Ashcombe', 'Pemberton'],
      adj: ['Brass', 'Clockwork', 'Copper', 'Gilded', 'Steam-Powered', 'Mechanical', 'Velvet', 'Iron', 'Aetheric', 'Smoky', 'Galvanic', 'Royal'],
      noun: ['Engineers', 'Aeronauts', 'Gearheads', 'Society', 'Tinkerers', 'Inventors', 'Navigators', 'Guild', 'Cogs', 'League', 'Fellowship', 'Gentlemen'],
      thing: ['Cog', 'Gear', 'Zeppelin', 'Monocle', 'Pocket Watch', 'Kettle', 'Spanner', 'Top Hat', 'Valve', 'Goggles', 'Boiler', 'Dynamo'],
      beast: ['Clockwork Golem', 'Steam Titan', 'Brass Spider', 'Automaton', 'Iron Leviathan', 'Tesla Hound', 'Gear Wyrm'],
      pet: ['Sprocket', 'Gizmo', 'Professor Whiskers', 'Tick-Tock', 'Copper', 'Bolt', 'Widget', 'Sir Gearsley', 'Ratchet', 'Pip', 'Dynamo', 'Monocle'],
      mount: ['Brass Stallion', 'Clockwork Charger', 'Steamhoof', 'Iron Mare', 'Copperbolt', 'Gearstride'],
      ship: ['Aether Queen', 'Brass Albatross', 'Cloud Cutter', 'Iron Duchess', 'Sky Whale', 'Gilded Gale', 'Vapor Lark'],
      pp: ['Cog', 'Brass', 'Smoke', 'Iron', 'Gear', 'Steam', 'Coal', 'Copper', 'Bolt', 'Lamp'],
      ps: ['ton', 'worth', 'borough', 'haven', 'ford', ' Works', ' Junction', 'gate', 'stack', 'shire'],
      item: ['Aether Pistol', 'Tesla Rifle', 'Gear Wrench', 'Goggles', 'Clockwork Arm', 'Steam Cannon', 'Sword-Cane', 'Rocket Pack', 'Lightning Coil'],
      spell: ['Overpressure', 'Tesla Arc', 'Steam Burst', 'Gear Grind', 'Galvanize', 'Clockstop', 'Boiler Blast', 'Smoke Screen']
    },
    scifi: {
      m: ['Kai', 'Jax', 'Rex', 'Zane', 'Orion', 'Dax', 'Talon', 'Ryker', 'Axel', 'Cyrus', 'Kade', 'Atlas', 'Cassian', 'Dorn', 'Rook', 'Theo'],
      f: ['Nova', 'Lyra', 'Kira', 'Echo', 'Cass', 'Juno', 'Sable', 'Nyx', 'Vega', 'Mira', 'Andra', 'Io', 'Zia', 'Sera', 'Tess', 'Rhea'],
      last: ['Voss', 'Stryker', 'Halcyon', 'Varr', 'Quill', 'Mercer', 'Drake', 'Solari', 'Vance', 'Kestrel', 'Orlov', 'Calder', 'Reyes', 'Thorne', 'Zhao', 'Okafor'],
      adj: ['Void', 'Quantum', 'Iron', 'Solar', 'Dark', 'Stellar', 'Black', 'Phantom', 'Nova', 'Atomic', 'Silent', 'Rogue', 'Orbital', 'Ion'],
      noun: ['Syndicate', 'Vanguard', 'Collective', 'Raiders', 'Corsairs', 'Legion', 'Protocol', 'Directive', 'Nomads', 'Reapers', 'Armada', 'Fleet'],
      thing: ['Comet', 'Star', 'Nebula', 'Pulsar', 'Satellite', 'Rocket', 'Asteroid', 'Quasar', 'Beacon', 'Reactor', 'Airlock', 'Moon'],
      beast: ['Apex Hunter', 'Void Leviathan', 'Hive Queen', 'Rogue AI', 'Bio-Titan', 'Star Eater', 'Swarm Mother', 'Nano-Plague'],
      pet: ['Sprocket', 'Byte', 'Unit-7', 'Pixel', 'Bolt', 'Nebula', 'Comet', 'Widget', 'Glitch', 'Rivet', 'Zappy', 'Orbit'],
      mount: ['Hoverbike X-9', 'Grav-Steed', 'Mech Raptor', 'Starstrider', 'Pulse Runner', 'Ion Charger'],
      ship: ['Wraith', 'Valkyra', 'Specter', 'Nomad', 'Horizon', 'Tempest', 'Eclipse', 'Odyssey', 'Raptor', 'Vanguard', 'Pulsar', 'Harbinger', 'Starhawk'],
      pp: ['Kep', 'Zan', 'Tau', 'Ori', 'Vex', 'Cyg', 'Lyr', 'Pro', 'Xan', 'Ner'],
      ps: ['ler', 'thos', 'ia', 'on', 'us', 'ara', 'is', 'yx', 'ion', 'ar'],
      item: ['Plasma Rifle', 'Railgun', 'Pulse Pistol', 'Energy Blade', 'Ion Cannon', 'Shield Generator', 'Gravity Gun', 'Nanosuit', 'Laser Carbine'],
      spell: ['Overcharge', 'Ion Pulse', 'Warp', 'Cloak', 'Orbital Strike', 'Overdrive', 'EMP', 'Barrier', 'Phase Shift', 'Scan']
    },
    cyberpunk: {
      m: ['Jax', 'Razor', 'Kenji', 'Dex', 'Viktor', 'Nix', 'Ash', 'Kai', 'Marco', 'Zero', 'Takeshi', 'Rook', 'Cole', 'Ryo', 'Vince', 'Moss'],
      f: ['Neon', 'Ada', 'Lux', 'Riven', 'Kat', 'Molly', 'Yuki', 'Jinx', 'Trinity', 'Vee', 'Sasha', 'Mika', 'Roxy', 'Zia', 'Echo', 'Dahlia'],
      last: ['Chrome', 'Vex', 'Nakamura', 'Steele', 'Kowalski', 'Black', 'Wire', 'Okada', 'Static', 'Glass', 'Mercer', 'Holt'],
      adj: ['Neon', 'Chrome', 'Digital', 'Glitched', 'Synthetic', 'Electric', 'Midnight', 'Hacked', 'Toxic', 'Ultraviolet', 'Wired', 'Rogue'],
      noun: ['Netrunners', 'Ghosts', 'Syndicate', 'Daemons', 'Razors', 'Phreaks', 'Samurai', 'Circuit', 'Rats', 'Mercs', 'Jackers', 'Signal'],
      thing: ['Circuit', 'Chip', 'Neon Sign', 'Drone', 'Glitch', 'Mainframe', 'Datashard', 'Hologram', 'Chrome', 'Vending Machine', 'Synth', 'Socket'],
      beast: ['Rogue AI', 'Cyber-Psycho', 'Mech Enforcer', 'Black Ice', 'Corpo Hit Squad', 'Drone Swarm', 'Ghost Protocol'],
      pet: ['Byte', 'Glitch', 'Pixel', 'Neon', 'Bit', 'Cache', 'Ping', 'Proxy', 'Chip', 'Static', 'Kilo', 'Patch'],
      mount: ['Hoverbike', 'Neon Rider', 'Chrome Mare', 'Night Courier', 'Grav-Cycle', 'Static Racer'],
      ship: ['Midnight Runner', 'Black Ice', 'Ghostline', 'Neon Drift', 'Static', 'Overclock', 'Zero Day'],
      pp: ['Neo', 'Night', 'Chrome', 'Sector ', 'Grid', 'Data', 'Neon', 'Low', 'Upper', 'Rust'],
      ps: ['-City', ' Arcology', ' Sprawl', ' District', ' Block', ' Heights', ' Stack', '-7', ' Market', ' Underground'],
      item: ['Arm Blades', 'Smart Pistol', 'Cyberdeck', 'Mono-Wire', 'Neural Link', 'Shock Baton', 'Katana', 'Holo-Visor', 'SMG'],
      spell: ['Hack', 'Overclock', 'Breach', 'Short Circuit', 'Daemon', 'Time Dilation', 'Ping', 'Reboot', 'Firewall', 'Spoof']
    },
    wasteland: {
      m: ['Rust', 'Max', 'Grit', 'Boone', 'Cain', 'Dusty', 'Rook', 'Scrap', 'Hank', 'Jericho', 'Bones', 'Diesel', 'Wade', 'Tank', 'Reno', 'Fallow'],
      f: ['Ash', 'Raven', 'Sky', 'Rosie', 'Dakota', 'Mags', 'Scarlet', 'Willow', 'Jinx', 'Nova', 'Sparks', 'Hazel', 'Echo', 'Rain', 'Tilly', 'Sage'],
      last: ['the Scavenger', 'Rustbelt', 'Two-Bullets', 'Geiger', 'Scrapper', 'Dustwalker', 'Ironside', 'Rad-Eater', 'Gasoline', 'Hollow', 'of the Vault', 'Grimshaw'],
      adj: ['Rusted', 'Irradiated', 'Scorched', 'Broken', 'Last', 'Toxic', 'Burnt', 'Dusty', 'Feral', 'Forgotten', 'Salvaged', 'Ashen'],
      noun: ['Scavengers', 'Raiders', 'Survivors', 'Rats', 'Nomads', 'Wardogs', 'Ghouls', 'Pilgrims', 'Mutants', 'Drifters', 'Salvagers', 'Road Warriors'],
      thing: ['Bottlecap', 'Gas Can', 'Tire', 'Geiger Counter', 'Scrap', 'Skull', 'Barrel', 'Wrench', 'Radio', 'Bunker', 'Bullet', 'Canteen'],
      beast: ['Rad Scorpion', 'Mutant Brute', 'Feral Ghoul', 'Sand Worm', 'Two-Headed Bull', 'Raider Warlord', 'Glowing Brute'],
      pet: ['Mutt', 'Scraps', 'Rusty', 'Biscuit', 'Bones', 'Sparky', 'Lucky', 'Patch', 'Rad', 'Bolt', 'Ratchet', 'Tumble'],
      mount: ['Rustbucket', 'Two-Head', 'Mutant Mare', 'Dust Devil', 'Scrapcycle', 'Two-Horn Bob'],
      ship: ['Big Hauler', 'Rustbucket', 'Long Road', 'Roadrunner', 'Gas Guzzler', 'Scrap Hauler', 'Doom Buggy'],
      pp: ['Rust', 'Scrap', 'Ash', 'Bone', 'Dust', 'Rad', 'Junk', 'Salt', 'Iron', 'Last'],
      ps: [' Town', 'haven', ' Pit', ' Hollow', ' Yard', ' Outpost', ' Bunker', ' Crater', 'ville', ' Dome'],
      item: ['Pipe Rifle', 'Sawed-Off', 'Spiked Bat', 'Rebar Spear', 'Gas Mask', 'Junk Armor', 'Nail Gun', 'Crossbow', 'Machete', 'Flamer'],
      spell: ['Scavenge', 'Rad Burst', 'Last Stand', 'Adrenaline', 'Junk Bomb', 'Rage', 'Ambush', 'Patch Up', 'Mutate', 'Ram']
    },
    military: {
      m: ['Jack', 'Mason', 'Cole', 'Logan', 'Hunter', 'Ryan', 'Marcus', 'Nate', 'Ethan', 'Dominic', 'Tyler', 'Victor', 'Wes', 'Grant', 'Hank', 'Owen'],
      f: ['Riley', 'Sarah', 'Kate', 'Jessica', 'Alexis', 'Natalie', 'Rachel', 'Olivia', 'Lena', 'Erin', 'Megan', 'Zoe', 'Dana', 'Nina', 'Claire', 'Tess'],
      last: ['Miller', 'Hayes', 'Reed', 'Brooks', 'Carter', 'Price', 'Walker', 'Ford', 'Shepard', 'Dalton', 'Kowalski', 'Ramirez', 'Novak', 'Okafor', 'Brennan', 'Vasquez'],
      nick: ['Ghost', 'Viper', 'Hammer', 'Reaper', 'Maverick', 'Bulldog', 'Raptor', 'Sarge', 'Wolf', 'Specter', 'Atlas', 'Gunner', 'Doc', 'Ice', 'Outlaw', 'Nomad'],
      adj: ['Delta', 'Shadow', 'Iron', 'Steel', 'Black', 'Tactical', 'Silent', 'Alpha', 'Echo', 'Phantom', 'Strike', 'Night'],
      noun: ['Squadron', 'Battalion', 'Task Force', 'Company', 'Rangers', 'Commandos', 'Recon', 'Unit', 'Platoon', 'Division', 'Wolves', 'Brigade'],
      thing: ['Eagle', 'Dagger', 'Anchor', 'Bullet', 'Shield', 'Helmet', 'Grenade', 'Tank', 'Falcon', 'Compass', 'Medal', 'Star'],
      beast: ['Warlord', 'Juggernaut', 'Sniper Nest', 'Attack Helicopter', 'Heavy Gunner', 'Enemy Commander', 'Armored Column'],
      pet: ['Sarge', 'Rex', 'Major', 'Tank', 'Bullet', 'Scout', 'Trooper', 'Ranger', 'Ace', 'Diesel', 'Chief', 'Bravo'],
      mount: ['Warhorse', 'Iron Mule', 'Patrol Bike', 'Recon ATV'],
      ship: ['Warthog', 'Hammerhead', 'Thunderbolt', 'Nighthawk', 'Ironclad', 'Valor', 'Sentinel', 'Overlord', 'Spearhead'],
      pp: ['Fort ', 'Camp ', 'Base ', 'Outpost ', 'FOB ', 'Point ', 'Station ', 'Checkpoint '],
      ps: ['Alpha', 'Bravo', 'Echo', 'Victor', 'Zulu', 'Sierra', 'Tango', 'Hotel', 'Kilo', 'Delta'],
      item: ['Carbine', 'Sniper Rifle', 'Combat Knife', 'Frag Grenade', 'LMG', 'Sidearm', 'Body Armor', 'Night Vision', 'Launcher', 'Shotgun'],
      spell: ['Airstrike', 'Flashbang', 'Breach', 'Suppressing Fire', 'Smoke', 'Artillery', 'Overwatch', 'UAV', 'Medic', 'Flank']
    },
    dark: {
      m: ['Malgath', 'Vorath', 'Morrak', 'Xarul', 'Draznor', 'Korvath', 'Nekros', 'Zulgar', 'Vexmor', 'Thargul', 'Azrael', 'Mordred', 'Valdris', 'Skaroth', 'Damien', 'Lucan'],
      f: ['Morgana', 'Lilith', 'Nyxara', 'Veyra', 'Sabine', 'Ravenna', 'Selene', 'Isolde', 'Mortia', 'Seraphis', 'Vesper', 'Carmilla', 'Elvara', 'Nocturna', 'Lenore', 'Hecate'],
      last: ['the Hollow', 'Grimshade', 'Bonecaller', 'Duskreaver', 'Nightfang', 'the Forsaken', 'Ashenvoid', 'Blackthorn', 'Soulrender', 'Gravewalker', 'Vane', 'Darkholme'],
      adj: ['Shadow', 'Black', 'Dread', 'Cursed', 'Hollow', 'Grim', 'Blood', 'Ashen', 'Wretched', 'Silent', 'Pale', 'Obsidian'],
      noun: ['Reapers', 'Covenant', 'Cult', 'Thorns', 'Ravens', 'Wraiths', 'Order', 'Fangs', 'Skulls', 'Veil', 'Requiem', 'Damned'],
      thing: ['Skull', 'Raven', 'Coffin', 'Candle', 'Thorn', 'Crypt', 'Gargoyle', 'Bat', 'Tombstone', 'Chalice', 'Rose', 'Bell'],
      beast: ['Lich', 'Vampire Lord', 'Wraith', 'Banshee', 'Ghoul', 'Death Knight', 'Bone Dragon', 'Revenant', 'Shade', 'Werewolf'],
      pet: ['Grimm', 'Shade', 'Raven', 'Mortisha', 'Bones', 'Gloom', 'Nox', 'Vex', 'Crypt', 'Soot', 'Hex', 'Smudge'],
      mount: ['Nightmare', 'Dreadhoof', 'Bonesteed', 'Shadowmane', 'Ashen Mare', 'Gravecharger', 'Duskrunner'],
      ship: ['Nightmare', 'Reaper', 'Dread', 'Revenant', 'Banshee', 'Malice', 'Sorrow', 'Wraith', 'Carrion', 'Shroud'],
      pp: ['Grim', 'Raven', 'Black', 'Dread', 'Gloom', 'Mourn', 'Skull', 'Hollow', 'Ash', 'Bleak'],
      ps: ['moor', 'hold', 'spire', 'gate', 'fall', 'crypt', 'mire', 'shade', 'thorn', 'hollow'],
      item: ['Scythe', 'Cursed Blade', 'Bone Staff', 'Soul Gem', 'Grimoire', 'Ritual Dagger', 'Death Mask', 'Wraith Cloak', 'Plague Censer'],
      spell: ['Curse', 'Drain', 'Hex', 'Soul Rend', 'Shadow Bolt', 'Blight', 'Dread', 'Raise Dead', 'Nightfall', 'Torment']
    },
    eldritch: {
      m: ["Yth'gol", "Azh'rath", 'Nyarloth', "K'thun", "Zhar'nok", "Ul'gorath", "Xel'thoq", "Mor'qeth", "Thul'zar", "Vhor'aak", "Shu'rak", "Gla'thar"],
      f: ["Ylith'ra", "Shaa'nyx", "Vel'qoth", "Ix'thara", "Nhal'ia", "Zyl'tha", "Ophra'sa", "Kha'lyx", "Tsath'a", "Yhoun'a", "Lyth'oss", "Qua'shya"],
      last: ['the Dreamer', 'Who Waits Below', 'of the Deep', 'the Unseen', 'the Many-Eyed', 'Eater of Stars', 'the Whispering', 'Beyond the Veil', 'the Drowned', 'the Endless'],
      adj: ['Abyssal', 'Nameless', 'Drowned', 'Writhing', 'Forbidden', 'Sunken', 'Whispering', 'Eldritch', 'Unblinking', 'Hollow', 'Cyclopean', 'Starless'],
      noun: ['Cultists', 'Watchers', 'Deeplings', 'Dreamers', 'Faceless', 'Choir', 'Tendrils', 'Eyes', 'Seekers', 'Order', 'Congregation', 'Masks'],
      thing: ['Eye', 'Tentacle', 'Idol', 'Lantern', 'Tome', 'Mask', 'Shell', 'Lighthouse', 'Altar', 'Moon', 'Sigil', 'Abyss'],
      beast: ['Ooze Colossus', 'Deepling', 'Star Spawn', 'Faceless Flyer', 'Angle Hound', 'Fungoid', 'Shambler', 'Dream Leech', 'Elder Thing', 'Thousand-Eyed Horror'],
      pet: ['Tentacles', 'Squiggles', 'Mr. Eyes', 'Gloop', 'Whisper', 'Inky', 'Void', 'Nibbles', 'Murmur', 'Abyss', 'Blink', 'Sludge'],
      mount: ['The Crawling Steed', 'Faceless Flyer', 'Scale-Wing', 'Void Strider', 'Void Bat', 'Deepback'],
      ship: ['The Drowned Bell', 'Leviathan', 'Starless Night', 'Unspeakable', 'Silent Choir', 'Black Tide'],
      pp: ['Grey', 'Dun', 'Ark', 'Kings', 'Y', "Ul'", 'Carc', 'Lenn', 'Black', 'Hollow'],
      ps: ['smouth', 'wich', 'ham', 'port', "ha'nthi", 'yeh', 'osa', ' Plateau', ' Reef', ' Hollow'],
      item: ['Forbidden Tome', 'Idol', 'Ritual Knife', 'Eye Amulet', 'Elder Sign', 'Lantern of Madness', 'Tentacle Whip', 'Void Shard'],
      spell: ['Madness', 'Whisper', 'Gaze', 'Summoning', 'Void Rift', 'Dream Walk', 'Mind Blast', 'Unravel', 'Call of the Deep', 'Sanity Drain']
    },
    cozy: {
      m: ['Bramble', 'Pip', 'Oliver', 'Teddy', 'Milo', 'Basil', 'Finn', 'Toby', 'Rowan', 'Hugo', 'Bean', 'Jasper', 'Sunny', 'Theo', 'Arlo', 'Ollie'],
      f: ['Daisy', 'Poppy', 'Clover', 'Honey', 'Willow', 'Maple', 'Hazel', 'Rosie', 'Lily', 'Juniper', 'Mabel', 'Bee', 'Pearl', 'Ivy', 'Nell', 'Tilly'],
      last: ['Honeysuckle', 'Buttercup', 'Thistledown', 'Applewood', 'Meadowbrook', 'Puddlefoot', 'Teacup', 'Cloverfield', 'Sweetpea', 'Mossbottom', 'Fernbrook', 'Bumblebee'],
      adj: ['Cozy', 'Sunny', 'Little', 'Happy', 'Sleepy', 'Fluffy', 'Sweet', 'Mossy', 'Golden', 'Rainbow', 'Snuggly', 'Twinkly'],
      noun: ['Bunnies', 'Cupcakes', 'Sprouts', 'Acorns', 'Bumblebees', 'Mittens', 'Muffins', 'Daisies', 'Snails', 'Hedgehogs', 'Teacups', 'Frogs'],
      thing: ['Teapot', 'Acorn', 'Mushroom', 'Pumpkin', 'Kettle', 'Cupcake', 'Lantern', 'Hedgehog', 'Daisy', 'Blanket', 'Beehive', 'Strawberry'],
      beast: ['Grumpy Mole', 'Rain Cloud', 'Sneaky Raccoon', 'Weed Monster', 'Giant Snail', 'Pie Thief', 'Garden Gnome King'],
      pet: ['Biscuit', 'Mochi', 'Peaches', 'Muffin', 'Pudding', 'Bun', 'Cinnamon', 'Waffles', 'Sprinkles', 'Button', 'Toast', 'Marshmallow'],
      mount: ['Buttercup', 'Pumpkin', 'Cocoa', 'Clover', 'Dandelion', 'Pebble', 'Honeybun', 'Snickerdoodle'],
      ship: ['Teacup', 'Lily Pad', 'Sunny Day', 'Dandelion', 'Rubber Duck', 'Little Acorn', 'Sweet Pea'],
      pp: ['Honey', 'Apple', 'Clover', 'Bramble', 'Puddle', 'Meadow', 'Willow', 'Berry', 'Fern', 'Moss'],
      ps: ['brook', 'dale', 'wood', 'bury', ' Hollow', ' Meadow', 'field', 'ton', ' Green', 'cot'],
      item: ['Watering Can', 'Fishing Rod', 'Basket', 'Teapot', 'Knitting Needles', 'Lantern', 'Garden Hoe', 'Seed Pouch', 'Cozy Scarf'],
      spell: ['Bloom', 'Sunshine', 'Hug', 'Cuddle', 'Sprout', 'Rainbow', 'Lullaby', 'Snack Time', 'Sparkle', 'Nap']
    },
    silly: {
      m: ['Sir Reginald', 'Barry', 'Gerald', 'Kevin', 'Duke', 'Chad', 'Lord Bumbleton', 'Steve', 'Gary', 'Professor Pickles', 'Big Tony', 'Nigel', 'Dave', 'Captain Waffles', 'Derek', 'Morty'],
      f: ['Karen', 'Dame Fluffington', 'Brenda', 'Princess Pickles', 'Linda', 'Lady Snortsworth', 'Gertrude', 'Doris', 'Queen Noodle', 'Beverly', 'Madame Sprinkles', 'Agatha', 'Barb', 'Duchess Wobble', 'Mildred', 'Sharon'],
      last: ['McNugget', 'von Snackbottom', 'the Unwashed', 'Fartbellow', 'Noodlearm', 'Buttersworth', 'of Mild Importance', 'the Slightly Brave', 'Wobblebottom', 'Toastmaker', 'Puddlejumper', 'the Confused'],
      adj: ['Soggy', 'Confused', 'Spicy', 'Wobbly', 'Sneaky', 'Chunky', 'Angry', 'Majestic', 'Moist', 'Unemployed', 'Crispy', 'Questionable'],
      noun: ['Potatoes', 'Nuggets', 'Noodles', 'Pigeons', 'Socks', 'Llamas', 'Bananas', 'Gremlins', 'Ducks', 'Waffles', 'Goblins', 'Toasters'],
      thing: ['Potato', 'Rubber Chicken', 'Sock', 'Toaster', 'Llama', 'Pigeon', 'Waffle', 'Spoon', 'Goose', 'Nugget', 'Taco', 'Bucket'],
      beast: ['Angry Goose', 'Giant Toddler', 'Tax Collector', 'Mega Pigeon', 'The Landlord', 'Sentient Sock', 'Mildly Annoyed Bear', 'Boss Karen'],
      pet: ['Sir Barks-a-Lot', 'Duke Meowington', 'Mr. Wiggles', 'Count Barkula', 'Taco', 'Bean', 'Meatball', 'Pickles', 'Sergeant Fluff', 'Chunk', 'Noodle', 'Potato'],
      mount: ['Sir Trots-a-Lot', 'Neighbor', 'Horsey McHoof', 'Speedy (not fast)', 'Gallop Gary', 'Llama Drama'],
      ship: ['Floaty McBoatface', 'The Unsinkable II', 'Leaky Linda', 'Floaty McFloat', 'The Soggy Biscuit', 'Wet Willy', 'Mostly Buoyant'],
      pp: ['Snack', 'Noodle', 'Pickle', 'Wobble', 'Soggy', 'Bonk', 'Goose', 'Wiggle', 'Taco', 'Pudding'],
      ps: ['ville', 'ton', ' Town', 'shire', 'bury', ' Bottom', ' Springs', 'stan', ' Falls', 'land'],
      item: ['Rubber Chicken', 'Pool Noodle', 'Frying Pan', 'Banana', 'Spoon of Doom', 'Slipper', 'Baguette', 'Rolling Pin', 'Leek', 'Plunger'],
      spell: ['Bonk', 'Yeet', 'Slap', 'Tickle', 'Confusion', 'Awkward Silence', 'Dad Joke', 'Sneeze', 'Wet Willy', 'Snack Attack']
    }
  };
  const SHARED = {
    pet: W.fantasy.pet,
    epithet: ['Brave', 'Small', 'Mighty', 'Fluffy', 'Fierce', 'Sly', 'Swift', 'Bold', 'Grumpy', 'Clever'],
    tagEnd: ['', '', '', 'X', 'TV', 'Gaming', 'HD', 'YT', 'Pro', 'GG', 'Main', 'OG', 'Plays'],
    teamPre: ['Team', 'Squad', 'Clan', 'House', 'Crew'],
    planetEnd: ['Prime', 'Minor', 'Major', 'IV', 'VII', 'II', 'b', 'Station', 'Reach', 'Outpost'],
    tavern: ['Tavern', 'Grey', 'Arms', 'Rest', 'Tankard', 'Lodge', 'Shop', 'Emporium', 'Trading Post', 'Market', 'Cafe', 'Bakery'],
    boss: ['Devourer', 'Tyrant', 'Warden', 'Matriarch', 'Abomination', 'Colossus', 'Overlord', 'Queen', 'King', 'Herald', 'Butcher', 'Behemoth']
  };
  const NTYPES = [
    ['character', 'Character'], ['gamertag', 'Gamertag'], ['guild', 'Guild / clan'], ['team', 'Team / squad'],
    ['pet', 'Pet / companion'], ['mount', 'Mount / steed'], ['vehicle', 'Vehicle / ship'], ['item', 'Weapon / item'],
    ['spell', 'Spell / ability'], ['boss', 'Monster / boss'], ['place', 'Place / town'], ['world', 'Planet / realm'],
    ['tavern', 'Tavern / shop']
  ];
  // styles in groups, so the long list stays easy to read
  const NSTYLE_GROUPS = [
    ['Fantasy', [['fantasy', 'High fantasy'], ['elven', 'Elven'], ['dwarven', 'Dwarven'], ['orcish', 'Orcish'], ['dark', 'Dark'], ['eldritch', 'Eldritch horror']]],
    ['History & myth', [['medieval', 'Medieval'], ['norse', 'Norse'], ['celtic', 'Celtic'], ['mythic', 'Greek & Roman'], ['japanese', 'Japanese'], ['eastern', 'Chinese / wuxia'], ['desert', 'Desert & Arabian'], ['pirate', 'Pirate'], ['western', 'Wild West']]],
    ['Future & modern', [['scifi', 'Sci-fi'], ['cyberpunk', 'Cyberpunk'], ['steampunk', 'Steampunk'], ['wasteland', 'Post-apocalyptic'], ['military', 'Military']]],
    ['Light-hearted', [['cozy', 'Cute & cozy'], ['silly', 'Funny']]]
  ];
  const NSTYLES = NSTYLE_GROUPS.flatMap(([, s]) => s);
  const NGENDERS = [['any', 'Any'], ['m', 'Masculine'], ['f', 'Feminine'], ['n', 'Neutral'], ['they', 'They/them'], ['cool', 'Cool'], ['cute', 'Cute'], ['romantic', 'Romantic']];
  // the moods: hand-made first names and family names, plus syllables for names nobody has heard before
  const MOOD = {
    n: { first: ['Ash', 'Rowan', 'Sage', 'Wren', 'Ember', 'Quill', 'Lark', 'Onyx', 'Vesper', 'Indigo', 'Sorrel', 'Juniper', 'Briar', 'Haven', 'Lumen', 'Ellis', 'Arden', 'Kestrel', 'Marlowe', 'Solace', 'Tamsin', 'Corin', 'Emrys', 'Rune', 'Sparrow', 'Yarrow', 'Halcyon', 'Linden', 'Merrin', 'Reverie', 'Taliesin', 'Umber', 'Wynn', 'Cael', 'Darrow', 'Fable', 'Gray', 'Hollis', 'Isley', 'Jory', 'Kit', 'Lake', 'Morrow', 'Noor', 'Oriel', 'Peregrine', 'Quinlan', 'Rain', 'Shale', 'Tarn'],
      last: ['Ashdown', 'Brightwater', 'Coldbrook', 'Dunmere', 'Elderwood', 'Fallowmere', 'Greythorn', 'Hollowell', 'Ivyreach', 'Larkspire', 'Mistvale', 'Northwind', 'Oakhaven', 'Pennywhistle', 'Quillfeather', 'Rainmoor', 'Saltmarsh', 'Thistledown', 'Underhill', 'Wildermere'],
      pre: ['Ael', 'Bry', 'Cae', 'Dar', 'El', 'Fen', 'Ira', 'Jun', 'Kae', 'Lio', 'Mer', 'Nyl', 'Or', 'Per', 'Quin', 'Ry', 'Sol', 'Tae', 'Ul', 'Vey', 'Wyl', 'Yor', 'Zeph', 'Ash', 'Ev'], mid: ['', '', 'a', 'e', 'i', 'o', 'ri', 'la', 'ne', 've'], end: ['n', 'l', 'th', 'ren', 'wyn', 'el', 'is', 'ory', 'ane', 'ith', 'en', 'as', 'ey', 'io'] },
    cool: { first: ['Kaelix', 'Vexen', 'Zarek', 'Nyxen', 'Dravik', 'Kyren', 'Solvaine', 'Thane', 'Cassius', 'Raze', 'Valek', 'Orin', 'Jett', 'Axton', 'Sable', 'Riven', 'Corvin', 'Lysander', 'Severin', 'Kira', 'Seren', 'Vesna', 'Ziva', 'Nova', 'Ryka', 'Esker', 'Talon', 'Wraith', 'Cinder', 'Obsidia', 'Vael', 'Kestrix', 'Mordane', 'Xyra', 'Ronan', 'Silas', 'Isolde', 'Zephra', 'Dax', 'Lyra'],
      last: ['Voss', 'Thorne', 'Blackwell', 'Kade', 'Ravenshaw', 'Steele', 'Nightshade', 'Cross', 'Grimwald', 'Ashcroft', 'Draven', 'Locke', 'Stormrider', 'Vexley', 'Hollowmere', 'Sable', 'Wraithe', 'Kincaid', 'Ironveil', 'Blackthorn', 'Shadowend', 'Frostbane', 'Vantor', 'Coldwater', 'Duskmoor'],
      pre: ['Kae', 'Vex', 'Zar', 'Nyx', 'Drav', 'Kyr', 'Rav', 'Sev', 'Thra', 'Vor', 'Xan', 'Zek', 'Ryk', 'Mor', 'Kas'], mid: ['', '', 'e', 'i', 'a', 'o'], end: ['ix', 'en', 'ek', 'ik', 'on', 'yx', 'is', 'ar', 'ex', 'yn', 'os', 'ae'] },
    cute: { first: ['Pip', 'Bimble', 'Clementine', 'Puddle', 'Mochi', 'Bramble', 'Tilly', 'Dumpling', 'Biscuit', 'Poppet', 'Fennel', 'Tuppence', 'Marzipan', 'Button', 'Pebble', 'Bobbin', 'Nutmeg', 'Sprout', 'Tansy', 'Wimble', 'Honeybee', 'Peaches', 'Muffin', 'Lolli', 'Tofu', 'Chirp', 'Dandelion', 'Sunny', 'Twinkle', 'Jellybean', 'Mittens', 'Pudding', 'Bunbun', 'Cocoa', 'Plum', 'Tippy', 'Snowdrop', 'Fizzle', 'Bubbles', 'Waffles'],
      last: ['Honeyfoot', 'Marrowby', 'Thimblewick', 'Bumbleberry', 'Dewdrop', 'Cloverleaf', 'Teacup', 'Snugglesworth', 'Butterbun', 'Applebottom', 'Moonbeam', 'Featherfluff', 'Sugarplum', 'Pocketwhistle', 'Cuddlesby', 'Puffington', 'Buttonwhisk', 'Tumbleweed', 'Fizzlewick', 'Sprinklesby'],
      pre: ['Pip', 'Bim', 'Mo', 'Pud', 'Tib', 'Lul', 'Pom', 'Nib', 'Bub', 'Tum', 'Dib', 'Fi'], mid: ['', 'i', 'a', 'ble', 'py', 'li'], end: ['ble', 'bit', 'kin', 'wick', 'ly', 'boo', 'sy', 'pop', 'chi', 'mo'] },
    romantic: { first: ['Liora', 'Seraphine', 'Aurelien', 'Isolde', 'Lysandre', 'Celestine', 'Evander', 'Amaranthe', 'Lucien', 'Rosalind', 'Valentin', 'Elodie', 'Florian', 'Ophelie', 'Dorian', 'Esmé', 'Thessaly', 'Cassiel', 'Aveline', 'Bastien', 'Marguerite', 'Leander', 'Calliope', 'Raphaël', 'Sorelle', 'Galen', 'Annabelle', 'Orsino', 'Mirabel', 'Emeric', 'Belphine', 'Adrien', 'Clarimonde', 'Lorenzo', 'Vivienne', 'Ambrose', 'Céleste', 'Rafferty', 'Juliette', 'Silvain'],
      last: ['Valemont', 'Duvall', 'Moreau', 'Belrose', 'Delacour', 'Starling', 'Montclair', 'Rosethorn', 'Amorelle', 'Beaumont', 'Fairweather', 'Lovelace', 'Ashgrove', 'Silverlake', 'Evermore', 'Ravenswood', 'Larkspur', 'Sinclair', 'Moonfield', 'Dusklight'],
      pre: ['Ama', 'Bel', 'Cel', 'Eli', 'Fleur', 'Lio', 'Lys', 'Mira', 'Ros', 'Sera', 'Val', 'Viv', 'Aur', 'Isa'], mid: ['', 'e', 'i', 'a', 'el', 'an'], end: ['ine', 'elle', 'ette', 'ien', 'ande', 'anthe', 'ia', 'iel', 'ora', 'ais', 'ine'] }
  };
  MOOD.they = MOOD.n;
  const MOOD_TAG = { n: 'neutral', they: 'they/them', cool: 'cool', cute: 'cute', romantic: 'romantic' };
  const moodFirst = (m) => {
    const p = MOOD[m]; if (rnd(3)) return pick(p.first);
    // joined so it reads well: no vowel pile-ups, never two x's, short enough to say
    for (let i = 0; i < 20; i++) {
      const a = pick(p.pre); let mid = pick(p.mid); const e = pick(p.end);
      if (/[aeiouy]$/i.test(a + mid) && /^[aeiouy]/i.test(e)) mid = '';
      if (/[aeiouy]$/i.test(a) && /^[aeiouy]/i.test(mid + e)) continue;
      const x = (a + mid + e).toLowerCase();
      if ((x.match(/x/g) || []).length > 1 || /([a-z])\1\1|[aeiouy]{3}/.test(x) || x.length > 9) continue;
      return x.charAt(0).toUpperCase() + x.slice(1);
    }
    return pick(p.first);
  };
  let nm = load('hawkzy-names', { type: 'character', style: 'fantasy', favs: [] });
  nm = { gender: 'any', letter: '', ...nm };
  if (!NTYPES.some((t) => t[0] === nm.type)) nm.type = 'character';
  if (nm.style !== 'mix' && !W[nm.style]) nm.style = 'fantasy';
  let nmList = [];

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function genName(type, styleKey, gender) {
    const style = styleKey === 'mix' ? pick(NSTYLES)[0] : styleKey;
    genName.last = style;
    const w = { ...W.fantasy, ...W[style] }, own = W[style];
    const first = (g = gender) => pick(g === 'm' ? w.m : g === 'f' ? w.f : rnd(2) ? w.m : w.f);
    const place = () => (pick(w.pp) + pick(w.ps)).replace(/\s+/g, ' ').trim();
    switch (type) {
      case 'character': {
        if (MOOD[gender]) {
          const f = moodFirst(gender), r = rnd(4);
          const last = rnd(2) ? pick(MOOD[gender].last) : pick(w.last);
          if (gender === 'cute' && r === 0) return `${f} ${pick(MOOD.cute.last)}`;
          if (gender === 'cool' && r === 0) return `${f} "${pick(w.nick || ['Ghost', 'Viper', 'Echo', 'Vandal', 'Rook', 'Specter'])}" ${last}`;
          if (gender === 'romantic' && r === 0) return `${f} ${pick(['de', 'du', 'of', 'van', 'del'])} ${pick(MOOD.romantic.last)}`;
          return r === 1 ? f : `${f} ${last}`;
        }
        const g = gender === 'any' ? (rnd(2) ? 'm' : 'f') : gender;
        const f = first(g);
        if (style === 'norse') return rnd(3) === 0 ? `${f} ${pick(w.last)}` : `${f} ${pick(w.father)}${g === 'f' ? 'sdottir' : 'sson'}`;
        if (style === 'japanese' || style === 'eastern') return `${pick(w.last)} ${f}`;
        if (style === 'military') return rnd(2) ? `${pick(['Sgt.', 'Cpl.', 'Lt.', 'Capt.', 'Pvt.', 'Maj.'])} ${f} ${pick(w.last)}` : `${f} "${pick(w.nick)}" ${pick(w.last)}`;
        if (style === 'eldritch' && rnd(2)) return `${f}, ${pick(w.last)}`;
        return `${f} ${pick(w.last)}`;
      }
      case 'gamertag': {
        const a = pick(w.adj).replace(/[^A-Za-z]/g, ''), n = pick([...w.thing, ...w.beast, ...w.noun]).replace(/[^A-Za-z]/g, '');
        const r = rnd(7);
        if (r === 0) return `xX${a}${n}Xx`;
        if (r === 1) return `${a}_${n}${rnd(2) ? rnd(100) : ''}`;
        if (r === 2) return `${n}${pick(SHARED.tagEnd)}`.slice(0, 20);
        if (r === 3) return `${a}${n}${pick(['', '', '7', '42', '99', '13', '_' + (rnd(900) + 100)])}`;
        if (r === 4) return `The${a}${n}`;
        if (r === 5) return `${first().replace(/[^A-Za-z]/g, '')}${pick(['', '_', ''])}${n}`;
        return `${a.toLowerCase()}.${n.toLowerCase()}`;
      }
      case 'guild': {
        const p = rnd(5);
        if (p === 0) return `The ${pick(w.adj)} ${pick(w.noun)}`;
        if (p === 1) return `${pick(w.noun)} of the ${pick(w.adj)} ${pick(w.thing)}`;
        if (p === 2) return `Order of the ${pick(w.adj)} ${pick(w.thing)}`;
        if (p === 3) return `${pick(w.adj)} ${pick(w.noun)}`;
        return `${pick(w.adj)}${pick(['born', 'forged', 'guard', 'watch', 'fall', 'hold'])} ${pick(w.noun)}`;
      }
      case 'team': {
        const p = rnd(4);
        if (p === 0) return `${pick(SHARED.teamPre)} ${pick(w.thing)}`;
        if (p === 1) return `${place()} ${pick(w.noun)}`;
        if (p === 2) return `${pick(w.adj)} ${pick(w.noun)}`;
        return `${pick(w.adj)} ${pick(w.thing)}s`.replace(/ss$/, 'sses').replace(/ys$/, 'ys');
      }
      case 'pet': {
        const base = pick(own.pet || SHARED.pet);
        return rnd(4) === 0 && !/\d|\s/.test(base) ? `${base} the ${pick(SHARED.epithet)}` : base;
      }
      case 'mount': {
        const base = pick(w.mount);
        return rnd(4) === 0 && !base.includes(' ') ? `${base} the ${pick(SHARED.epithet)}` : base;
      }
      case 'vehicle': {
        if (style === 'scifi') { const n = `${pick(w.adj)} ${pick(w.ship)}`; const r = rnd(4); return r === 0 ? n + ' Mk ' + pick(['II', 'III', 'IV', 'VII']) : r === 1 ? n + '-' + (2 + rnd(98)) : n; }
        if (['norse', 'japanese', 'silly', 'eastern'].includes(style)) return pick(w.ship);
        if (style === 'military') return `${pick(w.ship)} ${pick(['One', 'Actual', '6', '2-1', 'Lead'])}`;
        return rnd(3) === 0 ? pick(w.ship) : `The ${pick(w.adj)} ${pick(w.ship)}`;
      }
      case 'item': {
        const p = rnd(4);
        if (p === 0) return `${pick(w.adj)} ${pick(w.item)}`;
        if (p === 1) return `${pick(w.item)} of the ${pick(w.adj)} ${pick(w.thing)}`;
        if (p === 2) return `${first()}'s ${pick(w.item)}`;
        const one = [...w.beast, ...w.thing].filter((x) => /^[A-Za-z]+$/.test(x));
        return one.length ? `${pick(one)}${pick(['bane', 'fang', 'song', 'bite', 'heart', 'breaker'])} ${pick(w.item)}` : `${pick(w.adj)} ${pick(w.item)}`;
      }
      case 'spell': {
        const p = rnd(3);
        if (p === 0) return `${pick(w.adj)} ${pick(w.spell)}`;
        if (p === 1) return `${pick(w.spell)} of the ${pick(w.thing)}`;
        return `${pick(w.thing)} ${pick(w.spell)}`;
      }
      case 'boss': {
        const p = rnd(4);
        if (p === 0) return `${first()}, the ${pick(w.adj)} ${pick(SHARED.boss)}`;
        if (p === 1) return `The ${pick(w.adj)} ${pick(SHARED.boss)}`;
        if (p === 2) return `${pick(w.beast)} ${pick(SHARED.boss)}`;
        return `${pick(w.adj)} ${pick(w.beast)}`;
      }
      case 'place': {
        const p = rnd(4);
        if (p <= 1) return place();
        if (p === 2) return `${pick(w.adj)} ${pick(['Hollow', 'Vale', 'Peak', 'Harbor', 'Woods', 'Crossing', 'Keep', 'Marsh'])}`;
        return `${place()} ${pick(['Keep', 'Point', 'Falls', 'Pass', 'Hills', 'Shore'])}`;
      }
      case 'world': {
        const p = rnd(3);
        const n = place();
        if (p === 0) return `${n} ${pick(SHARED.planetEnd)}`;
        if (p === 1) return `The ${pick(w.adj)} ${pick(['Realm', 'Expanse', 'Reaches', 'Kingdom', 'Dominion', 'Wilds', 'Isles', 'Belt'])}`;
        return n;
      }
      default: { // tavern / shop
        const p = rnd(3);
        if (p === 0) return `The ${pick(w.adj)} ${pick(w.thing)}`;
        if (p === 1) { const x = pick(w.thing); let y = pick(w.thing); while (y === x) y = pick(w.thing); return `The ${x} & ${y}`; }
        return `${first()}'s ${pick(SHARED.tavern)}`;
      }
    }
  }
  // the first letter that counts ("The Silver Rose" → S)
  const nmLetter = (n) => n.replace(/^(the|xx|sir|lady|dame|lord|captain|professor|queen|princess|duchess|madame|big|mr\.|sgt\.|cpl\.|lt\.|capt\.|pvt\.|maj\.)\s*/i, '').charAt(0).toUpperCase();

  const nmLeft = () => `
    <section class="pane grow">
      <div class="pane-head"><h3>Name generator</h3></div>
      <div class="pane-body">
        <div class="sub-h">For a</div><div class="seg nm-types">${NTYPES.map(([k, t]) => `<button class="chip" data-k="${k}">${t}</button>`).join('')}</div>
        <div class="sub-h">Style</div>
        <div class="nm-styles">${NSTYLE_GROUPS.map(([g, list]) => `<div class="nm-grp"><small>${g}</small><div class="seg">${list.map(([k, t]) => `<button class="chip" data-k="${k}">${t}</button>`).join('')}</div></div>`).join('')}
          <div class="nm-grp"><small>Can't decide?</small><div class="seg"><button class="chip" data-k="mix">✦ Mix of all styles</button></div></div></div>
      </div>
    </section>`;
  const nmRight = () => `
    <section class="pane grow">
      <div class="pane-head"><h3>Names</h3></div>
      <div class="pane-body">
        <div class="nm-opts">
          <div class="nm-gender"><div class="sub-h">Name type</div><div class="seg">${NGENDERS.map(([k, t]) => `<button class="chip" data-g="${k}">${t}</button>`).join('')}</div></div>
          <label class="nm-letter-l"><div class="sub-h">Starts with</div><input class="nm-letter" maxlength="1" placeholder="Any" spellcheck="false"></label>
        </div>
        <button class="gold-btn nm-go">Generate names</button>
        <div class="nm-list"></div>
        <div class="note">Click a name to copy it · ★ to keep it</div>
      </div>
    </section>
    <section class="pane nm-kept">
      <div class="pane-head"><h3>Kept names</h3><button class="chip nm-clear">Clear</button></div>
      <div class="pane-body"><ul class="list nm-favs"></ul></div>
    </section>`;

  function nmRender() {
    L.querySelectorAll('.nm-types .chip').forEach((b) => b.classList.toggle('on', b.dataset.k === nm.type));
    L.querySelectorAll('.nm-styles .chip').forEach((b) => b.classList.toggle('on', b.dataset.k === nm.style));
    R.querySelectorAll('.nm-gender .chip').forEach((b) => b.classList.toggle('on', b.dataset.g === nm.gender));
    R.querySelector('.nm-gender').classList.toggle('off', nm.type !== 'character');
    const li = R.querySelector('.nm-letter'); if (document.activeElement !== li) li.value = nm.letter;
    const stName = (k) => (NSTYLES.find((x) => x[0] === k) || [, k])[1];
    R.querySelector('.nm-list').innerHTML = nmList.map(({ n, st }) => `<div class="nm-item" data-n="${esc(n)}"><span>${esc(n)}</span><small class="nm-tag">${esc([nm.type === 'character' && MOOD_TAG[nm.gender], stName(st)].filter(Boolean).join(' · '))}</small>
      <button class="pin ${nm.favs.some((f) => f.n === n) ? 'on' : ''}" title="Keep">★</button></div>`).join('');
    R.querySelector('.nm-favs').innerHTML = nm.favs.length ? nm.favs.map((f, i) => `
      <li data-i="${i}"><span class="badge">${esc(((NTYPES.find((t) => t[0] === f.type) || [, ''])[1]).split(' / ')[0])}</span><span class="txt nm-copy">${esc(f.n)}</span><button class="del" title="Remove">×</button></li>`).join('')
      : '<li class="empty">Star names you like to keep them here</li>';
    save('hawkzy-names', nm);
  }
  function nmGen() {
    const set = new Map(); let guard = 0;
    // a third come from the other styles in the same group, so the list shows a few themes of the kind you picked
    const grp = (NSTYLE_GROUPS.find(([, l]) => l.some((x) => x[0] === nm.style)) || [, []])[1].map((x) => x[0]).filter((k) => k !== nm.style);
    // with "Starts with", keep trying until enough names begin with that letter (some letters are rare in a style)
    while (set.size < 30 && guard++ < 3000) {
      const st = nm.style !== 'mix' && grp.length && set.size % 3 === 2 ? pick(grp) : nm.style;
      const n = genName(nm.type, st, nm.gender);
      if (!set.has(n) && (!nm.letter || nmLetter(n) === nm.letter || guard > 2500)) set.set(n, genName.last);
    }
    nmList = [...set].map(([n, st]) => ({ n, st })); nmRender();
  }
  function nmInit() {
    L.querySelectorAll('.nm-types .chip').forEach((b) => b.onclick = () => { nm.type = b.dataset.k; nmGen(); });
    L.querySelectorAll('.nm-styles .chip').forEach((b) => b.onclick = () => { nm.style = b.dataset.k; nmGen(); });
    R.querySelectorAll('.nm-gender .chip').forEach((b) => b.onclick = () => { nm.gender = b.dataset.g; nmGen(); });
    R.querySelector('.nm-letter').oninput = (e) => {
      const v = (e.target.value.match(/[A-Za-z]/) || [''])[0].toUpperCase(); e.target.value = v;
      if (v !== nm.letter) { nm.letter = v; nmGen(); }
    };
    R.querySelector('.nm-go').onclick = nmGen;
    R.querySelector('.nm-list').addEventListener('click', (e) => {
      const it = e.target.closest('.nm-item'); if (!it) return;
      const n = it.dataset.n;
      if (e.target.classList.contains('pin')) {
        nm.favs = nm.favs.some((f) => f.n === n) ? nm.favs.filter((f) => f.n !== n) : [{ n, type: nm.type }, ...nm.favs];
        nmRender();
      } else copy(n, it);
    });
    R.querySelector('.nm-favs').addEventListener('click', (e) => {
      const li = e.target.closest('li[data-i]'); if (!li) return;
      if (e.target.classList.contains('del')) { nm.favs.splice(+li.dataset.i, 1); nmRender(); }
      else copy(nm.favs[+li.dataset.i].n, li);
    });
    R.querySelector('.nm-clear').onclick = () => { nm.favs = []; nmRender(); };
    if (!nmList.length) nmGen(); else nmRender();
  }

  /* =======================================================
     DPS CALCULATOR — weapon A vs weapon B
     ======================================================= */
  const DF = [
    ['dmg', 'Damage / hit', '100'], ['pellets', 'Pellets / shot', '1'], ['acc', 'Accuracy %', '100'],
    ['rate', 'Fire rate', '600'], ['crit', 'Crit %', '0'],
    ['critx', 'Crit ×', '2'], ['mag', 'Magazine', '30'], ['reload', 'Reload (s)', '2']
  ];
  const dpsDefault = (n) => ({ name: n, unit: 'rpm', ...Object.fromEntries(DF.map(([k, , v]) => [k, v])) });
  let dps = load('hawkzy-dps', { a: dpsDefault('Weapon A'), b: dpsDefault('Weapon B'), hp: '1000', armor: '0' });

  function dpsCalc(w) {
    const sps = w.unit === 'rpm' ? num(w.rate) / 60 : num(w.rate);
    const crit = Math.min(100, num(w.crit)) / 100, acc = Math.min(100, num(w.acc)) / 100, red = 1 - Math.min(100, num(dps.armor)) / 100;
    const hit = num(w.dmg) * Math.max(1, num(w.pellets)) * (1 + crit * (num(w.critx) - 1)) * acc * red;
    const burst = hit * sps, mag = Math.floor(num(w.mag)), reload = num(w.reload);
    const empty = mag > 0 && sps > 0 ? mag / sps : Infinity;
    const sustained = mag > 0 && sps > 0 ? (hit * mag) / (empty + reload) : burst;
    const hp = num(dps.hp);
    let shots = hit > 0 ? Math.ceil(hp / hit) : Infinity, ttk = Infinity;
    if (isFinite(shots) && sps > 0) ttk = (shots - 1) / sps + (mag > 0 ? Math.floor((shots - 1) / mag) * reload : 0);
    return { hit, burst, sustained, magDmg: mag > 0 ? hit * mag : NaN, empty, shots, ttk };
  }

  const dpsForm = (k) => `
    <div class="frm three">
      <label class="span3">Name<input class="dp-f" data-w="${k}" data-f="name"></label>
      ${DF.map(([f, t]) => f === 'rate'
        ? `<label class="span2">${t}<span class="in-unit"><input class="dp-f" data-w="${k}" data-f="rate" inputmode="decimal"><select class="dp-f" data-w="${k}" data-f="unit"><option value="rpm">per min</option><option value="aps">per sec</option></select></span></label>`
        : `<label>${t}<input class="dp-f" data-w="${k}" data-f="${f}" inputmode="decimal"></label>`).join('')}
    </div>
    <div class="dp-res" data-w="${k}"></div>`;

  const dpLeft = () => `
    <section class="pane">
      <div class="pane-head"><h3>Target</h3></div>
      <div class="pane-body"><div class="frm two">
        <label>Target health<input class="dp-t" data-f="hp" inputmode="decimal"></label>
        <label>Armour / damage reduction %<input class="dp-t" data-f="armor" inputmode="decimal"></label>
      </div></div>
    </section>
    <section class="pane grow">
      <div class="pane-head"><h3 class="dp-title-a">Weapon A</h3></div>
      <div class="pane-body">${dpsForm('a')}</div>
    </section>`;
  const dpRight = () => `
    <section class="pane grow">
      <div class="pane-head"><h3 class="dp-title-b">Weapon B</h3></div>
      <div class="pane-body">${dpsForm('b')}</div>
    </section>
    <section class="pane">
      <div class="pane-head"><h3>A vs B</h3></div>
      <div class="pane-body dp-vs"></div>
    </section>`;

  function dpsRender() {
    save('hawkzy-dps', dps);
    const ra = dpsCalc(dps.a), rb = dpsCalc(dps.b);
    const res = (r) => `<div class="stats">
      <div class="stat"><label>Burst DPS</label><b class="gold">${fmt(r.burst, 1)}</b></div>
      <div class="stat"><label>Sustained</label><b>${fmt(r.sustained, 1)}</b></div>
      <div class="stat"><label>Time to kill</label><b class="gold">${isFinite(r.ttk) ? fmt(r.ttk, 2) + ' s' : '—'}</b></div></div>
      <div class="dp-line">${fmt(r.hit, 1)} avg per shot · ${isFinite(r.magDmg) ? fmt(r.magDmg, 0) + ' per magazine (empty in ' + fmt(r.empty, 2) + ' s)' : 'no magazine'} · ${isFinite(r.shots) ? r.shots + ' shots to kill' : ''}</div>`;
    [L, R].forEach((p) => p.querySelectorAll('.dp-res').forEach((el) => (el.innerHTML = res(el.dataset.w === 'a' ? ra : rb))));
    L.querySelector('.dp-title-a').textContent = dps.a.name || 'Weapon A';
    R.querySelector('.dp-title-b').textContent = dps.b.name || 'Weapon B';
    const bar = (label, va, vb, lowWins) => {
      const max = Math.max(va, vb) || 1, aw = lowWins ? va < vb : va > vb, bw = lowWins ? vb < va : vb > va;
      const w = (v) => (isFinite(v) ? (lowWins ? (Math.min(va, vb) / v) : v / max) * 100 : 0);
      return `<div class="vs-row"><span class="vs-l">${label}</span>
        <div class="vs-bars"><div class="vs-bar a ${aw ? 'win' : ''}"><i style="width:${w(va)}%"></i><span>${isFinite(va) ? fmt(va, lowWins ? 2 : 1) : '—'}</span></div>
        <div class="vs-bar b ${bw ? 'win' : ''}"><i style="width:${w(vb)}%"></i><span>${isFinite(vb) ? fmt(vb, lowWins ? 2 : 1) : '—'}</span></div></div></div>`;
    };
    R.querySelector('.dp-vs').innerHTML = `<div class="vs-key"><span class="a">${esc(dps.a.name || 'A')}</span><span class="b">${esc(dps.b.name || 'B')}</span></div>` +
      bar('Burst DPS', ra.burst, rb.burst) + bar('Sustained', ra.sustained, rb.sustained) + bar('Time to kill (s)', ra.ttk, rb.ttk, true);
  }
  function dpsInit() {
    [L, R].forEach((p) => {
      p.querySelectorAll('.dp-f').forEach((i) => { i.value = dps[i.dataset.w][i.dataset.f] ?? ''; i.oninput = i.onchange = () => { dps[i.dataset.w][i.dataset.f] = i.value; dpsRender(); }; });
      p.querySelectorAll('.dp-t').forEach((i) => { i.value = dps[i.dataset.f]; i.oninput = () => { dps[i.dataset.f] = i.value; dpsRender(); }; });
    });
    dpsRender();
  }

  /* =======================================================
     PAGES
     ======================================================= */
  const SECTIONS = { profit: [pfLeft, pfRight], dice: [dcLeft, dcRight], armoury: [arLeft, arRight], names: [nmLeft, nmRight], dps: [dpLeft, dpRight],
    map: [() => window.GtMore.map[0](), () => window.GtMore.map[1]()], wiki: [() => window.GtMore.wiki[0](), () => window.GtMore.wiki[1]()],
    mods: [() => window.GtMore.mods[0](), () => window.GtMore.mods[1]()], repair: [() => window.GtMore.repair[0](), () => window.GtMore.repair[1]()] };

  function left() {
    return `
    <div class="planner gt">
      <div class="pl-head"><span class="chap-num">Chapter V</span><h2 class="chap-title small">Gaming Tools</h2></div>
      <div class="tool-tabs gt-tabs">${TOOLS.map(([k, ic, t]) => `<button class="tool-tab" data-t="${k}"><span>${ic}</span> ${t}</button>`).join('')}</div>
      ${TOOLS.map(([k]) => `<div class="gt-sec gt-${k}" data-t="${k}">${SECTIONS[k][0]()}</div>`).join('')}
    </div>`;
  }
  function right() {
    return `<div class="planner gt">${TOOLS.map(([k]) => `<div class="gt-sec gt-${k}" data-t="${k}">${SECTIONS[k][1]()}</div>`).join('')}</div>`;
  }
  function setTool(t) {
    tool = t; save('hawkzy-gt-tool', t);
    [L, R].forEach((p) => p.querySelectorAll('.gt-sec').forEach((s) => s.classList.toggle('on', s.dataset.t === t)));
    L.querySelectorAll('.gt-tabs .tool-tab').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    const m = window.GtMore[t]; if (m && m[3]) m[3]();          // Mods and Game repair look around only when you open them
  }
  function mount(l, r) {
    L = l; R = r;
    pfInit(); dcInit(); arInit(); nmInit(); dpsInit(); window.GtMore.map[2](L, R); window.GtMore.wiki[2](L, R); window.GtMore.mods[2](L, R); window.GtMore.repair[2](L, R);
    L.querySelectorAll('.gt-tabs .tool-tab').forEach((b) => (b.onclick = () => setTool(b.dataset.t)));
    setTool(SECTIONS[tool] ? tool : 'profit');
  }

  // the static copies shown while a page turns should show the current tool
  const showFor = (html) => html.replace(new RegExp(`class="gt-sec gt-${tool}"`, 'g'), `class="gt-sec gt-${tool} on"`);
  window.MenuFive = { left: () => showFor(left()), right: () => showFor(right()), mount };
})();
