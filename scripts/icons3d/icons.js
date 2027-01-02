// THE WINDOWS BOOK: the 3D icons, part 2: the models. Each one is built from real materials and photographed once (studio.js).
import { T, cv, tex, P, MT, FL, GL, EM, part, put, B, Y, Z, S, O, U, turned, cone, X, gear, pic, wash, rr, line, glow, p2, shoot, film } from '/studio.js';

/* ---------- how they move: t runs from 0 (the photograph) to 1 (the same again), and every model below uses it ---------- */
let t = 0;
const TAU = Math.PI * 2, cl = (x) => Math.max(0, Math.min(1, x)), sub = (a, b) => cl((t - a) / (b - a)), io = (x) => (x < .5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x));
const pu = (a = 0, b = 1) => Math.sin(Math.PI * sub(a, b)) ** 2;                          // out and back
const sw = (n, k = 2.2) => Math.sin(TAU * n * t) * Math.exp(-k * t) * (1 - t ** 4);        // swings that die out
const redo = (a = .12, b = .8) => (t === 0 ? 1 : t < a ? 1 - t / a : io(sub(a, b)));       // gone in a moment, then made again
const wave = (i, n, w = .34) => pu(i / n * (1 - w), i / n * (1 - w) + w);                  // one after another
const piv = (x, y, z, f) => { const g = part(() => { part(f).position.set(-x, -y, -z); }); g.position.set(x, y, z); return g; };   // a part that turns around a point
const at = (f, x = 0, y = 0, z = 0) => { const g = part(f); g.position.set(x, y, z); return g; };

// one blade of a fan: wide, swept back against the turn and tilted, as on a real card
const FAN = 9, blade = () => {
  const s = new T.Shape(), at2 = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  s.moveTo(...at2(.5, -.62)); s.quadraticCurveTo(...at2(1.25, -.6), ...at2(1.84, -.2)); s.quadraticCurveTo(...at2(1.93, .06), ...at2(1.84, .36)); s.quadraticCurveTo(...at2(1.1, .1), ...at2(.5, .1)); s.closePath();
  const o = X(s, .05, .02, bladeM); o.rotation.x = -.3; return o;
};
const steel = MT('#c3ccd6'), chrome = MT('#eef2f6', { roughness: .14 }), dark = P('#262c35', { roughness: .45, clearcoat: .35 }), black = P('#12161c', { roughness: .28 }), gun = MT('#4a5460', { roughness: .34 }),
  gold = MT('#ffc64a', { roughness: .2 }), brass = MT('#e0a63e', { roughness: .28 }), white = P('#f3f6fa'), paper = FL('#f7f8fa'), wood = FL('#a5692f', { roughness: .55, clearcoat: .4 }), rubber = P('#1a1e24', { roughness: .8, clearcoat: 0 });
const bladeM = MT('#8d9bab', { roughness: .36 }), red = P('#e2332f'), blue = P('#1f74e8'), green = P('#27ab4a'), purple = P('#8246e0'), teal = P('#12a992'), orange = P('#ff8420'), pink = P('#ec5698'), sky = P('#46b4f2');

/* ---------- parts used more than once ---------- */
function monitor(draw, o = {}) {
  const w = o.w || 9.4, h = o.h || 5.9, y = o.y ?? 1.1, x = o.x || 0;
  B(w, h, .55, .28, black, x, y, 0); B(w - .15, h - .15, .4, .25, gun, x, y, -.22); B(w * .6, h * .55, .5, .25, dark, x, y, -.5);
  pic(w - .55, h - .6, draw, x, y + .04, .285);
  B(1.1, 1.9, .35, .12, steel, x, y - h / 2 - .55, -.35); Y(1.9, 1.75, .28, .1, steel, x, y - h / 2 - 1.5, .1).scale.z = .72; S(.06, EM('#5dffb0', 2), x + w / 2 - .4, y - h / 2 + .13, .29);
}
const blueScreen = (g, w, h) => { wash(g, w, h, '#4fb4ff', '#1b5fd8', '#2a2f9c'); g.globalAlpha = .25; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(70 - i * 12, h * .95, 60 - i * 14, 30 - i * 6, -.35, 0, 7); g.fillStyle = ['#7fe0ff', '#3f8cff', '#9f7bff'][i]; g.fill(); } g.globalAlpha = 1; };
function land(g, w, h) {
  wash(g, w, h, '#58b9ff', '#a5defc', '#dff4ff'); g.beginPath(); g.arc(76 - pu() * 6, 20 + pu() * 42, 9, 0, 7); g.fillStyle = '#ffd23e'; g.fill();
  const m = (p, c) => { g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); g.fillStyle = c; g.fill(); };
  m([[0, h], [0, h * .72], [30, h * .36], [62, h]], '#2f9a56'); m([[34, h], [66, h * .5], [100, h * .82], [100, h]], '#1f7a45');
}
function folder(col, emblem) {
  const m = P(col, { roughness: .42, clearcoat: .35 }), d = P(new T.Color(col).multiplyScalar(.72), { roughness: .5, clearcoat: .2 });
  X('M4 12a3 3 0 0 1 3-3h10.5l4 4.5H41a3 3 0 0 1 3 3V38a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z', .25, .1, d, 0, 0, -.75);
  const up = pu(); B(7.5, 5.3, .06, .02, paper, .1, .75 + up * 1.1, -.42, -.03); B(7.4, 5.2, .06, .02, FL('#e9edf2'), -.1, .55 + up * .75, -.25, -.05); B(7.4, 5.2, .06, .02, paper, .05, .35 + up * .4, -.1, -.07);
  piv(0, -3.5, .5, () => {          // the front opens, the papers come up
  X('M4 20.5a3 3 0 0 1 3-3H41a3 3 0 0 1 3 3V38a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z', .28, .12, m, 0, -.02, .5).rotation.x = .13;
  if (emblem) { const e = part(emblem); e.position.set(0, -1.1, .88); e.rotation.x = .13; }
  }).rotation.x = pu() * .42;
}
const label = () => { B(3.6, 1.3, .16, .06, steel, 0, -.9, -.08); B(3.2, .9, .1, .03, paper, 0, -.9, .02); B(2.2, .14, .04, .01, dark, -.2, -.75, .07); B(1.5, .14, .04, .01, dark, -.55, -1.05, .07); };
const page = (col, emblem) => {
  const m = P(col, { roughness: .4 });
  X('M9 6.5A2.5 2.5 0 0 1 11.500 4H29.5L39 13.5V41.5A2.5 2.5 0 0 1 36.500 44H11.5A2.5 2.5 0 0 1 9 41.500z', .34, .08, paper, 0, 0, 0);
  X('M9 41.500V38H39V41.5A2.5 2.5 0 0 1 36.500 44H11.5A2.5 2.5 0 0 1 9 41.500z', .42, .05, m, 0, 0, .02);
  X('M29.500 4V11.5a2 2 0 0 0 2 2H39z', .16, .07, m, .02, .02, .26);
  if (emblem) part(() => emblem(m)).position.set(0, -.35, .3);
};
const NOTE = (m, k = 1, x = 0, y = 0, z = 0) => { S(.62 * k, m, x - 1.15 * k, y - 1.35 * k, z, 1.15, .85, .6); S(.62 * k, m, x + 1.35 * k, y - .95 * k, z, 1.15, .85, .6); B(.26 * k, 2.8 * k, .3, .1, m, x - .6 * k, y, z); B(.26 * k, 2.8 * k, .3, .1, m, x + 1.9 * k, y + .4 * k, z); B(2.75 * k, .7 * k, .32, .1, m, x + .65 * k, y + 1.5 * k, z, 0, 0, .16); };
const BOLT = 'M27.500 3L9.500 27.500H21.5L18.5 45L38.5 18.5H26.500z', HEART = 'M24 40C10 31 6 24 6 17.5A9 9 0 0 1 24 14A9 9 0 0 1 42 17.5C42 24 38 31 24 40z', SHIELD = 'M24 3.5C30 7.5 36 9 42 9V23C42 33.5 34 41 24 45C14 41 6 33.5 6 23V9C12 9 18 7.5 24 3.500z',
  STAR4 = 'M24 3Q27 21 45 24Q27 27 24 45Q21 27 3 24Q21 21 24 3z', TRI = 'M17 11.5Q17 9 19.2 10.2L37 21.7Q39.5 24 37 26.3L19.2 37.8Q17 39 17 36.500z', ARROW = 'M20 8H28V24H37L24 40L11 24H20z', CLOUD = 'M14 37A9 9 0 0 1 13 19.2A12 12 0 0 1 35.5 17A10 10 0 0 1 35 37z',
  PADG = 'M14 12H34C41 12 45 20 45 31C45 38 39 39 36.5 34L34 30H14L11.5 34C9 39 3 38 3 31C3 20 7 12 14 12z', MOUSE = 'M12 4L12 37L20 30L25 42L31 39.5L26 28H37z';
const screw = (x, y, z, r = .22) => { Z(r, .14, .05, chrome, x, y, z); B(r * 1.3, r * .24, .03, .01, gun, x, y, z + .07, 0, 0, .7); };
const chevrons = (m, w, t, x, y0, s, z) => { for (const q of [-1, 1]) { B(w, t, .4, .14, m, q * x, y0 + s, z, 0, 0, q * -.75); B(w, t, .4, .14, m, q * x, y0 - s, z, 0, 0, q * .75); } };

