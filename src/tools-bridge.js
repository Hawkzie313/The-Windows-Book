// Bridge for the two helper windows (translation overlay + area/point picker).
// The overlay can only RECEIVE text; the picker can only report its result (the app core refuses anything else).
(() => {
  const T = window.__TAURI__;
  window.twb = {
    onData: (cb) => { if (T && T.event) T.event.listen('ovl:data', (e) => cb(e.payload)); },
    done: (r) => { if (T && T.core) T.core.invoke('sel_done', { r }).catch(() => {}); },
    cancel: () => { if (T && T.core) T.core.invoke('sel_cancel').catch(() => {}); }
  };
})();
