// @ts-nocheck
// The transmon 3D view (cryostat → chip → qubit → Josephson junction) that follows H(q0) → CNOT(q0, q1) → readout.
// Ported from the standalone prototype; geometry and numbers follow the sources listed in its menu.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export function mountTransmon(root: HTMLElement): () => void {
  const $ = (id: string) => root.querySelector('#' + id);
  const offs: (() => void)[] = [];
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  let raf = 0, stopped = false;

  const vp = $('viewport');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch (e) { $('err').style.display = 'flex'; throw e; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  vp.appendChild(renderer.domElement);
  const labels = new CSS2DRenderer(); labels.domElement.className = 'labels'; vp.appendChild(labels.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070c);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0x9fb4d8, 0x0a0c12, 0.35));
  const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(6, 12, 8); scene.add(key);
  const rim = new THREE.DirectionalLight(0x7fb3ff, 0.6); rim.position.set(-8, 4, -6); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 400);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = 0.08;
  // bloom: only bright things (pulses, glowing parts) bleed light, like on a real camera
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.35, 0.985); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0);

  // ---------- materials ----------
  const M = {
    gold: new THREE.MeshStandardMaterial({ color: 0xd9a84a, metalness: 1, roughness: 0.26 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xc27a45, metalness: 1, roughness: 0.32 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xb4bac4, metalness: 1, roughness: 0.38 }),
    alu: new THREE.MeshStandardMaterial({ color: 0xd3d7de, metalness: 0.95, roughness: 0.3 }),
    aluFilm: new THREE.MeshStandardMaterial({ color: 0xc7ccd4, metalness: 0.9, roughness: 0.36 }),
    gap: new THREE.MeshStandardMaterial({ color: 0x1a2a3c, metalness: 0.1, roughness: 0.25 }),
    sapphire: new THREE.MeshPhysicalMaterial({ color: 0x9cc0e2, roughness: 0.06, transmission: 0.8, thickness: 0.5, ior: 1.77, transparent: true, opacity: 0.95 }),
    pcb: new THREE.MeshStandardMaterial({ color: 0x1b2420, roughness: 0.7 }),
    g10: new THREE.MeshStandardMaterial({ color: 0xcfc49a, roughness: 0.6 }),
    amp: new THREE.MeshStandardMaterial({ color: 0x8a8f99, metalness: 0.9, roughness: 0.35, emissive: 0x6fd3ff, emissiveIntensity: 0 }),
    rack: new THREE.MeshStandardMaterial({ color: 0x2a2f3a, metalness: 0.6, roughness: 0.5 }),
    bond: new THREE.MeshStandardMaterial({ color: 0xe2e5ea, metalness: 1, roughness: 0.25 }),
    junction: new THREE.MeshStandardMaterial({ color: 0xff7fbf, emissive: 0x7a1f4f, metalness: 0.5, roughness: 0.3 })
  };

  // ---------- helpers ----------
  const GLOW = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  function glow(color, size) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); return s; }
  function label(text, pos, parent, cls = '') { const d = document.createElement('div'); d.className = 'lbl ' + cls; d.textContent = text; const o = new CSS2DObject(d); o.position.copy(pos); parent.add(o); return o; }
  function box(w, h, d, mat, x, y, z, parent) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; }
  function cyl(r, h, mat, x, y, z, parent, seg = 32) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(x, y, z); parent.add(m); return m; }
  class Path { constructor(pts) { this.p = pts; this.l = [0]; for (let i = 1; i < pts.length; i++) this.l.push(this.l[i - 1] + pts[i].distanceTo(pts[i - 1])); this.len = this.l[this.l.length - 1]; }
    at(t) { const d = Math.min(Math.max(t, 0), 1) * this.len; let i = 1; while (i < this.l.length - 1 && this.l[i] < d) i++; const a = this.p[i - 1], b = this.p[i], s = (d - this.l[i - 1]) / ((this.l[i] - this.l[i - 1]) || 1); return a.clone().lerp(b, s); } }
  function cpw(pts2, y, w, g, parent, centerMat = M.aluFilm) {
    for (let i = 1; i < pts2.length; i++) { const [x1, z1] = pts2[i - 1], [x2, z2] = pts2[i]; const len = Math.hypot(x2 - x1, z2 - z1), ang = Math.atan2(z2 - z1, x2 - x1);
      box(len + w + 2 * g, 0.006, w + 2 * g, M.gap, (x1 + x2) / 2, y + 0.003, (z1 + z2) / 2, parent).rotation.y = -ang;
      box(len + w, 0.01, w, centerMat, (x1 + x2) / 2, y + 0.007, (z1 + z2) / 2, parent).rotation.y = -ang; }
    return new Path(pts2.map(([x, z]) => new THREE.Vector3(x, y + 0.05, z)));
  }
  // A visible wave packet: carrier oscillation inside a Gaussian envelope, riding along a path.
  const lineMats = [];
  class Packet {
    constructor(color, width = 4, n = 110) { this.n = n; this.pos = new Float32Array(n * 3); this.geo = new LineGeometry(); this.geo.setPositions(this.pos);
      this.mat = new LineMaterial({ color, linewidth: width, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); lineMats.push(this.mat);
      this.line = new Line2(this.geo, this.mat); this.line.frustumCulled = false; this.halo = glow(color, 0.6); this.obj = new THREE.Group(); this.obj.add(this.line, this.halo); this.obj.visible = false; }
    place(path, s, o) { const { span, amp, cycles, axis = UP, scale = 1, phase = 0 } = o; const L = path.len;
      for (let i = 0; i < this.n; i++) { const f = i / (this.n - 1), u = (f - 0.5) * span; const p = path.at(s + u / L); const env = Math.exp(-Math.pow(u / (span * 0.26), 2));
        p.addScaledVector(axis, amp * scale * env * Math.sin(2 * Math.PI * cycles * f - phase)); this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z; }
      const buf = this.geo.attributes.instanceStart.data.array; for (let i = 0; i < this.n - 1; i++) { buf.set(this.pos.subarray(i * 3, i * 3 + 3), i * 6); buf.set(this.pos.subarray(i * 3 + 3, i * 3 + 6), i * 6 + 3); }
      this.geo.attributes.instanceStart.data.needsUpdate = true; this.halo.position.copy(path.at(s)); this.halo.scale.setScalar(o.halo ?? (0.5 + 0.3 * scale)); this.obj.visible = true; }
  }
  function bloch(parent, pos, r) {
    const g = new THREE.Group(); g.position.copy(pos);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial({ color: 0x7fb3ff, wireframe: true, transparent: true, opacity: 0.12 })));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.006, 6, 64), new THREE.MeshBasicMaterial({ color: 0x7fb3ff, transparent: true, opacity: 0.5 })); ring.rotation.x = Math.PI / 2; g.add(ring);
    const ax = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 2 * r, 6), new THREE.MeshBasicMaterial({ color: 0x5a6788 })); g.add(ax);
    const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), r, 0xffb347, r * 0.28, r * 0.16); g.add(arrow);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(r * 0.08, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffb347 })); g.add(dot);
    label('|0⟩', new THREE.Vector3(0, r + 0.08, 0), g); label('|1⟩', new THREE.Vector3(0, -r - 0.02, 0), g);
    parent.add(g);
    return { g, set(v) { const L = v.length(); arrow.visible = L > 0.05; if (L > 0.05) { arrow.setDirection(v.clone().normalize()); arrow.setLength(r * L, r * 0.28 * Math.max(L, 0.4), r * 0.16 * Math.max(L, 0.4)); } } };
  }
  const clickables = [];

  // =========== LEVEL 1 · cryostat with the full readout chain ===========
  function buildFridge() {
    const g = new THREE.Group();
    const plates = [[6.6, 2.4, '300 kelvin · room temperature', M.steel], [5.6, 2.25, '50 kelvin', M.gold], [4.4, 2.05, '4 kelvin', M.gold], [3.2, 1.85, 'Still · 0.8 kelvin', M.gold], [2.1, 1.65, 'Cold plate · 0.1 kelvin', M.gold], [1.0, 1.5, 'Mixing chamber · 0.01 kelvin', M.gold]];
    plates.forEach(([y, r, name, mat]) => { cyl(r, 0.12, mat, 0, y, 0, g, 96); label(name, new THREE.Vector3(r + 0.15, y, 0), g); });
    for (let i = 1; i < plates.length; i++) { const top = plates[i - 1][0], bot = plates[i][0], r = plates[i][1] - 0.25;
      for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + 0.4; cyl(0.05, top - bot, i === 1 ? M.steel : M.g10, Math.cos(a) * r, (top + bot) / 2, Math.sin(a) * r, g, 12); } }
    const ia = 0.9, ix = Math.cos(ia) * 0.95, iz = Math.sin(ia) * 0.95;
    [0.9, 1.2, 1.5, 1.8, 2.1].forEach((a) => { const x = Math.cos(a) * 0.95, z = Math.sin(a) * 0.95; cyl(0.03, 6.3, M.copper, x, 3.85, z, g, 10);
      [5.6, 4.4, 3.2, 2.1].forEach((y) => cyl(0.06, 0.16, M.gold, x, y + 0.14, z, g, 12)); });
    label('Filters (attenuators)', new THREE.Vector3(ix + 0.2, 3.36, iz), g);
    const oa = 4.0, ox = Math.cos(oa) * 0.95, oz = Math.sin(oa) * 0.95;
    cyl(0.035, 6.6, M.copper, ox, 3.7, oz, g, 10);
    const twpa = box(0.36, 0.24, 0.26, M.amp.clone(), ox, 1.28, oz, g); label('First amplifier · 0.01 kelvin', new THREE.Vector3(ox - 0.25, 1.32, oz), g, 'q');
    const hemt = box(0.42, 0.28, 0.3, M.amp.clone(), ox, 4.68, oz, g); label('Second amplifier · 4 kelvin', new THREE.Vector3(ox - 0.25, 4.72, oz), g, 'q');
    const rack = box(2.6, 0.8, 1.2, M.rack, 0, 7.55, 0, g); label('Room-temperature electronics · signal generator sends, digitizer reads', new THREE.Vector3(0, 8.1, 0), g, 'q');
    cyl(0.14, 1.4, M.copper, 0, 0.25, 0, g, 24);
    const sb = box(0.95, 0.38, 0.95, M.copper, 0, -0.62, 0, g); sb.userData.goto = 'chip'; clickables.push(sb);
    label('Sample box · chip inside', new THREE.Vector3(0.6, -0.62, 0), g, 'go');
    const inPath = new Path([new THREE.Vector3(ix, 7.4, iz), new THREE.Vector3(ix, 0.9, iz), new THREE.Vector3(0, -0.45, 0)]);
    const outPath = new Path([new THREE.Vector3(0, -0.45, 0), new THREE.Vector3(ox, 0.6, oz), new THREE.Vector3(ox, 7.4, oz)]);
    return { group: g, scale: 'scale ≈ 30 cm', inPath, outPath, twpa, hemt, rack, home: { pos: [5.6, 4.6, 8.2], tgt: [0, 3, 0] },
      text: 'Dilution refrigerator. The chip sits at the bottom at about 10 mK. Control pulses are made at room temperature by an arbitrary waveform generator (AWG) and go down coaxial lines through attenuators that remove thermal noise. The answer comes back up a separate output line: a TWPA and a HEMT amplifier boost the faint signal, and a digitizer at room temperature records it. This whole chain is the detector.' };
  }

  // =========== LEVEL 2 · chip with Bloch spheres above the qubits ===========
  function buildChip() {
    const g = new THREE.Group(); const TOP = 0.18;
    box(16, 0.6, 16, M.copper, 0, -0.5, 0, g);
    [[0, -6.5, 16, 3], [0, 6.5, 16, 3], [-6.5, 0, 3, 10], [6.5, 0, 3, 10]].forEach(([x, z, w, d]) => box(w, 0.12, d, M.pcb, x, -0.14, z, g));
    box(10, 0.35, 10, M.sapphire, 0, 0, 0, g); box(10, 0.004, 10, M.aluFilm, 0, TOP + 0.001, 0, g);
    label('Sapphire', new THREE.Vector3(-5, 0, 5), g); label('Aluminium film', new THREE.Vector3(-4.3, TOP, 4.4), g);
    const xs = [-3.2, 0, 3.2], zq = 0.8, L = 1.2, w = 0.26, gp = 0.14; const qubits = [];
    xs.forEach((x, i) => {
      const mat = M.aluFilm.clone(); mat.emissive = new THREE.Color(0xffb347); mat.emissiveIntensity = 0;
      box(2 * L + 2 * gp, 0.006, w + 2 * gp, M.gap, x, TOP + 0.004, zq, g); box(w + 2 * gp, 0.006, 2 * L + 2 * gp, M.gap, x, TOP + 0.004, zq, g);
      const a = box(2 * L, 0.012, w, mat, x, TOP + 0.009, zq, g), b = box(w, 0.012, 2 * L, mat, x, TOP + 0.009, zq, g); a.userData.goto = b.userData.goto = 'qubit'; clickables.push(a, b);
      box(0.16, 0.02, 0.1, M.junction, x, TOP + 0.012, zq + L + 0.06, g);
      label('q' + i, new THREE.Vector3(x + 0.95, TOP + 0.1, zq - 0.95), g, 'q');
      const resMat = M.aluFilm.clone(); resMat.emissive = new THREE.Color(0x6fd3ff); resMat.emissiveIntensity = 0;
      const pts = [[x, zq - L - gp - 0.05], [x, -0.9]]; let s = 1; for (let k = 0; k < 6; k++) { const z = -0.9 - k * 0.42; pts.push([x + 0.7 * s, z], [x + 0.7 * s, z - 0.42]); s = -s; } pts.push([x, -3.42], [x, -3.95]);
      cpw(pts, TOP, 0.07, 0.05, g, resMat);
      const dx = x + 0.9; const drive = cpw([[dx, 4.95], [dx, 2.6], [x + 0.35, 2.25]], TOP, 0.1, 0.06, g);
      const bl = bloch(g, new THREE.Vector3(x, 1.25, zq), 0.62);
      qubits.push({ mat, resMat, drive, bloch: bl, x });
    });
    const feed = cpw([[-4.95, -4.2], [4.95, -4.2]], TOP, 0.16, 0.09, g);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85 });
    const rings = [xs[0], xs[1]].map((x, i) => { const r = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.035, 8, 96), ringMat); r.rotation.x = Math.PI / 2; r.position.set(x, TOP + 0.05, zq); r.visible = false; g.add(r);
      const l = label(i ? 'target · q1' : 'control · q0', new THREE.Vector3(x, TOP + 0.05, zq + 1.75), g, 'q'); return { r, l }; });
    const cMat = M.aluFilm.clone(); cMat.emissive = new THREE.Color(0xffb347); cMat.emissiveIntensity = 0;
    const c01 = cpw([[xs[0] + L + gp + 0.02, zq], [xs[1] - L - gp - 0.02, zq]], TOP, 0.12, 0.06, g, cMat);
    cpw([[xs[1] + L + gp + 0.02, zq], [xs[2] - L - gp - 0.02, zq]], TOP, 0.12, 0.06, g);
    const bond = (x1, z1, x2, z2) => { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(x1, TOP + 0.01, z1), new THREE.Vector3((x1 + x2) / 2, TOP + 0.55, (z1 + z2) / 2), new THREE.Vector3(x2, -0.06, z2)]); g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 20, 0.018, 6), M.bond)); };
    [-0.12, 0, 0.12].forEach((o) => { bond(-4.9, -4.2 + o, -6.1, -4.2 + o); bond(4.9, -4.2 + o, 6.1, -4.2 + o); xs.forEach((x) => bond(x + 0.9 + o, 4.9, x + 0.9 + o, 6.0)); });
    // gold traces on the board and SMA connectors at its edge, as on a real sample holder
    const sma = (x, z, rotY) => { const s = new THREE.Group(); s.position.set(x, -0.05, z); s.rotation.y = rotY;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.7, 6), M.gold); body.rotation.z = Math.PI / 2; s.add(body);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 24), M.gold); barrel.rotation.z = Math.PI / 2; barrel.position.x = 0.75; s.add(barrel);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 12), M.steel); pin.rotation.z = Math.PI / 2; pin.position.x = 1.3; s.add(pin); g.add(s); };
    sma(-8.2, -4.2, 0); sma(8.2, -4.2, Math.PI); [-3.2, 0, 3.2].forEach((x) => sma(x + 0.9, 8.2, Math.PI / 2));
    [[-7.1, -4.2, 2.2, 0.18], [7.1, -4.2, 2.2, 0.18]].forEach(([x, z, w, d]) => box(w, 0.02, d, M.gold, x, -0.07, z, g));
    [-3.2, 0, 3.2].forEach((x) => box(0.18, 0.02, 2.2, M.gold, x + 0.9, -0.07, 7.1, g));
    label('Coaxial connector', new THREE.Vector3(-8.4, 0.4, -4.2), g);
    label('Readout line in', new THREE.Vector3(-4.6, TOP, -4.7), g); label('Readout line out → amplifiers', new THREE.Vector3(3.2, TOP, -4.7), g);
    label('Readout resonator', new THREE.Vector3(-4.2, TOP, -2.2), g); label('Control line', new THREE.Vector3(-2.0, TOP, 4.3), g); label('Coupler', new THREE.Vector3(-1.6, TOP, 0.35), g);
    return { group: g, scale: 'scale ≈ 5 mm', qubits, feed, c01, cMat, rings, ringMat, home: { pos: [0, 9.5, 9.5], tgt: [0, 0, 0.3] },
      text: 'Sapphire chip covered by a thin aluminium film; where the film is etched away you see bare sapphire. Each cross is one qubit (Xmon). The sphere above each qubit is its Bloch sphere: up is |0⟩, down is |1⟩. Drive lines bring microwave pulses; each qubit has a readout resonator coupled to the shared feedline.' };
  }

  // =========== LEVEL 3 · one Xmon ===========
  function buildQubit() {
    const g = new THREE.Group(); const TOP = 0.3;
    box(18, 0.6, 18, M.sapphire, 0, 0, 0, g); box(18, 0.02, 18, M.aluFilm, 0, TOP + 0.01, 0, g);
    const L = 4, w = 1, gp = 0.55;
    box(2 * L + 2 * gp, 0.02, w + 2 * gp, M.gap, 0, TOP + 0.02, 0, g); box(w + 2 * gp, 0.02, 2 * L + 2 * gp + 1.2, M.gap, 0, TOP + 0.02, 0.6, g);
    const cm = M.aluFilm.clone(); cm.emissive = new THREE.Color(0xffb347); cm.emissiveIntensity = 0;
    box(2 * L, 0.06, w, cm, 0, TOP + 0.05, 0, g); box(w, 0.06, 2 * L, cm, 0, TOP + 0.05, 0, g);
    const z0 = L + 0.05, z1 = L + gp + 1.15, half = 0.55, t = 0.1;
    box(2 * half + t, 0.05, t, M.alu, 0, TOP + 0.06, z0 + 0.15, g); box(2 * half + t, 0.05, t, M.alu, 0, TOP + 0.06, z1 - 0.1, g);
    [-half, half].forEach((x) => { box(t, 0.05, (z1 - z0) / 2 - 0.12, M.alu, x, TOP + 0.06, z0 + 0.15 + (z1 - z0) / 4 - 0.05, g); box(t, 0.05, (z1 - z0) / 2 - 0.12, M.alu, x, TOP + 0.09, z1 - 0.1 - (z1 - z0) / 4 + 0.05, g);
      const j = box(0.24, 0.1, 0.24, M.junction, x, TOP + 0.09, (z0 + z1) / 2 + 0.07, g); j.userData.goto = 'junction'; clickables.push(j); });
    box(0.3, 0.05, 0.2, M.alu, 0, TOP + 0.06, z0 + 0.05, g);
    const drive = cpw([[6, 8.6], [3, 5.6], [1.6, 5.2]], TOP + 0.02, 0.35, 0.22, g); cpw([[0, -L - gp - 0.4], [0, -8.6]], TOP + 0.02, 0.35, 0.22, g);
    const bl = bloch(g, new THREE.Vector3(0, 3.2, 0), 2.2);
    label('Aluminium cross (capacitor)', new THREE.Vector3(-L + 0.6, TOP + 0.1, -0.9), g); label('Gap · bare sapphire', new THREE.Vector3(L + 0.2, TOP, 1.1), g);
    label('Loop with two Josephson junctions — click one', new THREE.Vector3(0, TOP + 0.3, (z0 + z1) / 2 + 0.9), g, 'go'); label('Control line', new THREE.Vector3(4.6, TOP, 7.2), g); label('To readout resonator', new THREE.Vector3(0.4, TOP, -7.5), g);
    return { group: g, scale: 'scale ≈ 300 µm', mat: cm, bloch: bl, drive, home: { pos: [0, 11, 12], tgt: [0, 1, 1] },
      text: 'The aluminium cross is a capacitor; it connects to ground through a SQUID, a loop with two Josephson junctions. The junctions make the circuit non-linear, so the two lowest energy levels, about 5 GHz apart, work as |0⟩ and |1⟩. A microwave pulse at exactly that frequency turns the Bloch arrow.' };
  }

  // =========== LEVEL 4 · Josephson junction ===========
  function buildJunction() {
    const g = new THREE.Group();
    box(12, 0.6, 7, M.sapphire, 0, -0.3, 0, g);
    const glass = (c) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.85, roughness: 0.28, transparent: true, opacity: 0.42, depthWrite: false });
    box(5.6, 0.3, 1.3, glass(0xd3d7de), -2.2, 0.15, 0, g);
    const barrier = box(1.3, 0.06, 1.3, new THREE.MeshPhysicalMaterial({ color: 0x58c4ff, emissive: 0x0b3a55, transparent: true, opacity: 0.6, roughness: 0.2, depthWrite: false }), 0, 0.33, 0, g);
    box(1.3, 0.45, 1.3, glass(0xdfe3ea), 0, 0.585, 0, g); box(4.6, 0.45, 1.3, glass(0xdfe3ea), 2.95, 0.225, 0, g); box(0.25, 0.6, 1.3, glass(0xdfe3ea), 0.72, 0.43, 0, g);
    label('Aluminium · bottom layer', new THREE.Vector3(-3.6, 0.35, 0.9), g); label('Aluminium oxide barrier · 1–2 nanometres', new THREE.Vector3(0, 0.36, 0.95), g, 'q');
    label('Aluminium · top layer', new THREE.Vector3(3.2, 0.5, 0.9), g); label('Cooper pair · 2 electrons', new THREE.Vector3(-1.4, 0.6, -0.9), g);
    const path = new Path([new THREE.Vector3(-4.8, 0.15, 0), new THREE.Vector3(-0.25, 0.15, 0), new THREE.Vector3(-0.1, 0.33, 0), new THREE.Vector3(0.1, 0.6, 0), new THREE.Vector3(0.6, 0.6, 0), new THREE.Vector3(1.1, 0.22, 0), new THREE.Vector3(5.1, 0.22, 0)]);
    const eMat = new THREE.MeshStandardMaterial({ color: 0x5ee6ff, emissive: 0x2bb8d6, emissiveIntensity: 1.2, roughness: 0.3 });
    const pairs = []; for (let i = 0; i < 24; i++) { const p = new THREE.Group(); const a = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), eMat), b = a.clone(); a.position.x = 0.07; b.position.x = -0.07; p.add(a, b, glow(0x5ee6ff, 0.35)); g.add(p); pairs.push({ p, base: 0.47 + (i / 23 - 0.5) * 0.7, ph: Math.random() * 6.28, z: (Math.random() - 0.5) * 0.9, spin: Math.random() * 6 }); }
    const meter = label('', new THREE.Vector3(-1.6, -0.1, 1.4), g, 'q');
    return { group: g, scale: 'scale ≈ 300 nm', pairs, path, barrier, meter, home: { pos: [4.2, 3.2, 5.2], tgt: [0, 0.3, 0] },
      text: 'Two aluminium films separated by an aluminium-oxide barrier 1–2 nm thick. Below about 1.2 K aluminium superconducts: electrons bind into Cooper pairs (charge 2e) that tunnel through the oxide without resistance. Layer thickness exaggerated; Cooper pairs are drawn as particles, although in the metal they form one shared quantum state.' };
  }

  const LV = { fridge: buildFridge(), chip: buildChip(), qubit: buildQubit(), junction: buildJunction() };
  Object.values(LV).forEach((l) => scene.add(l.group));
  const PK = { drive: new Packet(0xffb347, 5), read: new Packet(0x6fd3ff, 5), cr: new Packet(0xffb347, 4) };
  Object.values(PK).forEach((p) => scene.add(p.obj));

  // ---------- level switching & camera ----------
  let current = null;
  function showLevel(name) { if (current === name) return; current = name;
    Object.entries(LV).forEach(([k, l]) => { const on = k === name; l.group.visible = on; l.group.traverse((o) => { if (o.isCSS2DObject) o.visible = on; }); });
    root.querySelectorAll('#lvlList button[data-level]').forEach((b) => b.setAttribute('aria-current', b.dataset.level === name ? 'true' : 'false'));
    $('lvlName').textContent = ({ fridge: 'Cryostat + detector', chip: 'Chip', qubit: 'Qubit', junction: 'Josephson junction' })[name]; }
  // Exploring: the story keeps looping; the camera is yours until you leave it alone for 5 s.
  let exploring = false, dragging = false, lastTouch = 0;
  const touch = () => { exploring = true; lastTouch = performance.now(); };
  function setFollow(on) { exploring = !on; if (on) camera.userData.lvl = null; }
  function goManual(name) { touch(); showLevel(name); const h = LV[name].home; camera.position.set(...h.pos); controls.target.set(...h.tgt); }
  const lvlBtn = $('lvlBtn'), lvlList = $('lvlList');
  const setMenu = (on) => { lvlList.hidden = !on; lvlBtn.setAttribute('aria-expanded', on ? 'true' : 'false'); };
  lvlBtn.addEventListener('click', () => setMenu(lvlList.hidden));
  root.querySelectorAll('#lvlList button[data-level]').forEach((b) => b.addEventListener('click', () => { goManual(b.dataset.level); setMenu(false); }));
  on(document, 'pointerdown', (e) => { if (!e.target.closest('.lvlmenu')) setMenu(false); });
  $('back').addEventListener('click', () => setFollow(true));
  controls.addEventListener('start', () => { dragging = true; touch(); });
  controls.addEventListener('end', () => { dragging = false; touch(); });
  renderer.domElement.addEventListener('wheel', touch, { passive: true });
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let downAt = null;
  function pick(e) { const r = renderer.domElement.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(clickables.filter((o) => LV[current].group === o.parent), false)[0]; return hit && hit.object.userData.goto; }
  renderer.domElement.addEventListener('pointermove', (e) => { renderer.domElement.style.cursor = pick(e) ? 'pointer' : 'grab'; });
  renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => { if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return; const to = pick(e); if (to) goManual(to); });

  // ---------- the story: every moment of the circuit ----------
  const Q0 = new THREE.Vector3(-3.2, 0.6, 0.8);
  const PH = [
    { id: 'gen',   k: 'H on q0 · 1/5', lvl: 'fridge',   dur: 3.2 },
    { id: 'down',  k: 'H on q0 · 2/5', lvl: 'fridge',   dur: 6.0 },
    { id: 'chip',  k: 'H on q0 · 3/5', lvl: 'chip',     dur: 4.5 },
    { id: 'hgate', k: 'H on q0 · 4/5 · gate applied', lvl: 'chip', dur: 4.0 },
    { id: 'hjunc', k: 'H on q0 · 5/5 · inside q0’s junction', lvl: 'junction', dur: 8.0 },
    { id: 'cnot',  k: 'CNOT on q0, q1 · gate applied', lvl: 'chip', dur: 10.0 },
    { id: 'cjunc', k: 'CNOT · inside q1’s junction', lvl: 'junction', dur: 8.0 },
    { id: 'probe', k: 'Readout · 1/5', lvl: 'chip',     dur: 3.6 },
    { id: 'ring',  k: 'Readout · 2/5 · collapse', lvl: 'chip', dur: 4.4 },
    { id: 'rjunc', k: 'Readout · 3/5 · inside q0’s junction', lvl: 'junction', dur: 7.0 },
    { id: 'amp',   k: 'Readout · 4/5', lvl: 'fridge',   dur: 6.5 },
    { id: 'digit', k: 'Readout · 5/5', lvl: 'fridge',   dur: 4.0 }
  ];
  const IX = Object.fromEntries(PH.map((x, i) => [x.id, i]));
  const HOLD = 5.0;
  const LEAD = 2.0;   // extra seconds to look around each time the story moves to another level
  const leadOf = (i) => PH[i].lvl !== PH[(i - 1 + PH.length) % PH.length].lvl ? LEAD : 0;
  const ST = {
    s0: { amp: { 0: 1 }, txt: '|000⟩' },
    s1: { amp: { 0: Math.SQRT1_2, 4: Math.SQRT1_2 }, txt: '(|000⟩ + |100⟩) / √2' },
    s2: { amp: { 0: Math.SQRT1_2, 6: Math.SQRT1_2 }, txt: '(|000⟩ + |110⟩) / √2' }
  };
  const stOf = (k) => k === 's3' ? (bit ? { amp: { 6: 1 }, txt: '|110⟩  (collapsed)' } : { amp: { 0: 1 }, txt: '|000⟩  (collapsed)' }) : ST[k];
  // ---------- small callout that rides next to whatever is moving ----------
  const calloutEl = $('callout'), calloutBody = $('calloutBody');
  const leader = $('leader'), leaderPath = $('leaderPath'), leaderDot = $('leaderDot');
  const _v = new THREE.Vector3();
  const CJ = new THREE.Vector3(0, 0.75, 0), CQ0 = new THREE.Vector3(-3.2, 2.25, 0.8), CCOUP = new THREE.Vector3(-1.6, 0.45, 0.8), CRES = new THREE.Vector3(-1.6, 0.3, -2.4), CRACK = new THREE.Vector3(0, 8.0, 0);
  let lastCallout = '';
  function updateCallout(P, p, holding) {
    const F = LV.fridge, at = (k) => k.obj.visible ? k.halo.position : null;
    const PID = P.id; let pos = null, head = '', txt = '', code = '';
    if (PID === 'hjunc') { pos = CJ; head = 'Inside q0’s Josephson junction'; txt = holding ? 'After the H gate q0 is half |0⟩, half |1⟩, so the pairs now slosh much more strongly through the oxide.' : 'Cooper pairs (electrons bound in twos) tunnel back and forth through the thin oxide. In |0⟩ this sloshing is small; the pulse makes it grow.'; code = 'q0: |0⟩ → (|0⟩ + |1⟩)/√2'; }
    if (PID === 'cjunc') { pos = CJ; head = 'Inside q1’s Josephson junction'; txt = holding ? 'q1 now sloshes too, in step with q0: what q1 does depends on q0. That link is the entanglement.' : 'Before the CNOT, q1’s pairs were almost still. The gate made them move only in the case where q0 is 1.'; code = 'q1: |0⟩ → entangled with q0'; }
    if (PID === 'rjunc') { pos = CJ; head = 'Inside q0’s junction after readout'; txt = bit ? 'Measured 1: the sloshing settles to the strong, excited pattern.' : 'Measured 0: the sloshing settles back to the calm ground state.'; code = 'q0 = ' + bit; }
    if (PID === 'gen') { pos = CRACK; head = 'Signal generator · room temperature'; txt = 'Shapes a microwave pulse 30 nanoseconds long, tuned to q0’s own frequency (about 6 gigahertz).'; }
    if (PID === 'down') { pos = at(PK.drive); const y = pos ? pos.y : 0; head = 'Cable going down';
      txt = y > 5.6 ? 'Leaves room temperature and enters the 50 kelvin stage.' : y > 4.4 ? 'Filter at 4 kelvin: makes the pulse 100 times weaker, and the heat noise with it.' : y > 2.1 ? 'Filter at 0.1 kelvin: another 100 times weaker, even less noise.' : y > 0.9 ? 'Last filter, on the coldest plate (0.01 kelvin).' : 'Into the copper box that holds the chip.'; }
    if (PID === 'chip') { pos = at(PK.drive); head = 'q0’s control line'; txt = 'Runs across the chip and ends next to q0 through a tiny capacitor, so only q0 feels the pulse.'; }
    if (PID === 'hgate') { pos = CQ0; head = 'H gate on q0'; txt = holding ? 'q0 is now half |0⟩, half |1⟩: its arrow lies on the equator.' : 'q0 absorbs the pulse; its arrow turns from up (|0⟩) to the side.'; code = '|000⟩ → (|000⟩ + |100⟩)/√2'; }
    if (PID === 'cnot') { head = 'CNOT (controlled-NOT) · q0 controls q1';
      if (p < 0.3) { pos = at(PK.cr) || CCOUP; txt = 'Step 1 of 3: a 250-nanosecond pulse at q1’s frequency is sent on q0’s line. q0 is the control, q1 the target.'; }
      else if (p < 0.68) { pos = CCOUP; txt = 'Step 2 of 3: through the coupler the pulse turns q1, but only in the part where q0 is 1. So |100⟩ becomes |110⟩; |000⟩ is left alone.'; }
      else { pos = CCOUP; txt = 'Step 3 of 3: q0 and q1 are entangled. Measuring one tells you the other. Both arrows shrank to the centre: neither qubit has its own direction now.'; }
      code = '(|000⟩ + |100⟩)/√2 → (|000⟩ + |110⟩)/√2'; }
    if (PID === 'probe') { pos = at(PK.read); head = 'Readout tone'; txt = 'A very weak tone, only a few particles of light (photons), enters the readout line at 6.4–7.2 gigahertz.'; }
    if (PID === 'ring') { pos = CRES; head = 'Resonators'; txt = holding ? 'Collapsed: only one possibility is left.' : 'Each resonator’s pitch shifts slightly with its qubit, so the tone comes out shifted one way for 0 and another way for 1.'; code = bit ? '→ |110⟩' : '→ |000⟩'; }
    if (PID === 'amp') { pos = at(PK.read); head = 'Readout line going up';
      txt = p < 0.15 ? 'The signal leaves the chip, far too weak to read.' : p < 0.32 ? 'First amplifier, at 0.01 kelvin: about 100 times stronger, adding almost no noise (a travelling-wave parametric amplifier).' : p < 0.55 ? 'Up through the cold stages.' : p < 0.75 ? 'Second amplifier, at 4 kelvin: about 8,000 times stronger (a low-noise transistor amplifier).' : 'On to room temperature.'; }
    if (PID === 'digit') { pos = CRACK; head = 'Digitizer · the detector'; txt = 'Records 80 nanoseconds of signal and turns it into one point. Points for 0 and for 1 fall in two separate clouds; the cloud gives the bit.'; code = 'q0 = ' + bit + ', q1 = ' + bit; }
    if (!pos || current !== P.lvl) { calloutEl.hidden = true; leader.style.display = 'none'; return; }
    const html = '<b>' + head + '</b>' + txt + (code ? '<code>' + code + '</code>' : '');
    if (html !== lastCallout) { calloutBody.innerHTML = html; lastCallout = html; }
    _v.copy(pos).project(camera);
    if (_v.z > 1) { calloutEl.hidden = true; leader.style.display = 'none'; return; }
    calloutEl.hidden = false; leader.style.display = 'block';
    const W = vp.clientWidth, H = vp.clientHeight, w = calloutEl.offsetWidth, h = calloutEl.offsetHeight;
    const x = (_v.x + 1) / 2 * W, y = (1 - _v.y) / 2 * H;
    // the box sits in a column at the side opposite the thing it explains, so it never covers the drawing
    const onRight = x < W / 2;   // point on the left half → box on the right, and the other way round
    const left = onRight ? W - w - 24 : 24;
    const top = Math.min(Math.max(y - h / 2, 64), H - h - 72);
    calloutEl.style.transform = 'translate(' + left.toFixed(1) + 'px,' + top.toFixed(1) + 'px)';
    // leader: from the box edge to the point, ending in an arrowhead
    const sx = onRight ? left : left + w, sy = top + h / 2;
    const bend = Math.max(60, Math.abs(x - sx) * 0.45) * (onRight ? -1 : 1);
    leaderPath.setAttribute('d', `M${sx.toFixed(1)},${sy.toFixed(1)} C${(sx + bend).toFixed(1)},${sy.toFixed(1)} ${(x - bend * 0.6).toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`);
    leaderDot.setAttribute('cx', sx.toFixed(1)); leaderDot.setAttribute('cy', sy.toFixed(1));
  }
  let ph = 0, tp = 0, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, bit = 0, iqShot = null;
  function jump(i) { ph = (i + PH.length) % PH.length; tp = 0; if (PH[ph].id === 'probe') newShot(); }
  function newShot() { bit = Math.random() < 0.5 ? 0 : 1; const c = IQC[bit]; iqShot = [0, 1].map(() => [c[0] + gauss() * 0.16, c[1] + gauss() * 0.16]); }
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  // keyboard: Space plays / pauses, arrows step through the moments
  on(document, 'keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    if (e.code === 'Space') { e.preventDefault(); playing = !playing; }
    else if (e.key === 'ArrowRight') { e.preventDefault(); jump(ph + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); jump(ph - 1); }
    else if (e.key === 'Escape') setMenu(false);
  });

  // ---------- signal panel: scope + IQ ----------
  const scopeC = $('scope'), iqC = $('iq');
  const IQC = [[-0.55, 0.15], [0.45, -0.35]];
  const cloud = [0, 1].map((b) => Array.from({ length: 140 }, () => [IQC[b][0] + gauss() * 0.16, IQC[b][1] + gauss() * 0.16]));
  newShot();
  function fit(c) { const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio, 2); const W = Math.round(r.width * d), H = Math.round(r.height * d); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); return [x, r.width, r.height]; }
  function drawScope(kind, p) {
    const [x, W, H] = fit(scopeC); x.clearRect(0, 0, W, H);
    x.strokeStyle = '#1F2635'; x.lineWidth = 1; for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(0, H * i / 4); x.lineTo(W, H * i / 4); x.stroke(); }
    x.font = '11px IBM Plex Mono, monospace'; x.fillStyle = '#A3ABBE';
    const mid = H / 2 - 8, plot = (fn, color, lw = 1.6) => { x.strokeStyle = color; x.lineWidth = lw; x.beginPath(); for (let i = 0; i <= W; i++) { const f = i / W, y = mid - fn(f) * (H * 0.34); i ? x.lineTo(i, y) : x.moveTo(i, y); } x.stroke(); };
    let axis = '';
    if (kind === 'h') { plot((f) => Math.exp(-Math.pow((f - 0.5) / 0.16, 2)) * Math.sin(2 * Math.PI * 22 * f), '#FFB347'); axis = '0 → 30 ns · Gaussian π/2 pulse · 5 GHz carrier drawn slower'; }
    if (kind === 'cr') { plot((f) => Math.min(1, f / 0.12, (1 - f) / 0.12) * 0.8 * Math.sin(2 * Math.PI * 30 * f), '#FFB347'); axis = '0 → 250 ns · flat-top pulse at q1’s frequency'; }
    if (kind === 'ro') { plot((f) => Math.min(1, f / 0.1) * 0.5 * Math.sin(2 * Math.PI * 26 * f), '#6FD3FF'); axis = 'readout tone in · ≈ 7 GHz, a few photons'; }
    if (kind === 'ro2') { plot((f) => Math.min(1, f / 0.1) * 0.5 * Math.sin(2 * Math.PI * 26 * f + 0.0), '#7FB3FF'); plot((f) => Math.min(1, f / 0.1) * 0.5 * Math.sin(2 * Math.PI * 26 * f + 1.4), '#FF9F6B');
      x.fillStyle = '#7FB3FF'; x.fillText('if |0⟩', W - 110, 14); x.fillStyle = '#FF9F6B'; x.fillText('if |1⟩', W - 56, 14); axis = 'tone out · its phase depends on the qubit'; }
    if (kind === 'amp') { const g = p < 0.25 ? 0.12 : p < 0.6 ? 0.45 : 1; plot((f) => g * Math.sin(2 * Math.PI * 26 * f + (bit ? 1.4 : 0)), bit ? '#FF9F6B' : '#7FB3FF'); axis = p < 0.25 ? 'before amplifiers · tiny' : p < 0.6 ? 'after TWPA · ×100 in power' : 'after HEMT · ×10 000 more'; }
    if (kind === 'iq') { plot((f) => 0.7 * Math.sin(2 * Math.PI * 26 * f + (bit ? 1.4 : 0)), bit ? '#FF9F6B' : '#7FB3FF', 1.2); axis = 'digitized, then reduced to one (I, Q) point'; }
    if (kind !== 'amp' && kind !== 'iq') { x.strokeStyle = 'rgba(231,234,242,.5)'; x.beginPath(); x.moveTo(p * W, 0); x.lineTo(p * W, H - 18); x.stroke(); }
    x.fillStyle = '#A3ABBE'; x.fillText(axis, 8, H - 6);
  }
  function drawIQ(p, showShot) {
    const [x, W, H] = fit(iqC); x.clearRect(0, 0, W, H); const half = W / 2;
    ['q0', 'q1'].forEach((q, k) => { const ox = k * half, cx = ox + half / 2, cy = H / 2, s = Math.min(half, H) * 0.4;
      x.strokeStyle = '#1F2635'; x.beginPath(); x.moveTo(ox + 10, cy); x.lineTo(ox + half - 10, cy); x.moveTo(cx, 10); x.lineTo(cx, H - 10); x.stroke();
      x.strokeStyle = 'rgba(231,234,242,.35)'; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(cx - s * 0.5, cy - s * 1.1); x.lineTo(cx + s * 0.4, cy + s * 1.1); x.stroke(); x.setLineDash([]);
      cloud.forEach((pts, b) => { x.fillStyle = b ? 'rgba(255,159,107,.35)' : 'rgba(127,179,255,.35)'; pts.forEach(([i, qq]) => { x.beginPath(); x.arc(cx + i * s, cy - qq * s, 1.6, 0, 7); x.fill(); }); });
      x.font = '11px IBM Plex Mono, monospace'; x.fillStyle = '#7FB3FF'; x.fillText('0', cx + IQC[0][0] * s - 22, cy - IQC[0][1] * s - 14); x.fillStyle = '#FF9F6B'; x.fillText('1', cx + IQC[1][0] * s + 18, cy - IQC[1][1] * s + 20);
      x.fillStyle = '#A3ABBE'; x.fillText(q + ' · I →', ox + 10, H - 8);
      if (showShot) { const [i, qq] = iqShot[k]; const e = Math.min(1, p * 1.6); const px = cx + i * s * e, py = cy - qq * s * e;
        x.fillStyle = bit ? '#FF9F6B' : '#7FB3FF'; x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.beginPath(); x.arc(px, py, 5, 0, 7); x.fill(); x.stroke(); }
    });
  }

  // ---------- render loop ----------
  const clock = new THREE.Clock();
  const camGoal = new THREE.Vector3(), tgtGoal = new THREE.Vector3();
  const ease = (a, b, t) => a + (b - a) * t, sm = THREE.MathUtils.smoothstep;
  function tick() {
    if (stopped) return;
    const dt = Math.min(clock.getDelta(), 0.05), T = clock.elapsedTime;
    const lead = leadOf(ph);
    if (playing) { tp += dt; if (tp > lead + PH[ph].dur + HOLD) jump(ph + 1); }
    const P = PH[ph], p = Math.min(Math.max(tp - lead, 0) / P.dur, 1), holding = tp > lead + P.dur;
    $('capTag').textContent = P.k;
    $('pausedPill').hidden = playing || exploring;
    if (exploring && !dragging && performance.now() - lastTouch > 5000) setFollow(true);
    const left = Math.ceil(5 - (performance.now() - lastTouch) / 1000);
    $('explore').textContent = exploring ? (dragging ? 'Exploring' : 'Exploring · back to the story in ' + Math.max(left, 0) + ' s') : '';
    $('explorePill').hidden = !exploring;

    // qubit states for this moment (Bloch arrows and how strongly each junction is excited)
    const PID = P.id, after = (id) => ph > IX[id];
    const b0 = new THREE.Vector3(0, 1, 0), b1 = new THREE.Vector3(0, 1, 0); let ex0 = 0, ex1 = 0;
    const v = new THREE.Vector3(0, bit ? -1 : 1, 0);
    if (PID === 'hgate') { const a = sm(p, 0.25, 0.85) * Math.PI / 2; b0.set(Math.sin(a), Math.cos(a), 0); ex0 = 0.5 * sm(p, 0.25, 0.85); }
    else if (after('hgate')) { b0.set(1, 0, 0); ex0 = 0.5; }
    if (PID === 'hjunc') ex0 = 0.5 * sm(p, 0.05, 0.7);
    if (PID === 'cnot') { const e = sm(p, 0.35, 0.9); b0.multiplyScalar(1 - e); b1.multiplyScalar(1 - e); ex1 = 0.5 * e; }
    else if (after('cnot')) { b0.set(0, 0, 0); b1.set(0, 0, 0); ex1 = 0.5; }
    if (PID === 'cjunc') ex1 = 0.5 * sm(p, 0.05, 0.7);
    if (PID === 'ring') { const c = sm(p, 0.35, 0.6); b0.set(0, 0, 0).lerp(v, c); b1.set(0, 0, 0).lerp(v, c); ex0 = ex1 = 0.5 + (bit - 0.5) * c; }
    else if (after('ring')) { b0.copy(v); b1.copy(v); ex0 = ex1 = bit; }
    if (PID === 'rjunc') ex0 = 0.5 + (bit - 0.5) * sm(p, 0.1, 0.7);
    const C = LV.chip; C.qubits[0].bloch.set(b0); C.qubits[1].bloch.set(b1); C.qubits[2].bloch.set(new THREE.Vector3(0, 1, 0));
    LV.qubit.bloch.set(b0);
    C.qubits.forEach((q, i) => { q.mat.emissiveIntensity = i === 0 && PID === 'hgate' ? 0.45 * Math.sin(p * Math.PI) : i < 2 && PID === 'cnot' ? 0.3 * Math.sin(p * Math.PI) : 0; });
    LV.qubit.mat.emissiveIntensity = PID === 'hgate' ? 1.2 * Math.sin(p * Math.PI) : 0;

    C.rings.forEach((x) => { x.r.visible = PID === 'cnot'; x.l.visible = PID === 'cnot' && current === 'chip'; }); C.ringMat.opacity = 0.5 + 0.4 * Math.sin(T * 4);
    // packets
    Object.values(PK).forEach((k) => { k.obj.visible = false; });
    const F = LV.fridge; F.twpa.material.emissiveIntensity = 0; F.hemt.material.emissiveIntensity = 0; F.rack.scale.setScalar(1);
    C.cMat.emissiveIntensity = 0; C.qubits.forEach((q) => { q.resMat.emissiveIntensity = 0; });
    const ph0 = T * 9;
    if (PID === 'gen') PK.drive.place(F.inPath, 0.02 + 0.06 * p, { span: 1.4, amp: 0.22, cycles: 9, axis: SIDE, phase: ph0, scale: sm(p, 0, 0.6) });
    if (PID === 'down') PK.drive.place(F.inPath, 0.08 + 0.92 * p, { span: 1.4, amp: 0.22, cycles: 9, axis: SIDE, phase: ph0 });
    if (PID === 'chip') PK.drive.place(C.qubits[0].drive, p * 0.92, { span: 1.6, amp: 0.22, cycles: 9, phase: ph0 });
    if (PID === 'hgate') PK.drive.place(C.qubits[0].drive, 0.92 + 0.08 * p, { span: 1.6, amp: 0.22, cycles: 9, phase: ph0, scale: 1 - sm(p, 0.2, 0.8) });
    if (PID === 'cnot') { if (p < 0.35) PK.cr.place(C.qubits[0].drive, p / 0.35, { span: 2.4, amp: 0.18, cycles: 14, phase: ph0 });
      else { PK.cr.place(C.c01, 0.5 + 0.45 * Math.sin(T * 5), { span: 1.0, amp: 0.14, cycles: 6, phase: ph0, halo: 0.9 }); C.cMat.emissiveIntensity = 1.0; } }
    if (PID === 'probe') PK.read.place(C.feed, p * 0.5, { span: 2.2, amp: 0.12, cycles: 12, phase: ph0 });
    if (PID === 'ring') { PK.read.place(C.feed, 0.5 + 0.5 * p, { span: 2.2, amp: 0.12, cycles: 12, phase: ph0 + (bit ? 1.4 : 0) * sm(p, 0.2, 0.5) });
      C.qubits.forEach((q, i) => { q.resMat.emissiveIntensity = (i < 2 ? 1.2 : 0.6) * Math.sin(Math.min(p * 2, 1) * Math.PI); }); }
    if (PID === 'amp') { const gain = p < 0.22 ? 0.25 : p < 0.62 ? 0.9 : 1.8; PK.read.place(F.outPath, p, { span: 1.4, amp: 0.18, cycles: 9, axis: SIDE, phase: ph0, scale: gain });
      F.twpa.material.emissiveIntensity = p > 0.15 && p < 0.32 ? 1.2 : 0; F.hemt.material.emissiveIntensity = p > 0.55 && p < 0.72 ? 1.2 : 0; }
    if (PID === 'digit') { PK.read.place(F.outPath, 0.97 + 0.03 * p, { span: 1.4, amp: 0.18, cycles: 9, axis: SIDE, phase: ph0, scale: 1.8 * (1 - p) }); F.rack.scale.setScalar(1 + 0.04 * Math.sin(p * Math.PI)); }

    if (current !== P.lvl) Object.values(PK).forEach((k) => { k.obj.visible = false; });

    // junction animation (always running)
    const J = LV.junction, exJ = (PID === 'cjunc') ? ex1 : ex0;   // which qubit's junction we are looking inside
    const swing = 0.05 + 0.3 * exJ;                                        // how far pairs slosh through the barrier
    J.pairs.forEach((c) => { const t = c.base + swing * Math.sin(T * 2.4 + c.ph); const pos = J.path.at(t);
      c.p.position.set(pos.x, pos.y, c.z * (Math.abs(pos.x) < 1 ? 0.6 : 1)); c.spin += dt * 4; c.p.rotation.y = c.spin; });
    J.barrier.material.emissiveIntensity = 0.4 + 1.6 * exJ * (0.5 + 0.5 * Math.sin(T * 4.8));
    J.meter.element.textContent = (PID === 'cjunc' ? 'q1' : 'q0') + ' · share in |1⟩: ' + Math.round(exJ * 100) + '%';

    // camera follows the signal
    if (!exploring) {
      showLevel(P.lvl);
      const active = [PK.drive, PK.read, PK.cr].find((k) => k.obj.visible);
      const focus = active ? active.halo.position : Q0;
      if (PID === 'hgate') { tgtGoal.copy(Q0); camGoal.copy(Q0).add(new THREE.Vector3(1.2, 2.6, 4.2)); }
      else if (PID === 'cnot') { tgtGoal.set(-1.6, 0.7, 1.0); camGoal.set(-1.6, 4.4, 6.0); }
      else if (PID === 'ring') { tgtGoal.set(0, 0.3, -2.4); camGoal.set(0.5, 7.5, 5.0); }
      else if (PID === 'digit') { tgtGoal.set(0, 7.3, 0); camGoal.set(3.4, 8.6, 5.2); }
      else if (P.lvl === 'junction') { tgtGoal.set(0, 0.35, 0); camGoal.set(2.6, 2.2, 4.0); }
      else if (P.lvl === 'fridge') { tgtGoal.copy(focus); camGoal.copy(focus).add(new THREE.Vector3(3.6, 1.0, 4.6)); }
      else { tgtGoal.copy(focus); camGoal.copy(focus).add(new THREE.Vector3(0.6, 3.6, 4.6)); }
      const k = 1 - Math.pow(0.02, dt);
      if (camera.userData.lvl !== P.lvl) { camera.position.copy(camGoal); controls.target.copy(tgtGoal); camera.userData.lvl = P.lvl; }
      else { camera.position.lerp(camGoal, k); controls.target.lerp(tgtGoal, k); }
    } else camera.userData.lvl = null;

    updateCallout(P, p, holding);
    controls.update(); composer.render(); labels.render(scene, camera); declutter();
    raf = requestAnimationFrame(tick);
  }
  function declutter() {
    const placed = [root.querySelector('.lvlmenu').getBoundingClientRect(), $('capTag').getBoundingClientRect()];
    if (exploring) placed.push($('explorePill').getBoundingClientRect());
    if (!calloutEl.hidden) placed.push(calloutEl.getBoundingClientRect());
    const box = vp.getBoundingClientRect();
    const els = []; if (current) LV[current].group.traverse((o) => { if (o.isCSS2DObject && o.visible) els.push(o.element); });
    const rank = (el) => el.classList.contains('q') || el.classList.contains('go') ? 0 : el.textContent.length <= 3 ? 2 : 1;
    els.sort((a, b) => rank(a) - rank(b));
    for (const el of els) { const r = el.getBoundingClientRect(); if (!r.width) continue;
      const out = r.left < box.left + 4 || r.right > box.right - 4 || r.top < box.top + 4 || r.bottom > box.bottom - 4;
      const hit = out || placed.some((q) => r.left < q.right + 4 && r.right > q.left - 4 && r.top < q.bottom + 3 && r.bottom > q.top - 3);
      el.style.opacity = hit ? '0' : '1'; if (!hit) placed.push(r); }
  }
  function resize() { const w = vp.clientWidth, h = vp.clientHeight; renderer.setSize(w, h); labels.setSize(w, h); composer.setSize(w, h); bloom.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); lineMats.forEach((m) => m.resolution.set(w, h)); }
  const ro = new ResizeObserver(resize); ro.observe(vp); resize();
  camera.position.set(6, 9, 8); controls.target.set(0, 7, 0);
  showLevel('fridge');
  tick();

  return () => {
    stopped = true; cancelAnimationFrame(raf); ro.disconnect(); offs.forEach((f) => f());
    renderer.dispose(); composer.dispose?.();
    renderer.domElement.remove(); labels.domElement.remove();
  };
}