/* ---------- the icons ---------- */
const I = {
  /* the chapters */
  main: [() => {
    B(8.6, 8, 1, .5, white, 0, -.4, 0); B(8.62, 2.6, 1.08, .5, red, 0, 2.5, 0); B(8.63, 1, 1.09, .05, red, 0, 1.7, 0);
    for (const x of [-2.5, 2.5]) { Z(.42, .1, .03, P('#8d1714'), x, 2.75, .54); O(.62, .17, chrome, x, 3.7, .1, 0, Math.PI / 2); }
    pic(7.6, 4.6, (g) => { for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { if ((!r && c < 1) || (r === 3 && c > 3)) continue; rr(g, 4 + c * 16, 2 + r * 15, 11.5, 10.5, 2, r === 2 && c === 3 ? '#e2332f' : '#aab6c4'); } }, 0, -1.75, .515, { lit: 1 });
    if (t) { const f = sub(.05, .95), g = piv(0, 1, .6, () => { B(8.2, 5.2, .05, .02, white, 0, -1.7, .6); pic(7.6, 4.6, (g) => { for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { if ((!r && c < 1) || (r === 3 && c > 3)) continue; rr(g, 4 + c * 16, 2 + r * 15, 11.5, 10.5, 2, r === 2 && c === 2 ? '#e2332f' : '#aab6c4'); } }, 0, -1.75, .64, { lit: 1 }); }); g.rotation.set(-Math.sin(Math.min(1, f * 1.6) * Math.PI / 2) * .9, 0, f * f * 1.1); g.scale.setScalar(1 - f ** 4 * .7); g.position.y -= f * f * f * 9; g.position.z += f * 2.5; }      // today's page is torn off and falls
  }],
  'pc-monitor': [() => monitor((g, w, h) => { wash(g, w, h, '#123a52', '#0a1d38', '#071226'); g.globalAlpha = .28; for (let i = 0; i < 10; i++) line(g, [[i * 11, 0], [i * 11, h]], '#4aa3c7', .4); for (let i = 0; i < 6; i++) line(g, [[0, i * 11], [w, i * 11]], '#4aa3c7', .4); g.globalAlpha = 1; glow(g, '#35ffb0', 6, () => { const head = 4 + 104 * t, l = (a, b) => { if (b <= a) return; g.save(); g.beginPath(); g.rect(a, 0, b - a, h); g.clip(); line(g, [[4, 34], [24, 34], [31, 24], [40, 50], [51, 9], [60, 43], [66, 34], [96, 34]], '#5dffc0', 5); g.restore(); }; if (!t) return l(0, w); l(0, head); l(head + 16, w); g.beginPath(); const P = [[4, 34], [24, 34], [31, 24], [40, 50], [51, 9], [60, 43], [66, 34], [96, 34]], i = P.findIndex((p) => p[0] > head); if (i > 0) { const k = (head - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); g.arc(head, P[i - 1][1] + k * (P[i][1] - P[i - 1][1]), 4.6, 0, 7); g.fillStyle = '#e6fff6'; g.fill(); } }); })],      // the heartbeat runs over the screen
  gaming: [() => piv(0, 0, 0, () => {
    X(PADG, 1.1, .5, P('#343c49', { roughness: .45 }), 0, 0, 0); B(5, .5, 1.2, .2, black, 0, 2.55, -.3);
    B(1.9, .62, .5, .14, black, -2.75, .8, .95); B(.62, 1.9, .5, .14, black, -2.75, .8, .95);
    for (const [x, y, c] of [[2.8, 1.55, '#ffcf2e'], [2.8, .05, '#35c759'], [3.55, .8, '#ff3b3b'], [2.05, .8, '#2f8bff']]) S(.42, P(c, { roughness: .12, clearcoat: 1, emissive: c, emissiveIntensity: wave([1.55, .8, .05].indexOf(y) + (x === 2.05 ? 2 : 0), 4) * .7 }), x, y, .95 - wave([1.55, .8, .05].indexOf(y) + (x === 2.05 ? 2 : 0), 4) * .3, 1, 1, .6);
    for (const x of [-1.25, 1.25]) { Z(.85, .3, .1, black, x, -.75, .95); const a = TAU * io(t) * 1.5 * Math.sign(x), q = piv(x, -.75, .9, () => { Y(.35, .35, .5, .1, dark, x, -.75, 1.25, Math.PI / 2); Z(.62, .25, .12, rubber, x, -.75, 1.55); O(.5, .06, steel, x, -.75, 1.68); }); q.rotation.set(Math.sin(a) * .5 * pu(), Math.cos(a) * .5 * pu(), 0); }      // the sticks go round
    B(.6, .24, .2, .08, steel, -.55, 1.15, 1.05); B(.6, .24, .2, .08, steel, .55, 1.15, 1.05); S(.24, EM('#7fd8ff', 1.4), 0, .35, 1.02, 1, 1, .5);
  }).rotation.set(0, sw(1.5) * .16, sw(2) * .1), { a: .1, b: -.3 }],
  'gaming-tools': [() => { const die = part(() => {
    B(6.4, 6.4, 6.4, .85, P('#17b4e0', { roughness: .1, clearcoat: 1, clearcoatRoughness: .03 })); const d = P('#ffffff', { roughness: .25 }), q = 1.75, f = 3.2;
    for (const [x, y] of [[-q, q], [0, 0], [q, -q], [q, q], [-q, -q]]) S(.66, d, x, y, f, 1, 1, .16); for (const [x, z] of [[-q, -q], [q, q], [0, 0]]) S(.66, d, x, f, z, 1, .16, 1); for (const [y, z] of [[q, -q], [-q, q], [q, q], [-q, -q]]) S(.66, d, f, y, z, .16, 1, 1);
    if (t) { for (const [x, y] of [[-q, q], [q, -q]]) S(.66, d, x, y, -f, 1, 1, .16); for (const [x, z] of [[-q, -q], [q, q], [-q, q], [q, -q]]) S(.66, d, x, -f, z, 1, .16, 1); for (const [y, z] of [[q, -q], [-q, q], [0, 0]]) S(.66, d, -f, y, z, .16, 1, 1); }      // (the far sides, seen when it rolls)
  }); die.quaternion.setFromAxisAngle(new T.Vector3(.75, .55, -.5).normalize(), TAU * io(t)); die.position.y = Math.sin(Math.PI * cl(t / .8)) * .8 + pu(.8, 1) * .25; }, { a: .5, b: -.72 }],
  keybinds: [() => {
    B(10, 4.9, .7, .35, dark, 0, 0, 0); B(9.7, 4.6, .2, .2, gun, 0, 0, .3); const kc = P('#eef1f5', { roughness: .5 });
    [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1.25], [1.4, 1, 1, 1, 1, 1, 1, 1, 1.85], [1.8, 1, 1, 1, 1, 1, 1, 2.45], [1.3, 1.3, 4.85, 1.3, 1.5]].forEach((row, r) => { let x = -4.55; row.forEach((w, i) => { const c = !r && !i ? red : r === 1 && i === 3 ? pink : r === 3 && i === 4 ? blue : r === 2 && i === 7 ? orange : kc; const q = (r * 7 + i * 5) % 12; B(w * .89 - .12, .92, .6, .16, c, x + w * .445, 1.6 - r * 1.06, .64 - wave(q, 12, .2) * .42); x += w * .89; }); });
  }, { a: -.55, b: -.12, c: .2 }],
  'handy-tools': [() => {                                  // a wrench across a screwdriver
    part(() => X('M21 21L21 41A3 3 0 0 0 27 41L27 21A8.5 8.5 0 0 0 30.5 5.5L28 5L28 12L24 14.5L20 12L20 5L17.5 5.5A8.5 8.5 0 0 0 21 21z', .75, .16, chrome, 0, 0, .9, 1.15)).rotation.z = -.75 + Math.sin(TAU * 2 * t) * .26 * pu();      // the wrench tightens, the screwdriver turns
    part(() => { part(() => {
      turned([[0, -5.6], [.75, -5.5], [1.05, -4.8], [.85, -3.6], [1.05, -2.4], [.85, -1.3], [.5, -.9], [0, -.9]], P('#e2332f', { roughness: .25 })); for (let i = 0; i < 6; i++) { const t = i / 6 * 6.283; B(.22, 3.4, .22, .09, black, Math.cos(t) * .94, -3.5, Math.sin(t) * .94); }
      Y(.42, .42, .5, .1, steel, 0, -.7, 0); Y(.28, .28, 5, .05, chrome, 0, 1.9, 0); B(.85, 1, .2, .05, chrome, 0, 4.7, 0);
    }).rotation.y = TAU * io(t); }).rotation.z = .75;
  }, { a: .1, b: -.25 }],
  'my-files': [() => folder('#f7b92e', label)],
  software: [() => {
    B(9.8, 7.6, .7, .45, P('#1c2433'), 0, 0, 0); B(9.8, 1.6, .78, .39, P('#46546e'), 0, 3, .02); ['#ff5f57', '#ffbd2e', '#28c840'].forEach((c, i) => S(.32, P(c, { roughness: .15 }), -4 + i * .9, 3, .42, 1, 1, .5));
    chevrons(P('#5cc8ff', { emissive: '#1a78c8', emissiveIntensity: .5 + pu() * .9 }), 2.4, .6, 2.6 + pu() * .75 - pu(.6, 1) * .2, -.75, .78, .6); const sl = redo(.14, .62); B(.6, .5 + 3.7 * sl, .5, .2, P('#ff6fb0', { emissive: '#a02060', emissiveIntensity: .4 + pu(.4, 1) * 1.2 }), -(1 - sl) * .55, -.75 + (1 - sl) * 1.85, .6, 0, 0, -.28);      // the brackets open and the slash is written
  }],
  hardware: [() => {
    B(7.4, 7.4, .6, .3, P('#1f8f46', { roughness: .5 }), 0, 0, 0); for (let i = 0; i < 6; i++) [[-2.75 + i * 1.1, 4.1, 0], [2.75 - i * 1.1, -4.1, 0], [4.1, 2.75 - i * 1.1, 1], [-4.1, -2.75 + i * 1.1, 1]].forEach(([x, y, v], s) => { const k = wave((i + [0, 12, 6, 18][s]) % 12, 12, .3); B(v ? 1.5 : .5, v ? .5 : 1.5, .28, .08, k > .01 ? MT('#ffc64a', { roughness: .2, emissive: '#7dffb0', emissiveIntensity: k * 1.6 }) : gold, x, y, -.05); });      // signals run round the pins
    B(5.2, 5.2, .55, .22, MT('#cdd5de', { roughness: .24 }), 0, 0, .5); B(4.2, 4.2, .1, .05, MT('#a9b4c0', { roughness: .4 }), 0, 0, .78);
    pic(3.6, 3.6, (g) => { g.fillStyle = '#2b3440'; g.font = '700 42px Segoe UI'; g.textAlign = 'center'; g.fillText('CPU', 50, 64); }, 0, 0, .84, { lit: 1 }); for (const [x, y] of [[-3.1, 3.1], [3.1, 3.1], [3.1, -3.1]]) B(.55, .3, .25, .05, black, x, y, .38); S(.2, gold, -3.1, -3.1, .3);
  }, { a: -.3, b: -.42, c: .1 }],
  ai: [() => {
    const s = P('#eef2f7', { roughness: .22, clearcoat: 1 }), bl = Math.max(.12, 1 - pu(.12, .3) - pu(.34, .5)); piv(0, -2.4, 0, () => { B(7.6, 5.6, 4, 1.7, s, 0, .5, 0); B(6.4, 3.9, .6, 1.2, P('#0c1220', { roughness: .08, clearcoat: 1 }), 0, .55, 1.85);
    for (const x of [-1.5, 1.5]) O(.6, .24, EM('#5ff0ff', 1.6), x, .85 + (1 - bl) * .2, 2.2, 0, 0, 0, Math.PI).scale.y = bl; O(.65, .15, EM('#5ff0ff', 1.3), 0, -.1, 2.2, 0, 0, Math.PI, Math.PI);
    for (const x of [-1, 1]) Y(.95, .95, .8, .25, P('#4d8dff'), x * 4.1, .5, 0, 0, 0, Math.PI / 2); Y(.16, .16, 1.4, .05, steel, 0, 3.8, 0); S(.55, EM('#ff5db0', 1.1 + pu(.3, 1) * 1.6), 0, 4.75, 0); }).rotation.set(0, sw(1, 1) * .5, sw(1.5, 1.2) * .16);      // it looks around and blinks
    Y(1.3, 1.7, .7, .2, gun, 0, -2.6, 0); B(5.2, 1.5, 3, .7, s, 0, -3.5, 0); S(.35, EM('#5dffb0', 1.3), 0, -3.4, 1.5, 1, 1, .4);
  }, { a: .16, b: -.42 }],
  'handy-links': [() => {
    const link = (m, x, rx) => { const p = []; for (let i = 0; i < 60; i++) { const t = i / 60 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); p.push([Math.sign(c) * Math.pow(Math.abs(c), .65) * 2.75, Math.sign(s) * Math.pow(Math.abs(s), .65) * 1.6, 0]); } const o = U(p, .64, m, true); o.position.x = x; o.rotation.x = rx; };
    link(MT('#dfe6ee', { roughness: .16 }), -2.05 - pu(0, .5) * .55 + sw(3, 3) * .16, .55 + sw(2) * .5); link(MT('#3d8dff', { roughness: .2 }), 2.05 + pu(0, .5) * .55 - sw(3, 3) * .16, -.75 - sw(2) * .5);      // they pull tight and rattle
  }, { a: .25, b: -.2, c: .72 }],
  settings: [() => {      // the small wheel turns against the big one, tooth by tooth
    piv(-.9, .8, 0, () => gear(3.7, 9, 1.35, 1.1, MT('#aab4bf', { roughness: .26 }), -.9, .8, 0, chrome)).rotation.z = io(t) * TAU * 4 / 9; piv(3.05, -2.85, 0, () => gear(2.1, 8, .75, .9, MT('#7c8793', { roughness: .32 }), 3.05, -2.85, .2, steel)).rotation.z = -io(t) * TAU * 4 / 8;
  }],
  advanced: [() => { const f = [0, 2.4, .2, 2.9, .1, 1.6][Math.floor(sub(.3, .8) * 5.99)] || 0, g = part(() => X(BOLT, 1.3, .3, MT('#ffb81c', { roughness: .2, emissive: f > 1 ? '#ffd860' : '#c46a00', emissiveIntensity: .35 + f * .55 }))); g.position.y = pu(0, .36) * .95 - pu(.3, .6) * .9; g.scale.setScalar(1 + pu(.28, .6) * .1); }, { a: .1, b: -.5 }],      // it strikes and flashes
  rainmeter: [() => {
    monitor((g, w, h) => {
      wash(g, w, h, '#16244a', '#0b1430', '#0a1028'); const arc = (e, c, l) => { g.beginPath(); g.arc(34, 38, 19, 2.5, e); g.strokeStyle = c; g.lineWidth = l; g.lineCap = 'round'; g.stroke(); }; arc(6.9, '#27406f', 7); glow(g, '#5fd0ff', 5, () => arc(5.4, '#6fdcff', 7)); line(g, [[34, 38], [43, 27]], '#fff', 3.6);
      [12, 22, 16, 28].forEach((v, i) => rr(g, 62 + i * 8, 46 - v, 5.6, v, 1.5, ['#6fdcff', '#8d7bff', '#6fdcff', '#ff7ec8'][i]));
    }, { w: 8.6, h: 5.5, x: -.7, y: 1.3 });
    turned([[0, 2.5], [.12, 2.2], [.5, 1.35], [1.15, .2], [1.5, -.8], [1.28, -1.75], [.65, -2.25], [0, -2.35]], P('#2b98ff', { roughness: .04, clearcoat: 1, emissive: '#0a3fae', emissiveIntensity: .3 }), 3.6, -1.9, 1.4);
  }],
  remote: [() => {
    monitor((g, w, h) => { blueScreen(g, w, h); for (const [r, a, i] of [[11, 1, 0], [21, .85, 1], [31, .7, 2]]) { g.beginPath(); g.arc(30, 48, r, -1.45, -.12); g.strokeStyle = `rgba(255,255,255,${t ? .12 + .88 * Math.max(wave(i, 6, .4), sub(.5 + i * .12, .66 + i * .12) * a) : a})`; g.lineWidth = 6; g.lineCap = 'round'; g.stroke(); } g.beginPath(); g.arc(30, 48, 5, 0, 7); g.fillStyle = '#fff'; g.fill(); }, { w: 8.4, h: 5.4, x: -.8, y: 1.3 });
    B(2.7, 5, .5, .4, black, 3.6, -1.6, 1.5); B(2.72, 5.02, .3, .4, steel, 3.6, -1.6, 1.42); pic(2.35, 4.6, (g, w, h) => { wash(g, w, h, '#3ff0c8', '#0f9f8c', '#0a5a78'); rr(g, 34, 6, 32, 8, 4, '#041016'); for (let i = 0; i < 6; i++) { const k = wave(i, 6, .4) * 4; rr(g, 13 + (i % 3) * 27 - k, 118 + Math.floor(i / 3) * 29 - k, 20 + 2 * k, 20 + 2 * k, 5, k > 1 ? '#fff6a8' : 'rgba(255,255,255,.85)'); } }, 3.6, -1.6, 1.76);
  }],
  // a record with a gold heart, and a note that dances in front of it
  music: [() => {
    piv(0, 0, 0, () => { Z(4.9, .5, .12, black, 0, 0, 0); for (const r of [4.3, 3.7, 3.1, 2.5]) O(r, .05, gun, 0, 0, .26); Z(1.9, .5, .1, P('#ec5698', { roughness: .2, clearcoat: 1 }), 0, 0, .12); O(1.9, .12, gold, 0, 0, .36); B(.9, .22, .1, .05, white, 0, 1.15, .4); S(.3, chrome, 0, 0, .4, 1, 1, .5); }).rotation.z = -io(t) * TAU;
    at(() => NOTE(MT('#ffc64a', { roughness: .16 }), 1.55, -.55, 0, 0), .5, -.3 + Math.abs(Math.sin(TAU * 1.5 * t)) * 1.1 * (1 - t), 2).rotation.z = sw(2) * .28;
  }, { a: .12, b: -.34 }],
  // media: a clapperboard that claps, with a note of music dancing beside it
  media: [() => {
    B(8.8, 5.4, 1, .25, black, -.3, -1.5, 0); pic(8, 4.5, (g, w, h) => { wash(g, w, h, '#4b1f8f', '#a0307f', '#f08a4a'); g.beginPath(); g.moveTo(40, h * .25); g.lineTo(40, h * .78); g.lineTo(66, h * .515); g.closePath(); g.fillStyle = '#fff'; g.fill(); }, -.3, -1.55, .56);
    const bars = (g, w, h, k) => { g.fillStyle = '#f6f4ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#14141a'; for (let i = -1; i < 6; i++) { g.beginPath(); const x = i * 22; g.moveTo(x, k ? 0 : h); g.lineTo(x + 11, k ? 0 : h); g.lineTo(x + 19, k ? h : 0); g.lineTo(x + 8, k ? h : 0); g.closePath(); g.fill(); } };
    B(8.8, 1.1, 1.05, .12, black, -.3, 1.75, 0); pic(8.6, .95, (g, w, h) => bars(g, w, h, 0), -.3, 1.75, .56);
    piv(-4.5, 2.35, 0, () => { B(8.8, 1.1, 1.05, .12, black, -.3, 2.95, 0); pic(8.6, .95, (g, w, h) => bars(g, w, h, 1), -.3, 2.95, .56); }).rotation.z = .34 * (1 - pu(.05, .3)) * (1 - pu(.35, .55)) + .02;
    at(() => NOTE(MT('#ffc64a', { roughness: .16 }), 1.15, 0, 0, 0), 3.9, -2.2 + Math.abs(Math.sin(TAU * 1.5 * t)) * 1.0 * (1 - t), 1.7).rotation.z = sw(2) * .28;
  }, { a: .12, b: -.3 }],
  // some: two speech bubbles, a heart in one and three dots in the other
  some: [() => {
    const bub = (w, h, m, s) => { B(w, h, 1.1, .5, m, 0, 0, 0); const q = X('M10 8H34L14 36z', .5, .1, m, s * w * .22, -h / 2 - .55, -.25, .2); q.scale.x *= s; };
    at(() => { bub(7.2, 5, P('#3a8bff', { roughness: .18, clearcoat: 1 }), -1); X(HEART, .3, .14, P('#ff4f78', { roughness: .15, clearcoat: 1, emissive: '#c01848', emissiveIntensity: .25 }), 0, .05, .7, .31).scale.multiplyScalar(1 + .28 * pu(.05, .3) + .2 * pu(.3, .55)); }, -1.4, 1.7, 0).rotation.z = sw(1.5) * .1;
    at(() => { bub(5.8, 3.9, P('#ffb52e', { roughness: .2, clearcoat: 1 }), 1); for (let i = 0; i < 3; i++) S(.46, white, (i - 1) * 1.45, wave(i, 3, .5) * .7, .68); }, 2, -2.1, 1.7).rotation.z = -sw(1.5) * .1;
  }, { a: .1, b: -.3 }],
  // a horseshoe magnet pulling a glowing arrow down into a tray
  torrent: [() => {
    const m = P('#e8263a', { roughness: .16, clearcoat: 1 }); U([[-3, 4.1, 0], [-3, 1.6, 0], [-2.1, -.55, 0], [0, -1.4, 0], [2.1, -.55, 0], [3, 1.6, 0], [3, 4.1, 0]].map(([x, y, z]) => [x, 3.1 - y, z]), 1.08, m);
    for (const s of [-1, 1]) Y(1.12, 1.12, 1.5, .16, chrome, s * 3, -1.55, 0);
    { const d = t < .55 ? sub(.02, .5) ** 2 : 0, n = t < .55 ? 1 - sub(.3, .5) : io(sub(.55, .95)), q = X('M19 4H29V22H37L24 37L11 22H19z', 1.1, .16, EM('#35e08a', 1.15), 0, -.55 - d * 3.1 + (t >= .55 ? (1 - n) * 2.2 : 0), .1, .62); q.scale.multiplyScalar(Math.max(.01, n)); }      // pulled into the tray, and the next one comes
    B(9.6, 1.1, 4.2, .32, P('#243a5e', { roughness: .25, clearcoat: 1 }), 0, -4.35, 0); B(7.6, .16, .1, .04, EM('#58d8ff', 1.4 + pu(.38, .8) * 4), 0, -4.3, 2.14);
  }],
  notifications: [() => { piv(0, 4.3, 0, () => {      // it swings from its ring, and the clapper comes after
    turned([[0, 3.9], [.75, 3.75], [1.7, 3], [2.25, 1.6], [2.45, -.4], [2.95, -1.7], [3.85, -2.55], [3.95, -2.9], [3.6, -3.05], [0, -3.05]], MT('#ffbe32', { roughness: .16 })); O(3.75, .2, gold, 0, -2.75, 0, Math.PI / 2); piv(0, 3, 0, () => S(1, brass, 0, -3.5, 0)).rotation.z = -Math.sin(TAU * 2.5 * t - .9 * cl(t * 8)) * .26 * Math.exp(-1.6 * t) * (1 - t ** 4) * cl(t * 8); O(.62, .22, gold, 0, 4.25, 0); }).rotation.z = sw(2.5, 1.6) * .42;
  }, { a: .14, b: -.2, c: -.1 }],
  /* Advanced: one for each section */
  'a-performance': [() => {      // a speedometer: the needle runs up to the red and back
    Z(4.7, 1, .35, chrome, 0, 0, 0); Z(4.15, .9, .12, black, 0, 0, .14);
    pic(7.9, 7.9, (g) => { const arc = (a, b, c) => { g.beginPath(); g.arc(50, 50, 41, a, b); g.strokeStyle = c; g.lineWidth = 9; g.stroke(); }; const A = (x) => Math.PI * (.78 + 1.44 * x); arc(A(0), A(.5), '#35d070'); arc(A(.5), A(.76), '#ffc23a'); arc(A(.76), A(1), '#ff3b30');
      for (let i = 0; i <= 10; i++) { const q = A(i / 10); line(g, [[50 + Math.cos(q) * 30, 50 + Math.sin(q) * 30], [50 + Math.cos(q) * (i % 5 ? 33 : 26), 50 + Math.sin(q) * (i % 5 ? 33 : 26)]], '#dfe7f0', 2.2); } }, 0, 0, .61, { lit: 1 });
    part(() => { X('M24 3L26.500 26H21.500z', .22, .07, P('#ff4a2e', { emissive: '#ff2a10', emissiveIntensity: .6 }), 0, 0, .85, .8); Z(.75, .5, .15, steel, 0, 0, .9); }).rotation.z = .75 - (io(sub(0, .45)) - io(sub(.6, 1))) * 2.75 + Math.sin(t * 70) * .05 * pu(.35, .7);
  }, { a: .12, b: -.3 }],
  'a-gpu': [() => {      // a graphics card, its fans turning
    B(10, 5.2, 1.5, .35, dark, 0, .2, 0); B(10.1, .5, 1.3, .12, green, 0, -2.6, -.1); B(5.4, .5, .5, .06, gold, .4, -3, -.35); B(.25, 6.6, 1.9, .08, steel, -5.2, -.2, 0); B(9.4, .22, .1, .05, EM('#5dffb0', 1.3), 0, 2.45, .78);
    // both fans turn clockwise. t is not time here but the turn itself, from one blade to the next (see `turns`): iconfx.js sets the speed
    for (const x of [-2.45, 2.45]) { O(2.02, .17, gun, x, .1, .86); Z(1.95, .2, .05, black, x, .1, .68); at(() => { for (let i = 0; i < FAN; i++) at(blade).rotation.z = i / FAN * TAU; Z(.62, .5, .14, gun, 0, 0, .1); O(.5, .045, chrome, 0, 0, .34); Z(.27, .06, .03, EM('#5dffb0', 1.2), 0, 0, .36); }, x, .1, 1.02).rotation.z = -t * TAU / FAN; }
  }, { a: .12, b: -.38, c: .06 }],
  'a-memory': [() => {      // a drive made of round plates: they lift apart and close, and the free space grows
    const lift = pu() * .75; [0, 1, 2].forEach((i) => { const y = -2.9 + i * 2.6 + lift * (i - 1) * 1.1; Y(3.9, 3.9, 2.1, .4, [MT('#8f9cab'), blue, MT('#c9d2dc')][i], 0, y, 0); O(3.92, .1, EM('#58c8ff', 1.1 + wave(i, 3, .5) * 3), 0, y - .55, 0, Math.PI / 2); S(.22, EM('#5dffb0', 1.5 + wave(i, 3, .5) * 3), 2.2, y + .25, 3.25); S(.22, EM('#ffc23a', 1.2), 1.5, y + .25, 3.6); });
  }, { a: .36, b: -.2 }],
  'a-interface': [() => {      // a window with three sliders that are set one after another
    B(9.6, 7.8, .7, .6, P('#f1f4f9'), 0, 0, 0); B(9.62, 1.6, .74, .35, P('#7b4be0'), 0, 3.1, .01); [['#ff5f57', -3.9], ['#ffbd2e', -3.1], ['#28c940', -2.3]].forEach(([c, x]) => S(.26, P(c, { emissive: c, emissiveIntensity: .3 }), x, 3.1, .42));
    [['#2f8bff', .55], ['#ff6fb0', -.5], ['#25b573', .2]].forEach(([c, k], i) => { const y = 1.2 - i * 1.75, x = (k + Math.sin(TAU * sub(i * .12, .7 + i * .14)) * .55 * (k > 0 ? -1 : 1)) * 3; B(7.6, .38, .2, .18, P('#c6cfdb'), 0, y, .4); B(Math.max(.4, x + 3.8), .4, .24, .19, P(c, { emissive: c, emissiveIntensity: .35 }), (x - 3.8) / 2, y, .42); Z(.68, .5, .2, white, x, y, .6); Z(.3, .1, .04, P(c), x, y, .88); });
  }],
  'a-debloat': [() => {      // the apps you don't need are thrown out of the box
    const box = FL('#c98d4e', { roughness: .7 }), side = FL('#b3783c', { roughness: .75 }); B(7.2, .4, 5, .08, side, 0, -4.1, 0); B(7.2, 4.6, .35, .08, side, 0, -2, -2.4); for (const x of [-3.5, 3.5]) B(.35, 4.6, 5, .08, side, x, -2, 0);
    for (const s of [-1, 1]) piv(s * 3.5, .25, 0, () => B(2.4, .25, 4.9, .06, box, s * 4.6, .25, 0)).rotation.z = s * (-.55 - pu() * .35);
    [['#2f8bff', -1.7, 1.1, -.2, 0], ['#ff8420', 1.6, 1.5, .25, 1], ['#8246e0', 0, 2.5, .05, 2]].forEach(([c, x, y, r, i]) => { const q = i === 2 ? sub(.02, .5) : 0, back = i === 2 ? io(sub(.55, .95)) : 0, gone = i === 2 && t > .5; const g = at(() => { B(2.9, 2.9, .8, .55, P(c), 0, 0, 0); if (i === 2) { B(1.6, .36, .2, .1, white, 0, 0, .48, 0, 0, .785); B(1.6, .36, .2, .1, white, 0, 0, .48, 0, 0, -.785); } else if (i) Z(.7, .2, .06, white, 0, 0, .42); else X(TRI, .2, .06, white, .1, 0, .46, .3); }, x + (gone ? 0 : q * q * 2.4), y + (gone ? -(1 - back) * 3.4 : Math.sin(q * 2.2) * 2.1) + (i < 2 ? wave(i, 3, .6) * .35 : 0), -.6 - i * .35); g.rotation.z = r - (gone ? 0 : q * 2.4); g.scale.setScalar(Math.max(.01, gone ? Math.min(1, back * 1.4) : 1 - cl(q * 1.4 - .4))); });
    B(7.2, 4.6, .35, .08, box, 0, -2, 2.4); X('M17 5H31L34 12H43V17H5V12H14zM9 20H39L36.500 44H11.500z', .1, .03, P('#7a4a1c'), 0, -2, 2.62, .24);
  }, { a: .3, b: -.34 }],
  'a-privacy': [() => {      // hat and glasses: the hat is tipped
    const felt = FL('#39414f', { roughness: .85 }); S(3.3, FL('#5b6678', { roughness: .7 }), 0, -1.7, 0, .92, 1.05, .9); const coat = P('#2b3340', { roughness: .7, clearcoat: 0 }); X('M6 48C6 38 14 35 24 35S42 38 42 48z', 2.2, .3, coat, 0, .55, -.2, 1.05); for (const s of [-1, 1]) B(1.7, 2.6, .4, .12, P('#454f60', { roughness: .7 }), s * 1.3, -4, 2, 0, 0, s * .45);
    const hat = piv(3.3, .6, 0, () => { Y(4.9, 4.9, .36, .17, felt, 0, .7, 0).scale.z = .8; turned([[0, 4.4], [1.5, 4.55], [2.5, 4.1], [2.75, 3], [2.95, .8], [0, .8]], felt); Y(3, 3, .85, .1, P('#e2332f', { roughness: .5 }), 0, 1.35, 0); }); hat.rotation.z = -pu(.05, .75) * .42; hat.position.y += pu(.05, .75) * .7;
    const gl = at(() => { for (const s of [-1, 1]) { Z(1.2, .32, .12, P('#0b0f16', { roughness: .05, clearcoat: 1 }), s * 1.45, -1.3, 2.95); O(1.2, .13, gun, s * 1.45, -1.3, 3.05); const f = sub(.3, .75); if (t && f > 0 && f < 1) B(.28, 1.5, .03, .01, EM('#dff2ff', 1.4), s * 1.45 - .8 + f * 1.6, -1.3, 3.14, 0, 0, -.5); } B(.7, .22, .2, .1, gun, 0, -1.15, 3.1); }); gl.position.y = -pu(.05, .75) * .25;
  }, { a: .08, b: -.3 }],
  'a-files': [() => {      // a broom that sweeps the dust away
    Y(4.2, 4.5, .3, .1, P('#6a4bd6', { roughness: .5 }), 0, -4.4, 0).scale.z = .6;
    const s = Math.sin(TAU * 2 * t) * pu(), d = piv(1.6, 5, 0, () => part(() => { Y(.3, .34, 6.2, .14, wood, 0, 2.1, 0); S(.34, wood, 0, 5.2, 0); Y(.62, 1.05, 1.3, .2, red, 0, -1.3, 0); turned([[0, -1.8], [1.05, -1.9], [1.55, -3], [2.15, -4.7], [1.9, -4.95], [0, -4.95]], FL('#f0bf4c', { roughness: .8 })).scale.z = .6; for (const y of [-2.25, -2.75]) O(1.22 + (-2.25 - y) * .5, .1, red, 0, y, 0, Math.PI / 2).scale.y = .62; for (let i = -3; i < 4; i++) B(.07, 2, .05, .02, FL('#b98523'), i * .42, -3.9, 1.05 - Math.abs(i) * .12, -.12, 0, i * .11); }).rotation.z = -.42); d.rotation.z = s * .3;
    [[-3, -3.7, .42, 0], [-2.3, -3.2, .3, 1], [-3.5, -2.9, .24, 2], [-1.9, -3.85, .34, 3]].forEach(([x, y, r, i]) => { const q = sub(.15 + i * .05, .6 + i * .05), b = sub(.8, 1); S(Math.max(.01, r * (b > 0 ? b : 1 - q)), FL('#b7bfca'), x - (b > 0 ? 0 : q * 1.5), y + (b > 0 ? 0 : q * 1.6), 1.3); });
    X(STAR4, .25, .06, EM('#fff3b0', 1.1 + pu(.5, 1) * 2), 3, -2.3, 1.6, .2 + pu(.5, 1) * .12); X(STAR4, .2, .05, EM('#fff3b0', 1.1), 3.7, -.8, 1, .11 + pu(.6, 1) * .08);
  }, { a: .1, b: -.2 }],
  'a-registry': [() => {      // the registry's cubes: a loose one flies back into its place
    for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) { const loose = x === 2 && y === 2 && z === 2; if (!loose && x < 2 && y < 2 && z < 2) continue; const k = loose ? 1 - (io(sub(.1, .45)) - io(sub(.78, 1))) : 0, g = at(() => B(2.25, 2.25, 2.25, .3, loose ? P('#ffb52e', { emissive: '#ff9a00', emissiveIntensity: .25 + pu(.4, .8) * .9 }) : P(['#39b6f5', '#1f8fe6', '#1a6fd0'][(x + y + z) % 3], { emissive: '#7fdcff', emissiveIntensity: loose ? 0 : pu(.42, .75) * .5 }), 0, 0, 0), (x - 1) * 2.4 + k * 1.3, (y - 1) * 2.4 + k * 1.5, (z - 1) * 2.4 + k * .9); g.rotation.set(k * .5, k * .6, k * .3); }
  }, { a: .5, b: -.72 }],
  'a-startapps': [() => {      // a switch that is turned off and on again
    const k = io(sub(.08, .32)) - io(sub(.6, .86)), c = new T.Color('#25b04e').lerp(new T.Color('#7b8594'), k); B(9.8, 5.4, 1.6, 2.69, P('#dfe5ec'), 0, 0, 0); B(9, 4.6, 1.5, 2.29, P(c, { emissive: '#2dff7a', emissiveIntensity: .25 * (1 - k) }), 0, 0, .25);
    at(() => { Z(1.95, 1.1, .35, white, 0, 0, 1.3); const m = P(c); O(.82, .17, m, 0, -.06, 1.92, 0, 0, Math.PI / 2 + .6, TAU - 1.2); B(.32, 1.05, .22, .1, m, 0, .68, 1.92); }, 2.15 - k * 4.3, 0, 0);
  }, { a: .22, b: -.34 }],
  'a-router': [() => {      // the devices in the house, and who talks to whom
    const N = [[-3.5, 3, '#ff8420'], [3.5, 3, '#25b573'], [-3.5, -3.1, '#ec5698'], [3.5, -3.1, '#8246e0']]; N.forEach(([x, y, c], i) => { U([[0, 0, 0], [x * .5, y * .5, .25], [x, y, 0]], .17, steel); const k = wave(i, 4, .4); S(1.45 + k * .16, P(c, { emissive: c, emissiveIntensity: k * .9 }), x, y, 0); const f = sub(i * .2, .34 + i * .2), q = i % 2 ? 1 - f : f; if (t && f > 0 && f < 1) S(.38, EM('#aef4ff', 2.4), x * q, y * q, .4); });
    S(2.15, P('#1f74e8', { emissive: '#3d9bff', emissiveIntensity: pu() * .7 }), 0, 0, 0); O(.95, .17, white, 0, -.45, 1.98, -.1, 0, .6, Math.PI - 1.2); O(1.45, .17, white, 0, -.45, 1.72, -.1, 0, .6, Math.PI - 1.2); S(.26, white, 0, -.35, 2.15);
  }, { a: .1, b: -.24 }],
  'a-maintenance': [() => {      // the list of jobs is ticked off
    B(7.6, 9.4, .6, .5, P('#8a5a2e', { roughness: .5 }), 0, -.2, 0); B(6.7, 8.1, .12, .05, paper, 0, -.5, .36); B(3.2, 1.1, .5, .25, chrome, 0, 4.25, .45); O(.5, .2, steel, 0, 4.9, .35);
    [1.9, -.3, -2.5].forEach((y, i) => { const q = t ? Math.max(sub(.16 + i * .22, .34 + i * .22), 1 - sub(0, .1)) : 1; B(1.35, 1.35, .14, .2, P('#dfe6ee'), -2.2, y, .46); if (q > .02) { const g = at(() => { B(.3, .7, .18, .08, green, -.3, -.1, 0, 0, 0, .785); B(.3, 1.3, .18, .08, green, .22, .08, 0, 0, 0, -.7); }, -2.2, y, .62); g.scale.setScalar(Math.min(1.25, q * 1.25) + pu(.34 + i * .2, .5 + i * .2) * .2); } B(3.4, .32, .06, .02, P('#8ea0b5'), .95, y + .28, .45); B(2.3, .28, .06, .02, P('#b9c5d3'), .4, y - .32, .45); });
  }, { a: .1, b: -.3 }],
  trophies: [() => { const cup = part(() => {
    turned([[0, 4.2], [2.75, 4.2], [2.95, 4.05], [2.9, 3], [2.55, 1.1], [1.6, -.5], [.62, -1.2], [.42, -1.9], [.75, -2.4], [1.5, -2.65], [1.5, -2.8], [0, -2.8]], gold); for (const s of [-1, 1]) U([[s * 2.6, 3.4, 0], [s * 4.3, 3.5, 0], [s * 4.5, 2.1, 0], [s * 3.5, .7, 0], [s * 2, .1, 0]], .3, gold);
    B(4, 1.9, 4, .25, wood, 0, -3.8, 0); B(2.3, 1, .15, .06, brass, 0, -3.8, 2.02); at(() => X(STAR4, .3, .1, MT('#fff0c0', { roughness: .1, emissive: '#fff0b0', emissiveIntensity: pu() * 1.2 }), 0, 0, 0, .28 + pu() * .16), 0, 1.9, 2.75).rotation.z = io(t) * Math.PI;
  }); cup.position.y = pu(0, .5) * 1.1 + pu(.5, .8) * .3; cup.rotation.y = sw(1, 1) * .5; }],
  about: [() => {
    const c = P('#1667c9', { roughness: .4 }); B(6.9, 8.6, .32, .16, c, .1, 0, -1); B(.6, 8.6, 2.3, .28, c, -3.2, 0, 0); B(6.5, 8.2, 1.7, .05, FL('#f4efe2'), .1, 0, 0); for (let i = 0; i < 7; i++) B(6.52, 8.22, .02, .005, FL('#cfc6b0'), .1, 0, -.75 + i * .25);
    if (t) for (let i = 0; i < 6; i++) B(i === 5 ? 2.6 : 4.6, .26, .04, .01, P('#8a7f6a'), i === 5 ? -.7 : .3, 2.6 - i * 1, .88);
    piv(-3.2, 0, 1, () => { B(6.9, 8.6, .32, .16, c, .1, 0, 1);      // the cover opens and falls shut
      O(2, .17, gold, .3, .6, 1.2); S(.42, gold, .3, 1.55, 1.2, 1, 1, .6); B(.65, 1.7, .3, .14, gold, .3, .1, 1.2); for (const y of [-3.4, 3.7]) B(5.4, .12, .05, .02, gold, .3, y, 1.18); }).rotation.y = -1.25 * pu(); B(.8, 2.6, .08, .02, red, 2, -4.3, .3);
  }, { a: .22, b: -.55 }],

  /* Windows settings and the buttons under the menu */
  's-deskapp': [() => monitor((g, w, h) => { blueScreen(g, w, h); p2(g, 'M24 12C19 8 11 8 5 10V38C11 36 19 36 24 40C29 36 37 36 43 38V10C37 8 29 8 24 12z', '#fff', 1.15, 22.5, 2); line(g, [[50.1, 16], [50.1, 47]], '#7d9fd8', 1.8); for (let i = 0; i < 3; i++) { line(g, [[33, 21 + i * 7], [45, 22 + i * 7]], '#9db6de', 2.2); line(g, [[55, 22 + i * 7], [67, 21 + i * 7]], '#9db6de', 2.2); } if (t) { const a = Math.cos(Math.PI * io(t)), x = 50.1 + a * 21, l = -Math.sin(Math.PI * t) * 7; g.beginPath(); g.moveTo(50.1, 16); g.quadraticCurveTo(50.1 + a * 10, 9 + l, x, 13.5 + l); g.lineTo(x, 45.7 + l); g.quadraticCurveTo(50.1 + a * 10, 41 + l, 50.1, 48); g.closePath(); g.fillStyle = '#eaf2ff'; g.fill(); g.strokeStyle = '#7d9fd8'; g.lineWidth = 1.2; g.stroke(); } })],      // a page of the book turns
  's-system': [() => {
    monitor(blueScreen, { w: 7, h: 4.8, x: -1.4, y: .6 }); B(3, 7.6, 3.4, .3, dark, 3.4, .1, -.6); B(2.4, 7, .1, .05, black, 3.4, .1, 1.12);
    for (const y of [1.9, -.2, -2.3]) { O(.78, .1, EM('#58c8ff', 1.4), 3.4, y, 1.2); Z(.3, .1, .03, steel, 3.4, y, 1.2); for (let i = 0; i < 5; i++) { const q = i / 5 * 6.28 - io(t) * TAU * .8; B(.5, .16, .05, .02, t ? steel : gun, 3.4 + Math.cos(q) * .42, y + Math.sin(q) * .42, 1.19, 0, 0, q + .4); } }      // the fans turn
    S(.14, EM('#5dffb0', 1.6), 3.4, 3.2, 1.2);
  }],
  's-boot': [() => { Z(4.6, 1.2, .35, steel, 0, 0, -.1); const d = -pu(0, .5) * .32, on = pu(.25, 1), w = on > .02 ? P('#f3f6fa', { emissive: '#b8ffd0', emissiveIntensity: on * 1.3 }) : white; Z(4.1, 1.2, .4, P('#1fa548', { roughness: .18, clearcoat: 1, emissive: '#2dff7a', emissiveIntensity: on * .45 }), 0, 0, .3 + d); O(1.9, .36, w, 0, -.15, .95 + d, 0, 0, Math.PI / 2 + .62, Math.PI * 2 - 1.24); B(.7, 2.4, .6, .3, w, 0, 1.5, .95 + d); }],      // pressed, and it lights up
  's-display': [() => monitor((g, w, h) => { wash(g, w, h, '#45a8ff', '#1f63d8', '#143a9a'); g.fillStyle = `rgba(255,240,170,${pu() * .3})`; g.fillRect(0, 0, w, h); glow(g, '#ffe27a', 9 + pu() * 12, () => { g.beginPath(); g.arc(50, 30, 12 + pu() * 2, 0, 7); g.fillStyle = '#ffd83d'; g.fill(); for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4 + io(t) * Math.PI, l = 23 + pu() * 4; line(g, [[50 + Math.cos(q) * (17 + pu() * 2), 30 + Math.sin(q) * (17 + pu() * 2)], [50 + Math.cos(q) * l, 30 + Math.sin(q) * l]], '#ffd83d', 4); } }); })],
  's-sound': [() => {
    B(4.6, 9, 3.4, .5, P('#2b323d', { roughness: .5 }), -1.4, 0, 0); for (const [y, r] of [[-1.5, 1.8], [2.5, 1.05]]) { const z = Math.sin(TAU * 4 * t) * .32 * pu(); Z(r, .25, .08, steel, -1.4, y, 1.72); Z(r * .86, .3, .1, rubber, -1.4, y, 1.76 + z * .5); S(r * .4, MT('#8d98a5', { roughness: .25 }), -1.4, y, 1.85 + z, 1, 1, .5); O(r * .66, .1, dark, -1.4, y, 1.92 + z * .7); }
    S(.12, EM('#58c8ff', 1.6), .4, 3.9, 1.72); [[1.4, sky], [2.6, P('#2f8cf5')], [3.8, blue]].forEach(([r, m], i) => { const k = t ? Math.max(.01, Math.max(wave(i, 3, .5) * (t < .7 ? 1 : 0), io(sub(.6 + i * .1, .75 + i * .1)))) : 1; O(r - (1 - k) * .5, .32 * k, m, 1, -.2, .6, 0, 0, -.72, 1.44); });      // the cones pump, the waves go out
  }, { a: .14, b: -.3 }],
  's-power': [() => {
    part(() => { Y(2, 2, 8, .3, MT('#2c333d', { roughness: .3 }), 0, 0, 0); const q = Math.max(.06, redo(.16, .86)); Y(2.04, 2.04, 5.3 * q, .12, P('#28b850', { roughness: .15, clearcoat: 1, emissive: '#3dff7a', emissiveIntensity: pu(.1, 1) * .5 }), 0, -3.65 + 2.65 * q, 0); Y(2.08, 2.08, .3, .08, gold, 0, 2, 0); Y(.85, .8, .7, .15, steel, 0, 4.25, 0); }).rotation.z = -Math.PI / 2;
    X(BOLT, .5, .16, P('#ffd42a', { roughness: .15, emissive: '#c88a00', emissiveIntensity: .4 + pu() * 1.2 }), -.6, 0, 2.3, .6 + pu(.2, .6) * .06 + pu(.6, 1) * .06);      // it charges
  }, { a: .22, b: -.3 }],
  's-network': [() => {
    B(8.6, 1.8, 4.6, .45, P('#2a313c'), 0, -3.2, 0); for (let i = 0; i < 4; i++) S(.2, EM(i < 3 ? '#5dffb0' : '#58c8ff', t ? .2 + 3 * (Math.sin(t * 40 + i * 2.1) > 0 ? 1 : 0) * pu() + 1.6 * (1 - pu()) : 1.8), -2.6 + i * .8, -3.2, 2.32); for (const x of [-3.5, 3.5]) Y(.26, .22, 4.6, .1, black, x, -.3, -1.5, 0, 0, x < 0 ? .12 : -.12);
    S(.6, sky, 0, -.9, 0); [[1.7, sky], [3.1, P('#2f8cf5')], [4.5, blue]].forEach(([r, m], i) => { const k = t ? Math.max(.01, Math.max(wave(i, 3, .5) * (t < .7 ? 1 : 0), io(sub(.6 + i * .1, .75 + i * .1)))) : 1; O(r - (1 - k) * .6, .38 * k, m, 0, -.9, 0, 0, 0, Math.PI / 4, Math.PI / 2); });
  }],
  's-devices': [() => {
    { const g = piv(-1, -2, 0, () => { S(3, P('#eef1f5', { roughness: .25, clearcoat: .8 }), -1, 0, 0, .95, 1.5, .62); Y(.42, .42, .5, .2, rubber, -1, 2.35, 1.6, 0, 0, Math.PI / 2); if (t) for (let i = 0; i < 8; i++) { const q = i / 8 * TAU + io(t) * TAU; if (Math.cos(q) > -.2) B(.42, .07, .07, .02, steel, -1, 2.35 + Math.sin(q) * .42, 1.6 + Math.cos(q) * .42); } O(.62, .08, EM('#58c8ff', 1.3 + pu() * 2), -1, 2.35, 1.52, -.5); B(.08, 2, .2, .03, gun, -1, 3.7, .85, -.62); }); g.position.x += Math.sin(TAU * t) * .9 * pu(); g.position.y += Math.sin(TAU * 2 * t) * .5 * pu(); g.rotation.z = -Math.sin(TAU * t) * .14; }      // it glides and the wheel rolls
    Z(1.9, .5, .15, P('#1668e8', { roughness: .2, clearcoat: 1, emissive: '#3d8dff', emissiveIntensity: (pu(0, .35) + pu(.4, .75)) * .8 }), 2.6, -2.7, 2); for (const [x0, y0, x1, y1] of [[0, 1.15, 0, -1.15], [0, 1.15, .6, .58], [.6, .58, -.6, -.55], [.6, -.58, -.6, .55], [0, -1.15, .6, -.58]]) U([[2.6 + x0, -2.7 + y0, 2.3], [2.6 + (x0 + x1) / 2, -2.7 + (y0 + y1) / 2, 2.3], [2.6 + x1, -2.7 + y1, 2.3]], .11, white);
  }, { a: .1, b: -.22 }],
  's-pagefile': [() => { at(() => {      // pushed into its slot, then the chips come on
    B(10, 3.6, .35, .12, P('#157a3a', { roughness: .45 }), 0, .3, 0); for (let i = 0; i < 6; i++) { B(1.2, 1.9, .35, .08, wave(i, 6) > .01 && t > .25 ? P('#12161c', { roughness: .28, emissive: '#38ff8a', emissiveIntensity: pu(.3 + i * .08, .62 + i * .07) * .9 }) : black, -3.95 + i * 1.58, .7, .28); B(.8, .1, .02, .005, steel, -3.95 + i * 1.58, 1.1, .46); }
    for (let i = 0; i < 22; i++) if (i !== 9) B(.28, .8, .4, .03, gold, -4.62 + i * .44, -1.35, 0); B(9.4, .24, .4, .06, P('#0f5f2c'), 0, 1.95, 0);
  }, 0, pu(0, .3) * 1.3 - pu(.2, .5) * .5, 0); }, { a: -.1, b: -.3, c: .3 }],
  's-security': [() => { X(SHIELD, .9, .3, MT('#dfe6ee', { roughness: .2 }), 0, 0, -.1, 1.02); X(SHIELD, .9, .3, P('#1a6fe8', { roughness: .16, clearcoat: 1 }), 0, 0, .25, .84); const q = redo(.14, .75), a = cl(q / .36), b = cl((q - .36) / .64), la = .5 + 1.8 * a, lb = Math.max(.9, 4.5 * b), s = Math.SQRT1_2; if (a > .02) B(la, .9, .5, .25, white, -1.45 - (2.3 - la) / 2 * s, -.7 + (2.3 - la) / 2 * s, 1.05, 0, 0, -.785); if (b > .02) B(lb, .9, .5, .25, white, .72 - (4.5 - lb) / 2 * s, .1 - (4.5 - lb) / 2 * s, 1.05, 0, 0, .785); }],      // the tick is written again
  's-firewall': [() => {
    const m = [FL('#c4482a'), FL('#b23b22'), FL('#d2573a')]; B(9.3, 4.5, 1.5, .05, FL('#d9cfc2'), 0, -2.4, 0);
    for (let r = 0; r < 4; r++) for (let c = -1; c < 4; c++) { const x0 = -4.7 + c * 2.63 + (r % 2 ? 1.3 : 0), a = Math.max(-4.75, x0), b = Math.min(4.75, x0 + 2.5); if (b - a > .3) B(b - a, .98, 1.75, .1, m[(r * 2 + c + 5) % 3], (a + b) / 2, -4.1 + r * 1.13, 0); }
    const fl = (k, y0, f) => { const g = piv(0, y0, 0, f); g.scale.set(1 - Math.sin(TAU * 3 * t + k) * .1 * pu(), 1 + (Math.sin(TAU * 3 * t + k) * .16 + .14) * pu(), 1); g.rotation.z = Math.sin(TAU * 2 * t + k) * .13 * pu(); };      // the fire burns
    fl(0, -.3, () => X('M24 2C27 10 36 14 36 27A12 12 0 0 1 12 27C12 21 15 18 17 13C19 16 20 17 21 18C23 14 24 9 24 2z', 1, .3, P('#ff7a14', { emissive: '#e04a00', emissiveIntensity: .55 + pu() * .5, roughness: .2 }), 0, 2.2, .2, .8)); fl(1.6, -.3, () => X('M24 16C26 22 31 24 31 31A7 7 0 0 1 17 31C17 27 19 25 20.5 22C21.5 24 22 24 22.5 25C23.5 22 24 20 24 16z', .5, .2, EM('#ffd23a', 1.1), 0, 1.75, 1, .8));
  }],
  's-bitlocker': [() => {
    { const g = piv(2.2, 0, 0, () => U([[-2.2, 0, 0], [-2.2, 2.4, 0], [-1.6, 3.9, 0], [0, 4.5, 0], [1.6, 3.9, 0], [2.2, 2.4, 0], [2.2, 0, 0]], .55, chrome)); g.position.y = (io(sub(.08, .3)) - io(sub(.72, .86))) * 1.25; g.rotation.y = (io(sub(.26, .48)) - io(sub(.52, .74))) * .9; }      // it springs open and clicks shut
    B(7.4, 5.8, 2.6, .7, MT('#ffb936', { roughness: .22 }), 0, -1.9, 0);
    Z(.85, .2, .06, gun, 0, -1.4, 1.3); B(.6, 1.7, .2, .09, gun, 0, -2.4, 1.3); for (const [x, y] of [[-3, .3], [3, .3], [-3, -4.1], [3, -4.1]]) screw(x, y, 1.3);
  }],
  's-gear': [() => part(() => { gear(4.7, 10, 1.6, 1.3, MT('#9aa5b1', { roughness: .25 }), 0, 0, 0, chrome); O(1.75, .16, brass, 0, 0, .8); for (let i = 0; i < 5; i++) { const q = i / 5 * 6.283 + .3; screw(Math.cos(q) * 2.4, Math.sin(q) * 2.4, .78, .26); } }).rotation.z = io(t) * TAU * 2 / 5],
  's-bug': [() => {                                        // the light bulb: ideas, changes and bugs
    const lit = !t ? 1 : t < .12 ? 1 - t / .13 : t < .3 ? .02 : t < .36 ? 1.6 : t < .42 ? .1 : t < .48 ? 2 : 2.1 - 1.1 * io(sub(.6, 1));      // off, a flicker, and it is on
    turned([[0, 4.4], [1.3, 4.2], [2.55, 3.3], [3.05, 2], [2.85, .6], [2.05, -.7], [1.5, -1.7], [1.42, -2.2], [0, -2.2]], P('#ffd546', { roughness: .05, clearcoat: 1, emissive: '#ffae12', emissiveIntensity: lit * .6 }));
    U([[-.7, -1.6, 2], [-.9, .8, 2.75], [-.3, 1.7, 3], [0, .8, 3.05], [.3, 1.7, 3], [.9, .8, 2.75], [.7, -1.6, 2]], .13, EM('#fffbe0', .25 + lit * 1.35)); for (let i = 0; i < 4; i++) Y(1.5 - i * .08, 1.5 - i * .08, .46, .2, steel, 0, -2.45 - i * .48, 0); Y(.6, .9, .5, .15, black, 0, -4.4, 0);
  }, { a: .1, b: -.2, c: -.12 }],
  's-looks': [() => { piv(0, 4.4, 0, () => {      // it hangs on its nail, and the bow flutters
    B(9.4, 7, .8, .39, wood, 0, 0, 0); B(8.2, 5.8, .84, .3, P('#fdf3f7'), 0, 0, .03); pic(7.9, 5.5, (g, w, h) => wash(g, w, h, '#ffd6ea', '#b79cff', '#6fc6ff'), 0, 0, .46, { lit: 1 });
    for (const s of [-1, 1]) piv(0, 0, .95, () => X(s < 0 ? 'M24 24L8 13C5 12 4 14 4 17V31C4 34 5 36 8 35z' : 'M24 24L40 13C43 12 44 14 44 17V31C44 34 43 36 40 35z', .7, .3, red, 0, 0, .95, .72)).rotation.y = -s * Math.abs(Math.sin(TAU * 1.5 * t)) * .6 * pu(); S(.85, P('#b81c22', { roughness: .2 }), 0, 0, 1.3, .9, 1, .7); }).rotation.z = sw(2) * .2;
  }],
  's-personal': [() => {
    X('M24 5C36 5 45 13 45 23C45 31 38 32 33 31C29 30 27 33 29 37C30 41 27 43 23 43C11 43 3 34 3 24C3 13 12 5 24 5z', .6, .22, wood, 0, 0, 0); for (const [x, y, c] of [[-2.6, .9, '#e2332f'], [-1, 2.8, '#ffc21a'], [1.4, 2.8, '#27ab4a'], [3.1, 1.2, '#1f74e8'], [-2.4, -1.5, '#8246e0']]) S(.9, P(c, { roughness: .1, clearcoat: 1 }), x, y, .5, 1, .9, .42);
    const e = part(() => { Y(.14, .28, 5, .1, orange, 0, -1.6, 0); Y(.3, .26, 1.1, .05, steel, 0, 1.4, 0); turned([[0, 2.3], [.2, 1.6], [.36, .9], [.3, 0], [0, 0]], P('#1f74e8'), 0, 1.9, 0); }); const q = pu(), w = TAU * io(t); e.position.set(1.7 - q * 2.2 + Math.sin(w) * 1.1, -1.4 + Math.sin(w * 2) * .5 + q * .5, 1.2 + q * .3); e.rotation.set(.1, 0, -.7 + Math.sin(w * 2) * .22);      // the brush goes through the paint
  }, { a: .05, b: -.3 }],
  's-startup': [() => { const fl = 1 + pu(.05, .95) * .9 + (t ? Math.sin(t * 60) * .12 * pu() : 0), fly = pu(.15, 1), rk = at(() => {      // the engine burns and it takes off
    Y(1.75, 1.42, 2.9, .05, P('#f2f5f9', { roughness: .16, clearcoat: 1 }), 0, 1.35, 0); turned([[0, .1], [1.74, .1], [1.75, 0], [1.6, -1.8], [1.15, -2.8], [0, -2.8]], P('#f2f5f9', { roughness: .16, clearcoat: 1 })); turned([[0, 5.15], [.74, 4.4], [1.16, 3.6], [1.46, 2.85], [1.46, 2.8], [0, 2.8]], red); Z(.9, .4, .1, steel, 0, .9, 1.6); S(.66, P('#1f74e8', { roughness: .04, clearcoat: 1 }), 0, .9, 1.7, 1, 1, .5);
    for (const a of [.35, 2.44, 4.54]) { const f = X('M24 14C32 18 37 25 37 36L30 32H24z', .3, .1, red, 0, 0, 0, .95); f.geometry.translate(1.35, -.8, 0); f.rotation.y = a; } Y(1.15, .8, .7, .1, gun, 0, -3.1, 0);
    { const f = piv(0, -3.2, 0, () => { turned([[0, -3.2], [.85, -3.4], [.95, -4], [.5, -5.1], [0, -6]], P('#ff8a1c', { emissive: '#ff5a00', emissiveIntensity: 1 })); turned([[0, -3.3], [.5, -3.6], [.45, -4.2], [0, -5]], EM('#fff0a0', 1.5), 0, 0, .55); }); f.scale.y = fl; }
  }, t && t < .3 ? Math.sin(t * 90) * .08 : 0, fly * 2.1, 0);
  }, { a: .1, b: -.2, c: -.6 }],
  's-apps': [() => [[blue, -1, 1, () => X(TRI, .3, .1, white, -2.45, 2.4, .85, .32)], [orange, 1, 1, () => NOTE(white, .62, 2.1, 2.45, .85)], [green, -1, -1, () => { B(1.1, .45, .3, .12, white, -2.95, -2.65, .85, 0, 0, -.785); B(2.1, .45, .3, .12, white, -1.95, -2.3, .85, 0, 0, .785); }], [purple, 1, -1, () => X(STAR4, .3, .1, white, 2.4, -2.4, .85, .34)]].forEach(([m, x, y, f], i) => { const k = wave([0, 1, 3, 2][i], 4, .4), g = piv(x * 2.4, y * 2.4, 0, () => { B(4.4, 4.4, 1.3, .64, m, x * 2.4, y * 2.4, 0); f(); }); g.scale.setScalar(1 + k * .14); g.position.z += k * 1.4; })],      // one after another they come forward
  's-features': [() => { const m = P('#1487f0', { roughness: .1, clearcoat: 1, metalness: .15 }); for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) B(4.1, 4.1, .9, .22, m, x * 2.2 - .4, y * 2.2 + .4, wave(x < 0 ? (y > 0 ? 0 : 3) : y > 0 ? 1 : 2, 4, .4) * 1.1); const pl = piv(3.2, -3.2, 0, () => { Z(1.9, .7, .2, black, 3.2, -3.2, 1); B(2, .55, .4, .15, gold, 3.2, -3.2, 1.45); B(.55, 2, .4, .15, gold, 3.2, -3.2, 1.45); }); pl.rotation.z = -io(t) * Math.PI; pl.scale.setScalar(1 + pu(.3, .9) * .16); }],
  's-ctxmenu': [() => { B(6.6, 8.6, .5, .24, white, 1.4, .1, 0); B(5.6, 1.25, .3, .14, blue, 1.4, 2.7, .28 - pu(.42, .66) * .2); if (t) B(5.6, 1, .2, .09, P('#9cc8ff'), 1.4, 1.05 - Math.round(io(sub(.1, .36)) * 2 - io(sub(.66, .9)) * 2) * 1.2, .2); [4.8, 3.9, 4.8, 3.2].forEach((w, i) => B(w, .42, .2, .09, P('#a3afbd'), 1.4 - (4.8 - w) / 2, 1.05 - i * 1.2, .26)); const ck = pu(.42, .62); at(() => { X(MOUSE, .7, .18, P('#ffffff', { roughness: .15 }), -2.2, -.3, 1.5, .78 - ck * .1); X(MOUSE, .6, .1, black, -2.2, -.3, 1.3, .92 - ck * .1); }, (io(sub(.04, .36)) - io(sub(.66, .96))) * 2, -(io(sub(.04, .36)) - io(sub(.66, .96))) * 1.6 + ck * .2, -ck * .5); }],      // the pointer goes down the menu and clicks
  's-update': [() => [[MT('#2f86ff', { roughness: .18 }), 0], [MT('#53c4ff', { roughness: .18 }), Math.PI]].forEach(([m, a]) => { part(() => { const q = 2.5; O(3.3, .66, m, 0, 0, 0, 0, 0, .3, q - .3); cone(1.55, 2.2, m, Math.cos(q + .28) * 3.4, Math.sin(q + .28) * 3.4, 0, 0, 0, q + .22); }).rotation.z = a + io(t) * TAU; }), { a: .22, b: -.4 }],
  's-privacy': [() => {
    S(3.6, P('#fbfcfe', { roughness: .08, clearcoat: 1 }), 0, 0, 0); const see = Math.sin(TAU * sub(.3, 1)), shut = pu(0, .3); const iris = part(() => { Z(1.95, .5, .08, P('#0f8f84', { roughness: .2 }), 0, 0, 3.05); O(1.35, .5, P('#28c9b0', { roughness: .15 }), 0, 0, 3.12); S(.95, P('#05080c', { roughness: .03, clearcoat: 1 }), 0, 0, 3.25, 1, 1, .4); S(.34, EM('#fff', 1.6), -.5, .6, 3.65, 1, 1, .4); }); iris.rotation.y = see * .5; iris.position.z = -shut * .7;      // it blinks and looks around
    const lid = P('#e9a98a', { roughness: .5, side: T.DoubleSide }); for (const [a, b] of [[0, .92 + shut * .78], [Math.PI - .8 - shut * .66, .8 + shut * .66]]) put(new T.SphereGeometry(3.85, 96, 48, 0, Math.PI * 2, a, b), lid);
  }, { a: .05, b: -.12 }],

  /* My files */
  'f-dir': [() => folder('#f7b92e', label)],
  'f-pc': [() => monitor((g, w, h) => { blueScreen(g, w, h); for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = wave(x + (y ? 3 - 2 * x : 0), 4, .4) * 2.4; rr(g, 35 + x * 15.6 - k + (x ? k : -k), 14 + y * 15.6 - k + (y ? k : -k), 14.4 + k * 2, 14.4 + k * 2, 1.4, '#fff'); } })],
  'f-desktop': [() => monitor((g, w, h) => { blueScreen(g, w, h); [['#ffcf3a', 7], ['#ff6fae', 22], ['#58e0a0', 37]].forEach(([c, y], i) => { const k = wave(i, 3, .5) * 3; rr(g, 8 - k, y - k, 12 + 2 * k, 12 + 2 * k, 2.5 + k / 2, c); }); g.fillStyle = 'rgba(8,14,30,.75)'; g.fillRect(0, h - 9, w, 9); for (let i = 0; i < 5; i++) rr(g, 32 + i * 7.6, h - 7.2 - wave(i, 5, .4) * 6, 5.4, 5.4, 1.2, ['#58b8ff', '#ffcf3a', '#ff6f6f', '#7be08a', '#c49bff'][i]); })],
  'f-drive': [() => {
    B(9.4, 6.4, 1.6, .5, MT('#c9d1da', { roughness: .28 }), 0, 0, 0); B(8, 3.4, .1, .05, P('#2a313b'), 0, .9, .8); pic(7.6, 3, (g) => { g.fillStyle = '#f3f6fa'; g.font = '700 20px Segoe UI'; g.fillText('SSD', 4, 26); rr(g, 58, 9, 36, 6, 2, '#38a0ff'); rr(g, 58, 21, 25, 6, 2, '#6b7c90'); }, 0, .9, .86, { lit: 1 });
    for (const [x, y] of [[-4.1, 2.65], [4.1, 2.65], [-4.1, -2.65], [4.1, -2.65]]) screw(x, y, .82, .24); const bl = (k) => (t ? (Math.sin(t * 44 + k) > 0 ? 1.9 : .5) : 1); S(.24 + (bl(0) - 1) * .09, EM('#5dffb0', 1.9 * bl(0)), 2.7, -1.9, .8); S(.24 + (bl(2) - 1) * .09, EM('#58c8ff', 1.4 * bl(2)), 1.9, -1.9, .8);      // it reads and writes
  }, { a: -.2, b: -.42, c: .1 }],
  'f-usb': [() => { at(() => { B(3.1, 2.7, 1.2, .15, chrome, 0, 3.7, 0); for (const x of [-.7, .7]) B(.55, .7, .1, .03, black, x, 3.9, .6); B(4.4, 6.8, 1.9, .8, P('#1f74e8', { roughness: .2, clearcoat: 1 }), 0, -1, 0); B(2.6, 3.4, .1, .05, P('#0d3f96'), 0, -.6, .96); const on = pu(.35, .6) + pu(.65, .9); S(.24 + on * .16, EM('#7fe8ff', 1.8 + on * 3), 0, -3.2, .96, 1, 1, .5); O(.55, .17, steel, 0, -4.6, 0); }, 0, -pu(0, .34) * 1.1 + pu(.26, .6) * .9, 0); }, { a: .1, b: -.4, c: -.5 }],
  'f-network': [() => {
    const c = cv(2048, 1024, (g, w, h) => {
      const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#2d8ff0'); l.addColorStop(1, '#0c4fb4'); g.fillStyle = l; g.fillRect(0, 0, w, h); g.fillStyle = '#35ab4c';
      const bl = (p) => { const m = (i) => { const [x, y] = p[i % p.length], [a, b] = p[(i + 1) % p.length]; return [(x + a) / 2, (y + b) / 2]; }; g.beginPath(); g.moveTo(...m(p.length - 1)); p.forEach((q, i) => g.quadraticCurveTo(...q, ...m(i))); g.fill(); };
      bl([[1330, 230], [1450, 170], [1600, 210], [1680, 330], [1600, 400], [1560, 520], [1470, 430], [1380, 400]]); bl([[1560, 540], [1680, 520], [1760, 620], [1700, 760], [1640, 860], [1590, 720]]); bl([[1880, 200], [2030, 170], [2044, 330], [1910, 370]]); bl([[1860, 420], [2040, 400], [2047, 700], [1960, 760], [1890, 600]]); bl([[2, 200], [260, 170], [420, 300], [300, 420], [60, 400]]);
      g.fillStyle = '#eaf4fb'; g.fillRect(0, 0, w, 60); g.fillRect(0, h - 70, w, 70);
    });
    part(() => { put(new T.SphereGeometry(4.5, 96, 64), new T.MeshPhysicalMaterial({ map: tex(c), roughness: .25, clearcoat: 1, clearcoatRoughness: .08 })).rotation.y = 1.05; const w = MT('#e8f4ff', { roughness: .1 }); for (const a of [.3, 1.35, 2.4]) O(4.55, .05, w, 0, 0, 0, 0, a, 0); O(4.55, .05, w, 0, 0, 0, Math.PI / 2); }).rotation.y = io(t) * TAU;      // the earth turns
  }, { a: .2, b: -.2, c: .2 }],
  'f-bin': [() => {
    const m = MT('#aeb9c4', { roughness: .3 }); turned([[0, -4.4], [2.6, -4.4], [2.8, -4.2], [3.5, 2.6], [3.3, 2.6], [0, 2.4]], m); for (let i = 0; i < 16; i++) { const t = i / 16 * 6.283, r = B(.24, 6, .2, .08, steel, Math.sin(t) * 3.15, -.9, Math.cos(t) * 3.15); r.rotation.order = 'YXZ'; r.rotation.set(.1, t, 0); }
    O(3.5, .2, chrome, 0, 2.6, 0, Math.PI / 2); piv(-3.6, 2.9, 0, () => { Y(3.8, 3.6, .55, .2, m, 0, 3.15, 0); U([[-1, 3.3, 0], [-.9, 4.5, 0], [.9, 4.5, 0], [1, 3.3, 0]], .24, chrome); }).rotation.z = pu(0, .8) * .3 + pu(.78, .95) * .04;      // the lid opens and falls shut
  }, { a: .3, b: -.2 }],
  'f-downloads': [() => folder('#2f86ee', () => { const k = t < .5 ? 1 - io(sub(.2, .5)) : io(sub(.5, .8)); X(ARROW, .3, .1, white, 0, t < .5 ? -io(sub(0, .5)) * 1.3 : (1 - k) * 1.4, 0, Math.max(.01, .46 * k)); })],
  'f-documents': [() => folder('#45aee8', () => { B(2.8, 3.6, .25, .12, white); for (let i = 0; i < 4; i++) { const w = i > 2 ? 1.2 : 2, k = Math.max(.1, t ? sub(.15 + i * .18, .33 + i * .18) : 1); B(w * k, .26, .1, .04, blue, (i > 2 ? -.4 : 0) - w * (1 - k) / 2, 1.1 - i * .7, .16); } })],
  'f-pictures': [() => folder('#8a5be8', () => { B(4.2, 3.2, .25, .12, white); pic(3.7, 2.7, land, 0, 0, .14, { lit: 1 }); })],
  'f-music': [() => folder('#e8529a', () => { at(() => NOTE(white, .95, -.3, 0, 0), 0, Math.abs(Math.sin(TAU * 1.5 * t)) * .7 * (1 - t), 0).rotation.z = sw(2) * .3; })],
  'f-videos': [() => folder('#e23b3b', () => { Z(1.85, .3, .1, white, 0, 0, -pu(0, .5) * .2); X(TRI, .2, .06, red, .1, 0, .25 - pu(0, .5) * .2, .32 - pu(0, .4) * .08 + pu(.4, .9) * .07); })],
  'f-games': [() => folder('#2faa4e', () => at(() => { X(PADG, .35, .12, white, 0, 0, 0, .5); B(.86, .26, .1, .04, dark, -1.05, .38, .3); B(.26, .86, .1, .04, dark, -1.05, .38, .3); S(.22, red, .9, .6, .3); S(.22, blue, 1.35, .15, .3); }).rotation.z = sw(3) * .28)],
  'f-phone': [() => folder('#14a08c', () => at(() => { B(2.1, 3.7, .3, .14, black); pic(1.85, 3.3, (g, w, h) => wash(g, w, h, '#6fd3ff', '#2b7fe0', '#5a3fc4'), 0, 0, .16); }, t ? Math.sin(t * 50) * .14 * pu() : 0).rotation.z = t ? Math.sin(t * 50) * .1 * pu() : 0)],
  'f-camera': [() => folder('#f5892a', () => { const k = .76; B(5 * k, 3.2 * k, .7, .3, white, 0, 0, 0); B(1.7 * k, .8 * k, .6, .2, white, 0, 1.75 * k, 0); Z(1.25 * k, .5, .1, steel, 0, -.05, .4); Z(1.02 * k, .55, .1, black, 0, -.05, .47); S(.75 * k, P('#1d4fae', { roughness: .05, clearcoat: 1 }), 0, -.05, .7, 1, 1, .35); B(.7 * k, .35 * k, .1, .05, EM('#fff6d0', 1 + pu(.35, .6) * 5), 1.7 * k, 1.05 * k, .36); if (pu(.35, .6) > .05) S(1.1 * pu(.35, .6), EM('#fffbe6', 2.5), 1.7 * k, 1.05 * k, .4, 1, 1, .2); })],      // the flash goes off
  'f-shots': [() => folder('#1fa593', () => { for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const q = 1 - pu(0, .6) * .28; B(1.15, .36, .3, .1, white, x * 1.4 * q, y * 1.35 * q, 0); B(.36, 1.15, .3, .1, white, x * 1.8 * q, y * .97 * q, 0); } Z(.68 + pu(.4, .8) * .25, .3, .1, white, 0, 0, 0); })],
  'f-work': [() => folder('#9c6a3c', () => at(() => { B(4, 2.6, .5, .24, white, 0, -.2, 0); U([[-.8, 1, 0], [-.8, 1.6, 0], [.8, 1.6, 0], [.8, 1, 0]], .17, white); B(4, .16, .52, .04, P('#9c6a3c'), 0, -.1, .02); B(.7, .56, .6, .1, gold, 0, -.1, .02); }, 0, pu(0, .6) * .8, 0).rotation.z = sw(2) * .2)],
  'f-code': [() => folder('#3a4657', () => { chevrons(sky, 1.7, .42, 1.3 + pu() * .6, 0, .52, 0); })],
  'f-windows': [() => folder('#2b84ea', () => { for (const [i, j] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const k = wave(i < 0 ? (j > 0 ? 0 : 3) : j > 0 ? 1 : 2, 4, .4); B(1.65 + k * .2, 1.65 + k * .2, .3, .1, white, i * (.9 + k * .14), j * (.9 + k * .14), k * .5); } })],
  'f-apps': [() => folder('#93a1b1', () => { part(() => gear(2, 8, .65, .4, blue, 0, 0, 0)).rotation.z = io(t) * TAU / 2; })],
  'f-users': [() => folder('#e5589a', () => at(() => { S(.9, white, 0, 1, 0, 1, 1, .4); X('M8 40C8 28 15 24 24 24C33 24 40 28 40 40z', .3, .12, white, 0, .55, 0, .54); }, 0, pu(0, .4) * .45 + pu(.45, .8) * .25, 0))],
  'f-cloud': [() => folder('#43acec', () => X(CLOUD, .4, .16, white, Math.sin(TAU * t) * .6, .1 + Math.sin(TAU * t * 2) * .12, 0, .56))],
  'f-backup': [() => folder('#3aa844', () => { part(() => { O(1.5, .24, white, 0, 0, 0, 0, 0, 2.7, 5); cone(.55, .85, white, -1.5, .4, 0, 0, 0, -2.75); }).rotation.z = io(t) * TAU; part(() => B(.26, 1.15, .25, .1, white, 0, .42, 0)).rotation.z = io(t) * TAU; B(.95, .26, .25, .1, white, .35, 0, 0); })],
  'f-heart': [() => folder('#ea6aa8', () => X(HEART, .4, .2, white, 0, 0, 0, .48 + pu(0, .3) * .12 + pu(.3, .6) * .09))],
  'f-home': [() => {
    const wall = P('#f5efe4', { roughness: .7, clearcoat: 0 }), rf = FL('#c2402c'); B(7, 5, 5, .15, wall, 0, -1.9, 0); X('M7 24.500L24 9L41 24.500z', 4.6, .02, wall, 0, .9, 0, .98);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) B(1.35, .24, 6.2, .08, rf, s * (.45 + i * .82), 3.85 - i * .74 + (i % 2) * .03, 0, 0, 0, s * -.735); B(.5, .5, 6.3, .2, rf, 0, 4.2, 0); B(1.1, 2.4, 1.1, .08, FL('#a8452f'), 2.6, 3.2, -.6);
    if (t) { B(1.8, 3, .1, .04, EM('#ffdf8a', .9), 0, -2.85, 2.5); for (let i = 0; i < 3; i++) { const q = sub(i * .2, .6 + i * .2); if (q > 0 && q < 1) S(.45 + q * .5, P('#e8edf2', { transparent: true, opacity: .8 * (1 - q) }), 2.6 + q * .7, 4.7 + q * 2, -.6); } } piv(-.95, 0, 2.55, () => { B(1.9, 3.1, .25, .12, wood, 0, -2.85, 2.55); S(.16, gold, .6, -2.9, 2.75); }).rotation.y = -pu() * 1.15;      // the door opens, and the chimney smokes
    for (const x of [-2.35, 2.35]) { B(1.6, 1.7, .2, .08, white, x, -1.7, 2.5); pic(1.3, 1.4, (g, w, h) => { wash(g, w, h, '#8fd0ff', '#4a94e0', '#2a62b4'); line(g, [[50, 0], [50, h]], '#fff', 8); line(g, [[0, h / 2], [w, h / 2]], '#fff', 8); }, x, -1.7, 2.62); }
    B(8.8, .4, 6.6, .15, P('#4da44d', { roughness: .8 }), 0, -4.55, 0);
  }, { a: .24, b: -.5 }],
  'f-start': [() => { part(() => X(STAR4, 1, .14, gold, 0, 0, 0, 1.05 - pu(0, .5) * .25 + pu(.5, 1) * .08)).rotation.z = io(t) * Math.PI / 2; }],
  'f-search': [() => { at(() => part(() => { O(2.9, .42, chrome, 0, 1.6, 0); Z(2.75, .3, .12, GL('#c9ecff', { opacity: .6, emissive: '#5fb4ee', emissiveIntensity: .35 }), 0, 1.6, 0); Y(.42, .42, 1, .1, steel, 0, -1.8, 0); turned([[0, -2.2], [.62, -2.25], [.55, -3.4], [.72, -5], [.6, -5.9], [0, -6]], wood); }).rotation.z = .75, -Math.sin(TAU * t) * 1.3 * pu(), (Math.cos(TAU * t) - 1) * .8 * pu(), 0); }, { a: .12, b: -.35 }],
  'f-img': [() => page('#8a5be8', () => { B(4.8, 4, .12, .05, white, 0, 0, 0); pic(4.6, 3.8, land, 0, 0, .08, { lit: 1 }); })],
  'f-vid': [() => page('#e23b3b', () => { B(4.8, 3.9, .3, .14, black); for (let i = 0; i < 5; i++) for (const y of [1.5, -1.5]) B(.55, .45, .1, .04, white, -1.8 + (i * .9 + io(t) * 9) % 4.5 - (t ? .2 * pu() : 0), y, .14); X(TRI, .2, .06, white, 0, 0, .2, .32 + pu(0, .4) * .06 + pu(.45, .9) * .06); })],
  'f-aud': [() => page('#1f74e8', (m) => { at(() => NOTE(m, 1.05, -.4, 0, .15), 0, Math.abs(Math.sin(TAU * 1.5 * t)) * .7 * (1 - t), 0).rotation.z = sw(2) * .25; })],
  'f-doc': [() => page('#2b7ce8', (m) => [4.2, 4.6, 4.6, 4.6, 4.6, 2.8].forEach((w, i) => { const k = Math.max(.08, t ? sub(.08 + i * .14, .22 + i * .14) : 1); B(w * k, .34, .12, .05, i ? P('#8ea6c4') : m, (w * k - 4.6) / 2, 1.9 - i * .78, .04); }))],
  'f-sheet': [() => page('#1f9d4c', (m) => { B(4.9, 4.2, .2, .09, m); for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { const k = wave(r + c, 6, .35); B(1.4, .82, .12, .05, k > .02 ? P('#bfffd0', { emissive: '#35d070', emissiveIntensity: k * .7 }) : r ? white : P('#bfe8cc'), -1.55 + c * 1.55, 1.42 - r * .95, .1 + k * .25); } })],
  'f-slide': [() => page('#f07a24', (m) => { Z(2.05, .4, .12, m, 0, 0, .1); const s = new T.Shape(); s.moveTo(0, 0); s.absarc(0, 0, 2.1, 0, Math.PI / 2); s.lineTo(0, 0); X(s, .5, .06, P('#ffc75a'), .22 + pu() * .7, .22 + pu() * .7, .16 + pu() * .3); })],
  'f-code2': [() => page('#2a3444', () => { chevrons(blue, 1.75, .48, 1.55 + pu() * .45, 0, .55, .1); const q = redo(.14, .65); B(.46, .46 + 2.54 * q, .25, .12, pink, -(1 - q) * .35, (1 - q) * 1.25, .1, 0, 0, -.28); })],
  'f-zip': [() => page('#e8a81e', () => { for (let i = 0; i < 8; i++) B(.7, .32, .3, .06, brass, i % 2 ? .36 : -.36, 4.1 - i * .5, .05); at(() => { B(1.4, 1.5, .4, .19, steel, 0, -.3, .15); piv(0, -.8, 0, () => { B(1, 2, .25, .12, chrome, 0, -1.7, .2); B(.42, .8, .3, .14, gun, 0, -2, .22); }).rotation.z = sw(2.5) * .35; }, 0, pu() * 3.4, 0); })],      // the zip goes up and down
  'f-app': [() => page('#8246e0', (m) => { part(() => gear(2.3, 9, .75, .5, m, 0, 0, .15, steel)).rotation.z = io(t) * TAU * 4 / 9; })],
  'f-font': [() => page('#e5589a', () => pic(5, 5, (g) => { g.fillStyle = '#222b38'; g.font = '700 78px Georgia'; g.textAlign = 'center'; g.fillText('A', 30, 74 - wave(0, 2, .6) * 16); g.fillText('a', 74, 74 - wave(1, 2, .6) * 16); }, 0, 0, .03, { lit: 1 }))],
  'f-3d': [() => page('#12a992', () => { const c = at(() => B(2.8, 2.8, 2.8, .18, teal), 0, 0, 1.4); c.rotation.set(.62, .785 + io(t) * Math.PI, 0); })],
  'f-file': [() => page('#8d9bab', () => [4.2, 4.2, 4.2, 2.6].forEach((w, i) => { const k = Math.max(.08, t ? sub(.1 + i * .2, .3 + i * .2) : 1); B(w * k, .3, .1, .04, P('#b3bfcc'), (w * k - 4.2) / 2, 1.5 - i * .85, .04); }))],
  'f-pdf': [() => page('#d92b2b', () => { const g = at(() => { B(5.6, 2.3, .3, .14, red, 0, .2, .1); pic(5.2, 2.1, (g) => { g.fillStyle = '#fff'; g.font = '800 38px Segoe UI'; g.textAlign = 'center'; g.fillText('PDF', 50, 34); }, 0, .2, .27, { lit: 1 }); }); g.position.z = pu(0, .45) * 2.2; g.rotation.z = pu(0, .5) * .16; })],      // stamped on

  /* the book, shut: the close-the-book button */
  'book-shut': [() => {
    const c = P('#5b2a9e', { roughness: .34 }), e = MT('#ffc64a', { roughness: .2 }); B(9.4, .42, 6.8, .2, c, 0, -1.1, 0); B(.7, 2.6, 6.8, .34, c, -4.6, 0, 0); B(9, 1.9, 6.4, .05, FL('#f4efe2'), .1, 0, 0); for (let i = 0; i < 8; i++) B(9.03, .025, 6.43, .006, FL('#cfc6b0'), .1, -.85 + i * .24, 0);
    piv(-4.6, 1.1, 0, () => { B(9.4, .42, 6.8, .2, c, 0, 1.1, 0);      // the cover opens and falls shut
    for (const z of [-2.9, 2.9]) B(7.8, .06, .16, .02, e, .3, 1.33, z); for (const x of [-3.6, 4.1]) B(.16, .06, 5.9, .02, e, x, 1.33, 0); O(1.35, .16, e, .3, 1.35, 0, Math.PI / 2); for (const z of [3.1, -3.1]) B(.9, .6, .9, .15, e, 4.4, 1.1, z); }).rotation.z = (io(sub(0, .45)) - sub(.5, .78) ** 2) * .4 + pu(.78, .95) * .05; B(1.1, .1, 2.4, .02, red, 2.8, -.2, 3.6);
  }, { a: .6, b: -.6 }]
};

