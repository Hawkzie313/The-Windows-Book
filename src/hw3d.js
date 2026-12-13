/* =========================================================
   Hardware chapter — the PC in 3D (three.js, MIT).
   A case is built from its specs (type, size, colour, side panel) and the parts are placed inside
   where they sit in a real PC, at their real size where the parts database knows it.
   Realistic look: reflections from a soft studio room, shadows, spinning fans, heatsink fins, heat pipes,
   memory heat spreaders, a graphics card shroud with the card's name, cables, and a radiator for water coolers.
   Drag to turn, scroll to zoom, right-drag to move. Hover a part for its name and main specs.
   1 unit = 1 mm. Front of the case = +x, the side window = +z, up = +y.
   ========================================================= */
import * as THREE from './vendor/three/three.module.min.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { RoomEnvironment } from './vendor/three/RoomEnvironment.js';
import { RoundedBoxGeometry } from './vendor/three/RoundedBoxGeometry.js';

// case sizes in mm: [width, height, depth]
const CASES = [
  [/full tower|super tower/i, [240, 560, 560]], [/htpc/i, [430, 150, 400]], [/mini itx desktop|desktop/i, [220, 300, 380]],
  [/mini itx|itx/i, [190, 350, 340]], [/microatx|matx|micro/i, [210, 420, 410]], [/mid tower|atx/i, [225, 480, 450]]
];
const BOARDS = { 'E-ATX': [305, 330], EATX: [305, 330], ATX: [244, 305], 'Micro ATX': [244, 244], 'Mini ITX': [170, 170], 'Mini-ITX': [170, 170], 'Mini DTX': [170, 203] };
const COLOURS = [[/white|snow/i, 0xe9e9ec], [/silver|gray|grey/i, 0x8a8f98], [/red/i, 0x9e1b22], [/blue/i, 0x1f4a8a], [/green/i, 0x1f6b3a], [/pink/i, 0xd98aa8],
  [/purple/i, 0x5a2a86], [/brown|wood/i, 0x6b4a2b], [/gold|yellow/i, 0xc9a23a], [/orange/i, 0xd06a1e], [/black/i, 0x17171b]];
const GOLD = 0xd4a640, VIOLET = 0x9a5cf0;

export function boardSize(ff) {
  const k = Object.keys(BOARDS).find((x) => String(ff || '').toLowerCase().replace(/[-\s]/g, '') === x.toLowerCase().replace(/[-\s]/g, ''));
  return BOARDS[k || 'ATX'];
}
/** a board's form factor guessed from its model name (Windows does not say it) */
export function guessBoard(model) {
  const m = String(model || '');
  if (/itx/i.test(m)) return 'Mini ITX';
  if (/m-?atx|micro|\bm\b|[0-9]m\b|-m\b|\bm-/i.test(m)) return 'Micro ATX';
  if (/e-?atx|extreme|dark hero/i.test(m)) return 'E-ATX';
  return 'ATX';
}

