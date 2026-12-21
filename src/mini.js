/* =========================================================
   THE WINDOWS BOOK — the book shut and small
   The close-the-book button shuts the book; it spins, shrinks and stays as a small book in the middle of the
   screen, a little larger than an icon, with room around it for Rainmeter. A click opens it at the same page.
   It is a real box of six sides (CSS 3D, drawn at twice its size so it stays sharp) in the theme's own colours, and it stands still when it has arrived.
   ========================================================= */
(function () {
  const root = document.documentElement, box = document.createElement('button');
  box.className = 'mb'; box.hidden = true; box.title = 'Open the book'; box.setAttribute('aria-label', 'Open the book');
  const logo = '<svg viewBox="40 20 566 586" aria-hidden="true"><use href="#book-logo"/></svg>';
  box.innerHTML = `<span class="mb-h"><span class="mb-3d"><i class="mb-f">${logo}</i><i class="mb-k"></i><i class="mb-s"></i><i class="mb-e"></i><i class="mb-t"></i><i class="mb-b"></i></span></span><b>The Windows Book</b>`;
  document.querySelector('.body').appendChild(box);
  const book = box.querySelector('.mb-3d'), name = box.querySelector('b'), REST = 'translate(0px, 0px) scale(.5) rotateX(7deg) rotateY(-748deg)';
  let on = false, last = -1, busy = null;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.classList.contains('calm');
  // where the big shut book lies, seen from the small one
  const from = () => {
    const z = parseFloat(getComputedStyle(root).zoom) || 1, c = document.getElementById('cover').getBoundingClientRect(), b = book.getBoundingClientRect(), h = book.offsetHeight || 332;
    if (!c.width) return 'translate(0px, 0px) scale(1.5) rotateX(0deg) rotateY(0deg)';
    return `translate(${((c.left + c.width / 2 - b.left - b.width / 2) / z).toFixed(1)}px, ${((c.top + c.height / 2 - b.top - b.height / 2) / z).toFixed(1)}px) scale(${(c.height / z / h).toFixed(3)}) rotateX(0deg) rotateY(0deg)`;
  };
  const tell = () => document.dispatchEvent(new CustomEvent('twb-mini', { detail: on }));
  const show = (v) => { on = v; root.classList.toggle('mb-on', v); };
  const mid = (a, k, s, y) => { const [, x, yy, z] = a.match(/translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([\d.]+)\)/).map(Number); return `translate(${x * k}px, ${yy * k - 14}px) scale(${.5 + (z - .5) * s}) rotateX(${y / 60}deg) rotateY(${y}deg)`; };

  async function shrink(page) {
    if (on || busy) return busy; if (page != null && page >= 0) last = page;
    box.hidden = false; book.style.transform = 'none'; const a = from(); book.style.transform = '';
    show(true);
    const go = async () => {
      if (!calm()) {
        name.animate([{ opacity: 0 }, { opacity: 0, offset: .75 }, { opacity: 1 }], { duration: 1150 });
        await book.animate([{ transform: a, easing: 'cubic-bezier(.5,0,.7,.6)' }, { transform: mid(a, .45, .42, -330), offset: .42, easing: 'cubic-bezier(.3,.4,.4,1)' }, { transform: 'translate(0px, 0px) scale(.57) rotateX(9deg) rotateY(-764deg)', offset: .82, easing: 'ease-in-out' }, { transform: REST }], { duration: 1150 }).finished.catch(() => {});
      }
      window.TwbBook0.empty(); busy = null; tell();
    };
    return (busy = go());
  }
  // the way back: it grows into the big shut book again
  async function grow(quick) {
    if (busy) await busy; if (!on) return;
    book.style.transform = 'none'; const a = from(); book.style.transform = '';
    const go = async () => {
      if (!quick && !calm()) { name.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }); await book.animate([{ transform: 'translate(0px, 0px) scale(.5) rotateX(7deg) rotateY(-28deg)' }, { transform: a }], { duration: 300, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' }).finished.catch(() => {}); }
      show(false); box.hidden = true; [book, name].forEach((x) => x.getAnimations().forEach((y) => y.cancel())); busy = null; tell();
    };
    return (busy = go());
  }
  box.addEventListener('click', async () => { if (busy) await busy; if (!on) return; if (window.TwbDesk && window.TwbDesk.away()) return window.TwbDesk.open(); await grow(); window.HawkzyGo(last >= 0 ? last : 0); });
  window.TwbMini = { on: () => on, shrink, grow, page: () => last, box: () => book.getBoundingClientRect() };
})();
