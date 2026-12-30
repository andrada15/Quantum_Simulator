// @ts-nocheck
// 3D views of the transmon, trapped-ion, neutral-atom, spin-qubit and photonic architectures.
// The story follows the circuit drawn on the Circuit page: every gate becomes a few steps inside the hardware, then the readout.
// Geometry and numbers follow: Course 12 (ion traps, ⁴⁰Ca⁺ levels), Wang et al. arXiv:2608.05010 (neutral atoms),
// Harvey arXiv:2204.04261 (spin qubits), Anyon Computing "How photonic quantum computers work" and Aliro "Beam Splitters for Quantum Applications" (photonics).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import markup from './arch3d.html?raw';

import { MAX_GATES, MAX_QUBITS } from '../lib/view3d';
/** App architecture id → id used here. */
const INTERNAL = { transmon: 'transmon', ion: 'ion', atom: 'atom', spin: 'spin', photonic: 'phot' };

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const env = (t) => sm(t * 4) * sm((1 - t) * 4);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ================= circuit → 3D gates =================
const s2 = Math.SQRT1_2;
const M1 = { H: [[s2, 0], [s2, 0], [s2, 0], [-s2, 0]], X: [[0, 0], [1, 0], [1, 0], [0, 0]], Y: [[0, 0], [0, -1], [0, 1], [0, 0]], Z: [[1, 0], [0, 0], [0, 0], [-1, 0]], S: [[1, 0], [0, 0], [0, 0], [0, 1]], T: [[1, 0], [0, 0], [0, 0], [s2, s2]] };
const fromMatrix = (m) => [[m.re[0][0], m.im[0][0]], [m.re[0][1], m.im[0][1]], [m.re[1][0], m.im[1][0]], [m.re[1][1], m.im[1][1]]];
const CONTROLLED = { CNOT: 'X', CH: 'H', CY: 'Y', CZ: 'Z', CS: 'S', CT: 'T' };

/** Reads the circuit JSON (same format as toJSON / export_circuit) into gates the 3D view can show, or says why it can't. */
export function circuitFor3D(json) {
  const nq = Number(json?.n_qubits) || 1, init = (json?.initial_state ?? []).map(Number), gates = [], cant = new Set();
  for (const op of json?.gates ?? []) {
    const t = op.target;
    if (M1[op.gate]) gates.push({ g: op.gate, q: [t], m: M1[op.gate] });
    else if (CONTROLLED[op.gate]) gates.push({ g: op.gate, q: [t, t + 1], m: M1[CONTROLLED[op.gate]], ctl: true });
    else if (op.gate === 'CNOT10') gates.push({ g: 'CNOT', q: [t + 1, t], m: M1.X, ctl: true });
    else if (op.gate === 'SWAP') gates.push({ g: 'SWAP', q: [t, t + 1] });
    else if (op.gate === 'CUSTOM' && (op.n_qubits ?? 1) === 1 && op.matrix) gates.push({ g: 'U', q: [t], m: fromMatrix(op.matrix) });
    else if (op.gate === 'READOUT') cant.add('a readout in the middle of the circuit');
    else if (op.gate === 'ERROR') cant.add('an error placed on a qubit');
    else if (op.gate === 'CU' && op.matrix) gates.push({ g: 'C-U', q: [op.control, op.target], m: fromMatrix(op.matrix), ctl: true });
    else cant.add(op.gate === 'TOFFOLI' ? 'Toffoli' : op.gate === 'CUSTOM' ? 'a custom gate on several qubits' : op.gate);
  }
  let block = null;
  if (nq > MAX_QUBITS) block = ['Too complex for the 3D view', `Your circuit uses ${nq} qubits; the 3D view shows at most ${MAX_QUBITS}. Make it smaller to see it in 3D.`];
  else if ((json?.gates ?? []).length > MAX_GATES) block = ['Too complex for the 3D view', `Your circuit has ${(json.gates).length} gates; the 3D view shows at most ${MAX_GATES}. Make it smaller to see it in 3D.`];
  else if (cant.size) block = ['Can’t show this circuit in 3D yet', `It uses ${[...cant].join(', ')}, which the 3D view can’t show yet. Supported: H, X, S, CNOT, CNOT10, CH, CY, CZ, CS, CT, SWAP, 1-qubit custom gates and C-U.`];
  return { nq, init: Array.from({ length: nq }, (_, i) => (init[i] ? 1 : 0)), gates, block };
}

