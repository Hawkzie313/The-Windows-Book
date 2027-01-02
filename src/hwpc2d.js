/* =========================================================
   Hardware chapter — My PC, drawn flat (in the same style as My rig).
   The PC seen through its side panel (mirrored: the front on the right, the back on the left), to scale (1 unit = 1 mm): the case from its real size, the motherboard,
   processor and cooler (air tower or water cooler with its radiator), memory sticks in their slots,
   the graphics card at its real length, drives, the power supply under its cover, the case fans and the way the air goes.
   Point at a part for its name and specs (the same row lights up in the list on the left, and the other way round).
   Scroll or + / − to zoom, drag to move around when zoomed in, double-click to see all of it again. Nothing turns.
   Nothing here runs on its own: it is drawn when something changes and then left alone (no animation, no timers).
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f1 = (n) => (Math.round(n * 10) / 10).toString();

  // case sizes in mm: [width, height, depth] by kind (when the case has no measures of its own)
  const CASES = [
    [/full tower|super tower/i, [240, 560, 560]], [/htpc/i, [430, 150, 400]], [/mini itx desktop|desktop/i, [220, 300, 380]],
    [/mini itx|itx/i, [190, 350, 340]], [/microatx|matx|micro/i, [210, 420, 410]], [/mid tower|atx/i, [225, 480, 450]]
  ];
  const BOARDS = { 'E-ATX': [305, 330], EATX: [305, 330], ATX: [244, 305], 'Micro ATX': [244, 244], 'Mini ITX': [170, 170], 'Mini-ITX': [170, 170], 'Mini DTX': [170, 203] };
  const boardSize = (ff) => {
    const k = Object.keys(BOARDS).find((x) => String(ff || '').toLowerCase().replace(/[-\s]/g, '') === x.toLowerCase().replace(/[-\s]/g, ''));
    return BOARDS[k || 'ATX'];
  };
  const LIGHT = /white|snow|silver|gray|grey/i;

  function caseSize(c) {
    const d = Array.isArray(c.dim) ? c.dim.map(Number).filter((x) => x > 50).sort((a, b) => b - a) : [];
    if (d.length === 3) {
      // a desktop / HTPC case lies down: its height is the smallest measure
      if (/htpc|desktop/i.test(c.type || '') && !/tower/i.test(c.type || '')) return { w: d[0], h: d[2], d: d[1] };
      return { w: d[2], h: d[0], d: d[1] };
    }
    const hit = CASES.find(([re]) => re.test(c.type || '')) || CASES[CASES.length - 1];
    return { w: hit[1][0], h: hit[1][1], d: hit[1][2] };
  }

  /** the drawing for one PC (the model the Hardware chapter builds from Windows + your picks) */
  function svgFor(m) {
    const c = m.case || {}, cs = caseSize(c);
    const D = Math.max(300, Math.min(700, cs.d)), H = Math.max(140, Math.min(700, cs.h));
    const lying = H < 260;                               // HTPC / desktop: the board lies down — drawn smaller inside
    const out = [], over = [], parts = {};
    const rect = (x, y, w, h, cls, rx) => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(Math.max(0, w))}" height="${f1(Math.max(0, h))}" rx="${rx || 0}" class="${cls}"/>`;
    const part = (id, title, lines, body) => { parts[id] = { title, lines: (lines || []).filter(Boolean) }; return `<g class="pc-part" data-part="${esc(id)}">${body}</g>`; };
    const glass = !/solid|steel|mesh/i.test(c.panel || '') || /glass|window|acrylic/i.test(c.panel || '');
    const light = LIGHT.test(c.color || '');

    /* ---- the case ---- */
    const WALL = 14, FRONT = 22;                         // sheet metal and the front panel
    const shroudH = lying ? 0 : Math.min(120, Math.max(90, H * 0.2));
    const shY = H - WALL - shroudH;                      // top of the power supply cover
    const caseBody = [
      rect(0, 0, D, H, 'pc-shell' + (light ? ' light' : ''), 10),
      rect(WALL, WALL, D - WALL * 2, H - WALL * 2, 'pc-inside', 5),
      rect(0, 0, FRONT, H, 'pc-front' + (light ? ' light' : ''), 10),
      // feet
      rect(18, H, 44, 6, 'pc-foot', 2), rect(D - 62, H, 44, 6, 'pc-foot', 2),
      // a light strip on the front edge and the power button on top
      rect(FRONT - 4, 40, 1.6, H - 80, 'pc-glow'),
      `<circle cx="${FRONT + 22}" cy="${WALL / 2}" r="3.2" class="pc-btn"/>`
    ];
    out.push(part('case', c.name || 'Your case', [c.type, c.panel ? `Side panel: ${c.panel}` : '', Array.isArray(c.dim) ? `${c.dim.join(' × ')} mm` : '', c.volume ? `${Math.round(c.volume)} litres` : '', c.color ? `Colour: ${c.color}` : '', c.note], caseBody.join('')));

    /* ---- the motherboard ---- */
    const b = m.board || {};
    let [bw, bh] = boardSize(b.ff);
    const scale = lying ? Math.min(1, (H - WALL * 2 - 8) / bh) : 1;
    bw *= scale; bh *= scale;
    const bx1 = D - WALL - 16, bx0 = bx1 - bw, by0 = WALL + (lying ? 4 : 22), by1 = by0 + bh;
    const sx = bx1 - bw * 0.45, sy = by0 + bh * 0.25;    // the processor socket
    const board = [
      rect(bx0, by0, bw, bh, 'pc-board', 4),
      // the screw holes
      ...[[10, 10], [bw - 10, 10], [10, bh - 10], [bw - 10, bh - 10], [bw * 0.55, bh * 0.5]].map(([x, y]) => `<circle cx="${f1(bx0 + x)}" cy="${f1(by0 + y)}" r="2.2" class="pc-screw"/>`),
      // traces (just a little texture)
      `<path class="pc-trace" d="M${f1(bx0 + 14)},${f1(by1 - 30)} h${f1(bw * 0.3)} l12,-12 h${f1(bw * 0.2)} M${f1(bx0 + 14)},${f1(by1 - 22)} h${f1(bw * 0.35)} l8,-8 h${f1(bw * 0.25)} M${f1(bx0 + 20)},${f1(by0 + bh * 0.55)} v${f1(bh * 0.18)} l10,10 h40"/>`,
      // the back connectors' cover and the power-delivery heatsinks around the socket
      rect(bx1 - 44 * scale, by0 + 6, 38 * scale, bh * 0.36, 'pc-heat', 4),
      `<g transform="rotate(-90 ${f1(bx1 - 25 * scale)} ${f1(by0 + 6 + bh * 0.18)})"><text x="${f1(bx1 - 25 * scale)}" y="${f1(by0 + 6 + bh * 0.18)}" class="pc-t3">${esc((b.name || '').split(/\s+/).slice(0, 2).join(' ').toUpperCase())}</text></g>`,
      rect(sx - 52 * scale, by0 + 6, 96 * scale, 16 * scale, 'pc-heat', 3),
      // the chipset heatsink, bottom front
      rect(bx0 + bw * 0.08, by1 - bh * 0.3, bw * 0.3, bh * 0.22, 'pc-heat', 5),
      `<path class="pc-fin" d="${Array.from({ length: 6 }, (_, i) => `M${f1(bx0 + bw * 0.1)},${f1(by1 - bh * 0.27 + i * bh * 0.035)} h${f1(bw * 0.26)}`).join(' ')}"/>`,
      // the 24-pin and the processor power plug
      rect(bx0 + 3, by0 + bh * 0.22, 9, 52 * scale, 'pc-plug', 1.5),
      rect(bx0 + 18, by0 + 4, 26 * scale, 8, 'pc-plug', 1.5),
      // the expansion slots
      ...Array.from({ length: lying ? 2 : (bh > 260 ? 4 : bh > 200 ? 3 : 1) }, (_, i) => rect(bx0 + bw * 0.12, by0 + bh * 0.5 + i * 22 * scale, bw * 0.78, 4, i === 0 ? 'pc-slot main' : 'pc-slot', 1))
    ];
    out.push(part('board', b.name || 'Motherboard', [b.ff, b.socket ? `Socket ${b.socket}` : '', b.info], board.join('')));
    // the slot covers at the back of the case
    out.push(...Array.from({ length: lying ? 2 : 7 }, (_, i) => rect(D - WALL - 4, by0 + bh * 0.47 + i * 20, 6, 15, 'pc-cover', 1)));

    /* ---- memory: the sticks stand in front of the processor ---- */
    const ram = m.ram || {}, slots = ram.slots || 4, count = Math.min(slots, ram.count || 2);
    const fill = slots === 2 ? [0, 1] : count >= 4 ? [0, 1, 2, 3] : count === 1 ? [1] : [1, 3];       // two sticks go in slots 2 and 4
    const rx0 = sx - 80 * scale, rLen = Math.min(133 * scale, bh * 0.44), ry0 = sy - rLen / 2 + 6;
    const ramG = [];
    for (let i = 0; i < slots; i++) {
      const x = rx0 - i * 10 * scale;
      ramG.push(rect(x - 1.5, ry0 - 4, 5, rLen + 8, 'pc-dimm', 1));
      if (fill.includes(i)) ramG.push(rect(x - 3, ry0, 8, rLen, 'pc-ram', 1.5), rect(x - 3, ry0, 8, 5, 'pc-glow'));
    }
    out.push(part('ram', ram.name || 'Memory (RAM)', ram.lines, ramG.join('')));

    /* ---- the processor and its cooler ---- */
    const cpu = m.cpu || {}, co = m.cooler || {};
    out.push(part('cpu', cpu.name || 'Processor (CPU)', cpu.lines, rect(sx - 24 * scale, sy - 24 * scale, 48 * scale, 48 * scale, 'pc-cpu', 3)
      + `<text x="${f1(sx)}" y="${f1(sy + 2)}" class="pc-t3">${esc((cpu.name || 'CPU').replace(/\(R\)|\(TM\)|Processor|CPU|@.*$/gi, '').trim().split(/\s+/).slice(-1)[0] || 'CPU')}</text>`));
    const coolG = [];
    if (co.aio) {
      // the pump on the processor, the tubes, the radiator with its fans at the top (or the front when it is long)
      const rad = +co.size || 240, onTop = rad <= D - FRONT - 120 && !lying;
      coolG.push(`<circle cx="${f1(sx)}" cy="${f1(sy)}" r="${f1(34 * scale)}" class="pc-pump"/><circle cx="${f1(sx)}" cy="${f1(sy)}" r="${f1(24 * scale)}" class="pc-pumpring"/><circle cx="${f1(sx)}" cy="${f1(sy)}" r="${f1(6 * scale)}" class="pc-glowc"/>`);
      if (onTop) {
        const x0 = FRONT + 20, y0 = WALL + 2;
        coolG.push(rect(x0, y0, rad + 16, 27, 'pc-rad', 3), `<path class="pc-fin" d="${Array.from({ length: Math.round(rad / 8) }, (_, i) => `M${f1(x0 + 10 + i * 8)},${y0 + 4} v19`).join(' ')}"/>`);
        coolG.push(`<path class="pc-tube" d="M${f1(sx - 12)},${f1(sy - 30 * scale)} C${f1(sx - 30)},${f1(y0 + 70)} ${f1(x0 + rad * 0.6)},${f1(y0 + 60)} ${f1(x0 + rad * 0.55)},${f1(y0 + 27)}"/>`,
          `<path class="pc-tube" d="M${f1(sx + 12)},${f1(sy - 30 * scale)} C${f1(sx + 4)},${f1(y0 + 80)} ${f1(x0 + rad * 0.8)},${f1(y0 + 70)} ${f1(x0 + rad * 0.75)},${f1(y0 + 27)}"/>`);
      } else {
        const x0 = FRONT + 2, y0 = WALL + 30;
        coolG.push(rect(x0, y0, 27, Math.min(rad + 16, H - y0 - shroudH - 30), 'pc-rad', 3));
        coolG.push(`<path class="pc-tube" d="M${f1(sx - 30 * scale)},${f1(sy - 10)} C${f1(sx - 120)},${f1(sy - 20)} ${f1(x0 + 80)},${f1(y0 + 40)} ${f1(x0 + 27)},${f1(y0 + 40)}"/>`,
          `<path class="pc-tube" d="M${f1(sx - 30 * scale)},${f1(sy + 10)} C${f1(sx - 120)},${f1(sy + 30)} ${f1(x0 + 80)},${f1(y0 + 90)} ${f1(x0 + 27)},${f1(y0 + 90)}"/>`);
      }
    } else {
      // an air tower: the fin stack with heat pipes on top, and its fan on the front side
      const fw = 52 * scale, fh = Math.min(126 * scale, bh * 0.42), fx = sx - fw / 2, fy = sy - fh / 2;
      coolG.push(rect(fx, fy, fw, fh, 'pc-tower', 3));
      coolG.push(`<path class="pc-fin" d="${Array.from({ length: Math.round(fh / 5) - 1 }, (_, i) => `M${f1(fx + 3)},${f1(fy + 5 + i * 5)} h${f1(fw - 6)}`).join(' ')}"/>`);
      coolG.push(...[0.25, 0.5, 0.75].map((k) => `<circle cx="${f1(fx + fw * k)}" cy="${f1(fy - 3)}" r="3" class="pc-pipe"/>`));
      coolG.push(rect(fx - 26 * scale, fy + 4, 24 * scale, fh - 8, 'pc-fan', 4), `<line x1="${f1(fx - 14 * scale)}" x2="${f1(fx - 14 * scale)}" y1="${f1(fy + 10)}" y2="${f1(fy + fh - 10)}" class="pc-hub"/>`);
    }
    out.push(part('cooler', co.name || 'CPU cooler', co.lines || ['The model is not reported to Windows'], coolG.join('')));

    /* ---- the graphics card, at its real length from the back of the case ---- */
    const g = m.gpu;
    if (g) {
      const len = Math.min(D - FRONT - WALL - 30, +g.length || 300), gy = by0 + bh * 0.5 - 8 * scale, gh = 58, gx1 = D - WALL - 2, gx0 = gx1 - len;
      const short = String(g.name || '').replace(/NVIDIA |AMD |Intel\(R\) |GeForce |Radeon /gi, '').trim();
      over.push(part('gpu', g.name || 'Graphics card', g.lines, [
        rect(gx0, gy, len, gh, 'pc-gpu', 6),
        rect(gx0, gy, len, 5, 'pc-backplate', 3),
        rect(gx0 + 10, gy + gh - 8, len - 50, 2, 'pc-glow'),
        `<path class="pc-fin" d="${Array.from({ length: Math.round((len - 70) / 9) }, (_, i) => `M${f1(gx0 + 14 + i * 9)},${f1(gy + 12)} v${gh - 26}`).join(' ')}"/>`,
        rect(gx0 + len * 0.3, gy + 14, len * 0.42, gh - 28, 'pc-gpuname', 3),
        `<text x="${f1(gx0 + len * 0.51)}" y="${f1(gy + gh / 2 + 3)}" class="pc-t1">${esc(short || 'GRAPHICS')}</text>`,
        // its power plug and cable from under the cover
        rect(gx0 + len * 0.62, gy - 6, 20, 7, 'pc-plug', 1.5),
        lying ? '' : `<path class="pc-cable" d="M${f1(gx0 + len * 0.62 + 10)},${f1(gy - 6)} C${f1(gx0 + len * 0.62 + 10)},${f1(gy - 40)} ${f1(gx0 + len * 0.95)},${f1(gy - 30)} ${f1(gx0 + len * 0.98)},${f1(gy - 2)}"/>`
      ].join('')));
    } else {
      over.push(`<text x="${f1(bx0 + bw / 2)}" y="${f1(by0 + bh * 0.62)}" class="pc-t3">Built-in graphics — no graphics card</text>`);
    }

    /* ---- drives: M.2 on the board, others in the bays at the front of the cover ---- */
    const drives = m.drives || [];
    let nv = 0, bay = 0, plate = 0;
    drives.forEach((d, i) => {
      const id = 'drive-' + i;
      if (d.kind === 'nvme' && nv < 3) {
        const y = by0 + bh * (0.62 + nv * 0.1) + (g ? 26 : 0), x = bx0 + bw * 0.42;
        if (y + 14 < by1) { over.push(part(id, d.name || 'Drive', d.lines, rect(x, y, 80 * scale, 22 * scale * 0.7, 'pc-m2', 2) + rect(x + 4, y + 3, 30 * scale, 3, 'pc-glow'))); nv++; return; }
      }
      if (d.kind === 'hdd' && !lying) {
        const x = FRONT + 32, y = shY + 12 + bay * 32;
        if (y + 26 < H - WALL) { over.push(part(id, d.name || 'Drive', d.lines, rect(x, y, 147, 26, 'pc-hdd', 3) + `<circle cx="${f1(x + 30)}" cy="${f1(y + 13)}" r="8" class="pc-cone"/>`)); bay++; return; }
      }
      // a 2.5" SSD on the cover (or behind the board, shown at the front edge)
      const x = lying ? FRONT + 12 : FRONT + 40 + plate * 108, y = lying ? H - WALL - 14 - plate * 10 : shY - 9;
      over.push(part(id, d.name || 'Drive', d.lines, rect(x, y, 100, 7, 'pc-ssd', 1.5))); plate++;
    });

    /* ---- the power supply under its cover ---- */
    const p = m.psu || {};
    if (!lying) {
      out.push(rect(FRONT + 26, shY, D - WALL - FRONT - 26, shroudH, 'pc-shroud', 4), rect(FRONT + 34, shY + 1, D - WALL - FRONT - 120, 1.4, 'pc-glow pc-strip'), `<path class="pc-vent" d="${Array.from({ length: 9 }, (_, i) => `M${f1(D * 0.42 + i * 9)},${f1(shY + 6)} v14`).join(' ')}"/>`);
      const pw = 150, ph = 86, px = D - WALL - pw - 4, py = H - WALL - ph - 4;
      over.push(part('psu', p.name || 'Power supply (PSU)', p.lines || ['The model is not reported to Windows'], [
        rect(px, py, pw, ph, 'pc-psu', 4),
        `<circle cx="${f1(px + pw / 2)}" cy="${f1(py + ph / 2)}" r="${f1(ph * 0.36)}" class="pc-grill"/>`,
        `<path class="pc-fin" d="${Array.from({ length: 5 }, (_, i) => `M${f1(px + pw / 2 - ph * 0.3)},${f1(py + ph / 2 - 12 + i * 6)} h${f1(ph * 0.6)}`).join(' ')}"/>`,
        `<text x="${f1(px + pw / 2)}" y="${f1(py + 12)}" class="pc-t3">${esc(p.w ? p.w + ' W' : 'PSU')}</text>`,
        // the cables come from behind the board through rubber grommets: the 24-pin, and the processor plug at the top
        rect(bx0 - 18, by0 + bh * 0.22 - 6, 10, 26 * scale * 2 + 12, 'pc-grommet', 4),
        `<path class="pc-cable fat" d="M${f1(bx0 - 13)},${f1(by0 + bh * 0.22 + 26 * scale)} h12"/>`,
        rect(bx0 + 10, WALL + 1, 44 * scale, 7, 'pc-grommet', 3),
        `<path class="pc-cable" d="M${f1(bx0 + 31 * scale)},${WALL + 5} v${f1(by0 - WALL - 1)}"/>`
      ].join('')));
    } else if (p.name) {
      over.push(part('psu', p.name, p.lines, rect(FRONT + 6, WALL + 6, 100, 60, 'pc-psu', 4)));
    }

    /* ---- case fans (seen from the side, as rings) and the way the air goes ---- */
    const fans = m.fans || {}, fan = (k, def) => ({ size: (fans[k] && fans[k].size) || 120, q: fans[k] && fans[k].q != null ? fans[k].q : def, name: fans[k] && fans[k].name });
    const fr = fan('front', 3), tp = fan('top', 0), re = fan('rear', 1);
    const fanG = [], air = [];
    // the way the air goes: cool air in at the front (violet), warm air out at the back and top (gold)
    const arrow = (x1, y1, x2, y2, k) => {
      const a = Math.atan2(y2 - y1, x2 - x1), h = 6, s = 0.5;
      const p1 = `${f1(x2 - h * Math.cos(a - s))},${f1(y2 - h * Math.sin(a - s))}`, p2 = `${f1(x2 - h * Math.cos(a + s))},${f1(y2 - h * Math.sin(a + s))}`;
      return `<path class="pc-air ${k}" d="M${f1(x1)},${f1(y1)} L${f1(x2)},${f1(y2)}"/><path class="pc-airh ${k}" d="M${p1} L${f1(x2)},${f1(y2)} L${p2}"/>`;
    };
    const ringV = (x, y, s) => `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="9" ry="${f1(s / 2 - 3)}" class="pc-ring"/><ellipse cx="${f1(x)}" cy="${f1(y)}" rx="3.5" ry="${f1(s / 7)}" class="pc-hubr"/>`;
    const ringH = (x, y, s) => `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(s / 2 - 3)}" ry="9" class="pc-ring"/><ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(s / 7)}" ry="3.5" class="pc-hubr"/>`;
    const room = H - WALL * 2 - 10;     // the front fans sit in front of the power supply cover
    for (let i = 0, n = Math.min(fr.q, Math.floor(room / fr.size)); i < n; i++) {
      const y = WALL + 8 + fr.size / 2 + i * (fr.size + 2);
      fanG.push(ringV(FRONT + 12, y, fr.size));
      air.push(arrow(-40, y, -6, y, 'in'));
    }
    for (let i = 0, n = Math.min(tp.q, Math.floor((D - FRONT - 90) / tp.size)); i < n; i++) {
      const x = FRONT + 30 + tp.size / 2 + i * (tp.size + 2);
      fanG.push(ringH(x, WALL + 10 + (co.aio ? 27 : 0), tp.size));
      air.push(arrow(x, -2, x, -24, 'out'));
    }
    if (re.q && !lying) {
      const y = WALL + 8 + Math.min(re.size, 140) / 2;
      fanG.push(ringV(D - WALL - 10, y, Math.min(re.size, 140)));
      air.push(arrow(D + 6, y, D + 40, y, 'out'));
    }
    const fanLines = [fr.q ? `Front: ${fr.q} × ${fr.size} mm${fr.name ? ' · ' + fr.name : ''}` : '', tp.q ? `Top: ${tp.q} × ${tp.size} mm${tp.name ? ' · ' + tp.name : ''}` : '', re.q ? `Rear: ${re.q} × ${re.size} mm${re.name ? ' · ' + re.name : ''}` : '', 'Choose them on the left — Windows does not report case fans'];
    if (fanG.length) over.push(part('fans', 'Case fans', fanLines, fanG.join('')));

    // the side panel: a soft reflection on the glass
    const glassG = glass ? `<path class="pc-glass" d="M${f1(D * 0.18)},${WALL} l${f1(-D * 0.14)},${f1(H * 0.35)} h${f1(D * 0.05)} l${f1(D * 0.14)},${f1(-H * 0.35)} Z M${f1(D * 0.3)},${WALL} l${f1(-D * 0.08)},${f1(H * 0.2)} h${f1(D * 0.02)} l${f1(D * 0.08)},${f1(-H * 0.2)} Z"/>` : '';
    // measures under it, like My rig
    const dims = `<line x1="0" x2="${D}" y1="${H + 22}" y2="${H + 22}" class="dk-dim"/><line x1="0" x2="0" y1="${H + 17}" y2="${H + 27}" class="dk-dim"/><line x1="${D}" x2="${D}" y1="${H + 17}" y2="${H + 27}" class="dk-dim"/>
      <text x="${D / 2}" y="${H + 38}" class="pc-t4">${esc((c.type || 'case').toLowerCase())} · ${Math.round(cs.d)} mm deep · ${Math.round(cs.h)} mm high${glass ? ' · glass side' : ''}</text>
      <text x="6" y="-8" class="pc-t5" text-anchor="start">← back</text><text x="${D - 6}" y="-8" class="pc-t5" text-anchor="end">front →</text>`;
    const vb = [-46, -26, D + 92, H + 74];
    const svg = `<svg class="dk pc2d" viewBox="${vb.join(' ')}" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="pcGpu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1a3e"/><stop offset="1" stop-color="#120d1a"/></linearGradient>
        <linearGradient id="pcBoard" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c1426"/><stop offset="1" stop-color="#0f0b16"/></linearGradient>
        <linearGradient id="pcGlass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".07"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <radialGradient id="pcInside" cx=".6" cy=".35" r=".8"><stop offset="0" stop-color="#9a5cf0" stop-opacity=".2"/><stop offset="1" stop-color="#0a080e" stop-opacity="0"/></radialGradient>
      </defs>
      <g class="pc-flip" transform="translate(${D} 0) scale(-1 1)">${air.join('')}${out.join('')}${over.join('')}${glassG}</g>${dims}</svg>`;
    return { svg, parts, vb };
  }

  /** a view in `host`: set(model) draws it, highlight(id) lights a part, dispose() cleans up */
  function create(host) {
    host.classList.add('pc2d-host');
    host.innerHTML = `<div class="pc2d-wrap"></div><div class="pc2d-zoom"><button class="chip pc-zin" title="Zoom in">+</button><button class="chip pc-zout" title="Zoom out">−</button><button class="chip pc-zfit" title="See all of it (double-click)">Fit</button></div><div class="hw-tip" hidden></div>`;
    const into = host.querySelector('.pc-zin'), out = host.querySelector('.pc-zout'), all = host.querySelector('.pc-zfit'), wrap = host.querySelector('.pc2d-wrap'), tip = host.querySelector('.hw-tip');
    let parts = {}, base = null, z = 1, cx = 0, cy = 0, svg = null, lit = null, drag = null;
    const apply = () => {
      if (!svg || !base) return;
      const [x, y, w, h] = base, W = w / z, Hh = h / z;
      cx = Math.max(x + W / 2, Math.min(x + w - W / 2, cx)); cy = Math.max(y + Hh / 2, Math.min(y + h - Hh / 2, cy));
      svg.setAttribute('viewBox', `${f1(cx - W / 2)} ${f1(cy - Hh / 2)} ${f1(W)} ${f1(Hh)}`);
      host.classList.toggle('zoomed', z > 1.01);
      out.disabled = all.disabled = z <= 1.01; into.disabled = z >= 5.99;
    };
    const fit = () => { if (!base) return; z = 1; cx = base[0] + base[2] / 2; cy = base[1] + base[3] / 2; apply(); };
    // a point on screen → a point in the drawing
    const toSvg = (ex, ey) => { const p = svg.createSVGPoint(); p.x = ex; p.y = ey; const m = svg.getScreenCTM(); return m ? p.matrixTransform(m.inverse()) : { x: cx, y: cy }; };
    const zoomAt = (k, ex, ey) => {
      const nz = Math.max(1, Math.min(6, z * k)); if (nz === z) return;
      const a = ex == null ? { x: cx, y: cy } : toSvg(ex, ey);
      cx = a.x + (cx - a.x) * z / nz; cy = a.y + (cy - a.y) * z / nz; z = nz; apply();
    };
    const light = (id) => {
      if (lit === id) return; lit = id;
      wrap.querySelectorAll('.pc-part').forEach((g) => g.classList.toggle('on', g.dataset.part === id));
    };
    const off = new AbortController();                   // the next drawing in the same place starts clean
    host.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY); }, { passive: false, signal: off.signal });
    wrap.addEventListener('dblclick', fit);              // the drawing only: pressing + twice is not a double-click on it
    host.addEventListener('click', (e) => {
      if (e.target.closest('.pc-zin')) zoomAt(1.4); else if (e.target.closest('.pc-zout')) zoomAt(1 / 1.4); else if (e.target.closest('.pc-zfit')) fit();
    }, { signal: off.signal });
    wrap.addEventListener('pointerdown', (e) => { if (z <= 1.01 || e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, cx, cy }; wrap.setPointerCapture(e.pointerId); host.classList.add('dragging'); tip.hidden = true; });
    wrap.addEventListener('pointerup', () => { drag = null; host.classList.remove('dragging'); });
    wrap.addEventListener('pointermove', (e) => {
      if (drag) {
        const r = svg.getBoundingClientRect(), [, , w, h] = base, k = Math.max((w / z) / r.width, (h / z) / r.height);
        cx = drag.cx - (e.clientX - drag.x) * k; cy = drag.cy - (e.clientY - drag.y) * k; apply(); return;
      }
      const g = e.target.closest && e.target.closest('.pc-part'), id = g ? g.dataset.part : null;
      if (id !== lit) { light(id); host.dispatchEvent(new CustomEvent('hw-hover', { detail: id })); }
      const p = id && parts[id];
      if (!p) { tip.hidden = true; return; }
      tip.innerHTML = `<b>${esc(p.title)}</b>${p.lines.map((l) => `<span>${esc(l)}</span>`).join('')}`;
      tip.hidden = false;
      const r = host.getBoundingClientRect();
      const tx = Math.min(e.clientX - r.left + 14, r.width - tip.offsetWidth - 6), ty = Math.min(e.clientY - r.top + 14, r.height - tip.offsetHeight - 6);
      tip.style.left = Math.max(4, tx) + 'px'; tip.style.top = Math.max(4, ty) + 'px';
    });
    wrap.addEventListener('pointerleave', () => { if (drag) return; light(null); tip.hidden = true; host.dispatchEvent(new CustomEvent('hw-hover', { detail: null })); });
    let lastKey = '';
    return {
      set(model) {
        const key = JSON.stringify(model);
        if (key === lastKey && svg) return {};
        const first = !base; lastKey = key;
        const r = svgFor(model); parts = r.parts;
        const same = base && base.join() === r.vb.join();
        base = r.vb; wrap.innerHTML = r.svg; svg = wrap.querySelector('svg');
        if (first || !same) fit(); else apply();
        const was = lit; lit = undefined; light(was);
        return {};
      },
      highlight(id) { light(id); },
      reset: fit,
      dispose() { off.abort(); host.innerHTML = ''; host.classList.remove('pc2d-host', 'zoomed', 'dragging'); }
    };
  }

  window.HwPc2d = { create, svgFor };
})();
