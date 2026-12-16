// The Windows Book: reads the products and prices on a shop's search page (Hardware › Your shop).
// Runs only in the book's hidden shop view. It reads what the page shows; it clicks nothing but a
// cookie "reject"/"only necessary" button when one covers the page, and sends nothing to the shop.
(() => {
  if (window.top !== window || window.__twbShop) return; window.__twbShop = 1;
  const DONE = 'https://twb-shop-result.invalid/#';
  const started = Date.now();
  const money = /(?:(kr|€|\$|£|SEK|NOK|DKK|EUR|USD|GBP)\s*)?(\d{1,3}(?:[\s .,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(,-|:-|kr\.?|€|\$|£|SEK|NOK|DKK|EUR|USD|GBP)?/i;
  const num = (s) => {
    s = String(s).replace(/[\s ]/g, '').replace(/[,:]-$/, '');
    if (/^\d{1,3}([.,]\d{3})+([.,]\d{1,2})?$/.test(s)) { const dec = /[.,]\d{1,2}$/.test(s) && !/[.,]\d{3}$/.test(s); s = dec ? s.slice(0, -3).replace(/[.,]/g, '') + '.' + s.slice(-2) : s.replace(/[.,]/g, ''); }
    else s = s.replace(',', '.');
    const n = parseFloat(s); return isFinite(n) ? n : 0;
  };
  const abs = (h) => { try { return new URL(h, location.href).href; } catch { return ''; } };
  // 1) the page's own product data (JSON-LD)
  function fromLd() {
    const out = [];
    const take = (o) => {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) return o.forEach(take);
      const t = [].concat(o['@type'] || []).join(' ');
      if (/Product/.test(t) && o.name) {
        const of = [].concat(o.offers || [])[0] || {};
        const p = num(of.price || of.lowPrice || (of.priceSpecification || {}).price || 0);
        if (p) out.push({ n: String(o.name), p, c: of.priceCurrency || '', u: abs(o.url || of.url || ''), s: (o.brand && (o.brand.name || o.brand)) || '' });
      }
      if (o.itemListElement) take([].concat(o.itemListElement).map((x) => x.item || x));
      if (o['@graph']) take(o['@graph']);
    };
    document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => { try { take(JSON.parse(s.textContent)); } catch {} });
    return out;
  }
  // 2) what is on the screen: a card with a product link and a price
  function fromDom() {
    const out = [], seen = new Set();
    const links = [...document.querySelectorAll('a[href]')].filter((a) => { const t = (a.innerText || a.title || '').trim(); return t.length >= 12 && t.length < 200 && !/^(https?:|www\.)/.test(t); });
    for (const a of links) {
      let card = a, price = 0, cur = '';
      for (let i = 0; i < 7 && card && !price; i++) {
        card = card.parentElement; if (!card) break;
        const txt = card.innerText || '';
        if (txt.length > 700) break;                // past the product's own card
        const m = txt.split('\n').map((l) => l.trim()).find((l) => /\d/.test(l) && /(kr|,-|:-|€|\$|£|SEK|NOK|DKK|EUR|USD|GBP)/i.test(l) && l.length < 40);
        if (m) { const x = money.exec(m); if (x) { price = num(x[2]); cur = (x[1] || x[3] || '').replace(/\.$/, ''); } }
      }
      const n = (a.innerText || a.title).trim().split('\n')[0];
      const key = n.toLowerCase();
      if (price > 0 && !seen.has(key)) { seen.add(key); out.push({ n, p: price, c: cur, u: abs(a.getAttribute('href')) }); }
      if (out.length >= 40) break;
    }
    return out;
  }
  // a cookie wall: choose the smallest choice the page offers
  function consent() {
    const b = [...document.querySelectorAll('button, [role="button"], a')].find((x) => /^(avvis( alle)?|avslå( alle)?|reject( all)?|decline|only necessary|kun nødvendige|bara nödvändiga|nur notwendige|alle ablehnen|refuser|tillat kun nødvendige|godta kun nødvendige|deny)$/i.test((x.innerText || '').trim()));
    if (b) try { b.click(); } catch {}
  }
  let sent = false;
  function send(items) {
    if (sent) return; sent = true;
    const data = JSON.stringify({ items: items.slice(0, 30), title: document.title });
    location.href = DONE + encodeURIComponent(data);
  }
  function look() {
    if (sent) return;
    consent();
    const ld = fromLd(), dom = fromDom();
    const items = ld.length >= 3 && ld.length * 2 >= dom.length ? ld : dom.length ? dom : ld;
    const waited = Date.now() - started;
    if (items.length >= 5 || (items.length && waited > 7000) || waited > 15000) return send(items);
    setTimeout(look, 700);
  }
  const go = () => setTimeout(look, 1200);
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', go); else go();
})();
