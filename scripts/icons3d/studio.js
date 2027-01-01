// THE WINDOWS BOOK: the 3D icons, part 1: the studio (light, materials, shapes, camera). The models are in icons.js.
import * as T from '/three/three.module.min.js';
import { RoomEnvironment } from '/three/RoomEnvironment.js';
import { RoundedBoxGeometry } from '/three/RoundedBoxGeometry.js';
export { T };

const SIZE = 1024, OUT = 256;
const R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
R.setSize(SIZE, SIZE, false); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.NeutralToneMapping || T.ACESFilmicToneMapping; R.toneMappingExposure = 1.02;
const scene = new T.Scene(), pm = new T.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = .62;
const key = new T.DirectionalLight('#fff4e4', 2.7); key.position.set(-7, 12, 11); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -.0006; key.shadow.normalBias = .03;
Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
const rim = new T.DirectionalLight('#a9ccff', 1.5); rim.position.set(9, 5, -6); const fill = new T.DirectionalLight('#ffffff', .45); fill.position.set(6, -3, 9);
scene.add(key, rim, fill);

/* ---------- materials ---------- */
export const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
export const tex = (c, srgb = true) => { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 16; return t; };
const noise = (() => { const t = tex(cv(256, 256, (g, w, h) => { const d = g.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { const v = 110 + Math.random() * 90; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }), false); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(.35, .35); return t; })();
export const P = (c, o = {}) => new T.MeshPhysicalMaterial({ color: c, roughness: .38, metalness: 0, clearcoat: .55, clearcoatRoughness: .22, ...o });                 // painted plastic
export const MT = (c, o = {}) => new T.MeshPhysicalMaterial({ color: c, roughness: .3, metalness: .92, envMap: scene.environment, envMapIntensity: 1.35, bumpMap: noise, bumpScale: .12, ...o });                              // metal
export const FL = (c, o = {}) => new T.MeshPhysicalMaterial({ color: c, roughness: .8, bumpMap: noise, bumpScale: .5, ...o });                                             // paper, wood, brick
export const GL = (c, o = {}) => new T.MeshPhysicalMaterial({ color: c, roughness: .06, metalness: 0, clearcoat: 1, clearcoatRoughness: .03, transparent: true, opacity: .45, ...o });   // glass
export const EM = (c, k = 1.3) => new T.MeshStandardMaterial({ color: '#000', emissive: c, emissiveIntensity: k, roughness: .4 });                                             // light

/* ---------- shapes: everything is about 10 units wide ---------- */
let G = new T.Group();
export const into = (g, f) => { const keep = G; G = g; f(); G = keep; return g; };            // build a part of its own
export const part = (f) => { const g = new T.Group(); into(g, f); G.add(g); return g; };
export const put = (g, m, x = 0, y = 0, z = 0, a = 0, b = 0, c = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(a, b, c); o.castShadow = o.receiveShadow = true; G.add(o); return o; };
export const B = (w, h, d, r, m, ...p) => put(new RoundedBoxGeometry(w, h, d, 6, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001)), m, ...p);
const lathe = (r1, r2, h, b) => { const p = [new T.Vector2(0, -h / 2)]; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; p.push(new T.Vector2(r1 - b + Math.sin(a) * b, -h / 2 + b - Math.cos(a) * b)); } for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; p.push(new T.Vector2(r2 - b + Math.cos(a) * b, h / 2 - b + Math.sin(a) * b)); } p.push(new T.Vector2(0, h / 2)); return new T.LatheGeometry(p, 96); };
export const Y = (r1, r2, h, b, m, ...p) => put(lathe(r1, r2, h, b), m, ...p);                               // a round part standing up
export const Z = (r, h, b, m, x, y, z = 0) => put(lathe(r, r, h, b), m, x, y, z, Math.PI / 2);               // a round part facing you
export const S = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = put(new T.SphereGeometry(r, 64, 48), m, x, y, z); o.scale.set(sx, sy, sz); return o; };
export const O = (r, t, m, x, y, z, a = 0, b = 0, c = 0, arc = Math.PI * 2) => put(new T.TorusGeometry(r, t, 32, 128, arc), m, x, y, z, a, b, c);
export const U = (pts, r, m, closed = false) => put(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)), closed, 'centripetal'), 200, r, 24, closed), m);
export const turned = (pts, m, ...p) => put(new T.LatheGeometry(new T.SplineCurve(pts.map((q) => new T.Vector2(...q))).getPoints(120), 128), m, ...p);
export const cone = (r, h, m, ...p) => put(new T.ConeGeometry(r, h, 64), m, ...p);
// a drawing (the 48 × 48 grid of the painted icons) cut out of thick material
const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
const pts = (d) => {
  if (!/[a-z]/.test(d.replace(/z/g, '')) && !/[ACQST]/.test(d)) { let x = 0, y = 0; return [...d.matchAll(/([MLHV])([^MLHVz]*)/g)].flatMap(([, c, n]) => { const a = n.match(/-?[\d.]+/g).map(Number), o = []; if (c === 'H') a.forEach((v) => o.push([x = v, y])); else if (c === 'V') a.forEach((v) => o.push([x, y = v])); else for (let i = 0; i < a.length; i += 2) o.push([x = a[i], y = a[i + 1]]); return o; }).map(([a, b]) => new T.Vector2((a - 24) * 10 / 48, (24 - b) * 10 / 48)); }   // straight lines: their exact corners
  svgEl.setAttribute('d', d); const L = svgEl.getTotalLength(), n = Math.max(24, Math.ceil(L / .22)), out = []; for (let i = 0; i < n; i++) { const p = svgEl.getPointAtLength(L * i / n); out.push(new T.Vector2((p.x - 24) * 10 / 48, (24 - p.y) * 10 / 48)); } return out; };
