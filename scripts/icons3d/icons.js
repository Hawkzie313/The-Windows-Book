// THE WINDOWS BOOK: the 3D icons, part 2: the models. Each one is built from real materials and photographed once (studio.js).
import { T, cv, tex, P, MT, FL, GL, EM, part, put, B, Y, Z, S, O, U, turned, cone, X, gear, pic, wash, rr, line, glow, p2, shoot } from '/studio.js';

const steel = MT('#c3ccd6'), chrome = MT('#eef2f6', { roughness: .14 }), dark = P('#262c35', { roughness: .45, clearcoat: .35 }), black = P('#12161c', { roughness: .28 }), gun = MT('#4a5460', { roughness: .34 }),
  gold = MT('#ffc64a', { roughness: .2 }), brass = MT('#e0a63e', { roughness: .28 }), white = P('#f3f6fa'), paper = FL('#f7f8fa'), wood = FL('#a5692f', { roughness: .55, clearcoat: .4 }), rubber = P('#1a1e24', { roughness: .8, clearcoat: 0 });
const red = P('#e2332f'), blue = P('#1f74e8'), green = P('#27ab4a'), purple = P('#8246e0'), teal = P('#12a992'), orange = P('#ff8420'), pink = P('#ec5698'), sky = P('#46b4f2');

