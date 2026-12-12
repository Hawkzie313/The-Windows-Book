/* =========================================================
   Hardware chapter — the PC in 3D (three.js, MIT).
   A case is built from its specs (type, size, colour, side panel) and the parts are placed inside
   where they sit in a real PC. Drag to turn, scroll to zoom, right-drag to move. Hover a part for its name and main specs.
   1 unit = 1 mm. Front of the case = +x, the side window = +z, up = +y.
   ========================================================= */
import * as THREE from './vendor/three/three.module.min.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';

// case sizes in mm: [width, height, depth]
const CASES = [
  [/full tower|super tower/i, [240, 560, 560]], [/htpc/i, [430, 150, 400]], [/mini itx desktop|desktop/i, [220, 300, 380]],
  [/mini itx|itx/i, [190, 350, 340]], [/microatx|matx|micro/i, [210, 420, 410]], [/mid tower|atx/i, [225, 480, 450]]
];
const BOARDS = { 'E-ATX': [305, 330], ATX: [244, 305], 'Micro ATX': [244, 244], 'Mini ITX': [170, 170], 'Mini DTX': [170, 203] };
const COLOURS = [[/white|snow/i, 0xe9e9ec], [/silver|gray|grey/i, 0x8a8f98], [/red/i, 0x9e1b22], [/blue/i, 0x1f4a8a], [/green/i, 0x1f6b3a], [/pink/i, 0xd98aa8],
  [/purple/i, 0x5a2a86], [/brown|wood/i, 0x6b4a2b], [/gold|yellow/i, 0xc9a23a], [/orange/i, 0xd06a1e], [/black/i, 0x17171b]];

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
  host.appendChild(renderer.domElement);
  const tip = document.createElement('div');
  tip.className = 'hw-tip'; tip.hidden = true;
  host.appendChild(tip);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, W0() / H0(), 5, 8000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 250; controls.maxDistance = 2400;
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x303048, 2.0)); scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(500, 900, 700); scene.add(sun);
  const fill = new THREE.DirectionalLight(0x9db4ff, 0.7); fill.position.set(-600, 200, -400); scene.add(fill);
  const glow = new THREE.PointLight(0xffe2a8, 2.5, 900, 1.2); scene.add(glow);

  let root = null, parts = [], hover = null, sidePanel = null, model = null, openSide = false, size = [225, 480, 450];
  const mats = [];
  // metal looks black without a room to reflect, so it is kept low and the parts get a little light of their own
  const mat = (color, o = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o, metalness: Math.min(0.35, (o.metalness ?? 0.25) * 0.4) }); mats.push(m); return m; };
  const box = (w, h, d, m, x, y, z) => { const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); g.position.set(x, y, z); return g; };
  const cyl = (r, h, m, x, y, z, axis) => {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 36), m);
    if (axis === 'x') g.rotation.z = Math.PI / 2; if (axis === 'z') g.rotation.x = Math.PI / 2;
    g.position.set(x, y, z); return g;
  };
  // a fan: frame, blades (a disc) and a hub, facing along an axis
  const fan = (r, x, y, z, axis, ring) => {
    const g = new THREE.Group();
    g.add(cyl(r, 24, mat(0x1b1b20, { roughness: 0.8 }), 0, 0, 0, axis));
    g.add(cyl(r * 0.9, 26, mat(0x2a2a30, { roughness: 0.6, transparent: true, opacity: 0.85 }), 0, 0, 0, axis));
    g.add(cyl(r * 0.32, 28, mat(0x111114), 0, 0, 0, axis));
    if (ring) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(r * 0.93, 2.2, 8, 48), mat(0xd4a640, { emissive: 0xd4a640, emissiveIntensity: 0.9 }));
      if (axis === 'x') t.rotation.y = Math.PI / 2; if (axis === 'y') t.rotation.x = Math.PI / 2;
      g.add(t);
    }
    g.position.set(x, y, z);
    return g;
  };
  // every part is a group with { id, title, lines } — hovering shows those
  const part = (id, title, lines) => { const g = new THREE.Group(); g.userData = { id, title, lines: (lines || []).filter(Boolean) }; parts.push(g); root.add(g); return g; };

  function build(m) {
    if (root) { scene.remove(root); root.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); mats.splice(0).forEach((x) => x.dispose()); }
    parts = []; hover = null; tip.hidden = true;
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
    s[1] = Math.max(s[1], bs[1] + 150); s[2] = Math.max(s[2], bs[0] + 140, ((model.gpu && model.gpu.length) || 280) + 60);
    size = s;
    const [W, H, D] = s;
    const col = (COLOURS.find(([re]) => re.test(c.color || '')) || [0, 0x17171b])[1];
    const light = col === 0xe9e9ec;
    const shell = mat(col, { roughness: 0.45, metalness: 0.35 });
    const inner = mat(light ? 0xd8d8dc : 0x3a3a48, { roughness: 0.85 });

    /* ---- the case ---- */
    const cs = part('case', c.name || 'Your case', [c.type, c.panel ? `Side panel: ${c.panel}` : '', Array.isArray(c.dim) ? `${c.dim.join(' × ')} mm` : '', c.volume ? `${Math.round(c.volume)} litres` : '', c.color ? `Colour: ${c.color}` : '', c.note]);
    const t = 4;
    cs.add(box(t, H, W, shell, -D / 2, 0, 0));                 // back
    cs.add(box(D, t, W, shell, 0, H / 2, 0));                  // top
    cs.add(box(D, t, W, shell, 0, -H / 2, 0));                 // bottom
    cs.add(box(D, H, t, inner, 0, 0, -W / 2));                 // right side (behind the board)
    const meshFront = /mesh|airflow/i.test((c.name || '') + ' ' + (c.front || '')) || !c.name;
    cs.add(box(t, H, W, mat(col, { roughness: 0.9, transparent: meshFront, opacity: meshFront ? 0.55 : 1 }), D / 2, 0, 0));   // front
    // feet
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => cs.add(box(40, 10, 20, mat(0x0c0c0e), a * (D / 2 - 40), -H / 2 - 7, b * (W / 2 - 25))));
    // the side panel: glass you can see through, or solid (then it starts opened)
    const glass = /glass|acrylic|window/i.test(c.panel || '') || !c.panel;
    const tint = /tint|smoke|dark/i.test(c.panel || '');
    sidePanel = box(D - 6, H - 6, t, glass
      ? mat(0x9fb0c8, { transparent: true, opacity: tint ? 0.32 : 0.14, roughness: 0.05, metalness: 0.1, depthWrite: false })
      : mat(col, { roughness: 0.6 }), 0, 0, W / 2);
    sidePanel.userData.panel = true;
    if (!glass && !model.keepSide) openSide = true;     // a solid side panel starts opened, or nothing inside would show
    sidePanel.visible = !openSide;
    cs.add(sidePanel);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(D, H, W)), new THREE.LineBasicMaterial({ color: 0xd4a640, transparent: true, opacity: 0.55 }));
    edges.userData.panel = true;
    cs.add(edges);

    /* ---- motherboard ---- */
    const [bw, bh] = bs;
    const zb = -W / 2 + 22, bx0 = -D / 2 + 16, by1 = H / 2 - 24;
    const b = model.board || {};
    const bp = part('board', b.name || 'Motherboard', [b.ff, b.socket ? `Socket ${b.socket}` : '', b.info]);
    const pcb = mat(0x2a3550, { roughness: 0.7 });
    bp.add(box(bw, bh, 2, pcb, bx0 + bw / 2, by1 - bh / 2, zb));
    bp.add(box(30, Math.min(160, bh * 0.5), 26, mat(0x2b2d33, { metalness: 0.6 }), bx0 + 15, by1 - Math.min(160, bh * 0.5) / 2, zb + 14));   // I/O cover
    bp.add(box(bw * 0.28, 60, 10, mat(0x2b2d33, { metalness: 0.6 }), bx0 + bw * 0.6, by1 - bh + 60, zb + 6));   // chipset heatsink
    const sock = { x: bx0 + bw * 0.5, y: by1 - Math.min(90, bh * 0.35) };

    /* ---- processor and cooler ---- */
    const cpu = model.cpu || {};
    part('cpu', cpu.name || 'Processor (CPU)', cpu.lines).add(box(40, 40, 5, mat(0xb8b8bc, { metalness: 0.9, roughness: 0.3 }), sock.x, sock.y, zb + 4));
    const co = model.cooler || {};
    const cp = part('cooler', co.name || 'CPU cooler', co.lines || ['The model is not reported to Windows']);
    if (co.aio) {
      cp.add(cyl(32, 24, mat(0x1b1b20), sock.x, sock.y, zb + 20, 'z'));
      cp.add(cyl(26, 2, mat(0xd4a640, { emissive: 0xd4a640, emissiveIntensity: 0.8 }), sock.x, sock.y, zb + 33, 'z'));
      const rl = Math.min(D - 120, co.size || 360), ry = H / 2 - 22;
      cp.add(box(rl, 27, 122, mat(0x1d1d22, { metalness: 0.4 }), 10, ry, -W / 2 + 85));
      for (let i = 0; i < Math.round(rl / 120); i++) cp.add(fan(58, 10 - rl / 2 + 60 + i * 120, ry - 27, -W / 2 + 85, 'y', true));
      cp.add(cyl(5, H / 2 - sock.y - 30, mat(0x111114), sock.x + 10, (sock.y + ry) / 2, zb + 30));
    } else {
      const h = Math.min(158, W - 50);
      const fins = mat(0xb9bec6, { metalness: 0.85, roughness: 0.35 });
      for (let i = 0; i < 2; i++) cp.add(box(48, 122, h - 10, fins, sock.x - 30 + i * 60, sock.y, zb + 8 + h / 2));
      cp.add(box(110, 12, h - 20, mat(0x9a6a3a, { metalness: 0.9 }), sock.x, sock.y + 64, zb + 8 + h / 2));   // heat pipes
      cp.add(fan(60, sock.x + 2, sock.y, zb + 8 + h / 2, 'x', true));
    }

    /* ---- memory ---- */
    const ram = model.ram || {};
    const n = Math.max(0, Math.min(ram.slots || 4, ram.count || 0));
    if (n) {
      const rp = part('ram', ram.name || 'Memory (RAM)', ram.lines);
      const slots = (ram.slots || 4) <= 2 ? [0, 1] : [1, 3, 0, 2];
      const x0 = Math.min(bx0 + bw - 40, sock.x + 80);
      for (let i = 0; i < n; i++) {
        const sx = x0 + slots[i] * 9;
        rp.add(box(6, 133, 36, mat(0x1a1a1f, { metalness: 0.5 }), sx, sock.y - 15, zb + 20));
        rp.add(box(6.2, 133, 4, mat(0xd4a640, { emissive: 0xd4a640, emissiveIntensity: 0.6 }), sx, sock.y - 15, zb + 38));
      }
    }

    /* ---- graphics card ---- */
    const g = model.gpu;
    if (g) {
      const L = Math.min(D - 40, g.length || 280), slotY = by1 - Math.min(165, bh * 0.55);
      const gp = part('gpu', g.name || 'Graphics card', g.lines);
      const gx0 = -D / 2 + 6;
      gp.add(box(L, 50, 128, mat(0x34363f, { metalness: 0.5, roughness: 0.4 }), gx0 + L / 2, slotY - 25, zb + 8 + 64));
      gp.add(box(L, 3, 128, mat(0x3a3c44, { metalness: 0.8 }), gx0 + L / 2, slotY + 1, zb + 8 + 64));   // backplate
      gp.add(box(4, 60, 120, mat(0x8a8f98, { metalness: 0.9 }), gx0, slotY - 25, zb + 8 + 64));          // bracket
      gp.add(box(L * 0.7, 3, 4, mat(0xd4a640, { emissive: 0xd4a640, emissiveIntensity: 0.9 }), gx0 + L * 0.55, slotY - 10, zb + 8 + 128));   // light strip
      const fans = L > 250 ? 3 : 2;
      for (let i = 0; i < fans; i++) gp.add(fan(L / fans / 2 - 6, gx0 + (i + 0.5) * (L / fans), slotY - 52, zb + 8 + 64, 'y'));
    }

    /* ---- drives ---- */
    (model.drives || []).slice(0, 6).forEach((d, i) => {
      const dp = part('drive-' + i, d.name || 'Drive', d.lines);
      if (d.kind === 'nvme') dp.add(box(80, 22, 3, mat(0x2b2d33, { metalness: 0.6 }), bx0 + bw * 0.4 + (i % 2) * 20, by1 - bh * 0.62 - i * 30, zb + 4));
      else if (d.kind === 'hdd') dp.add(box(147, 26, 101, mat(0x8a8f98, { metalness: 0.8, roughness: 0.4 }), D / 2 - 95, -H / 2 + 20 + (i % 3) * 30, -W / 2 + 70));
      else dp.add(box(100, 7, 70, mat(0x2d2f36, { metalness: 0.5 }), D / 2 - 80, -H / 2 + 112 + (i % 3) * 10, W / 2 - 55));
    });

    /* ---- power supply, under a shroud ---- */
    const p = model.psu || {};
    const pp = part('psu', p.name || 'Power supply (PSU)', p.lines || ['The model is not reported to Windows']);
    pp.add(box(160, 86, 150, mat(0x1a1a1f, { roughness: 0.5, metalness: 0.4 }), -D / 2 + 90, -H / 2 + 50, -W / 2 + 10 + 75));
    pp.add(cyl(60, 3, mat(0x2b2d33), -D / 2 + 90, -H / 2 + 94, -W / 2 + 85, 'y'));
    if (H > 300) cs.add(box(D - 10, 3, W - 10, mat(light ? 0xcfcfd4 : 0x121216, { transparent: true, opacity: 0.45 }), 0, -H / 2 + 100, 0));

    /* ---- case fans ---- */
    const fc = model.fans != null ? model.fans : (H > 380 ? 3 : 2);
    if (fc) {
      const fp = part('fans', 'Case fans', [`${fc} fan${fc === 1 ? '' : 's'}`, 'Front: cool air in · back: warm air out']);
      const front = Math.max(0, Math.min(3, fc - 1)), r = Math.min(60, (H - 140) / 6.5);
      for (let i = 0; i < front; i++) fp.add(fan(r, D / 2 - 22, H / 2 - 80 - i * (r * 2 + 8), 0, 'x', true));
      fp.add(fan(Math.min(60, r), -D / 2 + 22, sock.y, -W / 2 + 85, 'x', true));
    }

    glow.position.set(D * 0.15, H * 0.1, W / 2 + 60);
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
    p.traverse((o) => { if (o.isMesh && !o.userData.panel) { const m = o.material; if (on) { m.userData.e = m.userData.e ?? m.emissiveIntensity; m.userData.c = m.userData.c ?? m.emissive.getHex(); m.emissive.setHex(0xd4a640); m.emissiveIntensity = 0.35; } else if (m.userData.c != null) { m.emissive.setHex(m.userData.c); m.emissiveIntensity = m.userData.e; } } });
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
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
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
  let alive = true;
  (function loop() {
    if (!alive) return;
    if (!host.isConnected) { dispose(); return; }
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  })();
  function dispose() {
    alive = false; ro.disconnect(); controls.dispose();
    if (root) root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    mats.forEach((x) => x.dispose()); renderer.dispose(); renderer.domElement.remove(); tip.remove();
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