/* the drives: a slab in each colour, and what is in it as a sign of its own (same camera, so they lie on top of each other) */
const ghost = new T.MeshBasicMaterial({ colorWrite: false }), DV = { a: -.12, b: -.3, c: .05 };
const slab = (c) => { const g = c === null, m = (x) => (g ? ghost : x); B(9.6, 8, 1.7, .8, m(P('#39434f', { roughness: .4 })), 0, 0, 0); B(9.3, 7.7, 1.72, .7, m(gun), 0, 0, 0); B(8.2, 5, .5, .24, m(P(c || '#000', { roughness: .14, clearcoat: 1 })), 0, .9, .8); if (!g) { B(4, .5, .2, .09, P(c), -2, -2.7, .85); S(.26, EM('#5dffb0', 1.8), 3.3, -2.7, .86); S(.2, EM('#8fa3b8', .7), 2.3, -2.7, .86); } };
for (const [n, c] of Object.entries({ blue: '#1f74e8', purple: '#8246e0', teal: '#12a992', orange: '#ff8420', pink: '#ec5698', green: '#27ab4a', red: '#e2332f', sky: '#46b4f2' })) I['d-' + n] = [() => slab(c), DV];
const sign = (f) => [() => { slab(null); part(f).position.set(0, .9, 1.2); }, DV];
Object.assign(I, {
  'ds-sys': sign(() => { for (const [i, j] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const k = wave(i < 0 ? (j > 0 ? 0 : 3) : j > 0 ? 1 : 2, 4, .4); B(1.7, 1.7, .3, .1, white, i * (.94 + k * .2), j * (.94 + k * .2), k * .5); } }), 'ds-nvme': sign(() => X(BOLT, .35, .1, white, 0, pu(0, .4) * .5 - pu(.35, .7) * .35, 0, .46 + pu(.35, .7) * .08)),
  'ds-ssd': sign(() => { B(3.4, 3.4, .4, .18, white, 0, 0, 0); B(1.8, 1.8, .2, .08, pu() > .02 ? P('#262c35', { emissive: '#4dffa0', emissiveIntensity: pu(0, .45) + pu(.5, 1) }) : dark, 0, 0, .2); for (let i = -1; i < 2; i++) for (const s of [-1, 1]) { B(.34, .6, .25, .08, white, i, s * 1.9, 0); B(.6, .34, .25, .08, white, s * 1.9, i, 0); } }),
  'ds-hdd': sign(() => { Z(2.1, .3, .1, chrome, 0, 0, 0); O(1.3, .05, gun, 0, 0, .17); Z(.6, .25, .08, dark, 0, 0, .15); piv(2.75, -1.8, 0, () => B(2.6, .3, .2, .09, steel, 1.75, -1.1, .3, 0, 0, -.62)).rotation.z = (Math.sin(TAU * 2 * t) * .28 - .12) * pu(); if (t) for (const q of [0, 2.1, 4.2]) B(.5, .07, .05, .02, gun, Math.cos(q - io(t) * TAU * 2) * 1.65, Math.sin(q - io(t) * TAU * 2) * 1.65, .18, 0, 0, q - io(t) * TAU * 2); Z(.4, .3, .08, steel, 2.75, -1.8, .3); }),
  'ds-cd': sign(() => { Z(2.15, .14, .05, P('#eef4fb', { iridescence: 1, iridescenceIOR: 1.7, metalness: .6, roughness: .12 }), 0, 0, 0); if (t) for (const q of [0, Math.PI]) B(1.2, .16, .03, .01, white, Math.cos(q - io(t) * TAU * 2) * 1.4, Math.sin(q - io(t) * TAU * 2) * 1.4, .09, 0, 0, q - io(t) * TAU * 2); Z(.7, .2, .05, chrome, 0, 0, .05); Z(.3, .24, .05, black, 0, 0, .08); }),
  'ds-net': sign(() => { B(2, 1.4, .35, .14, white, 0, 1.3, 0); for (const x of [-2.3, 0, 2.3]) { B(1.6 + wave((x + 2.3) / 2.3, 3, .5) * .3, 1.2 + wave((x + 2.3) / 2.3, 3, .5) * .3, .35, .14, white, x, -1.4, wave((x + 2.3) / 2.3, 3, .5) * .5); B(.2, 1, .2, .06, white, x, -.5, -.05); } B(4.8, .2, .2, .06, white, 0, 0, -.05); B(.2, .8, .2, .06, white, 0, .4, -.05); })
});