export function createViewer(host) {
  const W0 = () => Math.max(50, host.clientWidth), H0 = () => Math.max(50, host.clientHeight);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(W0(), H0());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);
  const tip = document.createElement('div');
  tip.className = 'hw-tip'; tip.hidden = true;
  host.appendChild(tip);

  const scene = new THREE.Scene();
  // a soft studio room for metal and glass to reflect (made in code, nothing is downloaded)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.9;
  const camera = new THREE.PerspectiveCamera(36, W0() / H0(), 5, 8000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 150; controls.maxDistance = 2600;
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x24243a, 0.45));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.6;
  scene.add(key); scene.add(key.target);
  const rim = new THREE.DirectionalLight(0xa8b8ff, 0.8); rim.position.set(-700, 500, -500); scene.add(rim);
  const inside = new THREE.PointLight(0xffe6b8, 2.2, 900, 1.2); scene.add(inside);
  const glowA = new THREE.PointLight(GOLD, 0.8, 380, 1.6); scene.add(glowA);
  const floorMat = new THREE.ShadowMaterial({ opacity: 0.32 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  let root = null, parts = [], hover = null, sidePanel = null, model = null, openSide = false, size = [225, 480, 450];
  let spinners = [];
  const mats = [], texs = [];

  /* ---------- small helpers ---------- */
  const mat = (color, o = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0, ...o }); mats.push(m); return m; };
  const metal = (color, rough = 0.35, o = {}) => mat(color, { metalness: 0.9, roughness: rough, ...o });
  const plastic = (color, rough = 0.55, o = {}) => mat(color, { metalness: 0, roughness: rough, ...o });
  const light = (color, power = 1.4) => mat(color, { emissive: color, emissiveIntensity: power, roughness: 0.4 });
  const shade = (o) => { o.traverse((x) => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } }); return o; };
  const at = (mesh, x, y, z) => { mesh.position.set(x, y, z); return shade(mesh); };
  const box = (w, h, d, m, x, y, z) => at(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), x, y, z);
  const rbox = (w, h, d, r, m, x, y, z) => at(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01)), m), x, y, z);
  const cyl = (r, h, m, x, y, z, axis, seg = 40) => {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m);
    if (axis === 'x') g.rotation.z = Math.PI / 2; if (axis === 'z') g.rotation.x = Math.PI / 2;
    return at(g, x, y, z);
  };
  const tube = (pts, r, m) => shade(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 48, r, 12, false), m));
  // a picture drawn in code: labels, the circuit board, mesh fronts, radiator fins
  function tex(w, h, draw, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    texs.push(t); return t;
  }
  const fitText = (ctx, text, maxW, size, weight = 700, family = '"Segoe UI", Arial, sans-serif') => {
    let s = size;
    do { ctx.font = `${weight} ${s}px ${family}`; s -= 2; } while (ctx.measureText(text).width > maxW && s > 10);
  };
  // a flat label on a face: text on a transparent sheet
  function label(text, w, h, o = {}) {
    const t = tex(1024, Math.round(1024 * h / w), (ctx, cw, ch) => {
      if (o.bg) { ctx.fillStyle = o.bg; ctx.fillRect(0, 0, cw, ch); }
      if (o.line) { ctx.fillStyle = o.line; ctx.fillRect(0, ch - 10, cw, 10); }
      ctx.fillStyle = o.color || '#e8e2d2'; ctx.textBaseline = 'middle'; ctx.textAlign = o.align || 'left';
      const x = o.align === 'center' ? cw / 2 : 36;
      fitText(ctx, text, cw - 72, Math.min(ch * (o.sub ? 0.42 : 0.6), 140), o.weight || 700);
      ctx.fillText(text, x, o.sub ? ch * 0.38 : ch / 2);
      if (o.sub) { ctx.fillStyle = o.subColor || '#d4a640'; fitText(ctx, o.sub, cw - 72, ch * 0.24, 600); ctx.fillText(o.sub, x, ch * 0.74); }
    });
    const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.5, metalness: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    mats.push(m);
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  }
  const short = (s, n = 34) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

  /* ---------- a fan: frame with a round opening, 7 curved blades that spin, a hub and an optional light ring ---------- */
  function fan(r, x, y, z, axis, ring, frameCol = 0x1a1a1f) {
    const g = new THREE.Group();
    const s = r * 2, c = r * 0.18;
    const sh = new THREE.Shape();
    sh.moveTo(-r + c, -r); sh.lineTo(r - c, -r); sh.quadraticCurveTo(r, -r, r, -r + c); sh.lineTo(r, r - c); sh.quadraticCurveTo(r, r, r - c, r);
    sh.lineTo(-r + c, r); sh.quadraticCurveTo(-r, r, -r, r - c); sh.lineTo(-r, -r + c); sh.quadraticCurveTo(-r, -r, -r + c, -r);
    const hole = new THREE.Path(); hole.absarc(0, 0, r * 0.94, 0, Math.PI * 2, true); sh.holes.push(hole);
    const fg = new THREE.ExtrudeGeometry(sh, { depth: 25, bevelEnabled: false, curveSegments: 40 }); fg.translate(0, 0, -12.5);
    g.add(shade(new THREE.Mesh(fg, plastic(frameCol, 0.7))));
    // blades
    const rotor = new THREE.Group();
    const bm = plastic(0x202026, 0.45, { side: THREE.DoubleSide });
    const blade = new THREE.Shape();
    blade.moveTo(r * 0.28, -r * 0.08); blade.quadraticCurveTo(r * 0.62, -r * 0.3, r * 0.9, -r * 0.12);
    blade.quadraticCurveTo(r * 0.92, r * 0.16, r * 0.82, r * 0.3); blade.quadraticCurveTo(r * 0.55, r * 0.18, r * 0.28, r * 0.14);
    const bg = new THREE.ExtrudeGeometry(blade, { depth: 1.6, bevelEnabled: false, curveSegments: 10 });
    for (let i = 0; i < 7; i++) {
      const arm = new THREE.Group(); arm.rotation.z = i * Math.PI * 2 / 7;
      const b = new THREE.Mesh(bg, bm); b.rotation.x = 0.42; b.castShadow = true; arm.add(b); rotor.add(arm);
    }
    rotor.add(cyl(r * 0.3, 20, plastic(0x141418, 0.5), 0, 0, 0, 'z'));
    rotor.add(cyl(r * 0.2, 21, metal(GOLD, 0.3), 0, 0, 0.5, 'z'));
    g.add(rotor); spinners.push(rotor);
    if (ring) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(r * 0.955, 1.6, 8, 64), light(ring === true ? GOLD : ring, 1.6));
      t.position.z = 12.6; g.add(t);
      const t2 = t.clone(); t2.position.z = -12.6; g.add(t2);
    }
    if (axis === 'x') g.rotation.y = Math.PI / 2; if (axis === 'y') g.rotation.x = Math.PI / 2; if (axis === '-x') g.rotation.y = -Math.PI / 2;
    g.position.set(x, y, z);
    return g;
  }

  // a perforated metal sheet: dots you can see through
  function meshTex(white, rx, ry) {
    return tex(256, 256, (ctx, w, h) => { ctx.fillStyle = white ? '#e4e4e8' : '#141418'; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'destination-out';
      for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 9; xx++) { ctx.beginPath(); ctx.arc(16 + xx * 32 - (yy % 2) * 16, 16 + yy * 32, 11, 0, Math.PI * 2); ctx.fill(); } }, [rx, ry]);
  }
  function meshPlane(w, h, white, cell = 13) {
    const m = new THREE.MeshStandardMaterial({ map: meshTex(white, w / (cell * 2), h / (cell * 2)), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.5 }); mats.push(m);
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  }
  // a flat panel with openings (rectangles and circles), t thick, in its own u/v plane
  function panel(w, h, t, holes, m) {
    const sh = new THREE.Shape(); sh.moveTo(-w / 2, -h / 2); sh.lineTo(w / 2, -h / 2); sh.lineTo(w / 2, h / 2); sh.lineTo(-w / 2, h / 2); sh.lineTo(-w / 2, -h / 2);
    for (const o of holes) {
      const p = new THREE.Path();
      if (o.r) p.absarc(o.u, o.v, o.r, 0, Math.PI * 2, true);
      else { p.moveTo(o.u0, o.v0); p.lineTo(o.u0, o.v1); p.lineTo(o.u1, o.v1); p.lineTo(o.u1, o.v0); p.lineTo(o.u0, o.v0); }
      sh.holes.push(p);
    }
    return shade(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 48 }), m));
  }
  // the ports on the back of the motherboard (I/O shield), drawn for this board
  function ioTex(boardName, w, h) {
    const nm = String(boardName || '');
    const wifi = /wi-?fi|ax|be\b|wireless/i.test(nm), old = /\b(H[1-3]\d0|B[1-3]\d0|Z[1-3]\d0|X[1-3]\d0|A320|B350|X370)\b/i.test(nm);
    return tex(256, Math.round(256 * h / w), (ctx, cw, ch) => {
      ctx.fillStyle = '#2b2d33'; ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = '#4a4d55'; ctx.lineWidth = 3; ctx.strokeRect(4, 4, cw - 8, ch - 8);
      let y = 16;
      const port = (pw, ph, fill, inner, n = 1, gap = 6) => {
        for (let i = 0; i < n; i++) {
          const x = (cw - pw) / 2;
          ctx.fillStyle = '#0c0c0e'; ctx.fillRect(x - 3, y - 3, pw + 6, ph + 6);
          ctx.fillStyle = fill; ctx.fillRect(x, y, pw, ph);
          if (inner) { ctx.fillStyle = inner; ctx.fillRect(x + pw * 0.15, y + ph * 0.3, pw * 0.7, ph * 0.4); }
          y += ph + gap;
        }
        y += 8;
      };
      const round = (colors) => { const r = 13; colors.forEach((c, i) => { const x = cw / 2 + (i % 2 ? 22 : -22), yy = y + Math.floor(i / 2) * 34 + r; ctx.fillStyle = '#0c0c0e'; ctx.beginPath(); ctx.arc(x, yy, r + 3, 0, 7); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, yy, r, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x, yy, 5, 0, 7); ctx.fill(); }); y += Math.ceil(colors.length / 2) * 34 + 10; };
      if (wifi) { ctx.fillStyle = '#c9a23a'; [cw / 2 - 30, cw / 2 + 30].forEach((x) => { ctx.beginPath(); ctx.arc(x, y + 14, 12, 0, 7); ctx.fill(); }); y += 40; }
      ctx.fillStyle = '#9a1b22'; ctx.fillRect(cw / 2 - 40, y, 80, 18); ctx.fillStyle = '#e8e2d2'; ctx.font = '700 12px Arial'; ctx.textAlign = 'center'; ctx.fillText('BIOS', cw / 2, y + 13); y += 30;
      if (old) port(110, 34, '#5b3a8a', '#1a1a1a');                     // PS/2
      port(150, 26, '#d8dbe0', null, 1); port(120, 22, '#d8dbe0', null, 1); // DisplayPort, HDMI
      port(100, 34, '#c8ccd4', '#1d4fa8', 2, 8);                          // USB-A (blue: USB 3)
      port(70, 22, '#c8ccd4', '#111', 2, 10);                             // USB-C
      port(100, 34, '#c8ccd4', '#a81d2a', 2, 8);                          // USB-A (red: fast)
      port(96, 70, '#c8ccd4', '#2a2a2a');                                 // network (LAN)
      round(['#3f9b4a', '#4a7fd6', '#d86fa0', '#e0a020', '#222', '#999']);   // audio
    });
  }
  // every part is a group with { id, title, lines } — hovering shows those
  const part = (id, title, lines) => { const g = new THREE.Group(); g.userData = { id, title, lines: (lines || []).filter(Boolean) }; parts.push(g); root.add(g); return g; };

  function clear() {
    if (!root) return;
    scene.remove(root);
    root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    mats.splice(0).forEach((x) => x.dispose()); texs.splice(0).forEach((x) => x.dispose());
  }

  function build(m) {
    clear();
    parts = []; spinners = []; hover = null; tip.hidden = true;
    root = new THREE.Group(); scene.add(root);
    model = m || {};
    const c = model.case || {};
    let s = (CASES.find(([re]) => re.test(c.type || '')) || CASES[CASES.length - 1])[1].slice();
    if (Array.isArray(c.dim) && c.dim[0] > 100 && c.dim[1] > 100 && c.dim[2] > 100) {   // the case's real size (width, height, depth in mm)
      s = [c.dim[0], c.dim[1], c.dim[2]];
    } else if (c.volume > 3) {   // fit the box to the case's real volume (litres)
      const k = Math.cbrt(c.volume * 1e6 / (s[0] * s[1] * s[2]));
      s = s.map((v) => v * Math.min(1.35, Math.max(0.7, k)));
    }
    // the parts must fit: grow to the board and the graphics card
    const bs = boardSize(model.board && model.board.ff);
    s[1] = Math.max(s[1], bs[1] + 150); s[2] = Math.max(s[2], bs[0] + 140, ((model.gpu && model.gpu.length) || 280) + 60); s[0] = Math.max(s[0], 170);
    size = s;
    const [W, H, D] = s;
    const col = (COLOURS.find(([re]) => re.test(c.color || '')) || [0, 0x17171b])[1];
    const white = col === 0xe9e9ec;
    const shell = mat(col, { roughness: 0.38, metalness: 0.55 });
    const inner = mat(white ? 0xdcdce0 : 0x22222a, { roughness: 0.7, metalness: 0.3 });
    floor.position.y = -H / 2 - 13;

    /* ---- the case ---- */
    const cs = part('case', c.name || 'Your case', [c.type, c.panel ? `Side panel: ${c.panel}` : '', Array.isArray(c.dim) ? `${c.dim.join(' × ')} mm` : '', c.volume ? `${Math.round(c.volume)} litres` : '', c.color ? `Colour: ${c.color}` : '', c.note]);
    const t = 5, rr = 6;
    cs.add(rbox(D, t, W, rr, shell, 0, -H / 2 + t / 2, 0));                // bottom
    cs.add(box(D - 2, H - 2, 3, inner, 0, 0, -W / 2 + 1.5));               // motherboard tray / far side
    cs.add(rbox(D, H, 4, rr, shell, 0, 0, -W / 2 - 2));                    // far side panel
    // front: mesh (holes you can see through) or solid
    const meshFront = /mesh|airflow|flow/i.test((c.name || '') + ' ' + (c.front || '')) || !c.name;
    if (meshFront) {
      const mt = meshTex(white, W / 26, H / 26);
      const fm = new THREE.MeshStandardMaterial({ map: mt, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 }); mats.push(fm);
      const fp = new THREE.Mesh(new THREE.PlaneGeometry(W - 10, H - 10), fm); fp.rotation.y = Math.PI / 2; fp.position.set(D / 2 - 1, 0, 0); cs.add(fp);
      // the frame around the mesh
      cs.add(rbox(8, H, 8, 2, shell, D / 2 - 2, 0, W / 2 - 4)); cs.add(rbox(8, H, 8, 2, shell, D / 2 - 2, 0, -W / 2 + 4));
    } else cs.add(rbox(6, H, W, rr, shell, D / 2 - 3, 0, 0));
    // a power button and USB ports on top at the front, on the far side (clear of the top vents)
    cs.add(cyl(7, 3, metal(GOLD, 0.3), D / 2 - 30, H / 2 + 1, -W / 2 + 26, 'y'));
    cs.add(box(5, 1, 12, plastic(0x0a0a0c), D / 2 - 50, H / 2 + 0.6, -W / 2 + 26)); cs.add(box(5, 1, 12, plastic(0x0a0a0c), D / 2 - 62, H / 2 + 0.6, -W / 2 + 26));
    // feet
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => cs.add(rbox(46, 12, 22, 4, plastic(0x0c0c0e, 0.9), a * (D / 2 - 40), -H / 2 - 6, b * (W / 2 - 26))));
    // the side panel: glass you can see through, or solid (then it starts opened)
    const glass = /glass|acrylic|window/i.test(c.panel || '') || !c.panel;
    const tint = /tint|smoke|dark/i.test(c.panel || '');
    const gm = glass
      ? new THREE.MeshPhysicalMaterial({ color: tint ? 0x0c0e12 : 0xdfe8f4, transparent: true, opacity: tint ? 0.42 : 0.07, roughness: 0.02, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: tint ? 0.5 : 0.35, depthWrite: false })
      : mat(col, { roughness: 0.4, metalness: 0.55 });
    if (glass) mats.push(gm);
    sidePanel = new THREE.Mesh(new RoundedBoxGeometry(D - 4, H - 4, 4, 2, 2), gm);
    sidePanel.position.set(0, 0, W / 2 + 2); sidePanel.userData.panel = true;
    if (!glass) shade(sidePanel); else sidePanel.receiveShadow = false;
    if (!glass && !model.keepSide) openSide = true;     // a solid side panel starts opened, or nothing inside would show
    sidePanel.visible = !openSide;
    cs.add(sidePanel);
    // your own pictures on the outside of the case; the glass one goes with the side panel, so "Open side panel" still shows the parts
    const ph = c.photos || {}, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    const photo = (src, w, h, pos, xa, ya, parent) => {
      if (!src) return;
      const tx = new THREE.TextureLoader().load(src); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; texs.push(tx);
      const m = new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }); mats.push(m);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      pl.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xa, ya, xa.clone().cross(ya)));
      pl.position.copy(pos); pl.userData.panel = true;
      (parent || cs).add(pl);
    };
    photo(ph.front, W, H, V3(D / 2 + 2.6, 0, 0), V3(0, 0, -1), V3(0, 1, 0));
    photo(ph.glass, D - 4, H - 4, V3(0, 0, 2.6), V3(1, 0, 0), V3(0, 1, 0), sidePanel);
    photo(ph.top, W, D, V3(0, H / 2 + 3, 0), V3(0, 0, -1), V3(-1, 0, 0));
    photo(ph.back, W, H, V3(-D / 2 - 2, 0, 0), V3(0, 0, 1), V3(0, 1, 0));
    photo(ph.other, D, H, V3(0, 0, -W / 2 - 4.6), V3(-1, 0, 0), V3(0, 1, 0));
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(D, H, W)), new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.3 }));
    edges.userData.panel = true; cs.add(edges);

    /* ---- motherboard ---- */
    const [bw, bh] = bs;
    const zb = -W / 2 + 22, bx0 = -D / 2 + 16, by1 = H / 2 - 24;
    const bcx = bx0 + bw / 2, bcy = by1 - bh / 2;
    const b = model.board || {};
    const bp = part('board', b.name || 'Motherboard', [b.ff, b.socket ? `Socket ${b.socket}` : '', b.info]);
    const pcbTex = tex(1024, Math.round(1024 * bh / bw), (ctx, w, h) => {
      ctx.fillStyle = '#161a22'; ctx.fillRect(0, 0, w, h);
      // copper traces under the solder mask
      ctx.strokeStyle = 'rgba(70,86,120,.45)'; ctx.lineWidth = 2;
      let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
      for (let i = 0; i < 160; i++) { let x = rnd() * w, y = rnd() * h; ctx.beginPath(); ctx.moveTo(x, y); for (let k = 0; k < 4; k++) { if (rnd() > 0.5) x += (rnd() - 0.5) * 220; else y += (rnd() - 0.5) * 220; ctx.lineTo(x, y); } ctx.stroke(); }
      ctx.fillStyle = 'rgba(212,166,64,.55)'; for (let i = 0; i < 60; i++) ctx.fillRect(rnd() * w, rnd() * h, 6, 6);   // pads
      ctx.fillStyle = 'rgba(232,226,210,.8)'; ctx.font = '600 34px "Segoe UI", Arial'; ctx.fillText(short(b.name || 'MOTHERBOARD', 40).toUpperCase(), 40, h - 40);
    });
    const pcbM = mat(0xffffff, { map: pcbTex, roughness: 0.55, metalness: 0.15 });
    bp.add(box(bw, bh, 2, pcbM, bcx, bcy, zb));
    const vrm = metal(white ? 0xd8d8dc : 0x2d2f36, 0.45);
    const ioH = Math.min(160, bh * 0.5);
    bp.add(rbox(30, ioH, 34, 4, metal(white ? 0xe4e4e8 : 0x26272d, 0.4), bx0 + 15, by1 - ioH / 2, zb + 17));   // I/O cover
    const brand = label(short(String(b.name || '').replace(/^(ASUSTeK|ASUS|MSI|Micro-Star|Gigabyte|ASRock|Biostar)\s*/i, '').split(/\s+/).slice(0, 2).join(' ') || 'MOTHERBOARD', 22).toUpperCase(), ioH * 0.9, 18, { color: '#e8d6a0', align: 'center' });
    brand.rotation.z = Math.PI / 2; brand.position.set(bx0 + 15, by1 - ioH / 2, zb + 34.3); bp.add(brand);
    const sock = { x: bx0 + bw * 0.5, y: by1 - Math.min(75, bh * 0.42) };
    const ramCy = by1 - 8 - 66.5;                                  // memory slots: from 8 mm under the top edge, 133 mm long
    const slotY = by1 - Math.min(165, bh - 10);                    // the first PCIe slot, under the memory
    // power-stage heatsinks around the socket, with grooves
    const groove = tex(128, 128, (ctx, w, h) => { ctx.fillStyle = '#9da2ab'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#5a5e66'; for (let i = 0; i < 8; i++) ctx.fillRect(0, i * 16 + 10, w, 4); }, [1, 3]);
    bp.add(rbox(90, 24, 20, 3, mat(white ? 0xe0e0e4 : 0x3a3c44, { metalness: 0.85, roughness: 0.4, map: groove }), sock.x - 10, sock.y + 50, zb + 11));
    bp.add(rbox(22, 80, 20, 3, mat(white ? 0xe0e0e4 : 0x3a3c44, { metalness: 0.85, roughness: 0.4, map: groove }), sock.x - 56, sock.y - 8, zb + 11));
    bp.add(rbox(bw * 0.28, 52, 10, 3, vrm, bx0 + bw * 0.66, by1 - bh + 48, zb + 6));                                       // chipset heatsink
    bp.add(box(bw * 0.2, 2, 1, light(GOLD, 0.9), bx0 + bw * 0.66, by1 - bh + 60, zb + 11.2));
    // memory slots, PCIe slots, connectors
    const ramX0 = Math.min(bx0 + bw - 40, sock.x + 80);
    const nSlots = Math.max(2, Math.min(4, (model.ram && model.ram.slots) || 4));
    for (let i = 0; i < nSlots; i++) bp.add(box(6, 140, 6, plastic(0x0e0e10), ramX0 + i * 9, ramCy, zb + 4));
    for (let i = 0; i < (bh > 250 ? 3 : bh > 200 ? 2 : 1); i++) {
      const y = slotY - i * 40 - (i ? 20 : 0);
      bp.add(box(i ? 60 : 89, 7, 9, i ? plastic(0x0e0e10) : metal(0xb8bcc4, 0.3), bx0 + (i ? 36 : 50), y, zb + 5.5));
    }
    const p24 = { x: bx0 + bw - 8, y: by1 - bh * 0.32 };
    bp.add(box(8, 52, 14, plastic(0x0c0c0e), p24.x, p24.y, zb + 8));          // 24-pin
    bp.add(box(30, 8, 12, plastic(0x0c0c0e), bx0 + 30, by1 - 6, zb + 7));     // CPU 8-pin
    bp.add(cyl(10, 3, metal(0xc8ccd4, 0.25), bx0 + bw * 0.35, by1 - bh * 0.78, zb + 2.5, 'z'));   // CMOS battery

    /* ---- processor and cooler ---- */
    const cpu = model.cpu || {};
    const cpuP = part('cpu', cpu.name || 'Processor (CPU)', cpu.lines);
    cpuP.add(rbox(58, 58, 4, 1, metal(0x55585f, 0.5), sock.x, sock.y, zb + 3));
    cpuP.add(rbox(40, 40, 4, 2, metal(0xc9ccd2, 0.22), sock.x, sock.y, zb + 6));
    const co = model.cooler || {};
    const cp = part('cooler', co.name || 'CPU cooler', co.lines || ['The model is not reported to Windows']);
    let aioFront = false, rad = null, frontRad = null;
    if (co.aio) {
      // pump block on the processor
      cp.add(cyl(33, 26, metal(0x1c1c22, 0.35), sock.x, sock.y, zb + 21, 'z', 48));
      cp.add(cyl(29, 2, mat(0x050507, { roughness: 0.05, metalness: 0.2 }), sock.x, sock.y, zb + 35, 'z', 48));
      const ringM = new THREE.Mesh(new THREE.TorusGeometry(31, 1.6, 8, 64), light(GOLD, 1.8)); ringM.position.set(sock.x, sock.y, zb + 35); cp.add(ringM);
      const logo = label('◆', 36, 36, { align: 'center', color: '#f5dc85' }); logo.position.set(sock.x, sock.y, zb + 36.2); cp.add(logo);
      // radiator: on top when it fits, else at the front
      const rs = co.size >= 120 ? co.size : 240;
      const fanW = rs % 140 === 0 ? 140 : 120, nf = Math.max(1, Math.round(rs / fanW));
      const rl = nf * fanW + 34;
      const finTex = tex(64, 64, (ctx, w, h) => { ctx.fillStyle = '#26272c'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#4a4c54'; for (let i = 0; i < 8; i++) ctx.fillRect(i * 8, 0, 3, h); }, [rl / 6, 4]);
      const coreM = mat(0xffffff, { map: finTex, roughness: 0.6, metalness: 0.6 });
      const top = rl <= D - 66 && H > 380;     // room for a front fan and a rear fan beside it
      aioFront = !top;
      let tubeEnd;
      if (top) {
        const ry = H / 2 - t - 16, rz = Math.max(-W / 2 + fanW / 2 + 30, W / 2 - t - fanW / 2 - 10);
        rad = { x0: -rl / 2, x1: rl / 2, z0: rz - fanW / 2, z1: rz + fanW / 2 };
        cp.add(box(rl - 34, 27, fanW - 4, coreM, 0, ry, rz));
        cp.add(rbox(17, 32, fanW, 3, metal(0x1c1c22, 0.4), -rl / 2 + 8, ry, rz)); cp.add(rbox(17, 32, fanW, 3, metal(0x1c1c22, 0.4), rl / 2 - 8, ry, rz));
        for (let i = 0; i < nf; i++) cp.add(fan(fanW / 2, -rl / 2 + 17 + fanW / 2 + i * fanW, ry - 26.5, rz, 'y', true));
        // hoses go up into the front end tank, past the end of the fans
        tubeEnd = (o) => [[rl / 2 - 8, ry - 60, rz + o * 1.5], [rl / 2 - 8, ry - 17, rz + o * 1.5]];
      } else {
        const rx = D / 2 - t - 40, rh = Math.min(rl, H - 40);
        cp.add(box(27, rh - 34, fanW - 4, coreM, rx, 0, 0));
        cp.add(rbox(32, 17, fanW, 3, metal(0x1c1c22, 0.4), rx, rh / 2 - 8, 0)); cp.add(rbox(32, 17, fanW, 3, metal(0x1c1c22, 0.4), rx, -rh / 2 + 8, 0));
        for (let i = 0; i < nf; i++) cp.add(fan(fanW / 2, rx - 26.5, rh / 2 - 17 - fanW / 2 - i * fanW, 0, 'x', true));
        frontRad = { y0: -rh / 2, y1: rh / 2, w: fanW };
        tubeEnd = (o) => [[rx - 60, rh / 2 - 8, o * 1.5], [rx - 17, rh / 2 - 8, o * 1.5]];
      }
      const hose = plastic(0x101014, 0.75);
      // out of the pump, towards the glass (clear of the memory), then over to the radiator
      [-9, 9].forEach((o) => { const [p1, p2] = tubeEnd(o); cp.add(tube([[sock.x + 31, sock.y + o, zb + 24], [sock.x + 44, sock.y + o, zb + 64], [(sock.x + p1[0]) / 2, (sock.y + p1[1]) / 2 + 20, (zb + 70 + p1[2]) / 2], p1, p2], 5.5, hose)); });
    } else {
      // tower: copper base, nickel heat pipes, two fin stacks, a black top cap and a fan in front
      const h = Math.min(co.h || 158, W - 50);
      const zt = zb + 8;
      cp.add(rbox(44, 44, 10, 2, metal(0xb87333, 0.3), sock.x, sock.y, zt));
      const finM = metal(0xc4c8d0, 0.3);
      const nFins = Math.floor((h - 26) / 2.6);
      [-28, 28].forEach((dx) => {
        const im = new THREE.InstancedMesh(new THREE.BoxGeometry(50, 124, 0.6), finM, nFins);
        const mtx = new THREE.Matrix4();
        for (let i = 0; i < nFins; i++) { mtx.makeTranslation(sock.x + dx, sock.y, zt + 22 + i * 2.6); im.setMatrixAt(i, mtx); }
        im.castShadow = true; im.receiveShadow = true; cp.add(im);
      });
      const pipe = metal(0xd8dce2, 0.18);
      [-45, -27, -9, 9, 27, 45].forEach((dy, i) => {
        const dx = i % 2 ? 28 : -28;
        cp.add(tube([[sock.x + dx * 0.3, sock.y + dy * 0.5, zt + 2], [sock.x + dx * 0.8, sock.y + dy * 0.9, zt + 12], [sock.x + dx, sock.y + dy, zt + 30], [sock.x + dx, sock.y + dy, zt + h - 4]], 3, pipe));
      });
      const capTex = tex(128, 256, (ctx, w, hh) => { ctx.fillStyle = '#5d6168'; ctx.fillRect(0, 0, w, hh); for (let i = 0; i < 400; i++) { ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; ctx.fillRect(0, Math.random() * hh, w, 1); } ctx.fillStyle = '#d4a640'; ctx.fillRect(w * 0.15, hh * 0.47, w * 0.7, hh * 0.06); });
      [-28, 28].forEach((dx) => cp.add(rbox(52, 126, 5, 2, mat(0xffffff, { map: capTex, metalness: 0.85, roughness: 0.32 }), sock.x + dx, sock.y, zt + h - 2)));
      cp.add(fan(60, sock.x + 64, sock.y, zt + h / 2 + 8, 'x', true, 0x15151a));
    }

    /* ---- memory: heat spreaders with the kit's name and a light bar ---- */
    const ram = model.ram || {};
    const n = Math.max(0, Math.min(nSlots, ram.count || 0));
    if (n) {
      const rp = part('ram', ram.name || 'Memory (RAM)', ram.lines);
      const order = nSlots <= 2 ? [0, 1] : [1, 3, 0, 2];
      for (let i = 0; i < n; i++) {
        const sx = ramX0 + order[i] * 9;
        rp.add(box(1.2, 133, 31, plastic(0x0f3a24, 0.6), sx, ramCy, zb + 20));
        rp.add(rbox(7, 135, 40, 1.5, metal(white ? 0xe8e8ec : 0x2a2b31, 0.35), sx, ramCy, zb + 26));
        rp.add(rbox(7.4, 132, 5, 2, light(i % 2 ? VIOLET : GOLD, 1.3), sx, ramCy, zb + 47));
        const lb = label(short(ram.name || 'MEMORY', 24).toUpperCase(), 110, 16, { color: '#d9d2c0' });
        lb.rotation.y = Math.PI / 2; lb.position.set(sx + 3.6, ramCy, zb + 28); rp.add(lb);
      }
    }

    /* ---- graphics card: shroud with the card's name, backplate, fans underneath, power cable ---- */
    const g = model.gpu;
    let gpuTop = null, gpuLow = slotY - 60;
    if (g) {
      const L = Math.min(D - 40, g.length || 280), th = Math.max(36, Math.min(80, (g.slots || 2.5) * 20)), hz = 128;
      const gp = part('gpu', g.name || 'Graphics card', g.lines);
      const gx0 = -D / 2 + 8, gcx = gx0 + L / 2, gcy = slotY - 4 - th / 2, gcz = zb + 6 + hz / 2;
      gpuLow = gcy - th / 2 - 14;
      gp.add(rbox(L, th - 6, hz, 5, mat(0x24252b, { metalness: 0.6, roughness: 0.38 }), gcx, gcy - 3, gcz));                 // shroud
      gp.add(rbox(L - 4, 3, hz - 2, 1.5, metal(0x32343b, 0.32), gcx, slotY - 4.5, gcz));                                     // backplate
      gp.add(box(L * 0.8, 2, 2, light(GOLD, 1.5), gcx + L * 0.05, gcy + th / 2 - 10, zb + 6 + hz + 0.6));                    // light strip on the edge
      const nm = label(short(g.name, 40).toUpperCase(), L * 0.6, 22, { color: '#ece4cf' });
      nm.position.set(gcx - L * 0.08, gcy - 8, zb + 6 + hz + 0.6); gp.add(nm);
      gp.add(box(3, th + 14, hz - 10, metal(0xa9adb5, 0.3), gx0 - 2, gcy - 2, gcz));                                       // bracket
      const nf = L > 260 ? 3 : 2, fr = Math.min(48, L / nf / 2 - 4);
      for (let i = 0; i < nf; i++) gp.add(fan(fr, gx0 + (i + 0.5) * (L / nf), gcy - th / 2 - 1, gcz, 'y', false, 0x18181c));
      const plugY = gcy - th / 2 + 9;
      gp.add(box(22, 10, 8, plastic(0x0c0c0e), gx0 + L * 0.8, plugY, zb + 6 + hz + 4));                                       // power plug
      gpuTop = [gx0 + L * 0.8, plugY, zb + 6 + hz + 8];
    }

    /* ---- drives ---- */
    let m2 = 0;
    (model.drives || []).slice(0, 8).forEach((d, i) => {
      const dp = part('drive-' + i, d.name || 'Drive', d.lines);
      if (d.kind === 'nvme') {
        const k = m2++;
        const y = k === 0 ? (slotY + ramCy - 66.5) / 2 : Math.max(by1 - bh + 16, gpuLow - 22 - (k - 1) * 30);
        const x = bx0 + bw * 0.45;
        dp.add(rbox(80, 20, 6, 1.5, metal(white ? 0xe0e0e4 : 0x2f3138, 0.35, { map: groove }), x, y, zb + 5));
        dp.add(box(40, 1, 1, light(GOLD, 0.8), x, y + 6, zb + 8.2));
        const nl = label(short(d.name, 26), 70, 9, { color: '#e8e2d2' }); nl.position.set(x, y - 3, zb + 8.3); dp.add(nl);
      } else if (d.kind === 'hdd') dp.add(rbox(147, 26, 101, 3, metal(0x9a9ea6, 0.4), D / 2 - 95, -H / 2 + 22 + (i % 3) * 30, -W / 2 + 70));
      else {
        dp.add(rbox(100, 7, 70, 2, metal(0x2d2f36, 0.4), D / 2 - 80, -H / 2 + 112 + (i % 3) * 10, W / 2 - 55));
        const sl = label(short(d.name, 22), 60, 12, {}); sl.rotation.x = -Math.PI / 2; sl.position.set(D / 2 - 80, -H / 2 + 116 + (i % 3) * 10, W / 2 - 55); dp.add(sl);
      }
    });

    /* ---- power supply, under a shroud with a window to its label ---- */
    const p = model.psu || {};
    const pp = part('psu', p.name || 'Power supply (PSU)', p.lines || ['The model is not reported to Windows']);
    const px = -D / 2 + 90, py = -H / 2 + 50, pz = -W / 2 + 10 + 75;
    pp.add(rbox(160, 86, 150, 4, mat(0x18181c, { roughness: 0.42, metalness: 0.5 }), px, py, pz));
    const pl = label(short(p.name || 'POWER SUPPLY', 28).toUpperCase(), 130, 40, { bg: '#0d0d10', color: '#ece4cf', sub: p.w ? `${p.w} W` : '', line: '#d4a640' });
    pl.position.set(px, py, pz + 75.4); pp.add(pl);
    pp.add(cyl(62, 2, metal(0x3a3c44, 0.4), px, py - 43.5, pz, 'y'));
    const shroudY = -H / 2 + 100;
    if (H > 300) {
      const sm = mat(white ? 0xdcdce0 : 0x15151a, { roughness: 0.5, metalness: 0.5 });
      cs.add(box(D - 10, 3, W - 10, sm, 0, shroudY, 0));
      const front = W / 2 - 8, gap0 = px - 72, gap1 = px + 72;
      cs.add(box(gap0 + D / 2 - 5, 96, 3, sm, (-D / 2 + 5 + gap0) / 2, -H / 2 + 52, front));
      cs.add(box(D / 2 - 5 - gap1, 96, 3, sm, (gap1 + D / 2 - 5) / 2, -H / 2 + 52, front));
    }
    // cables: sleeved bundles from the back of the tray to the board and the graphics card
    const sleeve = mat(0x101014, { roughness: 0.85 }), sleeveG = mat(0x2a2414, { roughness: 0.8, metalness: 0.3 });
    pp.add(tube([[p24.x + 22, p24.y - 26, zb - 6], [p24.x + 24, p24.y, zb + 6], [p24.x + 14, p24.y + 6, zb + 18], [p24.x + 2, p24.y, zb + 15]], 7, sleeve));
    pp.add(tube([[bx0 + 12, by1 + 8, zb - 6], [bx0 + 20, by1 + 10, zb + 8], [bx0 + 30, by1 - 2, zb + 12]], 4.5, sleeveG));
    if (gpuTop && H > 300) {
      // from a rubber grommet in the shroud straight up to the plug on the card's edge
      const gz = Math.min(gpuTop[2] - 6, W / 2 - 24), gxx = gpuTop[0];
      cs.add(rbox(34, 3, 16, 2, plastic(0x050506, 0.9), gxx, shroudY + 1.2, gz));
      pp.add(tube([[gxx, shroudY - 6, gz], [gxx, shroudY + 12, gz], [gxx, (shroudY + gpuTop[1]) / 2, gz + 6], [gxx, gpuTop[1] - 14, gpuTop[2] + 6], [gxx, gpuTop[1] - 5, gpuTop[2] + 1]], 4.5, sleeveG));
    }

    /* ---- case fans: what you picked (front / top / rear), or a usual set ---- */
    const F = model.fans && typeof model.fans === 'object' ? model.fans : null;
    const spec = (k, size, q) => { const f = F && F[k]; return f ? { size: f.size || size, q: f.q != null ? f.q : q, name: f.name || '' } : { size, q, name: '' }; };
    const fr = spec('front', H > 380 ? 120 : 92, H > 380 ? 3 : 2), tp = spec('top', 120, 0), rr2 = spec('rear', H > 380 ? 120 : 92, 1);
    const fanLines = [];
    const fp = part('fans', 'Case fans', fanLines);
    const placed = { front: 0, top: 0, rear: 0 };
    // front: as many as fit, from the top down (a front radiator takes the place)
    if (!aioFront && fr.q > 0) {
      const sz = Math.min(fr.size, H - 60, W - 16), r = sz / 2, n = Math.max(1, Math.min(fr.q, Math.floor((H - 34) / (sz + 6))));
      const span = n * sz + (n - 1) * 6, y0 = Math.min(H / 2 - 30 - r, span / 2 - r + 10);
      for (let i = 0; i < n; i++) fp.add(fan(r, D / 2 - t - 16, y0 - i * (sz + 6), 0, 'x', true));
      placed.front = n; fanLines.push(`Front: ${n} × ${sz} mm${fr.name ? ' · ' + short(fr.name, 30) : ''} — cool air in`);
    }
    // top: in a row towards the glass, unless the radiator is up there
    let topVent = rad ? { ...rad } : null;
    if (!rad && tp.q > 0) {
      const sz = Math.min(tp.size, W - 70), r = sz / 2, n = Math.max(1, Math.min(tp.q, Math.floor((D - 90) / (sz + 4))));
      const z = Math.max(-W / 2 + r + 30, W / 2 - t - r - 10), x0 = -((n * (sz + 4)) - 4) / 2 + r;
      for (let i = 0; i < n; i++) fp.add(fan(r, x0 + i * (sz + 4), H / 2 - t - 14, z, 'y', true));
      topVent = { x0: x0 - r, x1: x0 + (n - 1) * (sz + 4) + r, z0: z - r, z1: z + r };
      placed.top = n; fanLines.push(`Top: ${n} × ${sz} mm${tp.name ? ' · ' + short(tp.name, 30) : ''} — warm air out`);
    }
    if (rad) fanLines.push('Top: the radiator’s fans');
    // rear: beside the motherboard's ports, towards the glass, behind an opening in the back
    let rearFan = null;
    if (rr2.q > 0) {
      const sz = Math.min(rr2.size, 140, H / 2), r = sz / 2;
      const z = Math.min(zb + 48 + r, W / 2 - r - 8), y = by1 - r - 6;
      fp.add(fan(r, -D / 2 + t + 14, y, z, 'x', true));
      rearFan = { y, z, r }; placed.rear = 1; fanLines.push(`Rear: 1 × ${sz} mm${rr2.name ? ' · ' + short(rr2.name, 30) : ''} — warm air out`);
    }
    if (!placed.front && !placed.top && !placed.rear && !rad && !aioFront) fanLines.push('No case fans');
    if (aioFront) fanLines.push('Front: the radiator’s fans');

    /* ---- the back and the top, with openings where air and cables go ---- */
    const ioZ0 = zb - 3, ioZ1 = zb + 41;
    const backHoles = [{ u0: ioZ0, u1: ioZ1, v0: by1 - ioH, v1: by1 }];
    if (rearFan) backHoles.push({ u: rearFan.z, v: rearFan.y, r: rearFan.r - 3 });
    const back = panel(W, H, t, backHoles, shell); back.rotation.y = -Math.PI / 2; back.position.set(-D / 2 + t, 0, 0); cs.add(back);
    if (rearFan) { const g = meshPlane(rearFan.r * 2, rearFan.r * 2, white, 16); g.rotation.y = Math.PI / 2; g.position.set(-D / 2 + t / 2, rearFan.y, rearFan.z); cs.add(g); }
    // the motherboard's ports, seen from the back
    const shieldM = new THREE.MeshStandardMaterial({ map: ioTex(b.name, ioZ1 - ioZ0, ioH), roughness: 0.5, metalness: 0.6 }); mats.push(shieldM);
    const shield = new THREE.Mesh(new THREE.PlaneGeometry(ioZ1 - ioZ0, ioH), shieldM); shield.rotation.y = -Math.PI / 2; shield.position.set(-D / 2 + t * 0.6, by1 - ioH / 2, (ioZ0 + ioZ1) / 2); bp.add(shield);
    if (/wi-?fi|wireless/i.test(b.name || '')) [-10, 10].forEach((o) => bp.add(cyl(3, 7, metal(GOLD, 0.3), -D / 2 - 3, by1 - 14, (ioZ0 + ioZ1) / 2 + o, 'x')));
    // expansion slot covers
    for (let i = 0; i < 7; i++) cs.add(box(2, 14, 30, metal(white ? 0xcfd0d4 : 0x2a2a30, 0.4), -D / 2 - 0.6, slotY - 8 - i * 20.3, zb + 18));
    // top: a vent over the radiator or top fans
    const topHoles = topVent ? [{ u0: topVent.x0 + 4, u1: topVent.x1 - 4, v0: topVent.z0 + 4, v1: Math.min(topVent.z1 - 4, W / 2 - 10) }] : [];
    const topP = panel(D, W, t, topHoles, shell); topP.rotation.x = Math.PI / 2; topP.position.set(0, H / 2, 0); cs.add(topP);
    if (topVent) { const g = meshPlane(topVent.x1 - topVent.x0, topVent.z1 - topVent.z0, white, 22); g.rotation.x = -Math.PI / 2; g.position.set((topVent.x0 + topVent.x1) / 2, H / 2 - t / 2, (topVent.z0 + topVent.z1) / 2); cs.add(g); }

    // lights follow the case size
    key.position.set(D * 0.5, H * 1.4, W * 2.6); key.target.position.set(0, 0, 0);
    const sc = key.shadow.camera, R = Math.max(W, H, D);
    sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 10; sc.far = R * 6; sc.updateProjectionMatrix();
    inside.position.set(D * 0.1, H * 0.25, W / 2 - 30);
    glowA.position.set(-D * 0.1, -H * 0.1, zb + 60);
    reset();
    return { glass, open: openSide };
  }

  function reset() {
    const [W, H, D] = size;
    const dist = Math.max(W, H, D) * 2.3 / Math.min(1, Math.max(0.5, camera.aspect));   // a tall, narrow view needs more room
    camera.position.set(D * 0.75, H * 0.35, dist);
    controls.target.set(0, -10, 0);
    controls.update();
  }

  /* ---- hover: name and main specs ---- */
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  function partOf(o) { while (o && !(o.userData && o.userData.id)) o = o.parent; return o; }
  function setGlow(p, on) {
    if (!p) return;
    p.traverse((o) => {
      if (!o.isMesh || o.userData.panel || !o.material || !o.material.emissive) return;
      const m = o.material;
      if (on) { if (m.userData.c == null) { m.userData.e = m.emissiveIntensity; m.userData.c = m.emissive.getHex(); } if (m.userData.c === 0) { m.emissive.setHex(GOLD); m.emissiveIntensity = 0.28; } else m.emissiveIntensity = m.userData.e * 1.8; }
      else if (m.userData.c != null) { m.emissive.setHex(m.userData.c); m.emissiveIntensity = m.userData.e; }
    });
  }
  function showTip(p, x, y) {
    if (!p) { tip.hidden = true; return; }
    tip.innerHTML = `<b>${esc(p.userData.title)}</b>${p.userData.lines.map((l) => `<span>${esc(l)}</span>`).join('')}`;
    tip.hidden = false;
    if (x != null) {
      const r = host.getBoundingClientRect();
      const tx = Math.min(x - r.left + 14, r.width - tip.offsetWidth - 6), ty = Math.min(y - r.top + 14, r.height - tip.offsetHeight - 6);
      tip.style.left = Math.max(4, tx) + 'px'; tip.style.top = Math.max(4, ty) + 'px';
    }
  }
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const meshes = [];
    root && root.traverse((o) => { if (o.isMesh && o.visible && !o.userData.panel) meshes.push(o); });
    // the case's own walls only count when nothing inside is under the pointer
    const hits = ray.intersectObjects(meshes, false).map((h) => partOf(h.object)).filter(Boolean);
    return hits.find((p) => p.userData.id !== 'case') || hits[0] || null;
  }
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (e.buttons) { tip.hidden = true; return; }
    const p = pick(e);
    if (p !== hover) { setGlow(hover, false); hover = p; setGlow(hover, true); }
    showTip(hover, e.clientX, e.clientY);
    host.dispatchEvent(new CustomEvent('hw-hover', { detail: hover ? hover.userData.id : null }));
  });
  renderer.domElement.addEventListener('pointerleave', () => { setGlow(hover, false); hover = null; tip.hidden = true; host.dispatchEvent(new CustomEvent('hw-hover', { detail: null })); });

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const ro = new ResizeObserver(() => { renderer.setSize(W0(), H0()); camera.aspect = W0() / H0(); camera.updateProjectionMatrix(); });
  ro.observe(host);
  let alive = true, last = performance.now();
  // about 30 pictures a second is smooth for turning fans and a slow spin, and half the work of 60
  let lastDraw = 0;
  (function loop(now) {
    if (!alive) return;
    if (!host.isConnected) { dispose(); return; }
    requestAnimationFrame(loop);
    if (now && now - lastDraw < 31) return;
    lastDraw = now || 0;
    const dt = Math.min(0.08, ((now || last) - last) / 1000); last = now || last;
    for (const f of spinners) f.rotation.z -= dt * 7;      // the fans turn
    controls.update();
    renderer.render(scene, camera);
  })();
  function dispose() {
    alive = false; ro.disconnect(); controls.dispose(); clear();
    floor.geometry.dispose(); floorMat.dispose(); envTex.dispose(); pmrem.dispose();
    renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); tip.remove();     // give the graphics memory back
  }

  return {
    set: build,
    reset,
    spin(on) { controls.autoRotate = !!on; controls.autoRotateSpeed = 1.6; },
    /** opens or closes the side panel */
    side(open) {
      openSide = !!open;
      if (!sidePanel) return;
      sidePanel.visible = !openSide;
    },
    /** light up a part from outside (the list on the left page) */
    highlight(id) {
      const p = parts.find((x) => x.userData.id === id) || null;
      if (p !== hover) { setGlow(hover, false); hover = p; setGlow(hover, true); }
      if (p) { showTip(p); tip.style.left = '10px'; tip.style.top = '10px'; } else tip.hidden = true;
    },
    dispose
  };
}
