/* =========================================================
   Media (chapter XV): Music (your songs and Spotify, music.js) and Video (your films, video.js, and the streaming sites, sites.js)
   ========================================================= */
(function () {
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const at = Object.assign({ what: 'music', video: 'local' }, load('twb-media', {})); let L = null, R = null, life = null;
  const sites = window.TwbSites.panel({ key: 'watch', ids: ['netflix', 'prime', 'hbomax', 'hulu', 'disney', 'discovery', 'twitch', 'youtube'], lead: 'Pick a service and sign in on its own page, with your own account. The book remembers it, so next time you are in at once.' });
  const parts = { music: window.MenuMusic, local: window.TwbVideo, sites };
  const key = () => (at.what === 'music' ? 'music' : at.video === 'local' ? 'local' : 'sites');
  const btn = (k, v, t) => `<button role="tab" data-md="${k}:${v}" class="${at[k] === v ? 'on' : ''}" aria-selected="${at[k] === v}">${t}</button>`;
  const top = () => `<div class="md-seg" role="tablist" aria-label="Music or video">${btn('what', 'music', '♫ Music')}${btn('what', 'video', '▶ Video')}</div>${at.what === 'video' ? `<div class="md-seg sm" role="tablist" aria-label="Where from">${btn('video', 'local', 'Local')}${btn('video', 'stream', 'Streaming')}</div>` : ''}`;
  const page = () => `planner media ${key() === 'music' ? '' : 'st-page'}`;
  function left() { return `<div class="planner media"><div class="pl-head"><span class="chap-num">Chapter XV</span><h2 class="chap-title small">Media</h2></div><div class="md-top">${top()}</div><div class="md-in">${parts[key()].left()}</div></div>`; }
  function right() { return `<div class="${page()}"><div class="md-in">${parts[key()].right()}</div></div>`; }
  // each part lives as long as it is on the page: what it listens to ends when you switch or turn the page
  function start() { if (life) life.abort(); life = new AbortController(); parts[key()].mount(L.querySelector('.md-in'), R.querySelector('.md-in'), life.signal); }
  function show() {
    save('twb-media', at); if (!L || !L.isConnected) return; if (life) life.abort(); life = null;
    L.querySelector('.md-top').innerHTML = top(); R.firstElementChild.className = page();
    for (const [p, f] of [[L, 'left'], [R, 'right']]) { const n = document.createElement('div'); n.className = 'md-in'; n.innerHTML = parts[key()][f](); p.querySelector('.md-in').replaceWith(n); }
    start();
  }
  function pick(what, video) { if (at.what === what && (what === 'music' || at.video === video)) return; at.what = what; if (video && what === 'video') at.video = video; show(); }
  window.MenuMedia = { left, right, mount(l, r) { L = l; R = r; l.addEventListener('click', (e) => { const b = e.target.closest('[data-md]'); if (!b) return; const [k, v] = b.dataset.md.split(':'); if (at[k] === v) return; at[k] = v; show(); }); start(); const s = window.TwbPage.life().signal; s.addEventListener('abort', () => { if (life) life.abort(); life = null; }); } };
  window.TwbMedia = { pick, at: () => ({ ...at }), sites };
})();
