// The Windows Book: counts the messages you send on this AI site, so the book can show how close you are to the
// site's limit. Nothing is read or sent anywhere: on a send it only flashes a marker in the page title for a moment,
// which the book (the app core) notices and counts. The words you type are never looked at, only that you sent.
(() => {
  if (window.__twbUsage) return; window.__twbUsage = 1;
  const MARK = '\u2063twb-sent\u2063';
  let last = 0;
  const ping = () => {
    const n = Date.now(); if (n - last < 1500) return; last = n;
    const t = document.title;
    document.title = MARK + n;
    if (window.__twbLimits) setTimeout(window.__twbLimits, 15000);      // (your limit moves a little after each message)
    setTimeout(() => { if (document.title.indexOf(MARK) === 0) document.title = t; }, 80);
  };
  const editBox = (el) => el && el.closest && (el.closest('textarea') || el.closest('[contenteditable="true"],[contenteditable=""]'));
  const filled = (el) => { const b = editBox(el); if (!b) return false; return String(b.value != null ? b.value : b.innerText || '').trim().length > 0; };
  addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.isComposing && filled(e.target)) ping();
  }, true);
  addEventListener('click', (e) => {
    const b = e.target && e.target.closest && e.target.closest('button,[role="button"]'); if (!b) return;
    const l = ((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('data-testid') || '') + ' ' + (b.getAttribute('title') || '')).toLowerCase();
    if (/(^|[\s_-])(send|submit)([\s_-]|$)|send-button|composer-submit|send message/.test(l)) ping();
  }, true);
})();