/* ---------- parts used more than once ---------- */
function monitor(draw, o = {}) {
  const w = o.w || 9.4, h = o.h || 5.9, y = o.y ?? 1.1, x = o.x || 0;
  B(w, h, .55, .28, black, x, y, 0); B(w - .15, h - .15, .4, .25, gun, x, y, -.22); B(w * .6, h * .55, .5, .25, dark, x, y, -.5);
  pic(w - .55, h - .6, draw, x, y + .04, .285);
  B(1.1, 1.9, .35, .12, steel, x, y - h / 2 - .55, -.35); Y(1.9, 1.75, .28, .1, steel, x, y - h / 2 - 1.5, .1).scale.z = .72; S(.06, EM('#5dffb0', 2), x + w / 2 - .4, y - h / 2 + .13, .29);
}
const blueScreen = (g, w, h) => { wash(g, w, h, '#4fb4ff', '#1b5fd8', '#2a2f9c'); g.globalAlpha = .25; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(70 - i * 12, h * .95, 60 - i * 14, 30 - i * 6, -.35, 0, 7); g.fillStyle = ['#7fe0ff', '#3f8cff', '#9f7bff'][i]; g.fill(); } g.globalAlpha = 1; };
function land(g, w, h) {
  wash(g, w, h, '#58b9ff', '#a5defc', '#dff4ff'); g.beginPath(); g.arc(76, 20, 9, 0, 7); g.fillStyle = '#ffd23e'; g.fill();
  const m = (p, c) => { g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); g.fillStyle = c; g.fill(); };
  m([[0, h], [0, h * .72], [30, h * .36], [62, h]], '#2f9a56'); m([[34, h], [66, h * .5], [100, h * .82], [100, h]], '#1f7a45');
}
function folder(col, emblem) {
  const m = P(col, { roughness: .42, clearcoat: .35 }), d = P(new T.Color(col).multiplyScalar(.72), { roughness: .5, clearcoat: .2 });
  X('M4 12a3 3 0 0 1 3-3h10.5l4 4.5H41a3 3 0 0 1 3 3V38a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z', .25, .1, d, 0, 0, -.75);
  B(7.5, 5.3, .06, .02, paper, .1, .75, -.42, -.03); B(7.4, 5.2, .06, .02, FL('#e9edf2'), -.1, .55, -.25, -.05); B(7.4, 5.2, .06, .02, paper, .05, .35, -.1, -.07);
  X('M4 20.5a3 3 0 0 1 3-3H41a3 3 0 0 1 3 3V38a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z', .28, .12, m, 0, -.02, .5).rotation.x = .13;
  if (emblem) { const e = part(emblem); e.position.set(0, -1.1, .88); e.rotation.x = .13; }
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
  }],
  'pc-monitor': [() => monitor((g, w, h) => { wash(g, w, h, '#123a52', '#0a1d38', '#071226'); g.globalAlpha = .28; for (let i = 0; i < 10; i++) line(g, [[i * 11, 0], [i * 11, h]], '#4aa3c7', .4); for (let i = 0; i < 6; i++) line(g, [[0, i * 11], [w, i * 11]], '#4aa3c7', .4); g.globalAlpha = 1; glow(g, '#35ffb0', 6, () => line(g, [[4, 34], [24, 34], [31, 24], [40, 50], [51, 9], [60, 43], [66, 34], [96, 34]], '#5dffc0', 5)); })],
  gaming: [() => {
    X(PADG, 1.1, .5, P('#343c49', { roughness: .45 }), 0, 0, 0); B(5, .5, 1.2, .2, black, 0, 2.55, -.3);
    B(1.9, .62, .5, .14, black, -2.75, .8, .95); B(.62, 1.9, .5, .14, black, -2.75, .8, .95);
    for (const [x, y, c] of [[2.8, 1.55, '#ffcf2e'], [2.8, .05, '#35c759'], [3.55, .8, '#ff3b3b'], [2.05, .8, '#2f8bff']]) S(.42, P(c, { roughness: .12, clearcoat: 1 }), x, y, .95, 1, 1, .6);
    for (const x of [-1.25, 1.25]) { Z(.85, .3, .1, black, x, -.75, .95); Y(.35, .35, .5, .1, dark, x, -.75, 1.25, Math.PI / 2); Z(.62, .25, .12, rubber, x, -.75, 1.55); O(.5, .06, steel, x, -.75, 1.68); }
    B(.6, .24, .2, .08, steel, -.55, 1.15, 1.05); B(.6, .24, .2, .08, steel, .55, 1.15, 1.05); S(.24, EM('#7fd8ff', 1.4), 0, .35, 1.02, 1, 1, .5);
  }, { a: .1, b: -.3 }],
  'gaming-tools': [() => {
    B(6.4, 6.4, 6.4, .85, P('#17b4e0', { roughness: .1, clearcoat: 1, clearcoatRoughness: .03 })); const d = P('#ffffff', { roughness: .25 }), q = 1.75, f = 3.2;
    for (const [x, y] of [[-q, q], [0, 0], [q, -q], [q, q], [-q, -q]]) S(.66, d, x, y, f, 1, 1, .16); for (const [x, z] of [[-q, -q], [q, q], [0, 0]]) S(.66, d, x, f, z, 1, .16, 1); for (const [y, z] of [[q, -q], [-q, q], [q, q], [-q, -q]]) S(.66, d, f, y, z, .16, 1, 1);
  }, { a: .5, b: -.72 }],
  keybinds: [() => {
    B(10, 4.9, .7, .35, dark, 0, 0, 0); B(9.7, 4.6, .2, .2, gun, 0, 0, .3); const kc = P('#eef1f5', { roughness: .5 });
    [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1.25], [1.4, 1, 1, 1, 1, 1, 1, 1, 1.85], [1.8, 1, 1, 1, 1, 1, 1, 2.45], [1.3, 1.3, 4.85, 1.3, 1.5]].forEach((row, r) => { let x = -4.55; row.forEach((w, i) => { const c = !r && !i ? red : r === 1 && i === 3 ? pink : r === 3 && i === 4 ? blue : r === 2 && i === 7 ? orange : kc; B(w * .89 - .12, .92, .6, .16, c, x + w * .445, 1.6 - r * 1.06, .64); x += w * .89; }); });
  }, { a: -.55, b: -.12, c: .2 }],
  'handy-tools': [() => {                                  // a wrench across a screwdriver
    part(() => X('M21 21L21 41A3 3 0 0 0 27 41L27 21A8.5 8.5 0 0 0 30.5 5.5L28 5L28 12L24 14.5L20 12L20 5L17.5 5.5A8.5 8.5 0 0 0 21 21z', .75, .16, chrome, 0, 0, .9, 1.15)).rotation.z = -.75;
    part(() => {
      turned([[0, -5.6], [.75, -5.5], [1.05, -4.8], [.85, -3.6], [1.05, -2.4], [.85, -1.3], [.5, -.9], [0, -.9]], P('#e2332f', { roughness: .25 })); for (let i = 0; i < 6; i++) { const t = i / 6 * 6.283; B(.22, 3.4, .22, .09, black, Math.cos(t) * .94, -3.5, Math.sin(t) * .94); }
      Y(.42, .42, .5, .1, steel, 0, -.7, 0); Y(.28, .28, 5, .05, chrome, 0, 1.9, 0); B(.85, 1, .2, .05, chrome, 0, 4.7, 0);
    }).rotation.z = .75;
  }, { a: .1, b: -.25 }],
  'my-files': [() => folder('#f7b92e', label)],
  software: [() => {
    B(9.8, 7.6, .7, .45, P('#1c2433'), 0, 0, 0); B(9.8, 1.6, .78, .39, P('#46546e'), 0, 3, .02); ['#ff5f57', '#ffbd2e', '#28c840'].forEach((c, i) => S(.32, P(c, { roughness: .15 }), -4 + i * .9, 3, .42, 1, 1, .5));
    chevrons(P('#5cc8ff', { emissive: '#1a78c8', emissiveIntensity: .5 }), 2.4, .6, 2.6, -.75, .78, .6); B(.6, 4.2, .5, .2, P('#ff6fb0', { emissive: '#a02060', emissiveIntensity: .4 }), 0, -.75, .6, 0, 0, -.28);
  }],
  hardware: [() => {
    B(7.4, 7.4, .6, .3, P('#1f8f46', { roughness: .5 }), 0, 0, 0); for (let i = 0; i < 6; i++) for (const [x, y, v] of [[-2.75 + i * 1.1, 4.1, 0], [-2.75 + i * 1.1, -4.1, 0], [4.1, -2.75 + i * 1.1, 1], [-4.1, -2.75 + i * 1.1, 1]]) B(v ? 1.5 : .5, v ? .5 : 1.5, .28, .08, gold, x, y, -.05);
    B(5.2, 5.2, .55, .22, MT('#cdd5de', { roughness: .24 }), 0, 0, .5); B(4.2, 4.2, .1, .05, MT('#a9b4c0', { roughness: .4 }), 0, 0, .78);
    pic(3.6, 3.6, (g) => { g.fillStyle = '#2b3440'; g.font = '700 42px Segoe UI'; g.textAlign = 'center'; g.fillText('CPU', 50, 64); }, 0, 0, .84, { lit: 1 }); for (const [x, y] of [[-3.1, 3.1], [3.1, 3.1], [3.1, -3.1]]) B(.55, .3, .25, .05, black, x, y, .38); S(.2, gold, -3.1, -3.1, .3);
  }, { a: -.3, b: -.42, c: .1 }],
  ai: [() => {
    const s = P('#eef2f7', { roughness: .22, clearcoat: 1 }); B(7.6, 5.6, 4, 1.7, s, 0, .5, 0); B(6.4, 3.9, .6, 1.2, P('#0c1220', { roughness: .08, clearcoat: 1 }), 0, .55, 1.85);
    for (const x of [-1.5, 1.5]) O(.6, .24, EM('#5ff0ff', 1.6), x, .85, 2.2, 0, 0, 0, Math.PI); O(.65, .15, EM('#5ff0ff', 1.3), 0, -.1, 2.2, 0, 0, Math.PI, Math.PI);
    for (const x of [-1, 1]) Y(.95, .95, .8, .25, P('#4d8dff'), x * 4.1, .5, 0, 0, 0, Math.PI / 2); Y(.16, .16, 1.4, .05, steel, 0, 3.8, 0); S(.55, EM('#ff5db0', 1.1), 0, 4.75, 0); Y(1.3, 1.7, .7, .2, gun, 0, -2.6, 0); B(5.2, 1.5, 3, .7, s, 0, -3.5, 0); S(.35, EM('#5dffb0', 1.3), 0, -3.4, 1.5, 1, 1, .4);
  }, { a: .16, b: -.42 }],
  'handy-links': [() => {
    const link = (m, x, rx) => { const p = []; for (let i = 0; i < 60; i++) { const t = i / 60 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); p.push([Math.sign(c) * Math.pow(Math.abs(c), .65) * 2.75, Math.sign(s) * Math.pow(Math.abs(s), .65) * 1.6, 0]); } const o = U(p, .64, m, true); o.position.x = x; o.rotation.x = rx; };
    link(MT('#dfe6ee', { roughness: .16 }), -2.05, .55); link(MT('#3d8dff', { roughness: .2 }), 2.05, -.75);
  }, { a: .25, b: -.2, c: .72 }],
  settings: [() => { gear(3.7, 9, 1.35, 1.1, MT('#aab4bf', { roughness: .26 }), -.9, .8, 0, chrome); gear(2.1, 8, .75, .9, MT('#7c8793', { roughness: .32 }), 3.05, -2.85, .2, steel); }],
  advanced: [() => X(BOLT, 1.3, .3, MT('#ffb81c', { roughness: .2, emissive: '#c46a00', emissiveIntensity: .35 })), { a: .1, b: -.5 }],
  rainmeter: [() => {
    monitor((g, w, h) => {
      wash(g, w, h, '#16244a', '#0b1430', '#0a1028'); const arc = (e, c, l) => { g.beginPath(); g.arc(34, 38, 19, 2.5, e); g.strokeStyle = c; g.lineWidth = l; g.lineCap = 'round'; g.stroke(); }; arc(6.9, '#27406f', 7); glow(g, '#5fd0ff', 5, () => arc(5.4, '#6fdcff', 7)); line(g, [[34, 38], [43, 27]], '#fff', 3.6);
      [12, 22, 16, 28].forEach((v, i) => rr(g, 62 + i * 8, 46 - v, 5.6, v, 1.5, ['#6fdcff', '#8d7bff', '#6fdcff', '#ff7ec8'][i]));
    }, { w: 8.6, h: 5.5, x: -.7, y: 1.3 });
    turned([[0, 2.5], [.12, 2.2], [.5, 1.35], [1.15, .2], [1.5, -.8], [1.28, -1.75], [.65, -2.25], [0, -2.35]], P('#2b98ff', { roughness: .04, clearcoat: 1, emissive: '#0a3fae', emissiveIntensity: .3 }), 3.6, -1.9, 1.4);
  }],
  remote: [() => {
    monitor((g, w, h) => { blueScreen(g, w, h); for (const [r, a] of [[11, 1], [21, .85], [31, .7]]) { g.beginPath(); g.arc(30, 48, r, -1.45, -.12); g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 6; g.lineCap = 'round'; g.stroke(); } g.beginPath(); g.arc(30, 48, 5, 0, 7); g.fillStyle = '#fff'; g.fill(); }, { w: 8.4, h: 5.4, x: -.8, y: 1.3 });
    B(2.7, 5, .5, .4, black, 3.6, -1.6, 1.5); B(2.72, 5.02, .3, .4, steel, 3.6, -1.6, 1.42); pic(2.35, 4.6, (g, w, h) => { wash(g, w, h, '#3ff0c8', '#0f9f8c', '#0a5a78'); rr(g, 34, 6, 32, 8, 4, '#041016'); for (let i = 0; i < 6; i++) rr(g, 13 + (i % 3) * 27, 118 + Math.floor(i / 3) * 29, 20, 20, 5, 'rgba(255,255,255,.85)'); }, 3.6, -1.6, 1.76);
  }],
  // a horseshoe magnet pulling a glowing arrow down into a tray
  torrent: [() => {
    const m = P('#e8263a', { roughness: .16, clearcoat: 1 }); U([[-3, 4.1, 0], [-3, 1.6, 0], [-2.1, -.55, 0], [0, -1.4, 0], [2.1, -.55, 0], [3, 1.6, 0], [3, 4.1, 0]].map(([x, y, z]) => [x, 3.1 - y, z]), 1.08, m);
    for (const s of [-1, 1]) Y(1.12, 1.12, 1.5, .16, chrome, s * 3, -1.55, 0);
    X('M19 4H29V22H37L24 37L11 22H19z', 1.1, .16, EM('#35e08a', 1.15), 0, -.55, .1, .62);
    B(9.6, 1.1, 4.2, .32, P('#243a5e', { roughness: .25, clearcoat: 1 }), 0, -4.35, 0); B(7.6, .16, .1, .04, EM('#58d8ff', 1.4), 0, -4.3, 2.14);
  }],
  notifications: [() => {
    turned([[0, 3.9], [.75, 3.75], [1.7, 3], [2.25, 1.6], [2.45, -.4], [2.95, -1.7], [3.85, -2.55], [3.95, -2.9], [3.6, -3.05], [0, -3.05]], MT('#ffbe32', { roughness: .16 })); O(3.75, .2, gold, 0, -2.75, 0, Math.PI / 2); S(1, brass, 0, -3.5, 0); O(.62, .22, gold, 0, 4.25, 0);
    S(1.5, P('#f0302f', { roughness: .15, clearcoat: 1 }), 2.5, 3, 1.9, 1, 1, .55); B(.38, 1.15, .2, .1, white, 2.5, 3.2, 2.75); S(.22, white, 2.5, 2.25, 2.68);
  }, { a: .14, b: -.2, c: -.1 }],
  trophies: [() => {
    turned([[0, 4.2], [2.75, 4.2], [2.95, 4.05], [2.9, 3], [2.55, 1.1], [1.6, -.5], [.62, -1.2], [.42, -1.9], [.75, -2.4], [1.5, -2.65], [1.5, -2.8], [0, -2.8]], gold); for (const s of [-1, 1]) U([[s * 2.6, 3.4, 0], [s * 4.3, 3.5, 0], [s * 4.5, 2.1, 0], [s * 3.5, .7, 0], [s * 2, .1, 0]], .3, gold);
    B(4, 1.9, 4, .25, wood, 0, -3.8, 0); B(2.3, 1, .15, .06, brass, 0, -3.8, 2.02); X(STAR4, .3, .1, MT('#fff0c0', { roughness: .1 }), 0, 1.9, 2.75, .28);
  }],
  about: [() => {
    const c = P('#1667c9', { roughness: .4 }); for (const z of [1, -1]) B(6.9, 8.6, .32, .16, c, .1, 0, z); B(.6, 8.6, 2.3, .28, c, -3.2, 0, 0); B(6.5, 8.2, 1.7, .05, FL('#f4efe2'), .1, 0, 0); for (let i = 0; i < 7; i++) B(6.52, 8.22, .02, .005, FL('#cfc6b0'), .1, 0, -.75 + i * .25);
    O(2, .17, gold, .3, .6, 1.2); S(.42, gold, .3, 1.55, 1.2, 1, 1, .6); B(.65, 1.7, .3, .14, gold, .3, .1, 1.2); for (const y of [-3.4, 3.7]) B(5.4, .12, .05, .02, gold, .3, y, 1.18); B(.8, 2.6, .08, .02, red, 2, -4.3, .3);
  }, { a: .22, b: -.55 }],

  /* Windows settings and the buttons under the menu */
  's-deskapp': [() => monitor((g, w, h) => { blueScreen(g, w, h); p2(g, 'M24 12C19 8 11 8 5 10V38C11 36 19 36 24 40C29 36 37 36 43 38V10C37 8 29 8 24 12z', '#fff', 1.15, 22.5, 2); line(g, [[50.1, 16], [50.1, 47]], '#7d9fd8', 1.8); for (let i = 0; i < 3; i++) { line(g, [[33, 21 + i * 7], [45, 22 + i * 7]], '#9db6de', 2.2); line(g, [[55, 22 + i * 7], [67, 21 + i * 7]], '#9db6de', 2.2); } })],
  's-system': [() => {
    monitor(blueScreen, { w: 7, h: 4.8, x: -1.4, y: .6 }); B(3, 7.6, 3.4, .3, dark, 3.4, .1, -.6); B(2.4, 7, .1, .05, black, 3.4, .1, 1.12);
    for (const y of [1.9, -.2, -2.3]) { O(.78, .1, EM('#58c8ff', 1.4), 3.4, y, 1.2); Z(.3, .1, .03, steel, 3.4, y, 1.2); for (let i = 0; i < 5; i++) { const t = i / 5 * 6.28; B(.5, .16, .05, .02, gun, 3.4 + Math.cos(t) * .42, y + Math.sin(t) * .42, 1.19, 0, 0, t + .4); } } S(.14, EM('#5dffb0', 1.6), 3.4, 3.2, 1.2);
  }],
  's-boot': [() => { Z(4.6, 1.2, .35, steel, 0, 0, -.1); Z(4.1, 1.2, .4, P('#1fa548', { roughness: .18, clearcoat: 1 }), 0, 0, .3); O(1.9, .36, white, 0, -.15, .95, 0, 0, Math.PI / 2 + .62, Math.PI * 2 - 1.24); B(.7, 2.4, .6, .3, white, 0, 1.5, .95); }],
  's-display': [() => monitor((g, w, h) => { wash(g, w, h, '#45a8ff', '#1f63d8', '#143a9a'); glow(g, '#ffe27a', 9, () => { g.beginPath(); g.arc(50, 30, 12, 0, 7); g.fillStyle = '#ffd83d'; g.fill(); for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; line(g, [[50 + Math.cos(t) * 17, 30 + Math.sin(t) * 17], [50 + Math.cos(t) * 23, 30 + Math.sin(t) * 23]], '#ffd83d', 4); } }); })],
  's-sound': [() => {
    B(4.6, 9, 3.4, .5, P('#2b323d', { roughness: .5 }), -1.4, 0, 0); for (const [y, r] of [[-1.5, 1.8], [2.5, 1.05]]) { Z(r, .25, .08, steel, -1.4, y, 1.72); Z(r * .86, .3, .1, rubber, -1.4, y, 1.76); S(r * .4, MT('#8d98a5', { roughness: .25 }), -1.4, y, 1.85, 1, 1, .5); O(r * .66, .1, dark, -1.4, y, 1.92); }
    S(.12, EM('#58c8ff', 1.6), .4, 3.9, 1.72); [[1.4, sky], [2.6, P('#2f8cf5')], [3.8, blue]].forEach(([r, m]) => O(r, .32, m, 1, -.2, .6, 0, 0, -.72, 1.44));
  }, { a: .14, b: -.3 }],
  's-power': [() => {
    part(() => { Y(2, 2, 8, .3, MT('#2c333d', { roughness: .3 }), 0, 0, 0); Y(2.04, 2.04, 5.3, .12, P('#28b850', { roughness: .15, clearcoat: 1 }), 0, -1, 0); Y(2.08, 2.08, .3, .08, gold, 0, 2, 0); Y(.85, .8, .7, .15, steel, 0, 4.25, 0); }).rotation.z = -Math.PI / 2;
    X(BOLT, .5, .16, P('#ffd42a', { roughness: .15, emissive: '#c88a00', emissiveIntensity: .4 }), -.6, 0, 2.3, .6);
  }, { a: .22, b: -.3 }],
  's-network': [() => {
    B(8.6, 1.8, 4.6, .45, P('#2a313c'), 0, -3.2, 0); for (let i = 0; i < 4; i++) S(.2, EM(i < 3 ? '#5dffb0' : '#58c8ff', 1.8), -2.6 + i * .8, -3.2, 2.32); for (const x of [-3.5, 3.5]) Y(.26, .22, 4.6, .1, black, x, -.3, -1.5, 0, 0, x < 0 ? .12 : -.12);
    S(.6, sky, 0, -.9, 0); [[1.7, sky], [3.1, P('#2f8cf5')], [4.5, blue]].forEach(([r, m]) => O(r, .38, m, 0, -.9, 0, 0, 0, Math.PI / 4, Math.PI / 2));
  }],
  's-devices': [() => {
    S(3, P('#eef1f5', { roughness: .25, clearcoat: .8 }), -1, 0, 0, .95, 1.5, .62); Y(.42, .42, .5, .2, rubber, -1, 2.35, 1.6, 0, 0, Math.PI / 2); O(.62, .08, EM('#58c8ff', 1.3), -1, 2.35, 1.52, -.5); B(.08, 2, .2, .03, gun, -1, 3.7, .85, -.62);
    Z(1.9, .5, .15, P('#1668e8', { roughness: .2, clearcoat: 1 }), 2.6, -2.7, 2); for (const [x0, y0, x1, y1] of [[0, 1.15, 0, -1.15], [0, 1.15, .6, .58], [.6, .58, -.6, -.55], [.6, -.58, -.6, .55], [0, -1.15, .6, -.58]]) U([[2.6 + x0, -2.7 + y0, 2.3], [2.6 + (x0 + x1) / 2, -2.7 + (y0 + y1) / 2, 2.3], [2.6 + x1, -2.7 + y1, 2.3]], .11, white);
  }, { a: .1, b: -.22 }],
  's-pagefile': [() => {
    B(10, 3.6, .35, .12, P('#157a3a', { roughness: .45 }), 0, .3, 0); for (let i = 0; i < 6; i++) { B(1.2, 1.9, .35, .08, black, -3.95 + i * 1.58, .7, .28); B(.8, .1, .02, .005, steel, -3.95 + i * 1.58, 1.1, .46); }
    for (let i = 0; i < 22; i++) if (i !== 9) B(.28, .8, .4, .03, gold, -4.62 + i * .44, -1.35, 0); B(9.4, .24, .4, .06, P('#0f5f2c'), 0, 1.95, 0);
  }, { a: -.1, b: -.3, c: .3 }],
  's-security': [() => { X(SHIELD, .9, .3, MT('#dfe6ee', { roughness: .2 }), 0, 0, -.1, 1.02); X(SHIELD, .9, .3, P('#1a6fe8', { roughness: .16, clearcoat: 1 }), 0, 0, .25, .84); B(2.3, .9, .5, .25, white, -1.45, -.7, 1.05, 0, 0, -.785); B(4.5, .9, .5, .25, white, .72, .1, 1.05, 0, 0, .785); }],
  's-firewall': [() => {
    const m = [FL('#c4482a'), FL('#b23b22'), FL('#d2573a')]; B(9.3, 4.5, 1.5, .05, FL('#d9cfc2'), 0, -2.4, 0);
    for (let r = 0; r < 4; r++) for (let c = -1; c < 4; c++) { const x0 = -4.7 + c * 2.63 + (r % 2 ? 1.3 : 0), a = Math.max(-4.75, x0), b = Math.min(4.75, x0 + 2.5); if (b - a > .3) B(b - a, .98, 1.75, .1, m[(r * 2 + c + 5) % 3], (a + b) / 2, -4.1 + r * 1.13, 0); }
    X('M24 2C27 10 36 14 36 27A12 12 0 0 1 12 27C12 21 15 18 17 13C19 16 20 17 21 18C23 14 24 9 24 2z', 1, .3, P('#ff7a14', { emissive: '#e04a00', emissiveIntensity: .55, roughness: .2 }), 0, 2.2, .2, .8); X('M24 16C26 22 31 24 31 31A7 7 0 0 1 17 31C17 27 19 25 20.5 22C21.5 24 22 24 22.5 25C23.5 22 24 20 24 16z', .5, .2, EM('#ffd23a', 1.1), 0, 1.75, 1, .8);
  }],
  's-bitlocker': [() => {
    U([[-2.2, 0, 0], [-2.2, 2.4, 0], [-1.6, 3.9, 0], [0, 4.5, 0], [1.6, 3.9, 0], [2.2, 2.4, 0], [2.2, 0, 0]], .55, chrome); B(7.4, 5.8, 2.6, .7, MT('#ffb936', { roughness: .22 }), 0, -1.9, 0);
    Z(.85, .2, .06, gun, 0, -1.4, 1.3); B(.6, 1.7, .2, .09, gun, 0, -2.4, 1.3); for (const [x, y] of [[-3, .3], [3, .3], [-3, -4.1], [3, -4.1]]) screw(x, y, 1.3);
  }],
  's-gear': [() => { gear(4.7, 10, 1.6, 1.3, MT('#9aa5b1', { roughness: .25 }), 0, 0, 0, chrome); O(1.75, .16, brass, 0, 0, .8); for (let i = 0; i < 5; i++) { const t = i / 5 * 6.283 + .3; screw(Math.cos(t) * 2.4, Math.sin(t) * 2.4, .78, .26); } }],
  's-bug': [() => {                                        // the light bulb: ideas, changes and bugs
    turned([[0, 4.4], [1.3, 4.2], [2.55, 3.3], [3.05, 2], [2.85, .6], [2.05, -.7], [1.5, -1.7], [1.42, -2.2], [0, -2.2]], P('#ffd546', { roughness: .05, clearcoat: 1, emissive: '#ffae12', emissiveIntensity: .6 }));
    U([[-.7, -1.6, 2], [-.9, .8, 2.75], [-.3, 1.7, 3], [0, .8, 3.05], [.3, 1.7, 3], [.9, .8, 2.75], [.7, -1.6, 2]], .13, EM('#fffbe0', 1.6)); for (let i = 0; i < 4; i++) Y(1.5 - i * .08, 1.5 - i * .08, .46, .2, steel, 0, -2.45 - i * .48, 0); Y(.6, .9, .5, .15, black, 0, -4.4, 0);
  }, { a: .1, b: -.2, c: -.12 }],
  's-looks': [() => {
    B(9.4, 7, .8, .39, wood, 0, 0, 0); B(8.2, 5.8, .84, .3, P('#fdf3f7'), 0, 0, .03); pic(7.9, 5.5, (g, w, h) => wash(g, w, h, '#ffd6ea', '#b79cff', '#6fc6ff'), 0, 0, .46, { lit: 1 });
    for (const s of [-1, 1]) X(s < 0 ? 'M24 24L8 13C5 12 4 14 4 17V31C4 34 5 36 8 35z' : 'M24 24L40 13C43 12 44 14 44 17V31C44 34 43 36 40 35z', .7, .3, red, 0, 0, .95, .72); S(.85, P('#b81c22', { roughness: .2 }), 0, 0, 1.3, .9, 1, .7);
  }],
  's-personal': [() => {
    X('M24 5C36 5 45 13 45 23C45 31 38 32 33 31C29 30 27 33 29 37C30 41 27 43 23 43C11 43 3 34 3 24C3 13 12 5 24 5z', .6, .22, wood, 0, 0, 0); for (const [x, y, c] of [[-2.6, .9, '#e2332f'], [-1, 2.8, '#ffc21a'], [1.4, 2.8, '#27ab4a'], [3.1, 1.2, '#1f74e8'], [-2.4, -1.5, '#8246e0']]) S(.9, P(c, { roughness: .1, clearcoat: 1 }), x, y, .5, 1, .9, .42);
    const e = part(() => { Y(.14, .28, 5, .1, orange, 0, -1.6, 0); Y(.3, .26, 1.1, .05, steel, 0, 1.4, 0); turned([[0, 2.3], [.2, 1.6], [.36, .9], [.3, 0], [0, 0]], P('#1f74e8'), 0, 1.9, 0); }); e.position.set(1.7, -1.4, 1.2); e.rotation.set(.1, 0, -.7);
  }, { a: .05, b: -.3 }],
  's-startup': [() => {
    Y(1.75, 1.42, 2.9, .05, P('#f2f5f9', { roughness: .16, clearcoat: 1 }), 0, 1.35, 0); turned([[0, .1], [1.74, .1], [1.75, 0], [1.6, -1.8], [1.15, -2.8], [0, -2.8]], P('#f2f5f9', { roughness: .16, clearcoat: 1 })); turned([[0, 5.15], [.74, 4.4], [1.16, 3.6], [1.46, 2.85], [1.46, 2.8], [0, 2.8]], red); Z(.9, .4, .1, steel, 0, .9, 1.6); S(.66, P('#1f74e8', { roughness: .04, clearcoat: 1 }), 0, .9, 1.7, 1, 1, .5);
    for (const a of [.35, 2.44, 4.54]) { const f = X('M24 14C32 18 37 25 37 36L30 32H24z', .3, .1, red, 0, 0, 0, .95); f.geometry.translate(1.35, -.8, 0); f.rotation.y = a; } Y(1.15, .8, .7, .1, gun, 0, -3.1, 0);
    turned([[0, -3.2], [.85, -3.4], [.95, -4], [.5, -5.1], [0, -6]], P('#ff8a1c', { emissive: '#ff5a00', emissiveIntensity: 1 })); turned([[0, -3.3], [.5, -3.6], [.45, -4.2], [0, -5]], EM('#fff0a0', 1.5), 0, 0, .55);
  }, { a: .1, b: -.2, c: -.6 }],
  's-apps': [() => [[blue, -1, 1, () => X(TRI, .3, .1, white, -2.45, 2.4, .85, .32)], [orange, 1, 1, () => NOTE(white, .62, 2.1, 2.45, .85)], [green, -1, -1, () => { B(1.1, .45, .3, .12, white, -2.95, -2.65, .85, 0, 0, -.785); B(2.1, .45, .3, .12, white, -1.95, -2.3, .85, 0, 0, .785); }], [purple, 1, -1, () => X(STAR4, .3, .1, white, 2.4, -2.4, .85, .34)]].forEach(([m, x, y, f]) => { B(4.4, 4.4, 1.3, .64, m, x * 2.4, y * 2.4, 0); f(); })],
  's-features': [() => { const m = P('#1487f0', { roughness: .1, clearcoat: 1, metalness: .15 }); for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) B(4.1, 4.1, .9, .22, m, x * 2.2 - .4, y * 2.2 + .4, 0); Z(1.9, .7, .2, black, 3.2, -3.2, 1); B(2, .55, .4, .15, gold, 3.2, -3.2, 1.45); B(.55, 2, .4, .15, gold, 3.2, -3.2, 1.45); }],
  's-ctxmenu': [() => { B(6.6, 8.6, .5, .24, white, 1.4, .1, 0); B(5.6, 1.25, .3, .14, blue, 1.4, 2.7, .28); [4.8, 3.9, 4.8, 3.2].forEach((w, i) => B(w, .42, .2, .09, P('#a3afbd'), 1.4 - (4.8 - w) / 2, 1.05 - i * 1.2, .26)); X(MOUSE, .7, .18, P('#ffffff', { roughness: .15 }), -2.2, -.3, 1.5, .78); X(MOUSE, .6, .1, black, -2.2, -.3, 1.3, .92); }],
  's-update': [() => [[MT('#2f86ff', { roughness: .18 }), 0], [MT('#53c4ff', { roughness: .18 }), Math.PI]].forEach(([m, a]) => { part(() => { const t = 2.5; O(3.3, .66, m, 0, 0, 0, 0, 0, .3, t - .3); cone(1.55, 2.2, m, Math.cos(t + .28) * 3.4, Math.sin(t + .28) * 3.4, 0, 0, 0, t + .22); }).rotation.z = a; }), { a: .22, b: -.4 }],
  's-privacy': [() => {
    S(3.6, P('#fbfcfe', { roughness: .08, clearcoat: 1 }), 0, 0, 0); Z(1.95, .5, .08, P('#0f8f84', { roughness: .2 }), 0, 0, 3.05); O(1.35, .5, P('#28c9b0', { roughness: .15 }), 0, 0, 3.12); S(.95, P('#05080c', { roughness: .03, clearcoat: 1 }), 0, 0, 3.25, 1, 1, .4); S(.34, EM('#fff', 1.6), -.5, .6, 3.65, 1, 1, .4);
    const lid = P('#e9a98a', { roughness: .5, side: T.DoubleSide }); for (const [a, b] of [[0, .92], [Math.PI - .8, .8]]) put(new T.SphereGeometry(3.85, 96, 48, 0, Math.PI * 2, a, b), lid);
  }, { a: .05, b: -.12 }],

  /* My files */
  'f-dir': [() => folder('#f7b92e', label)],
  'f-pc': [() => monitor((g, w, h) => { blueScreen(g, w, h); for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) rr(g, 35 + x * 15.6, 14 + y * 15.6, 14.4, 14.4, 1.4, '#fff'); })],
  'f-desktop': [() => monitor((g, w, h) => { blueScreen(g, w, h); [['#ffcf3a', 7], ['#ff6fae', 22], ['#58e0a0', 37]].forEach(([c, y]) => rr(g, 8, y, 12, 12, 2.5, c)); g.fillStyle = 'rgba(8,14,30,.75)'; g.fillRect(0, h - 9, w, 9); for (let i = 0; i < 5; i++) rr(g, 32 + i * 7.6, h - 7.2, 5.4, 5.4, 1.2, ['#58b8ff', '#ffcf3a', '#ff6f6f', '#7be08a', '#c49bff'][i]); })],
  'f-drive': [() => {
    B(9.4, 6.4, 1.6, .5, MT('#c9d1da', { roughness: .28 }), 0, 0, 0); B(8, 3.4, .1, .05, P('#2a313b'), 0, .9, .8); pic(7.6, 3, (g) => { g.fillStyle = '#f3f6fa'; g.font = '700 20px Segoe UI'; g.fillText('SSD', 4, 26); rr(g, 58, 9, 36, 6, 2, '#38a0ff'); rr(g, 58, 21, 25, 6, 2, '#6b7c90'); }, 0, .9, .86, { lit: 1 });
    for (const [x, y] of [[-4.1, 2.65], [4.1, 2.65], [-4.1, -2.65], [4.1, -2.65]]) screw(x, y, .82, .24); S(.24, EM('#5dffb0', 1.9), 2.7, -1.9, .8); S(.24, EM('#58c8ff', 1.4), 1.9, -1.9, .8);
  }, { a: -.2, b: -.42, c: .1 }],
  'f-usb': [() => { B(3.1, 2.7, 1.2, .15, chrome, 0, 3.7, 0); for (const x of [-.7, .7]) B(.55, .7, .1, .03, black, x, 3.9, .6); B(4.4, 6.8, 1.9, .8, P('#1f74e8', { roughness: .2, clearcoat: 1 }), 0, -1, 0); B(2.6, 3.4, .1, .05, P('#0d3f96'), 0, -.6, .96); S(.24, EM('#7fe8ff', 1.8), 0, -3.2, .96, 1, 1, .5); O(.55, .17, steel, 0, -4.6, 0); }, { a: .1, b: -.4, c: -.5 }],
  'f-network': [() => {
    const c = cv(2048, 1024, (g, w, h) => {
      const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#2d8ff0'); l.addColorStop(1, '#0c4fb4'); g.fillStyle = l; g.fillRect(0, 0, w, h); g.fillStyle = '#35ab4c';
      const bl = (p) => { const m = (i) => { const [x, y] = p[i % p.length], [a, b] = p[(i + 1) % p.length]; return [(x + a) / 2, (y + b) / 2]; }; g.beginPath(); g.moveTo(...m(p.length - 1)); p.forEach((q, i) => g.quadraticCurveTo(...q, ...m(i))); g.fill(); };
      bl([[1330, 230], [1450, 170], [1600, 210], [1680, 330], [1600, 400], [1560, 520], [1470, 430], [1380, 400]]); bl([[1560, 540], [1680, 520], [1760, 620], [1700, 760], [1640, 860], [1590, 720]]); bl([[1880, 200], [2030, 170], [2044, 330], [1910, 370]]); bl([[1860, 420], [2040, 400], [2047, 700], [1960, 760], [1890, 600]]); bl([[2, 200], [260, 170], [420, 300], [300, 420], [60, 400]]);
      g.fillStyle = '#eaf4fb'; g.fillRect(0, 0, w, 60); g.fillRect(0, h - 70, w, 70);
    });
    put(new T.SphereGeometry(4.5, 96, 64), new T.MeshPhysicalMaterial({ map: tex(c), roughness: .25, clearcoat: 1, clearcoatRoughness: .08 })).rotation.y = 1.05; const w = MT('#e8f4ff', { roughness: .1 }); for (const a of [.3, 1.35, 2.4]) O(4.55, .05, w, 0, 0, 0, 0, a, 0); O(4.55, .05, w, 0, 0, 0, Math.PI / 2);
  }, { a: .2, b: -.2, c: .2 }],
  'f-bin': [() => {
    const m = MT('#aeb9c4', { roughness: .3 }); turned([[0, -4.4], [2.6, -4.4], [2.8, -4.2], [3.5, 2.6], [3.3, 2.6], [0, 2.4]], m); for (let i = 0; i < 16; i++) { const t = i / 16 * 6.283, r = B(.24, 6, .2, .08, steel, Math.sin(t) * 3.15, -.9, Math.cos(t) * 3.15); r.rotation.order = 'YXZ'; r.rotation.set(.1, t, 0); }
    O(3.5, .2, chrome, 0, 2.6, 0, Math.PI / 2); Y(3.8, 3.6, .55, .2, m, 0, 3.15, 0); U([[-1, 3.3, 0], [-.9, 4.5, 0], [.9, 4.5, 0], [1, 3.3, 0]], .24, chrome);
  }, { a: .3, b: -.2 }],
  'f-downloads': [() => folder('#2f86ee', () => X(ARROW, .3, .1, white, 0, 0, 0, .46))],
  'f-documents': [() => folder('#45aee8', () => { B(2.8, 3.6, .25, .12, white); for (let i = 0; i < 4; i++) B(i > 2 ? 1.2 : 2, .26, .1, .04, blue, i > 2 ? -.4 : 0, 1.1 - i * .7, .16); })],
  'f-pictures': [() => folder('#8a5be8', () => { B(4.2, 3.2, .25, .12, white); pic(3.7, 2.7, land, 0, 0, .14, { lit: 1 }); })],
  'f-music': [() => folder('#e8529a', () => NOTE(white, .95, -.3, 0, 0))],
  'f-videos': [() => folder('#e23b3b', () => { Z(1.85, .3, .1, white, 0, 0, 0); X(TRI, .2, .06, red, .1, 0, .25, .32); })],
  'f-games': [() => folder('#2faa4e', () => { X(PADG, .35, .12, white, 0, 0, 0, .5); B(.86, .26, .1, .04, dark, -1.05, .38, .3); B(.26, .86, .1, .04, dark, -1.05, .38, .3); S(.22, red, .9, .6, .3); S(.22, blue, 1.35, .15, .3); })],
  'f-phone': [() => folder('#14a08c', () => { B(2.1, 3.7, .3, .14, black); pic(1.85, 3.3, (g, w, h) => wash(g, w, h, '#6fd3ff', '#2b7fe0', '#5a3fc4'), 0, 0, .16); })],
  'f-camera': [() => folder('#f5892a', () => { const k = .76; B(5 * k, 3.2 * k, .7, .3, white, 0, 0, 0); B(1.7 * k, .8 * k, .6, .2, white, 0, 1.75 * k, 0); Z(1.25 * k, .5, .1, steel, 0, -.05, .4); Z(1.02 * k, .55, .1, black, 0, -.05, .47); S(.75 * k, P('#1d4fae', { roughness: .05, clearcoat: 1 }), 0, -.05, .7, 1, 1, .35); B(.7 * k, .35 * k, .1, .05, EM('#fff6d0', 1), 1.7 * k, 1.05 * k, .36); })],
  'f-shots': [() => folder('#1fa593', () => { for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { B(1.15, .36, .3, .1, white, x * 1.4, y * 1.35, 0); B(.36, 1.15, .3, .1, white, x * 1.8, y * .97, 0); } Z(.68, .3, .1, white, 0, 0, 0); })],
  'f-work': [() => folder('#9c6a3c', () => { B(4, 2.6, .5, .24, white, 0, -.2, 0); U([[-.8, 1, 0], [-.8, 1.6, 0], [.8, 1.6, 0], [.8, 1, 0]], .17, white); B(4, .16, .52, .04, P('#9c6a3c'), 0, -.1, .02); B(.7, .56, .6, .1, gold, 0, -.1, .02); })],
  'f-code': [() => folder('#3a4657', () => { chevrons(sky, 1.7, .42, 1.3, 0, .52, 0); })],
  'f-windows': [() => folder('#2b84ea', () => { for (const [i, j] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) B(1.65, 1.65, .3, .1, white, i * .9, j * .9, 0); })],
  'f-apps': [() => folder('#93a1b1', () => gear(2, 8, .65, .4, blue, 0, 0, 0))],
  'f-users': [() => folder('#e5589a', () => { S(.9, white, 0, 1, 0, 1, 1, .4); X('M8 40C8 28 15 24 24 24C33 24 40 28 40 40z', .3, .12, white, 0, .55, 0, .54); })],
  'f-cloud': [() => folder('#43acec', () => X(CLOUD, .4, .16, white, 0, .1, 0, .56))],
  'f-backup': [() => folder('#3aa844', () => { O(1.5, .24, white, 0, 0, 0, 0, 0, 2.7, 5); cone(.55, .85, white, -1.5, .4, 0, 0, 0, -2.75); B(.26, 1.15, .25, .1, white, 0, .42, 0); B(.95, .26, .25, .1, white, .35, 0, 0); })],
  'f-heart': [() => folder('#ea6aa8', () => X(HEART, .4, .2, white, 0, 0, 0, .48))],
  'f-home': [() => {
    const wall = P('#f5efe4', { roughness: .7, clearcoat: 0 }), rf = FL('#c2402c'); B(7, 5, 5, .15, wall, 0, -1.9, 0); X('M7 24.500L24 9L41 24.500z', 4.6, .02, wall, 0, .9, 0, .98);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) B(1.35, .24, 6.2, .08, rf, s * (.45 + i * .82), 3.85 - i * .74 + (i % 2) * .03, 0, 0, 0, s * -.735); B(.5, .5, 6.3, .2, rf, 0, 4.2, 0); B(1.1, 2.4, 1.1, .08, FL('#a8452f'), 2.6, 3.2, -.6);
    B(1.9, 3.1, .25, .12, wood, 0, -2.85, 2.55); S(.16, gold, .6, -2.9, 2.75); for (const x of [-2.35, 2.35]) { B(1.6, 1.7, .2, .08, white, x, -1.7, 2.5); pic(1.3, 1.4, (g, w, h) => { wash(g, w, h, '#8fd0ff', '#4a94e0', '#2a62b4'); line(g, [[50, 0], [50, h]], '#fff', 8); line(g, [[0, h / 2], [w, h / 2]], '#fff', 8); }, x, -1.7, 2.62); }
    B(8.8, .4, 6.6, .15, P('#4da44d', { roughness: .8 }), 0, -4.55, 0);
  }, { a: .24, b: -.5 }],
  'f-start': [() => X(STAR4, 1, .14, gold, 0, 0, 0, 1.05)],
  'f-search': [() => { part(() => { O(2.9, .42, chrome, 0, 1.6, 0); Z(2.75, .3, .12, GL('#c9ecff', { opacity: .6, emissive: '#5fb4ee', emissiveIntensity: .35 }), 0, 1.6, 0); Y(.42, .42, 1, .1, steel, 0, -1.8, 0); turned([[0, -2.2], [.62, -2.25], [.55, -3.4], [.72, -5], [.6, -5.9], [0, -6]], wood); }).rotation.z = .75; }, { a: .12, b: -.35 }],
  'f-img': [() => page('#8a5be8', () => { B(4.8, 4, .12, .05, white, 0, 0, 0); pic(4.6, 3.8, land, 0, 0, .08, { lit: 1 }); })],
  'f-vid': [() => page('#e23b3b', () => { B(4.8, 3.9, .3, .14, black); for (let i = 0; i < 5; i++) for (const y of [1.5, -1.5]) B(.55, .45, .1, .04, white, -1.8 + i * .9, y, .14); X(TRI, .2, .06, white, 0, 0, .2, .32); })],
  'f-aud': [() => page('#1f74e8', (m) => NOTE(m, 1.05, -.4, 0, .15))],
  'f-doc': [() => page('#2b7ce8', (m) => [4.2, 4.6, 4.6, 4.6, 4.6, 2.8].forEach((w, i) => B(w, .34, .12, .05, i ? P('#8ea6c4') : m, (w - 4.6) / 2, 1.9 - i * .78, .04)))],
  'f-sheet': [() => page('#1f9d4c', (m) => { B(4.9, 4.2, .2, .09, m); for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) B(1.4, .82, .12, .05, r ? white : P('#bfe8cc'), -1.55 + c * 1.55, 1.42 - r * .95, .1); })],
  'f-slide': [() => page('#f07a24', (m) => { Z(2.05, .4, .12, m, 0, 0, .1); const s = new T.Shape(); s.moveTo(0, 0); s.absarc(0, 0, 2.1, 0, Math.PI / 2); s.lineTo(0, 0); X(s, .5, .06, P('#ffc75a'), .22, .22, .16); })],
  'f-code2': [() => page('#2a3444', () => { chevrons(blue, 1.75, .48, 1.55, 0, .55, .1); B(.46, 3, .25, .12, pink, 0, 0, .1, 0, 0, -.28); })],
  'f-zip': [() => page('#e8a81e', () => { for (let i = 0; i < 8; i++) B(.7, .32, .3, .06, brass, i % 2 ? .36 : -.36, 4.1 - i * .5, .05); B(1.4, 1.5, .4, .19, steel, 0, -.3, .15); B(1, 2, .25, .12, chrome, 0, -1.7, .2); B(.42, .8, .3, .14, gun, 0, -2, .22); })],
  'f-app': [() => page('#8246e0', (m) => gear(2.3, 9, .75, .5, m, 0, 0, .15, steel))],
  'f-font': [() => page('#e5589a', () => pic(5, 5, (g) => { g.fillStyle = '#222b38'; g.font = '700 78px Georgia'; g.textAlign = 'center'; g.fillText('Aa', 50, 74); }, 0, 0, .03, { lit: 1 }))],
  'f-3d': [() => page('#12a992', () => B(2.8, 2.8, 2.8, .18, teal, 0, 0, 1.4, .62, .785, 0))],
  'f-file': [() => page('#8d9bab', () => [4.2, 4.2, 4.2, 2.6].forEach((w, i) => B(w, .3, .1, .04, P('#b3bfcc'), (w - 4.2) / 2, 1.5 - i * .85, .04)))],
  'f-pdf': [() => page('#d92b2b', () => { B(5.6, 2.3, .3, .14, red, 0, .2, .1); pic(5.2, 2.1, (g) => { g.fillStyle = '#fff'; g.font = '800 38px Segoe UI'; g.textAlign = 'center'; g.fillText('PDF', 50, 34); }, 0, .2, .27, { lit: 1 }); })],

  /* the book, shut: the close-the-book button */
  'book-shut': [() => {
    const c = P('#5b2a9e', { roughness: .34 }), e = MT('#ffc64a', { roughness: .2 }); for (const y of [1.1, -1.1]) B(9.4, .42, 6.8, .2, c, 0, y, 0); B(.7, 2.6, 6.8, .34, c, -4.6, 0, 0); B(9, 1.9, 6.4, .05, FL('#f4efe2'), .1, 0, 0); for (let i = 0; i < 8; i++) B(9.03, .025, 6.43, .006, FL('#cfc6b0'), .1, -.85 + i * .24, 0);
    for (const z of [-2.9, 2.9]) B(7.8, .06, .16, .02, e, .3, 1.33, z); for (const x of [-3.6, 4.1]) B(.16, .06, 5.9, .02, e, x, 1.33, 0); O(1.35, .16, e, .3, 1.35, 0, Math.PI / 2); B(1.1, .1, 2.4, .02, red, 2.8, -.2, 3.6); for (const z of [3.1, -3.1]) B(.9, .6, .9, .15, e, 4.4, 1.1, z);
  }, { a: .6, b: -.6 }]
};