const names = Object.keys(I); window.names = names;
window.show = (list = names, px = 104) => { const g = document.getElementById('g'); g.innerHTML = ''; const bad = []; for (const n of list) { try { const im = new Image(); im.style.width = im.style.height = px + 'px'; im.src = shoot(I[n]).toDataURL('image/png'); const d = document.createElement('div'); d.append(im, document.createElement('br'), n); g.append(d); } catch (e) { bad.push(n + ': ' + e.message); } } return bad; };
window.bake = async (list = names) => { let sum = 0; for (const n of list) { const b = await new Promise((r) => shoot(I[n]).toBlob(r, 'image/webp', .92)); sum += b.size; await fetch('/' + n + '.webp', { method: 'POST', body: b }); } return [list.length, sum]; };
/* the films: every frame in one picture, a grid six wide (iconfx.js plays them). filmAll() saves them, strip(n) shows one */
const N = 24, CELL = 144, still = /^(d-|rainmeter$|s-gear2)/;
// a fan: twelve moments from one blade to the next, then the same twelve as a camera sees them at full speed
const mix = (l, cell) => cv(cell, cell, (g) => {
  const sum = new Float32Array(cell * cell * 4); for (const c of l) { const d = c.getContext('2d').getImageData(0, 0, cell, cell).data; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; for (let k = 0; k < 3; k++) sum[i + k] += d[i + k] * a; sum[i + 3] += a; } }
  const o = g.createImageData(cell, cell); for (let i = 0; i < sum.length; i += 4) { const a = sum[i + 3]; if (!a) continue; for (let k = 0; k < 3; k++) o.data[i + k] = sum[i + k] / a; o.data[i + 3] = a / l.length; } g.putImageData(o, 0, 0);
});
const turns = (n, cell) => cv(cell * 6, cell * 4, (g) => { const f = []; film(I[n], (x) => { t = x; }, 72, cell, (i, c) => f.push(c)); for (let i = 0; i < 12; i++) [f[i * 6], mix(Array.from({ length: 16 }, (_, k) => f[(i * 6 + (k - 8) * 3 + 72) % 72]), cell)].forEach((c, k) => g.drawImage(c, (i % 6) * cell, (Math.floor(i / 6) + k * 2) * cell)); });
const reel = (n, cell = CELL) => n === 'a-gpu' ? turns(n, cell) : cv(cell * 6, cell * Math.ceil(N / 6), (g) => film(I[n], (x) => { t = x; }, N, cell, (i, c) => g.drawImage(c, (i % 6) * cell, Math.floor(i / 6) * cell)));
window.strip = (list, px = 100, only = [0, 4, 8, 12, 16, 20]) => { const g = document.getElementById('g'); g.innerHTML = ''; const bad = []; for (const n of list) { try { const r = reel(n), d = document.createElement('div'); d.append(cv(px * only.length, px, (c) => only.forEach((i, k) => c.drawImage(r, (i % 6) * CELL, Math.floor(i / 6) * CELL, CELL, CELL, k * px, 0, px, px))), document.createElement('br'), n); g.append(d); } catch (e) { bad.push(n + ': ' + e.message); } } return bad; };
window.filmAll = async (list = names.filter((n) => !still.test(n))) => { let sum = 0; for (const n of list) { const b = await new Promise((r) => reel(n).toBlob(r, 'image/webp', .82)); sum += b.size; await fetch('/m-' + n + '.webp', { method: 'POST', body: b }); } return [list.length, sum]; };
window.ready = true;
