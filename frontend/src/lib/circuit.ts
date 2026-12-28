import { GATES, type ArchId, type ChanId, ARCHS, MEASURES } from '../data/model';

export interface Matrix { re: number[][]; im: number[][] }

export interface Placed {
  uid: string;
  gate: string;         // GateDef.id
  q: number;            // top wire it covers
  col: number;          // time step
  span: number;         // wires covered (q .. q+span-1)
  matrixName?: string;  // for CUSTOM / CU when picked from the list (e.g. 'T_gate')
  matrix?: Matrix;      // CUSTOM / CU matrix
  control?: number;     // CU only
  target?: number;      // CU only
}

const r2 = Math.SQRT1_2, c = Math.cos(Math.PI / 4), s = Math.sin(Math.PI / 4);
export const KNOWN: Record<string, Matrix> = {
  X_gate: { re: [[0, 1], [1, 0]], im: [[0, 0], [0, 0]] },
  Y_gate: { re: [[0, 0], [0, 0]], im: [[0, -1], [1, 0]] },
  Z_gate: { re: [[1, 0], [0, -1]], im: [[0, 0], [0, 0]] },
  H_gate: { re: [[r2, r2], [r2, -r2]], im: [[0, 0], [0, 0]] },
  S_gate: { re: [[1, 0], [0, 0]], im: [[0, 0], [0, 1]] },
  T_gate: { re: [[1, 0], [0, c]], im: [[0, 0], [0, s]] },
};

export function gateDef(id: string) { return GATES.find((g) => g.id === id)!; }

/** Wires a placed gate occupies (for overlap checks). */
export function occupied(p: Placed): number[] {
  if (p.gate === 'CU') { const lo = Math.min(p.control!, p.target!), hi = Math.max(p.control!, p.target!); return range(lo, hi + 1); }
  return range(p.q, p.q + p.span);
}
const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);

export function fits(gates: Placed[], cand: { q: number; col: number; span: number; uid?: string }, nq: number, cols: number) {
  if (cand.col < 0 || cand.col >= cols || cand.q < 0 || cand.q + cand.span > nq) return false;
  const wires = range(cand.q, cand.q + cand.span);
  return !gates.some((g) => g.uid !== cand.uid && g.col === cand.col && occupied(g).some((w) => wires.includes(w)));
}

/** The circuit in the same JSON format as State.export_circuit / import_circuit. */
export function toJSON(nq: number, init: number[], gates: Placed[]) {
  const ops = [...gates].sort((a, b) => a.col - b.col || a.q - b.q).map((g) => {
    if (g.gate === 'CUSTOM') return { gate: 'CUSTOM', target: g.q, n_qubits: g.span, matrix: g.matrix ?? KNOWN[g.matrixName ?? 'X_gate'] };
    if (g.gate === 'CU') return { gate: 'CU', control: g.control, target: g.target, n_qubits: 1, matrix: g.matrix ?? KNOWN[g.matrixName ?? 'X_gate'] };
    return { gate: g.gate, target: g.q };
  });
  return { n_qubits: nq, initial_state: init, gates: ops };
}

let uidN = 0;
export const newUid = () => 'g' + (++uidN) + Math.random().toString(36).slice(2, 6);

/** Reads a circuit JSON (from the app or the notebook) back into placed gates, one gate per time step. */
export function fromJSON(data: any): { nq: number; init: number[]; gates: Placed[] } {
  const nq = Number(data.n_qubits);
  if (!Number.isInteger(nq) || nq < 1 || nq > 8) throw new Error('n_qubits must be a whole number between 1 and 8');
  const init = Array.isArray(data.initial_state) ? data.initial_state.map(Number) : Array(nq).fill(0);
  const gates: Placed[] = (data.gates ?? []).map((op: any, col: number) => {
    if (op.gate === 'CU') { const lo = Math.min(op.control, op.target); return { uid: newUid(), gate: 'CU', q: lo, col, span: 1, control: op.control, target: op.target, matrix: op.matrix, matrixName: nameOf(op.matrix) }; }
    if (op.gate === 'CUSTOM') return { uid: newUid(), gate: 'CUSTOM', q: op.target, col, span: op.n_qubits ?? 1, matrix: op.matrix, matrixName: nameOf(op.matrix) };
    const def = GATES.find((g) => g.id === op.gate);
    if (!def) throw new Error('Unknown gate: ' + op.gate);
    return { uid: newUid(), gate: def.id, q: op.target, col, span: def.span };
  });
  return { nq, init, gates };
}
function nameOf(m: Matrix | undefined) {
  if (!m) return undefined;
  return Object.keys(KNOWN).find((k) => JSON.stringify(KNOWN[k].re.map((r) => r.map((v) => +v.toFixed(6)))) === JSON.stringify(m.re.map((r) => r.map((v) => +v.toFixed(6))))
    && JSON.stringify(KNOWN[k].im.map((r) => r.map((v) => +v.toFixed(6)))) === JSON.stringify(m.im.map((r) => r.map((v) => +v.toFixed(6)))));
}

