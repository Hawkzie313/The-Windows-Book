/* =========================================================
   Gaming Tools › My Inventory — what you carry in each game
   Pick a game, then keep your items in Favorites · Critical · Mats · For sale · General.
   Add, remove, count up and down, move between lists, sort, and see what runs low.
   Saved on this PC only (localStorage).
   ========================================================= */
(function () {
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const num = (v) => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const toast = (m, i) => window.TwbSoft && window.TwbSoft.toast(m, i);
  const ask = (t, f, ok) => (window.TwbSoft ? window.TwbSoft.ask(t, f, ok) : Promise.resolve(null));

  // the lists: Favorites shows starred items from every list
  const TABS = [['fav', '★', 'Favorites'], ['crit', '⚠', 'Critical'], ['mats', '⛏', 'Mats'], ['sale', '💰', 'For sale'], ['gen', '🎒', 'General']];
  const CATS = TABS.filter((t) => t[0] !== 'fav');
  const SORTS = [['name', 'Name A–Z'], ['qty', 'Most first'], ['low', 'Running low first'], ['value', 'Worth most'], ['new', 'Newest']];
  const STARTERS = ['Star Citizen', 'World of Warcraft', 'Diablo IV', 'Path of Exile 2', 'Conan Exiles', 'Minecraft', 'Valheim', 'Escape from Tarkov', 'EVE Online', 'Albion Online', 'Old School RuneScape', 'Final Fantasy XIV'];
  const SAMPLE = { 'Conan Exiles': [['Hardened Steel Bar', 340, 'mats'], ['Healing Potion', 12, 'crit', 20], ['Star Metal Bar', 85, 'mats'], ['Legendary Sword', 1, 'sale', 0, 2500]] };

  let I = load('twb-inv', null);
  if (!I) {
    I = { games: [], cur: null, tab: 'gen', sort: 'name', q: '' };
    const g = { id: uid(), name: 'Conan Exiles', cur: 'gold', items: SAMPLE['Conan Exiles'].map(([n, q, c, min, price]) => ({ id: uid(), name: n, qty: q, cat: c, min: min || 0, price: price || 0, fav: false, note: '', at: Date.now() })) };
    I.games.push(g); I.cur = g.id;
  }
  const keep = () => save('twb-inv', I);
  const game = () => I.games.find((g) => g.id === I.cur) || I.games[0] || null;
  let L = null, R = null;

  const left = () => `
    <section class="pane">
      <div class="pane-head"><h3>Game</h3></div>
      <div class="pane-body iv-game">
        <div class="iv-grow"><select class="iv-gsel"></select><button class="chip sm iv-gadd" title="Add a game">＋</button><button class="chip sm iv-gren" title="Rename this game">✎</button><button class="chip sm iv-gdel" title="Remove this game and its items">🗑</button></div>
        <label class="iv-cur">Money in this game <input class="wd-in iv-money" placeholder="gold, aUEC, ISK…" maxlength="16"></label>
      </div>
    </section>
    <section class="pane grow">
      <div class="pane-head"><h3>Add an item</h3></div>
      <div class="pane-body">
        <form class="iv-add">
          <input class="wd-in iv-n" placeholder="Item name" maxlength="60" required>
          <div class="iv-row"><label>How many<input class="wd-in iv-q" type="number" min="0" value="1"></label>
            <label>List<select class="iv-c">${CATS.map(([k, i, n]) => `<option value="${k}">${i} ${n}</option>`).join('')}</select></label></div>
          <div class="iv-row"><label title="Warn me when I have fewer than this">Warn below<input class="wd-in iv-min" type="number" min="0" placeholder="—"></label>
            <label title="What one is worth or what you sell it for">Worth each<input class="wd-in iv-p" type="number" min="0" step="any" placeholder="—"></label></div>
          <label class="sw-check"><input type="checkbox" class="iv-f"> ★ Favorite</label>
          <button class="gold-btn iv-addb">＋ Add to inventory</button>
        </form>
        <div class="iv-sum"></div>
      </div>
    </section>`;
  const right = () => `
    <section class="pane grow">
      <div class="pane-head"><div class="mon-tabs iv-tabs"></div></div>
      <div class="pane-body">
        <div class="iv-tools"><input class="wd-in iv-search" placeholder="Search items…"><select class="iv-sort">${SORTS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></div>
        <div class="iv-list"></div>
      </div>
    </section>`;

  const low = (it) => it.min > 0 && it.qty < it.min;
  function shown() {
    const g = game(); if (!g) return [];
    const q = I.q.trim().toLowerCase();
    let l = g.items.filter((it) => (I.tab === 'fav' ? it.fav : it.cat === I.tab) && (!q || `${it.name} ${it.note}`.toLowerCase().includes(q)));
    const by = { name: (a, b) => a.name.localeCompare(b.name), qty: (a, b) => b.qty - a.qty, low: (a, b) => (low(b) - low(a)) || (a.qty / (a.min || 1e9)) - (b.qty / (b.min || 1e9)), value: (a, b) => b.qty * b.price - a.qty * a.price, new: (a, b) => b.at - a.at };
    return l.sort(by[I.sort] || by.name);
  }
  function paint() {
    if (!L) return;
    const g = game();
    const sel = L.querySelector('.iv-gsel');
    sel.innerHTML = I.games.map((x) => `<option value="${x.id}" ${x.id === I.cur ? 'selected' : ''}>${esc(x.name)}</option>`).join('') || '<option>Add a game first</option>';
    const m = L.querySelector('.iv-money'); if (document.activeElement !== m) m.value = g ? g.cur || '' : '';
    const items = g ? g.items : [];
    const count = (k) => items.filter((it) => (k === 'fav' ? it.fav : it.cat === k)).length;
    R.querySelector('.iv-tabs').innerHTML = TABS.map(([k, i, n]) => `<button class="chip ${I.tab === k ? 'on' : ''}" data-tab="${k}">${i} ${n} <small>${count(k)}</small>${k === 'crit' && items.some((x) => x.cat === 'crit' && low(x)) ? '<b class="iv-dot"></b>' : ''}</button>`).join('');
    R.querySelector('.iv-sort').value = I.sort;
    const cur = g && g.cur ? ' ' + g.cur : '';
    const list = shown();
    R.querySelector('.iv-list').innerHTML = !g ? '<p class="sw-empty">Add a game on the left.</p>' : list.length ? list.map((it) => `
      <div class="iv-item ${low(it) ? 'low' : ''} ${it.fav ? 'fav' : ''}" data-id="${it.id}">
        <button class="iv-star" title="${it.fav ? 'Take off Favorites' : 'Add to Favorites'}">${it.fav ? '★' : '☆'}</button>
        <div class="iv-main"><input class="iv-name" value="${esc(it.name)}" maxlength="60" title="Click to rename">
          <div class="iv-meta">${low(it) ? `<span class="iv-warn">Low — warn below ${it.min}</span>` : it.min ? `<span>warn below ${it.min}</span>` : ''}${it.price ? `<span>${(+it.price).toLocaleString()}${esc(cur)} each · ${(it.qty * it.price).toLocaleString()}${esc(cur)} in all</span>` : ''}
            <input class="iv-note" value="${esc(it.note)}" placeholder="+ note" maxlength="120"></div></div>
        <div class="iv-qty"><button class="iv-dn" title="One less">−</button><input class="iv-q" type="number" min="0" value="${it.qty}"><button class="iv-up" title="One more">＋</button></div>
        <select class="iv-mv" title="Move to another list">${CATS.map(([k, i, n]) => `<option value="${k}" ${it.cat === k ? 'selected' : ''}>${i} ${n}</option>`).join('')}</select>
        <button class="iv-more" title="Warn level and worth">⋯</button>
        <button class="iv-del" title="Remove">×</button>
      </div>`).join('') : `<p class="sw-empty">${I.tab === 'fav' ? 'Star an item (☆) to see it here.' : 'Nothing in this list yet — add an item on the left.'}</p>`;
    // the totals
    const lowN = items.filter(low).length, worth = items.reduce((a, x) => a + (x.cat === 'sale' ? x.qty * x.price : 0), 0);
    L.querySelector('.iv-sum').innerHTML = g ? `<div class="iv-s"><b>${items.length}</b><small>kinds of item</small></div><div class="iv-s"><b>${items.reduce((a, x) => a + x.qty, 0).toLocaleString()}</b><small>pieces</small></div>
      <div class="iv-s ${lowN ? 'warn' : ''}"><b>${lowN}</b><small>running low</small></div><div class="iv-s"><b>${worth.toLocaleString()}</b><small>for sale${esc(cur)}</small></div>` : '';
  }
  const item = (el) => { const g = game(), row = el.closest('.iv-item'); return g && row ? g.items.find((x) => x.id === row.dataset.id) : null; };

  function init(l, r) {
    L = l.querySelector('.gt-sec[data-t="inv"]'); R = r.querySelector('.gt-sec[data-t="inv"]'); if (!L || !R) return;
    L.querySelector('.iv-gsel').onchange = (e) => { I.cur = e.target.value; keep(); paint(); };
    L.querySelector('.iv-gadd').onclick = async () => {
      const res = await ask('Add a game', [{ key: 'n', label: 'Game', value: '', options: [['', 'Type a name below or pick one'], ...STARTERS.filter((s) => !I.games.some((g) => g.name === s)).map((s) => [s, s])] }, { key: 't', label: 'Or type its name', value: '' }], 'Add');
      const n = res && String(res.t || res.n || '').trim(); if (!n) return;
      const g = { id: uid(), name: n.slice(0, 50), cur: '', items: [] }; I.games.push(g); I.cur = g.id; keep(); paint();
    };
    L.querySelector('.iv-gren').onclick = async () => {
      const g = game(); if (!g) return;
      const res = await ask('Rename the game', [{ key: 'n', label: 'Name', value: g.name }], 'Rename');
      if (res && String(res.n).trim()) { g.name = String(res.n).trim().slice(0, 50); keep(); paint(); }
    };
    L.querySelector('.iv-gdel').onclick = async () => {
      const g = game(); if (!g) return;
      const res = await ask(`Remove ${g.name}?`, [{ key: 'w', label: `Its ${g.items.length} items are removed too.`, value: 'no', options: [['no', 'No, keep it'], ['yes', 'Yes, remove it']] }], 'OK');
      if (!res || res.w !== 'yes') return;
      I.games = I.games.filter((x) => x.id !== g.id); I.cur = I.games[0] ? I.games[0].id : null; keep(); paint();
    };
    L.querySelector('.iv-money').oninput = (e) => { const g = game(); if (g) { g.cur = e.target.value.trim(); keep(); } };
    L.querySelector('.iv-money').onchange = () => paint();
    L.querySelector('.iv-add').onsubmit = (e) => {
      e.preventDefault();
      const g = game(); if (!g) return toast('Add a game first', '!');
      const f = (c) => L.querySelector(c);
      const name = f('.iv-n').value.trim(); if (!name) return;
      const cat = f('.iv-c').value, same = g.items.find((x) => x.name.toLowerCase() === name.toLowerCase() && x.cat === cat);
      if (same) { same.qty += Math.max(0, num(f('.iv-q').value)); toast(`${same.name}: now ${same.qty}`, '＋'); }
      else g.items.push({ id: uid(), name: name.slice(0, 60), qty: Math.max(0, num(f('.iv-q').value)), cat, min: Math.max(0, num(f('.iv-min').value)), price: Math.max(0, num(f('.iv-p').value)), fav: f('.iv-f').checked, note: '', at: Date.now() });
      if (I.tab !== 'fav' || !f('.iv-f').checked) I.tab = f('.iv-f').checked && I.tab === 'fav' ? 'fav' : cat;
      f('.iv-n').value = ''; f('.iv-q').value = 1; f('.iv-min').value = ''; f('.iv-p').value = ''; f('.iv-f').checked = false; f('.iv-n').focus();
      keep(); paint();
    };
    R.addEventListener('click', async (e) => {
      const t = e.target, tb = t.closest('[data-tab]');
      if (tb) { I.tab = tb.dataset.tab; keep(); return paint(); }
      const it = item(t); if (!it) return;
      const g = game();
      if (t.closest('.iv-star')) it.fav = !it.fav;
      else if (t.closest('.iv-up')) it.qty++;
      else if (t.closest('.iv-dn')) it.qty = Math.max(0, it.qty - 1);
      else if (t.closest('.iv-del')) g.items = g.items.filter((x) => x !== it);
      else if (t.closest('.iv-more')) {
        const res = await ask(it.name, [{ key: 'min', label: 'Warn me when I have fewer than (0 = never)', value: String(it.min || 0) }, { key: 'price', label: `Worth each${g.cur ? ' (' + g.cur + ')' : ''}`, value: String(it.price || 0) }], 'Save');
        if (!res) return; it.min = Math.max(0, num(res.min)); it.price = Math.max(0, num(res.price));
      } else return;
      keep(); paint();
    });
    R.addEventListener('change', (e) => {
      const t = e.target;
      if (t.classList.contains('iv-sort')) { I.sort = t.value; keep(); return paint(); }
      const it = item(t); if (!it) return;
      if (t.classList.contains('iv-q')) it.qty = Math.max(0, Math.round(num(t.value)));
      else if (t.classList.contains('iv-mv')) it.cat = t.value;
      else if (t.classList.contains('iv-name')) { const v = t.value.trim(); if (v) it.name = v.slice(0, 60); }
      else if (t.classList.contains('iv-note')) it.note = t.value.trim().slice(0, 120);
      else return;
      keep(); paint();
    });
    R.querySelector('.iv-search').oninput = (e) => { I.q = e.target.value; paint(); };
    R.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.iv-name, .iv-note, .iv-q')) e.target.blur(); });
    paint();
  }
  window.GtInv = [left, right, init];
})();