/* the drives: a slab in each colour, and what is in it as a sign of its own (same camera, so they lie on top of each other) */
const ghost = new T.MeshBasicMaterial({ colorWrite: false }), DV = { a: -.12, b: -.3, c: .05 };
const slab = (c) => { const g = c === null, m = (x) => (g ? ghost : x); B(9.6, 8, 1.7, .8, m(P('#39434f', { roughness: .4 })), 0, 0, 0); B(9.3, 7.7, 1.72, .7, m(gun), 0, 0, 0); B(8.2, 5, .5, .24, m(P(c || '#000', { roughness: .14, clearcoat: 1 })), 0, .9, .8); if (!g) { B(4, .5, .2, .09, P(c), -2, -2.7, .85); S(.26, EM('#5dffb0', 1.8), 3.3, -2.7, .86); S(.2, EM('#8fa3b8', .7), 2.3, -2.7, .86); } };
for (const [n, c] of Object.entries({ blue: '#1f74e8', purple: '#8246e0', teal: '#12a992', orange: '#ff8420', pink: '#ec5698', green: '#27ab4a', red: '#e2332f', sky: '#46b4f2' })) I['d-' + n] = [() => slab(c), DV];
const sign = (f) => [() => { slab(null); part(f).position.set(0, .9, 1.2); }, DV];
Object.assign(I, {
  'ds-sys': sign(() => { for (const [i, j] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) B(1.7, 1.7, .3, .1, white, i * .94, j * .94, 0); }), 'ds-nvme': sign(() => X(BOLT, .35, .1, white, 0, 0, 0, .46)),
  'ds-ssd': sign(() => { B(3.4, 3.4, .4, .18, white, 0, 0, 0); B(1.8, 1.8, .2, .08, dark, 0, 0, .2); for (let i = -1; i < 2; i++) for (const s of [-1, 1]) { B(.34, .6, .25, .08, white, i, s * 1.9, 0); B(.6, .34, .25, .08, white, s * 1.9, i, 0); } }),
  'ds-hdd': sign(() => { Z(2.1, .3, .1, chrome, 0, 0, 0); O(1.3, .05, gun, 0, 0, .17); Z(.6, .25, .08, dark, 0, 0, .15); B(2.6, .3, .2, .09, steel, 1.75, -1.1, .3, 0, 0, -.62); Z(.4, .3, .08, steel, 2.75, -1.8, .3); }),
  'ds-cd': sign(() => { Z(2.15, .14, .05, P('#eef4fb', { iridescence: 1, iridescenceIOR: 1.7, metalness: .6, roughness: .12 }), 0, 0, 0); Z(.7, .2, .05, chrome, 0, 0, .05); Z(.3, .24, .05, black, 0, 0, .08); }),
  'ds-net': sign(() => { B(2, 1.4, .35, .14, white, 0, 1.3, 0); for (const x of [-2.3, 0, 2.3]) { B(1.6, 1.2, .35, .14, white, x, -1.4, 0); B(.2, 1, .2, .06, white, x, -.5, -.05); } B(4.8, .2, .2, .06, white, 0, 0, -.05); B(.2, .8, .2, .06, white, 0, .4, -.05); })
});

const names = Object.keys(I); window.names = names;
window.show = (list = names, px = 104) => { const g = document.getElementById('g'); g.innerHTML = ''; const bad = []; for (const n of list) { try { const im = new Image(); im.style.width = im.style.height = px + 'px'; im.src = shoot(I[n]).toDataURL('image/png'); const d = document.createElement('div'); d.append(im, document.createElement('br'), n); g.append(d); } catch (e) { bad.push(n + ': ' + e.message); } } return bad; };
window.bake = async (list = names) => { let sum = 0; for (const n of list) { const b = await new Promise((r) => shoot(I[n]).toBlob(r, 'image/webp', .92)); sum += b.size; await fetch('/' + n + '.webp', { method: 'POST', body: b }); } return [list.length, sum]; };
window.ready = true;