// ================= state-vector simulation =================
const mk = (nq, init) => { const N = 1 << nq, re = new Float64Array(N), im = new Float64Array(N); re[init.reduce((a, b) => a * 2 + b, 0)] = 1; return { nq, N, re, im }; };
const cp = (s) => ({ nq: s.nq, N: s.N, re: s.re.slice(), im: s.im.slice() });
const bitOf = (s, q) => 1 << (s.nq - 1 - q);
function apply1(s, m, q, ctrl = -1) {
  const b = bitOf(s, q), c = ctrl >= 0 ? bitOf(s, ctrl) : 0, { re, im } = s;
  for (let i = 0; i < s.N; i++) if (!(i & b) && (!c || (i & c))) { const j = i | b, ar = re[i], ai = im[i], br = re[j], bi = im[j];
    re[i] = m[0][0] * ar - m[0][1] * ai + m[1][0] * br - m[1][1] * bi; im[i] = m[0][0] * ai + m[0][1] * ar + m[1][0] * bi + m[1][1] * br;
    re[j] = m[2][0] * ar - m[2][1] * ai + m[3][0] * br - m[3][1] * bi; im[j] = m[2][0] * ai + m[2][1] * ar + m[3][0] * bi + m[3][1] * br; }
}
function applyGate(s, G) {
  if (G.g === 'SWAP') { const A = bitOf(s, G.q[0]), B = bitOf(s, G.q[1]), { re, im } = s;
    for (let i = 0; i < s.N; i++) if ((i & A) && !(i & B)) { const j = (i & ~A) | B; let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  else if (G.ctl) apply1(s, G.m, G.q[1], G.q[0]);
  else apply1(s, G.m, G.q[0]);
}
function bloch(s, q) {
  const b = bitOf(s, q); let x = 0, y = 0, z = 0;
  for (let i = 0; i < s.N; i++) if (!(i & b)) { const j = i | b, ar = s.re[i], ai = s.im[i], br = s.re[j], bi = s.im[j];
    z += ar * ar + ai * ai - br * br - bi * bi; x += 2 * (ar * br + ai * bi); y += -2 * (ai * br - ar * bi); }
  return [x, y, z];
}
function sample(s) { let r = Math.random(); for (let i = 0; i < s.N; i++) { r -= s.re[i] ** 2 + s.im[i] ** 2; if (r <= 0) return i; } return s.N - 1; }

// ================= the view =================
export function mountArch(root: HTMLElement, appArch: string, json: object | null): () => void {
  root.innerHTML = markup;
  const $ = (id) => root.querySelector('#' + id);
  const offs = [];
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  let raf = 0;
  const archId = INTERNAL[appArch];
  const circ = circuitFor3D(json ?? { n_qubits: 2, initial_state: [0, 0], gates: [{ gate: 'H', target: 0 }, { gate: 'CNOT', target: 0 }] });

  const stage = $('stage');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { $('nogl').style.display = 'flex'; return () => {}; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  stage.appendChild(renderer.domElement);
  const labels = new CSS2DRenderer(); labels.domElement.className = 'labels'; stage.appendChild(labels.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070c);
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;  // metals need something to reflect
  scene.add(new THREE.HemisphereLight(0x9fb4d8, 0x0a0c12, 2.8));
  const key = new THREE.DirectionalLight(0xffffff, 4.7); key.position.set(6, 12, 8); scene.add(key);
  const rim = new THREE.DirectionalLight(0x7fb3ff, 2.2); rim.position.set(-8, 4, -6); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 200);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = 0.08;
  const UP = V(0, 1, 0);

  const M = {
    steel: new THREE.MeshStandardMaterial({ color: 0xb4bac4, metalness: 0.9, roughness: 0.38 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd9a84a, metalness: 1, roughness: 0.3 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xc27a45, metalness: 1, roughness: 0.35 }),
    rack: new THREE.MeshStandardMaterial({ color: 0x2a2f3a, metalness: 0.6, roughness: 0.5 }),
    chip: new THREE.MeshStandardMaterial({ color: 0x0c1118, metalness: 0.2, roughness: 0.7 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9cc0e2, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false }),
    win: new THREE.MeshStandardMaterial({ color: 0x6fa8d8, metalness: 0.2, roughness: 0.1, transparent: true, opacity: 0.55 }),
  };
  const basic = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o });
  function box(w, h, d, mat, x, y, z, p) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); p.add(m); return m; }
  function cyl(r, h, mat, x, y, z, p, seg = 32) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(x, y, z); p.add(m); return m; }
  function sph(r, mat, x, y, z, p) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat); m.position.set(x, y, z); p.add(m); return m; }
  const GLOW = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  function glow(color, size, p, pos) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); if (pos) s.position.copy(pos); p.add(s); return s; }
  function label(text, pos, p, cls = '') { const d = document.createElement('div'); d.className = 'lbl ' + cls; d.textContent = text; const o = new CSS2DObject(d); o.position.copy(pos); p.add(o); return o; }
  function beam(a, b, color, r, p) {
    const dir = b.clone().sub(a), len = dir.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(a).addScaledVector(dir, 0.5); m.quaternion.setFromUnitVectors(UP, dir.normalize()); p.add(m); m.visible = false;
    m.set = (o) => { m.visible = o > 0.01; m.material.opacity = o; }; return m;
  }
  function tube(pts, r, mat, p) { const c = new THREE.CatmullRomCurve3(pts.map((a) => V(...a))); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 96, r, 10, false), mat); m.userData.curve = c; p.add(m); return m; }
  function levelBar(x0, x1, y, name, color, p, z = 0) { box(x1 - x0, 0.05, 0.4, basic(color), (x0 + x1) / 2, y, z, p); label(name, V(x1 + 0.25, y + 0.05, z), p); }
  function blochSphere(p, pos, r) {
    const g = new THREE.Group(); g.position.copy(pos); p.add(g);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial({ color: 0x7fb3ff, wireframe: true, transparent: true, opacity: 0.13 })));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.007, 6, 64), basic(0x7fb3ff, 0.5)); ring.rotation.x = Math.PI / 2; g.add(ring);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 2 * r, 6), basic(0x5a6788)));
    const arrow = new THREE.ArrowHelper(V(0, 1, 0), V(0, 0, 0), r, 0xffb347, r * 0.28, r * 0.16); g.add(arrow);
    label('|0⟩', V(0, r + 0.1, 0), g, 'k'); label('|1⟩', V(0, -r - 0.02, 0), g, 'k');
    return { g, set(v) { const t = V(v[0], v[2], -v[1]), L = t.length(); arrow.visible = L > 0.05; if (arrow.visible) { arrow.setDirection(t.normalize()); arrow.setLength(r * L, r * 0.28 * Math.max(L, 0.4), r * 0.16 * Math.max(L, 0.4)); } } };
  }
  function flyers(n, color, size, p) { const a = []; for (let i = 0; i < n; i++) { const s = glow(color, size, p); s.visible = false; a.push(s); } return a; }
  function fly(arr, from, to, t, show = true) { arr.forEach((s, i) => { const u = (t * 2.2 + i / arr.length) % 1; s.visible = show && t > 0.05 && t < 0.95; s.position.copy(from).lerp(to, u); s.material.opacity = Math.sin(Math.PI * u); }); }
  const T0 = performance.now();
  const now = () => (performance.now() - T0) / 1000;

  // ================= architectures =================
  const SHORT = { H: 'now half 0, half 1', X: '0 becomes 1', Y: '0 becomes 1, with a phase', Z: 'only its phase turns', S: 'only its phase turns', T: 'only its phase turns', U: 'it turns by your own matrix' };
  const isPhase = (g) => g === 'Z' || g === 'S' || g === 'T';
  const ARCH = {};

  ARCH.transmon = {
    name: 'Transmon',
    levels: { system: ['Dilution refrigerator + amplifiers', '≈ 30 cm'], device: ['Superconducting chip', '≈ 5 mm'], inside: ['Josephson junction · energy levels', '≈ 300 nm'] },
    build(n) {
      const sys = new THREE.Group(), dev = new THREE.Group(), ins = new THREE.Group(), o = {};
      [[6.4, 2.3, '300 K · room temperature', M.steel], [5.2, 2.1, '50 K', M.gold], [4.0, 1.9, '4 K', M.gold], [2.9, 1.7, '0.8 K', M.gold], [1.9, 1.5, '0.1 K', M.gold], [0.9, 1.35, '≈ 10 mK', M.gold]].forEach(([y, r, nm, mat]) => { cyl(r, 0.12, mat, 0, y, 0, sys, 64); label(nm, V(r + 0.2, y, 0), sys); });
      cyl(0.04, 6.2, M.copper, 0.9, 3.5, 0.5, sys, 8); cyl(0.04, 6.2, M.copper, -0.9, 3.5, 0.5, sys, 8);
      [5.2, 4.0, 1.9, 0.9].forEach((y) => cyl(0.09, 0.22, M.steel, 0.9, y + 0.2, 0.5, sys, 12));
      label('Filters', V(1.05, 4.5, 0.5), sys);
      const ampMat = () => new THREE.MeshStandardMaterial({ color: 0x3f6f8a, metalness: 0.5, roughness: 0.4, emissive: 0x6fd3ff, emissiveIntensity: 0 });
      o.amps = [ampMat(), ampMat()];
      box(0.4, 0.28, 0.3, o.amps[0], -0.9, 1.25, 0.5, sys); box(0.44, 0.3, 0.32, o.amps[1], -0.9, 4.36, 0.5, sys);
      label('First amplifier · 10 mK', V(-2.4, 1.3, 0.5), sys, 'q'); label('Second amplifier · 4 K', V(-2.4, 4.45, 0.5), sys, 'q');
      box(2.4, 0.7, 1.1, M.rack, 0, 7.3, 0, sys); label('Signal generator + digitizer', V(0, 7.85, 0), sys, 'q');
      cyl(0.12, 1.0, M.copper, 0, 0.35, 0, sys, 24); box(0.9, 0.4, 0.9, M.copper, 0, -0.3, 0, sys); label('Copper box with the chip', V(0.7, -0.4, 0), sys);
      o.sIn = flyers(3, 0xffb347, 0.45, sys); o.sOut = flyers(3, 0x6fd3ff, 0.45, sys);

      const D = 2.0, xs = (i) => (i - (n - 1) / 2) * D, W = n * D + 1.6, T = 0.02, Z = 0.35, L = 0.62;
      const film = new THREE.MeshStandardMaterial({ color: 0x465064, metalness: 0.55, roughness: 0.55 }), bare = new THREE.MeshStandardMaterial({ color: 0x101a28, metalness: 0.1, roughness: 0.6 });
      const metal = (c) => new THREE.MeshStandardMaterial({ color: 0xd5dae3, metalness: 0.8, roughness: 0.3, emissive: c, emissiveIntensity: 0 });
      box(W + 1.2, 0.3, 6.6, M.copper, 0, -0.42, 0, dev); box(W, 0.24, 5.4, bare, 0, -0.13, 0, dev); box(W, 0.02, 5.4, film, 0, 0, 0, dev);
      const strip = (x0, z0, x1, z1, w, mat) => { const len = Math.hypot(x1 - x0, z1 - z0), a = -Math.atan2(z1 - z0, x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        box(len + w * 2.2, 0.012, w * 2.2, bare, cx, T, cz, dev).rotation.y = a; box(len + w, 0.02, w, mat, cx, T + 0.012, cz, dev).rotation.y = a; };
      const cross = (x, len, w, mat, y, h) => { box(2 * len, h, w, mat, x, y, Z, dev); box(w, h, 2 * len, mat, x, y, Z, dev); };
      o.feed = metal(0x6fd3ff); strip(-W / 2 + 0.2, -2.2, W / 2 - 0.2, -2.2, 0.1, o.feed);
      o.q = []; o.bl = []; o.cp = [];
      for (let i = 0; i < n; i++) {
        const x = xs(i), qm = metal(0xffb347), rm = metal(0x6fd3ff), dm = metal(0xffb347);
        box(2 * L + 0.24, 0.012, 0.44, bare, x, T, Z, dev); box(0.44, 0.012, 2 * L + 0.24, bare, x, T, Z, dev); cross(x, L, 0.2, qm, T + 0.016, 0.03);
        const j = box(0.12, 0.05, 0.1, new THREE.MeshStandardMaterial({ color: 0x58c4ff, emissive: 0x58c4ff, emissiveIntensity: 0.6 }), x, T + 0.03, Z + L + 0.06, dev);
        const path = [[x, Z - L - 0.14], [x, -0.75]]; let side = 1;
        for (let k = 0; k < 4; k++) { const z = -0.75 - k * 0.26; path.push([x + 0.42 * side, z], [x + 0.42 * side, z - 0.26]); side = -side; }
        path.push([x, -1.79], [x, -2.05]);
        for (let k = 1; k < path.length; k++) strip(...path[k - 1], ...path[k], 0.045, rm);
        strip(x + 0.62, 2.6, x + 0.62, 1.35, 0.06, dm); strip(x + 0.62, 1.35, x + 0.24, 1.05, 0.06, dm);
        const wave = glow(0xffb347, 0.5, dev); wave.visible = false;
        o.q.push({ qm, rm, dm, j, x, wave }); o.bl.push(blochSphere(dev, V(x, 1.55, -1.7), 0.5)); label('q' + i, V(x - 0.5, 0.2, Z + 0.55), dev, 'q');
        if (i < n - 1) { const cm = metal(0xffb347); strip(x + L + 0.14, Z, x + D - L - 0.14, Z, 0.07, cm); o.cp.push(cm); }
      }
      o.tone = flyers(4, 0x6fd3ff, 0.4, dev);
      label('Readout line', V(-W / 2 + 0.6, 0.2, -2.5), dev); label('Resonator', V(xs(0) - 0.95, 0.15, -1.3), dev); label('Control line', V(xs(n - 1) + 0.75, 0.15, 2.5), dev);
      label('Josephson junction', V(xs(0) - 0.6, 0.1, Z + 1.25), dev); if (n > 1) label('Coupler', V(xs(0) + D / 2, 0.15, Z + 0.35), dev);

      const lay = (c, a) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.6, roughness: 0.3, transparent: true, opacity: a, depthWrite: false });
      box(5.0, 0.3, 2.4, bare, -2.7, -0.3, 0, ins);
      box(2.7, 0.4, 1.2, lay(0xd3d7de, 0.4), -3.75, 0.08, 0, ins); box(2.7, 0.4, 1.2, lay(0xdfe3ea, 0.4), -1.65, 0.62, 0, ins);
      box(0.62, 0.13, 1.2, new THREE.MeshStandardMaterial({ color: 0x58c4ff, emissive: 0x2a8fc0, emissiveIntensity: 0.7, transparent: true, opacity: 0.7 }), -2.7, 0.35, 0, ins);
      label('Aluminium', V(-4.7, 0.6, 0.6), ins); label('Aluminium', V(-1.2, 1.1, 0.6), ins); label('Oxide barrier · 1–2 nm', V(-2.7, -0.55, 1.3), ins, 'q'); label('Cooper pairs tunnel through', V(-2.7, 1.55, 0), ins);
      o.pairs = [];
      for (let i = 0; i < 16; i++) { const g = new THREE.Group(); sph(0.05, basic(0x5ee6ff), 0.07, 0, 0, g); sph(0.05, basic(0x5ee6ff), -0.07, 0, 0, g); glow(0x5ee6ff, 0.32, g); ins.add(g); o.pairs.push({ g, base: i / 15 - 0.5, z: ((i * 7) % 5 - 2) * 0.2, phase: (i * 1.7) % 1 }); }
      tube(Array.from({ length: 25 }, (_, k) => { const u = (k / 24 - 0.5) * 2; return [2.6 + u * 1.7, 1.55 * (1 - Math.cos(u * Math.PI)) - 0.5, 0]; }), 0.03, basic(0x5a6788), ins);
      const level = (y, half, name, color) => { box(2 * half, 0.05, 0.3, basic(color), 2.6, y, 0, ins); label(name, V(2.6 + half + 1.25, y + 0.05, 0), ins); };
      level(0.05, 0.62, '|0⟩', 0x7fb3ff); level(1.0, 0.9, '|1⟩ · ≈ 5 GHz above', 0xffb347); level(1.8, 1.12, '|2⟩ · not used, a smaller step', 0x5a6788);
      o.p0 = glow(0xffd9a0, 0.6, ins, V(2.6, 0.15, 0)); o.p1 = glow(0xffd9a0, 0.6, ins, V(2.6, 1.1, 0));
      o.iMw = beam(V(2.6, 0.08, 0.1), V(2.6, 0.97, 0.1), 0xffb347, 0.05, ins);

      const dark = (m) => { m.emissiveIntensity = 0; };
      o.reset = () => { o.q.forEach((q) => { [q.qm, q.rm, q.dm].forEach(dark); q.wave.visible = false; }); o.cp.forEach(dark); o.amps.forEach(dark); dark(o.feed); o.iMw.set(0); [...o.sIn, ...o.sOut, ...o.tone].forEach((s) => { s.visible = false; }); };
      o.setInside = (p1) => { o.p0.material.opacity = 1 - p1; o.p1.material.opacity = p1;
        o.pairs.forEach((p) => { const x = p.base * 3.4 + Math.sin(now() * 3 + p.phase) * (0.18 + 0.55 * p1), u = sm((x + 0.22) / 0.44); p.g.position.set(-2.7 + x, 0.08 + 0.54 * u, p.z); }); };
      const pulse = (q, t) => { const u = clamp(t * 1.8); q.dm.emissiveIntensity = 0.7 * env(t); q.wave.visible = u < 1; q.wave.position.set(q.x + 0.62 - 0.38 * sm((u - 0.7) / 0.3), 0.12, 2.6 - 1.55 * u); };
      o.fx = {
        drive: (t) => fly(o.sIn, V(0.9, 6.9, 0.5), V(0, -0.2, 0), t),
        one: (t, s) => { if (isPhase(s.g)) return; const q = o.q[s.q]; pulse(q, t); q.qm.emissiveIntensity = 0.8 * sm(t * 3 - 0.8) * env(t); },
        in1: (t, s) => o.iMw.set(isPhase(s.g) ? 0 : 0.8 * env(t)),
        two: (t, s) => { const lo = Math.min(s.a, s.b), hi = Math.max(s.a, s.b), k = env(t); pulse(o.q[s.a], t);
          for (let c = lo; c < hi; c++) o.cp[c].emissiveIntensity = k; [s.a, s.b].forEach((q) => { o.q[q].qm.emissiveIntensity = 0.7 * k * (0.7 + 0.3 * Math.sin(now() * 10)); }); },
        read: (t) => { const k = env(t); o.feed.emissiveIntensity = 0.6 * k; o.q.forEach((q) => { q.rm.emissiveIntensity = 0.9 * k; }); fly(o.tone, V(-W / 2 + 0.2, 0.12, -2.2), V(W / 2 - 0.2, 0.12, -2.2), t); },
        readIn: () => {},
        readSys: (t) => { o.amps.forEach((m) => { m.emissiveIntensity = 1.1 * env(t); }); fly(o.sOut, V(0, -0.2, 0), V(-0.9, 6.9, 0.5), t); },
      };
      return { groups: { system: sys, device: dev, inside: ins }, o,
        homes: { system: [[6.6, 4.4, 11.4], [0, 3.7, 0]], device: [[0.5, 3.9 + n * 0.25, 4.6 + n * 0.95], [0, 0.5, 0]], inside: [[0.4, 2.6, 9.2], [0.2, 0.7, 0]] } };
    },
    text: {
      drive: 'Microwave pulses travel down the cables to a chip kept near absolute zero.',
      one: (s) => isPhase(s.g) ? `q${s.q} gets a phase shift; the computer only shifts the timing of the next pulses.` : `A microwave pulse turns q${s.q}: ${SHORT[s.g]}.`,
      in1: (s) => isPhase(s.g) ? 'Inside the junction the pairs move as before; only the phase changes.' : 'Inside the junction, the pulse changes how strongly the electron pairs swing: level 0 or level 1.',
      two: (s) => [Math.abs(s.a - s.b) === 1 ? `A pulse on q${s.a} acts on q${s.b} through the coupler: the two get linked (${s.g}).` : `q${s.a} and q${s.b} are not neighbours; the link passes through the couplers between them (${s.g}).`],
      read: ['A weak tone passes the resonators. Each one answers a little differently for 0 and for 1.', (s) => s.bits[s.q] === 1 ? 'q0 was read as 1: its pairs keep swinging strongly.' : 'q0 was read as 0: its pairs settle to the calm level.', (s) => `Two amplifiers make the faint answer readable. Result: ${s.bits.join('')}.`],
    },
    readOrder: ['device', 'inside', 'system'],
    qpos: (o, i) => V(o.q[i].x, 0.05, 0.35),
    anchors: { system: V(0, -0.2, 0), inside: V(-2.7, 0.6, 0) },
  };

  // ---------- TRAPPED ION ----------
  ARCH.ion = {
    name: 'Trapped ion',
    levels: { system: ['Vacuum chamber + optics', '≈ 30 cm'], device: ['Paul trap + ion chain', '≈ 1 mm'], inside: ['Inside one ion · ⁴⁰Ca⁺ levels', '≈ 0.1 nm'] },
    build(n) {
      const sys = new THREE.Group(), dev = new THREE.Group(), ins = new THREE.Group(), o = {};
      cyl(2.6, 0.25, new THREE.MeshStandardMaterial({ color: 0xb4bac4, metalness: 0.9, roughness: 0.35, transparent: true, opacity: 0.35, depthWrite: false }), 0, 1.3, 0, sys, 64); cyl(2.6, 0.25, M.steel, 0, -1.3, 0, sys, 64);
      sys.add(new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 2.4, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0xb4bac4, metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0.3, depthWrite: false })));
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + 0.3, g = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 32).rotateX(Math.PI / 2), M.win); g.position.set(Math.cos(a) * 2.55, 0, Math.sin(a) * 2.55); g.lookAt(0, 0, 0); sys.add(g); }
      glow(0x7fb3ff, 0.5, sys);
      o.sVio = beam(V(-6, 0, 0), V(0, 0, 0), 0x9b7bff, 0.035, sys); o.sRed = beam(V(-3.6, -2.6, 2.4), V(0, 0, 0), 0xff4a4a, 0.035, sys);
      const camMat = M.rack.clone(); camMat.emissive = new THREE.Color(0x6fd3ff); camMat.emissiveIntensity = 0;
      box(0.9, 0.55, 0.9, camMat, 0, 2.3, 0, sys); cyl(0.3, 0.6, M.steel, 0, 1.75, 0, sys); o.camMat = camMat;
      o.sPh = flyers(6, 0x9b7bff, 0.35, sys);
      label('397 nm laser · cooling + readout', V(-4.6, 0.25, 0), sys); label('729 nm laser · qubit', V(-3.4, -2.2, 2.3), sys);
      label('Camera counts photons', V(0.6, 2.6, 0), sys, 'q'); label('Ultra-high vacuum · room temperature', V(2.3, -1.6, 0), sys);
      const span = Math.max(3.2, n * 1.15 + 1.8), xs = (i) => (i - (n - 1) / 2) * 1.1;
      [[0.6, 0.6, M.gold], [-0.6, -0.6, M.gold], [0.6, -0.6, M.steel], [-0.6, 0.6, M.steel]].forEach(([y, z, m]) => { cyl(0.15, span, m, 0, y, z, dev).rotation.z = Math.PI / 2; });
      [-1, 1].forEach((s) => { const t = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 10, 40), M.steel); t.rotation.y = Math.PI / 2; t.position.x = s * (span / 2 + 0.25); dev.add(t); });
      label('RF electrodes (gold) · DC electrodes (steel)', V(span / 2, 0.95, 0.6), dev);
      o.ions = []; o.bl = []; o.red = []; o.blue = [];
      for (let i = 0; i < n; i++) {
        const x = xs(i), core = sph(0.1, basic(0xcfe1ff), x, 0, 0, dev), gl = glow(0x7fb3ff, 0.5, dev, V(x, 0, 0));
        o.ions.push({ core, gl, x }); label('q' + i, V(x, -0.32, 0.3), dev, 'q');
        o.bl.push(blochSphere(dev, V(x, 1.75, 0), 0.42));
        o.red.push(beam(V(x - 0.5, -3.4, 1.4), V(x, 0, 0), 0xff4a4a, 0.03, dev)); o.blue.push(beam(V(x + 0.5, -3.4, 1.4), V(x, 0, 0), 0x5a9bff, 0.03, dev));
      }
      o.dVio = beam(V(-span / 2 - 2.5, 0, 0), V(span / 2 + 2.5, 0, 0), 0x9b7bff, 0.05, dev);
      levelBar(-2.2, 0, 0, 'S₁/₂  |0⟩', 0x7fb3ff, ins); levelBar(-2.2, 0, 2.9, 'P₁/₂ (lives 7 ns)', 0x7fb3ff, ins); levelBar(1.0, 2.6, 1.6, 'D₅/₂  |1⟩ (lives 1 s)', 0xffb347, ins);
      o.p0 = glow(0xffd9a0, 0.6, ins, V(-1.1, 0.12, 0)); o.p1 = glow(0xffd9a0, 0.6, ins, V(1.8, 1.72, 0));
      o.iRed = beam(V(-0.5, 0.05, 0), V(1.3, 1.55, 0), 0xff4a4a, 0.05, ins); o.iVio = beam(V(-1.6, 0.05, 0), V(-1.6, 2.85, 0), 0x9b7bff, 0.06, ins);
      o.iPh = flyers(6, 0x9b7bff, 0.4, ins);
      label('729 nm', V(0.6, 0.6, 0), ins); label('397 nm', V(-2.0, 1.4, 0), ins);
      o.reset = () => { [o.sVio, o.sRed, o.dVio, o.iRed, o.iVio, ...o.red, ...o.blue].forEach((b) => b.set(0)); [...o.sPh, ...o.iPh].forEach((s) => { s.visible = false; }); o.camMat.emissiveIntensity = 0;
        o.ions.forEach((io) => { io.core.position.x = io.x; io.gl.position.x = io.x; io.gl.scale.setScalar(0.5); io.gl.material.opacity = 1; }); };
      o.setInside = (p1) => { o.p0.material.opacity = 1 - p1; o.p1.material.opacity = p1; };
      o.fx = {
        drive: (t) => o.sRed.set(0.8 * env(t) * (0.6 + 0.4 * Math.sin(now() * 20))),
        one: (t, s) => o.red[s.q].set(0.85 * env(t)),
        in1: (t, s) => o.iRed.set(isPhase(s.g) ? 0 : 0.8 * env(t)),
        two: (t, s) => { [s.a, s.b].forEach((q) => { o.red[q].set(0.8 * env(t)); o.blue[q].set(0.8 * env(t)); });
          o.ions.forEach((io) => { const dx = Math.sin(now() * 14) * 0.08 * env(t); io.core.position.x = io.x + dx; io.gl.position.x = io.x + dx; }); },
        read: (t, s) => { o.dVio.set(0.6 * env(t)); o.ions.forEach((io, i) => { const lit = s.bits[i] === 0; io.gl.scale.setScalar(lit ? 0.5 + 0.7 * env(t) : 0.5); io.gl.material.opacity = lit ? 1 : 1 - 0.85 * env(t); }); },
        readIn: (t, s) => { if (s.bits[s.q] === 0) { o.iVio.set(0.7 * env(t)); fly(o.iPh, V(-1.6, 2.9, 0), V(-4.5, 4.5, 2), t); } },
        readSys: (t, s) => { o.sVio.set(0.7 * env(t)); o.camMat.emissiveIntensity = 0.8 * env(t); if (s.bits.includes(0)) fly(o.sPh, V(0, 0, 0), V(0, 2.1, 0), t); },
      };
      return { groups: { system: sys, device: dev, inside: ins }, o,
        homes: { system: [[6, 4, 7.5], [0, 0.3, 0]], device: [[0.8, 1.9, 4.6 + n * 0.9], [0, 0.7, 0]], inside: [[0.4, 1.6, 6.8], [0.2, 1.4, 0]] } };
    },
    text: {
      drive: 'Lasers, steered by the computer, shine into the vacuum chamber.',
      one: (s) => isPhase(s.g) ? `q${s.q} gets a phase shift; no light is needed.` : `A laser pulse turns q${s.q}: ${SHORT[s.g]}.`,
      in1: (s) => isPhase(s.g) ? 'Inside the ion nothing moves; only the phase changes.' : 'Inside the ion, the electron moves between level S (0) and level D (1).',
      two: (s) => [`Lasers on q${s.a} and q${s.b} make the whole chain vibrate.`, `The vibration stops and the two ions are now linked (${s.g}).`],
      read: ['A blue laser lights the ions: 0 glows, 1 stays dark.', (s) => s.bits[s.q] === 0 ? 'Inside q0, the electron keeps jumping up and down and gives off light.' : 'Inside q0, the electron is stuck in level D, so there is no light.', (s) => `The camera counts the light. Result: ${s.bits.join('')}.`],
    },
    readOrder: ['device', 'inside', 'system'],
    qpos: (o, i) => o.ions[i].core.position.clone(),
    anchors: { system: V(0, 0, 0), inside: V(0.4, 1.5, 0) },
  };

  // ---------- NEUTRAL ATOM ----------
  ARCH.atom = {
    name: 'Neutral atom',
    levels: { system: ['Vacuum cell + optics', '≈ 30 cm'], device: ['Tweezer array', '≈ 100 µm'], inside: ['Inside one atom · ⁸⁷Rb levels', '≈ 0.1 nm'] },
    build(n) {
      const sys = new THREE.Group(), dev = new THREE.Group(), ins = new THREE.Group(), o = {};
      box(3.4, 2.0, 2.0, M.glass, 0, 0.4, 0, sys);
      const ed = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(3.4, 2, 2)), new THREE.LineBasicMaterial({ color: 0x9cc0e2 })); ed.position.y = 0.4; sys.add(ed);
      cyl(0.9, 0.6, M.steel, 0, -1.2, 0, sys); box(1.2, 0.5, 0.8, M.rack, -3.2, -2, 0, sys);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.4, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xff4a4a, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); cone.position.y = -0.2; sys.add(cone);
      for (let i = 0; i < 7; i++) glow(0x7fb3ff, 0.18, sys, V((i - 3) * 0.12, 0.5, 0));
      const camMat = M.rack.clone(); camMat.emissive = new THREE.Color(0x6fd3ff); camMat.emissiveIntensity = 0; box(0.8, 0.6, 0.6, camMat, 3.2, 1.6, 0, sys); o.camMat = camMat;
      o.sRam = beam(V(-4.5, 1.8, 0.6), V(0, 0.5, 0), 0xff8a3d, 0.03, sys); o.sPh = flyers(6, 0xcfe1ff, 0.3, sys);
      label('Glass vacuum cell · room temperature', V(-1.4, 1.65, 1), sys); label('Objective lens', V(0.9, -1.2, 0), sys); label('SLM / AOD makes the tweezers', V(-3.2, -1.6, 0), sys);
      label('Camera', V(3.2, 2.05, 0), sys, 'q'); label('Raman lasers', V(-4.3, 2.0, 0.6), sys);
      const xs = (i) => (i - (n - 1) / 2) * 1.0, coneM = () => new THREE.MeshBasicMaterial({ color: 0xff4a4a, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false });
      const site = (x, z, full) => { const c = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.2, 20, 1, true), coneM()); c.position.set(x, -1.1, z); dev.add(c);
        if (full) { sph(0.07, basic(0xcfe1ff), x, 0, z, dev); glow(0x7fb3ff, 0.32, dev, V(x, 0, z)); } else { const r = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 6, 24), basic(0x3b4a6b)); r.rotation.x = Math.PI / 2; r.position.set(x, 0, z); dev.add(r); } };
      const cols = Math.max(n, 3) + 2;
      for (let c = 0; c < cols; c++) site((c - (cols - 1) / 2) * 1.0, -1.1, c % 3 !== 1);
      o.at = []; o.bl = []; o.addr = [];
      for (let i = 0; i < n; i++) {
        const g = new THREE.Group(); g.position.set(xs(i), 0, 0); dev.add(g);
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.2, 20, 1, true), coneM()); c.position.y = -1.1; g.add(c);
        const core = sph(0.08, basic(0xcfe1ff), 0, 0, 0, g), gl = glow(0x7fb3ff, 0.4, g);
        label('q' + i, V(0, -0.3, 0.3), g, 'q'); const b = blochSphere(g, V(0, 1.15, 0), 0.36);
        o.at.push({ g, core, gl, base: xs(i) }); o.bl.push(b);
        o.addr.push(beam(V(xs(i) - 0.4, 3.2, 1.2), V(xs(i), 0, 0), 0xff8a3d, 0.025, dev));
      }
      o.blk = sph(0.85, new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0, depthWrite: false }), 0, 0, 0, dev);
      o.ryd = beam(V(-6, 0.02, 0.5), V(6, 0.02, 0.5), 0x5a9bff, 0.03, dev);
      label('Spare atoms (refill lost ones)', V(xs(0) - 1, 0.35, -1.1), dev);
      levelBar(-2, 0.4, 0, 'F=1  |0⟩', 0x7fb3ff, ins); levelBar(-2, 0.4, 0.45, 'F=2  |1⟩  (6.8 GHz above)', 0xffb347, ins);
      levelBar(-2, 0.4, 1.9, '5P₃/₂ (laser detuned from it)', 0x5a6788, ins); levelBar(-2, 0.4, 3.4, '|r⟩ Rydberg, n ≈ 70', 0xff9f6b, ins);
      o.p0 = glow(0xffd9a0, 0.5, ins, V(-1.4, 0.1, 0)); o.p1 = glow(0xffd9a0, 0.5, ins, V(-0.4, 0.55, 0));
      o.iR1 = beam(V(-1.4, 0.05, 0), V(-0.9, 1.75, 0), 0xff8a3d, 0.04, ins); o.iR2 = beam(V(-0.9, 1.75, 0), V(-0.4, 0.5, 0), 0xff8a3d, 0.04, ins);
      o.iPush = flyers(4, 0xffb347, 0.4, ins);
      label('Raman pair', V(-0.6, 1.3, 0), ins);
      o.reset = () => { [o.sRam, o.ryd, o.iR1, o.iR2, ...o.addr].forEach((b) => b.set(0)); [...o.sPh, ...o.iPush].forEach((s) => { s.visible = false; }); o.camMat.emissiveIntensity = 0; o.blk.material.opacity = 0;
        o.at.forEach((a) => { a.g.position.set(a.base, 0, 0); a.gl.material.color.set(0x7fb3ff); a.gl.scale.setScalar(0.4); a.gl.material.opacity = 1; a.core.visible = true; }); };
      o.setInside = (p1) => { o.p0.material.opacity = 1 - p1; o.p1.material.opacity = p1; };
      const near = (s) => { const A = o.at[s.a], B = o.at[s.b]; return V(A.base + (B.base > A.base ? 0.55 : -0.55), 0, 0.35); };
      o.fx = {
        drive: (t) => o.sRam.set(0.8 * env(t)),
        one: (t, s) => o.addr[s.q].set(0.8 * env(t)),
        in1: (t, s) => { if (!isPhase(s.g)) { o.iR1.set(0.8 * env(t)); o.iR2.set(0.8 * env(t)); } },
        move: (t, s) => { const B = o.at[s.b]; B.g.position.copy(V(B.base, 0, 0).lerp(near(s), sm(t * 1.4))); },
        block: (t, s) => { const A = o.at[s.a], B = o.at[s.b]; B.g.position.copy(near(s)); o.blk.position.set(A.base, 0, 0);
          const ph = t < 0.33 ? 0 : t < 0.66 ? 1 : 2; o.ryd.set(0.5 * env(t)); o.blk.material.opacity = 0.12 * env(t);
          A.gl.material.color.set(ph === 1 ? 0xffb347 : 0x7fb3ff); A.gl.scale.setScalar(ph === 1 ? 0.9 : 0.4); B.gl.scale.setScalar(ph === 1 ? 0.4 + 0.15 * Math.sin(now() * 12) : 0.4); },
        back: (t, s) => { const B = o.at[s.b]; B.g.position.copy(near(s).lerp(V(B.base, 0, 0), sm(t * 1.4))); },
        read: (t, s) => o.at.forEach((a, i) => { if (s.bits[i] === 1) { a.g.position.y = sm(t * 2) * 1.2; a.gl.material.opacity = 1 - sm(t * 2); a.core.visible = t < 0.5; } else a.gl.scale.setScalar(0.4 + 0.5 * sm(t * 3) * env(t)); }),
        readIn: (t, s) => { if (s.bits[s.q] === 1) fly(o.iPush, V(-0.4, 0.55, 0), V(1.5, 3, 1), t); },
        readSys: (t, s) => { o.camMat.emissiveIntensity = 0.8 * env(t); if (s.bits.includes(0)) fly(o.sPh, V(0, 0.5, 0), V(3.2, 1.6, 0), t); },
      };
      return { groups: { system: sys, device: dev, inside: ins }, o,
        homes: { system: [[5.5, 3.2, 7.5], [0, 0.2, 0]], device: [[0.6, 2.6, 3.8 + n * 0.8], [0, 0.3, -0.3]], inside: [[0.5, 1.8, 6.6], [-0.4, 1.6, 0]] } };
    },
    text: {
      drive: 'Lasers hold the atoms and change their states; no fridge is needed.',
      one: (s) => `A laser pair turns atom q${s.q}: ${SHORT[s.g]}.`,
      in1: (s) => isPhase(s.g) ? 'Inside the atom only the phase changes.' : 'Inside the atom, the laser pair moves it between level 0 and level 1.',
      two: (s) => [`q${s.b} is carried next to q${s.a}.`, `q${s.a} is lifted to a giant Rydberg state that blocks q${s.b}: the two get linked (${s.g}).`, `q${s.b} goes back to its place.`],
      read: ['Atoms in 1 are pushed out; atoms in 0 stay.', (s) => s.bits[s.q] === 1 ? 'q0 was in 1, so the light pushes it away.' : 'q0 was in 0, so it stays.', (s) => `The camera sees which atoms are still there. Result: ${s.bits.join('')}.`],
    },
    readOrder: ['device', 'inside', 'system'],
    qpos: (o, i) => o.at[i].g.position.clone(),
    anchors: { system: V(0, 0.5, 0), inside: V(-0.8, 1.4, 0) },
  };

  // ---------- SPIN QUBIT ----------
  ARCH.spin = {
    name: 'Spin qubit',
    levels: { system: ['Dilution refrigerator + magnet', '≈ 30 cm'], device: ['Gate electrodes + quantum dots', '≈ 1 µm'], inside: ['Inside one dot · spin levels', '≈ 50 nm'] },
    build(n) {
      const sys = new THREE.Group(), dev = new THREE.Group(), ins = new THREE.Group(), o = {};
      [[6.4, 2.3, '300 K'], [5.2, 2.1, '50 K'], [4.0, 1.9, '4 K'], [2.9, 1.7, '0.8 K'], [1.9, 1.5, '0.1 K'], [0.9, 1.35, '≈ 10 mK']].forEach(([y, r, nm]) => { cyl(r, 0.12, M.gold, 0, y, 0, sys, 64); label(nm, V(r + 0.2, y, 0), sys); });
      cyl(0.04, 6.4, M.copper, 0.9, 3.4, 0.4, sys, 8); cyl(0.04, 6.4, M.copper, -0.9, 3.4, 0.4, sys, 8);
      box(0.8, 0.4, 0.8, M.copper, 0, -0.5, 0, sys);
      [-0.25, -0.75].forEach((y) => { const t = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.13, 12, 40), M.steel); t.rotation.x = Math.PI / 2; t.position.y = y; sys.add(t); });
      label('Magnet ≈ 1 T around the chip', V(1.1, -0.9, 0), sys, 'q');
      o.sIn = flyers(3, 0xffb347, 0.45, sys); o.sOut = flyers(3, 0x6fd3ff, 0.45, sys);
      const xs = (i) => (i - (n - 1) / 2) * 1.2, span = Math.max(4.4, n * 1.2 + 2.6);
      box(span, 0.3, 4.2, M.chip, 0, -0.17, 0, dev);
      const tr = (c, op = 0.6) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.5, roughness: 0.4, transparent: true, opacity: op, emissive: c, emissiveIntensity: 0 });
      box(0.9, 0.06, 1.0, tr(0x8e7be0, 0.9), -span / 2 + 0.45, 0.02, 0, dev); box(0.9, 0.06, 1.0, tr(0x8e7be0, 0.9), span / 2 - 0.45, 0.02, 0, dev);
      label('S', V(-span / 2 + 0.45, 0.2, 0), dev); label('D', V(span / 2 - 0.45, 0.2, 0), dev);
      box(span - 1.6, 0.05, 0.4, tr(0x8e7be0, 0.75), 0, 0.02, -1.3, dev); label('Reservoir (for readout)', V(0, 0.2, -1.3), dev);
      [-1.95, 1.95].forEach((z) => box(span - 0.6, 0.18, 0.3, M.steel, 0, 0.1, z, dev)); label('Micromagnets', V(span / 2 - 0.3, 0.3, 1.95), dev);
      o.plg = []; o.tun = []; o.el = []; o.bl = [];
      for (let i = 0; i < n; i++) {
        const x = xs(i), pm = tr(0x6c7fd0, 0.45); box(0.36, 0.08, 2.4, pm, x, 0.33, 0.2, dev); o.plg.push(pm);
        const core = sph(0.09, basic(0xffe2b8), x, 0.08, 0, dev), gl = glow(0xffb347, 0.45, dev, V(x, 0.08, 0)); o.el.push({ core, gl, x });
        label('q' + i, V(x, 0.45, 1.5), dev, 'q'); o.bl.push(blochSphere(dev, V(x, 1.45, 0), 0.42));
        if (i < n - 1) { const tm = tr(0xd9e98a, 0.5); box(0.18, 0.06, 2.6, tm, x + 0.6, 0.27, 0.1, dev); o.tun.push(tm); }
      }
      o.sensor = glow(0x6fd3ff, 0.3, dev, V(xs(0), 0.08, 1.1)); sph(0.07, basic(0x6fd3ff), xs(0), 0.08, 1.1, dev); label('Charge sensor', V(xs(0) - 0.6, 0.2, 1.1), dev);
      label('Blue: plunger gates · green: tunnel gates', V(0, 0.55, -2.3), dev);
      box(1.8, 1.8, 0.6, new THREE.MeshStandardMaterial({ color: 0x3b4252, transparent: true, opacity: 0.7 }), -1.5, -0.1, 0, ins);
      box(1.8, 0.03, 0.62, basic(0xa3abbe), -1.5, 0.8, 0, ins); label('Lead · filled up to the Fermi level', V(-2.4, 1.05, 0.3), ins);
      levelBar(0.2, 1.8, 0.1, '↓  |0⟩', 0x7fb3ff, ins); levelBar(0.2, 1.8, 1.6, '↑  |1⟩', 0xffb347, ins);
      label('Zeeman splitting ≈ 20 GHz', V(1.0, 0.85, 0.3), ins);
      o.p0 = glow(0xffd9a0, 0.5, ins, V(1.0, 0.2, 0)); o.p1 = glow(0xffd9a0, 0.5, ins, V(1.0, 1.7, 0));
      o.iMw = beam(V(0.6, 0.15, 0), V(0.6, 1.55, 0), 0xffb347, 0.05, ins);
      o.reset = () => { o.plg.forEach((m) => { m.emissiveIntensity = 0; }); o.tun.forEach((m) => { m.emissiveIntensity = 0; }); o.iMw.set(0); [...o.sIn, ...o.sOut].forEach((s) => { s.visible = false; }); o.sensor.scale.setScalar(0.3);
        o.el.forEach((e) => { e.core.position.set(e.x, 0.08, 0); e.gl.position.set(e.x, 0.08, 0); }); o.p1.position.set(1.0, 1.7, 0); };
      o.setInside = (p1) => { o.p0.material.opacity = 1 - p1; o.p1.material.opacity = p1; };
      const mv = (e, dx, dz) => { e.core.position.set(e.x + dx, 0.08, dz); e.gl.position.set(e.x + dx, 0.08, dz); };
      o.fx = {
        drive: (t) => fly(o.sIn, V(0.9, 6.5, 0.4), V(0, -0.4, 0), t),
        one: (t, s) => { o.plg[s.q].emissiveIntensity = 0.9 * env(t); mv(o.el[s.q], Math.sin(now() * 30) * 0.07 * env(t), 0); },
        in1: (t, s) => o.iMw.set(isPhase(s.g) ? 0 : 0.8 * env(t)),
        two: (t, s) => { const lo = Math.min(s.a, s.b), hi = Math.max(s.a, s.b);
          for (let k = lo; k < hi; k++) o.tun[k].emissiveIntensity = 0.9 * env(t);
          if (hi - lo === 1) { mv(o.el[lo], 0.15 * env(t), 0); mv(o.el[hi], -0.15 * env(t), 0); } },
        readIn: (t, s) => { if (s.bits[s.q] === 1) { const u = sm(t * 1.6); o.p1.position.set(1.0 - 2.3 * u, 1.7 - 1.2 * u, 0); } },
        read: (t, s) => o.el.forEach((e, i) => { if (s.bits[i] === 1) { const u = env(t); mv(e, 0, -1.15 * u); if (i === 0) o.sensor.scale.setScalar(0.3 + 0.6 * u); } }),
        readSys: (t) => fly(o.sOut, V(0, -0.4, 0), V(-0.9, 6.5, 0.4), t),
      };
      return { groups: { system: sys, device: dev, inside: ins }, o,
        homes: { system: [[6, 3.6, 8.5], [0, 2.6, 0]], device: [[0.6, 3.3, 4.2 + n * 0.7], [0, 0.2, 0]], inside: [[0.6, 1.6, 8.6], [-0.4, 0.6, 0]] } };
    },
    text: {
      drive: 'Signals travel down to the chip, kept near absolute zero inside a magnet.',
      one: (s) => `A wiggling voltage shakes electron q${s.q} and turns its spin: ${SHORT[s.g]}.`,
      in1: (s) => isPhase(s.g) ? 'Only the phase of the spin changes.' : 'Inside the dot, the spin turns between down (0) and up (1).',
      two: (s) => [`The gate between q${s.a} and q${s.b} opens; the electrons feel each other and get linked (${s.g}).`],
      read: [(s) => s.bits[s.q] === 1 ? 'Spin up has enough energy to jump out of q0.' : 'Spin down cannot jump out of q0.', 'A sensor next to the dots notices which electrons jumped out.', (s) => `The signal goes up to the computer. Result: ${s.bits.join('')}.`],
    },
    readOrder: ['inside', 'device', 'system'],
    qpos: (o, i) => o.el[i].core.position.clone(),
    anchors: { system: V(0, -0.5, 0), inside: V(1.0, 0.9, 0) },
  };

  // ---------- PHOTONIC ----------
  ARCH.phot = {
    name: 'Photonic',
    levels: { system: ['Cryostat + fibre links', '≈ 1 m'], device: ['Photonic chip · dual-rail qubits', '≈ 1 cm'], inside: ['Beam splitter close-up', '≈ 10 µm'] },
    build(n) {
      const sys = new THREE.Group(), dev = new THREE.Group(), ins = new THREE.Group(), o = {};
      { const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 3.4, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0xb4bac4, metalness: 0.9, roughness: 0.35, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })); shell.position.set(0, 1.7, 0); sys.add(shell); }
      cyl(1.3, 0.15, M.steel, 0, 3.4, 0, sys, 48); cyl(1.3, 0.15, M.steel, 0, 0, 0, sys, 48);
      for (let i = 0; i < 3; i++) box(1.4, 0.06, 1.0, new THREE.MeshStandardMaterial({ color: 0x2a4a6a, emissive: 0x7fb3ff, emissiveIntensity: 0.15 }), 0, 0.8 + i * 0.8, 0, sys);
      box(1.2, 2.4, 1.0, M.rack, 4.4, 1.2, 0, sys);
      for (let i = 0; i < 3; i++) tube([[1.3, 0.8 + i * 0.8, 0], [2.4, 0.9 + i * 0.7, 0.4], [3.8, 0.8 + i * 0.6, 0]], 0.03, new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xffb347, emissiveIntensity: 0.3 }), sys);
      o.sPh = flyers(3, 0xffd9a0, 0.35, sys);
      label('Cryostat ≈ 2 K (superconducting detectors)', V(-1.4, 3.8, 0), sys); label('Optical fibre between chips', V(2.6, 2.6, 0.4), sys); label('Electronics', V(4.4, 2.7, 0), sys, 'q');
      const zc = (i) => (i - (n - 1) / 2) * 1.4, W = M.win.clone(); W.emissive = new THREE.Color(0x7fb3ff); W.emissiveIntensity = 0.3;
      box(9.6, 0.2, n * 1.4 + 1.2, new THREE.MeshStandardMaterial({ color: 0x0f1a26, roughness: 0.6 }), 0, -0.13, 0, dev);
      o.q = []; o.bl = [];
      for (let i = 0; i < n; i++) {
        const c = zc(i), za = c - 0.28, zb = c + 0.28;
        const ra = tube([[-4.2, 0, za], [-1.8, 0, za], [-1.0, 0, c - 0.06], [-0.2, 0, za], [4.2, 0, za]], 0.035, W, dev);
        const rb = tube([[-4.2, 0, zb], [-1.8, 0, zb], [-1.0, 0, c + 0.06], [-0.2, 0, zb], [4.2, 0, zb]], 0.035, W, dev);
        const src = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 32), new THREE.MeshStandardMaterial({ color: 0xff9f6b, emissive: 0xff9f6b, emissiveIntensity: 0.4 })); src.rotation.x = Math.PI / 2; src.position.set(-4.45, 0, za); dev.add(src);
        box(0.5, 0.12, 0.18, M.gold, 1.0, 0.04, zb, dev);
        const da = new THREE.MeshStandardMaterial({ color: 0x6fd3ff, emissive: 0x6fd3ff, emissiveIntensity: 0.05 }), db = da.clone();
        box(0.3, 0.12, 0.2, da, 4.3, 0.03, za, dev); box(0.3, 0.12, 0.2, db, 4.3, 0.03, zb, dev);
        const pa = glow(0xffd9a0, 0.45, dev), pb = glow(0xffd9a0, 0.45, dev); pa.visible = pb.visible = false;
        o.q.push({ ra, rb, da, db, pa, pb, c }); o.bl.push(blochSphere(dev, V(2.6, 1.0, c), 0.38));
        label('q' + i, V(-4.9, 0.2, c), dev, 'q');
      }
      label('Ring sources', V(-4.4, 0.3, zc(0) - 0.9), dev); label('Couplers', V(-1.0, 0.3, zc(0) - 0.9), dev); label('Phase shifters', V(1.0, 0.3, zc(n - 1) + 0.9), dev); label('Nanowire detectors', V(4.3, 0.3, zc(0) - 0.9), dev);
      o.her = box(0.4, 0.14, 0.4, new THREE.MeshStandardMaterial({ color: 0x6fd3ff, emissive: 0x6fd3ff, emissiveIntensity: 0 }), 1.8, 0.05, 0, dev); o.her.visible = false;
      o.helpers = flyers(4, 0xc9a6ff, 0.35, dev);
      const G = new THREE.MeshStandardMaterial({ color: 0x9cc0e2, transparent: true, opacity: 0.35, roughness: 0.1, emissive: 0x7fb3ff, emissiveIntensity: 0.15 });
      o.ta = tube([[-4, 0, -1.3], [-1.6, 0, -1.3], [0, 0, -0.24], [1.6, 0, -1.3], [4, 0, -1.3]], 0.13, G, ins).userData.curve;
      o.tb = tube([[-4, 0, 1.3], [-1.6, 0, 1.3], [0, 0, 0.24], [1.6, 0, 1.3], [4, 0, 1.3]], 0.13, G, ins).userData.curve;
      o.ia = glow(0xffd9a0, 0.6, ins); o.ib = glow(0xffd9a0, 0.6, ins);
      label('Gap ≈ one wavelength: light tunnels across', V(0, 0.45, 0), ins); label('τ = 1/√2 [1 1; 1 −1] = Hadamard', V(0, -0.5, 1.6), ins, 'q');
      label('rail a = |0⟩', V(-4, 0.3, -1.3), ins); label('rail b = |1⟩', V(-4, 0.3, 1.3), ins);
      o.reset = () => { o.q.forEach((q) => { q.pa.visible = q.pb.visible = false; q.da.emissiveIntensity = q.db.emissiveIntensity = 0.05; }); o.her.visible = false; o.her.material.emissiveIntensity = 0; o.helpers.forEach((s) => { s.visible = false; }); o.sPh.forEach((s) => { s.visible = false; }); o.ia.visible = o.ib.visible = false; };
      o.setInside = () => {};
      const place = (q, u, p1) => { q.pa.visible = q.pb.visible = true; q.pa.position.copy(q.ra.userData.curve.getPoint(u)); q.pb.position.copy(q.rb.userData.curve.getPoint(u));
        if (u < 0.33) { q.pa.material.opacity = 1; q.pb.visible = false; } else { q.pa.material.opacity = Math.sqrt(1 - p1); q.pb.material.opacity = Math.sqrt(p1); } };
      o.fx = {
        drive: (t) => fly(o.sPh, V(4, 1.4, 0), V(1.3, 1.6, 0), t),
        one: (t, s) => place(o.q[s.q], 0.05 + 0.6 * sm(t), s.p1now),
        in1: (t) => { const u = sm(t); o.ia.visible = true; o.ib.visible = u > 0.4; o.ia.position.copy(o.ta.getPoint(u)); o.ib.position.copy(o.tb.getPoint(u));
          const mix = sm((u - 0.38) / 0.24); o.ia.material.opacity = Math.sqrt(1 - 0.5 * mix); o.ib.material.opacity = Math.sqrt(0.5 * mix); },
        two: (t, s) => { const za = (o.q[s.a].c + o.q[s.b].c) / 2; o.her.visible = true; o.her.position.z = za;
          fly(o.helpers, V(-1.5, 0.05, za), V(1.8, 0.05, za), t); o.her.material.emissiveIntensity = t > 0.6 ? 1.2 * env(t) : 0;
          [s.a, s.b].forEach((q) => place(o.q[q], 0.6 + 0.1 * t, s.p1q[q])); },
        read: (t, s) => o.q.forEach((q, i) => { const u = 0.7 + 0.3 * sm(t * 1.3); place(q, Math.min(u, 0.99), s.p1q[i]); if (t > 0.75) { (s.bits[i] ? q.pa : q.pb).visible = false; (s.bits[i] ? q.db : q.da).emissiveIntensity = 1.5; } }),
        readSys: (t) => fly(o.sPh, V(1.3, 1.6, 0), V(4, 1.4, 0), t),
      };
      return { groups: { system: sys, device: dev, inside: ins }, o,
        homes: { system: [[4, 3.4, 8], [1.8, 1.5, 0]], device: [[-0.4, 4.4, 3.4 + n * 1.1], [0.2, 0, 0]], inside: [[0, 6, 9.5], [0, 0, 0]] } };
    },
    text: {
      drive: 'The chips sit in a cold box and are linked by optical fibre.',
      one: (s) => `Photon q${s.q} passes a ${isPhase(s.g) ? 'phase shifter' : 'beam splitter'}: ${SHORT[s.g]}.`,
      in1: () => 'Up close: two waveguides almost touch and the light splits half and half.',
      two: (s) => [`Helper photons link q${s.a} and q${s.b} (${s.g}); it only works part of the time.`],
      read: [(s) => `A detector at the end of each path catches the photon. Result: ${s.bits.join('')}.`, 'The result goes to the computer.'],
    },
    readOrder: ['device', 'system'],
    qpos: (o, i) => V(-1.0, 0, o.q[i].c),
    anchors: { system: V(0, 1.6, 0), inside: V(0, 0, 0) },
  };

  // ================= story from the circuit =================
  function makeStory() {
    const A = ARCH[archId], T = A.text, steps = [];
    const vecs = (s) => Array.from({ length: s.nq }, (_, q) => bloch(s, q));
    const cur = mk(circ.nq, circ.init); let firstOne = true;
    const v0 = vecs(cur), allZero = circ.init.every((b) => !b);
    steps.push({ lvl: 'device', fx: null, k: 'Start', text: `${circ.nq} qubit${circ.nq > 1 ? 's' : ''}, ${allZero ? 'all starting in 0' : 'starting in |' + circ.init.join('') + '⟩'}.`, dur: 4, vFrom: v0, vTo: v0, focus: 0 });
    steps.push({ lvl: 'system', fx: 'drive', k: 'The machine', text: T.drive, dur: 5.5, vFrom: v0, vTo: v0, focus: 0 });
    circ.gates.forEach((G) => {
      const tag = `${G.g} on q${G.q.join(', q')}`, before = cp(cur);
      applyGate(cur, G); const vb = vecs(before), va = vecs(cur);
      if (G.q.length === 1) {
        const s = { g: G.g, q: G.q[0], focus: G.q[0] };
        steps.push({ ...s, lvl: 'device', fx: 'one', k: tag, text: T.one(s), dur: 6, vFrom: vb, vTo: va });
        if (firstOne) { firstOne = false; steps.push({ ...s, lvl: 'inside', fx: 'in1', k: tag + ' · inside', text: T.in1(s), dur: 6, vFrom: vb, vTo: va }); }
      } else {
        const s = { g: G.g, a: G.q[0], b: G.q[1], focus: G.q[0] }, txts = T.two(s);
        const fxs = archId === 'atom' ? ['move', 'block', 'back'] : archId === 'ion' ? ['two', 'two'] : ['two'];
        const applyAt = archId === 'atom' ? 1 : txts.length - 1;
        if (va.some((v) => Math.hypot(...v) < 0.5)) txts[applyAt] += ' That is why their arrows shrink.';
        txts.forEach((tx, k) => steps.push({ ...s, lvl: 'device', fx: fxs[k], k: tag, text: tx, dur: 6.5, vFrom: k <= applyAt ? vb : va, vTo: k < applyAt ? vb : va }));
      }
    });
    const idx = sample(cur), bits = idx.toString(2).padStart(circ.nq, '0').split('').map(Number);
    const vEnd = vecs(cur), vCol = bits.map((b) => [0, 0, b ? -1 : 1]), p1q = vEnd.map((v) => (1 - v[2]) / 2);
    A.readOrder.forEach((lvl, k) => {
      const raw = T.read[k], s = { bits, q: 0, focus: 0, p1q };
      steps.push({ ...s, lvl, fx: lvl === 'device' ? 'read' : lvl === 'inside' ? 'readIn' : 'readSys', k: 'Readout', text: typeof raw === 'function' ? raw(s) : raw, dur: 6, vFrom: k === 0 ? vEnd : vCol, vTo: vCol });
    });
    return steps;
  }

  // ================= player (no buttons: it plays by itself; Space pauses, arrows step) =================
  const A = ARCH[archId];
  const nShow = circ.block ? 1 : circ.nq;
  const built = A.build(nShow);
  Object.values(built.groups).forEach((g) => scene.add(g));
  const steps = circ.block ? null : makeStory();
  let si = 0, tStep = 0, playing = true, viewLvl = '', exploring = false, tw = null;
  $('lvlList').innerHTML = Object.entries(A.levels).map(([k, [nm, sc]]) => `<button role="menuitem" data-l="${k}">${nm}<span>${sc}</span></button>`).join('');
  if (circ.block) { $('block').hidden = false; $('blockK').textContent = circ.block[0]; $('blockTxt').textContent = circ.block[1]; }

  function setLevel(l, jump) {
    viewLvl = l; Object.entries(built.groups).forEach(([k, g]) => { g.visible = k === l; g.traverse((o) => { if (o.isCSS2DObject) o.visible = k === l; }); });
    const [nm, sc] = A.levels[l]; $('lvlName').textContent = nm; $('cap').textContent = `${A.name} · ${nm} · ${sc}`;
    root.querySelectorAll('#lvlList button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.l === l)));
    const [p, t] = built.homes[l];
    if (jump) { camera.position.set(...p); controls.target.set(...t); tw = null; }
    else tw = { p0: camera.position.clone(), t0: controls.target.clone(), p1: V(...p), t1: V(...t), u: 0 };
  }
  function showStep(jump) {
    const s = steps[si];
    $('stepK').textContent = s.k; $('stepT').textContent = s.text;
    if (s.lvl !== viewLvl || jump) setLevel(s.lvl, jump);
    tStep = 0;
  }
  function go(i) { if (!steps) return; exploring = false; $('explorePill').hidden = true; si = clamp(i, 0, steps.length - 1); showStep(); }
  function back() { exploring = false; $('explorePill').hidden = true; setLevel(steps ? steps[si].lvl : 'device'); }

  on($('lvlBtn'), 'click', () => { const h = !$('lvlList').hidden; $('lvlList').hidden = h; $('lvlBtn').setAttribute('aria-expanded', String(!h)); });
  on($('lvlList'), 'click', (e) => { const b = e.target.closest('button'); if (!b) return; $('lvlList').hidden = true; $('lvlBtn').setAttribute('aria-expanded', 'false');
    if (!steps) { setLevel(b.dataset.l); return; }
    exploring = true; playing = false; built.o.reset(); setLevel(b.dataset.l); $('exploreTxt').textContent = 'Exploring: ' + A.levels[b.dataset.l][0]; $('explorePill').hidden = false; });
  on($('backStory'), 'click', () => { back(); playing = true; });
  on(window, 'keydown', (e) => {
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    if (e.code === 'Space') { e.preventDefault(); if (exploring) { back(); playing = true; } else playing = !playing; }
    else if (e.key === 'ArrowRight') go(si + 1); else if (e.key === 'ArrowLeft') go(si - 1);
  });

  const ro = new ResizeObserver(() => { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); labels.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); });
  ro.observe(stage);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  const bub = $('card'), tails = [$('t1'), $('t2'), $('t3')], bp = { x: -1 };
  function anchorOf(s) {
    if (s.lvl !== 'device') return A.anchors[s.lvl].clone();
    if (s.a !== undefined) return A.qpos(built.o, s.a).add(A.qpos(built.o, s.b)).multiplyScalar(0.5);
    if (s.bits) { const v = V(0, 0, 0); for (let i = 0; i < circ.nq; i++) v.add(A.qpos(built.o, i)); return v.multiplyScalar(1 / circ.nq); }
    return A.qpos(built.o, s.q ?? 0);
  }
  function placeBubble(s) {
    const W = innerWidth, r = stage.getBoundingClientRect(), bw = bub.offsetWidth, bh = bub.offsetHeight;
    const v = anchorOf(s).project(camera), tx = r.left + (v.x + 1) / 2 * r.width, ty = r.top + (1 - v.y) / 2 * r.height, front = v.z < 1;
    const top = 72, cx = clamp(tx, 12 + bw / 2, W - 12 - bw / 2);
    if (bp.x < 0) bp.x = cx; else bp.x += (cx - bp.x) * 0.12;
    bub.style.transform = `translate(${bp.x - bw / 2}px, ${top}px)`;
    const sx = clamp(tx, bp.x - bw / 4, bp.x + bw / 4), sy = top + bh, dx = tx - sx, dy = ty - sy;
    const len = Math.hypot(dx, dy) || 1, k = clamp((r.top + 10 - sy) / 60);
    [[14, 16], [36, 11], [56, 7]].forEach(([dist, d], i) => { const f = dist * k / len, el = tails[i]; el.hidden = !front || dy < 30 || k < 0.05;
      el.style.width = el.style.height = d + 'px'; el.style.transform = `translate(${sx + dx * f - d / 2}px, ${sy + dy * f - d / 2}px)`; });
  }

  let last = performance.now();
  function frame(tms) {
    const dt = Math.min(0.05, (tms - last) / 1000); last = tms;
    if (tw) { tw.u = Math.min(1, tw.u + dt / (reduce.matches ? 0.01 : 1.1)); const e = sm(tw.u); camera.position.lerpVectors(tw.p0, tw.p1, e); controls.target.lerpVectors(tw.t0, tw.t1, e); if (tw.u >= 1) tw = null; }
    if (steps && !exploring) {
      const s = steps[si];
      if (playing) { tStep += dt / s.dur; if (tStep >= 1) { if (si < steps.length - 1) { si++; showStep(); } else { tStep = 1; playing = false; } } }
      const t = clamp(tStep), k = sm((t - 0.25) / 0.5), o = built.o;
      const vs = s.vFrom.map((a, q) => a.map((x, j) => x + (s.vTo[q][j] - x) * k));
      o.bl.forEach((b, q) => b.set(vs[q]));
      o.setInside((1 - vs[s.focus ?? 0][2]) / 2);
      s.p1now = (1 - vs[s.q ?? 0][2]) / 2;
      if (s.g || s.a !== undefined) s.p1q = vs.map((v) => (1 - v[2]) / 2);
      o.reset(); if (s.fx && o.fx[s.fx]) o.fx[s.fx](t, s);
    }
    const hideB = !steps || exploring; bub.hidden = hideB; if (hideB) tails.forEach((e) => { e.hidden = true; });
    controls.update(); if (!hideB) placeBubble(steps[si]);
    renderer.render(scene, camera); labels.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  if (steps) showStep(true); else setLevel('device', true);
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf); ro.disconnect(); offs.forEach((f) => f()); controls.dispose();
    scene.traverse((o) => { if (o.isCSS2DObject) o.element.remove(); if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); });
    scene.environment?.dispose(); pmrem.dispose(); renderer.dispose(); root.innerHTML = '';
  };
}
