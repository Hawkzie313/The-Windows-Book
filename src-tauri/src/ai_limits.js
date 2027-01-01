// The Windows Book: asks this AI site for your own account's limits, the same way the site's own usage page does.
// Only the numbers are used (how much is used or left, and when it starts again), and they stay on this PC.
// The book reads the answer as it comes in; nothing is changed on the page and your chats are never looked at.
(() => {
  if (window.top !== window || window.__twbLimits) return;
  const h = location.hostname, is = (d) => h === d || h.endsWith('.' + d);
  const get = (u, o) => fetch(u, { credentials: 'include', headers: { accept: 'application/json' }, ...o });
  let org = '', last = 0;
  const ask = is('claude.ai') ? async () => {
    if (!org) {
      const r = await get('/api/organizations'); if (!r.ok) return;
      const l = await r.json(), mine = (document.cookie.match(/lastActiveOrg=([\w-]+)/) || [])[1];
      const o = l.find((x) => x.uuid === mine) || l.find((x) => (x.capabilities || []).includes('chat')) || l[0]; org = o ? o.uuid : '';
    }
    if (/^[\w-]{8,64}$/.test(org)) { const r = await get(`/api/organizations/${org}/usage`); if (!r.ok) org = ''; }
  } : is('perplexity.ai') ? () => get('/rest/rate-limit/all')
    : is('grok.com') ? () => get('/rest/rate-limits', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestKind: 'DEFAULT', modelName: 'grok-4' }) })
    : null;
  // Gemini shows yours on a page of its own: the first two bars there are now and this week
  const MARK = '\u2063twb-lim\u2063';
  let said = '';
  const gemini = () => {
    const bars = [...document.querySelectorAll('[role="progressbar"][aria-valuenow]')].map((b) => 100 * (+b.getAttribute('aria-valuenow') - (+b.getAttribute('aria-valuemin') || 0)) / ((+b.getAttribute('aria-valuemax') || 100) - (+b.getAttribute('aria-valuemin') || 0)));
    const text = bars.length ? bars : [...((document.querySelector('main') || document.body).innerText.matchAll(/(\d{1,3}(?:[.,]\d+)?)\s?%/g))].map((m) => +m[1].replace(',', '.'));
    const l = text.filter((n) => n >= 0 && n <= 100).slice(0, 2).map(Math.round); if (!l.length || l.join() === said) return; said = l.join();
    const t = document.title; document.title = MARK + l.join(','); setTimeout(() => { if (document.title.indexOf(MARK) === 0) document.title = t; }, 80);
  };
  window.__twbLimits = () => {
    const n = Date.now(); if (n - last < 5000 || document.hidden) return; last = n;
    if (ask) Promise.resolve(ask()).catch(() => {});
  };
  addEventListener('load', () => {
    setTimeout(window.__twbLimits, 2500);
    if (is('gemini.google.com')) setInterval(() => { if (/^(\/u\/\d+)?\/usage/.test(location.pathname)) gemini(); else said = ''; }, 2000);      // (the page fills in its bars a moment later)
  });
  setInterval(window.__twbLimits, 300000);
})();