/** Python that builds the noise model for the chosen architecture and switches. */
export function noisePython(arch: ArchId, on: Partial<Record<ChanId, boolean>>) {
  const a = ARCHS.find((x) => x.id === arch)!;
  if (!a.preset) return 'None';
  const lines = [`_nm = NoiseModel.${a.preset}()`];
  if (!on.depol) lines.push('_nm.p_depol_1q = 0.0; _nm.p_depol_2q = 0.0');
  if (!on.t1) lines.push('_nm.T1 = np.inf');
  if (!on.t2) lines.push('_nm.T2 = np.inf');
  if (!on.loss) lines.push('_nm.p_loss = 0.0');
  if (on.bitflip) lines.push('_nm.p_x = 0.01');
  if (on.phaseflip) lines.push('_nm.p_z = 0.01');
  if (on.overrot) lines.push('_nm.over_rotation = 0.01');
  return lines.join('\n') + '\n_nm';
}

/** Python for the chosen measurement. */
export function measurePython(id: string, p: Record<string, string>) {
  const n = (k: string) => String(Number(p[k] ?? 0));
  switch (id) {
    case 'sample': return 's.sample()';
    case 'proj': return 's.projective_measurement()';
    case 'single': return `s.measure_qubit_pm(${n('q')})`;
    case 'several': return `s.measure_qubits([${(p.qs ?? '0').split(',').map((x) => Number(x.trim())).filter((x) => !Number.isNaN(x)).join(', ')}])`;
    case 'pm': return `s.measure_pm_Hadamard(${n('q')})`;
    case 'povm': return `s.measure_povm(State.trine_povm(), ${n('q')})`;
    case 'weak': return `s.measure_weak(${n('q')}, ${n('eps')})`;
    case 'cont': return `s.measure_continous(${n('q')}, ${n('steps')}, ${n('dt')}, ${n('strength')})`;
    case 'destr': return `s.measure_destructive(${n('q')})`;
    case 'indirect': return `s.measure_indirect(${n('q')}, ${n('theta')})`;
    case 'parity': return `s.measure_parity(${n('q1')}, ${n('q2')})`;
    case 'bell': return `s.measure_bell(${n('q')})`;
  }
  return 's.projective_measurement()';
}

export const MARK = '@@RESULT@@';

export function circuitPython(o: { json: object; noise: string }) {
  return `import json

def _make_noise():
${o.noise.split('\n').map((l, i, a) => '    ' + (i === a.length - 1 ? 'return ' + l : l)).join('\n')}

with open('circuit.json', 'w') as _f:
    json.dump(json.loads(${JSON.stringify(JSON.stringify(o.json))}), _f)
s = State(${(o.json as any).n_qubits}, _make_noise())
s.import_circuit('circuit.json')
`;
}

/** Whole program for one Run: build the circuit through import_circuit, read the state, measure. */
export function runProgram(o: { json: object; noise: string; measure: string; noisy: boolean; shots: number }) {
  return circuitPython(o) + `_pre = s.state.copy()
if ${o.noisy ? 'True' : 'False'}:
    _rho = s.compute_density_matrix(shots=${o.shots})
else:
    _rho = s.compute_density_matrix()
_res = ${o.measure}
def _plain(x):
    if isinstance(x, (list, tuple)): return [_plain(v) for v in x]
    if isinstance(x, np.ndarray): return _plain(x.tolist())
    if isinstance(x, (np.integer,)): return int(x)
    if isinstance(x, (np.floating, float)): return round(float(x), 4)
    return x if isinstance(x, (int, str, bool)) or x is None else str(x)
print(${JSON.stringify(MARK)} + json.dumps({
    'result': _plain(_res),
    'state_re': [round(float(v), 4) for v in _pre.real], 'state_im': [round(float(v), 4) for v in _pre.imag],
    'probs': [round(float(v), 4) for v in np.real(np.diag(_rho))],
    'rho': {'re': np.real(_rho).tolist(), 'im': np.imag(_rho).tolist()},
}))
`;
}

export function measureById(id: string) { return MEASURES.find((m) => m.id === id)!; }

const preset = (id: string, name: string, nq: number, gates: [string, number, number][]) => ({
  id, name, nq, place: (): Placed[] => gates.map(([gate, q, col]) => ({ uid: newUid(), gate, q, col, span: gateDef(gate).span })),
});
export const PRESETS = [
  preset('product', 'Product state', 2, [['H', 0, 0]]),
  preset('bell', 'Bell pair', 2, [['H', 0, 0], ['CNOT', 0, 1]]),
  preset('ghz', 'GHZ', 3, [['H', 0, 0], ['CNOT', 0, 1], ['CNOT', 1, 2]]),
];
const same = (nq: number, init: number[], gates: Placed[]) => JSON.stringify(toJSON(nq, init, gates));
export function presetOf(nq: number, init: number[], gates: Placed[]) {
  return PRESETS.find((p) => p.nq === nq && same(p.nq, Array(p.nq).fill(0), p.place()) === same(nq, init, gates));
}
