/* =========================================================
   Pulsing lights at 25 redraws a second
   A CSS animation redraws the whole window 60 times a second
   for as long as it runs. These lights get their glow from
   --pp (0…1) set here every 40 ms instead, and only while one
   of them is on the page and the book is showing.
   ========================================================= */
(function () {
  const LIGHTS = [
    ['.gm-box.live .gm-cover', 2000],   // a game that is running
    ['.nt-status.live i', 2000],        // Notifications: live
    ['.ocr-lamp.on', 1600],             // screen reader lamp
    ['.rm-session .dot', 1600],         // remote session
    ['.ai-live i', 1600],               // AI: live
    ['.rc-btn.on', 1400],               // recording
    ['.kb-cap.on', 1200]                // a key being set
  ];
  const SEL = LIGHTS.map((x) => x[0]).join(',');
  function step() {
    if (document.hidden) return setTimeout(step, 1000);
    if (!document.querySelector(SEL)) return setTimeout(step, 500);
    const t = performance.now();
    for (const [sel, per] of LIGHTS) {
      const els = document.querySelectorAll(sel);
      if (!els.length) continue;
      const v = ((1 - Math.cos((2 * Math.PI * t) / per)) / 2).toFixed(2);
      els.forEach((el) => { if (el.style.getPropertyValue('--pp') !== v) el.style.setProperty('--pp', v); });
    }
    setTimeout(step, 40);
  }
  setTimeout(step, 1000);
})();