const shape = (d, holes = []) => { const s = new T.Shape(pts(d)); for (const h of holes) s.holes.push(new T.Path(Array.isArray(h) ? h : pts(h))); return s; };
export const X = (d, depth, bev, m, x = 0, y = 0, z = 0, k = 1, holes = []) => { const g = new T.ExtrudeGeometry(d instanceof T.Shape ? d : shape(d, holes), { depth, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 5, curveSegments: 40 }); g.translate(0, 0, -depth / 2); const o = put(g, m, x, y, z); o.scale.set(k, k, 1); return o; };
export const circ = (r, x = 0, y = 0, n = 90) => Array.from({ length: n }, (_, i) => new T.Vector2(x + Math.cos(i / n * 6.28319) * r, y + Math.sin(i / n * 6.28319) * r));
const gearS = (r, n, hole) => { const p = []; for (let i = 0; i < n; i++) for (const [a, k] of [[-.27, .8], [-.17, 1], [.17, 1], [.27, .8]]) { const t = (i + a) / n * Math.PI * 2 + Math.PI / n; p.push(new T.Vector2(Math.cos(t) * r * k, Math.sin(t) * r * k)); } const s = new T.Shape(p); if (hole) s.holes.push(new T.Path(circ(hole))); return s; };
export const gear = (r, n, hole, depth, m, x, y, z, hub = m) => { const o = X(gearS(r, n, hole), depth, .1, m, x, y, z); O(r * .62, r * .045, hub, x, y, z + depth / 2 + .1); O((hole || r * .3) + r * .07, r * .07, hub, x, y, z + depth / 2 + .1); return o; };
// a picture on a flat face (screens, labels)
export const pic = (w, h, draw, x, y, z, o = {}) => {
  const t = tex(cv(1024, Math.round(1024 * h / w), (g, W, H) => { const k = W / 100; g.scale(k, k); draw(g, 100, H / k); }));
  const m = put(new T.PlaneGeometry(w, h), o.lit ? new T.MeshPhysicalMaterial({ map: t, roughness: .5, transparent: true, clearcoat: .3 }) : new T.MeshPhysicalMaterial({ color: '#05070a', emissive: '#fff', emissiveMap: t, emissiveIntensity: .95, roughness: .12, clearcoat: 1, clearcoatRoughness: .04 }), x, y, z); m.castShadow = false; return m;
};
export const wash = (g, w, h, a, b, c) => { const l = g.createLinearGradient(0, 0, w * .8, h); l.addColorStop(0, a); l.addColorStop(.55, b); l.addColorStop(1, c || b); g.fillStyle = l; g.fillRect(0, 0, w, h); };
export const rr = (g, x, y, w, h, r, f) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = f; g.fill(); };
export const line = (g, p, c, w) => { g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(); };
export const glow = (g, c, b, f) => { g.save(); g.shadowColor = c; g.shadowBlur = b * 10; f(); g.restore(); };
export const p2 = (g, d, f, k = 1, x = 0, y = 0) => { g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = f; g.fill(new Path2D(d)); g.restore(); };

