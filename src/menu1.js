/* =========================================================
   MENU ONE — Clock · Calendar · Events · Things to do
   Data is saved on this PC (localStorage).
   ========================================================= */
(function () {
  const ROMAN = ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const load = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---- state (kept while you flip around the book) ----
  const today = new Date();
  let viewY = today.getFullYear(), viewM = today.getMonth();
  let selected = iso(today);
  let evMode = 'day';
  let evOpen = '';               // the event whose details are open
  let events = load('hawkzy-events', []);
  let todos = load('hawkzy-todos', []);
  let repaintEvents = null;          // set while Main is open
  // each event on a day gets its own colour (the marks on the calendar and in the list match)
  const EV_COLORS = ['#e8c26a', '#6ad3ff', '#ff7ab6', '#7ee0a8', '#b48cff', '#ffb86b'];
  const dayEvents = (k) => events.filter((e) => e.date === k).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const evColor = (e) => { const i = dayEvents(e.date).findIndex((x) => x.id === e.id); return EV_COLORS[Math.max(0, i) % EV_COLORS.length]; };

  /* ---------- the calendar for other chapters (Major sales → Add to my calendar) ----------
     An event can carry a reminder: `remind` minutes before it starts, with the alarm sound (`alarm`). */
  const REM_LABEL = (m) => m === 0 ? 'when it starts' : m < 60 ? `${m} min before` : m < 1440 ? `${m / 60} h before` : m % 10080 === 0 ? `${m / 10080} week${m > 10080 ? 's' : ''} before` : `${m / 1440} day${m > 1440 ? 's' : ''} before`;
  window.TwbEvents = {
    find: (src) => events.find((e) => e.src === src) || null,
    put(ev) {   // add, or change the one from the same source
      const i = ev.src ? events.findIndex((e) => e.src === ev.src) : -1;
      const x = { id: i >= 0 ? events[i].id : uid(), ...ev };
      if (i >= 0) events[i] = x; else events.push(x);
      fired.delete(x.id); save('twb-ev-fired', [...fired]);
      save('hawkzy-events', events); if (repaintEvents) repaintEvents();
      return x;
    },
    remove(src) { events = events.filter((e) => e.src !== src); save('hawkzy-events', events); if (repaintEvents) repaintEvents(); },
    remindLabel: REM_LABEL
  };
  // reminders: checked every 20 seconds, also while the book is in the tray
  const fired = new Set(load('twb-ev-fired', []));
  const startOf = (e) => new Date(`${e.date}T${e.time || '00:00'}`).getTime();
  function remind(e) {
    fired.add(e.id); save('twb-ev-fired', [...fired].slice(-200));
    const t = new Date(startOf(e)), soon = startOf(e) - Date.now();
    const when = soon <= 60000 ? 'Starting now' : `Starts ${t.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} at ${e.time || '00:00'}`;
    if (e.alarm !== false && window.HawkzyFx && window.HawkzyFx.alarm) window.HawkzyFx.alarm();
    try { new Notification('The Windows Book — reminder', { body: `${e.title}\n${when}` }); } catch {}
    const box = document.getElementById('app'); if (!box) return;
    let wrap = box.querySelector('.hz-toasts');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'hz-toasts'; box.appendChild(wrap); }
    const el = document.createElement('div');
    el.className = 'hz-toast hi ev-toast';
    el.innerHTML = `<span class="nt-ico" style="--c:#ffd166">⏰</span><div><small>Reminder</small><b>${esc(e.title)}</b><span>${esc(when)}</span></div>`;
    el.onclick = () => { if (window.HawkzyFx && window.HawkzyFx.stopAlarm) window.HawkzyFx.stopAlarm(); window.HawkzyGo && window.HawkzyGo((window.HawkzyMenus || []).findIndex((m) => m.name === 'Main')); el.remove(); };
    wrap.appendChild(el);
    setTimeout(() => el.classList.add('out'), 20000); setTimeout(() => el.remove(), 20600);
  }
  function checkReminders() {
    const now = Date.now();
    events.forEach((e) => {
      if (e.remind == null || fired.has(e.id)) return;
      const st = startOf(e); if (isNaN(st)) return;
      // due, and not long past (a PC that was off for days doesn't ring for old ones)
      if (now >= st - e.remind * 60000 && now < st + 3 * 3600e3) remind(e);
    });
  }
  const second = !!(window.hawkzy && window.hawkzy.second);      // the second book: the first one rings
  if (!second) setTimeout(checkReminders, 4000);
  // once a minute, a second after the minute turns (reminders are set in whole minutes)
  if (!second) (function everyMinute() { setTimeout(() => { checkReminders(); everyMinute(); }, 61000 - (Date.now() % 60000)); })();
  let todoDone = load('hawkzy-todos-done', []);     // finished things to do, kept for the History list
  let tdHist = false;

  function isoWeek(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - y0) / 864e5 + 1) / 7);
  }

  // ---------- Clock face ----------
  function clockSVG() {
    let ticks = '', nums = '';
    for (let i = 0; i < 60; i++) {
      const big = i % 5 === 0;
      ticks += `<line x1="100" y1="${big ? 22 : 24}" x2="100" y2="${big ? 32 : 28}" stroke-width="${big ? 2 : .8}" transform="rotate(${i * 6} 100 100)"/>`;
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * 30 - 90) * Math.PI / 180, r = 58;
      nums += `<text x="${100 + r * Math.cos(a)}" y="${100 + r * Math.sin(a)}">${ROMAN[i]}</text>`;
    }
    return `
    <svg class="clock" viewBox="0 0 200 200">
      <defs>
        <radialGradient id="faceG" cx="50%" cy="45%" r="60%">
          <stop offset="0" style="stop-color:var(--purple-hi)"/><stop offset=".6" style="stop-color:var(--plum)"/><stop offset="1" style="stop-color:var(--night)"/>
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="97" fill="url(#faceG)" stroke="url(#gold)" stroke-width="2.5"/>
      <circle cx="100" cy="100" r="90" fill="none" stroke="url(#gold)" stroke-width=".7"/>
      <circle cx="100" cy="100" r="40" fill="none" stroke="url(#gold)" stroke-width=".6" stroke-dasharray="1.5 3"/>
      <g fill="url(#gold)">${[0,90,180,270].map(r => `<path d="M100 5 l4 6 l-4 6 l-4 -6z" transform="rotate(${r} 100 100)"/>`).join('')}</g>
      <g stroke="url(#gold)" stroke-linecap="round">${ticks}</g>
      <g class="clock-nums" style="fill:var(--orn1)">${nums}</g>
      <g class="h-hour"><path d="M100 104 L97 100 L100 52 L103 100 Z" fill="url(#gold)"/><circle cx="100" cy="62" r="3.5" fill="none" stroke="url(#gold)" stroke-width="1.2"/></g>
      <g class="h-min"><path d="M100 106 L98 100 L100 30 L102 100 Z" fill="url(#gold)"/></g>
      <g class="h-sec"><line x1="100" y1="116" x2="100" y2="26" style="stroke:var(--accent)" stroke-width="1"/><circle cx="100" cy="116" r="3" style="fill:var(--accent)"/></g>
      <circle cx="100" cy="100" r="5" fill="url(#gold)"/><circle cx="100" cy="100" r="2" fill="#140a1e"/>
    </svg>`;
  }

  // ---------- UTC/GMT converter: pick UTC or GMT and a time, see it in your own time (top-right of the clock) ----------
  const UC_KEY = 'twb-utc-conv';
  const ucGet = () => { try { const v = JSON.parse(localStorage.getItem(UC_KEY) || '{}'); return { std: v.std === 'GMT' ? 'GMT' : 'UTC', t: /^\d\d:\d\d$/.test(v.t) ? v.t : '12:00' }; } catch { return { std: 'UTC', t: '12:00' }; } };
  const ucTimes = () => { const o = []; for (let m = 0; m < 1440; m += 15) o.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`); return o; };
  const myZone = (() => { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; return z.split('/').pop().replace(/_/g, ' '); } catch { return ''; } })();
  function ucHtml() {
    const c = ucGet();
    return `<div class="uc" title="UTC and GMT are the same time. Shows what that time is on this PC (summer time included).">
      <select class="uc-std">${['UTC', 'GMT'].map((x) => `<option ${x === c.std ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <select class="uc-t">${ucTimes().map((x) => `<option ${x === c.t ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <span class="uc-eq">=</span><b class="uc-out">--:--</b><small class="uc-note"></small></div>`;
  }
  function ucTick(d) {
    const c = ucGet(), [h, m] = c.t.split(':').map(Number);
    const at = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m));   // that time today, UTC
    const dd = Math.round((new Date(at.getFullYear(), at.getMonth(), at.getDate()) - new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())) / 864e5);
    document.querySelectorAll('.uc:not(.wc-box) .uc-out').forEach((e) => { e.textContent = `${pad(at.getHours())}:${pad(at.getMinutes())}`; });
    document.querySelectorAll('.uc:not(.wc-box) .uc-note').forEach((e) => { e.textContent = (myZone ? myZone + ' time' : 'your time') + (dd > 0 ? ' · next day' : dd < 0 ? ' · day before' : ''); });
  }

  // ---------- World clock: the time now in a city you pick (left of the UTC/GMT box) ----------
  const WC_KEY = 'twb-world-city';
  const CITIES = {
    Europe: [['London', 'Europe/London'], ['Dublin', 'Europe/Dublin'], ['Lisbon', 'Europe/Lisbon'], ['Reykjavik', 'Atlantic/Reykjavik'], ['Paris', 'Europe/Paris'], ['Amsterdam', 'Europe/Amsterdam'],
      ['Brussels', 'Europe/Brussels'], ['Berlin', 'Europe/Berlin'], ['Copenhagen', 'Europe/Copenhagen'], ['Oslo', 'Europe/Oslo'], ['Stockholm', 'Europe/Stockholm'], ['Helsinki', 'Europe/Helsinki'],
      ['Madrid', 'Europe/Madrid'], ['Rome', 'Europe/Rome'], ['Zurich', 'Europe/Zurich'], ['Vienna', 'Europe/Vienna'], ['Prague', 'Europe/Prague'], ['Warsaw', 'Europe/Warsaw'],
      ['Budapest', 'Europe/Budapest'], ['Athens', 'Europe/Athens'], ['Bucharest', 'Europe/Bucharest'], ['Kyiv', 'Europe/Kyiv'], ['Istanbul', 'Europe/Istanbul'], ['Moscow', 'Europe/Moscow']],
    Americas: [['New York', 'America/New_York'], ['Toronto', 'America/Toronto'], ['Washington, D.C.', 'America/New_York'], ['Miami', 'America/New_York'], ['Chicago', 'America/Chicago'],
      ['Houston', 'America/Chicago'], ['Mexico City', 'America/Mexico_City'], ['Denver', 'America/Denver'], ['Phoenix', 'America/Phoenix'], ['Los Angeles', 'America/Los_Angeles'],
      ['San Francisco', 'America/Los_Angeles'], ['Seattle', 'America/Los_Angeles'], ['Vancouver', 'America/Vancouver'], ['Anchorage', 'America/Anchorage'], ['Honolulu', 'Pacific/Honolulu'],
      ['Halifax', 'America/Halifax'], ['Bogotá', 'America/Bogota'], ['Lima', 'America/Lima'], ['Caracas', 'America/Caracas'], ['Santiago', 'America/Santiago'],
      ['Buenos Aires', 'America/Argentina/Buenos_Aires'], ['São Paulo', 'America/Sao_Paulo'], ['Rio de Janeiro', 'America/Sao_Paulo']],
    'Asia & Middle East': [['Dubai', 'Asia/Dubai'], ['Abu Dhabi', 'Asia/Dubai'], ['Doha', 'Asia/Qatar'], ['Riyadh', 'Asia/Riyadh'], ['Tehran', 'Asia/Tehran'], ['Tel Aviv', 'Asia/Jerusalem'],
      ['Karachi', 'Asia/Karachi'], ['Mumbai', 'Asia/Kolkata'], ['New Delhi', 'Asia/Kolkata'], ['Kathmandu', 'Asia/Kathmandu'], ['Dhaka', 'Asia/Dhaka'], ['Bangkok', 'Asia/Bangkok'],
      ['Jakarta', 'Asia/Jakarta'], ['Singapore', 'Asia/Singapore'], ['Kuala Lumpur', 'Asia/Kuala_Lumpur'], ['Manila', 'Asia/Manila'], ['Hong Kong', 'Asia/Hong_Kong'], ['Shanghai', 'Asia/Shanghai'],
      ['Beijing', 'Asia/Shanghai'], ['Taipei', 'Asia/Taipei'], ['Seoul', 'Asia/Seoul'], ['Tokyo', 'Asia/Tokyo']],
    'Africa': [['Cairo', 'Africa/Cairo'], ['Casablanca', 'Africa/Casablanca'], ['Lagos', 'Africa/Lagos'], ['Nairobi', 'Africa/Nairobi'], ['Johannesburg', 'Africa/Johannesburg'], ['Cape Town', 'Africa/Johannesburg']],
    'Oceania': [['Perth', 'Australia/Perth'], ['Adelaide', 'Australia/Adelaide'], ['Brisbane', 'Australia/Brisbane'], ['Sydney', 'Australia/Sydney'], ['Melbourne', 'Australia/Melbourne'], ['Auckland', 'Pacific/Auckland']]
  };
  const wcAll = Object.values(CITIES).flat();
  const wcGet = () => { const c = localStorage.getItem(WC_KEY) || 'Tokyo'; return wcAll.find(([n]) => n === c) || ['Tokyo', 'Asia/Tokyo']; };
  function wcHtml() {
    const [cur] = wcGet();
    return `<div class="uc wc-box" title="The time now in the city you pick (summer time included)">
      <select class="wc-city">${Object.entries(CITIES).map(([g, l]) => `<optgroup label="${g}">${l.map(([n]) => `<option ${n === cur ? 'selected' : ''}>${n}</option>`).join('')}</optgroup>`).join('')}</select>
      <b class="uc-out wc-out">--:--</b><small class="uc-note wc-note"></small></div>`;
  }
  function wcTick(d) {
    const [, tz] = wcGet();
    let t = '--:--', note = '';
    try {
      t = d.toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
      // how far ahead or behind this PC, and whether it is already tomorrow there
      const there = new Date(d.toLocaleString('en-US', { timeZone: tz })), here = new Date(d.toLocaleString('en-US'));
      const mins = Math.round((there - here) / 60000), dd = new Date(there.getFullYear(), there.getMonth(), there.getDate()) - new Date(here.getFullYear(), here.getMonth(), here.getDate());
      const h = Math.trunc(Math.abs(mins) / 60), m = Math.abs(mins) % 60;
      note = mins === 0 ? 'same as you' : `${mins > 0 ? '+' : '−'}${h}${m ? ':' + pad(m) : ''} h`;
      if (dd > 0) note += ' · tomorrow'; else if (dd < 0) note += ' · yesterday';
    } catch {}
    document.querySelectorAll('.wc-out').forEach((e) => { e.textContent = t; });
    document.querySelectorAll('.wc-note').forEach((e) => { e.textContent = note; });
  }

  function tickClocks() {
    const d = new Date();
    ucTick(d); wcTick(d);
    const s = d.getSeconds(), m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
    document.querySelectorAll('.clock').forEach((c) => {
      c.querySelector('.h-hour').setAttribute('transform', `rotate(${h * 30} 100 100)`);
      c.querySelector('.h-min').setAttribute('transform', `rotate(${m * 6} 100 100)`);
      c.querySelector('.h-sec').setAttribute('transform', `rotate(${s * 6} 100 100)`);
    });
    document.querySelectorAll('.clock-digital').forEach((e) => e.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(s)}`);
    document.querySelectorAll('.clock-day').forEach((e) => e.textContent = d.toLocaleDateString('en-GB', { weekday: 'long' }));
    document.querySelectorAll('.clock-date').forEach((e) => e.textContent = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }));
    document.querySelectorAll('.clock-week').forEach((e) => e.textContent = `Week ${isoWeek(d)}`);
  }
  setInterval(() => { if (!document.hidden) tickClocks(); }, 1000);          // nothing to draw while the book is hidden
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tickClocks(); });

  // ---------- Weather (Open-Meteo through the app core; you type your town) ----------
  const wxApi = () => window.hawkzy && window.hawkzy.weather;
  const escH = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // WMO weather codes -> words + which drawing
  function wxInfo(code) {
    const c = Number(code);
    if (c === 0) return ['Clear', 'clear'];
    if (c === 1) return ['Mostly clear', 'partly'];
    if (c === 2) return ['Partly cloudy', 'partly'];
    if (c === 3) return ['Overcast', 'cloudy'];
    if (c === 45 || c === 48) return ['Fog', 'fog'];
    if (c >= 51 && c <= 57) return ['Drizzle', 'drizzle'];
    if (c >= 61 && c <= 67) return [c === 66 || c === 67 ? 'Freezing rain' : c === 65 ? 'Heavy rain' : 'Rain', 'rain'];
    if (c >= 71 && c <= 77) return [c === 75 ? 'Heavy snow' : 'Snow', 'snow'];
    if (c >= 80 && c <= 82) return ['Rain showers', 'rain'];
    if (c === 85 || c === 86) return ['Snow showers', 'snow'];
    if (c >= 95) return ['Thunderstorm', 'thunder'];
    return ['—', 'cloudy'];
  }
  // gold line drawings (solid colours: gradients vanish on straight lines)
  function wxIcon(code, day = true, cls = '') {
    const k = wxInfo(code)[1];
    const G = 'var(--orn1)', P = 'var(--accent)';
    const cloud = (dx = 0, dy = 0) => `<path transform="translate(${dx} ${dy})" d="M7.5 18.5h9.2a3.8 3.8 0 0 0 .4-7.6 5.6 5.6 0 0 0-10.8 1.3A3.2 3.2 0 0 0 7.5 18.5z" style="fill:rgba(var(--deep-rgb),.85);stroke:${G}"/>`;
    const sun = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" style="stroke:${G}"/>` +
      [0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const t = a * Math.PI / 180, r1 = r + 1.8, r2 = r + 3.6;
        return `<line x1="${(cx + r1 * Math.cos(t)).toFixed(2)}" y1="${(cy + r1 * Math.sin(t)).toFixed(2)}" x2="${(cx + r2 * Math.cos(t)).toFixed(2)}" y2="${(cy + r2 * Math.sin(t)).toFixed(2)}" style="stroke:${G}"/>`; }).join('');
    const moon = (cx, cy, r) => `<path d="M${cx + r * .35} ${cy - r}a${r} ${r} 0 1 0 ${r * .65} ${r * 1.55}A${r * .8} ${r * .8} 0 0 1 ${cx + r * .35} ${cy - r}z" fill="none" style="stroke:${G}"/>`;
    const sky = (x, y, r) => (day ? sun(x, y, r) : moon(x, y, r));
    const drops = (n, col) => Array.from({ length: n }, (_, i) => `<line x1="${9 + i * 3.2}" y1="20.5" x2="${8 + i * 3.2}" y2="23" stroke="${col}"/>`).join('');
    const flakes = Array.from({ length: 3 }, (_, i) => `<circle cx="${9 + i * 3.4}" cy="${21.6 + (i % 2) * .9}" r=".75" style="fill:${G}"/>`).join('');
    const body = {
      clear: sky(12, 12, day ? 4.2 : 5.5),
      partly: sky(8.5, 8, 3.2) + cloud(1.5, 0),
      cloudy: cloud(-1.5, -2) + cloud(1, 0),
      fog: cloud(0, -3) + `<line x1="4" y1="18.5" x2="20" y2="18.5" style="stroke:${G}"/><line x1="6" y1="21" x2="18" y2="21" style="stroke:${G}"/>`,
      drizzle: cloud(0, -2.5) + drops(3, P),
      rain: cloud(0, -2.5) + drops(4, P),
      snow: cloud(0, -2.5) + flakes,
      thunder: cloud(0, -2.5) + `<path d="M12.6 17.4l-2 3.2h2.6l-1.6 3" fill="none" style="stroke:${P}"/>`
    }[k];
    return `<svg class="wx-ic ${cls}" viewBox="0 0 24 24" fill="none" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  }
  let wx = null, wxEdit = false, wxFound = [], wxMsg = '', wxTimer = null;
  const deg = (t, u) => (t == null ? '–' : Math.round(u === 'F' ? t * 9 / 5 + 32 : t) + '°');
  const dayName = (iso, i) => (i === 0 ? 'Today' : new Date(iso + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short' }));
  function renderWx(box) {
    if (!box) return;
    if (!wxApi()) { box.innerHTML = ''; return; }
    if (!wx || wxEdit || !wx.place) {
      const u = (wx && wx.unit) || 'C';
      box.innerHTML = `
        <div class="wx-edit">
          <div class="wx-lab">${wx && wx.place ? 'Change town' : 'Weather — type your town'}</div>
          <form class="wx-form"><input class="wx-q" placeholder="e.g. Bergen" maxlength="80" autocomplete="off"><button class="chip">Search</button></form>
          <div class="wx-found">${wxFound.map((p, i) => `<button class="wx-pick" data-i="${i}"><b>${escH(p.name)}</b><small>${escH([p.region, p.country].filter(Boolean).join(', '))}</small></button>`).join('')}</div>
          <div class="wx-row"><span class="wx-msg">${escH(wxMsg)}</span>
            <span class="wx-units"><button class="chip wx-u ${u === 'C' ? 'on' : ''}" data-u="C">°C</button><button class="chip wx-u ${u === 'F' ? 'on' : ''}" data-u="F">°F</button>
            ${wx && wx.place ? '<button class="chip wx-cancel">Cancel</button>' : ''}</span></div>
        </div>`;
      return;
    }
    const d = wx.data, u = wx.unit;
    if (!d) { box.innerHTML = `<div class="wx-head"><span class="wx-place">${escH(wx.place.name)}</span><button class="wx-gear" title="Change town">⚙</button></div><div class="wx-msg">${escH(wx.error || 'Loading the weather…')}</div>`; return; }
    const [txt] = wxInfo(d.now.code), today = d.days[0] || {};
    box.innerHTML = `
      <div class="wx-head"><span class="wx-place" title="${escH([wx.place.name, wx.place.region, wx.place.country].filter(Boolean).join(', '))}">${escH(wx.place.name)}</span>
        <button class="wx-gear" title="Change town">⚙</button></div>
      <div class="wx-now">
        ${wxIcon(d.now.code, d.now.day, 'big')}
        <div class="wx-temp">${deg(d.now.t, u)}</div>
        <div class="wx-desc"><b>${escH(txt)}</b>
          <span>Feels ${deg(d.now.feels, u)}</span>
          <span>H ${deg(today.hi, u)} · L ${deg(today.lo, u)}</span>
          <span class="wx-more">Wind ${d.now.wind == null ? '–' : Math.round(d.now.wind)} m/s${today.rain != null ? ` · Rain ${today.rain}%` : ''}</span></div>
      </div>
      <div class="wx-days">${d.days.slice(1, 5).map((x, i) => `<div class="wx-day" title="${escH(wxInfo(x.code)[0])}${x.rain != null ? ` · rain ${x.rain}%` : ''}">
        <small>${dayName(x.date, i + 1)}</small>${wxIcon(x.code, true)}<span>${deg(x.hi, u)}<i>${deg(x.lo, u)}</i></span></div>`).join('')}</div>
      ${wx.offline ? `<div class="wx-msg">Offline — showing weather from ${new Date(d.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</div>` : ''}`;
  }
  async function loadWx(box, force) {
    if (!wxApi()) return renderWx(box);
    try { wx = await wxApi().get(force); } catch { wx = wx || { place: null, unit: 'C' }; }
    renderWx(box);
  }
  function mountWx(L) {
    const box = L.querySelector('.wx'); if (!box) return;
    box.addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = box.querySelector('.wx-q').value.trim(); if (!q) return;
      wxMsg = 'Searching…'; renderWx(box); box.querySelector('.wx-q').value = q;
      const r = await wxApi().search(q).catch(() => ({ error: 'Could not search right now' }));
      wxFound = Array.isArray(r) ? r : []; wxMsg = r.error || (wxFound.length ? 'Pick your town:' : 'No town found with that name');
      renderWx(box); box.querySelector('.wx-q').value = q;
    });
    box.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.closest('.wx-gear')) { wxEdit = true; wxFound = []; wxMsg = ''; renderWx(box); const q = box.querySelector('.wx-q'); if (q) q.focus(); return; }
      if (t.closest('.wx-cancel')) { wxEdit = false; return renderWx(box); }
      const u = t.closest('.wx-u');
      if (u) { e.preventDefault(); const r = await wxApi().set(null, u.dataset.u); wx = { ...(wx || {}), ...r }; return renderWx(box); }
      const p = t.closest('.wx-pick');
      if (p) {
        const r = await wxApi().set(wxFound[+p.dataset.i]);
        wx = { ...(wx || {}), ...r, data: null }; wxEdit = false; wxFound = []; wxMsg = '';
        renderWx(box); loadWx(box, true);
      }
    });
    loadWx(box);
    clearInterval(wxTimer);
    wxTimer = setInterval(() => { const b = document.querySelector('.wx'); if (b && !document.hidden && !wxEdit) loadWx(b); }, 60 * 60000);   // once an hour (the core asks Open-Meteo at most once an hour too)
  }

  // ---------- page HTML ----------
  const splitter = (key) => `<div class="splitter" data-key="${key}"><svg><use href="#divider"/></svg></div>`;

  function left(i) {
    return `
    <div class="planner">
      <div class="pl-head"><span class="chap-num">Chapter I</span><h2 class="chap-title small">Main</h2></div>
      <div class="panes" data-split="left">
        <section class="pane">
          <div class="pane-head clock-head"><span class="clock-boxes cb-l">${ucHtml()}</span><h3>Clock</h3><span class="clock-boxes cb-r">${wcHtml()}</span></div>
          <div class="pane-body clock-body">
            ${clockSVG()}
            <div class="clock-side">
              <div class="clock-text">
                <div class="clock-digital">--:--:--</div>
                <div class="clock-day"></div>
                <div class="clock-date"></div>
                <div class="clock-week"></div>
              </div>
              <div class="wx"></div>
            </div>
          </div>
        </section>
        ${splitter('left')}
        <section class="pane">
          <div class="pane-head">
            <button class="ico cal-prev" title="Previous month">‹</button>
            <h3 class="cal-title" title="Pick a year, month and day" tabindex="0"></h3>
            <button class="ico cal-next" title="Next month">›</button>
            <button class="chip cal-today">Today</button>
          </div>
          <div class="pane-body"><div class="cal-grid"></div></div>
        </section>
      </div>
    </div>`;
  }

  function right(i) {
    return `
    <div class="planner">
      <section class="pane bs-box">
        <div class="pane-head">
          <h3>Search the book</h3>
          <label class="bs-size" title="Text size of the search box"><span>A</span><input type="range" class="bs-sz" min="100" max="300" step="10"><span class="big">A</span></label>
          <button class="chip bs-guide-btn" title="How the book works, with tips for every chapter">Guide</button>
        </div>
        <div class="bs-field">
          <input class="bs-in" type="search" placeholder="What are you looking for? e.g. wifi, antivirus, uninstall, kills…" aria-label="Search the book" autocomplete="off" spellcheck="false">
          <ul class="list bs-out" hidden></ul>
        </div>
      </section>
      <div class="panes" data-split="right">
        <section class="pane todo-pane">
          <div class="pane-head">
            <h3 class="h-full">Things to do</h3>
            <span class="todo-count"></span>
            <button class="chip pi-new" title="Put a new note on the board">+ Note</button>
            <button class="chip todo-hist" title="Notes you finished, and when">History</button>
            <button class="chip todo-clear" title="Move the notes you ticked as done to the History">Clear done</button>
          </div>
          <div class="pi-bar" hidden>
            <button data-x="bold" title="Bold (Ctrl+B)"><b>B</b></button><button data-x="italic" title="Italic (Ctrl+I)"><i>I</i></button><button data-x="underline" title="Underline (Ctrl+U)"><u>U</u></button><button data-x="strikeThrough" title="Strike through"><s>S</s></button>
            <i class="pi-sep"></i><button data-x="smaller" title="Smaller text">A−</button><button data-x="bigger" title="Bigger text">A+</button>
            <i class="pi-sep"></i><button data-x="insertUnorderedList" title="Bullet list">•≡</button><button data-x="removeFormat" title="Plain text again">⌫ Style</button>
            <i class="pi-sep"></i><span class="pi-cols"></span>
          </div>
          <div class="pane-body pi-body"><div class="pi-board"></div><ul class="list todo-list" hidden></ul></div>
        </section>
        ${splitter('right')}
        <section class="pane ev-pane">
          <div class="pane-head">
            <h3>Events</h3>
            <div class="tabs"><button class="chip ev-tab" data-m="day">Day</button><button class="chip ev-tab" data-m="up">Upcoming</button><button class="chip ev-tab" data-m="past" title="Events you had before today">History</button></div>
          </div>
          <div class="pane-sub ev-sub"></div>
          <div class="pane-body"><ul class="list ev-list"></ul></div>
          <form class="add-row ev-form">
            <input class="ev-title" placeholder="New event…" required>
            <input class="ev-date" type="date">
            <input class="ev-time" type="time">
            <button class="add" title="Add">+</button>
          </form>
        </section>
      </div>
    </div>`;
  }

  // ---------- behaviour (runs on the real pages) ----------
  function mount(L, R) {
    tickClocks();
    const bs = R.querySelector('.bs-box');
    if (bs && window.HawkzyBookSearch) {
      window.HawkzyBookSearch.mountSearch(bs);
      bs.querySelector('.bs-guide-btn').onclick = () => window.HawkzyBookSearch.guide();
      // the text size of the search box: 2 × the normal size unless you change it (kept per profile)
      const sz = bs.querySelector('.bs-sz'), setSz = (v) => { bs.style.setProperty('--bs-k', String(v / 100)); };
      const v0 = +localStorage.getItem('twb-bs-size') || 200; sz.value = v0; setSz(v0);
      sz.oninput = () => setSz(+sz.value);
      sz.onchange = () => localStorage.setItem('twb-bs-size', sz.value);
    }
    L.querySelector('.wc-city').addEventListener('change', (e) => { localStorage.setItem(WC_KEY, e.target.value); wcTick(new Date()); });
    L.querySelector('.uc:not(.wc-box)').addEventListener('change', () => {
      const u = L.querySelector('.uc:not(.wc-box)');
      localStorage.setItem(UC_KEY, JSON.stringify({ std: u.querySelector('.uc-std').value, t: u.querySelector('.uc-t').value }));
      ucTick(new Date());
    });
    mountWx(L);
    initSplit(L.querySelector('.panes'));
    initSplit(R.querySelector('.panes'));

    // calendar
    const grid = L.querySelector('.cal-grid'), title = L.querySelector('.cal-title');
    function renderCal() {
      const first = new Date(viewY, viewM, 1);
      title.textContent = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
      const start = new Date(viewY, viewM, 1 - ((first.getDay() + 6) % 7)); // Monday first
      const has = new Set(events.map((e) => e.date));
      const marks = (k) => { const l = dayEvents(k); return `<span class="cal-marks" title="${l.length} event${l.length === 1 ? '' : 's'}">${l.slice(0, 4).map((e, i) => `<i style="--c:${EV_COLORS[i % EV_COLORS.length]}"></i>`).join('')}${l.length > 4 ? `<b>+${l.length - 4}</b>` : ''}</span>`; };
      let html = '<div class="cal-dow cal-wkh" title="Week number">Wk</div>' + ['Mo','Tu','We','Th','Fr','Sa','Su'].map((d) => `<div class="cal-dow">${d}</div>`).join('');
      const nowWk = isoWeek(new Date()), nowY = new Date().getFullYear();
      for (let n = 0; n < 42; n++) {
        const d = new Date(start); d.setDate(start.getDate() + n);
        if (n % 7 === 0) { const th = new Date(d); th.setDate(d.getDate() + 3); const w = isoWeek(d); html += `<div class="cal-wk ${w === nowWk && th.getFullYear() === nowY ? 'now' : ''}" title="Week ${w}">${w}</div>`; }
        const k = iso(d);
        const cls = ['cal-day',
          d.getMonth() !== viewM && 'out',
          k === iso(new Date()) && 'today',
          k === selected && 'sel',
          has.has(k) && 'has', (d.getDay() === 0 || d.getDay() === 6) && 'wk'].filter(Boolean).join(' ');
        const tag = k === iso(new Date()) ? '<em class="cal-tag">Today</em>' : '';
        html += `<button class="${cls}" data-d="${k}" title="${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}${has.has(k) ? ' · ' + dayEvents(k).length + ' event' + (dayEvents(k).length === 1 ? '' : 's') : ''}"><span class="cal-n">${d.getDate()}</span>${tag}${has.has(k) ? marks(k) : ''}</button>`;
      }
      grid.innerHTML = html;
    }
    grid.addEventListener('click', (e) => {
      const b = e.target.closest('.cal-day'); if (!b) return;
      selected = b.dataset.d;
      const d = new Date(selected);
      viewY = d.getFullYear(); viewM = d.getMonth();
      evMode = 'day';
      renderCal(); renderEvents();
    });
    // the month title: a small picker to jump to any year, month and day
    const calPane = title.closest('.pane'); calPane.classList.add('cal-pane');
    let pk = null;
    function pickerHtml() {
      const ty = new Date().getFullYear(), d0 = new Date(pk.y, pk.m, 1), days = new Date(pk.y, pk.m + 1, 0).getDate(), lead = (d0.getDay() + 6) % 7;
      const years = []; for (let y = ty + 10; y >= ty - 100; y--) years.push(y);
      return `<div class="cal-pick" role="dialog" aria-label="Pick a date">
        <div class="cal-pk-y"><button class="ico cal-pk-yp" title="Year before">‹</button><select class="cal-pk-ys">${years.map((y) => `<option ${y === pk.y ? 'selected' : ''}>${y}</option>`).join('')}</select><button class="ico cal-pk-yn" title="Year after">›</button></div>
        <div class="cal-pk-ms">${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((n, i) => `<button class="chip ${i === pk.m ? 'on' : ''}" data-pm="${i}">${n}</button>`).join('')}</div>
        <div class="cal-pk-ds">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => `<i>${d}</i>`).join('')}${'<span></span>'.repeat(lead)}${Array.from({ length: days }, (_, i) => { const k = iso(new Date(pk.y, pk.m, i + 1)); return `<button class="${k === selected ? 'on' : ''} ${k === iso(new Date()) ? 'today' : ''}" data-pd="${k}">${i + 1}</button>`; }).join('')}</div>
        <div class="cal-pk-foot"><button class="chip cal-pk-go">Show ${d0.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</button><button class="chip cal-pk-x">Close</button></div></div>`;
    }
    function paintPick() { const old = calPane.querySelector('.cal-pick'); if (old) old.remove(); if (pk) calPane.insertAdjacentHTML('beforeend', pickerHtml()); }
    const openPick = () => { pk = pk ? null : { y: viewY, m: viewM }; paintPick(); };
    title.addEventListener('click', openPick);
    title.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPick(); } });
    calPane.addEventListener('click', (e) => {
      const t = e.target; if (!pk || !t.closest('.cal-pick')) return;
      if (t.closest('.cal-pk-yp')) { pk.y--; return paintPick(); }
      if (t.closest('.cal-pk-yn')) { pk.y++; return paintPick(); }
      const pm = t.closest('[data-pm]'); if (pm) { pk.m = +pm.dataset.pm; return paintPick(); }
      const pd = t.closest('[data-pd]');
      if (pd) { selected = pd.dataset.pd; viewY = pk.y; viewM = pk.m; evMode = 'day'; pk = null; paintPick(); renderCal(); return renderEvents(); }
      if (t.closest('.cal-pk-go')) { viewY = pk.y; viewM = pk.m; pk = null; paintPick(); return renderCal(); }
      if (t.closest('.cal-pk-x')) { pk = null; return paintPick(); }
    });
    calPane.addEventListener('change', (e) => { if (pk && e.target.classList.contains('cal-pk-ys')) { pk.y = +e.target.value; paintPick(); } });
    calPane.addEventListener('keydown', (e) => { if (pk && e.key === 'Escape') { e.stopPropagation(); pk = null; paintPick(); } });
    L.querySelector('.cal-prev').onclick = () => { viewM--; if (viewM < 0) { viewM = 11; viewY--; } renderCal(); };
    L.querySelector('.cal-next').onclick = () => { viewM++; if (viewM > 11) { viewM = 0; viewY++; } renderCal(); };
    L.querySelector('.cal-today').onclick = () => {
      const t = new Date(); viewY = t.getFullYear(); viewM = t.getMonth(); selected = iso(t);
      renderCal(); renderEvents();
    };

    // events
    const evList = R.querySelector('.ev-list'), evSub = R.querySelector('.ev-sub');
    const evDate = R.querySelector('.ev-date');
    repaintEvents = () => { if (R.isConnected) { renderEvents(); renderCal(); } };
    function evDetails(e) {
      const t = new Date(`${e.date}T${e.time || '00:00'}`), left = t - Date.now(), d = Math.floor(Math.abs(left) / 864e5), h = Math.floor(Math.abs(left) % 864e5 / 36e5);
      const rel = !e.time && e.date === iso(new Date()) ? 'today' : left > 0 ? `in ${d ? d + ' d ' : ''}${h} h` : `${d ? d + ' d ' : ''}${h} h ago`;
      return `<div class="ev-det">
        <label class="ev-dl">Title<input class="ev-dt" value="${esc(e.title)}" maxlength="200"></label>
        <div class="ev-drow"><label class="ev-dl">Date<input class="ev-dd" type="date" value="${esc(e.date)}"></label><label class="ev-dl">Time<input class="ev-dtm" type="time" value="${esc(e.time || '')}"></label></div>
        <dl class="ev-info"><dt>When</dt><dd>${t.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${e.time ? ' at ' + esc(e.time) : ' · all day'} <small>(${rel})</small></dd>
          <dt>Reminder</dt><dd>${e.remind != null ? `${REM_LABEL(e.remind)}${e.alarm !== false ? ', with the alarm sound' : ''}` : 'none'}</dd>
          ${e.src ? `<dt>From</dt><dd>${String(e.src).startsWith('sale:') ? 'Gaming › Major sales' : esc(String(e.src).split(':')[0])}</dd>` : ''}</dl>
        <label class="ev-dl">Notes<textarea class="ev-dn" rows="3" maxlength="2000" placeholder="Anything to remember about it…">${esc(e.note || '')}</textarea></label>
        <button class="chip ev-close">▴ Collapse</button>
      </div>`;
    }
    function renderEvents() {
      R.querySelectorAll('.ev-tab').forEach((t) => t.classList.toggle('on', t.dataset.m === evMode));
      evDate.value = selected;
      const sorted = [...events].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
      let list;
      if (evMode === 'day') {
        list = sorted.filter((e) => e.date === selected);
        evSub.textContent = new Date(selected).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
      } else if (evMode === 'past') {
        list = sorted.filter((e) => e.date < iso(new Date())).reverse();
        evSub.textContent = list.length ? `${list.length} past event${list.length === 1 ? '' : 's'} — newest first · click one to open its day` : 'Past events';
      } else {
        list = sorted.filter((e) => e.date >= iso(new Date())).slice(0, 30);
        evSub.textContent = 'Coming up';
      }
      evList.innerHTML = list.length ? list.map((e) => `
        <li data-id="${e.id}" class="ev-li ${evOpen === e.id ? 'open' : ''}" title="Click to read it all">
          <i class="ev-mark" style="--c:${evColor(e)}"></i><span class="badge">${e.time || 'All day'}</span>
          <span class="txt ${evMode === 'past' ? 'ev-go' : ''}" ${evMode === 'past' ? `data-d="${e.date}" title="Open this day"` : ''}>${e.remind != null ? `<i class="ev-bell" title="Reminder ${REM_LABEL(e.remind)}${e.alarm !== false ? ', with the alarm sound' : ''}">⏰</i>` : ''}${esc(e.title)}${evMode !== 'day' ? `<small>${new Date(e.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(evMode === 'past' ? { year: 'numeric' } : {}) })}</small>` : ''}</span>
          <button class="ev-tog" title="${evOpen === e.id ? 'Collapse' : 'Show the details'}">${evOpen === e.id ? '▴' : '▾'}</button>
          <button class="del" title="Delete">×</button>
          ${evOpen === e.id ? evDetails(e) : ''}
        </li>`).join('')
        : `<li class="empty">No events ${evMode === 'day' ? 'this day' : evMode === 'past' ? 'before today' : 'coming up'}</li>`;
    }
    R.querySelectorAll('.ev-tab').forEach((t) => t.onclick = () => { evMode = t.dataset.m; renderEvents(); });
    evList.addEventListener('change', (e) => {
      const li = e.target.closest('li[data-id]'); if (!li || !e.target.closest('.ev-det')) return;
      const x = events.find((y) => y.id === li.dataset.id); if (!x) return;
      if (e.target.classList.contains('ev-dn')) x.note = e.target.value.slice(0, 2000);
      if (e.target.classList.contains('ev-dt')) x.title = e.target.value.trim().slice(0, 200) || x.title;
      if (e.target.classList.contains('ev-dd') && e.target.value) x.date = e.target.value;
      if (e.target.classList.contains('ev-dtm')) x.time = e.target.value;
      save('hawkzy-events', events); renderCal(); if (!e.target.classList.contains('ev-dn')) renderEvents();
    });
    evList.addEventListener('keydown', (e) => { if (e.target.closest('.ev-det')) e.stopPropagation(); });
    evList.addEventListener('click', (e) => {
      if (e.target.closest('.ev-det') && !e.target.closest('.ev-close')) return;
      const li0 = e.target.closest('li[data-id]');
      if (li0 && !e.target.classList.contains('del') && !e.target.closest('.ev-go')) { evOpen = evOpen === li0.dataset.id ? '' : li0.dataset.id; return renderEvents(); }
      const go = e.target.closest('.ev-go');
      if (go) { selected = go.dataset.d; const d = new Date(selected); viewY = d.getFullYear(); viewM = d.getMonth(); evMode = 'day'; renderCal(); return renderEvents(); }
      if (!e.target.classList.contains('del')) return;
      const id = e.target.closest('li').dataset.id;
      events = events.filter((x) => x.id !== id); save('hawkzy-events', events);
      renderEvents(); renderCal();
    });
    R.querySelector('.ev-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const t = R.querySelector('.ev-title');
      events.push({ id: uid(), title: t.value.trim(), date: evDate.value || selected, time: R.querySelector('.ev-time').value });
      save('hawkzy-events', events);
      selected = evDate.value || selected;
      t.value = ''; R.querySelector('.ev-time').value = '';
      renderEvents(); renderCal();
    });

    // things to do: a board of post-it notes — drag them by the top strip, resize from the corner, pick a colour,
    // and write with bold, italic, underline, strike-through, lists and a bigger or smaller text
    const tdList = R.querySelector('.todo-list'), board = R.querySelector('.pi-board'), bar = R.querySelector('.pi-bar');
    const day = (t) => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    const PI_COLS = [['#fff1a8', 'Yellow'], ['#ffc9de', 'Pink'], ['#c8ecff', 'Blue'], ['#cdf5c4', 'Green'], ['#ffd8b0', 'Orange'], ['#e2d3ff', 'Lilac'], ['#f4f4f0', 'White'], ['#2b2440', 'Dark']];
    let notes = load('hawkzy-todos-notes', null);
    if (!notes) {   // the list you had becomes notes, once
      notes = todos.filter((t) => !t.done).map((t, i) => ({ id: t.id || uid(), html: esc(t.text), col: PI_COLS[i % 6][0], x: 12 + (i % 3) * 190, y: 12 + Math.floor(i / 3) * 150, w: 175, h: 135, fs: 14, at: t.at || Date.now(), done: false }));
      const fin = todos.filter((t) => t.done);
      if (fin.length) { todoDone = [...fin.map((t) => ({ id: t.id, text: t.text, at: t.at, doneAt: t.doneAt || Date.now() })), ...todoDone].slice(0, 500); save('hawkzy-todos-done', todoDone); }
      save('hawkzy-todos-notes', notes);
    }
    const nSave = () => save('hawkzy-todos-notes', notes);
    const plain = (html) => { const d = document.createElement('div'); d.innerHTML = html; d.querySelectorAll('li, div, p, br').forEach((e) => e.append(' ')); return d.textContent.replace(/\s+/g, ' ').trim(); };
    // only simple formatting is kept: no links, pictures, scripts or styles from a paste
    const KEEP = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'BR', 'DIV', 'P', 'UL', 'OL', 'LI', 'SPAN']);
    function clean(html) {
      const d = document.createElement('div'); d.innerHTML = html;
      const walk = (el) => [...el.childNodes].forEach((n) => {
        if (n.nodeType === 3) return;
        if (n.nodeType !== 1 || !KEEP.has(n.tagName)) { if (n.nodeType === 1 && !/^(SCRIPT|STYLE|IFRAME|OBJECT|IMG|SVG)$/.test(n.tagName)) { walk(n); n.replaceWith(...n.childNodes); } else n.remove(); return; }
        [...n.attributes].forEach((a) => n.removeAttribute(a.name)); walk(n);
      });
      walk(d); return d.innerHTML.slice(0, 20000);
    }
    const dark = (c) => c === '#2b2440';
    let focusId = '';
    function noteHTML(n) {
      return `<div class="pi-note ${n.done ? 'done' : ''} ${dark(n.col) ? 'dark' : ''}" data-id="${n.id}" style="left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px;--pc:${n.col};--fs:${n.fs || 14}px;z-index:${n.z || 1}">
        <div class="pi-top" title="Drag to move"><button class="pi-done" title="${n.done ? 'Not done' : 'Done'}">${n.done ? '✓' : '○'}</button><span class="pi-date">${new Date(n.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span><button class="pi-del" title="Delete this note">×</button></div>
        <div class="pi-text" contenteditable="true" spellcheck="true" data-ph="Write here…">${n.html}</div></div>`;
    }
    function renderTodos() {
      R.querySelector('.todo-hist').classList.toggle('on', tdHist);
      R.querySelector('.todo-clear').textContent = tdHist ? 'Clear history' : 'Clear done';
      R.querySelector('.pi-new').hidden = tdHist;
      board.hidden = tdHist; tdList.hidden = !tdHist; if (tdHist) bar.hidden = true;
      if (tdHist) {
        const all = [...notes.filter((t) => t.done).map((t) => ({ id: t.id, text: plain(t.html), at: t.at, doneAt: t.doneAt, open: true })), ...todoDone].sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
        tdList.innerHTML = all.length ? all.map((t) => `<li data-hid="${t.id}" class="done"><span class="badge">${t.doneAt ? day(t.doneAt) : 'Done'}</span>
            <span class="txt">${esc(t.text)}${t.at ? `<small>added ${day(t.at)}</small>` : ''}</span>${t.open ? '' : '<button class="chip td-back" title="Put it back on the board">Again</button>'}</li>`).join('')
          : '<li class="empty">Nothing finished yet — notes you tick as done show up here with their date</li>';
        R.querySelector('.todo-count').textContent = `${all.length} done`;
        return;
      }
      board.innerHTML = notes.map(noteHTML).join('') || '<div class="pi-empty">Nothing to do — enjoy.<small>Press “+ Note” to put a note on the board.</small></div>';
      const left = notes.filter((t) => !t.done).length;
      R.querySelector('.todo-count').textContent = `${left} left`;
      if (focusId) { const t = board.querySelector(`.pi-note[data-id="${focusId}"] .pi-text`); if (t) { t.focus(); const r = document.createRange(); r.selectNodeContents(t); r.collapse(false); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); } focusId = ''; }
    }
    const noteOf = (el) => { const e = el && el.closest('.pi-note'); return e ? notes.find((x) => x.id === e.dataset.id) : null; };
    const topZ = () => Math.max(1, ...notes.map((n) => n.z || 1)) + 1;
    function addNote(html = '') {
      const bw = board.clientWidth || 400, k = notes.length;
      const n = { id: uid(), html, col: PI_COLS[k % 6][0], x: Math.max(6, Math.min(bw - 186, 12 + (k % 4) * 26)) + board.scrollLeft, y: 12 + (k % 4) * 22 + board.scrollTop, w: 180, h: 140, fs: 14, at: Date.now(), done: false, z: topZ() };
      notes.push(n); nSave(); focusId = n.id; renderTodos();
    }
    R.querySelector('.pi-new').onclick = () => addNote();
    board.addEventListener('dblclick', (e) => { if (e.target === board) addNote(); });
    // typing: saved as you write (cleaned), the toolbar follows the note you write in
    let tSave = 0, curNote = null;
    board.addEventListener('input', (e) => { const n = noteOf(e.target); if (!n) return; clearTimeout(tSave); tSave = setTimeout(() => { n.html = clean(e.target.closest('.pi-text').innerHTML); nSave(); }, 350); });
    board.addEventListener('focusin', (e) => { if (!e.target.classList.contains('pi-text')) return; curNote = e.target.closest('.pi-note'); bar.hidden = false; paintCols(); });
    board.addEventListener('focusout', (e) => { const n = noteOf(e.target); if (n && e.target.classList.contains('pi-text')) { n.html = clean(e.target.innerHTML); nSave(); } setTimeout(() => { if (!R.contains(document.activeElement) || (!bar.contains(document.activeElement) && !board.contains(document.activeElement))) { if (!bar.matches(':hover')) bar.hidden = true; } }, 150); });
    board.addEventListener('paste', (e) => { if (!e.target.closest('.pi-text')) return; e.preventDefault(); const t = e.clipboardData.getData('text/plain'); document.execCommand('insertText', false, t); });
    function paintCols() { const n = noteOf(curNote); R.querySelector('.pi-cols').innerHTML = PI_COLS.map(([c, nm]) => `<button class="pi-col ${n && n.col === c ? 'on' : ''}" data-col="${c}" style="--c:${c}" title="${nm}"></button>`).join(''); }
    bar.addEventListener('mousedown', (e) => e.preventDefault());   // keep the text selected while you press a button
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('button'); const n = noteOf(curNote); if (!b || !n) return;
      const el = curNote;
      if (b.dataset.col) { n.col = b.dataset.col; el.style.setProperty('--pc', n.col); el.classList.toggle('dark', dark(n.col)); nSave(); paintCols(); return; }
      const x = b.dataset.x;
      if (x === 'bigger' || x === 'smaller') { n.fs = Math.max(10, Math.min(40, (n.fs || 14) + (x === 'bigger' ? 2 : -2))); el.style.setProperty('--fs', n.fs + 'px'); nSave(); return; }
      el.querySelector('.pi-text').focus(); document.execCommand(x, false, null);
      n.html = clean(el.querySelector('.pi-text').innerHTML); nSave();
    });
    board.addEventListener('click', (e) => {
      const n = noteOf(e.target); if (!n) return;
      if (e.target.closest('.pi-done')) { n.done = !n.done; n.doneAt = n.done ? Date.now() : undefined; nSave(); renderTodos(); }
      else if (e.target.closest('.pi-del')) {
        const b = e.target.closest('.pi-del');
        if (plain(n.html) && !b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Sure?'; setTimeout(() => { b.classList.remove('armed'); b.textContent = '×'; }, 2500); return; }
        if (n.done) archive([{ id: n.id, text: plain(n.html), at: n.at, doneAt: n.doneAt }]);
        notes = notes.filter((x) => x !== n); nSave(); renderTodos();
      }
    });
    // move: drag the top strip; a note comes to the front when you touch it
    board.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.pi-note'); if (!el) return; const n = noteOf(el);
      if ((n.z || 1) < topZ() - 1) { n.z = topZ(); el.style.zIndex = n.z; nSave(); }
      if (!e.target.closest('.pi-top') || e.target.closest('button') || e.button !== 0) return;
      e.preventDefault();
      const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
      const s0 = { x: e.clientX, y: e.clientY, nx: n.x, ny: n.y };
      el.classList.add('moving'); el.setPointerCapture(e.pointerId);
      const mv = (ev) => { n.x = Math.max(0, Math.round(s0.nx + (ev.clientX - s0.x) / z)); n.y = Math.max(0, Math.round(s0.ny + (ev.clientY - s0.y) / z)); el.style.left = n.x + 'px'; el.style.top = n.y + 'px'; };
      const up = () => { el.classList.remove('moving'); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); nSave(); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
    // resize: the corner (CSS resize) — the new size is kept
    const ro = new ResizeObserver((list) => { let ch = false; list.forEach((r) => { const el = r.target, n = noteOf(el); if (!n) return; const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight); if (w > 20 && h > 20 && (w !== n.w || h !== n.h)) { n.w = w; n.h = h; ch = true; } }); if (ch) nSave(); });
    new MutationObserver(() => board.querySelectorAll('.pi-note').forEach((el) => ro.observe(el))).observe(board, { childList: true });
    tdList.addEventListener('click', (e) => {
      const hb = e.target.closest('.td-back');
      if (hb) { const h = todoDone.find((x) => x.id === hb.closest('li').dataset.hid); if (h) { tdHist = false; addNote(esc(h.text)); } }
    });
    // finished notes move to the history when cleared (the newest 500 are kept)
    const archive = (list) => { todoDone = [...list.map((t) => ({ id: t.id, text: t.text, at: t.at, doneAt: t.doneAt || Date.now() })), ...todoDone].slice(0, 500); save('hawkzy-todos-done', todoDone); };
    R.querySelector('.todo-clear').onclick = () => {
      if (tdHist) { if (!todoDone.length) return; const b = R.querySelector('.todo-clear'); if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Click again to clear'; setTimeout(() => { b.classList.remove('armed'); renderTodos(); }, 3000); return; } todoDone = []; save('hawkzy-todos-done', todoDone); return renderTodos(); }
      archive(notes.filter((t) => t.done).map((t) => ({ id: t.id, text: plain(t.html), at: t.at, doneAt: t.doneAt }))); notes = notes.filter((t) => !t.done); nSave(); renderTodos();
    };
    R.querySelector('.todo-hist').onclick = () => { tdHist = !tdHist; renderTodos(); };

    renderCal(); renderEvents(); renderTodos();
  }

  // ---------- resizable bars ----------
  function initSplit(panes, def = 48) {
    if (!panes) return;
    const key = 'hawkzy-split-' + panes.dataset.split;
    const top = panes.children[0], bar = panes.children[1];
    const apply = (pct) => { top.style.flex = pct ? `0 0 ${pct}%` : ''; };
    apply(load(key, def));      // def 0: as high as what is in it, until you drag
    bar.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const box = panes.getBoundingClientRect();
      document.body.style.cursor = 'ns-resize';
      bar.classList.add('drag');
      const move = (ev) => {
        const pct = Math.max(18, Math.min(82, ((ev.clientY - box.top) / box.height) * 100));
        apply(pct); save(key, pct);
      };
      const up = () => {
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', up);
        document.body.style.cursor = ''; bar.classList.remove('drag');
      };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });
    bar.addEventListener('dblclick', () => { const d = def === 0 ? 0 : 50; apply(d); save(key, d); });
  }

  window.MenuOne = { left, right, mount };
  window.HawkzySplit = initSplit;
})();
