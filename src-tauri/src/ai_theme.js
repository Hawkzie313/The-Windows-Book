// The Windows Book's colours on an AI site (ChatGPT, Copilot, Claude, Gemini, Grok, a local AI).
// The sites keep their colours in CSS variables whose names change with every update, so this goes by the
// colours themselves: the dark grays become the book's night purples, light grays and white text become its
// parchment, and blue accents become its gold. Red, green and other signal colours stay as they are.
// It runs once when a page loads and again only when the site switches theme or adds styles — never in a loop.
(() => {
  if (window.top !== window || window.__twbTheme) return;
  window.__twbTheme = true;
  // the sites of Media and SoMe get the colours of the theme you use (sites.rs writes them in front of this)
  const LOOK = window.__twbLook || {};
  try { delete window.__twbLook; } catch {}
  const RAMP = LOOK.ramp || [[13, 7, 20], [22, 11, 33], [33, 17, 50], [45, 22, 70], [59, 26, 92], [74, 33, 114]];
  const MUTED = LOOK.muted || [165, 147, 184], WHITE = LOOK.white || [244, 236, 218];
  const [GOLD_LO, GOLD, GOLD_HI] = LOOK.gold || [[138, 100, 32], [212, 166, 64], [245, 220, 133]];
  const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * Math.max(0, Math.min(1, t))));
  const ramp = (t) => { const k = t * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(k)); return mix(RAMP[i], RAMP[i + 1], k - i); };
  function recolour([r, g, b]) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx - mn, L = (r + g + b) / 3;
    if (sat < 24) {                                    // grays, black, white
      if (LOOK.light) return L > 236 ? WHITE : null;   // a light theme: the site's own light look on the book's paper
      if (L <= 85) return ramp(L / 85);
      if (L <= 180) return mix(RAMP[RAMP.length - 1], MUTED, (L - 85) / 95);
      return mix(MUTED, WHITE, (L - 180) / 75);
    }
    let h; if (mx === r) h = ((g - b) / sat) % 6; else if (mx === g) h = (b - r) / sat + 2; else h = (r - g) / sat + 4;
    h = (h * 60 + 360) % 360;
    if (h >= 190 && h <= 255 && sat > 40) {           // blue accents (links, buttons, focus) → gold
      if (L < 60) return mix(RAMP[2], GOLD_LO, L / 120);
      if (L < 150) return mix(GOLD_LO, GOLD, (L - 60) / 90);
      return mix(GOLD, GOLD_HI, (L - 150) / 90);
    }
    return null;
  }
  // any CSS colour → [r, g, b, a] (the browser reads it, so hex, rgb, hsl, oklch… all work)
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const memo = new Map();
  function rgba(v) {
    if (memo.has(v)) return memo.get(v);
    let out = null;
    cx.fillStyle = '#010203'; cx.fillStyle = v;
    if (cx.fillStyle !== '#010203' || /^#010203$/i.test(v)) {
      cx.clearRect(0, 0, 1, 1); cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data;
      out = d[3] ? [d[0], d[1], d[2], d[3] / 255] : null;
      // fully see-through: read the colour itself without its alpha
      if (!out && /^(#|rgb|hsl|oklch|color\(|lab|lch)/i.test(v)) {
        cx.fillStyle = '#010203'; cx.fillStyle = v.replace(/^#([0-9a-f]{6})[0-9a-f]{2}$/i, '#$1').replace(/^#([0-9a-f]{3})[0-9a-f]$/i, '#$1');
        cx.clearRect(0, 0, 1, 1); cx.globalAlpha = 1; cx.fillRect(0, 0, 1, 1);
        const e = cx.getImageData(0, 0, 1, 1).data; out = e[3] === 255 ? [e[0], e[1], e[2], 0] : null;
      }
    }
    memo.set(v, out);
    return out;
  }
  const hex = (n) => n.toString(16).padStart(2, '0');
  const TRIPLE_HSL = /^(-?\d+(?:\.\d+)?)(?:deg)?\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/;
  const TRIPLE_RGB = /^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})$/;
  function toHsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; }
    return `${h.toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%`;
  }
  // one variable's value → the book's version of it (or null: leave it)
  function convert(v) {
    let m;
    if ((m = TRIPLE_HSL.exec(v))) { const c = rgba(`hsl(${m[1]} ${m[2]}% ${m[3]}%)`); const n = c && recolour(c); return n ? toHsl(n) : null; }
    if ((m = TRIPLE_RGB.exec(v)) && +m[1] < 256 && +m[2] < 256 && +m[3] < 256) { const n = recolour([+m[1], +m[2], +m[3]]); return n ? n.join(' ') : null; }
    if (!/^(#[0-9a-f]{3,8}|rgba?\(|hsla?\(|oklch\(|oklab\(|lab\(|lch\(|color\(|white$|black$)/i.test(v)) return null;
    const c = rgba(v); if (!c) return null;
    const n = recolour(c); if (!n) return null;
    return c[3] >= 0.999 ? `#${n.map(hex).join('')}` : `rgba(${n.join(',')},${+c[3].toFixed(3)})`;
  }

  const style = document.createElement('style');
  style.id = 'twb-book-colours';
  const css = (c) => `rgb(${c.join(',')})`;
  const BASE = LOOK.light ? `html{background-color:${css(WHITE)}!important}\n::selection{background:rgba(${GOLD.join(',')},.3)!important}\n:focus-visible{outline-color:${css(GOLD_LO)}!important}` : `html{background-color:${css(LOOK.ramp ? RAMP[0] : [16, 8, 24])}!important;scrollbar-color:${css(RAMP[5])} transparent}
::selection{background:rgba(${GOLD.join(',')},.38)!important;color:#fff6e2!important}
input,textarea,[contenteditable="true"]{caret-color:${css(GOLD)}}
:focus-visible{outline-color:${css(GOLD)}!important}
a:not([role]):not([class*="button"]){color:${css(LOOK.gold ? GOLD_HI : [231, 196, 106])}}`;
  let busy = false, timer = 0;
  function apply() {
    if (!document.body || busy) return;
    busy = true;
    style.disabled = true;                              // read the site's own colours, not ours
    const out = [];
    for (const el of [document.documentElement, document.body]) {
      const cs = getComputedStyle(el);
      for (let i = 0; i < cs.length; i++) {
        const p = cs[i];
        if (p.charCodeAt(0) !== 45 || p.charCodeAt(1) !== 45) continue;
        const v = cs.getPropertyValue(p).trim();
        if (!v || v.length > 60) continue;
        const n = convert(v);
        if (n) out.push(`${p}:${n}!important`);
      }
    }
    // the page's own background where it is set without a variable
    const fixed = [];
    for (const sel of ['body', 'main', 'nav', 'aside', 'header', 'footer']) {
      const el = document.querySelector(sel); if (!el) continue;
      const c = rgba(getComputedStyle(el).backgroundColor); const n = c && c[3] > 0.5 && recolour(c);
      if (n) fixed.push(`${sel}{background-color:#${n.map(hex).join('')}!important}`);
    }
    style.textContent = `${BASE}\n:root,body{${[...new Set(out)].join(';')}}\n${fixed.join('\n')}`;
    style.disabled = false;
    if (style.parentNode !== document.head && document.head) document.head.appendChild(style);
    busy = false;
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(apply, 250); };
  const start = () => {
    apply();
    // the site switched light/dark or loaded more styles: once more
    new MutationObserver(soon).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-mode', 'style', 'color-scheme'] });
    if (document.head) new MutationObserver((l) => { if (l.some((m) => [...m.addedNodes].some((n) => n !== style && (n.nodeName === 'STYLE' || n.nodeName === 'LINK')))) soon(); }).observe(document.head, { childList: true });
    if (document.body) new MutationObserver(soon).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
    addEventListener('load', soon);
    setTimeout(soon, 1500); setTimeout(soon, 5000);    // late styles of single-page sites
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