/* ---------- the photograph ---------- */
const cam = new T.PerspectiveCamera(22, 1, 1, 200);
/* a film of the same model: the camera stays where it took the photograph, with room around it for what moves */
export const PAD = 1.25;
export function film([make, v], setT, n, cell, each) {
  const o = { a: .2, b: -.36, c: 0, ...(v || {}) }, eye = new T.Vector3(); setT(0); shoot([make, v]); eye.copy(cam.position);
  cam.fov = 2 * Math.atan(Math.tan(11 * Math.PI / 180) * PAD) * 180 / Math.PI; cam.updateProjectionMatrix(); cam.position.copy(eye);
  for (let i = 0; i < n; i++) {
    setT(i / n); const root = into(new T.Group(), make); root.rotation.set(o.a, o.b, o.c); scene.add(root); root.updateMatrixWorld(true); cam.updateMatrixWorld(true); R.setClearColor(0, 0); R.render(scene, cam);
    let cur = R.domElement; for (let k = SIZE / 2; k >= 256; k /= 2) { const from = cur; cur = cv(k, k, (g) => { g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, k, k); }); }
    each(i, cv(cell, cell, (g) => { g.imageSmoothingQuality = 'high'; g.shadowColor = 'rgba(0,0,0,.38)'; g.shadowBlur = cell / PAD * .03; g.shadowOffsetY = cell / PAD * .014; g.drawImage(cur, 0, 0, cell, cell); }));
    scene.remove(root); root.traverse((m) => { if (!m.isMesh) return; m.geometry.dispose(); for (const k of ['map', 'emissiveMap']) if (m.material[k]) m.material[k].dispose(); });
  }
  setT(0); cam.fov = 22; cam.updateProjectionMatrix();
}
export function shoot([make, v]) {
  const o = { a: .2, b: -.36, c: 0, ...(v || {}) }, root = into(new T.Group(), make);       // tipped towards you, turned a little
  root.rotation.set(o.a, o.b, o.c); scene.add(root); root.updateMatrixWorld(true);
  // fill the frame exactly: measure what the camera sees
  const c = new T.Vector3(), p = new T.Vector3(); let d = 30; new T.Box3().setFromObject(root).getCenter(c);
  for (let k = 0; k < 4; k++) {
    cam.position.set(c.x, c.y, c.z + d); cam.updateMatrixWorld(true); let a = 9, b = -9, e = 9, f = -9;
    root.traverse((m) => { if (!m.isMesh) return; const q = m.geometry.attributes.position, st = Math.max(1, Math.floor(q.count / 3000)); for (let i = 0; i < q.count; i += st) { p.fromBufferAttribute(q, i).applyMatrix4(m.matrixWorld).project(cam); a = Math.min(a, p.x); b = Math.max(b, p.x); e = Math.min(e, p.y); f = Math.max(f, p.y); } });
    const h = Math.tan(11 * Math.PI / 180) * d; c.x += (a + b) / 2 * h; c.y += (e + f) / 2 * h; d *= Math.max(b - a, f - e) / 1.88;
  }
  cam.position.set(c.x, c.y, c.z + d); cam.updateMatrixWorld(true); R.setClearColor(0, 0); R.render(scene, cam);
  let cur = R.domElement; for (let n = SIZE / 2; n >= OUT; n /= 2) { const from = cur; cur = cv(n, n, (g) => { g.imageSmoothingQuality = 'high'; if (n === OUT) { g.shadowColor = 'rgba(0,0,0,.38)'; g.shadowBlur = OUT * .03; g.shadowOffsetY = OUT * .014; } g.drawImage(from, 0, 0, n, n); }); }
  scene.remove(root); root.traverse((m) => m.geometry && m.geometry.dispose()); return cur;
}
